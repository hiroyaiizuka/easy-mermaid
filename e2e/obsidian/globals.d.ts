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
  setCursor(pos: { line: number; ch: number }): void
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
  }
  plugins: {
    isEnabled(): boolean
    plugins: Record<string, unknown>
    disablePlugin(id: string): Promise<void>
  }
  commands: {
    commands: Record<string, E2ECommand>
    executeCommandById(id: string): boolean
  }
  setting: {
    activeTab: { id: string; containerEl: HTMLElement } | null
    open(): void
    openTabById(id: string): void
    close(): void
  }
}

interface Window {
  app: E2EObsidianApp
  /** The leaf a spec opened last, kept between page.evaluate() calls. */
  e2eLeaf?: E2ELeaf
}
