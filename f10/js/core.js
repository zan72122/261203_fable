'use strict';
/* 巨大シャボン玉 — 共通ユーティリティと世界座標の定数
   世界座標: 高さ 1000 単位、y は下向き。400 単位 ≒ 1 m。 */
window.BB = {};
(function (BB) {
  BB.TAU = Math.PI * 2;
  BB.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  BB.lerp = function (a, b, t) { return a + (b - a) * t; };
  BB.smooth = function (a, b, x) {
    var t = (x - a) / (b - a);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  };
  BB.ease = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); };
  BB.easeOut = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return 1 - (1 - t) * (1 - t) * (1 - t); };

  // 再現性のある乱数
  BB.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // 値ノイズ（初期化時の絵作り専用。毎フレームは使わない）
  function hash2(ix, iy, seed) {
    var h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  BB.vnoise = function (x, y, seed) {
    var ix = Math.floor(x), iy = Math.floor(y);
    var fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
    var c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  BB.fbm = function (x, y, seed, oct) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < (oct || 4); i++) {
      s += a * BB.vnoise(x, y, seed + i * 17);
      n += a; a *= 0.5; x *= 2.03; y *= 2.03;
    }
    return s / n;
  };

  // 遠近: 目の高さ(YH)より下の水平な円は上から、上の円は下から見える
  BB.YH = 480;
  BB.PK = 0.0008;
  BB.persp = function (y) { return (y - BB.YH) * BB.PK; };

  // 太陽の方向（x右, y上, zカメラ手前）。左上・やや手前から照らす
  (function () {
    var x = -0.56, y = 0.62, z = 0.55;
    var l = Math.sqrt(x * x + y * y + z * z);
    BB.SUN = [x / l, y / l, z / l];
  })();

  // 古い Safari 向け: roundRect が無ければ足す
  if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
  }

  BB.makeCanvas = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
})(window.BB);
