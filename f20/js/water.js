/* 干潮と満潮 — 海の層（毎フレーム、低解像度の格子で計算して画面に重ねる）
   深さで透ける色・空の映り込み（波で揺れる）・寄せては返す波・波打ちぎわの泡・引いたあとの濡れた光り */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, T = TD.ter, SKY = TD.sky;
  var sstep = U.sstep, sqrt = Math.sqrt, exp = Math.exp;
  var R2D = 180 / Math.PI;
  var LIN = TD.LIN;

  /* ---------- 波の面の傾き（タイル状、段階的にぼかしたもの） ---------- */
  var NS = 64, NL = 7;
  function buildNormals(seed, comps, rms) {
    var r = U.rng(seed), mips = [], size = NS, i, j, c;
    var sx = new Float32Array(NS * NS), sz = new Float32Array(NS * NS);
    var cs = comps.map(function (k) { return { kx: k[0], kz: k[1], a: k[2], ph: r() * U.TAU }; });
    for (j = 0; j < NS; j++) for (i = 0; i < NS; i++) {
      var dx = 0, dz = 0;
      for (c = 0; c < cs.length; c++) {
        var q = cs[c], arg = U.TAU * (q.kx * i + q.kz * j) / NS + q.ph, co = Math.cos(arg) * q.a;
        dx += co * q.kx; dz += co * q.kz;
      }
      sx[j * NS + i] = dx; sz[j * NS + i] = dz;
    }
    var v = 0; for (i = 0; i < NS * NS; i++) v += sx[i] * sx[i] + sz[i] * sz[i];
    var k = rms / sqrt(v / (NS * NS)); for (i = 0; i < NS * NS; i++) { sx[i] *= k; sz[i] *= k; }
    mips.push({ n: NS, x: sx, z: sz });
    while (size > 1) {
      var n2 = size >> 1, px = mips[mips.length - 1], ox = new Float32Array(n2 * n2), oz = new Float32Array(n2 * n2);
      for (j = 0; j < n2; j++) for (i = 0; i < n2; i++) {
        var a = (j * 2) * size + i * 2;
        ox[j * n2 + i] = (px.x[a] + px.x[a + 1] + px.x[a + size] + px.x[a + size + 1]) * 0.25;
        oz[j * n2 + i] = (px.z[a] + px.z[a + 1] + px.z[a + size] + px.z[a + size + 1]) * 0.25;
      }
      mips.push({ n: n2, x: ox, z: oz }); size = n2;
    }
    /* それぞれの段で消えた細かさ（ざらつき） */
    for (var l = 0; l < mips.length; l++) {
      var m = mips[l], e = 0, ratio = NS / m.n;
      for (j = 0; j < NS; j++) for (i = 0; i < NS; i++) {
        var p = ((j / ratio) | 0) * m.n + ((i / ratio) | 0);
        var ex = sx[j * NS + i] - m.x[p], ez = sz[j * NS + i] - m.z[p];
        e += ex * ex + ez * ez;
      }
      m.rough = sqrt(e / (NS * NS));
    }
    return mips;
  }
  /* 岸へ向かう波（-z へ進む）と、細かいさざ波 */
  var WA = buildNormals(11, [[0, -3, 1.0], [1, -4, 0.75], [-1, -4, 0.6], [2, -5, 0.5], [-2, -6, 0.4], [1, -7, 0.32], [-3, -8, 0.28],
    [3, -9, 0.22], [-2, -11, 0.2], [4, -12, 0.15], [-5, -14, 0.12], [2, -16, 0.1], [-4, -19, 0.08], [6, -22, 0.06], [-7, -26, 0.05], [3, -30, 0.04]], 0.075);
  var WB = buildNormals(23, [[5, -3, 1.0], [-6, -4, 0.8], [7, 2, 0.5], [-3, -8, 0.6], [9, -5, 0.4], [-10, 3, 0.35], [4, 11, 0.3],
    [12, -7, 0.25], [-13, -9, 0.2], [15, 4, 0.16], [-6, 16, 0.14], [17, -12, 0.1], [-19, 6, 0.08]], 0.07);
  var SA = 22.0, SB = 1.6;      /* タイルの大きさ（m） */

  /* 泡の模様（レースのような網目：セル状ノイズの縁＋ところどころ厚い泡） */
  var FN = 128, FOAM = new Float32Array(FN * FN);
  (function () {
    var GC = 32, CS = FN / GC, px = new Float32Array(GC * GC), py = new Float32Array(GC * GC), fillv = new Float32Array(GC * GC);
    var rr = U.rng(5);
    for (var k = 0; k < GC * GC; k++) { px[k] = rr() * CS; py[k] = rr() * CS; fillv[k] = rr(); }
    for (var j = 0; j < FN; j++) for (var i = 0; i < FN; i++) {
      var ci = (i / CS) | 0, cj = (j / CS) | 0, f1 = 1e9, f2 = 1e9, id = 0;
      for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++) {
        var ca = (ci + a + GC) % GC, cb = (cj + b + GC) % GC, kk = cb * GC + ca;
        var qx = (ci + a) * CS + px[kk], qy = (cj + b) * CS + py[kk];
        var dx = i + 0.5 - qx, dy = j + 0.5 - qy, d = Math.sqrt(dx * dx + dy * dy);
        if (d < f1) { f2 = f1; f1 = d; id = kk; } else if (d < f2) f2 = d;
      }
      var lace = sstep(1.5, 0.15, f2 - f1);
      var fill = fillv[id] < 0.22 ? 0.75 * sstep(CS * 0.9, CS * 0.2, f1) : 0;
      var aa = U.TAU * i / FN, bb = U.TAU * j / FN;
      var den = 0.6 + 0.4 * U.sat(0.5 + U.pn(Math.cos(aa) * 2 + 7, Math.sin(aa) * 2 + Math.cos(bb) * 2 + Math.sin(bb)));
      FOAM[j * FN + i] = Math.max(lace * 0.95, fill) * den;
    }
  })();

  /* 表 */
  var FRES = new Float32Array(257);
  for (var fi = 0; fi <= 256; fi++) { var ci = fi / 256, f5 = 1 - ci; f5 = f5 * f5 * f5 * f5 * f5; FRES[fi] = 0.02 + 0.98 * f5; }
  /* 深さ（1/512 m 刻み）→ 透けぐあい・水の色（浅いと砂の色をおびた緑、深いと青緑） */
  var TRANS = new Float32Array(1025), BR = new Float32Array(1025), BG = new Float32Array(1025), BB = new Float32Array(1025);
  for (var ti = 0; ti <= 1024; ti++) {
    var dm = ti / 512, k1 = U.sat(dm / 1.1);
    TRANS[ti] = exp(-dm / 0.30);
    BR[ti] = 0.070 + (0.020 - 0.070) * k1; BG[ti] = 0.100 + (0.088 - 0.100) * k1; BB[ti] = 0.066 + (0.098 - 0.066) * k1;
  }
  var SQ = new Uint8Array(4097);           /* 直線 → sRGB */
  for (var si = 0; si <= 4096; si++) SQ[si] = Math.round(sqrt(si / 4096) * 255);
  var EXQ = new Float32Array(257);         /* exp(-q*q) を q*q*32 で引く */
  for (var ei = 0; ei <= 256; ei++) EXQ[ei] = exp(-ei / 32);

  var Wt = TD.water = {
    G: null, canvas: null, ctx: null, img: null, u32: null, frame: 0,
    init: function (G) {
      this.G = G;
      var bw = G.bw, bh = G.bh, N = G.N;
      this.canvas = U.makeCanvas(bw, bh); this.ctx = this.canvas.getContext('2d');
      this.img = this.ctx.createImageData(bw, bh);
      this.u32 = new Uint32Array(this.img.data.buffer);
      this.wet = new Float32Array(N);
      /* 水路の上では水が少し深く見える（砂の上の流れの光りを隠す） */
      var xd = this.xd = new Float32Array(N);
      for (var k = 0; k < N; k++) xd[k] = Math.min(0.3, 3.5 * (G.top[k] - G.tops[k]));
      this.re = new Float32Array(N); this.ra = new Uint8Array(N); this.ci = new Float32Array(N);
      this.rowLevA = new Uint8Array(bh); this.rowLevB = new Uint8Array(bh); this.rowBil = new Uint8Array(bh);
      this.rowFog = new Float32Array(bh); this.rowMaxTop = new Float32Array(bh); this.rowMinTop = new Float32Array(bh); this.rowClear = new Uint8Array(bh);
      this.shoreZ = new Float32Array(bw); this.shoreZs = new Float32Array(bw);
      this.colA = new Float32Array(bw);
      this.psi = new Float32Array(bw); this.colS = new Float32Array(bw); this.colUp = new Uint8Array(bw); this.colSea = new Uint8Array(bw);
      this.colCrest = new Float32Array(bw); this.colWave = new Float32Array(bw); this.colWk = new Float32Array(bw); this.colCk = new Float32Array(bw);
      /* もやの色（方位ごと、陸より上の 1.5°） */
      var wt = SKY.wtab;
      this.t32 = new Uint32Array(200 * 101);
      for (var q0 = 0; q0 < 200 * 101; q0++) this.t32[q0] = wt[q0 * 3] | (wt[q0 * 3 + 1] << 8) | (wt[q0 * 3 + 2] << 16);
      this.rxA = new Float32Array(NS); this.rzA = new Float32Array(NS); this.rxB = new Float32Array(NS); this.rzB = new Float32Array(NS);
      this.hzR = new Float32Array(101); this.hzG = new Float32Array(101); this.hzB = new Float32Array(101);
      for (var a0 = 0; a0 < 101; a0++) { var kh = (6 * 101 + a0) * 3; this.hzR[a0] = LIN[wt[kh]]; this.hzG[a0] = LIN[wt[kh + 1]]; this.hzB[a0] = LIN[wt[kh + 2]]; }
      for (var c = 0; c < bw; c++) { this.colA[c] = ((c + 0.5) / G.ws - cam.cx) / cam.f; this.shoreZ[c] = 12; this.shoreZs[c] = 12; }
      for (var r = 0; r < bh; r++) {
        var sy = G.rowSy[r], b = (sy - cam.cy) / cam.f;
        var dyv = -b * cam.cosp - cam.sinp, dzv = -b * cam.sinp + cam.cosp;
        var fp = Math.max(G.rowFx[r], G.rowFz[r] * 0.5);
        var lb = Math.log(fp / (SB / NS)) / Math.LN2, la = Math.log(fp / (SA / NS)) / Math.LN2;
        this.rowLevB[r] = lb < 0 ? 0 : lb > NL - 1 ? NL - 1 : lb | 0;
        this.rowLevA[r] = la < 0 ? 0 : la > NL - 1 ? NL - 1 : la | 0;
        this.rowBil[r] = la < -1 ? 1 : 0;
        var dist = G.rowT[r] * sqrt(1 + dyv * dyv);
        this.rowFog[r] = 1 - exp(-Math.min(dist, 1e5) / 1400);
        var mt = -99, mn = 99;
        for (var c2 = 0; c2 < bw; c2++) {
          var a = this.colA[c2], l = sqrt(a * a + dyv * dyv + dzv * dzv);
          var vy = dyv / l, i = r * bw + c2;
          this.ci[i] = -vy;
          this.re[i] = Math.asin(-vy) * R2D * 4;
          var ai = Math.atan2(a, dzv) * R2D + 50.5; this.ra[i] = ai < 0 ? 0 : ai > 100 ? 100 : ai | 0;
          if (G.tops[i] > mt) mt = G.tops[i];
          if (G.tops[i] < mn) mn = G.tops[i];
        }
        this.rowMaxTop[r] = mt; this.rowMinTop[r] = mn;
      }
    },

    /* L: 平均の潮位、tn: 0..1（満潮ほど大きい）, t: 時刻 */
    update: function (dt, L, tn, t) {
      var G = this.G, bw = G.bw, bh = G.bh, u32 = this.u32;
      var H = G.h, TOP = G.tops, X = G.x, XD = this.xd, RE = this.re, RA = this.ra, CI = this.ci, WET = this.wet;
      var tab = this.t32, hzR = this.hzR, hzG = this.hzG, hzB = this.hzB;
      var rxA = this.rxA, rzA = this.rzA, rxB = this.rxB, rzB = this.rzB;
      var c, r, i;
      this.frame = (this.frame + 1) | 0;
      var par = this.frame & 1;
      /* --- 岸の位置（前のフレームの結果をならす） --- */
      var sz = this.shoreZ, szs = this.shoreZs, w = 3, maxS = 0, minS = 1e9;
      for (c = 0; c < bw; c++) {
        var s = 0, n = 0;
        for (var k = c - w; k <= c + w; k++) { if (k < 0 || k >= bw) continue; s += Math.min(sz[k], 2000); n++; }
        szs[c] = s / n; if (szs[c] > maxS) maxS = szs[c]; if (szs[c] < minS) minS = szs[c];
      }
      /* --- 波の位相（列ごと） --- */
      var beach = sstep(0.78, 0.92, tn);
      var Tw = 5.2 + 1.0 * beach;
      var A = 0.024 + 0.075 * beach;                 /* 寄せ波の高さ */
      var runR = 6.5 - 5.4 * beach;                    /* はい上がる距離のめやす */
      var surf = 26 - 18 * beach;                      /* 砕ける帯の幅 */
      var crestW = 1.4 - 0.95 * beach;
      var faceW = crestW * 2.2;
      var psi = this.psi, colS = this.colS, colUp = this.colUp, colA = this.colA, colC = this.colCrest, colW = this.colWave, colWk = this.colWk, colCk = this.colCk;
      for (c = 0; c < bw; c++) {
        var xs = colA[c] * Math.min(szs[c], 600);
        var ph = t / Tw + xs / 38 + 0.25 * U.pn(xs / 18, t * 0.07);
        ph -= Math.floor(ph);
        psi[c] = ph;
        var S, zsC = szs[c];
        colW[c] = -1; colC[c] = -1;
        if (ph < 0.26) { S = Math.sin(ph / 0.26 * 1.5708); colUp[c] = 1; }
        else { var u = (ph - 0.26) / 0.74; S = (1 - u); S = S * S * (1 + 0.6 * u); colUp[c] = 0; }
        colS[c] = S;
        if (ph >= 0.55 && ph < 0.8) {
          /* うねりが近づく（まだ砕けていない） */
          var u1 = (ph - 0.55) / 0.25; colW[c] = zsC + surf * (1 - 0.5 * u1); colWk[c] = u1;
        } else if (ph >= 0.8) {
          /* 砕けて白い泡の帯が岸へ進む */
          var u2 = (ph - 0.8) / 0.2; colC[c] = zsC + surf * 0.5 * (1 - u2); colCk[c] = u2;
        }
      }
      var foamK = (0.3 + 0.6 * beach) * (0.6 + 0.4 * A / 0.1);
      /* 波のタイルの動き（岸へ寄せるうねり、斜めのさざ波） */
      var oAu = 1000 + t * 0.004, oAv = 1000 + t * 0.055;
      var oBu = 1000 - t * 0.21, oBv = 1000 + t * 0.13;
      var fu = 1000 + t * 0.05, fv = 1000 + t * 0.32;
      var dec = Math.exp(-dt / 2.6);
      var colSea = this.colSea;
      for (c = 0; c < bw; c++) { colSea[c] = 1; sz[c] = G.rowZ[bh - 1]; }
      var edgeD = 0.02 + 0.03 * beach;

      for (r = 0; r < bh; r++) {
        var z = G.rowZ[r], fog = this.rowFog[r];
        /* 沖の深い所は1行おきに交互に更新 */
        if (z > maxS + surf + 1 && L - this.rowMaxTop[r] > 0.3 && (r & 1) !== par) continue;
        /* 重いときは、波打ちぎわ以外の水も1行おき */
        if (this.interlace && (z > maxS + surf || z < minS - runR * 1.6) && (r & 1) !== par) continue;
        /* すっかり乾いていて濡れのこりもない行はそのまま */
        var dryRow = L + A < this.rowMinTop[r];
        if (dryRow && this.rowClear[r] === 1) continue;
        var anyWet = 0;
        var mA = WA[this.rowLevA[r]], mB = WB[this.rowLevB[r]], bil = this.rowBil[r];
        var nA = mA.n, nB = mB.n, xA = mA.x, zA = mA.z, xB = mB.x, zB = mB.z;
        var rough = sqrt(mA.rough * mA.rough + mB.rough * mB.rough);
        var elBias = rough * 2.0 * R2D * 4;
        var dark = 1 - 0.8 * rough;
        var invA = nA / SA, invB = nB / SB;
        var maskA = nA - 1, maskB = nB - 1;
        var vA = z * invA + oAv * nA, vB = z * invB + oBv * nB;
        var va0 = Math.floor(vA), fva = vA - va0, vb = (vB | 0) & maskB;
        var rowA0 = (va0 & maskA) * nA, rowA1 = ((va0 + 1) & maskA) * nA, rowB = vb * nB;
        /* この行の波の傾き（縦方向の補間をすませておく） */
        for (var q1 = 0; q1 < nA; q1++) { rxA[q1] = xA[rowA0 + q1] + (xA[rowA1 + q1] - xA[rowA0 + q1]) * fva; rzA[q1] = zA[rowA0 + q1] + (zA[rowA1 + q1] - zA[rowA0 + q1]) * fva; }
        var fvb = vB - Math.floor(vB), rowB1 = (((vB | 0) + 1) & maskB) * nB;
        for (var q2 = 0; q2 < nB; q2++) { rxB[q2] = xB[rowB + q2] + (xB[rowB1 + q2] - xB[rowB + q2]) * fvb; rzB[q2] = zB[rowB + q2] + (zB[rowB1 + q2] - zB[rowB + q2]) * fvb; }
        var bilB = this.rowLevB[r] === 0 && G.rowFx[r] < SB / NS * 0.6;
        var gzk = z > 3000 ? 0.5 : 1;
        var surfRow = z < maxS + surf;
        var fvz = z * 13 + fv, fz0 = Math.floor(fvz), ffz = fvz - fz0, fRow0 = (fz0 & 127) * 128, fRow1 = ((fz0 + 1) & 127) * 128;
        var fvz2 = z * 27 + fv * 1.7 + 40, fz2 = Math.floor(fvz2) & 127, fRow2 = fz2 * 128;
        for (c = 0; c < bw; c++) {
          i = r * bw + c;
          var top = TOP[i];
          /* 岸の検出 */
          if (colSea[c] === 1 && top >= L) { colSea[c] = 0; sz[c] = z; }
          /* 寄せ波 */
          var Lw = L, zs = szs[c];
          if (surfRow && z < zs + surf) {
            var dz = zs - z;
            if (dz <= runR * 0.7) Lw = L + A * colS[c];
            else if (dz < runR * 1.5) { var e1 = 1 - (dz - runR * 0.7) / (runR * 0.8); Lw = L + A * colS[c] * e1 * e1 * (3 - 2 * e1); }
          }
          var dL = Lw - top;
          if (dL <= 0) {
            /* 乾いている／水たまり：引いたあとの濡れた光り */
            var wv = WET[i];
            if (wv < 0.02) { u32[i] = 0; continue; }
            wv *= dec; WET[i] = wv; anyWet = 1;
            var ei0 = RE[i] + 1.5; if (ei0 > 199) ei0 = 199;
            var frw = FRES[(CI[i] * 256) | 0];
            var aw = wv * wv * (0.25 + 0.6 * frw);
            u32[i] = ((aw * 255) << 24) | tab[(ei0 | 0) * 101 + RA[i]];
            continue;
          }
          WET[i] = 1; anyWet = 1;
          var x = X[i];
          /* 波の傾き */
          var uA = x * invA + oAu * nA, gx, gz;
          if (bil === 1) {
            var ua0 = uA | 0, fua = uA - ua0, c0 = ua0 & maskA, c1 = (ua0 + 1) & maskA;
            gx = rxA[c0] + (rxA[c1] - rxA[c0]) * fua; gz = rzA[c0] + (rzA[c1] - rzA[c0]) * fua;
          } else {
            var ia = (uA | 0) & maskA;
            gx = rxA[ia]; gz = rzA[ia];
          }
          var uB = x * invB + oBu * nB;
          if (bilB) { var ub0 = uB | 0, fub = uB - ub0, d0 = ub0 & maskB, d1 = (ub0 + 1) & maskB; gx += rxB[d0] + (rxB[d1] - rxB[d0]) * fub; gz += rzB[d0] + (rzB[d1] - rzB[d0]) * fub; }
          else { var ib = (uB | 0) & maskB; gx += rxB[ib]; gz += rzB[ib]; }
          /* 浅い所は波が小さい */
          if (dL < 0.25) { var calm = 0.35 + 2.6 * dL; gx *= calm; gz *= calm; }
          /* 映り込み */
          var ci = CI[i] - gz * 0.8; if (ci < 0) ci = 0; else if (ci > 1) ci = 1;
          var fr = FRES[(ci * 256) | 0];
          var ei = RE[i] + elBias - gz * 2 * R2D * 4 * gzk;
          if (ei < 0) ei = 0; else if (ei > 199) ei = 199;
          var ai = RA[i] + ((gx * 2 * R2D) | 0); if (ai < 0) ai = 0; else if (ai > 100) ai = 100;
          var sv = tab[(ei | 0) * 101 + ai];
          var di = ((dL + XD[i]) * 512) | 0; if (di > 1024) di = 1024;
          var Tr = TRANS[di];
          var frd = fr * dark, om = (1 - fr) * (1 - Tr);
          var cr = LIN[sv & 255] * frd + BR[di] * om, cg = LIN[(sv >> 8) & 255] * frd + BG[di] * om, cb = LIN[sv >> 16] * frd + BB[di] * om;
          var al = 1 - (1 - fr) * Tr;
          /* 波打ちぎわ・砕ける波 */
          if (surfRow && z < zs + surf) {
            var dT = Lw - H[i], fo = 0;
            var fxu = x * 6.5 + fu, fx0 = fxu | 0, ffx = fxu - fx0, fa = fx0 & 127, fb = (fx0 + 1) & 127;
            var l0 = FOAM[fRow0 + fa] + (FOAM[fRow0 + fb] - FOAM[fRow0 + fa]) * ffx, l1 = FOAM[fRow1 + fa] + (FOAM[fRow1 + fb] - FOAM[fRow1 + fa]) * ffx;
            var lace = (l0 + (l1 - l0) * ffz) * (0.45 + 0.55 * FOAM[fRow2 + (((x * 14 + fu * 1.3 + 77) | 0) & 127)]);
            lace = lace * 1.35; if (lace > 1) lace = 1;
            /* はい上がる先の白いふち */
            if (dT < edgeD) fo += (1 - dT / edgeD) * (colUp[c] === 1 ? 0.95 : 0.4) * (0.5 + 0.5 * beach) * (0.35 + 0.65 * lace);
            var zw = colW[c];
            if (zw > 0) {
              /* 立ち上がった波の面（岸側）：光が透けて青緑に明るい。頭が白くくずれはじめる */
              var qf = (zw - z) / faceW, wk = colWk[c];
              if (qf > -0.3 && qf < 1) {
                var fw = qf > 0 ? qf * (1 - qf) * 4 : 0;
                fw *= fw * wk * (0.3 + 0.7 * beach) * (dL < 0.5 ? dL * 2 : 1);
                cr += 0.008 * fw; cg += 0.030 * fw; cb += 0.027 * fw;
                var cap = (qf < 0.15 ? 1 - Math.abs(qf - 0.0) / 0.3 : 0) * wk * wk * wk;
                if (cap > 0) fo += cap * 0.8 * lace * foamK;
              }
              /* 波の後ろ（沖側）は少し暗い */
              if (qf < 0 && qf > -1.6) { var bk = (1 + qf / 1.6) * 0.25 * wk; cr *= 1 - bk; cg *= 1 - bk; cb *= 1 - bk; }
            }
            /* 砕けた泡：波が岸に着くまで帯が進み、着いたあとは同じ形のまま薄れていく */
            var zb = zs + surf * 0.5, pp = psi[c];
            var trailV = z < zb + 1.5 ? (0.95 - 0.55 * U.sat((z - zs) / (zb - zs))) * (z > zb - 0.5 ? 1 - (z - zb + 0.5) / 2 : 1) : 0;
            if (pp >= 0.8) {
              var ck = (pp - 0.8) / 0.2, zc = zs + (zb - zs) * (1 - ck), q = (z - zc) / crestW;
              var front = 0;
              if (q < 0) { if (q > -2.2) front = EXQ[(q * q * 32) | 0] || 0; }
              else front = trailV;
              if (ck < 0.15) front *= ck / 0.15;
              fo += front * foamK * (0.2 + 0.8 * lace);
            } else if (pp < 0.55 && trailV > 0 && z > zs - 0.6) {
              var dcy = 1 - pp / 0.55; dcy *= dcy;
              fo += trailV * dcy * foamK * (0.2 + 0.8 * lace);
            }
            if (fo > 0) {
              if (fo > 0.95) fo = 0.95;
              cr = cr * (1 - fo) + 0.80 * fo; cg = cg * (1 - fo) + 0.77 * fo; cb = cb * (1 - fo) + 0.72 * fo;
              al = al * (1 - fo) + fo;
            }
          }
          /* もや */
          if (fog > 0.03) { var ra = RA[i]; cr += (hzR[ra] * al - cr) * fog; cg += (hzG[ra] * al - cg) * fog; cb += (hzB[ra] * al - cb) * fog; }
          if (al < 0.004) { u32[i] = 0; continue; }
          if (al > 1) al = 1;
          var ia2 = 4096 / al;
          var rr = cr * ia2, gg = cg * ia2, bb = cb * ia2;
          if (rr > 4096) rr = 4096; if (gg > 4096) gg = 4096; if (bb > 4096) bb = 4096;
          u32[i] = ((al * 255) << 24) | (SQ[bb | 0] << 16) | (SQ[gg | 0] << 8) | SQ[rr | 0];
        }
        this.rowClear[r] = dryRow && !anyWet ? 1 : 0;
      }
      var tp = performance.now();
      this.ctx.putImageData(this.img, 0, 0);
      this.putMs = performance.now() - tp;
    },
    draw: function (ctx) {
      var G = this.G;
      ctx.drawImage(this.canvas, 0, G.y0, V.W, G.bh / G.ws);
    }
  };
})(window);
