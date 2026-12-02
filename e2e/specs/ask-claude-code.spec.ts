import fs from "node:fs"
import path from "node:path"
import type { Locator, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures"
import { PLUGIN_ID, REPO_ROOT } from "../obsidian/paths"
import { aiPrompt } from "../../src/core/ai-prompt"
import { CLAUDE_CODE_ARGS, CHILD_ENV_KEYS, askPrompt } from "../../src/core/claude-code"
import { diagramDefinition } from "../../src/core/diagrams"
import { NOT_MADE_BY_GUI, PREVIEW_ONLY, PROMPT_COPIED, claudeTimedOut } from "../../src/core/notices"

// 0.3.0 entry (iii): "Ask Claude Code for a diagram" runs the user's local Claude Code and opens its answer in a modal.
// The real `claude` is never started: every test points the setting "Claude Code path" at e2e/fixtures/fake-claude.mjs,
// copied into the test's own folder, which answers according to a `mode` file next to it.
// The screenshots go to e2e-results/screenshots/ask-claude-*.png for the owner to look at.

const ASK = `${PLUGIN_ID}:ask-claude-code`
const EDIT = `${PLUGIN_ID}:edit-block`
const NOTE = "Note.md"
const DROPDOWN = "select.dropdown:not(.is-measuring)"
const PREVIEW_SVG = ".easy-mermaid-preview > :not(.easy-mermaid-preview-pending) svg[aria-roledescription]"
const SCREENSHOTS = path.join(process.cwd(), "e2e-results", "screenshots")
const WINDOW = { width: 1280, height: 800 }
const REQUEST = "an order flow: order, check the stock, then ship it"

const GUI_BLOCK = ["flowchart LR", '    n1(["Order"])', '    n2{"In stock?"}', '    n3["Ship it"]', "    n1 --> n2", '    n2 -->|"yes"| n3']
const HAND_BLOCK = ["flowchart LR", "    A[Start] --> B[Done]"]

type Mode = "gui" | "preview" | "error" | "stderr" | "sleep"

interface FakeClaude {
  path: string
  setMode(mode: Mode): void
  calls(): { args: string[]; cwd: string; env: string[]; prompt: string; mode: Mode }[]
  pid(): number
  signals(): string[]
}

/** Copies the fake claude into this test's folder, where it keeps its mode, its pid and the log of its runs. */
function fakeClaude(testInfo: TestInfo): FakeClaude {
  const dir = testInfo.outputPath("fake-claude")
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, "claude")
  fs.copyFileSync(path.join(REPO_ROOT, "e2e", "fixtures", "fake-claude.mjs"), file)
  fs.chmodSync(file, 0o755)
  const read = (name: string) => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), "utf8") : "")
  return {
    path: file,
    setMode: (mode) => fs.writeFileSync(path.join(dir, "mode"), mode),
    calls: () => read("calls.jsonl").split("\n").filter(Boolean).map((line) => JSON.parse(line)),
    pid: () => Number(read("pid")),
    signals: () => read("signals").split("\n").filter(Boolean),
  }
}

/** Whether a process is still there (signal 0 only asks). */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Writes the plugin's data.json and loads the plugin again, so it starts with these settings. */
async function setSettings(page: Page, vaultDir: string, settings: Record<string, unknown>): Promise<void> {
  fs.writeFileSync(path.join(vaultDir, ".obsidian", "plugins", PLUGIN_ID, "data.json"), JSON.stringify(settings))
  await page.evaluate(async (id) => {
    await window.app.plugins.disablePlugin(id)
    await window.app.plugins.enablePlugin(id)
  }, PLUGIN_ID)
  await page.waitForFunction((id) => !!window.app.plugins.plugins[id], PLUGIN_ID)
}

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

const commandIds = (page: Page) =>
  page.evaluate((prefix) => Object.keys(window.app.commands.commands).filter((id) => id.startsWith(prefix)), `${PLUGIN_ID}:`)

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

function clipboard(page: Page, text?: string): Promise<string> {
  return page.evaluate((text) => {
    const board = window.require("electron").clipboard ?? window.require("@electron/remote").clipboard
    if (!board) throw new Error("Electron's clipboard is not reachable from the renderer")
    if (text !== undefined) board.writeText(text)
    return board.readText()
  }, text)
}

const button = (modal: Locator, name: string) => modal.getByRole("button", { name, exact: true })

const labelValues = (modal: Locator) =>
  modal.locator(".easy-mermaid-node input[type=text]").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))

/** Opens "Ask Claude Code for a diagram", picks the type and writes the request. */
async function openAsk(page: Page, type = "Flowchart", request = REQUEST): Promise<Locator> {
  await run(page, ASK)
  const modal = page.locator(".easy-mermaid-ask-modal")
  await expect(modal.locator(".modal-title")).toHaveText("Ask Claude Code for a diagram")
  await modal.locator(DROPDOWN).selectOption({ label: type })
  await modal.locator("textarea.easy-mermaid-ask-input").fill(request)
  return modal
}

/** Every run so far started claude with the decided arguments, only the five variables, in a temporary folder that is gone now. */
function expectCleanRuns(claude: FakeClaude): void {
  const calls = claude.calls()
  expect(calls.length).toBeGreaterThan(0)
  for (const call of calls) {
    expect(call.args).toEqual([...CLAUDE_CODE_ARGS])
    // macOS itself adds __CF_USER_TEXT_ENCODING to every process it starts; the plugin does not pass it.
    const passed = call.env.filter((name) => name !== "__CF_USER_TEXT_ENCODING")
    expect(CHILD_ENV_KEYS, `only ${CHILD_ENV_KEYS.join(", ")} reach claude`).toEqual(expect.arrayContaining(passed))
    expect(path.basename(call.cwd)).toMatch(/^easy-mermaid-/)
    expect(fs.existsSync(call.cwd), `${call.cwd} is removed`).toBe(false)
  }
}

test("is offered only while Use local Claude Code is on, and comes and goes without a reload", async ({ obsidian }) => {
  const { page } = obsidian
  expect(await commandIds(page), "off by default").not.toContain(ASK)

  await page.evaluate((id) => {
    window.app.setting.open()
    window.app.setting.openTabById(id)
  }, PLUGIN_ID)
  // innerText leaves out what the tab hides (the path while the toggle is off).
  const tabText = () => page.evaluate(() => window.app.setting.activeTab?.containerEl.innerText ?? "")
  await expect.poll(tabText).toContain("Use local Claude Code")
  expect(await tabText()).toContain("The plugin itself makes no network calls; Claude Code sends the prompt and your request to Anthropic")
  expect(await tabText(), "the path only shows once it is on").not.toContain("Claude Code path")

  await page.evaluate(() => window.app.setting.activeTab?.setControlValue("useClaudeCode", true))
  await expect.poll(() => commandIds(page)).toContain(ASK)
  expect(await page.evaluate((id) => window.app.commands.commands[id]?.name, ASK)).toMatch(/Ask Claude Code for a diagram$/)
  await expect.poll(tabText).toContain("Claude Code path")

  await page.evaluate(() => window.app.setting.activeTab?.setControlValue("useClaudeCode", false))
  await expect.poll(() => commandIds(page)).not.toContain(ASK)
  await page.evaluate(() => window.app.setting.close())
})

test("asks the fake Claude Code, opens the answer in the Insert modal, and inserts a block that reopens in the GUI", async ({ obsidian }, testInfo) => {
  const { page, vaultDir } = obsidian
  const claude = fakeClaude(testInfo)
  claude.setMode("gui")
  await setSettings(page, vaultDir, { useClaudeCode: true, claudeCodePath: claude.path })
  await sizeWindow(page)
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const ask = await openAsk(page)
  await expect(ask.locator(DROPDOWN)).toHaveValue("flowchart")

  await button(ask, "Ask").click()
  await expect(ask.locator(".easy-mermaid-ask-status")).toHaveText(/^Asking Claude Code… \d+ s$/)
  await expect(button(ask, "Ask")).toBeDisabled()
  await expect(ask.locator("textarea.easy-mermaid-ask-input")).toBeDisabled()
  await expect(ask.locator(".easy-mermaid-ask-status")).toHaveText(/^Asking Claude Code… [1-9]\d* s$/)
  await screenshot(page, "ask-claude-01-waiting.png")

  const modal = page.locator(".easy-mermaid-modal")
  await expect(modal.locator(".modal-title")).toHaveText("Insert Mermaid diagram")
  await expect(ask).toHaveCount(0)
  await expect(page.locator(".notice", { hasText: "Claude Code answered in 1 s ($0.01)." })).toBeVisible()
  await expect.poll(() => labelValues(modal)).toEqual(["Order", "In stock?", "Ship it"])
  await expect(modal.locator(PREVIEW_SVG)).toContainText("Ship it")
  await screenshot(page, "ask-claude-02-open-in-gui.png")

  // The prompt is the Copy AI prompt one (default direction TB) with the request after its last line.
  const [call] = claude.calls()
  expect(call?.prompt).toBe(askPrompt(diagramDefinition("flowchart"), "TB", REQUEST))
  expect(call?.prompt.startsWith(aiPrompt(diagramDefinition("flowchart"), "TB"))).toBe(true)
  expectCleanRuns(claude)
  expect(await noteText(page), "nothing goes in before Insert").toBe("Text\n")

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

test("shows an answer the GUI cannot open as Preview only, and inserts it as it is", async ({ obsidian }, testInfo) => {
  const { page, vaultDir } = obsidian
  const claude = fakeClaude(testInfo)
  claude.setMode("preview")
  await setSettings(page, vaultDir, { useClaudeCode: true, claudeCodePath: claude.path })
  await openNote(page, "Text\n", { line: 0, ch: 4 })
  const ask = await openAsk(page)
  await button(ask, "Ask").click()

  await expect(ask.locator(".easy-mermaid-preview-only")).toHaveText(PREVIEW_ONLY)
  await expect(ask.locator(".modal-title"), "the same modal").toHaveText("Ask Claude Code for a diagram")
  await expect(ask.locator(".easy-mermaid-paste-reasons li").first()).toContainText("Line 2")
  await expect(ask.locator(PREVIEW_SVG)).toContainText("Start")
  await expect(page.locator(".easy-mermaid-modal"), "not in the GUI").toHaveCount(0)
  expect(await noteText(page)).toBe("Text\n")

  await button(ask, "Insert").click()
  await expect(ask).toHaveCount(0)
  expect(await noteText(page)).toBe(["Text", "", "```mermaid", ...HAND_BLOCK, "```", ""].join("\n"))
  await setCursor(page, { line: 3, ch: 2 })
  await run(page, EDIT)
  await expect(page.locator(".notice", { hasText: NOT_MADE_BY_GUI })).toBeVisible()
  expectCleanRuns(claude)
})

test("shows why Claude Code failed, keeps the request, and copies the prompt instead", async ({ obsidian }, testInfo) => {
  const { page, vaultDir } = obsidian
  const claude = fakeClaude(testInfo)
  claude.setMode("error")
  await setSettings(page, vaultDir, { useClaudeCode: true, claudeCodePath: claude.path })
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const ask = await openAsk(page, "Sequence diagram")
  await button(ask, "Ask").click()

  const failure = ask.locator(".easy-mermaid-ask-failure")
  await expect(failure).toContainText("Claude Code could not make the diagram.")
  await expect(failure).toContainText("Fake failure: Credit balance is too low")
  await expect(ask.locator("textarea.easy-mermaid-ask-input"), "the request stays").toHaveValue(REQUEST)
  await expect(ask.locator(DROPDOWN)).toHaveValue("sequence")
  await expect(button(ask, "Ask"), "can ask again").toBeEnabled()

  await clipboard(page, "before")
  await button(failure, "Copy prompt instead").click()
  await expect(page.locator(".notice", { hasText: PROMPT_COPIED })).toBeVisible()
  await expect.poll(() => clipboard(page)).toBe(askPrompt(diagramDefinition("sequence"), "TB", REQUEST))

  // When the clipboard refuses, the prompt to copy by hand opens on top, and the request stays underneath.
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: () => Promise.reject(new Error("denied")) })
  })
  try {
    await button(failure, "Copy prompt instead").click()
    const byHand = page.locator(".easy-mermaid-prompt-modal")
    await expect(byHand.locator("textarea")).toHaveValue(askPrompt(diagramDefinition("sequence"), "TB", REQUEST))
    await button(byHand, "Cancel").click()
    await expect(byHand).toHaveCount(0)
  } finally {
    await page.evaluate(() => Reflect.deleteProperty(navigator.clipboard, "writeText"))
  }
  await expect(ask.locator("textarea.easy-mermaid-ask-input"), "the request is still there").toHaveValue(REQUEST)
  await expect(failure).toContainText("Fake failure: Credit balance is too low")

  // Without JSON, the reason is the end of stderr.
  claude.setMode("stderr")
  await button(ask, "Ask").click()
  await expect(failure).toContainText("fake-claude: Invalid API key · Please run /login")
  await expect(failure).not.toContainText("fake-claude: starting")
  expect(await noteText(page)).toBe("Text\n")
  expectCleanRuns(claude)
})

test("Cancel and closing the modal stop Claude Code", async ({ obsidian }, testInfo) => {
  const { page, vaultDir } = obsidian
  const claude = fakeClaude(testInfo)
  claude.setMode("sleep")
  await setSettings(page, vaultDir, { useClaudeCode: true, claudeCodePath: claude.path })
  await openNote(page, "Text\n", { line: 0, ch: 0 })
  const ask = await openAsk(page)

  await button(ask, "Ask").click()
  await expect(ask.locator(".easy-mermaid-ask-status")).toHaveText(/^Asking Claude Code… \d+ s$/)
  await expect.poll(() => claude.calls().length).toBe(1)
  const first = claude.pid()
  expect(alive(first)).toBe(true)
  await button(ask, "Cancel").click()
  await expect(ask.locator(".easy-mermaid-ask-status")).toHaveText("Cancelled.")
  await expect.poll(() => alive(first)).toBe(false)
  expect(claude.signals()).toEqual(["SIGTERM"])
  await expect(ask, "Cancel while asking goes back to the request").toBeVisible()
  await expect(ask.locator("textarea.easy-mermaid-ask-input")).toHaveValue(REQUEST)

  await button(ask, "Ask").click()
  await expect.poll(() => claude.calls().length).toBe(2)
  const second = claude.pid()
  expect(second).not.toBe(first)
  await page.keyboard.press("Escape")
  await expect(ask).toHaveCount(0)
  await expect.poll(() => alive(second)).toBe(false)
  expect(claude.signals()).toEqual(["SIGTERM", "SIGTERM"])
  await expect.poll(() => claude.calls().every((call) => !fs.existsSync(call.cwd))).toBe(true)
  expectCleanRuns(claude)
  expect(await noteText(page)).toBe("Text\n")
})

test("stops Claude Code when it does not answer in time", async ({ obsidian }, testInfo) => {
  const { page, vaultDir } = obsidian
  const claude = fakeClaude(testInfo)
  claude.setMode("sleep")
  await setSettings(page, vaultDir, { useClaudeCode: true, claudeCodePath: claude.path })
  // The time-out is 120 s and not a setting; only this test shortens it, on the plugin instance it just loaded.
  await page.evaluate((id) => {
    const plugin = window.app.plugins.plugins[id] as { claudeCode: { askTimeoutMs: number } }
    plugin.claudeCode.askTimeoutMs = 2000
  }, PLUGIN_ID)
  {
    await openNote(page, "Text\n", { line: 0, ch: 0 })
    const ask = await openAsk(page)
    await button(ask, "Ask").click()
    await expect.poll(() => claude.calls().length).toBe(1)
    const pid = claude.pid()
    await expect(ask.locator(".easy-mermaid-ask-failure")).toContainText(claudeTimedOut(2), { timeout: 15_000 })
    await expect.poll(() => alive(pid)).toBe(false)
    expect(claude.signals()).toEqual(["SIGTERM"])
    await expect(button(ask.locator(".easy-mermaid-ask-failure"), "Copy prompt instead")).toBeVisible()
    await expect.poll(() => claude.calls().every((call) => !fs.existsSync(call.cwd))).toBe(true)
    expectCleanRuns(claude)
  }
})
