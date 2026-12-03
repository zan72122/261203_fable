/* 火山の噴火 — 共通の小道具（数値・ノイズ・色） */
(function (g) {
  'use strict';
  var VO = g.VO = g.VO || {};
  var PI = Math.PI, TAU = PI * 2;

  /* 値ノイズの表（256×256、くり返し） */
  var N = 256, MASK = 255;
  var tab = new Float32Array(N * N);
  (function () {
    var s = 1234567;
    for (var i = 0; i < N * N; i++) {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      tab[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  })();

  function vn(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var x0 = xi & MASK, y0 = (yi & MASK) << 8, x1 = (x0 + 1) & MASK, y1 = ((yi + 1) & MASK) << 8;
    var a = tab[y0 + x0], b = tab[y0 + x1], c = tab[y1 + x0], d = tab[y1 + x1];
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  /* 回転しながら重ねる fBm（0..1 付近） */
  function fbm(x, y, oct) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < oct; i++) {
      s += a * vn(x, y); n += a; a *= 0.5;
      var nx = 1.6 * x - 1.2 * y + 17.3, ny = 1.2 * x + 1.6 * y + 9.1; x = nx; y = ny;
    }
    return s / n;
  }
  /* 尾根の立つノイズ（0..1、1 が尾根） */
  function ridged(x, y, oct) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < oct; i++) {
      var v = 1 - Math.abs(vn(x, y) * 2 - 1);
      s += a * v * v; n += a; a *= 0.5;
      var nx = 1.6 * x - 1.2 * y + 31.7, ny = 1.2 * x + 1.6 * y + 3.3; x = nx; y = ny;
    }
    return s / n;
  }

  var U = VO.U = {
    PI: PI, TAU: TAU,
    vn: vn, fbm: fbm, ridged: ridged,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    dist: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    hash: function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    hash2: function (a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); },
    rand: function (a, b) { return a + (b - a) * Math.random(); },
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
    rgb: function (c, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
  };

  /* 線形の明るさ → 画面の値（フィルム風のトーンカーブ＋ガンマ）の表 */
  var LUTN = 4096, LUTMAX = 8;
  var lut = new Uint8ClampedArray(LUTN + 1);
  for (var i = 0; i <= LUTN; i++) {
    var x = i / LUTN * LUTMAX;
    var y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
    lut[i] = Math.round(255 * Math.pow(U.clamp(y, 0, 1), 1 / 2.2));
  }
  U.LUTK = LUTN / LUTMAX; U.LUTN = LUTN;
  U.tone = lut;
})(window);
