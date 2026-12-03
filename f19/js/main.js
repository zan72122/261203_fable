/* オーロラ — 起動・画面サイズ・入力・メインループ・重いときの画質調整 */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, V = AR.view, A = AR.aurora, FX = AR.fx, G = AR.game, L = AR.land, SK = AR.sky;
  var $ = function (id) { return document.getElementById(id); };
  var cSky = $('sky'), cAur = $('aur'), cLand = $('land'), cGlow = $('glow'), cFx = $('fx');
  var gx = cGlow.getContext('2d');
  var params = (g.location && g.location.search) || '';
  var num = function (k, d) { var m = new RegExp(k + '=(\\d+(\\.\\d+)?)').exec(params); return m ? parseFloat(m[1]) : d; };
  var speed = num('speed', 1), fixQ = /fixq/.test(params);

  /* 画質（オーロラ層の解像度：CSS px あたり） */
  var QL = [0.66, 0.56, 0.48, 0.4, 0.33], qi = Math.round(num('q', 1)), qCeil = qi;
  var dprS = 1, mask = null, kE = 0.3;

  function pixDpr(maxPix) {
    var w = V.W, h = V.H, d = Math.min(g.devicePixelRatio || 1, 2);
    return Math.max(0.75, Math.min(d, Math.sqrt(maxPix / (w * h))));
  }
  function sizeCanvas(c, d) { c.width = Math.round(V.W * d); c.height = Math.round(V.H * d); }

  function build() {
    var w = g.innerWidth || 1194, h = g.innerHeight || 834;
    V.layout(w, h);
    L.compute();
    dprS = pixDpr(4.3e6);
    sizeCanvas(cSky, dprS); sizeCanvas(cLand, dprS);
    SK.build(cSky, dprS);
    L.build(cLand, dprS);
    /* 雪に当たる光の層（低解像度） */
    cGlow.width = Math.max(8, Math.round(w * kE)); cGlow.height = Math.max(8, Math.round(h * kE));
    mask = U.makeCanvas(cGlow.width, cGlow.height);
    L.buildMask(mask, kE);
    glowBlank = false;
    A.resize(QL[qi]);
    A.maxQuads = [1700, 1500, 1300, 1100, 900][qi];
    FX.resize(Math.min(dprS, 2));
  }

  /* ---------- 雪に当たる光 ---------- */
  var glowBlank = false, tintAvg = { r: 0.4, g: 1, b: 0.6, a: 0 };
  function drawGlow() {
    var tn = A.tint(G.tintOut), n = tn.length, mx = 0, i;
    for (i = 0; i < n; i++) mx = Math.max(mx, tn[i].a);
    var ar = 0, ag = 0, ab = 0, aa = 0;
    for (i = 0; i < n; i++) { ar += tn[i].r * tn[i].a; ag += tn[i].g * tn[i].a; ab += tn[i].b * tn[i].a; aa += tn[i].a; }
    if (aa > 0) { var mm = Math.max(ar, ag, ab); tintAvg.r = ar / mm; tintAvg.g = ag / mm; tintAvg.b = ab / mm; }
    tintAvg.a = aa / n;
    var W = cGlow.width, H = cGlow.height;
    if (mx < 0.003) {
      if (!glowBlank) { gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, W, H); glowBlank = true; }
      return;
    }
    glowBlank = false;
    gx.setTransform(1, 0, 0, 1, 0, 0);
    gx.globalCompositeOperation = 'copy'; gx.globalAlpha = 1;
    gx.drawImage(mask, 0, 0);
    gx.globalCompositeOperation = 'source-in';
    var gr = gx.createLinearGradient(0, 0, W, 0);
    for (i = 0; i < n; i++) {
      var c = tn[i], a = 0.3 * (1 - Math.exp(-c.a / 2.5));
      var cr = Math.pow(c.r, 1.5), cg = Math.pow(c.g, 1.5), cb = Math.pow(c.b, 1.5), cm = Math.max(cr, cg, cb, 1e-6);
      gr.addColorStop(i / (n - 1), U.rgba(30 + 225 * cr / cm, 30 + 225 * cg / cm, 40 + 215 * cb / cm, a));
    }
    gx.fillStyle = gr; gx.fillRect(0, 0, W, H);
    gx.globalCompositeOperation = 'source-over';
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = cFx.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cFx.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AR.audio.unlock();
    try { cFx.setPointerCapture(e.pointerId); } catch (er) { /* なし */ }
    var p = pos(e); G.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  cFx.addEventListener('pointermove', function (e) {
    var p = pos(e);
    if (e.getCoalescedEvents) {
      var ev = e.getCoalescedEvents();
      for (var i = 0; i < ev.length; i++) { var q = pos(ev[i]); G.move(e.pointerId, q.x, q.y); }
      if (ev.length) return;
    }
    G.move(e.pointerId, p.x, p.y);
  });
  function up(e) { AR.audio.unlock(); G.up(e.pointerId); }
  cFx.addEventListener('pointerup', up); cFx.addEventListener('pointercancel', up);
  document.addEventListener('touchend', function () { AR.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  document.addEventListener('visibilitychange', function () { AR.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは画質を下げる（たまの長いフレームは除いて判断、下げたら手前までしか戻さない） ---------- */
  var ft = [], lastAdapt = 0;
  function setQ(i) {
    qi = i; lastAdapt = g.performance.now(); ft.length = 0;
    A.resize(QL[qi]); A.maxQuads = [1700, 1500, 1300, 1100, 900][qi]; A.minStep = 2.2 + 0.3 * qi;
  }
  function adapt(ms, now) {
    if (fixQ || document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    /* ふだんは 3 秒ごと。とても重いときは 1.5 秒で判断して2段下げる（爆発の瞬間に急に重くなるため） */
    if (ft.length < 40 || now - lastAdapt < 1500) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - Math.ceil(a.length / 15), avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 30 && qi < QL.length - 1) { var j = Math.min(QL.length - 1, qi + 2); qCeil = Math.max(j, qCeil); setQ(j); return; }
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    if (avg > 21 && qi < QL.length - 1) { qCeil = Math.max(qi + 1, qCeil); setQ(qi + 1); }
    else if (avg < 15 && qi > 0 && qi - 1 >= qCeil - 1 && G.time > 20) { setQ(qi - 1); qCeil = qi; }
    else lastAdapt = now;
  }

  /* ---------- ループ ---------- */
  var last = 0, perf = { js: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) build(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    var t0 = g.performance.now();
    for (var s = 0; s < steps; s++) G.update(dt);
    render();
    var t1 = g.performance.now();
    perf.js = perf.js * 0.95 + (t1 - t0) * 0.05; perf.n++;
    adapt(dt * 1000, now);
  }
  function render() {
    var p = g.performance, t0 = p.now();
    A.render(G.time, 0);
    var t1 = p.now();
    drawGlow();
    var t2 = p.now();
    FX.draw(G.time, tintAvg);
    var t3 = p.now();
    perf.aur = (perf.aur || 0) * 0.95 + (t1 - t0) * 0.05;
    perf.glow = (perf.glow || 0) * 0.95 + (t2 - t1) * 0.05;
    perf.fx = (perf.fx || 0) * 0.95 + (t3 - t2) * 0.05;
  }

  A.init(cAur);
  FX.init(cFx);
  build();
  /* テスト用：?t=秒 でその時刻まで早送り */
  var tStart = num('t', 0);
  if (tStart > 0) { var st = 1 / 30; while (G.time < tStart) G.update(st); }
  render();
  g.requestAnimationFrame(frame);
  AR.render = render; AR.perf = perf; AR.build = build;
  AR.setQ = setQ;
})(window);
