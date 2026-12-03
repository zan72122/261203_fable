/* 雨上がりの里山の景色（遠い山なみ・森の丘・並木・草原・ぬかるんだ道・水たまり）を
   「くもり」と「日なた」の2通りで生成する */
(function () {
  'use strict';
  var NJ = window.NJ;
  var clamp = NJ.clamp, smooth = NJ.smooth, fbm = NJ.fbm, noise = NJ.noise, lerp = NJ.lerp;
  var HCAM = 1.1;   // 子どもの目の高さ(m)

  NJ.pathX = function (z) {
    return -2.15 + 0.135 * z - 0.0006 * z * z + 0.8 * Math.sin(z * 0.09 + 1.0) * smooth(4, 20, z);
  };

  NJ.buildLand = async function (G) {
    var W = G.W, H = G.H, yh = G.yh, U = G.U, f = G.f, cx = G.Ax;
    var top = Math.floor(H * 0.30), LH = H - top;
    var cO = NJ.canvas(W, LH), cS = NJ.canvas(W, LH);
    var xO = cO.getContext('2d'), xS = cS.getContext('2d');
    var L = { top: top, h: LH, over: cO, sun: cS };
    var rnd = NJ.rng(8088);

    function pass(ya, yb, fill) {
      ya = Math.max(top, Math.floor(ya)); yb = Math.min(H, Math.ceil(yb));
      var rows = yb - ya; if (rows <= 0) return;
      var tO = NJ.canvas(W, rows), tS = NJ.canvas(W, rows);
      var a = tO.getContext('2d'), b = tS.getContext('2d');
      var iO = a.createImageData(W, rows), iS = b.createImageData(W, rows);
      fill(iO.data, iS.data, ya, rows);
      a.putImageData(iO, 0, 0); b.putImageData(iS, 0, 0);
      xO.drawImage(tO, 0, ya - top); xS.drawImage(tS, 0, ya - top);
    }

    /* ---------- 遠い山なみ（3枚） ---------- */
    function ridgeLine(seed, base, amp, freq, envFn) {
      var a = new Float32Array(W), mn = 1e9;
      for (var x = 0; x < W; x++) {
        var u = x / W * freq + seed * 1.37;
        var n = 0, am = 0.5, fr = 1, norm = 0;
        for (var o = 0; o < 5; o++) {
          var v = 1 - Math.abs(noise(u * fr, seed * 3.1 + o * 2.3));
          n += am * v * v; norm += am; am *= 0.48; fr *= 2.13;
        }
        n /= norm;
        var s = fbm(u * 0.55 + 9, seed, 3) * 0.5 + 0.5;
        var e = envFn ? envFn(x / W) : 1;
        a[x] = H * (base - amp * e * (0.55 * n + 0.6 * s));
        if (a[x] < mn) mn = a[x];
      }
      a.min = mn;
      return a;
    }
    var ridges = [
      { line: ridgeLine(1.0, 0.505, 0.150, 1.7, function (u) { return 0.62 + 0.5 * Math.exp(-Math.pow((u - 0.30) / 0.2, 2)) + 0.25 * Math.exp(-Math.pow((u - 0.86) / 0.14, 2)); }),
        cO: [150, 159, 168], cS: [118, 143, 176], lS: [176, 176, 170], mist: 0.515, tex: 4, mAmt: 0.85 },
      { line: ridgeLine(2.0, 0.545, 0.115, 2.4, function (u) { return 0.55 + 0.6 * Math.exp(-Math.pow((u - 0.74) / 0.2, 2)) + 0.3 * Math.exp(-Math.pow((u - 0.08) / 0.12, 2)); }),
        cO: [121, 132, 140], cS: [82, 112, 136], lS: [140, 154, 120], mist: 0.548, tex: 7, mAmt: 0.9 },
      { line: ridgeLine(3.0, 0.578, 0.080, 3.3, function (u) { return 0.65 + 0.45 * Math.exp(-Math.pow((u - 0.42) / 0.16, 2)); }),
        cO: [97, 110, 114], cS: [58, 92, 98], lS: [116, 142, 86], mist: 0.578, tex: 11, mAmt: 0.92 }
    ];
    var mistO = [182, 188, 192], mistS = [238, 232, 220];
    for (var ri = 0; ri < ridges.length; ri++) {
      (function (rd, idx) {
        var line = rd.line;
        pass(line.min - 2, yh + 0.014 * H, function (dO, dS, ya, rows) {
          var fx = rd.tex / H * 9, fy = rd.tex / H * 14;
          for (var j = 0; j < rows; j++) {
            var y = ya + j;
            for (var x = 0; x < W; x++) {
              var dy = y - line[x];
              if (dy < -0.5) continue;
              var a = dy + 0.5; if (a > 1) a = 1;
              var n = fbm(x * fx + idx * 31, y * fy + idx * 17, 3, 256);
              var nb = noise(x / H * 3.1 + idx * 7, y / H * 5.3);
              // 尾根から下へ、谷のあいだに霧がたまる
              var mm = smooth(rd.mist * H - 0.035 * H, rd.mist * H + 0.03 * H, y + (nb * 0.03 + n * 0.012) * H) * rd.mAmt;
              var sh = 1 - 0.10 * smooth(0, 0.05 * H, dy);
              var p = (j * W + x) * 4;
              var t1 = 1 + n * 0.10;
              dO[p] = lerp(rd.cO[0] * t1 * sh, mistO[0], mm);
              dO[p + 1] = lerp(rd.cO[1] * t1 * sh, mistO[1], mm);
              dO[p + 2] = lerp(rd.cO[2] * t1 * sh, mistO[2], mm);
              dO[p + 3] = a * 255;
              var lit = smooth(-0.30, 0.34, n + nb * 0.45 - dy / (0.12 * H) * 0.25);
              var r = lerp(rd.cS[0], rd.lS[0], lit), g = lerp(rd.cS[1], rd.lS[1], lit), b = lerp(rd.cS[2], rd.lS[2], lit);
              var ms = mm * 0.82;
              dS[p] = lerp(r, mistS[0], ms); dS[p + 1] = lerp(g, mistS[1], ms); dS[p + 2] = lerp(b, mistS[2], ms);
              dS[p + 3] = a * 255;
            }
          }
        });
      })(ridges[ri], ri);
      await NJ.pause();
    }

    /* ---------- 森におおわれた手前の丘 ---------- */
    var hill = new Float32Array(W), hillMin = 1e9;
    for (var x0 = 0; x0 < W; x0++) {
      var u0 = x0 / W;
      var hl = 0.118 * Math.pow(smooth(0.50, 0.02, u0), 1.15);
      var hr = 0.090 * Math.pow(smooth(0.57, 0.99, u0), 1.1);
      var hn = 0.016 * fbm(u0 * 5 + 4.4, 1.7, 3) + 0.0035 * NJ.billow(x0 / (0.012 * H), 4.2, 2);
      hill[x0] = H * (0.603 - hl - hr - hn * smooth(0.0, 0.03, hl + hr));
      if (hill[x0] < hillMin) hillMin = hill[x0];
    }
    pass(hillMin - 2, yh + 0.014 * H, function (dO, dS, ya, rows) {
      var s = 1 / (0.0155 * H);
      for (var j = 0; j < rows; j++) {
        var y = ya + j;
        for (var x = 0; x < W; x++) {
          var dy = y - hill[x];
          if (dy < -0.5) continue;
          var a = dy + 0.5; if (a > 1) a = 1;
          var b0 = NJ.billow(x * s, y * s * 1.55, 3);
          var b1 = NJ.billow(x * s + 0.35, (y - 0.004 * H) * s * 1.55, 2);
          var kind = fbm(x * s * 0.07 + 3, y * s * 0.11, 2);         // 杉林と雑木林のまだら
          var tone = clamp(b0 * 1.15 + (b0 - b1) * 1.4 - 0.08 + kind * 0.22, 0, 1);
          var dark = 1 - 0.22 * smooth(0, 0.11 * H, dy);
          var mm = smooth(yh - 0.05 * H, yh + 0.012 * H, y + noise(x / H * 4, 9.1) * 0.02 * H) * 0.62;
          var p = (j * W + x) * 4;
          var r = lerp(40, 82, tone) * dark, g = lerp(54, 100, tone) * dark, bb = lerp(54, 92, tone) * dark;
          r = lerp(r, 150, 0.18); g = lerp(g, 160, 0.18); bb = lerp(bb, 166, 0.18);
          dO[p] = lerp(r, mistO[0], mm); dO[p + 1] = lerp(g, mistO[1], mm); dO[p + 2] = lerp(bb, mistO[2], mm); dO[p + 3] = a * 255;
          var t2 = Math.pow(tone, 1.25), hi = smooth(0.72, 1.0, tone);
          r = lerp(20, 122, t2) + hi * 60; g = lerp(46, 158, t2) + hi * 44; bb = lerp(30, 58, t2) + hi * 30;
          r *= dark; g *= dark; bb *= dark;
          if (kind < -0.1) { var kk = smooth(-0.1, -0.4, kind) * 0.35; r *= 1 - kk; g *= 1 - kk * 0.7; bb *= 1 - kk * 0.4; }
          r = lerp(r, 170, 0.07); g = lerp(g, 190, 0.07); bb = lerp(bb, 200, 0.07);
          var ms = mm * 0.7;
          dS[p] = lerp(r, mistS[0], ms); dS[p + 1] = lerp(g, mistS[1], ms); dS[p + 2] = lerp(bb, mistS[2], ms); dS[p + 3] = a * 255;
        }
      }
    });
    await NJ.pause();

    /* ---------- 地面（草原・道・水たまり） ---------- */
    var pd = { cx: W * 0.205, cy: H * 0.874, rx: W * 0.168, ry: H * 0.052 };
    pd.x0 = Math.floor(pd.cx - pd.rx * 1.25); pd.x1 = Math.ceil(pd.cx + pd.rx * 1.25);
    pd.y0 = Math.floor(pd.cy - pd.ry * 1.3); pd.y1 = Math.ceil(pd.cy + pd.ry * 1.3);
    function puddleE(x, y) {
      var ex = (x - pd.cx) / pd.rx, ey = (y - pd.cy) / pd.ry;
      var e = ex * ex + ey * ey;
      if (e > 3.2) return e;
      return e * (1 + 0.30 * fbm(x / (0.045 * W) + 2.2, y / (0.035 * H) + 5.1, 3, 256)) + 0.12 * noise(x / (0.012 * W), y / (0.008 * H));
    }
    pd.e = puddleE;
    L.puddle = pd;

    var yg0 = yh + 1;
    pass(yg0, H, function (dO, dS, ya, rows) {
      for (var j = 0; j < rows; j++) {
        var y = ya + j;
        var z = HCAM * f / (y - yh);
        var foot = z * z / (HCAM * f);
        var a2 = clamp(1.8 / (foot * 5), 0, 1), a3 = clamp(0.4 / (foot * 5), 0, 1);
        var haze = smooth(16, 190, z);
        var near = smooth(9, 2.6, z);
        var dmid = smooth(3, 30, z);
        var xp = NJ.pathX(z), hw = 1.02 + 0.22 * noise(z * 0.13, 4.4);
        var kx = z / f;
        var edgeA = clamp(y - yg0 + 0.5, 0, 1);
        var inPud = (y >= pd.y0 && y <= pd.y1);
        // くもりの草／日なたの草（近く→遠く）
        var bOr = lerp(56, 88, dmid), bOg = lerp(86, 111, dmid), bOb = lerp(44, 70, dmid);
        var bSr = lerp(88, 132, dmid), bSg = lerp(146, 176, dmid), bSb = lerp(30, 54, dmid);
        for (var x = 0; x < W; x++) {
          var X = (x - cx) * kx;
          var g1 = noise(X * 0.11 + 3.1, z * 0.11 + 7.7);
          var g2 = a2 > 0.02 ? noise(X * 0.55 + 1.3, z * 0.55 + 2.9) * a2 : 0;
          var g3 = a3 > 0.02 ? noise(X * 2.6, z * 2.6 + 5.5) * a3 : 0;
          var gr = near > 0.01 ? noise(x * 0.23, y * 0.06) * near : 0;
          var gg = g1 * 0.55 + g2 * 0.36 + g3 * 0.22;
          var oR = bOr + gg * 34 + gr * 12, oG = bOg + gg * 40 + gr * 16, oB = bOb + gg * 22 + gr * 8;
          var sR = bSr + gg * 70 + gr * 20, sG = bSg + gg * 52 + gr * 22, sB = bSb + gg * 14 + gr * 8;
          // 道
          var dx = X - xp, adx = dx < 0 ? -dx : dx;
          var en = g3 * 0.45 + g2 * 0.3;
          var inP = smooth(hw + 0.20 + en, hw - 0.14 + en, adx);
          if (inP > 0.003) {
            var q = (adx - 0.47) / 0.18; var rut = Math.exp(-q * q);
            var q2 = dx / 0.24; var strip = clamp(Math.exp(-q2 * q2) * (0.75 + g2 * 1.4 + g3), 0, 1) * 0.8;
            var wet = smooth(0.0, 0.42, noise(X * 0.33 + 9.3, z * 0.21 + 1.1) + 0.12) * rut;
            var mOr = lerp(112, 72, rut * 0.8) + g3 * 14, mOg = lerp(103, 66, rut * 0.8) + g3 * 13, mOb = lerp(92, 60, rut * 0.8) + g3 * 12;
            var mSr = lerp(170, 100, rut * 0.8) + g3 * 18, mSg = lerp(143, 80, rut * 0.8) + g3 * 15, mSb = lerp(104, 60, rut * 0.8) + g3 * 12;
            mOr = lerp(mOr, 178, wet * 0.62); mOg = lerp(mOg, 184, wet * 0.62); mOb = lerp(mOb, 190, wet * 0.62);
            mSr = lerp(mSr, 150, wet * 0.72); mSg = lerp(mSg, 188, wet * 0.72); mSb = lerp(mSb, 230, wet * 0.72);
            mOr = lerp(mOr, oR, strip); mOg = lerp(mOg, oG, strip); mOb = lerp(mOb, oB, strip);
            mSr = lerp(mSr, sR, strip); mSg = lerp(mSg, sG, strip); mSb = lerp(mSb, sB, strip);
            oR = lerp(oR, mOr, inP); oG = lerp(oG, mOg, inP); oB = lerp(oB, mOb, inP);
            sR = lerp(sR, mSr, inP); sG = lerp(sG, mSg, inP); sB = lerp(sB, mSb, inP);
          }
          var hz = haze * 0.55;
          oR = lerp(oR, 150, hz); oG = lerp(oG, 160, hz); oB = lerp(oB, 152, hz);
          sR = lerp(sR, 196, hz * 0.8); sG = lerp(sG, 208, hz * 0.8); sB = lerp(sB, 150, hz * 0.8);
          var al = edgeA;
          if (inPud && x >= pd.x0 && x <= pd.x1) {
            var e = puddleE(x, y);
            if (e < 1.9) {
              // 岸のぬれた泥
              var ring = smooth(1.9, 1.02, e) * 0.72;
              oR = lerp(oR, 64, ring); oG = lerp(oG, 60, ring); oB = lerp(oB, 56, ring);
              sR = lerp(sR, 92, ring); sG = lerp(sG, 74, ring); sB = lerp(sB, 56, ring);
              var shine = smooth(1.16, 1.03, e) * smooth(0.99, 1.03, e) * 0.5;
              oR = lerp(oR, 190, shine); oG = lerp(oG, 196, shine); oB = lerp(oB, 200, shine);
              sR = lerp(sR, 200, shine); sG = lerp(sG, 214, shine); sB = lerp(sB, 236, shine);
            }
            if (e < 1.0) {
              var aEdge = smooth(0.94, 1.0, e);
              // 向こう岸の草が水に映る暗い帯
              var bank = smooth(0.50, 0.98, e) * (y < pd.cy ? 0.62 : 0.16);
              var aa = Math.max(aEdge, bank);
              if (aEdge < 1) {
                oR = lerp(34, oR, aEdge); oG = lerp(46, oG, aEdge); oB = lerp(36, oB, aEdge);
                sR = lerp(34, sR, aEdge); sG = lerp(62, sG, aEdge); sB = lerp(26, sB, aEdge);
              }
              al = aa;
            }
          }
          var p = (j * W + x) * 4;
          dO[p] = oR; dO[p + 1] = oG; dO[p + 2] = oB; dO[p + 3] = al * 255;
          dS[p] = sR; dS[p + 1] = sG; dS[p + 2] = sB; dS[p + 3] = al * 255;
        }
      }
    });
    await NJ.pause();

    /* ---------- 木（葉むらのかたまりを重ねて描く） ---------- */
    var PAL = {
      O: { dark: [24, 38, 33], mid: [48, 68, 53], light: [88, 108, 86], trunk: [38, 34, 32], haze: [150, 160, 162] },
      S: { dark: [18, 46, 18], mid: [60, 116, 32], light: [176, 202, 74], trunk: [58, 44, 32], haze: [200, 212, 190] }
    };
    function makeTree(x, yb, h, w, n, hz, tint) {
      var cl = [];
      for (var i = 0; i < n; i++) {
        var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
        var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        // 下ぶくれの樹冠
        var wx = 1 - 0.28 * Math.max(0, -py);
        cl.push({ x: px * wx, y: py, r: 0.16 + rnd() * 0.16, j: rnd(), k: rnd() });
      }
      cl.sort(function (p, q) { return (q.y - q.k * 0.5) - (p.y - p.k * 0.5); });
      return { x: x, yb: yb, h: h, w: w, cl: cl, hz: hz, tint: tint };
    }
    function drawTree(ctx, pal, T) {
      var cxp = T.x, cyp = T.yb - T.h * 0.60, rxp = T.w * 0.5, ryp = T.h * 0.42, i;
      function colr(c) {
        return [lerp(c[0] * T.tint[0], pal.haze[0], T.hz), lerp(c[1] * T.tint[1], pal.haze[1], T.hz), lerp(c[2] * T.tint[2], pal.haze[2], T.hz)];
      }
      var dk = colr(pal.dark), md = colr(pal.mid), lt = colr(pal.light), tk = colr(pal.trunk);
      // 根もとの影
      ctx.fillStyle = NJ.rgba(dk, 0.35);
      ctx.beginPath(); ctx.ellipse(cxp, T.yb, T.w * 0.42, Math.max(1.5, T.h * 0.022), 0, 0, 6.2832); ctx.fill();
      // 幹
      ctx.strokeStyle = NJ.rgba(tk, 1); ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, T.w * 0.055);
      ctx.beginPath(); ctx.moveTo(cxp, T.yb); ctx.quadraticCurveTo(cxp + T.w * 0.03, T.yb - T.h * 0.2, cxp - T.w * 0.01, cyp); ctx.stroke();
      ctx.lineWidth = Math.max(1, T.w * 0.028);
      ctx.beginPath(); ctx.moveTo(cxp, T.yb - T.h * 0.2); ctx.lineTo(cxp + T.w * 0.2, cyp + ryp * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cxp, T.yb - T.h * 0.24); ctx.lineTo(cxp - T.w * 0.22, cyp + ryp * 0.1); ctx.stroke();
      // 暗い下地
      for (i = 0; i < T.cl.length; i++) {
        var c = T.cl[i];
        if (c.j > 0.55) continue;
        ctx.fillStyle = NJ.rgba(dk, 0.9);
        ctx.beginPath(); ctx.arc(cxp + c.x * rxp * 0.92, cyp + c.y * ryp * 0.92 + ryp * 0.06, c.r * rxp * 1.1, 0, 6.2832); ctx.fill();
      }
      // 葉むら
      for (i = 0; i < T.cl.length; i++) {
        var q = T.cl[i];
        var px = cxp + q.x * rxp, py = cyp + q.y * ryp, r = q.r * rxp;
        var up = clamp(0.62 - q.y * 0.5 + (q.j - 0.5) * 0.5, 0, 1);       // 上ほど明るい
        var c1 = NJ.mix3(md, lt, up), c2 = NJ.mix3(dk, md, up * 0.9);
        var gd = ctx.createRadialGradient(px - r * 0.12, py - r * 0.34, r * 0.05, px, py, r);
        gd.addColorStop(0, NJ.rgba(c1, 0.96));
        gd.addColorStop(0.55, NJ.rgba(NJ.mix3(c1, c2, 0.6), 0.9));
        gd.addColorStop(0.86, NJ.rgba(c2, 0.55));
        gd.addColorStop(1, NJ.rgba(c2, 0));
        ctx.fillStyle = gd;
        ctx.beginPath(); ctx.arc(px, py, r, 0, 6.2832); ctx.fill();
      }
    }
    var trees = [];
    // 草原の奥の並木（まんなかは谷が見えるように低く）
    var nLine = 34;
    for (var ti = 0; ti < nLine; ti++) {
      var tu = (ti + 0.5 + (rnd() - 0.5) * 0.9) / nLine;
      var gap = 1 - 0.78 * Math.exp(-Math.pow((tu - 0.535) / 0.085, 2));
      var zt = 120 + rnd() * 90;
      var hm = (7 + rnd() * 9) * gap;
      if (hm < 2.2) hm = 2.2;
      var th = hm * f / zt, tw = th * (0.75 + rnd() * 0.5);
      trees.push(makeTree(tu * W, yh + HCAM * f / zt, th, tw, 16 + Math.floor(rnd() * 10), 0.34, [0.9 + rnd() * 0.2, 0.92 + rnd() * 0.16, 0.9 + rnd() * 0.2]));
    }
    // 少し手前の木立
    var mids = [[0.045, 62, 9], [0.33, 80, 7.5], [0.655, 70, 8.5], [0.965, 55, 10], [0.60, 95, 6.5], [0.415, 105, 6]];
    for (var mi = 0; mi < mids.length; mi++) {
      var m = mids[mi], mh = m[2] * f / m[1];
      trees.push(makeTree(m[0] * W, yh + HCAM * f / m[1], mh, mh * (0.8 + rnd() * 0.3), 40, 0.2, [1, 1, 1]));
    }
    // 主役の木
    trees.push(makeTree(0.245 * W, yh + 0.040 * H, 0.250 * H, 0.215 * H, 150, 0.06, [1, 1, 1]));
    trees.push(makeTree(0.800 * W, yh + 0.030 * H, 0.185 * H, 0.150 * H, 110, 0.09, [1.05, 1, 0.9]));
    trees.push(makeTree(0.862 * W, yh + 0.026 * H, 0.130 * H, 0.115 * H, 80, 0.11, [0.95, 1.02, 1]));
    trees.sort(function (a, b) { return a.yb - b.yb; });
    xO.save(); xO.translate(0, -top); xS.save(); xS.translate(0, -top);
    for (var tk = 0; tk < trees.length; tk++) { drawTree(xO, PAL.O, trees[tk]); drawTree(xS, PAL.S, trees[tk]); }
    await NJ.pause();

    /* ---------- 小さな花 ---------- */
    for (var fi = 0; fi < 260; fi++) {
      var fy = lerp(0.635 * H, 0.99 * H, Math.pow(rnd(), 1.5)), fxp = rnd() * W;
      var fz = HCAM * f / (fy - yh), fX = (fxp - cx) * fz / f;
      var kind = rnd(), jit = rnd();
      if (Math.abs(fX - NJ.pathX(fz)) < 1.35) continue;
      var fr = Math.max(0.9, 0.022 * f / fz);
      var colO = kind < 0.6 ? [186, 190, 186] : [176, 168, 96], colS = kind < 0.6 ? [255, 255, 246] : [255, 226, 70];
      xO.fillStyle = NJ.rgba(colO, 0.85); xS.fillStyle = NJ.rgba(colS, 0.95);
      xO.beginPath(); xO.arc(fxp, fy - fr * 2 * jit, fr, 0, 6.2832); xO.fill();
      xS.beginPath(); xS.arc(fxp, fy - fr * 2 * jit, fr, 0, 6.2832); xS.fill();
    }

    /* ---------- 手前の草の葉（一本ずつ） ---------- */
    var blades = [], nb = 6400;
    for (var bi = 0; bi < nb; bi++) {
      var by = lerp(0.695 * H, 1.035 * H, Math.pow(rnd(), 0.72)), bx = (rnd() * 1.06 - 0.03) * W;
      var bz = HCAM * f / (by - yh), bX = (bx - cx) * bz / f;
      var bdx = bX - NJ.pathX(bz), badx = Math.abs(bdx);
      var r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd();
      if (badx < 1.0) {
        if (!(Math.abs(bdx) < 0.26 && r1 < 0.7)) { if (!(badx > 0.86 && r1 < 0.5)) continue; }
      }
      var e = puddleE(bx, by);
      if (e < 1.04) continue;
      if (e < 1.35 && by < pd.cy) continue;
      var bh = (0.07 + 0.17 * r2 * r2 + (e < 1.5 ? 0.05 : 0)) * f / bz;
      blades.push({ x: bx, y: by, h: bh, lean: (r3 - 0.5) * 0.9 + 0.12, w: Math.max(1.1, 0.011 * f / bz * (0.6 + r4)), s: r4, t: rnd() });
    }
    blades.sort(function (a, b) { return a.y - b.y; });
    function drawBlades(ctx, sun) {
      for (var i = 0; i < blades.length; i++) {
        var b = blades[i];
        var tx = b.x + b.lean * b.h * 0.55, ty = b.y - b.h;
        var mx = b.x + b.lean * b.h * 0.12, my = b.y - b.h * 0.62;
        var c;
        if (sun) c = NJ.mix3([58, 112, 22], [178, 212, 68], b.s * b.s * 0.85 + b.t * 0.15);
        else c = NJ.mix3([36, 58, 34], [86, 118, 70], b.s * 0.8 + b.t * 0.2);
        ctx.fillStyle = NJ.rgba(c, 0.94);
        ctx.beginPath();
        ctx.moveTo(b.x - b.w * 0.5, b.y);
        ctx.quadraticCurveTo(mx - b.w * 0.4, my, tx, ty);
        ctx.quadraticCurveTo(mx + b.w * 0.5, my, b.x + b.w * 0.5, b.y);
        ctx.closePath(); ctx.fill();
      }
    }
    drawBlades(xO, false); drawBlades(xS, true);
    // 葉先のしずく（日なたではきらりと光る）
    var beads = [];
    for (var di = 0; di < blades.length; di += 9) {
      var bb = blades[di];
      if (bb.h < 10 * U) continue;
      var qx = bb.x + bb.lean * bb.h * 0.36, qy = bb.y - bb.h * 0.82, qr = Math.max(1.1, bb.w * 0.55);
      xO.fillStyle = 'rgba(190,200,204,0.55)'; xO.beginPath(); xO.arc(qx, qy, qr, 0, 6.2832); xO.fill();
      xS.fillStyle = 'rgba(255,255,244,0.9)'; xS.beginPath(); xS.arc(qx, qy, qr, 0, 6.2832); xS.fill();
      if (qy < H * 0.985) beads.push(qx, qy, qr);
    }
    L.beads = beads;
    xO.restore(); xS.restore();
    L.hill = hill;
    return L;
  };
})();
