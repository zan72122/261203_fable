/* 火山の噴火 — 地形（成層火山・裾野・海・遠くの山）
   世界座標は m。x：右、z：奥、y：上。山頂（火口の中心）が x=0, z=0。海面は y=0。 */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U;
  var fbm = U.fbm, ridged = U.ridged, vn = U.vn, sstep = U.sstep;

  var T = VO.terrain = {};
  var R_CONE = 4850, H_CONE = 1500, P_CONE = 2.05;
  var RC = 215;                      /* 火口のふちの半径 */
  T.RC = RC;

  /* 溶岩の通り道（火口のふちの切れ目 → 海） */
  var PATHS = [
    { pts: [[40, -190], [150, -820], [300, -1650], [380, -2350], [560, -3050], [820, -3700], [1000, -4250], [1080, -4700]],
      notch: 0.2, notchDepth: 20, depth: [24, 30, 32, 28, 22, 15, 8, 4], w: 150 },
    { pts: [[-60, -180], [-230, -860], [-560, -1700], [-930, -2500], [-1380, -3250], [-1800, -3850], [-2050, -4250]],
      notch: -0.32, notchDepth: 9, depth: [14, 22, 26, 22, 16, 10, 5], w: 170 }
  ];
  T.PATHS = PATHS;

  function segDist(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
    var t = (wx * vx + wz * vz) / (vx * vx + vz * vz); t = t < 0 ? 0 : t > 1 ? 1 : t;
    var dx = wx - vx * t, dz = wz - vz * t;
    return { d: Math.sqrt(dx * dx + dz * dz), t: t };
  }
  /* 通り道までの距離と、その場所の谷の深さ */
  function pathCarve(x, z) {
    var carve = 0;
    for (var p = 0; p < PATHS.length; p++) {
      var P = PATHS[p], pts = P.pts, best = 1e9, bd = 0;
      for (var i = 0; i < pts.length - 1; i++) {
        var r = segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (r.d < best) { best = r.d; bd = P.depth[i] + (P.depth[i + 1] - P.depth[i]) * r.t; }
      }
      if (best < P.w * 2.6) {
        /* 少し蛇行させる */
        var q = best / P.w;
        carve += bd * Math.exp(-q * q * 1.3);
      }
    }
    return carve;
  }

  function coneH(r) {
    var u = r / R_CONE;
    return u < 1 ? H_CONE * Math.pow(1 - u, P_CONE) : 0;
  }
  var RIM_H = coneH(RC) + 10;
  T.RIM_H = RIM_H;
  T.FLOOR_H = RIM_H - 78;

  /* 海岸線（島）までの符号つき距離：正が陸 */
  function coastD(x, z, r, th) {
    /* th: 0 = こちら向き、正 = 右 */
    var base = 4380 + 260 * Math.sin(th * 2.0 + 0.4);
    base -= 900 * sstep(0.35, 1.6, th);                 /* 右は海が入りこむ */
    base += 260 * sstep(-0.2, -1.1, th);                /* 左は少し広い */
    base += 700 * (fbm(th * 2.6 + 3.0, 1.0, 4) - 0.5);
    base += 160 * (vn(th * 18 + 5, 2.5) - 0.5);
    /* 昔の溶岩が海へ張り出した岬（左） */
    base += 380 * Math.exp(-Math.pow((th + 0.42) / 0.1, 2));
    /* 右の入り江 */
    base -= 300 * Math.exp(-Math.pow((th - 0.62) / 0.12, 2));
    var dIs = base - r;
    /* 左の本土（遠くへ続く陸地） */
    var dL = (-x - 2600 + 0.32 * z) + 700 * (fbm(x * 0.00035 + 7, z * 0.00035 + 2, 4) - 0.5);
    /* 右奥の小さな島 */
    var ix = x - 9800, iz = z - 21000;
    var dI2 = 1500 - Math.sqrt(ix * ix * 0.45 + iz * iz) + 500 * (fbm(x * 0.0006, z * 0.0006 + 40, 3) - 0.5);
    return Math.max(dIs, dL, dI2);
  }

  /* 地形の高さ（lod: 0 = くわしく、1 = 遠景用に軽く） */
  function height(x, z, lod) {
    var r = Math.sqrt(x * x + z * z);
    var th = Math.atan2(x, -z);
    var d = coastD(x, z, r, th);
    if (d < -1200) return -70;
    var land;
    /* 火山本体 */
    var h = coneH(r);
    if (r < RC + 40) {
      /* 火口：すりばち形 */
      var k = r / RC;
      var bowl = T.FLOOR_H + (RIM_H - T.FLOOR_H) * Math.pow(k < 1 ? k : 1, 2.3);
      if (r < RC) h = bowl;
      else h = U.lerp(RIM_H, h + 10, sstep(RC, RC + 40, r));
    } else {
      /* 火口のふちの盛り上がり */
      h += 10 * Math.exp(-Math.pow((r - RC) / 70, 2));
    }
    /* ふちの切れ目（溶岩が流れ出す所） */
    for (var p = 0; p < PATHS.length; p++) {
      var dth = U.wrapA(th - PATHS[p].notch);
      var nk = Math.exp(-dth * dth / (0.26 * 0.26)) * sstep(RC - 120, RC, r) * (1 - sstep(RC + 150, RC + 700, r));
      h -= PATHS[p].notchDepth * nk;
    }
    if (lod === 0 || r < 6000) {
      /* 放射状の谷（ガリー） */
      var ga = 26 * sstep(230, 900, r) * (1 - 0.5 * sstep(3000, 4600, r));
      if (ga > 0.01) {
        /* 角度を少しゆがめて、まっすぐすぎない谷に */
        var tw = th + 0.09 * (fbm(r * 0.0009 + 2.0, th * 2.5 + 1.0, 3) - 0.5) + 0.03 * (vn(r * 0.004, th * 9) - 0.5);
        var gv = 0.6 + 0.8 * fbm(tw * 4 + 7.7, r * 0.0005, 2);
        h += ga * 0.7 * gv * (ridged(tw * 22 + 3.1, r * 0.0014 + 0.7, lod === 0 ? 4 : 2) - 0.52);
        h += ga * 1.4 * (ridged(tw * 7.5 + 11.2, r * 0.0008 + 4.4, 2) - 0.5);
      }
      /* 側火山 */
      var px = x + 2350, pz = z + 1650, pd = Math.sqrt(px * px + pz * pz);
      h += 150 * Math.exp(-Math.pow(pd / 420, 2)) - 22 * Math.exp(-Math.pow(pd / 90, 2));
      var qx = x - 2300, qz = z - 900, qd = Math.sqrt(qx * qx + qz * qz);
      h += 120 * Math.exp(-Math.pow(qd / 380, 2));
      /* 昔の溶岩流（なだらかなふくらみ） */
      h += 9 * T.oldLava(x, z);
      /* 溶岩の通り道の谷 */
      h -= pathCarve(x, z);
    }
    /* 裾野の起伏 */
    var hill = (fbm(x * 0.00055 + 3.3, z * 0.00055 + 8.1, lod === 0 ? 5 : 3) - 0.45) * 170 * sstep(2300, 4300, r);
    h += hill;
    /* 本土の山並み */
    var dL = (-x - 2600 + 0.32 * z);
    if (dL > -800) {
      var m = sstep(-400, 3000, dL);
      var mh = 80 + 420 * fbm(x * 0.00022 + 1.7, z * 0.00022 + 5.2, lod === 0 ? 5 : 4) + 900 * sstep(4000, 16000, z) * ridged(x * 0.00012 + 2, z * 0.00012 + 9, 4);
      h = Math.max(h, mh * m);
    }
    /* 右奥の島 */
    var ix = x - 9800, iz = z - 21000, id = Math.sqrt(ix * ix * 0.45 + iz * iz);
    if (id < 2400) h = Math.max(h, 380 * Math.exp(-Math.pow(id / 900, 2)) * (0.75 + 0.5 * fbm(x * 0.001, z * 0.001, 3)));
    /* 海岸：陸と海のつながり */
    if (d >= 0) {
      var beach = 1.6 + d * 0.012;
      land = U.lerp(beach, Math.max(h, beach), sstep(15, 260, d));
      return land;
    }
    var depth = 2.6 + Math.min(70, -d * 0.032);
    return -depth;
  }
  T.heightFn = height;

  /* 昔の溶岩流（なだらかなふくらみと色の場） */
  var OLD = [
    { pts: [[-700, -700], [-1150, -1700], [-1500, -2700], [-1700, -3500], [-1750, -4050]], w: 210 },
    { pts: [[1600, -900], [1950, -1800], [2250, -2700], [2450, -3300]], w: 190 }
  ];
  T.oldLava = function (x, z) {
    var best = 0;
    for (var p = 0; p < OLD.length; p++) {
      var pts = OLD[p].pts, w = OLD[p].w;
      for (var i = 0; i < pts.length - 1; i++) {
        var r = segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        var ww = w * (0.7 + 0.6 * r.t + 0.5 * (i / pts.length)) * (0.8 + 0.5 * vn(x * 0.004, z * 0.004));
        var v = sstep(ww, ww * 0.6, r.d);
        if (v > best) best = v;
      }
    }
    return best;
  };

  /* ---------- 高さの格子（くわしい範囲） ---------- */
  var X0 = -8000, X1 = 8000, Z0 = -5800, Z1 = 6600, CELL = 15;
  var NX = Math.round((X1 - X0) / CELL) + 1, NZ = Math.round((Z1 - Z0) / CELL) + 1;
  var grid = null, ao = null;
  T.X0 = X0; T.Z0 = Z0; T.CELL = CELL; T.NX = NX; T.NZ = NZ;

  /* 時分割で作る（1回の呼び出しで rows 行） */
  var buildRow = 0;
  T.ready = false;
  T.buildStep = function (budgetMs) {
    if (!grid) { grid = new Float32Array(NX * NZ); T.grid = grid; }
    var t0 = performance.now();
    while (buildRow < NZ) {
      var z = Z0 + buildRow * CELL, o = buildRow * NX;
      for (var i = 0; i < NX; i++) grid[o + i] = height(X0 + i * CELL, z, 0);
      buildRow++;
      if (performance.now() - t0 > budgetMs) return buildRow / NZ * 0.9;
    }
    if (!ao) { buildAO(); T.ready = true; }
    return 1;
  };

  /* くぼみ（谷）を暗くするための値：ぼかした高さとの差 */
  function blur(src, rad) {
    var tmp = new Float32Array(NX * NZ), out = new Float32Array(NX * NZ), i, j, s, n = rad * 2 + 1;
    for (j = 0; j < NZ; j++) {
      var o = j * NX; s = 0;
      for (i = -rad; i <= rad; i++) s += src[o + U.clamp(i, 0, NX - 1)];
      for (i = 0; i < NX; i++) {
        tmp[o + i] = s / n;
        s += src[o + Math.min(NX - 1, i + rad + 1)] - src[o + Math.max(0, i - rad)];
      }
    }
    for (i = 0; i < NX; i++) {
      s = 0;
      for (j = -rad; j <= rad; j++) s += tmp[U.clamp(j, 0, NZ - 1) * NX + i];
      for (j = 0; j < NZ; j++) {
        out[j * NX + i] = s / n;
        s += tmp[Math.min(NZ - 1, j + rad + 1) * NX + i] - tmp[Math.max(0, j - rad) * NX + i];
      }
    }
    return out;
  }
  function buildAO() {
    var b1 = blur(grid, 3), b2 = blur(grid, 14);
    ao = new Float32Array(NX * NZ);
    for (var i = 0; i < NX * NZ; i++) {
      var c = (b1[i] - grid[i]) * 0.045 + (b2[i] - grid[i]) * 0.006;
      ao[i] = U.clamp(1 - c, 0.45, 1.12);
    }
    T.ao = ao;
  }

  /* 双一次補間の高さ（格子の外は関数で） */
  T.h = function (x, z) {
    var fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
    if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return height(x, z, 1);
    var ix = fx | 0, iz = fz | 0; fx -= ix; fz -= iz;
    var o = iz * NX + ix;
    var a = grid[o], b = grid[o + 1], c = grid[o + NX], d = grid[o + NX + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  T.inGrid = function (x, z) {
    return x > X0 && z > Z0 && x < X0 + (NX - 2) * CELL && z < Z0 + (NZ - 2) * CELL;
  };
  T.aoAt = function (x, z) {
    var fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
    if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return 1;
    var ix = fx | 0, iz = fz | 0; fx -= ix; fz -= iz;
    var o = iz * NX + ix;
    var a = ao[o], b = ao[o + 1], c = ao[o + NX], d = ao[o + NX + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  /* 傾き（dh/dx, dh/dz） */
  var GR = { x: 0, z: 0 };
  T.grad = function (x, z, e) {
    e = e || CELL;
    GR.x = (T.h(x + e, z) - T.h(x - e, z)) / (2 * e);
    GR.z = (T.h(x, z + e) - T.h(x, z - e)) / (2 * e);
    return GR;
  };
  T.coneH = coneH;
  T.coastD = function (x, z) { var r = Math.sqrt(x * x + z * z); return coastD(x, z, r, Math.atan2(x, -z)); };
  T.pathCarve = pathCarve;

  U.wrapA = function (a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
})(window);
