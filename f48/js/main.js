/* 閘門 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, V = LK.view, cam = LK.cam, R = LK.r3d, D = LK.D, W = LK.world, Wt = LK.water, S = LK.ship, G = LK.game, SK = LK.sky;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(LK.param('speed', '1')) || 1;

  W.build();
  Wt.init();
  G.init();

  /* ---------- カメラの構え（見学台の上から。場面ごとに、ゆっくり向きを変える） ---------- */
  function look(px, py, pz, tx, ty, tz, fovDeg) {
    var dx = tx - px, dz = tz - pz;
    return { x: px, y: py, z: pz, yaw: Math.atan2(dx, dz), pitch: Math.atan2(py - ty, Math.sqrt(dx * dx + dz * dz)), fov: fovDeg * U.D2R };
  }
  /* 構え：[位置 x,y,z, 見る点 x,y,z, 画角] */
  var POSE = {
    wait:  [2, 42, -40, -42, 2, 12, 56],
    fill:  [-8, 40, -30, 65, 4, 12, 52],
    exit:  [-2, 40, -30, D.Lc + 90, 9, 12, 52]
  };
  var camOverride = LK.param('cam', '');
  var cs = null;  /* なめらかに追う今の構え */
  function poseFor(ph) {
    if (camOverride) return camOverride.split(',').map(parseFloat);
    if (ph === 'wait' || ph === 'openLow' || ph === 'arrive') return POSE.wait;
    if (ph === 'enter') {
      /* 船について、見る点を動かす */
      var k = U.sstep(-60, G.xIn, S.x);
      return POSE.wait.map(function (v, i) { return U.lerp(v, POSE.fill[i], k); });
    }
    if (ph === 'exit' || ph === 'closeUp') {
      var e = U.sstep(G.xIn, G.xIn + 120, S.x);
      return POSE.fill.map(function (v, i) { return U.lerp(v, POSE.exit[i], e); });
    }
    if (ph === 'drain') return POSE.exit.map(function (v, i) { return U.lerp(v, POSE.wait[i], U.sstep(4, 14, G.pt)); });
    return POSE.fill;
  }
  function updateCam(dt) {
    var tg = poseFor(G.phase);
    if (!cs || dt <= 0) cs = tg.slice();
    else for (var i = 0; i < 7; i++) cs[i] = U.approach(cs[i], tg[i], 1.1, dt);
    cam.set(look(cs[0], cs[1], cs[2], cs[3], cs[4], cs[5], cs[6]));
  }

  /* 確認用：?t=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(LK.param('t', '0')) || 0;
  for (var s = 0; s < skip * 30; s++) { G.update(1 / 30); Wt.update(1 / 30, G); updateCam(1 / 30); }
  updateCam(0);

  function gateBefore(gate, side) {
    if (gate.open > 0.85) return side === 1;
    var shipMid = S.x + S.L * 0.5;
    return (shipMid > gate.xh) === (cam.x > gate.xh);
  }

  /* 水にうつるもの（R.mirror が入っているあいだに呼ばれる） */
  function reflect(c, y, id) {
    W.drawFarWalls(c, G.lv);
    if (id === 1) W.drawLiftWall(c, G.lv[1]);
    D.gates.low.drawLeaf(c, 1, y); D.gates.low.drawLeaf(c, 0, y);
    D.gates.up.drawLeaf(c, 1, y); D.gates.up.drawLeaf(c, 0, y);
    if (Math.abs(S.wl - y) < 0.01) S.draw(c);
  }

  function render() {
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.lineJoin = 'round'; ctx.lineWidth = 0.8;
    R.count = 0;
    var lv = G.lv;
    SK.draw(ctx);
    W.drawList(ctx, W.far);
    Wt.draw(ctx, lv, reflect);
    Wt.drawShipShadow(ctx, lv, false);
    Wt.drawSurface(ctx, lv);
    W.drawFarWalls(ctx, lv);
    Wt.drawShipShadow(ctx, lv, true);
    W.drawLiftWall(ctx, lv[1]);
    var after = [], i, sd;
    var gates = [D.gates.low, D.gates.up];
    for (i = 0; i < 2; i++) for (sd = 1; sd >= 0; sd--) {
      var gt = gates[i];
      /* カメラがわの水面より下は見えない */
      var yc = i === 0 ? (cam.x < gt.xh ? lv[0] : lv[1]) : (cam.x < gt.xh ? lv[1] : lv[2]);
      if (gateBefore(gt, sd)) gt.drawLeaf(ctx, sd, yc); else after.push([gt, sd, yc]);
    }
    Wt.drawLeaks(ctx, lv, 'up');
    Wt.drawJets(ctx, lv);
    S.draw(ctx);
    for (i = 0; i < after.length; i++) after[i][0].drawLeaf(ctx, after[i][1], after[i][2]);
    if (cam.x < 0) Wt.drawLeaks(ctx, lv, 'low');
    Wt.drawDrops(ctx);
    W.drawList(ctx, W.near);
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (LK.audio) LK.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });

  var last = 0;
  LK.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var k = 0; k < steps; k++) { G.update(dt); Wt.update(dt, G); }
    updateCam(dt);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = LK.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
  }
  g.requestAnimationFrame(frame);
  LK.render = render;
})(window);
