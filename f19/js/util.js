/* オーロラ — 共通の小道具（数値・乱数・ノイズ・キャンバス） */
(function (g) {
  'use strict';
  var AR = g.AR = g.AR || {};
  var PI = Math.PI, TAU = PI * 2, D2R = PI / 180;

  var U = AR.U = {
    PI: PI, TAU: TAU, D2R: D2R,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    /* 減衰しながら目標値へ（フレーム時間に依存しない） */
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
      f.int = function (a, b) { return a + Math.floor(f() * (b - a + 1)); };
      f.gauss = function () { var u = f() || 1e-9, v = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
      return f;
    },
    rand: function (a, b) { return a + (b - a) * Math.random(); },

    /* なめらかな1次元ノイズ（0..1） */
    hash: function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    noise1: function (x, seed) {
      var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), o = (seed || 0) * 131.7;
      var a = U.hash(i + o), b = U.hash(i + 1 + o);
      return a + (b - a) * u;
    },
    /* 重ねたノイズ（0..1 付近） */
    fbm1: function (x, seed, oct) {
      var s = 0, a = 0.5, f = 1, n = oct || 4, tot = 0;
      for (var i = 0; i < n; i++) { s += a * U.noise1(x * f, (seed || 0) + i * 7); tot += a; a *= 0.5; f *= 2.03; }
      return s / tot;
    },
    noise2: function (x, y, seed) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), o = (seed || 0) * 17.3;
      var h = function (a, b) { var v = Math.sin(a * 127.1 + b * 311.7 + o) * 43758.5453; return v - Math.floor(v); };
      var a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    },
    fbm2: function (x, y, seed, oct) {
      var s = 0, a = 0.5, f = 1, n = oct || 4, tot = 0;
      for (var i = 0; i < n; i++) { s += a * U.noise2(x * f, y * f, (seed || 0) + i * 3); tot += a; a *= 0.5; f *= 2.07; }
      return s / tot;
    },

    /* 表を使う速い2次元ノイズ（静止画をピクセルごとに描くとき用, 0..1） */
    vnoise2: (function () {
      var P = new Uint8Array(512), V2 = new Float32Array(256), r = 1234567;
      for (var i = 0; i < 256; i++) { P[i] = i; r = (r * 16807) % 2147483647; V2[i] = r / 2147483647; }
      for (i = 255; i > 0; i--) { r = (r * 16807) % 2147483647; var j = r % (i + 1), t = P[i]; P[i] = P[j]; P[j] = t; }
      for (i = 0; i < 256; i++) P[i + 256] = P[i];
      return function (x, y) {
        var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
        ix &= 255; iy &= 255;
        var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        var a = V2[P[P[ix] + iy]], b = V2[P[P[ix + 1] + iy]], c = V2[P[P[ix] + iy + 1]], d = V2[P[P[ix + 1] + iy + 1]];
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
      };
    })(),
    vfbm2: function (x, y, oct) {
      var s = 0, a = 0.5, tot = 0;
      for (var i = 0; i < oct; i++) { s += a * U.vnoise2(x, y); tot += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.3; }
      return s / tot;
    },

    rgba: function (r, gg, b, a) {
      return 'rgba(' + (r < 0 ? 0 : r > 255 ? 255 : r | 0) + ',' + (gg < 0 ? 0 : gg > 255 ? 255 : gg | 0) + ',' +
        (b < 0 ? 0 : b > 255 ? 255 : b | 0) + ',' + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ')';
    },
    rgb: function (c, k) {
      k = k === undefined ? 1 : k;
      return 'rgb(' + Math.min(255, Math.max(0, c[0] * k | 0)) + ',' + Math.min(255, Math.max(0, c[1] * k | 0)) + ',' +
        Math.min(255, Math.max(0, c[2] * k | 0)) + ')';
    },
    mix: function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },
    /* 光の粒（放射グラデーション）の絵 */
    glowSprite: function (size, rgb, core) {
      var c = U.makeCanvas(size, size), x = c.getContext('2d'), r = size / 2;
      var gr = x.createRadialGradient(r, r, 0, r, r, r);
      core = core || 0.15;
      gr.addColorStop(0, 'rgba(' + rgb + ',1)');
      gr.addColorStop(core, 'rgba(' + rgb + ',0.75)');
      gr.addColorStop(Math.min(0.95, core * 2.6), 'rgba(' + rgb + ',0.18)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, size, size);
      return c;
    }
  };
})(window);
