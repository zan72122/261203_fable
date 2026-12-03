/* にじの しゅつげん — 共通ユーティリティ（乱数・ノイズ・小物） */
(function () {
  'use strict';
  var NJ = window.NJ = {};

  NJ.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  NJ.lerp = function (a, b, t) { return a + (b - a) * t; };
  NJ.smooth = function (a, b, x) {
    var t = (x - a) / (b - a);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  };

  /* 再現可能な乱数 */
  NJ.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  NJ.canvas = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };

  /* ---------- 勾配ノイズ（x 方向に周期をもてる） ---------- */
  var PERM = new Uint8Array(512);
  var GX = new Float32Array(256), GY = new Float32Array(256);
  (function () {
    var r = NJ.rng(20261203), i, j, t;
    var p = new Uint8Array(256);
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) PERM[i] = p[i & 255];
    for (i = 0; i < 256; i++) { var a = r() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  })();

  /* px: x 方向の周期（整数, 1..256）。戻り値はおよそ -1..1 */
  function pnoise(x, y, px) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var x0 = xi % px; if (x0 < 0) x0 += px;
    var x1 = x0 + 1; if (x1 >= px) x1 -= px;
    var y0 = yi & 255, y1 = (y0 + 1) & 255;
    var u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    var v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    var a = PERM[PERM[x0] + y0], b = PERM[PERM[x1] + y0];
    var c = PERM[PERM[x0] + y1], d = PERM[PERM[x1] + y1];
    var n00 = GX[a] * xf + GY[a] * yf;
    var n10 = GX[b] * (xf - 1) + GY[b] * yf;
    var n01 = GX[c] * xf + GY[c] * (yf - 1);
    var n11 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
    var nx0 = n00 + (n10 - n00) * u, nx1 = n01 + (n11 - n01) * u;
    return (nx0 + (nx1 - nx0) * v) * 1.5;
  }
  NJ.pnoise = pnoise;
  NJ.noise = function (x, y) { return pnoise(x, y, 256); };

  /* fBm。oct は小数可（最後のオクターブを弱める）。px は基本周期 */
  NJ.fbm = function (x, y, oct, px) {
    var sum = 0, amp = 0.5, f = 1, norm = 0, o = 0;
    px = px || 256;
    while (o < oct) {
      var w = oct - o; if (w > 1) w = 1;
      var per = px * f; if (per > 256) per = 256;
      sum += amp * w * pnoise(x * f + o * 19.19, y * f + o * 7.31, per);
      norm += amp * w;
      amp *= 0.5; f *= 2; o++;
    }
    return norm > 0 ? sum / norm : 0;
  };

  /* もこもこ（billow）: 0..1 */
  NJ.billow = function (x, y, oct) {
    var sum = 0, amp = 0.5, f = 1, norm = 0;
    for (var o = 0; o < oct; o++) {
      var n = pnoise(x * f + o * 13.7, y * f + o * 5.9, 256);
      sum += amp * (n < 0 ? -n : n);
      norm += amp; amp *= 0.5; f *= 2;
    }
    return NJ.clamp(sum / norm * 1.9, 0, 1);
  };

  NJ.mix3 = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  NJ.rgba = function (c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  };

  /* 使い終わった作業用キャンバスのメモリをすぐ返す（iPad の Safari 向け） */
  NJ.free = function (c) { c.width = 1; c.height = 1; };

  /* やわらかい円形の光（グラデーションのディザ模様が拡大で目立たないよう、画素で直接つくる） */
  NJ.radial = function (size, col, fn) {
    var c = NJ.canvas(size, size), x = c.getContext('2d'), im = x.createImageData(size, size), d = im.data, m = size / 2;
    for (var j = 0; j < size; j++) for (var i = 0; i < size; i++) {
      var dx = (i + 0.5 - m) / m, dy = (j + 0.5 - m) / m, r = Math.sqrt(dx * dx + dy * dy), p = (j * size + i) * 4;
      d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2];
      d[p + 3] = r >= 1 ? 0 : NJ.clamp(fn(r), 0, 1) * 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  };

  /* 重い生成のあいだに描画を挟むための小休止 */
  NJ.pause = function () {
    return new Promise(function (res) { setTimeout(res, 0); });
  };
})();
