/* 干潮と満潮 — 砂を1枚の絵に焼く（乾いた浜・濡れた砂の光沢・さざなみの陰影・水たまり・水路・足あと・貝がら）
   起動直後は手前（下）の行から少しずつ焼く。焼けるまでは格子から作った粗い絵を下に敷く。 */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, T = TD.ter, SUN = TD.SUN, SKY = TD.sky;
  var sstep = U.sstep, pn = U.pn, sqrt = Math.sqrt, exp = Math.exp;

  /* sRGB ⇔ 直線（γ=2 の近似で軽く） */
  var LIN = new Float32Array(256);
  for (var i = 0; i < 256; i++) LIN[i] = (i / 255) * (i / 255);
  TD.LIN = LIN;

  /* 空の映り込み（直線の色を out へ） */
  var R2D = 180 / Math.PI;
  function skyLin(az, el, o) {
    var ei = (el * R2D * 10) | 0; if (ei < 0) ei = 0; else if (ei > 699) ei = 699;
    var ai = ((az * R2D + 50) * 2 + 0.5) | 0; if (ai < 0) ai = 0; else if (ai > 200) ai = 200;
    var k = (ei * 201 + ai) * 3, t = SKY.tab;
    o[0] = LIN[t[k]]; o[1] = LIN[t[k + 1]]; o[2] = LIN[t[k + 2]];
    return o;
  }
  TD.skyLin = skyLin;

  var S = TD.sand = {
    canvas: null, ctx: null, sd: 1, sw: 0, sh: 0, y0: 0, row: -1, done: false, ph: null,
    start: function (G) {
      this.G = G;
      var W = V.W, H = V.H;
      this.y0 = G.y0;
      /* 砂の解像度：画面の解像度まで、ただし 260万画素まで */
      var sd = Math.min(V.dpr, 2);
      var lim = sqrt(2.6e6 * V.quality / (W * (H - this.y0)));
      sd = Math.max(0.75, Math.min(sd, lim));
      this.sd = sd;
      this.sw = Math.ceil(W * sd); this.sh = Math.ceil((H - this.y0) * sd);
      this.canvas = U.makeCanvas(this.sw, this.sh);
      this.ctx = this.canvas.getContext('2d');
      this.row = this.sh - 1; this.done = false;
      this.hA = new Float32Array(this.sw); this.hB = new Float32Array(this.sw); this.hC = new Float32Array(this.sw);
      this.rA = new Float32Array(this.sw); this.rB = new Float32Array(this.sw); this.rC = new Float32Array(this.sw);
      this.zA = 0; this.zB = 0; this.zC = 0;
      this.hasB = false;
      this.buildPlaceholder(G);
    },
    /* 格子からの粗い絵 */
    buildPlaceholder: function (G) {
      var c = this.ph = U.makeCanvas(G.bw, G.bh), x = c.getContext('2d');
      var img = x.createImageData(G.bw, G.bh), d = img.data;
      for (var i = 0; i < G.N; i++) {
        var hh = G.h[i], wet = sstep(T.L_HIGH + 0.1, T.L_HIGH - 0.02, hh), k = i * 4;
        var pud = G.top[i] > hh + 0.003 ? 1 : 0;
        d[k] = 214 - 90 * wet - 20 * pud; d[k + 1] = 196 - 84 * wet - 6 * pud; d[k + 2] = 160 - 66 * wet + 20 * pud; d[k + 3] = 255;
      }
      x.putImageData(img, 0, 0);
    },
    /* 1行ぶんの高さ */
    rowHeights: function (r, out, rip) {
      var sd = this.sd, sy = this.y0 + (r + 0.5) / sd;
      var z = cam.rowZ(sy), t = cam.rowT(sy);
      var fz = Math.abs(cam.rowZ(sy + 0.5 / sd) - cam.rowZ(sy - 0.5 / sd)), fx = t / cam.f / sd;
      T.chanRow(z);
      var near = z < 34;
      for (var c = 0; c < this.sw; c++) {
        var a = ((c + 0.5) / sd - cam.cx) / cam.f, x = t * a;
        var h = z > 6000 ? -40 : T.height(x, z, fx, fz);
        if (near && fx < 0.03) h += T.footDent(x, z) * (1 - sstep(0.012, 0.03, fx));
        out[c] = h; rip[c] = T.info.rip;
      }
      return z;
    },
    /* 時間の許すかぎり焼く */
    step: function (budget) {
      if (this.done) return;
      var t0 = performance.now(), sw = this.sw, ctx = this.ctx;
      if (!this.hasB) {
        this.zC = this.rowHeights(this.row + 1, this.hC, this.rC);
        this.zB = this.rowHeights(this.row, this.hB, this.rB);
        this.hasB = true;
      }
      var img = ctx.createImageData(sw, 1);
      while (this.row >= 0) {
        var r = this.row;
        this.zA = this.rowHeights(r - 1, this.hA, this.rA);
        this.shadeRow(r, img.data);
        ctx.putImageData(img, 0, r);
        /* 行をずらす */
        var th = this.hC; this.hC = this.hB; this.hB = this.hA; this.hA = th;
        var tr = this.rC; this.rC = this.rB; this.rB = this.rA; this.rA = tr;
        this.zC = this.zB; this.zB = this.zA;
        this.row--;
        if (performance.now() - t0 > budget) break;
      }
      if (this.row < 0) { this.done = true; this.ph = null; }
    },
    finish: function () { while (!this.done) this.step(1e9); }
  };

  var sky = [0, 0, 0], sky0 = [0, 0, 0];
  S.shadeRow = function (r, d) {
    var sd = this.sd, sw = this.sw, G = this.G;
    var sy = this.y0 + (r + 0.5) / sd, b = (sy - cam.cy) / cam.f;
    var z = this.zB, t = cam.rowT(sy);
    var fx = t / cam.f / sd;
    var dzz = this.zA - this.zC; if (dzz < 1e-4) dzz = 1e-4;
    var hA = this.hA, hB = this.hB, hC = this.hC, rB = this.rB;
    var dyv = -b * cam.cosp - cam.sinp, dzv = -b * cam.sinp + cam.cosp;
    var LH = T.L_HIGH;
    /* 格子の行（たまり水の高さの補間用） */
    var gy = (sy - G.y0) * G.ws - 0.5, gy0 = Math.floor(gy), gfy = gy - gy0;
    if (gy0 < 0) { gy0 = 0; gfy = 0; } if (gy0 > G.bh - 2) { gy0 = G.bh - 2; gfy = 1; }
    var pool = G.pool, pdep = G.pdep, bw = G.bw, farPool = dzz > 0.3;
    var nearDetail = fx < 0.02;
    T.chanRow(z);
    for (var c = 0; c < sw; c++) {
      var a = ((c + 0.5) / sd - cam.cx) / cam.f, x = t * a;
      var h = hB[c];
      /* 法線 */
      var hl = c > 0 ? hB[c - 1] : h, hr = c < sw - 1 ? hB[c + 1] : h;
      var gx = (hr - hl) / (2 * fx), gz = (hA[c] - hC[c]) / dzz;
      var nx = -gx, ny = 1, nz = -gz, nl = 1 / sqrt(nx * nx + 1 + nz * nz);
      nx *= nl; ny = nl; nz *= nl;
      /* 視線 */
      var vl = 1 / sqrt(a * a + dyv * dyv + dzv * dzv), vx = a * vl, vy = dyv * vl, vz = dzv * vl;
      /* たまり水 */
      var gxp = (c + 0.5) / sd * G.ws - 0.5, gx0 = Math.floor(gxp), gfx = gxp - gx0;
      if (gx0 < 0) { gx0 = 0; gfx = 0; } if (gx0 > bw - 2) { gx0 = bw - 2; gfx = 1; }
      /* 近く：格子の水たまりの水面（まわりの最大）より低ければ水。遠く：深さをなめらかに補間 */
      var k0 = gy0 * bw + gx0, water;
      if (farPool) {
        water = (pdep[k0] * (1 - gfx) + pdep[k0 + 1] * gfx) * (1 - gfy) + (pdep[k0 + bw] * (1 - gfx) + pdep[k0 + bw + 1] * gfx) * gfy - 0.0015 - 0.0012 * Math.min(8, dzz);
      } else {
        var F = pool[k0];
        if (pool[k0 + 1] > F) F = pool[k0 + 1]; if (pool[k0 + bw] > F) F = pool[k0 + bw]; if (pool[k0 + bw + 1] > F) F = pool[k0 + bw + 1];
        water = F - h;
      }

      /* 砂の色（直線） */
      var nse = nearDetail ? pn(x * 3.1, z * 3.3) * 0.5 + pn(x * 17, z * 15) * 0.5 : pn(x * 0.7, z * 0.6);
      var wetLine = LH + 0.06 + 0.05 * pn(x * 0.35, 3.1) + 0.02 * pn(x * 1.7, 1.2) + 0.01 * nse;
      var damp = sstep(wetLine + 0.03, wetLine - 0.04, h);
      var wet = damp * (0.55 + 0.45 * sstep(LH - 0.02, LH - 0.22, h));
      var mud = sstep(60, 200, z) * 0.6 + 0.25 * sstep(0.2, 0.6, pn(x / 25, z / 30));
      var ar = 0.60 + 0.05 * nse, ag = 0.50 + 0.04 * nse, ab = 0.36 + 0.03 * nse;
      /* 濡れると暗くなる */
      var wr = 0.25 - 0.05 * mud, wg = 0.205 - 0.035 * mud, wb = 0.145 - 0.02 * mud;
      wr += 0.03 * nse; wg += 0.025 * nse; wb += 0.02 * nse;
      ar += (wr - ar) * wet; ag += (wg - ag) * wet; ab += (wb - ab) * wet;
      /* 満潮線の打ち上げもの（海藻のかけら） */
      if (nearDetail) {
        var wl = LH + 0.035 + 0.02 * pn(x * 0.3, 7.7);
        var band = sstep(0.035, 0.0, Math.abs(h - wl));
        if (band > 0) {
          var bits = sstep(0.25, 0.55, pn(x * 9.0, z * 8.0) + 0.6 * pn(x * 30, z * 27));
          var m = band * bits * 0.85;
          ar += (0.08 - ar) * m; ag += (0.075 - ag) * m; ab += (0.05 - ab) * m;
        }
        /* 貝がら */
        var sx0 = Math.floor(x / 0.3), sz0 = Math.floor(z / 0.3), hs = U.hash2(sx0 + 0.31, sz0 + 0.77);
        if (hs < 0.22 && z < 26) {
          var cxs = (sx0 + 0.2 + 0.6 * U.hash2(sx0, sz0 + 1.3)) * 0.3, czs = (sz0 + 0.2 + 0.6 * U.hash2(sx0 + 2.1, sz0)) * 0.3;
          var rs = 0.010 + 0.014 * U.hash2(sx0 + 5, sz0 + 5), an = hs * 40;
          var ddx = x - cxs, ddz = z - czs, uu = (ddx * Math.cos(an) + ddz * Math.sin(an)) / rs, vv = (-ddx * Math.sin(an) + ddz * Math.cos(an)) / (rs * 0.72);
          var q = uu * uu + vv * vv;
          if (q < 1) {
            var kind = U.hash2(sx0 + 9, sz0 + 9), sr, sg, sb;
            if (kind < 0.45) { sr = 0.80; sg = 0.76; sb = 0.68; }          /* 白い二枚貝 */
            else if (kind < 0.7) { sr = 0.72; sg = 0.55; sb = 0.50; }      /* うす桃 */
            else if (kind < 0.88) { sr = 0.06; sg = 0.07; sb = 0.10; }     /* ムラサキイガイ */
            else { sr = 0.55; sg = 0.48; sb = 0.38; }                       /* 巻き貝 */
            var ring = 0.75 + 0.25 * Math.cos(sqrt(q) * 14 + kind * 9);
            var edgeS = sstep(1, 0.75, q);
            ar += (sr * ring - ar) * edgeS; ag += (sg * ring - ag) * edgeS; ab += (sb * ring - ab) * edgeS;
            nx *= 0.3; nz *= 0.3; ny = 1;
          }
        }
      }

      /* 浜の斜面：寄せ波の跡の細い線（カスプで弧になる）と、引き波の細い筋 */
      var face = sstep(LH + 0.02, LH - 0.05, h) * sstep(LH - 0.42, LH - 0.30, h);
      var seep = 0;
      if (face > 0 && nearDetail) {
        var cusp = 0.05 * Math.abs(Math.sin(x * Math.PI / 9.5 + 0.4 * pn(x * 0.05, 2.0)));
        var hu = (h + cusp + 0.012 * pn(x * 0.35, 5.5) + 0.003 * pn(x * 3, z * 3)) / 0.055;
        var li = Math.floor(hu), fr0 = hu - li;
        var lineK = (0.4 + 0.6 * U.hash(li * 3.7)) * face;
        var ln = sstep(0.10, 0.0, fr0) * lineK, lit2 = sstep(0.0, 0.10, fr0) * sstep(0.22, 0.10, fr0) * lineK;
        ar *= 1 - 0.22 * ln; ag *= 1 - 0.24 * ln; ab *= 1 - 0.26 * ln;
        ar *= 1 + 0.10 * lit2; ag *= 1 + 0.10 * lit2; ab *= 1 + 0.08 * lit2;
        /* 引き波の筋（斜面の下の方） */
        var rl = Math.abs(pn(x * 2.2 + 0.6 * pn(z * 0.8, x * 0.3), z * 0.35 + 4.0));
        var rill = sstep(0.06, 0.0, rl) * sstep(LH - 0.12, LH - 0.30, h) * face;
        ar *= 1 - 0.11 * rill; ag *= 1 - 0.11 * rill; ab *= 1 - 0.10 * rill;
        /* 斜面のすそは地下水がしみ出して鏡のよう */
        seep = sstep(LH - 0.18, LH - 0.36, h) * face;
      }
      /* 光：空の明るさ ＋ 低い太陽 */
      var ndl = nx * SUN.x + ny * SUN.y + nz * SUN.z; if (ndl < 0) ndl = 0;
      var amb = 0.40 + 0.25 * ny;
      var lr = 0.40 * amb + 1.70 * ndl, lg = 0.45 * amb + 1.42 * ndl, lb = 0.58 * amb + 1.08 * ndl;
      var cr = ar * lr, cg = ag * lg, cb = ab * lb;

      /* 濡れた面の光沢（空が映る） */
      if (wet > 0.01 || water > 0.0015) {
        var gloss, fr;
        var trough = rB[c] < -0.0012 ? sstep(-0.0012, -0.0035, rB[c]) : 0;
        var film = sstep(-0.05, 0.4, pn(x / 3.2 + 4.4, z / 2.7 + 1.9)) * sstep(LH - 0.02, LH - 0.3, h);
        trough *= film;
        if (water > 0.0015) {
          /* 水たまり・水路：鏡のように平らな水面 */
          var dep = water, cosi = -vy, fw = 1 - cosi; fw = fw * fw * fw * fw * fw;
          fr = 0.02 + 0.98 * fw;
          skyLin(Math.atan2(vx, vz), Math.asin(-vy), sky);
          var tr = exp(-dep / 0.35), edge = sstep(0.0015, 0.008, water);
          var br = cr * 0.75 * tr + 0.045 * (1 - tr), bg = cg * 0.8 * tr + 0.075 * (1 - tr), bb = cb * 0.82 * tr + 0.075 * (1 - tr);
          var mr = br * (1 - fr) + sky[0] * fr, mg = bg * (1 - fr) + sky[1] * fr, mb = bb * (1 - fr) + sky[2] * fr;
          cr += (mr - cr) * edge; cg += (mg - cg) * edge; cb += (mb - cb) * edge;
        } else {
          /* 濡れた砂：面ごとに空を映す（ざらつきで弱め、くぼみの水膜は強め） */
          var dv = vx * nx + vy * ny + vz * nz;
          var rx = vx - 2 * dv * nx, ry = vy - 2 * dv * ny, rz = vz - 2 * dv * nz;
          if (ry < 0.002) ry = 0.002;
          var ci = -dv; if (ci < 0) ci = 0;
          var f5 = 1 - ci; f5 = f5 * f5 * f5 * f5 * f5;
          fr = 0.02 + 0.98 * f5;
          gloss = (0.5 + 0.5 * Math.max(trough, film * 0.75, seep * 0.9)) * wet;
          /* 凸面は早く乾いて光らない */
          gloss *= 1 - 0.5 * sstep(0.0, 0.004, rB[c]);
          skyLin(Math.atan2(rx, rz), Math.asin(ry), sky);
          var kf = fr * gloss;
          /* くぼみの水膜は下の砂も少し暗く */
          var dk = 1 - 0.25 * Math.max(trough, seep * 0.6);
          cr = cr * dk * (1 - kf) + sky[0] * kf; cg = cg * dk * (1 - kf) + sky[1] * kf; cb = cb * dk * (1 - kf) + sky[2] * kf;
          /* 太陽のきらめき（面が太陽の方を向いた所） */
          var sd2 = rx * SUN.x + ry * SUN.y + rz * SUN.z;
          if (sd2 > 0.985) { var sp = (sd2 - 0.985) / 0.015; sp = sp * sp * 1.6 * gloss; cr += sp; cg += sp * 0.88; cb += sp * 0.7; }
        }
      }
      /* 遠くはもやにかすむ */
      var dist = t * sqrt(a * a + 1);
      var fog = 1 - exp(-dist / 1400);
      if (fog > 0.01) {
        skyLin(Math.atan2(vx, vz), 0.002, sky0);
        cr += (sky0[0] - cr) * fog; cg += (sky0[1] - cg) * fog; cb += (sky0[2] - cb) * fog;
      }
      var k = c * 4, n = (U.hash2(c, r) - 0.5) * 0.004;
      cr += n; cg += n; cb += n;
      d[k] = cr > 1 ? 255 : cr < 0 ? 0 : sqrt(cr) * 255;
      d[k + 1] = cg > 1 ? 255 : cg < 0 ? 0 : sqrt(cg) * 255;
      d[k + 2] = cb > 1 ? 255 : cb < 0 ? 0 : sqrt(cb) * 255;
      d[k + 3] = 255;
    }
  };

  S.draw = function (ctx) {
    var W = V.W, y0 = this.y0, hh = V.H - y0 + 1;
    if (this.ph) ctx.drawImage(this.ph, 0, y0, W, this.G.bh / this.G.ws);
    ctx.drawImage(this.canvas, 0, y0, W, this.sh / this.sd);
  };
})(window);
