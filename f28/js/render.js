/* 砂丘 — 地形の描画
   画面の列ごとに、手前から奥へ高さ関数をたどる（高さ場の列描画）。
   1) geomColumn : 形だけを画素ごとに覚える（奥行き・傾き・影の地平・かすみ）… 砂丘が動くときだけ少しずつ
   2) lightPass  : 今の太陽と空で、遠くの画素に色をつける                       … 毎フレーム（半分ずつ）
   3) compose    : 近くの地面は風紋・流れる砂・砂粒の手ざわりもいっしょに         … 毎フレーム
   低い解像度の ImageData に描き、画面いっぱいに拡大する。 */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;
  var LUT = SD.tone.lut, LUTN = SD.tone.N - 1;

  var SGC = 4, SR = 0.05, LOGSR = Math.log(1 + SR), EMAX = 16, FOGN = 1024;

  var R = SD.render = {
    Wi: 0, Hi: 0, F: 1, hy: 0, yaw: 0, camH: 1.6, cx: 0, cy: 0, ch: 0,
    z0: 0.7, zFar: 2600, zRip: 40,
    fx: 0, fy: 1, rx: 1, ry: 0,
    canvas: null, cctx: null, img: null, u32: null,
    geomCur: 0, geomOrder: null, geomDone: false, lightPhase: 0,
    SGW: 0, SGL: 0, tanH: null, sgCur: 0, sgOrder: null,
    Lx: 0, Ly: 1, Lz: 0.2, tanE: 0.2, lhx: 0, lhy: 1, sun: [1, 1, 1], amb: [0.3, 0.3, 0.4],
    alb: [0.72, 0.37, 0.155], fogD: 1 / 2200, ex: 1024, time: 0,

    setup: function (Wi, Hi, opt) {
      this.Wi = Wi; this.Hi = Hi;
      var n = Wi * Hi;
      /* 長い辺で画角を決める。細長い縦画面でも、横の画角は 24° 以上（太陽と稜線が入るように） */
      this.F = Math.min(Math.max(Wi, Hi) * 0.5 / Math.tan(opt.halfFov), Wi * 0.5 / Math.tan(24 * U.DEG));
      this.hy = Hi * opt.horizon;
      this.yaw = opt.yaw;
      this.fx = Math.sin(this.yaw); this.fy = Math.cos(this.yaw);
      this.rx = Math.cos(this.yaw); this.ry = -Math.sin(this.yaw);
      this.canvas = U.makeCanvas(Wi, Hi);
      this.cctx = this.canvas.getContext('2d');
      this.img = this.cctx.createImageData(Wi, Hi);
      this.u32 = new Uint32Array(this.img.data.buffer);
      var F32 = Float32Array;
      this.pZ = new F32(n); this.pGx = new F32(n); this.pGy = new F32(n); this.pTh = new F32(n);
      this.pFog = new F32(n); this.pAv = new F32(n); this.pM = new F32(n);
      this.pX = new F32(n); this.pY = new F32(n); this.pF = new F32(n);
      this.cDx = new F32(Wi); this.cDy = new F32(Wi); this.cRl = new F32(Wi);
      this.hzR = new F32(Wi); this.hzG = new F32(Wi); this.hzB = new F32(Wi);
      this.cZmax = new F32(Wi); this.ripTop = new Int32Array(Wi); this.tTop = new Int32Array(Wi);
      this.eCnt = new Int32Array(Wi); this.eRow = new Int32Array(Wi * EMAX); this.eCov = new F32(Wi * EMAX);
      this.eGx = new F32(Wi * EMAX); this.eGy = new F32(Wi * EMAX); this.eTh = new F32(Wi * EMAX);
      this.eFog = new F32(Wi * EMAX); this.eAv = new F32(Wi * EMAX); this.eSky = new Uint8Array(Wi * EMAX);
      for (var c = 0; c < Wi; c++) {
        var xc = (c + 0.5 - Wi * 0.5) / this.F;
        this.cDx[c] = this.fx + this.rx * xc; this.cDy[c] = this.fy + this.ry * xc;
        this.cRl[c] = Math.sqrt(1 + xc * xc);
        this.cZmax[c] = this.zFar; this.ripTop[c] = Hi; this.tTop[c] = Hi;
      }
      this.geomOrder = bitrevOrder(Wi); this.geomCur = 0; this.geomDone = false;
      this.SGW = Math.ceil(Wi / SGC) + 1;
      this.SGL = Math.ceil(Math.log(this.zFar / this.z0) / LOGSR) + 2;
      this.tanH = new F32(this.SGW * this.SGL);
      this.sgOrder = bitrevOrder(this.SGW * this.SGL); this.sgCur = 0;
    },

    setCam: function (camH) {
      this.camH = camH;
      this.ch = SD.terrain.height(this.cx, this.cy, 0) + camH;
    },

    setLight: function (sky, fogD) {
      this.Lx = sky.Lx; this.Ly = sky.Ly; this.Lz = sky.Lz;
      var chh = Math.sqrt(sky.Lx * sky.Lx + sky.Ly * sky.Ly) || 1;
      this.tanE = sky.Lz / chh; this.lhx = sky.Lx / chh; this.lhy = sky.Ly / chh;
      this.sun = sky.sun; this.amb = sky.amb; this.fogD = fogD;
      /* 空の明るさは太陽の方ほど強い（日が沈んだ後も、西を向いた斜面と風紋がうっすら見える） */
      this.ka = 0.3 + 0.55 * U.sat((0.05 - sky.Lz) / 0.1);
      /* かすみ：見る距離 → かすみの濃さ の表（砂けむりで濃さが変わっても、形を作りなおさなくてよい） */
      var FL = this.fogLUT || (this.fogLUT = new Float32Array(FOGN + 1)), dMax = this.zFar * 1.3, z0f = this.zFar * 0.55, z1f = this.zFar * 0.97;
      this.fogK = FOGN / dMax;
      for (var i = 0; i <= FOGN; i++) {
        var d = i / this.fogK, fg = 1 - Math.exp(-d * fogD);
        if (d > z0f) { var tf = (d - z0f) / (z1f - z0f); tf = tf > 1 ? 1 : tf * tf * (3 - 2 * tf); fg += (1 - fg) * tf; }
        FL[i] = fg;
      }
      this.ex = sky.expo * SD.tone.S;
      var out = [0, 0, 0];
      for (var c = 0; c < this.Wi; c++) {
        var xc = (c + 0.5 - this.Wi * 0.5) / this.F;
        sky.col(U.wrap(this.yaw + Math.atan(xc) - sky.az), 0.5, out);
        this.hzR[c] = out[0]; this.hzG[c] = out[1]; this.hzB[c] = out[2];
      }
    },

    /* ---------- 影の表（太陽の方向の地平の tan） ---------- */
    sgCell: function (k) {
      var T = SD.terrain, cg = k % this.SGW, lv = (k / this.SGW) | 0;
      var c = Math.min(this.Wi - 1, cg * SGC), z = this.z0 * Math.exp(lv * LOGSR);
      if (z > this.cZmax[c] * 1.1 + 5) { this.tanH[k] = -1; return; }
      var x = this.cx + this.cDx[c] * z, y = this.cy + this.cDy[c] * z;
      var h0 = T.heightOnly(x, y) + 0.3, lx = this.lhx, ly = this.lhy, Hm = T.Hmax + 2;
      var s = 1.2, best = -1, bs = 0, n = 0;
      while (s < 2600 && n < 90) {
        var t = (T.heightOnly(x + lx * s, y + ly * s) - h0) / s;
        if (t > best) { best = t; bs = s; }
        if ((Hm - h0) / s < best) break;
        s = s * 1.09 + 0.6; n++;
      }
      if (bs > 0) {
        var a = Math.max(0.5, bs / 1.09 - 1), b = bs * 1.09 + 0.6;
        for (var it = 0; it < 10; it++) {
          var m1 = a + (b - a) * 0.382, m2 = a + (b - a) * 0.618;
          var t1 = (T.heightOnly(x + lx * m1, y + ly * m1) - h0) / m1;
          var t2 = (T.heightOnly(x + lx * m2, y + ly * m2) - h0) / m2;
          if (t1 > best) best = t1;
          if (t2 > best) best = t2;
          if (t1 < t2) a = m1; else b = m2;
        }
      }
      this.tanH[k] = best;
    },
    sgStep: function (budgetMs) {
      var t0 = g.performance.now(), N = this.SGW * this.SGL, cnt = 0;
      while (cnt < N) {
        this.sgCell(this.sgOrder[this.sgCur]);
        if (++this.sgCur >= N) this.sgCur = 0;
        if ((++cnt & 31) === 0 && g.performance.now() - t0 > budgetMs) break;
      }
    },
    sgAll: function () { var N = this.SGW * this.SGL; for (var k = 0; k < N; k++) this.sgCell(k); this.sgCur = 0; },

    /* ---------- 地形の列 ---------- */
    geomStep: function (budgetMs) {
      var t0 = g.performance.now(), cnt = 0, Wi = this.Wi;
      while (cnt < Wi) {
        this.geomColumn(this.geomOrder[this.geomCur]);
        if (++this.geomCur >= Wi) { this.geomCur = 0; this.geomDone = true; }
        if ((++cnt & 3) === 0 && g.performance.now() - t0 > budgetMs) break;
      }
      return cnt;
    },
    geomAll: function () { for (var c = 0; c < this.Wi; c++) this.geomColumn(c); this.geomDone = true; },

    geomColumn: function (c) {
      var T = SD.terrain, Hi = this.Hi, F = this.F, hy = this.hy, ch = this.ch;
      var dx = this.cDx[c], dy = this.cDy[c], rl = this.cRl[c], cx = this.cx, cy = this.cy;
      var col0 = c * Hi;
      var pZ = this.pZ, pGx = this.pGx, pGy = this.pGy, pTh = this.pTh, pFog = this.pFog, pAv = this.pAv, pM = this.pM;
      var pX = this.pX, pY = this.pY, pF = this.pF;
      var tanH = this.tanH, SGW = this.SGW, SGL = this.SGL, cgF = c / SGC, cg0 = Math.min(SGW - 2, cgF | 0), cgf = cgF - cg0;
      var invLog = 1 / LOGSR, z0 = this.z0, zRip = this.zRip, zFar = this.zFar, zLod = 260;
      var Hm = T.Hmax + 2.2, slopeK = 0.8 * rl;
      var e0 = c * EMAX, eN = 0, eRow = this.eRow, eCov = this.eCov, eGx = this.eGx, eGy = this.eGy, eTh = this.eTh, eFog = this.eFog, eAv = this.eAv, eSky = this.eSky;
      var ytop = Hi, pend = -1, pendCov = 0, ripTop = Hi, lastEnd = -1;
      var qGx = 0, qGy = 0, qTh = 0, qFog = 0, qAv = 0; /* なかば塗った行の手前の面 */

      function mk() { return { y: 0, z: 0, x: 0, w: 0, gx: 0, gy: 0, th: 0, fog: 0, av: 0, m: 0, sl: 0, dn: 0, ok: false }; }
      var A = mk(), B = mk(), M = mk(), P = mk();
      /* サンプル S に、形の値を入れる */
      function attr(S, x, y, z, h, gx, gy, sl, dn) {
        S.x = x; S.w = y; S.z = z; S.y = hy + (ch - h) * F / z; S.gx = gx; S.gy = gy; S.sl = sl; S.dn = dn; S.ok = false;
      }
      function ensure(S) {
        if (S.ok) return;
        S.ok = true;
        var z = S.z, gx = S.gx, gy = S.gy, sl = S.sl, dn = S.dn;
        if (z > 600) { var damp = 1 - 0.65 * (z > 2000 ? 1 : (z - 600) / 1400); gx *= damp; gy *= damp; S.gx = gx; S.gy = gy; }
        var lv = Math.log(z / z0) * invLog, l0 = lv | 0;
        if (l0 > SGL - 2) l0 = SGL - 2;
        var lf = lv - l0; if (lf > 1) lf = 1;
        var k0 = l0 * SGW + cg0;
        var t00 = tanH[k0], t01 = tanH[k0 + 1], t10 = tanH[k0 + SGW], t11 = tanH[k0 + SGW + 1];
        S.th = (t00 + (t01 - t00) * cgf) * (1 - lf) + (t10 + (t11 - t10) * cgf) * lf;
        S.fog = z * rl;   /* 見る距離（かすみは光の時に表から） */
        S.av = 0.93 + 0.09 * (dn > 16 ? 1 : dn * 0.0625);
        var s2 = gx * gx + gy * gy;
        S.m = (1 - sl) * (s2 < 0.07 ? 1 : s2 > 0.18 ? 0 : (0.18 - s2) * 9.09);
      }
      function sample(S, z, lod) {
        var x = cx + dx * z, y = cy + dy * z, h = T.height(x, y, lod);
        attr(S, x, y, z, h, T.gx, T.gy, T.slip, T.dune);
        return S;
      }
      function addEdge(row, cov, sky) {
        if (eN >= EMAX) return;
        var k = e0 + eN++;
        eRow[k] = row; eCov[k] = cov; eGx[k] = qGx; eGy[k] = qGy; eTh[k] = qTh; eFog[k] = qFog; eAv[k] = qAv; eSky[k] = sky;
      }
      /* 区間 a→b を、今の上端 ytop から b の高さまで塗る（形の値を補間） */
      function fill(A, B) {
        ensure(A); ensure(B);
        var bY = B.y, aY = A.y, span = aY - bY, invSpan = span > 1e-6 ? 1 / span : 0;
        var near = A.z < zRip, foot = 0;
        if (near) { var ddx = B.x - A.x, ddy = B.w - A.w; foot = Math.sqrt(ddx * ddx + ddy * ddy) * invSpan; if (foot > 50) foot = 50; }
        var qRow = Math.floor(bY);
        if (pend >= 0 && qRow === pend) { pendCov = pend + 1 - bY; ytop = bY; lastEnd = B.z; return; }
        var rowHi;
        /* 同じ面が続いているなら、ふちではない（まぜなくてよい） */
        if (pend >= 0) { if (A.z !== lastEnd) addEdge(pend, pendCov, 0); rowHi = pend; }
        else rowHi = Math.ceil(ytop) - 1;
        var rowLo = bY === qRow ? qRow : qRow + 1;
        if (rowHi > Hi - 1) rowHi = Hi - 1;
        if (rowLo < 0) rowLo = 0;
        for (var row = rowHi; row >= rowLo; row--) {
          var t = (aY - (row + 0.5)) * invSpan; t = t < 0 ? 0 : t > 1 ? 1 : t;
          var id = col0 + row, zz = A.z + (B.z - A.z) * t;
          pZ[id] = zz;
          pGx[id] = A.gx + (B.gx - A.gx) * t; pGy[id] = A.gy + (B.gy - A.gy) * t;
          pTh[id] = A.th + (B.th - A.th) * t; pFog[id] = A.fog + (B.fog - A.fog) * t; pAv[id] = A.av + (B.av - A.av) * t;
          if (near) {
            pX[id] = A.x + (B.x - A.x) * t; pY[id] = A.w + (B.w - A.w) * t;
            pM[id] = A.m + (B.m - A.m) * t; pF[id] = foot;
            if (zz < zRip && row < ripTop) ripTop = row;
          }
        }
        if (bY === qRow || qRow < 0) { pend = -1; pendCov = 0; }
        else {
          pend = qRow; pendCov = qRow + 1 - bY;
          qGx = B.gx; qGy = B.gy; qTh = B.th; qFog = B.fog; qAv = B.av;
          var ip = col0 + qRow;
          pZ[ip] = B.z; pGx[ip] = B.gx; pGy[ip] = B.gy; pTh[ip] = B.th; pFog[ip] = B.fog; pAv[ip] = B.av;
          if (near) { pX[ip] = B.x; pY[ip] = B.w; pM[ip] = B.m; pF[ip] = foot; }
        }
        ytop = bY; lastEnd = B.z;
      }
      /* すべり面と風上斜面のさかい（光が急に変わる）をまたぐ時は、間をくわしく */
      function seg(A, B, d) {
        if (d < 5 && (A.sl - B.sl > 0.5 || B.sl - A.sl > 0.5) && A.y - B.y > 0.12) {
          var Mm = d === 0 ? M : mk();
          sample(Mm, (A.z + B.z) * 0.5, A.z > zLod ? 1 : 0);
          if (Mm.y < ytop) { seg(A, Mm, d + 1); seg(Mm, B, d + 1); }
          else if (B.y < ytop) seg(Mm, B, d + 1);
          return;
        }
        if (B.y < ytop) fill(A, B);
      }

      function copyS(D, S) { for (var key in S) D[key] = S[key]; }
      /* zA..zB で一番高く見える所（黄金分割の探索） */
      function peak(zA, zB) {
        var lo = zA, hi2 = zB;
        for (var it = 0; it < 9; it++) {
          var m1 = lo + (hi2 - lo) * 0.382, m2 = lo + (hi2 - lo) * 0.618;
          var y1 = (ch - T.heightOnly(cx + dx * m1, cy + dy * m1)) / m1;
          var y2 = (ch - T.heightOnly(cx + dx * m2, cy + dy * m2)) / m2;
          if (y1 < y2) hi2 = m2; else lo = m1;
        }
        return (lo + hi2) * 0.5;
      }
      var z = z0, zo = z0;
      sample(A, z, 0);
      var aVis = false;
      while (true) {
        var rate = z < 6 ? 0.022 - z * 0.002 : 0.010 + z * 0.00002; if (rate > 0.03) rate = 0.03;
        var zn = z * (1 + rate);
        if (!aVis) {
          var m = A.y - ytop;
          if (m > 2) {
            var hA = ch - (A.y - hy) * z / F;
            var up = slopeK + ((ch - hA) > 0 ? (ch - hA) / z : 0);
            var dzs = m * z / (F * up) * 0.85;
            if (z + dzs > zn) zn = z + dzs;
          }
        }
        if (zn > zFar) break;
        sample(B, zn, zn > zLod ? 1 : 0);
        if (B.y < ytop) {
          /* a で上り、b で下り → 間に稜線がある（奥の砂丘が稜線の上に見えている時） */
          var sa = A.gx * dx + A.gy * dy, sb = B.gx * dx + B.gy * dy;
          if (aVis && sa > 0.03 && sb < -0.01) {
            var zp2 = peak(z, zn), lodq = zp2 > zLod ? 1 : 0;
            var hq = T.height(cx + dx * zp2, cy + dy * zp2, lodq), yq = hy + (ch - hq) * F / zp2;
            if (yq < ytop - 0.02 && yq < B.y) {
              var zq2 = zp2 * 0.996;
              T.height(cx + dx * zq2, cy + dy * zq2, lodq);
              attr(P, cx + dx * zp2, cy + dy * zp2, zp2, hq, T.gx, T.gy, T.slip, T.dune);
              seg(A, P, 1);
              /* 稜線の上に見える奥の面は、b の面の色で（にじませない） */
              ensure(B);
              copyS(M, B); M.y = P.y;
              if (B.y < ytop) fill(M, B);
            } else seg(A, B, 0);
          } else seg(A, B, 0);
          aVis = true;
        } else {
          if (aVis) {
            /* 稜線を通りすぎた：zo..zn の間で一番高く見える所 */
            var zp = peak(zo, zn), lodp = zp > zLod ? 1 : 0;
            var hp = T.height(cx + dx * zp, cy + dy * zp, lodp), yp = hy + (ch - hp) * F / zp;
            if (yp < ytop - 0.02) {
              /* 色（傾き）は、こちら側の面のもの */
              var zq = zp * 0.996;
              T.height(cx + dx * zq, cy + dy * zq, lodp);
              attr(P, cx + dx * zp, cy + dy * zp, zp, hp, T.gx, T.gy, T.slip, T.dune);
              seg(A, P, 1);
            }
          }
          aVis = false;
        }
        var tmp = A; A = B; B = tmp;
        zo = z; z = zn;
        if (ytop <= 0) break;
        if (ytop <= hy - (Hm - ch) * F / z) break;
      }
      this.cZmax[c] = z;
      var rowSky;
      if (pend >= 0) { addEdge(pend, pendCov, 1); rowSky = pend - 1; }
      else rowSky = Math.ceil(ytop) - 1;
      if (rowSky > Hi - 1) rowSky = Hi - 1;
      for (var r2 = rowSky; r2 >= 0; r2--) pZ[col0 + r2] = 1e9;
      this.tTop[c] = rowSky + 1;
      this.eCnt[c] = eN;
      this.ripTop[c] = ripTop;
    },

    /* ---------- 光（遠くの画素） ---------- */
    lightPass: function (phase, nph) {
      var Hi = this.Hi, Wi = this.Wi, u32 = this.u32;
      var pGx = this.pGx, pGy = this.pGy, pTh = this.pTh, pFog = this.pFog, pAv = this.pAv, pZ = this.pZ;
      var Lx = this.Lx, Ly = this.Ly, Lz = this.Lz, tanE = this.tanE, eUp = tanE > -0.05;
      var sR = this.sun[0], sG = this.sun[1], sB = this.sun[2];
      var kR = this.alb[0] * sR, kG = this.alb[1] * sG, kB = this.alb[2] * sB;
      var aR = this.alb[0] * this.amb[0], aG = this.alb[1] * this.amb[1], aB = this.alb[2] * this.amb[2];
      var bnc = 0.10 * U.sat(Lz * 3), ex = this.ex, FL = this.fogLUT, fK = this.fogK, kax = -this.ka * this.lhx, kay = -this.ka * this.lhy;
      for (var c = phase; c < Wi; c += nph) {
        var col0 = c * Hi, top = this.tTop[c], bot = this.ripTop[c];
        var hR = this.hzR[c], hG = this.hzG[c], hB = this.hzB[c];
        for (var row = top; row < bot; row++) {
          var id = col0 + row, gx = pGx[id], gy = pGy[id];
          var inv = 1 / Math.sqrt(1 + gx * gx + gy * gy);
          var ndl = (Lz - gx * Lx - gy * Ly) * inv, dir = 0;
          /* 光の境目（すべり面のふち）は、下の画素となかばまぜてギザギザを消す */
          if (row < Hi - 1) {
            var gx2 = pGx[id + 1], gy2 = pGy[id + 1], dg = gx - gx2, dg2 = gy - gy2;
            if (dg * dg + dg2 * dg2 > 0.04) {
              var inv2 = 1 / Math.sqrt(1 + gx2 * gx2 + gy2 * gy2), nd2 = (Lz - gx2 * Lx - gy2 * Ly) * inv2;
              ndl = (ndl + nd2) * 0.5; inv = (inv + inv2) * 0.5;
            }
          }
          if (c > 0 && c < Wi - 1) {
            var iL = id - Hi, iR = id + Hi, lgx = pGx[iL], lgy = pGy[iL], rgx = pGx[iR], rgy = pGy[iR];
            var e1 = (gx - lgx) * (gx - lgx) + (gy - lgy) * (gy - lgy), e2 = (gx - rgx) * (gx - rgx) + (gy - rgy) * (gy - rgy);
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
          var bo = bnc * ((1.15 - inv) * 2.2 + 0.35), sky = 0.5 + (0.5 + gx * kax + gy * kay) * inv, av = pAv[id], fi = pFog[id] * fK, fog = fi >= FOGN ? 1 : FL[fi | 0];
          var r = av * (kR * (dir + bo) + aR * sky), gg = av * (kG * (dir + bo) + aG * sky), b = av * (kB * (dir + bo) + aB * sky);
          r = (r + (hR - r) * fog) * ex; gg = (gg + (hG - gg) * fog) * ex; b = (b + (hB - b) * fog) * ex;
          u32[row * Wi + c] = 0xff000000 | (LUT[b < LUTN ? b | 0 : LUTN] << 16) | (LUT[gg < LUTN ? gg | 0 : LUTN] << 8) | LUT[r < LUTN ? r | 0 : LUTN];
        }
        for (var r3 = 0; r3 < top; r3++) u32[r3 * Wi + c] = 0;
      }
    },

    /* 稜線のふち（なかば塗った画素）を、手前の面の色とまぜる。compose のあとに */
    edgePass: function () {
      var Hi = this.Hi, Wi = this.Wi, u32 = this.u32;
      var Lx = this.Lx, Ly = this.Ly, Lz = this.Lz, tanE = this.tanE, invPen = 1 / 0.006, eUp = tanE > -0.05;
      var kR = this.alb[0] * this.sun[0], kG = this.alb[1] * this.sun[1], kB = this.alb[2] * this.sun[2];
      var aR = this.alb[0] * this.amb[0], aG = this.alb[1] * this.amb[1], aB = this.alb[2] * this.amb[2];
      var bnc = 0.10 * U.sat(Lz * 3), ex = this.ex, FL = this.fogLUT, fK = this.fogK, kax = -this.ka * this.lhx, kay = -this.ka * this.lhy;
      for (var c = 0; c < Wi; c++) {
        var n = this.eCnt[c], hR = this.hzR[c], hG = this.hzG[c], hB = this.hzB[c];
        for (var i = 0; i < n; i++) {
          var k = c * EMAX + i, gx = this.eGx[k], gy = this.eGy[k];
          var inv = 1 / Math.sqrt(1 + gx * gx + gy * gy);
          var ndl = (Lz - gx * Lx - gy * Ly) * inv, dir = 0;
          if (ndl > 0 && eUp) {
            var q = (this.eTh[k] - tanE) * invPen;
            dir = q <= -1 ? ndl : q >= 1 ? 0 : ndl * (0.5 - q * (0.75 - 0.25 * q * q));
          }
          var bo = bnc * ((1.15 - inv) * 2.2 + 0.35), sky = 0.5 + (0.5 + gx * kax + gy * kay) * inv, av = this.eAv[k], fi = this.eFog[k] * fK, fog = fi >= FOGN ? 1 : FL[fi | 0];
          var r = av * (kR * (dir + bo) + aR * sky), gg = av * (kG * (dir + bo) + aG * sky), b = av * (kB * (dir + bo) + aB * sky);
          r = (r + (hR - r) * fog) * ex; gg = (gg + (hG - gg) * fog) * ex; b = (b + (hB - b) * fog) * ex;
          var r8 = LUT[r < LUTN ? r | 0 : LUTN], g8 = LUT[gg < LUTN ? gg | 0 : LUTN], b8 = LUT[b < LUTN ? b | 0 : LUTN];
          var o = this.eRow[k] * Wi + c, cov = this.eCov[k];
          if (this.eSky[k]) { u32[o] = ((cov * 255 + 0.5) << 24) | (b8 << 16) | (g8 << 8) | r8; continue; }
          var cur = u32[o], ic = 1 - cov;
          var cr = cur & 255, cg = (cur >>> 8) & 255, cb = (cur >>> 16) & 255;
          u32[o] = 0xff000000 | (((b8 * cov + cb * ic) | 0) << 16) | (((g8 * cov + cg * ic) | 0) << 8) | ((r8 * cov + cr * ic) | 0);
        }
      }
    },

    /* 画面の点 → 地面の位置（なければ null）。内部解像度の座標 */
    pick: function (ix, iy) {
      ix = U.clamp(ix | 0, 0, this.Wi - 1); iy = U.clamp(iy | 0, 0, this.Hi - 1);
      var z = this.pZ[ix * this.Hi + iy];
      if (z > 1e8) return null;
      return { x: this.cx + this.cDx[ix] * z, y: this.cy + this.cDy[ix] * z, z: z };
    },

    /* 世界 → 画面（内部解像度の座標） */
    proj: function (x, y, h, out) {
      var dx = x - this.cx, dy = y - this.cy;
      var zf = dx * this.fx + dy * this.fy;
      if (zf < 0.2) return null;
      var xr = dx * this.rx + dy * this.ry;
      out = out || {};
      out.x = this.Wi * 0.5 + xr * this.F / zf;
      out.y = this.hy + (this.ch - h) * this.F / zf;
      out.z = zf;
      return out;
    },

    flush: function () { this.cctx.putImageData(this.img, 0, 0); }
  };

  function bitrevOrder(n) {
    var bits = 1; while ((1 << bits) < n) bits++;
    var out = new Int32Array(n), k = 0;
    for (var i = 0; i < (1 << bits); i++) {
      var r = 0, x = i;
      for (var b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      if (r < n) out[k++] = r;
    }
    return out;
  }
})(window);
