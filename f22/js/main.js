/* 間欠泉 — 起動・描画の順番・入力・メインループ・重さの自動調整 */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U, V = GY.view, LD = GY.land, P = GY.pool, S = GY.steam, J = GY.jet, G = GY.geyser, A = GY.audio;
  var canvas = document.getElementById('c');
  var qs = (g.location && g.location.search) || '';
  var showFps = /fps/.test(qs);
  var speed = /speed=(\d+(\.\d+)?)/.exec(qs); speed = speed ? parseFloat(speed[1]) : 1;

  V.init(canvas);
  LD.build();
  P.init(); S.init(); S.resize(); J.init(); J.resize();

  /* ---------- さわった所の輪 ---------- */
  var taps = [];
  function addTap(x, y) {
    var t = { x: x, y: y, t: 0, gz: 0, gx: 0, ground: y > V.cy + 6 };
    if (t.ground) { var gp = V.ground(x, y); t.gx = gp.x; t.gz = gp.z; }
    taps.push(t);
    if (taps.length > 12) taps.shift();
  }
  function ring(ctx, x, y, z, r, a, lw) {
    if (z > 0) {
      var rx = V.f * r / z, ry = rx * V.E / z;
      ctx.beginPath(); ctx.ellipse(x, y, rx, Math.max(2, ry), 0, 0, U.TAU);
    } else {
      ctx.beginPath(); ctx.arc(x, y, r * 40, 0, U.TAU);
    }
    ctx.strokeStyle = U.rgba(255, 255, 250, a); ctx.lineWidth = lw; ctx.stroke();
  }
  function drawTaps(ctx, dt) {
    for (var i = taps.length - 1; i >= 0; i--) {
      var t = taps[i];
      t.t += dt;
      if (t.t > 0.9) { taps.splice(i, 1); continue; }
      var k = t.t / 0.9, z = t.ground ? t.gz : 0;
      var sx = t.ground ? V.sx(t.gx, t.gz) : t.x, sy = t.ground ? V.sy(0, t.gz) : t.y;
      /* 押した所から地面に広がる輪（地下へ力が伝わる） */
      if (t.ground && k < 0.35) {
        var rx = V.f * 0.3 / z, ry = rx * V.E / z, gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, rx);
        gr.addColorStop(0, U.rgba(255, 255, 245, 0.3 * (1 - k / 0.35))); gr.addColorStop(1, 'rgba(255,255,245,0)');
        ctx.save(); ctx.translate(sx, sy); ctx.scale(1, Math.max(0.15, ry / rx)); ctx.translate(-sx, -sy);
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, rx, 0, U.TAU); ctx.fill(); ctx.restore();
      }
      ring(ctx, sx, sy, z, 0.2 + U.easeOut(k) * 1.6, 0.5 * (1 - k) * (1 - k), 2.5);
      if (k > 0.18) ring(ctx, sx, sy, z, 0.15 + U.easeOut((k - 0.18) / 0.82) * 1.0, 0.3 * (1 - k), 1.5);
    }
  }
  /* ---------- 「ここを押してね」の合図（文字なし） ---------- */
  var hintA = 0;
  function drawHint(ctx, dt) {
    var want = G.phase === 'rest' && G.idle > (G.cycle === 0 ? 3.5 : 9) && G.p < 0.93;
    hintA = U.approach(hintA, want ? 1 : 0, want ? 1.5 : 6, dt);
    if (hintA < 0.02) return;
    var z = V.portrait ? 6.6 : 6.0, gx = V.vx - 0.8, sx = V.sx(gx, z), sy = V.sy(0, z);
    var per = 1.7, k = (G.t % per) / per;
    /* 指先（白い丸）が下りてきて、地面を押す */
    var down = U.smooth(k / 0.3), lift = U.smooth((k - 0.7) / 0.3);
    var fy = sy - 56 * (1 - down) - 56 * lift, fr = 23 * (1 - 0.12 * down * (1 - lift));
    ctx.fillStyle = U.rgba(255, 255, 255, 0.6 * hintA * (1 - lift));
    ctx.beginPath(); ctx.ellipse(sx, fy, fr, fr * (1 - 0.2 * down * (1 - lift)), 0, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = U.rgba(255, 255, 255, 0.85 * hintA * (1 - lift)); ctx.lineWidth = 3; ctx.stroke();
    if (k > 0.28) {
      var kk = (k - 0.28) / 0.72;
      ring(ctx, sx, sy, z, 0.2 + U.easeOut(kk) * 1.5, 0.7 * hintA * (1 - kk), 3.5);
      if (kk > 0.2) ring(ctx, sx, sy, z, 0.2 + U.easeOut((kk - 0.2) / 0.8) * 0.8, 0.4 * hintA * (1 - kk), 2);
    }
  }

  /* ---------- 描画 ---------- */
  var fpsT = 0, fpsN = 0, fpsV = 0, lastDt = 0.016;
  function render(dt) {
    var ctx = V.ctx, dpr = V.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(V.shx, V.shy);
    LD.drawBg(ctx);
    J.drawWet(ctx);
    P.drawFlow(ctx);
    P.draw(ctx);
    J.drawReflection(ctx);
    J.drawShadow(ctx);
    P.drawBump(ctx);
    S.draw(ctx);
    J.drawCores(ctx);
    J.drawDrops(ctx);
    J.drawRainbow(ctx);
    LD.drawNearPosts(ctx);
    drawTaps(ctx, dt);
    drawHint(ctx, dt);
    if (showFps) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(4, 4, 300, 22);
      ctx.fillStyle = '#fff'; ctx.font = '13px monospace';
      ctx.fillText(fpsV + 'fps q' + V.quality.toFixed(2) + ' ' + G.phase + ' p' + G.p.toFixed(2) + ' s' + S.parts.length + ' d' + J.drops.length, 8, 19);
    }
  }
  function step(dt) {
    GY.wind.update(dt);
    G.update(dt);
    P.update(dt);
    J.update(dt);
    S.update(dt);
  }
  GY.step = step;
  GY.render = function () { render(0.016); };

  /* ---------- 入力：どこを押してもよい ---------- */
  var downs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    if (e.cancelable) e.preventDefault();
    A.unlock();
    var p = pos(e); downs[e.pointerId] = 1;
    addTap(p.x, p.y);
    G.tap();
  }, { passive: false });
  function up(e) { delete downs[e.pointerId]; if (!Object.keys(downs).length) G.release(); }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  /* iPad の Safari は指をはなしたときに音を出せるようになることがある */
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; downs = {}; G.release(); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() { V.resize(); LD.build(); S.resize(); J.resize(); }

  /* ---------- 重いときは軽くする ---------- */
  /* 1段目：粒の数と湯気の解像度、2段目から：画面の解像度。下げたあとは手前の画質までしか戻さない */
  var ft = [], lastAdapt = 0, level = 0, bad = [0, 0, 0, 0, 0];
  var levels = [
    { q: 1, steam: 0.5, max: 280, res: 1 },
    { q: 0.75, steam: 0.45, max: 240, res: 1 },
    { q: 0.7, steam: 0.4, max: 210, res: 0.8 },
    { q: 0.6, steam: 0.36, max: 190, res: 0.64 },
    { q: 0.5, steam: 0.32, max: 160, res: 0.5 }
  ];
  function setLevel(l) {
    level = l; var L = levels[l];
    J.q = L.q; S.max = L.max; S.scale = L.steam; S.resize();
    if (Math.abs(V.quality - L.res) > 0.01) { V.quality = L.res; V.resize(); }
    lastAdapt = g.performance.now(); ft.length = 0;
  }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    /* 重い → 1段下げる。軽い → 1段もどす（2回下げたことのある段へはもどさない＝行ったり来たりしない） */
    if (avg > 21 && level < levels.length - 1) { bad[level]++; setLevel(level + 1); }
    else if (avg < 12.5 && level > 0 && bad[level - 1] < 2) setLevel(level - 1);
    else lastAdapt = now;
  }
  GY.setLevel = setLevel;

  /* ---------- ループ ---------- */
  var skip = /[?&]t=(\d+(\.\d+)?)/.exec(qs);
  if (skip) { var ts = parseFloat(skip[1]); for (var s0 = 0; s0 < ts * 30; s0++) step(1 / 30); }
  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var n = speed > 1 ? Math.round(speed) : 1;
    for (var i = 0; i < n; i++) step(dt);
    lastDt = dt;
    render(dt);
    fpsN++; fpsT += dt; if (fpsT >= 0.5) { fpsV = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  g.__ready = true;
  void lastDt;
})(window);
