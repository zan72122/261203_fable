/* main.js — 状態遷移・入力・メインループ
   消灯 → レバー → 電気がケーブルを走る → 一斉点灯 → 自由に遊ぶ → レバーで消灯 … */
(function () {
  'use strict';
  const G = window.G, fx = G.fx, SW = G.sw, AU = G.audio;
  const R = Math.random;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  const q = new URLSearchParams(location.search);

  let view = null, L = null, S = null, cssScale = 1, stars = [];
  const st = {
    mode: 'dark', t: 0, time: 0, env: 0, bulbs: 0, flash: 0, adapt: 0, intro: 1,
    darkIdle: 0, litTime: 0, cycles: 0, everLit: false, timers: [], hintT: 0, hintA: 0, auto: null,
    nextFw: 8, nextWave: 5, nextMeteor: 7, pulseS: 0, branchK: 0, pulseA: 0, sinceInput: 99,
  };
  G.state = st;

  // ---------- 画面サイズ ----------
  function computeView() {
    const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    const dpr = window.devicePixelRatio || 1;
    let sc = Math.min(dpr, 2);
    const maxPix = 3.0e6; // iPad Pro でも軽く動くよう内部解像度に上限
    if (cw * ch * sc * sc > maxPix) sc = Math.sqrt(maxPix / (cw * ch));
    const W = Math.round(cw * sc), H = Math.round(ch * sc);
    canvas.width = W; canvas.height = H;
    cssScale = sc;
    const aspect = W / H, v = { W: W, H: H };
    if (aspect >= 1.3) {
      v.S = H / 1000; v.oy = 0; v.VW = 1000 * aspect;
      if (v.VW > 2100) { v.VW = 2100; v.S = W / 2100; v.oy = (H - 1000 * v.S) / 2; }
    } else { v.S = W / 1300; v.VW = 1300; v.oy = (H - 1000 * v.S) / 2; }
    v.ox = W / 2; v.x0 = -v.VW / 2; v.x1 = v.VW / 2;
    return v;
  }
  function build() {
    view = computeView();
    S = G.scene || (G.scene = G.buildScene(20261203));
    const t0 = performance.now();
    L = G.buildLayers(view, S);
    fx.initSnow(view);
    stars = G.starList().filter((s) => s.m > 0.2 && s.x > view.x0 && s.x < view.x1 && s.y > 0 && s.y < 520);
    if (q.get('log')) console.log('build ms', Math.round(performance.now() - t0), view.W, view.H);
  }
  function setT() { ctx.setTransform(view.S, 0, 0, view.S, view.ox, view.oy); }
  function idT() { ctx.setTransform(1, 0, 0, 1, 0, 0); }

  // ---------- 進行 ----------
  function after(sec, fn) { st.timers.push({ t: sec, fn: fn }); }
  function pressLever() {
    if (st.mode === 'dark') {
      SW.set(true); AU.lever(); AU.charge(1.5);
      st.mode = 'charge'; st.t = 0; st.pulseS = 0; st.branchK = 0; st.pulseA = 1; st.auto = null;
      const k = SW.knob(); fx.ring(k.x, k.y, 'spark', 1.5);
      return true;
    }
    if (st.mode === 'lit' || (st.mode === 'ignite' && st.t > 1.0)) {
      SW.set(false); AU.lever(); AU.off();
      st.mode = 'off'; st.t = 0; st.timers.length = 0; st.flash = 0;
      const k = SW.knob(); fx.ring(k.x, k.y, 'ice', 1.3);
      return true;
    }
    return false;
  }
  function ignite() {
    st.mode = 'ignite'; st.t = 0; st.everLit = true; st.litTime = 0;
    AU.ignite();
    const J = S.jbox; fx.spark(J.x, J.y - 6, 14, 150);
    // 現実の点灯式と同じく、点灯のあとに花火
    const w = Math.min(600, view.VW / 2 - 70);
    after(1.5, () => shoot(-w * 0.52 + (R() - 0.5) * 60, 230 + R() * 50, 0));
    after(2.2, () => shoot(w * 0.5 + (R() - 0.5) * 60, 200 + R() * 50, 1));
    after(3.1, () => shoot(-w * 0.82 + (R() - 0.5) * 40, 310 + R() * 40, 3));
    after(3.7, () => shoot(w * 0.78 + (R() - 0.5) * 40, 290 + R() * 40, 2));
    st.nextFw = 10 + R() * 6;
  }
  function shoot(x, y, type) {
    if (st.mode !== 'lit' && st.mode !== 'ignite') return;
    if (fx.firework(x, y, type)) AU.launch();
  }

  function update(dt) {
    st.time += dt; st.t += dt; st.sinceInput += dt;
    if (st.intro > 0) st.intro = Math.max(0, st.intro - dt / 1.6);
    for (let i = st.timers.length - 1; i >= 0; i--) {
      const tm = st.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) { st.timers.splice(i, 1); tm.fn(); }
    }
    SW.update(dt);
    AU.tick(dt);
    // 消灯したら花火もすっと消える
    if (st.mode === 'off' || st.mode === 'dark') { fx.fwFade = Math.max(0, fx.fwFade - dt * 2.6); if (fx.fwFade <= 0) fx.shells.length = 0; }
    else fx.fwFade = 1;

    if (st.mode === 'dark') {
      st.env = 0; st.bulbs = 0;
      st.adapt = Math.max(0, st.adapt - dt * 0.2);
      st.darkIdle += dt;
      // 星のまたたきと流れ星
      if (stars.length && R() < dt * 3.5) { const s = stars[(R() * stars.length) | 0]; fx.starFlash(s.x, s.y, false); }
      st.nextMeteor -= dt;
      if (st.nextMeteor <= 0) { fx.meteor(view); st.nextMeteor = 9 + R() * 9; }
      // ヒント（ミトン）と、60秒以内の自動点灯
      const showAt = st.cycles === 0 ? 2.6 : 6;
      const want = st.darkIdle > showAt ? 1 : 0;
      st.hintA += (want - st.hintA) * Math.min(1, dt * 4);
      if (want) st.hintT += dt;
      const autoAt = st.everLit ? 75 : 38;
      if (!st.auto && st.darkIdle > autoAt) st.auto = { t: 0 };
      if (st.auto) {
        st.auto.t += dt;
        if (st.auto.t > 0.75) pressLever();
      }
    } else {
      st.hintA += (0 - st.hintA) * Math.min(1, dt * 8);
      st.darkIdle = 0;
    }

    if (st.mode === 'charge') {
      // 電気がケーブルを走る
      const tt = st.t - 0.1, T1 = 1.4, T2 = 0.36;
      if (tt > 0) {
        const k = G.clamp(tt / T1, 0, 1);
        st.pulseS = S.cable.len * Math.pow(k, 1.25);
        st.branchK = G.clamp((tt - T1) / T2, 0, 1);
        if (k < 1 && R() < dt * 26) { const p = S.cable.at(st.pulseS); fx.spark(p[0], p[1], 1, 70); }
        if (tt >= T1 + T2) ignite();
      }
    } else if (st.mode === 'ignite') {
      st.bulbs = G.clamp(st.t / 0.07, 0, 1);
      st.env = G.smooth(0.03, 0.55, st.t);
      st.flash = st.t < 1.6 ? Math.pow(1 - st.t / 1.6, 2) : 0;
      st.pulseA = Math.max(0, 1 - st.t / 0.25);
      if (st.t < 0.9) {
        const n = Math.round(dt * 520 * (1 - st.t / 0.9));
        for (let i = 0; i < n; i++) twinkleRandom(1, 0.4 + R() * 0.9, R() < 0.4);
        for (let i = 0; i < n / 5; i++) glintRandom(0.5 + R() * 0.5, 1.3);
      }
      if (st.t >= 1.6) { st.mode = 'lit'; st.t = 0; st.flash = 0; }
    } else if (st.mode === 'lit') {
      st.env = 1; st.bulbs = 1; st.litTime += dt;
      st.nextFw -= dt;
      if (st.nextFw <= 0) {
        if (fx.shells.length < 2) {
          const w = view.VW / 2 - 80, side = R() < 0.5 ? -1 : 1;
          shoot(side * (220 + R() * Math.max(40, w - 260)), 190 + R() * 130);
        }
        st.nextFw = 9 + R() * 9;
      }
      st.nextWave -= dt;
      if (st.nextWave <= 0) {
        const o = S.order[(R() * S.order.length) | 0];
        if (o.bulbs.length && Math.abs(o.x) < view.VW / 2) fx.wave(o, o.x, o.y - o.H * 0.4);
        st.nextWave = 4 + R() * 5;
      }
    } else if (st.mode === 'off') {
      st.bulbs = 0;
      st.env = 1 - G.smooth(0, 0.38, st.t);
      st.adapt = 0.5;
      if (st.t >= 0.42) { st.mode = 'dark'; st.t = 0; st.env = 0; st.cycles++; st.darkIdle = 0; st.hintT = 0; }
    }

    // 灯っているあいだのきらめき
    if (st.env > 0.5 && st.mode !== 'off') {
      let n = dt * 62; n = (n | 0) + (R() < n % 1 ? 1 : 0);
      for (let i = 0; i < n; i++) twinkleRandom(0.45 + R() * 0.55, 0.3 + R() * 0.7, R() < 0.2);
      let g = dt * 24; g = (g | 0) + (R() < g % 1 ? 1 : 0);
      for (let i = 0; i < g; i++) glintRandom(0.3 + R() * 0.45, 1);
      // ランタンの灯のゆらぎ
      if (R() < dt * 9) {
        const ls = S.tunnel.lanterns, l = ls[(R() * ls.length) | 0];
        fx.twinkle({ x: l.x, y: l.y, d: 0.85 * l.s, c: 'amber' }, 0.42, 0.9 + R() * 1.3, false);
      }
    }
  }
  function twinkleRandom(peak, dur, spike) {
    const tw = S.twinklers;
    for (let k = 0; k < 4; k++) {
      const b = tw[(R() * tw.length) | 0];
      if (b.x < view.x0 - 20 || b.x > view.x1 + 20) continue;
      fx.twinkle(b, peak, dur, spike);
      return;
    }
  }
  function glintRandom(dur, k) {
    if (!L.glints.length) return;
    fx.glint(L.glints[(R() * L.glints.length) | 0], dur, k);
  }

  // ---------- 描画 ----------
  function onBurst(s) { AU.burst(s.type); }
  function render(dt) {
    const W = view.W, H = view.H, env = st.env;
    idT(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (env >= 0.999) ctx.drawImage(L.lit, 0, 0);
    else {
      ctx.drawImage(L.dark, 0, 0);
      if (st.bulbs > 0) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = st.bulbs * (1 - env);
        ctx.drawImage(L.bulbs, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (env > 0) { ctx.globalAlpha = env; ctx.drawImage(L.lit, 0, 0); }
      ctx.globalAlpha = 1;
    }
    setT();
    ctx.globalCompositeOperation = 'lighter';
    if (env < 0.5) fx.drawSky(ctx, dt, (1 - env * 2) * (1 - st.intro));
    if (fx.shells.length) {
      // 花火は木々や家の後ろ
      fx.drawFireworks(ctx, dt, onBurst);
      idT(); ctx.globalCompositeOperation = 'source-over';
      if (env >= 0.999) {
        const b = fx.fireworkBox();
        const px0 = Math.max(0, Math.floor(view.ox + b.x0 * view.S)), px1 = Math.min(W, Math.ceil(view.ox + b.x1 * view.S));
        const py0 = Math.max(0, Math.floor(view.oy + b.y0 * view.S)), py1 = Math.min(H, Math.ceil(view.oy + b.y1 * view.S));
        if (px1 > px0 && py1 > py0) ctx.drawImage(L.fg, px0, py0, px1 - px0, py1 - py0, px0, py0, px1 - px0, py1 - py0);
      }
      ctx.globalAlpha = 1;
      setT(); ctx.globalCompositeOperation = 'lighter';
      fx.drawFireworkGlow(ctx, view);
    }
    if (st.flash > 0.004) {
      // 点灯の瞬間、暗さに慣れた目にまぶしくにじむ
      idT(); ctx.globalAlpha = Math.min(1, st.flash * 1.1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(L.bloom, 0, 0, W, H);
      ctx.globalAlpha = 1; setT();
    }
    if (env > 0.02) {
      fx.drawWaves(ctx, dt);
      fx.drawTwinkles(ctx, dt, env);
      fx.drawGlints(ctx, dt, env);
      fx.drawFlow(ctx, S, st.time, env);
    }
    if (st.mode === 'charge' || (st.mode === 'ignite' && st.pulseA > 0)) {
      const a = st.mode === 'charge' ? 1 : st.pulseA;
      fx.drawPulse(ctx, S.cable, st.pulseS, 150, st.branchK > 0 ? a * (1 - st.branchK * 0.6) : a);
      if (st.branchK > 0) {
        for (let i = 0; i < S.branches.length; i++) {
          const b = S.branches[i];
          fx.drawPulse(ctx, b, b.len * st.branchK, Math.min(90, b.len * 0.5), a * 0.8);
        }
      }
    }
    fx.drawSparks(ctx, dt);
    ctx.globalCompositeOperation = 'source-over';
    fx.drawSmoke(ctx, dt, S.house.x + 61, S.house.g.peakY + 2, env);
    fx.drawPuffs(ctx, dt, env);
    fx.drawSnow(ctx, view, dt, st.time, env);
    // レバースイッチ
    let invite = 0;
    if (st.mode === 'dark') invite = (1 - st.intro) * (0.75 + 0.25 * Math.min(1, st.darkIdle / 3));
    else if (st.mode === 'lit' && st.litTime > 16) invite = 0.3 * Math.min(1, (st.litTime - 16) / 3);
    SW.draw(ctx, env, st.time, invite);
    fx.drawRings(ctx, dt);
    // ミトンのヒント
    if (st.hintA > 0.01 || st.auto) {
      const k = SW.knob();
      let d, al = st.hintA;
      if (st.auto) { d = 1 - G.easeOut(st.auto.t / 0.7); al = 1; }
      else {
        const ph = (st.hintT % 1.8) / 1.8;
        d = ph < 0.3 ? 1 - G.easeOut(ph / 0.3) : ph < 0.48 ? 0 : ph < 0.8 ? G.smooth(0.48, 0.8, ph) : 1;
        if (ph >= 0.3 && st._lastPh < 0.3) fx.ring(k.x, k.y, 'spark', 1.25);
        st._lastPh = ph;
      }
      SW.drawMitten(ctx, k.x + 128 + d * 92, k.y + 28 + d * 18, 2.05, -1.37, al);
    }
    // 目が暗さに慣れるまで / 始まりのフェード
    const dark = Math.max(st.adapt, st.intro);
    if (dark > 0.003) {
      idT(); ctx.globalAlpha = dark; ctx.fillStyle = '#01020a';
      ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }
  }

  // ---------- 入力 ----------
  function toV(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return { x: ((cx - r.left) * cssScale - view.ox) / view.S, y: ((cy - r.top) * cssScale - view.oy) / view.S };
  }
  // 当たり判定: 0(中心)〜1(ふち) を返す。外れは -1。重なったら軸に近いものを選ぶ
  function hitObj(o, x, y) {
    let d = -1;
    if (o.kind === 'conifer') {
      const v = (o.y - y) / o.H;
      if (v < -0.04 || v > 1.05) return -1;
      d = Math.abs(x - o.x) / (o.W * Math.pow(1 - G.clamp(v, 0, 1), 0.86) * 1.1 + 22);
    } else if (o.kind === 'birch') {
      if (y > o.y + 12 || y < o.y - o.H * 1.02) return -1;
      d = Math.abs(x - o.x) / (o.H * 0.15 + 16);
    } else if (o.kind === 'shrub') {
      const dx = (x - o.x) / (o.W + 22), dy = (y - (o.y - o.H * 0.4)) / (o.H + 20);
      d = Math.sqrt(dx * dx + dy * dy);
    } else if (o.kind === 'house') {
      if (y < o.g.peakY - 16 || y > o.y + 14) return -1;
      d = Math.abs(x - o.x) / (o.W + 26);
      if (d < 1) d = 0.6;
    } else if (o.kind === 'deer') {
      if (y > o.y + 14 || y < o.y - o.H - 12) return -1;
      d = Math.abs(x - o.x) / (o.W + 22);
    } else if (o.kind === 'tunnel') {
      const p = o.hitPoly; let inside = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
      }
      d = inside ? 0.5 : -1;
    }
    return d >= 0 && d < 1 ? d : -1;
  }
  function tap(x, y) {
    st.sinceInput = 0;
    const isLit = st.mode === 'lit' || (st.mode === 'ignite' && st.env > 0.9);
    if (SW.hit(x, y, !isLit)) { pressLever(); return; }
    if (isLit) {
      // 星
      if (Math.hypot(x - S.star.x, y - S.star.y) < 60) {
        const sb = S.main.bulbs[S.main.bulbs.length - 1];
        fx.twinkle({ x: sb.x, y: sb.y, d: 70, c: 'warm' }, 1, 1.3, true);
        fx.ring(sb.x, sb.y, 'warm', 1.6); AU.star(true);
        fx.wave(S.main, sb.x, sb.y);
        return;
      }
      let best = null, bd = 9;
      for (let i = S.order.length - 1; i >= 0; i--) {
        const d = hitObj(S.order[i], x, y);
        if (d >= 0 && d < bd - 0.08) { bd = d; best = S.order[i]; }
      }
      if (best) {
        const o = best;
        fx.wave(o, x, y); AU.note(o.note, S.order.length);
        fx.ring(x, y, o.bulbs.length ? o.bulbs[0].c : 'warm', 1);
        if (o.kind === 'deer') fx.twinkle({ x: o.nose.x, y: o.nose.y, d: o.nose.d * 0.6, c: 'red' }, 1, 1.1, true);
        return;
      }
      if (y < 596) {
        if (fx.firework(x, Math.min(y, 450))) AU.launch();
        fx.ring(x, y, 'warm', 0.8);
        return;
      }
      // 雪面: 光の粒がきらめく
      const s = (y - G.HZ) / 300;
      for (let i = 0; i < 16; i++) {
        const a = R() * G.TAU, d = Math.sqrt(R()) * 95 * (0.5 + s);
        fx.glint({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.45, c: [255, 246, 230], e: 1, s: s }, 0.35 + R() * 0.6, 1.5);
      }
      fx.puff(x, y, 5, 'warm', 0.7); fx.ring(x, y, 'warm', 0.9); AU.chime();
      return;
    }
    // 消灯中: 電気が流れていないので電球は光らない
    if (y < 560) {
      let best = null, bd = 150 * 150;
      for (const s of stars) { const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y); if (d < bd) { bd = d; best = s; } }
      if (best) fx.starFlash(best.x, best.y, true); else fx.starFlash(x, y, true);
      AU.star(false);
    } else {
      fx.puff(x, y, 7, 'white', 1); AU.thud();
    }
    if (st.mode === 'dark') {
      st.darkIdle = Math.max(st.darkIdle, 6); st.hintT = 0; st._lastPh = 1;
      const k = SW.knob(); fx.ring(k.x, k.y, 'spark', 1.6);
    }
  }
  function onDown(e) {
    e.preventDefault();
    AU.unlock();
    const p = toV(e.clientX, e.clientY);
    tap(p.x, p.y);
  }
  canvas.addEventListener('pointerdown', onDown, { passive: false });
  ['pointerup', 'touchend', 'click'].forEach((n) => window.addEventListener(n, () => AU.unlock(), { passive: true }));
  ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach((n) =>
    document.addEventListener(n, (e) => e.preventDefault(), { passive: false }));

  // ---------- ループ ----------
  let last = 0, running = true, rz = 0, accF = 0, accT = 0, worst = 0, cpu = 0;
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0.016;
    if (q.get('fps')) { accF++; accT += dt; worst = Math.max(worst, dt); if (accT > 2) { console.log('fps', (accF / accT).toFixed(1), 'worst ms', (worst * 1000).toFixed(1), 'cpu ms/frame', (cpu / accF).toFixed(2), st.mode, 'tw', fx.twinkles.length, 'sh', fx.shells.length); accF = 0; accT = 0; worst = 0; cpu = 0; } }
    if (dt > 0.05) dt = 0.05;
    const c0 = performance.now();
    update(dt);
    render(dt);
    cpu += performance.now() - c0;
  }
  document.addEventListener('visibilitychange', () => {
    const hid = document.hidden;
    AU.pause(hid);
    if (!hid && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    else if (hid) running = false;
  });
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { build(); }, 220); });
  window.addEventListener('orientationchange', () => { clearTimeout(rz); rz = setTimeout(() => { build(); }, 320); });

  build();
  // 確認用: ?t=lit で点灯状態から / ?t=charge で通電の途中から
  if (q.get('t') === 'lit') { SW.set(true); SW.a = SW.on; st.mode = 'lit'; st.env = 1; st.bulbs = 1; st.intro = 0; st.everLit = true; AU.setLit(true); }
  if (q.get('auto')) { st.darkIdle = 38 - parseFloat(q.get('auto')); }
  G.debug = { tap: tap, press: pressLever, shoot: shoot, get view() { return view; }, get S() { return S; }, get L() { return L; } };
  last = performance.now();
  requestAnimationFrame(frame);
  window.__ready = true;
})();
