/* 砂丘 — 風と風紋
   ・風 = ぜんたいの風（base）＋ なぞってできた突風（gust）
   ・近くの地面（グリッド）に、風紋の「層」ごとの高さ（振幅）を育てる。層は向きごと（最大4つ）。
     ある向きの風が強く吹くと、その向きの層が育ち、ほかの向きの風紋は消えていく。
   ・compose：近くの画素に、風紋の凹凸・流れる砂のすじ・砂の手ざわりを入れて色をつける */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;
  var LUT = SD.tone.lut, LUTN = SD.tone.N - 1;
  var NL = 4, WT = 5.0;     /* 層の数、砂が動き出す風速[m/s] */

  /* 風紋の断面（非対称：風上側はゆるく長く、風下側は急で短い）の傾き表 */
  var SL_N = 1024, slopeLUT = new Float32Array(SL_N), SL_LV = 5, slopeMip = new Float32Array(SL_N * SL_LV);
  (function () {
    var z = new Float32Array(SL_N), stoss = 0.74;
    for (var i = 0; i < SL_N; i++) {
      var x = i / SL_N;
      z[i] = x < stoss ? x / stoss : 1 - (x - stoss) / (1 - stoss);
    }
    /* 角を少し丸める */
    var w = 14, zz = new Float32Array(SL_N);
    for (var j = 0; j < SL_N; j++) { var s = 0; for (var k = -w; k <= w; k++) s += z[(j + k + SL_N) & (SL_N - 1)]; zz[j] = s / (2 * w + 1); }
    /* 山の上がわずかにとがるように */
    for (var m = 0; m < SL_N; m++) { var v = zz[m]; zz[m] = v * v * (1.6 - 0.6 * v); }
    for (var n = 0; n < SL_N; n++) slopeLUT[n] = (zz[(n + 1) & (SL_N - 1)] - zz[(n + SL_N - 1) & (SL_N - 1)]) * SL_N / 2;
    /* 遠くの風紋用に、ぼかした表（画素の大きさに合わせて：ギザギザ防止） */
    for (var lv = 0; lv < SL_LV; lv++) {
      var src = slopeLUT, hw = Math.round(Math.sqrt(lv / 50) * SL_N * 0.75);
      for (var pass = 0; pass < 2; pass++) {
        var dst = new Float32Array(SL_N);
        if (hw < 1) dst.set(src);
        else for (var q = 0; q < SL_N; q++) { var sm = 0; for (var d = -hw; d <= hw; d++) sm += src[(q + d + SL_N) & (SL_N - 1)]; dst[q] = sm / (2 * hw + 1); }
        src = dst;
      }
      slopeMip.set(src, lv * SL_N);
    }
  })();

  var Rp = SD.rip = {
    /* グリッド */
    cs: 0.4, GW: 0, GH: 0, gx0: -40, gy0: -6, A: [], S: null, Vx: null, Vy: null,
    layers: [],
    lam: 0.15, Hr: 0.0105,
    /* 風 */
    baseX: 1, baseY: 0, baseS: 0, baseLayer: -1,
    gusts: [],
    warp: null, grainT: null, time: 0, acc: 0,

    init: function () {
      this.GW = Math.round(80 / this.cs); this.GH = Math.round(56 / this.cs);
      var n = this.GW * this.GH;
      this.A = []; this.layers = [];
      for (var l = 0; l < NL; l++) {
        this.A.push(new Float32Array(n));
        this.layers.push({ dx: 1, dy: 0, k: U.TAU / this.lam, psi: 0, on: false, mass: 0, act: 0 });
      }
      this.S = new Float32Array(n); this.Vx = new Float32Array(n); this.Vy = new Float32Array(n);
      var r = U.rng(4242);
      this.warp = U.noise2Table(256, [14, 29], r);
      this.grainT = U.noise2Table(256, [64, 128], r);
      this.streakT = U.noise2Table(256, [8, 16, 32], r);
      this.gusts = [];
    },

    /* 向き (dx,dy) の層をさがす／作る */
    layerFor: function (dx, dy) {
      var best = -1, bd = -2, empty = -1, light = -1, lm = 1e9;
      for (var l = 0; l < NL; l++) {
        var L = this.layers[l];
        if (!L.on || L.mass < 0.5) { if (empty < 0) empty = l; continue; }
        var d = L.dx * dx + L.dy * dy;
        if (d > bd) { bd = d; best = l; }
        if (L.mass < lm) { lm = L.mass; light = l; }
      }
      if (best >= 0 && bd > 0.92) return best;   /* 約23°以内 */
      if (empty >= 0) {
        var E = this.layers[empty];
        E.dx = dx; E.dy = dy; E.on = true; E.psi = Math.random() * 100;
        E.k = U.TAU / (this.lam * (0.9 + Math.random() * 0.2));
        this.A[empty].fill(0); E.mass = 0;
        return empty;
      }
      return bd > 0.5 ? best : light;
    },

    /* 突風（なぞった所から、その向きへ進む） */
    gust: function (x, y, dx, dy, strength) {
      var l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
      var G = { x: x, y: y, dx: dx, dy: dy, v: 2.4 + strength * 0.12, s: strength, r: 1.5, age: 0, life: 1.9, layer: this.layerFor(dx, dy) };
      this.gusts.push(G);
      if (this.gusts.length > 24) this.gusts.shift();
      return G;
    },

    /* その場の風（ベクトル）。突風の形は進む向きに細長い */
    windAt: function (x, y, out) {
      var wx = this.baseX * this.baseS, wy = this.baseY * this.baseS;
      for (var i = 0; i < this.gusts.length; i++) {
        var G = this.gusts[i], rx = x - G.x, ry = y - G.y;
        var al = rx * G.dx + ry * G.dy, ac = -rx * G.dy + ry * G.dx, r = G.r;
        var q = (al * al) / (r * r * 4) + (ac * ac) / (r * r);
        if (q > 6) continue;
        var env = U.sstep(0, 0.25, G.age) * (1 - U.sstep(G.life * 0.55, G.life, G.age));
        var s = G.s * env * Math.exp(-q);
        wx += G.dx * s; wy += G.dy * s;
      }
      out.x = wx; out.y = wy;
      return out;
    },

    update: function (dt) {
      this.time += dt;
      for (var i = this.gusts.length - 1; i >= 0; i--) {
        var G = this.gusts[i];
        G.age += dt; G.x += G.dx * G.v * dt; G.y += G.dy * G.v * dt; G.r += dt * 0.9;
        if (G.age > G.life) this.gusts.splice(i, 1);
      }
      /* 全体の風の層 */
      if (this.baseS > WT * 0.8) {
        if (this.baseLayer < 0 || (this.layers[this.baseLayer].dx * this.baseX + this.layers[this.baseLayer].dy * this.baseY) < 0.92)
          this.baseLayer = this.layerFor(this.baseX, this.baseY);
      }
      this.acc += dt;
      if (this.acc >= 1 / 15) { this.grow(this.acc); this.acc = 0; }
    },

    /* 風紋を育てる（15回/秒） */
    grow: function (dt) {
      var GW = this.GW, GH = this.GH, cs = this.cs, S = this.S, Vx = this.Vx, Vy = this.Vy;
      var n = GW * GH, gr = 0.065, er = 0.09;
      var bS = this.baseS, bx = this.baseX * bS, by = this.baseY * bS;
      var acts = [0, 0, 0, 0];
      /* まず全体の風 */
      var be = bS - WT;
      for (var k = 0; k < n; k++) { Vx[k] = bx; Vy[k] = by; }
      /* 突風を足す（範囲の中だけ） */
      var cl = [];
      for (var i = 0; i < this.gusts.length; i++) {
        var G = this.gusts[i], env = U.sstep(0, 0.25, G.age) * (1 - U.sstep(G.life * 0.55, G.life, G.age));
        if (env <= 0) continue;
        var R2 = G.r * 2.6, x0 = Math.floor((G.x - R2 - this.gx0) / cs), x1 = Math.ceil((G.x + R2 - this.gx0) / cs);
        var y0 = Math.floor((G.y - R2 - this.gy0) / cs), y1 = Math.ceil((G.y + R2 - this.gy0) / cs);
        if (x1 < 0 || y1 < 0 || x0 >= GW || y0 >= GH) continue;
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(GW - 1, x1); y1 = Math.min(GH - 1, y1);
        var r = G.r;
        for (var gy = y0; gy <= y1; gy++) {
          var wy0 = this.gy0 + (gy + 0.5) * cs - G.y;
          for (var gx = x0; gx <= x1; gx++) {
            var rx = this.gx0 + (gx + 0.5) * cs - G.x;
            var al = rx * G.dx + wy0 * G.dy, ac = -rx * G.dy + wy0 * G.dx;
            var q = (al * al) / (r * r * 4) + (ac * ac) / (r * r);
            if (q > 5) continue;
            var s = G.s * env * Math.exp(-q), id = gy * GW + gx;
            Vx[id] += G.dx * s; Vy[id] += G.dy * s;
            cl.push(id, i, s);
          }
        }
      }
      /* 全体の風で育つ層 */
      var A = this.A, bl = this.baseLayer;
      if (be > 0 && bl >= 0) {
        var Ab = A[bl], gb = 1 - Math.exp(-gr * be * dt), eb = Math.exp(-er * be * dt);
        for (var l = 0; l < NL; l++) {
          var Al = A[l];
          if (l === bl) for (var k2 = 0; k2 < n; k2++) Al[k2] += (1 - Al[k2]) * gb;
          else if (this.layers[l].on) for (var k3 = 0; k3 < n; k3++) Al[k3] *= eb;
        }
        acts[bl] = Math.max(acts[bl], be);
        void Ab;
      }
      /* 突風の所：いちばん強い突風の向きの層が育つ */
      for (var j = 0; j < cl.length; j += 3) {
        var id2 = cl[j], G2 = this.gusts[cl[j + 1]], vx = Vx[id2], vy = Vy[id2];
        var sp = Math.sqrt(vx * vx + vy * vy), e = sp - WT;
        if (e <= 0 || cl[j + 2] < bS * 0.6) continue;
        var lg = G2.layer;
        var gg = 1 - Math.exp(-gr * e * dt), ee = Math.exp(-er * e * dt);
        for (var l2 = 0; l2 < NL; l2++) {
          if (l2 === lg) A[l2][id2] += (1 - A[l2][id2]) * gg;
          else A[l2][id2] *= ee;
        }
        if (e > acts[lg]) acts[lg] = e;
      }
      /* 砂の動き（流れるすじ・砂粒用） */
      for (var k4 = 0; k4 < n; k4++) {
        var vx2 = Vx[k4], vy2 = Vy[k4], sp2 = Math.sqrt(vx2 * vx2 + vy2 * vy2);
        var target = U.sat((sp2 - WT) / 6);
        S[k4] += (target - S[k4]) * (target > S[k4] ? 0.6 : 0.25);
        if (sp2 > 0.01) { Vx[k4] = vx2 / sp2; Vy[k4] = vy2 / sp2; }
      }
      /* 層の量と、風紋の移動 */
      for (var l3 = 0; l3 < NL; l3++) {
        var L = this.layers[l3];
        if (!L.on) continue;
        var Al3 = A[l3], m = 0;
        for (var k5 = 0; k5 < n; k5 += 7) m += Al3[k5];
        L.mass = m * 7 * cs * cs;
        L.act = U.sat(acts[l3] / 6);
        L.psi += L.k * 0.028 * L.act * dt;
      }
    },

    /* 近くの地面に色をつける（風紋・流れる砂・手ざわり） */
    compose: function (R) {
      var Hi = R.Hi, Wi = R.Wi, u32 = R.u32, F = R.F;
      var pGx = R.pGx, pGy = R.pGy, pTh = R.pTh, pFog = R.pFog, pAv = R.pAv, pM = R.pM, pX = R.pX, pY = R.pY, pZ = R.pZ, pF = R.pF;
      var Lx = R.Lx, Ly = R.Ly, Lz = R.Lz, tanE = R.tanE, eUp = tanE > -0.05;
      var kR = R.alb[0] * R.sun[0], kG = R.alb[1] * R.sun[1], kB = R.alb[2] * R.sun[2];
      var aR = R.alb[0] * R.amb[0], aG = R.alb[1] * R.amb[1], aB = R.alb[2] * R.amb[2];
      var bnc = 0.10 * U.sat(Lz * 3), ex = R.ex, FL = R.fogLUT, fK = R.fogK, kax = -R.ka * R.lhx, kay = -R.ka * R.lhy;
      var GW = this.GW, GH = this.GH, gx0 = this.gx0, gy0 = this.gy0, ics = 1 / this.cs, S = this.S, Vx = this.Vx, Vy = this.Vy;
      var warp = this.warp, grainT = this.grainT, streakT = this.streakT, t = this.time;
      /* 動いている層だけ */
      var act = [], Hr = this.Hr, il2 = 1 / (this.lam * this.lam);
      for (var l = 0; l < NL; l++) if (this.layers[l].on && this.layers[l].mass > 0.02) act.push(l);
      var nA = act.length;
      var Ld = [], Lk = [], Lp = [], LA = [], La = new Float32Array(4), Lb = new Float32Array(4);
      for (var a = 0; a < nA; a++) { var Ly_ = this.layers[act[a]]; Ld.push(Ly_.dx, Ly_.dy); Lk.push(Ly_.k); Lp.push(Ly_.psi); LA.push(this.A[act[a]]); }
      /* 空中の砂（すじ）の色：日なたの砂を少し明るく */
      var vR = kR * 0.55 + aR * 1.2, vG = kG * 0.55 + aG * 1.2, vB = kB * 0.55 + aB * 1.2;
      var hasVeil = this.veilOn;
      for (var c = 0; c < Wi; c++) {
        var top = R.ripTop[c];
        if (top >= Hi) continue;
        var col0 = c * Hi, rl = R.cRl[c], fdx = R.cDx[c] / rl, fdy = R.cDy[c] / rl, latK = rl / F;
        for (var a2 = 0; a2 < nA; a2++) { La[a2] = Ld[a2 * 2] * fdx + Ld[a2 * 2 + 1] * fdy; Lb[a2] = -Ld[a2 * 2] * fdy + Ld[a2 * 2 + 1] * fdx; }
        var hR = R.hzR[c], hG = R.hzG[c], hB = R.hzB[c];
        for (var row = Hi - 1; row >= top; row--) {
          var id = col0 + row, x = pX[id], y = pY[id], gx = pGx[id], gy = pGy[id], m = pM[id];
          var foot = pF[id], lat = pZ[id] * latK;
          /* 稜線のふち（傾きが急に変わる所）には風紋をのせない */
          var s2p = gx * gx + gy * gy;
          if (s2p > 0.07) m *= s2p > 0.18 ? 0 : (0.18 - s2p) * 9.09;
          /* グリッド */
          var fxg = (x - gx0) * ics - 0.5, fyg = (y - gy0) * ics - 0.5;
          var sv = 0, vdx = 0, vdy = 0, av = pAv[id];
          if (fxg >= 0 && fyg >= 0 && fxg < GW - 1 && fyg < GH - 1) {
            var ix = fxg | 0, iy = fyg | 0, ffx = fxg - ix, ffy = fyg - iy, gi = iy * GW + ix;
            var w00 = (1 - ffx) * (1 - ffy), w01 = ffx * (1 - ffy), w10 = (1 - ffx) * ffy, w11 = ffx * ffy;
            if (m > 0.01 && nA > 0) {
              /* 風紋のうねり */
              var wxf = x * 9, wyf = y * 9, wi = wxf | 0, wj = wyf | 0;
              if (wxf < 0) wi--; if (wyf < 0) wj--;
              var wfx = wxf - wi, wfy = wyf - wj; wi &= 255; wj &= 255;
              var wi1 = (wi + 1) & 255, wj1 = (wj + 1) & 255;
              var wa = warp[wj * 256 + wi], wb = warp[wj * 256 + wi1], wc = warp[wj1 * 256 + wi], wd = warp[wj1 * 256 + wi1];
              var wv = wa + (wb - wa) * wfx + (wc - wa) * wfy + (wa - wb - wc + wd) * wfx * wfy;
              /* もう少し大きなうねりと、ところどころ弱い所（風紋がとぎれる・分かれる） */
              var w2x = x * 2.3 + 37.7, w2y = y * 2.3 + 11.3, w2i = Math.floor(w2x), w2j = Math.floor(w2y);
              var w2fx = w2x - w2i, w2fy = w2y - w2j; w2i &= 255; w2j &= 255;
              var wp = warp[w2j * 256 + w2i], wq = warp[w2j * 256 + ((w2i + 1) & 255)], wr = warp[((w2j + 1) & 255) * 256 + w2i], ws = warp[((w2j + 1) & 255) * 256 + ((w2i + 1) & 255)];
              var wv2 = wp + (wq - wp) * w2fx + (wr - wp) * w2fy + (wp - wq - wr + ws) * w2fx * w2fy;
              var patch = 0.62 + 0.75 * wv2; patch = patch < 0.12 ? 0.12 : patch > 1 ? 1 : patch;
              var gi2b = ((wj + 97) & 255) * 256 + ((wi + 53) & 255), defect = warp[gi2b];
              var sx = 0, sy = 0;
              for (var a3 = 0; a3 < nA; a3++) {
                var Aa = LA[a3], amp = Aa[gi] * w00 + Aa[gi + 1] * w01 + Aa[gi + GW] * w10 + Aa[gi + GW + 1] * w11;
                if (amp < 0.004) continue;
                var pa = La[a3] * foot, pb = Lb[a3] * lat, q2 = (pa * pa + pb * pb) * il2;
                if (q2 > 0.1) continue;
                var vis = q2 < 0.016 ? 1 : (0.1 - q2) * 11.9;
                var dxl = Ld[a3 * 2], dyl = Ld[a3 * 2 + 1], k = Lk[a3];
                var al0 = x * dxl + y * dyl;
                var ph = al0 * k * (1 + 0.07 * wv2) - Lp[a3] + wv * (4.6 + a3 * 0.7) + wv2 * 9.0;
                var pi = (ph * 162.97466) | 0; /* 1024/(2π) */
                var dfa = 1 - 0.75 * (defect > 0.25 ? (defect - 0.25) * 3 : 0); if (dfa < 0.15) dfa = 0.15;
                var sl = slopeMip[(((q2 * 50) | 0) << 10) | (pi & 1023)] * amp * vis * Hr * k * 0.15915494 * patch * dfa;
                sx += sl * dxl; sy += sl * dyl;
              }
              gx += sx * m; gy += sy * m;
            }
            sv = S[gi] * w00 + S[gi + 1] * w01 + S[gi + GW] * w10 + S[gi + GW + 1] * w11;
            if (sv > 0.02) { vdx = Vx[gi]; vdy = Vy[gi]; }
          }
          /* 砂の手ざわり（ごく近くだけ） */
          if (foot < 0.05) {
            var gxx = x * 40, gyy = y * 40, gi2 = (gxx | 0) & 255, gj2 = (gyy | 0) & 255;
            av *= 1 + grainT[gj2 * 256 + gi2] * 0.09 * (1 - foot * 20);
          }
          var inv = 1 / Math.sqrt(1 + gx * gx + gy * gy);
          var ndl = (Lz - gx * Lx - gy * Ly) * inv, dir = 0;
          /* 光の境目（稜線のふち）は、左右の画素となかばまぜてギザギザを消す */
          if (c > 0 && c < Wi - 1) {
            var bgx = pGx[id], bgy = pGy[id], iL = id - Hi, iR = id + Hi;
            var lgx = pGx[iL], lgy = pGy[iL], rgx = pGx[iR], rgy = pGy[iR];
            var e1 = (bgx - lgx) * (bgx - lgx) + (bgy - lgy) * (bgy - lgy), e2 = (bgx - rgx) * (bgx - rgx) + (bgy - rgy) * (bgy - rgy);
            if ((e1 > 0.04 || e2 > 0.04) && pZ[iL] < 1e8 && pZ[iR] < 1e8) {
              var nL = (Lz - lgx * Lx - lgy * Ly) / Math.sqrt(1 + lgx * lgx + lgy * lgy), nR = (Lz - rgx * Lx - rgy * Ly) / Math.sqrt(1 + rgx * rgx + rgy * rgy);
              ndl = ndl * 0.5 + (nL + nR) * 0.25;
            }
          }
          if (ndl > 0 && eUp) {
            var th = pTh[id], dth = row < Hi - 1 ? th - pTh[id + 1] : 0; if (dth < 0) dth = -dth;
            var q = (th - tanE) / (0.006 + dth * 0.85);
            dir = q <= -1 ? ndl : q >= 1 ? 0 : ndl * (0.5 - q * (0.75 - 0.25 * q * q));
          }
          var bo = bnc * ((1.15 - inv) * 2.2 + 0.35), sky = 0.5 + (0.5 + gx * kax + gy * kay) * inv, fog = FL[(pFog[id] * fK) | 0];
          var r = av * (kR * (dir + bo) + aR * sky), gg = av * (kG * (dir + bo) + aG * sky), b = av * (kB * (dir + bo) + aB * sky);
          /* 地面を流れる砂のすじ */
          if (sv > 0.02 && hasVeil) {
            var al = x * vdx + y * vdy, ac = -x * vdy + y * vdx;
            var su = al * 4.5 - t * 30, svv = ac * 28;
            var si = Math.floor(su), sj = Math.floor(svv), sfx = su - si, sfy = svv - sj;
            si &= 255; sj &= 255;
            var s00 = streakT[sj * 256 + si], s01 = streakT[sj * 256 + ((si + 1) & 255)], s10 = streakT[((sj + 1) & 255) * 256 + si], s11 = streakT[((sj + 1) & 255) * 256 + ((si + 1) & 255)];
            var sn = s00 + (s01 - s00) * sfx + (s10 - s00) * sfy + (s00 - s01 - s10 + s11) * sfx * sfy;
            /* 画素が大きい所（遠く・ななめ）では、すじの細かさをならす */
            var det = 1.3 - lat * 28 - foot * 4.5; det = det < 0 ? 0 : det > 1 ? 1 : det;
            var vv = sn * 2.2 * det + 0.25 + sv * 0.5; vv = vv < 0 ? 0 : vv > 1 ? 1 : vv;
            vv *= sv * 0.55;
            r += (vR - r) * vv; gg += (vG - gg) * vv; b += (vB - b) * vv;
          }
          r = (r + (hR - r) * fog) * ex; gg = (gg + (hG - gg) * fog) * ex; b = (b + (hB - b) * fog) * ex;
          u32[row * Wi + c] = 0xff000000 | (LUT[b < LUTN ? b | 0 : LUTN] << 16) | (LUT[gg < LUTN ? gg | 0 : LUTN] << 8) | LUT[r < LUTN ? r | 0 : LUTN];
        }
      }
    },
    veilOn: true,

    /* 砂の動きの強さ（その場所） */
    saltAt: function (x, y) {
      var fx = (x - this.gx0) / this.cs, fy = (y - this.gy0) / this.cs;
      if (fx < 0 || fy < 0 || fx >= this.GW || fy >= this.GH) return U.sat((this.baseS - WT) / 6);
      return this.S[(fy | 0) * this.GW + (fx | 0)];
    },
    WT: WT
  };
})(window);
