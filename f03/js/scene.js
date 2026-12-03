/* scene.js — 広場のレイアウトと電球の配置（決定的に生成） */
(function () {
  'use strict';
  const G = window.G;
  const HZ = G.HZ;

  // 画面上の基準位置(y) → ワールド奥行きとスケール
  const depthZ = (y) => (G.F * G.EYE) / Math.max(1, y - HZ);
  const FOCUS = 27; // ピント位置(m)
  function blurAt(Z) {
    return 77 * Math.max(0, Math.abs(1 / Z - 1 / FOCUS) - 0.035);
  }

  // 局所座標での外枠 [x0, y0, x1, y1]（本体＋電球）
  function localBox(o) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    if (o.prop) {
      const u = o.u;
      if (o.kind === 'keyaki') { add(-o.Wl * 1.1, -o.Hl * 1.06); add(o.Wl * 1.1, 0.3 * u); }
      else if (o.kind === 'arch') { add(-(o.hw + 0.4) * u, -(o.post + o.hw + 0.4) * u); add((o.hw + 0.4) * u, 0.2 * u); }
      else if (o.kind === 'castle') { add(-12.6 * u, -28 * u); add(12.6 * u, 0.4 * u); }
      else if (o.kind === 'flake') { add(-(o.R + 0.7) * u, -(o.cy + o.R + 0.8) * u); add((o.R + 0.7) * u, 0.3 * u); }
      else if (o.kind === 'lamp') { add(-0.5 * u, -4.4 * u); add(0.5 * u, 0.2 * u); }
    } else if (o.kind === 'conifer') { add(o.x - o.W * 1.25 - 12, o.y - o.H - (o.main ? 70 : 30)); add(o.x + o.W * 1.25 + 12, o.y + 8); }
    else if (o.kind === 'birch') { for (const s of o.segs) { add(s.x0, s.y0); add(s.x1, s.y1); } x0 -= 12; x1 += 12; y0 -= 12; y1 += 6; }
    else if (o.kind === 'shrub') { add(o.x - o.W * 1.35, o.y - o.H * 1.35); add(o.x + o.W * 1.35, o.y + 10); }
    else if (o.kind === 'house') { add(o.g.x0 - 34, o.g.peakY - 34); add(o.g.x1 + 34, o.y + 10); }
    else if (o.kind === 'tunnel') { for (const a of o.arches) for (const p of a.pts) add(p[0], p[1]); for (const l of o.lanterns) { add(l.x - l.s * 0.5, l.y - l.s * 0.6); add(l.x + l.s * 0.5, l.y + l.s * 0.5); } x0 -= 10; x1 += 10; y0 -= 10; y1 += 6; }
    else if (o.kind === 'deer') { for (const ln of o.lines) for (const p of ln) add(p[0], p[1]); x0 -= 14; x1 += 14; y0 -= 14; y1 += 6; }
    for (const b of o.lb) { add(b.x - b.d * 0.5, b.y - b.d * 0.5); add(b.x + b.d * 0.5, b.y + b.d * 0.5); }
    return [x0, y0, x1, y1];
  }

  G.buildScene = function (seed) {
    const S = { objs: [], canopy: [], lights: [], shadows: [], star: null };
    let oid = 0;
    function addObj(o) {
      o.id = oid++;
      o.bulbs = o.bulbs || [];
      S.objs.push(o);
      return o;
    }
    function addLight(x, y, hUnits, col, I) {
      const Z = depthZ(y);
      S.lights.push({ X: (x * Z) / G.F, Y: (hUnits * Z) / G.F, Z: Z, c: [col[0] / 255, col[1] / 255, col[2] / 255], I: I });
    }
    function bulb(o, x, y, d, c, b) {
      o.bulbs.push({ x: x, y: y, d: d, c: c, b: b, k: 0 });
    }

    // ---------- 針葉樹 ----------
    function conifer(x, y, H, W, cols, sd, opt) {
      opt = opt || {};
      const r = G.rng(sd);
      const o = addObj({ kind: 'conifer', x: x, y: y, H: H, W: W, tufts: [], main: !!opt.main });
      const NT = Math.round(5 + H / 52), ph = r() * 6, asym = (r() - 0.5) * 0.16;
      // 段々になった外形（枝の層）
      function env(v, side) {
        const f = (v * NT) % 1;
        return W * Math.pow(1 - v, 0.86) * (1 + 0.24 * (0.5 - f)) * (1 + 0.06 * Math.sin(v * 19 + ph)) * (1 + side * asym);
      }
      o.env = env;
      let v = 0.02, rowi = 0;
      while (v < 0.955) {
        const a = W * (0.2 - 0.125 * v) * (0.9 + r() * 0.2);
        const hwm = env(v, 0);
        const n = Math.max(1, Math.round((hwm * 2) / (a * 1.02)));
        const row = [];
        for (let j = 0; j < n; j++) {
          let fx = n === 1 ? 0 : -1 + (2 * j) / (n - 1);
          fx += ((rowi % 2 ? 0.5 : -0.5) + (r() - 0.5) * 0.8) / n;
          fx = G.clamp(fx, -1.04, 1.04);
          const edge = Math.abs(fx) > 0.78;
          const sz = (0.85 + r() * 0.4) * (edge ? 1.12 : 1);
          const hw = env(v, fx < 0 ? -1 : 1);
          row.push({
            x: x + fx * Math.max(0, hw - a * 0.3) + (edge ? Math.sign(fx) * r() * a * 0.3 : 0),
            y: y - v * H + (r() - 0.5) * a * 0.4 + (edge ? a * 0.12 : 0),
            a: a * sz, h: a * sz * (0.85 + r() * 0.3),
            tilt: fx * 0.7 + (r() - 0.5) * 0.28, sh: r(), fx: fx,
          });
        }
        row.sort((p, q) => Math.abs(q.fx) - Math.abs(p.fx));
        for (let j = 0; j < row.length; j++) o.tufts.push(row[j]);
        v += (a * 0.8) / H; rowi++;
      }
      const ds = G.clamp((y - HZ) / 165, 0.75, 1.6);
      if (opt.main) {
        // メインツリー: らせんに巻いたストリング + 宝石色の大きな電球
        const pitch = 13.5, sp = 5.6;
        let th = r() * 6, vv = 0.02, cnt = 0;
        while (vv < 0.975) {
          const side = Math.sin(th) < 0 ? -1 : 1;
          const hw = env(vv, side) * 0.97 + 1.5;
          const dth = G.clamp(sp / hw, 0.02, 0.6);
          th += dth; vv += ((pitch / G.TAU) * dth) / H;
          const cz = Math.cos(th);
          if (cz < -0.12) continue;
          cnt++;
          const bx = x + hw * Math.sin(th) + (r() - 0.5) * 2.6;
          const by = y - vv * H + 2.2 * Math.sin(th * 5.3) + (r() - 0.5) * 2.6;
          const face = 0.42 + 0.58 * Math.max(0, cz);
          if (cnt % 6 === 0) {
            bulb(o, bx, by, 19 * (0.9 + r() * 0.25), opt.jewels[(r() * opt.jewels.length) | 0], G.clamp(face + 0.25, 0, 1));
          } else {
            bulb(o, bx, by, 12 * (0.8 + r() * 0.4), r() < 0.8 ? 'gold' : 'warm', face * (0.55 + r() * 0.45));
          }
        }
        // 枝の奥にのぞく電球
        for (let i = 0; i < 520; i++) {
          const v2 = 0.02 + Math.pow(r(), 1.25) * 0.95, fx = (r() * 2 - 1);
          const hw = env(v2, fx < 0 ? -1 : 1) * 0.94;
          bulb(o, x + fx * hw, y - v2 * H + (r() - 0.5) * 4, 10.5 * (0.8 + r() * 0.4), 'gold', 0.22 + r() * 0.3);
        }
      } else {
        // ネットライト（枝や雪に隠れてまばらに見える）
        const sp = (opt.sp || 9.4) * ds;
        const dBase = (opt.d || 12.5) * ds;
        let rw = 0;
        for (let vv = 0.025; vv < 0.975; vv += (sp * 0.84) / H, rw++) {
          const hwm = env(vv, 0) * 0.98 + 2;
          const n = Math.floor((hwm * 2) / sp);
          for (let i = 0; i <= n; i++) {
            const bx = x - hwm + (i + (rw % 2) * 0.5) * sp + (r() - 0.5) * sp * 0.7;
            const side = bx < x ? -1 : 1;
            const hw = env(vv, side) * 0.98 + 2;
            const fx = (bx - x) / hw;
            if (Math.abs(fx) > 1) continue;
            const by = y - vv * H + (r() - 0.5) * sp * 0.8 + Math.abs(fx) * sp * 0.5;
            const patch = G.fbm(bx * 0.045 + sd, by * 0.045, sd, 2);
            if (patch < 0.36 && r() < 0.75) continue;
            let c = cols[0], d = dBase * (0.8 + r() * 0.45), b = (0.4 + r() * 0.6) * G.clamp(0.35 + patch * 1.3, 0.4, 1);
            if (cols.length > 1 && r() > 0.82) c = cols[1 + ((r() * (cols.length - 1)) | 0)];
            bulb(o, bx, by, d, c, b);
          }
        }
      }
      o.tint = G.COL[cols[0]];
      const I = opt.I || 4.5 + H * 0.014;
      addLight(x, y + 6, H * 0.07, o.tint, I * 0.85);
      addLight(x, y, H * 0.22, o.tint, I);
      addLight(x, y, H * 0.6, o.tint, I * 0.4);
      S.shadows.push({ x: x, y: y, w: W, h: H });
      return o;
    }

    // ---------- 白樺（幹巻きライト） ----------
    function birch(x, y, H, col, sd) {
      const r = G.rng(sd);
      const o = addObj({ kind: 'birch', x: x, y: y, H: H, W: H * 0.3, segs: [], marks: [] });
      const ds = G.clamp((y - HZ) / 165, 0.75, 2.2);
      function grow(px, py, ang, len, w, lvl) {
        const steps = Math.max(2, Math.ceil(len / (9 * ds)));
        const sl = len / steps;
        for (let i = 0; i < steps; i++) {
          ang += (r() - 0.5) * (lvl === 0 ? 0.1 : 0.3);
          if (lvl > 0) ang += (-Math.PI / 2 - ang) * 0.06; // 上へ向かう癖
          const nx = px + Math.cos(ang) * sl, ny = py + Math.sin(ang) * sl;
          const w1 = w * (lvl === 0 ? 0.955 : 0.9);
          o.segs.push({ x0: px, y0: py, x1: nx, y1: ny, w0: w, w1: w1, lvl: lvl });
          px = nx; py = ny; w = w1;
          const t = (i + 1) / steps;
          if (lvl < 3 && t > (lvl === 0 ? 0.3 : 0.2) && r() < (lvl === 0 ? 0.62 : 0.45)) {
            const side = r() < 0.5 ? -1 : 1;
            grow(px, py, ang + side * (0.45 + r() * 0.5), len * (1 - t * 0.5) * (0.42 + r() * 0.2), w * 0.62, lvl + 1);
          }
        }
        if (lvl < 3) {
          grow(px, py, ang - 0.3 - r() * 0.2, len * 0.3, w * 0.7, lvl + 1);
          grow(px, py, ang + 0.3 + r() * 0.2, len * 0.3, w * 0.7, lvl + 1);
        }
      }
      grow(x, y, -Math.PI / 2 + (r() - 0.5) * 0.12, H * 0.72, H * 0.036, 0);
      for (let i = 0; i < 14; i++) o.marks.push({ t: 0.04 + r() * 0.9, s: r() });
      // 幹・枝に巻いた電球
      const sp = 3.7 * ds;
      for (const s of o.segs) {
        if (s.lvl > 2) continue;
        const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
        const n = Math.max(1, Math.round(L / sp));
        const nx = -(s.y1 - s.y0) / L, ny = (s.x1 - s.x0) / L;
        for (let i = 0; i < n; i++) {
          const t = (i + r() * 0.6) / n;
          const off = (r() - 0.5) * (s.w0 + 1.2);
          bulb(o, s.x0 + (s.x1 - s.x0) * t + nx * off, s.y0 + (s.y1 - s.y0) * t + ny * off,
            (s.lvl === 0 ? 8.6 : 7.4) * ds * (0.8 + r() * 0.4), col, 0.36 + r() * 0.44);
        }
      }
      o.tint = G.COL[col];
      addLight(x, y, H * 0.35, o.tint, 3.4);
      return o;
    }

    // ---------- 低木（ネットライト） ----------
    function shrub(x, y, rx, ry, cols, sd) {
      const r = G.rng(sd);
      const o = addObj({ kind: 'shrub', x: x, y: y, H: ry, W: rx, lumps: [] });
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.08 + 0.84 * (i / 6));
        o.lumps.push({ x: x - Math.cos(a) * rx * 0.72, y: y - Math.sin(a) * ry * 0.62, r: rx * (0.3 + r() * 0.14) });
      }
      const Z = depthZ(y), bl = blurAt(Z);
      const ds = G.clamp((y - HZ) / 165, 0.8, 3);
      const sp = 6.4 * ds;
      for (let yy = -ry * 1.02; yy < 0; yy += sp * 0.8) {
        const hw = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry * 1.06)));
        for (let xx = -hw; xx <= hw; xx += sp) {
          const bx = x + xx + (r() - 0.5) * sp * 0.8, by = y + yy + (r() - 0.5) * sp * 0.7;
          const c = cols[(r() * cols.length) | 0];
          const b = { x: bx, y: by, d: 11.5 * ds * (0.8 + r() * 0.4), c: c, b: 0.55 + r() * 0.45, k: 0 };
          if (bl > 2.2) { b.k = 1; b.d = (bl + 2.5) * 2 * (0.9 + r() * 0.2); b.b = 0.5 + r() * 0.3; }
          o.bulbs.push(b);
        }
      }
      o.tint = G.COL[cols[0]];
      addLight(x, y, ry * 0.8, o.tint, 1.7);
      return o;
    }

    // ---------- サンタの家 ----------
    function house(cx, by) {
      const o = addObj({ kind: 'house', x: cx, y: by, W: 118, H: 216 });
      const r = G.rng(seed + 77);
      const wallTop = by - 98, peakY = wallTop - 118;
      o.g = { x0: cx - 118, x1: cx + 118, wallTop: wallTop, peakY: peakY, eaveL: [cx - 136, wallTop + 8], eaveR: [cx + 136, wallTop + 8],
        door: { x: cx - 18, w: 36, h: 60 }, win: [{ x: cx - 76, y: by - 62, w: 36, h: 40 }, { x: cx + 54, y: by - 62, w: 36, h: 40 }], attic: { x: cx, y: wallTop - 46, r: 12 } };
      const ds = 0.95;
      // 軒のライン（電球色）と、つららライト（白）
      for (let side = -1; side <= 1; side += 2) {
        const ex = cx + side * 136, ey = wallTop + 8;
        const L = Math.hypot(ex - cx, ey - peakY);
        const n = Math.round(L / 4.2);
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const px = cx + (ex - cx) * t, py = peakY + (ey - peakY) * t + 9;
          bulb(o, px, py, 11 * ds, 'warm', 0.75 + r() * 0.25);
          if (i % 2 === 0 && t > 0.06) {
            const len = 8 + r() * 22 * (0.5 + 0.5 * Math.sin(i * 1.7) * Math.sin(i * 1.7));
            for (let q = 3.4; q < len; q += 3.4) bulb(o, px + (r() - 0.5) * 0.6, py + q, 8.2 * ds, 'ice', 0.6 + r() * 0.4);
          }
        }
      }
      // ドアまわりのガーランド
      const d = o.g.door;
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        let px, py;
        if (t < 0.36) { px = d.x - 4; py = by - (t / 0.36) * (d.h - 10); }
        else if (t < 0.64) { const a = Math.PI * (1 - (t - 0.36) / 0.28); px = d.x + d.w / 2 + Math.cos(a) * (d.w / 2 + 4); py = by - d.h + 10 - Math.sin(a) * 16; }
        else { px = d.x + d.w + 4; py = by - (1 - (t - 0.64) / 0.36) * (d.h - 10); }
        bulb(o, px, py, 9.5, i % 3 === 0 ? 'red' : i % 3 === 1 ? 'green' : 'gold', 0.8);
      }
      // リース
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * G.TAU;
        bulb(o, d.x + d.w / 2 + Math.cos(a) * 7, by - d.h * 0.62 + Math.sin(a) * 7, 7.5, i % 3 === 0 ? 'red' : 'green', 0.8);
      }
      // 屋根裏の星
      bulb(o, o.g.attic.x, o.g.attic.y, 26, 'warm', 1);
      o.tint = G.COL.warm;
      for (const w of o.g.win) addLight(w.x + w.w / 2, by + 6, 34, G.COL.amber, 2.6);
      addLight(cx, by + 4, 90, G.COL.ice, 2.4);
      addLight(cx - 18, by + 8, 30, G.COL.warm, 2);
      S.shadows.push({ x: cx, y: by, w: 130, h: 200 });
      return o;
    }

    // ---------- ウッドランタンのトンネル ----------
    function tunnel() {
      const o = addObj({ kind: 'tunnel', x: 380, y: 800, W: 180, H: 200, arches: [], lanterns: [], beams: [] });
      const r = G.rng(seed + 123);
      const A0 = { X: 4.24, Z: 14.61 }, A1 = { X: 13.56, Z: 28.85 };
      const len = Math.hypot(A1.X - A0.X, A1.Z - A0.Z);
      const dX = (A1.X - A0.X) / len, dZ = (A1.Z - A0.Z) / len;
      const pX = dZ, pZ = -dX;
      const NA = 8, HW = 1.38, PH = 1.75, RISE = 1.2;
      function P(i, u, Y) { // i:アーチ番号(小数可) u:-1..1 横位置
        const t = i / (NA - 1);
        const X = A0.X + dX * len * t + pX * HW * u, Z = A0.Z + dZ * len * t + pZ * HW * u;
        return G.proj(X, Y, Z);
      }
      function archPt(i, phi) { return P(i, Math.cos(phi), PH + RISE * Math.sin(phi)); }
      for (let i = 0; i < NA; i++) {
        const pts = [];
        const b0 = P(i, 1, 0); pts.push([b0.x, b0.y]);
        for (let k = 0; k <= 16; k++) { const p = archPt(i, (Math.PI * k) / 16); pts.push([p.x, p.y]); }
        const b1 = P(i, -1, 0); pts.push([b1.x, b1.y]);
        const c = P(i, 0, 0);
        o.arches.push({ pts: pts, s: c.s, cx: c.x, cy: c.y });
        // 枠に沿った電球色の小さなライト
        const path = G.makePath(pts);
        const sp = 0.2 * c.s;
        for (let s = sp; s < path.len - sp * 0.5; s += sp) {
          const q = path.at(s);
          o.bulbs.push({ x: q[0] + (r() - 0.5) * 0.6, y: q[1] + (r() - 0.5) * 0.6, d: 0.2 * c.s, c: 'warm', b: 0.16 + r() * 0.24, k: 0, gy: c.y - q[1] });
        }
        // ランタン
        const spots = [[1, 0.62], [1, 1.32], [-1, 0.62], [-1, 1.32]];
        for (const sp2 of spots) {
          const p = P(i, sp2[0] * 0.93, sp2[1] + (r() - 0.5) * 0.12);
          o.lanterns.push({ x: p.x, y: p.y, s: p.s, i: i, ph: r(), g: P(i, sp2[0] * 0.93, 0).y });
        }
        for (const ph of [0.17, 0.36, 0.5, 0.64, 0.83]) {
          const a = Math.PI * ph;
          const p = P(i, Math.cos(a) * 0.93, PH + RISE * Math.sin(a) - 0.3 + (r() - 0.5) * 0.1);
          o.lanterns.push({ x: p.x, y: p.y, s: p.s, i: i, ph: r(), g: P(i, Math.cos(a) * 0.93, 0).y });
        }
        if (i < NA - 1) {
          const p = P(i + 0.5, 0, PH + RISE - 0.32);
          o.lanterns.push({ x: p.x, y: p.y, s: p.s, i: i + 0.5, ph: r(), g: P(i + 0.5, 0, 0).y });
          for (const ph of [0.2, 0.5, 0.8]) {
            const a = Math.PI * ph;
            const q0 = archPt(i, a), q1 = archPt(i + 1, a);
            o.beams.push({ x0: q0.x, y0: q0.y, x1: q1.x, y1: q1.y, s: (q0.s + q1.s) / 2 });
          }
        }
        const t = i / (NA - 1);
        S.lights.push({ X: A0.X + dX * len * t, Y: 1.7, Z: A0.Z + dZ * len * t, c: [1, 0.6, 0.22], I: 3.8 });
      }
      o.lanterns.sort((a, b) => a.s - b.s);
      for (const l of o.lanterns) {
        o.bulbs.push({ x: l.x, y: l.y, d: 1.5 * l.s, c: 'amber', b: 0.11, k: 2, gy: l.g - l.y });
        o.bulbs.push({ x: l.x, y: l.y, d: 0.5 * l.s, c: 'warm', b: 0.2, k: 2, gy: l.g - l.y });
      }
      o.tint = G.COL.amber;
      // 当たり判定用の外形
      const n0 = o.arches[0], n1 = o.arches[NA - 1];
      o.hitPoly = [[n0.cx - 105, n0.cy + 10], [n0.cx - 100, n0.cy - 210], [n1.cx - 30, n1.cy - 115], [n1.cx + 60, n1.cy - 110], [n1.cx + 62, n1.cy + 6], [n0.cx + 110, n0.cy + 10]];
      o.pathPts = [[n0.cx - 60, 1010], [n0.cx - 20, 930], [n0.cx, n0.cy], [n1.cx, n1.cy]];
      return o;
    }

    // ---------- トナカイのモチーフライト ----------
    const DEER = [[0.05, 0], [0.08, 0.3], [0, 0.52], [-0.05, 0.62], [0.02, 0.66], [0.25, 0.68], [0.5, 0.66], [0.62, 0.7], [0.72, 0.92], [0.74, 1.02], [0.7, 1.1], [0.78, 1.06], [0.84, 1.04], [1.0, 0.95], [0.97, 0.89], [0.84, 0.9], [0.8, 0.8], [0.74, 0.6], [0.7, 0.46], [0.7, 0.22], [0.72, 0], [0.66, 0], [0.64, 0.24], [0.62, 0.42], [0.4, 0.4], [0.2, 0.42], [0.17, 0.26], [0.14, 0], [0.05, 0]];
    const ANTLER = [
      [[0.77, 1.06], [0.73, 1.2], [0.66, 1.33], [0.6, 1.44]],
      [[0.73, 1.2], [0.83, 1.29]],
      [[0.66, 1.33], [0.76, 1.44]],
      [[0.6, 1.44], [0.66, 1.55]],
      [[0.8, 1.05], [0.82, 1.18], [0.88, 1.3], [0.9, 1.42]],
      [[0.82, 1.18], [0.92, 1.22]],
      [[0.88, 1.3], [0.98, 1.36]],
    ];
    function deer(x, y, size, dir, col, sd) {
      const r = G.rng(sd);
      const o = addObj({ kind: 'deer', x: x + dir * size * 0.5, y: y, W: size * 0.55, H: size * 1.5, lines: [] });
      const tf = (p) => [x + dir * p[0] * size, y - p[1] * size];
      const all = [DEER].concat(ANTLER);
      for (const ln of all) {
        const pts = G.spline(ln.map(tf), ln.length > 4 ? 4 : 3);
        o.lines.push(pts);
        const path = G.makePath(pts);
        const sp = Math.max(2.1, size * 0.026);
        for (let s = 0; s <= path.len; s += sp) {
          const q = path.at(s);
          bulb(o, q[0], q[1], size * 0.1 * (0.9 + r() * 0.2), col, 0.75 + r() * 0.25);
        }
      }
      const nose = tf([1.0, 0.94]);
      o.nose = { x: nose[0], y: nose[1], d: size * 0.34 };
      o.bulbs.push({ x: nose[0], y: nose[1], d: size * 0.3, c: 'red', b: 1, k: 0 });
      o.tint = G.COL[col];
      addLight(o.x, y, size * 0.6, o.tint, 1.6);
      return o;
    }

    // ================= 配置 =================
    const JW = ['red', 'green', 'blue', 'pink', 'purple', 'cyan'];
    // メインツリー
    const main = conifer(0, 725, 590, 178, ['gold', 'warm'], seed + 1, { main: true, jewels: JW, I: 15 });
    S.main = main;
    S.star = { x: 0, y: 725 - 590 - 12, r: 25 };
    main.bulbs.push({ x: S.star.x, y: S.star.y, d: 78, c: 'warm', b: 0.85, k: 3 });
    S.lights.push({ X: 0, Y: 13, Z: 27, c: [1, 0.8, 0.52], I: 5 });

    // 左の木々（メインツリーの左わきは並木道の入口、左奥は虹のトンネルへの通り道としてあけてある）
    conifer(-360, 690, 292, 90, ['blue', 'ice'], seed + 2);
    conifer(-462, 712, 366, 112, ['green', 'ice'], seed + 3);
    conifer(-615, 733, 300, 92, ['pink', 'ice'], seed + 4);
    conifer(-985, 702, 340, 104, ['purple', 'ice'], seed + 6);
    birch(-566, 764, 348, 'ice', seed + 12);
    birch(-905, 800, 420, 'warm', seed + 13);
    // 右の木々
    conifer(700, 702, 352, 108, ['green', 'ice'], seed + 8);
    conifer(868, 744, 452, 138, ['blue', 'ice'], seed + 9);
    conifer(1010, 706, 330, 100, ['purple', 'ice'], seed + 10);
    birch(646, 766, 320, 'warm', seed + 14);
    birch(980, 812, 430, 'ice', seed + 15);
    // サンタの家とトンネル
    S.house = house(500, 705);
    S.tunnel = tunnel();
    S.tunnel.y = 800;
    // 低木
    shrub(-118, 762, 40, 26, ['pink', 'warm'], seed + 21);
    shrub(128, 766, 36, 23, ['cyan', 'ice'], seed + 22);
    shrub(-236, 752, 32, 21, ['gold', 'warm'], seed + 23);
    shrub(-700, 800, 60, 38, ['purple', 'pink'], seed + 24);
    shrub(600, 800, 52, 34, ['gold', 'red'], seed + 25);
    shrub(780, 850, 72, 46, ['pink', 'ice'], seed + 26);
    shrub(618, 1012, 150, 86, ['blue', 'cyan', 'ice'], seed + 27);
    shrub(-880, 930, 110, 66, ['green', 'gold'], seed + 28);
    shrub(960, 960, 130, 80, ['purple', 'pink'], seed + 29);
    // トナカイの親子
    S.deer = deer(-22, 872, 96, 1, 'warm', seed + 31);
    S.fawn = deer(190, 884, 56, -1, 'ice', seed + 32);

    // ---------- 頭上のストリングライト（メインツリーの頂から放射） ----------
    const T = { X: 0, Y: 15.75, Z: 27 };
    const anchors = [
      [-13, 7.8, 22], [13.5, 7.4, 24], [-9, 8.6, 12], [9.5, 8.6, 12],
      [-5.6, 9.6, 7], [5.6, 9.6, 7], [-2.1, 10, 5], [2.3, 10, 5],
      [-21, 7, 31], [22, 7, 31],
    ];
    const cr = G.rng(seed + 300);
    const canopyObj = addObj({ kind: 'canopy', x: 0, y: 0, W: 0, H: 0, strings: [], wstrings: [], wb: [], deep: true });
    for (const a of anchors) {
      const L = Math.hypot(a[0] - T.X, a[1] - T.Y, a[2] - T.Z);
      const sag = L * 0.085;
      const n = Math.round(L / 0.36);
      const line = [], wline = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const X = G.lerp(T.X, a[0], t), Y = G.lerp(T.Y, a[1], t) - sag * 4 * t * (1 - t), Z = G.lerp(T.Z, a[2], t);
        const p = G.proj(X, Y, Z);
        line.push([p.x, p.y, p.s]);
        wline.push([X, Y, Z]);
        if (i === 0) continue;
        const dm = 0.33 * (0.85 + cr() * 0.3), warm = cr() < 0.82, bb = 0.7 + cr() * 0.3;
        canopyObj.wb.push({ X: X, Y: Y, Z: Z, dm: dm, c: warm ? 'warm' : 'gold', b: bb });
        if (p.y < -160 || p.y > 1100 || Math.abs(p.x) > 1250) continue;
        const bl = blurAt(Z);
        const b = { x: p.x, y: p.y, d: dm * p.s, c: warm ? 'warm' : 'gold', b: bb, k: 0 };
        if (bl > 2.2) { b.k = 1; b.d = (bl + 0.06 * p.s) * 2; b.b = G.clamp(2.6 / bl, 0.28, 0.85); }
        canopyObj.bulbs.push(b);
      }
      canopyObj.strings.push(line);
      canopyObj.wstrings.push(wline);
      S.lights.push({ X: G.lerp(T.X, a[0], 0.5), Y: G.lerp(T.Y, a[1], 0.5) - sag, Z: G.lerp(T.Z, a[2], 0.5), c: [1, 0.84, 0.62], I: 0.9 });
    }
    S.canopy = canopyObj;
    canopyObj.lb = canopyObj.bulbs; canopyObj.ax = 0; canopyObj.ay = 0;

    // ---------- 電気のケーブル ----------
    S.jbox = { x: -92, y: 756 };
    S.cable = G.makePath(G.spline([[-250, 946], [-196, 974], [-140, 950], [-104, 904], [-160, 850], [-206, 806], [-150, 772], [-92, 754]], 14));
    S.branches = [];
    for (const o of S.objs) {
      if (o.kind === 'canopy' || o.kind === 'shrub') continue;
      let tx = o.x, ty = o.y;
      if (o.kind === 'tunnel') { tx = o.arches[0].cx - 70; ty = o.arches[0].cy - 4; }
      if (o.kind === 'house') { tx = o.x - 110; ty = o.y + 2; }
      if (o.main) { tx = -30; ty = 730; }
      const J = S.jbox, pts = [];
      const mx = (J.x + tx) / 2, my = Math.max(J.y, ty) + 10 + Math.abs(tx - J.x) * 0.035;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, u = 1 - t;
        pts.push([u * u * J.x + 2 * u * t * mx + t * t * tx, u * u * J.y + 2 * u * t * my + t * t * ty]);
      }
      S.branches.push(G.makePath(pts));
    }

    // ---------- 世界座標（看板として奥行きの中に立てるための情報） ----------
    for (const o of S.objs) {
      if (o.kind === 'canopy') continue;
      let ax = o.x, ay = o.y;
      if (o.kind === 'tunnel') { const a = o.arches[4]; ax = a.cx; ay = a.cy; }
      o.ax = ax; o.ay = ay;
      o.Z = (G.F * G.EYE) / (ay - HZ); o.X = (ax * o.Z) / G.F; o.u = G.F / o.Z;
      o.lb = o.bulbs; o.Wl = o.W; o.Hl = o.H; o.kA = 1;
    }
    // 地面の影（世界座標 m）
    S.shadows = S.shadows.map((s) => { const Z = (G.F * G.EYE) / (s.y - HZ); return { X: (s.x * Z) / G.F, Z: Z, w: (s.w * Z) / G.F, h: (s.h * Z) / G.F }; });

    // ---------- 第二幕の舞台装置（並木道・城・光のトンネル・雪の結晶・街灯） ----------
    S.props = G.buildProps(seed);
    for (const p of S.props) {
      const s = G.F / p.Z, k = s / p.u;
      p.x = (G.F * p.X) / p.Z; p.y = HZ + (G.F * G.EYE) / p.Z; p.kA = k;
      p.bulbs = p.lb.map((b) => ({ x: p.x + k * (b.x - p.ax), y: p.y + k * (b.y - p.ay), d: b.d * k, c: b.c, b: b.b, k: b.k }));
      p.Wl = p.W; p.Hl = p.H; p.W = p.Wl * k; p.H = p.Hl * k;
      // メインツリーの陰に隠れていて、最初の広場からは見えないもの
      p.deep = p.kind === 'castle' || p.kind === 'arch' || p.kind === 'flake' || p.kind === 'lamp' || (p.kind === 'keyaki' && p.Z > 62);
      addObj(p);
      for (const l of p.lights) S.lights.push(l);
      if (p.shadow) S.shadows.push({ X: p.X, Z: p.Z, w: p.shadow.rx, h: p.Hl / p.u, prop: true });
    }
    S.castle = S.props.find((p) => p.kind === 'castle');
    S.flake = S.props.find((p) => p.kind === 'flake');
    S.avenue = S.props.filter((p) => p.kind === 'keyaki');
    S.lamps = S.props.filter((p) => p.kind === 'lamp');
    S.arches1 = S.props.filter((p) => p.kind === 'arch' && p.style === 'white');
    S.arches2 = S.props.filter((p) => p.kind === 'arch' && p.style === 'rainbow');
    // 足もとの光のライン（並木道のふち）
    S.ropes = G.buildRopes();
    const rope = addObj({ kind: 'rope', x: 0, y: 600, W: 0, H: 0, deep: true, ax: 0, ay: 0, X: 0, Z: 60, u: 1 });
    for (const line of S.ropes) {
      for (let i = 0; i < line.length; i++) {
        const q = line[i], p = G.proj(q.X, q.Y, q.Z);
        q.b = 0.7 + 0.3 * Math.sin(i * 2.1);
        rope.bulbs.push({ x: p.x, y: p.y, d: Math.max(2.2, 0.26 * p.s), c: i % 4 === 0 ? 'warm' : 'gold', b: q.b, k: 0 });
      }
    }
    rope.lb = rope.bulbs;
    S.rope = rope;
    // 雪の小道（世界座標の線分と半幅 m）
    S.paths = [];
    const tp = S.tunnel.pathPts.concat([[S.house.x, S.house.y]]).map((q) => { const Z = (G.F * G.EYE) / Math.max(4, q[1] - HZ); return [(q[0] * Z) / G.F, Z]; });
    for (let i = 0; i < tp.length - 1; i++) S.paths.push({ a: tp[i], b: tp[i + 1], w: 1.3 });
    S.paths.push({ a: [0, 31.5], b: [0, 103], w: 4.6 });
    S.paths.push({ a: [-24, 36], b: [-24, 96], w: 2.5 });
    S.paths.push({ a: [-6, 103], b: [6, 103], w: 3.2 });

    // 局所座標の外枠（看板の大きさ）
    for (const o of S.objs) {
      if (o.kind === 'canopy' || o.kind === 'rope') continue;
      o.bb = localBox(o);
    }

    // 描画順（奥→手前）
    S.order = S.objs.filter((o) => o.kind !== 'canopy').sort((a, b) => a.y - b.y);
    // 最初の広場でさわれるもの
    S.touch = S.order.filter((o) => !o.deep && o.kind !== 'lamp' && o.bulbs.length);

    // 音階（左から右へ）
    const byX = S.objs.filter((o) => o.kind !== 'canopy').slice().sort((a, b) => a.x - b.x);
    byX.forEach((o, i) => { o.note = i; });

    // きらめき候補（広場から見えるものだけ）
    const tr = G.rng(seed + 900);
    S.twinklers = [];
    for (const o of S.objs) {
      if (o.deep && o.kind !== 'canopy') continue;
      for (const b of o.bulbs) {
        if (b.k !== 0) continue;
        if (tr() < 0.3) S.twinklers.push(b);
      }
    }
    return S;
  };
})();
