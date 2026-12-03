/* 雲海 — 地形を1列ずつ奥へたどって描く（起動時・画面サイズが変わったときだけ）
   できるもの:
   A  … 空の光で見た地表（色）
   S  … 太陽の光が当たる量 × 地表の色
   Sh … 高い峰だけの S（日の出前に峰だけ赤く染まる「モルゲンロート」用）
   Hz … かすみの量（遠いほど多い）
   毎フレームは、これを時刻の光の色で重ねた1枚（cache）を貼るだけ。 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, Wd = UK.world, V = UK.view, N = UK.N;
  var T = UK.terrain = { ready: false, progress: 0 };

  var Z_NEAR = 85, Z_FAR = 175000, STEP = 0.003;
  T.SUN_AZ = 17 * U.DEG;       /* 日の出の方位（正面から右へ） */
  T.SUN_EL_BAKE = 2.2 * U.DEG; /* 焼きこむときの太陽の高さ */

  /* ---------- 太陽の方向の地平線（影の計算用） ---------- */
  /* 各点から太陽の方を見たときの、地形の最大の見上げ角（tan）。
     hT: その地点の地面から、hC: 雲海の上面（Wd.SEA）から */
  function HorGrid(x0, z0, x1, z1, n) {
    this.x0 = x0; this.z0 = z0; this.x1 = x1; this.z1 = z1; this.n = n;
    this.dx = (x1 - x0) / (n - 1); this.dz = (z1 - z0) / (n - 1);
    this.hT = new Float32Array(n * n); this.hC = new Float32Array(n * n); this.row = 0;
  }
  HorGrid.prototype.build = function (rows) {
    var n = this.n, sx = Math.sin(T.SUN_AZ), sz = Math.cos(T.SUN_AZ), end = Math.min(n, this.row + rows);
    for (var j = this.row; j < end; j++) {
      var z0 = this.z0 + j * this.dz;
      for (var i = 0; i < n; i++) {
        var x0 = this.x0 + i * this.dx, h0 = Wd.h(x0, z0), mT = -1, mC = -1, d = 40;
        while (d < 42000) {
          var hh = Wd.h(x0 + sx * d, z0 + sz * d) - d * d / (2 * Wd.R_EFF);
          var a = (hh - h0) / d, c = (hh - Wd.SEA) / d;
          if (a > mT) mT = a; if (c > mC) mC = c;
          d *= 1.1;
        }
        this.hT[j * n + i] = mT; this.hC[j * n + i] = mC;
      }
    }
    this.row = end;
    if (end >= n) this.blur(this.hC, 2);
    return end >= n;
  };
  /* 雲にうつる影のふちをやわらかく */
  HorGrid.prototype.blur = function (a, passes) {
    var n = this.n, t = new Float32Array(n * n), i, j;
    for (var p = 0; p < passes; p++) {
      for (j = 0; j < n; j++) for (i = 0; i < n; i++) { var k = j * n + i; t[k] = (a[i > 0 ? k - 1 : k] + a[k] * 2 + a[i < n - 1 ? k + 1 : k]) * 0.25; }
      for (j = 0; j < n; j++) for (i = 0; i < n; i++) { var k2 = j * n + i; a[k2] = (t[j > 0 ? k2 - n : k2] + t[k2] * 2 + t[j < n - 1 ? k2 + n : k2]) * 0.25; }
    }
  };
  HorGrid.prototype.inside = function (x, z) { return x > this.x0 && x < this.x1 && z > this.z0 && z < this.z1; };
  HorGrid.prototype.sample = function (arr, x, z) {
    var fx = (x - this.x0) / this.dx, fz = (z - this.z0) / this.dz, ix = fx | 0, iz = fz | 0, n = this.n;
    if (ix > n - 2) ix = n - 2; if (iz > n - 2) iz = n - 2; if (ix < 0) ix = 0; if (iz < 0) iz = 0;
    var tx = fx - ix, tz = fz - iz, k = iz * n + ix;
    var a = arr[k], b = arr[k + 1], c = arr[k + n], d = arr[k + n + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };
  var hgNear = null, hgFar = null;
  T.horizon = function (x, z, sea) {
    var hg = hgNear && hgNear.inside(x, z) ? hgNear : hgFar && hgFar.inside(x, z) ? hgFar : null;
    if (!hg) return -1;
    return hg.sample(sea ? hg.hC : hg.hT, x, z);
  };

  /* ---------- 起動時の仕事（少しずつ進める） ---------- */
  var jobs = [], jobI = 0;
  T.init = function () {
    Wd.makeGrids();
    jobs = [];
    Wd.grids.forEach(function (gr) { jobs.push(function () { return gr.build(12); }); });
    jobs.push(function () { Wd.buildArrival(); return true; });
    hgNear = new HorGrid(-7000, 500, 7000, 14500, 150);
    hgFar = new HorGrid(-32000, 0, 34000, 66000, 190);
    jobs.push(function () { return hgNear.build(6); });
    jobs.push(function () { return hgFar.build(5); });
    jobs.push(function () { T.begin(); return true; });
    jobs.push(function () { return bakeSome(70); });
    jobs.push(function () { finish(); return true; });
    jobI = 0;
    T.worldReady = false;
  };
  /* 画面サイズが変わったら描き直し（世界はそのまま） */
  T.rebake = function () {
    if (!T.worldReady) return; /* 起動中なら、起動の流れで描く */
    jobs = [function () { T.begin(); return true; }, function () { return bakeSome(70); }, function () { finish(); return true; }];
    jobI = 0;
  };
  /* budget(ms) だけ進める。終われば true */
  T.step = function (budget) {
    var t0 = g.performance.now();
    while (jobI < jobs.length) {
      if (jobs[jobI]()) { jobI++; if (jobI === jobs.length - 3 + 1 && !T.worldReady) {} }
      if (g.performance.now() - t0 > budget) break;
    }
    T.progress = jobs.length ? jobI / jobs.length : 1;
    return jobI >= jobs.length;
  };
  T.busy = function () { return jobI < jobs.length; };

  /* ---------- 描きこみ ---------- */
  var bw = 0, bh = 0, imA, imS, imSh, imHz, imM, colX = 0, shY1 = 0;
  T.skyline = null;   /* 列ごとの地形のいちばん上（画素） */
  T.canvA = null; T.canvS = null; T.canvSh = null; T.canvHz = null; T.cache = null; T.tmp = null;
  T.begin = function () {
    bw = V.W; bh = V.H;
    var ctx = V.ctx;
    imA = ctx.createImageData(bw, bh);
    imS = ctx.createImageData(bw, bh);
    imHz = ctx.createImageData(bw, bh);
    imM = ctx.createImageData(bw, bh);
    shY1 = Math.min(bh, Math.round(V.hy + bh * 0.06));
    imSh = ctx.createImageData(bw, shY1);
    T.skyline = new Float32Array(bw);
    colX = 0;
    T.ready = false;
  };
  function bakeSome(cols) {
    var end = Math.min(bw, colX + cols);
    for (var x = colX; x < end; x++) column(x);
    colX = end;
    return colX >= bw;
  }

  var alb = [0, 0, 0];
  function column(x) {
    var W = bw, f = V.f, hy = V.hy, camH = Wd.CAM_H, inv2R = 1 / (2 * Wd.R_EFF);
    var kx = (x + 0.5 - V.cx) / f, q = Math.sqrt(1 + kx * kx);
    var dX = kx * V.cyw + V.syw, dZ = V.cyw - kx * V.syw;
    var sX = Math.sin(T.SUN_AZ) * Math.cos(T.SUN_EL_BAKE), sY = Math.sin(T.SUN_EL_BAKE), sZ = Math.cos(T.SUN_AZ) * Math.cos(T.SUN_EL_BAKE);
    var tanE = Math.tan(T.SUN_EL_BAKE);
    var A = imA.data, S = imS.data, Hz = imHz.data, Sh = imSh.data, M = imM.data, hM = Wd.SEA + 85;
    var ybF = bh, prevVis = false;
    /* 前の見えた点の値（縦方向になめらかにつなぐ） */
    var pa0 = 0, pa1 = 0, pa2 = 0, ps0 = 0, ps1 = 0, ps2 = 0, phz = 0, pwh = 0, phh = 0, lastH = 0;
    var z = Z_NEAR;
    while (z < Z_FAR) {
      var X = dX * z, Z = dZ * z;
      var h = Wd.h(X, Z), d = z * q;
      var yS = hy + (camH - h + d * d * inv2R) * f / z;
      if (yS < ybF) {
        var fp = d / f;
        /* 法線 */
        var e = fp > 3 ? fp * 1.5 : 4.5;
        var hx = (Wd.h(X + e, Z) - h) / e, hz = (Wd.h(X, Z + e) - h) / e;
        var nl = 1 / Math.sqrt(hx * hx + 1 + hz * hz), nx = -hx * nl, ny = nl, nz = -hz * nl;
        Wd.albedo(X, Z, h, ny, fp, alb);
        /* 空の光（上向きほど明るい。東を向く斜面は明るい東の空を見る） */
        var amb = 0.42 + 0.4 * ny + 0.3 * (nz > 0 ? nz : 0) - 0.08 * (nz < 0 ? -nz : 0);
        /* 谷は空が狭い */
        var a0 = alb[0] * amb * 3.0, a1 = alb[1] * amb * 3.0, a2 = alb[2] * amb * 3.0;
        /* 太陽 */
        var sd = nx * sX + ny * sY + nz * sZ, s0 = 0, s1 = 0, s2 = 0;
        if (sd > 0) {
          var hor = T.horizon(X, Z, false), lit = hor < -0.5 ? 1 : U.sstep(hor - 0.004, hor + 0.006, tanE);
          var k = sd * lit * 2.2;
          s0 = alb[0] * k; s1 = alb[1] * k; s2 = alb[2] * k;
        }
        /* かすみ（高い所の空気は澄んでいる） */
        var havg = (camH + h) * 0.5;
        var dens = 1 / 85000 + Math.exp(-(havg - 400) / 700) / 22000 + U.sstep(9000, 30000, d) / 70000;
        var hzv = 1 - Math.exp(-d * dens);
        var wh = U.sstep(1950, 2600, h);
        if (!prevVis) { pa0 = a0; pa1 = a1; pa2 = a2; ps0 = s0; ps1 = s1; ps2 = s2; phz = hzv; pwh = wh; phh = lastH; }
        /* 行を埋める（上の行 = 今の点、下の行 = 前の点） */
        var rTop = Math.ceil(yS); if (rTop < 0) rTop = 0;
        var rBot = Math.ceil(ybF) - 1, span = ybF - yS;
        for (var r = rBot; r >= rTop; r--) {
          var t = (ybF - (r + 0.5)) / span; if (t > 1) t = 1; if (t < 0) t = 0;
          var o = (r * W + x) * 4;
          A[o] = (pa0 + (a0 - pa0) * t) * 255; A[o + 1] = (pa1 + (a1 - pa1) * t) * 255; A[o + 2] = (pa2 + (a2 - pa2) * t) * 255; A[o + 3] = 255;
          var v0 = (ps0 + (s0 - ps0) * t) * 255, v1 = (ps1 + (s1 - ps1) * t) * 255, v2 = (ps2 + (s2 - ps2) * t) * 255;
          S[o] = v0; S[o + 1] = v1; S[o + 2] = v2; S[o + 3] = 255;
          Hz[o] = 255; Hz[o + 1] = 255; Hz[o + 2] = 255; Hz[o + 3] = (phz + (hzv - phz) * t) * 255;
          if (phh + (h - phh) * t > hM) M[o + 3] = 255;
          if (r < shY1) {
            var w = pwh + (wh - pwh) * t;
            Sh[o] = v0 * w; Sh[o + 1] = v1 * w; Sh[o + 2] = v2 * w; Sh[o + 3] = 255;
          }
        }
        pa0 = a0; pa1 = a1; pa2 = a2; ps0 = s0; ps1 = s1; ps2 = s2; phz = hzv; pwh = wh; phh = h;
        ybF = yS; prevVis = true;
        if (ybF <= 0) break;
      } else prevVis = false;
      lastH = h;
      var dz = z * STEP; if (dz < 1.2) dz = 1.2;
      z += dz;
    }
    T.skyline[x] = ybF < 0 ? 0 : ybF;
  }

  function finish() {
    function mk(im) { var c = U.makeCanvas(im.width, im.height); c.getContext('2d').putImageData(im, 0, 0); return c; }
    /* 画面の向きを変えた時：古い大きな絵のメモリをすぐ返す（iPad の Safari 対策） */
    [T.canvA, T.canvS, T.canvSh, T.canvHz, T.canvM, T.cache, T.tmp].forEach(function (c) { if (c) { c.width = 1; c.height = 1; } });
    T.canvA = mk(imA); T.canvS = mk(imS); T.canvSh = mk(imSh); T.canvHz = mk(imHz); T.canvM = mk(imM);
    imA = imS = imSh = imHz = imM = null;
    T.cache = U.makeCanvas(bw, bh); T.tmp = U.makeCanvas(bw, bh);
    T.shY1 = shY1;
    T.ready = true; T.worldReady = true;
    T.lastKey = '';
    T.onBaked && T.onBaked();
  }

  /* ---------- 時刻の光で重ねる ----------
     L = { amb:[r,g,b], sun:[r,g,b], kAll, kHigh, haze: [[x(0..1), [r,g,b]], ...] } */
  T.compose = function (L) {
    if (!T.ready) return;
    var c = T.cache.getContext('2d'), d = T.tmp.getContext('2d'), w = bw, h = bh;
    c.globalAlpha = 1; d.globalAlpha = 1;
    c.globalCompositeOperation = 'copy'; c.drawImage(T.canvA, 0, 0);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = U.css(L.amb); c.fillRect(0, 0, w, h);
    if (L.kAll > 0.003) {
      d.globalCompositeOperation = 'copy'; d.drawImage(T.canvS, 0, 0);
      d.globalCompositeOperation = 'multiply'; d.fillStyle = U.css(U.mul(L.sunCol, Math.min(1, L.kAll))); d.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'lighter'; c.drawImage(T.tmp, 0, 0);
    }
    var kh = L.kHigh - L.kAll;
    if (kh > 0.003) {
      var sh = T.shY1;
      d.globalCompositeOperation = 'copy'; d.drawImage(T.canvSh, 0, 0);
      d.globalCompositeOperation = 'multiply'; d.fillStyle = U.css(U.mul(L.sunCol, Math.min(1, kh))); d.fillRect(0, 0, w, sh);
      c.globalCompositeOperation = 'lighter'; c.drawImage(T.tmp, 0, 0, w, sh, 0, 0, w, sh);
    }
    /* かすみ（方位で色が変わる） */
    d.globalCompositeOperation = 'copy'; d.drawImage(T.canvHz, 0, 0);
    var gr = d.createLinearGradient(0, 0, w, 0);
    for (var i = 0; i < L.haze.length; i++) gr.addColorStop(L.haze[i][0], U.css(L.haze[i][1]));
    d.globalCompositeOperation = 'source-in'; d.fillStyle = gr; d.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over'; c.drawImage(T.tmp, 0, 0);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(T.canvA, 0, 0);
    c.globalCompositeOperation = 'source-over';
    /* 雲海より確かに高い所（島の頭）だけの絵：雲の上に重ねて、ふちをくっきりさせる */
    d.globalCompositeOperation = 'copy'; d.drawImage(T.cache, 0, 0);
    d.globalCompositeOperation = 'destination-in'; d.drawImage(T.canvM, 0, 0);
    d.globalCompositeOperation = 'source-over';
    T.island = T.tmp;
  };

  /* ---------- 雲の計算用の小さな格子（低い解像度で同じようにたどる） ----------
     gz: 地形に当たる奥行き（なければ Infinity）, gh: その標高, gA: 霧が届く時刻, gX/gZ: 世界の位置 */
  T.buildLow = function (lw, lh, LR) {
    var n = lw * lh, o = { lw: lw, lh: lh, LR: LR };
    o.gz = new Float32Array(n); o.gh = new Float32Array(n); o.gA = new Float32Array(n);
    o.gX = new Float32Array(n); o.gZ = new Float32Array(n); o.gR = new Float32Array(n);
    var f = V.f, hy = V.hy, camH = Wd.CAM_H, inv2R = 1 / (2 * Wd.R_EFF), i, j;
    for (i = 0; i < n; i++) { o.gz[i] = Infinity; o.gh[i] = -5000; o.gA[i] = 14; o.gR[i] = 5000; }
    for (i = 0; i < lw; i++) {
      var sx = (i + 0.5) * LR, kx = (sx - V.cx) / f, q = Math.sqrt(1 + kx * kx);
      var dX = kx * V.cyw + V.syw, dZ = V.cyw - kx * V.syw;
      var ybF = lh, z = Z_NEAR, pz = z, ph = Wd.h(dX * z, dZ * z), pyl = lh;
      while (z < Z_FAR) {
        var X = dX * z, Z = dZ * z, h = Wd.h(X, Z), d = z * q;
        var yS = hy + (camH - h + d * d * inv2R) * f / z;
        var yl = yS / LR - 0.5;   /* 低解像度の行（中心） */
        if (yl < ybF) {
          var r0 = Math.ceil(yl); if (r0 < 0) r0 = 0;
          var A = Wd.arrival(X, Z), RD = Wd.riverDist(X, Z);
          /* 前の点と今の点のあいだを、行ごとに補間（急な斜面で高さを大きく見積もらない） */
          var span = pyl - yl;
          for (j = Math.ceil(ybF) - 1; j >= r0; j--) {
            var k = j * lw + i, t = span > 1e-6 ? (pyl - j) / span : 1;
            if (t > 1) t = 1; if (t < 0) t = 0;
            var zz = pz + (z - pz) * t;
            o.gz[k] = zz; o.gh[k] = ph + (h - ph) * t; o.gA[k] = A; o.gX[k] = dX * zz; o.gZ[k] = dZ * zz; o.gR[k] = RD;
          }
          ybF = yl;
          if (ybF <= 0) break;
        }
        pz = z; ph = h; pyl = yl;
        var dz = z * STEP * 1.5; if (dz < 2) dz = 2;
        z += dz;
      }
    }
    return o;
  };
})(window);
