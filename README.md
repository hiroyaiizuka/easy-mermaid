# Easy Mermaid

Build Mermaid diagrams from a GUI and reuse them like building blocks.

Easy Mermaid is an Obsidian plugin. Pick shapes and arrows in a form, watch the diagram redraw next to the form (above it in narrow windows) as you go, and insert it into your note as a plain ```mermaid block. Extract a top-level block (not one inside a quote, callout, list or comment) into its own note, then embed it anywhere from a library of parts, or send it to a Canvas or an Excalidraw drawing (Excalidraw and Excalidraw Extras required). A Canvas file node and an Excalidraw embed follow edits to the part; a Canvas text node and Excalidraw shapes are copies. Your notes stay plain Markdown: the plugin ships no renderer of its own (Obsidian draws the diagrams), and its code makes no network requests. On desktop, an opt-in setting lets it run your local Claude Code, which talks to Anthropic on its own.

---

Obsidian で、Mermaid 記法を書かずに GUI で図を作り、作った図をレゴブロックのように貯めて使い回せるようにするプラグインです。

- 記法を覚えなくても、形・矢印・ラベルを選ぶだけで図ができます。
- 図を組む間、図が入力欄と並んで見えていて、変えるたびに描き直されます（幅 900px 未満のウィンドウでは図が上に出ます）。図を見ながら調整できます。
- 作った図は部品ノートとして切り出して貯められ、別のノートに何度でも埋め込めます。部品を直すと、埋め込んだ全部の場所の図が変わります。
- 部品は Canvas や Excalidraw の図面にも置けます（Excalidraw に送るには Excalidraw と Excalidraw Extras が要ります）。

## 必要な物

- Obsidian 1.15.0 以上。自動の実機テストで確かめているのは Linux のデスクトップ版の 1.15.1 です（macOS・Windows・1.15.0・モバイルは、まだ自動では確かめていません）。
- 図を描くのは Obsidian 標準の Mermaid 描画です（1.15 以降は Pele）。プラグインは描画エンジンを同梱しません。
- このプラグインのコードは通信しません。部品ノートは Vault の中の普通の Markdown ノートとして保存します。設定「Use local Claude Code」をオンにしたときだけ、手元の Claude Code（外部のプログラム）を実行します（通信するのは Claude Code です。「AI で作る」）。

## できること

コマンドパレット（Cmd/Ctrl+P）から使います。どれもノートをエディタで開いているときに出ます。

| コマンド | 何をするか |
| --- | --- |
| **Insert Mermaid diagram** | モーダルで図を組み、カーソル位置に ```mermaid ブロックを入れます。図の種類は Flowchart・Sequence diagram・State diagram・Mind map の 4 種。開いた直後から種類ごとの小さな見本が入っていて、それを直して作れます（見本のままなら、種類を替えると確認なしでその種類の見本に替わります）。ノードの欄の見出し（フローチャートでは Nodes、ほかの種類では Participants・States・Topics）の横の「Clear」で空から始められます（手を入れた図を消すときは確かめます）。左でノードや矢印を足すと、右の図がすぐ描き直されます（幅 900px 未満のウィンドウでは、図が入力欄の上に出ます。低いウィンドウでのふるまいは「分かっている制限」）。書かれるコードは「Mermaid code」を開くと読めます。 |
| **Edit Mermaid block in GUI** | カーソルのある ```mermaid ブロックを、同じモーダルで開き直して直します。「Save」でそのブロックだけが置き換わります。開けるのは、このプラグインが書く形のままのブロックだけです（手で書き換えると、記号の書き方が 1 つ違うだけでも開けなくなることがあります）。手書きのブロックは開かず、そう知らせます。 |
| **Extract Mermaid block to note** | カーソルのある ```mermaid ブロックを、部品ノート（設定「Parts folder」のフォルダの `<名前>.md`。既定は `Mermaid/<名前>.md`。本文はそのブロックだけ）に切り出し、元の場所はその部品ノートの埋め込み（同じ名前のノートがほかに無ければ `![[<名前>]]`。リンクの形は Obsidian の「ファイルとリンク」の設定に従います）に置き換えます。同じ名前の部品があれば上書きせずに聞き直します。 |
| **Insert Mermaid block from library** | 部品ノートの一覧（新しく更新した順）から部品を選ぶと、続けて何をするかを選べます。「Insert here」でカーソル位置に埋め込みを入れ、「Send to canvas」「Send to Excalidraw」で下の 2 つのコマンドと同じ選択に進みます。 |
| **Send Mermaid block to canvas** | カーソルのある ```mermaid ブロックを Canvas に置きます。送り先は開いている Canvas・Vault の `.canvas`・「New canvas next to this note」（ノートの隣に `<ノート名>.canvas`）から選び、既存のノードの右隣に置きます。既定は部品ノートを指す File node で、部品を直すと Canvas の図も変わります（部品でないブロックは、先に部品ノートに切り出します）。Text node を選ぶと Mermaid の写しを置きます（部品を直しても変わりません）。 |
| **Send Mermaid block to Excalidraw** | カーソルのある ```mermaid ブロックを Excalidraw の図面に置きます。[Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin) と [Excalidraw Extras](https://github.com/zsviczian/obsidian-excalidraw-extras) を入れて有効にしておく必要があります（無ければ何も変えずにそう知らせます）。部品でないブロックは、先に部品ノートに切り出します（元の場所は埋め込みに替わります）。送り先は開いている図面・Vault の図面・「New drawing next to this note」（ノートの隣に `<ノート名>.excalidraw.md`）から選び、既存の要素の右隣に置きます。Shapes は Excalidraw の図形にして置き、手で直せますが写しです（部品を直しても変わりません。マインドマップなど一部の種類は画像 1 枚になります）。Embed は部品ノートの埋め込みで、部品を直すと図面の中の図も変わります。 |
| **Copy AI prompt** | 図の種類を選ぶと、AI（ブラウザのチャットなど）に渡す依頼文（英語）をクリップボードにコピーします。依頼文には、その種類で GUI が書く形・見本・Diagram JSON の形が入っていて、最後の「Describe the diagram you want:」の後に欲しい図を書いて AI に送ります。ノートは変わりません。クリップボードに書けないときは、依頼文を見せる画面が開き、手でコピーできます。 |
| **Paste diagram from AI** | AI の答え（```mermaid ブロック・Mermaid の文・Diagram JSON。前後の説明文は落とします）を貼り、「Open in GUI」で開きます。GUI が書く形なら、いつもの Insert のモーダルで図を見ながら直してから入れます。GUI の形でない Mermaid は「Preview only」の印と描画が出て、そのまま入れる（Insert）か部品ノートにする（Save as part）ことができますが、GUI では直せません。クリップボードの文字は、開いたときに欄に入れておきます。 |
| **Ask Claude Code for a diagram** | 設定「Use local Claude Code」をオンにしたとき（デスクトップ版だけ）に出ます。図の種類を選び、欲しい図を書いて「Ask」を押すと、手元の Claude Code に Copy AI prompt と同じ依頼文を渡して図を作らせます。待っている間は経過秒と「Cancel」が出ます（2 分で止めます）。答えは Paste diagram from AI と同じく、GUI で開ければいつもの Insert のモーダルで、開けなければ「Preview only」で見てから入れます。失敗したら理由と「Copy prompt instead」（依頼文をコピーして、チャットの AI に渡す）が出ます。 |

## AI で作る

AI に図を作らせる道は 3 つあります。どれも、プラグイン自身は AI と通信しません。

### エージェントで作る

Claude Code などのエージェントに、部品ノートを書かせられます。エージェントは、このリポジトリのスキル [`skills/easy-mermaid/SKILL.md`](skills/easy-mermaid/SKILL.md) を読み、GUI が書く形の Mermaid を部品フォルダに書きます。書く前と後に、検証コマンド `node scripts/check-part.mjs` で GUI で開けるかを確かめます（開けなければ、どの行を直すかを返します）。書かれた部品は、ほかの部品と同じく一覧・埋め込み・Canvas と Excalidraw に送る・「Edit Mermaid block in GUI」で扱えます。

- スキルと検証コマンドは Release には入っていません。入れているプラグインと同じ版のタグで、このリポジトリを clone し、`npm ci` してから使います（手順はスキルの 1）。
- プラグインと検証コマンドは通信しません。通信するのは、最初の準備（clone と `npm ci`）だけです。エージェントが Vault に書くのは新しい部品ノートだけです。

### チャットの AI で作る（Obsidian の中でコピーと貼り戻し）

エージェントを使わなくても、ブラウザのチャットなどの AI に図を作らせられます。

1. ノートを開き、図を入れたい所にカーソルを置いて、**Copy AI prompt** を実行し、図の種類を選ぶ。依頼文がクリップボードにコピーされます。
2. AI のチャットに貼り、最後の「Describe the diagram you want:」の後に欲しい図を書いて送る。
3. AI の答えをコピーし、Obsidian に戻って **Paste diagram from AI** を実行する。答えは欄に入っているので（入っていなければ貼る）、「Open in GUI」を押す。
4. Insert のモーダルで図を見ながら直し、「Insert」で入れる。GUI の形でない答えは「Preview only」になり、そのまま入れるか、部品ノートにできます。

- プラグインは AI と通信しません。AI に送るのも、答えを持ち帰るのも、利用者のコピーと貼り付けです。
- クリップボードを使うのはこの 2 つのコマンドだけです（Copy AI prompt が依頼文を書き、Paste diagram from AI が開いたときに読んで欄に入れます）。
- AI の答えは、必ずモーダルで図を見てからノートに入ります。

### 手元の Claude Code に頼む（Ask Claude Code for a diagram）

[Claude Code](https://claude.com/claude-code) を入れているなら、コピーと貼り戻しの代わりに、ボタン 1 つで頼めます。デスクトップ版の Obsidian だけで、既定ではオフです。

1. 設定 → Easy Mermaid → **Use local Claude Code** をオンにする。コマンドパレットに **Ask Claude Code for a diagram** が出ます（オフにすると消えます）。
2. ノートの図を入れたい所にカーソルを置いて実行し、図の種類を選び、欲しい図を書いて「Ask」を押す。
3. 答えが GUI で開ければ、いつもの Insert のモーダルで直してから「Insert」。GUI の形でなければ「Preview only」で、そのまま入れるか部品ノートにできます。

オンにする前に知っておいてほしいこと：

- **プラグイン自身は通信しません。** プラグインは、あなたのパソコンの Claude Code（外部のプログラム）を実行するだけです。
- **Claude Code が Anthropic に送ります。** 送るのは、Copy AI prompt と同じ依頼文（図の書き方の説明と見本）と、あなたが書いた言葉だけです。
- **あなたの Claude の契約の使用量を使います**（Claude Code にログインしているアカウント・プラン）。答えの Notice に出る金額は Claude Code が報告する数字で、サブスクのプランでは請求額ではありません。
- **Vault の中身は送りません。** Claude Code は空の一時フォルダで動き、道具（ファイルの読み書き・シェル）は全部切ってあります。
- **外部のプログラム（Claude Code）を実行します。** 実行するのは、下の 1 行だけです（依頼文は標準入力で渡します）。Claude Code の hooks・MCP サーバー・設定ファイルは読ませず、会話も残しません。

```sh
claude -p --output-format json --tools "" --strict-mcp-config --permission-prompts none --no-session-persistence --setting-sources "" --settings '{"disableAllHooks":true}'
```

- claude の場所は、設定 **Claude Code path** が空なら自動で探します（ログインシェルの `command -v claude` → `~/.local/bin`・`/opt/homebrew/bin`・`/usr/local/bin`・`~/.npm-global/bin`・`~/.claude/local` の順）。見つからなければ「Claude Code was not found. …」と出るので、場所を設定に書いてください。
- 答えを待つのは 2 分までです。「Cancel」・モーダルを閉じる・プラグインを止める、でも Claude Code を止めます。

## 設定

| 設定 | 既定 | 何に効くか |
| --- | --- | --- |
| Default direction | Top to bottom | 向きのある図（Flowchart・State diagram）を新しく作るときの最初の向き。 |
| Parts folder | `Mermaid` | 部品ノートを保存するフォルダ。このフォルダ（とその下のフォルダ）のノートが一覧に出ます。 |
| Use local Claude Code | オフ | オンにすると、コマンド「Ask Claude Code for a diagram」が出ます（デスクトップ版だけ）。手元の Claude Code を実行します（「AI で作る」の「手元の Claude Code に頼む」）。 |
| Claude Code path | 空（自動で探す） | claude の場所。自動で見つからないときに書きます。Use local Claude Code がオンのときだけ出ます。 |

## 入れ方

手で入れます（コミュニティプラグインの一覧には出していません）。

1. [GitHub Releases](https://github.com/hiroyaiizuka/easy-mermaid/releases) の最新版から `main.js`・`manifest.json`・`styles.css` をダウンロードする。
2. Vault の `.obsidian/plugins/easy-mermaid/` フォルダを作り、3 つのファイルを置く。
3. Obsidian の設定 → コミュニティプラグインで、制限モードがオンならオフにし（ボタンの名前は Obsidian の版で違い、「コミュニティプラグインを有効化」などと出ます）、インストール済みの一覧で Easy Mermaid を有効にする（一覧に出なければ、再読み込みのボタンを押す）。

[BRAT](https://github.com/TfTHacker/obsidian42-brat) を使っているなら、`hiroyaiizuka/easy-mermaid` を足しても入れられます。

## 分かっている制限（0.2.0）

- ラベルの欄は 1 行で、改行は書けません。
- Ask Claude Code for a diagram は macOS でだけ確かめています。Windows では npm 版の Claude Code（`claude.cmd`）を起こせず、動かない見込みです。
- State diagram の Choice は Mermaid の記法がラベルを持たないので、欄に入れたラベルはブロックに書かれず、開き直すと空になります。
- 手書きの Mermaid（ほかのツールで作った物や、GUI で作ったあと行を足すなど形を崩した物、ラベルに改行 `<br>` を手で入れた物を含む）は GUI で開けません。コードはそのまま残ります。
- 線の行の始点・終点のドロップダウンは、長い名前を「…」で切って見せます（どこで切れるかはウィンドウの幅と文字で変わります）。開いた選択肢では全部読めます。
- Excalidraw への移植で確かめているのは Excalidraw 2.29.4・Excalidraw Extras 0.2.1 の組み合わせです。Shapes は Excalidraw と Extras の版の組み合わせに縛られ、合わない版では失敗を知らせます。
- Excalidraw の Embed の枠は決まった大きさ（460×480。左右の向きのフローチャートなどは 640×360）で、図に合わせて自動では縮みません。
- Obsidian の版によって、開いている Canvas に足せないときは「Close it and try again.」と知らせます（Canvas を閉じてからもう一度送ると、ファイルに書き足します）。
- 引用・コールアウト・リストの中のブロックと、`%%` コメントの中のブロックは、切り出しと開き直しの対象外です。
- とても大きなノートで、ノートの構造を読むのに 1 秒を超えると、元のノートを変えずに通知を出して止まります（切り出しの途中で起きたときは、作りかけの部品ノートを、Obsidian の「削除したファイル」の設定に従って消します）。「Insert」や「Save」を押したときに起きた場合は、モーダルが開いたまま残り、組んだ図は消えません。どのくらいの大きさで起こるかは、まだ測っていません。
- 高さ 560px 未満のウィンドウでも、図とボタンは動かず入力欄だけがスクロールします（1 列のときは図と入力欄が高さを半分ずつ分けます）。図の枠・入力欄 1 行・ボタンも入りきらないほど低いとき（1 列で高さ 400px 前後より下が目安。2 列でもさらに低ければ同じ）だけは、入力欄とボタンに届くよう中身ごとスクロールし、図が画面の外に出ることがあります。

## 開発

```sh
npm install
npm run dev        # ビルドを監視して main.js を作り直す
npm run check      # lint → typecheck → 単体テスト → build → review:obsidian
npm run test:e2e   # 本物の Obsidian で E2E（Linux / CI 向け）
```

## ライセンス

MIT
