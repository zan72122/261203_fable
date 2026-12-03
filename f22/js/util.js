/* 間欠泉 — 共通の小道具（数値・乱数・ノイズ・キャンバス） */
(function (g) {
  'use strict';
  var GY = g.GY = g.GY || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = GY.U = {
    PI: PI, TAU: TAU, DEG: PI / 180,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeIn: function (t) { t = U.sat(t); return t * t * t; },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    /* 目標へ指数的に近づく（フレーム時間に依存しない） */
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    rand: function (a, b) { return a + (b - a) * Math.random(); },
    /* 正規分布っぽい乱数（-1..1 に集まる） */
    gauss: function () { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; },
    pick: function (arr) { return arr[(Math.random() * arr.length) | 0]; },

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

    canvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
      return c;
    },
    rgba: function (r, gg, b, a) {
      return 'rgba(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ',' + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ')';
    },
    mix3: function (a, b, t, out) {
      out = out || [0, 0, 0];
      out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
      return out;
    }
  };

  /* ---------- 値ノイズ（表引きで速く） ---------- */
  var P = new Uint8Array(512), RV = new Float32Array(256);
  (function () {
    var r = U.rng(20261203), i;
    for (i = 0; i < 256; i++) { P[i] = i; RV[i] = r(); }
    for (i = 255; i > 0; i--) { var j = (r() * (i + 1)) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
    for (i = 0; i < 256; i++) P[i + 256] = P[i];
  })();
  /* 0..1 */
  function vn(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var X = xi & 255, Y = yi & 255;
    var a = RV[P[P[X] + Y]], b = RV[P[P[X + 1] + Y]], c = RV[P[P[X] + Y + 1]], d = RV[P[P[X + 1] + Y + 1]];
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  U.vn = vn;
  /* フラクタル（0..1 付近）。oct は小数でもよい（最後の段を薄める＝遠くのちらつき防止） */
  U.fbm = function (x, y, oct) {
    var s = 0, a = 0.5, n = 0, i = 0;
    for (; i < oct - 1e-6; i++) {
      var w = Math.min(1, oct - i);
      s += (vn(x, y) - 0.5) * a * w; n += a;
      x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5;
    }
    return 0.5 + (n > 0 ? s / n : 0) * 1.6;
  };
  /* 1次元のなめらかなノイズ（-1..1） */
  U.n1 = function (x, seed) { return (vn(x, (seed || 0) * 7.31 + 0.5) - 0.5) * 2; };
})(window);
