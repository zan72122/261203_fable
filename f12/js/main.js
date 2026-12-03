/* パラバルーン — 進行・入力・メインループ */
(function (g) {
  'use strict';
  var PB = g.PB, W = PB.W, cam = PB.cam;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

  var cloth = new PB.Cloth(W.Rc);
  var ren = new PB.ClothRenderer(cloth);
  var kids = new PB.Kids(W.kids, ren);
  var Chore = PB.Chore;
  var ctrl = { rimR: cloth.rimR, rimZ: cloth.rimZ, Pext: 0, cGap: 0.35, cLeak: 0.35, Pkeep: 0 };

  /* 進行：play（予兆→波の手番をくり返す）→ lift（みんなで持ち上げ）→ seal（縁を押さえて空気を閉じこめる）
   *       → show（巨大ドーム）→ reset（余韻：低く持ったまま下がり、空気がぬけて平らにもどる）→ 次の回の play */
  var G = PB.game = {
    mode: 'play', modeT: 0, time: 0, A: 0, zT: W.zHold, rimZ: W.zHold,
    pointers: 0, trig: 0, trigNew: false, tapTh: 0, byTap: false, idle: 0, everTap: false, hintWant: 0,
    giant: false, everGiant: false, firstGiantAt: -1, giants: 0, roundStart: 0, fullT: 0, zoom: 1, px: 0, py: 0,
    excite: 0, cheer: 0, gustT: 2, rimSpeed: 0, thumped: false, giantTimes: []
  };

  function setMode(m) {
    G.mode = m; G.modeT = 0;
    var Au = PB.Audio;
    if (m === 'lift') { Au.event(G.byTap ? 'lift' : 'whistle'); if (!G.byTap) Au.event('lift'); }
    else if (m === 'show') Au.event('giant');
    else if (m === 'reset') Au.event('reset');
  }

  /* 最後の手番「みんなで」が始まったら、ここへ */
  Chore.init(kids, ren, {
    climax: function (byTap, th) {
      G.byTap = byTap;
      kids.setOriginAngle(byTap ? th : PB.sectAngle(0));
      kids.spread = 0.14;                       // ほとんど一斉に
      ren.clearWaves();
      setMode('lift');
    }
  });
  Chore.startRound();

  /* 1コマぶんの進行（dt は固定 1/60） */
  function tick(dt) {
    G.time += dt; G.modeT += dt; G.idle += dt;
    if (G.trig > 0) G.trig -= dt;
    if (G.pointers > 0 && G.trig < 0.12) G.trig = 0.12;   // おしっぱなしでも合図になる

    ctrl.cGap = 0.35; ctrl.cLeak = 0.35; ctrl.Pext = 0; ctrl.Pkeep = 0;
    switch (G.mode) {
      case 'play': {
        G.zT = W.zHold;
        /* 持ち上げた所から布の下へ少し空気が入り、布全体がふわっと息をする */
        var upN = 0, gi;
        for (gi = 0; gi < 8; gi++) if (Chore.up[gi] > 0) upN++;
        ctrl.Pext = Math.min(3.2, upN * 0.9);
        Chore.update(dt, G);
        break;
      }
      case 'lift':
        /* 一度始まったら、さわり続けなくても最後まで持ち上げる */
        G.zT = W.zUp; ctrl.Pext = 12;
        G.A = Math.min(1, G.A + dt / 3.2 * PB.smooth(0.5, 1.2, G.rimZ));
        G.thumped = false;
        if (G.A >= 1) {
          G.fullT += dt;
          if (cloth.P > 7.5 || G.fullT > 1.2) { G.giant = true; setMode('seal'); }
        }
        break;
      case 'seal':
        G.zT = W.zDown; ctrl.Pext = 14; ctrl.Pkeep = 11; G.fullT = 0;
        if (!G.thumped && G.rimZ < 0.16) { G.thumped = true; PB.Audio.event('thump'); PB.Fx.burstDust(kids.meanR, 26, 1); }
        if (G.rimZ < 0.1 && G.modeT > 0.5) {
          setMode('show'); G.everGiant = true; G.giants++;
          G.giantTimes.push(+(G.time - G.roundStart).toFixed(1));
          if (G.firstGiantAt < 0) G.firstGiantAt = G.time;
        }
        break;
      case 'show':
        G.zT = W.zDown; ctrl.Pkeep = 11;
        if (G.modeT > 10) setMode('reset');
        break;
      case 'reset':
        /* 余韻：みんなで布を低く持ったまま少しずつ下がる。すきまと布から空気がぬけていく */
        if (G.modeT < 4.8) {
          G.zT = W.zLow; G.A = Math.max(0, G.A - dt / 4.6); ctrl.cLeak = 2.6;
        } else { G.zT = W.zHold; ctrl.cLeak = 30; G.A = 0; }
        if ((G.modeT > 6.5 && cloth.dome < 0.15) || G.modeT > 12) {
          G.A = 0; G.giant = false; kids.spread = 0.34;
          G.roundStart = G.time; Chore.startRound(); setMode('play');
        }
        break;
    }
    /* 子どもたちの手が布の縁を動かす */
    var rT = W.Rc * PB.lerp(W.rFlat, W.rDome, PB.ease(G.A));
    kids.update(dt, G.zT, rT, G.time, G.mode === 'play');
    ren.stepWaves(dt);
    G.rimSpeed = (kids.meanZ - G.rimZ) / dt;
    G.rimZ = kids.meanZ;
    ctrl.rimZ = kids.meanZ; ctrl.rimR = kids.meanR;
    cloth.step(dt, ctrl);
    var ex = (G.mode === 'lift') ? 1 : 0, ch = (G.mode === 'show' && G.modeT < 6) ? 1 : 0;
    G.excite += (ex - G.excite) * (1 - Math.exp(-dt * 4));
    G.cheer += (ch - G.cheer) * (1 - Math.exp(-dt * 3));
    /* そよ風：ふくらんだ布はいつも少しゆれている */
    G.gustT -= dt;
    if (G.gustT <= 0) {
      G.gustT = 1.6 + Math.random() * 2.6;
      if (cloth.apex > 1.0) { var ga = Math.random() * 6.283; cloth.poke(Math.cos(ga), Math.sin(ga) * 0.5, 0.35 + Math.random() * 0.3); }
    }
    /* さわってね の手：予兆が出ているのに、しばらくだれもさわらないとき */
    G.hintWant = (G.mode === 'play' && Chore.phase === 'omen' && Chore.phT > 1.0 && G.pointers === 0 &&
                  G.idle > (G.everTap ? 12 : 1.0)) ? 1 : 0;
    PB.Fx.update(dt, cloth, G);
    PB.Audio.update(dt, cloth, G);
    var zt = 1 + 0.32 * PB.ease(cloth.apex / 5.4);
    G.zoom += (zt - G.zoom) * (1 - Math.exp(-dt * 1.6));
  }

  /* ---- 画面 ---- */
  var VW = 0, VH = 0, PR = 1, quality = 1, slowN = 0, settle = 120;
  function resize() {
    VW = Math.max(320, window.innerWidth); VH = Math.max(240, window.innerHeight);
    PR = Math.min(window.devicePixelRatio || 1, 2);
    var maxPx = 3.7e6;
    if (VW * VH * PR * PR > maxPx) PR = Math.sqrt(maxPx / (VW * VH));
    PR = Math.max(1, PR * quality); settle = 120;
    canvas.width = Math.round(VW * PR); canvas.height = Math.round(VH * PR);
    cam.setup(VW, VH);
    if (PB.Scene) PB.Scene.build(VW, VH, PR);
  }

  var o3 = [0, 0, 0];
  function render() {
    ctx.setTransform(PR, 0, 0, PR, 0, 0);
    /* ドームがふくらむにつれて、ほんの少しだけ寄る */
    cam.project(0, 0, 1.6, o3);
    var z = G.zoom, pxv = o3[0], pyv = o3[1];
    ctx.setTransform(PR * z, 0, 0, PR * z, PR * (pxv - pxv * z), PR * (pyv - pyv * z));
    if (PB.Scene) PB.Scene.draw(ctx, G.time);
    else {
      var sky = ctx.createLinearGradient(0, 0, 0, cam.horizon);
      sky.addColorStop(0, '#4a97e2'); sky.addColorStop(1, '#cfe7f8');
      ctx.fillStyle = sky; ctx.fillRect(-50, -50, VW + 100, cam.horizon + 50);
      ctx.fillStyle = '#dcc7a2'; ctx.fillRect(-50, cam.horizon, VW + 100, VH - cam.horizon + 50);
    }
    ren.update(G.time);
    kids.pose(G.time, G);
    ren.drawShadow(ctx);
    ren.drawContact(ctx);
    kids.drawShadows(ctx);
    var Fx = PB.Fx;
    Fx.drawLeaves(ctx, true); Fx.drawDust(ctx, true); Fx.drawStreaks(ctx, true);
    kids.draw(ctx, true, G);
    ren.draw(ctx);
    Fx.drawGlints(ctx, ren);
    Fx.drawStreaks(ctx, false);
    kids.draw(ctx, false, G);
    Fx.drawLeaves(ctx, false); Fx.drawDust(ctx, false);
    Fx.drawStars(ctx);
    ctx.setTransform(PR, 0, 0, PR, 0, 0);
    Fx.drawTouches(ctx);
    Fx.drawHint(ctx, VW, VH);
    if (G.time < 0.9) {                     // はじまりは、ふわっと明るく
      ctx.fillStyle = 'rgba(255,255,255,' + (1 - PB.ease(G.time / 0.9)).toFixed(3) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }
  }

  var last = 0, acc = 0, STEP = 1 / 60, emaDt = STEP, qStage = 0, qRef = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = (now - last) / 1000; last = now;
    /* 重い端末では解像度を下げて、なめらかさを優先する。
       下げても速くならないとき（省電力で30fpsに固定されている等）は元の解像度に戻す */
    if (settle > 0) settle--;
    else if (dt < 0.2 && qStage < 2) {
      emaDt += (dt - emaDt) * 0.05;
      if (dt > 0.024) slowN++; else if (slowN > 0) slowN -= 0.25;
      if (slowN > 45) {
        slowN = 0;
        if (qStage === 0) { qRef = emaDt; quality = 0.72; qStage = 1; }
        else { quality = emaDt > qRef * 0.9 ? 1 : 0.6; qStage = 2; }
        resize();
      }
    }
    if (dt > 0.1) dt = 0.1;
    /* 画面の更新間隔のわずかなゆらぎで、コマが飛んだり重なったりしないようにそろえる */
    if (Math.abs(dt - STEP) < 0.0025) dt = STEP;
    else if (Math.abs(dt - STEP * 0.5) < 0.0015) dt = STEP * 0.5;
    else if (Math.abs(dt - STEP * 2) < 0.003) dt = STEP * 2;
    acc += dt;
    var stepped = false, n = 0;
    while (acc >= STEP - 0.0005 && n < 3) { tick(STEP); acc -= STEP; stepped = true; n++; }
    if (n === 3 || acc < 0) acc = 0;
    if (stepped) render();
  }

  /* 画面の点 → 地面の上の向き（布の中心から見た角度）。地平線より上なら、いちばん奥とみなす */
  function groundAngle(px, py) {
    cam.project(0, 0, 1.6, o3);
    var z = G.zoom, sx = o3[0] + (px - o3[0]) / z, sy = o3[1] + (py - o3[1]) / z;
    var a = (sx - cam.cx) / cam.f, b = (cam.cy - sy) / cam.f, cp = cam.cp, sp = cam.sp, H = cam.H;
    var den = b * cp - sp, dy;
    dy = den < -0.02 ? -H * (cp + b * sp) / den : 40;
    if (dy > 40) dy = 40;
    var d = dy * cp + H * sp, x = a * d, y = dy - cam.D;
    return Math.atan2(y, x);
  }

  /* ---- 入力：画面のどこをさわっても「せーの」の合図になる ---- */
  var active = {};
  function down(e) {
    e.preventDefault();
    if (active[e.pointerId]) return;
    active[e.pointerId] = 1; G.pointers++;
    G.idle = 0; G.px = e.clientX; G.py = e.clientY; G.everTap = true;
    G.trig = 1.0; G.trigNew = true; G.tapTh = groundAngle(e.clientX, e.clientY);
    if (PB.Audio) PB.Audio.unlock();
    PB.Fx.touch(e.clientX, e.clientY);
    if (G.mode === 'show' || G.mode === 'seal') {
      cloth.poke((e.clientX / VW - 0.5) * -2, 0.6, 1.4);
      PB.Audio.event('poke', e.clientX / VW);
    }
  }
  function up(e) {
    if (PB.Audio) PB.Audio.unlock();
    if (!active[e.pointerId]) return;
    delete active[e.pointerId]; G.pointers = Math.max(0, G.pointers - 1);
  }
  canvas.addEventListener('pointerdown', down, { passive: false });
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  window.addEventListener('blur', function () { active = {}; G.pointers = 0; });
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });
  ['touchend', 'click'].forEach(function (n) {
    window.addEventListener(n, function () { if (PB.Audio) PB.Audio.unlock(); }, true);
  });
  document.addEventListener('visibilitychange', function () {
    active = {}; G.pointers = 0; last = 0; acc = 0;
    if (PB.Audio) PB.Audio.pause(document.hidden);
  });
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 250); });

  /* 検証用 */
  PB.debug = {
    advance: function (sec) { var n = Math.round(sec * 60); for (var i = 0; i < n; i++) tick(STEP); render(); },
    step: function () { tick(STEP); },
    /* th: さわった向き（省略時は画面の点 px,py から） */
    press: function (th, px, py) {
      G.pointers = 1; G.trig = 1.0; G.trigNew = true; G.idle = 0; G.everTap = true;
      G.tapTh = th != null ? th : groundAngle(px, py);
    },
    tap: function (th) { this.press(th); G.pointers = 0; },
    release: function () { G.pointers = 0; },
    groundAngle: groundAngle,
    cloth: cloth, ren: ren, kids: kids, render: render, chore: Chore
  };

  resize();
  requestAnimationFrame(frame);
})(window);
