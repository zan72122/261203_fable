/* はねばし — 橋本体: 親橋・子橋（主塔とケーブルつき）、橋脚、固定桁、油圧シリンダー、遮断機、信号 */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, lerp = HB.lerp, clamp = HB.clamp, MAT = HB.MAT;
  const cam = HB.cam, S = cam.S, bx = HB.bx, by = HB.by;
  const LEAN = 12 * Math.PI / 180;

  /* 橋の寸法 [m]。ローカル座標: 原点=回転軸, x=先端方向, y=上 */
  const BR = HB.BR = {
    deckY: 4.2, pivY: 3.2, maxAng: 60 * Math.PI / 180,
    cylBase: [1.0, -3.0],
    leaf: [
      { id: 0, X: -19.25, dir: 1, len: 24.1, mastX: 6.0, mastLen: 12.5, lugX: 9.0, stays: [12.5, 16, 19.5, 23.0], back: [0.9, 3.0], splice: [8.2, 16.4], body: 6.8 },
      { id: 1, X: 19.25, dir: -1, len: 14.4, mastX: 4.0, mastLen: 8.5, lugX: 6.0, stays: [8.0, 10.8, 13.4], back: [0.9, 2.3], splice: [7.2], body: 4.3 }
    ],
    pier: { x0: 18.3, x1: 24.4, top: 2.2 },
    joint: 20.15, gateX: 21.9, waitX: 22.9
  };
  BR.dep = (lf, x) => 2.4 - 1.5 * Math.pow(clamp(x / lf.len, 0, 1), 0.85);
  BR.bot = (lf, x) => 1.0 - BR.dep(lf, x);
  BR.leaf.forEach(lf => { lf.lugY = BR.bot(lf, lf.lugX) - 0.42; });
  /* シリンダー長（根元ピン→桁のピン） */
  BR.lugPos = function (lf, th) {
    const c = Math.cos(th), s = Math.sin(th);
    return [lf.lugX * c - lf.lugY * s, lf.lugX * s + lf.lugY * c];
  };
  BR.cylLen = function (lf, th) {
    const g = BR.lugPos(lf, th);
    return Math.hypot(g[0] - BR.cylBase[0], g[1] - BR.cylBase[1]);
  };
  /* ロッドの伸び → 角度 の表（親橋のシリンダーで制御し、子橋は同調） */
  (function () {
    const N = 240, lf = BR.leaf[0], L0 = BR.cylLen(lf, 0), tab = [];
    for (let i = 0; i <= N; i++) { const th = BR.maxAng * i / N; tab.push(BR.cylLen(lf, th) - L0); }
    BR.stroke = tab[N];
    BR.angOfExt = function (e) {
      e = clamp(e, 0, BR.stroke);
      let lo = 0, hi = N;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tab[m] <= e) lo = m; else hi = m; }
      const u = (e - tab[lo]) / Math.max(1e-6, tab[hi] - tab[lo]);
      return BR.maxAng * (lo + u) / N;
    };
  })();
  /* 橋ローカル → 設計px */
  BR.toScreen = function (lf, th, x, y) {
    const c = Math.cos(th), s = Math.sin(th);
    return [bx(lf.X + lf.dir * (x * c - y * s)), by(BR.pivY + x * s + y * c)];
  };
  BR.mastTop = lf => [lf.mastX + lf.mastLen * Math.sin(LEAN), 1.0 + lf.mastLen * Math.cos(LEAN)];

  function faceK(P) { return lerp(0.80, 0.22, P.back); }

  /* ---------- 鉄の桁（共通）: y上向き・メートル単位の ctx に描く ---------- */
  function girder(ctx, P, x0, x1, topY, botFn, opt) {
    const kF = faceK(P), o = opt || {};
    const cTop = P.shade(MAT.blueLight, Math.min(1, kF + 0.15)), cMid = P.shade(MAT.blue, kF), cBot = P.shade(MAT.blueDeep, kF * 0.72);
    const yb0 = Math.min(botFn(x0), botFn(x1));
    ctx.beginPath(); ctx.moveTo(x0, topY);
    ctx.lineTo(x1, topY);
    const n = 24; for (let i = 0; i <= n; i++) { const x = lerp(x1, x0, i / n); ctx.lineTo(x, botFn(x)); }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, topY, 0, yb0);
    g.addColorStop(0, css(cTop)); g.addColorStop(0.16, css(cMid)); g.addColorStop(0.7, css(mix(cMid, cBot, 0.6))); g.addColorStop(1, css(cBot));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    /* 雨だれ・うっすらした錆 */
    const r = HB.rng(o.seed || 5);
    for (let i = 0; i < (x1 - x0) * 3.2; i++) {
      const x = lerp(x0, x1, r()), w = 0.03 + 0.1 * r(), h = 0.3 + 1.3 * r();
      const gg = ctx.createLinearGradient(0, topY - 0.14, 0, topY - 0.14 - h);
      const rust = r() < 0.22;
      gg.addColorStop(0, rust ? css(P.shade(hex('#7a4a2a'), kF), 0.26) : css([8, 26, 48], 0.20)); gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg; ctx.fillRect(x, topY - 0.14 - h, w, h);
    }
    /* 補剛材（縦リブ）: 影と光の2本線で凹凸に */
    const step = o.rib || 1.2;
    for (let x = Math.ceil(x0 / step) * step + (o.ribOff || 0.35); x < x1 - 0.2; x += step) {
      const b = botFn(x) + 0.16;
      ctx.fillStyle = css([6, 24, 46], 0.34); ctx.fillRect(x, b, 0.055, topY - 0.16 - b);
      ctx.fillStyle = css(mix(cTop, [255, 255, 255], 0.25), 0.55); ctx.fillRect(x - 0.05, b, 0.045, topY - 0.16 - b);
    }
    /* 水平補剛材 */
    ctx.lineWidth = 0.05; ctx.strokeStyle = css([6, 24, 46], 0.28); ctx.beginPath();
    for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(topY, botFn(x), 0.42); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.strokeStyle = css(mix(cTop, [255, 255, 255], 0.2), 0.42); ctx.beginPath();
    for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(topY, botFn(x), 0.42) + 0.05; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    /* 添接板（ボルトの並ぶ継ぎ目） */
    (o.splice || []).forEach(sx => {
      const b = botFn(sx) + 0.2, t = topY - 0.2;
      ctx.fillStyle = css(mix(cMid, cTop, 0.4)); ctx.fillRect(sx - 0.34, b, 0.68, t - b);
      ctx.fillStyle = css([6, 24, 46], 0.4); ctx.fillRect(sx - 0.34, b, 0.68, 0.04); ctx.fillRect(sx + 0.30, b, 0.04, t - b);
      ctx.fillStyle = css([255, 255, 255], 0.35); ctx.fillRect(sx - 0.34, t - 0.04, 0.68, 0.04); ctx.fillRect(sx - 0.34, b, 0.04, t - b);
      for (let yy = b + 0.14; yy < t - 0.08; yy += 0.2) for (let k = -1; k <= 1; k++) bolt(ctx, sx + k * 0.2, yy, 0.045, cTop);
    });
    ctx.restore();
    /* 上フランジ（光を受ける）と下フランジ */
    ctx.fillStyle = css(mix(cTop, [255, 255, 255], 0.28 * (1 - P.back * 0.4))); ctx.fillRect(x0, topY - 0.07, x1 - x0, 0.07);
    ctx.fillStyle = css([4, 20, 40], 0.35); ctx.fillRect(x0, topY - 0.15, x1 - x0, 0.06);
    ctx.lineWidth = 0.16; ctx.strokeStyle = css(P.shade(HB.scl(MAT.blueDeep, 0.72), kF * 0.6)); ctx.lineCap = 'butt'; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = botFn(x) + 0.08; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.lineWidth = 0.03; ctx.strokeStyle = css(mix(cMid, [255, 255, 255], 0.3), 0.6); ctx.beginPath();
    for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = botFn(x) + 0.17; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    /* フランジのボルト列 */
    for (let x = x0 + 0.2; x < x1; x += 0.4) bolt(ctx, x, topY - 0.26, 0.032, cTop);
  }
  function bolt(ctx, x, y, r, cTop) {
    ctx.fillStyle = css([4, 18, 36], 0.5); ctx.beginPath(); ctx.arc(x + r * 0.35, y - r * 0.35, r, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css(mix(cTop, [255, 255, 255], 0.35)); ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, HB.TAU); ctx.fill();
  }
  /* 高欄（手すり） */
  function railing(ctx, P, x0, x1, y0, far, seedOff) {
    const kF = faceK(P), col = far ? P.far(P.shade(HB.scl(MAT.blue, 0.8), kF * 0.7), 0.12) : P.shade(MAT.blue, kF + 0.05);
    const hi = far ? col : P.shade(mix(MAT.blueLight, [255, 255, 255], 0.45), Math.min(1, kF + 0.2));
    const H = 1.15;
    ctx.fillStyle = css(col);
    const off = seedOff || 0;
    for (let x = Math.ceil((x0 - off) / 1.5) * 1.5 + off; x <= x1 + 0.01; x += 1.5) ctx.fillRect(x - 0.04, y0, 0.08, H);
    /* 細い縦格子 */
    ctx.fillStyle = css(col, far ? 0.5 : 0.62);
    for (let x = x0 + 0.1; x < x1; x += 0.25) ctx.fillRect(x - 0.012, y0 + 0.12, 0.024, H - 0.16);
    ctx.fillStyle = css(col); ctx.fillRect(x0, y0 + 0.1, x1 - x0, 0.04);
    ctx.fillStyle = css(hi); ctx.fillRect(x0, y0 + H - 0.04, x1 - x0, 0.085);
    if (!far) { ctx.fillStyle = css([255, 255, 255], 0.35 * (1 - P.back * 0.5)); ctx.fillRect(x0, y0 + H + 0.02, x1 - x0, 0.022); }
  }

  /* 主塔（先端へ12°傾く。橋といっしょに回る） */
  function mast(ctx, P, lf, far) {
    const kF = faceK(P), L = lf.mastLen, w0 = far ? 0.5 : 0.64, w1 = far ? 0.28 : 0.36, lx = P.lightX * lf.dir;
    ctx.save(); ctx.translate(lf.mastX + (far ? 0.5 : 0), 1.0 + (far ? 0.13 : 0)); ctx.rotate(-LEAN);
    const base = far ? HB.scl(MAT.blue, 0.78) : MAT.blue;
    const cL = P.shade(base, clamp(kF + (lx < 0 ? 0.22 : -0.30), 0.05, 1)), cR = P.shade(base, clamp(kF + (lx < 0 ? -0.30 : 0.22), 0.05, 1));
    const cH = P.shade(mix(MAT.blueLight, [255, 255, 255], 0.2), clamp(kF + 0.25, 0, 1));
    const g = ctx.createLinearGradient(-w0 / 2, 0, w0 / 2, 0);
    g.addColorStop(0, css(cL)); g.addColorStop(lx < 0 ? 0.3 : 0.7, css(far ? mix(cL, cR, 0.5) : cH)); g.addColorStop(1, css(cR));
    ctx.fillStyle = g; HB.poly(ctx, [[-w0 / 2, 0], [w0 / 2, 0], [w1 / 2, L], [-w1 / 2, L]]); ctx.fill();
    if (!far) {
      /* 継ぎ目の帯・リベット */
      for (let y = 2.4; y < L - 0.5; y += 2.5) {
        const w = lerp(w0, w1, y / L);
        ctx.fillStyle = css([5, 22, 44], 0.32); ctx.fillRect(-w / 2, y, w, 0.07);
        ctx.fillStyle = css([255, 255, 255], 0.22); ctx.fillRect(-w / 2, y + 0.07, w, 0.04);
        for (let k = -1; k <= 1; k++) bolt(ctx, k * w * 0.3, y - 0.16, 0.034, cH);
      }
      /* 付け根の台座 */
      ctx.fillStyle = css(P.shade(MAT.blueDeep, kF)); HB.poly(ctx, [[-0.62, 0], [0.62, 0], [0.4, 0.5], [-0.4, 0.5]]); ctx.fill();
      ctx.fillStyle = css([255, 255, 255], 0.25); ctx.fillRect(-0.62, 0.0, 1.24, 0.05);
      for (let k = -2; k <= 2; k++) bolt(ctx, k * 0.24, 0.16, 0.04, cH);
      /* 頭部: ケーブル受け・航空障害灯 */
      ctx.fillStyle = css(P.shade(MAT.blueDeep, kF)); ctx.fillRect(-0.3, L - 0.55, 0.6, 0.62);
      ctx.fillStyle = css(cH); ctx.fillRect(-0.3, L + 0.03, 0.6, 0.05);
      ctx.fillStyle = css(P.shade(hex('#d9dde2'), 0.8)); ctx.fillRect(-0.035, L + 0.07, 0.07, 0.42);
      ctx.fillStyle = css(P.lights > 0.3 ? [255, 90, 70] : P.shade(hex('#c9382b'), 0.8));
      ctx.beginPath(); ctx.arc(0, L + 0.56, 0.12, 0, HB.TAU); ctx.fill();
      if (P.lights > 0.3) HB.glow(ctx, 0, L + 0.56, 0.9, [255, 100, 80], 0.8 * P.lights);
      if (P.lights > 0.3) {   // 塔のライトアップ
        const u = ctx.createLinearGradient(0, 0, 0, L);
        u.addColorStop(0, css([170, 215, 255], 0.55 * P.lights)); u.addColorStop(1, css([170, 215, 255], 0.08 * P.lights));
        ctx.fillStyle = u; HB.poly(ctx, [[-w0 / 2, 0], [w0 / 2, 0], [w1 / 2, L], [-w1 / 2, L]]); ctx.fill();
      }
    }
    ctx.restore();
  }
  function cables(ctx, P, lf, far) {
    const kF = faceK(P), t = BR.mastTop(lf), ox = far ? 0.5 : 0, oy = far ? 0.13 : 0;
    const tx = t[0] + ox - 0.06, ty = t[1] + oy - 0.25;
    const dk = P.shade(hex('#5f7386'), kF * 0.8), hi = P.shade(hex('#eef3f6'), Math.min(1, kF + 0.25));
    const all = lf.stays.concat(lf.back);
    ctx.lineCap = 'round';
    all.forEach((ax, i) => {
      const ay = 1.0 + oy + 0.1, tyy = ty - i * 0.07;
      ctx.strokeStyle = css(far ? P.far(dk, 0.1) : dk, far ? 0.75 : 1); ctx.lineWidth = far ? 0.055 : 0.085; HB.line(ctx, tx, tyy, ax + ox, ay);
      if (!far) {
        ctx.strokeStyle = css(hi, 0.85); ctx.lineWidth = 0.03; HB.line(ctx, tx - 0.02, tyy + 0.02, ax + ox - 0.02, ay + 0.02);
        /* 定着部の金具 */
        const dx = tx - ax, dy = tyy - ay, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
        ctx.strokeStyle = css(P.shade(MAT.blueDeep, kF)); ctx.lineWidth = 0.17; ctx.lineCap = 'butt'; HB.line(ctx, ax, ay, ax + ux * 0.7, ay + uy * 0.7);
        ctx.strokeStyle = css(P.shade(MAT.blueLight, kF + 0.1), 0.8); ctx.lineWidth = 0.04; HB.line(ctx, ax - 0.04, ay + 0.03, ax + ux * 0.7 - 0.04, ay + uy * 0.7 + 0.03);
        ctx.lineCap = 'round';
        ctx.fillStyle = css(P.shade(MAT.blueDeep, kF)); ctx.fillRect(ax - 0.22, 0.98, 0.44, 0.2);
      }
    });
  }

  /* ---------- 可動桁のスプライト（back=奥の手すり等 / front=桁・主塔・ケーブル・手前の手すり）---------- */
  function leafArt(ctx, P, lf, part) {
    const kF = faceK(P), len = lf.len, botFn = x => BR.bot(lf, x);
    if (part === 'back') {
      railing(ctx, P, -0.9, len, 1.13, true, 0.4);
      mast(ctx, P, lf, true); cables(ctx, P, lf, true);
      ctx.fillStyle = css(P.shade(hex('#b4b8bc'), lerp(0.95, 0.45, P.back))); ctx.fillRect(-0.9, 1.0, len + 0.9, 0.13);
      return;
    }
    /* 回転軸まわりの丸いかかと */
    ctx.fillStyle = css(P.shade(MAT.blueDeep, kF * 0.8));
    ctx.beginPath(); ctx.arc(0, 0, 1.42, 0, HB.TAU); ctx.fill();
    girder(ctx, P, -0.9, len, 1.0, botFn, { seed: 11 + lf.id * 9, splice: lf.splice, rib: 1.2 });
    /* 床版のふち */
    ctx.fillStyle = css(P.shade(hex('#d6d8da'), lerp(0.9, 0.4, P.back))); ctx.fillRect(-0.9, 0.97, len + 0.9, 0.06);
    /* 先端の端板・ロック・赤い標識灯 */
    ctx.fillStyle = css(P.shade(MAT.blueDeep, kF)); ctx.fillRect(len - 0.1, botFn(len), 0.1, 1.0 - botFn(len));
    ctx.fillStyle = css(P.shade(MAT.rubber, 0.5)); ctx.fillRect(len - 0.03, botFn(len) + 0.1, 0.06, 0.5);
    ctx.fillStyle = css(P.lights > 0.3 ? [255, 90, 70] : P.shade(MAT.red, 0.8)); ctx.beginPath(); ctx.arc(len - 0.5, botFn(len) - 0.12, 0.11, 0, HB.TAU); ctx.fill();
    if (P.lights > 0.3) HB.glow(ctx, len - 0.5, botFn(len) - 0.12, 0.8, [255, 100, 80], 0.8);
    /* シリンダーの受け金具（桁の下） */
    const lx = lf.lugX, ly = lf.lugY;
    ctx.fillStyle = css(P.shade(MAT.blueDeep, kF * 0.85));
    HB.poly(ctx, [[lx - 0.85, botFn(lx - 0.85) + 0.05], [lx + 0.85, botFn(lx + 0.85) + 0.05], [lx + 0.3, ly - 0.3], [lx - 0.3, ly - 0.3]]); ctx.fill();
    ctx.beginPath(); ctx.arc(lx, ly, 0.36, 0, HB.TAU); ctx.fill();
    /* 回転軸のハブ（大きなボルトの輪） */
    const cH = P.shade(MAT.blueLight, kF + 0.1);
    let g = ctx.createRadialGradient(-0.25, 0.3, 0.1, 0, 0, 1.05);
    g.addColorStop(0, css(P.shade(MAT.blueLight, Math.min(1, kF + 0.2)))); g.addColorStop(1, css(P.shade(MAT.blue, kF * 0.9)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1.02, 0, HB.TAU); ctx.fill();
    ctx.strokeStyle = css([4, 20, 40], 0.4); ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(0, 0, 1.02, 0, HB.TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * HB.TAU; bolt(ctx, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.07, cH); }
    g = ctx.createRadialGradient(-0.1, 0.12, 0.02, 0, 0, 0.42);
    g.addColorStop(0, css(P.shade([255, 255, 255], 0.9))); g.addColorStop(0.6, css(P.shade(MAT.chrome, 0.7))); g.addColorStop(1, css(P.shade(hex('#7f8a94'), 0.5)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 0.42, 0, HB.TAU); ctx.fill();
    /* 夜のイルミネーション（桁に沿った光の点） */
    if (P.lights > 0.3) {
      for (let x = 0.6; x < len; x += 0.8) HB.glow(ctx, x, 0.86, 0.34, [190, 228, 255], 0.9 * P.lights);
      const u = ctx.createLinearGradient(0, 1.0, 0, -0.6);
      u.addColorStop(0, css([120, 190, 255], 0.30 * P.lights)); u.addColorStop(1, css([120, 190, 255], 0));
      ctx.fillStyle = u; ctx.fillRect(0, -0.6, len, 1.6);
    }
    mast(ctx, P, lf, false); cables(ctx, P, lf, false);
    railing(ctx, P, -0.9, len, 1.0, false, 0);
  }
  HB.buildLeaf = function (P, i) {
    const lf = BR.leaf[i], t = BR.mastTop(lf);
    const xmin = -1.7, xmax = lf.len + 0.5, ymin = -2.6, ymax = t[1] + 1.4;
    const R = S * HB.view.px * 1.3, out = {};
    ['back', 'front'].forEach(part => {
      const c = HB.mk((xmax - xmin) * R, (ymax - ymin) * R), ctx = c.getContext('2d');
      ctx.setTransform(R, 0, 0, -R, -xmin * R, ymax * R);
      leafArt(ctx, P, lf, part);
      if (part === 'front') HB.applyGrain(ctx, xmin, ymin, xmax - xmin, ymax - ymin, 0.10, 1 / R);
      out[part] = c;
    });
    out.xmin = xmin; out.ymax = ymax; out.wm = (xmax - xmin); out.hm = (ymax - ymin);
    return out;
  };
  /* 角度 th で可動桁を描く（ctx は設計px） */
  HB.drawLeaf = function (ctx, sp, i, th, part, alpha) {
    const lf = BR.leaf[i];
    ctx.save();
    ctx.translate(bx(lf.X), by(BR.pivY)); ctx.scale(lf.dir * S, S); ctx.rotate(-th);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(sp[part], sp.xmin, -sp.ymax, sp.wm, sp.hm);
    ctx.restore();
  };

  /* ---------- 橋脚・固定桁（静的レイヤー）---------- */
  function world(ctx, fn) { ctx.save(); ctx.translate(0, cam.yw); ctx.scale(S, -S); fn(); ctx.restore(); }

  function pier(ctx, P, sg) {
    /* 世界メートル・y上。sg=-1 左(親橋側), +1 右 */
    const kF = lerp(0.74, 0.2, P.back), pr = BR.pier;
    const xa = sg < 0 ? -pr.x1 : pr.x0, xb = sg < 0 ? -pr.x0 : pr.x1, ch = sg < 0 ? xb : xa;   // ch = 水路側の面
    const c0 = P.shade(MAT.concrete, kF), c1 = P.shade(MAT.concreteDark, kF * 0.8);
    const r = HB.rng(40 + sg);
    /* フーチング */
    const fa = xa - 0.7, fb = xb + 0.7;
    let g = ctx.createLinearGradient(0, 0.7, 0, -0.3);
    g.addColorStop(0, css(mix(c0, c1, 0.3))); g.addColorStop(1, css(HB.scl(c1, 0.6)));
    ctx.fillStyle = g; ctx.fillRect(fa, -0.4, fb - fa, 1.1);
    ctx.fillStyle = css([255, 255, 255], 0.2); ctx.fillRect(fa, 0.66, fb - fa, 0.05);
    /* 本体 */
    g = ctx.createLinearGradient(xa, 0, xb, 0);
    const lit = P.lightX < 0;
    g.addColorStop(0, css(lit ? mix(c0, [255, 255, 255], 0.06) : c1)); g.addColorStop(0.5, css(c0)); g.addColorStop(1, css(lit ? c1 : mix(c0, [255, 255, 255], 0.06)));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(xa, 0.7); ctx.lineTo(xa, pr.top - 0.25); ctx.lineTo(xa + 0.25, pr.top); ctx.lineTo(xb - 0.25, pr.top); ctx.lineTo(xb, pr.top - 0.25); ctx.lineTo(xb, 0.7); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    /* 型枠の目地・Pコン跡 */
    ctx.fillStyle = css([0, 0, 0], 0.13);
    for (let y = 0.7 + 0.5; y < pr.top; y += 0.5) ctx.fillRect(xa, y, xb - xa, 0.03);
    for (let x = xa + 1.22; x < xb; x += 1.22) ctx.fillRect(x, 0.7, 0.03, pr.top);
    for (let y = 0.95; y < pr.top; y += 0.5) for (let x = xa + 0.61; x < xb; x += 1.22) { ctx.beginPath(); ctx.arc(x, y, 0.035, 0, HB.TAU); ctx.fill(); }
    /* 雨だれ */
    for (let i = 0; i < 26; i++) {
      const x = lerp(xa, xb, r()), h = 0.3 + 1.0 * r(), gg = ctx.createLinearGradient(0, pr.top, 0, pr.top - h);
      gg.addColorStop(0, css([30, 32, 30], 0.22)); gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg; ctx.fillRect(x, pr.top - h, 0.05 + 0.12 * r(), h);
    }
    ctx.restore();
    ctx.fillStyle = css([255, 255, 255], 0.3 * (1 - P.back * 0.6)); ctx.fillRect(xa + 0.25, pr.top - 0.05, xb - xa - 0.5, 0.05);
    /* 濡れ色と藻（水ぎわ） */
    g = ctx.createLinearGradient(0, 1.0, 0, -0.4);
    g.addColorStop(0, 'rgba(20,34,28,0)'); g.addColorStop(0.45, 'rgba(26,46,34,0.42)'); g.addColorStop(1, 'rgba(8,18,20,0.78)');
    ctx.fillStyle = g; ctx.fillRect(fa, -0.4, fb - fa, 1.4);
    /* 防舷材（黒ゴム）と木の杭 */
    for (let k = 0; k < 2; k++) {
      const x = ch + sg * (-1) * (0.05) + (sg < 0 ? 0.45 + k * 0.5 : -0.75 - k * 0.5);
      ctx.fillStyle = css(P.shade(hex('#5a4634'), kF * 0.8)); ctx.fillRect(x, -0.4, 0.3, 2.0);
      ctx.fillStyle = css(P.shade(MAT.rubber, 0.5)); ctx.fillRect(x - 0.03, 1.5, 0.36, 0.16);
      ctx.fillStyle = css([255, 255, 255], 0.14); ctx.fillRect(x, -0.4, 0.06, 1.9);
    }
    /* 量水標（赤白のしま。数字なし） */
    const gx = sg < 0 ? xa + 0.5 : xb - 0.78;
    ctx.fillStyle = css(P.shade(MAT.white, kF)); ctx.fillRect(gx, 0.1, 0.28, 1.9);
    ctx.fillStyle = css(P.shade(MAT.red, kF));
    for (let y = 0.1; y < 2.0; y += 0.38) ctx.fillRect(gx, y, 0.28, 0.19);
    /* 機械室の丸窓（中の弾み車は毎フレーム描く） */
    const wx = sg * 21.75, wy = 1.3, wr = 0.74;
    ctx.fillStyle = css(P.shade(hex('#3b434c'), kF)); ctx.beginPath(); ctx.arc(wx, wy, wr + 0.2, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css(P.lights > 0.3 ? [70, 52, 30] : [22, 26, 30]); ctx.beginPath(); ctx.arc(wx, wy, wr, 0, HB.TAU); ctx.fill();
    for (let i = 0; i < 10; i++) { const a = i / 10 * HB.TAU; bolt(ctx, wx + Math.cos(a) * (wr + 0.1), wy + Math.sin(a) * (wr + 0.1), 0.045, P.shade(hex('#8a949e'), kF)); }
    /* 回転軸の受け台（青い鋼のブラケット） */
    const px = sg * 19.25;
    ctx.fillStyle = css(P.shade(MAT.blueDeep, kF * 0.8));
    HB.poly(ctx, [[px - 1.5, pr.top], [px + 1.5, pr.top], [px + 0.85, BR.pivY + 0.2], [px - 0.85, BR.pivY + 0.2]]); ctx.fill();
    ctx.fillRect(px - 1.7, pr.top, 3.4, 0.16);
    /* シリンダーの根元ブラケット */
    const cx = sg * (19.25 - BR.cylBase[0]), cy = BR.pivY + BR.cylBase[1];
    ctx.fillStyle = css(P.shade(hex('#3b434c'), kF));
    HB.poly(ctx, [[cx - 0.75, cy - 0.5], [cx + 0.75, cy - 0.5], [cx + 0.4, cy + 0.42], [cx - 0.4, cy + 0.42]]); ctx.fill();
    ctx.fillRect(cx - 0.95, cy - 0.62, 1.9, 0.16);
  }
  function approach(ctx, P, sg, xFar) {
    const xa = sg < 0 ? xFar : BR.joint, xb = sg < 0 ? -BR.joint : xFar;
    /* 細い中間橋脚（丸柱と梁） */
    const kF = lerp(0.74, 0.2, P.back), c0 = P.shade(MAT.concrete, kF), c1 = P.shade(MAT.concreteDark, kF * 0.75);
    for (let X = 33.6; X < Math.abs(xFar) + 5; X += 12.5) {
      const x = sg * X;
      const g = ctx.createLinearGradient(x - 0.55, 0, x + 0.55, 0);
      g.addColorStop(0, css(P.lightX < 0 ? c0 : c1)); g.addColorStop(0.45, css(mix(c0, [255, 255, 255], 0.08))); g.addColorStop(1, css(P.lightX < 0 ? c1 : c0));
      ctx.fillStyle = g; ctx.fillRect(x - 0.55, -0.3, 1.1, 2.9);
      ctx.fillStyle = css(c0); ctx.fillRect(x - 1.2, 2.45, 2.4, 0.45);
      ctx.fillStyle = css([0, 0, 0], 0.2); ctx.fillRect(x - 1.2, 2.45, 2.4, 0.06);
      const w = ctx.createLinearGradient(0, 0.9, 0, -0.3);
      w.addColorStop(0, 'rgba(20,34,28,0)'); w.addColorStop(1, 'rgba(10,22,20,0.75)');
      ctx.fillStyle = w; ctx.fillRect(x - 0.6, -0.3, 1.2, 1.2);
    }
    /* 支承 */
    ctx.fillStyle = css(P.shade(hex('#2f363d'), 0.5));
    ctx.fillRect(sg * 21.2 - 0.3, BR.pier.top, 0.6, 0.72); ctx.fillRect(sg * 23.6 - 0.3, BR.pier.top, 0.6, 0.72);
    girder(ctx, P, xa, xb, BR.deckY, () => BR.deckY - 1.3, { seed: 70 + sg, rib: 1.5, ribOff: 0.2, splice: [sg * 29.5, sg * 41] });
    ctx.fillStyle = css(P.shade(hex('#d6d8da'), lerp(0.9, 0.4, P.back))); ctx.fillRect(xa, BR.deckY - 0.03, xb - xa, 0.06);
    if (P.lights > 0.3) for (let x = Math.ceil(xa); x < xb; x += 0.8) HB.glow(ctx, x, BR.deckY - 0.14, 0.34, [190, 228, 255], 0.85 * P.lights);
  }
  /* 橋の上の街灯（手前側） */
  function deckLamp(ctx, P, X) {
    world(ctx, () => { });
    HB.drawLamp(ctx, P, bx(X), by(BR.deckY), S * 0.92, 0);
  }
  HB.DECK_LAMPS = [-28.2, -38.6, 28.2, 38.6];

  HB.buildBridgeStatic = function (P) {
    const v = HB.view, xFarM = Math.max(Math.abs(v.x0), v.x1) / S + 4;
    const back = HB.layer(v.x0 - 40, by(BR.deckY) - 26, v.x1 + 40, cam.yw + 6);
    const front = HB.layer(v.x0 - 40, by(BR.deckY) - 150, v.x1 + 40, by(BR.deckY) + 4);
    let ctx = back.ctx;
    world(ctx, () => {
      /* 奥の手すり・床の見える面 */
      [-1, 1].forEach(sg => {
        const xa = sg < 0 ? -xFarM : BR.joint, xb = sg < 0 ? -BR.joint : xFarM;
        railing(ctx, P, xa, xb, BR.deckY + 0.13, true, 0.4);
        ctx.fillStyle = css(P.shade(hex('#b4b8bc'), lerp(0.95, 0.45, P.back))); ctx.fillRect(xa, BR.deckY, xb - xa, 0.13);
      });
      approach(ctx, P, -1, -xFarM); approach(ctx, P, 1, xFarM);
      pier(ctx, P, -1); pier(ctx, P, 1);
    });
    HB.applyGrain(ctx, back.x0, back.y0, back.w, back.h, 0.12, 1 / HB.view.px);
    ctx = front.ctx;
    world(ctx, () => {
      [-1, 1].forEach(sg => {
        const xa = sg < 0 ? -xFarM : BR.joint, xb = sg < 0 ? -BR.joint : xFarM;
        railing(ctx, P, xa, xb, BR.deckY, false, 0);
        /* 遮断機の柱 */
        const gx = sg * BR.gateX, kF = faceK(P);
        ctx.fillStyle = css(P.shade(hex('#f0c22a'), kF)); ctx.fillRect(gx - 0.2, BR.deckY, 0.4, 1.35);
        ctx.fillStyle = css(P.shade(hex('#22262b'), 0.5));
        for (let k = 0; k < 3; k++) HB.poly(ctx, [[gx - 0.2, BR.deckY + 0.1 + k * 0.42], [gx + 0.2, BR.deckY + 0.3 + k * 0.42], [gx + 0.2, BR.deckY + 0.5 + k * 0.42], [gx - 0.2, BR.deckY + 0.3 + k * 0.42]]), ctx.fill();
        ctx.fillStyle = css(P.shade(hex('#3b434c'), kF)); ctx.fillRect(gx - 0.3, BR.deckY + 1.35, 0.6, 0.5);
        /* 回転灯のポール */
        const bxm = sg * 23.7;
        ctx.fillStyle = css(P.shade(hex('#cfd5da'), kF)); ctx.fillRect(bxm - 0.06, BR.deckY, 0.12, 3.3);
        ctx.fillStyle = css(P.shade(hex('#3b434c'), kF)); ctx.fillRect(bxm - 0.22, BR.deckY + 3.3, 0.44, 0.14);
      });
    });
    HB.DECK_LAMPS.forEach(X => deckLamp(ctx, P, X));
    return { back: back, front: front };
  };

  /* ---------- 毎フレーム描くもの ---------- */
  /* 油圧シリンダー（黄色い胴＋銀色のロッド）。伸びて桁を押し上げる */
  HB.drawCylinder = function (ctx, P, i, th) {
    const lf = BR.leaf[i], kF = lerp(0.85, 0.3, P.back);
    const B = BR.toScreen(lf, 0, BR.cylBase[0], BR.cylBase[1]);
    const g0 = BR.lugPos(lf, th), G = [bx(lf.X + lf.dir * g0[0]), by(BR.pivY + g0[1])];
    const dx = G[0] - B[0], dy = G[1] - B[1], L = Math.hypot(dx, dy), body = lf.body * S, wb = 1.34 * S, wr = 0.62 * S;
    /* 油圧ホース */
    const hx = bx(lf.X + lf.dir * 0.2), hy = by(BR.pier.top - 0.3), ux = dx / L, uy = dy / L;
    ctx.lineCap = 'round'; ctx.strokeStyle = css(P.shade(hex('#1c1f23'), 0.6)); ctx.lineWidth = 2.6;
    for (let k = 0; k < 2; k++) {
      const t = body * (0.2 + k * 0.62), ex = B[0] + ux * t - uy * wb * 0.5 * lf.dir, ey = B[1] + uy * t + ux * wb * 0.5 * lf.dir;
      ctx.beginPath(); ctx.moveTo(hx, hy + k * 5); ctx.quadraticCurveTo(hx + lf.dir * (18 + k * 26), hy + 34 + k * 8, ex, ey); ctx.stroke();
    }
    ctx.save(); ctx.translate(B[0], B[1]); ctx.rotate(Math.atan2(dy, dx));
    /* ロッド（クロムめっき） */
    let g = ctx.createLinearGradient(0, -wr / 2, 0, wr / 2);
    const ch = P.shade(MAT.chrome, kF);
    g.addColorStop(0, css(HB.scl(ch, 0.55))); g.addColorStop(0.28, css(mix(ch, P.shade([255, 255, 255], 1), 0.75))); g.addColorStop(0.5, css(ch));
    g.addColorStop(0.78, css(HB.scl(ch, 0.5))); g.addColorStop(1, css(HB.scl(ch, 0.72)));
    ctx.fillStyle = g; ctx.fillRect(body - 4, -wr / 2, L - body + 4 - wr * 0.3, wr);
    /* 先端のクレビス */
    ctx.fillStyle = css(P.shade(hex('#3b434c'), kF));
    HB.rr(ctx, L - wr * 1.5, -wr * 0.85, wr * 2.1, wr * 1.7, wr * 0.5); ctx.fill();
    /* 胴（機械の黄色） */
    g = ctx.createLinearGradient(0, -wb / 2, 0, wb / 2);
    const y0 = P.shade(MAT.yellow, kF), y1 = P.shade(MAT.yellowDark, kF * 0.7);
    g.addColorStop(0, css(mix(y0, y1, 0.55))); g.addColorStop(0.26, css(mix(y0, P.shade([255, 250, 225], 1), 0.5))); g.addColorStop(0.48, css(y0));
    g.addColorStop(0.86, css(y1)); g.addColorStop(1, css(HB.scl(y1, 0.8)));
    ctx.fillStyle = g; HB.rr(ctx, -wb * 0.2, -wb / 2, body + wb * 0.2, wb, 3); ctx.fill();
    /* しま模様の端・バンド */
    ctx.fillStyle = css(P.shade(hex('#23272c'), 0.55));
    HB.rr(ctx, body - wb * 0.42, -wb * 0.56, wb * 0.5, wb * 1.12, 2); ctx.fill();
    ctx.fillRect(body * 0.34, -wb / 2, 3, wb); ctx.fillRect(body * 0.36 + 5, -wb / 2, 1.4, wb);
    ctx.save(); ctx.beginPath(); ctx.rect(wb * 0.1, -wb / 2, wb * 1.3, wb); ctx.clip();
    for (let k = -1; k < 5; k++) { HB.poly(ctx, [[wb * 0.1 + k * 7, -wb / 2], [wb * 0.1 + k * 7 + 3.5, -wb / 2], [wb * 0.1 + k * 7 - 3.5, wb / 2], [wb * 0.1 + k * 7 - 7, wb / 2]]); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = css([255, 255, 255], 0.22 * (1 - P.back * 0.6)); ctx.fillRect(0, -wb * 0.3, body - wb * 0.5, 1.4);
    ctx.restore();
    /* 根元と先端のピン */
    [[B, wb * 0.42], [G, wr * 0.62]].forEach(q => {
      const gg = ctx.createRadialGradient(q[0][0] - q[1] * 0.3, q[0][1] - q[1] * 0.3, 0.5, q[0][0], q[0][1], q[1]);
      gg.addColorStop(0, css(P.shade([255, 255, 255], kF))); gg.addColorStop(1, css(P.shade(hex('#6f7a84'), kF * 0.8)));
      ctx.fillStyle = css(P.shade(hex('#2b3138'), 0.5)); ctx.beginPath(); ctx.arc(q[0][0], q[0][1], q[1] * 1.35, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(q[0][0], q[0][1], q[1], 0, HB.TAU); ctx.fill();
    });
  };

  /* 機械室の弾み車（機械が動くと回る） */
  HB.drawFlywheel = function (ctx, P, sg, phase, run) {
    const x = bx(sg * 21.75), y = by(1.3), R = 0.70 * S, kF = lerp(0.8, 0.35, P.back) + P.lights * 0.4;
    ctx.save(); ctx.translate(x, y);
    if (P.lights > 0.3) { ctx.fillStyle = css([255, 196, 110], 0.5); ctx.beginPath(); ctx.arc(0, 0, R * 1.04, 0, HB.TAU); ctx.fill(); }
    ctx.rotate(phase * sg);
    ctx.strokeStyle = css(P.shade(MAT.yellow, kF)); ctx.lineWidth = R * 0.26; ctx.beginPath(); ctx.arc(0, 0, R * 0.76, 0, HB.TAU); ctx.stroke();
    ctx.lineWidth = R * 0.16; ctx.beginPath();
    for (let i = 0; i < 5; i++) { const a = i / 5 * HB.TAU; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R * 0.76, Math.sin(a) * R * 0.76); }
    ctx.stroke();
    ctx.fillStyle = css(P.shade(hex('#23272c'), 0.6)); ctx.beginPath(); ctx.arc(R * 0.76, 0, R * 0.12, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css(P.shade(MAT.chrome, kF)); ctx.beginPath(); ctx.arc(0, 0, R * 0.22, 0, HB.TAU); ctx.fill();
    ctx.restore();
    /* ガラスのつや */
    ctx.strokeStyle = css([255, 255, 255], 0.28); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, R * 0.86, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();
  };

  /* 遮断機の腕（a: 0=開いて立っている, 1=閉じて水平）と警報灯 */
  HB.drawGate = function (ctx, P, sg, a, blink) {
    const x = bx(sg * BR.gateX), y = by(BR.deckY + 1.6), len = 3.3 * S, w = 0.17 * S;
    const ang = lerp(-Math.PI / 2, 0, HB.ease(clamp(a, 0, 1)));   // 立→水平（岸側へ）
    ctx.save(); ctx.translate(x, y); ctx.scale(sg, 1); ctx.rotate(ang);
    ctx.fillStyle = css(P.shade(MAT.white, 0.85)); ctx.fillRect(0, -w / 2, len, w);
    ctx.fillStyle = css(P.shade(MAT.red, 0.85));
    for (let k = 0; k < 5; k++) ctx.fillRect(len * (0.08 + k * 0.2), -w / 2, len * 0.1, w);
    ctx.fillStyle = css(P.shade(hex('#3b434c'), 0.6)); ctx.fillRect(-w * 1.6, -w * 1.1, w * 3.2, w * 2.2);
    ctx.restore();
    /* 交互に光る赤い警報灯 */
    for (let k = 0; k < 2; k++) {
      const lx = x + (k ? 1 : -1) * 0.32 * S, ly = by(BR.deckY + 2.12), on = blink > 0 && ((blink * 2.2 + k * 0.5) % 1) < 0.5;
      ctx.fillStyle = css(P.shade(hex('#22262b'), 0.6)); ctx.beginPath(); ctx.arc(lx, ly, 0.2 * S, 0, HB.TAU); ctx.fill();
      ctx.fillStyle = on ? css([255, 70, 50]) : css(P.shade(hex('#7a2a22'), 0.7)); ctx.beginPath(); ctx.arc(lx, ly, 0.14 * S, 0, HB.TAU); ctx.fill();
      if (on) HB.glow(ctx, lx, ly, 1.0 * S, [255, 80, 50], 0.75);
    }
  };
  /* 回転灯（機械が動いているあいだ光る） */
  HB.drawBeacon = function (ctx, P, sg, t, on) {
    const x = bx(sg * 23.7), y = by(BR.deckY + 3.62), r = 0.2 * S;
    const pulse = on ? 0.5 + 0.5 * Math.sin(t * 9 + sg) : 0;
    ctx.fillStyle = on ? css(mix([200, 120, 20], [255, 214, 90], pulse)) : css(P.shade(hex('#c98a1e'), 0.7));
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.lineTo(x + r, y + r * 0.5); ctx.lineTo(x - r, y + r * 0.5); ctx.closePath(); ctx.fill();
    if (on) HB.glow(ctx, x, y, 1.9 * S * (0.6 + 0.4 * pulse), [255, 196, 70], 0.5 + 0.35 * pulse);
  };
  /* 船への信号（橋脚の水路側）: 赤=とまれ, 緑=とおれる */
  HB.drawSignal = function (ctx, P, sg, green) {
    const x = bx(sg * 18.05), y = by(1.7), s = S;
    ctx.fillStyle = css(P.shade(hex('#22262b'), 0.6)); HB.rr(ctx, x - 0.3 * s, y - 0.66 * s, 0.6 * s, 1.32 * s, 0.14 * s); ctx.fill();
    const rOn = !green, gOn = green;
    ctx.fillStyle = rOn ? css([255, 70, 50]) : css([70, 26, 22]); ctx.beginPath(); ctx.arc(x, y - 0.3 * s, 0.2 * s, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = gOn ? css([90, 255, 150]) : css([18, 60, 34]); ctx.beginPath(); ctx.arc(x, y + 0.3 * s, 0.2 * s, 0, HB.TAU); ctx.fill();
    if (rOn) HB.glow(ctx, x, y - 0.3 * s, 0.9 * s, [255, 80, 50], 0.6);
    if (gOn) HB.glow(ctx, x, y + 0.3 * s, 1.1 * s, [90, 255, 150], 0.75);
  };
})();
