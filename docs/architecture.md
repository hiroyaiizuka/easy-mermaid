# 設計

## 層

```text
src/
├─ main.ts                    登録とライフサイクルだけ
├─ settings.ts                設定（宣言型）
├─ preview.ts                 描画の口。Mermaid テキストを要素に描く（MVP は MarkdownRenderer）
├─ editor-structure.ts        エディタ（CodeMirror 6）の構文木から行ごとの印を取り出す。引用の中身の解析し直しと、モーダルを開いている間のカーソル位置の追跡
├─ parts.ts                   部品ノートへの切り出しと、一覧からの埋め込みの挿入（Vault とエディタを触るのはここ）
├─ ui/
│  ├─ insert-diagram-modal.ts 図を組み立てて挿入するモーダル。定義を読んで部品を並べる
│  ├─ part-name-modal.ts      切り出す部品ノートの名前を聞くモーダル
│  └─ part-library-modal.ts   部品ノートを選ぶ一覧（FuzzySuggestModal）
└─ core/                      Obsidian に依存しない処理（単体テストの主な対象）
   ├─ diagram.ts              定義の型（DiagramDefinition）と中間の形（Diagram）
   ├─ diagrams/               図の種類の定義（flowchart.ts・sequence.ts・state.ts）と、その一覧
   ├─ generate.ts             中間の形 → Mermaid テキスト（定義の行の書式を呼んで並べる）
   ├─ label.ts                ラベルを Mermaid の文字参照で逃がす（引用符で囲む形と囲まない形）
   ├─ note-structure.ts       行ごとの印 → 構造の事実（入れてはいけない範囲と、行ごとの引用・リスト項目の入れ物）
   ├─ insertion.ts            構造の事実とカーソル → 入れる場所と文字列（範囲の外に出す・行を分ける・引用とリスト項目の中に残す）
   ├─ embed.ts                埋め込みを入れる場所と文字列（insertion.ts に、隣の行と空行で離す処理を足す）
   ├─ mermaid-block.ts        カーソルのある最上位の ```mermaid ブロックの範囲か、切り出せない理由。部品ノートの本文
   └─ part-name.ts            部品ノートの名前（使えない文字の置き換え・予約名・NFC・バイト数・同じ名前・既定の名前）
```

## 設計判断の記録

<!-- 日付・決めたこと・理由・崩れる条件。本人の決定は「（YYYY-MM-DD の本人決定）」と書く。 -->

- 2026-11-28 図の種類・部品・記法は定義データとして持ち、GUI のコードに記法を埋め込まない。GUI → Mermaid テキストの生成は `src/core/` の 1 か所に寄せる。プレビューの描画は「Mermaid テキスト → SVG か要素」の 1 つの口の向こうに置き、MVP は Obsidian 標準をつなぐ。理由：後で Pele の表現（図の種類）に広げるとき、定義を足すだけで済むようにする。詳しくは `docs/product-plan.md` の「Pele に広げる余地を残す設計」。口の向こうにつなぐ物は、下の同じ日の記録。崩れる条件：図の種類ごとに GUI の形が大きく違い、共通の定義で表せなくなったとき。
- （2026-11-28 の開発マスター決定）描画の口の向こうは Obsidian 標準（`MarkdownRenderer` か `loadMermaid`）だけにし、Pele をプラグインに同梱しない。理由：Obsidian 1.15 から標準の描画が Pele になった（公開された 1.13.4〜1.14.5 は Mermaid 11.13.0）。標準を使えば、プレビューとノートが同じエンジンで描かれる（`docs/product-plan.md` の「Obsidian 側の事実」）。崩れる条件：1.15 より前の版にも Pele の表現を届けると決めたとき（`minAppVersion` を 1.15.0 より下げるとき）、または Obsidian が標準のエンジンをまた変えたとき。
- 2026-11-28 部品として切り出した Mermaid は、普通の Markdown ノート（```mermaid ブロック入り）として保存する。独自形式のファイルや隠しデータベースは作らない。理由：Markdown のノートが唯一の正本で、プラグインを外しても読めるようにするため。オーナーの「メモとして切り分けられる」から開発マスターが読んだ推奨で、AGENTS.md の約束にした。置き場・名前・見分け方は、下の同じ日の本人決定で決まった。別の形を望まれたら、この記録と AGENTS.md の約束を一緒に直す。
- 2026-11-28 コマンドは `Insert Mermaid diagram`（ID `insert-diagram`）の 1 つにし、図の種類はモーダルの中で選ぶ。理由：図の種類を足すたびにコマンドを増やさず、定義を足すだけで選べるようにする。今は定義が 1 つなので、選ぶ欄は出るが押せない。崩れる条件：図の種類ごとに別のコマンドを出したい、と決めたとき（リリース後はコマンド ID を変えられないので、変えるならリリース前）。
- 2026-11-28 テンプレートのサンプル（`greet`・`count-selected-words` のコマンド、`greeting` の設定、`src/core/word-count.ts`）を消した。理由：プラグインの機能と関係が無く、残すとコマンドパレットに出てしまう。
- 2026-11-28（本人決定）部品ノートの置き場は設定のフォルダ（既定 `Mermaid/`、設定キー `partsFolder`）。名前は切り出すときに入力する。そのフォルダ（とその下のフォルダ）のノートを部品とみなす。理由：フォルダを見れば部品が一覧でき、プラグインを外しても分かる。崩れる条件：部品をフォルダの外にも置きたい（frontmatter などの印で見分ける）と決めたとき。
- 2026-11-28 切り出すブロックは、エディタの今のテキストを `src/core/mermaid-block.ts` で走査して決め、`metadataCache` の sections は使わない。部品ノートを保存した後、置き換える直前にもう一度同じ走査で同じ行・同じ本文かを確かめ、合わなければ置き換えずに部品ノートを消す。理由：`metadataCache` は編集より遅れることがあり、確かめ直しは必ず今のテキストで行う必要がある。走査が 1 つなら、最初の判定と確かめ直しが食い違わない。崩れる条件：行から Markdown の構造を推す走査の限界（挿入位置の決定が構文木に移る前の `insertion.ts` と同じ。数式・コメント・HTML ブロックの中など）が問題になったとき。
- 2026-11-29 `Insert Mermaid diagram` のモーダルは 2 列にする。左に入力（図の種類・向き・ノード・リンク）、右に図。右の図は動かず（左の列だけがスクロールする）、Insert / Cancel は左の列の下に置いてスクロールしない。図は枠に合わせて縮める（Pele の SVG は幅を `max-width:100%` で縮めるが、高さの上限は無いので、枠を `container-type: size` にして `max-height: 100cqh` を足す）。幅 900px 未満では 1 列にし、図をタイトルの直下に置く。モーダルの大きさは Obsidian の `.modal` が読む `--dialog-width` などの変数を `.easy-mermaid-modal` の中でだけ変える。理由：オーナーの要望「Mermaid を見ながら調整していく。Mermaid そのものが見えなきゃ意味がない、選べないから」。1 列（幅 560px）では、3 ノード 3 リンクでプレビューの下半分と Insert が画面外に出ていた（2026-11-28 の実機の観察）。崩れる条件：Obsidian がモーダルの寸法を変数で決めなくなったとき（`insert-diagram.spec.ts` の「スクロールなしで見える」が落ちる）、Pele の SVG が幅と高さを固定のインラインの style で持つようになったとき。
- 2026-11-28 挿入位置は、行から Markdown の構造を推す自作の走査をやめ、Obsidian のエディタの構文木（CodeMirror 6、`@codemirror/language` の `ensureSyntaxTree`）から決める。理由：自作の走査は、PR #4 のコードレビューで同じ前提のまま 5 回続けて取りこぼした（開発マスター決定）。構文木は編集と同時に更新されるので、`metadataCache` の sections のように遅れない。見るのは、構文木のノード名を `_` で分けた CSS の class（`HyperMD-codeblock-begin`・`formatting-math-begin`・`comment-start`・`hmd-html-begin`・`hmd-indented-code`・`HyperMD-table-row`・`hmd-frontmatter`・`HyperMD-list-line-N`・`formatting-list`・`formatting-quote` など）で、名前の全体の一致は見ない。エディタは引用の中身を解析しない（`> ```` をインラインコードとして読み、リストの印も付けない）ので、引用の印を 1 段外した中身を、同じ言語だけを入れた別の `EditorState` で解析し直す。印の読み方は Obsidian 1.15.1 で記録した物（`tests/obsidian-tokens.ts`）で単体テストし、`e2e/specs/markdown-tokens.spec.ts` が固定した版でも同じかを確かめる。閉じていない範囲（コード・数式・コメント・HTML の要素・frontmatter）は、エディタがノートの終わりまでそれとして描く（閉じない HTML の要素の後ろは、コードブロックにも印を付けない）ので、その前に出す。モーダルを開いている間の編集は、`EditorView.updateListener` を Compartment で足して `ChangeSet.mapPos` で開いたときの位置を写し、閉じるときに外す。崩れる条件：Obsidian がエディタの Markdown のパーサーを替えるか、class の名前を変えたとき（`markdown-tokens.spec.ts` が落ちる）。エディタの state ごと差し替えられたときは写せないので、入れずに知らせる。1 回の挿入で解析を待つのは合計 1 秒までで、届かなければ入れずに知らせる（途中までの構文木では、その先の範囲が分からない）。
- 2026-11-29 図の種類の定義が、行の書式（1 行目の `header(direction)`、ノードの形ごとの `line(id, label)`、辺の種類ごとの `line(from, to, label)`）を関数で持つようにした。`generate.ts` は定義の書式を呼んで並べ、2 行目から字下げするだけにし、図の種類ごとの分岐を持たない。向きは省ける（`directions?`。無ければモーダルが「Direction」の行を隠し、`pickDirection` は空文字を返す）。辺の始点・終点にノード以外の物を足せる（`linkEnds`。状態遷移図の `[*]`）。画面の呼び名（`terms`：participant／message など）も定義が持つ。理由：2 種類目（シーケンス図・状態遷移図）で行の書式が違った（`participant n1 as 名前`、`n1 ->> n2: 本文`、`state "名前" as n1`、`n1 --> n2 : ラベル`）。前の形（`keyword`＋`shapes { open, close }`＋`links { arrow }`）はフローチャートの `id["label"]` と `a -->|"label"| b` を前提にしていた。シーケンス図の参加者名・メッセージと状態遷移図の遷移のラベルは引用符で囲まない（Pele 1.13.0 は `as "名前"` の引用符を文字のまま描く）ので、`label.ts` に文字参照だけで逃がす `escapeText` を分けた。崩れる条件：ノードや辺が 1 行で書けない図（入れ子の複合状態、`loop` の囲みなど）を足すとき。そのときは定義が中間の形全体から行を作る形に広げる。
- 2026-11-29 木の形の図（マインドマップ）を、定義の `structure: 'graph' | 'tree'` と、ノードの `parent?` で表した。`DiagramDefinition` は `GraphDefinition`（`links`・`linkEnds`・辺の呼び名を持つ）と `TreeDefinition`（辺を持たない）の和にし、木で辺の書式を選べないことを型で表した。中間の形 `Diagram` は同じ物のまま（木では `links` が空、親子は `parent`、同じ親の子は `nodes` の並びの順）。生成は `generate.ts` の 1 か所のまま、木のときは `treeOrder`（`diagram.ts`）で根から深さ優先にたどり、深さ 1 つにつき 2 スペース足して `shape.line()` を並べる。根が 1 つでない・親が無い・循環・辺がある、は投げる。モーダルは同じ `treeOrder` で行を並べて字下げし、部品は「Parent」のドロップダウン 1 つを足しただけ（辺の欄は隠す）。マインドマップのラベルは、どの形でも id 付きの形の記法の中で引用符で囲み（`n1["…"]`・`n1(("…"))`。既定の形は `n1(-"…"-)`）、`quoteLabel` で逃がす（Pele と上流の Mermaid の mindmap の字句解析は、引用符の中なら括弧を形の記法として読まない。文字参照は Pele が図の種類によらず戻す）。崩れる条件に当たったか：当たっていない。種類ごとの違いは「辺を持つか、親子で持つか」の 1 点に収まり、定義の和と 1 つの部品で表せた。次に当たるのは、入れ子の囲み（状態遷移図の複合状態、シーケンス図の `loop`）のように、木と辺を 1 つの図で両方持つ種類を足すとき。
