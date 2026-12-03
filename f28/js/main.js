/* 砂丘 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U, R = SD.render, S = SD.sky, T = SD.terrain, Rp = SD.rip;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var qs = (g.location && g.location.search) || '';
  function qp(name, def) { var m = new RegExp('[?&]' + name + '=(-?[\\d.]+)').exec(qs); return m ? parseFloat(m[1]) : def; }
  var cfg = SD.cfg = {
    alpha: qp('alpha', undefined), camd: qp('camd', undefined), h0: qp('h0', undefined), h1: qp('h1', undefined), vi: qp('vi', undefined),
    e: qp('e', undefined), saz: qp('saz', undefined), yaw: qp('yaw', undefined), hor: qp('hor', 0.40), fov: qp('fov', 34),
    q: qp('q', 0), camH: qp('camh', 1.6), seed: qp('seed', 3), speed: qp('speed', 1), t: qp('t', 0), auto: qp('auto', 0),
    stat: qp('stat', 0), mode: qp('mode', 2)
  };
  var V = SD.view = { W: 0, H: 0, dpr: 1, q: 0.5, sx: 1, portrait: false };
  T.init(cfg.seed, cfg);
  Rp.init();
  S.buildStars();
  var G = SD.game;
  G.init(cfg);
  SD.particles.init();

  /* 内部解像度：画面の画素数で決める（重いときは下げる） */
  function pickQ(w, h) {
    if (cfg.q) return cfg.q;
    var target = 250000;                         /* 地形の画素数のめやす */
    return U.clamp(Math.sqrt(target / (w * h)), 0.3, 0.75);
  }
  function layout() {
    var w = g.innerWidth || 1194, h = g.innerHeight || 834;
    var dpr = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(3.2e6 / (w * h)); dpr = Math.max(0.75, Math.min(dpr, lim));
    V.W = w; V.H = h; V.dpr = dpr; V.portrait = h > w * 1.05;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  function setupRender() {
    var w = V.W, h = V.H;
    var Wi = Math.max(160, Math.round(w * V.q)), Hi = Math.max(120, Math.round(h * V.q));
    V.sx = w / Wi;
    /* 縦向きは少し右を向いて、太陽が画面に入るように */
    var yaw = cfg.yaw !== undefined ? cfg.yaw : (V.portrait ? -6 : 2);
    R.setup(Wi, Hi, { halfFov: cfg.fov * U.DEG, horizon: V.portrait ? 0.43 : cfg.hor, yaw: yaw * U.DEG });
    R.setCam(cfg.camH);
    lightUp(true);
    var t0 = g.performance.now();
    R.geomAll();               /* 影の表を作る範囲（列ごとの一番奥）を知るため、先に一度 */
    R.sgAll();
    R.geomAll(); R.fullLight = 2;
    SD.stats.Wi = Wi; SD.stats.Hi = Hi;
    SD.stats.setup = g.performance.now() - t0;
    S.build(V); skyT = 0;
  }
  SD.stats = { Wi: 0, Hi: 0 };

  var skyT = 0, lastMig = 0;
  function lightUp(force) {
    S.dust = G.dust;
    S.setSun(G.sunE, G.sunAz);
    R.setLight(S, (1 / 2400) * (1 + G.dust * 3.5));
  }

  /* ---------- 描画 ---------- */
  function render(dt) {
    var W = V.W, H = V.H, dpr = V.dpr;
    lightUp();
    /* 砂丘が動いたら形を少しずつ作りなおす */
    var t0 = g.performance.now();
    if (Math.abs(T.mig - lastMig) > 1e-4) {
      lastMig = T.mig;
      R.geomStep(2.2);
      R.sgStep(1.2);
    }
    var t1 = g.performance.now();
    R.lightPhase = (R.lightPhase + 1) & 1;
    if (R.fullLight > 0) { R.fullLight--; R.lightPass(0, 1); }
    else R.lightPass(R.lightPhase, 2);
    var t2 = g.performance.now();
    Rp.compose(R);
    var t3 = g.performance.now();
    R.edgePass();
    R.flush();
    var t4 = g.performance.now();
    skyT -= dt;
    if (skyT <= 0) { S.build(V); skyT = 0.2; }
    var st = SD.stats; st.geo = st.geo * 0.95 + (t1 - t0) * 0.05; st.light = st.light * 0.95 + (t2 - t1) * 0.05;
    st.comp = st.comp * 0.95 + (t3 - t2) * 0.05; st.flush = st.flush * 0.95 + (t4 - t3) * 0.05;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(S.canvas, 0, 0, W, H);
    drawStars(W, H);
    drawSun(W, H);
    ctx.drawImage(R.canvas, 0, 0, W, H);
    SD.particles.draw(ctx, V);
    G.drawUI(ctx, V);
    var t5 = g.performance.now();
    st.draw = st.draw * 0.95 + (t5 - t4) * 0.05;
  }
  SD.stats.geo = SD.stats.light = SD.stats.comp = SD.stats.flush = SD.stats.draw = 0;

  function sunScreen() {
    var th = U.wrap(S.az - R.yaw);
    if (Math.abs(th) > 1.3) return null;
    var k = V.sx;
    return { x: (R.Wi * 0.5 + R.F * Math.tan(th)) * k, y: (R.hy - R.F * Math.tan(S.e * U.DEG) / Math.cos(th)) * k, th: th };
  }
  SD.sunScreen = sunScreen;
  function drawSun(W, H) {
    var p = sunScreen();
    if (!p || S.e < -1.2) return;
    var k = V.sx, r = Math.max(4, R.F * k * 0.0095 * 0.75);
    var sun = S.sun, e = S.e;
    /* 地平線ちかくは赤く、少しつぶれて見える */
    /* 高いうちはほぼ白、低くなると橙→赤（いつも空よりは明るい） */
    var mx = Math.max(sun[0], 1e-4), gg = Math.pow(sun[1] / mx, 0.6), bb = Math.pow(sun[2] / mx, 0.6);
    var wht = U.sstep(4, 12, e);
    var cr = 255, cg = Math.round(255 * U.lerp(0.25 + 0.75 * gg, 0.985, wht)), cb = Math.round(255 * U.lerp(0.1 + 0.6 * bb, 0.93, wht));
    var glowA = U.sstep(-1, 3, e);
    ctx.globalCompositeOperation = 'lighter';
    var R1 = r * 9;
    var gr = ctx.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, R1);
    gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (0.55 * glowA).toFixed(3) + ')');
    gr.addColorStop(0.25, 'rgba(' + cr + ',' + Math.round(cg * 0.8) + ',' + Math.round(cb * 0.6) + ',' + (0.14 * glowA).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
    ctx.fillStyle = gr; ctx.fillRect(p.x - R1, p.y - R1, R1 * 2, R1 * 2);
    ctx.globalCompositeOperation = 'source-over';
    var flat = 1 - 0.22 * U.sstep(3, 0, e);
    ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * flat, 0, 0, U.TAU); ctx.fill();
  }
  function drawStars(W, H) {
    var a = U.sstep(-4, -8, S.e);
    if (a <= 0.01) return;
    var st = S.stars, t = G.time;
    for (var i = 0; i < st.length; i++) {
      var s = st[i], al = a * (0.25 + 0.75 * s.m) * (0.8 + 0.2 * Math.sin(t * 2 + s.tw));
      ctx.fillStyle = 'rgba(255,250,240,' + al.toFixed(3) + ')';
      var rr = 0.6 + s.m * 1.1;
      ctx.fillRect(s.x * W - rr * 0.5, s.y * H * (R.hy / R.Hi) * 1.4 - rr * 0.5, rr, rr);
    }
  }

  /* ---------- 入力 ---------- */
  var ptrs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: g.performance.now() / 1000 }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    SD.audio.unlock();
    var p = pos(e); ptrs[e.pointerId] = { x: p.x, y: p.y, t: p.t, x0: p.x, y0: p.y, t0: p.t, moved: 0 };
    G.down(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    var P = ptrs[e.pointerId];
    if (!P) return;
    var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (!list.length) list = [e];
    for (var i = 0; i < list.length; i++) {
      var r = canvas.getBoundingClientRect(), x = list[i].clientX - r.left, y = list[i].clientY - r.top, t = g.performance.now() / 1000;
      var dx = x - P.x, dy = y - P.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 3) continue;
      P.moved += d;
      G.swipe(P.x, P.y, x, y, Math.max(0.008, t - P.t));
      P.x = x; P.y = y; P.t = t;
    }
  });
  function up(e) {
    SD.audio.unlock();
    var P = ptrs[e.pointerId];
    if (P) { if (P.moved < 12) G.tap(P.x0, P.y0); delete ptrs[e.pointerId]; }
  }
  document.addEventListener('touchend', function () { SD.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  document.addEventListener('visibilitychange', function () { SD.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは内部解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, drops = 0;
  function adapt(ms, now) {
    if (document.hidden || cfg.q) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    /* 2.5秒ごと、24フレーム以上たまったら判断（遅い端末でも早く下げられるように） */
    if (now - lastAdapt < 2500 || ft.length < 24) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = Math.ceil(a.length * 0.9), avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    lastAdapt = now;
    if (avg > 21 && V.q > 0.3 && drops < 3) {
      drops++; V.q = Math.max(0.3, V.q * 0.84); ft.length = 0;
      setupRender();
    }
  }

  layout(); V.q = pickQ(V.W, V.H); setupRender();
  SD.stats.Wi = R.Wi; SD.stats.Hi = R.Hi;
  /* 時間を進めた状態から始める（確認用） */
  if (cfg.t > 0) { var tt = 0; while (tt < cfg.t) { G.update(1 / 30); SD.particles.update(1 / 30); Rp.update(1 / 30); tt += 1 / 30; } R.geomAll(); R.sgAll(); R.geomAll(); lastMig = T.mig; }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) { layout(); V.q = Math.min(V.q, pickQ(V.W, V.H)); setupRender(); SD.stats.Wi = R.Wi; SD.stats.Hi = R.Hi; } }
    var steps = cfg.speed > 1 ? Math.round(cfg.speed) : 1;
    for (var s = 0; s < steps; s++) { G.update(dt); Rp.update(dt); SD.particles.update(dt); }
    SD.audio.update(dt);
    render(dt);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  SD.renderNow = function () { render(0.016); };
  /* 確認用：時間を一気に進める */
  SD.advance = function (sec) {
    var tt = 0, h = 1 / 30;
    while (tt < sec) { G.update(h); Rp.update(h); SD.particles.update(h); tt += h; }
    lightUp(); R.geomAll(); R.sgAll(); R.geomAll(); lastMig = T.mig; R.fullLight = 2;
    return { t: G.time, e: G.sunE, wind: Rp.baseS, mig: T.mig, turned: G.turned, tTurn: G.tTurn };
  };
  SD.ctx = ctx;
})(window);
