/* 火山の噴火 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  var G = VO.game, LV = VO.lava, SM = VO.smoke, BG = VO.bg, cam = VO.cam;
  var params = (g.location && g.location.search) || '';
  function prm(name, def) { var m = new RegExp('[?&]' + name + '=([^&]*)').exec(params); return m ? m[1] : def; }
  var speed = parseFloat(prm('speed', '1')) || 1;
  var MAXPIX = 3.4e6;

  var W = 0, H = 0, dpr = 1, quality = 1, bgQ = 1;
  var stage = 'terrain', fade = 1, startT = 0;
  VO.stage = 0; VO.timing = {};
  var tStart = g.performance.now();

  function measure() {
    W = g.innerWidth || 1366; H = g.innerHeight || 1024;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(MAXPIX / (W * H));
    bgQ = Math.max(0.75, Math.min(d, lim));
    dpr = Math.max(0.6, bgQ * quality);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  }
  measure();

  /* ---------- 時間帯のまぜ具合 ---------- */
  var VP = {
    day: { tint8: [255, 255, 255], tintA: 0, lt: [1, 1, 1], exp: 1.0, emit: 0.6, glow: 0.15, bombA: 0.75, glowK: 0.1, dayLight: 1 },
    dusk: { tint8: [255, 160, 125], tintA: 0.45, lt: [1.25, 0.85, 0.7], exp: 1.15, emit: 0.8, glow: 0.75, bombA: 0.95, glowK: 0.65, dayLight: 0.5 },
    night: { tint8: [34, 42, 70], tintA: 0.85, lt: [0.75, 0.85, 1.25], exp: 1.6, emit: 1.0, glow: 1.15, bombA: 1, glowK: 1, dayLight: 0 },
    dawn: { tint8: [255, 200, 185], tintA: 0.3, lt: [1.15, 0.95, 0.95], exp: 1.1, emit: 0.65, glow: 0.55, bombA: 0.85, glowK: 0.5, dayLight: 0.6 }
  };
  var envO = { w: [1, 0, 0, 0], tint8: [0, 0, 0], tintA: 0, tint: [1, 1, 1], exp: 1, emit: 0.5, glow: 0.4, bombA: 0.8, glowK: 0.3, dayLight: 1,
    fogK: 1 / 40000, haze: [0.6, 0.7, 0.8], lights: [], idx: 0, f: 0 };
  function envAt(clock) {
    var c = ((clock % 4) + 4) % 4, i = Math.floor(c), f = c - i, j = (i + 1) % 4;
    var w = envO.w; w[0] = w[1] = w[2] = w[3] = 0; w[i] += 1 - f; w[j] += f;
    envO.idx = i; envO.f = f;
    var keys = ['tintA', 'exp', 'emit', 'glow', 'bombA', 'glowK', 'dayLight'], k, n;
    for (k = 0; k < keys.length; k++) envO[keys[k]] = 0;
    for (n = 0; n < 3; n++) { envO.tint8[n] = 0; envO.tint[n] = 0; envO.haze[n] = 0; }
    envO.fogK = 0;
    for (var q = 0; q < 4; q++) {
      if (w[q] <= 0) continue;
      var P = VP[VO.VNAMES[q]], V = VO.VARS[VO.VNAMES[q]];
      for (k = 0; k < keys.length; k++) envO[keys[k]] += P[keys[k]] * w[q];
      for (n = 0; n < 3; n++) { envO.tint8[n] += P.tint8[n] * w[q]; envO.tint[n] += P.lt[n] * w[q]; envO.haze[n] += V.hz0[n] * w[q]; }
      envO.fogK += V.fogK * w[q];
    }
    return envO;
  }

  /* ---------- 描画 ---------- */
  var glow2, glow2x, ZOOM = 1.014;
  var view = { x: 0, y: 0, w: 0, h: 0 };
  function render(env) {
    var z = ZOOM, ox = (W - W * z) / 2 + G.shakeX, oy = (H - H * z) / 2 + G.shakeY;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    /* 背景（2枚を重ねて時間帯を切りかえ） */
    var names = VO.VNAMES, a = names[env.idx], b = names[(env.idx + 1) % 4];
    var ca = BG.ready[a] ? BG.cv[a] : BG.cv.day;
    ctx.globalAlpha = 1;
    ctx.drawImage(ca, 0, 0, W, H);
    if (env.f > 0.002 && BG.ready[b]) { ctx.globalAlpha = env.f; ctx.drawImage(BG.cv[b], 0, 0, W, H); ctx.globalAlpha = 1; }
    G.drawCracks(ctx, env);
    /* 溶岩 */
    if (LV.rockBox) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(LV.cv, 0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(LV.glowCv, 0, 0, W, H);
      if (!glow2) { glow2 = U.makeCanvas(Math.ceil(LV.glowCv.width / 4), Math.ceil(LV.glowCv.height / 4)); glow2x = glow2.getContext('2d'); }
      glow2x.globalCompositeOperation = 'copy';
      glow2x.drawImage(LV.glowCv, 0, 0, glow2.width, glow2.height);
      ctx.globalAlpha = Math.min(1, env.glow * 0.9);
      ctx.drawImage(glow2, 0, 0, W, H);
      ctx.drawImage(glow2, 0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    /* 火口の上の明かり（夜ほど目立つ） */
    if (G.state === 'erupt' && G.intensity > 0.05) {
      var P = {}; cam.P(0, VO.terrain.RIM_H + 60, 0, P);
      var R = 260 * P.s * (0.8 + G.intensity * 0.4);
      var al = env.glowK * 0.45 * Math.min(1, G.intensity) * (0.9 + 0.1 * Math.sin(G.time * 13));
      var gr = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, R);
      gr.addColorStop(0, 'rgba(255,170,80,' + al.toFixed(3) + ')');
      gr.addColorStop(0.35, 'rgba(255,110,40,' + (al * 0.45).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gr; ctx.fillRect(P.x - R, P.y - R, R * 2, R * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    view.x = 0; view.y = 0; view.w = W; view.h = H;
    SM.draw(ctx, env, view);
    SM.drawBombs(ctx, env);
    G.drawBirds(ctx, 1 - env.dayLight);
    G.drawHint(ctx);
    if (G.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,170,90,' + (G.flash * 0.35).toFixed(3) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function drawLoading(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#5f86bd'); gr.addColorStop(0.6, '#a9c0dc'); gr.addColorStop(1, '#6f8fae');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    /* やまの形がふんわり息をする */
    var a = 0.25 + 0.15 * Math.sin(t * 3);
    ctx.fillStyle = 'rgba(60,80,90,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(W * 0.5 - 90, H * 0.6); ctx.lineTo(W * 0.5 - 12, H * 0.6 - 70); ctx.lineTo(W * 0.5 + 12, H * 0.6 - 70); ctx.lineTo(W * 0.5 + 90, H * 0.6); ctx.closePath(); ctx.fill();
  }

  /* ---------- 入力 ---------- */
  function pos(e) {
    var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var z = ZOOM; return { x: (x - (W - W * z) / 2) / z, y: (y - (H - H * z) / 2) / z };
  }
  var downs = {};
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault(); VO.audio.unlock();
    var p = pos(e); downs[e.pointerId] = true;
    G.touch(e.pointerId, p.x, p.y, 'down');
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (!downs[e.pointerId]) return;
    var p = pos(e); G.touch(e.pointerId, p.x, p.y, 'move');
  });
  function up(e) { VO.audio.unlock(); if (downs[e.pointerId]) { delete downs[e.pointerId]; G.touch(e.pointerId, 0, 0, 'up'); } }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  document.addEventListener('touchend', function () { VO.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });
  document.addEventListener('visibilitychange', function () { VO.audio.pause(document.hidden); last = 0; });

  /* ---------- 画面サイズが変わったら作り直す ---------- */
  var resizeT = 0, needRebuild = false;
  g.addEventListener('resize', function () { resizeT = 0.4; });
  /* その時刻を描くのに要る背景がそろっているか */
  function bgReadyFor(clock) {
    var c = ((clock % 4) + 4) % 4, i = Math.floor(c), f = c - i, n = VO.VNAMES;
    return !!BG.ready[n[i]] && (f < 0.002 || !!BG.ready[n[(i + 1) % 4]]);
  }
  function rebuildView() {
    measure();
    var c = ((G.clock % 4) + 4) % 4, i = Math.floor(c), n = VO.VNAMES;
    BG.start(W, H, bgQ, c - i > 0.002 ? [n[i], n[(i + 1) % 4]] : [n[i]]);
    VO.pick.build(W, H, 0.5);
    LV.buildMap();
    SM.resize(W, H);
    glow2 = null;
    stage = 'bgday';
  }

  /* ---------- 重いときは画面の解像度を下げる（背景は作り直さない） ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function adapt(ms, now) {
    if (document.hidden || stage !== 'run') return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 23 && quality > 0.5) { ceil = quality * 0.95; quality *= 0.82; applyQ(); }
    else if (avg < 17.5 && quality < ceil - 0.01) { quality = Math.min(ceil, quality * 1.1); applyQ(); }
    else lastAdapt = now;
  }
  function applyQ() {
    lastAdapt = g.performance.now(); ft.length = 0;
    dpr = Math.max(0.6, bgQ * quality);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }

  /* ---------- 起動の段取りとループ ---------- */
  var last = 0, paintT = 0, centT = 0, audioSt = { time: 0, roar: 0, steam: 0, night: 0, day: 1, lava: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    var t = (now - tStart) / 1000;
    if (stage === 'terrain') {
      VO.terrain.buildStep(28);
      if (VO.terrain.ready) {
        VO.timing.terrain = g.performance.now() - tStart;
        BG.start(W, H, bgQ);
        VO.pick.build(W, H, 0.5);
        LV.init(); LV.buildMap(); SM.init(); SM.resize(W, H);
        for (var q = 0; q < 4; q++) { var V = VO.VARS[VO.VNAMES[q]], s = VO.sky(V, 0, 0.035, 1, false); V.hz0 = [s[0] * V.fogMul, s[1] * V.fogMul, s[2] * V.fogMul]; }
        stage = 'bgday';
      }
      drawLoading(t); return;
    }
    if (stage === 'bgday') {
      BG.step(28);
      if (BG.first.every(function (n) { return BG.ready[n]; })) {
        VO.timing.bgday = g.performance.now() - tStart;
        if (G.state === 'load') {
          G.start(); startT = t;
          /* 確認用：ff=秒 だけ先へ進める（auto=1 なら途中でなぞる） */
          var ff = parseFloat(prm('ff', '0')) || 0;
          if (ff > 0) { VO.ffLeft = ff; }
        }
        stage = 'run'; VO.stage = 1;
      } else { drawLoading(t); return; }
    }
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) { rebuildView(); return; } }
    /* 残りの時間帯の背景を少しずつ */
    if (BG.busy) { BG.step(G.state === 'erupt' ? 9 : 6); if (!BG.busy) { VO.timing.bgall = g.performance.now() - tStart; VO.stage = 2; } }
    if (VO.ffLeft > 0) {
      var t1 = g.performance.now();
      while (VO.ffLeft > 0 && g.performance.now() - t1 < 200) {
        if (BG.busy) BG.step(20);
        var h = Math.min(VO.ffLeft, 1 / 30);
        var c0 = G.clock, st0 = G.state;
        G.update(h); VO.ffLeft -= h;
        if (!bgReadyFor(G.clock) && G.state === st0) G.clock = c0;
        if (prm('auto', '') && G.state !== 'erupt' && Math.random() < 0.1) { var ax = W * (0.3 + Math.random() * 0.3), ay = H * (0.4 + Math.random() * 0.25); G.touch(9, ax, ay, 'down'); G.touch(9, ax + 30, ay + 10, 'move'); G.touch(9, 0, 0, 'up'); }
      }
      if (VO.ffLeft <= 0) VO.stage = 3;
    }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s2 = 0; s2 < steps; s2++) {
      var c1 = G.clock, st1 = G.state;
      G.update(dt);
      /* 次の時間帯の背景がまだなら、時刻を進めずに待つ */
      if (!bgReadyFor(G.clock) && G.state === st1) G.clock = c1;
    }
    var env = envAt(G.clock);
    G.dayLight = env.dayLight;
    /* 煙を照らす明かり */
    centT -= dt;
    if (centT <= 0) { centT = 0.4; VO.lights = LV.hotSpots ? LV.hotSpots() : []; }
    env.lights = buildLights(env);
    paintT -= dt;
    var active = !!LV.bbox();
    if (paintT <= 0) { LV.paint(env, G.time); paintT = active ? (quality < 0.9 ? 0.05 : 0.033) : 0.25; }
    render(env);
    if (fade > 0) {
      fade = Math.max(0, 1 - (t - startT) / 1.6);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(169,192,220,' + fade.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    }
    audioSt.time = G.time; audioSt.roar = G.state === 'erupt' ? Math.min(1, G.intensity) * (G.t < G.TL.effEnd + G.TL.effFade ? 1 : 0.2) : 0;
    audioSt.steam = LV.steamOut.length / 2; audioSt.night = env.w[2]; audioSt.day = env.w[0]; audioSt.lava = active ? Math.min(1, LV.stats.lavaVol / 3000) : 0;
    VO.audio.update(dt, audioSt);
    adapt(dt * 1000, now);
  }
  function buildLights(env) {
    var L = env.lights; L.length = 0;
    var hs = VO.lights || [];
    if (G.state === 'erupt') L.push({ x: 0, y: VO.terrain.RIM_H + 30, z: 0, r: 520, a: env.glowK * 0.75 * Math.min(1, G.intensity) });
    for (var i = 0; i < hs.length; i++) L.push({ x: hs[i].x, y: hs[i].y, z: hs[i].z, r: hs[i].r, a: env.glowK * hs[i].a });
    return L;
  }
  g.requestAnimationFrame(frame);
  VO.render = render;
  VO.envAt = envAt;
})(window);
