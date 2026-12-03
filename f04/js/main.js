/* かみなりあめ：段階の進行・入力・描画ループ
   晴れ → 雲が育って空を覆う → 大粒の雨 → 雲の中に電気がたまる → 稲妻 → 雨あがり → …
   触らなくても 60 秒以内に雷雨になる。変化は一度に一つずつ。 */
'use strict';
(function () {
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var W = 0, H = 0, RS = 1;
  var L = G.L = {};
  var PH = { SUNNY: 0, BUILD: 1, DARK: 2, RAIN: 3, STORM: 4, CLEAR: 5 };
  var S = G.S = {
    phase: PH.SUNNY, pt: 0, time: 0, cycle: 0,
    cover: 0, dark: 0, gloom: 0, rain: 0, wet: 0, puddle: 0, charge: 0, wind: 0.12, flash: 0,
    driftX: 0, shiftX: 0, mainK: 1, boost: 0, bolts: 0, stormT: 0, rainbow: 0, calm: 0, surge: 0,
    lastTouch: -99, touchedEver: false, thunderAt: -1, veilCol: [122, 132, 146]
  };
  G.PH = PH;
  var pointers = {}, nDown = 0;
  var rings = [];
  var ready = false;

  function layout() {
    W = window.innerWidth; H = window.innerHeight;
    L.W = W; L.H = H;
    L.yh = H * 0.60; L.skyH = H * 0.66;
    L.fl = Math.max(14, W * 0.019); L.ft = Math.max(14, H * 0.026); L.sill = H * 0.074;
    L.viewB = H - L.sill;
  }

  function build() {
    G.freeCanvases();
    layout();
    canvas.width = Math.round(W * RS); canvas.height = Math.round(H * RS);
    G.clouds.resize(W, L.skyH, 2);
    G.rain.initPuddles(L);
    G.scenery.build(L, RS);
    G.rain.init(L, RS);
    G.lightning.init(L, RS, G.clouds.CW, G.clouds.CH);
    if (G.glass) G.glass.init(L, RS);
    if (G.room) G.room.build(L, RS);
    G.leaf.init(L, RS);
    G.clouds.full = true;
    ready = true;
  }

  // ---- 進行 ----
  function setPhase(p) { S.phase = p; S.pt = 0; }

  function strike(x) {
    if (G.lightning.active) return;
    G.lightning.strike(x, L.H * 0.60);
    S.charge = 0; S.bolts++;
    S.surge = 1;   // 稲妻のあと、ひとしきり雨が強まる（庭を流れる水が増える）
    S.thunderAt = S.time + 1.25 + Math.random() * 0.5;
    if (G.audio) G.audio.zap();
  }

  function update(dt) {
    S.time += dt; S.pt += dt;
    var ph = S.phase, coverT = S.cover, rainT = 0, windT = 0.12;
    if (ph === PH.SUNNY) {
      S.mainK = Math.min(1, S.mainK + dt / 4);
      S.cover = G.approach(S.cover, 0, 1.5, dt);
      if (S.pt > (S.cycle === 0 ? 6 : 10)) setPhase(PH.BUILD);
    } else if (ph === PH.BUILD) {
      S.mainK = Math.min(1, S.mainK + dt / 2);
      var add = dt / 18, b = Math.min(S.boost, dt * 0.30);
      S.boost -= b;
      S.cover = Math.min(1, S.cover + add + b);
      windT = 0.12 + 0.6 * S.cover;
      if (S.cover >= 1) { S.boost = 0; setPhase(PH.DARK); }
    } else if (ph === PH.DARK) {
      windT = 0.78;
      if (S.pt > 2.6) setPhase(PH.RAIN);
    } else if (ph === PH.RAIN) {
      windT = 0.8;
      rainT = S.pt < 2.6 ? 0.07 : G.lerp(0.07, 1, G.smooth(2.6, 7.0, S.pt));
      if (S.pt > 10) { setPhase(PH.STORM); S.stormT = 0; S.bolts = 0; S.charge = 0; S.calm = 0; }
    } else if (ph === PH.STORM) {
      S.stormT += dt;
      windT = 0.78 + 0.2 * G.noise1(S.time * 0.3);
      rainT = (0.9 + 0.1 * G.noise1(S.time * 0.23 + 9)) * G.garden.rainK + 0.14 * S.surge;
      if (G.lightning.active) S.calm = 0;
      else {
        S.calm += dt;
        var auto = dt / 9.5;
        S.charge += auto; S.autoAcc = (S.autoAcc || 0) + auto;
        if (S.autoAcc > 0.09) { G.lightning.addCharge(null, null, S.autoAcc, false); S.autoAcc = 0; }
        if (nDown > 0) { // 押しつづけてもたまる
          for (var id in pointers) {
            var p = pointers[id], amt = dt * 0.36;
            S.charge += amt; G.lightning.addCharge(p.x, p.y, amt, false);
            S.lastX = p.x;
          }
        }
        // どんなに速くさわっても、電気がたまっていくようすが見えてから光る（続けざまに光らせない）
        var cap = 0.15 + S.calm * 0.42;
        if (S.charge > cap) S.charge = cap;
        if (S.charge >= 1) strike(S.lastX);
        else if ((S.bolts >= 6 && S.stormT > 70) || S.stormT > 130) { G.lightning.clearCharge(); setPhase(PH.CLEAR); S.charge = 0; }
      }
    } else if (ph === PH.CLEAR) {
      rainT = 1 - G.smooth(0, 7, S.pt);
      windT = G.lerp(0.7, 0.2, G.smooth(0, 12, S.pt));
      var u = G.smooth(3, 33, S.pt);
      // 雲が切れて動きだす → 日がさす → 虹。雲が画面の外へ出たあとで、残りの雲も白くもどる
      S.cover = G.lerp(1, 0.56, G.smooth(2.5, 15, S.pt)) - 0.31 * G.smooth(23, 34, S.pt);
      S.shiftX = W * 1.6 * u * u;
      S.rainbow = G.smooth(11, 17, S.pt) * (1 - G.smooth(27, 34, S.pt));
      S.clearSun = G.smooth(7, 16, S.pt);
      if (S.pt > 35) { S.cycle++; S.cover = 0; S.shiftX = 0; S.mainK = 0; S.rainbow = 0; setPhase(PH.SUNNY); G.garden.plan(S.cycle); }
    }
    S.surge = G.approach(S.surge, 0, 0.45, dt);
    S.rain = G.approach(S.rain, rainT, 1.6, dt);
    if (S.rain < 0.003 && rainT === 0) S.rain = 0;
    S.wind = G.approach(S.wind, windT, 0.8, dt);
    S.dark = G.smooth(0.25, 0.95, S.cover);
    S.skyA = G.clamp01(S.gloom * 0.9 + S.rain * 0.1);
    var gl = G.smooth(0.40, 0.94, S.cover);
    if (ph === PH.CLEAR) gl = Math.min(gl, 1 - S.clearSun);
    S.gloom = G.approach(S.gloom, gl, 2.5, dt);
    S.driftX += dt * (9 + 26 * S.wind);
    // 地面
    if (S.rain > 0.01) {
      S.wet = Math.min(1, S.wet + S.rain * 0.32 * dt + 0.012 * dt);
      S.puddle = Math.min(1, S.puddle + S.rain * 0.085 * dt);
    } else {
      S.wet = Math.max(0, S.wet - 0.024 * dt * (1 - S.gloom));
      S.puddle = Math.max(0, S.puddle - 0.004 * dt * (1 - S.gloom));
    }
    G.garden.update(dt, S);
    G.leaf.update(dt, S);
    G.rain.update(dt, S);
    G.lightning.update(dt, S);
    S.flash = G.lightning.flash;
    if (S.thunderAt > 0 && S.time >= S.thunderAt) { S.thunderAt = -1; if (G.audio) G.audio.thunder(); if (G.room) G.room.startle(); }
    if (G.glass) G.glass.update(dt, S);
    if (G.room) G.room.update(dt, S);
    if (G.audio) G.audio.update(dt, S);
    for (var i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.6) rings.splice(i, 1); }
    // 指を離した合図が届かなかったとき（システムの操作に取られた等）のために、古い押しっぱなしは忘れる
    if (nDown > 0) for (var pid in pointers) if (S.time - pointers[pid].d > 12) { delete pointers[pid]; nDown = Math.max(0, nDown - 1); }
    updateHint(dt);
  }

  // ---- 入力 ----
  function touch(x, y, tap) {
    S.touchedEver = true; S.lastTouch = S.time; S.lastX = x;
    if (tap) { rings.push({ x: x, y: y, t: 0 }); G.leaf.poke(x, y); }
    var ph = S.phase;
    if (ph === PH.SUNNY) { if (S.mainK > 0.6) { setPhase(PH.BUILD); S.boost += 0.05; } if (tap && G.audio) G.audio.puff(0); }
    else if (ph === PH.BUILD) { S.boost += tap ? 0.05 : 0.012; if (tap && G.audio) G.audio.puff(S.cover); }
    else if (ph === PH.DARK) { if (tap) S.pt += 0.5; }
    else if (ph === PH.RAIN) { if (tap) { S.pt += 0.3; if (G.audio) G.audio.plink(); } }
    else if (ph === PH.STORM) {
      if (!G.lightning.active) {
        var amt = tap ? 0.13 : 0.03;
        S.charge += amt; G.lightning.addCharge(x, y, amt, tap);
        if (tap && G.audio) G.audio.spark(S.charge);
      }
    } else if (tap && G.audio) G.audio.plink();
  }
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function onDown(e) {
    e.preventDefault();
    if (G.audio) G.audio.unlock();
    var p = pos(e);
    if (!pointers[e.pointerId]) nDown++;
    pointers[e.pointerId] = { x: p.x, y: p.y, t: S.time, d: S.time, wx: p.x, wy: p.y };
    if (G.glass) G.glass.wipe(p.x, p.y, p.x, p.y, 0.8);
    touch(p.x, p.y, true);
  }
  function onMove(e) {
    var q = pointers[e.pointerId]; if (!q) return;
    e.preventDefault();
    var p = pos(e), dx = p.x - q.x, dy = p.y - q.y;
    // 窓をぬぐう（指の通ったところすべて）
    if (G.glass) { G.glass.wipe(q.wx, q.wy, p.x, p.y); if (G.glass.fogA > 0.12 && Math.hypot(p.x - q.wx, p.y - q.wy) > 6) S.wipedC = S.cycle; }
    q.wx = p.x; q.wy = p.y;
    if (dx * dx + dy * dy > 900 && S.time - q.t > 0.09) { q.x = p.x; q.y = p.y; q.t = S.time; touch(p.x, p.y, false); }
  }
  function onUp(e) { if (pointers[e.pointerId]) { delete pointers[e.pointerId]; nDown = Math.max(0, nDown - 1); } if (G.audio) G.audio.unlock(); }
  function dropPointers() { pointers = {}; nDown = 0; }
  window.addEventListener('blur', dropPointers);
  canvas.addEventListener('pointerdown', onDown, { passive: false });
  canvas.addEventListener('pointermove', onMove, { passive: false });
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onUp);
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); if (n === 'touchend' && G.audio) G.audio.unlock(); }, { passive: false });
  });

  // ---- 描画 ----
  var envR = { reflect: null };
  function reflectFn(c, bx, by, bw, bh) {
    if (S.rainbow > 0.004) drawRainbow(c, bx, by, bw, bh);   // 雨あがり：水たまりに虹が映る
    if (G.lightning.glowOn || G.lightning.active) { G.lightning.drawGlow(c, 0.8); G.lightning.drawBolt(c, 0.75); }
  }

  function render() {
    var sa = S.gloom;   // 景色の「雷雨版」の濃さ
    ctx.setTransform(RS, 0, 0, RS, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // 空と雲（空の色は雲バッファに焼きこんである）
    var cl = G.clouds;
    ctx.drawImage(cl.canvas, 0, 0, cl.CW, cl.CH, 0, 0, W, L.skyH);
    // 虹（雨あがり、去っていく雲を背に）
    if (S.rainbow > 0.004) drawRainbow(ctx, 0, 0, W, L.skyH);
    // 雲の中の光と稲妻
    G.lightning.composeGlow(cl.glowMask);
    G.lightning.drawGlow(ctx);
    G.lightning.drawBolt(ctx);
    // 遠景・雨のけむり
    G.scenery.drawFar(ctx, L, sa);
    G.rain.drawVeil(ctx, S);
    // 庭
    G.scenery.drawNear(ctx, L, sa);
    G.rain.drawWet(ctx, S);
    G.garden.drawStreams(ctx, S);
    envR.cloudCanvas = cl.canvas; envR.reflect = G.lightning.glowOn || G.lightning.active || S.rainbow > 0.004 ? reflectFn : null;
    G.rain.drawPuddles(ctx, S, envR);
    G.leaf.draw(ctx, S);
    if (S.flash > 0.01 && S.wet > 0.05) { // ぬれた地面が稲妻の光を返す
      var bx = G.lightning.boltEndX || W / 2;
      var fg = ctx.createRadialGradient(bx, L.H * 0.672, 0, bx, L.H * 0.672, W * 0.5);
      fg.addColorStop(0, 'rgba(190,205,255,' + (0.20 * S.flash * S.wet).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(190,205,255,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = fg; ctx.fillRect(0, L.H * 0.672, W, L.H * 0.33); ctx.globalCompositeOperation = 'source-over';
    }
    G.rain.drawSplashes(ctx, S);
    G.rain.drawStreaks(ctx, 0, S);
    G.scenery.drawTree(ctx, L, S.time, S.wind, sa);
    G.scenery.drawFlowers(ctx, L, S.time, S.wind, S.rain, sa);
    G.rain.drawStreaks(ctx, 1, S);
    G.rain.drawStreaks(ctx, 2, S);
    G.rain.drawSillSplashes(ctx, S);
    if (S.flash > 0.01) { // 稲妻のやわらかい照り返し（全体をほんの少しだけ）
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(150,168,230,' + (0.10 * S.flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    }
    if (G.glass) G.glass.draw(ctx, S);
    if (G.room) G.room.draw(ctx, S);
    drawRings();
    drawHint();
  }

  var rainbowGrad = null, rbKey = '';
  function drawRainbow(c, bx, by, bw, bh) {
    var cx = W * 0.60, cy = H * 0.86, r1 = W * 0.50, r0 = r1 * 0.905;
    var key = W + 'x' + H;
    if (rbKey !== key) {
      rainbowGrad = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
      var cs = ['rgba(150,90,220,0)', 'rgba(140,90,225,0.75)', 'rgba(70,120,235,0.85)', 'rgba(70,200,150,0.85)', 'rgba(240,235,90,0.9)', 'rgba(250,160,60,0.9)', 'rgba(240,80,70,0.8)', 'rgba(240,80,70,0)'];
      for (var i = 0; i < cs.length; i++) rainbowGrad.addColorStop(i / (cs.length - 1), cs[i]);
      rbKey = key;
    }
    c.globalCompositeOperation = 'screen'; c.globalAlpha = S.rainbow * 0.5;
    c.fillStyle = rainbowGrad; c.fillRect(bx, by, bw, bh);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  function drawRings() {
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i], u = r.t / 0.6, e = 1 - (1 - u) * (1 - u);
      ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - u) * 0.45).toFixed(3) + ')';
      ctx.lineWidth = 3 * (1 - u) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, 18 + 46 * e, 0, 6.2832); ctx.stroke();
    }
  }

  // 文字のかわりの合図（さわってね）
  var hintA = 0, hintX = 0, hintY = 0, hintWipe = false, wipeX = -1;
  function updateHint(dt) {
    var want = 0, wantWipe = false;
    // 窓がくもってきたら：葉っぱの前の窓をぬぐってみせる手（ほんとうに少しぬぐう）
    if ((S.phase === PH.RAIN && S.pt > 3.5 || S.phase === PH.STORM && S.stormT < 9) && S.wipedC !== S.cycle && G.glass && G.glass.fogA > 0.10 && S.time - S.lastTouch > 3) wantWipe = true;
    if (wantWipe) { want = 1; hintX = G.approach(hintX, G.leaf.x, 3, dt); hintY = G.approach(hintY, G.leaf.y + 16, 3, dt); }
    else if (S.phase === PH.SUNNY || (S.phase === PH.BUILD && S.cover < 0.3)) {
      if (!S.touchedEver && S.time > 2.2 && S.mainK > 0.85) { want = 1; hintX = W * 0.47; hintY = H * 0.415; }
    } else if (S.phase === PH.STORM && !G.lightning.active && S.time - S.lastTouch > 7 && S.stormT > 1.5) { want = 1; hintX = W * 0.52; hintY = H * 0.24; }
    if (wantWipe !== hintWipe) { if (hintA < 0.05) { hintWipe = wantWipe; wipeX = -1; if (wantWipe) { hintX = G.leaf.x; hintY = G.leaf.y + 16; } } else want = 0; }
    hintA = G.approach(hintA, want, want ? 2.5 : 7, dt);
    if (hintWipe && hintA > 0.4) {
      var hx = hintX + Math.sin(S.time * 2.4) * 58 * Math.min(W, H) / 1024;
      if (wipeX >= 0) G.glass.wipe(wipeX, hintY, hx, hintY, 0.22);
      wipeX = hx;
    }
  }
  function drawHint() {
    if (!G.room) return;
    if (hintWipe) G.room.drawHint(ctx, hintX + Math.sin(S.time * 2.4) * 58 * Math.min(W, H) / 1024, hintY, hintA, S.time, true);
    else G.room.drawHint(ctx, hintX, hintY, hintA, S.time);
  }

  // ---- ループ ----
  var last = 0, acc = [], slowT = 0, downgrades = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!ready || document.hidden || G.debug.paused) { last = ts; return; }
    var real = (ts - last) / 1000; last = ts;
    if (real <= 0) return;
    var dt = Math.min(real, 0.1);
    update(dt);
    G.clouds.update(S);
    render();
    // 重いときは内部解像度を下げる
    if (real < 0.5) {
      acc.push(real); if (acc.length > 90) acc.shift();
      if (acc.length === 90 && S.time > 4) {
        var sum = 0; for (var i = 0; i < 90; i++) sum += acc[i];
        if (sum / 90 > 0.024 && RS > 1 && downgrades < 2) { RS = Math.max(1, RS - 0.25); downgrades++; acc = []; build(); }
      }
    }
  }

  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(function () { if (window.innerWidth !== W || window.innerHeight !== H) build(); }, 180); });
  document.addEventListener('visibilitychange', function () { dropPointers(); if (G.audio) G.audio.visible(!document.hidden); });

  RS = Math.min(window.devicePixelRatio || 1, 1.5);
  var qs = /[?&]rs=([\d.]+)/.exec(location.search); if (qs) RS = parseFloat(qs[1]);
  build();
  G.garden.plan(0);
  requestAnimationFrame(function (ts) { last = ts; requestAnimationFrame(frame); });

  // 確認用
  G.debug = {
    skip: function (sec) { var n = Math.round(sec * 30); for (var i = 0; i < n; i++) { update(1 / 30); if (i % 3 === 0) G.clouds.update(S); } G.clouds.full = true; G.clouds.update(S); render(); },
    tap: function (x, y) { touch(x, y, true); },
    render: function () { G.clouds.full = true; G.clouds.update(S); render(); },
    strike: function (x) { strike(x); },
    _update: function (dt) { update(dt); }, _render: function () { render(); }
  };
})();
