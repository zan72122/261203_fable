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

  /* ---------------- カメラ（水平カメラ＋縦シフト。鉛直線は鉛直のまま） ---------------- */
  S.CAM = { px: 162.8, py: 231.6, pz: -195.3, yaw: -21.0 * Math.PI / 180 };

  S.makeCamera = function (W, H) {
    const F = Math.min(1.2 * H, 0.9 * W);
    const c = {
      W: W, H: H, F: F,
      cx: W * 0.5,
      hy: H * 0.5 - 0.2833 * F,
      px: S.CAM.px, py: S.CAM.py, pz: S.CAM.pz,
      fx: Math.sin(S.CAM.yaw), fz: Math.cos(S.CAM.yaw)
    };
    c.rx = c.fz; c.rz = -c.fx;
    return c;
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

  /* ---------------- 太陽 ---------------- */
  S.SUN_EL = 63 * Math.PI / 180;      // 夏の正午前後。主虹の頂点が水煙の高さに来る
  S.SUN_DAZ = -6 * Math.PI / 180;      // 対日点はカメラ正面から 6°左
  (function () {
    const az = S.CAM.yaw + S.SUN_DAZ;  // 対日点の方位
    const ce = Math.cos(S.SUN_EL), se = Math.sin(S.SUN_EL);
    S.Lx = -Math.sin(az) * ce; S.Ly = se; S.Lz = -Math.cos(az) * ce;   // 太陽へ向かう単位ベクトル
  })();

  /* ---------------- 地形 ---------------- */
  function axisX(z) {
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
      vW = 30;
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
    let d = Math.abs(x - axisX(z)) - vW;
    if (d < 0) d = 0;
    return vFl + sideH(d);
  }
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
    const rock = U.sstep(0.50, 0.62, n3 * 0.72 + nearDam * 0.26 + U.sstep(85, 15, side) * 0.30 + U.sstep(430, 700, h) * 0.3);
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
  S.mat = 0; S.tree = 0; S.tid = 0; S.rock = 0; S.cav = 0.5; S.gh = 0;
  S.TREE_FAR = 1500;
  S.sceneH = function (x, z, o, zc) {
    let h = ground(x, z, o);
    S.mat = 0; S.tree = 0; S.rock = gRock; S.cav = gCav;
    const r2 = x * x + z * z;
    // ダム本体
    if (z > -60 && r2 < 67600 && r2 > 48400) {
      const r = Math.sqrt(r2);
      const hd = S.faceY(r);
      if (hd > h) { S.mat = 1; return hd; }
    }
    // 湖
    if (z > 60 && r2 >= 67600 && h < S.LAKE) { S.mat = 2; S.gh = h; return S.LAKE; }
    // 減勢池
    if (z > 40 && z < 240 && r2 < 52000 && h < S.POOL) { S.mat = 3; S.gh = h; return S.POOL; }
    // 樹木
    if (zc < S.TREE_FAR && gRock < 0.62) {
      const dens = (0.92 - gRock * 1.4) * U.sstep(S.TREE_FAR, S.TREE_FAR * 0.7, zc);
      // 水際と谷底には生えない
      const vb = h - (z > 262 ? S.LAKE : 0);
      if (dens > 0.05 && vb > 9) {
        const t = canopy(x, z, dens);
        if (t > 0) { S.tree = t; S.tid = tId; h += t; }
      }
    }
    return h;
  };

  /* ---------------- 影マップ（高さ場を太陽方向へ掃引） ---------------- */
  const SM = { x0: -560, z0: -430, cs: 4, nx: 280, nz: 195, E: null };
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
