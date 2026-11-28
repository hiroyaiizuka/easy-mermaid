import fs from "node:fs"
import path from "node:path"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures"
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
      app.workspace.activeEditor?.editor?.setCursor(cursor)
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

// Obsidian 1.13 puts a hidden copy of each dropdown next to it to measure its width.
const DROPDOWN = "select.dropdown:not(.is-measuring)"

const editorText = (page: Page) => page.evaluate(() => window.app.workspace.activeEditor?.editor?.getValue())

/** Diagram kinds drawn under `scope` in the open leaf (Mermaid 11 says "flowchart-v2", Pele "flowchart"). */
const drawnDiagrams = (page: Page, scope: string) =>
  page.evaluate(
    (scope) =>
      Array.from(window.e2eLeaf?.view.containerEl.querySelectorAll(`${scope} svg[aria-roledescription]`) ?? []).map(
        (svg) => (svg.getAttribute("aria-roledescription") ?? "").replace(/-v2$/, ""),
      ),
    scope,
  )

test("builds a flowchart in the modal and inserts it at the cursor", async ({ obsidian }) => {
  const { page } = obsidian
  await openNote(page, "Before after\n", { line: 0, ch: 7 })
  const modal = await openModal(page)

  const insert = modal.getByRole("button", { name: "Insert", exact: true })
  await expect(insert, "nothing to insert without a node").toBeDisabled()

  await modal.getByRole("button", { name: "Add node" }).click()
  await modal.getByRole("button", { name: "Add node" }).click()
  await modal.locator(".easy-mermaid-node input[type=text]").nth(0).fill("Start")
  await modal.locator(".easy-mermaid-node input[type=text]").nth(1).fill("Done")
  await modal.getByRole("button", { name: "Add link" }).click()
  await modal.locator(`.easy-mermaid-link ${DROPDOWN}`).nth(1).selectOption("dotted")
  await modal.locator(".easy-mermaid-link input[type=text]").fill("go")

  const preview = modal.locator(".easy-mermaid-preview svg[aria-roledescription]")
  await expect(preview).toHaveCount(1)
  await expect(preview).toContainText("Done")
  await expect(preview).toContainText("go")

  await insert.click()
  await expect(modal).toHaveCount(0)
  expect(await editorText(page)).toBe(
    [
      "Before ",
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
  await expect.poll(() => drawnDiagrams(page, ".markdown-reading-view")).toEqual(["flowchart"])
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
    await expect(modal.locator(".easy-mermaid-preview svg[aria-roledescription]")).toHaveCount(1)

    await close(page, modal)
    await expect(modal).toHaveCount(0)
    expect(await editorText(page)).toBe(body)
    // Give a pending save a moment, then read what is on disk.
    await page.waitForTimeout(500)
    expect(fs.readFileSync(path.join(vaultDir, NOTE), "utf8")).toBe(body)
  })
}

test("is not available without an open editor", async ({ obsidian }) => {
  const { page } = obsidian
  await page.evaluate(() => window.app.workspace.detachLeavesOfType("markdown"))
  // The active editor is updated after the leaves go, not during the call.
  await expect.poll(() => page.evaluate(() => window.app.workspace.activeEditor?.editor === undefined)).toBe(true)

  expect(await page.evaluate((id) => window.app.commands.executeCommandById(id), COMMAND)).toBe(false)
  await expect(page.locator(".easy-mermaid-modal")).toHaveCount(0)
})
