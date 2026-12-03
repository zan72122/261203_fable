/* 雪見温泉 — 岩・雪の山・植え込みを1画素ずつ陰影をつけて作る
   形のふちからの距離で「ふくらみ」を作って面の向きを出し、空・灯籠・宿の明かりで照らす。
   上を向いた面には雪がのる。起動時に一度だけ作って、絵として使う。 */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U;

  function norm3(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  /* o: { w, h, T0, us, rs, seed, kind:'rock'|'shrub'|'mound', lamp:{d:[x,y,z], k}, inn, sky, wet } */
  YK.renderBlob = function (o) {
    var r = U.rng(o.seed), kind = o.kind || 'rock';
    var w = o.w, h = o.h, T0 = o.T0 || 0, us = o.us || 0.75, rs = o.rs || 1;
    var a = kind === 'rock' ? r.range(1.5, 2.8) : r.range(1.8, 2.4), b = kind === 'rock' ? r.range(0.42, 0.75) : r.range(0.5, 0.65);
    /* 岩の横っ腹が切り立ちすぎないように少し丸める（乱数の順番は変えない） */
    if (kind === 'rock') b = 0.5 + (b - 0.42) * 0.9;
    var skew = r.range(-0.35, 0.35), ph = r() * 50, ph2 = r() * 50, ph3 = r() * 50;
    var pad = 3, below = o.below || 0, under = o.under || 0, wl = o.wl || 0;
    var Wc = w * 1.12 + pad * 2, Hc = h * 1.3 + T0 * 1.6 + pad * 2 + below + under + wl;
    var cw = Math.max(2, Math.ceil(Wc * rs)), ch = Math.max(2, Math.ceil(Hc * rs));
    var ox = Wc / 2, oy = Hc - pad - below - under - wl;
    var c = U.makeCanvas(cw, ch), x = c.getContext('2d'), im = x.createImageData(cw, ch), d = im.data;
    /* 列ごとの輪郭（岩の上の線・雪の上の線） */
    var wv = new Float32Array(cw), topR = new Float32Array(cw), tpR = new Float32Array(cw), topS = new Float32Array(cw), tpS = new Float32Array(cw), uu = new Float32Array(cw);
    var i, j;
    for (i = 0; i < cw; i++) {
      var xc = (i + 0.5) / rs - ox, u = xc / (w / 2);
      uu[i] = u;
      /* 手前に張り出した所の水ぎわは画面では下に見える */
      wv[i] = Math.abs(u) < 1 ? -wl * Math.sqrt(1 - u * u) * (0.9 + 0.2 * U.noise1(u * 4 + ph2, o.seed + 6)) : 0;
      var u2 = u - skew * (1 - u * u) * 0.45, au = Math.abs(u2);
      var tr = -1e9;
      if (au < 1) {
        tr = h * Math.pow(1 - Math.pow(au, a), b);
        tr *= 1 + 0.16 * (U.noise1(u * 2.2 + ph, o.seed) - 0.5) + 0.07 * (U.noise1(u * 6.5 + ph2, o.seed + 1) - 0.5);
      }
      topR[i] = tr;
      var T = 0;
      if (Math.abs(u) < us && tr > 0) T = T0 * Math.pow(1 - (u / us) * (u / us), 0.55) * (0.65 + 0.6 * U.noise1(u * 3.5 + ph3, o.seed + 2) + 0.12 * (U.noise1(u * 16 + ph, o.seed + 4) - 0.5));
      topS[i] = tr + T;
    }
    for (i = 0; i < cw; i++) {
      var i0 = Math.max(0, i - 1), i1 = Math.min(cw - 1, i + 1), dx = (i1 - i0) / rs;
      tpR[i] = (topR[i1] > -1e8 && topR[i0] > -1e8) ? (topR[i1] - topR[i0]) / dx : 0;
      tpS[i] = (topS[i1] > -1e8 && topS[i0] > -1e8) ? (topS[i1] - topS[i0]) / dx : 0;
      if (tpR[i] > 8) tpR[i] = 8; else if (tpR[i] < -8) tpR[i] = -8;
      if (tpS[i] > 8) tpS[i] = 8; else if (tpS[i] < -8) tpS[i] = -8;
    }
    /* でこぼこ（岩肌）の高さの地図 */
    var lam = Math.max(5, w / 5.5), N = cw * ch, nb = new Float32Array(N), fine = new Float32Array(N);
    for (j = 0; j < ch; j++) for (i = 0; i < cw; i++) {
      var xx = (i + 0.5) / rs, yy = (j + 0.5) / rs;
      nb[j * cw + i] = U.fbm(xx / lam + ph, yy / lam + ph2, 4, o.seed + 5);
      fine[j * cw + i] = U.noise2(xx / 2.2, yy / 2.2, o.seed + 9);
    }
    /* 光 */
    var Ls = norm3([0.1, 1, 0.35]), Li = norm3(o.innDir || [-0.45, 0.35, 0.85]);
    var Ll = o.lamp ? norm3(o.lamp.d) : [0, 1, 0], lk = o.lamp ? o.lamp.k : 0;
    var Csky = o.sky || [0.36, 0.42, 0.56], Camb = [0.06, 0.075, 0.11], Ci = o.inn || [0.2, 0.15, 0.1], Cl = [1.0 * lk, 0.66 * lk, 0.36 * lk];
    var Hs = norm3([Ls[0], Ls[1], Ls[2] + 1]);
    var R = Math.min(w * 0.3, h * 0.85), Rs = R * 0.85;
    var bumpA = kind === 'rock' ? 2.6 : 1.4;
    var base = kind === 'shrub' ? [0.06, 0.1, 0.075] : kind === 'mound' ? [0.25, 0.25, 0.25] : (o.base || [0.27, 0.255, 0.24]);
    var snowTh = kind === 'shrub' ? -0.35 : kind === 'mound' ? -2 : (o.snowTh !== undefined ? o.snowTh : 0.5);
    var wetH = o.wet === false ? 0 : h * 0.4;
    for (j = 0; j < ch; j++) {
      var v = oy - (j + 0.5) / rs;
      for (i = 0; i < cw; i++) {
        var k = (j * cw + i) * 4, tR = topR[i], tS = topS[i];
        var wvi = wv[i];
        if (tR < -1e8 || v > tS + 1.5 / rs || v < wvi - below - under - 1) continue;
        /* 岩の面の向き */
        var LR = Math.sqrt(1 + tpR[i] * tpR[i]), dd = (tR - v) / LR;
        var nx, ny, nz, dq, q, hd;
        var p = j * cw + i;
        var gnx = (nb[p + (i < cw - 1 ? 1 : 0)] - nb[p - (i > 0 ? 1 : 0)]) * rs * lam * 0.5;
        var gny = (nb[p - (j > 0 ? cw : 0)] - nb[p + (j < ch - 1 ? cw : 0)]) * rs * lam * 0.5;
        var inRock = dd >= 0;
        dq = Math.max(0, Math.min(dd, R)); q = 1 - dq / R;
        hd = q / Math.sqrt(Math.max(0.0025, 1 - q * q));
        nx = -hd * tpR[i] / LR; ny = hd / LR; nz = 1;
        var l0 = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l0; ny /= l0; nz /= l0;
        var nyS = ny;
        nx -= gnx * bumpA * 0.25; ny -= gny * bumpA * 0.25;
        l0 = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l0; ny /= l0; nz /= l0;
        /* 雪か岩か */
        var nn = nb[p], snow = 0;
        if (v > tR) snow = 1;
        else if (Math.abs(uu[i]) < us * 1.4 && v > tR * 0.25) {
          /* 横のほうへ行くほど雪はつきにくい（縦の切れ目が出ないように、なめらかに減らす） */
          var sideW = U.sstep(us * 1.4, us * 0.85, Math.abs(uu[i]) + (nn - 0.5) * 0.25);
          snow = sideW * U.sstep(snowTh, snowTh + 0.14, nyS + (nn - 0.5) * 1.1 + (fine[p] - 0.5) * 0.06 - (1 - U.sat(v / (h * 0.6))) * 0.35);
        }
        if (kind === 'mound') snow = 1;
        var cr, cg, cb;
        /* 岩 */
        var rr = 0, rg = 0, rb = 0;
        if (snow < 1) {
          var tex = 0.55 + 0.9 * nn + (fine[p] - 0.5) * 0.35, wet = wetH > 0 ? 1 - U.sstep(wvi, wvi + wetH, v) : 0;
          var ar = base[0] * tex * (1 - 0.45 * wet), ag = base[1] * tex * (1 - 0.45 * wet), ab = base[2] * tex * (1 - 0.4 * wet);
          var ds = Math.max(0, nx * Ls[0] + ny * Ls[1] + nz * Ls[2]), dl = Math.max(0, nx * Ll[0] + ny * Ll[1] + nz * Ll[2]), di = Math.max(0, nx * Li[0] + ny * Li[1] + nz * Li[2]);
          rr = ar * (Camb[0] * 2.2 + Csky[0] * ds + Cl[0] * dl + Ci[0] * di * 1.6);
          rg = ag * (Camb[1] * 2.2 + Csky[1] * ds + Cl[1] * dl + Ci[1] * di * 1.6);
          rb = ab * (Camb[2] * 2.2 + Csky[2] * ds + Cl[2] * dl + Ci[2] * di * 1.6);
          /* 濡れたつや */
          var hs = Math.max(0, nx * Hs[0] + ny * Hs[1] + nz * Hs[2]), sp = Math.pow(hs, 18) * (0.04 + 0.35 * wet);
          rr += Csky[0] * sp; rg += Csky[1] * sp; rb += Csky[2] * sp;
          if (lk > 0.01) { var hl = Math.max(0, nx * (Ll[0]) + ny * (Ll[1]) + nz * (Ll[2] + 1) * 0.5); var sl = Math.pow(hl, 22) * (0.1 + 0.6 * wet) * lk; rr += sl; rg += sl * 0.7; rb += sl * 0.4; }
          /* 雪のふちの下は少し暗い */
          if (v > tR * 0.2 && Math.abs(uu[i]) < us * 1.5) { var ao = 1 - 0.35 * U.sstep(0.2, 0.0, (tR - v) / Math.max(1, h)) * U.sstep(us * 1.5, us * 1.0, Math.abs(uu[i])); rr *= ao; rg *= ao; rb *= ao; }
        }
        /* 雪 */
        var sr = 0, sg = 0, sb = 0;
        if (snow > 0) {
          var LS2 = Math.sqrt(1 + tpS[i] * tpS[i]), ds2 = Math.max(0, Math.min((tS - v) / LS2, Rs)), q2 = 1 - ds2 / Rs;
          var h2 = q2 / Math.sqrt(Math.max(0.0025, 1 - q2 * q2));
          var sx = -h2 * tpS[i] / LS2 - gnx * 0.08, sy = h2 / LS2 - gny * 0.08, sz = 1;
          var l2 = Math.sqrt(sx * sx + sy * sy + sz * sz); sx /= l2; sy /= l2; sz /= l2;
          if (v <= tR) { sx = sx * 0.5 + nx * 0.5; sy = sy * 0.5 + ny * 0.5; sz = sz * 0.5 + nz * 0.5; }
          var w1 = (sx * Ls[0] + sy * Ls[1] + sz * Ls[2] + 0.35) / 1.35, w2 = (sx * Ll[0] + sy * Ll[1] + sz * Ll[2] + 0.3) / 1.3, w3 = (sx * Li[0] + sy * Li[1] + sz * Li[2] + 0.3) / 1.3;
          w1 = w1 < 0 ? 0 : w1; w2 = w2 < 0 ? 0 : w2; w3 = w3 < 0 ? 0 : w3;
          var alb = 0.8 + (fine[p] - 0.5) * 0.08 + (nn - 0.5) * 0.08;
          sr = alb * (Camb[0] * 1.6 + Csky[0] * w1 * 1.05 + Cl[0] * w2 + Ci[0] * w3 * 1.5);
          sg = alb * (Camb[1] * 1.6 + Csky[1] * w1 * 1.05 + Cl[1] * w2 + Ci[1] * w3 * 1.5);
          sb = alb * (Camb[2] * 1.6 + Csky[2] * w1 * 1.08 + Cl[2] * w2 + Ci[2] * w3 * 1.5);
          /* 雪の中の青いかげ（光がまわりこむ） */
          var deep = U.sat(1 - w1) * 0.12; sb += deep * 0.5; sg += deep * 0.15;
        }
        cr = rr + (sr - rr) * snow; cg = rg + (sg - rg) * snow; cb = rb + (sb - rb) * snow;
        /* ふちのなめらかさ */
        var al = U.sat((tS - v) * rs + 0.5);
        if (!inRock && v > tR && tS - tR < 0.01) al = 0;
        if (under > 0 && v < wvi) {
          /* 湯の中の部分：暗く、湯の色に、深いほど見えなくなる。下へ行くほど細くなる */
          var dk = U.sat((wvi - v) / under);
          var edgeU = 1 - Math.abs(uu[i]) / (1 - 0.35 * dk);
          if (edgeU <= 0) continue;
          al *= U.sat(edgeU * 6);
          cr = cr * 0.32 * (1 - dk) + 0.035; cg = cg * 0.32 * (1 - dk) + 0.085; cb = cb * 0.32 * (1 - dk) + 0.1;
          al *= (1 - dk) * (1 - dk) * 0.8;
        } else {
          al *= U.sat((v - wvi + below) * rs + 0.5);
          /* 水ぎわのぬれた光 */
          if (under > 0 && v < wvi + 1.6) { cr += 0.05; cg += 0.06; cb += 0.08; }
        }
        d[k] = Math.min(255, Math.pow(Math.max(0, cr), 0.85) * 255);
        d[k + 1] = Math.min(255, Math.pow(Math.max(0, cg), 0.85) * 255);
        d[k + 2] = Math.min(255, Math.pow(Math.max(0, cb), 0.85) * 255);
        d[k + 3] = al * 255;
      }
    }
    x.putImageData(im, 0, 0);
    return { c: c, ox: ox, oy: oy, w: Wc, h: Hc };
  };
})(window);
