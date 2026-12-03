/* 流星群 — 画面（大きさ・解像度） */
(function (g) {
  'use strict';
  var RS = g.RS;

  RS.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1,
    /* iPad Pro 12.9（2732×2048）でも 1 フレームの塗りが重くなりすぎないように上限を決める */
    maxPix: 4.2e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1366, h = g.innerHeight || 1024;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.75, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      /* 空の基準：地平線の高さ・空の大きさ */
      this.S = Math.sqrt(w * w + h * h);
      this.hy = h * (h > w ? 0.8 : 0.79);
      this.changed = true;
    }
  };
})(window);
