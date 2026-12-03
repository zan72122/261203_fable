/* アサガオ — 床・透明な鉢・土（しみこむ水）・根 */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, V = AG.view, cam = AG.cam;

  var NB = 17;               /* 土の層（1cm ごと） */
  var P = AG.pot = {
    Rt: 12.6, Rb: 10.2, yBot: -18, yRim: 0.9, soilY: -1.4, deckY: -19.4,
    wet: [], saucer: 0, drips: [], texFront: null, texTop: null, texTopDry: null,
    shine: 0, roots: [], rootL: 0, slide: 0, alpha: 1,
    r: function (y) { return this.Rb + (this.Rt - this.Rb) * (y - this.yBot) / (this.yRim - this.yBot); },

    init: function () {
      for (var i = 0; i < NB; i++) this.wet[i] = i < 3 ? 0.18 : 0.3;
      this.buildTextures();
    },
    reset: function () {
      for (var i = 0; i < NB; i++) this.wet[i] = i < 3 ? 0.18 : 0.3;
      this.saucer = 0; this.roots = []; this.rootL = 0; this.drips.length = 0; this.shine = 0;
    },

    /* 土の粒（赤玉土・腐葉土・パーライト・鉢底石） */
    grains: function (x, w, h, ppc, squash, rnd, bottomStones) {
      var i, area = (w * h) / (ppc * ppc);
      /* こまかいむら */
      for (i = 0; i < area * 60; i++) {
        var fx = rnd() * w, fy = rnd() * h, fr = (0.02 + rnd() * 0.05) * ppc;
        x.fillStyle = rnd() < 0.5 ? 'rgba(30,18,10,0.22)' : 'rgba(150,110,76,0.18)';
        x.fillRect(fx, fy, fr * 2, fr * 2 * squash);
      }
      /* 腐葉土のかけら（細長い） */
      x.lineCap = 'round';
      for (i = 0; i < area * 3; i++) {
        var bx = rnd() * w, by = rnd() * h, a = rnd() * Math.PI, L = (0.12 + rnd() * 0.3) * ppc;
        x.strokeStyle = U.rgb([40 + rnd() * 30, 26 + rnd() * 16, 16 + rnd() * 8], 0.9); x.lineWidth = (0.03 + rnd() * 0.05) * ppc;
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(a) * L, by + Math.sin(a) * L * squash); x.stroke();
      }
      /* 粒 */
      for (i = 0; i < area * 9; i++) {
        var gx = rnd() * w, gy = rnd() * h, k = rnd();
        var rr = (0.04 + Math.pow(rnd(), 2.0) * 0.14) * ppc, col;
        if (k < 0.45) col = [110 + rnd() * 34, 66 + rnd() * 20, 40 + rnd() * 12];
        else if (k < 0.88) col = [52 + rnd() * 26, 36 + rnd() * 16, 24 + rnd() * 10];
        else if (k < 0.93) { col = [224, 222, 212]; rr *= 0.55; }
        else col = [30 + rnd() * 14, 24 + rnd() * 10, 18 + rnd() * 6];
        var ex = rr * (0.75 + rnd() * 0.5), ey = rr * squash * (0.65 + rnd() * 0.5), ro = rnd() * 3;
        x.fillStyle = U.rgb(U.mul(col, 0.62));
        x.beginPath(); x.ellipse(gx + rr * 0.12, gy + rr * 0.15 * squash, ex, ey, ro, 0, U.TAU); x.fill();
        x.fillStyle = U.rgb(col);
        x.beginPath(); x.ellipse(gx, gy, ex * 0.9, ey * 0.9, ro, 0, U.TAU); x.fill();
        if (rnd() < 0.3) { x.fillStyle = U.rgb(U.mix(col, [255, 240, 220], 0.3), 0.7); x.beginPath(); x.ellipse(gx - ex * 0.3, gy - ey * 0.35, ex * 0.3, ey * 0.25, ro, 0, U.TAU); x.fill(); }
      }
      if (bottomStones) {
        for (i = 0; i < 60; i++) {
          var sx = rnd() * w, sy = h - rnd() * 2.4 * ppc, sr = (0.35 + rnd() * 0.45) * ppc;
          var g0 = 128 + rnd() * 36, sc = [g0, g0 * 0.97, g0 * 0.92];
          var sg = x.createRadialGradient(sx - sr * 0.3, sy - sr * 0.4, sr * 0.1, sx, sy, sr);
          sg.addColorStop(0, U.rgb(U.mix(sc, [255, 255, 255], 0.22))); sg.addColorStop(1, U.rgb(U.mul(sc, 0.55)));
          x.fillStyle = sg; x.beginPath(); x.ellipse(sx, sy, sr, sr * 0.78, rnd() * 3, 0, U.TAU); x.fill();
          x.fillStyle = 'rgba(60,56,50,0.35)';
          for (var j = 0; j < 4; j++) { x.beginPath(); x.arc(sx + (rnd() - 0.5) * sr, sy + (rnd() - 0.5) * sr * 0.7, sr * 0.08, 0, U.TAU); x.fill(); }
        }
      }
    },

    buildTextures: function () {
      var ppc = 44, rnd = U.rng(11);
      /* 断面（前から見た土） */
      var w = 28 * ppc, h = 18 * ppc, c = U.makeCanvas(w, h), x = c.getContext('2d');
      var bg = x.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, 'rgb(92,64,44)'); bg.addColorStop(1, 'rgb(76,54,38)');
      x.fillStyle = bg; x.fillRect(0, 0, w, h);
      this.grains(x, w, h, ppc, 1, rnd, true);
      this.texFront = c; this.texFrontPPC = ppc;
      /* 上面（少し上から見た土） */
      var sq = 0.42, ht = Math.ceil(28 * ppc * sq), t = U.makeCanvas(w, ht), tx = t.getContext('2d');
      tx.fillStyle = 'rgb(98,70,48)'; tx.fillRect(0, 0, w, ht);
      this.grains(tx, w, ht, ppc, sq, rnd, false);
      this.texTop = t;
      /* 乾いた上面：白っぽく、ひびが入る */
      var d = U.makeCanvas(w, ht), dx = d.getContext('2d');
      dx.drawImage(t, 0, 0);
      dx.globalCompositeOperation = 'screen'; dx.fillStyle = 'rgba(120,104,90,0.7)'; dx.fillRect(0, 0, w, ht);
      dx.globalCompositeOperation = 'source-over';
      dx.strokeStyle = 'rgba(40,26,16,0.55)'; dx.lineCap = 'round';
      for (var i = 0; i < 26; i++) {
        var cx0 = rnd() * w, cy0 = rnd() * ht, a = rnd() * U.TAU, L = (2 + rnd() * 5) * ppc;
        dx.lineWidth = 1 + rnd() * 2; dx.beginPath(); dx.moveTo(cx0, cy0);
        for (var j = 0; j < 6; j++) { a += rnd() - 0.5; cx0 += Math.cos(a) * L / 6; cy0 += Math.sin(a) * L / 6 * sq; dx.lineTo(cx0, cy0); }
        dx.stroke();
      }
      this.texTopDry = d;
    },

    /* 水やり：上の層へ水を足す */
    water: function (amt) {
      this.wet[0] = Math.min(1.6, this.wet[0] + amt);
      this.shine = Math.min(1, this.shine + amt * 2);
    },
    /* 根のある層の平均湿り気（植物が感じる水） */
    rootWater: function (depth) {
      var n = Math.max(2, Math.min(NB, Math.round(depth))), s = 0;
      for (var i = 0; i < n; i++) s += Math.min(1, this.wet[i]);
      return s / n;
    },
    topWet: function () { return Math.min(1, (this.wet[0] + this.wet[1]) * 0.5); },

    update: function (dt, sunny, uptake) {
      var i, w = this.wet, cap = 0.62;
      /* しみこみ：多すぎる水は下へ */
      for (i = 0; i < NB; i++) {
        var ex = w[i] - cap;
        if (ex > 0) {
          var f = Math.min(ex, ex * 2.4 * dt + 0.02 * dt);
          w[i] -= f;
          if (i < NB - 1) w[i + 1] += f; else { this.saucer = Math.min(1, this.saucer + f * 0.35); if (Math.random() < f * 40) this.drip(); }
        }
        /* ゆっくり広がる（毛管） */
        if (i < NB - 1) { var d = (w[i] - w[i + 1]) * 0.08 * dt; w[i] -= d; w[i + 1] += d; }
      }
      /* 蒸発（表面ほど早い、日なたで早い） */
      var ev = (0.006 + 0.012 * sunny) * dt;
      w[0] = Math.max(0.05, w[0] - ev * 2.2); w[1] = Math.max(0.06, w[1] - ev * 1.2);
      for (i = 2; i < NB; i++) w[i] = Math.max(0.08, w[i] - ev * 0.25);
      /* 根が吸う */
      if (uptake > 0) { var rz = Math.max(3, Math.min(NB, Math.round(this.rootDepth || 4))); for (i = 1; i < rz; i++) w[i] = Math.max(0.08, w[i] - uptake * dt / rz); }
      this.saucer = Math.max(0, this.saucer - 0.004 * dt);
      this.shine = Math.max(0, this.shine - dt * 0.35);
      for (i = this.drips.length - 1; i >= 0; i--) {
        var p = this.drips[i]; p.vy -= 400 * dt; p.y += p.vy * dt * 0.01; p.t += dt;
        if (p.y < this.deckY + 0.5 || p.t > 1.2) this.drips.splice(i, 1);
      }
    },
    drip: function () { this.drips.push({ x: U.rand(-6, 6), y: this.yBot - 0.2, z: U.rand(-3, 6), vy: 0, t: 0 }); },

    /* 床（板張り） */
    drawDeck: function (ctx) {
      var y = this.deckY, W = V.W, H = V.H, s = cam.s;
      var zBack = -34;
      var top = cam.py(y, zBack), bot = H + 4;
      if (top > H) return;
      var gr = ctx.createLinearGradient(0, top, 0, Math.max(top + 1, bot));
      gr.addColorStop(0, 'rgb(150,112,78)'); gr.addColorStop(1, 'rgb(176,134,92)');
      ctx.fillStyle = gr; ctx.fillRect(0, top, W, bot - top);
      /* 板のすきま */
      var plank = 11, z0 = zBack, zEnd = zBack + 600;
      ctx.lineWidth = Math.max(1, s * 0.12);
      for (var z = z0 + plank; z < zEnd; z += plank) {
        var yy = cam.py(y, z); if (yy > H + 2) break; if (yy < top) continue;
        ctx.strokeStyle = 'rgba(70,48,30,0.55)';
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,230,190,0.14)';
        ctx.beginPath(); ctx.moveTo(0, yy + ctx.lineWidth); ctx.lineTo(W, yy + ctx.lineWidth); ctx.stroke();
        /* 木目 */
        var ph = yy - cam.py(y, z - plank);
        if (ph > 8) {
          ctx.strokeStyle = 'rgba(90,60,36,0.13)'; ctx.lineWidth = 1;
          for (var gk = 1; gk < 4; gk++) {
            var gy = yy - ph * (gk / 4 + (U.hash(seed + gk) - 0.5) * 0.12);
            ctx.beginPath(); ctx.moveTo(0, gy); ctx.bezierCurveTo(W * 0.3, gy + ph * 0.05, W * 0.6, gy - ph * 0.06, W, gy + ph * 0.03); ctx.stroke();
          }
        }
        /* 板の継ぎ目 */
        var seed = Math.floor(z * 7.3);
        var jx = cam.px(((U.hash(seed) * 260) - 130), z);
        ctx.strokeStyle = 'rgba(70,48,30,0.35)';
        ctx.beginPath(); ctx.moveTo(jx, yy); ctx.lineTo(jx, cam.py(y, z - plank)); ctx.stroke();
      }
      /* 奥のふち（影） */
      var eg = ctx.createLinearGradient(0, top, 0, top + Math.max(6, s * 2));
      eg.addColorStop(0, 'rgba(40,30,20,0.45)'); eg.addColorStop(1, 'rgba(40,30,20,0)');
      ctx.fillStyle = eg; ctx.fillRect(0, top, W, Math.max(6, s * 2));
      /* 鉢の影（太陽は左手前 → 右奥へ） */
      var L = AG.light.L, sh = AG.sky ? (1 - AG.sky.cover * 0.7) * AG.sky.amb : 1;
      var ox = -L.x / Math.max(0.3, L.y) * 9, oz = -L.z / Math.max(0.3, L.y) * 9;
      var cx = cam.px(ox, oz) + this.slideX(), cy = cam.py(y, oz - 2);
      var rx = (this.Rb + 3) * s * 1.25, ry = (this.Rb + 3) * s * cam.sinT * 1.5;
      var sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      sg.addColorStop(0, 'rgba(40,26,14,' + (0.42 * sh * this.alpha).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(40,26,14,0)');
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.translate(-cx, -cy);
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, cy, rx, 0, U.TAU); ctx.fill(); ctx.restore();
    },

    slideX: function () { return this.slide * V.W * 1.2; },

    ell: function (ctx, y, r, a0, a1, ccw) {
      ctx.ellipse(cam.px(0, 0) + this.slideX(), cam.py(y, 0), r * cam.s, r * cam.s * cam.sinT, 0, a0, a1, ccw);
    },
    /* 土の断面の形（前半分） */
    pathBody: function (ctx) {
      var ys = this.soilY, yb = this.yBot + 0.4;
      ctx.beginPath();
      this.ell(ctx, ys, this.r(ys) - 0.15, 0, Math.PI, false);
      this.ell(ctx, yb, this.r(yb) - 0.15, Math.PI, 0, true);
      ctx.closePath();
    },

    /* 鉢のうしろ側・受け皿・土（植物より先に描く） */
    drawBack: function (ctx) {
      var s = cam.s, sx = this.slideX(), cx = cam.px(0, 0) + sx;
      ctx.save(); ctx.globalAlpha = this.alpha;
      /* 受け皿 */
      var ys = this.deckY + 0.1, rs = this.Rb + 2.6;
      var syy = cam.py(ys, 0), syt = cam.py(ys + 1.4, 0);
      ctx.fillStyle = 'rgb(196,192,184)';
      ctx.beginPath(); ctx.ellipse(cx, syy, rs * s, rs * s * cam.sinT, 0, 0, Math.PI, false);
      ctx.ellipse(cx, syt, (rs + 0.6) * s, (rs + 0.6) * s * cam.sinT, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgb(222,218,210)';
      ctx.beginPath(); ctx.ellipse(cx, syt, (rs + 0.6) * s, (rs + 0.6) * s * cam.sinT, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgb(176,172,164)';
      ctx.beginPath(); ctx.ellipse(cx, syt + 0.2 * s, rs * s, rs * s * cam.sinT, 0, 0, U.TAU); ctx.fill();
      if (this.saucer > 0.02) {
        ctx.fillStyle = 'rgba(150,170,180,' + (0.55 * Math.min(1, this.saucer * 3)).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(cx, syt + 0.2 * s, rs * s * 0.97, rs * s * cam.sinT * 0.95, 0, 0, U.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.4 * Math.min(1, this.saucer * 3)).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(cx - rs * s * 0.45, syt, rs * s * 0.25, rs * s * cam.sinT * 0.2, 0, 0, U.TAU); ctx.fill();
      }
      /* 鉢の内側（奥の壁：透明でうっすら） */
      var yr = this.yRim, rr = this.r(yr), ysl = this.soilY;
      ctx.fillStyle = 'rgba(210,230,235,0.16)';
      ctx.beginPath(); this.ell(ctx, yr, rr, Math.PI, U.TAU, false); this.ell(ctx, ysl, this.r(ysl), 0, Math.PI, true); ctx.closePath(); ctx.fill();
      ctx.restore();
    },

    drawSoil: function (ctx, plant) {
      var s = cam.s, sx = this.slideX(), cx = cam.px(0, 0) + sx, ppc = this.texFrontPPC;
      ctx.save(); ctx.globalAlpha = this.alpha;
      /* 上面 */
      var ys = this.soilY, rS = this.r(ys);
      ctx.save();
      ctx.beginPath(); this.ell(ctx, ys, rS - 0.1, 0, U.TAU); ctx.clip();
      var tw = 28 * s, th = 28 * s * cam.sinT, ty = cam.py(ys, 0);
      ctx.drawImage(this.texTop, cx - tw / 2, ty - th / 2, tw, th);
      var dry = U.sstep(0.42, 0.16, this.topWet());
      if (dry > 0.01) { ctx.globalAlpha = dry * this.alpha; ctx.drawImage(this.texTopDry, cx - tw / 2, ty - th / 2, tw, th); ctx.globalAlpha = this.alpha; }
      var wt = U.sstep(0.3, 0.9, this.topWet());
      if (wt > 0.01) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgba(120,96,86,' + (wt * 0.75).toFixed(3) + ')';
        ctx.fillRect(cx - tw / 2, ty - th / 2, tw, th);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (this.shine > 0.01) {
        var sg = ctx.createRadialGradient(cx - rS * s * 0.3, ty - th * 0.08, 0, cx - rS * s * 0.3, ty, rS * s * 0.8);
        sg.addColorStop(0, 'rgba(255,255,255,' + (this.shine * 0.35).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(cx - tw / 2, ty - th / 2, tw, th);
      }
      /* 鉢の縁の影 */
      var rimSh = ctx.createLinearGradient(0, ty - th / 2, 0, ty - th / 2 + th * 0.35);
      rimSh.addColorStop(0, 'rgba(20,12,6,0.45)'); rimSh.addColorStop(1, 'rgba(20,12,6,0)');
      ctx.fillStyle = rimSh; ctx.fillRect(cx - tw / 2, ty - th / 2, tw, th * 0.4);
      if (plant) plant.drawSoilTop(ctx);
      ctx.restore();

      /* 断面 */
      ctx.save();
      this.pathBody(ctx); ctx.clip();
      var y0 = cam.py(ys, 0) - 0.5 * s, y1 = cam.py(this.yBot, -this.Rb) + 1;
      ctx.drawImage(this.texFront, cx - 14 * s, y0, 28 * s, Math.max(4, y1 - y0 + rS * s * cam.sinT));
      /* 湿り具合（上から下へ） */
      var gtop = cam.py(ys, rS), gbot = cam.py(this.yBot, this.Rb);
      /* 大きく寄ったときは粒をおちつかせる（ガラス越しのうす膜） */
      var film = U.sstep(26, 80, s) * 0.34;
      if (film > 0.01) { ctx.fillStyle = 'rgba(84,60,42,' + film.toFixed(3) + ')'; ctx.fillRect(cx - 14 * s, gtop - rS * s * cam.sinT, 28 * s, gbot - gtop + 2 * rS * s * cam.sinT); }
      var gr = ctx.createLinearGradient(0, gtop, 0, gbot), i;
      for (i = 0; i < NB; i++) {
        var a = U.sstep(0.18, 0.75, this.wet[i]) * 0.72;
        gr.addColorStop(i / (NB - 1), 'rgba(110,88,80,' + a.toFixed(3) + ')');
      }
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = gr; ctx.fillRect(cx - 14 * s, gtop - rS * s * cam.sinT, 28 * s, gbot - gtop + 2 * rS * s * cam.sinT);
      ctx.globalCompositeOperation = 'source-over';
      /* 乾いたところは白っぽく */
      var gd = ctx.createLinearGradient(0, gtop, 0, gbot);
      for (i = 0; i < NB; i++) gd.addColorStop(i / (NB - 1), 'rgba(200,180,160,' + (U.sstep(0.3, 0.1, this.wet[i]) * 0.25).toFixed(3) + ')');
      ctx.fillStyle = gd; ctx.fillRect(cx - 14 * s, gtop - rS * s * cam.sinT, 28 * s, gbot - gtop + 2 * rS * s * cam.sinT);
      if (plant) plant.drawUnderground(ctx);
      /* 前の壁の近くは明るく、奥へ回りこむ両端は暗く */
      var lg = ctx.createLinearGradient(cx - rS * s, 0, cx + rS * s, 0);
      lg.addColorStop(0, 'rgba(10,6,2,0.55)'); lg.addColorStop(0.18, 'rgba(10,6,2,0.05)'); lg.addColorStop(0.5, 'rgba(10,6,2,0)');
      lg.addColorStop(0.82, 'rgba(10,6,2,0.12)'); lg.addColorStop(1, 'rgba(10,6,2,0.65)');
      ctx.fillStyle = lg; ctx.fillRect(cx - rS * s, y0 - 10, 2 * rS * s, y1 - y0 + rS * s);
      ctx.restore();
      ctx.restore();
    },

    /* 透明な鉢の前の壁（つや・厚み） */
    drawFront: function (ctx) {
      var s = cam.s, sx = this.slideX(), cx = cam.px(0, 0) + sx;
      var yr = this.yRim, yb = this.yBot, rr = this.r(yr), rb = this.Rb;
      ctx.save(); ctx.globalAlpha = this.alpha;
      /* うっすら色のついた壁 */
      ctx.beginPath(); this.ell(ctx, yr, rr, 0, Math.PI, false); this.ell(ctx, yb, rb, Math.PI, 0, true); ctx.closePath();
      var wg = ctx.createLinearGradient(cx - rr * s, 0, cx + rr * s, 0);
      wg.addColorStop(0, 'rgba(190,225,230,0.38)'); wg.addColorStop(0.08, 'rgba(255,255,255,0.10)'); wg.addColorStop(0.2, 'rgba(255,255,255,0.32)');
      wg.addColorStop(0.27, 'rgba(255,255,255,0.04)'); wg.addColorStop(0.75, 'rgba(255,255,255,0.0)'); wg.addColorStop(0.9, 'rgba(255,255,255,0.12)');
      wg.addColorStop(1, 'rgba(170,210,220,0.42)');
      ctx.fillStyle = wg; ctx.fill();
      /* 縦のハイライト */
      ctx.globalCompositeOperation = 'lighter';
      var hx = cx - rr * s * 0.62, top = cam.py(yr, rr * 0.8), bot = cam.py(yb + 1, rb * 0.8);
      var hg = ctx.createLinearGradient(hx - s * 0.6, 0, hx + s * 0.9, 0);
      hg.addColorStop(0, 'rgba(255,255,255,0)'); hg.addColorStop(0.5, 'rgba(255,255,255,0.16)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg; ctx.beginPath();
      ctx.moveTo(hx - s * 0.6, top); ctx.lineTo(hx + s * 0.9, top); ctx.lineTo(hx + s * 0.6, bot); ctx.lineTo(hx - s * 0.5, bot); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      /* 縁（厚みのあるふち） */
      ctx.lineWidth = Math.max(1.5, s * 0.55);
      ctx.strokeStyle = 'rgba(225,240,242,0.85)';
      ctx.beginPath(); this.ell(ctx, yr, rr, 0, Math.PI, false); ctx.stroke();
      ctx.lineWidth = Math.max(1, s * 0.2);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); this.ell(ctx, yr + 0.2, rr - 0.1, 0.15, 1.3, false); ctx.stroke();
      ctx.strokeStyle = 'rgba(150,190,200,0.5)';
      ctx.beginPath(); this.ell(ctx, yr, rr, Math.PI, U.TAU, false); ctx.stroke();
      /* 輪郭（壁の厚み） */
      ctx.lineWidth = Math.max(1, s * 0.3);
      ctx.strokeStyle = 'rgba(160,200,205,0.6)';
      ctx.beginPath(); ctx.moveTo(cx - rr * s, cam.py(yr, 0)); ctx.lineTo(cx - rb * s, cam.py(yb, 0)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + rr * s, cam.py(yr, 0)); ctx.lineTo(cx + rb * s, cam.py(yb, 0)); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,225,230,0.7)';
      ctx.beginPath(); this.ell(ctx, yb, rb, 0, Math.PI, false); ctx.stroke();
      /* 水のしずく（鉢底から） */
      ctx.fillStyle = 'rgba(200,225,240,0.8)';
      for (var i = 0; i < this.drips.length; i++) {
        var p = this.drips[i];
        ctx.beginPath(); ctx.arc(cam.px(p.x, p.z) + sx, cam.py(p.y, p.z), Math.max(1, s * 0.2), 0, U.TAU); ctx.fill();
      }
      ctx.restore();
    }
  };
})(window);
