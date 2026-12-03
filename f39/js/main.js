/* ロープウェイ — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, T = RW.terrain, S = RW.sky;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;

  W.make();
  var tb = U.now();
  W.step(1e9);
  var buildMs = U.now() - tb;

  var cam = {
    x: U.qp('cx') !== null ? U.qp('cx') : -60, y: U.qp('cy') !== null ? U.qp('cy') : 60,
    z: U.qp('cz') !== null ? U.qp('cz') : -160, yaw: (U.qp('yaw') || 18) * U.DEG,
    zoom: U.qp('zoom') || 1, oyK: U.qp('oy') || 0.38
  };
  S.set(U.qp('k') || 0);
  T.cloudOn = U.qp('cloud') || 0;
  for (var i = 0; i < W.grids.length; i++) W.grids[i].relight(S.L, 0, 1e9);

  function render() {
    V.set(cam.x, cam.y, cam.z, cam.yaw, cam.zoom, cam.oyK);
    var rs = U.qp('rs') || 0.5;
    var B = T.ensure('lo', rs);
    T.full(B);
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    S.draw(ctx);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(B.cv, 0, 0, V.W, V.H);
    S.drawSun(ctx);
  }
  function frame() {
    g.requestAnimationFrame(frame);
    render();
  }
  g.requestAnimationFrame(frame);
  g.F39 = { V: V, W: W, T: T, S: S, cam: cam, buildMs: function () { return buildMs; }, render: render };
})(window);
