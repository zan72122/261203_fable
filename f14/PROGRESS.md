# f14 ショベルカーのあなほり — PROGRESS

- updated: 2026-12-03T01:37Z
- branch: `claude/zealous-darwin-pe7hlz`
- 置き場所: `f14/` (ルート index.html は触らない)
- 状態: Phase 0 完了、実装開始

## Phase 0 確認結果
- リポジトリ `zan72122/261203_fable` clone 済み・作業ブランチ `claude/zealous-darwin-pe7hlz` checkout 済み: OK
- `f14/` は未存在だったので新規作成: OK (既存は `f09/` とルート `index.html` / `README.md` のみ)
- 外部素材: 不要 (描画は素の Canvas 2D で全て自作、音は WebAudio 合成、外部画像/フォント/ライブラリなし)
- 出典ページ (https://www.komatsu.jp/ja/kidzania/) はこの実行環境のネットワーク許可外 (proxy 403) で取得できず。
  内容を推測で引用はしない。油圧ショベルの一般的な構造 (ブーム/アーム/バケット/油圧シリンダー/旋回体/クローラ) に基づいて実装する。

## done
- Phase 0 (phase0-ok)

## next
- 設計 (操作・因果・繰り返し遊べる仕掛け) → 地形と土の物理 → ショベルカー描画 → 操作 → 音 → 検証

## blocked
- なし
