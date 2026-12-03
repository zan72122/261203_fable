/* f09 まんげきょう — まどべの へや, the room around the kaleidoscope.
   The eyepiece is where things are made; the room is where they are found and
   kept. Through the big window: the sky of the real hour, the sea, and a strip
   of sand where sea glass washes up with each tide (every 12 h 25 min). Above
   it, eight small transom windows that one by one become the child's own
   stained glass and throw coloured light on the wall as the sun moves.
   On the sill: the kaleidoscope (touch it to look again), the kiln, the box.
   Below: the medals on their string and the case of twelve treasures.
   Everything is drawn darker and calmer than the picture in the eyepiece.  */
(function () {
  'use strict';
  var K = window.K, TAU = Math.PI * 2;
  var R = K.Room = {};
  var L = null, D = 1, sx = 0, sy = 0, u = 1, bg = null, bgKey = '', fxs = [], enterT = 0, tapT = {}, blur = {};

  function X(x) { return sx + x * D; }
  function Y(y) { return sy + y * D; }
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); }
  function mixa(a, b, t) { return [0, 1, 2].map(function (i) { return a[i] + (b[i] - a[i]) * t; }); }
  function mixc(a, b, t) { return 'rgb(' + mixa(a, b, t).map(Math.round).join(',') + ')'; }
  function hx(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  // stage: a square of side D in the middle of the screen; walls and the sill run on past it
  var WIN = { x0: 0.1, x1: 0.9, y0: 0.19, y1: 0.6 }, SEA_Y = 0.33, SAND_Y = 0.395, SILL = 0.6, CASE = { x0: 0.57, x1: 0.93, y0: 0.67, y1: 0.95 };
  var SCOPE = { x0: 0.31, x1: 0.56, y: 0.556, r: 0.024, dx: 0.62, dy: 0.535, dr: 0.062 };
  var KILN = { x: 0.19, y: 0.545, s: 0.13 }, BOX = { x: 0.76, y: 0.565, s: 0.12 };
  R.layout = function (Lay) {
    L = Lay; u = L.u; D = Math.min(L.W, L.H) * 0.98; sx = (L.W - D) / 2; sy = (L.H - D) / 2; bgKey = '';
  };
  R.scopeSpot = function () { return { x: X(SCOPE.dx), y: Y(SCOPE.dy), r: SCOPE.dr * D }; };

  function daylight() { var s = K.Time.sun(); return { sun: s, day: Math.max(0, Math.min(1, (s.alt + 4) / 14)), dusk: Math.max(0, 1 - Math.abs(s.alt - 2) / 8) }; }

  /* ---------------- the tides bring sea glass ---------------- */
  function pickSea(glow) {
    var tot = 0, i; K.SEA.forEach(function (s) { tot += s[1]; }); if (glow) tot += K.GLOW_WEIGHT;
    var r = Math.random() * tot;
    for (i = 0; i < K.SEA.length; i++) { r -= K.SEA[i][1]; if (r < 0) return i; }
    return -1;                                                 // glow-in-the-dark glass
  }
  function addPiece(b, k) {
    var best = null, bd = -1;
    for (var tries = 0; tries < 8; tries++) {
      var p = { k: k, u: 0.04 + Math.random() * 0.92, v: Math.random(), a: Math.random() * TAU, s: 0.8 + Math.random() * 0.45 }, d = 9;
      b.pieces.forEach(function (q) { d = Math.min(d, Math.hypot((p.u - q.u) * 3, p.v - q.v)); });
      if (d > bd) { bd = d; best = p; }
    }
    b.pieces.push(best);
  }
  R.tide = function (S) {
    var idx = Math.floor(K.Time.now() / K.Time.TIDE_MS), b = S.beach, changed = false, i, j;
    if (b.tide === null || b.tide === undefined) {             // the first visit: a few pieces are already waiting
      b.tide = idx; b.pieces = [];
      for (i = 0; i < 4; i++) addPiece(b, pickSea(false));
      addPiece(b, -1);
      return true;
    }
    var n = Math.max(0, Math.min(3, idx - b.tide));
    for (j = 0; j < n; j++) { var c = 3 + Math.floor(Math.random() * 3); for (i = 0; i < c; i++) addPiece(b, pickSea(true)); }
    if (idx !== b.tide) { b.tide = idx; if (n > 0) { S.news.beach = 1; changed = true; } }
    // all ten colours found: a glass of every colour comes in on the water
    if (K.Album.can(8, S) && S.seaFound.length >= 10 && !b.pieces.some(function (p) { return p.k === -2; })) { addPiece(b, -2); S.news.beach = 1; changed = true; }
    while (b.pieces.length > 12) { var drop = b.pieces.findIndex ? b.pieces.findIndex(function (p) { return p.k !== -2; }) : 0; b.pieces.splice(Math.max(0, drop), 1); }
    return changed;
  };
  function tideLevel() { var ph = (K.Time.now() % K.Time.TIDE_MS) / K.Time.TIDE_MS; return 0.5 + 0.5 * Math.cos(ph * TAU); }
  function piecePos(p) { return [WIN.x0 + 0.03 + p.u * (WIN.x1 - WIN.x0 - 0.06), 0.428 + p.v * 0.045]; }

  R.enter = function () {
    var S = K.Game.S; S.roomSeen = 1; S.news.beach = 0; S.news.window = 0; enterT = performance.now() / 1000; bgKey = '';
    R.tide(S); K.Album.note('room', {}); K.Game.markDirty(); K.Shelf.dirty = true;
  };

  /* ---------------- the still parts, drawn once ---------------- */
  function buildBg(S, dl) {
    var c = bg && bg.width === L.W && bg.height === L.H ? bg : K.mk(L.W, L.H), g = c.getContext('2d'), i, day = dl.day;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // plaster wall, warm, darker towards the edges
    var wl = g.createLinearGradient(0, 0, 0, L.H);
    wl.addColorStop(0, mixc([38, 30, 40], [96, 78, 62], day)); wl.addColorStop(1, mixc([22, 18, 26], [64, 48, 38], day));
    g.fillStyle = wl; g.fillRect(0, 0, L.W, L.H);
    var vg = g.createRadialGradient(L.W / 2, Y(0.45), D * 0.2, L.W / 2, Y(0.45), Math.max(L.W, L.H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = vg; g.fillRect(0, 0, L.W, L.H);
    // the transom row: eight small panes (plain glass until a window is made)
    var tw = (WIN.x1 - WIN.x0) / 8;
    g.fillStyle = '#4a3020'; g.fillRect(X(WIN.x0 - 0.012), Y(0.062), (WIN.x1 - WIN.x0 + 0.024) * D, 0.122 * D);
    for (i = 0; i < 8; i++) {
      var px = X(WIN.x0 + i * tw + 0.007), py = Y(0.07), pw = (tw - 0.014) * D, ph = 0.106 * D;
      g.save(); g.beginPath(); g.moveTo(px, py + ph); g.lineTo(px, py + pw / 2); g.arc(px + pw / 2, py + pw / 2, pw / 2, Math.PI, 0); g.lineTo(px + pw, py + ph); g.closePath(); g.clip();
      var im = S.windows[i] ? K.Album.windowImages()[i] : null;
      if (im) { g.drawImage(im, px, py, pw, ph); g.fillStyle = 'rgba(0,0,0,' + (0.35 * (1 - day)).toFixed(2) + ')'; g.fillRect(px, py, pw, ph); }
      else { var pg = g.createLinearGradient(0, py, 0, py + ph); pg.addColorStop(0, mixc([30, 36, 70], [200, 226, 240], day)); pg.addColorStop(1, mixc([20, 24, 50], [170, 200, 220], day)); g.fillStyle = pg; g.fillRect(px, py, pw, ph); }
      g.restore();
    }
    // the big window frame
    g.fillStyle = '#4a3020'; g.fillRect(X(WIN.x0 - 0.02), Y(WIN.y0 - 0.02), (WIN.x1 - WIN.x0 + 0.04) * D, (WIN.y1 - WIN.y0 + 0.02) * D);
    // the sill runs right across the room
    var sl = g.createLinearGradient(0, Y(SILL), 0, Y(SILL + 0.045));
    sl.addColorStop(0, mixc([70, 48, 32], [176, 124, 78], day)); sl.addColorStop(1, mixc([40, 26, 18], [104, 70, 42], day));
    g.fillStyle = sl; g.fillRect(0, Y(SILL), L.W, 0.045 * D);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, Y(SILL + 0.045), L.W, 0.012 * D);
    // the treasure case: four columns (the four paths), three shelves each
    g.fillStyle = '#3a2416'; K.rr(g, X(CASE.x0), Y(CASE.y0), (CASE.x1 - CASE.x0) * D, (CASE.y1 - CASE.y0) * D, 0.012 * D); g.fill();
    var tints = ['rgba(255,190,190,0.06)', 'rgba(150,170,255,0.07)', 'rgba(140,220,255,0.06)', 'rgba(255,170,220,0.06)'];
    for (i = 0; i < 12; i++) {
      var n = niche(i);
      g.fillStyle = '#1e130c'; K.rr(g, n.x - n.w / 2, n.y - n.h / 2, n.w, n.h, n.w * 0.3); g.fill();
      g.fillStyle = tints[Math.floor(i / 3)]; g.fill();
    }
    bg = c;
  }
  function niche(i) {
    var col = Math.floor(i / 3), row = i % 3, cw = (CASE.x1 - CASE.x0) / 4, rh = (CASE.y1 - CASE.y0) / 3;
    return { x: X(CASE.x0 + (col + 0.5) * cw), y: Y(CASE.y0 + (row + 0.5) * rh), w: cw * D * 0.78, h: rh * D * 0.78 };
  }

  /* ---------------- the window: sky, sea, sand ---------------- */
  function drawView(g, S, dl, t) {
    var x0 = X(WIN.x0), x1 = X(WIN.x1), y0 = Y(WIN.y0), y1 = Y(WIN.y1), w = x1 - x0, day = dl.day, dusk = dl.dusk * (1 - Math.max(0, (day - 0.7) / 0.3)), i;
    g.save(); g.beginPath(); g.rect(x0, y0, w, y1 - y0); g.clip();
    var sk = g.createLinearGradient(0, y0, 0, Y(SEA_Y));
    sk.addColorStop(0, mixc(mixa([14, 18, 44], [96, 168, 226], day), [120, 96, 170], dusk * 0.6));
    sk.addColorStop(1, mixc(mixa([40, 40, 84], [206, 236, 252], day), [255, 176, 130], dusk));
    g.fillStyle = sk; g.fillRect(x0, y0, w, Y(SEA_Y) - y0);
    var sun = dl.sun, az = Math.max(-0.5, Math.min(0.5, sun.az));
    if (sun.alt > -2) {                                        // the sun crosses the window from morning to evening
      var sx2 = x0 + w * (0.5 + az * 1.5), sy2 = Y(SEA_Y) - (Math.max(0, sun.alt) / 70) * (Y(SEA_Y) - y0) * 1.5 - 0.02 * D;
      var sg = g.createRadialGradient(sx2, sy2, 0, sx2, sy2, 0.09 * D);
      sg.addColorStop(0, sun.alt < 10 ? 'rgba(255,190,120,0.95)' : 'rgba(255,252,230,0.95)'); sg.addColorStop(0.25, 'rgba(255,230,180,0.5)'); sg.addColorStop(1, 'rgba(255,230,180,0)');
      g.fillStyle = sg; circle(g, sx2, sy2, 0.09 * D); g.fill();
    } else {                                                   // night: a moon and stars
      var rnd = K.rng(42);
      for (i = 0; i < 40; i++) { var a = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + rnd()) + i)); g.fillStyle = 'rgba(255,250,230,' + (0.25 + 0.5 * a * (1 - day)).toFixed(2) + ')'; circle(g, x0 + rnd() * w, y0 + rnd() * (Y(SEA_Y) - y0), (0.6 + rnd()) * u); g.fill(); }
      g.fillStyle = '#fff4c8'; circle(g, x0 + w * 0.75, y0 + 0.06 * D, 0.025 * D); g.fill();
      g.fillStyle = mixc0([14, 18, 44], [96, 168, 226], day); circle(g, x0 + w * 0.75 + 0.011 * D, y0 + 0.055 * D, 0.022 * D); g.fill();
    }
    // the sea, glittering a little
    var sea = g.createLinearGradient(0, Y(SEA_Y), 0, Y(SAND_Y));
    sea.addColorStop(0, mixc0([16, 26, 66], [46, 120, 190], day)); sea.addColorStop(1, mixc0([24, 40, 80], [86, 170, 206], day));
    g.fillStyle = sea; g.fillRect(x0, Y(SEA_Y), w, Y(SAND_Y + 0.04) - Y(SEA_Y));
    g.strokeStyle = 'rgba(255,255,255,' + (0.1 + 0.25 * day).toFixed(2) + ')'; g.lineWidth = Math.max(1, 1.2 * u);
    for (i = 0; i < 14; i++) { var yy = Y(SEA_Y + 0.006 + i * 0.0045), xx = x0 + ((i * 0.37 + t * 0.01 * (1 + i % 3)) % 1) * w; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 0.03 * D, yy); g.stroke(); }
    // the sand, and the edge of the water that comes up and goes down with the tide
    var lev = tideLevel(), shore = SAND_Y + 0.003 + 0.018 * lev + 0.003 * Math.sin(t * 0.7);
    var sd = g.createLinearGradient(0, Y(SAND_Y), 0, y1);
    sd.addColorStop(0, mixc0([60, 56, 74], [222, 200, 156], day)); sd.addColorStop(1, mixc0([74, 66, 80], [240, 222, 182], day));
    g.fillStyle = sd; g.beginPath(); g.moveTo(x0, y1);
    for (i = 0; i <= 24; i++) { var fx = x0 + i / 24 * w; g.lineTo(fx, Y(shore + 0.004 * Math.sin(i * 1.3 + t * 0.9))); }
    g.lineTo(x1, y1); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.3 * day).toFixed(2) + ')'; g.lineWidth = 2 * u; g.beginPath();
    for (i = 0; i <= 24; i++) { var fx2 = x0 + i / 24 * w; g[i ? 'lineTo' : 'moveTo'](fx2, Y(shore + 0.004 * Math.sin(i * 1.3 + t * 0.9))); }
    g.stroke();
    // sea glass on the sand
    S.beach.pieces.forEach(function (p) { drawPiece(g, p, day, t); });
    g.restore();
    // the mullion
    g.fillStyle = '#4a3020'; g.fillRect(X(0.5) - 0.006 * D, y0, 0.012 * D, Y(SAND_Y) - y0);
  }
  function mixc0(a, b, t) { return mixc(a, b, t); }
  function drawPiece(g, p, day, t) {
    var q = piecePos(p), x = X(q[0]), y = Y(q[1]), r = 0.02 * D * p.s;
    g.save(); g.translate(x, y); g.rotate(p.a);
    if (p.k === -2) {                                          // the opal: every colour at once
      var og = g.createLinearGradient(-r, -r, r, r);
      ['#ffb0c8', '#ffe8a0', '#b0f0d0', '#a8d0ff', '#e0b8ff'].forEach(function (c, i) { og.addColorStop(i / 4, c); });
      g.fillStyle = og; g.beginPath(); g.ellipse(0, 0, r * 1.15, r * 0.85, 0, 0, TAU); g.fill();
      g.restore(); K.twinkle(g, x + r, y - r, r * 1.4, t * 1.3, 0); return;
    }
    var col = p.k >= 0 ? K.SEA[p.k][0] : '#d8f5e2';
    g.globalAlpha = 0.9; g.fillStyle = col;
    g.beginPath(); g.moveTo(-r, -r * 0.3); g.quadraticCurveTo(-r * 0.6, -r * 0.95, r * 0.3, -r * 0.8); g.quadraticCurveTo(r * 1.1, -r * 0.5, r * 0.95, r * 0.3);
    g.quadraticCurveTo(r * 0.6, r * 0.95, -r * 0.3, r * 0.75); g.quadraticCurveTo(-r * 1.1, r * 0.4, -r, -r * 0.3); g.fill();
    g.globalAlpha = 0.45; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.35, r * 0.35, r * 0.15, -0.5, 0, TAU); g.fill();
    g.restore();
    if (p.k === -1 && day < 0.5) {                             // glow glass shows itself in the dark
      var gg = g.createRadialGradient(x, y, 0, x, y, r * 3); gg.addColorStop(0, 'rgba(140,255,210,0.6)'); gg.addColorStop(1, 'rgba(140,255,210,0)');
      g.fillStyle = gg; circle(g, x, y, r * 3); g.fill();
    }
    if (p.k !== -1 && day > 0.4 && Math.sin(t * 1.7 + p.a * 5) > 0.97) K.twinkle(g, x + r * 0.4, y - r * 0.4, r * 1.2, t * 4, p.a);
  }

  /* ---------------- the things on the sill ---------------- */
  function drawScope(g, S, t) {
    var x0 = X(SCOPE.x0), x1 = X(SCOPE.x1), y = Y(SCOPE.y), r = SCOPE.r * D, sp = R.scopeSpot();
    // a little wooden stand
    g.fillStyle = '#5a3a22'; g.fillRect(x0 + (x1 - x0) * 0.2, y + r * 0.6, (x1 - x0) * 0.08, Y(SILL) - y - r * 0.6); g.fillRect(x0 + (x1 - x0) * 0.72, y + r * 0.6, (x1 - x0) * 0.08, Y(SILL) - y - r * 0.6);
    // the brass tube; where small hands hold it, it slowly takes on a shine (てのあと)
    var tg = g.createLinearGradient(0, y - r, 0, y + r);
    tg.addColorStop(0, '#f3d79a'); tg.addColorStop(0.35, '#c4914c'); tg.addColorStop(0.7, '#7a5226'); tg.addColorStop(1, '#4a3014');
    g.fillStyle = tg; K.rr(g, x0, y - r, x1 - x0, 2 * r, r * 0.4); g.fill();
    var shine = Math.min(0.55, (S.touches || 0) / 3000);
    if (shine > 0.01) { var hg = g.createLinearGradient(x0, 0, x1, 0); hg.addColorStop(0.25, 'rgba(255,246,210,0)'); hg.addColorStop(0.45, 'rgba(255,246,210,' + shine.toFixed(2) + ')'); hg.addColorStop(0.65, 'rgba(255,246,210,0)'); g.fillStyle = hg; g.fillRect(x0, y - r * 0.75, x1 - x0, r * 0.5); }
    g.fillStyle = '#3a2410'; K.rr(g, x0 - r * 0.3, y - r * 0.7, r * 0.5, r * 1.4, r * 0.2); g.fill();      // the eyepiece
    // the round end, showing the picture that was in it last
    g.fillStyle = '#6a4420'; circle(g, sp.x, sp.y, sp.r * 1.12); g.fill();
    var ring = g.createLinearGradient(sp.x - sp.r, sp.y - sp.r, sp.x + sp.r, sp.y + sp.r); ring.addColorStop(0, '#f7dc98'); ring.addColorStop(0.5, '#a8783a'); ring.addColorStop(1, '#f2d290');
    g.strokeStyle = ring; g.lineWidth = sp.r * 0.14; circle(g, sp.x, sp.y, sp.r * 1.04); g.stroke();
    g.save(); circle(g, sp.x, sp.y, sp.r * 0.97); g.clip();
    if (K.Game.lastView) { g.translate(sp.x, sp.y); g.rotate(t * 0.05); g.drawImage(K.Game.lastView, -sp.r, -sp.r, sp.r * 2, sp.r * 2); }
    else { var pg = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.r); pg.addColorStop(0, '#ffe8a0'); pg.addColorStop(0.5, '#ff8ab8'); pg.addColorStop(1, '#5a6aff'); g.fillStyle = pg; g.fillRect(sp.x - sp.r, sp.y - sp.r, sp.r * 2, sp.r * 2); }
    g.restore();
    var p = 0.5 + 0.5 * Math.sin(t * 2.2 - 1);                // it glows a little: this is where to go back
    g.strokeStyle = 'rgba(255,240,200,' + (0.15 + 0.25 * p).toFixed(2) + ')'; g.lineWidth = 2 * u; circle(g, sp.x, sp.y, sp.r * (1.2 + 0.06 * p)); g.stroke();
  }
  function drawDecor(g, S, dl, t) {
    var night = 1 - dl.day;
    // the prism on the sill throws a rainbow on the wall while the sun is up
    if (S.found.indexOf(0) >= 0) {
      var px = X(0.27), py = Y(SILL);
      g.fillStyle = 'rgba(230,240,255,0.7)'; g.beginPath(); g.moveTo(px - 0.018 * D, py); g.lineTo(px + 0.018 * D, py); g.lineTo(px, py - 0.035 * D); g.closePath(); g.fill();
      if (S.found.indexOf(1) >= 0 && dl.day > 0.2) {
        g.save(); g.globalCompositeOperation = 'lighter';
        ['#ff5a5a', '#ffa03a', '#ffe84a', '#5ad85a', '#4ac0ff', '#5a6aff', '#c05aff'].forEach(function (c, i) {
          g.globalAlpha = 0.14 * dl.day; g.strokeStyle = c; g.lineWidth = 0.009 * D; g.beginPath(); g.arc(X(0.3), Y(0.99), (0.24 - i * 0.009) * D, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
        });
        g.restore();
      }
    }
    // the gold star kept at the window
    if (S.found.indexOf(4) >= 0) {
      var gx = X(0.87), gy = Y(SILL - 0.025), r = 0.02 * D;
      g.fillStyle = '#ffc824'; g.beginPath();
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](gx + Math.cos(a) * rr, gy + Math.sin(a) * rr); }
      g.closePath(); g.fill();
      if (night > 0.4) { var sg = g.createRadialGradient(gx, gy, 0, gx, gy, r * 3); sg.addColorStop(0, 'rgba(255,220,120,0.5)'); sg.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = sg; circle(g, gx, gy, r * 3); g.fill(); }
    }
    // and its stars on the ceiling at night
    if (S.found.indexOf(5) >= 0 && night > 0.3) {
      var rnd = K.rng(7);
      for (var j = 0; j < 36; j++) {
        var x = rnd() * L.W, y = rnd() * Y(0.06), tw = 0.5 + 0.5 * Math.sin(t * (0.8 + rnd()) + j);
        g.fillStyle = 'rgba(255,236,170,' + (night * (0.3 + 0.5 * tw)).toFixed(2) + ')'; circle(g, x, y, (1 + rnd() * 1.5) * u); g.fill();
      }
    }
  }
  // coloured light from the stained glass falls on the wall below and moves with the sun
  function drawWindowLight(g, S, dl) {
    if (!S.windows.length || dl.day < 0.05) return;
    var imgs = K.Album.windowImages(), tw = (WIN.x1 - WIN.x0) / 8, az = Math.max(-0.5, Math.min(0.5, dl.sun.az)), alt = Math.max(0, dl.sun.alt);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 8; i++) {
      var im = imgs[i]; if (!im) continue;
      if (!blur[i] || blur[i].src !== im) {                  // a soft-edged patch of the window's colours
        var b = K.mk(12, 20), bg2 = b.getContext('2d'); bg2.drawImage(im, 0, 0, 12, 20);
        var mg = bg2.createRadialGradient(6, 10, 1, 6, 10, 10); mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(0.6, 'rgba(0,0,0,0.8)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
        bg2.globalCompositeOperation = 'destination-in'; bg2.save(); bg2.scale(1, 1); bg2.fillStyle = mg; bg2.fillRect(0, 0, 12, 20); bg2.restore();
        blur[i] = { c: b, src: im };
      }
      var cx = WIN.x0 + (i + 0.5) * tw - az * 0.5, top = 0.66 + 0.1 * (1 - Math.min(1, alt / 50)), h = 0.24, w = tw * 1.3;
      g.globalAlpha = 0.5 * dl.day; g.imageSmoothingEnabled = true;
      g.drawImage(blur[i].c, X(cx - w / 2), Y(top), w * D, h * D);
    }
    g.restore();
  }
  function drawCase(g, S, t) {
    var lf = K.Album.lastFound;
    for (var i = 0; i < 12; i++) {
      var n = niche(i), T = K.TREASURES[i], s = Math.min(n.w, n.h) * 0.8;
      if (S.found.indexOf(i) >= 0) {
        var lg = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, s * 0.7); lg.addColorStop(0, 'rgba(255,240,210,0.25)'); lg.addColorStop(1, 'rgba(255,240,210,0)');
        g.fillStyle = lg; circle(g, n.x, n.y, s * 0.7); g.fill();
        if (T.grain) K.Shelf.paint.lit(g, n.x, n.y, s * 0.75, K.Kinds.byKey(K.treasureKey(i)));
        else K.Shelf.paint.light(g, n.x, n.y, s * 0.9, T.light, t);
        var e = tapT[i] !== undefined ? t - tapT[i] : 9;
        if ((lf && lf.i === i && performance.now() / 1000 - lf.t < 4) || e < 1.2) K.twinkle(g, n.x + s * 0.3, n.y - s * 0.3, s * 0.4, t * 3, i);
      } else if (K.Album.can(i, S)) {                          // the next one to find: a soft grey shadow, breathing
        var p = 0.5 + 0.5 * Math.sin(t * 1.6 + i);
        g.fillStyle = 'rgba(200,196,210,' + (0.1 + 0.12 * p).toFixed(2) + ')'; circle(g, n.x, n.y, s * 0.3); g.fill();
      }
    }
  }
  function drawMedals(g, S) {
    var x0 = X(0.08), x1 = X(0.52), y = Y(0.69), n = S.medals.length;
    g.strokeStyle = 'rgba(190,140,80,0.55)'; g.lineWidth = Math.max(1, 1.4 * u);
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + 0.025 * D, x1, y); g.stroke();
    for (var i = 0; i < n; i++) {
      var f = (i + 0.5) / 6, mx = x0 + (x1 - x0) * f, my = y + 0.025 * D * 4 * f * (1 - f) * 0.5 + 0.05 * D;
      K.drawMedal(g, mx, my, 0.028 * D, K.Album.medalImage(S.medals[i]), true);
    }
  }
  function medalAt(x, y, S) {
    var x0 = X(0.08), x1 = X(0.52), yy = Y(0.69), best = -1;
    for (var i = 0; i < S.medals.length; i++) {
      var f = (i + 0.5) / 6, mx = x0 + (x1 - x0) * f, my = yy + 0.025 * D * 4 * f * (1 - f) * 0.5 + 0.05 * D;
      if (Math.hypot(x - mx, y - my) < 0.045 * D) best = i;
    }
    return best;
  }

  R.draw = function (g, t, dt) {
    var S = K.Game.S, dl = daylight(), key = [L.W, L.H, Math.round(dl.day * 20), S.windows.length].join(',');
    if (key !== bgKey || !bg) { buildBg(S, dl); bgKey = key; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(bg, 0, 0);
    drawView(g, S, dl, t);
    drawWindowLight(g, S, dl);
    drawDecor(g, S, dl, t);
    drawScope(g, S, t);
    K.Shelf.paint.kiln(g, X(KILN.x), Y(KILN.y), KILN.s * D, S, t);
    K.Shelf.paint.box(g, X(BOX.x), Y(BOX.y), BOX.s * D, S);
    drawMedals(g, S);
    drawCase(g, S, t);
    // night: the room grows dim (the sea window and the glowing things stay readable)
    var night = 1 - dl.day;
    if (night > 0.02) { g.fillStyle = 'rgba(8,10,30,' + (0.38 * night).toFixed(3) + ')'; g.fillRect(0, 0, L.W, L.H); }
    for (var i = fxs.length - 1; i >= 0; i--) {
      var f = fxs[i]; f.t += dt; var e = Math.min(1, f.t / f.dur);
      if (f.type === 'fly') {
        var ee = e * e * (3 - 2 * e), fx = f.x0 + (f.x1 - f.x0) * ee, fy = f.y0 + (f.y1 - f.y0) * ee - Math.sin(e * Math.PI) * 0.12 * D;
        if (f.kd) K.Shelf.paint.lit(g, fx, fy, 0.05 * D, f.kd); else { g.fillStyle = f.col; circle(g, fx, fy, 0.014 * D); g.fill(); }
      } else K.twinkle(g, f.x, f.y, 0.04 * D * (1 - e * 0.5), t * 3, 0);
      if (e >= 1) fxs.splice(i, 1);
    }
    var ea = Math.min(1, (performance.now() / 1000 - enterT) / 0.8);
    if (ea < 1) { g.fillStyle = 'rgba(3,2,2,' + (1 - ea).toFixed(3) + ')'; g.fillRect(0, 0, L.W, L.H); }
  };

  /* ---------------- touching things in the room ---------------- */
  var downAt = null;
  R.down = function (x, y) { downAt = [x, y]; };
  R.move = function () {};
  R.up = function (x, y, isTap) {
    if (!isTap) return;
    var G = K.Game, S = G.S, px = x * u, py = y * u, i, t = performance.now() / 1000;
    // a piece of sea glass (a generous reach: small fingers need not be exact)
    var best = -1, bd = 0.06 * D;
    S.beach.pieces.forEach(function (p, j) { var q = piecePos(p), d = Math.hypot(px - X(q[0]), py - Y(q[1])); if (d < bd) { bd = d; best = j; } });
    if (best >= 0) {
      var p = S.beach.pieces.splice(best, 1)[0], q = piecePos(p), key;
      if (p.k === -2) { K.Album.note('opal', {}); fxs.push({ type: 'spark', x: X(q[0]), y: Y(q[1]), t: 0, dur: 1.2 }); G.markDirty(); return; }
      key = p.k === -1 ? K.GLOW_KEY : K.seaKey(p.k);
      if (p.k >= 0 && S.seaFound.indexOf(p.k) < 0) S.seaFound.push(p.k);
      G.invAdd(key, 1); S.picks++;
      fxs.push({ type: 'fly', kd: K.Kinds.byKey(key), x0: X(q[0]), y0: Y(q[1]), x1: X(BOX.x), y1: Y(BOX.y), t: 0, dur: 0.8 });
      fxs.push({ type: 'spark', x: X(q[0]), y: Y(q[1]), t: 0, dur: 0.7 });
      K.Audio.pick(p.k < 0 ? 5 : p.k); G.markDirty();
      R.tide(S);
      return;
    }
    var sp = R.scopeSpot();
    if (Math.hypot(px - sp.x, py - sp.y) < sp.r * 1.6 || (px > X(SCOPE.x0 - 0.03) && px < X(SCOPE.x1 + 0.03) && Math.abs(py - Y(SCOPE.y)) < 0.06 * D)) { G.goEye(); return; }
    if (Math.hypot(px - X(KILN.x), py - Y(KILN.y)) < KILN.s * D * 0.6) {
      if (G.kilnState() === 'ready') G.kilnTap(); else K.Audio.tap(0);
      return;
    }
    if (Math.hypot(px - X(BOX.x), py - Y(BOX.y)) < BOX.s * D * 0.6) { K.Audio.tap(1); fxs.push({ type: 'spark', x: X(BOX.x), y: Y(BOX.y - 0.03), t: 0, dur: 0.6 }); return; }
    var mi = medalAt(px, py, S);
    if (mi >= 0) { K.Audio.play(S.medals[mi].notes); fxs.push({ type: 'spark', x: px, y: py, t: 0, dur: 0.8 }); return; }
    for (i = 0; i < 12; i++) {
      var n = niche(i);
      if (Math.abs(px - n.x) < n.w / 2 && Math.abs(py - n.y) < n.h / 2 && S.found.indexOf(i) >= 0) { tapT[i] = t; K.Audio.pick(i); return; }
    }
  };
})();
