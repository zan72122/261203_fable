/* 氷山が生まれる — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, V = IB.view, cam = IB.cam, BG = IB.bg, S = IB.S, SP = IB.sprites;
  var W = IB.water, FX = IB.fx, BE = IB.berg, G = IB.game, UW = IB.under, BD = IB.birds;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var params = (g.location && g.location.search) || '';
  var speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;
  IB.params = params;

  cam.layout(); cam.reset();
  BG.start();
  W.resize();
  BD.init();

  /* かけらが水に落ちた */
  FX.onSplash = function (x, z, sz) {
    var e = U.sat(sz / 4);
    FX.splash(x, z, e);
    W.ripple(x, z, e);
    if (sz > 1.6 && Math.random() < 0.6) W.addBrash(x, z - 1, sz * 0.8);
    if (IB.audio) IB.audio.plop(e);
  };
  FX.onDrop = function (x, z, sz) { if (Math.random() < 0.3) W.ripple(x, z, 0.1); };

  var lt = {}, main = { s: 1, ox: 0 }, camPos = {};
  function projMain(x, y, z, o) { cam.P(x, y, z, o); o.x *= V.dpr; o.y *= V.dpr; return o; }
  function projRefl(x, y, z, o) { cam.P(x, y, z, o); var rb = W.rbase; o.x = (o.x + rb.ox) * rb.s; o.y = o.y * rb.s; return o; }

  function drawLayer(img, D, yOff, ls) {
    var dpr = V.dpr, sc = dpr / (ls || BG.s);
    cam.layerT(D, lt);
    ctx.setTransform(lt.k * sc, 0, 0, lt.k * sc, lt.ox * dpr, lt.oy * dpr);
    ctx.drawImage(img, 0, -(yOff || 0));
  }

  function render() {
    var dpr = V.dpr, Wd = V.W, H = V.H, t = G.t;
    main.s = dpr; main.ox = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!BG.ready || G.phase === 'load') {
      ctx.fillStyle = '#c9d6e2'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawFog(1);
      return;
    }
    camPos.x = cam.x; camPos.y = cam.h; camPos.z = cam.z;
    /* 水面の鏡像の下地 */
    W.composeRefl(function (c, base) {
      for (var i = 0; i < S.blocks.length; i++) S.blocks[i].draw(c, projRefl, 1, camPos);
      for (i = 0; i < BE.list.length; i++) BE.drawOne(c, BE.list[i], base, 1);
      FX.drawAir(c, base, true);
    });
    /* 1. 空と山 */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#5c86c0'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawLayer(BG.L0, S.DFAR, BG.mT, BG.s0);
    /* 2. 海（水の中がすっかり見えているときは水面の反射は見えないので省く） */
    W.hideSurface = G.uw > 0.99;
    W.draw(ctx);
    /* 3. 氷河の崖 */
    drawLayer(BG.L2, S.ZC, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawCliffCracks();
    /* 4. 崩れる塊 */
    for (var i = 0; i < S.blocks.length; i++) S.blocks[i].draw(ctx, projMain, 0, camPos);
    /* 5. 水面のもの（奥から） */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    W.drawRings(ctx, main);
    FX.drawFoam(ctx, main);
    var bz = BE.list.length ? BE.list[BE.list.length - 1].z : -1;
    W.drawBrash(ctx, main, bz, 1e9);
    for (i = 0; i < BE.list.length; i++) { BE.drawOne(ctx, BE.list[i], main, 0); BE.drawFoam(ctx, BE.list[i], main, t); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    W.drawBrash(ctx, main, -1e9, bz);
    /* 6. 水の中（カメラが水面まで下りたとき） */
    if (G.uw > 0) {
      UW.draw(ctx, G.uw, t, function (a) {
        for (var k = 0; k < BE.list.length; k++) {
          var b = BE.list[k], dz = b.z - cam.z, fog = 1 - Math.exp(-dz / 170);
          BE.drawOne(ctx, b, main, 2, a * (1 - fog * 0.55));
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        FX.drawBubbles(ctx, main, a);
      });
    }
    /* 7. 空中の粒（しぶき・霧・かけら） */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    FX.drawAir(ctx, main, false);
    BD.draw(ctx, main);
    /* 8. なぞったあと・合図・霧 */
    drawTouch();
    if (G.fog > 0) drawFog(G.fog);
  }

  /* なぞったところの細いひび */
  var pr = {};
  function drawCliffCracks() {
    var dpr = V.dpr, cr = G.cracksW;
    if (!cr.length) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var k = 0; k < cr.length; k++) {
      var c = cr[k], f = U.sat(c.t / 0.5), n = c.p.length, m = Math.max(2, Math.round(n * f));
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (var i = 0; i < m && i < n; i++) {
          var p = c.p[i];
          cam.P(p[0], p[1], S.zFront(p[0]) - 0.2, pr);
          var X = pr.x * dpr + (pass ? 0.6 : 0), Y = pr.y * dpr - (pass ? 0.6 : 0);
          if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
        }
        ctx.strokeStyle = pass ? 'rgba(220,240,255,0.5)' : 'rgba(20,56,96,0.8)';
        ctx.lineWidth = (pass ? 0.6 : 1.3) * dpr;
        ctx.stroke();
      }
    }
  }

  /* 指のあと（霜がきらっと光る）と、何もしていないときの合図 */
  function drawTouch() {
    var dpr = V.dpr, tr = G.trail;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < tr.length; i++) {
      var p = tr[i], a = U.sat(p.a) * 0.35;
      var gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
      gr.addColorStop(0, 'rgba(230,248,255,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(230,248,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(p.x - 26, p.y - 26, 52, 52);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (G.hintT > 0 && G.phase === 'play') {
      /* 光の玉が崖の上を左右になぞってみせる */
      var ht = G.hintT % 3.2, k = U.easeInOut(U.sat(ht / 2.2)), fade = U.sat(ht * 3) * U.sat((3.0 - ht) * 3);
      var b = G.block(), y0 = cam.sy(b.Htop * 0.55, b.z0);
      var x0 = V.W * 0.2, x1 = V.W * 0.75, x = U.lerp(x0, x1, k), y = y0 + Math.sin(k * 6.28) * 18;
      for (var j = 0; j < 10; j++) {
        var kk = U.sat(k - j * 0.025), xx = U.lerp(x0, x1, kk), yy = y0 + Math.sin(kk * 6.28) * 18, aa = fade * (1 - j / 10) * 0.5;
        ctx.fillStyle = 'rgba(255,255,255,' + aa.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(xx, yy, 9 - j * 0.6, 0, 6.283); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,' + (fade * 0.8).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 22 + 4 * Math.sin(G.t * 6), 0, 6.283); ctx.stroke();
    }
  }

  function drawFog(a) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var gr = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gr.addColorStop(0, 'rgba(214,224,234,' + a.toFixed(3) + ')');
    gr.addColorStop(0.5, 'rgba(226,233,240,' + a.toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(190,204,216,' + a.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, canvas.width, canvas.height);
    /* ゆっくり流れる霧のかたまり */
    var t = g.performance.now() / 1000, W2 = canvas.width, H2 = canvas.height;
    for (var i = 0; i < 6; i++) {
      var x = ((i * 0.23 + t * 0.012 * (1 + i * 0.3)) % 1.4 - 0.2) * W2, y = H2 * (0.25 + 0.12 * i), r = H2 * (0.25 + 0.05 * (i % 3));
      var rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(244,247,250,' + (a * 0.45).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(244,247,250,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  /* ---------- 入力 ---------- */
  var downId = null;
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (IB.audio) IB.audio.unlock();
    var p = pos(e); downId = e.pointerId;
    G.down(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (downId === null) return;
    var p = pos(e); G.move(p.x, p.y);
  });
  function up(e) { if (IB.audio) IB.audio.unlock(); downId = null; G.up(); }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  document.addEventListener('touchend', function () { if (IB.audio) IB.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.35; });
  function doResize() {
    V.resize(); cam.layout(); cam.reset(); W.resize();
    G.phase = 'load'; G.fog = 1;
    BG.start();
  }
  document.addEventListener('visibilitychange', function () { if (IB.audio) IB.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function adapt(ms, now) {
    if (document.hidden || G.phase === 'load' || G.phase === 'intro') { ft.length = 0; return; }
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 5000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 10, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    lastAdapt = now;
    if (avg > 24 && V.quality > 0.4) {
      V.quality *= 0.8; ft.length = 0;
      /* 背景は作り直さず、描く先だけ小さくする */
      V.resize(); W.resize();
    } else if (avg < 12 && V.quality < ceil) {
      /* しぶきが終わって軽くなったら、少しずつ元の細かさへもどす */
      V.quality = Math.min(ceil, V.quality * 1.2); ft.length = 0;
      V.resize(); W.resize();
    }
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    if (!BG.ready) BG.step(G.phase === 'load' ? 45 : 6);
    else if (SP.later && SP.later.length) SP.stepLater(G.phase === 'intro' ? 12 : G.phase === 'calve' ? 22 : 4);
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { G.update(dt); BD.update(dt); }
    if (IB.audio) IB.audio.ambient(dt, 1 + W.energy(), G.uw, 1);
    render();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  IB.render = render;
})(window);
