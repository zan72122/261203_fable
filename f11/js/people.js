/* はねばし — 橋を渡る人たち（小さな人形）。橋が上がる前に岸側へ退き、遮断機のうしろで待つ */
(function () {
  'use strict';
  const HB = window.HB, css = HB.css, hex = HB.hex, mix = HB.mix, clamp = HB.clamp, BR = HB.BR, S = HB.cam.S;
  const SHIRT = ['#e8483a', '#f6c531', '#3d8fd9', '#4fae5b', '#ee7fae', '#8e6fd0', '#f08a3c', '#f3f1ea', '#38b0a8'].map(hex);
  const PANTS = ['#3a4a66', '#5a4636', '#2f3a44', '#7a8894', '#44506a'].map(hex);
  const SKIN = ['#f0c9a0', '#e8b88a', '#f6d6b4'].map(hex), HAIR = ['#2e2620', '#4a3526', '#1e1c1c', '#6b4a2e', '#8a8a8a'].map(hex);
  const SC = 1.14;   // 見やすさのためほんの少し大きめ

  const Pp = HB.people = { list: [], open: true, spawnT: 1.5, edge: 44, seed: HB.rng(77), hearts: 0 };
  const rnd = () => Pp.seed();
  const pick = a => a[(rnd() * a.length) | 0];

  function look(childish) {
    return { shirt: pick(SHIRT), pants: pick(PANTS), skin: pick(SKIN), hair: pick(HAIR), skirt: rnd() < 0.45, h: childish ? 1.05 + rnd() * 0.2 : 1.55 + rnd() * 0.22, hat: rnd() < 0.18 ? pick(SHIRT) : null };
  }
  function make(kind, side) {
    const p = { kind: kind, X: side * (Pp.edge + 2 + rnd() * 2), dir: -side, sp: 1.05 + rnd() * 0.35, ph: rnd() * 6, a: look(false), state: 'walk', wave: 0, done: false };
    if (kind === 'pair') { p.b = look(true); p.sp = 0.95; }
    if (kind === 'couple') { p.b = look(false); p.a.skirt = false; p.b.skirt = true; p.sp = 0.9; }
    if (kind === 'balloon') { p.a = look(true); p.a.skirt = true; p.sp = 0.95; p.bcol = pick(['#e8483a', '#f6c531', '#ee7fae'].map(hex)); }
    if (kind === 'dog') { p.dogc = pick(['#c99a5a', '#f1ece0', '#5a4636'].map(hex)); }
    if (kind === 'child') { p.a = look(true); p.sp = 1.25; }
    return p;
  }
  Pp.reset = function (edgeM) {
    Pp.edge = edgeM; Pp.list.length = 0; Pp.open = true; Pp.spawnT = 2;
    /* はじめから何人か歩いている */
    [['couple', -1, -17], ['balloon', 1, 13], ['adult', -1, -30], ['dog', 1, 30], ['child', 1, 19]].forEach(q => {
      const p = make(q[0], q[1]); p.X = q[2]; Pp.list.push(p);
    });
  };
  function width(p) { return (p.kind === 'pair' || p.kind === 'couple' || p.kind === 'dog') ? 1.5 : 0.9; }

  Pp.update = function (dt, open, shipPassing) {
    Pp.open = open;
    const L = Pp.list, wX = BR.waitX;
    /* 新しい人 */
    Pp.spawnT -= dt;
    if (Pp.spawnT <= 0 && L.length < 9) {
      const kinds = ['adult', 'adult', 'child', 'pair', 'balloon', 'dog', 'adult', 'couple'];
      let kind = pick(kinds);
      if (kind === 'couple' && L.some(p => p.kind === 'couple')) kind = 'adult';
      L.push(make(kind, rnd() < 0.5 ? -1 : 1)); Pp.spawnT = 2.6 + rnd() * 3.2;
    }
    if (!open && !L.some(p => p.kind === 'couple')) L.push(make('couple', -1));
    /* 橋を上げる前: 両岸ごとに「遮断機のうしろの待ち位置」を近い順に割りあてる。
       可動部の上にいる人がいちばん前（＝いちばん早く岸へ着ける位置）、来る人はその後ろ */
    if (!open) {
      for (let side = -1; side <= 1; side += 2) {
        const q = [];
        for (let k = 0; k < L.length; k++) {
          const p = L[k], ax = Math.abs(p.X);
          if ((p.X < 0 ? -1 : 1) !== side) { continue; }
          if (ax < wX || p.state === 'flee' || p.state === 'wait' || p.dir === -side) q.push(p); else p.slot = -1;
        }
        q.sort((a, b) => Math.abs(a.X) - Math.abs(b.X));
        let slot = wX + 0.25;
        for (let k = 0; k < q.length; k++) { const w = width(q[k]); q[k].slot = slot + w / 2; slot += w + 0.3; }
      }
    }
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; let v = p.sp * p.dir, moving = true;
      if (!open && p.slot >= 0) {
        const side = p.X < 0 ? -1 : 1, ax = Math.abs(p.X), d = ax - p.slot;
        if (ax < wX || p.state === 'flee') {
          /* 可動部の上: 近い岸へ早足で。岸に着いたら待ち位置まで進み、ふり返って橋のほうを向く */
          p.state = 'flee'; p.dir = side;
          v = side * Math.min(3.4, p.sp * (ax < wX ? 3.0 : 1.1));
          if (d >= 0) { p.state = 'wait'; p.dir = -side; v = 0; moving = false; }
        } else if (d > 0.06) { p.state = 'walk'; p.dir = -side; v = -side * p.sp; }          // 列のうしろまで歩く
        else if (d < -0.06) { v = side * 0.7; }                                              // 前の人のために一歩さがる
        else { p.state = 'wait'; p.dir = -side; v = 0; moving = false; }
      } else if (p.state === 'wait' || p.state === 'flee') p.state = 'walk';
      p.X += v * dt; p.moving = moving;
      if (moving) p.ph += Math.abs(v) * dt * 4.6;
      p.wave = clamp(p.wave + ((shipPassing && !moving) ? dt * 3 : -dt * 3), 0, 1);
      if (Math.abs(p.X) > Pp.edge + 5 && p.X * p.dir > 0) L.splice(i, 1);
    }
  };
  /* 可動部の上（と遮断機の内側）に誰もいないか */
  Pp.cleared = function () {
    for (let i = 0; i < Pp.list.length; i++) if (Math.abs(Pp.list[i].X) < BR.waitX - 0.05) return false;
    return true;
  };
  Pp.couple = function () { return Pp.list.find(p => p.kind === 'couple'); };

  /* ---- 描画 ---- */
  function tone(P, c, k) { return mix(P.shade(c, k), HB.scl(c, 0.82), 0.5 * P.lights); }
  function figure(ctx, P, x, y, o, ph, moving, dir, wave, t, armOut) {
    const h = o.h * S * SC, k = HB.lerp(0.85, 0.3, P.back);
    const leg = h * 0.42, body = h * 0.36, hr = h * 0.125, hipY = y - leg, shY = hipY - body, sw = moving ? Math.sin(ph) : 0;
    ctx.lineCap = 'round';
    /* あし */
    ctx.strokeStyle = css(tone(P, o.skirt ? o.skin : o.pants, k * 0.9)); ctx.lineWidth = h * 0.085;
    HB.line(ctx, x, hipY, x + sw * leg * 0.42, y - (sw > 0 ? 0 : h * 0.02)); HB.line(ctx, x, hipY, x - sw * leg * 0.42, y - (sw < 0 ? 0 : h * 0.02));
    /* うしろの腕 */
    ctx.strokeStyle = css(tone(P, o.shirt, k * 0.8)); ctx.lineWidth = h * 0.07;
    if (!armOut || armOut < 0) HB.line(ctx, x, shY + h * 0.04, x - sw * h * 0.14 - dir * h * 0.02, shY + body * 0.82);
    /* からだ */
    ctx.fillStyle = css(tone(P, o.shirt, k));
    if (o.skirt) { HB.poly(ctx, [[x - h * 0.1, shY], [x + h * 0.1, shY], [x + h * 0.2, hipY + h * 0.12], [x - h * 0.2, hipY + h * 0.12]]); ctx.fill(); }
    else { HB.rr(ctx, x - h * 0.115, shY, h * 0.23, body + h * 0.03, h * 0.06); ctx.fill(); }
    /* まえの腕（手をふる / つなぐ） */
    ctx.strokeStyle = css(tone(P, o.shirt, k)); ctx.lineWidth = h * 0.07;
    if (wave > 0.05) {
      const a = -1.1 - 0.5 * wave + Math.sin(t * 9) * 0.35 * wave, ex = x + Math.cos(a) * h * 0.3 * dir, ey = shY + h * 0.04 + Math.sin(a) * h * 0.3;
      HB.line(ctx, x, shY + h * 0.04, ex, ey); ctx.fillStyle = css(tone(P, o.skin, k)); ctx.beginPath(); ctx.arc(ex, ey, h * 0.045, 0, HB.TAU); ctx.fill();
    } else if (armOut) HB.line(ctx, x, shY + h * 0.04, x + armOut * h * 0.2, shY + body * 0.72);
    else HB.line(ctx, x, shY + h * 0.04, x + sw * h * 0.14 + dir * h * 0.02, shY + body * 0.82);
    /* あたま */
    const hy = shY - hr * 0.92;
    ctx.fillStyle = css(tone(P, o.skin, k)); ctx.beginPath(); ctx.arc(x, hy, hr, 0, HB.TAU); ctx.fill();
    ctx.fillStyle = css(tone(P, o.hair, k)); ctx.beginPath(); ctx.arc(x - dir * hr * 0.18, hy - hr * 0.12, hr * 1.02, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    if (o.skirt) { ctx.beginPath(); ctx.arc(x - dir * hr * 0.7, hy + hr * 0.3, hr * 0.62, 0, HB.TAU); ctx.fill(); }
    if (o.hat) { ctx.fillStyle = css(tone(P, o.hat, k)); ctx.beginPath(); ctx.arc(x, hy - hr * 0.3, hr * 1.04, Math.PI, 0); ctx.fill(); ctx.fillRect(x - hr * 1.0 + dir * hr * 0.5, hy - hr * 0.36, hr * 2.0, hr * 0.24); }
    return { shY: shY, hipY: hipY, h: h, hy: hy };
  }
  Pp.draw = function (ctx, P, t) {
    const y = HB.by(BR.deckY) + 0.6, L = Pp.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i], x = HB.bx(p.X), d = p.dir;
      if (x < HB.view.x0 - 40 || x > HB.view.x1 + 40) continue;
      if (p.kind === 'pair' || p.kind === 'couple') {
        const gap = (p.kind === 'pair' ? 0.62 : 0.7) * S * SC;
        const f1 = figure(ctx, P, x - gap / 2, y, p.a, p.ph, p.moving, d, p.wave, t, 1);
        const f2 = figure(ctx, P, x + gap / 2, y, p.b, p.ph + 1.6, p.moving, d, 0, t, -1);
        /* つないだ手 */
        ctx.strokeStyle = css(tone(P, p.a.skin, 0.8)); ctx.lineWidth = 2.2;
        HB.line(ctx, x - gap / 2 + f1.h * 0.2, f1.shY + f1.h * 0.26, x + gap / 2 - f2.h * 0.2, f2.shY + f2.h * 0.26);
      } else if (p.kind === 'balloon') {
        const f = figure(ctx, P, x, y, p.a, p.ph, p.moving, d, 0, t, d);
        const bx0 = x + d * f.h * 0.2, by0 = f.shY + f.h * 0.26, sway = Math.sin(t * 1.7 + p.ph) * 2.2 - d * (p.moving ? 3 : 0);
        ctx.strokeStyle = css(tone(P, hex('#eeeeee'), 0.8), 0.9); ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.quadraticCurveTo(bx0 + sway * 0.3, by0 - 12, bx0 + sway, by0 - 24); ctx.stroke();
        const g = ctx.createRadialGradient(bx0 + sway - 2, by0 - 32, 0.5, bx0 + sway, by0 - 30, 7.5);
        g.addColorStop(0, css(tone(P, mix(p.bcol, [255, 255, 255], 0.6), 1))); g.addColorStop(1, css(tone(P, p.bcol, 0.8)));
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(bx0 + sway, by0 - 30, 6, 7.2, 0, 0, HB.TAU); ctx.fill();
      } else if (p.kind === 'dog') {
        const f = figure(ctx, P, x, y, p.a, p.ph, p.moving, d, p.wave, t, d);
        const dx = x + d * 1.25 * S, dy = y, c = tone(P, p.dogc, 0.8), tr = p.moving ? Math.sin(p.ph * 2) : 0;
        ctx.strokeStyle = css(tone(P, hex('#b03a2c'), 0.8)); ctx.lineWidth = 0.8; HB.line(ctx, x + d * f.h * 0.2, f.shY + f.h * 0.26, dx - d * 2, dy - 8);
        ctx.strokeStyle = css(c); ctx.lineWidth = 2; ctx.lineCap = 'round';
        HB.line(ctx, dx - 3.5, dy - 5, dx - 3.5 + tr * 1.5, dy); HB.line(ctx, dx + 3.5, dy - 5, dx + 3.5 - tr * 1.5, dy);
        ctx.fillStyle = css(c); HB.rr(ctx, dx - 5.5, dy - 9.5, 11, 5.6, 2.6); ctx.fill();
        ctx.beginPath(); ctx.arc(dx + d * 6.2, dy - 10.4, 3.3, 0, HB.TAU); ctx.fill();
        HB.poly(ctx, [[dx + d * 4.6, dy - 12.6], [dx + d * 5.6, dy - 15.4], [dx + d * 7, dy - 12.8]]); ctx.fill();
        ctx.lineWidth = 1.5; HB.line(ctx, dx - d * 5.2, dy - 8.6, dx - d * 7.6, dy - 12.6 + Math.sin(t * 12) * 1.2);
        ctx.fillStyle = css([30, 26, 24]); ctx.beginPath(); ctx.arc(dx + d * 8.9, dy - 10.2, 0.8, 0, HB.TAU); ctx.fill();
      } else figure(ctx, P, x, y, p.a, p.ph, p.moving, d, p.wave, t, 0);
    }
  };
})();
