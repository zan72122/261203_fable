/* 湖の結氷 — スケートの跡（なぞった所に2本の刃の跡。少しずつ霜にうもれていく） */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world;

  var SK = KO.skate = {
    layer: null, segs: [], pend: [], strokes: {}, fadeT: 0, bA: null, bB: null, speed: 0, lastNew: [],
    build: function () {
      this.layer = U.makeCanvas(V.W * V.dpr, V.LH * V.dpr);
      this.bA = new KO.Batch(); this.bB = new KO.Batch();
      this.paintAll();
    },
    reset: function () { this.segs = []; this.pend = []; this.strokes = {}; },
    begin: function (id, x, y, T, ghost) {
      this.strokes[id] = { x: x, y: y, sx: x, sy: y, X: null, Z: null, s: 0, T: T, moved: 0, ghost: !!ghost, lastT: T, dirX: 0, dirZ: 0 };
    },
    move: function (id, x, y, T) {
      var st = this.strokes[id]; if (!st) return;
      var mdx = x - st.x, mdy = y - st.y; st.moved += Math.sqrt(mdx * mdx + mdy * mdy); st.x = x; st.y = y;
      /* 指のぶれをならす */
      st.sx += (x - st.sx) * 0.55; st.sy += (y - st.sy) * 0.55;
      var yy = Math.max(V.hY + 4, st.sy), p = V.toPlan(st.sx, yy, {});
      if (st.X === null) { st.X = p.X; st.Z = p.Z; st.lastT = T; return; }
      var dX = p.X - st.X, dZ = p.Z - st.Z, d = Math.sqrt(dX * dX + dZ * dZ);
      var step = 0.012 * st.Z;
      if (d < step) return;
      var n = Math.min(8, Math.ceil(d / step));
      var dt = Math.max(0.008, T - st.lastT); st.lastT = T;
      var sp = d / st.Z / dt; /* 画面に対する速さ */
      this.speed = Math.max(this.speed, Math.min(1.5, sp * 0.35));
      for (var i = 0; i < n; i++) {
        var X0 = st.X + dX * i / n, Z0 = st.Z + dZ * i / n, X1 = st.X + dX * (i + 1) / n, Z1 = st.Z + dZ * (i + 1) / n;
        var l = d / n, tx = dX / d, tz = dZ / d;
        /* 曲がるとき、氷のけずりくず */
        var turn = Math.abs(tx * st.dirZ - tz * st.dirX);
        if ((turn > 0.25 || sp > 4) && Math.random() < 0.5 && KO.fx) KO.fx.shavings(V.sx(X1, Z1), V.sy(Z1), tx, tz, Math.min(1, turn + sp * 0.1));
        st.dirX = tx; st.dirZ = tz;
        this.addPair(X0, Z0, X1, Z1, st.s, st.s + l, tx, tz, T, st.ghost);
        st.s += l;
      }
      st.X = p.X; st.Z = p.Z;
    },
    end: function (id) { var st = this.strokes[id]; delete this.strokes[id]; return st; },
    /* 2本の刃の跡：ゆるくふくらんだりすぼまったり */
    addPair: function (X0, Z0, X1, Z1, s0, s1, tx, tz, T, ghost) {
      var nx = -tz, nz = tx, lam = 1.3, a = 0.075;
      if (!W.isLake(X1, Z1) || !W.isLake(X0, Z0)) return;
      for (var b = 0; b < 2; b++) {
        var ph = b ? Math.PI : 0, sg = b ? -1 : 1;
        var o0 = sg * a * (0.55 + 0.45 * Math.sin(U.TAU * s0 / lam + ph)), o1 = sg * a * (0.55 + 0.45 * Math.sin(U.TAU * s1 / lam + ph));
        this.pend.push({ x0: X0 + nx * o0, z0: Z0 + nz * o0, x1: X1 + nx * o1, z1: Z1 + nz * o1, T: T, a: ghost ? 0.35 : 1 });
      }
    },
    paint: function (T, all) {
      var s = V.dpr, x = this.layer.getContext('2d');
      var list = all ? this.segs : this.pend;
      this.lastNew.length = 0;
      for (var i = 0; i < list.length; i++) {
        var q = list[i], Zm = (q.z0 + q.z1) * 0.5;
        var age = all ? Math.max(0, T - q.T) : 0, fade = Math.exp(-age / 150);
        var x0 = V.sx(q.x0, q.z0) * s, y0 = (V.sy(q.z0) - V.y0) * s, x1 = V.sx(q.x1, q.z1) * s, y1 = (V.sy(q.z1) - V.y0) * s;
        var dx = q.x1 - q.x0, dz = q.z1 - q.z0;
        this.bA.add(x0, y0, x1, y1, V.lineW(Zm, dx, dz, 0.006) * s, 0.62 * q.a * fade);
        this.bB.add(x0, y0, x1, y1, V.lineW(Zm, dx, dz, 0.035) * s, 0.13 * q.a * fade);
        if (!all) { this.segs.push(q); if (i % 3 === 0) this.lastNew.push(q); }
      }
      if (!all) this.pend.length = 0;
      this.bB.flush(x, '236,244,252'); this.bA.flush(x, '252,254,255');
      if (this.segs.length > 14000) this.segs.splice(0, this.segs.length - 12000);
    },
    paintAll: function () {
      this.layer.getContext('2d').clearRect(0, 0, this.layer.width, this.layer.height);
      this.paint(KO.game ? KO.game.T : 0, true);
    },
    update: function (dt, T) {
      this.speed = U.approach(this.speed, 0, 5, dt);
      if (this.pend.length) this.paint(T, false);
      /* 古い跡は霜で少しずつうすれる */
      this.fadeT += dt;
      if (this.fadeT > 3 && this.segs.length) {
        this.fadeT = 0;
        var x = this.layer.getContext('2d');
        x.globalCompositeOperation = 'destination-out'; x.fillStyle = 'rgba(0,0,0,0.02)';
        x.fillRect(0, 0, this.layer.width, this.layer.height); x.globalCompositeOperation = 'source-over';
      }
    },
    draw: function (ctx) {
      if (!this.segs.length) return;
      ctx.drawImage(this.layer, 0, 0, this.layer.width, this.layer.height, 0, V.y0, V.W, V.LH);
    }
  };
})(window);
