import fs from "node:fs"
import path from "node:path"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID } from "../obsidian/paths"

const EXTRACT = `${PLUGIN_ID}:extract-block`
const LIBRARY = `${PLUGIN_ID}:insert-from-library`
const HOST = "Host.md"
const BLOCK = "```mermaid\nflowchart LR\n  A[Start] --> B[Done]\n```"
const HOST_BODY = `Intro\n\n${BLOCK}\n\nOutro\n`
const EMBED = ".markdown-reading-view .internal-embed"
const ACTION = ".easy-mermaid-library-action"

/** After a part is chosen in the library, picks what to do with it. */
async function chooseAction(page: Page, title: string): Promise<void> {
  const prompt = page.locator(ACTION)
  await expect(prompt).toBeVisible()
  await prompt.locator(".suggestion-item", { has: page.locator(".suggestion-title", { hasText: title }) }).click()
  await expect(prompt).toHaveCount(0)
}

async function openNote(page: Page, body: string, cursor: { line: number; ch: number }): Promise<void> {
  await page.evaluate(
    async ({ file, body, cursor }) => {
      const { app } = window
      await app.vault.create(file, body)
      const leaf = app.workspace.getLeaf("tab")
      await leaf.setViewState({ type: "markdown", state: { file, mode: "source", source: true }, active: true })
      window.e2eLeaf = leaf
      const { editor } = leaf.view
      if (!editor) throw new Error(`${file} did not open in an editor`)
      editor.setCursor(cursor)
    },
    { file: HOST, body, cursor },
  )
}

async function seedPart(page: Page, file: string, body: string): Promise<void> {
  await page.evaluate(
    async ({ file, body }) => {
      const { vault } = window.app
      const folder = file.slice(0, file.lastIndexOf("/"))
      if (!(await vault.adapter.exists(folder))) await vault.createFolder(folder)
      await vault.create(file, body)
    },
    { file, body },
  )
}

async function run(page: Page, command: string): Promise<void> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), command)).toBe(true)
}

async function openNameModal(page: Page): Promise<Locator> {
  await run(page, EXTRACT)
  const modal = page.locator(".easy-mermaid-part-name-modal")
  await expect(modal).toBeVisible()
  return modal
}

const editorText = (page: Page) => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())

const readVault = (page: Page, file: string) =>
  page.evaluate(async (file) => {
    const { adapter } = window.app.vault
    return (await adapter.exists(file)) ? adapter.read(file) : null
  }, file)

async function showReadingView(page: Page): Promise<void> {
  await page.evaluate(async (file) => {
    await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
  }, HOST)
}

const embedText = (page: Page) =>
  page.evaluate(
    (scope) => window.e2eLeaf?.view.containerEl.querySelector(`${scope} svg[aria-roledescription]`)?.textContent ?? "",
    EMBED,
  )

test("extracts the block at the cursor to a part note and embeds it in its place", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, HOST_BODY, { line: 3, ch: 2 })
  const modal = await openNameModal(page)

  const name = modal.locator("input[type=text]")
  await expect(name, "the first node's label is the default name").toHaveValue("Start")
  await name.fill("Login flow")
  await name.press("Enter")
  await expect(modal).toHaveCount(0)

  await expect.poll(() => readVault(page, "Mermaid/Login flow.md")).toBe(`${BLOCK}\n`)
  await expect.poll(() => editorText(page)).toBe("Intro\n\n![[Login flow]]\n\nOutro\n")

  await showReadingView(page)
  await expect.poll(() => drawnDiagramKinds(page, EMBED)).toEqual(["flowchart"])
})

test("leaves the note alone and says why when the cursor is outside a Mermaid block", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await openNote(page, HOST_BODY, { line: 0, ch: 2 })
  await run(page, EXTRACT)

  await expect(page.locator(".notice", { hasText: "Put the cursor inside a ```mermaid block" })).toBeVisible()
  await expect(page.locator(".easy-mermaid-part-name-modal")).toHaveCount(0)
  expect(await editorText(page)).toBe(HOST_BODY)
  await page.evaluate(() => window.e2eLeaf?.view.save?.())
  expect(fs.readFileSync(path.join(vaultDir, HOST), "utf8")).toBe(HOST_BODY)
  expect(await page.evaluate(() => window.app.vault.adapter.exists("Mermaid")), "no parts folder is made").toBe(false)
})

for (const { name, body, cursor, notice } of [
  {
    name: "a block inside a callout",
    body: `> [!note]\n> ${BLOCK.split("\n").join("\n> ")}\n`,
    cursor: { line: 2, ch: 4 },
    notice: "Mermaid blocks inside a quote, callout, or list can't be extracted",
  },
  {
    name: "an example inside a %% comment",
    body: `%%\n${BLOCK}\n%%\n`,
    cursor: { line: 2, ch: 2 },
    notice: "is inside a %% comment",
  },
]) {
  test(`leaves the note alone and says why for ${name}`, async ({ obsidian }) => {
    const { page, vaultDir } = obsidian
    await openNote(page, body, cursor)
    await run(page, EXTRACT)

    await expect(page.locator(".notice", { hasText: notice })).toBeVisible()
    await expect(page.locator(".easy-mermaid-part-name-modal")).toHaveCount(0)
    expect(await editorText(page)).toBe(body)
    await page.evaluate(() => window.e2eLeaf?.view.save?.())
    expect(fs.readFileSync(path.join(vaultDir, HOST), "utf8")).toBe(body)
    expect(await page.evaluate(() => window.app.vault.adapter.exists("Mermaid")), "no parts folder is made").toBe(false)
  })
}

test("asks again instead of overwriting a part note with the same name", async ({ obsidian }) => {
  const { page } = obsidian
  const existing = "```mermaid\nflowchart LR\n  X --> Y\n```\n"
  await seedPart(page, "Mermaid/Login flow.md", existing)
  await openNote(page, HOST_BODY, { line: 2, ch: 0 })
  const modal = await openNameModal(page)

  const name = modal.locator("input[type=text]")
  await name.fill("login FLOW")
  await modal.getByRole("button", { name: "Extract" }).click()
  await expect(modal.locator(".easy-mermaid-part-name-error")).toContainText("already exists")
  await expect(modal, "the modal stays open to take another name").toBeVisible()
  expect(await readVault(page, "Mermaid/Login flow.md")).toBe(existing)
  expect(await editorText(page)).toBe(HOST_BODY)

  await name.fill("Login flow 2")
  await name.press("Enter")
  await expect(modal).toHaveCount(0)
  await expect.poll(() => editorText(page)).toBe("Intro\n\n![[Login flow 2]]\n\nOutro\n")
  expect(await readVault(page, "Mermaid/Login flow.md")).toBe(existing)
})

test("inserts a part from the library as its own paragraph, and the embed follows edits to the part", async ({ obsidian }) => {
  const { page } = obsidian
  await seedPart(page, "Mermaid/Login flow.md", `${BLOCK}\n`)
  await openNote(page, "Before after\n", { line: 0, ch: 7 })
  await run(page, LIBRARY)

  const prompt = page.locator(".easy-mermaid-library-modal")
  await expect(prompt).toBeVisible()
  const suggestion = prompt.locator(".suggestion-item", { hasText: "Login flow" })
  await expect(suggestion).toHaveCount(1)
  await suggestion.click()
  await expect(prompt).toHaveCount(0)
  const actions = page.locator(`${ACTION} .suggestion-title`)
  await expect(actions, "choosing a part asks what to do with it").toHaveText(["Insert here", "Send to canvas", "Send to Excalidraw"])
  expect(await editorText(page), "nothing is inserted before the choice").toBe("Before after\n")
  await chooseAction(page, "Insert here")
  expect(await editorText(page)).toBe("Before\n\n![[Login flow]]\n\nafter\n")

  await showReadingView(page)
  await expect.poll(() => drawnDiagramKinds(page, EMBED)).toEqual(["flowchart"])
  await expect.poll(() => embedText(page)).toContain("Done")

  await page.evaluate(async (file) => {
    const { vault } = window.app
    await vault.modify(vault.getAbstractFileByPath(file), "```mermaid\nflowchart LR\n  A[Start] --> B[Finished]\n```\n")
  }, "Mermaid/Login flow.md")
  await expect.poll(() => embedText(page), "the embed is redrawn from the edited part").toContain("Finished")
  expect(await embedText(page)).not.toContain("Done")
})

test("says where the embed went when it had to go above an unclosed HTML element far from the cursor", async ({ obsidian }) => {
  const { page } = obsidian
  await seedPart(page, "Mermaid/Login flow.md", `${BLOCK}\n`)
  await openNote(page, "text <div>open\n\na\n\nb\n\nc\n", { line: 6, ch: 1 })
  await run(page, LIBRARY)

  const prompt = page.locator(".easy-mermaid-library-modal")
  await prompt.locator(".suggestion-item", { hasText: "Login flow" }).click()
  await expect(prompt).toHaveCount(0)
  await page.keyboard.press("Enter")
  await expect(page.locator(ACTION), "Enter takes the first choice, Insert here").toHaveCount(0)
  await expect(page.locator(".notice", { hasText: "Inserted the embed above the unclosed HTML element" })).toBeVisible()
  const text = (await editorText(page)) ?? ""
  expect(text.indexOf("![[Login flow]]"), "the embed is above the element").toBeLessThan(text.indexOf("<div>"))
  expect(text).toContain("\n\nc\n")
})

test("closing the choice after picking a part inserts nothing", async ({ obsidian }) => {
  const { page } = obsidian
  await seedPart(page, "Mermaid/Login flow.md", `${BLOCK}\n`)
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  await run(page, LIBRARY)
  await page.locator(".easy-mermaid-library-modal .suggestion-item", { hasText: "Login flow" }).click()
  await expect(page.locator(ACTION)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator(ACTION)).toHaveCount(0)
  expect(await editorText(page)).toBe("Text\n")
})

test("shows an empty library and inserts nothing when there are no parts yet", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  await run(page, LIBRARY)

  const prompt = page.locator(".easy-mermaid-library-modal")
  await expect(prompt.locator(".suggestion-empty")).toContainText("No parts in Mermaid/ yet")
  await page.keyboard.press("Escape")
  await expect(prompt).toHaveCount(0)
  expect(await editorText(page)).toBe("Text\n")
})
