/* f09 まんげきょう — main: the wheel you turn, the loop, the picture.
   Cause and effect: grains move -> the mirrors show a new pattern.
   Small turn  = grains of this chamber tumble (small change).
   Long turn   = the wall of the chamber sweeps past and a chamber with other
                 colours and shapes rolls into view (the big change, one at a time).
   Added: what the child puts in (案1), how they touch (案3), how they look (案2),
   and what stays (案4). Everything is kept on the device between visits.      */
(function () {
  'use strict';
  var K = window.K, P = K.P, TAU = Math.PI * 2, q = K.Q;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });

  var H_STEP = 1 / 120;
  var LIM = 0.314, RUB = 0.1, PUSH = 0.62, W0 = 14, VMAX = 2.6, ADV_DUR = 3.0;
  var SWAY = 0.2, FIRST_AUTO = 26, IRIS = 1.6, INVITE_IDLE = 14, SHELF_MIN = 124;
  var HOLD_T = 0.6, TAP_GAP = 1.5;

  /* ---------------- what was kept from last time ---------------- */
  function defaults() {
    return { v: 1, chamber: 0, inv: {}, invOrder: [], sel: 0, colors: K.START.colors.slice(), shapes: K.START.shapes.slice(), unl: 0,
             drops: 0, seq: 1, kiln: { open: false, slots: [], start: 0 }, fused: 0, beach: { pieces: [], tide: null }, seaFound: [],
             glow: { c: 0, t: K.Time.now() }, tube: { type: 'tri60', n: 6 }, light: 'auto', lights: ['auto'],
             medals: [], mseq: 0, windows: [], found: [], decor: {}, touches: 0, splits: 0, picks: 0, lastDrops: [],
             news: { beach: 0, kiln: 0, window: 0 }, roomSeen: 0, saved: 0 };
  }
  var S = (function () {
    var d = defaults(), s = K.Store.get('state');
    if (!s || s.v !== 1) return d;
    for (var k in d) if (!(k in s)) s[k] = d[k];
    return s;
  })();
  S.sel = S.colors.indexOf(S.sel) >= 0 ? S.sel : S.colors[0];

  var world = K.buildWorld(20261203);
  var cells = world.cells, rnd = world.rnd, cellA = [], cellB = [];
  cells.forEach(function (c) { if (c.layer === 'A') cellA[c.chamber] = c; else cellB[c.chamber] = c; });

  /* ---------------- the wheel ---------------- */
  var ROCK = 0, ADV = 1;
  var wheel = { t: 0, theta: 0, omega: 0, chamber: (S.chamber | 0) % P.N, off: 0, offRaw: 0, offVel: 0, mode: ROCK,
                advT: 0, advDur: 1, advFrom: 0, advTo: 0, advDir: 1, advN: 1, advPassed: 0, advances: 0, lastAdv: 0,
                settleUntil: 0, firstAdvAt: -1, real: 0, firstAdvReal: -1 };
  wheel.theta = wheel.chamber * P.DELTA;
  (function () {
    var saved = K.Store.get('cells');
    if (saved && saved.length === cells.length) cells.forEach(function (c, i) { c.load(saved[i], wheel.theta); });
  })();
  // time passes while the app is closed: the afterglow fades
  (function () { var now = K.Time.now(); S.glow.c *= Math.exp(-Math.max(0, now - (S.glow.t || now)) / K.Time.GLOW_TAU); S.glow.t = now; })();

  var L = null, G = null, src, sctx, mip, mctx, bg, overlay, tiles, gl, spec = null, specKey = '';
  var renderScale = 0, pinned = false, force = 3, scene = 'eye', trans = null;
  var iris = { mode: 'open', t: 0, dur: IRIS, cb: null };

  function pickScale() {
    if (q.q) { pinned = true; return parseFloat(q.q); }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(1, Math.min(dpr, Math.sqrt(4.4e6 / (window.innerWidth * window.innerHeight))));
  }

  function build() {
    var cssW = window.innerWidth, cssH = window.innerHeight, u = renderScale;
    var W = Math.max(2, Math.round(cssW * u)), H = Math.max(2, Math.round(cssH * u));
    canvas.width = W; canvas.height = H; canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    var land = cssW >= cssH, longS = land ? cssW : cssH, shortS = land ? cssH : cssW;
    // the eye hole as before; only on screens too square for the shelves does it shrink a little
    var RfCss = Math.max(0.3 * shortS, Math.min(0.492 * shortS, (longS - 2 * SHELF_MIN) / 2));
    var Rf = RfCss * u;
    L = { W: W, H: H, cssW: cssW, cssH: cssH, u: u, cx: Math.round(W / 2), cy: Math.round(H / 2), Rf: Rf, RfCss: RfCss, land: land };
    L.bx = Math.max(0, Math.floor(L.cx - Rf - 2)); L.by = Math.max(0, Math.floor(L.cy - Rf - 2));
    L.bw = Math.min(W, Math.ceil(L.cx + Rf + 2)) - L.bx; L.bh = Math.min(H, Math.ceil(L.cy + Rf + 2)) - L.by;
    buildTube();
    K.Shelf.layout(L, S);
    K.Room.layout(L);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#030202'; ctx.fillRect(0, 0, W, H); ctx.drawImage(overlay, 0, 0);
    force = 3; K.Shelf.dirty = true;
  }
  function buildTube() {
    G = K.tubeGeom(L, S.tube);
    src = K.mk(G.w, G.h); sctx = src.getContext('2d');
    mip = K.mk(Math.ceil(G.w / 2), Math.ceil(G.h / 2)); mctx = mip.getContext('2d');
    tiles = K.buildTiles(L, G); overlay = K.buildOverlay(L, tiles, G); K.Shelf.bg = overlay;
    gl = gl || K.buildGlints();
    specKey = ''; rebuildLight();
  }
  function rebuildLight() {
    var s = K.lightSpec(S.light, K.Time.sun(), K.Album.windowImages());
    var key = [S.light, s.top, s.bot, s.dark.toFixed(2), !!s.img, G.w, G.h].join(',');
    if (key === specKey) return;
    specKey = key; spec = s; bg = K.buildBacklight(G.w, G.h, s); force = Math.max(force, 2);
  }

  function chamberIndex(c) { return ((c % P.N) + P.N) % P.N; }
  function viewChamber() { return chamberIndex(Math.round(wheel.theta / P.DELTA)); }
  function wakeAll() { for (var i = 0; i < cells.length; i++) cells[i].wake(); }

  var pointers = {}, nPointers = 0, idle = 0, everTouched = false, dragSign = 1;
  var sway = { on: false, from: 0, to: 0, t: 0, dur: 3.2, hold: 0 };
  var hint = { alpha: 0, show: !S.saved };
  var invite = { on: false, t: 0, i: 0, item: null };

  function startAdvance(dir, n) {
    var w = wheel; n = Math.max(1, Math.min(4, n || 1));
    if (w.mode === ADV) {                                  // a flick while already turning: keep going further
      if (dir !== w.advDir || n <= w.advN) return;
      w.advN = n; w.advFrom = w.theta; w.advTo = (w.chamber + dir * n) * P.DELTA; w.advT = 0;
      w.advDur = 0.9 + 0.75 * Math.abs(w.advTo - w.advFrom) / P.DELTA; return;
    }
    w.mode = ADV; w.advDir = dir; w.advN = n; w.advFrom = w.theta; w.advTo = (w.chamber + dir * n) * P.DELTA;
    w.advDur = n === 1 ? Math.max(1.8, ADV_DUR * Math.pow(Math.abs(w.advTo - w.advFrom) / P.DELTA, 0.6)) : 1.1 + 0.8 * n;
    w.advT = 0; w.advPassed = 0; sway.on = false; wakeAll();
  }

  function wheelStep(dt) {
    var w = wheel, prev = w.theta, sg, over, tgt, acc, u, e;
    w.t += dt;
    if (w.mode === ADV) {
      w.advT += dt; u = Math.min(1, w.advT / w.advDur); e = u * u * (3 - 2 * u);
      w.theta = w.advFrom + (w.advTo - w.advFrom) * e;
      var passed = Math.floor(Math.abs(w.theta - w.chamber * P.DELTA) / P.DELTA + 0.5);
      if (passed > w.advPassed) {                          // a dividing wall is passing the middle of the view
        w.advPassed = passed;
        var sc = K.CHAMBERS[chamberIndex(w.chamber + w.advDir * passed)].scale;
        K.Audio.setScale(sc); K.Audio.arrive(sc);
      }
      if (u >= 1) {
        w.chamber += w.advDir * w.advN; w.theta = w.chamber * P.DELTA; w.off = 0; w.offRaw = 0; w.offVel = 0; w.mode = ROCK;
        w.settleUntil = w.t + 1.0; w.advances++; w.lastAdv = w.t; if (w.firstAdvAt < 0) { w.firstAdvAt = w.t; w.firstAdvReal = w.real; }
        idle = Math.min(idle, 1.5); dirty = true;
        K.Audio.tock(); K.Album.note('arrive', { ch: chamberIndex(w.chamber), n: w.advN });
      }
    } else {
      if (nPointers === 0) idle += dt; else idle = 0;
      // nobody is touching: the tube is rocked gently, then held still, then rocked back
      if (nPointers === 0 && idle > (everTouched ? 3.5 : 1.0) && w.t >= w.settleUntil && !lev.on) {
        if (!sway.on) { sway.on = true; sway.from = w.offRaw; sway.to = w.offRaw > 0 ? -SWAY : SWAY; sway.t = 0; sway.dur = 3.2; sway.hold = 0; }
        if (sway.t < sway.dur) {
          sway.t += dt; u = Math.min(1, sway.t / sway.dur); e = u * u * (3 - 2 * u);
          w.offRaw = sway.from + (sway.to - sway.from) * e;
          if (u >= 1) sway.hold = 2.4;
        } else if ((sway.hold -= dt) <= 0) { sway.from = w.offRaw; sway.to = -sway.to; sway.t = 0; sway.dur = 3.8; }
      } else sway.on = false;

      sg = w.offRaw < 0 ? -1 : 1; over = Math.abs(w.offRaw) - LIM; tgt = w.offRaw;
      if (over > 0) {
        if (w.t < w.settleUntil) { w.offRaw = tgt = sg * LIM; }
        else {
          tgt = sg * (LIM + RUB * (1 - Math.exp(-over / 0.4)));
          if (over > PUSH) startAdvance(sg, 1);
          else if (nPointers === 0) w.offRaw -= sg * Math.min(over, 1.2 * dt);
        }
      }
      // the first big change still comes by itself within 60 s; after that the tube waits for the child
      if (w.mode === ROCK && w.advances === 0 && w.real >= FIRST_AUTO) startAdvance(1, 1);
      if (w.mode === ROCK) {
        acc = W0 * W0 * (tgt - w.off) - 2 * W0 * w.offVel;
        w.offVel += acc * dt; if (w.offVel > VMAX) w.offVel = VMAX; else if (w.offVel < -VMAX) w.offVel = -VMAX;
        w.off += w.offVel * dt;
        if (Math.abs(tgt - w.off) < 1e-5 && Math.abs(w.offVel) < 1e-4) { w.off = tgt; w.offVel = 0; }
        w.theta = w.chamber * P.DELTA + w.off;
      }
    }
    w.omega = (w.theta - prev) / dt;
    if (w.omega !== 0) wakeAll();
  }

  /* ---------------- grains in and out (案1) ---------------- */
  var dirty = false;
  function invAdd(key, n) {
    S.inv[key] = Math.max(0, (S.inv[key] || 0) + n);
    if (n > 0 && S.invOrder.indexOf(key) < 0) S.invOrder.push(key);
    dirty = true; K.Shelf.dirty = true;
  }
  // the oldest grain leaves through the little window; what was the child's goes back to the box
  function releaseSlot(c, i) {
    if (!c.ret[i]) return;
    var kd = K.Kinds.get(c.kind[i]); if (kd.pal) return;
    invAdd(kd.key, 1); K.Shelf.flyBack(kd);
  }
  function addGrain(key, ch) {
    ch = ch === undefined ? viewChamber() : ch;
    var c = cellA[ch], slot = c.oldest(), kd = K.Kinds.byKey(key);
    releaseSlot(c, slot);
    var a = wheel.theta + c.aCenter + (rnd() - 0.5) * 0.3, rad = 0.27 + rnd() * 0.06, r = kd.r * (0.97 + rnd() * 0.06);
    c.setSlot(slot, kd.id, r, Math.cos(a) * rad, Math.sin(a) * rad, (rnd() - 0.5) * 0.2, 0.3, S.seq++, 0, !kd.pal);
    fx.push({ type: 'spark', wx: Math.cos(a) * rad, wy: Math.sin(a) * rad, t: 0 });
    K.Audio.drop(kd.r); dirty = true;
    return slot;
  }
  function noteDrop(key, ci) {
    var kd = K.Kinds.byKey(key);
    S.lastDrops.push([ci === undefined ? -1 : ci, K.isBlue(kd) ? 1 : 0, kd.d.s]);
    if (S.lastDrops.length > 10) S.lastDrops.shift();
    S.drops++;
    // a new colour or shape on the shelf every few grains
    if (S.drops % K.UNLOCK.every === 0 && S.unl < K.UNLOCK.colors.length + K.UNLOCK.shapes.length) {
      var u = S.unl++, item;
      if (u % 2 === 0) { item = K.UNLOCK.colors[u / 2]; S.colors.push(item); K.Shelf.layout(L, S); K.Shelf.sparkle('color', item); }
      else { item = K.UNLOCK.shapes[(u - 1) / 2]; S.shapes.push(item); K.Shelf.layout(L, S); K.Shelf.sparkle('shape', item); }
      K.Audio.chime();
    }
    if (S.drops === 1) K.Shelf.sparkle('box');
    if (S.drops === 2) K.Shelf.sparkle('lens');
    if (S.drops === 3) K.Shelf.sparkle('door');
    if (S.drops === 6) { K.Shelf.layout(L, S); K.Shelf.sparkle('tube'); }
    if (S.drops === 8) { K.Shelf.layout(L, S); K.Shelf.sparkle('kiln'); }
    K.Album.note('drop', { key: key });
  }

  /* ---------------- the kiln (案1) ---------------- */
  function kilnState() {
    var k = S.kiln;
    if (k.start) return K.Time.now() - k.start >= K.Time.KILN_MS ? 'ready' : 'fire';
    return k.open ? 'open' : 'idle';
  }
  function kilnPut(key) {
    S.kiln.slots.push(key); dirty = true;
    if (S.kiln.slots.length >= 2) { S.kiln.start = K.Time.now(); S.kiln.open = false; K.Audio.kiln(); }
    else K.Audio.drop(0.04);
  }

  /* ---------------- the game, as the shelf, the room and the album see it ---------------- */
  var Game = K.Game = {
    S: S,
    cells: cells, cellA: cellA, cellB: cellB,
    viewChamber: viewChamber,
    kilnState: kilnState,
    dark: function () { return spec ? spec.dark : 0; },
    glowLevel: function () { return S.glow.c * Math.max(0, Math.min(1, ((spec ? spec.dark : 0) - 0.35) / 0.4)); },
    tube: function () { return S.tube; },
    omega: function () { return wheel.omega; },
    scene: function () { return scene; },
    invAdd: invAdd,
    markDirty: function () { dirty = true; },
    selColor: function (ci) { S.sel = ci; dirty = true; K.Shelf.dirty = true; K.Audio.tap(0); },
    // a jar on the shelf: one grain of this shape in the chosen colour
    dropShape: function (si) {
      var key = K.palKey(si, S.sel);
      if (S.kiln.open && !S.kiln.start) kilnPut(key); else addGrain(key);
      noteDrop(key, S.sel);
    },
    // a grain from the box
    useItem: function (key) {
      if (!(S.inv[key] > 0)) return false;
      invAdd(key, -1);
      if (S.kiln.open && !S.kiln.start) kilnPut(key); else addGrain(key);
      noteDrop(key);
      return true;
    },
    kilnTap: function () {
      var st = kilnState(), k = S.kiln;
      if (st === 'idle') { k.open = true; k.slots = []; K.Audio.whoosh(0.35); }
      else if (st === 'open') {                            // changed their mind: what went in comes back
        k.slots.forEach(function (key) { if (!K.Kinds.byKey(key).pal) invAdd(key, 1); });
        k.open = false; k.slots = []; K.Audio.whoosh(0.3);
      } else if (st === 'fire') K.Audio.whoosh(0.5);
      else {
        var out = K.fuse(k.slots[0], k.slots[1]);
        invAdd(out, 2); S.fused++; S.kiln = { open: false, slots: [], start: 0 }; S.news.kiln = 0;
        K.Audio.ready(); K.Shelf.flyFromKiln(K.Kinds.byKey(out)); K.Album.note('fused', { key: out });
        Game.unlockLight('candle');                      // the fire of the kiln gives the candle light
      }
      dirty = true; K.Shelf.dirty = true;
    },
    photo: function () { photoPending = true; force = Math.max(force, 1); },
    setTube: function (type) {
      var t = S.tube, nt;
      if (type === 'w2' && t.type === 'w2') nt = { type: 'w2', n: t.n >= 12 ? 6 : t.n + (t.n === 6 ? 2 : t.n === 8 ? 2 : 2) };
      else if (type === t.type) return;
      else nt = { type: type, n: type === 'w2' ? 6 : t.n || 6 };
      K.Audio.whoosh(0.5);
      closeIris(function () { S.tube = nt; buildTube(); dirty = true; K.Album.note('tube', nt); });
    },
    setLight: function (sel) { if (sel === S.light) return; S.light = sel; specKey = ''; rebuildLight(); dirty = true; K.Audio.chime(); K.Album.note('light', { sel: sel }); },
    goRoom: function () { goRoom(); },
    goEye: function () { goEye(); },
    reward: function (i) {
      var T = K.TREASURES[i];
      if (S.found.indexOf(i) >= 0) return;
      S.found.push(i);
      if (T.grain) { var key = K.treasureKey(i); invAdd(key, 1); K.Shelf.flyTreasure(K.Kinds.byKey(key)); }
      if (T.light && S.lights.indexOf(T.light) < 0) S.lights.push(T.light);
      if (i === 6 && S.lights.indexOf('water') < 0) S.lights.push('water');   // the pearl brings the light under water
      dirty = true; K.Shelf.layout(L, S); K.Shelf.dirty = true;
    },
    unlockLight: function (name) { if (S.lights.indexOf(name) < 0) { S.lights.push(name); K.Shelf.layout(L, S); K.Shelf.sparkle('light'); dirty = true; } },
    // back to the moment a medal was taken (what was in the chamber, the tube, the light)
    restore: function (snap) {
      if (!snap) return;
      K.Audio.whoosh(0.6);
      closeIris(function () {
        var ch = chamberIndex(snap.ch);
        cellA[ch].ret.forEach(function (r, i) { releaseSlot(cellA[ch], i); });
        wheel.chamber = ch; wheel.theta = ch * P.DELTA; wheel.off = wheel.offRaw = wheel.offVel = 0; wheel.mode = ROCK;
        if (cellA[ch].load(snap.a, wheel.theta)) for (var i = 0; i < cellA[ch].n; i++) cellA[ch].ret[i] = 0;
        if (snap.b) cellB[ch].load(snap.b, wheel.theta);
        if (snap.tube) S.tube = snap.tube;
        if (snap.light && (snap.light === 'auto' || S.lights.indexOf(snap.light) >= 0 || snap.light.indexOf('win:') === 0)) S.light = snap.light;
        K.Audio.setScale(K.CHAMBERS[ch].scale);
        buildTube(); dirty = true;
      });
    },
    snapshot: function () {
      var ch = viewChamber();
      return { ch: ch, a: cellA[ch].dump(wheel.theta), b: cellB[ch].dump(wheel.theta), tube: { type: S.tube.type, n: S.tube.n }, light: S.light };
    },
    relight: function () { specKey = ''; rebuildLight(); },
    layout: function () { return L; },
    geom: function () { return G; },
    lastView: null
  };

  /* ---------------- input ---------------- */
  var tapSeq = { n: 0, t: -9 }, lev = { on: false, amt: 0, ch: 0, sx: 0, sy: 0 }, flash = 0, fx = [], photoPending = false;

  function inField(x, y) { return Math.hypot(x - L.cssW / 2, y - L.cssH / 2) < L.RfCss * 0.98; }
  function mapToSrc(x, y) { return K.tileAt(tiles, G, x * L.u, y * L.u); }

  function drag(px, py, dx, dy) {
    var dist = Math.hypot(dx, dy); if (!dist) return;
    var rx = px - L.cssW / 2, ry = py - L.cssH / 2, rl = Math.hypot(rx, ry);
    var tang = rl > 1 ? (rx * dy - ry * dx) / rl : 0;
    if (Math.abs(tang) >= 0.35 * dist) dragSign = tang > 0 ? 1 : -1;
    if (wheel.mode === ROCK) wheel.offRaw += dragSign * dist / (0.42 * Math.min(L.cssW, L.cssH));
    sway.on = false;
  }
  function tap() {                                              // a knock on the tube makes all the grains hop
    if (wheel.mode !== ROCK) return;
    var cur = viewChamber();
    for (var i = 0; i < cells.length; i++) if (cells[i].chamber === cur) cells[i].jolt(0.85, rnd);
  }
  // a fingertip on the pattern: what is under it, in every mirror at once, hops (案3)
  function fieldTap(x, y) {
    var now = performance.now() / 1000, m = mapToSrc(x, y);
    tapSeq.n = now - tapSeq.t < TAP_GAP ? tapSeq.n + 1 : 1; tapSeq.t = now;
    var n = tapSeq.n; S.touches++; dirty = true;
    if (!m) { tap(); return; }
    var wpt = G.toWorld(m.sx, m.sy), list = [viewChamber()];
    if (wheel.mode === ADV) {                                   // the wall is just passing the middle: both chambers answer
      var f = wheel.theta / P.DELTA, fl = Math.floor(f);
      if (Math.abs(f - fl - 0.5) < 0.14) list = [chamberIndex(fl), chamberIndex(fl + 1)];
    }
    var s = n === 1 ? 0.9 : n === 2 ? 1.5 : 1.2, R = n === 1 ? 0.1 : n === 2 ? 0.15 : 0.14, split = false;
    cells.forEach(function (c) {
      if (list.indexOf(c.chamber) < 0) return;
      var hit = c.poke(wpt[0], wpt[1], R, s, rnd);
      if (n >= 3) c.jolt(0.55, rnd);
      if (!split && n >= 2 && c.layer === 'A' && hit.length && rnd() < (n === 2 ? 0.22 : 0.3)) split = trySplit(c, hit);
    });
    fx.push({ type: 'ripple', sx: m.sx, sy: m.sy, t: 0, n: n });
    if (n === 2) flash = 1;
    K.Audio.tap(Math.min(3, n));
    K.Album.note('tap', { n: n, both: list.length > 1 });
  }
  // a big sharp piece of glass, knocked hard, sometimes parts in two
  var SPLIT = { square: 'tri', diamond: 'tri', hexgem: 'tri', tri: 'tri', rod: 'rod' };
  function trySplit(c, hit) {
    for (var h = 0; h < hit.length; h++) {
      var i = hit[h], kd = K.Kinds.get(c.kind[i]), d = kd.d, ns = SPLIT[d.s];
      if (!ns || kd.tre || c.r[i] < 0.036) continue;
      var key = K.Kinds.keyOf({ s: ns, t: d.t, m: null, r: +(d.r * 0.74).toFixed(3), g: d.g, f: d.f }), nk = K.Kinds.byKey(key);
      var j = c.oldest(i); releaseSlot(c, j);
      var ang = rnd() * TAU, off = c.r[i] * 0.55, x = c.x[i], y = c.y[i], r1 = c.r[i] * 0.74;
      c.setSlot(i, nk.id, r1, x + Math.cos(ang) * off, y + Math.sin(ang) * off, Math.cos(ang) * 0.5, Math.sin(ang) * 0.5 - 0.4, c.born[i], 0, c.ret[i]);
      c.setSlot(j, nk.id, r1, x - Math.cos(ang) * off, y - Math.sin(ang) * off, -Math.cos(ang) * 0.5, -Math.sin(ang) * 0.5 - 0.4, S.seq++, 0, c.ret[i]);
      fx.push({ type: 'spark', wx: x, wy: y, t: 0, big: true });
      S.splits++; K.Audio.split(); K.Album.note('split', {});
      return true;
    }
    return false;
  }
  function flick(p) {
    var h = p.hist, last = h[h.length - 1], first = null;
    for (var i = h.length - 2; i >= 0; i--) { first = h[i]; if (last[2] - h[i][2] >= 60) break; }
    if (!first || last[2] - first[2] < 16 || performance.now() - last[2] > 90) return;
    var dt = (last[2] - first[2]) / 1000, dx = last[0] - first[0], dy = last[1] - first[1];
    var rx = last[0] - L.cssW / 2, ry = last[1] - L.cssH / 2, rl = Math.hypot(rx, ry) || 1;
    var tang = (rx * dy - ry * dx) / rl / dt, sp = Math.abs(tang), th = 1.6 * Math.min(L.cssW, L.cssH);
    if (sp < th) return;
    var n = Math.max(1, Math.min(4, 1 + Math.floor((sp - th) / (0.9 * Math.min(L.cssW, L.cssH)))));
    startAdvance(tang > 0 ? 1 : -1, n);
    K.Album.note('flick', { n: n });
  }
  function endLev() { lev.on = false; if (cellA[lev.ch]) cellA[lev.ch].lev = 0; lev.amt = 0; K.Audio.rattle(0.02); }

  function down(id, x, y) {
    K.Audio.unlock(); K.Audio.setScale(K.CHAMBERS[viewChamber()].scale);
    if (!pointers[id]) nPointers++;
    var now = performance.now(), p = pointers[id] = { x: x, y: y, t0: now, moved: 0, kind: null, hist: [[x, y, now]] };
    everTouched = true; hint.show = false; idle = 0; sway.on = false; invite.on = false;
    if (scene !== 'eye' || trans) { p.kind = 'room'; if (scene === 'room' && !trans) K.Room.down(x, y); return; }
    if (K.Shelf.modal) { p.kind = 'modal'; K.Shelf.modalDown(x, y); return; }
    var it = K.Shelf.hit(x, y);
    if (it) { p.kind = 'item'; p.item = it; K.Shelf.press(it); return; }
    p.kind = inField(x, y) ? 'field' : 'rim';
    if (p.kind === 'field') p.src = mapToSrc(x, y);
  }
  function move(id, x, y) {
    var p = pointers[id]; if (!p) return;
    var dx = x - p.x, dy = y - p.y, now = performance.now(); p.moved += Math.hypot(dx, dy);
    p.hist.push([x, y, now]); if (p.hist.length > 10) p.hist.shift();
    if (p.kind === 'modal') K.Shelf.modalMove(x, y, dx, dy);
    else if (p.kind === 'room') { if (scene === 'room') K.Room.move(x, y); }
    else {
      if (p.kind === 'item' && p.moved > 30) p.kind = 'rim';    // slid off the jar: it turns the wheel like anywhere else
      if ((p.kind === 'field' || p.kind === 'rim') && !p.lev) drag(p.x, p.y, dx, dy);
    }
    p.x = x; p.y = y;
  }
  function up(id) {
    var p = pointers[id]; if (!p) return;
    var quick = p.moved < 14 && performance.now() - p.t0 < 400;
    if (p.kind === 'room') { if (scene === 'room' && !trans) K.Room.up(p.x, p.y, p.moved < 18); }
    else if (p.kind === 'modal') K.Shelf.modalUp(p.x, p.y, p.moved < 18);
    else if (p.kind === 'item') { if (p.moved <= 30) K.Shelf.tap(p.item); }
    else if (p.lev) endLev();
    else if (quick) { if (p.kind === 'field') fieldTap(p.x, p.y); else tap(); }
    else flick(p);
    delete pointers[id]; nPointers = Math.max(0, nPointers - 1);
  }
  if (window.PointerEvent) {
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, e.clientX, e.clientY); });
    canvas.addEventListener('pointermove', function (e) { e.preventDefault(); move(e.pointerId, e.clientX, e.clientY); });
    canvas.addEventListener('pointerup', function (e) { e.preventDefault(); up(e.pointerId); });
    canvas.addEventListener('pointercancel', function (e) { up(e.pointerId); });
  } else {
    canvas.addEventListener('touchstart', function (e) { for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; down(t.identifier, t.clientX, t.clientY); } });
    canvas.addEventListener('touchmove', function (e) { for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; move(t.identifier, t.clientX, t.clientY); } });
    var tend = function (e) { for (var i = 0; i < e.changedTouches.length; i++) up(e.changedTouches[i].identifier); };
    canvas.addEventListener('touchend', tend); canvas.addEventListener('touchcancel', tend);
  }
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });
  // iOS only lets sound start from the end of a touch, so offer it every chance
  ['touchend', 'pointerup', 'mouseup', 'click', 'keydown'].forEach(function (n) {
    document.addEventListener(n, function () { K.Audio.unlock(); }, true);
  });

  /* ---------------- drawing ---------------- */
  function renderSource(t) {
    var g = sctx, k = G.k, ox = G.ox - G.vx * k, oy = G.oy - G.vy * k, W = src.width, H = src.height;
    var pass, ci, c, i, n, kd, X, Y, cs, sn, sp, hf, a, al, stage;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(bg, 0, 0);
    if (spec.anim) K.lightAnim(g, spec, t, W, H);
    if (lev.amt > 0.01) {                                      // a finger holding the grains up gathers the light
      var lr = (0.08 + 0.18 * lev.amt) * k, lg = g.createRadialGradient(lev.sx, lev.sy, 0, lev.sx, lev.sy, lr);
      lg.addColorStop(0, 'rgba(255,250,225,' + (0.7 * lev.amt).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,250,225,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = lg; g.fillRect(lev.sx - lr, lev.sy - lr, lr * 2, lr * 2); g.globalCompositeOperation = 'source-over';
    }
    g.globalCompositeOperation = 'multiply';                   // coloured glass over back light
    for (pass = 0; pass < 2; pass++) {
      for (ci = 0; ci < cells.length; ci++) {
        c = cells[ci]; if ((c.layer === 'A') !== (pass === 1)) continue;
        for (i = 0, n = c.n; i < n; i++) {
          kd = K.Kinds.get(c.kind[i]); X = ox + c.x[i] * k; Y = oy + c.y[i] * k;
          if (X < -kd.reach * k * 1.2 || Y < -kd.reach * k * 1.2 || X > W + kd.reach * k * 1.2 || Y > H + kd.reach * k * 1.2) continue;
          stage = K.wearStage(c.wear[i]); sp = K.Kinds.sprite(kd, stage, k); hf = sp.half * (c.r[i] / kd.r);
          a = c.a[i]; cs = Math.cos(a) * c.r[i] / kd.r; sn = Math.sin(a) * c.r[i] / kd.r;
          g.setTransform(cs, sn, -sn, cs, X, Y); g.drawImage(sp.c, -sp.half, -sp.half);
        }
      }
    }
    // chamber walls (opaque, so against the light they are dark)
    g.globalCompositeOperation = 'source-over';
    for (i = 0; i < P.N; i++) {
      a = wheel.theta + Math.PI / 2 + (i + 0.5) * P.DELTA;
      var da = Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2));
      if (Math.abs(da) > 0.62) continue;
      cs = Math.cos(a) * k; sn = Math.sin(a) * k;
      g.setTransform(cs, sn, -sn, cs, ox, oy);
      g.fillStyle = '#17100c'; g.fillRect(P.R_HUB, -P.WALL_HALF, P.R_RIM - P.R_HUB, P.WALL_HALF * 2);
      g.fillStyle = 'rgba(190,130,70,0.5)';
      g.fillRect(P.R_HUB, -P.WALL_HALF, P.R_RIM - P.R_HUB, 0.0035); g.fillRect(P.R_HUB, P.WALL_HALF - 0.0035, P.R_RIM - P.R_HUB, 0.0035);
    }
    // glints, and the afterglow of glow-in-the-dark glass
    g.globalCompositeOperation = 'lighter';
    var gs, gx, gy, gi, glowL = Game.glowLevel();
    for (ci = 0; ci < cells.length; ci++) {
      c = cells[ci]; if (c.layer !== 'A') continue;
      for (i = 0, n = c.n; i < n; i++) {
        kd = K.Kinds.get(c.kind[i]); X = ox + c.x[i] * k; Y = oy + c.y[i] * k;
        var rk = kd.reach * k * 1.6; if (X < -rk || Y < -rk || X > W + rk || Y > H + rk) continue;
        sp = K.Kinds.sprite(kd, K.wearStage(c.wear[i]), k); var dR = sp.drawR * c.r[i] / kd.r;
        a = c.a[i];
        if (kd.glow && glowL > 0.01) {
          gs = dR * 1.9; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = Math.min(1, glowL * 1.1); g.drawImage(gl.glow, X - gs, Y - gs, gs * 2, gs * 2);
        }
        if (!sp.glint) continue;
        if (sp.glint === 1) {                                  // round: the highlight stays where the light is
          al = (0.62 + 0.14 * Math.sin(a * 3)) * (sp.soft ? 0.5 : 1); gx = X - 0.36 * dR; gy = Y - 0.4 * dR; gs = 0.24 * dR; gi = gl.hi;
        } else {                                               // cut: a facet flashes as it turns through the light
          al = Math.cos(2 * (a - 0.7)); if (al <= 0) continue; al = al * al; al = al * al * al; if (al < 0.05) continue;
          cs = Math.cos(a); sn = Math.sin(a); gx = X + (0.22 * cs + 0.18 * sn) * dR; gy = Y + (0.22 * sn - 0.18 * cs) * dR;
          gs = (0.2 + 0.3 * al) * dR; al *= 0.9; gi = gl.spark;
        }
        al *= 1 - 0.7 * spec.dark;                             // in the dark there is little to glint
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = al; g.drawImage(gi, gx - gs, gy - gs, gs * 2, gs * 2);
      }
    }
    g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
    // what a fingertip does, drawn into the cell so every mirror shows it
    for (i = 0; i < fx.length; i++) {
      var e = fx[i];
      if (e.type === 'ripple') {
        var ur = e.t / 0.6, rr0 = (0.03 + 0.14 * ur) * k * (e.n >= 2 ? 1.4 : 1);
        g.globalAlpha = 0.55 * (1 - ur); g.strokeStyle = '#fffaf0'; g.lineWidth = Math.max(1, 0.012 * k * (1 - ur));
        g.beginPath(); g.arc(e.sx, e.sy, rr0, 0, TAU); g.stroke();
      } else if (e.type === 'spark') {
        var p2 = G.toSrc(e.wx, e.wy), us = e.t / 0.5, ss = (e.big ? 0.12 : 0.07) * k * (0.6 + us);
        g.globalAlpha = (1 - us) * 0.9; g.drawImage(gl.spark, p2[0] - ss, p2[1] - ss, ss * 2, ss * 2);
      }
    }
    g.globalAlpha = 1;
    K.Album.drawSrc(g, G, t);
    g.globalCompositeOperation = 'source-over';
    // what the mirrors leave open
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
    G.clip(g); g.fillStyle = '#000'; g.fill();
    g.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, mip.width, mip.height); mctx.drawImage(src, 0, 0, mip.width, mip.height);
  }

  // a wordless invitation: a small hand sliding along an arc, in step with the rocking wheel
  function drawHint() {
    var g = ctx, u = L.u, rho = 0.6 * L.Rf, gain = 0.42 * Math.min(L.cssW, L.cssH) * u / rho;
    var offV = wheel.mode === ADV ? wheel.theta - wheel.chamber * P.DELTA : wheel.off;
    var phi = Math.PI / 2 + Math.max(-1.25, Math.min(1.25, offV * gain));
    var x = L.cx + Math.cos(phi) * rho, y = L.cy + Math.sin(phi) * rho;
    g.save(); g.globalAlpha = hint.alpha * 0.5; g.lineCap = 'round';
    g.strokeStyle = '#fff'; g.lineWidth = 5 * u; g.setLineDash([2 * u, 14 * u]);
    g.beginPath(); g.arc(L.cx, L.cy, rho, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62); g.stroke(); g.setLineDash([]);
    g.restore();
    K.drawHand(g, x, y, u * 1.15, hint.alpha, 0);
  }

  function irisRadius() {
    if (!iris.mode) return Infinity;
    var u = Math.min(1, iris.t / iris.dur), e;
    if (iris.mode === 'open') { e = 1 - Math.pow(1 - u, 3); return L.Rf * (0.04 + 1.25 * e); }
    e = u * u; return L.Rf * (1.29 - 1.25 * e);
  }
  function closeIris(cb) { iris = { mode: 'close', t: 0, dur: 0.45, cb: cb }; force = Math.max(force, 1); }

  function render(t) {
    renderSource(t);
    var g = ctx, i, n = tiles.length, ti, m, sw = src.width, sh = src.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.save(); g.beginPath(); g.rect(L.bx, L.by, L.bw, L.bh); g.clip();
    g.fillStyle = '#000'; g.fillRect(L.bx, L.by, L.bw, L.bh);
    for (i = 0; i < n; i++) {
      ti = tiles[i]; m = ti.m; g.globalAlpha = ti.alpha; g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      if (ti.depth >= 3) g.drawImage(mip, 0, 0, sw, sh); else g.drawImage(src, 0, 0);
    }
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (flash > 0.01) {                                        // two taps: the mirrors flash
      g.save(); g.beginPath(); g.arc(L.cx, L.cy, L.Rf, 0, TAU); g.clip();
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,250,235,' + (0.55 * flash).toFixed(3) + ')'; g.lineWidth = 2.2 * L.u;
      g.beginPath(); overlay.seams.forEach(function (e) { g.moveTo(e[0][0], e[0][1]); g.lineTo(e[1][0], e[1][1]); }); g.stroke(); g.restore();
    }
    g.drawImage(overlay, L.bx, L.by, L.bw, L.bh, L.bx, L.by, L.bw, L.bh);
    K.Album.drawScreen(g, L, t);
    if (hint.alpha > 0.01 && !photoPending && !clean) drawHint();
    var r = irisRadius();
    if (r < L.Rf * 1.28) {                                     // the eye arrives at (or leaves) the eyepiece
      var ig = g.createRadialGradient(L.cx, L.cy, r * 0.72, L.cx, L.cy, Math.max(1, r));
      ig.addColorStop(0, 'rgba(3,2,2,0)'); ig.addColorStop(1, 'rgba(3,2,2,1)');
      g.fillStyle = ig; g.fillRect(L.bx, L.by, L.bw, L.bh);
    }
  }

  /* ---------------- the room (まどべの へや) ---------------- */
  var clean = false;
  function goRoom() {
    if (trans || scene !== 'eye') return;
    clean = true; render(performance.now() / 1000); clean = false;     // the picture without the little hand
    var snap = K.mk(L.W, L.H); snap.getContext('2d').drawImage(canvas, 0, 0);
    var th = K.mk(128, 128), tg = th.getContext('2d'), s = 128 / (2 * L.Rf);
    tg.fillStyle = '#000'; tg.fillRect(0, 0, 128, 128); tg.beginPath(); tg.arc(64, 64, 64, 0, TAU); tg.clip();
    tg.drawImage(canvas, L.cx - L.Rf, L.cy - L.Rf, 2 * L.Rf, 2 * L.Rf, 0, 0, 128, 128);
    Game.lastView = th;
    for (var id in pointers) delete pointers[id]; nPointers = 0; if (lev.on) endLev();
    K.Shelf.modal = null;
    trans = { to: 'room', t: 0, dur: 0.8, snap: snap };
    K.Audio.whoosh(0.7); K.Audio.sea(true); K.Room.enter();
    save();
  }
  function goEye() {
    if (trans || scene !== 'room') return;
    trans = { to: 'eye', t: 0, dur: 0.45 };
    K.Audio.sea(false); K.Audio.whoosh(0.5);
  }

  /* ---------------- keeping it smooth ---------------- */
  var gov = { n: 0, sum: 0, tried: false, prevAvg: 0, prevScale: 0, done: false };
  function govern(ms) {
    if (pinned || gov.done || ms > 120) return;
    gov.n++; gov.sum += ms; if (gov.n < 120) return;
    var avg = gov.sum / gov.n; gov.n = 0; gov.sum = 0;
    if (gov.tried) {
      gov.tried = false;
      if (avg > gov.prevAvg * 0.88) { renderScale = gov.prevScale; gov.done = true; build(); return; }  // a capped frame rate, not our cost
    }
    if (avg > 21 && renderScale > 1.01) { gov.prevAvg = avg; gov.prevScale = renderScale; renderScale = Math.max(1, renderScale * 0.8); gov.tried = true; build(); }
  }

  /* ---------------- saving ---------------- */
  var saveT = 0;
  function save() {
    S.chamber = chamberIndex(wheel.mode === ADV ? wheel.chamber : Math.round(wheel.theta / P.DELTA));
    S.saved = K.Time.now();
    K.Store.set('state', S);
    K.Store.set('cells', cells.map(function (c) { return c.dump(wheel.theta); }));
    dirty = false; saveT = 0;
  }

  /* ---------------- time that passes (glow, kiln, tides, the light of day) ---------------- */
  var slowT = 0, lightT = 0, checkT = 0, kilnWas = kilnState();
  function tickWorld(dt) {
    var now = K.Time.now();
    if (spec && spec.dark < 0.3 && scene === 'eye') S.glow.c = Math.min(1, S.glow.c + dt / K.Time.GLOW_FILL);
    S.glow.c *= Math.exp(-dt * 1000 / K.Time.GLOW_TAU); S.glow.t = now;
    if ((slowT += dt) > 2) {
      slowT = 0;
      var ks = kilnState();
      if (ks !== kilnWas) { if (ks === 'ready') { S.news.kiln = 1; K.Audio.chime(); } kilnWas = ks; K.Shelf.dirty = true; }
      if (K.Room.tide(S)) { K.Shelf.dirty = true; dirty = true; }
    }
    if ((lightT += dt) > 30) { lightT = 0; if (S.light === 'auto') rebuildLight(); }
  }

  /* ---------------- loop ---------------- */
  var last = 0, accum = 0, wasActive = false, fpsc = { n: 0, t: 0, v: 0 }, roomT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dtMs = now - last; last = now;
    if (document.hidden || !L) return;
    var t = now / 1000;
    wheel.real += Math.min(1, Math.max(0, dtMs / 1000));     // wall clock while the page is visible
    var dt = Math.min(0.05, Math.max(0, dtMs / 1000)), steps = 0, i, c, hitV = 0, hitR = 0, energy = 0, awake = false;
    tickWorld(dt);
    if (dirty && (saveT += dt) > 5) save();

    if (trans) {                                               // between the eyepiece and the room
      trans.t += dt; var u = Math.min(1, trans.t / trans.dur);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      if (trans.to === 'room') {
        scene = 'room'; K.Room.draw(ctx, t, dt);
        var spot = K.Room.scopeSpot(), e = u * u * (3 - 2 * u), sc = 1 - e * (1 - spot.r * 2 / (2 * L.Rf));
        var x = L.cx + (spot.x - L.cx) * e, y = L.cy + (spot.y - L.cy) * e;
        ctx.globalAlpha = 1 - e * e;
        ctx.save(); ctx.beginPath(); ctx.arc(x, y, L.Rf * sc, 0, TAU); ctx.clip();
        ctx.drawImage(trans.snap, L.cx - L.Rf, L.cy - L.Rf, 2 * L.Rf, 2 * L.Rf, x - L.Rf * sc, y - L.Rf * sc, 2 * L.Rf * sc, 2 * L.Rf * sc);
        ctx.restore(); ctx.globalAlpha = 1;
        if (u >= 1) trans = null;
      } else {
        K.Room.draw(ctx, t, dt);
        ctx.fillStyle = 'rgba(3,2,2,' + u.toFixed(3) + ')'; ctx.fillRect(0, 0, L.W, L.H);
        if (u >= 1) {
          trans = null; scene = 'eye'; iris = { mode: 'open', t: 0, dur: 0.9, cb: null };
          ctx.fillStyle = '#030202'; ctx.fillRect(0, 0, L.W, L.H); ctx.drawImage(overlay, 0, 0); K.Shelf.dirty = true; force = 3;
          rebuildLight();
        }
      }
      return;
    }
    if (scene === 'room') {
      if ((roomT += dt) >= 1 / 31) { K.Room.draw(ctx, t, roomT); roomT = 0; }
      return;
    }

    accum += dt;
    var cur = viewChamber();
    while (accum >= H_STEP && steps < 5) {
      accum -= H_STEP; steps++;
      wheelStep(H_STEP);
      if (lev.on || lev.amt > 0) {
        lev.amt = lev.on ? Math.min(1, lev.amt + H_STEP * 1.7) : 0;
        if (cellA[lev.ch]) { cellA[lev.ch].lev = lev.amt; cellA[lev.ch].wake(); }
      }
      for (i = 0; i < cells.length; i++) {
        c = cells[i]; if (!c.awake) continue;
        c.step(H_STEP, wheel.theta, wheel.omega);
        if (Math.abs(c.chamber - cur) <= 1 || Math.abs(c.chamber - cur) === P.N - 1) {
          if (c.hitV > hitV) { hitV = c.hitV; hitR = c.hitR; }
          if (c.chamber === cur || wheel.mode === ADV) energy += c.energy;
        }
      }
    }
    if (steps === 5) accum = 0;
    for (i = 0; i < cells.length; i++) if (cells[i].awake) { awake = true; break; }
    if (awake) dirty = true;
    if (hitV > 0.3) K.Audio.hit(hitV, hitR);
    K.Audio.rattle(awake ? Math.sqrt(energy) * 0.05 : 0);

    // a finger resting on the pattern lifts the grains
    var nowMs = performance.now();
    for (var id in pointers) {
      var p = pointers[id];
      if (p.kind === 'field' && !p.lev && p.moved < 14 && (nowMs - p.t0) / 1000 > HOLD_T) {
        p.lev = true; lev.on = true; lev.ch = viewChamber();
        var ms = p.src || { sx: G.V[0][0], sy: G.V[0][1] }; lev.sx = ms.sx; lev.sy = ms.sy;
        K.Audio.whoosh(0.9); K.Album.note('hold', {});
      }
    }

    for (i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > 0.6) fx.splice(i, 1); }
    flash = Math.max(0, flash - dt * 3);
    if (iris.mode) {
      iris.t += dt;
      if (iris.t >= iris.dur) {
        if (iris.mode === 'close') { var cb = iris.cb; iris = { mode: 'open', t: 0, dur: 0.7, cb: null }; if (cb) cb(); }
        else iris.mode = null;
      }
    }
    K.Album.update(dt, t);
    if ((checkT += dt) > 0.5) { checkT = 0; K.Album.check(); }

    // invitations: the first one is the hand on the arc; later a jar or the lens glows and the hand taps it
    var wantHint = hint.show && nPointers === 0 && wheel.t > 1.2 ? 1 : 0;
    if (!hint.show && everTouched && nPointers === 0 && idle > INVITE_IDLE && wheel.advances > 0 && !K.Shelf.modal) {
      if (!invite.on) { invite.on = true; invite.t = 0; invite.item = K.Shelf.inviteTarget(invite.i++, S); }
      invite.t += dt;
      if (invite.t > 6.5) { invite.t = 0; invite.item = K.Shelf.inviteTarget(invite.i++, S); }
      if (!invite.item) wantHint = 1;
    } else if (invite.on) { invite.on = false; K.Shelf.dirty = true; }
    var ha = hint.alpha + Math.max(-dt * 4, Math.min(dt * 1.6, wantHint - hint.alpha));
    var hintMoving = Math.abs(ha - hint.alpha) > 1e-4; hint.alpha = ha;

    var active = awake || wheel.omega !== 0 || hintMoving || force > 0 || iris.mode || fx.length || flash > 0 || lev.amt > 0 ||
                 !!spec.anim || K.Album.busy() || K.Shelf.busy() || photoPending;
    if (active) {
      render(t); if (force > 0) force--;
      if (photoPending) { photoPending = false; K.Album.photo(canvas, L); }
      if (wasActive) govern(dtMs);
      K.Shelf.draw(ctx, L, S, t, invite.on ? invite : null);
      if (q.fps) {
        fpsc.n++; fpsc.t += dtMs; if (fpsc.t > 500) { fpsc.v = Math.round(1000 * fpsc.n / fpsc.t); fpsc.n = 0; fpsc.t = 0; }
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 150 * L.u, 22 * L.u); ctx.fillStyle = '#8f8'; ctx.font = (14 * L.u) + 'px monospace';
        ctx.fillText(fpsc.v + ' fps  x' + renderScale.toFixed(2), 6 * L.u, 16 * L.u);
      }
    } else if (K.Shelf.dirty || K.Shelf.animating(S) || invite.on) {
      K.Shelf.draw(ctx, L, S, t, invite.on ? invite : null);   // only the shelves move: leave the picture alone
    }
    wasActive = active;
  }

  function resize() { renderScale = pickScale(); gov.done = false; gov.tried = false; gov.n = 0; gov.sum = 0; build(); }
  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(resize, 120); });
  window.addEventListener('orientationchange', function () { clearTimeout(rsT); rsT = setTimeout(resize, 250); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { save(); K.Audio.suspend(); }
    else { last = performance.now(); force = 3; K.Shelf.dirty = true; K.Audio.unlock(); if (S.light === 'auto') rebuildLight(); K.Room.tide(S); }
  });
  window.addEventListener('pagehide', save);

  K.Room.tide(S);
  resize();
  K.Audio.setScale(K.CHAMBERS[wheel.chamber].scale);
  K.debug = { wheel: wheel, cells: cells, S: S, layout: function () { return L; }, scale: function () { return renderScale; }, tiles: function () { return tiles; },
              geom: function () { return G; }, flick: flick, hint: hint, invite: invite, advance: startAdvance, tap: tap, fieldTap: fieldTap, save: save,
              scene: function () { return scene; }, lev: lev, spec: function () { return spec; }, Game: Game };
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
})();
