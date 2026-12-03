/* 雲海 — 画面とカメラ（山頂に立つ人の目） */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, Wd = UK.world;
  var V = UK.view = {
    canvas: null, ctx: null,
    cssW: 0, cssH: 0, dpr: 1, quality: 1, W: 0, H: 0,
    f: 1, cx: 0, hy: 0, yaw: 0, cyw: 1, syw: 0, portrait: false,
    MAXPX: 3.4e6
  };
  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var cw = g.innerWidth || 1024, ch = g.innerHeight || 768;
    V.cssW = cw; V.cssH = ch;
    var dpr = Math.min(g.devicePixelRatio || 1, 2) * V.quality;
    if (cw * ch * dpr * dpr > V.MAXPX) dpr = Math.sqrt(V.MAXPX / (cw * ch));
    V.dpr = dpr;
    V.W = Math.round(cw * dpr); V.H = Math.round(ch * dpr);
    V.canvas.width = V.W; V.canvas.height = V.H;
    V.portrait = ch > cw * 1.05;
    /* 横向き: 水平に約54度。縦向き: 少し狭く、太陽が入るように右へ向く */
    V.f = V.portrait ? V.H * 0.80 : Math.max(V.W * 0.98, V.H * 1.3);
    V.cx = V.W * 0.5;
    V.hy = V.H * (V.portrait ? 0.40 : 0.365);
    V.yaw = V.portrait ? 7 * U.DEG : 0;
    V.cyw = Math.cos(V.yaw); V.syw = Math.sin(V.yaw);
    V.k = V.W / V.cssW; /* 画面1px（CSS）あたりの実画素 */
  };
  /* 世界の点 → 画面（実画素）。z<=0 なら null */
  V.proj = function (X, Y, Z, out) {
    /* カメラ座標（前方 zc, 横 xc） */
    var zc = Z * V.cyw + X * V.syw, xc = X * V.cyw - Z * V.syw;
    if (zc <= 1) return null;
    var d2 = X * X + Z * Z, drop = d2 / (2 * Wd.R_EFF);
    out = out || {};
    out.x = V.cx + xc / zc * V.f;
    out.y = V.hy + (Wd.CAM_H - Y + drop) / zc * V.f;
    out.z = zc;
    return out;
  };
  /* 画面の向き（実画素）→ 世界での向き（前方の奥行き1あたり） */
  V.dir = function (sx, out) {
    var kx = (sx - V.cx) / V.f;
    out = out || {};
    out.kx = kx; out.q = Math.sqrt(1 + kx * kx);
    out.dx = kx * V.cyw + V.syw; out.dz = V.cyw - kx * V.syw;
    return out;
  };
  /* 方位（ラジアン、東=0・右が正）と高度 → 画面 */
  V.projDir = function (az, el, out) {
    var a = az - V.yaw;
    if (Math.cos(a) <= 0.01) return null;
    out = out || {};
    out.x = V.cx + Math.tan(a) * V.f;
    out.y = V.hy - Math.tan(el) / Math.cos(a) * V.f;
    return out;
  };
})(window);
