import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test as base, expect } from "@playwright/test"
import { type ObsidianLanguage, type ObsidianSession, launchObsidian } from "./obsidian/launch"

export { expect }

interface Fixtures {
  /** Obsidian's UI language for the test; override with test.use(). */
  language: ObsidianLanguage
  /**
   * A fresh, empty home folder of Obsidian's own. There is no way to hand it
   * the real one: Obsidian recreates ~/.obsidian-cli.sock in its home on start
   * and deletes it on quit, which cut the owner's Obsidian off from its CLI.
   */
  home: string
  /** A fresh Obsidian with the built plugin loaded, closed after the test. */
  obsidian: ObsidianSession
}

export const test = base.extend<Fixtures>({
  language: ["en", { option: true }],
  // Under the system temp folder rather than the test's output folder: a UNIX
  // socket path is capped at 104–108 bytes, and <home>/.obsidian-cli.sock
  // under e2e-results/output/<test>/ would pass that on CI.
  home: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "em-e2e-home-"))
    try {
      await use(dir)
    } finally {
      // Helpers killed with the process group may still be writing caches here.
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
    }
  },

  obsidian: async ({ language, home }, use, testInfo) => {
    const obsidianExecutable = process.env.PLUGIN_E2E_OBSIDIAN
    if (!obsidianExecutable) throw new Error("global-setup did not locate Obsidian")

    const session = await launchObsidian({
      workDir: testInfo.outputPath("run"),
      language,
      obsidianExecutable,
      ldLibraryPath: process.env.PLUGIN_E2E_LD_LIBRARY_PATH ?? "",
      home,
    })
    try {
      await use(session)

      // Every test also asserts the plugin logged no errors while it ran.
      expect(session.errors, "console errors / uncaught exceptions in Obsidian").toEqual([])
    } finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach("screenshot", {
          body: await session.page.screenshot().catch(() => Buffer.alloc(0)),
          contentType: "image/png",
        })
        await testInfo.attach("console", {
          body: session.consoleLines.join("\n"),
          contentType: "text/plain",
        })
      }
      await session.close()
    }
  },
})
