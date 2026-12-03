/* 湖の結氷 — 進行（風 → 結氷 → 厚くなる → 朝）と、さわったときの反応 */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world;
  var ice = KO.ice, lake = KO.lake, fx = KO.fx, sky = KO.sky, A = KO.audio;

  /* 時間の目安（秒） */
  var AUTO_WIND = 11;      /* だれもさわらなくても、このころ風が吹きはじめる */
  var FULL_BY = 52;        /* 遅くともこの時刻には湖一面が凍る */

  var G = KO.game = {
    T: 0, F: 0, started: false, gustAct: 0, idle: 0, autoT: 0, full: false, tFull: -1,
    tod: 0, sunUp: 0, crackT: 0, crystalSnd: 0, freezeSnd: 0, hint: null, hintT: 0, sunriseDone: false,
    bigCrack: false, events: [],
    reset: function () {
      this.T = 0; this.F = 0; this.started = false; this.gustAct = 0; this.idle = 0; this.autoT = 0; this.full = false; this.tFull = -1;
      this.tod = 0; this.sunUp = 0; this.crackT = 0; this.hint = null; this.hintT = 0; this.sunriseDone = false; this.bigCrack = false;
      ice.reset(); KO.skate.reset();
    },
    /* ---------- 風（凍る前にさわったとき） ---------- */
    wind: function (x, y, dx, dy, str) {
      var yy = Math.max(V.hY + 3, y), p = V.toPlan(x, yy, {});
      var dX, dZ;
      if (dx * dx + dy * dy > 4) {
        var q = V.toPlan(x + dx, Math.max(V.hY + 2, yy + dy), {});
        dX = q.X - p.X; dZ = q.Z - p.Z;
        /* 手前向きの風でも、湖の奥へ流れるように */
        if (dZ < 0) dZ *= 0.3;
      } else { dX = p.X; dZ = p.Z; }
      var l = Math.sqrt(dX * dX + dZ * dZ) || 1; dX /= l; dZ /= l;
      lake.addGust(p.X, p.Z, dX, dZ, str);
      fx.snowDust(p.X - dX * 0.8 * (0.3 + p.Z * 0.06), p.Z - dZ * 0.8 * (0.3 + p.Z * 0.06), dX, dZ, str);
      if (!this.started) { this.started = true; }
      this.gustAct = Math.min(2.2, this.gustAct + 0.45 * str);
      ice.boost(x, yy, V.W * 0.2, 0.32 * str);
      fx.mist(x, Math.max(V.hY + 8, y), dx || (x - V.cx) * 0.2, dy || -60);
      /* 風が運んだ氷のつぶ → 星形の結晶（少しずつ） */
      var n = this.T - (this.lastStar || -9) > 0.5 ? 1 + (Math.random() * 2 * str) | 0 : 0;
      if (n) this.lastStar = this.T;
      for (var i = 0; i < n; i++) {
        var r = (0.3 + Math.random() * 1.2) * U.clamp(p.Z / 6, 0.6, 5);
        var X = p.X + (Math.random() - 0.5) * r * 2, Z = p.Z + (Math.random() - 0.3) * r * 1.5;
        if (Z > 50 || !W.isLake(X, Z) || ice.at(X, Z) > 0.5) continue;
        ice.spawnStar(X, Z, (0.05 + Math.random() * 0.14) * U.clamp(Z / 5, 0.7, 4), this.T + Math.random() * 0.4);
      }
      A.play('gust', str);
      this.idle = 0;
    },
    /* ---------- 凍ったあと：たたくと小さなひび、なぞるとスケート ---------- */
    tapIce: function (x, y) {
      if (y < V.hY + 3) { fx.burst(x, y); A.play('twinkle'); return; }
      var p = V.toPlan(x, y, {});
      if (!W.isLake(p.X, p.Z)) { fx.burst(x, y); A.play('twinkle'); return; }
      ice.spawnStarCrack(p.X, p.Z, this.T);
      A.play('tap');
      this.idle = 0;
    },
    /* ---------- 時間の進み ---------- */
    update: function (dt) {
      var T = this.T += dt;
      this.idle += dt;
      /* 結氷の進み */
      this.gustAct = U.approach(this.gustAct, 0, 0.55, dt);
      if (!this.full) {
        /* さわらなければ自分で風が吹く */
        if (T > AUTO_WIND && this.idle > 5) {
          this.autoT -= dt;
          if (this.autoT <= 0) {
            this.autoT = 2.6 + Math.random() * 1.4;
            var ax = V.W * (0.15 + Math.random() * 0.7), ay = V.hY + (V.H - V.hY) * (0.35 + Math.random() * 0.4);
            this.wind(ax, ay, (Math.random() - 0.3) * 120, -60 - Math.random() * 60, 0.8);
            this.idle = 5.01;
          }
        }
        var rate = this.started ? 0.005 + 0.021 * Math.min(1.4, this.gustAct) : 0;
        this.F += rate * dt;
        var fmin = U.clamp((T - AUTO_WIND) / (FULL_BY - AUTO_WIND), 0, 1);
        this.F = Math.max(this.F, fmin * 1.002);
        ice.F = this.F;
        if (ice.coverage() >= 0.999 || this.F >= 1.0) this.onFull();
        /* 夜明け前の空がゆっくり明るむ */
        this.tod = 0.45 * Math.min(1, this.F);
      } else {
        this.F = Math.min(1.2, this.F + dt * 0.02); ice.F = Math.max(ice.F, this.F);
        var since = T - this.tFull;
        this.tod = Math.min(2, 0.45 + since / 32 * 1.55);
        /* 厚くなる途中：ときどき氷が鳴り、ひびが走る */
        this.crackT -= dt;
        if (this.crackT <= 0) {
          this.crackT = since < 40 ? 2.5 + Math.random() * 3 : 5 + Math.random() * 7;
          this.autoCrack(since);
        }
        if (!this.bigCrack && since > 9) { this.bigCrack = true; this.longCrack(); }
        if (!this.sunriseDone && this.tod > 1.2) { this.sunriseDone = true; A.play('sunrise'); }
      }
      ice.Jrate = this.full ? 2.4 : 1;
      ice.update(dt, T);
      sky.updateSun(this.tod);
      this.sunUp = sky.sun.up;
      /* 光の色（夜明け前は青く、朝は白く暖かく） */
      var L0 = [0.78, 0.8, 0.98], L1 = [1.02, 0.9, 0.9], L2 = [1.06, 1.04, 1.0];
      ice.light = this.tod < 1 ? U.mix(L0, L1, this.tod) : U.mix(L1, L2, Math.min(1, this.tod - 1));
      /* 結晶が育つ音・凍っていく音（ひかえめに） */
      if (!this.full && this.started) {
        this.crystalSnd -= dt; this.freezeSnd -= dt;
        if (ice.pend.length > 30 && this.crystalSnd <= 0) { this.crystalSnd = 0.5 + Math.random() * 0.8; A.play('crystal'); }
        if (ice.newly.length > 4 && this.freezeSnd <= 0) { this.freezeSnd = 0.9 + Math.random() * 1.2; A.play('freeze'); }
      }
      this.updateHint(dt);
    },
    settled: function () { return this.full && this.T - this.tFull > 34 && this.tod >= 2; },
    onFull: function () {
      if (this.full) return;
      this.full = true; this.tFull = this.T; this.F = Math.max(1.0, this.F); ice.F = Math.max(ice.F, 1.02);
      ice.full = true; ice.tFull = this.T;
      this.crackT = 2.2;
      fx.shimmer();
      A.play('full');
      this.idle = 0;
    },
    autoCrack: function (since) {
      var p = ice.randomIcePoint(0.6); if (!p) return;
      var len = (0.3 + Math.random() * 1.2) * U.clamp(p.Z / 5, 0.8, 8);
      ice.spawnCrack(p.X, p.Z, len, Math.random() * U.TAU, this.T);
      if (Math.random() < 0.5) A.play('sing', 0.8 + Math.random() * 0.4); else { A.play('creak'); A.play('crack'); }
    },
    longCrack: function () {
      /* 湖を横切る長いひび（遠く） */
      var Z = 14 + Math.random() * 10, X = W.Xls(Z) + 0.5;
      ice.spawnCrack(X, Z, Z * 2.4, -0.05 + Math.random() * 0.1, this.T, Z * 2.4 / 1.4);
      A.play('boom');
    },
    /* ---------- 合図（光る指先） ---------- */
    updateHint: function (dt) {
      var base = (!this.full && this.idle > 4 && this.T > 2.5) || (this.full && this.T - this.tFull > 3 && this.idle > 6);
      if (!this.hint) this.hint = { a: 0, t: 0, trail: [], mode: '' };
      var h = this.hint;
      /* 4回に1回はひと休み */
      var want = base && Math.floor(h.t / (this.full ? 4.2 : 3.2)) % 4 !== 3;
      h.a = U.approach(h.a, want ? 1 : 0, 3, dt);
      if (h.a < 0.01 && !base) { h.trail.length = 0; h.t = 0; return; }
      h.t += dt;
      var mode = this.full ? 'skate' : 'wind';
      if (h.mode !== mode) { h.mode = mode; h.t = 0; h.trail.length = 0; }
      var cyc = mode === 'wind' ? 3.2 : 4.2, u = (h.t % cyc) / cyc, x, y;
      var cy = Math.floor(h.t / cyc);
      if (cy !== h.cy) { h.cy = cy; if (KO.skate.strokes.hint) KO.skate.end('hint'); h.ox = (Math.random() - 0.5) * 0.3; h.oy = (Math.random() - 0.5) * 0.16; h.trail.length = 0; }
      if (u < 0.05) h.trail.length = 0;
      if (mode === 'wind') {
        /* 下から湖の奥へ、さっとなでる */
        var k = U.easeInOut(U.sat(u / 0.7));
        x = V.W * (0.38 + h.ox * 0.6 + 0.26 * k); y = V.H * 0.86 - (V.H - V.hY) * 0.5 * k;
      } else {
        /* 氷の上に S 字を描く */
        var k2 = U.sat(u / 0.8);
        x = V.W * (0.3 + h.ox + 0.4 * k2); y = V.hY + (V.H - V.hY) * (0.62 + h.oy + 0.12 * Math.sin(k2 * U.TAU + h.ox * 6));
        /* 跡のお手本は最初の2回だけ（ずっと描くと落書きのようにたまる） */
        if (u < 0.8 && want && h.a > 0.6 && cy < 2) {
          if (!KO.skate.strokes.hint) KO.skate.begin('hint', x, y, this.T, true);
          KO.skate.move('hint', x, y, this.T);
        } else if (KO.skate.strokes.hint) KO.skate.end('hint');
      }
      if (u < 0.85) { h.trail.push({ x: x, y: y }); if (h.trail.length > 16) h.trail.shift(); }
      else if (h.trail.length) h.trail.shift();
    }
  };
})(window);
