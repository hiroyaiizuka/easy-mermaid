import fs from "node:fs"
import path from "node:path"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID } from "../obsidian/paths"

const COMMAND = `${PLUGIN_ID}:insert-diagram`
const NOTE = "Note.md"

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

async function openModal(page: Page): Promise<Locator> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), COMMAND)).toBe(true)
  const modal = page.locator(".easy-mermaid-modal")
  await expect(modal).toBeVisible()
  return modal
}

/** The modal opens with a small sample; tests that build a diagram from nothing clear it first. */
async function clearDiagram(modal: Locator): Promise<void> {
  await modal.getByRole("button", { name: "Clear", exact: true }).click()
  await expect(modal.locator(".easy-mermaid-node")).toHaveCount(0)
  await expect(modal.locator(".easy-mermaid-link")).toHaveCount(0)
}

// Obsidian can put a hidden copy of a dropdown next to it to measure its width.
const DROPDOWN = "select.dropdown:not(.is-measuring)"

// The parts of a link row, by role (the row lays them out in two lines).
const LINK_FROM = "select.easy-mermaid-link-from:not(.is-measuring)"
const LINK_STYLE = "select.easy-mermaid-link-style:not(.is-measuring)"
const LINK_TO = "select.easy-mermaid-link-to:not(.is-measuring)"

// The preview keeps a render in progress hidden until it replaces the shown one.
const PREVIEW_SVG = ".easy-mermaid-preview > :not(.easy-mermaid-preview-pending) svg[aria-roledescription]"

const editorText = (page: Page) => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())

test("builds a flowchart in the modal and inserts it at the cursor", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Before after\n", { line: 0, ch: 7 })
  const modal = await openModal(page)
  await clearDiagram(modal)

  const insert = modal.getByRole("button", { name: "Insert", exact: true })
  await expect(insert, "nothing to insert without a node").toBeDisabled()

  await buildDiagram(modal, ["Start", "Done"], [[0, 1]])
  await modal.locator(`.easy-mermaid-link ${LINK_STYLE}`).selectOption("dotted")
  await modal.locator(".easy-mermaid-link input[type=text]").fill("go")

  const preview = modal.locator(PREVIEW_SVG)
  await expect(preview).toHaveCount(1)
  await expect(preview).toContainText("Done")
  await expect(preview).toContainText("go")

  await insert.click()
  await expect(modal).toHaveCount(0)
  expect(await editorText(page)).toBe(
    [
      "Before",
      "",
      "```mermaid",
      "flowchart TB",
      '    n1["Start"]',
      '    n2["Done"]',
      '    n1 -.->|"go"| n2',
      "```",
      "",
      "after",
      "",
    ].join("\n"),
  )

  await page.evaluate(async (file) => {
    await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
  }, NOTE)
  await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view")).toEqual(["flowchart"])
})

test("builds a sequence diagram without a direction and inserts it", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const modal = await openModal(page)
  await modal.locator(DROPDOWN).first().selectOption("sequence")
  await expect(modal.locator(".setting-item", { hasText: "Direction" }), "no direction to pick").toBeHidden()
  await clearDiagram(modal)

  await modal.getByRole("button", { name: "Add participant" }).click()
  await modal.getByRole("button", { name: "Add participant" }).click()
  const nodes = modal.locator(".easy-mermaid-node")
  await nodes.nth(0).locator("input[type=text]").fill("Client")
  await nodes.nth(1).locator("input[type=text]").fill("Server")
  await nodes.nth(1).locator(DROPDOWN).selectOption("actor")
  expect(await nodes.nth(0).locator(`${DROPDOWN} option`).allTextContents()).toEqual(["Box", "Stick figure"])

  await modal.getByRole("button", { name: "Add message" }).click()
  const message = modal.locator(".easy-mermaid-link").last()
  expect(await message.locator(LINK_STYLE).locator("option").allTextContents()).toHaveLength(6)
  await message.locator(LINK_STYLE).selectOption("async")
  await message.locator("input[type=text]").fill("ping: #1;")

  const preview = modal.locator(PREVIEW_SVG)
  await expect(preview).toContainText("ping: #1;")
  await expect(preview).toContainText("Server")
  await modal.locator(".easy-mermaid-link input[type=text]").fill("pong")
  await expect(preview, "redrawn after the label changed").toContainText("pong")

  await modal.getByRole("button", { name: "Insert", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await editorText(page)).toBe(
    [
      "Text",
      "",
      "```mermaid",
      "sequenceDiagram",
      "    participant n1 as Client",
      "    actor n2 as Server",
      "    n1 -) n2: pong",
      "```",
      "",
    ].join("\n"),
  )
  await showReadingView(page, ["sequence"])
})

test("builds a state diagram with start and end points and inserts it", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const modal = await openModal(page)
  const direction = modal.locator(".setting-item", { hasText: "Direction" }).locator(DROPDOWN)
  await direction.selectOption("LR")
  await modal.locator(DROPDOWN).first().selectOption("sequence")
  await modal.locator(DROPDOWN).first().selectOption("state")
  await expect(direction, "the direction picked for the flowchart carries over a sequence diagram").toHaveValue("LR")
  await clearDiagram(modal)

  await modal.getByRole("button", { name: "Add state" }).click()
  await modal.getByRole("button", { name: "Add state" }).click()
  const nodes = modal.locator(".easy-mermaid-node")
  await nodes.nth(0).locator("input[type=text]").fill("Idle")
  await nodes.nth(1).locator(DROPDOWN).selectOption("choice")

  for (const [from, to, label] of [["[*]", "n1", ""], ["n1", "n2", "check"], ["n2", "[*]", "done: yes"]]) {
    await modal.getByRole("button", { name: "Add transition" }).click()
    const row = modal.locator(".easy-mermaid-link").last()
    await row.locator(LINK_FROM).selectOption(from)
    await row.locator(LINK_TO).selectOption(to)
    await row.locator("input[type=text]").fill(label)
  }
  const row = modal.locator(".easy-mermaid-link").first()
  expect(await row.locator(LINK_FROM).locator("option").allTextContents()).toEqual(["Start [*]", "Idle", "State 2"])
  expect(await row.locator(LINK_TO).locator("option").allTextContents()).toEqual(["Idle", "State 2", "End [*]"])

  const preview = modal.locator(PREVIEW_SVG)
  await expect(preview).toContainText("done: yes")
  await nodes.nth(0).locator("input[type=text]").fill("Waiting")
  await expect(preview, "redrawn after the label changed").toContainText("Waiting")

  await modal.getByRole("button", { name: "Insert", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await editorText(page)).toBe(
    [
      "Text",
      "",
      "```mermaid",
      "stateDiagram-v2",
      "    direction LR",
      '    state "Waiting" as n1',
      "    state n2 <<choice>>",
      "    [*] --> n1",
      "    n1 --> n2 : check",
      "    n2 --> [*] : done#58; yes",
      "```",
      "",
    ].join("\n"),
  )
  await showReadingView(page, ["state"])
})

test("builds a mind map as a tree of topics and inserts it", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const modal = await openModal(page)
  await modal.locator(DROPDOWN).first().selectOption("mindmap")
  await expect(modal.locator(".setting-item", { hasText: "Direction" }), "no direction to pick").toBeHidden()
  await expect(modal.getByRole("button", { name: /^Add (link|message|transition)$/ }), "no links in a tree").toHaveCount(0)
  await clearDiagram(modal)

  const addTopic = modal.getByRole("button", { name: "Add topic" })
  const rows = modal.locator(".easy-mermaid-node")
  const label = (i: number) => rows.nth(i).locator("input[type=text]")
  const shape = (i: number) => rows.nth(i).locator(DROPDOWN).nth(0)
  const parent = (i: number) => rows.nth(i).locator(`${DROPDOWN}.easy-mermaid-parent`)

  // The first topic is the root; each new topic goes under the row touched last.
  await addTopic.click()
  await label(0).fill("Plan (v1)")
  await addTopic.click()
  await addTopic.click()
  await label(1).fill("Goals")
  await addTopic.click()
  await expect(rows).toHaveCount(4)
  await label(2).fill("Ship #1; now")
  await label(3).fill("Risks")
  await addTopic.click()
  await label(4).fill("Late")
  expect(await shape(0).locator("option").allTextContents()).toEqual(["Default", "Square", "Rounded", "Circle", "Bang", "Cloud", "Hexagon"])
  await shape(2).selectOption("rounded")
  await shape(3).selectOption("hexagon")
  await shape(4).selectOption("bang")

  await expect(parent(0), "the root has no parent to pick").toBeDisabled()
  await expect(parent(0)).toHaveText("(root)")
  expect(await parent(1).locator("option").allTextContents(), "not itself or a topic below it").toEqual(["Plan (v1)", "Risks", "Late"])
  const lefts = await rows.locator("input[type=text]").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)))
  expect(lefts[1], "children of the root line up").toBe(lefts[3])
  expect(lefts[2], "grandchildren line up").toBe(lefts[4])
  const indent = await rows.evaluateAll((els) => els.map((el) => [el.style.cssText, getComputedStyle(el).paddingInlineStart, el.className]))
  expect(lefts[1], `a child sits right of the root ${JSON.stringify(indent)}`).toBeGreaterThan(lefts[0])
  expect(lefts[2], "a grandchild sits right of its parent").toBeGreaterThan(lefts[1])

  const preview = modal.locator(PREVIEW_SVG)
  await expect(preview).toContainText("Ship #1; now")
  await label(4).fill("Too late")
  await expect(preview, "redrawn after the label changed").toContainText("Too late")

  await modal.getByRole("button", { name: "Insert", exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect(await editorText(page)).toBe(
    [
      "Text",
      "",
      "```mermaid",
      "mindmap",
      '    n1(-"Plan (v1)"-)',
      '      n2(-"Goals"-)',
      '        n4("Ship #35;1#59; now")',
      '      n3{{"Risks"}}',
      '        n5))"Too late"((',
      "```",
      "",
    ].join("\n"),
  )
  await showReadingView(page, ["mindmap"])
  const drawn = page.locator(".markdown-reading-view svg[aria-roledescription]")
  for (const text of ["Plan (v1)", "Goals", "Ship #1; now", "Risks", "Too late"]) await expect(drawn).toContainText(text)
  const shapes = await drawn.locator("g.pele-node").evaluateAll((els) => els.map((el) => el.getAttribute("class")))
  for (const kind of ["branch", "rounded", "hex", "bang"]) {
    expect(shapes.some((c) => c?.split(" ").includes(`pele-shape-${kind}`)), `${kind} is drawn`).toBe(true)
  }
})

test("removes a topic with the topics below it", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await openModal(page)
  await modal.locator(DROPDOWN).first().selectOption("mindmap")
  await clearDiagram(modal)
  const addTopic = modal.getByRole("button", { name: "Add topic" })
  const rows = modal.locator(".easy-mermaid-node")
  await addTopic.click()
  await addTopic.click()
  await rows.nth(1).locator("input[type=text]").focus()
  await addTopic.click()
  await addTopic.click()
  await rows.nth(0).locator("input[type=text]").focus()
  await addTopic.click()
  await expect(rows).toHaveCount(5)

  const remove = rows.nth(1).locator(".clickable-icon")
  await expect(remove, "the row says what else goes").toHaveAttribute("aria-label", "Remove topic and the 2 below it")
  await remove.click()
  await expect(rows).toHaveCount(2)
  expect(await rows.locator("input[type=text]").evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual(["Topic 1", "Topic 5"])
})

test("asks before switching the diagram type clears the diagram", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await openModal(page)
  const type = modal.locator(DROPDOWN).first()
  const confirm = page.locator(".easy-mermaid-discard-confirm")
  await clearDiagram(modal)
  await buildDiagram(modal, ["Start", "Done"], [[0, 1]])

  await type.selectOption("mindmap")
  await expect(confirm).toContainText("Switching the diagram type replaces the current diagram with a sample of the new type.")
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await expect(confirm).toHaveCount(0)
  await expect(type, "back to the type being edited").toHaveValue("flowchart")
  await expect(modal.locator(".easy-mermaid-node")).toHaveCount(2)
  await expect(modal.locator(".easy-mermaid-link")).toHaveCount(1)
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Done")

  await type.selectOption("mindmap")
  await page.keyboard.press("Escape")
  await expect(confirm, "Escape keeps editing too").toHaveCount(0)
  await expect(modal, "and leaves the diagram modal open").toBeVisible()
  await expect(type).toHaveValue("flowchart")
  await expect(modal.locator(".easy-mermaid-node")).toHaveCount(2)

  await type.selectOption("sequence")
  await confirm.getByRole("button", { name: "Switch", exact: true }).click()
  await expect(confirm).toHaveCount(0)
  await expect(type).toHaveValue("sequence")
  await expect.poll(() => modal.locator(".easy-mermaid-node input[type=text]").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value)), "the old diagram is gone; the sample took its place").toEqual(["Alice", "Bob"])
  await expect(modal.getByRole("button", { name: "Add participant" })).toBeVisible()

  await clearDiagram(modal)
  await type.selectOption("state")
  await expect(modal.getByRole("button", { name: "Add state" }), "nothing to lose, so no question").toBeVisible()
  await expect(confirm).toHaveCount(0)

  // A transition from start to end outlives the last state, and is still something to lose.
  await clearDiagram(modal)
  await modal.getByRole("button", { name: "Add state" }).click()
  await modal.getByRole("button", { name: "Add transition" }).click()
  const transition = modal.locator(".easy-mermaid-link")
  await transition.locator(LINK_FROM).selectOption("[*]")
  await transition.locator(LINK_TO).selectOption("[*]")
  await modal.locator(".easy-mermaid-node .clickable-icon").click()
  await expect(modal.locator(".easy-mermaid-node")).toHaveCount(0)
  await expect(transition).toHaveCount(1)
  await type.selectOption("flowchart")
  await expect(confirm).toContainText("Switching the diagram type replaces the current diagram with a sample of the new type.")
  await confirm.getByRole("button", { name: "Keep editing" }).click()
  await expect(transition).toHaveCount(1)
})

/** Adds nodes with these labels and links between them, the way a user would. */
async function buildDiagram(modal: Locator, labels: string[], links: [from: number, to: number][]): Promise<void> {
  for (const label of labels) {
    await modal.getByRole("button", { name: "Add node" }).click()
    await modal.locator(".easy-mermaid-node input[type=text]").last().fill(label)
  }
  for (const [from, to] of links) {
    await modal.getByRole("button", { name: "Add link" }).click()
    const row = modal.locator(".easy-mermaid-link").last()
    await row.locator(LINK_FROM).selectOption(`n${from + 1}`)
    await row.locator(LINK_TO).selectOption(`n${to + 1}`)
  }
}

interface Size { width: number; height: number }

/** The size the owner's observation found too small for the old one-column modal. */
const OBSERVED_SIZE: Size = { width: 1280, height: 800 }

async function sizeWindow(page: Page, size = OBSERVED_SIZE): Promise<void> {
  await page.evaluate(({ width, height }) => window.require("@electron/remote").getCurrentWindow().setContentSize(width, height), size)
  await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([size.width, size.height])
}

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox()
  if (!rect) throw new Error("not laid out")
  return rect
}

test("redraws the preview when a label changes", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await openModal(page)
  await clearDiagram(modal)
  await buildDiagram(modal, ["Start", "Done"], [[0, 1]])
  const preview = modal.locator(PREVIEW_SVG)
  await expect(preview).toContainText("Done")

  await modal.locator(".easy-mermaid-node input[type=text]").nth(1).fill("Finished")
  await expect(preview).toContainText("Finished")
  await expect(preview).not.toContainText("Done")
})

/** Fails unless the element lies inside the window and nothing covers or clips its middle. */
async function expectInView(name: string, locator: Locator, viewport: Size): Promise<void> {
  const rect = await box(locator)
  expect(rect.x, `${name} left`).toBeGreaterThanOrEqual(0)
  expect(rect.y, `${name} top`).toBeGreaterThanOrEqual(0)
  expect(rect.y + rect.height, `${name} bottom`).toBeLessThanOrEqual(viewport.height)
  expect(rect.x + rect.width, `${name} right`).toBeLessThanOrEqual(viewport.width)
  const onTop = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return !!hit && (el === hit || el.contains(hit))
  })
  expect(onTop, `${name} is not covered or clipped`).toBe(true)
}

/** Fails if the modal or its content overflows, which would let them scroll the diagram away. */
async function expectNoModalScroll(modal: Locator): Promise<void> {
  for (const [name, locator] of [["modal", modal], ["modal content", modal.locator(".modal-content")]] as const) {
    const { scrollHeight, clientHeight } = await locator.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }))
    // scrollHeight and clientHeight are rounded, so a fractional height can differ by a pixel.
    expect(scrollHeight, `the ${name} does not overflow`).toBeLessThanOrEqual(clientHeight + 1)
  }
}

test("keeps the preview and the Insert button in view without scrolling", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await openModal(page)
  await clearDiagram(modal)
  await buildDiagram(modal, ["Start", "Decide?", "Done"], [[0, 1], [1, 2], [1, 0]])
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Decide?")

  await expectInView("preview", modal.locator(".easy-mermaid-preview"), OBSERVED_SIZE)
  await expectInView("diagram", modal.locator(PREVIEW_SVG), OBSERVED_SIZE)
  await expectInView("Insert button", modal.getByRole("button", { name: "Insert", exact: true }), OBSERVED_SIZE)
  await expectNoModalScroll(modal)
})

// Short windows: two columns (a small laptop, the size from the two-column modal's observation) and one column (a narrow split screen).
for (const size of [{ width: 1000, height: 480 }, { width: 1000, height: 420 }, { width: 760, height: 480 }, { width: 760, height: 420 }]) {
  test(`keeps the diagram and the Insert button in view while the fields scroll at ${size.width}x${size.height}`, async ({ obsidian }) => {
    const { page } = obsidian
    await sizeWindow(page, size)
    await openNote(page, "Text\n", { line: 0, ch: 0 })
    const modal = await openModal(page)
    await clearDiagram(modal)
    await buildDiagram(modal, ["Start", "Decide?", "Done"], [[0, 1], [1, 2], [1, 0]])
    const diagram = modal.locator(PREVIEW_SVG)
    await expect(diagram).toContainText("Decide?")
    const insert = modal.getByRole("button", { name: "Insert", exact: true })

    const form = modal.locator(".easy-mermaid-form")
    const [previewBox, formBox] = [await box(modal.locator(".easy-mermaid-preview")), await box(form)]
    if (size.width >= 900) expect(previewBox.x, "two columns: the diagram is right of the fields").toBeGreaterThan(formBox.x)
    else expect(previewBox.y, "one column: the diagram is above the fields").toBeLessThan(formBox.y)
    for (const end of ["top", "bottom"] as const) {
      const scrolled = await form.evaluate((el, end) => {
        el.scrollTop = end === "top" ? 0 : el.scrollHeight
        return el.scrollTop
      }, end)
      if (end === "bottom") expect(scrolled, "the fields scroll on their own").toBeGreaterThan(0)
      await expectInView(`diagram with the fields at the ${end}`, diagram, size)
      await expectInView(`Insert button with the fields at the ${end}`, insert, size)
    }
    const fieldsHeight = await form.evaluate((el) => el.clientHeight)
    const rowHeight = (await box(modal.locator(".easy-mermaid-node").first())).height
    expect(fieldsHeight, "the fields show at least one whole row").toBeGreaterThanOrEqual(rowHeight)

    await modal.locator(".easy-mermaid-code summary").click()
    await expect(modal.locator(".easy-mermaid-code")).toHaveAttribute("open", "")
    await expectInView("diagram with the code open", diagram, size)
    await expectInView("Insert button with the code open", insert, size)
    const frame = await box(modal.locator(".easy-mermaid-preview"))
    expect(frame.height, "the diagram frame stays tall enough to read with the code open").toBeGreaterThanOrEqual(120)
    await expectNoModalScroll(modal)
  })
}

test("shrinks a tall diagram to fit the preview", async ({ obsidian }) => {
  const { page } = obsidian
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const modal = await openModal(page)
  await clearDiagram(modal)
  const labels = Array.from({ length: 10 }, (_, i) => `Step ${i + 1}`)
  await buildDiagram(modal, labels, labels.slice(1).map((_, i) => [i, i + 1]))
  const svg = modal.locator(PREVIEW_SVG)
  await expect(svg).toContainText("Step 10")

  const frame = await modal.locator(".easy-mermaid-preview").evaluate((el) => ({
    width: el.clientWidth,
    height: el.clientHeight,
    scrolls: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
  }))
  const drawn = await box(svg)
  expect(drawn.width, "diagram width").toBeLessThanOrEqual(frame.width)
  expect(drawn.height, "diagram height").toBeLessThanOrEqual(frame.height)
  expect(frame.scrolls, "the whole diagram shows without scrolling the preview").toBe(false)
  expect(drawn.y + drawn.height, "diagram bottom is in the window").toBeLessThanOrEqual(OBSERVED_SIZE.height)
})

const NODE_BLOCK = ["```mermaid", "flowchart TB", '    n1["Node 1"]', "```"]

/** Inserts a diagram with one node at the cursor the note was opened with. */
async function insertOneNode(page: Page, modal: Locator): Promise<void> {
  await clearDiagram(modal)
  await modal.getByRole("button", { name: "Add node" }).click()
  await modal.getByRole("button", { name: "Insert", exact: true }).click()
  await expect(modal).toHaveCount(0)
}

async function showReadingView(page: Page, kinds = ["flowchart"]): Promise<void> {
  await page.evaluate(async (file) => {
    await window.e2eLeaf?.setViewState({ type: "markdown", state: { file, mode: "preview" }, active: true })
  }, NOTE)
  await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view")).toEqual(kinds)
}

test("keeps the list going when inserted in a list item", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "- first\n- second\n- third\n", { line: 1, ch: 8 })
  await insertOneNode(page, await openModal(page))
  expect(await editorText(page)).toBe(
    ["- first", "- second", "", ...NODE_BLOCK.map((line) => `  ${line}`), "- third", ""].join("\n"),
  )

  await showReadingView(page)
  const reading = page.locator(".markdown-reading-view")
  await expect(reading.locator("ul"), "one list, not two").toHaveCount(1)
  await expect(reading.locator("ul > li")).toHaveText([/first/, /second/, /third/])
  await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view ul > li:nth-child(2)")).toEqual(["flowchart"])
})

const BLOCKS: { name: string; body: string[]; cursor: { line: number; ch: number }; check: (page: Page) => Promise<void> }[] = [
  {
    name: "a math block",
    body: ["$$", "x^2", "$$"],
    cursor: { line: 3, ch: 2 },
    check: (page) => expect(page.locator(".markdown-reading-view .math-block")).toHaveCount(1),
  },
  {
    name: "a comment",
    body: ["%%", "secret", "%%"],
    cursor: { line: 3, ch: 3 },
    check: (page) => expect(page.locator(".markdown-reading-view")).not.toContainText("secret"),
  },
  {
    name: "an HTML block",
    body: ['<div class="box">', "inside", "</div>"],
    cursor: { line: 3, ch: 3 },
    check: async (page) => {
      await expect(page.locator(".markdown-reading-view div.box")).toHaveText("inside")
      await expect(page.locator(".markdown-reading-view div.box svg")).toHaveCount(0)
    },
  },
  {
    name: "indented code",
    body: ["    code line", "    more code"],
    cursor: { line: 2, ch: 6 },
    check: (page) => expect(page.locator(".markdown-reading-view pre code")).toHaveText("code line\nmore code\n"),
  },
]

for (const { name, body, cursor, check } of BLOCKS) {
  test(`goes after ${name} when the cursor is inside it`, async ({ obsidian }) => {
    const { page } = obsidian
    await openNote(page, ["Before", "", ...body, "", "After", ""].join("\n"), cursor)
    await insertOneNode(page, await openModal(page))
    expect(await editorText(page)).toBe(["Before", "", ...body, "", ...NODE_BLOCK, "", "After", ""].join("\n"))

    await showReadingView(page)
    await check(page)
  })
}

const QUOTED_BLOCKS = [
  { name: "a math block", body: ["$$", "x^2", "$$"], check: ".callout .math-block" },
  { name: "a comment", body: ["%%", "secret", "%%"], check: null },
]

for (const { name, body, check } of QUOTED_BLOCKS) {
  test(`goes after ${name} inside a callout and stays in the callout`, async ({ obsidian }) => {
    const { page } = obsidian
    const quoted = ["> [!note] Title", ...body.map((line) => `> ${line}`)]
    await openNote(page, [...quoted, "", "After", ""].join("\n"), { line: 2, ch: 3 })
    await insertOneNode(page, await openModal(page))
    expect(await editorText(page)).toBe([...quoted, "> ", ...NODE_BLOCK.map((line) => `> ${line}`), "", "After", ""].join("\n"))

    await showReadingView(page)
    await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view .callout")).toEqual(["flowchart"])
    if (check) await expect(page.locator(`.markdown-reading-view ${check}`)).toHaveCount(1)
    else await expect(page.locator(".markdown-reading-view")).not.toContainText("secret")
  })
}

test("goes after a code block inside a callout and stays in the callout", async ({ obsidian }) => {
  const { page } = obsidian
  // The editor leaves the inside of a quote unparsed, so this runs the parser again on it.
  await openNote(page, "> [!note] Title\n> ```js\n> code\n> ```\n\nAfter\n", { line: 2, ch: 4 })
  await insertOneNode(page, await openModal(page))
  expect(await editorText(page)).toBe(
    ["> [!note] Title", "> ```js", "> code", "> ```", "> ", ...NODE_BLOCK.map((line) => `> ${line}`), "", "After", ""].join("\n"),
  )

  await showReadingView(page)
  await expect(page.locator(".markdown-reading-view .callout pre code")).toHaveText("code\n")
  await expect.poll(() => drawnDiagramKinds(page, ".markdown-reading-view .callout")).toEqual(["flowchart"])
})

test("inserts after the same paragraph when the note changes while the modal is open", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Intro\n\nTarget paragraph\n\nOutro\n", { line: 2, ch: 16 })
  const modal = await openModal(page)
  // Lines come and go ahead of the cursor, as a sync or another pane would do it. The old
  // line 2 now falls inside the new code block.
  await page.evaluate(() => {
    const editor = window.e2eLeaf?.view.editor
    editor?.replaceRange("```\nsome code\nmore code\n```\n\n", { line: 0, ch: 0 })
    editor?.replaceRange("", { line: 5, ch: 0 }, { line: 7, ch: 0 })
  })
  expect(await editorText(page)).toBe("```\nsome code\nmore code\n```\n\nTarget paragraph\n\nOutro\n")

  await insertOneNode(page, modal)
  expect(await editorText(page)).toBe(
    ["```", "some code", "more code", "```", "", "Target paragraph", "", ...NODE_BLOCK, "", "Outro", ""].join("\n"),
  )
})

const CLOSERS: Record<string, (page: Page, modal: Locator) => Promise<void>> = {
  "the cancel button": (_page, modal) => modal.getByRole("button", { name: "Cancel" }).click(),
  Escape: (page) => page.keyboard.press("Escape"),
  "the close button": (page, modal) => modal.locator(".modal-header-button", { has: page.locator(".lucide-x") }).click(),
}

for (const [closer, close] of Object.entries(CLOSERS)) {
  test(`leaves the note untouched when closed with ${closer}`, async ({ obsidian }) => {
    const { page, vaultDir } = obsidian
    const body = "Untouched line\n"
    await openNote(page, body, { line: 0, ch: 9 })
    const modal = await openModal(page)
    await modal.getByRole("button", { name: "Add node" }).click()
    await expect(modal.locator(PREVIEW_SVG)).toHaveCount(1)

    await close(page, modal)
    await expect(modal).toHaveCount(0)
    expect(await editorText(page)).toBe(body)
    // Save now instead of waiting for Obsidian's delayed save, so the file on disk is final.
    await page.evaluate(() => window.e2eLeaf?.view.save?.())
    expect(fs.readFileSync(path.join(vaultDir, NOTE), "utf8")).toBe(body)
  })
}

/** The command names the command palette suggests for `query`. */
async function paletteSuggestions(page: Page, query: string): Promise<string[]> {
  expect(await page.evaluate(() => window.app.commands.executeCommandById("command-palette:open"))).toBe(true)
  const prompt = page.locator(".prompt")
  await prompt.locator(".prompt-input").fill(query)
  await expect(prompt.locator(".suggestion-item, .suggestion-empty").first()).toBeVisible()
  const names = await prompt.locator(".suggestion-item").allInnerTexts()
  await page.keyboard.press("Escape")
  await expect(prompt).toHaveCount(0)
  return names
}

test("is offered in the command palette only while a note is open in an editor", async ({ obsidian }) => {
  const { page } = obsidian
  const ours = (names: string[]) => names.filter((name) => name.includes("Insert Mermaid diagram"))
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  expect(ours(await paletteSuggestions(page, "Insert Mermaid diagram"))).toHaveLength(1)

  await page.evaluate(() => window.app.workspace.detachLeavesOfType("markdown"))
  // The active editor is updated after the leaves go, not during the call.
  await expect.poll(() => page.evaluate(() => window.app.workspace.activeEditor?.editor === undefined)).toBe(true)
  expect(ours(await paletteSuggestions(page, "Insert Mermaid diagram"))).toEqual([])
})

test("says where the diagram went when it had to go above an unclosed HTML element far from the cursor", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "text <div>open\n\na\n\nb\n\nc\n", { line: 6, ch: 1 })
  await insertOneNode(page, await openModal(page))
  await expect(page.locator(".notice", { hasText: "Inserted the diagram above the unclosed HTML element" })).toBeVisible()
  const text = (await editorText(page)) ?? ""
  expect(text.indexOf("```mermaid"), "the diagram is above the element").toBeLessThan(text.indexOf("<div>"))
})
