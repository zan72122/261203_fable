/* 閘門 — 水面（下の運河・閘室・上の運河） */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam, D = LK.D, C = LK.colors;
  var Wt = LK.water = {};

  /* 水面の多角形。lv = [下, 室, 上] の水位 */
  Wt.bodies = function (lv) {
    var Wc = D.Wc, Lc = D.Lc, a = D.apex, h = D.half;
    var low = [-2400, lv[0], 0, 0, lv[0], 0, a, lv[0], h, 0, lv[0], Wc, -2400, lv[0], Wc];
    var ch = lv[1] >= D.upBot ?
      [0, lv[1], 0, Lc, lv[1], 0, Lc + a, lv[1], h, Lc, lv[1], Wc, 0, lv[1], Wc, a, lv[1], h] :
      [0, lv[1], 0, Lc, lv[1], 0, Lc, lv[1], Wc, 0, lv[1], Wc, a, lv[1], h];
    var up = [Lc, lv[2], 0, 2400, lv[2], 0, 2400, lv[2], Wc, Lc, lv[2], Wc, Lc + a, lv[2], h];
    return [{ p: up, n: 5, y: lv[2] }, { p: ch, n: ch.length / 3, y: lv[1] }, { p: low, n: 5, y: lv[0] }];
  };

  Wt.draw = function (ctx, lv) {
    var b = Wt.bodies(lv);
    var hy = cam.horizonY();
    var gr = ctx.createLinearGradient(0, hy, 0, cam.H);
    gr.addColorStop(0, U.css(C.waterFar));
    gr.addColorStop(0.18, U.css(U.mix3(C.waterFar, C.water, 0.6)));
    gr.addColorStop(1, U.css(U.mul3(C.water, 0.8)));
    for (var i = 0; i < b.length; i++) {
      ctx.beginPath();
      if (R.path(ctx, b[i].p, b[i].n)) { ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = gr; ctx.lineWidth = 1; ctx.stroke(); }
    }
  };
})(window);
