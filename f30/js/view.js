/* ろくろ陶芸 — 画面とカメラ（少し見下ろす正射影。単位は cm） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U;
  var DEG = Math.PI / 180;
  var V = RK.view = { W: 800, H: 600, dpr: 1, quality: 1, canvas: null, ctx: null, portrait: false };

  /* 見下ろす角度 */
  V.T = 24 * DEG;

  /* カメラ：cx, cy はろくろの中心（高さ0）の画面位置、k は 1cm の画面px */
  V.cam = { cx: 400, cy: 400, k: 20, sinT: Math.sin(V.T), cosT: Math.cos(V.T) };
  V.makeCam = function (cx, cy, k, T) { return { cx: cx, cy: cy, k: k, sinT: Math.sin(T), cosT: Math.cos(T) }; };

  V.init = function (canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.resize();
  };

  V.resize = function () {
    var vv = g.visualViewport;
    var W = Math.max(320, Math.round(g.innerWidth || (vv && vv.width) || 800));
    var H = Math.max(320, Math.round(g.innerHeight || (vv && vv.height) || 600));
    var dpr = Math.min(g.devicePixelRatio || 1, 2) * this.quality;
    /* 画素数の上限（iPad Pro 12.9 の全画素は重いので少し控える） */
    var maxPx = 3.0e6 * this.quality * this.quality;
    if (W * H * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (W * H));
    dpr = Math.max(0.6, dpr);
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
    this.portrait = H > W * 1.05;
    this.layout();
  };

  V.layout = function () {
    var W = this.W, H = this.H, c = this.cam, sinT = Math.sin(this.T);
    var k = this.portrait ? Math.min(W * 0.029, H * 0.026) : Math.min(W * 0.028, H * 0.034);
    c.k = k; c.cx = W * 0.5;
    c.cy = this.portrait ? H * 0.71 : H * 0.765;
    c.sinT = sinT; c.cosT = Math.cos(this.T);
    this.wheelCam = U ? { cx: c.cx, cy: c.cy, k: c.k, sinT: c.sinT, cosT: c.cosT } : c;
  };

  /* 世界座標(cm) → 画面 */
  V.sx = function (cam, x) { return cam.cx + x * cam.k; };
  V.sy = function (cam, y, z) { return cam.cy - y * cam.k * cam.cosT + z * cam.k * cam.sinT; };
})(window);
