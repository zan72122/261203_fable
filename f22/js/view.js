/* 間欠泉 — 画面・カメラ（遠近の投影）・太陽 */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U;

  /* 世界座標：x 右、y 上、z 奥（単位 m）。カメラは原点の真上 E m、水平に前を見る */
  var V = GY.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1, quality: 1, maxPix: 3.0e6,
    E: 2.6,             /* 目の高さ（少し高い所から見ている） */
    f: 800, cx: 683, cy: 573,
    vx: 0, vz: 16,      /* 噴き出し口の位置 */
    M: 10,              /* 揺れ用の余白（CSS px） */
    shx: 0, shy: 0,     /* 画面の揺れ */
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1366, h = g.innerHeight || 1024;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.6, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      this.layout();
    },
    layout: function () {
      var W = this.W, H = this.H, land = W >= H;
      this.f = Math.min(0.78 * H, 0.95 * W);
      this.cy = H * (land ? 0.56 : 0.55);
      this.cx = W * (land ? 0.56 : 0.6);
      this.portrait = !land;
    },
    /* 投影 */
    sx: function (x, z) { return this.cx + this.f * x / z; },
    sy: function (y, z) { return this.cy + this.f * (this.E - y) / z; },
    /* 画面 → 地面(y=0) */
    ground: function (px, py) {
      var d = py - this.cy;
      if (d < 2) d = 2;
      var z = this.f * this.E / d;
      return { x: (px - this.cx) * z / this.f, z: z };
    }
  };

  /* 太陽：見ている人の右うしろ、高さ 30° */
  var el = 30 * U.DEG, az = 162 * U.DEG;
  var L = { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: Math.cos(az) * Math.cos(el) };
  GY.sun = {
    L: L, el: el, az: az,
    /* 太陽と反対の点（虹の中心）の方向 */
    A: { x: -L.x, y: -L.y, z: -L.z },
    /* 影の伸びる向き（地面の上で） */
    shadow: function (y) { var t = y / L.y; return { x: -L.x * t, z: -L.z * t }; }
  };

  /* 風（左へ流れる）。ゆっくり強さが変わる */
  GY.wind = {
    u: -2.4, gust: 0, t: 0,
    update: function (dt) {
      this.t += dt;
      this.gust = U.n1(this.t * 0.13, 3) * 0.9 + U.n1(this.t * 0.47, 5) * 0.35;
      this.u = -2.3 + this.gust;
    }
  };
})(window);
