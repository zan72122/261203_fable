/* f05 — 合掌造りの家。頂点は簡易投影(L.houseP)で計算し、Canvas 2D で塗る。
   paint(ctx,'autumn'|'snowB') は起動時に1回だけ。drawSnow は屋根の雪の厚みを毎フレーム描く */
(function () {
  'use strict';
  const S = window.S,
    L = S.L;
  const H = L.house;
  const { clamp, lerp, sstep } = S;
  const hp = (u, y, w) => L.houseP(u, y, w);

  const slopeLen = Math.hypot(H.eu, H.hr - H.ey);
  const NR = [(H.hr - H.ey) / slopeLen, H.eu / slopeLen]; // 右屋根面の外向き法線 (u,y)
  const DN = [H.eu / slopeLen, -(H.hr - H.ey) / slopeLen]; // 右屋根面を下る向き
  const yIn = H.hr - H.T / NR[1]; // 茅の内側の頂点
  const inE = [H.eu - H.T * NR[0], H.ey - H.T * NR[1]]; // 茅の内側の軒
  const umax = (y) => (inE[0] * (yIn - y)) / (yIn - inE[1]);
  const yWall = inE[1] + ((inE[0] - H.a) * (yIn - inE[1])) / inE[0];
  const wF = -H.wl,
    rF = -H.rl;

  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function line(ctx, a, b) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  // 妻面(w 固定)上の長方形
  function grect(u0, y0, u1, y1, w) {
    return [hp(u0, y0, w), hp(u1, y0, w), hp(u1, y1, w), hp(u0, y1, w)];
  }
  // 右屋根面上の点 t:0=軒 1=棟
  function roofPt(t, w, lift) {
    lift = lift || 0;
    return hp(H.eu * (1 - t) + NR[0] * lift, H.ey + (H.hr - H.ey) * t + NR[1] * lift, w);
  }

  const House = (S.House = {});

  House.bbox = function () {
    const pts = [];
    for (const w of [-H.rl, H.rl]) {
      pts.push(hp(H.eu, H.ey, w), hp(-H.eu, H.ey, w), hp(0, H.hr + 0.8, w));
    }
    for (const w of [-H.wl, H.wl]) pts.push(hp(H.a, -0.3, w), hp(-H.a, -0.3, w));
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const p of pts) {
      x0 = Math.min(x0, p[0]);
      y0 = Math.min(y0, p[1]);
      x1 = Math.max(x1, p[0]);
      y1 = Math.max(y1, p[1]);
    }
    return { x: Math.floor(x0 - 14), y: Math.floor(y0 - 14), w: Math.ceil(x1 - x0 + 28), h: Math.ceil(y1 - y0 + 26) };
  };

  // 地面との境(画面座標)。左の妻の角 → 手前の角 → 右奥の角
  House.baseLine = function () {
    return [hp(-H.a, 0, wF), hp(H.a, 0, wF), hp(H.a, 0, H.wl)];
  };
  House.zRef = function () {
    return L.houseW(H.a, 0, wF)[2] + 3.0;
  };

  // 窓(あかりを灯す用)
  const SHOJI = [
    // [u0,y0,u1,y1]
    [-4.25, 0.72, -2.55, 2.02],
    [-2.15, 0.72, -0.45, 2.02],
    [2.75, 0.72, 4.35, 2.02],
    [-3.05, 3.15, -1.85, 4.4],
    [-1.4, 3.15, -0.2, 4.4],
    [0.2, 3.15, 1.4, 4.4],
    [1.85, 3.15, 3.05, 4.4],
    [-1.35, 5.5, -0.25, 6.5],
    [0.25, 5.5, 1.35, 6.5],
    [-0.42, 7.42, 0.42, 8.12],
  ];
  let glowCache = null;
  House.glowPolys = function () {
    if (glowCache && glowCache.W === S.W) return glowCache.list;
    const list = SHOJI.map((s) => grect(s[0], s[1], s[2], s[3], wF));
    list.push(grect(0.6, 1.05, 2.16, 1.98, wF)); // 戸の障子
    glowCache = { W: S.W, list };
    return list;
  };

  function shoji(ctx, s, w, r) {
    const q = grect(s[0], s[1], s[2], s[3], w);
    poly(ctx, q);
    const g = ctx.createLinearGradient(q[0][0], q[3][1], q[0][0], q[0][1]);
    g.addColorStop(0, '#e9e2cf');
    g.addColorStop(1, '#f3eddc');
    ctx.fillStyle = g;
    ctx.fill();
    // 桟
    ctx.strokeStyle = 'rgba(72,54,40,0.8)';
    ctx.lineWidth = 0.9;
    const nu = Math.max(2, Math.round((s[2] - s[0]) / 0.42)),
      ny = Math.max(2, Math.round((s[3] - s[1]) / 0.45));
    for (let i = 1; i < nu; i++) {
      const u = lerp(s[0], s[2], i / nu);
      line(ctx, hp(u, s[1], w), hp(u, s[3], w));
    }
    for (let i = 1; i < ny; i++) {
      const y = lerp(s[1], s[3], i / ny);
      line(ctx, hp(s[0], y, w), hp(s[2], y, w));
    }
    ctx.strokeStyle = '#3d2e24';
    ctx.lineWidth = 2.2;
    poly(ctx, q);
    ctx.stroke();
  }

  House.paint = function (ctx, mode) {
    const snow = mode === 'snowB';
    const r = S.rng(77);
    const grain = House._g || (House._g = S.noiseTile(128, 40, 2, 55, (t) => [255, 255, 255, sstep(0.48, 0.7, t) * 255]));
    const blot = House._b || (House._b = S.noiseTile(128, 5, 3, 56, (t) => [255, 255, 255, sstep(0.45, 0.75, t) * 255]));
    const pat = (tile, col) => ctx.createPattern(S.tint(tile, col), 'repeat');

    const roofQ = [hp(H.eu, H.ey, rF), hp(H.eu, H.ey, H.rl), hp(0, H.hr, H.rl), hp(0, H.hr, rF)];
    const bandR = [hp(H.eu, H.ey, rF), hp(0, H.hr, rF), hp(0, yIn, rF), hp(inE[0], inE[1], rF)];
    const bandL = [hp(-H.eu, H.ey, rF), hp(0, H.hr, rF), hp(0, yIn, rF), hp(-inE[0], inE[1], rF)];

    if (!snow) {
      // --- 右の長い壁(軒の下で陰) ---
      const yt = yWall + 0.5;
      let q = [hp(H.a, 0, wF), hp(H.a, 0, H.wl), hp(H.a, yt, H.wl), hp(H.a, yt, wF)];
      poly(ctx, q);
      let g = ctx.createLinearGradient(0, q[3][1], 0, q[0][1]);
      g.addColorStop(0, '#231c18');
      g.addColorStop(0.5, '#3a2f27');
      g.addColorStop(1, '#4a3c31');
      ctx.fillStyle = g;
      ctx.fill();
      // しっくいの小壁と柱
      for (let w = -H.wl; w < H.wl - 0.1; w += 2.0) {
        const pq = [hp(H.a, 0.95, w + 0.18), hp(H.a, 0.95, w + 1.82), hp(H.a, 1.72, w + 1.82), hp(H.a, 1.72, w + 0.18)];
        poly(ctx, pq);
        ctx.fillStyle = (Math.round(w) / 2) % 3 === 0 ? 'rgba(214,206,186,0.5)' : 'rgba(150,142,128,0.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(24,18,14,0.9)';
        ctx.lineWidth = 2.4;
        line(ctx, hp(H.a, 0, w), hp(H.a, yt, w));
      }
      // 土台石
      ctx.strokeStyle = 'rgba(128,124,116,0.9)';
      ctx.lineWidth = 3;
      line(ctx, hp(H.a, 0.06, wF), hp(H.a, 0.06, H.wl));

      // --- 妻壁 ---
      const wall = [hp(-H.a, 0, wF), hp(H.a, 0, wF), hp(H.a, yWall, wF), hp(0, yIn, wF), hp(-H.a, yWall, wF)];
      ctx.save();
      poly(ctx, wall);
      ctx.clip();
      g = ctx.createLinearGradient(wall[0][0], 0, wall[1][0], 0);
      g.addColorStop(0, '#927b64');
      g.addColorStop(1, '#84705b');
      ctx.fillStyle = g;
      ctx.fillRect(wall[0][0] - 20, hp(0, yIn, wF)[1] - 20, wall[1][0] - wall[0][0] + 40, 600);
      // 板(たて)
      for (let u = -H.a; u < H.a; u += 0.24) {
        const k = r();
        const pq = [hp(u, 0, wF), hp(u + 0.24, 0, wF), hp(u + 0.24, yIn, wF), hp(u, yIn, wF)];
        poly(ctx, pq);
        ctx.fillStyle = k < 0.5 ? 'rgba(56,40,28,' + (0.05 + k * 0.3) + ')' : 'rgba(196,176,150,' + (k - 0.5) * 0.3 + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,28,20,0.5)';
        ctx.lineWidth = 0.8;
        line(ctx, pq[0], pq[3]);
      }
      ctx.fillStyle = pat(grain, 'rgb(50,36,26)');
      ctx.globalAlpha = 0.22;
      ctx.fillRect(wall[0][0] - 20, hp(0, yIn, wF)[1] - 20, wall[1][0] - wall[0][0] + 40, 600);
      ctx.globalAlpha = 1;
      // 1階は下見板で少し暗い
      poly(ctx, grect(-H.a, 0, H.a, 0.72, wF));
      ctx.fillStyle = 'rgba(46,34,26,0.4)';
      ctx.fill();
      // はり(横木)
      const beams = [
        [2.42, 2.72],
        [4.82, 5.04],
        [6.92, 7.1],
      ];
      for (const b of beams) {
        const um = umax(b[0]) + 0.3;
        const bq = grect(-um, b[0], um, b[1], wF);
        poly(ctx, bq);
        ctx.fillStyle = '#3a2b21';
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,124,96,0.6)';
        ctx.lineWidth = 1.2;
        line(ctx, bq[3], bq[2]);
        // はりの下の影
        poly(ctx, grect(-um, b[0] - 0.22, um, b[0], wF));
        ctx.fillStyle = 'rgba(30,20,14,0.25)';
        ctx.fill();
      }
      // 柱
      ctx.strokeStyle = '#3a2b21';
      for (const u of [-H.a + 0.12, -2.35, 0.0, 2.45, H.a - 0.12]) {
        ctx.lineWidth = 3.4;
        line(ctx, hp(u, 0, wF), hp(u, 2.5, wF));
      }
      for (const u of [-1.62, 1.62]) {
        ctx.lineWidth = 2.6;
        line(ctx, hp(u, 2.7, wF), hp(u, 4.85, wF));
      }
      // 戸
      const door = grect(0.45, 0.08, 2.3, 2.1, wF);
      poly(ctx, door);
      ctx.fillStyle = '#2a201a';
      ctx.fill();
      shoji(ctx, [0.6, 1.05, 1.32, 1.98], wF, r);
      shoji(ctx, [1.44, 1.05, 2.16, 1.98], wF, r);
      ctx.strokeStyle = '#4a382c';
      ctx.lineWidth = 2;
      line(ctx, hp(1.38, 0.08, wF), hp(1.38, 2.1, wF));
      // 障子窓
      for (const s of SHOJI) shoji(ctx, s, wF, r);
      // 土台
      poly(ctx, grect(-H.a - 0.1, 0, H.a + 0.1, 0.14, wF));
      ctx.fillStyle = '#8c8880';
      ctx.fill();
      // 屋根の下の影
      const sh = [
        hp(-H.a, yWall, wF),
        hp(0, yIn, wF),
        hp(H.a, yWall, wF),
        hp(H.a, yWall - 1.0, wF),
        hp(0, yIn - 1.9, wF),
        hp(-H.a, yWall - 1.0, wF),
      ];
      poly(ctx, sh);
      g = ctx.createLinearGradient(0, hp(0, yIn, wF)[1], 0, hp(0, yIn - 1.9, wF)[1]);
      g.addColorStop(0, 'rgba(20,14,10,0.6)');
      g.addColorStop(1, 'rgba(20,14,10,0.0)');
      ctx.fillStyle = 'rgba(22,15,10,0.34)';
      ctx.fill();
      ctx.restore();

      // --- 軒裏(左のけらばの下) ---
      const under = [hp(-inE[0], inE[1], rF), hp(0, yIn, rF), hp(0, yIn, wF), hp(-inE[0], inE[1], wF)];
      poly(ctx, under);
      ctx.fillStyle = '#211813';
      ctx.fill();

      // --- 屋根面(茅) ---
      ctx.save();
      poly(ctx, roofQ);
      ctx.clip();
      g = ctx.createLinearGradient(roofQ[3][0], roofQ[3][1], roofQ[0][0] + 60, roofQ[0][1]);
      g.addColorStop(0, '#8a7964');
      g.addColorStop(0.5, '#786854');
      g.addColorStop(1, '#5e5142');
      ctx.fillStyle = g;
      ctx.fillRect(roofQ[3][0] - 40, roofQ[3][1] - 40, 900, 600);
      // 奥は少し明るく霞む
      g = ctx.createLinearGradient(roofQ[0][0], 0, roofQ[1][0], 0);
      g.addColorStop(0, 'rgba(160,150,136,0)');
      g.addColorStop(1, 'rgba(160,150,136,0.25)');
      ctx.fillStyle = g;
      ctx.fillRect(roofQ[3][0] - 40, roofQ[3][1] - 40, 900, 600);
      // こけ
      ctx.fillStyle = pat(blot, 'rgb(86,104,58)');
      ctx.globalAlpha = 0.36;
      ctx.fillRect(roofQ[3][0] - 40, roofQ[3][1] - 40, 900, 600);
      ctx.fillStyle = pat(grain, 'rgb(44,36,28)');
      ctx.globalAlpha = 0.3;
      ctx.fillRect(roofQ[3][0] - 40, roofQ[3][1] - 40, 900, 600);
      ctx.globalAlpha = 1;
      // 茅の流れ(軒へ向かうすじ)
      ctx.lineCap = 'round';
      for (let i = 0; i < 900; i++) {
        const w = r.r(-H.rl, H.rl),
          t0 = r(),
          dt = r.r(0.04, 0.16);
        const k = r();
        ctx.strokeStyle = k < 0.55 ? 'rgba(46,38,30,' + r.r(0.1, 0.3) + ')' : 'rgba(186,170,140,' + r.r(0.08, 0.26) + ')';
        ctx.lineWidth = r.r(0.7, 1.6);
        line(ctx, roofPt(t0, w), roofPt(Math.max(0, t0 - dt), w + r.r(-0.05, 0.05)));
      }
      // 葺きの段
      for (let i = 1; i < 11; i++) {
        const t = i / 11 + r.r(-0.01, 0.01);
        ctx.strokeStyle = 'rgba(40,32,26,0.2)';
        ctx.lineWidth = 2;
        line(ctx, roofPt(t, rF), roofPt(t, H.rl));
        ctx.strokeStyle = 'rgba(190,176,150,0.14)';
        ctx.lineWidth = 1.2;
        line(ctx, roofPt(t + 0.012, rF), roofPt(t + 0.012, H.rl));
      }
      // 軒先の陰
      g = ctx.createLinearGradient(0, roofPt(0, rF)[1], 0, roofPt(0.16, rF)[1]);
      poly(ctx, [roofPt(0, rF), roofPt(0, H.rl), roofPt(0.1, H.rl), roofPt(0.1, rF)]);
      ctx.fillStyle = 'rgba(36,28,22,0.3)';
      ctx.fill();
      ctx.restore();
      // 軒の切り口
      poly(ctx, [hp(H.eu, H.ey, rF), hp(H.eu, H.ey, H.rl), hp(H.eu - 0.18, H.ey - 0.42, H.rl), hp(H.eu - 0.18, H.ey - 0.42, rF)]);
      ctx.fillStyle = '#2c231c';
      ctx.fill();

      // --- けらば(茅の切り口) ---
      for (const side of [0, 1]) {
        const band = side === 0 ? bandL : bandR;
        const sg = side === 0 ? -1 : 1;
        ctx.save();
        poly(ctx, band);
        ctx.clip();
        g = ctx.createLinearGradient(band[0][0], band[0][1], band[3][0], band[3][1]);
        g.addColorStop(0, side === 0 ? '#9c8a72' : '#7d6d5a');
        g.addColorStop(1, side === 0 ? '#6c5d4c' : '#544739');
        ctx.fillStyle = g;
        ctx.fillRect(band[0][0] - 400, band[1][1] - 20, 800, 600);
        // 重なった茅の層
        for (let i = 1; i < 5; i++) {
          const f = i / 5;
          ctx.strokeStyle = 'rgba(38,30,24,0.34)';
          ctx.lineWidth = 1.3;
          line(
            ctx,
            hp(sg * (H.eu - H.T * NR[0] * f), H.ey - H.T * NR[1] * f, rF),
            hp(0, H.hr - (H.T / NR[1]) * f, rF)
          );
        }
        // 切り口のつぶつぶ
        for (let i = 0; i < 520; i++) {
          const t = r(),
            f = r();
          const u = sg * (H.eu * (1 - t) - H.T * NR[0] * f * (1 - t * 0.2)),
            y = H.ey + (H.hr - H.ey) * t - H.T * NR[1] * f;
          const p = hp(u, y, rF);
          ctx.fillStyle = r() < 0.5 ? 'rgba(40,32,24,0.4)' : 'rgba(210,196,166,0.36)';
          ctx.fillRect(p[0], p[1], r.r(0.8, 2.2), r.r(0.8, 1.8));
        }
        ctx.restore();
      }
      // 軒の端の切り口(左右)
      // 棟(茅の束)
      ctx.strokeStyle = '#6d5e4c';
      ctx.lineCap = 'round';
      ctx.lineWidth = 9;
      line(ctx, hp(0, H.hr + 0.05, rF + 0.1), hp(0, H.hr + 0.05, H.rl - 0.1));
      ctx.strokeStyle = 'rgba(160,144,118,0.7)';
      ctx.lineWidth = 3;
      line(ctx, hp(0, H.hr + 0.2, rF + 0.1), hp(0, H.hr + 0.2, H.rl - 0.1));
      ctx.strokeStyle = '#3b2e24';
      for (let w = rF + 0.9; w < H.rl; w += 1.9) {
        ctx.lineWidth = Math.max(2, (0.16 * S.F) / L.houseW(0, 0, w)[2]);
        line(ctx, hp(0.34, H.hr - 0.42, w), hp(0, H.hr + 0.36, w));
      }
      ctx.lineCap = 'butt';
    } else {
      // ================= うっすら雪 =================
      // 屋根面
      ctx.save();
      poly(ctx, roofQ);
      ctx.clip();
      let g = ctx.createLinearGradient(roofQ[3][0], roofQ[3][1], roofQ[0][0] + 60, roofQ[0][1]);
      g.addColorStop(0, '#f4f7fb');
      g.addColorStop(1, '#dde4ee');
      ctx.fillStyle = g;
      ctx.fillRect(roofQ[3][0] - 40, roofQ[3][1] - 40, 900, 600);
      ctx.lineCap = 'round';
      // 茅が少し透ける
      for (let i = 0; i < 260; i++) {
        const w = r.r(-H.rl, H.rl),
          t0 = r(),
          dt = r.r(0.03, 0.1);
        ctx.strokeStyle = 'rgba(120,108,90,' + r.r(0.08, 0.22) + ')';
        ctx.lineWidth = r.r(0.7, 1.4);
        line(ctx, roofPt(t0, w), roofPt(Math.max(0, t0 - dt), w));
      }
      for (let i = 1; i < 11; i++) {
        const t = i / 11;
        ctx.strokeStyle = 'rgba(150,166,194,0.3)';
        ctx.lineWidth = 2;
        line(ctx, roofPt(t, rF), roofPt(t, H.rl));
      }
      ctx.fillStyle = pat(blot, 'rgb(255,255,255)');
      ctx.globalAlpha = 0.6;
      ctx.fillRect(roofQ[3][0] - 40, roofQ[3][1] - 40, 900, 600);
      ctx.globalAlpha = 1;
      ctx.restore();
      // 棟の雪
      ctx.strokeStyle = '#f6f8fc';
      ctx.lineCap = 'round';
      ctx.lineWidth = 8;
      line(ctx, hp(0, H.hr + 0.22, rF + 0.1), hp(0, H.hr + 0.22, H.rl - 0.1));
      // けらばの上の細い雪
      ctx.lineWidth = 4;
      line(ctx, hp(-H.eu, H.ey + 0.06, rF), hp(0, H.hr + 0.1, rF));
      line(ctx, hp(H.eu, H.ey + 0.06, rF), hp(0, H.hr + 0.1, rF));
      // はりの上
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(244,247,252,0.95)';
      for (const y of [2.74, 5.06, 7.12]) {
        const um = umax(y) + 0.28;
        line(ctx, hp(-um, y, wF), hp(um, y, wF));
      }
      ctx.lineCap = 'butt';
    }
  };

  // ---- 屋根に積もった雪の層(毎フレーム) ---------------------------------
  // t: 厚み(m)。sy: 沈み(px)。lit: 0=くもり 1=日なた
  const LIPN = 12;
  const lipPts = [];
  for (let k = 0; k <= LIPN; k++) lipPts.push([0, 0]);
  House.drawSnow = function (ctx, t, sy, lit) {
    if (t <= 0.01) return;
    const a = sstep(0.0, 0.14, t);
    const lip = 0.16 + 0.24 * t; // 軒先のせり出し
    const cy = H.hr + t * 0.95; // 棟の雪の高さ
    const sunny = lit > 0.5;
    const q = (u, y, w) => {
      const p = hp(u, y, w);
      return [p[0], p[1] + sy];
    };
    const wf = rF - 0.12 * t,
      wb = H.rl + 0.1 * t;
    // 軒先の雪のふち(でこぼこ)
    for (let k = 0; k <= LIPN; k++) {
      const f = k / LIPN;
      const w = lerp(wf, wb, f);
      const lk = lip * (1 + 0.42 * Math.sin(k * 2.1 + 0.7) + 0.22 * Math.sin(k * 4.7 + 1.9));
      const tk = t * (1 + 0.07 * Math.sin(k * 3.3 + 0.4));
      const p = q(H.eu + NR[0] * tk + DN[0] * lk, H.ey + NR[1] * tk + DN[1] * lk, w);
      lipPts[k][0] = p[0];
      lipPts[k][1] = p[1];
    }
    const e1 = lipPts[0],
      e2 = lipPts[LIPN];
    const c2 = q(0, cy, wb),
      c1 = q(0, cy, wf);
    const b1 = q(H.eu, H.ey, rF),
      b2 = q(H.eu, H.ey, H.rl);
    const ap = q(0, H.hr, rF);
    const eU = H.eu + NR[0] * t + DN[0] * lip,
      eY = H.ey + NR[1] * t + DN[1] * lip;
    const l1 = q(-eU, eY, wf),
      lb = q(-H.eu, H.ey, rF);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const lipPath = (rev) => {
      if (!rev) {
        for (let k = 1; k <= LIPN; k++) {
          const p0 = lipPts[k - 1],
            p1 = lipPts[k];
          ctx.quadraticCurveTo(p0[0], p0[1] + (k % 2 ? 1.5 : 0) * t, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
        }
        ctx.lineTo(e2[0], e2[1]);
      } else {
        for (let k = LIPN - 1; k >= 0; k--) {
          const p0 = lipPts[k + 1],
            p1 = lipPts[k];
          ctx.quadraticCurveTo(p0[0], p0[1] + (k % 2 ? 0 : 1.5) * t, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
        }
        ctx.lineTo(e1[0], e1[1]);
      }
    };

    // 軒先の厚み(下向きの面: 陰)
    ctx.beginPath();
    ctx.moveTo(b1[0], b1[1]);
    ctx.lineTo(b2[0], b2[1]);
    ctx.lineTo(e2[0], e2[1]);
    lipPath(true);
    ctx.closePath();
    let g = ctx.createLinearGradient(0, e1[1] - 4, 0, b1[1]);
    g.addColorStop(0, sunny ? '#d4dff0' : '#d6dee9');
    g.addColorStop(1, sunny ? '#9fb3d4' : '#aebbd0');
    ctx.fillStyle = g;
    ctx.fill();

    // 上面
    ctx.beginPath();
    ctx.moveTo(e1[0], e1[1]);
    lipPath(false);
    ctx.lineTo(c2[0], c2[1]);
    ctx.lineTo(c1[0], c1[1]);
    ctx.closePath();
    g = ctx.createLinearGradient(c1[0], c1[1], e1[0] + 40, e1[1]);
    if (sunny) {
      g.addColorStop(0, '#f6f9fd');
      g.addColorStop(0.45, '#e6edf8');
      g.addColorStop(1, '#cfdbee');
    } else {
      g.addColorStop(0, '#f7f9fc');
      g.addColorStop(0.5, '#eceff5');
      g.addColorStop(1, '#dde3ec');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = sunny ? '#eef3fa' : '#eef1f6';
    ctx.lineWidth = Math.min(8, 1.5 + t * 5);
    ctx.stroke();
    // 奥へ向かってわずかに霞む + 雪のたわみ
    ctx.save();
    ctx.clip();
    g = ctx.createLinearGradient(e1[0], 0, e2[0], 0);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(196,208,226,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(c1[0] - 20, c1[1] - 20, e2[0] - c1[0] + 200, b1[1] - c1[1] + 120);
    // 雪のたわみ(ごくうすく、ゆるい波)
    const sag = 0.035 + 0.06 * sstep(0.2, 1.0, t);
    for (const f of [0.3, 0.63]) {
      const u = H.eu * (1 - f) + NR[0] * t,
        y = H.ey + (H.hr - H.ey) * f + NR[1] * t;
      const span = wb - wf;
      const p0 = q(u, y, wf + span * 0.04),
        p1 = q(u, y + 0.25, wf + span * 0.3),
        p2 = q(u, y - 0.2, wf + span * 0.62),
        p3 = q(u, y + 0.1, wf + span * (f > 0.5 ? 0.9 : 0.97));
      ctx.strokeStyle = 'rgba(150,170,206,' + sag + ')';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + sag * 2.4 + ')';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1] + 6);
      ctx.bezierCurveTo(p1[0], p1[1] + 6, p2[0], p2[1] + 6, p3[0], p3[1] + 6);
      ctx.stroke();
    }
    ctx.restore();

    // 手前の切り口(山形の白い帯)
    // 外側の線は屋根と平行に t だけ外へ。てっぺんだけ丸める
    const off = (sg, f, k) => q(sg * (H.eu * (1 - f) + NR[0] * t * k), H.ey + (H.hr - H.ey) * f + NR[1] * t * k, wf);
    const midL = off(-1, 0.5, 1.06),
      midR = off(1, 0.5, 1.06);
    const topL = off(-1, 0.93, 1),
      topR = off(1, 0.93, 1);
    const top = q(0, H.hr + t * 1.34, wf);
    ctx.beginPath();
    ctx.moveTo(lb[0], lb[1]);
    ctx.lineTo(l1[0], l1[1]);
    ctx.quadraticCurveTo(midL[0], midL[1], topL[0], topL[1]);
    ctx.quadraticCurveTo(top[0], top[1], topR[0], topR[1]);
    ctx.quadraticCurveTo(midR[0], midR[1], e1[0], e1[1]);
    ctx.lineTo(b1[0], b1[1]);
    ctx.lineTo(ap[0], ap[1]);
    ctx.closePath();
    g = ctx.createLinearGradient(l1[0], 0, e1[0], 0);
    if (sunny) {
      g.addColorStop(0, '#fffdf6');
      g.addColorStop(0.45, '#fbfbfb');
      g.addColorStop(1, '#e4ebf5');
    } else {
      g.addColorStop(0, '#f6f8fb');
      g.addColorStop(0.5, '#eff3f7');
      g.addColorStop(1, '#e0e6ee');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = sunny ? '#fdfdfc' : '#f1f4f8';
    ctx.lineWidth = Math.min(7, 1.5 + t * 4);
    ctx.stroke();
    // 茅との境の、うすい陰
    ctx.strokeStyle = 'rgba(132,150,182,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lb[0], lb[1]);
    ctx.lineTo(ap[0], ap[1]);
    ctx.lineTo(b1[0], b1[1]);
    ctx.stroke();
    // 雪の層のすじ(積み重なり)
    if (t > 0.45) {
      ctx.strokeStyle = 'rgba(170,186,212,' + 0.34 * sstep(0.45, 0.8, t) + ')';
      ctx.lineWidth = 1.2;
      for (const f of [0.38, 0.7]) {
        if (f === 0.7 && t < 0.85) continue;
        const tt = t * f;
        const a1 = q(-H.eu - NR[0] * tt, H.ey + NR[1] * tt, wf),
          a2 = q(-NR[0] * tt * 0.9, H.hr * 0.93 + H.ey * 0.07 + NR[1] * tt, wf),
          a3 = q(0, H.hr + tt * 1.3, wf),
          a4 = q(NR[0] * tt * 0.9, H.hr * 0.93 + H.ey * 0.07 + NR[1] * tt, wf),
          a5 = q(H.eu + NR[0] * tt, H.ey + NR[1] * tt, wf);
        ctx.beginPath();
        ctx.moveTo(a1[0], a1[1]);
        ctx.lineTo(a2[0], a2[1]);
        ctx.quadraticCurveTo(a3[0], a3[1], a4[0], a4[1]);
        ctx.lineTo(a5[0], a5[1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  // 家の根もとの雪(沈んだ分の境目をなだらかに)
  House.drawBase = function (ctx, depth, alpha) {
    if (alpha <= 0.01) return;
    const bl = House.baseLine();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const wd = 7 + depth * 12;
    const passes = [
      [1.0, 0.28, '#e3e9f1'],
      [0.62, 0.5, '#ebeff5'],
      [0.3, 0.9, '#f2f5f9'],
    ];
    for (const p of passes) {
      ctx.globalAlpha = alpha * p[1];
      ctx.strokeStyle = p[2];
      ctx.lineWidth = wd * p[0];
      const dy = wd * 0.5 - wd * p[0] * 0.5 + 1;
      ctx.beginPath();
      ctx.moveTo(bl[0][0] - 8, bl[0][1] + dy + 1);
      ctx.quadraticCurveTo((bl[0][0] + bl[1][0]) / 2, (bl[0][1] + bl[1][1]) / 2 + dy - 2, bl[1][0], bl[1][1] + dy + 2);
      ctx.quadraticCurveTo((bl[1][0] + bl[2][0]) / 2, (bl[1][1] + bl[2][1]) / 2 + dy - 1.5, bl[2][0] + 8, bl[2][1] + dy);
      ctx.stroke();
    }
    ctx.restore();
  };
})();
