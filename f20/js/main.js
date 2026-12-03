/* 干潮と満潮 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, M = TD.moon, GM = TD.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var qs = g.location.search || '';
  var speedQ = /speed=([\d.]+)/.exec(qs), speed = speedQ ? parseFloat(speedQ[1]) : 1;
  var tideQ = /tide=([\d.]+)/.exec(qs);

  var WS = 0.5;          /* 海の格子の細かさ（1 CSS px あたり） */
  var lite = 0;          /* 重いときの段階 */
  TD.timing = {};
  function build() {
    var t0 = performance.now();
    TD.sky.buildTab();
    TD.sky.build();
    M.layout();
    var t1 = performance.now();
    var Gd = TD.ter.buildGrid(V.W, V.H, WS);
    var t2 = performance.now();
    TD.sand.start(Gd);
    TD.water.init(Gd);
    TD.sand.step(30);
    TD.timing.build = { sky: t1 - t0, grid: t2 - t1, water: performance.now() - t2 };
  }
  build();
  GM.init();
  if (tideQ) { GM.tn = parseFloat(tideQ[1]); M.n = GM.moonT = GM.tn; GM.reachedLow = true; GM.idle = -1e9; }

  function render() {
    var dpr = V.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    TD.sky.draw(ctx);
    M.draw(ctx);
    TD.sand.draw(ctx);
    TD.water.draw(ctx);
    TD.fx.moonRefl(ctx, GM.L, GM.time);
    TD.life.draw(ctx, GM);
    TD.fx.draw(ctx);
    drawHint();
  }

  /* 合図：うすい月が、動かしてほしい向きへすべる（文字なし） */
  function drawHint() {
    var h = GM.hint;
    if (h < 0.02) return;
    var t = GM.time, R = M.R;
    var cyc = (t % 2.2) / 2.2, k = U.easeInOut(U.sat(cyc / 0.8));
    var n2 = U.clamp(M.n + GM.hintDir * 0.55 * k, 0, 1);
    var el = M.elLow + (M.elHigh - M.elLow) * n2;
    var p = cam.dirP(M.az, el, {});
    var a = h * Math.sin(Math.PI * U.sat(cyc / 0.85)) * 0.45;
    /* 月のまわりの光の輪 */
    var pr = R * (1.35 + 0.25 * Math.sin(t * 3));
    ctx.strokeStyle = 'rgba(255,255,255,' + (h * 0.5).toFixed(3) + ')';
    ctx.lineWidth = Math.max(2, R * 0.08);
    ctx.beginPath(); ctx.arc(M.x, M.y, pr, 0, U.TAU); ctx.stroke();
    /* 通り道の点 */
    for (var i = 1; i <= 4; i++) {
      var n3 = U.clamp(M.n + GM.hintDir * 0.55 * k * i / 4, 0, 1), e3 = M.elLow + (M.elHigh - M.elLow) * n3, q = cam.dirP(M.az, e3, {});
      ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.8).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(q.x, q.y, R * 0.12, 0, U.TAU); ctx.fill();
    }
    ctx.globalAlpha = a;
    var sw = M.sprW.width * M.sprScale;
    ctx.drawImage(M.sprW, p.x - sw / 2, p.y - sw / 2, sw, sw);
    ctx.globalAlpha = 1;
  }

  /* ---------- 入力 ---------- */
  var ptr = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (TD.audio) TD.audio.unlock();
    var p = pos(e);
    ptr[e.pointerId] = GM.onDown(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    var q = ptr[e.pointerId]; if (!q) return;
    var p = pos(e); GM.onMove(q, p.x, p.y);
  });
  function up(e) {
    if (TD.audio) TD.audio.unlock();
    var q = ptr[e.pointerId]; if (!q) return;
    delete ptr[e.pointerId];
    GM.onUp(q);
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  document.addEventListener('touchend', function () { if (TD.audio) TD.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  function handleEvents() {
    var ev = GM.events;
    while (ev.length) {
      var e = ev.shift();
      if (e && e.tap) {
        var p = TD.fx.tap(e.x, e.y, GM.L);
        if (TD.audio) TD.audio.tap(p.k);
        if (TD.life) TD.life.tap(e.x, e.y, p);
      } else if (TD.audio) TD.audio.event(e);
      if (e === 'low' && TD.life) TD.life.onLow();
    }
  }

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0, lastW = V.W, lastH = V.H;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() {
    var w = g.innerWidth, h = g.innerHeight;
    V.resize();
    if (w !== lastW || h !== lastH) { lastW = w; lastH = h; build(); }
  }
  document.addEventListener('visibilitychange', function () { if (TD.audio) TD.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは軽くする ---------- */
  /* 1: 沖の水を1行おきに更新  2: 画面の解像度を下げる  3: 海の格子を粗く */
  var ft = [], lastAdapt = 0;
  function adapt(ms, now) {
    if (document.hidden || !TD.sand.done) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 10, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    lastAdapt = now; ft.length = 0;
    if (avg > 21 && lite < 3) {
      lite++;
      if (lite === 1) TD.water.interlace = true;
      else if (lite === 2) { V.quality = 0.62; V.resize(); }
      else if (lite === 3) {
        /* 海の格子だけ作り直す（焼き込んだ砂はそのまま使う） */
        WS = 0.4; TD.water.init(TD.ter.buildGrid(V.W, V.H, WS));
      }
    }
    TD.timing.avg = avg; TD.timing.lite = lite;
  }

  var last = 0, time = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { GM.update(dt); TD.fx.update(dt); if (TD.life) TD.life.update(dt, GM); }
    time += dt * steps;
    handleEvents();
    if (!TD.sand.done) TD.sand.step(9);
    var a = performance.now();
    TD.water.update(dt * steps, GM.L, GM.tn, time);
    TD.timing.water = performance.now() - a;
    if (TD.audio) TD.audio.update(dt, GM);
    render();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  TD.render = render;
})(window);
