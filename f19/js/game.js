/* オーロラ — 進行（暗い空 → かすかな帯 → 爆発的にひろがる → 余韻）と、なぞる・さわる操作 */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, V = AR.view, D2R = U.D2R;
  var A = AR.aurora, FX = AR.fx;

  var BREAK_MAX = 40;        /* なにもしなくても、この秒数でオーロラが爆発する（60秒以内の転機） */
  var STORM_LEN = 48;        /* 空いっぱいの時間 */

  function snd(name, v) { if (AR.audio) AR.audio.play(name, v); }

  var G = AR.game = {
    time: 0, phase: 'dark', phaseT: 0, energy: 0, lastTouch: -100, touched: false,
    arcs: [], main: null, hintNext: 3.5, meteorNext: 1e9, surgeNext: 1e9, surge: 0, tintOut: [],
    log: [],

    reset: function () {
      A.curtains.length = 0; this.arcs.length = 0; this.main = null;
      this.time = 0; this.phase = 'dark'; this.phaseT = 0; this.energy = 0;
    },
    setPhase: function (p) {
      this.phase = p; this.phaseT = 0; this.log.push([p, Math.round(this.time * 10) / 10]);
    },

    /* 画面の点 → 空の高度（度）。地面・湖をさわったときは、その上の空へ置きかえる */
    skyPoint: function (X, Y) {
      var L = AR.land, ry = L.ridgeAt(X);
      if (Y < ry - 2) return { X: X, Y: Y };
      if (L.inLake(X, Y)) return { X: X, Y: Math.max(V.H * 0.06, 2 * V.yh - Y) };
      return { X: X, Y: Math.max(V.H * 0.08, V.yOfElev(12) - (Y - V.yh) * 0.6) };
    },
    /* 高度 e（度）に下のふちが見える距離 km */
    distForElev: function (e, hb) {
      var t = Math.tan(Math.max(2, e) * D2R), R = V.R;
      return R * (-t + Math.sqrt(t * t + 2 * hb / R));
    },
    newCurtain: function (o) {
      var c = new A.Curtain(o);
      A.curtains.push(c);
      return c;
    },
    /* さわった所に一番近いカーテン（下のふちの高さで比べる） */
    nearestCurtain: function (X, Y, maxDy) {
      var best = null, bd = 1e9;
      for (var i = 0; i < A.curtains.length; i++) {
        var c = A.curtains[i];
        if (c.It < 0.02 && c.I < 0.02) continue;
        var by = c.baseYAt(X), dy = Math.abs(by - Y);
        /* 光は下のふちから上へひろがるので、ふちより上をさわっても同じカーテン */
        if (Y < by) dy *= 0.45;
        if (dy < bd) { bd = dy; best = c; }
      }
      if (maxDy !== undefined && bd > maxDy) return null;
      return best;
    },

    /* かすかな帯：なぞった高さにアーチをつくる・強める */
    arcAt: function (X, Y, amt, weak) {
      var p = this.skyPoint(X, Y), e = U.clamp(V.elevAt(p.X, p.Y), 5, 26);
      var d = V.unproj(p.X, p.Y), az = Math.atan2(d.x, d.z);
      var c = this.nearestCurtain(p.X, p.Y, V.H * 0.09);
      if (!c && this.arcs.length < 3) {
        var yaw = U.rand(-0.1, 0.1), z0 = this.distForElev(e, 105) * Math.cos(az - yaw);
        c = this.newCurtain({ z0: z0, yaw: yaw, hb: 105, Hh: 125, I: 0, act: 0.06, seed: 11 + this.arcs.length * 17, fill: 0 });
        c.It = 0.12;
        this.arcs.push(c);
        if (!this.main) this.main = c;
        if (this.phase === 'dark') this.setPhase('arc');
        snd('appear', weak ? 0.5 : 1);
      }
      if (!c) c = this.nearestCurtain(p.X, p.Y);
      if (!c) return;
      var s = c.sOfScreen(p.X, p.Y);
      c.poke(s, amt * (weak ? 0.5 : 1));
      c.It = Math.min(0.28, c.It + amt * 0.012 * (weak ? 0.5 : 1));
      /* なぞった高さへ少しずつよる */
      if (!weak) {
        var zt = this.distForElev(e, c.hb) * Math.cos(az - c.yaw);
        c.z0t = U.lerp(c.z0t, zt, 0.04 * amt);
      }
    },

    /* 空いっぱいのとき：なぞった所が明るくなり、ピンクにそまり、ひだが走る */
    stirAt: function (X, Y, amt, start) {
      var p = this.skyPoint(X, Y), c = this.nearestCurtain(p.X, p.Y);
      if (!c) return;
      var s = c.sOfScreen(p.X, p.Y);
      c.poke(s, amt * 0.5, amt * 0.35);
      if (start || Math.random() < amt * 0.15) c.kink(s, U.rand(35, 70) * (c.z0 < 300 ? 0.6 : 1));
    },

    /* ---------- 入力 ---------- */
    ptrs: {},
    down: function (id, X, Y) {
      this.ptrs[id] = { x: X, y: Y, dist: 0 };
      this.touch(X, Y, 0, true);
    },
    move: function (id, X, Y) {
      var p = this.ptrs[id];
      if (!p) return;
      var d = Math.sqrt((X - p.x) * (X - p.x) + (Y - p.y) * (Y - p.y));
      if (d < 3) return;
      p.x = X; p.y = Y; p.dist += d;
      this.touch(X, Y, d, false);
    },
    up: function (id) { delete this.ptrs[id]; },
    touch: function (X, Y, d, start) {
      this.lastTouch = this.time; this.touched = true;
      var L = AR.land, inLake = L.inLake(X, Y);
      if (inLake && (start || Math.random() < d / 60)) { FX.addRipple(X, Y); if (start) snd('drop'); }
      var amt = start ? 0.35 : Math.min(1.2, d / 40);
      FX.addMotes(X, Y, start ? 5 : Math.min(3, 1 + (d / 25) | 0), this.phase !== 'dark' && this.phase !== 'arc');
      if (this.phase === 'dark' || this.phase === 'arc') {
        this.arcAt(X, Y, amt, false);
        this.energy += start ? 0.05 : d / (V.W * 3.4);
      } else {
        this.stirAt(X, Y, amt, start);
      }
      if (AR.audio) AR.audio.trace(start ? 0.5 : Math.min(1, d / 30));
    },

    /* ---------- 進行 ---------- */
    update: function (dt) {
      this.time += dt; this.phaseT += dt;
      var t = this.time, i, c;
      /* 合図：しばらくさわらないと、光の点が空をなぞってみせる（なぞった所に帯ができる） */
      if ((this.phase === 'dark' || this.phase === 'arc') && t > this.hintNext && t - this.lastTouch > 3.2 && !FX.hint) {
        var y0 = V.yOfElev(this.phase === 'dark' ? 13 : U.rand(11, 17)), W = V.W, pts = [];
        var ltr = Math.random() < 0.5;
        for (i = 0; i <= 16; i++) {
          var u = i / 16, xx = U.lerp(0.16, 0.84, ltr ? u : 1 - u) * W;
          pts.push([xx, y0 - Math.sin(Math.PI * u) * V.H * 0.05]);
        }
        FX.showHint(pts, 2.6);
        this.hintNext = t + 7.5;
      }
      if (FX.hint && (this.phase === 'dark' || this.phase === 'arc')) {
        var hp = FX.hintPos();
        if (hp) {
          this.arcAt(hp.x, hp.y, dt * 7, true);
          this.energy += dt * 0.03;
        }
      }
      if (this.phase === 'arc') {
        this.energy += dt / 45;
        for (i = 0; i < this.arcs.length; i++) {
          c = this.arcs[i];
          c.act = U.approach(c.act, 0.1 + 0.1 * Math.min(1, this.energy), 0.5, dt);
          c.wv = 22 + 22 * Math.min(1, this.energy);
          c.Hh = U.approach(c.Hh, 125 + 40 * Math.min(1, this.energy), 0.5, dt);
          c.It = Math.max(c.It, 0.12 + 0.1 * Math.min(1, this.energy));
          /* なぞった所から、帯が少しずつ空の端までつながる */
          c.fill = Math.min(1, c.fill + dt * (0.025 + 0.05 * Math.min(1, this.energy)));
        }
        var arcAge = this.phaseT;
        if ((this.energy >= 1 && arcAge >= 8) || t >= BREAK_MAX) this.startBreakup();
      } else if (this.phase === 'dark' && t >= BREAK_MAX) {
        this.arcAt(V.W * 0.5, V.yOfElev(14), 0.5, false);
        this.startBreakup();
      }
      if (this.phase === 'breakup') this.updBreakup(dt);
      else if (this.phase === 'storm') this.updStorm(dt);
      else if (this.phase === 'calm') this.updCalm(dt);

      for (i = 0; i < A.curtains.length; i++) A.curtains[i].update(dt);
      for (i = A.curtains.length - 1; i >= 0; i--) if (A.curtains[i].dead && A.curtains[i].I < 0.01) A.curtains.splice(i, 1);

      /* 流れ星 */
      if (t > this.meteorNext) {
        FX.spawnMeteor(Math.random() < 0.12);
        this.meteorNext = t + (this.phase === 'calm' ? U.rand(6, 15) : U.rand(14, 26));
      }
      FX.update(dt);
    },

    startBreakup: function () {
      this.setPhase('breakup');
      var m = this.main || this.arcs[0];
      if (!m) return;
      /* 一番明るいアーチが爆発の中心 */
      for (var i = 0; i < this.arcs.length; i++) if (this.arcs[i].It > m.It) m = this.arcs[i];
      this.main = m;
      m.It = 1.05; m.z0t = Math.max(240, m.z0 * 0.72);
      for (i = 0; i < this.arcs.length; i++) if (this.arcs[i] !== m) this.arcs[i].It = 0.6;
      this.spawned = 0;
      this.meteorNext = this.time + 24;
      snd('burst');
    },
    spawnPlan: [
      { at: 1.6, z0: 205, yaw: 0.14, Hh: 220, I: 0.9, m: 0.55 },
      { at: 3.2, z0: 132, yaw: -0.09, Hh: 240, I: 0.75, m: 0.45 },
      { at: 4.6, z0: 640, yaw: 0.06, Hh: 170, I: 0.65, m: 0.3 },
      { at: 6.0, z0: 360, yaw: -0.18, Hh: 190, I: 0.75, m: 0.6 }
    ],
    updBreakup: function (dt) {
      var T = this.phaseT, m = this.main, i, c;
      if (m) {
        m.act = U.approach(m.act, 0.95, 1.2, dt);
        m.Hh = U.approach(m.Hh, 210, 0.8, dt);
        m.m = U.approach(m.m, 0.55, 0.35, dt);
        m.mWave = U.approach(m.mWave, 0.35, 0.4, dt);
      }
      for (i = 0; i < this.arcs.length; i++) { c = this.arcs[i]; c.act = U.approach(c.act, 0.8, 0.8, dt); c.fill = Math.min(1, c.fill + dt * 0.6); c.wv = 0; }
      while (this.spawned < this.spawnPlan.length && T >= this.spawnPlan[this.spawned].at) {
        var sp = this.spawnPlan[this.spawned++];
        if (A.curtains.length >= 5) continue;
        var nc = this.newCurtain({ z0: m ? m.z0 : sp.z0, yaw: sp.yaw, hb: 102, Hh: sp.Hh, I: sp.I, act: 0.85, seed: 100 + this.spawned * 31 });
        nc.z0t = sp.z0; nc.m = sp.m * 0.5; nc.mT = sp.m; nc.mWave = 0.3;
      }
      for (i = 0; i < A.curtains.length; i++) {
        c = A.curtains[i];
        if (c.mT !== undefined) c.m = U.approach(c.m, c.mT, 0.5, dt);
        if (c.act < 0.8) c.act = U.approach(c.act, 0.85, 1, dt);
      }
      if (T > 12) { this.setPhase('storm'); this.meteorNext = this.time + U.rand(10, 18); }
    },
    updStorm: function (dt) {
      var t = this.time, T = this.phaseT, cs = A.curtains;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i], ph = i * 1.7 + c.seed;
        /* 色が緑 ↔ 紫・ピンクに波のように変わる */
        c.m = U.approach(c.m, U.clamp(0.4 + 0.28 * Math.sin(t * 0.21 + ph) + 0.1 * Math.sin(t * 0.53 + ph * 2), 0, 1), 0.6, dt);
        c.mWave = 0.3 + 0.12 * Math.sin(t * 0.17 + ph);
        c.act = U.approach(c.act, 0.75 + 0.25 * Math.sin(t * 0.3 + ph), 0.6, dt);
        c.It = U.approach(c.It, (c === this.main ? 1.0 : 0.78) * (0.85 + 0.15 * Math.sin(t * 0.4 + ph)), 0.5, dt);
        if (Math.random() < dt * 0.08) c.z0t = c.z0t * U.rand(0.88, 1.12);
      }
      if (T > STORM_LEN) {
        this.setPhase('calm');
        this.surgeNext = this.time + U.rand(30, 45);
        this.meteorNext = this.time + U.rand(2, 5);
        /* 一番近い（頭上の）カーテンは静かに消えていく */
        var near = null;
        for (i = 0; i < cs.length; i++) if (!near || cs[i].z0 < near.z0) near = cs[i];
        if (near && cs.length > 3) { near.It = 0; near.dead = true; }
      }
    },
    updCalm: function (dt) {
      var t = this.time, cs = A.curtains, sg = 0;
      if (t > this.surgeNext) { this.surge = 1; this.surgeNext = t + U.rand(40, 65); snd('swell', 0.6); }
      this.surge = Math.max(0, this.surge - dt / 14);
      sg = Math.sin(Math.PI * Math.min(1, (1 - this.surge))) * (this.surge > 0 ? 1 : 0);
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i], ph = i * 2.1 + c.seed;
        if (c.dead) continue;
        c.act = U.approach(c.act, 0.32 + 0.1 * Math.sin(t * 0.13 + ph) + 0.45 * sg, 0.25, dt);
        c.m = U.approach(c.m, U.clamp(0.1 + 0.14 * Math.sin(t * 0.09 + ph) + 0.45 * sg, 0, 1), 0.3, dt);
        c.mWave = 0.2 + 0.1 * sg;
        c.It = U.approach(c.It, (c === this.main ? 0.75 : 0.55) * (0.85 + 0.15 * Math.sin(t * 0.21 + ph)) + 0.3 * sg, 0.3, dt);
        c.speed = U.approach(c.speed, 0.75, 0.2, dt);
        if (Math.random() < dt * 0.03) c.z0t = U.clamp(c.z0t * U.rand(0.9, 1.1), 150, 800);
      }
      /* 長くさわらないと、たまに合図 */
      if (t - this.lastTouch > 35 && t > this.hintNext && !FX.hint) {
        var y0 = V.yOfElev(18), pts = [];
        for (var k = 0; k <= 16; k++) { var u = k / 16; pts.push([U.lerp(0.2, 0.8, u) * V.W, y0 - Math.sin(Math.PI * u) * V.H * 0.06]); }
        FX.showHint(pts, 3);
        this.hintNext = t + 40;
      }
      if (FX.hint) { var hp = FX.hintPos(); if (hp) this.stirAt(hp.x, hp.y, 0.15, false); }
    }
  };
})(window);
