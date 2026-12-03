/* はねばし — 遠景: 空・雲・対岸（下関側の山と街）・関門橋・海峡を行く船 */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, lerp = HB.lerp, sstep = HB.sstep;

  HB.FAR_WL = 5;   // 対岸の水際（水平線のごくわずか下）

  /* ---------- 雲 ---------- */
  function blob(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
    g.addColorStop(0, css(col, a)); g.addColorStop(0.55, css(col, a * 0.88)); g.addColorStop(1, css(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, HB.TAU); ctx.fill();
  }
  /* w×h(設計px)の雲を1枚つくる。hz=大気のかすみ量 */
  HB.cloudCanvas = function (P, w, h, seed, hz, res) {
    const p = HB.view.px * (res || 1), c = HB.mk(w * p, h * p), ctx = c.getContext('2d');
    ctx.scale(p, p);
    const r = HB.rng(seed);
    const lit = P.far(P.cloudLit, hz), sh = P.back > 0.5 ? HB.mix(P.far(P.cloudShade, hz), P.far(P.cloudLit, hz), 0.5) : P.far(P.cloudShade, hz);
    const base = h * 0.80, cx = w / 2;
    /* 光の向き: 昼は上から、夕方は太陽の方向（下から照らされる） */
    let lx = P.lightX * 0.55, ly = -0.85;
    if (P.back > 0.5) { lx = -0.25; ly = 0.75; }
    const n = Math.round(9 + w / 16), puffs = [];
    for (let i = 0; i < n; i++) {
      const u = 0.06 + 0.88 * r(), env = Math.pow(Math.sin(Math.PI * u), 0.8);
      const pr = (0.17 + 0.2 * r()) * h * (0.5 + 0.7 * env);
      const px = cx + (u - 0.5) * (w - pr * 2.3);
      const py = base - pr * 0.62 - r() * h * 0.30 * env;
      puffs.push([px, py, pr]);
    }
    for (let i = 0; i < 7; i++) {   // 底の平らな部分
      const u = (i + 0.5) / 7, pr = h * (0.15 + 0.05 * r());
      puffs.push([cx + (u - 0.5) * (w - pr * 3.2), base - pr * 0.5, pr]);
    }
    puffs.sort((a, b) => b[2] - a[2]);
    const night = P.stars > 0.5 ? 0.6 : 1;
    /* かげ（光と反対側へ少しずらす）→ 日なた → いちばん明るい芯 */
    for (const q of puffs) blob(ctx, q[0] - lx * q[2] * 0.10, q[1] - ly * q[2] * 0.12, q[2] * 0.97, sh, 0.86 * night);
    for (const q of puffs) blob(ctx, q[0] + lx * q[2] * 0.10, q[1] + ly * q[2] * 0.12, q[2] * 0.93, lit, 0.94 * night);
    for (const q of puffs) if (q[2] > h * 0.2) blob(ctx, q[0] + lx * q[2] * 0.28, q[1] + ly * q[2] * 0.32, q[2] * 0.5, lit, 0.5 * night);
    /* 底を平らに削る */
    ctx.globalCompositeOperation = 'destination-out';
    const g = ctx.createLinearGradient(0, base - h * 0.04, 0, base + h * 0.10);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g; ctx.fillRect(0, base - h * 0.04, w, h);
    ctx.globalCompositeOperation = 'source-over';
    return { c: c, w: w, h: h };
  };

  /* ---------- 空 ---------- */
  function drawSky(ctx, P, x0, y0, x1, y1) {
    const g = ctx.createLinearGradient(0, -640, 0, 8);
    g.addColorStop(0, css(P.skyTop)); g.addColorStop(0.42, css(P.skyMid));
    g.addColorStop(0.80, css(P.skyLow)); g.addColorStop(1, css(P.skyHor));
    ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    /* 星 */
    if (P.stars > 0.02) {
      const r = HB.rng(4242);
      for (let i = 0; i < 300; i++) {
        const x = lerp(-1100, 1100, r()), y = lerp(-700, -24, Math.pow(r(), 1.25)), m = r();
        const a = P.stars * (0.2 + 0.8 * m * m) * sstep(-18, -150, y);
        const s = 0.55 + 1.3 * m * m * m;
        const tint = r();
        ctx.fillStyle = css(tint < 0.2 ? [255, 226, 190] : tint < 0.45 ? [190, 214, 255] : [255, 255, 255], a);
        ctx.beginPath(); ctx.arc(x, y, s, 0, HB.TAU); ctx.fill();
        if (m > 0.93) HB.glow(ctx, x, y, 7, [220, 230, 255], a * 0.35);
      }
    }
    /* 太陽・月のにじみ */
    if (P.glowK > 0.02) {
      HB.glow(ctx, P.sunX, P.sunY, 980, P.glowCol, 0.34 * P.glowK);
      if (P.sunVis > 0.02 || P.moonVis > 0.02) HB.glow(ctx, P.sunX, P.sunY, 300, P.sunCol, 0.5 * P.glowK * Math.max(P.sunVis, P.moonVis * 0.5));
    }
    if (P.back > 0.3) {  // 夕焼けの帯
      const b = ctx.createLinearGradient(0, -210, 0, 8);
      b.addColorStop(0, css(P.glowCol, 0)); b.addColorStop(1, css(P.glowCol, 0.34 * P.back));
      ctx.fillStyle = b; ctx.fillRect(x0, -210, x1 - x0, 220);
    }
    if (P.sunVis > 0.02) {
      const R = 27, d = ctx.createRadialGradient(P.sunX, P.sunY, R * 0.5, P.sunX, P.sunY, R * 1.25);
      d.addColorStop(0, css(P.sunCol, P.sunVis)); d.addColorStop(0.72, css(P.sunCol, P.sunVis));
      d.addColorStop(1, css(P.glowCol, 0));
      ctx.fillStyle = d; ctx.beginPath(); ctx.arc(P.sunX, P.sunY, R * 1.25, 0, HB.TAU); ctx.fill();
    }
    if (P.moonVis > 0.02) {
      const R = 25, mx = P.sunX, my = P.sunY;
      ctx.save(); ctx.globalAlpha = P.moonVis;
      const d = ctx.createRadialGradient(mx - 7, my - 7, 2, mx, my, R);
      d.addColorStop(0, '#fffdf0'); d.addColorStop(0.75, '#f1ecd6'); d.addColorStop(1, '#d9d6c4');
      ctx.fillStyle = d; ctx.beginPath(); ctx.arc(mx, my, R, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(150,150,150,0.16)';
      [[-6, -4, 7], [5, 6, 5], [8, -8, 4], [-9, 9, 3.5], [1, -12, 3]].forEach(q => {
        ctx.beginPath(); ctx.ellipse(mx + q[0], my + q[1], q[2], q[2] * 0.8, 0.4, 0, HB.TAU); ctx.fill();
      });
      ctx.restore();
    }

    /* 高い空のすじ雲 */
    const r = HB.rng(77);
    const cir = P.far(P.cloudLit, 0.25);
    for (let k = 0; k < 7; k++) {
      const bx = lerp(-900, 900, r()), by = lerp(-560, -250, r()), len = 220 + 420 * r(), tilt = -0.07 + 0.1 * r();
      for (let i = 0; i < 46; i++) {
        const u = r(), xx = bx + (u - 0.5) * len, yy = by + (u - 0.5) * len * tilt + (r() - 0.5) * 26 * Math.sin(u * Math.PI);
        const rw = 30 + 60 * r(), rh = 3 + 6 * r();
        const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        const a = (P.stars > 0.5 ? 0.05 : 0.11) * Math.sin(u * Math.PI);
        gg.addColorStop(0, css(cir, a)); gg.addColorStop(1, css(cir, 0));
        ctx.save(); ctx.translate(xx, yy); ctx.rotate(tilt); ctx.scale(rw, rh);
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, HB.TAU); ctx.fill(); ctx.restore();
      }
    }
    /* 水平線近くの遠い雲の列 */
    const r2 = HB.rng(912);
    for (let k = 0; k < 9; k++) {
      const w = 150 + 190 * r2(), h = 34 + 30 * r2();
      const cl = HB.cloudCanvas(P, w, h, 300 + k * 17, 0.50 + 0.2 * r2(), 1);
      const x = lerp(-980, 860, (k + r2() * 0.8) / 9), y = lerp(-150, -74, r2());
      ctx.globalAlpha = 0.85; ctx.drawImage(cl.c, x, y - h, w, h); ctx.globalAlpha = 1;
      HB.free(cl.c);
    }
  }

  /* ---------- 対岸（山・街・塔・関門橋）---------- */
  function drawFarShore(ctx, P, x0, x1) {
    const WL = HB.FAR_WL, L = P.lights;
    const leftM = x => sstep(14, -46, x), rightM = x => sstep(138, 205, x);
    const hA = x => {
      const l = leftM(x), rt = rightM(x);
      return (20 + 44 * HB.fbm1(x * 0.0042, 3, 4)) * Math.max(l, rt)
        + 68 * Math.exp(-Math.pow((x + 92) / 82, 2)) * l
        + 56 * Math.exp(-Math.pow((x - 318) / 120, 2)) * rt;
    };
    const hB = x => (7 + 26 * HB.fbm1(x * 0.008 + 40, 9, 4)) * Math.max(sstep(-6, -70, x), sstep(160, 240, x));
    function ridge(fn, col) {
      ctx.fillStyle = css(col); ctx.beginPath(); ctx.moveTo(x0, WL + 2);
      for (let x = x0; x <= x1 + 3; x += 3) ctx.lineTo(x, WL - fn(x));
      ctx.lineTo(x1, WL + 2); ctx.closePath(); ctx.fill();
    }
    /* いちばん遠い薄い山並み */
    ridge(x => 14 + 30 * HB.fbm1(x * 0.0025 + 9, 21, 3) * (0.35 + 0.65 * Math.max(leftM(x), rightM(x))) - 14 * (1 - Math.max(sstep(60, -30, x), sstep(110, 200, x))),
      P.far(P.shade(hex('#5d7a78'), 0.6), 0.86));
    ridge(hA, P.far(P.shade(hex('#4a6c58'), 0.62), 0.70));
    /* 木々のむら */
    const r = HB.rng(31);
    for (let i = 0; i < 520; i++) {
      const x = lerp(x0, x1, r()), hh = hA(x); if (hh < 6) continue;
      const y = WL - hh * (0.15 + 0.8 * r());
      ctx.fillStyle = css(P.far(P.shade(hex(r() < 0.5 ? '#3c5c48' : '#5a7c5c'), 0.4 + 0.5 * r()), 0.70), 0.35);
      ctx.beginPath(); ctx.ellipse(x, y, 4 + 7 * r(), 2 + 2.5 * r(), 0, 0, HB.TAU); ctx.fill();
    }
    ridge(hB, P.far(P.shade(hex('#42644e'), 0.6), 0.58));

    /* 関門橋（吊り橋） */
    (function kanmon() {
      const col = P.far(P.shade(hex('#d4dade'), 0.75), 0.52), dk = P.far(P.shade(hex('#9aa4ae'), 0.5), 0.52);
      const xL = -112, xT1 = -22, xT2 = 168, xR = 262, yD = -27, yT = -63;
      ctx.fillStyle = css(dk);
      ctx.fillRect(xL, yD, xR - xL, 2.6);
      ctx.fillStyle = css(col); ctx.fillRect(xL, yD - 0.6, xR - xL, 1.1);
      ctx.strokeStyle = css(dk, 0.7); ctx.lineWidth = 0.5; ctx.beginPath();
      for (let x = xL; x < xR; x += 4) { ctx.moveTo(x, yD + 0.5); ctx.lineTo(x + 2, yD + 2.6); ctx.lineTo(x + 4, yD + 0.5); }
      ctx.stroke();
      const cab = x => {
        if (x < xT1) { const u = (x - xL) / (xT1 - xL); return lerp(yD, yT, u) + 5 * Math.sin(u * Math.PI); }
        if (x > xT2) { const u = (x - xT2) / (xR - xT2); return lerp(yT, yD, u) + 5 * Math.sin(u * Math.PI); }
        const u = (x - xT1) / (xT2 - xT1) * 2 - 1; return lerp(yD - 4, yT, u * u);
      };
      ctx.strokeStyle = css(col, 0.9); ctx.lineWidth = 1.1; ctx.beginPath();
      for (let x = xL; x <= xR; x += 2) { if (x === xL) ctx.moveTo(x, cab(x)); else ctx.lineTo(x, cab(x)); }
      ctx.stroke();
      ctx.strokeStyle = css(col, 0.5); ctx.lineWidth = 0.45; ctx.beginPath();
      for (let x = xL + 5; x < xR; x += 5) { ctx.moveTo(x, cab(x)); ctx.lineTo(x, yD); }
      ctx.stroke();
      [xT1, xT2].forEach(x => {
        ctx.fillStyle = css(col); ctx.fillRect(x - 3.2, yT - 2, 1.8, WL - yT + 2); ctx.fillRect(x + 1.4, yT - 2, 1.8, WL - yT + 2);
        ctx.fillStyle = css(dk); ctx.fillRect(x - 3.2, yT - 1, 6.4, 1.4); ctx.fillRect(x - 3.2, yT + 12, 6.4, 1.2);
        ctx.fillRect(x - 3.2, yD - 7, 6.4, 1.2); ctx.fillRect(x - 3.2, yD + 12, 6.4, 1.2);
        ctx.fillStyle = css(P.far(P.shade(hex('#b9b4a8'), 0.6), 0.5)); ctx.fillRect(x - 6, WL - 4, 12, 5);
      });
      if (L > 0.3) {
        for (let x = xL; x <= xR; x += 6) HB.glow(ctx, x, yD, 3.2, [255, 236, 190], 0.75 * L);
        [xT1, xT2].forEach(x => { HB.glow(ctx, x, yT - 2, 5, [255, 120, 100], 0.9 * L); HB.glow(ctx, x, (yT + yD) / 2, 12, [200, 220, 255], 0.35 * L); });
      }
    })();

    /* 街並み（下関・唐戸の岸辺） */
    const rc = HB.rng(555);
    const pale = ['#e9e6dd', '#d8d4c9', '#c9cdd2', '#e3d7c5', '#b9c0c8', '#efe9df'];
    function town(xa, xb, dens) {
      let x = xa;
      while (x < xb) {
        const w = 4 + 10 * rc(), big = rc() < 0.12;
        const h = (big ? 16 + 16 * rc() : 4 + 11 * rc()) * dens;
        const base = hex(pale[(rc() * pale.length) | 0]);
        ctx.fillStyle = css(P.far(P.shade(base, 0.75), 0.56)); ctx.fillRect(x, WL - h, w, h + 1);
        ctx.fillStyle = css(P.far(P.shade(base, 0.25), 0.56)); ctx.fillRect(x + w * 0.72, WL - h, w * 0.28, h + 1);
        if (L > 0.3) {
          for (let k = 0; k < h * w / 14; k++) {
            if (rc() < 0.5 * L) { ctx.fillStyle = css(rc() < 0.75 ? [255, 214, 150] : [210, 230, 255], 0.9); ctx.fillRect(x + 1 + rc() * (w - 2), WL - 1 - rc() * (h - 2), 1, 1); }
          }
        }
        x += w + rc() * 5;
      }
    }
    town(x0, -34, 1); town(214, x1, 0.75);
    /* 海峡ゆめタワー */
    (function tower() {
      const x = -302, c1 = P.far(P.shade(hex('#dfe6ea'), 0.8), 0.50), c2 = P.far(P.shade(hex('#8fb0c6'), 0.7), 0.50);
      ctx.fillStyle = css(c1); ctx.fillRect(x - 1.6, WL - 60, 3.2, 60);
      ctx.fillStyle = css(P.far(P.shade(hex('#aab4bc'), 0.3), 0.5)); ctx.fillRect(x + 0.6, WL - 60, 1, 60);
      const g = ctx.createRadialGradient(x - 2, WL - 67, 1, x, WL - 65, 8);
      g.addColorStop(0, css(mix(c2, [255, 255, 255], 0.5))); g.addColorStop(1, css(c2));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, WL - 65, 7.2, 7.8, 0, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = css(c1); ctx.fillRect(x - 0.5, WL - 80, 1, 8);
      if (L > 0.3) { HB.glow(ctx, x, WL - 65, 16, [150, 210, 255], 0.55 * L); HB.glow(ctx, x, WL - 80, 4, [255, 120, 100], 0.9 * L); }
    })();
    /* 観覧車（唐戸の岸辺） */
    (function wheel() {
      const x = -476, y = WL - 19, R = 15, c1 = P.far(P.shade(hex('#f0f0ee'), 0.8), 0.5);
      ctx.strokeStyle = css(c1); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(x, y, R, 0, HB.TAU); ctx.stroke();
      ctx.lineWidth = 0.4; ctx.beginPath();
      for (let i = 0; i < 12; i++) { const a = i / 12 * HB.TAU; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); }
      ctx.stroke();
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, WL); ctx.moveTo(x, y); ctx.lineTo(x + 6, WL); ctx.stroke();
      const cols = [[240, 90, 90], [250, 200, 80], [110, 190, 240], [130, 210, 140]];
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * HB.TAU, gx = x + Math.cos(a) * R, gy = y + Math.sin(a) * R;
        ctx.fillStyle = css(P.far(P.shade(cols[i % 4], 0.8), 0.35)); ctx.fillRect(gx - 1.1, gy - 0.4, 2.2, 2.2);
        if (L > 0.3) HB.glow(ctx, gx, gy, 3.5, cols[i % 4], 0.8 * L);
      }
    })();

    /* 水平線のかすみ */
    const hz = ctx.createLinearGradient(0, -120, 0, WL + 2);
    hz.addColorStop(0, css(P.haze, 0)); hz.addColorStop(1, css(P.haze, 0.30));
    ctx.fillStyle = hz; ctx.fillRect(x0, -120, x1 - x0, 124 + WL);
    /* 岸の水際の白い線 */
    ctx.fillStyle = css(P.far(P.shade(hex('#d9d6cc'), 0.6), 0.5), 0.55);
    ctx.fillRect(x0, WL - 0.8, 0 - x0 - 30, 1.2); ctx.fillRect(210, WL - 0.8, x1 - 210, 1.2);
  }

  HB.drawSky = drawSky; HB.drawFarShore = drawFarShore;
  HB.buildFar = function (P) {
    const v = HB.view, yTop = -Math.max(-v.y0, v.y1) - 40;
    const L = HB.layer(v.x0 - 40, yTop, v.x1 + 40, HB.FAR_WL + 8);
    drawSky(L.ctx, P, L.x0, L.y0, L.x0 + L.w, L.y0 + L.h);
    drawFarShore(L.ctx, P, L.x0, L.x0 + L.w);
    return L;
  };

  /* ゆっくり流れる雲（スプライト） */
  HB.CLOUD_DEF = [
    { w: 430, h: 150, y: -318, seed: 11, sp: 5.0, x: -520 },
    { w: 300, h: 104, y: -236, seed: 23, sp: 3.4, x: 260 },
    { w: 540, h: 178, y: -410, seed: 37, sp: 6.2, x: 520 },
    { w: 250, h: 88, y: -196, seed: 51, sp: 2.6, x: -150 }
  ];
  HB.buildClouds = function (P) {
    return HB.CLOUD_DEF.map(d => HB.cloudCanvas(P, d.w, d.h, d.seed, 0.12, 1));
  };

  /* 海峡を行く貨物船（横向き・遠い） */
  HB.buildCargo = function (P) {
    const w = 190, h = 40, p = HB.view.px, c = HB.mk(w * p, h * p), ctx = c.getContext('2d');
    ctx.scale(p, p);
    const f = (c0, k, d) => css(P.far(P.shade(hex(c0), k), d === undefined ? 0.30 : d));
    const wl = 34;
    /* 船体 */
    ctx.fillStyle = f('#27364a', 0.55);
    HB.poly(ctx, [[6, wl - 11], [168, wl - 11], [186, wl - 13], [180, wl], [10, wl]]); ctx.fill();
    ctx.fillStyle = f('#a23c30', 0.6); ctx.fillRect(10, wl - 2.2, 171, 2.2);
    ctx.fillStyle = f('#f1efe8', 0.8); ctx.fillRect(6, wl - 12, 181, 1.2);
    /* コンテナ */
    const cols = ['#c7523d', '#2f6fa8', '#d9a13a', '#3f8a63', '#8b8f96', '#b5503f', '#e9e4d8'];
    const r = HB.rng(88);
    for (let x = 44; x < 166; x += 9) {
      const n = 1 + ((r() * 3) | 0);
      for (let k = 0; k < n; k++) {
        ctx.fillStyle = f(cols[(r() * cols.length) | 0], 0.7);
        ctx.fillRect(x, wl - 11 - 4.2 * (k + 1), 8.4, 4);
      }
    }
    /* 船橋・煙突 */
    ctx.fillStyle = f('#f1efe8', 0.85); ctx.fillRect(14, wl - 25, 20, 14); ctx.fillRect(17, wl - 29, 14, 4);
    ctx.fillStyle = f('#2b3a4c', 0.5);
    for (let k = 0; k < 3; k++) ctx.fillRect(15.5, wl - 23.5 + k * 4, 17, 1.2);
    ctx.fillStyle = f('#d6402f', 0.7); ctx.fillRect(21, wl - 34, 6, 5);
    ctx.fillStyle = f('#27364a', 0.5); ctx.fillRect(21, wl - 35, 6, 1.4);
    ctx.fillRect(176, wl - 22, 0.8, 10); ctx.fillRect(40, wl - 30, 0.7, 19);
    if (P.lights > 0.3) {
      for (let k = 0; k < 5; k++) HB.glow(ctx, 17 + k * 3.6, wl - 21, 2.6, [255, 226, 170], 0.9 * P.lights);
      HB.glow(ctx, 176, wl - 22, 3, [255, 255, 240], P.lights); HB.glow(ctx, 40, wl - 30, 3, [255, 255, 240], P.lights);
      HB.glow(ctx, 184, wl - 13, 2.5, [120, 255, 150], P.lights);
    }
    return { c: c, w: w, h: h, wl: wl };
  };
})();
