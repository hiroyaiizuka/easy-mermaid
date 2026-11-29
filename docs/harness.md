# ハーネスと検証手順

## テストの層

| 層 | コマンド | どこで回るか | 何を見るか |
| --- | --- | --- | --- |
| 整形 | （自動） | Claude の編集後フック、pre-commit | `eslint --fix`（`@stylistic` の整形ルール） |
| lint | `npm run lint` | pre-commit（ステージ分）、CI | Obsidian 推奨ルール＋整形 |
| 型 | `npm run typecheck` | CI | `src/` と `e2e/` |
| 単体 | `npm test` | CI | vitest。`obsidian` は `tests/obsidian-stub.ts` に差し替え |
| 審査の再現 | `npm run review:obsidian` | CI、リリース前 | Obsidian の自動審査（manifest・LICENSE・依存・CSS） |
| 実機 E2E | `npm run test:e2e` | CI（e2e ジョブ）、クラウドのセッション | 本物の Obsidian 1.15.1 で起動・コマンド・設定、図の挿入と、埋め込み・Canvas の Mermaid の描画 |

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
| `insert-diagram.spec.ts` | `Insert Mermaid diagram` のモーダルで見本を「Clear」で消してから、ノード 2 つと矢印 1 つを作ると、プレビューに図が出て、挿入するとカーソル位置（行の途中なら空行で挟む）に ```mermaid ブロックが入り、閲覧モードで描かれる。ノードが 0 個なら挿入できない。キャンセル・Esc・× で閉じるとノートは変わらない。ラベルを変えるとプレビューの図の文字が変わる。ウィンドウ 1280×800 で 3 ノード 3 リンクでも、図と Insert がスクロールなしで見える。高さ 560px 未満（1000×480・1000×420・760×480・760×420）では、入力欄を上から下までスクロールしても、コードを開いても、図と Insert が画面の中で隠れず、図の枠は 120px 以上、入力欄は 1 行以上見え、モーダルとその中身ははみ出さない。10 ノードの縦の図も、枠の中でスクロールせずに収まる。エディタが無いとコマンドは動かない |
| `sample-diagram.spec.ts` | ウィンドウ 1280×800 で `Insert Mermaid diagram` を開くと、4 種（フローチャートは開いた直後、ほかは触らずに種類を替えた直後。確認は出ない）それぞれの見本がラベルの欄に入り、プレビューに見本の図（ラベルの文字）が出る。開いた直後と編集モードで、題・最初の行（Diagram type）・そのドロップダウンのフォーカスの枠（3px）がモーダルと左の列のスクロール枠の内側にあり、欠けない（`scrollTop` は 0）。見本のまま Insert すると見本のブロックが入り、閲覧モードで描かれる。向きだけ変えた見本も確認なしで替わり、向きを引き継ぐ。ラベルを 1 つ変えてから替えると確認が出て、元に戻せば出ない。見本のままの「Clear」は確認なしで空になり（触った図では確認が出て、Keep editing なら残る）、プレビューは「Add a node to see a preview.」、Insert と Clear は押せず、次のノードは `Node 1`。1280×800・1000×480・760×480 で、見本の線の行の始点と終点（Start・Do something・Done）が省略記号なしで収まる（表示の文字の幅 ≦ ドロップダウンの中の幅）。スクリーンショットを `e2e-results/screenshots/`（01〜08）に撮り、CI は緑のときもスクリーンショットだけを `e2e-results` の artifact に上げる（落ちたときは今までどおり `e2e-results/` 全体） |
| `edit-block.spec.ts` | `Edit Mermaid block in GUI`：GUI で挿入したフローチャートと、GUI が書く形の 4 種のブロックを開き直すと、モーダルが同じ中身（種類・ラベル・畳んだコード）で開き、プレビューに同じ図が出る。ラベルを変えて「Save」すると、そのブロックだけが置き換わり（前後の文は不変）、閲覧モードで描かれる。キャンセル・Esc・× ではノートは変わらない。手書きのブロック・手で 1 行足したブロック・ブロックの外・引用の中・閉じていないブロックでは、ノートを変えずに理由を知らせる。開いている間にブロックが変わったら、置き換えずに知らせる |
| `parts.spec.ts` | `Extract Mermaid block to note`：カーソルのある ```mermaid ブロックが、入力した名前の `Mermaid/<名前>.md`（本文はブロックだけ）になり、元の場所が `![[<名前>]]` に置き換わって、閲覧モードの埋め込みの中に図が描かれる。既定の名前は最初のノードのラベル。ブロックの外・コールアウトの中のブロック・`%%` コメントの中の例では、理由の Notice を出してノートを変えない。同じ名前（大文字と小文字は区別しない）の部品ノートがあれば上書きせずに聞き直す。`Insert Mermaid block from library`：一覧から選ぶとカーソル位置に埋め込みが独立した段落として入り、描かれる。部品ノートを直すと埋め込み先の図が変わる。閉じない HTML の要素の中から離れた所に入れたら、どこに入れたかを Notice で知らせる。部品が 0 件なら空の一覧を出し、何も入れない |
| `embed-render.spec.ts` | 部品ノートの埋め込み（`![[…]]` と `![](….md)`、読み取りビューと Live Preview）と Canvas の file / text ノードで、Obsidian が Mermaid を描く（切り出しと埋め込みの前提。プラグインは呼ばない）。描画の間に `http`・`https` のリクエストか `ws`・`wss` の WebSocket が 1 件でも出たら落ちる |

固定している Obsidian 1.15.1（`manifest.json` の `minAppVersion` は 1.15.0）の描画は Pele で、Vault ごとの描画の許可は無い（`docs/product-plan.md` の「Obsidian 側の事実」）。`e2e/obsidian/launch.ts` が入れる許可（localStorage の `<vaultId>-mermaid-vault-trust`）は 1.13〜1.14 向けで、1.15 以降は読まれない。

## 手で試すとき

1. `test-vault/` を Obsidian で開く（git 管理外。本番の Vault は使わない）。
2. `.env` に `OBSIDIAN_PLUGIN_DIR=<test-vault>/.obsidian/plugins/<plugin-id>` を書く。
3. `npm run dev` を回したまま編集する。保存のたびに 3 ファイルがそこへ書き出される。

## リリース手順

1. `npm version patch`（`manifest.json` と `versions.json` も上がる）。
2. main に入ったら、`manifest.json` の version と同じタグ（`v` なし）を push する。
3. `.github/workflows/release.yml` が `npm run check` を通してから、attestation 付きで GitHub Release を作る。
4. 初回だけ、コミュニティプラグインへの提出は本人が行う。

Obsidian の審査は、ここで再現できない部分（マルウェアと依存の走査）もある。手元で通っても審査に通るとは限らないが、手元で落ちるものは必ず落ちる。
