/* さくら まんかい — 進行・入力・描画ループ
   あそび: ゆびでさわると春のあたたかい日ざしがあたり、そこから つぼみが次々ひらく。
           (さわらなくても、しばらくすると日だまりが木の上をゆっくり動いて咲きはじめる)
           つぼみの約8割がひらくと「満開」。そのあとは ゆびで風をおこして花びらを舞わせる。 */
(function () {
  'use strict';
  var S = window.SAKURA;
  var clamp = S.clamp, lerp = S.lerp, smooth = S.smooth;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var Q = (function () { var o = {}; location.search.replace(/[?&]([^=&]+)=?([^&]*)/g, function (m, a, b) { o[a] = b; }); return o; })();

  var V = {};            /* 画面まわり */
  var W = null;          /* 世界 (木・背景・手前の枝・花びら) */
  var G = {              /* 進行 */
    state: 'load', t: 0, st: 0, seed: Q.seed ? +Q.seed : 20260403,
    idle: 0, touched: false, fade: 1, quality: 1, restart: null,
    passive: 0, lastX: 0, lastY: 0, card: 0, swipeHint: 0
  };
  S.game = G;
  var pointers = {}, spots = [];
  var RADIUS = 128;

  /* ---------- 画面サイズ ---------- */
  function computeView() {
    var cssW = Math.max(320, window.innerWidth), cssH = Math.max(240, window.innerHeight);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var maxPx = 4.4e6;
    if (cssW * cssH * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (cssW * cssH));
    if (Q.dpr) dpr = +Q.dpr;
    var scale = Math.min(cssW / 1112, cssH / 834);
    V.cssW = cssW; V.cssH = cssH; V.dpr = dpr; V.scale = scale;
    V.VW = cssW / scale; V.VH = cssH / scale; V.gy = V.VH - 834; V.k = scale * dpr;
    applyCanvasSize();
  }
  function applyCanvasSize() {
    var q = G.quality;
    canvas.width = Math.round(V.cssW * V.dpr * q); canvas.height = Math.round(V.cssH * V.dpr * q);
    canvas.style.width = V.cssW + 'px'; canvas.style.height = V.cssH + 'px';
    V.kk = canvas.width / V.VW;
  }

  /* ---------- 世界をつくる ---------- */
  /* 前の世界のキャンバスは大きさ 0 にして、メモリをすぐ返す (iOS Safari はキャンバスの総量に上限がある) */
  function dispose(w) {
    if (!w) return;
    var list = [w.glow, w.shot, w.dot, w.warm, w.core, w.beam, w.spark], i;
    if (w.scene) list.push(w.scene.bg, w.scene.shadow, w.scene.skirt);
    if (w.atlas) list.push(w.atlas.canvas);
    if (w.tree) for (i = 0; i < w.tree.boughs.length; i++) list.push(w.tree.boughs[i].canvas);
    if (w.fg) { list.push(w.fg.branch); for (i = 0; i < w.fg.clusters.length; i++) list.push(w.fg.clusters[i].sprite); }
    if (w.petals) { list.push(w.petals.ground, w.petals.blur); list = list.concat(w.petals.big, w.petals.small); }
    for (i = 0; i < list.length; i++) if (list[i]) { list[i].width = 0; list[i].height = 0; }
  }
  function build(seed) {
    var t0 = performance.now();
    dispose(W);
    W = { seed: seed };
    W.treeX = V.VW / 2 + 30; W.treeY = V.gy + 748;
    W.scene = S.buildScene(V, seed, W.treeX, W.treeY);
    W.atlas = S.buildClusterAtlas(V.k, 99);
    W.tree = S.buildTree(seed, V.k, W.treeX, W.treeY);
    W.fg = S.buildFg ? S.buildFg(seed, V) : null;
    W.petals = S.makePetals ? S.makePetals(V, W) : null;
    /* にじむ光のレイヤー (低解像度) */
    W.glow = S.makeCanvas(V.VW / 6, V.VH / 6); W.glowCtx = W.glow.getContext('2d');
    W.dot = makeDot(22, [255, 196, 218], 0.14);
    W.warm = makeDot(128, [255, 200, 84], 0.6);
    W.core = makeDot(64, [255, 240, 200], 0.5);
    W.beam = makeBeam();
    W.spark = makeDot(24, [255, 250, 230], 0.9);
    /* まだ開いていない房の順番 (さわらなくても咲く分) */
    var n = W.tree.count, rng = S.makeRng(seed + 77), i;
    W.closed = new Int32Array(n); for (i = 0; i < n; i++) W.closed[i] = i;
    for (i = n - 1; i > 0; i--) { var j = rng.int(i + 1), tmp = W.closed[i]; W.closed[i] = W.closed[j]; W.closed[j] = tmp; }
    W.closedPtr = 0; W.rng = rng;
    W.finale = null; W.shot = null;
    spots.length = 0;
    captureShot();
    G.buildMs = performance.now() - t0;
  }
  /* 日ざしの すじ (左上のお日さまから、あたっている所へ) */
  function makeBeam() {
    var w = 160, h = 64, c = S.makeCanvas(w, h), x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        var u = xx / (w - 1), half = 0.1 + 0.4 * u, v = Math.abs(yy / (h - 1) - 0.5) / half;
        var a = v >= 1 ? 0 : Math.pow(1 - v * v, 2) * S.smooth(0, 0.35, u) * (1 - S.smooth(0.9, 1, u)) * 0.5;
        var o = (yy * w + xx) * 4;
        d[o] = 255; d[o + 1] = 222; d[o + 2] = 150; d[o + 3] = a * 255;
      }
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  function makeDot(r, col, a) {
    var c = S.makeCanvas(r * 2, r * 2), x = c.getContext('2d');
    var g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, S.rgb(col, a)); g.addColorStop(0.35, S.rgb(col, a * 0.55)); g.addColorStop(1, S.rgb(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return c;
  }

  /* ---------- 房をひらく ---------- */
  function openSite(i, quiet) {
    var T = W.tree;
    if (T.open[i] !== 0) return false;
    T.open[i] = 1; T.at[i] = 0; T.opened++;
    T.boughs[T.SG[i]].anim.push(i);
    var gc = W.glowCtx;
    gc.drawImage(W.dot, T.SX[i] / 6 - 5.5, T.SY[i] / 6 - 5.5, 11, 11);
    if (!quiet && S.Audio) S.Audio.pop(1 - (T.SY[i] - V.gy) / 834, false);
    return true;
  }
  function openRandom() {
    var T = W.tree, n = T.count;
    while (W.closedPtr < n && T.open[W.closed[W.closedPtr]] !== 0) W.closedPtr++;
    if (W.closedPtr < n) { openSite(W.closed[W.closedPtr]); return true; }
    return false;
  }
  function progress() { return W.tree.opened / W.tree.count; }

  function setState(s) { G.state = s; G.st = 0; }

  /* ---------- 入力 ---------- */
  function toV(e) { return [e.clientX / V.scale, e.clientY / V.scale]; }
  function onDown(e) {
    e.preventDefault();
    if (S.Audio) S.Audio.unlock();
    var p = toV(e);
    pointers[e.pointerId] = { x: p[0], y: p[1], px: p[0], py: p[1], sx: p[0], sy: p[1], vx: 0, vy: 0, t0: G.t, moved: 0, a: 0, gustT: 0 };
    G.idle = 0; G.touched = true;
    /* ちょんと さわっただけでも、すぐ近くの つぼみ はひらく */
    if (G.state === 'spring' && W) warm(p[0], p[1], 0.6);
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
  }
  function onMove(e) {
    var P = pointers[e.pointerId]; if (!P) return;
    e.preventDefault();
    var p = toV(e);
    P.moved += Math.abs(p[0] - P.x) + Math.abs(p[1] - P.y);
    P.x = p[0]; P.y = p[1]; G.idle = 0;
  }
  function onUp(e) {
    var P = pointers[e.pointerId]; if (!P) return;
    e.preventDefault();
    delete pointers[e.pointerId];
    if (P.moved < 18 && G.t - P.t0 < 0.6) onTap(P.x, P.y);
  }
  canvas.addEventListener('pointerdown', onDown, { passive: false });
  canvas.addEventListener('pointermove', onMove, { passive: false });
  canvas.addEventListener('pointerup', function (e) { if (S.Audio) S.Audio.unlock(); onUp(e); }, { passive: false });
  canvas.addEventListener('pointercancel', onUp, { passive: false });
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });

  function onTap(x, y) {
    if (G.state !== 'mankai') return;
    /* 「まえの写真」をタップ → はじめから */
    var c = cardRect();
    if (G.card > 0.9 && x > c[0] - 14 && x < c[0] + c[2] + 14 && y > c[1] - 14 && y < c[1] + c[3] + 14) {
      if (!G.restart) { G.restart = { t: 0, phase: 0 }; if (S.Audio) S.Audio.pop(0.8, true); }
      return;
    }
    /* 木をぽんとゆらす → 花びらがこぼれる */
    shake(x, y, 1);
  }
  function shake(x, y, power) {
    var T = W.tree, i, B = T.boughs;
    for (i = 1; i < B.length; i++) {
      var dx = B[i].cxm - x, dy = B[i].cym - y, d2 = dx * dx + dy * dy;
      if (d2 < 220 * 220) B[i].av += (dx >= 0 ? 1 : -1) * 0.05 * power * (1 - Math.sqrt(d2) / 220);
    }
    if (W.petals) {
      var n = 0, tries = 0;
      while (n < 14 * power && tries < 500) {
        tries++;
        var s = W.rng.int(T.count); if (T.open[s] !== 2) continue;
        var ddx = T.SX[s] - x, ddy = T.SY[s] - y;
        if (ddx * ddx + ddy * ddy > 110 * 110) continue;
        S.petalsSpawn(W.petals, T.SX[s], T.SY[s], 0, W.rng.range(-0.3, 0.3), W.rng.range(-0.2, 0.3)); n++;
      }
      if (W.fg) S.fgShake(W.fg, x, y, W.petals, W.rng);
    }
    if (S.Audio) S.Audio.pop(1 - (y - V.gy) / 834, false);
  }

  /* ---------- 更新 ---------- */
  function update(dt) {
    G.t += dt; G.st += dt; G.idle += dt;
    var T = W.tree, id, P, i, k;

    /* 画面のフェード・やりなおし */
    if (G.restart) {
      G.restart.t += dt;
      if (G.restart.phase === 0) {
        G.fade = Math.min(1, G.restart.t / 0.7);
        if (G.fade >= 1) { G.restart.phase = 1; }
      } else if (G.restart.phase === 1) {
        G.seed = (G.seed * 1103515245 + 12345) >>> 0;
        build(G.seed); resetRun(); G.restart = null; G.fade = 1;
        return;
      }
    } else if (G.fade > 0) G.fade = Math.max(0, G.fade - dt / 1.4);

    /* ゆびの位置 = あたたかい日ざし */
    spots.length = 0;
    for (id in pointers) {
      P = pointers[id];
      var vx = (P.x - P.px) / Math.max(dt, 0.004), vy = (P.y - P.py) / Math.max(dt, 0.004);
      P.vx += (vx - P.vx) * 0.35; P.vy += (vy - P.vy) * 0.35; P.px = P.x; P.py = P.y;
      P.a = Math.min(1, P.a + dt * 5);
      spots.push({ x: P.x, y: P.y, a: P.a, rate: 0.9 });
      G.lastX = P.x; G.lastY = P.y;
      /* ゆびを動かすと風がおこる */
      var sp = Math.sqrt(P.vx * P.vx + P.vy * P.vy);
      P.gustT -= dt;
      if (S.addGust && sp > 160 && P.gustT <= 0) {
        P.gustT = 0.075;
        var str = clamp(sp / 420, 0.4, 4.2) * (G.state === 'mankai' ? 1 : 0.35);
        S.addGust(P.x, P.y, P.vx / sp, P.vy / sp, str);
        if (G.state === 'mankai') { gustPetals(P.x, P.y, str); if (S.Audio) S.Audio.gust(str); }
      }
    }
    /* さわっていないあいだは、日だまりがひとりでに木の上をめぐる (開始60秒以内に必ず咲きはじめる) */
    var autoOn = G.state === 'spring' && spots.length === 0 && G.idle > (G.touched ? 7 : 10);
    G.auto = clamp((G.auto || 0) + (autoOn ? dt / 2.5 : -dt / 0.8), 0, 1);
    if (G.auto > 0) {
      G.autoT = (G.autoT || 0) + dt;
      var ax = W.treeX + 330 * Math.sin(G.autoT * 0.085 + 4.2), ay = V.gy + 345 + 120 * Math.sin(G.autoT * 0.131 + 0.6);
      spots.push({ x: ax, y: ay, a: G.auto, rate: 0.085 * G.auto, auto: true });
      G.lastX = ax; G.lastY = ay;
    }

    if (G.state === 'intro') { if (G.st > 0.6) setState('spring'); }

    if (G.state === 'spring') {
      /* あたたまった つぼみ から順にひらく */
      for (k = 0; k < spots.length; k++) warm(spots[k].x, spots[k].y, spots[k].rate * dt);
      /* 季節がすすむと、さわっていない つぼみ も少しずつひらく */
      var pr = progress();
      if (G.t > 5) {
        G.passive += dt * (0.3 + pr * (G.idle < 6 ? 4.5 : 1.6));
        while (G.passive >= 1) { G.passive -= 1; openRandom(); }
        if (W.fg && W.rng() < dt * (0.05 + pr * 0.5)) S.fgOpenRandom(W.fg, W.rng);
      }
      if (pr >= 0.8) startFinale();
    } else if (G.state === 'finale') {
      var F = W.finale;
      while (F.ptr < F.list.length && F.list[F.ptr].t <= G.st) { openSite(F.list[F.ptr].i, (F.ptr % 6) !== 0); F.ptr++; }
      if (W.fg && G.st > 0.3) S.fgOpenAll(W.fg);
      if (G.st > 4.6) { setState('mankai'); G.swipeHint = 0; }
    } else if (G.state === 'mankai') {
      G.card = clamp(G.card + (G.st > 7 ? dt / 0.9 : -dt), 0, 1);
      emitPetals(dt);
    }

    /* 開花アニメ → おわったら枝のレイヤーへ焼きこむ */
    var B = T.boughs, b, an;
    for (b = 0; b < B.length; b++) {
      an = B[b].anim;
      for (k = an.length - 1; k >= 0; k--) {
        i = an[k]; T.at[i] += dt;
        if (T.at[i] >= 0.62) { S.stampSite(T, W.atlas, i); T.open[i] = 2; an[k] = an[an.length - 1]; an.pop(); }
      }
    }

    /* 風と ゆれ */
    var lively = G.state === 'mankai' ? 1 : G.state === 'finale' ? smooth(0.5, 4, G.st) : 0.22;
    if (S.windUpdate) {
      S.windUpdate(dt, lively);
      for (b = 1; b < B.length; b++) {
        var g = B[b];
        S.windAt(g.cxm, g.cym);
        var rx = g.cxm - g.px, ry = g.cym - g.py, rl = Math.sqrt(rx * rx + ry * ry) || 1;
        var w0 = 6.2832 * g.freq, kS = w0 * w0;
        var F2 = (rx * S.wy - ry * S.wx) / rl * 0.0052 * kS;
        g.av += (-kS * g.ang - 2 * 0.22 * w0 * g.av + F2) * dt;
        g.ang += g.av * dt;
        if (g.ang > 0.05) g.ang = 0.05; else if (g.ang < -0.05) g.ang = -0.05;
      }
    }
    if (W.fg) S.fgUpdate(W.fg, dt, G);
    if (W.petals) S.petalsUpdate(W.petals, dt);
    if (S.Audio) S.Audio.tick(dt, S.windLevel ? S.windLevel() : 0, G);
  }

  /* (x,y) のまわりの つぼみ をあたためる。あたたまりきったものからひらく */
  function warm(sx, sy, amt) {
    var T = W.tree, R2 = RADIUS * RADIUS, SX = T.SX, SY = T.SY, open = T.open, heat = T.heat, thr = T.thr, n = T.count, i;
    for (i = 0; i < n; i++) {
      if (open[i] !== 0) continue;
      var dx = SX[i] - sx; if (dx > RADIUS || dx < -RADIUS) continue;
      var dy = SY[i] - sy, d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      heat[i] += amt * (1 - d2 / R2);
      if (heat[i] >= thr[i]) openSite(i);
    }
    if (W.fg) S.fgWarm(W.fg, sx, sy, RADIUS + 20, amt);
  }
  function resetRun() {
    G.state = 'intro'; G.st = 0; G.t = 0; G.idle = 0; G.touched = false; G.passive = 0; G.card = 0; G.auto = 0; G.autoT = 0;
    for (var id in pointers) delete pointers[id];
  }

  function startFinale() {
    var T = W.tree, list = [], i, n = T.count;
    for (i = 0; i < n; i++) {
      if (T.open[i] !== 0) continue;
      var dx = T.SX[i] - G.lastX, dy = T.SY[i] - G.lastY;
      list.push({ i: i, t: 0.25 + Math.sqrt(dx * dx + dy * dy) / 330 + W.rng.range(0, 0.5) });
    }
    list.sort(function (a, b) { return a.t - b.t; });
    var mx = list.length ? list[list.length - 1].t : 1, sc = Math.min(1, 3.4 / mx);
    for (i = 0; i < list.length; i++) list[i].t *= sc;
    W.finale = { list: list, ptr: 0 };
    setState('finale');
    if (S.Audio) S.Audio.mankai();
    if (S.addGust) { S.addGust(W.treeX - 420, V.gy + 330, 1, 0.05, 1.6); }
  }

  /* ---------- 花びら ---------- */
  function emitPetals(dt) {
    if (!W.petals) return;
    var T = W.tree, P = W.petals, lv = S.windLevel ? S.windLevel() : 0.5;
    G.emit = (G.emit || 0) + dt * (5 + lv * 16) * (G.quality < 0.9 ? 0.7 : 1);
    while (G.emit >= 1) {
      G.emit -= 1;
      var r = W.rng();
      if (r < 0.7) {
        var s = W.rng.int(T.count);
        if (T.open[s] === 2) S.petalsSpawn(P, T.SX[s], T.SY[s], 0, 0, 0);
      } else if (r < 0.86) {
        S.petalsSpawn(P, W.rng.range(-80, V.VW * 0.9), -20, 1, 0, 0);
      } else if (r < 0.97) {
        if (W.fg) S.fgShed(W.fg, P, W.rng);
      } else {
        S.petalsSpawn(P, W.rng.range(-120, V.VW * 0.5), -70, 3, 0, 0);
      }
    }
  }
  function gustPetals(x, y, str) {
    if (!W.petals) return;
    var T = W.tree, n = 0, tries = 0, want = Math.round(str * 3.2);
    while (n < want && tries < 60) {
      tries++;
      var s = W.rng.int(T.count); if (T.open[s] !== 2) continue;
      var dx = T.SX[s] - x, dy = T.SY[s] - y;
      if (dx * dx + dy * dy > 190 * 190) continue;
      S.petalsSpawn(W.petals, T.SX[s], T.SY[s], 0, 0, 0); n++;
    }
    if (W.rng() < 0.3 * str) S.petalsSpawn(W.petals, x + W.rng.range(-160, 160), y + W.rng.range(-170, 60), 1, 0, 0);
    if (W.fg && W.rng() < 0.25 * str) S.fgShedNear(W.fg, x, y, W.petals, W.rng);
  }

  /* ---------- 描画 ---------- */
  function cardRect() {
    var w = 168, h = w * V.VH / V.VW, e = S.easeOutCubic(G.card);
    return [lerp(-w - 40, 26, e), V.VH - h - 30, w, h];
  }
  function draw() {
    drawWorld();
    drawUI();
    if (G.fade > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = G.fade; ctx.fillStyle = '#f7ecef'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1;
    }
  }
  /* はじめの姿を 1 枚とっておく (満開になったら「まえの写真」として見せる) */
  function captureShot() {
    drawWorld();
    var sw = 336, sh = Math.round(sw * V.VH / V.VW);
    W.shot = S.makeCanvas(sw, sh);
    var sx = W.shot.getContext('2d'); sx.imageSmoothingQuality = 'high';
    sx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, sw, sh);
  }
  function drawWorld() {
    var k = V.kk, sc = W.scene, T = W.tree, i;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sc.bg, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    var pr = progress();
    /* 木かげ: 花がふえるほど濃く */
    ctx.globalAlpha = 0.2 + 0.36 * pr;
    ctx.drawImage(sc.shadow, sc.shadowRect[0], sc.shadowRect[1], sc.shadowRect[2], sc.shadowRect[3]);
    ctx.globalAlpha = 1;
    if (W.petals) { S.petalsDrawGround(ctx, W.petals); S.petalsDraw(ctx, W.petals, 0); }
    S.drawTree(ctx, T, W.atlas, V.kk);
    ctx.drawImage(sc.skirt, sc.skirtRect[0], sc.skirtRect[1], sc.skirtRect[2], sc.skirtRect[3]);
    /* 花のまわりの光のにじみ */
    ctx.globalCompositeOperation = 'lighter';
    var swell = G.state === 'finale' ? Math.sin(Math.min(1, G.st / 4.6) * Math.PI) : 0;
    ctx.globalAlpha = 0.11 + 0.2 * swell;
    var cr = T.crown, gw = W.glow.width / V.VW, gh = W.glow.height / V.VH;
    ctx.drawImage(W.glow, cr[0] * gw, cr[1] * gh, cr[2] * gw, cr[3] * gh, cr[0], cr[1], cr[2], cr[3]);
    /* ひらいた瞬間の小さなきらめき */
    var B = T.boughs, bi, an, q, si, tt;
    for (bi = 0; bi < B.length; bi++) {
      an = B[bi].anim;
      for (q = 0; q < an.length; q++) {
        si = an[q]; tt = T.at[si] / 0.62;
        ctx.globalAlpha = 0.7 * (1 - tt) * (tt < 0.15 ? tt / 0.15 : 1);
        var ss = 10 + 14 * tt;
        ctx.drawImage(W.spark, T.SX[si] - ss, T.SY[si] - ss, ss * 2, ss * 2);
      }
    }
    /* あたたかい日ざし (ゆび・日だまり): 左上のお日さまから光のすじがのびて、あたった所があかるくなる */
    var sunX = V.VW * 0.05, sunY = V.gy - 10, mk = G.state === 'mankai' ? 0.4 : 1;
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < spots.length; i++) {
      var s = spots[i], r = RADIUS * (s.auto ? 1.35 : 1.2) * (1 + 0.035 * Math.sin(G.t * 3 + i));
      var dxs = s.x - sunX, dys = s.y - sunY, ds = Math.sqrt(dxs * dxs + dys * dys);
      /* 白くとばさないよう、金色をうすく重ねる (通常合成) + 中心だけ少し光をたす */
      ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(Math.atan2(dys, dxs));
      ctx.globalAlpha = 0.55 * s.a * mk;
      ctx.drawImage(W.beam, 0, -r * 1.15, ds + r * 0.5, r * 2.3);
      ctx.restore();
      ctx.globalAlpha = 0.8 * s.a * mk;
      ctx.drawImage(W.warm, s.x - r, s.y - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 * s.a * mk;
      ctx.drawImage(W.core, s.x - r * 0.5, s.y - r * 0.5, r, r);
      /* 光のつぶ (ひだまりの中で ふわふわ光る) */
      for (var m = 0; m < 9; m++) {
        var pa = m * 2.399 + i, pt = G.t * (0.35 + (m % 3) * 0.12) + m * 1.7;
        var rr2 = r * (0.25 + 0.6 * ((m * 0.618) % 1)), mxp = s.x + Math.cos(pa + pt * 0.6) * rr2, myp = s.y + Math.sin(pa * 1.3 + pt * 0.5) * rr2 * 0.9 - ((pt * 14) % 30);
        var ms = 5 + (m % 4) * 2.2;
        ctx.globalAlpha = s.a * mk * (0.35 + 0.4 * Math.sin(pt * 2.2 + m));
        if (ctx.globalAlpha > 0.02) ctx.drawImage(W.spark, mxp - ms, myp - ms, ms * 2, ms * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (W.petals) S.petalsDraw(ctx, W.petals, 1);
    if (W.fg) S.fgDraw(ctx, W.fg);
    if (W.petals) S.petalsDraw(ctx, W.petals, 2);

  }

  /* ---------- 文字のない あんない ---------- */
  function drawHand(x, y, s, press) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.18);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function shape() {
      ctx.beginPath();
      ctx.moveTo(-7, 2); ctx.lineTo(-7, -30); ctx.arc(0, -30, 7, Math.PI, 0); ctx.lineTo(7, -6);
      ctx.arc(14, -6, 7, Math.PI, 0); ctx.arc(27, -3, 6.5, Math.PI, 0); ctx.arc(39, 1, 6, Math.PI, 0);
      ctx.lineTo(45, 22); ctx.quadraticCurveTo(44, 46, 22, 48); ctx.quadraticCurveTo(2, 48, -10, 30);
      ctx.lineTo(-22, 12); ctx.quadraticCurveTo(-26, 4, -19, 1); ctx.quadraticCurveTo(-13, -1, -7, 8); ctx.closePath();
    }
    ctx.translate(0, press * 3);
    ctx.fillStyle = 'rgba(80,40,60,0.18)'; ctx.translate(3, 5); shape(); ctx.fill(); ctx.translate(-3, -5);
    shape(); ctx.fillStyle = '#fffaf6'; ctx.fill(); ctx.strokeStyle = '#e88fb0'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }
  function drawUI() {
    var show = 0, hx, hy, press = 0;
    if (G.state === 'spring' && !G.touched && G.t > 2.2) {
      /* ゆびで木にさわる あんない */
      var ph = (G.t - 2.2) % 3.2;
      show = smooth(0, 0.4, ph) * (1 - smooth(2.7, 3.2, ph));
      var e = smooth(0.2, 1.2, ph);
      hx = W.treeX - 150 + e * 40; hy = V.gy + 430 - e * 46;
      press = smooth(1.0, 1.3, ph);
      if (press > 0 && show > 0) {
        var rr = ((ph - 1.1) % 1.0) / 1.0;
        if (rr > 0) {
          ctx.globalAlpha = show * (1 - rr) * 0.8; ctx.strokeStyle = '#fff6da'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.arc(hx, hy - 52, 14 + rr * 46, 0, 6.2832); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = show * press * 0.55;
        ctx.drawImage(W.warm, hx - 90, hy - 52 - 90, 180, 180);
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (G.state === 'mankai' && G.st > 3 && G.idle > 6 && G.card < 1.01) {
      /* ゆびを横にすべらせて 風をおこす あんない */
      var ph2 = (G.st - 3) % 4;
      if (G.swipeHint < 3) {
        show = smooth(0, 0.4, ph2) * (1 - smooth(2.2, 2.7, ph2));
        var e2 = S.easeInOut(clamp((ph2 - 0.4) / 1.5, 0, 1));
        hx = W.treeX - 190 + e2 * 330; hy = V.gy + 500 - Math.sin(e2 * 3.14) * 40; press = 1;
        ctx.globalAlpha = show * 0.7; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        for (var q = 0; q < 3; q++) {
          var x0 = hx - 40 - q * 26 - e2 * 30, yy = hy - 62 + q * 16 + Math.sin(e2 * 3.14) * 6;
          ctx.beginPath(); ctx.moveTo(x0, yy); ctx.quadraticCurveTo(x0 - 30, yy - 5, x0 - 64 * e2, yy + 2); ctx.stroke();
        }
        if (ph2 > 3.9) G.swipeHint += 1;
      }
    }
    if (show > 0.01) { ctx.globalAlpha = show; drawHand(hx, hy, 1.25, press); }
    ctx.globalAlpha = 1;

    /* 「まえの写真」: 花の少なかった はじめの木。タップで はじめから */
    if (G.card > 0.01 && W.shot) {
      var c = cardRect(), b = 9, wob = Math.sin(G.t * 1.4) * 0.012;
      ctx.save(); ctx.translate(c[0] + c[2] / 2, c[1] + c[3] / 2); ctx.rotate(-0.055 + wob);
      ctx.fillStyle = 'rgba(60,30,50,0.22)'; ctx.fillRect(-c[2] / 2 - b + 4, -c[3] / 2 - b + 7, c[2] + b * 2, c[3] + b * 2);
      ctx.fillStyle = '#fffdf8'; ctx.fillRect(-c[2] / 2 - b, -c[3] / 2 - b, c[2] + b * 2, c[3] + b * 2);
      ctx.drawImage(W.shot, -c[2] / 2, -c[3] / 2, c[2], c[3]);
      ctx.strokeStyle = 'rgba(120,90,100,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(-c[2] / 2, -c[3] / 2, c[2], c[3]);
      /* くるりと もどる矢印 */
      var ax = c[2] / 2 - 6, ay = -c[3] / 2 + 4, pul = 1 + 0.06 * Math.sin(G.t * 3);
      ctx.translate(ax, ay); ctx.scale(pul, pul);
      ctx.fillStyle = '#ee7fa6'; ctx.beginPath(); ctx.arc(0, 0, 21, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 10.5, -0.4, 4.3); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(15.5, -9.5); ctx.lineTo(3.5, -9); ctx.lineTo(11, 1.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- ループ ---------- */
  var last = 0, slow = 0, frames = 0, acc = 0, gov = { lock: false, check: 0, before: 0 };
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.25) dt = 0.016;     /* タブ復帰など */
    /* 重いときは描画解像度を一段さげる。下げても速くならない場合 (省電力モードで 30fps 固定など) は元にもどす */
    acc += dt; frames++;
    if (frames >= 90) {
      var avg = acc / frames; acc = 0; frames = 0;
      G.avgMs = avg * 1000;
      if (!gov.lock && G.state !== 'load' && G.t > 4) {
        if (gov.check > 0) {
          if (--gov.check === 0) {
            if (avg > gov.before * 0.88) { G.quality = 1; gov.lock = true; applyCanvasSize(); }
            else gov.before = avg;
          }
        } else if (avg > 0.0215) {
          if (++slow >= 2 && G.quality > 0.7) {
            gov.before = avg; gov.check = 2; slow = 0;
            G.quality = G.quality > 0.9 ? 0.82 : 0.68; applyCanvasSize();
          }
        } else slow = 0;
      }
    }
    if (dt > 0.034) dt = 0.034;
    update(dt);
    draw();
  }

  var resizeT = 0;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var ow = V.cssW, oh = V.cssH;
      computeView();
      if (Math.abs(V.cssW - ow) < 2 && Math.abs(V.cssH - oh) < 2) return;
      /* つくりなおして、咲いた分をそのまま戻す */
      var oldW = W, oldT = W.tree, oldF = W.fg, st = G.state, stt = G.st, tt = G.t, i;
      W = null;
      build(G.seed);
      for (i = 0; i < W.tree.count && i < oldT.count; i++) if (oldT.open[i] !== 0) { W.tree.open[i] = 2; W.tree.opened++; S.stampSite(W.tree, W.atlas, i); W.glowCtx.drawImage(W.dot, W.tree.SX[i] / 6 - 5.5, W.tree.SY[i] / 6 - 5.5, 11, 11); }
      if (W.fg && oldF) S.fgRestore(W.fg, oldF);
      dispose(oldW);
      if (st === 'finale') { st = 'spring'; }
      G.state = st; G.st = stt; G.t = tt;
    }, 220);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  document.addEventListener('visibilitychange', function () { if (S.Audio) S.Audio.visible(!document.hidden); });

  /* テスト用の のぞき窓 */
  S.debug = {
    V: V, world: function () { return W; }, progress: function () { return W ? progress() : 0; },
    openFraction: function (f) { var n = Math.floor(W.tree.count * f), c = 0; while (W.tree.opened < n && c++ < 99999) openRandom(); },
    step: function (sec) { var n = Math.round(sec * 60); for (var i = 0; i < n; i++) update(1 / 60); draw(); },
    update: function (dt) { update(dt); }, draw: function () { draw(); }
  };

  computeView();
  setTimeout(function () {
    build(G.seed); resetRun();
    requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
  }, 30);
})();
