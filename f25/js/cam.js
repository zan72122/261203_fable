/* 氷山が生まれる — 画面・カメラ（ピンホール投影。x 右, y 上, z 奥。単位 m） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U;

  var V = IB.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1, maxPix: 3.0e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1366, h = g.innerHeight || 1024;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.7, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    }
  };

  /* 基準のカメラ（背景はこの位置で作る） */
  var cam = IB.cam = {
    x: 0, h: 14, z: 0, f: 1200, cx: 683, hy: 410, roll: 0, sx: 0, sy: 0,
    base: { x: 0, h: 14, z: 0, f: 1200, hy: 410 },
    layout: function () {
      var W = V.W, H = V.H, port = H > W * 1.05;
      /* たて長の画面では少し寄って、崖が小さくなりすぎないように */
      var f = port ? Math.min(W * 1.12, H * 1.0) : Math.min(W * 0.88, H * 1.17);
      var hy = H * (port ? 0.43 : 0.405);
      this.base.f = f; this.base.hy = hy; this.base.x = 0; this.base.h = 14; this.base.z = 0;
      this.cx = W * 0.5;
      this.port = port;
    },
    reset: function () { var b = this.base; this.x = b.x; this.h = b.h; this.z = b.z; this.f = b.f; this.hy = b.hy; this.roll = 0; },
    /* 世界 → 画面。out.s は 1m の画面上の長さ */
    P: function (x, y, z, out) {
      var dz = z - this.z; if (dz < 0.5) dz = 0.5;
      var s = this.f / dz;
      out.x = this.cx + (x - this.x) * s; out.y = this.hy + (this.h - y) * s; out.s = s; out.d = dz;
      return out;
    },
    sx: function (x, z) { var dz = Math.max(0.5, z - this.z); return this.cx + (x - this.x) * this.f / dz; },
    sy: function (y, z) { var dz = Math.max(0.5, z - this.z); return this.hy + (this.h - y) * this.f / dz; },
    /* 水面の行 → 奥行き */
    rowZ: function (sy) { var d = sy - this.hy; if (d < 0.3) d = 0.3; return this.z + this.f * this.h / d; },
    /* 画面の点 → 水面上の点 */
    toWater: function (sx, sy, out) {
      var d = sy - this.hy; if (d < 0.3) d = 0.3;
      var dz = this.f * Math.max(0.05, this.h) / d;
      out.z = this.z + dz; out.x = this.x + (sx - this.cx) * dz / this.f;
      return out;
    },
    /* 背景の層（基準カメラで距離 D の看板）を今のカメラで描くための変換 */
    layerT: function (D, out) {
      var b = this.base, dz = Math.max(1, D - this.z);
      var k = this.f * D / (b.f * dz);
      out.k = k;
      out.ox = this.cx - this.f * (this.x - b.x) / dz - k * this.cx;
      out.oy = this.hy + this.f * (this.h - b.h) / dz - k * b.hy;
      return out;
    }
  };

  /* 太陽（左手前の低い空） */
  IB.light = { L: (function () { var x = -0.62, y = 0.36, z = -0.7, l = Math.sqrt(x * x + y * y + z * z); return { x: x / l, y: y / l, z: z / l }; })() };
})(window);
