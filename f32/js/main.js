/* ビル建設 — 起動・描画の順番・画面の合図・入力・メインループ */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, light = BL.light, sky = BL.sky, B = BL.B, G = BL.game, A = BL.audio;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const params = (g.location && g.location.search) || '';
  let speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;

  const V = BL.view = { W: 1194, H: 834, dpr: 1, quality: 1, maxPix: 2.9e6 };
  function resize() {
    const w = g.innerWidth || 1194, h = g.innerHeight || 834;
    let dpr = Math.min(g.devicePixelRatio || 1, 2);
    const lim = Math.sqrt(V.maxPix * V.quality / (w * h));
    dpr = Math.max(0.7, Math.min(dpr, lim));
    V.W = w; V.H = h; V.dpr = dpr;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    if (G.photo) G.photo.dirty = true;
  }
  resize();
  sky.init();
  BL.city.init(ctx);
  G.init();

  /* ---------- 世界をひとつ描く ---------- */
  const list = [];
  const FOOT = { x0: B.X0 - 0.6, x1: B.X1 + 0.6, z0: B.Z0 - 0.6, z1: B.Z1 + 0.6 };
  function inFoot(x, z) { return x > FOOT.x0 && x < FOOT.x1 && z > FOOT.z0 && z < FOOT.z1; }
  /* 計測用（BL.prof = {} のときだけ、段階ごとに描き切って時間をとる） */
  let profT = 0;
  function P(name, c) {
    const pr = BL.prof; if (!pr) return;
    c.getImageData(0, 0, 1, 1);
    const t = g.performance.now();
    if (name) pr[name] = (pr[name] || 0) + (t - profT);
    profT = t;
  }
  function renderWorld(c, w, rig) {
    P(null, c);
    sky.setTod(w.tod);
    G.applyCam(rig);
    sky.draw(c, w);
    P('sky', c);
    BL.city.drawGround(c, w);
    P('ground', c);
    BL.city.drawFar(c);
    P('far', c);
    const bld = w.bld, cr = w.crane;
    /* 影 */
    P(null, c);
    if (light.shadowA > 0.01) {
      const sc = 'rgba(16,26,46,' + light.shadowA.toFixed(3) + ')';
      c.fillStyle = sc; c.beginPath();
      BL.city.shadows(c); bld.shadows(c); cr.shadows(c, 0); w.site.shadows(c);
      c.fill();
      c.strokeStyle = sc; c.lineWidth = Math.max(1, cam.k(cam.depth(0, 0, 0)) * 0.45); c.lineCap = 'butt';
      c.beginPath(); bld.shadowLines(c); c.stroke();
      c.lineWidth = Math.max(0.6, cam.k(cam.depth(0, 0, 0)) * 0.08);
      c.beginPath(); cr.shadowLines(c); c.stroke();
    }
    P('shadow', c);
    /* 立体物：ビルより奥のもの → ビル → ビルより手前のもの（それぞれ奥から） */
    list.length = 0;
    BL.city.items(list, w);
    w.site.items(list, w.t);
    const load = w.load;
    const hookOut = !inFoot(cr.hookX, cr.hookZ) || cr.hookY > Math.max(bld.topY, 0) + 1.5;
    if (hookOut) {
      const hd = cam.depth(cr.hookX, cr.hookY, cr.hookZ);
      list.push({ d: load ? Math.min(load.d, hd) : hd, f: (cc) => { cr.drawHook(cc); if (load) load.draw(cc); }, o: null, x: cr.hookX, z: cr.hookZ, after: inFoot(cr.hookX, cr.hookZ) });
    }
    back.length = 0; front.length = 0; inner.length = 0;
    for (const it of list) {
      if (it.after) { front.push(it); continue; }
      if (it.x === undefined) { back.push(it); continue; }
      if (inFoot(it.x, it.z)) { if (it.worker) inner.push(it); else back.push(it); continue; }
      (inFrontOfBuilding(it.x, it.z) ? front : back).push(it);
    }
    back.sort(byD); front.sort(byD);
    for (const it of back) it.f(c, it.o);
    P('back', c);
    drawBuilding(c, { w, hookOut });
    P('building', c);
    for (const it of front) it.f(c, it.o);
    P('front', c);
    /* 明かり */
    BL.city.drawLights(c, w);
    bld.drawGlow(c);
    cr.drawLights(c, w.t);
    w.site.drawSparks(c);
    P('lights', c);
  }
  const back = [], front = [], inner = [];
  const byD = (a, b) => b.d - a.d;
  /* ビルの箱の、カメラに向いた面より外側にあるものは手前 */
  function inFrontOfBuilding(x, z) {
    const m = 0.3;
    if (cam.z < B.Z0 && z < B.Z0 - m) return true;
    if (cam.x > B.X1 && x > B.X1 + m) return true;
    if (cam.x < B.X0 && x < B.X0 - m) return true;
    if (cam.z > B.Z1 && z > B.Z1 + m) return true;
    return false;
  }
  const extras = [];
  function drawBuilding(c, o) {
    const w = o.w, bld = w.bld, cr = w.crane, load = w.load;
    extras.length = 0;
    extras.push({ s: 0, d: cam.depth(0, 0.5, 0), draw: (cc) => cr.drawFoundation(cc) });
    cr.mastExtras(extras, B.SH, B.NS, B.NS - 1);
    /* ビルの中にいる作業員は、その階といっしょに描く */
    for (const it of inner) extras.push({ s: Math.max(0, Math.min(B.NS - 1, Math.floor((it.y + 0.3) / B.SH))), d: it.d, draw: (cc) => it.f(cc, it.o) });
    let loadIn = false;
    if (!o.hookOut && load) {
      const p = load.p, cy = (p.e1[1] + p.e2[1]) / 2;
      const s = Math.floor(cy / B.SH);
      if (s >= 0 && s < B.NS) { extras.push({ s, d: load.d, draw: (cc) => load.draw(cc) }); loadIn = true; }
    }
    bld.draw(c, extras);
    cr.drawTop(c, B.NS * B.SH, null);
    if (!o.hookOut) { cr.drawHook(c); if (load && !loadIn) load.draw(c); }
    if (bld.flag && bld.roof < 0.6) {
      /* 上棟の旗（最後の梁の上） */
      const st = G.plan[G.plan.length - 1], m = B.members[st.lead];
      c.globalAlpha = 1 - U.sat(bld.roof / 0.6);
      G.flagsOnBeam(c, [m.x1, m.y1, m.z1], [m.x2, m.y2, m.z2], m.d);
      c.globalAlpha = 1;
    }
  }

  /* ---------- 写真（はじめの更地） ---------- */
  function photoCanvas() {
    const ph = G.photo;
    if (!ph.taken || !G.w0) return null;
    if (ph.dirty || !ph.cv) {
      const q = Math.min(V.dpr, 1.25);
      const cv = ph.cv && ph.cv.width === Math.round(V.W * q) && ph.cv.height === Math.round(V.H * q) ? ph.cv : U.canvas(V.W * q, V.H * q);
      const pc = cv.getContext('2d');
      pc.setTransform(q, 0, 0, q, 0, 0);
      cam.size(V.W, V.H);
      renderWorld(pc, G.w0, G.SHOT.wide);
      ph.cv = cv; ph.dirty = false;
    }
    return ph.cv;
  }
  /* 角の写真の位置 */
  function cardRect() {
    const W = V.W, H = V.H, s = Math.min(W, H);
    const eve = G.phase === 'evening' ? 1 : 0;
    const big = 1 + 0.35 * eve;
    const w = s * 0.26 * big, h = w * H / W;
    const pulse = eve ? 1 + 0.035 * Math.sin(G.time * 4) : 1;
    return { x: 18 + w * 0.02, y: 18, w: w * pulse, h: h * pulse, rot: -3 * U.DEG };
  }
  function drawCard(c) {
    const ph = G.photo;
    if (!ph.taken) return;
    const pc = photoCanvas(); if (!pc) return;
    const W = V.W, H = V.H, r = cardRect();
    /* 撮った直後は全画面から角へ小さくなる */
    const k = U.easeInOut(ph.k);
    const cx = U.lerp(W / 2, r.x + r.w / 2, k), cy = U.lerp(H / 2, r.y + r.h / 2, k);
    const w = U.lerp(W * 0.92, r.w, k), h = U.lerp(H * 0.92, r.h, k);
    const a = 1 - G.cmp.a;
    if (a < 0.02) return;
    c.save();
    c.globalAlpha = a;
    c.translate(cx, cy); c.rotate(r.rot * k);
    const bw = Math.max(5, w * 0.045);
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(-w / 2 - bw + 4, -h / 2 - bw + 6, w + bw * 2, h + bw * 2.6);
    c.fillStyle = '#fbfaf6'; c.fillRect(-w / 2 - bw, -h / 2 - bw, w + bw * 2, h + bw * 2.6);
    c.drawImage(pc, -w / 2, -h / 2, w, h);
    c.restore();
  }
  /* 見比べ：左が はじめ、右が いま。境目がゆっくり行き来する */
  function drawCompare(c) {
    const cm = G.cmp;
    if (cm.a < 0.01) return;
    const pc = photoCanvas(); if (!pc) return;
    const W = V.W, H = V.H, x = cm.x * W;
    c.save();
    c.globalAlpha = cm.a;
    c.beginPath(); c.rect(0, 0, x, H); c.clip();
    c.drawImage(pc, 0, 0, W, H);
    c.restore();
    c.save(); c.globalAlpha = cm.a;
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.fillRect(x - 2, 0, 4, H);
    /* つまみ */
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath(); c.arc(x, H * 0.5, 24, 0, U.TAU); c.fill();
    c.fillStyle = 'rgba(60,70,90,0.85)';
    c.beginPath(); c.moveTo(x - 6, H * 0.5 - 9); c.lineTo(x - 16, H * 0.5); c.lineTo(x - 6, H * 0.5 + 9); c.fill();
    c.beginPath(); c.moveTo(x + 6, H * 0.5 - 9); c.lineTo(x + 16, H * 0.5); c.lineTo(x + 6, H * 0.5 + 9); c.fill();
    c.restore();
  }
  /* 途中で写真をのぞく */
  function drawPeek(c) {
    const p = G.photo.peek;
    if (p <= 0) return;
    const pc = photoCanvas(); if (!pc) return;
    const a = U.sat(p * 3) * U.sat((2.8 - (2.8 - p)) * 3);
    const W = V.W, H = V.H, w = W * 0.7, h = w * H / W;
    c.save(); c.globalAlpha = U.sat(Math.min(p * 3, 1));
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 0, W, H);
    c.translate(W / 2, H / 2); c.rotate(-2 * U.DEG);
    const bw = w * 0.03;
    c.fillStyle = '#fbfaf6'; c.fillRect(-w / 2 - bw, -h / 2 - bw, w + bw * 2, h + bw * 2.6);
    c.drawImage(pc, -w / 2, -h / 2, w, h);
    c.restore();
    void a;
  }
  /* もう一度ボタン */
  function replayRect() { const s = Math.min(V.W, V.H) * 0.1; return { x: V.W - s - 22, y: V.H - s - 22, s }; }
  function drawReplay(c) {
    const a = G.replay.a;
    if (a < 0.01) return;
    const r = replayRect(), cx = r.x + r.s / 2, cy = r.y + r.s / 2, R = r.s / 2;
    c.save(); c.globalAlpha = a;
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.fill();
    c.strokeStyle = 'rgba(50,90,150,0.95)'; c.lineWidth = R * 0.16; c.lineCap = 'round';
    c.beginPath(); c.arc(cx, cy, R * 0.5, -Math.PI * 0.35, Math.PI * 1.3); c.stroke();
    const ax = cx + Math.cos(-Math.PI * 0.35) * R * 0.5, ay = cy + Math.sin(-Math.PI * 0.35) * R * 0.5;
    c.fillStyle = 'rgba(50,90,150,0.95)';
    c.beginPath(); c.moveTo(ax + R * 0.22, ay - R * 0.02); c.lineTo(ax - R * 0.12, ay - R * 0.2); c.lineTo(ax - R * 0.02, ay + R * 0.2); c.fill();
    c.restore();
  }
  /* さわる場所の合図（輪と指） */
  function drawHint(c) {
    const st = G.hint;
    if (!st || G.phase !== 'manual') return;
    const s = G.w.site.find(st.src);
    if (!s || !s.vis) return;
    const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
    if (!cam.p(mx, s.y1 + 0.3, mz)) return;
    const x = cam.sx, y = cam.sy, t = G.time;
    const R = Math.max(26, Math.min(V.W, V.H) * 0.06);
    for (let i = 0; i < 2; i++) {
      const u = ((t * 0.9 + i * 0.5) % 1);
      c.strokeStyle = 'rgba(255,255,255,' + (0.85 * (1 - u)).toFixed(3) + ')';
      c.lineWidth = 4;
      c.beginPath(); c.ellipse(x, y, R * (0.6 + u * 0.9), R * (0.3 + u * 0.45), 0, 0, U.TAU); c.stroke();
    }
    /* 指 */
    const bob = Math.sin(t * 5) * 6;
    c.save(); c.translate(x + R * 0.5, y + R * 0.35 + bob); c.rotate(-0.5);
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.strokeStyle = 'rgba(60,60,70,0.6)'; c.lineWidth = 2;
    c.beginPath(); U.rrect(c, -R * 0.13, -R * 0.75, R * 0.26, R * 0.8, R * 0.13); c.fill(); c.stroke();
    c.beginPath(); U.rrect(c, -R * 0.34, -R * 0.15, R * 0.68, R * 0.6, R * 0.22); c.fill(); c.stroke();
    c.restore();
  }

  function render() {
    const dpr = V.dpr, W = V.W, H = V.H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cam.size(W, H);
    if (G.photo.taken && G.photo.dirty) photoCanvas();
    cam.size(W, H);
    renderWorld(ctx, G.w, G.rig);
    drawHint(ctx);
    drawCompare(ctx);
    drawCard(ctx);
    drawPeek(ctx);
    drawReplay(ctx);
    if (G.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (G.flash * 0.85).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    if (G.fade < 1) { ctx.fillStyle = 'rgba(250,250,250,' + (1 - G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  let downP = null, moved = 0;
  function hitCard(x, y) {
    if (!G.photo.taken || G.photo.k < 0.9 || G.cmp.a > 0.5) return false;
    const r = cardRect();
    return x > r.x - 14 && x < r.x + r.w + 14 && y > r.y - 14 && y < r.y + r.h * 1.15 + 14;
  }
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    A.unlock();
    const p = pos(e); downP = p; moved = 0;
    if (G.fadeOut) return;
    if (G.replay.a > 0.5) {
      const r = replayRect();
      if (Math.hypot(p.x - (r.x + r.s / 2), p.y - (r.y + r.s / 2)) < r.s * 0.75) { G.fadeOut = true; A.tap(); return; }
    }
    if (G.cmp.on) {
      /* 一度動かしたあとは、さわっただけで閉じる */
      if (G.cmp.held) { G.cmp.on = 0; G.cmp.held = false; return; }
      G.cmp.drag = true; G.cmp.auto = false; return;
    }
    if (G.photo.peek > 0) { G.photo.peek = 0; return; }
    if (hitCard(p.x, p.y)) {
      A.tap();
      if (G.phase === 'evening' || G.phase === 'finish') { G.cmp.on = 1; G.cmp.t = 0; G.cmp.auto = false; G.cmp.drag = false; G.cmp.shown = true; }
      else G.photo.peek = 2.8;
      return;
    }
    G.tap(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', (e) => {
    if (!downP) return;
    const p = pos(e);
    moved = Math.max(moved, Math.hypot(p.x - downP.x, p.y - downP.y));
    if (G.cmp.on && G.cmp.drag) G.cmp.x = U.clamp(p.x / V.W, 0.02, 0.98);
  });
  function up() {
    A.unlock();
    if (downP && G.cmp.on && G.cmp.drag) {
      G.cmp.drag = false;
      /* 動かさずにさわっただけなら閉じる */
      if (moved < 12 && !G.cmp.held) G.cmp.on = 0;
      else G.cmp.held = true;
    }
    downP = null;
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  document.addEventListener('touchend', () => A.unlock(), { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach((n) => document.addEventListener(n, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }));

  /* ---------- 画面サイズ ---------- */
  let resizeT = 0;
  g.addEventListener('resize', () => { resizeT = 0.25; });
  document.addEventListener('visibilitychange', () => { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  const ft = []; let lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    const a = ft.slice().sort((x, y) => x - y), n = a.length - 8;
    let avg = 0;
    for (let i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.4) { ceil = V.quality * 0.95; setQuality(V.quality * 0.8); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  let last = 0;
  BL.stats = { frames: 0, renderMs: 0, updMs: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) resize(); }
    const t0 = g.performance.now();
    const steps = speed > 1 ? Math.round(speed) : 1;
    for (let s = 0; s < steps; s++) G.update(dt);
    const t1 = g.performance.now();
    render();
    const t2 = g.performance.now();
    BL.stats.frames++; BL.stats.updMs += t1 - t0; BL.stats.renderMs += t2 - t1;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  BL.render = render;
  BL.step = function (sec, dt) { dt = dt || 1 / 60; for (let t = 0; t < sec; t += dt) G.update(dt); render(); };
})(window);
