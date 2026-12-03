/* 砂丘 — 地形の描画
   画面の列ごとに、手前から奥へ高さ関数をたどって塗る（高さ場の列描画）。
   低い解像度の ImageData に描いてから画面いっぱいに拡大する。
   ・地形の形・光（列ごと・少しずつ更新）  … geomColumn
   ・太陽の影：太陽の方向の「地平の高さ（tan）」を表にしておく → 太陽が沈むと影がなめらかに伸びる
   ・近くの地面の風紋・流れる砂（毎フレーム）  … compose */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;
  var LUT = SD.tone.lut, LUTN = SD.tone.N - 1;

  var SGC = 4, SR = 0.05, LOGSR = Math.log(1 + SR);

  var R = SD.render = {
    Wi: 0, Hi: 0, F: 1, hy: 0, yaw: 0, camH: 1.6, cx: 0, cy: 0, ch: 0,
    z0: 0.7, zFar: 2600, zRip: 42,
    fx: 0, fy: 1, rx: 1, ry: 0,
    canvas: null, cctx: null, img: null, u32: null,
    /* 列の定数 */
    cDx: null, cDy: null, cRl: null, hzR: null, hzG: null, hzB: null, cZmax: null, ripTop: null,
    /* 画素ごと（列優先：c*Hi + 行） */
    bR: null, bG: null, bB: null, pX: null, pY: null, pZ: null, pN: null, pK: null, pF: null, pM: null,
    /* 影の表 */
    SGW: 0, SGL: 0, tanH: null, sgCur: 0, sgOrder: null, sgReady: false,
    /* 光 */
    Lx: 0, Ly: 1, Lz: 0.2, tanE: 0.2, sun: [1, 1, 1], amb: [0.3, 0.3, 0.4], alb: [0.70, 0.37, 0.16],
    fogD: 1 / 2600, ex: 1024, geomCur: 0, geomOrder: null, dirty: true,

    setup: function (Wi, Hi, opt) {
      this.Wi = Wi; this.Hi = Hi;
      var n = Wi * Hi;
      this.F = Math.max(Wi, Hi) * 0.5 / Math.tan(opt.halfFov);
      this.hy = Hi * opt.horizon;
      this.yaw = opt.yaw;
      this.fx = Math.sin(this.yaw); this.fy = Math.cos(this.yaw);
      this.rx = Math.cos(this.yaw); this.ry = -Math.sin(this.yaw);
      this.canvas = U.makeCanvas(Wi, Hi);
      this.cctx = this.canvas.getContext('2d');
      this.img = this.cctx.createImageData(Wi, Hi);
      this.u32 = new Uint32Array(this.img.data.buffer);
      this.bR = new Float32Array(n); this.bG = new Float32Array(n); this.bB = new Float32Array(n);
      this.pX = new Float32Array(n); this.pY = new Float32Array(n); this.pZ = new Float32Array(n);
      this.pN = new Float32Array(n); this.pK = new Float32Array(n); this.pF = new Float32Array(n); this.pM = new Float32Array(n);
      this.cDx = new Float32Array(Wi); this.cDy = new Float32Array(Wi); this.cRl = new Float32Array(Wi);
      this.hzR = new Float32Array(Wi); this.hzG = new Float32Array(Wi); this.hzB = new Float32Array(Wi);
      this.cZmax = new Float32Array(Wi); this.ripTop = new Int32Array(Wi);
      for (var c = 0; c < Wi; c++) {
        var xc = (c + 0.5 - Wi * 0.5) / this.F;
        this.cDx[c] = this.fx + this.rx * xc; this.cDy[c] = this.fy + this.ry * xc;
        this.cRl[c] = Math.sqrt(1 + xc * xc);
        this.cZmax[c] = this.zFar; this.ripTop[c] = Hi;
      }
      /* 列の更新順（散らす） */
      this.geomOrder = bitrevOrder(Wi);
      this.geomCur = 0;
      /* 影の表 */
      this.SGW = Math.ceil(Wi / SGC) + 1;
      this.SGL = Math.ceil(Math.log(this.zFar / this.z0) / LOGSR) + 2;
      this.tanH = new Float32Array(this.SGW * this.SGL);
      this.sgOrder = bitrevOrder(this.SGW * this.SGL);
      this.sgCur = 0; this.sgReady = false;
    },

    setCam: function (camH) {
      this.camH = camH;
      this.ch = SD.terrain.height(this.cx, this.cy) + camH;
    },

    /* 太陽と空から、この時の光の値を作る */
    setLight: function (sky, fogD) {
      this.Lx = sky.Lx; this.Ly = sky.Ly; this.Lz = sky.Lz;
      var ch = Math.sqrt(sky.Lx * sky.Lx + sky.Ly * sky.Ly) || 1;
      this.tanE = sky.Lz / ch; this.lhx = sky.Lx / ch; this.lhy = sky.Ly / ch;
      this.sun = sky.sun; this.amb = sky.amb; this.fogD = fogD;
      this.ex = sky.expo * SD.tone.S;
      var out = [0, 0, 0];
      for (var c = 0; c < this.Wi; c++) {
        var xc = (c + 0.5 - this.Wi * 0.5) / this.F;
        sky.col(U.wrap(this.yaw + Math.atan(xc) - sky.az), 0.6, out);
        this.hzR[c] = out[0]; this.hzG[c] = out[1]; this.hzB[c] = out[2];
      }
    },

    /* ---------- 影の表（太陽の方向の地平の高さ） ---------- */
    sgCell: function (k) {
      var T = SD.terrain, cg = k % this.SGW, lv = (k / this.SGW) | 0;
      var c = Math.min(this.Wi - 1, cg * SGC), z = this.z0 * Math.exp(lv * LOGSR);
      if (z > this.cZmax[c] * 1.08 + 5) { this.tanH[k] = -1; return 0; }
      var x = this.cx + this.cDx[c] * z, y = this.cy + this.cDy[c] * z;
      var h0 = T.heightOnly(x, y) + 0.35, lx = this.lhx, ly = this.lhy, Hm = T.Hmax + 2;
      var s = 1.2, best = -1, bs = 0, ps = 0, n = 0;
      while (s < 2600 && n < 90) {
        var t = (T.heightOnly(x + lx * s, y + ly * s) - h0) / s;
        if (t > best) { best = t; bs = s; }
        /* これ以上先は、どんなに高い山でも今の最大をこえない */
        if ((Hm - h0) / s < best) break;
        ps = s; s = s * 1.09 + 0.6; n++;
      }
      /* 最大のあたりをくわしく（稜線は鋭いので三分探索） */
      if (bs > 0) {
        var a = Math.max(0.5, bs / 1.09 - 1), b = bs * 1.09 + 0.6;
        for (var it = 0; it < 10; it++) {
          var m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
          var t1 = (T.heightOnly(x + lx * m1, y + ly * m1) - h0) / m1;
          var t2 = (T.heightOnly(x + lx * m2, y + ly * m2) - h0) / m2;
          if (t1 > best) best = t1;
          if (t2 > best) best = t2;
          if (t1 < t2) a = m1; else b = m2;
        }
      }
      void ps;
      this.tanH[k] = best;
      return n;
    },
    sgStep: function (budgetMs) {
      var t0 = g.performance.now(), N = this.SGW * this.SGL, cnt = 0;
      while (true) {
        this.sgCell(this.sgOrder[this.sgCur]);
        this.sgCur++;
        if (this.sgCur >= N) { this.sgCur = 0; this.sgReady = true; }
        if ((++cnt & 31) === 0 && g.performance.now() - t0 > budgetMs) break;
      }
    },
    sgAll: function () {
      var N = this.SGW * this.SGL;
      for (var k = 0; k < N; k++) this.sgCell(k);
      this.sgReady = true; this.sgCur = 0;
    },

    /* ---------- 地形の列 ---------- */
    geomStep: function (budgetMs) {
      var t0 = g.performance.now(), cnt = 0, Wi = this.Wi;
      while (true) {
        this.geomColumn(this.geomOrder[this.geomCur]);
        this.geomCur++; cnt++;
        if (this.geomCur >= Wi) this.geomCur = 0;
        if (cnt >= Wi) break;
        if ((cnt & 7) === 0 && g.performance.now() - t0 > budgetMs) break;
      }
      return cnt;
    },
    geomAll: function () { for (var c = 0; c < this.Wi; c++) this.geomColumn(c); },

    geomColumn: function (c) {
      var T = SD.terrain, Hi = this.Hi, F = this.F, hy = this.hy, ch = this.ch;
      var dx = this.cDx[c], dy = this.cDy[c], rl = this.cRl[c], cx = this.cx, cy = this.cy;
      var col0 = c * Hi, Wi = this.Wi, u32 = this.u32;
      var bR = this.bR, bG = this.bG, bB = this.bB, pX = this.pX, pY = this.pY, pZ = this.pZ;
      var pN = this.pN, pK = this.pK, pF = this.pF, pM = this.pM;
      var Lx = this.Lx, Ly = this.Ly, Lz = this.Lz, tanE = this.tanE;
      var sR = this.sun[0], sG = this.sun[1], sB = this.sun[2], aR = this.amb[0], aG = this.amb[1], aB = this.amb[2];
      var alR = this.alb[0], alG = this.alb[1], alB = this.alb[2];
      var hzR = this.hzR[c], hzG = this.hzG[c], hzB = this.hzB[c], fogD = this.fogD * rl, ex = this.ex;
      var fogZ0 = this.zFar * 0.55, fogZ1 = this.zFar * 0.97;
      var tanH = this.tanH, SGW = this.SGW, SGL = this.SGL, cgF = c / SGC, cg0 = Math.min(SGW - 2, cgF | 0), cgf = cgF - cg0;
      var invLog = 1 / LOGSR, z0 = this.z0, zRip = this.zRip, zFar = this.zFar, zLod = 260;
      var Hm = T.Hmax + 2.2, eUp = tanE > -0.05 ? 1 : 0;
      var penum = 0.006, slopeK = 0.8 * rl;
      var bnc = 0.10 * U.sat(Lz * 3);
      var ytop = Hi, pend = -1, pendCov = 0, pR = 0, pG = 0, pB = 0, ripTop = Hi;
      var sR_ = 0, sG_ = 0, sB_ = 0, sN = 0, sK = 0, sM = 0;

      function shade(zz, gx, gy, sl, dn) {
        var inv = 1 / Math.sqrt(1 + gx * gx + gy * gy);
        var ndl = (Lz - gx * Lx - gy * Ly) * inv;
        var sh = 1;
        if (eUp) {
          var lv = Math.log(zz / z0) * invLog, l0 = lv | 0;
          if (l0 > SGL - 2) l0 = SGL - 2;
          var lf = lv - l0; if (lf > 1) lf = 1;
          var k0 = l0 * SGW + cg0;
          var t00 = tanH[k0], t01 = tanH[k0 + 1], t10 = tanH[k0 + SGW], t11 = tanH[k0 + SGW + 1];
          var th = (t00 + (t01 - t00) * cgf) * (1 - lf) + (t10 + (t11 - t10) * cgf) * lf;
          var q = (th - tanE) / penum;
          sh = q <= -1 ? 0 : q >= 1 ? 1 : 0.5 + q * (0.75 - 0.25 * q * q);
        }
        var dir = (ndl > 0 ? ndl : 0) * (1 - sh);
        var sky = 0.5 + 0.5 * inv;
        var bo = bnc * (1.15 - inv) * 2.2 + bnc * 0.35;
        var av = 0.94 + 0.08 * (dn > 16 ? 1 : dn * 0.0625);
        var r = alR * av * (sR * dir + aR * sky + sR * bo);
        var gg = alG * av * (sG * dir + aG * sky + sG * bo);
        var b = alB * av * (sB * dir + aB * sky + sB * bo);
        var fog = 1 - Math.exp(-zz * fogD);
        if (zz > fogZ0) { var tf = (zz - fogZ0) / (fogZ1 - fogZ0); tf = tf > 1 ? 1 : tf * tf * (3 - 2 * tf); fog += (1 - fog) * tf; }
        sR_ = r + (hzR - r) * fog; sG_ = gg + (hzG - gg) * fog; sB_ = b + (hzB - b) * fog;
        sN = ndl; sK = (1 - sh) * (1 - fog);
        var slope2 = gx * gx + gy * gy;
        sM = (1 - sl) * (slope2 < 0.16 ? 1 : slope2 > 0.36 ? 0 : (0.36 - slope2) * 5);
      }
      function tone(r, gg, b, al) {
        var ir = r * ex, ig = gg * ex, ib = b * ex;
        return (al << 24) | (LUT[ib < LUTN ? ib | 0 : LUTN] << 16) | (LUT[ig < LUTN ? ig | 0 : LUTN] << 8) | LUT[ir < LUTN ? ir | 0 : LUTN];
      }
      /* 区間 a→b（画面の y は aY→bY）を、今の上端 ytop から bY まで塗る */
      var A = { y: 0, z: 0, x: 0, w: 0, r: 0, g: 0, b: 0, n: 0, k: 0, m: 0 };
      var B = { y: 0, z: 0, x: 0, w: 0, r: 0, g: 0, b: 0, n: 0, k: 0, m: 0 };
      function fill(A, B) {
        var bY = B.y, aY = A.y, span = aY - bY, invSpan = span > 1e-6 ? 1 / span : 0;
        var near = A.z < zRip;
        var foot = 0;
        if (near) { var ddx = B.x - A.x, ddy = B.w - A.w; foot = Math.sqrt(ddx * ddx + ddy * ddy) * invSpan; if (foot > 50) foot = 50; }
        var qRow = Math.floor(bY);
        if (pend >= 0 && qRow === pend) {
          var nc = pend + 1 - bY, tt = (aY - (bY + pend + 1 - pendCov) * 0.5) * invSpan;
          tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
          var wN = (nc - pendCov) / nc;
          pR += (A.r + (B.r - A.r) * tt - pR) * wN; pG += (A.g + (B.g - A.g) * tt - pG) * wN; pB += (A.b + (B.b - A.b) * tt - pB) * wN;
          pendCov = nc;
          ytop = bY;
          return;
        }
        var rowHi;
        if (pend >= 0) {
          var t1 = (aY - (pend + 0.5)) * invSpan; t1 = t1 < 0 ? 0 : t1 > 1 ? 1 : t1;
          var ic = 1 - pendCov;
          var fr = pR * pendCov + (A.r + (B.r - A.r) * t1) * ic, fg = pG * pendCov + (A.g + (B.g - A.g) * t1) * ic, fb = pB * pendCov + (A.b + (B.b - A.b) * t1) * ic;
          var idp = col0 + pend;
          bR[idp] = fr; bG[idp] = fg; bB[idp] = fb;
          u32[pend * Wi + c] = tone(fr, fg, fb, 255);
          rowHi = pend - 1;
        } else rowHi = Math.ceil(ytop) - 1;
        var rowLo = bY === qRow ? qRow : qRow + 1;
        if (rowHi > Hi - 1) rowHi = Hi - 1;
        if (rowLo < 0) rowLo = 0;
        for (var row = rowHi; row >= rowLo; row--) {
          var t = (aY - (row + 0.5)) * invSpan; t = t < 0 ? 0 : t > 1 ? 1 : t;
          var rr = A.r + (B.r - A.r) * t, gg = A.g + (B.g - A.g) * t, bb = A.b + (B.b - A.b) * t;
          var id = col0 + row, zz = A.z + (B.z - A.z) * t;
          pZ[id] = zz;
          if (near) {
            bR[id] = rr; bG[id] = gg; bB[id] = bb;
            pX[id] = A.x + (B.x - A.x) * t; pY[id] = A.w + (B.w - A.w) * t;
            pN[id] = A.n + (B.n - A.n) * t; pK[id] = A.k + (B.k - A.k) * t; pM[id] = A.m + (B.m - A.m) * t; pF[id] = foot;
            if (zz < zRip && row < ripTop) ripTop = row;
          }
          u32[row * Wi + c] = tone(rr, gg, bb, 255);
        }
        if (bY === qRow || qRow < 0) { pend = -1; pendCov = 0; }
        else {
          pend = qRow; pendCov = qRow + 1 - bY;
          var tp = (aY - (bY + qRow + 1) * 0.5) * invSpan; tp = tp < 0 ? 0 : tp > 1 ? 1 : tp;
          pR = A.r + (B.r - A.r) * tp; pG = A.g + (B.g - A.g) * tp; pB = A.b + (B.b - A.b) * tp;
          var ip = col0 + qRow;
          pZ[ip] = B.z;
          if (near) { bR[ip] = pR; bG[ip] = pG; bB[ip] = pB; pX[ip] = B.x; pY[ip] = B.w; pN[ip] = B.n; pK[ip] = B.k; pM[ip] = B.m; pF[ip] = foot; }
        }
        ytop = bY;
      }
      function setS(S, x, y, z, yy) {
        S.x = x; S.w = y; S.z = z; S.y = yy;
        S.r = sR_; S.g = sG_; S.b = sB_; S.n = sN; S.k = sK; S.m = sM;
      }

      /* 最初のサンプル */
      var z = z0, zo = z0;
      var ax = cx + dx * z, ay = cy + dy * z, ah = T.height(ax, ay, 0);
      var agx = T.gx, agy = T.gy, asl = T.slip, adn = T.dune, aY = hy + (ch - ah) * F / z, aZ = z;
      var aVis = false, aShaded = false;
      while (true) {
        var rate = z < 6 ? 0.022 - z * 0.002 : 0.010 + z * 0.00002; if (rate > 0.03) rate = 0.03;
        var zn = z * (1 + rate);
        if (!aVis) {
          /* 見えていない：地形がどれだけ急に上がっても上端に届かない所まで進める */
          var m = aY - ytop;
          if (m > 2) {
            var up = slopeK + ((ch - ah) > 0 ? (ch - ah) / z : 0);
            var dzs = m * z / (F * up) * 0.85;
            if (z + dzs > zn) zn = z + dzs;
          }
        }
        if (zn > zFar) break;
        var bx = cx + dx * zn, by = cy + dy * zn, lod = zn > zLod ? 1 : 0;
        var bh = T.height(bx, by, lod);
        var bY = hy + (ch - bh) * F / zn;
        if (bY < ytop) {
          var bgx = T.gx, bgy = T.gy, bsl = T.slip, bdn = T.dune;
          if (!aShaded) { shade(aZ, agx, agy, asl, adn); setS(A, ax, ay, aZ, aY); aShaded = true; }
          else { A.y = aY; }
          shade(zn, bgx, bgy, bsl, bdn); setS(B, bx, by, zn, bY);
          fill(A, B);
          var tmp = A; A = B; B = tmp;
          aVis = true; aShaded = true;
          agx = bgx; agy = bgy; asl = bsl; adn = bdn;
        } else {
          if (aVis) {
            /* 山の頂（稜線）を通りすぎた：zo..zn の間で一番高く見える所をさがす */
            var lo = zo, hi2 = zn;
            for (var it = 0; it < 9; it++) {
              var m1 = lo + (hi2 - lo) * 0.382, m2 = lo + (hi2 - lo) * 0.618;
              var y1 = hy + (ch - T.heightOnly(cx + dx * m1, cy + dy * m1)) * F / m1;
              var y2 = hy + (ch - T.heightOnly(cx + dx * m2, cy + dy * m2)) * F / m2;
              if (y1 < y2) hi2 = m2; else lo = m1;
            }
            var zp = (lo + hi2) * 0.5, px = cx + dx * zp, py = cy + dy * zp;
            var ph = T.height(px, py, zp > zLod ? 1 : 0), pY_ = hy + (ch - ph) * F / zp;
            if (pY_ < ytop - 0.02) {
              shade(zp, T.gx, T.gy, T.slip, T.dune); setS(B, px, py, zp, pY_);
              A.y = ytop + (A.y - ytop) * 0; /* 上端から続けて塗る */
              fill(A, B);
              var tmp2 = A; A = B; B = tmp2;
            }
          }
          agx = T.gx; agy = T.gy; asl = T.slip; adn = T.dune;
          aVis = false; aShaded = false;
        }
        zo = z; z = zn; ax = bx; ay = by; ah = bh; aY = bY; aZ = zn;
        if (ytop <= 0) break;
        if (ytop <= hy - (Hm - ch) * F / z) break;
      }
      this.cZmax[c] = z;
      var rowSky;
      if (pend >= 0) {
        var ia = col0 + pend;
        bR[ia] = pR; bG[ia] = pG; bB[ia] = pB;
        u32[pend * Wi + c] = tone(pR, pG, pB, Math.round(pendCov * 255));
        rowSky = pend - 1;
      } else rowSky = Math.ceil(ytop) - 1;
      if (rowSky > Hi - 1) rowSky = Hi - 1;
      for (var r2 = rowSky; r2 >= 0; r2--) { u32[r2 * Wi + c] = 0; pZ[col0 + r2] = 1e9; }
      this.ripTop[c] = ripTop;
    },

    /* 画面の点 → 地面の位置（なければ null） */
    pick: function (ix, iy) {
      ix = U.clamp(ix | 0, 0, this.Wi - 1); iy = U.clamp(iy | 0, 0, this.Hi - 1);
      var id = ix * this.Hi + iy;
      var z = this.pZ[id];
      if (z > 1e8) return null;
      return { x: this.cx + this.cDx[ix] * z, y: this.cy + this.cDy[ix] * z, z: z };
    },

    /* 世界 → 画面（内部解像度の座標）。z<=0 なら null */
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
