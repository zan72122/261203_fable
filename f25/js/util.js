/* 氷山が生まれる — 共通の小道具（数値・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  var IB = g.IB = g.IB || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = IB.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeIn: function (t) { t = U.sat(t); return t * t * t; },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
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
    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },
    rgb: function (r, gg, b, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
      return 'rgba(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    }
  };

  /* ---------- ノイズ（Perlin 勾配ノイズ・fbm・稜線ノイズ・セル） ---------- */
  var perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
  var N = IB.N = {};
  N.seed = function (seed) {
    var r = U.rng(seed || 1), p = [];
    for (var i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { var j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (i = 0; i < 256; i++) { var a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  };
  /* -1..1 くらい */
  N.n2 = function (x, y) {
    var xf = Math.floor(x), yf = Math.floor(y);
    var X = xf & 255, Y = yf & 255;
    x -= xf; y -= yf;
    var u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
    var a = perm[X] + Y, b = perm[X + 1] + Y;
    var h00 = perm[a], h01 = perm[a + 1], h10 = perm[b], h11 = perm[b + 1];
    var n00 = gx[h00] * x + gy[h00] * y;
    var n10 = gx[h10] * (x - 1) + gy[h10] * y;
    var n01 = gx[h01] * x + gy[h01] * (y - 1);
    var n11 = gx[h11] * (x - 1) + gy[h11] * (y - 1);
    var nx0 = n00 + u * (n10 - n00), nx1 = n01 + u * (n11 - n01);
    return (nx0 + v * (nx1 - nx0)) * 1.42;
  };
  N.fbm = function (x, y, oct, lac, gain) {
    lac = lac || 2.03; gain = gain || 0.5;
    var s = 0, a = 1, n = 0;
    for (var i = 0; i < oct; i++) { s += a * N.n2(x, y); n += a; x = x * lac + 17.3; y = y * lac + 9.1; a *= gain; }
    return s / n;
  };
  /* 稜線（0..1, 1 が尾根） */
  N.ridge = function (x, y, oct, lac, gain) {
    lac = lac || 2.0; gain = gain || 0.5;
    var s = 0, a = 1, n = 0, w = 1;
    for (var i = 0; i < oct; i++) {
      var v = 1 - Math.abs(N.n2(x, y)); v *= v; v *= w; w = v * 1.6; if (w > 1) w = 1;
      s += a * v; n += a; x = x * lac + 31.7; y = y * lac + 3.3; a *= gain;
    }
    return s / n;
  };
  /* 1次元 */
  N.n1 = function (x, seed) { return N.n2(x, (seed || 0) * 7.13 + 0.5); };
  N.fbm1 = function (x, oct, seed) { return N.fbm(x, (seed || 0) * 7.13 + 0.5, oct); };
  /* セル（ボロノイ）: 最近点までの距離 f1, 2番目 f2, セル id */
  var cellOut = { f1: 0, f2: 0, id: 0, id2: 0, cx: 0, cy: 0 };
  N.cell = function (x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), f1 = 9, f2 = 9, id = 0, id2 = 0, bx = 0, by = 0;
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
      var cx = xi + i, cy = yi + j;
      var h = perm[(perm[cx & 255] + (cy & 255)) & 511];
      var h2 = perm[(h + 71) & 511];
      var px = cx + h / 255, py = cy + h2 / 255;
      var dx = px - x, dy = py - y, d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; id2 = id; f1 = d; id = (h * 256 + h2); bx = px; by = py; } else if (d < f2) { f2 = d; id2 = (h * 256 + h2); }
    }
    cellOut.f1 = Math.sqrt(f1); cellOut.f2 = Math.sqrt(f2); cellOut.id = id; cellOut.id2 = id2; cellOut.cx = bx; cellOut.cy = by;
    return cellOut;
  };
  N.hash = function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  N.hash2 = function (a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  N.seed(25);
})(window);
