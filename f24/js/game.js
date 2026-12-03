/* 流星群 — 進行
   しずかな夜空 → さわると流れ星が 1 つ → （60 秒以内に）流星群：次々に流れ、ときどき火球 → しずかになって記録が残る */
(function (g) {
  'use strict';
  var RS = g.RS, U = RS.U, V = RS.view, M = RS.meteors, TL = RS.tally;

  var G = RS.game = {
    T: 0, phase: 'calm', showerT: 0, afterT: 0,
    tapMeteors: 0, lastSpawn: -99, lastTap: -99, lastFb: -99, acc: 0,
    fbPlan: [], autoPlan: [], sat: null, r: null, counted: false
  };
  /* 流星群が自動ではじまる時刻（さわらなくても 60 秒以内に必ず） */
  G.SHOWER_AT = 38;
  G.SHOWER_EARLY = 14;   /* 流れ星を 5 つ流したら、この時刻からはじまる */
  G.SHOWER_LEN = 68;
  G.BUDGET = 46;         /* 流星群のあいだに流れる数（自動＋タップ）。連打で使いきると早めに静かになる */

  G.init = function (seed) {
    G.r = U.rng(seed || ((Date.now() & 0xffff) + 7));
    G.T = 0; G.phase = 'calm'; G.showerT = 0; G.afterT = 0;
    G.tapMeteors = 0; G.lastSpawn = -99; G.lastTap = -99; G.lastFb = -99; G.acc = 0;
    /* さわらない子にも「空で何かが起きる」と気づけるように、ときどき 1 つ流れる */
    G.autoPlan = [6.5, 15, 24, 31];
    G.fbPlan = [];
    var t = 6 + G.r() * 2;
    while (t < G.SHOWER_LEN - 10) { G.fbPlan.push(t); t += 13 + G.r() * 5; }
    G.sat = null;
    M.onEnd = function (m, ex, ey) { TL.add(m.kind, ex, ey); };
  };

  /* 空のどこか（よく見えるあたり）に流れ星を出す */
  function randomSpot(r, fb) {
    var W = V.W, hy = V.hy;
    if (fb) {
      /* 火球は長く流れるので、画面の中で流れきれる場所をえらぶ */
      var best = null, bl = -1;
      for (var i = 0; i < 14; i++) {
        var c = { x: W * (0.45 + 0.5 * r()), y: hy * (0.04 + 0.3 * r()) }, l = M.room(c.x, c.y);
        if (l > bl) { bl = l; best = c; }
        if (l > V.S * 0.5) break;
      }
      return best;
    }
    return { x: W * (0.03 + 0.94 * r()), y: hy * (0.03 + 0.72 * r()) };
  }
  function spawnAuto(kind, opts) {
    var p = randomSpot(G.r, kind === 'fb');
    var o = { x: p.x, y: p.y, kind: kind, r: G.r };
    if (opts) for (var k in opts) o[k] = opts[k];
    M.spawn(o);
    G.lastSpawn = G.T;
    if (kind === 'fb') G.lastFb = G.T;
  }
  function aliveSmall() { var n = 0; for (var i = 0; i < M.list.length; i++) if (M.list[i].kind !== 'fb') n++; return n; }
  function aliveFb() { for (var i = 0; i < M.list.length; i++) if (M.list[i].kind === 'fb') return true; return false; }

  /* 流星群の強さ（1 秒あたりの数）：ふえて、ピークは群れで来て、しずかになる */
  function rate(st) {
    if (st < 3) return 0.45;
    if (st < 10) return U.lerp(0.5, 0.85, (st - 3) / 7);
    if (st < 40) return 0.85 + 0.6 * Math.pow(Math.max(0, Math.sin(st * 0.55)), 6) + 0.12 * Math.sin(st * 0.21);
    if (st < 60) return U.lerp(0.85, 0.12, U.smooth((st - 40) / 20));
    return 0.08;
  }

  G.startShower = function () {
    if (G.phase !== 'calm') return;
    G.phase = 'shower'; G.showerT = 0; G.acc = 0.6; G.budget = G.BUDGET;
    /* 合図：つづけて 3 つ */
    G.burst = [0.15, 0.6, 1.0];
    if (RS.audio) RS.audio.play('shower');
  };

  G.update = function (dt) {
    G.T += dt;
    var r = G.r;
    if (G.phase === 'calm') {
      if (G.autoPlan.length && G.T >= G.autoPlan[0]) {
        G.autoPlan.shift();
        /* 自分で流しているあいだは出さない */
        if (G.T - G.lastSpawn > 5) spawnAuto('m', { slow: true, B: 1.1 + 0.3 * r() });
      }
      if (G.T >= G.SHOWER_AT || (G.tapMeteors >= 5 && G.T >= G.SHOWER_EARLY)) G.startShower();
    } else if (G.phase === 'shower') {
      G.showerT += dt;
      var st = G.showerT;
      if (G.burst && G.burst.length && st >= G.burst[0]) { G.burst.shift(); spawnAuto('m', { B: 0.9 + 0.5 * r() }); }
      G.acc += rate(st) * dt;
      if (G.acc >= 1 && aliveSmall() < 8 && G.budget > 0) {
        G.acc -= 0.55 + 0.9 * r();
        spawnAuto('m');
        G.budget--;
      }
      /* 使いきったら、しずかになっていくところへ */
      if (G.budget <= 0 && G.showerT < 50) G.showerT = 50;
      if (G.fbPlan.length && st >= G.fbPlan[0]) {
        G.fbPlan.shift();
        if (!aliveFb() && G.T - G.lastFb > 6) { spawnAuto('fb'); G.budget--; }
      }
      if (st >= G.SHOWER_LEN) {
        G.phase = 'after'; G.afterT = 0;
        if (RS.audio) RS.audio.play('quiet');
      }
    } else {
      G.afterT += dt;
      if (!G.counted && G.afterT > 2 && !TL.flyers.length) { G.counted = true; TL.startCount(); }
      /* ときどき、流星群とは関係のない流れ星（散在流星） */
      if (G.afterT > 16 && G.T - G.lastSpawn > 22 + r() * 10) spawnAuto('m', { sporadic: true });
      /* 人工衛星がゆっくり横切って、地球の影に入って消える */
      if (!G.sat && G.afterT > 9 && G.afterT < 10) {
        G.sat = { x: -10, y: V.hy * (0.18 + 0.2 * r()), vx: V.W / 38, vy: -V.hy * 0.004, t: 0, fadeAt: 0.55 + 0.2 * r() };
      }
    }
    if (G.sat) {
      var s = G.sat; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x > V.W + 20) G.sat = null;
    }
    M.update(dt);
    TL.update(dt);
    if (RS.audio) RS.audio.update(dt, { bugs: G.phase === 'shower' ? 0.75 : 1 });
  };

  /* さわった場所の近くから流れ星が 1 つ（正確でなくてよい：地面をさわっても空に出る） */
  G.tap = function (x, y) {
    var since = G.T - G.lastTap;
    var cool = G.phase === 'calm' ? 0.55 : G.phase === 'shower' ? (G.budget > 0 ? 0.28 : 1.6) : 1.5;
    if (since < cool) return false;
    if (G.phase === 'calm' && aliveSmall() >= 2) return false;
    if (G.phase === 'after' && aliveSmall() >= 1) return false;
    if (G.phase === 'shower' && aliveSmall() >= 9) return false;
    G.lastTap = G.T;
    var hy = V.hy;
    var ty = Math.min(y, hy - V.H * 0.1);
    /* 指でかくれないように、放射点がわへ少しずらしたところから流す */
    var R = RS.sky.radiant, dx = R.x - x, dy = R.y - ty, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var sx = x + dx / d * V.S * 0.03, sy = ty + dy / d * V.S * 0.03;
    /* 放射点のすぐそば（短すぎる）や地平線のすぐ上（林にかくれる）なら、同じ線の上で見やすい所へずらす */
    var dd = U.dist(sx, sy, R.x, R.y), dmin = V.S * 0.2;
    if (dd < dmin) { sx = R.x - dx / d * dmin; sy = R.y - dy / d * dmin; }
    for (var k = 0; k < 24 && M.room(sx, sy) < V.S * 0.16 && sy > V.H * 0.06; k++) { sx += dx / d * V.S * 0.015; sy += dy / d * V.S * 0.015; }
    var kind = 'm';
    if (G.phase === 'shower' && G.showerT > 8 && G.T - G.lastFb > 10 && !aliveFb() && G.r() < 0.22 && M.room(sx, sy) > V.S * 0.3) kind = 'fb';
    M.spawn({ x: sx, y: sy, kind: kind, slow: G.phase === 'calm', B: kind === 'm' ? 1.0 + 0.5 * G.r() : 0, fromTap: true, r: G.r });
    if (kind === 'fb') G.lastFb = G.T;
    G.lastSpawn = G.T;
    G.tapMeteors++;
    if (G.phase === 'shower') { G.acc = Math.max(-1.5, G.acc - 0.6); G.budget--; }
    return true;
  };
})(window);
