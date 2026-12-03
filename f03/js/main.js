/* main.js — 状態遷移・入力・メインループ
   第一幕: 消灯 → レバー → 電気がケーブルを走る → 一斉点灯 → さわると光の波 → 波が光の粒になって奥へ走る
   第二幕: 奥の光に呼ばれて視点が進む → 城 / 虹のトンネル / 丘の上からの全景 → さわって光をためる
           → 光の波が奥から手前まで一気に伝わり、花火 → レバーで消灯（街灯と窓あかりだけが残る）…
   回ごとに行き先（発見）が変わる。 */
(function () {
  'use strict';
  const G = window.G, fx = G.fx, SW = G.sw, AU = G.audio, WD = G.world;
  const R = Math.random, clamp = G.clamp, smooth = G.smooth, TAU = G.TAU;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  const q = new URLSearchParams(location.search);

  // ---------- 第二幕の行き先（回ごとに変わる発見） ----------
  const JOURNEYS = [
    { // 1回目: 並木道の奥の城（メインツリーの左をまわって並木道へ）
      cam: { x: 0, z: 56, h: 4.5, yaw: 0 },
      route: [[0, 0], [-4, 8], [-7.5, 18], [-7.5, 30], [-3.5, 42], [0, 50], [0, 56]],
      go: 6.6, back: 4.6, Z0: 110 },
    { // 2回目: 左の木立の奥に隠れていた虹のトンネル
      cam: { x: -24, z: 30, h: 4.5, yaw: 0 },
      route: [[0, 0], [-12, 2], [-21, 8], [-24, 16], [-24, 24], [-24, 30]],
      go: 6.0, back: 4.4, Z0: 99 },
    { // 3回目: 広場の向こうの丘から眺める光の全景（星について空をわたる）
      cam: { x: -80, z: 62, h: 9, yaw: Math.PI / 2, f: 1000 }, sky: true, go: 4.4, back: 4.4, Z0: 113 },
  ];
  const HOLD = 0.7; // 帰り道: 波が走り出してから視点が動き出すまで
  const SKY = { up: 1.6, hold: 0.9, down: 1.9 }; // 空をわたる移動（見上げる / わたる / 見下ろす）
  const routes = JOURNEYS.map((J) => (J.route ? WD.makeRoute(J.route, 0) : null));
  const RAINBOW = ['red', 'amber', 'gold', 'green', 'cyan', 'blue', 'purple', 'pink'];

  let view = null, L = null, S = null, M = null, V = null, cssScale = 1, stars = [];
  const runners = [];
  const comet = { hist: [] };
  const st = {
    mode: 'dark', t: 0, time: 0, env: 0, bulbs: 0, flash: 0, adapt: 0, intro: 1,
    darkIdle: 0, litTime: 0, cycles: 0, everLit: false, timers: [], hintT: 0, hintA: 0, auto: null,
    nextFw: 8, nextWave: 5, nextMeteor: 7, pulseS: 0, branchK: 0, pulseA: 0, sinceInput: 99,
    // 物語
    act: 'plaza', actT: 0, j: 0, trips: 0, sinceTrip: 0, charge: 0, hint: 0, pulse: 0, autoRun: 0,
    fill: 0, fillP: 0, gw: null, slide: 0, needView: false, paused: false, camZ: 0,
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
    const t1 = performance.now();
    const cs = WD.buildCards(view, S);
    M = WD.buildMove(view, S, L);
    const t2 = performance.now();
    prepA();
    fx.initSnow(view);
    stars = G.starList().filter((s) => s.m > 0.2 && s.x > view.x0 && s.x < view.x1 && s.y > 0 && s.y < 520);
    // 旅の途中で画面の向きが変わったら、広場に戻って続ける
    if (st.act !== 'plaza') { resetStory(); clearFx(); }
    freeView();
    ensureView();
    if (q.get('log')) console.log('build ms', Math.round(t1 - t0), 'cards+move ms', Math.round(t2 - t1), 'view ms', Math.round(performance.now() - t2), 'card Mpx', (cs.px / 1e6).toFixed(1), view.W, view.H);
  }
  function setT() { ctx.setTransform(view.S, 0, 0, view.S, view.ox, view.oy); }
  function idT() { ctx.setTransform(1, 0, 0, 1, 0, 0); }

  // ---------- 行き先の静止画（着いた視点で 1 回だけ描く） ----------
  function screenOf(o, lx, ly, cam) {
    const T = G.objT(o, cam);
    return T ? { x: T.x + T.k * (lx - o.ax), y: T.y + T.k * (ly - o.ay), k: T.k } : { x: 0, y: 300, k: 1 };
  }
  // 行き先の静止画: 静かな時間に 1フレーム1段ずつ作る（stepView）。急ぐときは残りをまとめて作る（ensureView）
  let pend = null;
  function stepView(all) {
    if (V && V.j === st.j && V.view === view) { st.needView = false; pend = null; return; }
    if (pend && (pend.j !== st.j || pend.view !== view)) pend = null;
    if (!pend) { freeView(); pend = { j: st.j, view: view, it: G.buildViewSteps(view, S, JOURNEYS[st.j].cam), ms: 0, n: 0, worst: 0 }; }
    let r;
    do {
      const t0 = performance.now();
      r = pend.it.next();
      const ms = performance.now() - t0;
      pend.ms += ms; pend.n++; pend.worst = Math.max(pend.worst, ms); (pend.each || (pend.each = [])).push(Math.round(ms));
    } while (all && !r.done);
    if (r.done) { finishView(r.value, pend); pend = null; st.needView = false; }
  }
  function ensureView() { stepView(true); }
  function finishView(nv, p) {
    const J = JOURNEYS[p.j];
    V = nv;
    V.j = p.j; V.view = p.view;
    if (J.sky) hillFront(V.lit);
    // さわって光をためる場所（城の星 / 雪の結晶）と、メインツリーの星
    V.focus = p.j === 1 ? screenOf(S.flake, 0, -S.flake.cy * S.flake.u, J.cam) : screenOf(S.castle, S.castle.star[0], S.castle.star[1], J.cam);
    V.mainStar = screenOf(S.main, S.star.x, S.star.y, J.cam);
    if (q.get('log')) console.log('view', p.j, 'ms', Math.round(p.ms), 'steps', p.n, 'worst step ms', Math.round(p.worst), p.each.join(','));
  }
  function freeView() {
    pend = null;
    if (!V) return;
    V.lit.width = V.lit.height = 1;
    if (V.bloom) V.bloom.width = V.bloom.height = 1;
    if (V.ground && V.ground.c) V.ground.c.width = V.ground.c.height = 1;
    V = null;
  }
  // 丘の上の視点: 手前に雪の丘と小さな木のシルエット
  function hillFront(cv) {
    const c = cv.getContext('2d');
    G.setT(c, view);
    const x0 = view.x0 - 10, x1 = view.x1 + 10, n = 48, crest = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      crest.push([x, 868 - 46 * Math.cos((x / view.VW) * 2.6 + 0.4) + 7 * Math.sin(i * 1.9)]);
    }
    c.beginPath(); c.moveTo(x0, 1012);
    for (const p of crest) c.lineTo(p[0], p[1]);
    c.lineTo(x1, 1012); c.closePath();
    const g = c.createLinearGradient(0, 800, 0, 1000);
    g.addColorStop(0, '#2b2a48'); g.addColorStop(0.18, '#1a1a30'); g.addColorStop(1, '#0a0a15');
    c.fillStyle = g; c.fill();
    // ふちの雪が遠くの光を受ける
    c.beginPath(); crest.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.strokeStyle = 'rgba(190,170,230,0.32)'; c.lineWidth = 2.4; c.stroke();
    // 小さなもみの木のシルエット（左右のはし）
    const r = G.rng(808), trees = [];
    for (let i = 0; i < 7; i++) trees.push(x0 + 40 + r() * 260);
    for (let i = 0; i < 6; i++) trees.push(x1 - 40 - r() * 300);
    for (const tx of trees) {
      const k = Math.min(n, Math.max(0, Math.round(((tx - x0) / (x1 - x0)) * n)));
      const by = crest[k][1] + 14, h = 70 + r() * 90, w = h * 0.36;
      c.fillStyle = '#0b0b17';
      for (let l = 0; l < 3; l++) {
        const yb = by - h * l * 0.3, ww = w * (1 - l * 0.26);
        c.beginPath(); c.moveTo(tx - ww, yb); c.lineTo(tx, yb - h * 0.48); c.lineTo(tx + ww, yb); c.closePath(); c.fill();
      }
      c.fillStyle = 'rgba(170,160,215,0.28)';
      c.beginPath(); c.moveTo(tx - 6, by - h * 0.86); c.lineTo(tx, by - h * 0.98); c.lineTo(tx + 6, by - h * 0.86); c.closePath(); c.fill();
    }
  }

  // ---------- 広場（カメラ A）で使う下ごしらえ ----------
  let starA = null, lampsA = [];
  function occludedA(x, y, Z) { // 手前の木や家に隠れているか（A の画面）
    for (const o of S.touch) {
      if (o.Z >= Z - 0.6) continue;
      if (o.kind === 'conifer') {
        const v = (o.y - y) / o.H;
        if (v < -0.02 || v > 1) continue;
        if (Math.abs(x - o.x) < o.W * Math.pow(1 - clamp(v, 0, 1), 0.86)) return true;
      } else if (o.kind === 'house') {
        if (y > o.g.peakY && y < o.y + 4 && Math.abs(x - o.x) < o.W) return true;
      }
    }
    return false;
  }
  function prepA() {
    starA = { x: S.star.x, y: S.star.y };
    mainByY = S.main.bulbs.slice().sort((a, b) => a.y - b.y);
    // 並木: 広場から見えている電球だけを波に使う
    for (const k of S.avenue) k.visA = k.deep ? [] : k.bulbs.filter((b) => !occludedA(b.x, b.y, k.Z));
    // 消灯後も灯っている街灯（広場から見えるもの）
    lampsA = S.lamps.filter((l) => l.Z < 30).map((l) => ({
      hx: l.x + l.kA * (l.head[0] - l.ax), hy: l.y + l.kA * (l.head[1] - l.ay), x: l.x, y: l.y, s: l.kA * l.u,
    }));
  }

  // ---------- 進行 ----------
  function after(sec, fn) { st.timers.push({ t: sec, fn: fn }); }
  const inA = () => st.mode !== 'lit' || st.act === 'plaza' || st.act === 'call' || st.act === 'finale';
  function pressLever() {
    if (st.mode === 'dark') {
      SW.set(true); AU.lever(); AU.charge(1.5);
      st.mode = 'charge'; st.t = 0; st.pulseS = 0; st.branchK = 0; st.pulseA = 1; st.auto = null;
      const k = SW.knob(); fx.ring(k.x, k.y, 'spark', 1.5);
      return true;
    }
    if (!inA()) return false;
    if (st.mode === 'lit' || (st.mode === 'ignite' && st.t > 1.0)) {
      SW.set(false); AU.lever(); AU.off();
      st.mode = 'off'; st.t = 0; st.timers.length = 0; st.flash = 0;
      resetStory();
      after(0.4, () => AU.afterglow());
      const k = SW.knob(); fx.ring(k.x, k.y, 'ice', 1.3);
      return true;
    }
    return false;
  }
  function resetStory() {
    st.act = 'plaza'; st.actT = 0; st.charge = 0; st.gw = null; st.fill = 0; st.trips = 0; st.sinceTrip = 0;
    runners.length = 0; fx.waveCap = 6; fx.snowMove.fwd = 0; fx.snowMove.vy = 0;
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
  function volley(n, cx, spread, yTop, delay) {
    for (let i = 0; i < n; i++) {
      const x = cx + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0) + (R() - 0.5) * 50, y = yTop + R() * 110;
      const type = i === n >> 1 ? 4 : i % 2 ? 1 : 0;
      after((delay || 0) + i * 0.26 + R() * 0.08, () => shoot(x, y, type));
    }
  }
  function clearFx() {
    fx.twinkles.length = 0; fx.glints.length = 0; fx.waves.length = 0; fx.rings.length = 0;
    fx.puffs.length = 0; fx.sparks.length = 0; fx.starTw.length = 0; fx.shells.length = 0;
    runners.length = 0;
  }

  // ----- 光の粒（さわった木から、奥の舞台へ光を運ぶ） -----
  function gpt(P, X, Z, speed) {
    const p = G.proj(X, 0.12, Z), prev = P[P.length - 1];
    const t = prev ? prev.t + Math.hypot(X - prev.X, Z - prev.Z) / speed : 0;
    P.push({ X: X, Z: Z, x: p.x, y: p.y, s: p.s, t: t, v: occludedA(p.x, p.y, Z) ? 0 : 1 });
  }
  function gline(P, X0, Z0, X1, Z1, speed) {
    const n = Math.max(1, Math.ceil(Math.hypot(X1 - X0, Z1 - Z0) / 0.5));
    for (let i = 1; i <= n; i++) gpt(P, X0 + ((X1 - X0) * i) / n, Z0 + ((Z1 - Z0) * i) / n, speed);
  }
  function timeAtZ(P, Z) { for (const p of P) if (p.Z >= Z && p.Z > 29) return p.t; return P[P.length - 1].t; }
  function makeRunner(o) {
    const P = [], ev = [], j = st.j;
    const s0 = o.main ? [0, 22.5] : [o.X, Math.max(5, o.Z - 0.6)];
    gpt(P, s0[0], s0[1], 1);
    if (j === 0) { // 並木道のふちの光のラインを奥へ
      const side = o.X > 0.4 ? 1 : o.X < -0.4 ? -1 : R() < 0.5 ? -1 : 1, X1 = 6.8 * side;
      gline(P, s0[0], s0[1], X1, 30, 16); gline(P, X1, 30, X1, 102, 30);
      S.avenue.forEach((k, i) => { if (!k.deep && Math.sign(k.X) === side) ev.push({ t: timeAtZ(P, k.Z), k: k, i: i }); });
    } else if (j === 1) { // 左の木立の奥へ
      gline(P, s0[0], s0[1], -24, 37, 17); gline(P, -24, 37, -24, 96, 30);
      for (let z = 46, i = 0; z < 96; z += 12, i++) ev.push({ t: timeAtZ(P, z), i: i });
    } else { // メインツリーをらせんにのぼって星へ
      gline(P, s0[0], s0[1], 0, 22.5, 16);
      const mt = S.main, y0 = P[P.length - 1].y, y1 = S.star.y + 16, n = 96, turns = 2.4;
      for (let i = 1; i <= n; i++) {
        const u = i / n, y = y0 + (y1 - y0) * u, v = clamp((mt.y - y) / mt.H, 0, 1);
        const w = mt.W * Math.pow(1 - v, 0.86) * 0.82, ph = u * turns * TAU, x = Math.sin(ph) * w * (1 - 0.15 * u);
        const pr = P[P.length - 1];
        P.push({ X: 0, Z: 27, x: x, y: y, s: 37 * (1 - 0.35 * u), t: pr.t + Math.hypot(x - pr.x, y - pr.y) / 640, v: Math.cos(ph) > -0.2 ? 1 : 0.25 });
      }
    }
    return { P: P, ev: ev, t: 0, i: 0, T: P[P.length - 1].t, j: j, done: false };
  }
  function runPhase() { return st.mode === 'lit' && st.act === 'plaza' && st.charge < 3 && (st.trips === 0 || st.sinceTrip > 9); }
  function spawnRunner(o) {
    if (!runPhase() || runners.length >= 5 || !o) return;
    runners.push(makeRunner(o));
    AU.runner();
  }
  function posAt(r, t) {
    const P = r.P;
    if (t <= 0) return P[0];
    if (t >= r.T) return P[P.length - 1];
    let i = r.i;
    while (i > 0 && P[i].t > t) i--;
    while (i < P.length - 2 && P[i + 1].t <= t) i++;
    r.i = i;
    const a = P[i], b = P[i + 1], u = (t - a.t) / Math.max(1e-6, b.t - a.t);
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, s: a.s + (b.s - a.s) * u, v: a.v + (b.v - a.v) * u };
  }
  function updateRunners(dt) {
    for (let i = runners.length - 1; i >= 0; i--) {
      const r = runners[i];
      r.t += dt;
      for (const e of r.ev) {
        if (e.done || r.t < e.t) continue;
        e.done = true;
        if (e.k && e.k.visA.length) fx.wave({ bulbs: e.k.visA }, e.k.x, e.k.y - e.k.H * 0.45);
        AU.pass(e.i);
      }
      if (!r.done && r.t >= r.T) { r.done = true; arrive(r); }
      if (r.t > r.T + 0.5) { runners.splice(i, 1); continue; }
      // ツリーをのぼる光: 通ったところの電球がきらめく
      if (r.j === 2 && r.t < r.T) {
        const p = posAt(r, r.t);
        if (p.y < S.main.y - 20) {
          const mb = mainByY, lo = lowerY(mb, p.y - 34), hi = lowerY(mb, p.y + 34);
          for (let k = 0; k < 4 && hi > lo; k++) {
            const b = mb[lo + ((R() * (hi - lo)) | 0)];
            if (Math.abs(b.x - p.x) < 46 && b.k === 0) fx.twinkle(b, 1, 0.55 + R() * 0.3, R() < 0.5);
          }
        }
      }
      // 走ったあとの雪がきらめく
      if (r.t < r.T && R() < dt * 16) {
        const p = posAt(r, r.t);
        if (p.v > 0.5 && p.y > 600) fx.glint({ x: p.x + (R() - 0.5) * 12, y: p.y + (R() - 0.5) * 4, c: [255, 236, 190], e: 1, s: (p.y - G.HZ) / 300 }, 0.5, 1.2);
      }
    }
  }
  let mainByY = [];
  function lowerY(a, y) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].y < y) lo = m + 1; else hi = m; } return lo; }
  function arrive(r) {
    if (st.mode !== 'lit' || st.act !== 'plaza') return;
    st.charge = Math.min(3, st.charge + 1); st.pulse = 1;
    AU.arrive(st.charge);
    if (r.j === 2) {
      const sb = S.main.bulbs[S.main.bulbs.length - 1];
      fx.twinkle({ x: sb.x, y: sb.y, d: 60 + 20 * st.charge, c: 'warm' }, 1, 1.2, true);
      fx.ring(S.star.x, S.star.y, 'warm', 1.2 + 0.3 * st.charge);
      fx.wave(S.main, S.star.x, S.star.y + 20);
    }
  }
  function drawRunners(ctx) {
    for (const r of runners) {
      const fade = r.t > r.T ? 1 - (r.t - r.T) / 0.5 : 1;
      for (let k = 13; k >= 0; k--) {
        const tt = r.t - k * 0.026;
        if (tt < 0) continue;
        const p = posAt(r, Math.min(tt, r.T));
        if (p.v < 0.02) continue;
        const D = clamp(18 + 0.3 * p.s, 14, 46) * (1 - k * 0.055) * (r.j === 2 && p.y < S.main.y - 20 ? 1.5 : 1), a = p.v * fade * (1 - k / 14);
        ctx.globalAlpha = a;
        ctx.drawImage(G.glow(k ? 'gold' : 'spark'), p.x - D / 2, p.y - D / 2, D, D);
        if (!k) {
          const D2 = D * 4;
          ctx.globalAlpha = a * 0.45;
          ctx.drawImage(G.soft('warm'), p.x - D2 / 2, p.y - D2 / 2, D2, D2);
          const D3 = D * 2.4 * (0.85 + 0.15 * Math.sin(st.time * 30));
          ctx.globalAlpha = a * 0.8;
          ctx.drawImage(G.spike('warm'), p.x - D3 / 2, p.y - D3 / 2, D3, D3);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // ----- 奥からのよびかけ（木の陰の向こうの光） -----
  // 光の柱（サーチライト）の絵。根もとが細く明るく、上へ広がって薄れる
  const beamCache = {};
  function beam(c) {
    const key = c.join ? c.join(',') : c;
    if (beamCache[key]) return beamCache[key];
    const w = 64, h = 256, cv = G.mk(w, h), x = cv.getContext('2d'), im = x.createImageData(w, h), d = im.data;
    const col = typeof c === 'string' ? G.COL[c] : c;
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1), hw = 3 + 27 * (1 - v), k = (0.08 + 0.92 * Math.pow(v, 1.6)) * Math.min(1, (1 - v) * 14);
      for (let i = 0; i < w; i++) {
        const e = (i - w / 2 + 0.5) / hw, a = Math.exp(-e * e * 2.2) * k, o = (y * w + i) * 4;
        d[o] = col[0] + (255 - col[0]) * a * 0.5; d[o + 1] = col[1] + (255 - col[1]) * a * 0.5; d[o + 2] = col[2] + (255 - col[2]) * a * 0.5; d[o + 3] = 255 * a;
      }
    }
    x.putImageData(im, 0, 0);
    return (beamCache[key] = cv);
  }
  function drawBeam(ctx, x, y, ang, len, wid, c, a) {
    if (a <= 0.004) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(beam(c), -wid / 2, -len, wid, len);
    ctx.restore();
  }
  function drawHint(ctx) { // 木の後ろの空に描く。前景を重ね直す範囲を返す
    const h = Math.min(1.6, st.hint), p = st.pulse, t = st.time;
    if (h + p < 0.01 || st.j === 2) return null;
    const a = Math.min(1, 0.55 * h + 0.45 * p);
    const len = 520 + 260 * Math.min(1, h) + 120 * p;
    if (st.j === 0) { // 城のあかり（メインツリーの後ろから光の柱が立つ）
      const cols = [[190, 160, 255], [255, 170, 225], [200, 225, 255], [255, 170, 225], [190, 160, 255]];
      for (let i = 0; i < 5; i++) {
        const ang = (i - 2) * 0.3 + Math.sin(t * 0.45 + i * 1.7) * 0.13;
        drawBeam(ctx, (i - 2) * 26, 556, ang, len * (i % 2 ? 0.9 : 1), 120, cols[i], a * 0.5);
      }
      const r = 200 + 110 * h + 50 * p, cy = 470;
      ctx.globalAlpha = a * 0.45; ctx.drawImage(G.soft([150, 120, 255]), -r, cy - r * 0.8, 2 * r, 1.6 * r);
      ctx.globalAlpha = a * 0.35; ctx.drawImage(G.soft([255, 170, 220]), -r * 0.6, cy - r * 0.35, 1.2 * r, 0.8 * r);
      ctx.globalAlpha = 1;
      const sx = Math.sin(0.75) * len + 60;
      return { x0: -sx, x1: sx, y0: 556 - len - 20, y1: 660 };
    }
    // 虹色の光の柱（左の木立の後ろ）
    const ph = t * 0.35;
    for (let i = 0; i < 4; i++) {
      const ang = -0.35 + i * 0.24 + Math.sin(t * 0.5 + i * 2.1) * 0.12;
      const c = RAINBOW[(i * 2 + Math.floor(ph)) % 8];
      drawBeam(ctx, -560 + i * 70, 560, ang, len * 0.9, 110, c, a * 0.5);
    }
    const sz = 150 + 110 * h + 40 * p;
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = a * 0.35; ctx.drawImage(G.soft(RAINBOW[(i * 2 + 1) % 8]), -660 + i * 95 - sz / 2, 540 - sz * 0.4, sz, sz * 0.8);
    }
    ctx.globalAlpha = 1;
    return { x0: -560 - len * 0.6 - 60, x1: -350 + len * 0.6 + 60, y0: 560 - len - 20, y1: 660 };
  }

  // ----- 奥から手前へ走る大きな光の波 -----
  function gwBoost(o) {
    const g = st.gw;
    if (!g || o.Z === undefined) return 0;
    const d = o.Z - g.Z;
    let b = Math.exp(-(d * d) / 34) * 1.1;
    if (d > 0) b += 0.3 * Math.exp(-d / 16);
    return b * g.a;
  }
  function gwWaves(list, isV) { // 波頭が通りすぎたものに、ひとつずつ光のさざ波
    const g = st.gw;
    if (!g) return;
    for (const o of list) {
      const Z = isV ? o.ref.Z : o.Z;
      if (g.hit.has(o) || Z < g.Z) continue;
      g.hit.add(o);
      if (o.bulbs.length < 12) continue;
      if (isV) fx.wave(o, st.j === 2 ? o.box[0] + 4 : o.x, st.j === 2 ? (o.box[1] + o.box[3]) / 2 : o.y - (o.box[3] - o.box[1]) * 0.6);
      else fx.wave(o, o.x, o.y - o.H * 0.55);
    }
  }
  function startGrand(Z0, v) {
    st.gw = { Z: Z0, v: v, v0: v, a: 0, hit: new Set(), fw: false };
    fx.waveCap = 14;
  }

  // ----- 幕の切りかえ -----
  function setAct(a) { st.act = a; st.actT = 0; }
  function startCall() {
    setAct('call'); AU.call(); st.pulse = 1;
    runners.length = 0;
    if (st.j === 2) fx.ring(S.star.x, S.star.y, 'warm', 2.2);
    else if (st.j === 0) fx.ring(0, 470, 'ice', 3);
    else fx.ring(-480, 540, 'pink', 3);
  }
  function startGo() {
    ensureView();
    const J = JOURNEYS[st.j];
    clearFx(); setAct('go'); st.flash = 0; st.camZ = 0;
    comet.hist.length = 0;
    AU.whoosh(J.go * 0.8);
    after(J.go - (J.sky ? 1.0 : 1.7), () => AU.reveal());
  }
  function startStage() {
    clearFx(); setAct('stage'); st.fill = 0; st.fillP = 0; st.nextWave = 1.2; st.flash = 0.35;
    fx.snowMove.fwd = 0; fx.snowMove.vy = 0;
    if (JOURNEYS[st.j].sky) { // 星が城の上に降りる
      const f = V.focus;
      fx.twinkle({ x: f.x, y: f.y, d: 70, c: 'warm' }, 1, 1.4, true); fx.ring(f.x, f.y, 'warm', 1.8); AU.star(true);
    }
  }
  function startClimax() {
    const J = JOURNEYS[st.j], f = V.focus;
    fx.twinkle({ x: f.x, y: f.y, d: 110, c: 'warm' }, 1, 1.6, true);
    fx.ring(f.x, f.y, 'warm', 3); fx.ring(f.x, f.y, 'ice', 2);
    st.flash = 0.9; AU.grand();
    if (J.sky) { // 全景の中で、城から広場へ波が走り、花火が上がる
      setAct('climax'); startGrand(J.Z0, 21);
      volley(5, 40, Math.min(1100, view.VW - 240), 120, 1.0);
    } else {
      setAct('back'); startGrand(J.Z0, (J.Z0 - 26) / (J.back + HOLD - 0.5));
      st.gw.v = 0;
    }
  }
  function startBackSky() { clearFx(); setAct('back'); st.gw = null; comet.hist.length = 0; AU.whoosh(3.4); fx.waveCap = 6; }
  function startFinale() {
    clearFx(); setAct('finale');
    fx.snowMove.fwd = 0; fx.snowMove.vy = 0;
    const J = JOURNEYS[st.j];
    if (!st.gw || J.sky) startGrand(34, 22);
    st.gw.v = 22; st.gw.a = Math.max(st.gw.a, 0.6);
    for (const o of S.touch) if (o.Z > st.gw.Z) st.gw.hit.add(o);
    if (J.sky) { const sb = S.main.bulbs[S.main.bulbs.length - 1]; fx.twinkle({ x: sb.x, y: sb.y, d: 80, c: 'warm' }, 1, 1.3, true); fx.ring(S.star.x, S.star.y, 'warm', 2); AU.star(true); }
  }
  function endJourney() {
    setAct('plaza'); st.gw = null; fx.waveCap = 6;
    st.trips++; st.sinceTrip = 0; st.charge = 0; st.hint = 0;
    st.j = (st.j + 1) % JOURNEYS.length; st.needView = true;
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
    // レバーは広場にいるあいだだけ
    const away = inA() ? 0 : 1;
    st.slide += (away - st.slide) * Math.min(1, dt * (away ? 4 : 2.2));
    if (st.mode !== 'ignite') st.flash = Math.max(0, st.flash - dt * 0.9);

    if (st.mode === 'dark') {
      st.env = 0; st.bulbs = 0;
      st.adapt = Math.max(0, st.adapt - dt * 0.2);
      st.darkIdle += dt;
      if (st.needView && st.darkIdle > 1.2) stepView(false);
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
        const k = clamp(tt / T1, 0, 1);
        st.pulseS = S.cable.len * Math.pow(k, 1.25);
        st.branchK = clamp((tt - T1) / T2, 0, 1);
        if (k < 1 && R() < dt * 26) { const p = S.cable.at(st.pulseS); fx.spark(p[0], p[1], 1, 70); }
        if (tt >= T1 + T2) ignite();
      }
    } else if (st.mode === 'ignite') {
      st.bulbs = clamp(st.t / 0.07, 0, 1);
      st.env = smooth(0.03, 0.55, st.t);
      st.flash = st.t < 1.6 ? Math.pow(1 - st.t / 1.6, 2) : 0;
      st.pulseA = Math.max(0, 1 - st.t / 0.25);
      if (st.t < 0.9) {
        const n = Math.round(dt * 520 * (1 - st.t / 0.9));
        for (let i = 0; i < n; i++) twinkleRandom(1, 0.4 + R() * 0.9, R() < 0.4);
        for (let i = 0; i < n / 5; i++) glintRandom(0.5 + R() * 0.5, 1.3);
      }
      if (st.t >= 1.6) { st.mode = 'lit'; st.t = 0; st.flash = 0; setAct('plaza'); }
    } else if (st.mode === 'lit') {
      st.env = 1; st.bulbs = 1; st.litTime += dt; st.actT += dt;
      updateStory(dt);
    } else if (st.mode === 'off') {
      st.bulbs = 0;
      st.env = 1 - smooth(0, 0.38, st.t);
      st.adapt = 0.5;
      if (st.t >= 0.42) { st.mode = 'dark'; st.t = 0; st.env = 0; st.cycles++; st.darkIdle = 0; st.hintT = 0; }
    }
    // 奥のよびかけの光
    const ht = st.mode === 'lit' ? (st.act === 'call' ? 1.5 : st.act === 'plaza' ? st.charge / 3 : 0) : 0;
    st.hint += (ht - st.hint) * Math.min(1, dt * (ht > st.hint ? 1.6 : 3));
    st.pulse = Math.max(0, st.pulse - dt * 1.1);
    st.fillP = Math.max(0, st.fillP - dt * 1.5);

    // 灯っているあいだのきらめき
    if (st.env > 0.5 && st.mode !== 'off') {
      const a = st.mode === 'lit' ? st.act : 'plaza';
      if (a === 'stage' || a === 'climax') {
        let n = dt * 62; n = (n | 0) + (R() < n % 1 ? 1 : 0);
        for (let i = 0; i < n && V.twinklers.length; i++) fx.twinkle(V.twinklers[(R() * V.twinklers.length) | 0], 0.45 + R() * 0.55, 0.3 + R() * 0.7, R() < 0.2);
        let g = dt * 24; g = (g | 0) + (R() < g % 1 ? 1 : 0);
        for (let i = 0; i < g && V.glints.length; i++) fx.glint(V.glints[(R() * V.glints.length) | 0], 0.3 + R() * 0.45, 1);
      } else if (a !== 'go' && a !== 'back') {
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
  }

  function updateStory(dt) {
    const J = JOURNEYS[st.j];
    const a = st.act;
    if (st.gw) {
      const g = st.gw;
      if (a === 'back' && !J.sky && st.actT > 0.5) g.v = g.v0;
      g.Z -= g.v * dt;
      const fadeOut = a === 'finale' ? 1 - smooth(4.6, 6.4, st.actT) : 1;
      g.a = Math.min(1, g.a + dt * 3) * fadeOut;
    }
    if (a === 'plaza' || a === 'finale') plazaAmbient(dt);
    if (a === 'plaza') {
      st.sinceTrip += dt;
      updateRunners(dt);
      if (st.needView && st.sinceTrip > 2.5 && ((!fx.shells.length && !runners.length) || st.sinceTrip > 6)) stepView(false);
      const tNow = st.trips === 0 ? st.litTime : st.sinceTrip;
      const ready = tNow > (st.trips === 0 ? 8 : 16), autoAt = st.trips === 0 ? 26 : 52;
      // しばらくさわらなくても、光の粒がひとりでに走って物語が進む
      st.autoRun -= dt;
      if (runPhase() && tNow > autoAt - 7 && st.autoRun <= 0 && runners.length < 2) {
        const o = S.touch[(R() * S.touch.length) | 0];
        fx.wave(o, o.x, o.y - o.H * 0.5); spawnRunner(o); st.autoRun = 1.8;
      }
      if (st.charge >= 3 && ready && !runners.length) startCall();
    } else if (a === 'call') {
      if (st.actT > 1.7) startGo();
    } else if (a === 'go') {
      moveSnow(dt);
      if (st.actT >= J.go) startStage();
    } else if (a === 'stage') {
      st.nextWave -= dt;
      if (st.nextWave <= 0 && V.objs.length) {
        const o = V.objs[(R() * V.objs.length) | 0];
        fx.wave(o, o.x, (o.box[1] + o.box[3]) / 2);
        st.nextWave = 2.2 + R() * 2.2;
      }
      if ((st.fill >= 5 && st.actT > 4) || st.actT > 16) startClimax();
    } else if (a === 'climax') {
      gwWaves(V.objs, true);
      if (st.actT > 7.2) startBackSky();
    } else if (a === 'back') {
      moveSnow(dt);
      if (!J.sky && st.actT < HOLD + 0.4) gwWaves(V.objs, true);
      if (st.actT >= (J.sky ? J.back : J.back + HOLD)) startFinale();
    } else if (a === 'finale') {
      gwWaves(S.touch, false);
      if (!st.gw.fw && st.gw.Z < 15) {
        st.gw.fw = true; st.flash = 0.6;
        const w = Math.min(560, view.VW / 2 - 120);
        volley(J.sky ? 3 : 5, 0, w * 2, 160, 0.1);
        if (J.sky) AU.grand();
      }
      if (st.actT > 7) endJourney();
    }
  }
  function plazaAmbient(dt) {
    st.nextFw -= dt;
    if (st.nextFw <= 0) {
      if (fx.shells.length < 2 && st.act === 'plaza') {
        const w = view.VW / 2 - 80, side = R() < 0.5 ? -1 : 1;
        shoot(side * (220 + R() * Math.max(40, w - 260)), 190 + R() * 130);
      }
      st.nextFw = 9 + R() * 9;
    }
    st.nextWave -= dt;
    if (st.nextWave <= 0) {
      const o = S.touch[(R() * S.touch.length) | 0];
      if (o && Math.abs(o.x) < view.VW / 2) { fx.wave(o, o.x, o.y - o.H * 0.4); if (R() < 0.5) spawnRunner(o); }
      st.nextWave = 4 + R() * 5;
    }
  }
  // 視点の動きに合わせて雪を流す
  function moveSnow(dt) {
    const J = JOURNEYS[st.j];
    if (J.sky) {
      const t0 = Math.max(0, st.actT - dt), d = (skyPan(st.actT).tau - skyPan(t0).tau) * (view.H / view.S);
      fx.snowMove.vy = dt > 0 ? d / dt : 0; fx.snowMove.fwd = 0;
    } else {
      const c = camNow();
      fx.snowMove.fwd = dt > 0 && c ? clamp((c.z - st.camZ) / dt, -20, 20) : 0; fx.snowMove.vy = 0;
      if (c) st.camZ = c.z;
    }
  }
  function camNow() {
    const J = JOURNEYS[st.j], r = routes[st.j];
    if (!r) return null;
    if (st.act === 'go') return r.at(WD.ease(st.actT / J.go));
    if (st.act === 'back') return r.at(1 - WD.ease((st.actT - HOLD) / J.back));
    return null;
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
    const a = st.mode === 'lit' ? st.act : 'plaza';
    if (a === 'go' || a === 'back') { if (JOURNEYS[st.j].sky) renderSky(dt); else renderMove(dt); }
    else if (a === 'stage' || a === 'climax') renderStage(dt);
    else renderPlaza(dt);
    overlays(dt);
  }

  // 最初の広場
  function renderPlaza(dt) {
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
    // 消灯のあとも残る、街灯と家の窓あかり
    if (st.everLit && env < 0.999) drawAfterglow(ctx, 1 - env);
    ctx.globalCompositeOperation = 'lighter';
    if (env < 0.5) fx.drawSky(ctx, dt, (1 - env * 2) * (1 - st.intro));
    // 木々や家の後ろに描くもの（奥のあかり・花火）。描いたあと前景を重ね直す
    const lit = st.mode === 'lit';
    let box = lit && st.act !== 'finale' ? drawHint(ctx) : null;
    if (fx.shells.length) {
      fx.drawFireworks(ctx, dt, onBurst);
      const b = fx.fireworkBox();
      box = box ? { x0: Math.min(box.x0, b.x0), x1: Math.max(box.x1, b.x1), y0: Math.min(box.y0, b.y0), y1: 1010 } : b;
    }
    if (box) {
      idT(); ctx.globalCompositeOperation = 'source-over';
      if (env >= 0.999) {
        const px0 = Math.max(0, Math.floor(view.ox + box.x0 * view.S)), px1 = Math.min(W, Math.ceil(view.ox + box.x1 * view.S));
        const py0 = Math.max(0, Math.floor(view.oy + box.y0 * view.S)), py1 = Math.min(H, Math.ceil(view.oy + box.y1 * view.S));
        if (px1 > px0 && py1 > py0) ctx.drawImage(L.fg, px0, py0, px1 - px0, py1 - py0, px0, py0, px1 - px0, py1 - py0);
      }
      ctx.globalAlpha = 1;
      setT(); ctx.globalCompositeOperation = 'lighter';
      if (fx.shells.length) fx.drawFireworkGlow(ctx, view);
    }
    if (st.flash > 0.004) {
      // 点灯の瞬間、暗さに慣れた目にまぶしくにじむ
      idT(); ctx.globalAlpha = Math.min(1, st.flash * 1.1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(L.bloom, 0, 0, W, H);
      ctx.globalAlpha = 1; setT();
    }
    // 奥から届いた大きな波が、広場のものを順に照らす
    if (st.gw && lit) WD.boostStatic(ctx, view, S, G.camA, gwBoost, true);
    if (env > 0.02) {
      fx.drawWaves(ctx, dt);
      fx.drawTwinkles(ctx, dt, env);
      fx.drawGlints(ctx, dt, env);
      fx.drawFlow(ctx, S, st.time, env);
    }
    if (lit && runners.length) drawRunners(ctx);
    // 星の旅: メインツリーの星がふくらむ
    if (lit && st.j === 2 && (st.act === 'plaza' || st.act === 'call') && st.hint + st.pulse > 0.01) {
      const D = 90 + 130 * Math.min(1.5, st.hint) + 80 * st.pulse;
      ctx.globalAlpha = Math.min(1, 0.45 * st.hint + 0.5 * st.pulse);
      ctx.drawImage(G.spike('warm'), S.star.x - D / 2, S.star.y - D / 2, D, D);
      ctx.drawImage(G.soft('warm'), S.star.x - D * 0.4, S.star.y - D * 0.4, D * 0.8, D * 0.8);
      ctx.globalAlpha = 1;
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
  }
  // 消灯後に残るあかり（街灯・家の窓）
  function drawAfterglow(ctx, k) {
    const fl = 0.94 + 0.06 * Math.sin(st.time * 7.3) * Math.sin(st.time * 3.1);
    ctx.globalCompositeOperation = 'source-over';
    const hs = S.house, by = hs.y;
    ctx.fillStyle = 'rgba(255,196,120,' + (0.82 * k).toFixed(3) + ')';
    for (const w of hs.g.win) ctx.fillRect(w.x + 2, w.y + 2, w.w - 4, w.h - 4);
    ctx.globalCompositeOperation = 'lighter';
    for (const w of hs.g.win) {
      ctx.globalAlpha = 0.5 * k * fl; ctx.drawImage(G.soft('amber'), w.x + w.w / 2 - 50, w.y + w.h / 2 - 46, 100, 92);
      ctx.globalAlpha = 0.22 * k; ctx.drawImage(G.soft('amber'), w.x + w.w / 2 - 90, by - 8, 180, 44);
    }
    for (const l of lampsA) {
      const s = l.s; // 1m あたりの画面の長さ
      ctx.globalAlpha = 0.3 * k; ctx.drawImage(G.soft('amber'), l.x - 2.6 * s, l.y - 0.55 * s, 5.2 * s, 1.1 * s);
      ctx.globalAlpha = 0.55 * k * fl; ctx.drawImage(G.soft('amber'), l.hx - 1.5 * s, l.hy - 1.5 * s, 3 * s, 3 * s);
      ctx.globalAlpha = 0.95 * k; ctx.drawImage(G.glow('warm'), l.hx - 0.5 * s, l.hy - 0.5 * s, s, s);
    }
    ctx.globalAlpha = 1;
  }

  // 並木道を進む / 戻るあいだ
  function renderMove(dt) {
    const J = JOURNEYS[st.j], go = st.act === 'go';
    idT(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    let tm = st.actT, from, to, aFrom, aTo;
    if (go) { from = L.lit; to = V.lit; aFrom = 1 - smooth(0, 0.8, tm); aTo = smooth(J.go - 0.9, J.go, tm); }
    else {
      tm = st.actT - HOLD; from = V.lit; to = L.lit;
      aFrom = 1 - smooth(0, 0.5, tm); aTo = smooth(J.back - 0.9, J.back, tm);
    }
    const boost = go ? null : gwBoost;
    if (aFrom < 0.999 && aTo < 0.999) {
      WD.render(ctx, view, S, camNow(), { M: M, gB: V.ground, canopy: 1, boost: boost, objA: 1 });
    }
    idT(); ctx.globalCompositeOperation = 'source-over';
    if (aFrom > 0.001) {
      ctx.globalAlpha = aFrom; ctx.drawImage(from, 0, 0);
      if (!go) { setT(); WD.boostStatic(ctx, view, S, V.cam, (o) => gwBoost(o) * aFrom, false); idT(); ctx.globalCompositeOperation = 'source-over'; }
    }
    if (aTo > 0.001) {
      ctx.globalAlpha = aTo; ctx.drawImage(to, 0, 0);
      if (!go) { setT(); WD.boostStatic(ctx, view, S, G.camA, (o) => gwBoost(o) * aTo, true); }
    }
    ctx.globalAlpha = 1;
    setT(); ctx.globalCompositeOperation = 'lighter';
    if (!go && st.flash > 0.004) { idT(); ctx.globalAlpha = Math.min(1, st.flash); ctx.imageSmoothingEnabled = true; ctx.drawImage(V.bloom, 0, 0, view.W, view.H); ctx.globalAlpha = 1; setT(); }
    if (!go && tm < 0.6) { fx.drawWaves(ctx, dt); fx.drawTwinkles(ctx, dt, 1); }
  }

  // 空をわたる（見上げる → 星について空をわたる → 見下ろすと新しい景色）
  function skyPan(t) {
    if (t < SKY.up) return { tau: WD.ease(t / SKY.up), second: false };
    if (t < SKY.up + SKY.hold) return { tau: 1, second: t > SKY.up + SKY.hold / 2 };
    return { tau: 1 - WD.ease((t - SKY.up - SKY.hold) / SKY.down), second: true };
  }
  function cometPos(t, P0, P1, sh) {
    const T1 = SKY.up, T2 = SKY.up + SKY.hold, T3 = T2 + SKY.down, rise = 430, Hv = view.H / view.S;
    if (t < T1) return { x: P0.x - 60 * t, y: P0.y - rise * t + sh };
    if (t >= T2) { const r = Math.max(0, T3 - t); return { x: P1.x + 60 * r, y: P1.y - rise * r + sh }; }
    const A = { x: P0.x - 60 * T1, y: P0.y - rise * T1 + Hv }, B = { x: P1.x + 60 * SKY.down, y: P1.y - rise * SKY.down + Hv };
    const u = smooth(T1, T2, t);
    return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u - 90 * Math.sin(Math.PI * u) };
  }
  function renderSky(dt) {
    const J = JOURNEYS[st.j], go = st.act === 'go', t = st.actT, sp = skyPan(t);
    const img = sp.second ? (go ? V.lit : L.lit) : go ? L.lit : V.lit;
    idT(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const dy = sp.tau * view.H;
    if (sp.tau > 0.001) { ctx.imageSmoothingEnabled = true; ctx.drawImage(M.high, 0, dy - view.H, view.W, view.H); }
    if (sp.tau < 0.999) {
      ctx.drawImage(img, 0, dy);
      const gh = 140 * view.S, g = ctx.createLinearGradient(0, dy - 2, 0, dy + gh);
      g.addColorStop(0, 'rgba(4,6,16,1)'); g.addColorStop(1, 'rgba(4,6,16,0)');
      ctx.fillStyle = g; ctx.fillRect(0, dy - 2, view.W, gh + 2);
    }
    setT(); ctx.globalCompositeOperation = 'lighter';
    // 星（光の粒）が空をわたる
    const P0 = go ? starA : V.mainStar, P1 = go ? V.focus : starA;
    const p = cometPos(t, P0, P1, sp.tau * (view.H / view.S));
    const hs = comet.hist;
    hs.push(p); if (hs.length > 16) hs.shift();
    const fade = t > J.go - 0.15 ? Math.max(0, (J.go - t) / 0.15) : 1;
    for (let i = 0; i < hs.length - 1; i++) {
      const k = i / hs.length, D = 8 + 22 * k;
      ctx.globalAlpha = 0.6 * k * fade;
      ctx.drawImage(G.glow('gold'), hs[i].x - D / 2, hs[i].y - D / 2, D, D);
    }
    ctx.globalAlpha = fade;
    ctx.drawImage(G.glow('spark'), p.x - 18, p.y - 18, 36, 36);
    ctx.globalAlpha = 0.85 * fade;
    const D2 = 110 + 20 * Math.sin(st.time * 9);
    ctx.drawImage(G.spike('warm'), p.x - D2 / 2, p.y - D2 / 2, D2, D2);
    ctx.globalAlpha = 0.3 * fade;
    ctx.drawImage(G.soft('warm'), p.x - 90, p.y - 90, 180, 180);
    ctx.globalAlpha = 1;
  }

  // 第二幕の舞台（着いた視点の 1 枚絵 + 動くもの）
  function renderStage(dt) {
    idT(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(V.lit, 0, 0);
    setT(); ctx.globalCompositeOperation = 'lighter';
    fx.drawSky(ctx, dt, 1);
    if (fx.shells.length) { fx.drawFireworks(ctx, dt, onBurst); fx.drawFireworkGlow(ctx, view); }
    if (st.flash > 0.004) { idT(); ctx.globalAlpha = Math.min(1, st.flash); ctx.imageSmoothingEnabled = true; ctx.drawImage(V.bloom, 0, 0, view.W, view.H); ctx.globalAlpha = 1; setT(); }
    if (st.gw) WD.boostStatic(ctx, view, S, V.cam, gwBoost, false);
    // さわるほど、城の星（雪の結晶）に光がたまる
    if (st.act === 'stage') {
      const f = V.focus, k = Math.min(1, st.fill / 5);
      const D = (60 + 150 * k + 60 * st.fillP) * Math.min(2.2, Math.max(0.5, f.k * 1.4));
      ctx.globalAlpha = Math.min(1, 0.25 + 0.55 * k + 0.3 * st.fillP);
      ctx.drawImage(G.spike(st.j === 1 ? 'ice' : 'warm'), f.x - D / 2, f.y - D / 2, D, D);
      ctx.globalAlpha = Math.min(1, 0.15 + 0.4 * k + 0.25 * st.fillP);
      ctx.drawImage(G.soft(st.j === 1 ? 'cyan' : 'pink'), f.x - D * 0.6, f.y - D * 0.6, D * 1.2, D * 1.2);
      ctx.globalAlpha = 1;
    }
    fx.drawWaves(ctx, dt);
    fx.drawTwinkles(ctx, dt, 1);
    fx.drawGlints(ctx, dt, 1);
    fx.drawSparks(ctx, dt);
    ctx.globalCompositeOperation = 'source-over';
    fx.drawPuffs(ctx, dt, 1);
  }

  // どの場面にも重ねるもの（雪・レバー・ヒント・暗順応）
  function overlays(dt) {
    const W = view.W, H = view.H, env = st.env;
    setT(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    fx.drawSnow(ctx, view, dt, st.time, env);
    // レバースイッチ（旅のあいだは画面の下へ隠れる）
    let invite = 0;
    if (st.mode === 'dark') invite = (1 - st.intro) * (0.75 + 0.25 * Math.min(1, st.darkIdle / 3));
    else if (st.mode === 'lit' && st.act === 'plaza') {
      const tt = st.trips > 0 ? st.sinceTrip - 8 : st.litTime - 45;
      if (tt > 0) invite = 0.3 * Math.min(1, tt / 3);
    }
    if (st.slide < 0.995) {
      ctx.save(); ctx.translate(0, st.slide * st.slide * 480);
      SW.draw(ctx, env, st.time, invite);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    fx.drawRings(ctx, dt);
    ctx.globalCompositeOperation = 'source-over';
    // ミトンのヒント
    if (st.hintA > 0.01 || st.auto) {
      const k = SW.knob();
      let d, al = st.hintA;
      if (st.auto) { d = 1 - G.easeOut(st.auto.t / 0.7); al = 1; }
      else {
        const ph = (st.hintT % 1.8) / 1.8;
        d = ph < 0.3 ? 1 - G.easeOut(ph / 0.3) : ph < 0.48 ? 0 : ph < 0.8 ? smooth(0.48, 0.8, ph) : 1;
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
      d = Math.abs(x - o.x) / (o.W * Math.pow(1 - clamp(v, 0, 1), 0.86) * 1.1 + 22);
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
    } else if (o.kind === 'keyaki') { // 並木（手前のものを優先するため、中心でも 0.5）
      if (y > o.y + 12 || y < o.y - o.H - 10) return -1;
      d = 0.5 + (0.5 * Math.abs(x - o.x)) / (o.W + 14);
    }
    return d >= 0 && d < 1 ? d : -1;
  }
  function tap(x, y) {
    st.sinceInput = 0;
    const a = st.mode === 'lit' ? st.act : null;
    if (a === 'go' || a === 'back' || a === 'climax' || a === 'call') {
      // 旅のあいだは、さわったところが小さくきらめくだけ（全景の花火のときは花火も）
      fx.ring(x, y, 'warm', 0.8); AU.chime();
      if (a === 'climax' && y < 520 && fx.firework(x, Math.min(y, 360))) AU.launch();
      return;
    }
    if (a === 'stage') { tapStage(x, y); return; }
    const isLit = st.mode === 'lit' || (st.mode === 'ignite' && st.env > 0.9);
    if (SW.hit(x, y, !isLit)) { pressLever(); return; }
    if (isLit) {
      // 星
      if (Math.hypot(x - S.star.x, y - S.star.y) < 60) {
        const sb = S.main.bulbs[S.main.bulbs.length - 1];
        fx.twinkle({ x: sb.x, y: sb.y, d: 70, c: 'warm' }, 1, 1.3, true);
        fx.ring(sb.x, sb.y, 'warm', 1.6); AU.star(true);
        fx.wave(S.main, sb.x, sb.y);
        if (st.j === 2) spawnRunner(S.main);
        return;
      }
      let best = null, bd = 9;
      for (let i = S.touch.length - 1; i >= 0; i--) {
        const d = hitObj(S.touch[i], x, y);
        if (d >= 0 && d < bd - 0.08) { bd = d; best = S.touch[i]; }
      }
      if (best) {
        const o = best;
        fx.wave(o, x, y); AU.note(o.note, S.order.length);
        fx.ring(x, y, o.bulbs.length ? o.bulbs[0].c : 'warm', 1);
        if (o.kind === 'deer') fx.twinkle({ x: o.nose.x, y: o.nose.y, d: o.nose.d * 0.6, c: 'red' }, 1, 1.1, true);
        spawnRunner(o);
        return;
      }
      if (y < 596) {
        if (fx.firework(x, Math.min(y, 450))) AU.launch();
        fx.ring(x, y, 'warm', 0.8);
        return;
      }
      snowTap(x, y);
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
  // 雪面: 光の粒がきらめく
  function snowTap(x, y) {
    const s = (y - G.HZ) / 300;
    for (let i = 0; i < 16; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * 95 * (0.5 + s);
      fx.glint({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.45, c: [255, 246, 230], e: 1, s: s }, 0.35 + R() * 0.6, 1.5);
    }
    fx.puff(x, y, 5, 'warm', 0.7); fx.ring(x, y, 'warm', 0.9); AU.chime();
  }
  function addFill() { st.fill++; st.fillP = 1; AU.fill(Math.min(5, st.fill)); }
  function tapStage(x, y) {
    let best = null;
    for (const vo of V.objs) {
      const b = vo.box;
      if (x < b[0] - 12 || x > b[2] + 12 || y < b[1] - 12 || y > b[3] + 16) continue;
      if (!best || vo.d < best.d) best = vo;
    }
    if (best) {
      fx.wave(best, x, y); AU.note(best.note, S.order.length);
      fx.ring(x, y, best.bulbs.length ? best.bulbs[0].c : 'warm', 1);
      addFill();
      return;
    }
    if (y < 560) { fx.starFlash(x, y, true); fx.ring(x, y, 'ice', 0.8); AU.star(false); return; }
    snowTap(x, y);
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
    if (q.get('fps')) { accF++; accT += dt; worst = Math.max(worst, dt); if (accT > 2) { console.log('fps', (accF / accT).toFixed(1), 'worst ms', (worst * 1000).toFixed(1), 'cpu ms/frame', (cpu / accF).toFixed(2), st.mode, st.act, 'tw', fx.twinkles.length, 'wv', fx.waves.length, 'sh', fx.shells.length); accF = 0; accT = 0; worst = 0; cpu = 0; } }
    if (dt > 0.05) dt = 0.05;
    if (st.paused) dt = 0;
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

  // 確認用: ?j=0..2 で行き先を選ぶ / ?t=lit で点灯状態から / ?act=stage&at=2 などで幕を直接
  if (q.get('j')) st.j = clamp(parseInt(q.get('j'), 10) || 0, 0, JOURNEYS.length - 1);
  build();
  function litNow() { SW.set(true); SW.a = SW.on; st.mode = 'lit'; st.t = 0; st.env = 1; st.bulbs = 1; st.intro = 0; st.everLit = true; AU.setLit(true); setAct('plaza'); }
  if (q.get('t') === 'lit' || q.get('act')) litNow();
  if (q.get('auto')) { st.darkIdle = 38 - parseFloat(q.get('auto')); }
  function jump(act, t) {
    if (st.mode !== 'lit') litNow();
    ensureView();
    if (act === 'call') startCall();
    else if (act === 'go') startGo();
    else if (act === 'stage') { startGo(); startStage(); }
    else if (act === 'back' || act === 'climax') { startGo(); startStage(); startClimax(); if (act === 'back' && JOURNEYS[st.j].sky) startBackSky(); }
    else if (act === 'finale') { startGo(); startStage(); startClimax(); startFinale(); }
    if (t) { // 時間を進める（タイマーも）
      const n = Math.round(t / 0.02);
      for (let i = 0; i < n; i++) update(0.02);
    }
  }
  if (q.get('act')) jump(q.get('act'), parseFloat(q.get('at') || '0'));
  G.debug = {
    tap: tap, press: pressLever, shoot: shoot, jump: jump, update: update,
    pause: (p) => { st.paused = p; },
    get view() { return view; }, get S() { return S; }, get L() { return L; }, get V() { return V; }, get runners() { return runners; },
    setJ: (j) => { st.j = j; ensureView(); },
  };
  last = performance.now();
  requestAnimationFrame(frame);
  window.__ready = true;
})();
