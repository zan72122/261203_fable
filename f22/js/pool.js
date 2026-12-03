/* 間欠泉 — 湯だまりの水面（水位・波紋・泡・盛り上がり・ドーム） */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U, V = GY.view, LD = GY.land;
  var N = 72;
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  var P = GY.pool = {
    lev: 0,                 /* 水位（0=満水、負=穴へ引いている） */
    mound: 0, moundV: 0,    /* 噴き口の上の盛り上がり（m） */
    dome: 0, domeR: 1.5,    /* 噴く直前の大きなドーム */
    boil: 0,                /* 湯のわき立ち 0..1 */
    swirl: 0,               /* 湯が穴へ引くときのうず */
    ripples: [], bubbles: [], streaks: [],
    ptsL: [], pts0: [],
    t: 0,
    init: function () {
      var r = U.rng(5);
      this.streaks.length = 0;
      for (var i = 0; i < 46; i++) {
        var th = r() * U.TAU, rr = Math.sqrt(r()) * 5.0;
        this.streaks.push({ x: Math.cos(th) * rr, z: Math.sin(th) * rr, ph: r() * 10, sp: 0.4 + r() * 0.9, len: 0.4 + r() * 0.9 });
      }
      for (var k = 0; k < N; k++) { this.ptsL.push({ x: 0, y: 0 }); this.pts0.push({ x: 0, y: 0 }); }
    },
    /* 盛り上がりを押し上げる（タップ・自然な息づき） */
    kick: function (a) { this.moundV += a; },
    ripple: function (x, z, amp, speed) {
      if (this.ripples.length > 40) this.ripples.shift();
      this.ripples.push({ x: x, z: z, r: 0.05, v: speed || 1.6, a: amp, t: 0 });
    },
    bubble: function (big) {
      var th = Math.random() * U.TAU, rr = Math.sqrt(Math.random()) * (big ? 1.4 : 1.9);
      this.bubbles.push({ x: Math.cos(th) * rr, z: Math.sin(th) * rr * 0.8, r: big ? U.rand(0.18, 0.34) : U.rand(0.07, 0.17), t: 0, L: big ? U.rand(0.5, 0.9) : U.rand(0.35, 0.7) });
    },
    update: function (dt) {
      this.t += dt;
      /* ばね：持ち上がって、少し沈んで、もどる */
      var w = U.TAU * 0.85, ze = 0.3, n = 3, h = dt / n;
      for (var s = 0; s < n; s++) {
        var prev = this.mound;
        this.moundV += (-w * w * this.mound - 2 * ze * w * this.moundV) * h;
        this.mound += this.moundV * h;
        if (prev > 0.06 && this.mound <= 0.06 && this.moundV < -0.3) {
          var amp = Math.min(1, -this.moundV / 2.5);
          this.ripple(0, 0, 0.5 + amp, 1.5 + amp);
          this.ripple(0, 0, 0.3 + amp * 0.5, 1.0);
          if (GY.steam) GY.steam.ventPuff(0.4 + amp, 1.0 + amp);
          if (GY.audio) GY.audio.slosh(amp);
        }
      }
      if (this.mound < -0.25) this.mound = -0.25;
      /* 波紋 */
      for (var i = this.ripples.length - 1; i >= 0; i--) {
        var rp = this.ripples[i];
        rp.t += dt; rp.r += rp.v * dt;
        if (rp.t > 3.2 || rp.r > 7) this.ripples.splice(i, 1);
      }
      /* 泡 */
      for (var j = this.bubbles.length - 1; j >= 0; j--) {
        var b = this.bubbles[j];
        b.t += dt;
        if (b.t >= b.L) {
          this.bubbles.splice(j, 1);
          if (this.lev > -0.3) {
            this.ripple(b.x, b.z, 0.25 + b.r * 1.2, 0.9 + b.r * 2);
            if (GY.steam) GY.steam.surfacePuff(V.vx + b.x, V.vz + b.z, 0.25 + b.r * 1.5, 0.5);
            if (GY.audio) GY.audio.blub(b.r);
          }
        }
      }
    },

    /* ---------- 描画 ---------- */
    outline: function (lev, out, y) {
      for (var i = 0; i < N; i++) {
        var th = i / N * U.TAU, r = LD.edgeR(lev, th);
        var x = V.vx + r * Math.cos(th), z = V.vz + r * Math.sin(th);
        out[i].x = V.sx(x, z); out[i].y = V.sy(y, z);
      }
    },
    path: function (ctx, pts) {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < N; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    },
    draw: function (ctx) {
      var lev = this.lev, t = this.t, f = V.f, E = V.E, vz = V.vz;
      this.outline(lev, this.ptsL, lev);
      var drained = lev < -0.015;
      if (drained) {
        /* 水が引いたとき：奥の内壁（ぬれた珪華）が見える */
        this.outline(lev, this.pts0, 0);
        ctx.fillStyle = '#7d9396';
        this.path(ctx, this.pts0); ctx.fill();
      }
      ctx.save();
      if (drained) { this.path(ctx, this.pts0); ctx.clip(); }
      this.path(ctx, this.ptsL); ctx.clip();
      var wt = LD.wt, dy = f * (-lev) / vz;
      ctx.drawImage(LD.waterTex, wt.x, wt.y + dy, wt.w, wt.h);
      /* 噴き口のまわりのわき立ち（明るい湯が上がってくる） */
      if (this.boil > 0.02) {
        var cxv = V.sx(V.vx, vz), cyv = V.sy(lev, vz), rr = f * 1.9 / vz;
        var gr = ctx.createRadialGradient(cxv, cyv, 0, cxv, cyv, rr);
        gr.addColorStop(0, U.rgba(120, 214, 226, 0.5 * this.boil));
        gr.addColorStop(1, 'rgba(120,214,226,0)');
        ctx.fillStyle = gr;
        ctx.save(); ctx.translate(cxv, cyv); ctx.scale(1, (E - lev) / vz * 1.1); ctx.translate(-cxv, -cyv);
        ctx.beginPath(); ctx.arc(cxv, cyv, rr, 0, U.TAU); ctx.fill();
        /* うごめく明暗のかたまり */
        for (var k = 0; k < 9; k++) {
          var ph = t * (0.7 + k * 0.13) + k * 2.1, rad = (0.3 + 0.7 * ((ph * 0.37) % 1)) * 1.6;
          var ang = k * 2.4 + Math.sin(ph * 0.5) * 0.6;
          var bx = cxv + Math.cos(ang) * rad * f / vz, by = cyv + Math.sin(ang) * rad * f / vz;
          var bs = f * (0.25 + 0.25 * Math.sin(ph)) / vz;
          ctx.fillStyle = k % 2 ? U.rgba(225, 245, 248, 0.22 * this.boil) : U.rgba(20, 80, 100, 0.16 * this.boil);
          ctx.beginPath(); ctx.arc(bx, by, Math.max(1, bs), 0, U.TAU); ctx.fill();
        }
        ctx.restore();
      }
      /* 風でできるさざ波（空の映りこみが細かくゆれる） */
      ctx.lineCap = 'round';
      for (var i = 0; i < this.streaks.length; i++) {
        var s = this.streaks[i], z = vz + s.z, x = V.vx + s.x + ((t * 0.25 * s.sp + s.ph) % 1.6 - 0.8);
        var sx = V.sx(x, z), sy = V.sy(lev, z), len = f * s.len / z;
        var a = Math.sin(t * s.sp * 2.1 + s.ph * 3);
        ctx.strokeStyle = a > 0 ? U.rgba(235, 246, 252, a * 0.22) : U.rgba(40, 70, 90, -a * 0.12);
        ctx.lineWidth = Math.max(0.8, f * 0.035 / z);
        ctx.beginPath(); ctx.moveTo(sx - len / 2, sy); ctx.lineTo(sx + len / 2, sy); ctx.stroke();
      }
      /* うず（湯が穴へ吸いこまれるとき） */
      if (this.swirl > 0.02) {
        var cx2 = V.sx(V.vx, vz), cy2 = V.sy(lev, vz), fs = (E - lev) / vz;
        for (var q = 0; q < 6; q++) {
          var rq = (0.4 + q * 0.3) * f / vz, a0 = -t * (2.2 - q * 0.2) + q;
          ctx.strokeStyle = U.rgba(230, 246, 250, this.swirl * (0.35 - q * 0.04));
          ctx.lineWidth = Math.max(1, f * 0.05 / vz);
          ctx.beginPath(); ctx.ellipse(cx2, cy2, rq, rq * fs, 0, a0, a0 + 2.2); ctx.stroke();
        }
      }
      /* 波紋 */
      for (var r = 0; r < this.ripples.length; r++) {
        var rp = this.ripples[r], zc = vz + rp.z;
        var amp = rp.a * Math.exp(-rp.t * 1.3) / Math.sqrt(1 + rp.r * 0.8) * U.sstep(0.05, 0.35, rp.r);
        if (amp < 0.03) continue;
        var ex = V.sx(V.vx + rp.x, zc), ey = V.sy(lev, zc), rx = f * rp.r / zc, ry = rx * (E - lev) / zc;
        var lw = Math.max(1, f * 0.06 / zc);
        ctx.lineWidth = lw;
        ctx.strokeStyle = U.rgba(236, 248, 252, Math.min(0.6, amp * 0.5));
        ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, U.TAU); ctx.stroke();
        ctx.strokeStyle = U.rgba(30, 70, 86, Math.min(0.3, amp * 0.22));
        ctx.beginPath(); ctx.ellipse(ex, ey + lw * 1.2, rx, ry, 0, 0, U.TAU); ctx.stroke();
      }
      /* 泡 */
      for (var b = 0; b < this.bubbles.length; b++) {
        var bb = this.bubbles[b], k2 = bb.t / bb.L, rr2 = bb.r * Math.sqrt(Math.sin(Math.min(1, k2 * 1.05) * Math.PI * 0.5));
        var zb = vz + bb.z, bx2 = V.sx(V.vx + bb.x, zb), by2 = V.sy(lev, zb), rs = f * rr2 / zb;
        if (rs < 0.6) continue;
        ctx.fillStyle = 'rgba(150,212,222,0.75)';
        ctx.beginPath(); ctx.ellipse(bx2, by2, rs, rs * 0.75, 0, Math.PI, U.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(245,252,255,0.85)';
        ctx.beginPath(); ctx.ellipse(bx2 + rs * 0.2, by2 - rs * 0.5, rs * 0.35, rs * 0.18, 0, 0, U.TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(40,90,105,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(bx2, by2, rs, rs * 0.32, 0, 0, Math.PI); ctx.stroke();
      }
      ctx.restore();
      /* 水ぎわ（奥側の明るい線） */
      ctx.strokeStyle = 'rgba(235,244,246,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var e = N / 2; e <= N; e++) { var pp = this.ptsL[e % N]; if (e === N / 2) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y); }
      ctx.stroke();
      /* 手前の水ぎわ（湯が引いているときは手前の縁にかくれる） */
      var nearPts = drained ? this.pts0 : this.ptsL;
      ctx.strokeStyle = drained ? 'rgba(40,60,64,0.3)' : 'rgba(70,80,80,0.25)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (var e2 = 0; e2 <= N / 2; e2++) { var p2 = nearPts[e2]; if (e2 === 0) ctx.moveTo(p2.x, p2.y + 1); else ctx.lineTo(p2.x, p2.y + 1); }
      ctx.stroke();
    },

    /* あふれた湯が流れ道を流れていく（噴いたあと） */
    flow: 0,
    drawFlow: function (ctx) {
      if (this.flow < 0.02) return;
      var chs = LD.channels, t = this.t;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var c = 0; c < chs.length; c++) {
        var pts = chs[c].pts, w = chs[c].w;
        for (var i = 0; i < pts.length - 1; i++) {
          var k = this.flow * (1 - i / (pts.length - 1) * 0.7);
          var ax = V.vx + pts[i][0], az = V.vz + pts[i][1], bx = V.vx + pts[i + 1][0], bz = V.vz + pts[i + 1][1];
          if (az < 1 || bz < 1) continue;
          var zm = (az + bz) / 2, lw = Math.max(1, V.f * w * 0.45 / zm);
          var x0 = V.sx(ax, az), y0 = V.sy(0, az), x1 = V.sx(bx, bz), y1 = V.sy(0, bz);
          /* ぬれて光る帯 */
          ctx.strokeStyle = U.rgba(196, 214, 222, 0.22 * k); ctx.lineWidth = lw;
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          /* 流れていくきらめき（ばらばらの小さな光が、またたきながら下流へ） */
          var dx = bx - ax, dz = bz - az, dl = Math.sqrt(dx * dx + dz * dz) || 1, ux = dx / dl, uz = dz / dl;
          var n = Math.ceil(dl * 2.4), gl = Math.max(0.8, lw * 0.15);
          ctx.lineWidth = gl;
          for (var j = 0; j < n; j++) {
            var h1 = hash(c * 131 + i * 17 + j), h2 = hash(c * 71 + i * 29 + j * 3 + 5), h3 = hash(c * 13 + i * 7 + j * 11 + 9);
            var s = (h1 + t * (0.9 + 0.5 * h2) / dl) % 1;
            var tw = Math.sin(t * (2.5 + 3 * h3) + h1 * 40);
            if (tw < 0.2) continue;
            var o = (h2 - 0.5) * w * 0.6, len = 0.08 + 0.16 * h3;
            var gx = ax + dx * s - uz * o, gz = az + dz * s + ux * o;
            if (gz < 1.5) continue;
            ctx.strokeStyle = U.rgba(250, 253, 254, 0.8 * k * (tw - 0.2) * U.sstep(0, 0.12, s) * U.sstep(1, 0.88, s));
            ctx.beginPath(); ctx.moveTo(V.sx(gx, gz), V.sy(0, gz)); ctx.lineTo(V.sx(gx + ux * len, gz + uz * len), V.sy(0, gz + uz * len)); ctx.stroke();
          }
        }
      }
      ctx.restore();
    },

    /* 盛り上がった水（小さな盛り上がりと、噴く直前の青いドーム） */
    drawBump: function (ctx) {
      var h = Math.max(this.mound, 0) + this.dome;
      if (h < 0.015) return;
      var r = this.dome > 0.01 ? this.domeR : 0.9 + h * 0.8;
      var lev = this.lev, vz = V.vz, vx = V.vx, f = V.f, K = 16, X = 1.7 * r;
      var top = [], foot = [], yTop = 1e9, yFoot = -1e9;
      /* 丸い泡のような形（すそは水面になめらかにつながる） */
      var pw = 0.55 + 0.25 * U.sat(1 - this.dome / 1.2);
      for (var k = -K; k <= K; k++) {
        var xs = k / K * X, u = 1 - (xs / X) * (xs / X), yw = lev + h * Math.pow(u, pw) * (0.25 + 0.75 * U.smooth(u * 1.6));
        var p = { x: V.sx(vx + xs, vz), y: V.sy(yw, vz) };
        top.push(p); if (p.y < yTop) yTop = p.y;
        var zf = vz - Math.sqrt(Math.max(0, X * X - xs * xs)) * 0.7;
        var q = { x: V.sx(vx + xs, zf), y: V.sy(lev, zf) };
        foot.push(q); if (q.y > yFoot) yFoot = q.y;
      }
      var hs = Math.max(4, yFoot - yTop);
      ctx.beginPath(); ctx.moveTo(top[0].x, top[0].y);
      for (var i = 1; i < top.length; i++) ctx.lineTo(top[i].x, top[i].y);
      for (var j = foot.length - 1; j >= 0; j--) ctx.lineTo(foot[j].x, foot[j].y);
      ctx.closePath();
      var big = U.sat(this.dome / 1.2);
      var gr = ctx.createLinearGradient(0, yTop, 0, yTop + hs);
      gr.addColorStop(0, U.rgba(228, 242, 246, 0.95));
      gr.addColorStop(0.14, U.rgba(U.lerp(160, 120, big), U.lerp(222, 232, big), U.lerp(232, 240, big), 0.95));
      gr.addColorStop(0.45, U.rgba(U.lerp(80, 40, big), U.lerp(170, 190, big), U.lerp(196, 214, big), 0.92));
      gr.addColorStop(0.8, 'rgba(40,128,158,0.55)');
      gr.addColorStop(1, 'rgba(40,128,158,0)');
      ctx.fillStyle = gr; ctx.fill();
      /* 端は空を映して白っぽい（フレネル） */
      var x0 = top[0].x, x1 = top[top.length - 1].x;
      var g2 = ctx.createLinearGradient(x0, 0, x1, 0);
      g2.addColorStop(0, 'rgba(232,244,248,0.5)'); g2.addColorStop(0.3, 'rgba(232,244,248,0.05)');
      g2.addColorStop(0.62, 'rgba(255,255,250,0.0)'); g2.addColorStop(0.85, 'rgba(255,255,250,0.18)'); g2.addColorStop(1, 'rgba(232,244,248,0.5)');
      ctx.fillStyle = g2; ctx.fill();
      /* 内側から光る青（ドームが大きいほど） */
      if (big > 0.05) {
        var mx = V.sx(vx, vz), my = yTop + hs * 0.42, rad = (x1 - x0) * 0.32;
        var g3 = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
        g3.addColorStop(0, U.rgba(110, 236, 240, 0.45 * big)); g3.addColorStop(1, 'rgba(110,236,240,0)');
        ctx.fillStyle = g3; ctx.fill();
      }
      /* 上の白いハイライト */
      ctx.strokeStyle = U.rgba(255, 255, 255, 0.35 + 0.35 * big);
      ctx.lineWidth = Math.max(1, hs * 0.04);
      ctx.beginPath();
      var a = (K * 0.45) | 0;
      for (var m = K - a; m <= K + a; m++) {
        var pt = top[m], yy = pt.y + hs * 0.07;
        if (m === K - a) ctx.moveTo(pt.x, yy); else ctx.lineTo(pt.x, yy);
      }
      ctx.stroke();
      /* ドームの肌のすじ（はじける直前） */
      if (big > 0.5) {
        ctx.strokeStyle = U.rgba(240, 252, 255, (big - 0.5) * 0.5); ctx.lineWidth = 1;
        for (var s2 = 0; s2 < 7; s2++) {
          var u = (s2 / 6 - 0.5) * 1.4, pa = top[K + Math.round(u * K * 0.6)];
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y + hs * 0.12);
          ctx.quadraticCurveTo(pa.x + u * hs * 0.2, pa.y + hs * 0.4, pa.x + u * hs * 0.45, pa.y + hs * 0.7); ctx.stroke();
        }
      }
    }
  };
})(window);
