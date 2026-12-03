/* 渦潮 — 起動・描画の順番・入力・メインループ・重いときの調整 */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, V = UZ.view, cam = UZ.cam, F = UZ.flow, Wt = UZ.water, G = UZ.game, S = UZ.scene;
  var canvas = document.getElementById('c');
  var params = (g.location && g.location.search) || '';
  function qp(name, def) { var m = new RegExp('[?&]' + name + '=([0-9.]+)').exec(params); return m ? parseFloat(m[1]) : def; }
  var speed = qp('speed', 1), ff = qp('t', 0), debug = /[?&]debug/.test(params);
  V.quality = qp('q', 1);

  V.init(canvas);
  var ctx = V.ctx;
  function rebuild() { S.build(); Wt.resize(); if (UZ.floaters) UZ.floaters.layout(); }
  rebuild();
  G.init();
  if (UZ.floaters) UZ.floaters.init();

  function update(dt) {
    G.update(dt);
    F.update(dt);
    Wt.update(dt);
    if (UZ.tracers) UZ.tracers.update(dt);
    if (UZ.floaters) UZ.floaters.update(dt);
    if (UZ.audio) UZ.audio.update(dt);
  }
  /* 確認用：はじめに t 秒ぶん進めておく */
  if (ff > 0) { var n = Math.round(ff * 30); for (var i = 0; i < n; i++) update(1 / 30); }

  var tmpP = {};
  function render() {
    var W = V.W, H = V.H, dpr = V.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.drawSky(ctx);
    var tw = g.performance.now();
    Wt.render();
    perf.w = perf.w * 0.9 + (g.performance.now() - tw) * 0.1;
    Wt.draw(ctx);
    if (UZ.tracers) UZ.tracers.drawDimples(ctx);
    S.drawFront(ctx);
    if (UZ.tracers) UZ.tracers.draw(ctx);
    drawRings();
    if (UZ.floaters) UZ.floaters.draw(ctx);
    drawTouch();
    if (debug) drawDebug();
  }

  function drawRings() {
    var R = G.rings; if (!R.length) return;
    ctx.lineWidth = 1.4;
    for (var i = 0; i < R.length; i++) {
      var r = R[i], u = r.t / r.L, p = cam.P(r.x, 0, r.z, tmpP);
      var sc = cam.scaleAt(r.x, r.z), sq = cam.squashAt(r.x, r.z);
      for (var k = 0; k < 2; k++) {
        var uu = u - k * 0.18; if (uu <= 0) continue;
        var rad = (0.4 + r.s * 2.6 * Math.sqrt(uu)) * sc, a = (1 - uu) * (k ? 0.16 : 0.32);
        if (a <= 0) continue;
        ctx.strokeStyle = 'rgba(235,248,250,' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(p.x, p.y, rad, rad * sq, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  /* ゆびのあと・合図の光 */
  var trail = [];
  function drawTouch() {
    var t = G.time, i;
    for (var id in G.strokes) { var st = G.strokes[id]; trail.push({ x: st.sx, y: st.sy, t: t }); }
    if (G.ghost && G.ghost.t <= G.ghost.L) { var gp = G.ghostPos(G.ghost.t / G.ghost.L); trail.push({ x: gp.x, y: gp.y, t: t, ghost: 1 }); }
    while (trail.length && t - trail[0].t > 0.6) trail.shift();
    if (trail.length > 90) trail.splice(0, trail.length - 90);
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < trail.length; i++) {
      var p = trail[i], a = 1 - (t - p.t) / 0.6, r = (p.ghost ? 18 : 14) * (0.5 + 0.5 * a);
      var gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, 'rgba(255,255,255,' + (0.28 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    if (G.ghost && G.ghost.t <= G.ghost.L) {
      var gq = G.ghostPos(G.ghost.t / G.ghost.L), pulse = 0.75 + 0.25 * Math.sin(t * 9);
      var g2 = ctx.createRadialGradient(gq.x, gq.y, 0, gq.x, gq.y, 34);
      g2.addColorStop(0, 'rgba(255,255,240,' + (0.75 * pulse).toFixed(3) + ')'); g2.addColorStop(0.35, 'rgba(255,250,220,0.35)'); g2.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(gq.x, gq.y, 34, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawDebug() {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(8, 8, 330, 92);
    ctx.fillStyle = '#fff'; ctx.font = '13px monospace';
    ctx.fillText('t=' + G.time.toFixed(1) + ' ' + G.phase + ' tc=' + G.tc.toFixed(1) + ' S=' + F.S.toFixed(2) + ' dir=' + F.dir, 16, 26);
    ctx.fillText('vort=' + F.vort.length + ' big=' + (F.big ? F.big.G.toFixed(0) + '/' + F.big.rc.toFixed(1) + ' D=' + (F.big.D || 0).toFixed(2) : '-') + ' E=' + G.energy.toFixed(1), 16, 44);
    ctx.fillText('ms upd=' + perf.u.toFixed(1) + ' wat=' + perf.w.toFixed(1) + ' all=' + perf.a.toFixed(1) + ' q=' + V.quality.toFixed(2) + ' s=' + Wt.s.toFixed(1), 16, 62);
    ctx.fillText('dpr=' + V.dpr.toFixed(2) + ' buf=' + Wt.Wb + 'x' + Wt.Hb, 16, 80);
  }
  var perf = { u: 0, w: 0, a: 0 };
  UZ.perf = perf;

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (UZ.audio) UZ.audio.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    var p = pos(e); G.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (!G.strokes[e.pointerId]) return;
    e.preventDefault();
    var p = pos(e); G.move(e.pointerId, p.x, p.y);
  }, { passive: false });
  function up(e) { if (UZ.audio) UZ.audio.unlock(); G.up(e.pointerId); }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  document.addEventListener('touchend', function () { if (UZ.audio) UZ.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (nm) { document.addEventListener(nm, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  document.addEventListener('visibilitychange', function () { if (UZ.audio) UZ.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは水面の画素を粗く、画面の解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = V.quality;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); rebuild(); }
  function adapt(ms, now) {
    if (document.hidden || qp('q', 0)) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3500 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 21 && V.quality > 0.5) { ceil = V.quality * 0.96; setQuality(Math.max(0.5, V.quality * 0.82)); }
    else if (avg < 15.5 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) { V.resize(); rebuild(); } }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) update(dt);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    perf.u = perf.u * 0.9 + (t1 - t0) * 0.1; perf.a = perf.a * 0.9 + (t2 - t0) * 0.1;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  UZ.render = render; UZ.update = update;
})(window);
