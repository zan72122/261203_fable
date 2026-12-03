/* scene.js — 世界の形（ダム・峡谷・湖・太陽・カメラ）。メインスレッド / Worker 共用
 *
 * 単位はメートル。x: 右岸方向, y: 上, z: 上流方向。
 * アーチダムは原点を中心とする円弧（上流へ凸）。堤高 186m（黒部ダムと同じ）。
 */
(function (g) {
  'use strict';
  const U = g.U;
  const S = {};

  /* ---------------- ダム ---------------- */
  S.RU = 260;          // 上流面の半径
  S.RD_TOP = 252;      // 下流面（天端）の半径
  S.RD_SPAN = 32;      // 下流面の張り出し（基部で 220）
  S.CREST = 186;       // 天端標高
  S.LAKE = 178;        // 湖面
  S.POOL = 2.0;        // 減勢池の水面

  S.faceR = function (y) {
    const t = 1 - y / 186;
    return 252 - 32 * Math.pow(t < 0 ? 0 : t, 1.25);
  };
  S.faceY = function (r) {
    if (r >= 252) return 186;
    if (r <= 220) return 0;
    return 186 * (1 - Math.pow((252 - r) / 32, 0.8));
  };

  /* 放水口（2門）。th は円弧上の角度 */
  S.BW = 16.3;         // ブロック幅（収縮目地の間隔）
  S.UA = 240;          // 弧長換算の半径
  S.OUT_Y0 = 88;
  S.OUT_Y1 = 103;
  S.OUT_HW = 6.4;
  S.OUTLETS = [{ th: -S.BW / S.UA }, { th: S.BW / S.UA }];

  /* ---------------- カメラ（水平カメラ＋縦シフト。鉛直線は鉛直のまま） ----------------
   * 視点の位置と向きは 1 つだけ。画面は「像面」（前方 1m の平面）の一部を切り出したもの。
   * 像面座標 (tx, ty) = (右, 上) / 前方距離。切り出し view = { ux, uy: 画面中央の像面座標, F: 像面 1 単位の画素数 }
   * 切り出しどうしは拡大と平行移動だけで重なるので、別々に描いた背景を動かしてもずれない。
   */
  S.CAM = { px: 345, py: 300, pz: -680, yaw: -30.0 * Math.PI / 180 };
  (function () {
    S.CAM.fx = Math.sin(S.CAM.yaw); S.CAM.fz = Math.cos(S.CAM.yaw);
    S.CAM.rx = S.CAM.fz; S.CAM.rz = -S.CAM.fx;
  })();

  /* 切り出し view → 画面のカメラ */
  S.camFrom = function (W, H, F, cx, hy) {
    const C = S.CAM;
    return { W: W, H: H, F: F, cx: cx, hy: hy, px: C.px, py: C.py, pz: C.pz, fx: C.fx, fz: C.fz, rx: C.rx, rz: C.rz };
  };
  S.makeCamera = function (W, H, view) {
    return S.camFrom(W, H, view.F, W * 0.5 - view.F * view.ux, H * 0.5 + view.F * view.uy);
  };
  /* 世界 → 像面。out[0]=tx, out[1]=ty, out[2]=前方距離 */
  S.toPlane = function (x, y, z, out) {
    const C = S.CAM, dx = x - C.px, dz = z - C.pz;
    const zc = dx * C.fx + dz * C.fz;
    out[0] = (dx * C.rx + dz * C.rz) / zc;
    out[1] = (y - C.py) / zc;
    out[2] = zc;
    return out;
  };
  /* 像面の矩形 r = [x0, y0, x1, y1]（y は上向き）が画面に収まる切り出し */
  S.fitView = function (W, H, r) {
    const hw = (r[2] - r[0]) * 0.5, hh = (r[3] - r[1]) * 0.5;
    return { ux: (r[0] + r[2]) * 0.5, uy: (r[1] + r[3]) * 0.5, F: Math.min(W / (2 * hw), H / (2 * hh)) };
  };
  /* 世界 → 画面。out[0]=sx, out[1]=sy, out[2]=奥行き zc */
  S.project = function (c, x, y, z, out) {
    const dx = x - c.px, dz = z - c.pz;
    const zc = dx * c.fx + dz * c.fz;
    const xc = dx * c.rx + dz * c.rz;
    out[0] = c.cx + c.F * xc / zc;
    out[1] = c.hy - c.F * (y - c.py) / zc;
    out[2] = zc;
    return out;
  };

  /* ---------------- 太陽 ----------------
   * 対日点（太陽のちょうど反対）は視点から見て右下。そこから 42° の輪の上に、
   * ダムの水煙と下流の 3 つの滝の水煙がおおよそ並ぶ位置に太陽を置く（それで虹が水煙の中に出る）。
   */
  S.SUN_EL = 44 * Math.PI / 180;
  S.ANTI_AZ = 14 * Math.PI / 180;       // 対日点の方位（+z から右回り）
  (function () {
    const az = S.ANTI_AZ;
    const ce = Math.cos(S.SUN_EL), se = Math.sin(S.SUN_EL);
    S.Lx = -Math.sin(az) * ce; S.Ly = se; S.Lz = -Math.cos(az) * ce;   // 太陽へ向かう単位ベクトル
  })();

  /* ---------------- 下流の川：ダム直下の水路と、段差（落差）の連なり ----------------
   * 減勢池からあふれた水は水路を下り、3 つの段差で滝になって、そのつど滝つぼに落ちる。
   * 川は z の減る向き（下流）へ流れる。z ごと（0.5m 刻み）の表に
   *   中心線の x / 水路の底 / 静水面（滝つぼ・下流の淵。無ければ NaN）/ 水路の半幅 / 段丘面の高さ / 崖らしさ
   * を持つ。地形・水・描画のすべてがこの表を引く。
   */
  const RZ0 = 74, RZ1 = -640, RDZ = 0.5, RN = Math.round((RZ0 - RZ1) / RDZ) + 1;
  const rXC = new Float32Array(RN), rBED = new Float32Array(RN), rLV = new Float32Array(RN);
  const rWC = new Float32Array(RN), rTER = new Float32Array(RN), rTERS = new Float32Array(RN), rTERB = new Float32Array(RN), rCL = new Float32Array(RN);
  const rS = new Float32Array(RN), rHX = new Float32Array(RN), rHZ = new Float32Array(RN);
  S.WEIR_Z = 64;                 // 減勢池の出口（ここから水路）
  S.POOL0_LIP = 1.35;            // 出口の堰の高さ
  /* 段差。z: 落ち口, top: 落ち口の水路の底, lv: 滝つぼの水面, len: 滝つぼの長さ */
  S.DROPS = [
    { z: -30, top: -2.6, lv: -26, len: 34 },
    { z: -152, top: -31.4, lv: -60, len: 34 },
    { z: -266, top: -65.6, lv: -102, len: 70 }
  ];
  (function () {
    // 中心線（z → x）：ゆるい S 字
    const cz = [74, 40, 0, -40, -90, -140, -190, -240, -290, -340, -420, -520, -640];
    const cx = [0, -1, -6, -12, -14, -9, 2, 13, 19, 18, 8, -8, -30];
    function cat(z) {
      let k = 0;
      while (k < cz.length - 2 && z < cz[k + 1]) k++;
      const t = (cz[k] - z) / (cz[k] - cz[k + 1]);
      const p0 = cx[Math.max(0, k - 1)], p1 = cx[k], p2 = cx[k + 1], p3 = cx[Math.min(cx.length - 1, k + 2)];
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    const D = S.DROPS;
    for (let i = 0; i < RN; i++) {
      const z = RZ0 - i * RDZ;
      rXC[i] = cat(z);
      let bed, lv = NaN, wc = 10, ter, cl = 0;
      if (z >= S.WEIR_Z) {                       // 減勢池の出口の堰
        bed = S.POOL0_LIP; wc = 13; ter = 3.6;
      } else if (z > D[0].z) {                   // 水路 1
        const t = (S.WEIR_Z - z) / (S.WEIR_Z - D[0].z);
        bed = S.POOL0_LIP - 0.3 + (D[0].top - S.POOL0_LIP + 0.3) * t; ter = bed + 2.1;
        wc = 10 + 3 * U.sstep(S.WEIR_Z - 8, S.WEIR_Z, z);
      } else {
        // どの段差の下か
        let k = 0;
        while (k < D.length - 1 && z <= D[k + 1].z) k++;
        const dr = D[k], zb = dr.z - 3.6, zEnd = zb - dr.len;
        const next = D[k + 1];
        if (z > zb) {                            // 崖（落ち口 → 滝つぼ）
          const t = U.sstep(dr.z, zb, z);
          const upB = dr.top, loB = dr.lv - 4.8;
          bed = upB + (loB - upB) * t;
          ter = (upB + 2.1) + (dr.lv + 1.9 - upB - 2.1) * t;
          wc = 10 + 13 * t;
          cl = 1;
          if (z < dr.z - 2.2) lv = dr.lv;
        } else if (!next || z > zEnd) {           // 滝つぼ（最後は下流の淵へつながる）
          lv = dr.lv;
          if (!next) {
            const t = U.sstep(zb - 30, zb - 90, z);
            const rb = dr.lv - 1.6 - (zb - 90 - z) * 0.012;
            bed = (dr.lv - 4.8) + (Math.min(rb, dr.lv - 1.6) - dr.lv + 4.8) * t;
            lv = dr.lv - Math.max(0, (zb - 90 - z) * 0.012);
            wc = 23 + 5 * t; ter = lv + 2.0;
          } else {
            const t = U.sstep(zEnd + 12, zEnd, z);      // 出口へ向けて浅く狭く
            bed = (dr.lv - 4.8) + (dr.lv - 0.35 - dr.lv + 4.8) * t;
            wc = 23 - 13 * t; ter = dr.lv + 1.9;
          }
        } else {                                   // 次の水路
          const t = (zEnd - z) / (zEnd - next.z);
          bed = dr.lv - 0.35 + (next.top - dr.lv + 0.35) * t; ter = bed + 2.1;
        }
      }
      rBED[i] = bed; rLV[i] = lv; rWC[i] = wc; rTER[i] = ter; rCL[i] = cl;
    }
    // 段丘面のぼかし版（斜面へ行くほど段差をなだらかにする。B は谷全体の下がり方）
    const blur = function (src, dst, R) {
      for (let i = 0; i < RN; i++) {
        let s = 0, n = 0;
        for (let j = -R; j <= R; j += 2) { const k = Math.min(RN - 1, Math.max(0, i + j)); s += src[k]; n++; }
        dst[i] = s / n;
      }
    };
    blur(rTER, rTERS, 60);
    const tmp = new Float32Array(RN);
    blur(rTER, tmp, 160);
    blur(tmp, rTERB, 160);
    // 川に沿った距離 s と、下流向きの単位ベクトル
    let acc = 0;
    for (let i = 0; i < RN; i++) {
      const j = Math.min(RN - 1, i + 1), h = Math.max(0, i - 1);
      const dx = rXC[j] - rXC[h], dz = -(j - h) * RDZ;
      const l = Math.hypot(dx, dz) || 1;
      rHX[i] = dx / l; rHZ[i] = dz / l;
      if (i > 0) acc += Math.hypot(rXC[i] - rXC[i - 1], RDZ);
      rS[i] = acc;
    }
    // 堰を s=0 にそろえる
    const s0 = rS[Math.round((RZ0 - S.WEIR_Z) / RDZ)];
    for (let i = 0; i < RN; i++) rS[i] -= s0;
  })();
  /* 表の引き方（z から添字と補間係数） */
  let ri = 0, rf = 0;
  function rIdx(z) {
    let f = (RZ0 - z) / RDZ;
    if (f < 0) f = 0; else if (f > RN - 1.001) f = RN - 1.001;
    ri = f | 0; rf = f - ri;
  }
  function rGet(T) { return T[ri] + (T[ri + 1] - T[ri]) * rf; }
  S.riverX = function (z) { rIdx(z); return rGet(rXC); };
  S.riverS = function (z) { rIdx(z); return rGet(rS); };
  S.riverBed = function (z) { rIdx(z); return rGet(rBED); };
  S.riverWc = function (z) { rIdx(z); return rGet(rWC); };
  S.riverHead = function (z, o) { rIdx(z); o[0] = rGet(rHX); o[1] = rGet(rHZ); return o; };
  /* 静水面（滝つぼ・淵）。無ければ NaN */
  S.riverLv = function (z) { rIdx(z); const a = rLV[ri], b = rLV[ri + 1]; return a === a && b === b ? a + (b - a) * rf : (rf < 0.5 ? a : b); };
  /* s（川に沿った距離）→ z。s は z について単調 */
  S.zOfS = function (s) {
    let lo = 0, hi = RN - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rS[m] < s) lo = m; else hi = m; }
    const t = (s - rS[lo]) / Math.max(1e-6, rS[hi] - rS[lo]);
    return RZ0 - (lo + Math.min(1, Math.max(0, t))) * RDZ;
  };
  S.RIVER_Z0 = RZ0; S.RIVER_Z1 = RZ1;

  /* 川の帯の高さ（水路の底〜段丘面）。gBed: 河床らしさ, gCl: 崖らしさ, gTer: 段丘面の基準高, gTerS: ぼかし版 */
  let gBed = 0, gCl = 0, gTer = 0, gTerS = 0, gTerB = 0, gLv = NaN, gRef = 0, gWet = 0;
  /* 段丘の外：段差は斜面を登るにつれてなだらかになり、谷全体がゆっくり下がっていく */
  function sideRef(din) {
    const r = gTer + (gTerS - gTer) * U.sstep(0, 25, din);
    return r + (gTerB - r) * U.sstep(15, 110, din);
  }
  function riverFloor(x, z, d) {
    // 落ち口の線は水路の中ではまっすぐ、外では岩らしくぎざぎざ
    rIdx(z);
    const wc0 = rGet(rWC);
    const wig = (U.vnoise(x / 6.5 + 3.1, 1.7) - 0.5) * 6.5 + (U.vnoise(x / 2.1, 5.3) - 0.5) * 1.6;
    const ze = z + wig * U.sstep(wc0 * 0.55, wc0 * 1.25, d);
    rIdx(ze);
    const bed = rGet(rBED), wc = rGet(rWC), ter = rGet(rTER);
    gCl = rGet(rCL);
    gTer = ter; gTerS = rGet(rTERS); gTerB = rGet(rTERB);
    { const a = rLV[ri], b = rLV[ri + 1]; gLv = a === a && b === b ? a + (b - a) * rf : (rf < 0.5 ? a : b); }
    let h;
    if (d < wc) {
      const u = d / wc;
      h = bed + (ter - 0.6 - bed) * u * u * u;
      gBed = U.sstep(1.0, 0.75, u);
    } else if (d < wc + 5) {
      h = ter - 0.6 + 0.6 * U.sstep(wc, wc + 5, d);
      gBed = 0;
    } else {
      h = ter + (d - wc - 5) * 0.05;
      gBed = 0;
    }
    return h;
  }

  /* ---------------- 地形 ---------------- */
  function axisX(z) {
    if (z < 74) return S.riverX(z);
    if (z <= 300) return 0;
    const t = z - 300;
    return -0.36 * t * t / (t + 250);
  }
  S.axisX = axisX;

  /* 谷の断面のパラメータ（床の半幅 w, 斜面の広がり Ds, 床の高さ fl） */
  let vW = 30, vDs = 175, vFl = 0;
  function valleyParams(z) {
    if (z > 262) {
      vW = 30 + Math.min(70, (z - 262) * 0.06);
      vDs = 175 + Math.min(150, (z - 262) * 0.075);
      vFl = 12 * U.sstep(262, 330, z) + (z - 262) * 0.06;   // 床は段差なく上がる（段差は森の縦すじに見える）
    } else {
      vW = z < 74 ? 30 + 16 * U.sstep(74, 20, z) : 30;     // 下流は段丘のぶん床が広い
      vDs = z < 120 ? 175 + (120 - z) * 1.0 : 175;      // ダムの下流で谷が開ける
      vFl = 0;
    }
  }
  function sideH(d) {
    let side = 186 * Math.pow(d / vDs, 0.95);
    if (side > 230) side = 230 + 330 * (1 - Math.exp(-(side - 230) / 330));
    return side;
  }

  /* 谷の滑らかな断面（ノイズなし）。ダムの接地影などに使う */
  function valleyBase(x, z) {
    valleyParams(z);
    const dd = Math.abs(x - axisX(z));
    let d = dd - vW;
    const din = d;
    if (d < 0) d = 0;
    let h = vFl + sideH(d);
    if (z < 74) {
      const wB = U.sstep(74, 60, z);
      const rfh = riverFloor(x, z, dd);
      if (din < 0) h += (rfh - h) * wB;
      else h += sideRef(din) * wB;
    }
    return h;
  }
  /* 水面（減勢池・滝つぼ・淵）。無ければ NaN */
  S.waterLevel = function (x, z) {
    if (z > S.WEIR_Z) return z < 240 && x * x + z * z < 52000 ? S.POOL : NaN;
    const dd = Math.abs(x - axisX(z));
    if (dd > 40) return NaN;
    riverFloor(x, z, dd);
    return gLv;
  };
  S.valleyBase = valleyBase;

  /* 地面の高さ（樹冠なし）。o: オクターブ数（LOD） */
  let gRock = 0;       // 直近の ground() での岩っぽさ 0..1
  let gCav = 0.5;      // 岩のくぼみ具合（陰影用）
  function ground(x, z, o) {
    valleyParams(z);
    const up = z > 262;
    const ax = axisX(z);
    let d = Math.abs(x - ax) - vW;
    const din = d;
    if (d < 0) d = 0;
    const side = sideH(d);

    // 山並み
    const m = U.ridged(x / 820 + 3.1, z / 820 + 7.7, o > 3 ? 5 : 3);
    const above = side > 170 ? side - 170 : 0;
    let h = vFl + (side - above) + above * (0.42 + 1.45 * m);
    if (z > 1400) h += U.sstep(1400, 4200, z) * 170 * m;

    // 中規模の起伏
    const k = U.sstep(3, 60, side);
    const n1 = U.fbm(x / 85 + 11.1, z / 85 + 2.2, o);
    h += (n1 - 0.5) * 52 * k;
    // 岩場マスク：谷の下部・ダム取付部・ところどころの露岩
    const n3 = U.fbm(x / 130 + 40.3, z / 130 + 17.9, 3);
    const nearDam = U.sstep(120, 30, Math.abs(Math.hypot(x, z) - 240)) * U.sstep(330, 262, z);
    const lowR = z < 74 ? 0.30 * (0.35 + 0.65 * U.sstep(-60, 74, z)) : 0.30;      // 下流の斜面は草木が多め
    const rock = U.sstep(0.50, 0.62, n3 * 0.72 + nearDam * 0.26 + U.sstep(85, 15, side) * lowR + U.sstep(430, 700, h) * 0.3);
    gRock = rock;
    if (rock > 0.01) {
      // 岩：鋭い尾根と溝、岩棚
      const rg = U.ridged(x / 44 + 5.5, z / 44 + 2.9, o > 3 ? 4 : 3);
      h += (rg - 0.38) * 30 * rock * k;
      const tq = h / 15 + n1 * 1.7, tf = tq - Math.floor(tq);
      const ts = tf * tf * (3 - 2 * tf);
      h += (ts - tf) * 15 * 0.85 * rock * k;
      gCav = rg;
    } else gCav = 0.5;
    const n2 = U.fbm(x / 19 + 1.7, z / 19 + 8.4, o > 3 ? 4 : 2);
    h += (n2 - 0.5) * (7 + 9 * rock) * k;
    if (o > 3) {
      const n4 = U.fbm(x / 4.6 + 4.4, z / 4.6 + 9.9, 3);
      h += (n4 - 0.5) * (1.2 + 4.2 * rock) * k;
      gCav = gCav * 0.6 + n4 * 0.25 + n2 * 0.15;
    }

    // 谷底：河原の石と減勢池
    if (din < 26) {
      const fk = U.sstep(26, 0, din);
      const bould = U.fbm(x / 6.5 + 3.3, z / 6.5 + 1.2, 3);
      const bar = U.fbm(x / 31 + 7.7, z / 47 + 3.1, 2);
      h += fk * ((bould - 0.45) * 6.0 + (bar - 0.33) * 10);
      if (!up) {
        // 減勢池（ダム直下〜放水の落下点まで）
        const pz = U.sstep(70, 105, z) * U.sstep(238, 216, z);
        const pxw = U.sstep(36, 17, Math.abs(x + 2 + (z - 150) * 0.03));
        h -= pz * pxw * (10 + 5 * fk);
      }
    }
    gRef = up ? S.LAKE : 0; gBed = 0; gLv = NaN; gWet = up ? S.LAKE : S.POOL;
    // 下流：段丘と水路と崖（減勢池の出口から下）
    if (z < 74) {
      const dd = Math.abs(x - ax);
      const rfh = riverFloor(x, z, dd);
      const wB = U.sstep(74, 60, z);
      if (din < 0) {
        const nb = U.fbm(x / 3.1 + 2.2, z / 3.1 + 5.1, 2) - 0.5;
        const nt = U.fbm(x / 13 + 7.2, z / 13 + 1.1, 2) - 0.5;
        const hf = rfh + nb * (0.5 + 1.0 * (1 - gBed)) + nt * 2.6 * (1 - gBed) * U.sstep(0.6, 0, gCl);
        h += (hf - h) * wB;
        gRef = gTer * wB;
      } else {
        const ref = sideRef(din) * wB;
        h += ref;
        gRef = ref;
        gBed = 0;
      }
      gBed *= wB;
      gWet = gLv === gLv ? gLv : -1e9;
      if (gCl > 0 && din < 24) {
        const c = gCl * U.sstep(24, 0, din) * wB;
        if (c > gRock) gRock = c;
        gCav = gCav * 0.5 + 0.5 * U.fbm(x / 3 + 1.1, z / 3 + 2.7, 2);
      }
      if (gBed > 0.02 && gRock > 0.3) gRock = 0.3 + (gRock - 0.3) * (1 - gBed);
    }
    return h;
  }
  S.ground = ground;

  /* 樹冠。戻り値: 樹冠の高さ（m）。tId に樹種・個体の乱数を残す */
  let tId = 0;
  const TC = 6.2;
  function canopy(x, z, dens) {
    const gx = x / TC - 0.5, gz = z / TC - 0.5;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    let best = 0;
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const cx = ix + i, cz = iz + j;
        const h1 = U.hash2(cx, cz);
        if (h1 > dens) continue;
        const h2 = U.hash2(cx + 71, cz - 13);
        const h3 = U.hash2(cx - 37, cz + 59);
        const tx = (cx + 0.5 + (h2 - 0.5) * 0.8) * TC;
        const tz = (cz + 0.5 + (h3 - 0.5) * 0.8) * TC;
        const hh = h1 / dens;                 // 0..1 個体差
        const R = 2.5 + 1.5 * h3;
        const dx = x - tx, dz = z - tz;
        const dd = Math.sqrt(dx * dx + dz * dz) / R * (0.78 + 0.44 * U.vnoise(x * 0.85 + cx * 3.1, z * 0.85 + cz * 1.7));
        if (dd < 1) {
          const conifer = h2 < 0.5;
          const Ht = conifer ? 8 + 7 * hh : 6 + 4.5 * hh;
          const v = conifer ? Ht * (1 - dd) : Ht * (1 - dd * dd * dd);
          if (v > best) { best = v; tId = h2; }
        }
      }
    }
    if (best > 0) best *= 0.8 + 0.4 * U.vnoise(x * 1.1 + 3.3, z * 1.1 + 7.1);
    return best;
  }

  /* シーン全体の高さ。S.mat: 0=地面/樹木 1=ダム 2=湖 3=減勢池
     S.tree: 樹冠高, S.tid: 個体乱数, S.rock: 岩っぽさ */
  S.mat = 0; S.tree = 0; S.tid = 0; S.rock = 0; S.cav = 0.5; S.gh = 0; S.wl = 2; S.bed = 0; S.ref = 0;
  S.TREE_FAR = 1500;
  S.sceneH = function (x, z, o, zc) {
    let h = ground(x, z, o);
    S.mat = 0; S.tree = 0; S.rock = gRock; S.cav = gCav; S.bed = gBed; S.ref = gRef; S.wref = gWet;
    const r2 = x * x + z * z;
    // ダム本体
    if (z > 120 && r2 < 67600 && r2 > 48400 && x * x < 2.4 * z * z) {      // 両端は 57° まで（その先は山に埋まる）
      const r = Math.sqrt(r2);
      const hd = S.faceY(r);
      if (hd > h) { S.mat = 1; return hd; }
    }
    // 湖
    if (z > 60 && r2 >= 67600 && h < S.LAKE) { S.mat = 2; S.gh = h; return S.LAKE; }
    // 減勢池
    if (z > S.WEIR_Z && z < 240 && r2 < 52000 && h < S.POOL) { S.mat = 3; S.gh = h; S.wl = S.POOL; return S.POOL; }
    // 滝つぼ・下流の淵
    if (z <= S.WEIR_Z && gLv === gLv && h < gLv) { S.mat = 3; S.gh = h; S.wl = gLv; return gLv; }
    // 樹木
    if (zc < S.TREE_FAR && gRock < 0.62) {
      const dens = (0.92 - gRock * 1.4) * U.sstep(S.TREE_FAR, S.TREE_FAR * 0.7, zc);
      // 水際と谷底には生えない
      const vb = h - gRef;
      if (dens > 0.05 && vb > 9) {
        const t = canopy(x, z, dens);
        if (t > 0) { S.tree = t; S.tid = tId; h += t; }
      }
    }
    return h;
  };

  /* ---------------- 影マップ（高さ場を太陽方向へ掃引） ---------------- */
  const SM = { x0: -620, z0: -700, cs: 4, nx: 310, nz: 263, E: null };
  S.buildShadow = function () {
    if (SM.E) return SM;
    const nx = SM.nx, nz = SM.nz, cs = SM.cs;
    const Hh = new Float32Array(nx * nz), Sh = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        Hh[j * nx + i] = S.sceneH(SM.x0 + i * cs, SM.z0 + j * cs, 3, 1e9);
      }
    }
    // 太陽は -z, +x 側。z の小さい行から順に伝播
    const lh = Math.hypot(S.Lx, S.Lz);
    const sx = (S.Lx / -S.Lz);                    // 1 行（-z）進むごとの x のずれ（セル）
    const drop = cs * Math.sqrt(1 + sx * sx) * (S.Ly / lh);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        let s = -1e9;
        if (j > 0) {
          const fi = i + sx;
          const i0 = Math.floor(fi), f = fi - i0;
          if (i0 >= 0 && i0 + 1 < nx) {
            const a = Sh[(j - 1) * nx + i0], b = Sh[(j - 1) * nx + i0 + 1];
            s = a + (b - a) * f - drop;
          }
        }
        const h = Hh[j * nx + i];
        Sh[j * nx + i] = s > h ? s : h;
      }
    }
    const E = new Float32Array(nx * nz);
    for (let k = 0; k < E.length; k++) E[k] = Sh[k] - Hh[k];
    SM.E = E;
    return SM;
  };
  /* 地表点 (x,z) の日なた度 0..1 */
  S.sunlit = function (x, z) {
    const E = SM.E;
    const fi = (x - SM.x0) / SM.cs, fj = (z - SM.z0) / SM.cs;
    const i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i + 1 >= SM.nx || j + 1 >= SM.nz) return 1;
    const u = fi - i, v = fj - j, k = j * SM.nx + i;
    const a = E[k] + (E[k + 1] - E[k]) * u;
    const b = E[k + SM.nx] + (E[k + SM.nx + 1] - E[k + SM.nx]) * u;
    const e = a + (b - a) * v;
    return 1 - U.sstep(0.4, 5, e);
  };

  g.S = S;
})(typeof self !== 'undefined' ? self : this);
