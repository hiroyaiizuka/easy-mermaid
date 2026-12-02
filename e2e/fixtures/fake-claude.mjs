#!/usr/bin/env node
// A stand-in for Claude Code (`claude`), for e2e/specs/ask-claude-code.spec.ts only.
// It never runs the real Claude Code and makes no network requests.
//
// The plugin passes the child only HOME, PATH, LANG, TMPDIR and USER, so the
// spec cannot steer this script with an environment variable. It copies the
// script into the test's own folder instead and talks to it through files
// next to it:
//   mode         what to answer (one word, see below; "gui" when missing)
//   calls.jsonl  one line per run: the arguments, the folder it ran in, the
//                environment variable names and the prompt it read
//   pid          this process's id, written as soon as it starts
//   signals      the signals it got (one per line)
//
// Modes:
//   gui      after a short wait, a Mermaid answer the GUI can open
//   preview  a Mermaid answer the GUI cannot open (Preview only)
//   error    `is_error: true` with a reason, exit 1
//   stderr   no JSON, a reason on stderr, exit 1
//   sleep    never answers (for Cancel, closing the modal and the time-out);
//            leaves on SIGTERM
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const file = (name) => path.join(here, name)
fs.writeFileSync(file("pid"), String(process.pid))

const args = process.argv.slice(2)
for (const needed of ["-p", "--tools", "--setting-sources"]) {
  if (!args.includes(needed)) {
    process.stderr.write(`fake-claude: ${needed} is missing from the arguments\n`)
    process.exit(2)
  }
}

const mode = fs.existsSync(file("mode")) ? fs.readFileSync(file("mode"), "utf8").trim() : "gui"

let prompt = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  prompt += chunk
})
process.stdin.on("end", () => {
  fs.appendFileSync(
    file("calls.jsonl"),
    `${JSON.stringify({ args, cwd: process.cwd(), env: Object.keys(process.env).sort(), prompt, mode })}\n`,
  )
  answer()
})

process.on("SIGTERM", () => {
  fs.appendFileSync(file("signals"), "SIGTERM\n")
  process.exit(143)
})

const GUI = ["flowchart LR", '    n1(["Order"])', '    n2{"In stock?"}', '    n3["Ship it"]', "    n1 --> n2", '    n2 -->|"yes"| n3'].join("\n")
const HAND = ["flowchart LR", "    A[Start] --> B[Done]"].join("\n")

function result(text) {
  return JSON.stringify({ type: "result", subtype: "success", is_error: false, duration_ms: 1234, total_cost_usd: 0.0123, result: text })
}

function answer() {
  switch (mode) {
    case "gui":
      // Long enough for the spec to see (and photograph) the waiting screen.
      setTimeout(() => {
        process.stdout.write(result(`Here is your diagram:\n\n\`\`\`mermaid\n${GUI}\n\`\`\`\n`))
        process.exit(0)
      }, 2500)
      return
    case "preview":
      process.stdout.write(result(`\`\`\`mermaid\n${HAND}\n\`\`\``))
      process.exit(0)
      return
    case "error":
      process.stdout.write(JSON.stringify({ type: "result", subtype: "success", is_error: true, result: "Fake failure: Credit balance is too low" }))
      process.exit(1)
      return
    case "stderr":
      process.stdout.write("not json")
      process.stderr.write("fake-claude: starting\nfake-claude: first line\nfake-claude: Invalid API key · Please run /login\n")
      process.exit(1)
      return
    case "sleep":
      setInterval(() => undefined, 60_000)
      return
    default:
      process.stderr.write(`fake-claude: unknown mode ${mode}\n`)
      process.exit(2)
  }
}
