/* 雲海 — 共通の小道具（数値・色・乱数・ノイズ） */
(function (g) {
  'use strict';
  var UK = g.UK = g.UK || {};
  var PI = Math.PI, TAU = PI * 2, DEG = PI / 180;

  var U = UK.U = {
    PI: PI, TAU: TAU, DEG: DEG,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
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
      f.int = function (a, b) { return a + Math.floor(f() * (b - a + 1)); };
      return f;
    },
    rand: function (a, b) { return a + (b - a) * Math.random(); },
    hash2: function (x, y) { var v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); },

    /* 色 [r,g,b]（0..1 の光の量） */
    css: function (c, a) {
      var r = c[0] * 255, gg = c[1] * 255, b = c[2] * 255;
      r = r < 0 ? 0 : r > 255 ? 255 : r; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg; b = b < 0 ? 0 : b > 255 ? 255 : b;
      if (a === undefined || a >= 1) return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
      return 'rgba(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (c1, c2, t) { return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]; },
    mul: function (c, k) { return [c[0] * k, c[1] * k, c[2] * k]; },
    add: function (c1, c2, k) { k = k === undefined ? 1 : k; return [c1[0] + c2[0] * k, c1[1] + c2[1] * k, c1[2] + c2[2] * k]; },
    hex: function (h) { var n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; },

    /* 時刻に沿った色の表（キーの値で補間） */
    keyed: function (keys, x) {
      if (x <= keys[0][0]) return keys[0][1];
      for (var i = 1; i < keys.length; i++) {
        if (x <= keys[i][0]) {
          var t = (x - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
          t = t * t * (3 - 2 * t);
          var a = keys[i - 1][1], b = keys[i][1];
          if (typeof a === 'number') return a + (b - a) * t;
          return U.mix(a, b, t);
        }
      }
      return keys[keys.length - 1][1];
    },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
  };

  /* ---------- 勾配ノイズ（2次元） ---------- */
  var perm = new Uint16Array(1024), gx = new Float32Array(256), gy = new Float32Array(256);
  (function () {
    var r = U.rng(7741), p = [], i;
    for (i = 0; i < 256; i++) { p[i] = i; var a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 1024; i++) perm[i] = p[i & 255];
  })();
  /* -1..1 くらい */
  function gnoise(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    ix &= 255; iy &= 255;
    var a = perm[ix + perm[iy]], b = perm[ix + 1 + perm[iy]], c = perm[ix + perm[iy + 1]], d = perm[ix + 1 + perm[iy + 1]];
    var u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    var n00 = gx[a] * fx + gy[a] * fy, n10 = gx[b] * (fx - 1) + gy[b] * fy;
    var n01 = gx[c] * fx + gy[c] * (fy - 1), n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    var x1 = n00 + (n10 - n00) * u, x2 = n01 + (n11 - n01) * u;
    return (x1 + (x2 - x1) * v) * 1.41;
  }
  /* 周期つき（タイルできる）勾配ノイズ：周期 P（整数） */
  function gnoiseP(x, y, P) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var ix0 = ((ix % P) + P) % P, iy0 = ((iy % P) + P) % P, ix1 = (ix0 + 1) % P, iy1 = (iy0 + 1) % P;
    var a = perm[ix0 + perm[iy0]], b = perm[ix1 + perm[iy0]], c = perm[ix0 + perm[iy1]], d = perm[ix1 + perm[iy1]];
    var u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    var n00 = gx[a] * fx + gy[a] * fy, n10 = gx[b] * (fx - 1) + gy[b] * fy;
    var n01 = gx[c] * fx + gy[c] * (fy - 1), n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    var x1 = n00 + (n10 - n00) * u, x2 = n01 + (n11 - n01) * u;
    return (x1 + (x2 - x1) * v) * 1.41;
  }
  /* 回転しながら重ねる fbm（格子の向きが目立たないように） */
  var RC = Math.cos(0.6435), RS = Math.sin(0.6435);
  function fbm(x, y, oct) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < oct; i++) {
      s += a * gnoise(x, y); n += a;
      var nx = (x * RC - y * RS) * 2.03 + 17.1, ny = (x * RS + y * RC) * 2.03 - 9.7;
      x = nx; y = ny; a *= 0.5;
    }
    return s / n;
  }
  /* 尾根のとがったノイズ（0..1） */
  function ridged(x, y, oct, gain) {
    var s = 0, a = 1, w = 1, n = 0;
    gain = gain || 0.55;
    for (var i = 0; i < oct; i++) {
      var r = 1 - Math.abs(gnoise(x, y));
      r = r * r * w;
      s += r * a; n += a;
      w = r * 1.6; if (w > 1) w = 1;
      var nx = (x * RC - y * RS) * 2.07 + 31.3, ny = (x * RS + y * RC) * 2.07 + 5.9;
      x = nx; y = ny; a *= gain;
    }
    return s / n;
  }
  UK.N = { g: gnoise, gp: gnoiseP, fbm: fbm, ridged: ridged };
})(window);
