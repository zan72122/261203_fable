# f13 オジギソウのおじぎ — PROGRESS

- updated: 2026-12-03T02:31Z
- branch: `claude/vibrant-davinci-hr9y3z`
- 置き場所: `f13/` (ルート index.html は触らない / ルートに index.html は元々無い)
- 状態: 実装中 (遊びの一巡が動作: バッタが来る→触る→合図→葉が閉じる→バッタが跳ぶ→花が咲く)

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
- WIP: js/scene.js (自前の透視投影・ぼけた庭の土・地面に落ちる影)、js/plant.js (枝6本・葉14枚・羽片・小葉919対、
  合図の道のりを木構造の距離で計算し一定速度で伝える、主葉枕はばねで揺れて止まる)、js/render.js (奥行き順の描画)
- ヘッドレス Chromium で 触る → 光が伝わる → 小葉が順に閉じる → 葉が垂れ下がる を確認
- WIP: js/visitors.js (バッタ4種・チョウ・波紋・ヒントの手)、js/audio.js (WebAudio 合成の穏やかな音)、js/main.js (入力・遊びの流れ・性能ガバナ)
- 早回し自動プレイ (?speed=3, 実時間60秒): 10回クリア・花7つ開花・チョウ2匹・JSエラーなし

## next
- チョウの形を実物寄りに、見た目の磨き込み (小葉の質感・閉じた葉の色)
- 長押し・なでる の確認、性能計測 (高解像度)、iPad 想定のリサイズ確認
- ヘッドレス Chromium で検証

## blocked
- なし
