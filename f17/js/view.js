/* アサガオ — 画面・カメラ・投影 */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U;

  var V = AG.view = {
    canvas: null, ctx: null, W: 1366, H: 1024, dpr: 1, maxPix: 3.4e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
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
      this.changed = true;
    }
  };

  /* カメラ：少し上から見下ろす（正射影＋傾き） */
  var T = 0.19, cosT = Math.cos(T), sinT = Math.sin(T);
  var cam = AG.cam = {
    x: 0, y: 0, s: 20,          /* 画面の基準点にくる世界座標（投影後）と倍率 px/cm */
    ax: 0.45, ay: 0.5,          /* 基準点の画面上の位置（割合） */
    tx: 0, ty: 0, ts: 20,       /* 目標 */
    cosT: cosT, sinT: sinT, tilt: T,
    shakeX: 0, shakeY: 0,
    /* 世界 → 画面 */
    px: function (x, z) { return V.W * this.ax + (x - this.x) * this.s; },
    py: function (y, z) { return V.H * this.ay - ((y * cosT - z * sinT) - this.y) * this.s; },
    depth: function (y, z) { return z * cosT + y * sinT; },
    P: function (p, out) {
      out = out || {};
      out.x = V.W * this.ax + (p.x - this.x) * this.s;
      out.y = V.H * this.ay - ((p.y * cosT - p.z * sinT) - this.y) * this.s;
      out.d = p.z * cosT + p.y * sinT;
      return out;
    },
    /* 画面 → 世界（z を固定して逆算） */
    unproj: function (sx, sy, z) {
      var x = (sx - V.W * this.ax) / this.s + this.x;
      var yp = (V.H * this.ay - sy) / this.s + this.y;
      var y = (yp + z * sinT) / cosT;
      return { x: x, y: y, z: z };
    },
    /* 3次元の方向 → 画面上の方向（長さそのまま、y は下向き正） */
    dirX: function (v) { return v.x; },
    dirY: function (v) { return -(v.y * cosT - v.z * sinT); },
    update: function (dt) {
      var k = 1.6;
      this.x = U.approach(this.x, this.tx, k, dt);
      this.y = U.approach(this.y, this.ty, k, dt);
      /* 倍率は対数で寄せる */
      var ls = Math.log(this.s), lt = Math.log(this.ts);
      this.s = Math.exp(U.approach(ls, lt, k * 0.9, dt));
    },
    snap: function () { this.x = this.tx; this.y = this.ty; this.s = this.ts; },
    /* 投影後の y 範囲 [y0,y1] と x 範囲 [x0,x1] が収まるように目標を決める */
    frame: function (x0, x1, y0, y1, fx, fy, maxS) {
      fx = fx || 0.8; fy = fy || 0.8;
      var sx = V.W * fx / Math.max(1, x1 - x0), sy = V.H * fy / Math.max(1, y1 - y0);
      this.ts = Math.min(sx, sy);
      if (maxS && this.ts > maxS) this.ts = maxS;
      this.tx = (x0 + x1) / 2 + (0.5 - this.ax) * V.W / this.ts;
      this.ty = (y0 + y1) / 2 + (this.ay - 0.5) * V.H / this.ts;
    }
  };

  /* 光（太陽は左上・手前） */
  AG.light = { L: U.norm3({ x: -0.55, y: 0.66, z: 0.5 }), Vw: { x: 0, y: sinT, z: cosT }, amount: 1, warm: 0, sunny: 1 };
})(window);
