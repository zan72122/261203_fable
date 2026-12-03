'use strict';
/* 共通ユーティリティとライトの色パレット（すべて Canvas 2D でコード生成） */
var FS = window.FS = {};
(function () {
  FS.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  FS.lerp = function (a, b, t) { return a + (b - a) * t; };
  FS.sstep = function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  FS.TAU = Math.PI * 2;

  // 決定的な乱数（背景を毎回同じ絵にする）
  FS.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  FS.mk = function (w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  };

  // 使い終えたオフスクリーンを解放（iPad Safari のキャンバス用メモリ対策）
  FS.free = function (c) { if (c) { c.width = 1; c.height = 1; } };

  // ---- ライトの色パレット: 48 色相 + 白 + 金 ----
  var NH = 48;
  FS.NH = NH; FS.WHITE = 48; FS.GOLD = 49;
  FS.PAL = [];

  function hsla(h, s, l, a) { return 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')'; }
  FS.hsla = hsla;

  function entry(h, s, l) {
    var lc = Math.min(96, l + 26), lf = Math.min(92, l + 12);
    return {
      h: h, s: s, l: l,
      rise: hsla(h, s, l, 0.62),          // 上昇する水柱
      core: hsla(h, s, lc, 0.60),         // 水柱の白い芯
      fall: hsla(h, Math.round(s * 0.9), lf, 0.34), // 落ちてくる飛沫
      solid: hsla(h, s, l, 1),
      soft: hsla(h, s, l, 0.5),
      glow: null, col: null
    };
  }
  for (var k = 0; k < NH; k++) {
    var h = k * 360 / NH;
    // 青〜紫は暗く見えるので明度を持ち上げる
    var l = Math.round(61 + 8 * Math.cos((h - 250) * Math.PI / 180));
    FS.PAL.push(entry(Math.round(h * 10) / 10, 100, l));
  }
  FS.PAL.push(entry(205, 70, 86));  // 白（青みのある水の白）
  FS.PAL.push(entry(42, 100, 66));  // 金

  // 丸いにじみ（霧・水面の光）と、縦長の水柱グロー
  function makeSprites(p) {
    var g = FS.mk(64, 64), c = g.getContext('2d');
    var gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, hsla(p.h, p.s, Math.min(95, p.l + 22), 0.85));
    gr.addColorStop(0.22, hsla(p.h, p.s, p.l, 0.42));
    gr.addColorStop(0.55, hsla(p.h, p.s, p.l, 0.12));
    gr.addColorStop(1, hsla(p.h, p.s, p.l, 0));
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    p.glow = g;

    // 水柱グロー: 下（水中ライト側）が明るく、上に向かって淡くなる
    var w = 32, hgt = 128;
    var col = FS.mk(w, hgt), cc = col.getContext('2d');
    var img = cc.createImageData(w, hgt), d = img.data;
    var rgb = hslToRgb(p.h / 360, p.s / 100, p.l / 100);
    var rgbc = hslToRgb(p.h / 360, p.s / 100, Math.min(0.95, p.l / 100 + 0.2));
    for (var y = 0; y < hgt; y++) {
      var v = 1 - y / (hgt - 1);                  // 0=底 1=頂
      var vert = (0.25 + 0.75 * Math.pow(1 - v, 1.3)) * FS.sstep(v * 14) * FS.sstep((1 - v) * 7);
      for (var x = 0; x < w; x++) {
        var u = (x - (w - 1) / 2) / ((w - 1) / 2);
        var hor = Math.exp(-u * u * 4.2) * (1 - u * u);
        if (hor < 0) hor = 0;
        var a = vert * hor;
        var core = Math.exp(-u * u * 30);
        var i = (y * w + x) * 4;
        d[i] = rgb[0] + (rgbc[0] - rgb[0]) * core;
        d[i + 1] = rgb[1] + (rgbc[1] - rgb[1]) * core;
        d[i + 2] = rgb[2] + (rgbc[2] - rgb[2]) * core;
        d[i + 3] = Math.round(255 * Math.min(1, a * 0.9));
      }
    }
    cc.putImageData(img, 0, 0);
    p.col = col;
  }
  function hslToRgb(h, s, l) {
    function f(n) {
      var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    }
    return [f(0), f(8), f(4)];
  }
  FS.hslToRgb = hslToRgb;
  FS.buildSprites = function () {
    for (var i = 0; i < FS.PAL.length; i++) makeSprites(FS.PAL[i]);
    // 白いやわらかい円（汎用）
    var g = FS.mk(64, 64), c = g.getContext('2d');
    var gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    FS.softWhite = g;
  };

  // 色相(0..360) → パレット番号
  FS.hueIdx = function (h) {
    h = ((h % 360) + 360) % 360;
    return Math.round(h / 360 * NH) % NH;
  };

  // 描画品質（iPad でカクつく場合は自動で段階的に下げる）
  FS.Q = { level: 2, rate: 1, mist: 1 };
})();
