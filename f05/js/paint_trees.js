/* f05 — 木: 針葉樹・柿の木・すすき。形は乱数の種から一度だけ作り、
   autumn(雪なし) / snowB(うっすら) / snowC(どっさり) を同じ形から描き分ける */
(function () {
  'use strict';
  const S = window.S,
    L = S.L;
  const { clamp, lerp, sstep } = S;
  const Trees = (S.Trees = {});

  // ======================================================================
  // 針葉樹
  // ======================================================================
  function buildConifer(def) {
    const r = S.rng(def.seed);
    const ppm = S.F / def.z;
    const base = S.P(def.x, 0, def.z);
    const Hpx = def.h * ppm,
      R = def.w * ppm * 0.82;
    const top = base[1] - Hpx,
      bot = base[1] - Hpx * 0.1;
    const tiers = Math.max(9, Math.round(Hpx / 20));
    const k = Hpx / 420;
    const boughs = [];
    for (let i = 0; i < tiers; i++) {
      const f = (i + 0.6) / tiers;
      const y = lerp(top + Hpx * 0.035, bot, Math.pow(f, 1.06));
      const rad = R * (0.08 + 0.92 * Math.pow(f, 0.82)) * r.r(0.84, 1.1);
      const th = lerp(7, 15, f) * k;
      const droop = rad * r.r(0.2, 0.36);
      boughs.push({ x: base[0] + r.r(-rad * 0.2, rad * 0.2), y: y + th * 0.5, rad: rad * 0.55, th: th * 1.15, droop: droop * 0.4, side: 0, f, teeth: 4, seed: r.i(1, 1e9) });
      for (const side of [-1, 1]) {
        boughs.push({
          x: base[0] + side * r.r(0, 2) * k,
          y: y + r.r(-3, 3) * k,
          rad: rad * r.r(0.82, 1.1),
          th: th * r.r(0.85, 1.2),
          droop: droop * r.r(0.75, 1.25),
          side,
          f,
          teeth: r.i(3, 5),
          seed: r.i(1, 1e9),
        });
      }
    }
    // 下の段から描く(上の枝が下にかぶさる)
    boughs.reverse();
    return { def, base, Hpx, R, top, bot, boughs, k, ppm };
  }

  function boughTop(b, lift, ext) {
    // 上の縁: 幹側 → 先
    const s = b.side;
    if (s === 0) return null;
    return {
      x0: b.x,
      y0: b.y - b.th * 0.5 - lift,
      cx: b.x + s * b.rad * 0.55,
      cy: b.y - b.th * 0.8 + b.droop * 0.15 - lift * 1.25,
      x1: b.x + s * b.rad * (1 + ext),
      y1: b.y + b.droop - lift * 0.25,
    };
  }

  function paintConifer(T, ctx, mode) {
    const { base, Hpx, k } = T;
    const snow = mode !== 'autumn';
    const heavy = mode === 'snowC';
    if (!snow) {
      // 幹
      const tw = Math.max(3, Hpx * 0.022);
      const g = ctx.createLinearGradient(base[0] - tw, 0, base[0] + tw, 0);
      g.addColorStop(0, '#6a5444');
      g.addColorStop(0.4, '#463529');
      g.addColorStop(1, '#2a1f18');
      ctx.fillStyle = g;
      ctx.fillRect(base[0] - tw, T.top + Hpx * 0.3, tw * 2, Hpx * 0.7 + 2);
    }
    for (const b of T.boughs) {
      const r = S.rng(b.seed);
      const s = b.side;
      if (!snow) {
        // 枝葉
        ctx.beginPath();
        if (s !== 0) {
          const e = boughTop(b, 0, 0);
          ctx.moveTo(e.x0, e.y0);
          ctx.quadraticCurveTo(e.cx, e.cy, e.x1, e.y1);
          const ix = b.x + s * b.rad * 0.02,
            iy = b.y + b.th * 0.95;
          const n = b.teeth;
          for (let j = 1; j <= n; j++) {
            const t = j / (n + 0.5);
            const px = lerp(e.x1, ix, t),
              py = lerp(e.y1, iy, t);
            ctx.lineTo(px + s * b.rad * 0.09, py + b.th * (0.95 - t * 0.2) * r.r(0.7, 1.2));
            ctx.lineTo(px - s * b.rad * 0.03, py + b.th * 0.1);
          }
          ctx.lineTo(ix, iy);
        } else {
          ctx.moveTo(b.x - b.rad, b.y);
          ctx.quadraticCurveTo(b.x, b.y - b.th * 1.3, b.x + b.rad, b.y);
          const n = 5;
          for (let j = 0; j <= n; j++) {
            const px = lerp(b.x + b.rad, b.x - b.rad, j / n);
            ctx.lineTo(px + b.rad * 0.1, b.y + b.th * r.r(0.7, 1.25));
            ctx.lineTo(px - b.rad * 0.1, b.y + b.th * 0.25);
          }
        }
        ctx.closePath();
        const shade = s < 0 ? 1.18 : s > 0 ? 0.86 : 1;
        const v = r.r(0.88, 1.12) * shade * (0.9 + 0.2 * b.f);
        ctx.fillStyle = S.rgb(26 * v, 56 * v, 40 * v);
        ctx.fill();
        // 上の縁の明るさ
        if (s !== 0) {
          const e = boughTop(b, -b.th * 0.12, -0.06);
          ctx.strokeStyle = s < 0 ? 'rgba(104,146,88,0.6)' : 'rgba(70,112,74,0.4)';
          ctx.lineWidth = Math.max(1, b.th * 0.26);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(e.x0 + s * b.rad * 0.12, e.y0 + b.th * 0.08);
          ctx.quadraticCurveTo(e.cx, e.cy, e.x1, e.y1);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(88,130,82,0.42)';
          ctx.lineWidth = Math.max(1, b.th * 0.22);
          ctx.beginPath();
          ctx.moveTo(b.x - b.rad * 0.8, b.y - b.th * 0.05);
          ctx.quadraticCurveTo(b.x, b.y - b.th * 1.05, b.x + b.rad * 0.8, b.y - b.th * 0.05);
          ctx.stroke();
        }
      } else {
        // 雪
        const lift = heavy ? b.th * 0.5 : b.th * 0.06;
        const cover = heavy ? 0.6 : 0.34;
        ctx.beginPath();
        if (s !== 0) {
          const e = boughTop(b, lift, heavy ? 0.03 : -0.06);
          const sx = e.x0 + s * b.rad * (heavy ? 0.02 : 0.14);
          ctx.moveTo(sx, e.y0 + (heavy ? 0 : b.th * 0.1));
          ctx.quadraticCurveTo(e.cx, e.cy, e.x1, e.y1);
          // 先のまるみ
          const tipDrop = b.th * cover * (heavy ? 0.9 : 0.7);
          ctx.quadraticCurveTo(e.x1 + s * b.th * 0.35, e.y1 + tipDrop * 0.6, e.x1 - s * b.rad * 0.08, e.y1 + tipDrop);
          // 下の縁(でこぼこ)
          const n = 3;
          for (let j = 1; j <= n; j++) {
            const t = j / n;
            const px = lerp(e.x1 - s * b.rad * 0.08, sx, t),
              py = lerp(e.y1 + tipDrop, e.y0 + lift + b.th * cover, t) - b.droop * 0.2 * Math.sin(t * Math.PI);
            const mx = lerp(e.x1 - s * b.rad * 0.08, sx, t - 0.5 / n),
              my = lerp(e.y1 + tipDrop, e.y0 + lift + b.th * cover, t - 0.5 / n) - b.droop * 0.2 * Math.sin((t - 0.5 / n) * Math.PI);
            ctx.quadraticCurveTo(mx, my + b.th * r.r(0.05, 0.4) * (heavy ? 1 : 0.5), px, py);
          }
        } else {
          const up = heavy ? b.th * 1.3 : b.th * 1.1;
          const dn = heavy ? b.th * 0.2 : b.th * 0.0;
          const rr = b.rad * (heavy ? 0.86 : 0.8);
          ctx.moveTo(b.x - rr, b.y + dn * 0.6);
          ctx.quadraticCurveTo(b.x - rr * 0.5, b.y - up * 1.15, b.x, b.y - up);
          ctx.quadraticCurveTo(b.x + rr * 0.5, b.y - up * 1.15, b.x + rr, b.y + dn * 0.6);
          ctx.quadraticCurveTo(b.x + rr * 0.5, b.y + dn + b.th * 0.3 * r(), b.x, b.y + dn * 0.7 + (heavy ? 0 : -b.th * 0.4));
          ctx.quadraticCurveTo(b.x - rr * 0.5, b.y + dn + b.th * 0.3 * r(), b.x - rr, b.y + dn * 0.6);
        }
        ctx.closePath();
        const g = ctx.createLinearGradient(0, b.y - b.th * 1.4 - lift, 0, b.y + b.th + b.droop);
        g.addColorStop(0, '#fbfcfe');
        g.addColorStop(0.55, s > 0 ? '#e6ecf4' : '#f0f4f9');
        g.addColorStop(1, s > 0 ? '#c3d0e2' : '#d3dceb');
        ctx.fillStyle = g;
        ctx.fill();
      }
    }
    if (snow && heavy) {
      // てっぺんの雪
      ctx.fillStyle = '#f7f9fc';
      ctx.beginPath();
      ctx.ellipse(base[0], T.top + Hpx * 0.02, 4.5 * k + 2, 9 * k + 3, 0, 0, S.TAU);
      ctx.fill();
    }
    if (!snow) {
      // 葉のつぶつぶ(質感)
      const grain = T.grain || (T.grain = S.noiseTile(128, 44, 2, T.def.seed, (t) => [255, 255, 255, sstep(0.5, 0.7, t) * 255]));
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = ctx.createPattern(S.tint(grain, 'rgb(10,28,20)'), 'repeat');
      ctx.fillRect(base[0] - T.R * 1.4, T.top - 10, T.R * 2.8, Hpx * 0.93);
      ctx.globalAlpha = 0.16;
      ctx.translate(17, 9);
      ctx.fillStyle = ctx.createPattern(S.tint(grain, 'rgb(120,160,100)'), 'repeat');
      ctx.fillRect(base[0] - T.R * 1.4 - 17, T.top - 19, T.R * 2.8, Hpx * 0.93);
      ctx.restore();
    }
  }

  Trees.conifer = function (def) {
    const T = buildConifer(def);
    const pad = 14;
    return {
      name: 'conifer',
      z: def.z,
      baseY: T.base[1],
      baseX: T.base[0],
      baseR: Math.max(8, T.Hpx * 0.045),
      bbox: {
        x: Math.floor(T.base[0] - T.R * 1.22 - pad),
        y: Math.floor(T.top - pad - 12),
        w: Math.ceil(T.R * 2.44 + pad * 2),
        h: Math.ceil(T.Hpx + pad + 16),
      },
      levels: ['snowB', 'snowC'],
      paint: (ctx, mode) => paintConifer(T, ctx, mode),
    };
  };

  // ======================================================================
  // 柿の木(葉を落とし、実が残る)
  // ======================================================================
  function buildPersimmon() {
    const def = L.persimmon;
    const r = S.rng(1217);
    const segs = [],
      tips = [],
      forks = [];
    function grow(x, y, ang, len, w, depth) {
      const bend = r.r(-0.3, 0.3);
      const x1 = x + Math.sin(ang) * len,
        y1 = y + Math.cos(ang) * len;
      const w1 = w * 0.74;
      segs.push({
        x0: x,
        y0: y,
        x1,
        y1,
        w0: w,
        w1,
        depth,
        ang,
        cx: (x + x1) / 2 + Math.cos(ang) * bend * len * 0.28,
        cy: (y + y1) / 2 - Math.sin(ang) * bend * len * 0.28,
      });
      if (depth >= 5 || w1 < 0.014) {
        tips.push([x1, y1, ang]);
        return;
      }
      const n = depth < 1 ? 3 : r() < 0.72 ? 2 : 3;
      forks.push([x1, y1, w1]);
      for (let i = 0; i < n; i++) {
        const spread = depth < 1 ? r.r(0.55, 0.95) : r.r(0.38, 0.95);
        const sgn = n === 2 ? (i ? 1 : -1) : i - 1;
        let a2 = ang * 0.86 + sgn * spread + r.r(-0.18, 0.18);
        a2 = clamp(a2, -1.72, 1.72);
        grow(x1, y1, a2, len * r.r(0.66, 0.86), w1 * (n === 2 ? 0.8 : 0.68), depth + 1);
      }
    }
    grow(0, 0, 0.06, 1.72, 0.36, 0);
    const fruits = [],
      leaves = [];
    for (const t of tips) {
      const k = r();
      if (k < 0.5) fruits.push([t[0] + r.r(-0.03, 0.03), t[1] - 0.09, r.r(0.07, 0.085)]);
      else if (k < 0.7) leaves.push([t[0], t[1] - 0.05, r.r(-1, 1), r.i(0, 2)]);
    }
    let x0 = 0,
      x1 = 0,
      y1 = 0;
    for (const s of segs) {
      x0 = Math.min(x0, s.x1);
      x1 = Math.max(x1, s.x1);
      y1 = Math.max(y1, s.y1);
    }
    return { def, segs, tips, forks, fruits, leaves, x0, x1, y1 };
  }

  function paintPersimmon(T, ctx, mode) {
    const def = T.def;
    const ppm = S.F / def.z;
    const base = S.P(def.x, 0, def.z);
    const X = (x) => base[0] + x * ppm,
      Y = (y) => base[1] - y * ppm;
    const snow = mode !== 'autumn',
      heavy = mode === 'snowC';
    const r = S.rng(99);
    if (!snow) {
      // 幹と枝
      const order = T.segs.slice().sort((a, b) => a.depth - b.depth);
      for (const s of order) {
        const dx = s.x1 - s.x0,
          dy = s.y1 - s.y0;
        const l = Math.hypot(dx, dy) || 1;
        const nx = dy / l,
          ny = -dx / l; // 右向きの法線(メートル, y上)
        const a0 = (s.w0 * ppm) / 2,
          a1 = Math.max(0.5, (s.w1 * ppm) / 2);
        const x0 = X(s.x0),
          y0 = Y(s.y0),
          x1 = X(s.x1),
          y1 = Y(s.y1),
          cx = X(s.cx),
          cy = Y(s.cy);
        const NX = nx,
          NY = -ny; // 画面座標の法線
        ctx.beginPath();
        ctx.moveTo(x0 - NX * a0, y0 - NY * a0);
        ctx.quadraticCurveTo(cx - NX * (a0 + a1) * 0.5, cy - NY * (a0 + a1) * 0.5, x1 - NX * a1, y1 - NY * a1);
        ctx.lineTo(x1 + NX * a1, y1 + NY * a1);
        ctx.quadraticCurveTo(cx + NX * (a0 + a1) * 0.5, cy + NY * (a0 + a1) * 0.5, x0 + NX * a0, y0 + NY * a0);
        ctx.closePath();
        ctx.fillStyle = s.depth < 2 ? '#3b2d25' : '#2f2520';
        ctx.fill();
        // 左上からの光
        if (a0 > 1.2) {
          const sgn = NX < 0 || (NX === 0 && NY < 0) ? 1 : -1;
          ctx.strokeStyle = 'rgba(150,124,98,0.55)';
          ctx.lineWidth = Math.max(0.8, a0 * 0.4);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0 + sgn * NX * a0 * 0.62, y0 + sgn * NY * a0 * 0.62);
          ctx.quadraticCurveTo(cx + sgn * NX * (a0 + a1) * 0.31, cy + sgn * NY * (a0 + a1) * 0.31, x1 + sgn * NX * a1 * 0.62, y1 + sgn * NY * a1 * 0.62);
          ctx.stroke();
        }
      }
      // 樹皮のすじ(幹)
      const s0 = T.segs[0];
      ctx.strokeStyle = 'rgba(20,14,10,0.4)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const t = r(),
          o = r.r(-0.4, 0.4) * s0.w0 * ppm;
        const px = lerp(X(s0.x0), X(s0.x1), t) + o,
          py = lerp(Y(s0.y0), Y(s0.y1), t);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + r.r(-2, 2), py - r.r(8, 22));
        ctx.stroke();
      }
      // 残った葉
      const lc = ['#b8502a', '#cc7a30', '#9a3e26'];
      for (const lf of T.leaves) {
        ctx.save();
        ctx.translate(X(lf[0]), Y(lf[1]));
        ctx.rotate(lf[2]);
        ctx.fillStyle = lc[lf[3]];
        ctx.beginPath();
        ctx.ellipse(0, 4, 3.4, 7, 0, 0, S.TAU);
        ctx.fill();
        ctx.restore();
      }
      // 実
      for (const f of T.fruits) {
        const fx = X(f[0]),
          fy = Y(f[1]),
          fr = f[2] * ppm;
        ctx.strokeStyle = '#2f2520';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(fx, fy - fr);
        ctx.lineTo(fx, fy - fr - 0.07 * ppm);
        ctx.stroke();
        const g = ctx.createRadialGradient(fx - fr * 0.35, fy - fr * 0.35, fr * 0.1, fx, fy, fr * 1.05);
        g.addColorStop(0, '#ffb04a');
        g.addColorStop(0.5, '#f0862a');
        g.addColorStop(1, '#c85a18');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(fx, fy, fr * 1.06, fr * 0.96, 0, 0, S.TAU);
        ctx.fill();
        ctx.fillStyle = '#4a4a2c';
        ctx.beginPath();
        ctx.ellipse(fx, fy - fr * 0.82, fr * 0.5, fr * 0.2, 0, 0, S.TAU);
        ctx.fill();
      }
    } else {
      // 枝の上の雪
      ctx.lineCap = 'round';
      const order = T.segs.slice().sort((a, b) => a.depth - b.depth);
      for (const s of order) {
        const hz = Math.abs(Math.sin(s.ang));
        const wpx = ((s.w0 + s.w1) * 0.5 * ppm) / 2;
        let th = heavy ? (wpx * 0.75 + 5.5) * (0.22 + 0.78 * hz) : (wpx * 0.22 + 1.7) * (0.25 + 0.75 * hz);
        if (hz < 0.2 && !heavy) continue;
        if (hz < 0.14) continue;
        if (th < 0.9) continue;
        const dx = s.x1 - s.x0,
          dy = s.y1 - s.y0;
        const l = Math.hypot(dx, dy) || 1;
        // 上向きの法線(画面)
        let NX = dy / l,
          NY = dx / l;
        if (NY > 0) {
          NX = -NX;
          NY = -NY;
        }
        const off0 = (s.w0 * ppm) / 2 + th * 0.36,
          off1 = (s.w1 * ppm) / 2 + th * 0.36;
        // ほぼ垂直な枝は、枝の根もと側だけ少し
        ctx.strokeStyle = heavy ? '#f5f8fc' : 'rgba(244,247,252,0.95)';
        ctx.lineWidth = th;
        ctx.beginPath();
        ctx.moveTo(X(s.x0) + NX * off0, Y(s.y0) + NY * off0);
        ctx.quadraticCurveTo(X(s.cx) + NX * (off0 + off1) * 0.5, Y(s.cy) + NY * (off0 + off1) * 0.5 - (heavy ? th * 0.15 : 0), X(s.x1) + NX * off1, Y(s.y1) + NY * off1);
        ctx.stroke();
        if (heavy && th > 5) {
          // 下側のうすい陰でふくらみを出す
          ctx.strokeStyle = 'rgba(176,192,216,0.55)';
          ctx.lineWidth = Math.max(1, th * 0.22);
          const o0 = off0 - th * 0.36,
            o1 = off1 - th * 0.36;
          ctx.beginPath();
          ctx.moveTo(X(s.x0) + NX * o0, Y(s.y0) + NY * o0);
          ctx.quadraticCurveTo(X(s.cx) + NX * (o0 + o1) * 0.5, Y(s.cy) + NY * (o0 + o1) * 0.5, X(s.x1) + NX * o1, Y(s.y1) + NY * o1);
          ctx.stroke();
        }
      }
      if (heavy) {
        ctx.fillStyle = '#f5f8fc';
        for (const f of T.forks) {
          const rr = (f[2] * ppm) / 2 + 4.5;
          ctx.beginPath();
          ctx.ellipse(X(f[0]), Y(f[1]) - rr * 0.5, rr * 1.15, rr * 0.8, 0, 0, S.TAU);
          ctx.fill();
        }
      }
      // 実の上の雪
      for (const f of T.fruits) {
        const fx = X(f[0]),
          fy = Y(f[1]),
          fr = f[2] * ppm;
        ctx.fillStyle = '#f7f9fc';
        ctx.beginPath();
        if (heavy) ctx.ellipse(fx, fy - fr * 1.05, fr * 1.12, fr * 0.78, 0, 0, S.TAU);
        else ctx.ellipse(fx, fy - fr * 0.86, fr * 0.8, fr * 0.36, 0, 0, S.TAU);
        ctx.fill();
        if (heavy) {
          // 雪の下に実の色がのぞく
          ctx.fillStyle = '#e8822a';
          ctx.beginPath();
          ctx.ellipse(fx, fy + fr * 0.28, fr * 0.98, fr * 0.66, 0, 0, Math.PI);
          ctx.fill();
        }
      }
    }
  }

  Trees.persimmon = function () {
    const T = buildPersimmon();
    const def = T.def;
    const ppm = S.F / def.z;
    const base = S.P(def.x, 0, def.z);
    const pad = 22;
    return {
      name: 'persimmon',
      z: def.z,
      baseY: base[1],
      baseX: base[0],
      baseR: 0.3 * ppm,
      bbox: {
        x: Math.floor(base[0] + T.x0 * ppm - pad),
        y: Math.floor(base[1] - T.y1 * ppm - pad - 8),
        w: Math.ceil((T.x1 - T.x0) * ppm + pad * 2),
        h: Math.ceil(T.y1 * ppm + pad + 16),
      },
      levels: ['snowB', 'snowC'],
      paint: (ctx, mode) => paintPersimmon(T, ctx, mode),
    };
  };

  // ======================================================================
  // すすき
  // ======================================================================
  function buildSusuki(def) {
    const r = S.rng(def.seed * 131 + 7);
    const blades = [],
      plumes = [];
    for (let i = 0; i < 46; i++) {
      const a = r.n() * 0.75;
      const len = def.h * r.r(0.5, 0.95);
      blades.push({ a, len, bx: r.r(-0.16, 0.16), curl: r.r(0.5, 1.5), tone: r(), w: r.r(0.012, 0.022) });
    }
    for (let i = 0; i < 8; i++) {
      const a = r.n() * 0.42 + 0.1;
      plumes.push({ a, len: def.h * r.r(0.82, 1.06), bx: r.r(-0.1, 0.1), bend: r.r(0.2, 0.55) * (a >= 0 ? 1 : -1), seed: r.i(1, 1e9) });
    }
    return { def, blades, plumes };
  }
  function susukiCurve(ppm, base, b, isPlume) {
    // 根もと → 先(画面座標)。先へいくほど外へしなる
    const x0 = base[0] + b.bx * ppm,
      y0 = base[1];
    const len = b.len * ppm;
    const a = b.a;
    if (isPlume) {
      const x1 = x0 + Math.sin(a) * len * 0.9 + b.bend * len * 0.3,
        y1 = y0 - Math.cos(a) * len * 0.96;
      return { x0, y0, cx: x0 + Math.sin(a) * len * 0.45, cy: y0 - len * 0.62, x1, y1 };
    }
    const sg = a >= 0 ? 1 : -1;
    const x1 = x0 + Math.sin(a) * len + sg * len * 0.28 * b.curl,
      y1 = y0 - Math.cos(a) * len * (1 - 0.3 * b.curl * Math.abs(Math.sin(a)) - 0.12 * b.curl);
    return { x0, y0, cx: x0 + Math.sin(a) * len * 0.62, cy: y0 - len * 0.86, x1, y1 };
  }
  function paintSusuki(T, ctx, mode) {
    const def = T.def;
    const ppm = S.F / def.z;
    const base = S.P(def.x, 0, def.z);
    const snow = mode !== 'autumn',
      heavy = mode === 'snowC';
    ctx.lineCap = 'round';
    if (!snow) {
      const cols = [
        [106, 134, 62],
        [150, 150, 80],
        [186, 172, 108],
        [84, 116, 54],
        [200, 186, 128],
      ];
      for (const b of T.blades) {
        const c = susukiCurve(ppm, base, b, false);
        const col = cols[Math.floor(b.tone * 4.99)];
        ctx.strokeStyle = S.rgb(col[0], col[1], col[2]);
        ctx.lineWidth = Math.max(1, b.w * ppm);
        ctx.beginPath();
        ctx.moveTo(c.x0, c.y0);
        ctx.quadraticCurveTo(c.cx, c.cy, c.x1, c.y1);
        ctx.stroke();
      }
      for (const p of T.plumes) {
        const c = susukiCurve(ppm, base, p, true);
        ctx.strokeStyle = '#b9a878';
        ctx.lineWidth = Math.max(1, 0.012 * ppm);
        ctx.beginPath();
        ctx.moveTo(c.x0, c.y0);
        ctx.quadraticCurveTo(c.cx, c.cy, c.x1, c.y1);
        ctx.stroke();
        // 穂
        const r = S.rng(p.seed);
        const L0 = 0.3 * ppm;
        const dirx = c.x1 - c.cx,
          diry = c.y1 - c.cy;
        const dl = Math.hypot(dirx, diry) || 1;
        const ux = dirx / dl,
          uy = diry / dl;
        for (let i = 0; i < 26; i++) {
          const t = r();
          const px = c.x1 - ux * L0 * t * 0.9,
            py = c.y1 - uy * L0 * t * 0.9;
          const sgn = r() < 0.5 ? -1 : 1;
          const ll = L0 * r.r(0.25, 0.55) * (0.5 + t * 0.6);
          ctx.strokeStyle = r() < 0.5 ? 'rgba(236,226,200,0.85)' : 'rgba(214,198,164,0.85)';
          ctx.lineWidth = Math.max(1, 0.012 * ppm);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px + ux * ll * 0.6 + sgn * -uy * ll * 0.3, py + uy * ll * 0.6 + sgn * ux * ll * 0.3, px + ux * ll * 0.7 + sgn * -uy * ll * 0.6 + p.bend * ll * 0.4, py + uy * ll * 0.7 + sgn * ux * ll * 0.6 + ll * 0.3);
          ctx.stroke();
        }
      }
    } else {
      // 葉のしなった所と穂に雪
      const r = S.rng(def.seed * 17 + 3);
      for (const b of T.blades) {
        if (r() < (heavy ? 0.3 : 0.55)) continue;
        const c = susukiCurve(ppm, base, b, false);
        // 曲線の 55%〜95% の上側
        const t0 = heavy ? 0.4 : 0.6,
          t1 = 0.97;
        const pt = (t) => [
          (1 - t) * (1 - t) * c.x0 + 2 * (1 - t) * t * c.cx + t * t * c.x1,
          (1 - t) * (1 - t) * c.y0 + 2 * (1 - t) * t * c.cy + t * t * c.y1,
        ];
        const a = pt(t0),
          m = pt((t0 + t1) / 2),
          e = pt(t1);
        const th = heavy ? Math.max(2.2, 0.02 * ppm) : Math.max(1.3, 0.011 * ppm);
        ctx.strokeStyle = heavy ? '#f5f8fc' : 'rgba(244,247,252,0.95)';
        ctx.lineWidth = th;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1] - th * 0.5);
        ctx.quadraticCurveTo(2 * m[0] - (a[0] + e[0]) / 2, 2 * m[1] - (a[1] + e[1]) / 2 - th * 0.5, e[0], e[1] - th * 0.5);
        ctx.stroke();
      }
      for (const p of T.plumes) {
        const c = susukiCurve(ppm, base, p, true);
        const rr = heavy ? 0.05 * ppm : 0.028 * ppm;
        const ang = Math.atan2(c.y1 - c.cy, c.x1 - c.cx);
        ctx.fillStyle = '#f6f8fc';
        ctx.beginPath();
        ctx.ellipse(c.x1 - (c.x1 - c.cx) * 0.1, c.y1 - (c.y1 - c.cy) * 0.1 - rr * 0.5, rr * 2.3, rr, ang, 0, S.TAU);
        ctx.fill();
      }
    }
  }
  Trees.susuki = function (def) {
    const T = buildSusuki(def);
    const ppm = S.F / def.z;
    const base = S.P(def.x, 0, def.z);
    const wd = def.h * ppm * 1.02;
    return {
      name: 'susuki',
      z: def.z,
      baseY: base[1],
      baseX: base[0],
      baseR: 0.15 * ppm,
      bbox: { x: Math.floor(base[0] - wd), y: Math.floor(base[1] - def.h * ppm * 1.2), w: Math.ceil(wd * 2), h: Math.ceil(def.h * ppm * 1.2 + 10) },
      levels: ['snowB', 'snowC'],
      paint: (ctx, mode) => paintSusuki(T, ctx, mode),
    };
  };
})();
