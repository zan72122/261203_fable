/* f05 — 近景: 家の妻面を正面から近くで見た絵(視点の切りかえ先)。
   雪の降る夕方、障子窓があたたかく灯っている。絵の大部分は起動時に1枚に描き、
   毎フレームは「屋根の雪の厚み」「窓のあかりのゆらぎ」「猫のしっぽ」だけを描き足す */
(function () {
  'use strict';
  const S = window.S,
    L = S.L;
  const { clamp, lerp, sstep } = S;
  const H = L.house;

  // 妻面の形(paint_house と同じ寸法)
  const slopeLen = Math.hypot(H.eu, H.hr - H.ey);
  const NR = [(H.hr - H.ey) / slopeLen, H.eu / slopeLen];
  const yIn = H.hr - H.T / NR[1];
  const inE = [H.eu - H.T * NR[0], H.ey - H.T * NR[1]];
  const yWall = inE[1] + ((inE[0] - H.a) * (yIn - inE[1])) / inE[0];
  const umax = (y) => (inE[0] * (yIn - y)) / (yIn - inE[1]);

  const SHOJI = [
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
  const DOOR = [0.45, 0.08, 2.3, 2.1];
  const CAT_WIN = 5;

  const K = 108; // 1m あたりの px
  const Y0 = 1020; // もとの地面の高さ(画面の下の少し外)
  let cx = 0;
  const E = (u, y) => [cx + u * K, Y0 - y * K];

  const Close = (S.Close = { canvas: null, scale: 1, pulse: new Float32Array(SHOJI.length + 1), t: 0 });

  // 雪の吹きだまりの上端(画面y)。u: 妻面の横位置(m)
  function driftY(u) {
    const corner = sstep(3.2, 6.5, Math.abs(u)) * 0.32;
    const door = Math.exp(-Math.pow((u - 1.38) / 0.75, 2)) * 0.3; // 戸の前は人が踏んで低い
    const wave = Math.sin(u * 1.7 + 0.4) * 0.05 + Math.sin(u * 3.9 + 1.1) * 0.025;
    return Y0 - (0.52 + corner - door + wave) * K;
  }
  Close.driftY = driftY;

  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function rectE(u0, y0, u1, y1) {
    return [E(u0, y0), E(u1, y0), E(u1, y1), E(u0, y1)];
  }
  // 上がまるい白い帯(はりや窓わくの上の雪)
  function snowStrip(ctx, u0, u1, y, th, droop) {
    const a = E(u0 - 0.03, y),
      b = E(u1 + 0.03, y);
    const h = th * K;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] + 1);
    ctx.quadraticCurveTo(a[0] - h * 0.2, a[1] - h * 0.7, a[0] + h * 0.6, a[1] - h);
    const n = Math.max(2, Math.round((b[0] - a[0]) / (h * 3)));
    for (let i = 1; i <= n; i++) {
      const x = lerp(a[0] + h * 0.6, b[0] - h * 0.6, i / n);
      ctx.quadraticCurveTo(x - (b[0] - a[0]) / n / 2, a[1] - h * (1.15 + 0.12 * Math.sin(i * 2.3 + u0)), x, a[1] - h);
    }
    ctx.quadraticCurveTo(b[0] + h * 0.2, b[1] - h * 0.7, b[0], b[1] + 1);
    // 下のふち(少したれる)
    ctx.quadraticCurveTo((a[0] + b[0]) / 2, a[1] + (droop || 0) * K, a[0], a[1] + 1);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, a[1] - h * 1.2, 0, a[1] + 2);
    g.addColorStop(0, '#f2f5fa');
    g.addColorStop(1, '#bcc8db');
    ctx.fillStyle = g;
    ctx.fill();
  }

  // 灯った障子
  function litShoji(ctx, s, r, warm) {
    const q = rectE(s[0], s[1], s[2], s[3]);
    const x0 = q[0][0],
      x1 = q[1][0],
      y1 = q[0][1],
      y0 = q[2][1];
    const w = x1 - x0,
      h = y1 - y0;
    // 紙: まん中が明るい
    poly(ctx, q);
    const g = ctx.createRadialGradient((x0 + x1) / 2, y0 + h * 0.55, 2, (x0 + x1) / 2, y0 + h * 0.55, Math.max(w, h) * 0.75);
    g.addColorStop(0, warm ? '#fff1c8' : '#f4ecd6');
    g.addColorStop(0.6, warm ? '#ffd58e' : '#e6dcc2');
    g.addColorStop(1, warm ? '#f0a65a' : '#cfc3a6');
    ctx.fillStyle = g;
    ctx.fill();
    // 桟(内側から照らされて、細い影になる)
    ctx.strokeStyle = 'rgba(96,56,26,0.55)';
    ctx.lineWidth = 2.2;
    const nu = Math.max(2, Math.round((s[2] - s[0]) / 0.42)),
      ny = Math.max(2, Math.round((s[3] - s[1]) / 0.45));
    ctx.beginPath();
    for (let i = 1; i < nu; i++) {
      const x = lerp(x0, x1, i / nu);
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let i = 1; i < ny; i++) {
      const y = lerp(y0, y1, i / ny);
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();
    // 紙のむら
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(255,250,230,' + r.r(0.05, 0.14) + ')';
      ctx.fillRect(x0 + r() * w, y0 + r() * h, r.r(4, 14), r.r(4, 14));
    }
    // わく
    ctx.strokeStyle = '#2c2019';
    ctx.lineWidth = 7;
    poly(ctx, q);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,120,80,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 - 3, y0 - 3);
    ctx.lineTo(x1 + 3, y0 - 3);
    ctx.stroke();
  }

  // ---- 起動時に1枚描く ---------------------------------------------------
  Close.build = function (scale) {
    cx = S.W * 0.5;
    const W = S.W;
    const m = S.mk(W * scale, 1000 * scale);
    const ctx = m.ctx;
    ctx.scale(scale, scale);
    const r = S.rng(4401);

    // 空(雪の夕方)
    let g = ctx.createLinearGradient(0, 0, 0, 900);
    g.addColorStop(0, '#56627c');
    g.addColorStop(0.55, '#7d889e');
    g.addColorStop(1, '#a3adbf');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 1000);
    // 遠くの雪山と杉
    ctx.fillStyle = '#9aa5b8';
    ctx.beginPath();
    ctx.moveTo(0, 1000);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 610 + Math.sin(x * 0.006 + 1) * 40 + Math.sin(x * 0.017) * 14);
    ctx.lineTo(W, 1000);
    ctx.fill();
    for (let i = 0; i < 26; i++) {
      const left = i % 2 === 0;
      const x = left ? r.r(-30, cx - 420) : r.r(cx + 420, W + 30);
      const yb = r.r(760, 840);
      const h = r.r(110, 230);
      S.miniConifer(ctx, x, yb, h, h * 0.24, true, r() * 0.5, r);
    }
    // 雪の地面
    g = ctx.createLinearGradient(0, 780, 0, 1000);
    g.addColorStop(0, '#b6c0d0');
    g.addColorStop(1, '#d9e0ea');
    ctx.fillStyle = g;
    ctx.fillRect(0, 800, W, 200);
    // もや
    g = ctx.createLinearGradient(0, 560, 0, 860);
    g.addColorStop(0, 'rgba(170,180,198,0)');
    g.addColorStop(1, 'rgba(170,180,198,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 500, W, 360);

    // 壁
    const wall = [E(-H.a, 0), E(H.a, 0), E(H.a, yWall), E(0, yIn), E(-H.a, yWall)];
    ctx.save();
    poly(ctx, wall);
    ctx.clip();
    g = ctx.createLinearGradient(0, E(0, yIn)[1], 0, Y0);
    g.addColorStop(0, '#3e3027');
    g.addColorStop(1, '#5a4535');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 1000);
    // 板(たて)
    for (let u = -H.a; u < H.a; u += 0.24) {
      const k = r();
      const q = rectE(u, 0, u + 0.24, yIn);
      poly(ctx, q);
      ctx.fillStyle = k < 0.5 ? 'rgba(30,20,14,' + (0.05 + k * 0.28) + ')' : 'rgba(150,120,92,' + (k - 0.5) * 0.22 + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,16,12,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      ctx.lineTo(q[3][0], q[3][1]);
      ctx.stroke();
    }
    // 木目
    const grain = S.noiseTile(128, 30, 2, 57, (t) => [255, 255, 255, sstep(0.5, 0.72, t) * 255]);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.scale(1, 3);
    ctx.fillStyle = ctx.createPattern(S.tint(grain, 'rgb(24,16,12)'), 'repeat');
    ctx.fillRect(0, 0, W, 340);
    ctx.restore();
    // 1階の下見板
    poly(ctx, rectE(-H.a, 0, H.a, 0.72));
    ctx.fillStyle = 'rgba(28,20,14,0.35)';
    ctx.fill();
    for (let y = 0.12; y < 0.72; y += 0.15) {
      ctx.strokeStyle = 'rgba(20,14,10,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(E(-H.a, y)[0], E(0, y)[1]);
      ctx.lineTo(E(H.a, y)[0], E(0, y)[1]);
      ctx.stroke();
    }
    // はり
    for (const b of [
      [2.42, 2.72],
      [4.82, 5.04],
      [6.92, 7.1],
    ]) {
      const um = umax(b[0]) + 0.3;
      poly(ctx, rectE(-um, b[0], um, b[1]));
      ctx.fillStyle = '#2a1f18';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,120,90,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(E(-um, b[1])[0], E(0, b[1])[1] + 1);
      ctx.lineTo(E(um, b[1])[0], E(0, b[1])[1] + 1);
      ctx.stroke();
      poly(ctx, rectE(-um, b[0] - 0.2, um, b[0]));
      ctx.fillStyle = 'rgba(14,10,8,0.3)';
      ctx.fill();
    }
    // 柱
    ctx.fillStyle = '#2a1f18';
    for (const u of [-H.a + 0.12, -2.35, 0.0, 2.45, H.a - 0.12]) poly(ctx, rectE(u - 0.07, 0, u + 0.07, 2.45)), ctx.fill();
    for (const u of [-1.62, 1.62]) poly(ctx, rectE(u - 0.06, 2.72, u + 0.06, 4.82)), ctx.fill();
    // 屋根の下の陰
    const sh = [E(-H.a, yWall), E(0, yIn), E(H.a, yWall), E(H.a, yWall - 1.1), E(0, yIn - 2.0), E(-H.a, yWall - 1.1)];
    poly(ctx, sh);
    ctx.fillStyle = 'rgba(16,10,8,0.42)';
    ctx.fill();

    // 窓のまわりの、あたたかい光(壁を照らす)
    ctx.globalCompositeOperation = 'lighter';
    for (const s of SHOJI) {
      const c = E((s[0] + s[2]) / 2, (s[1] + s[3]) / 2);
      const rr = Math.max(s[2] - s[0], s[3] - s[1]) * K * 1.05;
      g = ctx.createRadialGradient(c[0], c[1], rr * 0.2, c[0], c[1], rr);
      g.addColorStop(0, 'rgba(255,150,60,0.22)');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(c[0] - rr, c[1] - rr, rr * 2, rr * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    // 戸
    poly(ctx, rectE(DOOR[0], DOOR[1], DOOR[2], DOOR[3]));
    ctx.fillStyle = '#1e1611';
    ctx.fill();
    litShoji(ctx, [0.6, 1.05, 1.32, 1.98], r, true);
    litShoji(ctx, [1.44, 1.05, 2.16, 1.98], r, true);
    // 窓
    for (const s of SHOJI) litShoji(ctx, s, r, true);
    // 窓わく・はりの上の雪
    for (const s of SHOJI) {
      snowStrip(ctx, s[0] - 0.06, s[2] + 0.06, s[3] + 0.04, 0.09, 0.02);
      snowStrip(ctx, s[0] - 0.04, s[2] + 0.04, s[1] - 0.03, 0.07, 0.01);
    }
    for (const b of [2.72, 5.04, 7.1]) {
      const um = umax(b) + 0.28;
      snowStrip(ctx, -um, um, b, 0.1, 0.02);
    }
    ctx.restore();

    // 干し柿(はりの下につるす)
    for (const u of [-4.66, 0.0, 4.7]) {
      const top = E(u, 2.42),
        bot = E(u, 1.05);
      ctx.strokeStyle = '#6d5a40';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.lineTo(bot[0], bot[1]);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const p = E(u + (i % 2 ? 0.045 : -0.045), 2.28 - i * 0.18);
        g = ctx.createRadialGradient(p[0] - 3, p[1] - 3, 1, p[0], p[1], 9);
        g.addColorStop(0, '#f2a055');
        g.addColorStop(1, '#b8581e');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], 8.5, 7, 0, 0, S.TAU);
        ctx.fill();
        ctx.fillStyle = '#4a3a22';
        ctx.fillRect(p[0] - 2, p[1] - 9, 4, 3);
      }
    }

    // けらば(茅の切り口)
    for (const sg of [-1, 1]) {
      const band = [E(sg * H.eu, H.ey), E(0, H.hr), E(0, yIn), E(sg * inE[0], inE[1])];
      ctx.save();
      poly(ctx, band);
      ctx.clip();
      g = ctx.createLinearGradient(0, 0, 0, 900);
      g.addColorStop(0, sg < 0 ? '#86745e' : '#76654f');
      g.addColorStop(1, sg < 0 ? '#5c4d3d' : '#4f4234');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, 1000);
      for (let i = 1; i < 5; i++) {
        const f = i / 5;
        ctx.strokeStyle = 'rgba(36,28,22,0.4)';
        ctx.lineWidth = 2.4;
        const a = E(sg * (H.eu - H.T * NR[0] * f), H.ey - H.T * NR[1] * f),
          b = E(0, H.hr - (H.T / NR[1]) * f);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      for (let i = 0; i < 2600; i++) {
        const t = r(),
          f = r();
        const u = sg * (H.eu * (1 - t) - H.T * NR[0] * f * (1 - t * 0.2)),
          y = H.ey + (H.hr - H.ey) * t - H.T * NR[1] * f;
        const p = E(u, y);
        if (p[1] < -10) continue;
        ctx.fillStyle = r() < 0.5 ? 'rgba(36,28,20,0.45)' : 'rgba(196,180,150,0.35)';
        ctx.fillRect(p[0], p[1], r.r(1.5, 4), r.r(1.2, 3));
      }
      ctx.restore();
      // つらら(先はまるく)
      const n = 6;
      for (let i = 0; i < n; i++) {
        const t = 0.05 + (i / n) * 0.36 + r.r(-0.015, 0.015);
        const u = sg * lerp(inE[0], 0, t),
          y = lerp(inE[1], yIn, t);
        const p = E(u, y);
        const len = r.r(0.12, 0.3) * K * (1 - t * 0.6);
        const w = r.r(8, 12);
        g = ctx.createLinearGradient(p[0] - w, 0, p[0] + w, 0);
        g.addColorStop(0, 'rgba(236,244,255,0.85)');
        g.addColorStop(0.5, 'rgba(200,218,240,0.75)');
        g.addColorStop(1, 'rgba(160,182,214,0.75)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(p[0] - w, p[1] - 2);
        ctx.quadraticCurveTo(p[0] - w * 0.75, p[1] + len * 0.75, p[0], p[1] + len);
        ctx.quadraticCurveTo(p[0] + w * 0.75, p[1] + len * 0.75, p[0] + w, p[1] - 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(232,240,252,0.95)';
        ctx.beginPath();
        ctx.arc(p[0], p[1] + len - 3, 3.6, 0, S.TAU);
        ctx.fill();
      }
    }

    // 雪の吹きだまり(窓のあかりがうつる)
    ctx.beginPath();
    ctx.moveTo(-10, 1010);
    for (let x = -10; x <= W + 10; x += 8) ctx.lineTo(x, driftY((x - cx) / K));
    ctx.lineTo(W + 10, 1010);
    ctx.closePath();
    g = ctx.createLinearGradient(0, 900, 0, 1000);
    g.addColorStop(0, '#dfe6f0');
    g.addColorStop(1, '#c4cede');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of [SHOJI[0], SHOJI[1], SHOJI[2], DOOR]) {
      const c = E((s[0] + s[2]) / 2, 0.42);
      const rx = (s[2] - s[0]) * K * 0.9;
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.scale(1, 0.32);
      g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
      g.addColorStop(0, 'rgba(255,170,80,0.34)');
      g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    // 戸の前の足あと(家の人が出入りした跡)
    for (let i = 0; i < 9; i++) {
      const u = 1.38 + (i % 2 ? 0.14 : -0.14) + Math.sin(i * 1.7) * 0.06;
      const y = driftY(u) + 14 + i * 7;
      ctx.fillStyle = 'rgba(120,136,170,0.4)';
      ctx.beginPath();
      ctx.ellipse(E(u, 0)[0], y, 9 + i * 0.6, 4 + i * 0.3, 0, 0, S.TAU);
      ctx.fill();
    }
    ctx.restore();
    // 吹きだまりの上のふち
    ctx.strokeStyle = 'rgba(246,248,252,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 8) {
      const y = driftY((x - cx) / K);
      if (x === -10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    Close.canvas = m.c;
    Close.scale = scale;
    return m.c;
  };

  // ---- 毎フレーム --------------------------------------------------------
  Close.reset = function () {
    Close.pulse.fill(0);
    Close.t = 0;
  };
  Close.enter = function () {
    Close.t = 0;
  };
  // 指が窓にふれたら、その窓が明るくなる
  function winAt(x, y) {
    const all = SHOJI.concat([DOOR]);
    for (let i = 0; i < all.length; i++) {
      const s = all[i];
      const a = E(s[0], s[3]),
        b = E(s[2], s[1]);
      if (x > a[0] - 34 && x < b[0] + 34 && y > a[1] - 34 && y < b[1] + 34) return i;
    }
    return -1;
  }
  Close.update = function (dt, st, fingers) {
    Close.t += dt;
    for (let i = 0; i < Close.pulse.length; i++) Close.pulse[i] = Math.max(0, Close.pulse[i] - dt * 0.7);
    for (const f of fingers) {
      if (!f.down) continue;
      const w = winAt(f.x, f.y);
      if (w >= 0 && w !== f.lastWin) {
        Close.pulse[w] = 1;
        if (S.Audio) S.Audio.cue('window', w);
      }
      f.lastWin = w;
    }
  };

  // 屋根の雪(けらばの上に、厚み t m の白い山形)
  function roofSnow(ctx, t, lit) {
    if (t < 0.02) return;
    const tk = t * K;
    const o = (sg, f, k) => {
      // 屋根の外側の線を、法線方向へ k*t だけ外へ
      const u = sg * H.eu * (1 - f),
        y = H.ey + (H.hr - H.ey) * f;
      const p = E(u, y);
      return [p[0] + sg * NR[0] * tk * k, p[1] - NR[1] * tk * k];
    };
    for (const sg of [-1, 1]) {
      const e0 = E(sg * H.eu, H.ey);
      const lipX = e0[0] + sg * (0.18 + 0.28 * t) * K * 0.6,
        lipY = e0[1] + (0.1 + 0.22 * t) * K;
      ctx.beginPath();
      ctx.moveTo(e0[0], e0[1]);
      // 軒先でまるくたれる雪
      const a1 = o(sg, 0.0, 1);
      ctx.quadraticCurveTo(lipX + sg * tk * 0.25, lipY - tk * 0.1, a1[0] + sg * tk * 0.05, a1[1] + tk * 0.15);
      const n = 6;
      for (let i = 1; i <= n; i++) {
        const f = (i / n) * 1.02;
        const p = o(sg, f, 1 + 0.05 * Math.sin(i * 2.1 + sg));
        const q = o(sg, f - 0.5 / n, 1.06 + 0.04 * Math.sin(i * 3.3));
        ctx.quadraticCurveTo(q[0], q[1], p[0], p[1]);
      }
      const pk = E(0, H.hr + 0.3);
      ctx.lineTo(pk[0], pk[1] - tk * 1.3);
      ctx.lineTo(pk[0], pk[1]);
      ctx.lineTo(E(0, H.hr)[0], E(0, H.hr)[1]);
      ctx.closePath();
      const g = ctx.createLinearGradient(e0[0], e0[1], o(sg, 0.6, 1)[0], o(sg, 0.6, 1)[1]);
      g.addColorStop(0, lit ? '#eef3fa' : '#d9e0eb');
      g.addColorStop(1, lit ? '#ffffff' : '#eef2f7');
      ctx.fillStyle = g;
      ctx.fill();
      // 茅との境の陰
      ctx.strokeStyle = 'rgba(120,138,170,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(e0[0], e0[1]);
      const tp = E(0, H.hr);
      ctx.lineTo(tp[0], tp[1]);
      ctx.stroke();
      // 層のすじ
      if (t > 0.5) {
        ctx.strokeStyle = 'rgba(160,176,204,0.35)';
        ctx.lineWidth = 2;
        for (const k of [0.4, 0.72]) {
          if (k > 0.5 && t < 1) continue;
          const a = o(sg, 0.04, k),
            b = o(sg, 1, k);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
      }
    }
  }

  // 猫の影(障子にうつる)
  function cat(ctx, t) {
    const s = SHOJI[CAT_WIN];
    const p = E((s[0] + s[2]) / 2 + 0.05, s[1] + 0.05);
    const k = K / 100;
    ctx.save();
    const q = rectE(s[0], s[1], s[2], s[3]);
    poly(ctx, q);
    ctx.clip();
    ctx.fillStyle = 'rgba(92,50,22,0.5)';
    ctx.beginPath();
    ctx.ellipse(p[0], p[1] - 26 * k, 27 * k, 25 * k, 0, 0, S.TAU);
    ctx.fill();
    const hx = p[0] + 12 * k,
      hy = p[1] - 62 * k;
    ctx.beginPath();
    ctx.arc(hx, hy, 15 * k, 0, S.TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 13 * k, hy - 5 * k);
    ctx.lineTo(hx - 10 * k, hy - 24 * k);
    ctx.lineTo(hx - 2 * k, hy - 12 * k);
    ctx.moveTo(hx + 13 * k, hy - 5 * k);
    ctx.lineTo(hx + 10 * k, hy - 24 * k);
    ctx.lineTo(hx + 2 * k, hy - 12 * k);
    ctx.fill();
    // しっぽ(ゆっくりゆれる)
    const sw = Math.sin(t * 1.6) * 16 * k;
    ctx.strokeStyle = 'rgba(92,50,22,0.5)';
    ctx.lineWidth = 7 * k;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p[0] - 22 * k, p[1] - 8 * k);
    ctx.quadraticCurveTo(p[0] - 52 * k, p[1] - 10 * k, p[0] - 48 * k + sw, p[1] - 44 * k);
    ctx.stroke();
    ctx.restore();
  }

  // ctx はいつもの論理座標(W x 1000)。zk: 大きさ(1=そのまま)、fx,fy: その時の注目点の位置
  Close.focus = function () {
    return E(0, 3.4);
  };
  Close.draw = function (ctx, alpha, zk, fx, fy, st) {
    if (!Close.canvas || alpha <= 0.002) return;
    cx = S.W * 0.5;
    const f0 = Close.focus();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(fx, fy);
    ctx.scale(zk, zk);
    ctx.translate(-f0[0], -f0[1]);
    const t = Math.max(0.25, st.houseT);
    if (alpha < 0.999) {
      // 切りかえの途中: まず家の形だけを重ね、画面いっぱいになってから まわりも出す
      ctx.save();
      const tt = t + 0.25;
      ctx.beginPath();
      const a = E(-(H.eu + tt * NR[0] + 0.5), H.ey - 0.6),
        pk = E(0, H.hr + tt * 1.5),
        b = E(H.eu + tt * NR[0] + 0.5, H.ey - 0.6);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(pk[0], pk[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(E(H.a + 0.3, 0)[0], 1000);
      ctx.lineTo(E(-H.a - 0.3, 0)[0], 1000);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(Close.canvas, 0, 0, S.W, 1000);
      roofSnow(ctx, t, false);
      ctx.restore();
      ctx.globalAlpha = sstep(0.45, 1, alpha);
      if (ctx.globalAlpha > 0.003) {
        // 絵の外側(わずかなすき間)は、空と雪の色でうめる
        const g = ctx.createLinearGradient(0, -200, 0, 1200);
        g.addColorStop(0, '#56627c');
        g.addColorStop(0.62, '#9aa5b8');
        g.addColorStop(0.8, '#d9e0ea');
        ctx.fillStyle = g;
        ctx.fillRect(-S.W, -400, S.W * 3, 1800);
        ctx.drawImage(Close.canvas, 0, 0, S.W, 1000);
        roofSnow(ctx, t, false);
      }
      ctx.globalAlpha = alpha;
    } else {
      ctx.drawImage(Close.canvas, 0, 0, S.W, 1000);
      roofSnow(ctx, t, false);
    }
    cat(ctx, Close.t);
    // 窓のあかりのゆらぎ・触った窓
    ctx.globalCompositeOperation = 'lighter';
    const all = SHOJI.concat([DOOR]);
    for (let i = 0; i < all.length; i++) {
      const s = all[i];
      const c = E((s[0] + s[2]) / 2, (s[1] + s[3]) / 2);
      const rr = Math.max(s[2] - s[0], s[3] - s[1]) * K * (0.85 + 0.5 * Close.pulse[i]);
      const a = 0.07 + 0.04 * Math.sin(Close.t * 1.3 + i * 1.7) + 0.42 * Close.pulse[i];
      const g = ctx.createRadialGradient(c[0], c[1], rr * 0.1, c[0], c[1], rr);
      g.addColorStop(0, 'rgba(255,190,100,' + a + ')');
      g.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(c[0] - rr, c[1] - rr, rr * 2, rr * 2);
    }
    ctx.restore();
  };
})();
