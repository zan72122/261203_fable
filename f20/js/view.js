/* 干潮と満潮 — 画面とカメラ（堤防の上から沖を見る遠近の投影） */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U;

  var V = TD.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1, maxPix: 3.4e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1366, h = g.innerHeight || 1024;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.75, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      cam.setup(w, h);
    }
  };

  /* カメラ：地面から高さ Hc の所に立ち、少し下を向く。
     世界座標: x = 右, y = 上, z = 沖へ（カメラの足もとが z=0） */
  var cam = TD.cam = {
    Hc: 6.0, f: 1000, p: 0.18, cx: 0, cy: 0, yh: 300, cosp: 1, sinp: 0,
    setup: function (W, H) {
      this.cx = W * 0.5; this.cy = H * 0.5;
      this.f = Math.min(1.07 * H, 1.25 * W);
      this.yh = Math.round(H * (W > H ? 0.30 : 0.29));
      this.p = Math.atan((this.cy - this.yh) / this.f);
      this.cosp = Math.cos(this.p); this.sinp = Math.sin(this.p);
    },
    /* 画面の行 sy の地面までの係数（t: 視線の長さの倍率、z: 沖への距離） */
    rowT: function (sy) {
      var b = (sy - this.cy) / this.f, den = b * this.cosp + this.sinp;
      return den > 1e-6 ? this.Hc / den : 1e7;
    },
    rowZ: function (sy) {
      var b = (sy - this.cy) / this.f, den = b * this.cosp + this.sinp;
      if (den <= 1e-6) return 1e7;
      return this.Hc / den * (this.cosp - b * this.sinp);
    },
    /* 世界の点 → 画面 */
    P: function (x, y, z, out) {
      out = out || {};
      var qy = y - this.Hc;
      var d = -qy * this.sinp + z * this.cosp;
      var up = qy * this.cosp + z * this.sinp;
      if (d < 0.05) d = 0.05;
      out.x = this.cx + this.f * x / d;
      out.y = this.cy - this.f * up / d;
      out.s = this.f / d;         /* 1m が何px か */
      out.d = d;
      return out;
    },
    /* 画面 → 地面 (y=0) */
    ground: function (sx, sy, out) {
      out = out || {};
      var a = (sx - this.cx) / this.f, t = this.rowT(sy), b = (sy - this.cy) / this.f;
      out.x = t * a; out.z = t * (this.cosp - b * this.sinp);
      return out;
    },
    /* 方向（方位 az: 右が正、仰角 el）→ 画面 */
    dirP: function (az, el, out) {
      out = out || {};
      var ce = Math.cos(el), dx = ce * Math.sin(az), dy = Math.sin(el), dz = ce * Math.cos(az);
      var yc = dy * this.cosp + dz * this.sinp, zc = -dy * this.sinp + dz * this.cosp;
      if (zc < 0.01) zc = 0.01;
      out.x = this.cx + this.f * dx / zc; out.y = this.cy - this.f * yc / zc;
      return out;
    },
    /* 画面 → 方向 */
    scrDir: function (sx, sy, out) {
      out = out || {};
      var a = (sx - this.cx) / this.f, b = (sy - this.cy) / this.f;
      var dx = a, dy = -b * this.cosp - this.sinp, dz = -b * this.sinp + this.cosp;
      var l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      out.az = Math.atan2(dx, dz); out.el = Math.asin(dy / l);
      return out;
    }
  };

  /* 太陽（画面の右の外、低い） */
  TD.SUN = { az: 0.96, el: 0.21 };
  (function () {
    var s = TD.SUN, ce = Math.cos(s.el);
    s.x = ce * Math.sin(s.az); s.y = Math.sin(s.el); s.z = ce * Math.cos(s.az);
  })();
})(window);
