/* 鍾乳洞 — 起動・描く順番・ランタン・入力・メインループ */
(function (g) {
  'use strict';
  var CV = g.CV, U = CV.U, V = CV.view, C = CV.cave, Lg = CV.light, Wt = CV.water, A = CV.audio, G = CV.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var qs = (g.location && g.location.search) || '';
  function qp(name) { var m = new RegExp('[?&]' + name + '=([\\d.]+)').exec(qs); return m ? parseFloat(m[1]) : null; }
  var SPEED = qp('speed') || 1;

  var vig = null, glow = null, sl = null;
  /* ---------- 洞窟を作る ---------- */
  function buildAll() {
    C.build(CV.forms.drawStatic, function () { CV.forms.placeStatic(G.sites); });
    Lg.buildStatic();
    Wt.buildMask();
    makeVignette();
  }
  buildAll();
  G.init();
  G.refreshForms(99);

  /* ---------- 光の輪・ランタンの絵 ---------- */
  function makeGlow() {
    var n = 128; glow = U.makeCanvas(n, n);
    var c = glow.getContext('2d'), gr = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.08, 'rgba(255,190,120,0.55)');
    gr.addColorStop(0.25, 'rgba(255,160,90,0.16)'); gr.addColorStop(0.55, 'rgba(255,140,70,0.04)'); gr.addColorStop(1, 'rgba(255,130,60,0)');
    c.fillStyle = gr; c.fillRect(0, 0, n, n);
  }
  makeGlow();
  function makeVignette() {
    var W = V.W, H = V.H;
    vig = ctx.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.35, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(0.6, 'rgba(0,0,0,0.18)'); vig.addColorStop(1, 'rgba(0,0,0,0.6)');
  }

  function drawLantern(c, la, refl) {
    var k = V.f / la.z, x = V.sx(la.x, la.z), y = V.sy(la.y, la.z);
    if (refl) { y = refl.sy; }
    var s = k * 0.0017;  /* mm → px（少し大きめのランタン） */
    var fl = la.flick;
    c.save();
    if (refl) { c.globalAlpha = refl.R; c.translate(x, y); c.scale(1, -1); c.translate(-x, -y); }
    /* 取っ手 */
    c.strokeStyle = '#1d150e'; c.lineWidth = Math.max(0.8, 4 * s);
    c.beginPath(); c.ellipse(x, y - 62 * s, 30 * s, 34 * s, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    /* ほや（ガラス）の中の光 */
    var gw = 34 * s, gh = 50 * s, gy = y - 6 * s;
    var gr = c.createRadialGradient(x, y, 0, x, gy, gh * 0.9);
    gr.addColorStop(0, 'rgba(255,246,220,1)'); gr.addColorStop(0.35, 'rgba(255,196,110,0.95)');
    gr.addColorStop(0.8, 'rgba(214,120,50,0.8)'); gr.addColorStop(1, 'rgba(150,80,30,0.7)');
    c.fillStyle = gr;
    c.beginPath(); c.ellipse(x, gy, gw, gh * 0.55, 0, 0, Math.PI * 2); c.fill();
    /* 炎 */
    var fh = 22 * s * (0.92 + 0.16 * (fl - 1) * 5), fw = 6.5 * s;
    c.fillStyle = 'rgba(255,255,240,0.95)';
    c.beginPath(); c.moveTo(x, y - fh); c.quadraticCurveTo(x + fw * 1.3, y - fh * 0.25, x, y + fw * 0.6); c.quadraticCurveTo(x - fw * 1.3, y - fh * 0.25, x, y - fh); c.fill();
    /* 金具：上のふた・下の台・まもりの線 */
    c.fillStyle = '#2a1d12';
    c.beginPath(); c.moveTo(x - 26 * s, y - 33 * s); c.lineTo(x + 26 * s, y - 33 * s); c.lineTo(x + 17 * s, y - 46 * s); c.lineTo(x - 17 * s, y - 46 * s); c.closePath(); c.fill();
    c.fillRect(x - 7 * s, y - 52 * s, 14 * s, 7 * s);
    c.fillStyle = '#251a10';
    c.beginPath(); c.ellipse(x, y + 26 * s, 30 * s, 9 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(x - 30 * s, y + 18 * s, 60 * s, 9 * s);
    c.fillStyle = 'rgba(255,170,90,0.55)';
    c.fillRect(x - 30 * s, y + 17 * s, 60 * s, Math.max(0.6, 2 * s));
    c.fillRect(x - 26 * s, y - 34 * s, 52 * s, Math.max(0.6, 1.6 * s));
    c.strokeStyle = 'rgba(40,26,14,0.85)'; c.lineWidth = Math.max(0.6, 2.4 * s);
    c.beginPath();
    c.moveTo(x - gw * 0.98, y - 30 * s); c.lineTo(x - gw * 0.98, y + 18 * s);
    c.moveTo(x + gw * 0.98, y - 30 * s); c.lineTo(x + gw * 0.98, y + 18 * s);
    c.moveTo(x - gw * 0.45, y - 32 * s); c.lineTo(x - gw * 0.45, y + 18 * s);
    c.moveTo(x + gw * 0.45, y - 32 * s); c.lineTo(x + gw * 0.45, y + 18 * s);
    c.stroke();
    c.restore();
    /* まわりの光のにじみ */
    c.save();
    c.globalCompositeOperation = 'lighter';
    var I = la.I * fl / 0.5;
    var R1 = Math.max(40, 0.7 * k) * (0.9 + 0.1 * I);
    c.globalAlpha = Math.min(1, 0.42 * I) * (refl ? refl.R * 0.8 : 1);
    c.drawImage(glow, x - R1, y - R1, R1 * 2, R1 * 2);
    var R2 = Math.max(14, 0.18 * k);
    c.globalAlpha = Math.min(1, 0.7 * I) * (refl ? refl.R : 1);
    c.drawImage(glow, x - R2, y - R2 * (refl ? 2.2 : 1), R2 * 2, R2 * 2 * (refl ? 2.2 : 1));
    c.restore();
  }

  function drawMotes(c) {
    var la = Lg.lantern;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < G.motes.length; i++) {
      var m = G.motes[i], x = la.x + m.x, y = la.y + m.y, z = la.z + m.z;
      if (z < 0.6) continue;
      var d2 = m.x * m.x + m.y * m.y + m.z * m.z;
      var b = la.I * la.flick / (d2 + 0.08) * 0.08;
      var tw = 0.6 + 0.4 * Math.sin(G.t * 1.3 + m.ph);
      var a = Math.min(0.8, b * tw);
      if (a < 0.03) continue;
      c.fillStyle = 'rgba(255,220,170,' + a.toFixed(3) + ')';
      var r = Math.max(0.5, 0.0016 * V.f / z);
      c.fillRect(V.sx(x, z) - r, V.sy(y, z) - r, r * 2, r * 2);
    }
    c.restore();
  }

  function drawHint(c, x, y, r, a, t) {
    if (a < 0.02) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 2; i++) {
      var ph = ((t * 0.7 + i * 0.5) % 1);
      var rr = r * (0.55 + ph * 0.9);
      c.strokeStyle = 'rgba(255,236,200,' + (a * 0.55 * (1 - ph)).toFixed(3) + ')';
      c.lineWidth = 2.2 + 2 * (1 - ph);
      c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
  /* 指をおいている間：時計のようにまわる光の点（速さが見える） */
  var holdAng = 0;
  function drawHold(c, dt) {
    var a = G.holdVis; if (a < 0.02) return;
    holdAng += dt * (0.6 + G.ff * 9);
    var x = G.touchX, y = G.touchY, R = 46 + 6 * G.ff;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 12; i++) {
      var an = holdAng + i * Math.PI / 6;
      var tail = (i % 12) / 12;
      c.fillStyle = 'rgba(255,226,170,' + (a * (0.12 + 0.4 * (1 - tail)) * (0.4 + 0.6 * G.ff)).toFixed(3) + ')';
      c.beginPath(); c.arc(x + Math.cos(an) * R, y + Math.sin(an) * R, 2.6 + 1.6 * (1 - tail), 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  function drawSparks(c) {
    if (!G.sparks.length && !G.meetFlash) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    var mf = G.meetFlash;
    if (mf) {
      var at = G.t - mf.t;
      if (at > 3) G.meetFlash = null;
      else {
        var a = Math.exp(-at * 1.4) * Math.min(1, at * 8);
        var R = mf.r * (1 + at * 1.5);
        c.globalAlpha = a * 0.9;
        c.drawImage(glow, mf.x - R * 2, mf.y - R * 2, R * 4, R * 4);
        c.globalAlpha = 1;
      }
    }
    for (var i = 0; i < G.sparks.length; i++) {
      var s = G.sparks[i], al = Math.min(1, s.life / 0.6) * Math.min(1, (s.L - s.life) * 6);
      c.fillStyle = 'rgba(255,236,190,' + (al * 0.9).toFixed(3) + ')';
      c.beginPath(); c.arc(s.x, s.y, s.r * (0.6 + 0.4 * Math.sin(G.t * 9 + i)), 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  /* ---------- 描く ---------- */
  var tm = { light: 0, refl: 0, total: 0, forms: 0 };
  function render(dt) {
    var t0 = U.now();
    var W = V.W, H = V.H;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(C.bg, 0, 0, W, H);
    Lg.compute();
    Lg.apply(ctx);
    /* 育つ石は形にそった光で（光の格子のギザギザが出ないように） */
    var t2 = U.now();
    for (var i = 0; i < G.dyn.length; i++) { var fo = G.dyn[i]; if (fo.lit) { Lg.formFrame(fo.lit); fo.drawLit(ctx); } }
    tm.light = Lg.stat.ms + (U.now() - t2);
    Lg.drawSheen(ctx, sheenList());
    Lg.drawGlints(ctx, G.dynGlints(), G.t);
    /* 先にふくらむしずく */
    for (i = 0; i < G.sites.length; i++) {
      var s = G.sites[i];
      if (s.met) continue;
      Wt.drawTip(ctx, s.X, s.tite.tipY(), s.Z, s.frac, G.ff);
    }
    for (i = 0; i < G.drippers.length; i++) { var dp = G.drippers[i]; Wt.drawTip(ctx, dp.f.X, dp.f.tipY(), dp.f.Z, dp.frac, 0); }
    /* 池に映る（ここまでの景色を上下さかさに） */
    Wt.reflect(ctx, canvas, G.dyn);
    tm.refl = Wt.stat.refl;
    var la = Lg.lantern, m = Wt.mirror(la.x, la.y, la.z);
    if (m) drawLantern(ctx, la, m);
    Wt.drawPool(ctx);
    Wt.drawDropReflections(ctx);
    Wt.draw(ctx);
    drawMotes(ctx);
    drawLantern(ctx, la, null);
    drawSparks(ctx);
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    drawHint(ctx, G.hint.x, G.hint.y, G.hint.r, G.hint.a, G.t);
    drawHold(ctx, dt);
    if (G.fade < 1) { ctx.fillStyle = 'rgba(0,0,0,' + (1 - U.smooth(G.fade)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    tm.total = U.now() - t0;
  }
  function sheenList() {
    if (!sl) {
      sl = CV.forms.statics.filter(function (f) { return f.R * V.f / f.Z > 2.2; });
    }
    return sl.concat(G.dyn);
  }

  /* ---------- 入力 ---------- */
  var downs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    A.unlock();
    var p = pos(e); downs[e.pointerId] = p;
    G.press(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (!downs[e.pointerId]) return;
    var p = pos(e); downs[e.pointerId] = p;
    G.move(p.x, p.y);
  });
  function up(e) {
    A.unlock();
    delete downs[e.pointerId];
    if (!Object.keys(downs).length) G.release();
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.35; });
  function doResize() {
    V.resize(); sl = null;
    buildAll();
    G.initSites();
    G.pickDrippers();
    G.refreshForms(99);
  }
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, ceil = V.quality;
  function setQuality(q) {
    V.quality = q; lastAdapt = U.now(); ft.length = 0;
    V.resize(); sl = null;
    C.recompose(CV.forms.drawStatic);
    Wt.buildMask(); makeVignette();
    for (var i = 0; i < G.dyn.length; i++) G.dyn[i].needs = true;
    G.refreshForms(99);
  }
  function adapt(ms, now) {
    if (document.hidden || qp('q')) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.4 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  /* ---------- 確かめ用（?t=秒 で先へ進める、?hold=1 で指をおき続ける） ---------- */
  if (qp('hold')) G.autoHold = true;
  var jump = qp('t');
  if (jump) {
    var steps = Math.round(jump * 30);
    for (var j = 0; j < steps; j++) { G.update(1 / 30); if (j % 8 === 0) G.refreshForms(1); }
    G.refreshForms(99);
  }

  var last = 0, frames = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    for (var s = 0; s < SPEED; s++) G.update(dt);
    var t1 = U.now();
    G.refreshForms(1);
    tm.forms = U.now() - t1;
    render(dt);
    frames++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);

  g.F23 = {
    G: G, V: V, C: C, L: Lg, W: Wt,
    stat: function () {
      return {
        t: +G.t.toFixed(2), phase: G.phase, speed: +G.speed.toFixed(1), meets: G.meets,
        p: G.sites.map(function (s) { return +s.p.toFixed(3); }),
        light: +tm.light.toFixed(2), refl: +tm.refl.toFixed(2), forms: +tm.forms.toFixed(2), total: +tm.total.toFixed(2),
        glints: Lg.stat.glints, q: V.quality, dpr: V.dpr, frames: frames, timing: C.timing
      };
    },
    render: render
  };
})(window);
