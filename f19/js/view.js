/* オーロラ — 画面の大きさ・カメラ（北の空を見上げる遠近法）・投影 */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, D2R = U.D2R;

  /* 座標：観測者が原点。x = 右（東より）、y = 上、z = 前（北より）。オーロラは km 単位。 */
  var V = AR.view = {
    W: 1194, H: 834, dpr: 1, portrait: false,
    F: 600, cx: 597, cy: 417, yh: 470, tanA: 0, cosA: 1, sinA: 0,
    yaw: 25 * D2R,                 /* 画面の中心が向く方位（北から東まわり）: 北北東 */
    R: 6371,                       /* 地球の半径 km */

    layout: function (w, h) {
      this.W = w; this.H = h;
      this.portrait = h > w * 1.05;
      /* 長い辺で約 90° が見える広角 */
      this.F = Math.max(w, h) * 0.5;
      this.cx = w * 0.5; this.cy = h * 0.5;
      this.yh = Math.round(h * (this.portrait ? 0.6 : 0.56));
      this.tanA = (this.yh - this.cy) / this.F;
      var a = Math.atan(this.tanA);
      this.cosA = Math.cos(a); this.sinA = Math.sin(a);
    },

    /* 3次元の点 → 画面（CSS px）。後ろなら false */
    proj: function (x, y, z, o) {
      var yc = y * this.cosA - z * this.sinA, zc = y * this.sinA + z * this.cosA;
      if (zc < 0.5) return false;
      o.x = this.cx + this.F * x / zc;
      o.y = this.cy - this.F * yc / zc;
      return true;
    },
    /* 方位（北から東まわり, rad）・高度（rad）→ 画面 */
    altaz: function (alt, az, o) {
      var ca = Math.cos(alt), r = az - this.yaw;
      return this.proj(ca * Math.sin(r), Math.sin(alt), ca * Math.cos(r), o);
    },
    /* 画面 → 見ている方向（単位ベクトル） */
    unproj: function (X, Y) {
      var dx = (X - this.cx) / this.F, dy = -(Y - this.cy) / this.F, dz = 1;
      var x = dx, y = dy * this.cosA + dz * this.sinA, z = -dy * this.sinA + dz * this.cosA;
      var l = Math.sqrt(x * x + y * y + z * z);
      return { x: x / l, y: y / l, z: z / l };
    },
    /* 画面の点の高度（度） */
    elevAt: function (X, Y) { var d = this.unproj(X, Y); return Math.asin(d.y) / D2R; },
    /* 地平線の上の高度 e（度）の画面の高さ（中央付近） */
    yOfElev: function (e) { var o = {}; this.proj(0, Math.sin(e * D2R), Math.cos(e * D2R), o); return o.y; }
  };
})(window);
