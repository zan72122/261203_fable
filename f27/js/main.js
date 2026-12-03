/* 雪見温泉 — 起動・描画の順番・入力・メインループ・重さの調整 */
(function (g) {
  'use strict';
  var YK = g.YK, V = YK.view, S = YK.scene, W = YK.water, St = YK.steam, Sn = YK.snow, Yn = YK.yuno, Sp = YK.spout, G = YK.game, A = YK.audio;
  var canvas = document.getElementById('c');
  var params = (g.location && g.location.search) || '';
  var fixedQ = /fixed=1/.test(params);
  var speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;

  /* 画質の段階（重いときだけ下げる） */
  var LEVELS = [
    { q: 1.0, wq: 0.5, sq: 0.38, snow: 560, steam: 280 },
    { q: 1.0, wq: 0.42, sq: 0.34, snow: 460, steam: 230 },
    { q: 0.82, wq: 0.36, sq: 0.3, snow: 380, steam: 200 },
    { q: 0.68, wq: 0.3, sq: 0.27, snow: 300, steam: 170 }
  ];
  var level = 0;
  var lv = /level=(\d)/.exec(params); if (lv) level = Math.min(3, parseInt(lv[1], 10));
  function applyLevel(full) {
    var L = LEVELS[level];
    V.quality = L.q; W.q = L.wq; St.q = L.sq; Sn.count = L.snow; St.max = L.steam;
    if (full) { V.resize(); S.build(); }
    W.build(); St.build();
  }

  V.init(canvas);
  var ctx = V.ctx;
  Sn.build(); Yn.build();
  applyLevel(true);
  Sn.reset();
  G.init();
  /* 確かめ用：最初の何秒かを先に進めておく（?skip=40） */
  var skip = /skip=(\d+)/.exec(params);
  if (skip) { for (var si = 0, sn = parseInt(skip[1], 10) * 30; si < sn; si++) step(1 / 30); }

  function render() {
    var dpr = V.dpr, Wd = V.W, H = V.H, t = G.T;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(S.bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Sn.draw(ctx, false, G.lampK);
    W.render(ctx, 0.12 + St.gust * 0.6 + St.windBase * 0.8);
    Yn.draw(ctx);
    Sp.drawSurface(ctx);
    Sn.drawSurface(ctx);
    /* ふちの岩（水の上に重ねる） */
    var r0 = Math.round(S.rimTop * dpr), r1 = Math.min(S.rim.height, Math.round(S.rimBot * dpr));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (r1 > r0) ctx.drawImage(S.rim, 0, r0, S.rim.width, r1 - r0, 0, r0, S.rim.width, r1 - r0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Sp.draw(ctx);
    /* 灯籠のゆらぎ */
    if (G.lampK > 1.01) S.drawLampGlow(ctx, (G.lampK - 1) * 3);
    St.draw(ctx, G.lampK);
    S.drawNear(ctx);
    Sn.draw(ctx, true, G.lampK);
    Sn.drawFalling(ctx);
    S.drawBranch(ctx, G.branchSway, G.branchDrop);
    /* なぞり方の見本（光る指先） */
    if (G.hint && G.hint.x !== undefined) {
      var hx = V.px(G.hint.x, G.hint.z2), hy = V.py(0, G.hint.z2), u = G.hint.t / 2.6, a = Math.sin(Math.min(1, u) * Math.PI);
      var R = 0.075 * V.sc(G.hint.z2);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var gr = ctx.createRadialGradient(hx, hy - R * 0.3, 0, hx, hy - R * 0.3, R * 2.2);
      gr.addColorStop(0, 'rgba(255,240,215,' + (0.55 * a).toFixed(3) + ')'); gr.addColorStop(0.3, 'rgba(255,230,200,' + (0.25 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,230,200,0)');
      ctx.fillStyle = gr; ctx.fillRect(hx - R * 2.4, hy - R * 2.6, R * 4.8, R * 4.8);
      ctx.restore();
    }
    if (G.fade > 0) { ctx.fillStyle = 'rgba(8,10,16,' + G.fade.toFixed(3) + ')'; ctx.fillRect(0, 0, Wd, H); }
    void t;
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault(); A.unlock();
    var p = pos(e); G.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (!G.touches.length) return;
    var p = pos(e); G.move(e.pointerId, p.x, p.y);
  });
  function up(e) { A.unlock(); G.up(e.pointerId); }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  /* iPad の Safari は指をはなしたときに音を始められることがある */
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0, lastW = V.W, lastH = V.H;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは画質を下げる（下げるだけ。行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0;
  function adapt(ms, now) {
    if (fixedQ || document.hidden || level >= LEVELS.length - 1) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 23) {
      var full = LEVELS[level + 1].q !== LEVELS[level].q;
      level++; applyLevel(full); ft.length = 0;
    }
    lastAdapt = g.performance.now();
  }

  var last = 0;
  YK.stats = { js: 0, frames: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) {
      resizeT -= dt;
      if (resizeT <= 0 && (g.innerWidth !== lastW || g.innerHeight !== lastH)) { lastW = g.innerWidth; lastH = g.innerHeight; applyLevel(true); Sn.reset(); }
    }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) step(dt);
    render();
    YK.stats.js = YK.stats.js * 0.95 + (g.performance.now() - t0) * 0.05; YK.stats.frames++;
    adapt(dt * 1000, now);
  }
  function step(dt) {
    G.tick(dt);
    G.update(dt);
    W.update(dt);
    St.update(dt);
    Sn.update(dt, G.T, G.swirl);
    Yn.update(dt, G.touches.filter(function (t) { return t.water; }));
    Sp.update(dt);
  }
  YK.level = function () { return level; };
  g.requestAnimationFrame(frame);
})(window);
