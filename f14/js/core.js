// core.js — 名前空間・ユーティリティ・画面レイアウト・現場(サイト)の定義
(function () {
  'use strict';
  var G = window.G = {};
  G.TAU = Math.PI * 2;
  G.DEG = Math.PI / 180;
  G.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  G.lerp = function (a, b, t) { return a + (b - a) * t; };
  G.smooth = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); };
  G.wrap = function (a) { while (a > Math.PI) a -= G.TAU; while (a <= -Math.PI) a += G.TAU; return a; };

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
  // 整数ハッシュ → [0,1)
  G.hash = function (n) {
    n = (n | 0) * 374761393 + 668265263;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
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
  G.pack = function (c) { return (G.clamp(Math.round(c[0]), 0, 255) << 16) | (G.clamp(Math.round(c[1]), 0, 255) << 8) | G.clamp(Math.round(c[2]), 0, 255); };
  G.unpack = function (p) { return [(p >> 16) & 255, (p >> 8) & 255, p & 255]; };
  G.pcss = function (p, k) {
    k = k || 1;
    return 'rgb(' + Math.min(255, Math.round(((p >> 16) & 255) * k)) + ',' + Math.min(255, Math.round(((p >> 8) & 255) * k)) + ',' + Math.min(255, Math.round((p & 255) * k)) + ')';
  };

  // 画面: ワールドは m 単位 / x 右 / y 下 / 原点 = 旋回中心の真下の元の地面
  var V = G.view = { W: 0, H: 0, dpr: 1, S: 60, P: 120, cx: 0, gy: 0, WD: 0, HD: 0, cxD: 0, gyD: 0, q: 1 };
  G.UNDER = 5.6;          // 地面より下に見せる深さ [m]
  G.layout = function (W, H) {
    V.W = W; V.H = H;
    var raw = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    // バッキングストアは約 4.6M px までに抑える (iPad Pro 12.9" で x1.8 程度)
    var cap = Math.sqrt(4.6e6 / (W * H));
    V.dpr = Math.max(0.75, Math.min(raw, cap) * V.q);
    if (G.forceDpr) V.dpr = G.forceDpr;
    var S = Math.min(W / 19.6, H / 13.2);
    V.S = S; V.P = S * V.dpr;
    V.WD = Math.round(W * V.dpr); V.HD = Math.round(H * V.dpr);
    V.cxD = Math.round(V.WD / 2);
    var sky = V.HD / V.P - G.UNDER;                                    // 縦長の画面では、あまった高さを空と地下へ半分ずつ
    if (sky > 9.2) sky = 9.2 + (sky - 9.2) * 0.5;
    V.gyD = Math.round(sky * V.P);
    V.cx = V.cxD / V.dpr; V.gy = V.gyD / V.dpr;
    V.halfW = V.WD / 2 / V.P;          // 見えている半幅 [m]
    V.skyH = V.gyD / V.P;              // 地面より上に見える高さ [m]
  };
  G.wx = function (x) { return V.cxD + x * V.P; };   // world → device px
  G.wy = function (y) { return V.gyD + y * V.P; };
  // CSS px → world
  G.toWorld = function (px, py) { return [(px * V.dpr - V.cxD) / V.P, (py * V.dpr - V.gyD) / V.P]; };

  // 現場の種類: 土の色・安息角(ゆるい土)・切り立てられる角度(地山)・ふくらみ率 がちがう
  //  → 同じように掘っても穴と山の形・色・見つかる物が変わる
  G.SITES = [
    {
      id: 'meadow', repose: 35, insitu: 64, swell: 1.2, rockTop: 4.35, water: 0, sticky: 0.4,
      sky: ['#3a86d6', '#86c1ec', '#d9eef8'], sun: [0.15, 0.13], haze: [214, 236, 246],
      layers: [
        { d: 0.42, c: [70, 50, 36], var: 10, peb: 0.15, roots: 1 },
        { d: 1.55, c: [124, 88, 58], var: 12, peb: 0.6 },
        { d: 2.85, c: [166, 124, 78], var: 12, peb: 0.5 },
        { d: 4.35, c: [132, 118, 100], var: 16, peb: 4.0 }
      ],
      rock: [94, 94, 100],
      plane: [[118, 168, 70], [86, 140, 52]], bare: [128, 96, 66],
      grass: ['#2f7d32', '#4c9a3c', '#7fbf4d'], flowers: ['#ffffff', '#ffe36b', '#f7a8c8'],
      items: ['stone', 'crystal', 'pot', 'marble']
    },
    {
      id: 'sand', repose: 31, insitu: 45, swell: 1.08, rockTop: 4.6, water: 2.05, sticky: 0.05,
      sky: ['#2f93dc', '#8fd3f2', '#f2f6ea'], sun: [0.84, 0.14], haze: [236, 244, 240],
      layers: [
        { d: 0.22, c: [206, 182, 134], var: 8, peb: 0.1, roots: 0.4 },
        { d: 2.05, c: [226, 204, 154], var: 9, peb: 0.25 },
        { d: 3.5, c: [176, 152, 110], var: 10, peb: 0.5 },
        { d: 4.6, c: [150, 136, 112], var: 12, peb: 3.0 }
      ],
      rock: [104, 100, 100],
      plane: [[226, 206, 158], [212, 190, 142]], bare: [196, 172, 126],
      grass: ['#6f9a48', '#96b65a', '#b9c873'], flowers: ['#ffffff', '#ffd7e6'],
      items: ['conch', 'scallop', 'seaglass', 'chest']
    },
    {
      id: 'clay', repose: 40, insitu: 74, swell: 1.25, rockTop: 4.1, water: 0, sticky: 1,
      sky: ['#4a7fc4', '#9fc3e4', '#f6e3c8'], sun: [0.2, 0.18], haze: [240, 222, 200],
      layers: [
        { d: 0.36, c: [90, 56, 40], var: 9, peb: 0.2, roots: 1 },
        { d: 1.8, c: [168, 82, 50], var: 11, peb: 0.4 },
        { d: 3.05, c: [192, 114, 62], var: 11, peb: 0.4 },
        { d: 4.1, c: [178, 152, 126], var: 13, peb: 2.4 }
      ],
      rock: [98, 90, 88],
      plane: [[170, 150, 84], [146, 124, 66]], bare: [150, 84, 56],
      grass: ['#7a8a34', '#a7a43e', '#d0b04c'], flowers: ['#e8742c', '#d9422a', '#f2b23a'],
      items: ['ammonite', 'geode', 'gold', 'leaf']
    }
  ];
  G.HOLE_GOAL = 7.0;      // この広さ [m²] (断面) の穴ができたら完成
})();
