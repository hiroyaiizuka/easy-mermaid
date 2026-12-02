# ハーネスと検証手順

## テストの層

| 層 | コマンド | どこで回るか | 何を見るか |
| --- | --- | --- | --- |
| 整形 | （自動） | Claude の編集後フック、pre-commit | `eslint --fix`（`@stylistic` の整形ルール） |
| lint | `npm run lint` | pre-commit（ステージ分）、CI | Obsidian 推奨ルール＋整形 |
| 型 | `npm run typecheck` | CI | `src/`・`tests/`・`e2e/`・`cli/`（検証コマンドの起動器 `scripts/check-part.mjs` も） |
| 単体 | `npm test` | CI | vitest。`obsidian` は `tests/obsidian-stub.ts` に差し替え |
| 審査の再現 | `npm run review:obsidian` | CI、リリース前 | Obsidian の自動審査（manifest・LICENSE・依存・CSS） |
| 実機 E2E | `npm run test:e2e` | CI（e2e ジョブ）、クラウドのセッション | 本物の Obsidian 1.15.1 で起動・コマンド・設定、コマンド（図の挿入・開き直し・切り出し・部品一覧・Canvas と Excalidraw に送る）、埋め込み・Canvas・Excalidraw の Mermaid の描画、Markdown パーサーの印の記録 |

`npm run check` は上から「審査の再現」までを順に回す。

## 実機 E2E

手順は `.claude/skills/obsidian-e2e-tester/SKILL.md`。Linux x64 だけで動く。手元の Mac では回さず、ブランチを push して CI（e2e ジョブ）の結果で確かめる。

- 起動する Obsidian は、いつも専用の HOME（`os.tmpdir()` の下の `em-e2e-home-*`。ソケットのパスの長さの上限に収めるため、テストの出力の下には置かない。テストが終わると消す）と専用の `--user-data-dir`（`run/config`）を持つ。本物の HOME を使う選択肢は無い。`e2e/obsidian/launch-plan.ts` の `planLaunch` が、`HOME`・`USERPROFILE`・`XDG_CONFIG_HOME`・`XDG_DATA_HOME`・`XDG_CACHE_HOME`・`XDG_STATE_HOME`・`APPDATA`・`LOCALAPPDATA` を専用の HOME の下に向け、HOME が無い・相対パス・本物の HOME・その上のフォルダなら、起動せずに理由を投げる（`tests/launch-plan.test.ts`）。ランナーの環境変数は、プログラム・画面・言語に要る物（`PATH`・`DISPLAY`・`XAUTHORITY`・`LANG`・`LC_*` など。一覧は `launch-plan.ts` の `INHERITED`）だけを渡し、ほかの物（D-Bus のセッション、`CLAUDE_CONFIG_DIR`、`SSH_AUTH_SOCK` など）は渡さない。`--user-data-dir` も、相対パス・本物の HOME かその上・オーナーの Obsidian の設定のフォルダ（`~/.config/obsidian` など）なら拒む。`smoke.spec.ts` は、起動した Obsidian の中から見た HOME が専用の HOME で、ランナーの HOME と違うことを確かめる。
- macOS と Windows では、`PLUGIN_E2E_ALLOW_LOCAL_DISPLAY=1` が無ければ起動を拒む（`global-setup.ts` と `planLaunch` の両方）。付けるのは、誰もその機械を使っていないときだけ。外れるのはこの拒否だけで、スイート（`global-setup.ts`）は今も固定した Linux x64 の AppImage を要るので、Mac ではその先で止まる。Linux のデスクトップや WSLg では拒否しないので、画面に出る（手元で回すなら `xvfb-run -a` を付ける）。
- なぜ：2026-11-29、E2E が起動した Obsidian が本物の HOME を使い、起動のたびに `~/.obsidian-cli.sock` を作り直し、終わるときに消していた。オーナーの Obsidian はソケットを起動時にしか作らないので、オーナーの Obsidian CLI が切れ、それを使うビジネス側の bot が 11/28 23:30 と 11/29 8:40 の 2 回止まった。テストの Obsidian のウィンドウもオーナーの画面に出て、作業の邪魔をしていた。開発よりビジネスが優先なので、手元の実機起動そのものを既定で止めた。
- 今後の選択肢（未確認・この形では作っていない）：Mac でも Linux と同じに回すなら、Docker の中で xvfb を立てて Linux の AppImage を動かす（画面にもオーナーの HOME にも届かない）。許可して Mac で回すときにウィンドウを前に出さないよう `--window-position=-32000,-32000` と `--window-size=1280,800` を渡す案は、Obsidian（Electron）が Chromium のこの引数でウィンドウの位置を変えるかを確かめていない（Electron の `BrowserWindow` はアプリが位置を決めるので、効かない見込みが高い）。

### E2E ケース一覧

| spec | 確かめること |
| --- | --- |
| `smoke.spec.ts` | 読み込まれる・コマンドが登録される・設定が開く。起動した Obsidian の中から見た HOME（`process.env.HOME` と `os.homedir()`）が専用の HOME で、ランナーの HOME と違う |
| `insert-diagram.spec.ts` | `Insert Mermaid diagram`：見本を「Clear」で消してから 4 種（フローチャート、「Direction」の行が無いシーケンス図、始点・終点の `[*]` がある状態遷移図、話題の木のマインドマップ）をモーダルで組むと、プレビューに図が出て、挿入するとカーソル位置（行の途中なら空行で挟む）に ```mermaid ブロックが入り、閲覧モードで描かれる。マインドマップの話題を消すと下の話題ごと消える。ノードが 0 個なら挿入できない。触った図で種類を替えると確認が出る。ラベルを変えるとプレビューの図の文字が変わる。ウィンドウ 1280×800 で 3 ノード 3 リンクでも、図と Insert がスクロールなしで見える。高さ 560px 未満（1000×480・1000×420・760×480・760×420）では、入力欄を上から下までスクロールしても、コードを開いても、図と Insert が画面の中で隠れず、図の枠は 120px 以上、入力欄は 1 行以上見え、モーダルとその中身ははみ出さない。10 ノードの縦の図も、枠の中でスクロールせずに収まる。挿入の位置：リスト項目の中ならリストを続け、コードブロック・frontmatter などの中ならその後ろ（コールアウトの中ならコールアウトに残す）、開いている間にノートが変わっても同じ段落の後ろ、カーソルが閉じない HTML の要素の中にあって、その上の、カーソルから離れた所に入れたら Notice で知らせる。キャンセル・Esc・× で閉じるとノートは変わらない。エディタが無いとコマンドは出ない |
| `sample-diagram.spec.ts` | ウィンドウ 1280×800 で `Insert Mermaid diagram` を開くと、4 種（フローチャートは開いた直後、ほかは触らずに種類を替えた直後。確認は出ない）それぞれの見本がラベルの欄に入り、プレビューに見本の図（ラベルの文字）が出る。開いた直後と編集モードで、題・最初の行（Diagram type）・そのドロップダウンのフォーカスの枠（3px）がモーダルと左の列のスクロール枠の内側にあり、欠けない（`scrollTop` は 0）。見本のまま Insert すると見本のブロックが入り、閲覧モードで描かれる。向きだけ変えた見本も確認なしで替わり、向きを引き継ぐ。ラベルを 1 つ変えてから替えると確認が出て、元に戻せば出ない。見本のままの「Clear」は確認なしで空になり（触った図では確認が出て、Keep editing なら残る）、プレビューは「Add a node to see a preview.」、Insert と Clear は押せず、次のノードは `Node 1`。1280×800・1000×480・760×480 で、見本の線の行の始点と終点（Start・Do something・Done）が省略記号なしで収まる（表示の文字の幅 ≦ ドロップダウンの中の幅）。スクリーンショットを `e2e-results/screenshots/`（01〜08）に撮り、CI は緑のときもスクリーンショットだけを `e2e-results` の artifact に上げる（落ちたときは今までどおり `e2e-results/` 全体） |
| `edit-block.spec.ts` | `Edit Mermaid block in GUI`：GUI で挿入したフローチャートと、GUI が書く形の 4 種のブロックを開き直すと、モーダルが同じ中身（種類・ラベル・畳んだコード）で開き、プレビューに同じ図が出る。ラベルを変えて「Save」すると、そのブロックだけが置き換わり（前後の文は不変）、閲覧モードで描かれる。キャンセル・Esc・× ではノートは変わらない。手書きのブロック・手で 1 行足したブロック・ブロックの外・引用の中・閉じていないブロックでは、ノートを変えずに理由を知らせる。開いている間にブロックが変わったら（消されたときも）、置き換えずに知らせる。上に行が足されても同じブロックに保存する。`~~~` のフェンス・空行・フェンスの行・閉じるフェンスの上のカーソルを保つ |
| `parts.spec.ts` | `Extract Mermaid block to note`：カーソルのある ```mermaid ブロックが、入力した名前の `Mermaid/<名前>.md`（本文はブロックだけ）になり、元の場所が `![[<名前>]]` に置き換わって、閲覧モードの埋め込みの中に図が描かれる。既定の名前は最初のノードのラベル。ブロックの外・コールアウトの中のブロック・`%%` コメントの中の例では、理由の Notice を出してノートを変えない。同じ名前（大文字と小文字は区別しない）の部品ノートがあれば上書きせずに聞き直す。`Insert Mermaid block from library`：一覧から選ぶとカーソル位置に埋め込みが独立した段落として入り、描かれる。部品ノートを直すと埋め込み先の図が変わる。閉じない HTML の要素の中から離れた所に入れたら、どこに入れたかを Notice で知らせる。部品が 0 件なら空の一覧を出し、何も入れない |
| `send-to-canvas.spec.ts` | `Send Mermaid block to canvas`：部品でない GUI 製のブロックは名前を聞いて切り出してから送り、「New canvas next to this note」で `Host.canvas` に file ノード（`(0, 0)`・400×300・16 桁の id）が入り、ノートは `![[部品]]` になり、Canvas を開くと図が描かれる。部品フォルダのノートからは名前を聞かずに送り先から始まる。部品一覧で部品を選んで「Send to canvas」で既存の Canvas に送ると、既存のノードの右隣に足され、既存のノード・辺・知らないキーは変わらない。text ノードは写しの Notice が出て、部品を直しても変わらず、file ノードは変わる。開いている Canvas には view の内部 API で置き、画面に出て、ファイルにも保存される。ブロックの外・コールアウトの中・閉じていないブロックでは理由の Notice だけで、ノート・Canvas・部品は変わらない。送り先の選択を閉じると、切り出しは残り Canvas はできない。Canvas に置いた直後を `e2e-results/screenshots/canvas-01-file-node.png`・`canvas-02-file-and-text.png`（1280×800）に撮る |
| `send-to-excalidraw.spec.ts` | `Send Mermaid block to Excalidraw`（Vault に固定した版の Excalidraw と Extras を入れる。下の「CI の Vault に Excalidraw と Extras を入れる」）：Excalidraw の無い Vault では、コマンドも部品一覧の「Send to Excalidraw」も「Install and enable Excalidraw and Excalidraw Extras」の Notice だけで、名前も聞かず、ノート・部品・図面は変わらない。部品でない GUI 製のブロックは名前を聞いて切り出し、「New drawing next to this note」で `Host.excalidraw.md` ができ、形の選択の先頭は既定の Shapes。フローチャートが矩形・菱形・矢印・文字になり（要素数 > 1）、写しの Notice が出て、図面に保存され、部品を直しても文字は Done のまま。Embed は `embeddable` 1 つ（`(0, 0)`・460×480、リンクは部品）で、中に図が描かれ、部品を直すと開いたままの図面の中で Finished に変わる。部品一覧から送ったマインドマップは `image` 1 つで、画像の Notice が出る。開いていない既存の図面は開いてから既存の要素の右隣（`maxX + 40`、上をそろえる）に置き、既存の要素は変わらない。開いている図面は一覧の先頭に `(open)` で出て、その画面に図形が足される（タブは増えない）。送り先や形の選択を閉じると、切り出しは残り図面はできない。置いた直後と部品を直した後を `e2e-results/screenshots/excalidraw-01`〜`06`（1280×800）に撮る |
| `agent-parts.spec.ts` | エージェントが書いた部品ノート（`docs/product-plan.md` の「受入条件（0.3.0）」）：エージェントの代わりに CI が、`skills/easy-mermaid/SKILL.md` の見本（`<!-- check-part: opens -->` の印の 4 種と、`refused` の印の開けない例）どおりの部品ノートを、Vault の部品フォルダ（既定 `Mermaid/`）にファイルとして直接置く（Obsidian CLI は使わない）。どれも部品一覧に出る。開ける 4 種は、一覧の「Insert here」で埋め込みが入り、埋め込むと閲覧モードでその種類の図が描かれ、部品ノートのブロックで「Edit Mermaid block in GUI」を打つと同じ種類・同じ Mermaid のコードでモーダルが開き、Cancel でノートは変わらない。開けない例（手書きの `graph TD; A-->B`、id が `A`・`n01`、辺の後のノード、`<br>`、`Note`、`subgraph`。Mermaid としては正しい）は、埋め込むと描かれ、「Edit Mermaid block in GUI」ではノートを変えずに開けない理由（今の Notice）を知らせる（Preview only）。見本は spec が SKILL.md から読む（写しを持たない。単体テスト `tests/skill.test.ts` も同じ読み方 `tests/skill-examples.ts` で、受け口の判定に通す） |
| `ai-paste.spec.ts` | (b) クリップボードの往復（`docs/product-plan.md` の「受入条件（0.3.0）」）：`Copy AI prompt` で種類の一覧（4 種）から選ぶと、その種類と既定の向きの依頼文（`src/core/ai-prompt.ts` の `aiPrompt`）が clipboard（Electron の clipboard で読む）に入り、Notice が出て、ノートは変わらない。`navigator.clipboard.writeText` が断るようにすると、逃げ道のモーダルの欄に同じ依頼文が入り、Copy は断られている間は手でコピーする案内を出し、書けるようになると閉じて clipboard に入る。`Paste diagram from AI`：clipboard の答え（説明文と ```mermaid フェンス付きの GUI の形）が欄に入り、Open in GUI で Insert のモーダルに図が出て、Insert でノートに入り、Edit で同じ中身で開き直せる。```json の Diagram JSON も同じ（通した Mermaid が入る）。GUI の形でない Mermaid は Preview only の印・理由（何行目か）・描画が出て、Insert でそのままノートに入り、閲覧モードで描かれ、Edit は今の Notice でノートを変えない。Save as part で名前を聞いて部品ノート（中身はそのまま）ができ、カーソル位置に埋め込みが入る。空や空白だけでは Open in GUI を押せず、壊れた JSON は貼り付けの画面に理由を出し、Cancel でノートは変わらない。読めた場合の Insert のモーダルと Preview only の画面を `e2e-results/screenshots/ai-paste-01-open-in-gui.png`・`ai-paste-02-preview-only.png`（1280×800）に撮る |
| `ask-claude-code.spec.ts` | 入口 (iii) Ask Claude Code（`docs/product-plan.md` の「受入条件（0.3.0）」）。本物の `claude` は起動しない：`e2e/fixtures/fake-claude.mjs`（Node のスクリプト。引数に `-p`・`--tools`・`--setting-sources` が無ければ断り、隣の `mode` のファイルで答えを替え、引数・作業フォルダ・環境変数の名前・依頼文を `calls.jsonl` に残す。通信しない）をテストのフォルダに写し、data.json の `claudeCodePath` で名指しする。既定ではコマンドが無く、設定タブの `setControlValue` で on にすると出て off で消える（再読み込みなし）。Ask → 経過秒と押せない Ask → Insert のモーダルに図・Notice「Claude Code answered in 1 s ($0.01).」→ Insert でノートに入り Edit で開ける。依頼文は Copy AI prompt の依頼文＋利用者の言葉、引数は `CLAUDE_CODE_ARGS` のまま、環境変数は 5 つだけ、一時フォルダは消える。Preview only の答えは同じモーダルで Preview only になり、Insert でそのまま入る。`is_error` の理由と、JSON が無いときの標準エラーの末尾が出て、依頼の欄が残り、Copy prompt instead で依頼文が clipboard に入る。Cancel と Esc で偽の claude が SIGTERM で終わり、すぐにもう一度 Ask できる。時間切れ（プラグインの中の `askTimeoutMs` を 2 秒に書き換えて縮める）で止まり、理由が出る。待っている画面と図が出た直後を `e2e-results/screenshots/ask-claude-01-waiting.png`・`ask-claude-02-open-in-gui.png`（1280×800）に撮る |
| `markdown-tokens.spec.ts` | 構造の読み取りの単体テスト（`tests/` の note-structure・insertion-notice・mermaid-block。挿入位置とブロックの検出）が使う、Obsidian の Markdown パーサーの印の記録（`tests/obsidian-tokens.ts`）が、固定した Obsidian でも同じか。落ちたらログに新しい記録が出る |
| `embed-render.spec.ts` | 部品ノートの埋め込み（`![[…]]` と `![](….md)`、読み取りビューと Live Preview）と Canvas の file / text ノードで、Obsidian が Mermaid を描く（切り出しと埋め込みの前提。プラグインは呼ばない）。描画の間に `http`・`https` のリクエストか `ws`・`wss` の WebSocket が 1 件でも出たら落ちる |

### CI の Vault に Excalidraw と Extras を入れる

`send-to-excalidraw.spec.ts` は、テストごとの Vault に Excalidraw（`obsidian-excalidraw-plugin` 2.29.4）と Excalidraw Extras（`excalidraw-extras` 0.2.1）を入れて有効にする（`e2e/obsidian/community-plugins.ts`）。

- 取得元：両方の GitHub Releases（`zsviczian/obsidian-excalidraw-plugin`・`zsviczian/obsidian-excalidraw-extras`）の `main.js`・`manifest.json`・`styles.css`。テストの側（Node）が `beforeAll` で取り、Obsidian の外で済ませる。Obsidian の中からの通信は無い。
- 版の固定：版と、ファイルごとの SHA-256 をコードに書く。合わなければ落ちる（同じ版の差し替えも気づく）。上げるときは版とハッシュを一緒に直す。
- キャッシュ：取った物は `~/.cache/obsidian-plugin-e2e/community-plugins/<id>@<版>/` に置き、CI の `actions/cache` の鍵に `community-plugins.ts` を足した（版を上げると取り直す）。
- 入れ方：Vault の `.obsidian/plugins/<id>/` に写し、Excalidraw の `data.json` に `{"previousRelease":"2.29.4","showReleaseNotes":false}` を置いて初回のリリースノートを止め、Extras・本体の順に `enablePluginAndSave` で有効にし、`window.ExcalidrawAutomate` が出るまで待つ。
- なぜ：プラグインは Excalidraw と Extras を同梱も取得もせず、実行時に有無を見るだけ。図形への変換（`addMermaid`）は Extras の Mermaid 部品の版に縛られるので、組み合わせを固定した物で確かめる。この組み合わせは D5 の前の調査（draft PR #20）で、通信 0 件・コンソールのエラー 0 件だった。

固定している Obsidian 1.15.1（`manifest.json` の `minAppVersion` は 1.15.0）の描画は Pele で、Vault ごとの描画の許可は無い（`docs/product-plan.md` の「Obsidian 側の事実」）。`e2e/obsidian/launch.ts` が入れる許可（localStorage の `<vaultId>-mermaid-vault-trust`）は 1.13〜1.14 向けで、1.15 以降は読まれない。

## 手で試すとき

この節と次の「0.1.0 の確認」は、オーナーが自分の Obsidian で、自分の手で行う物。エージェントはこの手順で Obsidian を起動・操作せず、オーナーの Obsidian・HOME・CLI のソケットに触れない（AGENTS.md の「このプラグインで絶対に守ること」の「オーナーの Obsidian（CLI のソケット `~/.obsidian-cli.sock`・画面・Vault・設定・HOME）に触れない」）。エージェントの確かめは、上の実機 E2E（CI）で行う。手で試した結果は、実機 E2E の PASS には数えない。

1. `mkdir -p <test-vault>/.obsidian/plugins/easy-mermaid` でフォルダを作り、`.env` に `OBSIDIAN_PLUGIN_DIR=<test-vault>/.obsidian/plugins/easy-mermaid` を書く（フォルダが無いと `npm run dev` が止まる）。
2. `test-vault/` を Obsidian で開く（git 管理外。本番の Vault は使わない）。
3. `npm run dev` を回したまま編集する。保存のたびに 3 ファイルがそこへ書き出される。

版ごとの確認は、下の「0.1.0 の確認」「0.2.0 の確認」「0.3.0 の確認」（AI に図を作らせる。エージェントと、チャットの AI との往復と、手元の Claude Code）。

### 0.1.0 の確認（10 分）

オーナーが出す前に、自分の手で通す手順（エージェントは代わりに行わない）。本番の Vault は使わず、使い捨ての `test-vault/` で行う。プラグインのコマンド名・ボタン名・通知の文は、0.1.0 の実装の英語のまま書いた。Obsidian 本体の画面の名前（「制限モード」「既定の編集モード」など）は日本語の表示で書いた（英語の表示なら、それに当たる項目を選ぶ）。

#### 準備（3 分）

1. `npm run dev` を回していたら先に止める（回したままだと、開発用のビルドが `main.js` や `test-vault/` に書き戻される）。そのうえで、main を開いている作業コピー（チケットの worktree ではない方。`git worktree list` で `[main]` の付いた所）で、main を最新にしてビルドする。
   ```sh
   git pull --ff-only
   git rev-parse HEAD origin/main
   npm ci && npm run build
   ```
   `git rev-parse` の 2 行が同じ SHA であること（違えば手元の main に push していないコミットがある）。この SHA を控える。リリースでタグを付けるのはこのコミット。
2. 空の `test-vault/` を作り、プラグインを置く。前に Obsidian で `test-vault` を開いたことがあれば、先にその窓を閉じ、保管庫の一覧（「保管庫を管理」）からも外しておく（開いたまま消すと、Obsidian が古い設定を書き戻す）。前の `test-vault/` が残っていると（`Mermaid/` の部品や、設定を変えた `data.json`）、手順どおりに見えないので、残したい物があれば Vault の外に移してから空にする。
   ```sh
   rm -rf test-vault
   mkdir -p test-vault/.obsidian/plugins/easy-mermaid
   cp main.js manifest.json styles.css test-vault/.obsidian/plugins/easy-mermaid/
   ```
3. Obsidian で「別の保管庫を開く」→「保管庫としてフォルダを開く」→ `test-vault` を選ぶ。
4. 設定 → コミュニティプラグイン → 制限モードをオフにする（ボタンの名前は版で違い、「コミュニティプラグインを有効化」などと出る）→ Easy Mermaid を有効にする（インストール済みの一覧に出なければ、再読み込みのボタンを押す）。
   - 見える物：設定に Easy Mermaid の項目があり、「Default direction」（既定 Top to bottom）と「Parts folder」（既定 `Mermaid`）が並ぶ。

#### GUI で図を作る（3 分）

コマンドはどれもエディタで動く。始める前に、設定 → エディタ →「既定の編集モード」をソースモードにしておく（新しく開くノートもソースモードになる。Live Preview では閉じた ```mermaid ブロックが図として描かれ、ブロックの中にカーソルを置きにくい）。「閲覧モードで見る」手順のあとは、編集に戻してから次の手順に進む。

5. 新しいノートを作り、本文に 1 行だけ何か書いて、その次の行にカーソルを置く。
6. コマンドパレット（Cmd+P）→ **Insert Mermaid diagram**。
   - 見える物：題は Insert Mermaid diagram。開いた直後から、フローチャートの見本（Start → Do something → Done）が左の入力欄に入り、右に図が描かれている。左の列のいちばん上の「Diagram type」の行が欠けずに見える。「Nodes」の見出しの横に「Clear」がある。Links の行は 2 段（1 段目に始点と終点、2 段目に線の種類とラベル）で、始点と終点のノード名（Start・Do something・Done）が「…」で切れずに読める。幅が狭いウィンドウでは、図は入力欄の上に出る。
7. 見本を直す。「Do something」のラベルを Decide? に、形を Diamond に替える。Decide?→Done の矢印のラベルに yes と入れる。
   - 見える物：打つたびに右の図が描き直される。入力欄を動かしても図が隠れない（ふつうの大きさのウィンドウで。極端に低いときのふるまいは README の「分かっている制限」）。
8. Direction を Left to right に替える。
   - 見える物：図が横向きになる。
9. 「Insert」。閲覧モードに切り替える。
   - 見える物：ノートに図が描かれている。ソースを見ると ```mermaid ブロックが入っている。
10. もう一度 Insert Mermaid diagram。今度は見本に触らずに「Clear」を押す。
    - 見える物：確認は出ずに空になる。プレビューは「Add a node to see a preview.」、「Insert」と「Clear」は押せない。
    - 空のまま「Diagram type」を **Sequence diagram** に替える。確認は出ず、見本（Alice と Bob、Request と Reply）に替わる。Direction の行が無くなり、欄の名前が Participants／Messages になる。
    - Request のラベルを hello に替えて「Insert」→ 描かれる。
    - 続けてもう一度 Insert Mermaid diagram →（触らずに）「Diagram type」を **State diagram** に。確認は出ず、見本（[*] → Idle → Running → [*]）に替わる。欄の名前が States／Transitions になる。そのまま「Insert」→ 始点と終点の印つきで描かれる。
11. もう一度 Insert Mermaid diagram →（触らずに）**Mind map** に。見本（Topic の下に Idea 1 と Idea 2、Idea 1 の下に Detail）に替わる。
    - 見える物：Links の欄が無い。行が深さぶん字下げされる。各行の形の隣に、親を選ぶドロップダウン（画面に名前は出ない。根の行は `(root)` で選べない）があり、親を選び直せる。
    - Topic のラベルを Plan に替える。Idea 2 の行のラベル欄をクリックしてから「Add topic」を押す（「Add topic」は最後に触った行の子を足す。無ければ根の子）。足した話題（Topic 5）が Idea 2 の下に字下げされて入る。
    - Insert の前に、触った図での確認を見る：「Diagram type」を替えようとすると「Switch diagram type?」（「Switching the diagram type replaces the current diagram with a sample of the new type.」）が出る。「Keep editing」を押すと種類も中身も残る。「Clear」を押すと「Clear the diagram?」（「Clearing removes every node and link from the current diagram.」）が出る。ここも「Keep editing」で残る。
    - 「Insert」→ 閲覧モードで描かれる。

#### 開き直して直す（1 分）

12. 手順 9 で入れたフローチャートのブロックの中にカーソルを置く → **Edit Mermaid block in GUI**。
    - 見える物：同じ中身でモーダルが開き、右に同じ図。題は Edit Mermaid diagram、ボタンは Save。プレビューの下に「Mermaid code」の畳みがあり、開くとコードが読める。
13. Done を Finished に変えて Save。
    - 見える物：ノートのそのブロックだけが書き換わり、閲覧モードで Finished になる。
14. 手で ```mermaid ブロックを書く（中身 `graph TD; A-->B`）。その中で Edit Mermaid block in GUI。
    - 見える物：「This Mermaid block was not made by the GUI (or was edited by hand), so it can't be opened here. Nothing was changed.」の通知。ノートは変わらない。

#### 貯めて使い回す（2 分）

15. 手順 13 のブロックの中にカーソル → **Extract Mermaid block to note**。名前の欄（既定は最初のノードのラベル Start）に `Flow` と入れて「Extract」。
    - 見える物：「Saved the block as Mermaid/Flow.md.」の通知。`Mermaid/Flow.md` ができる（中身は ```mermaid ブロックだけ）。元の場所は `![[Flow]]` に置き換わり（リンクの形は Obsidian の「ファイルとリンク」の設定に従う）、閲覧モードで同じ図が描かれる。
16. 手順 10 のシーケンス図のブロックで、同じ名前 `Flow` で切り出そうとする。
    - 見える物：上書きされず、名前の欄の下に「Mermaid/Flow.md already exists. Choose another name.」と出て聞き直される。確かめたら「Cancel」で閉じる（シーケンス図のブロックはそのまま残る）。
17. 新しいノートを作り（部品ノートの `Mermaid/Flow.md` ではない物）、空行で **Insert Mermaid block from library** → 一覧に Flow が出る → 選ぶ。
    - 見える物：`![[Flow]]` が入り、閲覧モードで図が描かれる。
18. `Mermaid/Flow.md` を開いてラベルを 1 つ変える。
    - 見える物：手順 15 と 17 のノートを閲覧モードで見ると、埋め込んだ 2 か所の図が両方変わっている。

#### 最後に（1 分）

19. 開発者ツール（Cmd+Opt+I）の Console に赤いエラーが無いこと。
20. 気になった所（見づらい・分かりにくい・遅い・崩れた）を、どの手順の何かをメモして開発マスターへ。

分かっている制限（ここで「おかしい」と思っても直さなくてよい物）は、README の「分かっている制限（0.2.0）」に 1 つにまとめてある。

### 0.2.0 の確認（10 分）

0.1.0 の確認と同じく、オーナーが自分の手で `test-vault/` で通す（エージェントは代わりに行わない）。準備は「0.1.0 の確認」の手順 1〜4 と同じ（main の先頭をビルドし、SHA を控える）。コマンド名・ボタン名・通知の文は 0.2.0 の実装の英語のまま書いた。

#### 準備（3 分）

1. 「0.1.0 の確認」の手順 1〜4 で、空の `test-vault/` に Easy Mermaid を入れて有効にする。
2. 設定 → コミュニティプラグインから Excalidraw と Excalidraw Extras を入れて有効にする（ここだけは Obsidian が通信する）。入ったそれぞれの版を、インストール済みの一覧で見てメモする。CI が確かめている組み合わせは Excalidraw 2.29.4・Extras 0.2.1。違う版なら、手順 8 の結果をその版と一緒に開発マスターへ伝える（Shapes は版の組み合わせに縛られる）。
3. 新しいノートを作り、**Insert Mermaid diagram** でフローチャートの見本（Start → Do something → Done）をそのまま入れる。以下、部品一覧のコマンドは、Canvas や図面のタブから戻って、このノートのタブ（エディタ）で打つ（エディタでないタブでは、コマンドパレットに出ない）。

#### Canvas（3 分）

4. 入れたブロックの中にカーソルを置き、**Send Mermaid block to canvas**。
   - 見える物：名前を聞かれる（題は Send Mermaid block to canvas、ボタンは Next）。`Flow` と入れて Next を押すと、送り先の一覧に「New canvas next to this note」が出る。選ぶと形の一覧（File node が先頭、次に Text node）が出る。
5. 「File node」を選ぶ。
   - 見える物：ノートの隣に `<ノート名>.canvas` ができ、開くと図が 1 枚描かれている。元のノートのブロックは `![[Flow]]` に替わっている。
6. ノートのタブに戻り、部品一覧（**Insert Mermaid block from library**）で Flow を選ぶ → 「Send to canvas」→ 手順 5 の Canvas → 「Text node」。
   - 見える物：既存のノードの右隣に、Mermaid の写しの text ノードが足され、「This is a copy. Editing the part will not update it.」と出る。
7. `Mermaid/Flow.md` のラベルを 1 つ変える。
   - 見える物：Canvas の file ノードの図は変わり、text ノードは変わらない。

#### Excalidraw（3 分）

8. ノートのタブに戻り、部品一覧で Flow を選ぶ → 「Send to Excalidraw」→「New drawing next to this note」→ 形の一覧の先頭（Shapes）。
   - 見える物：`<ノート名>.excalidraw.md` が新しいタブで開き、見本の 3 つのノード・2 本の矢印・文字が Excalidraw の図形で並び、「This is a copy. Editing the part will not update it.」と出る。図形は手で動かせる。
9. ノートのタブに戻り、部品一覧で Flow →「Send to Excalidraw」→ 手順 8 の図面（開いている図面は一覧の先頭に `(open)` を添えて出る）→「Embed」。
   - 見える物：既存の要素の右隣に部品ノートの埋め込みが入る。`Mermaid/Flow.md` のラベルを変えると、埋め込みの図は変わり、手順 8 の図形は変わらない。
10. 設定で Excalidraw Extras を無効にし、ノートのタブで部品一覧から Flow →「Send to Excalidraw」。
    - 見える物：足りない物を知らせる通知が出て、図面もノートも変わらない。確かめたら Extras を有効に戻す。

#### 最後に（1 分）

11. 開発者ツールの Console に赤いエラーが無いこと。気になった所を、どの手順の何かをメモして開発マスターへ（Excalidraw の形の既定は、0.2.0 を出す前にオーナーが Shapes に決めた。2026-12-02）。

### 0.3.0 の確認（13 分）

準備 2 分＋入口 (i) 4 分＋入口 (ii) 3 分＋入口 (iii) 3 分＋最後に 1 分。

0.1.0・0.2.0 の確認と同じく、オーナーが自分の手で `test-vault/` で通す（エージェントは代わりに行わない）。AI に図を作らせる 3 つの入口（エージェントに部品ノートを書かせる・チャットの AI とコピーで往復する・手元の Claude Code にプラグインから頼む）を、本物の AI で 1 回ずつ通す。コマンド名・ボタン名・モーダルの題・通知の文・設定の名前と説明は、`a3a3410d`（PR #35 のマージ）の実装の英語のまま書いた。プラグインは AI と通信しない。AI に送るのは、オーナーのコピーと貼り付けか、オーナーが起動したエージェントか、オーナーが設定でオンにした手元の Claude Code（入口 (iii)。通信するのは Claude Code）だけ。

下の sha1・SHA・「版は 0.2.0」は、版を上げる前（2026-12-02）に通すための物。ビルドの差し替えは、開発マスターの指示でオーケストレーターが行った（`test-vault/` のプラグインの 3 ファイルだけ。Obsidian は起動も操作もしていない）。版上げの PR の後に通すときは、手順 2 の作り直しをして、「0.2.0」を出す版に読み替える。版上げの PR は `manifest.json` などを変えるので、この確認を出す前の条件に入れるなら、リリース手順のとおり版上げの後の先頭でやり直す。版上げの前に通す今回の確認は、本物の AI の答えを集め、出す前に直す所を見つけるための物。

#### 準備（2 分）

1. ビルドは差し替え済み（2026-12-02。`test-vault/` は git 管理外なので、PR には入らない）。2026-12-02 に main の先頭だった `a3a3410d`（PR #35 のマージ。入口 (iii) 入り）を Node 22 で `npm ci && npm run build` し、3 ファイルだけを `test-vault/.obsidian/plugins/easy-mermaid/` に上書きした（同じ SHA を別の作業コピーでビルドし直しても、3 ファイルの sha1 は下と同じになった）。`test-vault/` は空にしていない（前の確認のノートと Excalidraw・Extras は残っていてよい）。`npm run dev` を回していたら止める（回したままだと、開発用のビルドが書き戻される）。
   ```sh
   cd /Users/hiroyaiizuka/orca/easy-mermaid
   shasum test-vault/.obsidian/plugins/easy-mermaid/{main.js,manifest.json,styles.css}
   ```
   - 見える物：`cb8bd833614143d9f67484db0665093ca0a6dc40`（main.js）・`ab06042dc1a7a06510a48d6aaf7e677c47dbd727`（manifest.json）・`7f36f383608d57184e9440cebfb0b4bc7d1fbdd9`（styles.css）。違えば（`npm run dev` が書き戻した、など）、手順 2 の後で作り直す。
   - main の `manifest.json` の version は 0.2.0 のまま（版を上げるのは出す時の PR）。設定には 0.2.0 と出るが、中身は main の先頭（0.3.0 の機能入り）。
2. 同じ clone（`/Users/hiroyaiizuka/orca/easy-mermaid`。main を開いている作業コピー）は、もう `a3a3410d` に合わせて `npm ci` も済んでいる（2026-12-02、手順 1 と同じ時にオーケストレーターが済ませた）。入口 (i) のエージェントは、この clone のスキルと検証コマンド（`skills/easy-mermaid/SKILL.md`・`scripts/check-part.mjs`）を使う。どちらも main に入ったばかりで、古い main には無い。Node 22 以上が要る。合っているかだけ確かめる。
   ```sh
   cd /Users/hiroyaiizuka/orca/easy-mermaid
   git fetch
   git rev-parse HEAD
   git diff --stat a3a3410d -- src cli scripts/check-part.mjs skills/easy-mermaid styles.css manifest.json versions.json package.json package-lock.json esbuild.config.mjs tsconfig.json .nvmrc
   git status --short --branch -- src cli scripts/check-part.mjs skills/easy-mermaid styles.css manifest.json versions.json package.json package-lock.json esbuild.config.mjs tsconfig.json .nvmrc
   ```
   - 見える物：最後のコマンドの 1 行目が `## main...origin/main`（`[behind N]` は付いてよい。`[ahead N]` が付いたら、手元の main に push していないコミットがある。そのコミットは別のブランチに移し（先に `git status` で、コミットしていない変更が無いことを見る。あればコミットするか片付ける。そのあと `git branch <名前>` と `git reset --hard a3a3410d`）、やり直す）。`git rev-parse HEAD` は `a3a3410d72b1172c675a855f53511b63bac34ef7`（この文書の PR などを pull した後なら、それより後の main の SHA でよい）。どのコードで確かめたかの記録には、差し替えたビルドの `a3a3410d` と、この HEAD を分けて控える（リリース手順の「確認の準備で控えた SHA」は HEAD の方。`a3a3410d` から HEAD までの違いは、下の `git diff` で配布物に効かないと分かっている）。`git diff` は何も出さず、最後のコマンドは 1 行目のほかに何も出さない（手元のファイル（コミットしていない変更と、git に無いファイルも含む。`.gitignore` にある物は除く）が、配布物に効く所（リリース手順の一覧と同じ）と、`check-part` の `cli/` と起動器、スキルで、差し替えたビルドの `a3a3410d` と同じ。文書だけの違いは出ない）。
   - `node_modules` はこの確かめに入らない。入口 (i) で `check-part` が exit 70 で「Run npm ci in the clone」と出たら、この clone で `npm ci` をしてからやり直す。
   - ブランチが `main` でなければ、`git switch main` してからやり直す。手順 1 の sha1 だけが違ったとき（`npm run dev` が書き戻した、など。HEAD は上の SHA のまま）は、pull せずに `npm run build` をして、`cp main.js manifest.json styles.css test-vault/.obsidian/plugins/easy-mermaid/` で 3 ファイルを置き直し、sha1 が手順 1 の値に戻ったことを見る。`git diff` か最後のコマンドの 2 行目からが何か出したときは、手元の変更を片付け、`git pull --ff-only` と `npm ci` をしてから、`npm run build` をして、`cp main.js manifest.json styles.css test-vault/.obsidian/plugins/easy-mermaid/` で 3 ファイルを置き直し、`git rev-parse HEAD`（これが新しいビルドの SHA。この手順 2 をやり直すときは、`a3a3410d` をこの SHA に読み替える）と新しい sha1 を控える（このときは、下に写した英語の文や版が今のビルドと違うことがある。違った所はメモに書く）。
   - スキルの 1（準備）の「入っている版のタグに clone をそろえる」は、この確認では飛ばす。入っているプラグインも clone も manifest が 0.2.0 なので、`check-part --vault` の版の照合は通る（0.2.0 のタグには `check-part` が無い）。
3. Obsidian で `test-vault` を開く。開いていたら、設定 → コミュニティプラグインで Easy Mermaid を一度オフにしてオンにし、新しいビルドを読み込む。ノート（`Try.md` など）をエディタで開いておく（コマンドはエディタでしか出ない。既定の編集モードは「0.1.0 の確認」のとおりソースモード）。
   - 前の確認で Easy Mermaid の設定（Default direction・Parts folder）を変えていたら、既定（Top to bottom・`Mermaid`）に戻す（下の見える物は既定で書いた。Claude Code path は手順 14 で見る）。
   - 見える物：インストール済みの一覧で Easy Mermaid の版が 0.2.0。コマンドパレットに **Copy AI prompt** と **Paste diagram from AI** が出て、設定 → Easy Mermaid に **Use local Claude Code** のトグル（既定はオフ。前の確認でオンにしたままなら、オンのまま）がある（これが新しいビルドの印。トグルが無ければ PR #35 より前のビルドで、入口 (iii) は通せない）。
4. 使う AI を決める：Claude（claude.ai）か ChatGPT の、ブラウザのチャット。片方だけでも、両方でもよい。

#### 入口 (i)：エージェント（Claude Code）に部品を書かせる（4 分）

5. ターミナルで `/Users/hiroyaiizuka/orca/easy-mermaid` を開き（main のまま）、Claude Code を起動して、次の文をそのまま送る。
   > skills/easy-mermaid/SKILL.md を読んで、Vault `/Users/hiroyaiizuka/orca/easy-mermaid/test-vault` の部品フォルダに、ログインの流れのフローチャート（スタート → パスワードを入力 → 合っているか → サインインできた／エラーを出す）の部品を 1 つ書いて。これは開発の作業ではなく、私がスキルを利用者として試す確認。test-vault はテスト用の Vault（AGENTS.md の「手で試すのは test-vault/」）なので、新しい部品ノートを書いてよい。SKILL.md の 1（準備）は飛ばし、この clone（main。`npm ci` は済み）をそのまま使って。入っているプラグインは main のビルドで、版は clone と同じ 0.2.0。check-part には毎回 `--vault` を付け、置く前と後に確かめて、結果（exit と JSON の要点）を見せて。Obsidian で開くのは私がやる。
   - 「Obsidian で開くのは私がやる」と書く理由：エージェントが `obsidian` CLI を打てるかはオーナーの設定次第で、打てなくても確かめは成り立つ。それに、この clone の AGENTS.md はエージェントにオーナーの Obsidian（CLI のソケット）を触らせないので、ここでは開かせない。CLI を打てる、別の場所のエージェントなら、SKILL.md の 10 の手順で開かせてもよい。
   - この clone は開発用なので、エージェントが AGENTS.md の開発の決まり（playbook・開発メモリ・「オーナーの Vault に触れない」）を持ち出して止まることがある。そのときは「上のとおり、test-vault に部品を 1 つ書くだけでよい」と返す。それでも書かなければ、その返事をメモ欄に写して先に進む。
   - 見える物（Claude Code 側）：`check-part` を 3 回打つ。部品フォルダを聞く 1 回（`--vault` だけ。`type` は出ない）、置く前（`--stdin --target`）、置いた後（ノートのパス）。どれも exit 0。後の 2 回の JSON の `type` が `flowchart`、`partsFolder` が `Mermaid`（Parts folder の設定を変えていなければ）、`installedVersion` と `cloneVersion` がどちらも `0.2.0`。`test-vault/Mermaid/<名前>.md` ができる（本文は ```mermaid ブロックだけ）。
   - 失敗の見え方：exit 1 なら、エージェントが `problems` の行を読んで直し、もう一度確かめるはず。直し切れずに終わったら、JSON の `problems` を下のメモ欄に写す。exit 3（ノートの形・名前・フォルダ）は、エージェントがノートを直すはず。exit 4（版）は、メッセージを読む：版が違うなら手順 1〜2 のどちらかがずれている、プラグインや `data.json` が読めないならそのファイル（図は直させない）。exit 2（呼び方）・70（`check-part` の故障）は、JSON をそのままメモ欄に写す。
6. Obsidian に戻り、ノートの空行で **Insert Mermaid block from library**。
   - 見える物：一覧の先頭（新しく更新した順）に、手順 5 の部品が出る。選ぶと続けて何をするかを聞かれ、「Insert here」で埋め込み（同じ名前のノートがほかに無ければ `![[<名前>]]`。リンクの形は Obsidian の「ファイルとリンク」の設定に従う）が入り、閲覧モードで図が描かれる。
7. `Mermaid/<名前>.md` を開き、ブロックの中にカーソルを置いて **Edit Mermaid block in GUI**。
   - 見える物：題が Edit Mermaid diagram のモーダルが開き、左の欄（Nodes・Links）に Claude Code が書いたラベルと線が入り、右に同じ図が描かれる（これが「GUI が読める形で書けた」の印）。確かめたら「Cancel」で閉じる。
   - 「This Mermaid block was not made by the GUI (or was edited by hand), so it can't be opened here. Nothing was changed.」が出たら、`check-part` と GUI の判定が食い違っている（不具合）。そのノートの中身をメモ欄に写す。

#### 入口 (ii)：Copy AI prompt → チャットの AI → Paste diagram from AI（3 分）

8. ノート（`Try.md` など）をエディタで開き、コマンドパレット → **Copy AI prompt** → 種類の一覧（「Which kind of diagram should the AI draw?」）で Flowchart。
   - 見える物：「Copied. Paste it into your AI, then run “Paste diagram from AI”.」の通知。ノートは変わらない。
   - クリップボードに書けないときだけ、題が Copy AI prompt の画面が開き、「Easy Mermaid could not write to the clipboard. Copy this prompt by hand and paste it into your AI.」と依頼文の欄が出る。「Copy」を押す（それでも書けなければ欄が選ばれるので Cmd+C）。
9. ブラウザの AI のチャットに貼る。依頼文の最後の行「Describe the diagram you want: 」の後に、欲しい図を短く書いて送る（例：`a login flow: start, enter password, check it, then success or an error`）。長い依頼文が添付のように畳まれて後ろに書けなければ、メッセージの欄に欲しい図を書いて一緒に送る。
10. AI の答えを、返事の下のコピーのボタンで丸ごとコピーする（```mermaid のフェンスごと写るので、前後に説明文が付いていてもよい。Paste が落とす）。Claude が図をアーティファクト（横に開く画面）に出したら、返事のボタンでは図が写らない（C になる）ので、アーティファクトのコードの表示からコピーする。マウスで選んでコピーするとフェンスが落ち、図の後ろに説明文があると、それが図の一部として残る（B になる）ので、そうしない。Obsidian の手順 8 のノートに戻り、図を入れたい空行にカーソルを置いてから **Paste diagram from AI**（入れる所は、Paste を開いたときのカーソルの位置。Copy AI prompt のときの位置ではない）。
    - 見える物：題が Paste diagram from AI のモーダル。答えの中の図（ブロックの中身か JSON）だけが欄に入って選ばれている（入っていなければ Cmd+V で答えを丸ごと貼る）。「Open in GUI」を押す。
11. 次のどれかになる。どれになったかを、下のメモ欄に書く。
    - A：題が Insert Mermaid diagram のいつものモーダルが開き、左に AI が書いたノードと線、右に図。「Insert」で、手順 10 のカーソルの所にブロックが入る。
    - B：Paste diagram from AI のモーダル（題はそのまま）の中が「Preview only. The GUI can’t open this diagram (not in the shape the GUI writes), but you can insert it or save it as a part.」の画面に替わる。その下に読めなかった理由（3 つまで。多ければ 4 行目に「…and N more.」）、「Mermaid code」の畳み（理由の行番号つき）、描画。「Insert」でそのままブロックが入る。「Save as part」なら名前を聞かれ（題は Save diagram as part）、「Save」で「Saved the diagram as Mermaid/<名前>.md.」の通知と、カーソルの所に埋め込み。
    - C：貼る画面のまま、欄の下に理由が出る（例：「No diagram was found in the pasted text. Paste the ```mermaid block (or the JSON) from the answer.」）。コピーし損ねたときや、GUI が受けない Diagram JSON のとき。答えをコピーし直す。
12. もう 1 回、別の種類（Sequence diagram か Mind map）で手順 8〜11 をする。できれば Claude と ChatGPT で 1 回ずつ（全体の 13 分に収まらなければ、この手順は後に回してよい。メモ欄の行が増えるほど、開発マスターの判断の材料になる）。
13. （任意）Diagram JSON を試す：同じチャットで「Reply with the Diagram JSON instead.」と頼み直し、答えを手順 10 から貼る。JSON は A か C になる（```json のフェンスの中身が Mermaid だったときは Mermaid として読むので、B もありうる）。

#### 入口 (iii)：Ask Claude Code（3 分）

手元の Claude Code をプラグインが裏で呼ぶ入口。プラグインが本物の `claude` を動かすのはここだけで（入口 (i) の Claude Code はオーナーが起動した物。その会話は、ここに入る前に閉じておく。手順 17 の通知と取り違えないため）、オーナーが 1〜2 回動かす（3 分は 1 回の分。2 回目は時間が余れば。エージェントも CI も本物は動かさない。CI は偽の claude で通している）。Claude Code の契約の使用量を使う。デスクトップ版の Obsidian だけで動く（モバイルでは設定のトグルもコマンドも出ない）。手順 1 で入れたビルド（`a3a3410d`）に、この入口は入っている。

14. Obsidian の設定 → Easy Mermaid → **Use local Claude Code** をオンにする（既定はオフ。前の確認からオンのままなら、一度オフにしてからオンにし、下の出入りを見る）。
    - 見える物：トグルの説明「Runs your local Claude Code (claude -p). The plugin itself makes no network calls; Claude Code sends the prompt and your request to Anthropic and uses your own Claude plan. Nothing from your vault is sent.」。オンにすると、設定を閉じなくても、すぐ下に **Claude Code path**（説明「The full path to the claude program. Leave empty to find it automatically.」、空の欄に薄く「Find automatically」）が出る。空のままにする（前の確認で書いた場所が残っていたら消して空にする。claude の場所は自動で探す：ログインシェルの `command -v claude`、だめなら `~/.local/bin` などのよくある場所。2026-12-02 のこの Mac では、claude は mise が入れた `~/.local/share/mise/installs/…/bin/claude` で、よくある場所には無く、`~/.local/bin/claude` は消えた古い版を指す壊れたリンクだった。だから見つかるのはログインシェルに聞けたときだけで、ここも確かめる所。今の場所はターミナルの `command -v claude` と `ls -l ~/.local/bin/claude` で見る）。オンにした時から、コマンドパレットに **Ask Claude Code for a diagram** が出る（再読み込みも、設定を閉じるのも要らない）。
15. ノート（`Try.md` など）の空行にカーソルを置く（空行が無ければ作る。空行を作った後と、前の Ask の Insert の後は、数秒待って保存させる）。そのあと、Ask の直前にターミナルで Ask の前の印を作る（下の 17 で、この Ask の間に何が変わったかを見るため。2 回目の Ask でも作り直す。そうしないと 1 回目に Insert したノートが 17 に出る）。印の後はノートを打たない。
    ```sh
    touch "$(getconf DARWIN_USER_TEMP_DIR)em-ask-start"
    ```
    印は、Obsidian が一時フォルダを作る所（`getconf DARWIN_USER_TEMP_DIR`。ふだんは `$TMPDIR` と同じ `/var/folders/…/T/`）に置く。Obsidian を Dock や Finder から起動していればここ。ターミナルから `TMPDIR` を変えて起動したときは、17 の (1)(2) がその場所を見ないので、Dock から起動し直す。Obsidian に戻り、**Ask Claude Code for a diagram**。題が Ask Claude Code for a diagram のモーダルで、Diagram type は Flowchart のまま、欄に `a login flow: start, enter password, check it, then success or an error` と書いて「Ask」。
    - 見える物：欄と種類と「Ask」が押せなくなり、「Looking for Claude Code…」（ログインシェルに聞く間。3 秒まで。見つけた場所は覚えるので、2 回目の Ask と、Claude Code path を書いたときは、ふつう一瞬か出ない。また 3 秒出ても不具合ではない）の後に「Asking Claude Code… 0 s」と経過秒が 1 秒ずつ増え、「Cancel」が押せる（押すと止まって「Cancelled.」。答えは 2 分まで待つ）。
    - 見つからないとき：「Claude Code was not found. Install it (https://claude.com/claude-code) or set its path in Settings → Easy Mermaid → Claude Code path. Copy AI prompt still works without it.」の通知が出て、モーダルの中にも「Claude Code could not be run.」の下に同じ文が出る。そのときは「Cancel」でモーダルを閉じ、ターミナルの `command -v claude` の答え（1 行のフルパス）を設定の Claude Code path に書いて、手順 15 をやり直す。書いた場所で動かせなければ「Claude Code could not be run from <書いた場所>. Fix Settings → Easy Mermaid → Claude Code path, or leave it empty to find it automatically.」が出る。どちらも、メモ欄に書く（自動で見つからなかったこと自体が、直す材料）。このときは claude が起動していないので、手順 17 の確かめは要らない。
    - 失敗の文（「Claude Code could not make the diagram.」の下の理由。答えが図として読めなかったときは、その下の畳み「The answer」に答えの全文）が出たら、その文をメモ欄に写す。失敗や Cancel のときは手順 16 の通知が出ず、「Asking Claude Code… N s」の表示も、失敗の文や「Cancelled.」に替わると消える。だから待っている間に N を見ておき、それを秒数に、費用は空にする（時間切れなら、理由の「did not answer within 120 s」の 120）。「Claude Code could not make the diagram.」のときと Cancel で止めたときも、先に手順 17 の 3 つの確かめをする（失敗した Ask こそ hooks と片付けを見たい。入口 (ii) で Insert した後だと、(3) にそのノートが出る）。そのあと「Copy prompt instead」を押すと、送ろうとした依頼文がコピーされ（「Copied. Paste it into your AI, then run “Paste diagram from AI”.」の通知）、入口 (ii) で続けられる。「Copied.」の通知でなく「Copy AI prompt」の画面が重なって開いたら、その画面の「Copy」で先にコピーする（Ask のモーダルを閉じると、重なった画面も閉じる）。コピーできたら「Cancel」で Ask のモーダルを閉じてから進む（手順 10 の「手順 8 のノート」は、手順 15 のノートと読み替え、Paste の前にカーソルを手順 15 の空行に戻す）。この依頼文には、欄に書いた依頼がもう最後の行に入っているので、チャットに貼ったら書き足さずにそのまま送り、手順 10 から続ける。
16. 答えが来ると、「Claude Code answered in N s ($X).」の通知（例：`Claude Code answered in 23 s ($0.05).`。費用は 1 セント未満なら小数 4 桁（`$0.0045`）、それ以上は 2 桁。Claude Code が費用を報告しなければ括弧ごと出ない。Claude Code が報告する数字で、サブスクのプランでは請求額ではない）と、次のどちらか。どちらになったかを、秒数・費用と一緒にメモ欄に書く。
    - A：このモーダルが閉じ、題が Insert Mermaid diagram のいつものモーダルに、左に Claude Code が書いたノードと線、右に図。
    - B：同じモーダル（題は Ask Claude Code for a diagram のまま）の中が「Preview only. The GUI can’t open this diagram (not in the shape the GUI writes), but you can insert it or save it as a part.」の画面に替わる。理由・「Mermaid code」の畳み・描画・「Cancel」「Save as part」「Insert」は、入口 (ii) の B と同じ。
17. 「Insert」を押す前に、ターミナルで 3 つ確かめる。上から (1) 会話が残っていない（Ask の claude は一時フォルダ `/var/folders/…/T/easy-mermaid-XXXXXX` で動くので、残れば名前が `-T-easy-mermaid-` を含む。印の後にできた物だけを見る）、(2) 一時フォルダが残っていない（zsh の glob は、無いときに「no matches found」を出すので find で見る）、(3) ノートも Vault も Ask の前後で変わっていない（Obsidian の設定フォルダ `.obsidian` は、フォルダごと除く）。ブロックには `#` のコメントを入れていない（オーナーの zsh は対話でコメントを読まず、`#` の行がエラーになる）。
    ```sh
    find ~/.claude/projects -maxdepth 1 -newer "$(getconf DARWIN_USER_TEMP_DIR)em-ask-start" -name '*-T-easy-mermaid-*'
    find "$(getconf DARWIN_USER_TEMP_DIR)" -maxdepth 1 -newer "$(getconf DARWIN_USER_TEMP_DIR)em-ask-start" -name 'easy-mermaid-*'
    find /Users/hiroyaiizuka/orca/easy-mermaid/test-vault \( -path '*/.obsidian' -prune \) -o ! -name .DS_Store -newer "$(getconf DARWIN_USER_TEMP_DIR)em-ask-start" -print
    ```
    - 見える物：3 つとも何も出ない。(1) で何か出たら、`ls -la` でその中を見る（会話の記録は `.jsonl` のファイル。フォルダだけで `.jsonl` が無ければ、会話は残っていない。どちらかをメモ欄に書く）。(3) でフォルダ（`test-vault` 自体や `Mermaid` など）だけが出たら、`ls -la` でその直下の何が増減したかを見る（Finder の `.DS_Store` なら問題ない）。「No such file or directory」が出たら、そのパス（印か `~/.claude/projects`）が無い。印なら手順 15 の `touch` からやり直す。`~/.claude/projects` なら、会話は 1 つも残っていない（(1) は通った）。(1) を `ls ~/.claude/projects | grep easy-mermaid-` で見ない（この repo の作業コピーで動かした Claude Code の会話 `-Users-hiroyaiizuka-orca-workspaces-easy-mermaid-…` が当たり、いつも何か出る）。(2) で何か出たら、15 秒ほど待って見直す（時間切れ・Cancel のときは、claude が終わった時と止めてから 2.5 秒の遅い方で消す。ただし止めてから長くて 10 秒）。
    - hooks が動かなかったことは、通知で見る。ふだんの Claude Code の Stop フック（`~/.claude/settings.json` の macOS の通知・判定役・Addness と Orca のフック）には、ここで確かめられるファイルの記録が無い（Addness のフックが書く `~/.addness/agent-hook/reminded` は、道具を切った Ask の会話では、動いても書かれない）。だから印は、(a) 待っている間（「Asking Claude Code… N s」の間）にターミナルで `ps -Ao args | grep -F disableAllHooks | grep -v grep` を打つと、`--setting-sources` と `--settings {"disableAllHooks":true}` の付いた claude の行が出ること（hooks を切る引数で動いている。ほかに同じ引数で動く物（E2E の偽の claude など）が無いときに限る。(a) は待っている間しか見られないので、見逃したり Ask がすぐ失敗したりしたら「不明」）と、(b) Stop フックが出す macOS の通知（「Claude Code」「処理終了」「タスクが完了しました」と Hero の音）が、Ask の間に出なかったこと（集中モードや通知の設定で隠れていないこと。隠れているなら (b) は「不明」）。通知は、ほかの Claude Code の会話が止まったときにも同じ物が出るので、Ask の間はほかの Claude Code（Orca のエージェントも）を動かさない。動かしていて通知が出たら、どちらの物か分からないので「不明」とメモ欄に書く。ほかを動かしていないのに出たら hooks が動いている。メモ欄に書く。Ask が Stop フックの判定（「メモリ保存中...」）で止まらず、数十秒で答えが来たことも、hooks が切れている印。
18. 「Insert」で、手順 15 のカーソルの所にブロックが入る（A ならその後「Edit Mermaid block in GUI」で開き直せる）。確かめ終わったら、設定の Use local Claude Code をオフに戻すかはオーナーの好みでよい。オフにしたら、コマンドパレットから Ask Claude Code for a diagram が消えることを見る（再読み込みは要らない。消えなければメモ欄に書く）。オンのままでも、「Ask」を押さない限り Claude Code は動かない。

#### 最後に（1 分）

19. 開発者ツール（Cmd+Opt+I）の Console に赤いエラーが無いこと。気になった所を、どの手順の何かをメモして開発マスターへ。メモ欄を埋めたら、そのまま開発マスターへ渡す（この節への PR でも、貼り付けでもよい）。

#### メモ欄：本物の AI の答えはどうなったか

この結果で、AI がよく書く形（`flowchart TD` の向き、`A[Start] --> B` のようにノードと線を 1 行に書く形、id が `n1` でない形など）を GUI で開けるようにするかを、開発マスターが決める。だから B・C のときこそ、AI が書いた Mermaid の最初の 2 行を写してほしい（例：`flowchart TD` は、GUI が `TB` と書くので 1 行目で断られる）。

入口 (i) の結果（`check-part` の `problems`、開けなかったノートの中身）は、表には入れず、表の下に「入口 (i)：」として書く（コードのブロックにしてよい）。表の中で Mermaid の行に `|` があれば `\|` と書く（`A -->|Yes| B` は `A -->\|Yes\| B`。そのままだと表の列が崩れる）。

入口 (iii) の行は、AI が Claude Code。結果は A か B で、失敗の文（「Claude Code could not make the diagram.」や「Claude Code could not be run.」）が出たときは、結果の列に「失敗」、理由の列にその下の文を書く。Cancel で止めたときは「止めた」と、止めるまでの秒数を書く。そのあと「Copy prompt instead」でチャットの AI に続けた結果は、(iii) の行ではなく、上の (ii) の空いた行に、その AI の名前で書く。秒数と費用は手順 16 の通知の数字（失敗と Cancel のときは、手順 15 の書き方）。

| 日付 | AI（Claude・ChatGPT） | 図の種類 | 結果（A：GUI で開けた・B：Preview only・C：貼る画面で止まった・(iii) は失敗も） | B・C・失敗のとき：出た理由（1 行目だけでよい） | AI が書いた Mermaid の最初の 2 行（頭の行と最初のノードの行。例：`flowchart TD` と `A[Start] --> B[Enter password]`） | メモ |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | Claude Code（(iii) の結果） | Flowchart | | | | 秒数：　費用：　claude：自動で見つかった／パスを書いた　hooks の通知：出なかった／出た／不明 |
| | Claude Code（(iii) の結果） | | | | | 秒数：　費用：　claude：自動で見つかった／パスを書いた　hooks の通知：出なかった／出た／不明 |

入口 (i)：

## リリース手順

タグは `manifest.json` の version と同じ文字列（`v` なし）。タグを push すると `.github/workflows/release.yml` が動き、タグと `manifest.json` の version が同じかを確かめ、タグの中の `CHANGELOG.md` に `## [<version>] - YYYY-MM-DD` の見出しと `compare/<前の版>...<version>` の比較リンクがあるかを確かめ、`npm run check` を通してから、attestation 付きで GitHub Release を作る（`main.js`・`manifest.json`・`styles.css` を添付）。CHANGELOG の確かめは下の手の確かめの代わりではなく最後の網で、タグを打つ前に手元でも同じ物を回せる（`git show <SHA>:CHANGELOG.md > /tmp/changelog.md && node scripts/check-changelog.mjs <version> /tmp/changelog.md`。落ちたら理由を出して 0 以外で終わる）。タグ打ちとリリースは本人の指示があるときだけ（AGENTS.md）。

release.yml（タグが指すコミットの物が動く）が見るのは、タグと `manifest.json` の version・タグの中の `CHANGELOG.md`・`npm run check` までで、実機 E2E は見ない。タグを打つ前に、次を確かめる（`docs/product-plan.md` の「マイルストーン」の出す前の条件）：

- 最初に `git fetch origin` で origin/main を最新にする。
- タグにするのは origin/main の先頭（`git rev-parse origin/main`）。この SHA を「控えた SHA」として下の手順で使う。オーナーの手の確認がある版（マイルストーンの出す前の条件にある版。0.1.0・0.2.0 は上の「0.1.0 の確認（10 分）」「0.2.0 の確認（10 分）」）は、オーナーがその確認を通していて、確認の準備で控えた SHA と同じであること。違えば（確認の後に main が進んだら）、新しい先頭に打つ。進んだ分が配布物に効く所（`src/`・`styles.css`・`manifest.json`・`package.json` と `package-lock.json` の依存・`esbuild.config.mjs`・`tsconfig.json`・`.nvmrc`・`versions.json`）を変えていれば、新しい先頭で確認をやり直してから打つ。文書だけの変更なら、やり直すかは本人が決める（日付の PR だけなら、やり直さなくてよい。下の「2 回目から」の手順 3）。
- タグにする SHA（上の `git rev-parse origin/main`。日付の PR が入った後の先頭）の `CHANGELOG.md` で、出す版の見出しにタグを打つ日の日付が入っていて（`未リリース` でない）、末尾の比較リンクが `...<version>` になっている。タグを打つ日に次の 1 行を打ち、出るのが見出しと比較リンクの 2 行だけならよい（`<前の版>` と `<version>` の `.` は `\.` にする）。2 行のどちらかが出なければ、日付か比較リンクが違う。ほかに `未リリース`・`...HEAD`・`<!--` の覚え書きの行が出たら、直し残し（出す版より新しい、まだ出さない版の節の行は除く）。日付は JST の日（`TZ=Asia/Tokyo`）。`!` を含む後ろ半分は、対話の zsh の履歴展開を避けるため一重引用符で囲む。
  ```sh
  git show <SHA>:CHANGELOG.md | grep -nE "^## \[<version>\] - $(TZ=Asia/Tokyo date +%F)\$"'|^\[<version>\]: .*/compare/<前の版>\.\.\.<version>$|未リリース|\.\.\.HEAD|<!--'
  ```
- その SHA の、main への push で動いた Check の実行（`gh run list --commit <SHA> --event push --workflow Check`）が success（`check` と `e2e` の両方のジョブが通った）。check.yml は同じブランチに新しい push が来ると前の実行を止める（`cancel-in-progress`）ので、手で Check を回す（`workflow_dispatch`）と、先頭の SHA の push の実行も止まる。cancelled なら `gh run rerun <run-id>` で回し直す。
- 出した後に変えられない物のうち、その版で足した物（plugin ID・コマンド ID・設定キー・保存形式。`docs/product-plan.md` のその版の受入条件で、各項の ID と設定を見る）を本人が確かめた。0.1.0 のときは、plugin ID（`manifest.json` の `id` = `easy-mermaid`）、コマンド ID 4 つ（`docs/product-plan.md` の「受入条件（0.1.0）」の頭）、設定キー 2 つ（`data.json` の `defaultDirection`・`partsFolder`。`src/settings.ts`）、部品ノートの保存形式（`docs/product-plan.md` の「オーナーに聞きたいこと」）。

最初のリリース（0.1.0）だけ：

1. `npm version` は打たない。`manifest.json`（version `0.1.0`・minAppVersion `1.15.0`）・`package.json`（version `0.1.0`）・`versions.json`（`{"0.1.0": "1.15.0"}`）がすでにそろっている。`npm version patch` を打つと、未リリースの 0.1.0 が 0.1.1 になる。
2. 控えた SHA にタグ `0.1.0` を付けて push する。手元で何を開いているかに左右されないよう、SHA を名指しする。
   ```sh
   git tag 0.1.0 <SHA>
   git push origin 0.1.0
   ```
3. Release ができたら、コミュニティプラグインへの提出は本人が行う。

2 回目から：

1. ブランチで `npm version patch --no-git-tag-version`（`minor` も同じ）。`package.json` と `package-lock.json` の version が上がり、`version` スクリプトの `version-bump.mjs` が `manifest.json` と `versions.json` も上げる（ステージされるのは後の 2 つだけ）。4 ファイルを `git add` してコミットし、PR にして main に入れる。`--no-git-tag-version` を付けないと、`npm version` がブランチのコミットにタグを作ってしまう（`.npmrc` の `tag-version-prefix=""` で `v` なしの、release.yml が拾う名前になる）。
2. 同じ PR で `CHANGELOG.md` に版の節を足す。日付はまだ決まらないので `## [<version>] - 未リリース` と書き、末尾の比較リンクは `compare/<前の版>...HEAD` にしておく（タグがまだ無いので）。
3. タグを打つ日が決まったら、`CHANGELOG.md` の `未リリース` をその日（`YYYY-MM-DD`）に、末尾の比較リンクの `HEAD` を `<version>` に直す PR を main に入れる。日付の PR はタグより先に main に入れる。逆にすると、タグの中の `CHANGELOG.md` が「未リリース」「...HEAD」のまま残る（0.2.0 がそうなった。配布物には影響しない）。タグを打つ日がずれたら、日付も直してから打つ。そのあとで、上の確かめ方で SHA を決める（日付の PR は文書だけなので、オーナーの手の確認はやり直さなくてよい。ただし、その先頭の SHA の push の Check が success であることは、上のとおり確かめる）。
4. `git tag <version> <SHA>` → `git push origin <version>`。

release.yml が落ちたとき（どの版でも）：Release は最後の段で作るので、それより前で落ちれば Release は無く、タグだけが origin に残る。理由が何でも（一時的な失敗でも）回し直さず、タグを消して打ち直す（日付と SHA を、いつものタグ前の確かめで見直せるので）。タグを消すのも打ち直すのも、本人の指示があるときだけ（AGENTS.md）。下の `<tag>` は実際に push したタグの名前で、ふつうは出したい版と同じ。

1. 実行が終わるのを待ち、理由を読む。
   - `gh run list --workflow Release --branch <tag> --limit 1 --json databaseId,createdAt,headSha,status,conclusion` で、タグを push した時刻より後の `createdAt`（UTC。JST から 9 時間引く）で、`headSha` がタグの指すコミット（`gh api repos/hiroyaiizuka/easy-mermaid/commits/refs/tags/<tag> --jq .sha`。注釈付きタグもコミットまでたどる）と同じ実行を見る（タグの push の実行は、タグ名がブランチの欄に出る。前に同じ名前で打っていれば、push の直後はその古い実行が出る）。数分待っても出なければ、release.yml が動いていない（名前が `X.Y.Z` でない・一度に 4 つ以上のタグを push した・release.yml が無い古いコミットに打った、など）ので、下の 2 つは飛ばして手順 2 へ。
   - 終わるまで（`gh run watch <databaseId> --exit-status` が戻るまで）、タグを消さない（release.yml は、attestation の前にタグがまだその実行のコミットを指しているかを、Release を作るときにタグがあるかを確かめて落ち、同じタグがもう一度 push されれば古い実行を取り消す。それでも、attestation から公開までの間に消して打ち直すと、古い SHA で作った物が新しいタグに付いたり、下書きの Release が残ったりしうる。途中で消すと、読むはずの理由も変わる）。
   - `conclusion` が `failure` なら、`gh run view <databaseId> --log-failed` を読む。タグと manifest・CHANGELOG の段は `##[error]` の行に理由が出る（スクリプトが `::error::` で出した物）。`npm ci`・`npm run check` の段は、`##[error]` の行は終了コードだけなので、その上の行を読む。`cancelled`・`timed_out` などなら、`gh run view <databaseId> --log` でどの段で止まったかを見る。
2. Release が無いことを確かめる：`gh release list --limit 1000 --json tagName,isDraft --jq '.[] | select(.tagName == "<tag>")'` が何も出さない（下書きもここに出る。`gh release create` の途中で落ちると、下書きや添付の足りない Release が残ることがある）。出たら、タグを消さずに止まって本人に聞く（BRAT やコミュニティプラグインの一覧が読んでいるかもしれない）。
3. タグを消す：`git push --delete origin refs/tags/<tag>`（同じ名前のブランチと取り違えないよう `refs/tags/` を付ける）。手元にもあれば `git tag -d <tag>`。ほかの手元で古いタグを取ってあれば、そこでも消してから取り直す（`git fetch` は手元の同じ名前のタグを上書きしない）。
4. main で直す物があれば、直す PR を入れる（版を上げる PR の入れ忘れなら「2 回目から」の手順 1〜3、CHANGELOG なら手順 3、`npm run check` ならその直し）。タグの名前の打ち間違い・古い SHA に打った・一時的な失敗なら、直すのはタグだけ。ただし、どのときも、打ち直す日（JST）が CHANGELOG の見出しの日付と違えば、「2 回目から」の手順 3 の日付の PR を入れる。
5. 上の「タグを打つ前に」の確かめをやり直し（日付の grep と、配布物に効く所を変えたらオーナーの手の確認も）、「2 回目から」の手順 4 で、控えた SHA に出したい版の名前で打ち直す。新しい実行は push の直後には一覧に出ない。手順 1 と同じコマンドを `--branch <出したい版>` で打ち、push した時刻より後の `createdAt` で、`headSha` が控えた SHA と同じ実行の結果を見る。通って、`gh release view <出したい版>` に `main.js`・`manifest.json`・`styles.css` が付いていれば終わり。また落ちたら手順 1 に戻る。

0.2.0 のとき（記録）：

- 2026-12-02 にタグ `0.2.0` を `8f5e70bb`（PR #23 のマージ）に打った。その前に、オーナーが Excalidraw の形の既定を図形（Shapes、写し）に決め、0.2.0 を出してよいと答えた（2026-12-02）。上の「0.2.0 の確認（10 分）」を通した記録は無い。足したコマンド ID は `send-to-canvas`・`send-to-excalidraw`。その SHA の push の Check（`check` と `e2e`）は success。
- 順を誤った。日付の PR（#24）をタグの後に入れたので、タグの中の `CHANGELOG.md` は「未リリース」「compare/0.1.0...HEAD」、形の既定の「仮」の一言、日付を直す覚え書きのコメントが残ったまま（配布物の `main.js`・`manifest.json`・`styles.css` には影響しない。タグは打ち直していない）。

Obsidian の審査は、ここで再現できない部分（マルウェアと依存の走査）もある。手元で通っても審査に通るとは限らないが、手元で落ちるものは必ず落ちる。
