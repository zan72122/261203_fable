/* アサガオ — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, V = AG.view, cam = AG.cam, TAU = U.TAU;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var G = AG.game;
  var params = (g.location && g.location.search) || '';
  var speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;

  AG.leafSpr.init();
  G.init();

  /* 鉢の前の壁（植物と奥行きで並べる） */
  var potFront = { draw: function (c) { AG.pot.drawFront(c); } };
  var items = [];

  function render() {
    var dpr = V.dpr, W = V.W, H = V.H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    AG.sky.drawBack(ctx);
    AG.pot.drawDeck(ctx);
    AG.pot.drawBack(ctx);
    var p = G.plant;
    AG.pot.drawSoil(ctx, p);
    items.length = 0;
    if (p) p.collect(items);
    if (G.support) G.support.collect(items);
    items.push({ d: cam.depth(AG.pot.yRim, AG.pot.Rt), k: 99 });
    items.sort(function (a, b) { return a.d - b.d; });
    AG.resetFlowerBudget(3);
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.k === 99) AG.pot.drawFront(ctx);
      else if (it.k === 1) it.o.drawPiece(ctx, it.i);
      else it.o.drawItem(ctx, it);
    }
    /* 観察カード用の写真 */
    if (p && p.snapPending) {
      p.snapPending = false;
      var b = G.bbox(), x0 = cam.px(b.x0, 0), x1 = cam.px(b.x1, 0);
      var y0 = V.H * cam.ay - (b.y1 - cam.y) * cam.s, y1 = V.H * cam.ay - (Math.min(b.y0, AG.pot.deckY * cam.cosT) - cam.y) * cam.s;
      p.snap = AG.cards.snap(canvas, { x0: Math.max(0, x0 - 10), x1: Math.min(W, x1 + 10), y0: Math.max(0, y0 - 10), y1: Math.min(H, y1 + 10) }, G.ci);
    }
    /* 庭に置いてある道具（じょうろ・種袋・色水・支柱の絵）も、夜や夕方の光の色に染める */
    AG.supportPick.draw(ctx);
    AG.cup.draw(ctx);
    AG.can.draw(ctx);
    AG.packs.draw(ctx);
    AG.sky.drawTint(ctx);
    drawUI();
  }

  function drawUI() {
    var W = V.W, H = V.H, t = G.time, sky = AG.sky;
    /* 太陽・雲の合図 */
    if (G.sunHint > 0) {
      var bl = sky.blockerActive();
      if (bl) { var w = 360 * bl.sc * H / 1024; AG.drawHint(ctx, bl.x + w * 0.5, bl.y + w * 0.25, w * 0.42, t); }
      else AG.drawHint(ctx, sky.sun.x, sky.sun.y, sky.sun.r * 2.4, t);
    }
    /* 夜：東の空がうっすら明るい → さわると朝 */
    if (G.nightHint > 0.01) {
      var gx = W * 0.07, gy = H * 0.5, a = G.nightHint * (0.5 + 0.5 * Math.sin(t * 2));
      var gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, H * 0.35);
      gr.addColorStop(0, 'rgba(255,190,140,' + (0.35 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,190,140,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W * 0.5, H);
      AG.drawHint(ctx, gx + W * 0.04, gy - H * 0.06, H * 0.09, t);
    }
    if (G.tapHint && G.phase === 'grow') { var th = G.tapHint; AG.drawHint(ctx, th.cx, th.cy, Math.max(22, th.scr * 1.1), t); }
    AG.cards.draw(ctx);
    /* 植える種 */
    if (G.seedFly && G.phase === 'planting') {
      var sf = G.seedFly, k = U.easeInOut(sf.t), tx = cam.px(G.plant.seed.x, G.plant.seed.z) + AG.pot.slideX(), ty = cam.py(AG.pot.soilY, G.plant.seed.z);
      if (sf.t < 1) {
        var fx = U.lerp(sf.x, tx, k), fy = U.lerp(sf.y, ty, k) - Math.sin(k * Math.PI) * H * 0.25;
        AG.drawSeedShape(ctx, fx, fy, Math.max(6, 0.3 * cam.s), k * 6, 0, 0, null);
      }
    }
    /* きらきら */
    if (G.sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < G.sparks.length; i++) {
        var s = G.sparks[i], al = 1 - s.l / s.L;
        ctx.fillStyle = 'rgba(255,250,200,' + (al * 0.9).toFixed(3) + ')';
        AG.drawSparkle(ctx, s.x, s.y, s.r * 2 * (0.5 + al));
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (G.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (G.flash * 0.7).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    AG.cards.drawView(ctx);
  }

  /* ---------- 入力 ---------- */
  var down = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AG.audio.unlock();
    var p = pos(e); down[e.pointerId] = p;
    if (AG.cards.view) { AG.cards.close(); AG.audio.play('blip'); return; }
    var cd = AG.cards.hit(p.x, p.y);
    if (cd >= 0 && G.phase !== 'swapOut' && G.phase !== 'swapIn') { AG.cards.open(cd); AG.audio.play('photo'); G.idle = 0; return; }
    var cw = AG.cup.hit(p.x, p.y);
    if (cw) { AG.cup.tap(cw); G.idle = 0; return; }
    G.tap(p.x, p.y);
  }, { passive: false });
  function up(e) { AG.audio.unlock(); delete down[e.pointerId]; if (!Object.keys(down).length) G.release(); }
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { AG.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() {
    V.resize(); AG.sky.buildLand(); AG.sky.buildStars(); AG.can.resize(); AG.packs.build(); AG.supportPick.layout();
  }
  document.addEventListener('visibilitychange', function () { AG.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  /* たまに出る長いフレーム（花の絵を作るときなど）は除いて平均をとる。
     下げたあとは、その手前の画質までしか戻さない（行ったり来たりしない） */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) {
    V.quality = q; lastAdapt = g.performance.now(); ft.length = 0;
    V.resize(); AG.can.resize(); AG.packs.build(); AG.supportPick.layout();
  }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.45) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) G.update(dt);
    var t0 = g.performance.now();
    render();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  AG.render = render;
})(window);
