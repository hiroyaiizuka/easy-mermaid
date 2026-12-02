import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { expect, test } from "../fixtures"
import { PLUGIN_ID } from "../obsidian/paths"

// The command IDs the plugin registers. Once released they are stable API:
// add to this list, never rename. Keep it in sync with src/.
// "ask-claude-code" is not here: it is registered only once the setting
// "Use local Claude Code" is on (off by default). ask-claude-code.spec.ts checks it.
const COMMAND_IDS = ["insert-diagram", "extract-block", "edit-block", "insert-from-library", "send-to-canvas", "send-to-excalidraw", "copy-ai-prompt", "paste-from-ai"].map((id) => `${PLUGIN_ID}:${id}`)

test("loads the plugin outside restricted mode", async ({ obsidian }) => {
  const state = await obsidian.page.evaluate((id) => ({
    communityPluginsEnabled: window.app.plugins.isEnabled(),
    loaded: id in window.app.plugins.plugins,
  }), PLUGIN_ID)

  expect(state).toEqual({ communityPluginsEnabled: true, loaded: true })
  // The "Do you trust the author of this vault?" prompt must not be up.
  await expect(obsidian.page.locator(".modal-container")).toHaveCount(0)
})

// Obsidian creates ~/.obsidian-cli.sock in its home on start and deletes it on
// quit. Run with the real home, that cut the owner's Obsidian off from its CLI.
test("runs Obsidian on a home folder of its own, not the runner's", async ({ obsidian, home }) => {
  const seen = await obsidian.page.evaluate(() => {
    const nodeRequire = (window as unknown as { require: (id: string) => { homedir(): string } }).require
    return { env: process.env.HOME, homedir: nodeRequire("os").homedir() }
  })

  const ownHome = fs.realpathSync(home)
  expect(seen).toEqual({ env: ownHome, homedir: ownHome })
  expect(ownHome).not.toBe(fs.realpathSync(os.homedir()))

  // Whether Obsidian 1.15.1 opens the CLI socket with no CLI configured is not
  // known, so report it rather than assert it.
  const ownSocket = path.join(ownHome, ".obsidian-cli.sock")
  test.info().annotations.push({ type: "own-home CLI socket", description: String(fs.existsSync(ownSocket)) })
  // A CI runner has no Obsidian of its own, so a socket in its real home can
  // only come from the test Obsidian.
  if (process.env.CI) {
    expect(fs.existsSync(path.join(os.homedir(), ".obsidian-cli.sock")), "socket in the runner's real home").toBe(false)
  }
})

test("registers its commands", async ({ obsidian }) => {
  const registered = await obsidian.page.evaluate(
    (prefix) => Object.keys(window.app.commands.commands).filter((id) => id.startsWith(prefix)),
    `${PLUGIN_ID}:`,
  )

  expect(registered.sort()).toEqual([...COMMAND_IDS].sort())
})

test("opens its settings tab", async ({ obsidian }) => {
  const { page } = obsidian
  await page.evaluate((id) => {
    window.app.setting.open()
    window.app.setting.openTabById(id)
  }, PLUGIN_ID)

  // Obsidian 1.13 opens settings in a popout window, so read the tab through
  // the settings object rather than the main window's DOM.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const tab = window.app.setting.activeTab
        return {
          id: tab?.id,
          attached: tab?.containerEl.isConnected ?? false,
          rendersSettings: (tab?.containerEl.querySelectorAll(".setting-item").length ?? 0) > 0,
        }
      }),
    )
    .toEqual({ id: PLUGIN_ID, attached: true, rendersSettings: true })
  await page.evaluate(() => window.app.setting.close())
})
