/* props.js — 第二幕の舞台装置
   光の並木（ケヤキ）・足もとの光のライン・光のトンネル（白 / 虹色）・イルミネーションの城・雪の結晶・街灯
   どれも「局所座標(1m = u 単位)で描いた看板」を世界の位置 (X, Z) に立てる。
   局所座標は y が上向きに負（画面と同じ向き）、根もと中央が (0, 0)。 */
(function () {
  'use strict';
  const G = window.G;
  const TAU = G.TAU, rgb = G.rgb, mixc = G.mixc;

  function mkProp(kind, X, Z, u, extra) {
    return Object.assign({ kind: kind, X: X, Z: Z, u: u, ax: 0, ay: 0, lb: [], prop: true, lights: [] }, extra || {});
  }
  function bulb(o, x, y, d, c, b, k) { o.lb.push({ x: x, y: y, d: d, c: c, b: b, k: k || 0 }); }
  function light(o, dx, Y, dz, col, I) {
    o.lights.push({ X: o.X + dx, Y: Y, Z: o.Z + dz, c: [col[0] / 255, col[1] / 255, col[2] / 255], I: I });
  }
  // 折れ線に沿って電球を並べる
  function lineBulbs(o, pts, sp, d, colFn, b, jit, r) {
    const path = G.makePath(pts);
    let i = 0;
    for (let s = sp * 0.5; s <= path.len; s += sp, i++) {
      const q = path.at(s);
      bulb(o, q[0] + (r() - 0.5) * jit, q[1] + (r() - 0.5) * jit, d * (0.88 + r() * 0.24), colFn(i, s / path.len), b * (0.8 + r() * 0.2));
    }
  }

  // =====================================================================
  // 光の並木（ケヤキ）: 花瓶形に広がる枝ぜんぶにシャンパンゴールドの電球
  // =====================================================================
  const UK = 1000 / 16;
  const keyakiCache = {};
  function keyakiShape(variant) {
    if (keyakiCache[variant]) return keyakiCache[variant];
    const r = G.rng(7100 + variant * 31), u = UK, segs = [];
    function grow(px, py, ang, len, w, lvl) {
      const steps = Math.max(2, Math.ceil(len / (0.42 * u)));
      const sl = len / steps;
      for (let i = 0; i < steps; i++) {
        ang += (r() - 0.5) * (lvl === 0 ? 0.05 : 0.3);
        ang += (-Math.PI / 2 - ang) * (lvl === 0 ? 0.35 : lvl === 1 ? 0.035 : 0.07);
        const nx = px + Math.cos(ang) * sl, ny = py + Math.sin(ang) * sl;
        const w1 = w * (lvl === 0 ? 0.97 : 0.9);
        segs.push({ x0: px, y0: py, x1: nx, y1: ny, w0: w, w1: w1, lvl: lvl });
        px = nx; py = ny; w = w1;
        const t = (i + 1) / steps;
        if (lvl >= 1 && lvl < 4 && t > 0.2 && r() < (lvl === 1 ? 0.55 : 0.4)) {
          const side = r() < 0.5 ? -1 : 1;
          grow(px, py, ang + side * (0.35 + r() * 0.45), len * (1 - t * 0.5) * (0.42 + r() * 0.2), w * 0.62, lvl + 1);
        }
      }
      if (lvl >= 1 && lvl < 4) {
        grow(px, py, ang - 0.28 - r() * 0.2, len * 0.32, w * 0.68, lvl + 1);
        grow(px, py, ang + 0.28 + r() * 0.2, len * 0.32, w * 0.68, lvl + 1);
      }
    }
    grow(0, 0, -Math.PI / 2 + (r() - 0.5) * 0.06, 2.3 * u, 0.2 * u, 0);
    const top = segs[segs.length - 1];
    const n = 5;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 1.25 + (r() - 0.5) * 0.16;
      grow(top.x1, top.y1, a, (3.9 + r() * 1.0) * u, 0.13 * u, 1);
    }
    // 電球（枝の上だけ。幹はまばらな巻き）
    const lb = [];
    for (const s of segs) {
      const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
      const sp = (s.lvl === 0 ? 0.3 : 0.16) * u;
      const n2 = Math.max(1, Math.round(L / sp));
      const nx = -(s.y1 - s.y0) / L, ny = (s.x1 - s.x0) / L;
      for (let i = 0; i < n2; i++) {
        const t = (i + r() * 0.7) / n2;
        const off = (r() - 0.5) * (s.w0 + 0.04 * u);
        lb.push({ x: s.x0 + (s.x1 - s.x0) * t + nx * off, y: s.y0 + (s.y1 - s.y0) * t + ny * off,
          d: (s.lvl <= 1 ? 0.22 : 0.19) * u * (0.85 + r() * 0.3), c: r() < 0.8 ? 'gold' : 'warm', b: 0.42 + r() * 0.5, k: 0 });
      }
    }
    let x0 = 0, x1 = 0, y0 = 0;
    for (const s of segs) { x0 = Math.min(x0, s.x1); x1 = Math.max(x1, s.x1); y0 = Math.min(y0, s.y1); }
    return (keyakiCache[variant] = { segs: segs, lb: lb, W: Math.max(-x0, x1), H: -y0 });
  }
  function keyaki(X, Z, variant, flip) {
    const sh = keyakiShape(variant);
    const f = flip ? -1 : 1;
    const o = mkProp('keyaki', X, Z, UK, { segs: sh.segs, f: f, W: sh.W, H: sh.H, tint: G.COL.gold, shape: variant });
    o.lb = sh.lb.map((b) => ({ x: b.x * f, y: b.y, d: b.d, c: b.c, b: b.b, k: 0 }));
    o.lb0 = sh.lb;
    light(o, 0, 3.2, 0, G.COL.gold, 2.6);
    light(o, 0, 0.6, 0, G.COL.warm, 1.0);
    o.shadow = { rx: 2.6, rz: 1.2 };
    return o;
  }
  function paintKeyaki(ctx, o, lit) {
    const T = o.tint, f = o.f;
    ctx.lineCap = 'round';
    for (let pass = 4; pass >= 0; pass--) {
      let c;
      if (lit) c = pass === 0 ? mixc([70, 54, 40], T, 0.26) : pass === 1 ? mixc([58, 44, 32], T, 0.22) : mixc([40, 30, 24], T, 0.16);
      else c = pass === 0 ? [44, 52, 76] : pass === 1 ? [32, 39, 60] : [18, 22, 34];
      ctx.strokeStyle = rgb(c);
      ctx.beginPath();
      let w = -1;
      for (const s of o.segs) {
        if (s.lvl !== pass) continue;
        const lw = Math.max(0.7, (s.w0 + s.w1) / 2);
        if (Math.abs(lw - w) > 0.6) { if (w > 0) { ctx.stroke(); ctx.beginPath(); } ctx.lineWidth = lw; w = lw; }
        ctx.moveTo(s.x0 * f, s.y0); ctx.lineTo(s.x1 * f, s.y1);
      }
      ctx.stroke();
    }
    if (!lit) { // 太い枝の上に積もった雪
      ctx.strokeStyle = 'rgba(70,88,136,0.8)';
      ctx.lineWidth = 0.07 * o.u;
      ctx.beginPath();
      for (const s of o.segs) {
        if (s.lvl > 1 || s.y1 > -2.4 * o.u) continue;
        ctx.moveTo(s.x0 * f, s.y0 - 0.06 * o.u); ctx.lineTo(s.x1 * f, s.y1 - 0.06 * o.u);
      }
      ctx.stroke();
    }
  }

  // =====================================================================
  // 光のトンネルのアーチ
  // =====================================================================
  function archCurve(hw, post, sp) {
    const pts = [];
    for (let y = 0; y > -post; y -= sp) pts.push([-hw, y]);
    for (let k = 0; k <= 24; k++) { const a = Math.PI + (Math.PI * k) / 24; pts.push([Math.cos(a) * hw, -post + Math.sin(a) * hw]); }
    for (let y = -post; y <= 0; y += sp) pts.push([hw, y]);
    return pts;
  }
  // style: 'white' (白と金・つらら付き) / 'rainbow'
  function arch(X, Z, u, hw, post, style, col, sd, idx) {
    const r = G.rng(sd);
    const o = mkProp('arch', X, Z, u, { hw: hw, post: post, style: style, W: hw * u * 1.08, H: (post + hw) * u * 1.06, tint: G.COL[col], idx: idx });
    const m = (v) => v * u;
    const outer = archCurve(m(hw), m(post), m(0.4));
    const inner = archCurve(m(hw - 0.26), m(post), m(0.4));
    o.curve = outer;
    if (style === 'white') {
      lineBulbs(o, outer.filter((p) => p[1] < -m(0.25)), m(0.2), m(0.22), (i) => (i % 5 === 0 ? 'gold' : 'ice'), 0.9, m(0.03), r);
      lineBulbs(o, inner.filter((p) => p[1] < -m(0.25)), m(0.24), m(0.18), (i) => (i % 3 === 0 ? 'warm' : 'gold'), 0.7, m(0.03), r);
      // つらら状に下がる光
      for (let k = 2; k <= 22; k += 2) {
        const a = Math.PI + (Math.PI * k) / 24;
        const x = Math.cos(a) * m(hw - 0.12), y = -m(post) + Math.sin(a) * m(hw - 0.12);
        const len = m(0.5 + 0.9 * Math.pow(Math.sin((Math.PI * k) / 24), 2) * (0.6 + r() * 0.4));
        for (let q = m(0.16); q < len; q += m(0.16)) bulb(o, x + (r() - 0.5) * m(0.02), y + q, m(0.16), 'ice', 0.75 - (0.4 * q) / len);
      }
    } else {
      lineBulbs(o, outer.filter((p) => p[1] < -m(0.2)), m(0.17), m(0.24), (i) => (i % 7 === 3 ? 'white' : col), 1, m(0.03), r);
      lineBulbs(o, inner.filter((p) => p[1] < -m(0.2)), m(0.2), m(0.2), () => col, 0.8, m(0.03), r);
    }
    light(o, 0, post + hw * 0.6, 0, G.COL[col === 'ice' ? 'ice' : col], style === 'white' ? 1.3 : 1.15);
    o.shadow = null;
    return o;
  }
  function paintArch(ctx, o, lit) {
    const p = o.curve;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = lit ? 'rgba(70,66,74,0.9)' : 'rgba(26,30,46,0.95)';
    ctx.lineWidth = Math.max(0.8, 0.07 * o.u);
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.stroke();
    if (!lit) { // 上に積もった雪
      ctx.strokeStyle = 'rgba(66,85,138,0.9)'; ctx.lineWidth = Math.max(0.8, 0.06 * o.u);
      ctx.beginPath();
      for (let i = 0; i < p.length; i++) { const q = p[i]; if (q[1] > -o.post * o.u - 0.3 * o.hw * o.u) continue; ctx.lineTo(q[0], q[1] - 0.05 * o.u); }
      ctx.stroke();
    }
  }

  // =====================================================================
  // イルミネーションの城
  // =====================================================================
  const UC = 1000 / 46;
  function castle(X, Z) {
    const u = UC, m = (v) => v * u;
    const r = G.rng(5150);
    const o = mkProp('castle', X, Z, u, { W: m(12.2), H: m(26), tint: [180, 160, 255] });
    // 形（メートル, y は上が正 → 描くときに負にする）
    const keep = { x0: -3.6, x1: 3.6, y1: 17 };
    const wall = { x0: -8.4, x1: 8.4, y1: 9 };
    const towers = [-9.8, 9.8].map((cx) => ({ cx: cx, hw: 1.8, y1: 15, roof: 6.6 }));
    const turrets = [-3.6, 3.6].map((cx) => ({ cx: cx, hw: 0.8, y0: 15, y1: 19.6, roof: 3.4 }));
    const gate = { hw: 2.3, h: 3.8 };
    o.g = { keep: keep, wall: wall, towers: towers, turrets: turrets, gate: gate };
    const P = (x, y) => [m(x), -m(y)];
    const ice = () => 'ice';
    // 外形の線（白）
    lineBulbs(o, [P(keep.x0, wall.y1), P(keep.x0, keep.y1), P(keep.x1, keep.y1), P(keep.x1, wall.y1)], m(0.42), m(0.34), ice, 0.85, 0, r);
    // 城壁の上の凸凹
    const mer = [];
    for (let x = wall.x0; x < wall.x1 - 0.1; x += 1.2) {
      mer.push(P(x, wall.y1), P(x, wall.y1 + 0.9), P(x + 0.7, wall.y1 + 0.9), P(x + 0.7, wall.y1));
    }
    mer.push(P(wall.x1, wall.y1));
    lineBulbs(o, mer, m(0.34), m(0.3), ice, 0.85, 0, r);
    // 塔
    for (const t of towers) {
      lineBulbs(o, [P(t.cx - t.hw, 0.3), P(t.cx - t.hw, t.y1)], m(0.42), m(0.34), ice, 0.8, 0, r);
      lineBulbs(o, [P(t.cx + t.hw, 0.3), P(t.cx + t.hw, t.y1)], m(0.42), m(0.34), ice, 0.8, 0, r);
      const tm = [];
      for (let x = t.cx - t.hw; x < t.cx + t.hw - 0.05; x += 1.2) tm.push(P(x, t.y1), P(x, t.y1 + 0.8), P(x + 0.6, t.y1 + 0.8), P(x + 0.6, t.y1));
      tm.push(P(t.cx + t.hw, t.y1));
      lineBulbs(o, tm, m(0.32), m(0.3), ice, 0.85, 0, r);
    }
    // とんがり屋根: ふちは白、面は青・紫・水色の段
    function cone(cx, by, hw, h, cols) {
      lineBulbs(o, [P(cx - hw, by), P(cx, by + h), P(cx + hw, by)], m(0.32), m(0.3), () => 'white', 0.9, 0, r);
      const rows = Math.round(h / 0.62);
      for (let k = 1; k < rows; k++) {
        const t = k / rows, yy = by + h * t, w = hw * (1 - t);
        const n = Math.max(1, Math.round((w * 2) / 0.34));
        const c = cols[k % cols.length];
        for (let i = 0; i <= n; i++) {
          const xx = cx - w + (2 * w * i) / Math.max(1, n);
          bulb(o, m(xx), -m(yy - 0.12 * Math.cos(((xx - cx) / Math.max(0.3, w)) * 1.2)), m(0.3), c, 0.62 + r() * 0.3);
        }
      }
      bulb(o, m(cx), -m(by + h + 0.25), m(0.75), 'pink', 1);
    }
    cone(0, keep.y1 + 0.2, 4.3, 8.4, ['blue', 'purple', 'cyan']);
    for (const t of towers) cone(t.cx, t.y1 + 0.9, t.hw + 0.4, t.roof, ['purple', 'blue', 'pink']);
    for (const t of turrets) {
      lineBulbs(o, [P(t.cx - t.hw, t.y0), P(t.cx - t.hw, t.y1)], m(0.4), m(0.28), ice, 0.8, 0, r);
      lineBulbs(o, [P(t.cx + t.hw, t.y0), P(t.cx + t.hw, t.y1)], m(0.4), m(0.28), ice, 0.8, 0, r);
      cone(t.cx, t.y1, t.hw + 0.25, t.roof, ['cyan', 'blue']);
    }
    // 窓（金のふち）
    const wins = [];
    for (const x of [-2.2, 0, 2.2]) wins.push({ x: x, y: 11, w: 0.95, h: 2.4 });
    for (const t of towers) { wins.push({ x: t.cx, y: 11, w: 0.85, h: 1.9 }); wins.push({ x: t.cx, y: 4.6, w: 0.85, h: 1.9 }); }
    wins.push({ x: -5.6, y: 4.4, w: 0.8, h: 1.6 }, { x: 5.6, y: 4.4, w: 0.8, h: 1.6 });
    o.g.wins = wins;
    for (const w of wins) {
      const pts = [P(w.x - w.w / 2, w.y), P(w.x - w.w / 2, w.y + w.h - w.w / 2)];
      for (let k = 1; k < 8; k++) { const a = Math.PI - (Math.PI * k) / 8; pts.push(P(w.x + Math.cos(a) * w.w / 2, w.y + w.h - w.w / 2 + Math.sin(a) * w.w / 2)); }
      pts.push(P(w.x + w.w / 2, w.y + w.h - w.w / 2), P(w.x + w.w / 2, w.y), P(w.x - w.w / 2, w.y));
      lineBulbs(o, pts, m(0.26), m(0.24), () => 'gold', 0.8, 0, r);
    }
    o.g.rose = { x: 0, y: 14.8, r: 1.05 };
    for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; bulb(o, m(Math.cos(a) * 1.05), -m(14.8 + Math.sin(a) * 1.05), m(0.26), k % 2 ? 'pink' : 'gold', 0.9); }
    // 門（金と電球色の二重のアーチ）
    for (const [hw, c] of [[gate.hw + 0.28, 'gold'], [gate.hw + 0.62, 'warm']]) {
      const pts = [P(-hw, 0.2), P(-hw, gate.h)];
      for (let k = 1; k < 16; k++) { const a = Math.PI - (Math.PI * k) / 16; pts.push(P(Math.cos(a) * hw, gate.h + Math.sin(a) * hw)); }
      pts.push(P(hw, gate.h), P(hw, 0.2));
      lineBulbs(o, pts, m(0.3), m(0.34), () => c, 0.95, 0, r);
    }
    // 城壁にかかる光のカーテン
    for (let x = wall.x0 + 0.6; x < wall.x1; x += 0.95) {
      if (Math.abs(x) < gate.hw + 1.0) continue;
      if (Math.abs(Math.abs(x) - 5.6) < 0.7) continue;
      const len = 2.2 + 1.4 * Math.abs(Math.sin(x * 1.7));
      for (let y = wall.y1 - 0.35; y > wall.y1 - len; y -= 0.34) bulb(o, m(x), -m(y), m(0.22), 'ice', 0.42 + 0.3 * ((y - wall.y1 + len) / len));
    }
    // てっぺんの星
    o.star = P(0, keep.y1 + 8.4 + 1.3);
    bulb(o, o.star[0], o.star[1], m(2.2), 'warm', 0.9, 3);
    // 地面への光
    light(o, 0, 4, -2, [190, 170, 255], 14);
    light(o, 0, 1.5, -1, G.COL.warm, 5);
    light(o, -9.8, 6, -1, G.COL.blue, 5);
    light(o, 9.8, 6, -1, G.COL.purple, 5);
    o.shadow = { rx: 13, rz: 4 };
    return o;
  }
  function paintCastle(ctx, o, lit) {
    const u = o.u, m = (v) => v * u, g = o.g;
    const R = (x0, y0, x1, y1) => ctx.rect(m(x0), -m(y1), m(x1 - x0), m(y1 - y0));
    function grad(y0, y1, a, b) { const q = ctx.createLinearGradient(0, -m(y1), 0, -m(y0)); q.addColorStop(0, a); q.addColorStop(1, b); return q; }
    const stoneTop = lit ? '#6a6cc6' : '#141a2c', stoneBot = lit ? '#d0b4e2' : '#0b0e18';
    const roofTop = lit ? '#3a2f8c' : '#0d1122', roofBot = lit ? '#5f67c8' : '#111830';
    const snow = lit ? '#eee8ff' : '#3d4f84';
    function cone(cx, by, hw, h) {
      ctx.fillStyle = grad(by, by + h, roofTop, roofBot);
      ctx.beginPath(); ctx.moveTo(m(cx - hw), -m(by)); ctx.lineTo(m(cx), -m(by + h)); ctx.lineTo(m(cx + hw), -m(by)); ctx.fill();
      ctx.fillStyle = lit ? 'rgba(255,255,255,0.16)' : 'rgba(120,150,230,0.12)';
      ctx.beginPath(); ctx.moveTo(m(cx - hw), -m(by)); ctx.lineTo(m(cx), -m(by + h)); ctx.lineTo(m(cx - hw * 0.25), -m(by)); ctx.fill();
      // 旗竿と旗
      ctx.strokeStyle = lit ? '#cfc6e8' : '#283252'; ctx.lineWidth = Math.max(0.6, m(0.08));
      ctx.beginPath(); ctx.moveTo(m(cx), -m(by + h)); ctx.lineTo(m(cx), -m(by + h + 1.4)); ctx.stroke();
      ctx.fillStyle = lit ? '#ff7ab0' : '#2a2238';
      ctx.beginPath(); ctx.moveTo(m(cx), -m(by + h + 1.4)); ctx.lineTo(m(cx + 1.1), -m(by + h + 1.15)); ctx.lineTo(m(cx), -m(by + h + 0.9)); ctx.fill();
    }
    // 本丸
    const k = g.keep;
    ctx.fillStyle = grad(0, k.y1, stoneTop, stoneBot);
    ctx.beginPath(); R(k.x0, 0, k.x1, k.y1); ctx.fill();
    for (const t of g.turrets) { ctx.fillStyle = grad(t.y0, t.y1, stoneTop, stoneBot); ctx.beginPath(); R(t.cx - t.hw, t.y0, t.cx + t.hw, t.y1); ctx.fill(); }
    cone(0, k.y1 + 0.2, 4.3, 8.4);
    for (const t of g.turrets) cone(t.cx, t.y1, t.hw + 0.25, t.roof);
    // 城壁
    const w = g.wall;
    ctx.fillStyle = grad(0, w.y1, stoneTop, stoneBot);
    ctx.beginPath(); R(w.x0, 0, w.x1, w.y1);
    for (let x = w.x0; x < w.x1 - 0.1; x += 1.2) R(x, w.y1 - 0.05, x + 0.7, w.y1 + 0.9);
    ctx.fill();
    // 石積みの目地
    ctx.strokeStyle = lit ? 'rgba(80,50,120,0.22)' : 'rgba(0,0,0,0.3)'; ctx.lineWidth = Math.max(0.5, m(0.05));
    ctx.beginPath();
    for (let y = 1; y < w.y1; y += 1.1) { ctx.moveTo(m(w.x0), -m(y)); ctx.lineTo(m(w.x1), -m(y)); }
    for (let y = w.y1 + 1; y < k.y1; y += 1.1) { ctx.moveTo(m(k.x0), -m(y)); ctx.lineTo(m(k.x1), -m(y)); }
    ctx.stroke();
    // 塔
    for (const t of g.towers) {
      const q = ctx.createLinearGradient(m(t.cx - t.hw), 0, m(t.cx + t.hw), 0);
      if (lit) { q.addColorStop(0, '#8c86d6'); q.addColorStop(0.45, '#c6b2ec'); q.addColorStop(1, '#5d5cb4'); }
      else { q.addColorStop(0, '#171d30'); q.addColorStop(1, '#0c0f1a'); }
      ctx.fillStyle = q;
      ctx.beginPath(); R(t.cx - t.hw, 0, t.cx + t.hw, t.y1);
      for (let x = t.cx - t.hw; x < t.cx + t.hw - 0.05; x += 1.2) R(x, t.y1 - 0.05, x + 0.6, t.y1 + 0.8);
      ctx.fill();
      ctx.fillStyle = lit ? 'rgba(40,20,80,0.35)' : 'rgba(0,0,0,0.4)';
      ctx.beginPath(); R(t.cx - t.hw - 0.2, t.y1 - 0.1, t.cx + t.hw + 0.2, t.y1 + 0.25); ctx.fill();
      cone(t.cx, t.y1 + 0.9, t.hw + 0.4, t.roof);
    }
    // 窓
    for (const wd of g.wins) {
      ctx.fillStyle = lit ? '#ffd88a' : '#060810';
      ctx.beginPath();
      ctx.moveTo(m(wd.x - wd.w / 2), -m(wd.y));
      ctx.lineTo(m(wd.x - wd.w / 2), -m(wd.y + wd.h - wd.w / 2));
      ctx.arc(m(wd.x), -m(wd.y + wd.h - wd.w / 2), m(wd.w / 2), Math.PI, 0);
      ctx.lineTo(m(wd.x + wd.w / 2), -m(wd.y)); ctx.fill();
    }
    const rs = g.rose;
    ctx.fillStyle = lit ? '#ff9ccc' : '#080a12';
    ctx.beginPath(); ctx.arc(m(rs.x), -m(rs.y), m(rs.r), 0, TAU); ctx.fill();
    // 門
    const gt = g.gate;
    ctx.fillStyle = lit ? '#ffc874' : '#04050a';
    ctx.beginPath();
    ctx.moveTo(m(-gt.hw), 0); ctx.lineTo(m(-gt.hw), -m(gt.h)); ctx.arc(0, -m(gt.h), m(gt.hw), Math.PI, 0); ctx.lineTo(m(gt.hw), 0); ctx.fill();
    if (lit) {
      const q = ctx.createRadialGradient(0, -m(1.2), 1, 0, -m(1.2), m(4));
      q.addColorStop(0, 'rgba(255,250,220,0.95)'); q.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = q; ctx.fill();
    }
    ctx.strokeStyle = lit ? 'rgba(120,60,20,0.55)' : 'rgba(30,36,60,0.8)'; ctx.lineWidth = Math.max(0.6, m(0.1));
    ctx.beginPath();
    for (let x = -gt.hw + 0.55; x < gt.hw; x += 0.55) { ctx.moveTo(m(x), 0); ctx.lineTo(m(x), -m(gt.h + Math.sqrt(Math.max(0, gt.hw * gt.hw - x * x)) - 0.2)); }
    ctx.stroke();
    // 雪
    ctx.fillStyle = snow;
    ctx.beginPath();
    const el = (x, y, rx, ry) => { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); };
    for (let x = w.x0; x < w.x1 - 0.1; x += 1.2) el(m(x + 0.35), -m(w.y1 + 0.92), m(0.42), m(0.13));
    for (const t of g.towers) for (let x = t.cx - t.hw; x < t.cx + t.hw - 0.05; x += 1.2) el(m(x + 0.3), -m(t.y1 + 0.82), m(0.38), m(0.12));
    ctx.fill();
  }

  // =====================================================================
  // 雪の結晶のオブジェ（虹のトンネルの先に吊るす）
  // =====================================================================
  const UF = 1000 / 40;
  function snowflake(X, Z) {
    const u = UF, m = (v) => v * u, r = G.rng(6060);
    const cy = 6.4, R = 3.9;
    const o = mkProp('flake', X, Z, u, { W: m(5.6), H: m(11.2), tint: G.COL.cyan, cy: cy, R: R });
    const C = [0, -m(cy)];
    const at = (a, d) => [C[0] + Math.cos(a) * m(d), C[1] + Math.sin(a) * m(d)];
    const arms = [];
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 3;
      arms.push([at(a, 0.55), at(a, R)]);
      for (const [d0, L] of [[R * 0.42, R * 0.34], [R * 0.68, R * 0.24]]) {
        const p = at(a, d0);
        for (const s of [-1, 1]) arms.push([p, [p[0] + Math.cos(a + s * 0.9) * m(L), p[1] + Math.sin(a + s * 0.9) * m(L)]]);
      }
    }
    const hex = [];
    for (let k = 0; k <= 6; k++) hex.push(at(-Math.PI / 2 + (k * Math.PI) / 3 + Math.PI / 6, R * 0.3));
    arms.push(hex);
    o.lines = arms;
    for (const ln of arms) lineBulbs(o, ln, m(0.17), m(0.24), (i) => (i % 4 === 0 ? 'cyan' : 'ice'), 0.9, 0, r);
    bulb(o, C[0], C[1], m(1.9), 'ice', 0.95, 3);
    light(o, 0, cy, -1, G.COL.cyan, 6);
    o.shadow = null;
    return o;
  }
  function paintFlake(ctx, o, lit) {
    const m = (v) => v * o.u;
    ctx.strokeStyle = lit ? 'rgba(60,64,80,0.85)' : 'rgba(22,26,42,0.95)';
    ctx.lineWidth = Math.max(0.7, m(0.12));
    ctx.beginPath();
    ctx.moveTo(m(-5.6), 0); ctx.lineTo(m(-5.6), -m(11)); ctx.lineTo(m(5.6), -m(11)); ctx.lineTo(m(5.6), 0);
    ctx.moveTo(0, -m(11)); ctx.lineTo(0, -m(o.cy + o.R));
    ctx.stroke();
    ctx.lineWidth = Math.max(0.6, m(0.07));
    ctx.strokeStyle = lit ? 'rgba(120,150,190,0.5)' : 'rgba(40,50,80,0.9)';
    ctx.beginPath();
    for (const ln of o.lines) { ctx.moveTo(ln[0][0], ln[0][1]); for (let i = 1; i < ln.length; i++) ctx.lineTo(ln[i][0], ln[i][1]); }
    ctx.stroke();
  }

  // =====================================================================
  // 街灯（消灯後も残る、ふだんの町のあかり）
  // =====================================================================
  const UL = 1000 / 12;
  function lamp(X, Z) {
    const u = UL, m = (v) => v * u;
    const o = mkProp('lamp', X, Z, u, { W: m(0.4), H: m(4.1), tint: G.COL.warm });
    o.head = [0, -m(3.62)];
    bulb(o, 0, -m(3.62), m(1.5), 'amber', 0.28, 2);
    bulb(o, 0, -m(3.62), m(0.55), 'warm', 0.9, 0);
    light(o, 0, 3.6, 0, [255, 196, 130], 2.4);
    o.shadow = { rx: 0.5, rz: 0.3 };
    return o;
  }
  function paintLamp(ctx, o, lit) {
    const m = (v) => v * o.u;
    ctx.fillStyle = lit ? '#2a2220' : '#06070c';
    // 台座と柱
    ctx.beginPath();
    ctx.moveTo(-m(0.26), 0); ctx.lineTo(-m(0.17), -m(0.55)); ctx.lineTo(-m(0.07), -m(0.7)); ctx.lineTo(-m(0.055), -m(3.25));
    ctx.lineTo(m(0.055), -m(3.25)); ctx.lineTo(m(0.07), -m(0.7)); ctx.lineTo(m(0.17), -m(0.55)); ctx.lineTo(m(0.26), 0); ctx.fill();
    // ランタン
    ctx.beginPath();
    ctx.moveTo(-m(0.12), -m(3.25)); ctx.lineTo(m(0.12), -m(3.25)); ctx.lineTo(m(0.2), -m(3.38)); ctx.lineTo(-m(0.2), -m(3.38)); ctx.fill();
    ctx.fillStyle = lit ? '#ffe2a8' : '#141a2c';
    ctx.beginPath(); ctx.moveTo(-m(0.17), -m(3.38)); ctx.lineTo(m(0.17), -m(3.38)); ctx.lineTo(m(0.22), -m(3.86)); ctx.lineTo(-m(0.22), -m(3.86)); ctx.fill();
    ctx.fillStyle = lit ? '#2a2220' : '#06070c';
    ctx.fillRect(-m(0.015), -m(3.86), m(0.03), m(0.48));
    ctx.beginPath(); ctx.moveTo(-m(0.28), -m(3.86)); ctx.lineTo(m(0.28), -m(3.86)); ctx.lineTo(0, -m(4.08)); ctx.fill();
    ctx.fillStyle = lit ? '#e6e0ea' : '#3a4b7c';
    ctx.beginPath(); ctx.ellipse(0, -m(3.95), m(0.2), m(0.06), 0, 0, TAU); ctx.fill();
  }
  // 窓明かり（消灯後に描き足す）用の形
  G.lampHead = function (o) { return o.head; };

  // ---------- 局所座標で描く（種類ごとの振り分け） ----------
  G.paintProp = function (ctx, o, lit) {
    if (o.kind === 'keyaki') paintKeyaki(ctx, o, lit);
    else if (o.kind === 'arch') paintArch(ctx, o, lit);
    else if (o.kind === 'castle') paintCastle(ctx, o, lit);
    else if (o.kind === 'flake') paintFlake(ctx, o, lit);
    else if (o.kind === 'lamp') paintLamp(ctx, o, lit);
  };

  // =====================================================================
  // 配置（世界座標 m。カメラ A は原点から +Z を見る）
  // =====================================================================
  G.WORLD = {
    avenue: { x: 0, rowX: 10, z0: 36, z1: 92, dz: 8, lineX: 6.8, lz0: 29, lz1: 102 },
    castle: { X: 0, Z: 106 },
    tunnel1: { X: 0, z0: 76, n: 11, dz: 2.2, hw: 4, post: 2.2 },
    tunnel2: { X: -24, z0: 40, n: 21, dz: 2.6, hw: 3.2, post: 2.2 },
    flake: { X: -24, Z: 97.5 },
  };
  G.buildProps = function (seed) {
    const W = G.WORLD, out = [];
    // 光の並木
    const av = W.avenue;
    let n = 0;
    for (let z = av.z0; z <= av.z1 + 0.1; z += av.dz, n++) {
      out.push(keyaki(-av.rowX, z, n % 2, n % 3 === 1));
      out.push(keyaki(av.rowX, z, (n + 1) % 2, n % 3 !== 1));
    }
    // 光のトンネル（城へ続く）
    const t1 = W.tunnel1;
    for (let i = 0; i < t1.n; i++) out.push(arch(t1.X, t1.z0 + i * t1.dz, 1000 / 22, t1.hw, t1.post, 'white', 'ice', seed + 500 + i, i));
    // 城
    out.push(castle(W.castle.X, W.castle.Z));
    // 虹色の光のトンネル（左の奥）
    const t2 = W.tunnel2, RB = ['red', 'amber', 'gold', 'green', 'cyan', 'blue', 'purple', 'pink'];
    for (let i = 0; i < t2.n; i++) out.push(arch(t2.X, t2.z0 + i * t2.dz, 1000 / 20, t2.hw, t2.post, 'rainbow', RB[i % RB.length], seed + 700 + i, i));
    out.push(snowflake(W.flake.X, W.flake.Z));
    // 街灯
    const lamps = [[-10.5, 20], [6.3, 18.6], [-7.4, 47], [7.4, 47], [-7.4, 63], [7.4, 63], [-7.4, 79], [7.4, 79]];
    for (const p of lamps) out.push(lamp(p[0], p[1]));
    return out;
  };

  // 足もとの光のライン（並木道のふち）: 世界座標の点列
  G.buildRopes = function () {
    const av = G.WORLD.avenue, out = [];
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let z = av.lz0; z <= av.lz1; z += 0.42) pts.push({ X: sx * av.lineX, Y: 0.08, Z: z });
      out.push(pts);
    }
    return out;
  };
})();
