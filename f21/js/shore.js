/* 湖の結氷 — 岸（左の岸と木々・手前の雪の岸・ヨシ）とその水への映りこみ */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world, PAL = KO.PAL;

  var SH = KO.shore = {
    left: null, bot: null, trees: [], reeds: [], wl: [], lip: [], nb: [], rocks: [], tufts: [],
    lbox: null, bbox: null,
    build: function () {
      var w = V.W, h = V.H, s = V.dpr, i, Z, X;
      var rnd = U.rng(77123);
      /* 左の岸の水ぎわと、岸のふち（少し高い） */
      this.wl = []; this.lip = [];
      var Zs = 3.6;
      for (Z = Zs; Z < 260; Z *= 1.035) {
        X = W.Xls(Z);
        var hb = 0.32 + 0.35 * U.noise1(Z * 0.09, 21) + Z * 0.002;
        this.wl.push({ X: X, Z: Z, x: V.sx(X, Z), y: V.sy(Z) });
        this.lip.push({ X: X - 0.25, Z: Z, hb: hb, x: V.sx(X - 0.25, Z), y: V.syh(Z, hb) });
        if (V.sy(Z) < KO.sky.yw(V.sx(X, Z)) + 0.5) break;
      }
      /* 手前の岸のふち（画面の幅ぜんぶ） */
      this.nb = [];
      for (i = 0; i <= 60; i++) {
        var x = -20 + (w + 40) * i / 60;
        Z = W.Z0; for (var it = 0; it < 4; it++) { X = (x - V.cx) * Z / V.f; Z = W.Znb(X); }
        this.nb.push({ x: x, y: V.syh(Z, 0.12), yw: V.sy(Z), Z: Z, X: X });
      }
      /* 左の岸の木（手前ほど大きい） */
      this.trees = [];
      var spots = [[9.5, 5.2, 10.5], [15, 3.0, 6.5], [21, 4.0, 8.5], [28, 2.6, 6], [36, 5.5, 11], [47, 3.2, 9], [60, 6, 13], [78, 4, 12],
        [100, 8, 15], [125, 5, 13], [160, 9, 16], [200, 6, 15]];
      for (i = 0; i < spots.length; i++) {
        var sp = spots[i]; Z = sp[0]; X = W.Xls(Z) - sp[1];
        this.trees.push({ X: X, Z: Z, hm: sp[2], seed: (rnd() * 1e6) | 0, wf: 0.36 + rnd() * 0.08 });
        /* となりに小さい木 */
        if (i > 2) this.trees.push({ X: X - 2 - rnd() * 4, Z: Z * (1.04 + rnd() * 0.08), hm: sp[2] * (0.6 + rnd() * 0.3), seed: (rnd() * 1e6) | 0, wf: 0.34 + rnd() * 0.08 });
      }
      this.trees.sort(function (a, b) { return b.Z - a.Z; });
      /* 水ぎわの石 */
      this.rocks = [];
      for (i = 0; i < 16; i++) {
        Z = 4.4 * Math.pow(1.22, i) * (0.9 + rnd() * 0.2); if (Z > 90) break;
        this.rocks.push({ X: W.Xls(Z) + (rnd() - 0.3) * 0.25, Z: Z, r: 0.12 + rnd() * 0.2 });
      }
      /* かれ草のかたまり（手前の岸） */
      this.tufts = [];
      for (i = 0; i < 9; i++) this.tufts.push({ u: rnd(), v: 0.15 + rnd() * 0.8, n: 6 + (rnd() * 8) | 0, hgt: 0.5 + rnd() * 0.7, seed: (rnd() * 1e6) | 0 });
      /* ヨシ（水の中） */
      this.reeds = [];
      for (i = 0; i < 26; i++) {
        var side = i < 16 ? 0 : 1;
        if (side === 0) { Z = 4.0 + rnd() * 1.4; X = -2.1 + rnd() * 1.3; }
        else { Z = 5 + rnd() * 8; X = W.Xls(Z) + 0.15 + rnd() * 0.5; }
        if (Z < W.Znb(X) + 0.08) Z = W.Znb(X) + 0.08 + rnd() * 0.2;
        this.reeds.push({ X: X, Z: Z, hm: 0.9 + rnd() * 0.9, bend: (rnd() - 0.5) * 0.25, ph: rnd() * 6, plume: rnd() < 0.7, sw: 0, frozen: 0 });
      }
      this.reeds.sort(function (a, b) { return b.Z - a.Z; });
      /* 絵の範囲 */
      var lx = 0;
      for (i = 0; i < this.wl.length; i++) lx = Math.max(lx, this.wl[i].x);
      for (i = 0; i < this.trees.length; i++) { var t = this.trees[i]; lx = Math.max(lx, V.sx(t.X, t.Z) + V.ppm(t.Z) * t.hm * t.wf * 0.6); }
      lx = Math.min(w, Math.ceil(lx + 4));
      var ty = h; for (i = 0; i < this.trees.length; i++) { t = this.trees[i]; ty = Math.min(ty, V.syh(t.Z, t.hm + 0.5)); }
      ty = Math.max(0, Math.floor(ty - 4));
      this.lbox = { x: 0, y: ty, w: lx, h: h - ty };
      var by = h; for (i = 0; i < this.nb.length; i++) by = Math.min(by, this.nb[i].y);
      by = Math.floor(by - V.ppm(W.Z0) * 1.5);
      this.bbox = { x: 0, y: by, w: w, h: h - by };
      var L = [], B = [];
      for (var k = 0; k < 3; k++) { L.push(this.renderLeft(k, s)); B.push(this.renderBottom(k, s)); }
      this.left = U.KF(L); this.bot = U.KF(B);
    },
    /* ---------- 左の岸 ---------- */
    renderLeft: function (k, s) {
      var P = PAL[k], b = this.lbox, c = U.makeCanvas(b.w * s, b.h * s), x = c.getContext('2d');
      x.setTransform(s, 0, 0, s, -b.x * s, -b.y * s);
      var i, p, wl = this.wl, lip = this.lip;
      var snowTop = U.mix(P.ground, P.groundLit, 0.3), snowShade = U.mix(P.ground, P.hillSnow, 0.5);
      /* 地面（岸のふちから左） */
      x.beginPath();
      x.moveTo(-5, V.H + 5);
      for (i = 0; i < lip.length; i++) x.lineTo(lip[i].x, lip[i].y);
      var last = wl[wl.length - 1];
      x.lineTo(last.x, KO.sky.yw(last.x) - 0.6);
      for (i = 10; i >= 0; i--) { var xx = last.x * i / 10; x.lineTo(xx, KO.sky.yw(xx) - 0.6); }
      x.lineTo(-5, KO.sky.yw(0)); x.closePath();
      var gr = x.createLinearGradient(0, V.hY, 0, V.H);
      gr.addColorStop(0, U.rgb(P.ground)); gr.addColorStop(0.5, U.rgb(snowTop)); gr.addColorStop(1, U.rgb(U.mix(snowTop, [255, 255, 255], 0.15)));
      x.fillStyle = gr; x.fill();
      x.save(); x.clip();
      /* 吹きだまりの陰影（岸と平行な線） */
      var off = [0.8, 1.9, 3.3, 5.2, 7.8, 11];
      for (var j = 0; j < off.length; j++) {
        x.beginPath();
        for (i = 0; i < wl.length; i++) {
          var Z = wl[i].Z, X = wl[i].X - off[j] - 0.4 * U.noise1(Z * 0.2 + j * 3, 7);
          var yy = V.syh(Z, 0.35 + 0.1 * j), xs = V.sx(X, Z);
          if (i) x.lineTo(xs, yy); else x.moveTo(xs, yy);
        }
        x.lineWidth = 1 + 9 / (j + 1); x.strokeStyle = U.rgb(snowShade, 0.16); x.stroke();
        x.lineWidth = 0.8 + 3 / (j + 1); x.strokeStyle = U.rgb(P.groundLit, 0.22); x.save(); x.translate(0, -2 / (j + 1)); x.stroke(); x.restore();
      }
      x.restore();
      /* 岸のふち（水に面した斜面）：雪におおわれ、下ほど青い影 */
      this.drawBankFace(x, P, false);
      /* 石 */
      for (i = 0; i < this.rocks.length; i++) this.drawRock(x, this.rocks[i], P, false);
      /* 木（奥から） */
      for (i = 0; i < this.trees.length; i++) {
        var t = this.trees[i];
        this.drawSpruce(x, V.sx(t.X, t.Z), V.syh(t.Z, 0.4), V.ppm(t.Z) * t.hm, V.ppm(t.Z) * t.hm * t.wf, P, t.seed, false);
      }
      return c;
    },
    drawBankFace: function (x, P, mirror) {
      var wl = this.wl, lip = this.lip, i, m = mirror ? -1 : 1;
      x.beginPath();
      for (i = 0; i < lip.length; i++) x.lineTo(lip[i].x, mirror ? V.syh(lip[i].Z, -lip[i].hb) : lip[i].y);
      for (i = wl.length - 1; i >= 0; i--) x.lineTo(wl[i].x, wl[i].y);
      x.closePath();
      var gr = x.createLinearGradient(0, V.hY, 0, V.H);
      var top = U.mix(P.groundLit, P.ground, 0.2), bot = U.mix(P.hillSnow, P.mRockShade, 0.25);
      gr.addColorStop(0, U.rgb(top)); gr.addColorStop(1, U.rgb(bot));
      x.fillStyle = gr; x.fill();
      /* 水ぎわの暗い線（ぬれた土） */
      x.beginPath();
      for (i = 0; i < wl.length; i++) {
        var yy = V.syh(wl[i].Z, 0.05 * m);
        if (i) x.lineTo(wl[i].x, yy); else x.moveTo(wl[i].x, yy);
      }
      for (i = wl.length - 1; i >= 0; i--) x.lineTo(wl[i].x, wl[i].y);
      x.closePath(); x.fillStyle = U.rgb(U.mix(P.mRockShade, P.tree, 0.4), 0.8); x.fill();
      if (!mirror) {
        /* ふちの明るい雪 */
        x.beginPath();
        for (i = 0; i < lip.length; i++) { if (i) x.lineTo(lip[i].x, lip[i].y); else x.moveTo(lip[i].x, lip[i].y); }
        x.lineWidth = 1.6; x.strokeStyle = U.rgb(P.groundLit, 0.9); x.stroke();
      }
    },
    drawRock: function (x, r, P, mirror) {
      var cx = V.sx(r.X, r.Z), cy = V.sy(r.Z), rr = V.ppm(r.Z) * r.r, m = mirror ? -1 : 1;
      if (rr < 0.8) return;
      x.fillStyle = U.rgb(U.mix(P.mRockShade, P.tree, 0.5));
      x.beginPath(); x.ellipse(cx, cy - rr * 0.35 * m, rr, rr * 0.55, 0, 0, U.TAU); x.fill();
      if (!mirror) {
        x.fillStyle = U.rgb(P.groundLit);
        x.beginPath(); x.ellipse(cx + rr * 0.1, cy - rr * 0.62, rr * 0.82, rr * 0.3, 0, 0, U.TAU); x.fill();
      }
    },
    /* もみの木（段ごとに下がった枝と、上にのった雪） */
    drawSpruce: function (x, cx, base, hp, wp, P, seed, mirror) {
      var rnd = U.rng(seed), m = mirror ? -1 : 1;
      var tiers = Math.max(4, Math.min(16, Math.round(hp / 22)));
      var col = P.tree, colL = U.mix(P.tree, [80, 96, 90], 0.25);
      var snow = P.treeSnow, snowL = P.treeSnowLit;
      /* 幹 */
      x.fillStyle = U.rgb(U.mix(col, [40, 30, 30], 0.4));
      x.fillRect(cx - wp * 0.03, mirror ? base : base - hp * 0.12, wp * 0.06, hp * 0.12);
      var top = base - hp * m;
      for (var i = 0; i < tiers; i++) {
        var u0 = i / tiers, u1 = (i + 1) / tiers;
        var yA = top + hp * m * (u0 * 0.92), yB = top + hp * m * (u1 * 0.92 + 0.05);
        var ww = wp * 0.5 * (0.12 + 0.88 * Math.pow(u1, 0.9)) * (0.85 + rnd() * 0.3);
        var droop = (yB - yA) * (0.55 + rnd() * 0.3);
        x.fillStyle = U.rgb(i % 2 ? col : U.mix(col, colL, 0.5));
        x.beginPath();
        x.moveTo(cx, yA);
        x.quadraticCurveTo(cx - ww * 0.55, yA + droop * 0.25, cx - ww, yB);
        /* 下のふち：ぎざぎざ */
        var nj = Math.max(3, Math.round(ww / 6));
        for (var j = 1; j <= nj; j++) {
          var u = j / nj, px = cx - ww + 2 * ww * u, py = yB - Math.sin(u * Math.PI) * droop * 0.35 * m;
          x.lineTo(px - ww / nj * 0.5, py + (rnd() * 0.4 + 0.2) * (yB - yA) * 0.25);
          x.lineTo(px, py);
        }
        x.quadraticCurveTo(cx + ww * 0.55, yA + droop * 0.25, cx, yA);
        x.fill();
        if (mirror) continue;
        /* 雪：枝の上側に白い帯、日の出側（右）は明るく */
        var sw = Math.max(0.8, (yB - yA) * 0.22);
        x.lineCap = 'round';
        for (var sd = -1; sd <= 1; sd += 2) {
          x.strokeStyle = U.rgb(sd > 0 ? snowL : snow, 0.92);
          x.lineWidth = sw;
          x.beginPath();
          var sx0 = cx + sd * ww * 0.08, sy0 = yA + (yB - yA) * 0.18;
          var sx1 = cx + sd * ww * (0.7 + rnd() * 0.2), sy1 = yB - (yB - yA) * 0.28;
          x.moveTo(sx0, sy0); x.quadraticCurveTo(cx + sd * ww * 0.4, yA + droop * 0.2, sx1, sy1);
          x.stroke();
          /* 雪のかたまり */
          var nc = 1 + (rnd() * 3) | 0;
          for (var q = 0; q < nc; q++) {
            var uu = 0.25 + rnd() * 0.6;
            x.fillStyle = U.rgb(sd > 0 ? snowL : snow, 0.9);
            x.beginPath(); x.ellipse(cx + sd * ww * uu, yA + (yB - yA) * (0.2 + uu * 0.45), sw * (0.8 + rnd()), sw * 0.6, 0, 0, U.TAU); x.fill();
          }
        }
      }
      x.lineCap = 'butt';
    },
    /* ---------- 手前の岸 ---------- */
    renderBottom: function (k, s) {
      var P = PAL[k], b = this.bbox, c = U.makeCanvas(b.w * s, b.h * s), x = c.getContext('2d');
      x.setTransform(s, 0, 0, s, -b.x * s, -b.y * s);
      var nb = this.nb, i;
      var snow = U.mix(P.ground, P.groundLit, 0.55), shade = U.mix(P.ground, P.hillSnow, 0.55);
      x.beginPath(); x.moveTo(-20, V.H + 5);
      for (i = 0; i < nb.length; i++) x.lineTo(nb[i].x, nb[i].y);
      x.lineTo(V.W + 20, V.H + 5); x.closePath();
      var gr = x.createLinearGradient(0, b.y, 0, V.H);
      gr.addColorStop(0, U.rgb(shade)); gr.addColorStop(0.25, U.rgb(snow)); gr.addColorStop(1, U.rgb(U.mix(snow, [255, 255, 255], 0.3)));
      x.fillStyle = gr; x.fill();
      x.save(); x.clip();
      /* 雪面のうねり */
      var rnd = U.rng(991);
      for (i = 0; i < 26; i++) {
        var ex = rnd() * V.W, ey = b.y + (0.25 + rnd() * 0.75) * b.h, er = 30 + rnd() * 90;
        x.save(); x.translate(ex, ey); x.scale(1, 0.18);
        var rg = x.createRadialGradient(0, -er * 0.3, 0, 0, 0, er);
        rg.addColorStop(0, U.rgb(P.groundLit, 0.35)); rg.addColorStop(0.6, U.rgb(shade, 0.12)); rg.addColorStop(1, U.rgb(shade, 0));
        x.fillStyle = rg; x.fillRect(-er, -er, er * 2, er * 2); x.restore();
      }
      x.restore();
      /* ふちの明るい線と影 */
      x.beginPath();
      for (i = 0; i < nb.length; i++) { if (i) x.lineTo(nb[i].x, nb[i].y); else x.moveTo(nb[i].x, nb[i].y); }
      x.lineWidth = 2; x.strokeStyle = U.rgb(P.groundLit, 0.95); x.stroke();
      x.save(); x.translate(0, 3); x.lineWidth = 4; x.strokeStyle = U.rgb(shade, 0.35); x.stroke(); x.restore();
      /* かれ草 */
      for (i = 0; i < this.tufts.length; i++) this.drawTuft(x, this.tufts[i], P);
      return c;
    },
    drawTuft: function (x, t, P) {
      var b = this.bbox, rnd = U.rng(t.seed);
      var cx = t.u * V.W, cy = b.y + b.h * (0.3 + t.v * 0.7);
      var sc = (cy - V.hY) / (V.H - V.hY) * V.H * 0.06 * t.hgt;
      x.lineCap = 'round';
      for (var i = 0; i < t.n; i++) {
        var a = -Math.PI / 2 + (rnd() - 0.5) * 1.1, l = sc * (0.5 + rnd() * 0.6);
        var c = U.mix([150, 128, 96], P.groundLit, 0.25 + rnd() * 0.25);
        x.strokeStyle = U.rgb(c, 0.9); x.lineWidth = 0.6 + rnd() * 0.9;
        var bx = cx + (rnd() - 0.5) * sc * 0.4;
        x.beginPath(); x.moveTo(bx, cy);
        x.quadraticCurveTo(bx + Math.cos(a) * l * 0.5, cy + Math.sin(a) * l * 0.6, bx + Math.cos(a + 0.3 * (rnd() - 0.3)) * l, cy + Math.sin(a) * l);
        x.stroke();
      }
      /* 根元の雪 */
      x.fillStyle = U.rgb(P.groundLit, 0.9);
      x.beginPath(); x.ellipse(cx, cy + 1, sc * 0.35, sc * 0.08, 0, 0, U.TAU); x.fill();
    },
    blend: function (tod) { this.left.blend(tod); this.bot.blend(tod); },
    drawLeft: function (ctx) {
      var b = this.lbox; ctx.drawImage(this.left.now, 0, 0, this.left.now.width, this.left.now.height, b.x, b.y, b.w, b.h);
    },
    drawBottom: function (ctx) {
      var b = this.bbox; ctx.drawImage(this.bot.now, 0, 0, this.bot.now.width, this.bot.now.height, b.x, b.y, b.w, b.h);
    },
    /* ---------- 水への映りこみ（湖の絵を作るときに呼ばれる） ---------- */
    drawReflections: function (x, k) {
      var P = PAL[k], i;
      var Pd = {}; for (var key in P) Pd[key] = P[key];
      /* 映りこみは少し暗く、青く */
      Pd.tree = U.mix(P.tree, [10, 18, 30], 0.3);
      Pd.groundLit = U.mix(P.groundLit, P.hillSnow, 0.3); Pd.ground = U.mix(P.ground, P.hillSnow, 0.3);
      for (i = 0; i < this.trees.length; i++) {
        var t = this.trees[i], yw = V.sy(t.Z);
        x.save(); x.translate(0, 2 * yw); x.scale(1, -1);
        this.drawSpruce(x, V.sx(t.X, t.Z), V.syh(t.Z, 0.4), V.ppm(t.Z) * t.hm, V.ppm(t.Z) * t.hm * t.wf, Pd, t.seed, false);
        x.restore();
      }
      this.drawBankFace(x, Pd, true);
      for (i = 0; i < this.rocks.length; i++) this.drawRock(x, this.rocks[i], Pd, true);
    },
    /* ---------- ヨシ（風でゆれる。氷に閉じこめられると止まる） ---------- */
    updateReeds: function (dt, t, wind, iceAt) {
      for (var i = 0; i < this.reeds.length; i++) {
        var r = this.reeds[i];
        if (!r.frozen && iceAt(r.X, r.Z) > 0.6) r.frozen = 1;
        var target = r.frozen ? r.sw * 0.98 : Math.sin(t * 1.3 + r.ph) * 0.04 + wind.x * 0.25 + Math.sin(t * 7 + r.ph) * 0.03 * Math.abs(wind.x);
        if (!r.frozen) r.sw = U.approach(r.sw, target, 4, dt);
      }
    },
    reedPath: function (r, mirror) {
      var bx = V.sx(r.X, r.Z), by = V.sy(r.Z), hp = V.ppm(r.Z) * r.hm, m = mirror ? -1 : 1;
      var lean = r.bend + r.sw;
      return { bx: bx, by: by, tx: bx + lean * hp, ty: by - hp * m * Math.cos(lean), mx: bx + lean * hp * 0.35, my: by - hp * 0.55 * m, hp: hp };
    },
    drawReeds: function (ctx, P, mirror) {
      ctx.lineCap = 'round';
      for (var i = 0; i < this.reeds.length; i++) {
        var r = this.reeds[i], q = this.reedPath(r, mirror);
        var col = mirror ? U.mix([120, 100, 80], P.tree, 0.45) : U.mix([176, 146, 104], P.groundLit, 0.2);
        ctx.strokeStyle = U.rgb(col, mirror ? 0.5 : 0.95);
        ctx.lineWidth = Math.max(0.7, q.hp * 0.012);
        ctx.beginPath(); ctx.moveTo(q.bx, q.by); ctx.quadraticCurveTo(q.mx, q.my, q.tx, q.ty); ctx.stroke();
        /* 葉 */
        ctx.lineWidth = Math.max(0.6, q.hp * 0.008);
        ctx.beginPath(); ctx.moveTo(q.mx, q.my); ctx.quadraticCurveTo(q.mx + q.hp * 0.12, q.my + q.hp * 0.02 * (mirror ? -1 : 1), q.mx + q.hp * (0.22 + r.sw), q.my + q.hp * 0.12 * (mirror ? -1 : 1)); ctx.stroke();
        if (r.plume) {
          ctx.fillStyle = U.rgb(mirror ? col : U.mix([196, 170, 140], P.groundLit, 0.35), mirror ? 0.4 : 0.9);
          ctx.beginPath(); ctx.ellipse(q.tx + q.hp * 0.03, q.ty + q.hp * 0.06 * (mirror ? -1 : 1), q.hp * 0.035, q.hp * 0.1, -(r.bend + r.sw) - 0.2, 0, U.TAU); ctx.fill();
        }
      }
      ctx.lineCap = 'butt';
    }
  };
})(window);
