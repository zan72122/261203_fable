/* f05 — 地面: 緑の草・茶色の道と畑(autumn) / うっすら雪(snowB) / 深い雪(snowC)
   同じ配置を3通りの素材で描く。遠近は簡易投影 S.P で頂点を計算し、Canvas 2D で塗る */
(function () {
  'use strict';
  const S = window.S,
    L = S.L;
  const { clamp, lerp, sstep } = S;
  const NZ = S.makeNoise(8821);

  let T = null;
  function tiles() {
    if (T) return;
    T = {};
    T.blotch = S.noiseTile(256, 5, 4, 301, (t) => [255, 255, 255, sstep(0.44, 0.72, t) * 255]);
    T.blotch2 = S.noiseTile(256, 6, 4, 302, (t) => [255, 255, 255, sstep(0.48, 0.74, t) * 255]);
    T.grain = S.noiseTile(256, 56, 2, 303, (t) => [255, 255, 255, sstep(0.5, 0.68, t) * 255]);
    T.drift = S.noiseTile(256, 4, 4, 304, (t) => [255, 255, 255, sstep(0.4, 0.78, t) * 255]);
    T.drift2 = S.noiseTile(256, 5, 3, 305, (t) => [255, 255, 255, sstep(0.46, 0.8, t) * 255]);
  }
  function pat(ctx, tile, color) {
    return ctx.createPattern(S.tint(tile, color), 'repeat');
  }

  // ---- 形 --------------------------------------------------------------
  function pathPoly(ctx, shrink) {
    const pts = [];
    const zs = [];
    for (let z = 2.3; z < L.pathZ1; z *= 1.05) zs.push(z);
    zs.push(L.pathZ1);
    const left = [],
      right = [];
    for (const z of zs) {
      const hw = L.pathHalf(z) * (shrink || 1);
      const n1 = (NZ.n2(z * 0.9, 1.3) - 0.5) * 0.3,
        n2 = (NZ.n2(z * 0.9, 9.7) - 0.5) * 0.3;
      left.push(S.P(L.pathX(z) - hw + n1, 0, z));
      right.push(S.P(L.pathX(z) + hw + n2, 0, z));
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const p of left) ctx.lineTo(p[0], p[1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
  }
  function yardPoly(ctx) {
    const raw = [
      [-6.6, -7.6],
      [-6.9, -9.8],
      [-5.4, -11.6],
      [0, -12.1],
      [5.6, -11.9],
      [7.9, -10.2],
      [8.0, -2],
      [7.9, 6],
      [7.6, 9.8],
      [5.0, 10.0],
      [5.0, -7.6],
    ];
    const pts = raw.map((q) => L.houseP(q[0], 0, q[1]));
    ctx.beginPath();
    S.smoothPath(ctx, pts, true);
  }
  function fieldPoly(ctx) {
    const f = L.field;
    ctx.beginPath();
    let first = true;
    for (let z = f.z0; z <= f.z1 + 0.01; z += 0.8) {
      const p = S.P(L.fieldLeft(z) + (NZ.n2(z * 1.7, 4.4) - 0.5) * 0.3, 0, z);
      if (first) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
      first = false;
    }
    let p = S.P(f.x1, 0, f.z1);
    ctx.lineTo(p[0], p[1]);
    p = S.P(f.x1, 0, f.z0);
    ctx.lineTo(p[0], p[1]);
    // 手前の端はでこぼこ
    for (let x = f.x1; x >= f.x0; x -= 0.6) {
      p = S.P(x, 0, f.z0 + (NZ.n2(x * 1.3, 2.2) - 0.5) * 0.5);
      ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
  }

  // ---- 草 --------------------------------------------------------------
  let tufts = null,
    tuftsW = 0;
  function buildTufts() {
    const r = S.rng(909);
    const list = [];
    const halfK = (S.W * 0.5 + 60) / S.F;
    function add(zmin, zmax, dens) {
      const area = halfK * (zmax * zmax - zmin * zmin);
      const n = Math.round(area * dens);
      for (let i = 0; i < n; i++) {
        const Z = Math.sqrt(lerp(zmin * zmin, zmax * zmax, r()));
        const X = r.r(-1, 1) * halfK * Z;
        if (r() > clamp(9 / Z, 0.1, 1)) continue;
        const inP = L.inPath(X, Z),
          inF = L.inField(X, Z),
          inY = L.inYard(X, Z);
        let kind = 0;
        if (inP) {
          const d = Math.abs(X - L.pathX(Z)) / L.pathHalf(Z);
          // わだちの間と道の端には草が残る
          if (d < 0.2) {
            if (r() > 0.55) continue;
          } else if (d > 0.82) {
            if (r() > 0.6) continue;
          } else continue;
          kind = 1;
        } else if (inF) {
          if (r() > 0.035) continue;
          kind = 1;
        } else if (inY) {
          if (r() > 0.05) continue;
          kind = 1;
        }
        const n = NZ.n2(X * 0.33 + 5, Z * 0.33 + 9);
        list.push({
          X,
          Z,
          h: (kind ? r.r(0.07, 0.18) : r.r(0.12, 0.36)) * (0.8 + 0.5 * n),
          lean: r.r(-0.35, 0.35) + 0.12,
          n: r.i(3, 6),
          tone: n,
          straw: r() < 0.1 + 0.34 * sstep(0.5, 0.8, n),
          j: r(),
          seed: r.i(1, 1e9),
        });
      }
    }
    add(2.6, 34, 13);
    add(2.6, 8, 22);
    list.sort((a, b) => b.Z - a.Z);
    tufts = list;
    tuftsW = S.W;
  }
  const GREENS = [
    [52, 100, 42],
    [70, 122, 50],
    [92, 142, 58],
    [122, 156, 70],
  ];
  const STRAWS = [
    [168, 160, 94],
    [190, 178, 114],
    [150, 138, 84],
  ];

  function drawTuft(ctx, t, mode) {
    const p = S.P(t.X, 0, t.Z);
    const ppm = S.F / t.Z;
    let hpx = t.h * ppm;
    if (hpx < 1.6) return;
    const r = S.rng(t.seed);
    let col;
    if (mode === 'autumn') {
      const base = t.straw ? STRAWS[Math.floor(t.j * 3)] : GREENS[Math.min(3, Math.floor(t.tone * 2.2 + t.j * 2))];
      const k = 0.86 + t.j * 0.28;
      col = S.rgb(base[0] * k, base[1] * k, base[2] * k);
    } else {
      // 雪から先だけ出ている草
      hpx *= mode === 'snowB' ? 0.55 : 0.3;
      const base = t.straw || t.j < 0.6 ? [150, 142, 98] : [96, 112, 70];
      col = S.rgb(base[0], base[1], base[2], mode === 'snowB' ? 0.9 : 0.8);
    }
    const x = p[0],
      y = p[1];
    const spread = hpx * 0.42;
    if (hpx > 22) {
      // 近い草は葉の形で
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < t.n; i++) {
        const a = t.lean + r.r(-0.6, 0.6);
        const hh = hpx * r.r(0.55, 1);
        const bx = x + r.r(-1, 1) * spread * 0.5;
        const w = Math.max(1.1, hpx * 0.045);
        const tx = bx + Math.sin(a) * hh,
          ty = y - Math.cos(a) * hh;
        const cxm = bx + Math.sin(a) * hh * 0.25,
          cym = y - hh * 0.62;
        ctx.moveTo(bx - w, y);
        ctx.quadraticCurveTo(cxm - w * 0.6, cym, tx, ty);
        ctx.quadraticCurveTo(cxm + w * 0.6, cym, bx + w, y);
        ctx.closePath();
      }
      ctx.fill();
    } else {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(0.7, hpx * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < t.n; i++) {
        const a = t.lean + r.r(-0.6, 0.6);
        const hh = hpx * r.r(0.55, 1);
        const bx = x + r.r(-1, 1) * spread * 0.5;
        ctx.moveTo(bx, y);
        ctx.quadraticCurveTo(bx + Math.sin(a) * hh * 0.25, y - hh * 0.62, bx + Math.sin(a) * hh, y - Math.cos(a) * hh);
      }
      ctx.stroke();
    }
    if (mode !== 'autumn') {
      // 根もとの雪
      ctx.fillStyle = 'rgba(244,247,251,0.95)';
      ctx.beginPath();
      ctx.ellipse(x, y + hpx * 0.05, spread * 0.9 + 1, Math.max(0.8, hpx * 0.2), 0, 0, S.TAU);
      ctx.fill();
    }
  }

  // ---- 石 --------------------------------------------------------------
  function drawStone(ctx, st, mode) {
    const p = S.P(st.x, 0, st.z);
    const R = st.r * S.F / st.z;
    const r = S.rng(Math.round(st.x * 100 + st.z * 977));
    const pts = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i / (n - 1)) * Math.PI;
      const rr = R * r.r(0.82, 1.08);
      pts.push([p[0] + Math.cos(a) * rr * 1.25, p[1] + Math.sin(a) * rr * 0.95]);
    }
    if (mode === 'snowC') {
      // すっかり埋まって、なだらかなふくらみだけ
      const g = ctx.createRadialGradient(p[0] - R * 0.3, p[1] - R * 0.5, R * 0.1, p[0], p[1] - R * 0.2, R * 1.7);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(238,243,249,0.5)');
      g.addColorStop(1, 'rgba(206,218,234,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - R * 0.2, R * 1.8, R * 0.9, 0, 0, S.TAU);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0], p[1] + R * 0.12);
    for (const q of pts) ctx.lineTo(q[0], q[1]);
    ctx.lineTo(pts[n - 1][0], p[1] + R * 0.12);
    ctx.closePath();
    const g = ctx.createLinearGradient(p[0] - R, p[1] - R, p[0] + R, p[1]);
    g.addColorStop(0, '#a9a7a0');
    g.addColorStop(0.55, '#85837e');
    g.addColorStop(1, '#5c5b59');
    ctx.fillStyle = g;
    ctx.fill();
    if (mode === 'snowB') {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(246,248,252,0.97)';
      ctx.beginPath();
      ctx.ellipse(p[0] - R * 0.05, p[1] - R * 0.95, R * 1.3, R * 0.62, 0, 0, S.TAU);
      ctx.fill();
      ctx.restore();
    } else {
      // こけ
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(96,120,60,0.45)';
      ctx.beginPath();
      ctx.ellipse(p[0] - R * 0.5, p[1] - R * 0.9, R * 0.8, R * 0.3, 0.2, 0, S.TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---- 影(光は左手前の上から) -------------------------------------------
  // 黒で描くだけ。色とぼかしは呼ぶ側で
  S.drawShadows = function (ctx, opts) {
    const k = L.shadow;
    const h = L.house;
    const sh = (X, Y, Z) => S.P(X + Y * k.kx, 0, Z + Y * k.kz);
    ctx.fillStyle = '#000';
    // 家
    const pts = [];
    const add = (u, y, w) => {
      const q = L.houseW(u, y, w);
      pts.push(sh(q[0], q[1], q[2]));
    };
    add(0, h.hr, -h.rl);
    add(0, h.hr, h.rl);
    add(h.eu, h.ey, -h.rl);
    add(h.eu, h.ey, h.rl);
    add(-h.eu, h.ey, -h.rl);
    add(-h.eu, h.ey, h.rl);
    add(h.a, 0, -h.wl);
    add(h.a, 0, h.wl);
    add(-h.a, 0, -h.wl);
    add(-h.a, 0, h.wl);
    S.poly(ctx, S.hull(pts));
    ctx.fill();
    // 針葉樹
    for (const c of L.conifers) {
      const a = S.P(c.x - c.w * 0.5, 0, c.z),
        b = S.P(c.x + c.w * 0.5, 0, c.z + 0.6),
        t = sh(c.x, c.h, c.z),
        m = sh(c.x + c.w * 0.5, c.h * 0.3, c.z),
        m2 = sh(c.x - c.w * 0.5, c.h * 0.3, c.z);
      S.poly(ctx, [a, m2, t, m, b]);
      ctx.fill();
    }
    // 柿の木(枝はまばらなので薄く)
    const pm = L.persimmon;
    ctx.save();
    ctx.globalAlpha = 0.5;
    const c0 = sh(pm.x, pm.h * 0.66, pm.z);
    const zz = pm.z + pm.h * 0.66 * k.kz;
    const rx = (3.0 * S.F) / zz;
    ctx.beginPath();
    ctx.ellipse(c0[0], c0[1], rx * 1.25, rx * 0.26, -0.08, 0, S.TAU);
    ctx.fill();
    ctx.restore();
    const b0 = S.P(pm.x, 0, pm.z),
      b1 = sh(pm.x, pm.h * 0.5, pm.z);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = (0.3 * S.F) / pm.z;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b0[0], b0[1]);
    ctx.lineTo(b1[0], b1[1]);
    ctx.stroke();
    if (opts && opts.props) {
      // ポールと柵
      const st = L.stake;
      let a = S.P(st.x, 0, st.z),
        b = sh(st.x, opts.stakeH, st.z);
      ctx.lineWidth = (0.09 * S.F) / st.z;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      for (const f of L.fence) {
        a = S.P(f.x, 0, f.z);
        b = sh(f.x, opts.fenceH, f.z);
        ctx.lineWidth = (0.13 * S.F) / f.z;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
    }
  };
  function softShadows(ctx, color, alpha, opts, blur) {
    const q = 0.25;
    const m = S.mk(S.W * q, 1000 * q);
    m.ctx.scale(q, q);
    S.drawShadows(m.ctx, opts);
    m.ctx.setTransform(1, 0, 0, 1, 0, 0);
    m.ctx.globalCompositeOperation = 'source-in';
    m.ctx.fillStyle = color;
    m.ctx.fillRect(0, 0, m.w, m.h);
    const b = S.blurCanvas(m.c, blur || 3);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'source-atop';
    ctx.drawImage(b, 0, 0, S.W, 1000);
    ctx.restore();
  }
  S.softShadows = softShadows;

  // 根もとの暗がり
  function contactAO(ctx, color) {
    function ell(X, Z, r, a) {
      const p = S.P(X, 0, Z);
      const rx = (r * S.F) / Z;
      const ry = Math.max(1.5, rx * clamp((S.EYE / Z) * 1.6, 0.06, 0.6));
      const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rx);
      g.addColorStop(0, color.replace('A', a));
      g.addColorStop(1, color.replace('A', '0'));
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.scale(1, ry / rx);
      ctx.translate(-p[0], -p[1]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p[0], p[1], rx, 0, S.TAU);
      ctx.fill();
      ctx.restore();
    }
    for (const c of L.conifers) ell(c.x, c.z, c.w * 1.1, 0.5);
    ell(L.persimmon.x, L.persimmon.z, 0.9, 0.45);
    for (const s of L.stones) ell(s.x + 0.1, s.z, s.r * 1.9, 0.4);
    // 家のまわり
    const h = L.house;
    for (let w = -h.wl; w <= h.wl; w += 1.6) {
      const q = L.houseW(h.a + 0.2, 0, w);
      ell(q[0], q[2], 1.5, 0.3);
    }
    for (let u = -h.a; u <= h.a; u += 1.6) {
      const q = L.houseW(u, 0, -h.wl - 0.2);
      ell(q[0], q[2], 1.3, 0.28);
    }
  }

  // ---- 本体 ------------------------------------------------------------
  S.paintGround = function (ctx, mode) {
    tiles();
    if (!tufts || tuftsW !== S.W) buildTufts();
    const W = S.W,
      HZ = S.HZ;
    const A = mode === 'autumn',
      B = mode === 'snowB',
      C = mode === 'snowC';
    const f = L.field;

    // 1. 下地
    let g = ctx.createLinearGradient(0, HZ, 0, 1000);
    if (A) {
      g.addColorStop(0, '#9da274');
      g.addColorStop(0.05, '#8a9a62');
      g.addColorStop(0.2, '#6f9448');
      g.addColorStop(0.6, '#5a8a3c');
      g.addColorStop(1, '#4c7c34');
    } else if (B) {
      g.addColorStop(0, '#d9dfe8');
      g.addColorStop(0.25, '#e4e9f0');
      g.addColorStop(1, '#eef2f7');
    } else {
      g.addColorStop(0, '#dde3ec');
      g.addColorStop(0.25, '#eaeff5');
      g.addColorStop(1, '#f7f9fc');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, HZ - 4, W, 1004 - HZ);

    // 2. 遠近つきのむら
    if (A) {
      S.groundFill(ctx, pat(ctx, T.blotch, 'rgb(52,98,42)'), 256, 9, 0.5, 3.0, 170);
      S.groundFill(ctx, pat(ctx, T.blotch2, 'rgb(170,164,92)'), 256, 14, 0.42, 3.0, 170);
      S.groundFill(ctx, pat(ctx, T.grain, 'rgb(40,80,34)'), 256, 2.4, 0.3, 3.0, 46);
      S.groundFill(ctx, pat(ctx, T.grain, 'rgb(150,170,84)'), 256, 3.1, 0.2, 3.0, 46);
    } else if (B) {
      S.groundFill(ctx, pat(ctx, T.blotch, 'rgb(190,204,224)'), 256, 9, 0.42, 3.0, 170);
      S.groundFill(ctx, pat(ctx, T.blotch2, 'rgb(255,255,255)'), 256, 14, 0.6, 3.0, 170);
      S.groundFill(ctx, pat(ctx, T.grain, 'rgb(170,186,210)'), 256, 2.4, 0.22, 3.0, 46);
      S.groundFill(ctx, pat(ctx, T.grain, 'rgb(120,126,96)'), 256, 3.1, 0.1, 3.0, 30);
    } else {
      // 吹きだまりのゆるい起伏(横に長い)
      S.groundFill(ctx, pat(ctx, T.drift, 'rgb(182,200,226)'), 256, 26, 0.5, 3.0, 170, null, 9);
      S.groundFill(ctx, pat(ctx, T.drift2, 'rgb(255,255,255)'), 256, 19, 0.75, 3.0, 170, null, 6);
      S.groundFill(ctx, pat(ctx, T.blotch, 'rgb(200,214,232)'), 256, 7, 0.25, 3.0, 60, null, 3);
      S.groundFill(ctx, pat(ctx, T.grain, 'rgb(190,204,226)'), 256, 1.3, 0.1, 3.0, 20);
    }

    // 3. 畑
    ctx.save();
    fieldPoly(ctx);
    ctx.clip();
    if (A) {
      g = ctx.createLinearGradient(0, S.gy(f.z1), 0, S.gy(f.z0));
      g.addColorStop(0, '#8d7a66');
      g.addColorStop(0.4, '#7c6450');
      g.addColorStop(1, '#6e543e');
      ctx.fillStyle = g;
      ctx.fillRect(0, HZ, W, 600);
      S.groundFill(ctx, pat(ctx, T.grain, 'rgb(58,40,28)'), 256, 1.6, 0.5, f.z0 - 1, f.z1 + 2);
      S.groundFill(ctx, pat(ctx, T.blotch, 'rgb(150,126,98)'), 256, 6, 0.35, f.z0 - 1, f.z1 + 2);
    } else if (B) {
      ctx.fillStyle = 'rgba(214,220,230,0.5)';
      ctx.fillRect(0, HZ, W, 600);
    }
    // うね
    for (let k = 0; k < 60; k++) {
      const off = 0.3 + k * f.row;
      if (L.fieldLeft(f.z0) + off > f.x1) break;
      const trough = [],
        tr2 = [],
        lit = [];
      for (let z = f.z0 - 0.6; z <= f.z1 + 0.5; z = z * 1.08 + 0.05) {
        const X = L.fieldLeft(z) + off + (NZ.n2(z * 0.6 + k * 3.3, k * 1.7) - 0.5) * 0.12;
        trough.push(S.P(X, 0, z));
        tr2.push(S.P(X + f.row * 0.42, 0, z));
        lit.push(S.P(X - f.row * 0.2, 0, z));
      }
      const band = (a, b) => {
        ctx.beginPath();
        ctx.moveTo(a[0][0], a[0][1]);
        for (const q of a) ctx.lineTo(q[0], q[1]);
        for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i][0], b[i][1]);
        ctx.closePath();
      };
      if (A) {
        band(trough, tr2);
        ctx.fillStyle = 'rgba(64,44,30,0.62)';
        ctx.fill();
        band(lit, trough);
        ctx.fillStyle = 'rgba(176,150,118,0.38)';
        ctx.fill();
      } else if (B) {
        band(trough, tr2);
        ctx.fillStyle = 'rgba(142,150,168,0.55)';
        ctx.fill();
        // 谷に土が見える
        ctx.save();
        ctx.clip();
        S.groundFill(ctx, pat(ctx, T.grain, 'rgb(96,74,56)'), 256, 1.6, 0.75, f.z0 - 1, f.z1 + 2);
        ctx.restore();
        band(lit, trough);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fill();
      } else {
        band(trough, tr2);
        ctx.fillStyle = 'rgba(184,200,224,0.2)';
        ctx.fill();
        band(lit, trough);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fill();
      }
    }
    ctx.restore();

    // 4. 道と庭
    for (let pass = 0; pass < 2; pass++) {
      ctx.save();
      if (pass === 0) yardPoly(ctx);
      else pathPoly(ctx);
      ctx.clip();
      if (A) {
        g = ctx.createLinearGradient(0, S.gy(26), 0, 1000);
        g.addColorStop(0, '#a08e78');
        g.addColorStop(0.3, '#967e64');
        g.addColorStop(1, '#876c50');
        ctx.fillStyle = g;
        ctx.fillRect(0, HZ, W, 600);
        S.groundFill(ctx, pat(ctx, T.grain, 'rgb(84,62,44)'), 256, 1.3, 0.4, 2.2, 44);
        S.groundFill(ctx, pat(ctx, T.blotch2, 'rgb(190,168,136)'), 256, 3.5, 0.45, 2.2, 44);
        S.groundFill(ctx, pat(ctx, T.grain, 'rgb(206,190,164)'), 256, 0.7, 0.3, 2.2, 14);
      } else if (B) {
        ctx.fillStyle = 'rgba(206,214,226,0.6)';
        ctx.fillRect(0, HZ, W, 600);
        S.groundFill(ctx, pat(ctx, T.grain, 'rgb(120,98,78)'), 256, 1.3, 0.28, 2.2, 44);
        S.groundFill(ctx, pat(ctx, T.blotch2, 'rgb(250,252,255)'), 256, 3.5, 0.6, 2.2, 44);
      } else {
        ctx.fillStyle = 'rgba(196,210,230,0.16)';
        ctx.fillRect(0, HZ, W, 600);
      }
      ctx.restore();
    }
    // わだち
    if (!C) {
      for (const side of [-1, 1]) {
        const a = [],
          b = [];
        for (let z = 2.3; z < L.pathZ1 - 1; z *= 1.05) {
          const X = L.pathX(z) + side * L.pathHalf(z) * 0.52 + (NZ.n2(z, side * 3.1) - 0.5) * 0.08;
          a.push(S.P(X - 0.16, 0, z));
          b.push(S.P(X + 0.16, 0, z));
        }
        ctx.beginPath();
        ctx.moveTo(a[0][0], a[0][1]);
        for (const q of a) ctx.lineTo(q[0], q[1]);
        for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i][0], b[i][1]);
        ctx.closePath();
        ctx.fillStyle = A ? 'rgba(88,66,46,0.4)' : 'rgba(126,112,104,0.4)';
        ctx.fill();
      }
    } else {
      // 深い雪の下の道は、ほんのわずかなくぼみ
      ctx.save();
      pathPoly(ctx, 0.75);
      ctx.fillStyle = 'rgba(190,206,230,0.14)';
      ctx.fill();
      ctx.restore();
    }

    // 5. 落ち葉(柿の木の下)
    if (!C) {
      const r = S.rng(4242);
      const pm = L.persimmon;
      const cols = ['#c8642c', '#d68a34', '#a84a2a', '#c09a48', '#8e4a2e'];
      const n = A ? 170 : 26;
      for (let i = 0; i < n; i++) {
        const a = r() * S.TAU,
          d = Math.sqrt(r()) * 3.6;
        const X = pm.x + Math.cos(a) * d * 1.15 + 0.5,
          Z = pm.z + Math.sin(a) * d;
        const p = S.P(X, 0, Z);
        const rx = (r.r(0.05, 0.09) * S.F) / Z;
        ctx.fillStyle = cols[r.i(0, 4)];
        ctx.globalAlpha = A ? 0.9 : 0.7;
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], rx, rx * 0.36, r.r(-0.5, 0.5), 0, S.TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 6. 草
    if (A) {
      for (const t of tufts) drawTuft(ctx, t, mode);
    } else {
      const prob = B ? 0.3 : 0.018;
      for (const t of tufts) {
        if (t.j * 0.999 > prob * (B ? 1 : t.h > 0.3 ? 4 : 0.3)) continue;
        if (C && t.Z < 5.2) continue;
        drawTuft(ctx, t, mode);
      }
    }

    // 7. 石
    for (const st of L.stones) drawStone(ctx, st, mode);

    // 8. 影と根もとの暗がり
    if (A) {
      softShadows(ctx, 'rgb(18,40,30)', 0.34, { props: true, stakeH: L.stake.h, fenceH: 1.28 }, 2.5);
      contactAO(ctx, 'rgba(20,36,24,A)');
    } else {
      contactAO(ctx, B ? 'rgba(150,166,196,A)' : 'rgba(160,178,210,A)');
    }

    // 9. 遠くは霞ませる
    g = ctx.createLinearGradient(0, HZ + 6, 0, HZ + 110);
    const hz = A ? '204,210,196' : '226,232,240';
    g.addColorStop(0, 'rgba(' + hz + ',0.62)');
    g.addColorStop(1, 'rgba(' + hz + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, HZ - 4, W, 120);

    // 10. 上端はやわらかく遠景へつなぐ
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    g = ctx.createLinearGradient(0, 449, 0, 462);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 1000);
    ctx.restore();
  };
})();
