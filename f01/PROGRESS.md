# f01 打ち上げ花火 — PROGRESS

- updated: 2026-12-03 01:35 UTC（WIP 1）
- branch: `claude/dazzling-hawking-7vtado`
- 置き場所: `f01/`（ルートの `index.html` は触らない。現時点でルートに index.html は存在しない）

## done
- Phase 0: リポジトリ `zan72122/261203_fable` と作業ブランチを確認。`f01/` を新規作成。
- 外部素材は不要（全て Canvas 2D のコードで描く）ことを確認。

- 設計と初版コード一式（未検証）: `index.html` / `js/core.js` `scene.js` `shells.js` `fireworks.js` `audio.js` `main.js`
  - 流れ: 玉の断面（星のつぶが見える）→ さわる → 筒へ → 小さな光が昇る → 星が一気に外へ広がり大きな花
  - 無操作でも開始約10秒で最初の大玉が自動で上がる

## next
- ヘッドレス Chromium（1194x834 @2x）で動作確認・スクリーンショット確認
- 見た目の作り込み（開花の質感、残光、にじみ、水面の映りこみ）
- 描画コストの計測と調整

## note
- 出典ページ https://www.hanabi-jpa.jp/uchiage/structure.html はこの環境のネットワーク許可外で取得不可（DNS 解決失敗）。
  玉皮・星・割薬・導火線という構造は一般的な知識に基づいて実装。

## blocked
- なし
