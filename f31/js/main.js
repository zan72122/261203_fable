/* ロケット打ち上げ — 起動・描く順番・入力・ループ */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  RK.time = 0;
  var params = (g.location && g.location.search) || '';
  function num(name, def) { var m = new RegExp(name + '=(-?\\d+(\\.\\d+)?)').exec(params); return m ? parseFloat(m[1]) : def; }
  var speed = num('speed', 1);

  RK.spr.init(); RK.sky.init(); RK.pad.init(); RK.rocket.init();
  RK.panel.layout();
  var G = RK.game;
  G.init();
  if (num('round', 0)) { G.newRound(num('round', 0), false); }
  var skip = num('skip', 0); if (skip > 0) G.skip(skip);

  var R = RK.rocket, pad = RK.pad, sky = RK.sky, sm = RK.smoke;

  function render() {
    var d = V.dpr, W = V.W, H = V.H;
    cam.begin();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    sky.drawBack(ctx);
    if (sky.env.night > 0.5) sky.drawStars(ctx);
    sky.drawClouds(ctx);
    RK.land.draw(ctx);
    sm.draw(ctx, false);
    pad.draw(ctx, R.state === 'pad' ? R.drawOnPad : null);
    RK.trail.draw(ctx);
    R.drawFlight(ctx, 'body');
    sm.draw(ctx, true);
    sky.drawTint(ctx);
    /* ここから光（色づけの上に足す） */
    if (pad.flood > 0.01 && sky.env.night > 0.5) pad.drawFloodLit(ctx, R.state === 'pad' ? R.drawOnPad : null);
    pad.drawLights(ctx);
    R.drawPadFlames(ctx);
    R.drawFlight(ctx, 'flame');
    sm.drawAdd(ctx);
    drawGlow();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (G.flash > 0) { ctx.fillStyle = 'rgba(255,240,215,' + (G.flash * 0.6).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    RK.panel.draw(ctx);
    if (G.fade > 0.001) { ctx.fillStyle = 'rgba(0,0,0,' + G.fade.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  /* 炎のまわりの明るさ（煙や地面を照らす） */
  var WB = {}, PB = {}, SC = {};
  function drawGlow() {
    var lum = G.glow; if (lum < 0.01) return;
    var night = sky.env.night;
    R.worldBase(WB);
    cam.proj(WB.x, WB.y - 6, WB.z, PB);
    if (PB.z <= 1) return;
    var rad = Math.max(40, (110 + 90 * night) * PB.s);
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    /* 雲の中では光がにじんで広がる */
    var inside = 0, o = null;
    if (sky.passRect() && R.state === 'flight') {
      o = R.screen(SC);
      inside = Math.max(sky.inPass(o.wx, o.wy, o.wz), sky.inPass(o.wx + o.dx * 28, o.wy + o.dy * 28, o.wz + o.dz * 28));
    }
    ctx.globalAlpha = Math.min(1, lum * ((R.state === 'flight' ? 0.1 : 0.16) + 0.74 * night) * (0.9 + 0.1 * Math.random()) * (1 - 0.8 * Math.min(1, inside * 1.8)));
    ctx.drawImage(RK.spr.glows.fire, PB.x - rad, PB.y - rad, rad * 2, rad * 2);
    if (o) {
      if (inside > 0.01) {
        var gr = Math.max(40, (150 + 170 * night) * o.k);
        ctx.globalAlpha = Math.min(1, inside * lum * (0.26 + 0.24 * night));
        ctx.drawImage(RK.spr.glows.fire, o.x - gr, o.y + 10 * o.k - gr, gr * 2, gr * 2);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    RK.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  document.addEventListener('touchend', function () { RK.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面の大きさ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.2; });
  function doResize() { V.resize(); RK.panel.layout(); }
  document.addEventListener('visibilitychange', function () { RK.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; doResize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 21 && V.quality > 0.4) { ceil = V.quality * 0.95; setQuality(V.quality * 0.8); }
    else if (avg < 17.4 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) G.update(dt);
    render();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  RK.render = render;
  RK.adaptInfo = function () { return { q: V.quality, dpr: V.dpr, ceil: ceil }; };
})(window);
