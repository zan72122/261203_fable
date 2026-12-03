/* 氷山が生まれる — 水の中（カメラが水面まで下りたとき、画面の下半分） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, BE = IB.berg, FX = IB.fx;
  var UW = IB.under = { t: 0 };
  var snow = [];
  (function () { var r = U.rng(31); for (var i = 0; i < 70; i++) snow.push({ x: r(), y: r(), z: r(), s: 0.5 + r() * 1.2, ph: r() * 6 }); })();

  /* 水面のすぐ下の境目（レンズの半分が水につかっている） */
  UW.edge = function (x, t) { return 2.2 * Math.sin(x * 0.011 + t * 1.3) + 1.2 * Math.sin(x * 0.027 - t * 2.1) + 0.6 * Math.sin(x * 0.07 + t * 3.3); };

  UW.draw = function (ctx, uw, t, drawBerg) {
    if (uw <= 0.001) return;
    var dpr = V.dpr, W = V.W, H = V.H, hy = cam.hy;
    if (hy >= H) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* 境目の形で切りぬく */
    ctx.beginPath();
    ctx.moveTo(0, H + 2);
    for (var x = 0; x <= W + 20; x += 20) ctx.lineTo(x, hy + UW.edge(x, t));
    ctx.lineTo(W, H + 2); ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = uw;
    /* 水の色：上は明るい青緑、下は深い青 */
    var gr = ctx.createLinearGradient(0, hy, 0, H);
    gr.addColorStop(0, '#5fb3bb'); gr.addColorStop(0.12, '#2f8b9e'); gr.addColorStop(0.45, '#145a7a'); gr.addColorStop(1, '#06263f');
    ctx.fillStyle = gr; ctx.fillRect(0, hy - 4, W, H - hy + 6);
    /* 遠くは水にかすむ（氷河の水中の壁がうっすら） */
    var zc = 240 - cam.z;
    if (zc > 10) {
      var ys = hy, ye = Math.min(H, hy + cam.f * 60 / zc);
      var g2 = ctx.createLinearGradient(0, ys, 0, ye);
      g2.addColorStop(0, 'rgba(110,190,205,0.25)'); g2.addColorStop(1, 'rgba(40,110,150,0)');
      ctx.fillStyle = g2; ctx.fillRect(0, ys, W, ye - ys);
    }
    /* 光の筋（水面のゆらぎで動く） */
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 9; i++) {
      var bx = W * ((i * 0.137 + 0.05) % 1) + 40 * Math.sin(t * 0.3 + i * 1.7);
      var w = 18 + 30 * ((i * 0.31) % 1), len = (H - hy) * (0.6 + 0.4 * ((i * 0.53) % 1));
      var al = (0.05 + 0.04 * Math.sin(t * 0.9 + i * 2.3)) * uw;
      var g3 = ctx.createLinearGradient(0, hy, 0, hy + len);
      g3.addColorStop(0, 'rgba(170,240,240,' + al.toFixed(3) + ')'); g3.addColorStop(1, 'rgba(170,240,240,0)');
      ctx.fillStyle = g3;
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.5, hy); ctx.lineTo(bx + w * 0.5, hy);
      ctx.lineTo(bx + w * 0.5 + len * 0.32 + w, hy + len); ctx.lineTo(bx - w * 0.5 + len * 0.32 - w * 0.5, hy + len);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    /* 氷山の水の中の部分 */
    if (drawBerg) drawBerg(uw);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = uw;
    /* ただよう小さな粒 */
    ctx.fillStyle = 'rgba(210,240,245,0.5)';
    for (i = 0; i < snow.length; i++) {
      var s = snow[i];
      var px = ((s.x + t * 0.004 * s.s) % 1) * W, py = hy + ((s.y + t * 0.006 * s.s + 0.02 * Math.sin(t * 0.5 + s.ph)) % 1) * (H - hy);
      var r = s.s * (0.6 + s.z);
      ctx.globalAlpha = uw * (0.25 + 0.4 * s.z);
      ctx.fillRect(px, py, r, r);
    }
    ctx.globalAlpha = uw;
    /* 水面を下から見た明るいゆらぎの帯 */
    var g4 = ctx.createLinearGradient(0, hy - 2, 0, hy + 16);
    g4.addColorStop(0, 'rgba(225,250,250,0.85)'); g4.addColorStop(0.25, 'rgba(160,225,230,0.45)'); g4.addColorStop(1, 'rgba(120,200,210,0)');
    ctx.fillStyle = g4;
    ctx.beginPath();
    ctx.moveTo(0, hy + 18);
    for (x = 0; x <= W + 20; x += 20) ctx.lineTo(x, hy + UW.edge(x, t) - 1);
    ctx.lineTo(W, hy + 18); ctx.closePath(); ctx.fill();
    /* 境目の線 */
    ctx.strokeStyle = 'rgba(240,252,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (x = 0; x <= W + 20; x += 20) { var yy = hy + UW.edge(x, t); if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
    ctx.stroke();
    ctx.restore();
  };
})(window);
