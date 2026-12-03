/* パラバルーン — 共通ユーティリティとカメラ */
(function (g) {
  'use strict';
  var PB = g.PB = g.PB || {};

  PB.TAU = Math.PI * 2;
  PB.clamp = function (x, a, b) { return x < a ? a : (x > b ? b : x); };
  PB.lerp = function (a, b, t) { return a + (b - a) * t; };
  PB.smooth = function (a, b, x) {
    var t = (x - a) / (b - a);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  };
  PB.ease = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); };
  PB.easeOut = function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return 1 - (1 - t) * (1 - t) * (1 - t); };

  /* 再現性のある乱数 */
  PB.rng = function (seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };

  /* 0..255 → 文字列 の表（rgb文字列を速く作る） */
  var S = PB.S255 = [];
  for (var i = 0; i < 256; i++) S.push(String(i));
  PB.rgb = function (r, g2, b) {
    r = r < 0 ? 0 : (r > 255 ? 255 : r | 0);
    g2 = g2 < 0 ? 0 : (g2 > 255 ? 255 : g2 | 0);
    b = b < 0 ? 0 : (b > 255 ? 255 : b | 0);
    return 'rgb(' + S[r] + ',' + S[g2] + ',' + S[b] + ')';
  };

  /* 世界の定数（メートル）。x=右, y=奥, z=上。布の中心が原点 */
  PB.W = {
    Rc: 9.0,          // 布の半径（中心から縁までの布の長さ）
    rFlat: 0.985,     // 平らなときの縁の半径（×Rc）
    rDome: 0.52,      // ドームのときの縁の半径（×Rc）
    zDown: 0.03,      // 縁を地面に押さえたときの高さ
    zUp: 1.40,        // みんなが腕を上げたときの縁の高さ
    zHold: 0.62,      // 立って、こしの高さで布を持っているとき
    zOmen: 0.36,      // 予兆：腰を落として、布を低く持つ
    zPeak: 1.46,
    zLow: 0.30,       // 余韻：布を低く持って空気をぬく      // 波を起こすとき（ばんざい＋小さくジャンプ）
    kids: 32
  };

  /* 太陽の向き（左上・やや手前）。地面へ落ちる影は右奥へ伸びる */
  (function () {
    var x = -0.66, y = -0.28, z = 0.70, l = Math.sqrt(x * x + y * y + z * z);
    PB.SUN = { x: x / l, y: y / l, z: z / l };
  })();

  /* カメラ：運動会の観客席から。位置は固定 */
  var cam = PB.cam = {
    H: 3.2, D: 19.2, f: 1000, cx: 0, cy: 0, cp: 1, sp: 0, horizon: 0, W: 0, Hs: 0,
    setup: function (W, Hs) {
      this.W = W; this.Hs = Hs;
      this.f = Math.min(0.86 * W, 1.18 * Hs);
      this.cx = W * 0.5; this.cy = Hs * 0.5;
      var hf = 0.42;                       // 地平線の高さ（画面上からの割合）
      var tanP = (0.5 - hf) * Hs / this.f;
      var P = Math.atan(tanP);
      this.cp = Math.cos(P); this.sp = Math.sin(P);
      this.horizon = this.cy - this.f * tanP;
    },
    /* out[0]=sx, out[1]=sy, out[2]=奥行き */
    project: function (x, y, z, out) {
      var dy = y + this.D, dz = z - this.H;
      var d = dy * this.cp - dz * this.sp;
      if (d < 0.2) d = 0.2;
      var u = dy * this.sp + dz * this.cp;
      var k = this.f / d;
      out[0] = this.cx + x * k;
      out[1] = this.cy - u * k;
      out[2] = d;
      return out;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
