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
      var hot = Math.exp(-hotK * T) * 0.3 + 0.04;
      D.tLR[i] = U.lerp(hot, Math.exp(-sg[0] * T * look.dens), cool);
      D.tLG[i] = U.lerp(hot, Math.exp(-sg[1] * T * look.dens), cool);
      D.tLB[i] = U.lerp(hot, Math.exp(-sg[2] * T * look.dens), cool);
      D.eL[i] = 1 - Math.exp(-0.55 * T);
    }
  }

  /* fr: { ox, oy, ax, ay, s }  look: { phi, heat, emit, tc, sigma, dens, lights, amb, gq, spec, clip } */
  D.render = function (ctx, G, fr, look) {
    var N = G.N, R = G.R, Ri = G.Ri, C = G.C, u0 = G.u0, u1 = G.u1;
    var ax = fr.ax, ay = fr.ay, px = -ay, py = ax, s = fr.s, ox = fr.ox, oy = fr.oy;
    /* 範囲 */
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, du = (u1 - u0) / (N - 1);
    for (var i = 0; i < N; i += 2) {
      var u = u0 + du * i, cx = ox + ax * u * s, cy = oy + ay * u * s, rr = (R[i] + 0.1) * s;
      var c1 = C[i] * s;
      var ex = Math.abs(px) * rr, ey = Math.abs(py) * rr;
      var mx = cx + px * c1, my = cy + py * c1;
      if (mx - ex < x0) x0 = mx - ex; if (mx + ex > x1) x1 = mx + ex;
      if (my - ey < y0) y0 = my - ey; if (my + ey > y1) y1 = my + ey;
    }
    var clip = look.clip || { x0: 0, y0: 0, x1: V.W, y1: V.H };
    x0 = Math.max(clip.x0, Math.floor(x0 - 3)); y0 = Math.max(clip.y0, Math.floor(y0 - 3));
    x1 = Math.min(clip.x1, Math.ceil(x1 + 3)); y1 = Math.min(clip.y1, Math.ceil(y1 + 3));
    if (x1 <= x0 || y1 <= y0) return null;
    var gq = look.gq || V.gq, budget = look.maxPix || 115000;
    if ((x1 - x0) * (y1 - y0) * gq * gq > budget) gq = Math.sqrt(budget / ((x1 - x0) * (y1 - y0)));
    var bw = Math.max(1, Math.ceil((x1 - x0) * gq)), bh = Math.max(1, Math.ceil((y1 - y0) * gq));
    ensure(bw, bh);
    buildLUT(look);
    buildRamp(look.tc, 1);
    var dT = D.imT.data, dE = D.imE.data, cw = D.cw;
    var tLR = D.tLR, tLG = D.tLG, tLB = D.tLB, eL = D.eL, ramp = D.ramp;
    var invDu = 1 / du, sx = (x1 - x0) / bw, sy = (y1 - y0) / bh, aa = s / sx;   /* 1cm が何バッファ画素か */
    var emit = look.emit, heat = look.heat, phi = look.phi, tc = look.tc;
    var lights = look.lights, nl = lights.length, amb = look.amb, specK = look.spec;
    var cords = look.cords === undefined ? 1 : look.cords;
    var cool = U.sstep(0.6, 1, tc);
    var hotSpec = 0.6 + 0.4 * cool;
    var bg = look.bg, bgd = bg ? bg.data : null, bgw = bg ? bg.w : 0, bgh = bg ? bg.h : 0, bgs = bg ? bg.k : 1, refr = look.refr || 0;
    var innerK = 0.25 * cool;

    for (var j = 0; j < bh; j++) {
      var syp = y0 + (j + 0.5) * sy, dy = syp - oy;
      var row = j * cw * 4;
      for (var ii = 0; ii < bw; ii++) {
        var o = row + ii * 4;
        var sxp = x0 + (ii + 0.5) * sx, dx = sxp - ox;
        var uu = (dx * ax + dy * ay) / s;
        if (uu <= u0 || uu >= u1) { dT[o] = 255; dT[o + 1] = 255; dT[o + 2] = 255; dT[o + 3] = 0; dE[o] = 0; dE[o + 1] = 0; dE[o + 2] = 0; dE[o + 3] = 0; continue; }
        var f = (uu - u0) * invDu, i0 = f | 0; if (i0 > N - 2) i0 = N - 2;
        var t = f - i0;
        var Rv = R[i0] + (R[i0 + 1] - R[i0]) * t;
        var vv = (dx * px + dy * py) / s - (C[i0] + (C[i0 + 1] - C[i0]) * t);
        var av = vv < 0 ? -vv : vv;
        var cov = (Rv - av) * aa + 0.5;
        if (cov <= 0) { dT[o] = 255; dT[o + 1] = 255; dT[o + 2] = 255; dT[o + 3] = 0; dE[o] = 0; dE[o + 1] = 0; dE[o + 2] = 0; dE[o + 3] = 0; continue; }
        if (cov > 1) cov = 1;
        var Riv = Ri[i0] + (Ri[i0 + 1] - Ri[i0]) * t;
        var q = Rv * Rv - vv * vv; if (q < 0) q = 0;
        var zf = Math.sqrt(q);
        var Tin = 0, zi = 0;
        if (av < Riv) { zi = Math.sqrt(Riv * Riv - vv * vv); Tin = 2 * zi; }
        var T = 2 * zf - Tin;
        var ti = (T * TK) | 0; if (ti > TN) ti = TN; if (ti < 0) ti = 0;
        /* 表の向き（外側の手前の面） */
        var dR = (R[i0 + 1] - R[i0]) * invDu;
        var nu = -Rv * dR, nv = vv, nz = zf;
        var nl2 = Math.sqrt(nu * nu + nv * nv + nz * nz) || 1;
        nu /= nl2; nv /= nl2; nz /= nl2;
        var nx = nu * ax + nv * px, ny = nu * ay + nv * py;
        /* 筋（すじ）：回すと流れて見える */
        var ang = Math.asin(U.clamp(vv / (Rv + 1e-4), -1, 1));
        var cord = cords * (0.5 + 0.5 * Math.sin(ang * 6 + phi + f * 0.045));
        cord = cord * cord * cord;
        /* 透過（かけ算） */
        var tr = tLR[ti], tg = tLG[ti], tb = tLB[ti];
        var shade = 1 - cord * 0.08 * cool;
        if (bgd) {
          /* うしろの景色を、ガラスの向きと厚さでずらして見る（屈折） */
          var off = refr * (T < 2.5 ? T : 2.5) * s;
          var bx = ((sxp + nx * off) * bgs) | 0, by = ((syp + ny * off) * bgs) | 0;
          if (bx < 0) bx = 0; if (bx >= bgw) bx = bgw - 1; if (by < 0) by = 0; if (by >= bgh) by = bgh - 1;
          var bo = (by * bgw + bx) * 4;
          dT[o] = bgd[bo] * tr * shade; dT[o + 1] = bgd[bo + 1] * tg * shade; dT[o + 2] = bgd[bo + 2] * tb * shade; dT[o + 3] = 255 * cov;
        } else {
          dT[o] = 255 * (tr * shade); dT[o + 1] = 255 * (tg * shade); dT[o + 2] = 255 * (tb * shade); dT[o + 3] = 255 * cov;
        }
        /* 光（足し算）：熱の光 + 映りこみ */
        var er = 0, eg = 0, eb = 0;
        if (emit > 0.003) {
          var tau = heat * (0.24 + 0.82 * eL[ti]) * (1 + (cord - 0.3) * 0.045);
          var ri3 = Math.min(256, (tau / 1.1 * 256) | 0) * 3;
          er = ramp[ri3] * emit; eg = ramp[ri3 + 1] * emit; eb = ramp[ri3 + 2] * emit;
        }
        var rx = 2 * nz * nx, ry = 2 * nz * ny;
        var fr5 = 1 - nz; fr5 = fr5 * fr5; fr5 = fr5 * fr5 * (1 - nz);
        var fres = 0.06 + 0.94 * fr5;
        var sr = amb[0] * fres, sg = amb[1] * fres, sb = amb[2] * fres;
        for (var k = 0; k < nl; k++) {
          var L = lights[k], ex1 = (rx - L.x) / L.wx, ey1 = (ry - L.y) / L.wy, e2 = (ex1 * ex1 + ey1 * ey1) * EK;
          if (e2 < EN) { var h = expT[e2 | 0] * L.i * (0.25 + 0.75 * fres * 6) * hotSpec; sr += L.r * h; sg += L.g * h; sb += L.b * h; }
        }
        /* 中の奥の面の映りこみ（中が空っぽに見える） */
        if (Tin > 0 && innerK > 0) {
          var zr = zi / (Riv + 1e-4);
          var rx2 = 2 * zr * (-(vv / (Riv + 1e-4)) * px + 0) , ry2 = 2 * zr * (-(vv / (Riv + 1e-4)) * py);
          var tt = (tr + tg + tb) * 0.33 * innerK;
          for (k = 0; k < nl; k++) {
            L = lights[k]; ex1 = (rx2 - L.x) / L.wx; ey1 = (ry2 - L.y) / L.wy; e2 = (ex1 * ex1 + ey1 * ey1) * EK;
            if (e2 < EN) { h = expT[e2 | 0] * L.i * tt; sr += L.r * h; sg += L.g * h; sb += L.b * h; }
          }
        }
        er += sr * specK; eg += sg * specK; eb += sb * specK;
        dE[o] = er * cov; dE[o + 1] = eg * cov; dE[o + 2] = eb * cov; dE[o + 3] = 255;
      }
    }
    D.cxT.putImageData(D.imT, 0, 0, 0, 0, bw, bh);
    D.cxE.putImageData(D.imE, 0, 0, 0, 0, bw, bh);
    var box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, bw: bw, bh: bh };
    if (ctx) D.blit(ctx, box);
    D.lastBox = box;
    return box;
  };

  D.blit = function (ctx, box, tx, ty) {
    tx = tx || 0; ty = ty || 0;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(D.bufT, 0, 0, box.bw, box.bh, box.x + tx, box.y + ty, box.w, box.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(D.bufE, 0, 0, box.bw, box.bh, box.x + tx, box.y + ty, box.w, box.h);
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 棚に置く花瓶：2枚の絵を作りおく */
  D.bake = function (G, fr, look) {
    var box = D.render(null, G, fr, look);
    if (!box) return null;
    var t = U.makeCanvas(box.bw, box.bh), e = U.makeCanvas(box.bw, box.bh);
    t.getContext('2d').drawImage(D.bufT, 0, 0, box.bw, box.bh, 0, 0, box.bw, box.bh);
    e.getContext('2d').drawImage(D.bufE, 0, 0, box.bw, box.bh, 0, 0, box.bw, box.bh);
    return { t: t, e: e, x: box.x, y: box.y, w: box.w, h: box.h, opaque: !!look.bg };
  };

  D.hotColor = hotColor;
})(window);
