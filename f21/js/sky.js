/* 湖の結氷 — 空・山・向こう岸の森（夜明け前・朝焼け・朝の3枚を作っておき、時刻でまぜる） */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world;

  /* 0: 夜明け前  1: 朝焼け（日の出直前）  2: 朝 */
  var PAL = [
    { sky: [[0, [46, 61, 110]], [0.42, [86, 104, 156]], [0.72, [150, 143, 184]], [0.9, [206, 164, 182]], [1, [232, 188, 176]]],
      glow: [255, 168, 150, 0.22], star: 1, moon: 1,
      cloudLo: [236, 178, 190, 0.42], cloudHi: [112, 122, 168, 0.32],
      mSnowLit: [190, 188, 220], mSnowShade: [150, 156, 196], mRockLit: [92, 96, 134], mRockShade: [76, 80, 120], mHaze: [168, 160, 196],
      hill: [52, 60, 92], hillSnow: [140, 146, 184], hillHaze: [140, 136, 178],
      tree: [27, 36, 56], treeSnow: [128, 138, 178], treeSnowLit: [150, 156, 196], ground: [176, 180, 214], groundLit: [196, 194, 222], haze2: [120, 122, 160] },
    { sky: [[0, [62, 88, 150]], [0.42, [122, 146, 200]], [0.72, [196, 182, 212]], [0.9, [242, 196, 178]], [1, [255, 214, 160]]],
      glow: [255, 186, 120, 0.42], star: 0.25, moon: 0.7,
      cloudLo: [255, 196, 160, 0.55], cloudHi: [150, 148, 190, 0.3],
      mSnowLit: [252, 190, 170], mSnowShade: [168, 168, 210], mRockLit: [150, 112, 120], mRockShade: [88, 90, 132], mHaze: [196, 180, 206],
      hill: [58, 62, 92], hillSnow: [170, 164, 200], hillHaze: [170, 160, 196],
      tree: [32, 40, 58], treeSnow: [160, 158, 196], treeSnowLit: [236, 190, 176], ground: [200, 196, 226], groundLit: [246, 206, 196], haze2: [160, 150, 186] },
    { sky: [[0, [74, 128, 200]], [0.42, [134, 180, 228]], [0.72, [194, 220, 240]], [0.9, [230, 238, 244]], [1, [255, 242, 222]]],
      glow: [255, 236, 200, 0.4], star: 0, moon: 0.25,
      cloudLo: [255, 250, 244, 0.55], cloudHi: [206, 216, 236, 0.35],
      mSnowLit: [250, 252, 255], mSnowShade: [176, 196, 226], mRockLit: [120, 128, 150], mRockShade: [84, 96, 128], mHaze: [196, 214, 236],
      hill: [44, 64, 72], hillSnow: [206, 220, 238], hillHaze: [176, 196, 222],
      tree: [30, 50, 48], treeSnow: [178, 198, 226], treeSnowLit: [255, 250, 240], ground: [214, 228, 244], groundLit: [255, 252, 246], haze2: [170, 192, 220] }
  ];
  KO.PAL = PAL;

  var S = KO.sky = {
    K: [], L: [], now: null, landNow: null, todNow: -1, Hs: 0,
    sun: { x: 0, y: 0, r: 10, up: 0 },
    clouds: [], stars: [], trees: [], ridgeFar: null, ridgeMid: null,
    yw: function (x) {
      /* 向こう岸の水ぎわ（画面 y） */
      var Z = 240, X = (x - V.cx) * Z / V.f; Z = W.Zfs(X); return V.sy(Z);
    },
    build: function () {
      var s = V.dpr, w = V.W, h = V.H, hY = V.hY;
      this.Hs = Math.ceil(hY + V.f * V.hc / 200 + 6);
      var rnd = U.rng(20261203);
      /* 雲 */
      this.clouds = [];
      for (var i = 0; i < 13; i++) {
        var c = { x: rnd() * w * 1.2 - w * 0.1, y: hY * (0.3 + rnd() * 0.5), len: w * (0.08 + rnd() * 0.26), th: 2 + rnd() * 7, blobs: [] };
        var nb = 6 + (rnd() * 8) | 0;
        for (var j = 0; j < nb; j++) c.blobs.push({ dx: (rnd() - 0.5) * c.len, dy: (rnd() - 0.5) * c.th * 1.4, rx: c.len * (0.12 + rnd() * 0.22), ry: c.th * (0.6 + rnd() * 0.7) });
        this.clouds.push(c);
      }
      this.stars = [];
      for (i = 0; i < 110; i++) this.stars.push({ x: rnd() * w, y: Math.pow(rnd(), 1.6) * hY * 0.8, r: 0.4 + rnd() * rnd() * 1.1, a: 0.25 + rnd() * 0.75 });
      /* 山の稜線（画面の幅に対する割合で決める＝向きが変わっても同じ形） */
      var n = Math.ceil(w) + 2;
      this.ridgeFar = new Float32Array(n); this.ridgeMid = new Float32Array(n);
      for (i = 0; i < n; i++) {
        var u = i / w;
        var m = 0, amp = 1, fr = 2.2, tot = 0;
        for (var o = 0; o < 5; o++) { var nn = U.noise1(u * fr + o * 17.3, 11 + o); m += (1 - Math.abs(nn * 2 - 1)) * amp; tot += amp; amp *= 0.5; fr *= 2.1; }
        m /= tot; m = Math.pow(m, 2.2);
        var big = U.noise1(u * 1.3 + 2.5, 3);
        this.ridgeFar[i] = hY - h * (0.025 + 0.15 * m * (0.45 + 0.75 * big));
        var m2 = 0; amp = 1; fr = 4; tot = 0;
        for (o = 0; o < 4; o++) { m2 += U.noise1(u * fr + o * 5.1, 31 + o) * amp; tot += amp; amp *= 0.5; fr *= 2.3; }
        m2 /= tot;
        this.ridgeMid[i] = hY - h * (0.012 + 0.045 * m2 * m2 * 1.6);
      }
      /* 向こう岸の森（3列：奥ほどかすむ） */
      this.trees = [];
      for (var row = 0; row < 3; row++) {
        var x = -10;
        while (x < w + 10) {
          var sc = V.f / 240 * (row === 0 ? 0.8 : row === 1 ? 0.95 : 1.1);
          var kind = rnd() < 0.18 && row > 0 ? 1 : 0; /* 1: 葉の落ちた木 */
          var hm = kind ? 8 + rnd() * 8 : 9 + rnd() * 14;
          var tw = hm * sc * (kind ? 0.55 : 0.28 + rnd() * 0.08);
          this.trees.push({ x: x, row: row, hp: hm * sc, w: tw, kind: kind, seed: (rnd() * 1e6) | 0, lean: (rnd() - 0.5) * 0.06 });
          x += tw * (0.35 + rnd() * 0.5) + (rnd() < 0.06 ? tw * 3 : 0);
        }
      }
      this.trees.sort(function (a, b) { return a.row - b.row; });
      this.K = []; this.L = [];
      for (var k = 0; k < 3; k++) { this.K.push(this.renderSky(k, s)); this.L.push(this.renderLand(k, s)); }
      this.now = U.makeCanvas(w * s, this.Hs * s); this.landNow = U.makeCanvas(w * s, this.Hs * s);
      this.todNow = -1;
    },
    renderSky: function (k, s) {
      var P = PAL[k], w = V.W, hY = V.hY, Hs = this.Hs;
      var c = U.makeCanvas(w * s, Hs * s), x = c.getContext('2d');
      x.scale(s, s);
      var gr = x.createLinearGradient(0, 0, 0, hY);
      for (var i = 0; i < P.sky.length; i++) gr.addColorStop(P.sky[i][0], U.rgb(P.sky[i][1]));
      x.fillStyle = gr; x.fillRect(0, 0, w, Hs);
      /* 日の出の方向の明るみ */
      var sx = this.sunX(), gl = P.glow;
      x.save(); x.translate(sx, hY); x.scale(1, 0.42);
      var rg = x.createRadialGradient(0, 0, 0, 0, 0, w * 0.75);
      rg.addColorStop(0, 'rgba(' + gl[0] + ',' + gl[1] + ',' + gl[2] + ',' + gl[3] + ')');
      rg.addColorStop(0.35, 'rgba(' + gl[0] + ',' + gl[1] + ',' + gl[2] + ',' + (gl[3] * 0.4) + ')');
      rg.addColorStop(1, 'rgba(' + gl[0] + ',' + gl[1] + ',' + gl[2] + ',0)');
      x.fillStyle = rg; x.fillRect(-w * 0.8, -hY * 3, w * 1.6, hY * 3 + 40);
      x.restore();
      /* 星 */
      if (P.star > 0) {
        for (i = 0; i < this.stars.length; i++) {
          var st = this.stars[i], fade = 1 - st.y / (hY * 0.85);
          x.fillStyle = 'rgba(255,250,240,' + (st.a * P.star * fade).toFixed(3) + ')';
          x.beginPath(); x.arc(st.x, st.y, st.r, 0, U.TAU); x.fill();
        }
      }
      /* 有明の月（細い） */
      if (P.moon > 0) {
        var mx = w * 0.82, my = hY * 0.28, mr = Math.max(5, V.H * 0.011);
        x.save();
        x.fillStyle = 'rgba(255,248,230,' + (0.85 * P.moon) + ')';
        x.beginPath(); x.arc(mx, my, mr, -Math.PI * 0.62, Math.PI * 0.62, false);
        x.arc(mx - mr * 0.45, my, mr * 0.86, Math.PI * 0.5, -Math.PI * 0.5, true); x.fill();
        x.restore();
      }
      /* 雲（うすい層雲。下側が朝の色に染まる） */
      for (i = 0; i < this.clouds.length; i++) {
        var cl = this.clouds[i];
        for (var j = 0; j < cl.blobs.length; j++) {
          var b = cl.blobs[j];
          this.softEllipse(x, cl.x + b.dx, cl.y + b.dy - b.ry * 0.35, b.rx, b.ry, P.cloudHi);
          this.softEllipse(x, cl.x + b.dx, cl.y + b.dy + b.ry * 0.2, b.rx * 0.95, b.ry * 0.7, P.cloudLo);
        }
      }
      return c;
    },
    softEllipse: function (x, cx, cy, rx, ry, col) {
      x.save(); x.translate(cx, cy); x.scale(1, ry / rx);
      var g2 = x.createRadialGradient(0, 0, 0, 0, 0, rx);
      g2.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + col[3] + ')');
      g2.addColorStop(0.5, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (col[3] * 0.5) + ')');
      g2.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
      x.fillStyle = g2; x.fillRect(-rx, -rx, rx * 2, rx * 2);
      x.restore();
    },
    sunX: function () { return V.W * 0.64; },
    /* 山と森と向こう岸の雪 */
    renderLand: function (k, s) {
      var P = PAL[k], w = V.W, hY = V.hY, Hs = this.Hs;
      var c = U.makeCanvas(w * s, Hs * s), x = c.getContext('2d');
      this.renderMountains(c, P, s, k);
      x.setTransform(s, 0, 0, s, 0, 0);
      /* 向こう岸の地面（雪） */
      var i, yw;
      x.fillStyle = U.rgb(P.ground);
      x.beginPath(); x.moveTo(0, hY - 2);
      for (i = 0; i <= 40; i++) { var xx = w * i / 40; x.lineTo(xx, this.yw(xx) - 0.6); }
      x.lineTo(w, hY - 2); x.closePath(); x.fill();
      /* 森 */
      for (i = 0; i < this.trees.length; i++) this.drawFarTree(x, this.trees[i], P, k);
      /* 岸の雪のふち（明るい線）と、水ぎわの影 */
      x.beginPath();
      for (i = 0; i <= 80; i++) { xx = w * i / 80; yw = this.yw(xx); if (i) x.lineTo(xx, yw - 1.2); else x.moveTo(xx, yw - 1.2); }
      for (i = 80; i >= 0; i--) { xx = w * i / 80; yw = this.yw(xx); x.lineTo(xx, yw + 0.2); }
      x.closePath(); x.fillStyle = U.rgb(P.groundLit); x.fill();
      return c;
    },
    renderMountains: function (c, P, s, k) {
      var x = c.getContext('2d'), w = V.W, hY = V.hY;
      var top = Math.floor(Math.min.apply(null, Array.prototype.slice.call(this.ridgeFar)) - 2);
      var bot = Math.ceil(hY + 2);
      var pw = Math.round(w * s), y0 = Math.floor(top * s), ph = Math.ceil(bot * s) - y0;
      if (ph <= 0) return;
      var img = x.createImageData(pw, ph), d = img.data;
      var rf = this.ridgeFar, rm = this.ridgeMid, n = rf.length;
      var sl = function (arr, xx) { var i = Math.max(1, Math.min(n - 2, xx | 0)); return (arr[i + 1] - arr[i - 1]) * 0.5; };
      var sunAmt = k === 0 ? 0.25 : 1;
      for (var px = 0; px < pw; px++) {
        var xc = px / s, ix = Math.min(n - 1, xc | 0);
        var rF = rf[ix], rM = rm[ix];
        for (var py = 0; py < ph; py++) {
          var yc = (py + y0) / s, o = (py * pw + px) * 4, col, a = 1;
          if (yc >= rM - 0.5) {
            /* 手前の丘：森に雪がまだらにのる */
            a = U.clamp(yc - rM + 0.5, 0, 1) * 1;
            var nn = U.noise2(xc * 0.9, yc * 1.3), nn2 = U.noise2(xc * 0.23 + 40, yc * 0.3);
            var snow = U.sstep(0.45, 0.75, nn * 0.6 + nn2 * 0.5);
            col = U.mix(P.hill, P.hillSnow, snow * 0.75);
            col = U.mix(col, P.hillHaze, 0.35 * (1 - U.sat((yc - rM) / 18)));
          } else if (yc >= rF - 0.5) {
            a = U.clamp(yc - rF + 0.5, 0, 1);
            var depth = yc - rF, rel = depth / Math.max(4, hY - rF);
            /* 稜線の向きで日なた・日かげ（下へいくほど少しずらして尾根筋に見せる） */
            var jx = xc + (U.noise1(yc * 0.11 + xc * 0.013, 4) - 0.5) * depth * 0.9;
            var slope = sl(rf, jx) + (U.noise2(jx * 0.05, yc * 0.04) - 0.5) * 0.9;
            var lit = U.sstep(-0.35, 0.35, slope) * sunAmt + (1 - sunAmt) * 0.5;
            var gully = U.noise2(xc * 0.35, yc * 0.06);
            var snowLim = 0.55 + 0.3 * U.noise1(xc * 0.02, 8) - (gully - 0.5) * 0.5;
            var isSnow = rel < snowLim ? 1 : U.sstep(snowLim + 0.12, snowLim, rel);
            var rock = U.sstep(0.62, 0.78, gully) * U.sstep(0.3, 0.9, Math.abs(slope)) * 0.8;
            isSnow *= 1 - rock;
            var cs = U.mix(P.mSnowShade, P.mSnowLit, lit), cr = U.mix(P.mRockShade, P.mRockLit, lit);
            col = U.mix(cr, cs, isSnow);
            col = U.mix(col, P.mHaze, 0.2 + 0.55 * U.sat(rel));
          } else { d[o + 3] = 0; continue; }
          d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = a * 255;
        }
      }
      var tmp = U.makeCanvas(pw, ph); tmp.getContext('2d').putImageData(img, 0, 0);
      x.drawImage(tmp, 0, y0);
    },
    drawFarTree: function (x, t, P, k) {
      var base = this.yw(t.x) - 0.5 - (2 - t.row) * 0.8, hp = t.hp, w2 = t.w * 0.5;
      var haze = (2 - t.row) * 0.22;
      var col = U.mix(P.tree, P.haze2, haze), sn = U.mix(P.treeSnow, P.haze2, haze * 0.6), snl = U.mix(P.treeSnowLit, P.haze2, haze * 0.6);
      var rnd = U.rng(t.seed);
      if (t.kind === 1) {
        /* 葉の落ちた木：細い枝のかたまり */
        x.fillStyle = U.rgb(U.mix(col, P.haze2, 0.35), 0.75);
        x.beginPath(); x.ellipse(t.x, base - hp * 0.55, w2, hp * 0.48, 0, 0, U.TAU); x.fill();
        x.fillStyle = U.rgb(U.mix(col, P.haze2, 0.15), 0.6);
        x.beginPath(); x.ellipse(t.x + w2 * 0.15, base - hp * 0.5, w2 * 0.6, hp * 0.36, 0, 0, U.TAU); x.fill();
        return;
      }
      /* もみの木：段々のふち */
      var tiers = hp > 30 ? 9 : hp > 14 ? 6 : 3;
      x.fillStyle = U.rgb(col);
      x.beginPath(); x.moveTo(t.x + t.lean * hp, base - hp);
      var i, yy, ww;
      for (i = 1; i <= tiers; i++) {
        yy = base - hp + hp * i / tiers; ww = w2 * (0.25 + 0.75 * i / tiers) * (0.85 + rnd() * 0.3);
        x.lineTo(t.x + ww + t.lean * (base - yy), yy - hp / tiers * 0.05);
        if (i < tiers) x.lineTo(t.x + ww * 0.55 + t.lean * (base - yy), yy - hp / tiers * 0.25);
      }
      x.lineTo(t.x + w2 * 0.12, base + 0.5); x.lineTo(t.x - w2 * 0.12, base + 0.5);
      for (i = tiers; i >= 1; i--) {
        yy = base - hp + hp * i / tiers; ww = w2 * (0.25 + 0.75 * i / tiers) * (0.85 + rnd() * 0.3);
        if (i < tiers) x.lineTo(t.x - ww * 0.55 + t.lean * (base - yy), yy - hp / tiers * 0.25);
        x.lineTo(t.x - ww + t.lean * (base - yy), yy - hp / tiers * 0.05);
      }
      x.closePath(); x.fill();
      /* 枝の上の雪（日の出の方＝右側が明るい） */
      if (hp > 9) {
        for (i = 1; i <= tiers; i++) {
          yy = base - hp + hp * i / tiers; ww = w2 * (0.25 + 0.75 * i / tiers);
          var sy = yy - hp / tiers * 0.55;
          x.strokeStyle = U.rgb(sn, 0.8); x.lineWidth = Math.max(0.6, hp / tiers * 0.22);
          x.beginPath(); x.moveTo(t.x - ww * 0.7, sy + hp / tiers * 0.3); x.lineTo(t.x, sy - hp / tiers * 0.05); x.stroke();
          x.strokeStyle = U.rgb(snl, 0.85);
          x.beginPath(); x.moveTo(t.x, sy - hp / tiers * 0.05); x.lineTo(t.x + ww * 0.72, sy + hp / tiers * 0.3); x.stroke();
        }
      }
    },
    /* 時刻 tod（0〜2）に合わせてまぜた絵を用意 */
    blend: function (tod) {
      if (Math.abs(tod - this.todNow) < 0.004 && this.todNow >= 0) return false;
      this.todNow = tod;
      var a = Math.min(1, Math.floor(tod)), b = Math.min(2, a + 1), t = U.clamp(tod - a, 0, 1);
      if (tod >= 2) { a = 2; b = 2; t = 0; }
      var pairs = [[this.now, this.K], [this.landNow, this.L]];
      for (var i = 0; i < 2; i++) {
        var c = pairs[i][0], x = c.getContext('2d'), arr = pairs[i][1];
        x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
        x.globalCompositeOperation = 'copy'; x.drawImage(arr[a], 0, 0);
        x.globalCompositeOperation = 'source-over';
        if (t > 0.001 && b !== a) { x.globalAlpha = t; x.drawImage(arr[b], 0, 0); x.globalAlpha = 1; }
      }
      return true;
    },
    /* 太陽の位置：tod 1.15 で地平線、2 で少し上 */
    updateSun: function (tod) {
      var u = U.clamp((tod - 1.0) / 1.0, 0, 1.3);
      var sun = this.sun;
      sun.x = this.sunX() + u * V.W * 0.02;
      sun.r = Math.max(7, V.H * 0.02);
      sun.y = V.hY + sun.r * 1.6 - U.easeOut(u / 1.3) * (V.H * 0.1 + sun.r * 2.6);
      sun.up = U.sstep(1.05, 1.5, tod);
    },
    drawSun: function (ctx, tod) {
      var sun = this.sun;
      if (tod < 0.9) return;
      var a = U.sstep(0.9, 1.3, tod);
      /* 光のにじみ */
      var R = V.H * 0.28;
      var gr = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, R);
      gr.addColorStop(0, 'rgba(255,244,214,' + (0.75 * a).toFixed(3) + ')');
      gr.addColorStop(0.12, 'rgba(255,226,180,' + (0.35 * a).toFixed(3) + ')');
      gr.addColorStop(0.4, 'rgba(255,214,170,' + (0.1 * a).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,214,170,0)');
      ctx.fillStyle = gr; ctx.fillRect(sun.x - R, sun.y - R, R * 2, R * 2);
      ctx.fillStyle = 'rgba(255,250,236,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, sun.r, 0, U.TAU); ctx.fill();
    },
    draw: function (ctx, tod) {
      var s = V.dpr;
      ctx.drawImage(this.now, 0, 0, this.now.width, this.now.height, 0, 0, V.W, this.Hs);
      this.drawSun(ctx, tod);
    },
    drawLand: function (ctx) {
      ctx.drawImage(this.landNow, 0, 0, this.landNow.width, this.landNow.height, 0, 0, V.W, this.Hs);
    }
  };
})(window);
