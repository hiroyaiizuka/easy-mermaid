// The slice of Obsidian's runtime `window.app` the suite reads inside
// page.evaluate(). Much of it (plugins, commands, setting) is internal API that
// the public `obsidian` typings do not declare.
interface E2ECommand {
  id: string
  name: string
}

interface E2ELeaf {
  /** `editor` is there when the leaf shows a Markdown view. */
  view: { containerEl: HTMLElement; editor?: E2EEditor; save?(): Promise<void> }
  setViewState(state: { type: string; state?: Record<string, unknown>; active?: boolean }): Promise<void>
}

interface E2EEditor {
  getValue(): string
  getCursor(): { line: number; ch: number }
  setCursor(pos: { line: number; ch: number }): void
  replaceRange(text: string, from: { line: number; ch: number }, to?: { line: number; ch: number }): void
}

interface E2EObsidianApp {
  vault: {
    adapter: { basePath: string; exists(path: string): Promise<boolean>; read(path: string): Promise<string> }
    getName(): string
    getAbstractFileByPath(path: string): unknown
    modify(file: unknown, data: string): Promise<void>
    create(path: string, data: string): Promise<unknown>
    createFolder(path: string): Promise<unknown>
  }
  workspace: {
    layoutReady: boolean
    activeEditor: { editor?: E2EEditor } | null
    getLeaf(newLeaf?: boolean | "tab"): E2ELeaf
    getLeavesOfType(type: string): unknown[]
    detachLeavesOfType(type: string): void
    leftSplit?: { collapse(): void }
    rightSplit?: { collapse(): void }
  }
  plugins: {
    isEnabled(): boolean
    plugins: Record<string, unknown>
    disablePlugin(id: string): Promise<void>
    enablePlugin(id: string): Promise<boolean>
    loadManifests(): Promise<void>
    enablePluginAndSave(id: string): Promise<boolean>
  }
  commands: {
    commands: Record<string, E2ECommand>
    executeCommandById(id: string): boolean
  }
  setting: {
    /** setControlValue is how a declarative settings tab writes a value (what flipping a toggle calls). */
    activeTab: { id: string; containerEl: HTMLElement; setControlValue(key: string, value: unknown): void | Promise<void> } | null
    open(): void
    openTabById(id: string): void
    close(): void
  }
}

interface Window {
  app: E2EObsidianApp
  /** The leaf a spec opened last, kept between page.evaluate() calls. */
  e2eLeaf?: E2ELeaf
  /** The canvas leaf a spec opened last (send-to-canvas.spec.ts), kept while other leaves open. */
  e2eCanvasLeaf?: E2ELeaf
  /** Excalidraw's automation API, there once the Excalidraw plugin is on (send-to-excalidraw.spec.ts). */
  ExcalidrawAutomate?: E2EExcalidrawAutomate
  /** Electron's require in the renderer: @electron/remote sizes the window, and Electron's clipboard is read and set by ai-paste.spec.ts. */
  require(id: "@electron/remote"): { getCurrentWindow(): { setContentSize(width: number, height: number): void }; clipboard?: E2EClipboard }
  require(id: "electron"): { clipboard?: E2EClipboard }
}

/** Electron's clipboard, as far as ai-paste.spec.ts uses it. */
interface E2EClipboard {
  readText(): string
  writeText(text: string): void
}

/** The CodeMirror 6 view under an Obsidian editor, as far as markdown-tokens.spec.ts reads it. */
interface E2ECodeMirrorEditor extends E2EEditor {
  setValue(text: string): void
  cm: {
    state: {
      doc: { length: number; lines: number; lineAt(pos: number): { number: number; from: number; to: number } }
      values: ({ tree?: unknown; context?: E2EParseContext } | null | undefined)[]
    }
  }
}

interface E2EParseContext {
  tree: { iterate(spec: { enter(node: { name: string; from: number; to: number; type: { isTop: boolean } }): void }): void }
  updateViewport(viewport: { from: number; to: number }): void
  work(time: number, upto: number): boolean
}

/** An element of an Excalidraw scene, as far as send-to-excalidraw.spec.ts reads it. */
interface E2EExcalidrawElement {
  id: string
  type: string
  x: number
  y: number
  width: number
  height: number
  isDeleted?: boolean
  text?: string
  link?: string | null
}

/** The calls of ExcalidrawAutomate the specs use to make a drawing to send to. */
interface E2EExcalidrawAutomate {
  getAPI(): E2EExcalidrawAutomate
  reset(): void
  addRect(topX: number, topY: number, width: number, height: number): string
  addText(topX: number, topY: number, text: string): string
  create(params: { filename: string; foldername: string; exactPath: string; silent: boolean }): Promise<string>
}

/** The Excalidraw view of an open drawing. */
interface E2EExcalidrawView {
  file: { path: string } | null
  isLoaded?: boolean
  containerEl: HTMLElement
  excalidrawAPI?: { getSceneElements(): readonly E2EExcalidrawElement[] }
}
