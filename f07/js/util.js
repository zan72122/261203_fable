/* さくら まんかい — 共通ユーティリティ (素の Canvas 2D 用) */
(function () {
  'use strict';
  var S = (window.SAKURA = window.SAKURA || {});

  /* ---------- 乱数 (mulberry32) ---------- */
  S.makeRng = function (seed) {
    var a = seed >>> 0;
    var f = function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = function (lo, hi) { return lo + (hi - lo) * f(); };
    f.int = function (n) { return Math.floor(f() * n); };
    f.sign = function () { return f() < 0.5 ? -1 : 1; };
    f.gauss = function () {
      // 中心極限定理による近似ガウス (-1..1 程度)
      return (f() + f() + f() + f() - 2) * 0.8660254;
    };
    return f;
  };

  /* ---------- 数学 ---------- */
  S.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  S.lerp = function (a, b, t) { return a + (b - a) * t; };
  S.smooth = function (e0, e1, x) {
    var t = (x - e0) / (e1 - e0);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  };
  S.easeOutCubic = function (t) { t = 1 - t; return 1 - t * t * t; };
  S.easeInOut = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  S.easeOutBack = function (t) {
    var c1 = 1.70158, c3 = c1 + 1, u = t - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  };

  /* ---------- 色 ---------- */
  S.rgb = function (c, a) {
    var r = c[0] < 0 ? 0 : c[0] > 255 ? 255 : c[0] | 0;
    var g = c[1] < 0 ? 0 : c[1] > 255 ? 255 : c[1] | 0;
    var b = c[2] < 0 ? 0 : c[2] > 255 ? 255 : c[2] | 0;
    if (a === undefined) return 'rgb(' + r + ',' + g + ',' + b + ')';
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };
  S.mix3 = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  S.mul3 = function (a, m) { return [a[0] * m[0], a[1] * m[1], a[2] * m[2]]; };
  S.scale3 = function (a, k) { return [a[0] * k, a[1] * k, a[2] * k]; };

  /* ---------- 値ノイズ ---------- */
  S.makeNoise = function (seed) {
    var rng = S.makeRng(seed);
    var P = new Uint8Array(512), G = new Float32Array(256), i;
    for (i = 0; i < 256; i++) { P[i] = i; G[i] = rng(); }
    for (i = 255; i > 0; i--) {
      var j = rng.int(i + 1), t = P[i]; P[i] = P[j]; P[j] = t;
    }
    for (i = 0; i < 256; i++) P[256 + i] = P[i];
    function n2(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y);
      var xf = x - xi, yf = y - yi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      xi &= 255; yi &= 255;
      var a = G[P[P[xi] + yi]], b = G[P[P[xi + 1] + yi]];
      var c = G[P[P[xi] + yi + 1]], d = G[P[P[xi + 1] + yi + 1]];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(x, y, oct) {
      var s = 0, amp = 0.5, tot = 0;
      for (var o = 0; o < oct; o++) {
        s += n2(x, y) * amp; tot += amp;
        x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; amp *= 0.5;
      }
      return s / tot;
    }
    function n1(x) { return n2(x, 3.7); }
    return { n2: n2, fbm: fbm, n1: n1 };
  };

  /* ---------- Canvas ---------- */
  S.makeCanvas = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  };

  /* 縮小→拡大のくり返しでやわらかいぼかしを作る (ctx.filter を使わない) */
  S.softBlur = function (src, radius) {
    var w = src.width, h = src.height;
    var steps = Math.max(1, Math.round(Math.log(Math.max(2, radius)) / Math.LN2));
    var cur = src, cw = w, ch = h, i;
    for (i = 0; i < steps; i++) {
      var nw = Math.max(2, Math.round(cw / 2)), nh = Math.max(2, Math.round(ch / 2));
      var c = S.makeCanvas(nw, nh), x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
      cur = c; cw = nw; ch = nh;
    }
    for (i = 0; i < steps; i++) {
      var uw = i === steps - 1 ? w : cw * 2, uh = i === steps - 1 ? h : ch * 2;
      var c2 = S.makeCanvas(uw, uh), x2 = c2.getContext('2d');
      x2.imageSmoothingEnabled = true; x2.imageSmoothingQuality = 'high';
      x2.drawImage(cur, 0, 0, cw, ch, 0, 0, uw, uh);
      cur = c2; cw = uw; ch = uh;
    }
    return cur;
  };

  /* ---------- 3D ベクトル (配列 [x,y,z]) ---------- */
  S.v3norm = function (v) {
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  S.v3cross = function (a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  };
  /* 花の向き(軸 k)とひねり spin から 3x3 行列 (列 = i, j, k) を作る。画面: x右 y下 z手前 */
  S.basisFromAxis = function (k, spin) {
    k = S.v3norm(k);
    var up = Math.abs(k[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
    var i = S.v3norm(S.v3cross(up, k));
    var j = S.v3cross(k, i);
    var c = Math.cos(spin), s = Math.sin(spin);
    var i2 = [i[0] * c + j[0] * s, i[1] * c + j[1] * s, i[2] * c + j[2] * s];
    var j2 = [j[0] * c - i[0] * s, j[1] * c - i[1] * s, j[2] * c - i[2] * s];
    return [i2[0], j2[0], k[0], i2[1], j2[1], k[1], i2[2], j2[2], k[2]];
  };
})();
