# f16 タンポポのわたげ — PROGRESS

- updated: 2026-12-03 (UTC) WIP-1
- branch: claude/festive-euler-9e54vj
- status: 実装中（遊べる状態の初版あり）

## done
- Phase 0: リポジトリ確認OK（ルートに README.md / index.html / f01〜f12。f16/ は無かったので新規作成）。ルート index.html は触らない
- f16/index.html + js/（util, wind, dandelion, seeds, scene, grass, critters, audio, main）を素の Canvas 2D で作成
- タンポポ1株の一生：花 →（タッチ）とじる → 花茎がたおれる → 高くおきあがる → 白い筆先 → 綿毛の球 → 種が飛ぶ → はだかの花床 → かれる
- 種は抵抗の大きい落下（終端速度）＋乱流（流れ関数の渦）＋突風＋指の風で飛ぶ。落ちた所から新しい株が育つ（白い花の種からは白い花）
- 45秒までに大きな風が来て、野原じゅうの綿毛が一面に飛ぶ
- 音は WebAudio で合成（風・鐘・木琴・息・小鳥）

## next
- 見た目の作り込み（花の中心、葉、草、背景）、種の散らばり方、突風のタイミング調整、ヒントの手、速度の確認

## blocked
- 出典ページ museum.yokosuka.kanagawa.jp はこの環境から名前解決できず読めない（ENOTFOUND）。外部素材は不要なので、一般的なタンポポの知識（花→閉じる→花茎が倒れる→高く起き上がる→綿毛→風で散布）で実装
