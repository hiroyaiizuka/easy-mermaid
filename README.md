# Easy Mermaid

Build Mermaid diagrams from a GUI and reuse them like building blocks.

Obsidian で、Mermaid 記法を書かずに GUI で図を作り、作った図をレゴブロックのように貯めて使い回せるようにするプラグインです。

> 開発中です。まだ利用できる機能はありません。

Obsidian 1.15.0 以上が必要です。

## 開発

```sh
npm install
npm run dev        # ビルドを監視して main.js を作り直す
npm run check      # lint → typecheck → 単体テスト → build → review:obsidian
npm run test:e2e   # 本物の Obsidian で E2E（Linux / CI 向け）
```

## ライセンス

MIT
