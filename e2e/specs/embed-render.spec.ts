import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures"

// The premise of "extract a block to a part note and embed it elsewhere":
// Obsidian draws the part note's ```mermaid block wherever the note is
// embedded, and in Canvas. Nothing here calls the plugin; it pins down how
// Obsidian itself behaves. It runs on the pinned OBSIDIAN_VERSION
// (e2e/obsidian/paths.ts), so it watches whichever engine that version ships.

const PART = "Parts/Part.md"
const DIAGRAM = "```mermaid\nflowchart LR\n  A[Start] --> B[Done]\n```\n"
// A text line comes first so the cursor, which opens on line 1, does not sit on
// the embed and make Live Preview show its source instead.
const HOSTS = {
  wikilink: { path: "Host wikilink.md", body: "Host\n\n![[Part]]\n" },
  "markdown link": { path: "Host markdown link.md", body: "Host\n\n![](Parts/Part.md)\n" },
}
const CANVAS = {
  path: "Board.canvas",
  body: JSON.stringify({
    nodes: [
      // Small and side by side, so zoom-to-fit keeps both nodes on screen and rendered.
      { id: "file", type: "file", file: PART, x: 0, y: 0, width: 360, height: 200 },
      { id: "text", type: "text", text: DIAGRAM, x: 380, y: 0, width: 360, height: 200 },
    ],
    edges: [],
  }),
}

async function seedVault(page: Page): Promise<void> {
  await page.evaluate(
    async ({ part, diagram, files }) => {
      // launchObsidian has already allowed Mermaid in this vault (1.13–1.14 ask).
      const { app } = window
      await app.vault.createFolder("Parts")
      await app.vault.create(part, diagram)
      for (const { path, body } of files) await app.vault.create(path, body)
    },
    { part: PART, diagram: DIAGRAM, files: [...Object.values(HOSTS), CANVAS] },
  )
}

/** Opens `file` in a new tab and waits until the diagrams drawn under `scope` are `expected`. */
async function expectDiagrams(
  page: Page,
  file: string,
  state: Record<string, unknown>,
  scope: string,
  expected: string[],
): Promise<void> {
  // Drawing Mermaid must not reach the network (the engine ships inside Obsidian).
  const outbound: string[] = []
  // WebSockets raise "websocket", not "request", so both are watched.
  const onTraffic = (traffic: { url(): string }) => {
    if (/^(https?|wss?):/.test(traffic.url())) outbound.push(traffic.url())
  }
  page.on("request", onTraffic)
  page.on("websocket", onTraffic)
  try {
    await openAndExpect(page, file, state, scope, expected)
    // Give late fetches (fonts, icons) a moment to show up before judging.
    await page.waitForTimeout(1_000)
  } finally {
    page.off("request", onTraffic)
    page.off("websocket", onTraffic)
  }
  expect(outbound, "requests that left the machine while drawing").toEqual([])
}

async function openAndExpect(
  page: Page,
  file: string,
  state: Record<string, unknown>,
  scope: string,
  expected: string[],
): Promise<void> {
  await page.evaluate(
    async ({ file, state }) => {
      const leaf = window.app.workspace.getLeaf("tab")
      const type = file.endsWith(".canvas") ? "canvas" : "markdown"
      await leaf.setViewState({ type, state: { file, ...state }, active: true })
      window.e2eLeaf = leaf
    },
    { file, state },
  )
  await expect
    .poll(() =>
      page.evaluate(
        (scope) =>
          Array.from(window.e2eLeaf?.view.containerEl.querySelectorAll(`${scope} svg[aria-roledescription]`) ?? [])
            // Mermaid 11 calls a flowchart "flowchart-v2"; Pele calls it "flowchart".
            .map((svg) => (svg.getAttribute("aria-roledescription") ?? "").replace(/-v2$/, ""))
            .sort(),
        scope,
      ),
    )
    .toEqual(expected)
}

for (const [name, host] of Object.entries(HOSTS)) {
  test(`draws an embedded part note's diagram (${name}, reading view)`, async ({ obsidian }) => {
    await seedVault(obsidian.page)
    await expectDiagrams(obsidian.page, host.path, { mode: "preview" }, ".markdown-reading-view .internal-embed", [
      "flowchart",
    ])
  })

  test(`draws an embedded part note's diagram (${name}, Live Preview)`, async ({ obsidian }) => {
    await seedVault(obsidian.page)
    await expectDiagrams(
      obsidian.page,
      host.path,
      { mode: "source", source: false },
      ".markdown-source-view .internal-embed",
      ["flowchart"],
    )
  })
}

test("draws Mermaid in a Canvas file node and a text node", async ({ obsidian }) => {
  await seedVault(obsidian.page)
  await expectDiagrams(obsidian.page, CANVAS.path, {}, ".canvas-node", ["flowchart", "flowchart"])
})
