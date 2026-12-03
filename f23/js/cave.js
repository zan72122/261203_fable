/* 鍾乳洞 — 洞窟の形（天井・床・池）、光の計算に使う格子、岩の色（起動時に1枚へ） */
(function (g) {
  'use strict';
  var CV = g.CV, U = CV.U, V = CV.view;
  var n2 = U.n2, fbm = U.fbm, sstep = U.sstep, clamp = U.clamp;

  var Yw = -1.5;                       /* 池の水面の高さ（目の高さが 0） */
  var M = { NONE: 0, WALL: 1, CEIL: 2, FLOOR: 3, WATER: 4, FORM: 5 };

  /* ---------- 池のかたち（上から見た輪郭） ---------- */
  var POOL0 = [[-0.9, 4.45], [0.4, 4.05], [1.45, 4.5], [1.95, 5.8], [2.1, 7.6], [2.75, 9.5], [3.6, 11.3], [3.15, 12.45],
    [1.3, 12.75], [-0.8, 12.6], [-2.8, 12.4], [-3.35, 11.0], [-2.6, 9.0], [-1.65, 6.7], [-1.2, 5.2]];
  function chaikin(p, it) {
    for (var k = 0; k < it; k++) {
      var q = [], n = p.length;
      for (var i = 0; i < n; i++) {
        var a = p[i], b = p[(i + 1) % n];
        q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
        q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      p = q;
    }
    return p;
  }
  var POOL = chaikin(POOL0, 2);
  function polySD(x, z, poly) {
    var d = 1e9, inside = false, n = poly.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var ax = poly[j][0], az = poly[j][1], bx = poly[i][0], bz = poly[i][1];
      var ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az;
      var t = (wx * ex + wz * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
      var dx = wx - ex * t, dz = wz - ez * t, dd = dx * dx + dz * dz;
      if (dd < d) d = dd;
      if (((az > z) !== (bz > z)) && (x < ex * (z - az) / ez + ax)) inside = !inside;
    }
    d = Math.sqrt(d);
    return inside ? -d : d;
  }

  /* ---------- 天井と床の高さ（表にしておく） ---------- */
  function smin(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function ceilA(X, Z) {
    var k = X < 0 ? 0.36 : 0.30;
    var c = 2.75 - k * X * X;
    /* 天井の中ほどは地層にそった平らな面（ところどころ段がある） */
    var flat = 2.25 + (fbm(X * 0.3 + 7, Z * 0.3 + 2, 3) - 0.5) * 0.8 + 0.12 * sstep(0.55, 0.62, n2(X * 0.5 + 3, Z * 0.5 + 9));
    c = smin(c, flat, 0.6);
    if (Z > 10.2) c -= 0.2 * (Z - 10.2) * (Z - 10.2);
    if (Z < 2.5) c -= 0.3 * (2.5 - Z) * (2.5 - Z);
    c += (fbm(X * 0.42 + 3.1, Z * 0.42 + 1.7, 3) - 0.5) * 1.6;
    /* 細かい凹凸は、急な壁では弱める（高さの表だと縦に引きのばされて筋になるため） */
    var gx = 2 * k * X, gz = Z > 10.2 ? 0.4 * (Z - 10.2) : 0, steep = 1 / (1 + 0.9 * (gx * gx + gz * gz));
    c += (fbm(X * 1.5 + 9.2, Z * 1.5 + 4.4, 2) - 0.5) * 0.5 * (0.3 + 0.7 * steep);
    c += (n2(X * 4.1 + 2, Z * 4.1 + 8) - 0.5) * 0.06 * steep;
    /* しずくの落ちる所の天井は見える高さに（手前左・右は低い天井） */
    c = toward(c, X, Z, -1.3, 3.75, 1.0, 0.85);
    c = toward(c, X, Z, 2.15, 5.2, 1.3, 0.8);
    return c;
  }
  function toward(v, X, Z, cx, cz, target, r) {
    var d2 = ((X - cx) * (X - cx) + (Z - cz) * (Z - cz)) / (r * r);
    if (d2 > 6) return v;
    var w = Math.exp(-d2);
    return v + (target + (v - target) * 0.15 - v) * w;
  }
  /* 床の上の丸い岩（落ちてきた岩） */
  function rock(X, Z, cx, cz, r, h) {
    var dx = (X - cx) / r, dz = (Z - cz) / (r * 0.85), d2 = dx * dx + dz * dz;
    if (d2 >= 1) return 0;
    return h * Math.sqrt(1 - d2) * (0.8 + 0.4 * n2(X * 4 + cx * 3, Z * 4 + cz));
  }
  function floorA(X, Z, sd) {
    var f = -1.42 - 0.004 * Z;
    f += rock(X, Z, -2.3, 3.0, 0.32, 0.22) + rock(X, Z, 2.65, 4.0, 0.3, 0.2);
    /* 最初のしずくの台（低い岩の段） */
    var pd = Math.sqrt((X + 1.35) * (X + 1.35) + (Z - 3.8) * (Z - 3.8) * 1.2);
    f += 0.2 * sstep(0.75, 0.35, pd) * (0.9 + 0.2 * n2(X * 3, Z * 3));
    var eL = (n2(Z * 1.3 + 2, 4.1) - 0.5) * 0.5, eR = (n2(Z * 1.3 + 9, 1.7) - 0.5) * 0.5;
    var sl = sstep(-0.7 + eL, -1.5 + eL, X) * sstep(1.4, 2.8, Z) * (1 - sstep(7.2, 9.8, Z));
    var sr = sstep(1.45 + eR, 2.2 + eR, X) * sstep(2.4, 3.8, Z) * (1 - sstep(7.8, 10.2, Z));
    f += sl * (0.5 + 0.12 * (n2(X * 1.1, Z * 1.1 + 3) - 0.5) + 0.09 * sstep(0.6, 0.78, n2(X * 2.4 + 5, Z * 2.4))) + sr * (0.55 + 0.12 * (n2(X * 1.1 + 7, Z * 1.1) - 0.5) + 0.09 * sstep(0.6, 0.78, n2(X * 2.4 + 1, Z * 2.4 + 6)));
    f += 0.24 * sstep(12.8, 15.5, Z);
    f += (fbm(X * 0.9 + 5, Z * 0.9 + 2, 3) - 0.5) * 0.10;
    f += (n2(X * 3.3 + 1, Z * 3.3 + 6) - 0.5) * 0.035;
    /* 棚の上はごつごつした岩 */
    f += (sl + sr) * (fbm(X * 2.6 + 3, Z * 2.6 + 1, 2) - 0.5) * 0.16;
    if (sd > 0.08) { if (f < Yw + 0.02) f = Yw + 0.02 + (f - Yw - 0.02) * 0.1; }
    if (sd < 0.3) {
      var depth = 0.05 + 0.8 * sstep(0, -2.3, sd) + 0.04 * (n2(X * 2.2, Z * 2.2) - 0.5);
      var bot = Yw - depth;
      var w = sstep(0.3, -0.04, sd);
      f = f + (bot - f) * w;
      /* ふちの小さな畦（リムストーン） */
      f += 0.025 * Math.exp(-((sd - 0.05) * (sd - 0.05)) / 0.0016);
    }
    return f;
  }

  var TX0 = -8, TX1 = 8, TZ0 = 0, TZ1 = 21, TS = 0.05;
  var TW = Math.round((TX1 - TX0) / TS) + 1, TH = Math.round((TZ1 - TZ0) / TS) + 1;
  var CT = new Float32Array(TW * TH), FT = new Float32Array(TW * TH), ST = new Float32Array(TW * TH);
  function buildTables() {
    var x, z, k = 0;
    var pb = [1e9, 1e9, -1e9, -1e9];
    for (var i = 0; i < POOL.length; i++) { pb[0] = Math.min(pb[0], POOL[i][0]); pb[1] = Math.min(pb[1], POOL[i][1]); pb[2] = Math.max(pb[2], POOL[i][0]); pb[3] = Math.max(pb[3], POOL[i][1]); }
    for (var iz = 0; iz < TH; iz++) {
      z = TZ0 + iz * TS;
      for (var ix = 0; ix < TW; ix++, k++) {
        x = TX0 + ix * TS;
        var sd = 2;
        if (x > pb[0] - 0.8 && x < pb[2] + 0.8 && z > pb[1] - 0.8 && z < pb[3] + 0.8) {
          sd = polySD(x, z, POOL) + (n2(x * 1.3 + 4, z * 1.3 + 2) - 0.5) * 0.22;
        }
        ST[k] = sd;
        CT[k] = ceilA(x, z);
        FT[k] = floorA(x, z, sd);
      }
    }
  }
  function tab(T, X, Z) {
    var fx = (X - TX0) / TS, fz = (Z - TZ0) / TS;
    if (fx < 0) fx = 0; else if (fx > TW - 1.001) fx = TW - 1.001;
    if (fz < 0) fz = 0; else if (fz > TH - 1.001) fz = TH - 1.001;
    var ix = fx | 0, iz = fz | 0, ax = fx - ix, az = fz - iz, k = iz * TW + ix;
    var a = T[k], b = T[k + 1], c = T[k + TW], d = T[k + TW + 1];
    return (a + (b - a) * ax) * (1 - az) + (c + (d - c) * ax) * az;
  }
  function ceilY(X, Z) { return tab(CT, X, Z); }
  function floorY(X, Z) { return tab(FT, X, Z); }
  function poolSD(X, Z) { return tab(ST, X, Z); }

  /* ---------- 視線と洞窟の壁の交わり ---------- */
  var hitCeil = false;
  function gap(x, y, z) { var c = tab(CT, x, z) - y, f = y - tab(FT, x, z); hitCeil = c < f; return c < f ? c : f; }
  function march(dx, dy, dz, t0) {
    var t = t0, prevT = t0;
    for (var i = 0; i < 160; i++) {
      var gp = gap(dx * t, dy * t, dz * t);
      if (gp < 0) {
        if (i === 0) return -2;
        var lo = prevT, hi = t;
        for (var k = 0; k < 9; k++) {
          var m = (lo + hi) * 0.5;
          if (gap(dx * m, dy * m, dz * m) < 0) hi = m; else lo = m;
        }
        gap(dx * hi, dy * hi, dz * hi);
        return hi;
      }
      if (t > 45) return -1;
      prevT = t;
      t += Math.max(0.004 + t * 0.0015, gp * 0.34);
    }
    return t;
  }
  function rayDir(sx, sy, out) {
    var dx = (sx - V.cx) / V.f, dy = -(sy - V.cy) / V.f, l = Math.sqrt(dx * dx + dy * dy + 1);
    out[0] = dx / l; out[1] = dy / l; out[2] = 1 / l;
    return out;
  }

  /* 岩の凹凸（光の向きで見える中くらいの起伏。色の暗いくぼみと同じもの） */
  function relief(u, v) { return fbm(u * 3.1 + 0.7, v * 3.1 + 2.9, 2); }
  function micro(u, v) { return n2(u * 9 + 3.3, v * 9 + 1.1) * 0.6 + n2(u * 23 + 8.8, v * 23 + 4.4) * 0.4; }
  /* 壁の模様の座標：部屋の中心のまわりの角度（向きでとばない） */
  function uWall(X, Z) { return Math.atan2(X, Z - 8.5) * 6.0; }

  /* ---------- 光の計算用の格子 ---------- */
  var G = {
    LW: 0, LH: 0, N: 0, cs: 4,
    PX: null, PY: null, PZ: null, NX: null, NY: null, NZ: null, TT: null, MAT: null, WD: null, WET: null,
    sPX: null, sPY: null, sPZ: null, sNX: null, sNY: null, sNZ: null, sTT: null, sMAT: null
  };
  var tmpD = [0, 0, 0];
  function buildGrid() {
    var W = V.W, H = V.H;
    var cs = Math.max(3, Math.sqrt(W * H / 46000));
    var LW = Math.ceil(W / cs) + 1, LH = Math.ceil(H / cs) + 1, N = LW * LH;
    G.cs = cs; G.LW = LW; G.LH = LH; G.N = N;
    ['PX', 'PY', 'PZ', 'NX', 'NY', 'NZ', 'TT', 'WD', 'WET', 'BNX', 'BNY', 'BNZ'].forEach(function (k) { G[k] = new Float32Array(N); });
    G.MAT = new Uint8Array(N);
    var e = 0.06;
    for (var j = 0; j < LH; j++) {
      var tPrev = 0.3;
      for (var i = 0; i < LW; i++) {
        var idx = j * LW + i;
        rayDir((i + 0.5) * cs, (j + 0.5) * cs, tmpD);
        var dx = tmpD[0], dy = tmpD[1], dz = tmpD[2];
        var t = march(dx, dy, dz, Math.max(0.3, tPrev * 0.85));
        if (t === -2) t = march(dx, dy, dz, 0.3);
        if (t < 0) { G.MAT[idx] = M.NONE; G.TT[idx] = 60; tPrev = 0.3; continue; }
        tPrev = t;
        var x = dx * t, y = dy * t, z = dz * t, isC = hitCeil;
        var nx, ny, nz;
        if (isC) {
          nx = (tab(CT, x + e, z) - tab(CT, x - e, z)) / (2 * e); ny = -1; nz = (tab(CT, x, z + e) - tab(CT, x, z - e)) / (2 * e);
        } else {
          nx = -(tab(FT, x + e, z) - tab(FT, x - e, z)) / (2 * e); ny = 1; nz = -(tab(FT, x, z + e) - tab(FT, x, z - e)) / (2 * e);
        }
        var l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
        G.BNX[idx] = nx; G.BNY[idx] = ny; G.BNZ[idx] = nz;
        /* 岩の起伏で法線をゆらす */
        var ay = ny < 0 ? -ny : ny, u, v, tux, tuz, tvx, tvy, tvz;
        if (ay > 0.65) { u = x; v = z; tux = 1; tuz = 0; tvx = 0; tvy = 0; tvz = 1; }
        else { u = uWall(x, z); v = y; var hl = Math.sqrt(nx * nx + nz * nz) || 1; tux = -nz / hl; tuz = nx / hl; tvx = 0; tvy = 1; tvz = 0; }
        var hs = 0.03, du = (relief(u + hs, v) - relief(u - hs, v)) / (2 * hs), dv = (relief(u, v + hs) - relief(u, v - hs)) / (2 * hs);
        var bk = 0.09;
        nx -= bk * (du * tux + dv * tvx); ny -= bk * dv * tvy; nz -= bk * (du * tuz + dv * tvz);
        l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
        G.PX[idx] = x; G.PY[idx] = y; G.PZ[idx] = z; G.NX[idx] = nx; G.NY[idx] = ny; G.NZ[idx] = nz; G.TT[idx] = t;
        var mat;
        if (isC) mat = ny < -0.55 ? M.CEIL : M.WALL;
        else mat = ny > 0.55 ? M.FLOOR : M.WALL;
        G.WD[idx] = 0;
        if (!isC && dy < 0) {
          var tw = Yw / dy;
          if (tw < t) { mat = M.WATER; G.WD[idx] = t - tw; }
        }
        G.MAT[idx] = mat;
        /* ぬれ具合（きらめきの出やすさ） */
        var wet = 0.3;
        if (mat === M.FLOOR) { var sd = poolSD(x, z); wet = 0.45 + 0.5 * sstep(0.8, 0.0, sd); }
        else if (mat === M.WALL) wet = 0.35 + 0.4 * sstep(0.5, 0.7, fbm(u * 0.5 + 4.2, v * 1.4 + 2.2, 2));
        else if (mat === M.CEIL) wet = 0.4;
        else if (mat === M.WATER) wet = 0;
        G.WET[idx] = wet;
      }
    }
  }
  function snapshotStatic() {
    ['PX', 'PY', 'PZ', 'NX', 'NY', 'NZ', 'TT', 'MAT'].forEach(function (k) {
      G['s' + k] = G[k].slice();
    });
  }
  /* 格子の一部を、動く石（育つ鍾乳石）を描く前の状態にもどす */
  function restoreRect(i0, j0, i1, j1) {
    i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(G.LW - 1, i1); j1 = Math.min(G.LH - 1, j1);
    var keys = ['PX', 'PY', 'PZ', 'NX', 'NY', 'NZ', 'TT', 'MAT'];
    for (var j = j0; j <= j1; j++) {
      var a = j * G.LW + i0, b = j * G.LW + i1 + 1;
      for (var k = 0; k < keys.length; k++) G[keys[k]].set(G['s' + keys[k]].subarray(a, b), a);
    }
  }
  /* 画面の位置 → 格子の値（最寄り） */
  function cellAt(sx, sy) {
    var i = Math.floor(sx / G.cs), j = Math.floor(sy / G.cs);
    if (i < 0) i = 0; else if (i >= G.LW) i = G.LW - 1;
    if (j < 0) j = 0; else if (j >= G.LH) j = G.LH - 1;
    return j * G.LW + i;
  }
  /* 画面の位置 → 壁までの距離（なめらか） */
  /* その画素のまわりの格子の、いちばん近い・遠い深さ */
  function tSpan(sx, sy, out) {
    var fx = sx / G.cs - 0.5, fy = sy / G.cs - 0.5;
    if (fx < 0) fx = 0; else if (fx > G.LW - 1.001) fx = G.LW - 1.001;
    if (fy < 0) fy = 0; else if (fy > G.LH - 1.001) fy = G.LH - 1.001;
    var k = (fy | 0) * G.LW + (fx | 0), T = G.shTT || G.TT;
    var a = T[k], b = T[k + 1], c = T[k + G.LW], d = T[k + G.LW + 1];
    out[0] = Math.min(a, b, c, d); out[1] = Math.max(a, b, c, d);
    return out;
  }
  function tAt(sx, sy) {
    var fx = sx / G.cs - 0.5, fy = sy / G.cs - 0.5;
    if (fx < 0) fx = 0; else if (fx > G.LW - 1.001) fx = G.LW - 1.001;
    if (fy < 0) fy = 0; else if (fy > G.LH - 1.001) fy = G.LH - 1.001;
    var i = fx | 0, j = fy | 0, ax = fx - i, ay = fy - j, k = j * G.LW + i, T = G.shTT || G.TT;
    var a = T[k], b = T[k + 1], c = T[k + G.LW], d = T[k + G.LW + 1];
    return (a + (b - a) * ax) * (1 - ay) + (c + (d - c) * ax) * ay;
  }

  /* ---------- 岩の色 ---------- */
  var LIME = [0.44, 0.41, 0.365], LIMEL = [0.56, 0.535, 0.49], CLAY = [0.33, 0.26, 0.2], MUD = [0.24, 0.19, 0.15];
  var FLOW1 = [0.87, 0.78, 0.63], FLOW2 = [0.77, 0.57, 0.37], RIM = [0.80, 0.735, 0.61], CEILC = [0.40, 0.355, 0.30];
  var BOT = [0.66, 0.62, 0.54];
  var col = [0, 0, 0];

  function wallCol(u, v, X, Y, Z, isCeil) {
    var m = fbm(u * 0.55 + 1.3, v * 0.55 + 7.1, 3);
    var r = LIMEL[0], gg = LIMEL[1], b = LIMEL[2], t;
    t = sstep(0.32, 0.6, m); r += (LIME[0] - r) * t; gg += (LIME[1] - gg) * t; b += (LIME[2] - b) * t;
    t = sstep(0.56, 0.76, m) * 0.85; r += (CLAY[0] - r) * t; gg += (CLAY[1] - gg) * t; b += (CLAY[2] - b) * t;
    if (isCeil) { t = 0.45; r += (CEILC[0] - r) * t; gg += (CEILC[1] - gg) * t; b += (CEILC[2] - b) * t; }
    /* 流れ石（フローストーン）：下の方と奥の壁に多い */
    var fl = (isCeil ? fbm(u * 0.8 + 4.2, v * 0.8 + 2.2, 3) : fbm(u * 1.1 + 4.2, v * 0.55 + 2.2, 3) * 0.8 + 0.2 * n2(u * 3.2 + 1, v * 1.2 + 5)) + 0.22 * sstep(0.8, -1.2, Y) + 0.16 * sstep(11, 14, Z) - (isCeil ? 0.1 : 0);
    var fa = sstep(0.54, 0.72, fl);
    /* 地層のすじ */
    var bv = (v + 0.25 * n2(u * 0.35 + 2, 5.5)) / 0.38, fb = Math.floor(bv), fr = bv - fb;
    var line = (1 - sstep(0.0, 0.07, fr < 1 - fr ? fr : 1 - fr)) * sstep(0.32, 0.6, n2(u * 0.9 + 1.3, fb * 1.7));
    var bed = 0.9 + 0.2 * n2(fb * 3.7, 1.3);
    var kb = bed * (1 - 0.22 * line * (1 - fa) * (isCeil ? 0.2 : 1));
    r *= kb; gg *= kb; b *= kb;
    if (fa > 0) {
      var streak = n2(u * 4.5 + 3, v * 1.5);
      var oc = sstep(0.3, 0.85, n2(u * 1.6 + 8, v * 0.5 + 1));
      var fr0 = FLOW1[0] + (FLOW2[0] - FLOW1[0]) * oc, fg0 = FLOW1[1] + (FLOW2[1] - FLOW1[1]) * oc, fb0 = FLOW1[2] + (FLOW2[2] - FLOW1[2]) * oc;
      var sk = 0.84 + 0.26 * streak;
      /* 流れ石のふち（ひだ）は少し暗い */
      var rim = 1 - 0.25 * (1 - sstep(0.0, 0.05, fl - 0.6)) * sstep(0.56, 0.6, fl);
      r += (fr0 * sk * rim - r) * fa; gg += (fg0 * sk * rim - gg) * fa; b += (fb0 * sk * rim - b) * fa;
    }
    /* 水の流れたすじ（ぬれて暗い） */
    var ws = isCeil ? n2(u * 1.7 + 11, v * 1.7 + 3) : n2(u * 2.6 + 11, v * 1.0 + 3);
    var dk = 1 - (isCeil ? 0.2 : 0.24) * sstep(0.62, 0.82, ws) * (1 - fa * 0.5);
    /* 凹凸・細かいざらつき */
    var h = relief(u, v);
    var c2 = n2(u * 13 + 5, v * 13 + 1) * 0.6 + n2(u * 29 + 2, v * 29 + 9) * 0.4;
    /* 細かな凹凸に当たる光（前から少し上の光で焼きこむ）と、細い割れ目 */
    var e = 0.012, hx = micro(u + e, v) - micro(u - e, v), hv = micro(u, v + e) - micro(u, v - e);
    var sh = 1 + (hx * -0.35 + hv * 0.75) * 1.6;
    sh = sh < 0.8 ? 0.8 : sh > 1.15 ? 1.15 : sh;
    var cr = Math.abs(n2(u * 2.3 + 7, v * 2.3 + 1) - 0.5);
    var crack = 1 - 0.3 * (1 - sstep(0.0, 0.012, cr)) * sstep(0.5, 0.62, n2(u * 0.7 + 2, v * 0.7 + 8));
    var k2 = dk * (0.66 + 0.5 * h) * (0.84 + 0.26 * c2) * sh * crack;
    /* 流れ石の上はなめらか（細かな斑点を弱める） */
    if (fa > 0) k2 += (dk * (0.84 + 0.3 * h) * (0.92 + 0.12 * c2) * sh - k2) * fa * 0.6;
    if (isCeil) {
      /* 天井のぽつぽつ（小さなこぶ・ストローの根もと） */
      var pp = n2(u * 21 + 3, v * 21 + 7);
      k2 *= 1 + 0.25 * sstep(0.72, 0.85, pp);
    }
    col[0] = r * k2; col[1] = gg * k2; col[2] = b * k2;
  }
  function floorCol(X, Y, Z, sd) {
    var m = fbm(X * 0.8 + 3, Z * 0.8, 3);
    var r = CLAY[0], gg = CLAY[1], b = CLAY[2], t;
    t = sstep(0.42, 0.72, m); r += (MUD[0] - r) * t; gg += (MUD[1] - gg) * t; b += (MUD[2] - b) * t;
    /* 高い棚の上は岩と流れ石 */
    var shelf = sstep(-1.3, -1.05, Y);
    if (shelf > 0) {
      var fl = fbm(X * 0.9 + 9, Z * 0.9 + 3, 3);
      var rr = LIME[0] * 0.9, rg = LIME[1] * 0.9, rb = LIME[2] * 0.9;
      var fa = sstep(0.55, 0.7, fl) * 0.85;
      rr += (FLOW1[0] * 0.95 - rr) * fa; rg += (FLOW1[1] * 0.95 - rg) * fa; rb += (FLOW1[2] * 0.95 - rb) * fa;
      r += (rr - r) * shelf; gg += (rg - gg) * shelf; b += (rb - b) * shelf;
    }
    /* 奥の岸の段々（リムストーン） */
    var back = sstep(12.6, 13.4, Z);
    /* 池のまわりの畦石 */
    var rz = Math.max(sstep(0.75, 0.05, sd) * sstep(-0.2, 0.0, sd), back * 0.9);
    if (rz > 0) {
      var q = (back > 0.5 ? (Z - 12) * 6 : sd * 7) + 1.6 * n2(X * 1.7, Z * 1.7), fq = q - Math.floor(q);
      var lip = 1 - sstep(0.0, 0.14, fq), sh = sstep(0.14, 0.3, fq) * (1 - sstep(0.3, 0.6, fq));
      var kk = 0.86 + 0.22 * lip - 0.14 * sh;
      r += (RIM[0] * kk - r) * rz; gg += (RIM[1] * kk - gg) * rz; b += (RIM[2] * kk - b) * rz;
    }
    var gv = n2(X * 24 + 1, Z * 24 + 3), gv2 = n2(X * 9, Z * 9);
    var e = 0.012, hx = micro(X + e, Z) - micro(X - e, Z), hz = micro(X, Z + e) - micro(X, Z - e);
    var sh = 1 + (hx * -0.3 - hz * 0.8) * 1.6; sh = sh < 0.8 ? 0.8 : sh > 1.15 ? 1.15 : sh;
    /* 水たまり（ぬれて暗い） */
    var pud = sstep(0.6, 0.7, n2(X * 1.3 + 4, Z * 1.3 + 2)) * (1 - shelf);
    var k = (0.8 + 0.3 * gv) * (0.85 + 0.25 * gv2) * sh * (1 - 0.35 * pud);
    col[0] = r * k; col[1] = gg * k; col[2] = b * k;
  }
  function bottomCol(X, Z, sd) {
    var q = sd * 5 + 1.4 * n2(X * 1.5 + 3, Z * 1.5), fq = q - Math.floor(q);
    var lip = 1 - sstep(0.0, 0.18, fq);
    var m = fbm(X * 1.1 + 2, Z * 1.1 + 5, 2);
    var k = (0.78 + 0.25 * lip) * (0.75 + 0.4 * m) * (0.85 + 0.25 * n2(X * 17, Z * 17));
    col[0] = BOT[0] * k; col[1] = BOT[1] * k; col[2] = BOT[2] * k;
  }

  /* 壁は、向きに合わせて横から2方向の投影をまぜる（どの向きでも引きのばされない） */
  function wallTri(nx, nz, X, Y, Z) {
    var ax = nx < 0 ? -nx : nx, az = nz < 0 ? -nz : nz;
    var wx = ax * ax, wz = az * az, sw = wx + wz + 1e-6;
    wx /= sw; wz /= sw;
    if (wx > 0.03) {
      wallCol(Z * 1.1 + 17.3, Y, X, Y, Z, false);
      if (wz <= 0.03) return;
      var r = col[0], g = col[1], b = col[2];
      wallCol(X * 1.1 + 3.1, Y, X, Y, Z, false);
      col[0] = r * wx + col[0] * wz; col[1] = g * wx + col[1] * wz; col[2] = b * wx + col[2] * wz;
    } else wallCol(X * 1.1 + 3.1, Y, X, Y, Z, false);
  }
  /* 岩の色の画像（CSS px × gs の解像度） */
  var alb = null, albScale = 1;
  function buildAlbedo() {
    var W = V.W, H = V.H;
    var gs = Math.min(1, Math.sqrt(900000 / (W * H)));
    var AW = Math.ceil(W * gs), AH = Math.ceil(H * gs);
    albScale = gs;
    if (!alb) alb = U.makeCanvas(AW, AH); else { alb.width = AW; alb.height = AH; }
    var c = alb.getContext('2d');
    var img = c.createImageData(AW, AH), d = img.data;
    var cs = G.cs, LW = G.LW, LH = G.LH;
    var TT = G.TT, BNX = G.BNX, BNY = G.BNY, BNZ = G.BNZ;
    var p = 0;
    for (var y = 0; y < AH; y++) {
      var sy = (y + 0.5) / gs;
      var fy = sy / cs - 0.5; if (fy < 0) fy = 0; else if (fy > LH - 1.001) fy = LH - 1.001;
      var j = fy | 0, ay = fy - j;
      for (var x = 0; x < AW; x++, p += 4) {
        var sx = (x + 0.5) / gs;
        var fx = sx / cs - 0.5; if (fx < 0) fx = 0; else if (fx > LW - 1.001) fx = LW - 1.001;
        var i = fx | 0, ax = fx - i, k = j * LW + i;
        var t00 = TT[k], t10 = TT[k + 1], t01 = TT[k + LW], t11 = TT[k + LW + 1];
        var tmin = Math.min(t00, t10, t01, t11), tmax = Math.max(t00, t10, t01, t11);
        var dx = (sx - V.cx) / V.f, dy = -(sy - V.cy) / V.f, l = Math.sqrt(dx * dx + dy * dy + 1);
        dx /= l; dy /= l; var dz = 1 / l;
        var t, bny, bnx, bnz;
        if (tmax > tmin * 1.06 + 0.05) {
          /* ふち（奥行きがとぶ所）は、その画素だけ視線を調べなおす */
          t = march(dx, dy, dz, Math.max(0.3, tmin * 0.9));
          if (t === -2) t = march(dx, dy, dz, 0.3);
          if (t < 0) t = 60;
          var best = k, bd = 1e9, cand = [k, k + 1, k + LW, k + LW + 1];
          for (var ci = 0; ci < 4; ci++) { var dd = Math.abs(TT[cand[ci]] - t); if (dd < bd) { bd = dd; best = cand[ci]; } }
          bny = BNY[best]; bnx = BNX[best]; bnz = BNZ[best];
        } else {
          t = (t00 + (t10 - t00) * ax) * (1 - ay) + (t01 + (t11 - t01) * ax) * ay;
          bny = (BNY[k] + (BNY[k + 1] - BNY[k]) * ax) * (1 - ay) + (BNY[k + LW] + (BNY[k + LW + 1] - BNY[k + LW]) * ax) * ay;
          bnx = (BNX[k] + (BNX[k + 1] - BNX[k]) * ax) * (1 - ay) + (BNX[k + LW] + (BNX[k + LW + 1] - BNX[k + LW]) * ax) * ay;
          bnz = (BNZ[k] + (BNZ[k + 1] - BNZ[k]) * ax) * (1 - ay) + (BNZ[k + LW] + (BNZ[k + LW + 1] - BNZ[k + LW]) * ax) * ay;
        }
        if (t > 50) { d[p] = d[p + 1] = d[p + 2] = 0; d[p + 3] = 255; continue; }
        var X = dx * t, Y = dy * t, Z = dz * t;
        var cY = tab(CT, X, Z), fY = tab(FT, X, Z);
        var isCeilSide = Y > fY + 0.5 * (cY - fY);
        var water = false, wd = 0;
        if (!isCeilSide && dy < 0) { var tw = Yw / dy; if (tw < t) { water = true; wd = t - tw; } }
        var sd = tab(ST, X, Z);
        if (water) {
          bottomCol(X, Z, sd);
          /* 水の中を通った光は赤から先に弱まる（青みどりに見える） */
          var L2 = wd * 2 + 0.15;
          col[0] *= Math.exp(-L2 * 1.25); col[1] *= Math.exp(-L2 * 0.42); col[2] *= Math.exp(-L2 * 0.36);
          col[0] *= 0.9; col[1] *= 0.92; col[2] *= 0.95;
        } else {
          var ayN = bny < 0 ? -bny : bny;
          var wh = sstep(0.5, 0.8, ayN);   /* 1 = 水平な面 */
          if (isCeilSide) {
            var wc = sstep(0.55, 0.8, ayN);
            if (wc < 1) wallTri(bnx, bnz, X, Y, Z);
            if (wc > 0) {
              var r0 = col[0], g0 = col[1], b0 = col[2];
              wallCol(X + 0.37, Z + 0.71, X, Y, Z, true);
              if (wc < 1) { col[0] = r0 + (col[0] - r0) * wc; col[1] = g0 + (col[1] - g0) * wc; col[2] = b0 + (col[2] - b0) * wc; }
            }
          } else {
            if (wh < 1) wallTri(bnx, bnz, X, Y, Z);
            if (wh > 0) {
              var r1 = col[0], g1 = col[1], b1 = col[2];
              floorCol(X, Y, Z, sd);
              if (wh < 1) { col[0] = r1 + (col[0] - r1) * wh; col[1] = g1 + (col[1] - g1) * wh; col[2] = b1 + (col[2] - b1) * wh; }
            }
          }
          /* 水ぎわはしめって暗い */
          if (!isCeilSide && sd < 0.5) { var wk = 1 - 0.22 * sstep(0.5, 0.0, sd); col[0] *= wk; col[1] *= wk; col[2] *= wk * 1.02; }
        }
        var r = col[0] * 255, gg = col[1] * 255, b = col[2] * 255;
        d[p] = r > 255 ? 255 : r; d[p + 1] = gg > 255 ? 255 : gg; d[p + 2] = b > 255 ? 255 : b; d[p + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  }

  /* 細かいざらつき（端末の画素で重ねる小さな模様） */
  var grain = null;
  function buildGrain() {
    var n = 192;
    grain = U.makeCanvas(n, n);
    var c = grain.getContext('2d'), img = c.createImageData(n, n), d = img.data, rnd = U.rng(77);
    for (var i = 0; i < n * n; i++) {
      var x = i % n, y = (i / n) | 0;
      var v = 0.5 * rnd() + 0.5 * U.n2(x * 0.35, y * 0.35) * (0.6 + 0.4 * U.n2(x * 0.09 + 3, y * 0.09));
      var k = (v * 255) | 0;
      d[i * 4] = k; d[i * 4 + 1] = k; d[i * 4 + 2] = k; d[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }

  /* 背景（岩の色＋静かな鍾乳石）を画面の解像度で1枚に */
  var bg = null;
  function composeBg(drawStatic) {
    var cw = V.canvas.width, ch = V.canvas.height;
    if (!bg) bg = U.makeCanvas(cw, ch); else if (bg.width !== cw || bg.height !== ch) { bg.width = cw; bg.height = ch; }
    var c = bg.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.imageSmoothingEnabled = true;
    c.drawImage(alb, 0, 0, alb.width, alb.height, 0, 0, V.W * V.dpr * (alb.width / (V.W * albScale)), V.H * V.dpr * (alb.height / (V.H * albScale)));
    if (!grain) buildGrain();
    c.globalCompositeOperation = 'soft-light';
    c.globalAlpha = 0.34;
    var pat = c.createPattern(grain, 'repeat');
    c.fillStyle = pat; c.fillRect(0, 0, cw, ch);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    if (drawStatic) drawStatic(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  CV.cave = {
    Yw: Yw, M: M, G: G, POOL: POOL,
    ceilY: ceilY, floorY: floorY, poolSD: poolSD, rayDir: rayDir, march: march,
    hitCeil: function () { return hitCeil; },
    gapAt: gap,
    cellAt: cellAt, tAt: tAt, tSpan: tSpan, restoreRect: restoreRect,
    get bg() { return bg; },
    tablesBuilt: false,
    build: function (drawStatic, placeStatic) {
      var t0 = U.now();
      if (!this.tablesBuilt) { buildTables(); this.tablesBuilt = true; }
      var t1 = U.now();
      buildGrid();
      G.shTT = G.TT.slice();
      var t2 = U.now();
      buildAlbedo();
      var t3 = U.now();
      if (placeStatic) placeStatic();
      snapshotStatic();
      var t4 = U.now();
      composeBg(drawStatic);
      var t5 = U.now();
      this.timing = { tables: t1 - t0, grid: t2 - t1, albedo: t3 - t2, place: t4 - t3, compose: t5 - t4 };
    },
    recompose: function (drawStatic) { composeBg(drawStatic); },
    /* 画面の点から壁に当たる所 */
    pick: function (sx, sy) {
      var d = rayDir(sx, sy, [0, 0, 0]);
      var t = march(d[0], d[1], d[2], 0.3);
      if (t < 0) return null;
      return { t: t, x: d[0] * t, y: d[1] * t, z: d[2] * t, ceil: hitCeil };
    }
  };
})(window);
