// game.js — 画面の流れ (現場をえらぶ → 掘る → できた!)・入力・UI・ループ・性能の調整
(function () {
  'use strict';
  var G = window.G, V = G.view, T = G.T, M = G.M, Sc = G.Scene, FX = G.FX, I = G.Items, Op = G.Op, Au = G.Audio;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d', { alpha: false });
  var Q = location.search;
  if (/[?&]q=([\d.]+)/.test(Q)) G.forceDpr = parseFloat(RegExp.$1);
  var SHOWFPS = /[?&]fps/.test(Q);

  // ---- 保存 (見つけた宝物・できた回数)
  var KEY = 'f14-shovel-v1', save = { found: {}, done: {} };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && sv.found) save = sv; if (!save.done) save.done = {}; } catch (e) { }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } }
  G.save = save;

  var scene = 'menu', site = null, siteIdx = 0, round = null, fade = 0, fadeTo = null, time = 0;
  var afterSnaps = {};
  var menu = { cards: [], press: -1 };
  var ui = { home: null, star: null, shelf: null, next: null, hold: 0, holdOn: false, cmp: 0, cmpLive: null, foundGlow: {} };

  // ---------------------------------------------------------------- レイアウト
  function resize() {
    var W = window.innerWidth, H = window.innerHeight;
    G.layout(W, H);
    cv.width = V.WD; cv.height = V.HD;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (scene === 'play') rebuild();
    layoutUI();
  }
  function rebuild() {
    Sc.build(site);
    M.prepare(ctx, site);
    I.sprites = {}; I.sils = {};
  }
  function layoutUI() {
    var u = V.S * V.dpr;                       // 1m ぶんのデバイス px
    ui.home = { x: u * 0.75, y: u * 0.75, r: u * 0.48 };
    ui.star = { x: u * 2.05, y: u * 0.78, r: u * 0.62 };
    var sl = u * 1.0, n = 4;
    ui.shelf = { x: V.WD - u * 0.35 - sl * n, y: u * 0.22, s: sl, n: n };
    ui.next = { x: V.WD - u * 1.05, y: u * 2.05, r: u * 0.62 };
    var cw = Math.min(V.WD * 0.3, V.HD * 0.5), ch = cw * 0.78, gap = (V.WD - cw * 3) / 4;
    menu.cards = [0, 1, 2].map(function (k) { return { x: gap + k * (cw + gap), y: V.HD * 0.44 - ch / 2, w: cw, h: ch }; });
  }

  // ---------------------------------------------------------------- 回をはじめる
  function startRound(k) {
    siteIdx = k; site = G.SITES[k];
    var seed = (Math.random() * 1e9) | 0;
    T.init(site, seed);
    I.setup(site, seed, save.found);
    M.reset(site);
    Op.reset();
    FX.list.length = 0;
    rebuild();
    Au.site(site.id);
    round = { t: 0, done: false, doneT: 0, before: null, after: null, snapBefore: true, demo: false, clunkT: 0, found: 0 };
    ui.cmp = 0; ui.foundGlow = {};
    scene = 'play';
  }
  function toMenu() { scene = 'menu'; round = null; Au.site('menu'); }
  function go(fn) { if (fadeTo) return; fadeTo = fn; }

  // ---------------------------------------------------------------- 宝物
  function slotPos(id) {
    var k = site.items.indexOf(id), s = ui.shelf;
    return [s.x + s.s * (k + 0.5), s.y + s.s * 0.52];
  }
  function collect(it, wx, wy) {
    var sp = slotPos(it.id);
    I.launch(it, V.cxD + wx * V.P, V.gyD + wy * V.P, sp[0], sp[1], ui.shelf.s * 0.42 / (I.R * 2.4 * V.P) * 2);
    Au.found();
    for (var k = 0; k < 10; k++) FX.sparkle(wx + (Math.random() - 0.5) * 0.6, wy + (Math.random() - 0.5) * 0.4, I.GLOW[it.id], 0.13);
  }
  G.onItemDrop = function (it, x, y) { collect(it, x, y); };
  I.onArrive = function (it, x, y) {
    it.state = 'shelf';
    save.found[it.id] = true; persist();
    ui.foundGlow[it.id] = 2.5;
    round.found++;
    Au.arrive();
    for (var k = 0; k < 8; k++) FX.sparkle(x, y, '#fff3b0', 0.14, true);
  };

  // ---------------------------------------------------------------- 入力
  var pid = null;
  function evPos(e) { return [e.clientX, e.clientY]; }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    Au.unlock();
    if (pid !== null) return;
    pid = e.pointerId;
    try { cv.setPointerCapture(pid); } catch (er) { }
    var p = evPos(e), dx = p[0] * V.dpr, dy = p[1] * V.dpr;
    if (fadeTo) return;
    if (scene === 'menu') {
      menu.press = -1;
      menu.cards.forEach(function (c, k) { if (dx > c.x && dx < c.x + c.w && dy > c.y && dy < c.y + c.h * 1.35) menu.press = k; });
      return;
    }
    if (hit(ui.home, dx, dy, 1.3)) { ui.holdOn = true; ui.hold = 0; return; }
    if (hit(ui.star, dx, dy, 1.3)) { ui.cmp = 4.5; ui.cmpLive = snap(); Au.tap(true); return; }
    if (round.done && round.doneT > 2 && hit(ui.next, dx, dy, 1.3)) { Au.tap(true); go(toMenu); return; }
    var w = G.toWorld(p[0], p[1]);
    Op.down(w[0], w[1]);
  }, { passive: false });
  cv.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    if (scene !== 'play' || ui.holdOn) return;
    var p = evPos(e), w = G.toWorld(p[0], p[1]);
    Op.move(w[0], w[1]);
  }, { passive: false });
  function up(e) {
    if (e.pointerId !== pid) return;
    pid = null;
    if (scene === 'menu') {
      var p = evPos(e), dx = p[0] * V.dpr, dy = p[1] * V.dpr, k = menu.press;
      menu.press = -1;
      if (k >= 0) { var c = menu.cards[k]; if (dx > c.x && dx < c.x + c.w && dy > c.y && dy < c.y + c.h * 1.35) { Au.tap(true); go(function () { startRound(k); }); } }
      return;
    }
    if (ui.holdOn) { ui.holdOn = false; ui.hold = 0; return; }
    Op.up();
  }
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  function hit(b, x, y, k) { return b && Math.hypot(x - b.x, y - b.y) < b.r * (k || 1); }
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () { Au.suspend(document.hidden); });
  window.addEventListener('resize', function () { clearTimeout(resize.t); resize.t = setTimeout(resize, 120); });

  // ---------------------------------------------------------------- 写真 (くらべる用)
  function snap() {
    var P = V.P, x0 = Math.max(0, V.cxD - 9.8 * P), x1 = Math.min(V.WD, V.cxD + 9.8 * P);
    var y0 = Math.max(0, V.gyD - 4.6 * P), y1 = Math.min(V.HD, V.gyD + 4.4 * P);
    var w = 520, h = Math.round(w * (y1 - y0) / (x1 - x0));
    var c = G.mkCanvas(w, h), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
    // 上の端の空の色 (メニューのカードで上へつなげるため。雲をさけていちばん暗い色)
    try {
      var d = x.getImageData(0, 1, w, 1).data, best = 1e9;
      for (var i = 4; i < w; i += 37) { var l = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; if (l < best) { best = l; c.top = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; } }
    } catch (e) { c.top = null; }
    return c;
  }

  // ---------------------------------------------------------------- 更新
  var smokeT = 0, thudAcc = 0;
  function update(dt) {
    time += dt;
    if (fadeTo) { fade += dt * 3.2; if (fade >= 1) { fade = 1; var f = fadeTo; fadeTo = null; f(); } }
    else if (fade > 0) fade = Math.max(0, fade - dt * 2.6);
    if (scene !== 'play') { Au.update(dt, { idle: true }); return; }
    round.t += dt;
    // 最初の 1 杯はオペレーターがやってみせる
    if (!round.demo && round.t > 1.1) { round.demo = true; if (Op.mode === 'idle' && !Op.finger) Op.startScoop(Op.suggest(), 1.1); }
    if (ui.holdOn) { ui.hold += dt / 0.8; if (ui.hold >= 1) { ui.holdOn = false; go(toMenu); } }
    Op.hold();
    Op.update(dt);
    M.update(dt, I.list);
    // 宝物: バケットが地上に出たら棚へ
    if (M.item && !M.inSoil) {
      var bc = M.bucketCenter(), cs = Math.cos(M.q.th), wx = bc[0] * cs, wy = -bc[1];
      if (wy < T.surfAt(wx) - 0.9 || wy < -0.6) { collect(M.item, wx, wy); M.item = null; }
    }
    I.update(dt);
    FX.update(dt);
    T.relax();
    T.updateWater(dt);
    // 効果
    if (M.dug > 0) {
      var tp = M.tipWorld();
      if (Math.random() < 0.5) FX.crumb(tp[0] + (Math.random() - 0.5) * 0.4, tp[1] - 0.15, (Math.random() - 0.5) * 1.2, -0.6 - Math.random(), G.shade(M.col, 0.9 + Math.random() * 0.3));
      if (Math.random() < 0.06) FX.dust(tp[0], tp[1] - 0.2, G.css(G.mix(M.col, [230, 220, 200], 0.4)), false);
    }
    round.clunkT -= dt;
    if (M.rockHit > 0.02 && round.clunkT <= 0) {
      round.clunkT = 0.7; Au.clunk();
      var tp2 = M.tipWorld();
      for (var k = 0; k < 4; k++) FX.crumb(tp2[0], tp2[1] - 0.1, (Math.random() - 0.5) * 2, -1 - Math.random(), site.rock, 0.03);
    }
    smokeT -= dt;
    if (M.busy > 0.45 && smokeT <= 0) {
      smokeT = 0.25 + Math.random() * 0.3;
      var th = M.q.th; FX.smoke(-0.92 * Math.cos(th) + 0.86 * Math.sin(th), -2.72);
    }
    thudAcc += FX.landed;
    if (thudAcc > 0.06) { Au.thud(Math.min(1, thudAcc * 3)); thudAcc = 0; }
    Au.update(dt, { busy: M.busy, swing: M.swinging, dig: M.dug / Math.max(dt, 0.001), pour: M.pour + FX.flow() * 0.5 });
    // できた?
    if (!round.done && (round.chk = (round.chk || 0) + dt) > 0.25) {
      round.chk = 0;
      round.hole = T.holeArea();
      if (round.hole >= G.HOLE_GOAL) {
        round.done = true; round.doneT = 0; round.snapAfter = true;
        save.done[site.id] = (save.done[site.id] || 0) + 1; persist();
        Au.done();
        ui.cmp = 7;
        var hx = Op.suggest();
        for (var j = 0; j < 22; j++) FX.sparkle(hx + (Math.random() - 0.5) * 4, -0.5 - Math.random() * 2.5, j % 2 ? '#fff3a0' : '#ffffff', 0.16);
      }
    }
    if (round.done) round.doneT += dt;
    if (ui.cmp > 0) ui.cmp = Math.max(0, ui.cmp - dt);
    for (var id in ui.foundGlow) { ui.foundGlow[id] -= dt; if (ui.foundGlow[id] <= 0) delete ui.foundGlow[id]; }
  }

  // ---------------------------------------------------------------- 描画: あそぶ画面
  function drawPlay() {
    var r = T.takeDirty();
    if (r) Sc.render(r[0], r[1]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(Sc.bg, 0, 0);
    I.drawLive(ctx, time);
    M.draw(ctx, time);
    Sc.drawWater(ctx, time);
    FX.draw(ctx);
    if (round.snapBefore && round.t > 0.05) { round.snapBefore = false; round.before = snap(); }
    if (round.snapAfter && FX.list.length < 400) { round.snapAfter = false; round.after = snap(); afterSnaps[site.id] = round.after; }
    drawMarks();
    drawHUD();
    I.drawFly(ctx);
    drawCompare();
  }
  function drawMarks() {
    var P = V.P;
    // 予約された掘る場所
    Op.queue.forEach(function (q, k) {
      var X = V.cxD + q.x * P, Y = V.gyD + T.surfAt(q.x) * P;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 - k * 0.2) + ')'; ctx.lineWidth = P * 0.05;
      ctx.beginPath(); ctx.arc(X, Y, P * (0.32 + 0.04 * Math.sin(time * 6)), 0, G.TAU); ctx.stroke();
    });
    // 手のヒント
    if (Op.hint && !Op.finger) {
      var h = Op.hint, X2 = V.cxD + h.x * P, Y2 = V.gyD + T.surfAt(h.x) * P;
      var ph = (h.t % 1.6) / 1.6, press = ph < 0.25 ? ph / 0.25 : (ph < 0.45 ? 1 - (ph - 0.25) / 0.2 : 0);
      var a = Math.min(1, h.t * 2);
      if (ph > 0.2 && ph < 0.9) {
        var rr = (ph - 0.2) / 0.7;
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.8 * (1 - rr)).toFixed(3) + ')'; ctx.lineWidth = P * 0.06;
        ctx.beginPath(); ctx.arc(X2, Y2, P * (0.2 + rr * 0.7), 0, G.TAU); ctx.stroke();
      }
      hand(ctx, X2 + P * 0.12, Y2 + P * (0.1 - (1 - press) * 0.35), P * 0.75, a);
    }
  }
  // 指さす手 (やさしい白い手)
  function hand(c, x, y, s, a) {
    c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha = a;
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.beginPath(); c.ellipse(0.1, 0.75, 0.32, 0.1, 0, 0, G.TAU); c.fill();
    c.fillStyle = '#ffffff'; c.strokeStyle = '#5a4a3a'; c.lineWidth = 0.045; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-0.07, 0.0); c.lineTo(-0.07, 0.42);
    c.quadraticCurveTo(-0.22, 0.34, -0.3, 0.42); c.quadraticCurveTo(-0.33, 0.5, -0.24, 0.58);
    c.lineTo(-0.06, 0.86); c.lineTo(0.3, 0.86);
    c.quadraticCurveTo(0.4, 0.7, 0.4, 0.55); c.lineTo(0.4, 0.42);
    c.quadraticCurveTo(0.4, 0.33, 0.32, 0.33); c.quadraticCurveTo(0.27, 0.27, 0.2, 0.31);
    c.quadraticCurveTo(0.15, 0.24, 0.07, 0.29); c.lineTo(0.07, 0.0);
    c.quadraticCurveTo(0.0, -0.09, -0.07, 0.0); c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }
  function starPath(c, x, y, R, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath();
  }
  function roundBtn(c, b, col) {
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.arc(b.x, b.y + b.r * 0.1, b.r, 0, G.TAU); c.fill();
    var g = c.createLinearGradient(0, b.y - b.r, 0, b.y + b.r);
    g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, b.r, 0, G.TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = b.r * 0.1; c.stroke();
  }
  function drawHUD() {
    var c = ctx, u = V.S * V.dpr;
    // ホーム (長押しで戻る)
    var hb = ui.home;
    c.globalAlpha = 0.85;
    roundBtn(c, hb, ['#8fb7d8', '#5d88ad']);
    c.globalAlpha = 1;
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(hb.x - hb.r * 0.5, hb.y - hb.r * 0.02); c.lineTo(hb.x, hb.y - hb.r * 0.5); c.lineTo(hb.x + hb.r * 0.5, hb.y - hb.r * 0.02); c.closePath(); c.fill();
    c.fillRect(hb.x - hb.r * 0.34, hb.y - hb.r * 0.05, hb.r * 0.68, hb.r * 0.48);
    c.fillStyle = '#5d88ad'; c.fillRect(hb.x - hb.r * 0.1, hb.y + hb.r * 0.12, hb.r * 0.2, hb.r * 0.31);
    if (ui.holdOn) {
      c.strokeStyle = '#ffe14d'; c.lineWidth = hb.r * 0.22; c.lineCap = 'round';
      c.beginPath(); c.arc(hb.x, hb.y, hb.r * 1.18, -Math.PI / 2, -Math.PI / 2 + G.TAU * Math.min(1, ui.hold)); c.stroke();
    }
    // 穴の大きさの星
    var sb = ui.star, ratio = Math.min(1, (round.hole || 0) / G.HOLE_GOAL);
    var pop = round.done ? 1 + 0.12 * Math.max(0, Math.sin(Math.min(round.doneT, 1.2) * Math.PI / 1.2 * 3)) * Math.max(0, 1 - round.doneT / 1.2) : 1;
    var R = sb.r * pop;
    if (round.done) {
      var gg = c.createRadialGradient(sb.x, sb.y, R * 0.2, sb.x, sb.y, R * 1.8);
      gg.addColorStop(0, 'rgba(255,240,150,0.55)'); gg.addColorStop(1, 'rgba(255,240,150,0)');
      c.fillStyle = gg; c.beginPath(); c.arc(sb.x, sb.y, R * 1.8, 0, G.TAU); c.fill();
    }
    starPath(c, sb.x, sb.y + R * 0.06, R, R * 0.46); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fill();
    starPath(c, sb.x, sb.y, R, R * 0.46); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
    c.save(); starPath(c, sb.x, sb.y, R, R * 0.46); c.clip();
    var fy = sb.y + R - ratio * R * 1.95;
    var fg2 = c.createLinearGradient(0, sb.y - R, 0, sb.y + R);
    fg2.addColorStop(0, '#fff07a'); fg2.addColorStop(1, '#f2a900');
    c.fillStyle = fg2; c.fillRect(sb.x - R, fy, R * 2, sb.y + R - fy + 2);
    if (!round.done && ratio > 0) { c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(sb.x - R, fy, R * 2, Math.max(1.5, R * 0.05)); }
    c.restore();
    starPath(c, sb.x, sb.y, R, R * 0.46); c.strokeStyle = '#ffffff'; c.lineWidth = R * 0.1; c.lineJoin = 'round'; c.stroke();
    // 宝物の棚
    var s = ui.shelf, sl = s.s;
    c.fillStyle = 'rgba(0,0,0,0.2)'; rr(c, s.x - sl * 0.08, s.y + sl * 0.06, sl * (s.n + 0.16), sl * 1.0, sl * 0.18); c.fill();
    var wg = c.createLinearGradient(0, s.y, 0, s.y + sl);
    wg.addColorStop(0, '#d9a86a'); wg.addColorStop(1, '#a8743e');
    c.fillStyle = wg; rr(c, s.x - sl * 0.08, s.y, sl * (s.n + 0.16), sl * 0.98, sl * 0.18); c.fill();
    c.strokeStyle = 'rgba(255,240,210,0.6)'; c.lineWidth = sl * 0.04; c.stroke();
    site.items.forEach(function (id, k) {
      var cx = s.x + sl * (k + 0.5), cy = s.y + sl * 0.5;
      c.fillStyle = 'rgba(80,50,25,0.35)'; c.beginPath(); c.arc(cx, cy, sl * 0.4, 0, G.TAU); c.fill();
      var flying = I.fly.some(function (f) { return f.it.id === id; });
      var have = save.found[id] && !flying, sp = have ? I.sprite(id) : I.sil(id);
      var gl = ui.foundGlow[id] || 0;
      if (gl > 0) {
        c.fillStyle = 'rgba(255,245,180,' + Math.min(0.8, gl * 0.5) + ')';
        c.beginPath(); c.arc(cx, cy, sl * (0.46 + 0.05 * Math.sin(time * 8)), 0, G.TAU); c.fill();
      }
      var k2 = sl * 0.84 / sp.width;
      c.drawImage(sp, cx - sp.width * k2 / 2, cy - sp.height * k2 / 2, sp.width * k2, sp.height * k2);
    });
    // つぎへ
    if (round.done && round.doneT > 2) {
      var nb = ui.next, pul = 1 + 0.06 * Math.sin(time * 4);
      var b2 = { x: nb.x, y: nb.y, r: nb.r * pul };
      roundBtn(c, b2, ['#7fd36b', '#3e9a3a']);
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(b2.x - b2.r * 0.38, b2.y - b2.r * 0.16); c.lineTo(b2.x + b2.r * 0.05, b2.y - b2.r * 0.16); c.lineTo(b2.x + b2.r * 0.05, b2.y - b2.r * 0.42);
      c.lineTo(b2.x + b2.r * 0.5, b2.y); c.lineTo(b2.x + b2.r * 0.05, b2.y + b2.r * 0.42); c.lineTo(b2.x + b2.r * 0.05, b2.y + b2.r * 0.16); c.lineTo(b2.x - b2.r * 0.38, b2.y + b2.r * 0.16); c.closePath(); c.fill();
    }
    if (SHOWFPS) {
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(V.WD - u * 2.2, V.HD - u * 0.6, u * 2.1, u * 0.5);
      c.fillStyle = '#fff'; c.font = Math.round(u * 0.3) + 'px sans-serif';
      c.fillText(Math.round(1000 / perf.avg) + 'fps x' + V.dpr.toFixed(2) + ' ' + (round.hole || 0).toFixed(1), V.WD - u * 2.1, V.HD - u * 0.25);
    }
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  // まえ → いま の写真
  function drawCompare() {
    if (ui.cmp <= 0 || !round.before) return;
    var a = Math.min(1, ui.cmp * 2, (round.done ? 7 : 4.5) - ui.cmp < 0.3 ? ((round.done ? 7 : 4.5) - ui.cmp) / 0.3 : 1);
    var now = round.done && round.after ? round.after : ui.cmpLive;
    if (!now) return;
    var u = V.S * V.dpr, w = Math.min(V.WD * 0.34, u * 7.2), h = w * round.before.height / round.before.width;
    var gap = u * 1.1, x0 = V.WD / 2 - w - gap / 2, y0 = u * 1.75;
    ctx.globalAlpha = a;
    [round.before, now].forEach(function (img, k) {
      var x = x0 + k * (w + gap), tilt = k ? 0.035 : -0.035;
      ctx.save(); ctx.translate(x + w / 2, y0 + h / 2); ctx.rotate(tilt);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-w / 2 - u * 0.1, -h / 2 - u * 0.04, w + u * 0.28, h + u * 0.5);
      ctx.fillStyle = '#fffdf6'; ctx.fillRect(-w / 2 - u * 0.16, -h / 2 - u * 0.16, w + u * 0.32, h + u * 0.6);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      // 下の余白に小さなしるし: まえ=平らな線, いま=穴と山
      ctx.strokeStyle = '#8a7a66'; ctx.lineWidth = u * 0.07; ctx.lineCap = 'round';
      var by = h / 2 + u * 0.22;
      ctx.beginPath();
      if (!k) { ctx.moveTo(-u * 0.6, by); ctx.lineTo(u * 0.6, by); }
      else { ctx.moveTo(-u * 0.7, by); ctx.lineTo(-u * 0.45, by); ctx.quadraticCurveTo(-u * 0.25, by - u * 0.35, -u * 0.05, by); ctx.lineTo(u * 0.05, by); ctx.quadraticCurveTo(u * 0.3, by + u * 0.4, u * 0.55, by); ctx.lineTo(u * 0.7, by); }
      ctx.stroke();
      ctx.restore();
    });
    // 矢印
    var ax = V.WD / 2, ay = y0 + h / 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(ax - gap * 0.32, ay - u * 0.1); ctx.lineTo(ax + gap * 0.05, ay - u * 0.1); ctx.lineTo(ax + gap * 0.05, ay - u * 0.25);
    ctx.lineTo(ax + gap * 0.34, ay); ctx.lineTo(ax + gap * 0.05, ay + u * 0.25); ctx.lineTo(ax + gap * 0.05, ay + u * 0.1); ctx.lineTo(ax - gap * 0.32, ay + u * 0.1); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- 描画: 現場えらび
  var menuBg = null;
  function drawMenu() {
    var c = ctx, W = V.WD, H = V.HD, u = V.S * V.dpr;
    if (!menuBg || menuBg.width !== W || menuBg.height !== H) {
      menuBg = G.mkCanvas(W, H);
      var m = menuBg.getContext('2d');
      var g = m.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#5aa2e0'); g.addColorStop(0.62, '#bfe2f4'); g.addColorStop(0.63, '#9c7a52'); g.addColorStop(1, '#6e5236');
      m.fillStyle = g; m.fillRect(0, 0, W, H);
      var r = G.rng(4);
      for (var i = 0; i < 260; i++) { m.fillStyle = 'rgba(255,240,210,' + (0.05 + r() * 0.08) + ')'; m.beginPath(); m.arc(r() * W, H * (0.64 + r() * 0.36), u * (0.03 + r() * 0.08), 0, G.TAU); m.fill(); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(menuBg, 0, 0);
    menu.cards.forEach(function (cd, k) {
      var s2 = G.SITES[k], bob = Math.sin(time * 1.6 + k * 1.3) * u * 0.05, pr = menu.press === k ? 0.96 : 1;
      c.save();
      c.translate(cd.x + cd.w / 2, cd.y + cd.h / 2 + bob); c.scale(pr, pr); c.translate(-cd.w / 2, -cd.h / 2);
      c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, u * 0.08, u * 0.14, cd.w, cd.h, u * 0.35); c.fill();
      c.save(); rr(c, 0, 0, cd.w, cd.h, u * 0.35); c.clip();
      if (afterSnaps[s2.id]) {
        // 穴と山が両方見えるように横はぜんぶ入れ、上のあいたところは空でつなぐ
        var im = afterSnaps[s2.id], sc = cd.w / im.width, ih = im.height * sc, top = cd.h - ih;
        if (top > 0) {
          var tc = im.top ? G.css(im.top) : s2.sky[1], sg = c.createLinearGradient(0, 0, 0, top + 2);
          sg.addColorStop(0, s2.sky[0]); sg.addColorStop(1, tc);
          c.fillStyle = sg; c.fillRect(0, 0, cd.w, top + 2);
          c.drawImage(im, 0, top, cd.w, ih);
          if (im.top) {
            var fg = c.createLinearGradient(0, top, 0, top + ih * 0.16);
            fg.addColorStop(0, tc); fg.addColorStop(1, G.css(im.top, 0));
            c.fillStyle = fg; c.fillRect(0, top, cd.w, ih * 0.16);
          }
        } else {
          sc = Math.max(cd.w / im.width, cd.h / im.height);
          c.drawImage(im, (cd.w - im.width * sc) / 2, (cd.h - im.height * sc) / 2, im.width * sc, im.height * sc);
        }
      } else cardArt(c, s2, cd.w, cd.h, u);
      c.restore();
      rr(c, 0, 0, cd.w, cd.h, u * 0.35); c.strokeStyle = '#ffffff'; c.lineWidth = u * 0.12; c.stroke();
      // 宝物と星
      var n = s2.items.length, sl = Math.min(cd.w / (n + 0.4), u * 1.0), y = cd.h + u * 0.25;
      c.fillStyle = 'rgba(255,250,240,0.85)'; rr(c, cd.w / 2 - sl * n / 2 - u * 0.12, y - u * 0.06, sl * n + u * 0.24, sl + u * 0.12, u * 0.25); c.fill();
      s2.items.forEach(function (id, j) {
        var sp = save.found[id] ? I.sprite(id) : I.sil(id), kk = sl * 0.86 / sp.width;
        c.drawImage(sp, cd.w / 2 - sl * n / 2 + sl * (j + 0.5) - sp.width * kk / 2, y + sl / 2 - sp.height * kk / 2, sp.width * kk, sp.height * kk);
      });
      var dn = Math.min(5, save.done[s2.id] || 0);
      for (var j = 0; j < dn; j++) {
        var sx2 = cd.w - u * 0.45 - j * u * 0.5, sy2 = u * 0.45;
        starPath(c, sx2, sy2, u * 0.26, u * 0.12); c.fillStyle = '#ffd84a'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = u * 0.05; c.stroke();
      }
      c.restore();
    });
  }
  // カードの絵: 空・遠景・地面の断面
  function cardArt(c, s, w, h, u) {
    var gy = h * 0.55;
    var g = c.createLinearGradient(0, 0, 0, gy);
    g.addColorStop(0, s.sky[0]); g.addColorStop(1, s.sky[2]);
    c.fillStyle = g; c.fillRect(0, 0, w, gy);
    c.fillStyle = 'rgba(255,252,230,0.9)'; c.beginPath(); c.arc(w * s.sun[0], h * s.sun[1] * 1.3, u * 0.35, 0, G.TAU); c.fill();
    if (s.id === 'sand') {
      c.fillStyle = '#3e8fc4'; c.fillRect(0, gy - h * 0.12, w, h * 0.12);
      c.strokeStyle = '#ffffff'; c.lineWidth = u * 0.05; c.beginPath(); c.moveTo(0, gy - h * 0.02); c.lineTo(w, gy - h * 0.02); c.stroke();
    } else {
      c.fillStyle = s.id === 'meadow' ? '#7fae86' : '#b49084';
      c.beginPath(); c.moveTo(0, gy); c.quadraticCurveTo(w * 0.25, gy - h * 0.3, w * 0.55, gy - h * 0.12); c.quadraticCurveTo(w * 0.8, gy - h * 0.25, w, gy - h * 0.08); c.lineTo(w, gy); c.fill();
      var tc = s.id === 'meadow' ? ['#3f7d3a', '#4f9a45'] : ['#d4682a', '#e0a232', '#c2442c'];
      for (var i = 0; i < 7; i++) { c.fillStyle = tc[i % tc.length]; c.beginPath(); c.arc(w * (0.08 + i * 0.14), gy - h * (0.06 + (i % 3) * 0.03), u * 0.22, 0, G.TAU); c.fill(); }
    }
    c.fillStyle = G.css(s.plane[0]); c.fillRect(0, gy - h * 0.035, w, h * 0.04);
    var L = s.layers, y = gy, total = 5;
    L.forEach(function (ly, k) {
      var hh = (ly.d - (k ? L[k - 1].d : 0)) / total * (h - gy);
      c.fillStyle = G.css(ly.c); c.fillRect(0, y, w, hh + 1); y += hh;
    });
    c.fillStyle = G.css(s.rock); c.fillRect(0, y, w, h - y);
    // 小石
    var r = G.rng(s.id.length * 7);
    for (i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.08 + r() * 0.1) + ')'; c.beginPath(); c.ellipse(r() * w, gy + r() * (h - gy), u * 0.06, u * 0.04, 0, 0, G.TAU); c.fill(); }
    miniExc(c, w * 0.34, gy, u * 0.36, 1, time);
  }
  // 小さなショベルカーの絵 (メニュー用)
  function miniExc(c, x, y, s, dir, t) {
    c.save(); c.translate(x, y); c.scale(s * dir, s);
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(0, 0.05, 2.7, 0.18, 0, 0, G.TAU); c.fill();
    c.fillStyle = '#26262a'; rr(c, -2.25, -0.88, 4.5, 0.88, 0.42); c.fill();
    c.fillStyle = '#3a3a3e'; for (var i = 0; i < 7; i++) { c.beginPath(); c.arc(-1.32 + i * 0.44, -0.24, 0.12, 0, G.TAU); c.fill(); }
    c.fillStyle = '#4a4a4e'; c.beginPath(); c.arc(-1.85, -0.44, 0.24, 0, G.TAU); c.fill(); c.beginPath(); c.arc(1.84, -0.44, 0.22, 0, G.TAU); c.fill();
    c.fillStyle = '#333'; c.fillRect(-2.05, -1.25, 3.75, 0.25);
    c.fillStyle = '#f3b10b'; c.fillRect(-2.75, -2.2, 2.6, 1.0);
    c.fillStyle = '#3d3d40'; c.fillRect(-2.75, -1.45, 0.8, 0.3);
    c.fillStyle = '#f3b10b'; c.fillRect(-0.12, -3.0, 1.7, 1.8);
    c.fillStyle = '#2a3a44'; c.fillRect(0.0, -2.88, 1.45, 1.15);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.moveTo(0.1, -1.75); c.lineTo(0.45, -1.75); c.lineTo(0.2, -2.88); c.lineTo(0.0, -2.88); c.fill();
    var sw = Math.sin(t * 0.9) * 0.08;
    c.strokeStyle = '#e8a800'; c.lineCap = 'round'; c.lineJoin = 'round';
    c.lineWidth = 0.62; c.beginPath(); c.moveTo(0.4, -1.9); c.lineTo(3.0, -4.0 - sw * 4); c.lineTo(5.6, -2.9 - sw * 6); c.stroke();
    c.lineWidth = 0.4; c.beginPath(); c.moveTo(5.6, -2.9 - sw * 6); c.lineTo(6.1, -0.9 - sw * 6); c.stroke();
    c.fillStyle = '#d89a00';
    c.beginPath(); c.moveTo(6.0, -1.1 - sw * 6); c.quadraticCurveTo(7.0, -0.9 - sw * 6, 6.9, 0.0 - sw * 6); c.lineTo(5.9, -0.2 - sw * 6); c.closePath(); c.fill();
    c.restore();
  }

  // ---------------------------------------------------------------- ループ
  var perf = { avg: 16.7, n: 0, acc: 0, lowered: 0 };
  var last = performance.now();
  function frame(now) {
    var dtm = now - last; last = now;
    var dt = Math.min(0.05, Math.max(0.001, dtm / 1000));
    perf.avg += (dtm - perf.avg) * 0.05;
    update(dt);
    if (scene === 'play') drawPlay(); else drawMenu();
    if (fade > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(43,33,24,' + Math.min(1, fade) + ')'; ctx.fillRect(0, 0, V.WD, V.HD); }
    // 重いときは解像度を少し下げる (iPad で 60fps を保つため)
    if (scene === 'play' && !G.forceDpr) {
      perf.n++; perf.acc += dtm;
      if (perf.n >= 120) {
        var a = perf.acc / perf.n; perf.n = 0; perf.acc = 0;
        if (a > 21 && V.q > 0.62 && perf.lowered < 3) { perf.lowered++; V.q *= 0.86; resize(); }
      }
    }
    requestAnimationFrame(frame);
  }
  resize();
  G.debug = { startRound: startRound, toMenu: toMenu, round: function () { return round; }, scene: function () { return scene; }, save: save, perf: perf };
  requestAnimationFrame(frame);
})();
