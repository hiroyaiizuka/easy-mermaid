import type { Page } from "@playwright/test"

/**
 * The kinds of the diagrams drawn under `scope` in the leaf a spec opened last
 * (window.e2eLeaf), sorted. Mermaid 11 calls a flowchart "flowchart-v2"; Pele
 * calls it "flowchart", so the suffix is dropped.
 */
export function drawnDiagramKinds(page: Page, scope: string): Promise<string[]> {
  return page.evaluate(
    (scope) =>
      Array.from(window.e2eLeaf?.view.containerEl.querySelectorAll(`${scope} svg[aria-roledescription]`) ?? [])
        .map((svg) => (svg.getAttribute("aria-roledescription") ?? "").replace(/-v2$/, ""))
        .sort(),
    scope,
  )
}
