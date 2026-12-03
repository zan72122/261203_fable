// core.js — 名前空間・ユーティリティ・画面レイアウト・現場(サイト)の定義
(function () {
  'use strict';
  var G = window.G = {};
  G.TAU = Math.PI * 2;
  G.DEG = Math.PI / 180;
  G.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  G.lerp = function (a, b, t) { return a + (b - a) * t; };
  G.smooth = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); };

  // 再現できる乱数 (mulberry32)
  G.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  // 1次元・2次元のバリューノイズ
  G.noise1 = function (seed) {
    var r = G.rng(seed), tab = new Float32Array(256);
    for (var i = 0; i < 256; i++) tab[i] = r();
    return function (x) {
      var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      var a = tab[i & 255], b = tab[(i + 1) & 255];
      return a + (b - a) * u;
    };
  };
  G.noise2 = function (seed) {
    var r = G.rng(seed), tab = new Float32Array(4096);
    for (var i = 0; i < 4096; i++) tab[i] = r();
    return function (x, y) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var x0 = ix & 63, x1 = (ix + 1) & 63, y0 = (iy & 63) << 6, y1 = ((iy + 1) & 63) << 6;
      var a = tab[x0 + y0], b = tab[x1 + y0], c = tab[x0 + y1], d = tab[x1 + y1];
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
  };

  G.mkCanvas = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  };
  G.css = function (c, a) {
    var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
    return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };
  G.mix = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  G.shade = function (c, k) { return [G.clamp(c[0] * k, 0, 255), G.clamp(c[1] * k, 0, 255), G.clamp(c[2] * k, 0, 255)]; };

  // 画面: ワールドは m 単位 / x 右 / y 下 / 原点 = 旋回中心の真下の元の地面
  var V = G.view = { W: 0, H: 0, dpr: 1, S: 60, P: 120, cx: 0, gy: 0, WD: 0, HD: 0, cxD: 0, gyD: 0 };
  G.layout = function (W, H) {
    V.W = W; V.H = H;
    V.dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (G.forceDpr) V.dpr = G.forceDpr;
    var S = Math.min(W / 19.5, H / 13.4);
    V.S = S; V.P = S * V.dpr;
    V.WD = Math.round(W * V.dpr); V.HD = Math.round(H * V.dpr);
    V.cxD = Math.round(V.WD / 2);
    V.gyD = Math.round(V.HD - 5.7 * V.P);
    V.cx = V.cxD / V.dpr; V.gy = V.gyD / V.dpr;
    V.halfW = V.WD / 2 / V.P;          // 見えている半幅 [m]
    V.skyH = V.gyD / V.P;              // 地面より上に見える高さ [m]
  };
  G.wx = function (x) { return V.cxD + x * V.P; };   // world → device px
  G.wy = function (y) { return V.gyD + y * V.P; };

  // 現場の種類: 土の色・安息角(ゆるい土)・切り立てる角度(地山)がちがう → 穴と山の形が変わる
  G.SITES = [
    {
      id: 'meadow', repose: 35, insitu: 70, swell: 1.12,
      sky: ['#3d8bd9', '#8fc6ee', '#dff0f9'], sun: [0.16, 0.14], warm: 0.0,
      layers: [
        { d: 0.42, c0: [72, 51, 35], c1: [58, 41, 28], grain: 13, peb: 0.3 },
        { d: 1.75, c0: [128, 91, 58], c1: [112, 79, 50], grain: 12, peb: 1.0 },
        { d: 3.35, c0: [164, 117, 70], c1: [146, 102, 61], grain: 10, peb: 0.8 },
        { d: 5.25, c0: [118, 107, 95], c1: [98, 89, 80], grain: 16, peb: 3.2 }
      ],
      rock: [[84, 86, 92], [62, 64, 70]],
      loose: [126, 90, 58], pebble: [[150, 144, 134], [120, 112, 100], [176, 166, 150]],
      grass: ['#2f7d32', '#4c9a3c', '#7fbf4d'], flowers: ['#ffffff', '#ffe36b', '#f7a8c8'],
      far: 'meadow'
    },
    {
      id: 'sand', repose: 30, insitu: 46, swell: 1.06,
      sky: ['#3f9bdc', '#9ad7f0', '#f3f6ea'], sun: [0.80, 0.16], warm: 0.1,
      layers: [
        { d: 0.22, c0: [196, 170, 120], c1: [186, 160, 112], grain: 12, peb: 0.2 },
        { d: 1.6, c0: [226, 202, 150], c1: [214, 188, 136], grain: 14, peb: 0.6 },
        { d: 3.3, c0: [196, 166, 108], c1: [178, 148, 94], grain: 12, peb: 0.9 },
        { d: 5.25, c0: [160, 142, 108], c1: [140, 124, 96], grain: 16, peb: 2.6 }
      ],
      rock: [[98, 96, 98], [74, 72, 76]],
      loose: [214, 188, 136], pebble: [[236, 228, 212], [200, 184, 160], [168, 150, 130]],
      grass: ['#6f9a48', '#96b65a', '#c3cf7a'], flowers: ['#ffffff', '#ffd7e6'],
      far: 'sea'
    },
    {
      id: 'clay', repose: 39, insitu: 82, swell: 1.15,
      sky: ['#4a86c8', '#a9cbe6', '#f6e7cf'], sun: [0.22, 0.20], warm: 0.25,
      layers: [
        { d: 0.36, c0: [92, 54, 38], c1: [80, 46, 32], grain: 12, peb: 0.3 },
        { d: 1.9, c0: [170, 84, 50], c1: [154, 74, 44], grain: 11, peb: 0.7 },
        { d: 3.5, c0: [192, 110, 62], c1: [174, 96, 54], grain: 10, peb: 0.7 },
        { d: 5.25, c0: [130, 96, 78], c1: [112, 82, 68], grain: 15, peb: 2.4 }
      ],
      rock: [[86, 78, 76], [64, 58, 58]],
      loose: [166, 86, 52], pebble: [[168, 150, 140], [132, 112, 100], [190, 170, 150]],
      grass: ['#6c7f2c', '#9aa23a', '#cdb548'], flowers: ['#e8742c', '#d9422a', '#f2b23a'],
      far: 'autumn'
    }
  ];
})();
