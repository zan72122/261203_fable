# f04 かみなりあめ（雷雨）— PROGRESS

- updated: 2026-12-03 00:50 UTC
- branch: `claude/kind-wright-u5ydd6`
- 置き場所: `f04/`（ルート `index.html` は触らない）

## Phase 0 確認結果（OK）

- リポジトリ `zan72122/261203_fable` を clone 済み・作業ブランチ checkout 済み・push 可能
- `f04/` は未作成だったので新規作成（ルートには `README.md` のみ、ルート `index.html` は存在しない／作らない）
- 外部素材: 不要（画像・フォント・ライブラリは一切使わず、Canvas 2D で全てコード描画）

## 仕様メモ

- 対象: 5歳女児 / iPad Pro 2020 横画面 / 文字に頼らない / 正確な操作を求めない
- 題材: 雷雨。明るい空 → 黒い雲・大粒の雨・稲妻
- 因果: 大きな雲の中に電気がたまると雷が光る（出典: 気象庁 FAQ https://www.jma.go.jp/jma/kishou/know/faq/faq1.html ）
- 描画: 素の Canvas 2D のみ（Three.js / WebGL / SVG / DOM描画 / ゲームエンジン禁止）
- 窓から実在の雷雨を見るように再現。雲・雨・水たまりの質感と物理は現実寄り
- 稲妻は激しく点滅させない（穏やかな立ち上がりと減衰）。音も穏やか（雷鳴は低く小さく）
- 開始60秒以内に、操作しなくても空が黒い雲に覆われ雷雨になる
- 変化は一度に一つ、前後がはっきり対比できる

## done

- [x] Phase 0: リポジトリ / f04 確認、PROGRESS.md 作成

## next

- [ ] Phase 1: 骨組み（index.html / canvas / ループ / 入力 / 段階進行）
- [ ] Phase 2: 空・雲（積雲 → 積乱雲）の描画
- [ ] Phase 3: 雨・窓ガラスの水滴・水たまり（波紋と映り込み）
- [ ] Phase 4: 雲の中の電気と稲妻（穏やかな発光）
- [ ] Phase 5: 音（WebAudio 合成、穏やか）
- [ ] Phase 6: 実機相当の表示確認（1366x1024）と描画コスト調整

## blocked

- なし
