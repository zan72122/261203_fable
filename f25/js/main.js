/* 氷山が生まれる — 起動・描画の順番・入力・メインループ（仮） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, V = IB.view, cam = IB.cam, BG = IB.bg;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  cam.layout(); cam.reset();
  BG.start();
  var lt = {};
  function render() {
    var dpr = V.dpr, W = V.W, H = V.H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!BG.ready) { ctx.fillStyle = '#c9d6e2'; ctx.fillRect(0, 0, canvas.width, canvas.height); return; }
    var s = dpr / BG.s;
    cam.layerT(IB.S.DFAR, lt);
    ctx.setTransform(lt.k * s * dpr / dpr, 0, 0, lt.k * s, lt.ox * dpr, lt.oy * dpr);
    ctx.drawImage(BG.L0, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var hy = cam.hy;
    var gr = ctx.createLinearGradient(0, hy, 0, H);
    gr.addColorStop(0, '#5d7486'); gr.addColorStop(1, '#14232d');
    ctx.fillStyle = gr; ctx.fillRect(0, hy, W, H - hy);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(BG.R2, 0, 0, W, H);
    ctx.globalAlpha = 1;
    cam.layerT(IB.S.ZC, lt);
    ctx.setTransform(lt.k * s, 0, 0, lt.k * s, lt.ox * dpr, lt.oy * dpr);
    ctx.drawImage(BG.L2, 0, 0);
  }
  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!BG.ready) BG.step(30);
    render();
  }
  g.requestAnimationFrame(frame);
  IB.render = render;
})(window);
