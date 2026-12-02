import fs from "node:fs"
import path from "node:path"
import type { Page } from "@playwright/test"
import { skillExamples } from "../../tests/skill-examples"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID, REPO_ROOT } from "../obsidian/paths"

// 0.3.0 (c): an agent writes part notes by following skills/easy-mermaid/SKILL.md.
// The suite plays the agent: it writes the files straight into the vault (no Obsidian CLI),
// using the examples it reads from SKILL.md, so the guide and the plugin cannot drift apart.

const LIBRARY = `${PLUGIN_ID}:insert-from-library`
const EDIT = `${PLUGIN_ID}:edit-block`
const HOST = "Host.md"
const DROPDOWN = "select.dropdown:not(.is-measuring)"
const NOT_MADE_BY_GUI = "This Mermaid block was not made by the GUI (or was edited by hand), so it can't be opened here."
const TYPE_OF: Record<string, string> = { flowchart: "flowchart", graph: "flowchart", sequenceDiagram: "sequence", stateDiagram: "state", "stateDiagram-v2": "state", mindmap: "mindmap" }

const examples = skillExamples(fs.readFileSync(path.join(REPO_ROOT, "skills/easy-mermaid/SKILL.md"), "utf8")).filter((example) => example.language === "mermaid")
const parts = examples.map((example, i) => ({
  ...example,
  name: `${example.expect === "opens" ? "Agent part" : "Preview only"} ${i + 1}`,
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

/** Embeds one part in the host note and returns the kinds of diagram drawn in reading view. */
async function drawnInEmbed(page: Page, name: string): Promise<string[]> {
  await page.evaluate(
    async ({ file, body }) => {
      const { vault } = window.app
      await vault.modify(vault.getAbstractFileByPath(file), body)
      await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
    },
    { file: HOST, body: `![[${name}]]\n` },
  )
  let kinds: string[] = []
  await expect.poll(async () => (kinds = await drawnDiagramKinds(page, ".markdown-reading-view .internal-embed")).length).toBe(1)
  return kinds
}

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
  for (const { name } of parts) await expect(library.locator(".suggestion-item", { hasText: name }), `${name} is listed`).toHaveCount(1)
  await library.locator(".suggestion-item", { hasText: opens[0]?.name ?? "" }).click()
  const action = page.locator(".easy-mermaid-library-action")
  await action.locator(".suggestion-item", { has: page.locator(".suggestion-title", { hasText: "Insert here" }) }).click()
  await expect(action).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())).toContain(`![[${opens[0]?.name}]]`)

  for (const { name, type } of opens) expect(await drawnInEmbed(page, name), `${name} is drawn in an embed`).toEqual([type])

  for (const { name, source, type } of opens) {
    const file = `Mermaid/${name}.md`
    await openInEditor(page, file)
    await run(page, EDIT)
    const modal = page.locator(".easy-mermaid-modal")
    await expect(modal, `${name} opens in the GUI`).toBeVisible()
    await expect(modal.locator(DROPDOWN).first()).toHaveValue(type)
    await modal.locator(".easy-mermaid-code summary").click()
    await expect(modal.locator(".easy-mermaid-code code"), "the same Mermaid text comes back").toHaveText(source)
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
  for (const { name } of previewOnly) await expect(library.locator(".suggestion-item", { hasText: name }), `${name} is listed`).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(library).toHaveCount(0)

  for (const { name, type } of previewOnly) expect(await drawnInEmbed(page, name), `${name} is drawn in an embed`).toEqual([type])

  for (const { name, source } of previewOnly) {
    const file = `Mermaid/${name}.md`
    await openInEditor(page, file)
    await run(page, EDIT)
    await expect(page.locator(".notice", { hasText: NOT_MADE_BY_GUI }).last(), `${name} is not opened`).toBeVisible()
    await expect(page.locator(".easy-mermaid-modal")).toHaveCount(0)
    expect(readVault(vaultDir, file), "the part is left as it was").toBe(`\`\`\`mermaid\n${source}\n\`\`\`\n`)
  }
})
