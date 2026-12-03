/* 雪見温泉 — 共通の小道具（数値・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  var YK = g.YK = g.YK || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = YK.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    rand: function (a, b) { return a + (b - a) * Math.random(); },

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
      f.gauss = function () { return (f() + f() + f() + f() - 2) * 0.866; };
      return f;
    },

    /* なめらかなノイズ（値ノイズ） */
    hash2: function (x, y, s) {
      var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    },
    noise2: function (x, y, s) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), H = U.hash2;
      var a = H(ix, iy, s), b = H(ix + 1, iy, s), c = H(ix, iy + 1, s), d = H(ix + 1, iy + 1, s);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    },
    fbm: function (x, y, oct, s) {
      var v = 0, a = 0.5, f = 1, n = 0;
      for (var i = 0; i < oct; i++) { v += a * U.noise2(x * f, y * f, (s || 0) + i * 17); n += a; a *= 0.5; f *= 2.03; }
      return v / n;
    },
    noise1: function (x, s) {
      var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      var a = U.hash2(i, 7, s || 0), b = U.hash2(i + 1, 7, s || 0);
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

    /* 画像をぼかす（縮小→拡大のくり返し。ctx.filter を使わない） */
    softBlur: function (src, k) {
      var w = src.width, h = src.height, cur = src, sc = 1;
      for (var i = 0; i < k; i++) {
        sc *= 0.5;
        var c = U.makeCanvas(w * sc, h * sc), x = c.getContext('2d');
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.drawImage(cur, 0, 0, c.width, c.height); cur = c;
      }
      var out = U.makeCanvas(w, h), ox = out.getContext('2d');
      ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
      ox.drawImage(cur, 0, 0, w, h);
      return out;
    },

    /* 箱ぼかし（RGBA の配列に直接） */
    boxBlur: function (d, w, h, r) {
      if (r < 1) return;
      var tmp = new Float32Array(w * h * 4), x, y, k, acc0, acc1, acc2, acc3, i, n = r * 2 + 1;
      for (y = 0; y < h; y++) {
        acc0 = acc1 = acc2 = acc3 = 0;
        for (k = -r; k <= r; k++) { i = (y * w + U.clamp(k, 0, w - 1)) * 4; acc0 += d[i]; acc1 += d[i + 1]; acc2 += d[i + 2]; acc3 += d[i + 3]; }
        for (x = 0; x < w; x++) {
          var o = (y * w + x) * 4;
          tmp[o] = acc0 / n; tmp[o + 1] = acc1 / n; tmp[o + 2] = acc2 / n; tmp[o + 3] = acc3 / n;
          var a0 = (y * w + U.clamp(x - r, 0, w - 1)) * 4, a1 = (y * w + U.clamp(x + r + 1, 0, w - 1)) * 4;
          acc0 += d[a1] - d[a0]; acc1 += d[a1 + 1] - d[a0 + 1]; acc2 += d[a1 + 2] - d[a0 + 2]; acc3 += d[a1 + 3] - d[a0 + 3];
        }
      }
      for (x = 0; x < w; x++) {
        acc0 = acc1 = acc2 = acc3 = 0;
        for (k = -r; k <= r; k++) { i = (U.clamp(k, 0, h - 1) * w + x) * 4; acc0 += tmp[i]; acc1 += tmp[i + 1]; acc2 += tmp[i + 2]; acc3 += tmp[i + 3]; }
        for (y = 0; y < h; y++) {
          var o2 = (y * w + x) * 4;
          d[o2] = acc0 / n; d[o2 + 1] = acc1 / n; d[o2 + 2] = acc2 / n; d[o2 + 3] = acc3 / n;
          var b0 = (U.clamp(y - r, 0, h - 1) * w + x) * 4, b1 = (U.clamp(y + r + 1, 0, h - 1) * w + x) * 4;
          acc0 += tmp[b1] - tmp[b0]; acc1 += tmp[b1 + 1] - tmp[b0 + 1]; acc2 += tmp[b1 + 2] - tmp[b0 + 2]; acc3 += tmp[b1 + 3] - tmp[b0 + 3];
        }
      }
    }
  };
})(window);
