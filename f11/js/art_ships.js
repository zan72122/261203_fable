/* はねばし — 船（真後ろ／真正面から見た姿）: 漁船・ヨット・観光船・タグボート。すべてコードで描く */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, lerp = HB.lerp, clamp = HB.clamp, MAT = HB.MAT;

  function kF(P) { return lerp(0.82, 0.24, P.back); }
  /* 左右で明暗のつく面 */
  function lr(ctx, P, x0, x1, base, k) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0), a = P.shade(base, clamp(k + 0.16 * -P.lightX, 0.05, 1)), b = P.shade(base, clamp(k + 0.16 * P.lightX, 0.05, 1));
    g.addColorStop(0, css(a)); g.addColorStop(1, css(b)); return g;
  }
  function glass(ctx, P, x, y, w, h, lit) {
    if (lit) {
      const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, css([255, 196, 110])); g.addColorStop(1, css([255, 232, 170]));
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    } else {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, css(mix(HB.scl(P.skyLow, 0.55), [18, 28, 38], 0.45))); g.addColorStop(1, css(mix(HB.scl(P.skyTop, 0.6), [14, 22, 32], 0.4)));
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = css([255, 255, 255], 0.18); HB.poly(ctx, [[x + w * 0.12, y + h], [x + w * 0.38, y + h], [x + w * 0.2, y], [x, y], [x, y + h * 0.3]]); ctx.fill();
    }
  }
  function tube(ctx, P, pts, w, col) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = css(P.shade(HB.scl(col, 0.6), 0.5)); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
    ctx.strokeStyle = css(P.shade(col, 0.95)); ctx.lineWidth = w * 0.45; ctx.beginPath(); ctx.moveTo(pts[0][0] - w * 0.12, pts[0][1] + w * 0.12);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] - w * 0.12, pts[i][1] + w * 0.12); ctx.stroke();
  }
  function lamp(ctx, P, x, y, r, col) {
    ctx.fillStyle = css(P.lights > 0.3 ? col : P.shade(HB.scl(col, 0.8), 0.8)); ctx.beginPath(); ctx.arc(x, y, r, 0, HB.TAU); ctx.fill();
    if (P.lights > 0.3) HB.glow(ctx, x, y, r * 7, col, 0.8 * P.lights);
  }
  /* 小さな人（上半身） */
  function passenger(ctx, P, x, y, s, shirt, skin, hair, wave) {
    const k = kF(P);
    ctx.fillStyle = css(P.shade(shirt, k)); HB.rr(ctx, x - 0.2 * s, y, 0.4 * s, 0.55 * s, 0.12 * s); ctx.fill();
    if (wave) { ctx.strokeStyle = css(P.shade(shirt, k)); ctx.lineWidth = 0.1 * s; ctx.lineCap = 'round'; HB.line(ctx, x + 0.16 * s, y + 0.45 * s, x + 0.36 * s, y + 0.86 * s); ctx.fillStyle = css(P.shade(skin, k)); ctx.beginPath(); ctx.arc(x + 0.38 * s, y + 0.92 * s, 0.065 * s, 0, HB.TAU); ctx.fill(); }
    ctx.fillStyle = css(P.shade(skin, k)); ctx.beginPath(); ctx.arc(x, y + 0.72 * s, 0.17 * s, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css(P.shade(hair, k)); ctx.beginPath(); ctx.arc(x, y + 0.76 * s, 0.175 * s, 0, Math.PI); ctx.fill();
  }
  function pennants(ctx, P, x0, y0, x1, y1, n, seed, lantern) {
    const cols = [hex('#e8483a'), hex('#f6c531'), hex('#3d8fd9'), hex('#4fae5b'), hex('#f3f1ea'), hex('#ee7fae')], r = HB.rng(seed);
    ctx.strokeStyle = css(P.shade(hex('#4b5158'), 0.6)); ctx.lineWidth = 0.025;
    const sag = 0.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - sag * 2, x1, y1); ctx.stroke();
    for (let i = 1; i <= n; i++) {
      const u = i / (n + 1), x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * (x0 + x1) / 2 + u * u * x1, y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * ((y0 + y1) / 2 - sag * 2) + u * u * y1;
      if (lantern) {
        const g = ctx.createRadialGradient(x, y - 0.2, 0.02, x, y - 0.2, 0.2);
        g.addColorStop(0, css([255, 244, 200])); g.addColorStop(1, css([255, 150, 70]));
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 0.2, 0.15, 0.19, 0, 0, HB.TAU); ctx.fill();
        ctx.fillStyle = css([60, 30, 20]); ctx.fillRect(x - 0.07, y - 0.03, 0.14, 0.035); ctx.fillRect(x - 0.07, y - 0.41, 0.14, 0.035);
        HB.glow(ctx, x, y - 0.2, 0.75, [255, 170, 80], 0.6);
      } else {
        const c = cols[(r() * cols.length) | 0], sw = 0.06 * (r() - 0.5);
        ctx.fillStyle = css(P.shade(c, kF(P) + 0.1)); HB.poly(ctx, [[x - 0.17, y], [x + 0.17, y], [x + sw, y - 0.42]]); ctx.fill();
      }
    }
  }

  /* 船体の断面（水線より上）。wD=甲板の半幅, yD=舷の高さ, wW=水線の半幅 */
  function hullPath(ctx, wD, yD, wW, bowRise) {
    ctx.beginPath(); ctx.moveTo(-wD, yD);
    if (bowRise) ctx.quadraticCurveTo(0, yD + bowRise * 2, wD, yD); else ctx.lineTo(wD, yD);
    ctx.bezierCurveTo(wD * 0.99, yD * 0.5, wW * 1.04, 0.2, wW * 0.9, -0.7);
    ctx.lineTo(-wW * 0.9, -0.7);
    ctx.bezierCurveTo(-wW * 1.04, 0.2, -wD * 0.99, yD * 0.5, -wD, yD); ctx.closePath();
  }

  /* ---------- 1) 漁船（後ろ姿）---------- */
  function fishing(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f3f1ea');
    /* マスト（門形）とアンテナ */
    tube(ctx, P, [[-0.85, 3.2], [-0.12, 7.7]], 0.11, hex('#e9e6dc')); tube(ctx, P, [[0.85, 3.2], [0.12, 7.7]], 0.11, hex('#e9e6dc'));
    tube(ctx, P, [[0, 7.4], [0, 9.3]], 0.09, hex('#e9e6dc')); tube(ctx, P, [[-1.25, 6.5], [1.25, 6.5]], 0.07, hex('#e9e6dc'));
    tube(ctx, P, [[-0.5, 5.0], [0.5, 5.0]], 0.06, hex('#e9e6dc'));
    ctx.strokeStyle = css(P.shade(hex('#3a4046'), 0.5)); ctx.lineWidth = 0.02; HB.line(ctx, -0.62, 3.3, -0.75, 6.2); HB.line(ctx, 0.5, 3.3, 0.55, 5.6);
    pennants(ctx, P, 0, 9.2, -1.85, 1.5, 7, 3); pennants(ctx, P, 0, 9.2, 1.85, 1.5, 7, 5);
    lamp(ctx, P, 0, 9.36, 0.08, [255, 255, 235]); lamp(ctx, P, -1.25, 6.56, 0.06, [255, 240, 200]); lamp(ctx, P, 1.25, 6.56, 0.06, [255, 240, 200]);
    /* 操舵室 */
    ctx.fillStyle = lr(ctx, P, -1.1, 1.1, white, k); HB.rr(ctx, -1.1, 1.2, 2.2, 2.05, 0.16); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#2f6fb0'), k)); ctx.fillRect(-1.1, 2.05, 2.2, 0.1);
    ctx.fillStyle = css(P.shade(hex('#d9d6cc'), k * 0.8)); ctx.fillRect(-0.36, 1.25, 0.72, 1.72);
    ctx.fillStyle = css([0, 0, 0], 0.2); ctx.fillRect(-0.36, 1.25, 0.03, 1.72); ctx.fillRect(0.33, 1.25, 0.03, 1.72);
    glass(ctx, P, -0.2, 2.35, 0.4, 0.42, L); glass(ctx, P, -0.98, 2.3, 0.5, 0.52, L); glass(ctx, P, 0.48, 2.3, 0.5, 0.52, L);
    ctx.fillStyle = css(P.shade(hex('#c9a13a'), k)); ctx.beginPath(); ctx.arc(0.22, 2.0, 0.045, 0, HB.TAU); ctx.fill();
    /* 屋根・レーダー・探照灯 */
    ctx.fillStyle = css(P.shade(hex('#dcd9cf'), Math.min(1, k + 0.1))); HB.rr(ctx, -1.25, 3.2, 2.5, 0.14, 0.05); ctx.fill();
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-0.09, 3.34, 0.18, 0.34); HB.rr(ctx, -0.62, 3.66, 1.24, 0.13, 0.06); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#3a4046'), 0.6)); HB.rr(ctx, 0.68, 3.34, 0.3, 0.26, 0.06); ctx.fill();
    ctx.fillStyle = css(L ? [255, 250, 220] : P.shade(hex('#cfe2ee'), 0.9)); ctx.beginPath(); ctx.arc(0.83, 3.47, 0.09, 0, HB.TAU); ctx.fill();
    /* 甲板の荷: 魚箱・網・浮き */
    const crate = [hex('#2f7fc2'), hex('#2a9d8f'), hex('#e9c531')];
    [[-1.55, 1.3, 0], [-1.0, 1.3, 1], [-1.3, 1.68, 2], [-1.6, 1.68, 0]].forEach(q => {
      ctx.fillStyle = css(P.shade(crate[q[2]], k)); ctx.fillRect(q[0], q[1], 0.5, 0.36);
      ctx.fillStyle = css([0, 0, 0], 0.2); ctx.fillRect(q[0], q[1], 0.5, 0.04); ctx.fillRect(q[0] + 0.08, q[1] + 0.12, 0.34, 0.05);
      ctx.fillStyle = css([255, 255, 255], 0.25); ctx.fillRect(q[0], q[1] + 0.32, 0.5, 0.04);
    });
    ctx.fillStyle = css(P.shade(hex('#3f8a5a'), k * 0.9)); ctx.beginPath(); ctx.ellipse(1.1, 1.52, 0.62, 0.36, 0, 0, HB.TAU); ctx.fill();
    ctx.strokeStyle = css(P.shade(hex('#2c6a44'), k * 0.8)); ctx.lineWidth = 0.03;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(0.75 + i * 0.12, 1.5, 0.3, 0.3, 2.6); ctx.stroke(); }
    [[0.7, 1.82], [1.02, 1.9], [1.36, 1.8], [1.56, 1.6]].forEach(q => { const g = ctx.createRadialGradient(q[0] - 0.04, q[1] + 0.05, 0.01, q[0], q[1], 0.13); g.addColorStop(0, css(P.shade(hex('#ffb05a'), 1))); g.addColorStop(1, css(P.shade(hex('#e3672a'), k))); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q[0], q[1], 0.13, 0, HB.TAU); ctx.fill(); });
    /* 船体（白いFRP・青い帯・赤い船底） */
    hullPath(ctx, 1.92, 1.28, 1.72, 0);
    let g = ctx.createLinearGradient(0, 1.28, 0, -0.5);
    g.addColorStop(0, css(P.shade(white, Math.min(1, k + 0.1)))); g.addColorStop(0.7, css(P.shade(hex('#d9d6cc'), k * 0.85))); g.addColorStop(1, css(P.shade(hex('#b9b6ac'), k * 0.6)));
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    ctx.fillStyle = css(P.shade(hex('#2f6fb0'), k)); ctx.fillRect(-2.2, 0.9, 4.4, 0.2);
    ctx.fillStyle = css(P.shade(hex('#b03a2c'), k * 0.8)); ctx.fillRect(-2.2, -0.8, 4.4, 0.95);
    ctx.fillStyle = css([0, 0, 0], 0.16); ctx.fillRect(-2.2, 0.13, 4.4, 0.04);
    const sh = ctx.createLinearGradient(-2, 0, 2, 0); sh.addColorStop(0, css([0, 0, 0], P.lightX > 0 ? 0.2 : 0)); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, css([0, 0, 0], P.lightX > 0 ? 0 : 0.2));
    ctx.fillStyle = sh; ctx.fillRect(-2.2, -0.8, 4.4, 2.2);
    ctx.restore();
    ctx.fillStyle = css(P.shade(hex('#2b3036'), 0.6)); HB.rr(ctx, -2.0, 1.22, 4.0, 0.11, 0.05); ctx.fill();
    /* 船外機 */
    ctx.fillStyle = css(P.shade(hex('#3a4046'), k)); HB.rr(ctx, -0.3, 0.75, 0.6, 0.95, 0.14); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#5a626a'), k)); ctx.fillRect(-0.12, -0.3, 0.24, 1.1);
    ctx.fillStyle = css([255, 255, 255], 0.2); ctx.fillRect(-0.22, 1.45, 0.3, 0.06);
    /* 丸い防舷ブイ */
    [-1.62, 1.62].forEach(x => {
      ctx.strokeStyle = css(P.shade(hex('#d9d2bd'), 0.7)); ctx.lineWidth = 0.03; HB.line(ctx, x, 1.25, x, 0.86);
      const gg = ctx.createRadialGradient(x - 0.08, 0.72, 0.02, x, 0.62, 0.27); gg.addColorStop(0, css(P.shade(hex('#ffb86a'), 1))); gg.addColorStop(1, css(P.shade(hex('#e0622a'), k)));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, 0.62, 0.26, 0, HB.TAU); ctx.fill();
    });
    lamp(ctx, P, 0, 3.12, 0.06, [255, 255, 235]);
  }

  /* ---------- 2) ヨット（正面）---------- */
  function yacht(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f6f5f0'), silver = hex('#cfd6dc');
    /* マスト・スプレッダー・シュラウド */
    ctx.strokeStyle = css(P.shade(hex('#6b747c'), 0.6)); ctx.lineWidth = 0.022;
    [[-1, 0], [1, 0]].forEach(q => { const sg = q[0]; ctx.beginPath(); ctx.moveTo(0, 14.9); ctx.lineTo(sg * 0.78, 10.5); ctx.lineTo(sg * 1.05, 6.5); ctx.lineTo(sg * 1.72, 1.25); ctx.stroke(); HB.line(ctx, 0, 10.6, sg * 1.05, 6.5); HB.line(ctx, 0, 6.6, sg * 1.72, 1.25); });
    tube(ctx, P, [[0.03, 1.9], [0.03, 15.0]], 0.17, silver);
    tube(ctx, P, [[-1.05, 6.5], [1.05, 6.5]], 0.06, silver); tube(ctx, P, [[-0.78, 10.5], [0.78, 10.5]], 0.055, silver);
    /* ブームと帆カバー（青） */
    ctx.fillStyle = lr(ctx, P, -0.36, 0.36, hex('#2c5fa8'), k); ctx.beginPath(); ctx.ellipse(0.03, 3.02, 0.34, 0.46, 0, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css([255, 255, 255], 0.18); ctx.beginPath(); ctx.ellipse(-0.08, 3.2, 0.1, 0.2, 0.3, 0, HB.TAU); ctx.fill();
    /* 巻いた前帆 */
    let g = ctx.createLinearGradient(-0.14, 0, 0.1, 0); g.addColorStop(0, css(P.shade(white, Math.min(1, k + 0.1)))); g.addColorStop(0.6, css(P.shade(hex('#dfe3e6'), k))); g.addColorStop(1, css(P.shade(hex('#2c5fa8'), k)));
    ctx.fillStyle = g; HB.poly(ctx, [[-0.14, 1.75], [0.08, 1.75], [0.02, 14.3], [-0.03, 14.3]]); ctx.fill();
    /* マストの先: 風見・風速計・灯り */
    ctx.strokeStyle = css(P.shade(hex('#3a4046'), 0.6)); ctx.lineWidth = 0.03; HB.line(ctx, 0.03, 15, 0.03, 15.55); HB.line(ctx, -0.3, 15.3, 0.36, 15.3);
    ctx.fillStyle = css(P.shade(MAT.red, 0.9)); HB.poly(ctx, [[0.36, 15.3], [0.14, 15.42], [0.14, 15.18]]); ctx.fill();
    lamp(ctx, P, 0.03, 15.62, 0.07, [255, 255, 235]);
    ctx.fillStyle = css(P.shade(MAT.red, k + 0.1)); HB.poly(ctx, [[-1.0, 6.42], [-1.0, 5.9], [-0.55, 6.16]]); ctx.fill();
    /* 舵をとる人 */
    passenger(ctx, P, 0.62, 1.9, 1.0, hex('#e8a93a'), hex('#f0c9a0'), hex('#3a2c22'), true);
    /* キャビン */
    ctx.fillStyle = lr(ctx, P, -1.2, 1.2, white, k); HB.poly(ctx, [[-1.22, 1.22], [1.22, 1.22], [0.98, 1.98], [-0.98, 1.98]]); ctx.fill();
    ctx.fillStyle = css([255, 255, 255], 0.5); ctx.fillRect(-0.98, 1.95, 1.96, 0.04);
    [[-0.92, -0.14], [0.14, 0.92]].forEach(q => { ctx.save(); HB.poly(ctx, [[q[0] - 0.08, 1.4], [q[1] + 0.08, 1.4], [q[1], 1.82], [q[0], 1.82]]); ctx.clip(); glass(ctx, P, -1.1, 1.4, 2.2, 0.44, L); ctx.restore(); });
    /* 船体（白・紺の線） */
    hullPath(ctx, 1.86, 1.16, 1.5, 0.17);
    g = ctx.createLinearGradient(-1.9, 0, 1.9, 0);
    const lit = P.shade(white, Math.min(1, k + 0.12)), shd = P.shade(hex('#c5ccd3'), k * 0.75);
    if (P.lightX < 0) { g.addColorStop(0, css(lit)); g.addColorStop(0.49, css(mix(lit, shd, 0.25))); g.addColorStop(0.51, css(mix(lit, shd, 0.7))); g.addColorStop(1, css(shd)); }
    else { g.addColorStop(0, css(shd)); g.addColorStop(0.49, css(mix(lit, shd, 0.7))); g.addColorStop(0.51, css(mix(lit, shd, 0.25))); g.addColorStop(1, css(lit)); }
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    ctx.strokeStyle = css(P.shade(hex('#1f3f78'), k)); ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(-1.9, 0.92); ctx.quadraticCurveTo(0, 1.26, 1.9, 0.92); ctx.stroke();
    ctx.fillStyle = css(P.shade(hex('#1f3f78'), k * 0.8)); ctx.fillRect(-2, -0.8, 4, 0.92);
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-2, 0.12, 4, 0.05);
    const dn = ctx.createLinearGradient(0, 1.3, 0, 0); dn.addColorStop(0, 'rgba(0,0,0,0)'); dn.addColorStop(1, css([0, 10, 30], 0.22)); ctx.fillStyle = dn; ctx.fillRect(-2, -0.8, 4, 2.2);
    ctx.restore();
    /* 船首のバウレール・いかり */
    tube(ctx, P, [[-0.72, 1.24], [-0.46, 2.02], [0.46, 2.02], [0.72, 1.24]], 0.05, hex('#e6ecf0'));
    tube(ctx, P, [[-0.6, 1.62], [0.6, 1.62]], 0.035, hex('#e6ecf0'));
    [-1.72, -1.3, 1.3, 1.72].forEach(x => tube(ctx, P, [[x, 1.14 + (1.86 - Math.abs(x)) * 0.1], [x, 1.86]], 0.035, hex('#e6ecf0')));
    ctx.strokeStyle = css(P.shade(hex('#e6ecf0'), 0.8)); ctx.lineWidth = 0.018; HB.line(ctx, -1.72, 1.84, -0.6, 1.95); HB.line(ctx, 1.72, 1.84, 0.6, 1.95);
    ctx.fillStyle = css(P.shade(hex('#8a949c'), k)); HB.poly(ctx, [[-0.16, 1.3], [0.16, 1.3], [0.08, 1.02], [0, 0.92], [-0.08, 1.02]]); ctx.fill();
    lamp(ctx, P, -0.5, 2.08, 0.055, [90, 255, 150]); lamp(ctx, P, 0.5, 2.08, 0.055, [255, 80, 60]);
  }

  /* ---------- 3) 観光船（後ろ姿）。夜はちょうちんが灯る ---------- */
  function cruiser(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f5f4ef');
    const shirts = [hex('#e8483a'), hex('#f6c531'), hex('#3d8fd9'), hex('#4fae5b'), hex('#ee7fae'), hex('#8e6fd0'), hex('#f08a3c')];
    const skins = [hex('#f0c9a0'), hex('#e8b88a'), hex('#f6d6b4')], hairs = [hex('#2e2620'), hex('#4a3526'), hex('#1e1c1c'), hex('#6b4a2e')];
    /* マスト・レーダー・旗 */
    tube(ctx, P, [[0, 6.1], [0, 9.8]], 0.12, hex('#eeeeea')); tube(ctx, P, [[-0.9, 8.3], [0.9, 8.3]], 0.06, hex('#eeeeea'));
    ctx.fillStyle = css(P.shade(white, k)); HB.rr(ctx, -0.7, 7.1, 1.4, 0.15, 0.07); ctx.fill(); ctx.fillRect(-0.08, 6.8, 0.16, 0.32);
    lamp(ctx, P, 0, 9.9, 0.08, [255, 255, 235]); lamp(ctx, P, -0.9, 8.36, 0.06, [255, 240, 200]); lamp(ctx, P, 0.9, 8.36, 0.06, [255, 240, 200]);
    pennants(ctx, P, 0, 9.7, -2.75, 6.25, 6, 13, L); pennants(ctx, P, 0, 9.7, 2.75, 6.25, 6, 17, L);
    /* 上のデッキ: 日よけ・柱・お客さん */
    [-2.5, -0.85, 0.85, 2.5].forEach(x => tube(ctx, P, [[x, 3.9], [x, 6.05]], 0.07, hex('#eeeeea')));
    [[-1.9, 0], [-1.25, 3], [-0.3, 5], [0.45, 1], [1.4, 4], [2.0, 6]].forEach((q, i) => passenger(ctx, P, q[0], 4.02, 1.05, shirts[q[1]], skins[i % 3], hairs[i % 4], i % 2 === 0));
    ctx.fillStyle = css(P.shade(hex('#2c5fa8'), k)); HB.poly(ctx, [[-2.9, 5.98], [2.9, 5.98], [2.6, 6.34], [-2.6, 6.34]]); ctx.fill();
    ctx.fillStyle = css(P.shade(white, k));
    for (let i = 0; i < 7; i++) { const x0 = -2.9 + i * 0.86 + 0.1, t0 = -2.6 + i * 0.77 + 0.1; HB.poly(ctx, [[x0, 5.98], [x0 + 0.43, 5.98], [t0 + 0.38, 6.34], [t0, 6.34]]); ctx.fill(); }
    ctx.fillStyle = css(P.shade(hex('#24508e'), k * 0.8));
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(-2.9 + 0.24 + i * 0.485, 5.98, 0.24, Math.PI, 0); ctx.fill(); }
    /* 上デッキの手すりと浮き輪 */
    tube(ctx, P, [[-2.85, 4.9], [2.85, 4.9]], 0.06, hex('#eeeeea')); tube(ctx, P, [[-2.85, 4.4], [2.85, 4.4]], 0.035, hex('#eeeeea'));
    [-1.6, 1.6].forEach(x => { ctx.strokeStyle = css(P.shade(hex('#f0652a'), k + 0.1)); ctx.lineWidth = 0.13; ctx.beginPath(); ctx.arc(x, 4.42, 0.3, 0, HB.TAU); ctx.stroke(); ctx.strokeStyle = css(P.shade(white, k)); ctx.lineWidth = 0.14; for (let a = 0; a < 4; a++) { ctx.beginPath(); ctx.arc(x, 4.42, 0.3, a * Math.PI / 2 + 0.55, a * Math.PI / 2 + 1.0); ctx.stroke(); } });
    ctx.fillStyle = css(P.shade(white, Math.min(1, k + 0.08))); HB.rr(ctx, -2.95, 3.78, 5.9, 0.2, 0.06); ctx.fill();
    ctx.fillStyle = css([0, 0, 0], 0.2); ctx.fillRect(-2.9, 3.72, 5.8, 0.07);
    /* 客室 */
    ctx.fillStyle = lr(ctx, P, -2.5, 2.5, white, k); ctx.fillRect(-2.5, 1.45, 5.0, 2.35);
    ctx.fillStyle = css(P.shade(hex('#2c5fa8'), k)); ctx.fillRect(-2.5, 2.02, 5.0, 0.12);
    glass(ctx, P, -2.3, 2.42, 1.5, 0.95, L); glass(ctx, P, 0.8, 2.42, 1.5, 0.95, L);
    ctx.fillStyle = css(P.shade(hex('#dedbd2'), k * 0.85)); ctx.fillRect(-0.55, 1.5, 1.1, 2.0);
    glass(ctx, P, -0.36, 2.5, 0.72, 0.8, L);
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-0.03, 2.5, 0.06, 0.8); ctx.fillRect(-1.58, 2.42, 0.05, 0.95); ctx.fillRect(1.53, 2.42, 0.05, 0.95);
    /* 後ろのデッキ: 手すり・お客さん */
    [[-2.1, 2], [-1.35, 0], [-0.75, 4], [0.7, 6], [1.3, 3], [2.05, 5]].forEach((q, i) => passenger(ctx, P, q[0], 1.6, 1.12, shirts[q[1]], skins[(i + 1) % 3], hairs[(i + 2) % 4], i % 3 === 0));
    tube(ctx, P, [[-2.8, 2.5], [2.8, 2.5]], 0.065, hex('#eeeeea')); tube(ctx, P, [[-2.8, 2.05], [2.8, 2.05]], 0.035, hex('#eeeeea'));
    for (let x = -2.8; x <= 2.81; x += 0.7) tube(ctx, P, [[x, 1.5], [x, 2.5]], 0.045, hex('#eeeeea'));
    /* 船体（紺と白） */
    hullPath(ctx, 2.92, 1.52, 2.66, 0);
    let g = ctx.createLinearGradient(0, 1.52, 0, -0.4);
    g.addColorStop(0, css(P.shade(hex('#2a4f8a'), Math.min(1, k + 0.1)))); g.addColorStop(1, css(P.shade(hex('#18335e'), k * 0.7)));
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-3.2, 1.1, 6.4, 0.42);
    ctx.fillStyle = css(P.shade(hex('#f6c531'), k)); ctx.fillRect(-3.2, 0.98, 6.4, 0.09);
    ctx.fillStyle = css(P.shade(hex('#b03a2c'), k * 0.8)); ctx.fillRect(-3.2, -0.8, 6.4, 0.95);
    const sh = ctx.createLinearGradient(-3, 0, 3, 0); sh.addColorStop(0, css([0, 0, 0], P.lightX > 0 ? 0.22 : 0)); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, css([0, 0, 0], P.lightX > 0 ? 0 : 0.22));
    ctx.fillStyle = sh; ctx.fillRect(-3.2, -0.8, 6.4, 2.4);
    ctx.restore();
    ctx.fillStyle = css(P.shade(hex('#20262c'), 0.6)); HB.rr(ctx, -3.0, 1.46, 6.0, 0.12, 0.05); ctx.fill();
    /* 乗り降りの台（木）・白い防舷材・船尾の旗 */
    ctx.fillStyle = css(P.shade(hex('#9a6f44'), k)); HB.rr(ctx, -2.2, 0.26, 4.4, 0.16, 0.05); ctx.fill();
    ctx.fillStyle = css([0, 0, 0], 0.25); ctx.fillRect(-2.2, 0.2, 4.4, 0.06);
    [-2.62, 2.62].forEach(x => { ctx.strokeStyle = css(P.shade(hex('#d9d2bd'), 0.7)); ctx.lineWidth = 0.03; HB.line(ctx, x, 1.5, x, 1.15); ctx.fillStyle = lr(ctx, P, x - 0.15, x + 0.15, white, k); HB.rr(ctx, x - 0.15, 0.42, 0.3, 0.76, 0.14); ctx.fill(); });
    tube(ctx, P, [[2.35, 1.5], [2.5, 3.5]], 0.045, hex('#eeeeea'));
    ctx.fillStyle = css(P.shade(white, k + 0.1)); HB.poly(ctx, [[2.5, 3.5], [3.3, 3.42], [3.28, 2.92], [2.46, 2.98]]); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#d6302a'), k + 0.1)); ctx.beginPath(); ctx.arc(2.88, 3.2, 0.16, 0, HB.TAU); ctx.fill();
    lamp(ctx, P, 0, 3.66, 0.06, [255, 255, 235]);
    if (L) { HB.glow(ctx, 0, 2.6, 3.4, [255, 200, 120], 0.22); HB.glow(ctx, 0, 5.0, 3.0, [255, 190, 110], 0.2); }
  }

  /* ---------- 4) タグボート（正面）---------- */
  function tug(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f3f2ec');
    /* マスト */
    tube(ctx, P, [[0, 5.0], [0, 9.6]], 0.14, hex('#e8e6de')); tube(ctx, P, [[-1.1, 8.2], [1.1, 8.2]], 0.07, hex('#e8e6de')); tube(ctx, P, [[-0.6, 7.0], [0.6, 7.0]], 0.06, hex('#e8e6de'));
    lamp(ctx, P, 0, 9.7, 0.08, [255, 255, 235]); lamp(ctx, P, 0, 8.9, 0.08, [255, 255, 235]); lamp(ctx, P, -1.1, 8.26, 0.06, [255, 240, 200]); lamp(ctx, P, 1.1, 8.26, 0.06, [255, 240, 200]);
    ctx.fillStyle = css(P.shade(white, k)); HB.rr(ctx, -0.75, 7.5, 1.5, 0.15, 0.07); ctx.fill();
    /* 煙突（朱色に白帯） */
    ctx.fillStyle = lr(ctx, P, -0.72, 0.72, hex('#e2572c'), k); HB.rr(ctx, -0.72, 4.9, 1.44, 2.2, 0.2); ctx.fill();
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-0.72, 6.05, 1.44, 0.3);
    ctx.fillStyle = css(P.shade(hex('#20242a'), 0.55)); HB.rr(ctx, -0.76, 6.72, 1.52, 0.42, 0.12); ctx.fill();
    /* 操舵室 */
    ctx.fillStyle = lr(ctx, P, -1.75, 1.75, white, k); HB.rr(ctx, -1.75, 2.3, 3.5, 2.8, 0.2); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#d6402f'), k)); ctx.fillRect(-1.75, 3.5, 3.5, 0.14);
    for (let i = 0; i < 5; i++) { const x = -1.56 + i * 0.64; glass(ctx, P, x, 3.92, 0.56, 0.86, L); }
    ctx.fillStyle = css(P.shade(hex('#d9d6cc'), Math.min(1, k + 0.08))); HB.rr(ctx, -1.95, 5.02, 3.9, 0.18, 0.06); ctx.fill();
    ctx.fillStyle = css([0, 0, 0], 0.2); ctx.fillRect(-1.75, 4.94, 3.5, 0.08);
    tube(ctx, P, [[-1.85, 5.2], [-1.85, 5.75], [1.85, 5.75], [1.85, 5.2]], 0.045, hex('#e8e6de'));
    /* 探照灯・汽笛 */
    ctx.fillStyle = css(P.shade(hex('#3a4046'), 0.6)); HB.rr(ctx, -1.4, 5.2, 0.36, 0.34, 0.08); ctx.fill();
    ctx.fillStyle = css(L ? [255, 250, 220] : P.shade(hex('#cfe2ee'), 0.9)); ctx.beginPath(); ctx.arc(-1.22, 5.37, 0.12, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#c9a13a'), k)); HB.poly(ctx, [[1.0, 5.3], [1.45, 5.22], [1.45, 5.52], [1.0, 5.44]]); ctx.fill(); HB.poly(ctx, [[1.0, 5.56], [1.36, 5.5], [1.36, 5.76], [1.0, 5.7]]); ctx.fill();
    lamp(ctx, P, -1.82, 4.5, 0.07, [90, 255, 150]); lamp(ctx, P, 1.82, 4.5, 0.07, [255, 80, 60]);
    /* 船体（黒・高い船首） */
    hullPath(ctx, 2.9, 2.15, 2.5, 0.2);
    let g = ctx.createLinearGradient(-2.9, 0, 2.9, 0);
    const lit = P.shade(hex('#3a4450'), Math.min(1, k + 0.15)), shd = P.shade(hex('#161b22'), k * 0.7);
    if (P.lightX < 0) { g.addColorStop(0, css(lit)); g.addColorStop(0.5, css(mix(lit, shd, 0.5))); g.addColorStop(1, css(shd)); }
    else { g.addColorStop(0, css(shd)); g.addColorStop(0.5, css(mix(lit, shd, 0.5))); g.addColorStop(1, css(lit)); }
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    ctx.fillStyle = css(P.shade(hex('#b03a2c'), k * 0.8)); ctx.fillRect(-3.2, -0.8, 6.4, 1.0);
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-3.2, 0.2, 6.4, 0.06);
    for (let i = 0; i < 4; i++) { ctx.fillRect(-0.06, 0.45 + i * 0.26, 0.12, 0.05); }
    ctx.restore();
    ctx.strokeStyle = css(P.shade(hex('#f0a22a'), k + 0.1)); ctx.lineWidth = 0.13; ctx.beginPath(); ctx.moveTo(-2.9, 2.15); ctx.quadraticCurveTo(0, 2.55, 2.9, 2.15); ctx.stroke();
    /* いかり */
    [-1.95, 1.95].forEach(x => { ctx.fillStyle = css(P.shade(hex('#0e1116'), 0.5)); ctx.beginPath(); ctx.ellipse(x, 1.62, 0.2, 0.26, 0, 0, HB.TAU); ctx.fill(); ctx.strokeStyle = css(P.shade(hex('#6f7a84'), k)); ctx.lineWidth = 0.07; ctx.lineCap = 'round'; HB.line(ctx, x, 1.7, x, 1.3); ctx.beginPath(); ctx.arc(x, 1.44, 0.17, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); });
    /* 船首の大きなゴムの防舷材と、つるしたタイヤ */
    g = ctx.createRadialGradient(-0.3, 2.05, 0.1, 0, 1.75, 1.3);
    g.addColorStop(0, css(P.shade(hex('#4a4f56'), Math.min(1, k + 0.15)))); g.addColorStop(1, css(P.shade(hex('#15181c'), k * 0.7)));
    ctx.fillStyle = g; HB.rr(ctx, -1.0, 1.0, 2.0, 1.55, 0.6); ctx.fill();
    ctx.strokeStyle = css([0, 0, 0], 0.35); ctx.lineWidth = 0.04; for (let i = -3; i <= 3; i++) HB.line(ctx, i * 0.26, 1.08, i * 0.26, 2.48);
    [[-2.35, 1.25], [-1.55, 0.95], [1.55, 0.95], [2.35, 1.25]].forEach(q => {
      ctx.strokeStyle = css(P.shade(hex('#8a8f96'), 0.6)); ctx.lineWidth = 0.035; HB.line(ctx, q[0], 2.15, q[0], q[1] + 0.3);
      ctx.strokeStyle = css(P.shade(hex('#23262b'), k + 0.1)); ctx.lineWidth = 0.2; ctx.beginPath(); ctx.arc(q[0], q[1], 0.3, 0, HB.TAU); ctx.stroke();
      ctx.strokeStyle = css([255, 255, 255], 0.14); ctx.lineWidth = 0.04; ctx.beginPath(); ctx.arc(q[0], q[1], 0.36, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
    });
    if (L) HB.glow(ctx, 0, 4.3, 3.0, [255, 200, 120], 0.2);
  }

  /* ---------- 1') 漁船（正面）: 朝、漁から帰ってくる ---------- */
  function fishingBow(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f3f1ea');
    /* 門形のマストとアンテナ・のぼり */
    tube(ctx, P, [[-0.85, 3.2], [-0.12, 7.7]], 0.11, hex('#e9e6dc')); tube(ctx, P, [[0.85, 3.2], [0.12, 7.7]], 0.11, hex('#e9e6dc'));
    tube(ctx, P, [[0, 7.4], [0, 9.3]], 0.09, hex('#e9e6dc')); tube(ctx, P, [[-1.25, 6.5], [1.25, 6.5]], 0.07, hex('#e9e6dc'));
    pennants(ctx, P, 0, 9.2, -1.8, 1.7, 7, 7); pennants(ctx, P, 0, 9.2, 1.8, 1.7, 7, 9);
    lamp(ctx, P, 0, 9.36, 0.08, [255, 255, 235]); lamp(ctx, P, -1.25, 6.56, 0.06, [255, 240, 200]); lamp(ctx, P, 1.25, 6.56, 0.06, [255, 240, 200]);
    /* 操舵室（正面の窓3つ・屋根の探照灯） */
    ctx.fillStyle = lr(ctx, P, -1.05, 1.05, white, k); HB.rr(ctx, -1.05, 1.45, 2.1, 1.85, 0.16); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#2f6fb0'), k)); ctx.fillRect(-1.05, 2.12, 2.1, 0.09);
    glass(ctx, P, -0.92, 2.34, 0.52, 0.6, L); glass(ctx, P, -0.26, 2.34, 0.52, 0.6, L); glass(ctx, P, 0.4, 2.34, 0.52, 0.6, L);
    ctx.fillStyle = css(P.shade(hex('#dcd9cf'), Math.min(1, k + 0.1))); HB.rr(ctx, -1.2, 3.25, 2.4, 0.14, 0.05); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#3a4046'), 0.6)); HB.rr(ctx, -0.18, 3.38, 0.36, 0.3, 0.08); ctx.fill();
    ctx.fillStyle = css(L ? [255, 250, 220] : P.shade(hex('#cfe2ee'), 0.9)); ctx.beginPath(); ctx.arc(0, 3.53, 0.11, 0, HB.TAU); ctx.fill();
    if (L) HB.glow(ctx, 0, 3.53, 1.6, [255, 250, 210], 0.5);
    /* 船首の手すり・漁の旗 */
    tube(ctx, P, [[-1.5, 1.42], [-1.5, 1.95], [1.5, 1.95], [1.5, 1.42]], 0.04, hex('#e6ecf0'));
    tube(ctx, P, [[0, 1.95], [0, 3.9]], 0.04, hex('#e6ecf0'));
    ctx.fillStyle = css(P.shade(hex('#e8483a'), k + 0.1)); HB.poly(ctx, [[0.02, 3.9], [0.9, 3.72], [0.02, 3.4]]); ctx.fill();
    /* 船体（正面: V字の船首・青い帯・赤い船底） */
    hullPath(ctx, 1.92, 1.36, 1.2, 0.16);
    let g = ctx.createLinearGradient(-1.9, 0, 1.9, 0);
    const lit = P.shade(white, Math.min(1, k + 0.12)), shd = P.shade(hex('#c5ccd3'), k * 0.75);
    if (P.lightX < 0) { g.addColorStop(0, css(lit)); g.addColorStop(0.49, css(mix(lit, shd, 0.25))); g.addColorStop(0.51, css(mix(lit, shd, 0.7))); g.addColorStop(1, css(shd)); }
    else { g.addColorStop(0, css(shd)); g.addColorStop(0.49, css(mix(lit, shd, 0.7))); g.addColorStop(0.51, css(mix(lit, shd, 0.25))); g.addColorStop(1, css(lit)); }
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    ctx.strokeStyle = css(P.shade(hex('#2f6fb0'), k)); ctx.lineWidth = 0.18; ctx.beginPath(); ctx.moveTo(-2, 0.98); ctx.quadraticCurveTo(0, 1.3, 2, 0.98); ctx.stroke();
    ctx.fillStyle = css(P.shade(hex('#b03a2c'), k * 0.8)); ctx.fillRect(-2.2, -0.8, 4.4, 0.95);
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-2.2, 0.13, 4.4, 0.05);
    ctx.restore();
    ctx.fillStyle = css(P.shade(hex('#2b3036'), 0.6)); HB.rr(ctx, -1.95, 1.3, 3.9, 0.1, 0.05); ctx.fill();
    [-1.62, 1.62].forEach(x => {
      ctx.strokeStyle = css(P.shade(hex('#d9d2bd'), 0.7)); ctx.lineWidth = 0.03; HB.line(ctx, x, 1.32, x, 0.9);
      const gg = ctx.createRadialGradient(x - 0.08, 0.76, 0.02, x, 0.66, 0.27); gg.addColorStop(0, css(P.shade(hex('#ffb86a'), 1))); gg.addColorStop(1, css(P.shade(hex('#e0622a'), k)));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, 0.66, 0.26, 0, HB.TAU); ctx.fill();
    });
    lamp(ctx, P, -0.5, 2.0, 0.055, [90, 255, 150]); lamp(ctx, P, 0.5, 2.0, 0.055, [255, 80, 60]);
  }

  /* ================= 横から見た姿（橋のたもとで待つ人の視点）。船首が +x ================= */
  function sideHull(ctx, P, x0, x1, ySt, yBow, rake, cTop, cBot, band, bandY) {
    const k = kF(P);
    ctx.beginPath(); ctx.moveTo(x0, ySt); ctx.quadraticCurveTo((x0 + x1) / 2, ySt + (yBow - ySt) * 0.25, x1, yBow);
    ctx.quadraticCurveTo(x1 - rake * 0.2, 0.4, x1 - rake, -0.8); ctx.lineTo(x0 + 0.3, -0.8); ctx.lineTo(x0, 0.2); ctx.closePath();
    const g = ctx.createLinearGradient(0, yBow, 0, -0.6); g.addColorStop(0, css(P.shade(cTop, Math.min(1, k + 0.1)))); g.addColorStop(1, css(P.shade(cBot, k * 0.75)));
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    if (band) { ctx.fillStyle = css(P.shade(band, k)); ctx.beginPath(); ctx.moveTo(x0, bandY); ctx.quadraticCurveTo((x0 + x1) / 2, bandY + (yBow - ySt) * 0.2, x1 + 1, bandY + (yBow - ySt) * 0.9); ctx.lineTo(x1 + 1, bandY + (yBow - ySt) * 0.9 - 0.22); ctx.quadraticCurveTo((x0 + x1) / 2, bandY + (yBow - ySt) * 0.2 - 0.22, x0, bandY - 0.22); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = css(P.shade(hex('#b03a2c'), k * 0.8)); ctx.fillRect(x0 - 1, -0.9, x1 - x0 + 2, 1.05);
    ctx.fillStyle = css(P.shade(hex('#f3f1ea'), k)); ctx.fillRect(x0 - 1, 0.15, x1 - x0 + 2, 0.06);
    ctx.fillStyle = css([0, 0, 0], 0.12); ctx.fillRect(x0 - 1, -0.9, x1 - x0 + 2, 0.55);
    ctx.restore();
  }
  function portholes(ctx, P, x0, x1, y, r, step, lit) {
    for (let x = x0; x <= x1; x += step) {
      ctx.fillStyle = css(P.shade(hex('#dfe3e6'), kF(P))); ctx.beginPath(); ctx.arc(x, y, r * 1.3, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = lit ? css([255, 214, 140]) : css(mix(HB.scl(P.skyMid, 0.5), [20, 30, 40], 0.4)); ctx.beginPath(); ctx.arc(x, y, r, 0, HB.TAU); ctx.fill();
    }
  }
  function windowsRow(ctx, P, x0, x1, y0, h, w, gap, lit) {
    for (let x = x0; x + w <= x1 + 0.01; x += w + gap) glass(ctx, P, x, y0, w, h, lit);
  }
  function sideFishing(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f3f1ea');
    tube(ctx, P, [[-1.2, 3.2], [-0.9, 7.8]], 0.12, hex('#e9e6dc')); tube(ctx, P, [[-0.9, 7.6], [-0.9, 9.3]], 0.09, hex('#e9e6dc'));
    pennants(ctx, P, -0.9, 9.2, 5.6, 1.9, 9, 31); pennants(ctx, P, -0.9, 9.2, -5.6, 1.7, 8, 33);
    lamp(ctx, P, -0.9, 9.36, 0.08, [255, 255, 235]);
    ctx.fillStyle = lr(ctx, P, -3.2, -0.2, white, k); HB.rr(ctx, -3.2, 1.3, 3.0, 2.0, 0.18); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#2f6fb0'), k)); ctx.fillRect(-3.2, 2.1, 3.0, 0.1);
    windowsRow(ctx, P, -2.9, -0.4, 2.35, 0.55, 0.62, 0.18, L);
    ctx.fillStyle = css(P.shade(hex('#dcd9cf'), Math.min(1, k + 0.1))); HB.rr(ctx, -3.4, 3.25, 3.4, 0.14, 0.05); ctx.fill();
    /* 甲板の荷 */
    [[0.6, 0], [1.2, 1], [0.9, 2], [-4.6, 0], [-5.1, 2]].forEach((q, i) => { const c = [hex('#2f7fc2'), hex('#2a9d8f'), hex('#e9c531')][q[1]]; ctx.fillStyle = css(P.shade(c, k)); ctx.fillRect(q[0], 1.35 + (i === 2 ? 0.36 : 0), 0.55, 0.36); });
    ctx.fillStyle = css(P.shade(hex('#3f8a5a'), k * 0.9)); ctx.beginPath(); ctx.ellipse(3.0, 1.5, 0.9, 0.36, 0, 0, HB.TAU); ctx.fill();
    sideHull(ctx, P, -6, 6, 1.35, 1.95, 1.3, white, hex('#c9c6bc'), hex('#2f6fb0'), 1.05);
    tube(ctx, P, [[3.5, 1.9], [5.6, 2.15]], 0.04, hex('#e6ecf0'));
    [-3.5, 0.5, 3.5].forEach(x => { const gg = ctx.createRadialGradient(x - 0.08, 0.95, 0.02, x, 0.85, 0.27); gg.addColorStop(0, css(P.shade(hex('#ffb86a'), 1))); gg.addColorStop(1, css(P.shade(hex('#e0622a'), k))); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, 0.85, 0.25, 0, HB.TAU); ctx.fill(); });
    lamp(ctx, P, -0.2, 2.9, 0.07, [90, 255, 150]);
  }
  function sideYacht(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f6f5f0');
    ctx.strokeStyle = css(P.shade(hex('#6b747c'), 0.6)); ctx.lineWidth = 0.03;
    HB.line(ctx, 0.6, 15, 5.3, 1.9); HB.line(ctx, 0.6, 15, -5.0, 1.6);
    tube(ctx, P, [[0.6, 1.9], [0.6, 15.1]], 0.16, hex('#cfd6dc'));
    /* 巻いた前帆とブーム・帆カバー */
    ctx.strokeStyle = css(P.shade(white, k)); ctx.lineWidth = 0.2; ctx.lineCap = 'round'; HB.line(ctx, 1.0, 13.6, 5.0, 2.3);
    ctx.strokeStyle = css(P.shade(hex('#2c5fa8'), k)); ctx.lineWidth = 0.06; HB.line(ctx, 1.0, 13.6, 5.0, 2.3);
    ctx.fillStyle = css(P.shade(hex('#2c5fa8'), k)); HB.rr(ctx, -3.6, 2.85, 4.3, 0.45, 0.2); ctx.fill();
    tube(ctx, P, [[-3.8, 2.8], [0.6, 2.8]], 0.08, hex('#cfd6dc'));
    lamp(ctx, P, 0.6, 15.6, 0.07, [255, 255, 235]);
    passenger(ctx, P, -3.3, 1.55, 1.0, hex('#e8a93a'), hex('#f0c9a0'), hex('#3a2c22'), true);
    /* キャビン */
    ctx.fillStyle = lr(ctx, P, -2, 2.5, white, k); HB.poly(ctx, [[-2.2, 1.4], [2.8, 1.4], [2.3, 2.1], [-1.9, 2.1]]); ctx.fill();
    windowsRow(ctx, P, -1.5, 2.0, 1.58, 0.3, 0.8, 0.3, L);
    sideHull(ctx, P, -5.5, 5.5, 1.3, 1.6, 1.8, white, hex('#c5ccd3'), hex('#1f3f78'), 0.98);
    tube(ctx, P, [[-5.3, 1.35], [-5.3, 1.95], [4.6, 2.2], [5.3, 1.65]], 0.035, hex('#e6ecf0'));
    lamp(ctx, P, 4.9, 1.9, 0.06, [90, 255, 150]);
  }
  function sideCruiser(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f5f4ef');
    const shirts = [hex('#e8483a'), hex('#f6c531'), hex('#3d8fd9'), hex('#4fae5b'), hex('#ee7fae'), hex('#8e6fd0'), hex('#f08a3c')];
    const skins = [hex('#f0c9a0'), hex('#e8b88a'), hex('#f6d6b4')], hairs = [hex('#2e2620'), hex('#4a3526'), hex('#1e1c1c'), hex('#6b4a2e')];
    /* マストとちょうちん（旗）の綱 */
    tube(ctx, P, [[4.6, 6.0], [4.6, 9.8]], 0.12, hex('#eeeeea')); tube(ctx, P, [[3.9, 8.3], [5.3, 8.3]], 0.06, hex('#eeeeea'));
    lamp(ctx, P, 4.6, 9.9, 0.08, [255, 255, 235]);
    pennants(ctx, P, 4.6, 9.7, 9.8, 2.4, 7, 41, L); pennants(ctx, P, 4.6, 9.7, -9.6, 2.4, 11, 43, L);
    /* 上のデッキ: 日よけ・柱・お客さん */
    for (let x = -7; x <= 3; x += 2.5) tube(ctx, P, [[x, 3.9], [x, 6.05]], 0.07, hex('#eeeeea'));
    [-6.4, -5.3, -3.9, -2.6, -1.2, 0.2, 1.6].forEach((x, i) => passenger(ctx, P, x, 4.0, 1.05, shirts[(i * 3) % 7], skins[i % 3], hairs[i % 4], i % 2 === 0));
    ctx.fillStyle = css(P.shade(hex('#2c5fa8'), k)); ctx.fillRect(-7.4, 5.98, 10.8, 0.36);
    ctx.fillStyle = css(P.shade(white, k)); for (let x = -7.4; x < 3.4; x += 0.9) ctx.fillRect(x, 5.98, 0.45, 0.36);
    ctx.fillStyle = css(P.shade(hex('#24508e'), k * 0.8)); for (let x = -7.2; x < 3.4; x += 0.48) { ctx.beginPath(); ctx.arc(x, 5.98, 0.24, Math.PI, 0); ctx.fill(); }
    tube(ctx, P, [[-7.6, 4.9], [3.4, 4.9]], 0.06, hex('#eeeeea')); tube(ctx, P, [[-7.6, 4.4], [3.4, 4.4]], 0.035, hex('#eeeeea'));
    for (let x = -7.6; x <= 3.4; x += 1.1) tube(ctx, P, [[x, 3.85], [x, 4.9]], 0.035, hex('#eeeeea'));
    /* 操舵室 */
    ctx.fillStyle = lr(ctx, P, 3.4, 6.4, white, k); HB.poly(ctx, [[3.4, 3.8], [6.6, 3.8], [6.0, 5.7], [3.4, 5.7]]); ctx.fill();
    windowsRow(ctx, P, 3.7, 6.0, 4.55, 0.75, 0.62, 0.15, L);
    ctx.fillStyle = css(P.shade(hex('#2c5fa8'), k)); ctx.fillRect(3.4, 4.25, 3.0, 0.12);
    ctx.fillStyle = css(P.shade(white, Math.min(1, k + 0.08))); HB.rr(ctx, -7.8, 3.72, 15.2, 0.2, 0.06); ctx.fill();
    /* 客室 */
    ctx.fillStyle = lr(ctx, P, -7.5, 7.5, white, k); ctx.fillRect(-7.6, 1.5, 15.0, 2.25);
    ctx.fillStyle = css(P.shade(hex('#2c5fa8'), k)); ctx.fillRect(-7.6, 2.0, 15.0, 0.12);
    windowsRow(ctx, P, -7.1, 6.8, 2.38, 0.95, 1.15, 0.3, L);
    sideHull(ctx, P, -10, 10, 1.55, 2.2, 1.9, hex('#2a4f8a'), hex('#18335e'), hex('#f5f4ef'), 1.35);
    ctx.fillStyle = css(P.shade(hex('#f6c531'), k)); ctx.fillRect(-10, 1.0, 19.5, 0.09);
    /* 船尾の旗 */
    tube(ctx, P, [[-9.6, 1.5], [-9.9, 3.5]], 0.045, hex('#eeeeea'));
    ctx.fillStyle = css(P.shade(white, k + 0.1)); HB.poly(ctx, [[-9.9, 3.5], [-11.0, 3.42], [-10.98, 2.92], [-9.86, 2.98]]); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#d6302a'), k + 0.1)); ctx.beginPath(); ctx.arc(-10.42, 3.2, 0.16, 0, HB.TAU); ctx.fill();
    lamp(ctx, P, 6.2, 3.3, 0.07, [90, 255, 150]);
    if (L) { HB.glow(ctx, -1, 2.8, 5.5, [255, 200, 120], 0.25); HB.glow(ctx, -2, 5.0, 4.5, [255, 190, 110], 0.2); }
  }
  function sideTug(ctx, P) {
    const k = kF(P), L = P.lights > 0.3, white = hex('#f3f2ec');
    tube(ctx, P, [[1.3, 5.0], [1.3, 9.6]], 0.14, hex('#e8e6de')); tube(ctx, P, [[0.7, 8.2], [1.9, 8.2]], 0.07, hex('#e8e6de'));
    lamp(ctx, P, 1.3, 9.7, 0.08, [255, 255, 235]); lamp(ctx, P, 1.3, 8.9, 0.08, [255, 255, 235]);
    /* 煙突 */
    ctx.fillStyle = lr(ctx, P, -3.4, -1.4, hex('#e2572c'), k); HB.poly(ctx, [[-3.5, 4.9], [-1.5, 4.9], [-1.7, 7.1], [-3.3, 7.1]]); ctx.fill();
    ctx.fillStyle = css(P.shade(white, k)); ctx.fillRect(-3.45, 6.05, 1.9, 0.3);
    ctx.fillStyle = css(P.shade(hex('#20242a'), 0.55)); ctx.fillRect(-3.4, 6.72, 1.8, 0.42);
    /* 操舵室 */
    ctx.fillStyle = lr(ctx, P, -1, 3.5, white, k); HB.rr(ctx, -1.2, 2.3, 4.6, 2.8, 0.2); ctx.fill();
    ctx.fillStyle = css(P.shade(hex('#d6402f'), k)); ctx.fillRect(-1.2, 3.5, 4.6, 0.14);
    windowsRow(ctx, P, -0.9, 3.2, 3.92, 0.86, 0.66, 0.2, L);
    ctx.fillStyle = css(P.shade(hex('#d9d6cc'), Math.min(1, k + 0.08))); HB.rr(ctx, -1.5, 5.02, 5.2, 0.18, 0.06); ctx.fill();
    tube(ctx, P, [[-1.4, 5.2], [-1.4, 5.75], [3.6, 5.75], [3.6, 5.2]], 0.045, hex('#e8e6de'));
    /* 船尾のえい航フック */
    ctx.fillStyle = css(P.shade(hex('#3a4046'), k)); ctx.fillRect(-5.6, 2.0, 0.35, 0.9); ctx.fillRect(-4.8, 2.0, 0.35, 0.9);
    sideHull(ctx, P, -7.5, 7.5, 2.0, 3.0, 1.6, hex('#3a4450'), hex('#161b22'), hex('#f3f2ec'), 0.32);
    ctx.strokeStyle = css(P.shade(hex('#f0a22a'), k + 0.1)); ctx.lineWidth = 0.14; ctx.beginPath(); ctx.moveTo(-7.5, 2.0); ctx.quadraticCurveTo(0, 2.25, 7.5, 3.0); ctx.stroke();
    /* つるしたタイヤ */
    for (let x = -6; x <= 6; x += 1.5) {
      const y = 1.25 + (x + 7.5) * 0.04;
      ctx.strokeStyle = css(P.shade(hex('#23262b'), k + 0.1)); ctx.lineWidth = 0.2; ctx.beginPath(); ctx.arc(x, y, 0.3, 0, HB.TAU); ctx.stroke();
      ctx.strokeStyle = css([255, 255, 255], 0.14); ctx.lineWidth = 0.04; ctx.beginPath(); ctx.arc(x, y, 0.36, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    }
    ctx.fillStyle = css(P.shade(hex('#15181c'), k)); HB.rr(ctx, 6.4, 0.9, 1.3, 1.9, 0.5); ctx.fill();
    lamp(ctx, P, 3.3, 4.5, 0.07, [90, 255, 150]);
    if (L) HB.glow(ctx, 1, 4.3, 3.0, [255, 200, 120], 0.2);
  }
  const SIDE = [
    { draw: sideFishing, x0: -6.6, x1: 6.6, top: 9.7 }, { draw: sideYacht, x0: -6, x1: 6, top: 15.8 },
    { draw: sideCruiser, x0: -11.2, x1: 10.6, top: 10.1 }, { draw: sideTug, x0: -8, x1: 8.2, top: 9.9 }, { draw: sideFishing, x0: -6.6, x1: 6.6, top: 9.7 }
  ];
  HB.buildShipSide = function (P, idx) {
    const d = SIDE[idx], R = 26 * HB.view.px;
    const xmin = d.x0 - 0.6, xmax = d.x1 + 0.6, ymin = -0.9, ymax = d.top + 0.8;
    const c = HB.mk((xmax - xmin) * R, (ymax - ymin) * R), ctx = c.getContext('2d');
    ctx.setTransform(R, 0, 0, -R, -xmin * R, ymax * R);
    d.draw(ctx, P);
    HB.applyGrain(ctx, xmin, ymin, xmax - xmin, ymax - ymin, 0.06, 1 / R);
    return { c: c, xmin: xmin, ymax: ymax, wm: xmax - xmin, hm: ymax - ymin, def: { hw: (xmax - xmin) / 2, top: d.top } };
  };

  /* ================= 船の上から見た、自分の船の前の甲板（3Dの点で描く）================= */
  /* toW(lx, ly, lz) → 世界の点。lz=前方, lx=右, ly=上 */
  HB.drawDeck = function (ctx, P, idx, t, toW, V3) {
    const k = kF(P), white = hex('#f3f1ea'), L = P.lights > 0.3;
    const pt = [], poly = (pts, col, a) => {
      ctx.fillStyle = css(col, a === undefined ? 1 : a); ctx.beginPath();
      const flat = []; pts.forEach(p => { const w = toW(p[0], p[1], p[2]); flat.push(w[0], w[1], w[2]); });
      V3.poly(ctx, flat); ctx.fill();
    };
    const line = (a, b, col, w) => { const A = toW(a[0], a[1], a[2]), B = toW(b[0], b[1], b[2]); ctx.fillStyle = css(col); ctx.beginPath(); V3.beam(ctx, A[0], A[1], A[2], B[0], B[1], B[2], w); ctx.fill(); };
    if (idx === 1) {   /* ヨット: マスト・巻いた前帆・船首の手すり */
      const deck = P.shade(white, Math.min(1, k + 0.1)), teak = P.shade(hex('#b9875a'), k);
      poly([[-1.8, 1.16, -1.5], [1.8, 1.16, -1.5], [1.6, 1.2, 2.5], [0.8, 1.25, 4.4], [0, 1.3, 5.4], [-0.8, 1.25, 4.4], [-1.6, 1.2, 2.5]], deck);
      poly([[-0.5, 1.18, 1.0], [0.5, 1.18, 1.0], [0.3, 1.24, 4.2], [-0.3, 1.24, 4.2]], teak, 0.8);
      poly([[-1.0, 1.2, -1.6], [1.0, 1.2, -1.6], [1.0, 1.98, -1.6], [-1.0, 1.98, -1.6]], P.shade(hex('#d9dde0'), k * 0.85));   // キャビンのうしろの面
      poly([[-1.0, 1.98, -1.6], [1.0, 1.98, -1.6], [0.95, 1.98, -0.2], [-0.95, 1.98, -0.2]], P.shade(white, k));   // キャビンの屋根
      poly([[-0.35, 1.2, -1.61], [0.35, 1.2, -1.61], [0.35, 1.85, -1.61], [-0.35, 1.85, -1.61]], P.shade(hex('#8a5a3a'), k * 0.8));   // 入口
      poly([[-0.4, 2.0, -1.55], [0.4, 2.0, -1.55], [0.4, 2.0, -0.9], [-0.4, 2.0, -0.9]], P.shade(hex('#c9ced2'), k));   // ハッチ
      line([0, 1.9, 0.2], [0, 15, 0.2], P.shade(hex('#cfd6dc'), k + 0.1), 0.17);
      line([0, 13.6, 0.4], [0, 1.4, 5.1], P.shade(white, k), 0.22);
      line([0, 13.6, 0.42], [0, 1.4, 5.12], P.shade(hex('#2c5fa8'), k), 0.07);
      [[-1, 1], [1, 1]].forEach(s => { line([s[0] * 1.72, 1.86, -1.2], [s[0] * 0.6, 1.95, 4.7], P.shade(hex('#e6ecf0'), 0.8), 0.03); line([s[0] * 0.75, 1.3, 4.3], [s[0] * 0.5, 2.02, 4.55], P.shade(hex('#e6ecf0'), 0.8), 0.05); });
      line([-0.5, 2.02, 4.55], [0.5, 2.02, 4.55], P.shade(hex('#e6ecf0'), 0.8), 0.05);
      return;
    }
    if (idx === 3) {   /* タグボート: 高い黒い船首とタイヤ */
      poly([[-2.8, 2.1, -1], [2.8, 2.1, -1], [2.5, 2.2, 3], [1.4, 2.3, 5.6], [0, 2.35, 6.4], [-1.4, 2.3, 5.6], [-2.5, 2.2, 3]], P.shade(hex('#7a6a58'), k));
      [[-1, 1], [1, 1]].forEach(s => { poly([[s[0] * 2.8, 2.1, -1], [s[0] * 2.5, 2.2, 3], [s[0] * 2.5, 2.9, 3], [s[0] * 2.8, 2.8, -1]], P.shade(hex('#2a3038'), k)); poly([[s[0] * 2.5, 2.2, 3], [s[0] * 1.4, 2.3, 5.6], [s[0] * 1.4, 3.0, 5.6], [s[0] * 2.5, 2.9, 3]], P.shade(hex('#2a3038'), k)); poly([[s[0] * 1.4, 2.3, 5.6], [0, 2.35, 6.4], [0, 3.05, 6.4], [s[0] * 1.4, 3.0, 5.6]], P.shade(hex('#2a3038'), k)); });
      line([-2.8, 2.86, -1], [-2.5, 2.95, 3], P.shade(hex('#f0a22a'), k + 0.1), 0.14); line([2.8, 2.86, -1], [2.5, 2.95, 3], P.shade(hex('#f0a22a'), k + 0.1), 0.14);
      line([-2.5, 2.95, 3], [-1.4, 3.05, 5.6], P.shade(hex('#f0a22a'), k + 0.1), 0.14); line([2.5, 2.95, 3], [1.4, 3.05, 5.6], P.shade(hex('#f0a22a'), k + 0.1), 0.14);
      line([-1.4, 3.05, 5.6], [0, 3.1, 6.4], P.shade(hex('#f0a22a'), k + 0.1), 0.14); line([1.4, 3.05, 5.6], [0, 3.1, 6.4], P.shade(hex('#f0a22a'), k + 0.1), 0.14);
      /* 前甲板: 赤いウインチ・巻いたロープ・係船柱 */
      { const w = toW(0, 2.3, 4.6), q = V3.proj(w[0], w[1], w[2], [0, 0, 0]); if (q) { ctx.strokeStyle = css(P.shade(hex('#d7c9a4'), k)); ctx.lineWidth = 0.07 * q[2]; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(q[0], q[1] - i * 0.06 * q[2], (0.5 - i * 0.09) * q[2], (0.16 - i * 0.02) * q[2], 0, 0, HB.TAU); ctx.stroke(); } } }
      poly([[-0.7, 2.25, 2.6], [0.7, 2.25, 2.6], [0.7, 2.95, 2.6], [-0.7, 2.95, 2.6]], P.shade(hex('#c9402e'), k));
      poly([[-0.7, 2.95, 2.6], [0.7, 2.95, 2.6], [0.7, 2.95, 3.3], [-0.7, 2.95, 3.3]], P.shade(hex('#e0573f'), Math.min(1, k + 0.1)));
      line([-0.9, 2.6, 2.95], [0.9, 2.6, 2.95], P.shade(hex('#3a4046'), k), 0.32);
      [-1.3, 1.3].forEach(x => { line([x, 2.25, 5.0], [x, 2.75, 5.0], P.shade(hex('#2a2e33'), k), 0.26); line([x - 0.2, 2.75, 5.0], [x + 0.2, 2.75, 5.0], P.shade(hex('#2a2e33'), k), 0.12); });
      return;
    }
    /* 漁船（と観光船）: 白い船首・青い手すり・浮き・ロープ・のぼりの綱 */
    const deck = P.shade(hex('#9fb4a8'), k), bw = P.shade(white, k * 0.9), cap = P.shade(hex('#2f6fb0'), k + 0.1);
    const O = [[-1.9, -1], [-1.75, 2.6], [-1.0, 4.9], [0, 6.0], [1.0, 4.9], [1.75, 2.6], [1.9, -1]];
    poly(O.map(p => [p[0], 1.25, p[1]]), deck);
    ctx.strokeStyle = css([0, 0, 0], 0.12); ctx.lineWidth = 1; ctx.beginPath();
    for (let z = 0; z < 5.5; z += 0.6) { const a = toW(-1.7, 1.26, z), b = toW(1.7, 1.26, z); V3.seg(ctx, a[0], a[1], a[2], b[0], b[1], b[2]); }
    ctx.stroke();
    for (let i = 0; i < O.length - 1; i++) { const a = O[i], b = O[i + 1]; poly([[a[0], 1.25, a[1]], [b[0], 1.25, b[1]], [b[0], 1.95, b[1]], [a[0], 1.95, a[1]]], bw); }
    for (let i = 0; i < O.length - 1; i++) { const a = O[i], b = O[i + 1]; line([a[0], 1.97, a[1]], [b[0], 1.97, b[1]], cap, 0.14); }
    /* 浮き・ロープ・網 */
    [[-1.3, 0.6], [1.25, 1.1]].forEach(q => { const w = toW(q[0], 1.45, q[1]), s = V3.proj(w[0], w[1], w[2], [0, 0, 0]); if (!s) return; const g = ctx.createRadialGradient(s[0] - s[2] * 0.08, s[1] - s[2] * 0.08, 0.5, s[0], s[1], 0.27 * s[2]); g.addColorStop(0, css(P.shade(hex('#ffb86a'), 1))); g.addColorStop(1, css(P.shade(hex('#e0622a'), k))); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s[0], s[1], 0.27 * s[2], 0, HB.TAU); ctx.fill(); });
    { const w = toW(0.3, 1.3, 2.4), s = V3.proj(w[0], w[1], w[2], [0, 0, 0]); if (s) { ctx.strokeStyle = css(P.shade(hex('#d7c9a4'), k)); ctx.lineWidth = 0.06 * s[2]; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(s[0], s[1] - i * 0.05 * s[2], (0.45 - i * 0.08) * s[2], (0.14 - i * 0.02) * s[2], 0, 0, HB.TAU); ctx.stroke(); } } }
    poly([[-1.2, 1.26, 3.2], [-0.2, 1.26, 3.0], [-0.4, 1.6, 3.6], [-1.0, 1.55, 3.7]], P.shade(hex('#3f8a5a'), k * 0.9));
    /* 船首の柱と旗、マストから船首へ下りる、のぼりの綱 */
    line([0, 1.95, 5.6], [0, 3.6, 5.6], P.shade(hex('#e6ecf0'), 0.8), 0.06);
    poly([[0, 3.6, 5.6], [0.9, 3.42, 5.6], [0, 3.1, 5.6]], P.shade(hex('#e8483a'), k + 0.1));
    const cols = ['#e8483a', '#f6c531', '#3d8fd9', '#4fae5b', '#f3f1ea', '#ee7fae'];
    for (let sd = -1; sd <= 1; sd += 2) {
      const top = [sd * 1.3, 9.2, -2.2], bot = [sd * 0.2, 2.0, 5.8];
      line(top, bot, P.shade(hex('#4b5158'), 0.6), 0.02);
      for (let i = 3; i <= 9; i++) {   // 目の近くは旗をつけない（大きく見えすぎるので）
        const u = i / 10, x = lerp(top[0], bot[0], u), y = lerp(top[1], bot[1], u) - Math.sin(u * Math.PI) * 0.4, z = lerp(top[2], bot[2], u);
        const sw = 0.04 * Math.sin(t * 3 + i * 1.3);
        if (L) { const w = toW(x, y - 0.12, z), s = V3.proj(w[0], w[1], w[2], [0, 0, 0]); if (s) { ctx.fillStyle = css([255, 210, 140]); ctx.beginPath(); ctx.arc(s[0], s[1], 0.09 * s[2], 0, HB.TAU); ctx.fill(); HB.glow(ctx, s[0], s[1], 0.5 * s[2], [255, 170, 80], 0.5); } }
        else poly([[x - 0.1, y, z], [x + 0.1, y, z], [x + sw, y - 0.26, z + 0.03]], P.shade(hex(cols[(i * 2 + (sd > 0 ? 1 : 0)) % 6]), k + 0.1));
      }
    }
  };

  HB.SHIPS = [
    { id: 'fishing', hw: 1.92, top: 9.6, view: 'stern', draw: fishing, exhaust: [0.5, 1.9], horn: [0.2, 3.5], mass: 1 },
    { id: 'yacht', hw: 1.86, top: 15.8, view: 'bow', draw: yacht, exhaust: null, horn: [0, 2.2], mass: 0.8 },
    { id: 'cruiser', hw: 2.95, top: 10.1, view: 'stern', draw: cruiser, exhaust: [-1.6, 1.3], horn: [0, 6.4], mass: 1.6 },
    { id: 'tug', hw: 2.95, top: 9.9, view: 'bow', draw: tug, exhaust: [0, 7.2], horn: [1.2, 5.6], mass: 2.0, steam: true },
    { id: 'fishingBow', hw: 1.92, top: 9.6, view: 'bow', draw: fishingBow, exhaust: [0.5, 3.4], horn: [0, 3.5], mass: 1 }
  ];
  HB.buildShip = function (P, idx) {
    const d = HB.SHIPS[idx], R = 36 * HB.view.px;
    const xmin = -d.hw - 0.9, xmax = d.hw + 0.9, ymin = -0.85, ymax = d.top + 0.7;
    const c = HB.mk((xmax - xmin) * R, (ymax - ymin) * R), ctx = c.getContext('2d');
    ctx.setTransform(R, 0, 0, -R, -xmin * R, ymax * R);
    d.draw(ctx, P);
    HB.applyGrain(ctx, xmin, ymin, xmax - xmin, ymax - ymin, 0.07, 1 / R);
    return { c: c, xmin: xmin, ymax: ymax, wm: xmax - xmin, hm: ymax - ymin, def: d };
  };
  /* 船を描く（設計px）。水線より下は切り取る。roll=横ゆれ[rad], heave=上下[m] */
  HB.drawShip = function (ctx, sp, X, Z, roll, heave, alpha) {
    const cam = HB.cam, s = cam.f / Z, cx = X * s, wy = cam.h * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - (sp.def.hw + 3) * s, wy - (sp.def.top + 3) * s, (sp.def.hw + 3) * 2 * s, (sp.def.top + 3) * s + 0.03 * s); ctx.clip();
    ctx.translate(cx, wy - heave * s); ctx.rotate(roll); ctx.scale(s, s);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(sp.c, sp.xmin, -sp.ymax, sp.wm, sp.hm);
    ctx.restore();
  };
})();
