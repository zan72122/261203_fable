/* はねばし — 3Dの視点（船の上から／橋のたもとで待つ人から）。
   岸壁カメラの絵（作りおきの絵の重ね合わせ）とは別に、単純な透視カメラで毎フレーム形を描く。
   カメラは上下に傾けない（建物や柱がまっすぐ立って見える）。素の Canvas 2D のみ。 */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, lerp = HB.lerp, clamp = HB.clamp, MAT = HB.MAT;
  const V3 = HB.v3 = {};
  const HY = 0.58;                  // 水平線の高さ（画面の上から）
  const ZF = 67.8, ZB = 72.2;       // 橋の床の手前・奥のふち [m]
  V3.ZF = ZF; V3.ZB = ZB;

  /* ================= 画面の枠・カメラ ================= */
  const F = V3.frame = { px: 1, x0: 0, x1: 0, y0: 0, y1: 0, dw: 0, dh: 0, cw: 0, ch: 0 };
  V3.layout = function () {
    const v = HB.view;
    F.px = v.px; F.dw = v.dw; F.dh = v.dh; F.cw = v.cw; F.ch = v.ch;
    F.x0 = v.x0; F.x1 = v.x1; F.y0 = -v.dh * HY; F.y1 = v.dh * (1 - HY);
    if (V3.water) V3.water.init();
  };
  V3.setT = ctx => ctx.setTransform(F.px, 0, 0, F.px, -F.x0 * F.px, -F.y0 * F.px);

  const C = V3.cam = { x: 0, y: 5, z: 0, yaw: 0, f: 860, c: 1, s: 0, near: 0.3 };
  V3.setCam = function (x, y, z, yaw, f) {
    C.x = x; C.y = y; C.z = z; C.yaw = yaw; C.f = f || C.f; C.c = Math.cos(yaw); C.s = Math.sin(yaw);
  };
  let MIR = false;   // 水に映る形（上下を反転）を描いているとき
  const depth = V3.depth = (X, Z) => (X - C.x) * C.s + (Z - C.z) * C.c;
  const side = (X, Z) => (X - C.x) * C.c - (Z - C.z) * C.s;
  /* 1点を画面へ。o=[x, y, 1mあたりのpx]。カメラの後ろなら false */
  const PT = [0, 0, 0];
  function proj(X, Y, Z, o) {
    const dx = X - C.x, dz = Z - C.z, zc = dx * C.s + dz * C.c;
    if (zc < C.near) return false;
    o = o || PT; const k = C.f / zc;
    o[0] = (dx * C.c - dz * C.s) * k; o[1] = -((MIR ? -Y : Y) - C.y) * k; o[2] = k;
    return o;
  }
  V3.proj = proj;

  /* 多角形をパスに足す（手前の面で切る）。p=[X,Y,Z, X,Y,Z, ...] */
  const AX = new Float64Array(96), AY = new Float64Array(96), AZ = new Float64Array(96);
  const KX = new Float64Array(96), KY = new Float64Array(96), KZ = new Float64Array(96);
  function poly(ctx, p, n) {
    n = n || p.length / 3; let inN = 0;
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      const dx = p[j] - C.x, dz = p[j + 2] - C.z;
      AX[i] = dx * C.c - dz * C.s; AZ[i] = dx * C.s + dz * C.c; AY[i] = (MIR ? -p[j + 1] : p[j + 1]) - C.y;
      if (AZ[i] >= C.near) inN++;
    }
    if (!inN) return false;
    let X = AX, Y = AY, Z = AZ, m = n;
    if (inN < n) {
      m = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ai = AZ[i] >= C.near, aj = AZ[j] >= C.near;
        if (ai) { KX[m] = AX[i]; KY[m] = AY[i]; KZ[m] = AZ[i]; m++; }
        if (ai !== aj) { const u = (C.near - AZ[i]) / (AZ[j] - AZ[i]); KX[m] = AX[i] + (AX[j] - AX[i]) * u; KY[m] = AY[i] + (AY[j] - AY[i]) * u; KZ[m] = C.near; m++; }
      }
      X = KX; Y = KY; Z = KZ;
    }
    const f = C.f;
    ctx.moveTo(f * X[0] / Z[0], -f * Y[0] / Z[0]);
    for (let i = 1; i < m; i++) ctx.lineTo(f * X[i] / Z[i], -f * Y[i] / Z[i]);
    ctx.closePath();
    return true;
  }
  const Q = new Float64Array(96);
  function quad(ctx, a, b, c, d, e, f, g, h, i, j, k, l) {
    Q[0] = a; Q[1] = b; Q[2] = c; Q[3] = d; Q[4] = e; Q[5] = f; Q[6] = g; Q[7] = h; Q[8] = i; Q[9] = j; Q[10] = k; Q[11] = l;
    return poly(ctx, Q, 4);
  }
  /* 線分（手前で切る）。2点の画面座標と太さの係数を返す */
  const S0 = [0, 0, 0], S1 = [0, 0, 0];
  function clipSeg(X0, Y0, Z0, X1, Y1, Z1) {
    let d0 = depth(X0, Z0), d1 = depth(X1, Z1);
    if (d0 < C.near && d1 < C.near) return false;
    if (d0 < C.near) { const u = (C.near + 1e-4 - d0) / (d1 - d0); X0 += (X1 - X0) * u; Y0 += (Y1 - Y0) * u; Z0 += (Z1 - Z0) * u; }
    else if (d1 < C.near) { const u = (C.near + 1e-4 - d1) / (d0 - d1); X1 += (X0 - X1) * u; Y1 += (Y0 - Y1) * u; Z1 += (Z0 - Z1) * u; }
    proj(X0, Y0, Z0, S0); proj(X1, Y1, Z1, S1);
    return true;
  }
  function seg(ctx, X0, Y0, Z0, X1, Y1, Z1) {
    if (!clipSeg(X0, Y0, Z0, X1, Y1, Z1)) return false;
    ctx.moveTo(S0[0], S0[1]); ctx.lineTo(S1[0], S1[1]); return true;
  }
  /* 太さのある棒（遠近で太さが変わる）。w0,w1 [m] */
  function beam(ctx, X0, Y0, Z0, X1, Y1, Z1, w0, w1) {
    if (!clipSeg(X0, Y0, Z0, X1, Y1, Z1)) return false;
    let dx = S1[0] - S0[0], dy = S1[1] - S0[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const h0 = Math.max(0.35, w0 * S0[2] * 0.5), h1 = Math.max(0.35, (w1 === undefined ? w0 : w1) * S1[2] * 0.5);
    ctx.moveTo(S0[0] - dy * h0, S0[1] + dx * h0); ctx.lineTo(S1[0] - dy * h1, S1[1] + dx * h1);
    ctx.lineTo(S1[0] + dy * h1, S1[1] - dx * h1); ctx.lineTo(S0[0] + dy * h0, S0[1] - dx * h0); ctx.closePath();
    return true;
  }
  /* 面がカメラのほうを向いているか */
  function vis(nx, ny, nz, X, Y, Z) { return (C.x - X) * nx + ((MIR ? -C.y : C.y) - Y) * ny + (C.z - Z) * nz > 0; }
  V3.poly = poly; V3.quad = quad; V3.seg = seg; V3.beam = beam; V3.vis = vis;

  /* ================= 光 ================= */
  let P = null, LX = 0.4, LY = 0.66, LZ = -0.6;
  function light(Pal) {
    P = Pal;
    const lx = P.lightX * 0.8, lz = lerp(-0.7, 0.9, P.back), ly = lerp(0.75, 0.32, P.back), n = Math.hypot(lx, ly, lz);
    LX = lx / n; LY = ly / n; LZ = lz / n;
  }
  /* 面の明るさ（法線から） */
  function shn(base, nx, ny, nz, add) {
    const d = nx * LX + ny * LY + nz * LZ;
    return P.shade(base, clamp(0.2 + 0.8 * Math.max(0, d) + (add || 0), 0.04, 1));
  }
  /* 夜の灯りの色づけ（遠いものほど大気の色に） */
  function far(c, d) { return P.far(c, clamp(d / 900, 0, 0.9)); }
  V3.shn = (b, nx, ny, nz, a) => shn(b, nx, ny, nz, a);

  /* ================= 背景（空と遠景）: 視点に入るときに一度だけ作る ================= */
  /* 岸壁カメラ(f=1190)の設計座標で作り、縮めて貼る */
  function withView(tmp, fn) {
    const v = HB.view, save = {};
    for (const k in tmp) { save[k] = v[k]; v[k] = tmp[k]; }
    try { return fn(); } finally { for (const k in save) v[k] = save[k]; }
  }
  /* 方角(ラジアン、+Z=0、右回り=+)ごとの山の高さ（f=1190の設計px） */
  function ridgeH(az, layer) {
    const a = az * 180 / Math.PI;
    let base;
    if (layer === 0) base = 26 + 40 * HB.fbm1(az * 3.1 + 7, 41, 4);
    else base = 10 + 34 * HB.fbm1(az * 5.7 + 2, 63, 4);
    /* 南（うしろ）には大きな山（風師山のような） */
    const south = Math.exp(-Math.pow((Math.abs(a) - 172) / 30, 2));
    const west = Math.exp(-Math.pow((a + 95) / 28, 2)), east = Math.exp(-Math.pow((a - 100) / 40, 2));
    const sea = HB.sstep(60, 20, Math.abs(a));   // 海峡の方向は低い
    return (base * (0.6 + 0.9 * south + 0.4 * west + 0.25 * east) + (layer === 0 ? 120 : 60) * south) * (1 - sea);
  }
  V3.buildBack = function (Pal, yaw, f) {
    const k = f / 1190, v = HB.view;
    const tmp = { x0: F.x0 / k, x1: F.x1 / k, y0: F.y0 / k, y1: F.y1 / k, px: v.px * k, dw: F.dw / k, dh: F.dh / k };
    return withView(tmp, () => {
      if (Math.abs(yaw) < 0.05) {
        const L = HB.buildFar(Pal); L.k = k; return L;
      }
      const L = HB.layer(tmp.x0 - 40, tmp.y0 - 40, tmp.x1 + 40, HB.FAR_WL + 8), ctx = L.ctx;
      /* 太陽・月はこの方角から見た位置へ */
      const P2 = Object.assign({}, Pal), azS = Math.atan2(Pal.sunX, 1190), rel = azS - yaw;
      const relW = Math.atan2(Math.sin(rel), Math.cos(rel));
      if (Math.abs(relW) < 1.0) { P2.sunX = 1190 * Math.tan(relW); }
      else { P2.sunX = 99999; P2.sunVis = 0; P2.moonVis = 0; P2.glowK = Pal.glowK * 0.35; }
      HB.drawSky(ctx, P2, L.x0, L.y0, L.x0 + L.w, L.y0 + L.h);
      /* 山なみ2段 */
      const WL = HB.FAR_WL;
      const cols = [Pal.far(Pal.shade(hex('#5d7a78'), 0.6), 0.8), Pal.far(Pal.shade(hex('#4a6c58'), 0.62), 0.6)];
      for (let layer = 0; layer < 2; layer++) {
        ctx.fillStyle = css(cols[layer]); ctx.beginPath(); ctx.moveTo(L.x0, WL + 2);
        for (let x = L.x0; x <= L.x0 + L.w + 4; x += 4) ctx.lineTo(x, WL - ridgeH(yaw + Math.atan2(x, 1190), layer));
        ctx.lineTo(L.x0 + L.w, WL + 2); ctx.closePath(); ctx.fill();
      }
      /* 山の木々のむら */
      const r = HB.rng(77 + Math.round(yaw * 10));
      for (let i = 0; i < 260; i++) {
        const x = lerp(L.x0, L.x0 + L.w, r()), hh = ridgeH(yaw + Math.atan2(x, 1190), 1); if (hh < 8) continue;
        ctx.fillStyle = css(Pal.far(Pal.shade(hex(r() < 0.5 ? '#3c5c48' : '#5a7c5c'), 0.4 + 0.5 * r()), 0.6), 0.35);
        ctx.beginPath(); ctx.ellipse(x, WL - hh * (0.1 + 0.8 * r()), 4 + 7 * r(), 2 + 2.5 * r(), 0, 0, HB.TAU); ctx.fill();
      }
      /* 遠い街なみ（山すそ） */
      const pale = ['#e9e6dd', '#d8d4c9', '#c9cdd2', '#e3d7c5', '#b9c0c8'];
      let x = L.x0;
      while (x < L.x0 + L.w) {
        const w = 5 + 12 * r(), h = 5 + 14 * r(), base = hex(pale[(r() * pale.length) | 0]);
        ctx.fillStyle = css(Pal.far(Pal.shade(base, 0.7), 0.5)); ctx.fillRect(x, WL - h, w, h + 1);
        if (Pal.lights > 0.3) for (let q = 0; q < h * w / 16; q++) if (r() < 0.5 * Pal.lights) { ctx.fillStyle = css([255, 214, 150], 0.9); ctx.fillRect(x + 1 + r() * (w - 2), WL - 1 - r() * (h - 2), 1.2, 1.2); }
        x += w + r() * 4;
      }
      const hz = ctx.createLinearGradient(0, -120, 0, WL + 2);
      hz.addColorStop(0, css(Pal.haze, 0)); hz.addColorStop(1, css(Pal.haze, 0.3));
      ctx.fillStyle = hz; ctx.fillRect(L.x0, -120, L.w, 124 + WL);
      L.k = k; return L;
    });
  };

  /* 木（作りおきの絵）: 2種 */
  V3.buildTrees = function (Pal) {
    const out = [];
    for (let v = 0; v < 2; v++) {
      const R = 40, w = 1.3, h = 1.25, c = HB.mk(w * 2 * R, h * R * 1.1), ctx = c.getContext('2d'), r = HB.rng(500 + v * 17);
      ctx.translate(w * R, h * R * 1.05);
      /* 幹 */
      ctx.fillStyle = css(Pal.shade(hex('#5b4634'), 0.4)); ctx.fillRect(-0.035 * R, -0.5 * R, 0.07 * R, 0.5 * R);
      const cy = -0.66 * R, Rr = 0.4 * R;
      const dk = Pal.shade(MAT.leafDark, 0.25), md = Pal.shade(MAT.leaf, 0.6), lt = Pal.shade(hex('#8cbf5e'), 0.95);
      for (let pass = 0; pass < 3; pass++) {
        const n = pass === 0 ? 16 : (pass === 1 ? 22 : 16), col = pass === 0 ? dk : (pass === 1 ? md : lt);
        for (let i = 0; i < n; i++) {
          const a = r() * HB.TAU, d = Math.sqrt(r()) * Rr * (pass === 2 ? 0.7 : 0.95);
          let x = Math.cos(a) * d * 1.05, y = cy + Math.sin(a) * d * 0.9;
          if (pass > 0) { x += Pal.lightX * Rr * 0.2 * pass; y -= Rr * 0.14 * pass * (1 - Pal.back * 1.2); }
          const rr = Rr * (pass === 0 ? 0.44 : pass === 1 ? 0.3 : 0.17) * (0.7 + 0.6 * r());
          ctx.fillStyle = css(col, pass === 2 ? 0.75 : 1); ctx.beginPath(); ctx.arc(x, y, rr, 0, HB.TAU); ctx.fill();
        }
      }
      if (Pal.lights > 0.3) { ctx.fillStyle = css([10, 16, 40], 0.35 * Pal.lights); ctx.globalCompositeOperation = 'source-atop'; ctx.fillRect(-w * R, -h * R * 1.1, w * 2 * R, h * R * 1.2); ctx.globalCompositeOperation = 'source-over'; }
      out.push({ c: c, R: R, w: w, h: h });
    }
    return out;
  };

  /* ================= 世界（岸・建物・木・街灯）================= */
  const BY = HB.BANK.Y;   // 岸の高さ 2.5m
  /* 陸のかたまり [x0,x1,z0,z1] と、水に面した壁 */
  const LAND = [
    { x0: -260, x1: -26, z0: 85, z1: 190 }, { x0: 26, x1: 260, z0: 85, z1: 190 },
    { x0: -260, x1: -62, z0: -140, z1: 85 }, { x0: 62, x1: 260, z0: -140, z1: 85 },
    { x0: -62, x1: 62, z0: -140, z1: -4 }
  ];
  const WALLS = [   // [X0,Z0,X1,Z1, nx,nz]（水の側を向く）
    [-260, 85, -26, 85, 0, -1], [-26, 85, -26, 190, 1, 0], [-260, 190, -26, 190, 0, 1],
    [26, 85, 260, 85, 0, -1], [26, 85, 26, 190, -1, 0], [26, 190, 260, 190, 0, 1],
    [-62, -4, -62, 85, 1, 0], [62, -4, 62, 85, -1, 0], [-62, -4, 62, -4, 0, 1]
  ];
  /* 建物: 箱。win=[階の高さ, 窓の間隔], trim=帯の色, roof='hip'|'flat' */
  const BLD = [
    { name: 'hotel', x0: -116, x1: -58, z0: 130, z1: 172, h: 36.9, col: MAT.hotel, trim: MAT.cream, win: [3.6, 4.0], cornice: hex('#5f9a86') },
    { name: 'customs', x0: 30, x1: 74, z0: 95, z1: 124, h: 11.1, col: MAT.brick, trim: MAT.cream, win: [4.3, 5.5], roof: 3.8, roofCol: MAT.slate },
    { name: 'tower', x0: 138, x1: 164, z0: 300, z1: 326, h: 105, col: hex('#5d7689'), glass: true, win: [3.4, 2.6] },
    /* 船だまりのまわり（岸壁カメラの後ろ側・左右） */
    { name: 'station', x0: -44, x1: -6, z0: -52, z1: -24, h: 13, col: hex('#e6d6b0'), trim: hex('#f4eee0'), win: [4.4, 3.4], roof: 5.5, roofCol: hex('#5d7f72') },
    { name: 'ware', x0: 4, x1: 36, z0: -44, z1: -20, h: 9, col: MAT.brick, trim: MAT.cream, win: [4.2, 4.2], roof: 2.6, roofCol: hex('#55606a') },
    { name: 'office', x0: 42, x1: 60, z0: -46, z1: -18, h: 24, col: hex('#d9d4ca'), trim: hex('#f0ede6'), win: [3.4, 3.0] },
    { name: 'club', x0: -104, x1: -74, z0: 18, z1: 50, h: 12, col: hex('#efe6cf'), trim: hex('#7a5536'), win: [4.0, 3.2], roof: 4.6, roofCol: hex('#7d4a3a') },
    { name: 'west2', x0: -110, x1: -78, z0: -40, z1: 4, h: 17, col: hex('#c9b79c'), trim: hex('#efe9df'), win: [3.5, 3.6] },
    { name: 'east1', x0: 76, x1: 108, z0: 16, z1: 54, h: 20, col: hex('#cfd6dc'), trim: hex('#f2f2ee'), win: [3.4, 3.2] },
    { name: 'east2', x0: 72, x1: 100, z0: -36, z1: 6, h: 10, col: hex('#a65a44'), trim: MAT.cream, win: [4.2, 4.4], roof: 3, roofCol: MAT.slate }
  ];
  const TREES = [[-33, 96, 6.5], [-41, 104, 7.5], [-50, 112, 8], [-36, 88.5, 5.2], [-47, 90, 6.2], [-55, 96, 7], [-64, 100, 7.5], [-75, 92, 6.5],
    [36, 89, 4.6], [28.6, 118, 6], [29.2, 136, 6.5], [83, 90, 6], [-29, 126, 6.5], [-29.5, 142, 6],
    [-67, 62, 6.5], [-67, 40, 7], [-67, 10, 6.5], [-66, -14, 7], [67, 66, 6.8], [67, 30, 7.2], [66, -14, 6.4], [-20, -10, 6], [24, -9, 6.5], [-52, -12, 7]];
  const LAMPS = [];
  [-1, 1].forEach(sg => { for (let z = 150; z >= 92; z -= 14.5) LAMPS.push([sg * 27.4, z]); [30, 43, 58].forEach(x => LAMPS.push([sg * x, 87])); [-8, 20, 48, 76].forEach(z => LAMPS.push([sg * 64, z])); });
  [-50, -30, -10, 10, 30, 50].forEach(x => LAMPS.push([x, -6]));
  const LIGHTHOUSE = HB.LIGHTHOUSE;

  function drawLand(ctx) {
    /* 岸の上面（舗装） */
    const top = P.shade(hex('#c9bda4'), lerp(0.95, 0.5, P.back));
    ctx.fillStyle = css(top); ctx.beginPath();
    for (let i = 0; i < LAND.length; i++) { const L = LAND[i]; quad(ctx, L.x0, BY, L.z0, L.x1, BY, L.z0, L.x1, BY, L.z1, L.x0, BY, L.z1); }
    ctx.fill();
    /* 石積みの壁（水に面した側） */
    const st = MAT.stone;
    for (let i = 0; i < WALLS.length; i++) {
      const w = WALLS[i];
      if (!vis(w[4], 0, w[5], w[0], 1, w[1])) continue;
      const c = shn(st, w[4], 0, w[5]);
      ctx.fillStyle = css(c); ctx.beginPath(); quad(ctx, w[0], BY, w[1], w[2], BY, w[3], w[2], -0.4, w[3], w[0], -0.4, w[1]); ctx.fill();
      if (MIR) continue;
      /* 目地と濡れた帯 */
      ctx.strokeStyle = css([0, 0, 0], 0.12); ctx.lineWidth = 1; ctx.beginPath();
      for (let j = 1; j < 5; j++) seg(ctx, w[0], BY * j / 5, w[1], w[2], BY * j / 5, w[3]);
      ctx.stroke();
      ctx.fillStyle = css([12, 26, 24], 0.45); ctx.beginPath(); quad(ctx, w[0], 0.6, w[1], w[2], 0.6, w[3], w[2], -0.4, w[3], w[0], -0.4, w[1]); ctx.fill();
      ctx.fillStyle = css([255, 255, 255], 0.22); ctx.beginPath(); quad(ctx, w[0], BY, w[1], w[2], BY, w[3], w[2], BY - 0.12, w[3], w[0], BY - 0.12, w[1]); ctx.fill();
    }
  }

  /* 建物1つ */
  function building(ctx, b) {
    const H = b.h, faces = [];
    if (vis(0, 0, -1, b.x0, 1, b.z0)) faces.push([b.x0, b.z0, b.x1, b.z0, 0, -1]);
    if (vis(0, 0, 1, b.x0, 1, b.z1)) faces.push([b.x1, b.z1, b.x0, b.z1, 0, 1]);
    if (vis(-1, 0, 0, b.x0, 1, b.z0)) faces.push([b.x0, b.z1, b.x0, b.z0, -1, 0]);
    if (vis(1, 0, 0, b.x1, 1, b.z0)) faces.push([b.x1, b.z0, b.x1, b.z1, 1, 0]);
    const dist = Math.max(10, depth((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)), sc = C.f / dist;
    for (let i = 0; i < faces.length; i++) {
      const q = faces[i], c = shn(b.col, q[4], 0, q[5]);
      ctx.fillStyle = css(far(c, dist)); ctx.beginPath(); quad(ctx, q[0], BY, q[1], q[2], BY, q[3], q[2], H, q[3], q[0], H, q[1]); ctx.fill();
      if (MIR) continue;
      const fw = b.win[0], bay = b.win[1], len = Math.hypot(q[2] - q[0], q[3] - q[1]);
      /* 帯（いちばん下の階・軒） */
      if (b.trim) {
        ctx.fillStyle = css(far(shn(b.trim, q[4], 0, q[5]), dist)); ctx.beginPath();
        quad(ctx, q[0], BY, q[1], q[2], BY, q[3], q[2], BY + 0.9, q[3], q[0], BY + 0.9, q[1]);
        quad(ctx, q[0], H - 0.8, q[1], q[2], H - 0.8, q[3], q[2], H, q[3], q[0], H, q[1]);
        ctx.fill();
      }
      /* 窓（近いときだけ） */
      if (sc * bay < 4) continue;
      const nb = Math.max(1, Math.round(len / bay)), nf = Math.max(1, Math.floor((H - BY - 1.2) / fw));
      const ux = (q[2] - q[0]) / len, uz = (q[3] - q[1]) / len, ox = q[4] * 0.05, oz = q[5] * 0.05;
      const lit = P.lights > 0.3, dark = b.glass ? mix(HB.scl(P.skyMid, 0.7), [30, 40, 50], 0.4) : mix(HB.scl(P.skyMid, 0.42), [25, 32, 42], 0.5);
      const r = HB.rng(b.x0 * 7 + b.z0);
      ctx.fillStyle = css(far(dark, dist)); ctx.beginPath();
      const litList = [];
      for (let fl = 0; fl < nf; fl++) {
        const y0 = BY + 1.4 + fl * fw, y1 = y0 + fw * (b.glass ? 0.8 : 0.55);
        for (let k = 0; k < nb; k++) {
          const u0 = (k + (b.glass ? 0.06 : 0.25)) * len / nb, u1 = (k + (b.glass ? 0.94 : 0.75)) * len / nb;
          const x0 = q[0] + ux * u0 + ox, z0 = q[1] + uz * u0 + oz, x1 = q[0] + ux * u1 + ox, z1 = q[1] + uz * u1 + oz;
          if (lit && r() < 0.55 * P.lights) { litList.push(x0, z0, x1, z1, y0, y1); continue; }
          quad(ctx, x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
        }
      }
      ctx.fill();
      if (litList.length) {
        ctx.fillStyle = css([255, 210, 135]); ctx.beginPath();
        for (let j = 0; j < litList.length; j += 6) quad(ctx, litList[j], litList[j + 4], litList[j + 1], litList[j + 2], litList[j + 4], litList[j + 3], litList[j + 2], litList[j + 5], litList[j + 3], litList[j], litList[j + 5], litList[j + 1]);
        ctx.fill();
      }
    }
    /* 屋根 */
    if (b.roof) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, inset = Math.min(b.x1 - b.x0, b.z1 - b.z0) * 0.32, R = H + b.roof;
      const rx0 = b.x0 + inset, rx1 = b.x1 - inset, rz0 = b.z0 + inset, rz1 = b.z1 - inset;
      const sides = [[b.x0, b.z0, b.x1, b.z0, rx1, rz0, rx0, rz0, 0, -1], [b.x1, b.z1, b.x0, b.z1, rx0, rz1, rx1, rz1, 0, 1],
        [b.x0, b.z1, b.x0, b.z0, rx0, rz0, rx0, rz1, -1, 0], [b.x1, b.z0, b.x1, b.z1, rx1, rz1, rx1, rz0, 1, 0]];
      for (let i = 0; i < 4; i++) {
        const s = sides[i], nx = s[8] * 0.7, nz = s[9] * 0.7;
        if (!vis(nx, 0.7, nz, s[0], H, s[1])) continue;
        ctx.fillStyle = css(far(shn(b.roofCol, nx, 0.7, nz), dist)); ctx.beginPath();
        quad(ctx, s[0], H, s[1], s[2], H, s[3], s[4], R, s[5], s[6], R, s[7]); ctx.fill();
      }
      ctx.fillStyle = css(far(shn(b.roofCol, 0, 1, 0), dist)); ctx.beginPath(); quad(ctx, rx0, R, rz0, rx1, R, rz0, rx1, R, rz1, rx0, R, rz1); ctx.fill();
    } else if (b.cornice && !MIR) {
      ctx.fillStyle = css(far(shn(b.cornice, 0, 0.3, -1), dist)); ctx.beginPath();
      for (let i = 0; i < faces.length; i++) { const q = faces[i]; quad(ctx, q[0], H - 0.2, q[1], q[2], H - 0.2, q[3], q[2] + q[4] * 0.6, H + 0.9, q[3] + q[5] * 0.6, q[0] + q[4] * 0.6, H + 0.9, q[1] + q[5] * 0.6); }
      ctx.fill();
    }
    /* 夜のライトアップ */
    if (P.lights > 0.3 && !MIR && !b.glass) {
      for (let i = 0; i < faces.length; i++) {
        const q = faces[i], a = proj((q[0] + q[2]) / 2, BY, (q[1] + q[3]) / 2, S0); if (!a) continue;
        HB.glow(ctx, a[0], a[1], Math.min(400, 14 * a[2] + 20), [255, 190, 110], 0.22 * P.lights);
      }
    }
  }

  /* ---- 木・街灯・灯台（ビルボード）---- */
  let treeSp = null;
  function drawTree(ctx, t) {
    const a = proj(t[0], BY, t[1], S0); if (!a) return;
    const sp = treeSp[(t[0] * 3 + t[1]) & 1], s = a[2] * t[2], w = sp.w * s, h = sp.h * s * 1.1;
    if (w < 1) return;
    if (MIR) { ctx.save(); ctx.translate(a[0], a[1]); ctx.scale(1, -1); ctx.globalAlpha = 0.9; ctx.drawImage(sp.c, -w, -sp.h * s * 1.05, w * 2, h); ctx.restore(); return; }
    ctx.drawImage(sp.c, a[0] - w, a[1] - sp.h * s * 1.05, w * 2, h);
  }
  function drawLampW(ctx, X, Y, Z) {
    const a = proj(X, Y, Z, S0); if (!a || a[2] < 0.4) return;
    if (MIR) { if (P.lights > 0.3) HB.glow(ctx, a[0], a[1], 3 * a[2], [255, 210, 140], 0.5 * P.lights); return; }
    HB.drawLamp(ctx, P, a[0], a[1], a[2], clamp(depth(X, Z) / 900, 0, 0.8));
  }
  function drawLighthouse(ctx, d) {
    const a = proj(d.X, BY, d.Z, S0); if (!a) return;
    const s = a[2], H = 8.6 * s, R0 = 1.25 * s, R1 = 0.9 * s, base = d.red ? hex('#d6453a') : hex('#f2f1ec');
    const dist = depth(d.X, d.Z), dirY = MIR ? -1 : 1, b = a[1];
    ctx.fillStyle = css(far(shn(base, -C.s, 0, -C.c), dist));
    ctx.beginPath(); ctx.moveTo(a[0] - R0, b); ctx.lineTo(a[0] + R0, b); ctx.lineTo(a[0] + R1, b - H * dirY); ctx.lineTo(a[0] - R1, b - H * dirY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = css(far(P.shade(hex('#2b3138'), 0.5), dist)); ctx.fillRect(a[0] - R1 * 1.5, b - (H + 0.25 * s) * dirY, R1 * 3, 0.3 * s * dirY);
    ctx.fillStyle = css(P.lights > 0.3 ? [255, 244, 200] : far(P.shade(hex('#bfd6e2'), 0.8), dist));
    ctx.fillRect(a[0] - R1 * 0.82, b - (H + 1.35 * s) * dirY, R1 * 1.64, 1.1 * s * dirY);
    ctx.fillStyle = css(far(P.shade(d.red ? hex('#b53329') : hex('#5d8a9a'), 0.7), dist));
    ctx.beginPath(); ctx.moveTo(a[0] - R1, b - (H + 1.35 * s) * dirY); ctx.lineTo(a[0], b - (H + 2.5 * s) * dirY); ctx.lineTo(a[0] + R1, b - (H + 1.35 * s) * dirY); ctx.closePath(); ctx.fill();
    if (P.lights > 0.3 && !MIR) HB.glow(ctx, a[0], b - (H + 0.8 * s), 10 * s, d.red ? [255, 110, 90] : [140, 255, 170], 0.7 * P.lights);
  }

  /* ================= 橋（3D）================= */
  const BR = HB.BR, LEAN = 12 * Math.PI / 180;
  const deckCol = hex('#b4b8bc');
  /* 可動桁のローカル座標(x:先端へ, y:上) → 世界 */
  let LF = null, LC = 1, LS = 0;
  const lwX = (x, y) => LF.X + LF.dir * (x * LC - y * LS), lwY = (x, y) => BR.pivY + x * LS + y * LC;
  /* ローカルの法線 → 世界 */
  const lnX = (nx, ny) => LF.dir * (nx * LC - ny * LS), lnY = (nx, ny) => nx * LS + ny * LC;
  const LP = new Float64Array(96);
  function leafSidePoly(ctx, z) {
    const lf = LF, n = 8; let m = 0;
    const put = (x, y) => { LP[m++] = lwX(x, y); LP[m++] = lwY(x, y); LP[m++] = z; };
    put(-0.9, 1.0); put(lf.len, 1.0);
    for (let i = 0; i <= n; i++) { const x = lerp(lf.len, -0.9, i / n); put(x, BR.bot(lf, Math.max(0, x))); }
    return poly(ctx, LP, m / 3);
  }
  function blueFace(nx, ny, nz, add) { return shn(MAT.blue, nx, ny, nz, add); }
  /* 手すり: 床のふち(z)にそって。xs..xe は桁ローカル（関数で世界へ） */
  function railing(ctx, toW, x0, x1, z, step, full) {
    const H = 1.15, col = shn(MAT.blue, 0, 0, z < 70 ? -1 : 1, 0.1), hi = P.shade(mix(MAT.blueLight, [255, 255, 255], 0.4), 0.95);
    if (full) {   // 細い格子は半透明の面で
      ctx.fillStyle = css(col, 0.32); ctx.beginPath();
      const a = toW(x0, 0.12), b = toW(x1, 0.12), c = toW(x1, H - 0.05), d = toW(x0, H - 0.05);
      quad(ctx, a[0], a[1], z, b[0], b[1], z, c[0], c[1], z, d[0], d[1], z); ctx.fill();
    }
    ctx.fillStyle = css(col); ctx.beginPath();
    for (let x = Math.ceil(x0 / step) * step; x <= x1 + 0.01; x += step) { const a = toW(x, 0), b = toW(x, H); beam(ctx, a[0], a[1], z, b[0], b[1], z, 0.09); }
    ctx.fill();
    const a = toW(x0, H), b = toW(x1, H), c = toW(x0, 0.55), d = toW(x1, 0.55);
    ctx.fillStyle = css(hi); ctx.beginPath(); beam(ctx, a[0], a[1], z, b[0], b[1], z, 0.1); ctx.fill();
    ctx.fillStyle = css(col); ctx.beginPath(); beam(ctx, c[0], c[1], z, d[0], d[1], z, 0.05); ctx.fill();
  }
  const T2 = [0, 0];
  function leafW(x, y) { T2[0] = lwX(x, y); T2[1] = lwY(x, y); return T2; }
  function leafWc(x, y) { return [lwX(x, y), lwY(x, y)]; }

  /* 可動桁1枚 */
  function drawLeafPart(ctx, z, edge) {
    /* edge: 片側のふち（側面・主塔・ケーブル・手すり・シリンダー） */
    const lf = LF, nz = z < 70 ? -1 : 1;
    if (edge) {
      /* 側面（桁の腹） */
      if (vis(0, 0, nz, lwX(5, 0), lwY(5, 0), z)) {
        const c = blueFace(0, 0, nz), dk = P.shade(MAT.blueDeep, 0.5);
        ctx.fillStyle = css(c); ctx.beginPath(); leafSidePoly(ctx, z); ctx.fill();
        if (!MIR) {
          /* 補剛材のすじ・上フランジの光・継ぎ目 */
          ctx.strokeStyle = css(dk, 0.45); ctx.lineWidth = Math.max(0.6, 0.05 * C.f / Math.max(3, Math.abs(depth(lwX(5, 0), z)))); ctx.beginPath();
          for (let x = 0.35; x < lf.len - 0.2; x += 1.2) { const a = leafWc(x, 0.84), b = leafW(x, BR.bot(lf, x) + 0.16); seg(ctx, a[0], a[1], z, b[0], b[1], z); }
          ctx.stroke();
          ctx.fillStyle = css(mix(c, [255, 255, 255], 0.35)); ctx.beginPath();
          { const a = leafWc(-0.9, 1.0), b = leafWc(lf.len, 1.0), c2 = leafWc(lf.len, 0.9), d = leafWc(-0.9, 0.9); quad(ctx, a[0], a[1], z, b[0], b[1], z, c2[0], c2[1], z, d[0], d[1], z); }
          ctx.fill();
          /* 先端の赤い灯 */
          const tl = leafWc(lf.len - 0.5, BR.bot(lf, lf.len) - 0.12), q = proj(tl[0], tl[1], z, S1);
          if (q) { ctx.fillStyle = css(P.lights > 0.3 ? [255, 90, 70] : P.shade(MAT.red, 0.8)); ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1, 0.12 * q[2]), 0, HB.TAU); ctx.fill(); if (P.lights > 0.3) HB.glow(ctx, q[0], q[1], 0.9 * q[2], [255, 100, 80], 0.8); }
          /* 夜の光の粒 */
          if (P.lights > 0.3) {
            for (let x = 0.6; x < lf.len; x += 1.6) { const a = leafWc(x, 0.86), q2 = proj(a[0], a[1], z, S1); if (q2) HB.glow(ctx, q2[0], q2[1], 0.5 * q2[2] + 1, [190, 228, 255], 0.8 * P.lights); }
          }
          /* 回転軸のハブ */
          const hub = proj(lwX(0, 0), lwY(0, 0), z, S1);
          if (hub && Math.abs(C.s) < 0.3) {
            ctx.fillStyle = css(P.shade(MAT.blueDeep, 0.6)); ctx.beginPath(); ctx.arc(hub[0], hub[1], 1.42 * hub[2], 0, HB.TAU); ctx.fill();
            ctx.fillStyle = css(P.shade(MAT.blueLight, 0.8)); ctx.beginPath(); ctx.arc(hub[0], hub[1], 1.0 * hub[2], 0, HB.TAU); ctx.fill();
            ctx.fillStyle = css(P.shade(MAT.chrome, 0.8)); ctx.beginPath(); ctx.arc(hub[0], hub[1], 0.42 * hub[2], 0, HB.TAU); ctx.fill();
          }
        }
      }
      /* 主塔とケーブル */
      const mb = [lf.mastX, 1.0], mt = BR.mastTop(lf), mbW = leafWc(mb[0], mb[1]), mtW = leafWc(mt[0], mt[1]);
      if (!MIR) {
        ctx.strokeStyle = css(P.shade(hex('#5f7386'), 0.7), 0.9); ctx.lineWidth = Math.max(0.7, 0.07 * C.f / Math.max(4, Math.abs(depth(mtW[0], z)))); ctx.beginPath();
        lf.stays.concat(lf.back).forEach(ax => { const a = leafW(ax, 1.08); seg(ctx, mtW[0], mtW[1] - 0.3, z, a[0], a[1], z); });
        ctx.stroke();
      }
      ctx.fillStyle = css(blueFace(lnX(-Math.cos(LEAN), Math.sin(LEAN)) * 0.5, 0.2, nz * 0.85, 0.08)); ctx.beginPath();
      beam(ctx, mbW[0], mbW[1], z, mtW[0], mtW[1], z, 0.64, 0.36); ctx.fill();
      if (!MIR) {
        const q = proj(mtW[0], mtW[1] + 0.5, z, S1);
        if (q) { ctx.fillStyle = css(P.lights > 0.3 ? [255, 90, 70] : P.shade(hex('#c9382b'), 0.8)); ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1, 0.13 * q[2]), 0, HB.TAU); ctx.fill(); if (P.lights > 0.3) HB.glow(ctx, q[0], q[1], q[2], [255, 100, 80], 0.8 * P.lights); }
        railing(ctx, leafWc, -0.9, lf.len, z + (z < 70 ? 0.06 : -0.06), 1.5, true);
      }
      return;
    }
    /* 床の上面 */
    const nyT = lnY(0, 1), nxT = lnX(0, 1);
    if (vis(nxT, nyT, 0, lwX(5, 1), lwY(5, 1), 70)) {
      const a = leafWc(-0.9, 1.0), b = leafWc(lf.len, 1.0);
      ctx.fillStyle = css(shn(deckCol, nxT, nyT, 0)); ctx.beginPath(); quad(ctx, a[0], a[1], ZF, b[0], b[1], ZF, b[0], b[1], ZB, a[0], a[1], ZB); ctx.fill();
      if (!MIR) {
        ctx.strokeStyle = css([0, 0, 0], 0.1); ctx.lineWidth = 1; ctx.beginPath();
        for (let x = 0; x < lf.len; x += 1.5) { const p = leafW(x, 1.0); seg(ctx, p[0], p[1], ZF, p[0], p[1], ZB); }
        ctx.stroke();
        ctx.fillStyle = css(P.shade(hex('#e9c531'), 0.8), 0.7); ctx.beginPath();
        { const c = leafWc(0, 1.01), d = leafWc(lf.len - 0.4, 1.01); quad(ctx, c[0], c[1], 69.92, d[0], d[1], 69.92, d[0], d[1], 70.08, c[0], c[1], 70.08); }
        ctx.fill();
      }
    }
    /* 底（桁の裏）: 橋が上がると向こう側から見える */
    const nxB = lnX(0, -1), nyB = lnY(0, -1);
    if (vis(nxB, nyB, 0, lwX(5, -0.5), lwY(5, -0.5), 70)) {
      const dk = P.shade(MAT.blueDeep, 0.35), n = 6;
      ctx.fillStyle = css(dk); ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const xa = lerp(-0.9, lf.len, i / n), xb = lerp(-0.9, lf.len, (i + 1) / n), a = leafWc(xa, BR.bot(lf, Math.max(0, xa))), b = leafWc(xb, BR.bot(lf, xb));
        quad(ctx, a[0], a[1], ZF, b[0], b[1], ZF, b[0], b[1], ZB, a[0], a[1], ZB);
      }
      ctx.fill();
      if (!MIR) {
        ctx.strokeStyle = css(P.shade(MAT.blue, 0.5)); ctx.lineWidth = Math.max(1, 0.12 * C.f / 20); ctx.beginPath();
        for (let x = 1.2; x < lf.len; x += 2.4) { const p = leafWc(x, BR.bot(lf, x) - 0.02); seg(ctx, p[0], p[1], ZF, p[0], p[1], ZB); }
        for (let zz = ZF + 1.1; zz < ZB - 0.5; zz += 1.1) { const a = leafWc(0, BR.bot(lf, 0) - 0.02), b = leafWc(lf.len, BR.bot(lf, lf.len) - 0.02); seg(ctx, a[0], a[1], zz, b[0], b[1], zz); }
        ctx.stroke();
      }
    }
    /* 先端の面 */
    const nxE = lnX(1, 0), nyE = lnY(1, 0);
    if (vis(nxE, nyE, 0, lwX(lf.len, 0.5), lwY(lf.len, 0.5), 70)) {
      const a = leafWc(lf.len, 1.0), b = leafWc(lf.len, BR.bot(lf, lf.len));
      ctx.fillStyle = css(shn(MAT.blueDeep, nxE, nyE, 0)); ctx.beginPath(); quad(ctx, a[0], a[1], ZF, a[0], a[1], ZB, b[0], b[1], ZB, b[0], b[1], ZF); ctx.fill();
      if (!MIR) { ctx.fillStyle = css(P.shade(MAT.rubber, 0.5)); ctx.beginPath(); const c = leafWc(lf.len + 0.02, BR.bot(lf, lf.len) + 0.6); quad(ctx, c[0], c[1], ZF, c[0], c[1], ZB, b[0], b[1] + 0.1, ZB, b[0], b[1] + 0.1, ZF); ctx.fill(); }
    }
  }
  function setLeaf(i, th) { LF = BR.leaf[i]; LC = Math.cos(th); LS = Math.sin(th); }
  /* 油圧シリンダー（ふちの外側） */
  function cylinder(ctx, i, th, z) {
    setLeaf(i, th);
    const lf = LF, B = [lf.X + lf.dir * BR.cylBase[0], BR.pivY + BR.cylBase[1]], g = BR.lugPos(lf, th), Gp = [lf.X + lf.dir * g[0], BR.pivY + g[1]];
    const L = Math.hypot(Gp[0] - B[0], Gp[1] - B[1]), u = lf.body / L, mid = [B[0] + (Gp[0] - B[0]) * u, B[1] + (Gp[1] - B[1]) * u];
    ctx.fillStyle = css(P.shade(MAT.chrome, 0.85)); ctx.beginPath(); beam(ctx, mid[0], mid[1], z, Gp[0], Gp[1], z, 0.62); ctx.fill();
    ctx.fillStyle = css(P.shade(MAT.yellow, 0.85)); ctx.beginPath(); beam(ctx, B[0], B[1], z, mid[0], mid[1], z, 1.34); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#23272c'), 0.55)); ctx.beginPath();
    const m2 = [B[0] + (Gp[0] - B[0]) * u * 0.9, B[1] + (Gp[1] - B[1]) * u * 0.9]; beam(ctx, m2[0], m2[1], z, mid[0], mid[1], z, 1.4); ctx.fill();
  }

  /* 固定部: 橋脚・取付け桁・遮断機・灯り */
  function pier(ctx, sg) {
    const pr = BR.pier, xa = sg < 0 ? -pr.x1 : pr.x0, xb = sg < 0 ? -pr.x0 : pr.x1, z0 = ZF - 0.9, z1 = ZB + 0.9, top = pr.top;
    const c = MAT.concrete;
    const faces = [[xa, z0, xb, z0, 0, -1], [xb, z1, xa, z1, 0, 1], [xa, z1, xa, z0, -1, 0], [xb, z0, xb, z1, 1, 0]];
    for (let i = 0; i < 4; i++) {
      const q = faces[i]; if (!vis(q[4], 0, q[5], q[0], 1, q[1])) continue;
      ctx.fillStyle = css(shn(c, q[4], 0, q[5])); ctx.beginPath(); quad(ctx, q[0], top, q[1], q[2], top, q[3], q[2], -0.5, q[3], q[0], -0.5, q[1]); ctx.fill();
      if (MIR) continue;
      ctx.fillStyle = css([12, 26, 24], 0.5); ctx.beginPath(); quad(ctx, q[0], 0.8, q[1], q[2], 0.8, q[3], q[2], -0.5, q[3], q[0], -0.5, q[1]); ctx.fill();
      /* 機械室の丸窓（正面・背面） */
      if (q[5] !== 0) {
        const w = proj(sg * 21.75, 1.3, q[1] + q[5] * 0.02, S1);
        if (w) { ctx.fillStyle = css(P.shade(hex('#3b434c'), 0.7)); ctx.beginPath(); ctx.arc(w[0], w[1], 0.94 * w[2], 0, HB.TAU); ctx.fill(); ctx.fillStyle = css(P.lights > 0.3 ? [120, 92, 50] : [22, 26, 30]); ctx.beginPath(); ctx.arc(w[0], w[1], 0.74 * w[2], 0, HB.TAU); ctx.fill(); ctx.strokeStyle = css(P.shade(MAT.yellow, 0.8)); ctx.lineWidth = 0.15 * w[2]; ctx.beginPath(); ctx.arc(w[0], w[1], 0.5 * w[2], 0, HB.TAU); ctx.stroke(); }
      }
      /* 防舷材（水路側） */
      if (q[4] === -sg) {
        ctx.fillStyle = css(P.shade(MAT.rubber, 0.5)); ctx.beginPath();
        for (let zz = z0 + 0.8; zz < z1 - 0.4; zz += 1.4) quad(ctx, q[0] + q[4] * 0.05, 1.8, zz, q[0] + q[4] * 0.05, 1.8, zz + 0.5, q[0] + q[4] * 0.05, -0.3, zz + 0.5, q[0] + q[4] * 0.05, -0.3, zz);
        ctx.fill();
      }
    }
    ctx.fillStyle = css(shn(c, 0, 1, 0)); ctx.beginPath(); quad(ctx, xa, top, z0, xb, top, z0, xb, top, z1, xa, top, z1); ctx.fill();
    /* 回転軸の受け台 */
    const px = sg * 19.25;
    ctx.fillStyle = css(shn(MAT.blueDeep, 0, 0, -1)); ctx.beginPath();
    [ZF - 0.1, ZB + 0.1].forEach(z => quad(ctx, px - 1.5, top, z, px + 1.5, top, z, px + 0.8, BR.pivY + 0.2, z, px - 0.8, BR.pivY + 0.2, z));
    ctx.fill();
    /* 船への信号（水路側の角・前後） */
    if (!MIR) [z0 - 0.05, z1 + 0.05].forEach(z => {
      const s = proj(sg * 18.65, 1.7, z, S1); if (!s) return; const k = s[2];
      ctx.fillStyle = css(P.shade(hex('#22262b'), 0.6)); HB.rr(ctx, s[0] - 0.3 * k, s[1] - 0.66 * k, 0.6 * k, 1.32 * k, 0.14 * k); ctx.fill();
      const g = V3.S.green;
      ctx.fillStyle = !g ? css([255, 70, 50]) : css([70, 26, 22]); ctx.beginPath(); ctx.arc(s[0], s[1] - 0.3 * k, 0.2 * k, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = g ? css([90, 255, 150]) : css([18, 60, 34]); ctx.beginPath(); ctx.arc(s[0], s[1] + 0.3 * k, 0.2 * k, 0, HB.TAU); ctx.fill();
      HB.glow(ctx, s[0], s[1] + (g ? 0.3 : -0.3) * k, 1.0 * k, g ? [90, 255, 150] : [255, 80, 50], 0.65);
    });
  }
  function approach(ctx, sg, xa, xb) {
    /* xa..xb（世界X）の取付け桁 */
    const top = BR.deckY, bot = top - 1.3;
    if (vis(0, 1, 0, xa, top, 70)) {
      ctx.fillStyle = css(shn(deckCol, 0, 1, 0)); ctx.beginPath(); quad(ctx, xa, top, ZF, xb, top, ZF, xb, top, ZB, xa, top, ZB); ctx.fill();
      if (!MIR) {
        ctx.strokeStyle = css([0, 0, 0], 0.1); ctx.lineWidth = 1; ctx.beginPath();
        for (let x = Math.ceil(Math.min(xa, xb) / 1.5) * 1.5; x < Math.max(xa, xb); x += 1.5) seg(ctx, x, top, ZF, x, top, ZB);
        ctx.stroke();
        ctx.fillStyle = css(P.shade(hex('#e9c531'), 0.8), 0.7); ctx.beginPath(); quad(ctx, xa, top + 0.01, 69.92, xb, top + 0.01, 69.92, xb, top + 0.01, 70.08, xa, top + 0.01, 70.08); ctx.fill();
      }
    }
    [[ZF, -1], [ZB, 1]].forEach(e => {
      if (!vis(0, 0, e[1], xa, top, e[0])) return;
      ctx.fillStyle = css(blueFace(0, 0, e[1])); ctx.beginPath(); quad(ctx, xa, top, e[0], xb, top, e[0], xb, bot, e[0], xa, bot, e[0]); ctx.fill();
      if (MIR) return;
      ctx.fillStyle = css(mix(blueFace(0, 0, e[1]), [255, 255, 255], 0.35)); ctx.beginPath(); quad(ctx, xa, top, e[0], xb, top, e[0], xb, top - 0.1, e[0], xa, top - 0.1, e[0]); ctx.fill();
      ctx.strokeStyle = css(P.shade(MAT.blueDeep, 0.4), 0.5); ctx.lineWidth = 1; ctx.beginPath();
      for (let x = Math.ceil(Math.min(xa, xb) / 1.5) * 1.5 + 0.2; x < Math.max(xa, xb); x += 1.5) seg(ctx, x, top - 0.15, e[0] + e[1] * 0.01, x, bot + 0.1, e[0] + e[1] * 0.01);
      ctx.stroke();
      if (P.lights > 0.3) for (let x = Math.ceil(Math.min(xa, xb)); x < Math.max(xa, xb); x += 1.6) { const q = proj(x, top - 0.14, e[0], S1); if (q && q[2] > 1) HB.glow(ctx, q[0], q[1], 0.5 * q[2] + 1, [190, 228, 255], 0.75 * P.lights); }
    });
    if (vis(0, -1, 0, xa, bot, 70)) { ctx.fillStyle = css(P.shade(MAT.blueDeep, 0.3)); ctx.beginPath(); quad(ctx, xa, bot, ZF, xb, bot, ZF, xb, bot, ZB, xa, bot, ZB); ctx.fill(); }
    if (!MIR) {
      const toW = (x, y) => [x, top + y];
      railing(ctx, toW, Math.min(xa, xb), Math.max(xa, xb), ZF + 0.06, 1.5, true);
      railing(ctx, toW, Math.min(xa, xb), Math.max(xa, xb), ZB - 0.06, 1.5, true);
    }
    /* 細い中間橋脚 */
    for (let X = 33.6; X < 62; X += 12.5) {
      const x = sg * X; if (x < Math.min(xa, xb) || x > Math.max(xa, xb)) continue;
      ctx.fillStyle = css(shn(MAT.concrete, -C.s, 0, -C.c)); ctx.beginPath(); beam(ctx, x, -0.3, 70, x, bot, 70, 1.1); ctx.fill();
      ctx.beginPath(); quad(ctx, x - 0.6, bot, ZF + 0.6, x + 0.6, bot, ZF + 0.6, x + 0.6, bot, ZB - 0.6, x - 0.6, bot, ZB - 0.6); ctx.fill();
    }
  }
  function gate(ctx, sg, a, blink) {
    const x = sg * BR.gateX, zp = ZF + 0.25, y0 = BR.deckY, py = y0 + 1.15, len = 3.7;
    ctx.fillStyle = css(P.shade(hex('#f0c22a'), 0.8)); ctx.beginPath(); beam(ctx, x, y0, zp, x, py + 0.3, zp, 0.36); ctx.fill();
    const ang = lerp(Math.PI / 2, 0, HB.ease(clamp(a, 0, 1)));
    const ex = Math.cos(ang) * len, ey = Math.sin(ang) * len;
    for (let k = 0; k < 6; k++) {
      const u0 = k / 6, u1 = (k + 1) / 6;
      ctx.fillStyle = css(P.shade(k % 2 ? MAT.red : MAT.white, 0.85)); ctx.beginPath();
      beam(ctx, x, py + ey * u0, zp + ex * u0, x, py + ey * u1, zp + ex * u1, 0.17); ctx.fill();
    }
    if (MIR) return;
    for (let k = 0; k < 2; k++) {
      const q = proj(x + (k ? 0.3 : -0.3) * sg, py + 0.65, zp, S1); if (!q) continue;
      const on = blink > 0 && ((blink * 2.2 + k * 0.5) % 1) < 0.5;
      ctx.fillStyle = on ? css([255, 70, 50]) : css(P.shade(hex('#7a2a22'), 0.7)); ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1, 0.15 * q[2]), 0, HB.TAU); ctx.fill();
      if (on) HB.glow(ctx, q[0], q[1], 1.0 * q[2], [255, 80, 50], 0.75);
    }
  }
  function beacon(ctx, sg, on, t) {
    const x = sg * 23.7, z = ZF + 0.15, y0 = BR.deckY;
    ctx.fillStyle = css(P.shade(hex('#cfd5da'), 0.8)); ctx.beginPath(); beam(ctx, x, y0, z, x, y0 + 3.4, z, 0.12); ctx.fill();
    const q = proj(x, y0 + 3.6, z, S1); if (!q || MIR) return;
    const pulse = on ? 0.5 + 0.5 * Math.sin(t * 9 + sg) : 0;
    ctx.fillStyle = on ? css(mix([200, 120, 20], [255, 214, 90], pulse)) : css(P.shade(hex('#c98a1e'), 0.7));
    ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1, 0.22 * q[2]), 0, HB.TAU); ctx.fill();
    if (on) HB.glow(ctx, q[0], q[1], 1.9 * q[2] * (0.6 + 0.4 * pulse), [255, 196, 70], 0.5 + 0.35 * pulse);
  }

  /* ================= 1コマの描画 ================= */
  /* S: { P, t, set, th:[左,右], gate, blink, moving, green, ships, people, drawShip, drawPerson, fore, ripples, puffs, back } */
  V3.S = null;
  const objs = [];
  function enq(d, fn, a, b, c) { objs.push({ d: d, fn: fn, a: a, b: b, c: c }); }
  /* 左右の取付け桁を、いくつかに分けて奥行き順に並べる（見下ろすと長いので） */
  function queueBridge(S) {
    const th = S.th;
    for (let sg = -1; sg <= 1; sg += 2) {
      const cuts = [20.15, 27, 35, 44, 53, 62];
      for (let i = 0; i < cuts.length - 1; i++) {
        const xa = sg * cuts[i], xb = sg * cuts[i + 1];
        enq(depth((xa + xb) / 2, 70) + 0.5, (ctx) => approach(ctx, sg, xa, xb));
      }
      enq(depth(sg * 21.3, 70) + 0.6, ctx => pier(ctx, sg));
      enq(depth(sg * BR.gateX, ZF) - 0.2, ctx => gate(ctx, sg, S.gate, S.blink));
      enq(depth(sg * 23.7, ZF) - 0.1, ctx => beacon(ctx, sg, S.moving, S.t));
      HB.DECK_LAMPS.concat([sg * 49.5, sg * 59]).forEach(X => { if (X * sg > 0) [ZF + 0.1, ZB - 0.1].forEach(z => enq(depth(X, z), ctx => drawLampW(ctx, X, BR.deckY, z))); });
    }
    for (let i = 0; i < 2; i++) {
      const lf = BR.leaf[i], th0 = th[i];
      /* 葉の代表点: 回転軸から先端までの中ほど */
      const mx = lf.X + lf.dir * Math.cos(th0) * lf.len * 0.45, d = depth(mx, 70);
      const camZ = C.z, nearZ = camZ < 70 ? ZF : ZB, farZ = camZ < 70 ? ZB : ZF;
      enq(d + 0.3, ctx => { setLeaf(i, th0); drawLeafPart(ctx, farZ, true); cylinder(ctx, i, th0, farZ + (farZ > 70 ? 0.35 : -0.35)); setLeaf(i, th0); drawLeafPart(ctx, 0, false); drawLeafPart(ctx, nearZ, true); cylinder(ctx, i, th0, nearZ + (nearZ > 70 ? 0.35 : -0.35)); });
    }
  }
  function queueWorld() {
    for (let i = 0; i < BLD.length; i++) { const b = BLD[i], d = depth((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); if (d > -40) enq(d + 10, ctx => building(ctx, b)); }
    for (let i = 0; i < TREES.length; i++) { const t = TREES[i], d = depth(t[0], t[1]); if (d > C.near) enq(d, ctx => drawTree(ctx, t)); }
    for (let i = 0; i < LAMPS.length; i++) { const l = LAMPS[i], d = depth(l[0], l[1]); if (d > 1) enq(d, ctx => drawLampW(ctx, l[0], BY, l[1])); }
    LIGHTHOUSE.forEach(L => { const d = depth(L.X, L.Z); if (d > 1) enq(d, ctx => drawLighthouse(ctx, L)); });
  }
  function runQueue(ctx) {
    objs.sort((a, b) => b.d - a.d);
    for (let i = 0; i < objs.length; i++) { const o = objs[i]; o.fn(ctx, o.a, o.b, o.c); }
    objs.length = 0;
  }

  /* 空（グラデーション・雲） */
  function drawBackdrop(ctx, S, mirror) {
    const L = S.back, k = L.k;
    ctx.save();
    if (mirror) { ctx.translate(0, 2 * HB.FAR_WL * k); ctx.scale(1, -1); }
    ctx.drawImage(L.c, L.x0 * k, L.y0 * k, L.w * k, L.h * k);
    if (!mirror && L.y0 * k > F.y0) ctx.drawImage(L.c, 0, 0, L.c.width, 1, L.x0 * k, F.y0 - 2, L.w * k, L.y0 * k - F.y0 + 3);   // 絵の上の空を、いちばん上の色でのばす
    /* 雲（どの方角にも浮かぶように4方向に置く） */
    const defs = HB.CLOUD_DEF, cl = S.set.clouds;
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i], cx = S.cloudX[i] + d.w / 2;
      for (let q = 0; q < 4; q++) {
        let rel = Math.atan2(cx, 1190) + q * Math.PI / 2 - C.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        if (Math.abs(rel) > 1.1) continue;
        const sx = C.f * Math.tan(rel), w = d.w * k, h = d.h * k, y = (d.y - q * 22) * k;
        if (sx + w < F.x0 || sx - w > F.x1) continue;
        ctx.globalAlpha = mirror ? 0.8 : 1; ctx.drawImage(cl[i].c, sx - w / 2, y - h, w, h);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  V3.draw = function (ctx, S) {
    V3.S = S; light(S.P); treeSp = S.trees;
    const t = S.t, W = V3.water;
    V3.setT(ctx);
    /* 空と遠景 */
    ctx.fillStyle = css(S.P.skyTop); ctx.fillRect(F.x0, F.y0, F.dw, -F.y0 + 10);
    drawBackdrop(ctx, S, false);

    /* --- 水に映る形 --- */
    const r = W.reflBegin(); W.reflPlain();
    drawBackdrop(r, S, true);
    MIR = true;
    drawLand(r);
    queueWorld(); queueBridge(S);
    if (S.ships) S.ships.forEach(s => enq(depth(s.X, s.z), (c) => S.drawShip(c, s, true)));
    runQueue(r);
    MIR = false;

    /* --- 水面 --- */
    V3.setT(ctx);
    const sp = W.spec(), azS = Math.atan2(S.P.sunX, 1190) - C.yaw, rel = Math.atan2(Math.sin(azS), Math.cos(azS));
    sp.sunX = Math.abs(rel) < 1.0 ? C.f * Math.tan(rel) : 0; sp.sunK = Math.abs(rel) < 1.0 ? 1 : 0;
    W.draw(ctx, S.P, t, S.glint, C.x * C.s + C.z * C.c, C.x * C.c - C.z * C.s);
    /* 航跡・波紋 */
    const pj = (X, Z, d) => (depth(X + d, Z) < 1 ? null : proj(X + d, 0, Z, [0, 0, 0]));   // 船は Z の向きに進むので、帯の幅は X へ
    if (S.ships) S.ships.forEach(s => W.drawWake(ctx, S.P, s.wake, pj));
    drawRipples(ctx);

    /* --- 陸・建物・橋・船・人 --- */
    drawLand(ctx);
    queueWorld(); queueBridge(S);
    if (S.ships) S.ships.forEach(s => enq(depth(s.X, s.z), (c) => S.drawShip(c, s, false)));
    if (S.people) S.people.forEach(p => { const d = depth(p.X, p.lz); if (d > 0.4) enq(d - 0.05, c => S.drawPerson(c, p)); });
    if (S.puffs) for (let i = 0; i < S.puffs.length; i++) { const p = S.puffs[i], d = depth(p.X, p.Z); if (d > 1) enq(d, c => drawPuff(c, p)); }
    runQueue(ctx);
  };

  /* 湯気・排気 */
  let puffTex = null;
  function drawPuff(ctx, p) {
    if (!puffTex) { puffTex = HB.mk(64, 64); const x = puffTex.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    const q = proj(p.X, p.Y, p.Z, S1); if (!q) return;
    const u = p.age / p.life, rr = p.s * (0.6 + u * 2.2) * q[2];
    ctx.globalAlpha = 0.5 * (1 - u) * Math.min(1, p.age * 6); ctx.drawImage(puffTex, q[0] - rr, q[1] - rr, rr * 2, rr * 2); ctx.globalAlpha = 1;
  }

  /* 波紋（3Dの水面） */
  const rip = V3.ripples = [];
  V3.addRipple = function (X, Z, size) { if (rip.length > 24) rip.shift(); rip.push({ X: X, Z: Z, t: 0, size: size || 1, life: 2.6 }); };
  V3.updateRipples = function (dt) { for (let i = rip.length - 1; i >= 0; i--) { rip[i].t += dt; if (rip[i].t > rip[i].life) rip.splice(i, 1); } };
  /* 画面の点 → 水面の点 */
  V3.ground = function (x, y) {
    if (y <= 2) return null;
    const zc = C.f * C.y / y, xc = x * zc / C.f;
    return [C.x + xc * C.c + zc * C.s, C.z - xc * C.s + zc * C.c];
  };
  function drawRipples(ctx) {
    for (let i = 0; i < rip.length; i++) {
      const r = rip[i], q = proj(r.X, 0, r.Z, S1); if (!q) continue;
      const k = C.y / Math.max(1, depth(r.X, r.Z)), u = r.t / r.life;
      for (let n = 0; n < 3; n++) {
        const rad = (0.25 + (r.t - n * 0.28) * 1.15) * r.size; if (rad <= 0.05) continue;
        const a = (1 - u) * (1 - u) * (0.6 - n * 0.15); if (a <= 0.01) continue;
        const rx = rad * q[2], ry = Math.max(0.6, rx * k);
        ctx.lineWidth = Math.max(0.8, 0.07 * q[2]); ctx.strokeStyle = css(P.glint, a); ctx.beginPath(); ctx.ellipse(q[0], q[1], rx, ry, 0, 0, HB.TAU); ctx.stroke();
      }
    }
  }

  /* 3Dの水面（反射とさざ波）: カメラの高さが変わるときに作り直す */
  V3.water = HB.makeWater(() => ({ f: C.f, h: C.y, top: 3, frame: F, setT: V3.setT }));
  let wKey = '';
  V3.prepare = function (f, h) {
    const key = f + ':' + h.toFixed(2) + ':' + F.cw + 'x' + F.ch;
    if (key !== wKey) { C.f = f; C.y = h; V3.water.init(); wKey = key; }
  };
  V3.invalidate = function () { wKey = ''; };
})();
