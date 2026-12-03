/* 間欠泉 — 噴き上がる水（水柱・しずく・霧）、虹、ぬれた地面、影 */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U, V = GY.view, LD = GY.land;
  var G0 = 9.81;

  var dropPool = [], corePool = [], mistPool = [];
  function take(pl) { return pl.length ? pl.pop() : {}; }

  /* 地面の上か、湯だまりの中か */
  function inPool(x, z) {
    var dx = x - V.vx, dz = z - V.vz, r = Math.sqrt(dx * dx + dz * dz);
    return r < LD.R(Math.atan2(dz, dx));
  }

  var J = GY.jet = {
    drops: [], cores: [], mist: [], bursts: [],
    t: 0, maxDrops: 1100, q: 1,
    rbCv: null, mkCv: null, mkC: null, rbS: 0.25,
    wetCv: null, wetC: null, wetAmt: 0, dryT: 0, wetBox: { x0: 0, y0: 0, x1: 0, y1: 0 },
    shCv: null, shC: null,
    rbAlpha: 0,
    init: function () { },
    resize: function () {
      var s = this.rbS, w = Math.ceil(V.W * s), h = Math.ceil(V.H * s);
      this.mkCv = U.canvas(w, h); this.mkC = this.mkCv.getContext('2d');
      this.buildRainbow(w, h, s);
      this.wetCv = U.canvas(w, h); this.wetC = this.wetCv.getContext('2d');
      this.shCv = U.canvas(w, h); this.shC = this.shCv.getContext('2d');
    },
    /* 噴出を予約する：power は 1 前後、dur は秒 */
    burst: function (power, dur, delay) {
      this.bursts.push({ t0: this.t + (delay || 0), p: power, dur: dur, started: false });
    },
    active: function () { return this.bursts.length > 0 || this.cores.length > 0 || this.drops.length > 30; },

    update: function (dt) {
      this.t += dt;
      var wind = GY.wind.u, i;
      /* 予約された噴出から水を出す */
      for (i = this.bursts.length - 1; i >= 0; i--) {
        var b = this.bursts[i], tau = this.t - b.t0;
        if (tau < 0) continue;
        if (!b.started) { b.started = true; this.explode(b.p); }
        if (tau > b.dur) { this.bursts.splice(i, 1); continue; }
        this.emitJet(b, tau, dt);
      }
      /* 水柱のかたまり */
      var cs = this.cores;
      for (i = cs.length - 1; i >= 0; i--) {
        var c = cs[i];
        c.t += dt;
        var sp = Math.sqrt(c.vx * c.vx + c.vy * c.vy + c.vz * c.vz), k = c.c * sp;
        c.vx += (-k * c.vx + (wind - c.vx) * 0.12) * dt; c.vy += (-G0 - k * c.vy) * dt; c.vz += -k * c.vz * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.r += c.dr * dt;
        /* ほどけて湯気と霧に変わる */
        if (c.vy < 1.2 || c.t > c.L) {
          c.fade += dt * 2.2;
          if (!c.conv) {
            c.conv = true;
            GY.steam.emit(c.x, c.y, c.z, c.vx * 0.4, Math.max(0.5, c.vy * 0.3) + 1.0, c.vz * 0.3, c.r * 0.9, U.rand(0.6, 1.0), U.rand(0.38, 0.58), U.rand(7, 12), 1.1);
          }
        }
        if (c.fade >= 1 || c.y < -0.5) { cs.splice(i, 1); corePool.push(c); }
      }
      /* しずく */
      var ds = this.drops, splashed = 0;
      for (i = ds.length - 1; i >= 0; i--) {
        var d = ds[i];
        var rx = d.vx - wind * d.w, ry = d.vy, rz = d.vz;
        var spd = Math.sqrt(rx * rx + ry * ry + rz * rz), cc = (d.vy > 0 ? d.cu : d.cd) * spd;
        d.vx -= cc * rx * dt; d.vy -= (G0 + cc * ry) * dt; d.vz -= cc * rz * dt;
        d.px = d.x; d.py = d.y; d.pz = d.z;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.vy < -2 && !d.m && d.y < 10 && d.y > 2.5 && d.x < V.vx + 0.8 && Math.random() < 0.9 * dt) { d.m = true; this.addMist(d.x, d.y, d.z, U.rand(0.5, 0.9)); }
        if (d.y <= 0) {
          var ip = inPool(d.x, d.z);
          if (ip) {
            if (splashed < 1 && Math.random() < 0.03) { GY.pool.ripple(d.x - V.vx, d.z - V.vz, U.rand(0.15, 0.35), U.rand(0.9, 1.4)); splashed++; }
          } else {
            this.wetMark(d.x, d.z, d.big ? 0.28 : 0.16);
            if (d.big && Math.random() < 0.25 && ds.length < this.maxDrops) this.splash(d);
          }
          ds.splice(i, 1); dropPool.push(d);
        }
      }
      /* 霧（虹の出るところ） */
      var ms = this.mist;
      for (i = ms.length - 1; i >= 0; i--) {
        var m = ms[i];
        m.t += dt;
        if (m.t >= m.L || m.y < 0) { ms.splice(i, 1); mistPool.push(m); continue; }
        m.vx += (wind * 0.75 - m.vx) * 0.5 * dt; m.vy += (-1.0 - m.vy) * 0.9 * dt; m.vz += -m.vz * 0.6 * dt;
        m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; m.r += 0.18 * dt;
      }
      /* ぬれた地面は少しずつかわく */
      this.dryT += dt;
      if (this.dryT > 0.4 && this.wetAmt > 0) {
        this.dryT = 0;
        var wc = this.wetC;
        wc.globalCompositeOperation = 'destination-out';
        wc.fillStyle = 'rgba(0,0,0,0.035)'; wc.fillRect(0, 0, this.wetCv.width, this.wetCv.height);
        wc.globalCompositeOperation = 'source-over';
        this.wetAmt = Math.max(0, this.wetAmt - 0.4 / 40);
      }
      /* 虹の濃さ：霧の量にあわせてゆっくり */
      this.rbAlpha = U.approach(this.rbAlpha, U.sat(this.mist.length / 30), 1.5, dt);
    },

    /* ドームがはじける瞬間：横にも水が散る */
    explode: function (p) {
      var n = Math.round(26 * this.q);
      for (var i = 0; i < n; i++) {
        var th = Math.random() * U.TAU, up = U.rand(3, 11) * p, side = U.rand(1.2, 4.2);
        this.addCore(V.vx + Math.cos(th) * 0.8, 0.3, V.vz + Math.sin(th) * 0.5, Math.cos(th) * side, up, Math.sin(th) * side * 0.6, U.rand(0.7, 1.3), 1.2);
        if (i % 3 === 0) { var cf = this.cores[this.cores.length - 1]; cf.s = 4 + (i & 1); cf.r *= 0.7; cf.L = 1.2; }
      }
      var nd = Math.round(200 * this.q);
      for (var k = 0; k < nd; k++) {
        var a = Math.random() * U.TAU, s2 = U.rand(1, 4.2), u = U.rand(2, 10) * p;
        this.addDrop(V.vx + Math.cos(a) * 0.9, 0.3, V.vz + Math.sin(a) * 0.6, Math.cos(a) * s2, u, Math.sin(a) * s2 * 0.6, Math.random() < 0.6);
      }
      for (var s = 0; s < 6; s++) GY.steam.ventPuff(1.3, 2.0);
      GY.pool.ripple(0, 0, 2.2, 3.2); GY.pool.ripple(0, 0, 1.4, 2.2);
    },
    emitJet: function (b, tau, dt) {
      var s = Math.pow(1 - tau / b.dur, 1.4), q = this.q;
      var Hm = 19 * b.p, v0 = Math.sqrt(2 * G0 * Hm) * 1.04;
      var v = v0 * (0.5 + 0.5 * s) * (tau < 0.12 ? 0.75 + 2 * tau : 1);
      var lean = -0.025;
      /* 水柱のかたまり */
      var nc = 46 * s * q * dt; nc = Math.floor(nc) + (Math.random() < nc % 1 ? 1 : 0);
      for (var i = 0; i < nc; i++) {
        var th = U.gauss() * 0.08 + lean, ph = Math.random() * U.TAU, sp = v * U.rand(0.72, 1.02);
        this.addCore(V.vx + U.gauss() * 0.5, 0.4, V.vz + U.gauss() * 0.4,
          Math.sin(th) * sp * Math.cos(ph) * 0.5 + Math.sin(lean) * sp, Math.cos(th) * sp, Math.sin(th) * sp * Math.sin(ph) * 0.5,
          U.rand(0.55, 1.0) * (0.8 + b.p * 0.3), U.rand(0.7, 1.4));
      }
      /* しずく */
      var nd = 480 * s * q * dt; nd = Math.floor(nd) + (Math.random() < nd % 1 ? 1 : 0);
      for (var k = 0; k < nd && this.drops.length < this.maxDrops; k++) {
        var th2 = U.gauss() * 0.1 + lean, ph2 = Math.random() * U.TAU, sp2 = v * U.rand(0.55, 1.03);
        this.addDrop(V.vx + U.gauss() * 0.6, 0.4, V.vz + U.gauss() * 0.4,
          Math.sin(th2) * sp2 * Math.cos(ph2), Math.cos(th2) * sp2, Math.sin(th2) * sp2 * Math.sin(ph2) * 0.7, Math.random() < 0.55);
      }
      /* ふもとの湯気 */
      if (Math.random() < 14 * s * dt) GY.steam.ventPuff(1.2 * s + 0.3, 1.6 + s);
    },
    addCore: function (x, y, z, vx, vy, vz, r, dr) {
      var c = take(corePool);
      c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.r = r; c.dr = dr; c.t = 0; c.L = 4;
      c.c = U.rand(0.008, 0.02); c.fade = 0; c.conv = false; c.s = (Math.random() * 4) | 0;
      this.cores.push(c);
    },
    addDrop: function (x, y, z, vx, vy, vz, big) {
      var d = take(dropPool);
      d.x = d.px = x; d.y = d.py = y; d.z = d.pz = z; d.vx = vx; d.vy = vy; d.vz = vz;
      d.big = big; d.cu = big ? 0.004 : 0.016; d.cd = big ? U.rand(0.05, 0.12) : U.rand(0.25, 0.6);
      d.w = big ? 0.5 : 1; d.m = false;
      this.drops.push(d);
    },
    addMist: function (x, y, z, r) {
      if (this.mist.length > 90 * this.q + 20) return;
      var m = take(mistPool);
      m.x = x; m.y = y; m.z = z; m.vx = GY.wind.u * U.rand(0.3, 0.9); m.vy = -0.5; m.vz = U.rand(-0.6, 0.6);
      m.r = r; m.t = 0; m.L = U.rand(3.5, 6); m.a = U.rand(0.1, 0.18);
      this.mist.push(m);
    },
    splash: function (d) {
      for (var i = 0; i < 2; i++) {
        this.addDrop(d.x, 0.02, d.z, U.rand(-1, 1), U.rand(1, 2.5), U.rand(-0.6, 0.6), false);
      }
    },
    wetMark: function (x, z, r) {
      if (z < 1) return;
      var s = this.rbS, sx = V.sx(x, z) * s, sy = V.sy(0, z) * s, rx = V.f * r / z * s * 2.2, ry = rx * V.E / z;
      if (sx < -rx || sx > this.wetCv.width + rx) return;
      var c = this.wetC, wb = this.wetBox;
      c.fillStyle = 'rgba(52,58,62,0.09)';
      c.beginPath(); c.ellipse(sx, sy, Math.max(0.6, rx), Math.max(0.4, ry), 0, 0, U.TAU); c.fill();
      if (this.wetAmt <= 0) { wb.x0 = wb.y0 = 1e9; wb.x1 = wb.y1 = -1e9; }
      if (sx - rx < wb.x0) wb.x0 = sx - rx; if (sx + rx > wb.x1) wb.x1 = sx + rx;
      if (sy - ry < wb.y0) wb.y0 = sy - ry; if (sy + ry > wb.y1) wb.y1 = sy + ry;
      this.wetAmt = 1;
    },

    /* ---------- 描画 ---------- */
    drawWet: function (ctx) {
      if (this.wetAmt <= 0) return;
      this.blitBox(ctx, this.wetCv, this.wetBox, this.rbS);
    },
    /* 水柱と湯気の影（太陽と反対側の地面へ） */
    drawShadow: function (ctx) {
      var cs = this.cores, ss = GY.steam.parts;
      if (!cs.length && ss.length < 20) return;
      var c = this.shC, s = this.rbS, sh = GY.sun.shadow(1), f = V.f, E = V.E, n = 0;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, this.shCv.width, this.shCv.height);
      c.setTransform(s, 0, 0, s, 0, 0);
      c.fillStyle = '#1e2630';
      var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (var i = 0; i < cs.length; i++) {
        var p = cs[i], gx = p.x + sh.x * p.y, gz = p.z + sh.z * p.y;
        if (gz < 2) continue;
        var rx = f * p.r / gz, ry = rx * E / gz * 1.6, ex = V.sx(gx, gz), ey = V.sy(0, gz);
        c.globalAlpha = 0.16 * (1 - p.fade);
        c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, U.TAU); c.fill(); n++;
        if (ex - rx < bx0) bx0 = ex - rx; if (ex + rx > bx1) bx1 = ex + rx; if (ey - ry < by0) by0 = ey - ry; if (ey + ry > by1) by1 = ey + ry;
      }
      for (var k = 0; k < ss.length; k++) {
        var q = ss[k];
        if (q.r < 1.2 || q.z > 40) continue;
        var a = GY.steam.alpha(q);
        if (a < 0.1) continue;
        var gx2 = q.x + sh.x * q.y, gz2 = q.z + sh.z * q.y;
        var rx2 = f * q.r / gz2, ry2 = rx2 * E / gz2 * 1.6, ex2 = V.sx(gx2, gz2), ey2 = V.sy(0, gz2);
        c.globalAlpha = 0.07 * a;
        c.beginPath(); c.ellipse(ex2, ey2, rx2, ry2, 0, 0, U.TAU); c.fill(); n++;
        if (ex2 - rx2 < bx0) bx0 = ex2 - rx2; if (ex2 + rx2 > bx1) bx1 = ex2 + rx2; if (ey2 - ry2 < by0) by0 = ey2 - ry2; if (ey2 + ry2 > by1) by1 = ey2 + ry2;
      }
      c.globalAlpha = 1;
      if (!n) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, V.cy + 2, V.W, V.H); ctx.clip();
      ctx.globalAlpha = 0.6;
      this.blitBox(ctx, this.shCv, { x0: bx0 * s, y0: Math.max(by0, V.cy) * s, x1: bx1 * s, y1: by1 * s }, s);
      ctx.restore();
    },
    /* 水柱の根元が水面に映る */
    drawReflection: function (ctx) {
      var cs = this.cores, n = 0, i;
      for (i = 0; i < cs.length; i++) if (cs[i].y < 8 && cs[i].fade < 0.6) n++;
      var k = U.sat(n / 14);
      if (k < 0.02) return;
      var P = GY.pool, lev = P.lev, x = V.sx(V.vx, V.vz), y = V.sy(lev, V.vz), w = V.f * 1.9 / V.vz, h = V.f * 2.6 / V.vz;
      ctx.save();
      P.path(ctx, P.ptsL); ctx.clip();
      /* 縦にのびた、ふちのやわらかい明るさ */
      ctx.translate(x, y); ctx.scale(1, h / w);
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
      gr.addColorStop(0, U.rgba(250, 252, 252, 0.5 * k)); gr.addColorStop(0.5, U.rgba(250, 252, 252, 0.22 * k)); gr.addColorStop(1, 'rgba(250,252,252,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(0, 0, w, 0, U.TAU); ctx.fill();
      ctx.restore();
    },
    drawCores: function (ctx) {
      var cs = this.cores, f = V.f, spr = GY.steam.core;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (c.z < 1) continue;
        var a = (1 - c.fade) * 0.95 * U.sat(c.t / 0.08 + 0.3);
        if (a < 0.01) continue;
        var sx = V.sx(c.x, c.z), sy = V.sy(c.y, c.z), sr = f * c.r / c.z;
        ctx.globalAlpha = a;
        ctx.drawImage(spr[c.s], sx - sr, sy - sr * 1.1, sr * 2, sr * 2.2);
      }
      ctx.globalAlpha = 1;
    },
    drawDrops: function (ctx) {
      var ds = this.drops;
      if (!ds.length) return;
      var f = V.f, k = 0.035;
      ctx.lineCap = 'round';
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        var big = pass === 1;
        for (var i = 0; i < ds.length; i++) {
          var d = ds[i];
          if (d.big !== big || d.z < 1) continue;
          var x0 = V.sx(d.x, d.z), y0 = V.sy(d.y, d.z);
          var x1 = V.sx(d.x - d.vx * k, d.z - d.vz * k), y1 = V.sy(d.y - d.vy * k, d.z - d.vz * k);
          ctx.moveTo(x1, y1); ctx.lineTo(x0, y0);
        }
        ctx.strokeStyle = big ? 'rgba(242,248,252,0.7)' : 'rgba(236,244,250,0.35)';
        ctx.lineWidth = Math.max(0.8, f * (big ? 0.045 : 0.025) / V.vz);
        ctx.stroke();
      }
    },
    drawMist: function (ctx) {
      var ms = this.mist, f = V.f, spr = GY.steam.soft, b = this.mb;
      b.n = 0; b.x0 = b.y0 = 1e9; b.x1 = b.y1 = -1e9;
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i], k = m.t / m.L, a = m.a * U.sat(m.t / 0.5) * (1 - k);
        if (a < 0.01 || m.z < 1) continue;
        var sx = V.sx(m.x, m.z), sy = V.sy(m.y, m.z), sr = f * m.r / m.z;
        ctx.globalAlpha = a;
        ctx.drawImage(spr, sx - sr, sy - sr, sr * 2, sr * 2); b.n++;
        if (sx - sr < b.x0) b.x0 = sx - sr; if (sx + sr > b.x1) b.x1 = sx + sr;
        if (sy - sr < b.y0) b.y0 = sy - sr; if (sy + sr > b.y1) b.y1 = sy + sr;
      }
      ctx.globalAlpha = 1;
      return b;
    },
    mb: { n: 0, x0: 0, y0: 0, x1: 0, y1: 0 },
    /* 小さいキャンバスの一部（box はそのキャンバスの座標）を画面へ */
    blitBox: function (ctx, cv, box, s) {
      var x0 = Math.max(0, Math.floor(box.x0) - 1), y0 = Math.max(0, Math.floor(box.y0) - 1);
      var x1 = Math.min(cv.width, Math.ceil(box.x1) + 1), y1 = Math.min(cv.height, Math.ceil(box.y1) + 1);
      if (x1 <= x0 || y1 <= y0) return;
      ctx.drawImage(cv, x0, y0, x1 - x0, y1 - y0, x0 / s, y0 / s, (x1 - x0) / s, (y1 - y0) / s);
    },
    /* 虹：太陽と反対の点から約42°の所に霧があると色が見える */
    drawRainbow: function (ctx) {
      if (this.rbAlpha < 0.01 || !this.mist.length) return;
      var c = this.mkC, s = this.rbS, ms = this.mist, f = V.f, spr = GY.steam.soft;
      c.globalCompositeOperation = 'source-over';
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, this.mkCv.width, this.mkCv.height);
      c.setTransform(s, 0, 0, s, 0, 0);
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i], k = m.t / m.L, a = U.sat(m.t / 0.8) * (1 - k * k);
        if (a < 0.02 || m.z < 1) continue;
        var sx = V.sx(m.x, m.z), sy = V.sy(m.y, m.z), sr = f * m.r / m.z * 1.1;
        c.globalAlpha = a * 0.26;
        c.drawImage(spr, sx - sr, sy - sr, sr * 2, sr * 2);
        if (sx - sr < x0) x0 = sx - sr; if (sx + sr > x1) x1 = sx + sr; if (sy - sr < y0) y0 = sy - sr; if (sy + sr > y1) y1 = sy + sr;
      }
      c.globalAlpha = 1;
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (x1 <= x0) return;
      var bx = Math.max(0, Math.floor(x0 * s) - 1), by = Math.max(0, Math.floor(y0 * s) - 1);
      var bw = Math.min(this.mkCv.width, Math.ceil(x1 * s) + 1) - bx, bh = Math.min(this.mkCv.height, Math.ceil(y1 * s) + 1) - by;
      if (bw <= 0 || bh <= 0) return;
      c.globalCompositeOperation = 'source-in';
      c.drawImage(this.rbCv, bx, by, bw, bh, bx, by, bw, bh);
      c.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, this.rbAlpha) * 0.62;
      ctx.drawImage(this.mkCv, bx, by, bw, bh, bx / s, by / s, bw / s, bh / s);
      ctx.globalAlpha = 1;
    },
    /* 画面の各点が「太陽と反対の点」から何度離れているかで虹の色を決めておく */
    buildRainbow: function (w, h, s) {
      var cv = U.canvas(w, h), c = cv.getContext('2d'), img = c.createImageData(w, h), d = img.data;
      var A = GY.sun.A, f = V.f, cx = V.cx, cy = V.cy, DEG = U.DEG;
      /* 主虹：外が赤、内が紫。見やすいよう帯の幅を少し広げる */
      var bands = [
        [42.35, 255, 40, 30], [41.95, 255, 140, 10], [41.6, 255, 236, 40], [41.2, 70, 220, 70], [40.8, 40, 120, 255], [40.45, 150, 70, 235]
      ];
      var sig = 0.36;
      for (var j = 0; j < h; j++) {
        for (var i = 0; i < w; i++) {
          var px = (i + 0.5) / s, py = (j + 0.5) / s;
          var dx = (px - cx) / f, dy = -(py - cy) / f, dz = 1, l = Math.sqrt(dx * dx + dy * dy + 1);
          var cosA = (dx * A.x + dy * A.y + dz * A.z) / l, ang = Math.acos(U.clamp(cosA, -1, 1)) / DEG;
          var r = 0, gg = 0, b = 0, k;
          for (k = 0; k < bands.length; k++) {
            var e = (ang - bands[k][0]) / sig, wgt = Math.exp(-e * e);
            r += bands[k][1] * wgt; gg += bands[k][2] * wgt; b += bands[k][3] * wgt;
          }
          /* 主虹の内側は少し明るい */
          if (ang < 40.4) { var inn = 0.12 * Math.exp(-(40.4 - ang) / 4); r += 255 * inn; gg += 255 * inn; b += 255 * inn; }
          var mx = Math.max(r, gg, b), o = (j * w + i) * 4;
          if (mx < 1) { d[o + 3] = 0; continue; }
          d[o] = r / mx * 255; d[o + 1] = gg / mx * 255; d[o + 2] = b / mx * 255;
          d[o + 3] = U.clamp(mx / 255 * 255 * 0.95, 0, 255);
        }
      }
      c.putImageData(img, 0, 0);
      this.rbCv = cv;
    }
  };
})(window);
