import fs from "node:fs"
import path from "node:path"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import { ensureExcalidrawDownloaded, installExcalidraw } from "../obsidian/community-plugins"
import { PLUGIN_ID } from "../obsidian/paths"

// "Send Mermaid block to Excalidraw", and "Send to Excalidraw" after choosing a
// part in the parts library. The vault gets the pinned Excalidraw 2.29.4 and
// Excalidraw Extras 0.2.1 (e2e/obsidian/community-plugins.ts). Screenshots of
// drawings right after a part lands and after the part is edited go to
// e2e-results/screenshots/ (CI uploads them even when green).

const SEND = `${PLUGIN_ID}:send-to-excalidraw`
const LIBRARY = `${PLUGIN_ID}:insert-from-library`
const HOST = "Host.md"
const PART = "Mermaid/Login flow.md"
const FLOW = ["flowchart TB", '    n1(["Start"])', '    n2{"Decide?"}', '    n3(["Done"])', "    n1 --> n2", '    n2 -->|"yes"| n3', '    n2 -->|"no"| n1'].join("\n")
const BLOCK = `\`\`\`mermaid\n${FLOW}\n\`\`\``
const PART_BODY = `${BLOCK}\n`
const PART_BODY_EDITED = PART_BODY.replace("Done", "Finished")
const HOST_BODY = `Intro\n\n${BLOCK}\n\nOutro\n`
const MINDMAP_BODY = '```mermaid\nmindmap\n    n1("Topic")\n      n2("Idea 1")\n      n3("Idea 2")\n```\n'
const PICKER = ".easy-mermaid-drawing-picker"
const KIND = ".easy-mermaid-drawing-kind"
const ACTION = ".easy-mermaid-library-action"
const COPY_NOTICE = "This is a copy. Editing the part will not update it."
const IMAGE_NOTICE = "This kind of diagram was placed as an image"
const SCREENSHOTS = path.join(process.cwd(), "e2e-results", "screenshots")
const WINDOW = { width: 1280, height: 800 }

test.beforeAll(async () => {
  test.setTimeout(180_000)
  await ensureExcalidrawDownloaded()
})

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

const editorText = (page: Page) => page.evaluate(() => window.e2eLeaf?.view.editor?.getValue())

const drawingsIn = (dir: string): string[] =>
  fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".excalidraw.md"))

async function editPart(page: Page, file: string, body: string): Promise<void> {
  await page.evaluate(
    async ({ file, body }) => {
      const { vault } = window.app
      await vault.modify(vault.getAbstractFileByPath(file), body)
    },
    { file, body },
  )
}

/** What the open view of `drawing` holds: its elements, and what its embeds draw. Empty while it is not open. */
const scene = (page: Page, drawing: string) =>
  page.evaluate((drawing) => {
    const views = (window.app.workspace.getLeavesOfType("excalidraw") as { view: E2EExcalidrawView }[]).map((leaf) => leaf.view)
    const view = views.find((candidate) => candidate.file?.path === drawing)
    const elements = (view?.excalidrawAPI?.getSceneElements() ?? []).filter((element) => !element.isDeleted)
    const embeds = Array.from(view?.containerEl.querySelectorAll(".excalidraw__embeddable-container") ?? [])
    return {
      leaves: views.filter((candidate) => candidate.file?.path === drawing).length,
      elements: elements.map(({ id, type, x, y, width, height, text, link }) => ({ id, type, x, y, width, height, text, link })),
      embedKinds: embeds.flatMap((host) =>
        Array.from(host.querySelectorAll("svg[aria-roledescription]")).map((svg) => svg.getAttribute("aria-roledescription")),
      ),
      embedText: embeds.map((host) => host.textContent ?? "").join(" "),
    }
  }, drawing)

const types = async (page: Page, drawing: string) => (await scene(page, drawing)).elements.map((element) => element.type).sort()

/** Makes `file` (not opened) with a 200×100 rectangle at the origin and a text below it, through ExcalidrawAutomate. */
async function seedDrawing(page: Page, file: string): Promise<void> {
  await page.evaluate(async (file) => {
    const automate = window.ExcalidrawAutomate
    if (!automate) throw new Error("Excalidraw is not on")
    const ea = automate.getAPI()
    ea.reset()
    ea.addRect(0, 0, 200, 100)
    ea.addText(0, 160, "Existing")
    await ea.create({ filename: file, foldername: "/", exactPath: file, silent: true })
  }, file)
  await expect.poll(() => readVault(page, file)).not.toBeNull()
}

async function openDrawingTab(page: Page, file: string): Promise<void> {
  await page.evaluate(async (file) => {
    const leaf = window.app.workspace.getLeaf("tab")
    await leaf.setViewState({ type: "excalidraw", state: { file }, active: true })
  }, file)
  await expect.poll(async () => (await scene(page, file)).elements.length, { timeout: 30_000 }).toBeGreaterThan(0)
}

async function screenshot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SCREENSHOTS, name) })
}

async function sizeWindow(page: Page): Promise<void> {
  await page.evaluate(({ width, height }) => {
    window.require("@electron/remote").getCurrentWindow().setContentSize(width, height)
    window.app.workspace.leftSplit?.collapse()
    window.app.workspace.rightSplit?.collapse()
  }, WINDOW)
  await expect.poll(() => page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))).toEqual(WINDOW)
}

test("without Excalidraw, says what to install and changes neither the note nor the vault", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await seed(page, { [HOST]: HOST_BODY })
  await openNote(page, HOST, { line: 3, ch: 2 })
  await run(page, SEND)

  await expect(page.locator(".notice", { hasText: "Install and enable Excalidraw and Excalidraw Extras" })).toBeVisible()
  await expect(page.locator(".easy-mermaid-part-name-modal, " + PICKER), "nothing is asked, not even the name").toHaveCount(0)
  await page.evaluate(() => window.e2eLeaf?.view.save?.())
  expect(fs.readFileSync(path.join(vaultDir, HOST), "utf8")).toBe(HOST_BODY)
  expect(fs.existsSync(path.join(vaultDir, "Mermaid")), "the block is not extracted").toBe(false)
  expect(drawingsIn(vaultDir)).toEqual([])
})

test("without Excalidraw, Send to Excalidraw in the library stops with the same notice", async ({ obsidian }) => {
  const { page, vaultDir } = obsidian
  await seed(page, { [PART]: PART_BODY, [HOST]: "Text\n" })
  await openNote(page, HOST, { line: 0, ch: 4 })
  await run(page, LIBRARY)
  await page.locator(".easy-mermaid-library-modal .suggestion-item", { hasText: "Login flow" }).click()
  await pick(page, ACTION, "Send to Excalidraw")

  await expect(page.locator(".notice", { hasText: "Install and enable Excalidraw and Excalidraw Extras" })).toBeVisible()
  await expect(page.locator(PICKER)).toHaveCount(0)
  expect(await editorText(page)).toBe("Text\n")
  expect(drawingsIn(vaultDir)).toEqual([])
})

test("extracts a GUI block, makes a drawing next to the note and places editable shapes that are a copy", async ({ obsidian }) => {
  test.setTimeout(180_000)
  const { page } = obsidian
  await installExcalidraw(obsidian)
  await sizeWindow(page)
  await seed(page, { [HOST]: HOST_BODY })
  await openNote(page, HOST, { line: 3, ch: 2 })
  await run(page, SEND)

  const nameModal = page.locator(".easy-mermaid-part-name-modal")
  await expect(nameModal, "a block that is not a part yet is extracted first").toBeVisible()
  await expect(nameModal.locator(".modal-title")).toHaveText("Send Mermaid block to Excalidraw")
  const name = nameModal.locator("input[type=text]")
  await name.fill("Login flow")
  await name.press("Enter")

  await pick(page, PICKER, "New drawing next to this note")
  await expect(page.locator(`${KIND} .suggestion-title`), "the default (shapes, for now) comes first").toHaveText(["Shapes", "Embed"])
  await page.keyboard.press("Enter")
  await expect(page.locator(KIND)).toHaveCount(0)

  const drawing = "Host.excalidraw.md"
  await expect.poll(() => types(page, drawing), { timeout: 30_000 }).toEqual(expect.arrayContaining(["arrow", "diamond", "rectangle", "text"]))
  const placed = await scene(page, drawing)
  expect(placed.elements.length, "the flowchart became several shapes, not one image").toBeGreaterThan(1)
  expect(placed.elements.filter((element) => element.type === "text").map((element) => element.text)).toEqual(
    expect.arrayContaining(["Start", "Decide?", "Done"]),
  )
  await expect(page.locator(".notice", { hasText: `Added to ${drawing}.` })).toBeVisible()
  await expect(page.locator(".notice", { hasText: COPY_NOTICE })).toBeVisible()
  expect(await readVault(page, PART)).toBe(PART_BODY)
  expect(await readVault(page, HOST)).toBe("Intro\n\n![[Login flow]]\n\nOutro\n")
  await expect.poll(() => readVault(page, drawing), { message: "the drawing is saved with its texts" }).toContain("Decide?")
  await page.waitForTimeout(1_500)
  await screenshot(page, "excalidraw-01-shapes-placed.png")

  await editPart(page, PART, PART_BODY_EDITED)
  await page.waitForTimeout(3_000)
  const after = await scene(page, drawing)
  const texts = after.elements.filter((element) => element.type === "text").map((element) => element.text)
  expect(texts, "the shapes are a copy and keep the old label").toContain("Done")
  expect(texts).not.toContain("Finished")
  await screenshot(page, "excalidraw-02-shapes-after-edit.png")
})

test("an embed of the part note is redrawn in the open drawing when the part is edited", async ({ obsidian }) => {
  test.setTimeout(180_000)
  const { page } = obsidian
  await installExcalidraw(obsidian)
  await sizeWindow(page)
  await seed(page, { [PART]: PART_BODY })
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)

  await expect(page.locator(".easy-mermaid-part-name-modal"), "a part note is sent without asking for a name").toHaveCount(0)
  await pick(page, PICKER, "New drawing next to this note")
  await pick(page, KIND, "Embed")

  const drawing = "Mermaid/Login flow.excalidraw.md"
  await expect.poll(() => types(page, drawing), { timeout: 30_000 }).toEqual(["embeddable"])
  const [embed] = (await scene(page, drawing)).elements
  expect(embed).toMatchObject({ x: 0, y: 0, width: 460, height: 480 })
  expect(embed?.link).toContain("Login flow")
  await expect.poll(async () => (await scene(page, drawing)).embedKinds, { timeout: 30_000 }).toEqual(["flowchart"])
  await expect(page.locator(".notice", { hasText: `Added to ${drawing}.` })).toBeVisible()
  await expect(page.locator(".notice", { hasText: COPY_NOTICE })).toHaveCount(0)
  await expect.poll(() => readVault(page, drawing), { message: "the drawing is saved with the link" }).toContain("[[Login flow")
  await page.waitForTimeout(1_500)
  await screenshot(page, "excalidraw-03-embed-placed.png")

  await editPart(page, PART, PART_BODY_EDITED)
  await expect.poll(async () => (await scene(page, drawing)).embedText, { timeout: 30_000 }).toContain("Finished")
  await page.waitForTimeout(1_500)
  await screenshot(page, "excalidraw-04-embed-after-edit.png")

  // The drawing now sits in the parts folder, but it is not a part.
  await seed(page, { [HOST]: "Text\n" })
  await openNote(page, HOST, { line: 0, ch: 4 })
  await run(page, LIBRARY)
  await expect(page.locator(".easy-mermaid-library-modal .suggestion-title")).toHaveText(["Login flow"])
  await page.keyboard.press("Escape")
})

test("a mindmap sent as shapes from the library becomes one image and says so", async ({ obsidian }) => {
  test.setTimeout(180_000)
  const { page } = obsidian
  await installExcalidraw(obsidian)
  await sizeWindow(page)
  await seed(page, { "Mermaid/Topic.md": MINDMAP_BODY, [HOST]: "Text\n" })
  await openNote(page, HOST, { line: 0, ch: 4 })
  await run(page, LIBRARY)
  await page.locator(".easy-mermaid-library-modal .suggestion-item", { hasText: "Topic" }).click()
  await pick(page, ACTION, "Send to Excalidraw")
  await pick(page, PICKER, "New drawing next to this note")
  await pick(page, KIND, "Shapes")

  await expect.poll(() => types(page, "Host.excalidraw.md"), { timeout: 30_000 }).toEqual(["image"])
  await expect(page.locator(".notice", { hasText: IMAGE_NOTICE })).toBeVisible()
  await expect(page.locator(".notice", { hasText: COPY_NOTICE })).toHaveCount(0)
  expect(await editorText(page), "nothing is inserted into the note").toBe("Text\n")
  await page.waitForTimeout(1_500)
  await screenshot(page, "excalidraw-05-mindmap-image.png")
})

test("opens an existing drawing that is not open and places the part right of what is there", async ({ obsidian }) => {
  test.setTimeout(180_000)
  const { page } = obsidian
  await installExcalidraw(obsidian)
  await sizeWindow(page)
  await seed(page, { [PART]: PART_BODY })
  await seedDrawing(page, "Board.excalidraw.md")
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)

  await expect(page.locator(`${PICKER} .suggestion-item`).first()).toContainText("Board")
  await pick(page, PICKER, "Board")
  await pick(page, KIND, "Embed")

  await expect.poll(async () => (await scene(page, "Board.excalidraw.md")).elements.length, { timeout: 30_000 }).toBe(3)
  const { elements, leaves } = await scene(page, "Board.excalidraw.md")
  expect(leaves, "the drawing was opened once").toBe(1)
  const rectangle = elements.find((element) => element.type === "rectangle")
  expect(rectangle, "the existing elements are as they were").toMatchObject({ x: 0, y: 0, width: 200, height: 100 })
  expect(elements.find((element) => element.type === "text")).toMatchObject({ x: 0, y: 160, text: "Existing" })
  const embed = elements.find((element) => element.type === "embeddable")
  const rightEdge = Math.max(...elements.filter((element) => element !== embed).map((element) => element.x + element.width))
  expect(embed).toMatchObject({ x: rightEdge + 40, y: 0 })
  await page.waitForTimeout(1_500)
  await screenshot(page, "excalidraw-06-existing-drawing.png")
})

test("an open drawing is listed first and the shapes show up in that view", async ({ obsidian }) => {
  test.setTimeout(180_000)
  const { page } = obsidian
  await installExcalidraw(obsidian)
  await seed(page, { [PART]: PART_BODY })
  await seedDrawing(page, "Board.excalidraw.md")
  await seedDrawing(page, "Other.excalidraw.md")
  await openDrawingTab(page, "Board.excalidraw.md")
  const before = (await scene(page, "Board.excalidraw.md")).elements
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)

  const first = page.locator(`${PICKER} .suggestion-item`).first()
  await expect(first, "the open drawing is listed first").toContainText("Board.excalidraw.md (open)")
  await expect(page.locator(`${PICKER} .suggestion-item`, { hasText: "Other" })).toHaveCount(1)
  await pick(page, PICKER, "Board")
  await pick(page, KIND, "Shapes")

  await expect.poll(async () => (await scene(page, "Board.excalidraw.md")).elements.length, { timeout: 30_000 }).toBeGreaterThan(before.length + 1)
  const after = await scene(page, "Board.excalidraw.md")
  expect(after.leaves, "no second tab for the same drawing").toBe(1)
  expect(after.elements.slice(0, before.length), "the existing elements are as they were").toEqual(before)
  const added = after.elements.slice(before.length)
  expect(Math.min(...added.filter((element) => element.type !== "arrow").map((element) => element.x))).toBeGreaterThanOrEqual(240)
  await expect(page.locator(".notice", { hasText: COPY_NOTICE })).toBeVisible()
})

test("closing the drawing picker keeps the extracted part and makes no drawing", async ({ obsidian }) => {
  test.setTimeout(180_000)
  const { page, vaultDir } = obsidian
  await installExcalidraw(obsidian)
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
  expect(drawingsIn(vaultDir)).toEqual([])

  // Closing the shape choice places nothing either.
  await openNote(page, PART, { line: 2, ch: 0 })
  await run(page, SEND)
  await pick(page, PICKER, "New drawing next to this note")
  await expect(page.locator(KIND)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator(KIND)).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(drawingsIn(vaultDir)).toEqual([])
})
