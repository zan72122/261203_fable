/* ロケット打ち上げ — 手もとの台（大きなボタンと色のランプ） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, TAU = U.TAU;
  var pn = RK.panel = {
    lamps: [0, 0, 0, 0],      /* それぞれの明るさ 0..1 */
    btnCol: 'white', btnGlow: 0.3, press: 0, hint: 0, pulse: 0, show: 1
  };
  pn.LAMP = [[60, 235, 110], [255, 222, 60], [255, 145, 40], [255, 62, 48]];
  pn.LAMPKEY = ['green', 'yellow', 'orange', 'red'];

  pn.layout = function () {
    var W = V.W, H = V.H, u = Math.min(W, H) / 10.5;
    this.u = u;
    if (V.portrait) { this.cx = W * 0.5; this.cy0 = H - 1.55 * u; }
    else { this.cx = W - 2.75 * u; this.cy0 = H - 1.45 * u; }
    this.br = 0.86 * u;                       /* ボタンの半径 */
    this.w = 4.6 * u; this.h = 3.2 * u;
    this.place();
  };

  /* 打ち上げの間は下へしまう */
  pn.place = function () {
    var k = U.easeInOut(this.show);
    this.cy = this.cy0 + (1 - k) * (this.h + this.u * 1.4);
    this.bx = this.cx; this.by = this.cy + 0.32 * this.u;
  };
  pn.hit = function (x, y) {
    if (this.show < 0.6) return false;
    var dx = x - this.bx, dy = y - this.by;
    if (dx * dx + dy * dy < Math.pow(this.br * 2.0, 2)) return true;
    return x > this.cx - this.w / 2 - this.u * 0.3 && x < this.cx + this.w / 2 + this.u * 0.3 && y > this.cy - this.h * 0.55;
  };

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  pn.draw = function (ctx) {
    this.place();
    if (this.show < 0.003) return;
    var u = this.u, cx = this.cx, cy = this.cy, W2 = this.w / 2, t = RK.time || 0;
    var night = RK.sky.env.night;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    /* 台の影 */
    var top = cy - this.h * 0.5, x0 = cx - W2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, x0 - u * 0.12, top + u * 0.1, this.w + u * 0.24, this.h + u, u * 0.4); ctx.fill();
    /* 台（金属の箱） */
    var lg = ctx.createLinearGradient(0, top, 0, top + this.h);
    var k = 1 - night * 0.55;
    lg.addColorStop(0, U.rgb([118 * k, 126 * k, 136 * k])); lg.addColorStop(0.08, U.rgb([86 * k, 93 * k, 102 * k])); lg.addColorStop(1, U.rgb([52 * k, 57 * k, 64 * k]));
    ctx.fillStyle = lg; rr(ctx, x0, top, this.w, this.h + u, u * 0.35); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = Math.max(1, u * 0.03); rr(ctx, x0 + 1, top + 1, this.w - 2, this.h + u, u * 0.34); ctx.stroke();
    /* ねじ */
    ctx.fillStyle = 'rgba(30,32,36,0.6)';
    [[x0 + u * 0.3, top + u * 0.3], [x0 + this.w - u * 0.3, top + u * 0.3]].forEach(function (q) { ctx.beginPath(); ctx.arc(q[0], q[1], u * 0.07, 0, TAU); ctx.fill(); });

    /* ランプ（色の順番がわかるように、消えていても色ガラスが見える） */
    var ly = cy - 0.92 * u, lr = 0.3 * u;
    for (var i = 0; i < 4; i++) {
      var lx = cx + (i - 1.5) * 0.98 * u, c = this.LAMP[i], on = this.lamps[i];
      ctx.fillStyle = '#c9ced4'; ctx.beginPath(); ctx.arc(lx, ly, lr * 1.28, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5d636b'; ctx.beginPath(); ctx.arc(lx, ly, lr * 1.12, 0, TAU); ctx.fill();
      var lgr = ctx.createRadialGradient(lx - lr * 0.3, ly - lr * 0.35, lr * 0.1, lx, ly, lr);
      var dk = 0.32 + 0.68 * on;
      lgr.addColorStop(0, U.rgb([Math.min(255, c[0] * dk + 120 * on + 30), Math.min(255, c[1] * dk + 120 * on + 30), Math.min(255, c[2] * dk + 120 * on + 30)]));
      lgr.addColorStop(0.7, U.rgb([c[0] * dk, c[1] * dk, c[2] * dk]));
      lgr.addColorStop(1, U.rgb([c[0] * dk * 0.6, c[1] * dk * 0.6, c[2] * dk * 0.6]));
      ctx.fillStyle = lgr; ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(lx - lr * 0.32, ly - lr * 0.4, lr * 0.32, lr * 0.18, -0.5, 0, TAU); ctx.fill();
      if (on > 0.02) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = on;
        var gs = lr * 4.2; ctx.drawImage(RK.spr.glows[this.LAMPKEY[i]], lx - gs, ly - gs, gs * 2, gs * 2);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    }

    /* 大きなボタン */
    var bx = this.bx, by = this.by, br = this.br, pr = this.press;
    /* 合図の輪 */
    if (this.hint > 0.01) {
      for (var j = 0; j < 2; j++) {
        var ph = (t * 0.8 + j * 0.5) % 1;
        ctx.strokeStyle = 'rgba(255,255,255,' + (this.hint * 0.7 * (1 - ph)).toFixed(3) + ')';
        ctx.lineWidth = u * 0.09 * (1 - ph * 0.6);
        ctx.beginPath(); ctx.arc(bx, by, br * (1.2 + ph * 0.9), 0, TAU); ctx.stroke();
      }
    }
    /* 台座（黄色と黒の縁） */
    ctx.fillStyle = '#1f2125'; ctx.beginPath(); ctx.arc(bx, by + u * 0.06, br * 1.3, 0, TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(bx, by, br * 1.24, 0, TAU); ctx.clip();
    ctx.fillStyle = '#e2b62f'; ctx.fillRect(bx - br * 1.3, by - br * 1.3, br * 2.6, br * 2.6);
    ctx.fillStyle = '#25262a';
    for (var s = -6; s <= 6; s++) {
      ctx.beginPath(); var sx = bx + s * br * 0.36;
      ctx.moveTo(sx, by - br * 1.3); ctx.lineTo(sx + br * 0.18, by - br * 1.3); ctx.lineTo(sx + br * 0.18 + br * 1.3, by + br * 1.3); ctx.lineTo(sx + br * 1.3, by + br * 1.3); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#b9bfc6'; ctx.beginPath(); ctx.arc(bx, by, br * 1.06, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3c4047'; ctx.beginPath(); ctx.arc(bx, by + u * 0.02, br * 0.98, 0, TAU); ctx.fill();
    /* ボタンの頭（中に明かり） */
    var col = RK.spr.COL[this.btnCol] || RK.spr.COL.white, gl = U.clamp(this.btnGlow, 0, 1);
    var oy = pr * br * 0.1, rB = br * (0.92 - pr * 0.03);
    var dg = ctx.createRadialGradient(bx - rB * 0.3, by - rB * 0.38 + oy, rB * 0.08, bx, by + oy, rB);
    var base = [Math.min(255, 190 + col[0] * 0.25 * gl + 40 * gl), Math.min(255, 70 + col[1] * 0.6 * gl), Math.min(255, 60 + col[2] * 0.6 * gl)];
    if (this.btnCol === 'white') base = [Math.min(255, 200 + 55 * gl), 64 + 90 * gl, 56 + 70 * gl];
    dg.addColorStop(0, U.rgb([Math.min(255, base[0] + 50), Math.min(255, base[1] + 80), Math.min(255, base[2] + 70)]));
    dg.addColorStop(0.55, U.rgb(base));
    dg.addColorStop(1, U.rgb([base[0] * 0.55, base[1] * 0.45, base[2] * 0.45]));
    ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(bx, by + oy, rB, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.55 - pr * 0.25).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(bx - rB * 0.28, by - rB * 0.42 + oy, rB * 0.45, rB * 0.22, -0.35, 0, TAU); ctx.fill();
    if (gl > 0.02) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = gl * 0.8;
      var gs2 = br * 2.4; ctx.drawImage(RK.spr.glows[this.btnCol] || RK.spr.glows.white, bx - gs2, by + oy - gs2, gs2 * 2, gs2 * 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };
})(window);
