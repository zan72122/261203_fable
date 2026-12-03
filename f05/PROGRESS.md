# f05 「ゆきが つもる」 PROGRESS

- updated: 2026-12-03 00:50 UTC
- branch: `claude/confident-dijkstra-vcg7ws`
- phase: 0 (確認) → 1 (実装開始)

## Phase 0 確認結果
- リポジトリ `zan72122/261203_fable` をクローン済み・作業ブランチ確認 OK
- ルートは `README.md` のみ。ルート `index.html` は存在しない(今後も触らない・作らない)
- `f05/` は未作成だったため新規作成(このファイルが最初のファイル)
- 外部素材: 不要(画像・フォント・ライブラリは一切使わず、Canvas 2D でコード描画)
- 確認用: Node v22 / Playwright + Chromium がコンテナにあり、iPad Pro 横画面相当で動作確認可能

## 仕様メモ
- 対象: 5歳女児 / iPad Pro 2020 横画面 / 文字に頼らない / 正確な操作を求めない
- 題材: 雪が積もる。緑の草・茶色の地面 → 一面の真っ白な雪景色
- 因果(1つだけ): 寒くて雪が溶けないと、どんどん積み重なる
- 出典: https://www.jma.go.jp/jma/kishou/know/faq/faq1.html
- 描画: 素の Canvas 2D のみ(Three.js/WebGL/SVG/DOM描画/各種エンジン禁止)
- 開始60秒以内に、自動で雪が降り始め景色が白く変わり始める
- 音: WebAudio で穏やかに(自作合成)

## done
- Phase 0: リポジトリ / f05 確認、PROGRESS.md 作成

## next
- 設計(シーン構成・積雪モデル・操作)→ f05/index.html 実装
- Playwright でスクリーンショット確認、描画コスト計測

## blocked
- なし
