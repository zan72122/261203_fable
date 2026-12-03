// 共通の小道具 (数学・乱数・イージング)
(function () {
  'use strict';
  var OJ = window.OJ = {};
  OJ.DEG = Math.PI / 180;
  OJ.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  OJ.lerp = function (a, b, t) { return a + (b - a) * t; };
  OJ.smooth = function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  OJ.easeOut = function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; var u = 1 - t; return 1 - u * u * u; };
  OJ.easeInOut = function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); };
  // 再現できる乱数 (mulberry32)
  OJ.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  OJ.mix3 = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  OJ.rgb = function (c, a) {
    var r = Math.round(OJ.clamp(c[0], 0, 255)), g = Math.round(OJ.clamp(c[1], 0, 255)), b = Math.round(OJ.clamp(c[2], 0, 255));
    return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };
  OJ.mkCanvas = function (w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
})();
