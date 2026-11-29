# Changelog

利用者に見える変更を版ごとに書く。形は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/)、版の付け方は [Semantic Versioning](https://semver.org/lang/ja/)。各見出しに英語の 1 行要約を添える。

## [0.2.0] - 未リリース

> Send Mermaid parts to Canvas and Excalidraw, and choose what to do with a part after picking it from the library.

<!-- 日付はタグを打つ日に直し、下の [0.2.0] のリンクの HEAD を 0.2.0 に直す（docs/harness.md の「リリース手順」）。 -->

### 追加（Added）

> New commands: Send Mermaid block to canvas / to Excalidraw.

- **Send Mermaid block to canvas**（PR #21）：カーソルのある ```mermaid ブロックを Canvas に置く。
  - 既定は部品ノートを指す File node。部品を直すと Canvas の図も変わる。部品でないブロックは、先に部品ノートに切り出す。
  - Text node を選ぶと Mermaid の写しを置く（部品を直しても変わらない）。
  - 送り先は、開いている Canvas・Vault の `.canvas`・ノートの隣の新しい Canvas から選ぶ。既存のノードの右隣に置き、既存のノード・辺は変えない。
  - Canvas が開いていればその画面に現れる（Obsidian の版によって開いている Canvas に足せないときは「Close it and try again.」と知らせる）。開いていなければ `.canvas` の JSON に書き足す（読めない JSON には何も書かない）。
- **Send Mermaid block to Excalidraw**（PR #22）：カーソルのある ```mermaid ブロックを Excalidraw の図面に置く。
  - [Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin) と [Excalidraw Extras](https://github.com/zsviczian/obsidian-excalidraw-extras) を入れて有効にしておく必要がある。無ければ、切り出しより先に知らせて止まる（このプラグインから入れたり取りに行ったりはしない）。
  - 部品でないブロックは、Canvas と同じく先に部品ノートに切り出す（元の場所は埋め込みに替わる）。
  - Shapes は Excalidraw の図形にして置く。手で直せるが写し。マインドマップなど一部の種類は画像 1 枚になる。
  - Embed は部品ノートの埋め込み。部品を直すと図面の中の図も変わる。
  - 形の既定は Shapes（仮。オーナーの答えで変わることがある）。
  - 送り先は、開いている図面・Vault の図面・ノートの隣の新しい図面（`<ノート名>.excalidraw.md`）から選び、既存の要素の右隣に置く。

### 変更（Changed）

> Picking a part in the library now offers Insert here, Send to canvas and Send to Excalidraw.

- **Insert Mermaid block from library**：部品を選んだ後に、続けて何をするかを選ぶ。「Insert here」（カーソル位置に埋め込み）・「Send to canvas」・「Send to Excalidraw」。

## [0.1.0] - 2026-11-29

> First release: build four kinds of Mermaid diagrams in a GUI, reopen them, and reuse them as part notes.

### 追加（Added）

> GUI modal for four diagram kinds, reopening GUI-made blocks, and part notes with a library.

- **Insert Mermaid diagram**：モーダルで図を組み、カーソル位置に ```mermaid ブロックを入れる。フローチャート・シーケンス図・状態遷移図・マインドマップの 4 種。
- 図を組む間、図が入力欄の隣に見えていて、変えるたびに描き直される（幅 900px 未満のウィンドウでは図が上）。
- 開いた直後から種類ごとの小さな見本が入っていて、それを直して作れる。線の行は 2 段で、始点と終点の両方が読める。
- **Edit Mermaid block in GUI**：このプラグインが作ったブロックを、同じモーダルで開き直して直す。
- **Extract Mermaid block to note**：ブロックを部品ノート（既定は `Mermaid/<名前>.md`、普通の Markdown ノート）に切り出し、元の場所を埋め込みに置き換える。
- **Insert Mermaid block from library**：部品ノートの一覧から選んで、カーソル位置に埋め込む。部品を直すと、埋め込んだ全部の場所の図が変わる。
- 描画は Obsidian 標準の Mermaid（1.15 以降は Pele）に任せる。Obsidian 1.15.0 以上が要る。プラグインのコードは通信しない。

### 開発者向け（Development）

> Real-Obsidian E2E runs with its own HOME and refuses macOS/Windows by default.

- 実機 E2E は専用の HOME と user-data-dir を持つ Obsidian だけで動く。持ち主の Obsidian（CLI のソケット・画面・設定）に触れない。macOS と Windows では既定で動かず、CI（Linux）で確かめる。

[0.2.0]: https://github.com/hiroyaiizuka/easy-mermaid/compare/0.1.0...HEAD
[0.1.0]: https://github.com/hiroyaiizuka/easy-mermaid/releases/tag/0.1.0
