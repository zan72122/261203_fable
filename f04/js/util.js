/* f04 かみなりあめ — 共通ユーティリティ（Canvas 2D のみ） */
'use strict';
var G = window.G = {};
(function () {
  // 再現性のある乱数（mulberry32）
  G.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  G.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  G.clamp01 = function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); };
  G.lerp = function (a, b, t) { return a + (b - a) * t; };
  G.smooth = function (a, b, v) {
    var t = (v - a) / (b - a);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  };
  // 指数的に目標へ近づける（フレームレート非依存）
  G.approach = function (cur, target, rate, dt) {
    return target + (cur - target) * Math.exp(-rate * dt);
  };
  G.mixRGB = function (c0, c1, t) {
    return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
  };
  G.rgb = function (c, a) {
    var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
    if (a === undefined) return 'rgb(' + r + ',' + g + ',' + b + ')';
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };
  // 裏キャンバス。作り直すときは古いものを必ず空にする（iPad の Safari はキャンバス用メモリに上限があるため）
  var pool = [];
  G.makeCanvas = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    pool.push(c);
    return c;
  };
  G.freeCanvas = function (c) {
    if (!c) return;
    var i = pool.indexOf(c); if (i >= 0) pool.splice(i, 1);
    c.width = 0; c.height = 0;
  };
  G.freeCanvases = function () {
    for (var i = 0; i < pool.length; i++) { pool[i].width = 0; pool[i].height = 0; }
    pool.length = 0;
  };
  // 角丸の矩形パス（roundRect 非対応環境向け）
  G.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // 1次元のなめらかなノイズ（風のゆらぎなどに使う）
  var nTab = new Float32Array(256);
  (function () { var r = G.rng(9001); for (var i = 0; i < 256; i++) nTab[i] = r() * 2 - 1; })();
  G.noise1 = function (x) {
    var i = Math.floor(x), f = x - i;
    var a = nTab[i & 255], b = nTab[(i + 1) & 255];
    f = f * f * (3 - 2 * f);
    return a + (b - a) * f;
  };
})();
