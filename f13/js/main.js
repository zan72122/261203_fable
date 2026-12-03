// 入力・遊びの流れ・描画ループ
(function () {
  'use strict';
  var OJ = window.OJ, Sc = OJ.Scene, P = OJ.Plant, R = OJ.Render, V = OJ.Visitors, AU = OJ.Audio;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d', { alpha: false });
  var QS = location.search;
  var qm = /[?&]q=([\d.]+)/.exec(QS);
  var fixedQ = qm ? parseFloat(qm[1]) : 0;
  var showFps = /[?&]fps/.test(QS);
  var sm = /[?&]speed=([\d.]+)/.exec(QS), SPEED = sm ? parseFloat(sm[1]) : 1;   // 検証用の早回し
  var qScale = 1;           // 性能ガバナが下げる解像度の倍率
  var fitPts;

  function resize() {
    var W = window.innerWidth, H = window.innerHeight;
    var dpr = fixedQ || Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (W * H)));
    if (!fixedQ) dpr = Math.max(Math.min(1, window.devicePixelRatio || 1), dpr * qScale);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    Sc.setup(W, H, dpr);
    Sc.fit(fitPts, 0.035, 0.05, 0.03);
    Sc.buildBackground();
    P.projectStatic();
    R.reproject();
  }

  OJ.Sprites.build();
  P.build();
  fitPts = P.fitPoints();
  R.prepare();
  resize();
  var rzT = 0;
  window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(resize, 120); });

  // ---------------- 遊びの流れ ----------------
  // バッタが葉に来る → 葉に触ると合図が伝わって葉が閉じる → バッタはびっくりして跳んでいく
  // → みんな追い払えたら花がひとつ咲く → 葉がまた開いたら次のバッタが来る (だんだん数が増える)
  var G = OJ.Game = {
    round: 0, nextSpawn: 1.0, touchedEver: false, lastTouch: -99, heldEver: false,
    lastLeaveLeaf: null, bloomAt: -1, hintStart: -1, hintMode: 0, cleared: 0
  };
  var WAVES = [1, 1, 2, 2, 3, 2, 3, 4, 3, 4];

  function openLeaves() {
    var n = 0;
    for (var i = 0; i < P.leaves.length; i++) if (P.leaves[i].scale >= 1.1 && P.leaves[i].hop === 0 && P.leafOpen(P.leaves[i])) n++;
    return n;
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function spawnWave(now) {
    var n = WAVES[Math.min(G.round, WAVES.length - 1)];
    var cand = [], i;
    for (i = 0; i < P.leaves.length; i++) {
      var lf = P.leaves[i];
      if (lf.scale >= 1.1 && lf.hop === 0 && P.leafOpen(lf)) cand.push(lf);
    }
    if (!cand.length) return false;
    var chosen = [];
    if (G.round === 0) {
      // 最初は分かれ目に近い大きな葉に来る: ここを触ると合図が他の枝にも広がり、たくさんの葉が閉じる
      var first = P.leaves[8];
      if (cand.indexOf(first) >= 0) chosen.push(first);
    }
    shuffle(cand);
    // なるべく別々の枝に
    for (var pass = 0; pass < 2 && chosen.length < n; pass++) {
      for (i = 0; i < cand.length && chosen.length < n; i++) {
        var c = cand[i];
        if (chosen.indexOf(c) >= 0) continue;
        var same = false;
        for (var j = 0; j < chosen.length; j++) if (chosen[j].b === c.b) same = true;
        if (pass === 0 && same) continue;
        chosen.push(c);
      }
    }
    V.wave = G.round;
    for (i = 0; i < chosen.length; i++) {
      var leaf = chosen[i];
      var pin = leaf.pins[leaf.pins.length > 2 ? (Math.random() < 0.5 ? 1 : 2) : 0];
      var k = Math.floor(pin.n * (0.42 + Math.random() * 0.2));
      V.spawnHopper(P.pairs[pin.p0 + k], i * 1.1, G.round === 0 ? 0 : Math.floor(Math.random() * 4));
    }
    G.round++;
    return true;
  }

  V.onLeave = function (h) {
    G.lastLeaveLeaf = h.leaf;
    if (V.active() === 0 && h.wave === G.round - 1) {
      // ぜんぶ追い払えた → 花が咲く
      G.bloomAt = OJ.now + 1.0;
      G.cleared++;
      G.nextSpawn = OJ.now + 5.5;
    }
  };
  V.onJump = function (h, amp) { AU.hop(amp); };
  V.onLand = function () { AU.land(); };
  P.onLeafDrop = function (lf, a) { AU.leafNote(lf.note, a, 0.06); };
  P.onPinnaClose = function (pn, a) { AU.rustle(a); };

  function bloom(now) {
    // 最後にバッタを追い払った葉に近いつぼみが咲く
    var ref = G.lastLeaveLeaf ? G.lastLeaveLeaf.base : [0, 10, 0];
    var best = null, bd = 1e9, i, f;
    for (i = 0; i < P.flowers.length; i++) {
      f = P.flowers[i];
      if (f.state !== 0) continue;
      var d = Math.hypot(f.base[0] - ref[0], f.base[1] - ref[1], f.base[2] - ref[2]);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) {
      // ぜんぶ咲いたら、いちばん古い花が咲きかわる
      var old = null;
      for (i = 0; i < P.flowers.length; i++) { f = P.flowers[i]; if (f.state === 2 && (!old || f.openedAt < old.openedAt)) old = f; }
      best = old;
    }
    if (!best) return;
    best.state = 1; best.t = 0; best.openedAt = now;
    AU.bloom();
  }

  function updateGame(now, dt) {
    if (G.bloomAt > 0 && now >= G.bloomAt) { G.bloomAt = -1; bloom(now); }
    if (V.active() === 0 && now >= G.nextSpawn && P.stimuli.length === 0 && (G.round === 0 || openLeaves() >= Math.max(5, WAVES[Math.min(G.round, WAVES.length - 1)] + 3))) {
      if (spawnWave(now)) G.nextSpawn = 1e9;
      else G.nextSpawn = now + 1;
    }
    // ヒントの手
    var sit = V.sitting();
    var want = -1;
    if (!G.touchedEver && now > 2.6) want = 0;
    else if (sit && now - G.lastTouch > 11) want = 0;
    // 別々の枝にバッタが 3 びき以上いて、まだ長押しを知らない → 長押しのヒント
    if (want === 0 && G.round >= 3 && !G.heldEver && V.active() >= 3 && now - G.lastTouch > 6) want = 1;
    if (want >= 0) {
      if (G.hintStart < 0 || G.hintMode !== want) { G.hintStart = now; G.hintMode = want; }
    } else G.hintStart = -1;
  }

  function hintTarget(out) {
    if (G.hintMode === 1) {
      // 分かれ目の茎
      var br = P.branches[0], i = Math.min(br.n - 1, 3);
      out[0] = br.sx[i]; out[1] = br.sy[i];
      return;
    }
    var sit = V.sitting();
    var pr = sit ? sit.pair : null;
    if (!pr) {
      for (var j = 0; j < V.hoppers.length; j++) if (V.hoppers[j].state <= 1 && V.hoppers[j].state >= 0) pr = V.hoppers[j].pair;
    }
    if (!pr) { var lf = P.leaves[8], pn = lf.pins[1]; pr = P.pairs[pn.p0 + (pn.n >> 1)]; }
    out[0] = pr.sx; out[1] = pr.sy;
  }

  // ---------------- 入力 ----------------
  var ptrs = {};
  function pick(x, y) {
    var d = Sc.dpr;
    var h = V.pickHopper(x * d, y * d, 70 * d);
    if (h) {
      var pr = h.pair, lf = pr.leaf;
      return { src: { b: lf.b, s: lf.s, leaf: lf.id, pin: pr.pin.i, l: lf.plen + pr.x }, leaf: lf, pin: pr.pin, pair: pr, x: pr.sx, y: pr.sy };
    }
    return P.pick(x * d, y * d, 120 * d);
  }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AU.unlock();
    var now = OJ.now;
    G.touchedEver = true; G.lastTouch = now;
    var hit = pick(e.clientX, e.clientY);
    var p = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: now, st: null, leaf: null, pin: null, lastStim: now, hx: 0, hy: 0 };
    if (hit) {
      p.st = P.stimulate(hit.src, now, true);
      p.leaf = hit.leaf; p.pin = hit.pin || null;
      p.hx = hit.x; p.hy = hit.y;
      AU.touch();
      V.addRipple(hit.x, hit.y, true);
    } else {
      V.addRipple(e.clientX * Sc.dpr, e.clientY * Sc.dpr, false);
    }
    ptrs[e.pointerId] = p;
    try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
  }, { passive: false });

  cv.addEventListener('pointermove', function (e) {
    var p = ptrs[e.pointerId];
    if (!p) return;
    e.preventDefault();
    var now = OJ.now;
    G.lastTouch = now;
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (dx * dx + dy * dy < 28 * 28 || now - p.lastStim < 0.09) return;
    // なでると、指が通った葉にも次々に合図が出る
    var hit = pick(e.clientX, e.clientY);
    p.x = e.clientX; p.y = e.clientY;
    if (!hit) return;
    if (hit.leaf === p.leaf && hit.pin === p.pin) { p.hx = hit.x; p.hy = hit.y; return; }
    if (p.st) P.release(p.st, now);
    p.st = P.stimulate(hit.src, now, true);
    p.leaf = hit.leaf; p.pin = hit.pin || null; p.lastStim = now; p.t0 = now;
    p.hx = hit.x; p.hy = hit.y;
    V.addRipple(hit.x, hit.y, false);
  }, { passive: false });

  function up(e) {
    var p = ptrs[e.pointerId];
    if (!p) return;
    if (p.st) {
      if (OJ.now - p.t0 > 0.9) G.heldEver = true;
      P.release(p.st, OJ.now);
    }
    delete ptrs[e.pointerId];
  }
  cv.addEventListener('pointerup', up);
  // iOS では指を離したときにも音の再開を試みる
  window.addEventListener('touchend', function () { AU.unlock(); }, { passive: true });
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  // ---------------- ループ ----------------
  var last = performance.now() / 1000;
  OJ.now = 0;
  var ftAvg = 16, ftN = 0, lastGov = 0, govSteps = 0, fpsShow = 0, fpsAcc = 0, fpsCnt = 0;
  var tmp = [0, 0];
  var hidden = false;
  document.addEventListener('visibilitychange', function () { hidden = document.hidden; last = performance.now() / 1000; });

  function frame() {
    requestAnimationFrame(frame);
    if (hidden) return;
    var tReal = performance.now() / 1000, dt = tReal - last;
    last = tReal;
    var dtc = Math.min(0.05, dt) * SPEED;
    OJ.now += dtc;
    var now = OJ.now;
    var w0 = performance.now();
    updateGame(now, dtc);
    P.update(now, dtc);
    V.update(now, dtc);
    AU.update(now, P.wind);
    R.draw(ctx, now);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    V.drawFree(ctx, now);
    // 押している指のまわりの輪
    for (var id in ptrs) {
      var p = ptrs[id];
      if (!p.st) continue;
      var hold = now - p.t0;
      if (hold > 0.25) V.drawHold(ctx, p.hx, p.hy, Math.min(1, (hold - 0.25) / 1.2), now);
    }
    if (G.hintStart >= 0) {
      hintTarget(tmp);
      V.drawHand(ctx, tmp[0], tmp[1], now - G.hintStart, G.hintMode);
    }
    var work = performance.now() - w0;
    // 性能ガバナ: 重いときは解像度を少し下げる
    ftAvg += (dt * 1000 - ftAvg) * 0.05;
    ftN++;
    if (!fixedQ && ftN > 120 && now - lastGov > 4 && govSteps < 3 && ftAvg > 22 && Sc.dpr > 1.01) {
      qScale *= 0.85; govSteps++; lastGov = now; ftN = 0;
      resize();
      ftAvg = 16;
    }
    if (showFps) {
      fpsAcc += dt; fpsCnt++;
      if (fpsAcc > 0.5) { fpsShow = fpsCnt / fpsAcc; fpsAcc = 0; fpsCnt = 0; }
      ctx.setTransform(Sc.dpr, 0, 0, Sc.dpr, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(4, 4, 210, 22);
      ctx.fillStyle = '#fff'; ctx.font = '13px monospace';
      ctx.fillText(fpsShow.toFixed(0) + 'fps ' + work.toFixed(1) + 'ms dpr' + Sc.dpr.toFixed(2) + ' n' + R.stats.leaflets, 8, 19);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  OJ.debug = { P: P, Sc: Sc, R: R, V: V, G: G };
  requestAnimationFrame(frame);
})();
