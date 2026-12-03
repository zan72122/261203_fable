/* 氷山が生まれる — 世界のかたち（氷河の先端・崩れる塊）と、氷・岩・雪の色の計算 */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, L = IB.light.L;

  var S = IB.S = {
    ZC: 240,          /* 氷河の崖の基準の奥行き（m） */
    DFAR: 7000,       /* 遠くの山の層 */
    blocks: []
  };

  /* ---------- 崖の前面（平面図の線）と高さ ---------- */
  S.zFront = function (x) {
    var z = S.ZC + 5 * N.fbm1(x / 45, 2, 3) + 2.5 * N.n1(x / 13, 4);
    if (x > 55) { var d = x - 55; z += d * 1.55 + d * d * 0.0009; }
    if (x < -150) z -= (-150 - x) * 0.25;
    /* 塊のすぐ右は前に崩れた跡（くぼみ） */
    z += 11 * U.sstep(18, 26, x) * (1 - U.sstep(52, 64, x));
    return z;
  };
  S.dzFront = function (x) { return (S.zFront(x + 0.5) - S.zFront(x - 0.5)); };

  /* ---------- 縦に並ぶ氷の柱（セラック） ---------- */
  var COLS = [], CI = null, CX0 = -460, CX1 = 460, CRES = 10;
  (function () {
    var r = U.rng(2512), x = CX0, k = 0;
    while (x < CX1) {
      var w = 4 + 20 * Math.pow(r(), 1.7);
      var kind = r();
      COLS.push({
        x0: x, x1: x + w, w: w, k: k,
        d: (r() - 0.5) * 6.0,                 /* 前後の出っぱり (m) */
        th: (r() - 0.5) * 1.3,                /* 向きの傾き */
        top: (r() - 0.5) * 9 + (r() < 0.2 ? 6 : 0),
        peak: 0.15 + 0.7 * r(), sl: kind < 0.35 ? 0.15 + 0.3 * r() : 0.5 + 1.2 * r(),
        blue: Math.pow(r(), 2.4) * 0.9,       /* 新しい面ほど青い */
        brk: 8 + r() * 40, brkD: (r() - 0.45) * 4.0, brkA: (r() - 0.5) * 0.5, /* 途中の段差（ななめ） */
        gap: 0.2 + r() * 0.8, ph: r() * 100, sub: 2 + Math.floor(r() * 4)
      });
      x += w; k++;
    }
    CI = new Int16Array(((CX1 - CX0) * CRES) | 0);
    var j = 0;
    for (var i = 0; i < CI.length; i++) {
      var xx = CX0 + i / CRES;
      while (j < COLS.length - 1 && COLS[j].x1 <= xx) j++;
      CI[i] = j;
    }
  })();
  S.COLS = COLS;
  function colAt(x) {
    var i = ((x - CX0) * CRES) | 0;
    if (i < 0) i = 0; else if (i >= CI.length) i = CI.length - 1;
    return COLS[CI[i]];
  }
  S.colAt = colAt;
  S.topY = function (x) {
    var base = 52 + 4 * N.fbm1(x / 70, 3, 7);
    var c = colAt(x), t = (x - c.x0) / c.w;
    /* 柱の頭：とがったもの、ななめのもの、平らなもの */
    var y = base + c.top - Math.abs(t - c.peak) * c.sl * c.w * 0.5;
    y += 1.4 * N.n1(x / 1.7, 12) + 0.6 * N.n1(x / 0.6, 15) + 2.2 * N.n1(x / 5, 16);
    if (x > 55) y *= 1 - 0.72 * U.sstep(55, 420, x);
    if (x < -160) y += (-160 - x) * 0.05;
    return y;
  };

  /* ---------- 崩れる塊（3Dの箱） ---------- */
  /* x0..x1 の幅、z0（前面）..z1（背面）、高さ H（水面から）、水面下 D */
  function Block(id, x0, x1, z0, z1, H, D, seed) {
    this.id = id; this.x0 = x0; this.x1 = x1; this.z0 = z0; this.z1 = z1; this.H = H; this.D = D; this.seed = seed;
    this.w = x1 - x0; this.t = z1 - z0;
    this.state = 'rest';
  }
  /* 塊の前面の上のふち（u は左端からの m） */
  Block.prototype.topAt = function (u) {
    var x = this.x0 + u;
    var a = N.n1(x / 5.5 + this.seed, 21), b = N.n1(x / 2.1 + this.seed, 22);
    var y = this.H - 4.5 + 4.5 * Math.pow(1 - Math.abs(a), 2.5) - 1.6 * Math.abs(b);
    /* 真ん中より少し左に高い塔 */
    var c = (u / this.w - 0.38) / 0.16;
    y += 7 * Math.exp(-c * c);
    /* 両端は少し低い */
    y -= 5 * (1 - U.sstep(0, 6, u)) + 3 * (1 - U.sstep(0, 5, this.w - u));
    return y;
  };
  S.Block = Block;
  S.makeBlocks = function () {
    S.blocks = [
      new Block(0, -36, 20, 232, 252, 63, 18, 0.0)
    ];
  };
  S.makeBlocks();
  /* 点 x が塊の範囲か（背景は塊の後ろの「割れたあと」を描く） */
  S.blockAt = function (x) {
    for (var i = 0; i < S.blocks.length; i++) { var b = S.blocks[i]; if (x >= b.x0 && x <= b.x1) return b; }
    return null;
  };

  /* ---------- 色の計算（0..255 の値を out に） ---------- */
  var SUN = [255, 238, 216], SKYA = [148, 178, 214];
  /* 光の計算：アルベド a*, 法線 m*, 日なた sunv(0..1), 青さ blue → out */
  function light(ar, ag, ab, mx, my, mz, sunv, blue, occ, out) {
    var diff = mx * L.x + my * L.y + mz * L.z; if (diff < 0) diff = 0;
    var sun = diff * sunv;
    var sky = (0.6 + 0.2 * my) * occ;
    var r = ar / 255 * (SUN[0] * sun * 1.02 + SKYA[0] * sky);
    var gg = ag / 255 * (SUN[1] * sun * 1.02 + SKYA[1] * sky);
    var b = ab / 255 * (SUN[2] * sun * 1.02 + SKYA[2] * sky);
    /* 日かげの氷は中を通った光で青く光る */
    var gl = (1 - U.sat(sun * 1.6)) * (0.3 + 0.7 * blue) * occ;
    r += -16 * gl; gg += 22 * gl; b += 50 * gl;
    out[0] = r; out[1] = gg; out[2] = b;
  }

  /* 柱の中の縦の区切り（ななめの段）。j 段目の性質をハッシュで決める */
  function blk(c, j, o) {
    var h = c.k * 7.31 + j * 3.77;
    o.yaw = c.th * 0.45 + (N.hash(h) - 0.5) * 0.6;
    o.pit = (N.hash(h + 1.3) - 0.5) * 0.4;
    o.dep = c.d + (N.hash(h + 2.9) - 0.5) * 3.2;
    var fb = N.hash(h + 4.1);
    o.blue = c.blue * 0.3 + 0.1 * N.hash(h + 6.7) + (fb < 0.16 ? 0.12 : 0);
    return o;
  }
  var B0 = {}, B1 = {}, BP = {};
  function brkY1(c, u) { return c.brk + c.brkA * (u - c.x0) + 1.3 * N.n1(u / 3.1 + c.ph, 17) + 0.5 * N.n1(u / 1.1, 18); }
  function brkY2(c, u) { return brkY1(c, u) + 12 + 14 * N.hash(c.k * 1.7) + 1.2 * N.n1(u / 2.7 + c.ph, 19); }
  function blockIndex(c, u, Y) {
    var y1 = brkY1(c, u), y2 = brkY2(c, u);
    return (Y > y1 ? 1 : 0) + (Y > y2 ? 1 : 0);
  }

  /* 氷の崖の面。u: 面にそった横の位置(m), Y: 高さ(m), nx,nz: 面の向き（水平）, fresh: 新しい割れ目らしさ */
  S.shadeIce = function (u, Y, nx, nz, fresh, out) {
    /* 柱のさかいめ：ゆっくり傾き、細かくぎざぎざ */
    var lean = 0.12 * N.n1(u / 90, 5);
    var uw = u - lean * (Y - 25) + 0.45 * N.n1(Y / 7 + u * 0.02, 6) + 0.25 * N.n1(Y / 1.9, 7);
    var c = colAt(uw);
    var lx = uw - c.x0, rx = c.x1 - uw;
    var j = blockIndex(c, uw, Y);
    blk(c, j, B0);
    var prev = COLS[c.k > 0 ? c.k - 1 : 0];
    blk(prev, blockIndex(prev, prev.x1 - 0.1, Y), BP);
    /* 面の向き：段ごとの向き＋ふちの丸み＋細かい凹凸 */
    var round = 0;
    if (lx < 1.1) { var q = 1 - lx / 1.1; round = -q * q * 1.3; }
    else if (rx < 1.1) { var q2 = 1 - rx / 1.1; round = q2 * q2 * 1.3; }
    /* 小さな割れ面（ファセット）となめらかなうねり */
    var cf = N.cell(u / 3.4 + 0.4 * N.n2(u / 7, Y / 7), Y / 4.6);
    var fw = U.sstep(0, 0.22, cf.f2 - cf.f1);
    var fy = (U.lerp((N.hash(cf.id) + N.hash(cf.id2)) * 0.5, N.hash(cf.id), fw) - 0.5) * 0.26;
    var fp = (U.lerp((N.hash(cf.id + 9.1) + N.hash(cf.id2 + 9.1)) * 0.5, N.hash(cf.id + 9.1), fw) - 0.5) * 0.2;
    var und = N.n2(u / 5.5 + 11, Y / 7) * 0.32;
    var fine = N.n2(u * 0.9, Y / 3.4) * 0.12 + N.n2(u * 2.6, Y / 1.6) * 0.06;
    /* 柱の面は高さによってふくらんだりへこんだりする（板のように平らに見えないように） */
    var bulge = 0.28 * N.n2(c.k * 3.17 + 0.5, Y / 10) + 0.12 * N.n2(c.k * 1.9 + 7, Y / 3.5);
    var ang = B0.yaw + round + fine + fy + und + bulge;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var tgx = -nz, tgz = nx;
    var mx = nx * ca + tgx * sa, mz = nz * ca + tgz * sa;
    var my = B0.pit + fp + 0.22 * N.n2(u / 6 + 3, Y / 5.5) + 0.1 * N.n2(u / 1.8 + 3, Y / 2.6);
    /* 段のさかいめ：上の段が出ていれば下に影、引っこんでいれば上向きの小さな棚 */
    var sunv = 1, occ = 1;
    if (j > 0) {
      var yb = (j === 1 ? brkY1(c, uw) : brkY2(c, uw));
      var dyb = Y - yb;
      blk(c, j - 1, B1);
      var dd = B0.dep - B1.dep;
      if (dd < 0 && dyb < 0.7) { my += 0.9; }
      if (dyb < 1.2) occ *= 0.85 + 0.15 * U.sat(dyb / 1.2);
    }
    if (j < 2) {
      blk(c, j + 1, B1);
      var ybU = (j === 0 ? brkY1(c, uw) : brkY2(c, uw));
      var ov = B1.dep - B0.dep;
      if (ov > 0 && ybU - Y < ov * 0.5) sunv = 0;
    }
    var ml = Math.sqrt(mx * mx + my * my + mz * mz); mx /= ml; my /= ml; mz /= ml;
    /* となりの柱の落とす影（太陽は左から） */
    var shw = (BP.dep - B0.dep) * 0.85;
    if (shw > 0 && lx < shw) sunv = 0;
    /* 柱のすきま（上ほど広い深い割れ目）。すきまのないさかいめもある */
    var gw = c.gap * (0.25 + U.sat(Y / 45)) * (N.hash(c.k * 2.3) < 0.3 ? 0 : 1);
    var gapv = gw > 0 ? 1 - U.sstep(0, gw, lx) : 0;
    occ *= 1 - 0.7 * gapv;
    /* 色：白っぽい氷。新しい段だけ青い */
    /* 青い氷の部分は段や柱の形にそろわない、ふぞろいなまだら */
    var bp = N.fbm(u / 17 + 0.1 * Y / 9, Y / 19 + 4.2, 3) + 0.08 * N.n2(u / 4, Y / 5);
    var blue = U.sat(B0.blue + fresh * 0.5 + 0.12 * N.fbm(u / 9 + 3.1, Y / 12, 2) + 0.45 * U.sstep(0.12, 0.5, bp));
    blue *= 0.7 + 0.3 * U.sstep(0, 25, Y);
    var streak = N.n2(u * 1.4, Y / 16) * 0.5 + 0.5;
    var ar = U.lerp(238, 120, blue) - 8 * streak, ag = U.lerp(241, 186, blue) - 5 * streak, ab = U.lerp(244, 226, blue) - 2 * streak;
    /* 層（ほこりの線）と根元の泥まじりの氷 */
    var lay = Math.sin((Y * 0.62 + u * 0.04 + 2.5 * N.n2(u / 50, Y / 40)) * 1.9);
    var layer = U.sstep(0.9, 0.99, lay) * 0.12 * U.sstep(-0.2, 0.4, N.n2(u / 30, Y / 20));
    var dirt = U.sstep(13, 2.5, Y + 3 * N.n1(u / 11, 10)) * U.sat(0.3 + 0.7 * N.fbm(u / 8, Y / 1.6, 3));
    var dk = layer + dirt * 0.5;
    ar = U.lerp(ar, 118, dk); ag = U.lerp(ag, 116, dk); ab = U.lerp(ab, 112, dk);
    light(ar, ag, ab, mx, my, mz, sunv, blue, occ, out);
    /* すきまの奥は深い青 */
    if (gapv > 0) {
      var gv = gapv * 0.8;
      out[0] = U.lerp(out[0], 34, gv); out[1] = U.lerp(out[1], 86, gv); out[2] = U.lerp(out[2], 134, gv);
    }
    var gr = 1 + 0.04 * N.n2(u * 2.3, Y * 1.7);
    out[0] *= gr; out[1] *= gr; out[2] *= gr;
    return out;
  };

  /* 割れたばかりの面（塊が抜けたあと・塊の背面）：なめらかで深い青 */
  S.shadeScar = function (u, Y, nx, nz, out) {
    var w1 = N.fbm(u / 14, Y / 12, 3), w2 = N.ridge(u / 9 + 2, Y / 7, 3);
    var ang = w1 * 1.3 + (w2 - 0.5) * 0.5;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var tgx = -nz, tgz = nx;
    var mx = nx * ca + tgx * sa, mz = nz * ca + tgz * sa, my = 0.3 * N.n2(u / 10 + 5, Y / 8);
    var ml = Math.sqrt(mx * mx + my * my + mz * mz); mx /= ml; my /= ml; mz /= ml;
    var white = U.sstep(0.25, 0.6, N.fbm(u / 6, Y / 2.2, 3)) * 0.35;
    var ar = U.lerp(70, 220, white), ag = U.lerp(170, 235, white), ab = U.lerp(232, 245, white);
    light(ar, ag, ab, mx, my, mz, 0.7, 1, 1, out);
    var ridgeL = U.sstep(0.82, 0.97, w2) * 0.25;
    out[0] = U.lerp(out[0], 200, ridgeL); out[1] = U.lerp(out[1], 232, ridgeL); out[2] = U.lerp(out[2], 250, ridgeL);
    var dirt = U.sstep(9, 2, Y) * 0.3;
    out[0] = U.lerp(out[0], 70, dirt); out[1] = U.lerp(out[1], 96, dirt); out[2] = U.lerp(out[2], 118, dirt);
    return out;
  };

  /* 崖の1点（てっぺんの雪のふち・水ぎわのえぐれ・かすみ込み） */
  S.cliffPixel = function (xw, Y, top, nx, nz, fresh, scar, zf, out) {
    if (scar) S.shadeScar(xw, Y, nx, nz, out);
    else S.shadeIce(xw, Y, nx, nz, fresh, out);
    var dt = top - Y;
    if (dt < 0.9) { var sn = U.sstep(0.9, 0.2, dt) * (0.5 + 0.5 * N.n1(xw / 0.9, 72)); out[0] = U.lerp(out[0], 252, sn * 0.7); out[1] = U.lerp(out[1], 250, sn * 0.7); out[2] = U.lerp(out[2], 246, sn * 0.7); }
    if (Y < 3.2) {
      var nt = U.sstep(3.2, 0.6, Y + 0.6 * N.n1(xw / 3, 71));
      out[0] = U.lerp(out[0], out[0] * 0.45, nt); out[1] = U.lerp(out[1], out[1] * 0.62, nt); out[2] = U.lerp(out[2], out[2] * 0.78, nt);
    }
    var haze = U.sat((zf - 240) / 1400) * 0.6 + 0.04;
    out[0] = U.lerp(out[0], 214, haze); out[1] = U.lerp(out[1], 220, haze); out[2] = U.lerp(out[2], 228, haze);
    return out;
  };
  S.freshAt = function (xw) { return 0.15 + 0.85 * U.sstep(16, 24, xw) * (1 - U.sstep(54, 64, xw)) + 0.25 * U.sstep(60, 200, xw); };

  /* 上の雪の面（塊が倒れると見える） */
  S.shadeSnow = function (u, w, out) {
    /* 雪の面。崖のふちと平行に走る深いクレバス（青い割れ目）とでこぼこ */
    var n = N.fbm(u / 4, w / 4, 4);
    var cr = Math.abs(N.n2(w / 6.5 + 0.9 * N.n2(u / 9, 3.3), u / 22 + 7));
    var crev = U.sstep(0.08, 0.02, cr) * U.sstep(-0.2, 0.3, N.n2(u / 14, w / 9 + 5));
    var lip = U.sstep(0.16, 0.08, cr) * (1 - crev) * 0.6;
    var v = 230 + 20 * n - 22 * lip;
    out[0] = U.lerp(v - 6, 40, crev); out[1] = U.lerp(v, 104, crev); out[2] = U.lerp(v + 6, 160, crev);
    return out;
  };

  /* 岩（フィヨルドの壁・遠くの山）。sl: 斜面の明るさ 0..1, sn: 雪 */
  S.shadeRock = function (lit, strata, out) {
    var r = 58 + 70 * lit, gg = 54 + 58 * lit, b = 54 + 48 * lit;
    r += strata * 14; gg += strata * 12; b += strata * 10;
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  };
})(window);
