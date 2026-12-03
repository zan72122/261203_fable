# f13 オジギソウのおじぎ — PROGRESS

- updated: 2026-12-03T02:16Z
- branch: `claude/vibrant-davinci-hr9y3z`
- 置き場所: `f13/` (ルート index.html は触らない / ルートに index.html は元々無い)
- 状態: 実装中 (index.html / util.js / sprites.js 作成済み)

## Phase 0 確認結果
- リポジトリ `zan72122/261203_fable` clone 済み・作業ブランチ `claude/vibrant-davinci-hr9y3z` checkout 済み: OK
- `f13/` は未存在だったので新規作成: OK (既存は `f09/` と `README.md` のみ)
- 外部素材: 不要 (描画は素の Canvas 2D で全て自作、音は WebAudio 合成、外部画像/フォント/ライブラリなし)
- 出典ページ (saitama-u.ac.jp) はこの実行環境から取得できなかった (curl: proxy 403 / WebFetch: DNS 解決不可)。
  論文側 (nature.com) も同様に取得不可。ページの数値は引用せず、オジギソウの一般的な性質
  (触る→植物の中を合図が伝わる→小葉が上向きに閉じる→葉柄の付け根の葉枕で葉がおじぎする→時間をかけて開き直る) に基づいて実装する。

## done
- Phase 0 (phase0-ok): リポジトリ・f13/ 確認、PROGRESS.md 作成
- WIP: index.html、js/util.js、js/sprites.js (小葉の光り方別スプライト・合図の光・花・つぼみ)

## next
- 設計を固める (3D の自前投影 + Canvas 2D スプライトで実物のオジギソウを再現)
- 植物モデル (茎・葉柄・羽片・小葉・葉枕)、合図の伝播、折りたたみ・垂れ下がりの動き
- 操作 (触る / 長く触る)、音、ヒント、繰り返し遊べる仕掛け
- ヘッドレス Chromium で検証

## blocked
- なし
