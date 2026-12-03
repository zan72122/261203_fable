/* 雲海 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, V = UK.view, TR = UK.terrain, S = UK.sky, C = UK.cloud, G = UK.game, Lf = UK.life;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var q = (g.location && g.location.search) || '';
  var speed = /speed=(\d+(\.\d+)?)/.exec(q); speed = speed ? parseFloat(speed[1]) : 1;
  var jump = /[?&]t=(\d+(\.\d+)?)/.exec(q); jump = jump ? parseFloat(jump[1]) : 0;
  UK.debug = { jump: jump };

  S.resize();
  S.update(G.sunElev(0));
  TR.init();
  var started = false, fadeIn = 0;
  function onReady() {
    C.setup();
    Lf.setup();
    UK.fore && UK.fore.build();
    if (!started) { started = true; if (jump) { G.T = jump; } }
    lastCompose = -1;
  }

  /* 地形の光を時刻に合わせて重ねなおす（ときどきだけ） */
  var lastCompose = -1, lastE = 1e9;
  function compose(now) {
    var L = S.L;
    /* 光はゆっくり変わるので、太陽の高さが少し変わった時だけ（多くても 1/3 秒に1回） */
    if (lastCompose >= 0 && (now - lastCompose < 330 || Math.abs(L.e - lastE) < 0.05)) return;
    TR.compose(L);
    UK.fore && UK.fore.compose(L);
    lastCompose = now; lastE = L.e;
  }

  var glareBoost = 0;
  function render(now, dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    S.drawSky(ctx);
    S.drawStars(ctx, G.time);
    S.drawPlanets(ctx, G.time);
    Lf.drawStars(ctx, dt);
    S.drawSunDisk(ctx);
    if (TR.ready && C.ready) {
      compose(now);
      ctx.drawImage(TR.cache, 0, 0);
      Lf.drawLights(ctx, G.P, G.time);
      C.draw(ctx);
      if (TR.island) ctx.drawImage(TR.island, 0, 0);
      ctx.globalAlpha = 1;
      Lf.drawPuffs(ctx, dt);
      Lf.drawBirds(ctx, dt);
      UK.fore && UK.fore.draw(ctx, G.time, fadeIn);
      var vis = S.sunVisible();
      S.drawGlare(ctx, vis, G.flash * 0.6);
      G.drawHint(ctx);
      if (fadeIn < 1) { ctx.fillStyle = 'rgba(5,7,12,' + (1 - U.smooth(fadeIn)).toFixed(3) + ')'; ctx.fillRect(0, V.hy - V.H * 0.02, V.W, V.H); }
    } else {
      /* 起動中：夜明け前の山の影だけ */
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, V.hy + V.H * 0.02, V.W, V.H);
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * V.W / r.width, y: (e.clientY - r.top) * V.H / r.height }; }
  var lastTap = 0;
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    UK.audio && UK.audio.unlock();
    if (!C.ready) return;
    var p = pos(e);
    G.tap(p.x, p.y);
    lastTap = G.time;
  }, { passive: false });
  /* なぞったとき：雲海に波の輪を少しずつ */
  var lastMove = 0;
  canvas.addEventListener('pointermove', function (e) {
    if (!C.ready || !(e.buttons & 1) && e.pointerType === 'mouse') return;
    if (e.pressure === 0 && e.pointerType !== 'touch') return;
    if (G.time - lastMove < 0.28) return;
    lastMove = G.time;
    var p = pos(e);
    G.tap(p.x, p.y);
  });
  document.addEventListener('touchend', function () { UK.audio && UK.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.35; });
  function doResize() {
    var w = g.innerWidth, h = g.innerHeight;
    if (Math.abs(w - V.cssW) < 2 && Math.abs(h - V.cssH) < 2) return;
    V.resize(); S.resize(); S.update(S.L.e);
    C.ready = false;
    TR.rebake();
  }
  document.addEventListener('visibilitychange', function () { UK.audio && UK.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは雲の計算を間引く・細かさを下げる ---------- */
  var ft = [], lastAdapt = 0;
  function adapt(ms, now) {
    if (document.hidden || !C.ready) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 5000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), avg = 0, n = a.length - 6;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    lastAdapt = now;
    /* まず雲の行の更新を間引き（3フレームで1周）、それでも重い時だけ雲を粗くする（約28fps を下回る時） */
    if (avg > 34) {
      if (C.every < 3) { C.every = 3; ft.length = 0; }
      else if (C.css < 4.5) { C.css += 0.75; C.setup(); Lf.setup(); ft.length = 0; }
    }
  }

  var last = 0, acc = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000);
    /* 120Hz の画面でも 60回/秒 まで */
    if (now - last < 14) return;
    last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    if (TR.busy()) {
      if (TR.step(22) && TR.ready) onReady();
    }
    if (C.ready) {
      fadeIn = Math.min(1, fadeIn + dt / 1.6);
      var steps = speed > 1 ? Math.round(speed) : 1;
      for (var s = 0; s < steps; s++) G.update(dt);
      UK.audio && UK.audio.update(dt, S.L.e, G.T);
      C.render(G.P, false);
    }
    render(now, dt);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);

  /* 確かめ用：時刻を指定して、そのときの1枚を描く */
  UK.renderAt = function (T) {
    fadeIn = 1; G.T = T; G.update(0); C.render(G.P, true); lastCompose = -1; render(g.performance.now(), 0);
  };
  UK.isReady = function () { return C.ready; };
})(window);
