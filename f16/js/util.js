'use strict';
// 共通ユーティリティ（数学・乱数・オフスクリーンキャンバス）
var TP = window.TP = {};

TP.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
TP.lerp = function (a, b, t) { return a + (b - a) * t; };
TP.smooth = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); };
TP.easeOut = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return 1 - (1 - t) * (1 - t) * (1 - t); };
TP.easeIn = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t; };
TP.easeInOut = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
TP.rand = function (a, b) { return a + Math.random() * (b - a); };
TP.pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };

// 種つき乱数（植物ごとに形を固定するため）
TP.rng = function (seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// 1次元のなめらかなノイズ（突風のゆらぎなど）
TP.noise1 = (function () {
  var p = new Float32Array(256);
  for (var i = 0; i < 256; i++) p[i] = Math.random() * 2 - 1;
  return function (x) {
    var i0 = Math.floor(x), f = x - i0;
    var a = p[i0 & 255], b = p[(i0 + 1) & 255];
    var u = f * f * (3 - 2 * f);
    return a + (b - a) * u;
  };
})();

TP.makeCanvas = function (w, h) {
  var c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

// 色の補間 [r,g,b] -> 'rgb(...)'
TP.mix = function (a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};
TP.rgb = function (c, a) {
  if (a === undefined) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
  return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')';
};

// 画面と奥行きの対応（地面は透視投影：y - 地平線 ∝ 1/z）
TP.view = {
  W: 1194, H: 834, dpr: 2, k: 1,
  horizon: 0, groundRef: 0, C: 0, cx: 0,
  setup: function (W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.k = H / 834;
    this.horizon = H * 0.37;
    this.groundRef = H * 0.985;
    this.C = this.groundRef - this.horizon; // カメラの高さ（z=1 での単位）
    this.cx = W * 0.5;
  },
  // 世界座標 (X: 横, Y: 高さ, z: 奥行き) → 画面
  sx: function (X, z) { return this.cx + X / z; },
  sy: function (Y, z) { return this.horizon + (this.C - Y) / z; },
  groundY: function (z) { return this.horizon + this.C / z; },
  // 画面 → 世界（地面の点）
  zFromGroundY: function (y) { return this.C / Math.max(1, y - this.horizon); },
  XFromSx: function (x, z) { return (x - this.cx) * z; }
};
