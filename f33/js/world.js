/* 雲海 — 地形（高さの場）・地表の色・川と村・霧が届く時刻
   座標: X=右, Z=前（東）, Y=標高（m）。カメラは原点の山頂に立つ。 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, N = UK.N;
  var W = UK.world = {};

  W.CAM_H = 1722;               /* 目の高さ（山頂 1720m） */
  W.R_EFF = 6371000 / (1 - 0.13); /* 地球の丸み（大気の屈折こみ） */
  W.FLOOR = 575;                /* 谷底 */
  W.SEA = 1095;                 /* 雲海の上面（最後） */

  /* ---------- 形の部品 ---------- */
  /* 雲海から頭を出す峰（島）: x, z, 標高, 半径 */
  var PEAKS = [
    [-1700, 3350, 1430, 760],    /* 左の近い島（いちばん大きい） */
    [-2550, 4500, 1190, 650],
    [2050, 6100, 1360, 820],     /* 右の島 */
    [3550, 7950, 1225, 900],
    [400, 10600, 1120, 900],     /* 中央の小さな島 */
    [1950, 13300, 1285, 1100],
    [-3500, 9800, 1270, 1100],
    [-5300, 14800, 1240, 1300],
    [5300, 16100, 1230, 1500],
    [-1300, 19300, 1175, 1500],
    [7500, 11500, 1150, 1200],
    [-7700, 8300, 1130, 1500],
    [9600, 21500, 1225, 2200],
    [-9600, 22500, 1190, 2400],
    [3200, 24500, 1150, 2000]
  ];
  /* 川（遠く → 手前の盆地 → 右へ出ていく） */
  W.RIVER = [[-3400, 27000], [-2600, 19000], [-1700, 14800], [-1100, 11600], [-700, 8600], [-450, 6200], [-150, 4700],
    [350, 3900], [1150, 3550], [2100, 3700], [3000, 4300], [4200, 5200], [6200, 6000], [9000, 6400], [13000, 7600]];
  /* 支流の谷 */
  var VALLEYS = [
    W.RIVER,
    [[-450, 6200], [-1900, 6900], [-3600, 6500], [-6500, 5200], [-10000, 4800]],
    [[-1100, 11600], [700, 12100], [3200, 11000], [5400, 9200], [9000, 8600]],
    [[-1700, 14800], [-3600, 16800], [-6800, 18200], [-11000, 17000]],
    [[1150, 3550], [1500, 1700], [2600, 300]],
    [[3000, 4300], [5200, 3200], [8400, 2600]],
    [[-2600, 19000], [400, 20500], [3500, 19500], [7000, 17500]],
    [[-700, 8600], [-4800, 11800], [-8000, 12000]]
  ];
  /* 盆地（谷底が広い所） */
  var BASINS = [[700, 3800, 1150], [-700, 7600, 500], [-1600, 15000, 600]];
  /* 村 */
  W.VILLAGES = [[700, 3200, 210], [-550, 4450, 160], [1750, 4150, 190], [-850, 7350, 140], [2850, 4800, 120]];

  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    var t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var qx = ax + dx * t - px, qz = az + dz * t - pz;
    return Math.sqrt(qx * qx + qz * qz);
  }
  function polyDist(poly, x, z, reach) {
    var best = 1e12;
    reach = reach || 2000;
    for (var i = 0; i < poly.length - 1; i++) {
      var a = poly[i], b = poly[i + 1];
      if (x < Math.min(a[0], b[0]) - reach || x > Math.max(a[0], b[0]) + reach || z < Math.min(a[1], b[1]) - reach || z > Math.max(a[1], b[1]) + reach) continue;
      var d = segDist(x, z, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
    return best;
  }
  W.polyDist = polyDist;

  /* 谷までの距離・川までの距離（格子に前もって計算） */
  var VD = { x0: -16000, z0: -1500, x1: 16000, z1: 30000, nx: 400, nz: 394, v: null, r: null };
  VD.dx = (VD.x1 - VD.x0) / (VD.nx - 1); VD.dz = (VD.z1 - VD.z0) / (VD.nz - 1);
  function buildVD() {
    var n = VD.nx * VD.nz;
    VD.v = new Float32Array(n); VD.r = new Float32Array(n);
    for (var j = 0; j < VD.nz; j++) {
      var z = VD.z0 + j * VD.dz;
      for (var i = 0; i < VD.nx; i++) {
        var x = VD.x0 + i * VD.dx, best = 1e9;
        for (var k = 0; k < VALLEYS.length; k++) { var d = polyDist(VALLEYS[k], x, z, 3500); if (d < best) best = d; }
        /* 盆地は広い谷底 */
        for (var b = 0; b < BASINS.length; b++) {
          var bs = BASINS[b], dd = Math.sqrt((x - bs[0]) * (x - bs[0]) + (z - bs[1]) * (z - bs[1])) - bs[2];
          if (dd < best) best = Math.max(-300, dd);
        }
        VD.v[j * VD.nx + i] = best;
        VD.r[j * VD.nx + i] = Math.min(5000, polyDist(W.RIVER, x, z, 3500));
      }
    }
  }
  function vdSample(arr, x, z) {
    if (!arr || x <= VD.x0 || x >= VD.x1 || z <= VD.z0 || z >= VD.z1) return 5000;
    var fx = (x - VD.x0) / VD.dx, fz = (z - VD.z0) / VD.dz, ix = fx | 0, iz = fz | 0;
    if (ix > VD.nx - 2) ix = VD.nx - 2; if (iz > VD.nz - 2) iz = VD.nz - 2;
    var tx = fx - ix, tz = fz - iz, k = iz * VD.nx + ix;
    var a = arr[k], b = arr[k + 1], c = arr[k + VD.nx], d = arr[k + VD.nx + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  W.riverDist = function (x, z) { return vdSample(VD.r, x, z); };

  /* 谷底の高さ（遠くへ行くほど少し上がる） */
  function floorAt(x, z) {
    var f = W.FLOOR + Math.max(0, z - 6000) * 0.007;
    if (z > 30000) f -= (z - 30000) * 0.004;
    return f;
  }
  W.floorAt = floorAt;

  /* 遠くの山脈（30〜55km）と火山 */
  var MASSIF = [ /* x, 高さ, 幅, 奥行きの中心 */
    [-30000, 2500, 7000, 44000], [-21000, 2850, 6500, 41000], [-4000, 2950, 6500, 39000], [3500, 2750, 5000, 36000],
    [8500, 2050, 3500, 40000], [15500, 2650, 6000, 42000], [24000, 2900, 7000, 47000], [33000, 2400, 7000, 45000]
  ];
  W.VOLC = [-10500, 35500, 3560];
  function farRange(x, z, oct) {
    var h = 0, i;
    for (i = 0; i < MASSIF.length; i++) {
      var m = MASSIF[i], dx = (x - m[0]) / m[2];
      if (dx > 3 || dx < -3) continue;
      var zc = m[3] + 1800 * Math.sin(x / 4100 + i);
      var dz = (z - zc) / 5200;
      if (dz > 3 || dz < -3) continue;
      var w = Math.exp(-dx * dx - dz * dz);
      if (w > 0.01) {
        var r = N.ridged(x / 4300 + i * 3.1, z / 4300 - 7.7, oct, 0.6);
        var v = (m[1] - 700) * w * (0.5 + 0.72 * r);
        h = v > h ? v + h * 0.25 : h + v * 0.25;
      }
    }
    /* 低い山なみ（ずっと続く） */
    var bz = (z - 41000) / 9000;
    if (bz > -2.5 && bz < 2.5) {
      var lo = Math.exp(-bz * bz) * (650 + 450 * N.ridged(x / 3000 + 1.1, z / 3000, Math.min(oct, 5), 0.5));
      if (lo > h) h = lo + h * 0.2;
    }
    /* 火山（左奥）：すそ野の広い円すい */
    var vx = x - W.VOLC[0], vz = z - W.VOLC[1], rr = Math.sqrt(vx * vx + vz * vz);
    if (rr < 20000) {
      var top = W.VOLC[2], rc = 480;
      var cone = top - (top - 700) * Math.pow(Math.max(rr, rc) / 19000, 0.62);
      if (rr < rc) cone -= 25 * (1 - rr / rc);
      var gul = N.ridged(Math.atan2(vz, vx) * 11, rr / 1500, Math.min(oct, 4), 0.5);
      cone += (gul - 0.5) * 110 * U.sstep(500, 5000, rr) * (1 - rr / 20000);
      cone -= 700;
      if (cone > h) h = cone + h * 0.15 * U.sstep(9000, 16000, rr);
    }
    return h;
  }

  /* 峰の高さの補正（頂の尾根のすじの強さで割る） */
  var PK = [];
  function ridgeAt(x, z) {
    var wx = x + 650 * N.g(x / 3600 + 1.7, z / 3600 - 3.1), wz = z + 650 * N.g(x / 3600 - 5.2, z / 3600 + 0.4);
    return N.ridged(wx / 2400 + 0.3, wz / 2400 + 4.4, 7, 0.52);
  }
  for (var pi = 0; pi < PEAKS.length; pi++) PK.push(1 / (0.42 + 0.78 * Math.max(0.35, ridgeAt(PEAKS[pi][0], PEAKS[pi][1]))));

  /* 標高（oct: 細かさの段数） */
  function heightRaw(x, z, oct) {
    var fl = floorAt(x, z);
    /* 尾根と谷のある山地（日本の山のように入り組む） */
    var wx = x + 650 * N.g(x / 3600 + 1.7, z / 3600 - 3.1), wz = z + 650 * N.g(x / 3600 - 5.2, z / 3600 + 0.4);
    var r = N.ridged(wx / 2400 + 0.3, wz / 2400 + 4.4, Math.max(2, oct), 0.52);
    var big = 0.5 + 0.5 * N.g(x / 9000 + 2.3, z / 9000 - 1.9);
    var relief = (90 + 470 * r) * (0.6 + 0.55 * big);
    relief = 455 * (1 - Math.exp(-relief / 455));
    /* 谷で削る（V字の谷） */
    var vd = vdSample(VD.v, x, z);
    var vf = U.sstep(60, 1500, vd);
    relief *= 0.04 + 0.96 * Math.pow(vf, 0.85);
    var m = relief;
    /* 島になる峰 */
    for (var i = 0; i < PEAKS.length; i++) {
      var p = PEAKS[i], dx = wx - p[0], dz = wz - p[1], r3 = p[3] * 2.6;
      if (dx > r3 || dx < -r3 || dz > r3 || dz < -r3) continue;
      var d = Math.sqrt(dx * dx + dz * dz) / p[3];
      /* 丸い頂に、尾根のすじ（r）で枝分かれした肩をつける */
      var v = (p[2] - fl) * Math.exp(-d * d) * (0.42 + 0.78 * r) * PK[i];
      /* なめらかな最大 */
      var k = 70, hh = U.clamp(0.5 + 0.5 * (v - m) / k, 0, 1);
      m = U.lerp(m, v, hh) + k * hh * (1 - hh);
    }
    var h = fl + m;
    /* 立っている山（山頂から前へ急に落ちる） */
    var dO = Math.sqrt(x * x + (z + 120) * (z + 120));
    if (dO < 4500) {
      var cone = 1716 - 1150 * Math.pow(dO / 2600, 1.15) * (1 + 0.25 * Math.max(0, z) / Math.max(1, dO));
      cone += 40 * (r - 0.5) * U.sstep(150, 900, dO);
      var w = U.sstep(4500, 2600, dO);
      var cc = fl + Math.max(0, cone - fl);
      h = U.lerp(h, Math.max(h, cc), w);
      if (dO < 2600) h = Math.min(h, 1716 - dO * 0.12);
    }
    /* 谷底のゆるい起伏 */
    if (oct > 2) h += 7 * N.g(x / 700, z / 700);
    /* 遠くの山脈 */
    if (z > 9000) {
      var fr = farRange(x, z, Math.max(2, oct - 1));
      if (fr > 0) { var hf = 700 + fr; if (hf > h - 60) { var kf = U.clamp(0.5 + 0.5 * (hf - h) / 60, 0, 1); h = U.lerp(h, hf, kf) + 60 * kf * (1 - kf); } }
    }
    /* 遠くの低地 */
    if (z > 50000) h = Math.max(h, 300 + 280 * N.fbm(x / 9000, z / 9000, 3));
    /* 川の流れ（少しえぐる） */
    var rd = vdSample(VD.r, x, z);
    if (rd < 200) { var kk = 1 - rd / 200; h -= 10 * kk * kk; }
    return h;
  }
  W.heightRaw = heightRaw;

  /* ---------- 入れ子の格子（近いほど細かい） ---------- */
  function Grid(x0, z0, x1, z1, nx, nz, oct) {
    this.x0 = x0; this.z0 = z0; this.x1 = x1; this.z1 = z1; this.nx = nx; this.nz = nz; this.oct = oct;
    this.dx = (x1 - x0) / (nx - 1); this.dz = (z1 - z0) / (nz - 1);
    this.h = new Float32Array(nx * nz);
    this.row = 0;
    /* 端の内側でだけ使う（なめらかにつなぐ帯） */
    this.mx = (x1 - x0) * 0.07; this.mz = (z1 - z0) * 0.07;
  }
  Grid.prototype.build = function (budgetRows) {
    if (!VD.v) buildVD();
    var nx = this.nx, h = this.h;
    var end = Math.min(this.nz, this.row + budgetRows);
    for (var j = this.row; j < end; j++) {
      var z = this.z0 + j * this.dz;
      for (var i = 0; i < nx; i++) h[j * nx + i] = heightRaw(this.x0 + i * this.dx, z, this.oct);
    }
    this.row = end;
    return this.row >= this.nz;
  };
  Grid.prototype.sample = function (x, z) {
    var fx = (x - this.x0) / this.dx, fz = (z - this.z0) / this.dz;
    var ix = fx | 0, iz = fz | 0;
    if (ix < 0) ix = 0; if (iz < 0) iz = 0;
    if (ix > this.nx - 2) ix = this.nx - 2; if (iz > this.nz - 2) iz = this.nz - 2;
    var tx = fx - ix, tz = fz - iz, h = this.h, nx = this.nx, k = iz * nx + ix;
    var a = h[k], b = h[k + 1], c = h[k + nx], d = h[k + nx + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };
  /* 端からの近さ（0=端, 1=内側） */
  Grid.prototype.inner = function (x, z) {
    var a = Math.min(x - this.x0, this.x1 - x) / this.mx, b = Math.min(z - this.z0, this.z1 - z) / this.mz;
    var m = a < b ? a : b;
    return m <= 0 ? 0 : m >= 1 ? 1 : m * m * (3 - 2 * m);
  };

  var grids = [];
  W.grids = grids;
  W.makeGrids = function () {
    grids.length = 0;
    grids.push(new Grid(-2700, -400, 2700, 5000, 520, 520, 9));
    grids.push(new Grid(-15000, -1500, 15000, 28500, 540, 540, 7));
    grids.push(new Grid(-46000, -2000, 46000, 90000, 760, 760, 6));
  };

  /* 高さ（格子から。どの格子にも入らない所は粗い計算） */
  W.h = function (x, z) {
    for (var i = 0; i < grids.length; i++) {
      var gr = grids[i];
      if (x > gr.x0 && x < gr.x1 && z > gr.z0 && z < gr.z1) {
        var w = gr.inner(x, z), v = gr.sample(x, z);
        if (w >= 1) return v;
        var v2;
        if (i + 1 < grids.length) {
          var g2 = grids[i + 1];
          v2 = (x > g2.x0 && x < g2.x1 && z > g2.z0 && z < g2.z1) ? g2.sample(x, z) : heightRaw(x, z, 3);
        } else v2 = heightRaw(x, z, 3);
        return v2 + (v - v2) * w;
      }
    }
    return heightRaw(x, z, 3);
  };

  /* ---------- 地表の色 ---------- */
  function hsh(i, j) { var v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); }
  var CA = Math.cos(0.35), SA = Math.sin(0.35);
  /* 返り値: out=[r,g,b]（0..1）。fp: 1画素の大きさ（m） */
  W.albedo = function (x, z, h, ny, fp, out) {
    var fl = floorAt(x, z), above = h - fl;
    /* 森（スギ・ヒノキの濃い緑に、葉を落とした木の茶色まじり） */
    var n1 = N.g(x / 520 + 3.3, z / 520 - 1.1) + 0.5 * N.g(x / 190, z / 190);
    var r = 0.075, gg = 0.125, b = 0.07;
    var brown = U.sstep(0.0, 0.7, n1) * 0.6;
    r += brown * 0.085; gg += brown * 0.025; b += brown * 0.012;
    /* 木の冠のつぶつぶ（近いときだけ） */
    if (fp < 5) {
      var k = 1 + 0.4 * N.g(x / 6.5, z / 6.5) * (1 - fp / 5); r *= k; gg *= k; b *= k;
    } else if (fp < 30) {
      var k2 = 1 + 0.2 * N.g(x / 30, z / 30) * (1 - fp / 30); r *= k2; gg *= k2; b *= k2;
    }
    /* 山頂近く：ササと岩 */
    if (h > 1450 && h < 1950) {
      var sa = U.sstep(1450, 1620, h) * (0.55 + 0.45 * N.g(x / 70, z / 70));
      r = U.lerp(r, 0.22, sa * 0.6); gg = U.lerp(gg, 0.24, sa * 0.6); b = U.lerp(b, 0.13, sa * 0.6);
    }
    /* 急な所・高い所は岩 */
    var rock = U.sstep(0.55, 0.38, ny) * 0.7 + U.sstep(2200, 2600, h) * 0.7 + U.sstep(0.7, 0.5, ny) * U.sstep(1500, 1900, h) * 0.6;
    if (rock > 0) { rock = Math.min(1, rock); r = U.lerp(r, 0.3, rock); gg = U.lerp(gg, 0.29, rock); b = U.lerp(b, 0.28, rock); }
    /* 雪（高い峰） */
    var sl = 2380 + 170 * N.g(x / 1300, z / 1300);
    var snow = U.sstep(sl, sl + 220, h) * U.sstep(0.42, 0.7, ny);
    if (snow > 0) { r = U.lerp(r, 0.86, snow); gg = U.lerp(gg, 0.89, snow); b = U.lerp(b, 0.94, snow); }
    /* 谷底：田畑・村・道・川 */
    if (above < 60 && z < 27000) {
      var flat = U.sstep(60, 20, above) * U.sstep(0.95, 0.99, ny);
      var vdn = 1e9, vi, vg;
      for (vi = 0; vi < W.VILLAGES.length; vi++) {
        vg = W.VILLAGES[vi];
        var dd = Math.sqrt((x - vg[0]) * (x - vg[0]) + (z - vg[1]) * (z - vg[1])) / vg[2];
        if (dd < vdn) vdn = dd;
      }
      if (flat > 0) {
        /* 田畑は村のまわり。ほかは草地と林 */
        var near = U.sstep(4.5, 2.0, vdn);
        var u = (x * CA - z * SA), v = (x * SA + z * CA);
        var ci = Math.floor(u / 52 + 0.3 * N.g(u / 300, v / 300)), cj = Math.floor(v / 34), hv = hsh(ci, cj);
        var fr = 0.3, fg = 0.27, fb = 0.17;                  /* 刈りとった田 */
        if (hv < 0.35) { fr = 0.2; fg = 0.25; fb = 0.13; }    /* 緑の畑 */
        else if (hv < 0.6) { fr = 0.33; fg = 0.3; fb = 0.2; }
        else if (hv > 0.92) { fr = 0.12; fg = 0.17; fb = 0.09; }
        var fk = flat * (0.25 + 0.6 * near);
        r = U.lerp(r, fr, fk); gg = U.lerp(gg, fg, fk); b = U.lerp(b, fb, fk);
        /* 家 */
        if (vdn < 1.3) {
          var hi = Math.floor(x / 15), hj = Math.floor(z / 15), hh = hsh(hi + 91, hj - 37);
          var dens = U.sstep(1.3, 0.25, vdn);
          if (hh < dens * 0.4) {
            var t2 = hsh(hi, hj), kk = Math.min(1, 9 / Math.max(fp, 1));
            var rr = t2 < 0.5 ? [0.3, 0.3, 0.31] : t2 < 0.8 ? [0.25, 0.27, 0.3] : [0.33, 0.27, 0.23];
            r = U.lerp(r, rr[0], kk); gg = U.lerp(gg, rr[1], kk); b = U.lerp(b, rr[2], kk);
          }
        }
      }
      var rd = vdSample(VD.r, x, z);
      /* 道（川ぞい） */
      var road = Math.abs(rd - 75), rw = Math.max(4, fp * 0.6);
      if (road < rw) { var ka = (1 - road / rw) * Math.min(1, 5 / rw) * 0.8; r = U.lerp(r, 0.36, ka); gg = U.lerp(gg, 0.36, ka); b = U.lerp(b, 0.35, ka); }
      /* 川（空を映す） */
      var ww = 14 + Math.max(0, z - 4000) * 0.0005, rw2 = Math.max(ww, fp * 0.8);
      if (rd < rw2) { var kw = (1 - U.sstep(ww * 0.5, rw2, rd)) * Math.min(1, ww / rw2 * 1.3); r = U.lerp(r, 0.3, kw); gg = U.lerp(gg, 0.34, kw); b = U.lerp(b, 0.4, kw); }
    }
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  };

  /* ---------- 霧が届く時刻（谷をつたって流れこむ） ---------- */
  var AR = { x0: -12000, z0: -500, x1: 12000, z1: 30000, nx: 200, nz: 255 };
  AR.dx = (AR.x1 - AR.x0) / (AR.nx - 1); AR.dz = (AR.z1 - AR.z0) / (AR.nz - 1);
  AR.t = null;
  W.AR = AR;
  /* 霧の入り口: x, z, 時刻 */
  W.FOG_SRC = [[-3300, 26500, 5.0], [-10500, 17200, 7.0], [-9500, 4900, 9.0], [12500, 7500, 8.0], [8800, 8700, 10.0], [7000, 17500, 9.0]];
  W.FOG_V = 1200;   /* 谷ぞいに進む速さ（m/秒・物語の時間） */
  W.buildArrival = function () {
    var nx = AR.nx, nz = AR.nz, n = nx * nz, i, j;
    var hg = new Float32Array(n), t = new Float32Array(n);
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) hg[j * nx + i] = W.h(AR.x0 + i * AR.dx, AR.z0 + j * AR.dz);
    for (i = 0; i < n; i++) t[i] = 1e9;
    /* 二分ヒープ（古い項目は取り出したときに捨てる） */
    var cap = n * 9, heap = new Int32Array(cap), hk = new Float32Array(cap), hn = 0;
    function push(id, key) {
      if (hn >= cap) return;
      var k = hn++; heap[k] = id; hk[k] = key;
      while (k > 0) { var p = (k - 1) >> 1; if (hk[p] <= hk[k]) break; var ti = heap[p]; heap[p] = heap[k]; heap[k] = ti; var tk = hk[p]; hk[p] = hk[k]; hk[k] = tk; k = p; }
    }
    var popKey = 0;
    function pop() {
      var top = heap[0]; popKey = hk[0]; hn--; heap[0] = heap[hn]; hk[0] = hk[hn];
      var k = 0;
      for (;;) {
        var l = k * 2 + 1, r = l + 1, m = k;
        if (l < hn && hk[l] < hk[m]) m = l; if (r < hn && hk[r] < hk[m]) m = r;
        if (m === k) break;
        var ti = heap[m]; heap[m] = heap[k]; heap[k] = ti; var tk = hk[m]; hk[m] = hk[k]; hk[k] = tk; k = m;
      }
      return top;
    }
    for (var s = 0; s < W.FOG_SRC.length; s++) {
      var sx = Math.round((W.FOG_SRC[s][0] - AR.x0) / AR.dx), sz = Math.round((W.FOG_SRC[s][1] - AR.z0) / AR.dz);
      if (sx < 0 || sz < 0 || sx >= nx || sz >= nz) continue;
      var id = sz * nx + sx; t[id] = W.FOG_SRC[s][2]; push(id, t[id]);
    }
    var DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], LEN = [];
    for (var q = 0; q < 8; q++) LEN.push(Math.sqrt(DX[q] * DX[q] * AR.dx * AR.dx + DZ[q] * DZ[q] * AR.dz * AR.dz));
    while (hn > 0) {
      var c = pop();
      if (popKey > t[c] + 1e-4) continue;
      var cx = c % nx, cz = (c / nx) | 0, tc = t[c];
      for (var d = 0; d < 8; d++) {
        var ex = cx + DX[d], ez = cz + DZ[d];
        if (ex < 0 || ez < 0 || ex >= nx || ez >= nz) continue;
        var e = ez * nx + ex, len = LEN[d];
        var up = (hg[e] - hg[c]) / len;
        /* 冷たい霧は低い所をつたう：上りはおそく、高い所ほどおそい */
        var cost = len / W.FOG_V * (1 + Math.max(0, up) * 12 + Math.max(0, hg[e] - 720) / 140);
        var te = tc + cost;
        if (te < t[e]) { t[e] = te; push(e, te); }
      }
    }
    AR.t = t;
  };
  W.arrival = function (x, z) {
    if (!AR.t || x <= AR.x0 || x >= AR.x1 || z <= AR.z0 || z >= AR.z1) return 8 + Math.max(0, z - 20000) / 2600;
    var fx = (x - AR.x0) / AR.dx, fz = (z - AR.z0) / AR.dz, ix = fx | 0, iz = fz | 0;
    if (ix > AR.nx - 2) ix = AR.nx - 2; if (iz > AR.nz - 2) iz = AR.nz - 2;
    var tx = fx - ix, tz = fz - iz, t = AR.t, k = iz * AR.nx + ix;
    var a = Math.min(t[k], 80), b = Math.min(t[k + 1], 80), c = Math.min(t[k + AR.nx], 80), d = Math.min(t[k + AR.nx + 1], 80);
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };

  /* 村の明かり */
  W.lights = function () {
    var out = [], r = U.rng(4242);
    for (var vi = 0; vi < W.VILLAGES.length; vi++) {
      var vg = W.VILLAGES[vi], n = Math.round(vg[2] / 16);
      for (var k = 0; k < n; k++) {
        var a = r() * U.TAU, d = Math.sqrt(r()) * vg[2];
        var x = vg[0] + Math.cos(a) * d, z = vg[1] + Math.sin(a) * d;
        out.push({ x: x, z: z, y: W.h(x, z) + 6, c: r() < 0.65 ? [1, 0.74, 0.42] : [0.9, 0.95, 1], b: 0.45 + r() * 0.6, ph: r() * 10, off: 34 + r() * 14 });
      }
    }
    /* ぽつんと一軒・街灯 */
    for (var j = 0; j < 9; j++) {
      var p = W.RIVER[3 + j], x2 = p[0] + r.range(-260, 260), z2 = p[1] + r.range(-200, 200);
      out.push({ x: x2, z: z2, y: W.h(x2, z2) + 6, c: [1, 0.78, 0.5], b: 0.35 + r() * 0.3, ph: r() * 10, off: 36 + r() * 12 });
    }
    return out;
  };
})(window);
