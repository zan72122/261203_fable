/* 砂丘 — 共通の小道具（数値・乱数・ノイズ表） */
(function (g) {
  'use strict';
  var SD = g.SD = g.SD || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = SD.U = {
    PI: PI, TAU: TAU, DEG: PI / 180,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    mix3: function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },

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

    /* 周期的な1次元ノイズ表（なめらか、-1..1）。n 個の値、格子は cells 個 */
    noise1Table: function (n, octaves, rnd) {
      var out = new Float32Array(n), amp = 1, sum = 0;
      for (var o = 0; o < octaves.length; o++) {
        var cells = octaves[o], lat = new Float32Array(cells);
        for (var i = 0; i < cells; i++) lat[i] = rnd() * 2 - 1;
        for (var j = 0; j < n; j++) {
          var x = j / n * cells, i0 = Math.floor(x), f = x - i0;
          var u = f * f * f * (f * (f * 6 - 15) + 10);
          var a = lat[i0 % cells], b = lat[(i0 + 1) % cells];
          out[j] += (a + (b - a) * u) * amp;
        }
        sum += amp; amp *= 0.5;
      }
      for (var k = 0; k < n; k++) out[k] /= sum;
      return out;
    },

    /* 周期的な2次元ノイズ表（n×n、n は2のべき、-1..1） */
    noise2Table: function (n, octaves, rnd) {
      var out = new Float32Array(n * n), amp = 1, sum = 0;
      for (var o = 0; o < octaves.length; o++) {
        var cells = octaves[o], lat = new Float32Array(cells * cells);
        for (var i = 0; i < lat.length; i++) lat[i] = rnd() * 2 - 1;
        for (var y = 0; y < n; y++) {
          var yy = y / n * cells, y0 = Math.floor(yy), fy = yy - y0, uy = fy * fy * (3 - 2 * fy);
          var r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
          for (var x = 0; x < n; x++) {
            var xx = x / n * cells, x0 = Math.floor(xx), fx = xx - x0, ux = fx * fx * (3 - 2 * fx);
            var c0 = x0 % cells, c1 = (x0 + 1) % cells;
            var a = lat[r0 + c0], b = lat[r0 + c1], c = lat[r1 + c0], d = lat[r1 + c1];
            out[y * n + x] += (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * amp;
          }
        }
        sum += amp; amp *= 0.5;
      }
      for (var k = 0; k < out.length; k++) out[k] /= sum;
      return out;
    },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
  };

  /* 2次元のなめらかな値ノイズ（5次補間・勾配つき）。結果は U.n2v, U.n2x, U.n2y */
  var PERM = new Uint8Array(512), VAL = new Float32Array(256);
  (function () {
    var r = U.rng(9137), p = [];
    for (var i = 0; i < 256; i++) { p.push(i); VAL[i] = r() * 2 - 1; }
    for (var j = 255; j > 0; j--) { var k = Math.floor(r() * (j + 1)), t = p[j]; p[j] = p[k]; p[k] = t; }
    for (var m = 0; m < 512; m++) PERM[m] = p[m & 255];
  })();
  U.n2v = 0; U.n2x = 0; U.n2y = 0;
  U.noise2g = function (x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    var ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    var dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1);
    var X = xi & 255, Y = yi & 255;
    var a = VAL[PERM[PERM[X] + Y]], b = VAL[PERM[PERM[X + 1] + Y]];
    var c = VAL[PERM[PERM[X] + Y + 1]], d = VAL[PERM[PERM[X + 1] + Y + 1]];
    var k1 = b - a, k2 = c - a, k3 = a - b - c + d;
    U.n2v = a + k1 * ux + k2 * uy + k3 * ux * uy;
    U.n2x = (k1 + k3 * uy) * dux;
    U.n2y = (k2 + k3 * ux) * duy;
    return U.n2v;
  };
})(window);
