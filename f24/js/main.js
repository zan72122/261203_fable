/* 流星群 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var RS = g.RS, U = RS.U, V = RS.view;
  var canvas = document.getElementById('c');
  var params = (g.location && g.location.search) || '';
  function prm(name, def) { var m = new RegExp('[?&]' + name + '=([\\d.]+)').exec(params); return m ? parseFloat(m[1]) : def; }
  var speed = prm('speed', 1), seed = prm('seed', 0), manual = prm('manual', 0) === 1, fixedQ = prm('q', 0);
  if (fixedQ) V.quality = fixedQ;
  V.init(canvas);
  var ctx = V.ctx;
  var G = RS.game, sky = RS.sky, M = RS.meteors, TL = RS.tally;
  var skySeed = seed || 2408;

  sky.build(skySeed);
  G.init(seed || 0);
  TL.resize();

  var starLimit = 0;
  function render() {
    var T = G.T, W = V.W, H = V.H;
    /* 目が暗さに慣れていく：明るい星から見えはじめ、天の川と暗い星はあとから */
    var vis = U.smooth(T / 6.5);
    var bgA = 0.12 + 0.88 * U.sstep(0.4, 8, T);
    sky.drawBg(ctx, bgA);
    sky.drawStars(ctx, T, vis, starLimit);
    /* 人工衛星（またたかずに、まっすぐゆっくり） */
    var s = G.sat;
    if (s) {
      var fa = 1 - U.sstep(s.fadeAt - 0.06, s.fadeAt + 0.04, s.x / W);
      if (fa > 0.01) {
        ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
        ctx.fillStyle = 'rgba(235,240,255,' + (0.75 * fa).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(s.x, s.y, 1.1, 0, 6.2832); ctx.fill();
      }
    }
    M.draw(ctx);
    sky.drawFg(ctx);
    /* 火球のあかり：空も地面もうっすら照らされる */
    if (M.light > 0.01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = U.rgb(M.lightCol, Math.min(0.07, M.light * 0.035));
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    TL.draw(ctx, T);
    /* はじまり：まっくら → 目がなれる */
    if (T < 1.6) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,' + (1 - U.smooth(T / 1.6)).toFixed(3) + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  /* ---------- 入力：どこをさわってもよい ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (RS.audio) RS.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { if (RS.audio) RS.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面の大きさ・向きが変わったら作り直す ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function rebuild() { V.resize(); sky.build(skySeed); TL.resize(); }
  document.addEventListener('visibilitychange', function () { if (RS.audio) RS.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度とまたたく星の数を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = V.quality;
  function adapt(ms, now) {
    if (fixedQ || document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.4) { ceil = V.quality * 0.95; V.quality *= 0.8; rebuild(); lastAdapt = now; ft.length = 0; }
    else if (avg < 17.4 && V.quality < ceil - 0.01) { V.quality = Math.min(ceil, V.quality * 1.12); rebuild(); lastAdapt = now; ft.length = 0; }
    else lastAdapt = now;
    starLimit = V.quality < 0.6 ? Math.round(sky.stars.length * 0.6) : 0;
  }

  var last = 0, perf = [], frames = [];
  RS.perf = function () { return { js: perf.slice(), frame: frames.slice(), q: V.quality, dpr: V.dpr }; };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) rebuild(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    var t0 = g.performance.now();
    for (var s = 0; s < steps; s++) G.update(dt);
    render();
    var t1 = g.performance.now();
    perf.push(t1 - t0); if (perf.length > 300) perf.shift();
    frames.push(dt * 1000); if (frames.length > 300) frames.shift();
    adapt(dt * 1000, now);
  }

  /* 確認用：?manual=1 のときは外から時間を進める */
  RS.step = function (sec, fps) {
    var dt = 1 / (fps || 60), n = Math.round(sec / dt);
    for (var i = 0; i < n; i++) G.update(dt);
  };
  RS.render = render;
  RS.stats = function () {
    return { T: G.T, phase: G.phase, showerT: G.showerT, meteors: M.list.length, trains: M.trains.length, sparks: M.sparks.length,
      tally: TL.items.length, shown: TL.items.filter(function (i) { return i.shown; }).length, fb: TL.items.filter(function (i) { return i.kind === 'fb'; }).length,
      counted: TL.count ? TL.count.i + 1 : 0, done: TL.done, q: V.quality, dpr: V.dpr, stars: sky.stars.length, buildMs: sky.buildMs };
  };
  var at = prm('at', 0);
  if (at) RS.step(at, 30);
  if (!manual) g.requestAnimationFrame(frame);
})(window);
