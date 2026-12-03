/* 氷山が生まれる — 背景を1画素ずつ計算して作りおく（空・遠くの山 = 層0、氷河の崖 = 層2、それぞれの水面の鏡像）
 * 少しずつ（1フレームあたり数ミリ秒〜）進めて、終わるまでは霧で隠す。 */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, L = IB.light.L;

  var BG = IB.bg = { ready: false, progress: 0 };
  var jobs = [], W, H, s, f0, hy0, h0, cx, mT = 0, H0 = 0, s0 = 1, W0 = 0;
  var d0, d2, img0, img2;
  var col = {};

  /* 遠くの山なみ（角度で表す: a 方位, e 仰角） */
  var RANGES = [
    { k: 0, D: 2600, haze: 0.13, sc: 1.0 },   /* 左の大きな岩山 */
    { k: 1, D: 8000, haze: 0.34, sc: 1.6 },   /* 奥の雪山 */
    { k: 2, D: 20000, haze: 0.55, sc: 2.4 }   /* 右手のずっと遠くの山 */
  ];
  function ridgeE(k, a) {
    if (k === 0) {
      var c = a + 0.62;
      var e = 0.40 - 1.05 * c * c - 0.35 * Math.max(0, c) * Math.max(0, c);
      e += 0.03 * N.fbm1(a * 9, 4, 31) + 0.012 * N.n1(a * 40, 32);
      return e;
    }
    if (k === 1) {
      var p = 0.13 + 0.035 * N.fbm1(a * 3.2, 3, 41);
      var pk = 0.11 * Math.exp(-Math.pow((a + 0.08) / 0.07, 2)) + 0.075 * Math.exp(-Math.pow((a - 0.2) / 0.08, 2)) +
        0.05 * Math.exp(-Math.pow((a + 0.3) / 0.06, 2));
      var jag = 0.018 * (1 - Math.abs(N.n1(a * 22, 42))) + 0.008 * N.n1(a * 70, 43);
      return p + pk + jag - 0.12 * U.sstep(0.3, 0.6, a);
    }
    var q = 0.028 + 0.014 * N.fbm1(a * 6, 4, 51) + 0.01 * (1 - Math.abs(N.n1(a * 18, 52)));
    return q - 0.02 * U.sstep(0.45, 0.62, a);
  }

  var tmp = [0, 0, 0];
  function skyColor(a, e, out) {
    var t = U.sat(e / 0.55);
    var r, gg, b;
    /* 地平線の近くは淡い桃色、上は澄んだ青 */
    var h1 = U.sstep(0.0, 0.12, e), h2 = U.sstep(0.08, 0.6, e);
    r = U.lerp(238, 178, h1); gg = U.lerp(222, 202, h1); b = U.lerp(210, 228, h1);
    r = U.lerp(r, 92, h2); gg = U.lerp(gg, 136, h2); b = U.lerp(b, 196, h2);
    /* 左にある太陽の明るさ */
    var da = a + 1.25, de = e - 0.1, sd = Math.sqrt(da * da + de * de * 2.5);
    var glow = Math.exp(-sd / 0.55) * 0.55;
    r += (255 - r) * glow; gg += (226 - gg) * glow * 0.9; b += (190 - b) * glow * 0.6;
    /* 薄い雲（すじ雲） */
    var cl = N.fbm(a * 2.2 + 3, e * 16 + 1.3 * N.n2(a * 3, e * 4), 5);
    var ca = U.sstep(0.08, 0.5, cl) * U.sstep(0.05, 0.16, e) * (0.55 + 0.45 * U.sstep(0.6, 0.2, e));
    var cr = 246 + 9 * glow, cg = 238 + 6 * glow, cb = 236;
    r = U.lerp(r, cr, ca * 0.55); gg = U.lerp(gg, cg, ca * 0.55); b = U.lerp(b, cb, ca * 0.55);
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  }

  function mountainColor(R, a, e, dEl, out) {
    var sc = R.sc;
    /* 尾根（たてに流れる筋）と谷。横方向の傾きで日なた・日かげ */
    var X = a * 34 * sc, Y = e * 9 * sc;
    var wx = X + 1.2 * N.n2(X * 0.25 + 4, Y * 0.5);
    var h = N.ridge(wx, Y, 5, 2.1, 0.5);
    var hR = N.ridge(wx + 0.08, Y, 5, 2.1, 0.5);
    var hU = N.ridge(wx, Y + 0.08, 4, 2.1, 0.5);
    var gx = (hR - h) / 0.08, gy = (hU - h) / 0.08;
    var lit = U.sat(0.5 - gx * 0.42 + gy * 0.08 + 0.1 * N.n2(X * 3, Y * 3));
    var steep = U.sat(Math.abs(gx) * 0.35);
    /* 雪：高いところ・谷すじ・ゆるい面に。尾根の岩は出る */
    var high = U.sstep(0.0, 0.12, dEl) ;
    var alt = U.sat(e / 0.3);
    var snowAmt = (R.k === 0 ? 0.25 : 0.62) + 0.45 * (0.55 - h) - steep * 0.35 + 0.25 * N.fbm(X * 0.5, Y * 4, 3) + (R.k === 0 ? 0.25 * alt : 0.1);
    var snow = U.sstep(0.34, 0.46, snowAmt);
    var sr = U.lerp(140, 255, lit), sg = U.lerp(164, 248, lit), sb = U.lerp(205, 240, lit);
    /* 岩：横の地層、ふもとの崩れた石（がれ場） */
    var strata = N.n2(a * 8 * sc, e * 400 * sc + 2 * N.n2(X * 0.2, Y)) * 0.5 + 0.5;
    var rr = U.lerp(40, 150, lit), rg = U.lerp(40, 124, lit), rb = U.lerp(48, 106, lit);
    var sk = 0.88 + 0.2 * strata;
    rr *= sk; rg *= sk; rb *= sk;
    var scree = R.k === 0 ? U.sstep(0.05, 0.015, e) : 0;
    if (scree > 0) {
      var sv = 0.85 + 0.15 * N.n2(a * 900, e * 120);
      rr = U.lerp(rr, 112 * sv, scree); rg = U.lerp(rg, 104 * sv, scree); rb = U.lerp(rb, 98 * sv, scree);
      snow *= 1 - scree;
    }
    var r = U.lerp(rr, sr, snow), gg = U.lerp(rg, sg, snow), b = U.lerp(rb, sb, snow);
    /* 空気の遠近 */
    skyColor(a, Math.max(0.01, e * 0.5), tmp);
    var hz = R.haze + (1 - R.haze) * 0.12 * U.sstep(0.03, 0, e);
    out[0] = U.lerp(r, tmp[0], hz); out[1] = U.lerp(gg, tmp[1], hz); out[2] = U.lerp(b, tmp[2], hz);
    return out;
  }

  /* ---------- 層0（空と山） ---------- */
  var rows0 = 0, ridges = null, nR = 0;
  function jobL0(budget) {
    var t0 = g.performance.now(), c = [0, 0, 0];
    if (!ridges) {
      ridges = [];
      for (var k = 0; k < RANGES.length; k++) {
        var arr = new Float32Array(W0);
        for (var i = 0; i < W0; i++) arr[i] = ridgeE(k, ((i + 0.5) / s0 - cx) / f0);
        ridges.push(arr);
      }
    }
    while (rows0 < H0) {
      var y = rows0 - mT, e = (hy0 - (y + 0.5) / s0) / f0;
      var o = rows0 * W0 * 4;
      for (var x = 0; x < W0; x++, o += 4) {
        var a = ((x + 0.5) / s0 - cx) / f0;
        var done = false;
        for (var k = 0; k < RANGES.length; k++) {
          var re = ridges[k][x];
          var R = RANGES[k];
          /* 山の足もと（その山の水ぎわ）より下は描かない */
          var wl = -h0 / R.D;
          if (e < re && e > wl - 0.002) {
            var dEl = re - e;
            mountainColor(R, a, e, dEl, c);
            /* ふちのなめらかさ */
            var cov = U.sat(dEl * f0 * s0 + 0.5);
            if (cov < 1) { skyColor(a, e, tmp); c[0] = U.lerp(tmp[0], c[0], cov); c[1] = U.lerp(tmp[1], c[1], cov); c[2] = U.lerp(tmp[2], c[2], cov); }
            done = true; break;
          }
        }
        if (!done) skyColor(a, Math.max(e, -0.02), c);
        d0[o] = c[0]; d0[o + 1] = c[1]; d0[o + 2] = c[2]; d0[o + 3] = 255;
      }
      rows0++;
      if (g.performance.now() - t0 > budget) break;
    }
    BG.p0 = rows0 / H0;
    return rows0 >= H0;
  }

  /* ---------- 層2（氷河の崖） ---------- */
  function buildColumns() {
    /* 画面の列 → 崖の上の点 x（基準カメラ） */
    var xs = [], sxs = [];
    for (var x = -420; x <= 430; x += 0.1) { var z = S.zFront(x); xs.push(x); sxs.push(cx + f0 * x / z); }
    col.x = new Float32Array(W); col.z = new Float32Array(W); col.top = new Float32Array(W);
    col.base = new Float32Array(W); col.topR = new Float32Array(W); col.has = new Uint8Array(W);
    col.nx = new Float32Array(W); col.nz = new Float32Array(W); col.scar = new Int8Array(W);
    var j = 0;
    for (var i = 0; i < W; i++) {
      var cssx = (i + 0.5) / s;
      while (j < sxs.length - 2 && sxs[j + 1] < cssx) j++;
      if (cssx < sxs[0] || cssx > sxs[sxs.length - 1]) { col.has[i] = 0; continue; }
      var t = (cssx - sxs[j]) / Math.max(1e-6, sxs[j + 1] - sxs[j]);
      var xw = xs[j] + (xs[j + 1] - xs[j]) * t;
      if (xw > 418) { col.has[i] = 0; continue; }
      var bl = S.blockAt(xw);
      var zf = bl ? bl.z1 : S.zFront(xw);
      var top = S.topY(xw);
      if (bl) top = Math.min(top, bl.H - 8 + 4 * N.n1(xw / 11, 62) + 2.5 * N.n1(xw / 4, 61));
      /* 右の遠いはしは低くなって終わる */
      if (xw > 380) top *= 1 - U.sstep(380, 418, xw);
      col.has[i] = 1; col.x[i] = xw; col.z[i] = zf; col.top[i] = top;
      col.scar[i] = bl ? 1 : 0;
      col.base[i] = (hy0 + f0 * h0 / zf) * s;
      col.topR[i] = (hy0 + f0 * (h0 - top) / zf) * s;
      var dz = bl ? 0 : S.dzFront(xw), nl = Math.sqrt(dz * dz + 1);
      col.nx[i] = dz / nl; col.nz[i] = -1 / nl;
    }
  }
  var cols2 = 0;
  function jobL2(budget) {
    var t0 = g.performance.now(), c = [0, 0, 0];
    while (cols2 < W) {
      var i = cols2;
      if (col.has[i]) {
        var xw = col.x[i], zf = col.z[i], top = col.top[i], nx = col.nx[i], nz = col.nz[i];
        var yT = col.topR[i], yB = col.base[i];
        var r0 = Math.max(0, Math.floor(yT)), r1 = Math.min(H - 1, Math.ceil(yB));
        var fresh = S.freshAt(xw);
        var scar = col.scar[i];
        for (var y = r0; y <= r1; y++) {
          var cy = (y + 0.5) / s;
          var Y = h0 - (cy - hy0) * zf / f0;
          if (scar) {
            /* 割れたあとのふちはぎざぎざ（古い面のかけらが残る）。ふちに近いほど奥まって暗い */
            var bl = S.blockAt(xw);
            var eL = bl.x0 + 3 + 3 * N.n1(Y / 15, 95) + 1.6 * N.n1(Y / 4.5, 91) + 0.8 * N.n1(Y / 1.3, 92), eR = bl.x1 - 3 - 3 * N.n1(Y / 14, 96) - 1.6 * N.n1(Y / 4.2, 93) - 0.8 * N.n1(Y / 1.4, 94);
            if (xw < eL || xw > eR) S.cliffPixel(xw, Y, top, 0, -1, 0.3, 0, zf, c);
            else {
              S.cliffPixel(xw, Y, top, nx, nz, fresh, 1, zf, c);
              var ed = Math.min(xw - eL, eR - xw), ao = 0.55 + 0.45 * U.sstep(0, 9, ed);
              c[0] *= ao; c[1] *= 0.15 + 0.85 * ao; c[2] *= 0.3 + 0.7 * ao;
            }
          } else S.cliffPixel(xw, Y, top, nx, nz, fresh, scar, zf, c);
          var a = 1;
          if (y === r0) a = U.sat(r0 + 1 - yT);
          if (y === r1) a = Math.min(a, U.sat(yB - r1 + 0.5));
          var o = (y * W + i) * 4;
          d2[o] = c[0]; d2[o + 1] = c[1]; d2[o + 2] = c[2]; d2[o + 3] = a * 255;
        }
      }
      cols2++;
      if (g.performance.now() - t0 > budget) break;
    }
    BG.p2 = cols2 / W;
    return cols2 >= W;
  }

  /* ---------- 鏡像（その層の水ぎわで上下反転）。半分の解像度で持つ ---------- */
  function flipLayer(src, W, H, wlRow, off) {
    /* wlRow(i) は列 i の水ぎわの行（その層の画素）。off: 元の画像の上の余白の行数 */
    off = off || 0;
    var out = new Uint8ClampedArray(W * H * 4);
    for (var i = 0; i < W; i++) {
      var b = wlRow(i);
      if (b < 0) continue;
      var y0 = Math.max(0, Math.floor(b));
      for (var y = y0; y < H; y++) {
        var sy = 2 * b - y - 1;
        if (sy < 0) break;
        var j = Math.floor(sy), ft = sy - j;
        var o = (y * W + i) * 4, p = ((j + off) * W + i) * 4, q = p + W * 4;
        if (j + 1 >= H) q = p;
        out[o] = src[p] + (src[q] - src[p]) * ft; out[o + 1] = src[p + 1] + (src[q + 1] - src[p + 1]) * ft;
        out[o + 2] = src[p + 2] + (src[q + 2] - src[p + 2]) * ft; out[o + 3] = src[p + 3] + (src[q + 3] - src[p + 3]) * ft;
      }
    }
    return out;
  }
  function half(full) {
    var hc = U.makeCanvas(Math.ceil(full.width / 2), Math.ceil(full.height / 2)), hx = hc.getContext('2d');
    hx.imageSmoothingQuality = 'high';
    hx.drawImage(full, 0, 0, hc.width, hc.height);
    return hc;
  }
  function jobRefl() {
    var wl0 = (hy0 + f0 * h0 / S.DFAR) * s0;
    var Hs0 = H0 - mT;
    var r0 = flipLayer(d0, W0, Hs0, function () { return wl0; }, mT);
    var c0 = U.makeCanvas(W0, Hs0), x0 = c0.getContext('2d');
    x0.putImageData(new ImageData(r0, W0, Hs0), 0, 0);
    BG.R0 = half(c0);
    var r2 = flipLayer(d2, W, H, function (i) { return col.has[i] ? col.base[i] : -1; });
    var c2 = U.makeCanvas(W, H), x2 = c2.getContext('2d');
    x2.putImageData(new ImageData(r2, W, H), 0, 0);
    BG.R2 = half(c2);
    return true;
  }
  function jobPut() {
    BG.L0 = U.makeCanvas(W0, H0); BG.L0.getContext('2d').putImageData(img0, 0, 0); BG.mT = mT;
    BG.L2 = U.makeCanvas(W, H); BG.L2.getContext('2d').putImageData(img2, 0, 0);
    return true;
  }

  BG.start = function () {
    BG.ready = false;
    cam.layout();
    s = V.dpr; W = Math.round(V.W * s); H = Math.round(V.H * s);
    f0 = cam.base.f; hy0 = cam.base.hy; h0 = cam.base.h; cx = V.W * 0.5;
    BG.s = s; BG.W = W; BG.H = H;
    s0 = s * 0.62; W0 = Math.round(V.W * s0);
    var Hs0 = Math.round(V.H * s0);
    mT = Math.round(Hs0 * 0.3); H0 = Hs0 + mT;
    BG.s0 = s0;
    img0 = new ImageData(W0, H0); d0 = img0.data;
    img2 = new ImageData(W, H); d2 = img2.data;
    rows0 = 0; cols2 = 0; ridges = null;
    buildColumns();
    BG.col = col;
    jobL2.nm = 'L2'; jobL0.nm = 'L0'; jobPut.nm = 'put'; jobRefl.nm = 'refl';
    jobs = [jobL2, jobL0, jobPut, jobRefl];
    if (IB.sprites) { IB.sprites.started = false; jobs.push(function (b) { return IB.sprites.job(b); }); }
    BG.t0 = g.performance.now();
  };
  /* budget ミリ秒だけ進める。全部終わったら true */
  BG.step = function (budget) {
    var t0 = g.performance.now();
    while (jobs.length) {
      var left = budget - (g.performance.now() - t0);
      if (left <= 0) return false;
      var tj = g.performance.now();
      var fin = jobs[0](left);
      BG.jt = BG.jt || {}; var nm = jobs[0].nm || ('j' + jobs.length); BG.jt[nm] = (BG.jt[nm] || 0) + g.performance.now() - tj;
      if (fin) jobs.shift(); else return false;
    }
    if (!BG.ready) { BG.ready = true; BG.ms = g.performance.now() - BG.t0; }
    return true;
  };
})(window);
