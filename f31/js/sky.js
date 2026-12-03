/* ロケット打ち上げ — 空・太陽・雲・時間帯の色 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam, TAU = U.TAU, DEG = U.DEG;

  /* 時間帯（打ち上げごとに 昼 → 夕方 → 夜 と変わる） */
  var ENVS = [
    { /* 昼 */
      sky: [[-0.05, [196, 212, 222]], [0, [212, 226, 234]], [0.035, [190, 214, 236]], [0.14, [150, 192, 234]], [0.42, [104, 160, 224]], [0.9, [70, 128, 208]], [1.6, [54, 106, 194]]],
      sunAz: -52 * DEG, sunEl: 44 * DEG, sunCol: [255, 250, 236], sunGlow: 0.25,
      haze: [205, 220, 230], tint: null, night: 0, lightK: 0.25,
      seaFar: [160, 186, 204], seaNear: [62, 110, 142], land: 1
    },
    { /* 夕方 */
      sky: [[-0.05, [170, 120, 110]], [0, [255, 176, 120]], [0.04, [250, 190, 150]], [0.14, [200, 170, 175]], [0.42, [120, 130, 180]], [0.9, [70, 90, 160]], [1.6, [48, 64, 130]]],
      sunAz: -40 * DEG, sunEl: 3.5 * DEG, sunCol: [255, 200, 130], sunGlow: 0.7,
      haze: [236, 170, 140], tint: [255, 196, 160], night: 0.15, lightK: 0.55,
      seaFar: [230, 160, 130], seaNear: [70, 76, 104], land: 0.8
    },
    { /* 夜 */
      sky: [[-0.05, [22, 28, 44]], [0, [44, 56, 84]], [0.04, [34, 46, 76]], [0.14, [22, 32, 60]], [0.42, [12, 20, 42]], [0.9, [8, 14, 32]], [1.6, [6, 10, 26]]],
      sunAz: -40 * DEG, sunEl: -30 * DEG, sunCol: [255, 200, 130], sunGlow: 0,
      haze: [40, 50, 74], tint: [70, 86, 130], night: 1, lightK: 1,
      seaFar: [40, 52, 78], seaNear: [14, 20, 34], land: 0.3
    }
  ];

  var sky = RK.sky = { env: ENVS[0], envIx: 0, clouds: [], stars: null, pass: null };

  /* 世界ぜんたいに色を掛けるので、空の色はその分を前もって割っておく */
  function prep(e) {
    if (e.pre) return;
    var t = e.tint || [255, 255, 255];
    e.pre = e.sky.map(function (k) {
      return [k[0], [Math.min(255, k[1][0] * 255 / t[0]), Math.min(255, k[1][1] * 255 / t[1]), Math.min(255, k[1][2] * 255 / t[2])]];
    });
  }
  sky.setEnv = function (i) { this.envIx = i % ENVS.length; this.env = ENVS[this.envIx]; prep(this.env); };
  sky.ENVS = ENVS;
  prep(ENVS[0]);

  var tmp = [0, 0, 0], P = {};

  sky.colorAt = function (el, out) { return U.ramp(this.env.pre, el, out); };
  sky.finalColorAt = function (el, out) { return U.ramp(this.env.sky, el, out); };

  /* 空のグラデーション（画面の縦位置ごとに仰角から色を決める） */
  sky.drawBack = function (ctx) {
    var W = V.W, H = V.H, e = this.env;
    var gr = ctx.createLinearGradient(0, 0, 0, H), N = 9;
    for (var i = 0; i <= N; i++) {
      var y = H * i / N, el = cam.yToEl(y);
      gr.addColorStop(i / N, U.rgb(this.colorAt(el, tmp)));
    }
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    /* 太陽のまわりの明るさ */
    if (e.sunGlow > 0) {
      sunDir(e);
      cam.proj(sx, sy, sz, P);
      if (P.z > 0) {
        var R = Math.max(W, H) * 0.9;
        var sg = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, R);
        sg.addColorStop(0, U.rgb(e.sunCol, 0.55 * e.sunGlow)); sg.addColorStop(0.25, U.rgb(e.sunCol, 0.2 * e.sunGlow)); sg.addColorStop(1, U.rgb(e.sunCol, 0));
        ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
        if (P.x > -50 && P.x < W + 50 && P.y > -50 && P.y < H + 50) {
          var rr = Math.max(8, 0.0093 * cam.F * 0.5);
          var sc = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, rr * 2.2);
          sc.addColorStop(0, 'rgba(255,255,250,1)'); sc.addColorStop(0.45, 'rgba(255,250,230,0.95)'); sc.addColorStop(1, U.rgb(e.sunCol, 0));
          ctx.fillStyle = sc; ctx.beginPath(); ctx.arc(P.x, P.y, rr * 2.2, 0, TAU); ctx.fill();
        }
      }
    }
  };
  var sx = 0, sy = 0, sz = 0;
  function sunDir(e) {
    var d = 1e6;
    sx = Math.sin(e.sunAz) * Math.cos(e.sunEl) * d; sz = Math.cos(e.sunAz) * Math.cos(e.sunEl) * d; sy = Math.sin(e.sunEl) * d + RK.EYE;
  }

  /* ---------- 星（夜） ---------- */
  sky.buildStars = function () {
    var r = U.rng(77), st = [];
    for (var i = 0; i < 420; i++) {
      var az = (r() - 0.5) * 2.4, el = Math.asin(r() * 0.98) + 0.02;
      st.push({ az: az, el: el, m: Math.pow(r(), 3), tw: r() * TAU });
    }
    this.stars = st;
  };
  sky.drawStars = function (ctx) {
    if (!this.stars) this.buildStars();
    var st = this.stars, t = RK.time || 0;
    ctx.fillStyle = '#fff';
    for (var i = 0; i < st.length; i++) {
      var s = st[i], d = 1e6;
      cam.proj(Math.sin(s.az) * Math.cos(s.el) * d, Math.sin(s.el) * d, Math.cos(s.az) * Math.cos(s.el) * d, P);
      if (P.z <= 0 || P.x < 0 || P.x > V.W || P.y < 0 || P.y > V.H) continue;
      var a = (0.25 + 0.75 * s.m) * (0.8 + 0.2 * Math.sin(t * 3 + s.tw)) * U.smooth(0.01, 0.08, s.el);
      ctx.globalAlpha = a;
      var rr = 0.5 + s.m * 1.1;
      ctx.fillRect(P.x - rr * 0.5, P.y - rr * 0.5, rr, rr);
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- 積雲の絵 ---------- */
  function cumulus(seed, w, h, o) {
    var c = U.canvas(w, h), x = c.getContext('2d'), r = U.rng(seed);
    var base = h * 0.86, n = o.n;
    for (var i = 0; i < n; i++) {
      var u = 0.1 + r() * 0.8;
      var bell = Math.exp(-Math.pow((u - o.peak) / o.widthK, 2));
      var top = base - h * (0.16 + 0.62 * bell * (0.65 + r() * 0.35));
      var br = h * (0.1 + 0.16 * bell + r() * 0.08) * o.puffK;
      var by = top + br * (0.8 + r() * 0.5);
      if (by > base - br * 0.4) by = base - br * 0.4;
      var bx = u * w;
      if (bx - br < 2) br = bx - 2; if (bx + br > w - 2) br = w - 2 - bx;
      if (by - br < 2) br = by - 2;
      if (br < 3) continue;
      var lit = 1 - U.clamp((by - top) / (base - top + 1), 0, 1) * 0.3;
      var hx = bx - br * 0.35, hy = by - br * 0.4;
      var gr = x.createRadialGradient(hx, hy, br * 0.05, bx, by, br);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.55, 'rgba(' + ((238 * lit + 10) | 0) + ',' + ((242 * lit + 10) | 0) + ',' + ((250 * lit + 5) | 0) + ',0.97)');
      gr.addColorStop(0.85, 'rgba(205,214,228,0.55)');
      gr.addColorStop(1, 'rgba(205,214,228,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill();
    }
    /* 底は平ら */
    x.globalCompositeOperation = 'destination-out';
    var cut = x.createLinearGradient(0, base - h * 0.035, 0, base + h * 0.02);
    cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = cut; x.fillRect(0, base - h * 0.035, w, h);
    /* 下側は灰色の影 */
    x.globalCompositeOperation = 'source-atop';
    var sh = x.createLinearGradient(0, h * 0.25, 0, base);
    sh.addColorStop(0, 'rgba(150,160,182,0)'); sh.addColorStop(0.55, 'rgba(150,160,182,0.25)'); sh.addColorStop(1, 'rgba(126,136,160,0.75)');
    x.fillStyle = sh; x.fillRect(0, 0, w, h);
    /* 右側（太陽の反対）を少し暗く */
    var sr = x.createLinearGradient(0, 0, w, 0);
    sr.addColorStop(0, 'rgba(255,255,255,0.12)'); sr.addColorStop(0.5, 'rgba(160,170,190,0)'); sr.addColorStop(1, 'rgba(140,150,175,0.28)');
    x.fillStyle = sr; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  var SPR = [];
  sky.init = function () {
    SPR.push(cumulus(11, 512, 256, { n: 70, peak: 0.45, widthK: 0.28, puffK: 1 }));
    SPR.push(cumulus(23, 512, 224, { n: 64, peak: 0.6, widthK: 0.33, puffK: 0.9 }));
    SPR.push(cumulus(37, 512, 192, { n: 60, peak: 0.4, widthK: 0.4, puffK: 0.8 }));
    SPR.push(cumulus(41, 384, 160, { n: 40, peak: 0.5, widthK: 0.25, puffK: 0.85 }));
    SPR.push(cumulus(53, 512, 320, { n: 90, peak: 0.5, widthK: 0.3, puffK: 1.1 }));   /* ロケットが抜ける雲 */
    var r = U.rng(5), cl = this.clouds;
    /* 中くらいの距離の積雲（高さ 1〜2km） */
    var spots = [[-2600, 4200], [2200, 6500], [-700, 9800], [4800, 3900], [-5200, 7400], [3300, 12500], [-1800, 15000],
      [6800, 9000], [-8500, 11000], [900, 21000], [-4200, 24000], [9000, 18000], [-12000, 20000], [14000, 26000], [-300, 30000]];
    for (var i = 0; i < spots.length; i++) {
      var d = Math.hypot(spots[i][0], spots[i][1]);
      cl.push({ x: spots[i][0], y: 1100 + r() * 700, z: spots[i][1], w: 1100 + r() * 1500 + d * 0.06, spr: SPR[(r() * 4) | 0], far: U.smooth(5000, 30000, d) });
    }
    cl.sort(function (a, b) { return Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z); });
  };
  /* ロケットが通りぬける雲（軌道が決まってから置く） */
  sky.placePass = function (x, y, z) {
    this.pass = { x: x, y: y, z: z, w: 1500, spr: SPR[4], far: 0 };
  };

  function drawCloud(ctx, c, P, alpha) {
    cam.proj(c.x, c.y, c.z, P);
    if (P.z <= 10) return false;
    var w = c.w * P.s, im = c.spr, h = w * im.height / im.width;
    var x0 = P.x - w * 0.5, y0 = P.y - h * 0.86;
    if (x0 > V.W || x0 + w < 0 || y0 > V.H || y0 + h < 0 || w < 2) return false;
    ctx.globalAlpha = alpha;
    ctx.drawImage(im, x0, y0, w, h);
    return true;
  }
  sky.drawClouds = function (ctx) {
    var cl = this.clouds, e = this.env;
    for (var i = 0; i < cl.length; i++) {
      drawCloud(ctx, cl[i], P, (e.night > 0.5 ? 0.22 : 0.95) * (1 - 0.4 * cl[i].far));
    }
    ctx.globalAlpha = 1;
  };
  /* 通りぬける雲（ロケットと煙の上に重ねる）。glow は 中にいる炎の明るさ */
  sky.drawPass = function (ctx, gx, gy, glow, gs) {
    var c = this.pass; if (!c) return;
    var e = this.env;
    if (!drawCloud(ctx, c, P, e.night > 0.5 ? 0.35 : 0.97)) { ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = 1;
    if (glow > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      var R = gs;
      ctx.globalAlpha = Math.min(1, glow);
      ctx.drawImage(RK.spr.glows.fire, gx - R, gy - R, R * 2, R * 2);
      ctx.globalAlpha = Math.min(1, glow * 0.6);
      ctx.drawImage(RK.spr.glows.white, gx - R * 0.4, gy - R * 0.4, R * 0.8, R * 0.8);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };
  sky.passRect = function () {
    var c = this.pass; if (!c) return null;
    cam.proj(c.x, c.y, c.z, P);
    var w = c.w * P.s, h = w * c.spr.height / c.spr.width;
    return { x: P.x, y: P.y, w: w, h: h, s: P.s };
  };

  /* 夕方・夜の色づけ（世界ぜんたいに掛ける） */
  sky.drawTint = function (ctx) {
    var e = this.env; if (!e.tint) return;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = U.rgb(e.tint);
    ctx.fillRect(0, 0, V.W, V.H);
    ctx.globalCompositeOperation = 'source-over';
  };
})(window);
