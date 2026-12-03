/* 火山の噴火 — 背景の自前ソフトウェア描画（列ごとの高さ場マーチング）
   昼・夕方・夜・朝の4枚を作りおき、重ねて切りかえる。
   ほかに、溶岩を重ねるための低解像度の「どこが地面のどこか」表（pick）を作る。 */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U, T = VO.terrain;
  var sstep = U.sstep, fbm = U.fbm, vn = U.vn;

  /* ---------- カメラ ---------- */
  var cam = VO.cam = {
    x: 700, z: -6650, h: 270, f: 1000, hY: 600, W: 1366, H: 1024, cx: 683,
    setup: function (W, H) {
      this.W = W; this.H = H;
      this.f = Math.min(H * 1.76, W * 1.55);
      this.hY = H * (W >= H ? 0.6 : 0.62);
      this.cx = W * 0.5;
    },
    /* 世界 → 画面（CSS px）。out.s は 1m あたりの px */
    P: function (x, y, z, out) {
      var Z = z - this.z; if (Z < 1) Z = 1;
      out.x = this.cx + this.f * (x - this.x) / Z;
      out.y = this.hY - this.f * (y - this.h) / Z;
      out.s = this.f / Z; out.Z = Z;
      return out;
    }
  };
  var ZFAR = 90000;

  /* ---------- 時間帯ごとの光 ---------- */
  function nrm(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z); return [x / l, y / l, z / l]; }
  var VARS = VO.VARS = {
    day: {
      L: nrm(-0.8, 0.56, -0.28), sun: [3.1, 2.92, 2.62], amb: [0.36, 0.48, 0.72], gnd: [0.10, 0.10, 0.07],
      hzA: [0.60, 0.72, 0.88], hzB: [0.60, 0.72, 0.88], zen: [0.11, 0.25, 0.60], glow: [0.9, 0.85, 0.7],
      fogK: 1 / 40000, fogMul: 0.92, exp: 1.0, cloud: [2.3, 2.3, 2.35], cloudSh: [0.55, 0.62, 0.78], stars: 0, water: [0.006, 0.022, 0.032]
    },
    dusk: {
      L: nrm(-0.86, 0.075, 0.5), sun: [2.7, 1.25, 0.48], amb: [0.20, 0.17, 0.27], gnd: [0.08, 0.05, 0.04],
      hzA: [1.45, 0.66, 0.28], hzB: [0.42, 0.33, 0.48], zen: [0.07, 0.085, 0.22], glow: [1.6, 0.72, 0.3],
      fogK: 1 / 30000, fogMul: 0.95, exp: 1.15, cloud: [2.0, 0.95, 0.55], cloudSh: [0.32, 0.22, 0.32], stars: 0, water: [0.004, 0.012, 0.02]
    },
    night: {
      L: nrm(0.42, 0.62, -0.4), sun: [0.05, 0.06, 0.085], amb: [0.022, 0.03, 0.055], gnd: [0.004, 0.004, 0.006],
      hzA: [0.035, 0.05, 0.085], hzB: [0.035, 0.05, 0.085], zen: [0.004, 0.007, 0.022], glow: [0.04, 0.05, 0.07],
      fogK: 1 / 22000, fogMul: 1.0, exp: 1.6, cloud: [0.06, 0.07, 0.1], cloudSh: [0.02, 0.025, 0.04], stars: 1, water: [0.001, 0.003, 0.006]
    },
    dawn: {
      L: nrm(0.88, 0.085, 0.42), sun: [2.4, 1.45, 0.95], amb: [0.26, 0.26, 0.38], gnd: [0.07, 0.06, 0.06],
      hzA: [1.3, 0.78, 0.62], hzB: [0.48, 0.48, 0.66], zen: [0.12, 0.17, 0.38], glow: [1.3, 0.8, 0.55],
      fogK: 1 / 28000, fogMul: 1.0, exp: 1.1, cloud: [1.9, 1.25, 1.05], cloudSh: [0.38, 0.36, 0.5], stars: 0.15, water: [0.005, 0.016, 0.026]
    }
  };
  var VNAMES = VO.VNAMES = ['day', 'dusk', 'night', 'dawn'];

  /* ---------- 影（太陽の方向へ地形をたどる） ---------- */
  function buildShadow(V) {
    var L = V.L, hl = Math.sqrt(L[0] * L[0] + L[2] * L[2]);
    var tanEl = L[1] / hl;
    var ux = -L[0] / hl, uz = -L[2] / hl;   /* 光が進む向き */
    var vx = -uz, vz = ux;
    var X0 = T.X0, Z0 = T.Z0, X1 = X0 + (T.NX - 1) * T.CELL, Z1 = Z0 + (T.NZ - 1) * T.CELL;
    var cs = [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]], u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (var i = 0; i < 4; i++) {
      var u = cs[i][0] * ux + cs[i][1] * uz, v = cs[i][0] * vx + cs[i][1] * vz;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    var D = 24, nu = Math.ceil((u1 - u0) / D) + 1, nv = Math.ceil((v1 - v0) / D) + 1;
    var occ = new Float32Array(nu * nv);
    for (var j = 0; j < nv; j++) {
      var vv = v0 + j * D, sh = -1e9;
      for (var k = 0; k < nu; k++) {
        var uu = u0 + k * D;
        var x = uu * ux + vv * vx, z = uu * uz + vv * vz;
        var h = (x > X0 && x < X1 && z > Z0 && z < Z1) ? T.h(x, z) : -50;
        if (h < 0) h = 0;
        sh = Math.max(sh - tanEl * D, h);
        occ[j * nu + k] = sh - h;
      }
    }
    V.sh = { occ: occ, nu: nu, nv: nv, u0: u0, v0: v0, D: D, ux: ux, uz: uz, vx: vx, vz: vz };
  }
  function shadowAt(V, x, z) {
    var S = V.sh; if (!S) return 1;
    var fu = ((x * S.ux + z * S.uz) - S.u0) / S.D, fv = ((x * S.vx + z * S.vz) - S.v0) / S.D;
    if (fu < 0 || fv < 0 || fu >= S.nu - 1 || fv >= S.nv - 1) return 1;
    var iu = fu | 0, iv = fv | 0; fu -= iu; fv -= iv;
    var o = iv * S.nu + iu, a = S.occ[o], b = S.occ[o + 1], c = S.occ[o + S.nu], d = S.occ[o + S.nu + 1];
    var oc = a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
    return 1 - sstep(3, 26, oc);
  }
  VO.shadowAt = shadowAt;

  /* ---------- 空 ---------- */
  var SK = [0, 0, 0];
  function sky(V, dx, dy, dz, withClouds) {
    var l = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l;
    var el = dy < 0 ? 0 : dy;
    var L = V.L;
    var cosA = dx * L[0] + dy * L[1] + dz * L[2];
    /* 太陽側ほど地平の色が hzA に */
    var side = U.sat(0.5 + 0.5 * cosA); side = side * side;
    var hr = V.hzB[0] + (V.hzA[0] - V.hzB[0]) * side, hg = V.hzB[1] + (V.hzA[1] - V.hzB[1]) * side, hb = V.hzB[2] + (V.hzA[2] - V.hzB[2]) * side;
    var t = Math.pow(el, 0.42); if (t > 1) t = 1;
    var r = hr + (V.zen[0] - hr) * t, gg = hg + (V.zen[1] - hg) * t, b = hb + (V.zen[2] - hb) * t;
    /* 太陽のまわりの明るさ */
    var ca = cosA > 0 ? cosA : 0;
    var gl = Math.pow(ca, 5) * 0.35 + Math.pow(ca, 40) * 0.6;
    gl *= 1 - 0.6 * U.sat(el * 2.5);
    r += V.glow[0] * gl; gg += V.glow[1] * gl; b += V.glow[2] * gl;
    if (withClouds && dy > 0.004) {
      /* 高さ 2600m の雲の面 */
      var D = (2600 - cam.h) / dy;
      if (D < 120000) {
        var px = cam.x + dx * D, pz = cam.z + dz * D;
        var cov = fbm(px * 0.00028 + 5.1, pz * 0.00045 + 1.3, 5);
        var c = sstep(0.6, 0.78, cov);
        /* 横にのびた高い雲（すじ） */
        var ci = fbm(px * 0.00006 + 2, pz * 0.0011 + 7, 4);
        var cir = sstep(0.6, 0.85, ci) * 0.25;
        var fade = 1 - sstep(30000, 110000, D);
        c *= fade; cir *= fade * U.sat(el * 6);
        if (c > 0.002 || cir > 0.002) {
          var lit = 0.55 + 0.9 * U.sat(cov - fbm(px * 0.00028 + 5.1 - L[0] * 0.25, pz * 0.00045 + 1.3 - L[2] * 0.25, 4) + 0.35);
          var cr = V.cloudSh[0] + (V.cloud[0] - V.cloudSh[0]) * lit * 0.8;
          var cg = V.cloudSh[1] + (V.cloud[1] - V.cloudSh[1]) * lit * 0.8;
          var cb = V.cloudSh[2] + (V.cloud[2] - V.cloudSh[2]) * lit * 0.8;
          /* 遠い雲は空の色にとける */
          var hz = 1 - U.sat(el * 9);
          cr = cr + (r - cr) * hz * 0.5; cg = cg + (gg - cg) * hz * 0.5; cb = cb + (b - cb) * hz * 0.5;
          var a = c * 0.92;
          r += (cr - r) * a; gg += (cg - gg) * a; b += (cb - b) * a;
          var a2 = cir * (1 - a);
          r += (V.cloud[0] * 0.7 - r) * a2; gg += (V.cloud[1] * 0.7 - gg) * a2; b += (V.cloud[2] * 0.7 - b) * a2;
        }
      }
    }
    SK[0] = r; SK[1] = gg; SK[2] = b;
    return SK;
  }
  VO.sky = sky;

  /* ---------- 地面の色と光 ---------- */
  var SF = { h: 0, nx: 0, ny: 1, nz: 0, ar: 0, ag: 0, ab: 0, ao: 1 };
  function surface(x, z, Z, detail) {
    var h = T.h(x, z);
    var e = Math.max(T.CELL * 0.8, Z * 0.0009);
    var gx = (T.h(x + e, z) - T.h(x - e, z)) / (2 * e);
    var gz = (T.h(x, z + e) - T.h(x, z - e)) / (2 * e);
    var r = Math.sqrt(x * x + z * z), th = Math.atan2(x, -z);
    var slope = Math.sqrt(gx * gx + gz * gz);
    /* こまかな凹凸（距離で弱める） */
    var dfade = detail ? 1 - sstep(6000, 16000, Z) : 0;
    var n1 = 0.5, n2 = 0.5;
    if (dfade > 0) {
      var s = 1 / 55;
      var a0 = fbm(x * s, z * s, 3), ax = fbm((x + 9) * s, z * s, 3), az = fbm(x * s, (z + 9) * s, 3);
      gx += (ax - a0) / 9 * 26 * dfade; gz += (az - a0) / 9 * 26 * dfade;
      var s2 = 1 / 13;
      var b0 = vn(x * s2, z * s2), bx = vn((x + 3) * s2, z * s2), bz = vn(x * s2, (z + 3) * s2);
      gx += (bx - b0) / 3 * 4 * dfade; gz += (bz - b0) / 3 * 4 * dfade;
      n1 = a0; n2 = b0;
    }
    var nl = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
    SF.nx = -gx * nl; SF.ny = nl; SF.nz = -gz * nl; SF.h = h;
    SF.ao = T.inGrid(x, z) ? T.aoAt(x, z) : 1;

    /* 材質 */
    var ar, ag, ab;
    var big = fbm(x * 0.0011 + 4.2, z * 0.0011 + 1.7, 4);
    if (h < 0.6) {
      ar = 0.05; ag = 0.047; ab = 0.044;                       /* 黒っぽい砂浜 */
    } else {
      /* 植物の多さ：高さ・傾き・場所 */
      var volc = 1 - sstep(4300, 5600, r);
      var treeLine = 640 + 220 * (big - 0.5) + 160 * (fbm(th * 6 + 2, r * 0.001, 3) - 0.5);
      var veg = 1 - sstep(treeLine - 160, treeLine + 120, h) * volc;
      veg *= 1 - sstep(0.62, 1.05, slope) * 0.85;
      var old = T.oldLava(x, z);
      veg *= 1 - old * (0.55 + 0.3 * (n1 - 0.5));
      if (r < 900) veg = 0;
      /* 林（濃い緑）と草地（黄緑・茶） */
      var forest = sstep(0.38, 0.62, big + (n1 - 0.5) * 0.5 + (veg - 0.7) * 0.8) * (1 - sstep(treeLine - 260, treeLine + 40, h) * volc);
      var crown = 0.7 + 0.6 * n2;
      var fr = 0.022 * crown, fg = 0.042 * crown, fb = 0.016 * crown;
      var lightTree = sstep(0.6, 0.8, fbm(x * 0.004 + 9, z * 0.004 + 3, 3));
      fr += lightTree * 0.018; fg += lightTree * 0.022; fb += lightTree * 0.004;
      var gr = 0.085 + 0.04 * (n1 - 0.5), gg2 = 0.09 + 0.03 * (n2 - 0.5), gb = 0.035;
      var vr = gr + (fr - gr) * forest, vg = gg2 + (fg - gg2) * forest, vb = gb + (fb - gb) * forest;
      /* 岩（山の上の方）：赤茶・灰・明るいがれ */
      var streak = fbm(th * 55 + 1.3, r * 0.0016, 3);
      var rr = 0.085, rg = 0.076, rb = 0.068;
      var red = sstep(0.45, 0.7, fbm(th * 9 + 4, r * 0.0012 + 2, 3));
      rr += red * 0.022; rg += red * 0.008;
      var light = sstep(0.4, 0.75, streak) * 0.5 + sstep(0.65, 0.9, n1) * 0.3;
      rr += light * 0.05; rg += light * 0.045; rb += light * 0.04;
      var dark = sstep(0.55, 0.3, streak) * 0.35;
      rr *= 1 - dark; rg *= 1 - dark; rb *= 1 - dark;
      /* 昔の溶岩：黒っぽい */
      if (old > 0) {
        var ok = old * (0.7 + 0.3 * n2);
        rr += (0.045 - rr) * ok; rg += (0.043 - rg) * ok; rb += (0.042 - rb) * ok;
      }
      /* 火口の中：硫黄の黄白色のしみ */
      if (r < T.RC + 60) {
        var sul = sstep(0.62, 0.8, fbm(x * 0.02 + 3, z * 0.02 + 8, 3)) * (1 - sstep(T.RC - 30, T.RC + 50, r));
        rr = U.lerp(rr * 0.8, 0.32, sul); rg = U.lerp(rg * 0.8, 0.28, sul); rb = U.lerp(rb * 0.8, 0.12, sul);
      }
      ar = rr + (vr - rr) * veg; ag = rg + (vg - rg) * veg; ab = rb + (vb - rb) * veg;
      /* 波打ちぎわの近く：岩の浜 */
      var bz = 1 - sstep(0.6, 5, h);
      ar += (0.055 - ar) * bz; ag += (0.05 - ag) * bz; ab += (0.046 - ab) * bz;
    }
    SF.ar = ar; SF.ag = ag; SF.ab = ab;
    return SF;
  }
  VO.surface = surface;

  var LC = [0, 0, 0];
  function lightLand(V, S, x, z) {
    var L = V.L;
    var ndl = S.nx * L[0] + S.ny * L[1] + S.nz * L[2];
    if (ndl < 0) ndl = 0;
    var sh = ndl > 0 ? shadowAt(V, x, z) : 0;
    ndl *= sh;
    var up = 0.5 + 0.5 * S.ny, ao = S.ao;
    var r = V.sun[0] * ndl + V.amb[0] * up * ao + V.gnd[0] * (1 - up);
    var gg = V.sun[1] * ndl + V.amb[1] * up * ao + V.gnd[1] * (1 - up);
    var b = V.sun[2] * ndl + V.amb[2] * up * ao + V.gnd[2] * (1 - up);
    LC[0] = S.ar * r; LC[1] = S.ag * gg; LC[2] = S.ab * b;
    return LC;
  }
  VO.lightLand = lightLand;

  /* 大気（遠いほど空の色にかすむ） */
  var HZ = {};
  function hazeCol(V, dx) {
    var s = sky(V, dx, 0.035, 1, false);
    return [s[0] * V.fogMul, s[1] * V.fogMul, s[2] * V.fogMul];
  }

  /* ---------- 列のマーチング ---------- */
  var colZ, colM;
  function marchColumn(c, bh, fb, hYb, cxb, maxH) {
    var dx = (c + 0.5 - cxb) / fb;
    var cx = cam.x, cz = cam.z, ch = cam.h;
    var dep = (bh - hYb) / fb;
    var Z = dep > 0 ? Math.max(40, ch / dep * 0.8) : 40;
    var yb = bh, syP = 1e9, ZP = Z, mTop = 1e9, mBot = -1;
    for (var r = 0; r < bh; r++) { colZ[r] = 0; colM[r] = 0; }
    while (Z < ZFAR) {
      var h = T.h(cx + dx * Z, cz + Z);
      var hs = h > 0 ? h : 0;
      var sy = hYb - fb * (hs - ch) / Z;
      if (sy < yb) {
        var top = sy < 0 ? 0 : Math.ceil(sy);
        for (var rr = yb - 1; rr >= top; rr--) {
          var t = (syP - rr) / (syP - sy); if (t < 0) t = 0; else if (t > 1) t = 1;
          colZ[rr] = ZP + (Z - ZP) * t;
        }
        yb = top;
        if (yb <= 0) break;
      }
      if (h > 0.5) {
        var ws = hYb + fb * ch / Z, wl = hYb + fb * (h + ch) / Z;
        var a = Math.ceil(ws), b = Math.min(bh - 1, Math.floor(wl));
        if (b >= a) {
          var e1 = Math.min(b, mTop - 1), k;
          for (k = a; k <= e1; k++) colM[k] = Z;
          for (k = Math.max(a, mBot + 1); k <= b; k++) colM[k] = Z;
          if (a < mTop) mTop = a; if (b > mBot) mBot = b;
        }
      }
      syP = sy; ZP = Z;
      if (yb < hYb - 2 && hYb - fb * (maxH - ch) / Z > yb) break;
      Z += Z * 0.0024 + 0.8;
    }
    return yb;
  }

  VO._march = function (c, bh, fb, hYb, cxb) { colZ = new Float32Array(bh); colM = new Float32Array(bh); marchColumn(c, bh, fb, hYb, cxb, 1560); return { Z: colZ, M: colM }; };
  /* ---------- 背景を作る仕事 ---------- */
  var BG = VO.bg = { cv: {}, ready: {}, progress: 0, busy: false };
  var job = null;

  /* first：先に作る時間帯（画面を回したときは、いまの時間帯から） */
  BG.start = function (W, H, q, first) {
    cam.setup(W, H);
    var bw = Math.round(W * q), bh = Math.round(H * q);
    first = first && first.length ? first : ['day'];
    var rest = VNAMES.filter(function (n) { return first.indexOf(n) < 0; });
    job = { W: W, H: H, q: q, bw: bw, bh: bh, fb: cam.f * q, hYb: cam.hY * q, cxb: cam.cx * q, col: 0, pass: 0,
      lists: [first.slice(), rest], imgs: {}, hz: {} };
    BG.first = first.slice();
    job.colZ = new Float32Array(bh); job.colM = new Float32Array(bh);
    for (var i = 0; i < VNAMES.length; i++) {
      var V = VARS[VNAMES[i]];
      if (!V.sh && V.L[1] < 0.9 && VNAMES[i] !== 'night') buildShadow(V);
    }
    BG.ready = {}; BG.busy = true; BG.progress = 0;
  };
  BG.size = function () { return job ? { bw: job.bw, bh: job.bh } : null; };

  function beginPass(J) {
    var list = J.lists[J.pass];
    for (var i = 0; i < list.length; i++) {
      var cv = BG.cv[list[i]];
      if (!cv || cv.width !== J.bw || cv.height !== J.bh) { cv = BG.cv[list[i]] = U.makeCanvas(J.bw, J.bh); }
      J.imgs[list[i]] = new ImageData(J.bw, J.bh);
    }
  }

  BG.step = function (budgetMs) {
    var J = job; if (!J) return 1;
    var t0 = performance.now();
    colZ = J.colZ; colM = J.colM;
    if (J.col === 0 && !J.imgs[J.lists[J.pass][0]]) beginPass(J);
    var list = J.lists[J.pass], Vs = [], ims = [], i;
    for (i = 0; i < list.length; i++) { Vs.push(VARS[list[i]]); ims.push(J.imgs[list[i]].data); }
    var bw = J.bw, bh = J.bh, fb = J.fb, hYb = J.hYb, cxb = J.cxb, nv = Vs.length;
    var tone = U.tone, LK = U.LUTK, LN = U.LUTN;
    var hz = [], v0;
    while (J.col < bw) {
      var c = J.col++;
      var dx = (c + 0.5 - cxb) / fb;
      var ybTop = marchColumn(c, bh, fb, hYb, cxb, 1560);
      for (i = 0; i < nv; i++) hz[i] = hazeCol(Vs[i], dx);
      /* 行ごとの種類（0 空・1 陸・2 海）と、海に映るものの色（波なし） */
      if (!J.wt || J.wt.length !== bh) { J.wt = new Uint8Array(bh); J.refl = [new Float32Array(bh * 3), new Float32Array(bh * 3), new Float32Array(bh * 3)]; J.tmp = new Float32Array(bh * 3); }
      var wt = J.wt, refl = J.refl;
      for (var r0 = 0; r0 < bh; r0++) {
        if (colZ[r0] === 0) { wt[r0] = 0; continue; }
        var hh0 = T.h(cam.x + dx * colZ[r0], cam.z + colZ[r0]);
        wt[r0] = hh0 <= 0 ? 2 : 1;
        if (wt[r0] === 2) {
          var mZ0 = colM[r0], S0 = null;
          if (mZ0 > 0) S0 = surface(cam.x + dx * mZ0, cam.z + mZ0, mZ0, false);
          for (v0 = 0; v0 < nv; v0++) {
            var Vv = Vs[v0], q3 = r0 * 3, RA = refl[v0];
            if (mZ0 > 0) {
              var lc0 = lightLand(Vv, S0, cam.x + dx * mZ0, cam.z + mZ0);
              var e0 = Math.exp(-mZ0 * Vv.fogK);
              RA[q3] = lc0[0] * e0 + hz[v0][0] * (1 - e0); RA[q3 + 1] = lc0[1] * e0 + hz[v0][1] * (1 - e0); RA[q3 + 2] = lc0[2] * e0 + hz[v0][2] * (1 - e0);
            } else {
              var ely0 = (r0 + 0.5 - hYb) / fb, sk0 = sky(Vv, dx, ely0 < 0.004 ? 0.004 : ely0, 1, true);
              RA[q3] = sk0[0]; RA[q3 + 1] = sk0[1]; RA[q3 + 2] = sk0[2];
            }
          }
        }
      }
      /* 縦に少しぼかす（さざ波でにじむ） */
      for (v0 = 0; v0 < nv; v0++) blurRefl(refl[v0], J.tmp, wt, bh);
      for (var r = 0; r < bh; r++) {
        var o = (r * bw + c) * 4, Z = colZ[r];
        var dy = (hYb - (r + 0.5)) / fb;
        var v, out, cr, cg, cb;
        if (Z === 0) {
          /* 空 */
          for (v = 0; v < nv; v++) {
            out = sky(Vs[v], dx, dy, 1, true);
            cr = out[0]; cg = out[1]; cb = out[2];
            if (Vs[v].stars) {
              var st = starAt(c / J.q, r / J.q, dy);
              cr += st * Vs[v].stars; cg += st * Vs[v].stars; cb += st * Vs[v].stars * 1.05;
              var mo = moonAt(dx, dy); cr += mo * 1.1 * Vs[v].stars; cg += mo * 1.08 * Vs[v].stars; cb += mo * 0.95 * Vs[v].stars;
            }
            writePx(ims[v], o, cr * Vs[v].exp, cg * Vs[v].exp, cb * Vs[v].exp, tone, LK, LN);
          }
          continue;
        }
        var x = cam.x + dx * Z, z = cam.z + Z;
        if (wt[r] === 2) {
          /* 海 */
          var Zw = (r + 0.5 - hYb) > 0.01 ? fb * cam.h / (r + 0.5 - hYb) : Z;
          x = cam.x + dx * Zw; z = cam.z + Zw;
          var depth = -T.h(x, z);
          /* 波の傾き（横に長い波）。風の当たり方で波立つ所とないだ所がある */
          var calm = sstep(0.35, 0.7, fbm(x * 0.0012 + 3, z * 0.003 + 1, 3));
          var ws = 1 / 26, s1 = vn(x * ws * 0.45, z * ws * 1.6), s2 = vn(x * ws * 0.45, (z + 7) * ws * 1.6);
          var s3 = vn(x * 0.11 + 3, z * 0.3 + 1);
          var slope = ((s2 - s1) * 0.07 + (s3 - 0.5) * 0.012) * (0.35 + 0.9 * calm);
          var grazing = cam.h / Zw;
          /* 反射の行：波で上下にゆらす */
          var off = slope * fb * 2.0;
          var rw = Math.round(r + off);
          if (rw >= bh) rw = bh - 1;
          if (rw < 0) rw = 0;
          if (wt[rw] !== 2) rw = r;
          var ely = -(rw + 0.5 - hYb) / fb;   /* 反射の方向（上向きの傾き） */
          var cosi = U.clamp(grazing * 0.9 + Math.abs(slope) * 0.6 + 0.02, 0, 1);
          var F = 0.02 + 0.98 * Math.pow(1 - cosi, 5);
          var foam = 0, shallow = 1 - sstep(0.5, 9, depth);
          if (depth < 2.2) {
            var fz = fbm(x * 0.02 + z * 0.004, z * 0.09, 3);
            foam = sstep(2.2, 0.3, depth) * sstep(0.4, 0.75, fz) * 0.85;
          }
          for (v = 0; v < nv; v++) {
            var V = Vs[v], RB = refl[v], q = rw * 3, rc0 = RB[q], rc1 = RB[q + 1], rc2 = RB[q + 2];
            var up = V.amb, sun = V.sun;
            var wr = V.water[0] * (up[0] * 2 + sun[0] * 0.25), wg = V.water[1] * (up[1] * 2 + sun[1] * 0.25), wb = V.water[2] * (up[2] * 2 + sun[2] * 0.25);
            /* 浅いところは緑がかる */
            wr += shallow * 0.012 * (up[0] + sun[0] * 0.3); wg += shallow * 0.03 * (up[1] + sun[1] * 0.3); wb += shallow * 0.026 * (up[2] + sun[2] * 0.3);
            cr = wr * (1 - F) + rc0 * F; cg = wg * (1 - F) + rc1 * F; cb = wb * (1 - F) + rc2 * F;
            /* 太陽のきらめき */
            var L = V.L;
            if (L[2] > 0 && V.sun[0] > 0.5) {
              var rx = dx, ry = -ely + slope * 0.9, rz = 1;
              var rl = Math.sqrt(rx * rx + ry * ry + rz * rz);
              var sp = (rx * L[0] + ry * L[1] + rz * L[2]) / rl;
              if (sp > 0.9) { var gl = Math.pow(sp, 260) * 3.0; cr += sun[0] * gl; cg += sun[1] * gl; cb += sun[2] * gl; }
            }
            if (foam > 0) {
              var fl = (up[0] + up[1] + up[2]) * 0.18 + (sun[0] + sun[1] + sun[2]) * 0.1;
              cr += (fl * 1.0 - cr) * foam; cg += (fl * 1.02 - cg) * foam; cb += (fl * 1.05 - cb) * foam;
            }
            var ext = Math.exp(-Zw * V.fogK);
            cr = cr * ext + hz[v][0] * (1 - ext); cg = cg * ext + hz[v][1] * (1 - ext); cb = cb * ext + hz[v][2] * (1 - ext);
            writePx(ims[v], o, cr * V.exp, cg * V.exp, cb * V.exp, tone, LK, LN);
          }
          continue;
        }
        /* 陸 */
        var S = surface(x, z, Z, true);
        for (v = 0; v < nv; v++) {
          var V2 = Vs[v];
          var lc2 = lightLand(V2, S, x, z);
          var ex = Math.exp(-Z * V2.fogK);
          cr = lc2[0] * ex + hz[v][0] * (1 - ex); cg = lc2[1] * ex + hz[v][1] * (1 - ex); cb = lc2[2] * ex + hz[v][2] * (1 - ex);
          writePx(ims[v], o, cr * V2.exp, cg * V2.exp, cb * V2.exp, tone, LK, LN);
        }
      }
      if ((c & 7) === 7 && performance.now() - t0 > budgetMs) break;
    }
    if (J.col >= bw) {
      for (i = 0; i < list.length; i++) {
        BG.cv[list[i]].getContext('2d').putImageData(J.imgs[list[i]], 0, 0);
        J.imgs[list[i]] = null;
        BG.ready[list[i]] = true;
      }
      J.pass++; J.col = 0;
      if (J.pass >= J.lists.length) { BG.busy = false; job = null; BG.progress = 1; return 1; }
    }
    BG.progress = (J.pass + J.col / bw) / J.lists.length;
    return BG.progress;
  };

  function blurRefl(A, tmp, wt, bh) {
    for (var pass = 0; pass < 2; pass++) {
      for (var r = 0; r < bh; r++) {
        var q = r * 3;
        if (wt[r] !== 2) { tmp[q] = A[q]; tmp[q + 1] = A[q + 1]; tmp[q + 2] = A[q + 2]; continue; }
        var a = (r > 0 && wt[r - 1] === 2) ? q - 3 : q, b = (r < bh - 1 && wt[r + 1] === 2) ? q + 3 : q;
        tmp[q] = A[a] * 0.25 + A[q] * 0.5 + A[b] * 0.25;
        tmp[q + 1] = A[a + 1] * 0.25 + A[q + 1] * 0.5 + A[b + 1] * 0.25;
        tmp[q + 2] = A[a + 2] * 0.25 + A[q + 2] * 0.5 + A[b + 2] * 0.25;
      }
      for (var k = 0; k < bh * 3; k++) A[k] = tmp[k];
    }
  }

  function writePx(d, o, r, gg, b, tone, LK, LN) {
    var i0 = (r * LK) | 0, i1 = (gg * LK) | 0, i2 = (b * LK) | 0;
    d[o] = tone[i0 > LN ? LN : i0 < 0 ? 0 : i0];
    d[o + 1] = tone[i1 > LN ? LN : i1 < 0 ? 0 : i1];
    d[o + 2] = tone[i2 > LN ? LN : i2 < 0 ? 0 : i2];
    d[o + 3] = 255;
  }
  VO.writePx = writePx;

  /* 星（画面の CSS 座標の格子ごと） */
  function starAt(x, y, dy) {
    var cx = Math.floor(x / 3), cy = Math.floor(y / 3);
    var h = U.hash2(cx, cy);
    if (h < 0.986) return 0;
    var b = (h - 0.986) / 0.014;
    var fx = x / 3 - cx - 0.5, fy = y / 3 - cy - 0.5;
    var d2 = fx * fx + fy * fy;
    var tw = Math.exp(-d2 * 20);
    return b * b * tw * 0.55 * U.sat(dy * 8);
  }
  var MOON = nrm(0.34, 0.26, 1);
  function moonAt(dx, dy) {
    var l = Math.sqrt(dx * dx + dy * dy + 1), c = (dx * MOON[0] + dy * MOON[1] + MOON[2]) / l;
    var a = Math.acos(Math.min(1, c));
    var R = 0.0075;
    var disc = a < R ? 1.6 : 0;
    if (disc) {
      /* 欠けた月（右側が明るい） */
      var ox = (dx / l - MOON[0]) / R, oy = (dy / l - MOON[1]) / R;
      var sx = ox + 0.55, sy = oy;
      if (sx * sx + sy * sy < 0.9) disc = 0.05;
      disc *= 0.9 + 0.1 * vn(ox * 3 + 5, oy * 3);
    }
    var halo = Math.exp(-a / 0.03) * 0.06 + Math.exp(-a / 0.12) * 0.02;
    return disc + halo;
  }

  /* ---------- 低解像度の対応表（溶岩・タッチ用） ---------- */
  var PK = VO.pick = { ready: false };
  PK.build = function (W, H, scale) {
    cam.setup(W, H);
    var pw = Math.round(W * scale), ph = Math.round(H * scale);
    var fb = cam.f * scale, hYb = cam.hY * scale, cxb = cam.cx * scale;
    PK.w = pw; PK.h = ph; PK.scale = scale;
    var n = pw * ph;
    PK.wx = new Float32Array(n); PK.wz = new Float32Array(n); PK.wy = new Float32Array(n);
    PK.Z = new Float32Array(n); PK.type = new Uint8Array(n); PK.msrc = new Int32Array(n);
    colZ = new Float32Array(ph); colM = new Float32Array(ph);
    for (var c = 0; c < pw; c++) {
      var dx = (c + 0.5 - cxb) / fb;
      marchColumn(c, ph, fb, hYb, cxb, 1560);
      for (var r = 0; r < ph; r++) {
        var i = r * pw + c, Z = colZ[r];
        PK.msrc[i] = -1;
        if (Z === 0) { PK.type[i] = 0; continue; }
        var x = cam.x + dx * Z, z = cam.z + Z, h = T.h(x, z);
        if (h <= 0) {
          var Zw = (r + 0.5 - hYb) > 0.01 ? fb * cam.h / (r + 0.5 - hYb) : Z;
          x = cam.x + dx * Zw; z = cam.z + Zw; Z = Zw; h = 0; PK.type[i] = 2;
          var mZ = colM[r];
          if (mZ > 0) {
            var mh = T.h(cam.x + dx * mZ, cam.z + mZ);
            var rr = Math.round(hYb - fb * (mh - cam.h) / mZ - 0.5);
            if (rr >= 0 && rr < ph) PK.msrc[i] = rr * pw + c;
          }
        } else PK.type[i] = 1;
        PK.wx[i] = x; PK.wz[i] = z; PK.wy[i] = h; PK.Z[i] = Z;
      }
    }
    PK.ready = true;
  };
  /* 画面の点 → 世界の点（CSS px） */
  PK.at = function (sx, sy) {
    if (!PK.ready) return null;
    var c = Math.round(sx * PK.scale), r = Math.round(sy * PK.scale);
    if (c < 0 || r < 0 || c >= PK.w || r >= PK.h) return null;
    var i = r * PK.w + c;
    return { type: PK.type[i], x: PK.wx[i], y: PK.wy[i], z: PK.wz[i], Z: PK.Z[i] };
  };
})(window);
