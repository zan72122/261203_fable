/* 入道雲 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U, V = NY.view, cam = NY.cam, SP = NY.sprites, C = NY.cloud, SC = NY.scene, LT = NY.lightning, G = NY.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(NY.param('speed', '1')) || 1;

  SP.init();
  G.init();
  var pal = SC.pal(0);
  SP.bakeAll(pal);

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(NY.param('skip', '0')) || 0;
  var autotap = NY.param('autotap', '');
  function step(dt) {
    G.update(dt);
    pal = SC.pal(G.S);
    C.light(pal.L, pal.shadowH, 0.5, dt);
  }
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) { step(1 / 30); C.project(cam); }
    pal = SC.pal(G.S); C.light(pal.L, pal.shadowH, 1, 1); C.light(pal.L, pal.shadowH, 1, 1);
    SP.bakeAll(pal);
  }

  function render() {
    var W = V.W, H = V.H, t = G.t;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SC.drawSky(ctx, pal);
    SC.drawStars(ctx, pal, t);
    LT.drawSky(ctx);
    C.project(cam);
    C.draw(ctx, cam, pal, LT.sky);
    LT.drawBolts(ctx);
    SC.drawAerial(ctx, pal, 0.13);
    SC.drawHaze(ctx, pal);
    SC.drawGround(ctx, pal, t);
    SC.drawForeground(ctx, pal, t, cam.H * G.hy0);
    drawUI();
  }

  /* さわる場所の合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function drawUI() {
    var t = G.t, i;
    /* はじめ：小さな雲のまわりに、やさしく広がる輪 */
    if (G.phase === 'calm' && G.t > 2.2 && G.taps === 0) {
      var b = C.bounds(), cx = (b.x0 + b.x1) * 0.5, cy = (b.y0 + b.y1) * 0.5, rr = Math.max(40, (b.x1 - b.x0) * 0.55);
      for (i = 0; i < 2; i++) {
        var u = ((t * 0.55 + i * 0.5) % 1);
        ring(cx, cy, rr * (0.9 + u * 0.55), 0.38 * (1 - u) * U.sstep(2.2, 3.2, t), 3);
      }
    }
    /* さわったところに小さな輪 */
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(q.x, q.y, 14 + 46 * U.easeOut(k), 0.4 * (1 - k), 2.5);
    }
    /* 夜から朝へ：やわらかな明るい色でつなぐ */
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(214,232,246,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    NY.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { NY.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { NY.audio.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() { V.resize(); SC.resize(); }
  document.addEventListener('visibilitychange', function () { NY.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  /* たまの長いフレームは除いて平均をとる。下げたあとは、その手前の画質までしか戻さない */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); SC.resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.45) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    /* 解像度を下げきってもまだ重いときは、雲のかけらの数の上限を下げる（形はそのまま、細かさが減る） */
    else if (avg > 24 && C.budget > 560) { C.budget = Math.max(540, Math.round(C.budget * 0.88)); lastAdapt = now; ft.length = 0; }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり続ける */
  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.4 : 1.2;
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  NY.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); step(dt); }
    SP.update(pal, 2);
    NY.audio.update(dt, G.S, G.t);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = NY.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  NY.render = render;
})(window);
