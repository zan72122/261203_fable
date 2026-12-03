/* はねばし — 手前の操作盤（機械の箱と大きなボタン）、おてほんの手、ごほうびの浮き輪、いろいろな粒（ハート・花火・湯気・かもめ） */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, lerp = HB.lerp, clamp = HB.clamp, MAT = HB.MAT, cam = HB.cam;
  const UI = HB.ui = { bx: 0, by: 0, R: 84 };
  const tone = (P, c, k) => mix(P.shade(c, k), HB.scl(c, 0.86), 0.62 * P.lights);

  UI.layout = function () {
    const v = HB.view; UI.bx = v.x1 - 162; UI.by = v.y1 - 152;
    UI.slotY = v.y0 + 46;
  };
  UI.inButton = function (x, y) {
    const dx = x - UI.bx, dy = y - UI.by;
    return dx * dx + dy * dy < 152 * 152 || (Math.abs(dx) < 140 && y > UI.by - 194);
  };

  /* ---------- 操作盤（静的レイヤー）---------- */
  UI.buildConsole = function (P, boxOnly) {
    const v = HB.view, cx = UI.bx, cy = UI.by, L = HB.layer(cx - 300, cy - 210, v.x1 + 2, v.y1 + 2), ctx = L.ctx;
    const k = lerp(0.85, 0.45, P.back), y1 = v.y1 + 2, x1 = v.x1 + 2;
    let g;
    if (!boxOnly) {
    /* 手前の岸壁の角（石） */
    const top = y1 - 66, lip = y1 - 44;
    ctx.fillStyle = css(tone(P, hex('#c9c2b2'), k)); HB.poly(ctx, [[cx - 232, lip], [cx - 196, top], [x1, top], [x1, lip]]); ctx.fill();
    g = ctx.createLinearGradient(0, lip, 0, y1);
    g.addColorStop(0, css(tone(P, hex('#a39c8e'), k * 0.8))); g.addColorStop(1, css(tone(P, hex('#6f695e'), k * 0.6)));
    ctx.fillStyle = g; HB.poly(ctx, [[cx - 232, lip], [x1, lip], [x1, y1], [cx - 268, y1]]); ctx.fill();
    ctx.fillStyle = css([255, 255, 255], 0.22); ctx.fillRect(cx - 232, lip - 1, x1 - cx + 232, 2);
    ctx.fillStyle = css([0, 0, 0], 0.16); for (let x = cx - 180; x < x1; x += 74) ctx.fillRect(x, lip + 2, 1.4, y1 - lip);
    /* 係船柱とロープ */
    const bxp = cx - 190, byp = top + 6;
    g = ctx.createLinearGradient(bxp - 16, 0, bxp + 16, 0);
    g.addColorStop(0, css(tone(P, hex('#3a3f45'), k))); g.addColorStop(0.4, css(tone(P, hex('#5c646c'), k))); g.addColorStop(1, css(tone(P, hex('#1e2227'), k * 0.7)));
    ctx.fillStyle = g; HB.rr(ctx, bxp - 12, byp - 38, 24, 40, 5); ctx.fill(); HB.rr(ctx, bxp - 20, byp - 48, 40, 15, 7); ctx.fill();
    ctx.strokeStyle = css(tone(P, hex('#d7c9a4'), k)); ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(bxp, byp - 8 - i * 6, 14.5, 4.2, 0, 0, Math.PI); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(bxp - 14, byp - 6); ctx.quadraticCurveTo(bxp - 60, byp + 26, bxp - 84, y1 + 6); ctx.stroke();
    }
    /* 箱（機械の黄色）: 側面 → 正面 */
    const bx0 = cx - 128, bw = 256, bt = cy - 190;
    ctx.fillStyle = css(tone(P, MAT.yellowDark, k * 0.7)); HB.poly(ctx, [[bx0 - 20, bt + 30], [bx0, bt + 6], [bx0, y1], [bx0 - 20, y1]]); ctx.fill();
    g = ctx.createLinearGradient(bx0, 0, bx0 + bw, 0);
    g.addColorStop(0, css(tone(P, hex('#ffc93a'), k))); g.addColorStop(0.5, css(tone(P, MAT.yellow, k))); g.addColorStop(1, css(tone(P, hex('#e09a14'), k * 0.9)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bx0, y1); ctx.lineTo(bx0, bt + 26); ctx.arcTo(bx0, bt, bx0 + 26, bt, 26); ctx.lineTo(bx0 + bw - 26, bt); ctx.arcTo(bx0 + bw, bt, bx0 + bw, bt + 26, 26); ctx.lineTo(bx0 + bw, y1); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = css([255, 255, 255], 0.3); ctx.fillRect(bx0, bt, bw, 3);
    ctx.fillStyle = css([255, 255, 255], 0.16); ctx.fillRect(bx0, bt, 3, 400);
    /* 下のしま模様 */
    const sy = cy + 112;
    ctx.fillStyle = css(tone(P, hex('#23272c'), 0.6));
    for (let i = -2; i < 12; i++) { HB.poly(ctx, [[bx0 + i * 30, sy], [bx0 + i * 30 + 15, sy], [bx0 + i * 30 - 13, sy + 28], [bx0 + i * 30 - 28, sy + 28]]); ctx.fill(); }
    ctx.fillRect(bx0, sy - 3, bw, 3); ctx.fillRect(bx0, sy + 28, bw, 3);
    ctx.restore();
    /* 継ぎ目とボルト */
    ctx.strokeStyle = css([120, 70, 0], 0.35); ctx.lineWidth = 1.5; HB.rr(ctx, bx0 + 10, bt + 10, bw - 20, cy + 100 - bt - 10, 18); ctx.stroke();
    [[bx0 + 20, bt + 20], [bx0 + bw - 20, bt + 20], [bx0 + 20, cy + 96], [bx0 + bw - 20, cy + 96]].forEach(q => {
      ctx.fillStyle = css([90, 50, 0], 0.5); ctx.beginPath(); ctx.arc(q[0] + 1, q[1] + 1.2, 5, 0, HB.TAU); ctx.fill();
      const gg = ctx.createRadialGradient(q[0] - 1.5, q[1] - 1.5, 0.5, q[0], q[1], 5); gg.addColorStop(0, css(tone(P, hex('#f4f6f8'), k))); gg.addColorStop(1, css(tone(P, hex('#8a949e'), k)));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(q[0], q[1], 4.4, 0, HB.TAU); ctx.fill();
    });
    /* 上の小窓（橋のようすを映す）の枠 */
    ctx.fillStyle = css(tone(P, hex('#3b434c'), k)); HB.rr(ctx, cx - 92, bt + 24, 184, 56, 12); ctx.fill();
    ctx.fillStyle = css([12, 26, 44]); HB.rr(ctx, cx - 86, bt + 30, 172, 44, 8); ctx.fill();
    /* ボタンの台座（クロムの輪） */
    const R = UI.R;
    g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    g.addColorStop(0, css(tone(P, hex('#ffffff'), k))); g.addColorStop(0.45, css(tone(P, hex('#b9c3cc'), k))); g.addColorStop(0.55, css(tone(P, hex('#7d8892'), k))); g.addColorStop(1, css(tone(P, hex('#dde4ea'), k)));
    ctx.fillStyle = css([90, 50, 0], 0.4); ctx.beginPath(); ctx.arc(cx + 2, cy + 5, R + 15, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R + 13, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css([24, 28, 32]); ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, HB.TAU); ctx.fill();
    HB.applyGrain(ctx, L.x0, L.y0, L.w, L.h, 0.09, 1 / HB.view.px);
    return L;
  };

  /* ---------- ボタン（毎フレーム）---------- */
  const COL = { up: hex('#35c264'), down: hex('#ff9a2a'), off: hex('#9aa6a2') };
  UI.drawButton = function (ctx, P, mode, press, t, active) {
    const cx = UI.bx, R = UI.R, cy = UI.by + press * 5, col = COL[mode] || COL.off, r = R * (1 - press * 0.035);
    const dim = mode === 'off' ? 0.72 : 1;
    /* まわりの光 */
    if (mode !== 'off') {
      const pu = active ? 0.5 + 0.5 * Math.sin(t * 3.6) : 0;
      HB.glow(ctx, cx, UI.by, R * (1.7 + 0.25 * pu + 0.5 * press), col, 0.22 + 0.2 * pu + 0.5 * press);
      if (active && press < 0.1) {
        for (let n = 0; n < 2; n++) {
          const u = ((t * 0.55 + n * 0.5) % 1);
          ctx.strokeStyle = css(mix(col, [255, 255, 255], 0.5), (1 - u) * 0.75); ctx.lineWidth = 5 * (1 - u) + 1;
          ctx.beginPath(); ctx.arc(cx, UI.by, R + 14 + u * 54, 0, HB.TAU); ctx.stroke();
        }
      }
    }
    const lit = mix(col, [255, 255, 255], 0.55 - press * 0.25), dk = HB.scl(col, 0.55 - press * 0.1);
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.38, r * 0.08, cx, cy, r);
    g.addColorStop(0, css(HB.scl(lit, dim))); g.addColorStop(0.55, css(HB.scl(col, dim * (1 - press * 0.12)))); g.addColorStop(1, css(HB.scl(dk, dim)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, HB.TAU); ctx.fill();
    /* 矢印（上=あげる / 下=さげる） */
    if (mode !== 'off') {
      const s = r * 0.46, d = mode === 'up' ? -1 : 1, bob = active ? Math.sin(t * 3.6) * 4 * d : 0, ay = cy + bob;
      const arrow = (ox, oy) => {
        ctx.beginPath(); ctx.moveTo(cx + ox, ay + oy + d * s); ctx.lineTo(cx + ox - s, ay + oy - d * s * 0.12); ctx.lineTo(cx + ox - s * 0.42, ay + oy - d * s * 0.12);
        ctx.lineTo(cx + ox - s * 0.42, ay + oy - d * s); ctx.lineTo(cx + ox + s * 0.42, ay + oy - d * s); ctx.lineTo(cx + ox + s * 0.42, ay + oy - d * s * 0.12); ctx.lineTo(cx + ox + s, ay + oy - d * s * 0.12); ctx.closePath();
      };
      ctx.lineJoin = 'round';
      ctx.fillStyle = css(HB.scl(col, 0.45), 0.6); arrow(2, 4); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; arrow(0, 0); ctx.fill(); ctx.stroke();
    }
    /* つや */
    ctx.fillStyle = css([255, 255, 255], 0.32 * dim); ctx.beginPath(); ctx.ellipse(cx - r * 0.3, cy - r * 0.46, r * 0.42, r * 0.22, -0.5, 0, HB.TAU); ctx.fill();
    if (P.lights > 0.3 && mode === 'off') { ctx.fillStyle = css([8, 12, 30], 0.25); ctx.beginPath(); ctx.arc(cx, cy, r, 0, HB.TAU); ctx.fill(); }
  };
  /* 小窓: 小さな橋が本物と同じ角度で動く */
  UI.drawMimic = function (ctx, P, ang, mode, t) {
    const cx = UI.bx, y = UI.by - 127, pl = cx - 33, pr = cx + 26, lp = 37, lc = 22;
    ctx.save(); HB.rr(ctx, cx - 86, UI.by - 160, 172, 44, 8); ctx.clip();
    ctx.fillStyle = css([40, 110, 170], 0.55); ctx.fillRect(cx - 86, y + 3, 172, 12);
    ctx.lineCap = 'round'; ctx.strokeStyle = css([150, 215, 255]); ctx.lineWidth = 5;
    HB.line(ctx, cx - 82, y, pl, y); HB.line(ctx, pr, y, cx + 82, y);
    ctx.strokeStyle = css([120, 200, 255]);
    HB.line(ctx, pl, y, pl + Math.cos(ang) * lp, y - Math.sin(ang) * lp);
    HB.line(ctx, pr, y, pr - Math.cos(ang) * lc, y - Math.sin(ang) * lc);
    ctx.fillStyle = css(MAT.yellow); ctx.beginPath(); ctx.arc(pl, y, 4.5, 0, HB.TAU); ctx.arc(pr, y, 4.5, 0, HB.TAU); ctx.fill();
    ctx.restore();
  };

  /* ---------- おてほんの手 ---------- */
  UI.drawHand = function (ctx, P, t, hold, alpha) {
    if (alpha <= 0.01) return;
    const u = hold ? 1 : Math.pow(Math.max(0, Math.sin(t * 2.6)), 0.7);
    const tx = UI.bx + 18 + (1 - u) * 46, ty = UI.by + 26 + (1 - u) * 50, s = 1.0;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(tx, ty); ctx.rotate(-0.62); ctx.scale(s, s);
    const body = () => {
      ctx.beginPath();
      HB.rr(ctx, -13, -78, 26, 86, 13);            // ひとさし指
      ctx.moveTo(-34, 0); HB.rr(ctx, -34, -12, 70, 74, 24);   // てのひら
      HB.rr(ctx, 16, -30, 22, 44, 11); HB.rr(ctx, -40, -22, 22, 40, 11);
    };
    ctx.fillStyle = 'rgba(10,20,40,0.28)'; ctx.translate(5, 8); body(); ctx.fill(); ctx.translate(-5, -8);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3b4a5c'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    HB.rr(ctx, -34, -12, 70, 74, 24); ctx.stroke(); ctx.fill();
    HB.rr(ctx, 16, -30, 22, 44, 11); ctx.stroke(); ctx.fill();
    HB.rr(ctx, -40, -22, 22, 40, 11); ctx.stroke(); ctx.fill();
    HB.rr(ctx, -13, -78, 26, 86, 13); ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#ffffff'; HB.rr(ctx, -30, -8, 62, 66, 20); ctx.fill();
    ctx.fillStyle = '#e6edf4'; HB.rr(ctx, -34, 44, 70, 18, 8); ctx.fill();
    ctx.restore();
  };

  /* ---------- ごほうび: 通した船が浮き輪におさまる ---------- */
  UI.slotPos = i => [(i - 2) * 68, UI.slotY];
  UI.drawSlots = function (ctx, P, got, sprites, t, popT) {
    for (let i = 0; i < 5; i++) {
      const p = UI.slotPos(i), has = i < got.length, pop = (has && i === got.length - 1) ? Math.max(0, 1 - popT * 2.2) : 0;
      const R = 24 * (1 + pop * 0.45);
      ctx.save(); ctx.translate(p[0], p[1] + (has ? Math.sin(t * 1.6 + i) * 1.6 : 0));
      ctx.globalAlpha = has ? 1 : 0.5;
      ctx.fillStyle = has ? css(mix(P.skyMid, [255, 255, 255], 0.55)) : css([255, 255, 255], 0.35);
      ctx.beginPath(); ctx.arc(0, 0, R - 3, 0, HB.TAU); ctx.fill();
      if (has) {
        const sp = sprites[got[i]];
        if (sp) {
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 5, 0, HB.TAU); ctx.clip();
          ctx.fillStyle = css(P.waterFar, 0.9); ctx.fillRect(-R, R * 0.36, R * 2, R);
          const sc = (R * 1.5) / Math.min(sp.def.top, 6.2) * 0.62;
          ctx.translate(0, R * 0.42); ctx.scale(sc, sc); ctx.drawImage(sp.c, sp.xmin, -sp.ymax, sp.wm, sp.hm);
          ctx.restore();
        }
      }
      /* 浮き輪 */
      ctx.lineWidth = 8.5; ctx.strokeStyle = css(tone(P, hex('#f4f2ec'), 0.9)); ctx.beginPath(); ctx.arc(0, 0, R, 0, HB.TAU); ctx.stroke();
      ctx.strokeStyle = css(tone(P, hex('#e8483a'), 0.9));
      for (let a = 0; a < 4; a++) { ctx.beginPath(); ctx.arc(0, 0, R, a * Math.PI / 2 + 0.25, a * Math.PI / 2 + 0.95); ctx.stroke(); }
      ctx.lineWidth = 1; ctx.strokeStyle = css([0, 0, 0], 0.18); ctx.beginPath(); ctx.arc(0, 0, R + 4.2, 0, HB.TAU); ctx.stroke();
      ctx.restore();
    }
  };

  /* ---------- 粒いろいろ ---------- */
  const FX = HB.fx = { hearts: [], sparks: [], puffs: [], rings: [], drops: [], shells: [], fw: [], flashes: [], gulls: [] };
  let puffTex = null;
  FX.init = function () {
    puffTex = HB.mk(64, 64); const x = puffTex.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    FX.gulls.length = 0;
    for (let i = 0; i < 4; i++) FX.gulls.push({ x: lerp(HB.view.x0, HB.view.x1, HB.hash(i * 3.3)), y: -140 - 150 * HB.hash(i * 9.1), vx: (i % 2 ? -1 : 1) * (26 + 16 * HB.hash(i)), ph: i * 2.1, s: 0.75 + 0.5 * HB.hash(i * 5.7), by: -140 - 150 * HB.hash(i * 9.1), amb: true });
  };
  FX.heart = (x, y) => { if (FX.hearts.length < 40) FX.hearts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 16, vy: -28 - Math.random() * 18, age: 0, life: 2.2, s: 5 + Math.random() * 4 }); };
  FX.spark = (x, y, col, n, sp) => { for (let i = 0; i < (n || 1) && FX.sparks.length < 90; i++) { const a = Math.random() * HB.TAU, v = (sp || 40) * (0.4 + Math.random()); FX.sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, age: 0, life: 0.7 + Math.random() * 0.6, s: 3 + Math.random() * 5, col: col || [255, 240, 170] }); } };
  FX.puff = (X, Y, Z, col, size) => { if (FX.puffs.length < 40) FX.puffs.push({ X: X, Y: Y, Z: Z, vx: (Math.random() - 0.3) * 0.5, vy: 0.9 + Math.random() * 0.5, age: 0, life: 2.4 + Math.random(), s: size || 0.5, col: col || [240, 240, 240] }); };
  FX.ring = (x, y, s) => { for (let i = 0; i < 3; i++) FX.rings.push({ x: x, y: y, age: -i * 0.16, s: s || 1 }); };
  FX.drop = (x, y) => { if (FX.drops.length < 50) FX.drops.push({ x: x, y: y, vy: 0, vx: (Math.random() - 0.5) * 6 }); };
  FX.gull = (x, y) => { if (FX.gulls.length < 9) FX.gulls.push({ x: x, y: y, vx: (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 30), vy: -34, ph: 0, s: 1, amb: false }); };
  const FWC = [[255, 214, 120], [255, 150, 170], [150, 220, 255], [170, 255, 190], [255, 245, 220], [220, 170, 255]];
  FX.shell = function (x, yT) {
    FX.shells.push({ x: x + (Math.random() - 0.5) * 20, y: 0, tx: x, ty: yT, t: 0, dur: 1.0 + Math.random() * 0.3, c: (Math.random() * FWC.length) | 0 });
  };
  function burst(s) {
    /* 0: 菊（三重の輪） 1: 輪と芯 2: しだれ柳 */
    const type = (Math.random() * 3) | 0, c = type === 2 ? 0 : s.c, c2 = (c + 1 + ((Math.random() * 4) | 0)) % FWC.length, big = 0.85 + Math.random() * 0.45;
    const n = type === 2 ? 72 : 96;
    for (let i = 0; i < n && FX.fw.length < 720; i++) {
      const a = i / n * HB.TAU + Math.random() * 0.08, ring = i % 3;
      let v, col = c, life = 1.8 + Math.random() * 0.6, g = 26;
      if (type === 2) { v = (50 + Math.random() * 130) * big; life = 2.5 + Math.random() * 0.9; g = 64; }
      else if (type === 1) { v = (ring === 0 ? 66 : 182) * big * (0.97 + Math.random() * 0.06); col = ring === 0 ? c2 : c; }
      else { v = (ring === 0 ? 182 : (ring === 1 ? 128 : 74)) * big * (0.92 + Math.random() * 0.16); col = ring === 1 ? c2 : c; }
      FX.fw.push({ x: s.tx, y: s.ty, px: s.tx, py: s.ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: life, c: col, g: g });
    }
    FX.flashes.push({ x: s.tx, y: s.ty, age: 0, c: c });
    if (HB.audio) HB.audio.firework();
  }
  FX.update = function (dt, t) {
    let a = FX.hearts; for (let i = a.length - 1; i >= 0; i--) { const p = a[i]; p.age += dt; p.x += (p.vx + Math.sin(t * 3 + i) * 10) * dt; p.y += p.vy * dt; if (p.age > p.life) a.splice(i, 1); }
    a = FX.sparks; for (let i = a.length - 1; i >= 0; i--) { const p = a[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; if (p.age > p.life) a.splice(i, 1); }
    a = FX.puffs; for (let i = a.length - 1; i >= 0; i--) { const p = a[i]; p.age += dt; p.X += p.vx * dt; p.Y += p.vy * dt; p.vy *= (1 - 0.5 * dt); if (p.age > p.life) a.splice(i, 1); }
    a = FX.rings; for (let i = a.length - 1; i >= 0; i--) { a[i].age += dt; if (a[i].age > 0.9) a.splice(i, 1); }
    a = FX.drops; for (let i = a.length - 1; i >= 0; i--) { const p = a[i]; p.vy += 260 * dt; p.y += p.vy * dt; p.x += p.vx * dt; if (p.y > cam.yw) { HB.water.addRipple(p.x / cam.S, cam.D - 0.4, 0.35, 1.3); a.splice(i, 1); } }
    a = FX.shells; for (let i = a.length - 1; i >= 0; i--) { const s = a[i]; s.t += dt; const u = Math.min(1, s.t / s.dur), e = 1 - (1 - u) * (1 - u); s.py = s.y; s.y = lerp(0, s.ty, e); if (u >= 1) { burst(s); a.splice(i, 1); } }
    a = FX.fw; const dr = Math.pow(0.34, dt);
    for (let i = a.length - 1; i >= 0; i--) { const p = a[i]; p.age += dt; p.px = p.x; p.py = p.y; p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.age > p.life) a.splice(i, 1); }
    a = FX.flashes; for (let i = a.length - 1; i >= 0; i--) { a[i].age += dt; if (a[i].age > 0.5) a.splice(i, 1); }
    a = FX.gulls; const v = HB.view;
    for (let i = a.length - 1; i >= 0; i--) {
      const g = a[i]; g.ph += dt * (g.amb ? 5.2 : 10); g.x += g.vx * dt;
      if (g.amb) { g.y = g.by + Math.sin(t * 0.5 + i * 2) * 26; if (g.x > v.x1 + 60) g.x = v.x0 - 60; if (g.x < v.x0 - 60) g.x = v.x1 + 60; }
      else { g.y += g.vy * dt; g.vy *= (1 - 0.3 * dt); if (g.x > v.x1 + 80 || g.x < v.x0 - 80 || g.y < v.y0 - 60) a.splice(i, 1); }
    }
  };
  function heartPath(ctx, x, y, s) {
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.7, y - s * 1.2, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.5, y - s * 0.2, x, y + s * 0.9); ctx.closePath();
  }
  FX.drawGulls = function (ctx, P) {
    const a = FX.gulls, body = tone(P, hex('#fbfbf8'), 0.95), tip = tone(P, hex('#6f7780'), 0.7);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 0; i < a.length; i++) {
      const g = a[i], s = 13 * g.s, w = Math.sin(g.ph) * (g.amb ? 0.45 : 0.75), d = g.vx > 0 ? 1 : -1;
      ctx.strokeStyle = css(body); ctx.lineWidth = 2.6 * g.s;
      for (let sd = -1; sd <= 1; sd += 2) {
        ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.quadraticCurveTo(g.x + sd * s * 0.5, g.y - s * (0.42 + w * 0.5), g.x + sd * s, g.y - s * w * 0.9 + s * 0.1); ctx.stroke();
      }
      ctx.strokeStyle = css(tip); ctx.lineWidth = 2.2 * g.s;
      for (let sd = -1; sd <= 1; sd += 2) HB.line(ctx, g.x + sd * s * 0.86, g.y - s * w * 0.78 + s * 0.02, g.x + sd * s, g.y - s * w * 0.9 + s * 0.1);
      ctx.fillStyle = css(body); ctx.beginPath(); ctx.ellipse(g.x, g.y + 1, 2.4 * g.s, 3.4 * g.s, 0, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = css(tone(P, hex('#f0a020'), 0.9)); ctx.fillRect(g.x + d * 1.2 * g.s - 0.8, g.y - 0.5, 1.8 * g.s, 1.4 * g.s);
    }
  };
  FX.drawFireworks = function (ctx) {
    if (!FX.fw.length && !FX.shells.length && !FX.flashes.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 0; i < FX.flashes.length; i++) { const f = FX.flashes[i]; HB.glow(ctx, f.x, f.y, 260 * (0.4 + f.age * 1.6), FWC[f.c], 0.5 * (1 - f.age / 0.5)); }
    ctx.strokeStyle = 'rgba(255,230,180,0.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); for (let i = 0; i < FX.shells.length; i++) { const s = FX.shells[i]; ctx.moveTo(s.x + Math.sin(s.y * 0.2) * 1.5, s.y + 26); ctx.lineTo(s.x, s.y); } ctx.stroke();
    for (let c = 0; c < FWC.length; c++) for (let b = 0; b < 3; b++) {
      let any = false; ctx.beginPath();
      for (let i = 0; i < FX.fw.length; i++) {
        const p = FX.fw[i]; if (p.c !== c) continue; const u = p.age / p.life; if (((u * 3) | 0) !== b) continue;
        if (b === 2 && ((p.age * 13 + i) | 0) % 3 === 0) continue;   // 消えぎわのちらちら
        ctx.moveTo(p.x - p.vx * 0.10 - 0.6, p.y - p.vy * 0.10); ctx.lineTo(p.x, p.y); any = true;
      }
      if (any) {
        const al = b === 0 ? 0.95 : (b === 1 ? 0.7 : 0.34), lw = b === 0 ? 3.2 : (b === 1 ? 2.6 : 2.0);
        ctx.strokeStyle = css(FWC[c], al * 0.22); ctx.lineWidth = lw * 3.4; ctx.stroke();   // にじむ光
        ctx.strokeStyle = css(FWC[c], al); ctx.lineWidth = lw; ctx.stroke();
      }
    }
    ctx.restore();
  };
  FX.drawPuffs = function (ctx, P, zMin, zMax) {
    for (let i = 0; i < FX.puffs.length; i++) {
      const p = FX.puffs[i]; if (p.Z < zMin || p.Z >= zMax) continue;
      const s = cam.f / p.Z, u = p.age / p.life, r = p.s * (0.6 + u * 2.2) * s;
      ctx.globalAlpha = 0.5 * (1 - u) * Math.min(1, p.age * 6);
      ctx.drawImage(puffTex, p.X * s - r, (cam.h - p.Y) * s - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  };
  FX.drawDrops = function (ctx, P) {
    if (!FX.drops.length) return;
    ctx.fillStyle = css(mix(P.glint, P.skyMid, 0.4), 0.85);
    for (let i = 0; i < FX.drops.length; i++) { const p = FX.drops[i]; ctx.fillRect(p.x - 0.8, p.y - 3, 1.6, 4.5); }
  };
  FX.drawOverlay = function (ctx, P, t) {
    let a = FX.rings; ctx.lineCap = 'round';
    for (let i = 0; i < a.length; i++) {
      const r = a[i]; if (r.age < 0) continue; const u = r.age / 0.9;
      ctx.strokeStyle = css([255, 255, 255], (1 - u) * 0.85); ctx.lineWidth = 3 * r.s;
      ctx.beginPath(); ctx.arc(r.x, r.y, (10 + u * 34) * r.s, -Math.PI * 0.82, -Math.PI * 0.18); ctx.stroke();
    }
    a = FX.hearts;
    for (let i = 0; i < a.length; i++) {
      const p = a[i], u = p.age / p.life, s = p.s * Math.min(1, p.age * 5);
      ctx.globalAlpha = 1 - u * u; ctx.fillStyle = '#ff6f9c'; heartPath(ctx, p.x, p.y, s); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(p.x - s * 0.4, p.y - s * 0.35, s * 0.2, 0, HB.TAU); ctx.fill();
    }
    a = FX.sparks;
    for (let i = 0; i < a.length; i++) {
      const p = a[i], u = p.age / p.life, s = p.s * (1 - u * 0.6);
      ctx.globalAlpha = 1 - u; ctx.fillStyle = css(p.col);
      ctx.beginPath(); ctx.moveTo(p.x, p.y - s); ctx.quadraticCurveTo(p.x, p.y, p.x + s, p.y); ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + s); ctx.quadraticCurveTo(p.x, p.y, p.x - s, p.y); ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - s); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
})();
