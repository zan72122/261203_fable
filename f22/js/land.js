/* 間欠泉 — 背景（空・雲・山・地面・湯だまりの縁・ロープ）を起動時に1枚へ描く */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U, V = GY.view, fbm = U.fbm, vn = U.vn;
  var DEG = U.DEG;

  /* ---------- 湯だまりの形 ---------- */
  var NT = 360, Rtab = new Float32Array(NT + 1), Wtab = new Float32Array(NT + 1);
  (function () {
    for (var i = 0; i <= NT; i++) {
      var th = i / NT * U.TAU, c = Math.cos(th), s = Math.sin(th);
      Rtab[i] = 5.3 + 0.9 * (vn(c * 1.2 + 11, s * 1.2 + 11) - 0.5) + 0.4 * (vn(c * 3 + 3, s * 3 + 7) - 0.5);
      /* 縁の幅（場所によって太い・細い） */
      Wtab[i] = 0.32 + 0.5 * vn(c * 2.6 + 21, s * 2.6 + 5) + 0.18 * vn(c * 7 + 2, s * 7 + 9);
    }
  })();
  function Wof(th) {
    var u = ((th / U.TAU) % 1 + 1) % 1 * NT, i = u | 0, f = u - i;
    return Wtab[i] + (Wtab[i + 1] - Wtab[i]) * f;
  }
  function Rof(th) {
    var u = ((th / U.TAU) % 1 + 1) % 1 * NT, i = u | 0, f = u - i;
    return Rtab[i] + (Rtab[i + 1] - Rtab[i]) * f;
  }
  var rv = 1.25, r1 = rv + 0.9;
  /* 深さ（縁からの距離 r と方向 th） */
  function depth(r, th) {
    var R = Rof(th);
    if (r >= R) return 0;
    if (r >= r1) return 0.08 + 0.3 * (1 - (r - r1) / (R - r1));
    if (r >= rv) return 0.38 + (r1 - r) / 0.9 * 1.6;
    return 9;
  }
  /* 水位 lev（0=満水、負=下がる）のときの水ぎわの半径 */
  function edgeR(lev, th) {
    var D = -lev, R = Rof(th);
    if (D <= 0.08) return R;
    if (D <= 0.38) return r1 + (1 - (D - 0.08) / 0.3) * (R - r1);
    if (D <= 1.98) return r1 - (D - 0.38) / 1.6 * 0.9;
    return rv;
  }

  /* 流れ道（湯があふれて流れる浅いみぞ）：噴き口からの相対座標 */
  var channels = [
    { w: 1.0, pts: [[-4.4, -2.6], [-5.6, -4.3], [-6.4, -6.2], [-8.0, -8.0], [-10.5, -9.6], [-13.5, -11.0]] },
    { w: 0.7, pts: [[4.6, 2.8], [6.8, 5.5], [8.0, 9.5], [8.6, 14], [10, 19]] }
  ];
  function chanDist(px, pz) {
    var best = 1e9, bw = 1, bi = 0;
    for (var c = 0; c < channels.length; c++) {
      var ch = channels[c], p = ch.pts;
      for (var i = 0; i < p.length - 1; i++) {
        var ax = p[i][0], az = p[i][1], bx = p[i + 1][0], bz = p[i + 1][1];
        var vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
        var t = (wx * vx + wz * vz) / (vx * vx + vz * vz); t = t < 0 ? 0 : t > 1 ? 1 : t;
        var dx = wx - vx * t, dz = wz - vz * t, d = Math.sqrt(dx * dx + dz * dz);
        var w = ch.w * (1 - 0.45 * (i + t) / (p.length - 1));
        if (d / w < best / bw) { best = d; bw = w; bi = c; }
      }
    }
    return best / bw;
  }

  /* 遠くの小さな湯だまり（湯気が立つ） */
  var smallPools = [{ x: -15.5, z: 33, r: 1.7, col: [70, 160, 196] }, { x: 14, z: 52, r: 1.3, col: [90, 168, 190] }];

  /* 見物用ロープの杭（噴き口を中心に半径 9.5 m） */
  var posts = [];
  (function () {
    for (var a = -180; a < 180; a += 24) {
      var th = a * DEG, x = 9.5 * Math.sin(th), dz = -9.5 * Math.cos(th);
      posts.push({ x: x, z: 16 + dz, h: 0.78 + 0.06 * Math.sin(a * 7.3), th: th });
    }
  })();

  /* ---------- 空の色 ---------- */
  var cHor = [206, 222, 231], cMid = [132, 176, 214], cTop = [58, 112, 180];
  function skyCol(el, out) {
    var e = el / DEG;
    if (e < 0) e = 0;
    var t = Math.pow(Math.min(1, e / 14), 0.8);
    U.mix3(cHor, cMid, t, out);
    if (e > 14) U.mix3(out, cTop, Math.min(1, (e - 14) / 32), out);
    return out;
  }

  var L = GY.land = {
    R: Rof, rv: rv, r1: r1, depth: depth, edgeR: edgeR, posts: posts, smallPools: smallPools, skyCol: skyCol,
    bg: null, waterTex: null, wt: null,
    build: function () {
      var t0 = g.performance.now();
      var W = V.W, H = V.H, M = V.M, dpr = V.dpr;
      var bw = Math.round((W + 2 * M) * dpr), bh = Math.round((H + 2 * M) * dpr);
      var bg = this.bg && this.bg.width === bw && this.bg.height === bh ? this.bg : U.canvas(bw, bh);
      var c = bg.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = true;
      /* CSS 座標（左上 -M,-M）で描けるように */
      c.setTransform(dpr, 0, 0, dpr, M * dpr, M * dpr);
      var sky = buildSky(W, H, M);
      c.drawImage(sky, -M, -M, W + 2 * M, V.cy + M + 2);
      var ter = buildTerrain(W, H, M);
      c.drawImage(ter.cv, -M, ter.y0, W + 2 * M, H + M - ter.y0);
      drawDetails(c, W, H);
      drawPosts(c, false);
      /* ごく弱い周辺減光（写真のように） */
      var vg = c.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.45, W * 0.5, H * 0.48, Math.hypot(W, H) * 0.62);
      vg.addColorStop(0, 'rgba(20,30,40,0)'); vg.addColorStop(1, 'rgba(20,30,40,0.16)');
      c.fillStyle = vg; c.fillRect(-M, -M, W + 2 * M, H + 2 * M);
      this.bg = bg;
      this.buildWater();
      this.buildMs = g.performance.now() - t0;
    },
    drawBg: function (ctx) {
      var M = V.M;
      ctx.drawImage(this.bg, -M, -M, V.W + 2 * M, V.H + 2 * M);
    },
    drawNearPosts: function (ctx) { drawPosts(ctx, true); },

    /* 水面の模様（空の映りこみ＋湯の色）を湯だまり全体ぶん作っておく */
    buildWater: function () {
      var f = V.f, cx = V.cx, cy = V.cy, E = V.E, vz = V.vz, vx = V.vx;
      var Rm = 6.2;
      var x0 = cx + f * (vx - Rm) / (vz - Rm * 0.2), x1 = cx + f * (vx + Rm) / (vz - Rm * 0.2);
      var y0 = V.sy(0, vz + Rm) - 2, y1 = V.sy(0, vz - Rm) + 2;
      var s = Math.min(1.5, V.dpr), w = Math.ceil((x1 - x0) * s), h = Math.ceil((y1 - y0) * s);
      var cv = this.waterTex && this.waterTex.width === w && this.waterTex.height === h ? this.waterTex : U.canvas(w, h);
      var cc = cv.getContext('2d'), img = cc.createImageData(w, h), d = img.data;
      var sk = [0, 0, 0], ct = [0, 0, 0], floorS = [176, 182, 174], floorF = [116, 138, 140];
      var scat = [52, 158, 176], deep = [10, 58, 88], ventE = [26, 112, 140];
      for (var j = 0; j < h; j++) {
        var py = y0 + (j + 0.5) / s, dyv = py - cy;
        if (dyv < 1) continue;
        var z = f * E / dyv;
        var len = Math.sqrt(1 + (dyv / f) * (dyv / f));
        for (var i = 0; i < w; i++) {
          var px = x0 + (i + 0.5) / s, x = (px - cx) * z / f;
          var dxw = x - vx, dzw = z - vz, r = Math.sqrt(dxw * dxw + dzw * dzw);
          if (r > Rm + 0.3) continue;
          var th = Math.atan2(dzw, dxw), D = r < rv ? 1.98 + (rv - r) * 5 : depth(r, th);
          var ax = (px - cx) / f, l2 = Math.sqrt(ax * ax + len * len);
          var cosI = (dyv / f) / l2;
          var R = 0.02 + 0.98 * Math.pow(1 - cosI, 5);
          skyCol(Math.asin(cosI), sk);
          /* 湯の中を通ってくる色 */
          /* 底の色（浅い所は段々の模様が透ける）→ 深さで青緑にしずむ。境目はなめらかに */
          var kf = U.sstep(r1 + 0.45, r1 - 0.45, r);
          var trw = 0.5 + 0.5 * Math.sin(r * 11 + fbm(x * 0.9, z * 0.9, 2) * 5);
          var nz = (0.88 + 0.2 * fbm(x * 2.2, z * 2.2, 3)) * (0.92 + 0.12 * trw * (1 - kf));
          var path = D * 1.35;
          for (var q = 0; q < 3; q++) {
            var fl = U.lerp(floorS[q], floorF[q], kf) * nz;
            var T = Math.exp(-[1.25, 0.32, 0.2][q] * path);
            ct[q] = fl * T + scat[q] * (1 - T);
          }
          var kd = U.sstep(r1 - 0.2, rv - 0.1, r) * 0.7;
          ct[0] = U.lerp(ct[0], ventE[0], kd); ct[1] = U.lerp(ct[1], ventE[1], kd); ct[2] = U.lerp(ct[2], ventE[2], kd);
          var kv = U.sstep(rv + 0.15, rv * 0.3, r);
          ct[0] = U.lerp(ct[0], deep[0], kv); ct[1] = U.lerp(ct[1], deep[1], kv); ct[2] = U.lerp(ct[2], deep[2], kv);
          var o = (j * w + i) * 4;
          d[o] = R * sk[0] + (1 - R) * ct[0];
          d[o + 1] = R * sk[1] + (1 - R) * ct[1];
          d[o + 2] = R * sk[2] + (1 - R) * ct[2];
          d[o + 3] = 255;
        }
      }
      cc.putImageData(img, 0, 0);
      this.waterTex = cv;
      this.wt = { x: x0, y: y0, w: (x1 - x0), h: h / s };
    }
  };

  /* ---------- 空と雲（半分の解像度） ---------- */
  function buildSky(W, H, M) {
    var s = 0.5, w = Math.ceil((W + 2 * M) * s), hh = Math.ceil((V.cy + M + 2) * s);
    var cv = U.canvas(w, hh), cc = cv.getContext('2d'), img = cc.createImageData(w, hh), d = img.data;
    var f = V.f, cx = V.cx, cy = V.cy, col = [0, 0, 0];
    for (var j = 0; j < hh; j++) {
      var py = -M + (j + 0.5) / s, el = Math.atan2(cy - py, f);
      for (var i = 0; i < w; i++) {
        var px = -M + (i + 0.5) / s, az = Math.atan2(px - cx, f) / DEG;
        skyCol(el, col);
        var e = el / DEG;
        /* 地平線近くのうすいもや */
        var haze = Math.exp(-Math.max(0, e) / 2.2) * 0.35;
        var r = U.lerp(col[0], 222, haze), gg = U.lerp(col[1], 230, haze), b = U.lerp(col[2], 234, haze);
        /* 雲：地平線近くの積雲と、高い所の薄い雲 */
        if (e > 0.2) {
          var v = 1 / (e * DEG + 0.035), u = az * 0.045;
          var cu = fbm(u * 1.2 + 4, v * 0.55, 5);
          var band = U.sstep(1.0, 3.5, e) * U.sstep(20, 9, e);
          var dens = U.sstep(0.56, 0.74, cu) * band;
          var ci = fbm(u * 0.6 + 40, v * 0.12 + e * 0.02, 4), cir = U.sstep(0.6, 0.78, ci) * U.sstep(10, 22, e) * 0.35;
          if (dens > 0.001) {
            /* 太陽は後ろ → 雲は正面から照らされて明るい。底は少し灰色 */
            var lit = U.sstep(0.56, 0.9, fbm(u * 2.4 + 9, v * 1.1 - e * 0.05, 4));
            var cr = U.lerp(198, 252, lit), cg = U.lerp(204, 251, lit), cb = U.lerp(214, 248, lit);
            r = U.lerp(r, cr, dens); gg = U.lerp(gg, cg, dens); b = U.lerp(b, cb, dens);
          }
          if (cir > 0.001) { r = U.lerp(r, 240, cir); gg = U.lerp(gg, 244, cir); b = U.lerp(b, 248, cir); }
        }
        var o = (j * w + i) * 4;
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    cc.putImageData(img, 0, 0);
    return cv;
  }

  /* ---------- 山と地面（1ピクセルずつ、世界の座標で模様を決める） ---------- */
  function elG(a) { var q = (a + 30) / 27; return q * q < 1 ? 0.95 * Math.sqrt(1 - q * q) * (0.92 + 0.08 * U.n1(a * 0.3, 2)) + 0.05 : 0; }
  function elF(a) { var n = fbm(a * 0.04 + 5, 0.3, 4); return 0.2 + 2.6 * Math.pow(n, 2.3); }
  function elM(a) {
    return 4.3 * Math.exp(-Math.pow((a - 36) / 15, 2)) + 1.3 * Math.exp(-Math.pow((a - 12) / 9, 2)) +
      1.8 * Math.exp(-Math.pow((a + 58) / 18, 2)) + 0.25 * fbm(a * 0.15, 4.4, 3) + 0.05;
  }

  function buildTerrain(W, H, M) {
    var f = V.f, cx = V.cx, cy = V.cy, E = V.E, vx = V.vx, vz = V.vz;
    var gs = Math.min(1, Math.sqrt(560000 / ((W + 2 * M) * (H - cy + 60))));
    var y0 = cy - f * Math.tan(5.2 * DEG);
    var w = Math.ceil((W + 2 * M) * gs), hh = Math.ceil((H + M - y0) * gs);
    var cv = U.canvas(w, hh), cc = cv.getContext('2d'), img = cc.createImageData(w, hh), d = img.data;
    var pixDeg = 1 / (f * gs) / DEG;
    /* 列ごとに山の高さを先に求める */
    var aG = new Float32Array(w), aF = new Float32Array(w), aM = new Float32Array(w), az = new Float32Array(w);
    for (var i = 0; i < w; i++) {
      var px = -M + (i + 0.5) / gs, a = Math.atan2(px - cx, f) / DEG;
      az[i] = a; aG[i] = elG(a); aF[i] = elF(a); aM[i] = elM(a);
    }
    var col = [0, 0, 0], tmp = [0, 0, 0];
    var sinL = [204, 198, 184], sinG = [166, 158, 144], grass = [120, 126, 66], grassD = [84, 92, 48], grassY = [158, 150, 92];
    var mat1 = [186, 122, 58], mat2 = [122, 82, 48], haze = [196, 208, 214];
    for (var j = 0; j < hh; j++) {
      var py = y0 + (j + 0.5) / gs, el = Math.atan2(cy - py, f) / DEG;
      var o = j * w * 4;
      if (py <= cy + 0.5) {
        /* 地平線より上：山 */
        for (var i2 = 0; i2 < w; i2++, o += 4) {
          var a2 = az[i2], cr = 0, cg = 0, cb = 0, al = 0;
          var cG = U.clamp((aG[i2] - el) / pixDeg + 0.5, 0, 1);
          if (cG > 0) {
            var sn = 0.9 + 0.1 * fbm(a2 * 0.8, el * 4, 3);
            cr = 214 * sn; cg = 224 * sn; cb = 234 * sn; al = cG;
          }
          var cF = U.clamp((aF[i2] - el) / pixDeg + 0.5, 0, 1);
          if (cF > 0) {
            var tx = fbm(a2 * 0.5 + 2, el * 2.2, 4), snow = U.sstep(0.55, 0.62, tx + (el / aF[i2]) * 0.22 - 0.1) * U.sstep(0.3, 0.7, el / aF[i2]);
            var fr = U.lerp(118, 222, snow), fg = U.lerp(138, 230, snow), fb = U.lerp(160, 238, snow);
            var sh = 0.9 + 0.2 * fbm(a2 * 1.6, el * 5, 3);
            cr = cr * (1 - cF) + fr * sh * cF; cg = cg * (1 - cF) + fg * sh * cF; cb = cb * (1 - cF) + fb * sh * cF; al = al * (1 - cF) + cF;
          }
          var cM = U.clamp((aM[i2] - el) / pixDeg + 0.5, 0, 1);
          if (cM > 0) {
            var gul = fbm(a2 * 0.9 + el * 0.35, el * 3.2, 4), spk = U.sstep(0.62, 0.7, fbm(a2 * 4, el * 9, 3));
            var hz = 0.42 - 0.12 * U.sat(el / 4);
            var mr = U.lerp(88, 128, gul) * (1 - 0.3 * spk), mg = U.lerp(96, 128, gul) * (1 - 0.3 * spk), mb = U.lerp(62, 86, gul) * (1 - 0.3 * spk);
            mr = U.lerp(mr, haze[0], hz); mg = U.lerp(mg, haze[1], hz); mb = U.lerp(mb, haze[2], hz);
            cr = cr * (1 - cM) + mr * cM; cg = cg * (1 - cM) + mg * cM; cb = cb * (1 - cM) + mb * cM; al = al * (1 - cM) + cM;
          }
          if (al > 0.002) { d[o] = cr / al; d[o + 1] = cg / al; d[o + 2] = cb / al; d[o + 3] = al * 255; }
        }
        continue;
      }
      /* 地平線より下：地面 */
      var dyv = py - cy, z = f * E / dyv;
      var fp = z / (f * gs) * Math.max(1, z / E);
      var oc = function (nu, mx) { var v = 1 + Math.log(0.5 / (nu * fp)) / Math.LN2; return v < 0 ? 0 : v > mx ? mx : v; };
      var o04 = oc(0.4, 4), o3 = oc(3, 3), o11 = oc(1.1, 3), o15 = oc(1.6, 3), o08 = oc(0.8, 2), o8 = oc(8, 2);
      var hzk = 1 - Math.exp(-z / 420);
      var nearF = U.sstep(60, 20, z);
      for (var i3 = 0; i3 < w; i3++, o += 4) {
        var px3 = -M + (i3 + 0.5) / gs, x = (px3 - cx) * z / f;
        var dx = x - vx, dz = z - vz, dd = Math.sqrt(dx * dx + dz * dz);
        var th = Math.atan2(dz, dx), R = dd < 8 ? Rof(th) : 6, RW = dd < 8 ? Wof(th) : 0.55;
        var L1 = fbm(x * 0.03, z * 0.03, 3);
        var r, gg, b;
        /* 起伏（太陽は後ろなので、こちらを向いた面が明るい） */
        var hA = o11 > 0 ? fbm(x * 1.1, z * 1.1, o11) : 0.5, hB = o11 > 0 ? fbm(x * 1.1, (z - 0.25) * 1.1, o11) : 0.5;
        var relief = 1 + U.clamp((hA - hB) * 0.4, -0.05, 0.05) * U.sat(o11);
        /* 湯だまりの底・縁・外の地面を、境目では画素の幅でなめらかにつなぐ（ギザギザ防止） */
        var fpm = Math.min(0.25, fp * 0.6);
        var kB = dd < R + fpm ? U.sstep(R + fpm, R - fpm, dd) : 0;
        var kO = dd > R + RW - fpm ? U.sstep(R + RW - fpm, R + RW + fpm, dd) : 0;
        var kR = 1 - kB - kO; if (kR < 0) kR = 0;
        var ar = 0, ag = 0, ab = 0;
        if (kB > 0) {
          /* 湯だまりの底（湯が引いたときに見える） */
          var Dp = depth(dd, th), tr = 0.5 + 0.5 * Math.sin(dd * 11 + fbm(x * 0.9, z * 0.9, 2) * 5);
          if (Dp > 5) { var kv = U.sstep(rv, rv * 0.4, dd); r = U.lerp(34, 10, kv); gg = U.lerp(98, 46, kv); b = U.lerp(118, 70, kv); }
          else if (dd < r1) { var kf = U.sstep(r1, rv, dd); r = U.lerp(132, 70, kf); gg = U.lerp(150, 118, kf); b = U.lerp(150, 132, kf); }
          else { r = 164 + tr * 14; gg = 172 + tr * 12; b = 166 + tr * 8; }
          var nz2 = 0.9 + 0.2 * fbm(x * 3, z * 3, o3);
          r *= nz2; gg *= nz2; b *= nz2;
          ar += r * kB; ag += gg * kB; ab += b * kB;
        }
        if (kR > 0) {
          /* 縁：つぶつぶの白い珪華 */
          /* つぶつぶの盛り上がり。水ぎわはぬれて灰色、外へ向かって白っぽく、ところどころ黄土色 */
          var bead = fbm(x * 7, z * 7, oc(7, 3)), bead2 = fbm(x * 2.2 + 3, z * 2.2, oc(2.2, 3)), k0 = (dd - R) / RW;
          var lip = 0.9 + 0.22 * bead;
          r = U.lerp(184, 226, bead2) * lip; gg = U.lerp(178, 219, bead2) * lip; b = U.lerp(166, 204, bead2) * lip;
          var ochre = U.sstep(0.6, 0.75, fbm(x * 1.3 + 9, z * 1.3, 2)) * 0.35;
          r = U.lerp(r, 196, ochre); gg = U.lerp(gg, 160, ochre); b = U.lerp(b, 112, ochre);
          var wl = U.sstep(0.35, 0, k0);
          r = U.lerp(r, 150, wl * 0.55); gg = U.lerp(gg, 156, wl * 0.55); b = U.lerp(b, 152, wl * 0.55);
          var outer = U.sstep(0.75, 1, k0) * 0.12;
          r *= 1 - outer; gg *= 1 - outer; b *= 1 - outer;
          ar += r * kR; ag += gg * kR; ab += b * kR;
        }
        if (kO > 0) {
          /* 珪華の広場 → 外側は草地 */
          var dS = dd + (L1 - 0.5) * 16 + (fbm(x * 0.12, z * 0.12, 3) - 0.5) * 6;
          var sinter = U.sstep(24, 17, dS);
          var n1 = fbm(x * 0.4, z * 0.4, o04), n3 = o3 > 0 ? fbm(x * 3, z * 3, o3) : 0.5;
          U.mix3(sinG, sinL, U.sat((n1 - 0.5) * 0.4 + 0.55 + (L1 - 0.5) * 0.45 + (dd < 10 ? 0.12 : 0)), col);
          var grain = 0.88 + 0.24 * n3;
          /* 近くだけ見える細かい砂粒 */
          if (o8 > 0) grain *= 0.94 + 0.12 * fbm(x * 8 + 1.3, z * 8, o8);
          col[0] *= grain; col[1] *= grain; col[2] *= grain;
          /* 縁に近い所の細かい段々 */
          if (dd < 10) {
            var ter = Math.sin(dd * 8 + fbm(x * 0.7, z * 0.7, o08) * 7) * 0.05 * U.sstep(10, 6, dd) * U.sat(o08);
            col[0] *= 1 + ter; col[1] *= 1 + ter; col[2] *= 1 + ter;
          }
          /* 湯でぬれて少し暗い所 */
          var wet = U.sstep(8.5, 5.8, dd + (n1 - 0.5) * 2.5);
          col[0] *= 1 - 0.2 * wet; col[1] *= 1 - 0.17 * wet; col[2] *= 1 - 0.12 * wet;
          /* 浅い水たまり（空を映す） */
          if (dd < 13) {
            var pu = fbm(x * 0.6 + 13, z * 0.6 + 2, 3) + (1 - dd / 13) * 0.05, near = U.sstep(13, 7, dd);
            var pk = U.sstep(0.715, 0.735, pu) * near, pe = U.sstep(0.69, 0.715, pu) * (1 - pk) * near;
            col[0] *= 1 - 0.1 * pe; col[1] *= 1 - 0.08 * pe; col[2] *= 1 - 0.05 * pe;
            if (pk > 0) {
              var sv = 0.9 + 0.15 * n3;
              U.mix3(col, [150 * sv, 166 * sv, 176 * sv], pk * 0.45, col);
              U.mix3(col, [196, 210, 220], pk * 0.4, col);
            }
          }
          /* 流れ道：だいだい〜茶色の筋、まん中に薄い湯 */
          if (dd < 30) {
            var cd = chanDist(dx, dz);
            var cdn = cd + (fbm(x * 0.9 + 5, z * 0.9, o08 + 1) - 0.5) * 1.4;
            if (cdn < 2.4) {
              var mk = U.sstep(2.4, 0.7, cdn) * (0.55 + 0.45 * fbm(x * 2.1, z * 2.1, o15)), wat = U.sstep(0.5, 0.1, cdn);
              U.mix3(mat2, mat1, U.sat((fbm(x * 1.5, z * 1.5, o15) - 0.5) * 1.6 + 0.5), tmp);
              var wetE = U.sstep(2.4, 1.2, cdn) * 0.18;
              col[0] *= 1 - wetE; col[1] *= 1 - wetE; col[2] *= 1 - wetE * 0.7;
              U.mix3(col, tmp, mk * 0.6, col);
              U.mix3(col, [158, 176, 184], wat * 0.65, col);
            }
          }
          /* 草地 */
          if (sinter < 0.999) {
            var gn = fbm(x * 0.25 + 30, z * 0.25, oc(0.25, 4)), tus = o15 > 0 ? fbm(x * 1.6, z * 1.6, o15) : 0.5;
            var gb = fbm(x * 0.012 + 7, z * 0.03, oc(0.012, 4));
            U.mix3(grassD, grass, U.sat((gn - 0.5) * 1.8 + 0.5 + (gb - 0.5) * 1.5), tmp);
            U.mix3(tmp, grassY, U.sat((L1 - 0.45) * 2.2 + (gb - 0.55) * 1.2), tmp);
            var tk = 1 - 0.35 * U.sstep(0.55, 0.75, tus) * U.sat(o15);
            tmp[0] *= tk; tmp[1] *= tk; tmp[2] *= tk;
            U.mix3(tmp, col, sinter, col);
          }
          r = col[0]; gg = col[1]; b = col[2];
          /* 遠くの小さな湯だまり */
          for (var sp = 0; sp < smallPools.length; sp++) {
            var P = smallPools[sp], pdx = x - P.x, pdz = z - P.z, pr = Math.sqrt(pdx * pdx + pdz * pdz);
            if (pr < P.r + 0.6) {
              var inr = U.sstep(P.r + 0.05, P.r - 0.15, pr), rim = U.sstep(P.r + 0.6, P.r, pr) * (1 - inr);
              r = U.lerp(r, 226, rim * 0.8); gg = U.lerp(gg, 222, rim * 0.8); b = U.lerp(b, 212, rim * 0.8);
              r = U.lerp(r, P.col[0], inr); gg = U.lerp(gg, P.col[1], inr); b = U.lerp(b, P.col[2], inr);
            }
          }
                  ar += r * kO; ag += gg * kO; ab += b * kO;
        }
        r = ar; gg = ag; b = ab;
        r *= relief; gg *= relief; b *= relief;
        /* 遠くはかすむ */
        r = U.lerp(r, haze[0], hzk); gg = U.lerp(gg, haze[1], hzk); b = U.lerp(b, haze[2], hzk);
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      }
      void nearF;
    }
    cc.putImageData(img, 0, 0);
    return { cv: cv, y0: y0 };
  }

  /* ---------- 細かいもの（小石・草のかたまり・影） ---------- */
  function drawDetails(c, W, H) {
    var f = V.f, cx = V.cx, cy = V.cy, E = V.E, r = U.rng(77), sh = GY.sun.shadow(1);
    /* 小石：手前ほど大きい */
    for (var k = 0; k < 520; k++) {
      var z = 4 + Math.pow(r(), 1.6) * 20, x = (r() - 0.5) * z * (V.W / f) * 1.25;
      var dx = x - V.vx, dz = z - V.vz, dd = Math.sqrt(dx * dx + dz * dz);
      if (dd < Rof(Math.atan2(dz, dx)) + 0.8) continue;
      var sx = V.sx(x, z), sy = V.sy(0, z), rad = f * (0.015 + r() * r() * 0.05) / z;
      if (rad < 0.6) continue;
      var tone = 150 + r() * 70;
      /* 影（太陽の反対側） */
      c.fillStyle = 'rgba(70,64,56,0.28)';
      c.beginPath(); c.ellipse(sx + sh.x * rad * 0.5, sy + rad * 0.12, rad * 1.05, rad * 0.42, 0, 0, U.TAU); c.fill();
      c.fillStyle = U.rgba(tone, tone * 0.96, tone * 0.9, 1);
      c.beginPath(); c.ellipse(sx, sy - rad * 0.18, rad, rad * 0.55, 0, 0, U.TAU); c.fill();
      c.fillStyle = 'rgba(255,252,240,0.25)';
      c.beginPath(); c.ellipse(sx + rad * 0.15, sy - rad * 0.32, rad * 0.5, rad * 0.25, 0, 0, U.TAU); c.fill();
    }
    /* 草のかたまり：画面のすみ（手前の両わき） */
    var tufts = [];
    for (var t = 0; t < 70; t++) {
      var side = t % 2 ? 1 : -1, z2 = 4.2 + r() * 6;
      var x2 = side * (z2 * (V.W / f) * (0.32 + r() * 0.35)) + (side > 0 ? 1 : -1) * 0.4;
      tufts.push({ x: x2, z: z2 });
    }
    tufts.sort(function (a, b) { return b.z - a.z; });
    for (var q = 0; q < tufts.length; q++) {
      var tf = tufts[q], bx = V.sx(tf.x, tf.z), by = V.sy(0, tf.z), hh = f * (0.12 + r() * 0.16) / tf.z;
      var n = 10 + (r() * 8) | 0;
      for (var b = 0; b < n; b++) {
        var ang = (r() - 0.5) * 1.3, len = hh * (0.6 + r() * 0.6), ox = (r() - 0.5) * hh * 0.6;
        var tone2 = 0.75 + r() * 0.4;
        c.strokeStyle = U.rgba(118 * tone2, 120 * tone2, 64 * tone2, 0.95);
        c.lineWidth = Math.max(0.6, hh * 0.05);
        c.beginPath(); c.moveTo(bx + ox, by);
        c.quadraticCurveTo(bx + ox + Math.sin(ang) * len * 0.4, by - len * 0.6, bx + ox + Math.sin(ang) * len, by - len * Math.cos(ang));
        c.stroke();
      }
    }
    void W; void H; void cx; void cy; void E;
  }

  /* ---------- 杭とロープ（奥のものは背景へ、手前のものは毎フレーム） ---------- */
  function postScreen(p) {
    return { x: V.sx(p.x, p.z), yb: V.sy(0, p.z), yt: V.sy(p.h, p.z), w: V.f * 0.1 / p.z };
  }
  function drawPosts(c, near) {
    var sh = GY.sun.shadow(1), n = posts.length;
    /* ロープ */
    for (var i = 0; i < n; i++) {
      var a = posts[i], b = posts[(i + 1) % n];
      var isNear = (a.z + b.z) * 0.5 < V.vz;
      if (a.z < 1 || b.z < 1) continue;
      if (isNear !== near && near) continue;
      var ya = V.sy(a.h * 0.78, a.z), yb = V.sy(b.h * 0.78, b.z), xa = V.sx(a.x, a.z), xb = V.sx(b.x, b.z);
      var zm = (a.z + b.z) / 2, sag = V.f * 0.16 / zm;
      var lw = Math.max(0.7, V.f * 0.022 / zm);
      if (!near) {
        /* 地面に落ちるロープの影 */
        c.strokeStyle = 'rgba(60,56,50,0.12)'; c.lineWidth = lw * 1.4;
        var sa = { x: a.x + sh.x * a.h * 0.78, z: a.z + sh.z * a.h * 0.78 }, sb = { x: b.x + sh.x * b.h * 0.78, z: b.z + sh.z * b.h * 0.78 };
        c.beginPath(); c.moveTo(V.sx(sa.x, sa.z), V.sy(0, sa.z));
        c.quadraticCurveTo(V.sx((sa.x + sb.x) / 2, (sa.z + sb.z) / 2), V.sy(0, (sa.z + sb.z) / 2) + sag * 0.3, V.sx(sb.x, sb.z), V.sy(0, sb.z)); c.stroke();
        if (isNear) continue;
      }
      c.strokeStyle = 'rgba(206,196,176,0.95)'; c.lineWidth = lw;
      c.beginPath(); c.moveTo(xa, ya); c.quadraticCurveTo((xa + xb) / 2, (ya + yb) / 2 + sag * 2, xb, yb); c.stroke();
      c.strokeStyle = 'rgba(255,250,236,0.5)'; c.lineWidth = lw * 0.4;
      c.beginPath(); c.moveTo(xa, ya - lw * 0.25); c.quadraticCurveTo((xa + xb) / 2, (ya + yb) / 2 + sag * 2 - lw * 0.25, xb, yb - lw * 0.25); c.stroke();
    }
    /* 杭（奥から順に） */
    var list = posts.slice().sort(function (p, q) { return q.z - p.z; });
    for (var k = 0; k < list.length; k++) {
      var p = list[k];
      if (near && p.z >= V.vz) continue;
      var s = postScreen(p), w = Math.max(1.2, s.w);
      if (!near) {
        /* 影：太陽と反対（前・左）へ */
        var e = { x: p.x + sh.x * p.h, z: p.z + sh.z * p.h };
        c.fillStyle = 'rgba(56,52,46,0.3)';
        c.beginPath(); c.moveTo(s.x - w * 0.5, s.yb); c.lineTo(V.sx(e.x, e.z) - w * 0.3, V.sy(0, e.z));
        c.lineTo(V.sx(e.x, e.z) + w * 0.3, V.sy(0, e.z)); c.lineTo(s.x + w * 0.5, s.yb); c.fill();
        if (p.z < V.vz) continue;
      }
      var gr = c.createLinearGradient(s.x - w / 2, 0, s.x + w / 2, 0);
      gr.addColorStop(0, '#6a5a49'); gr.addColorStop(0.55, '#9d8a72'); gr.addColorStop(1, '#b8a68c');
      c.fillStyle = gr;
      c.fillRect(s.x - w / 2, s.yt, w, s.yb - s.yt);
      c.fillStyle = 'rgba(230,220,200,0.6)';
      c.fillRect(s.x - w / 2, s.yt, w, Math.max(1, w * 0.25));
      c.fillStyle = 'rgba(40,36,30,0.25)';
      c.fillRect(s.x - w / 2, s.yb - w * 0.3, w, w * 0.3);
    }
  }
  L.chanDist = chanDist;
  L.channels = channels;
})(window);
