import fs from "node:fs"
import path from "node:path"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID } from "../obsidian/paths"
import { aiPrompt } from "../../src/core/ai-prompt"
import { diagramDefinition } from "../../src/core/diagrams"
import { COPY_BY_HAND, NOT_MADE_BY_GUI, PREVIEW_ONLY, PROMPT_COPIED } from "../../src/core/notices"

// 0.3.0 (b): "Copy AI prompt" puts a prompt on the clipboard, and "Paste diagram from AI" takes the answer back.
// The answer always goes through a modal: the Insert modal when the GUI can open it, the Preview only screen when not.
// The screenshots go to e2e-results/screenshots/ai-paste-*.png for the owner to look at.

const COPY = `${PLUGIN_ID}:copy-ai-prompt`
const PASTE = `${PLUGIN_ID}:paste-from-ai`
const EDIT = `${PLUGIN_ID}:edit-block`
const NOTE = "Note.md"
const DROPDOWN = "select.dropdown:not(.is-measuring)"
const PREVIEW_SVG = ".easy-mermaid-preview > :not(.easy-mermaid-preview-pending) svg[aria-roledescription]"
const SCREENSHOTS = path.join(process.cwd(), "e2e-results", "screenshots")
const WINDOW = { width: 1280, height: 800 }

/** Mermaid in the form the GUI writes, as an AI answers it: text around a fenced block. */
const GUI_BLOCK = ["flowchart LR", '    n1(["Order"])', '    n2{"In stock?"}', '    n3["Ship it"]', "    n1 --> n2", '    n2 -->|"yes"| n3']
const GUI_ANSWER = ["Here is your diagram:", "", "```mermaid", ...GUI_BLOCK, "```", "", "Tell me if you want changes."].join("\n")

/** Mermaid that draws but is not in the form the GUI writes (hand-written ids and a short link form). */
const HAND_BLOCK = ["flowchart LR", "    A[Start] --> B[Done]"]
const HAND_ANSWER = ["Sure:", "```mermaid", ...HAND_BLOCK, "```"].join("\n")

const JSON_ANSWER = [
  "```json",
  JSON.stringify({
    type: "sequence",
    nodes: [
      { id: "n1", label: "User", shape: "actor" },
      { id: "n2", label: "App", shape: "participant" },
    ],
    links: [{ from: "n1", to: "n2", style: "solid", label: "Tap" }],
  }),
  "```",
].join("\n")
const JSON_BLOCK = ["sequenceDiagram", "    actor n1 as User", "    participant n2 as App", "    n1 ->> n2: Tap"]

async function openNote(page: Page, body: string, cursor: { line: number; ch: number }): Promise<void> {
  await page.evaluate(
    async ({ file, body, cursor }) => {
      const { app } = window
      if (!app.vault.getAbstractFileByPath(file)) await app.vault.create(file, body)
      const leaf = app.workspace.getLeaf("tab")
      await leaf.setViewState({ type: "markdown", state: { file, mode: "source", source: true }, active: true })
      window.e2eLeaf = leaf
      const { editor } = leaf.view
      if (!editor) throw new Error(`${file} did not open in an editor`)
      editor.setCursor(cursor)
    },
    { file: NOTE, body, cursor },
  )
}

const noteText = (page: Page) => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())

const setCursor = (page: Page, cursor: { line: number; ch: number }) => page.evaluate((cursor) => window.e2eLeaf?.view.editor?.setCursor(cursor), cursor)

async function run(page: Page, id: string): Promise<void> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), id)).toBe(true)
}

async function sizeWindow(page: Page): Promise<void> {
  await page.evaluate(({ width, height }) => window.require("@electron/remote").getCurrentWindow().setContentSize(width, height), WINDOW)
  await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([WINDOW.width, WINDOW.height])
}

async function screenshot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SCREENSHOTS, name) })
}

/** Electron's clipboard, read and set from the renderer (not through the page's permission-gated navigator.clipboard). */
function clipboard(page: Page, text?: string): Promise<string> {
  return page.evaluate((text) => {
    const board = window.require("electron").clipboard ?? window.require("@electron/remote").clipboard
    if (!board) throw new Error("Electron's clipboard is not reachable from the renderer")
    if (text !== undefined) board.writeText(text)
    return board.readText()
  }, text)
}

const clearNotices = (page: Page) => page.evaluate(() => document.querySelectorAll(".notice").forEach((notice) => notice.remove()))

/** Opens "Paste diagram from AI" and waits for it, with the clipboard set to `clip` (empty by default). */
async function openPaste(page: Page, clip = ""): Promise<Locator> {
  await clipboard(page, clip)
  await run(page, PASTE)
  const modal = page.locator(".easy-mermaid-paste-modal")
  await expect(modal).toBeVisible()
  await expect(modal.locator(".modal-title")).toHaveText("Paste diagram from AI")
  return modal
}

const answerField = (modal: Locator) => modal.locator("textarea.easy-mermaid-paste-input")
const button = (modal: Locator, name: string) => modal.getByRole("button", { name, exact: true })

const labelValues = (modal: Locator) =>
  modal.locator(".easy-mermaid-node input[type=text]").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))

test("Copy AI prompt puts the prompt for the chosen type on the clipboard, and leaves the note alone", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  await clipboard(page, "before")
  await run(page, COPY)
  const types = page.locator(".easy-mermaid-prompt-type")
  await expect(types.locator(".suggestion-title")).toHaveText(["Flowchart", "Sequence diagram", "State diagram", "Mind map"])
  await types.locator(".suggestion-item", { hasText: "State diagram" }).click()

  await expect(page.locator(".notice", { hasText: PROMPT_COPIED })).toBeVisible()
  // The setting "Default direction" is TB unless changed.
  await expect.poll(() => clipboard(page)).toBe(aiPrompt(diagramDefinition("state"), "TB"))
  expect(await noteText(page)).toBe("Text\n")
})

test("Copy AI prompt shows the prompt to copy by hand when the clipboard refuses it", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  await clipboard(page, "before")
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: () => Promise.reject(new Error("denied")) })
  })
  try {
    await copyWhenRefused(page)
  } finally {
    await page.evaluate(() => Reflect.deleteProperty(navigator.clipboard, "writeText"))
  }
})

/** Runs Copy AI prompt while navigator.clipboard.writeText refuses, then lets it write (the caller removes the stub). */
async function copyWhenRefused(page: Page): Promise<void> {
  await run(page, COPY)
  await page.locator(".easy-mermaid-prompt-type .suggestion-item", { hasText: "Flowchart" }).click()

  const modal = page.locator(".easy-mermaid-prompt-modal")
  await expect(modal.locator(".modal-title")).toHaveText("Copy AI prompt")
  const expected = aiPrompt(diagramDefinition("flowchart"), "TB")
  await expect(modal.locator("textarea")).toHaveValue(expected)
  await expect(page.locator(".notice", { hasText: PROMPT_COPIED })).toHaveCount(0)

  await button(modal, "Copy").click()
  await expect(modal.locator(".easy-mermaid-prompt-hint")).toHaveText(COPY_BY_HAND)
  await expect(modal, "still open to copy by hand").toBeVisible()

  // Once the clipboard takes it, Copy writes it and closes.
  await page.evaluate(() => Reflect.deleteProperty(navigator.clipboard, "writeText"))
  await button(modal, "Copy").click()
  await expect(modal).toHaveCount(0)
  await expect(page.locator(".notice", { hasText: PROMPT_COPIED })).toBeVisible()
  await expect.poll(() => clipboard(page)).toBe(expected)
  expect(await noteText(page)).toBe("Text\n")
}

test("pastes Mermaid the GUI writes from the clipboard, opens it in the Insert modal, and inserts a block that reopens in the GUI", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const paste = await openPaste(page, GUI_ANSWER)
  await expect(answerField(paste), "the diagram from the clipboard is put in, without the sentences around it").toHaveValue(GUI_BLOCK.join("\n"))
  await button(paste, "Open in GUI").click()

  const modal = page.locator(".easy-mermaid-modal")
  await expect(modal.locator(".modal-title")).toHaveText("Insert Mermaid diagram")
  await expect(paste).toHaveCount(0)
  await expect.poll(() => labelValues(modal)).toEqual(["Order", "In stock?", "Ship it"])
  await expect(modal.locator(DROPDOWN).first()).toHaveValue("flowchart")
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Ship it")
  await screenshot(page, "ai-paste-01-open-in-gui.png")

  await button(modal, "Insert").click()
  await expect(modal).toHaveCount(0)
  expect(await noteText(page)).toBe(["Text", "", "```mermaid", ...GUI_BLOCK, "```", ""].join("\n"))

  await setCursor(page, { line: 3, ch: 2 })
  await run(page, EDIT)
  const edit = page.locator(".easy-mermaid-modal")
  await expect(edit.locator(".modal-title")).toHaveText("Edit Mermaid diagram")
  await expect.poll(() => labelValues(edit)).toEqual(["Order", "In stock?", "Ship it"])
  await button(edit, "Cancel").click()
})

test("pastes Diagram JSON, opens it in the Insert modal, and inserts the Mermaid it makes", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const paste = await openPaste(page)
  await answerField(paste).fill(JSON_ANSWER)
  await button(paste, "Open in GUI").click()

  const modal = page.locator(".easy-mermaid-modal")
  await expect(modal.locator(".modal-title")).toHaveText("Insert Mermaid diagram")
  await expect(modal.locator(DROPDOWN).first()).toHaveValue("sequence")
  await expect.poll(() => labelValues(modal)).toEqual(["User", "App"])
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Tap")
  // A pasted diagram is not the sample, so switching the type asks first.
  await modal.locator(DROPDOWN).first().selectOption("mindmap")
  const confirm = page.locator(".easy-mermaid-discard-confirm")
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await expect(modal.locator(DROPDOWN).first()).toHaveValue("sequence")
  await button(modal, "Insert").click()
  expect(await noteText(page)).toBe(["Text", "", "```mermaid", ...JSON_BLOCK, "```", ""].join("\n"))

  await setCursor(page, { line: 3, ch: 2 })
  await run(page, EDIT)
  await expect(page.locator(".easy-mermaid-modal .modal-title")).toHaveText("Edit Mermaid diagram")
})

test("shows Mermaid the GUI cannot open as Preview only, and inserts it as it is", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const paste = await openPaste(page)
  await answerField(paste).fill(HAND_ANSWER)
  await button(paste, "Open in GUI").click()

  await expect(paste.locator(".easy-mermaid-preview-only")).toHaveText(PREVIEW_ONLY)
  await expect(paste.locator(".easy-mermaid-paste-reasons li").first()).toContainText("Line 2")
  await expect(paste.locator(PREVIEW_SVG)).toContainText("Start")
  await expect(page.locator(".easy-mermaid-modal"), "not in the GUI").toHaveCount(0)
  await paste.locator(".easy-mermaid-code summary").click()
  await expect(paste.locator(".easy-mermaid-code code"), "the code the line numbers count in").toContainText("2      A[Start] --> B[Done]")
  await screenshot(page, "ai-paste-02-preview-only.png")

  await button(paste, "Insert").click()
  await expect(paste).toHaveCount(0)
  expect(await noteText(page)).toBe(["Text", "", "```mermaid", ...HAND_BLOCK, "```", ""].join("\n"))

  await clearNotices(page)
  await setCursor(page, { line: 3, ch: 2 })
  await run(page, EDIT)
  await expect(page.locator(".notice", { hasText: NOT_MADE_BY_GUI })).toBeVisible()
  await expect(page.locator(".easy-mermaid-modal")).toHaveCount(0)
  expect(await noteText(page)).toBe(["Text", "", "```mermaid", ...HAND_BLOCK, "```", ""].join("\n"))

  await page.evaluate(async (file) => {
    await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
  }, NOTE)
  await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view")).toEqual(["flowchart"])
})

test("saves a Preview only diagram as a part and embeds it at the cursor", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const paste = await openPaste(page)
  await answerField(paste).fill(HAND_ANSWER)
  await button(paste, "Open in GUI").click()
  await expect(paste.locator(".easy-mermaid-preview-only")).toBeVisible()
  await button(paste, "Save as part").click()

  // Cancelling the name goes back to Preview only, with the answer still there.
  const name = page.locator(".easy-mermaid-part-name-modal")
  await expect(name.locator(".modal-title")).toHaveText("Save diagram as part")
  await button(name, "Cancel").click()
  await expect(paste.locator(".easy-mermaid-preview-only")).toHaveText(PREVIEW_ONLY)
  await expect(paste.locator(PREVIEW_SVG)).toContainText("Start")
  expect(fs.existsSync(path.join(vaultDir, "Mermaid")), "nothing was saved").toBe(false)
  await button(paste, "Save as part").click()

  await expect(name.locator(".modal-title")).toHaveText("Save diagram as part")
  await name.locator("input[type=text]").fill("From AI")
  await button(name, "Save").click()

  await expect(page.locator(".notice", { hasText: "Saved the diagram as Mermaid/From AI.md." })).toBeVisible()
  await expect.poll(() => noteText(page)).toBe("Text\n\n![[From AI]]\n")
  expect(fs.readFileSync(path.join(vaultDir, "Mermaid", "From AI.md"), "utf8")).toBe(["```mermaid", ...HAND_BLOCK, "```", ""].join("\n"))
})

test("cannot open an empty answer, shows why broken JSON cannot open, and leaves the note alone on Cancel", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const paste = await openPaste(page)
  const open = button(paste, "Open in GUI")
  await expect(answerField(paste)).toHaveValue("")
  await expect(open).toBeDisabled()
  await answerField(paste).fill("  \n\t")
  await expect(open).toBeDisabled()

  await answerField(paste).fill('{ "type": "flowchart", ')
  await expect(open).toBeEnabled()
  await open.click()
  await expect(paste.locator(".easy-mermaid-paste-reasons")).toContainText("not valid JSON")
  await expect(paste.locator(".easy-mermaid-preview-only"), "JSON has no Mermaid to draw").toHaveCount(0)
  await expect(answerField(paste), "the answer stays to fix").toHaveValue('{ "type": "flowchart", ')

  await button(paste, "Cancel").click()
  await expect(paste).toHaveCount(0)
  expect(await noteText(page)).toBe("Text\n")
})
