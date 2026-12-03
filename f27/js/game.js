/* 雪見温泉 — 進み方（静かな雪 → なぞると波紋と湯けむり → 転機：湯けむりが育ち風で流れ、湯の花がひろがる → 余韻）と、さわったときの反応 */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view, S = YK.scene;
  var G = YK.game = {
    T: 0, energy: 0, phase: 'calm', turnAt: -1, idle: 0,
    lampK: 1, lampPulse: 0, branchSway: 0, branchVel: 0, branchDrop: 0,
    touches: [], airTouches: [], hint: null, fade: 1, nextColumn: 0, nextGust: 0, columns: 0
  };
  var W, St, Sn, Yn, Sp, A;
  var TURN_MAX = 40, TURN_MIN = 15, TURN_ENERGY = 9;

  G.init = function () {
    W = YK.water; St = YK.steam; Sn = YK.snow; Yn = YK.yuno; Sp = YK.spout; A = YK.audio;
    Sn.onClump = function () { A.play('plop'); };
    /* はじめから少し湯けむりがある状態にしておく */
    for (var i = 0; i < 60; i++) {
      var p = G.randomSurface();
      var q = St.emit(p.x, p.z, {});
      if (q) { q.age = Math.random() * q.life * 0.8; q.y = q.age * 0.18; }
    }
  };

  G.randomSurface = function (zmin) {
    for (var k = 0; k < 20; k++) {
      var z = U.rand(zmin || 1.7, 5.0), hw = Math.min(S.side, V.halfW(z) + 0.4), x = U.rand(-hw, hw);
      if (W.inPool(x, z)) return { x: x, z: z };
    }
    return { x: 0, z: 3 };
  };

  /* ---------- 進行 ---------- */
  var emitAcc = 0, hazeAcc = 0, yunoAcc = 0, vents = null;
  function turnStage(dt) {
    var tau = G.T - G.turnAt;
    /* 湯がどっと湧く */
    W.surge = U.approach(W.surge, tau < 22 ? 2.6 : 1.5, tau < 22 ? 0.8 : 0.15, dt);
    /* 湯けむりが育つ */
    St.grow = U.approach(St.grow, tau < 30 ? 1 : 0.75, tau < 30 ? 0.35 : 0.08, dt);
    if (tau < 4) emitAcc += dt * 10;
    /* 風が来て、湯けむりを流し形を変える */
    var gustT = tau < 5 ? 0 : tau < 28 ? 1 : 0.3;
    St.gust = U.approach(St.gust, gustT, tau < 28 ? 0.45 : 0.12, dt);
    St.windBase = U.approach(St.windBase, tau < 5 ? 0.05 : tau < 28 ? 0.3 : 0.1, 0.3, dt);
    if (tau > 5 && !G._gustSnd) { G._gustSnd = true; A.play('gust'); }
    if (tau > 7 && !G._dropped) { G._dropped = true; G.shakeBranch(1.0); }
    if (tau > 13 && !G._dropped2) { G._dropped2 = true; G.treeDrop(); }
    /* 湯の花：湯口と底の湧き口からひろがる */
    if (tau > 1.5 && tau < 40) {
      yunoAcc += dt * (tau < 20 ? 2.2 : 0.8);
      while (yunoAcc > 1) {
        yunoAcc -= 1;
        var v = vents[(Math.random() * vents.length) | 0];
        Yn.patch(v.x + U.rand(-v.r, v.r), v.z + U.rand(-v.r, v.r) * 0.6);
      }
      for (var i = 0; i < vents.length; i++) W.turbAdd(vents[i].x + U.rand(-0.1, 0.1), vents[i].z + U.rand(-0.1, 0.1), dt * (tau < 20 ? 0.25 : 0.08), 0.35);
    }
    /* 湯けむりの柱がつぎつぎに立ちのぼる（このあと風で流されて形を変える） */
    if (tau > 2 && !G._col1) { G._col1 = true; var h = Sp.hit(); St.column(h.x + 0.1, h.z - 0.1, 1.2); A.play('column'); }
    if (tau > 4.5 && !G._col2) { G._col2 = true; St.column(0.2, 3.3, 1.2); }
    if (tau > 7 && !G._col3) { G._col3 = true; var pr = G.randomSurface(2.6); St.column(pr.x, pr.z, 1.1); A.play('column'); }
    if (tau > 35) { G.phase = 'after'; G.nextColumn = G.T + U.rand(6, 10); G.nextGust = G.T + U.rand(25, 40); }
  }
  function afterStage(dt) {
    W.surge = U.approach(W.surge, 1.5, 0.1, dt);
    St.grow = U.approach(St.grow, 0.75, 0.1, dt);
    /* ときどき吹く風 */
    if (G.T > G.nextGust) { G.gustUntil = G.T + U.rand(6, 10); G.nextGust = G.T + U.rand(30, 50); A.play('gust'); if (Math.random() < 0.6) G.shakeBranch(0.6); }
    var gusting = G.T < (G.gustUntil || 0);
    St.gust = U.approach(St.gust, gusting ? 0.8 : 0.25, 0.25, dt);
    St.windBase = U.approach(St.windBase, gusting ? 0.25 : 0.1, 0.25, dt);
    /* ときどき大きな湯けむりの柱 */
    if (G.T > G.nextColumn) {
      var p = Math.random() < 0.35 ? Sp.hit() : G.randomSurface(2.4);
      St.column(p.x, p.z, U.rand(0.8, 1.2)); A.play('column');
      G.nextColumn = G.T + U.rand(12, 22); G.columns++;
    }
    /* 湯の花は少しずつ入れかわる */
    if (Yn.list.length < Yn.max * 0.75) { yunoAcc += dt * 0.4; while (yunoAcc > 1) { yunoAcc -= 1; var v = vents[(Math.random() * vents.length) | 0]; Yn.patch(v.x, v.z); } }
    for (var i = 0; i < vents.length; i++) W.turbAdd(vents[i].x, vents[i].z, dt * 0.03, 0.3);
    /* 雪の降り方がゆっくり変わる */
    Sn.rate = 0.85 + 0.35 * Math.sin(G.T * 0.03);
  }

  G.update = function (dt) {
    G.T += dt; G.idle += dt;
    G.fade = Math.max(0, G.fade - dt / 2.5);
    if (!vents) {
      var h = Sp.hit();
      vents = [{ x: h.x + 0.15, z: h.z - 0.05, r: 0.2 }, { x: 0.3, z: 3.6, r: 0.3 }, { x: -0.6, z: 2.6, r: 0.25 }, { x: 1.3, z: 4.3, r: 0.3 }];
    }
    /* 転機：40秒で必ず。たくさんなぞれば早く（15秒〜） */
    if (G.phase === 'calm') {
      if (G.T >= TURN_MAX || (G.T >= TURN_MIN && G.energy >= TURN_ENERGY)) {
        G.phase = 'turn'; G.turnAt = G.T; A.play('surge');
      }
    } else if (G.phase === 'turn') turnStage(dt);
    else afterStage(dt);

    /* ふだんの湯けむり（場所によってむらがある） */
    emitAcc += dt * St.density * (6.5 + St.grow * 9 + St.gust * 4);
    while (emitAcc > 1) {
      emitAcc -= 1;
      var p = G.randomSurface();
      var hot = U.noise2(p.x * 0.8 + G.T * 0.05, p.z * 0.8, 3);
      if (hot < 0.35 && Math.random() < 0.6) continue;
      St.emit(p.x, p.z, { a: U.rand(0.24, 0.4) * (0.75 + hot * 0.6) });
    }
    /* 湯面をはう、うすい霧 */
    hazeAcc += dt * (1.6 + St.grow * 2);
    while (hazeAcc > 1) { hazeAcc -= 1; var hp = G.randomSurface(2.2); St.emit(hp.x, hp.z, { flat: 1, vy: 0.04, lift: 0.03, life: U.rand(6, 9), s0: 0.5, s1: 1.6, a: 0.16, tex: (Math.random() * 6) | 0 }); }

    /* 湯口の音・風の音 */
    A.setEnv(W.surge, St.gust + St.windBase);
    W.windX = St.windBase + St.gust * 0.3;

    /* 枝のゆれ（風・さわったとき） */
    var wf = (St.windBase + St.gust * 0.6) * (0.6 + 0.4 * Math.sin(G.T * 1.7) * Math.sin(G.T * 0.6));
    G.branchVel += (-G.branchSway * 18 + wf * 6 - G.branchVel * 2.2) * dt;
    G.branchSway += G.branchVel * dt;
    G.branchDrop = Math.max(0, G.branchDrop - dt * 2);
    G.lampPulse = Math.max(0, G.lampPulse - dt * 0.6);
    G.lampK = 1 + 0.03 * Math.sin(G.T * 7.3) * Math.sin(G.T * 3.1) + G.lampPulse * 0.5;

    /* 指を置いたまま → 湯けむりの柱 */
    for (var i = 0; i < G.touches.length; i++) {
      var tc = G.touches[i];
      if (tc.water && tc.still > 1.1 && !tc.colDone) { tc.colDone = true; St.column(tc.x, tc.z, 1); A.play('column'); }
      tc.k = U.approach(tc.k, 0, 3, dt);
    }
    /* ひまなら：うっすら光る指先が湯をなぞってみせる */
    if (G.idle > 7 && !G.hint) G.hint = { t: 0, x0: U.rand(-0.5, 0.2), z: U.rand(2.0, 2.6) };
    if (G.hint) {
      var hn = G.hint; hn.t += dt;
      var u = hn.t / 2.6;
      if (u >= 1 || G.touches.length) { G.hint = null; if (G.idle > 7) G.idle = 2; }
      else {
        var hx = hn.x0 + u * 0.9, hz = hn.z + Math.sin(u * Math.PI * 1.5) * 0.25;
        if (W.inPool(hx, hz)) { W.poke(hx, hz, -0.011, 0.04); if (Math.random() < dt * 8) St.emit(hx, hz, { a: 0.32, vy: 0.25 }); }
        hn.x = hx; hn.z2 = hz;
      }
    }
    G.airTouches = G.airTouches.filter(function (a) { a.t -= dt; return a.t > 0; });
  };

  /* ---------- さわる ---------- */
  function waterPoint(sx, sy) {
    var z = V.zAt(sy);
    if (z > 5.6 || z < 0.6) return null;
    var x = V.xAt(sx, z);
    return { x: x, z: z };
  }
  function clampPool(p) {
    for (var k = 0; k < 12 && !W.inPool(p.x, p.z); k++) { p.x *= 0.92; p.z = U.lerp(p.z, 3, 0.15); }
    return p;
  }
  G.down = function (id, sx, sy) {
    G.idle = 0; G.hint = null;
    var tc = { id: id, sx: sx, sy: sy, still: 0, k: 1, water: false, x: 0, z: 0, colDone: false };
    G.touches.push(tc);
    /* 灯籠 */
    var L = S.lamp, lx = V.px(L.x, L.z), ly = V.py(L.y, L.z), ls = V.sc(L.z);
    if (Math.abs(sx - lx) < 0.6 * ls && Math.abs(sy - ly) < 0.7 * ls) { tc.lamp = true; G.lampPulse = 1; A.play('chime'); G.airTouch(sx, sy); return; }
    var wy = V.py(0, S.farEdge(V.xAt(sx, 5)));
    if (sy >= wy - 2) {
      var p = waterPoint(sx, sy);
      if (p) {
        clampPool(p); tc.water = true; tc.x = p.x; tc.z = p.z;
        W.poke(p.x, p.z, -0.02, 0.05);
        St.emit(p.x, p.z, { a: 0.4, vy: 0.25 });
        A.play('tap'); G.energy += 0.4;
        return;
      }
    }
    /* ふちの岩：岩の上の雪がすべって湯に落ちる */
    if (sy > S.rimTop && sy < wy) {
      var z = S.farEdge(V.xAt(sx, 5));
      var x = V.xAt(sx, z);
      Sn.drop(x, 0.35, z - 0.12, U.rand(0.06, 0.1));
      Sn.clumps[Sn.clumps.length - 1].vx = 0; Sn.clumps[Sn.clumps.length - 1].vy = -0.2;
      A.play('thud');
      return;
    }
    /* 空・木：雪がうずをまく。右上の枝なら雪が落ちる */
    G.airTouch(sx, sy);
    var b = S.branch;
    if (b && sx > V.W - b.w * 0.95 && sy < b.h * 0.8) G.shakeBranch(0.7);
    else if (sy < V.hz + 40) { if (Math.random() < 0.5) G.treeDrop(sx); }
  };
  G.move = function (id, sx, sy) {
    var tc = null;
    for (var i = 0; i < G.touches.length; i++) if (G.touches[i].id === id) tc = G.touches[i];
    if (!tc) return;
    G.idle = 0;
    var dxs = sx - tc.sx, dys = sy - tc.sy, dpx = Math.sqrt(dxs * dxs + dys * dys);
    if (dpx < 1) return;
    if (dpx > 3) tc.still = 0;
    var p = waterPoint(sx, sy);
    if (p && !tc.lamp) {
      clampPool(p);
      if (!tc.water) { tc.water = true; tc.x = p.x; tc.z = p.z; }
      var dx = p.x - tc.x, dz = p.z - tc.z, d = Math.sqrt(dx * dx + dz * dz);
      var n = Math.min(12, Math.ceil(d / 0.02));
      var amp = -0.006 - Math.min(0.012, d * 0.15);
      for (var k = 1; k <= n; k++) W.poke(tc.x + dx * k / n, tc.z + dz * k / n, amp / Math.sqrt(n), 0.04);
      tc.acc = (tc.acc || 0) + d;
      while (tc.acc > 0.07) { tc.acc -= 0.07; St.emit(p.x + U.rand(-0.04, 0.04), p.z, { a: U.rand(0.3, 0.45), vy: 0.22 + Math.min(0.3, d * 3) }); }
      G.energy += d;
      tc.k = Math.min(1.5, tc.k + d * 6);
      if (d > 0.01) A.play('stroke', Math.min(1, 0.4 + d * 8));
      tc.x = p.x; tc.z = p.z;
    } else {
      G.airTouch(sx, sy);
    }
    tc.sx = sx; tc.sy = sy;
  };
  G.up = function (id) {
    G.touches = G.touches.filter(function (t) { return t.id !== id; });
  };
  G.tick = function (dt) { for (var i = 0; i < G.touches.length; i++) G.touches[i].still += dt; };

  G.airTouch = function (sx, sy) { G.airTouches.push({ sx: sx, sy: sy, t: 0.6 }); };
  /* 空にさわった所の近くの雪がうずをまく */
  G.swirl = function (p, dt) {
    var at = G.airTouches; if (!at.length) return;
    var sx = V.px(p.x, p.z), sy = V.py(p.y, p.z);
    for (var i = 0; i < at.length; i++) {
      var a = at[i], dx = sx - a.sx, dy = sy - a.sy, d2 = dx * dx + dy * dy, R = 140;
      if (d2 < R * R) {
        var d = Math.sqrt(d2) + 1, k = (1 - d / R) * a.t * 3.2, m = p.z / V.f;
        p.x += (-dy / d * 160 + dx / d * 60) * k * m * dt;
        p.y += (-dx / d * 160 - dy / d * 60) * k * m * dt * -1;
      }
    }
  };
  G.shakeBranch = function (k) {
    G.branchVel -= 1.4 * k; G.branchDrop = 1;
    var b = S.branch; if (!b) return;
    A.play('thud');
    /* 枝の雪が湯に落ちる（手前の湯の上あたり） */
    var n = k > 0.8 ? 3 : 2;
    for (var i = 0; i < n; i++) {
      var z = U.rand(1.9, 2.6), x = V.xAt(V.W - b.w * U.rand(0.35, 0.75), z);
      Sn.drop(x, V.eyeH + V.hz * z / V.f - 0.1 - i * 0.15, z, U.rand(0.06, 0.11));
    }
  };
  G.treeDrop = function (sx) {
    /* 奥の木から雪がこぼれる（湯まではとどかない：粉雪が舞う） */
    var z = U.rand(9, 14), x = sx !== undefined ? V.xAt(sx, z) : U.rand(-V.halfW(z) * 0.8, 0);
    for (var i = 0; i < 40; i++) Sn.dust.push({ x: x + U.rand(-0.6, 0.6), y: U.rand(3, 7), z: z, vx: U.rand(-0.2, 0.3), vy: U.rand(-0.6, -0.1), t: 0, L: U.rand(1.5, 3), r: U.rand(0.02, 0.05) });
    A.play('thud');
  };
})(window);
