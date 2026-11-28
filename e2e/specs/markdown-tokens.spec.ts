import fs from "node:fs"
import path from "node:path"
import { expect, test } from "../fixtures"
import { OBSIDIAN_VERSION, REPO_ROOT } from "../obsidian/paths"

// The unit tests of src/core/note-structure.ts read structure out of tokens
// recorded from Obsidian's Markdown parser. This checks the recording still
// matches what the pinned Obsidian produces, so a parser change shows up here
// instead of as a silently wrong insertion point. When it fails, the log has
// the new recording to paste into the fixture after checking the unit tests.
const FIXTURE = path.join(REPO_ROOT, "tests/fixtures/obsidian-tokens.json")

interface Recording {
  obsidian: string
  snippets: { text: string; tokens: string[][] }[]
}

test("the Markdown parser still marks the recorded notes the same way", async ({ obsidian }) => {
  const recording = JSON.parse(fs.readFileSync(FIXTURE, "utf8")) as Recording
  const texts = recording.snippets.map((snippet) => snippet.text)
  const actual = await obsidian.page.evaluate(async (texts) => {
    const { app } = window
    await app.vault.create("Tokens.md", "")
    const leaf = app.workspace.getLeaf("tab")
    await leaf.setViewState({ type: "markdown", state: { file: "Tokens.md", mode: "source", source: true }, active: true })
    const editor = leaf.view.editor as unknown as E2ECodeMirrorEditor
    const view = editor.cm
    const result: string[][][] = []
    for (const text of texts) {
      editor.setValue(text)
      // The language's parse state is the state value that holds both a tree and a parse context.
      const parse = view.state.values.find((value) => value?.tree && value.context)?.context
      if (!parse) throw new Error("no syntax tree in the editor state")
      const { doc } = view.state
      parse.updateViewport({ from: 0, to: doc.length })
      parse.work(5_000, doc.length)
      const lines: string[][] = Array.from({ length: doc.lines }, () => [])
      parse.tree.iterate({
        enter(node) {
          if (node.type.isTop) return
          const line = doc.lineAt(node.from)
          lines[line.number - 1]?.push(`${node.name}@${node.from - line.from}-${Math.min(node.to, line.to) - line.from}`)
        },
      })
      result.push(lines)
    }
    return result
  }, texts)

  const recorded: Recording = {
    obsidian: OBSIDIAN_VERSION,
    snippets: texts.map((text, i) => ({ text, tokens: actual[i] ?? [] })),
  }
  if (JSON.stringify(recorded) !== JSON.stringify(recording)) {
    console.log(`=====RECORDING=====\n${JSON.stringify(recorded, null, "\t")}\n=====END=====`)
  }
  expect(recorded).toEqual(recording)
})
