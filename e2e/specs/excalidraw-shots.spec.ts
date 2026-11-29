// THROWAWAY (do not merge): screenshots for the 0.2.0 decision "should a part
// land in Excalidraw as shapes (addMermaid) or as an embed of the part note?".
// It installs Excalidraw 2.29.4 and Excalidraw Extras 0.2.1 from GitHub
// Releases into the CI vault, places the same part both ways, edits the part,
// and saves screenshots plus a findings JSON to e2e-results/screenshots/.
import fs from "node:fs"
import path from "node:path"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures"
import type { ObsidianSession } from "../obsidian/launch"
import { cacheRoot } from "../obsidian/paths"

declare global {
  interface Window {
    ExcalidrawAutomate?: any
    e2eEa?: any
    e2eShot?: Record<string, any>
    e2eFit(elements: any[]): void
  }
}

const PLUGINS = [
  { id: "excalidraw-extras", repo: "zsviczian/obsidian-excalidraw-extras", version: "0.2.1" },
  { id: "obsidian-excalidraw-plugin", repo: "zsviczian/obsidian-excalidraw-plugin", version: "2.29.4" },
] as const
const FILES = ["main.js", "manifest.json", "styles.css"]
const SCREENSHOTS = path.join(process.cwd(), "e2e-results", "screenshots")
const WINDOW = { width: 1280, height: 800 }

const PART = "Mermaid/Flow.md"
const FLOW = [
  "flowchart TB",
  '    n1(["Start"])',
  '    n2{"Decide?"}',
  '    n3(["Done"])',
  "    n1 --> n2",
  '    n2 -->|"yes"| n3',
  '    n2 -->|"no"| n1',
].join("\n")
const FLOW_EDITED = [
  "flowchart TB",
  '    n1(["Start"])',
  '    n2{"Decide?"}',
  '    n3(["Finished"])',
  '    n4["Retry"]',
  "    n1 --> n2",
  '    n2 -->|"yes"| n3',
  '    n2 -->|"no"| n4',
  "    n4 --> n1",
].join("\n")
const MINDMAP = ["mindmap", '    n1(-"Topic"-)', '      n2(-"Idea 1"-)', '        n3(-"Detail"-)', '      n4(-"Idea 2"-)'].join("\n")
const block = (mermaid: string) => `\`\`\`mermaid\n${mermaid}\n\`\`\`\n`

const findings: Record<string, unknown> = {}

function pluginCacheDir(id: string, version: string): string {
  return path.join(cacheRoot(), "excalidraw-shots", `${id}@${version}`)
}

// Fetched once per run (CI only; the suite never runs on the owner's Mac).
test.beforeAll(async () => {
  test.setTimeout(180_000)
  for (const { id, repo, version } of PLUGINS) {
    const dir = pluginCacheDir(id, version)
    fs.mkdirSync(dir, { recursive: true })
    for (const file of FILES) {
      const target = path.join(dir, file)
      if (fs.existsSync(target) && fs.statSync(target).size > 0) continue
      const url = `https://github.com/${repo}/releases/download/${version}/${file}`
      const response = await fetch(url, { redirect: "follow" })
      if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`)
      fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()))
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")) as { id: string; version: string }
    expect(manifest).toMatchObject({ id, version })
  }
})

// After every test, merged into what is on disk: a failed test restarts the worker and its module state.
test.afterEach(() => {
  fs.mkdirSync(SCREENSHOTS, { recursive: true })
  const file = path.join(SCREENSHOTS, "excalidraw-findings.json")
  const previous = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>) : {}
  fs.writeFileSync(file, JSON.stringify({ ...previous, ...findings }, null, 2))
})

/** Copies both plugins into the running vault and turns them on, Extras first. */
async function installExcalidraw(session: ObsidianSession): Promise<void> {
  for (const { id, version } of PLUGINS) {
    const target = path.join(session.vaultDir, ".obsidian", "plugins", id)
    fs.mkdirSync(target, { recursive: true })
    for (const file of FILES) fs.copyFileSync(path.join(pluginCacheDir(id, version), file), path.join(target, file))
  }
  // No release-notes modal on first start.
  fs.writeFileSync(
    path.join(session.vaultDir, ".obsidian", "plugins", "obsidian-excalidraw-plugin", "data.json"),
    JSON.stringify({ previousRelease: "2.29.4", showReleaseNotes: false }),
  )
  await session.page.evaluate(async (ids) => {
    const plugins = window.app.plugins as any
    await plugins.loadManifests()
    for (const id of ids) await plugins.enablePluginAndSave(id)
  }, PLUGINS.map((p) => p.id))
  await session.page.waitForFunction(
    () => {
      const ex = (window.app.plugins.plugins as any)["obsidian-excalidraw-plugin"]
      return !!ex?.isReady && !!window.ExcalidrawAutomate && !!(window.app.plugins.plugins as any)["excalidraw-extras"]
    },
    undefined,
    { timeout: 90_000 },
  )
}

async function sizeWindow(page: Page): Promise<void> {
  await page.evaluate(({ width, height }) => {
    window.require("@electron/remote").getCurrentWindow().setContentSize(width, height)
    const ws = window.app.workspace as any
    ws.leftSplit?.collapse?.()
    ws.rightSplit?.collapse?.()
  }, WINDOW)
  await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([WINDOW.width, WINDOW.height])
}

async function shot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SCREENSHOTS, name) })
}

/** Creates `filename`.excalidraw.md with ExcalidrawAutomate, opens it and points window.e2eEa at its view. */
async function openDrawing(page: Page, filename: string): Promise<string> {
  const drawing = await page.evaluate(async (filename) => {
    const ea = window.ExcalidrawAutomate.getAPI()
    ea.reset()
    // Without foldername, Excalidraw's default folder ("Excalidraw/") is used.
    const created: string = await ea.create({ filename, onNewPane: false })
    window.e2eEa = ea
    window.e2eShot = {}
    // Fit with a margin so the floating toolbar does not cover the top of the scene.
    // The wrapped Excalidraw API has no scrollToContent, so zoom to fit, then zoom out about the centre.
    window.e2eFit = (elements) => {
      window.e2eEa.viewZoomToElements(false, elements)
      setTimeout(() => {
        const api = window.e2eEa.getExcalidrawAPI()
        const { zoom, scrollX, scrollY, width, height } = api.getAppState()
        const next = zoom.value * 0.75
        const cx = width / 2 / zoom.value - scrollX
        const cy = height / 2 / zoom.value - scrollY
        api.updateScene({ appState: { zoom: { value: next }, scrollX: width / 2 / next - cx, scrollY: height / 2 / next - cy } })
      }, 500)
    }
    return created
  }, filename)
  await waitForDrawingView(page, drawing)
  findings[`drawing.${filename}`] = drawing
  return drawing
}

async function waitForDrawingView(page: Page, drawing: string): Promise<void> {
  await page.waitForFunction(
    (drawing) => {
      const leaves = (window.app.workspace as any).getLeavesOfType("excalidraw") as any[]
      const v = leaves.map((leaf) => leaf.view).find((view) => view?.file?.path === drawing)
      if (!v?.excalidrawAPI) return false
      window.e2eEa.setView(v)
      return true
    },
    drawing,
    { timeout: 60_000 },
  )
}

/** Everything the Excalidraw view of window.e2eEa currently holds, summarised. */
function sceneSummary(page: Page) {
  return page.evaluate(() => {
    const ea = window.e2eEa
    const elements = ea.getViewElements() as any[]
    const container = ea.targetView.containerEl as HTMLElement
    const embedHosts = Array.from(container.querySelectorAll(".excalidraw__embeddable-container"))
    return {
      types: elements.map((e) => e.type).sort(),
      texts: elements.filter((e) => e.type === "text").map((e) => e.text as string),
      embedDiagramKinds: embedHosts.flatMap((host) =>
        Array.from(host.querySelectorAll("svg[aria-roledescription]")).map((svg) => svg.getAttribute("aria-roledescription")),
      ),
      embedText: embedHosts.map((host) => (host.textContent ?? "").replace(/\s+/g, " ").trim()),
    }
  })
}

function watchTraffic(page: Page): { outbound: string[]; stop(): void } {
  const outbound: string[] = []
  const onTraffic = (traffic: { url(): string }) => {
    if (/^(https?|wss?):/.test(traffic.url())) outbound.push(traffic.url())
  }
  page.on("request", onTraffic)
  page.on("websocket", onTraffic)
  return {
    outbound,
    stop() {
      page.off("request", onTraffic)
      page.off("websocket", onTraffic)
    },
  }
}

/** Console errors are written down for the report, not failed on (third-party plugins log their own). */
function keepConsoleErrors(session: ObsidianSession, key: string): void {
  findings[`${key}.consoleErrors`] = [...session.errors]
  session.errors.length = 0
}

test("shapes vs embed of the same part, before and after editing the part", async ({ obsidian }) => {
  test.setTimeout(300_000)
  const { page } = obsidian
  const traffic = watchTraffic(page)
  try {
    await installExcalidraw(obsidian)
    await sizeWindow(page)
    await page.evaluate(
      async ({ part, body }) => {
        await window.app.vault.createFolder("Mermaid")
        await window.app.vault.create(part, body)
      },
      { part: PART, body: block(FLOW) },
    )
    await openDrawing(page, "Shots")

    // Left: shapes from addMermaid, moved under their label. Right: the part note as an embeddable.
    const placed = await page.evaluate(
      async ({ flow, part }) => {
        const ea = window.e2eEa
        ea.style.fontSize = 20
        ea.addText(0, -80, "Shapes (copy)", { fontSize: 28 })
        ea.addText(620, -80, "Embed (stays in sync)", { fontSize: 28 })
        const ids = await ea.addMermaid(flow)
        if (typeof ids === "string") throw new Error(`addMermaid: ${ids}`)
        const shapes = ids.map((id: string) => ea.getElement(id))
        const minX = Math.min(...shapes.map((e: any) => e.x))
        const minY = Math.min(...shapes.map((e: any) => e.y))
        for (const e of shapes) {
          e.x += 0 - minX
          e.y += 0 - minY
        }
        const file = window.app.vault.getAbstractFileByPath(part)
        const embedId = ea.addEmbeddable(620, 0, 460, 480, undefined, file)
        await ea.addElementsToView(false, true, true)
        ea.clear()
        window.e2eShot = { shapeIds: ids, embedId, groupIds: shapes[0]?.groupIds ?? [] }
        window.e2eFit(ea.getViewElements())
        return { shapeIds: ids as string[], embedId: embedId as string, link: ea.getViewElements().find((e: any) => e.id === embedId)?.link }
      },
      { flow: FLOW, part: PART },
    )
    findings["embed.link"] = placed.link
    expect(placed.shapeIds.length, "addMermaid should give several elements, not one image").toBeGreaterThan(1)

    await expect
      .poll(async () => (await sceneSummary(page)).embedDiagramKinds, { timeout: 60_000, message: "embedded part draws its flowchart" })
      .toEqual(["flowchart"])
    await page.waitForTimeout(2_000)
    const before = await sceneSummary(page)
    findings["before"] = before
    expect(before.types.filter((t) => t === "embeddable")).toHaveLength(1)
    expect(before.texts).toEqual(expect.arrayContaining(["Start", "Decide?", "Done", "yes", "no"]))
    await shot(page, "01-excalidraw-shapes-vs-embed-before.png")

    // 2: zoom to the shapes, enter their group and select the diamond and an arrow on their own.
    const picked = await page.evaluate(() => {
      const ea = window.e2eEa
      const { shapeIds } = window.e2eShot!
      const shapes = (ea.getViewElements() as any[]).filter((e) => shapeIds.includes(e.id))
      window.e2eFit(shapes)
      const diamond = shapes.find((e) => e.type === "diamond")
      const arrow = shapes.find((e) => e.type === "arrow")
      window.e2eShot!.picked = [diamond?.id, arrow?.id]
      return { diamond: !!diamond, arrow: !!arrow }
    })
    expect(picked).toEqual({ diamond: true, arrow: true })
    // The zoom settles asynchronously and clears the selection, so select afterwards and poll.
    await page.waitForTimeout(1_500)
    const selectedCount = () =>
      page.evaluate(() => {
        const ea = window.e2eEa
        const { groupIds, picked } = window.e2eShot!
        const api = ea.getExcalidrawAPI()
        api.updateScene({
          appState: {
            editingGroupId: groupIds[0] ?? null,
            selectedGroupIds: {},
            selectedElementIds: Object.fromEntries(picked.map((id: string) => [id, true])),
          },
        })
        return new Promise<number>((resolve) =>
          setTimeout(() => resolve(Object.keys(api.getAppState().selectedElementIds).filter((id) => picked.includes(id)).length), 300),
        )
      })
    await expect.poll(selectedCount, { timeout: 15_000 }).toBe(2)
    findings["shapes.selected"] = { ...picked, selected: 2, editingGroupId: await page.evaluate(() => window.e2eEa.getExcalidrawAPI().getAppState().editingGroupId) }
    await page.waitForTimeout(1_000)
    await shot(page, "02-shapes-selected.png")

    // Shapes are ordinary Excalidraw elements: recolour the diamond through the API.
    const recoloured = await page.evaluate(async () => {
      const ea = window.e2eEa
      const diamond = (ea.getViewElements() as any[]).find((e) => e.type === "diamond" && window.e2eShot!.shapeIds.includes(e.id))
      ea.copyViewElementsToEAforEditing([diamond])
      ea.getElement(diamond.id).backgroundColor = "#ffec99"
      ea.getElement(diamond.id).fillStyle = "solid"
      await ea.addElementsToView(false, true)
      ea.clear()
      ea.getExcalidrawAPI().updateScene({ appState: { selectedElementIds: {}, editingGroupId: null } })
      return (ea.getViewElements() as any[]).find((e) => e.id === diamond.id)?.backgroundColor
    })
    findings["shapes.recoloured"] = recoloured
    expect(recoloured).toBe("#ffec99")

    // Edit the part note: Done -> Finished, one more node.
    await page.evaluate(
      async ({ part, body }) => {
        const file = window.app.vault.getAbstractFileByPath(part)
        await window.app.vault.modify(file, body)
        const ea = window.e2eEa
        window.e2eFit(ea.getViewElements())
      },
      { part: PART, body: block(FLOW_EDITED) },
    )
    const embedUpdated = await expect
      .poll(async () => (await sceneSummary(page)).embedText.join(" "), { timeout: 60_000 })
      .toContain("Finished")
      .then(() => true)
      .catch(() => false)
    findings["embed.redrawnAfterEdit"] = embedUpdated
    await page.waitForTimeout(2_000)
    const after = await sceneSummary(page)
    findings["after"] = after
    expect(after.texts, "the shapes are a copy and keep the old label").toContain("Done")
    expect(after.texts).not.toContain("Finished")
    await shot(page, "03-after-edit-whole.png")

    await page.evaluate(() => {
      const ea = window.e2eEa
      const embed = (ea.getViewElements() as any[]).filter((e) => e.id === window.e2eShot!.embedId)
      window.e2eFit(embed)
    })
    await page.waitForTimeout(2_000)
    findings["afterZoomEmbed"] = await sceneSummary(page)
    await shot(page, "04-after-edit-embed.png")
    expect(embedUpdated, "the embed shows the edited part").toBe(true)
  } finally {
    traffic.stop()
    findings["main.outbound"] = traffic.outbound
    keepConsoleErrors(obsidian, "main")
  }
})

test("a mindmap part through addMermaid becomes one image", async ({ obsidian }) => {
  test.setTimeout(240_000)
  const { page } = obsidian
  const traffic = watchTraffic(page)
  try {
    await installExcalidraw(obsidian)
    await sizeWindow(page)
    await openDrawing(page, "Mindmap")
    const result = await page.evaluate(async (mindmap) => {
      const ea = window.e2eEa
      ea.addText(0, -80, "Mindmap via addMermaid", { fontSize: 28 })
      const ids = await ea.addMermaid(mindmap)
      if (typeof ids === "string") return { error: ids }
      const types = ids.map((id: string) => ea.getElement(id).type)
      for (const id of ids) {
        const e = ea.getElement(id)
        e.x = 0
        e.y = 0
      }
      await ea.addElementsToView(false, true, true)
      ea.clear()
      window.e2eFit(ea.getViewElements())
      return { types }
    }, MINDMAP)
    findings["mindmap"] = result
    await page.waitForTimeout(3_000)
    await shot(page, "05-mindmap-as-image.png")
    expect(result).toEqual({ types: ["image"] })
  } finally {
    traffic.stop()
    findings["mindmap.outbound"] = traffic.outbound
    keepConsoleErrors(obsidian, "mindmap")
  }
})

// The other way to "embed": the part note as an Excalidraw image (Markdown rendered to SVG).
test("the part note as a Markdown image, before and after editing", async ({ obsidian }) => {
  test.setTimeout(240_000)
  const { page } = obsidian
  const traffic = watchTraffic(page)
  try {
    await installExcalidraw(obsidian)
    await sizeWindow(page)
    await page.evaluate(
      async ({ part, body }) => {
        await window.app.vault.createFolder("Mermaid")
        await window.app.vault.create(part, body)
      },
      { part: PART, body: block(FLOW) },
    )
    await openDrawing(page, "MdImage")
    const readImage = () =>
      page.evaluate(() => {
        const ea = window.e2eEa
        const image = (ea.getViewElements() as any[]).find((e) => e.type === "image")
        const file = image ? ea.getExcalidrawAPI().getFiles()[image.fileId] : undefined
        const dataURL: string = file?.dataURL ?? ""
        let svg = ""
        try {
          svg = dataURL.startsWith("data:image/svg+xml;base64,") ? atob(dataURL.split(",")[1]) : decodeURIComponent(dataURL.split(",")[1] ?? "")
        } catch {
          svg = ""
        }
        return {
          count: (ea.getViewElements() as any[]).filter((e) => e.type === "image").length,
          mime: file?.mimeType,
          length: dataURL.length,
          hasMermaidSvg: /aria-roledescription/.test(svg),
          hasCodeBlock: /flowchart TB/.test(svg),
          hasDone: svg.includes("Done"),
          hasFinished: svg.includes("Finished"),
        }
      })
    await page.evaluate(async (part) => {
      const ea = window.e2eEa
      ea.addText(0, -80, "Markdown image of the part", { fontSize: 28 })
      await ea.addImage(0, 0, window.app.vault.getAbstractFileByPath(part))
      await ea.addElementsToView(false, true, true)
      ea.clear()
      window.e2eFit(ea.getViewElements())
    }, PART)
    await expect.poll(async () => (await readImage()).length, { timeout: 30_000 }).toBeGreaterThan(0)
    await page.waitForTimeout(3_000)
    findings["mdImage.before"] = await readImage()
    await shot(page, "06-md-image-before.png")

    await page.evaluate(
      async ({ part, body }) => {
        await window.app.vault.modify(window.app.vault.getAbstractFileByPath(part), body)
      },
      { part: PART, body: block(FLOW_EDITED) },
    )
    const updated = await expect
      .poll(async () => (await readImage()).hasFinished, { timeout: 20_000 })
      .toBe(true)
      .then(() => true)
      .catch(() => false)
    await page.waitForTimeout(2_000)
    findings["mdImage.after"] = { ...(await readImage()), updated }
    await shot(page, "07-md-image-after-edit.png")

    // Does closing and reopening the drawing pick up the edit?
    const drawing = findings["drawing.MdImage"] as string
    await page.evaluate(async (drawing) => {
      const leaf = window.e2eEa.targetView.leaf
      await leaf.setViewState({ type: "markdown", state: { file: "Welcome.md" } })
      await leaf.setViewState({ type: "excalidraw", state: { file: drawing }, active: true })
    }, drawing)
    await waitForDrawingView(page, drawing)
    const updatedOnReopen = await expect
      .poll(async () => (await readImage()).hasFinished, { timeout: 30_000 })
      .toBe(true)
      .then(() => true)
      .catch(() => false)
    await page.evaluate(() => window.e2eFit(window.e2eEa.getViewElements()))
    await page.waitForTimeout(2_000)
    findings["mdImage.afterReopen"] = { ...(await readImage()), updatedOnReopen }
    await shot(page, "08-md-image-after-reopen.png")
  } finally {
    traffic.stop()
    findings["mdImage.outbound"] = traffic.outbound
    keepConsoleErrors(obsidian, "mdImage")
  }
})
