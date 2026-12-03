/* ガラス吹き工房 — ガラスを1画素ずつ描く
   回転体を横から見ると、視線が通るガラスの厚さは
     T = 2√(R²−v²) − 2√(Ri²−v²)
   で正確に求まる。これを使って
   ・熱いとき：厚いところほど明るく光る（玉は真ん中が、ふくらんだ泡は縁が明るい）
   ・冷めたとき：厚いところほど色が濃く、うしろの光をその色に染めて通す
   の2枚を作り、「かけ算（multiply）」と「足し算（lighter）」で重ねる。 */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U, V = GB.view;

  var TMAX = 16, TN = 512, TK = TN / TMAX;            /* 厚さ → 表の番号 */
  var EN = 256;                                      /* 0..8 の exp(-x) 表 */
  var expT = new Float32Array(EN + 1);
  for (var i = 0; i <= EN; i++) expT[i] = Math.exp(-i * 8 / EN);
  var EK = EN / 8;

  /* 熱いガラスの光の色（温度の目安 0..1） */
  var HOT = [[0, 0, 0, 0], [0.22, 70, 6, 0], [0.42, 175, 24, 3], [0.58, 238, 58, 8], [0.72, 255, 104, 20], [0.85, 255, 160, 52], [0.95, 255, 214, 120], [1.1, 255, 244, 190]];
  function hotColor(t, out) {
    var k = 0;
    while (k < HOT.length - 2 && t > HOT[k + 1][0]) k++;
    var a = HOT[k], b = HOT[k + 1], q = U.clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    out[0] = a[1] + (b[1] - a[1]) * q; out[1] = a[2] + (b[2] - a[2]) * q; out[2] = a[3] + (b[3] - a[3]) * q;
    return out;
  }

  var D = GB.glassDraw = {
    cap: 0, cw: 0, ch: 0,
    tLR: new Float32Array(TN + 1), tLG: new Float32Array(TN + 1), tLB: new Float32Array(TN + 1),
    eL: new Float32Array(TN + 1),
    ramp: new Uint8Array(257 * 3),
    lastBox: null
  };

  function ensure(w, h) {
    if (w <= D.cw && h <= D.ch && D.bufT) return;
    D.cw = Math.max(w, D.cw, 64); D.ch = Math.max(h, D.ch, 64);
    D.bufT = U.makeCanvas(D.cw, D.ch); D.bufE = U.makeCanvas(D.cw, D.ch);
    D.cxT = D.bufT.getContext('2d'); D.cxE = D.bufE.getContext('2d');
    D.imT = D.cxT.createImageData(D.cw, D.ch); D.imE = D.cxE.createImageData(D.cw, D.ch);
  }

  /* 光の色の表：冷めぐあい tc で 赤 → オレンジ → 金色 → （透明） */
  function buildRamp(tc, heat) {
    var c = [0, 0, 0], gold = [250, 172, 38], ora = [255, 112, 16];
    for (var i = 0; i <= 256; i++) {
      var t = i / 256 * 1.1;
      hotColor(t, c);
      var r = c[0], gg = c[1], b = c[2];
      if (tc > 0) {
        /* 赤 → オレンジ（0〜0.4）→ 金色（0.4〜0.75） */
        var lum = Math.pow(Math.max(r, gg * 1.2, 1) / 255, 0.85);
        var k1 = U.sstep(0.0, 0.32, tc), k2 = U.sstep(0.3, 0.62, tc);
        var tr = U.lerp(U.lerp(r, ora[0] * lum, k1), gold[0] * lum, k2);
        var tg = U.lerp(U.lerp(gg, ora[1] * lum, k1), gold[1] * lum, k2);
        var tb = U.lerp(U.lerp(b, ora[2] * lum, k1), gold[2] * lum, k2);
        r = tr; gg = tg; b = tb;
      }
      D.ramp[i * 3] = Math.min(255, r * heat); D.ramp[i * 3 + 1] = Math.min(255, gg * heat); D.ramp[i * 3 + 2] = Math.min(255, b * heat);
    }
  }

  /* 表を作る：厚さ → 透過（r,g,b）と、光り方 */
  function buildLUT(look) {
    var sg = look.sigma, tc = look.tc, cool = U.sstep(0.6, 1, tc);
    var hotK = 0.95;   /* 熱いガラスはほとんど向こうが見えない */
    for (var i = 0; i <= TN; i++) {
      var T = i / TK;
      var hot = Math.exp(-hotK * T) * 0.14 + 0.02;
      D.tLR[i] = U.lerp(hot, Math.exp(-sg[0] * T * look.dens), cool);
      D.tLG[i] = U.lerp(hot, Math.exp(-sg[1] * T * look.dens), cool);
      D.tLB[i] = U.lerp(hot, Math.exp(-sg[2] * T * look.dens), cool);
      D.eL[i] = 1 - Math.exp(-0.55 * T);
    }
  }

  var ASN = 256, asinT = new Float32Array(ASN + 1);
  for (i = 0; i <= ASN; i++) asinT[i] = Math.asin(i / ASN * 2 - 1);
  var SINN = 1024, sinT = new Float32Array(SINN);
  for (i = 0; i < SINN; i++) sinT[i] = Math.sin(i / SINN * Math.PI * 2);
  var SINK = SINN / (Math.PI * 2);

  /* 列（軸方向）ごとの値 */
  var colR = new Float32Array(2048), colRi = new Float32Array(2048), colC = new Float32Array(2048), colNu = new Float32Array(2048), colIN = new Float32Array(2048), colF = new Float32Array(2048);

  /* ガラスを、軸にそった向きのバッファに描く（列 = 軸方向 u、行 = 横方向 v）。
     画面へは回転して貼る。fr: { ox, oy, ax, ay, s }  look: { phi, heat, emit, tc, sigma, dens, lights, amb, gq, spec, bg, refr } */
  D.render = function (ctx, G, fr, look) {
    var N = G.N, R = G.R, Ri = G.Ri, C = G.C, u0 = G.u0, u1 = G.u1;
    var ax = fr.ax, ay = fr.ay, px = -ay, py = ax, s = fr.s, ox = fr.ox, oy = fr.oy;
    var du = (u1 - u0) / (N - 1);
    var vmax = 0, vmin = 0;
    for (var i = 0; i < N; i++) { var hi = C[i] + R[i], lo = C[i] - R[i]; if (hi > vmax) vmax = hi; if (lo < vmin) vmin = lo; }
    vmax += 0.08; vmin -= 0.08;
    var lenU = u1 - u0, lenV = vmax - vmin;
    var gq = look.gq || V.gq, budget = look.maxPix || 90000 * Math.min(1, V.quality);
    if (lenU * lenV * s * s * gq * gq > budget) gq = Math.sqrt(budget / (lenU * lenV * s * s));
    var k = s * gq;                                    /* 1cm が何バッファ画素か */
    var bw = Math.max(1, Math.ceil(lenU * k) + 1), bh = Math.max(1, Math.ceil(lenV * k) + 1);
    if (bw > 2040) { bw = 2040; k = (bw - 1) / lenU; bh = Math.max(1, Math.ceil(lenV * k) + 1); }
    gq = k / s;
    ensure(bw, bh);
    buildLUT(look);
    buildRamp(look.tc, 1);
    var dT = D.imT.data, dE = D.imE.data, cw = D.cw;
    var dT32 = D.t32 || (D.t32 = new Uint32Array(dT.buffer)), dE32 = D.e32 || (D.e32 = new Uint32Array(dE.buffer));
    if (D.t32.buffer !== dT.buffer) { D.t32 = dT32 = new Uint32Array(dT.buffer); D.e32 = dE32 = new Uint32Array(dE.buffer); }
    for (var jj = 0; jj < bh; jj++) { var b0 = jj * cw; dT32.fill(0, b0, b0 + bw); dE32.fill(0, b0, b0 + bw); }
    var tLR = D.tLR, tLG = D.tLG, tLB = D.tLB, eL = D.eL, ramp = D.ramp;
    var invDu = 1 / du, ik = 1 / k;
    var emit = look.emit, heat = look.heat, phi = look.phi, tc = look.tc;
    var lights = look.lights, nl = lights.length, amb = look.amb, specK = look.spec;
    var cords = look.cords === undefined ? 1 : look.cords;
    var cool = U.sstep(0.6, 1, tc);
    var hotSpec = 0.6 + 0.4 * cool;
    var innerK = 0.25 * cool;
    var bg = look.bg, bgd = bg ? bg.data : null, bgw = bg ? bg.w : 0, bgh = bg ? bg.h : 0, bgs = bg ? bg.k : 1, refr = look.refr || 0;
    var doEmit = emit > 0.003;
    /* 列ごとの値を先に求める */
    for (i = 0; i < bw; i++) {
      var uu = u0 + (i + 0.5) * ik, f = (uu - u0) * invDu, i0 = f | 0;
      if (i0 > N - 2) i0 = N - 2; if (i0 < 0) i0 = 0;
      var t = f - i0;
      var Rv = R[i0] + (R[i0 + 1] - R[i0]) * t;
      colR[i] = Rv; colRi[i] = Ri[i0] + (Ri[i0 + 1] - Ri[i0]) * t; colC[i] = C[i0] + (C[i0 + 1] - C[i0]) * t;
      var nu = -Rv * (R[i0 + 1] - R[i0]) * invDu;
      colNu[i] = nu; colIN[i] = 1 / Math.sqrt(nu * nu + Rv * Rv + 1e-6); colF[i] = f;
    }
    var X0 = ox + ax * u0 * s + px * vmax * s, Y0 = oy + ay * u0 * s + py * vmax * s;   /* バッファ (0,0) の画面位置 */
    for (var j = 0; j < bh; j++) {
      var v = vmax - (j + 0.5) * ik, row = j * cw;
      for (i = 0; i < bw; i++) {
        Rv = colR[i];
        if (Rv <= 0.001) continue;
        var vv = v - colC[i], av = vv < 0 ? -vv : vv;
        var cov = (Rv - av) * k + 0.5;
        if (cov <= 0) continue;
        if (cov > 1) cov = 1;
        var o = (row + i) * 4;
        var Riv = colRi[i];
        var q = Rv * Rv - vv * vv; if (q < 0) q = 0;
        var zf = Math.sqrt(q);
        var Tin = 0, zi = 0;
        if (av < Riv) { zi = Math.sqrt(Riv * Riv - vv * vv); Tin = 2 * zi; }
        var T = 2 * zf - Tin;
        var ti = (T * TK) | 0; if (ti > TN) ti = TN; else if (ti < 0) ti = 0;
        /* 表の向き */
        var inv = colIN[i];
        nu = colNu[i];
        var nx = (nu * ax + vv * px) * inv, ny = (nu * ay + vv * py) * inv, nz = zf * inv;
        /* 筋 */
        var qa = vv / Rv; if (qa > 1) qa = 1; else if (qa < -1) qa = -1;
        var ang = asinT[((qa + 1) * 128) | 0];
        var sa = (ang * 6 + phi + colF[i] * 0.045) * SINK;
        var cord = cords * (0.5 + 0.5 * sinT[(sa | 0) & 1023]);
        cord = cord * cord * cord;
        var tr = tLR[ti], tg = tLG[ti], tb = tLB[ti];
        var shade = 1 - cord * 0.08 * cool;
        if (bgd) {
          /* うしろの景色を、ガラスの向きと厚さでずらして見る（屈折） */
          var sxp = X0 + (ax * (i + 0.5) - px * (j + 0.5)) / gq, syp = Y0 + (ay * (i + 0.5) - py * (j + 0.5)) / gq;
          var off = refr * (T < 2.5 ? T : 2.5) * s;
          var bx = ((sxp + nx * off) * bgs) | 0, by = ((syp + ny * off) * bgs) | 0;
          if (bx < 0) bx = 0; else if (bx >= bgw) bx = bgw - 1; if (by < 0) by = 0; else if (by >= bgh) by = bgh - 1;
          var bo = (by * bgw + bx) * 4;
          dT[o] = bgd[bo] * tr * shade; dT[o + 1] = bgd[bo + 1] * tg * shade; dT[o + 2] = bgd[bo + 2] * tb * shade;
        } else {
          dT[o] = 255 * tr * shade; dT[o + 1] = 255 * tg * shade; dT[o + 2] = 255 * tb * shade;
        }
        dT[o + 3] = 255 * cov;
        var er = 0, eg = 0, eb = 0;
        if (doEmit) {
          var tau = heat * (0.24 + 0.82 * eL[ti]) * (1 + (cord - 0.3) * 0.045);
          var ri3 = tau * 232.7 | 0; if (ri3 > 256) ri3 = 256; ri3 *= 3;
          er = ramp[ri3] * emit; eg = ramp[ri3 + 1] * emit; eb = ramp[ri3 + 2] * emit;
        }
        var rx = 2 * nz * nx, ry = 2 * nz * ny;
        var fr5 = 1 - nz, fr2 = fr5 * fr5; fr5 = fr2 * fr2 * fr5;
        var fres = 0.06 + 0.94 * fr5;
        var sr = amb[0] * fres, sg2 = amb[1] * fres, sb = amb[2] * fres;
        var fk = (0.25 + 4.5 * fres) * hotSpec;
        for (var kk = 0; kk < nl; kk++) {
          var L = lights[kk], ex1 = (rx - L.x) / L.wx, ey1 = (ry - L.y) / L.wy, e2 = (ex1 * ex1 + ey1 * ey1) * EK;
          if (e2 < EN) { var h = expT[e2 | 0] * L.i * fk; sr += L.r * h; sg2 += L.g * h; sb += L.b * h; }
        }
        /* 中の奥の面の映りこみ（中が空っぽに見える） */
        if (Tin > 0 && innerK > 0) {
          var zr = zi / (Riv + 1e-4), qv = -vv / (Riv + 1e-4);
          var rx2 = 2 * zr * qv * px, ry2 = 2 * zr * qv * py;
          var tt = (tr + tg + tb) * 0.33 * innerK;
          for (kk = 0; kk < nl; kk++) {
            L = lights[kk]; ex1 = (rx2 - L.x) / L.wx; ey1 = (ry2 - L.y) / L.wy; e2 = (ex1 * ex1 + ey1 * ey1) * EK;
            if (e2 < EN) { h = expT[e2 | 0] * L.i * tt; sr += L.r * h; sg2 += L.g * h; sb += L.b * h; }
          }
        }
        er += sr * specK; eg += sg2 * specK; eb += sb * specK;
        dE[o] = er * cov; dE[o + 1] = eg * cov; dE[o + 2] = eb * cov; dE[o + 3] = 255;
      }
    }
    D.cxT.putImageData(D.imT, 0, 0, 0, 0, bw, bh);
    D.cxE.putImageData(D.imE, 0, 0, 0, 0, bw, bh);
    /* バッファ → 画面（CSS px）の変換 */
    var box = { bw: bw, bh: bh, a: ax / gq, b: ay / gq, c: -px / gq, d: -py / gq, e: X0, f: Y0, gq: gq };
    if (ctx) D.blit(ctx, box);
    D.lastBox = box;
    return box;
  };

  D.blit = function (ctx, box, tx, ty) {
    var dpr = V.dpr;
    ctx.save();
    ctx.setTransform(box.a * dpr, box.b * dpr, box.c * dpr, box.d * dpr, (box.e + (tx || 0)) * dpr, (box.f + (ty || 0)) * dpr);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(D.bufT, 0, 0, box.bw, box.bh, 0, 0, box.bw, box.bh);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(D.bufE, 0, 0, box.bw, box.bh, 0, 0, box.bw, box.bh);
    ctx.restore();
  };

  /* 棚に置く花瓶：2枚の絵を作りおく */
  D.bake = function (G, fr, look) {
    var box = D.render(null, G, fr, look);
    if (!box) return null;
    var t = U.makeCanvas(box.bw, box.bh), e = U.makeCanvas(box.bw, box.bh);
    t.getContext('2d').drawImage(D.bufT, 0, 0, box.bw, box.bh, 0, 0, box.bw, box.bh);
    e.getContext('2d').drawImage(D.bufE, 0, 0, box.bw, box.bh, 0, 0, box.bw, box.bh);
    return { t: t, e: e, box: box, opaque: !!look.bg };
  };
  /* 作りおいた花瓶を c に描く（c は CSS px の座標系） */
  D.drawSprite = function (c, spr, dpr) {
    var b = spr.box;
    c.save();
    c.setTransform(b.a * dpr, b.b * dpr, b.c * dpr, b.d * dpr, b.e * dpr, b.f * dpr);
    c.globalCompositeOperation = spr.opaque ? 'source-over' : 'multiply';
    c.drawImage(spr.t, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.drawImage(spr.e, 0, 0);
    c.restore();
  };

  D.hotColor = hotColor;
})(window);
