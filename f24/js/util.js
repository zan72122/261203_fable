/* 流星群 — 共通の小道具（数値・色・乱数・ノイズ） */
(function (g) {
  'use strict';
  var RS = g.RS = g.RS || {};
  var PI = Math.PI, TAU = PI * 2;

  /* 再現性のある乱数 */
  function rng(seed) {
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
    /* だいたい正規分布 */
    f.gauss = function () { return (f() + f() + f() + f() - 2) * 0.866; };
    return f;
  }

  /* 2次元の値ノイズ（表を使って速く） */
  var PERM = new Uint8Array(512), VAL = new Float32Array(256);
  (function () {
    var r = rng(24242), p = [];
    for (var i = 0; i < 256; i++) { p[i] = i; VAL[i] = r(); }
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), tmp = p[i]; p[i] = p[j]; p[j] = tmp; }
    for (i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();
  function noise2(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    ix &= 255; iy &= 255;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var a = VAL[PERM[ix + PERM[iy]]], b = VAL[PERM[ix + 1 + PERM[iy]]];
    var c = VAL[PERM[ix + PERM[iy + 1]]], d = VAL[PERM[ix + 1 + PERM[iy + 1]]];
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  /* 重ね合わせ（0〜1 くらい） */
  function fbm(x, y, oct) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
    return s / n;
  }
  function noise1(x, seed) { return noise2(x, (seed || 0) * 7.31 + 0.5); }

  var U = RS.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    dist: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); },
    rng: rng,
    R: rng((Date.now() ^ 0x5bd1e995) >>> 0),
    noise2: noise2, noise1: noise1, fbm: fbm,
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
    /* 光のにじみの絵（中心が白く、まわりが色） */
    glowSprite: function (size, col, core, fall) {
      var c = U.makeCanvas(size, size), x = c.getContext('2d'), r = size / 2;
      var gr = x.createRadialGradient(r, r, 0, r, r, r);
      core = core === undefined ? 0.12 : core; fall = fall || 2.2;
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(core, U.rgb(U.mix([255, 255, 255], col, 0.35), 0.95));
      for (var i = 1; i <= 6; i++) {
        var t = core + (1 - core) * i / 6, a = Math.pow(1 - i / 6, fall) * 0.55;
        gr.addColorStop(t, U.rgb(col, a));
      }
      x.fillStyle = gr; x.fillRect(0, 0, size, size);
      return c;
    }
  };
})(window);
