import fs from "node:fs"
import path from "node:path"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID } from "../obsidian/paths"

// The modal opens with a small sample of the diagram, so nobody starts from an empty form,
// and the first row (the diagram type, focused on open) is not clipped by the scrolling fields.
// The screenshots go to e2e-results/screenshots/ for the owner to look at.

const INSERT = `${PLUGIN_ID}:insert-diagram`
const EDIT = `${PLUGIN_ID}:edit-block`
const NOTE = "Note.md"
const DROPDOWN = "select.dropdown:not(.is-measuring)"
const PREVIEW_SVG = ".easy-mermaid-preview > :not(.easy-mermaid-preview-pending) svg[aria-roledescription]"
const SCREENSHOTS = path.join(process.cwd(), "e2e-results", "screenshots")
const WINDOW = { width: 1280, height: 800 }
/** How far outside a focused field its focus ring reaches. */
const FOCUS_RING = 3

/** The sample each type opens with: its labels in the fields and the block it inserts. */
const SAMPLES = {
  flowchart: {
    labels: ["Start", "Do something", "Done"],
    block: ["flowchart TB", '    n1(["Start"])', '    n2["Do something"]', '    n3(["Done"])', "    n1 --> n2", "    n2 --> n3"],
  },
  sequence: {
    labels: ["Alice", "Bob"],
    block: ["sequenceDiagram", "    participant n1 as Alice", "    participant n2 as Bob", "    n1 ->> n2: Request", "    n2 -->> n1: Reply"],
  },
  state: {
    labels: ["Idle", "Running"],
    block: ["stateDiagram-v2", "    direction TB", '    state "Idle" as n1', '    state "Running" as n2', "    [*] --> n1", "    n1 --> n2", "    n2 --> [*]"],
  },
  mindmap: {
    labels: ["Topic", "Idea 1", "Detail", "Idea 2"],
    block: ["mindmap", '    n1(-"Topic"-)', '      n2(-"Idea 1"-)', '        n3(-"Detail"-)', '      n4(-"Idea 2"-)'],
  },
} as const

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

async function sizeWindow(page: Page, size = WINDOW): Promise<void> {
  await page.evaluate(({ width, height }) => window.require("@electron/remote").getCurrentWindow().setContentSize(width, height), size)
  await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([size.width, size.height])
}

async function runCommand(page: Page, id: string, title: string): Promise<Locator> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), id)).toBe(true)
  const modal = page.locator(".easy-mermaid-modal")
  await expect(modal).toBeVisible()
  await expect(modal.locator(".modal-title")).toHaveText(title)
  return modal
}

async function screenshot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SCREENSHOTS, name) })
}

const labels = (modal: Locator) => modal.locator(".easy-mermaid-node input[type=text]")

/** The labels in the node fields, in order. */
const labelValues = (modal: Locator) => labels(modal).evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))

/** Fails if the title, the first row or its dropdown (with its focus ring) is cut off at the top of the modal or the scrolling fields. */
async function expectTopRowWhole(modal: Locator): Promise<void> {
  const layout = await modal.evaluate((el) => {
    const form = el.querySelector(".easy-mermaid-form")
    const row = form?.querySelector(".setting-item")
    const select = row?.querySelector("select.dropdown:not(.is-measuring)")
    const title = el.querySelector(".modal-title")
    if (!form || !row || !select || !title) throw new Error("the modal is not laid out")
    const rect = (e: Element) => {
      const { top, bottom, left, right } = e.getBoundingClientRect()
      return { top, bottom, left, right }
    }
    return { modal: rect(el), form: rect(form), row: rect(row), select: rect(select), title: rect(title), rowText: row.textContent, scrollTop: form.scrollTop }
  })
  const detail = JSON.stringify(layout)
  expect(layout.rowText, "the first row is the diagram type").toContain("Diagram type")
  expect(layout.scrollTop, `the fields start at the top ${detail}`).toBe(0)
  expect(layout.title.top, `the title is inside the modal ${detail}`).toBeGreaterThanOrEqual(layout.modal.top)
  expect(layout.title.bottom, `the title is above the fields ${detail}`).toBeLessThanOrEqual(layout.form.top)
  expect(layout.row.top, `the first row is inside the fields ${detail}`).toBeGreaterThanOrEqual(layout.form.top)
  expect(layout.select.top - FOCUS_RING, `the dropdown's focus ring is not cut at the top ${detail}`).toBeGreaterThanOrEqual(layout.form.top)
  expect(layout.select.right + FOCUS_RING, `nor on the right ${detail}`).toBeLessThanOrEqual(layout.form.right)
}

async function showReadingView(page: Page): Promise<void> {
  await page.evaluate(async (file) => {
    await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
  }, NOTE)
}

const SHOTS: Record<keyof typeof SAMPLES, string> = {
  flowchart: "01-open-flowchart.png",
  sequence: "02-open-sequence.png",
  state: "03-open-state.png",
  mindmap: "04-open-mindmap.png",
}

for (const [type, sample] of Object.entries(SAMPLES) as [keyof typeof SAMPLES, (typeof SAMPLES)[keyof typeof SAMPLES]][]) {
  test(`opens with a ${type} sample already drawn, and inserts it as it is`, async ({ obsidian }) => {
    const { page } = obsidian
    await sizeWindow(page)
    await openNote(page, "Text\n", { line: 0, ch: 4 })
    const modal = await runCommand(page, INSERT, "Insert Mermaid diagram")
    const typeDropdown = modal.locator(DROPDOWN).first()
    await expect(typeDropdown, "a new modal starts on the flowchart").toHaveValue("flowchart")
    if (type !== "flowchart") {
      await typeDropdown.selectOption(type)
      await expect(page.locator(".easy-mermaid-discard-confirm"), "an untouched sample switches without asking").toHaveCount(0)
      await expect(typeDropdown).toHaveValue(type)
    }

    await expect.poll(() => labelValues(modal)).toEqual([...sample.labels])
    const preview = modal.locator(PREVIEW_SVG)
    await expect(preview).toHaveCount(1)
    for (const label of sample.labels) await expect(preview).toContainText(label)
    await expect(modal.locator(".easy-mermaid-preview-message")).toHaveCount(0)
    await expectTopRowWhole(modal)
    await screenshot(page, SHOTS[type])

    await modal.getByRole("button", { name: "Insert", exact: true }).click()
    await expect(modal).toHaveCount(0)
    expect(await page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())).toBe(["Text", "", "```mermaid", ...sample.block, "```", ""].join("\n"))
    await showReadingView(page)
    await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view")).toEqual([type])
  })
}

test("opens a block for editing with its own diagram, not the sample, and the top row whole", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  const block = ["flowchart LR", '    n1["Plan"]', '    n2(["Ship"])', '    n1 -->|"go"| n2']
  await openNote(page, ["Before", "", "```mermaid", ...block, "```", ""].join("\n"), { line: 3, ch: 2 })
  const modal = await runCommand(page, EDIT, "Edit Mermaid diagram")
  await expect.poll(() => labelValues(modal)).toEqual(["Plan", "Ship"])
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Ship")
  await expectTopRowWhole(modal)
  await screenshot(page, "05-edit-open.png")
})

test("asks before replacing a block opened for editing, even when it reads the same as the sample", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, ["```mermaid", ...SAMPLES.flowchart.block, "```", ""].join("\n"), { line: 1, ch: 2 })
  const modal = await runCommand(page, EDIT, "Edit Mermaid diagram")
  await expect.poll(() => labelValues(modal)).toEqual([...SAMPLES.flowchart.labels])
  const confirm = page.locator(".easy-mermaid-discard-confirm")

  await modal.locator(DROPDOWN).first().selectOption("mindmap")
  await expect(confirm).toContainText("replaces the current diagram")
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await modal.getByRole("button", { name: "Clear", exact: true }).click()
  await expect(confirm).toContainText("Clearing removes every node and link")
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await expect.poll(() => labelValues(modal)).toEqual([...SAMPLES.flowchart.labels])
})

test("switches an untouched sample to the new type's sample without asking, keeping the direction", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await runCommand(page, INSERT, "Insert Mermaid diagram")
  const direction = modal.locator(".setting-item", { hasText: "Direction" }).locator(DROPDOWN)
  await direction.selectOption("LR")
  await modal.locator(DROPDOWN).first().selectOption("state")
  await expect(page.locator(".easy-mermaid-discard-confirm"), "the direction moves to the new type, so nothing is lost").toHaveCount(0)
  await expect.poll(() => labelValues(modal)).toEqual(["Idle", "Running"])
  await expect(direction).toHaveValue("LR")
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Running")
  await expect(modal.locator(".easy-mermaid-code code")).toContainText("direction LR")
  await screenshot(page, "06-type-switch-no-confirm.png")
})

test("asks before switching once the sample has been changed", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await runCommand(page, INSERT, "Insert Mermaid diagram")
  const type = modal.locator(DROPDOWN).first()
  const confirm = page.locator(".easy-mermaid-discard-confirm")
  await labels(modal).nth(1).fill("Check the order")

  await type.selectOption("mindmap")
  await expect(confirm).toContainText("Switching the diagram type replaces the current diagram with a sample of the new type.")
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await expect(type).toHaveValue("flowchart")
  await expect.poll(() => labelValues(modal)).toEqual(["Start", "Check the order", "Done"])

  // Putting the label back makes it the untouched sample again.
  await labels(modal).nth(1).fill("Do something")
  await type.selectOption("mindmap")
  await expect(confirm).toHaveCount(0)
  await expect.poll(() => labelValues(modal)).toEqual([...SAMPLES.mindmap.labels])
})

test("clears the sample to start from an empty diagram", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await runCommand(page, INSERT, "Insert Mermaid diagram")
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Done")
  const clear = modal.getByRole("button", { name: "Clear", exact: true })
  await clear.click()

  await expect(modal.locator(".easy-mermaid-node")).toHaveCount(0)
  await expect(modal.locator(".easy-mermaid-link")).toHaveCount(0)
  await expect(modal.locator(".easy-mermaid-preview-message")).toHaveText("Add a node to see a preview.")
  await expect(modal.locator(PREVIEW_SVG)).toHaveCount(0)
  await expect(modal.getByRole("button", { name: "Insert", exact: true }), "nothing to insert").toBeDisabled()
  await expect(clear, "nothing left to clear").toBeDisabled()
  await expect(modal.getByRole("button", { name: "Add node" }), "focus moves on from the disabled button").toBeFocused()
  await expect(modal.locator(DROPDOWN).first(), "the type stays").toHaveValue("flowchart")
  await screenshot(page, "07-after-clear.png")

  await modal.getByRole("button", { name: "Add node" }).click()
  await expect.poll(() => labelValues(modal), "numbering starts over").toEqual(["Node 1"])
  await expect(clear).toBeEnabled()
})

test("asks before clearing a diagram that is no longer the sample", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await runCommand(page, INSERT, "Insert Mermaid diagram")
  const confirm = page.locator(".easy-mermaid-discard-confirm")
  await labels(modal).nth(0).fill("Begin")
  const clear = modal.getByRole("button", { name: "Clear", exact: true })

  await clear.click()
  await expect(confirm).toContainText("Clearing removes every node and link from the current diagram.")
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await expect(confirm).toHaveCount(0)
  await expect.poll(() => labelValues(modal)).toEqual(["Begin", "Do something", "Done"])

  await clear.click()
  await confirm.getByRole("button", { name: "Clear", exact: true }).click()
  await expect(modal.locator(".easy-mermaid-node")).toHaveCount(0)
  await expect(modal.locator(".easy-mermaid-link")).toHaveCount(0)
})

// Two columns (the owner's size and a short laptop) and one column (a narrow split screen).
for (const size of [WINDOW, { width: 1000, height: 480 }, { width: 760, height: 480 }]) {
  test(`shows the whole names at both ends of each link at ${size.width}x${size.height}`, async ({ obsidian }) => {
    const { page } = obsidian
    await sizeWindow(page, size)
    await openNote(page, "Text\n", { line: 0, ch: 0 })
    const modal = await runCommand(page, INSERT, "Insert Mermaid diagram")
    await expect(modal.locator(PREVIEW_SVG)).toContainText("Do something")
    const ends = await modal.locator(".easy-mermaid-link").evaluateAll((rows) => rows.flatMap((row) =>
      Array.from(row.querySelectorAll<HTMLSelectElement>("select.easy-mermaid-link-from:not(.is-measuring), select.easy-mermaid-link-to:not(.is-measuring)")).map((select) => {
        const style = getComputedStyle(select)
        const context = document.createElement("canvas").getContext("2d")
        if (!context) throw new Error("no canvas")
        // The `font` shorthand reads as "" when a longhand cannot be written in it, so build it from the parts.
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        const text = select.options[select.selectedIndex]?.text ?? ""
        const spacing = (parseFloat(style.letterSpacing) || 0) * text.length
        return { text, width: context.measureText(text).width + spacing, room: select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) }
      })))
    expect(ends.map((end) => end.text), "from and to of both links").toEqual(["Start", "Do something", "Do something", "Done"])
    for (const end of ends) expect(end.width, `"${end.text}" fits without an ellipsis ${JSON.stringify(end)}`).toBeLessThanOrEqual(end.room)
    // From and to share the first line; the link style and the label sit on the line below.
    const row = modal.locator(".easy-mermaid-link").first()
    const part = async (role: string) => {
      const rect = await row.locator(`.easy-mermaid-link-${role}:not(.is-measuring)`).boundingBox()
      if (!rect) throw new Error(`no ${role} in the link row`)
      return rect
    }
    const top = async (role: string) => (await part(role)).y
    const [from, to, remove, rowBox] = [await part("from"), await part("to"), await part("remove"), await row.boundingBox()]
    if (!rowBox) throw new Error("the link row is not laid out")
    expect(from.x + from.width, "from stays left of to").toBeLessThanOrEqual(to.x)
    expect(to.x + to.width, "to stays left of the remove button").toBeLessThanOrEqual(remove.x)
    expect(remove.x + remove.width, "the row's parts stay inside the row").toBeLessThanOrEqual(rowBox.x + rowBox.width + 1)
    expect(await top("to"), "to is beside from").toBeCloseTo(await top("from"), 0)
    expect(await top("style"), "the style is below the ends").toBeGreaterThan(await top("from"))
    expect(await top("label"), "the label is beside the style").toBeCloseTo(await top("style"), 0)
    if (size === WINDOW) await screenshot(page, "08-link-row-after.png")
  })
}
