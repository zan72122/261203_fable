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
      for (i = 0; i < 14; i++) {
        Z = 6.5 * Math.pow(1.2, i) * (0.9 + rnd() * 0.2); if (Z > 70) break;
        this.rocks.push({ X: W.Xls(Z) + (rnd() - 0.2) * 0.2, Z: Z, r: 0.07 + rnd() * 0.12, seed: (rnd() * 1e6) | 0 });
      }
      /* かれ草のかたまり（手前の岸） */
      this.tufts = [];
      for (i = 0; i < 9; i++) this.tufts.push({ u: rnd(), v: 0.15 + rnd() * 0.8, n: 6 + (rnd() * 8) | 0, hgt: 0.5 + rnd() * 0.7, seed: (rnd() * 1e6) | 0 });
      /* ヨシ（水の中） */
      this.reeds = [];
      for (i = 0; i < 24; i++) {
        var side = i < 9 ? 0 : 1;
        if (side === 0) { Z = 4.1 + rnd() * 0.9; X = -2.0 + rnd() * 0.9; }
        else { Z = 5 + rnd() * rnd() * 14; X = W.Xls(Z) + 0.1 + rnd() * 0.45; }
        if (Z < W.Znb(X) + 0.08) Z = W.Znb(X) + 0.08 + rnd() * 0.2;
        this.reeds.push({ X: X, Z: Z, hm: 0.45 + rnd() * 0.7, bend: 0.05 + (rnd() - 0.3) * 0.25, ph: rnd() * 6, plume: rnd() < 0.75, sw: 0, frozen: 0, seed: (rnd() * 1e6) | 0 });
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
      by = Math.floor(by - 30);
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
        this.drawSpruce(x, V.sx(t.X, t.Z), V.syh(t.Z, 0.4), V.ppm(t.Z) * t.hm, V.ppm(t.Z) * t.hm * t.wf, P, t.seed);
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
      var rnd = U.rng(r.seed), n = 7, pts = [];
      for (var i = 0; i < n; i++) { var a = Math.PI + i / (n - 1) * Math.PI, k = 0.75 + rnd() * 0.35; pts.push([cx + Math.cos(a) * rr * k, cy + Math.sin(a) * rr * 0.7 * k * m]); }
      x.fillStyle = U.rgb(U.mix(P.mRockShade, P.tree, 0.55));
      x.beginPath(); x.moveTo(cx - rr, cy);
      for (i = 0; i < n; i++) x.lineTo(pts[i][0], pts[i][1]);
      x.lineTo(cx + rr, cy); x.closePath(); x.fill();
      if (!mirror) {
        x.fillStyle = U.rgb(P.groundLit, 0.95);
        x.beginPath(); x.moveTo(pts[1][0], pts[1][1] + rr * 0.12);
        for (i = 1; i < n - 1; i++) x.lineTo(pts[i][0], pts[i][1] - rr * 0.05);
        x.quadraticCurveTo(cx, cy - rr * 0.25, pts[1][0], pts[1][1] + rr * 0.12); x.fill();
      }
    },
    /* もみの木：下がった枝の段（下の段から描いて上の枝先が重なる）と、枝の上にのった雪のかたまり */
    drawSpruce: function (x, cx, base, hp, wp, P, seed) {
      var rnd = U.rng(seed);
      var n = Math.max(6, Math.min(26, Math.round(hp / 15)));
      var top = base - hp;
      var col = P.tree, colB = U.mix(P.tree, [0, 0, 0], 0.25);
      var snow = P.treeSnow, snowL = P.treeSnowLit;
      x.fillStyle = U.rgb(U.mix(col, [40, 28, 26], 0.45));
      x.fillRect(cx - wp * 0.022, base - hp * 0.35, wp * 0.044, hp * 0.35);
      for (var i = n - 1; i >= 0; i--) {
        var u = (i + 0.6) / n, yb = top + hp * (0.03 + 0.93 * u), th = hp / n * 1.4;
        var sides = rnd() < 0.5 ? [-1, 1] : [1, -1];
        for (var si = 0; si < 2; si++) {
          var sd = sides[si];
          var L = wp * 0.5 * (0.1 + 0.9 * Math.pow(u, 0.9)) * (0.72 + rnd() * 0.45);
          var droop = L * (0.22 + rnd() * 0.22);
          var p0x = cx, p0y = yb - th * 0.35, p1x = cx + sd * L * 0.5, p1y = yb - th * 0.3 + droop * 0.05, p2x = cx + sd * L, p2y = yb + droop * 0.6;
          x.fillStyle = U.rgb(si ? col : colB);
          x.beginPath(); x.moveTo(p0x, p0y);
          x.quadraticCurveTo(p1x, p1y, p2x, p2y);
          x.lineTo(p2x - sd * L * 0.03, p2y + th * 0.35);
          var m = Math.max(3, Math.round(L / 5));
          for (var j = m - 1; j >= 0; j--) {
            var tt = j / m, qx = (1 - tt) * (1 - tt) * p0x + 2 * (1 - tt) * tt * p1x + tt * tt * p2x, qy = (1 - tt) * (1 - tt) * p0y + 2 * (1 - tt) * tt * p1y + tt * tt * p2y;
            var hang = th * (0.5 + 0.4 * rnd());
            x.lineTo(qx + sd * L / m * 0.5, qy + hang * 0.6);
            x.lineTo(qx, qy + hang);
          }
          x.closePath(); x.fill();
          /* 枝の上につもった雪：枝にそった帯（でこぼこ）＋ところどころのかたまり */
          var k = Math.max(3, Math.round(L / Math.max(2, th * 0.5))), t0 = 0.04 + rnd() * 0.08, t1 = 0.72 + rnd() * 0.22;
          var thick = th * (0.28 + rnd() * 0.18), pts = [];
          for (j = 0; j <= k; j++) {
            tt = t0 + (t1 - t0) * j / k;
            qx = (1 - tt) * (1 - tt) * p0x + 2 * (1 - tt) * tt * p1x + tt * tt * p2x; qy = (1 - tt) * (1 - tt) * p0y + 2 * (1 - tt) * tt * p1y + tt * tt * p2y;
            pts.push([qx, qy, thick * Math.sin(Math.PI * (j / k) * 0.92 + 0.12) * (0.6 + rnd() * 0.6)]);
          }
          x.fillStyle = U.rgb(U.mix(snow, col, 0.3), 0.92);
          x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
          for (j = 0; j < pts.length; j++) x.lineTo(pts[j][0], pts[j][1] + pts[j][2] * 0.55);
          for (j = pts.length - 1; j >= 0; j--) x.lineTo(pts[j][0], pts[j][1] - pts[j][2] * 0.5);
          x.closePath(); x.fill();
          x.fillStyle = U.rgb(sd > 0 ? snowL : snow, 0.96);
          x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
          for (j = 0; j < pts.length; j++) x.lineTo(pts[j][0], pts[j][1] + pts[j][2] * 0.1);
          for (j = pts.length - 1; j >= 0; j--) x.lineTo(pts[j][0], pts[j][1] - pts[j][2] * 0.55);
          x.closePath(); x.fill();
          if (L > 30 && rnd() < 0.6) {
            var pk = pts[(pts.length * (0.3 + rnd() * 0.5)) | 0];
            x.beginPath(); x.ellipse(pk[0], pk[1] - pk[2] * 0.5, thick * 1.1, thick * 0.6, 0, 0, U.TAU); x.fill();
          }
        }
      }
      /* てっぺん */
      x.strokeStyle = U.rgb(col); x.lineWidth = Math.max(0.6, wp * 0.02);
      x.beginPath(); x.moveTo(cx, top + hp * 0.06); x.lineTo(cx, top - hp * 0.02); x.stroke();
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
      /* ウサギの足あと（手前の雪を横切る） */
      var rr = U.rng(321), trk = 9;
      for (i = 0; i < trk; i++) {
        var u = (i + 0.3) / trk, tx = V.W * (0.12 + 0.8 * u), ly = this.lipY(tx), ty = ly + (V.H - ly) * (0.72 - 0.5 * u + 0.08 * Math.sin(u * 7));
        var sc = (ty - V.hY) / (V.H - V.hY) * 9;
        var ang = -0.35;
        var prints = [[-1.6, -0.5, 1, 0.55], [-1.6, 0.5, 1, 0.55], [0.6, 0, 0.55, 0.45], [1.6, 0.15, 0.55, 0.45]];
        for (var q = 0; q < 4; q++) {
          var pr = prints[q], px = tx + (pr[0] * Math.cos(ang) - pr[1] * Math.sin(ang) * 2) * sc, py = ty + (pr[0] * Math.sin(ang) * 0.4 + pr[1]) * sc * 0.5;
          x.fillStyle = U.rgb(U.mix(shade, P.hill, 0.2), 0.45);
          x.beginPath(); x.ellipse(px, py, sc * pr[2] * 0.75, sc * pr[3] * 0.32, ang * 0.3, 0, U.TAU); x.fill();
          x.fillStyle = U.rgb(P.groundLit, 0.5);
          x.beginPath(); x.ellipse(px + sc * 0.1, py + sc * 0.12, sc * pr[2] * 0.6, sc * pr[3] * 0.18, ang * 0.3, 0, U.TAU); x.fill();
        }
      }
      /* かれ草 */
      for (i = 0; i < this.tufts.length; i++) this.drawTuft(x, this.tufts[i], P);
      return c;
    },
    lipY: function (x) {
      var nb = this.nb;
      for (var i = 1; i < nb.length; i++) if (nb[i].x >= x) { var u = (x - nb[i - 1].x) / (nb[i].x - nb[i - 1].x); return U.lerp(nb[i - 1].y, nb[i].y, u); }
      return nb[nb.length - 1].y;
    },
    drawTuft: function (x, t, P) {
      var b = this.bbox, rnd = U.rng(t.seed);
      var cx = t.u * V.W, ly = this.lipY(cx), cy = ly + 10 + t.v * (V.H - ly - 10);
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
        this.drawSpruce(x, V.sx(t.X, t.Z), V.syh(t.Z, 0.4), V.ppm(t.Z) * t.hm, V.ppm(t.Z) * t.hm * t.wf, Pd, t.seed);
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
        var r = this.reeds[i], q = this.reedPath(r, mirror), m = mirror ? -1 : 1;
        var col = mirror ? U.mix([110, 92, 74], P.tree, 0.5) : U.mix([168, 140, 100], P.groundLit, 0.22);
        ctx.strokeStyle = U.rgb(col, mirror ? 0.45 : 0.95);
        ctx.lineWidth = Math.max(0.6, q.hp * 0.014);
        ctx.beginPath(); ctx.moveTo(q.bx, q.by); ctx.quadraticCurveTo(q.mx, q.my, q.tx, q.ty); ctx.stroke();
        /* 細い葉 */
        ctx.lineWidth = Math.max(0.5, q.hp * 0.009);
        ctx.beginPath(); ctx.moveTo(q.mx, q.my); ctx.quadraticCurveTo(q.mx + q.hp * 0.1, q.my - q.hp * 0.04 * m, q.mx + q.hp * (0.2 + r.sw), q.my + q.hp * 0.1 * m); ctx.stroke();
        if (r.plume) {
          /* 穂：細い毛がたれ下がる */
          var rnd = U.rng(r.seed), lean = r.bend + r.sw + 0.4;
          ctx.strokeStyle = U.rgb(mirror ? col : U.mix([200, 178, 150], P.groundLit, 0.3), mirror ? 0.35 : 0.8);
          ctx.lineWidth = Math.max(0.5, q.hp * 0.006);
          ctx.beginPath();
          for (var j = 0; j < 7; j++) {
            var l = q.hp * (0.1 + rnd() * 0.1), a = lean + (rnd() - 0.5) * 0.6;
            ctx.moveTo(q.tx, q.ty);
            ctx.quadraticCurveTo(q.tx + Math.sin(a) * l * 0.6, q.ty - Math.cos(a) * l * 0.3 * m, q.tx + Math.sin(a) * l, q.ty + l * 0.35 * m);
          }
          ctx.stroke();
        }
      }
      ctx.lineCap = 'butt';
    }
  };
})(window);
