/* ガラス吹き工房 — 共通の小道具（数値・色・乱数・キャンバス） */
(function (g) {
  'use strict';
  var GB = g.GB = g.GB || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = GB.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeIn: function (t) { t = U.sat(t); return t * t * t; },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    /* 目標へなめらかに近づく（フレーム時間に依存しない） */
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    dist: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); },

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
    rand: function (a, b) { return a + (b - a) * Math.random(); },
    hash: function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    noise1: function (x, seed) {
      var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      var a = U.hash(i + (seed || 0) * 131), b = U.hash(i + 1 + (seed || 0) * 131);
      return a + (b - a) * u;
    },

    /* 色 [r,g,b] */
    rgb: function (c, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (c1, c2, t) { return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]; },
    mul: function (c, k) { return [c[0] * k, c[1] * k, c[2] * k]; },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },

    /* なめらかな曲線（単調な3次補間）で点列をサンプルする */
    sampleCurve: function (pts, n, out) {
      out = out || new Float32Array(n);
      var m = pts.length, xs = [], ys = [], d = [], tan = [];
      for (var i = 0; i < m; i++) { xs.push(pts[i][0]); ys.push(pts[i][1]); }
      for (i = 0; i < m - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
      tan.push(d[0]);
      for (i = 1; i < m - 1; i++) tan.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
      tan.push(d[m - 2]);
      for (i = 0; i < m - 1; i++) {
        if (d[i] === 0) { tan[i] = 0; tan[i + 1] = 0; continue; }
        var a = tan[i] / d[i], b = tan[i + 1] / d[i], h = a * a + b * b;
        if (h > 9) { var t = 3 / Math.sqrt(h); tan[i] = t * a * d[i]; tan[i + 1] = t * b * d[i]; }
      }
      var k = 0;
      for (var j = 0; j < n; j++) {
        var x = j / (n - 1);
        while (k < m - 2 && x > xs[k + 1]) k++;
        var hh = xs[k + 1] - xs[k], s = U.clamp((x - xs[k]) / hh, 0, 1);
        var s2 = s * s, s3 = s2 * s;
        out[j] = (2 * s3 - 3 * s2 + 1) * ys[k] + (s3 - 2 * s2 + s) * hh * tan[k] + (-2 * s3 + 3 * s2) * ys[k + 1] + (s3 - s2) * hh * tan[k + 1];
      }
      return out;
    }
  };
})(window);
