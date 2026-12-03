/* 氷山が生まれる — 背景を1画素ずつ計算して作りおく（空・遠くの山 = 層0、氷河の崖 = 層2、それぞれの水面の鏡像）
 * 少しずつ（1フレームあたり数ミリ秒〜）進めて、終わるまでは霧で隠す。 */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, L = IB.light.L;

  var BG = IB.bg = { ready: false, progress: 0 };
  var jobs = [], W, H, s, f0, hy0, h0, cx;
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
        var arr = new Float32Array(W);
        for (var i = 0; i < W; i++) arr[i] = ridgeE(k, ((i + 0.5) / s - cx) / f0);
        ridges.push(arr);
      }
    }
    while (rows0 < H) {
      var y = rows0, e = (hy0 - (y + 0.5) / s) / f0;
      var o = y * W * 4;
      for (var x = 0; x < W; x++, o += 4) {
        var a = ((x + 0.5) / s - cx) / f0;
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
            var cov = U.sat(dEl * f0 * s + 0.5);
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
    BG.p0 = rows0 / H;
    return rows0 >= H;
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
      if (bl) top = Math.min(top, bl.H - 7 + 3 * N.n1(xw / 6, 61));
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
        var fresh = 0.15 + 0.85 * U.sstep(16, 24, xw) * (1 - U.sstep(54, 64, xw)) + 0.25 * U.sstep(60, 200, xw);
        var haze = U.sat((zf - 240) / 1400) * 0.6 + 0.04;
        var scar = col.scar[i];
        for (var y = r0; y <= r1; y++) {
          var cy = (y + 0.5) / s;
          var Y = h0 - (cy - hy0) * zf / f0;
          if (scar) S.shadeScar(xw, Y, nx, nz, c);
          else S.shadeIce(xw, Y, nx, nz, fresh, c);
          /* てっぺんの雪のふち */
          var dt = top - Y;
          if (dt < 0.9) { var sn = U.sstep(0.9, 0.2, dt) * (0.5 + 0.5 * N.n1(xw / 0.9, 72)); c[0] = U.lerp(c[0], 252, sn * 0.7); c[1] = U.lerp(c[1], 250, sn * 0.7); c[2] = U.lerp(c[2], 246, sn * 0.7); }
          /* 水ぎわのえぐれ（波で削られて暗く青い） */
          if (Y < 3.2) {
            var nt = U.sstep(3.2, 0.6, Y + 0.6 * N.n1(xw / 3, 71));
            c[0] = U.lerp(c[0], c[0] * 0.45, nt); c[1] = U.lerp(c[1], c[1] * 0.62, nt); c[2] = U.lerp(c[2], c[2] * 0.78, nt);
          }
          /* 遠いところは空気でかすむ */
          c[0] = U.lerp(c[0], 214, haze); c[1] = U.lerp(c[1], 220, haze); c[2] = U.lerp(c[2], 228, haze);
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
  function flipLayer(src, wlRow) {
    /* wlRow(i) は列 i の水ぎわの行（bg 画素） */
    var out = new Uint8ClampedArray(W * H * 4);
    for (var i = 0; i < W; i++) {
      var b = wlRow(i);
      if (b < 0) continue;
      var y0 = Math.max(0, Math.floor(b));
      for (var y = y0; y < H; y++) {
        var sy = 2 * b - y - 1;
        if (sy < 0) break;
        var j = Math.floor(sy), ft = sy - j;
        var o = (y * W + i) * 4, p = (j * W + i) * 4, q = p + W * 4;
        if (j + 1 >= H) q = p;
        out[o] = src[p] + (src[q] - src[p]) * ft; out[o + 1] = src[p + 1] + (src[q + 1] - src[p + 1]) * ft;
        out[o + 2] = src[p + 2] + (src[q + 2] - src[p + 2]) * ft; out[o + 3] = src[p + 3] + (src[q + 3] - src[p + 3]) * ft;
      }
    }
    return out;
  }
  function half(full) {
    var hc = U.makeCanvas(Math.ceil(W / 2), Math.ceil(H / 2)), hx = hc.getContext('2d');
    hx.imageSmoothingQuality = 'high';
    hx.drawImage(full, 0, 0, hc.width, hc.height);
    return hc;
  }
  function jobRefl() {
    var wl0 = (hy0 + f0 * h0 / S.DFAR) * s;
    var r0 = flipLayer(d0, function () { return wl0; });
    var c0 = U.makeCanvas(W, H), x0 = c0.getContext('2d');
    x0.putImageData(new ImageData(r0, W, H), 0, 0);
    BG.R0 = half(c0);
    var r2 = flipLayer(d2, function (i) { return col.has[i] ? col.base[i] : -1; });
    var c2 = U.makeCanvas(W, H), x2 = c2.getContext('2d');
    x2.putImageData(new ImageData(r2, W, H), 0, 0);
    BG.R2 = half(c2);
    return true;
  }
  function jobPut() {
    BG.L0 = U.makeCanvas(W, H); BG.L0.getContext('2d').putImageData(img0, 0, 0);
    BG.L2 = U.makeCanvas(W, H); BG.L2.getContext('2d').putImageData(img2, 0, 0);
    return true;
  }

  BG.start = function () {
    BG.ready = false;
    cam.layout();
    s = V.dpr; W = Math.round(V.W * s); H = Math.round(V.H * s);
    f0 = cam.base.f; hy0 = cam.base.hy; h0 = cam.base.h; cx = V.W * 0.5;
    BG.s = s; BG.W = W; BG.H = H;
    img0 = new ImageData(W, H); d0 = img0.data;
    img2 = new ImageData(W, H); d2 = img2.data;
    rows0 = 0; cols2 = 0; ridges = null;
    buildColumns();
    BG.col = col;
    jobs = [jobL2, jobL0, jobPut, jobRefl];
    if (IB.sprites) jobs.push(function (b) { return IB.sprites.job(b); });
    BG.t0 = g.performance.now();
  };
  /* budget ミリ秒だけ進める。全部終わったら true */
  BG.step = function (budget) {
    var t0 = g.performance.now();
    while (jobs.length) {
      var left = budget - (g.performance.now() - t0);
      if (left <= 0) return false;
      if (jobs[0](left)) jobs.shift(); else return false;
    }
    if (!BG.ready) { BG.ready = true; BG.ms = g.performance.now() - BG.t0; }
    return true;
  };
})(window);
