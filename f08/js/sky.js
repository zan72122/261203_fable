/* 空・雲・虹・光のすじ・霧のテクスチャを Canvas 2D の画素操作だけで生成する */
(function () {
  'use strict';
  var NJ = window.NJ;
  var clamp = NJ.clamp, smooth = NJ.smooth, fbm = NJ.fbm;

  /* 画面の幾何。太陽は見ている人の真後ろ・低い位置にあり、
     虹は「太陽と反対の点(A)」を中心とする円になる */
  NJ.makeGeom = function (W, H) {
    var G = { W: W, H: H };
    G.U = H / 1000;
    G.yh = Math.round(H * 0.60);           // 目の高さの水平線
    G.Ax = W * 0.5;
    G.Ay = H * 0.80;                       // 太陽と反対の点（地面の中）
    var d = G.Ay - G.yh;
    G.R = Math.min(Math.sqrt(0.46 * W * 0.46 * W + d * d), 0.72 * H);   // 虹の半径（42度ぶん）
    G.k = G.R / 42;                        // 1度あたりの画素
    G.f = G.k * 57.2958;                   // 焦点距離（画素）
    G.thMin = Math.asin(d / G.R) + 0.02;   // 水平線より上に出る角度の範囲
    G.thMax = Math.PI - G.thMin;
    G.skyH = Math.round(H * 0.66);         // 空テクスチャが受けもつ高さ
    G.dIn = 40.3; G.dOut = 43.8;           // 主虹（内側=むらさき, 外側=あか）
    G.d2In = 50.2; G.d2Out = 54.8;         // 副虹
    // 庭を見下ろすときの視線の傾き（画素）。首を下へ回すだけなので、景色も虹の輪もいっしょに上へずれる
    G.T = Math.round(H * 0.58);
    G.EX = G.T + Math.round(H * 0.01);     // 地面を画面の下はしより先まで作っておく量
    return G;
  };

  function field(tw, th, fn) {
    var a = new Float32Array(tw * th);
    for (var j = 0; j < th; j++) fn(a, j, j * tw);
    return a;
  }

  NJ.buildSky = async function (G) {
    var S = {};
    var W = G.W, H = G.H, yh = G.yh;
    var res = 0.46;
    var tileW = Math.round(W * 1.5);                 // 画面上のタイル幅
    var tw = Math.round(tileW * res), th = Math.round(G.skyH * res);
    S.tileW = tileW; S.tw = tw; S.th = th;

    var PX = 5;                                      // 基本周期
    var tArr = new Float32Array(th), vArr = new Float32Array(th), oArr = new Float32Array(th);
    for (var j = 0; j < th; j++) {
      var y = (j + 0.5) / th * G.skyH;
      var t = (yh - y) / yh;                         // 0=水平線, 1=画面の上
      tArr[j] = t;
      var tt = Math.max(t, -0.08) + 0.30;
      vArr[j] = 2.3 / tt;
      var dv = 2.3 / (tt * tt) / (yh * res);         // 1画素あたりの v 変化
      // 遠くの雲ほど細部が潰れる → オクターブを減らす
      oArr[j] = clamp(Math.log(0.5 / dv) / Math.LN2 + 1, 1.2, 6);
    }

    /* --- 3つの雲の密度場 --- */
    var Fo = field(tw, th, function (a, j, o) {
      var v = vArr[j], oc = Math.min(oArr[j], 5);
      for (var i = 0; i < tw; i++) a[o + i] = fbm(i / tw * PX + 11.3, v * 0.9 + 3.7, oc, PX);
    });
    await NJ.pause();
    var Fb = field(tw, th, function (a, j, o) {
      var v = vArr[j], oc = oArr[j];
      for (var i = 0; i < tw; i++) a[o + i] = fbm(i / tw * PX + 41.7, v * 1.25 + 21.1, oc, PX);
    });
    await NJ.pause();
    var Fn = field(tw, th, function (a, j, o) {
      var v = vArr[j], oc = oArr[j];
      for (var i = 0; i < tw; i++) a[o + i] = fbm(i / tw * PX * 2 + 73.1, v * 1.7 + 57.9, oc, PX * 2);
    });
    await NJ.pause();

    function tex(fn) {
      var c = NJ.canvas(tw, th), x = c.getContext('2d');
      var im = x.createImageData(tw, th), d = im.data;
      for (var j = 0; j < th; j++) fn(d, j, j * tw);
      x.putImageData(im, 0, 0);
      return c;
    }

    /* --- 雨雲のシート（不透明）と、薄い所から穴があく版 --- */
    function overcastColor(j, i, out) {
      var t = tArr[j], f = Fo[j * tw + i];
      var g = smooth(0.0, 0.85, t);
      var m = f * (30 + 22 * g);
      var hz = 1 - smooth(-0.05, 0.22, t);           // 水平線近くは雨で白くけむる
      out[0] = 176 - 50 * g + m + hz * 8;
      out[1] = 180 - 47 * g + m + hz * 8;
      out[2] = 185 - 41 * g + m * 0.92 + hz * 8;
    }
    var col = [0, 0, 0];
    S.over = tex(function (d, j, o) {
      for (var i = 0; i < tw; i++) {
        overcastColor(j, i, col);
        var p = (o + i) * 4;
        d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255;
      }
    });
    S.overHoles = tex(function (d, j, o) {
      var t = tArr[j];
      for (var i = 0; i < tw; i++) {
        overcastColor(j, i, col);
        var hole = Fo[o + i] + 0.30 * (t - 0.45) + 0.25 * Fn[o + i];
        var a = 1 - smooth(0.02, 0.30, hole);
        var p = (o + i) * 4;
        // 穴のふちは光を通して明るい
        var rim = smooth(0.25, 0.9, 1 - a) * 46;
        d[p] = col[0] + rim; d[p + 1] = col[1] + rim; d[p + 2] = col[2] + rim; d[p + 3] = a * 255;
      }
    });
    await NJ.pause();

    /* --- 遠ざかっていく雨雲の土手（暗い青灰色、てっぺんに日が当たる） --- */
    S.bank = tex(function (d, j, o) {
      var t = tArr[j];
      var cov = 1 - smooth(0.24, 0.80, t);
      var ja = Math.max(0, j - 3) * tw, jb = Math.min(th - 1, j + 3) * tw;
      for (var i = 0; i < tw; i++) {
        var f = Fb[o + i];
        var dens = f * 1.15 + (cov * 2 - 1) * 0.80;
        var a = smooth(-0.06, 0.20, dens);
        var p = (o + i) * 4;
        if (a <= 0.003) { d[p + 3] = 0; continue; }
        var grad = (Fb[jb + i] - Fb[ja + i]);        // 下が濃く上が薄い = 上のふち
        var covUp = 1 - smooth(0.24, 0.80, tArr[Math.max(0, j - 3)]);
        var topEdge = clamp((grad + (cov - covUp) * 1.9) * 2.6, 0, 1);
        var face = smooth(-0.05, 0.55, f);
        var r = 58 + 54 * face, g = 68 + 54 * face, b = 92 + 52 * face;
        var lit = topEdge * (0.35 + 0.65 * smooth(0.12, 0.5, t)) * (1 - smooth(0.2, 0.9, dens) * 0.75);
        r += (240 - r) * lit; g += (229 - g) * lit; b += (212 - b) * lit;
        var hz = (1 - smooth(-0.02, 0.20, t)) * 0.72;  // 遠くほど空気の色に溶ける
        r += (150 - r) * hz; g += (163 - g) * hz; b += (182 - b) * hz;
        // 遠くでまだ降っている雨のすじ
        if (t < 0.2) {
          var st = fbm(i / tw * PX * 4, t * 2.0, 3, PX * 4) * 0.5 + 0.5;
          var sh = (1 - smooth(0.02, 0.2, t)) * st * 0.20;
          r += (128 - r) * sh; g += (138 - g) * sh; b += (154 - b) * sh;
        }
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = a * 255;
      }
    });
    await NJ.pause();

    /* --- 手前のちぎれ雲（正面から日を受けて白くかがやく） --- */
    S.near = tex(function (d, j, o) {
      var t = tArr[j];
      var ja = Math.max(0, j - 3) * tw, jb = Math.min(th - 1, j + 3) * tw;
      for (var i = 0; i < tw; i++) {
        var f = Fn[o + i];
        var dens = f - 0.20 + 0.16 * smooth(0.25, 0.95, t) - 0.5 * (1 - smooth(0.12, 0.34, t));
        var a = smooth(-0.02, 0.30, dens) * 0.93;
        var p = (o + i) * 4;
        if (a <= 0.003) { d[p + 3] = 0; continue; }
        var grad = Fn[jb + i] - Fn[ja + i];
        var sh = smooth(-0.26, 0.14, grad);
        var core = smooth(0.1, 0.5, dens);
        var r = 150 + 100 * sh, g = 160 + 86 * sh, b = 182 + 52 * sh;
        r -= core * (1 - sh) * 26; g -= core * (1 - sh) * 24; b -= core * (1 - sh) * 14;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = a * 255;
      }
    });
    await NJ.pause();

    /* --- 晴れた空のグラデーション（太陽と反対側の深い青） --- */
    (function () {
      var c = NJ.canvas(4, 256), x = c.getContext('2d');
      var im = x.createImageData(4, 256), d = im.data;
      for (var j = 0; j < 256; j++) {
        var y = (j + 0.5) / 256 * G.skyH;
        var t = clamp((yh - y) / yh, 0, 1);
        var e = Math.pow(t, 0.75);
        var r = 176 - 124 * e, g = 204 - 104 * e, b = 228 - 56 * e;
        for (var i = 0; i < 4; i++) {
          var p = (j * 4 + i) * 4;
          d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
        }
      }
      x.putImageData(im, 0, 0);
      S.clear = c;
    })();

    /* --- 虹（主虹＋内側の明るさ／副虹＋あいだの暗い帯） --- */
    var LUT = [
      [0.00, 150, 70, 235], [0.14, 84, 86, 255], [0.30, 40, 160, 255], [0.46, 50, 215, 110],
      [0.60, 215, 235, 50], [0.72, 255, 205, 35], [0.84, 255, 125, 25], [1.00, 255, 45, 45]
    ];
    function spec(t, out) {
      t = clamp(t, 0, 1);
      for (var q = 1; q < LUT.length; q++) {
        if (t <= LUT[q][0]) {
          var a = LUT[q - 1], b = LUT[q], u = (t - a[0]) / (b[0] - a[0]);
          out[0] = a[1] + (b[1] - a[1]) * u; out[1] = a[2] + (b[2] - a[2]) * u; out[2] = a[3] + (b[3] - a[3]) * u;
          return;
        }
      }
      out[0] = 255; out[1] = 45; out[2] = 45;
    }
    NJ.spectrum = spec;

    var bres = 0.5;
    var bw = Math.round(W * bres), bh = Math.round(H * bres);
    S.bw = bw; S.bh = bh;
    var c1 = NJ.canvas(bw, bh), c2 = NJ.canvas(bw, bh);
    var x1 = c1.getContext('2d'), x2 = c2.getContext('2d');
    var i1 = x1.createImageData(bw, bh), i2 = x2.createImageData(bw, bh);
    var d1 = i1.data, d2 = i2.data, sc = [0, 0, 0];
    var bandW = G.dOut - G.dIn;
    for (var by = 0; by < bh; by++) {
      var sy = (by + 0.5) / bres;
      var gfade = 1 - smooth(yh - 0.01 * H, yh + 0.05 * H, sy);
      if (gfade <= 0) continue;
      for (var bx = 0; bx < bw; bx++) {
        var sx = (bx + 0.5) / bres;
        var dx = sx - G.Ax, dy = sy - G.Ay;
        var del = Math.sqrt(dx * dx + dy * dy) / G.k;      // Aからの角度（度）
        var p = (by * bw + bx) * 4;
        if (del < G.dOut + 0.6) {
          var tt2 = (del - G.dIn) / bandW;
          var env = smooth(-0.06, 0.16, tt2) * (1 - smooth(0.90, 1.07, tt2));
          env *= 0.62 + 0.38 * smooth(0.0, 0.62, tt2);      // 赤〜黄がいちばん明るい
          var glow = del < G.dIn + 1 ? 0.19 * Math.exp((del - G.dIn) / 9.5) * smooth(G.dIn + 1, G.dIn - 0.6, del) : 0;
          // 過剰虹（内側のうすい縞）
          var sup = 0;
          if (del < G.dIn + 0.3 && del > G.dIn - 3.2) {
            var q2 = (G.dIn + 0.3 - del);
            sup = 0.065 * Math.exp(-q2 / 1.3) * (0.5 + 0.5 * Math.cos(q2 * 5.2));
          }
          spec(tt2, sc);
          var thb = Math.atan2(-dy, dx);
          var vary = 0.86 + 0.14 * fbm(thb * 3.1 + 2.2, 0.5, 2, 256) + 0.10 * Math.abs(Math.cos(thb));
          var aBand = env * 0.88 * vary, aSup = sup, aGl = glow;
          var at = aBand + aSup + aGl;
          if (at > 0.002) {
            // 縞はうすい桃〜緑、内側は白っぽい光
            var sr = 215, sg = 150 + 80 * Math.cos((G.dIn - del) * 5.2), sb = 235;
            d1[p] = (sc[0] * aBand + sr * aSup + 236 * aGl) / at;
            d1[p + 1] = (sc[1] * aBand + sg * aSup + 242 * aGl) / at;
            d1[p + 2] = (sc[2] * aBand + sb * aSup + 255 * aGl) / at;
            d1[p + 3] = clamp(at, 0, 1) * 255 * gfade;
          }
        }
        if (del > G.dOut - 0.4 && del < G.d2Out + 0.8) {
          var dark = smooth(G.dOut - 0.2, G.dOut + 1.6, del) * (1 - smooth(G.d2In - 1.2, G.d2In + 0.5, del)) * 0.20;
          var t3 = (del - G.d2In) / (G.d2Out - G.d2In);
          var e3 = smooth(-0.08, 0.2, t3) * (1 - smooth(0.82, 1.08, t3)) * 0.33;
          spec(1 - t3, sc);
          var a3 = dark + e3;
          if (a3 > 0.002) {
            d2[p] = (20 * dark + sc[0] * e3) / a3;
            d2[p + 1] = (26 * dark + sc[1] * e3) / a3;
            d2[p + 2] = (44 * dark + sc[2] * e3) / a3;
            d2[p + 3] = a3 * 255 * gfade;
          }
        }
      }
    }
    x1.putImageData(i1, 0, 0); x2.putImageData(i2, 0, 0);
    S.bow = c1; S.bow2 = c2;
    await NJ.pause();

    /* --- 光のすじ（太陽と反対の点へ集まって見える） --- */
    var rres = 0.25;
    var rw = Math.round(W * rres), rh = Math.round(H * rres);
    S.rw = rw; S.rh = rh;
    var cr = NJ.canvas(rw, rh), xr = cr.getContext('2d');
    var ir = xr.createImageData(rw, rh), dr = ir.data;
    for (var ry = 0; ry < rh; ry++) {
      var yy = (ry + 0.5) / rres;
      var below = 1 - 0.78 * smooth(yh - 0.03 * H, yh + 0.07 * H, yy);
      for (var rx = 0; rx < rw; rx++) {
        var xx = (rx + 0.5) / rres;
        var ddx = xx - G.Ax, ddy = yy - G.Ay;
        var rr = Math.sqrt(ddx * ddx + ddy * ddy) / G.R;
        var th2 = Math.atan2(-ddy, ddx);
        var st2 = 0.55 + 0.75 * fbm(th2 * 9.0 + 5, rr * 0.35, 3, 256);
        var mist = 0.78 + 0.5 * fbm(xx / H * 5, yy / H * 5 + 9, 2, 256);
        var rad = 0.16 * smooth(0.2, 0.6, rr) + 0.84 * smooth(0.80, 1.05, rr);   // 輪より外（上からさしこむ側）がよく見える
        var a2 = clamp(st2 * mist, 0, 1.2) * rad * below;
        var pp = (ry * rw + rx) * 4;
        dr[pp] = 255; dr[pp + 1] = 242; dr[pp + 2] = 212; dr[pp + 3] = clamp(a2, 0, 1) * 255;
      }
    }
    xr.putImageData(ir, 0, 0);
    S.rays = cr;

    /* --- 谷にただよう霧（冷たい色／日を受けた色） --- */
    var fw = Math.round(W * 1.25 * 0.3), fh = Math.round(H * 0.26 * 0.3);
    S.fogTileW = Math.round(W * 1.25);
    function fogTex(r, g, b) {
      var c = NJ.canvas(fw, fh), x = c.getContext('2d');
      var im = x.createImageData(fw, fh), d = im.data;
      for (var j = 0; j < fh; j++) {
        var v = j / (fh - 1);
        var envv = smooth(0, 0.42, v) * (1 - smooth(0.62, 1, v));
        for (var i = 0; i < fw; i++) {
          var n = fbm(i / fw * 4 + 3.3, v * 1.1 + 8.8, 4, 4);
          var n2 = fbm(i / fw * 8 + 13.3, v * 2.6 + 1.8, 3, 8);
          var a = smooth(-0.30, 0.42, n + 0.35 * n2) * envv;
          var p = (j * fw + i) * 4;
          d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = a * 255;
        }
      }
      x.putImageData(im, 0, 0);
      return c;
    }
    S.fogCool = fogTex(196, 202, 206);
    S.fogWarm = fogTex(248, 240, 224);
    S.shade = fogTex(14, 34, 44);          // 草原を流れる雲のかげ

    /* --- 雨のベール（遠くを白くけむらせる）と周辺減光。ディザなしで画素から作る --- */
    (function () {
      var c = NJ.canvas(8, 128), x = c.getContext('2d'), im = x.createImageData(8, 128), d = im.data;
      var st = [[0.0, 158, 164, 172, 0.30], [0.42, 172, 177, 183, 0.58], [0.60, 176, 181, 186, 0.74], [0.72, 160, 166, 168, 0.42], [1.0, 120, 128, 128, 0.10]];
      for (var j = 0; j < 128; j++) {
        var v = j / 127, q = 1;
        while (q < st.length - 1 && v > st[q][0]) q++;
        var a = st[q - 1], b = st[q], u = (v - a[0]) / (b[0] - a[0]);
        for (var i = 0; i < 8; i++) {
          var p = (j * 8 + i) * 4;
          d[p] = a[1] + (b[1] - a[1]) * u; d[p + 1] = a[2] + (b[2] - a[2]) * u; d[p + 2] = a[3] + (b[3] - a[3]) * u;
          d[p + 3] = (a[4] + (b[4] - a[4]) * u) * 255;
        }
      }
      x.putImageData(im, 0, 0);
      S.veil = c;
      var vw = Math.round(W / 6), vh = Math.round(H / 6);
      var cv = NJ.canvas(vw, vh), xv = cv.getContext('2d'), iv = xv.createImageData(vw, vh), dv = iv.data;
      for (var y = 0; y < vh; y++) for (var xx = 0; xx < vw; xx++) {
        var nx = (xx + 0.5) / vw - 0.5, ny = ((y + 0.5) / vh - 0.48) * (H / W);
        var r = Math.sqrt(nx * nx + ny * ny);
        var pp = (y * vw + xx) * 4;
        dv[pp] = 8; dv[pp + 1] = 14; dv[pp + 2] = 24; dv[pp + 3] = smooth(0.30, 0.68, r) * 0.36 * 255;
      }
      xv.putImageData(iv, 0, 0);
      S.vignette = cv;
    })();

    return S;
  };
})();
