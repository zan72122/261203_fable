/* 鍾乳洞 — 共通の小道具（数値・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  var CV = g.CV = g.CV || {};
  var PI = Math.PI, TAU = PI * 2;

  /* 値ノイズ用の乱数表（256×256、くり返し） */
  var NT = new Float32Array(256 * 256);
  (function () {
    var s = 1234567;
    for (var i = 0; i < NT.length; i++) {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      NT[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  })();

  var U = CV.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },

    /* 再現性のある乱数 */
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

    /* 2次元の値ノイズ（0..1、表引きで速い） */
    n2: function (x, y) {
      var fx = Math.floor(x), fy = Math.floor(y);
      var ax = x - fx, ay = y - fy;
      var ix = fx & 255, iy = fy & 255, jx = (ix + 1) & 255, jy = (iy + 1) & 255;
      var ux = ax * ax * (3 - 2 * ax), uy = ay * ay * (3 - 2 * ay);
      var r0 = iy << 8, r1 = jy << 8;
      var a = NT[r0 + ix], b = NT[r0 + jx], c = NT[r1 + ix], d = NT[r1 + jx];
      var top = a + (b - a) * ux, bot = c + (d - c) * ux;
      return top + (bot - top) * uy;
    },
    /* 重ねたノイズ（おおよそ 0..1） */
    fbm: function (x, y, oct) {
      var s = 0, a = 0.5, n = U.n2, tot = 0;
      for (var i = 0; i < oct; i++) {
        s += a * n(x, y); tot += a;
        x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; a *= 0.5;
      }
      return s / tot;
    },
    /* 1次元のなめらかなノイズ */
    n1: function (x, seed) { return U.n2(x, (seed || 0) * 7.31 + 0.5); },

    /* 色 [r,g,b] */
    rgb: function (c, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (c1, c2, t) { return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]; },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },
    now: function () { return (g.performance && g.performance.now) ? g.performance.now() : Date.now(); }
  };

  /* sRGB ←→ 線形の表 */
  var S2L = new Float32Array(256);
  for (var i = 0; i < 256; i++) { var c = i / 255; S2L[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  U.S2L = S2L;
})(window);
