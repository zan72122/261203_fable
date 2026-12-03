# f14 ショベルカーのあなほり — PROGRESS

- updated: 2026-12-03T02:37Z
- branch: `claude/zealous-darwin-pe7hlz`
- 置き場所: `f14/` (ルート index.html は触らない)
- 状態: 全モジュール初稿完了 (未検証)。モデル切替後に再開

## Phase 0 確認結果
- リポジトリ `zan72122/261203_fable` clone 済み・作業ブランチ `claude/zealous-darwin-pe7hlz` checkout 済み: OK
- `f14/` は未存在だったので新規作成: OK (既存は `f09/` とルート `index.html` / `README.md` のみ)
- 外部素材: 不要 (描画は素の Canvas 2D で全て自作、音は WebAudio 合成、外部画像/フォント/ライブラリなし)
- 出典ページ (https://www.komatsu.jp/ja/kidzania/) はこの実行環境のネットワーク許可外 (proxy 403) で取得できず。
  内容を推測で引用はしない。油圧ショベルの一般的な構造 (ブーム/アーム/バケット/油圧シリンダー/旋回体/クローラ) に基づいて実装する。

## done
- Phase 0 (phase0-ok)
- core.js (レイアウト・現場3種の定義), terrain.js (高さ場+ほぐれた土の色層+安息角の崩れ+地下水)
- scene.js (空・遠景・地層キャッシュ・変化した列だけ再描画), machine.js (油圧ショベル: IK・油圧の動き・掘削・こぼれ・3D旋回描画)
- items.js (宝物12種), fx.js (土の粒が着地して積もる), op.js (タップ/なぞりを動作へ), audio.js, game.js (メニュー・HUD・比較写真・ループ)

## next
- ヘッドレス Chromium で起動確認 → 見た目と操作の調整 → 性能確認

## blocked
- なし
