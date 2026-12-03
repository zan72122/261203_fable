/* パラバルーン — 空気の流れ・砂ぼこり・きらめき・さわってねの手 */
(function (g) {
  'use strict';
  var PB = g.PB, cam = PB.cam, W = PB.W;
  var o = [0, 0, 0], o2 = [0, 0, 0];
  var MAXS = 90, MAXD = 60, MAXG = 14;
  var Fx = PB.Fx = {
    st: [], du: [], gl: [], rnd: PB.rng(99), acc: 0, hintA: 0, hintT: 0, glintT: 0, openK: 0
  };

  /* 空気のすじ：dir=-1 で中心へ（入る）、+1 で外へ（出る） */
  function spawnStreak(rimR, dir, rimZ) {
    if (Fx.st.length >= MAXS) return;
    var r = Fx.rnd, th = r() * 6.2832;
    Fx.st.push({
      th: th, c: Math.cos(th), s: Math.sin(th),
      rho: dir < 0 ? rimR + 0.9 + r() * 2.0 : rimR - 0.6 + r() * 0.5,
      z: 0.15 + r() * Math.max(0.25, rimZ - 0.35), v: (dir < 0 ? -(3.6 + r() * 2.4) : 1.8 + r() * 1.6),
      len: 0.45 + r() * 0.6, life: 0, max: dir < 0 ? 0.95 : 1.1, w: 0.6 + r() * 0.8, dir: dir, rim: rimR
    });
  }
  function spawnDust(rimR, strong) {
    if (Fx.du.length >= MAXD) return;
    var r = Fx.rnd, th = r() * 6.2832;
    Fx.du.push({
      c: Math.cos(th), s: Math.sin(th), rho: rimR + 0.15 + r() * 0.3, z: 0.05 + r() * 0.1,
      v: (0.6 + r() * 1.4) * strong, vz: 0.15 + r() * 0.35, life: 0, max: 0.9 + r() * 0.8, size: 0.16 + r() * 0.22
    });
  }
  Fx.burstDust = function (rimR, n, strong) { for (var i = 0; i < n; i++) spawnDust(rimR, strong); };

  Fx.update = function (dt, cloth, G) {
    var i, p, q = cloth.Q, open = cloth.rimZ > 0.25;
    this.openK = PB.smooth(0.15, 0.55, cloth.rimZ);
    /* 流量に応じてすじを出す */
    var rate = 0;
    if (open && q > 8) rate = Math.min(60, 14 + q * 0.16);
    else if (open && q < -6) rate = Math.min(16, -q * 0.10);
    this.acc += rate * dt;
    while (this.acc >= 1) { this.acc -= 1; spawnStreak(cloth.rimR, q > 0 ? -1 : 1, cloth.rimZ); }
    for (i = this.st.length - 1; i >= 0; i--) {
      p = this.st[i]; p.life += dt;
      var near = Math.max(0.35, Math.min(1.6, 2.2 / Math.max(0.6, Math.abs(p.rho - p.rim) + 0.6)));
      p.rho += p.v * near * dt;
      if (p.life > p.max || p.rho < p.rim - 2.4 || p.rho < 0.5) this.st.splice(i, 1);
    }
    for (i = this.du.length - 1; i >= 0; i--) {
      p = this.du[i]; p.life += dt; p.rho += p.v * dt; p.z += p.vz * dt; p.v *= (1 - 2.2 * dt); p.vz *= (1 - 1.5 * dt);
      if (p.life > p.max) this.du.splice(i, 1);
    }
    /* ドームができたときの、布のきらめき */
    if (G.mode === 'show' && G.modeT < 7) {
      this.glintT -= dt;
      if (this.glintT <= 0 && this.gl.length < MAXG) {
        this.glintT = 0.10 + this.rnd() * 0.16;
        this.gl.push({ col: (this.rnd() * 96) | 0, ring: 3 + ((this.rnd() * 17) | 0), life: 0, max: 0.7 + this.rnd() * 0.6, size: 0.7 + this.rnd() * 0.8 });
      }
    }
    for (i = this.gl.length - 1; i >= 0; i--) { p = this.gl[i]; p.life += dt; if (p.life > p.max) this.gl.splice(i, 1); }
    /* ヒントの手 */
    var want = (G.mode === 'idle' && !G.autoHold && G.pointers === 0 && G.idle > (G.everGiant ? 5 : 2.2)) ? 1 : 0;
    this.hintA += (want - this.hintA) * (1 - Math.exp(-dt * (want ? 2.5 : 8)));
    this.hintT += dt;
  };

  /* すじは、外から縁の下へ吸いこまれる風（しなやかな白い線） */
  Fx.drawStreaks = function (ctx, far) {
    var i, p, m = [0, 0, 0], openK = this.openK;
    if (openK < 0.03) return;
    ctx.lineCap = 'round';
    for (i = 0; i < this.st.length; i++) {
      p = this.st[i];
      if ((p.s > 0) !== far) continue;
      var a = Math.sin(Math.min(1, p.life / p.max) * Math.PI);
      var inside = p.rho < p.rim ? Math.max(0, 1 - (p.rim - p.rho) / 2.6) : 1;
      a *= inside * 0.7 * openK; if (a < 0.02) continue;
      var tail = p.rho + (p.dir < 0 ? p.len : -p.len) * 1.5;
      var wob = Math.sin(p.life * 5 + p.th * 7) * 0.10;
      cam.project(p.c * p.rho, p.s * p.rho, p.z, o);
      cam.project(p.c * tail, p.s * tail, p.z + 0.14 + wob, o2);
      cam.project(p.c * (p.rho + tail) * 0.5, p.s * (p.rho + tail) * 0.5, p.z - 0.10 + wob, m);
      var sc = cam.f / o[2];
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.45).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, sc * 0.075 * p.w);
      ctx.beginPath(); ctx.moveTo(o2[0], o2[1]); ctx.quadraticCurveTo(m[0], m[1], o[0], o[1]); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.8, sc * 0.026 * p.w);
      ctx.beginPath(); ctx.moveTo((o2[0] + m[0]) * 0.5, (o2[1] + m[1]) * 0.5); ctx.quadraticCurveTo(m[0], m[1], o[0], o[1]); ctx.stroke();
    }
  };
  Fx.drawDust = function (ctx, far) {
    var i, p;
    for (i = 0; i < this.du.length; i++) {
      p = this.du[i];
      if ((p.s > 0) !== far) continue;
      var t = p.life / p.max, a = (1 - t) * 0.20;
      cam.project(p.c * p.rho, p.s * p.rho, p.z, o);
      var r = cam.f / o[2] * p.size * (0.6 + t * 1.6);
      ctx.fillStyle = 'rgba(226,205,165,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(o[0], o[1], r, 0, 6.2832); ctx.fill();
    }
  };
  Fx.drawGlints = function (ctx, ren) {
    var i, p, NT = ren.NT;
    for (i = 0; i < this.gl.length; i++) {
      p = this.gl[i];
      var q = p.ring * NT + p.col;
      if (!ren.QF[q] || ren.QL[q] < 0.95) continue;
      var x = ren.QX[q], y = ren.QY[q], t = p.life / p.max, a = Math.sin(t * Math.PI);
      var r = (5 + 9 * p.size) * a;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * a).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
    }
  };

  /* 「ここをさわって、そのまま」：指でおさえる手と、ひろがる輪 */
  Fx.drawHint = function (ctx, VW, VH) {
    var A = this.hintA; if (A < 0.02) return;
    var t = (this.hintT % 2.6) / 2.6;
    var press = PB.smooth(0.10, 0.22, t) * (1 - PB.smooth(0.80, 0.92, t));
    var u = Math.min(VW, VH) / 1024;
    var x = VW * 0.5, y = VH * 0.865, s = 62 * u;
    ctx.save();
    ctx.globalAlpha = A;
    /* 輪 */
    var k, ph;
    for (k = 0; k < 2; k++) {
      ph = ((this.hintT * 0.9 + k * 0.5) % 1);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - ph) * press).toFixed(3) + ')';
      ctx.lineWidth = 5 * u;
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.55, s * (0.45 + ph * 0.9), s * (0.45 + ph * 0.9) * 0.55, 0, 0, 6.2832); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,' + (0.30 + 0.25 * press).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(x, y - s * 0.55, s * 0.42, s * 0.23, 0, 0, 6.2832); ctx.fill();
    /* 手（ひとさし指） */
    ctx.translate(x + s * 0.16, y - s * 0.50 + (1 - press) * s * 0.34);
    ctx.rotate(-0.26);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand(fill, stroke, lw) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.13, 0);
      ctx.lineTo(-s * 0.13, s * 0.62); ctx.quadraticCurveTo(-s * 0.36, s * 0.52, -s * 0.44, s * 0.70);
      ctx.quadraticCurveTo(-s * 0.40, s * 1.16, -s * 0.06, s * 1.36);
      ctx.lineTo(s * 0.52, s * 1.36); ctx.quadraticCurveTo(s * 0.66, s * 1.0, s * 0.62, s * 0.70);
      ctx.quadraticCurveTo(s * 0.60, s * 0.56, s * 0.40, s * 0.58);
      ctx.quadraticCurveTo(s * 0.30, s * 0.50, s * 0.13, s * 0.54);
      ctx.lineTo(s * 0.13, 0); ctx.quadraticCurveTo(0, -s * 0.16, -s * 0.13, 0);
      ctx.closePath();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    }
    hand(null, 'rgba(90,60,50,0.55)', 7 * u);
    hand('#fff8ef', null, 0);
    ctx.strokeStyle = 'rgba(200,160,140,0.8)'; ctx.lineWidth = 2.4 * u;
    ctx.beginPath(); ctx.moveTo(s * 0.14, s * 0.62); ctx.lineTo(s * 0.14, s * 0.80); ctx.moveTo(s * 0.38, s * 0.66); ctx.lineTo(s * 0.38, s * 0.82); ctx.stroke();
    ctx.restore();
  };
})(window);
