/* 潜水艦の浮上 — 起動・描く順番・入力・メインループ（仮） */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, V = SB.view, cam = SB.cam, K = SB.sky, I = SB.island, SE = SB.sea, G = SB.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  SE.init();
  function doResize() { V.resize(); K.resize(); I.resize(); SE.resize(); K.update(G.S, 0, true); I.S = -1; I.update(G.S); }
  doResize();
  var stats = SB.stats = { macro: 0, detail: 0, n: 0 };
  function render(dt) {
    var t = G.t;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    K.draw(ctx); K.drawSun(ctx); I.draw(ctx, t);
    var a = performance.now();
    SE.drawBase(ctx, t);
    var b = performance.now();
    I.drawReflection(ctx, t, SE.calm);
    SE.drawDetail(ctx, dt);
    var c = performance.now();
    SE.drawSparkles(ctx, dt);
    stats.macro += b - a; stats.detail += c - b; stats.n++;
  }
  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    G.update(dt);
    K.update(G.S, dt); I.update(G.S);
    SE.update(dt, G.t);
    render(dt);
  }
  g.requestAnimationFrame(frame);
  SB.render = render;
})(window);
