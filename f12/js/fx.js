/* パラバルーン — 空気の流れ・砂ぼこり・きらめき・さわってねの手 */
(function (g) {
  'use strict';
  var PB = g.PB, cam = PB.cam, W = PB.W;
  var o = [0, 0, 0], o2 = [0, 0, 0];
  var MAXS = 90, MAXD = 60, MAXG = 14;
  var Fx = PB.Fx = {
    st: [], du: [], gl: [], sr: [], tc: [], rnd: PB.rng(99), acc: 0, hintA: 0, hintT: 0, glintT: 0, openK: 0
  };
  var MAXR = 40;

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

  /* 色の区画を持ち上げたとき：その向きから布の下へ風がすいこまれ、足もとの砂が少し舞う */
  Fx.puff = function (th, amp) {
    var r = this.rnd, i, rim = W.Rc * W.rFlat, n = Math.round(5 + 4 * amp);
    for (i = 0; i < n && this.st.length < MAXS; i++) {
      var a = th + (r() - 0.5) * 0.75;
      this.st.push({ th: a, c: Math.cos(a), s: Math.sin(a), rho: rim + 0.6 + r() * 1.6, z: 0.2 + r() * 0.8,
        v: -(3.2 + r() * 2.2), len: 0.45 + r() * 0.5, life: 0, max: 0.8 + r() * 0.3, w: 0.6 + r() * 0.7, dir: -1, rim: rim, own: 1 });
    }
    for (i = 0; i < 4 && this.du.length < MAXD; i++) {
      var b = th + (r() - 0.5) * 0.7;
      this.du.push({ c: Math.cos(b), s: Math.sin(b), rho: rim + 0.2 + r() * 0.3, z: 0.05, v: 0.5 + r() * 0.8,
        vz: 0.2 + r() * 0.3, life: 0, max: 0.8 + r() * 0.6, size: 0.14 + r() * 0.16 });
    }
  };

  /* 「あたり」：予兆の色をさわっていたら、その子たちの上にきらきら */
  Fx.stars = function (th, gi) {
    var r = this.rnd, i, rim = W.Rc * W.rFlat, c = PB.PAL[PB.colorOf(gi)];
    for (i = 0; i < 12 && this.sr.length < MAXR; i++) {
      var a = th + (r() - 0.5) * 0.75, rho = rim + (r() - 0.4) * 1.0;
      this.sr.push({ x: Math.cos(a) * rho, y: Math.sin(a) * rho, z: 1.1 + r() * 0.9, vz: 0.5 + r() * 0.6,
        life: -r() * 0.3, max: 1.1 + r() * 0.5, size: 0.17 + r() * 0.13, ph: r() * 6.28,
        col: 'rgba(' + ((c[0] + 255) >> 1) + ',' + ((c[1] + 255) >> 1) + ',' + ((c[2] + 255) >> 1) + ',' });
    }
  };
  Fx.drawStars = function (ctx) {
    var i, p;
    for (i = 0; i < this.sr.length; i++) {
      p = this.sr[i];
      if (p.life <= 0) continue;
      var t = p.life / p.max, a = Math.sin(Math.min(1, t) * Math.PI);
      cam.project(p.x, p.y, p.z, o);
      var r = cam.f / o[2] * p.size * (0.7 + 0.3 * Math.sin(p.life * 14 + p.ph)) * (0.5 + 0.5 * a), x = o[0], y = o[1];
      if (r < 1) continue;
      ctx.fillStyle = p.col + (0.9 * a).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, 6.2832); ctx.fill();
    }
  };

  /* さわった所に、小さな白い輪（どこをさわっても、ちゃんと届いたとわかるように） */
  Fx.touch = function (x, y) { if (this.tc.length < 8) this.tc.push({ x: x, y: y, life: 0 }); };
  Fx.drawTouches = function (ctx) {
    var i, p, u = Math.min(cam.W, cam.Hs) / 1024;
    for (i = 0; i < this.tc.length; i++) {
      p = this.tc[i];
      var t = p.life / 0.55, a = 1 - t;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')';
      ctx.lineWidth = 5 * u * a + 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, (14 + 46 * PB.easeOut(t)) * u, 0, 6.2832); ctx.stroke();
    }
  };

  /* 落ち葉：空気が動くと、いっしょに吸いこまれたり吹き出されたりする */
  var LEAFC = ['#e9bf3c', '#f0cf58', '#e08a3a', '#c9643a', '#d9a53a'];
  Fx.leaves = [];
  (function () {
    var r = PB.rng(31), i;
    for (i = 0; i < 18; i++) {
      var th = r() * 6.2832;
      Fx.leaves.push({ c: Math.cos(th), s: Math.sin(th), rho: W.Rc * W.rFlat + 0.7 + r() * 4.2, z: 0, vr: 0, rot: r() * 6.28, spin: 0,
        col: LEAFC[(r() * LEAFC.length) | 0], a: 1, hid: false, sz: 0.065 + r() * 0.04, ph: r() * 6.28 });
    }
  })();
  function updateLeaves(dt, cloth, G) {
    var L = Fx.leaves, i, p, open = cloth.rimZ > 0.3, q = open ? cloth.Q : 0, rim = cloth.rimR;
    for (i = 0; i < L.length; i++) {
      p = L[i];
      if (p.hid) {
        p.a = Math.max(0, p.a - dt * 4);
        /* 空気が出てくるとき、いっしょに外へ */
        if (open && cloth.Q < -12 && Fx.rnd() < dt * 1.5) { p.hid = false; p.rho = rim + 0.1; p.vr = 2 + Fx.rnd() * 2.5; p.z = 0.25; }
        else if (G.mode === 'play' && G.A < 0.02 && cloth.dome < 0.1 && Fx.rnd() < dt * 0.5) {
          p.hid = false; p.rho = rim + 2.5 + Fx.rnd() * 3; p.vr = -0.6; p.z = 0.1;
        }
        continue;
      }
      p.a = Math.min(1, p.a + dt * 2);
      var u = -q / (6.2832 * Math.max(p.rho, 2) * 1.3);          // その場所の風の速さ
      if (u < -6) u = -6; else if (u > 5) u = 5;
      var d = p.rho - rim, reach = Math.max(0, 1 - Math.max(0, d - 0.5) / 4.5);
      u *= reach;
      var windy = Math.abs(u) > 0.35;
      p.vr += ((windy ? u * 0.85 : 0) - p.vr) * Math.min(1, dt * (windy ? 2.6 : 5));
      p.rho += p.vr * dt;
      var zt = windy ? Math.min(0.55, Math.abs(u) * 0.13) + Math.sin(G.time * 7 + p.ph) * 0.06 : 0;
      p.z += (Math.max(0, zt) - p.z) * Math.min(1, dt * 5);
      p.spin = p.vr * 3; p.rot += p.spin * dt;
      if (p.rho < rim - 0.4 && open) p.hid = true;
      if (!open && p.rho < rim + 0.45) { p.rho = rim + 0.45; p.vr = Math.max(p.vr, 0.3); }   // 布の上にはのらない
      if (p.rho > 16) p.rho = 16;
    }
  }
  Fx.drawLeaves = function (ctx, far) {
    var L = this.leaves, i, p;
    for (i = 0; i < L.length; i++) {
      p = L[i];
      if (p.a < 0.03 || (p.s > 0) !== far) continue;
      cam.project(p.c * p.rho, p.s * p.rho, p.z + 0.01, o);
      var k = cam.f / o[2], r = k * p.sz;
      if (r < 0.8) continue;
      ctx.globalAlpha = p.a;
      if (p.z > 0.03) {
        cam.project(p.c * p.rho + p.z * 0.9, p.s * p.rho + p.z * 0.4, 0, o2);
        ctx.fillStyle = 'rgba(64,48,84,0.22)';
        ctx.beginPath(); ctx.ellipse(o2[0], o2[1], r, r * 0.35, 0, 0, 6.2832); ctx.fill();
      }
      ctx.fillStyle = p.col;
      var fl = p.z > 0.03 ? 0.3 + 0.5 * Math.abs(Math.sin(p.rot * 1.7)) : 0.42;
      ctx.beginPath(); ctx.ellipse(o[0], o[1], r, r * fl, p.rot, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  Fx.update = function (dt, cloth, G) {
    updateLeaves(dt, cloth, G);
    var i, p, q = cloth.Q, open = cloth.rimZ > 0.25;
    this.openK = PB.smooth(0.15, 0.55, cloth.rimZ);
    /* 流量に応じてすじを出す */
    var rate = 0;
    if (G.mode === 'play') rate = 0;                      // 手番の風は Fx.puff で、その向きだけに出す
    else if (open && q > 8) rate = Math.min(60, 14 + q * 0.16);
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
    for (i = this.sr.length - 1; i >= 0; i--) {
      p = this.sr[i]; p.life += dt; if (p.life > 0) { p.z += p.vz * dt; p.vz *= (1 - 1.2 * dt); }
      if (p.life > p.max) this.sr.splice(i, 1);
    }
    for (i = this.tc.length - 1; i >= 0; i--) { p = this.tc[i]; p.life += dt; if (p.life > 0.55) this.tc.splice(i, 1); }
    /* ヒントの手 */
    var want = G.hintWant;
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
