/* 干潮と満潮 — 共通の小道具（数値・ノイズ・色） */
(function (g) {
  'use strict';
  var TD = g.TD = g.TD || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = TD.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    hash: function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    hash2: function (a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); },
    rng: function (seed) {
      var s = seed >>> 0;
      var f = function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      f.range = function (a, b) { return a + (b - a) * f(); };
      return f;
    },
    rgb: function (r, gg, b, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
      return 'rgba(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
  };

  /* ---------- 2次元のなめらかなノイズ（グラディエント） ---------- */
  var perm = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
  (function () {
    var r = U.rng(20261203), i, p = [];
    for (i = 0; i < 256; i++) p.push(i);
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (i = 0; i < 256; i++) { var a = r() * TAU; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  })();
  /* おおよそ -1..1 */
  function pn(x, y) {
    var X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y;
    X &= 255; Y &= 255;
    var a = perm[X] + Y, b = perm[X + 1] + Y;
    var g00 = perm[a], g01 = perm[a + 1], g10 = perm[b], g11 = perm[b + 1];
    var n00 = GX[g00] * fx + GY[g00] * fy;
    var n10 = GX[g10] * (fx - 1) + GY[g10] * fy;
    var n01 = GX[g01] * fx + GY[g01] * (fy - 1);
    var n11 = GX[g11] * (fx - 1) + GY[g11] * (fy - 1);
    var u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    var nx0 = n00 + (n10 - n00) * u, nx1 = n01 + (n11 - n01) * u;
    return (nx0 + (nx1 - nx0) * v) * 1.4;
  }
  U.pn = pn;
  /* 重ね合わせ（オクターブごとに少し回す） */
  U.fbm = function (x, y, oct) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < oct; i++) {
      s += a * pn(x, y); n += a;
      var nx = x * 1.6 + y * 1.2 + 17.3, ny = -x * 1.2 + y * 1.6 + 5.1;
      x = nx; y = ny; a *= 0.5;
    }
    return s / n;
  };
})(window);
