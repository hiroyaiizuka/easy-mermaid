import fs from "node:fs"
import path from "node:path"
import type { Page } from "@playwright/test"
import { skillExamples } from "../../tests/skill-examples"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { NOT_MADE_BY_GUI } from "../../src/core/notices"
import { PLUGIN_ID, REPO_ROOT } from "../obsidian/paths"

// 0.3.0 (c): an agent writes part notes by following skills/easy-mermaid/SKILL.md.
// The suite plays the agent: it writes the files straight into the vault (no Obsidian CLI),
// using the examples it reads from SKILL.md, so the guide and the plugin cannot drift apart.

const LIBRARY = `${PLUGIN_ID}:insert-from-library`
const EDIT = `${PLUGIN_ID}:edit-block`
const HOST = "Host.md"
const EMBEDS = "Embeds.md"
const DROPDOWN = "select.dropdown:not(.is-measuring)"
const TYPE_OF: Record<string, string> = { flowchart: "flowchart", graph: "flowchart", sequenceDiagram: "sequence", stateDiagram: "state", "stateDiagram-v2": "state", mindmap: "mindmap" }

const examples = skillExamples(fs.readFileSync(path.join(REPO_ROOT, "skills/easy-mermaid/SKILL.md"), "utf8")).filter((example) => example.language === "mermaid")
const parts = examples.map((example, i) => ({
  ...example,
  name: `${example.expect === "opens" ? "Agent part" : "Preview only"} (${i + 1})`,
  type: TYPE_OF[example.source.split(/[\s;]/)[0] ?? ""] ?? "unknown",
}))
const opens = parts.filter((part) => part.expect === "opens")
const previewOnly = parts.filter((part) => part.expect === "refused")

/** Writes the part notes the way an agent does: a file in the parts folder whose body is one ```mermaid block. */
async function placeAsAgent(page: Page, vaultDir: string): Promise<void> {
  fs.mkdirSync(path.join(vaultDir, "Mermaid"), { recursive: true })
  for (const { name, source } of parts) {
    fs.writeFileSync(path.join(vaultDir, "Mermaid", `${name}.md`), `\`\`\`mermaid\n${source}\n\`\`\`\n`)
  }
  await expect
    .poll(() => page.evaluate((files) => files.filter((file) => window.app.vault.getAbstractFileByPath(file)).length, parts.map(({ name }) => `Mermaid/${name}.md`)))
    .toBe(parts.length)
}

async function openInEditor(page: Page, file: string, body?: string): Promise<void> {
  await page.evaluate(
    async ({ file, body }) => {
      const { app } = window
      if (body !== undefined) await app.vault.create(file, body)
      const leaf = app.workspace.getLeaf("tab")
      await leaf.setViewState({ type: "markdown", state: { file, mode: "source", source: true }, active: true })
      window.e2eLeaf = leaf
      const { editor } = leaf.view
      if (!editor) throw new Error(`${file} did not open in an editor`)
      editor.setCursor({ line: 1, ch: 0 })
    },
    { file, body },
  )
}

async function run(page: Page, command: string): Promise<void> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), command)).toBe(true)
}

const readVault = (vaultDir: string, file: string) => fs.readFileSync(path.join(vaultDir, file), "utf8")

/**
 * Embeds one part in a note of its own (not the host, whose editor may hold an embed the library put in),
 * and waits until reading view draws that part's diagram.
 */
async function expectDrawnInEmbed(page: Page, name: string, type: string): Promise<void> {
  await page.evaluate(
    async ({ file, body }) => {
      const { app } = window
      const existing = app.vault.getAbstractFileByPath(file)
      if (existing) await app.vault.modify(existing, body)
      else await app.vault.create(file, body)
      const leaf = app.workspace.getLeaf("tab")
      await leaf.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
      window.e2eLeaf = leaf
    },
    { file: EMBEDS, body: `![[${name}]]\n` },
  )
  // Scope to this part's embed, so a diagram left from the previous part does not count.
  const embed = `.markdown-reading-view .internal-embed[src="${name}"]`
  await expect.poll(() => drawnDiagramKinds(page, embed), `${name} is drawn in an embed`).toEqual([type])
}

/** Closes the notices left from earlier steps, so the next check sees only new ones. */
const clearNotices = (page: Page) => page.evaluate(() => document.querySelectorAll(".notice").forEach((notice) => notice.remove()))

/** The library row whose title is exactly this part's name. */
const libraryRow = (page: Page, name: string) =>
  page.locator(".easy-mermaid-library-modal .suggestion-item", { has: page.getByText(name, { exact: true }) })

test("SKILL.md has the parts this suite places", () => {
  expect(opens.map(({ type }) => type)).toEqual(["flowchart", "sequence", "state", "mindmap"])
  expect(previewOnly.length).toBeGreaterThan(0)
})

test("lists, embeds, and reopens in the GUI the parts an agent writes from SKILL.md", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await placeAsAgent(page, vaultDir)
  await openInEditor(page, HOST, "\n")

  await run(page, LIBRARY)
  const library = page.locator(".easy-mermaid-library-modal")
  await expect(library).toBeVisible()
  for (const { name } of parts) await expect(libraryRow(page, name), `${name} is listed`).toHaveCount(1)
  await libraryRow(page, opens[0]?.name ?? "").click()
  const action = page.locator(".easy-mermaid-library-action")
  await action.locator(".suggestion-item", { has: page.locator(".suggestion-title", { hasText: "Insert here" }) }).click()
  await expect(action).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())).toContain(`![[${opens[0]?.name}]]`)

  for (const { name, type } of opens) await expectDrawnInEmbed(page, name, type)

  for (const { name, source, type } of opens) {
    const file = `Mermaid/${name}.md`
    await openInEditor(page, file)
    await run(page, EDIT)
    const modal = page.locator(".easy-mermaid-modal")
    await expect(modal, `${name} opens in the GUI`).toBeVisible()
    await expect(modal.locator(DROPDOWN).first()).toHaveValue(type)
    await modal.locator(".easy-mermaid-code summary").click()
    // textContent, not toHaveText: toHaveText folds runs of spaces, and the indent is what nests a mind map.
    await expect.poll(() => modal.locator(".easy-mermaid-code code").textContent(), "the same Mermaid text comes back").toBe(source)
    await modal.getByRole("button", { name: "Cancel" }).click()
    await expect(modal).toHaveCount(0)
    expect(readVault(vaultDir, file)).toBe(`\`\`\`mermaid\n${source}\n\`\`\`\n`)
  }
})

test("lists and draws the parts the GUI cannot open, and leaves them as they are (Preview only)", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await placeAsAgent(page, vaultDir)
  await openInEditor(page, HOST, "\n")

  await run(page, LIBRARY)
  const library = page.locator(".easy-mermaid-library-modal")
  for (const { name } of previewOnly) await expect(libraryRow(page, name), `${name} is listed`).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(library).toHaveCount(0)

  for (const { name, type } of previewOnly) await expectDrawnInEmbed(page, name, type)

  for (const { name, source } of previewOnly) {
    const file = `Mermaid/${name}.md`
    await openInEditor(page, file)
    await clearNotices(page)
    await run(page, EDIT)
    await expect(page.locator(".notice", { hasText: NOT_MADE_BY_GUI }), `${name} is not opened`).toBeVisible()
    await expect(page.locator(".easy-mermaid-modal")).toHaveCount(0)
    expect(readVault(vaultDir, file), "the part is left as it was").toBe(`\`\`\`mermaid\n${source}\n\`\`\`\n`)
  }
})
