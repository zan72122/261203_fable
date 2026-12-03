/* 氷山が生まれる — 進行（なぞる → ひび・小さな氷が落ちる → 大きな塊が倒れる → 新しい氷山 → 水の中も見る） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, BG = IB.bg, SP = IB.sprites;
  var FX = IB.fx, W = IB.water, BE = IB.berg;
  var A = function () { return IB.audio; };
  var rnd = Math.random;

  var G = IB.game = {
    phase: 'load', t: 0, pt: 0, P: 0, Pin: 0, idle: 0, fog: 1, cur: 0, round: 0,
    shake: 0, cracksW: [], trail: [], hintT: 0, touch: null, uw: 0, camU: 0, camMode: 'base'
  };

  G.init = function () {
    W.resize();
    W.makeBrash(52);
    for (var i = 0; i < S.blocks.length; i++) S.blocks[i].reset();
    G.cracksW = []; G.trail = []; BE.list = []; W.rings = []; FX.clear();
    G.P = 0; G.Pin = 0; G.pt = 0; G.idle = 0; G.cur = 0; G.camU = 0; G.camMode = 'base';
    G.impactT = undefined; G.newBerg = null; G.bergAt = null; G.blockChipT = 0; G.uw = 0; G.shake = 0;
    cam.reset();
  };
  G.block = function () { return S.blocks[G.cur]; };

  /* ---------- 入力 ---------- */
  var tmpW = {};
  /* 画面の点 → 崖の上の点（基準カメラのときだけ） */
  G.cliffAt = function (sx, sy) {
    var col = BG.col; if (!col) return null;
    var i = Math.round(sx * BG.s); if (i < 0 || i >= BG.W || !col.has[i]) return null;
    var yT = col.topR[i] / BG.s, yB = col.base[i] / BG.s;
    if (sy < yT - 30 || sy > yB + 20) return null;
    var Y = cam.base.h - (U.clamp(sy, yT, yB) - cam.base.hy) * col.z[i] / cam.base.f;
    return { x: col.x[i], Y: Y, z: S.zFront(col.x[i]), top: col.top[i] };
  };
  G.down = function (x, y) {
    G.idle = 0;
    G.touch = { x: x, y: y, lx: x, ly: y, t: 0, dist: 0, chipAcc: 0.2 };
    G.tapAt(x, y);
  };
  G.move = function (x, y) {
    var T = G.touch; if (!T) return;
    G.idle = 0;
    var d = Math.sqrt((x - T.lx) * (x - T.lx) + (y - T.ly) * (y - T.ly));
    T.dist += d; T.lx = x; T.ly = y;
    if (G.phase === 'play') {
      var c = G.cliffAt(x, y);
      /* なぞった長さで進む（崖の上ほどよく進む。どこをなぞってもよい） */
      G.Pin += d / (V.W * (c ? 4.0 : 8.0));
      T.chipAcc += d / 70;
      if (c && T.chipAcc > 1) { T.chipAcc = 0; G.dropChip(c.x + (rnd() - 0.5) * 4, c.top); G.surfaceCrack(c.x, c.Y); }
      if (c && rnd() < 0.25) { var a = A(); if (a) a.creak(0.25 + G.P * 0.5); }
      G.trail.push({ x: x, y: y, a: 1 });
      if (G.trail.length > 40) G.trail.shift();
    } else if (G.phase === 'under' && d > 4) {
      G.underTouch(x, y, 0.3);
    }
  };
  G.up = function () { G.touch = null; };
  G.tapAt = function (x, y) {
    var a = A();
    if (G.phase === 'play') {
      var c = G.cliffAt(x, y);
      G.Pin += 0.025;
      if (c) { G.dropChip(c.x, c.top); G.surfaceCrack(c.x, c.Y); if (a) a.crack(0.4); }
      else if (y > cam.hy) { cam.toWater(x, y, tmpW); W.ripple(tmpW.x, tmpW.z, 0.4); FX.splash(tmpW.x, tmpW.z, 0.1); if (a) a.plop(0.25); }
    } else if (G.phase === 'under' || G.phase === 'after') {
      G.underTouch(x, y, 1);
    } else if (G.phase === 'rest') {
      G.Pin += 0.1;
    }
  };
  G.underTouch = function (x, y, e) {
    var b = BE.list[BE.list.length - 1]; if (!b) return;
    if (y > cam.hy) {
      /* 水の中：氷から泡がぷくぷく */
      var n = Math.round(10 * e);
      for (var i = 0; i < n; i++) {
        var wx = b.x + (x - cam.cx) / (cam.f / (b.z - cam.z)) + (rnd() - 0.5) * 6;
        FX.bubble(U.clamp(wx, b.x - 40, b.x + 40), -(y - cam.hy) / (cam.f / (b.z - cam.z)) * (0.6 + rnd() * 0.5) - 1, b.z - 20, 0.06 + rnd() * 0.18);
      }
      if (e >= 1) { b.vr += (x < cam.cx ? 1 : -1) * 0.025; var a = A(); if (a) a.fizz(0.8); }
    } else {
      b.vr += (x < cam.cx ? 1 : -1) * 0.03 * e; b.vy -= 0.8 * e;
      var a2 = A(); if (a2 && e >= 1) a2.plop(0.3);
    }
  };

  /* 崖からかけらを落とす */
  G.dropChip = function (x, top) {
    var sz = 0.6 + Math.pow(rnd(), 2) * 2.6;
    if (rnd() < 0.12) sz = 3 + rnd() * 2;
    var y = top - 1 - rnd() * 8;
    FX.chip(x, y, S.zFront(x) - 0.5, sz);
    var a = A(); if (a && rnd() < 0.6) a.crack(0.2 + sz * 0.1);
  };
  /* なぞったところの細いひび（崖の面の上、世界座標） */
  G.surfaceCrack = function (x, Y) {
    if (G.cracksW.length > 50) G.cracksW.shift();
    var pts = [], n = 4 + Math.floor(rnd() * 4), dx = (rnd() - 0.5) * 0.6, yy = Y + 2 + rnd() * 4;
    for (var i = 0; i < n; i++) { pts.push([x, yy]); x += dx + (rnd() - 0.5) * 1.2; yy -= 1.2 + rnd() * 1.4; }
    G.cracksW.push({ p: pts, t: 0 });
  };

  /* ---------- 大きな塊が落ちたとき ---------- */
  var events = {
    impact: function (b, x, z) {
      var cx = (b.x0 + b.x1) / 2;
      FX.bigSplash(b.x0 - 4, b.x1 + 4, z, 1);
      W.addRing(cx, z + 8, 3.2, 34, 12, 30, 70);
      W.addRing(cx, z + 8, 1.2, 14, 8, 16, 40);
      G.shake = 1;
      G.impactT = 0;
      G.bergAt = { x: cx + 4, z: z + 12 };
      var a = A(); if (a) { a.boom(1); a.roar(1); }
    }
  };

  /* ---------- 1コマ ---------- */
  G.update = function (dt) {
    G.t += dt; G.pt += dt; G.idle += dt;
    var a = A();
    if (G.phase === 'load') {
      if (BG.ready && SP.ready) { G.phase = 'intro'; G.pt = 0; G.init(); }
      return;
    }
    if (G.phase === 'intro') {
      G.fog = 1 - U.smooth(G.pt / 3.2);
      if (G.pt > 3.2) { G.phase = 'play'; G.pt = 0; G.fog = 0; }
    }
    var b = G.block();
    if (G.phase === 'play') {
      /* 何もしなくても時間で少しずつ進む（60秒以内に必ず大きな崩落） */
      var auto = U.sstep(9, 36, G.pt);
      G.P = Math.min(1, Math.max(G.Pin, auto));
      b.crack = Math.min(1, G.P * 1.15);
      /* 進むほど割れ目のあたりから小さな氷が落ちる */
      G.blockChipT = (G.blockChipT || 0) - dt;
      if (G.P > 0.2 && G.blockChipT <= 0) {
        G.blockChipT = U.lerp(3.2, 0.7, G.P) * (0.6 + rnd() * 0.8);
        var u = 1 + rnd() * 6;
        FX.chip(b.x0 + u, b.topAt(u) - 2 - rnd() * 20, b.z0 - 0.5, 0.5 + rnd() * 1.8 * G.P);
        if (a) a.crack(0.2 + 0.4 * G.P);
      }
      if (a && rnd() < dt * G.P * 0.6) a.creak(0.4 + 0.6 * G.P);
      if (G.P >= 1) { G.phase = 'calve'; G.pt = 0; b.lean(); if (a) a.groan(1); }
    }
    if (G.phase === 'calve') {
      b.update(dt, events);
      if (b.state === 'creep' && rnd() < dt * 6) FX.dust1(b.x0 + rnd() * 4, b.topAt(2) - rnd() * 30, b.z0 - 1);
      if (b.state === 'creep' && rnd() < dt * 2.5) G.dropChip(b.x0 + 1 + rnd() * 5, b.topAt(3));
      if (b.state === 'fall' && rnd() < dt * 4) FX.chip(b.x0 + rnd() * b.w, rnd() * 20, b.z0 - 2, 0.6 + rnd() * 2);
      if (G.impactT !== undefined) {
        G.impactT += dt;
        if (G.impactT > 2.0 && !G.newBerg) {
          /* 氷山の絵がまだできていなければ、ここで仕上げる */
          if (IB.sprites.later && IB.sprites.later.length) IB.sprites.stepLater(1e5);
          G.newBerg = BE.add(G.bergAt.x, G.bergAt.z);
          FX.bigSplash(G.bergAt.x - 18, G.bergAt.x + 18, G.bergAt.z, 0.35);
          if (a) a.roar(0.5);
        }
        /* 崩れたあとの海にはくだけた氷がたくさん浮かぶ */
        if (G.impactT > 2.5 && G.impactT < 7 && rnd() < dt * 9) {
          var bx = G.bergAt.x + (rnd() - 0.5) * 90, bz = G.bergAt.z + (rnd() - 0.5) * 50;
          W.addBrash(bx, bz, 0.8 + Math.pow(rnd(), 2) * 4);
        }
        if (G.impactT > 11) { G.phase = 'after'; G.pt = 0; }
      }
    }
    if (G.phase === 'after') {
      /* 水の中が見えるところまでカメラが下りていく */
      G.camMode = 'under';
      if (G.pt > 9) { G.phase = 'under'; G.pt = 0; }
    }
    if (G.phase === 'under') {
      if (rnd() < dt * 3 && G.newBerg) {
        var nb = G.newBerg;
        FX.bubble(nb.x + (rnd() - 0.5) * 60, -2 - rnd() * 30, nb.z - 25, 0.03 + rnd() * 0.1);
      }
      if (a && rnd() < dt * 0.8) a.fizz(0.25);
      /* ゆっくり見たあと、しばらく触らなければ霧につつまれて最初から */
      if (G.pt > 30 && G.idle > 10) { G.phase = 'outro'; G.pt = 0; }
    }
    if (G.phase === 'outro') {
      G.fog = U.smooth(G.pt / 2.5);
      if (G.idle < 0.1 && G.pt < 2) { G.phase = 'under'; G.pt = 20; G.fog = 0; }
      else if (G.pt > 2.8) { G.init(); G.round++; G.phase = 'intro'; G.pt = 0; G.fog = 1; }
    }
    /* 揺れ */
    G.shake = Math.max(0, G.shake - dt * 0.35);
    /* 合図（何もしていないとき） */
    G.hintT = (G.phase === 'play' && G.idle > 3.5) ? G.hintT + dt : 0;
    for (var i = G.trail.length - 1; i >= 0; i--) { G.trail[i].a -= dt * 1.6; if (G.trail[i].a <= 0) G.trail.splice(i, 1); }
    for (i = 0; i < G.cracksW.length; i++) G.cracksW[i].t += dt;
    for (i = 0; i < BE.list.length; i++) BE.list[i].update(dt, W.heightAt(BE.list[i].x, BE.list[i].z) * 0.6);
    FX.update(dt);
    W.update(dt);
    G.updateCam(dt);
  };

  /* ---------- カメラ ---------- */
  G.updateCam = function (dt) {
    var tgt = G.camMode === 'under' ? 1 : 0;
    var sp = 1 / 9;
    if (G.camU < tgt) G.camU = Math.min(tgt, G.camU + dt * sp); else if (G.camU > tgt) G.camU = Math.max(tgt, G.camU - dt * sp);
    var u = U.easeInOut(G.camU), b0 = cam.base;
    var nb = G.newBerg;
    var tx = nb ? nb.x : 0, tz = nb ? nb.z - 100 : 60;
    cam.x = U.lerp(b0.x, tx, u);
    cam.z = U.lerp(b0.z, tz, u);
    cam.h = U.lerp(b0.h, 0.0, U.easeInOut(U.sat(G.camU * 1.08)));
    cam.hy = U.lerp(b0.hy, V.H * 0.5, u);
    cam.f = b0.f;
    /* 波が来たら船がゆれる */
    var hh = W.heightAt(cam.x, cam.z + 8);
    cam.h += hh * (1 - u);
    cam.hy -= hh * 0.0;
    G.uw = U.sstep(0.82, 1.0, G.camU);
    /* ゆれ */
    var sh = G.shake * G.shake;
    cam.cx = V.W * 0.5 + sh * 5 * Math.sin(G.t * 37);
    cam.hy += sh * 4 * Math.sin(G.t * 29 + 1) + W.slopeAt(cam.x, cam.z + 10) * 60 * (1 - u);
  };
})(window);
