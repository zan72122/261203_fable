/* 渦潮 — 進行
   build（潮が速くなる）→ play（なぞると小さな渦）→ grow（渦が集まって育つ）→ climax（大きな渦潮）
   → ebb（潮が変わって渦が小さくなる）→ slack（静かな海・泡の跡）→ 向きを変えて build へ
   入力がなくても、はじめから 38 秒で育ちはじめ、50 秒までに大きな渦潮になる */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, cam = UZ.cam, V = UZ.view, F = UZ.flow, Wt = UZ.water;

  var G = UZ.game = {
    time: 0, tc: 0, phase: 'build', energy: 0, idle: 0, cycle: 0,
    rings: [], strokes: {}, ghost: null, ghostT: 0, hintCount: 0,
    bigAt: -1, climaxAt: -1, events: []
  };
  var T_BUILD = 10, GROW_FORCE = 38, GROW_LEN = 9, CLIMAX_LEN = 34, EBB_LEN = 16, SLACK_LEN = 14;

  function log(e) { G.events.push({ t: +G.time.toFixed(2), e: e }); if (G.events.length > 80) G.events.shift(); }

  G.init = function () {
    G.time = 0; G.tc = 0; G.phase = 'build'; F.S = 0.22; F.dir = 1; G.energy = 0; G.idle = 0; G.cycleStart = 0;
    G.natT = 3; Wt.foamTau = 8; Wt.chop = 0.7; Wt.calm = 0;
    log('start');
  };

  function setPhase(p) { G.phase = p; G.tc = 0; log(p); if (G.onPhase) G.onPhase(p); }

  /* 本流と岸側のずれの帯の上の点 */
  function shearPoint(x, jitter) {
    var n = F.shearN + (jitter || 0);
    /* n = x sinφ + z cosφ → z */
    return { x: x, z: (n - x * Math.sin(F.phi)) / Math.cos(F.phi) };
  }

  function startGrow() {
    var sp = F.spin(), anc = shearPoint(-5 * F.dir, -1);
    /* 近くのいちばん強い渦を種にする（なければ新しく） */
    var best = null, bd = 1e9;
    for (var i = 0; i < F.vort.length; i++) {
      var o = F.vort[i]; if (o.G * sp <= 0) continue;
      var d = U.dist(o.x, o.z, anc.x, anc.z) - Math.abs(o.G) * 0.5;
      if (d < bd && U.dist(o.x, o.z, anc.x, anc.z) < 26) { bd = d; best = o; }
    }
    if (!best) best = F.spawn(anc.x - 4 * F.dir, anc.z, sp * 12, 1.6);
    best.big = true; best.ax = anc.x; best.az = anc.z; best.vx = 0; best.vz = 0; best.life = 999;
    F.big = best; F.bigGrow = 0;
    G.bigTarget = 225; G.bigRc = 5.2;
    G.bigAt = G.time;
    setPhase('grow');
    if (UZ.floaters) UZ.floaters.feed(best);
    if (UZ.audio) UZ.audio.play('swell');
  }

  G.update = function (dt) {
    G.time += dt; G.tc += dt; G.idle += dt;
    var tc = G.tc, b = F.big, sp = F.spin();
    switch (G.phase) {
      case 'build':
        F.S = U.lerp(0.22, 0.86, U.easeInOut(tc / T_BUILD));
        Wt.chop = U.lerp(0.55, 1, U.sat(tc / T_BUILD)); Wt.foamTau = U.approach(Wt.foamTau, 8, 0.3, dt); Wt.calm = U.approach(Wt.calm, 0, 0.35, dt);
        if (tc >= T_BUILD) setPhase('play');
        break;
      case 'play':
        F.S = U.approach(F.S, 1, 0.15, dt);
        var since = G.time - (G.cycleStart || 0);
        if ((G.energy >= 26 && since > 22) || since >= GROW_FORCE) startGrow();
        break;
      case 'grow':
        F.S = U.approach(F.S, 1, 0.3, dt);
        F.bigGrow = U.sat(tc / 3);
        if (b) {
          var targ = G.bigTarget * sp;
          b.G = U.approach(b.G, targ, 0.32, dt);
          if (Math.abs(b.G) > G.bigTarget * 1.25) b.G = G.bigTarget * 1.25 * sp;
          b.rc = U.approach(b.rc, G.bigRc, 0.3, dt);
        }
        if (tc >= GROW_LEN) { setPhase('climax'); G.climaxAt = G.time; }
        break;
      case 'climax':
        F.S = U.approach(F.S, 1, 0.3, dt);
        if (b) {
          /* 合体で強くなりすぎたら少しずつもどる */
          var lim = G.bigTarget * (G.boost || 1);
          b.G = U.approach(b.G, lim * sp, 0.18, dt);
          if (Math.abs(b.G) > G.bigTarget * 1.3) b.G = G.bigTarget * 1.3 * sp;
          G.boost = U.approach(G.boost || 1, 1, 0.1, dt);
          b.rc = U.approach(b.rc, G.bigRc, 0.3, dt);
          b.ax += F.dir * 0.12 * dt;
        }
        if (tc >= CLIMAX_LEN) {
          setPhase('ebb'); if (UZ.audio) UZ.audio.play('turn');
          if (b && UZ.tracers) UZ.tracers.scar(b.x, b.z, b.rc, b.G > 0 ? 1 : -1);
        }
        break;
      case 'ebb':
        /* 潮が変わる：流れが弱まり、渦が小さくなる。泡は長く残る */
        F.S = U.approach(F.S, 0.04, 0.22, dt);
        Wt.foamTau = U.lerp(8, 34, U.sat(tc / 6));
        Wt.chop = U.approach(Wt.chop, 0.25, 0.25, dt);
        Wt.calm = U.sat(tc / EBB_LEN);
        F.bigGrow = U.approach(F.bigGrow || 0, 0, 0.6, dt);
        if (b) {
          b.G *= Math.exp(-dt * 0.17);
          b.rc = U.approach(b.rc, 6.5, 0.15, dt);
          if (!G.scar2 && tc > 7 && UZ.tracers) { G.scar2 = true; UZ.tracers.scar(b.x, b.z, b.rc * 0.8, b.G > 0 ? 1 : -1); }
          if (Math.abs(b.G) < 14) { b.big = false; b.life = 0; F.big = null; log('bigGone'); }
        }
        if (tc >= EBB_LEN) {
          if (F.big) { F.big.big = false; F.big.life = 0; F.big = null; }
          setPhase('slack');
        }
        break;
      case 'slack':
        F.S = U.approach(F.S, 0.02, 0.5, dt);
        Wt.chop = U.approach(Wt.chop, 0.18, 0.3, dt);
        Wt.foamTau = 40;
        if (tc >= SLACK_LEN) {
          /* 潮の向きが変わって、また流れはじめる */
          F.dir = -F.dir; G.cycle++; G.energy = 0; G.cycleStart = G.time; G.boost = 1; G.scar2 = false;
          setPhase('build');
        }
        break;
    }

    /* 自然にできる小さな渦（ずれの帯で） */
    if (G.phase === 'play' || G.phase === 'build' || G.phase === 'climax') {
      G.natT -= dt * (0.4 + F.S);
      if (G.natT <= 0) {
        G.natT = U.rand(3.5, 6);
        var p = shearPoint(U.rand(-30, 18) * F.dir, U.rand(-5, 5));
        F.spawn(p.x, p.z, sp * U.rand(7, 12) * F.S, U.rand(1.1, 1.7));
      }
    }
    /* ずれの帯で泡がわく（流れに運ばれて、すじになる） */
    G.foamT = (G.foamT || 0) - dt * F.S * F.S;
    while (G.foamT <= 0) {
      G.foamT += U.rand(0.05, 0.12);
      var fp = shearPoint(U.rand(-45, 30) * F.dir, U.rand(-9, 7));
      Wt.addFoam(fp.x, fp.z, U.rand(1.0, 2.6), U.rand(0.3, 0.6));
    }
    /* 波紋 */
    for (var i = G.rings.length - 1; i >= 0; i--) { var r = G.rings[i]; r.t += dt; F.base(r.x, r.z, tv); r.x += tv.x * dt; r.z += tv.z * dt; if (r.t > r.L) G.rings.splice(i, 1); }
    /* 合図（しばらくさわらないと、ゆびの光がなぞってみせる） */
    updateGhost(dt);
  };
  var tv = {};

  F.onMerge = function (keep, gone) {
    if (keep.big && G.phase === 'climax') G.boost = Math.min(1.3, (G.boost || 1) + 0.04);
    if (gone.user) G.energy += 0.5;
  };

  /* ---------- 入力 ---------- */
  var wp = {};
  function toWater(sx, sy) {
    var y = Math.max(sy, cam.hy + 18);
    return cam.toWater(sx, y, {});
  }
  G.down = function (id, sx, sy) {
    G.idle = 0; G.ghost = null;
    var w = toWater(sx, sy);
    if (!w) return;
    G.strokes[id] = { sx: sx, sy: sy, lx: w.x, lz: w.z, acc: 0, t: 0, moved: 0, last: G.time };
    if (UZ.floaters && UZ.floaters.poke(sx, sy)) return;
    ripple(w.x, w.z, 0.9);
    Wt.addFoam(w.x, w.z, 0.9, 0.35);
    if (UZ.audio) UZ.audio.play('tap', { x: sx / V.W * 2 - 1 });
  };
  G.move = function (id, sx, sy) {
    var st = G.strokes[id]; if (!st) return;
    G.idle = 0;
    var w = toWater(sx, sy); if (!w) return;
    var dx = w.x - st.lx, dz = w.z - st.lz, d = Math.sqrt(dx * dx + dz * dz);
    var dt = Math.max(0.008, G.time - st.last);
    st.last = G.time;
    st.acc += d; st.moved += d;
    /* なぞった跡に白い泡 */
    var nSeg = Math.ceil(d / 0.8);
    for (var i = 1; i <= nSeg; i++) {
      var u = i / nSeg;
      Wt.addFoam(st.lx + dx * u, st.lz + dz * u, 0.7 + 0.2 * Math.random(), 0.16);
    }
    var spd = U.sat((d / dt) / 18);
    var gap = 2.4 + 0.02 * w.z;
    if (st.acc >= gap) {
      st.acc = 0;
      makeEddy(w.x, w.z, spd);
    }
    st.lx = w.x; st.lz = w.z; st.sx = sx; st.sy = sy;
    if (UZ.audio) UZ.audio.stroke(spd);
  };
  G.up = function (id) {
    var st = G.strokes[id]; if (!st) return;
    /* ほとんど動かさなかった（タップ）なら、その場に渦を一つ */
    if (st.moved < 1.2) makeEddy(st.lx, st.lz, 0.5);
    delete G.strokes[id];
  };

  function makeEddy(x, z, spd) {
    var sp = F.spin(), k = 0.6 + 0.4 * F.S;
    var o = F.spawn(x, z, sp * (8 + 8 * spd) * (G.phase === 'slack' || G.phase === 'ebb' ? 0.7 : 1) * Math.max(0.65, k), 1.25 + 0.5 * spd, { user: true });
    G.energy += 1;
    if (Math.random() < 0.5) ripple(x, z, 1.1);
    if (UZ.tracers) UZ.tracers.burst(x, z, 1.5 + spd);
    if (UZ.audio) UZ.audio.play('eddy', { x: cam.sx(x, 0, z) / V.W * 2 - 1, s: spd });
    log('eddy');
    return o;
  }
  G.makeEddy = makeEddy;

  G.splash = function (x, z) { ripple(x, z, 0.8); Wt.addFoam(x, z, 0.8, 0.4); if (UZ.audio) UZ.audio.play('plop', { x: cam.sx(x, 0, z) / V.W * 2 - 1 }); };
  function ripple(x, z, size) { G.rings.push({ x: x, z: z, t: 0, L: 1.6 + size * 0.4, s: size }); if (G.rings.length > 30) G.rings.shift(); }

  /* ---------- ゆびの光の合図 ---------- */
  function updateGhost(dt) {
    var can = (G.phase === 'build' || G.phase === 'play' || G.phase === 'slack') && Object.keys(G.strokes).length === 0;
    var wait = G.hintCount === 0 ? 4 : 9;
    if (!G.ghost && can && G.idle > wait) {
      /* 手前の海を左から右へ、ゆるい S 字になぞる */
      var y = cam.hy + (V.H - cam.hy) * U.rand(0.55, 0.68), x0 = V.W * U.rand(0.22, 0.3);
      G.ghost = { t: 0, L: 2.6, x0: x0, x1: V.W * U.rand(0.6, 0.72), y: y, amp: (V.H - cam.hy) * 0.06, acc: 0, last: null };
      G.hintCount++; G.idle = 0;
      log('ghost');
    }
    var gh = G.ghost;
    if (!gh) return;
    gh.t += dt;
    var u = gh.t / gh.L;
    if (u >= 1.25 || !can) { G.ghost = null; return; }
    if (u <= 1) {
      var p = G.ghostPos(u), w = toWater(p.x, p.y);
      if (w) {
        if (gh.last) {
          var d = U.dist(w.x, w.z, gh.last.x, gh.last.z); gh.acc += d;
          Wt.addFoam(w.x, w.z, 0.6, 0.08);
          if (gh.acc > 4.5) { gh.acc = 0; var o = makeEddy(w.x, w.z, 0.5); if (o) o.user = false; G.energy -= 1; }
        }
        gh.last = w;
      }
    }
  }
  G.ghostPos = function (u) {
    var gh = G.ghost, e = U.easeInOut(u);
    return { x: U.lerp(gh.x0, gh.x1, e), y: gh.y + Math.sin(e * Math.PI * 2) * gh.amp };
  };
})(window);
