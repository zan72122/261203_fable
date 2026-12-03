/* はねばし — 橋の向こう側の岸: 岸壁・門司港ホテル風の建物・旧門司税関風の赤レンガ・高層タワー・灯台・並木・ガス灯 */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, lerp = HB.lerp, MAT = HB.MAT;
  const q = (X, Y, Z) => [HB.px3(X, Z), HB.py3(Y, Z)];

  HB.BANK = { X: 26, Z0: 85, Z1: 160, Y: 2.5 };
  HB.BACK_WL = HB.py3(0, 85);   // 向こう岸の正面の水際 y

  function faceK(P) {
    return {
      front: lerp(0.74, 0.16, P.back),
      R: HB.clamp(0.5 + 0.42 * P.lightX, 0.08, 0.95),
      L: HB.clamp(0.5 - 0.42 * P.lightX, 0.08, 0.95),
      top: lerp(0.95, 0.5, P.back)
    };
  }

  /* 石積みの岸壁（正面） */
  function stoneFront(ctx, P, xa, xb, yt, yb, seed, hz) {
    const r = HB.rng(seed), k = faceK(P);
    const top = P.far(P.shade(MAT.stone, k.front), hz), bot = P.far(P.shade(HB.scl(MAT.stone, 0.62), k.front * 0.7), hz);
    const g = ctx.createLinearGradient(0, yt, 0, yb);
    g.addColorStop(0, css(top)); g.addColorStop(0.62, css(mix(top, bot, 0.45))); g.addColorStop(1, css(bot));
    ctx.fillStyle = g; ctx.fillRect(xa, yt, xb - xa, yb - yt);
    const ch = (yb - yt) / 5;
    for (let j = 0; j < 5; j++) {
      let x = xa - r() * 20;
      while (x < xb) {
        const w = 12 + 12 * r();
        ctx.fillStyle = css(r() < 0.5 ? [255, 255, 255] : [0, 0, 0], 0.03 + 0.07 * r());
        ctx.fillRect(Math.max(xa, x), yt + j * ch, Math.min(w, xb - x), ch);
        ctx.fillStyle = css([0, 0, 0], 0.22); ctx.fillRect(x, yt + j * ch, 0.7, ch);
        x += w;
      }
      ctx.fillStyle = css([0, 0, 0], 0.22); ctx.fillRect(xa, yt + j * ch, xb - xa, 0.7);
      ctx.fillStyle = css([255, 255, 255], 0.10); ctx.fillRect(xa, yt + j * ch + 0.7, xb - xa, 0.5);
    }
    /* 笠石・水ぎわの濡れ色と藻 */
    ctx.fillStyle = css(P.far(P.shade(MAT.concrete, k.top), hz)); ctx.fillRect(xa, yt - 2.2, xb - xa, 3);
    ctx.fillStyle = css([0, 0, 0], 0.18); ctx.fillRect(xa, yt + 0.8, xb - xa, 1);
    const w2 = ctx.createLinearGradient(0, yb - 9, 0, yb);
    w2.addColorStop(0, 'rgba(20,40,30,0)'); w2.addColorStop(0.5, 'rgba(24,48,34,0.42)'); w2.addColorStop(1, 'rgba(10,22,22,0.7)');
    ctx.fillStyle = w2; ctx.fillRect(xa, yb - 9, xb - xa, 9);
  }
  /* 奥へ伸びる側面の岸壁 */
  function stoneSide(ctx, P, X, hz0) {
    const B = HB.BANK, k = faceK(P), kk = X < 0 ? k.R : k.L;
    const a = q(X, B.Y, B.Z0), b = q(X, B.Y, B.Z1), c = q(X, 0, B.Z1), d = q(X, 0, B.Z0);
    const g = ctx.createLinearGradient(a[0], 0, b[0], 0);
    const c0 = P.far(P.shade(HB.scl(MAT.stone, 0.92), kk), hz0), c1 = P.far(P.shade(HB.scl(MAT.stone, 0.92), kk), hz0 + 0.14);
    g.addColorStop(0, css(c0)); g.addColorStop(1, css(c1));
    ctx.fillStyle = g; HB.poly(ctx, [a, b, c, d]); ctx.fill();
    ctx.strokeStyle = css([0, 0, 0], 0.2); ctx.lineWidth = 0.6;
    for (let j = 1; j < 5; j++) { const y = B.Y * j / 5, p0 = q(X, y, B.Z0), p1 = q(X, y, B.Z1); HB.line(ctx, p0[0], p0[1], p1[0], p1[1]); }
    for (let z = B.Z0 + 2; z < B.Z1; z += 2.4 + (z - B.Z0) * 0.05) { const p0 = q(X, B.Y, z), p1 = q(X, 0, z); ctx.globalAlpha = 0.6; HB.line(ctx, p0[0], p0[1], p1[0], p1[1]); ctx.globalAlpha = 1; }
    /* 濡れ色 */
    const e = q(X, 0.55, B.Z0), f = q(X, 0.55, B.Z1);
    ctx.fillStyle = 'rgba(14,30,26,0.5)'; HB.poly(ctx, [e, f, c, d]); ctx.fill();
    /* 笠石 */
    ctx.strokeStyle = css(P.far(P.shade(MAT.concrete, k.top), hz0)); ctx.lineWidth = 2.2; HB.line(ctx, a[0], a[1] - 0.6, b[0], b[1] - 0.3);
  }

  /* 窓: 昼は空を映すガラス、夜は灯り */
  function win(ctx, P, x, y, w, h, hz, lit, frame) {
    if (frame) { ctx.fillStyle = css(P.far(P.shade(MAT.cream, 0.8), hz)); ctx.fillRect(x - 0.9, y - 0.9, w + 1.8, h + 2.2); }
    if (lit) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, css([255, 226, 160])); g.addColorStop(1, css([255, 190, 110]));
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    } else {
      const sky = mix(P.skyMid, P.skyTop, 0.4), g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, css(P.far(mix(HB.scl(sky, 0.55), [20, 30, 40], 0.35), hz)));
      g.addColorStop(1, css(P.far(mix(HB.scl(sky, 0.85), [40, 55, 70], 0.3), hz)));
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    ctx.fillStyle = css([0, 0, 0], 0.25); ctx.fillRect(x, y, w, 0.8);
    if (w > 5) { ctx.fillStyle = css(P.far(P.shade(MAT.cream, 0.7), hz), 0.8); ctx.fillRect(x + w / 2 - 0.3, y, 0.6, h); }
  }

  /* 木 */
  function tree(ctx, P, X, Z, H, seed) {
    const s = HB.cam.f / Z, b = q(X, HB.BANK.Y, Z), r = HB.rng(seed), hz = Z / 900;
    const tw = Math.max(1.2, 0.28 * s);
    ctx.fillStyle = css(P.far(P.shade(hex('#5b4634'), 0.4), hz)); ctx.fillRect(b[0] - tw / 2, b[1] - H * s * 0.5, tw, H * s * 0.5);
    const cx = b[0], cy = b[1] - H * s * 0.66, R = H * s * 0.40;
    const dk = P.far(P.shade(MAT.leafDark, 0.25), hz), md = P.far(P.shade(MAT.leaf, 0.6), hz), lt = P.far(P.shade(hex('#8cbf5e'), 0.95), hz);
    for (let pass = 0; pass < 3; pass++) {
      const n = pass === 0 ? 16 : (pass === 1 ? 22 : 16), col = pass === 0 ? dk : (pass === 1 ? md : lt);
      for (let i = 0; i < n; i++) {
        const a = r() * HB.TAU, d = Math.sqrt(r()) * R * (pass === 2 ? 0.7 : 0.95);
        let x = cx + Math.cos(a) * d * 1.05, y = cy + Math.sin(a) * d * 0.9;
        if (pass > 0) { x += P.lightX * R * 0.2 * pass; y -= R * 0.14 * pass * (1 - P.back * 1.2); }
        const rr = R * (pass === 0 ? 0.44 : pass === 1 ? 0.3 : 0.17) * (0.7 + 0.6 * r());
        ctx.fillStyle = css(col, pass === 2 ? 0.75 : 1); ctx.beginPath(); ctx.arc(x, y, rr, 0, HB.TAU); ctx.fill();
      }
    }
  }
  /* レトロなガス灯ふうの街灯 */
  HB.drawLamp = function (ctx, P, x, yBase, s, hz) {
    const H = 4.3 * s, col = P.far(P.shade(hex('#26342f'), 0.5), hz);
    ctx.fillStyle = css(col);
    ctx.fillRect(x - 0.09 * s, yBase - H, 0.18 * s, H);
    ctx.fillRect(x - 0.2 * s, yBase - 0.5 * s, 0.4 * s, 0.5 * s);
    ctx.fillRect(x - 0.42 * s, yBase - H + 0.02 * s, 0.84 * s, 0.07 * s);
    const lx = x, ly = yBase - H - 0.34 * s, on = P.lights;
    ctx.fillStyle = css(on > 0.3 ? mix([255, 240, 200], [255, 214, 140], 0.3) : P.far(P.shade(hex('#f3ecd8'), 0.85), hz));
    HB.poly(ctx, [[lx - 0.26 * s, ly - 0.30 * s], [lx + 0.26 * s, ly - 0.30 * s], [lx + 0.19 * s, ly + 0.34 * s], [lx - 0.19 * s, ly + 0.34 * s]]); ctx.fill();
    ctx.fillStyle = css(col);
    HB.poly(ctx, [[lx - 0.34 * s, ly - 0.30 * s], [lx + 0.34 * s, ly - 0.30 * s], [lx, ly - 0.62 * s]]); ctx.fill();
    ctx.fillRect(lx - 0.03 * s, ly - 0.74 * s, 0.06 * s, 0.14 * s);
    if (on > 0.3) { HB.glow(ctx, lx, ly, 1.3 * s, [255, 226, 160], 0.9 * on); HB.glow(ctx, lx, ly, 3.6 * s, [255, 200, 120], 0.28 * on); }
  };

  /* ---------- ホテル（左奥の大きな建物）---------- */
  function hotel(ctx, P) {
    const k = faceK(P), Z = 130, Z2 = 172, XL = -116, XR = -58, Y0 = HB.BANK.Y, hz = Z / 900, s = HB.cam.f / Z;
    const r = HB.rng(2020), L = P.lights;
    const floors = 9, fh = [5.2, 3.6, 3.6, 3.6, 3.6, 3.6, 3.6, 3.6, 4.0];
    let Ytop = Y0; fh.forEach(v => { Ytop += v; });
    /* 側面（右側・奥へ） */
    (function side() {
      const a = q(XR, Ytop, Z), b = q(XR, Ytop, Z2), c = q(XR, Y0, Z2), d = q(XR, Y0, Z);
      const g = ctx.createLinearGradient(a[0], 0, b[0], 0);
      g.addColorStop(0, css(P.far(P.shade(MAT.hotel, k.R), hz))); g.addColorStop(1, css(P.far(P.shade(MAT.hotel, k.R * 0.9), hz + 0.07)));
      ctx.fillStyle = g; HB.poly(ctx, [a, b, c, d]); ctx.fill();
      let y = Y0;
      for (let fl = 0; fl < floors; fl++) {
        for (let cidx = 0; cidx < 6; cidx++) {
          const z0 = Z + 3.2 + cidx * 6.4, z1 = z0 + 3.0, ya = y + fh[fl] * 0.30, yb = y + fh[fl] * 0.80;
          const p0 = q(XR, yb, z0), p1 = q(XR, yb, z1), p2 = q(XR, ya, z1), p3 = q(XR, ya, z0);
          const lit = L > 0.3 && r() < 0.5 * L;
          ctx.fillStyle = lit ? css([255, 214, 140]) : css(P.far(mix(HB.scl(P.skyMid, 0.5), [25, 32, 42], 0.4), hz));
          HB.poly(ctx, [p0, p1, p2, p3]); ctx.fill();
        }
        y += fh[fl];
      }
      const e = q(XR, Ytop - 4, Z), f2 = q(XR, Ytop - 4, Z2);
      ctx.fillStyle = css(P.far(P.shade(MAT.cream, k.R), hz), 0.9); HB.poly(ctx, [a, b, f2, e]); ctx.fill();
    })();
    /* 正面 */
    const xa = HB.px3(XL, Z), xb = HB.px3(XR, Z), yb = HB.py3(Y0, Z), yt = HB.py3(Ytop, Z);
    const body = P.far(P.shade(MAT.hotel, k.front), hz), cream = P.far(P.shade(MAT.cream, k.front), hz);
    const g = ctx.createLinearGradient(0, yt, 0, yb);
    g.addColorStop(0, css(mix(body, [255, 255, 255], 0.05))); g.addColorStop(1, css(HB.scl(body, 0.9)));
    ctx.fillStyle = g; ctx.fillRect(xa, yt, xb - xa, yb - yt);
    /* タイルの目地 */
    ctx.fillStyle = css([0, 0, 0], 0.07);
    for (let y = yt; y < yb; y += 2.2) ctx.fillRect(xa, y, xb - xa, 0.5);
    let y = Y0;
    const bay = 4.0, nb = Math.round((XR - XL) / bay);
    for (let fl = 0; fl < floors; fl++) {
      const yA = HB.py3(y, Z), yB = HB.py3(y + fh[fl], Z);
      if (fl === 0) {
        ctx.fillStyle = css(cream); ctx.fillRect(xa, yB, xb - xa, yA - yB);
        for (let b = 0; b < nb; b++) {
          const x = xa + (b + 0.18) * bay * s, w = bay * 0.64 * s, hh = (yA - yB) * 0.78;
          ctx.fillStyle = L > 0.3 ? css([255, 206, 130]) : css(P.far(P.shade(hex('#33414d'), 0.5), hz));
          ctx.beginPath(); ctx.moveTo(x, yA); ctx.lineTo(x, yA - hh + w / 2); ctx.arc(x + w / 2, yA - hh + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, yA); ctx.closePath(); ctx.fill();
        }
      } else {
        if (fl === floors - 1) { ctx.fillStyle = css(cream); ctx.fillRect(xa, yB, xb - xa, yA - yB); }
        for (let b = 0; b < nb; b++) {
          const w = 2.0 * s, hh = (fl === floors - 1 ? 1.5 : 2.0) * s, x = xa + (b + 0.5) * bay * s - w / 2, yy = yB + (yA - yB) * 0.24;
          win(ctx, P, x, yy, w, hh, hz, L > 0.3 && r() < 0.55 * L, fl !== floors - 1);
        }
      }
      y += fh[fl];
    }
    /* 軒（緑青色）と影 */
    ctx.fillStyle = css(P.far(P.shade(hex('#5f9a86'), k.top), hz)); ctx.fillRect(xa - 2, yt - 3.2, xb - xa + 5, 4.2);
    ctx.fillStyle = css([0, 0, 0], 0.22); ctx.fillRect(xa, yt + 1, xb - xa, 2.4);
    ctx.fillStyle = css(HB.scl(body, 0.7)); ctx.fillRect(xb - 1.2, yt, 1.2, yb - yt);
    if (L > 0.3) {   // ライトアップ
      const u = ctx.createLinearGradient(0, yb, 0, yt);
      u.addColorStop(0, css([255, 190, 110], 0.42 * L)); u.addColorStop(0.6, css([255, 180, 100], 0.10 * L)); u.addColorStop(1, css([255, 180, 100], 0));
      ctx.fillStyle = u; ctx.fillRect(xa, yt, xb - xa, yb - yt);
    }
    HB.applyGrain(ctx, xa, yt, xb - xa, yb - yt, 0.10, 0.5);
  }

  /* ---------- 赤レンガの旧税関ふう ---------- */
  function customs(ctx, P) {
    const k = faceK(P), Z = 95, Z2 = 124, XL = 30, XR = 74, Y0 = HB.BANK.Y, hz = Z / 900, s = HB.cam.f / Z;
    const r = HB.rng(1912), L = P.lights, Ye = Y0 + 8.6, Yr = Y0 + 12.4;
    const brickF = P.far(P.shade(MAT.brick, k.front), hz), brickS = P.far(P.shade(MAT.brick, k.L), hz + 0.02);
    const white = P.far(P.shade(MAT.cream, k.front), hz), slate = P.far(P.shade(MAT.slate, k.top * 0.9), hz), slateD = P.far(P.shade(MAT.slate, k.L * 0.8), hz);
    const xa = HB.px3(XL, Z), xb = HB.px3(XR, Z), yb = HB.py3(Y0, Z), ye = HB.py3(Ye, Z), yr = HB.py3(Yr, Z);
    /* 側面（左・奥へ） */
    const a = q(XL, Ye, Z), b = q(XL, Ye, Z2), c = q(XL, Y0, Z2), d = q(XL, Y0, Z);
    ctx.fillStyle = css(brickS); HB.poly(ctx, [a, b, c, d]); ctx.fill();
    for (let fl = 0; fl < 2; fl++) for (let i = 0; i < 4; i++) {
      const z0 = Z + 3 + i * 7, z1 = z0 + 2.6, ya = Y0 + 1.2 + fl * 4.3, yb2 = ya + 2.5;
      ctx.fillStyle = css(P.far(P.shade(MAT.cream, k.L), hz));
      HB.poly(ctx, [q(XL, yb2 + 0.25, z0 - 0.3), q(XL, yb2 + 0.25, z1 + 0.3), q(XL, ya - 0.2, z1 + 0.3), q(XL, ya - 0.2, z0 - 0.3)]); ctx.fill();
      ctx.fillStyle = (L > 0.3 && r() < 0.6) ? css([255, 210, 135]) : css(P.far(mix(HB.scl(P.skyMid, 0.45), [25, 30, 40], 0.4), hz));
      HB.poly(ctx, [q(XL, yb2, z0), q(XL, yb2, z1), q(XL, ya, z1), q(XL, ya, z0)]); ctx.fill();
    }
    ctx.fillStyle = css(slateD); HB.poly(ctx, [a, b, q(XL + 5, Yr, Z2 - 5), q(XL + 6, Yr, Z + 4)]); ctx.fill();
    /* 正面のレンガ */
    const g = ctx.createLinearGradient(0, ye, 0, yb);
    g.addColorStop(0, css(mix(brickF, [255, 255, 255], 0.04))); g.addColorStop(1, css(HB.scl(brickF, 0.88)));
    ctx.fillStyle = g; ctx.fillRect(xa, ye, xb - xa, yb - ye);
    ctx.fillStyle = css([0, 0, 0], 0.10); for (let y = ye; y < yb; y += 1.5) ctx.fillRect(xa, y, xb - xa, 0.45);
    ctx.fillStyle = css([255, 230, 210], 0.05);
    for (let i = 0; i < 500; i++) ctx.fillRect(xa + r() * (xb - xa), ye + r() * (yb - ye), 3 + r() * 3, 1.1);
    /* 白い花こう岩の帯 */
    ctx.fillStyle = css(white);
    ctx.fillRect(xa, ye - 0.5, xb - xa, 2.6); ctx.fillRect(xa, HB.py3(Y0 + 4.3, Z) - 1, xb - xa, 2.2); ctx.fillRect(xa, yb - 7, xb - xa, 7);
    ctx.fillStyle = css([0, 0, 0], 0.16); ctx.fillRect(xa, ye + 2.1, xb - xa, 1.6);
    /* 窓 */
    const bay = 4.0, nb = Math.round((XR - XL) / bay);
    for (let i = 0; i < nb; i++) {
      const cx = xa + (i + 0.5) * bay * s;
      for (let fl = 0; fl < 2; fl++) {
        const w = 1.55 * s, hh = (fl === 0 ? 2.7 : 2.3) * s, x = cx - w / 2, yy = HB.py3(Y0 + (fl === 0 ? 3.75 : 7.9), Z);
        const lit = L > 0.3 && r() < 0.65 * L;
        ctx.fillStyle = css(white);
        if (fl === 0) { ctx.beginPath(); ctx.moveTo(x - 1.4, yy + hh + 1); ctx.lineTo(x - 1.4, yy + w / 2); ctx.arc(cx, yy + w / 2, w / 2 + 1.4, Math.PI, 0); ctx.lineTo(x + w + 1.4, yy + hh + 1); ctx.closePath(); ctx.fill(); }
        else ctx.fillRect(x - 1.3, yy - 1.6, w + 2.6, hh + 3.2);
        const gg = ctx.createLinearGradient(0, yy, 0, yy + hh);
        if (lit) { gg.addColorStop(0, css([255, 228, 165])); gg.addColorStop(1, css([255, 188, 110])); }
        else { gg.addColorStop(0, css(P.far(mix(HB.scl(P.skyMid, 0.5), [22, 30, 40], 0.4), hz))); gg.addColorStop(1, css(P.far(mix(HB.scl(P.skyLow, 0.7), [40, 50, 60], 0.4), hz))); }
        ctx.fillStyle = gg;
        if (fl === 0) { ctx.beginPath(); ctx.moveTo(x, yy + hh); ctx.lineTo(x, yy + w / 2); ctx.arc(cx, yy + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, yy + hh); ctx.closePath(); ctx.fill(); }
        else ctx.fillRect(x, yy, w, hh);
        ctx.fillStyle = css(white, 0.85); ctx.fillRect(cx - 0.4, yy + (fl === 0 ? 3 : 0), 0.8, hh - (fl === 0 ? 3 : 0)); ctx.fillRect(x, yy + hh * 0.5, w, 0.7);
      }
    }
    /* 屋根（スレート）と明かり窓 */
    ctx.fillStyle = css(slate); HB.poly(ctx, [[xa - 2, ye], [xb + 40, ye], [xb + 40, yr], [HB.px3(XL + 6, Z + 4), yr]]); ctx.fill();
    ctx.fillStyle = css([255, 255, 255], 0.06); for (let y = yr; y < ye; y += 2.4) ctx.fillRect(xa - 2, y, xb - xa + 42, 0.6);
    ctx.fillStyle = css([0, 0, 0], 0.25); ctx.fillRect(xa + 14, yr - 0.5, xb - xa, 1.4);
    for (let i = 1; i < nb; i += 3) {
      const cx = xa + (i + 0.5) * bay * s, w = 2.0 * s, t = ye - 3.3 * s;
      ctx.fillStyle = css(brickF); ctx.fillRect(cx - w / 2, t + w * 0.4, w, ye - t - w * 0.4);
      ctx.fillStyle = css(slate); HB.poly(ctx, [[cx - w / 2 - 2, t + w * 0.45], [cx, t - 3], [cx + w / 2 + 2, t + w * 0.45]]); ctx.fill();
      ctx.fillStyle = (L > 0.3) ? css([255, 214, 140]) : css(P.far(P.shade(hex('#2c3742'), 0.5), hz));
      ctx.beginPath(); ctx.arc(cx, t + w * 0.72, w * 0.22, 0, HB.TAU); ctx.fill();
    }
    /* 煙突 */
    [0.22, 0.66].forEach(u => { const cx = lerp(xa, xb, u); ctx.fillStyle = css(brickF); ctx.fillRect(cx, yr - 12, 7, 14); ctx.fillStyle = css(white); ctx.fillRect(cx - 1, yr - 13.5, 9, 2.4); });
    ctx.fillStyle = css(HB.scl(brickF, 0.72)); ctx.fillRect(xa, ye, 1.4, yb - ye);
    if (L > 0.3) {
      const u = ctx.createLinearGradient(0, yb, 0, ye);
      u.addColorStop(0, css([255, 186, 110], 0.5 * L)); u.addColorStop(1, css([255, 180, 100], 0.06 * L));
      ctx.fillStyle = u; ctx.fillRect(xa, ye, xb - xa, yb - ye);
    }
    HB.applyGrain(ctx, xa, yr - 14, xb - xa + 40, yb - yr + 14, 0.10, 0.5);
  }

  /* ---------- 高層タワー（右奥・遠い）---------- */
  function tower(ctx, P) {
    const k = faceK(P), Z = 300, Z2 = 326, XL = 138, XR = 164, Y0 = HB.BANK.Y, YT = Y0 + 103, hz = 0.36, L = P.lights;
    const r = HB.rng(31);
    const xa = HB.px3(XL, Z), xb = HB.px3(XR, Z), yb = HB.py3(Y0, Z), yt = HB.py3(YT, Z), xs = HB.px3(XL, Z2);
    const glassF = P.far(P.shade(hex('#5d7689'), k.front), hz), glassS = P.far(P.shade(hex('#5d7689'), k.L), hz + 0.03);
    const rib = P.far(P.shade(hex('#e3e6e6'), k.front), hz);
    ctx.fillStyle = css(glassS); HB.poly(ctx, [[xs, HB.py3(YT, Z2)], [xa, yt], [xa, yb], [xs, HB.py3(Y0, Z2)]]); ctx.fill();
    const g = ctx.createLinearGradient(xa, 0, xb, 0);
    g.addColorStop(0, css(mix(glassF, [255, 255, 255], 0.10))); g.addColorStop(1, css(HB.scl(glassF, 0.92)));
    ctx.fillStyle = g; ctx.fillRect(xa, yt, xb - xa, yb - yt);
    /* 空の映り込み */
    const sk = ctx.createLinearGradient(0, yt, 0, yb);
    sk.addColorStop(0, css(P.skyMid, 0.30)); sk.addColorStop(1, css(P.skyHor, 0.12));
    ctx.fillStyle = sk; ctx.fillRect(xa, yt, xb - xa, yb - yt);
    ctx.fillStyle = css(rib, 0.85);
    for (let i = 0; i <= 8; i++) ctx.fillRect(xa + (xb - xa) * i / 8 - 0.7, yt, 1.4, yb - yt);
    ctx.fillStyle = css([0, 0, 0], 0.16);
    for (let y = yt + 6; y < yb; y += 6.4) ctx.fillRect(xa, y, xb - xa, 0.9);
    if (L > 0.3) {
      for (let y = yt + 20; y < yb - 4; y += 6.4) for (let i = 0; i < 8; i++) {
        if (r() < 0.42 * L) { ctx.fillStyle = css(r() < 0.8 ? [255, 220, 150] : [220, 235, 255], 0.9); ctx.fillRect(xa + (xb - xa) * i / 8 + 1.6, y + 1.4, (xb - xa) / 8 - 3, 3.6); }
      }
    }
    /* 頂部（展望室の枠） */
    const yc = yt + 30;
    ctx.fillStyle = css(rib); ctx.fillRect(xa - 3, yt - 2, xb - xa + 6, 5); ctx.fillRect(xa - 3, yt - 2, 5, 34); ctx.fillRect(xb - 2, yt - 2, 5, 34); ctx.fillRect(xa - 3, yc, xb - xa + 6, 3);
    ctx.fillStyle = L > 0.3 ? css([255, 226, 160]) : css(P.far(P.shade(hex('#2e4558'), 0.6), hz)); ctx.fillRect(xa + 3, yt + 14, xb - xa - 6, 12);
    ctx.fillStyle = css(rib, 0.9); for (let i = 1; i < 6; i++) ctx.fillRect(xa + (xb - xa) * i / 6 - 0.5, yt + 14, 1, 12);
    if (L > 0.3) { HB.glow(ctx, (xa + xb) / 2, yt + 20, 46, [255, 226, 170], 0.4 * L); HB.glow(ctx, xa, yt - 3, 5, [255, 110, 90], L); HB.glow(ctx, xb, yt - 3, 5, [255, 110, 90], L); }
  }

  /* ---------- 灯台（岸の先端: 左=赤, 右=白）---------- */
  HB.LIGHTHOUSE = [{ X: -24.3, Z: 157, red: true }, { X: 24.3, Z: 157, red: false }];
  function lighthouse(ctx, P, d) {
    const s = HB.cam.f / d.Z, b = q(d.X, HB.BANK.Y, d.Z), hz = d.Z / 900, H = 8.6 * s, R0 = 1.25 * s, R1 = 0.9 * s;
    const base = d.red ? hex('#d6453a') : hex('#f2f1ec');
    const g = ctx.createLinearGradient(b[0] - R0, 0, b[0] + R0, 0);
    const lx = P.lightX < 0 ? 0.25 : 0.75;
    g.addColorStop(0, css(P.far(P.shade(base, P.lightX < 0 ? 0.9 : 0.25), hz)));
    g.addColorStop(lx, css(P.far(P.shade(base, 0.95), hz)));
    g.addColorStop(1, css(P.far(P.shade(base, P.lightX < 0 ? 0.2 : 0.9), hz)));
    ctx.fillStyle = css(P.far(P.shade(MAT.concrete, 0.6), hz)); ctx.fillRect(b[0] - R0 * 1.5, b[1] - 0.7 * s, R0 * 3, 0.7 * s);
    ctx.fillStyle = g; HB.poly(ctx, [[b[0] - R0, b[1] - 0.7 * s], [b[0] + R0, b[1] - 0.7 * s], [b[0] + R1, b[1] - H], [b[0] - R1, b[1] - H]]); ctx.fill();
    ctx.fillStyle = css(P.far(P.shade(hex('#2b3138'), 0.5), hz));
    ctx.fillRect(b[0] - R1 * 1.5, b[1] - H - 0.25 * s, R1 * 3, 0.3 * s);
    ctx.fillRect(b[0] - 0.14 * s, b[1] - H * 0.35, 0.28 * s, 0.5 * s);
    /* 灯室とドーム */
    ctx.fillStyle = css(P.lights > 0.3 ? [255, 244, 200] : P.far(P.shade(hex('#bfd6e2'), 0.8), hz));
    ctx.fillRect(b[0] - R1 * 0.82, b[1] - H - 1.35 * s, R1 * 1.64, 1.1 * s);
    ctx.fillStyle = css(P.far(P.shade(hex('#2b3138'), 0.5), hz));
    ctx.fillRect(b[0] - 0.05 * s, b[1] - H - 1.35 * s, 0.1 * s, 1.1 * s);
    ctx.fillStyle = css(P.far(P.shade(d.red ? hex('#b53329') : hex('#5d8a9a'), 0.7), hz));
    ctx.beginPath(); ctx.moveTo(b[0] - R1 * 0.95, b[1] - H - 1.35 * s); ctx.quadraticCurveTo(b[0], b[1] - H - 2.6 * s, b[0] + R1 * 0.95, b[1] - H - 1.35 * s); ctx.closePath(); ctx.fill();
    ctx.fillRect(b[0] - 0.04 * s, b[1] - H - 2.5 * s, 0.08 * s, 0.6 * s);
  }
  HB.lighthousePos = function (i) {
    const d = HB.LIGHTHOUSE[i], s = HB.cam.f / d.Z, b = q(d.X, HB.BANK.Y, d.Z);
    return [b[0], b[1] - 8.6 * s - 0.8 * s];
  };

  /* ---------- 岸の本体 ---------- */
  function bank(ctx, P, sgn, x0, x1) {
    const B = HB.BANK, k = faceK(P), hz = 0.10, X = sgn * B.X, far = sgn * 600;
    /* 上面（プロムナードの舗装） */
    const a = q(X, B.Y, B.Z0), b = q(X, B.Y, B.Z1), c = q(far, B.Y, B.Z1), d = q(far, B.Y, B.Z0);
    const g = ctx.createLinearGradient(0, b[1], 0, a[1]);
    g.addColorStop(0, css(P.far(P.shade(hex('#cbbfa6'), k.top), hz + 0.12))); g.addColorStop(1, css(P.far(P.shade(hex('#c2b59b'), k.top), hz)));
    ctx.fillStyle = g; HB.poly(ctx, [a, b, c, d]); ctx.fill();
    ctx.strokeStyle = css([0, 0, 0], 0.08); ctx.lineWidth = 0.6;
    for (let z = B.Z0 + 4; z < B.Z1; z += 5 + (z - B.Z0) * 0.12) { const p0 = q(X, B.Y, z), p1 = q(far, B.Y, z); HB.line(ctx, p0[0], p0[1], p1[0], p1[1]); }
    stoneSide(ctx, P, X, hz);
    /* 正面 */
    const xa = sgn < 0 ? x0 - 10 : a[0], xb = sgn < 0 ? a[0] : x1 + 10;
    stoneFront(ctx, P, xa, xb, a[1], HB.BACK_WL, sgn < 0 ? 5 : 6, hz);
    /* 係船柱 */
    for (let i = 0; i < 9; i++) {
      const Xb = X + sgn * (3 + i * 7), p = q(Xb, B.Y, B.Z0 + 0.6), s = HB.cam.f / B.Z0;
      ctx.fillStyle = css(P.far(P.shade(hex('#2c2f33'), 0.5), hz));
      ctx.fillRect(p[0] - 0.22 * s, p[1] - 0.55 * s, 0.44 * s, 0.55 * s); ctx.fillRect(p[0] - 0.36 * s, p[1] - 0.72 * s, 0.72 * s, 0.22 * s);
    }
  }

  HB.buildTown = function (P) {
    const v = HB.view, L = HB.layer(v.x0 - 40, -412, v.x1 + 40, HB.BACK_WL + 1), ctx = L.ctx, B = HB.BANK;
    const x0 = L.x0, x1 = L.x0 + L.w;
    tower(ctx, P);
    hotel(ctx, P);
    bank(ctx, P, -1, x0, x1); bank(ctx, P, 1, x0, x1);
    customs(ctx, P);
    /* 奥へ並ぶ街灯（岸の先へ向かって小さくなる） */
    [-1, 1].forEach(sg => {
      for (let z = 150; z >= 92; z -= 14.5) {
        const p = q(sg * (B.X + 1.4), B.Y, z);
        HB.drawLamp(ctx, P, p[0], p[1], HB.cam.f / z, z / 900);
      }
    });
    lighthouse(ctx, P, HB.LIGHTHOUSE[0]); lighthouse(ctx, P, HB.LIGHTHOUSE[1]);
    /* 並木 */
    const trees = [[-33, 96, 6.5], [-41, 104, 7.5], [-50, 112, 8], [-36, 88.5, 5.2], [-47, 90, 6.2], [-55, 96, 7], [-64, 100, 7.5], [-75, 92, 6.5],
      [36, 89, 4.6], [28.6, 118, 6], [29.2, 136, 6.5], [83, 90, 6], [-29, 126, 6.5], [-29.5, 142, 6]];
    trees.sort((a, b) => b[1] - a[1]);
    trees.forEach((t, i) => tree(ctx, P, t[0], t[1], t[2], 100 + i * 7));
    [[-30, 87], [-43, 87], [-58, 87], [-72, 87], [31, 87], [46, 87], [61, 87], [76, 87]].forEach(t => {
      const p = q(t[0], B.Y, t[1]); HB.drawLamp(ctx, P, p[0], p[1], HB.cam.f / t[1], t[1] / 900);
    });
    return L;
  };

  /* 奥へ伸びる岸壁の、水に映る暗い帯（水面パスで描く） */
  HB.drawBankWet = function (ctx, P) {
    const B = HB.BANK, c = P.shade(HB.scl(MAT.stone, 0.4), 0.3);
    [-1, 1].forEach(sg => {
      const X = sg * B.X, a = q(X, 0, B.Z0), b = q(X, 0, B.Z1), a2 = q(X, -B.Y * 0.9, B.Z0), b2 = q(X, -B.Y * 0.9, B.Z1);
      const g = ctx.createLinearGradient(0, b[1], 0, a2[1]);
      g.addColorStop(0, css(c, 0.5)); g.addColorStop(1, css(c, 0.0));
      ctx.fillStyle = g; HB.poly(ctx, [a, b, b2, a2]); ctx.fill();
    });
  };
})();
