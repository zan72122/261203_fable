/* 渦潮 — 画面・カメラ（観潮船の上から海を見る透視投影） */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U;

  var V = UZ.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1, maxPix: 4.2e6, quality: 1, gen: 0,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1366, h = g.innerHeight || 1024;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * Math.min(1, this.quality * 1.15) / (w * h));
      dpr = Math.max(0.75, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      cam.layout(w, h);
      this.gen++;
    }
  };

  /* カメラ：海面から Hc[m] の高さ、少し下を向く。x 右、y 上、z 奥（単位 m） */
  var cam = UZ.cam = {
    Hc: 14, th: 0.25, f: 900, cx: 683, cy: 512, sinT: 0, cosT: 1, hy: 260,
    layout: function (W, H) {
      var land = W >= H;
      this.f = Math.min(W / (2 * Math.tan(36 * Math.PI / 180)), H / (2 * Math.tan(26 * Math.PI / 180)));
      this.cx = W / 2; this.cy = H / 2;
      var hy = (land ? 0.23 : 0.25) * H;              /* 水平線の高さ */
      this.th = Math.atan((this.cy - hy) / this.f);
      this.sinT = Math.sin(this.th); this.cosT = Math.cos(this.th);
      this.hy = this.cy - this.f * Math.tan(this.th);
    },
    /* 世界 → 画面（CSS px）。out.d に奥行き（カメラ前方の距離） */
    P: function (x, y, z, out) {
      var yr = y - this.Hc;
      var yc = yr * this.cosT + z * this.sinT, zc = -yr * this.sinT + z * this.cosT;
      if (zc < 0.05) zc = 0.05;
      out = out || {};
      out.x = this.cx + this.f * x / zc; out.y = this.cy - this.f * yc / zc; out.d = zc;
      return out;
    },
    sx: function (x, y, z) { var yr = y - this.Hc, zc = -yr * this.sinT + z * this.cosT; return this.cx + this.f * x / Math.max(0.05, zc); },
    sy: function (x, y, z) { var yr = y - this.Hc, zc = -yr * this.sinT + z * this.cosT; return this.cy - this.f * (yr * this.cosT + z * this.sinT) / Math.max(0.05, zc); },
    /* 鏡に映った世界（海面で上下反転）→ 画面 */
    Pm: function (x, y, z, out) { return this.P(x, -y, z, out); },
    /* 画面 → 海面（y=0）。水平線より上なら null */
    toWater: function (sx, sy, out) {
      var a = (sx - this.cx) / this.f, b = -(sy - this.cy) / this.f;
      var dy = -this.sinT + b * this.cosT, dz = this.cosT + b * this.sinT;
      if (dy > -1e-4) return null;
      var t = -this.Hc / dy;
      out = out || {};
      out.x = a * t; out.z = dz * t; out.t = t;
      return out;
    },
    /* 海面上の点での 1m の画面上の長さ（横方向） */
    scaleAt: function (x, z) { var zc = this.Hc * this.sinT + z * this.cosT; return this.f / Math.max(0.05, zc); },
    /* 海面上の点を見下ろす角の sin（楕円のつぶれ具合） */
    squashAt: function (x, z) { var d = Math.sqrt(x * x + z * z + this.Hc * this.Hc); return this.Hc / d; }
  };

  /* 光：太陽は左手前の高いところ（午後の早い時間） */
  var L = { x: -0.42, y: 0.78, z: -0.46 }, l = Math.sqrt(L.x * L.x + L.y * L.y + L.z * L.z);
  UZ.sun = { x: L.x / l, y: L.y / l, z: L.z / l };
})(window);
