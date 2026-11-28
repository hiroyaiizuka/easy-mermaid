# 設計

## 層

```text
src/
├─ main.ts                    登録とライフサイクルだけ
├─ settings.ts                設定（宣言型）
├─ preview.ts                 描画の口。Mermaid テキストを要素に描く（MVP は MarkdownRenderer）
├─ ui/
│  └─ insert-diagram-modal.ts 図を組み立てて挿入するモーダル。定義を読んで部品を並べる
└─ core/                      Obsidian に依存しない処理（単体テストの主な対象）
   ├─ diagram.ts              定義の型（DiagramDefinition）と中間の形（Diagram）
   ├─ diagrams/               図の種類の定義（今は flowchart.ts だけ）と、その一覧
   ├─ generate.ts             中間の形 → Mermaid テキスト（生成はここだけ）
   └─ insertion.ts            カーソル位置に入れる場所と文字列（行を分ける・コードブロックや frontmatter の外に出す・引用の中に残す）
```

## 設計判断の記録

<!-- 日付・決めたこと・理由・崩れる条件。本人の決定は「（YYYY-MM-DD の本人決定）」と書く。 -->

- 2026-11-28 図の種類・部品・記法は定義データとして持ち、GUI のコードに記法を埋め込まない。GUI → Mermaid テキストの生成は `src/core/` の 1 か所に寄せる。プレビューの描画は「Mermaid テキスト → SVG か要素」の 1 つの口の向こうに置き、MVP は Obsidian 標準をつなぐ。理由：後で Pele の表現（図の種類）に広げるとき、定義を足すだけで済むようにする。詳しくは `docs/product-plan.md` の「Pele に広げる余地を残す設計」。口の向こうにつなぐ物は、下の同じ日の記録。崩れる条件：図の種類ごとに GUI の形が大きく違い、共通の定義で表せなくなったとき。
- 2026-11-28（推奨。`minAppVersion` についてのオーナーの答え待ち）描画の口の向こうは Obsidian 標準（`MarkdownRenderer` か `loadMermaid`）だけにし、Pele をプラグインに同梱しない。理由：Obsidian 1.15 から標準の描画が Pele になった（公開された 1.13.4〜1.14.5 は Mermaid 11.13.0）。標準を使えば、プレビューとノートが同じエンジンで描かれる（`docs/product-plan.md` の「Obsidian 側の事実」）。崩れる条件：1.15 より前の版にも Pele の表現を届けると決めたとき（`minAppVersion` の問い）、または Obsidian が標準のエンジンをまた変えたとき。
- 2026-11-28 部品として切り出した Mermaid は、普通の Markdown ノート（```mermaid ブロック入り）として保存する。独自形式のファイルや隠しデータベースは作らない。理由：Markdown のノートが唯一の正本で、プラグインを外しても読めるようにするため。オーナーの「メモとして切り分けられる」から開発マスターが読んだ推奨で、AGENTS.md の約束にした。置き場・名前・見分け方などの未決と、決まるまで実装しないことは `docs/product-plan.md` の「受入条件」と「未確認」に置く。別の形を望まれたら、この記録と AGENTS.md の約束を一緒に直す。
- 2026-11-28 コマンドは `Insert Mermaid diagram`（ID `insert-diagram`）の 1 つにし、図の種類はモーダルの中で選ぶ。理由：図の種類を足すたびにコマンドを増やさず、定義を足すだけで選べるようにする。今は定義が 1 つなので、選ぶ欄は出るが押せない。崩れる条件：図の種類ごとに別のコマンドを出したい、と決めたとき（リリース後はコマンド ID を変えられないので、変えるならリリース前）。
- 2026-11-28 テンプレートのサンプル（`greet`・`count-selected-words` のコマンド、`greeting` の設定、`src/core/word-count.ts`）を消した。理由：プラグインの機能と関係が無く、残すとコマンドパレットに出てしまう。
