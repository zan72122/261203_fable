# f03 — イルミネーション いっせい点灯（5歳向け / iPad Pro 2020 横画面）

updated: 2026-12-03T00:48Z

## Phase 0 確認結果
- リポジトリ `zan72122/261203_fable` を確認（README.md のみ、ルート index.html は存在しない → 触らない）
- 作業ブランチ: `claude/adoring-goldberg-e9lkaz`
- `f03/` は未作成だったので新規作成
- 外部素材: 不要（描画は Canvas 2D のみ・コードで全自作、音は WebAudio 合成）

## 仕様メモ
- 題材: イルミネーションの一斉点灯（出典: https://www.santaland.or.jp/lighting/ ）
- 大きな変化: 暗い木々や広場 → 一面が宝石のように輝く
- 因果: 電気が流れる → たくさんの小さな電灯が光る（現実の因果のまま、スケールだけ大きく）
- 文字に頼らない / 正確な操作を求めない / グロテスク・寄生虫なし
- 開始60秒以内に一斉点灯で画面全体が輝く
- Canvas 2D のみ。Three.js/WebGL/SVG/DOM描画/外部画像・フォント・ライブラリ禁止

## done
- Phase 0: リポジトリ・f03/ 確認、PROGRESS.md 作成

## next
- Phase 1: 設計（シーン構成・点灯の因果演出・操作）
- Phase 2: f03/index.html 実装（夜の広場・木々・電球・電気の流れ・一斉点灯・にじみ/反射）
- Phase 3: ヘッドレス Chromium で動作確認・描画コスト計測・調整

## blocked
- なし
