/* はねばし — 水面: 景色の映り込み（行ごとのゆらぎ）・透視に合わせたさざ波・光の道・波紋・航跡 */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, cam = HB.cam, lerp = HB.lerp, clamp = HB.clamp, sstep = HB.sstep;
  const W = HB.water = {};
  const MARGIN = 34, TEXW = 1024, TEXH = 256, TEXPAD = 80;
  let refl = null, rctx = null, rsx = 1, rsy = 1, strips = [], rstrips = [], spark = null;

  /* さざ波テクスチャの段階（近→遠）。tw,td = 1枚が表す水面の広さ[m] */
  const LOD = [
    { z0: 0, z1: 30, tw: 17.2, td: 5.6 },
    { z0: 30, z1: 72, tw: 41, td: 30 },
    { z0: 72, z1: 175, tw: 100, td: 162 },
    { z0: 175, z1: 700, tw: 250, td: 900 }
  ];

  W.init = function () {
    const v = HB.view, px = v.px;
    rsx = px * 0.5; rsy = px * 0.34;
    if (refl) HB.free(refl);
    refl = HB.mk((v.dw + 2 * MARGIN) * rsx, (v.y1 + 4) * rsy);
    rctx = refl.getContext('2d');
    const yTop = Math.round((HB.FAR_WL - v.y0) * px), fh = cam.f * cam.h;
    /* 映り込みの帯（デバイスpxに整列・重なりなし） */
    strips = [];
    for (let yd = yTop; yd < v.ch;) {
      const yD = v.y0 + yd / px, hd = Math.min(v.ch - yd, yD < 70 ? 2 : (yD < 300 ? 3 : 4));
      const hD = hd / px, yc = yD + hD / 2, z = fh / Math.max(1, yc), ppm = yc * yc / fh;
      strips.push({ yd: yd, hd: hd, y: yD, hD: hD, yc: yc, z: z, s: cam.f / z,
        w1: sstep(2.5, 7, 1.3 * ppm), w2: sstep(2.5, 7, 3.1 * ppm), w3: sstep(2.5, 7, 7.5 * ppm),
        a: lerp(0.93, 0.50, sstep(0, v.y1, yD)) });
      yd += hd;
    }
    /* さざ波の帯 */
    rstrips = [];
    for (let yd = yTop + 2; yd < v.ch;) {
      const rel = yd - yTop, hd = Math.min(v.ch - yd, clamp(Math.round(rel / 52), 2, 7));
      const y0 = Math.max(1.2, v.y0 + yd / px), y1 = y0 + hd / px, zf = fh / y0, zn = fh / y1, zc = fh / ((y0 + y1) / 2);
      let lod = 0; while (lod < LOD.length - 1 && zc > LOD[lod].z1) lod++;
      const L = LOD[lod], u = Math.log(zc / Math.max(8, L.z0 || 12)) / Math.log(L.z1 / Math.max(8, L.z0 || 12));
      /* 段階の境目では少し弱めて切り替わりを目立たなくする */
      const edge = lod === 0 ? sstep(1.0, 0.82, u) : sstep(0, 0.16, u) * sstep(1.0, 0.84, u);
      const dist = lod === 3 ? sstep(700, 260, zc) * 0.6 : (lod === 2 ? 0.8 : 1);
      rstrips.push({ yd: yd, hd: hd, zf: zf, zn: zn, zc: zc, lod: lod, a: (0.35 + 0.65 * edge) * dist,
        k: TEXH / L.td, dV: (zf - zn) * TEXH / L.td, Tw: L.tw * cam.f / zc * px, s: cam.f / zc * px });
      yd += hd;
    }
    /* きらめき1粒 */
    spark = HB.mk(64, 16);
    const sx = spark.getContext('2d'), g = sx.createRadialGradient(32, 8, 0, 32, 8, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    sx.setTransform(1, 0, 0, 0.25, 0, 6); sx.fillStyle = g; sx.fillRect(0, -24, 64, 64);
  };

  /* さざ波テクスチャ: 暗い谷と明るい峰のレンズ形を敷きつめる（上下左右につながる） */
  W.buildGlint = function (P) {
    const out = [];
    for (let l = 0; l < LOD.length; l++) {
      const c = HB.mk(TEXW, TEXH + TEXPAD), ctx = c.getContext('2d'), r = HB.rng(900 + l * 31);
      const lt = P.glint, dk = HB.mix(P.waterNear, [0, 6, 14], 0.45), sky = HB.mix(P.skyMid, P.skyLow, 0.5);
      function lens(x, y, w, h, col, a) {
        ctx.fillStyle = css(col, a);
        for (let ox = -TEXW; ox <= TEXW; ox += TEXW) for (let oy = -TEXH; oy <= TEXH; oy += TEXH) {
          const X = x + ox, Y = y + oy;
          if (X + w / 2 < 0 || X - w / 2 > TEXW || Y + h < 0 || Y - h > TEXH) continue;
          ctx.beginPath(); ctx.moveTo(X - w / 2, Y);
          ctx.quadraticCurveTo(X - w * 0.1, Y - h, X + w / 2, Y);
          ctx.quadraticCurveTo(X + w * 0.1, Y + h * 0.7, X - w / 2, Y); ctx.fill();
        }
      }
      const nT = l === 0 ? 520 : (l === 1 ? 620 : 700);
      for (let i = 0; i < nT; i++) {
        const h = 2.4 * Math.pow(4.2, r()), w = h * (4.2 + 3.4 * r()), x = r() * TEXW, y = r() * TEXH;
        const kind = r();
        if (kind < 0.56) {   // 暗い谷
          lens(x, y, w, h, dk, 0.20 + 0.30 * r());
          if (r() < 0.5) lens(x + w * 0.05, y - h * 0.75, w * 0.7, h * 0.34, lt, 0.16 + 0.34 * r());   // 谷のふちの光
        } else if (kind < 0.80) lens(x, y, w * 0.8, h * 0.5, sky, 0.14 + 0.20 * r());   // 空の色を映す面
        else lens(x, y, w * 0.62, h * 0.36, lt, 0.22 + 0.5 * r() * r());                 // 光る峰
      }
      ctx.drawImage(c, 0, 0, TEXW, TEXPAD, 0, TEXH, TEXW, TEXPAD);   // 縦方向の継ぎ足し
      out.push(c);
    }
    return out;
  };

  /* --- 映り込みバッファ（呼び出し側が景色を上下反転して描きこむ）--- */
  W.reflBegin = function () {
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.clearRect(0, 0, refl.width, refl.height);
    return rctx;
  };
  W.reflFlip = function (yw) {
    rctx.setTransform(rsx, 0, 0, -rsy, -(HB.view.x0 - MARGIN) * rsx, 2 * yw * rsy);
  };

  /* --- 水面本体 --- */
  W.draw = function (ctx, P, t, sets) {
    const v = HB.view, TAU = HB.TAU;
    HB.setDesign(ctx);
    const g = ctx.createLinearGradient(0, HB.FAR_WL, 0, v.y1);
    g.addColorStop(0, css(HB.mix(P.waterFar, P.skyHor, 0.35))); g.addColorStop(0.18, css(P.waterFar)); g.addColorStop(1, css(P.waterNear));
    ctx.fillStyle = g; ctx.fillRect(v.x0, HB.FAR_WL - 1, v.dw, v.y1 - HB.FAR_WL + 2);

    /* 映り込み: 行ごとに左右・上下へずらしてゆらめかせる */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sw = v.dw * rsx, bufH = refl.height;
    for (let i = 0; i < strips.length; i++) {
      const s = strips[i], z = s.z;
      const p1 = TAU * (z / 1.3 + t * 0.62), p2 = TAU * (z / 3.1 + t * 0.40), p3 = TAU * (z / 7.5 + t * 0.26);
      const dx = s.s * (0.030 * s.w1 * Math.sin(p1) + 0.046 * s.w2 * Math.sin(p2 + 1.3) + 0.07 * s.w3 * Math.sin(p3 + 2.1));
      const dy = s.yc * (0.012 * s.w1 * Math.sin(p1 + 0.7) + 0.020 * s.w2 * Math.sin(p2 + 2.9) + 0.030 * s.w3 * Math.sin(p3 + 4.1));
      const sh = Math.max(0.5, s.hD * rsy * 1.6);
      const sy = clamp((s.y + dy) * rsy, 0, bufH - sh - 0.5);
      const ox = clamp(dx, -MARGIN + 2, MARGIN - 2);
      ctx.globalAlpha = s.a;
      ctx.drawImage(refl, (MARGIN - ox) * rsx, sy, sw, sh, 0, s.yd, v.cw, s.hd);
    }

    /* さざ波: 奥行きに合わせて1行ずつ貼る（遠くほど細かく・平たく） */
    for (let si = 0; si < sets.length; si++) {
      const set = sets[si]; if (!set || set.a <= 0.01) continue;
      const amp = set.a * (0.55 + 0.45 * P.glintK);
      for (let i = 0; i < rstrips.length; i++) {
        const r = rstrips[i], L = LOD[r.lod], tex = set.tex[r.lod];
        if (r.dV > TEXPAD - 1) continue;
        let vt = (-(r.zf + t * 0.42) * r.k) % TEXH; if (vt < 0) vt += TEXH;
        const uo = ((t * 0.22) % L.tw) * r.s;
        let x = v.cw / 2 - uo; x -= r.Tw * Math.ceil(x / r.Tw);
        ctx.globalAlpha = r.a * amp;
        for (; x < v.cw; x += r.Tw) ctx.drawImage(tex, 0, vt, TEXW, r.dV, x, r.yd, r.Tw + 0.5, r.hd);
      }
    }
    ctx.globalAlpha = 1;
    HB.setDesign(ctx);

    /* 太陽・月の光の道（きらきら） */
    const sv = Math.max(P.sunVis, P.moonVis * 0.55);
    if (sv > 0.03) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 80; i++) {
        const h1 = HB.hash(i * 7.31), h2 = HB.hash(i * 3.17 + 5), h3 = HB.hash(i * 11.9 + 2);
        const y = HB.FAR_WL + 3 + Math.pow(h1, 1.7) * (v.y1 - HB.FAR_WL - 6);
        const fl = Math.sin(t * (2.2 + 4 * h3) + h2 * 40); if (fl < 0.2) continue;
        const spread = 10 + y * 0.16, x = P.sunX + (h2 - 0.5) * 2 * spread + Math.sin(t * 0.7 + i) * 3;
        const w = 10 + y * 0.09, hh = 1.6 + y * 0.012;
        ctx.globalAlpha = sv * (fl - 0.2) * 0.9 * (1 - Math.abs(h2 - 0.5) * 1.3);
        ctx.drawImage(spark, x - w / 2, y - hh / 2, w, hh);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
  };

  /* --- 波紋（さわった所・しずく）--- */
  const rip = [];
  W.addRipple = function (X, Z, size, life) {
    if (rip.length > 30) rip.shift();
    rip.push({ X: X, Z: Z, t: 0, size: size || 1, life: life || 2.6 });
  };
  W.addRippleAt = function (x, y, size) {
    if (y < HB.FAR_WL + 4) return false;
    const z = HB.zOfY(y); W.addRipple(x * z / cam.f, z, size); return true;
  };
  W.updateRipples = function (dt) {
    for (let i = rip.length - 1; i >= 0; i--) { rip[i].t += dt; if (rip[i].t > rip[i].life) rip.splice(i, 1); }
  };
  W.drawRipples = function (ctx, P) {
    for (let i = 0; i < rip.length; i++) {
      const r = rip[i], s = cam.f / r.Z, cx = r.X * s, cy = cam.h * s, k = cam.h / r.Z, u = r.t / r.life;
      for (let n = 0; n < 3; n++) {
        const rad = (0.25 + (r.t - n * 0.28) * 1.15) * r.size; if (rad <= 0.05) continue;
        const a = (1 - u) * (1 - u) * (0.6 - n * 0.15); if (a <= 0.01) continue;
        const rx = rad * s, ry = Math.max(0.6, rx * k);
        ctx.lineWidth = Math.max(0.8, 0.07 * s * (1 - u * 0.5));
        ctx.strokeStyle = css(P.glint, a); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, HB.TAU); ctx.stroke();
        ctx.strokeStyle = css(P.waterNear, a * 0.6); ctx.beginPath(); ctx.ellipse(cx, cy + ctx.lineWidth * 0.9, rx, ry, 0, 0, Math.PI); ctx.stroke();
      }
    }
  };

  /* --- 航跡（船が残す泡のすじ）--- */
  W.drawWake = function (ctx, P, wk) {
    const pts = wk.pts; if (pts.length < 2) return;
    const foam = HB.mix(P.shade([255, 255, 255], 0.9), P.glint, 0.3);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], age = (a.age + b.age) / 2; if (age > 5.5) continue;
      const k = 1 - age / 5.5, sa = cam.f / a.Z, sb = cam.f / b.Z;
      const wa = (a.w * 0.42 + a.age * 0.16) * sa, wb = (b.w * 0.42 + b.age * 0.16) * sb;
      ctx.fillStyle = css(foam, 0.30 * k * k * a.str);
      ctx.beginPath(); ctx.moveTo(a.X * sa - wa, cam.h * sa); ctx.lineTo(a.X * sa + wa, cam.h * sa); ctx.lineTo(b.X * sb + wb, cam.h * sb); ctx.lineTo(b.X * sb - wb, cam.h * sb); ctx.closePath(); ctx.fill();
    }
    ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], age = (a.age + b.age) / 2; if (age > 7) continue;
        const k = 1 - age / 7, sa = cam.f / a.Z, sb = cam.f / b.Z;
        const xa = (a.X + side * (a.w * 0.5 + a.age * a.v * 0.36)) * sa, xb = (b.X + side * (b.w * 0.5 + b.age * b.v * 0.36)) * sb;
        ctx.strokeStyle = css(foam, 0.5 * k * a.str); ctx.lineWidth = Math.max(0.8, 0.15 * sa * (0.5 + k));
        ctx.beginPath(); ctx.moveTo(xa, cam.h * sa); ctx.lineTo(xb, cam.h * sb); ctx.stroke();
        ctx.strokeStyle = css(P.waterNear, 0.26 * k * a.str); ctx.lineWidth = Math.max(0.8, 0.2 * sa);
        ctx.beginPath(); ctx.moveTo(xa, cam.h * sa + ctx.lineWidth); ctx.lineTo(xb, cam.h * sb + ctx.lineWidth); ctx.stroke();
      }
    }
  };
})();
