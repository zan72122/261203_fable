/* 干潮と満潮 — 起動・描画・入力・ループ（仮） */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var qs = g.location.search;
  var tideQ = /tide=([\d.]+)/.exec(qs); tideQ = tideQ ? parseFloat(tideQ[1]) : -1;
  var moonQ = /moon=([\d.]+)/.exec(qs);
  var t0 = performance.now();
  TD.sky.buildTab();
  TD.sky.build();
  TD.moon.layout();
  var t1 = performance.now();
  var G = TD.ter.buildGrid(V.W, V.H, 0.5);
  var t2 = performance.now();
  TD.sand.start(G);
  TD.water.init(G);
  var t3 = performance.now();
  TD.timing = { tab_sky: t1 - t0, grid: t2 - t1, winit: t3 - t2, wms: 0 };
  var time = 0, tn = 1;
  if (moonQ) TD.moon.n = parseFloat(moonQ[1]);
  function render() {
    var dpr = V.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    TD.sky.draw(ctx);
    TD.moon.place();
    TD.moon.draw(ctx);
    TD.sand.draw(ctx);
    TD.water.draw(ctx);
  }
  var last = 0, wsum = 0, wn = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    time += dt;
    tn = tideQ >= 0 ? tideQ : 0.5 + 0.5 * Math.cos(time * 0.25);
    TD.sand.step(10);
    var a = performance.now();
    TD.water.update(dt, TD.ter.tideL(tn), tn, time);
    wsum += performance.now() - a; wn++;
    if (wn >= 30) { TD.timing.wms = wsum / wn; wsum = 0; wn = 0; }
    render();
  }
  g.requestAnimationFrame(frame);
  TD.render = render;
})(window);
