/* 鍾乳洞 — 画面とカメラ（目の高さから水平に見る透視投影） */
(function (g) {
  'use strict';
  var CV = g.CV;
  var DEG = Math.PI / 180;

  var V = CV.view = {
    canvas: null, ctx: null,
    W: 1, H: 1, dpr: 1, quality: 1,
    f: 1, cx: 0, cy: 0,
    maxPix: 3.4e6,

    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      var q = /[?&]q=([\d.]+)/.exec(g.location.search || '');
      if (q) this.quality = parseFloat(q[1]);
      this.resize();
    },

    resize: function () {
      var W = Math.max(320, g.innerWidth || 1024), H = Math.max(240, g.innerHeight || 768);
      this.W = W; this.H = H;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      /* 画素数の上限（iPad Pro で重くなりすぎないように） */
      var lim = Math.sqrt(this.maxPix / (W * H));
      dpr = Math.min(dpr, lim) * this.quality;
      this.dpr = Math.max(0.5, dpr);
      this.canvas.width = Math.round(W * this.dpr);
      this.canvas.height = Math.round(H * this.dpr);
      /* 見たい範囲：上 20°、下 27°、左右 27° が必ず入るように */
      this.cy = H * 0.42;
      this.cx = W * 0.5;
      this.f = Math.min(W * 0.5 / Math.tan(27 * DEG), this.cy / Math.tan(20 * DEG), (H - this.cy) / Math.tan(27 * DEG));
    },

    /* 世界（m、カメラ原点・y 上・z 奥）→ 画面（CSS px） */
    sx: function (X, Z) { return this.cx + this.f * X / Z; },
    sy: function (Y, Z) { return this.cy - this.f * Y / Z; },
    /* 長さ（m）→ 画面の長さ */
    sl: function (L, Z) { return this.f * L / Z; }
  };
})(window);
