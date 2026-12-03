/* 間欠泉 — 地下の圧力と進行（しずか → 圧力がたまる → ドーム → 噴出 → 引く → もどる → しずか…） */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U, V = GY.view, LD = GY.land;

  var G = GY.geyser = {
    t: 0, phase: 'rest', pt: 0,
    p: 0.07,            /* 地下の圧力 0..1（1 で噴く） */
    nat: 0.0225,        /* 何もしなくても たまる速さ（約42秒で噴く → 60秒以内を保証） */
    cycle: 0, idle: 0, holding: false, holdT: 0,
    shake: 0, push: 0, pushV: 0,
    hist: [],           /* 噴いた時刻（確認用） */
    extra: 0, levFrom: 0, pend: [], lastTap: -9,
    act: function () { return U.sstep(0.03, 1, this.p); },

    update: function (dt) {
      this.t += dt; this.pt += dt; this.idle += dt;
      var P = GY.pool, S = GY.steam, J = GY.jet, A = GY.audio, a = this.act();
      for (var q = this.pend.length - 1; q >= 0; q--) {
        var pe = this.pend[q];
        if (this.t < pe.t) continue;
        this.pend.splice(q, 1);
        if (this.phase !== 'rest') continue;
        P.kick(1.1 + 2.6 * pe.a);
        this.bubbleBurst(1 + Math.round(pe.a * 3));
        S.ventPuff(0.3 + pe.a, 0.8 + pe.a);
        A.rumble(0.35 + pe.a * 0.6);
      }
      switch (this.phase) {
        case 'rest':
          this.p += this.nat * dt;
          if (this.holding) {
            this.holdT += dt;
            this.p += 0.065 * dt;
            /* 押し続けると、ときどき湯がぐっと持ち上がる */
            if (this.holdT > 0.55) { this.holdT = 0; P.kick(0.9 + 2.0 * a); this.bubbleBurst(2); }
          }
          /* 泡：はじめは時々、圧力がたまるほど多く */
          var br = 0.28 * U.sstep(0.02, 0.09, this.p) + 2.8 * a * a;
          if (Math.random() < br * dt) P.bubble(a > 0.5 && Math.random() < 0.4);
          /* 湯面の湯気 */
          var sr = 1.4 + 7 * a;
          if (Math.random() < sr * dt) this.surfaceSteam(0.6 + a * 0.8, 0.24 + 0.26 * a);
          /* 圧力が高いと、ひとりでに盛り上がる（息づき） */
          if (a > 0.42 && Math.random() < (a - 0.38) * 1.3 * dt) { P.kick(0.6 + 2.4 * a * Math.random()); A.rumble(0.3 + a * 0.5); }
          P.boil = U.approach(P.boil, U.sat(a * a * 1.2), 1.5, dt);
          P.lev = U.approach(P.lev, 0.012 * Math.sin(this.t * 2.3) * a, 3, dt);
          P.dome = U.approach(P.dome, 0, 6, dt);
          if (this.p >= 1) { this.p = 1; this.go('dome'); A.swell(); }
          break;
        case 'dome':
          /* 水が少し沈んでから、青いドームが盛り上がる */
          var k = this.pt;
          P.lev = k < 0.3 ? -0.07 * U.smooth(k / 0.3) : -0.07;
          P.mound = U.approach(P.mound, 0, 6, dt);
          var dk = U.sat((k - 0.25) / 0.95);
          P.dome = 1.9 * dk * dk * (1.4 - 0.4 * dk);
          P.domeR = 1.2 + 0.8 * dk;
          P.boil = 1;
          if (Math.random() < 10 * dt) this.surfaceSteam(0.9, 0.35);
          if (k >= 1.2) {
            var pw = U.rand(0.92, 1.18);
            J.burst(pw, 1.9, 0);
            this.extra = 0;
            if (Math.random() < 0.4 || this.cycle === 1) { J.burst(U.rand(0.5, 0.75), 1.3, 2.3); this.extra = 2.4; if (Math.random() < 0.3) { J.burst(U.rand(0.4, 0.6), 1.0, 4.4); this.extra = 4.5; } }
            this.hist.push(Math.round(this.t * 10) / 10);
            P.dome = 0; P.mound = 0; P.moundV = 0;
            this.shake = 1;
            A.erupt(pw, this.extra);
            P.flow = 1;
            this.go('erupt');
          }
          break;
        case 'erupt':
          P.dome = 0;
          P.lev = U.approach(P.lev, -0.1, 1.2, dt);
          P.boil = U.approach(P.boil, 0.6, 1, dt);
          if (Math.random() < 6 * dt) this.wetSteam();
          if (this.pt > 3.6 + this.extra) { this.levFrom = P.lev; this.go('drain'); A.drain(); }
          break;
        case 'drain':
          /* 湯が穴へ吸いこまれる */
          var kd = U.easeInOut(this.pt / 3.2);
          P.lev = U.lerp(this.levFrom, -0.55, kd);
          P.swirl = Math.sin(Math.min(1, this.pt / 3.2) * Math.PI) * 0.9;
          P.boil = U.approach(P.boil, 0, 1.5, dt);
          if (Math.random() < 4 * dt) this.wetSteam();
          if (Math.random() < 2.5 * dt) S.ventPuff(0.5, 1.2);
          if (this.pt >= 3.2) { this.go('refill'); A.refill(); }
          break;
        case 'refill':
          /* 静かに水がもどる */
          var kr = U.easeOut(this.pt / 9);
          P.lev = U.lerp(-0.55, 0, kr);
          P.swirl = U.approach(P.swirl, 0, 2, dt);
          if (Math.random() < 1.2 * dt) this.wetSteam();
          if (Math.random() < 2.2 * dt) this.surfaceSteam(0.5, 0.18);
          if (Math.random() < 0.5 * dt && this.pt > 2) GY.pool.ripple(U.rand(-0.6, 0.6), U.rand(-0.4, 0.4), 0.3, 0.7);
          if (this.pt >= 9) { P.lev = 0; this.p = 0; this.cycle++; this.go('rest'); }
          break;
      }
      GY.pool.flow = Math.max(0, GY.pool.flow - dt / (this.phase === 'erupt' ? 30 : 9));
      /* 遠くの小さな湯だまりの湯気 */
      for (var i = 0; i < LD.smallPools.length; i++) {
        var sp = LD.smallPools[i];
        if (Math.random() < 1.3 * dt) S.emit(sp.x + U.rand(-1, 1) * sp.r, 0.2, sp.z + U.rand(-0.5, 0.5) * sp.r, 0, 0.6, 0, sp.r * 0.6, 0.5, 0.32, U.rand(5, 8), 0.8);
      }
      /* 揺れと押した感じ */
      this.shake = Math.max(0, this.shake - dt * 0.7);
      this.pushV += (-60 * this.push - 9 * this.pushV) * dt;
      this.push += this.pushV * dt;
      var sa = this.shake * this.shake * 4 + (this.phase === 'rest' ? a * a * 0.6 : 0);
      V.shx = (Math.random() - 0.5) * sa; V.shy = (Math.random() - 0.5) * sa + this.push * 6;
      A.level(this.phase === 'rest' ? a : this.phase === 'dome' ? 1 : 0.2, this.holding);
    },
    go: function (ph) { this.phase = ph; this.pt = 0; },
    surfaceSteam: function (r, al) {
      var th = Math.random() * U.TAU, rr = Math.sqrt(Math.random()) * 4.6;
      GY.steam.surfacePuff(V.vx + Math.cos(th) * rr, V.vz + Math.sin(th) * rr * 0.85, r * U.rand(0.7, 1.2), al);
    },
    /* 湯をかぶった地面から立つ湯気 */
    wetSteam: function () {
      var x = V.vx + U.rand(-9, 0.5), z = V.vz + U.rand(-3, 5);
      var dx = x - V.vx, dz = z - V.vz;
      if (Math.sqrt(dx * dx + dz * dz) < LD.R(Math.atan2(dz, dx))) return;
      GY.steam.emit(x, 0.15, z, 0, 0.5, 0, U.rand(0.4, 0.8), 0.4, U.rand(0.15, 0.28), U.rand(3, 5), 0.6);
    },
    bubbleBurst: function (n) { for (var i = 0; i < n; i++) GY.pool.bubble(true); },

    /* 地面を押す */
    tap: function () {
      this.idle = 0;
      this.push = Math.min(this.push + 0.45, 0.9);
      GY.audio.thump(this.phase === 'rest' ? this.act() : 0.2);
      if (this.phase !== 'rest') return false;
      this.holding = true; this.holdT = 0;
      var before = this.act();
      /* 間をあけずに連打しても一気には上がらない（盛り上がる途中を見られるように） */
      var gap = this.t - this.lastTap; this.lastTap = this.t;
      this.p = Math.min(1, this.p + 0.04 * (gap < 0.3 ? 0.5 : 1));
      var a = this.act();
      /* 押した力が地下を伝わって、少しあとで湯が持ち上がる */
      this.pend.push({ t: this.t + 0.16, a: a });
      return before < a;
    },
    release: function () { this.holding = false; }
  };
})(window);
