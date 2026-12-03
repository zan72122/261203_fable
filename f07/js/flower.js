/* さくら まんかい — 花の3Dレンダラ (Canvas 2D へ自前で投影して描く)
   花弁1枚ずつを 3D 曲面として持ち、つぼみ(巻いた状態)〜満開(平らに開いた状態)を
   同じモデルで連続的に描く。そめいよしの: 5弁・先端に切れ込み・淡いピンク・中心が紅色。 */
(function () {
  'use strict';
  var S = window.SAKURA;

  /* 光の向き(光源への方向)。画面座標: x右, y下, z手前。左上・やや奥からの逆光ぎみの日差し */
  var LIGHT = S.v3norm([-0.5, -0.7, -0.42]);
  S.LIGHT = LIGHT;

  /* ---------- 花弁の輪郭 (u:長さ方向 0..1, w:幅方向) ---------- */
  var halfU = [], halfW = [];
  function bez(p0, p1, p2, p3, n, skipFirst) {
    for (var i = skipFirst ? 1 : 0; i <= n; i++) {
      var t = i / n, m = 1 - t;
      var a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
      halfU.push(a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0]);
      halfW.push(a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]);
    }
  }
  bez([0, 0.045], [0.16, 0.06], [0.3, 0.4], [0.62, 0.43], 9, false);
  bez([0.62, 0.43], [0.86, 0.455], [1.04, 0.33], [1.0, 0.14], 9, true);
  bez([1.0, 0.14], [0.985, 0.07], [0.94, 0.03], [0.9, 0.0], 4, true);
  var NH = halfU.length;
  var NP = NH * 2 - 1;
  var OU = new Float32Array(NP), OW = new Float32Array(NP);
  (function () {
    var q = 0, i;
    for (i = 0; i < NH; i++) { OU[q] = halfU[i]; OW[q] = halfW[i]; q++; }
    for (i = NH - 2; i >= 0; i--) { OU[q] = halfU[i]; OW[q] = -halfW[i]; q++; }
  })();
  /* 幅の表 hw(u) */
  var HW = new Float32Array(17);
  (function () {
    for (var k = 0; k <= 16; k++) {
      var u = k / 16, w = 0.045;
      for (var i = 0; i < NH - 1; i++) {
        if (halfU[i + 1] >= halfU[i] && u >= halfU[i] && u <= halfU[i + 1]) {
          var f = (u - halfU[i]) / Math.max(1e-6, halfU[i + 1] - halfU[i]);
          w = halfW[i] + (halfW[i + 1] - halfW[i]) * f; break;
        }
      }
      HW[k] = w;
    }
    HW[16] = 0.14;
  })();
  function hwAt(u) {
    var f = u * 16, i = f | 0; if (i > 15) i = 15; if (i < 0) i = 0;
    return HW[i] + (HW[i + 1] - HW[i]) * (f - i);
  }
  S.PETAL_OUTLINE = { U: OU, W: OW, N: NP };

  /* ---------- 花1輪ぶんの個体差 ---------- */
  S.makeFlowerSpec = function (rng) {
    var sp = { len: [], az: [], tipJ: [], phase: [], delay: [], wav: [], stamens: [], age: rng(), twist: rng.range(-0.2, 0.2) };
    var order = [0, 1, 2, 3, 4], i;
    for (i = 4; i > 0; i--) { var j = rng.int(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; }
    for (i = 0; i < 5; i++) {
      sp.len.push(rng.range(0.94, 1.05));
      sp.az.push(i * Math.PI * 2 / 5 + rng.range(-0.07, 0.07));
      sp.tipJ.push(rng.range(-0.16, 0.12));
      sp.phase.push(rng.range(0, 6.28));
      sp.delay.push(order[i] / 4);
      sp.wav.push(rng.range(0.012, 0.03));
    }
    for (i = 0; i < 32; i++) {
      sp.stamens.push({
        az: rng.range(0, 6.2832), xi: 0.08 + 0.78 * Math.sqrt(rng()), len: rng.range(0.33, 0.5), bend: rng.range(0.3, 0.75)
      });
    }
    return sp;
  };

  /* ---------- 作業用バッファ ---------- */
  var PX = [], PY = [];
  for (var pi = 0; pi < 5; pi++) { PX.push(new Float32Array(NP)); PY.push(new Float32Array(NP)); }
  var CL_RHO = new Float32Array(18), CL_H = new Float32Array(18), CL_SN = new Float32Array(18), CL_CS = new Float32Array(18);
  var mx = 0, my = 0, mz = 0;

  function buildCenterline(psi0, psi1, pw) {
    var rho = 0.035, h = 0, n = 16;
    for (var i = 0; i <= n + 1; i++) {
      var u = i / n, psi = psi0 + (psi1 - psi0) * Math.pow(u > 1 ? 1 : u, pw);
      CL_RHO[i] = rho; CL_H[i] = h; CL_SN[i] = Math.sin(psi); CL_CS[i] = Math.cos(psi);
      var um = (i + 0.5) / n, pm = psi0 + (psi1 - psi0) * Math.pow(um > 1 ? 1 : um, pw);
      rho += Math.sin(pm) / n; h += Math.cos(pm) / n;
    }
  }
  /* (u,w) → 画面座標。結果は mx,my,mz */
  function mapPoint(u, w, x, y, s, R, cph, sph, oc, kOpen) {
    var f = u * 16, i = f | 0; if (i > 16) i = 16; if (i < 0) i = 0;
    var fr = f - i;
    var rho = CL_RHO[i] + (CL_RHO[i + 1] - CL_RHO[i]) * fr;
    var h = CL_H[i] + (CL_H[i + 1] - CL_H[i]) * fr;
    var sn = CL_SN[i] + (CL_SN[i + 1] - CL_SN[i]) * fr;
    var cs = CL_CS[i] + (CL_CS[i + 1] - CL_CS[i]) * fr;
    var kap = (1 - oc) / (rho > 0.05 ? rho : 0.05) + oc * kOpen;
    var a = w * kap, lat, lift;
    if (a > 2.4) a = 2.4; else if (a < -2.4) a = -2.4;
    if (a < 0.001 && a > -0.001) { lat = w; lift = 0; }
    else { lat = Math.sin(a) / kap; lift = (1 - Math.cos(a)) / kap; }
    var pr = rho - lift * cs, pk = h + lift * sn;
    var X = (pr * cph - lat * sph) * s, Y = (pr * sph + lat * cph) * s, Z = pk * s;
    mx = x + R[0] * X + R[1] * Y + R[2] * Z;
    my = y + R[3] * X + R[4] * Y + R[5] * Z;
    mz = R[6] * X + R[7] * Y + R[8] * Z;
  }

  /* ---------- 色 ---------- */
  var PAL_NEAR = {
    budBase: [200, 58, 108], budTip: [238, 118, 160],
    base: [240, 134, 176], mid: [253, 208, 226], tip: [255, 238, 245],
    vein: [226, 122, 166], edge: [214, 118, 160]
  };
  var PAL_TREE = {
    budBase: [196, 60, 108], budTip: [232, 110, 152],
    base: [236, 120, 166], mid: [250, 190, 214], tip: [255, 226, 238],
    vein: [226, 122, 166], edge: [210, 110, 152]
  };
  S.PAL_NEAR = PAL_NEAR; S.PAL_TREE = PAL_TREE;

  /* ---------- 花の色 11 種 (案1: さわり方で色が変わる・まぜ色を見つける) ----------
     0〜3 はしぐさの色 (なでる/ちょん/ながおし/ぐるぐる・2本指)、4〜9 は2色のまぜ色、10 はめずらしい色。
     near: 目の前の枝用、tree: 遠くの木・苗木用 (0 は今までの色をそのまま使う) */
  function P(bb, bt, b, m, t, v, e) { return { budBase: bb, budTip: bt, base: b, mid: m, tip: t, vein: v, edge: e }; }
  function toTree(p) {
    function f(c, k) { return [c[0] * k[0], c[1] * k[1], c[2] * k[2]]; }
    var K = [0.99, 0.925, 0.955];
    return { budBase: p.budBase, budTip: p.budTip, base: f(p.base, K), mid: f(p.mid, K), tip: f(p.tip, [1, 0.955, 0.972]), vein: p.vein, edge: f(p.edge, K) };
  }
  var NEAR = [
    PAL_NEAR,
    P([206, 96, 128], [238, 170, 190], [246, 214, 224], [253, 240, 244], [255, 252, 252], [232, 176, 196], [226, 186, 200]),   /* 1 しろ */
    P([184, 40, 92], [226, 88, 140], [226, 72, 132], [240, 128, 176], [248, 178, 208], [208, 70, 128], [200, 72, 126]),          /* 2 こいピンク */
    P([190, 46, 100], [230, 100, 150], [234, 104, 158], [246, 160, 198], [252, 204, 224], [214, 96, 148], [206, 94, 144]),       /* 3 八重 */
    P([204, 80, 120], [240, 150, 180], [246, 190, 208], [253, 226, 236], [255, 244, 248], [230, 150, 180], [222, 150, 176]),     /* 4 さくらいろ (0x1) */
    P([192, 50, 100], [232, 104, 150], [234, 104, 154], [248, 168, 200], [252, 214, 230], [218, 100, 150], [208, 96, 146]),      /* 5 べにざくら (0x2) */
    P([190, 46, 100], [230, 100, 150], [238, 124, 172], [250, 182, 212], [254, 222, 236], [220, 110, 160], [210, 106, 152]),     /* 6 ぼたん色の八重 (0x3) */
    P([190, 56, 104], [236, 130, 166], [222, 80, 136], [250, 214, 226], [255, 246, 248], [220, 120, 160], [236, 150, 182]),      /* 7 うすべに (1x2) */
    P([206, 96, 128], [238, 170, 190], [244, 200, 216], [253, 234, 240], [255, 250, 251], [230, 170, 190], [224, 180, 196]),     /* 8 しろの八重 (1x3) */
    P([180, 36, 88], [222, 84, 136], [220, 64, 128], [236, 118, 170], [246, 170, 204], [204, 62, 120], [196, 64, 118]),          /* 9 こいピンクの八重 (2x3) */
    P([120, 150, 70], [170, 196, 110], [176, 196, 110], [218, 230, 166], [238, 244, 206], [150, 176, 96], [170, 188, 110])       /* 10 みどり (めずらしい色) */
  ];
  S.PALS = [];
  for (var pi2 = 0; pi2 < NEAR.length; pi2++) {
    S.PALS.push({ near: NEAR[pi2], tree: pi2 === 0 ? PAL_TREE : toTree(NEAR[pi2]), yae: pi2 === 3 || pi2 === 6 || pi2 === 8 || pi2 === 9 });
  }
  /* 2 つのしぐさの色 → まぜ色の番号 */
  S.mixColor = function (a, b) {
    if (a === b) return a;
    var lo = Math.min(a, b), hi = Math.max(a, b);
    return { '0,1': 4, '0,2': 5, '0,3': 6, '1,2': 7, '1,3': 8, '2,3': 9 }[lo + ',' + hi];
  };

  /* 八重: 外がわの5枚の内がわに、すこし小さい5枚をずらして重ねる */
  S.drawFlowerYae = function (ctx, x, y, L, R, open, sp, opt) {
    S.drawFlower(ctx, x, y, L, R, open, sp, opt);
    var c = 0.809, s = 0.588;   /* 36° */
    var R2 = [R[0] * c + R[1] * s, R[1] * c - R[0] * s, R[2], R[3] * c + R[4] * s, R[4] * c - R[3] * s, R[5], R[6] * c + R[7] * s, R[7] * c - R[6] * s, R[8]];
    var o2 = {}; for (var key in opt) o2[key] = opt[key];
    o2.calyx = false; o2.base = null; o2.level = (opt.level === undefined ? 1 : opt.level) * 1.03;
    S.drawFlower(ctx, x + R[2] * L * 0.1, y + R[5] * L * 0.1, L * 0.78, R2, Math.min(1, open * 1.05), sp, o2);
  };
  var COOL = [0.965, 0.93, 0.995], WARM = [1.03, 0.955, 0.95], WHITE = [1, 1, 1];
  var mix3 = S.mix3, rgb = S.rgb, smooth = S.smooth, lerp = S.lerp, clamp = S.clamp;

  var order = [];
  for (var oi = 0; oi < 12; oi++) order.push({ z: 0, kind: 0, idx: 0 });
  var pInfo = [];
  for (var qi = 0; qi < 5; qi++) pInfo.push({ o: 0, bx: 0, by: 0, tx: 0, ty: 0, I: 1, tint: WHITE, outer: false, back: 0, s: 0, cph: 1, sph: 0, oc: 0 });
  var SEP = new Float32Array(5 * 10);

  /* 花を1輪描く。
     x,y: 花托(花びらの付け根)の画面位置  L: 花弁の長さ(px)  R: 向きの行列  open: 0(つぼみ)〜1(満開)
     opt: { detail:0|1|2, level:明るさ, tint:[r,g,b], pal:パレット, base:[bx,by] (花柄の根元), calyx:bool } */
  S.drawFlower = function (ctx, x, y, L, R, open, sp, opt) {
    opt = opt || {};
    var detail = opt.detail === undefined ? 2 : opt.detail;
    var level = opt.level === undefined ? 1 : opt.level;
    var gt = opt.tint || WHITE;
    var pal = opt.pal || PAL_NEAR;
    var kx = R[2], ky = R[5], kz = R[8];
    var p, q, n = 0, oSum = 0;

    /* --- 花弁の形を計算 --- */
    for (p = 0; p < 5; p++) {
      var info = pInfo[p];
      var o = smooth(0, 1, clamp(open * 1.3 - sp.delay[p] * 0.3, 0, 1));
      info.o = o; oSum += o;
      var s = L * lerp(0.7, 1, smooth(0, 0.9, o)) * sp.len[p];
      var psi0 = lerp(0.95, 1.08, o);
      var psi1 = lerp(-0.80, 1.5 + sp.tipJ[p], S.easeInOut(o));
      buildCenterline(psi0, psi1, lerp(1.0, 0.8, o));
      var oc = smooth(0.02, 0.8, o);
      var az = sp.az[p] + sp.twist * (1 - o) * 3;
      var cph = Math.cos(az), sph = Math.sin(az);
      var X = PX[p], Y = PY[p], zs = 0, wav = sp.wav[p] * o, ph = sp.phase[p];
      for (q = 0; q < NP; q++) {
        var u = OU[q], w = OW[q];
        if (wav > 0) w *= 1 + wav * Math.sin(u * 13 + ph + (w > 0 ? 0 : 2.1));
        mapPoint(u, w, x, y, s, R, cph, sph, oc, 0.62);
        X[q] = mx; Y[q] = my; zs += mz;
      }
      mapPoint(0, 0, x, y, s, R, cph, sph, oc, 0.62); info.bx = mx; info.by = my;
      mapPoint(1, 0, x, y, s, R, cph, sph, oc, 0.62); info.tx = mx; info.ty = my;
      /* 面の法線 (u=0.6 付近) */
      var sn = CL_SN[10], cs = CL_CS[10];
      var nx0 = -cs * cph, ny0 = -cs * sph, nz0 = sn;
      var nvx = R[0] * nx0 + R[1] * ny0 + R[2] * nz0;
      var nvy = R[3] * nx0 + R[4] * ny0 + R[5] * nz0;
      var nvz = R[6] * nx0 + R[7] * ny0 + R[8] * nz0;
      info.outer = nvz < 0;
      if (nvz < 0) { nvx = -nvx; nvy = -nvy; nvz = -nvz; }
      var d = nvx * LIGHT[0] + nvy * LIGHT[1] + nvz * LIGHT[2];
      var ad = d < 0 ? -d : d;
      info.I = (0.85 + (d > 0 ? 0.22 * d : 0.25 * ad)) * level;
      info.tint = mix3(COOL, d > 0 ? WHITE : WARM, smooth(0, 0.5, ad));
      info.back = d < 0 ? ad : 0;
      info.s = s; info.cph = cph; info.sph = sph; info.oc = oc;
      /* 再計算用に中心線パラメータを保存 */
      info.psi0 = psi0; info.psi1 = psi1; info.pw = lerp(1.0, 0.8, o);
      var e = order[n++]; e.z = zs / NP; e.kind = 0; e.idx = p;
    }
    var oAvg = oSum / 5;

    /* --- がく筒・花柄・がく片・おしべ の奥行き --- */
    var calL = L * 0.5;
    if (detail >= 1 && opt.calyx !== false) {
      var ec = order[n++]; ec.z = -kz * calL * 0.6 - 0.01; ec.kind = 1; ec.idx = 0;
      var psS = lerp(0.42, 1.72, smooth(0.2, 0.9, oAvg));
      var sS = Math.sin(psS), cS = Math.cos(psS);
      for (p = 0; p < 5; p++) {
        var azs = sp.az[p] + 0.628, c1 = Math.cos(azs), s1 = Math.sin(azs);
        var o5 = p * 10, zz = 0;
        /* 5点: 左付け根, 左ふくらみ, 先, 右ふくらみ, 右付け根 */
        for (q = 0; q < 5; q++) {
          var along = q === 2 ? 1 : (q === 1 || q === 3) ? 0.42 : 0;
          var side = q < 2 ? -1 : q > 2 ? 1 : 0;
          var sw = q === 2 ? 0 : (q === 1 || q === 3) ? 0.085 : 0.075;
          var pr = 0.07 + 0.34 * along * sS, pk2 = -0.02 + 0.34 * along * cS, pt = side * sw;
          var X3 = (pr * c1 - pt * s1) * L, Y3 = (pr * s1 + pt * c1) * L, Z3 = pk2 * L;
          SEP[o5 + q * 2] = x + R[0] * X3 + R[1] * Y3 + R[2] * Z3;
          SEP[o5 + q * 2 + 1] = y + R[3] * X3 + R[4] * Y3 + R[5] * Z3;
          zz += R[6] * X3 + R[7] * Y3 + R[8] * Z3;
        }
        var es = order[n++]; es.z = zz / 5; es.kind = 2; es.idx = p;
      }
    }
    var stE = smooth(0.42, 0.95, oAvg);
    if (stE > 0.01) { var et = order[n++]; et.z = kz * L * 0.34; et.kind = 3; et.idx = 0; }

    /* 奥から手前へ */
    var i, j;
    for (i = 1; i < n; i++) {
      var cur = order[i]; j = i - 1;
      while (j >= 0 && order[j].z > cur.z) { order[j + 1] = order[j]; j--; }
      order[j + 1] = cur;
    }

    var colT = smooth(0.12, 0.92, oAvg);
    var budMix = 1 - smooth(0.22, 0.5, oAvg);

    for (i = 0; i < n; i++) {
      var it = order[i];
      if (it.kind === 0) drawPetal(it.idx);
      else if (it.kind === 1) drawCalyx();
      else if (it.kind === 2) drawSepal(it.idx);
      else drawStamens();
    }

    /* ---------------- 花弁 ---------------- */
    function drawPetal(p) {
      var f = pInfo[p], X = PX[p], Y = PY[p], q;
      var step = detail === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(X[0], Y[0]);
      for (q = step; q < NP; q += step) ctx.lineTo(X[q], Y[q]);
      ctx.closePath();
      var tm = f.outer ? [0.975, 0.915, 0.945] : WHITE;
      var I = f.I;
      var cb = mix3(pal.budBase, pal.base, colT), cm = mix3(mix3(pal.budBase, pal.budTip, 0.55), pal.mid, colT), ct = mix3(pal.budTip, pal.tip, colT);
      var k = [I * f.tint[0] * tm[0] * gt[0], I * f.tint[1] * tm[1] * gt[1], I * f.tint[2] * tm[2] * gt[2]];
      var g = ctx.createLinearGradient(f.bx, f.by, f.tx, f.ty);
      g.addColorStop(0, rgb(S.mul3(cb, k)));
      g.addColorStop(0.42, rgb(S.mul3(cm, k)));
      g.addColorStop(1, rgb(S.mul3(ct, k)));
      ctx.fillStyle = g;
      ctx.fill();
      if (budMix > 0.01) {
        /* つぼみのあいだは全体をひとつの卵形として陰影づけ */
        var bcx = x + kx * L * 0.3 + LIGHT[0] * L * 0.1, bcy = y + ky * L * 0.3 + LIGHT[1] * L * 0.1;
        var g2 = ctx.createRadialGradient(bcx, bcy, L * 0.02, x + kx * L * 0.28, y + ky * L * 0.28, L * 0.5);
        var kk = level * 1.0;
        g2.addColorStop(0, rgb(S.mul3(S.scale3(pal.budTip, kk * 1.1), gt), budMix));
        g2.addColorStop(0.55, rgb(S.mul3(S.scale3(mix3(pal.budBase, pal.budTip, 0.35), kk), gt), budMix));
        g2.addColorStop(1, rgb(S.mul3(S.scale3(pal.budBase, kk * 0.78), gt), budMix));
        ctx.fillStyle = g2;
        ctx.fill();
      }
      if (detail >= 1) {
        ctx.lineWidth = Math.max(0.5, L * 0.02);
        ctx.strokeStyle = rgb(S.scale3(pal.edge, I * (budMix > 0.5 ? 0.82 : 1)), 0.3 + 0.15 * budMix);
        ctx.stroke();
      }
      if (detail >= 2 && f.o > 0.45) {
        /* 花脈 */
        buildCenterline(f.psi0, f.psi1, f.pw);
        var va = (f.o - 0.45) * 1.8 * 0.2;
        ctx.strokeStyle = rgb(S.scale3(pal.vein, I), va);
        ctx.lineWidth = Math.max(0.4, L * 0.014);
        ctx.beginPath();
        for (var v = -3; v <= 3; v++) {
          var fr = v * 0.27;
          for (var t = 0; t <= 5; t++) {
            var u = 0.06 + t * 0.165;
            var w = fr * hwAt(u) * (0.3 + 0.7 * u);
            mapPoint(u, w, x, y, f.s, R, f.cph, f.sph, f.oc, 0.62);
            if (t === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
          }
        }
        ctx.stroke();
        /* 逆光で透けるふちの明るさ */
        if (f.back > 0.05 || !f.outer) {
          ctx.strokeStyle = 'rgba(255,250,252,' + (0.18 + 0.4 * f.back).toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.5, L * 0.03);
          ctx.beginPath();
          var q0 = (NP * 0.28) | 0, q1 = (NP * 0.72) | 0;
          ctx.moveTo(X[q0], Y[q0]);
          for (q = q0 + 1; q <= q1; q++) ctx.lineTo(X[q], Y[q]);
          ctx.stroke();
        }
      }
    }

    /* ---------------- がく筒と花柄 ---------------- */
    function drawCalyx() {
      var ax = x - kx * L * 0.02, ay = y - ky * L * 0.02;
      var bx = x - kx * calL, by = y - ky * calL;
      var lv = level * 0.95;
      if (opt.base) {
        /* 花柄: 根元から がく筒の下端へ、少したわむ */
        var px0 = opt.base[0], py0 = opt.base[1];
        var mxp = (px0 + bx) / 2, myp = (py0 + by) / 2;
        var dl = Math.sqrt((bx - px0) * (bx - px0) + (by - py0) * (by - py0));
        var cxp = mxp - kx * dl * 0.18, cyp = myp - ky * dl * 0.18 + dl * 0.06;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(0.9, L * 0.062);
        var gp = ctx.createLinearGradient(px0, py0, bx, by);
        gp.addColorStop(0, rgb(S.mul3([112, 124, 60], [lv * gt[0], lv * gt[1], lv * gt[2]])));
        gp.addColorStop(0.7, rgb(S.mul3([132, 112, 62], [lv * gt[0], lv * gt[1], lv * gt[2]])));
        gp.addColorStop(1, rgb(S.mul3([138, 70, 64], [lv * gt[0], lv * gt[1], lv * gt[2]])));
        ctx.strokeStyle = gp;
        ctx.beginPath(); ctx.moveTo(px0, py0); ctx.quadraticCurveTo(cxp, cyp, bx, by); ctx.stroke();
        if (detail >= 2) {
          ctx.lineWidth = Math.max(0.5, L * 0.022);
          ctx.strokeStyle = 'rgba(222,226,150,0.5)';
          var ox = LIGHT[0] * L * 0.016, oy = LIGHT[1] * L * 0.016;
          ctx.beginPath(); ctx.moveTo(px0 + ox, py0 + oy); ctx.quadraticCurveTo(cxp + ox, cyp + oy, bx + ox, by + oy); ctx.stroke();
        }
      }
      var dx = bx - ax, dy = by - ay, dlen = Math.sqrt(dx * dx + dy * dy);
      var wa = L * 0.115, wb = L * 0.07;
      if (dlen < L * 0.06) {
        ctx.fillStyle = rgb(S.mul3([140, 60, 70], [lv * gt[0], lv * gt[1], lv * gt[2]]));
        ctx.beginPath(); ctx.arc(ax, ay, wa, 0, 6.2832); ctx.fill();
        return;
      }
      var nx = -dy / dlen, ny = dx / dlen;
      var gc = ctx.createLinearGradient(ax + nx * wa, ay + ny * wa, ax - nx * wa, ay - ny * wa);
      var lit = nx * LIGHT[0] + ny * LIGHT[1] > 0;
      var cA = S.mul3([186, 96, 100], [lv * gt[0], lv * gt[1], lv * gt[2]]), cB = S.mul3([116, 44, 60], [lv * gt[0], lv * gt[1], lv * gt[2]]), cC = S.mul3([150, 64, 76], [lv * gt[0], lv * gt[1], lv * gt[2]]);
      gc.addColorStop(0, rgb(lit ? cA : cB)); gc.addColorStop(0.5, rgb(cC)); gc.addColorStop(1, rgb(lit ? cB : cA));
      ctx.fillStyle = gc;
      ctx.beginPath();
      ctx.moveTo(ax + nx * wa, ay + ny * wa);
      ctx.quadraticCurveTo(ax + dx * 0.55 + nx * wa * 1.12, ay + dy * 0.55 + ny * wa * 1.12, bx + nx * wb, by + ny * wb);
      ctx.quadraticCurveTo(bx + dx / dlen * wb, by + dy / dlen * wb, bx - nx * wb, by - ny * wb);
      ctx.quadraticCurveTo(ax + dx * 0.55 - nx * wa * 1.12, ay + dy * 0.55 - ny * wa * 1.12, ax - nx * wa, ay - ny * wa);
      ctx.closePath(); ctx.fill();
    }

    function drawSepal(p) {
      var o5 = p * 10, lv = level * 0.95;
      ctx.fillStyle = rgb(S.mul3([150, 66, 78], [lv * gt[0], lv * gt[1], lv * gt[2]]));
      ctx.beginPath();
      ctx.moveTo(SEP[o5], SEP[o5 + 1]);
      ctx.quadraticCurveTo(SEP[o5 + 2], SEP[o5 + 3], SEP[o5 + 4], SEP[o5 + 5]);
      ctx.quadraticCurveTo(SEP[o5 + 6], SEP[o5 + 7], SEP[o5 + 8], SEP[o5 + 9]);
      ctx.closePath(); ctx.fill();
      if (detail >= 2) {
        ctx.strokeStyle = 'rgba(96,36,50,0.45)'; ctx.lineWidth = Math.max(0.4, L * 0.012); ctx.stroke();
      }
    }

    /* ---------------- 中心・おしべ・めしべ ---------------- */
    function drawStamens() {
      var a = stE;
      if (detail === 0) {
        ctx.fillStyle = rgb(S.mul3([220, 92, 136], gt), 0.6 * a);
        ctx.beginPath(); ctx.arc(x + kx * L * 0.06, y + ky * L * 0.06, L * 0.17, 0, 6.2832); ctx.fill();
        ctx.fillStyle = rgb(S.mul3([250, 214, 120], gt), 0.9 * a);
        for (var t0 = 0; t0 < 5; t0++) {
          var st0 = sp.stamens[t0];
          var r0 = L * 0.24 * st0.xi, c0 = Math.cos(st0.az), s0 = Math.sin(st0.az);
          var ex0 = x + (R[0] * c0 + R[1] * s0) * r0 + kx * L * 0.2, ey0 = y + (R[3] * c0 + R[4] * s0) * r0 + ky * L * 0.2;
          ctx.fillRect(ex0 - L * 0.06, ey0 - L * 0.06, L * 0.12, L * 0.12);
        }
        return;
      }
      /* 中心の紅色 */
      ctx.save();
      ctx.transform(R[0], R[3], R[1], R[4], x, y);
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 0.3);
      var red = mix3([226, 120, 150], [206, 52, 100], sp.age);
      gr.addColorStop(0, rgb(S.mul3(mix3([190, 196, 110], red, 0.55), gt), 0.95 * a));
      gr.addColorStop(0.35, rgb(S.mul3(red, gt), 0.8 * a));
      gr.addColorStop(1, rgb(S.mul3(red, gt), 0));
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(0, 0, L * 0.3, 0, 6.2832); ctx.fill();
      ctx.restore();
      var ns = detail >= 2 ? 32 : 12, t;
      var ext = lerp(0.35, 1, a);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(0.45, L * 0.017);
      ctx.strokeStyle = rgb(S.mul3(mix3([255, 246, 248], [248, 190, 208], sp.age * 0.7), gt), 0.92 * a);
      ctx.beginPath();
      var EX = [], EY = [];
      for (t = 0; t < ns; t++) {
        var st = sp.stamens[t];
        var xi = st.xi * (0.35 + 0.65 * a), len = st.len * L * ext;
        var sx = Math.sin(xi), cx = Math.cos(xi), ca = Math.cos(st.az), sa = Math.sin(st.az);
        var ex = len * sx * ca, ey = len * sx * sa, ez = len * cx;
        var qx = ex * 0.25, qy = ey * 0.25, qz = ez * st.bend;
        var bx0 = L * 0.03 * ca, by0 = L * 0.03 * sa;
        var x0 = x + R[0] * bx0 + R[1] * by0, y0 = y + R[3] * bx0 + R[4] * by0;
        var x1 = x + R[0] * qx + R[1] * qy + R[2] * qz, y1 = y + R[3] * qx + R[4] * qy + R[5] * qz;
        var x2 = x + R[0] * ex + R[1] * ey + R[2] * ez, y2 = y + R[3] * ex + R[4] * ey + R[5] * ez;
        ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2);
        EX.push(x2); EY.push(y2);
      }
      ctx.stroke();
      /* めしべ */
      ctx.strokeStyle = rgb(S.mul3([206, 214, 140], gt), 0.95 * a);
      ctx.lineWidth = Math.max(0.5, L * 0.024);
      var pl = L * 0.5 * ext;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + kx * pl, y + ky * pl); ctx.stroke();
      ctx.fillStyle = rgb(S.mul3([170, 186, 96], gt), a);
      ctx.beginPath(); ctx.arc(x + kx * pl, y + ky * pl, Math.max(0.5, L * 0.024), 0, 6.2832); ctx.fill();
      /* やく (花粉の袋) */
      var ar = Math.max(0.55, L * 0.03);
      ctx.fillStyle = rgb(S.mul3([206, 150, 40], gt), a);
      ctx.beginPath();
      for (t = 0; t < ns; t++) { ctx.moveTo(EX[t] + ar * 1.25, EY[t] + ar * 0.2); ctx.arc(EX[t], EY[t] + ar * 0.2, ar * 1.25, 0, 6.2832); }
      ctx.fill();
      ctx.fillStyle = rgb(S.mul3([252, 216, 86], gt), a);
      ctx.beginPath();
      for (t = 0; t < ns; t++) { ctx.moveTo(EX[t] + ar, EY[t]); ctx.arc(EX[t], EY[t], ar, 0, 6.2832); }
      ctx.fill();
    }
  };

  /* ---------- 木ぜんたい用: 小さな花のかたまり(房)のスプライト ----------
     明るさ LEVELS 段 × 形 VARIANTS 種。density = 1仮想pxあたりの実ピクセル */
  S.CL_CELL = 46; S.CL_LEVELS = 6; S.CL_VARIANTS = 8;
  var LEVEL_I = [0.8, 0.86, 0.91, 0.96, 1.01, 1.06];
  var LEVEL_T = [[0.95, 0.87, 0.985], [0.97, 0.91, 0.99], [0.985, 0.95, 0.995], [1, 0.985, 0.995], [1.0, 1.0, 0.99], [1.01, 1.01, 0.985]];
  S.buildClusterAtlas = function (density, seed, palIdx) {
    var cell = S.CL_CELL, nl = S.CL_LEVELS, nv = S.CL_VARIANTS;
    var PI = S.PALS[palIdx || 0], pal = PI.tree, yae = PI.yae, draw = yae ? S.drawFlowerYae : S.drawFlower;
    var cv = S.makeCanvas(cell * nv * density, cell * nl * density);
    var ctx = cv.getContext('2d');
    for (var v = 0; v < nv; v++) {
      /* 形は明るさが違っても同じにする */
      var rng = S.makeRng(seed + v * 977);
      var nf = 6 + rng.int(4), fl = [], tries = 0;
      if (yae) nf = Math.max(5, nf - 2);
      while (fl.length < nf && tries < 200) {
        tries++;
        var a = rng.range(0, 6.2832), r = 13.5 * Math.sqrt(rng());
        var fx = Math.cos(a) * r, fy = Math.sin(a) * r * 0.92, ok = true;
        for (var i = 0; i < fl.length; i++) {
          var dx = fl[i].x - fx, dy = fl[i].y - fy;
          if (dx * dx + dy * dy < 30) { ok = false; break; }
        }
        if (!ok) continue;
        var k = S.v3norm([fx * 0.045 + rng.range(-0.45, 0.45), fy * 0.045 + rng.range(-0.3, 0.55), rng.range(0.35, 1)]);
        fl.push({ x: fx, y: fy, L: rng.range(4.3, 5.4) * (yae ? 1.18 : 1), R: S.basisFromAxis(k, rng.range(0, 6.28)), sp: S.makeFlowerSpec(rng), z: k[2] + rng() * 0.2, bud: false });
      }
      /* まだ開いていないつぼみを少し混ぜる */
      var nb = 1 + rng.int(2);
      for (var b = 0; b < nb; b++) {
        var a2 = rng.range(0, 6.2832), r2 = rng.range(8, 15);
        var kb = S.v3norm([Math.cos(a2), Math.sin(a2) + 0.3, 0.3]);
        fl.push({ x: Math.cos(a2) * r2, y: Math.sin(a2) * r2, L: 4.2, R: S.basisFromAxis(kb, 0), sp: S.makeFlowerSpec(rng), z: -1, bud: true });
      }
      fl.sort(function (p, q) { return p.z - q.z; });
      for (var l = 0; l < nl; l++) {
        ctx.setTransform(density, 0, 0, density, (v * cell + cell / 2) * density, (l * cell + cell / 2) * density);
        for (var f = 0; f < fl.length; f++) {
          var F = fl[f];
          (F.bud ? S.drawFlower : draw)(ctx, F.x, F.y, F.L, F.R, F.bud ? 0.05 : 1, F.sp, { detail: 0, level: LEVEL_I[l], tint: LEVEL_T[l], pal: pal, calyx: false });
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return { canvas: cv, cell: cell, density: density, levels: nl, variants: nv };
  };
})();
