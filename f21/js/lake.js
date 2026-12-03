/* 湖の結氷 — 水面（水の中・映りこみ・さざ波・風の跡・けあらし） */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world, PAL = KO.PAL;

  var DEEP = [[14, 24, 44], [18, 30, 50], [12, 38, 54]];
  var SHALLOW = [[60, 62, 74], [72, 68, 74], [86, 90, 80]];

  var LK = KO.lake = {
    kf: null, wfx: null, ws: 0.5, wavelets: [], gusts: [], fog: [], fogSpr: null, patchSpr: null,
    rough: 0, wind: { x: 0, z: 0 },
    build: function () {
      var s = V.dpr, list = [];
      for (var k = 0; k < 3; k++) list.push(this.renderKey(k, s));
      this.kf = U.KF(list);
      this.ws = Math.max(0.5, s * 0.5);
      this.wfx = U.makeCanvas(V.W * this.ws, V.LH * this.ws); this.half = null;
      if (!this.fogSpr) {
        this.fogSpr = U.makeCanvas(64, 64);
        var x = this.fogSpr.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
        this.patchSpr = U.makeCanvas(64, 64);
        x = this.patchSpr.getContext('2d'); gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(8,14,34,0.9)'); gr.addColorStop(0.55, 'rgba(8,14,34,0.45)'); gr.addColorStop(1, 'rgba(8,14,34,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      }
      this.wavelets.length = 0;
    },
    /* 湖の絵：水の中（浅い所は底が見える）＋ 空と岸の映りこみ（遠いほど強い） */
    renderKey: function (k, s) {
      var w = V.W, LH = V.LH, y0 = V.y0;
      var c = U.makeCanvas(w * s, LH * s), x = c.getContext('2d');
      /* 水の中（粗い格子で計算してなめらかに広げる） */
      var cs = 3, gw = Math.ceil(w / cs) + 1, gh = Math.ceil(LH / cs) + 1;
      var tmp = U.makeCanvas(gw, gh), tx = tmp.getContext('2d'), img = tx.createImageData(gw, gh), d = img.data;
      var deep = DEEP[k], sh = SHALLOW[k], p = {};
      for (var j = 0; j < gh; j++) {
        var yy = y0 + j * cs;
        for (var i = 0; i < gw; i++) {
          var o = (j * gw + i) * 4;
          if (yy <= V.hY + 0.5) { d[o] = deep[0]; d[o + 1] = deep[1]; d[o + 2] = deep[2]; d[o + 3] = 255; continue; }
          V.toPlan(i * cs, yy, p);
          var dd = W.shoreDist(p.X, p.Z); if (dd < 0) dd = 0;
          var shl = Math.exp(-dd / 0.9) * (p.Z < 30 ? 1 : 0);
          var n = U.noise2(p.X * 3, p.Z * 3) * 0.5 + U.noise2(p.X * 11, p.Z * 11) * 0.5;
          var col = U.mix(deep, U.mul(sh, 0.8 + 0.4 * n), shl * 0.9);
          d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
        }
      }
      tx.putImageData(img, 0, 0);
      x.imageSmoothingEnabled = true;
      x.drawImage(tmp, 0, 0, gw, gh, 0, 0, gw * cs * s, gh * cs * s);
      x.setTransform(s, 0, 0, s, 0, -y0 * s);
      /* 浅い所の小石 */
      var rnd = U.rng(4242 + k * 0);
      for (i = 0; i < 260; i++) {
        var X, Z;
        if (i < 150) { Z = 3.8 + rnd() * 1.6; X = (rnd() - 0.5) * 6; }
        else { Z = 4 + rnd() * rnd() * 20; X = W.Xls(Z) + rnd() * 1.2; }
        var dd2 = W.shoreDist(X, Z); if (dd2 < 0 || !W.isLake(X, Z)) continue;
        var shl2 = Math.exp(-dd2 / 0.6);
        var r = (0.02 + rnd() * 0.05) * V.ppm(Z);
        if (r < 0.5) continue;
        var pc = U.mix(deep, U.mix(sh, [rnd() * 60 + 70, rnd() * 50 + 70, rnd() * 40 + 70], 0.4), shl2 * 0.75);
        x.fillStyle = U.rgb(pc);
        x.beginPath(); x.ellipse(V.sx(X, Z), V.sy(Z), r, r * V.hc / Z * 1.3 + 0.3, 0, 0, U.TAU); x.fill();
      }
      /* 映りこみ */
      var R = U.makeCanvas(w * s, LH * s), rx = R.getContext('2d');
      var ym = KO.sky.yw(V.cx);
      /* 画面より上の空（天頂へ向かって少し暗い）も映る */
      var zen = PAL[k].sky[0][1];
      rx.fillStyle = U.rgb(U.mix(zen, [0, 0, 0], 0.12)); rx.fillRect(0, 0, R.width, R.height);
      rx.setTransform(s, 0, 0, -s, 0, (2 * ym - y0) * s);
      var Hs = KO.sky.Hs;
      rx.drawImage(KO.sky.K[k], 0, 0, KO.sky.K[k].width, KO.sky.K[k].height, 0, 0, w, Hs);
      rx.drawImage(KO.sky.L[k], 0, 0, KO.sky.L[k].width, KO.sky.L[k].height, 0, 0, w, Hs);
      rx.setTransform(s, 0, 0, s, 0, -y0 * s);
      KO.shore.drawReflections(rx, k);
      /* 水の色をうすくかぶせる */
      rx.setTransform(1, 0, 0, 1, 0, 0);
      rx.globalCompositeOperation = 'source-atop';
      rx.fillStyle = 'rgba(' + deep[0] + ',' + deep[1] + ',' + deep[2] + ',0.16)'; rx.fillRect(0, 0, R.width, R.height);
      /* 反射率（手前は弱く、遠いほど強い） */
      rx.globalCompositeOperation = 'destination-in';
      var gr = rx.createLinearGradient(0, 0, 0, LH * s);
      for (i = 0; i <= 24; i++) {
        var u = i / 24, yv = y0 + Math.pow(u, 1.6) * LH, fr = yv <= V.hY + 0.6 ? 1 : V.fresnel(V.f * V.hc / (yv - V.hY));
        gr.addColorStop(Math.pow(u, 1.6), 'rgba(0,0,0,' + fr.toFixed(3) + ')');
      }
      rx.fillStyle = gr; rx.fillRect(0, 0, R.width, R.height);
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(R, 0, 0);
      return c;
    },
    blend: function (tod, force) {
      var ch = this.kf.blend(tod, force);
      if (ch || !this.half) {
        if (!this.half) this.half = U.makeCanvas(V.W * this.ws, V.LH * this.ws);
        var hx = this.half.getContext('2d');
        hx.globalCompositeOperation = 'copy'; hx.imageSmoothingEnabled = true;
        hx.drawImage(this.kf.now, 0, 0, this.half.width, this.half.height);
        hx.globalCompositeOperation = 'source-over';
      }
      return ch;
    },
    /* ---------- 風 ---------- */
    addGust: function (X, Z, dx, dz, str) {
      var l = Math.sqrt(dx * dx + dz * dz) || 1;
      this.gusts.push({ X: X, Z: Z, vx: dx / l, vz: dz / l, age: 0, life: 2.2 + str, str: str, r: 0.6 + Z * 0.08 });
      if (this.gusts.length > 14) this.gusts.shift();
    },
    update: function (dt, t, iceAt, cold) {
      var i, gs = this.gusts, wind = this.wind;
      var wx = 0, wz = 0, gsum = 0;
      for (i = gs.length - 1; i >= 0; i--) {
        var q = gs[i]; q.age += dt;
        if (q.age > q.life) { gs.splice(i, 1); continue; }
        var sp = (1.5 + q.Z * 0.15) * q.str;
        q.X += q.vx * sp * dt; q.Z += q.vz * sp * dt; q.r += (0.6 + q.Z * 0.05) * dt;
        var e = Math.sin(Math.PI * q.age / q.life);
        wx += q.vx * e * q.str; wz += q.vz * e * q.str; gsum += e * q.str;
      }
      wind.x = U.approach(wind.x, U.clamp(wx, -1.2, 1.2), 2, dt); wind.z = U.approach(wind.z, wz, 2, dt);
      this.rough = U.approach(this.rough, Math.min(1.5, gsum), 1.5, dt);
      /* さざ波のかけら */
      var wl = this.wavelets, target = 520;
      for (i = wl.length - 1; i >= 0; i--) {
        var a = wl[i]; a.age += dt;
        a.X += (wind.x * 0.6 + 0.05) * dt * a.Z * 0.05; a.Z -= (0.25 + wind.z * 0.2) * dt * (0.3 + a.Z * 0.03);
        if (a.age > a.life || a.Z < 3.5) { wl.splice(i, 1); }
      }
      var tries = 0, p = {};
      if (cold <= 0) target = 0;
      while (wl.length < target && tries++ < 60) {
        var yy = V.hY + 1.5 + Math.pow(Math.random(), 1.25) * (V.H - V.hY - 1.5), xx = Math.random() * V.W;
        V.toPlan(xx, yy, p);
        if (!W.isLake(p.X, p.Z) || iceAt(p.X, p.Z) > 0.3) continue;
        /* 風の跡のなかは多く・暗く */
        var inG = 0;
        for (i = 0; i < gs.length; i++) { var gq = gs[i], dx = (p.X - gq.X) / gq.r, dz = (p.Z - gq.Z) / (gq.r * 1.4); var dd = dx * dx + dz * dz; if (dd < 1) inG = Math.max(inG, (1 - dd) * Math.sin(Math.PI * gq.age / gq.life)); }
        var near = U.sat((yy - V.hY) / (V.H - V.hY));
        var far = near < 0.12;
        wl.push({ X: p.X, Z: p.Z, age: 0, life: 0.8 + Math.random() * 1.8, len: (far ? 18 + Math.random() * 70 : (10 + Math.random() * 30) * (0.6 + 0.9 * near)) * (1 + inG * 0.3),
          tone: Math.random() < 0.5 + inG * 0.35 ? -1 : 1, amp: 0.45 + Math.random() * 0.55 + inG * 0.9, curve: 0.3 + Math.random() * 0.8 });
      }
      /* けあらし（冷たい空気が水の上を流れると湯気のように立つ） */
      var fog = this.fog;
      for (i = fog.length - 1; i >= 0; i--) {
        var f = fog[i]; f.age += dt;
        f.X += (wind.x * 1.5 + f.dr) * dt * (0.3 + f.Z * 0.02); f.y += f.rise * dt;
        if (f.age > f.life) fog.splice(i, 1);
      }
      var rate = (0.8 + gsum * 6) * cold;
      if (Math.random() < rate * dt && fog.length < 34) {
        for (var tt = 0; tt < 6; tt++) {
          yy = V.hY + 3 + Math.pow(Math.random(), 1.4) * (V.H - V.hY) * 0.45; xx = Math.random() * V.W;
          V.toPlan(xx, yy, p);
          if (p.Z < 9 || !W.isLake(p.X, p.Z) || iceAt(p.X, p.Z) > 0.2) continue;
          fog.push({ X: p.X, Z: p.Z, y: 0, age: 0, life: 3 + Math.random() * 3, size: (1.2 + Math.random() * 2.2) * (0.6 + p.Z * 0.02), rise: (0.12 + Math.random() * 0.2) * (0.6 + p.Z * 0.02), dr: (Math.random() - 0.5) * 0.4, a: 0.5 + Math.random() * 0.5 });
          break;
        }
      }
    },
    /* さざ波の水面を wfx に描いて、凍った所を抜く */
    drawWater: function (ctx, t, tod, iceMask, waveAmp) {
      var ws = this.ws, s = ws, w = V.W, LH = V.LH, y0 = V.y0, src = this.half;
      var x = this.wfx.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      x.clearRect(0, 0, this.wfx.width, this.wfx.height);
      var amp = waveAmp * (1 + this.rough * 0.8);
      var y = Math.max(0, V.hY - y0 + 0.5), M = 6;
      /* 地平線の上の行はそのまま */
      x.drawImage(src, 0, 0, src.width, Math.max(1, Math.floor(y * s)), 0, 0, w * ws, Math.floor(y * s) / s * ws);
      /* 波の位相は奥から手前へ積み上げる（遠くで細かくなりすぎてぎざぎざにならないよう、1行の変化に上限） */
      var a1 = 0, a2 = 0, a3 = 0, prevZ = -1;
      while (y < LH) {
        var dyh = y - (V.hY - y0), near = U.sat(dyh / (V.H - V.hY));
        var hh = Math.min(8, 1.4 + near * 9);
        var Z = V.f * V.hc / Math.max(0.6, dyh + hh * 0.5);
        if (prevZ > 0) {
          var dZ = Math.abs(prevZ - Z);
          a1 += Math.min(dZ * 6.98, 0.7); a2 += Math.min(dZ * 2.73, 0.45); a3 += Math.min(dZ * 17, 1.1);
        }
        prevZ = Z;
        var ph1 = a1 + t * 2.1, ph2 = a2 + t * 1.3, ph3 = a3 + t * 3.3;
        var sl = Math.sin(ph1) * 0.55 + Math.sin(ph2) * 0.35 + Math.sin(ph3) * 0.25;
        var dy = sl * amp * (0.8 + dyh * 0.05);
        var dx = (Math.sin(ph2 * 0.7 + 1.3) * 0.6 + Math.sin(ph1 * 1.3) * 0.4) * amp * (1.6 + near * 4) * (1 + this.rough);
        var sy0 = U.clamp((y + dy) * s, 0, src.height - hh * s - 1);
        x.drawImage(src, 0, sy0, src.width, hh * s, (dx - M) * ws, y * ws, (w + 2 * M) * ws, hh * ws + 0.6);
        y += hh;
      }
      /* さざ波のかけら（明るい・暗い短い線） */
      x.setTransform(ws, 0, 0, ws, 0, -y0 * ws);
      var P = PAL[Math.min(2, Math.round(tod))];
      var bright = U.mix(P.sky[3][1], [255, 255, 255], 0.15), dark = U.mix(DEEP[Math.min(2, Math.round(tod))], [0, 0, 0], 0.2);
      x.lineCap = 'butt'; x.lineJoin = 'round';
      /* 濃さを数段にまとめ、段ごとに1回で描く */
      var wl = this.wavelets, i, NB = 6, paths = this._wp || (this._wp = []);
      for (i = 0; i < NB * 4; i++) paths[i] = paths[i] || []; for (i = 0; i < NB * 4; i++) paths[i].length = 0;
      for (i = 0; i < wl.length; i++) {
        var a = wl[i], e = Math.sin(Math.PI * a.age / a.life) * a.amp * waveAmp;
        if (e < 0.02) continue;
        var L = a.len, th = Math.max(0.5, Math.min(2.4, L * V.hc / a.Z * 0.5));
        var al = Math.min(0.5, e * (a.tone > 0 ? 0.2 : 0.26)) * Math.min(1, th * 1.2);
        var bi = Math.min(NB - 1, (al / 0.5 * NB) | 0), wi = th > 1.2 ? 1 : 0;
        paths[((a.tone > 0 ? 1 : 0) * 2 + wi) * NB + bi].push(V.sx(a.X, a.Z), V.sy(a.Z), L, th * a.curve * a.tone);
      }
      for (var pi = 0; pi < NB * 4; pi++) {
        var q = paths[pi]; if (!q.length) continue;
        var tn = (pi / (NB * 2)) | 0, wv = ((pi / NB) | 0) % 2, b2 = pi % NB;
        x.strokeStyle = U.rgb(tn ? bright : dark); x.globalAlpha = (b2 + 0.5) / NB * 0.5; x.lineWidth = wv ? 1.7 : 0.8;
        x.beginPath();
        for (i = 0; i < q.length; i += 4) { var qx = q[i], qy = q[i + 1], qL = q[i + 2] * 0.5, qc = q[i + 3] * 0.5; x.moveTo(qx - qL, qy); x.lineTo(qx, qy - qc); x.lineTo(qx + qL, qy); }
        x.stroke();
      }
      x.globalAlpha = 1;
      /* 風の跡（暗いさざ波のまとまり） */
      var gs = this.gusts;
      for (i = 0; i < gs.length; i++) {
        var q = gs[i], e2 = Math.sin(Math.PI * q.age / q.life) * q.str;
        var rx = q.r * V.ppm(q.Z), ry = rx * Math.min(0.6, V.hc / q.Z * 2.2);
        x.globalAlpha = Math.min(0.5, 0.32 * e2);
        x.drawImage(this.patchSpr, V.sx(q.X, q.Z) - rx, V.sy(q.Z) - ry, rx * 2, ry * 2);
      }
      x.globalAlpha = 1;
      /* 凍った所は抜く */
      if (iceMask) {
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.globalCompositeOperation = 'destination-out';
        x.imageSmoothingEnabled = true;
        x.drawImage(iceMask, 0, 0, iceMask.width, iceMask.height, 0, 0, KO.ice.maskW * ws, KO.ice.maskH * ws);
        x.globalCompositeOperation = 'source-over';
      }
      ctx.drawImage(this.wfx, 0, 0, this.wfx.width, this.wfx.height, 0, y0, w, LH);
    },
    drawCalm: function (ctx) {
      var src = this.kf.now;
      ctx.drawImage(src, 0, 0, src.width, src.height, 0, V.y0, V.W, V.LH);
    },
    drawFog: function (ctx, tod) {
      var fog = this.fog; if (!fog.length) return;
      var P = PAL[Math.min(2, Math.round(tod))];
      for (var i = 0; i < fog.length; i++) {
        var f = fog[i], e = Math.sin(Math.PI * f.age / f.life);
        var pp = V.ppm(f.Z), wv = f.size * pp * (0.6 + f.age / f.life * 0.8), hv = wv * (0.9 + f.age * 0.15);
        var sx = V.sx(f.X, f.Z), sy = V.sy(f.Z) - f.y * pp - hv * 0.5;
        ctx.globalAlpha = Math.min(0.5, 0.16 * e * f.a);
        ctx.drawImage(this.fogSpr, sx - wv * 0.5, sy - hv * 0.5, wv, hv);
      }
      ctx.globalAlpha = 1;
    }
  };
})(window);
