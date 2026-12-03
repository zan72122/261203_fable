/* ろくろ陶芸 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, PD = RK.potDraw, WH = RK.wheel, SP = RK.sponge, TAU = U.TAU, PI = Math.PI;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var G = RK.game;
  var params = (g.location && g.location.search) || '';
  var speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;

  RK.shelf.load(/clear=1/.test(params));
  RK.scene.build(RK.shelf.pots);
  G.init();

  var PT = { x: 0, y: 0, c: 0, r: 0, sn: 0 };

  function render() {
    var cam = V.cam, Gm = G.geo, clay = G.clay, ph = G.phase, t = G.time;
    RK.scene.draw(ctx);
    RK.scene.drawLight(ctx, t, G.lightShift, G.warm);
    /* 棚の器がひかる（置いたとき・さわったとき） */
    if (G.shelfFlash && G.shelfFlash.i >= 0) {
      var sl = RK.scene.slots[G.shelfFlash.i];
      if (sl) {
        var fa = Math.sin(U.sat(G.shelfFlash.t / 1.2) * PI), rr = RK.scene.ks * 9;
        var gg = ctx.createRadialGradient(sl.x, sl.y - rr * 0.5, 0, sl.x, sl.y - rr * 0.5, rr);
        gg.addColorStop(0, 'rgba(255,240,200,' + (0.35 * fa).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = gg; ctx.fillRect(sl.x - rr, sl.y - rr * 1.5, rr * 2, rr * 2);
      }
    }
    var showPot = Gm && ph !== 'lift';
    var dropping = ph === 'drop' && G.dropY > 0.5;
    WH.drawHead(ctx, cam, showPot && !dropping ? Gm.ro[0] : 0, clay ? clay.wet[0] : 0, clay ? clay.dry : 0);
    if (showPot) {
      var pc = cam;
      if (ph === 'drop') {
        pc = { cx: cam.cx, cy: cam.cy - G.dropY, k: cam.k, sinT: cam.sinT, cosT: cam.cosT };
        PD.drawContactShadow(ctx, cam, Gm, U.sat(1 - G.dropY / (V.H * 0.6)));
      } else PD.drawContactShadow(ctx, cam, Gm, 1);
      if (ph === 'cut' && G.wireZ < 0) RK.drawWire(ctx, cam, G.wireZ, 1);
      var glow = ph === 'formed' ? 26 * Math.sin(U.sat(G.t / 1.2) * PI) : 0;
      PD.drawPot(ctx, pc, Gm, { clay: clay, omega: WH.omega, glow: glow, cache: ph !== 'drop', maxStale: V.quality < 0.95 ? 1 : 0 });
      if (ph === 'cut' && G.wireZ >= 0) RK.drawWire(ctx, cam, G.wireZ, U.sat((19 - G.wireZ) / 3));
    }
    /* 指がふれている所：水のひかりとしぶき */
    for (var i = 0; i < G.contacts.length; i++) {
      var ct = G.contacts[i], rr2 = 0.9 * cam.k;
      var gl = ctx.createRadialGradient(ct.sx, ct.sy, 0, ct.sx, ct.sy, rr2);
      gl.addColorStop(0, 'rgba(255,252,240,' + (0.32 * ct.w * (ct.ghost ? (G.ghost ? G.ghost.a : 0) : 1)).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,252,240,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ct.sx, ct.sy, rr2, 0, TAU); ctx.fill();
    }
    WH.drawParts(ctx);
    /* お手本の指 */
    if (G.ghost && G.ghost.a > 0.02 && ph === 'shape') drawGhost(G.ghost);
    SP.draw(ctx);
    drawTool(cam, Gm, ph);
    /* 棚へ */
    if (ph === 'lift' && G.flight && G.flight.geo) PD.drawPot(ctx, G.flight.cam, G.flight.geo, { clay: clay, omega: 0 });
    drawSparks(cam, Gm);
    if (ph === 'ready' && G.t > 1.0 && Gm) drawTapHint(cam, Gm, G.t - 1.0);
  }

  function drawGhost(gh) {
    var a = gh.a, r = Math.max(14, Math.min(V.W, V.H) * 0.028);
    if (gh.trail) for (var i = 0; i < gh.trail.length; i++) {
      var tp = gh.trail[i], ta = (1 - tp.l / 0.5) * a * 0.25;
      ctx.fillStyle = 'rgba(255,255,255,' + ta.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(tp.x + r * 0.4, tp.y, r * 0.35 * (1 - tp.l), 0, TAU); ctx.fill();
    }
    var x = gh.sx + r * 0.45, y = gh.sy;
    var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,' + (0.55 * a).toFixed(3) + ')'); gr.addColorStop(0.7, 'rgba(255,255,255,' + (0.25 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, TAU); ctx.stroke();
  }

  function drawTool(cam, Gm, ph) {
    var tl = RK.tool; if (tl.vis < 0.01 || !Gm) return;
    var S = RK.scene, active = null, k;
    for (k in G.ptrs) { var p = G.ptrs[k]; if (p.dp && p.line && !p.dead) { active = p; break; } }
    var tipX, tipY, ang;
    if (active) {
      PD.surf(cam, Gm, active.dp.s, active.dp.u, PT);
      tipX = PT.x; tipY = PT.y;
      var dx = active.x - tipX, dy = active.y - tipY;
      ang = Math.hypot(dx, dy) > 40 ? Math.atan2(dy, dx) : (PT.sn >= 0 ? 0.55 : PI - 0.55);
      tl.vis = 1;
      RK.tool.draw(ctx, tipX, tipY, ang, 1);
      /* けずりくず */
      if (Math.random() < 0.3) WH.spray(tipX, tipY, (Math.random() - 0.5) * 40, -30, 1, 1, 0.9);
      return;
    }
    if (ph === 'decorate' && G.ghostDeco && !G.ghostDecoDone) {
      PD.surf(cam, Gm, G.ghostDeco.s, G.ghostDeco.th - WH.rot, PT);
      RK.tool.draw(ctx, PT.x, PT.y, 0.6, 0.6);
      return;
    }
    /* 台のふちに置いてある */
    var rest = S.toolRest;
    if (ph === 'decorate' && G.lineCount === 0 && G.idle > 1.2) {
      var pa = 0.5 + 0.5 * Math.sin(G.time * 4);
      var hr = Math.min(V.W, V.H) * 0.09;
      var gr = ctx.createRadialGradient(rest.x + hr * 0.5, rest.y, 0, rest.x + hr * 0.5, rest.y, hr);
      gr.addColorStop(0, 'rgba(255,250,220,' + (0.35 * pa * tl.vis).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(rest.x + hr * 0.5, rest.y, hr, 0, TAU); ctx.fill();
    }
    RK.tool.draw(ctx, rest.x, rest.y, -0.18, tl.vis);
  }

  function star(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
  }
  function drawSparks(cam, Gm) {
    if (!G.sparks.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < G.sparks.length; i++) {
      var s = G.sparks[i]; if (s.l < 0) continue;
      var q = s.l / s.L, a = Math.sin(q * PI), x, y, r;
      if (s.shelf !== undefined) {
        var sl = RK.scene.slots[s.shelf]; if (!sl) continue;
        var rr = RK.scene.ks * 7;
        x = sl.x + Math.cos(s.a) * rr * (0.6 + q * 0.6); y = sl.y - rr * 0.6 + Math.sin(s.a) * rr * 0.6 * (0.6 + q * 0.6); r = 6 * a;
      } else {
        if (!Gm) continue;
        var H = Gm.H, rS = PD.sampleN(Gm.ro, Gm.n, s.s);
        x = cam.cx + Math.cos(s.a) * (rS + 1 + q * 2) * cam.k; y = cam.cy - s.s * H * cam.k * cam.cosT - q * 20 + Math.sin(s.a) * 10; r = 8 * a;
      }
      ctx.fillStyle = 'rgba(255,246,210,' + (0.85 * a).toFixed(3) + ')';
      star(x, y, r);
    }
    ctx.restore();
  }

  /* さわってね：塊の上で輪がひろがる */
  function drawTapHint(cam, Gm, t) {
    var x = cam.cx, y = cam.cy - Gm.H * 0.55 * cam.k * cam.cosT, R = Math.max(28, Gm.topR * cam.k + 30);
    ctx.save();
    for (var i = 0; i < 2; i++) {
      var q = ((t * 0.7 + i * 0.5) % 1), a = (1 - q) * Math.min(1, t * 2);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * a).toFixed(3) + ')'; ctx.lineWidth = 3 * (1 - q) + 1;
      ctx.beginPath(); ctx.ellipse(x, y, R * (0.5 + q * 0.9), R * (0.5 + q * 0.9) * 0.75, 0, 0, TAU); ctx.stroke();
    }
    var pr = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.25 * pr).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, 12 + 4 * pr, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    RK.audio.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    var p = pos(e); G.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { var p = pos(e); G.move(e.pointerId, p.x, p.y); }, { passive: true });
  function up(e) { RK.audio.unlock(); G.up(e.pointerId); }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { RK.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() { V.resize(); RK.scene.build(RK.shelf.pots); }
  document.addEventListener('visibilitychange', function () { RK.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) {
    V.quality = q; lastAdapt = g.performance.now(); ft.length = 0;
    PD.bandPx = 2.3 / Math.pow(Math.min(1, q), 0.6);   /* 重いときは輪切りも少し粗く */
    doResize();
  }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  var last = 0, cost = [];
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) G.update(dt);
    render();
    cost.push(g.performance.now() - t0); if (cost.length > 240) cost.shift();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);

  /* 確認用 */
  RK.render = render;
  RK.cost = function () { var a = cost.slice().sort(function (x, y) { return x - y; }); return { n: a.length, med: a[a.length >> 1], p90: a[(a.length * 0.9) | 0], max: a[a.length - 1] }; };
})(window);
