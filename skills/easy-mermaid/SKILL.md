---
name: easy-mermaid
description: Draw Mermaid diagrams as Easy Mermaid part notes that the Obsidian plugin lists, embeds, and reopens in its GUI. Use when the user asks for a diagram in an Obsidian vault that has the Easy Mermaid plugin, or asks to add a part to its parts folder.
---

# Easy Mermaid parts

A part note is a Markdown note in the vault's parts folder. Its body is one ```mermaid block in the exact form the Easy Mermaid GUI writes. Easy Mermaid lists the note in its parts library, embeds it, sends it to Canvas or Excalidraw, and opens it with **Edit Mermaid block in GUI**.

You write the note. `check-part` tells you whether the GUI can open it, and if not, which line to fix. Easy Mermaid and `check-part` never send anything over the network. Only the one-time setup below downloads (the clone and `npm ci`).

## 1. Set up once

`check-part` runs from a clone of the repository. Copying only this folder does not work.

1. Read the plugin version in the vault: `<vault>/<settings folder>/plugins/easy-mermaid/manifest.json`, field `version`. The settings folder is `.obsidian` unless the user changed it. If that file is not there, look for the `manifest.json` with `"id": "easy-mermaid"` in the other folders under `plugins/`.
2. Clone the tag for that version. Do not use `main`: it can judge differently from the GUI the user has.
   ```bash
   git clone --branch <version> https://github.com/hiroyaiizuka/easy-mermaid.git
   cd easy-mermaid && npm ci
   ```
3. Tags before `0.3.0` have no `check-part`. If the vault has an older version, ask the user to update Easy Mermaid.

Needs Node 22 or later. Run every command below from the clone.

## 2. Ask before you write

Before you write to a vault the user really uses, ask which vault and which folder. Never write into an existing note. You only create new part notes.

## 3. Find the parts folder

```bash
node scripts/check-part.mjs --vault <vault>
```

Use `partsFolder` from the JSON. Do not work it out from the settings yourself. Add `--config-dir <folder>` when the vault keeps its settings somewhere other than `.obsidian`. Folders under the parts folder count too. If you are unsure, ask the user.

## 4. The note's shape

The whole body is one ```mermaid block. Frontmatter may come first. Put nothing else in the note: no heading, no text, no second block.

````markdown
```mermaid
flowchart LR
    n1["Start"]
    n2["Done"]
    n1 --> n2
```
````

## 5. Write what the GUI writes

Rules for every type:

- The first line names the type (below). Every other line starts with 4 spaces.
- Write the header, then every node line, then every link line. Do not mix nodes and links.
- Node ids are `n1`, `n2`, `n3`, … in order. Other ids (`A`, `start`, `n01`) do not open. Skipped numbers open, but do not use big numbers.
- A label is one line. Do not write `<br>`.
- Escape these characters in labels: `"` → `#quot;`, `#` → `#35;`, `;` → `#59;`, `%` → `#37;`, `&` → `#38;`, `<` → `#60;`, `>` → `#62;`, `[` → `#91;`, `]` → `#93;`, `{` → `#123;`, `}` → `#125;`, `|` → `#124;`, `` ` `` → `#96;`. In labels that are not in quotes (sequence diagram names and messages, state transition labels), also escape `:` → `#58;`, and trim spaces at both ends.

Tricky labels are easier as Diagram JSON (section 7): `check-part` writes the escapes for you.

### Flowchart

First line: `flowchart TB`, `flowchart LR`, `flowchart BT`, or `flowchart RL`.

| Node | Line |
| --- | --- |
| Rectangle | `n1["Label"]` |
| Rounded | `n1("Label")` |
| Diamond | `n1{"Label"}` |
| Circle | `n1(("Label"))` |
| Stadium | `n1(["Label"])` |

Links, without and with a label:

- Arrow: `n1 --> n2`, `n1 -->|"Label"| n2`
- Dotted arrow: `n1 -.-> n2`, `n1 -.->|"Label"| n2`
- Thick arrow: `n1 ==> n2`, `n1 ==>|"Label"| n2`
- Line: `n1 --- n2`, `n1 ---|"Label"| n2`

<!-- check-part: opens -->
```mermaid
flowchart LR
    n1(["Start"])
    n2{"Signed in?"}
    n3["Show the dashboard"]
    n4["Ask to sign in"]
    n1 --> n2
    n2 -->|"yes"| n3
    n2 -.->|"no"| n4
```

### Sequence diagram

First line: `sequenceDiagram`. Participants are nodes; messages are links. Names and messages are not in quotes.

| Participant | Line | Message | Line |
| --- | --- | --- | --- |
| Box | `participant n1 as Name` | Arrow | `n1 ->> n2: Text` |
| Stick figure | `actor n1 as Name` | Dotted arrow | `n1 -->> n2: Text` |
| | | Line | `n1 -> n2: Text` |
| | | Dotted line | `n1 --> n2: Text` |
| | | Cross | `n1 -x n2: Text` |
| | | Open arrow (async) | `n1 -) n2: Text` |

A message with no text keeps the colon: `n2 -->> n1:`.

<!-- check-part: opens -->
```mermaid
sequenceDiagram
    actor n1 as User
    participant n2 as App
    participant n3 as Server
    n1 ->> n2: Tap Save
    n2 ->> n3: Send the note
    n3 -->> n2: Saved
    n2 -->> n1:
```

### State diagram

First two lines: `stateDiagram-v2`, then `    direction TB` (or `LR`, `BT`, `RL`).

| State | Line | Transition | Line |
| --- | --- | --- | --- |
| State | `state "Name" as n1` | Transition | `n1 --> n2` or `n1 --> n2 : Text` |
| Choice | `state n1 <<choice>>` (no name) | Start and end | `[*] --> n1`, `n1 --> [*]` |

`[*]` is not a node id. The GUI writes it, so use it.

<!-- check-part: opens -->
```mermaid
stateDiagram-v2
    direction LR
    state "Draft" as n1
    state "In review" as n2
    state n3 <<choice>>
    state "Published" as n4
    [*] --> n1
    n1 --> n2 : submit
    n2 --> n3
    n3 --> n4 : approved
    n3 --> n1 : changes requested
    n4 --> [*]
```

### Mind map

First line: `mindmap`. One root topic on the next line (4 spaces). Each level down adds 2 spaces. Write the tree depth first: a topic, then all of its children, then its next sibling. There are no links.

| Topic | Line |
| --- | --- |
| Default | `n1(-"Label"-)` |
| Square | `n1["Label"]` |
| Rounded | `n1("Label")` |
| Circle | `n1(("Label"))` |
| Bang | `n1))"Label"((` |
| Cloud | `n1)"Label"(` |
| Hexagon | `n1{{"Label"}}` |

<!-- check-part: opens -->
```mermaid
mindmap
    n1(-"Launch plan"-)
      n2["Product"]
        n3("Beta")
        n4("Pricing")
      n5{{"Marketing"}}
        n6))"Launch post"((
```

## 6. What the GUI cannot open

Obsidian still draws these, and they are listed and embedded like any part, but **Edit Mermaid block in GUI** says the block can't be opened (Preview only). Avoid them unless the user asks:

- Hand-written short forms, ids that are not `n1`, `n2`, …, nodes after links.
- Line breaks in labels (`<br>`).
- Syntax not listed above: `Note`, `loop`, `alt`, `subgraph`, `style`, `classDef`, comments (`%%`), frontmatter inside the block, other diagram types.

<!-- check-part: refused -->
```mermaid
graph TD; A-->B
```

<!-- check-part: refused -->
```mermaid
flowchart LR
    A["Start"]
    n2["Done"]
    A --> n2
```

<!-- check-part: refused -->
```mermaid
flowchart LR
    n01["Start"]
```

<!-- check-part: refused -->
```mermaid
flowchart LR
    n1["Start"]
    n1 --> n2
    n2["Done"]
```

<!-- check-part: refused -->
```mermaid
flowchart LR
    n1["Two<br>lines"]
```

<!-- check-part: refused -->
```mermaid
sequenceDiagram
    participant n1 as App
    Note right of n1: Caches the token
```

<!-- check-part: refused -->
```mermaid
flowchart TB
    subgraph n1["Group"]
    n2["Inside"]
    end
```

## 7. Diagram JSON (when you want to be sure)

Instead of Mermaid you can give `check-part` a Diagram JSON on stdin. It checks every field and returns the Mermaid to write in `mermaid`. Write that Mermaid into the note, never the JSON.

- `type`: `flowchart`, `sequence`, `state`, or `mindmap`.
- `direction`: `TB`, `LR`, `BT`, or `RL` for `flowchart` and `state`. Leave it out (or `""`) for `sequence` and `mindmap`.
- `nodes`: `{ "id": "n1", "label": "…", "shape": "…" }`. In a mind map, add `"parent": "<id>"` to every topic except the root.
- `links` (not for a mind map): `{ "from": "n1", "to": "n2", "style": "…", "label": "…" }`. `label` may be left out. In a state diagram, `from` and `to` can be `"[*]"`.
- Labels are plain text. Do not escape them.

| `type` | `shape` | `style` |
| --- | --- | --- |
| `flowchart` | `rectangle`, `rounded`, `diamond`, `circle`, `stadium` | `arrow`, `dotted`, `thick`, `line` |
| `sequence` | `participant`, `actor` | `solid`, `dotted`, `solidLine`, `dottedLine`, `cross`, `async` |
| `state` | `state`, `choice` (a choice has an empty label) | `transition` |
| `mindmap` | `default`, `square`, `rounded`, `circle`, `bang`, `cloud`, `hexagon` | (none) |

<!-- check-part: opens -->
```json
{
  "type": "flowchart",
  "direction": "TB",
  "nodes": [
    { "id": "n1", "label": "Order received", "shape": "stadium" },
    { "id": "n2", "label": "In stock?", "shape": "diamond" },
    { "id": "n3", "label": "Ship \"today\"", "shape": "rectangle" }
  ],
  "links": [
    { "from": "n1", "to": "n2", "style": "arrow" },
    { "from": "n2", "to": "n3", "style": "arrow", "label": "yes" }
  ]
}
```

## 8. Check, write, check again

Check the diagram and the planned path before you write anything:

```bash
node scripts/check-part.mjs --stdin --target "<vault>/<partsFolder>/<Name>.md" --vault "<vault>" < diagram.mmd
```

Pass the planned path as a full path. `--stdin` takes Mermaid text, or Diagram JSON when the input starts with `{`. When the exit code is 0, write the note: the ```mermaid block holding `mermaid` from the JSON. Then check the note you wrote:

```bash
node scripts/check-part.mjs "<vault>/<partsFolder>/<Name>.md" --vault "<vault>"
```

`check-part` prints one JSON report:

```json
{ "ok": false, "exit": 1, "type": "…", "mermaid": "…", "partsFolder": "Mermaid", "suggestedName": "…",
  "problems": [{ "kind": "diagram", "line": 3, "message": "Line 3 …", "expected": ["Rectangle: n1[\"Label\"]"] }] }
```

What to do for each exit code (with several problems, the code is the first of input, version, diagram, note):

| Exit | `kind` | Do this |
| --- | --- | --- |
| 0 | | It opens. Write it, or you are done. |
| 1 | `diagram` | Fix the diagram at `line` (or the JSON `field`). `expected` shows lines the GUI writes. Check again. |
| 2 | `input` | Fix how you called `check-part` (arguments, file path, JSON syntax, empty stdin). Not the diagram. |
| 3 | `note` | Fix the note's shape, name, or folder. Not the diagram. |
| 4 | `version` | Do not change the diagram. Show the message to the user: the plugin is missing, its version differs from your clone, or its files cannot be read. |
| 70 | `internal` | `check-part` broke. Do not change the diagram. Tell the user. Same if no JSON comes out. |

## 9. Name

The note's name is its file name. Do not use characters that break file names or links (such as `/ \ : * ? " < > | # ^ [ ]`), and do not end the name in `.excalidraw`. If the name breaks the rule, `check-part` returns `suggestedName`: use it. Never overwrite a part: `check-part` treats names as the same without regard to case, and suggests a free name.

## 10. Open it in Obsidian

Write the file yourself into the parts folder. If Obsidian is running and the Obsidian CLI is on, open the note:

```bash
obsidian vault="<vault name>" open path="<partsFolder>/<Name>.md"
```

`vault=` must come first. The CLI needs the Obsidian 1.12.7 installer or later, with **Settings → General → Command line interface** on. Its arguments can change between versions; check with `obsidian help`. The CLI exits 0 even when a command fails, so read its output. If Obsidian is not running, ask the user to open the note.

Do not create the note with `obsidian create name=… content=… open`:

- `name=` alone puts the note in the default folder for new notes, not in the parts folder.
- `content=` always turns `\n` and `\t` into a newline and a tab, with no way to escape them, so labels with a backslash break.
- A dot in `name=` is read as the start of a file extension.

## 11. Tell the user

Say where the part is, and that **Insert Mermaid block from library** embeds it in a note. Say that **Edit Mermaid block in GUI** (with the cursor in the part's block) opens it in the GUI to change it.
