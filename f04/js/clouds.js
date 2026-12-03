/* 雲：低解像度バッファへ画素単位で描く（ノイズ＋包絡）。Canvas 2D の ImageData のみ使用。
   - T1: セル状ノイズ（もくもくした塊）  T2: 細かいゆらぎ
   - L1/L2: 光の方向への差分（塊の左上が明るく、右下が陰になる）
   - 包絡 E: 小さな積雲 → 大きく育つ雲 → 空ぜんたい  を cover(0..1) で連続的に変える */
'use strict';
(function () {
  var C = G.clouds = {};
  var S1 = 512, S2 = 256;
  var T1, L1, T2, L2;

  function buildWorley(size, cells, rnd, out, weight, warpX, warpY, warpAmp) {
    var cs = size / cells, n = cells, amp = (warpAmp || 0) * cs;
    var px = new Float32Array(n * n), py = new Float32Array(n * n);
    for (var i = 0; i < n * n; i++) {
      px[i] = ((i % n) + 0.15 + rnd() * 0.7) * cs;
      py[i] = (((i / n) | 0) + 0.15 + rnd() * 0.7) * cs;
    }
    var inv = 1 / (cs * 0.92);
    for (var y0 = 0; y0 < size; y0++) {
      for (var x0 = 0; x0 < size; x0++) {
        var x = x0, y = y0;
        if (amp) {
          x = x0 + (warpX[y0 * size + x0] - 0.5) * amp; y = y0 + (warpY[y0 * size + x0] - 0.5) * amp;
          x = ((x % size) + size) % size; y = ((y % size) + size) % size;
        }
        var cy = (y / cs) | 0, cx = (x / cs) | 0, best = 1e9;
        if (cy >= n) cy = n - 1; if (cx >= n) cx = n - 1;
        for (var oy = -1; oy <= 1; oy++) {
          var yy = cy + oy, wy = 0;
          if (yy < 0) { yy += n; wy = -size; } else if (yy >= n) { yy -= n; wy = size; }
          for (var ox = -1; ox <= 1; ox++) {
            var xx = cx + ox, wx = 0;
            if (xx < 0) { xx += n; wx = -size; } else if (xx >= n) { xx -= n; wx = size; }
            var k = yy * n + xx;
            var dx = px[k] + wx - x, dy = py[k] + wy - y;
            var d = dx * dx + dy * dy;
            if (d < best) best = d;
          }
        }
        var v = 1 - best * inv * inv; // 丸いこぶ
        if (v < 0) v = 0;
        out[y0 * size + x0] += v * weight;
      }
    }
  }

  function buildValue(size, cells, rnd, out, weight) {
    var n = cells, lat = new Float32Array(n * n);
    for (var i = 0; i < n * n; i++) lat[i] = rnd();
    var cs = size / n;
    for (var y = 0; y < size; y++) {
      var gy = y / cs, y0 = gy | 0, fy = gy - y0, y1 = (y0 + 1) % n;
      fy = fy * fy * (3 - 2 * fy);
      for (var x = 0; x < size; x++) {
        var gx = x / cs, x0 = gx | 0, fx = gx - x0, x1 = (x0 + 1) % n;
        fx = fx * fx * (3 - 2 * fx);
        var a = lat[y0 * n + x0], b = lat[y0 * n + x1], c = lat[y1 * n + x0], d = lat[y1 * n + x1];
        out[y * size + x] += (a + (b - a) * fx + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy) * weight;
      }
    }
  }

  function blur(src, size, rad, passes) {
    var tmp = new Float32Array(size * size), m = size - 1, k = 1 / (rad * 2 + 1);
    for (var ps = 0; ps < passes; ps++) {
      var x, y, d, acc;
      for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
        acc = 0; for (d = -rad; d <= rad; d++) acc += src[y * size + ((x + d) & m)];
        tmp[y * size + x] = acc * k;
      }
      for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
        acc = 0; for (d = -rad; d <= rad; d++) acc += tmp[((y + d) & m) * size + x];
        src[y * size + x] = acc * k;
      }
    }
  }

  function toBytes(src, size, spread) {
    var n = size * size, mean = 0, i;
    for (i = 0; i < n; i++) mean += src[i];
    mean /= n;
    var sd = 0;
    for (i = 0; i < n; i++) { var d = src[i] - mean; sd += d * d; }
    sd = Math.sqrt(sd / n);
    var out = new Uint8Array(n), k = spread / sd;
    for (i = 0; i < n; i++) {
      var v = 128 + (src[i] - mean) * k;
      out[i] = v < 0 ? 0 : (v > 255 ? 255 : v);
    }
    return out;
  }

  function lightOf(T, size, off, gain) {
    var out = new Uint8Array(size * size), m = size - 1;
    var ox = Math.round(-0.55 * off), oy = Math.round(-0.83 * off);
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var a = T[y * size + x], b = T[((y + oy) & m) * size + ((x + ox) & m)];
      var v = 128 + (a - b) * gain;
      out[y * size + x] = v < 0 ? 0 : (v > 255 ? 255 : v);
    }
    return out;
  }

  C.initTextures = function () {
    if (T1) return;
    var r = G.rng(20261203);
    var f1 = new Float32Array(S1 * S1);
    var wx = new Float32Array(S1 * S1), wy = new Float32Array(S1 * S1);
    buildValue(S1, 5, r, wx, 0.7); buildValue(S1, 11, r, wx, 0.3);
    buildValue(S1, 5, r, wy, 0.7); buildValue(S1, 11, r, wy, 0.3);
    buildWorley(S1, 3, r, f1, 0.52, wx, wy, 0.9);
    buildWorley(S1, 6, r, f1, 0.30, wx, wy, 1.1);
    buildWorley(S1, 13, r, f1, 0.13, wx, wy, 1.2);
    buildValue(S1, 3, r, f1, 0.34);
    buildValue(S1, 7, r, f1, 0.16);
    blur(f1, S1, 2, 2);
    T1 = toBytes(f1, S1, 46);
    L1 = lightOf(T1, S1, 10, 1.7);
    var f2 = new Float32Array(S2 * S2);
    var vx = new Float32Array(S2 * S2), vy = new Float32Array(S2 * S2);
    buildValue(S2, 6, r, vx, 1); buildValue(S2, 6, r, vy, 1);
    buildValue(S2, 4, r, f2, 0.46);
    buildValue(S2, 8, r, f2, 0.27);
    buildValue(S2, 16, r, f2, 0.15);
    buildWorley(S2, 9, r, f2, 0.22, vx, vy, 1.2);
    blur(f2, S2, 1, 1);
    T2 = toBytes(f2, S2, 44);
    L2 = lightOf(T2, S2, 4, 2.0);
  };

  // ---- バッファ ----
  var CW = 0, CH = 0, cs = 2, W = 0, SKYH = 0, HH = 0;
  var canvas, cctx, img, px32;
  var gcanvas, gctx, gimg, gx32;   // 光が雲の内側を照らすときの「透け具合」
  var rowS, rowV;                  // 行ごとの拡大率・縦位置（地平線に近いほど細かく＝遠い）
  var GC = 8, GW, GH, envE, envL;  // 粗い格子上の包絡
  var lut = new Uint32Array(256);
  var skyRow;                      // 行ごとの空の色（雲のないところ・雲のふちの下地）
  var band = 0, NB = 3;
  var fair = [];
  // 主役の雲のこぶ（中心からのずれ, 横幅比, 高さ比）
  var LOBES = [[0, 1, 0.84], [-0.50, 0.62, 0.56], [0.52, 0.66, 0.47], [0.13, 0.50, 1.08], [-0.22, 0.42, 0.93]];

  C.resize = function (w, skyH, cellPx) {
    W = w; SKYH = skyH; cs = cellPx; HH = skyH / 0.66;
    CW = Math.ceil(w / cs); CH = Math.ceil(skyH / cs);
    canvas = G.makeCanvas(CW, CH); cctx = canvas.getContext('2d');
    img = cctx.createImageData(CW, CH); px32 = new Uint32Array(img.data.buffer);
    gcanvas = G.makeCanvas(CW, CH); gctx = gcanvas.getContext('2d');
    gimg = gctx.createImageData(CW, CH); gx32 = new Uint32Array(gimg.data.buffer);
    rowS = new Float32Array(CH); rowV = new Float32Array(CH); skyRow = new Uint32Array(CH);
    var acc = 0;
    for (var j = 0; j < CH; j++) {
      var yn = j / CH;
      var s = 1 + 1.6 * Math.pow(yn, 1.7);
      rowS[j] = s; rowV[j] = acc;
      acc += s * (1 + 0.9 * yn * yn);
    }
    GW = Math.ceil(CW / GC) + 2; GH = Math.ceil(CH / GC) + 2;
    envE = new Float32Array(GW * GH); envL = new Float32Array(GW * GH);
    C.canvas = canvas; C.glowMask = gcanvas; C.CW = CW; C.CH = CH;
    // 晴れの日の小さな積雲（x, 雲底y, 横幅, 高さ：画面比）
    var r = G.rng(77);
    fair = [];
    var defs = [[0.17, 0.30, 0.070, 0.062], [0.77, 0.235, 0.085, 0.074], [0.95, 0.415, 0.058, 0.040],
                [0.30, 0.475, 0.046, 0.030], [0.655, 0.485, 0.040, 0.026]];
    for (var i = 0; i < defs.length; i++) {
      var a = defs[i][2] * W, b = defs[i][3] * HH;
      fair.push({
        x: defs[i][0] * W, y: defs[i][1] * HH, a: a, b: b, ph: r() * 6.28, sp: 0.55 - defs[i][1] * 0.6,
        lobes: [[0, 1, 1], [-0.55 - r() * 0.2, 0.55 + r() * 0.2, 0.55 + r() * 0.25], [0.5 + r() * 0.25, 0.6 + r() * 0.2, 0.5 + r() * 0.3]]
      });
    }
    band = 0; C.full = true;
  };

  function sstep(a, b, v) { var t = (v - a) / (b - a); t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); }

  // 包絡：小さな積雲たち＋育つ主役の雲。E は envE へ、こぶの向き（光の当たり方）は envL へ
  function buildEnvelope(st) {
    var c = st.cover;
    var grow = sstep(0.0, 0.62, c), spread = sstep(0.42, 1.0, c);
    var mx = W * 0.47 + (st.shiftX || 0), mk = st.mainK === undefined ? 1 : st.mainK;
    var mby = HH * G.lerp(0.455, 0.505, grow) + HH * 0.24 * spread;        // 雲底
    var ma = W * (0.060 + 0.235 * grow) + W * 1.10 * spread * spread;       // 横の広がり
    var mb = HH * (0.052 + 0.44 * grow) + HH * 0.80 * spread;               // 背の高さ
    var lift = sstep(0.78, 1.0, c) * 3.4;                                   // 最後は空ぜんたいを覆う
    var flat = 1 - 0.75 * sstep(0.7, 1.0, c);                               // 覆ったあとは塔の陰影を弱める
    var t = st.time, i, k;
    var fairK = 1 - sstep(0.72, 1.0, c);
    var fx = [];
    for (i = 0; i < fair.length; i++) {
      var f = fair[i], span = W + f.a * 5;
      fx[i] = (((f.x + st.driftX * f.sp + f.a * 2.5) % span) + span) % span - f.a * 2.5;
    }
    for (var gy = 0; gy < GH; gy++) {
      var y = gy * GC * cs;
      for (var gx = 0; gx < GW; gx++) {
        var x = gx * GC * cs;
        var best = -9, bl = 0, e, dx, dy, q, tt, l;
        for (k = 0; k < LOBES.length; k++) {
          var lb = LOBES[k];
          dx = (x - (mx + lb[0] * ma)) / (ma * lb[1]); q = 1 - dx * dx;
          dy = mby - y;
          if (dy >= 0) { tt = dy / (mb * lb[2]); e = 2.4 * (q - tt * tt); l = -0.5 * dx + 0.95 * tt - 0.42; }
          else { tt = -dy / (mb * 0.08 + 12); e = 2.4 * (q - tt * tt); l = -0.5 * dx - 0.5 - tt * 0.3; }
          if (e > best) { best = e; bl = l * flat; }
        }
        if (mk < 1) best = best * mk - (1 - mk) * 3.5;
        if (fairK > 0) {
          for (i = 0; i < fair.length; i++) {
            var b = fair[i], pulse = 1 + 0.07 * Math.sin(t * 0.21 + b.ph);
            for (k = 0; k < 3; k++) {
              var lo = b.lobes[k];
              dx = (x - (fx[i] + lo[0] * b.a)) / (b.a * lo[1] * pulse);
              q = 1 - dx * dx;
              dy = b.y - y;
              if (dy >= 0) { tt = dy / (b.b * lo[2] * pulse); e = 1.3 * (q - tt * tt); l = -0.45 * dx + 0.9 * tt - 0.30; }
              else { tt = -dy / (b.b * 0.16 + 5); e = 1.3 * (q - tt * tt); l = -0.45 * dx - 0.45; }
              e = e * fairK - (1 - fairK) * 3;
              if (e > best) { best = e; bl = l; }
            }
          }
        }
        if (best < -4) best = -4;
        envE[gy * GW + gx] = best + lift;
        envL[gy * GW + gx] = bl < -1.2 ? -1.2 : (bl > 1.2 ? 1.2 : bl);
      }
    }
  }

  function buildLUT(st) {
    var d = st.dark;
    // 晴れ：青みのある陰 → 白   雷雨：暗い藍 → 鈍い灰。 陰が先に暗くなり、明るい頂はあとから暗くなる
    var s0 = [146, 164, 194], m0 = [222, 231, 244], h0 = [255, 255, 255];
    var s1 = [24, 28, 38], m1 = [54, 60, 74], h1 = [112, 120, 137];
    var ds = sstep(0.0, 0.9, d), dm = sstep(0.2, 0.95, d), dh = sstep(0.5, 1.0, d);
    var s = G.mixRGB(s0, s1, ds), m = G.mixRGB(m0, m1, dm), h = G.mixRGB(h0, h1, dh);
    for (var i = 0; i < 256; i++) {
      var t = i / 255, c;
      if (t < 0.5) c = G.mixRGB(s, m, t * 2); else c = G.mixRGB(m, h, t * 2 - 1);
      lut[i] = ((c[2] | 0) << 16) | ((c[1] | 0) << 8) | (c[0] | 0);
    }
  }

  // 空のグラデーション（晴れ → 雷雨の空）。雲バッファに焼きこむので、本体側で空を塗らなくてよい
  var SKY_D = [[44, 130, 222], [119, 184, 242], [210, 236, 252]], SKY_S = [[52, 59, 74], [89, 97, 111], [138, 146, 158]];
  function grad3(g, mid, t) { return t < mid ? G.mixRGB(g[0], g[1], t / mid) : G.mixRGB(g[1], g[2], (t - mid) / (1 - mid)); }
  function buildSky(st) {
    var a = st.skyA || 0;
    for (var j = 0; j < CH; j++) {
      var t = j / (CH - 1), c = G.mixRGB(grad3(SKY_D, 0.55, t), grad3(SKY_S, 0.6, t), a);
      skyRow[j] = ((c[2] | 0) << 16) | ((c[1] | 0) << 8) | (c[0] | 0);
    }
  }

  // st: {cover, dark, time, driftX, shiftX, mainK, skyA}
  C.update = function (st) {
    if (!T1) C.initTextures();
    var full = C.full; C.full = false;
    if (band === 0 || full) { buildEnvelope(st); buildLUT(st); buildSky(st); }
    var j0 = full ? 0 : ((CH * band / NB) | 0), j1 = full ? CH : ((CH * (band + 1) / NB) | 0);
    var k1 = 512 / 1250 * cs, k2 = 256 / 400 * cs;
    var sc1 = st.driftX * (512 / 1250), sc2 = st.driftX * (256 / 400) * 1.5 + st.time * 2.4;
    var sv1 = st.time * 0.5, sv2 = st.time * 1.5;
    var dark = st.dark;
    var thickK = 0.10 + 0.26 * sstep(0.5, 1.0, dark);              // 厚いところほど暗い
    var densK = (sstep(0.55, 1.0, dark) * 150) | 0;                 // 雷雨の雲底：濃い塊は暗く、薄いところは明るく
    var horizK = 52 * dark;                       // 雷雨のとき、遠く（地平線側）は少し明るい灰色
    var mid = Math.sin(Math.PI * dark);
    var elK = 78 + 70 * mid;
    var lk1 = (150 - 50 * mid) | 0;
    var half = CW / 2, m1 = S1 - 1, m2 = S2 - 1;
    for (var j = j0; j < j1; j++) {
      var s = rowS[j];
      var u1 = ((-half * s * k1 - sc1) * 65536) | 0, du1 = (s * k1 * 65536) | 0;
      var u2 = ((-half * s * k2 * 0.8 - sc2) * 65536) | 0, du2 = (s * k2 * 0.8 * 65536) | 0;
      var r1 = (((rowV[j] * k1 + sv1) | 0) & m1) << 9;
      var r2 = (((rowV[j] * k2 * 0.8 + sv2) | 0) & m2) << 8;
      var gy = (j / GC) | 0, fy = (j - gy * GC) / GC, g0 = gy * GW, g1 = g0 + GW;
      var yn = j / CH, rowL = horizK * yn * yn * yn - 4 * dark - 16 * mid + 132;
      var p = j * CW;
      var sky = skyRow[j], skyO = 0xff000000 | sky, sr = sky & 255, sg = (sky >> 8) & 255, sb = (sky >> 16) & 255;
      for (var gx = 0, i = 0; i < CW; gx++) {
        var ea = envE[g0 + gx] + (envE[g1 + gx] - envE[g0 + gx]) * fy;
        var eb = envE[g0 + gx + 1] + (envE[g1 + gx + 1] - envE[g0 + gx + 1]) * fy;
        var iend = i + GC; if (iend > CW) iend = CW;
        if (ea < -1.35 && eb < -1.35) { // 雲のない区間は丸ごと飛ばす
          for (; i < iend; i++) { px32[p] = skyO; gx32[p] = 0; p++; }
          u1 += du1 * GC; u2 += du2 * GC;
          continue;
        }
        var la = envL[g0 + gx] + (envL[g1 + gx] - envL[g0 + gx]) * fy;
        var lb = envL[g0 + gx + 1] + (envL[g1 + gx + 1] - envL[g0 + gx + 1]) * fy;
        var e = ea * 32768, de = (eb - ea) * 32768 / GC;
        var el = la * elK + rowL, dl = (lb - la) * elK / GC;
        for (; i < iend; i++) {
          var i1 = r1 | ((u1 >> 16) & m1), i2 = r2 | ((u2 >> 16) & m2);
          u1 += du1; u2 += du2;
          var t1 = T1[i1], t2 = T2[i2];
          var d = e + (t1 - 128) * 200 + (t2 - 128) * 92;
          e += de;
          if (d <= 0) { px32[p] = skyO; gx32[p] = 0; }
          else {
            var a = d >> 4; if (a > 255) a = 255;
            var th = d > 81920 ? 81920 : d;
            var l = el + (((L1[i1] - 128) * lk1 + (L2[i2] - 128) * 64 - (t1 - 128) * densK) >> 7) - (th >> 9) * thickK;
            l = l < 0 ? 0 : (l > 255 ? 255 : l | 0);
            var cc = lut[l];
            if (a < 255) { // 雲のふち：空の色となじませる
              var cr = cc & 255, cg = (cc >> 8) & 255, cb = (cc >> 16) & 255;
              cc = (sr + (((cr - sr) * a) >> 8)) | ((sg + (((cg - sg) * a) >> 8)) << 8) | ((sb + (((cb - sb) * a) >> 8)) << 16);
            }
            px32[p] = 0xff000000 | cc;
            var ga = (a * (112 + ((255 - t1) * 96 >> 8) + ((L1[i1] * 66) >> 8))) >> 8;
            gx32[p] = ((ga > 255 ? 255 : ga) << 24) | 0xffffff;
          }
          el += dl; p++;
        }
      }
    }
    cctx.putImageData(img, 0, 0, 0, j0, CW, j1 - j0);
    gctx.putImageData(gimg, 0, 0, 0, j0, CW, j1 - j0);
    band = (band + 1) % NB;
  };
})();
