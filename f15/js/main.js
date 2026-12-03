// f15 ふうせん — 起動・ループ・入力
'use strict';

(function () {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 0, H = 0, dpr = 1;
  let quality = 1;            // 重いときは解像度を下げる
  const MAX_PIX = 3.7e6;
  let lastT = 0, acc = 0;
  let slowFrames = 0, fastFrames = 0, frameAvg = 16.7;

  function resize() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    let d = Math.min(window.devicePixelRatio || 1, 2);
    if (W * H * d * d > MAX_PIX) d = Math.sqrt(MAX_PIX / (W * H));
    dpr = Math.max(0.75, d * quality);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    View.setup(W, H, dpr);
    Room.build();
    Game.resize();
  }

  let resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 300); });

  // ---- 入力 ----
  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p = pos(e);
    Game.pointerDown(e.pointerId, p[0], p[1]);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    e.preventDefault();
    const p = pos(e);
    Game.pointerMove(e.pointerId, p[0], p[1]);
  }, { passive: false });
  function up(e) { Game.pointerUp(e.pointerId); }
  // iOS は指を離したときでないと音が出せないことがある
  canvas.addEventListener('pointerup', function () { Sound.init(); });
  document.addEventListener('touchend', function () { Sound.init(); }, { passive: true });
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  // iOS のダブルタップ拡大・長押しメニューを止める
  document.addEventListener('touchstart', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () { lastT = 0; });

  // ---- ループ ----
  const STEP = 1 / 120;
  function frame(t) {
    requestAnimationFrame(frame);
    if (!lastT) { lastT = t; return; }
    let dt = (t - lastT) / 1000;
    lastT = t;
    if (dt > 0.1) dt = 0.1;
    // 速さを測って解像度を調整（ゆっくり）
    frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
    if (frameAvg > 24) { slowFrames++; fastFrames = 0; } else if (frameAvg < 17.5) { fastFrames++; slowFrames = 0; }
    if (slowFrames > 90 && quality > 0.6) { quality = Math.max(0.6, quality - 0.15); slowFrames = 0; frameAvg = 16.7; resize(); }
    if (fastFrames > 600 && quality < 1) { quality = Math.min(1, quality + 0.1); fastFrames = 0; resize(); }
    // 物理は細かい刻みで
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 14) { Game.update(STEP); acc -= STEP; n++; }
    if (n >= 14) acc = 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Room.draw(ctx, t / 1000);
    Room.drawMotes(ctx, t / 1000);
    Game.draw(ctx);
  }

  resize();
  Game.init();
  requestAnimationFrame(frame);
  // テスト用
  window.__f15 = { Game: Game, View: View, Pump: Pump, get quality() { return quality; }, get dpr() { return dpr; } };
})();
