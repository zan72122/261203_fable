/* 雲海 — 霧と雲（小さな解像度で1画素ずつ計算し、拡大して地形の上に重ねる）
   各画素で「視線が霧の上面に入る所」と「地面（または雲の底）」の間の長さから濃さを決める。
   霧は谷の低い所から入り、霧の上面より低い地面はかくれ、高い峰だけが島として残る。 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, N = UK.N, V = UK.view, Wd = UK.world, TR = UK.terrain;
  var C = UK.cloud = { css: 3, every: 2, ready: false };

  /* ---------- もこもこの雲の頭（タイルできる高さの絵＋縮小版） ---------- */
  var TS = 1500, BN = 256, MIPS = 9;
  var bH = [], bGX = [], bGZ = [], bSh = [];   /* 段ごとの 高さ(0..1)・傾き・明るさ */
  var HB = 46;                                 /* もこもこの高さ（m） */
  function buildBillow() {
    var n = BN, h = new Float32Array(n * n), r = U.rng(31337), oct, i, j;
    var layers = [[11, 1.0], [25, 0.5], [52, 0.22]];
    for (oct = 0; oct < layers.length; oct++) {
      var cells = layers[oct][0], amp = layers[oct][1], cs = n / cells;
      var px = new Float32Array(cells * cells), pz = new Float32Array(cells * cells), pr = new Float32Array(cells * cells);
      for (i = 0; i < cells * cells; i++) { px[i] = r(); pz[i] = r(); pr[i] = 0.75 + 0.55 * r(); }
      for (j = 0; j < n; j++) {
        for (i = 0; i < n; i++) {
          var fx = i / cs, fz = j / cs, cx = Math.floor(fx), cz = Math.floor(fz), best = 0;
          for (var oz = -1; oz <= 1; oz++) for (var ox = -1; ox <= 1; ox++) {
            var ccx = cx + ox, ccz = cz + oz, wx = ((ccx % cells) + cells) % cells, wz = ((ccz % cells) + cells) % cells;
            var id = wz * cells + wx, ddx = ccx + px[id] - fx, ddz = ccz + pz[id] - fz, R = pr[id] * 0.8;
            var q = 1 - (ddx * ddx + ddz * ddz) / (R * R);
            if (q > 0) { var dv = R * Math.sqrt(q); if (dv > best) best = dv; }
          }
          h[j * n + i] += best * amp;
        }
      }
    }
    /* 大きなうねり（周期つきノイズ） */
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) h[j * n + i] += 0.35 * N.gp(i / n * 4, j / n * 4, 4) + 0.15 * N.gp(i / n * 8 + 3, j / n * 8, 8);
    var mn = 1e9, mx = -1e9;
    for (i = 0; i < n * n; i++) { if (h[i] < mn) mn = h[i]; if (h[i] > mx) mx = h[i]; }
    for (i = 0; i < n * n; i++) h[i] = (h[i] - mn) / (mx - mn);
    /* 傾き（m あたり） */
    var tex = TS / n;
    for (var m = 0; m < MIPS; m++) {
      var nm = n >> m, hm, gxm = new Float32Array(nm * nm), gzm = new Float32Array(nm * nm);
      if (m === 0) hm = h;
      else {
        var hp = bH[m - 1], np = nm * 2;
        hm = new Float32Array(nm * nm);
        for (j = 0; j < nm; j++) for (i = 0; i < nm; i++) {
          var a = (j * 2) * np + i * 2;
          hm[j * nm + i] = (hp[a] + hp[a + 1] + hp[a + np] + hp[a + np + 1]) * 0.25;
        }
      }
      var step = tex * (1 << m);
      for (j = 0; j < nm; j++) for (i = 0; i < nm; i++) {
        var xp = hm[j * nm + ((i + 1) % nm)], xm = hm[j * nm + ((i - 1 + nm) % nm)];
        var zp = hm[((j + 1) % nm) * nm + i], zm = hm[((j - 1 + nm) % nm) * nm + i];
        gxm[j * nm + i] = (xp - xm) * HB / (2 * step);
        gzm[j * nm + i] = (zp - zm) * HB / (2 * step);
      }
      /* 小さい段ほど傾きをなだらかに（遠くの雲は平らに見える） */
      if (m > 0) { var att = Math.pow(0.82, m); for (i = 0; i < nm * nm; i++) { gxm[i] *= att; gzm[i] *= att; } }
      bH.push(hm); bGX.push(gxm); bGZ.push(gzm); bSh.push(new Float32Array(nm * nm));
    }
  }
  /* 光の向きで明るさの絵を作り直す（太陽がゆっくり動くので、ときどきだけ） */
  var shKey = 1e9;
  function shadeBillow(lx, ly, lz, wrap) {
    for (var m = 0; m < MIPS; m++) {
      var gx = bGX[m], gz = bGZ[m], sh = bSh[m], n = gx.length;
      for (var i = 0; i < n; i++) {
        var nx = -gx[i], nz = -gz[i], il = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        var d = (nx * lx + ly + nz * lz) * il;
        d = (d + wrap) / (1 + wrap);
        sh[i] = d < 0 ? 0 : d;
      }
    }
  }

  /* ---------- 大きなうねり（ゆっくり波打つ） ---------- */
  var WN = 64, wH = new Float32Array(WN * WN), wGX = new Float32Array(WN * WN), wGZ = new Float32Array(WN * WN), WT = 6400;
  function buildWave() {
    var i, j;
    for (j = 0; j < WN; j++) for (i = 0; i < WN; i++) wH[j * WN + i] = 0.7 * N.gp(i / WN * 3, j / WN * 3, 3) + 0.3 * N.gp(i / WN * 6 + 5, j / WN * 6, 6);
    var st = WT / WN;
    for (j = 0; j < WN; j++) for (i = 0; i < WN; i++) {
      wGX[j * WN + i] = (wH[j * WN + ((i + 1) % WN)] - wH[j * WN + ((i - 1 + WN) % WN)]) / (2 * st);
      wGZ[j * WN + i] = (wH[((j + 1) % WN) * WN + i] - wH[((j - 1 + WN) % WN) * WN + i]) / (2 * st);
    }
  }
  /* 波のテクスチャを読む（out: [高さ, 傾きx, 傾きz]） */
  var wo = [0, 0, 0];
  function waveAt(u, v) {
    var fu = Math.floor(u), fv = Math.floor(v), tu = u - fu, tv = v - fv;
    var i0 = fu & (WN - 1), j0 = fv & (WN - 1), i1 = (i0 + 1) & (WN - 1), j1 = (j0 + 1) & (WN - 1);
    var a = j0 * WN + i0, b = j0 * WN + i1, c = j1 * WN + i0, d = j1 * WN + i1;
    var w00 = (1 - tu) * (1 - tv), w10 = tu * (1 - tv), w01 = (1 - tu) * tv, w11 = tu * tv;
    wo[0] = wH[a] * w00 + wH[b] * w10 + wH[c] * w01 + wH[d] * w11;
    wo[1] = wGX[a] * w00 + wGX[b] * w10 + wGX[c] * w01 + wGX[d] * w11;
    wo[2] = wGZ[a] * w00 + wGZ[b] * w10 + wGZ[c] * w01 + wGZ[d] * w11;
    return wo;
  }

  /* ---------- 画面の小さな格子 ---------- */
  var gradH = null, rimA = [], rimB = [], needFull = true;
  var lw = 0, lh = 0, LR = 1, G = null, rowS = null, colX = null, colZ = null, colQ2 = null, mipF = null;
  var canvas = null, cctx = null, img = null, buf = null, hazeR = null, hazeG = null, hazeB = null, colSun = null;
  C.canvas = null;
  C.setup = function () {
    if (!bH.length) { buildBillow(); buildWave(); }
    LR = Math.max(2, C.css * V.k);
    lw = Math.ceil(V.W / LR); lh = Math.ceil(V.H / LR);
    G = TR.buildLow(lw, lh, LR);
    rowS = new Float32Array(lh); colX = new Float32Array(lw); colZ = new Float32Array(lw); colQ2 = new Float32Array(lw);
    hazeR = new Float32Array(lw); hazeG = new Float32Array(lw); hazeB = new Float32Array(lw); colSun = new Float32Array(lw);
    var i, j;
    for (j = 0; j < lh; j++) rowS[j] = ((j + 0.5) * LR - V.hy) / V.f;
    for (i = 0; i < lw; i++) {
      var d = V.dir((i + 0.5) * LR);
      colX[i] = d.dx; colZ[i] = d.dz; colQ2[i] = d.q * d.q;
    }
    /* 雲の頭の細かさの段（カメラが動かないので前もって） */
    mipF = new Float32Array(lw * lh);
    var dh = Wd.CAM_H - Wd.SEA, texel = TS / BN;
    for (j = 0; j < lh; j++) {
      var s = rowS[j];
      for (i = 0; i < lw; i++) {
        var k = j * lw + i;
        if (s <= 0.0005) { mipF[k] = MIPS - 1; continue; }
        var ze = dh / s, q = Math.sqrt(colQ2[i]);
        var fpx = ze * q * LR / V.f, fpz = ze * ze * LR / V.f / dh;
        var fp = Math.max(fpx, fpz * 0.55);
        var m = Math.log(Math.max(1, fp / texel)) / Math.LN2 + 0.3;
        mipF[k] = m < 0 ? 0 : m > MIPS - 1.01 ? MIPS - 1.01 : m;
      }
    }
    /* 地面の高さの変わり方（境目をなめらかにするため） */
    gradH = new Float32Array(lw * lh);
    for (j = 0; j < lh; j++) for (i = 0; i < lw; i++) {
      var kk = j * lw + i, h0 = G.gh[kk], z0 = G.gz[kk], mx = 6;
      if (!isFinite(z0)) { gradH[kk] = 6; continue; }
      var nb = [kk - 1, kk + 1, kk - lw, kk + lw];
      for (var t = 0; t < 4; t++) {
        var n2 = nb[t];
        if (n2 < 0 || n2 >= lw * lh || (t < 2 && ((n2 / lw) | 0) !== j)) continue;
        if (Math.abs(G.gz[n2] - z0) > z0 * 0.15) continue;
        var dd = Math.abs(G.gh[n2] - h0); if (dd > mx) mx = dd;
      }
      gradH[kk] = mx;
    }
    /* 島（雲海よりはっきり高い所）のふち：雲の色を島の内側へ少し広げる（島は上から細かく描く） */
    var hM = Wd.SEA + 85, isl = new Uint8Array(lw * lh), r1 = [], r2 = [];
    for (kk = 0; kk < lw * lh; kk++) isl[kk] = isFinite(G.gz[kk]) && G.gh[kk] > hM ? 1 : 0;
    function nbr(kk, test) {
      var x = kk % lw, out = [];
      if (x > 0 && test(kk - 1)) out.push(kk - 1);
      if (x < lw - 1 && test(kk + 1)) out.push(kk + 1);
      if (kk >= lw && test(kk - lw)) out.push(kk - lw);
      if (kk < lw * (lh - 1) && test(kk + lw)) out.push(kk + lw);
      return out;
    }
    var ring = new Uint8Array(lw * lh);
    for (kk = 0; kk < lw * lh; kk++) if (isl[kk]) { var o1 = nbr(kk, function (q) { return !isl[q]; }); if (o1.length) { ring[kk] = 1; r1.push(kk, o1); } }
    for (kk = 0; kk < lw * lh; kk++) if (isl[kk] && !ring[kk]) { var o2 = nbr(kk, function (q) { return ring[q] === 1; }); if (o2.length) { ring[kk] = 2; r2.push(kk, o2); } }
    rimA = r1; rimB = r2;
    canvas = U.makeCanvas(lw, lh); cctx = canvas.getContext('2d');
    img = cctx.createImageData(lw, lh); buf = new Uint32Array(img.data.buffer);
    needFull = true;   /* 作りなおした直後は全部の行を計算（半分だけだと縞になる） */
    C.canvas = canvas; C.lw = lw; C.lh = lh; C.LR = LR; C.G = G;
    shKey = 1e9;
    C.ready = true;
  };

  /* ---------- さわったところ ---------- */
  C.touches = [];   /* {x, z, t0, kind:'fog'|'ripple'} */
  C.addTouch = function (x, z, t, kind) {
    var h0 = 0;
    if (kind === 'fog') {
      /* その谷の底の高さ（まわりでいちばん低い所）から霧の湖がわきあがる */
      h0 = Wd.h(x, z);
      for (var a = 0; a < 8; a++) for (var rr = 120; rr <= 360; rr += 120) { var hh = Wd.h(x + Math.cos(a * 0.785) * rr, z + Math.sin(a * 0.785) * rr); if (hh < h0) h0 = hh; }
    }
    C.touches.push({ x: x, z: z, t0: t, kind: kind, h0: h0 });
    if (C.touches.length > 10) C.touches.shift();
  };
  /* 画面の位置 → 地形か雲の上の世界の点 */
  C.pick = function (sx, sy, top) {
    if (!G) return null;
    var i = Math.floor(sx / LR), j = Math.floor(sy / LR);
    if (i < 0 || j < 0 || i >= lw || j >= lh) return null;
    var s = rowS[j]; if (s <= 0.002) return null;
    var k = j * lw + i, ze = (Wd.CAM_H - top) / s;
    if (G.gz[k] < ze || !isFinite(ze)) {
      if (!isFinite(G.gz[k])) return null;
      return { x: G.gX[k], z: G.gZ[k], h: G.gh[k], terrain: true };
    }
    return { x: colX[i] * ze, z: colZ[i] * ze, h: top, terrain: false };
  };

  /* ---------- 状態（game から毎フレーム） ----------
     P = { T, L(霧の上面), base(雲の底), riseRate, wamp(波の高さ), gap(切れ間の強さ), drift:[x,z], tWave, mist } */
  var frame = 0;
  C.render = function (P, all) {
    if (!C.ready) return;
    var Ls = UK.sky.L, i, j;
    /* 光の向き：日の出前は東の明るい空、後は太陽 */
    var e = Ls.e, az = Ls.az, le = Math.max(e, 2.5) * U.DEG;
    var lx = Math.sin(az) * Math.cos(le), ly = Math.sin(le), lz = Math.cos(az) * Math.cos(le);
    var wrap = e < 0 ? 0.9 : 0.55;
    var key = Math.round(Math.max(e, 2.5) * 6) + (e < 0 ? 1000 : 0);
    if (key !== shKey) { shadeBillow(lx, ly, lz, wrap); shKey = key; }
    /* 列ごとの、かすみの色と太陽への向き */
    var hc = [0, 0, 0], sd = Ls.sunDir;
    for (i = 0; i < lw; i++) {
      UK.sky.hazeAt((i + 0.5) * LR, hc);
      hazeR[i] = hc[0]; hazeG[i] = hc[1]; hazeB[i] = hc[2];
      colSun[i] = colX[i] * sd[0] + colZ[i] * sd[2];
    }
    var cA0 = Ls.camb[0], cA1 = Ls.camb[1], cA2 = Ls.camb[2];
    var cG0 = Ls.cglow[0], cG1 = Ls.cglow[1], cG2 = Ls.cglow[2];
    var kc = Ls.kCloud, cS0 = Ls.sunCol[0] * kc, cS1 = Ls.sunCol[1] * kc, cS2 = Ls.sunCol[2] * kc;
    var sy = sd[1], tanE = Math.tan(e * U.DEG);
    var camH = Wd.CAM_H, R2 = 2 / Wd.R_EFF;
    var T = P.T, Lnow = P.L, base = P.base, rise = P.riseRate, wamp = P.wamp, gapS = P.gap;
    var dX = P.drift[0], dZ = P.drift[1], tw = P.tWave;
    var gz = G.gz, gh = G.gh, gA = G.gA, gR = G.gR;
    var SIG = 1 / 95, g1 = 0.72, gg1 = 1 - g1 * g1, gg2 = 1 + g1 * g1, gg3 = 2 * g1;
    var gps = P.gaps || [], ngp = gps.length;
    var mist = P.mist, hMk = Wd.SEA + 85, seaPh = Lnow > Wd.SEA - 40;
    /* 雲海ができあがるほど、雲は濃く（中は数十mしか見えない） */
    var sig = SIG * (1 + 1.6 * U.sstep(Wd.SEA - 200, Wd.SEA, Lnow));
    /* さわった所（世界の点） */
    var tc = C.touches, nt = tc.length, tx = [], tzz = [], tA = [], tR = [], tK = [], tRad = [], tH = [];
    for (i = 0; i < nt; i++) {
      var to = tc[i], age = T - to.t0;
      tx.push(to.x); tzz.push(to.z); tH.push(to.h0 || 0);
      if (to.kind === 'fog') {
        tK.push(0); tA.push(210 * U.sstep(0, 4, age) * (1 - U.sstep(70, 80, T))); tR.push(420 + 150 * Math.min(age, 6)); tRad.push(0);
      } else {
        tK.push(1); tA.push(Math.exp(-age / 5.5)); tR.push(age * 420); tRad.push(age);
      }
    }
    var par = frame; frame = (frame + 1) % 6;
    var every = (all || needFull) ? 1 : C.every;
    needFull = false;
    for (j = (every > 1 ? par % every : 0); j < lh; j += every) {
      var s = rowS[j], row = j * lw;
      if (s <= 0.0004) { for (i = 0; i < lw; i++) buf[row + i] = 0; continue; }
      var s2 = s * s;
      for (i = 0; i < lw; i++) {
        var k = row + i, tz = gz[k], th = gh[k];
        /* 霧の上面（その場所） */
        var front = T - gA[k], loc = front > 0 ? front * rise : 0;
        if (mist > 0) { var rd = gR[k]; if (rd < 300) { var mm = mist * (1 - rd / 300); if (mm > loc) loc = mm; } }
        var topL = th + loc;
        var cap = Lnow + 70;
        var tb = 0;
        if (nt) {
          for (var t = 0; t < nt; t++) {
            if (tK[t] !== 0) continue;
            /* 霧を呼ぶ：近くの地面だけ調べる */
            var ex = G.gX[k] - tx[t], ez = G.gZ[k] - tzz[t], r2 = (ex * ex + ez * ez) / (tR[t] * tR[t]);
            if (r2 < 4) {
              /* 谷底から、ほぼ平らな霧の湖が少しずつわきあがる（尾根にはりつかない） */
              var q4 = 1 - r2 * 0.25, lvl = tH[t] + tA[t] * q4 * q4;
              if (lvl > Wd.SEA) lvl = Wd.SEA;
              if (lvl - th > tb) tb = lvl - th;
            }
          }
        }
        if (topL > cap) topL = cap;
        if (tb > 0 && th + tb > topL) topL = th + tb;
        if (topL <= th + 0.5 || topL > camH - 5) { buf[k] = 0; continue; }
        var q2 = colQ2[i];
        /* 平らな面で当たる所 → うねりともこもこを読む */
        var dh0 = camH - Math.min(topL, Lnow), disc = s2 - q2 * dh0 * R2;
        if (disc <= 0) { buf[k] = 0; continue; }
        var z0 = 2 * dh0 / (s + Math.sqrt(disc));
        var X = colX[i] * z0, Z = colZ[i] * z0;
        /* うねり（2つの向きの波を重ねる） */
        var wv = waveAt((X + tw * 9) / WT * WN, (Z + tw * 4) / WT * WN), wh = wv[0], wgx = wv[1], wgz = wv[2];
        wv = waveAt((Z * 0.8 - X * 0.6 - tw * 6) / WT * WN * 1.7 + 17, (X * 0.8 + Z * 0.6 + tw * 3) / WT * WN * 1.7 + 5);
        wh = (wh + wv[0] * 0.6) * wamp; wgx = (wgx + (wv[1] * -0.6 + wv[2] * 0.8) * 1.7 * 0.6) * wamp; wgz = (wgz + (wv[1] * 0.8 + wv[2] * 0.6) * 1.7 * 0.6) * wamp;
        /* 切れ間 */
        var gp = 0;
        if (gapS > 0) {
          var gw = waveAt((X - tw * 5) / 15000 * WN + 31, (Z + tw * 2) / 15000 * WN + 9)[0];
          gp = U.sstep(0.38, 0.62, gw) * gapS;
        }
        /* さわった所の波の輪と切れ間 */
        if (nt) {
          for (var t2 = 0; t2 < nt; t2++) {
            if (tK[t2] !== 1 || tA[t2] < 0.02) continue;
            var rx = X - tx[t2], rz = Z - tzz[t2], rr = Math.sqrt(rx * rx + rz * rz) + 1;
            var dr = rr - tR[t2], wq = Math.exp(-dr * dr / (220 * 220)) * tA[t2];
            if (wq > 0.01) { var amp = 22 * wq, sl = -2 * dr / (220 * 220) * amp; wh += amp; wgx += sl * rx / rr; wgz += sl * rz / rr; }
            var hole = Math.exp(-rr * rr / (380 * 380)) * U.sstep(0, 0.8, tRad[t2]) * Math.exp(-tRad[t2] / 7);
            if (hole > gp) gp = hole;
          }
        }
        /* もこもこ（細かさの段を選んで2段まぜる） */
        var mf = mipF[k], m0 = mf | 0, fm = mf - m0;
        var u = (X + dX) / TS * BN, v = (Z + dZ) / TS * BN;
        var sh = 0, bh = 0;
        for (var mm2 = 0; mm2 < 2; mm2++) {
          var lv = m0 + mm2, wl = mm2 === 0 ? 1 - fm : fm;
          if (wl < 0.004) continue;
          var nm = BN >> lv, uu = u / (1 << lv) - 0.5, vv = v / (1 << lv) - 0.5;
          var fu = Math.floor(uu), fv = Math.floor(vv), au = uu - fu, av = vv - fv, msk = nm - 1;
          var i0 = fu & msk, j0 = fv & msk, i1 = (i0 + 1) & msk, j1 = (j0 + 1) & msk;
          var hA = bH[lv], sA = bSh[lv];
          var a00 = j0 * nm + i0, a10 = j0 * nm + i1, a01 = j1 * nm + i0, a11 = j1 * nm + i1;
          var w00 = (1 - au) * (1 - av), w10 = au * (1 - av), w01 = (1 - au) * av, w11 = au * av;
          sh += wl * (sA[a00] * w00 + sA[a10] * w10 + sA[a01] * w01 + sA[a11] * w11);
          bh += wl * (hA[a00] * w00 + hA[a10] * w10 + hA[a01] * w01 + hA[a11] * w11);
        }
        /* 決まった所の切れ間（ふちは もこもこで ぎざぎざに） */
        if (ngp) {
          for (var gq = 0; gq < ngp; gq += 4) {
            var gx = X - gps[gq], gz2 = Z - gps[gq + 1], gr2 = (gx * gx + gz2 * gz2) / (gps[gq + 2] * gps[gq + 2]);
            if (gr2 < 4) { var gv = gps[gq + 3] * U.sstep(0.12, 0.85, Math.exp(-gr2) + (bh - 0.5) * 0.6); if (gv > gp) gp = gv; }
          }
        }
        /* 本当の上面 */
        var top = Lnow + wh + (bh - 0.55) * HB - gp * 300;
        if (topL < Lnow) top = topL + (bh - 0.5) * HB * U.sstep(0, 80, topL - th) * 0.6;
        else if (topL > Lnow + 1 && tb > 0) top = Math.max(top, topL + (bh - 0.5) * 20);
        /* 雲海のとき、島のすそ（雲のすぐ上）は雲でおおう：島は上から細かい絵で重ねる */
        var forced = false;
        if (seaPh && gp < 0.05 && th < hMk && th > top - 160) { th = top - 50; tz = 1e12; forced = true; }
        if (top <= th) { buf[k] = 0; continue; }
        var dh = camH - top; disc = s2 - q2 * dh * R2;
        if (disc <= 0) { buf[k] = 0; continue; }
        var ze = 2 * dh / (s + Math.sqrt(disc));
        if (ze >= tz) { buf[k] = 0; continue; }
        /* 雲の底（日がのぼると谷から離れて持ち上がる） */
        var bot = base + gp * 230, zb = tz;
        if (bot > th) { var dhb = camH - bot, db = s2 - q2 * dhb * R2; if (db > 0) { var zz = 2 * dhb / (s + Math.sqrt(db)); if (zz < zb) zb = zz; } }
        var pathH = zb - ze;
        if (pathH <= 0) { buf[k] = 0; continue; }
        var len = Math.sqrt(q2 + s2);
        var al = 1 - Math.exp(-pathH * len * sig);
        /* 切れ間の奥は、うすい もやごしに谷が見える */
        if (gp > 0.4) al *= 1 - 0.8 * U.sstep(0.4, 1, gp);
        if (!forced) al *= U.sat(0.35 + (top - th) / (gradH[k] * 2.6));
        if (al < 0.004) { buf[k] = 0; continue; }
        /* 光 */
        var shw = sh - (wgx * lx + wgz * lz) * 9;
        if (shw < 0) shw = 0;
        var cg = colSun[i], cosG = (cg - s * sy) / len, x1 = gg2 - gg3 * cosG, ph = gg1 / (x1 * Math.sqrt(x1));
        var lit = 1;
        if (kc > 0.001) {
          var hor = TR.horizon(colX[i] * ze, colZ[i] * ze, true);
          if (hor > -0.5) lit = 0.56 + 0.44 * U.sstep(hor - 0.02, hor + 0.01, tanE + (bh - 0.5) * 0.026 + wh * 0.0003);
        }
        var amb = (0.66 + 0.34 * bh) * 0.85 * (1 - 0.3 * gp);
        var thin = 1 - al, fs = ph * (0.034 + 0.05 * thin), sl = lit * (shw * 0.74 + fs);
        var gl = shw * 0.75 * (1 - 0.35 * gp);
        var r = cA0 * amb + cG0 * gl + cS0 * sl;
        var gr = cA1 * amb + cG1 * gl + cS1 * sl;
        var b = cA2 * amb + cG2 * gl + cS2 * sl;
        /* 遠くは空の色にとける */
        var hf = 1 - Math.exp(-ze * 1.2e-5 * Math.sqrt(q2));
        r += (hazeR[i] - r) * hf; gr += (hazeG[i] - gr) * hf; b += (hazeB[i] - b) * hf;
        /* 明るすぎる所はなめらかに頭打ち */
        if (r > 0.8) r = 0.8 + 0.2 * (1 - Math.exp(-(r - 0.8) * 5));
        if (gr > 0.8) gr = 0.8 + 0.2 * (1 - Math.exp(-(gr - 0.8) * 5));
        if (b > 0.8) b = 0.8 + 0.2 * (1 - Math.exp(-(b - 0.8) * 5));
        if (UK.debug && UK.debug.viz) { var vz = UK.debug.viz; if (vz === 1) { r = forced ? 1 : 0; gr = al; b = gp; al = 1; } else if (vz === 2) { r = lit; gr = lit; b = lit; al = 1; } }
        var ri = (r * 255) | 0, gi = (gr * 255) | 0, bi = (b * 255) | 0, ai = (al * 255) | 0;
        if (ri > 255) ri = 255; if (gi > 255) gi = 255; if (bi > 255) bi = 255;
        buf[k] = (ai << 24) | (bi << 16) | (gi << 8) | ri;
      }
    }
    /* 島のふちの内側へ雲を2画素ぶん広げる */
    if (seaPh) { spread(rimA); spread(rimB); }
    cctx.putImageData(img, 0, 0);
  };
  function spread(list) {
    for (var n = 0; n < list.length; n += 2) {
      var k = list[n], nb = list[n + 1], best = 0, ba = -1;
      for (var t = 0; t < nb.length; t++) { var v = buf[nb[t]], a = v >>> 24; if (a > ba) { ba = a; best = v; } }
      if (ba > (buf[k] >>> 24)) buf[k] = best;
    }
  }
  C.debugBuf = function () { return { buf: buf, lw: lw, lh: lh, G: G }; };
  C.draw = function (ctx) {
    if (!C.ready) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(canvas, 0, 0, lw, lh, 0, 0, lw * LR, lh * LR);
  };

  /* ある地点の霧の厚さ（m）— 村の明かりなど */
  C.fogAt = function (x, z, h, P) {
    var front = P.T - Wd.arrival(x, z), loc = front > 0 ? front * P.riseRate : 0;
    if (P.mist > 0) { var rd = Wd.riverDist(x, z); if (rd < 300) loc = Math.max(loc, P.mist * (1 - rd / 300)); }
    var top = Math.min(h + loc, P.L + 70);
    for (var t = 0; t < C.touches.length; t++) {
      var to = C.touches[t]; if (to.kind !== 'fog') continue;
      var age = P.T - to.t0, R = 260 + 140 * Math.min(age, 6), dx = x - to.x, dz = z - to.z;
      var bb = 150 * U.sstep(0, 1.6, age) * Math.exp(-(dx * dx + dz * dz) / (R * R) * 1.5);
      if (h + bb > top) top = h + bb;
    }
    return Math.max(0, top - h);
  };
})(window);
