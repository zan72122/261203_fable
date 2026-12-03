# f10 巨大シャボン玉 — PROGRESS

- updated: 2026-12-03 00:50 UTC
- branch: `claude/wizardly-carson-ectyd4`
- 置き場所: `f10/`（ルート `index.html` は触らない）

## Phase 0 確認結果 (phase0-ok)
- リポジトリ `zan72122/261203_fable` を clone 済み・作業ブランチ上で書き込み可
- `f10/` は未作成だったので新規作成（ルートには `README.md` のみ、ルート `index.html` は存在せず・作らない）
- 外部素材は不要（画像・フォント・ライブラリなし、Canvas 2D のみで自作）

## 仕様メモ
- 対象: 5歳女児 / iPad Pro 2020 横画面 / 文字に頼らない / 正確な操作を求めない
- 題材: 巨大シャボン玉。輪っかに張った薄い膜 → 人を包めるほど巨大な透明の膜
- 因果: 石けんの薄い膜を引き伸ばすと大きなシャボン玉になる（一度に一つ、前後を対比）
- 出典: https://www.yumeginga.jp/exhibition/science.html
- 描画: 素の Canvas 2D のみ。膜の虹色（薄膜干渉）・光の反射・揺れ・割れる物理を現実に寄せる
- 開始60秒以内に巨大シャボン玉ができる仕掛け
- 音: WebAudio で穏やかに

## done
- Phase 0: リポジトリと f10/ の確認、PROGRESS.md 作成

## next
- Phase 1: 骨組み（index.html / Canvas ループ / 入力 / 横画面対応）
- Phase 2: 膜の描画（薄膜干渉の虹色テクスチャ、反射ハイライト、揺れ）
- Phase 3: 輪っかを引く→膜が伸びる→巨大シャボン玉、割れる物理
- Phase 4: 音・演出・性能調整・実機相当の確認

## blocked
- なし
