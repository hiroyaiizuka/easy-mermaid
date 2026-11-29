import fs from "node:fs"
import path from "node:path"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { drawnDiagramKinds } from "../obsidian/diagrams"
import { PLUGIN_ID } from "../obsidian/paths"

// "Send Mermaid block to canvas", and "Send to canvas" after choosing a part in the parts library.
// Screenshots of a canvas right after a part lands on it go to
// e2e-results/screenshots/ (CI uploads them even when green).

const SEND = `${PLUGIN_ID}:send-to-canvas`
const LIBRARY = `${PLUGIN_ID}:insert-from-library`
const HOST = "Host.md"
const PART = "Mermaid/Login flow.md"
// The shape the GUI writes (Insert Mermaid diagram), so this block is "made by the GUI".
const GUI_BLOCK = '```mermaid\nflowchart TB\n    n1["Start"]\n    n2["Done"]\n    n1 --> n2\n```'
const HOST_BODY = `Intro\n\n${GUI_BLOCK}\n\nOutro\n`
const PART_BODY = `${GUI_BLOCK}\n`
const PART_BODY_EDITED = PART_BODY.replace("Done", "Finished")
const BOARD = "Board.canvas"
const BOARD_DATA = {
  nodes: [
    { id: "aaaaaaaaaaaaaaaa", type: "text", text: "Existing", x: 0, y: 0, width: 200, height: 100 },
    { id: "bbbbbbbbbbbbbbbb", type: "text", text: "Other", x: 0, y: 200, width: 200, height: 100 },
  ],
  edges: [{ id: "cccccccccccccccc", fromNode: "aaaaaaaaaaaaaaaa", fromSide: "bottom", toNode: "bbbbbbbbbbbbbbbb", toSide: "top" }],
  metadata: { kept: true },
}
const PICKER = ".easy-mermaid-canvas-picker"
const KIND = ".easy-mermaid-node-kind"
const ACTION = ".easy-mermaid-library-action"
const SCREENSHOTS = path.join(process.cwd(), "e2e-results", "screenshots")
const WINDOW = { width: 1280, height: 800 }

interface CanvasNodeInfo {
  type: string
  file?: string
  text?: string
  x: number
  y: number
  width: number
  height: number
  drawn: string
}

async function seed(page: Page, files: Record<string, string>): Promise<void> {
  await page.evaluate(async (files) => {
    const { vault } = window.app
    for (const [file, body] of Object.entries(files)) {
      const folder = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : ""
      if (folder && !(await vault.adapter.exists(folder))) await vault.createFolder(folder)
      await vault.create(file, body)
    }
  }, files)
}

async function openNote(page: Page, file: string, cursor: { line: number; ch: number }): Promise<void> {
  await page.evaluate(
    async ({ file, cursor }) => {
      const leaf = window.app.workspace.getLeaf("tab")
      await leaf.setViewState({ type: "markdown", state: { file, mode: "source", source: true }, active: true })
      window.e2eLeaf = leaf
      const { editor } = leaf.view
      if (!editor) throw new Error(`${file} did not open in an editor`)
      editor.setCursor(cursor)
    },
    { file, cursor },
  )
}

async function openCanvas(page: Page, file: string): Promise<void> {
  await page.evaluate(async (file) => {
    const leaf = window.app.workspace.getLeaf("tab")
    await leaf.setViewState({ type: "canvas", state: { file }, active: true })
    window.e2eLeaf = leaf
    window.e2eCanvasLeaf = leaf
  }, file)
}

async function run(page: Page, command: string): Promise<void> {
  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), command)).toBe(true)
}

async function pick(page: Page, modal: string, title: string): Promise<void> {
  const prompt = page.locator(modal)
  await expect(prompt).toBeVisible()
  await prompt.locator(".suggestion-item", { has: page.locator(".suggestion-title", { hasText: title }) }).click()
  await expect(prompt).toHaveCount(0)
}

const readVault = (page: Page, file: string) =>
  page.evaluate(async (file) => {
    const { adapter } = window.app.vault
    return (await adapter.exists(file)) ? adapter.read(file) : null
  }, file)

const readCanvas = async (page: Page, file: string) => {
  const text = await readVault(page, file)
  return text === null ? null : (JSON.parse(text) as typeof BOARD_DATA & { nodes: Record<string, unknown>[] })
}

const editorText = (page: Page) => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())

/** The nodes of the canvas open in window.e2eCanvasLeaf, read through the view (not the file). */
const openCanvasNodes = (page: Page) =>
  page.evaluate(() => {
    const view = window.e2eCanvasLeaf?.view as unknown as {
      canvas: { nodes: Map<string, { nodeEl: HTMLElement; getData(): Record<string, unknown> }> }
    }
    return [...view.canvas.nodes.values()].map((node) => {
      const data = node.getData()
      return {
        ...(data as Omit<CanvasNodeInfo, "drawn">),
        drawn: node.nodeEl.querySelector("svg[aria-roledescription]")?.textContent ?? "",
      }
    })
  })

async function screenshot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SCREENSHOTS, name) })
}

async function sizeWindow(page: Page): Promise<void> {
  await page.evaluate(({ width, height }) => {
    window.require("@electron/remote").getCurrentWindow().setContentSize(width, height)
  }, WINDOW)
  await expect.poll(() => page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))).toEqual(WINDOW)
}

test("extracts a GUI block, makes a canvas next to the note, and places a file node that draws the part", async ({
  obsidian,
}) => {
  const { page } = obsidian
  await sizeWindow(page)
  await seed(page, { [HOST]: HOST_BODY })
  await openNote(page, HOST, { line: 3, ch: 2 })
  await run(page, SEND)

  const nameModal = page.locator(".easy-mermaid-part-name-modal")
  await expect(nameModal, "a block that is not a part yet is extracted first").toBeVisible()
  await expect(nameModal.locator(".modal-title")).toHaveText("Send Mermaid block to canvas")
  const name = nameModal.locator("input[type=text]")
  await expect(name).toHaveValue("Start")
  await name.fill("Login flow")
  await name.press("Enter")

  await pick(page, PICKER, "New canvas next to this note")
  await expect(page.locator(KIND).locator(".suggestion-item").first(), "File node comes first").toContainText("File node")
  await pick(page, KIND, "File node")

  await expect.poll(() => readCanvas(page, "Host.canvas")).toMatchObject({
    nodes: [{ type: "file", file: PART, x: 0, y: 0, width: 400, height: 300 }],
    edges: [],
  })
  const [node] = (await readCanvas(page, "Host.canvas"))?.nodes ?? []
  expect(node?.id).toMatch(/^[0-9a-f]{16}$/)
  expect(await readVault(page, PART)).toBe(PART_BODY)
  expect(await editorText(page)).toBe("Intro\n\n![[Login flow]]\n\nOutro\n")
  await expect(page.locator(".notice", { hasText: "Added to Host.canvas." })).toBeVisible()

  await openCanvas(page, "Host.canvas")
  await expect.poll(() => drawnDiagramKinds(page, ".canvas-node")).toEqual(["flowchart"])
  await screenshot(page, "canvas-01-file-node.png")
})

test("sends a part note's own block without asking for a name, to an existing canvas", async ({ obsidian }) => {
  const { page } = obsidian
  await seed(page, { [PART]: PART_BODY, [BOARD]: JSON.stringify(BOARD_DATA) })
  await openNote(page, PART, { line: 2, ch: 2 })
  await run(page, SEND)

  await expect(page.locator(PICKER), "the picker opens straight away").toBeVisible()
  await expect(page.locator(".easy-mermaid-part-name-modal")).toHaveCount(0)
  await pick(page, PICKER, "Board")
  await pick(page, KIND, "File node")

  await expect.poll(async () => (await readCanvas(page, BOARD))?.nodes.length).toBe(3)
  expect(await readVault(page, PART), "the part note is not changed").toBe(PART_BODY)
})

test("Send to canvas from the library adds a file node to the right of the existing nodes and keeps the rest", async ({
  obsidian,
}) => {
  const { page } = obsidian
  await seed(page, { [PART]: PART_BODY, [BOARD]: JSON.stringify(BOARD_DATA), [HOST]: "Text\n" })
  await openNote(page, HOST, { line: 0, ch: 4 })
  await run(page, LIBRARY)

  const library = page.locator(".easy-mermaid-library-modal")
  await expect(library.locator(".suggestion-item", { hasText: "Login flow" })).toHaveCount(1)
  await page.keyboard.press("Enter")
  await expect(library).toHaveCount(0)
  await pick(page, ACTION, "Send to canvas")
  await pick(page, PICKER, "Board")
  await pick(page, KIND, "File node")

  await expect.poll(async () => (await readCanvas(page, BOARD))?.nodes.length).toBe(3)
  const board = await readCanvas(page, BOARD)
  expect(board?.nodes.slice(0, 2), "the existing nodes are as they were").toEqual(BOARD_DATA.nodes)
  expect(board?.edges, "the edges are as they were").toEqual(BOARD_DATA.edges)
  expect(board?.metadata, "keys the plugin does not know are kept").toEqual(BOARD_DATA.metadata)
  expect(board?.nodes[2]).toMatchObject({ type: "file", file: PART, x: 200 + 40, y: 0, width: 400, height: 300 })
  expect(await editorText(page), "nothing is inserted into the note").toBe("Text\n")
})

test("a text node is a copy that keeps the old diagram, while a file node follows edits to the part", async ({
  obsidian,
}) => {
  const { page } = obsidian
  await sizeWindow(page)
  await seed(page, { [PART]: PART_BODY, [HOST]: "Text\n", "Copies.canvas": "" })
  for (const kind of ["File node", "Text node"]) {
    await openNote(page, HOST, { line: 0, ch: 0 })
    await run(page, LIBRARY)
    await expect(page.locator(".easy-mermaid-library-modal .suggestion-item")).toHaveCount(1)
    await page.keyboard.press("Enter")
    await pick(page, ACTION, "Send to canvas")
    await pick(page, PICKER, "Copies")
    await pick(page, KIND, kind)
    await expect(page.locator(".notice", { hasText: "Added to Copies.canvas." }).first()).toBeVisible()
  }
  await expect(page.locator(".notice", { hasText: "This is a copy. Editing the part will not update it." })).toHaveCount(1)
  const copies = await readCanvas(page, "Copies.canvas")
  expect(copies?.nodes).toMatchObject([
    { type: "file", file: PART, x: 0, y: 0 },
    { type: "text", text: PART_BODY, x: 440, y: 0 },
  ])

  await openCanvas(page, "Copies.canvas")
  await expect.poll(() => drawnDiagramKinds(page, ".canvas-node")).toEqual(["flowchart", "flowchart"])
  await screenshot(page, "canvas-02-file-and-text.png")

  await page.evaluate(
    async ({ file, body }) => {
      const { vault } = window.app
      await vault.modify(vault.getAbstractFileByPath(file), body)
    },
    { file: PART, body: PART_BODY_EDITED },
  )
  await expect
    .poll(async () => (await openCanvasNodes(page)).map(({ type, drawn }) => ({ type, finished: drawn.includes("Finished") })))
    .toEqual([
      { type: "file", finished: true },
      { type: "text", finished: false },
    ])
  expect((await readCanvas(page, "Copies.canvas"))?.nodes[1]?.text, "the text node keeps the old block").toBe(PART_BODY)
})

test("places the node through the open canvas view, which shows it and saves it", async ({ obsidian }) => {
  const { page } = obsidian
  await seed(page, { [PART]: PART_BODY, [BOARD]: JSON.stringify(BOARD_DATA) })
  await openCanvas(page, BOARD)
  await expect.poll(async () => (await openCanvasNodes(page)).length).toBe(2)
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)

  const open = page.locator(PICKER).locator(".suggestion-item").first()
  await expect(open, "the open canvas is listed first").toContainText("Board.canvas (open)")
  await pick(page, PICKER, "Board")
  await pick(page, KIND, "Text node")

  await expect.poll(async () => (await openCanvasNodes(page)).length, "the node shows up in the open view").toBe(3)
  const added = (await openCanvasNodes(page)).find((node) => node.type === "text" && node.text === PART_BODY)
  expect(added).toMatchObject({ x: 240, y: 0, width: 400, height: 300 })
  await expect
    .poll(async () => (await readCanvas(page, BOARD))?.nodes.length, { message: "the view saves it to the file", timeout: 10_000 })
    .toBe(3)
  const board = await readCanvas(page, BOARD)
  expect(board?.edges).toEqual(BOARD_DATA.edges)
})

for (const { name, body, cursor, notice } of [
  { name: "outside a block", body: HOST_BODY, cursor: { line: 0, ch: 2 }, notice: "Put the cursor inside a ```mermaid block to send it to a canvas." },
  {
    name: "a block inside a callout",
    body: `> [!note]\n> ${GUI_BLOCK.split("\n").join("\n> ")}\n`,
    cursor: { line: 2, ch: 4 },
    notice: "can't be sent to a canvas",
  },
  { name: "an unclosed block", body: "```mermaid\nflowchart TB\n    n1[\"Start\"]\n", cursor: { line: 1, ch: 0 }, notice: "has no closing fence" },
]) {
  test(`changes neither the note nor any canvas for ${name}`, async ({ obsidian }) => {
    const { page, vaultDir } = obsidian
    await seed(page, { [HOST]: body })
    await openNote(page, HOST, cursor)
    await run(page, SEND)

    await expect(page.locator(".notice", { hasText: notice })).toBeVisible()
    await expect(page.locator(`${PICKER}, .easy-mermaid-part-name-modal`)).toHaveCount(0)
    await page.evaluate(() => window.e2eLeaf?.view.save?.())
    expect(fs.readFileSync(path.join(vaultDir, HOST), "utf8")).toBe(body)
    expect(fs.readdirSync(vaultDir).filter((file) => file.endsWith(".canvas"))).toEqual([])
    expect(fs.existsSync(path.join(vaultDir, "Mermaid")), "no part is made").toBe(false)
  })
}

test("leaves a canvas it cannot read as it was and says why", async ({ obsidian }) => {
  const { page } = obsidian
  const broken = '{"nodes": {"not": "a list"}}'
  await seed(page, { [PART]: PART_BODY, "Broken.canvas": broken })
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)
  await pick(page, PICKER, "Broken")
  await pick(page, KIND, "File node")

  await expect(page.locator(".notice", { hasText: 'Broken.canvas has "nodes" that is not a list' })).toBeVisible()
  expect(await readVault(page, "Broken.canvas")).toBe(broken)
})

test("closing the node kind picker places nothing", async ({ obsidian }) => {
  const { page } = obsidian
  const board = JSON.stringify(BOARD_DATA)
  await seed(page, { [PART]: PART_BODY, [BOARD]: board })
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)
  await pick(page, PICKER, "Board")
  await expect(page.locator(KIND)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator(KIND)).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await readVault(page, BOARD)).toBe(board)
})

test("closing the canvas picker keeps the extracted part and makes no canvas", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await seed(page, { [HOST]: HOST_BODY })
  await openNote(page, HOST, { line: 3, ch: 2 })
  await run(page, SEND)
  const name = page.locator(".easy-mermaid-part-name-modal input[type=text]")
  await name.fill("Login flow")
  await name.press("Enter")
  await expect(page.locator(PICKER)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator(PICKER)).toHaveCount(0)

  expect(await readVault(page, PART), "the part stays").toBe(PART_BODY)
  expect(await editorText(page)).toBe("Intro\n\n![[Login flow]]\n\nOutro\n")
  expect(fs.readdirSync(vaultDir).filter((file) => file.endsWith(".canvas"))).toEqual([])
})
