/* 雨上がりの里山の景色（遠い山なみ・森の丘・並木・草原・ぬかるんだ道・水たまり）を
   「くもり」と「日なた」の2通りで生成する */
(function () {
  'use strict';
  var NJ = window.NJ;
  var clamp = NJ.clamp, smooth = NJ.smooth, fbm = NJ.fbm, noise = NJ.noise, lerp = NJ.lerp;
  var HCAM = 1.1;   // 子どもの目の高さ(m)
  NJ.HCAM = HCAM;

  NJ.pathX = function (z) {
    return -2.15 + 0.135 * z - 0.0006 * z * z + 0.8 * Math.sin(z * 0.09 + 1.0) * smooth(4, 20, z);
  };

  NJ.buildLand = async function (G) {
    var W = G.W, H = G.H, yh = G.yh, U = G.U, f = G.f, cx = G.Ax;
    var top = Math.floor(H * 0.30), LH = H - top;
    // 日なたの地面だけは、庭を見下ろしたときのために画面の下はしより先（EX）まで作る
    var EX = G.EX || 0, LHS = H + EX - top;
    var cO = NJ.canvas(W, LH), cS = NJ.canvas(W, LHS);
    var xO = cO.getContext('2d'), xS = cS.getContext('2d');
    var L = { top: top, h: LH, hS: LHS, over: cO, sun: cS };
    /* 庭のさかい。高さ h の物が「ふだんの画面」（下はし=H）に入らない最も遠い距離 */
    function zHide(h) { return (HCAM - h) * f / (H * 1.004 - yh); }
    var zBed = zHide(0.16);
    function zb(X) { return zBed - 0.21 + 0.12 * Math.sin(X * 1.6 + 0.7) + 0.07 * Math.sin(X * 4.3 + 2.0); }
    L.zHide = zHide; L.zb = zb;
    var rnd = NJ.rng(8088);

    function pass(ya, yb, fill) {
      ya = Math.max(top, Math.floor(ya)); yb = Math.min(H + EX, Math.ceil(yb));
      var rows = yb - ya; if (rows <= 0) return;
      var tO = NJ.canvas(W, rows), tS = NJ.canvas(W, rows);
      var a = tO.getContext('2d'), b = tS.getContext('2d');
      var iO = a.createImageData(W, rows), iS = b.createImageData(W, rows);
      fill(iO.data, iS.data, ya, rows);
      a.putImageData(iO, 0, 0); b.putImageData(iS, 0, 0);
      xO.drawImage(tO, 0, ya - top); xS.drawImage(tS, 0, ya - top);
      NJ.free(tO); NJ.free(tS);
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
        cO: [150, 159, 168], cS: [106, 133, 170], lS: [168, 176, 174], mist: 0.515, tex: 4, mAmt: 0.85 },
      { line: ridgeLine(2.0, 0.545, 0.115, 2.4, function (u) { return 0.55 + 0.6 * Math.exp(-Math.pow((u - 0.74) / 0.2, 2)) + 0.3 * Math.exp(-Math.pow((u - 0.08) / 0.12, 2)); }),
        cO: [121, 132, 140], cS: [82, 112, 136], lS: [140, 154, 120], mist: 0.548, tex: 7, mAmt: 0.9 },
      { line: ridgeLine(3.0, 0.578, 0.080, 3.3, function (u) { return 0.65 + 0.45 * Math.exp(-Math.pow((u - 0.42) / 0.16, 2)); }),
        cO: [97, 110, 114], cS: [58, 92, 98], lS: [116, 142, 86], mist: 0.578, tex: 11, mAmt: 0.92 }
    ];
    var mistO = [182, 188, 192], mistS = [238, 232, 220];
    for (var ri = 0; ri < ridges.length; ri++) {
      (function (rd, idx) {
        var line = rd.line;
        var sp1 = new Float32Array(W), sp2 = new Float32Array(W);
        for (var sx = 0; sx < W; sx++) {
          var su = sx / W * 5.5 + idx * 7.7;
          sp1[sx] = line[sx] + H * (0.012 + 0.034 * (0.5 + 0.5 * fbm(su, 3.3, 3)));
          sp2[sx] = line[sx] + H * (0.040 + 0.050 * (0.5 + 0.5 * fbm(su * 0.7 + 9, 6.1, 3)));
        }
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
              var fold = smooth(-1.5, 2.5, y - sp1[x]) * 0.5 + smooth(-1.5, 2.5, y - sp2[x]) * 0.5;
              var sh = 1 - 0.07 * smooth(0, 0.05 * H, dy) - 0.085 * fold;
              var p = (j * W + x) * 4;
              var t1 = 1 + n * 0.07 + nb * 0.04;
              dO[p] = lerp(rd.cO[0] * t1 * sh, mistO[0], mm);
              dO[p + 1] = lerp(rd.cO[1] * t1 * sh, mistO[1], mm);
              dO[p + 2] = lerp(rd.cO[2] * t1 * sh, mistO[2], mm);
              dO[p + 3] = a * 255;
              var gul = fbm(x * fx * 0.7 + idx * 9 + nb * 0.8, y * fy * 0.35 + line[x] * 0.012, 3, 256);   // 谷筋
              var lit = clamp(0.42 + gul * 0.34 + n * 0.2 + nb * 0.2, 0, 1) * 0.6;
              var r = lerp(rd.cS[0], rd.lS[0], lit), g = lerp(rd.cS[1], rd.lS[1], lit), b = lerp(rd.cS[2], rd.lS[2], lit);
              var shS = 1 - 0.13 * fold + n * 0.06; r *= shS; g *= shS; b *= shS;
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
      var hl = 0.150 * Math.pow(smooth(0.50, 0.02, u0), 1.15);
      var hr = 0.120 * Math.pow(smooth(0.57, 0.99, u0), 1.1);
      var hn = 0.016 * fbm(u0 * 5 + 4.4, 1.7, 3) + 0.0035 * NJ.billow(x0 / (0.012 * H), 4.2, 2);
      hill[x0] = H * (0.603 - hl - hr - hn * smooth(0.0, 0.03, hl + hr));
      if (hill[x0] < hillMin) hillMin = hill[x0];
    }
    pass(hillMin - 2, yh + 0.014 * H, function (dO, dS, ya, rows) {
      var s = 1 / (0.0125 * H);
      for (var j = 0; j < rows; j++) {
        var y = ya + j;
        for (var x = 0; x < W; x++) {
          var dy = y - hill[x];
          if (dy < -0.5) continue;
          var a = dy + 0.5; if (a > 1) a = 1;
          var b0 = fbm(x * s, y * s * 1.5, 4, 256);
          var b1 = fbm(x * s + 0.12, (y - 0.0052 * H) * s * 1.5, 3, 256);
          var kind = fbm(x * s * 0.07 + 3, y * s * 0.11, 2);         // 杉林と雑木林のまだら
          var tone = clamp(0.46 + b0 * 0.55 + (b0 - b1) * 1.0 + kind * 0.2, 0, 1);
          var dark = 1 - 0.22 * smooth(0, 0.11 * H, dy);
          var mm = smooth(yh - 0.05 * H, yh + 0.012 * H, y + noise(x / H * 4, 9.1) * 0.02 * H) * 0.62;
          var p = (j * W + x) * 4;
          var r = lerp(40, 82, tone) * dark, g = lerp(54, 100, tone) * dark, bb = lerp(54, 92, tone) * dark;
          r = lerp(r, 150, 0.18); g = lerp(g, 160, 0.18); bb = lerp(bb, 166, 0.18);
          dO[p] = lerp(r, mistO[0], mm); dO[p + 1] = lerp(g, mistO[1], mm); dO[p + 2] = lerp(bb, mistO[2], mm); dO[p + 3] = a * 255;
          var t2 = Math.pow(tone, 1.1), hi = smooth(0.80, 1.0, tone);
          r = lerp(26, 104, t2) + hi * 34; g = lerp(56, 146, t2) + hi * 26; bb = lerp(34, 56, t2) + hi * 14;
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
    pass(yg0, H + EX, function (dO, dS, ya, rows) {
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
        var bSr = lerp(96, 134, dmid), bSg = lerp(142, 168, dmid), bSb = lerp(38, 60, dmid);
        for (var x = 0; x < W; x++) {
          var X = (x - cx) * kx;
          var g1 = noise(X * 0.11 + 3.1, z * 0.11 + 7.7) + 0.55 * noise(X * 0.018 + 8.2, z * 0.045 + 1.4);
          var g2 = a2 > 0.02 ? noise(X * 0.55 + 1.3, z * 0.55 + 2.9) * a2 : 0;
          var g3 = a3 > 0.02 ? noise(X * 2.6, z * 2.6 + 5.5) * a3 : 0;
          var gr = near > 0.01 ? noise(x * 0.23, y * 0.06) * near : 0;
          var gg = g1 * 0.55 + g2 * 0.36 + g3 * 0.22 + (near < 0.98 ? noise(x * 0.045, y * 0.8) * (1 - near) * 0.16 : 0);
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
          // 庭: 花だん（土）と、刈りこんだ芝生。どちらも「ふだんの画面」より手前だけにある
          if (z < zBed + 0.02) {
            var zbx = zb(X);
            var bed = smooth(zbx + 0.02, zbx - 0.03, z) * smooth(zbx - 0.23, zbx - 0.17, z);
            var lawn = smooth(zbx - 0.17, zbx - 0.23, z);
            if (lawn > 0.003) {
              var stp = clamp(Math.sin(X * 5.2 + 0.3) * 2.0, -1, 1) * 0.45;   // 刈りこみのしま（奥へのびるうすい帯）
              var ln = noise(X * 7 + 2.2, z * 7 + 5.1) * 0.55 + noise(X * 19 + 7.7, z * 19 + 3.3) * 0.45;
              sR = lerp(sR, 84 + 26 * ln + 8 * stp, lawn); sG = lerp(sG, 150 + 24 * ln + 10 * stp, lawn); sB = lerp(sB, 40 + 10 * ln + 3 * stp, lawn);
              oR = lerp(oR, 52 + 16 * ln, lawn); oG = lerp(oG, 88 + 16 * ln, lawn); oB = lerp(oB, 50 + 8 * ln, lawn);
            }
            if (bed > 0.003) {
              var bn = noise(X * 14 + 1.1, z * 14 + 8.8) * 0.6 + g3 * 0.4;
              sR = lerp(sR, 112 + 24 * bn, bed); sG = lerp(sG, 82 + 18 * bn, bed); sB = lerp(sB, 56 + 12 * bn, bed);
              oR = lerp(oR, 84 + 18 * bn, bed); oG = lerp(oG, 70 + 14 * bn, bed); oB = lerp(oB, 60 + 10 * bn, bed);
            }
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
              var shine = smooth(1.13, 1.03, e) * smooth(0.99, 1.03, e) * 0.22 * (0.6 + g3 + g2);
              if (shine < 0) shine = 0;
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

    /* ---------- 木（かたまりで立体の形を作り、画素ノイズで葉むらの質感にする） ---------- */
    var PAL = {
      O: { dark: [20, 32, 30], mid: [46, 66, 52], light: [96, 116, 92], trunk: [40, 36, 34], haze: [152, 162, 164] },
      S: { dark: [14, 40, 16], mid: [58, 112, 30], light: [186, 208, 78], trunk: [64, 48, 34], haze: [204, 214, 190] }
    };
    var SCMAX = 0.03 * H;
    function makeTree(x, yb, h, w, n, hz, tint) {
      var cl = [], lobes = [], nl = 4 + Math.floor(rnd() * 4), i;
      for (i = 0; i < nl; i++) {
        var la = rnd() * Math.PI * 2, lr = 0.25 + rnd() * 0.5;
        lobes.push([Math.cos(la) * lr * 0.85, Math.sin(la) * lr * 0.6 - 0.1]);
      }
      for (i = 0; i < n; i++) {
        var lb = rnd() < 0.6 ? [0, 0.05] : lobes[Math.floor(rnd() * nl)];
        var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * (lb[0] === 0 ? 0.80 : 0.36);
        var px = lb[0] + Math.cos(a) * rr, py = lb[1] + Math.sin(a) * rr * 0.9;
        if (py > 0.72) py = 0.72 - rnd() * 0.2;               // 樹冠の下はやや平ら
        cl.push({ x: px, y: py, r: 0.13 + rnd() * 0.15, j: rnd(), k: rnd() });
      }
      cl.sort(function (p, q) { return (q.y - q.k * 0.6) - (p.y - p.k * 0.6); });
      return { x: x, yb: yb, h: h, w: w, cl: cl, hz: hz, tint: tint };
    }
    function drawTrunk(ctx, pal, T) {
      var cxp = T.x, cyp = T.yb - T.h * 0.60, ryp = T.h * 0.42;
      var tk = NJ.mix3(pal.trunk, pal.haze, T.hz), dk = NJ.mix3(pal.dark, pal.haze, T.hz);
      ctx.fillStyle = NJ.rgba(dk, 0.32);
      ctx.beginPath(); ctx.ellipse(cxp, T.yb, T.w * 0.46, Math.max(1.5, T.h * 0.02), 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = NJ.rgba(tk, 1); ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, T.w * 0.05);
      ctx.beginPath(); ctx.moveTo(cxp, T.yb); ctx.quadraticCurveTo(cxp + T.w * 0.03, T.yb - T.h * 0.2, cxp - T.w * 0.01, cyp); ctx.stroke();
      ctx.lineWidth = Math.max(1, T.w * 0.026);
      ctx.beginPath(); ctx.moveTo(cxp, T.yb - T.h * 0.17); ctx.quadraticCurveTo(cxp + T.w * 0.1, T.yb - T.h * 0.3, cxp + T.w * 0.22, cyp + ryp * 0.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cxp, T.yb - T.h * 0.21); ctx.quadraticCurveTo(cxp - T.w * 0.1, T.yb - T.h * 0.3, cxp - T.w * 0.24, cyp + ryp * 0.0); ctx.stroke();
    }
    function drawClumps(ctx, T) {
      var cxp = T.x, cyp = T.yb - T.h * 0.60, rxp = T.w * 0.5, ryp = T.h * 0.42, i;
      var gc = Math.round(T.hz * 255), bc = Math.round(clamp(T.w / 13 / SCMAX, 0.05, 1) * 255);
      function col(v, a) { return 'rgba(' + Math.round(v) + ',' + gc + ',' + bc + ',' + a + ')'; }
      for (i = 0; i < T.cl.length; i++) {
        var c = T.cl[i];
        if (c.j > 0.5) continue;
        ctx.fillStyle = col(26, 0.95);
        ctx.beginPath(); ctx.arc(cxp + c.x * rxp * 0.9, cyp + c.y * ryp * 0.9 + ryp * 0.05, c.r * rxp * 1.05, 0, 6.2832); ctx.fill();
      }
      for (i = 0; i < T.cl.length; i++) {
        var q = T.cl[i];
        var px = cxp + q.x * rxp, py = cyp + q.y * ryp, r = q.r * rxp;
        var up = clamp(0.60 - q.y * 0.55 + (q.j - 0.5) * 0.5, 0, 1);
        var hi = 70 + 185 * up, lo = 18 + 70 * up;
        var gd = ctx.createRadialGradient(px - r * 0.1, py - r * 0.36, r * 0.05, px, py, r);
        gd.addColorStop(0, col(hi, 1));
        gd.addColorStop(0.5, col(hi * 0.55 + lo * 0.45, 0.96));
        gd.addColorStop(0.82, col(lo, 0.7));
        gd.addColorStop(1, col(lo, 0));
        ctx.fillStyle = gd;
        ctx.beginPath(); ctx.arc(px, py, r, 0, 6.2832); ctx.fill();
      }
    }
    function treeGroup(list) {
      var ya = 1e9, yb = -1e9, i;
      for (i = 0; i < list.length; i++) {
        ya = Math.min(ya, list[i].yb - list[i].h * 1.12); yb = Math.max(yb, list[i].yb + 4);
        drawTrunk(xO, PAL.O, list[i]); drawTrunk(xS, PAL.S, list[i]);
      }
      ya = Math.max(top, Math.floor(ya)); yb = Math.min(H, Math.ceil(yb));
      var rows = yb - ya;
      var tm = NJ.canvas(W, rows), mx = tm.getContext('2d');
      mx.translate(0, -ya);
      for (i = 0; i < list.length; i++) drawClumps(mx, list[i]);
      var src = mx.getImageData(0, 0, W, rows).data;
      var tO = NJ.canvas(W, rows), tS = NJ.canvas(W, rows);
      var a = tO.getContext('2d'), b = tS.getContext('2d');
      var iO = a.createImageData(W, rows), iS = b.createImageData(W, rows);
      var dO = iO.data, dS = iS.data, pO = PAL.O, pS = PAL.S;
      for (var j = 0; j < rows; j++) {
        var y = ya + j;
        for (var x = 0; x < W; x++) {
          var p = (j * W + x) * 4, al = src[p + 3];
          if (al < 6) continue;
          var sc = Math.max(2.2, src[p + 2] / 255 * SCMAX), hz = src[p + 1] / 255, lt = src[p] / 255;
          var n = fbm(x / sc, y / sc * 1.2, 4, 256);                      // 葉のかたまり
          var n2 = fbm(x / sc + 0.12, (y - sc * 0.42) / sc * 1.2, 3, 256);   // すこし上をのぞく（上からの光）
          var aa = smooth(0.26, 0.52, al / 255 * (0.74 + 0.62 * n));
          if (aa <= 0.004) continue;
          var Lv = clamp(lt * 0.92 + n * 0.34 + (n - n2) * 0.95 - 0.02, 0, 1);
          var r, g, bl, k;
          // くもり
          if (Lv < 0.5) { k = Lv * 2; r = lerp(pO.dark[0], pO.mid[0], k); g = lerp(pO.dark[1], pO.mid[1], k); bl = lerp(pO.dark[2], pO.mid[2], k); }
          else { k = Lv * 2 - 1; r = lerp(pO.mid[0], pO.light[0], k); g = lerp(pO.mid[1], pO.light[1], k); bl = lerp(pO.mid[2], pO.light[2], k); }
          dO[p] = lerp(r, pO.haze[0], hz); dO[p + 1] = lerp(g, pO.haze[1], hz); dO[p + 2] = lerp(bl, pO.haze[2], hz); dO[p + 3] = aa * 255;
          // 日なた（正面から日が当たる）
          var Ls = clamp(Lv * 1.08 + 0.02, 0, 1);
          if (Ls < 0.5) { k = Ls * 2; r = lerp(pS.dark[0], pS.mid[0], k); g = lerp(pS.dark[1], pS.mid[1], k); bl = lerp(pS.dark[2], pS.mid[2], k); }
          else { k = Ls * 2 - 1; k = k * k * (3 - 2 * k) * 0.92; r = lerp(pS.mid[0], pS.light[0], k); g = lerp(pS.mid[1], pS.light[1], k); bl = lerp(pS.mid[2], pS.light[2], k); }
          dS[p] = lerp(r, pS.haze[0], hz); dS[p + 1] = lerp(g, pS.haze[1], hz); dS[p + 2] = lerp(bl, pS.haze[2], hz); dS[p + 3] = aa * 255;
        }
      }
      a.putImageData(iO, 0, 0); b.putImageData(iS, 0, 0);
      xO.drawImage(tO, 0, ya); xS.drawImage(tS, 0, ya);
      NJ.free(tO); NJ.free(tS); NJ.free(tm);
    }
    xO.save(); xO.translate(0, -top); xS.save(); xS.translate(0, -top);
    var g1t = [], g2t = [], g3t = [];
    // 草原の奥の並木（まんなかは谷が見えるように低く）
    var nLine = 40;
    for (var ti = 0; ti < nLine; ti++) {
      var tu = (ti + 0.5 + (rnd() - 0.5) * 0.9) / nLine;
      var gap = 1 - 0.80 * Math.exp(-Math.pow((tu - 0.535) / 0.085, 2));
      var zt = 120 + rnd() * 90;
      var hm = (7 + rnd() * 9) * gap;
      if (hm < 2.2) hm = 2.2;
      var th = hm * f / zt, tw = th * (0.8 + rnd() * 0.55);
      g1t.push(makeTree(tu * W, yh + HCAM * f / zt, th, tw, 26 + Math.floor(rnd() * 12), 0.36, [1, 1, 1]));
    }
    // 少し手前の木立
    var mids = [[0.040, 62, 9], [0.335, 84, 7.5], [0.660, 72, 8.5], [0.972, 55, 10], [0.605, 98, 6.5], [0.415, 108, 6], [0.118, 90, 8]];
    for (var mi = 0; mi < mids.length; mi++) {
      var m = mids[mi], mh = m[2] * f / m[1];
      g2t.push(makeTree(m[0] * W, yh + HCAM * f / m[1], mh, mh * (0.85 + rnd() * 0.3), 70, 0.2, [1, 1, 1]));
    }
    // 主役の木
    g3t.push(makeTree(0.245 * W, yh + 0.040 * H, 0.255 * H, 0.225 * H, 230, 0.05, [1, 1, 1]));
    g3t.push(makeTree(0.800 * W, yh + 0.030 * H, 0.185 * H, 0.155 * H, 170, 0.08, [1, 1, 1]));
    g3t.push(makeTree(0.866 * W, yh + 0.026 * H, 0.130 * H, 0.115 * H, 120, 0.10, [1, 1, 1]));
    var groups = [g1t, g2t, g3t];
    for (var gi = 0; gi < groups.length; gi++) {
      groups[gi].sort(function (a, b) { return a.yb - b.yb; });
      treeGroup(groups[gi]);
      await NJ.pause();
    }

    /* ---------- 小さな花 ---------- */
    for (var fi = 0; fi < 520; fi++) {
      var fy = lerp(0.635 * H, 0.99 * H, Math.pow(rnd(), 1.5)), fxp = rnd() * W;
      var fz = HCAM * f / (fy - yh), fX = (fxp - cx) * fz / f;
      var kind = rnd(), jit = rnd();
      if (Math.abs(fX - NJ.pathX(fz)) < 1.35) continue;
      if (noise(fX * 0.16 + 40, fz * 0.16 + 3) < 0.16) continue;      // 咲く所はかたまる
      var fr = Math.max(0.8, 0.013 * f / fz);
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
