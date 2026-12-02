# 何を作るか

## ゴール（1 行）

Mermaid 記法を書かずに GUI で図を作れて、作った図をレゴブロックのように貯めて使い回せるようにする。

## 背景と狙い

### オーナーの言葉（原文）

> このプラグインは、まずMermaidを簡単に書くことができる。いわゆるMermaid記法を書かなくても、GUI上で直感的に選べるんだよね。
> 最近「ペレ」っていうMermaidを高速化するツールができたんだけど、ここにあるサンプル通り、相当いろんな表現ができる。でも、それを人間が手書きするのは難しい。
> だから、そういった高速化したMermaid記法の恩恵を最大限受けるために、Mermaidを簡単に書けるようにする、というプラグインです。 https://pele.run/examples
> 似たプラグイン: https://github.com/noriyuki-lim/obsidian-mermaid-gui
> 自分としては、似たプラグインはあるんだけど、作ったMermaidをもっといろんなことに使いたくて。
> 例えば、Obsidian CanvasやObsidianのExcalidrawに移植したり、Mermaidの一部を切り取って別のところで使い回すみたいな感じね。
> レゴブロックのように再利用できて、Mermaidを貯めれば貯めるほど資産になるような状態だと嬉しいなと思ってるんだよね。
> メモの中にMermaidを作ったときに、それをメモとして切り分けられたり、いろんな場所に入れられたりするといいのかな。それができると嬉しいよね。
> ゆくゆくはAIを使って Mermaid を作るみたいな感じでもいいかもしれない。会話でAIを使って、AIファーストでやるとね。

### Pele とは（2026-11-28 の調査）

分かったこと：

- Mermaid の記法を読んで SVG を描く、Mermaid 互換の別エンジン。記法を広げる物ではない。「Mermaid 12.1.0 の組み込みの図の種類をすべてサポート」し、配置と見た目は独自（Mermaid のテーマは効かない）。出典：[README](https://github.com/obsidianmd/pele)、[compatibility](https://pele.run/compatibility)
- 作り手は Obsidian の GitHub 組織（`obsidianmd/pele`）。サイトに「Obsidian のために、図を速く描きテーマに合わせるために作った」とある。出典：[pele.run](https://pele.run)
- JS ライブラリ。`npm install pele`（package.json の版は 1.13.0）。`render(source)` が `{ svg }` を返す同期の API と、要素に描く `mount(element, text)` がある。CDN の global ビルドもある。出典：[API](https://pele.run/api)、[README](https://github.com/obsidianmd/pele)
- ライセンスは MIT（README と package.json。GitHub の判定は NOASSERTION）。実行時の依存なし。
- 描画に通信は要らない（サーバーへの問い合わせの記述はなく、同期で描く）。数式とアイコンはアプリ側が関数で渡す。出典：[API](https://pele.run/api)
- 自己申告の速さ：Mermaid.js より最大 500 倍速い、gzip で 230 kB（Mermaid は 1.6 MB）。出典：[pele.run](https://pele.run)
- Mermaid との違い：任意の HTML ラベルと、ZenUML などの外部プラグインには対応しない。出典：[compatibility](https://pele.run/compatibility)

[examples](https://pele.run/examples) にある図の種類（GUI で「選べる」候補の元。種類の名前は上流 Mermaid の diagrams フォルダと突き合わせて確認済み。表の最後の行の 12 種類は、ページの後半を要約から読んだので、例の表現は書いていない。ほかの行の表現はページ本文から）：

| 図の種類 | 例に出てくる表現 |
| --- | --- |
| フローチャート | サブグラフごとの向き、`config` の theme / look / layout |
| シーケンス図 | `autonumber`、`activate`、`Note over`、`link` |
| クラス図 | `note`、`namespace`（入れ子） |
| 状態遷移図 | 複合状態 |
| ER 図 | PK / FK、属性のコメント |
| ガント | セクション、`axisFormat` |
| Git グラフ | `cherry-pick`、タグ、`HIGHLIGHT` / `REVERSE` |
| カンバン | チケットのメタデータ、`ticketBaseUrl` |
| マインドマップ | アイコン、Markdown 文字列 |
| タイムライン | セクション、改行 |
| ユーザージャーニー | タスクの点数 |
| 円グラフ / 象限チャート / XY チャート / サンキー | 棒＋折れ線、データラベル、`showValues` |
| ブロック図 / C4 / パケット / 要件図 / イベントモデリング | 列の配置、境界、ビット幅、リスク |
| アーキテクチャ / Agentflow / Cynefin / 石川（特性要因）/ レーダー / レールロード / スイムレーン / ツリー表示 / ツリーマップ / ユースケース / ベン図 / ワードリーマップ | 表現の細部は未確認 |

Obsidian 本体との関係（2026-11-28 に Obsidian の配布物と実機で確認。詳しくは下の「Obsidian 側の事実」）：

- **Obsidian 1.15.0 から、標準の ```mermaid の描画は Pele。** 本体に `lib/pele.min.js` が入り、上流の Mermaid は入っていない。1.15.1 に入っているのは Pele 1.13.0（npm の最新と同じ版）。
- デスクトップ版として公開された 1.13.4〜1.14.5 は、上流の Mermaid 11.13.0。[obsidian-releases](https://github.com/obsidianmd/obsidian-releases/releases) にある 1.13〜1.14 のデスクトップ版は 1.13.4・1.13.6・1.13.7・1.14.4・1.14.5 の 5 つで、全部を確かめた（1.13.8 は Android だけ）。この文書で「1.13〜1.14」と書くのは、この 5 つのこと。1.14.5 には Pele 1.8.0 のファイルも入っているが、本体のコードからは読まれていない。
- 実機の 1.15.1 では、Mermaid 11.13.0 では描けない種類（ワードリーマップ・ユースケース・レールロード）も、ノートの中に描けた（下の「Pele に広げる余地を残す設計」）。

### 似たプラグイン obsidian-mermaid-gui との違い

[obsidian-mermaid-gui](https://github.com/noriyuki-lim/obsidian-mermaid-gui)（plugin ID `mermaid-gui-editor`、v0.2.3、MIT、デスクトップのみ）の README とソースの構成（`src/core/` に図の種類ごとのパーサー、`src/ui/` に React の編集画面）を読んだ。コマンドは `insert-new-mermaid` と `edit-current-mermaid` の 2 つ、ほかに SVG の書き出し。

| 項目 | obsidian-mermaid-gui | Easy Mermaid の狙い |
| --- | --- | --- |
| 新しい図を GUI で作る | ある（テンプレートから選び、カーソル位置に挿入） | ある（0.1.0 は 4 種） |
| 既存のブロックを GUI で直す | ある（全ブロックに Edit ボタン。モーダル） | ある（0.1.0。このプラグインが作ったブロックだけ） |
| 図の種類 | 約 18 種類。フローチャート・ガント・カンバン・象限・XY はキャンバスで直接操作、ほかはフォーム＋プレビュー | 0.1.0 は 4 種、順に増やす |
| 保存の形 | 普通の Mermaid テキスト。GUI だけの状態は保存しない | 同じ（ノートの中の Mermaid テキストが正本） |
| 部品として切り出す・貯める | ない | **ある（MVP の柱）** |
| 別の場所に埋め込む・使い回す | ない | **ある（MVP の柱）** |
| Canvas / Excalidraw へ移す | ない | ある（0.2.0） |
| 一部を切り取って再利用 | ない | 後回し |
| AI で作る | ない | 0.3.0（エージェントが部品ノートを書く。「範囲（決定）」） |
| 描画 | Obsidian 標準（1.15 以降は Pele、1.13〜1.14 は Mermaid 11.13.0） | 同じく Obsidian 標準に任せる |
| 通信 | なし（README に明記） | このプラグインのコードからはしない（Obsidian 標準の描画も、試した図の種類では通信しなかった） |

「書く」は obsidian-mermaid-gui がすでに幅広く持っている。違いを出せるのは「貯めて使い回す」で、MVP の切り出し・埋め込みは obsidian-mermaid-gui で作ったブロックにもそのまま効く。

### Obsidian 側の事実

- **1.15 系は一般公開版。** [obsidian-releases](https://github.com/obsidianmd/obsidian-releases/releases) で v1.15.0 は 2026-11-02、v1.15.1 は 2026-11-12 に prerelease ではない版として公開された。自動更新が読む [`desktop-releases.json`](https://github.com/obsidianmd/obsidian-releases/blob/master/desktop-releases.json) も、一般公開側（`beta` ではない方）の `latestVersion` が `1.15.1`（2026-11-28 に確認）。これを根拠に `minAppVersion` を `1.15.0` にした。ただし 1.15.0 の Pele は 1.8.0 で（下の表）、実機と CI で確かめたのは 1.15.1（Pele 1.13.0）だけ。1.15.0 で描けるかは確かめていない。
- Obsidian では、言語を `mermaid` にしたコードブロックが標準で図になる。出典：[Advanced formatting syntax](https://obsidian.md/help/Editing+and+formatting/Advanced+formatting+syntax)
- API に `loadMermaid(): Promise<any>` がある（Mermaid の global を返す）。出典：[loadMermaid](https://docs.obsidian.md/Reference/TypeScript+API/loadMermaid)。読み込み元はドキュメントに書かれていないが、本体のコードで分かった（下）。
- **描画エンジンは版で違う。** Obsidian の配布物（`obsidian-<版>.asar`。Mac は `/Applications/Obsidian.app/Contents/Resources/obsidian.asar`、ほかの版は [obsidian-releases](https://github.com/obsidianmd/obsidian-releases/releases)）を `npx @electron/asar` で展開し、`lib/` と `app.js` を読んだ（2026-11-28）：

  | Obsidian | 本体に入っている物 | `app.js` が読み込む物 | 描画 |
  | --- | --- | --- | --- |
  | 1.13.4 / 1.13.6 / 1.13.7 / 1.14.4 | `lib/mermaid.min.js`（バナー `Source: https://unpkg.com/mermaid@11.13.0/...`、`version:"11.13.0"`） | `/lib/mermaid.min.js` | Mermaid 11.13.0 |
  | 1.14.5 | `lib/mermaid.min.js`（11.13.0）と `lib/pele.min.js`（`Pele 1.8.0`） | `/lib/mermaid.min.js`（`app.js` に `pele` の文字列なし） | Mermaid 11.13.0 |
  | 1.15.0 | `lib/pele.min.js`（`Pele 1.8.0`）だけ | `/lib/pele.min.js` | Pele |
  | 1.15.1（2026-11-28 の最新） | `lib/pele.min.js`（`Pele 1.13.0 \| MIT License \| https://github.com/obsidianmd/pele`）だけ | `/lib/pele.min.js` | Pele |

  1.15 以降の `loadMermaid()` は `/lib/pele.min.js` を読み込み、`window.mermaid` に「Mermaid の形をした薄い包み」を入れて返す。包みの `render(id, text)` は中で `pele.render(text, { idPrefix, fontFamily, config, math })` を呼び、`{ svg, diagramType, bindFunctions }` を返す（`initialize`・`parse`・`mermaidAPI.render` も同じく Pele に渡す）。プラグインが `loadMermaid()` や `MarkdownRenderer` で描くと、1.15 以降は自動で Pele になる。
- **描画に通信は要らない。** どの版も、エンジンは本体の中（`app://obsidian.md/lib/...`）から `<script>` で読み込む。CDN の URL は `app.js` に無い。実機（下の「確かめた手段」）では、Obsidian のウィンドウからの外への通信（`http`・`https`）をすべて止めた状態でも、通常のノート・埋め込み・Canvas の図が描けた。描画の間、ウィンドウから外へのリクエストは 1 件も出なかった。試した種類はフローチャート・シーケンス図・レーダー・ベン図。外の画像やアイコンを指す記法（画像のノードなど）は試していない。メインプロセスの通信と WebSocket は見ていない（`e2e/specs/embed-render.spec.ts` は WebSocket も見る）。
- **1.13〜1.14 は Vault ごとに描画の許可を求める。** 許可するまでは、図の代わりに「この保管庫で Mermaid 図を表示しますか？」と「許可」のボタン、その下に記法がそのまま出る（`mermaid-guard-*` の要素）。許可は Vault ごとの localStorage（`app.saveLocalStorage("mermaid-vault-trust", true)`）に残る。この確認のコード（`labelGuardTitle`）は 1.13.4〜1.14.5 の `app.js` にあり、1.15.0 以降には無い。1.15 以降は確認が無く、すぐ描かれる。埋め込みでも Canvas でも同じ確認が出る。
- **部品ノートの埋め込みで、図が描かれる。** ```mermaid ブロックだけの部品ノート `Parts/Part.md` を、別のノートに `![[Part]]` と `![](Parts/Part.md)` で埋め込んだ。読み取りビューと Live Preview のどちらでも、埋め込み（`.internal-embed`）の中に図の SVG が描かれた（1.15.1 は Pele の SVG、1.13.7 は許可のあとに Mermaid の SVG）。
- **Canvas の file ノードに `.md` の部品ノートを置くと、図が描かれる。** text ノードに直接書いた ```mermaid も描かれる（1.15.1 と 1.13.7 で確認）。
- Canvas の `.canvas` は [JSON Canvas 1.0](https://jsoncanvas.org/spec/1.0/)。ノードは `id`・`type`・`x`・`y`・`width`・`height` が必須で、`type` は `text`（`text` に Markdown）・`file`（`file` に Vault の中のパス、任意で `subpath`）・`link`・`group`。Mermaid は text ノードに ```mermaid を入れるか、部品ノートを file ノードで置く形が取れる。使い回しの柱に合うのは file ノード（部品ノートを直すと Canvas の図も変わる）。text ノードはコピーなので、元と離れていく。file ノードに `.md` を置けることは仕様に明記がないが、実機で描かれることを確かめた（上）。
- Excalidraw プラグイン（[zsviczian/obsidian-excalidraw-plugin](https://github.com/zsviczian/obsidian-excalidraw-plugin)、MIT）の ExcalidrawAutomate に `addMermaid(diagram: string, groupElements?: boolean): Promise<string[] | string>` がある（[ExcalidrawAutomate.d.ts](https://github.com/zsviczian/obsidian-excalidraw-plugin/blob/master/docs/API/ExcalidrawAutomate.d.ts)）。README には「100% ローカルで、通信なしで動く」とある。
  - **Mermaid の変換には、補助プラグイン「Excalidraw Extras」（plugin ID `excalidraw-extras`、[zsviczian/obsidian-excalidraw-extras](https://github.com/zsviczian/obsidian-excalidraw-extras)）が要る。** 本体 2.29.4 の `addMermaid` は Extras の Mermaid 部品（版 3.6.0 ちょうど）を使い、Extras が無いと「Mermaid to Excalidraw requires the Excalidraw Extras companion plugin.」で失敗する。出典：本体の `src/shared/ExcalidrawAutomate.ts` の `addMermaid`、`src/core/main.ts` の `getMermaid`、`src/utils/ExcalidrawExtrasGateway.ts`。Extras の README に「The local Pele-based converter」とある。
  - 変換は [`@excalidraw/mermaid-to-excalidraw`](https://www.npmjs.com/package/@excalidraw/mermaid-to-excalidraw) 3.6.0（依存は `pele` 1.13.0）。その README の対応表：「フローチャート（`swimlane-beta` を含む）、シーケンス図、クラス図、ER 図、状態遷移図、ガント、象限チャート、タイムラインは Excalidraw の図形に変える。Pele が描けるほかの種類は画像として入れる」。`dist/pele/parsePele.js` の `switch` も同じ 8 種類（`flowchart`・`sequence`・`class`・`er`・`state`・`gantt`・`quadrantChart`・`timeline`）。
  - 実機（Obsidian 1.15.1、Excalidraw 2.29.4、Extras 0.2.1、外への通信を止めた状態）で `ExcalidrawAutomate.addMermaid` を呼んだ結果：フローチャートは矩形 2・菱形 1・矢印 2・文字 4、シーケンス図は矩形 4・線 2・矢印 1・文字 5 の図形になった。円グラフとマインドマップは、それぞれ `image/svg+xml` の画像 1 枚になった。
- 確かめた手段（2026-11-28）：Mac の Obsidian 1.15.1（`/Applications/Obsidian.app`）と、読み取り専用でマウントした 1.13.7 の dmg を、`--user-data-dir` と HOME を作業用の場所に分けた別のプロセスとして起動し、git 管理外の使い捨ての Vault だけを開いた。`e2e/obsidian/launch.ts` と同じく CDP で接続し、DOM の SVG（`aria-roledescription`、`class`）を読んだ。通信なしの確認では、外への通信を Playwright の `route` で止めた（この調査の使い捨てのスクリプト。`e2e/` には残していない）。埋め込みと Canvas は `e2e/specs/embed-render.spec.ts` に残した。手元で 1.15.1 と 1.13.7 の両方で通し、CI の実機 E2E（PR #3 の時点は 1.13.7、今は 1.15.1 に固定）でも回る。この spec は通信を止めずに、描画の間に外へのリクエストと WebSocket が出ないことだけを見る。手元の Mac での実行は、AGENTS.md のとおり実機 E2E の PASS には数えない（PASS は CI の結果）。

## 柱

1. **書く**：Mermaid 記法を手で書かずに、GUI で直感的に選んで図を作れる。Pele が描ける幅広い表現を、人が手書きせずに使えることが狙い。
2. **貯めて使い回す**：作った Mermaid をレゴブロックのような部品として扱う。ノートへの切り出し、別の場所への埋め込み、一部を切り取っての再利用、Canvas や Excalidraw への移植。貯めるほど資産になる。似たプラグインとの違いはここ。
3. **ゆくゆく**：会話で AI に Mermaid を作らせる（AI ファースト）。0.3.0 は「AI に図を作らせる」から始める（2026-12-02 のオーナーの答え。「範囲（決定）」）。

## 範囲（決定）

2026-11-28〜29 の開発マスター決定（図の種類の 4 種、開き直し編集の 0.1.0 入り）と、2026-11-28 の本人決定（部品ノートの置き場と名前）で、下の範囲に決まった。部品を普通の Markdown ノートで保存すること自体は、本人の確認を 0.1.0 のタグの前に取る（「オーナーに聞きたいこと」）。

- **MVP（0.1.0）**
  - 書く：GUI（モーダル）で図の種類と部品を選ぶと、カーソル位置に ```mermaid ブロックを挿入する。図の種類はフローチャート・シーケンス図・状態遷移図・マインドマップの 4 種（2026-11-28 の開発マスター決定）。4 種とも GUI から作れるようになった（マインドマップは 2026-11-29 の D2）。描画は Obsidian 標準に任せる（1.15 以降は標準が Pele なので、Pele を自分で同梱しない）。
  - 直す：このプラグインが GUI で作った ```mermaid ブロックを、GUI のモーダルで開き直して直せる（既存ブロックの GUI 編集。このプラグインが作ったブロックだけ。2026-11-29 の開発マスター決定）。
  - 貯めて使い回す：ノートの中の ```mermaid ブロックを、別ノート（部品ノート）に切り出し、元の場所は部品ノートへの埋め込みに置き換える。部品ノートの一覧から、カーソル位置に埋め込みを挿入できる。
- **0.2.0（2026-12-02 に出した）**：Canvas と Excalidraw への移植（PR #21・#22）。図の種類と記法を増やす物は 0.2.0 に入らず、「マイルストーン」の「0.3.0 の候補」に回した。2026-11-29 の開発マスター決定：Canvas → Excalidraw の順。Excalidraw は後回しから 0.2.0 に入れた（2026-11-29 の開発マスター決定）。
- **0.3.0**：AI に図を作らせる（AI ファースト）。後回しから移した（2026-12-02 のオーナーの答え「0.3.0 は AI に図を作らせるから始める」）。入れるのは (c) エージェントファーストと (b) クリップボードの往復と、ボタン 1 つで作らせる入口 (iii)「Ask Claude Code for a diagram」（2026-12-02 のオーナーの答え。形は手元の Claude Code（`claude -p`）を子プロセスで呼ぶ物で、設定の明示の opt-in の時だけ出る）。(a) API を直接呼ぶ物は入れない（2026-12-02 のオーナーの答え。(iii) も AI の API は呼ばない）。中身は下の「0.3.0：AI に図を作らせる」。下の「0.3.0 の候補」の表（図の種類と記法）を 0.3.0 に入れるかは、それぞれのチケットで決める。
- **後回し（時期未定）**：図の一部の切り取り。

MVP に「書く」と「貯めて使い回す」の両方を入れるのは、差別化が「貯めて使い回す」にあり、書くだけでは obsidian-mermaid-gui と同じになるから。

### 0.3.0：AI に図を作らせる（2026-12-02 のオーナーの答えと開発マスター決定）

AI の関わり方は 3 つの案で考えた。

| 案 | 形 | 0.3.0 に入るか |
| --- | --- | --- |
| (c) エージェントファースト | Claude Code などのエージェントが、GUI が読める形で部品ノートを書く。プラグインは部品一覧と GUI でそのまま扱う。プラグインは通信しない | 入る（芯。決定） |
| (b) クリップボードの往復 | コマンド「Copy AI prompt」（ID `copy-ai-prompt`）が依頼文を clipboard に置き、「Paste diagram from AI」（ID `paste-from-ai`）が AI の答えを受け口に通してモーダルで開く。プラグインは通信しない | 入る（2026-12-02 のオーナーの答え）。ID と表示名はオーナーが決めた（出したら変えられない） |
| (iii) 手元の Claude Code に頼む | コマンド「Ask Claude Code for a diagram」（ID `ask-claude-code`）が、利用者の手元の Claude Code（`claude -p`）を子プロセスで呼び、答えを (b) と同じ受け口に通してモーダルで開く。プラグイン自身は通信しない（依頼文を Anthropic に送るのは Claude Code で、利用者の Claude の契約を使う）。設定 `useClaudeCode`（既定 off）の明示の opt-in と、デスクトップアプリの時だけ出る | 入る（2026-12-02 のオーナーの答えと開発マスター決定）。ID・表示名・設定キーは決めた（出したら変えられない） |
| (a) API を直接呼ぶ | プラグインから AI の API を呼ぶ。鍵の設定と、通信の明示の opt-in が要る | 入れない（2026-12-02 のオーナーの答え）。0.4.0 以降に、鍵の置き場と通信の明示の opt-in の設計から始める |

**(c) で決まったこと**

- 部品ノートの置き場は今の設定「Parts folder」（設定キー `partsFolder`、既定 `Mermaid/`）。エージェントが書いた部品ノートは、GUI で作って切り出した部品ノートと同じ物として、部品一覧・埋め込み・Canvas と Excalidraw に送る・「Edit Mermaid block in GUI」でそのまま扱える。
- エージェントに渡す物は 2 つ。このリポジトリに同梱し、Release には付けない（利用者は GitHub のリポジトリから取る）。
  - スキル `skills/easy-mermaid/SKILL.md`：部品ノートの置き場と形、4 種の記法の説明書と見本、確かめ方、Obsidian CLI で開く手順。
  - 検証コマンド `scripts/check-part.mjs`：部品ノートが GUI で開けるかを返す。開けなければ、どの行が何の形に合わないかを返す。`src/core` の `parseMermaid`／`generateMermaid` を使う（受入条件では、その判定を持つ下の受け口の関数を通す）。
- MCP は作らない（スキルと CLI で足りる間は要らない）。
- AI に出させる形は両方受ける。説明書は Mermaid の形（GUI が書く形そのまま）を主にする。中間の Diagram JSON（`src/core/diagram.ts` の `Diagram`：`type`・`direction`・`nodes`・`links`）は、確実にしたい時の逃げ道。JSON は `generateMermaid` で Mermaid にしてから部品ノートに書く（部品ノートに JSON は置かない）。
- GUI が読めない記法が来た時：寛容なパーサ（自由な Mermaid → 中間の形）は 0.3.0 では作らない。次の 3 段で GUI で直せる形に寄せる。
  1. 出す側で防ぐ：説明書と見本で、GUI が書く形だけを書かせる。
  2. 来てしまったら Preview only：描画と部品化は許し、「GUI では開けない」の印を出す（今の手書きブロックと同じ扱い）。今の手書きブロックの印は、「Edit Mermaid block in GUI」を打ったときの Notice（`src/edit-block.ts` の `NOT_MADE_BY_GUI`）だけで、部品一覧などに常に見える印は無い。見える印を足すかは、実装の PR で開発マスターに確かめる。
  3. 直させる：検証コマンドがエラー文（何行目が何の形に合わないか）を返し、エージェントはそれで直す。
- 受け口（Mermaid テキスト → `parseMermaid`／JSON → `generateMermaid` → 読めたらいつもの Insert のモーダルで開く）は、(c) の検証と (b) で共通の 1 つの関数にしてよい（`src/core` に置く）。受入条件（0.3.0）は、この許しに沿って 1 つの関数にする形で書いた（`check-part` と「Edit Mermaid block in GUI」の判定が食い違わないようにするため）。ここの「テキスト → `parseMermaid`」は今の読み取りの判定のことで、受入条件では判定の本体を受け口に移し、`parseMermaid` をその包みにする。`src/core` の関数が返すのは `Diagram` か断る理由までで、モーダルを開くのは呼ぶ側（プラグインの (b) のコマンド）。`src/core` は Obsidian に依存しない。

**(b) で決まったこと**（2026-12-02 のオーナーの答えと開発マスター決定）

- Paste は (c) と同じ受け口（`src/core/receive.ts`）を通し、読めたらいつもの Insert のモーダルで開く（図が見えて直せる）。
- GUI で読めない図（Mermaid としては描けるが GUI の形でない）は Preview only：描画を見せ、挿入と部品化はできるが GUI では直せない。印（文）を出す。
- 依頼文には、説明書（SKILL.md）の要点と、今の種類の見本を入れる。依頼文は図の種類の定義から組む（説明書と同じ事実から作る）。
- Insert のモーダルの中に「Copy AI prompt」のボタンは足さない（後から足せる）。

**(iii) で決まったこと**（2026-12-02 のオーナーの答えと開発マスター決定）

- 形：プラグインから手元の Claude Code（`claude -p`）を子プロセスで呼ぶ。AI の API を直接呼ぶ形は作らない（(a) は 0.4.0 以降）。依存は足さない（Agent SDK は使わない）。
- 入口は新しいコマンド「Ask Claude Code for a diagram」（ID `ask-claude-code`）。Insert のモーダルの中のボタンは作らない。
- 設定キーは 2 つ：`useClaudeCode`（boolean、既定 false。on の時だけコマンドを登録する＝明示の opt-in）、`claudeCodePath`（string、既定 ""。空なら自動で探す）。宣言型の設定で足す。
- `isDesktopOnly` は false のまま。Node を触るのは `src/claude-code.ts` の 1 つだけで、デスクトップアプリの時だけ読み込む。モバイルではコマンドを登録しない（設定が on でも）。
- 時間切れは 120 秒の固定（設定にしない）。claude の場所をログインシェルに聞くのは 3 秒で諦める。
- 依頼文は Copy AI prompt と同じ `src/core/ai-prompt.ts` の出力に、利用者が書いた言葉を続けた物。答えは Paste と同じ受け口（`readAnswer` → `receiveDiagram`）に通し、読めたらいつもの Insert のモーダル、読めなければ Preview only（Paste と同じ画面）。ノートに直接は入れない（守る約束 1）。
- Claude Code の hooks を動かさない：`--setting-sources ""`（利用者・プロジェクトの設定を読まない）と `--settings {"disableAllHooks":true}` の二重にする。`--setting-sources` を `user` にしない（利用者の hooks が `-p` でも動き、記録を書きに行ったり止まったりする恐れがある）。`--bare` は使わない（hooks は切れるが、OAuth と keychain を読まなくなり、サブスクの認証が通らない。2.1.316 の `--help`）。

**守る約束（3 つ）**

1. 組む間は図がいつも見える：AI の出力は必ずモーダルを経由して挿入する。直接ノートに挿入しない。(c) でエージェントが書くのは新しい部品ノートで、利用者の既にあるノートの中には書かない（既にあるノートに図が入るのは、利用者が部品一覧から埋め込むか、GUI で開いて「Insert」「Save」を押したときだけ）。プラグインが AI の答えをノートに入れる道（(b)・(a)）は、必ずモーダルで開いてから入れる。
2. GUI で直せる形で出る：上の 3 段（出す側で防ぐ・Preview only・直させる）。
3. 部品として貯まる：出口は常に部品ノート（普通の Markdown）。

**前提の事実（2026-12-02 に確かめた物）**

- GUI で開けるのは、GUI が書いた形だけ。`src/core/parse.ts` の `parseMermaid` は、読んだ物を生成し直して同じテキストになる物しか受けない（許すのは行末の空白と空行だけ。id は `n1`…だけ）。読めなければ `null` で、今は理由を返さない。
- `src/core` は Obsidian に依存しないので、Node から同じ `parseMermaid`／`generateMermaid` を呼べる。ただし TypeScript で、拡張子なしの import（`./diagram`）を使っているので、`.mjs` からそのまま読めるとは限らない（どう呼ぶかは実装の PR で決める）。
- Obsidian CLI（`obsidian create name=... content=... open`）で、エージェントはノートを作って開ける。Obsidian が起動している時だけ動く。ただし `name=` だけでは部品フォルダに入らず、`content=` は `\n`・`\t` を必ず変えるので、スキルではファイルを直接書いて CLI では開くだけにする（受入条件（0.3.0）のスキルの 11）。
- 審査の決まり（docs.obsidian.md の Developer policies）は「どのリモートサービスを何のために使うかを明示する」。Obsidian は capability（network・fs・clipboard）の宣言を出す方向で、`scripts/obsidian-review-capabilities.mjs` が、出す `main.js` に入った capability（今の表は Node の `fs`・`child_process`）を見ている。(c) と (b) は通信を足さない。(c) のスキルと検証コマンドはリポジトリの中の物で、`main.js` に入らない。

### Pele は「同梱の物をそのまま使う」（2026-11-28 の開発マスター決定）

Obsidian 1.15 から標準の描画が Pele になった（「Obsidian 側の事実」）。`minAppVersion` を `1.15.0` に上げたので、前の版の計画にあった「Pele をプラグインに足して、標準を置き換えるか、プレビューだけに使うか」は要らなくなった。`minAppVersion` を下げるときは、この節と「範囲（決定）」を見直す。

- プラグインは Pele を同梱しない。プレビューもノートも Obsidian 標準（`MarkdownRenderer` か `loadMermaid`）で描けば、1.15 以降は両方とも同じ Pele の見た目になる。描画が二重になったり、プレビューとノートで見た目がずれたりしない。
- Pele の表現は、1.15 以降ならノートの中でそのまま描ける（Mermaid 11.13.0 では描けないワードリーマップ・ユースケース・レールロードで確認）。
- 1.13〜1.14 の利用者は、`minAppVersion` が `1.15.0` なので対象外。
- AGENTS.md の約束（標準の描画を既定で置き換えない。別のレンダラでノートの描画を変えるのは opt-in のときだけ）は、そのまま守れる。標準そのものが Pele なので、置き換える必要が無い。

後で図の種類を広げるときに作り直しにならないよう、次の節の設計を MVP から守る。

### Pele に広げる余地を残す設計

オーナーの狙いは「Pele で広がった Mermaid の表現を、手書きせずに使えるようにする」こと。MVP の 4 種類は最初の定義であって上限ではない。

- **図の種類・部品・記法は定義データとして持つ。** 図の種類ごとに「選べる部品（ノードの形、矢印の種類、向きなど）」と「その部品が Mermaid でどう書かれるか」を定義にまとめ、GUI のコードに記法の文字列を埋め込まない。図の種類を足すのは、定義を 1 つ足すことにする。
- **GUI → Mermaid テキストの生成は 1 か所に寄せる。** GUI は定義に沿った中間の形（図の種類と部品の並び）を作り、Mermaid テキストに直すのは `src/core/` の生成関数 1 つだけ。単体テストはここに集める。
- **描画エンジンは差し替えられる境界の向こうに置く。** プレビューで図を描く所は「Mermaid テキストを受けて SVG か要素を返す」1 つの口にする。口は非同期（Obsidian 標準の描画が非同期のため。同期の Pele もそのまま包める）にし、新しい描画が始まったら古い結果は捨てる。`MarkdownRenderer` を使うときは描画ごとに `Component` を作り、捨てるときとモーダルを閉じるときに `unload` する。MVP は Obsidian 標準（`MarkdownRenderer` か `loadMermaid`）をつなぐ。1.15 以降はそれが Pele。口を残すのは、標準が次にまた変わったときと、テストで描画を差し替えるため。
- **保存するのは Mermaid テキストだけ。** どのエンジンで描いても、ノートに残るのは普通の ```mermaid ブロック。

将来の定義として足す候補：Pele の examples にある図の種類は、どれも上流の Mermaid の diagrams フォルダに同じ名前がある（[mermaid-js/mermaid](https://github.com/mermaid-js/mermaid/tree/develop/packages/mermaid/src/diagrams)、最新は 12.x。確かめたのは種類の名前で、記法の細部は未確認）。Obsidian の版によって、描ける種類が違う。

- 1.15 以降（Pele）：レーダー（`radar-beta`）・ベン図（`venn-beta`）・ワードリーマップ（`wardley-beta`）・ユースケース（`usecase-beta`）・レールロード（`railroad-ebnf-beta`）・ツリーマップ（`treemap-beta`）・石川（`ishikawa-beta`）が、ノートの中で Pele の SVG（`class="pele pele-<種類>"`）として描けることを 1.15.1 の実機で確かめた。例の記法は Pele のテスト（[`tests/corpus/<種類>-docs.json`](https://github.com/obsidianmd/pele/tree/main/tests/corpus) の先頭）から取った。ほかの種類は、Pele の対応表（[compatibility](https://pele.run/compatibility)）のとおりと見込むが、実機では未確認。
- 1.13〜1.14（Mermaid 11.13.0）：レーダーとベン図は、Vault の描画を許可したあとに描けた（1.13.7 の実機）。前の版のこの文書は、[obsidian-mermaid-gui の README](https://github.com/noriyuki-lim/obsidian-mermaid-gui) を出典に「同梱の Mermaid ではレーダー・ツリーマップ・ベン図が描けない」と書いていたが、1.13.7 ではレーダーとベン図について当てはまらなかった（README が古い Obsidian を前提にしていたと見られる）。ツリーマップと石川も、1.13.7 で描けた。
- 1.13〜1.14 で描けない物：ワードリーマップ・ユースケース・レールロード。1.15.1 で描けた同じ記法を 1.13.7 の実機で描くと、図の代わりに `UnknownDiagramError: No diagram type detected` になった。
- 1.13〜1.14 で描けないと見込まれる物（実機では未確認）：Cynefin、Agentflow、イベントモデリング、スイムレーン、ツリー表示。Obsidian 1.13.7 の `lib/mermaid.min.js` に、これらの名前（大文字と小文字を区別せずに `cynefin`・`agentflow`・`eventmodel`・`swimlane`・`treeview`）が 1 つも無い。1.15.1 の `lib/pele.min.js` にはどれもある。

これらは 2 種類目以降の定義の候補にする。`minAppVersion` を `1.15.0` に上げれば、1.13〜1.14 で描けるかは気にしなくてよくなる。

MVP のシーケンス図と状態遷移図に入れなかった記法（同じ定義に部品として足す候補）：

- シーケンス図の activation（`->>+`・`-->>-`、`activate`／`deactivate`）。
- シーケンス図の `Note`（`Note right of A: …`）。状態遷移図の `note` も同じ扱い。
- シーケンス図の `loop`／`alt`／`opt`／`par` と自動番号（`autonumber`）。
- 状態遷移図の複合状態（`state X { … }`）。
- 状態遷移図の fork／join（`<<fork>>`／`<<join>>`）。

MVP のマインドマップに入れなかった記法（同じ定義に足す候補）：

- アイコン（`::icon(fa fa-book)`）。
- クラス（`:::urgent large`）。
- Markdown 文字列（`` id["`**太字** と改行`"] ``）。

## 受入条件（0.1.0）

4 コマンドとも実装済み。コマンド ID は 0.1.0 を出すと変えられなくなる（AGENTS.md の「触らないもの」）ので、タグを打つ前に本人が今の 4 つ（`insert-diagram`・`extract-block`・`edit-block`・`insert-from-library`）でよいかを確かめる。

- **Insert Mermaid diagram**（ID `insert-diagram`。PR #4・#7・#8・#9・#11・#12・#14・#18・#19）
  - ノートを開いてコマンドを実行すると、モーダルが開く。フローチャートの向きとノード・矢印を、記法を打たずに選べる。
  - 「Diagram type」で Sequence diagram を選ぶと、「Direction」の行が消え、参加者（箱 `participant`／人型 `actor`）とメッセージ（6 種：実線矢印 `->>`・点線矢印 `-->>`・実線 `->`・点線 `-->`・× 付き `-x`・非同期 `-)`、ラベル）を組める。プレビューに図が出て、挿入した ```mermaid ブロックは閲覧モードで Obsidian 標準（Pele）が描く。
  - State diagram を選ぶと、向き（4 種）、状態（普通 `state "名前" as id`／choice `<<choice>>`）、遷移（ラベル、始点 `Start [*]`・終点 `End [*]`）を組める。プレビューに図が出て、挿入したブロックは閲覧モードで描かれる。
  - Mind map を選ぶと、「Direction」の行と辺（Links）の欄が消え、話題（topic）を根 1 つから木に組める。最初の話題が根で、「Add topic」は最後に触った行の子を足す（無ければ根の子）。各行の「Parent」で親を選び直せる（根は `(root)` で選べない。自分と自分の下の話題は選べない）。行は親子の深さぶん字下げされる。形は 7 種（既定 `n1(-"…"-)`・四角 `[ ]`・角丸 `( )`・円 `(( ))`・バン `)) ((`・雲 `) (`・六角形 `{{ }}`）。削除は下の話題ごと消え、ゴミ箱のボタンの説明に消える数が出る。挿入したブロックは `mindmap` の 1 行と、字下げの木（2 段目から 2 スペースずつ深くなる）で、閲覧モードで Obsidian 標準（Pele）が描く。ラベルは引用符で囲み、文字参照で逃がす（括弧・`#`・`;` もそのまま出る）。
  - 中身（ノードか辺が 1 つ以上。状態遷移図でノードを消して残った `[*] --> [*]` も含む）があるときに「Diagram type」を替えると、モーダルに重ねた確認で「Switching the diagram type replaces the current diagram with a sample of the new type.」と確かめる。「Keep editing」（Esc・× も同じ）なら種類も中身も元のまま、「Switch」なら今の中身を捨てて新しい種類の見本に替える。中身が無ければ確かめずに替える（2026-11-29 の開発マスター決定）。
  - 設定「Default direction」は、向きのある図（フローチャート・状態遷移図）の最初の向きになり、シーケンス図とマインドマップでは使わない。
  - 新しく開いた直後から、種類ごとの小さな見本（仮の言葉。英語）が入っていて、右に図が描かれている（フローチャート：Start → Do something → Done、シーケンス図：Alice と Bob の Request／Reply、状態遷移図：[*] → Idle → Running → [*]、マインドマップ：Topic の下に Idea 1・Idea 2、Idea 1 の下に Detail）。見本のまま「Insert」しても普通に描ける。「Add a node to see a preview.」は、全部消したときだけ出る。編集モードでは見本を使わず、ブロックの中身で開く（オーナーの確認、2026-11-29）。
  - 見本に触っていなければ（ノード・辺・ラベル・形が見本のまま。向きは見ない）、「Diagram type」を替えても確認を出さずに、新しい種類の見本に替わる。触っていれば上の確認を出す。
  - 「Nodes」の見出しの「Clear」で、全部消して空から始められる。見本のままなら確かめずに消し、触った図なら種類の切り替えと同じ重ねた確認（「Clearing removes every node and link from the current diagram.」）で確かめる。
  - 開いた直後に、題と最初の行（「Diagram type」とそのドロップダウンのフォーカスの枠）が欠けない（4 種と編集モード。オーナーの確認、2026-11-29）。
  - 選ぶたびに、モーダルの中のプレビューに図が出る（描画の口を通し、MVP は Obsidian 標準で描く）。
  - GUI で図を組む間は、図そのものがいつも見えていて、変えるたびに描き直される。コードは見られるが、主役は図。入力欄を動かしても図が隠れない配置にする（AGENTS.md の約束）。
  - プレビューは入力欄と同時に見える（ウィンドウ 1280×800 で 3 ノード 3 リンクを組んでも、図と「Insert」がスクロールなしで見える）。
    - 高さ 560px 未満のウィンドウでも、図と「Insert」は動かず、入力欄だけがスクロールする（1000×480・1000×420・760×480・760×420 で確かめる）。図の枠・入力欄 1 行・ボタンも入らないほど低いとき（1 列で高さ 400px 前後より下）だけは、入力欄とボタンに届くよう中身ごとスクロールする。
  - 図は枠に収まる（大きい図は枠に合わせて縮み、プレビューの中でスクロールしない）。
  - 「挿入」を押すと、モーダルを開いたときのノートのカーソル位置に ```mermaid ブロックが入り、Obsidian 標準の描画で図として見える。
  - 「キャンセル」・Esc・× のどれで閉じても、ノートは 1 文字も変わらない。
  - 挿入の位置（`src/core/insertion.ts` の単体テストで固めた）：カーソルが行の途中なら空行で挟み、分けた所の空白は落とす。選択があれば、その後ろに入れる。frontmatter や別のコードブロック（引用・リスト項目の中のものも）の中なら、閉じる行の後ろに出す。閉じていないコードブロックの中なら、その前に出す。引用・コールアウトの中なら、各行に同じ `>` を付けて中に残す。リスト項目の中なら、項目の中身として続ける。入れてはいけない範囲から出したせいで、入れた所がカーソルの行から 3 行以上離れたら、どこに入れたかを Notice で知らせる。
  - 挿入位置は CodeMirror の構文木から決める（PR #7）。モーダルを開いている間にノートが編集されても、開いたときの位置を編集に合わせて写し、そこに入れる。
  - 既知の制限：巨大なノート（構文木の解析が 1 秒を超える物）での挿入位置の決定は 0.1.0 では未計測（開発マスター決定、2026-11-29）。
- **Extract Mermaid block to note**（ID `extract-block`。PR #6・#10）
  - カーソルを ```mermaid ブロックの中に置いて実行すると、そのブロックだけが入った部品ノートができる。
  - 元の場所は部品ノートへの埋め込み（頭に `!` が付いたリンク）に置き換わり、読み取りビューと Live Preview で、埋め込みの中に同じ図が描かれる。リンクは Obsidian のリンクの設定に従って作り（`fileManager.generateMarkdownLink` の結果の頭に `!`）、同じ名前のノートが別のフォルダにあっても取り違えない。
  - （2026-11-28 の本人決定）設定のフォルダ（既定 `Mermaid/`、設定 `Parts folder`）に置き、名前は切り出すときに入力する（既定の名前は、図のノード（フローチャートのノード、シーケンス図の参加者、状態遷移図の状態、マインドマップの話題）を前から見て、名前に使える最初のラベル（Choice のような空のラベルは飛ばす）、無ければ `Mermaid part` に番号。既定の名前が使われていれば番号を足して出す。部品フォルダは大文字と小文字を区別せずに探す）。そのフォルダにあるノートを部品とみなす。名前は次を守る。同じ名前の部品ノートがすでにあるときは上書きしない（利用者が入力した名前なら聞き直し、自動で付けた名前なら番号を足す）。どの OS でもファイル名に使えない文字（`\ / : * ? " < > |`）とリンクを壊す文字（`# ^ [ ]`）は置き換え、Windows の予約名（`CON` など）、先頭の `.`、末尾の `.` と空白も避ける。名前が空になるときは `Mermaid part` に番号を付ける。同じ名前かどうかは大文字と小文字を区別せずに見る。名前は NFC に正規化し、UTF-8 で 200 バイトまでに切る（ファイル名の上限はバイトで数えるため）。
  - 扱うのは、Obsidian がノートの最上位の Mermaid の図として描いているブロックだけ（` ``` ` だけでなく `~~~` や 4 つ以上のバッククォートのフェンスも、開始と同じ記号・同じ長さ以上の行で閉じる）。置き換える直前に、今のエディタのテキストでフェンスの開始と終了の行を確かめ直す（`metadataCache` は編集より遅れることがあるため）。コールアウト・引用・リストの中のブロック、別のコードブロックの中に書かれた ```mermaid の例では、何も変えずに理由を知らせる。
  - 順番は「部品ノートを作る → 置き換える直前に、同じファイルで同じブロックの本文がまだあるかを同期で確かめ直す → 置き換える」。確かめ直しが合わなければ置き換えず、作った部品ノートを消して知らせる（元のノートは変えない）。
  - ブロックの外で実行すると、何も変えずに理由を知らせる。閉じていない ```mermaid フェンスと、Obsidian のコメント（`%%`〜`%%`）の中のブロックも、何も変えずに理由を知らせる（前者はどこまでがブロックか決められず、後者は描かれないため）。部品ノートの中のブロックも切り出せる（部品が別の部品を埋め込む形になる）。
  - 置き換えた埋め込みは独立した段落にする（ブロックの前後の行に文字があれば空行で挟む）。部品ノートの名前の `%%` は、Obsidian のコメントを開かないよう置き換える。
  - 部品ノートの本文は ```mermaid ブロックだけ（フェンスはバッククォートにそろえ、本文の行頭にあるバッククォートの並びより長くする）。
- **Edit Mermaid block in GUI**（ID `edit-block`。PR #12）
  - GUI で挿入したブロック（4 種それぞれ）にカーソルを置いて実行すると、モーダル（題「Edit Mermaid diagram」）が同じ中身で開き、右のプレビューに同じ図が出る。図の種類のドロップダウンは、そのブロックの種類。ボタンは「Insert」ではなく「Save」。
  - ラベルを変えて「Save」すると、ノートのそのブロックの中身だけが新しい Mermaid テキストに置き換わり、フェンスの行（`~~~` や info 文字列も）と前後の文は変わらない（PR #12）。閲覧モードで新しい図が描かれる。ノードの id（`n1`…）は保ち、足したノードはその続きの番号になる。
  - 「Cancel」・Esc・× では、ノートは 1 文字も変わらない。
  - 開けるのは、このプラグインの生成が出す形のままのブロックだけ。中間の形を隠しデータやコメントで埋め込まず、「GUI で作った」かは読み取り（`src/core/parse.ts`）が成功するかで決める。手書きのブロック（`graph TD; A-->B` など）や、GUI で作ったあと手で 1 行足したブロック、ラベルに改行（`<br>`）を手で入れたブロック（ラベルの欄は 1 行なので、開くと改行が消える）では、ノートは変わらず「This Mermaid block was not made by the GUI (or was edited by hand), so it can't be opened here.」と知らせる。
  - ブロックの外・入れ子（引用・コールアウト・リスト項目の中）・閉じていないブロックでは、切り出しと同じ理由を知らせる（文の動詞は edit）。
  - 「Save」の直前に、今のエディタのテキストと構文木で同じブロックがまだあるかを同期で確かめ直す。開いている間にブロックが変わっていたら置き換えず、理由を知らせる（モーダルは開いたまま。組んだ図を失わない）。
  - モーダルのプレビューの下に、書かれる Mermaid テキストを読み取り専用で畳んで出す（「Mermaid code」。既定は畳む。新規の挿入でも同じ）。
- **Insert Mermaid block from library**（ID `insert-from-library`。PR #6）
  - 実行すると部品ノートの一覧が出て、選ぶとカーソル位置に埋め込みリンクが入る。一覧に出るのは部品ノートだけ（2026-11-28 の本人決定：設定のフォルダとその下のフォルダにある `.md` を部品とみなす）。並びは更新日時の新しい順で、各項目に名前とフォルダからの相対パスを出す。部品が 0 件なら、空の一覧でそう知らせる。
  - 埋め込みは `planEmbedInsertion`（`src/core/embed.ts`。`planInsertion` に隣の行と空行で離す処理を足した物）で独立した段落として入れる（行の途中なら空行で挟む。埋め込みは、それだけの行にあるときに図として描かれる）。今のノートそのものは埋め込まない。
  - 部品ノートを直すと、埋め込んだ全部の場所の図が変わる。

smoke の `COMMAND_IDS`（`e2e/specs/smoke.spec.ts`）は `insert-diagram`・`extract-block`・`edit-block`・`insert-from-library`・`send-to-canvas`・`send-to-excalidraw`（この 2 つは 0.2.0。テンプレートのサンプルのコマンドは PR #4 で消した）。コマンドを足す PR で書き足す。

## 受入条件（0.2.0）

- **Send Mermaid block to canvas**（ID `send-to-canvas`。PR #21）。部品一覧（`Insert Mermaid block from library`）で部品を選んだ後の「Send to canvas」でも送れる（2026-11-29 の開発マスター決定：Canvas の既定は file ノード。PR #21 の Shift+Enter は見つけにくいので、Excalidraw の PR で選んだ後の選択に替えた）
  1. ノートの GUI 製ブロック（部品でない）にカーソルを置いて実行すると、名前を聞かれる（切り出しと同じモーダル）。送り先で「New canvas next to this note」、形で「File node」を選ぶと、ノートと同じフォルダに `<ノート名>.canvas`（あれば番号を付ける）ができ、部品ノートを指す file ノードが 1 つ入り、元のノートのブロックは `![[部品]]` に置き換わる。Canvas を開くと図が描かれる。
  2. 部品フォルダの中のノートのブロックにカーソルを置いて実行すると、名前は聞かれず、送り先の選択から始まる。
  3. 部品一覧で部品を選び「Send to canvas」で送り、既存の `.canvas` を選ぶと、file ノードが既存のノード全体を囲む矩形の右隣（`maxX + 40`、上の辺をそろえる。ノードが無ければ原点。大きさ 400×300）に足され、既存のノード・辺・知らないキーは変わらない。
  4. 形で「Text node」を選ぶと、text ノードに ```mermaid ブロックの写しが入り、「This is a copy. Editing the part will not update it.」と知らせる。部品ノートを直すと、file ノードの図は変わり、text ノードは変わらない。
  5. Canvas が開いていれば、開いている画面（view の内部 API）にノードが現れ、view が保存する。開いていなければ `.canvas` の JSON（JSON Canvas 1.0）を `vault.process` で読み・足し・書く。読めない JSON（壊れた JSON・`nodes` か `edges` が配列でない・必須のキーが欠けたノード）には何も書かずに知らせる。
  6. ブロックの外・入れ子（引用・コールアウト・リスト項目）・閉じていないブロックでは、切り出しと同じ理由を知らせ（動詞は send it to a canvas）、ノートも Canvas も変わらない。送り先や形の選択を閉じたら何も置かない。切り出しまで済んでいれば、切り出しは残る（部品が貯まる側に倒す）。
- **Send Mermaid block to Excalidraw**（ID `send-to-excalidraw`。PR #22）。部品一覧で部品を選んだ後の「Send to Excalidraw」でも送れる。入口・切り出し・送り先の選び方・Notice は Canvas と同じ形（2026-11-29 の開発マスター決定）。Excalidraw（`obsidian-excalidraw-plugin`）と Excalidraw Extras（`excalidraw-extras`）は実行時に有無を見て、無ければインストールも通信もせずに知らせて止める。呼ぶのは ExcalidrawAutomate だけ（Extras を直接呼ばない）。形の既定は図形（Shapes、写し。オーナーの決定、2026-12-02。`src/core/excalidraw.ts` の `DEFAULT_EXCALIDRAW_PLACEMENT` の 1 つで決まる）
  1. Excalidraw か Extras が無い Vault で実行すると、足りない物を Notice で知らせて止まり、ノートと Vault は変わらない（有無を先に見るので、部品でないブロックも切り出さない）。部品一覧から送るときも同じ。
  2. ノートの GUI 製ブロック（部品でない）で実行すると、名前を聞かれ（題は Send Mermaid block to Excalidraw）、送り先で「New drawing next to this note」、形で既定（先頭に出る）を選ぶと、ノートと同じフォルダに `<ノート名>.excalidraw.md`（あれば番号を付ける）ができて新しいタブで開き、要素が入り、元のノートのブロックは `![[部品]]` に置き換わる。
  3. 形で「Shapes」を選ぶと、`addMermaid` の結果をそのまま置く。フローチャートは矩形・菱形・矢印・文字の要素（要素数 > 1）になり、「Added to <図面>.」と「This is a copy. Editing the part will not update it.」を知らせる。部品を直しても図面は変わらない。
  4. 形で「Embed」を選ぶと、部品ノートを指す `embeddable` 要素が 1 つ入る（枠は 460×480。左右の向きのフローチャート・ガント・タイムラインは 640×360。図に合わせて自動では縮まない）。部品を直すと、開いたままの図面の中で描き直される。
  5. 図形にならない種類（マインドマップ・円グラフなど。図形になるのは 8 種）を「Shapes」で置くと `image` 1 つになり、写しの文の代わりに「This kind of diagram was placed as an image, so editing the part will not update it. To keep it in sync, choose Embed instead.」を知らせる。プラグインは種類で分岐しない。
  6. 置く位置は既存の要素全体を囲む矩形の右隣（`maxX + 40`、上の辺をそろえる。要素が無ければ原点）。開いていない図面を選ぶと新しいタブで開いてから置き、既存の要素は変わらない。開いている図面を選ぶと（一覧の先頭に `(open)` で出る）そのタブを前に出し、その画面に現れる。置いた後は置いた要素が見える所まで動かす。
  7. 送り先や形の選択を閉じたら図面は変わらない（新しい図面も作らない）。切り出しまで済んでいれば、切り出しは残る（Canvas と同じ）。

## 受入条件（0.3.0）

(c) エージェントファーストと (b) クリップボードの往復の分を書く（「範囲（決定）」の「0.3.0：AI に図を作らせる」）。(a) は 0.3.0 に入れない。(c) はコマンドを足さない。(b) はコマンドを 2 つ足すので、smoke の `COMMAND_IDS` に `copy-ai-prompt`・`paste-from-ai` を足す。(iii) はコマンドを 1 つ足すが、設定 `useClaudeCode`（既定 off）の時だけ登録するので、smoke の `COMMAND_IDS`（既定の設定で見る）には足さず、`e2e/specs/ask-claude-code.spec.ts` が off で無く on で出ることを確かめる。

- **スキル `skills/easy-mermaid/SKILL.md`**（リポジトリに同梱。Release には付けない）。エージェントが読めば、GUI で開ける部品ノートを書けるだけの物を書く。
  1. 準備：検証コマンドはこのリポジトリの clone から動かす（スキルのフォルダだけを写しても動かない）。要る準備（clone と、`check-part` を動かすのに要る物）を頭に書く。clone は、利用者が入れているプラグインの版（Vault の `<設定フォルダ>/plugins/easy-mermaid/manifest.json` の `version`）と同じタグにそろえる（main の判定は、入っている版の GUI と違うことがある）。スキルと検証コマンドがあるのは 0.3.0 以上のタグで、入っている版がそれより古ければ、利用者にプラグインの更新を頼む。main の `manifest.json` は出すまで前の版のままなので、版の見比べで捕まえられるのはタグでの食い違いだけ。main の clone では使わない。`check-part` は Vault を受けたら、入っている版と自分の版が違うことを知らせる。
  2. 置き場：Vault の中の設定「Parts folder」のフォルダ（Vault の設定フォルダ（既定 `.obsidian`。Vault ごとに変えられる）の `plugins/easy-mermaid/data.json` の `partsFolder`。無ければ既定の `Mermaid`。フォルダとしては `Mermaid/`）。設定の値をそのまま使わず、`check-part` に Vault を渡して、プラグインと同じ読み方（`partsFolderOf` と `resolveFolder`）で読んだフォルダを聞く。正規化の規則を SKILL.md に文で写さない（ずれるため）。その下のフォルダも部品として一覧に出る。迷ったら利用者に聞く。
  3. ノートの形：本文は ```mermaid ブロック 1 つだけ（切り出しが書く部品ノートと同じ。`src/core/mermaid-block.ts` の `toPartNoteBody` が書く形）。
  4. 4 種（フローチャート・シーケンス図・状態遷移図・マインドマップ）それぞれの、GUI が書く形と見本：頭の行（定義の `header`。フローチャートは `flowchart <向き>` の 1 行、状態遷移図は `stateDiagram-v2` と字下げした `direction <向き>` の 2 行、シーケンス図は `sequenceDiagram`、マインドマップは `mindmap`）、ノードの形ごとの行、辺の種類ごとの行、ラベルの逃がし方（引用符で囲む種類・囲まない種類、文字参照）。
  5. ノード id の規則：`n1` から始まる連番で書く（`n1`・`n2`…）。判定は `n` に 0 で始まらない数（9 桁まで）を付けた物を受け、飛び番も開けるが、大きな番号は書かない（GUI は一番大きい番号の次を振るので、9 桁の番号の後に足したノードは 10 桁になり、開き直せなくなる）。それ以外の id（`A`・`start`・`n01` など）は GUI で開けない。状態遷移図の辺の始点・終点の `[*]` はノードの id ではなく、GUI も書く（`linkEnds`）ので使ってよい。
  6. 字下げ：2 行目から 4 スペース。マインドマップの木は、そこから深さ 1 つにつき 2 スペース。
  7. 行の順：頭の行 → ノードの行 → 辺の行（ノードと辺を混ぜない）。マインドマップは根から深さ優先。
  8. GUI で開けない物の一覧：手書きの短い記法（`graph TD; A-->B`）、ラベルの改行（`<br>`）、ここに無い記法（`Note`・`loop`・`subgraph` など）。書けば描かれるが Preview only になる。この一覧の例も「開けない例」の印を付け、単体テストで断られることを確かめる（GUI が記法を足したら、テストが落ちて一覧を直すことになる）。
  9. Diagram JSON の形（`type`・`direction`・`nodes`（`id`・`label`・`shape`、木は `parent`）・`links`（`from`・`to`・`style`・`label`））と、選べる `type`・`direction`・`shape`・`style` の id。JSON は `generateMermaid` に通して Mermaid にしてから書く手順（`check-part` に JSON を渡すと、通した Mermaid を返す）。部品ノートに JSON は置かない。
  10. 置く前に `check-part` で確かめ、exit 0 になってから置く手順（置く予定のパスと Vault も渡し、名前・同じ名前の部品・部品フォルダの中か・入っている版も確かめる）。置いた後に、置いたノートのファイルでもう一度確かめる（ノートの形は、ファイルを渡したときに見る）。終わりの番号と、一緒に出る JSON の理由ごとの `kind` で、何を直すかを分ける。`kind` が `internal` のとき、または JSON が出ずに終わったときは `check-part` の故障なので、図を直さずに利用者に知らせる。exit 1（図が GUI の形でない）のときは、返った行と形を見て図を直し、もう一度確かめる。exit 2（入力の誤り）のときは、図ではなく渡し方を直す。exit 3（ノートの形・名前・置き場の誤り）のときは、図ではなく、ノートの形か名前を直す。exit 4（版の誤り）のときは、図を直さずに、利用者にプラグインの更新か clone のタグを合わせることを頼む。
  11. 置いて開く手順。主の形は、ファイルを部品フォルダに直接書き、Obsidian が起動していれば Obsidian CLI で開く（開く引数は、実装の PR で確かめる。手元の Mac で `obsidian` を打つとオーナーの Obsidian と CLI のソケットに触れるので、確かめるのは CI か、専用の HOME と user-data-dir を持つ Obsidian だけ。この PR では確かめていない）。起動していなければ、利用者に開いてもらう。CLI で作って開く形（`obsidian create name=... content=... open`。Obsidian が起動している時だけ動く）を使わない理由も書く：`name=` だけでは部品フォルダでなく新しいノートの既定の場所に作られる。`content=` は `\n` と `\t` を必ず改行とタブに変え、逃がし方が無い（ラベルのバックスラッシュが壊れる）。名前の `.` は拡張子の始まりと読まれる。開いた後に「Edit Mermaid block in GUI」で直せることを、利用者に伝える。
  12. 本物の Vault に書く前に、利用者にどの Vault のどのフォルダに書くかを確かめる約束。
  13. 名前：置く予定のパスを `check-part` に渡して確かめる。規則（`src/core/part-name.ts` の `toPartName`）に合わなければ、`check-part` が返す名前（`toPartName` に通した物）を使う。規則は文で写さず、要点（ファイル名とリンクを壊す文字は使わない。名前を `.excalidraw` で終えない）だけを書く。同じ名前の部品を上書きしない（`check-part` が、大文字と小文字を区別せずに同じ名前を見る。あれば別の名前にする）。
  - 4 種の見本は、単体テストが SKILL.md から取り出して `check-part` の判定（受け口の関数）に通し、全部開けることを確かめる（説明書と実装がずれたら `npm run check` が落ちる）。開ける見本と開けない例は SKILL.md の中で印を付けて分け（印の形は実装の PR で決める。例：ブロックの直前の HTML コメント）、開けない例が断られることも同じテストで確かめる。
- **検証コマンド `scripts/check-part.mjs`**（リポジトリに同梱。Release には付けない）
  1. 入力は 3 つの形で、引数で区別できるようにする（引数の名前は実装の PR で決める。例：`check-part <部品ノート.md>`、`check-part --target <置く予定のパス> < 入力`、`check-part --vault <Vault のパス>`）。標準入力を読むのは、ノートのパスが無く、図を確かめる形のときだけ（Vault だけを渡して部品フォルダを聞くときと、置く予定のパスの名前と置き場だけを確かめるときは読まない。どちらの形かは引数で区別する）。Vault は、どの形とも一緒に渡せる（置いた後にノートのパスで確かめ直すときも、部品フォルダの中かと版を見る）。部品ノートなら、本文（frontmatter があればその後）が ```mermaid ブロック 1 つだけ（`toPartNoteBody` が書く形）かを見て、違えば理由を足す（`note`。前後の文・2 つ目のブロック・`%%` の中のブロックは、埋め込みや GUI の読み方と食い違うため）。最初の ```mermaid ブロックが読めれば、ノートの形が違っても、その中身を判定に回す（理由を全部返すため。下の 6）（ブロックの読み方は、プラグインと同じ `firstMermaidBlock`／`firstMermaidSource`（`src/core/mermaid-block.ts`）を使い、フェンスの読み方を書き直さない。ノートの行番号に戻すのに要るブロックの始まりの行は、そちらから返せるようにする）。標準入力は Mermaid テキストか Diagram JSON：先頭の空白を除いた最初の文字が `{` なら JSON として読み（読めなければ exit 2）、それ以外は Mermaid テキストとして読む（Mermaid は `{` で始まらない）。
  2. 名前と置き場：部品ノートのパスか、置く予定のパス（まだ無くてよい）を受けたら、名前が切り出しの名前の規則のままか（`toPartName` に通して変わらないか。NFC にそろえてから比べる。ディスクの名前が NFD でも、それだけでは誤りにしない。変わるなら通した名前を返す。名前が `.excalidraw` で終わるなら、それを落とした名前を返す（`toPartName` は落とさないため）。`toPartName` が名前を返さない（点・空白・制御文字だけの名前）なら、切り出しと同じく `numberedPartName` の名前を返す）と、同じフォルダに大文字と小文字を区別せずに同じ名前のノートが無いか（自分自身は、パスの文字ではなく同じファイルかどうかで除く）を見る。比べ方は切り出しと同じ `findTakenName`（`src/core/part-name.ts`）を使う。部品一覧が図面として外す名前（`.excalidraw.md` で終わる物。`isDrawingName`）も断る。置く予定のパスと Vault を一緒に受けたら、そのパスが部品フォルダ（とその下）の中かも見る（フォルダの綴りは、Vault の部品フォルダとして読んだ綴りと、NFC にそろえた上でぴったり同じことを求める。大文字と小文字だけ違う綴りでは、別のフォルダができうるため）。拡張子が `.md` でない物と、frontmatter に `excalidraw-plugin` を持つノート（部品一覧が外す物）も断る。どれかに当たれば理由を足す（`note`）。Vault を受けたら、入っている版（`<設定フォルダ>/plugins/easy-mermaid/manifest.json` の `version`）が自分の版と違わないかも見て、違えば理由を足す（`version`）。プラグインが入っていない（`manifest.json` が無い）なら、そう理由を足す（`version`。利用者にプラグインを入れてもらう）。部品フォルダの読み方は、単体テストで、大文字と小文字だけ違うフォルダ・NFD の名前・下のフォルダ・`data.json` が無い Vault を確かめる。Vault のパスを受けたら、プラグインと同じ読み方で部品フォルダを返す：設定（`<設定フォルダ>/plugins/easy-mermaid/data.json` の `partsFolder`）に `partsFolderOf` をかけ、ディスクのフォルダに大文字と小文字を区別せずに合わせる（`resolveFolder` と同じ。綴りがぴったりの方を先に）。設定フォルダは既定 `.obsidian` で、変えている Vault では引数で渡す。`data.json` が無ければ既定の `Mermaid` と、そう読んだことを返す。`partsFolderOf`（`src/settings.ts`。`obsidian` を import する）と `resolveFolder`（`src/parts.ts`）を Node から呼べる所にどう置くかは、実装の PR で決める。
  3. GUI で開けるなら exit 0 と図の種類（JSON を受けたときは、通した Mermaid テキストも）を返す。
  4. 開けないなら exit 1 と「何行目が、どの種類のどの形に合わないか」を返す（例：3 行目が、フローチャートのノードの行にも辺の行にも合わない）。行番号は渡された物の行（ノートならノートの行、テキストならテキストの行）で数える（`parseMermaid` は空行を落として読むので、落とす前の行に戻す）。どの種類の頭の行にも合わなければ、そう返す。JSON なら、どのキーの値が選べない物か（知らない `type`・`shape`・`style`、ノードにも状態遷移図の `[*]`（`linkEnds`）にも無い `from`／`to`、木の根が 1 つでないなど）を返す。
  5. 入力の誤り（ファイルが無い・読めない、JSON として読めない、引数の誤り）は exit 2 と理由。図の誤り（exit 1）と分け、エージェントが図を直し続けないようにする。
  6. 出力は、終わりの番号に加えて、最後にまとめて出す JSON 1 つ（理由を全部。理由ごとに何の誤りか（`kind`：`input`・`diagram`・`note`・`version`・`internal`））。誤りが重なったら理由は全部返し、終わりの番号は 2（入力）→ 4（版。判定そのものが入っている GUI とずれうるので、図より先）→ 1（図）→ 3（ノートの形・名前・置き場）の順に先に当たった物にする。思わぬ例外はいちばん外で受け、図の誤りと重ならない番号（例：70）と `kind`：`internal` で返す（Node が例外で落ちたときの exit 1 と、図の誤りの exit 1 を取り違えないため）。
  7. Obsidian 無しで、Node だけで動く。通信しない。Vault に書かない（読むだけ）。
  8. `npm run check`（単体テスト）に、開ける例 4 種（SKILL.md の見本）と、開けない例（手書きの `graph TD; A-->B`、GUI の形から 1 行崩した物、id が `n1` でない物、JSON の選べない値）が入っている。
- **受け口の関数**（`src/core`。名前は実装の PR で決める）
  1. Mermaid テキストか Diagram JSON を受け、`Diagram` か断る理由を返す。投げない。テキストは `parseMermaid` と同じ判定（生成し直して同じテキストになる物だけ）で、断るときは何行目（渡されたテキストの行。落とした空行も数える）がどの形に合わないかを返す。行に結び付かない理由（ノードが 1 つも無い、id の重なり、無いノードを指す辺、木の根が 1 つでない）はその理由を、生成し直すと違うときは最初に食い違う行を返す。
  2. JSON は、`generateMermaid` に渡す前に形を全部確かめ、投げる物を全部理由に変える。`generateMermaid` が投げる物（知らない `type`・`shape`・`style`、木の根が 1 つでない・知らない親・親の輪、辺のある木）と、形の違う物（`nodes`・`links` が配列でない、欄が欠ける、値が文字列でない、`direction` が選べない）の両方。`from` はノードの id か、その種類の `linkEnds.from`、`to` はノードの id か `linkEnds.to`（状態遷移図の `[*]`）なら受ける。木でない種類のノードに `parent` があれば断る（`generateMermaid` が黙って捨てるため。`null` は無いのと同じに扱う）。ほかにも生成で黙って消える物（状態遷移図の choice のラベル、前後の空白など）があるので、最後に、通した Mermaid を読み直した `Diagram` が受けた JSON と同じかを比べ、違えばどの欄が落ちるかを返して断る（木のノードは生成で根から深さ優先に並び直るので、受けた JSON も `treeOrder` の並びにそろえてから比べる）。向きの無い種類（シーケンス図・マインドマップ）の `direction` は空文字だけ受け、ほかは断る。中身の無い欄は欠けてもよい：`direction`（向きの無い種類）・辺の `label` は欠ければ空文字、`links` は欠ければ空、木の根の `parent` は欠けるか `null` なら根とみなす。JSON で断る理由は、生成した後に分かる物（id が `n1`… でない、ラベルに改行がある、など）も、生成した Mermaid の行ではなく JSON の欄（例：`nodes[0].id`）で返す。単体テストで、`generateMermaid` が投げる入力をどれも理由付きで断ることを確かめる。通した Mermaid が同じ判定で読める物だけ受ける（id が `n1`… でない・ラベルに改行がある物は、ここで断る）。
  3. Obsidian に依存しない。`check-part` と、後で (b) が同じ物を使う。
  4. 判定を 2 つ書かない：今の `parseMermaid`（`edit-block` と、切り出しの既定の名前の `defaultPartName` が使う）は、受け口の判定の薄い包み（読めたら `Diagram`、読めなければ `null`）にする。受け口が受ける物は「Edit Mermaid block in GUI」でも開け、断る物は開けない。
- **Copy AI prompt**（ID `copy-ai-prompt`。(b)。ID と表示名は 2026-12-02 にオーナーが決めた。出したら変えない）
  1. ノートをエディタで開いているときに出る（ほかのコマンドと同じ `editorCallback`）。実行すると図の種類の一覧（4 種。部品の行き先などと同じ一覧のモーダル）が出る。選ぶと、その種類と設定「Default direction」の向き（向きの無い種類では無し。その種類で選べない向きなら最初の向き。設定の読み方は Insert のモーダルと同じ）の依頼文を clipboard に書き（`navigator.clipboard.writeText`）、Notice「Copied. Paste it into your AI, then run “Paste diagram from AI”.」を出す。ノートは変わらない。一覧を閉じたら何もしない。
  2. 依頼文（英語。`src/core/ai-prompt.ts`）は、図の種類の定義（`DiagramDefinition` の `header`・`directions`・`shapes`・`links`・`linkEnds`・`sample`）から組み、説明書の文を手で写さない。中身：その種類の GUI が書く形（頭の行、ノードの行の形と選べる形の全部、辺の行の形と選べる辺の全部、状態遷移図の `[*]`、id は `n1` からの連番、字下げ（2 行目から 4 スペース。マインドマップは深さ 1 つにつき 2 スペース）、行の順、ラベルの逃がし方（`src/core/label.ts` の表から））、見本（`sampleDiagram` → `generateMermaid`）、逃げ道の Diagram JSON の形と選べる `type`・`direction`・`shape`・`style` の id と見本（受け口が JSON に求める決まりも：ラベルを書かない形（状態遷移図の choice）は `"label": ""`、引用符で囲まない種類のラベルは前後に空白を置かない）、「答えは ```mermaid ブロック 1 つだけ（または JSON 1 つだけ）で返す。説明は書かない」、逃がしは 1 度だけ（逃がした `#`・`;` をもう一度逃がさない）、最後の行に利用者が書く欄「Describe the diagram you want: 」。
  3. 単体テスト：4 種それぞれの依頼文に、全部の形と辺の id と行の形が入る。依頼文の見本（Mermaid と JSON）が受け口で読める。依頼文の行の形・頭の行・逃がし方が `skills/easy-mermaid/SKILL.md` の該当節と食い違わない（`tests/skill.test.ts` と同じ読み方で、SKILL.md の見本と依頼文の見本が同じ受け口で同じ種類として読めることと、行の形が両方にあることを比べる）。
  4. clipboard に書けない（`navigator.clipboard` が無い、または書くのを断る）ときは、依頼文を入れた読み取り専用の欄と「Copy」ボタンのモーダル（題 Copy AI prompt）を開き、手でコピーできるようにする。「Copy」は clipboard にもう一度書き、書けたら同じ Notice を出して閉じる。書けなければ欄の文を全部選び、「Press Ctrl+C (Cmd+C on macOS) to copy the selected prompt.」を出す。
- **Paste diagram from AI**（ID `paste-from-ai`。(b)）
  1. ノートをエディタで開いているときに出る。実行すると小さなモーダル（題 Paste diagram from AI）に、AI の答えを貼る欄と「Cancel」「Open in GUI」が出る。clipboard の文字を読めて、AI の答えらしければ（```mermaid のブロック・Mermaid の図の種類の頭の行（`flowchart LR` のように行の全体で）で始まる物・`type` が図の種類の id の Diagram JSON（```json の中でも）。依頼文そのものと、10 万字を超える物は除く）、取り出した図だけ（下の 2）を欄に入れておく（`navigator.clipboard.readText`。clipboard のほかの文は見せない）。答えらしくない物（パスワードなど）は入れない。モバイルでは読まない（OS が貼り付けの許可を聞くため）。読めなくても空の欄で動く。欄が空か空白だけのとき「Open in GUI」は押せない。
  2. 欄の文から図を取り出す（`src/core`。Obsidian に依存しない）：中身のある最初の ```mermaid ブロック（`~~~` も。info 文字列の最初の語が `mermaid` か `mmd`）の中身。閉じていなければ最後まで。無ければ ```json ブロック、それも無ければ言語の無い ``` ブロックの中身。言語の違うフェンス（```text など）でも、中身が Mermaid の図の種類の頭の行で始まれば、その中身。フェンスが無ければ前の説明文を落とす：図の始まり（Mermaid の頭の行と、その上の `%%` の行・frontmatter の `---`）と `{` で始まる行の先に来た方から（`{` なら対になる `}` まで。文字列の中の括弧は数えず、後ろの説明文も落とす。JSON として読めなければ図の方を取る。図なら最後まで。図の終わりは推さず、後ろの説明文は Preview only のコードと描画に見える）。どちらも無ければ（説明文だけ。AI が断った答えなど）図が無いと知らせる。依頼文ごと貼られたら（下の 5）、依頼文の最後の行より後ろだけを読む（チャットを文としてコピーしてフェンスが消えた答えも読める）。文の中の ```mermaid``` はフェンスと読まない。別のフェンスの中の ```mermaid の行はブロックの始まりと読まない。リストの中のように（空白かタブで）字下げしたフェンスも読み、中身の行から同じ幅の字下げを落とす。フェンスと前後の説明文は落とす。中身の無いブロックしか無ければ、図が無いと知らせる（「No diagram was found in the pasted text. …」。下の 5 と同じ出し方）。取り出した物を受け口（`receiveDiagram`。先頭の空白の後が `{` なら JSON）に通す。```json ブロックの中身が `{` で始まらなければ、Mermaid として読まずに理由を出す（下の 5 と同じ出し方）。
  3. 受け口が読めたら（`ok`）、貼り付けのモーダルを閉じ、いつもの Insert のモーダル（題 Insert Mermaid diagram。編集モードではない）をその図で開く。図がいつも見え、種類・向き・ラベル・形・辺を直せ、「Insert」でカーソル位置に ```mermaid ブロック（GUI が書く形）が入る。入った後は GUI で作ったブロックと同じで、「Edit Mermaid block in GUI」で開き直せ、切り出せ、送れる。JSON も同じ（通した Mermaid が入る）。貼った図は見本と同じ中身でも、種類を替える・Clear の前に確かめる。
  4. Mermaid を受け口が断ったら（`refused` で Mermaid）、同じモーダルの中で Preview only の画面に替わる（題は Paste diagram from AI のまま）。出す物：印の文「Preview only. The GUI can’t open this diagram (not in the shape the GUI writes), but you can insert it or save it as a part.」、受け口が返した理由（何行目がどの形に合わないか。最初の 3 件と、残りの件数）を小さく、取り出した Mermaid を行番号付きで畳んで（「Mermaid code」。理由の行番号は、貼った文ではなく取り出した Mermaid の行で数えるため）、`MermaidPreview` で描いた図（取り出した Mermaid そのまま）。ボタンは「Cancel」「Save as part」「Insert」。
     - 「Insert」は、取り出した Mermaid を書き換えずに ```mermaid ブロックにしてカーソル位置に入れる（Insert のモーダルと同じ入れ方。フェンスは中身の行頭のどのバッククォートの並びより長くする。部品ノートの `toPartNoteBody` とプレビューの描画も同じフェンスにし、見えた物と入る物を同じにする）。そのブロックで「Edit Mermaid block in GUI」を打つと、ノートを変えずに今の Notice（`NOT_MADE_BY_GUI`）で知らせる。
     - 「Save as part」は、切り出しと同じ名前のモーダル（題 Save diagram as part。既定の名前と、同じ名前があれば聞き直すのは切り出しと同じ。Cancel すると貼った答えの Preview only の画面に戻る）で名前を聞き、部品フォルダに部品ノート（本文は ```mermaid ブロック 1 つ。中身は書き換えない）を作り、カーソル位置に埋め込みを入れる（部品一覧の「Insert here」と同じ入れ方）。Notice「Saved the diagram as <パス>.」。名前のモーダルを閉じたら何も作らない。部品ノートを作った後に埋め込みを入れられなかったら、部品ノートは残して理由を知らせる（部品が貯まる側に倒す）。
     - Mermaid としても描けない物（```mermaid の中の崩れた文など）は、描画の失敗（Obsidian の描画のエラーの表示）がそのまま見え、ボタンは同じ（利用者が決める）。
  5. 貼った文が「Copy AI prompt」の依頼文そのもの（最後の行「Describe the diagram you want:」より後ろに図が無い。次の行に続けて書いた欲しい図の説明だけでも）なら、依頼文の見本を答えとして開かず、「This is the prompt from “Copy AI prompt”, not the AI’s answer. …」を出す。JSON として読めない（`unreadable`）か、JSON を受け口が断った（`refused` で JSON）ときは、描く Mermaid が無いので Preview only にしない。貼り付けの画面のまま、欄の下に理由（JSON の欄ごと。最初の 3 件と残りの件数）を出す。欄を直してもう一度「Open in GUI」を押せる。
  6. AI の答えは必ずモーダルを経てノートに入る（守る約束 1）。貼った文をノートに直接入れる道は無い。Cancel・Esc・× で閉じるとノートは変わらない。開いている間にノートが変わっても、開いたときのカーソルの位置を写して入れる（Insert のモーダルと同じ。Open in GUI も、写した位置から Insert のモーダルを開く。写せなくなっていたら開かずに知らせる）。
- **(b) で共通**：通信しない。依存を足さない。新しい設定キーを足さない。clipboard を読み書きするのは、この 2 つのコマンドだけ。`npm run review:obsidian` を通し、clipboard を使う所と理由を PR 本文に書く。README のコマンドの表に 2 行と、「AI で作る」の節に Obsidian の中でのコピー → 貼り戻しの手順を書く。
- **(b) の検証の仕方**（実機 E2E `e2e/specs/ai-paste.spec.ts`）：Copy AI prompt で clipboard に依頼文が入る（Electron の clipboard で読む）。clipboard に書けないようにすると、逃げ道のモーダルの欄に同じ依頼文が入る。Paste に GUI の形の Mermaid（説明文と ```mermaid フェンス付き）を貼って Open in GUI → Insert のモーダルに図が出て、Insert でノートに入り、Edit で開き直せる。JSON を貼っても同じ。GUI の形でない Mermaid を貼ると Preview only の印と理由と描画が出て、Insert でノートにそのまま入り、Edit は今の Notice。Save as part で部品ノートができ、埋め込みが入る。空では押せない。clipboard の文字が欄に入っている。読めた場合の Insert のモーダルと Preview only の画面を 1280×800 で `e2e-results/screenshots/ai-paste-01…` に撮る（CI の `e2e-results` の artifact に上がる）。
- **Ask Claude Code for a diagram**（ID `ask-claude-code`。入口 (iii)。ID・表示名・設定キーは 2026-12-02 にオーナーと開発マスターが決めた。出したら変えない）
  1. 設定：設定タブに「Use local Claude Code」（トグル。キー `useClaudeCode`、既定 off）と「Claude Code path」（文字の欄。キー `claudeCodePath`、既定は空）が出る。トグルの説明は開示の文「Runs your local Claude Code (claude -p). The plugin itself makes no network calls; Claude Code sends the prompt and your request to Anthropic and uses your own Claude plan. Nothing from your vault is sent.」。パス欄の説明は、空なら自動で探すこと（「Leave empty to find it automatically.」の意味の文）。
  2. 登録：`useClaudeCode` が on で、デスクトップアプリ（`Platform.isDesktopApp`）の時だけコマンドを登録する（ノートをエディタで開いているときに出る）。off なら出ない。設定を切り替えると、再読み込みなしで出たり消えたりする。モバイルでは on でも出ない。
  3. 実行すると、モーダル（題 Ask Claude Code for a diagram）が開く：図の種類（4 種。既定は最初の Flowchart）、依頼の欄（textarea）、「Cancel」「Ask」。欄が空か空白だけのとき「Ask」は押せない。向きは設定「Default direction」（Copy AI prompt と同じ読み方）。ノートは変わらない。
  4. 「Ask」を押すと、同じモーダルの中に「Asking Claude Code… N s」（経過秒。1 秒ごとに増える）と「Cancel」が出て、種類と依頼の欄は変えられない。走っている間に 2 つ目は走らない（同時に 1 件だけ）。
  5. 呼び方：`claude` を shell を介さずに子プロセスで起動する。引数はこの順で `-p --output-format json --tools "" --strict-mcp-config --permission-prompts none --no-session-persistence --setting-sources "" --settings {"disableAllHooks":true}`（`""` は空の 1 引数。`--settings` の値は JSON の文字列を 1 引数）。依頼文（Copy AI prompt の依頼文の最後の行「Describe the diagram you want: 」に、利用者の言葉を続けた物）は標準入力に書いて閉じる。作業フォルダは空の一時フォルダ（`<一時フォルダ>/easy-mermaid-XXXXXX`）で、終わったら（失敗・時間切れ・キャンセルでも）消す。環境変数は `HOME`・`PATH`・`LANG`・`TMPDIR`・`USER` だけを渡す（Obsidian の物を丸ごと渡さない）。
  6. claude の探し方：設定「Claude Code path」が空でなければ、それを使う（無い・実行できなければ、理由を出して止まる）。空なら (1) ログインシェル（`$SHELL`。無ければ `/bin/zsh`）に `-lic 'command -v claude; printf "\n%s\n" "$PATH"'` で 1 回聞く（3 秒で諦める。出力の最後の行を PATH、その上の空行のさらに上の行を claude の場所として読み、シェルの起動メッセージは無視する。claude が出なければ、もらった PATH のフォルダから探す）。(2) よくある場所を `~/.local/bin/claude`・`/opt/homebrew/bin/claude`・`/usr/local/bin/claude`・`~/.npm-global/bin/claude`・`~/.claude/local/claude` の順に見る（Windows は `where claude`。0.3.0 の手の確認は Mac だけなので、Windows は落ちないことだけ）。(3) どれも無ければ、Notice「Claude Code was not found. Install it (https://claude.com/claude-code) or set its path in Settings → Easy Mermaid → Claude Code path. Copy AI prompt still works without it.」。見つけた場所と PATH は、Claude Code の設定を変えるか、claude を起こせない・exit 126・127 で終わるまで覚えておく（ログインシェルが時間切れのときは覚えない）。設定のパスの頭の `~/` はホームのフォルダにする。子プロセスの PATH は、(1) でもらった PATH があればそれ、無ければ claude のフォルダと (2) のフォルダを Obsidian の PATH の前に足した物（npm 版の起動スクリプトが node を見つけられるように）。
  7. 答え：標準出力を JSON として読む。`is_error` が true・終わりの番号が 0 でない・JSON として読めない、のどれかなら失敗（下の 8）。成功なら `result` の文字列を Paste と同じ受け口（`readAnswer`）に通す。読めたら（`gui`）このモーダルを閉じて、いつもの Insert のモーダル（新規の挿入の形）をその図で開く。GUI の形でない Mermaid（`previewOnly`）なら、このモーダルの中が Paste と同じ Preview only の画面（印・理由・Mermaid code・描画と、Cancel／Save as part／Insert）に替わる。図が無い・JSON を断った（`invalid`）なら、失敗と同じに理由を出し、Claude Code の答えを畳んで見せる。GUI か Preview only で開けたら Notice「Claude Code answered in N s.」（`duration_ms` があればその秒。`total_cost_usd` があれば「 ($0.01)」のように添える。1 セント未満は小数 4 桁まで）。
  8. 失敗（`is_error`・終わりの番号・読めない JSON・起動できない・見つからない・時間切れ）：種類と依頼の欄を残したまま、見出し（Claude Code が動いて失敗したら「Claude Code could not make the diagram.」、見つからない・起こせないなら「Claude Code could not be run.」）と理由（`is_error` の `result` の文か、標準エラーの末尾 1〜2 行）をモーダルに出し、「Copy prompt instead」を出す。押すと、送ろうとした依頼文（Copy AI prompt と同じ依頼文に利用者の言葉を続けた物）を clipboard に書き、Copy AI prompt と同じ Notice を出す（書けなければ Copy AI prompt と同じ逃げ道のモーダルを、このモーダルの上に重ねる。依頼の欄は消えない）。待つ間にノートが差し替わって入れる所を失ったときも、答えを捨てずに、理由と Claude Code の答えをここに出す。もう一度「Ask」を押せる。clipboard に触るのはこのボタンだけ（(b) で共通の「clipboard を読み書きするのは、この 2 つのコマンドだけ」に、このボタンが加わる）。
  9. 止める：時間切れ（120 秒。設定にしない）・Cancel（依頼の欄に戻る）・モーダルを閉じる（Esc・×）・プラグインの unload で、子プロセスの組に SIGTERM を送り、2 秒後に組に SIGKILL を送る（claude 自身が終わっていても。claude が起こした物を残さない）。一時フォルダはその後に消す。答えは子プロセスが終わるのを待たずに返し、すぐにもう一度「Ask」を押せる。
  10. ノートを変えるのは、Insert のモーダルの「Insert」と、Preview only の「Insert」「Save as part」だけ（守る約束 1）。入れる所は、Ask のモーダルを開いたときのカーソルの位置を写した物（Paste と同じ）。
  11. 開示：README の「AI で作る」に 3 つ目の入口として、プラグイン自身は通信しない・Claude Code が Anthropic に依頼文と利用者の言葉を送る・利用者の Claude の契約の使用量を使う・Vault の中身は送らない・外部プログラム（Claude Code）を実行する、の 5 点と、設定の 2 つと、打つコマンド（引数）の 1 行を書く。コマンドの表に 1 行。`npm run review:obsidian` の capability の開示に `child_process` が出る（落ちる物ではない。PR 本文に出力を貼る）。
- **(iii) の検証の仕方**：単体（引数の順と値、ログインシェルの出力の読み方（起動メッセージ混じり・空・時間切れ）、候補の場所の順、標準出力の JSON の読み方（`is_error`・壊れた JSON・空）、時間切れとキャンセルで偽の子プロセスに SIGTERM → SIGKILL が送られること）。実機 E2E（`e2e/specs/ask-claude-code.spec.ts`）は本物の `claude` を起動しない。偽の claude（`e2e/fixtures/fake-claude.mjs`。Node のスクリプト。引数に `-p`・`--tools`・`--setting-sources` があることを確かめ、標準入力の依頼文を読み、隣の印のファイルで答えを替える。通信しない）を `claudeCodePath` で名指しする。通す物：設定 off でコマンドが無い・on で出る・Ask → Insert のモーダルに図 → Insert でノートに入り Edit で開ける・Preview only の答え・失敗の文と「Copy prompt instead」・Cancel で子プロセスが終わる・時間切れ（テストだけが、プラグインの中の値を書き換えて秒数を縮める。既定は 120 秒のまま。環境変数や設定では変えられない）。待っている画面と図が出た直後を 1280×800 で `e2e-results/screenshots/ask-claude-01…` に撮る。本物の claude はオーナーの手の確認（`docs/harness.md` の「0.3.0 の確認」の入口 (iii)）でだけ動かす。
- **Preview only**（GUI で開けない部品ノートの扱い。今の手書きブロックと同じ）
  - 部品フォルダに置いた GUI で開けない部品ノートも、部品一覧に出て、埋め込みでは Obsidian 標準（Pele）が描く。開き直そうとすると、ノートを変えずに「GUI では開けない」と知らせる（今の「Edit Mermaid block in GUI」の文）。プラグインは中身を書き換えない。
- **出すとき**：README に、スキルと検証コマンドの取り方（GitHub のリポジトリから取る）と使い方を書く（README は出すときに直す）。
- **検証の仕方**（実機 E2E。`docs/harness.md` の E2E ケース一覧）：エージェントの代わりに CI が、SKILL.md の見本どおりの部品ノートを Vault の部品フォルダに置き、部品一覧に出て、埋め込むと描かれ、「Edit Mermaid block in GUI」で同じ中身で開けること。崩した部品は Preview only の扱いになること。Obsidian CLI の手順は CI では使わない（ファイルを Vault に置く。オーナーの Obsidian と CLI のソケットにも触れない）。

## マイルストーン

| 版 | 中身 | 出す前の条件 |
| --- | --- | --- |
| 0.1.0（`npm version` を打たずに 0.1.0 のまま出す。2026-11-29 の開発マスター決定。手順は `docs/harness.md` の「リリース手順」） | GUI で 4 種の図（フローチャート・シーケンス図・状態遷移図・マインドマップ）を作って挿入する（2 列のモーダル。入力欄の隣に図。幅 900px 未満では 1 列で図が上。低いウィンドウでのふるまいは「受入条件」の Insert の項と README の「分かっている制限」。PR #8・#14・#18・#19）。このプラグインが作ったブロックを GUI で開き直して直す。ブロックを部品ノートに切り出す。部品ノートの一覧から埋め込む。Obsidian 1.15.0 以上 | オーナーが部品ノートの保存形式を決めている（置き場と名前は 2026-11-28 の本人決定。普通の Markdown ノートにすることは、下の「オーナーに聞きたいこと」に残る）。部品ノートの埋め込みで Mermaid が描かれることを実機で確かめてある（PR #3。`e2e/specs/embed-render.spec.ts` が CI の実機 E2E で回る。CI の Obsidian は 1.15.1 に固定）。`npm run check` と実機 E2E が PASS。オーナーが `test-vault/` で確認手順（`docs/harness.md` の「0.1.0 の確認（10 分）」）を通した |
| 0.2.0 | Canvas・Excalidraw への移植（PR #21・#22）。部品一覧で部品を選んだ後に Insert here／Send to canvas／Send to Excalidraw を選ぶ。変更の一覧は `CHANGELOG.md` | `npm run check` と実機 E2E が PASS。オーナーが `test-vault/` で 0.2.0 の確認手順を通した。Excalidraw の形の既定（`DEFAULT_EXCALIDRAW_PLACEMENT`）が決まった（Shapes。2026-12-02 のオーナーの決定）。0.2.0 は、オーナーが確認手順を通した記録が無いまま、オーナーの「出してよい」で出した（`docs/harness.md` の「0.2.0 のとき（記録）」） |
| 0.3.0 | AI に図を作らせる（「範囲（決定）」の「0.3.0：AI に図を作らせる」）。(c) のスキル `skills/easy-mermaid/SKILL.md` と検証コマンド `scripts/check-part.mjs`、受け口の共通化（`src/core` の 1 つの関数）。(b) のコマンド「Copy AI prompt」「Paste diagram from AI」。入口 (iii) のコマンド「Ask Claude Code for a diagram」（設定で opt-in。手元の Claude Code を子プロセスで呼ぶ）。(a) は入れない（0.4.0 以降に opt-in の設計から）。下の「0.3.0 の候補」の表を入れるかは、それぞれのチケットで決める | `npm run check` と実機 E2E が PASS。オーナーの手の確認（`test-vault/` の確認手順）を入れるかは、版上げの PR で決める（0.3.0 の中身は (c)+(b)+(iii) に固まった） |
| 後回し | 図の一部の切り取り | 着手する前に範囲を決め直す |

0.3.0 の候補（2026-11-29 に開発マスターが 0.2.0 に並べた候補のうち、0.2.0 に入らなかった物。0.2.0 に入ったのは移植（Canvas は PR #21、Excalidraw は PR #22）だけ。入れるかと順番は、それぞれのチケットで決める。記法の細部は「Pele に広げる余地を残す設計」の候補の一覧。そこにあって下の表に無い物（`autonumber`・fork／join・状態遷移図の `note`・マインドマップのクラスと Markdown 文字列）は、入れる版をまだ決めていない）：

| 分け | 中身 |
| --- | --- |
| 図の種類の追加 | ER 図・クラス図・ガント・タイムライン・円グラフ・象限チャート |
| シーケンス図の記法 | activation、`Note`、`loop`／`alt`／`opt`／`par` の囲み |
| 状態遷移図の記法 | 複合状態（`state X { … }`） |
| マインドマップの記法 | アイコン（`::icon(…)`） |
| 開き直し | 改行入りラベルの往復（ラベルの欄で改行を書けるようにする） |
| 読み取り | 手書きの Mermaid を読んで GUI で開く（寛容なパーサ。0.3.0 では作らない。2026-12-02 の開発マスター決定、「範囲（決定）」の「0.3.0：AI に図を作らせる」） |

## やらないこと

- Mermaid の描画エンジンを自分で作らない（Obsidian 標準を使う。1.15 以降は標準が Pele）。
- Obsidian 標準の Mermaid 描画を、既定で置き換えない。
- 部品を独自形式のファイルや隠しデータベースに閉じ込めない。部品は普通の Markdown ノート。
- Vault の外に書き込まない（今の範囲に、Vault の外へ書く機能は無い）。
- クラウドや AI サービスに頼る機能を既定で入れない（入れるときは明示の opt-in）。
- AI の API を直接呼ばない（0.4.0 以降に、鍵の置き場と通信の明示の opt-in の設計から始める。2026-12-02）。(iii) は利用者の手元の Claude Code を呼ぶだけで、AI の API も Agent SDK も使わない。Claude Code を、このプラグインから入れたり取りに行ったりしない（無ければ知らせて止まるだけ）。
- obsidian-mermaid-gui と同じ「全図種の GUI 編集」を MVP で追いかけない。
- 手書きの Mermaid の全文解析は 0.1.0 ではしない（GUI で開き直せるのは、このプラグインが作ったブロックだけ）。
- Canvas で直した物を部品に戻す逆向きは 0.2.0 ではしない（2026-11-29 の開発マスター決定）。
- Excalidraw で直した物（図形・埋め込み）を部品に戻す逆向きはしない（2026-11-29 の開発マスター決定）。
- Excalidraw と Excalidraw Extras を、このプラグインから入れたり取りに行ったりしない（無ければ知らせて止めるだけ）。
- AI の出力を、モーダルを経由せずにノートに直接挿入しない（2026-12-02。「0.3.0：AI に図を作らせる」の守る約束 1。(c) のエージェントは新しい部品ノートを作るだけで、既にあるノートの中には書かない）。
- 0.3.0 では、AI 向けの MCP サーバーを作らない（スキルと CLI で足りる間は要らない）。部品ノートに Diagram JSON を置かない。寛容なパーサ（自由な Mermaid → 中間の形）を作らない（2026-12-02）。

## 未確認（0.1.0 の後に確かめる）

調べても分からなかった事実。0.1.0 は、これらが分からないまま出す。

- Pele の図の種類のうち、上の 7 種類と 0.1.0 の 4 種以外が 1.15 以降のノートで描けるか、どう表現されるか。残りは Pele の対応表を出典にした見込み。図の種類の定義を足すチケットで、その種類を実機で描いて確かめる。
- Excalidraw の `addMermaid` のうち、状態遷移図・クラス図・ER 図・ガント・象限チャート・タイムラインの 6 種が図形になるか。ソース（`@excalidraw/mermaid-to-excalidraw` 3.6.0 の README と `parsePele.js`）では図形になるが、実機で試したのはフローチャート・シーケンス図（図形）と、円グラフ・マインドマップ（画像）だけ。Excalidraw への移植に着手するときに確かめる。
- Obsidian のメインプロセスの通信。描画の間にウィンドウから外への通信が出ないことは確かめた（「Obsidian 側の事実」）が、メインプロセスは見ていない。
- 巨大なノートでの挿入位置の決定の速さ（構文木の解析が 1 秒を超える物。「受入条件」の既知の制限）。

## オーナーに聞きたいこと（部品の保存形式は 0.1.0 のタグの前に決める）

⭐ は推奨の強さ。

- **（答えが出た）0.3.0 に (b)・(a) を入れるか**（2026-12-02 に足した。判断シートは開発マスターが作り、ここは記録。2026-12-02 のオーナーの答え：(b) は推奨どおり 0.3.0 に入れる。(a) は推奨どおり 0.3.0 に入れず、0.4.0 以降に opt-in の設計から始める。下の選択肢は、問いの記録として残す）
  - (b) クリップボードの往復（コマンド「Copy AI prompt」ID `copy-ai-prompt`・「Paste diagram from AI」ID `paste-from-ai`。ID と表示名はオーナーが決めた）
    - ⭐⭐⭐⭐（推奨）0.3.0 に入れる。理由：通信を足さずに、エージェントを使わない人（ブラウザのチャットで AI を使う人）にも届く。受け口は (c) と共通の関数を使うので、足す物はコマンド 2 つと依頼文だけ。AI の答えは必ずモーダルで開くので、守る約束 3 つをそのまま守れる。
    - ⭐⭐ 入れない（(c) だけで出す）。理由：出す物が小さく済むが、エージェントを使わない人には届かない。
  - (a) プラグインから AI の API を直接呼ぶ
    - ⭐⭐⭐⭐（推奨）0.3.0 には入れず、0.4.0 以降に、鍵の置き場と通信の明示の opt-in の設計から始める。理由：通信・鍵の保管・審査での開示（どのリモートサービスを何のために使うか）が要り、AGENTS.md の「通信は利用者に見える理由と明示の opt-in があるときだけ」を設計で満たす必要がある。(c)・(b) で足りるかを見てからでも遅くない。
    - ⭐ 0.3.0 に入れる。理由：コピーと貼り付けの手間が無くなるが、上の設計を 0.3.0 で済ませることになる。

- **部品を普通の Markdown ノートとして保存すること自体**（開発マスターがオーナーの「メモとして切り分けられる」から読んだ推奨。AGENTS.md の約束にも入れた。置き場と名前は 2026-11-28 の本人決定。保存形式は出した後に変えられないので、0.1.0 のタグの前に確かめる）
  - ⭐⭐⭐⭐⭐ 普通の Markdown ノート（```mermaid ブロック入り）。理由：プラグインを外しても読め、Canvas や検索などの Obsidian の機能がそのまま効く。
  - ⭐ 専用の形式（JSON など）にまとめる。理由：部品の情報を多く持てるが、プラグインを外すと読めない。
- **obsidian-mermaid-gui との関係**（0.1.0 は 4 種の GUI と開き直しで出すと決まった（「範囲（決定）」）ので、0.2.0 から先の力の配分の問いとして残す）
  - ⭐⭐⭐⭐ 「書く」は最小限にして、「貯めて使い回す」に力を寄せる。obsidian-mermaid-gui で作ったブロックもそのまま切り出せる。理由：違いが出るのはここで、書く側は先行のプラグインが約 18 種類を持つ。
  - ⭐⭐⭐ 「書く」も本格的に作る。理由：Pele の表現を GUI で選べることがオーナーの最初の狙いだが、先行と同じ所に時間を使う。
