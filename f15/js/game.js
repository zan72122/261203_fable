// f15 ふうせん — あそびの進行
'use strict';

const Game = (function () {
  const S = {
    time: 0,
    slots: [],
    active: null,        // ノズルの上のふうせん
    mode: 'empty',       // empty / picking / attached / tying / returning
    modeT: 0,
    mv: null,            // 移動アニメ（選ぶ・もどす）
    hose: 0,             // ホースの中でまっている空気
    balls: [],           // 結んで部屋に放ったふうせん
    escapees: [],        // ノズルから外れて飛んでいるふうせん
    sparks: [],          // 画面の空気のつぶ
    ripples: [],
    lastInput: -100, lastStroke: -100, lastArrive: -100,
    gesture: null,
    holds: new Map(),
    collected: 0,
    airSpawn: 0,
    autoPump: false, autoNext: 0,
    trayCanvas: null, trayDirty: true, trayBox: null,
    hint: null,
    flash: 0,
    growLevel: -1,
  };

  // ---- 箱 -------------------------------------------------------------------
  const SLOT_LAYOUT = [
    // [列のx(U), 行(0奥/1手前), 向き]
    [-0.118, 0, -1.25], [0.0, 0, 1.75], [0.118, 0, -1.95],
    [-0.1, 1, 1.62], [0.0, 1, -1.6], [0.128, 1, 1.88],
  ];
  function trayGeo() {
    const V = View, U = V.U;
    const tx = Math.max(V.cx - 0.44 * U, 0.215 * U);
    const yb = V.H - 0.30 * U, yf = V.H - 0.075 * U;
    return { tx: tx, yb: yb, yf: yf, hwB: 0.17 * U, hwF: 0.2 * U, depth: 0.045 * U, front: 0.05 * U, U: U };
  }
  function slotPose(i) {
    const g = trayGeo(), L = SLOT_LAYOUT[i];
    const row = L[1];
    const y = row === 0 ? g.yb + 0.088 * g.U : g.yf - 0.068 * g.U;
    const x = g.tx + L[0] * g.U * (row === 0 ? 0.9 : 1.0);
    const long = S.slots[i] && S.slots[i].type.shape === 'long';
    return { x: x, y: y, ang: L[2], k: g.U * (row === 0 ? 0.6 : 0.66) * (long ? 0.8 : 1) };
  }
  // ふうせんの体の真ん中が (x,y) にくるように口の位置を決める
  function placeLying(b, pose) {
    b.ang = pose.ang; b.k = pose.k; b.sway = 0;
    b.lying = true; b.attached = false; b.tied = false; b.tieT = 0;
    b.disp = 0; b.dispV = 0; b.p = 0;
    b.droop = lyingDroop(b);
    b.computeShape();
    const a = lyingAnchor(b, pose);
    b.ax = a[0]; b.ay = a[1];
  }
  function lyingDroop(b) { return b.type.shape === 'long' ? 0.18 : 0.1; }
  // いまの形のまま、見た目のまん中が pose にくる口の位置
  function lyingAnchor(b, pose) {
    b.ax = 0; b.ay = 0;
    b.project();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < NPTS; i++) {
      const x = b.scr[i * 2], y = b.scr[i * 2 + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return [pose.x - (x0 + x1) * 0.5, pose.y - (y0 + y1) * 0.5];
  }
  function initSlots() {
    S.slots = [];
    for (let i = 0; i < BTYPES.length; i++) {
      const b = new Balloon(BTYPES[i]);
      S.slots.push({ type: BTYPES[i], ball: b, drop: 0 });
    }
    layoutSlots();
  }
  function layoutSlots() {
    for (let i = 0; i < S.slots.length; i++) {
      const s = S.slots[i];
      if (s.ball) placeLying(s.ball, slotPose(i));
    }
    S.trayDirty = true;
  }

  function drawTrayBox(ctx, g, front) {
    const U = g.U;
    const bl = g.tx - g.hwB, br = g.tx + g.hwB, fl = g.tx - g.hwF, fr = g.tx + g.hwF;
    if (!front) {
      // 影
      ctx.save();
      ctx.translate(g.tx, g.yf + g.front);
      ctx.scale(1, 0.18);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, g.hwF * 1.3);
      sg.addColorStop(0, 'rgba(40,25,15,0.4)'); sg.addColorStop(1, 'rgba(40,25,15,0)');
      ctx.fillStyle = sg; ctx.fillRect(-g.hwF * 1.3, -g.hwF * 1.3, g.hwF * 2.6, g.hwF * 2.6);
      ctx.restore();
      // 奥の内がわ
      let gr = ctx.createLinearGradient(0, g.yb, 0, g.yb + g.depth);
      gr.addColorStop(0, '#9c6d43'); gr.addColorStop(1, '#7a5130');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(bl, g.yb); ctx.lineTo(br, g.yb); ctx.lineTo(br - 0.004 * U, g.yb + g.depth); ctx.lineTo(bl + 0.004 * U, g.yb + g.depth); ctx.fill();
      // 底（内）
      gr = ctx.createLinearGradient(0, g.yb + g.depth, 0, g.yf);
      gr.addColorStop(0, '#b98a5c'); gr.addColorStop(1, '#d6a877');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(bl + 0.004 * U, g.yb + g.depth); ctx.lineTo(br - 0.004 * U, g.yb + g.depth); ctx.lineTo(fr, g.yf); ctx.lineTo(fl, g.yf); ctx.fill();
      // 横の内がわ
      ctx.fillStyle = 'rgba(110,70,40,0.55)';
      ctx.beginPath(); ctx.moveTo(bl, g.yb); ctx.lineTo(bl + 0.004 * U, g.yb + g.depth); ctx.lineTo(fl, g.yf); ctx.lineTo(fl - 0.012 * U, g.yf); ctx.fill();
      ctx.fillStyle = 'rgba(80,50,30,0.35)';
      ctx.beginPath(); ctx.moveTo(br, g.yb); ctx.lineTo(br - 0.004 * U, g.yb + g.depth); ctx.lineTo(fr, g.yf); ctx.lineTo(fr + 0.012 * U, g.yf); ctx.fill();
      // 奥のふち
      ctx.fillStyle = '#e2b887';
      ctx.fillRect(bl - 0.006 * U, g.yb - 0.008 * U, (br - bl) + 0.012 * U, 0.01 * U);
      return;
    }
    // 手前の板
    let gr = ctx.createLinearGradient(0, g.yf, 0, g.yf + g.front);
    gr.addColorStop(0, '#e9be8b'); gr.addColorStop(0.15, '#d39f69'); gr.addColorStop(1, '#a8743f');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(fl - 0.012 * U, g.yf); ctx.lineTo(fr + 0.012 * U, g.yf);
    ctx.lineTo(fr + 0.01 * U, g.yf + g.front); ctx.lineTo(fl - 0.01 * U, g.yf + g.front); ctx.closePath(); ctx.fill();
    // 木目
    ctx.strokeStyle = 'rgba(120,70,30,0.22)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = g.yf + g.front * (0.25 + i * 0.15);
      ctx.beginPath(); ctx.moveTo(fl, y);
      ctx.bezierCurveTo(fl + (fr - fl) * 0.3, y + Math.sin(i) * 2, fl + (fr - fl) * 0.7, y - Math.cos(i) * 2, fr, y);
      ctx.stroke();
    }
    // ふち
    ctx.fillStyle = '#f2cd9c';
    ctx.fillRect(fl - 0.012 * U, g.yf - 0.004 * U, (fr - fl) + 0.024 * U, 0.008 * U);
    // 横の板（左右）
    ctx.fillStyle = '#c99561';
    ctx.beginPath(); ctx.moveTo(bl - 0.006 * U, g.yb - 0.003 * U); ctx.lineTo(fl - 0.012 * U, g.yf); ctx.lineTo(fl - 0.01 * U, g.yf + g.front); ctx.lineTo(bl - 0.004 * U, g.yb + 0.01 * U); ctx.fill();
    ctx.beginPath(); ctx.moveTo(br + 0.006 * U, g.yb - 0.003 * U); ctx.lineTo(fr + 0.012 * U, g.yf); ctx.lineTo(fr + 0.01 * U, g.yf + g.front); ctx.lineTo(br + 0.004 * U, g.yb + 0.01 * U); ctx.fill();
  }

  // 箱（中のふうせんごと）を別キャンバスへ
  function renderTray() {
    const V = View, dpr = V.dpr, g = trayGeo(), U = g.U;
    const x0 = g.tx - g.hwF - 0.12 * U, x1 = g.tx + g.hwF + 0.12 * U;
    const y0 = g.yb - 0.14 * U, y1 = Math.min(V.H, g.yf + g.front + 0.04 * U);
    const w = x1 - x0, h = y1 - y0;
    if (!S.trayCanvas || S.trayCanvas.width !== Math.ceil(w * dpr) || S.trayCanvas.height !== Math.ceil(h * dpr)) {
      S.trayCanvas = makeCanvas(w * dpr, h * dpr);
    }
    const c = S.trayCanvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S.trayCanvas.width, S.trayCanvas.height);
    c.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr);
    drawTrayBox(c, g, false);
    // 奥の行から
    for (let i = 0; i < S.slots.length; i++) {
      const s = S.slots[i];
      if (!s.ball || s.drop > 0) continue;
      s.ball.project();
      Latex.draw(c, s.ball);
    }
    drawTrayBox(c, g, true);
    S.trayBox = { x: x0, y: y0, w: w, h: h };
    S.trayDirty = false;
  }

  function trayHit(x, y) {
    const g = trayGeo(), U = g.U;
    if (y < g.yb - 0.1 * U || y > g.yf + g.front + 0.05 * U) return -1;
    if (x < g.tx - g.hwF - 0.08 * U || x > g.tx + g.hwF + 0.07 * U) return -1;
    let best = -1, bd = 1e9;
    for (let i = 0; i < S.slots.length; i++) {
      const s = S.slots[i];
      if (!s.ball || s.drop > 0) continue;
      const p = slotPose(i);
      const d = dist(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // ---- ふうせんを選ぶ・ノズルへ -----------------------------------------------
  function lipPose() {
    return { x: View.nozzleX, y: View.nozzleY + 0.034 * View.U, ang: 0, k: View.U };
  }

  function pickSlot(i) {
    const s = S.slots[i];
    if (!s || !s.ball) return;
    if (S.mode === 'picking' || S.mode === 'returning' || S.mode === 'tying') return;
    if (S.returning) finishReturn();
    if (S.mode === 'attached' && S.active) {
      if (S.active.p < 0.06) {
        startReturn(S.active);
      } else {
        tieAndToss(0, -1, i);
        return;
      }
    }
    const b = s.ball;
    s.ball = null; s.taken = true;
    S.trayDirty = true;
    b.lying = false;
    S.mv = { b: b, slot: i, t: 0, dur: 0.62, from: { x: b.ax, y: b.ay, ang: b.ang, k: b.k, droop: b.droop } };
    S.mode = 'picking'; S.modeT = 0;
    S.active = b;
    S.hose = 0;
    S.growLevel = -1;
    Sound.pick();
  }

  function startReturn(b) {
    // しぼんだまま箱へもどす
    const slot = slotOfType(b.type);
    S.returning = { b: b, slot: slot, t: 0, dur: 0.5, from: { x: b.ax, y: b.ay, ang: b.ang + b.sway, k: b.k, droop: b.droop } };
    b.attached = false;
  }
  function finishReturn() {
    const m = S.returning;
    if (!m) return;
    const s = S.slots[m.slot];
    if (!s.ball) { s.ball = m.b; placeLying(m.b, slotPose(m.slot)); }
    s.taken = false;
    S.returning = null; S.trayDirty = true;
    Sound.plop();
  }
  function slotOfType(type) {
    for (let i = 0; i < S.slots.length; i++) if (S.slots[i].type === type) return i;
    return 0;
  }

  // ---- 結んで放る -------------------------------------------------------------
  function tieAndToss(dx, dy, nextSlot) {
    const b = S.active;
    if (!b || S.mode !== 'attached') return;
    S.mode = 'tying'; S.modeT = 0;
    S.tie = { dx: dx, dy: dy, next: nextSlot === undefined ? -1 : nextSlot, y0: b.ay };
    b.tied = true; b.tieT = 0;
    Pump.st.queue = 0;
    S.autoPump = false;
    Sound.tie();
  }

  function toss() {
    const b = S.active, T = S.tie;
    const V = View, U = V.U;
    b.attached = false;
    b.project();
    const X = (b.fcx - V.cx) / U, Y = V.Hc - (b.fcy - V.yh) / U;
    const shp = b.type.shape;
    const side = Math.random() < 0.5 ? -1 : 1;
    let rest;
    if (shp === 'long') rest = side * rr(1.4, 1.72);
    else if (shp === 'heart') rest = side * rr(0.5, 1.9);
    else rest = side * rr(1.7, 2.45);
    const fx = clamp(T.dx, -1, 1), fy = clamp(T.dy, -1, 1);
    const spot = chooseSpot(fx);
    const TT = 1.5;
    const ball = {
      b: b, X: X, Y: Y, Z: 1.0,
      vx: (spot.X - X) / TT * 1.35,
      vy: 0.75 + Math.max(0, -fy) * 0.5 + rr(0, 0.2),
      vz: (spot.Z - 1) / TT * 1.35,
      ang: b.ang + b.sway, angV: rr(-1.5, 1.5), rest: rest, t: 0,
      landed: false, sprite: null, sq: 0, sqV: 0, leaving: false, front: false,
      r: 0.1, rc: 0.1,
    };
    const sh = b.sh;
    if (shp === 'long') { ball.r = Math.max(sh.rb, LONG.rt); ball.rc = ball.r * 1.6; }
    else { ball.r = sh.a * 0.96; ball.rc = sh.a * 0.92; }
    ball.req = RND.Rfull * Math.cbrt(Math.max(0.02, b.p));
    S.balls.push(ball);
    S.active = null;
    S.mode = 'empty'; S.modeT = 0;
    Sound.toss();
    // 箱に新しいのを入れる
    const si = slotOfType(b.type);
    const nb = new Balloon(b.type);
    S.slots[si].ball = nb; S.slots[si].drop = 1;
    placeLying(nb, slotPose(si));
    S.trayDirty = true;
    S.collected++;
    // 多くなったら古いのから部屋の外へころがっていく
    const stay = S.balls.filter(q => !q.leaving);
    if (stay.length > 8) {
      const old = stay[0];
      old.leaving = true;
      old.vx += (old.X < 0 ? -1 : 1) * 1.2; old.vy += 1.2;
      old.sprite = null;
    }
    if (S.collected % 4 === 0) setTimeout(celebrate, 1400);
    if (T.next >= 0) setTimeout(function () { if (S.mode === 'empty') pickSlot(T.next); }, 260);
  }

  // 部屋の空いているところ（画面の左・右のすきま）を選ぶ
  function chooseSpot(fx) {
    const V = View, U = V.U;
    const cand = [];
    const L = [0.12, 0.21, 0.3], R = [0.71, 0.79];
    const add = (f, side) => { for (const Z of [2.0, 2.22]) cand.push({ f: f, Z: Z, side: side }); };
    L.forEach(f => add(f, -1)); R.forEach(f => add(f, 1));
    let best = null, bs = 1e9;
    for (const c of cand) {
      const X = (c.f * V.W - V.cx) / U * c.Z;
      let sc = rr(0, 0.6);
      for (const q of S.balls) { if (q.leaving) continue; const d = Math.hypot(q.X - X, q.Z - c.Z); if (d < 0.6) sc += (0.6 - d) * 4; }
      if (fx < -0.25 && c.side > 0) sc += 1.2;
      if (fx > 0.25 && c.side < 0) sc += 0.8;
      if (c.side > 0) sc += 0.3;
      if (sc < bs) { bs = sc; best = { X: X, Z: c.Z }; }
    }
    return best;
  }

  function celebrate() {
    Sound.cheer(3);
    for (const q of S.balls) {
      if (q.leaving) continue;
      if (q.Y - q.r < 0.02) { q.vy += rr(1.6, 2.4); q.angV += rr(-1, 1); }
    }
  }

  // ---- ノズルから外れる（入れすぎ）-------------------------------------------
  function slipOff() {
    const b = S.active;
    if (!b) return;
    b.attached = false; b.openNeck = true;
    b.project();
    const e = {
      b: b, x: b.fcx, y: b.fcy, vx: rr(-0.2, 0.2) * View.U, vy: -0.6 * View.U,
      ang: b.ang + b.sway, angV: rr(-3, 3), t: 0, phase: 'fly', slot: slotOfType(b.type),
    };
    S.escapees.push(e);
    S.active = null; S.mode = 'empty'; S.modeT = 0;
    S.hose = 0; Pump.st.queue = 0; S.autoPump = false;
    Sound.popOff();
    Sound.fly(2.6);
  }

  // ---- 入力 -------------------------------------------------------------------
  function pointerDown(id, x, y) {
    Sound.init();
    S.lastInput = S.time;
    S.ripples.push({ x: x, y: y, t: 0 });
    if (S.ripples.length > 6) S.ripples.shift();
    S.autoPump = false;
    // 1) 箱
    const si = trayHit(x, y);
    if (si >= 0) { pickSlot(si); return; }
    // 2) ノズルの上のふうせん（さわるとへこむ・はじくと結んで放る）
    const b = S.active;
    if (b && S.mode === 'attached' && b.hitTest(x, y, View.U * 0.03)) {
      dent(b, x, y);
      if (b.p >= 0.18) {
        S.gesture = { id: id, x: x, y: y, t: S.time, done: false };
        S.holds.set(id, { pumpLater: S.time + 0.16 });
        return;
      }
    }
    // 3) 部屋のふうせん
    const ball = ballHit(x, y);
    if (ball) { pokeBall(ball); return; }
    // 4) それ以外はぜんぶポンプ
    S.holds.set(id, { pumpLater: 0 });
    pumpOnce();
  }
  function pointerMove(id, x, y) {
    const g = S.gesture;
    if (g && g.id === id && !g.done && S.mode === 'attached') {
      const dx = x - g.x, dy = y - g.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > View.U * 0.07 && S.time - g.t < 0.6) {
        g.done = true;
        S.holds.delete(id);
        tieAndToss(dx / d, dy / d);
      }
    }
  }
  function pointerUp(id) {
    const h = S.holds.get(id);
    if (h && h.pumpLater > 0 && S.gesture && S.gesture.id === id && !S.gesture.done) {
      // 短くさわっただけ: ポンプを一回
      if (S.time < h.pumpLater) pumpOnce();
    }
    S.holds.delete(id);
    if (S.gesture && S.gesture.id === id) S.gesture = null;
  }

  function pumpOnce() {
    S.lastStroke = S.time;
    Pump.press();
  }

  function dent(b, x, y) {
    // さわったところがへこむ
    const dx = x - b.fcx, dy = y - b.fcy;
    const c = Math.cos(-b.fang), s = Math.sin(-b.fang);
    const u = dx * c - dy * s, v = dx * s + dy * c;
    const th = Math.atan2(u, -v);
    addBump(b, th, -0.012, 0.12);
    b.swayV += clamp(-u / (b.fA + 1), -1, 1) * 0.6;
    b.sqV -= 0.25;
    Sound.poke();
  }
  function addBump(b, th, amp, w) {
    const sig = clamp(Math.abs(th) / Math.PI, 0, 1);
    b.bumps.push({ side: th >= 0 ? 1 : -1, s: sig, w: w || 0.09, a0: amp, amp: amp, t: 0 });
    if (b.bumps.length > 10) b.bumps.shift();
  }

  function ballHit(x, y) {
    const V = View;
    let best = null, bd = 1e9;
    for (const q of S.balls) {
      if (q.leaving) continue;
      const sx = V.px(q.X, q.Z), sy = V.py(q.Y, q.Z);
      const r = (q.rc + 0.03) * V.U / q.Z;
      const d = dist(x, y, sx, sy);
      if (d < r && q.Z < bd) { bd = q.Z; best = q; }
    }
    return best;
  }
  function shakeConfetti(q, imp) {
    const bb = q.b;
    if (!bb.confetti) return;
    // 中の紙ふぶきが動くあいだは 絵にせずに描く
    q.shakeT = q.t; q.sprite = null;
    const A = bb.ang + bb.sway, gu = Math.sin(A), gv = -Math.cos(A);
    for (const c of bb.confetti) {
      if (c.stick >= 0 && Math.random() < 0.3) c.stick = -1;
      const k = imp * rr(0.4, 1.6);
      c.vu -= gu * k; c.vv -= gv * k;
      c.vu += rr(-0.5, 0.5) * imp; c.vv += rr(-0.5, 0.5) * imp;
    }
  }
  function pokeBall(q) {
    shakeConfetti(q, 1.5);
    q.vy = Math.max(q.vy, 0) + rr(2.0, 2.8) * Math.min(1.3, 0.3 / Math.max(0.12, q.req) + 0.2);
    q.vx += rr(-0.5, 0.5); q.vz += rr(-0.3, 0.3);
    q.angV += rr(-2, 2);
    q.sqV -= 1.2;
    Sound.poke();
  }

  // ---- 更新 -------------------------------------------------------------------
  function update(dt) {
    S.time += dt;
    const V = View, U = V.U;

    // ポンプ（押しっぱなし）
    let hold = false;
    for (const [id, h] of S.holds) {
      if (h.pumpLater > 0) {
        if (S.time >= h.pumpLater) { h.pumpLater = 0; pumpOnce(); }
        else continue;
      }
      hold = true;
    }
    Pump.st.hold = hold || S.autoPump;
    if (hold) S.lastStroke = S.time;
    if (S.autoPump && !Pump.busy && S.mode === 'attached') Pump.press();
    const b = S.active;
    Pump.st.resist = (b && S.mode === 'attached') ? clamp(b.pressure() / 0.62, 0, 1.3) : 0;
    Pump.update(dt);

    // 選ぶアニメ
    if (S.mode === 'picking' && S.mv) {
      const m = S.mv, bb = m.b;
      m.t += dt / m.dur;
      const q = easeInOut(Math.min(1, m.t));
      const to = lipPose();
      const arc = Math.sin(q * Math.PI) * U * 0.22;
      bb.ax = lerp(m.from.x, to.x, q);
      bb.ay = lerp(m.from.y, to.y, q) - arc;
      // 近いほうへまわる
      let a0 = m.from.ang;
      bb.ang = lerp(a0, 0, q);
      bb.k = lerp(m.from.k, to.k, q);
      bb.droop = lerp(m.from.droop, 0.35, q);
      if (m.t >= 1) {
        S.mode = 'attached'; S.modeT = 0; S.mv = null;
        bb.attached = true; bb.ax = to.x; bb.ay = to.y; bb.ang = 0; bb.k = to.k;
        bb.droopV = 2.5; bb.swayV = rr(-0.8, 0.8);
        Sound.attach();
      }
      bb.computeShape();
    }

    // もどすアニメ
    if (S.returning) {
      const m = S.returning, bb = m.b;
      m.t += dt / m.dur;
      const q = easeInOut(Math.min(1, m.t));
      const to = slotPose(m.slot);
      bb.ang = lerp(m.from.ang, to.ang, q); bb.k = lerp(m.from.k, to.k, q);
      bb.droop = lerp(m.from.droop, lyingDroop(bb), q);
      bb.computeShape();
      const an = lyingAnchor(bb, to);
      bb.ax = lerp(m.from.x, an[0], q); bb.ay = lerp(m.from.y, an[1], q) - Math.sin(q * Math.PI) * U * 0.12;
      if (m.t >= 1) finishReturn();
    }

    if (b && (S.mode === 'attached' || S.mode === 'tying')) updateActive(b, dt);

    // 結んで放ったふうせん
    updateBalls(dt);
    // 飛んでいるふうせん
    for (let i = S.escapees.length - 1; i >= 0; i--) if (updateEscapee(S.escapees[i], dt)) S.escapees.splice(i, 1);

    // 箱に新しく入るふうせん
    for (const s of S.slots) {
      if (s.drop > 0) { s.drop -= dt * 2.2; if (s.drop <= 0) { s.drop = 0; S.trayDirty = true; Sound.plop(); } }
    }

    // 画面のつぶ
    for (let i = S.sparks.length - 1; i >= 0; i--) {
      const p = S.sparks[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3);
      if (p.t > p.life) S.sparks.splice(i, 1);
    }
    for (let i = S.ripples.length - 1; i >= 0; i--) { S.ripples[i].t += dt; if (S.ripples[i].t > 0.6) S.ripples.splice(i, 1); }

    updateHints(dt);
  }

  function updateActive(b, dt) {
    const U = View.U;
    if (S.mode === 'attached') {
      const lp = lipPose();
      b.ax = lp.x; b.ay = lp.y; b.k = lp.k;
      // 空気の流れ: ホースの圧 と ゴムの押し返す圧 の差で入る
      const Pb = b.pressure();
      const Ph = 15 * S.hose;
      let q = 0;
      if (S.hose > 0 && Ph > Pb) {
        q = Math.min(S.hose, 0.55 * (Ph - Pb) * dt);
        b.p += q; S.hose -= q;
      }
      S.airSpawn += q * 200;
      b.jet = lerp(b.jet || 0, q / dt, 1 - Math.exp(-dt * 8));
      if (q > 0) {
        b.sqV += q * 40 * (b.type.shape === 'long' ? 0.3 : 1);
        b.swayV += (Math.random() - 0.5) * q * 30;
        if (b.p > 0.98) Sound.creak(b.p - 0.9);
      }
      if (b.p >= b.type.pmax) { slipOff(); return; }
      // いっぱいに近いと ゴムがぴんと張って かすかにふるえる
      if (b.p > 1.0) b.swayV += (Math.random() - 0.5) * 6 * (b.p - 1.0) * dt * 60;
      // 大きくなったら音が上がる
      const lvl = Math.floor(Math.cbrt(b.p) * 12 + 0.2);
      if (lvl > S.growLevel && q > 0) { S.growLevel = lvl; Sound.grow(lvl); }
    } else if (S.mode === 'tying') {
      S.modeT += dt;
      const t = S.modeT / 0.5;
      b.tieT = clamp(t * 1.3, 0, 1);
      b.ay = lerp(S.tie.y0, S.tie.y0 - U * 0.06, easeInOut(t));
      b.spinV += dt * 4;
      if (t >= 1) { toss(); return; }
    }
    stepBody(b, dt);
    // 空気のつぶを出す
    while (S.airSpawn >= 1) {
      S.airSpawn -= 1;
      if (b.parts.length > 60) break;
      const sp = rr(2.4, 3.6);
      const a = rr(-0.75, 0.75);
      b.parts.push({ u: rr(-0.06, 0.06), v: -0.88, vu: Math.sin(a) * sp, vv: Math.cos(a) * sp, a: 0, s: rr(0.05, 0.08), t: 0, life: 0.9, hit: false });
    }
    S.airSpawn = Math.min(S.airSpawn, 3);
  }

  // ふうせんの体の動き（大きさ・ぷるぷる・ゆれ・しわ・中のつぶ）
  function stepBody(b, dt) {
    const target = Math.cbrt(Math.max(0, b.p));
    b.dispV += (120 * (target - b.disp) - 10 * b.dispV) * dt;
    b.disp += b.dispV * dt;
    if (b.disp < 0) { b.disp = 0; b.dispV = 0; }
    b.sqV += (-260 * b.sq - 8 * b.sqV) * dt;
    b.sq += b.sqV * dt;
    b.sq = clamp(b.sq, -0.12, 0.12);
    const big = Math.cbrt(Math.max(0.01, b.p));
    const ks = b.attached ? 26 / (0.4 + big) : 0;
    b.swayV += (-ks * b.sway - 2.2 * b.swayV) * dt;
    b.sway += b.swayV * dt;
    b.sway = clamp(b.sway, -0.35, 0.35);
    const dT = b.sh.droopT === undefined ? 1 : b.sh.droopT;
    b.droopV += (30 * (dT - b.droop) - 5 * b.droopV) * dt;
    b.droop += b.droopV * dt;
    b.droop = clamp(b.droop, -0.2, 1.3);
    b.spin += b.spinV * dt; b.spinV *= Math.exp(-dt * 0.8);
    // 内側のふくらみ
    for (let i = b.bumps.length - 1; i >= 0; i--) {
      const bp = b.bumps[i];
      bp.t += dt;
      bp.amp = bp.a0 * Math.exp(-bp.t * 5) * Math.cos(bp.t * 24);
      if (bp.t > 1) b.bumps.splice(i, 1);
    }
    // 空気のつぶ: 内からかべにあたって、かべを押す
    for (let i = b.parts.length - 1; i >= 0; i--) {
      const p = b.parts[i];
      p.t += dt;
      p.u += p.vu * dt; p.v += p.vv * dt;
      p.a = 0.3 * smoothstep(0, 0.06, p.t) * (1 - smoothstep(p.life * 0.55, p.life, p.t));
      const r2 = p.u * p.u + p.v * p.v;
      if (r2 > 0.86 && !p.hit) {
        p.hit = true;
        const th = Math.atan2(p.u, p.v);
        if (Math.random() < 0.5) addBump(b, th, (0.0035 + 0.004 * Math.random()) * (0.3 + 0.7 * Math.cbrt(b.p)), 0.07);
        // はねかえる
        const r = Math.sqrt(r2), nu = p.u / r, nv = p.v / r;
        const dot = p.vu * nu + p.vv * nv;
        p.vu = (p.vu - 2 * dot * nu) * 0.3; p.vv = (p.vv - 2 * dot * nv) * 0.3;
        p.u = nu * 0.92; p.v = nv * 0.92;
        p.life = Math.min(p.life, p.t + 0.2);
      }
      if (p.t > p.life) b.parts.splice(i, 1);
    }
    // 紙ふぶき
    if (b.confetti) stepConfetti(b, dt);
    b.computeShape();
  }

  function stepConfetti(b, dt) {
    const J = b.jet || 0;
    const fall = 0.5;
    // 重力の向き（体の向きで見て）
    const A = b.ang + b.sway, gu = Math.sin(A), gv = -Math.cos(A);
    for (const c of b.confetti) {
      if (c.stick >= 0) { c.flip += c.vf * dt * 0.05; continue; }
      // 紙はひらひら ゆっくり落ちる
      c.vv += (fall * gv - c.vv) * 2.0 * dt;
      c.vu += (fall * gu - c.vu) * 1.2 * dt;
      // 口から入ってくる空気のすじにふき上げられ、上で左右に広がる
      if (J > 0.01) {
        const jw = Math.exp(-(c.u / 0.3) * (c.u / 0.3));
        c.vv += J * jw * 26 * dt * (0.6 + Math.random() * 0.8);
        c.vu += (c.u * 3 + (Math.random() - 0.5) * 4) * J * dt * (c.v > 0.2 ? 6 : 1.5);
      }
      c.vu += Math.sin(c.flip) * 0.4 * dt;
      c.u += c.vu * dt; c.v += c.vv * dt;
      const r2 = c.u * c.u + c.v * c.v;
      if (r2 > 0.82) {
        const r = Math.sqrt(r2);
        c.u = c.u / r * 0.905; c.v = c.v / r * 0.905;
        c.vu *= -0.3; c.vv *= -0.3;
        if (Math.random() < 0.02 && b.disp > 0.5) c.stick = 1; // 静電気でかべにくっつく
      }
      c.rot += c.vr * dt * (Math.abs(c.vv) + 0.2);
      c.flip += c.vf * dt * (Math.abs(c.vv) + Math.abs(c.vu) + 0.1);
    }
  }

  // ---- 部屋のふうせん（3D: X 右, Y 上, Z 奥） ----
  function updateBalls(dt) {
    const V = View;
    const halfW = V.W / 2 / V.U;
    for (let i = S.balls.length - 1; i >= 0; i--) {
      const q = S.balls[i];
      q.t += dt;
      const qq = q.req / RND.Rfull;
      const m = 3 + 25 * qq * qq * qq;
      const g = 58.8 / m;
      const cd = 500 * 0.0198 * qq * qq / m;
      const sp = Math.sqrt(q.vx * q.vx + q.vy * q.vy + q.vz * q.vz);
      q.vx -= cd * sp * q.vx * dt; q.vy -= (g + cd * sp * q.vy) * dt; q.vz -= cd * sp * q.vz * dt;
      q.X += q.vx * dt; q.Y += q.vy * dt; q.Z += q.vz * dt;
      // 床
      if (q.Y - q.r < 0) {
        q.Y = q.r;
        if (q.vy < 0) {
          const imp = -q.vy;
          if (imp > 0.35) {
            q.vy = imp * 0.52; q.sqV -= imp * 0.9;
            shakeConfetti(q, imp);
            Sound.bounce(imp / 3.2 * (q.Z < 1.6 ? 1 : 0.7) * (q.leaving ? 0.5 : 1));
            if (!q.landed) { q.landed = true; }
          } else if (q.leaving) {
            // 出ていくふうせんは ぽんぽん はねながら
            q.vy = rr(1.0, 1.3); q.sqV -= 0.6;
            q.angV += (q.X < 0 ? -1 : 1) * rr(1, 2.5);
          } else q.vy = 0;
          if (!q.leaving) { q.vx *= 0.82; q.vz *= 0.82; }
          q.angV += q.vx * 2;
        }
        if (!q.leaving) { q.vx *= Math.exp(-dt * 1.2); q.vz *= Math.exp(-dt * 1.2); }
      }
      // 奥の壁・手前のさかい・左右
      if (q.Z > V.Zb - q.r) { q.Z = V.Zb - q.r; q.vz = -Math.abs(q.vz) * 0.5; }
      if (q.Z > 1.8) q.front = true;
      if (q.front && q.Z < 1.75) { q.Z = 1.75; q.vz = Math.abs(q.vz) * 0.4; }
      if (!q.leaving) {
        const lim = q.Z * halfW - q.r * 1.2;
        if (q.X < -lim) { q.X = -lim; q.vx = Math.abs(q.vx) * 0.5; }
        if (q.X > lim) { q.X = lim; q.vx = -Math.abs(q.vx) * 0.5; }
      } else {
        q.lt = (q.lt || 0) + dt;
        q.vx += ((q.X < 0 ? -1 : 1) * 1.1 - q.vx) * 1.5 * dt;
        if (Math.abs(q.X) > q.Z * halfW + q.r * 3 || q.lt > 12) { S.balls.splice(i, 1); continue; }
      }
      // 向き: 床ではねるうちに おちつく向きへ
      const tr = q.landed ? 5 : 1.6;
      q.angV += ((q.rest - q.ang) * tr - q.angV * 2.4) * dt;
      q.ang += q.angV * dt;
      q.sqV += (-200 * q.sq - 7 * q.sqV) * dt; q.sq += q.sqV * dt; q.sq = clamp(q.sq, -0.15, 0.12);
      // 紙ふぶきなど中のものを動かす（まだ絵になっていないとき）
      if (!q.sprite) {
        const bb = q.b;
        bb.tieT = Math.min(1, bb.tieT + dt * 3);
        bb.sq = q.sq; bb.sway = 0; bb.ang = q.ang;
        bb.spin += dt * (q.vx * 2);
        if (bb.confetti) stepConfetti(bb, dt);
        // 内のつぶは消していく
        for (let k = bb.parts.length - 1; k >= 0; k--) { bb.parts[k].t += dt; if (bb.parts[k].t > bb.parts[k].life) bb.parts.splice(k, 1); else bb.parts[k].a *= Math.exp(-dt * 4); }
        bb.computeShape();
      }
    }
    // ふうせんどうしがぶつかる
    const n = S.balls.length;
    for (let i = 0; i < n; i++) {
      const a = S.balls[i];
      for (let j = i + 1; j < n; j++) {
        const c = S.balls[j];
        if (a.leaving || c.leaving) continue;
        const dx = c.X - a.X, dy = c.Y - a.Y, dz = c.Z - a.Z;
        const md = a.rc + c.rc;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= md * md || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d;
        const ov = (md - d) * 0.5;
        a.X -= nx * ov; a.Y -= ny * ov; a.Z -= nz * ov;
        c.X += nx * ov; c.Y += ny * ov; c.Z += nz * ov;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny + (c.vz - a.vz) * nz;
        if (rv < 0) {
          const j2 = -rv * 0.75;
          a.vx -= nx * j2; a.vy -= ny * j2; a.vz -= nz * j2;
          c.vx += nx * j2; c.vy += ny * j2; c.vz += nz * j2;
          if (-rv > 0.6) Sound.bounce(-rv / 5);
        }
      }
      if (a.Y < a.r) a.Y = a.r;
    }
  }

  // 飛んでいるふうせん（口から空気が出る力で進む）
  function updateEscapee(e, dt) {
    const b = e.b, V = View, U = V.U;
    e.t += dt;
    if (e.phase === 'fly') {
      const out = (b.p * 1.25 + 0.02) * dt;
      b.p = Math.max(0, b.p - out);
      const big = Math.cbrt(b.p);
      const dir = [Math.sin(e.ang), -Math.cos(e.ang)];
      const spd = U * (0.55 + 1.1 * big);
      e.vx += (dir[0] * spd - e.vx) * 3.2 * dt;
      e.vy += (dir[1] * spd - e.vy) * 3.2 * dt + U * 0.25 * dt;
      e.angV += (Math.random() - 0.5) * 46 * dt;
      e.angV *= Math.exp(-dt * 1.6);
      e.ang += e.angV * dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      // 画面の中にとどめる
      const m = U * 0.12;
      if (e.x < m && e.vx < 0) { e.vx *= -0.6; e.angV += 3; }
      if (e.x > V.W - m && e.vx > 0) { e.vx *= -0.6; e.angV -= 3; }
      if (e.y < m && e.vy < 0) { e.vy *= -0.6; e.angV += 2; }
      if (e.y > V.H - U * 0.25 && e.vy > 0) { e.vy *= -0.6; e.angV -= 2; }
      // 口から出る空気
      if (Math.random() < 0.9) {
        b.toScreen(0, 0, Balloon._tmp);
        const t = Balloon._tmp;
        S.sparks.push({ x: t[0], y: t[1], vx: -e.vx * 0.3 - dir[0] * U * rr(0.4, 0.8) + rr(-1, 1) * U * 0.1, vy: -e.vy * 0.3 - dir[1] * U * rr(0.4, 0.8) + rr(-1, 1) * U * 0.1, t: 0, life: rr(0.3, 0.6), s: rr(0.008, 0.016) * U });
      }
      if (b.p < 0.02 || e.t > 4.5) {
        e.phase = 'home'; e.t = 0;
        e.from = { x: b.ax, y: b.ay, ang: e.ang, k: b.k }; e.fromDroop = b.droop;
      }
    } else {
      // しぼんでひらひら箱へもどる
      const to = slotPose(e.slot);
      const q = easeInOut(Math.min(1, e.t / 1.1));
      b.p = 0;
      b.ang = lerp(e.from.ang, to.ang + Math.round((e.from.ang - to.ang) / TAU) * TAU, q);
      b.k = lerp(e.from.k, to.k, q);
      b.droop = lerp(e.fromDroop, lyingDroop(b), q);
      b.computeShape();
      const an = lyingAnchor(b, to);
      b.ax = lerp(e.from.x, an[0], q) + Math.sin(e.t * 9) * U * 0.03 * (1 - q);
      b.ay = lerp(e.from.y, an[1], q);
      if (e.t >= 1.1) {
        const s = S.slots[e.slot];
        b.openNeck = false; b.pre = Math.min(1.15, b.pre + 0.07);
        b.parts.length = 0;
        s.ball = b; s.drop = 0; s.taken = false;
        placeLying(b, to);
        S.trayDirty = true;
        Sound.plop();
        return true;
      }
      b.disp = Math.max(0, b.disp - dt * 2);
      return false;
    }
    // 体の向きと口の位置
    b.ang = e.ang; b.sway = 0;
    stepBodyFree(b, dt);
    const sh = b.sh;
    b.ax = e.x - Math.sin(b.ang) * sh.yc * b.k;
    b.ay = e.y + Math.cos(b.ang) * sh.yc * b.k;
    return false;
  }
  function stepBodyFree(b, dt) {
    const target = Math.cbrt(Math.max(0, b.p));
    b.dispV += (160 * (target - b.disp) - 12 * b.dispV) * dt;
    b.disp += b.dispV * dt;
    if (b.disp < 0) { b.disp = 0; b.dispV = 0; }
    b.sq = Math.sin(S.time * 31) * 0.015 * Math.cbrt(b.p);
    b.droop = lerp(b.droop, b.sh.droopT * 0.6, dt * 4);
    if (b.confetti) stepConfetti(b, dt);
    for (let i = b.parts.length - 1; i >= 0; i--) { const p = b.parts[i]; p.t += dt; if (p.t > p.life) b.parts.splice(i, 1); }
    b.computeShape();
  }

  // ---- ヒント・自動 -----------------------------------------------------------
  function updateHints(dt) {
    const idle = S.time - S.lastInput;
    const sinceStroke = S.time - S.lastStroke;
    const b = S.active;
    S.hint = null;
    if (S.mode === 'empty' && !S.returning) {
      if (idle > 2.2 && S.escapees.length === 0) S.hint = { kind: 'tray' };
      if (idle > 7.5 && S.escapees.length === 0 && S.time - (S.lastAuto || -100) > 4) {
        // 自分で次のふうせんを選ぶ
        const avail = []; S.slots.forEach((s, i) => { if (s.ball && !s.drop) avail.push(i); });
        if (avail.length) { pickSlot(avail[(Math.random() * avail.length) | 0]); S.lastAuto = S.time; }
      }
    } else if (S.mode === 'attached' && b) {
      if (b.p < 0.3) {
        if (idle > 2.5) S.hint = { kind: 'pump' };
        if (idle > 8) S.autoPump = true;
      } else {
        if (S.autoPump && b.p > 0.86) { S.autoPump = false; S.lastStroke = S.time; }
        if (!S.autoPump && sinceStroke > 2.4 && idle > 2.4) S.hint = { kind: 'flick' };
        if (!S.autoPump && sinceStroke > 7.5 && idle > 7.5) { tieAndToss(rr(-0.4, 0.4), -0.8); S.lastAuto = S.time; }
      }
      if (S.autoPump) S.hint = { kind: 'pump', auto: true };
    }
    if (S.hint) S.hintT = (S.hintT || 0) + dt; else S.hintT = 0;
  }

  // ---- 空気がポンプから出た・ノズルに着いた ----
  Pump.st.onPuff = function (resist) {
    S.lastStroke = S.time;
    Sound.pump(1, resist > 0.85);
    if (S.active && S.mode === 'attached') S.active.swayV += rr(-0.2, 0.2);
  };
  Pump.st.onArrive = function () {
    const b = S.active;
    S.lastArrive = S.time;
    if (b && S.mode === 'attached') {
      S.hose += b.type.stroke;
    } else {
      // ふうせんがないと空気はそのまま出ていく
      const U = View.U;
      for (let i = 0; i < 10; i++) {
        S.sparks.push({ x: View.nozzleX + rr(-0.005, 0.005) * U, y: View.nozzleY, vx: rr(-0.25, 0.25) * U, vy: -rr(0.5, 1.1) * U, t: 0, life: rr(0.35, 0.7), s: rr(0.01, 0.02) * U });
      }
    }
  };

  // ---- 描く -------------------------------------------------------------------
  function drawBallLive(ctx, q) {
    const V = View, b = q.b;
    b.k = V.U / q.Z;
    b.ang = q.ang;
    const sx = V.px(q.X, q.Z), sy = V.py(q.Y, q.Z);
    const yc = b.type.shape === 'long' ? b.sh.nl + (b.sh.Lin + b.sh.Lt * (1 - b.sh.fill)) * 0.5 : b.sh.yc;
    b.ax = sx - Math.sin(b.ang) * yc * b.k;
    b.ay = sy + Math.cos(b.ang) * yc * b.k;
    b.project();
    Latex.draw(ctx, b);
  }
  function makeSprite(q) {
    const V = View, dpr = V.dpr, b = q.b;
    b.sq = 0;
    b.computeShape();
    const Zs = Math.max(1.5, q.Z);
    b.k = V.U / Zs; b.ang = q.rest; b.ax = 0; b.ay = 0;
    b.project();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < NPTS; i++) {
      const x = b.scr[i * 2], y = b.scr[i * 2 + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const m = 0.03 * b.k + 4;
    x0 -= m; y0 -= m; x1 += m; y1 += m;
    const c = makeCanvas((x1 - x0) * dpr, (y1 - y0) * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr);
    Latex.draw(g, b);
    q.sprite = { c: c, ox: b.fcx - x0, oy: b.fcy - y0, w: x1 - x0, h: y1 - y0, Z: Zs };
  }
  function drawBall(ctx, q) {
    const V = View;
    if (!q.sprite && (!q.b.confetti || q.t - (q.shakeT || 0) > 2.5) && q.landed && Math.abs(q.ang - q.rest) < 0.06 && Math.abs(q.angV) < 0.3 && q.t > 1 && !q.leaving) makeSprite(q);
    const sx = V.px(q.X, q.Z), sy = V.py(q.Y, q.Z);
    // 影
    const fy = V.floorY(q.Z), U = V.U;
    const h = Math.max(0, q.Y - q.r) * U / q.Z;
    const R = q.r * U / q.Z;
    const spread = 1 + h / (R * 2.5 + 1);
    ctx.save();
    ctx.translate(sx + h * 0.06, fy);
    ctx.scale(1, 0.22);
    const w = R * 1.05 * spread;
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
    const a = 0.3 / (spread * spread);
    gr.addColorStop(0, 'rgba(40,25,15,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(40,25,15,0)');
    ctx.fillStyle = gr; ctx.fillRect(-w, -w, w * 2, w * 2);
    ctx.restore();
    if (q.sprite) {
      const sp = q.sprite, f = sp.Z / q.Z;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(q.ang - q.rest);
      ctx.scale(f * (1 - q.sq * 0.5), f * (1 + q.sq));
      ctx.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
      ctx.restore();
    } else drawBallLive(ctx, q);
  }

  function drawActiveShadow(ctx, b) {
    const V = View;
    const fy = V.floorY(1.0);
    const h = Math.max(0, fy - (b.fcy + b.fB));
    Latex.shadow(ctx, b, fy + V.U * 0.005, h * 0.5);
  }

  function draw(ctx) {
    const V = View, U = V.U;
    // 部屋のふうせん（奥から）
    const order = S.balls.slice().sort((a, c) => c.Z - a.Z);
    for (const q of order) if (q.Z >= 1.25) drawBall(ctx, q);

    // ノズルの上のふうせんの影
    const b = S.active;
    if (b && (S.mode === 'attached' || S.mode === 'tying')) { b.project(); drawActiveShadow(ctx, b); }

    Pump.drawStand(ctx);
    if (b) {
      if (S.mode !== 'attached' && S.mode !== 'tying') b.project();
      Latex.draw(ctx, b);
    }
    if (S.returning) { S.returning.b.project(); Latex.draw(ctx, S.returning.b); }
    for (const q of order) if (q.Z < 1.25) drawBall(ctx, q);

    Pump.drawPump(ctx);

    // 箱
    if (S.trayDirty) renderTray();
    const tb = S.trayBox;
    ctx.drawImage(S.trayCanvas, tb.x, tb.y, tb.w, tb.h);
    // 箱に入ってくる新しいふうせん（上からぽとっ）
    for (let i = 0; i < S.slots.length; i++) {
      const s = S.slots[i];
      if (!s.ball || s.drop <= 0) continue;
      const bb = s.ball, pose = slotPose(i);
      placeLying(bb, pose);
      const q = s.drop;
      bb.ay -= q * q * U * 0.25;
      bb.alpha = 1 - q * 0.6;
      bb.project();
      Latex.draw(ctx, bb);
      bb.alpha = 1;
    }

    for (const e of S.escapees) { e.b.project(); Latex.draw(ctx, e.b); }

    // 空気のつぶ
    const spr = Latex.airDot();
    for (const p of S.sparks) {
      const a = 0.6 * (1 - p.t / p.life);
      const s = p.s * (1 + p.t * 1.5);
      ctx.globalAlpha = a;
      ctx.drawImage(spr, p.x - s, p.y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;

    drawHint(ctx);

    // さわったところの輪
    for (const r of S.ripples) {
      const q = r.t / 0.6;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 * (1 - q)).toFixed(3) + ')';
      ctx.lineWidth = U * 0.006 * (1 - q) + 0.5;
      ctx.beginPath(); ctx.arc(r.x, r.y, U * (0.02 + q * 0.06), 0, TAU); ctx.stroke();
    }
  }

  // ヒントの手（文字のかわり）
  function drawHint(ctx) {
    const h = S.hint;
    if (!h) return;
    const U = View.U;
    const fade = smoothstep(0, 0.5, S.hintT);
    if (fade <= 0) return;
    const t = S.hintT;
    if (h.kind === 'pump') {
      const hp = Pump.handlePos();
      const dip = h.auto ? 0 : Math.max(0, Math.sin(t * 4.2)) * U * 0.012;
      drawHand(ctx, hp.x + U * 0.035, hp.y - U * 0.012 + dip, U * 0.11, 0.0, fade * 0.92);
      if (!h.auto && Math.sin(t * 4.2) > 0.9) ring(ctx, hp.x + U * 0.035, hp.y, U, fade);
    } else if (h.kind === 'tray') {
      let i = Math.floor(t / 1.6) % S.slots.length;
      for (let k = 0; k < S.slots.length && (!S.slots[i].ball || S.slots[i].drop); k++) i = (i + 1) % S.slots.length;
      const p = slotPose(i);
      const ph = (t % 1.6) / 1.6;
      const dip = Math.sin(Math.min(1, ph * 2) * Math.PI) * U * 0.02;
      drawHand(ctx, p.x, p.y - U * 0.02 + dip, U * 0.11, -0.25, fade * 0.92);
      if (ph > 0.45 && ph < 0.6) ring(ctx, p.x, p.y, U, fade);
    } else if (h.kind === 'flick') {
      const b = S.active;
      if (!b) return;
      const ph = (t % 1.8) / 1.8;
      const q = easeInOut(clamp((ph - 0.15) / 0.5, 0, 1));
      const sx = b.fcx + b.fA * 0.15, sy = b.fcy + b.fB * 0.2;
      const x = sx + q * U * 0.1, y = sy - q * U * 0.16;
      const a = fade * 0.9 * (1 - smoothstep(0.7, 0.95, ph));
      drawHand(ctx, x, y, U * 0.11, 0.35, a);
      if (q > 0.05 && q < 0.98) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * a).toFixed(3) + ')';
        ctx.lineWidth = U * 0.008; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(x, y); ctx.stroke();
      }
    }
  }
  function ring(ctx, x, y, U, a) {
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * a).toFixed(3) + ')';
    ctx.lineWidth = U * 0.006;
    ctx.beginPath(); ctx.arc(x, y, U * 0.035, 0, TAU); ctx.stroke();
  }
  // 人さし指の先が (x, y)
  function drawHand(ctx, x, y, s, rot, a) {
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 影
    ctx.fillStyle = 'rgba(40,30,30,0.18)';
    handShape(ctx, 0.04, 0.05); ctx.fill();
    const gr = ctx.createLinearGradient(-0.3, 0, 0.3, 0.6);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e8eef6');
    ctx.fillStyle = gr;
    handShape(ctx, 0, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(90,100,130,0.55)'; ctx.lineWidth = 0.025;
    handShape(ctx, 0, 0); ctx.stroke();
    // 指のすじ
    ctx.beginPath();
    ctx.moveTo(0.05, 0.42); ctx.lineTo(0.05, 0.5);
    ctx.moveTo(0.14, 0.44); ctx.lineTo(0.14, 0.52);
    ctx.stroke();
    ctx.restore();
  }
  function handShape(ctx, ox, oy) {
    ctx.beginPath();
    // 人さし指（下向き）
    ctx.moveTo(ox - 0.045, oy + 0.35);
    ctx.lineTo(ox - 0.045, oy + 0.03);
    ctx.quadraticCurveTo(ox - 0.045, oy - 0.02, ox, oy - 0.02);
    ctx.quadraticCurveTo(ox + 0.045, oy - 0.02, ox + 0.045, oy + 0.03);
    ctx.lineTo(ox + 0.045, oy + 0.3);
    // にぎった指
    ctx.quadraticCurveTo(ox + 0.09, oy + 0.27, ox + 0.12, oy + 0.31);
    ctx.quadraticCurveTo(ox + 0.18, oy + 0.3, ox + 0.2, oy + 0.36);
    ctx.quadraticCurveTo(ox + 0.26, oy + 0.37, ox + 0.26, oy + 0.45);
    ctx.lineTo(ox + 0.25, oy + 0.6);
    ctx.quadraticCurveTo(ox + 0.22, oy + 0.75, ox + 0.05, oy + 0.76);
    ctx.quadraticCurveTo(ox - 0.12, oy + 0.76, ox - 0.15, oy + 0.6);
    // 親指
    ctx.lineTo(ox - 0.2, oy + 0.46);
    ctx.quadraticCurveTo(ox - 0.23, oy + 0.38, ox - 0.16, oy + 0.37);
    ctx.quadraticCurveTo(ox - 0.1, oy + 0.37, ox - 0.045, oy + 0.42);
    ctx.closePath();
  }

  function init() {
    initSlots();
    // 最初は赤いふうせんがもうノズルにはまっている
    const s = S.slots[0];
    const b = s.ball;
    s.ball = null; s.taken = true;
    b.lying = false; b.attached = true;
    const lp = lipPose();
    b.ax = lp.x; b.ay = lp.y; b.k = lp.k; b.ang = 0; b.droop = 1;
    b.computeShape();
    S.active = b; S.mode = 'attached';
    S.lastInput = 0; S.lastStroke = 0;
    S.trayDirty = true;
  }

  function resize() {
    layoutSlots();
    for (const q of S.balls) q.sprite = null;
    if (S.active && S.mode === 'attached') { const lp = lipPose(); S.active.k = lp.k; }
  }

  return {
    S: S, init: init, update: update, draw: draw, resize: resize,
    pointerDown: pointerDown, pointerMove: pointerMove, pointerUp: pointerUp,
  };
})();
