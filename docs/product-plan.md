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

Pele について分からないことは、下の「未確認」にまとめた。サイトには同じ組織が「Obsidian のために」作ったとあるが、Obsidian 標準の描画を置き換えたとは書いていない。

### 似たプラグイン obsidian-mermaid-gui との違い

[obsidian-mermaid-gui](https://github.com/noriyuki-lim/obsidian-mermaid-gui)（plugin ID `mermaid-gui-editor`、v0.2.3、MIT、デスクトップのみ）の README とソースの構成（`src/core/` に図の種類ごとのパーサー、`src/ui/` に React の編集画面）を読んだ。コマンドは `insert-new-mermaid` と `edit-current-mermaid` の 2 つ、ほかに SVG の書き出し。

| 項目 | obsidian-mermaid-gui | Easy Mermaid の狙い |
| --- | --- | --- |
| 新しい図を GUI で作る | ある（テンプレートから選び、カーソル位置に挿入） | ある（MVP はフローチャートから） |
| 既存のブロックを GUI で直す | ある（全ブロックに Edit ボタン。モーダル） | 0.2.0 |
| 図の種類 | 約 18 種類。フローチャート・ガント・カンバン・象限・XY はキャンバスで直接操作、ほかはフォーム＋プレビュー | まず 1 種類、順に増やす |
| 保存の形 | 普通の Mermaid テキスト。GUI だけの状態は保存しない | 同じ（ノートの中の Mermaid テキストが正本） |
| 部品として切り出す・貯める | ない | **ある（MVP の柱）** |
| 別の場所に埋め込む・使い回す | ない | **ある（MVP の柱）** |
| Canvas / Excalidraw へ移す | ない | ある（0.2.0 / 後回し） |
| 一部を切り取って再利用 | ない | 後回し |
| AI で作る | ない | 後回し |
| 描画 | Obsidian 同梱の Mermaid | Obsidian 標準。Pele は後で opt-in |
| 通信 | なし（README に明記） | このプラグインのコードからはしない（Obsidian 標準の描画が通信するかは未確認） |

「書く」は obsidian-mermaid-gui がすでに幅広く持っている。違いを出せるのは「貯めて使い回す」で、MVP の切り出し・埋め込みは obsidian-mermaid-gui で作ったブロックにもそのまま効く。

### Obsidian 側の事実

- Obsidian では、言語を `mermaid` にしたコードブロックが標準で図になる。出典：[Advanced formatting syntax](https://obsidian.md/help/Editing+and+formatting/Advanced+formatting+syntax)
- API に `loadMermaid(): Promise<any>` がある（Mermaid の global を返す）。読み込み元（同梱かネットワークか）は書かれていない。出典：[loadMermaid](https://docs.obsidian.md/Reference/TypeScript+API/loadMermaid)
- Canvas の `.canvas` は [JSON Canvas 1.0](https://jsoncanvas.org/spec/1.0/)。ノードは `id`・`type`・`x`・`y`・`width`・`height` が必須で、`type` は `text`（`text` に Markdown）・`file`（`file` に Vault の中のパス、任意で `subpath`）・`link`・`group`。Mermaid は text ノードに ```mermaid を入れるか、部品ノートを file ノードで置く形が取れる。使い回しの柱に合うのは file ノード（部品ノートを直すと Canvas の図も変わる）。text ノードはコピーなので、元と離れていく。file ノードに `.md` を置けることは仕様に明記がないので、実機で確かめる。
- Excalidraw プラグイン（[zsviczian/obsidian-excalidraw-plugin](https://github.com/zsviczian/obsidian-excalidraw-plugin)、MIT）の ExcalidrawAutomate に `addMermaid(diagram: string, groupElements?: boolean): Promise<string[] | string>` がある（[ExcalidrawAutomate.d.ts](https://github.com/zsviczian/obsidian-excalidraw-plugin/blob/master/docs/API/ExcalidrawAutomate.d.ts)）。README には「100% ローカルで、通信なしで動く」とある。どの図の種類が線と図形に変わり、どれが画像になるかは未確認。

## 柱

1. **書く**：Mermaid 記法を手で書かずに、GUI で直感的に選んで図を作れる。Pele が描ける幅広い表現を、人が手書きせずに使えることが狙い。
2. **貯めて使い回す**：作った Mermaid をレゴブロックのような部品として扱う。ノートへの切り出し、別の場所への埋め込み、一部を切り取っての再利用、Canvas や Excalidraw への移植。貯めるほど資産になる。似たプラグインとの違いはここ。
3. **ゆくゆく**：会話で AI に Mermaid を作らせる（AI ファースト）。

## 範囲（推奨）

- **MVP（0.1.0）**
  - 書く：GUI（モーダル）で図の種類と部品を選ぶと、カーソル位置に ```mermaid ブロックを挿入する。図の種類は最初はフローチャート 1 種類に絞る。描画は Obsidian 標準の Mermaid に任せる（Pele は使わない）。
  - 貯めて使い回す：ノートの中の ```mermaid ブロックを、別ノート（部品ノート）に切り出し、元の場所は部品ノートへの埋め込みに置き換える。部品ノートの一覧から、カーソル位置に埋め込みを挿入できる。
- **0.2.0（次）**：Canvas への移植（`.canvas` にノードとして置く）、既存ブロックの GUI 編集、図の種類を増やす（シーケンス図など）。
- **後回し（時期未定）**：Excalidraw への移植、図の一部の切り取り、Pele との連携、AI ファースト（会話で作る）。

MVP に「書く」と「貯めて使い回す」の両方を入れるのは、差別化が「貯めて使い回す」にあり、書くだけでは obsidian-mermaid-gui と同じになるから。

### Pele を MVP で使わず後回しにする理由

- Obsidian の中で動く見込みは高い（ブラウザで動く、通信なし、依存なし、MIT の npm パッケージ）。ただ、標準の描画がすでに Pele なのかが分からない。分からないまま足すと、描画が二重になったり見た目がずれたりする。
- MVP の価値（記法を書かずに作る、部品として貯めて使い回す）は、標準の描画だけで出せる。
- Pele を足すと、標準の描画を置き換えるか、プレビューだけに使うかという、オーナーが決めることが増える。MVP の前に決める必要はない。

そのかわり、後で Pele の表現に広げるときに作り直しにならないよう、次の節の設計を MVP から守る。

### Pele に広げる余地を残す設計

オーナーの狙いは「Pele で広がった Mermaid の表現を、手書きせずに使えるようにする」こと。MVP のフローチャート 1 種類は最初の定義であって上限ではない。

- **図の種類・部品・記法は定義データとして持つ。** 図の種類ごとに「選べる部品（ノードの形、矢印の種類、向きなど）」と「その部品が Mermaid でどう書かれるか」を定義にまとめ、GUI のコードに記法の文字列を埋め込まない。図の種類を足すのは、定義を 1 つ足すことにする。
- **GUI → Mermaid テキストの生成は 1 か所に寄せる。** GUI は定義に沿った中間の形（図の種類と部品の並び）を作り、Mermaid テキストに直すのは `src/core/` の生成関数 1 つだけ。単体テストはここに集める。
- **描画エンジンは差し替えられる境界の向こうに置く。** プレビューで図を描く所は「Mermaid テキストを受けて SVG か要素を返す」1 つの口にする。口は非同期（Obsidian 標準の描画が非同期のため。同期の Pele もそのまま包める）にし、新しい描画が始まったら古い結果は捨てる。`MarkdownRenderer` を使うときは描画ごとに `Component` を作り、捨てるときとモーダルを閉じるときに `unload` する。MVP は Obsidian 標準（`MarkdownRenderer` か `loadMermaid`）をつなぐ。Pele は同じ口に後からつなぐ。
- **保存するのは Mermaid テキストだけ。** どのエンジンで描いても、ノートに残るのは普通の ```mermaid ブロック。

将来の定義として足す候補：Pele の examples にある図の種類は、どれも上流の Mermaid の diagrams フォルダに同じ名前がある（[mermaid-js/mermaid](https://github.com/mermaid-js/mermaid/tree/develop/packages/mermaid/src/diagrams)、最新は 12.x。確かめたのは種類の名前で、記法の細部は未確認）。ただし Obsidian に同梱の Mermaid は古く、描けない種類がある。

- 同梱の Mermaid では描けないと分かっている物：レーダー（`radar-beta`）、ツリーマップ（`treemap-beta`）、ベン図（`venn-beta`）。出典：[obsidian-mermaid-gui の README](https://github.com/noriyuki-lim/obsidian-mermaid-gui)
- 同梱の Mermaid にあるか未確認（上流で新しく入った物）：Agentflow、Cynefin、イベントモデリング、石川（特性要因図）、レールロード、スイムレーン、ツリー表示、ユースケース、ワードリーマップ。

これらは「Pele を描画の口につないだあとに足す定義」の候補にする。

## 受入条件（0.1.0）

コマンド名は仮。コマンド ID はリリース前に確定する。

- **Insert Mermaid diagram (GUI)**
  - ノートを開いてコマンドを実行すると、モーダルが開く。フローチャートの向きとノード・矢印を、記法を打たずに選べる。
  - 選ぶたびに、モーダルの中のプレビューに図が出る（描画の口を通し、MVP は Obsidian 標準で描く）。
  - 「挿入」を押すと、モーダルを開いたときのノートのカーソル位置に ```mermaid ブロックが入り、Obsidian 標準の描画で図として見える。
  - 「キャンセル」・Esc・× のどれで閉じても、ノートは 1 文字も変わらない。
- **Extract Mermaid block to note**
  - カーソルを ```mermaid ブロックの中に置いて実行すると、そのブロックだけが入った部品ノートができる。
  - 元の場所は部品ノートへの埋め込み（頭に `!` が付いたリンク）に置き換わり、読み取りビューと Live Preview で、埋め込みの中に同じ図が描かれる。リンクは Obsidian のリンクの設定に従って作り（`fileManager.generateMarkdownLink` の結果の頭に `!`）、同じ名前のノートが別のフォルダにあっても取り違えない。
  - 名前の付け方はオーナーが決める（下の「未確認」）。どの規則になっても、次は守る。同じ名前の部品ノートがすでにあるときは上書きしない（利用者が入力した名前なら聞き直し、自動で付けた名前なら番号を足す）。どの OS でもファイル名に使えない文字（`\ / : * ? " < > |`）とリンクを壊す文字（`# ^ [ ]`）は置き換え、Windows の予約名（`CON` など）、先頭の `.`、末尾の `.` と空白も避ける。名前が空になるときは `Mermaid part` に番号を付ける。同じ名前かどうかは大文字と小文字を区別せずに見る。
  - 扱うのは、Obsidian がノートの最上位の Mermaid の図として描いているブロックだけ（` ``` ` だけでなく `~~~` や 4 つ以上のバッククォートのフェンスも、開始と同じ記号・同じ長さ以上の行で閉じる）。置き換える直前に、今のエディタのテキストでフェンスの開始と終了の行を確かめ直す（`metadataCache` は編集より遅れることがあるため）。コールアウト・引用・リストの中のブロック、別のコードブロックの中に書かれた ```mermaid の例では、何も変えずに理由を知らせる。
  - 順番は「部品ノートを作る → 置き換える直前に、同じファイルで同じブロックの本文がまだあるかを同期で確かめ直す → 置き換える」。確かめ直しが合わなければ置き換えず、作った部品ノートを消して知らせる（元のノートは変えない）。
  - ブロックの外で実行すると、何も変えずに理由を知らせる。
- **Insert Mermaid block from library**
  - 実行すると部品ノートの一覧が出て、選ぶとカーソル位置に埋め込みリンクが入る。一覧に出るのは部品ノートだけ（何を部品ノートとみなすかは、置き場の規則と一緒にオーナーが決める。決まったらここに書く）。
  - 部品ノートを直すと、埋め込んだ全部の場所の図が変わる。

次の細部は、それぞれのコマンドの実装チケットで受入条件に足す：カーソルが行の途中やコードブロック・コールアウトの中にあるときの挿入、モーダルを開いている間にノートが変わったときの挿入位置、閉じていない ```mermaid フェンス、ファイル名の長さの上限と Unicode の正規化（NFC）、部品ノートの中での切り出しと自分自身の埋め込み。

切り出しと部品ノートの一覧は、部品ノートの置き場・名前の規則・見分け方（保存形式）がオーナーに決まるまで実装しない。決まったら、上の受入条件に具体的な規則を書き足す。

smoke の `COMMAND_IDS`（`e2e/specs/smoke.spec.ts`）は今はサンプルの `greet` / `count-selected-words` のまま。MVP のコマンドを実装する PR で差し替える。

## マイルストーン

| 版 | 中身 | 出す前の条件 |
| --- | --- | --- |
| 0.1.0（版番号は「未確認」の「版の上げ方」で確定） | GUI でフローチャートを挿入、ブロックを部品ノートに切り出す、部品ノートを埋め込む | オーナーが部品ノートの保存形式を決めている。部品ノートの埋め込みで Mermaid が描かれることを、実装の前に実機で確かめてある（切り出しと埋め込みの前提）。`npm run check` と実機 E2E が PASS |
| 0.2.0 | Canvas への移植、既存ブロックの GUI 編集、図の種類を増やす | `npm run check` と実機 E2E が PASS |
| 後回し | Excalidraw への移植、図の一部の切り取り、Pele との連携、AI ファースト | 着手する前に範囲を決め直す |

## やらないこと

- Mermaid の描画エンジンを自分で作らない（Obsidian 標準か Pele を使う）。
- Obsidian 標準の Mermaid 描画を、既定で置き換えない。
- 部品を独自形式のファイルや隠しデータベースに閉じ込めない。部品は普通の Markdown ノート。
- Vault の外に書き込まない（今の範囲に、Vault の外へ書く機能は無い）。
- クラウドや AI サービスに頼る機能を既定で入れない（入れるときは明示の opt-in）。
- obsidian-mermaid-gui と同じ「全図種の GUI 編集」を MVP で追いかけない。

## 未確認（開発マスター／オーナーに確認する項目）

調べても分からなかった事実：

- Obsidian 標準の ```mermaid の描画が、すでに Pele か。同梱の Mermaid はローカルに入っているか（通信なしか）。
- Pele 経由なら、同梱の Mermaid では描けない図の種類（レーダー、ベン図など）をノートの中で描けるか。
- 部品ノートの埋め込み（`![[…]]` と、Markdown リンクの設定のときの `![](….md)` の両方）で、Mermaid がノートの中と同じように描かれるか（実機で確かめる）。
- Canvas の file ノードに `.md` の部品ノートを置いたとき、Mermaid が描かれるか（実機で確かめる）。
- Excalidraw の `addMermaid` で、どの図の種類が編集できる図形になり、どれが画像になるか。
- 版の上げ方：`manifest.json` はまだ一度もリリースしていない 0.1.0。`docs/harness.md` のリリース手順（`npm version patch`）のままだと最初のリリースが 0.1.1 になる。最初のリリースの PR で、harness.md と合わせて決める。

オーナーに聞きたいこと（⭐ は推奨の強さ）：

- **部品を普通の Markdown ノートとして保存すること自体**（開発マスターがオーナーの「メモとして切り分けられる」から読んだ推奨。AGENTS.md の約束にも入れた）
  - ⭐⭐⭐⭐⭐ 普通の Markdown ノート（```mermaid ブロック入り）。理由：プラグインを外しても読め、Canvas や検索などの Obsidian の機能がそのまま効く。
  - ⭐ 専用の形式（JSON など）にまとめる。理由：部品の情報を多く持てるが、プラグインを外すと読めない。
- **部品ノートの置き場・名前・見分け方**（保存形式なので、決まるまで切り出しは実装しない）
  - ⭐⭐⭐⭐ 設定で決めたフォルダ（既定 `Mermaid/`）に置き、名前は利用者が切り出すときに入力（既定は図の最初のノード名）。そのフォルダにあるノートを部品とみなす。理由：フォルダを見れば部品が一覧でき、プラグインを外しても分かる。
  - ⭐⭐⭐ 置き場は自由、frontmatter（例：`mermaid-part: true`）で見分ける。理由：好きな所に置けるが、ノートに独自の印が残る。
  - ⭐⭐ 元のノートの隣に置く。理由：元との関係は分かりやすいが、部品が Vault 中に散らばり「貯める」感じが出にくい。
- **Pele をどう使うか**（どれを選んでも、標準の描画を変えるときは設定の opt-in にする。AGENTS.md の約束）
  - ⭐⭐⭐⭐ 先に、標準の描画がすでに Pele かを確かめてから決める。理由：標準が Pele なら、何もしなくても Pele の表現がノートで描け、下の 2 つは要らない。
  - ⭐⭐⭐ 設定で opt-in すると、プレビューとノートの両方を Pele で描く。理由：Pele の表現がプレビューとノートで同じに見えるが、標準の描画との二重持ちになる。
  - ⭐⭐ GUI のプレビューだけに使い、ノートの描画は標準のまま。理由：標準を変えずに済むが、Pele は配置と見た目が違い、同梱の Mermaid で描けない種類もあるので、プレビューとノートの見た目がずれる。
  - ⭐⭐ 使わない。理由：作る物は減るが、オーナーの狙い（Pele の表現を手書きせずに使う）から遠のく。
- **MVP の図の種類**
  - ⭐⭐⭐⭐ フローチャートだけ。理由：定義データの形を 1 種類で固め、2 種類目は定義を足すだけで済むか確かめられる。
  - ⭐⭐⭐ フローチャートとシーケンス図。理由：よく使う 2 種類が揃うが、MVP が遅れる。
- **obsidian-mermaid-gui との関係**
  - ⭐⭐⭐⭐ 「書く」は最小限にして、「貯めて使い回す」に力を寄せる。obsidian-mermaid-gui で作ったブロックもそのまま切り出せる。理由：違いが出るのはここで、書く側は先行のプラグインが約 18 種類を持つ。
  - ⭐⭐⭐ 「書く」も本格的に作る。理由：Pele の表現を GUI で選べることがオーナーの最初の狙いだが、先行と同じ所に時間を使う。
