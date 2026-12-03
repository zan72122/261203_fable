/* ガラス吹き工房 — 画面の大きさ・解像度・配置 */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U;

  var V = GB.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1, maxPix: 3.4e6, quality: 1,
    gq: 0.8,          /* ガラスを1画素ずつ計算するときの細かさ（CSS px あたり） */
    s: 39,            /* 1cm が何 px か */
    portrait: false,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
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
      this.portrait = h > w * 1.05;
      this.layout();
      this.changed = true;
    },
    /* 工房の配置（画面の割合 → px） */
    layout: function () {
      var W = this.W, H = this.H;
      /* 花瓶（長さ約19cm・太さ約12cm）が竿の先から左へ収まる大きさ */
      this.s = Math.min(W * 0.53 / 20.5, H * 0.48 / 12.5);
      var L = this.L = {};
      if (this.portrait) {
        L.tipX = W * 0.70; L.tipY = H * 0.50;
        L.holeX = W * 0.22; L.holeY = H * 0.30; L.holeR = Math.min(W, H) * 0.13;
        L.furnR = W * 0.44; L.furnT = H * 0.10; L.furnB = H * 0.72;
        L.floorY = H * 0.74;
        L.yokeX = W * 0.90;
      } else {
        L.tipX = W * 0.665; L.tipY = H * 0.53;
        L.holeX = W * 0.19; L.holeY = H * 0.36; L.holeR = H * 0.125;
        L.furnR = W * 0.37; L.furnT = H * 0.08; L.furnB = H * 0.80;
        L.floorY = H * 0.80;
        L.yokeX = W * 0.86;
      }
      /* 竿はほんの少し傾ける（先がやや下） */
      L.tilt = 0.045;
      L.ax = -Math.cos(L.tilt); L.ay = Math.sin(L.tilt);
    }
  };

  /* 2つの場面（工房／窓辺の棚）を横にすべらせて切りかえる */
  GB.cam = { pan: 0, target: 0 };
})(window);
