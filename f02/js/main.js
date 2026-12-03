'use strict';
/* メインループ・入力・合成。描画は素の Canvas 2D のみ。 */
(function () {
  var cv = document.getElementById('c');
  var ctx = cv.getContext('2d', { alpha: false });
  var fx = null, fxc = null;
  var L = FS.L = { W: 0, H: 0 };
  var Wt = FS.water, S = FS.show, Q = FS.Q;
  var DEBUG = /[?&]fps/.test(location.search);

  // ---- 入力: 画面のどこをさわっても「ポンプを押す」。正確さは求めない ----
  var In = FS.input = { n: 0, list: [], taps: [] };
  var pts = {}, marks = [];
  function sync() {
    In.list.length = 0;
    for (var k in pts) In.list.push(pts[k]);
    In.n = In.list.length;
  }
  function down(e) {
    e.preventDefault();
    FS.audio.unlock();
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    In.taps.push({ x: e.clientX, y: e.clientY });
    // 池にさわると波紋（どの視点でも、さわった水面の所に）
    var onPond = false, Cam = FS.cam;
    var gp = e.clientY > (Cam.atRest ? L.hz + 8 : 0) && e.clientY < (Cam.atRest ? L.pb - 12 : L.H) ? Cam.ground(e.clientX, e.clientY) : null;
    if (gp && gp.z < L.zFar - 2 && gp.z > L.zNear + 1) { Wt.ring(gp.x, gp.z, 1.5, 1.7); onPond = true; }
    // しずかな池では、さわった所の模様の色で光る（左=なみの青 / まんなか=はなのピンク / 右=まるの金）
    var calm = S.state === 'calm' || S.state === 'pump';
    marks.push({ x: e.clientX, y: e.clientY, a: 0, h: calm && onPond && Cam.atRest ? S.zoneHue(e.clientX, L) : -1 });
    if (marks.length > 6) marks.shift();
    sync();
  }
  function move(e) {
    var p = pts[e.pointerId];
    if (p) { p.x = e.clientX; p.y = e.clientY; }
  }
  function up(e) {
    FS.audio.unlock();
    delete pts[e.pointerId]; sync();
  }
  function clearAll() { pts = {}; sync(); }
  cv.addEventListener('pointerdown', down, { passive: false });
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', clearAll);
  document.addEventListener('touchend', function () { FS.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart', 'wheel'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('visibilitychange', function () {
    clearAll();
    FS.audio.visible(!document.hidden);
    last = 0;
  });

  // ---- レイアウト ----
  function fxScale() { return Q.level >= 2 ? Math.min(L.ms, 1.5) : 1; }
  function resize(force) {
    var W = window.innerWidth, H = window.innerHeight;
    if (W < 2 || H < 2) return;
    var same = W === L.W && H === L.H;
    if (same && force !== true) return;
    var dpr = window.devicePixelRatio || 1;
    var ms = Math.min(dpr, Q.level === 0 ? 1.5 : 2);
    if (W * H * ms * ms > 6.2e6) ms = Math.sqrt(6.2e6 / (W * H));
    L.W = W; L.H = H; L.ms = ms;
    cv.width = Math.round(W * ms); cv.height = Math.round(H * ms);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    L.cx = W / 2;
    L.hz = Math.round(H * 0.57);      // 池の向こう岸
    L.base = Math.round(H * 0.66);    // ノズルの並ぶ水面
    L.pb = Math.round(H * 0.825);     // 池の手前の縁
    L.deckH = H - L.pb;
    FS.cam.layout(L);                 // カメラの 3 つの姿勢と、1m あたりのピクセル L.ppm（幅60mの噴水）
    Wt.layout(L);
    makeFx();
    FS.scene.build(L);
    FS.machine.build(L);
    L.deckDy = 0;
  }
  function makeFx() {
    FS.free(fx);
    L.fs = fxScale();
    fx = FS.mk(L.W * L.fs, L.H * L.fs);
    fxc = fx.getContext('2d');
  }
  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(resize, 120); });
  window.addEventListener('orientationchange', function () { clearTimeout(rsT); rsT = setTimeout(resize, 250); });

  // ---- 水面への映り込み（加算レイヤーを上下反転して、さざ波でゆらす）----
  var REFL_Z = 8;
  function reflection(t) {
    var ms = L.ms, fs = L.fs, W = L.W, Cam = FS.cam, pm = Cam.pm;
    if (pm < 0.12) return;                       // 上空からは映り込みは見えない
    pm = (pm - 0.12) / 0.88;
    // 映す軸: 噴水の並びの少し奥（手前の噴水の映り込みとすき間ができないように）
    var axis, bottom = L.pb + 8;
    if (Cam.proj(0, 0, REFL_Z) <= 0) return;
    axis = Cam.Y;
    if (!Cam.atRest) bottom = Cam.proj(0, 0, L.zNear) > 0 ? Math.min(L.H, Cam.Y + 8) : L.H;
    if (bottom < axis + 12) return;
    // 帯の境目をデバイスピクセルに合わせる（加算合成で重なりや隙間の筋が出ないように）
    var byD = Math.round((axis + 5) * ms), totalD = Math.round(bottom * ms) - byD;
    var strips = 56, shD = Math.max(2, Math.ceil(totalD / strips));
    strips = Math.ceil(totalD / shD);
    var by = byD / ms, sh = shD / ms;
    var ag = 0.45 + Math.min(1, Wt.land / 1800) * 0.9;
    ctx.globalCompositeOperation = 'lighter';
    for (var pass = 0; pass < 2; pass++) {
      var st = pass ? 2.2 : 1.0;
      ctx.globalAlpha = (pass ? 0.2 : 0.4) * pm;
      for (var j = 0; j < strips; j++) {
        var dy = by + j * sh, v = j / strips;
        var sy = by - (dy + sh - by) / st, shs = sh / st;
        if (sy < 0) continue;
        var amp = (0.7 + 4.2 * v) * ag;
        var ph = 21 * Math.sqrt(v + 0.02);            // 手前ほど波がゆったり大きい
        var ox = Math.sin(t * 2.3 + ph + pass * 2) * amp + Math.sin(t * 3.9 + ph * 0.52) * amp * 0.5;
        ctx.setTransform(ms, 0, 0, -ms, Math.round(ox * ms), byD + (2 * j + 1) * shD + byD);
        ctx.drawImage(fx, 0, sy * fs, W * fs, shs * fs, -6, dy, W + 12, sh);
      }
    }
    ctx.setTransform(ms, 0, 0, ms, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---- フレーム ----
  var last = 0, t = 0, ftAvg = 16.7, slowT = 0, warm = 0, fpsShow = 60, dbg = { refl: true, fxc: true };
  function update(dt, rdt) {
    t += dt;
    S.update(dt, L, rdt);           // 進行とカメラの姿勢
    var Cam = FS.cam;
    // デッキと機械: カメラが上がると下へ消える（池の縁より手前にあるので、縁より早く動く）
    // （上空で回っている間も、カメラ側の縁で測る）
    var dn = 6 - L.zNear;
    L.deckDy = Cam.atRest ? 0 : (Cam.proj(-Cam.sp * dn, 0, -Cam.cp * dn) > 0 ? Math.max(0, Cam.Y - L.yDeck0) * 1.25 : L.H);
    Wt.update(dt, L, t);
    FS.machine.update(dt, L);
    FS.audio.update(dt, Wt, S);
    for (var i = 0; i < marks.length;) { marks[i].a += dt / 0.5; if (marks[i].a >= 1) marks.splice(i, 1); else i++; }
  }
  function render() {
    var W = L.W, H = L.H, ms = L.ms;
    fxc.setTransform(L.fs, 0, 0, L.fs, 0, 0);
    fxc.globalCompositeOperation = 'source-over';
    fxc.clearRect(0, 0, W, H);
    Wt.drawFx(fxc, L);
    S.drawLasers(fxc, L);

    ctx.setTransform(ms, 0, 0, ms, 0, 0);
    FS.scene.drawBack(ctx, L, t);
    FS.machine.drawUnderwater(ctx, L, t);
    Wt.drawPond(ctx, L);
    if (dbg.refl) reflection(t);
    if (dbg.fxc) { ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(fx, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; }
    FS.scene.drawFront(ctx, L, t);
    FS.machine.draw(ctx, L, t);
    FS.scene.drawSpill(ctx, L);
    // さわった所がふわっと光る（さわれたことが分かる合図）
    if (marks.length) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 2.4;
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i], e = 1 - (1 - m.a) * (1 - m.a), r = 16 + 44 * e, MP = m.h >= 0 ? FS.PAL[FS.hueIdx(m.h)] : null;
        ctx.globalAlpha = (1 - m.a) * (MP ? 0.7 : 0.4);
        ctx.drawImage(MP ? MP.glow : FS.softWhite, m.x - r, m.y - r, r * 2, r * 2);
        ctx.globalAlpha = (1 - m.a) * 0.6;
        ctx.strokeStyle = MP ? MP.solid : '#ffffff';
        ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, 6.2832); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!L.W) return;
    var raw = last ? (now - last) : 16.7;
    last = now;
    var dt = Math.min(0.034, Math.max(0.001, raw / 1000));
    update(dt, Math.min(0.1, raw / 1000));
    render();

    // ---- 描画が重い端末では段階的に軽くする ----
    warm += dt;
    if (raw < 200) ftAvg += (raw - ftAvg) * 0.05;
    if (warm > 3 && Q.level > 0) {
      if (ftAvg > 21) slowT += dt; else slowT = Math.max(0, slowT - dt * 0.5);
      if (slowT > 1.6) {
        Q.level--; slowT = 0; warm = 1.5; ftAvg = 16.7;
        Q.rate = Q.level === 1 ? 0.82 : 0.62;
        Q.mist = Q.level === 1 ? 0.8 : 0.5;
        if (Q.level === 0 && L.ms > 1.5) resize(true);
        else if (Math.abs(fxScale() - L.fs) > 0.01) makeFx();
      }
    }
    if (DEBUG) {
      fpsShow += (1000 / raw - fpsShow) * 0.05;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(4, 4, 250, 20);
      ctx.fillStyle = '#fff'; ctx.font = '12px monospace';
      ctx.fillText(fpsShow.toFixed(0) + 'fps n=' + Wt.count + ' Q' + Q.level + ' ' + S.state + ' P=' + S.P.toFixed(2) + ' t=' + S.t.toFixed(0), 8, 18);
    }
  }

  FS.buildSprites();
  Wt.build();
  Wt.place(FS.patterns[S.pat], true);
  resize();
  requestAnimationFrame(frame);

  // テスト用フック（表示には影響しない）
  FS.debug = {
    flags: dbg, renderOnce: function () { render(); },
    skip: function (sec) { var n = Math.round(sec * 60); for (var i = 0; i < n; i++) update(1 / 60, 1 / 60); },
    bench: function (n) {
      var a = performance.now(), i;
      for (i = 0; i < n; i++) update(1 / 60, 1 / 60);
      var b = performance.now();
      for (i = 0; i < n; i++) render();
      var c = performance.now();
      return { update: (b - a) / n, render: (c - b) / n, particles: Wt.count };
    }
  };
})();
