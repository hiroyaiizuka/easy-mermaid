import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import type { ObsidianSession } from "./launch"
import { cacheRoot } from "./paths"

/**
 * Third-party plugins the Excalidraw specs put into the test vault. Pinned to a
 * version and to the SHA-256 of each release file, so a run is reproducible
 * and a re-uploaded asset fails loudly instead of being tested. Bump the
 * version and the hashes together, deliberately.
 *
 * Excalidraw Extras carries the Mermaid converter that Excalidraw's
 * `addMermaid` uses; Excalidraw 2.29.4 accepts exactly the converter that
 * Extras 0.2.1 ships (mermaid-to-excalidraw 3.6.0).
 */
export const EXCALIDRAW_PLUGINS = [
  {
    id: "excalidraw-extras",
    repo: "zsviczian/obsidian-excalidraw-extras",
    version: "0.2.1",
    sha256: {
      "main.js": "387e1c2642e92712bed038142f7e04bff2051456c440d2cd92fd7f15969a3f56",
      "manifest.json": "6820958e66d6736ae5114f41349a24ea152495e9055a043f6bde47fde1e6e967",
      "styles.css": "3de04a6882b3e43b48f81231962c5f52afbd7146cc986fb0c86631ac5de30eda",
    },
  },
  {
    id: "obsidian-excalidraw-plugin",
    repo: "zsviczian/obsidian-excalidraw-plugin",
    version: "2.29.4",
    sha256: {
      "main.js": "dcc03cd987d038b408e287c387c012874006c89f194cf822118842a73faa0dd5",
      "manifest.json": "ea355271a624206630e1160aa947365fd10b07cfb03060ba38752f3a23e54161",
      "styles.css": "5013ed45350cc03607635265f1335e96f28a73cec99fbd187bd1a7d9f7bf621a",
    },
  },
] as const

type CommunityPlugin = (typeof EXCALIDRAW_PLUGINS)[number]

function pluginCacheDir({ id, version }: CommunityPlugin): string {
  return path.join(cacheRoot(), "community-plugins", `${id}@${version}`)
}

function sha256(file: string): string {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

/**
 * Downloads the pinned release files from GitHub Releases into the shared
 * cache (once; CI caches the folder), and checks every hash. Runs in the test
 * runner (Node), never inside Obsidian.
 */
export async function ensureExcalidrawDownloaded(): Promise<void> {
  for (const plugin of EXCALIDRAW_PLUGINS) {
    const dir = pluginCacheDir(plugin)
    fs.mkdirSync(dir, { recursive: true })
    for (const [file, expected] of Object.entries(plugin.sha256)) {
      const target = path.join(dir, file)
      if (fs.existsSync(target) && sha256(target) === expected) continue
      const url = `https://github.com/${plugin.repo}/releases/download/${plugin.version}/${file}`
      const response = await fetch(url, { redirect: "follow" })
      if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`)
      fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()))
      const actual = sha256(target)
      if (actual !== expected) {
        fs.rmSync(target)
        throw new Error(`${url} has SHA-256 ${actual}, expected ${expected}`)
      }
    }
  }
}

/**
 * Copies Excalidraw and Excalidraw Extras into the running test vault, turns
 * them on (Extras first) and waits until ExcalidrawAutomate is up.
 * Call ensureExcalidrawDownloaded() first (in beforeAll).
 */
export async function installExcalidraw(session: ObsidianSession): Promise<void> {
  for (const plugin of EXCALIDRAW_PLUGINS) {
    const target = path.join(session.vaultDir, ".obsidian", "plugins", plugin.id)
    fs.mkdirSync(target, { recursive: true })
    for (const file of Object.keys(plugin.sha256)) fs.copyFileSync(path.join(pluginCacheDir(plugin), file), path.join(target, file))
  }
  // No release-notes modal on the first start.
  fs.writeFileSync(
    path.join(session.vaultDir, ".obsidian", "plugins", "obsidian-excalidraw-plugin", "data.json"),
    JSON.stringify({ previousRelease: "2.29.4", showReleaseNotes: false }),
  )
  await session.page.evaluate(async (ids) => {
    const { plugins } = window.app
    await plugins.loadManifests()
    for (const id of ids) await plugins.enablePluginAndSave(id)
  }, EXCALIDRAW_PLUGINS.map((plugin) => plugin.id))
  await session.page.waitForFunction(
    () => {
      const { plugins } = window.app.plugins
      const excalidraw = plugins["obsidian-excalidraw-plugin"] as { isReady?: boolean } | undefined
      return !!excalidraw?.isReady && !!window.ExcalidrawAutomate && !!plugins["excalidraw-extras"]
    },
    undefined,
    { timeout: 90_000 },
  )
}
