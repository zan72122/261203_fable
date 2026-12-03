/* 雲海 — 足もと（立っている山頂の岩と草）
   朝日の方を見ているので、岩はほぼ逆光：上のふちだけが光り、草は風にゆれる。 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, V = UK.view, N = UK.N;
  var F = UK.fore = { ready: false, gust: 0 };
  var top = null;             /* 列ごとの岩のふち（実画素） */
  var canvA = null, canvS = null, cache = null, tmp = null, y0min = 0;
  var blades = [], flowers = [];

  /* 岩のふちの形（実画素）：ゆるい斜面＋角ばった岩のかたまり＋細かいかけ */
  var rocks = [], kinks = [];
  function makeRocks() {
    var r = U.rng(913), W = V.W, k = V.k;
    rocks = [
      /* [中心 u, 半幅 u, 高さ（H比）, 角の鋭さ] */
      [0.04, 0.16, V.portrait ? 0.07 : 0.11, 2.2],
      [0.20, 0.09, V.portrait ? 0.03 : 0.045, 3],
      [0.93, 0.13, V.portrait ? 0.05 : 0.07, 2.6],
      [0.78, 0.05, 0.022, 3.5],
      [0.47, 0.035, 0.012, 4]
    ];
    /* 折れ線のかけ（ばらばらの間隔） */
    kinks = []; var x = 0;
    while (x < W / k + 60) { kinks.push([x, (r() - 0.5) * 9]); x += 10 + r() * 34; }
  }
  function kinkAt(px) {
    var lo = 0, hi = kinks.length - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (kinks[m][0] <= px) lo = m; else hi = m; }
    var a = kinks[lo], b = kinks[hi], t = U.sat((px - a[0]) / Math.max(1e-3, b[0] - a[0]));
    return a[1] + (b[1] - a[1]) * t;
  }
  function edge(x) {
    var W = V.W, H = V.H, u = x / W, k = V.k;
    var c0 = V.portrait ? 0.955 : 0.95;
    /* 左が少し高い、ゆるい尾根の斜面 */
    var y = H * (c0 - 0.07 * Math.pow(1 - u, 2.2) - 0.035 * Math.pow(u, 3));
    for (var i = 0; i < rocks.length; i++) {
      var R = rocks[i], d = Math.abs(u - R[0]) / R[1];
      if (d < 1) {
        var bump = 1 - Math.pow(d, R[3]);
        bump *= 0.85 + 0.15 * N.g(x / k / 25 + i * 7, 2.5);
        y = Math.min(y, H * (c0 - 0.02) - H * R[2] * bump - (H * c0 - y) * 0.6);
      }
    }
    var px = x / k;
    y += (kinkAt(px) + N.fbm(px / 90, 3.1, 3) * 7) * k;
    return y;
  }

  F.build = function () {
    var W = V.W, H = V.H, k = V.k, i, x, y;
    makeRocks();
    /* 立っている山頂の肩（近く 700m までの地形のいちばん上）：これより下は足もとの絵でおおう */
    var Wd = UK.world, step = 6, nb = Math.ceil(W / step) + 2, brow = new Float32Array(nb);
    for (i = 0; i < nb; i++) {
      var kx = (i * step + 0.5 - V.cx) / V.f, q = Math.sqrt(1 + kx * kx), dX = kx * V.cyw + V.syw, dZ = V.cyw - kx * V.syw, m = 1e9;
      for (var z = 30; z < 700; z *= 1.08) {
        var d = z * q, yy = V.hy + (Wd.CAM_H - Wd.h(dX * z, dZ * z) + d * d / (2 * Wd.R_EFF)) * V.f / z;
        if (yy < m) m = yy;
      }
      brow[i] = m;
    }
    top = new Float32Array(W);
    y0min = H;
    for (x = 0; x < W; x++) {
      var bi = x / step, b0 = bi | 0, bt = bi - b0, by = brow[b0] * (1 - bt) + brow[Math.min(nb - 1, b0 + 1)] * bt;
      by += (kinkAt(x / k) * 0.6 - 8) * k;
      top[x] = Math.min(edge(x), by);
      if (top[x] < y0min) y0min = top[x];
    }
    y0min = Math.max(0, Math.floor(y0min) - 2);
    var h = H - y0min;
    /* でこぼこ（CSS 画素ごとに1つ） */
    var gw = Math.ceil(W / k) + 2, gh = Math.ceil(h / k) + 2, B = new Float32Array(gw * gh), Al = new Float32Array(gw * gh);
    for (var gj = 0; gj < gh; gj++) for (var gi = 0; gi < gw; gi++) {
      var qx = gi, qy = gj + y0min / k;
      var big = N.ridged(qx / 55, qy / 40, 3, 0.5);
      var fine = N.fbm(qx / 7, qy / 7, 2);
      B[gj * gw + gi] = big * 26 + fine * 2.2 + N.g(qx / 18, qy / 14) * 5;
      Al[gj * gw + gi] = N.fbm(qx / 30 + 40, qy / 30, 2);
    }
    function samp(arr, fx, fy) {
      var ix = fx | 0, iy = fy | 0; if (ix > gw - 2) ix = gw - 2; if (iy > gh - 2) iy = gh - 2;
      var tx = fx - ix, ty = fy - iy, kk = iy * gw + ix;
      return (arr[kk] * (1 - tx) + arr[kk + 1] * tx) * (1 - ty) + (arr[kk + gw] * (1 - tx) + arr[kk + gw + 1] * tx) * ty;
    }
    var ctx = V.ctx, imA = ctx.createImageData(W, h), imS = ctx.createImageData(W, h), A = imA.data, S = imS.data;
    for (x = 0; x < W; x++) {
      var ye = top[x];
      for (y = Math.max(y0min, Math.floor(ye)); y < H; y++) {
        var t = (y + 0.5 - ye) / k;           /* ふちからの深さ（CSS px） */
        var cov = U.sat(t * k + 0.5);         /* ふちのなめらかさ */
        if (cov <= 0) continue;
        var fx = x / k, fy = (y - y0min) / k;
        var b = samp(B, fx, fy), dbx = samp(B, fx + 1, fy) - b, dby = samp(B, fx, fy + 1) - b;
        var nx = -dbx * 0.5, ny = -dby * 0.5, nl = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        nx *= nl; ny *= nl;
        /* 色：花こう岩の灰、地衣類の黄みどり、ふち近くはこけと草 */
        var al = samp(Al, fx, fy);
        var r = 0.36, gg = 0.34, bb = 0.31;
        var lich = U.sstep(0.1, 0.4, al);
        r += (0.44 - r) * lich * 0.6; gg += (0.43 - gg) * lich * 0.6; bb += (0.27 - bb) * lich * 0.6;
        var moss = U.sstep(14, 2, t) * U.sstep(-0.2, 0.2, N.g(fx / 16, fy / 9));
        r += (0.16 - r) * moss; gg += (0.23 - gg) * moss; bb += (0.09 - bb) * moss;
        var crack = U.sstep(0.35, 0.1, b / 26);
        /* 空の光：上を向く面が明るい。深い所は暗い */
        var sky = (0.5 + 0.5 * -ny) * (1 - 0.55 * U.sat(t / 160)) * (1 - 0.5 * crack);
        /* 朝日：ふちと、右上を向く面だけ（逆光） */
        var face = U.sat(-ny * 0.75 + nx * 0.55);
        var sun = Math.exp(-t / 2.2) * 1.4 + face * face * U.sat(1 - t / 40) * 0.6;
        var o = ((y - y0min) * W + x) * 4;
        A[o] = r * sky * 255; A[o + 1] = gg * sky * 255; A[o + 2] = bb * sky * 255; A[o + 3] = cov * 255;
        S[o] = Math.min(255, r * sun * 1.6 * 255); S[o + 1] = Math.min(255, gg * sun * 1.6 * 255); S[o + 2] = Math.min(255, bb * sun * 1.6 * 255); S[o + 3] = 255;
      }
    }
    [canvA, canvS, cache, tmp].forEach(function (c) { if (c) { c.width = 1; c.height = 1; } });
    canvA = U.makeCanvas(W, h); canvA.getContext('2d').putImageData(imA, 0, 0);
    canvS = U.makeCanvas(W, h); canvS.getContext('2d').putImageData(imS, 0, 0);
    cache = U.makeCanvas(W, h); tmp = U.makeCanvas(W, h);
    /* 草の株：岩の上は少なく、ゆるい所に多い。株ごとに扇のように広がる */
    var rnd = U.rng(2207);
    blades = []; flowers = [];
    for (x = 0; x < W; x += (4 + rnd() * 16) * k) {
      var xi = Math.min(W - 1, Math.round(x));
      var slope = Math.abs(top[Math.min(W - 1, xi + 3)] - top[Math.max(0, xi - 3)]) / (6 * 1);
      var dens = N.g(x / k / 45, 4.2) + 0.25 - slope * 0.5;
      if (dens < 0) continue;
      var by = top[xi] + (1.5 + rnd() * 4) * k;
      var n = 3 + Math.floor(rnd() * 6 * Math.min(1, dens + 0.3));
      var tall = (8 + rnd() * 20) * (0.6 + 0.6 * Math.min(1, dens));
      var dry = rnd() < 0.35;
      for (i = 0; i < n; i++) {
        var f = n > 1 ? i / (n - 1) - 0.5 : 0;
        blades.push({
          x: x + f * 4 * k + (rnd() - 0.5) * 2 * k, y: by + rnd() * 1.5 * k,
          h: tall * (0.55 + 0.45 * rnd()) * (1 - Math.abs(f) * 0.5) * k,
          a: f * 1.1 + (rnd() - 0.5) * 0.25, w: (0.8 + rnd() * 1.0) * k,
          c: dry ? 2 : (rnd() < 0.5 ? 0 : 1), ph: rnd() * 6.28
        });
      }
      if (rnd() < 0.06) flowers.push({ b: blades.length - 1 - Math.floor(rnd() * n), c: rnd() < 0.6 ? 0 : 1 });
    }
    /* 岩のすきまの小さな株 */
    for (i = 0; i < 26; i++) {
      var xx = rnd() * W, yy = top[Math.min(W - 1, Math.round(xx))] + (10 + rnd() * 60) * k;
      if (yy > H - 4 * k) continue;
      var m = 2 + Math.floor(rnd() * 3);
      for (var q = 0; q < m; q++) blades.push({ x: xx + (rnd() - 0.5) * 3 * k, y: yy, h: (4 + rnd() * 7) * k, a: (q / Math.max(1, m - 1) - 0.5) * 1.0, w: 0.8 * k, c: rnd() < 0.5 ? 0 : 2, ph: rnd() * 6.28 });
    }
    F.ready = true;
  };

  /* 時刻の光で重ねる */
  F.compose = function (L) {
    if (!F.ready) return;
    var c = cache.getContext('2d'), d = tmp.getContext('2d'), w = cache.width, h = cache.height;
    c.globalCompositeOperation = 'copy'; c.drawImage(canvA, 0, 0);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = U.css(U.mul(L.amb, 0.9)); c.fillRect(0, 0, w, h);
    if (L.kAll > 0.003) {
      d.globalCompositeOperation = 'copy'; d.drawImage(canvS, 0, 0);
      d.globalCompositeOperation = 'multiply'; d.fillStyle = U.css(U.mul(L.sunCol, Math.min(1, L.kAll))); d.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'lighter'; c.drawImage(tmp, 0, 0);
    }
    c.globalCompositeOperation = 'destination-in'; c.drawImage(canvA, 0, 0);
    c.globalCompositeOperation = 'source-over';
    /* 草の色 */
    var a = L.amb, s = L.sunCol, kk = Math.min(1, L.kAll);
    grassC = [];
    for (var i = 0; i < 3; i++) {
      var gr = i === 2 ? [0.36, 0.3, 0.14] : [0.13 + i * 0.04, 0.2 + i * 0.05, 0.07 + i * 0.015];
      grassC.push(U.css([gr[0] * a[0] * 0.95 + gr[0] * s[0] * kk * 0.5, gr[1] * a[1] * 0.95 + gr[1] * s[1] * kk * 0.5, gr[2] * a[2] * 0.95 + gr[2] * s[2] * kk * 0.5]));
    }
    rimC = U.css([s[0] * 0.9, s[1] * 0.75, s[2] * 0.45], 0.55 * kk); rimK = kk;
    flowerC = [U.css([0.95 * a[0] * 1.4 + 0.5 * s[0] * kk, 0.95 * a[1] * 1.4 + 0.5 * s[1] * kk, 0.92 * a[2] * 1.4 + 0.45 * s[2] * kk]),
               U.css([1.0 * a[0] * 1.4 + 0.6 * s[0] * kk, 0.82 * a[1] * 1.4 + 0.5 * s[1] * kk, 0.25 * a[2] * 1.4 + 0.1 * s[2] * kk])];
  };
  var grassC = ['#000', '#000', '#000'], rimC = 'rgba(0,0,0,0)', rimK = 0, flowerC = ['#fff', '#ff0'];

  /* さわったら草がざわっとゆれる */
  F.hit = function (sx, sy) {
    if (!F.ready) return false;
    var x = Math.max(0, Math.min(V.W - 1, Math.round(sx)));
    return sy > top[x] - 14 * V.k;
  };
  F.poke = function (sx) { F.gust = Math.min(1.6, F.gust + 1); F.gx = sx; };

  var tipX = new Float32Array(0), tipY = new Float32Array(0);
  F.draw = function (ctx, t, fade) {
    if (!F.ready) return;
    ctx.drawImage(cache, 0, y0min);
    var n = blades.length, k = V.k;
    if (tipX.length !== n) { tipX = new Float32Array(n); tipY = new Float32Array(n); }
    F.gust *= 0.985;
    var gx = F.gx || V.W * 0.5;
    for (var pass = 0; pass < 3; pass++) {
      ctx.fillStyle = grassC[pass];
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var b = blades[i];
        if (b.c !== pass) continue;
        /* 風：いつものそよ風＋さわった所からの風 */
        var wind = 0.16 * Math.sin(t * 1.3 + b.x * 0.004 / k + b.ph * 0.2) + 0.08 * Math.sin(t * 3.1 + b.ph);
        wind += F.gust * 0.45 * Math.sin(t * 7 + b.ph) * Math.exp(-Math.abs(b.x - gx) / (260 * k));
        var ang = b.a + wind * (0.6 + b.h / (30 * k)), sa = Math.sin(ang), ca = Math.cos(ang);
        var tx = b.x + sa * b.h, ty = b.y - ca * b.h;
        var mx = b.x + sa * b.h * 0.35, my = b.y - ca * b.h * 0.55;
        ctx.moveTo(b.x - b.w, b.y);
        ctx.quadraticCurveTo(mx - b.w * 0.6, my, tx, ty);
        ctx.quadraticCurveTo(mx + b.w * 0.6, my, b.x + b.w, b.y);
        tipX[i] = tx; tipY[i] = ty;
      }
      ctx.fill();
    }
    /* 朝日が当たると草の先が光る */
    if (rimK > 0.02) {
      ctx.strokeStyle = rimC; ctx.lineWidth = 0.8 * k; ctx.beginPath();
      for (var j = 0; j < n; j += 2) {
        var bj = blades[j];
        var dx = tipX[j] - bj.x, dy = tipY[j] - bj.y;
        ctx.moveTo(tipX[j] - dx * 0.35, tipY[j] - dy * 0.35); ctx.lineTo(tipX[j], tipY[j]);
      }
      ctx.stroke();
    }
    /* 小さな高山の花 */
    for (var f = 0; f < flowers.length; f++) {
      var fl = flowers[f], bi = fl.b; if (bi < 0 || bi >= n) continue;
      ctx.fillStyle = flowerC[fl.c];
      ctx.beginPath(); ctx.arc(tipX[bi], tipY[bi], 2.2 * k, 0, U.TAU); ctx.fill();
    }
  };
  F.top = function (x) { return top ? top[Math.max(0, Math.min(V.W - 1, Math.round(x)))] : V.H; };
})(window);
