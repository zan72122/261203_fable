/* f09 まんげきょう — the shelves in the dark margins beside the eyepiece (案1・案2・案4).
   Left (or top): the colours of glass, the string of medals, the lens, the light
   and the tube. Right (or bottom): the jars of shapes, the box of found grains,
   the kiln and the little window that leads to the room. No words anywhere:
   each tool is a picture of itself. Things appear on the shelves as they are
   earned; until then their place is only a faint ring.                       */
(function () {
  'use strict';
  var K = window.K, TAU = Math.PI * 2;
  var Sh = K.Shelf = { dirty: true, modal: null, bg: null };
  var L = null, items = [], byId = {}, flies = [], sparks = [], pressed = {}, icons = {}, lastT = 0, lastDraw = 0;
  var TUBES = [{ type: 'tri60' }, { type: 'tri45' }, { type: 'tri30' }, { type: 'sq' }, { type: 'w2' }];

  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  K.rr = rr;
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); }
  function handParts(g, fn) {
    rr(g, -10, -2, 20, 60, 10); fn();
    rr(g, 10, 30, 14, 28, 7); fn(); rr(g, 22, 34, 13, 26, 6.5); fn(); rr(g, 33, 39, 11, 24, 5.5); fn();
    rr(g, -12, 42, 56, 44, 16); fn();
    g.save(); g.translate(-9, 64); g.rotate(-0.75); rr(g, -24, -9, 32, 18, 9); fn(); g.restore();
  }
  // the same small hand as the first invitation; press 0..1 pushes it down onto what it points at
  K.drawHand = function (g, x, y, s, alpha, press) {
    if (alpha <= 0.01) return;
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.scale(s * (1 - 0.08 * press), s * (1 - 0.08 * press));
    circle(g, 0, 0, 25 * (1 - 0.25 * press)); g.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.3 * press).toFixed(2) + ')'; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
    g.translate(0, 5 - 4 * press); g.rotate(-0.22); g.lineJoin = 'round';
    g.strokeStyle = 'rgba(40,26,20,0.65)'; g.lineWidth = 6; handParts(g, function () { g.stroke(); });
    g.fillStyle = '#fffaf2'; handParts(g, function () { g.fill(); });
    g.restore();
  };

  /* ---------------- where everything goes ---------------- */
  function grid(rect, list) {
    var n = list.length, best = 0, bc = 1, c, rows;
    for (c = 1; c <= n; c++) { rows = Math.ceil(n / c); var s = Math.min(rect.w / c, rect.h / rows); if (s > best + 0.5) { best = s; bc = c; } }
    rows = Math.ceil(n / bc);
    var ox = rect.x + (rect.w - bc * best) / 2, oy = rect.y + (rect.h - rows * best) / 2;
    list.forEach(function (it, i) {
      it.x = ox + (i % bc) * best; it.y = oy + Math.floor(i / bc) * best; it.w = it.h = best;
      it.cx = it.x + best / 2; it.cy = it.y + best / 2; it.s = best;
    });
  }
  function split(rect, weights, vertical) {
    var out = [], tot = 0, acc = 0; weights.forEach(function (w) { tot += w; });
    weights.forEach(function (w) {
      var f0 = acc / tot, f1 = (acc + w) / tot; acc += w;
      out.push(vertical ? { x: rect.x, y: rect.y + rect.h * f0, w: rect.w, h: rect.h * (f1 - f0) }
                        : { x: rect.x + rect.w * f0, y: rect.y, w: rect.w * (f1 - f0), h: rect.h });
    });
    return out;
  }
  function mk(type, i) { var it = { id: type + (i === undefined ? '' : i), type: type, i: i }; items.push(it); byId[it.id] = it; return it; }
  function range(type, n) { var a = []; for (var i = 0; i < n; i++) a.push(mk(type, i)); return a; }

  Sh.layout = function (Lay, S) {
    L = Lay; items = []; byId = {};
    var W = L.cssW, H = L.cssH, R = L.RfCss, pad = 6, A, B, v = L.land;
    if (v) { var sw = W / 2 - R - pad * 2; A = { x: pad, y: pad, w: sw, h: H - 2 * pad }; B = { x: W / 2 + R + pad, y: pad, w: sw, h: H - 2 * pad }; }
    else { var sh = H / 2 - R - pad * 2; A = { x: pad, y: pad, w: W - 2 * pad, h: sh }; B = { x: pad, y: H / 2 + R + pad, w: W - 2 * pad, h: sh }; }
    var a = split(A, [0.46, 0.26, 0.28], v), b = split(B, [0.55, 0.45], v);
    grid(a[0], range('color', 8));
    grid(a[1], range('medal', 6));
    grid(a[2], [mk('lens'), mk('light'), mk('tube')]);
    grid(b[0], range('shape', 8));
    grid(b[1], [mk('box'), mk('kiln'), mk('door')]);
    Sh.strips = [A, B]; Sh.dirty = true;
  };

  function visible(it, S) {
    switch (it.type) {
      case 'color': return S.colors.indexOf(it.i) >= 0;
      case 'shape': return S.shapes.indexOf(it.i) >= 0;
      case 'lens': return S.drops >= 2 || S.medals.length > 0;
      case 'medal': return it.i < S.medals.length;
      case 'tube': return S.drops >= 6 || S.tube.type !== 'tri60';
      case 'light': return S.lights.length > 1 || S.windows.length > 0;
      case 'box': return S.drops >= 1 || S.invOrder.length > 0;
      case 'kiln': return S.drops >= 8 || S.fused > 0 || S.kiln.start > 0;
      case 'door': return S.drops >= 3 || !!S.roomSeen || S.picks > 0;
    }
    return false;
  }
  function placeholder(it, S) {           // the faint ring that says "something will be here"
    return it.type === 'color' || it.type === 'shape' || (it.type === 'medal' && visible(byId.lens, S));
  }

  Sh.hit = function (x, y) {
    var S = K.Game.S;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (x >= it.x && x < it.x + it.w && y >= it.y && y < it.y + it.h && visible(it, S)) return it;
    }
    return null;
  };
  Sh.press = function (it) { pressed[it.id] = performance.now() / 1000; Sh.dirty = true; };
  Sh.item = function (id) { return byId[id]; };

  /* ---------------- what each tool does ---------------- */
  var EYE_TOP = function () { return [L.cssW / 2, L.cssH / 2 - L.RfCss * 0.55]; };
  Sh.tap = function (it) {
    var G = K.Game, S = G.S;
    pressed[it.id] = performance.now() / 1000;
    switch (it.type) {
      case 'color': G.selColor(it.i); break;
      case 'shape':
        var key = K.palKey(it.i, S.sel), to = S.kiln.open && !S.kiln.start ? [byId.kiln.cx, byId.kiln.cy] : EYE_TOP();
        fly(K.Kinds.byKey(key), [it.cx, it.cy], to, 0.35);
        G.dropShape(it.i); break;
      case 'lens': G.photo(); break;
      case 'medal':
        var m = S.medals[it.i]; if (!m) break;
        Sh.modal = { type: 'medal', i: it.i, t: 0 }; K.Audio.play(m.notes); break;
      case 'tube': openModal('tube'); K.Audio.whoosh(0.25); break;
      case 'light': openModal('light'); K.Audio.whoosh(0.25); break;
      case 'box': openModal('box'); K.Audio.whoosh(0.3); break;
      case 'kiln': G.kilnTap(); break;
      case 'door': G.goRoom(); break;
    }
    Sh.dirty = true;
  };

  /* ---------------- pop-ups over the eyepiece ---------------- */
  function boxKeys(S) {
    var out = [];
    for (var i = S.invOrder.length - 1; i >= 0; i--) if (S.inv[S.invOrder[i]] > 0) out.push(S.invOrder[i]);
    return out;
  }
  function openModal(type) {
    var S = K.Game.S, opts = [];
    if (type === 'tube') opts = TUBES.map(function (t) { return { tube: t }; });
    else if (type === 'light') {
      S.lights.forEach(function (l) { opts.push({ light: l }); });
      S.windows.forEach(function (w, i) { opts.push({ light: 'win:' + i }); });
    } else if (type === 'box') opts = boxKeys(S).map(function (k) { return { key: k }; });
    Sh.modal = { type: type, opts: opts, page: 0, t: 0, swipe: 0 };
    layoutModal();
  }
  var PER = 12;
  function layoutModal() {
    var m = Sh.modal; if (!m || !m.opts) return;
    var R = L.RfCss, cx = L.cssW / 2, cy = L.cssH / 2, list;
    if (m.type === 'box') {
      m.pages = Math.max(1, Math.ceil(m.opts.length / PER)); m.page = Math.min(m.page, m.pages - 1);
      list = m.opts.slice(m.page * PER, m.page * PER + PER);
      m.opts.forEach(function (o) { o.x = -1e4; o.w = 0; });
      grid({ x: cx - R * 0.62, y: cy - R * 0.5, w: R * 1.24, h: R * 0.96 }, list.length ? list : []);
      m.prev = { cx: cx - R * 0.8, cy: cy, s: R * 0.24 }; m.next = { cx: cx + R * 0.8, cy: cy, s: R * 0.24 };
    } else grid({ x: cx - R * 0.75, y: cy - R * 0.42, w: R * 1.5, h: R * 0.84 }, m.opts);
  }
  Sh.modalDown = function (x, y) { var m = Sh.modal; if (m) { m.dx = 0; m.down = [x, y]; } };
  Sh.modalMove = function (x, y, dx) { var m = Sh.modal; if (m) m.dx = (m.dx || 0) + dx; };
  Sh.modalUp = function (x, y, isTap) {
    var m = Sh.modal, G = K.Game, S = G.S; if (!m) return;
    var R = L.RfCss, cx = L.cssW / 2, cy = L.cssH / 2, inPanel = Math.hypot(x - cx, y - cy) < R * 0.95;
    if (m.type === 'box' && m.pages > 1 && Math.abs(m.dx) > 40) { turnPage(m, m.dx < 0 ? 1 : -1); return; }
    if (!isTap) return;
    if (m.type === 'medal') {
      var md = S.medals[m.i];
      if (Math.hypot(x - cx, y - cy) < R * 0.66 && md) { Sh.modal = null; G.restore(md.snap); }
      else Sh.modal = null;
      Sh.dirty = true; return;
    }
    if (m.type === 'box' && m.pages > 1) {
      if (Math.hypot(x - m.prev.cx, y - m.prev.cy) < m.prev.s) { turnPage(m, -1); return; }
      if (Math.hypot(x - m.next.cx, y - m.next.cy) < m.next.s) { turnPage(m, 1); return; }
    }
    var hit = null;
    m.opts.forEach(function (o) { if (o.w && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) hit = o; });
    if (hit) {
      if (m.type === 'tube') G.setTube(hit.tube.type);
      else if (m.type === 'light') G.setLight(hit.light);
      else if (m.type === 'box') {
        var kd = K.Kinds.byKey(hit.key), to = S.kiln.open && !S.kiln.start ? [byId.kiln.cx, byId.kiln.cy] : EYE_TOP();
        if (G.useItem(hit.key)) fly(kd, [hit.cx, hit.cy], to, 0.4);
      }
      Sh.modal = null;
    } else if (!inPanel) Sh.modal = null;
    Sh.dirty = true;
  };
  function turnPage(m, d) { m.page = (m.page + d + m.pages) % m.pages; layoutModal(); K.Audio.tap(0); Sh.dirty = true; }

  /* ---------------- little flights and sparkles ---------------- */
  function fly(kd, from, to, dur, big) { flies.push({ kd: kd, x0: from[0], y0: from[1], x1: to[0], y1: to[1], t: 0, dur: dur || 0.7, big: big }); }
  Sh.flyBack = function (kd) { if (byId.box) fly(kd, [L.cssW / 2, L.cssH / 2 + L.RfCss * 0.3], [byId.box.cx, byId.box.cy], 0.8); };
  Sh.flyFromKiln = function (kd) { fly(kd, [byId.kiln.cx, byId.kiln.cy], [byId.box.cx, byId.box.cy], 0.9, true); sparkle(byId.box); };
  Sh.flyTreasure = function (kd) { fly(kd, [L.cssW / 2, L.cssH / 2], [byId.box.cx, byId.box.cy], 1.4, true); sparkle(byId.box); };
  Sh.flyMedal = function (from) { var it = byId['medal' + Math.max(0, K.Game.S.medals.length - 1)]; if (it) flies.push({ medal: true, x0: from[0], y0: from[1], x1: it.cx, y1: it.cy, t: 0, dur: 0.9 }); };
  function sparkle(it) { if (it) sparks.push({ it: it, t: 0 }); }
  Sh.sparkle = function (type, i) {
    var it = type === 'color' ? byId['color' + i] : type === 'shape' ? byId['shape' + i] : byId[type];
    sparkle(it); Sh.dirty = true;
  };
  Sh.busy = function () { return flies.length > 0 || sparks.length > 0 || !!Sh.modal; };
  // only the shelves move: redraw them about 30 times a second
  Sh.animating = function (S) {
    var t = performance.now() / 1000;
    var calm = !sparks.length && !flies.length && !Object.keys(pressed).length && !S.kiln.open && !S.kiln.start && !newsOn(S);
    return !calm && t - lastDraw > 1 / 30;
  };
  function newsOn(S) { return !!(S.news.beach || S.news.kiln || S.news.window); }

  // the invitation: one tool glows softly and the little hand taps it
  Sh.inviteTarget = function (n, S) {
    var list = [];
    if (K.Game.kilnState() === 'ready') list.push(byId.kiln);
    if (newsOn(S) && visible(byId.door, S)) list.push(byId.door);
    var jars = items.filter(function (it) { return it.type === 'shape' && visible(it, S); });
    list.push(jars[n % jars.length]);
    if (S.colors.length > 1) list.push(byId['color' + S.colors[(n * 3 + 1) % S.colors.length]]);
    ['lens', 'box', 'tube', 'light', 'door'].forEach(function (id) { if (visible(byId[id], S)) list.push(byId[id]); });
    return list.length ? list[n % list.length] : null;
  };

  /* ---------------- drawing ---------------- */
  function icon(kd, px) {                                  // a grain at shelf size (kept apart from the eyepiece sprites)
    px = Math.max(8, Math.round(px));
    var key = kd.key + '@' + px;
    if (!icons[key]) {
      if (Object.keys(icons).length > 400) icons = {};
      icons[key] = K.paintKind(kd, 0, px * 0.5 / kd.reach);
    }
    return icons[key];
  }
  // glass is only itself against light: a small lit disc behind it, then the glass multiplied over it
  function litGrain(g, x, y, px, kd, lit) {
    var sp = icon(kd, px);
    if (lit !== false) {
      var lg = g.createRadialGradient(x, y - px * 0.1, 0, x, y, px * 0.62);
      lg.addColorStop(0, 'rgba(255,252,240,0.95)'); lg.addColorStop(0.7, 'rgba(255,240,215,0.75)'); lg.addColorStop(1, 'rgba(255,230,200,0)');
      g.fillStyle = lg; circle(g, x, y, px * 0.62); g.fill();
    }
    g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(sp.c, x - sp.half, y - sp.half); g.restore();
    if (kd.glow) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; var gr = g.createRadialGradient(x, y, 0, x, y, px * 0.5); gr.addColorStop(0, 'rgba(120,255,210,0.8)'); gr.addColorStop(1, 'rgba(120,255,210,0)'); g.fillStyle = gr; circle(g, x, y, px * 0.5); g.fill(); g.restore(); }
  }
  function hx(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function drawColor(g, x, y, s, hex, sel, t) {
    var r = s * (sel ? 0.36 : 0.3), c = hx(hex);
    if (sel) { g.strokeStyle = 'rgba(255,246,220,0.9)'; g.lineWidth = s * 0.05; circle(g, x, y, r + s * 0.07); g.stroke(); }
    var gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, 'rgb(' + c.map(function (v) { return Math.min(255, v + 90); }).join(',') + ')');
    gr.addColorStop(0.6, hex); gr.addColorStop(1, 'rgb(' + c.map(function (v) { return Math.round(v * 0.55); }).join(',') + ')');
    g.fillStyle = gr; circle(g, x, y, r); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.42, r * 0.28, r * 0.15, -0.6, 0, TAU); g.fill();
  }
  function drawJar(g, x, y, s, kd) {
    var w = s * 0.62, h = s * 0.7, x0 = x - w / 2, y0 = y - h / 2 + s * 0.04;
    var lg = g.createLinearGradient(0, y0, 0, y0 + h);
    lg.addColorStop(0, 'rgba(255,248,232,0.82)'); lg.addColorStop(1, 'rgba(255,232,200,0.62)');
    rr(g, x0, y0, w, h, w * 0.22); g.fillStyle = lg; g.fill();
    litGrain(g, x, y0 + h * 0.56, s * 0.5, kd, false);
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = Math.max(1, s * 0.025); rr(g, x0, y0, w, h, w * 0.22); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)'; rr(g, x0 + w * 0.12, y0 + h * 0.14, w * 0.1, h * 0.6, w * 0.05); g.fill();
    var lw = w * 0.82; rr(g, x - lw / 2, y0 - s * 0.1, lw, s * 0.12, s * 0.04);
    var cg = g.createLinearGradient(0, y0 - s * 0.1, 0, y0 + s * 0.02); cg.addColorStop(0, '#c9945a'); cg.addColorStop(1, '#7a4f2a');
    g.fillStyle = cg; g.fill();
  }
  function drawLens(g, x, y, s) {
    var r = s * 0.33;
    g.fillStyle = '#5b4126'; circle(g, x, y, r * 1.18); g.fill();
    var ring = g.createLinearGradient(x - r, y - r, x + r, y + r); ring.addColorStop(0, '#f2d08a'); ring.addColorStop(0.5, '#a9783a'); ring.addColorStop(1, '#f6dca0');
    g.strokeStyle = ring; g.lineWidth = r * 0.22; circle(g, x, y, r * 1.02); g.stroke();
    var gl = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    gl.addColorStop(0, '#9fd8ff'); gl.addColorStop(0.6, '#2e5a9a'); gl.addColorStop(1, '#0e1a33');
    g.fillStyle = gl; circle(g, x, y, r * 0.9); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(x - r * 0.32, y - r * 0.36, r * 0.26, r * 0.13, -0.7, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; circle(g, x + r * 0.35, y + r * 0.32, r * 0.08); g.fill();
  }
  function drawMedal(g, x, y, r, img, hook) {
    if (hook) {
      g.strokeStyle = '#b88a4a'; g.lineWidth = Math.max(1, r * 0.08);
      g.beginPath(); g.moveTo(x, y - r * 1.5); g.lineTo(x, y - r * 1.02); g.stroke();
    }
    var ring = g.createLinearGradient(x - r, y - r, x + r, y + r); ring.addColorStop(0, '#f7dc98'); ring.addColorStop(0.5, '#b0803e'); ring.addColorStop(1, '#f2d290');
    g.fillStyle = ring; circle(g, x, y, r * 1.08); g.fill();
    if (img && img.width) { g.save(); circle(g, x, y, r * 0.94); g.clip(); g.drawImage(img, x - r * 0.94, y - r * 0.94, r * 1.88, r * 1.88); g.restore(); }
    else { g.fillStyle = '#20160f'; circle(g, x, y, r * 0.94); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.45, r * 0.4, r * 0.18, -0.6, 0, TAU); g.fill();
  }
  K.drawMedal = drawMedal;
  // the mirrors of each tube, drawn as gold lines in a small dark circle
  function drawTube(g, x, y, s, tube) {
    var r = s * 0.36, type = tube.type;
    g.fillStyle = '#1a120c'; circle(g, x, y, r); g.fill();
    var ring = g.createLinearGradient(x - r, y - r, x + r, y + r); ring.addColorStop(0, '#f2d08a'); ring.addColorStop(0.5, '#9c6c32'); ring.addColorStop(1, '#f6dca0');
    g.strokeStyle = ring; g.lineWidth = Math.max(1.5, r * 0.12); circle(g, x, y, r); g.stroke();
    g.strokeStyle = '#ffd77a'; g.lineWidth = Math.max(1.2, r * 0.07); g.lineJoin = 'round'; g.beginPath();
    var q = r * 0.62, i;
    if (type === 'tri60') { for (i = 0; i < 3; i++) { var a = -Math.PI / 2 + i * TAU / 3; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
    else if (type === 'tri45') { g.moveTo(x - q * 0.8, y + q * 0.55); g.lineTo(x + q * 0.8, y + q * 0.55); g.lineTo(x, y - q * 0.25); g.closePath(); }
    else if (type === 'tri30') { g.moveTo(x - q * 0.55, y - q * 0.75); g.lineTo(x - q * 0.55, y + q * 0.45); g.lineTo(x + q * 0.85, y + q * 0.45); g.closePath(); }
    else if (type === 'sq') g.rect(x - q * 0.62, y - q * 0.62, q * 1.24, q * 1.24);
    else {
      var n = tube.n || 6, al = TAU / n;
      g.moveTo(x + Math.cos(Math.PI / 2 - al / 2) * q * 1.2, y - r * 0.35 + Math.sin(Math.PI / 2 - al / 2) * q * 1.2);
      g.lineTo(x, y - r * 0.35); g.lineTo(x + Math.cos(Math.PI / 2 + al / 2) * q * 1.2, y - r * 0.35 + Math.sin(Math.PI / 2 + al / 2) * q * 1.2);
    }
    g.stroke();
    if (type === 'w2') {                                    // the petals it makes: as many as the mirrors give
      var nn = tube.n || 6; g.fillStyle = 'rgba(255,215,122,0.35)';
      for (i = 0; i < nn; i++) { var b = i * TAU / nn; g.beginPath(); g.ellipse(x + Math.cos(b) * r * 0.62, y + Math.sin(b) * r * 0.62, r * 0.13, r * 0.07, b, 0, TAU); g.fill(); }
    }
  }
  function drawLight(g, x, y, s, sel, t) {
    var r = s * 0.34, i;
    if (sel.indexOf('win:') === 0) {
      var im = K.Album.windowImages()[+sel.slice(4)];
      rr(g, x - r * 0.7, y - r, r * 1.4, r * 2, r * 0.7); g.fillStyle = '#2a1c12'; g.fill();
      if (im) { g.save(); rr(g, x - r * 0.62, y - r * 0.92, r * 1.24, r * 1.84, r * 0.62); g.clip(); g.drawImage(im, x - r * 0.62, y - r * 0.92, r * 1.24, r * 1.84); g.restore(); }
      return;
    }
    g.fillStyle = '#1a120c'; circle(g, x, y, r); g.fill();
    if (sel === 'auto') {
      var sun = K.Time.sun();
      if (sun.alt > -3) {
        g.fillStyle = sun.alt < 8 ? '#ffb070' : '#ffe27a'; circle(g, x, y, r * 0.42); g.fill();
        g.strokeStyle = g.fillStyle; g.lineWidth = r * 0.09; g.lineCap = 'round'; g.beginPath();
        for (i = 0; i < 8; i++) { var a = i * TAU / 8; g.moveTo(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58); g.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); }
        g.stroke();
      } else {
        g.fillStyle = '#fff2b8'; circle(g, x, y, r * 0.5); g.fill(); g.fillStyle = '#1a120c'; circle(g, x + r * 0.22, y - r * 0.12, r * 0.44); g.fill();
      }
    } else if (sel === 'candle') {
      g.fillStyle = '#f3ead8'; g.fillRect(x - r * 0.16, y - r * 0.05, r * 0.32, r * 0.65);
      var f = 1 + 0.08 * Math.sin(t * 9);
      var fg = g.createRadialGradient(x, y - r * 0.3, 0, x, y - r * 0.3, r * 0.5 * f); fg.addColorStop(0, 'rgba(255,220,140,0.9)'); fg.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = fg; circle(g, x, y - r * 0.3, r * 0.5 * f); g.fill();
      g.fillStyle = '#ffd36a'; g.beginPath(); g.ellipse(x, y - r * 0.3, r * 0.1, r * 0.22 * f, 0, 0, TAU); g.fill();
    } else if (sel === 'water') {
      g.save(); circle(g, x, y, r * 0.92); g.clip();
      var wg = g.createLinearGradient(0, y - r, 0, y + r); wg.addColorStop(0, '#9ff0f0'); wg.addColorStop(1, '#2f8fb8'); g.fillStyle = wg; g.fillRect(x - r, y - r, r * 2, r * 2);
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = r * 0.08;
      for (i = 0; i < 3; i++) { g.beginPath(); for (var k = -1; k <= 1.01; k += 0.25) { var yy = y - r * 0.4 + i * r * 0.4 + Math.sin(k * 4 + t * 2 + i) * r * 0.07; if (k === -1) g.moveTo(x + k * r, yy); else g.lineTo(x + k * r, yy); } g.stroke(); }
      g.restore();
    } else if (sel === 'rainbow') {
      ['#ff5a5a', '#ffa03a', '#ffe84a', '#5ad85a', '#4ac0ff', '#5a6aff', '#c05aff'].forEach(function (c, j) {
        g.strokeStyle = c; g.lineWidth = r * 0.085; g.beginPath(); g.arc(x, y + r * 0.35, r * (0.78 - j * 0.085), Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      });
    } else if (sel === 'lantern') {
      [[-0.4, -0.2], [0.3, -0.35], [0.05, 0.3], [-0.25, 0.45], [0.45, 0.25]].forEach(function (p, j) {
        var lx = x + p[0] * r, ly = y + p[1] * r, lr = r * (0.22 + 0.05 * Math.sin(t * 2 + j));
        var lg = g.createRadialGradient(lx, ly, 0, lx, ly, lr); lg.addColorStop(0, 'rgba(255,200,110,0.95)'); lg.addColorStop(1, 'rgba(255,160,70,0)');
        g.fillStyle = lg; circle(g, lx, ly, lr); g.fill();
      });
    }
    g.strokeStyle = 'rgba(255,230,180,0.35)'; g.lineWidth = Math.max(1, r * 0.06); circle(g, x, y, r); g.stroke();
  }
  function drawBox(g, x, y, s, S) {
    var w = s * 0.74, h = s * 0.46, x0 = x - w / 2, y0 = y - h / 2 + s * 0.1, keys = boxKeys(S).slice(0, 3);
    keys.forEach(function (k, i) { litGrain(g, x0 + w * (0.25 + 0.25 * i), y0 - s * 0.02, s * 0.3, K.Kinds.byKey(k)); });
    var bg = g.createLinearGradient(0, y0, 0, y0 + h); bg.addColorStop(0, '#a8703e'); bg.addColorStop(1, '#5e3a1e');
    rr(g, x0, y0, w, h, s * 0.06); g.fillStyle = bg; g.fill();
    g.fillStyle = '#d9a95a'; g.fillRect(x0, y0 + h * 0.18, w, h * 0.1); g.fillRect(x - s * 0.05, y0 + h * 0.3, s * 0.1, h * 0.25);
    g.save(); g.translate(x0, y0); g.rotate(-0.32);                   // the lid, a little open
    rr(g, 0, -s * 0.13, w, s * 0.15, s * 0.05); g.fillStyle = '#8a5a30'; g.fill(); g.restore();
  }
  // cooling glass: bright orange, deep red, then its own colours again
  function kilnGlow(f) {
    if (f < 0.35) return [255, 170 - f * 120, 60, 1];
    if (f < 0.75) { var u = (f - 0.35) / 0.4; return [255 - u * 60, 128 - u * 80, 60 - u * 20, 1 - u * 0.5]; }
    return [195, 48, 40, Math.max(0, 0.5 - (f - 0.75) * 2)];
  }
  function drawKiln(g, x, y, s, S, t) {
    var st = K.Game.kilnState(), w = s * 0.72, h = s * 0.68, x0 = x - w / 2, y0 = y - h / 2 + s * 0.05;
    g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0, y0 + h * 0.45); g.arc(x, y0 + h * 0.45, w / 2, Math.PI, 0); g.lineTo(x0 + w, y0 + h); g.closePath();
    var bg = g.createLinearGradient(0, y0, 0, y0 + h); bg.addColorStop(0, '#9a5636'); bg.addColorStop(1, '#5a2c1a'); g.fillStyle = bg; g.fill();
    g.strokeStyle = 'rgba(40,18,10,0.5)'; g.lineWidth = Math.max(1, s * 0.015);
    for (var b = 1; b < 4; b++) { g.beginPath(); g.moveTo(x0 + 2, y0 + h * (0.35 + b * 0.16)); g.lineTo(x0 + w - 2, y0 + h * (0.35 + b * 0.16)); g.stroke(); }
    var dw = w * 0.46, dh = h * 0.42, dx = x - dw / 2, dy = y0 + h - dh - s * 0.04;
    function door() { g.beginPath(); g.moveTo(dx, dy + dh); g.lineTo(dx, dy + dw / 2); g.arc(x, dy + dw / 2, dw / 2, Math.PI, 0); g.lineTo(dx + dw, dy + dh); g.closePath(); }
    if (st === 'open') {
      door(); g.fillStyle = '#2a120a'; g.fill();
      var pul = 0.5 + 0.5 * Math.sin(t * 4);
      g.strokeStyle = 'rgba(255,210,140,' + (0.4 + 0.4 * pul).toFixed(2) + ')'; g.lineWidth = s * 0.03; door(); g.stroke();
      S.kiln.slots.forEach(function (k, i) { litGrain(g, x + (i - 0.5) * dw * 0.45, dy + dh * 0.62, s * 0.2, K.Kinds.byKey(k)); });
      g.fillStyle = '#6a3a22'; g.fillRect(dx + dw + s * 0.02, dy + dh * 0.1, s * 0.05, dh * 0.9);   // the door swung aside
    } else if (st === 'fire' || st === 'ready') {
      var f = st === 'ready' ? 1 : Math.min(1, (K.Time.now() - S.kiln.start) / K.Time.KILN_MS), c = kilnGlow(f);
      door(); g.fillStyle = '#3a1a0e'; g.fill();
      if (c[3] > 0.02) {
        var fl = 0.85 + 0.15 * Math.sin(t * 6), gg = g.createRadialGradient(x, dy + dh * 0.6, 0, x, dy + dh * 0.6, dw * 0.9);
        gg.addColorStop(0, 'rgba(' + c.slice(0, 3).map(Math.round).join(',') + ',' + (c[3] * fl).toFixed(2) + ')'); gg.addColorStop(1, 'rgba(255,120,40,0)');
        g.save(); door(); g.clip(); g.fillStyle = gg; g.fillRect(dx, dy, dw, dh); g.restore();
        g.save(); g.globalCompositeOperation = 'lighter'; var og = g.createRadialGradient(x, y, 0, x, y, s * 0.6);
        og.addColorStop(0, 'rgba(255,140,50,' + (0.25 * c[3]).toFixed(2) + ')'); og.addColorStop(1, 'rgba(255,140,50,0)');
        g.fillStyle = og; circle(g, x, y, s * 0.6); g.fill(); g.restore();
      }
      if (st === 'ready') {
        S.kiln.slots.slice(0, 1).forEach(function (k, i) { litGrain(g, x, dy + dh * 0.62, s * 0.24, K.Kinds.byKey(K.fuse(S.kiln.slots[0], S.kiln.slots[1] || S.kiln.slots[0]))); });
        twinkle(g, x + s * 0.22, y0 + h * 0.2, s * 0.14, t, 0); twinkle(g, x - s * 0.25, y0 + h * 0.35, s * 0.1, t, 1.7);
      }
    } else { door(); g.fillStyle = '#2a140c'; g.fill(); }
  }
  function twinkle(g, x, y, r, t, ph) {
    var a = Math.max(0, Math.sin(t * 3 + ph)); if (a < 0.05) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= a; g.fillStyle = '#fff6d8';
    g.beginPath(); for (var i = 0; i < 4; i++) { var b = i * Math.PI / 2; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b + 0.3) * r * 0.2, y + Math.sin(b + 0.3) * r * 0.2, x + Math.cos(b) * r, y + Math.sin(b) * r); g.quadraticCurveTo(x + Math.cos(b - 0.3) * r * 0.2, y + Math.sin(b - 0.3) * r * 0.2, x, y); }
    g.fill(); g.restore();
  }
  K.twinkle = twinkle;
  function drawDoor(g, x, y, s, S, t) {
    var w = s * 0.56, h = s * 0.66, x0 = x - w / 2, y0 = y - h / 2, sun = K.Time.sun(), day = Math.max(0, Math.min(1, (sun.alt + 6) / 14));
    if (newsOn(S)) {
      var p = 0.5 + 0.5 * Math.sin(t * 2.4), og = g.createRadialGradient(x, y, s * 0.2, x, y, s * 0.6);
      og.addColorStop(0, 'rgba(255,236,180,' + (0.35 * p).toFixed(2) + ')'); og.addColorStop(1, 'rgba(255,236,180,0)');
      g.fillStyle = og; circle(g, x, y, s * 0.6); g.fill();
    }
    rr(g, x0 - s * 0.04, y0 - s * 0.04, w + s * 0.08, h + s * 0.08, s * 0.05); g.fillStyle = '#7a5232'; g.fill();
    var sk = g.createLinearGradient(0, y0, 0, y0 + h * 0.6);
    sk.addColorStop(0, day > 0.5 ? '#7fc4f0' : day > 0.1 ? '#f0a878' : '#1d2448'); sk.addColorStop(1, day > 0.5 ? '#cfeeff' : day > 0.1 ? '#ffd8a8' : '#3a3a6a');
    g.fillStyle = sk; g.fillRect(x0, y0, w, h * 0.6);
    g.fillStyle = day > 0.1 ? '#3d8ec0' : '#1a2850'; g.fillRect(x0, y0 + h * 0.6, w, h * 0.18);
    g.fillStyle = day > 0.1 ? '#e8d2a2' : '#5a5060'; g.fillRect(x0, y0 + h * 0.78, w, h * 0.22);
    if (S.beach.pieces.length) S.beach.pieces.slice(0, 4).forEach(function (pc, i) {
      g.fillStyle = pc.k >= 0 ? K.SEA[pc.k][0] : '#c8ffe8'; circle(g, x0 + w * (0.2 + 0.2 * i), y0 + h * (0.86 + 0.05 * (i % 2)), s * 0.025); g.fill();
    });
    g.strokeStyle = '#7a5232'; g.lineWidth = Math.max(1.5, s * 0.035);
    g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + h); g.moveTo(x0, y0 + h * 0.42); g.lineTo(x0 + w, y0 + h * 0.42); g.stroke();
  }

  function drawItem(g, it, S, t) {
    var u = L.u, x = it.cx * u, y = it.cy * u, s = it.s * u * 0.92, pt = pressed[it.id];
    if (!visible(it, S)) {
      if (placeholder(it, S)) { g.strokeStyle = 'rgba(255,240,220,0.07)'; g.lineWidth = Math.max(1, s * 0.02); circle(g, x, y, s * (it.type === 'medal' ? 0.2 : 0.26)); g.stroke(); }
      return;
    }
    var sc = 1;
    if (pt !== undefined) { var e = t - pt; if (e > 0.35) delete pressed[it.id]; else sc = 1 - 0.12 * Math.sin(Math.min(1, e / 0.35) * Math.PI); }
    g.save(); g.translate(x, y); g.scale(sc, sc); g.translate(-x, -y);
    switch (it.type) {
      case 'color': drawColor(g, x, y, s, K.PCOLORS[it.i], S.sel === it.i, t); break;
      case 'shape': drawJar(g, x, y, s, K.Kinds.byKey(K.palKey(it.i, S.sel))); break;
      case 'lens': drawLens(g, x, y, s); break;
      case 'medal': drawMedal(g, x, y, s * 0.3, K.Album.medalImage(S.medals[it.i]), true); break;
      case 'tube': drawTube(g, x, y, s, S.tube); break;
      case 'light': drawLight(g, x, y, s, S.light, t); break;
      case 'box': drawBox(g, x, y, s, S); break;
      case 'kiln': drawKiln(g, x, y, s, S, t); break;
      case 'door': drawDoor(g, x, y, s, S, t); break;
    }
    g.restore();
  }

  function drawModal(g, S, t) {
    var m = Sh.modal, u = L.u, R = L.RfCss * u, cx = L.cssW / 2 * u, cy = L.cssH / 2 * u;
    m.t += 1 / 60; var a = Math.min(1, m.t * 5);
    g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(6,4,3,0.62)'; circle(g, cx, cy, R); g.fill();
    if (m.type === 'medal') {
      var md = S.medals[m.i]; drawMedal(g, cx, cy, R * 0.62 * (0.8 + 0.2 * a), K.Album.medalImage(md), false);
      var p = 0.5 + 0.5 * Math.sin(t * 3);                   // a soft ring says: touch to go back into this picture
      g.strokeStyle = 'rgba(255,240,200,' + (0.25 + 0.35 * p).toFixed(2) + ')'; g.lineWidth = 3 * u; circle(g, cx, cy, R * 0.7 + p * 6 * u); g.stroke();
      g.restore(); return;
    }
    var page = m.type === 'box' ? m.opts.slice(m.page * PER, m.page * PER + PER) : m.opts;
    page.forEach(function (o) {
      var x = o.cx * u, y = o.cy * u, s = o.s * u * 0.9;
      g.fillStyle = 'rgba(255,240,220,0.07)'; circle(g, x, y, s * 0.46); g.fill();
      if (m.type === 'tube') {
        var cur = S.tube.type === o.tube.type, tt = o.tube.type === 'w2' ? { type: 'w2', n: cur ? S.tube.n : 6 } : o.tube;
        drawTube(g, x, y, s * 1.1, tt);
        if (cur) { g.strokeStyle = 'rgba(255,246,220,0.85)'; g.lineWidth = 2.5 * u; circle(g, x, y, s * 0.47); g.stroke(); }
      } else if (m.type === 'light') {
        drawLight(g, x, y, s * 1.1, o.light, t);
        if (S.light === o.light) { g.strokeStyle = 'rgba(255,246,220,0.85)'; g.lineWidth = 2.5 * u; circle(g, x, y, s * 0.47); g.stroke(); }
      } else {
        var kd = K.Kinds.byKey(o.key); litGrain(g, x, y - s * 0.05, s * 0.62, kd);
        var n = Math.min(5, S.inv[o.key] || 0);                // how many: little dots, never a number
        for (var d = 0; d < n; d++) { g.fillStyle = 'rgba(255,240,210,0.8)'; circle(g, x + (d - (n - 1) / 2) * s * 0.11, y + s * 0.38, s * 0.035); g.fill(); }
      }
    });
    if (m.type === 'box' && m.pages > 1) [m.prev, m.next].forEach(function (b, j) {
      var x = b.cx * u, y = b.cy * u, r = b.s * u * 0.45, d = j ? 1 : -1;
      g.fillStyle = 'rgba(255,240,210,0.55)'; g.beginPath(); g.moveTo(x + d * r, y); g.lineTo(x - d * r * 0.6, y - r * 0.8); g.lineTo(x - d * r * 0.6, y + r * 0.8); g.closePath(); g.fill();
    });
    if (m.type === 'box' && !m.opts.length) { g.strokeStyle = 'rgba(255,240,220,0.15)'; g.lineWidth = 2 * u; circle(g, cx, cy, R * 0.2); g.stroke(); }
    g.restore();
  }

  Sh.draw = function (g, Lay, S, t, invite) {
    if (!L) return;
    var u = L.u, dt = Math.min(0.05, Math.max(0, t - lastT)); lastT = t; lastDraw = performance.now() / 1000;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // wipe the margins back to the dark of the tube
    var regs = [[0, 0, L.bx, L.H], [L.bx + L.bw, 0, L.W - L.bx - L.bw, L.H], [L.bx, 0, L.bw, L.by], [L.bx, L.by + L.bh, L.bw, L.H - L.by - L.bh]];
    regs.forEach(function (r) { if (r[2] > 0 && r[3] > 0) { if (Sh.bg) g.drawImage(Sh.bg, r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3]); else { g.fillStyle = '#030202'; g.fillRect(r[0], r[1], r[2], r[3]); } } });
    // a thin brass string the medals hang from
    var m0 = byId.medal0, m5 = byId.medal5;
    if (visible(byId.lens, S) && m0) {
      g.strokeStyle = 'rgba(190,140,80,0.5)'; g.lineWidth = Math.max(1, 1.2 * u); g.beginPath();
      var rows = {}; items.forEach(function (it) { if (it.type === 'medal') { var k = Math.round(it.y); (rows[k] = rows[k] || []).push(it); } });
      Object.keys(rows).forEach(function (k) {
        var row = rows[k], yy = (row[0].cy - row[0].s * 0.3) * u;
        g.moveTo((row[0].x + 4) * u, yy - 3 * u); g.quadraticCurveTo((row[0].x + row[row.length - 1].x + row[0].s) / 2 * u, yy + 4 * u, (row[row.length - 1].x + row[0].s - 4) * u, yy - 3 * u);
      });
      g.stroke();
    }
    var inv = invite && invite.item, kilnOpen = S.kiln.open && !S.kiln.start;
    items.forEach(function (it) {
      if (inv === it || (kilnOpen && (it.type === 'shape' || it.type === 'box') && visible(it, S))) {
        var p = 0.5 + 0.5 * Math.sin(t * (inv === it ? 3 : 4)), x = it.cx * u, y = it.cy * u, r = it.s * u * 0.55;
        var gg = g.createRadialGradient(x, y, r * 0.3, x, y, r);
        gg.addColorStop(0, inv === it ? 'rgba(255,240,200,' + (0.3 * p).toFixed(2) + ')' : 'rgba(255,170,90,' + (0.22 * p).toFixed(2) + ')'); gg.addColorStop(1, 'rgba(255,220,160,0)');
        g.fillStyle = gg; circle(g, x, y, r); g.fill();
      }
      drawItem(g, it, S, t);
    });
    for (var i = sparks.length - 1; i >= 0; i--) {
      var sp = sparks[i]; sp.t += dt; if (sp.t > 2.2) { sparks.splice(i, 1); continue; }
      var a = 1 - sp.t / 2.2, sx = sp.it.cx * u, sy = sp.it.cy * u, ss = sp.it.s * u;
      g.save(); g.globalAlpha = a; g.strokeStyle = 'rgba(255,246,220,0.8)'; g.lineWidth = 2 * u; circle(g, sx, sy, ss * (0.3 + 0.3 * sp.t)); g.stroke(); g.restore();
      twinkle(g, sx + ss * 0.3, sy - ss * 0.3, ss * 0.2 * a, t * 2, 0); twinkle(g, sx - ss * 0.32, sy + ss * 0.1, ss * 0.15 * a, t * 2, 1.3);
    }
    if (invite && invite.item && !Sh.modal) {
      var it2 = invite.item, ph = invite.t % 1.6, press = ph > 0.9 && ph < 1.3 ? Math.sin((ph - 0.9) / 0.4 * Math.PI) : 0;
      var ia = Math.min(1, invite.t * 2) * Math.min(1, Math.max(0, 6.5 - invite.t) * 2);
      K.drawHand(g, (it2.cx + it2.s * 0.18) * u, (it2.cy + it2.s * 0.2) * u, u * Math.min(1, it2.s / 90), ia * 0.9, press);
    }
    if (Sh.modal) drawModal(g, S, t);
    for (i = flies.length - 1; i >= 0; i--) {
      var f = flies[i]; f.t += dt; var e = Math.min(1, f.t / f.dur), ee = e * e * (3 - 2 * e);
      var fx = (f.x0 + (f.x1 - f.x0) * ee) * u, fy = (f.y0 + (f.y1 - f.y0) * ee - Math.sin(e * Math.PI) * 60) * u;
      if (f.medal) drawMedal(g, fx, fy, 22 * u * (1.6 - 0.6 * e), K.Album.medalImage(S.medals[S.medals.length - 1]), false);
      else { litGrain(g, fx, fy, (f.big ? 46 : 34) * u * (1 - 0.3 * e), f.kd); if (f.big) twinkle(g, fx + 12 * u, fy - 12 * u, 14 * u, t * 3, 0); }
      if (e >= 1) { flies.splice(i, 1); Sh.dirty = true; }
    }
    Sh.dirty = false;
  };
  Sh.paint = { kiln: drawKiln, box: drawBox, lit: litGrain, light: drawLight, tube: drawTube };
})();
