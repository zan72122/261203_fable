// f15 ふうせん — ポンプ・台・ホース（空気が通るのが見える）
'use strict';

const Pump = (function () {
  const st = {
    press: 0,         // 取っ手の下がり 0..1
    phase: 'idle',    // idle / down / up
    t: 0, dDown: 0.22, dUp: 0.22,
    queue: 0,         // たまっている押す回数
    hold: false,      // 押しっぱなし
    resist: 0,        // 手ごたえ（中の気圧）
    shake: 0,
    puffs: [],        // ホースの中を進む空気
    onPuff: null,     // 空気が出たとき
    onArrive: null,   // 空気がノズルに着いたとき
    strokes: 0,
  };

  function geo() {
    const V = View, U = V.U;
    const fy = V.floorY(1.0);
    const x = V.cx + 0.52 * U;
    const cylBot = fy - 0.03 * U, cylTop = fy - 0.36 * U;
    const restY = cylTop - 0.17 * U, downY = cylTop - 0.035 * U;
    const handleY = lerp(restY, downY, st.press);
    return {
      U: U, fy: fy, x: x, cw: 0.078 * U, cylBot: cylBot, cylTop: cylTop,
      handleY: handleY, pistonY: handleY + 0.2 * U, restY: restY, downY: downY,
      // ホース: ポンプの下 → 台の下
      h0x: x - 0.045 * U, h0y: fy - 0.035 * U,
      h1x: V.cx + 0.055 * U, h1y: V.floorY(1.0) - 0.012 * U,
      // 台
      sx: V.cx, sBase: V.floorY(1.0), sTop: V.nozzleY + 0.05 * U, tip: V.nozzleY,
    };
  }

  // ホースの道すじ（3次ベジェ）
  function hosePt(g, t, out) {
    const ax = g.h0x, ay = g.h0y, dx = g.h1x, dy = g.h1y;
    const bx = ax - 0.02 * g.U, by = ay + 0.07 * g.U;
    const cx = dx + 0.16 * g.U, cy = dy + 0.06 * g.U;
    const u = 1 - t;
    out[0] = u * u * u * ax + 3 * u * u * t * bx + 3 * u * t * t * cx + t * t * t * dx;
    out[1] = u * u * u * ay + 3 * u * u * t * by + 3 * u * t * t * cy + t * t * t * dy;
    return out;
  }
  // 空気の通り道ぜんたい（つつの中 → ホース → 台の柱 → ノズル）: s 0..1
  function airPt(g, s, out) {
    if (s < 0.18) {
      const q = s / 0.18;
      out[0] = g.x; out[1] = lerp(g.pistonY + 0.01 * g.U, g.cylBot, q);
      if (q > 0.7) { out[0] = lerp(g.x, g.h0x, (q - 0.7) / 0.3); out[1] = lerp(g.cylBot, g.h0y, (q - 0.7) / 0.3); }
    } else if (s < 0.72) {
      hosePt(g, (s - 0.18) / 0.54, out);
    } else {
      const q = (s - 0.72) / 0.28;
      if (q < 0.12) { out[0] = lerp(g.h1x, g.sx, q / 0.12); out[1] = g.h1y; }
      else { out[0] = g.sx; out[1] = lerp(g.sBase - 0.02 * g.U, g.tip, (q - 0.12) / 0.88); }
    }
    return out;
  }

  function press() {
    st.queue = Math.min(st.queue + 1, 2);
    if (st.phase === 'idle') startStroke();
  }
  function startStroke() {
    if (st.queue <= 0 && !st.hold) return false;
    if (st.queue > 0) st.queue--;
    st.phase = 'down'; st.t = 0;
    st.dDown = 0.2 * (1 + 0.9 * st.resist);
    st.strokes++;
    // 空気の玉を出す
    st.puffs.push({ s: 0, v: 2.3, a: 1, n: 3 + ((Math.random() * 2) | 0), ph: Math.random() * TAU, arrived: false });
    if (st.onPuff) st.onPuff(st.resist);
    return true;
  }

  function update(dt) {
    if (st.phase === 'down') {
      st.t += dt / st.dDown;
      st.press = easeInOut(Math.min(1, st.t));
      if (st.t >= 1) { st.phase = 'up'; st.t = 0; Sound.pumpUp(); }
    } else if (st.phase === 'up') {
      st.t += dt / st.dUp;
      st.press = 1 - easeInOut(Math.min(1, st.t));
      if (st.t >= 1) {
        st.phase = 'idle'; st.press = 0;
        if (st.queue > 0 || st.hold) startStroke();
      }
    }
    st.shake = Math.max(0, st.shake - dt * 3);
    for (let i = st.puffs.length - 1; i >= 0; i--) {
      const p = st.puffs[i];
      p.s += p.v * dt * (p.s < 0.18 ? 0.8 : 1);
      if (p.s >= 1 && !p.arrived) { p.arrived = true; if (st.onArrive) st.onArrive(); }
      if (p.s >= 1.05) st.puffs.splice(i, 1);
    }
  }

  const o = new Float32Array(3);

  // 台とホース（ふうせんより奥）
  function drawStand(ctx) {
    const g = geo(), U = g.U;
    // ホース
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(g.h0x, g.h0y);
    for (let i = 1; i <= 24; i++) { hosePt(g, i / 24, o); ctx.lineTo(o[0], o[1]); }
    ctx.strokeStyle = 'rgba(40,30,20,0.18)'; ctx.lineWidth = 0.03 * U;
    ctx.translate(0, 0.008 * U); ctx.stroke(); ctx.translate(0, -0.008 * U);
    ctx.strokeStyle = 'rgba(150,190,220,0.75)'; ctx.lineWidth = 0.024 * U; ctx.stroke();
    ctx.strokeStyle = 'rgba(225,240,250,0.65)'; ctx.lineWidth = 0.013 * U; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.004 * U;
    ctx.translate(-0.003 * U, -0.006 * U); ctx.stroke();
    ctx.restore();

    // 台の足（重い円盤）
    const bx = g.sx, by = g.sBase;
    Latex.softBlob(ctx, bx, by + 0.006 * U, 0.12 * U, 0.03 * U, 0);
    ctx.save();
    ctx.translate(bx, by + 0.008 * U); ctx.scale(1, 0.24);
    let gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.12 * U);
    gr.addColorStop(0, 'rgba(40,30,20,0.35)'); gr.addColorStop(1, 'rgba(40,30,20,0)');
    ctx.fillStyle = gr; ctx.fillRect(-0.12 * U, -0.12 * U, 0.24 * U, 0.24 * U);
    ctx.restore();
    const rw = 0.085 * U, rh = 0.022 * U, th = 0.018 * U;
    gr = ctx.createLinearGradient(bx - rw, 0, bx + rw, 0);
    gr.addColorStop(0, '#9aa3ad'); gr.addColorStop(0.35, '#eef2f6'); gr.addColorStop(0.7, '#c4ccd4'); gr.addColorStop(1, '#7d8690');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.ellipse(bx, by, rw, rh, 0, 0, Math.PI);
    ctx.lineTo(bx - rw, by - th);
    ctx.ellipse(bx, by - th, rw, rh, 0, Math.PI, 0, true);
    ctx.closePath(); ctx.fill();
    gr = ctx.createLinearGradient(0, by - th - rh, 0, by - th + rh);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#cfd6dd');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(bx, by - th, rw, rh, 0, 0, TAU); ctx.fill();

    // 柱（すきとおったつつ）
    const pw = 0.013 * U;
    const top = g.sTop, bot = by - th;
    gr = ctx.createLinearGradient(bx - pw, 0, bx + pw, 0);
    gr.addColorStop(0, 'rgba(120,160,195,0.75)');
    gr.addColorStop(0.3, 'rgba(235,245,252,0.55)');
    gr.addColorStop(0.6, 'rgba(180,210,230,0.45)');
    gr.addColorStop(1, 'rgba(90,130,170,0.8)');
    ctx.fillStyle = gr;
    ctx.fillRect(bx - pw, top, pw * 2, bot - top);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(bx - pw * 0.55, top, pw * 0.22, bot - top);
    // つなぎの金具
    gr = ctx.createLinearGradient(bx - pw * 1.6, 0, bx + pw * 1.6, 0);
    gr.addColorStop(0, '#8b949e'); gr.addColorStop(0.4, '#f4f6f8'); gr.addColorStop(1, '#6d7680');
    ctx.fillStyle = gr;
    ctx.fillRect(bx - pw * 1.6, top - 0.004 * U, pw * 3.2, 0.014 * U);
    // ノズル（先がほそい）
    const nb = 0.016 * U, nt = 0.0105 * U;
    gr = ctx.createLinearGradient(bx - nb, 0, bx + nb, 0);
    gr.addColorStop(0, '#d65b2b'); gr.addColorStop(0.35, '#ffb07a'); gr.addColorStop(1, '#b1461f');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(bx - nb, top - 0.004 * U);
    ctx.lineTo(bx - nt, g.tip + 0.004 * U);
    ctx.quadraticCurveTo(bx, g.tip - 0.003 * U, bx + nt, g.tip + 0.004 * U);
    ctx.lineTo(bx + nb, top - 0.004 * U);
    ctx.closePath(); ctx.fill();
    // ホースのつなぎ
    ctx.fillStyle = '#8b949e';
    ctx.beginPath(); ctx.ellipse(g.h1x, g.h1y, 0.014 * U, 0.009 * U, 0, 0, TAU); ctx.fill();

    drawPuffs(ctx, g, 0.18, 1.0);
  }

  function drawPuffs(ctx, g, s0, s1) {
    const spr = Latex.airDot();
    const U = g.U;
    for (let i = 0; i < st.puffs.length; i++) {
      const p = st.puffs[i];
      for (let j = 0; j < p.n; j++) {
        const s = p.s - j * 0.025;
        if (s < s0 || s > s1) continue;
        airPt(g, Math.min(s, 1), o);
        const wob = Math.sin(p.ph + j * 2 + p.s * 20) * 0.003 * U;
        const r = (0.016 - j * 0.002) * U * (s > 0.72 ? 0.8 : 1);
        const a = 0.75 * (1 - smoothstep(0.98, 1.05, s));
        ctx.globalAlpha = a;
        ctx.drawImage(spr, o[0] - r + wob, o[1] - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ポンプ本体（手前）
  function drawPump(ctx) {
    const g = geo(), U = g.U;
    const x = g.x + Math.sin(performance.now() * 0.07) * st.shake * 0.002 * U;
    // 影
    ctx.save();
    ctx.translate(x, g.fy + 0.004 * U); ctx.scale(1, 0.22);
    let gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.14 * U);
    gr.addColorStop(0, 'rgba(40,30,20,0.38)'); gr.addColorStop(1, 'rgba(40,30,20,0)');
    ctx.fillStyle = gr; ctx.fillRect(-0.14 * U, -0.14 * U, 0.28 * U, 0.28 * U);
    ctx.restore();
    // 足の台
    const fw = 0.085 * U, fh = 0.02 * U;
    gr = ctx.createLinearGradient(0, g.fy - fh * 2, 0, g.fy);
    gr.addColorStop(0, '#4a5866'); gr.addColorStop(1, '#2a323b');
    ctx.fillStyle = gr;
    Latex.roundRect(ctx, x - fw, g.fy - fh * 1.6, fw * 2, fh * 1.6, fh * 0.6); ctx.fill();
    ctx.fillStyle = '#5d6d7c';
    Latex.roundRect(ctx, x - fw * 0.95, g.fy - fh * 1.6, fw * 1.9, fh * 0.45, fh * 0.2); ctx.fill();

    // つつ（すきとおった青）
    const cw = g.cw, top = g.cylTop, bot = g.cylBot;
    // 中の空気（押されて こくなる）
    const comp = st.phase === 'down' ? st.press : st.press * 0.4;
    ctx.fillStyle = 'rgba(240,248,255,' + (0.08 + 0.4 * comp).toFixed(3) + ')';
    ctx.fillRect(x - cw / 2, g.pistonY, cw, bot - g.pistonY);
    drawPuffs(ctx, g, 0, 0.18);
    // ピストン
    ctx.fillStyle = '#3b4652';
    Latex.roundRect(ctx, x - cw / 2 + 0.004 * U, g.pistonY - 0.012 * U, cw - 0.008 * U, 0.024 * U, 0.006 * U); ctx.fill();
    ctx.fillStyle = '#20262d';
    ctx.fillRect(x - cw / 2 + 0.004 * U, g.pistonY + 0.004 * U, cw - 0.008 * U, 0.005 * U);
    // 棒（中）
    ctx.fillStyle = '#9aa4ae';
    ctx.fillRect(x - 0.006 * U, top, 0.012 * U, g.pistonY - top);
    // つつのガラス
    gr = ctx.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
    gr.addColorStop(0, 'rgba(40,110,190,0.62)');
    gr.addColorStop(0.18, 'rgba(120,180,235,0.32)');
    gr.addColorStop(0.32, 'rgba(240,250,255,0.42)');
    gr.addColorStop(0.5, 'rgba(120,180,235,0.2)');
    gr.addColorStop(0.85, 'rgba(60,130,205,0.42)');
    gr.addColorStop(1, 'rgba(25,80,150,0.7)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - cw / 2, top, cw, bot - top);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x - cw * 0.3, top + 0.01 * U, cw * 0.07, bot - top - 0.02 * U);
    // 上と下のふた
    const capG = ctx.createLinearGradient(x - cw * 0.6, 0, x + cw * 0.6, 0);
    capG.addColorStop(0, '#1f5fa8'); capG.addColorStop(0.35, '#5aa0e6'); capG.addColorStop(1, '#174a85');
    ctx.fillStyle = capG;
    Latex.roundRect(ctx, x - cw * 0.6, top - 0.018 * U, cw * 1.2, 0.026 * U, 0.008 * U); ctx.fill();
    Latex.roundRect(ctx, x - cw * 0.6, bot - 0.008 * U, cw * 1.2, 0.024 * U, 0.008 * U); ctx.fill();
    // ホースの出口
    ctx.fillStyle = '#174a85';
    ctx.beginPath(); ctx.ellipse(g.h0x, g.h0y, 0.014 * U, 0.01 * U, 0, 0, TAU); ctx.fill();

    // 棒（外）
    gr = ctx.createLinearGradient(x - 0.007 * U, 0, x + 0.007 * U, 0);
    gr.addColorStop(0, '#7b858f'); gr.addColorStop(0.4, '#f6f8fa'); gr.addColorStop(1, '#6a737c');
    ctx.fillStyle = gr;
    ctx.fillRect(x - 0.0065 * U, g.handleY, 0.013 * U, top - 0.018 * U - g.handleY);

    // 取っ手（T字）
    const hw = 0.1 * U, hh = 0.03 * U, hy = g.handleY;
    gr = ctx.createLinearGradient(0, hy - hh / 2, 0, hy + hh / 2);
    gr.addColorStop(0, '#ffb066'); gr.addColorStop(0.45, '#f07c1f'); gr.addColorStop(1, '#b8540f');
    ctx.fillStyle = gr;
    Latex.roundRect(ctx, x - hw, hy - hh / 2, hw * 2, hh, hh / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    Latex.roundRect(ctx, x - hw + hh * 0.4, hy - hh * 0.36, hw * 2 - hh * 0.8, hh * 0.2, hh * 0.1); ctx.fill();
    // にぎりのみぞ
    ctx.strokeStyle = 'rgba(120,50,10,0.35)'; ctx.lineWidth = Math.max(1, 0.002 * U);
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < 5; i++) {
        const gx = x + s * (hw * 0.45 + i * hw * 0.1);
        ctx.beginPath(); ctx.moveTo(gx, hy - hh * 0.35); ctx.lineTo(gx, hy + hh * 0.35); ctx.stroke();
      }
    }
  }

  function handlePos() { const g = geo(); return { x: g.x, y: g.handleY, U: g.U }; }

  return {
    st: st, press: press, update: update, drawStand: drawStand, drawPump: drawPump, handlePos: handlePos, geo: geo,
    get busy() { return st.phase !== 'idle'; },
  };
})();
