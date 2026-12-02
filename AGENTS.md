# Easy Mermaid 開発ハーネス

<!-- 新しいプラグインを作ったら、題名と「このプラグインで絶対に守ること」を書き換える。ほかは共通。 -->

AGENTS.md は地図。詳しい手順は docs/ に、過去の経緯は開発メモリに置き、ここは 100 行以内に保つ。

## 正本の置き場

- 何を作るか・受入条件：`docs/product-plan.md`
- 設計判断：`docs/architecture.md`
- 検証の手順と E2E ケース：`docs/harness.md`
- チケットと PR の進め方：`docs/linear-workflow.md`
- README は利用者向けだけにする。

## 進め方

- 英語で考え、日本語で報告する。分からないことは聞く。選択肢には⭐（1〜5）と理由を付ける。
- 入口は pstack の `/pstack:poteto-mode`。作業に合う playbook を選ばせる。
- 実装の前に受入条件を確かめる。直すときは再現ケースを先に作る。
- 足したテストは、修正を戻すと落ちることを確かめる。戻しても通るテストは回帰テストではない。
- 対症療法で出荷しない。回避策を入れるなら、成り立つ前提と崩れる条件を PR 本文に書く。
- 1 チケット＝1 ブランチ（worktree）＝1 エージェント。1 セッションで複数のチケットを渡り歩かない。
- 本人の判断が要るときは、問い・選択肢・推奨と理由を PR 本文の「本人の判断（未決）」節に書き、推奨で進める。後から直せないもの（保存形式・設定キー・plugin ID・コマンド ID）は実装せずに止めて聞く。

## 完了の条件（全部通るまで完了と言わない）

1. `npm run check`（lint → typecheck → 単体テスト → build → `review:obsidian`）。lint の無効化や広い抑制で逃げない。
2. 実機 E2E：`obsidian-e2e-tester` スキル（`npm run test:e2e`）。Mac では動かさない。CI の結果で確かめる。モックの成功を実機の成功と呼ばない。
3. PR を作る前に `/code-review high origin/main...HEAD`。範囲を省いた素の `/code-review` は打たない（push 済みのブランチでは対象が空のまま 0 件で通る）。指摘は同じブランチで直し、直したら 1 からやり直す。
4. PR 本文は `visual-pr` スキルで書く。

## コードの約束

- `src/main.ts` は登録とライフサイクルだけ。機能は `src/` の下のモジュールに分ける。Obsidian に依存しない処理は `src/core/` に置く。
- runtime はブラウザ互換。Node/Electron を使うなら `isDesktopOnly` を決めて manifest に書く。
- 片付けは `this.register*` に任せ、再読み込みでリスナーやタイマーを漏らさない。
- 設定は宣言型（`getSettingDefinitions()`、Obsidian 1.13 以降）で書く。
- ネットワーク通信・クラウド依存・Vault の外への書き込みは、利用者に見える理由と明示の opt-in があるときだけ。
- 依存を足す前に、必要性とバンドルの増え方を PR に書く。足したら `npm run review:obsidian` で審査に引っかからないか見る。
- 整形は eslint（`@stylistic`）が持つ。編集のたびに Claude のフックが、コミットのたびに pre-commit が `eslint --fix` をかける。

## 触らないもの

- `manifest.json` の `id`、リリース済みのコマンド ID、保存形式は変えない。
- 本番の Vault をテストに使わない。手で試すのは `test-vault/`（git 管理外）だけ。
- `main.js`、`node_modules/`、`e2e-results/`、`artifacts/`、`memory/` をコミットしない。
- タグ打ち・リリース・main への直接 push は本人の指示があるときだけ。

## 開発メモリ

- セッション開始時に `bm tool read-note corrections/lessons --project easy-mermaid-memory` を読む（ファイルは開きに行かない。`memory/` は git 管理外で worktree には無い。`bm` かプロジェクトが無い環境では飛ばす）。
- 終わったら `memory-manager` スキルで残す。ミスはその場で `corrections/inbox` に足す。

## このプラグインで絶対に守ること

- Markdown のノートが唯一の正本。```mermaid ブロックの中身を、利用者の明示の操作なしに書き換えない（GUI で作った物も、最終形はノートの中の Mermaid テキスト）。
- 部品として切り出した Mermaid は、普通の Markdown ノート（```mermaid ブロック入り）として保存する。独自形式のファイルや隠しデータベースに閉じ込めない（プラグインを外しても読める）。
- GUI で図を組む間は、図そのものがいつも見えていて、変えるたびに描き直される。コードは見られるが、主役は図。入力欄を動かしても図が隠れない配置にする。
- Obsidian 標準の Mermaid 描画（1.15 以降は Pele）を壊さない。既定では置き換えない。別のレンダラでノートの描画を変えるのは、設定で明示の opt-in をしたときだけ。
- オーナーの Obsidian（CLI のソケット `~/.obsidian-cli.sock`・画面・Vault・設定・HOME）に触れない。実機 E2E と手元の実機起動は、専用の HOME と専用の user-data-dir を持つ Obsidian だけ。手元の Mac では既定で回さず、CI（Linux）で確かめる。
- 部品の保存は Vault の中だけで済ませる。0.3.0 の AI は通信しないエージェントファースト（エージェントが部品ノートを書く）。AI サービスへの送信を含め、通信は「コードの約束」のとおり、利用者に見える理由と明示の opt-in があるときだけ。
