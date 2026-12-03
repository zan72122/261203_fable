/* パラバルーン — ふりつけ：「予兆（腰を落とす）→ 動き（持ち上げて波）」の段取り
 *
 * 布は8色（赤 橙 黄 緑 水 青 紫 桃）で一周し、1色を4人が持つ。ぼうしも同じ色。
 * 1回（ラウンド）は いくつかの「手番」と、さいごの「みんなで（巨大ドーム）」でできている。
 * 手番はかならず「予兆」から始まる：次に動く色の子どもたちが腰を落として、布を低く持つ。
 * 画面のどこかをさわる（さわらなくても少し待つ）と、その子たちが跳び上がって布を持ち上げ、波が生まれる。
 * 予兆の色のあたりをさわっていたら「あたり」：波が少し大きく、きらきらが出る（外れても何も困らない）。
 */
(function (g) {
  'use strict';
  var PB = g.PB, W = PB.W, NG = 8;
  var MIN_OMEN = 0.8;          // 予兆はかならずこれだけ見せてから動く
  var STEP_RUN = 0.42;         // 一周する波：となりの色へうつる間隔
  var STEP_TWO = 0.48;         // 両側からの波：となりへうつる間隔
  var LEAD = 0.5;              // 動く少し前に腰を落とす（波の先を予兆が走る）
  var HALF = 0.45;             // 浅い予兆（その次に動く色）

  function wrap(gi) { return ((gi % NG) + NG) % NG; }
  function angDist(a, b) { var d = a - b; d -= Math.round(d / PB.TAU) * PB.TAU; return Math.abs(d); }

  var C = PB.Chore = {
    on: false, round: -1, prog: null, si: 0, phase: 'none', t: 0, phT: 0, roundT: 0, nextAt: 0,
    lvl: new Float32Array(NG),   // 予兆の深さ（0, 0.45, 1）
    up: new Float32Array(NG),    // 持ち上げている残り時間
    ev: [], omenG: [], hold: 3, lastTap: -99, firstOmen: true, look: -1,
    kids: null, ren: null, cb: null, lastSig: '', rnd: PB.rng(777)
  };

  /* ---- 1回ごとの段取り ---- */
  /* 段取りの中の数字は区画（子ども4人の組）。色で書くときは cg() で区画に直す */
  function one(gs) { return { k: 'one', g: gs }; }
  function run(g0, dir) { return { k: 'run', g0: g0, dir: dir }; }
  function two(g0) { return { k: 'two', g0: g0 }; }
  var ALL = { k: 'all' };
  var R = 0, O = 1, Y = 2, GR = 3, B = 5, P = 6, K = 7;      // 赤 橙 黄 緑 (水4) 青 紫 桃
  function cg(c) { return PB.groupOf(c); }

  function program(r) {
    /* 1回目：赤 → 青 → 色の順に一周（赤 橙 黄 …）→ みんなで */
    if (r === 0) return [one([cg(R)]), one([cg(B)]), run(cg(R), 1), ALL];
    /* 2回目：ちがう色から。腰を落とした子を見つければ予想できる */
    if (r === 1) return [one([cg(GR)]), one([cg(K)]), run(cg(GR), 1), ALL];
    /* 3回目：波が反対まわりに進む（予兆も反対どなりが浅く腰を落とす） */
    if (r === 2) return [one([cg(P)]), one([cg(Y)]), run(cg(P), -1), ALL];
    /* 4回目：向かい合う2色がいっしょに → 両側から波が始まって、反対側で出会う */
    if (r === 3) return [one([cg(O)]), one([cg(O), cg(B)]), two(cg(O)), ALL];
    /* 5回目から：組み合わせを変えて（同じ並びが続かないように） */
    var rnd = C.rnd, tries = 0, steps, sig;
    do {
      steps = [];
      var a = (rnd() * 8) | 0, b = wrap(a + 2 + ((rnd() * 4) | 0));
      var kinds = ['one', 'pair', 'alt'], k1 = kinds[(rnd() * 3) | 0], k2;
      do { k2 = kinds[(rnd() * 3) | 0]; } while (k2 === k1);
      [[k1, a], [k2, b]].forEach(function (p) {
        if (p[0] === 'one') steps.push(one([p[1]]));
        else if (p[0] === 'pair') steps.push(one([p[1], wrap(p[1] + 4)]));
        else steps.push(one((p[1] & 1) ? [1, 3, 5, 7] : [0, 2, 4, 6]));
      });
      var c = (rnd() * 8) | 0, t = rnd();
      if (t < 0.36) steps.push(run(c, 1));
      else if (t < 0.72) steps.push(run(c, -1));
      else steps.push(two(c));
      if (rnd() < 0.3) steps.splice(1, 1);         // ときどき短い回
      sig = steps.map(function (s) { return s.k + (s.dir || '') + (s.g ? s.g.length : ''); }).join();
    } while (sig === C.lastSig && ++tries < 6);
    C.lastSig = sig;
    steps.push(ALL);
    return steps;
  }

  C.init = function (kids, ren, cb) { this.kids = kids; this.ren = ren; this.cb = cb; };

  C.startRound = function () {
    this.round++; this.prog = program(this.round); this.si = 0;
    this.on = true; this.roundT = 0; this.ev.length = 0; this.look = -1;
    for (var i = 0; i < NG; i++) { this.lvl[i] = 0; this.up[i] = 0; }
    this.phase = 'rest'; this.phT = 0; this.nextAt = this.round === 0 ? 1.1 : 0.9;
  };
  C.stop = function () { this.on = false; this.phase = 'none'; this.ev.length = 0; this.look = -1; };

  function at(dtRel, f) { if (dtRel <= 0) f(); else C.ev.push({ at: C.t + dtRel, f: f }); }

  function setLvl(gi, v) {
    var prev = C.lvl[gi];
    C.lvl[gi] = v;
    /* 手番のはじめの予兆だけ「とん」と鳴らす（一周する波の先走りは、音なしで姿勢だけ） */
    if (v > prev + 0.2 && C.phase !== 'act' && PB.Audio) PB.Audio.event('omen', PB.colorOf(gi), v);
  }

  /* その色の4人が跳び上がって布を持ち上げる → 少しおくれて布に波 */
  function lift(gi, amp, o) {
    C.lvl[gi] = 0; C.up[gi] = 0.8;
    var L = C.kids.list, i;
    for (i = gi * 4; i < gi * 4 + 4; i++) { L[i].hopV = 0.95 + C.rnd() * 0.3; L[i].joy = 1; }
    at(0.16, function () {
      C.ren.addWave(PB.sectAngle(gi), amp, o);
      if (PB.Fx) PB.Fx.puff(PB.sectAngle(gi), amp);
      if (PB.Audio) PB.Audio.event('wave', o.note != null ? o.note : PB.colorOf(gi), amp);
      C.look = PB.sectAngle(gi);
    });
  }

  function startStep() {
    var st = C.prog[C.si], i;
    /* 万一長くかかっても、60秒以内に必ず巨大ドームへ */
    if (C.roundT > 40 && st.k !== 'all') { C.si = C.prog.length - 1; st = ALL; }
    C.phase = 'omen'; C.phT = 0;
    switch (st.k) {
      case 'one': st.g.forEach(function (gi) { setLvl(gi, 1); }); C.omenG = st.g.slice(); break;
      case 'run': setLvl(st.g0, 1); setLvl(wrap(st.g0 + st.dir), HALF); C.omenG = [st.g0]; break;
      case 'two': setLvl(st.g0, 1); setLvl(wrap(st.g0 + 1), HALF); setLvl(wrap(st.g0 - 1), HALF); C.omenG = [st.g0]; break;
      case 'all':
        for (i = 0; i < NG; i++) C.lvl[i] = 1;
        C.omenG = [0, 1, 2, 3, 4, 5, 6, 7];
        if (PB.Audio) PB.Audio.event('gather');
        break;
    }
    /* 予兆を見せる長さ（さわらなければ、これだけ待って自分たちで動く） */
    var engaged = C.t - C.lastTap < 14;
    C.hold = C.firstOmen ? 3.8 : (engaged ? 4.2 : 3.0);
    if (st.k === 'all') C.hold += 0.4;
    if (C.roundT > 40) C.hold = 1.6;
    C.firstOmen = false;
    C.look = st.k === 'all' ? -1 : PB.sectAngle(C.omenG[0]);
  }

  function fire(byTap, tapTh) {
    var st = C.prog[C.si], hit = false, i, k;
    if (byTap) {
      hit = st.k === 'all';
      for (i = 0; i < C.omenG.length && !hit; i++) if (angDist(PB.sectAngle(C.omenG[i]), tapTh) < 0.9) hit = true;
    }
    var bonus = hit && st.k !== 'all' ? 1.22 : 1;
    if (hit && st.k !== 'all') {
      C.omenG.forEach(function (gi) {
        if (PB.Fx) PB.Fx.stars(PB.sectAngle(gi), gi);
      });
      if (PB.Audio) PB.Audio.event('bonus');
    }
    C.phase = 'act'; C.phT = 0;
    switch (st.k) {
      case 'one':
        st.g.forEach(function (gi) { lift(gi, 1.2 * bonus, { T: 2.4, w: 0.42 }); });
        C.nextAt = 1.0;
        break;
      case 'run':
        for (k = 0; k < NG; k++) (function (k) {
          var gi = wrap(st.g0 + st.dir * k), t0 = k * STEP_RUN;
          if (k >= 1) { at(t0 - LEAD - STEP_RUN, function () { if (C.lvl[gi] < HALF) setLvl(gi, HALF); }); at(t0 - LEAD, function () { setLvl(gi, 1); }); }
          at(t0, function () { lift(gi, (k ? 0.95 : 1.05) * (k ? 1 : bonus), { T: 3.0, w: 0.40, om: st.dir * 1.1, note: k }); });
        })(k);
        C.nextAt = (NG - 1) * STEP_RUN + 1.0;
        break;
      case 'two':
        for (k = 0; k <= 4; k++) (function (k) {
          var t0 = k * STEP_TWO, ga = wrap(st.g0 + k), gb = wrap(st.g0 - k);
          if (k >= 1) {
            at(t0 - LEAD - STEP_TWO, function () { if (C.lvl[ga] < HALF) setLvl(ga, HALF); if (C.lvl[gb] < HALF) setLvl(gb, HALF); });
            at(t0 - LEAD, function () { setLvl(ga, 1); if (gb !== ga) setLvl(gb, 1); });
          }
          at(t0, function () {
            if (k === 4) {                         // 反対側で2つの波が出会う：大きく
              lift(ga, 1.35, { T: 1.8, w: 0.5, note: 7 });
              at(0.2, function () { if (PB.Audio) PB.Audio.event('meet'); });
            } else {
              lift(ga, (k ? 0.85 : 0.95 * bonus), { T: 2.4, w: 0.40, om: k ? 0.9 : 0, note: k * 2 });
              if (k) lift(gb, 0.85, { T: 2.4, w: 0.40, om: -0.9, note: k * 2 });
            }
          });
        })(k);
        C.nextAt = 4 * STEP_TWO + 1.1;
        break;
      case 'all':
        C.stop();
        if (C.cb) C.cb.climax(byTap, tapTh);
        return;
    }
  }

  /* 固定の時間きざみで */
  C.update = function (dt, G) {
    if (!this.on) return;
    var i, L = this.kids.list;
    this.t += dt; this.phT += dt; this.roundT += dt;
    if (G.trig > 0 && G.trigNew) { this.lastTap = this.t; G.trigNew = false; }
    for (i = this.ev.length - 1; i >= 0; i--) {
      if (this.t >= this.ev[i].at) { var f = this.ev[i].f; this.ev.splice(i, 1); f(); }
    }
    if (!this.on) return;
    for (i = 0; i < NG; i++) if (this.up[i] > 0) this.up[i] -= dt;

    if (this.phase === 'rest') {
      if (this.phT >= this.nextAt) startStep();
    } else if (this.phase === 'omen') {
      var trig = G.trig > 0;
      if (this.phT >= MIN_OMEN && (trig || this.phT >= this.hold)) { G.trig = 0; fire(trig, G.tapTh); }
    } else if (this.phase === 'act') {
      if (this.phT >= this.nextAt && this.ev.length === 0) { this.si++; startStep(); }
    }
    if (!this.on) return;

    /* ひとりずつの目標：持ち上げ中 → ばんざい、予兆 → 腰を落として低く持つ、ふだん → こしの高さ */
    var lk = this.look, lx = 0, ly = 0;
    if (lk >= 0) { lx = Math.cos(lk) * 8.6; ly = Math.sin(lk) * 8.6; }
    for (i = 0; i < L.length; i++) {
      var k = L[i], gi = k.g;
      if (this.up[gi] > 0) { k.zC = W.zPeak; k.cq = 0; }
      else { var v = this.lvl[gi]; k.zC = v >= 1 ? W.zOmen : (v > 0 ? PB.lerp(W.zHold, W.zOmen, v) : W.zHold); k.cq = v * 0.62; }
      /* まわりの子は、予兆の子や波のほうをちらっと見る */
      if (lk >= 0 && this.lvl[gi] < 0.5 && this.up[gi] <= 0) {
        var kx = k.c * k.rr, ky = k.s * k.rr, dx = lx - kx, dy = ly - ky, fx = -k.c, fy = -k.s;
        var a = Math.atan2(fx * dy - fy * dx, fx * dx + fy * dy);
        k.gazeT = a > 0.85 ? 0.85 : (a < -0.85 ? -0.85 : a);
      } else k.gazeT = 0;
    }
  };

  /* 検証・ヒント用 */
  C.currentStep = function () { return this.on && this.prog ? this.prog[this.si] : null; };
})(window);
