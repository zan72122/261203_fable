/* 閘門 — 空・遠くの山 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam;
  var SK = LK.sky = {};
  var tmp = {};

  SK.draw = function (ctx) {
    var hy = cam.horizonY(), W = cam.W, H = cam.H;
    var gr = ctx.createLinearGradient(0, hy - cam.f * 0.9, 0, hy);
    gr.addColorStop(0, '#5f9bd6'); gr.addColorStop(0.6, '#a9cdeb'); gr.addColorStop(1, '#e4eef2');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.max(0, hy + 2));
    ctx.fillStyle = '#e4eef2'; ctx.fillRect(0, hy, W, H - hy);
    /* 遠くの山なみ（方位ごとの高さ） */
    var n2 = SK.noise || (SK.noise = U.makeNoise(11));
    for (var layer = 0; layer < 2; layer++) {
      var dist = layer ? 2600 : 5200, col = layer ? '#9db7a8' : '#b6c9cf';
      ctx.beginPath();
      var first = true;
      for (var a = -1.4; a <= 2.6; a += 0.02) {
        var hgt = (layer ? 60 : 160) * (0.45 + 0.55 * n2.fbm(a * (layer ? 3 : 2) + layer * 7, 0.3, 3));
        cam.proj(cam.x + Math.sin(a) * dist, hgt, cam.z + Math.cos(a) * dist, tmp);
        if (tmp.z < 1) continue;
        if (first) { ctx.moveTo(tmp.sx, hy + 2); first = false; }
        ctx.lineTo(tmp.sx, tmp.sy);
      }
      ctx.lineTo(tmp.sx, hy + 2); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    }
  };
})(window);
