/* からくり時計台 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, V = KT.view, L = KT.L, cam = KT.cam, SC = KT.scene, T = KT.tower;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var Sfix = parseFloat(KT.param('S', '0')) || 0;
  var zfix = parseFloat(KT.param('zoom', '1')) || 1;
  var lampFix = parseFloat(KT.param('lamp', '-1'));

  function bakeAll() {
    var t0 = g.performance.now();
    SC.bake();
    var s = Math.min(110, L.k * V.dpr0 * 1.6);
    T.bakeAll(s);
    KT.bakeMs = g.performance.now() - t0;
  }
  bakeAll();
  cam.zoom = zfix; cam.x = L.W / 2; cam.y = L.H / 2;
  if (zfix > 1) { cam.y = L.sy(13.5); }
  cam.clamp();

  var t = 0;
  function render(dt) {
    var P = SC.pal(Sfix);
    var lamps = lampFix >= 0 ? lampFix : U.sstep(1.45, 1.9, P.S);
    cam.apply(ctx);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SC.drawSky(ctx, P);
    SC.drawClouds(ctx, P, t, dt);
    SC.drawGround(ctx, P);
    SC.drawBuildings(ctx, P, lamps);
    T.drawBody(ctx, P, lamps);
    if (KT.figs) { T.apply(ctx); KT.figs.draw(ctx, P, lamps); cam.apply(ctx); }
    SC.drawTrees(ctx, P, t);
    SC.drawLamps(ctx, P, lamps);
    SC.drawLampGlow(ctx, lamps);
  }

  var last = 0;
  KT.stats = { ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    var t1 = g.performance.now();
    render(dt);
    KT.stats.ren += g.performance.now() - t1; KT.stats.n++;
  }
  g.requestAnimationFrame(frame);
})(window);
