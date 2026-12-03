/* 湖の結氷 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var G = KO.game, ice = KO.ice, lake = KO.lake, sky = KO.sky, shore = KO.shore, skate = KO.skate, fx = KO.fx;
  var params = (g.location && g.location.search) || '';
  var speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;
  var skip = /skip=(\d+(\.\d+)?)/.exec(params); skip = skip ? parseFloat(skip[1]) : 0;
  var shownFPS = /fps=1/.test(params), noAdapt = /noadapt=1/.test(params);

  function buildAll() {
    sky.build(); shore.build(); lake.build(); ice.build(); skate.build();
    sky.blend(G.tod); shore.blend(G.tod); lake.kf.tod = -1; lake.blend(G.tod, true);
    ice.updateTint(G.T, true);
  }
  fx.init();
  G.reset();
  buildAll();

  /* 早送り（確認用） */
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) { G.update(1 / 30); lake.update(1 / 30, G.T, ice.at.bind(ice), 1); fx.update(1 / 30, G.T, lake.wind, G.sunUp, ice, skate, sky.sun); skate.update(1 / 30, G.T); }
    ice.paint(G.T, false); skate.paint(G.T, false);
  }

  function render() {
    var W = V.W, H = V.H, tod = G.tod;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    sky.blend(tod); shore.blend(tod); lake.blend(tod);
    sky.draw(ctx, tod);
    /* 水面：凍った所は静かな映りこみ、開いた所はさざ波 */
    var settled = G.full && G.T - G.tFull > 34 && tod >= 2;
    if (settled) {
      if (ice.bakeDirty || !ice.bakeC) ice.rebake(drawUnderIce);
      ice.drawBaked(ctx);
    } else {
      if (ice.F > 0) lake.drawCalm(ctx);
      if (ice.F < 1.03) lake.drawWater(ctx, G.T, tod, ice.F > 0 ? ice.maskC : null, 1);
      drawReedRefl(ctx, tod);
      ice.drawTint(ctx);
      ice.drawEdge(ctx);
      ice.drawLayers(ctx);
    }
    skate.draw(ctx);
    fx.drawShimmer(ctx, ice);
    fx.drawGlare(ctx, sky.sun, G.sunUp, Math.min(1, ice.coverage() * 1.2));
    sky.drawLand(ctx);
    lake.drawFog(ctx, tod);
    shore.drawLeft(ctx);
    shore.drawReeds(ctx, KO.PAL[Math.min(2, Math.round(tod))], false);
    shore.drawBottom(ctx);
    fx.drawAir(ctx, G.sunUp, G.T);
    fx.drawHint(ctx, G.hint, G.T);
    if (shownFPS) { ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.fillText(fpsTxt, 10, 20); }
  }

  function drawReedRefl(c, tod) {
    c.save(); c.beginPath(); c.rect(0, V.hY, V.W, V.H - V.hY); c.clip();
    shore.drawReeds(c, KO.PAL[Math.min(2, Math.round(tod))], true);
    c.restore();
  }
  function drawUnderIce(c) { lake.drawCalm(c); drawReedRefl(c, G.tod); }

  /* ---------- 入力 ---------- */
  var ptrs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    KO.audio.unlock();
    var p = pos(e);
    var st = ptrs[e.pointerId] = { x: p.x, y: p.y, x0: p.x, y0: p.y, t0: G.T, lastG: G.T, gx: p.x, gy: p.y, moved: 0, mode: G.full ? 'skate' : 'wind' };
    G.idle = 0;
    if (st.mode === 'wind') G.wind(p.x, p.y, 0, 0, 1);
    else skate.begin(e.pointerId, p.x, p.y, G.T);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    var st = ptrs[e.pointerId]; if (!st) return;
    var p = pos(e), dx = p.x - st.x, dy = p.y - st.y;
    st.moved += Math.sqrt(dx * dx + dy * dy); st.x = p.x; st.y = p.y;
    G.idle = 0;
    if (st.mode === 'wind' && G.full) { st.mode = 'skate'; skate.begin(e.pointerId, p.x, p.y, G.T); }
    if (st.mode === 'wind') {
      /* なぞった向きに風 */
      var gx = p.x - st.gx, gy = p.y - st.gy, d = Math.sqrt(gx * gx + gy * gy);
      if (d > 40 && G.T - st.lastG > 0.1) {
        G.wind(p.x, p.y, gx, gy, U.clamp(d / (G.T - st.lastG) / 900, 0.5, 1.3));
        st.gx = p.x; st.gy = p.y; st.lastG = G.T;
      }
    } else skate.move(e.pointerId, p.x, p.y, G.T);
  });
  function up(e) {
    KO.audio.unlock();
    var st = ptrs[e.pointerId]; if (!st) return;
    delete ptrs[e.pointerId];
    if (st.mode === 'skate') {
      skate.end(e.pointerId);
      if (st.moved < 14 && G.T - st.t0 < 0.5) G.tapIce(st.x, st.y);
    }
  }
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { KO.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() { V.resize(); buildAll(); }
  document.addEventListener('visibilitychange', function () { KO.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function adapt(ms, now) {
    if (document.hidden || noAdapt) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.4) { ceil = V.quality * 0.95; V.quality *= 0.8; lastAdapt = now; ft.length = 0; doResize(); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) { V.quality = Math.min(ceil, V.quality * 1.12); lastAdapt = now; ft.length = 0; doResize(); }
    else lastAdapt = now;
  }

  var last = 0, fpsTxt = '', fpsN = 0, fpsT = 0;
  var perf = KO.perf = { upd: 0, ren: 0, n: 0, reset: function () { this.upd = 0; this.ren = 0; this.n = 0; } };
  function step(dt) {
    G.update(dt);
    lake.update(dt, G.T, iceAt, G.full ? 0 : 1);
    shore.updateReeds(dt, G.T, lake.wind, iceAt);
    fx.update(dt, G.T, lake.wind, G.sunUp, ice, skate, sky.sun);
    skate.update(dt, G.T);
  }
  var iceAt = ice.at.bind(ice);
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    /* 10fps までは実時間どおりに進める（遅い端末でも60秒で凍るように） */
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    if (KO.paused) steps = 0;
    for (var s = 0; s < steps; s++) {
      if (dt > 0.05) { step(dt * 0.5); step(dt * 0.5); } else step(dt);
    }
    ice.paint(G.T, false);
    ice.updateTint(G.T, false);
    KO.audio.update(dt, { open: 1 - ice.coverage(), rough: lake.rough, scrape: skate.speed, day: G.sunUp });
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    perf.upd += t1 - t0; perf.ren += t2 - t1; perf.n++;
    adapt(dt * 1000, now);
    fpsN++; fpsT += dt; if (fpsT > 1) { fpsTxt = (fpsN / fpsT).toFixed(1) + ' fps q' + V.quality.toFixed(2) + ' dpr' + V.dpr.toFixed(2); fpsN = 0; fpsT = 0; }
  }
  g.requestAnimationFrame(frame);
  KO.render = render;
})(window);
