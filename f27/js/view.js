/* 雪見温泉 — 画面とカメラ（湯船のふちに座って、少し見下ろす目の高さ） */
(function (g) {
  'use strict';
  var YK = g.YK;
  var V = YK.view = {
    canvas: null, ctx: null, W: 1, H: 1, dpr: 1, quality: 1,
    eyeH: 1.0,          /* 目の高さ（湯面から m） */
    f: 800, cx: 0, hz: 0, /* 焦点距離(px)・画面の中心・地平線の高さ */
    portrait: false,

    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.resize();
    },
    resize: function () {
      var W = g.innerWidth || 1024, H = g.innerHeight || 768;
      var raw = Math.min(g.devicePixelRatio || 1, 2);
      var dpr = raw * this.quality;
      /* 大きな画面では画素数の上限をもうける（iPad Pro 12.9 でも重くなりすぎないように） */
      var maxPx = 3.4e6;
      if (W * H * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (W * H));
      this.W = W; this.H = H; this.dpr = dpr;
      this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
      this.portrait = H > W * 1.05;
      this.f = Math.min(H * 1.0, W * 1.25);
      this.cx = W * 0.5;
      /* 奥のふち（約5m先）が画面のまん中あたりに来るように */
      this.hz = H * 0.5 - this.f * this.eyeH / 5.0;
    },
    /* 世界の座標 (X 右, Y 上, Z 奥) → 画面 */
    px: function (X, Z) { return this.cx + this.f * X / Z; },
    py: function (Y, Z) { return this.hz + this.f * (this.eyeH - Y) / Z; },
    sc: function (Z) { return this.f / Z; },
    /* 湯面（Y=0）の上の画面の点 → 奥行き */
    zAt: function (sy) { var d = sy - this.hz; return d > 1 ? this.f * this.eyeH / d : 1e6; },
    xAt: function (sx, z) { return (sx - this.cx) * z / this.f; },
    /* 画面の端で見える横の範囲 */
    halfW: function (Z) { return this.W * 0.5 * Z / this.f; }
  };
})(window);
