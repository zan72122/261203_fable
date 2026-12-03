/* さくら まんかい — 木の生成 (スペースコロニゼーション) と 花の房のスタンプ
   木の座標: 原点=幹の根元, x右, y上, z手前。画面へは X=baseX+x, Y=baseY-y。 */
(function () {
  'use strict';
  var S = window.SAKURA;
  var clamp = S.clamp, lerp = S.lerp;

  var L2 = (function () { var l = Math.sqrt(0.58 * 0.58 + 0.81 * 0.81); return [-0.58 / l, -0.81 / l]; })();

  S.buildTree = function (seed, density, baseX, baseY) {
    var rng = S.makeRng(seed);
    var T = { baseX: baseX, baseY: baseY, density: density };

    /* ---------- 樹冠のかたまり(ローブ) ---------- */
    var lobes = [];
    function lobe(x, y, z, rx, ry, rz) {
      lobes.push({ x: x + rng.range(-14, 14), y: y + rng.range(-10, 10), z: z + rng.range(-15, 15), rx: rx * rng.range(0.92, 1.08), ry: ry * rng.range(0.92, 1.08), rz: rz });
    }
    var fl = rng.sign();
    lobe(-10, 528, 0, 175, 98, 150);
    lobe(-198, 478, -70 * fl, 150, 92, 125);
    lobe(196, 486, 60 * fl, 152, 92, 125);
    lobe(-40, 452, 150, 135, 82, 105);
    lobe(60, 470, -160, 140, 86, 105);
    lobe(-338, 388, 40 * fl, 142, 86, 115);
    lobe(344, 398, -30 * fl, 142, 86, 115);
    lobe(-160, 372, 175, 122, 76, 95);
    lobe(176, 366, 180, 122, 76, 95);
    lobe(0, 404, -195, 150, 86, 95);
    lobe(-412, 292, -10, 96, 66, 88);
    lobe(414, 304, 30, 98, 66, 88);
    lobe(-286, 300, 165, 96, 58, 78);
    lobe(296, 288, 150, 96, 58, 78);
    T.lobes = lobes;

    /* ---------- 誘引点 ---------- */
    var AX = [], AY = [], AZ = [], AL = [];
    var li, i, j;
    for (li = 0; li < lobes.length; li++) {
      var lb = lobes[li];
      var cnt = Math.round(lb.rx * lb.ry * lb.rz / 9600);
      for (i = 0; i < cnt; i++) {
        var u = rng.range(-1, 1), th = rng.range(0, 6.2832), rr = Math.pow(rng(), 1 / 2.3);
        var sq = Math.sqrt(1 - u * u);
        var py = lb.y + u * rr * lb.ry;
        if (py < 196) continue;
        AX.push(lb.x + sq * Math.cos(th) * rr * lb.rx); AY.push(py); AZ.push(lb.z + sq * Math.sin(th) * rr * lb.rz); AL.push(li);
      }
    }
    var NA = AX.length;

    /* ---------- 節 ---------- */
    var CAP = 16000;
    var NX = new Float32Array(CAP), NY = new Float32Array(CAP), NZ = new Float32Array(CAP);
    var PAR = new Int32Array(CAP), NN = 0;
    function addNode(x, y, z, p) { if (NN >= CAP) return -1; NX[NN] = x; NY[NN] = y; NZ[NN] = z; PAR[NN] = p; return NN++; }
    var D = 10;
    /* 幹: 少しかしいで、ゆるく曲がる */
    var lean = rng.range(-20, 20), forkH = 166, trunkIdx = [];
    var prev = addNode(0, -16, 0, -1); trunkIdx.push(prev);
    for (var h = -6; h <= forkH; h += D) {
      var t = Math.max(0, h) / forkH;
      prev = addNode(lean * Math.pow(t, 1.4) + Math.sin(t * 3.1 + seed) * 5 * t, h, Math.sin(t * 2.3) * 4, prev);
      trunkIdx.push(prev);
    }
    T.trunkCount = NN;
    /* 主枝3本 → それぞれから副主枝。上へ立ち上がってから外へ弓なりに伸びる */
    function limb(startIdx, tg, frac, rise, dir0) {
      var fx = NX[startIdx], fy = NY[startIdx], fz = NZ[startIdx];
      var ex = fx + (tg[0] - fx) * frac, ey = fy + (tg[1] - fy) * frac, ez = fz + (tg[2] - fz) * frac;
      var cx = fx + (ex - fx) * 0.3, cy = fy + (ey - fy) * rise + 18, cz = fz + (ez - fz) * 0.3;
      var len = Math.sqrt((ex - fx) * (ex - fx) + (ey - fy) * (ey - fy) + (ez - fz) * (ez - fz)) * 1.1;
      if (dir0) { /* 親枝の向きを少し引きつぐ */
        cx = fx + dir0[0] * len * 0.3 + (ex - fx) * 0.22; cy = fy + dir0[1] * len * 0.3 + (ey - fy) * 0.3; cz = fz + dir0[2] * len * 0.3 + (ez - fz) * 0.2;
      }
      var ns = Math.max(3, Math.round(len / D)), wob = rng.range(0, 6.28), p0 = startIdx, ids = [];
      for (var q = 1; q <= ns; q++) {
        var s = q / ns, m = 1 - s;
        var bx = m * m * fx + 2 * m * s * cx + s * s * ex, by = m * m * fy + 2 * m * s * cy + s * s * ey, bz = m * m * fz + 2 * m * s * cz + s * s * ez;
        bx += (Math.sin(s * 6.3 + wob) * 7 + Math.sin(s * 15 + wob * 2) * 2.5) * s; by += (Math.cos(s * 5.1 + wob) * 6 + Math.sin(s * 13 + wob) * 2) * s;
        p0 = addNode(bx, by, bz, p0); ids.push(p0);
      }
      return ids;
    }
    function dirAt(ids, k) {
      var a = ids[Math.max(0, k - 2)], b2 = ids[Math.min(ids.length - 1, k + 1)];
      return S.v3norm([NX[b2] - NX[a], NY[b2] - NY[a], NZ[b2] - NZ[a]]);
    }
    var nT = trunkIdx.length;
    var P1 = limb(trunkIdx[nT - 4], [-262, 440, -70 * fl], 0.62, 0.92);
    var P2 = limb(trunkIdx[nT - 1], [-30, 512, 50], 0.6, 0.6);
    var P3 = limb(trunkIdx[nT - 2], [296, 410, 80 * fl], 0.62, 0.9);
    var k1 = Math.round(P1.length * 0.42), k1b = Math.round(P1.length * 0.62);
    limb(P1[k1], [-412, 300, 20], 0.6, 0.5, dirAt(P1, k1));
    limb(P1[k1b], [-160, 380, 150], 0.55, 0.5, dirAt(P1, k1b));
    var k2 = Math.round(P2.length * 0.4), k2b = Math.round(P2.length * 0.58);
    limb(P2[k2], [20, 410, -175], 0.55, 0.5, dirAt(P2, k2));
    limb(P2[k2b], [160, 490, -95 * fl], 0.58, 0.5, dirAt(P2, k2b));
    var k3 = Math.round(P3.length * 0.42), k3b = Math.round(P3.length * 0.6);
    limb(P3[k3], [420, 312, -20], 0.6, 0.5, dirAt(P3, k3));
    limb(P3[k3b], [176, 372, 165], 0.55, 0.5, dirAt(P3, k3b));

    /* ---------- コロニゼーション ---------- */
    var DI = 150, DK = 14, DI2 = DI * DI, DK2 = DK * DK;
    var near = new Int32Array(NA), nd2 = new Float32Array(NA), alive = new Uint8Array(NA);
    for (i = 0; i < NA; i++) {
      var best = 1e12, bi = -1;
      for (j = 0; j < NN; j++) {
        var dx = AX[i] - NX[j], dy = AY[i] - NY[j], dz = AZ[i] - NZ[j], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < best) { best = d2; bi = j; }
      }
      near[i] = bi; nd2[i] = best; alive[i] = best > DK2 ? 1 : 0;
    }
    var accX = new Float32Array(CAP), accY = new Float32Array(CAP), accZ = new Float32Array(CAP), accN = new Uint16Array(CAP);
    var dead = new Uint8Array(CAP), lastChild = new Int32Array(CAP).fill(-1);
    for (var iter = 0; iter < 400; iter++) {
      var touched = [], any = false;
      for (i = 0; i < NA; i++) {
        if (!alive[i] || nd2[i] > DI2) continue;
        var n = near[i]; if (dead[n]) continue;
        var ddx = AX[i] - NX[n], ddy = AY[i] - NY[n], ddz = AZ[i] - NZ[n], dl = Math.sqrt(nd2[i]) || 1;
        if (accN[n] === 0) touched.push(n);
        accX[n] += ddx / dl; accY[n] += ddy / dl; accZ[n] += ddz / dl; accN[n]++;
      }
      var first = NN;
      for (var ti = 0; ti < touched.length; ti++) {
        var nn = touched[ti];
        var gx = accX[nn] + rng.range(-0.12, 0.12), gy = accY[nn] - 0.06 * accN[nn] + rng.range(-0.12, 0.12), gz = accZ[nn] + rng.range(-0.12, 0.12);
        accX[nn] = accY[nn] = accZ[nn] = 0; accN[nn] = 0;
        var gl = Math.sqrt(gx * gx + gy * gy + gz * gz);
        if (gl < 1e-4) { dead[nn] = 1; continue; }
        var nx2 = NX[nn] + gx / gl * D, ny2 = NY[nn] + gy / gl * D, nz2 = NZ[nn] + gz / gl * D;
        var lc = lastChild[nn];
        if (lc >= 0) {
          var ex2 = NX[lc] - nx2, ey2 = NY[lc] - ny2, ez2 = NZ[lc] - nz2;
          if (ex2 * ex2 + ey2 * ey2 + ez2 * ez2 < D * D * 0.2) { dead[nn] = 1; continue; }
        }
        var id = addNode(nx2, ny2, nz2, nn);
        if (id < 0) break;
        lastChild[nn] = id; any = true;
      }
      if (!any) break;
      for (i = 0; i < NA; i++) {
        if (!alive[i]) continue;
        var b2 = nd2[i], bn = near[i], ax = AX[i], ay = AY[i], az = AZ[i];
        for (j = first; j < NN; j++) {
          var qx = ax - NX[j], qy = ay - NY[j], qz = az - NZ[j], q2 = qx * qx + qy * qy + qz * qz;
          if (q2 < b2) { b2 = q2; bn = j; }
        }
        nd2[i] = b2; near[i] = bn;
        if (b2 < DK2) alive[i] = 0;
      }
    }

    /* ---------- 折れ目をならす ---------- */
    (function () {
      var cxs = new Float32Array(NN), cys = new Float32Array(NN), czs = new Float32Array(NN), cn = new Uint8Array(NN), it, q;
      for (it = 0; it < 4; it++) {
        cxs.fill(0); cys.fill(0); czs.fill(0); cn.fill(0);
        for (q = 1; q < NN; q++) { var pq = PAR[q]; cxs[pq] += NX[q]; cys[pq] += NY[q]; czs[pq] += NZ[q]; cn[pq]++; }
        for (q = T.trunkCount; q < NN; q++) {
          if (!cn[q]) continue;
          var pq2 = PAR[q];
          NX[q] += ((NX[pq2] + cxs[q] / cn[q]) * 0.5 - NX[q]) * 0.5;
          NY[q] += ((NY[pq2] + cys[q] / cn[q]) * 0.5 - NY[q]) * 0.5;
          NZ[q] += ((NZ[pq2] + czs[q] / cn[q]) * 0.5 - NZ[q]) * 0.5;
        }
      }
    })();

    /* ---------- 太さ (パイプモデル) ---------- */
    var RAD = new Float32Array(NN), kids = new Uint8Array(NN), E = 2.05;
    var sumE = new Float32Array(NN);
    for (i = NN - 1; i >= 0; i--) {
      RAD[i] = kids[i] === 0 ? 0.78 : Math.pow(sumE[i], 1 / E);
      if (PAR[i] >= 0) { sumE[PAR[i]] += Math.pow(RAD[i], E); kids[PAR[i]]++; }
    }
    var rs = 25 / RAD[0];
    /* 根元からの道のりに応じて少しずつ細くする */
    var dist = new Float32Array(NN), maxDist = 1;
    for (i = 1; i < NN; i++) {
      var pd = PAR[i], ddx0 = NX[i] - NX[pd], ddy0 = NY[i] - NY[pd];
      dist[i] = dist[pd] + Math.sqrt(ddx0 * ddx0 + ddy0 * ddy0);
      if (dist[i] > maxDist) maxDist = dist[i];
    }
    for (i = 0; i < NN; i++) RAD[i] = Math.max(0.7, RAD[i] * rs * (1 - 0.34 * Math.min(1, dist[i] / 520)));
    /* 根張り */
    for (i = 0; i < T.trunkCount; i++) RAD[i] *= 1 + 0.34 * Math.exp(-Math.max(0, NY[i]) / 15);

    /* ---------- 花の房の位置 ---------- */
    var cand = [];
    for (i = T.trunkCount; i < NN; i++) if (RAD[i] < 1.7) cand.push(i);
    var TARGET = 2700, per = TARGET / Math.max(1, cand.length);
    var sx = [], sy = [], sz = [], sn = [];
    for (i = 0; i < cand.length; i++) {
      var c = cand[i], k = Math.floor(per) + (rng() < per - Math.floor(per) ? 1 : 0);
      if (kids[c] === 0 && k < 1) k = 1;
      for (j = 0; j < k; j++) {
        sx.push(NX[c] + rng.range(-9, 9)); sy.push(NY[c] + rng.range(-9, 9)); sz.push(NZ[c] + rng.range(-9, 9)); sn.push(c);
      }
    }
    var NS = sx.length;
    T.count = NS;

    /* ---------- 枝ぶり(ゆれる単位)への分割 ---------- */
    var cntS = new Int32Array(NN);
    for (i = 0; i < NS; i++) cntS[sn[i]]++;
    for (i = NN - 1; i > 0; i--) cntS[PAR[i]] += cntS[i];
    var SMAX = NS / 9, SMIN = 24;
    var grp = new Int16Array(NN), boughs = [{ root: 0, pivot: [0, 0], z: 0, core: true }];
    for (i = 1; i < NN; i++) {
      var pp = PAR[i];
      if (grp[pp] > 0) { grp[i] = grp[pp]; continue; }
      if (i >= T.trunkCount && cntS[i] <= SMAX && cntS[i] >= SMIN && cntS[pp] > SMAX) {
        grp[i] = boughs.length;
        boughs.push({ root: i, pivot: [NX[pp], NY[pp]], z: 0, core: false });
      }
    }
    /* 各グループの範囲と奥行き */
    var gi;
    for (gi = 0; gi < boughs.length; gi++) { var B = boughs[gi]; B.minX = 1e9; B.maxX = -1e9; B.minY = 1e9; B.maxY = -1e9; B.zs = 0; B.zn = 0; B.sites = []; B.anim = []; }
    for (i = 0; i < NN; i++) {
      var Bn = boughs[grp[i]];
      if (NX[i] < Bn.minX) Bn.minX = NX[i]; if (NX[i] > Bn.maxX) Bn.maxX = NX[i];
      if (NY[i] < Bn.minY) Bn.minY = NY[i]; if (NY[i] > Bn.maxY) Bn.maxY = NY[i];
      if (RAD[i] < 2) { Bn.zs += NZ[i]; Bn.zn++; }
    }
    for (gi = 1; gi < boughs.length; gi++) {
      var Bp = boughs[gi], pr = PAR[Bp.root];
      if (NX[pr] < Bp.minX) Bp.minX = NX[pr]; if (NX[pr] > Bp.maxX) Bp.maxX = NX[pr];
      if (NY[pr] < Bp.minY) Bp.minY = NY[pr]; if (NY[pr] > Bp.maxY) Bp.maxY = NY[pr];
      Bp.z = Bp.zn ? Bp.zs / Bp.zn : 0;
    }

    /* ---------- 房データ ---------- */
    var SX = new Float32Array(NS), SY = new Float32Array(NS), SG = new Int16Array(NS);
    var SLV = new Uint8Array(NS), SV = new Uint8Array(NS), SROT = new Float32Array(NS), SSC = new Float32Array(NS);
    var SZ = new Float32Array(NS);
    var LT = S.v3norm([-0.52, 0.8, 0.12]);
    for (i = 0; i < NS; i++) {
      var bestL = 0, bd = 1e9;
      for (li = 0; li < lobes.length; li++) {
        var lo = lobes[li];
        var ux = (sx[i] - lo.x) / lo.rx, uy = (sy[i] - lo.y) / lo.ry, uz = (sz[i] - lo.z) / lo.rz, dd = ux * ux + uy * uy + uz * uz;
        if (dd < bd) { bd = dd; bestL = li; }
      }
      var lo2 = lobes[bestL];
      var nvx = (sx[i] - lo2.x) / lo2.rx, nvy = (sy[i] - lo2.y) / lo2.ry, nvz = (sz[i] - lo2.z) / lo2.rz;
      var nl = Math.sqrt(nvx * nvx + nvy * nvy + nvz * nvz) || 1;
      var dot = (nvx * LT[0] + nvy * LT[1] + nvz * LT[2]) / nl;
      var edge = clamp(nl, 0, 1.1);
      /* 上・左の面ほど明るく、内側や下面はかげる。樹冠全体でも上ほど明るい */
      var bright = 0.5 + 0.44 * dot * (0.4 + 0.6 * edge) + 0.14 * clamp((sy[i] - 360) / 240, -1, 1) + 0.06 * clamp(sz[i] / 180, -1, 1) + rng.range(-0.09, 0.09);
      SLV[i] = clamp(Math.floor(bright * 6), 0, 5);
      SX[i] = baseX + sx[i]; SY[i] = baseY - sy[i]; SZ[i] = sz[i];
      SG[i] = grp[sn[i]];
      SV[i] = rng.int(S.CL_VARIANTS); SROT[i] = rng.range(0, 6.2832);
      SSC[i] = rng.range(0.82, 1.16) * (1 + clamp(sz[i] / 260, -1, 1) * 0.08);
      boughs[SG[i]].sites.push(i);
    }
    T.SX = SX; T.SY = SY; T.SZ = SZ; T.SG = SG; T.SLV = SLV; T.SV = SV; T.SROT = SROT; T.SSC = SSC;
    T.open = new Uint8Array(NS);      /* 0:つぼみ 1:開花アニメ中 2:開ききった(焼きこみ済み) */
    T.SP = new Uint8Array(NS);        /* 房の色 (しぐさの色 0〜3) */
    T.own = new Int32Array(NS).fill(-1); /* ひらかせた指 (色が決まるまで) */
    T.area = new Uint8Array(NS);      /* 木の区分 0:ひだり 1:てっぺん 2:みぎ */
    for (i = 0; i < NS; i++) T.area[i] = sx[i] < -150 ? 0 : sx[i] > 150 ? 2 : 1;
    T.heat = new Float32Array(NS);
    T.thr = new Float32Array(NS);
    T.at = new Float32Array(NS);      /* アニメ経過 */
    for (i = 0; i < NS; i++) T.thr[i] = rng.range(0.18, 1.2);
    T.opened = 0;

    /* ---------- レイヤー(キャンバス)へ枝を描く ---------- */
    var M = 34;
    var totalPx = 0;
    for (gi = 0; gi < boughs.length; gi++) {
      var G = boughs[gi];
      /* 画面座標での範囲 */
      G.ox = baseX + G.minX - M; G.oy = baseY - G.maxY - M;
      G.w = G.maxX - G.minX + M * 2; G.h = G.maxY - G.minY + M * 2;
      
      G.canvas = S.makeCanvas(G.w * density, G.h * density);
      G.ctx = G.canvas.getContext('2d');
      G.ctx.setTransform(density, 0, 0, density, -G.ox * density, -G.oy * density);
      G.px = baseX + G.pivot[0]; G.py = baseY - G.pivot[1];
      G.ang = 0; G.av = 0; G.freq = rng.range(0.45, 0.85); G.phase = rng.range(0, 6.28);
      G.cxm = baseX + (G.minX + G.maxX) / 2; G.cym = baseY - (G.minY + G.maxY) / 2;
      totalPx += G.canvas.width * G.canvas.height;
    }
    T.layerPixels = totalPx;

    function shade(col, z) {
      /* 奥の枝はすこし青みがかって沈む */
      var f = clamp(-z / 220, 0, 1) * 0.42;
      return S.rgb([col[0] + (70 - col[0]) * f, col[1] + (66 - col[1]) * f, col[2] + (84 - col[2]) * f]);
    }
    /* 枝は「ひとつづきの鎖」ごとに 暗→中→明 の3層で描く(節ごとの段差を出さない) */
    var mainChild = new Int32Array(NN).fill(-1);
    for (i = 1; i < NN; i++) {
      var pm = PAR[i];
      if (grp[pm] !== grp[i]) continue;
      if (mainChild[pm] < 0 || RAD[i] > RAD[mainChild[pm]]) mainChild[pm] = i;
    }
    var chX = [], chY = [], chR = [], chZ = [], chOX = [], chOY = [];
    /* 先に子の枝、あとから親の枝を描く: 分かれ目の丸い端が親にかくれて、自然につながる */
    for (i = NN - 1; i >= 1; i--) {
      var pc = PAR[i];
      if (mainChild[pc] === i && pc !== 0) continue;   /* 鎖の途中 */
      var gch = boughs[grp[i]], c2 = gch.ctx, m2 = 0, cur = i;
      chX[0] = baseX + NX[pc]; chY[0] = baseY - NY[pc]; chR[0] = Math.min(RAD[pc], RAD[i] * 1.04); chZ[0] = NZ[pc]; m2 = 1;
      while (cur >= 0) { chX[m2] = baseX + NX[cur]; chY[m2] = baseY - NY[cur]; chR[m2] = RAD[cur]; chZ[m2] = NZ[cur]; m2++; cur = mainChild[cur]; }
      var k2c;
      for (k2c = 0; k2c < m2; k2c++) {
        var ka = k2c > 0 ? k2c - 1 : 0, kb = k2c < m2 - 1 ? k2c + 1 : m2 - 1;
        var tx0 = chX[kb] - chX[ka], ty0 = chY[kb] - chY[ka], tl0 = Math.sqrt(tx0 * tx0 + ty0 * ty0) || 1;
        var nx0 = -ty0 / tl0, ny0 = tx0 / tl0, dd0 = nx0 * L2[0] + ny0 * L2[1];
        chOX[k2c] = nx0 * dd0; chOY[k2c] = ny0 * dd0;
      }
      c2.lineCap = 'round';
      var pass;
      for (pass = 0; pass < 3; pass++) {
        for (k2c = 1; k2c < m2; k2c++) {
          var r = (chR[k2c] + chR[k2c - 1]) * 0.5, z = chZ[k2c];
          if (r < 1.7) {
            if (pass > 0) continue;
            c2.strokeStyle = shade([62, 40, 44], z); c2.lineWidth = r * 2;
            c2.beginPath(); c2.moveTo(chX[k2c - 1], chY[k2c - 1]); c2.lineTo(chX[k2c], chY[k2c]); c2.stroke();
            continue;
          }
          if (pass === 2 && r <= 2.4) continue;
          var of = pass === 0 ? 0 : pass === 1 ? r * 0.24 : r * 0.52;
          c2.strokeStyle = shade(pass === 0 ? [40, 29, 32] : pass === 1 ? [76, 58, 56] : [124, 102, 92], z);
          c2.lineWidth = pass === 0 ? r * 2 : pass === 1 ? r * 1.42 : r * 0.6;
          c2.globalAlpha = pass === 2 ? 0.7 : 1;
          c2.beginPath();
          c2.moveTo(chX[k2c - 1] + chOX[k2c - 1] * of, chY[k2c - 1] + chOY[k2c - 1] * of);
          c2.lineTo(chX[k2c] + chOX[k2c] * of, chY[k2c] + chOY[k2c] * of);
          c2.stroke();
        }
      }
      c2.globalAlpha = 1;
    }
    /* 樹皮: 桜らしい横じまの皮目と、たてのすじ */
    var brng = S.makeRng(seed + 31);
    for (i = 1; i < NN; i++) {
      var r2 = RAD[i]; if (r2 < 4.6) continue;
      var p2 = PAR[i], g2 = boughs[grp[i]], c3 = g2.ctx;
      var ax0 = baseX + NX[p2], ay0 = baseY - NY[p2], ax1 = baseX + NX[i], ay1 = baseY - NY[i];
      var dx3 = ax1 - ax0, dy3 = ay1 - ay0, l3 = Math.sqrt(dx3 * dx3 + dy3 * dy3) || 1;
      var tx = dx3 / l3, ty = dy3 / l3, pxn = -ty, pyn = tx;
      var nl2 = Math.round(r2 * 0.16 + brng.range(0, 1.3));
      c3.lineCap = 'round';
      for (j = 0; j < nl2; j++) {
        var al = brng(), a0 = brng.range(-0.86, 0.4), a1 = a0 + brng.range(0.18, 0.6);
        if (a1 > 0.9) a1 = 0.9;
        var mx0 = ax0 + dx3 * al, my0 = ay0 + dy3 * al;
        c3.strokeStyle = 'rgba(20,12,16,' + brng.range(0.2, 0.4).toFixed(2) + ')'; c3.lineWidth = brng.range(0.7, 1.5);
        c3.beginPath(); c3.moveTo(mx0 + pxn * a0 * r2, my0 + pyn * a0 * r2); c3.lineTo(mx0 + pxn * a1 * r2, my0 + pyn * a1 * r2); c3.stroke();
        c3.strokeStyle = 'rgba(176,150,136,' + brng.range(0.08, 0.2).toFixed(2) + ')'; c3.lineWidth = 0.7;
        c3.beginPath(); c3.moveTo(mx0 + pxn * a0 * r2 + tx * 1.3, my0 + pyn * a0 * r2 + ty * 1.3); c3.lineTo(mx0 + pxn * a1 * r2 + tx * 1.3, my0 + pyn * a1 * r2 + ty * 1.3); c3.stroke();
      }
      if (r2 > 9) {
        for (j = 0; j < 3; j++) {
          var off = brng.range(-0.8, 0.8) * r2;
          c3.strokeStyle = brng() < 0.6 ? 'rgba(18,10,14,0.22)' : 'rgba(150,128,116,0.14)'; c3.lineWidth = brng.range(0.6, 1.4);
          c3.beginPath(); c3.moveTo(ax0 + pxn * off, ay0 + pyn * off); c3.lineTo(ax1 + pxn * (off + brng.range(-1.5, 1.5)), ay1 + pyn * (off + brng.range(-1.5, 1.5))); c3.stroke();
        }
      }
    }
    /* つぼみ: 房の位置ごとに、小枝と濃い紅色の粒 */
    for (i = 0; i < NS; i++) {
      var gs = boughs[SG[i]], c4 = gs.ctx, nn2 = sn[i];
      var bx2 = baseX + NX[nn2], by2 = baseY - NY[nn2];
      c4.strokeStyle = shade([66, 42, 46], SZ[i]); c4.lineWidth = 0.9; c4.lineCap = 'round';
      c4.beginPath(); c4.moveTo(bx2, by2); c4.lineTo(SX[i], SY[i]); c4.stroke();
      var nb = 2 + brng.int(3);
      for (j = 0; j < nb; j++) {
        var ba = brng.range(0, 6.2832), bd2 = brng.range(0.5, 3.6);
        var qx2 = SX[i] + Math.cos(ba) * bd2, qy2 = SY[i] + Math.sin(ba) * bd2;
        c4.fillStyle = shade(brng() < 0.5 ? [186, 70, 104] : [158, 56, 88], SZ[i] * 0.5);
        c4.beginPath(); c4.ellipse(qx2, qy2, 1.25, 2.0, ba + 1.57, 0, 6.2832); c4.fill();
        c4.fillStyle = 'rgba(244,150,176,0.75)';
        c4.fillRect(qx2 - 0.7, qy2 - 0.9, 0.9, 0.9);
      }
    }
    /* 幹は地面の高さで切る (根元は草でかくす) */
    var cc0 = boughs[0].ctx;
    cc0.globalCompositeOperation = 'destination-out'; cc0.fillStyle = '#000';
    cc0.fillRect(baseX - 300, baseY + 5, 600, 200);
    cc0.globalCompositeOperation = 'source-over';
    T.boughs = boughs;
    var cb = [1e9, 1e9, -1e9, -1e9];
    for (i = 0; i < NS; i++) { if (SX[i] < cb[0]) cb[0] = SX[i]; if (SY[i] < cb[1]) cb[1] = SY[i]; if (SX[i] > cb[2]) cb[2] = SX[i]; if (SY[i] > cb[3]) cb[3] = SY[i]; }
    T.crown = [cb[0] - 40, cb[1] - 40, cb[2] - cb[0] + 80, cb[3] - cb[1] + 80];
    T.drawOrder = boughs.slice(1).sort(function (a, b) { return a.z - b.z; });
    T.nodeCount = NN;
    /* 幹の形 (影やあたり判定用) */
    T.trunkTopY = baseY - forkH; T.lean = lean;
    return T;
  };

  /* 房を枝のレイヤーへ焼きこむ */
  S.stampSite = function (T, atlases, i) {
    var atlas = atlases[T.SP[i]] || atlases[0];
    var g = T.boughs[T.SG[i]], c = g.ctx, d = T.density, cell = atlas.cell, ad = atlas.density;
    var s = T.SSC[i], cs = Math.cos(T.SROT[i]) * s, sn = Math.sin(T.SROT[i]) * s;
    c.setTransform(cs * d, sn * d, -sn * d, cs * d, (T.SX[i] - g.ox) * d, (T.SY[i] - g.oy) * d);
    c.drawImage(atlas.canvas, T.SV[i] * cell * ad, T.SLV[i] * cell * ad, cell * ad, cell * ad, -cell / 2, -cell / 2, cell, cell);
    c.setTransform(d, 0, 0, d, -g.ox * d, -g.oy * d);
  };

  /* 木を描く。枝ぶりごとに少しだけ回して風のゆれを出す。kk = 仮想1px あたりの実ピクセル */
  S.drawTree = function (ctx, T, atlases, kk) {
    var atlas = atlases[0];
    var B = T.boughs, od = T.drawOrder, cell = atlas.cell, ad = atlas.density, i, coreDone = false;
    var cpx = cell * ad;
    for (i = 0; i <= od.length; i++) {
      var g = i < od.length ? od[i] : null;
      if (!coreDone && (!g || g.z >= 0)) { coreDone = true; drawLayer(B[0]); }
      if (g) drawLayer(g);
    }
    ctx.setTransform(kk, 0, 0, kk, 0, 0);
    ctx.globalAlpha = 1;
    function drawLayer(g) {
      var a = g.core ? 0 : g.ang;
      if (a > 0.0004 || a < -0.0004) {
        var c = Math.cos(a), s = Math.sin(a);
        ctx.setTransform(kk * c, kk * s, -kk * s, kk * c, kk * (g.px - g.px * c + g.py * s), kk * (g.py - g.px * s - g.py * c));
      } else ctx.setTransform(kk, 0, 0, kk, 0, 0);
      ctx.drawImage(g.canvas, g.ox, g.oy, g.w, g.h);
      /* ひらきかけの房 (ふくらんで ぽんと開く) */
      var an = g.anim, n = an.length;
      for (var k = 0; k < n; k++) {
        var si = an[k], t = T.at[si] / 0.62;
        if (t > 1) t = 1;
        var sc = T.SSC[si] * (0.18 + 0.82 * S.easeOutBack(t)) * kk, r = T.SROT[si];
        var cs = Math.cos(r) * sc, sn = Math.sin(r) * sc;
        ctx.globalAlpha = t < 0.25 ? t * 4 : 1;
        ctx.setTransform(cs, sn, -sn, cs, T.SX[si] * kk, T.SY[si] * kk);
        ctx.drawImage((atlases[T.SP[si]] || atlas).canvas, T.SV[si] * cpx, T.SLV[si] * cpx, cpx, cpx, -cell / 2, -cell / 2, cell, cell);
      }
      if (n) ctx.globalAlpha = 1;
    }
  };
})();
