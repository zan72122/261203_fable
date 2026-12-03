/* 湖の結氷 — 画面・カメラ（岸に立って湖を見る透視投影）・湖の形 */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U;

  var V = KO.view = {
    canvas: null, ctx: null, W: 1194, H: 834, dpr: 1, maxPix: 2.6e6, quality: 1,
    /* 透視投影：水面上の点 (X 右, Z 奥) [m] → 画面 */
    f: 1000, hc: 1.7, hY: 300, cx: 597,
    y0: 298, LH: 536,          /* 湖の層（地平線の少し上から画面下まで）*/
    gen: 0,                    /* 画面の作り直しの回数 */
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1194, h = g.innerHeight || 834;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.7, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      /* 横の見える広さは向きによらず同じ。手前の岸の水ぎわが画面の 92% の高さにくるよう目の高さを決める */
      var hYr = w > h ? 0.355 : 0.33;
      this.f = 0.87 * w;
      this.hY = h * hYr;
      this.hc = (0.92 - hYr) * h * W.Z0 / this.f;
      this.cx = w * 0.5;
      this.y0 = Math.floor(this.hY) - 2;
      this.LH = h - this.y0;
      this.gen++;
    },
    /* 水面 → 画面 */
    sx: function (X, Z) { return this.cx + this.f * X / Z; },
    sy: function (Z) { return this.hY + this.f * this.hc / Z; },
    /* 高さ y の点 → 画面 y */
    syh: function (Z, y) { return this.hY + this.f * (this.hc - y) / Z; },
    /* 画面 → 水面（地平線より上は遠くへ） */
    toPlan: function (x, y, out) {
      out = out || {};
      var d = Math.max(0.6, y - this.hY);
      out.Z = this.f * this.hc / d;
      out.X = (x - this.cx) * out.Z / this.f;
      return out;
    },
    /* 1m が画面で何 px か（横方向） */
    ppm: function (Z) { return this.f / Z; },
    /* 水面上の細い線の見かけの太さ（向きで変わる：横向きの線は薄く見える） */
    lineW: function (Z, dx, dz, w) {
      var l = Math.sqrt(dx * dx + dz * dz) || 1, px = -dz / l, pz = dx / l, k = this.hc / Z;
      return this.f / Z * w * Math.sqrt(px * px + pz * pz * k * k);
    },
    /* 水の反射率（フレネル・少し強め） */
    fresnel: function (Z) {
      var s = this.hc / Math.sqrt(this.hc * this.hc + Z * Z), r = 0.02 + 0.98 * Math.pow(1 - s, 5);
      return 0.12 + 0.88 * r;
    }
  };

  /* ---------- 湖の形（世界座標・向きによらず同じ） ---------- */
  var W = KO.world = {
    Z0: 3.7,
    /* 手前の岸の水ぎわ */
    Znb: function (X) { return 3.7 + 0.06 * X * X + 0.14 * (U.noise1(X * 0.9 + 3, 2) - 0.5); },
    /* 左の岸（奥へ斜めにのびる） */
    Xls: function (Z) { return -(0.9 + 0.32 * Z) + (U.noise1(Z * 0.12 + 1, 5) - 0.5) * (0.35 + 0.05 * Z); },
    /* 向こう岸 */
    Zfs: function (X) { return 240 + 30 * (U.noise1(X * 0.02 + 7, 9) - 0.5); },
    /* 右の岸（画面の外） */
    Xrs: function (Z) { return 10 + 0.65 * Z; },
    isLake: function (X, Z) {
      return Z > this.Znb(X) && X > this.Xls(Z) && Z < this.Zfs(X) && X < this.Xrs(Z);
    },
    /* いちばん近い岸までの距離 [m] */
    shoreDist: function (X, Z) {
      var dn = Z - this.Znb(X), dl = (X - this.Xls(Z)) * 0.952, df = this.Zfs(X) - Z, dr = (this.Xrs(Z) - X) * 0.838;
      return Math.min(dn, dl, df, dr);
    }
  };
})(window);
