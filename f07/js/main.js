/* さくら まんかい — 進行・入力・描画ループ
   あそび: ゆびでさわると春のあたたかい日ざしがあたり、そこから つぼみが次々ひらく。
           (さわらなくても、しばらくすると日だまりが木の上をゆっくり動いて咲きはじめる)
           つぼみの約8割がひらくと「満開」。そのあとは ゆびで風をおこして花びらを舞わせる。
   拡充 (IDEAS.md 共通の土台 + 案1 + 案4):
     - さわり方 (なでる/ちょん/ながおし/ぐるぐる・2本指) で、木の左・てっぺん・右の花の色がかわる
     - 前回とちがう色で咲かせると「まぜ色」が見つかり、丘に苗木が植わる。苗木は日ごとに育って咲く
     - 満開のあと、しぐさで花びらを地面の形にする。形は次の日に花だんになる。花の山は花かごへ
     - 世界は端末に保存され、次に開いたときも残る。写真はアルバムのひもにたまる */
(function () {
  'use strict';
  var S = window.SAKURA;
  var clamp = S.clamp, lerp = S.lerp, smooth = S.smooth;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var Q = S.Q;
  var WD = S.World;

  var V = {};            /* 画面まわり */
  var W = null;          /* 世界 (木・背景・手前の枝・花びら) */
  var G = {              /* 進行 */
    state: 'load', t: 0, st: 0, seed: Q.seed ? +Q.seed : 20260403,
    idle: 0, touched: false, fade: 1, quality: 1, restart: null,
    passive: 0, lastX: 0, lastY: 0, card: 0, swipeHint: 0,
    tally: null, areaFirst: [], areaOpen: [0, 0, 0], handOpened: 0, finKind: 'wave', mono: -1,
    roundDone: false, cherried: false, photoId: 0, hintN: 0, reset: 0
  };
  S.game = G;
  var pointers = {}, spots = [], falling = [];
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
    if (w.atlases) for (i = 0; i < w.atlases.length; i++) list.push(w.atlases[i].canvas);
    if (w.tree) for (i = 0; i < w.tree.boughs.length; i++) list.push(w.tree.boughs[i].canvas);
    if (w.fg) { list.push(w.fg.branch, w.fg.glint); for (i = 0; i < w.fg.clusters.length; i++) list.push(w.fg.clusters[i].sprite); }
    if (w.petals) {
      list.push(w.petals.ground, w.petals.blur);
      for (i = 0; i < w.petals.big.length; i++) list = list.concat(w.petals.big[i], w.petals.small[i]);
    }
    for (i = 0; i < list.length; i++) if (list[i]) { list[i].width = 0; list[i].height = 0; }
  }
  function build(seed) {
    var t0 = performance.now();
    dispose(W);
    W = { seed: seed };
    W.treeX = V.VW / 2 + 30; W.treeY = V.gy + 748;
    WD.anchor = { tx: W.treeX, gy: V.gy, VW: V.VW, VH: V.VH };
    W.scene = S.buildScene(V, seed, W.treeX, W.treeY);
    W.atlases = [];
    for (var p = 0; p < 4; p++) W.atlases.push(S.buildClusterAtlas(V.k, 99, p));
    W.atlas = W.atlases[0];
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
    var T = W.tree, n = T.count, rng = S.makeRng(seed + 77 + WD.data.rounds * 7919), i;
    W.closed = new Int32Array(n); for (i = 0; i < n; i++) W.closed[i] = i;
    for (i = n - 1; i > 0; i--) { var j = rng.int(i + 1), tmp = W.closed[i]; W.closed[i] = W.closed[j]; W.closed[j] = tmp; }
    W.closedPtr = 0; W.rng = rng;
    W.finale = null; W.shot = null;
    /* 木の区分 (ひだり / てっぺん / みぎ) */
    W.areaCount = [0, 0, 0]; W.areaCenter = [[0, 0], [0, 0], [0, 0]];
    for (i = 0; i < n; i++) { var a = T.area[i]; W.areaCount[a]++; W.areaCenter[a][0] += T.SX[i]; W.areaCenter[a][1] += T.SY[i]; }
    for (i = 0; i < 3; i++) { W.areaCenter[i][0] /= Math.max(1, W.areaCount[i]); W.areaCenter[i][1] /= Math.max(1, W.areaCount[i]); }
    spots.length = 0; falling.length = 0;
    S.Art.init(V, W, W.petals);
    S.Art.palAt = palAt;
    S.Hill.build(V, W);
    S.Album.init(V);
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

  /* ---------- 木の区分と色 (案1) ---------- */
  function newTally() { return [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; }
  function areaOfX(x) { var dx = x - W.treeX; return dx < -150 ? 0 : dx > 150 ? 2 : 1; }
  function inCrown(x, y) { return y < W.treeY - 170 && y > V.gy + 60 && Math.abs(x - W.treeX) < 640; }
  /* その区分でいちばん多く使ったしぐさの色。さわっていなければ いつもの色 (0) */
  function areaColor(a) {
    var t = G.tally[a], best = 0, bv = 0;
    for (var c = 0; c < 4; c++) if (t[c] > bv) { bv = t[c]; best = c; }
    return bv >= 0.45 ? best : 0;
  }
  function areaTouched(a) { var t = G.tally[a]; return Math.max(t[0], t[1], t[2], t[3]) >= 0.45; }
  /* 指のしぐさ → 色: 0 なでる / 1 ちょん / 2 ながおし / 3 ぐるぐる・2本指 */
  function classOf(P) {
    if (P.multi || P.swirl) return 3;
    if (P.press) return 2;
    if (P.moved >= 18) return 0;
    return 1;
  }
  function palAt(x) {
    var T = W.tree, r = W.rng;
    for (var k = 0; k < 20; k++) { var s = r.int(T.count); if (T.open[s] === 2 && Math.abs(T.SX[s] - x) < 160) return T.SP[s]; }
    return areaColor(areaOfX(x));
  }

  /* ---------- 房をひらく ---------- */
  /* pal: 色 (負なら その区分の色)。own: ひらかせた指 (色は指をはなすまでに決まる) */
  function openSite(i, quiet, pal, own) {
    var T = W.tree;
    if (T.open[i] !== 0) return false;
    T.open[i] = 1; T.at[i] = 0; T.opened++;
    T.SP[i] = pal === undefined || pal < 0 ? areaColor(T.area[i]) : pal;
    T.own[i] = own === undefined ? -1 : own;
    if (own !== undefined && own >= 0) G.handOpened++;
    var a = T.area[i];
    G.areaOpen[a]++;
    if (G.areaFirst.indexOf(a) < 0 && G.areaOpen[a] >= W.areaCount[a] * 0.5) G.areaFirst.push(a);
    T.boughs[T.SG[i]].anim.push(i);
    var gc = W.glowCtx;
    gc.drawImage(W.dot, T.SX[i] / 6 - 5.5, T.SY[i] / 6 - 5.5, 11, 11);
    if (!quiet && S.Audio) S.Audio.pop(1 - (T.SY[i] - V.gy) / 834, false);
    return true;
  }
  function openRandom() {
    var T = W.tree, n = T.count;
    while (W.closedPtr < n && T.open[W.closed[W.closedPtr]] !== 0) W.closedPtr++;
    if (W.closedPtr < n) { openSite(W.closed[W.closedPtr], false, -1); return true; }
    return false;
  }
  function progress() { return W.tree.opened / W.tree.count; }

  function setState(s) { G.state = s; G.st = 0; }

  /* ---------- 入力 ---------- */
  function toV(e) { return [e.clientX / V.scale, e.clientY / V.scale]; }
  function cornerOf(x, y) {
    var m = 74;
    if (x < m && y < m) return 1; if (x > V.VW - m && y < m) return 2;
    if (x < m && y > V.VH - m) return 3; if (x > V.VW - m && y > V.VH - m) return 4;
    return 0;
  }
  function onUI(x, y) {
    if (S.Album.zoom) return true;
    var d = WD.data;
    if (d.album.length && x > V.VW - 600 && y < 116) return true;
    if (G.state === 'mankai' && G.card > 0.9) { var c = cardRect(); if (x > c[0] - 14 && x < c[0] + c[2] + 14 && y > c[1] - 14 && y < c[1] + c[3] + 14) return true; }
    return false;
  }
  function onDown(e) {
    e.preventDefault();
    if (S.Audio) S.Audio.unlock();
    var p = toV(e);
    var P = pointers[e.pointerId] = { id: e.pointerId, x: p[0], y: p[1], px: p[0], py: p[1], sx: p[0], sy: p[1], vx: 0, vy: 0, t0: G.t, moved: 0, still: 0, a: 0, gustT: 0,
      turn: 0, la: null, lx: p[0], ly: p[1], path: [[p[0], p[1]]], press: false, swirl: false, multi: false, hand: null, ui: onUI(p[0], p[1]), corner: cornerOf(p[0], p[1]), done: false };
    G.idle = 0; G.touched = true;
    var n = 0; for (var id in pointers) if (!pointers[id].ui) n++;
    if (n >= 2) for (id in pointers) pointers[id].multi = true;
    /* ちょんと さわっただけでも、すぐ近くの つぼみ はひらく */
    if (G.state === 'spring' && W && !P.ui) warm(p[0], p[1], 0.6, P);
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
  }
  function onMove(e) {
    var P = pointers[e.pointerId]; if (!P) return;
    e.preventDefault();
    var p = toV(e);
    P.moved += Math.abs(p[0] - P.x) + Math.abs(p[1] - P.y);
    P.x = p[0]; P.y = p[1]; G.idle = 0;
    var sd = Math.sqrt((P.x - P.sx) * (P.x - P.sx) + (P.y - P.sy) * (P.y - P.sy));
    if (sd > P.still) P.still = sd;
    /* 向きの回転をためる (ぐるぐる) */
    var dx = P.x - P.lx, dy = P.y - P.ly;
    if (dx * dx + dy * dy >= 49) {
      var a = Math.atan2(dy, dx);
      if (P.la !== null) {
        var da = a - P.la; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832;
        if (Math.abs(da) < 2.4) P.turn += da;
      }
      P.la = a; P.lx = P.x; P.ly = P.y;
      if (P.path.length < 48) P.path.push([P.x, P.y]);
      else { P.path.splice(1, 1); P.path.push([P.x, P.y]); }
    }
    if (Math.abs(P.turn) > 9.4) P.swirl = true;
  }
  function onUp(e) {
    var P = pointers[e.pointerId]; if (!P) return;
    e.preventDefault();
    delete pointers[e.pointerId];
    var tap = P.moved < 18 && G.t - P.t0 < 0.6;
    if (P.ui) { if (tap) uiTap(P.x, P.y); return; }
    if (G.state === 'spring' && tap && inCrown(P.x, P.y)) G.tally[areaOfX(P.x)][1] += 0.6;
    if (G.state === 'mankai') endGesture(P, tap);
    else if (tap) onTap(P.x, P.y);
  }
  canvas.addEventListener('pointerdown', onDown, { passive: false });
  canvas.addEventListener('pointermove', onMove, { passive: false });
  canvas.addEventListener('pointerup', function (e) { if (S.Audio) S.Audio.unlock(); onUp(e); }, { passive: false });
  canvas.addEventListener('pointercancel', onUp, { passive: false });
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });

  function uiTap(x, y) {
    if (S.Album.hit(x, y, G)) return;
    if (G.state !== 'mankai') return;
    /* 「まえの写真」をタップ → いまの景色をアルバムへ、はじめから */
    var c = cardRect();
    if (G.card > 0.9 && x > c[0] - 14 && x < c[0] + c[2] + 14 && y > c[1] - 14 && y < c[1] + c[3] + 14) {
      if (!G.restart) {
        takePhoto();
        G.restart = { t: 0, phase: 0 }; if (S.Audio) S.Audio.pop(0.8, true);
      }
    }
  }
  function takePhoto() {
    if (G.photoId) WD.dropPhotoById(G.photoId);
    drawWorld();
    var it = S.Album.capture(canvas);
    G.photoId = it.id;
  }
  function onTap(x, y) {
    if (G.state !== 'mankai') return;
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
        S.petalsSpawn(W.petals, T.SX[s], T.SY[s], 0, W.rng.range(-0.3, 0.3), W.rng.range(-0.2, 0.3), T.SP[s]); n++;
      }
      if (W.fg) S.fgShake(W.fg, x, y, W.petals, W.rng);
    }
    if (S.Audio) S.Audio.pop(1 - (y - V.gy) / 834, false);
  }

  /* ---------- 満開のあとの しぐさ (案4) ---------- */
  function heartPartner(P) {
    for (var id in pointers) { var Q2 = pointers[id]; if (Q2 !== P && !Q2.ui && !Q2.done && Math.abs(Q2.t0 - P.t0) < 0.5) return Q2; }
    return null;
  }
  function mankaiGestures(dt) {
    var id, P;
    for (id in pointers) {
      P = pointers[id];
      if (P.ui || P.done) continue;
      var age = G.t - P.t0;
      if (P.hand) { if (P.hand.type === 'heart') { if (P.mate && pointers[P.mate.id]) S.Art.hoverMove(P.hand, P.x, P.y, P.mate.x, P.mate.y); } else S.Art.hoverMove(P.hand, P.x, P.y); continue; }
      /* 2本の指: ハート */
      var mate = P.multi && age > 0.25 ? heartPartner(P) : null;
      if (mate && G.t - mate.t0 > 0.25 && !mate.hand) {
        var h = S.Art.hoverStart('heart', P.x, P.y, mate.x, mate.y);
        P.hand = mate.hand = h; P.mate = mate; mate.mate = P;
        continue;
      }
      if (P.multi) continue;
      if (P.swirl) { P.hand = S.Art.hoverStart('ring', P.x, P.y); continue; }
      if (age >= 0.9 && P.still < 30) { P.press = true; P.hand = S.Art.hoverStart('mound', P.x, P.y); }
    }
  }
  function endGesture(P, tap) {
    if (P.done) return;
    P.done = true;
    if (P.hand) {
      var h = P.hand;
      if (P.mate) { P.mate.done = true; P.mate.hand = null; }
      if (h.type === 'mound') { careOrMound(h, P.x, P.y); return; }
      S.Art.hoverEnd(h);
      return;
    }
    if (tap) { mankaiTap(P.x, P.y); return; }
    /* 地面をなでた → 花の道 */
    if (P.moved >= 90 && !P.multi) {
      var inG = 0;
      for (var i = 0; i < P.path.length; i++) if (S.Art.inGround(P.path[i][1])) inG++;
      if (inG >= P.path.length * 0.6 && P.path.length >= 3) S.Art.line(P.path);
    }
  }
  /* 花の山: 苗木や花だんの上なら お世話、それ以外は地面の形 */
  function careOrMound(h, x, y) {
    var g = S.Art.ground(x, y, 20);
    var e = S.Hill.sapAt(g[0], g[1], 14) || S.Hill.sapAt(x, y, 0);
    if (e && WD.canCare(e.d)) {
      S.Art.hoverEnd(h, { careAt: [e.x, e.y + 2] });
      S.Hill.later(1.0, function () { doCare(e); });
      return;
    }
    var b = S.Hill.bedAt(g[0], g[1]);
    if (b && WD.canCareBed(b)) {
      var c = S.Hill.bedCenter(b);
      S.Art.hoverEnd(h, { careAt: c });
      S.Hill.later(1.1, function () { WD.careBed(b); S.Hill.bakeBeds(); S.Hill.spark(c[0], c[1] - 6, 16, 'glow'); if (S.Audio) S.Audio.grow(); });
      return;
    }
    S.Art.hoverEnd(h);
  }
  function doCare(e) {
    if (!WD.canCare(e.d)) return;
    var grew = WD.care(e.d);
    if (grew) { S.Hill.grow(e.d); if (S.Audio) S.Audio.grow(); }
    var nf = WD.lastFound || [];
    for (var i = 0; i < nf.length; i++) { S.Album.popSocket(nf[i]); if (S.Audio) S.Audio.discover(i); }
  }
  function mankaiTap(x, y) {
    /* さくらんぼ */
    if (W.fg && W.fg.cherries.length) {
      var cp = S.fgTakeCherry(W.fg, x, y);
      if (cp) { falling.push({ x: cp[0], y: cp[1], vx: W.rng.range(-30, 30), vy: -60, t: 0, b: 0, gy: Math.min(V.VH - 30, V.gy + 790 + W.rng.range(-10, 20)) }); if (S.Audio) S.Audio.pop(0.9, true); return; }
    }
    /* 花の山 → 花かごへ */
    var r = S.Art.moundAt(x, y);
    if (r) {
      var tk = S.Art.take(r);
      S.Album.toBasket(tk.x, tk.y, tk.units, tk.pal);
      if (S.Audio) S.Audio.collect();
      S.Hill.later(0.95, function () {
        var made = WD.addBasket(tk.units);
        if (made >= 0) craftMade(made);
      });
      return;
    }
    /* 咲いている苗木は ゆれて花びらをこぼす */
    var e = S.Hill.sapAt(x, y, 0);
    if (e && e.stage >= 2) { e.av += (x < e.x ? 1 : -1) * 2.5; if (S.Audio) S.Audio.pop(0.5, false); return; }
    if (S.Art.inGround(y)) { S.Art.sakura(x, y); return; }
    shake(x, y, 1);
  }
  /* 花かごがいっぱいになって、かざりができた */
  function craftMade(m) {
    var b = S.Album.basketPos(), to;
    if (m === 0) to = WD.toScreen(-150, 786);
    else if (m === 1) to = W.fg && W.fg.main ? [W.fg.main[21].x, W.fg.main[21].y + 40] : [300, 200];
    else if (m === 2) to = [V.VW - 300, 40];
    else to = WD.toScreen(196, 800);
    if (S.Audio) S.Audio.craft();
    S.Hill.flight(b[0], b[1] - 20, to[0], to[1], 1.3, 0, function () {
      WD.shownCrafts = Math.max(WD.shownCrafts, m + 1);
      if (m === 0 || m === 3) S.Hill.bakeBeds();
      S.Hill.spark(to[0], to[1], 18, 'pink');
      if (S.Audio) S.Audio.plant();
    });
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
        if (G.restart.newWorld) { G.seed = WD.data.seed; }
        startRound();
        G.restart = null; G.fade = 1;
        return;
      }
    } else if (G.fade > 0) G.fade = Math.max(0, G.fade - dt / 1.4);

    /* ゆびの位置 = あたたかい日ざし */
    spots.length = 0;
    var corners = [];
    for (id in pointers) {
      P = pointers[id];
      if (P.corner && G.t - P.t0 > 0 && P.still < 40) corners.push(P);
      if (P.ui) continue;
      var vx = (P.x - P.px) / Math.max(dt, 0.004), vy = (P.y - P.py) / Math.max(dt, 0.004);
      P.vx += (vx - P.vx) * 0.35; P.vy += (vy - P.vy) * 0.35; P.px = P.x; P.py = P.y;
      P.a = Math.min(1, P.a + dt * 5);
      if (G.state === 'spring' && !P.press && G.t - P.t0 >= 0.45 && P.still < 30) P.press = true;
      spots.push({ x: P.x, y: P.y, a: P.a, rate: 0.9, P: P });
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
      /* 春: さわり方を区分ごとにかぞえる */
      if (G.state === 'spring' && inCrown(P.x, P.y)) {
        var cls = classOf(P);
        if (cls !== 1) G.tally[areaOfX(P.x)][cls] += dt * (cls === 0 ? 1 : 1.2);
      }
      /* 苗木に光をあてる → お世話 (その日の分だけ育つ) / 花の木なら早めに咲く */
      if (G.state === 'spring' || G.state === 'mankai') {
        var e = S.Hill.sapAt(P.x, P.y, 6);
        if (e && G.state === 'spring') {
          e.warm += dt;
          if (e.warm > 1.0) { e.warm = -99; if (WD.canCare(e.d)) doCare(e); else S.Hill.bloomNow(e); }
        }
      }
    }
    resetCheck(corners, dt);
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
      for (k = 0; k < spots.length; k++) warm(spots[k].x, spots[k].y, spots[k].rate * dt, spots[k].P);
      /* 季節がすすむと、さわっていない つぼみ も少しずつひらく */
      var pr = progress();
      if (G.t > 5) {
        G.passive += dt * (0.3 + pr * (G.idle < 6 ? 4.5 : 1.6));
        while (G.passive >= 1) { G.passive -= 1; openRandom(); }
        if (W.fg && W.rng() < dt * (0.05 + pr * 0.5)) S.fgOpenRandom(W.fg, W.rng, 0);
      }
      if (pr >= 0.8) startFinale();
    } else if (G.state === 'finale') {
      var F = W.finale;
      while (F.ptr < F.list.length && F.list[F.ptr].t <= G.st) {
        var fi = F.list[F.ptr].i;
        openSite(fi, (F.ptr % 6) !== 0, -1);
        if (G.finKind === 'burst' && F.ptr % 9 === 0) S.Hill.spark(T.SX[fi], T.SY[fi], 3, 'pink');
        F.ptr++;
      }
      if (W.fg && G.st > 0.3) S.fgOpenAll(W.fg, G.mono >= 0 ? G.mono : 0);
      if (G.st > F.dur) { setState('mankai'); G.swipeHint = 0; endRound(); }
    } else if (G.state === 'mankai') {
      G.card = clamp(G.card + (G.st > 7 ? dt / 0.9 : -dt), 0, 1);
      emitPetals(dt);
      mankaiGestures(dt);
      /* さくらんぼ (丘の品種が3つ以上) */
      if (!G.cherried && G.st > 22 && W.fg && WD.varieties() >= 3) { G.cherried = true; S.fgGrowCherries(W.fg, 3 + W.rng.int(3), W.rng); }
    }

    /* 開花アニメ → おわったら枝のレイヤーへ焼きこむ。指でひらいた房は、指のしぐさで色が決まる */
    var B = T.boughs, b, an;
    for (b = 0; b < B.length; b++) {
      an = B[b].anim;
      for (k = an.length - 1; k >= 0; k--) {
        i = an[k]; T.at[i] += dt;
        if (T.own[i] >= 0) { var op = pointers[T.own[i]]; if (op) T.SP[i] = classOf(op); }
        if (T.at[i] >= 0.62) { T.own[i] = -1; S.stampSite(T, W.atlases, i); T.open[i] = 2; an[k] = an[an.length - 1]; an.pop(); }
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
    if (W.fg) { S.fgUpdate(W.fg, dt, G); S.fgCherryUpdate(W.fg, dt); }
    if (W.petals) S.petalsUpdate(W.petals, dt);
    S.Art.update(dt);
    S.Hill.update(dt);
    S.Album.update(dt);
    updateFalling(dt);
    /* お世話できる苗木の しるし */
    for (i = 0; i < S.Hill.saps.length; i++) {
      var se = S.Hill.saps[i], want = (G.idle > 3 && (G.state === 'spring' || G.state === 'mankai') && WD.canCare(se.d)) ? 1 : 0;
      se.hint += (want - se.hint) * Math.min(1, dt * 2);
      if (se.warm < 0 && G.state === 'mankai') se.warm = 0;
    }
    WD.tick(dt);
    if (S.Audio) S.Audio.tick(dt, S.windLevel ? S.windLevel() : 0, G);
  }

  /* ---------- 保護者むけ: 2つのすみを同時に5秒ながおし → 世界をはじめから ---------- */
  function resetCheck(corners, dt) {
    var ok = false;
    if (corners.length >= 2 && corners[0].corner !== corners[1].corner) ok = true;
    G.reset = ok ? G.reset + dt : 0;
    G.resetPts = ok ? [[corners[0].x, corners[0].y], [corners[1].x, corners[1].y]] : null;
    if (G.reset >= 5 && !G.restart) {
      G.reset = 0;
      for (var id in pointers) pointers[id].done = true;
      WD.reset((G.seed * 1103515245 + 12345) >>> 0);
      G.photoId = 0;
      G.restart = { t: 0, phase: 0, newWorld: true };
    }
  }

  /* (x,y) のまわりの つぼみ をあたためる。あたたまりきったものからひらく。P: 指 (なければ自動の日だまり) */
  function warm(sx, sy, amt, P) {
    var T = W.tree, R2 = RADIUS * RADIUS, SX = T.SX, SY = T.SY, open = T.open, heat = T.heat, thr = T.thr, n = T.count, i;
    var pal = P ? classOf(P) : -1, own = P ? P.id : undefined;
    for (i = 0; i < n; i++) {
      if (open[i] !== 0) continue;
      var dx = SX[i] - sx; if (dx > RADIUS || dx < -RADIUS) continue;
      var dy = SY[i] - sy, d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      heat[i] += amt * (1 - d2 / R2);
      if (heat[i] >= thr[i]) openSite(i, false, pal, own);
    }
    if (W.fg) S.fgWarm(W.fg, sx, sy, RADIUS + 20, amt, P ? pal : 0, !!P);
  }
  function resetRun() {
    G.state = 'intro'; G.st = 0; G.t = 0; G.idle = 0; G.touched = false; G.passive = 0; G.card = 0; G.auto = 0; G.autoT = 0;
    G.tally = newTally(); G.areaFirst = []; G.areaOpen = [0, 0, 0]; G.handOpened = 0; G.finKind = 'wave'; G.mono = -1;
    G.roundDone = false; G.cherried = false; G.photoId = 0; G.hintN = 0;
    for (var id in pointers) delete pointers[id];
  }
  /* 1回の春をはじめる: 日づけをたしかめ、ひと晩で変わった所を「おはよう」で見せる */
  function startRound() {
    WD.refreshDay();
    var rev = WD.advance();
    resetRun();
    build(G.seed);
    var t = 0.9, n = 0;
    for (var i = 0; i < rev.length; i++) {
      (function (r, delay, idx) {
        if (r.kind === 'sap') S.Hill.holdOld(r.ref, r.from);
        S.Hill.later(delay, function () {
          if (S.Audio) S.Audio.ohayo(idx);
          if (r.kind === 'sap') S.Hill.revealSap(r.ref);
          else if (r.kind === 'bed') { var c = S.Hill.bedCenter(r.ref); S.Hill.spark(c[0], c[1] - 4, 14, 'glow'); }
          else if (r.kind === 'found') for (var j = 0; j < r.cols.length; j++) S.Album.popSocket(r.cols[j]);
        });
      })(rev[i], t, n);
      t += 0.55; n++;
    }
  }

  /* ---------- 満開 (案1: 咲かせ方で3通り) ---------- */
  function startFinale() {
    var T = W.tree, list = [], i, n = T.count;
    var handShare = G.handOpened / Math.max(1, T.opened);
    /* はやい (約30秒以内) = はじける / ふつう = 波 / ゆっくり・おまかせ = お日さまの光 */
    G.finKind = handShare < 0.2 || G.t > 80 ? 'glow' : G.t <= 30 ? 'burst' : 'wave';
    /* 3つの区分を同じしぐさで咲かせた → ひといろの木 */
    var c0 = areaColor(0);
    G.mono = areaTouched(0) && areaTouched(1) && areaTouched(2) && areaColor(1) === c0 && areaColor(2) === c0 ? c0 : -1;
    /* 区分が咲きそろった順番 (まだの区分は、ひらいた割合の多い順) */
    var order = G.areaFirst.slice(), rest = [0, 1, 2].filter(function (a) { return order.indexOf(a) < 0; });
    rest.sort(function (a, b) { return G.areaOpen[b] / W.areaCount[b] - G.areaOpen[a] / W.areaCount[a]; });
    order = order.concat(rest);
    if (!G.areaFirst.length && G.touched) { var la = areaOfX(G.lastX); order.splice(order.indexOf(la), 1); order.unshift(la); }
    G.order = order;
    var rank = [0, 0, 0]; rank[order[0]] = 0; rank[order[1]] = 1; rank[order[2]] = 2;
    var first = order[0];
    var ox = W.areaCenter[first][0], oy = W.areaCenter[first][1];
    var sunX = V.VW * 0.05, sunY = V.gy - 10;
    for (i = 0; i < n; i++) {
      if (T.open[i] !== 0) continue;
      var t;
      if (G.finKind === 'glow') { var gx = T.SX[i] - sunX, gyy = T.SY[i] - sunY; t = 0.3 + Math.sqrt(gx * gx + gyy * gyy) / 1250 * 3.6 + W.rng.range(0, 0.3); }
      else if (G.finKind === 'burst') { var bx = T.SX[i] - ox, by = T.SY[i] - oy; t = 0.05 + W.rng.range(0, 1.0) + Math.sqrt(bx * bx + by * by) / 1400 + rank[T.area[i]] * 0.3; }
      else { var dx = T.SX[i] - ox, dy = T.SY[i] - oy; t = 0.25 + Math.sqrt(dx * dx + dy * dy) / 330 + W.rng.range(0, 0.5) + rank[T.area[i]] * 0.6; }
      list.push({ i: i, t: t });
    }
    list.sort(function (a, b) { return a.t - b.t; });
    var lim = G.finKind === 'burst' ? 1.6 : G.finKind === 'glow' ? 4.2 : 3.4;
    var mx = list.length ? list[list.length - 1].t : 1, sc = Math.min(1, lim / mx);
    for (i = 0; i < list.length; i++) list[i].t *= sc;
    W.finale = { list: list, ptr: 0, dur: G.finKind === 'burst' ? 3.0 : G.finKind === 'glow' ? 5.2 : 4.6, ox: ox, oy: oy };
    setState('finale');
    if (S.Audio) S.Audio.mankai(G.finKind, G.finKind === 'glow' ? 1 : order);
    if (S.addGust) { S.addGust(W.treeX - 420, V.gy + 330, 1, 0.05, 1.6); }
    if (G.finKind === 'glow') S.Hill.bloomWave(sunX, sunY, 300);
    else S.Hill.bloomWave(ox, oy, G.finKind === 'burst' ? 700 : 330);
  }
  /* 満開になった: この回の色をきろくし、新しい色が見つかれば苗木を植える。目の前の花に朝つゆ */
  function endRound() {
    if (G.roundDone) return;
    G.roundDone = true;
    var colors = [areaColor(0), areaColor(1), areaColor(2)];
    G.colors = colors;
    var found = WD.endRound(colors);
    for (var i = 0; i < found.length; i++) {
      (function (f, idx) {
        var from = W.areaCenter[f.area], d = f.sap;
        var to = d ? WD.slotPos(d.slot) : S.Album.socket(f.c);
        S.Hill.flight(from[0], from[1], to[0], to[1] - 6, 1.6, f.c, function () {
          if (d) { if (d.cols.length > 1 && d.cols[d.cols.length - 1] === f.c && d.cols[0] !== f.c) S.Hill.refreshColors(d); else S.Hill.addSap(d); if (S.Audio) S.Audio.plant(); }
          S.Hill.spark(to[0], to[1] - 8, 14, 'pink');
          S.Album.popSocket(f.c);
        }, 0.8 + idx * 1.1);
        S.Hill.later(0.8 + idx * 1.1, function () { if (S.Audio) S.Audio.discover(idx); });
      })(found[i], i);
    }
    if (W.fg) {
      var h = W.fg.hand, lv = h >= 8 ? 2 : h >= 1 ? 1 : 0;
      G.dew = lv;
      if (lv) S.fgSetDew(W.fg, lv);
    }
  }

  /* ---------- さくらんぼが落ちる → 種が丘へとぶ → あした芽が出る ---------- */
  function updateFalling(dt) {
    for (var i = falling.length - 1; i >= 0; i--) {
      var f = falling[i]; f.t += dt;
      f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.y >= f.gy) {
        f.y = f.gy; f.b++;
        if (f.b >= 3) {
          falling.splice(i, 1);
          var d = WD.plantSeed(W.rng);
          if (d) {
            var to = WD.slotPos(d.slot);
            (function (dd, tp) { S.Hill.flight(f.x, f.y, tp[0], tp[1] - 4, 1.4, -1, function () { S.Hill.addSap(dd); S.Hill.spark(tp[0], tp[1] - 4, 10, 'glow'); if (S.Audio) S.Audio.plant(); }); })(d, to);
          } else S.Hill.spark(f.x, f.y, 10, 'glow');
          continue;
        }
        f.vy = -f.vy * 0.38; f.vx *= 0.6;
        if (S.Audio && f.b === 1) S.Audio.pop(0.3, false);
      }
    }
  }
  function drawFalling() {
    for (var i = 0; i < falling.length; i++) {
      var f = falling[i], r = 5.6;
      var gr = ctx.createRadialGradient(f.x - r * 0.35, f.y - r * 0.35, r * 0.1, f.x, f.y, r);
      gr.addColorStop(0, 'rgb(244,120,130)'); gr.addColorStop(0.55, 'rgb(206,28,52)'); gr.addColorStop(1, 'rgb(128,17,32)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(f.x - 2, f.y - 2.3, 1.4, 0.95, -0.6, 0, 6.2832); ctx.fill();
    }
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
        if (T.open[s] === 2) S.petalsSpawn(P, T.SX[s], T.SY[s], 0, 0, 0, T.SP[s]);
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
      S.petalsSpawn(W.petals, T.SX[s], T.SY[s], 0, 0, 0, T.SP[s]); n++;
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
    S.Hill.drawGround(ctx);
    if (W.petals) S.petalsDrawGround(ctx, W.petals);
    S.Art.draw(ctx);
    S.Hill.drawDeco(ctx);
    drawMoundHints();
    S.Hill.drawSaplings(ctx, k, G.t);
    if (W.petals) S.petalsDraw(ctx, W.petals, 0);
    S.drawTree(ctx, T, W.atlases, V.kk);
    ctx.drawImage(sc.skirt, sc.skirtRect[0], sc.skirtRect[1], sc.skirtRect[2], sc.skirtRect[3]);
    /* 花のまわりの光のにじみ */
    ctx.globalCompositeOperation = 'lighter';
    var swell = G.state === 'finale' && W.finale ? Math.sin(Math.min(1, G.st / W.finale.dur) * Math.PI) * (G.finKind === 'burst' ? 1.5 : 1) : 0;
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
        var ss = (10 + 14 * tt) * (G.finKind === 'burst' && G.state === 'finale' ? 1.4 : 1);
        ctx.drawImage(W.spark, T.SX[si] - ss, T.SY[si] - ss, ss * 2, ss * 2);
      }
    }
    if (G.state === 'finale' && W.finale) drawFinaleFx();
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
    drawFalling();
    S.Hill.drawFx(ctx);
  }
  /* 満開の演出: おまかせ = お日さまの光がひろがる / ひといろの木 = 光の輪 */
  function drawFinaleFx() {
    var st = G.st, F = W.finale, u = st / F.dur;
    ctx.globalCompositeOperation = 'lighter';
    if (G.finKind === 'glow') {
      var sx = V.VW * 0.05, sy = V.gy - 10, rr = 200 + st / 4.2 * 1500;
      ctx.globalAlpha = 0.3 * Math.sin(Math.min(1, u) * Math.PI);
      ctx.drawImage(W.warm, sx - rr, sy - rr, rr * 2, rr * 2);
    }
    if (G.mono >= 0) {
      var cx = W.treeX, cy = V.gy + 380, PN = S.PALS[G.mono].near;
      for (var j = 0; j < 3; j++) {
        var v = (st - j * 0.45) / 2.6; if (v <= 0 || v >= 1) continue;
        var R = 40 + v * 720, a = (1 - v) * (v < 0.12 ? v / 0.12 : 1) * 0.42;
        for (var w = 0; w < 3; w++) {
          ctx.strokeStyle = S.rgb(w === 2 ? [255, 250, 236] : PN.mid, a * (w === 0 ? 0.25 : w === 1 ? 0.4 : 0.55));
          ctx.lineWidth = w === 0 ? 30 : w === 1 ? 14 : 4;
          ctx.globalAlpha = 1;
          ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.62, 0, 0, 6.2832); ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  /* 花の山は「ちょんしてね」と やさしく光る */
  function drawMoundHints() {
    if (G.state !== 'mankai' || G.idle < 4) return;
    var M = S.Art.marks, a = smooth(4, 5, G.idle);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < M.length; i++) {
      if (M[i].m.type !== 'mound') continue;
      var p = WD.toScreen(M[i].m.x, M[i].m.y), s = M[i].m.s;
      ctx.globalAlpha = a * (0.25 + 0.25 * Math.sin(G.t * 3 + i * 2));
      ctx.drawImage(W.spark, p[0] - s * 1.3, p[1] - s * 0.9, s * 2.6, s * 1.4);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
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
    } else if (G.state === 'mankai' && G.st > 3 && G.idle > 6 && !S.Album.zoom) {
      /* 満開のあとの あんない: 空をなでる(風) → 地面をなでる(花の道) → ぐるぐる(花の輪) → ながおし(花の山) */
      var ph2 = (G.st - 3) % 4, kind = Math.floor((G.st - 3) / 4) % 4;
      if (G.hintN < 8) {
        show = smooth(0, 0.4, ph2) * (1 - smooth(2.2, 2.7, ph2));
        var e2 = S.easeInOut(clamp((ph2 - 0.4) / 1.5, 0, 1));
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        if (kind === 0 || kind === 1) {
          var baseY = kind === 0 ? V.gy + 500 : V.gy + 800;
          hx = W.treeX - 190 + e2 * 330; hy = baseY - (kind === 0 ? Math.sin(e2 * 3.14) * 40 : 0); press = 1;
          ctx.globalAlpha = show * 0.7;
          for (var q = 0; q < 3; q++) {
            var x0 = hx - 40 - q * 26 - e2 * 30, yy = hy - 62 + q * 16 + Math.sin(e2 * 3.14) * 6;
            if (kind === 1) { yy = hy - 56 + q * 3; ctx.strokeStyle = q === 1 ? '#ffd2e2' : '#ffffff'; }
            ctx.beginPath(); ctx.moveTo(x0, yy); ctx.quadraticCurveTo(x0 - 30, yy - 5, x0 - 64 * e2, yy + 2); ctx.stroke();
          }
        } else if (kind === 2) {
          var ca = e2 * 6.2832 * 1.6, cx0 = W.treeX - 260, cy0 = V.gy + 560;
          hx = cx0 + Math.cos(ca) * 46; hy = cy0 + Math.sin(ca) * 34 + 52; press = 1;
          ctx.globalAlpha = show * 0.75;
          ctx.beginPath(); ctx.arc(cx0, cy0, 52, ca - 2.2, ca - 0.2); ctx.stroke();
        } else {
          hx = W.treeX + 250; hy = V.gy + 840; press = smooth(0.3, 0.6, ph2);
          ctx.globalAlpha = show * 0.8; ctx.fillStyle = '#ffd6e6';
          for (var pq = 0; pq < 10; pq++) {
            var pa = pq * 0.628 + G.t, prr = 70 * (1 - ((ph2 * 0.6 + pq * 0.1) % 1));
            ctx.beginPath(); ctx.ellipse(hx + Math.cos(pa) * prr, hy - 52 + Math.sin(pa) * prr * 0.5, 4, 2.6, pa, 0, 6.2832); ctx.fill();
          }
        }
        if (ph2 > 3.9) G.hintN += 1;
      }
    }
    if (show > 0.01) { ctx.globalAlpha = show; drawHand(hx, hy, 1.25, press); }
    ctx.globalAlpha = 1;

    /* 「まえの写真」: 花の少なかった はじめの木。タップで いまの景色をアルバムへ、はじめから */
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
    /* 色のリース・花かご (満開のあと、はじまりの数秒) / アルバムのひも */
    var uiA = G.state === 'mankai' ? smooth(0.5, 2, G.st) : G.state === 'finale' ? 0 : 1 - smooth(3, 4.2, G.t);
    S.Album.draw(ctx, G, uiA);
    /* 保護者むけリセットの進み (すみに光の輪) */
    if (G.reset > 1.5 && G.resetPts) {
      var u = clamp((G.reset - 1.5) / 3.5, 0, 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (var rp = 0; rp < 2; rp++) { ctx.beginPath(); ctx.arc(G.resetPts[rp][0], G.resetPts[rp][1], 40, -1.5708, -1.5708 + u * 6.2832); ctx.stroke(); }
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
      for (i = 0; i < W.tree.count && i < oldT.count; i++) if (oldT.open[i] !== 0) { W.tree.open[i] = 2; W.tree.opened++; W.tree.SP[i] = oldT.SP[i]; S.stampSite(W.tree, W.atlases, i); W.glowCtx.drawImage(W.dot, W.tree.SX[i] / 6 - 5.5, W.tree.SY[i] / 6 - 5.5, 11, 11); }
      if (W.fg && oldF) S.fgRestore(W.fg, oldF);
      dispose(oldW);
      if (st === 'finale') { st = 'spring'; }
      if (st === 'mankai' || G.roundDone) { for (i = 0; i < S.Hill.saps.length; i++) S.Hill.bloomNow(S.Hill.saps[i]); }
      G.state = st; G.st = stt; G.t = tt;
    }, 220);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  document.addEventListener('visibilitychange', function () {
    if (S.Audio) S.Audio.visible(!document.hidden);
    /* 満開のまま閉じても、その回の写真はアルバムに残す */
    if (document.hidden && W && G.state === 'mankai' && !G.photoId && !G.restart) { try { takePhoto(); } catch (err) {} }
  });

  /* テスト用の のぞき窓 */
  S.debug = {
    V: V, G: G, world: function () { return W; }, progress: function () { return W ? progress() : 0; },
    openFraction: function (f) { var n = Math.floor(W.tree.count * f), c = 0; while (W.tree.opened < n && c++ < 99999) openRandom(); },
    step: function (sec) { var n = Math.round(sec * 60); for (var i = 0; i < n; i++) update(1 / 60); draw(); },
    update: function (dt) { update(dt); }, draw: function () { draw(); },
    pointers: function () { return pointers; }, areaColor: function (a) { return areaColor(a); },
    restart: function () { takePhoto(); G.restart = { t: 0, phase: 0 }; }
  };

  computeView();
  setTimeout(function () {
    WD.load(G.seed);
    G.seed = WD.data.seed;
    startRound();
    requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
  }, 30);
})();
