import fs from "node:fs"
import path from "node:path"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID } from "../obsidian/paths"

const EDIT = `${PLUGIN_ID}:edit-block`
const INSERT = `${PLUGIN_ID}:insert-diagram`
const NOTE = "Note.md"
const DROPDOWN = "select.dropdown:not(.is-measuring)"

// The parts of a link row, by role (the row lays them out in two lines).
const LINK_FROM = "select.easy-mermaid-link-from:not(.is-measuring)"
const LINK_STYLE = "select.easy-mermaid-link-style:not(.is-measuring)"
const LINK_TO = "select.easy-mermaid-link-to:not(.is-measuring)"
const PREVIEW_SVG = ".easy-mermaid-preview > :not(.easy-mermaid-preview-pending) svg[aria-roledescription]"
const NOT_MADE_BY_GUI = "This Mermaid block was not made by the GUI (or was edited by hand), so it can't be opened here."

// What the GUI writes for each diagram type (insert-diagram.spec.ts checks the GUI writes exactly this).
const BLOCKS = {
  flowchart: ["flowchart LR", '    n1["Start"]', '    n2(["Done"])', '    n1 -->|"go"| n2'],
  sequence: ["sequenceDiagram", "    participant n1 as Client", "    actor n2 as Server", "    n1 -) n2: ping#58; #35;1#59;"],
  state: ["stateDiagram-v2", "    direction LR", '    state "Idle" as n1', "    state n2 <<choice>>", "    [*] --> n1", "    n1 --> n2 : go", "    n2 --> [*]"],
  mindmap: ["mindmap", '    n1(-"Plan"-)', '      n2["Hire"]', '        n3(("Interview"))', '      n4{{"Ship"}}'],
} as const

/** The first node's line in each block, and the same line after its label is changed to "Renamed". */
const RENAMED: Record<keyof typeof BLOCKS, [before: string, after: string]> = {
  flowchart: ['n1["Start"]', 'n1["Renamed"]'],
  sequence: ["participant n1 as Client", "participant n1 as Renamed"],
  state: ['state "Idle" as n1', 'state "Renamed" as n1'],
  mindmap: ['n1(-"Plan"-)', 'n1(-"Renamed"-)'],
}

const fenced = (lines: readonly string[]) => ["```mermaid", ...lines, "```"]
const noteWith = (lines: readonly string[]) => ["Before", "", ...fenced(lines), "", "After", ""].join("\n")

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
    { file: NOTE, body, cursor },
  )
}

async function run(page: Page, command: string): Promise<void> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), command)).toBe(true)
}

async function openEditor(page: Page): Promise<Locator> {
  await run(page, EDIT)
  const modal = page.locator(".easy-mermaid-modal")
  await expect(modal).toBeVisible()
  await expect(modal.locator(".modal-title")).toHaveText("Edit Mermaid diagram")
  return modal
}

const editorText = (page: Page) => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())

async function savedText(page: Page, vaultDir: string): Promise<string> {
  await page.evaluate(() => window.e2eLeaf?.view.save?.())
  return fs.readFileSync(path.join(vaultDir, NOTE), "utf8")
}

async function showReadingView(page: Page, kinds: string[]): Promise<void> {
  await page.evaluate(async (file) => {
    await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
  }, NOTE)
  await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view")).toEqual(kinds)
}

const labels = (modal: Locator) => modal.locator(".easy-mermaid-node input[type=text]")

test("reopens a flowchart inserted from the GUI and saves a changed label in its place", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await openNote(page, "Before after\n", { line: 0, ch: 7 })
  await run(page, INSERT)
  const insert = page.locator(".easy-mermaid-modal")
  await insert.getByRole("button", { name: "Clear", exact: true }).click()
  for (const label of ["Start", "Done"]) {
    await insert.getByRole("button", { name: "Add node" }).click()
    await labels(insert).last().fill(label)
  }
  await insert.getByRole("button", { name: "Add link" }).click()
  await insert.locator(`.easy-mermaid-link ${LINK_TO}`).selectOption("n2")
  await insert.getByRole("button", { name: "Insert", exact: true }).click()
  await expect(insert).toHaveCount(0)
  const inserted = await editorText(page)
  const block = ["```mermaid", "flowchart TB", '    n1["Start"]', '    n2["Done"]', "    n1 --> n2", "```"]
  expect(inserted).toBe(["Before", "", ...block, "", "after", ""].join("\n"))

  await page.evaluate(() => window.e2eLeaf?.view.editor?.setCursor({ line: 4, ch: 3 }))
  const modal = await openEditor(page)
  expect(await labels(modal).evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["Start", "Done"])
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Done")
  await expect(modal.getByRole("button", { name: "Insert", exact: true })).toHaveCount(0)
  await expect(modal.locator(".easy-mermaid-code"), "the code is folded away").not.toHaveAttribute("open", "")
  await modal.locator(".easy-mermaid-code summary").click()
  await expect(modal.locator(".easy-mermaid-code code")).toHaveText(block.slice(1, -1).join("\n"))

  await labels(modal).nth(1).fill("Finished")
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Finished")
  await expect(modal.locator(".easy-mermaid-code code")).toContainText('n2["Finished"]')
  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await page.evaluate(() => window.e2eLeaf?.view.editor?.getCursor()), "the cursor stays on its line").toEqual({ line: 4, ch: 3 })

  const edited = (inserted ?? "").replace('n2["Done"]', 'n2["Finished"]')
  expect(await editorText(page)).toBe(edited)
  expect(await savedText(page, vaultDir)).toBe(edited)
  await showReadingView(page, ["flowchart"])
  await expect(page.locator(".markdown-reading-view svg[aria-roledescription]")).toContainText("Finished")
})

for (const type of Object.keys(BLOCKS) as (keyof typeof BLOCKS)[]) {
  const lines = BLOCKS[type]
  test(`reopens a ${type} block with the same diagram and saves an edit`, async ({ obsidian }) => {
    const { page, vaultDir } = obsidian
    const body = noteWith(lines)
    await openNote(page, body, { line: 3, ch: 1 })
    const modal = await openEditor(page)

    await expect(modal.locator(DROPDOWN).first(), "the type of the block is picked").toHaveValue(type)
    await expect(modal.locator(PREVIEW_SVG)).toHaveCount(1)
    const kind = await modal.locator(PREVIEW_SVG).getAttribute("aria-roledescription")
    expect(kind?.replace(/-v2$/, "")).toBe(type)
    await modal.locator(".easy-mermaid-code summary").click()
    await expect(modal.locator(".easy-mermaid-code code"), "the same Mermaid text comes back").toHaveText(lines.join("\n"))

    await labels(modal).first().fill("Renamed")
    await expect(modal.locator(PREVIEW_SVG)).toContainText("Renamed")
    await modal.getByRole("button", { name: "Save", exact: true }).click()
    await expect(modal).toHaveCount(0)

    const [before, after] = RENAMED[type]
    expect(await savedText(page, vaultDir)).toBe(noteWith(lines.map((line) => line.replace(before, after))))
    await showReadingView(page, [type])
  })
}

const CLOSERS: Record<string, (page: Page, modal: Locator) => Promise<void>> = {
  "the cancel button": (_page, modal) => modal.getByRole("button", { name: "Cancel" }).click(),
  Escape: (page) => page.keyboard.press("Escape"),
  "the close button": (page, modal) => modal.locator(".modal-header-button", { has: page.locator(".lucide-x") }).click(),
}

for (const [closer, close] of Object.entries(CLOSERS)) {
  test(`leaves the block untouched when the edit is closed with ${closer}`, async ({ obsidian }) => {
    const { page, vaultDir } = obsidian
    const body = noteWith(BLOCKS.flowchart)
    await openNote(page, body, { line: 3, ch: 1 })
    const modal = await openEditor(page)
    await labels(modal).first().fill("Changed")
    await expect(modal.locator(PREVIEW_SVG)).toContainText("Changed")

    await close(page, modal)
    await expect(modal).toHaveCount(0)
    expect(await editorText(page)).toBe(body)
    expect(await savedText(page, vaultDir)).toBe(body)
  })
}

for (const { name, body, cursor, notice } of [
  { name: "a hand-written block", body: noteWith(["graph TD; A-->B"]), cursor: { line: 3, ch: 2 }, notice: NOT_MADE_BY_GUI },
  { name: "a GUI block with a line added by hand", body: noteWith([...BLOCKS.flowchart, "    style n1 fill:#f9f"]), cursor: { line: 3, ch: 2 }, notice: NOT_MADE_BY_GUI },
  { name: "the cursor outside a block", body: noteWith(BLOCKS.flowchart), cursor: { line: 0, ch: 2 }, notice: "Put the cursor inside a ```mermaid block to edit it." },
  {
    name: "a block inside a quote",
    body: `> ${fenced(BLOCKS.flowchart).join("\n> ")}\n`,
    cursor: { line: 2, ch: 4 },
    notice: "Mermaid blocks inside a quote, callout, or list can't be edited",
  },
  { name: "an unclosed block", body: `Text\n\n${["```mermaid", ...BLOCKS.flowchart].join("\n")}\n`, cursor: { line: 3, ch: 2 }, notice: "has no closing fence. Close it, then edit it." },
]) {
  test(`leaves the note alone and says why for ${name}`, async ({ obsidian }) => {
    const { page, vaultDir } = obsidian
    await openNote(page, body, cursor)
    await run(page, EDIT)

    await expect(page.locator(".notice", { hasText: notice })).toBeVisible()
    await expect(page.locator(".easy-mermaid-modal")).toHaveCount(0)
    expect(await editorText(page)).toBe(body)
    expect(await savedText(page, vaultDir)).toBe(body)
  })
}

test("does not save over a block that changed while it was open", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await openNote(page, noteWith(BLOCKS.flowchart), { line: 3, ch: 1 })
  const modal = await openEditor(page)
  await labels(modal).first().fill("From the GUI")

  // Another edit changes the block behind the modal.
  await page.evaluate(() => {
    const editor = window.e2eLeaf?.view.editor
    editor?.replaceRange("Begin", { line: 4, ch: 8 }, { line: 4, ch: 13 })
  })
  const changed = noteWith(BLOCKS.flowchart.map((line) => line.replace('"Start"', '"Begin"')))
  expect(await editorText(page)).toBe(changed)

  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.locator(".notice", { hasText: "The Mermaid block changed while it was open here" })).toBeVisible()
  await expect(modal, "the diagram stays open so the work is not lost").toBeVisible()
  expect(await savedText(page, vaultDir)).toBe(changed)
  await modal.getByRole("button", { name: "Cancel" }).click()
  expect(await savedText(page, vaultDir)).toBe(changed)
})

test("saves into the block after lines above it were added while it was open", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await openNote(page, noteWith(BLOCKS.flowchart), { line: 3, ch: 1 })
  const modal = await openEditor(page)
  await labels(modal).first().fill("Begin")
  await page.evaluate(() => window.e2eLeaf?.view.editor?.replaceRange("New line\n", { line: 0, ch: 0 }))

  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await savedText(page, vaultDir)).toBe(`New line\n${noteWith(BLOCKS.flowchart.map((line) => line.replace('"Start"', '"Begin"')))}`)
})

test("leaves a ~~~ fence and blank lines alone when saved without a change", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  const body = ["Before", "", "~~~mermaid", BLOCKS.flowchart[0], "", ...BLOCKS.flowchart.slice(1), "~~~", "", "After", ""].join("\n")
  await openNote(page, body, { line: 3, ch: 1 })
  const modal = await openEditor(page)
  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await savedText(page, vaultDir)).toBe(body)
})

test("keeps the fence lines of the block when it saves an edit", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  const body = ["Before", "", "~~~mermaid wide", ...BLOCKS.flowchart, "~~~", "", "After", ""].join("\n")
  await openNote(page, body, { line: 3, ch: 1 })
  const modal = await openEditor(page)
  await labels(modal).first().fill("Begin")
  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await savedText(page, vaultDir)).toBe(body.replace('"Start"', '"Begin"'))
})

test("does not save into a twin block when the opened block was deleted", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  const block = fenced(BLOCKS.flowchart)
  await openNote(page, ["Before", ...block, ...block, "After", ""].join("\n"), { line: 2, ch: 1 })
  const modal = await openEditor(page)
  await labels(modal).first().fill("Begin")
  await page.evaluate((lines) => window.e2eLeaf?.view.editor?.replaceRange("", { line: 1, ch: 0 }, { line: 1 + lines, ch: 0 }), block.length)
  const left = ["Before", ...block, "After", ""].join("\n")
  expect(await editorText(page)).toBe(left)

  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.locator(".notice", { hasText: "The Mermaid block changed while it was open here" })).toBeVisible()
  expect(await savedText(page, vaultDir)).toBe(left)
})

test("puts a cursor that was on the closing fence back on the closing fence", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, noteWith(BLOCKS.flowchart), { line: 7, ch: 2 })
  const modal = await openEditor(page)
  await modal.getByRole("button", { name: "Add node" }).click()
  await modal.getByRole("button", { name: "Save", exact: true }).click()
  await expect(modal).toHaveCount(0)
  const text = (await editorText(page)) ?? ""
  expect(text.split("\n")[8], "a node line was added").toBe("```")
  expect(await page.evaluate(() => window.e2eLeaf?.view.editor?.getCursor())).toEqual({ line: 8, ch: 2 })
})
