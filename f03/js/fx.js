/* fx.js — 動くもの: 降る雪 / きらめき / 電気のパルス / 花火 / タッチの反応 */
(function () {
  'use strict';
  const G = window.G;
  const HZ = G.HZ, TAU = G.TAU;
  const R = Math.random;

  const fx = (G.fx = {
    flakes: [], twinkles: [], glints: [], shells: [], sparks: [], waves: [], puffs: [], rings: [], starTw: [], meteors: [],
    wind: 0, snowMove: { fwd: 0, vy: 0 },
  });

  // ---------- 降る雪 ----------
  fx.initSnow = function (v) {
    fx.flakes.length = 0;
    const n = Math.round(90 + v.VW * 0.03);
    for (let i = 0; i < n; i++) {
      fx.flakes.push({ x: v.x0 - 60 + R() * (v.VW + 120), y: R() * 1040 - 20, z: Math.pow(R(), 1.6), ph: R() * TAU });
    }
  };
  fx.drawSnow = function (ctx, v, dt, t, lit) {
    fx.wind = Math.sin(t * 0.13) * 9 + Math.sin(t * 0.31 + 1) * 5;
    const spr = G.soft('white');
    for (let i = 0; i < fx.flakes.length; i++) {
      const f = fx.flakes[i];
      f.y += (24 + 70 * f.z) * dt;
      f.x += (fx.wind * (0.4 + f.z) + Math.sin(f.ph + t * (0.7 + f.z)) * 9) * dt;
      // 視点が動くあいだ: 前進なら消失点から外へ流れ、見上げ/見下ろしなら上下に流れる
      const mv = fx.snowMove;
      if (mv.fwd) {
        const k = mv.fwd * (0.012 + 0.05 * f.z) * dt;
        f.x += f.x * k; f.y += (f.y - HZ) * k;
        if (mv.fwd > 0 && (f.y < -26 || f.y > 1030 || f.x < v.x0 - 70 || f.x > v.x1 + 70)) { f.x = (R() - 0.5) * v.VW * 0.7; f.y = HZ - 300 + R() * 560; }
        if (mv.fwd < 0 && Math.abs(f.x) < 60 && Math.abs(f.y - HZ) < 50) { f.y = R() < 0.5 ? -20 : 1025; f.x = v.x0 + R() * v.VW; }
      }
      if (mv.vy) { f.y += mv.vy * (0.4 + 0.8 * f.z) * dt; if (f.y < -26) { f.y = 1025; f.x = v.x0 - 60 + R() * (v.VW + 120); } }
      if (f.y > 1030) { f.y = -24; f.x = v.x0 - 60 + R() * (v.VW + 120); }
      if (f.x > v.x1 + 70) f.x -= v.VW + 130; else if (f.x < v.x0 - 70) f.x += v.VW + 130;
      const sz = 2.2 + f.z * f.z * 9;
      ctx.globalAlpha = (0.2 + 0.4 * f.z) * (0.42 + 0.58 * lit) * (f.z > 0.8 ? 0.6 : 1);
      ctx.drawImage(spr, f.x - sz, f.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
  };

  // ---------- 電球のきらめき ----------
  fx.twinkle = function (b, peak, dur, spike) {
    if (fx.twinkles.length > 420) return;
    fx.twinkles.push({ b: b, t: 0, dur: dur, peak: peak, spike: spike });
  };
  fx.drawTwinkles = function (ctx, dt, level) {
    const a = fx.twinkles;
    for (let i = a.length - 1; i >= 0; i--) {
      const w = a[i];
      w.t += dt;
      if (w.t >= w.dur) { a[i] = a[a.length - 1]; a.pop(); continue; }
      const e = Math.pow(Math.sin((Math.PI * w.t) / w.dur), 1.5) * level;
      const b = w.b, D = b.d * (1.5 + 1.7 * e);
      ctx.globalAlpha = Math.min(1, e * w.peak);
      ctx.drawImage(G.glow(b.c), b.x - D / 2, b.y - D / 2, D, D);
      if (w.spike) {
        const D2 = b.d * (2.6 + 4.2 * e);
        ctx.globalAlpha = Math.min(1, e * w.peak * 0.9);
        ctx.drawImage(G.spike(b.c), b.x - D2 / 2, b.y - D2 / 2, D2, D2);
      }
    }
    ctx.globalAlpha = 1;
  };

  // ---------- 雪面のきらめき ----------
  function glintSprite(c) {
    if (c[0] > c[2] + 36) return G.spike(c[1] > 190 ? 'warm' : 'pink');
    if (c[2] > c[0] + 36) return G.spike(c[1] > 200 ? 'cyan' : 'blue');
    if (c[1] > c[0] + 30) return G.spike('green');
    return G.spike('white');
  }
  fx.glint = function (g, dur, k) {
    if (fx.glints.length > 160) return;
    fx.glints.push({ g: g, t: 0, dur: dur, k: k || 1, spr: glintSprite(g.c) });
  };
  fx.drawGlints = function (ctx, dt, level) {
    const a = fx.glints;
    for (let i = a.length - 1; i >= 0; i--) {
      const w = a[i];
      w.t += dt;
      if (w.t >= w.dur) { a[i] = a[a.length - 1]; a.pop(); continue; }
      const e = Math.sin((Math.PI * w.t) / w.dur) * level;
      const D = (7 + 18 * w.g.s) * (0.5 + 0.8 * e) * w.k;
      ctx.globalAlpha = Math.min(1, e * (0.45 + 0.55 * w.g.e));
      ctx.drawImage(w.spr, w.g.x - D / 2, w.g.y - D / 2, D, D);
    }
    ctx.globalAlpha = 1;
  };

  // ---------- 電気のパルス ----------
  const kd = (y) => G.clamp((y - HZ) / 300, 0.35, 1.6);
  fx.drawPulse = function (ctx, path, s, tail, a) {
    if (s <= 0 || a <= 0) return;
    const N = 12;
    for (let i = N; i >= 0; i--) {
      const ss = s - (tail * i) / N;
      if (ss < 0 || ss > path.len) continue;
      const p = path.at(ss), k = kd(p[1]);
      const f = 1 - i / (N + 1);
      const D = (20 + 30 * f) * k;
      ctx.globalAlpha = a * f * f;
      ctx.drawImage(G.glow('spark'), p[0] - D / 2, p[1] - D / 2, D, D);
    }
    const hs = Math.min(s, path.len), h = path.at(hs), k = kd(h[1]);
    ctx.globalAlpha = a * 0.5;
    ctx.drawImage(G.soft('spark'), h[0] - 80 * k, h[1] - 44 * k, 160 * k, 88 * k);
    ctx.globalAlpha = a;
    const D2 = 90 * k;
    ctx.drawImage(G.spike('spark'), h[0] - D2 / 2, h[1] - D2 / 2, D2, D2);
    ctx.globalAlpha = 1;
  };
  fx.spark = function (x, y, n, sp) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, v = sp * (0.3 + R() * 0.7);
      fx.sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - sp * 0.35, t: 0, life: 0.25 + R() * 0.4 });
    }
  };
  fx.drawSparks = function (ctx, dt) {
    const a = fx.sparks;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.t += dt;
      if (p.t >= p.life) { a[i] = a[a.length - 1]; a.pop(); continue; }
      p.vy += 160 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const D = 9 * kd(p.y);
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.drawImage(G.glow('spark'), p.x - D / 2, p.y - D / 2, D, D);
    }
    ctx.globalAlpha = 1;
  };
  // 通電中: ケーブルを流れつづける小さな光
  fx.drawFlow = function (ctx, S, t, a) {
    if (a <= 0) return;
    const spr = G.glow('spark');
    const c = S.cable, gap = 62, off = (t * 150) % gap;
    for (let s = off; s < c.len; s += gap) {
      const p = c.at(s), D = 15 * kd(p[1]);
      ctx.globalAlpha = a * 0.62;
      ctx.drawImage(spr, p[0] - D / 2, p[1] - D / 2, D, D);
    }
    for (let i = 0; i < S.branches.length; i++) {
      const b = S.branches[i], g2 = Math.max(70, b.len / 3), o2 = (t * 120 + i * 23) % g2;
      for (let s = o2; s < b.len; s += g2) {
        const p = b.at(s), D = 9 * kd(p[1]);
        ctx.globalAlpha = a * 0.42;
        ctx.drawImage(spr, p[0] - D / 2, p[1] - D / 2, D, D);
      }
    }
    ctx.globalAlpha = 1;
  };

  // ---------- 木をさわったときの光の波 ----------
  fx.waveCap = 6;
  fx.wave = function (o, x, y) {
    while (fx.waves.length >= fx.waveCap) fx.waves.shift();
    let far = 0;
    for (let i = 0; i < o.bulbs.length; i += 7) far = Math.max(far, Math.hypot(o.bulbs[i].x - x, o.bulbs[i].y - y));
    fx.waves.push({ o: o, x: x, y: y, t: 0, dur: far / 560 + 0.42, step: o.bulbs.length > 1300 ? 3 : o.bulbs.length > 600 ? 2 : 1 });
  };
  fx.drawWaves = function (ctx, dt) {
    const a = fx.waves;
    for (let i = a.length - 1; i >= 0; i--) {
      const w = a[i];
      w.t += dt;
      if (w.t >= w.dur) { a.splice(i, 1); continue; }
      const front = w.t * 560, bl = w.o.bulbs, wd = 52;
      const off = (w.t * 60) | 0;
      for (let j = off % w.step; j < bl.length; j += w.step) {
        const b = bl[j];
        if (b.k === 3) continue;
        const d = Math.hypot(b.x - w.x, b.y - w.y) - front;
        if (d > wd * 1.6 || d < -wd * 2.2) continue;
        const e = Math.exp(-(d * d) / (wd * wd * (d < 0 ? 1.6 : 0.5)));
        if (e < 0.05) continue;
        if (b.k === 1) { // 玉ボケはふくらんで明るく
          const D = b.d * (1 + 0.25 * e);
          ctx.globalAlpha = Math.min(1, e * 0.7);
          ctx.drawImage(G.bokeh(b.c), b.x - D / 2, b.y - D / 2, D, D);
          continue;
        }
        const D = b.d * (1.4 + 1.5 * e) * (b.k === 2 ? 0.8 : 1);
        ctx.globalAlpha = Math.min(1, e * (b.k === 2 ? 0.5 : 1));
        ctx.drawImage(b.k === 2 ? G.soft(b.c) : G.glow(b.c), b.x - D / 2, b.y - D / 2, D, D);
      }
    }
    ctx.globalAlpha = 1;
  };

  // ---------- タッチの反応 ----------
  fx.ring = function (x, y, col, size) { fx.rings.push({ x: x, y: y, t: 0, c: col || 'white', s: size || 1 }); };
  fx.drawRings = function (ctx, dt) {
    const a = fx.rings;
    for (let i = a.length - 1; i >= 0; i--) {
      const r = a[i];
      r.t += dt;
      if (r.t > 0.7) { a.splice(i, 1); continue; }
      const k = r.t / 0.7, rad = (14 + 70 * G.easeOut(k)) * r.s;
      ctx.strokeStyle = G.rgb(G.COL[r.c], (0.5 * (1 - k)).toFixed(3));
      ctx.lineWidth = 3.5 * (1 - k) + 0.6;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
    }
  };
  fx.puff = function (x, y, n, col, sp) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * R();
      fx.puffs.push({ x: x + (R() - 0.5) * 16, y: y, vx: Math.cos(a) * (20 + R() * 40) * (sp || 1), vy: Math.sin(a) * (30 + R() * 50) * (sp || 1), t: 0, life: 0.6 + R() * 0.5, c: col || 'white', s: 8 + R() * 14 });
    }
  };
  fx.drawPuffs = function (ctx, dt, bright) {
    const a = fx.puffs;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.t += dt;
      if (p.t >= p.life) { a[i] = a[a.length - 1]; a.pop(); continue; }
      p.vy += 90 * dt; p.vx *= 1 - 1.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = p.t / p.life, sz = p.s * (1 + 1.6 * k);
      ctx.globalAlpha = (1 - k) * (0.16 + 0.3 * bright);
      ctx.drawImage(G.soft(p.c), p.x - sz, p.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
  };

  // ---------- 星のまたたき・流れ星（消灯中） ----------
  fx.starFlash = function (x, y, big) { fx.starTw.push({ x: x, y: y, t: 0, dur: big ? 0.9 : 0.6 + R() * 0.8, s: big ? 2.2 : 0.5 + R() * 0.7 }); };
  fx.meteor = function (v) {
    const x = v.x0 + (0.15 + 0.7 * R()) * v.VW, y = 40 + R() * 200, dir = R() < 0.5 ? -1 : 1;
    fx.meteors.push({ x: x, y: y, vx: dir * (520 + R() * 260), vy: 170 + R() * 120, t: 0, life: 0.55 + R() * 0.3 });
  };
  fx.drawSky = function (ctx, dt, a) {
    let arr = fx.starTw;
    for (let i = arr.length - 1; i >= 0; i--) {
      const s = arr[i];
      s.t += dt;
      if (s.t >= s.dur) { arr.splice(i, 1); continue; }
      const e = Math.sin((Math.PI * s.t) / s.dur), D = 26 * s.s * (0.6 + 0.6 * e);
      ctx.globalAlpha = e * a * 0.85;
      ctx.drawImage(G.spike('ice'), s.x - D / 2, s.y - D / 2, D, D);
    }
    arr = fx.meteors;
    for (let i = arr.length - 1; i >= 0; i--) {
      const m = arr[i];
      m.t += dt;
      if (m.t >= m.life) { arr.splice(i, 1); continue; }
      m.x += m.vx * dt; m.y += m.vy * dt;
      const k = m.t / m.life, e = Math.sin(Math.PI * k) * a;
      const tx = m.x - m.vx * 0.12, ty = m.y - m.vy * 0.12;
      const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
      g.addColorStop(0, 'rgba(235,242,255,' + (0.9 * e).toFixed(3) + ')'); g.addColorStop(1, 'rgba(160,190,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.globalAlpha = e;
      ctx.drawImage(G.glow('ice'), m.x - 9, m.y - 9, 18, 18);
    }
    ctx.globalAlpha = 1;
  };

  // ---------- 花火 ----------
  const FW_COL = [['gold', 'warm'], ['pink', 'white'], ['cyan', 'blue'], ['green', 'gold'], ['purple', 'pink'], ['red', 'gold'], ['ice', 'cyan']];
  let fwCount = 0;
  fx.firework = function (tx, ty, type) {
    if (fx.shells.length >= 5) return false;
    const pal = FW_COL[(Math.random() * FW_COL.length) | 0];
    if (type === undefined) {
      const q = fwCount++ % 6;
      type = q === 2 ? 3 : q === 4 ? 2 : q === 5 ? 4 : R() < 0.5 ? 0 : 1;
    }
    fx.shells.push({ x0: tx + (R() - 0.5) * 70, y0: 606, tx: tx, ty: ty, t: 0, T: 0.85 + R() * 0.25, pal: pal, type: type, parts: null, age: 0, wob: R() * 6 });
    return true;
  };
  function burst(s) {
    const P = (s.parts = []);
    const sp = 330 + R() * 90;
    const add = (dx, dy, v, c, life, extra) => P.push(Object.assign({ x: s.tx, y: s.ty, vx: dx * v, vy: dy * v, life: life, c: c }, extra || {}));
    if (s.type === 3 || s.type === 4) {
      // 型物（ハート / 星）
      const n = 46;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        let hx, hy;
        if (s.type === 3) { hx = 16 * Math.pow(Math.sin(a), 3) / 17; hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17; }
        else { const seg = (a / TAU) * 5, f = Math.abs((seg % 1) - 0.5) * 2, rr = 0.48 + 0.52 * f; const aa = a - Math.PI / 2; hx = Math.cos(aa) * rr; hy = Math.sin(aa) * rr; }
        add(hx, hy, sp * 0.9, s.type === 3 ? 'pink' : 'gold', 2.1 + R() * 0.2, { drag: 2.3, grav: 14 });
      }
      for (let i = 0; i < 16; i++) { const a = R() * TAU, m = Math.sqrt(R()) * 0.35; add(Math.cos(a) * m, Math.sin(a) * m, sp, 'white', 1.2 + R() * 0.4, { drag: 2.3, grav: 14 }); }
    } else {
      const n = s.type === 2 ? 80 : 96;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, z = R() * 2 - 1, m = Math.sqrt(1 - z * z * 0.92);
        if (s.type === 2) add(Math.cos(a) * m, Math.sin(a) * m, sp * (0.75 + R() * 0.2), 'gold', 2.5 + R() * 0.7, { drag: 1.7, grav: 58 });
        else {
          const inner = s.type === 1 && i % 3 === 0;
          add(Math.cos(a) * m, Math.sin(a) * m, sp * (inner ? 0.52 : 0.94 + R() * 0.12), inner ? s.pal[1] : s.pal[0], 1.5 + R() * 0.6, { drag: 2.0, grav: 30 });
        }
      }
    }
    for (const p of P) p.t = 0;
  }
  fx.fwFade = 1;
  const strokeCache = {};
  function strokeCols(name) { // 文字列生成を毎フレームしないよう、不透明度17段階ぶんを用意
    let a = strokeCache[name];
    if (!a) {
      const c = G.COL[name];
      a = strokeCache[name] = [];
      for (let i = 0; i <= 16; i++) a.push('rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (i / 16).toFixed(3) + ')');
    }
    return a;
  }
  fx.drawFireworks = function (ctx, dt, onBurst) {
    const a = fx.shells, F = fx.fwFade;
    ctx.lineCap = 'round';
    for (let i = a.length - 1; i >= 0; i--) {
      const s = a[i];
      s.t += dt;
      if (!s.parts) {
        const k = s.t / s.T;
        if (k >= 1) { burst(s); if (onBurst) onBurst(s); continue; }
        for (let j = 0; j < 7; j++) {
          const kk = Math.max(0, k - j * 0.02), ee = 1 - Math.pow(1 - kk, 2.2);
          const D = 15 - j * 1.6;
          ctx.globalAlpha = (1 - j / 7) * 0.8 * (1 - k * 0.4) * F;
          ctx.drawImage(G.glow('gold'), G.lerp(s.x0, s.tx, ee) + Math.sin(kk * 30 + s.wob) * 2 - D / 2, G.lerp(s.y0, s.ty, ee) - D / 2, D, D);
        }
        continue;
      }
      s.age += dt;
      let alive = 0;
      // 開いた瞬間の明るさ
      if (s.age < 0.8) {
        const f = Math.pow(1 - s.age / 0.8, 2) * F;
        const c0 = s.type === 3 ? 'pink' : s.pal[0];
        ctx.globalAlpha = 0.5 * f;
        ctx.drawImage(G.soft(c0), s.tx - 280, s.ty - 280, 560, 560);
        ctx.globalAlpha = 0.7 * f;
        ctx.drawImage(G.glow('white'), s.tx - 60, s.ty - 60, 120, 120);
      }
      const tl = s.type === 2 ? 0.15 : 0.07;
      for (let j = 0; j < s.parts.length; j++) {
        const p = s.parts[j];
        p.t += dt;
        if (p.t >= p.life) continue;
        alive++;
        const dr = Math.exp(-p.drag * dt);
        p.vx *= dr; p.vy = p.vy * dr + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const k = p.t / p.life;
        let al = Math.pow(1 - k, 1.1) * F;
        if (k > 0.5) al *= 0.5 + 0.5 * Math.sin(p.t * 36 + j * 2.1);
        if (al < 0.02) continue;
        const cs = strokeCols(p.c);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = cs[Math.min(16, (al * 6.4) | 0)];
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(p.x - p.vx * tl * 2.4, p.y - p.vy * tl * 2.4); ctx.lineTo(p.x, p.y); ctx.stroke();
        ctx.strokeStyle = cs[Math.min(16, (al * 16) | 0)];
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(p.x - p.vx * tl, p.y - p.vy * tl); ctx.lineTo(p.x, p.y); ctx.stroke();
        ctx.globalAlpha = Math.min(1, al * 1.15);
        ctx.drawImage(G.soft(p.c), p.x - 4.5, p.y - 4.5, 9, 9);
        ctx.drawImage(G.glow(p.c), p.x - 15, p.y - 15, 30, 30);
      }
      if (!alive) a.splice(i, 1);
    }
    ctx.globalAlpha = 1;
  };
  // 花火の照り返し（前景の上から薄く重ねる）
  fx.drawFireworkGlow = function (ctx, v) {
    for (const s of fx.shells) {
      if (!s.parts || s.age > 0.9) continue;
      const f = Math.pow(1 - s.age / 0.9, 1.6) * fx.fwFade;
      const c0 = s.type === 3 ? 'pink' : s.pal[0];
      ctx.globalAlpha = 0.15 * f;
      ctx.drawImage(G.soft(c0), s.tx - 620, 640, 1240, 520);
    }
    ctx.globalAlpha = 1;
  };
  // 花火が重なりうる範囲（前景を重ね直す矩形）
  fx.fireworkBox = function () {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9;
    for (const s of fx.shells) {
      x0 = Math.min(x0, Math.min(s.tx, s.x0) - 340); x1 = Math.max(x1, Math.max(s.tx, s.x0) + 340);
      y0 = Math.min(y0, s.ty - 340);
    }
    return { x0: x0, x1: x1, y0: y0, y1: 1010 };
  };

  // ---------- 煙突のけむり ----------
  fx.smoke = [];
  let smokeAcc = 0;
  fx.drawSmoke = function (ctx, dt, x, y, lit) {
    smokeAcc += dt;
    if (smokeAcc > 0.42) { smokeAcc = 0; fx.smoke.push({ x: x + (R() - 0.5) * 6, y: y, vx: 3 + R() * 5, t: 0, life: 4 + R() * 1.5, s: 7 + R() * 4 }); }
    const a = fx.smoke, spr = lit > 0.5 ? G.soft('warm') : G.soft('ice');
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.t += dt;
      if (p.t >= p.life) { a.splice(i, 1); continue; }
      const k = p.t / p.life;
      p.x += (p.vx + fx.wind * 0.9 * k) * dt; p.y -= (20 - 9 * k) * dt;
      const sz = p.s * (1 + 3.4 * k);
      ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, k * 1.15)) * (0.07 + 0.09 * lit) * (1 - k * 0.5);
      ctx.drawImage(spr, p.x - sz, p.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
  };
})();
