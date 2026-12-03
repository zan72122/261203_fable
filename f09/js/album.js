/* f09 まんげきょう — the album (案4): photographs become medals on a string,
   six medals become a stained glass window in the room, and the twelve
   secrets along four paths (にじ・よる・うみ・はな) give treasures that are used
   to find the next one. A secret is only ever found by something the child
   did: what went in, in what order, under which light, through which tube.  */
(function () {
  'use strict';
  var K = window.K, TAU = Math.PI * 2;
  var A = K.Album = {};
  var medalImgs = {}, winImgs = [], winLoaded = false, fx = null, flash = 0, pendingWindow = 0;
  var acc = { prism: 0, wave: 0, star: 0 }, flags = { prism: false, pearl: false, glow: false }, flagT = 0;
  A.lastFound = null;

  function toCanvas(im) { var c = K.mk(im.naturalWidth || im.width, im.naturalHeight || im.height); c.getContext('2d').drawImage(im, 0, 0); return c; }
  function load(key, cb) {
    var url = K.Store.get(key); if (!url) return;
    var im = new Image(); im.onload = function () { cb(toCanvas(im)); }; im.src = url;
  }

  /* ---------------- medals and windows ---------------- */
  A.medalImage = function (md) {
    if (!md) return null;
    if (!(md.id in medalImgs)) { medalImgs[md.id] = null; load('m:' + md.id, function (c) { medalImgs[md.id] = c; K.Shelf.dirty = true; }); }
    return medalImgs[md.id];
  };
  A.windowImages = function () {
    if (!winLoaded && K.Game) {
      winLoaded = true;
      K.Game.S.windows.forEach(function (w, i) {
        load('w:' + i, function (c) { winImgs[i] = c; K.Shelf.dirty = true; if (K.Game.S.light === 'win:' + i) K.Game.relight(); });
      });
    }
    return winImgs;
  };

  A.photo = function (canvas, L) {
    var G = K.Game, S = G.S, n = 176, c = K.mk(n, n), g = c.getContext('2d'), r = L.Rf * 0.92;
    g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
    g.save(); g.beginPath(); g.arc(n / 2, n / 2, n / 2, 0, TAU); g.clip();
    g.drawImage(canvas, L.cx - r, L.cy - r, 2 * r, 2 * r, 0, 0, n, n); g.restore();
    var url = null; try { url = c.toDataURL('image/jpeg', 0.82); } catch (e) { url = null; }
    var id = ++S.mseq, md = { id: id, notes: K.Audio.recent(6), snap: G.snapshot(), t: K.Time.now() };
    if (S.medals.length >= 6) { var old = S.medals.shift(); K.Store.del('m:' + old.id); delete medalImgs[old.id]; }
    if (url) K.Store.set('m:' + id, url);
    medalImgs[id] = c;
    S.medals.push(md);
    flash = 1; K.Audio.shutter(); K.Shelf.flyMedal([L.cssW / 2, L.cssH / 2]); G.markDirty(); K.Shelf.dirty = true;
    if (S.medals.length >= 6 && S.windows.length < 8) pendingWindow = 1.6;      // when the sixth medal has landed
    A.note('photo', {});
  };

  // six medals -> one window of stained glass: each medal a round light, the gaps
  // filled with their own colours, all held in dark lead lines under an arch
  function makeWindow() {
    var G = K.Game, S = G.S, w = 96, h = 160, c = K.mk(w, h), g = c.getContext('2d'), i;
    var imgs = S.medals.slice(0, 6).map(function (m) { return A.medalImage(m); });
    function arch() { g.beginPath(); g.moveTo(0, h); g.lineTo(0, w / 2); g.arc(w / 2, w / 2, w / 2, Math.PI, 0); g.lineTo(w, h); g.closePath(); }
    g.save(); arch(); g.clip();
    g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h);
    imgs.forEach(function (im, j) { if (im) { g.globalAlpha = 0.7; g.drawImage(im, im.width * 0.12, im.height * 0.12, im.width * 0.76, im.height * 0.76, (j % 2) * w / 2 - 8, Math.floor(j / 2) * h / 3 - 8, w / 2 + 16, h / 3 + 16); } });
    g.globalAlpha = 1;
    var cr = w * 0.2;
    for (i = 0; i < 6; i++) {
      var cx = (i % 2 + 0.5) * w / 2, cy = (Math.floor(i / 2) + 0.5) * h / 3 + 6;
      g.save(); g.beginPath(); g.arc(cx, cy, cr, 0, TAU); g.clip();
      if (imgs[i]) g.drawImage(imgs[i], cx - cr * 1.05, cy - cr * 1.05, cr * 2.1, cr * 2.1); else { g.fillStyle = '#c8b8e0'; g.fill(); }
      g.restore();
      g.strokeStyle = '#2a1c14'; g.lineWidth = 2.4; g.beginPath(); g.arc(cx, cy, cr, 0, TAU); g.stroke();
    }
    g.strokeStyle = '#2a1c14'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
    for (i = 1; i < 3; i++) { g.moveTo(0, i * h / 3 + 6); g.lineTo(w, i * h / 3 + 6); }
    g.stroke(); g.restore();
    g.strokeStyle = '#2a1c14'; g.lineWidth = 4; arch(); g.stroke();
    var idx = S.windows.length, url = null;
    try { url = c.toDataURL('image/jpeg', 0.86); } catch (e) { url = null; }
    if (url) K.Store.set('w:' + idx, url);
    winImgs[idx] = c;
    S.windows.push({ t: K.Time.now() });
    S.medals.slice(0, 6).forEach(function (m) { K.Store.del('m:' + m.id); delete medalImgs[m.id]; });
    S.medals = S.medals.slice(6);
    S.news.window = 1; K.Audio.ready(); K.Shelf.sparkle('light'); K.Shelf.sparkle('door'); K.Shelf.dirty = true; G.markDirty();
    A.note('window', { i: idx });
  }

  /* ---------------- the twelve secrets ---------------- */
  // path p = i / 3, step i % 3; a step can be found only after the one before it
  function can(i, S) { return S.found.indexOf(i) < 0 && (i % 3 === 0 || S.found.indexOf(i - 1) >= 0); }
  A.can = can;
  function viewGrains() {
    var G = K.Game, c = G.cellA[G.viewChamber()], out = [];
    for (var i = 0; i < c.n; i++) out.push({ kd: K.Kinds.get(c.kind[i]), born: c.born[i] });
    return out;
  }
  function found(i, inRoom) {
    var S = K.Game.S; if (S.found.indexOf(i) >= 0 || (fx && fx.i === i)) return;
    A.lastFound = { i: i, t: performance.now() / 1000 };
    K.Audio.secret();
    if (inRoom) { K.Game.reward(i); return; }
    fx = { i: i, p: Math.floor(i / 3), t: 0, dur: 4.2, given: false, rnd: K.rng(1000 + i * 77 + S.found.length) };
    fx.pts = []; for (var j = 0; j < 26; j++) fx.pts.push([fx.rnd(), fx.rnd(), fx.rnd(), fx.rnd()]);
  }
  A.foundNow = found;

  A.check = function () {
    var G = K.Game, S = G.S; if (fx || G.scene() !== 'eye') return;
    var gs = null, dark = G.dark(), ld = S.lastDrops, j;
    function grains() { return gs || (gs = viewGrains()); }
    function count(fn) { var n = 0; grains().forEach(function (g) { if (fn(g)) n++; }); return n; }
    if (can(0, S)) {                                       // にじ 1: colours dropped in rainbow order
      var run = 0;
      for (j = ld.length - 1; j >= 0; j--) {
        var ci = ld[j][0]; if (ci < 0 || ci > 6) break;
        if (run > 0 && ci >= ld[j + 1][0]) break;
        run++;
      }
      if (run >= 6) return found(0);
    }
    if (can(1, S) && acc.prism > 2.5) return found(1);   // にじ 2: the prism turned in bright light
    if (can(2, S) && S.light === 'rainbow') {             // にじ 3: seven colours under the rainbow light
      var cols = {};
      grains().forEach(function (g) { g.kd.d.t.forEach(function (h) { var p = K.palIndex(h); if (p >= 0 && p <= 6) cols[p] = 1; }); });
      if (Object.keys(cols).length >= 7) return found(2);
    }
    if (can(3, S) && acc.star > 2) return found(3);       // よる 1: glow glass shining in the dark
    if (can(4, S) && dark > 0.5 &&                         // よる 2: stars and a moon in the dark
        count(function (g) { return K.isShape(g.kd, 'star'); }) >= 3 && count(function (g) { return K.isShape(g.kd, 'moon'); }) >= 1) return found(4);
    if (can(6, S) && ld.length >= 6 && ld.slice(-6).every(function (d) { return d[1]; })) return found(6);  // うみ 1: only blues
    if (can(7, S) && acc.wave > 3) return found(7);       // うみ 2: the pearl under water light
    if (can(9, S) && count(function (g) { return g.born > 0 && K.isShape(g.kd, 'flower'); }) >= 5) return found(9);   // はな 1
    if (can(10, S) && S.tube.type === 'w2' && S.tube.n === 12 && count(function (g) { return K.isShape(g.kd, 'flower'); }) >= 3) return found(10);
    if (can(11, S) && S.windows.length >= 8) return found(11);
  };

  A.note = function (type, d) {
    var S = K.Game && K.Game.S; if (!S) return;
    if (type === 'room' && can(5, S) && K.autoLight(K.Time.sun()).dark > 0.5) found(5, true);   // よる 3: the gold star at the window, at night
    if (type === 'opal' && can(8, S)) found(8, true);                                            // うみ 3
    if (type === 'window' && can(11, S) && S.windows.length >= 8) found(11, true);
  };

  A.update = function (dt, t) {
    var G = K.Game, S = G.S;
    flash = Math.max(0, flash - dt * 2.2);
    if (pendingWindow > 0 && (pendingWindow -= dt) <= 0) makeWindow();
    if (fx) {
      fx.t += dt;
      if (!fx.given && fx.t > 1.4) { fx.given = true; G.reward(fx.i); }
      if (fx.t > fx.dur) fx = null;
    }
    if ((flagT += dt) > 0.25) {
      flagT = 0; flags.prism = flags.pearl = flags.glow = false;
      viewGrains().forEach(function (g) { if (g.kd.d.s === 'prism') flags.prism = true; if (g.kd.d.s === 'pearl') flags.pearl = true; if (g.kd.glow) flags.glow = true; });
    }
    var om = Math.abs(G.omega());
    if (flags.prism && G.dark() < 0.25 && om > 0.15) acc.prism += om * dt; else acc.prism *= Math.pow(0.9, dt);
    if (flags.pearl && S.light === 'water') acc.wave += dt; else acc.wave = 0;
    if (flags.glow && G.glowLevel() > 0.15) acc.star += dt; else acc.star = 0;
  };
  A.busy = function () { return flash > 0.01 || !!fx || pendingWindow > 0; };

  /* ---------------- what a secret looks like, inside the mirrors ---------------- */
  var RAIN = ['#ff5a5a', '#ffa03a', '#ffe84a', '#5ad85a', '#4ac0ff', '#5a6aff', '#c05aff'];
  A.drawSrc = function (g, G, t) {
    if (!fx) return;
    var u = fx.t / fx.dur, a = Math.min(1, fx.t * 1.5) * Math.min(1, (fx.dur - fx.t) * 1.2), W = G.w, H = G.h, k = G.k;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter';
    if (fx.p === 0) {                                      // a rainbow arch rising through the cell
      var cx = W / 2, cy = H * (1.25 - 0.35 * u), r0 = Math.max(W, H) * 0.75;
      RAIN.forEach(function (c, i) { g.globalAlpha = 0.32 * a; g.strokeStyle = c; g.lineWidth = r0 * 0.06; g.beginPath(); g.arc(cx, cy, r0 - i * r0 * 0.06, Math.PI, TAU); g.stroke(); });
    } else if (fx.p === 1) {                               // stars opening one after another
      fx.pts.forEach(function (p, i) {
        var s = Math.max(0, Math.sin((fx.t * 2.2 - p[2] * 2) * 2)); if (s <= 0) return;
        g.globalAlpha = a * s; K.twinkle(g, p[0] * W, p[1] * H, (0.03 + 0.04 * p[3]) * k, 1, Math.PI / 2 - 3);
        g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(p[0] * W, p[1] * H, 0.006 * k, 0, TAU); g.fill();
      });
    } else if (fx.p === 2) {                               // bubbles rising
      g.strokeStyle = '#f0fcff'; g.lineWidth = Math.max(1, 0.006 * k);
      fx.pts.forEach(function (p) {
        var y = H * (1.1 - ((fx.t * (0.25 + 0.2 * p[2]) + p[1]) % 1.2)), x = W * p[0] + Math.sin(fx.t * 3 + p[3] * 6) * 0.02 * k, r = (0.012 + 0.025 * p[3]) * k;
        g.globalAlpha = 0.6 * a; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
        g.globalAlpha = 0.5 * a; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU); g.fill();
      });
    } else {                                               // petals drifting down
      fx.pts.forEach(function (p) {
        var y = H * (((fx.t * (0.18 + 0.12 * p[2]) + p[1]) % 1.2) - 0.1), x = W * p[0] + Math.sin(fx.t * 1.6 + p[3] * 6) * 0.05 * k;
        g.globalAlpha = 0.55 * a; g.fillStyle = p[3] > 0.5 ? '#ff9ad0' : '#ffd6ec';
        g.beginPath(); g.ellipse(x, y, 0.022 * k, 0.012 * k, fx.t * 2 + p[2] * 6, 0, TAU); g.fill();
      });
    }
    g.restore();
  };
  A.drawScreen = function (g, L, t) {
    if (flash > 0.01) {
      g.save(); g.globalAlpha = flash * 0.85; g.fillStyle = '#fffdf6'; g.beginPath(); g.arc(L.cx, L.cy, L.Rf, 0, TAU); g.fill(); g.restore();
    }
    if (fx) {                                              // a gold ring breathes around the eyepiece
      var a = Math.min(1, fx.t * 2) * Math.min(1, (fx.dur - fx.t) * 1.5), p = 0.5 + 0.5 * Math.sin(fx.t * 5);
      g.save(); g.strokeStyle = 'rgba(255,224,150,' + (0.35 * a * (0.6 + 0.4 * p)).toFixed(3) + ')'; g.lineWidth = 6 * L.u;
      g.beginPath(); g.arc(L.cx, L.cy, L.Rf * 0.985, 0, TAU); g.stroke(); g.restore();
    }
  };
})();
