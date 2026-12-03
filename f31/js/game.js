/* ロケット打ち上げ — 進み方（準備 → 点火 → 上昇 → 余韻）とカメラ */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam, DEG = U.DEG;
  var R = RK.rocket, pad = RK.pad, sm = RK.smoke, pn = RK.panel, A = RK.audio;
  var PZ = RK.PAD_Z;

  var STAGE_MIN = [1.5, 2.6, 3.2, 2.8, 2.6];   /* 段ごとの見せる時間（これより早くは進まない） */
  var AUTO_WAIT = 6;                            /* さわらなくても進む */
  var COLS = [null, 'green', 'yellow', 'orange', 'red'];
  var RATES = [0, 1.0, 1.4, 2.0, 3.0];          /* 点滅の速さ（回/秒） */
  var STEAM = [1, 1.6, 2.2, 2.8, 3.4];

  var G = RK.game = {
    phase: 'ready', stage: 0, stageT: 0, roundT: 0, queued: 0, round: 0,
    ignT: 0, afterT: 0, swapT: 0, steamK: 1, blink: 0, blinkPh: 0,
    shake: 0, flash: 0, missN: 0, missT: 0, hintBoost: 0, calm: 0, fade: 0,
    rumbleHist: [], glow: 0
  };

  /* ---------- カメラの目標 ---------- */
  var tgt = { yaw: 0, pitch: 0, F: 6000 }, aimO = { yaw: 0, pitch: 0, F: 0 };
  function Fpad() {
    var H = V.H, W = V.W;
    var Fh = (V.portrait ? 0.5 : 0.62) * H * PZ / 75, Fw = 0.82 * W * PZ / 72;
    return Math.min(Fh, Fw);
  }
  function padFrame(F, fy) {
    cam.aim(7, 34, PZ, V.portrait ? 0.47 : 0.45, fy || (V.portrait ? 0.4 : 0.45), F, tgt);
  }
  G.camSnap = function () { cam.yaw = tgt.yaw; cam.pitch = tgt.pitch; cam.F = tgt.F; };

  var RS = {};
  function camTarget(dt) {
    var H = V.H, Fp = Fpad(), t = RK.time;
    switch (G.phase) {
      case 'ready': case 'count': case 'swap':
        padFrame(Fp * (1 + 0.05 * U.smooth(0, 2.5, G.stage === 4 ? G.stageT : 0)));
        tgt.yaw += 0.0012 * Math.sin(t * 0.21) * 6000 / cam.F;   /* 手持ちのような、ほんの少しのゆれ */
        return 1.6;
      case 'ign':
        if (R.state !== 'flight' || R.tf < 0.1) { cam.aim(0, 34, PZ, 0.5, 0.44, Fp * 0.74, tgt); return 1.2; }
        var o = R.screen(RS), tf = R.tf;
        if (tf < R.T_SEP + 2.5) {
          /* ロケットを追う。大きさはだんだん小さめに */
          var Lr = H * (U.lerp(0.36, 0.13, U.smooth(4, 14, tf)) + 0.05 * U.smooth(R.T_SEP - 5, R.T_SEP - 1, tf));
          var Ft = U.clamp(Lr * o.dist / R.LEN, Fp * 0.74, H * 34);
          cam.aim(0, 34, PZ, 0.5, 0.44, Fp * 0.74, aimO);
          var mx = o.wx + o.dx * R.LEN * 0.5, my = o.wy + o.dy * R.LEN * 0.5, mz = o.wz + o.dz * R.LEN * 0.5;
          cam.aim(mx + o.dx * o.v * 0.12, my + o.dy * o.v * 0.12, mz + o.dz * o.v * 0.12, 0.5, 0.38, Ft, tgt);
          if (tgt.pitch < aimO.pitch) { tgt.pitch = aimO.pitch; tgt.yaw = aimO.yaw; tgt.F = Fp * 0.74; }
          return tf < 6 ? 2.5 : 5;
        }
        /* 広く：発射台から空の点まで */
        var Fw = V.portrait ? H * 0.6 : H * 0.84;
        cam.aim(0, 0, PZ, V.portrait ? 0.2 : 0.24, 0.92, Fw, tgt);
        return 0.55;
      case 'after':
        padFrame(Fp * 0.55, V.portrait ? 0.52 : 0.6);
        return G.afterT < 12 ? 0.45 : 0.8;
    }
    return 1;
  }
  function updateCam(dt) {
    var k = camTarget(dt);
    cam.yaw = U.damp(cam.yaw, tgt.yaw, k, dt);
    cam.pitch = U.damp(cam.pitch, tgt.pitch, k, dt);
    cam.F = Math.exp(U.damp(Math.log(cam.F), Math.log(tgt.F), k * (G.phase === 'ign' && R.tf > R.T_SEP ? 0.8 : 1), dt));
    /* ゆれ（音が届くのと同じころ） */
    var sh = G.shake * Math.min(V.W, V.H) * 0.006;
    cam.shx = (Math.random() - 0.5) * sh; cam.shy = (Math.random() - 0.5) * sh;
  }

  /* ---------- 準備の段 ---------- */
  G.init = function () {
    this.newRound(0, false);
    padFrame(Fpad()); G.camSnap();
  };
  G.newRound = function (round, rollIn) {
    this.round = round; RK.sky.setEnv(round);
    this.phase = rollIn ? 'swap' : 'ready'; this.stage = 0; this.stageT = 0; this.roundT = 0; this.queued = 0;
    this.ignT = 0; this.afterT = 0; this.swapT = 0; this.steamK = rollIn ? 0 : 1; this.shake = 0; this.flash = 0; this.calm = 0.4;
    R.reset(); pad.arm = 0; pad.deluge = 0; pad.scorch = 0; pad.lightCol = null; pad.lightLevel = 0;
    pad.mlX = rollIn ? -230 : 0; pad.flood = RK.sky.env.night > 0.5 ? 1 : 0;
    pn.lamps = [0, 0, 0, 0]; pn.btnCol = 'white'; pn.hint = 0;
  };

  function enterStage(s) {
    G.stage = s; G.stageT = 0; G.blinkPh = 0;
    pad.lightCol = COLS[s];
    A.play('beep', s - 1);
    if (s === 2) { A.play('clunk'); }
    if (s === 3) { A.play('vent'); }
  }
  function ignite() {
    G.phase = 'ign'; G.ignT = 0; G.flash = 0.35;
    A.play('ignite');
    pad.lightCol = 'white';
  }
  G.press = function () {
    pn.press = 1; A.play('press');
    if (this.phase === 'ready' || this.phase === 'count') {
      if (this.stageT >= STAGE_MIN[this.stage]) this.advance(); else this.queued = 1;
    } else if (this.phase === 'after' && this.afterT > 14) {
      this.startSwap();
    }
  };
  G.advance = function () {
    this.queued = 0; this.missN = 0;
    if (this.stage < 4) { this.phase = 'count'; enterStage(this.stage + 1); }
    else ignite();
  };
  G.startSwap = function () {
    this.phase = 'fadeout'; this.fadeT = 0;
  };

  /* 画面をさわった */
  var RSC = {};
  G.tap = function (x, y) {
    if (pn.hit(x, y)) { this.press(); return; }
    /* ボタン以外：ボタンを光らせて知らせる。何度もさわったら押したことにする */
    this.hintBoost = 1.5;
    if (this.phase === 'ready' || this.phase === 'count') {
      this.missN++; this.missT = 0;
      /* ロケットのあたりなら蒸気がぷしゅっ */
      if (R.state === 'pad') {
        pad.toScreen(pad.mlX, pad.DECK + 30, RSC);
        if (Math.abs(x - RSC.x) < 14 * RSC.s && Math.abs(y - RSC.y) < 34 * RSC.s) {
          var wy = U.clamp(pad.DECK + 30 + (RSC.y - y) / RSC.s, pad.DECK + 6, pad.DECK + 52), dir = x < RSC.x ? -1 : 1;
          ventPuff(pad.mlX + dir * 2.2, wy, dir, 7); A.play('vent');
        }
      }
      if (this.missN >= 3) { this.missN = 0; this.press(); }
    } else if (this.phase === 'after' && this.afterT > 14) {
      this.missN++; this.missT = 0;
      if (this.missN >= 3) { this.missN = 0; this.press(); }
    }
  };

  /* ---------- 蒸気・煙の出どころ ---------- */
  var acc = {};
  function every(key, rate, dt) {   /* rate 回/秒 → このフレームで出す数 */
    var a = (acc[key] || 0) + rate * dt, n = Math.floor(a); acc[key] = a - n; return n;
  }
  function ventPuff(x, y, dir, n) {
    for (var i = 0; i < n; i++) {
      sm.add(sm.STEAM, x, y + U.rand(-1, 1), PZ + U.rand(-3, 3), dir * U.rand(4, 10), U.rand(-1, 2), U.rand(-2, 2), U.rand(0.8, 1.6), U.rand(1.5, 3), U.rand(0.45, 0.7), U.rand(3, 5), 0.9, -0.8);
    }
  }
  function emitSteam(dt) {
    var k = G.steamK; if (k < 0.02 || R.state !== 'pad') return;
    var bx = pad.mlX, by = pad.DECK + 0.3, n, i;
    /* 1段目の上の弁：右へ吹き出して、冷たいので下へたれる */
    n = every('lox', 10 * k, dt);
    for (i = 0; i < n; i++) sm.add(sm.STEAM, bx + 2.3, by + 36.6, PZ + U.rand(-1.5, 1.5), U.rand(7, 12), U.rand(-0.6, 0.6), U.rand(-1, 1), U.rand(0.6, 1.0), U.rand(2.2, 3.4), U.rand(0.75, 0.95), U.rand(4.5, 6.5), 0.9, -1.6);
    /* タンクの間の弁：左へ */
    n = every('itk', 4 * k, dt);
    for (i = 0; i < n; i++) sm.add(sm.STEAM, bx - 2.3, by + 25.5, PZ + U.rand(-1, 1), U.rand(-10, -5), U.rand(-0.4, 0.4), U.rand(-1, 1), U.rand(0.5, 0.9), U.rand(1.8, 2.8), U.rand(0.65, 0.85), U.rand(3.5, 5), 0.9, -1.4);
    /* 2段目の弁：左へ */
    n = every('lh2', 3.5 * k, dt);
    for (i = 0; i < n; i++) sm.add(sm.STEAM, bx - 2.3, by + 43.4, PZ + U.rand(-1, 1), U.rand(-6, -2.5), U.rand(-0.3, 0.8), U.rand(-1, 1), U.rand(0.5, 0.9), U.rand(1.3, 2.2), U.rand(0.5, 0.7), U.rand(3, 4.5), 0.6, -0.9);
    /* 冷たいタンクの表面からうすく流れおちる */
    n = every('frost', 10 * k, dt);
    for (i = 0; i < n; i++) {
      var side = Math.random() < 0.5 ? -1 : 1, yy = by + U.rand(6, 36);
      sm.add(sm.STEAM, bx + side * 2.2, yy, PZ + (Math.random() < 0.5 ? -2.5 : 2.5), side * U.rand(0.3, 1.4), U.rand(-2.5, -0.8), 0, U.rand(0.45, 0.8), U.rand(0.7, 1.3), U.rand(0.3, 0.45), U.rand(2.5, 4), 1.0, -2.4);
    }
    /* 台の上：たまった冷気が縁からこぼれて地面をはう */
    n = every('deck', 7 * k, dt);
    for (i = 0; i < n; i++) {
      var dx = U.rand(-10, 10);
      sm.add(sm.STEAM, bx + dx, pad.DECK + 1, PZ + U.rand(-4, 4), dx * 0.3 + U.rand(-1, 1), U.rand(-0.6, 0.2), 0, U.rand(2.2, 3.6), U.rand(2.2, 3.6), U.rand(0.55, 0.72), U.rand(7, 10), 0.45, -0.6);
    }
    /* へその緒の継ぎ目から少し */
    if (pad.arm < 0.3) {
      n = every('arm', 2.2 * k, dt);
      for (i = 0; i < n; i++) { var ai = (Math.random() * 4) | 0, at = pad.armTip(ai); sm.add(sm.STEAM, at.x + 0.5, at.y, PZ - 1, U.rand(1, 3), U.rand(-0.5, 0.5), 0, 0.3, 0.8, 0.35, 2.5, 0.8, -1); }
    }
  }
  function emitSparks(dt) {
    var n = every('spark', 34, dt), bx = pad.mlX;
    for (var i = 0; i < n; i++) {
      var sx = [-R.SX, 0, R.SX][(Math.random() * 3) | 0];
      sm.add(sm.SPARK, bx + sx + U.rand(-0.6, 0.6), pad.DECK + U.rand(-0.4, 0.6), PZ - 2, U.rand(-9, 9), U.rand(-1, 7), U.rand(-3, 3), 0.12, 0, U.rand(0.7, 1), U.rand(0.4, 0.9), 0.8, 0);
    }
  }
  /* 炎の溝の口から横へ広がる煙（左右かわりばんこに） */
  var trSide = 1, fiSide = 1;
  function emitTrench(dt, rate, speed, fire) {
    var n = every('trench', rate, dt);
    for (var i = 0; i < n; i++) {
      trSide = -trSide;
      var side = trSide, x0 = side < 0 ? pad.trenchL : pad.trenchR;
      var v = speed * U.rand(0.6, 1.1);
      var p = sm.add(sm.SMOKE, x0 + side * U.rand(0, 4), U.rand(2, 6), PZ + U.rand(-12, 12), side * v, U.rand(1, 6), U.rand(-6, 6),
        U.rand(5, 8), U.rand(6, 10), U.rand(0.85, 0.97), U.rand(60, 90), U.rand(0.25, 0.4), U.rand(0.8, 2.2));
      if (p) p.warm = fire ? 1 : 0.3;
    }
    if (fire > 0.01) {
      var m = every('fire', 50 * fire, dt);
      for (var j = 0; j < m; j++) {
        fiSide = -fiSide;
        var sd = fiSide, xx = sd < 0 ? pad.trenchL : pad.trenchR;
        sm.add(sm.FIRE, xx, U.rand(1.5, 4), PZ - 3, sd * U.rand(40, 70), U.rand(0, 8), 0, U.rand(3, 5), 12, U.rand(0.6, 1) * fire, U.rand(0.25, 0.5), 0.5, 0);
      }
    }
  }
  /* 打ち上げ直後の柱のような煙 */
  var WB = {};
  function emitColumn(dt) {
    R.worldBase(WB);
    var alt = WB.y - pad.DECK;
    if (alt > 420 || !R.srbOn) return;
    var n = every('col', 16 * (1 - alt / 500), dt);
    var tail = Math.min(alt, 18 + alt * 0.08);
    for (var i = 0; i < n; i++) {
      var d = U.rand(0, 1) * tail;
      var x = WB.x - WB.dx * d, y = WB.y - WB.dy * d, z = WB.z - WB.dz * d;
      var p = sm.add(sm.SMOKE, x + U.rand(-2, 2), Math.max(3, y), z + U.rand(-3, 3), U.rand(-4, 4) - WB.dx * 20, -WB.dy * U.rand(10, 25), U.rand(-4, 4),
        4 + alt * 0.015 + U.rand(0, 2), U.rand(3, 5), U.rand(0.85, 0.95), U.rand(60, 80), 0.7, 0.8);
      if (p) p.warm = 0.8;
    }
  }
  /* 空の筋 */
  var trAcc = 0;
  function emitTrail(dt) {
    R.worldBase(WB);
    var alt = WB.y - pad.DECK; if (alt < 25) return;
    trAcc += dt;
    var step = 0.05;
    while (trAcc >= step) {
      trAcc -= step;
      var srb = R.srbOn && R.srb > 0.05;
      var back = srb ? 20 + Math.min(50, alt / 40) : 14;
      RK.trail.add(WB.x - WB.dx * back + U.rand(-1, 1), WB.y - WB.dy * back, WB.z - WB.dz * back,
        srb ? 9 * (0.5 + 0.5 * R.srb) : 4, srb ? 1 : 0.55, srb ? 160 : 90, srb ? 1.0 : 0.6);
    }
  }
  /* 打ち上げのあと：ぬれて熱い台から湯気 */
  function emitAfter(dt) {
    var k = Math.max(0, 1 - G.afterT / 70);
    if (k <= 0) return;
    var n = every('aft', 2.2 * k, dt);
    for (var i = 0; i < n; i++) {
      var x = [pad.trenchL + 2, pad.trenchR - 2, pad.mlX + U.rand(-12, 12)][(Math.random() * 3) | 0];
      sm.add(sm.STEAM, x + U.rand(-3, 3), U.rand(1, 9), PZ + U.rand(-6, 6), U.rand(-0.5, 0.5), U.rand(0.8, 2), 0, U.rand(1.2, 2), U.rand(1, 2), U.rand(0.18, 0.3), U.rand(6, 9), 0.4, 1.6);
    }
  }

  /* ---------- 1フレームの進み ---------- */
  G.update = function (dt) {
    RK.time += dt;
    var t = RK.time;
    G.roundT += dt; G.missT += dt; if (G.missT > 5) G.missN = 0;
    G.hintBoost = Math.max(0, G.hintBoost - dt);
    pn.press = U.damp(pn.press, 0, 9, dt);
    G.flash = Math.max(0, G.flash - dt * 1.2);
    /* ボタンの台：打ち上げの間はしまう */
    var showT = (G.phase === 'ign' && G.ignT > 1.2) || G.phase === 'fadeout' || G.phase === 'swap' || (G.phase === 'after' && G.afterT < 10) ? 0 : 1;
    pn.show = U.clamp(pn.show + (showT ? dt / 0.9 : -dt / 1.2), 0, 1);

    var steamT = 0, hum = 0, water = 0, rumbleSrc = 0;
    switch (G.phase) {
      case 'ready': case 'count': {
        G.stageT += dt;
        var ready = G.stageT >= STAGE_MIN[G.stage];
        var wait = G.roundT > 46 ? 0.3 : AUTO_WAIT;
        if (ready && (G.queued || G.stageT - STAGE_MIN[G.stage] > wait)) { G.advance(); break; }
        steamT = STEAM[G.stage];
        /* 明かりの点滅（色で残りを知らせる） */
        if (G.stage > 0) {
          var f = RATES[G.stage], ph = G.blinkPh + f * dt;
          if (Math.floor(ph) > Math.floor(G.blinkPh)) A.play('beep', G.stage - 1);
          G.blinkPh = ph;
          var c = Math.cos((ph % 1) * Math.PI * 2);
          G.blink = U.smooth(-0.2, 0.4, c);
          pad.lightLevel = 0.15 + 0.85 * G.blink;
          hum = 0.4 + 0.15 * G.stage;
        } else { pad.lightLevel = 0; G.blink = 0; }
        if (G.stage >= 2) pad.arm = Math.min(1, pad.arm + dt / 3.2);
        if (G.stage === 2 && G.stageT > 0.6 && G.stageT - dt <= 0.6) { for (var a = 0; a < 4; a++) { var tip = pad.armTip(a); ventPuff(tip.x + 1, tip.y, 1, 7); } A.play('vent'); }
        if (G.stage >= 3) { pad.deluge = Math.min(1, pad.deluge + dt / 1.5); water = pad.deluge; }
        if (G.stage >= 4) emitSparks(dt);
        /* 手もとのランプ */
        for (var i = 0; i < 4; i++) pn.lamps[i] = i < G.stage - 1 ? 1 : i === G.stage - 1 ? 0.25 + 0.75 * G.blink : 0;
        pn.btnCol = G.stage === 0 ? 'white' : COLS[G.stage];
        pn.btnGlow = G.stage === 0 ? 0.35 + 0.25 * Math.sin(t * 3) : 0.35 + 0.6 * G.blink;
        var idleReady = ready ? G.stageT - STAGE_MIN[G.stage] : 0;
        pn.hint = U.damp(pn.hint, (ready && (idleReady > 1.2 || G.hintBoost > 0)) ? 1 : 0, 4, dt);
        G.calm = U.damp(G.calm, 0.3, 0.5, dt);
        break;
      }
      case 'ign': {
        G.ignT += dt;
        var it = G.ignT;
        steamT = 0;
        pad.deluge = Math.min(1, pad.deluge + dt); water = pad.deluge * (1 - U.smooth(6, 12, it));
        R.main = U.smooth(0, 0.8, it);
        R.srb = R.srbOn ? U.smooth(2.4, 2.65, it) : 0;
        if (it > 2.4 && it - dt <= 2.4) { G.flash = 0.45; for (var ic = 0; ic < 70; ic++) sm.add(sm.ICE, pad.mlX + U.rand(-2.2, 2.2), pad.DECK + U.rand(8, 40), PZ - 2.5, U.rand(-2, 2), U.rand(-2, 1), U.rand(-1, 1), 0.2, 0, 0.9, U.rand(1.5, 3), 0.3, 0); }
        if (it > 2.7 && R.state === 'pad') { R.state = 'flight'; R.tf = 0; }
        if (R.state === 'flight') {
          R.tf += dt;
          if (R.tf > R.T_BURN) R.srb = R.srbOn ? 1 - U.smooth(R.T_BURN, R.T_SEP, R.tf) : 0;
          if (R.srbOn && R.tf >= R.T_SEP) { R.separate(); A.play('pop'); }
        }
        /* 明かりは白く光ってから消える */
        pad.lightLevel = Math.max(0, 1 - it / 2.5);
        for (var j = 0; j < 4; j++) pn.lamps[j] = Math.max(0, 1 - it / 3);
        pn.btnGlow = U.damp(pn.btnGlow, 0, 1.5, dt); pn.hint = U.damp(pn.hint, 0, 4, dt);
        /* 煙：最初は水の湯気、補助ロケットに火がつくと一気に横へ */
        var alt = R.state === 'flight' ? R.sample(R.tf, S7)[1] : 0;
        var plumeOnPad = 1 - U.smooth(30, 160, alt);
        if (it < 2.4) emitTrench(dt, 6 * U.smooth(0.2, 1.2, it), 22, 0);
        else emitTrench(dt, 22 * plumeOnPad + 2 * (1 - U.smooth(2.4, 12, it)), 48 * (0.5 + 0.5 * plumeOnPad), Math.max(0, 1 - (it - 2.4) / 2.8) * plumeOnPad);
        if (R.state === 'flight') { emitColumn(dt); emitTrail(dt); }
        if (it > 4) pad.scorch = Math.min(1, pad.scorch + dt / 4);
        /* 炎のそばの煙を明るく */
        R.worldBase(WB);
        var lum = R.main * 0.4 + (R.srbOn ? R.srb : 0);
        G.glow = lum;
        sm.heat(WB.x, WB.y - 10, 90 + Math.min(200, (WB.y - pad.DECK) * 0.2), lum);
        rumbleSrc = (R.main * 0.45 + (R.srbOn ? R.srb * 0.55 : 0)) * U.clamp(1600 / Math.max(900, distOf(WB)), 0, 1);
        if (R.state === 'flight' && R.tf > 50) { G.phase = 'after'; G.afterT = 0; }
        G.calm = U.damp(G.calm, 0, 1, dt);
        break;
      }
      case 'after': {
        G.afterT += dt;
        R.tf += dt; pad.deluge = Math.max(0, pad.deluge - dt * 0.3);
        R.worldBase(WB);
        rumbleSrc = R.main * 0.45 * U.clamp(1600 / distOf(WB), 0, 1);
        G.glow = 0;
        emitAfter(dt);
        G.calm = U.damp(G.calm, 1, 0.3, dt);
        if (Math.random() < dt * 0.25 * G.calm) A.play('chirp');
        var rdy = G.afterT > 14;
        pn.btnCol = 'white'; pn.btnGlow = rdy ? 0.3 + 0.25 * Math.sin(t * 2.4) : 0;
        pn.hint = U.damp(pn.hint, rdy && (G.afterT > 20 || G.hintBoost > 0) ? 1 : 0, 3, dt);
        if (G.afterT > 40) G.startSwap();
        break;
      }
      case 'fadeout': {
        G.fadeT += dt; G.fade = U.smooth(0, 1, G.fadeT);
        if (G.fadeT >= 1.1) {
          sm.clear(); RK.trail.clear();
          G.newRound(G.round + 1, true);
          G.phase = 'swap'; G.swapT = 0; G.fade = 1;
          padFrame(Fpad()); G.camSnap();
          A.play('roll');
        }
        break;
      }
      case 'swap': {
        G.swapT += dt; G.fade = 1 - U.smooth(0, 1, G.swapT);
        pad.mlX = -230 * (1 - U.easeInOut(U.clamp((G.swapT - 0.4) / 8, 0, 1)));
        steamT = U.smooth(4, 8.4, G.swapT);
        if (G.swapT > 8.6) { G.phase = 'ready'; G.stage = 0; G.stageT = 0; G.roundT = 0; pad.mlX = 0; }
        G.calm = U.damp(G.calm, 0.5, 0.5, dt);
        break;
      }
    }
    G.steamK = U.damp(G.steamK, steamT, 1.2, dt);
    emitSteam(dt);
    if (G.phase !== 'fadeout' && G.phase !== 'swap') G.fade = Math.max(0, G.fade - dt);

    /* 音は少しおくれて届く（光より遅い） */
    var hist = G.rumbleHist; hist.push(rumbleSrc); if (hist.length > 80) hist.shift();
    var delayed = hist.length > 45 ? hist[hist.length - 45] : 0;   /* 約0.75秒 */
    G.shake = U.damp(G.shake, delayed * (R.state === 'flight' && R.tf > 12 ? 0.3 : 1), 6, dt);

    sm.update(dt); RK.trail.update(dt); R.update(dt);
    updateCam(dt);
    A.update({ steam: Math.min(1, G.steamK / 3.4) * (G.phase === 'ign' ? 0 : 1), hum: hum, water: water, rumble: delayed, calm: G.calm }, dt);
  };
  var S7 = [0, 0, 0, 0, 0, 0, 0];
  function distOf(b) { return Math.sqrt(b.x * b.x + (b.y - RK.EYE) * (b.y - RK.EYE) + b.z * b.z); }

  /* テスト用：描かずに時間だけ進める */
  G.skip = function (sec) { var n = Math.round(sec * 30); for (var i = 0; i < n; i++) this.update(1 / 30); };
})(window);
