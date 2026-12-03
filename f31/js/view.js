/* ロケット打ち上げ — 画面とカメラ（見る人の目の位置から、ふつうのカメラのように写す） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U;

  var V = RK.view = {
    canvas: null, ctx: null, W: 1194, H: 834, dpr: 1, maxPix: 3.4e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1194, h = g.innerHeight || 834;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.6, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      this.portrait = h > w * 1.05;
    }
  };

  /* 世界：x 右（東）, y 上, z 奥。見る人は (0, EYE, 0)、発射台は (0, 0, PAD_Z) */
  RK.PAD_Z = 900;
  RK.EYE = 22;
  var RE = 6.37e6 / 0.87;   /* 地球の丸み（大気の曲がりも少し入れる） */

  var cam = RK.cam = {
    yaw: 0, pitch: 0, F: 6000,
    ex: 0, ey: RK.EYE, ez: 0,
    cy: 1, sy: 0, cp: 1, sp: 0, ox: 0, oy: 0,
    shx: 0, shy: 0,
    begin: function () {
      this.cy = Math.cos(this.yaw); this.sy = Math.sin(this.yaw);
      this.cp = Math.cos(this.pitch); this.sp = Math.sin(this.pitch);
      this.ox = V.W * 0.5 + this.shx; this.oy = V.H * 0.5 + this.shy;
    },
    /* 世界 → 画面。o.s は 1m が何 px か、o.z は奥行き（負なら後ろ） */
    proj: function (x, y, z, o) {
      var dx = x - this.ex, dy = y - this.ey - curv(x, z), dz = z - this.ez;
      var x1 = dx * this.cy - dz * this.sy, z1 = dx * this.sy + dz * this.cy;
      var y2 = dy * this.cp - z1 * this.sp, z2 = dy * this.sp + z1 * this.cp;
      o.z = z2;
      if (z2 < 0.5) z2 = 0.5;
      o.x = this.ox + this.F * x1 / z2; o.y = this.oy - this.F * y2 / z2; o.s = this.F / z2;
      return o;
    },
    /* 画面の縦位置 ↔ 仰角（画面の中央の線で） */
    elToY: function (el) { return this.oy - this.F * Math.tan(el - this.pitch); },
    yToEl: function (y) { return this.pitch + Math.atan((this.oy - y) / this.F); },
    horizonY: function () { return this.oy + this.F * Math.tan(this.pitch + horizonDip); },
    /* 世界の点を画面の (fx, fy) 割合の位置に置く向き */
    aim: function (x, y, z, fx, fy, F, out) {
      var dx = x - this.ex, dy = y - this.ey, dz = z - this.ez, h = Math.sqrt(dx * dx + dz * dz);
      var az = Math.atan2(dx, dz), el = Math.atan2(dy, h);
      out.yaw = az - Math.atan((fx - 0.5) * V.W / F);
      out.pitch = el - Math.atan((0.5 - fy) * V.H / F);
      out.F = F;
      return out;
    }
  };
  function curv(x, z) { var d2 = x * x + z * z; return d2 > 4e6 ? d2 / (2 * RE) : 0; }
  RK.curv = curv;
  var horizonDip = Math.sqrt(2 * RK.EYE / RE);
  RK.horizonDip = horizonDip;
})(window);
