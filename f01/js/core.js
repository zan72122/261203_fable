/* はなび — 共通ユーティリティ（描画ライブラリ不使用・Canvas 2D のみ） */
(function () {
  'use strict';
  var HB = window.HB = {};
  HB.TAU = Math.PI * 2;

  HB.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  HB.lerp = function (a, b, t) { return a + (b - a) * t; };
  HB.smooth = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); };
  HB.rand = function (a, b) { return a + Math.random() * (b - a); };
  HB.pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };

  /* 再現性のある乱数（背景など、毎回同じ絵にしたいもの用） */
  HB.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  HB.css = function (c, a) {
    if (a === undefined) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
    if (a < 0) a = 0; else if (a > 1) a = 1;
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')';
  };
  HB.mix = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };

  HB.canvas = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };

  /* 使い終えたキャンバスの画素メモリをすぐ手放す（iOS はキャンバスの総メモリに上限がある） */
  HB.free = function (c) { if (c) { c.width = 1; c.height = 1; } };

  /* 花火の炎色（発光色なので明るめ・彩度高め） */
  HB.COL = {
    RED: [255, 64, 56],
    PINK: [255, 100, 170],
    ORANGE: [255, 140, 48],
    YELLOW: [255, 224, 84],
    LEMON: [236, 255, 128],
    GREEN: [72, 255, 128],
    AQUA: [84, 228, 255],
    BLUE: [84, 128, 255],
    PURPLE: [188, 108, 255],
    WHITE: [246, 246, 255],
    SILVER: [224, 234, 255],
    GOLD: [255, 188, 92],
    GOLDT: [255, 158, 70],   /* 引き（炭火の尾）の色 */
    EMBER: [255, 120, 50]
  };
})();
