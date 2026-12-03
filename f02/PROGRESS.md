# f02 — 巨大噴水ショー（5歳女児向け / iPad Pro 2020 横画面）

- updated: 2026-12-03T00:48Z
- branch: `claude/lucid-einstein-ofc1p4`
- 置き場所: `f02/`（ルート index.html は触らない）

## Phase 0 確認結果

- リポジトリ `zan72122/261203_fable` : clone 済み・作業ブランチ上で書き込み可（OK）
- `f02/` : 未作成だったため新規作成（既存ファイルとの衝突なし）
- ルート `index.html` : 現時点で存在しない（今後も作成・変更しない）
- 外部素材 : 不要（描画は素の Canvas 2D、音は WebAudio で合成、画像・フォント・ライブラリなし）

## 仕様メモ

- 題材: 巨大噴水ショー（出典: https://www.yomiuriland.com/jewellumination/fountain/ ）
- 大きな変化: 静かな池 → 高く吹き上がる水と虹色の光
- 単純な因果: 機械（ポンプ）で水を強く押し出す → 水が高く上がる
- 文字に頼らない / 正確な操作を求めない / グロテスク・寄生虫なし
- 開始 60 秒以内に必ず巨大噴水が吹き上がる
- 描画: Canvas 2D のみ（Three.js / WebGL / SVG / DOM描画 / Phaser / PixiJS 等は不使用）

## done

- Phase 0: リポジトリと f02/ の確認、PROGRESS.md 作成

## next

- 設計（シーン構成・因果の見せ方・操作）
- 夜の池と背景の描画、水粒子の物理（放物線・飛沫）、照明
- ポンプ機械と操作、段階的な変化、60 秒以内の大噴水
- 音（穏やか）、iPad 向け最適化、動作確認

## blocked

- なし
