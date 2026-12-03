/* 氷山が生まれる — 氷河の前を飛ぶカモメ（ミツユビカモメのような白い鳥） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, V = IB.view, cam = IB.cam;
  var BD = IB.birds = { list: [] };
  BD.init = function () {
    BD.list = [];
    var r = U.rng(88);
    for (var i = 0; i < 5; i++) {
      BD.list.push({ cx: (r() - 0.5) * 160, cz: 150 + r() * 70, y: 25 + r() * 35, R: 15 + r() * 30, sp: (0.12 + r() * 0.12) * (r() < 0.5 ? 1 : -1),
        a: r() * 6.28, ph: r() * 6.28, fl: 4.5 + r() * 1.5, glide: 0 });
    }
  };
  BD.scare = function () { for (var i = 0; i < BD.list.length; i++) { BD.list[i].sp *= 1.8; BD.list[i].y += 6; } };
  BD.update = function (dt) {
    for (var i = 0; i < BD.list.length; i++) {
      var b = BD.list[i];
      b.a += b.sp * dt;
      b.sp = U.approach(b.sp, Math.sign(b.sp) * 0.18, 0.2, dt);
      b.ph += dt * b.fl * (b.glide > 0 ? 0.15 : 1);
      b.glide -= dt; if (b.glide < -2.5 && Math.random() < dt * 0.5) b.glide = 1.5 + Math.random() * 2;
    }
  };
  var P = {};
  BD.draw = function (ctx, base) {
    var bs = base.s;
    for (var i = 0; i < BD.list.length; i++) {
      var b = BD.list[i];
      var x = b.cx + Math.cos(b.a) * b.R, z = b.cz + Math.sin(b.a) * b.R * 0.6, y = b.y + 3 * Math.sin(b.a * 2.3);
      cam.P(x, y, z, P);
      if (P.d < 5) continue;
      var s = P.s * bs, X = (P.x + base.ox) * bs, Y = P.y * bs;
      var span = 0.55 * s, fl = b.glide > 0 ? 0.15 : Math.sin(b.ph);
      var dir = Math.cos(b.a) * b.sp > 0 ? 1 : -1;
      if (span < 1.2) continue;
      ctx.save(); ctx.translate(X, Y); ctx.scale(dir, 1);
      ctx.strokeStyle = 'rgba(240,244,246,0.95)'; ctx.lineWidth = Math.max(1, span * 0.14); ctx.lineCap = 'round';
      var wy = -fl * span * 0.45;
      ctx.beginPath(); ctx.moveTo(-span, wy); ctx.quadraticCurveTo(-span * 0.45, wy * 0.2 - span * 0.12, 0, 0);
      ctx.quadraticCurveTo(span * 0.45, wy * 0.2 - span * 0.12, span, wy); ctx.stroke();
      /* 翼の先は黒い */
      ctx.strokeStyle = 'rgba(40,44,50,0.9)';
      ctx.beginPath(); ctx.moveTo(-span, wy); ctx.lineTo(-span * 0.82, wy * 0.85); ctx.moveTo(span, wy); ctx.lineTo(span * 0.82, wy * 0.85); ctx.stroke();
      ctx.fillStyle = 'rgba(250,250,250,0.95)';
      ctx.beginPath(); ctx.ellipse(span * 0.05, span * 0.02, span * 0.28, span * 0.08, 0, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  };
})(window);
