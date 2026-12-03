/* f09 まんげきょう — main: the wheel you turn, the loop, the picture.
   Cause and effect, nothing else: grains move -> the mirrors show a new pattern.
   Small turn  = grains of this chamber tumble (small change).
   Long turn   = the wall of the chamber sweeps past and a chamber with other
                 colours and shapes rolls into view (the big change, one at a time). */
(function () {
  'use strict';
  var K = window.K, P = K.P, TAU = Math.PI * 2, SQ3 = Math.sqrt(3);
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var q = {}; location.search.slice(1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[p[0]] = p[1] === undefined ? '1' : p[1]; });

  var RING = 3.05;                 // field radius / circumradius of one mirror triangle
  var S_W = SQ3 * P.VIEW_C;        // side of the mirror triangle in wheel units
  var H_STEP = 1 / 120;
  var LIM = 0.314, RUB = 0.1, PUSH = 0.62, W0 = 14, VMAX = 2.6, ADV_DUR = 3.0;
  var SWAY = 0.2, FIRST_AUTO = 26, AUTO_GAP = 30, AUTO_IDLE = 8, IRIS = 1.6;

  var world = K.buildWorld(20261203);
  var cells = world.cells, kinds = world.kinds, rnd = world.rnd;

  var L = null, src, sctx, mip, mctx, bg, overlay, tiles, glintHi, glintSpark;
  var renderScale = 0, pinned = false, force = 3;

  function pickScale() {
    if (q.q) { pinned = true; return parseFloat(q.q); }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(1, Math.min(dpr, Math.sqrt(4.4e6 / (window.innerWidth * window.innerHeight))));
  }

  function build() {
    var cssW = window.innerWidth, cssH = window.innerHeight;
    var W = Math.max(2, Math.round(cssW * renderScale)), H = Math.max(2, Math.round(cssH * renderScale));
    canvas.width = W; canvas.height = H; canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    var Rf = 0.492 * Math.min(W, H), c = Rf / RING, s = c * SQ3, h = 1.5 * c, pad = 2;
    L = { W: W, H: H, cssW: cssW, cssH: cssH, u: renderScale, cx: Math.round(W / 2), cy: Math.round(H / 2), Rf: Rf, c: c, s: s, h: h, pad: pad, k: s / S_W };
    L.bx = Math.max(0, Math.floor(L.cx - Rf - 2)); L.by = Math.max(0, Math.floor(L.cy - Rf - 2));
    L.bw = Math.min(W, Math.ceil(L.cx + Rf + 2)) - L.bx; L.bh = Math.min(H, Math.ceil(L.cy + Rf + 2)) - L.by;
    L.ox = pad + s / 2; L.oy = pad + 2 * h / 3;
    src = K.mk(Math.ceil(s) + pad * 2, Math.ceil(h) + pad * 2); sctx = src.getContext('2d');
    mip = K.mk(Math.ceil(src.width / 2), Math.ceil(src.height / 2)); mctx = mip.getContext('2d');
    bg = K.buildBacklight(src.width, src.height);
    var sp = K.buildSprites(kinds, L.k); glintHi = sp.hi; glintSpark = sp.spark;
    tiles = K.buildTiles(L);
    overlay = K.buildOverlay(L, tiles);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(overlay, 0, 0);
    force = 3;
  }

  /* ---------------- the wheel ---------------- */
  var ROCK = 0, ADV = 1;
  var wheel = { t: 0, theta: 0, omega: 0, chamber: 0, off: 0, offRaw: 0, offVel: 0, mode: ROCK,
                advT: 0, advDur: 1, advFrom: 0, advTo: 0, advDir: 1, advMid: false, advances: 0, lastAdv: 0, settleUntil: 0, firstAdvAt: -1, real: 0, firstAdvReal: -1 };
  var pointers = {}, nPointers = 0, idle = 0, everTouched = false, dragSign = 1;
  var sway = { on: false, from: 0, to: 0, t: 0, dur: 3.2, hold: 0 };
  var hint = { alpha: 0, show: true };

  function chamberIndex(c) { return ((c % P.N) + P.N) % P.N; }
  function wakeAll() { for (var i = 0; i < cells.length; i++) cells[i].wake(); }

  function startAdvance(dir) {
    var w = wheel;
    w.mode = ADV; w.advDir = dir; w.advFrom = w.theta; w.advTo = (w.chamber + dir) * P.DELTA;
    w.advDur = Math.max(1.8, ADV_DUR * Math.pow(Math.abs(w.advTo - w.advFrom) / P.DELTA, 0.6));
    w.advT = 0; w.advMid = false; sway.on = false; wakeAll();
  }

  function wheelStep(dt) {
    var w = wheel, prev = w.theta, sg, over, tgt, acc, u, e;
    w.t += dt;
    if (w.mode === ADV) {
      w.advT += dt; u = Math.min(1, w.advT / w.advDur); e = u * u * (3 - 2 * u);
      w.theta = w.advFrom + (w.advTo - w.advFrom) * e;
      if (!w.advMid && Math.abs(w.theta - w.chamber * P.DELTA) >= P.DELTA / 2) {
        w.advMid = true;                                    // the dividing wall is passing the middle of the view
        var sc = K.CHAMBERS[chamberIndex(w.chamber + w.advDir)].scale;
        K.Audio.setScale(sc); K.Audio.arrive(sc);
      }
      if (u >= 1) {
        w.chamber += w.advDir; w.theta = w.chamber * P.DELTA; w.off = 0; w.offRaw = 0; w.offVel = 0; w.mode = ROCK;
        w.settleUntil = w.t + 1.0; w.advances++; w.lastAdv = w.t; if (w.firstAdvAt < 0) { w.firstAdvAt = w.t; w.firstAdvReal = w.real; }
        idle = Math.min(idle, 1.5);
        K.Audio.tock();
      }
    } else {
      if (nPointers === 0) idle += dt; else idle = 0;
      // nobody is touching: the tube is rocked gently, then held still, then rocked back
      if (nPointers === 0 && idle > (everTouched ? 3.5 : 1.0) && w.t >= w.settleUntil) {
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
          if (over > PUSH) startAdvance(sg);
          else if (nPointers === 0) w.offRaw -= sg * Math.min(over, 1.2 * dt);
        }
      }
      if (w.mode === ROCK) {
        if (w.advances === 0 ? w.real >= FIRST_AUTO : (idle >= AUTO_IDLE && w.t - w.lastAdv >= AUTO_GAP)) startAdvance(1);
      }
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

  /* ---------------- input: anything the hand does turns the wheel ---------------- */
  function drag(px, py, dx, dy) {
    var dist = Math.hypot(dx, dy); if (!dist) return;
    var rx = px - L.cssW / 2, ry = py - L.cssH / 2, rl = Math.hypot(rx, ry);
    var tang = rl > 1 ? (rx * dy - ry * dx) / rl : 0;
    if (Math.abs(tang) >= 0.35 * dist) dragSign = tang > 0 ? 1 : -1;
    if (wheel.mode === ROCK) wheel.offRaw += dragSign * dist / (0.42 * Math.min(L.cssW, L.cssH));
    sway.on = false;
  }
  function tap() {                                              // a tap on the tube makes the grains hop
    if (wheel.mode !== ROCK) return;
    var cur = chamberIndex(wheel.chamber);
    for (var i = 0; i < cells.length; i++) if (cells[i].chamber === cur) cells[i].jolt(0.85, rnd);
  }
  function down(id, x, y) {
    K.Audio.unlock(); K.Audio.setScale(K.CHAMBERS[chamberIndex(wheel.chamber)].scale);
    if (!pointers[id]) nPointers++;
    pointers[id] = { x: x, y: y, t0: performance.now(), moved: 0 };
    everTouched = true; hint.show = false; idle = 0; sway.on = false;
  }
  function move(id, x, y) {
    var p = pointers[id]; if (!p) return;
    var dx = x - p.x, dy = y - p.y; p.moved += Math.hypot(dx, dy);
    drag(p.x, p.y, dx, dy); p.x = x; p.y = y;
  }
  function up(id) {
    var p = pointers[id]; if (!p) return;
    if (p.moved < 14 && performance.now() - p.t0 < 400) tap();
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
  function renderSource() {
    var g = sctx, k = L.k, ox = L.ox, oy = L.oy - P.VIEW_Y * k, W = src.width, H = src.height;
    var pass, ci, c, i, n, kd, X, Y, cs, sn, hf, a, al;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(bg, 0, 0);
    g.globalCompositeOperation = 'multiply';                   // coloured glass over back light
    for (pass = 0; pass < 2; pass++) {
      for (ci = 0; ci < cells.length; ci++) {
        c = cells[ci]; if ((c.layer === 'A') !== (pass === 1)) continue;
        for (i = 0, n = c.n; i < n; i++) {
          kd = kinds[c.kind[i]]; hf = kd.half; X = ox + c.x[i] * k; Y = oy + c.y[i] * k;
          if (X < -hf || Y < -hf || X > W + hf || Y > H + hf) continue;
          a = c.a[i]; cs = Math.cos(a); sn = Math.sin(a);
          g.setTransform(cs, sn, -sn, cs, X, Y); g.drawImage(kd.sprite, -hf, -hf);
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
    // glints
    g.globalCompositeOperation = 'lighter';
    var gs, gx, gy, gi;
    for (ci = 0; ci < cells.length; ci++) {
      c = cells[ci]; if (c.layer !== 'A') continue;
      for (i = 0, n = c.n; i < n; i++) {
        kd = kinds[c.kind[i]]; if (!kd.glint) continue;
        hf = kd.half; X = ox + c.x[i] * k; Y = oy + c.y[i] * k;
        if (X < -hf || Y < -hf || X > W + hf || Y > H + hf) continue;
        a = c.a[i];
        if (kd.glint === 1) {                                  // round: the highlight stays where the light is
          al = 0.62 + 0.14 * Math.sin(a * 3); gx = X - 0.36 * kd.drawR; gy = Y - 0.4 * kd.drawR; gs = 0.24 * kd.drawR; gi = glintHi;
        } else {                                               // cut: a facet flashes as it turns through the light
          al = Math.cos(2 * (a - 0.7)); if (al <= 0) continue; al = al * al; al = al * al * al; if (al < 0.05) continue;
          cs = Math.cos(a); sn = Math.sin(a); gx = X + (0.22 * cs + 0.18 * sn) * kd.drawR; gy = Y + (0.22 * sn - 0.18 * cs) * kd.drawR;
          gs = (0.2 + 0.3 * al) * kd.drawR; al *= 0.9; gi = glintSpark;
        }
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = al; g.drawImage(gi, gx - gs, gy - gs, gs * 2, gs * 2);
      }
    }
    // what the three mirrors leave open: one triangle
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
    g.beginPath(); g.moveTo(L.pad + L.s / 2, L.pad); g.lineTo(L.pad, L.pad + L.h); g.lineTo(L.pad + L.s, L.pad + L.h); g.closePath();
    g.fillStyle = '#000'; g.fill();
    g.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, mip.width, mip.height); mctx.drawImage(src, 0, 0, mip.width, mip.height);
  }

  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function handParts(g, fn) {
    rr(g, -10, -2, 20, 60, 10); fn();
    rr(g, 10, 30, 14, 28, 7); fn(); rr(g, 22, 34, 13, 26, 6.5); fn(); rr(g, 33, 39, 11, 24, 5.5); fn();
    rr(g, -12, 42, 56, 44, 16); fn();
    g.save(); g.translate(-9, 64); g.rotate(-0.75); rr(g, -24, -9, 32, 18, 9); fn(); g.restore();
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
    g.globalAlpha = hint.alpha;
    g.translate(x, y); g.scale(u * 1.15, u * 1.15);
    g.beginPath(); g.arc(0, 0, 25, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
    g.translate(0, 5); g.rotate(-0.22); g.lineJoin = 'round';
    g.strokeStyle = 'rgba(40,26,20,0.65)'; g.lineWidth = 6; handParts(g, function () { g.stroke(); });
    g.fillStyle = '#fffaf2'; handParts(g, function () { g.fill(); });
    g.restore();
  }

  function render() {
    renderSource();
    var g = ctx, i, n = tiles.length, t, m, sw = src.width, sh = src.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.save(); g.beginPath(); g.rect(L.bx, L.by, L.bw, L.bh); g.clip();
    g.fillStyle = '#000'; g.fillRect(L.bx, L.by, L.bw, L.bh);
    for (i = 0; i < n; i++) {
      t = tiles[i]; m = t.m; g.globalAlpha = t.alpha; g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      if (t.depth >= 3) g.drawImage(mip, 0, 0, sw, sh); else g.drawImage(src, 0, 0);
    }
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    g.drawImage(overlay, L.bx, L.by, L.bw, L.bh, L.bx, L.by, L.bw, L.bh);
    if (hint.alpha > 0.01) drawHint();
    if (wheel.t < IRIS) {                                      // the eye arrives at the eyepiece
      var u = wheel.t / IRIS, e = 1 - Math.pow(1 - u, 3), r = L.Rf * (0.04 + 1.25 * e);
      var ig = g.createRadialGradient(L.cx, L.cy, r * 0.72, L.cx, L.cy, r);
      ig.addColorStop(0, 'rgba(3,2,2,0)'); ig.addColorStop(1, 'rgba(3,2,2,1)');
      g.fillStyle = ig; g.fillRect(L.bx, L.by, L.bw, L.bh);
    }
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

  /* ---------------- loop ---------------- */
  var last = 0, accum = 0, wasActive = false, fps = { n: 0, t: 0, v: 0 };
  function frame(now) {
    requestAnimationFrame(frame);
    var dtMs = now - last; last = now;
    if (document.hidden || !L) return;
    wheel.real += Math.min(1, Math.max(0, dtMs / 1000));     // wall clock while the page is visible
    var dt = Math.min(0.05, Math.max(0, dtMs / 1000)), steps = 0, i, c, hitV = 0, hitR = 0, energy = 0, awake = false;
    accum += dt;
    var cur = chamberIndex(wheel.chamber), nxt = chamberIndex(wheel.chamber + wheel.advDir);
    while (accum >= H_STEP && steps < 5) {
      accum -= H_STEP; steps++;
      wheelStep(H_STEP);
      for (i = 0; i < cells.length; i++) {
        c = cells[i]; if (!c.awake) continue;
        c.step(H_STEP, wheel.theta, wheel.omega);
        if (c.chamber === cur || (wheel.mode === ADV && c.chamber === nxt)) {
          if (c.hitV > hitV) { hitV = c.hitV; hitR = c.hitR; }
          energy += c.energy;
        }
      }
    }
    if (steps === 5) accum = 0;
    for (i = 0; i < cells.length; i++) if (cells[i].awake) { awake = true; break; }
    if (hitV > 0.3) K.Audio.hit(hitV, hitR);
    K.Audio.rattle(awake ? Math.sqrt(energy) * 0.05 : 0);

    var wantHint = (hint.show || idle > 22) && nPointers === 0 && wheel.t > 1.2 ? 1 : 0;
    var ha = hint.alpha + Math.max(-dt * 4, Math.min(dt * 1.6, wantHint - hint.alpha));
    var hintMoving = Math.abs(ha - hint.alpha) > 1e-4; hint.alpha = ha;

    var active = awake || wheel.omega !== 0 || hintMoving || force > 0 || wheel.t < IRIS + 0.1;
    if (active) {
      render(); if (force > 0) force--;
      if (wasActive) govern(dtMs);
      if (q.fps) {
        fps.n++; fps.t += dtMs; if (fps.t > 500) { fps.v = Math.round(1000 * fps.n / fps.t); fps.n = 0; fps.t = 0; }
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 150 * L.u, 22 * L.u); ctx.fillStyle = '#8f8'; ctx.font = (14 * L.u) + 'px monospace';
        ctx.fillText(fps.v + ' fps  x' + renderScale.toFixed(2), 6 * L.u, 16 * L.u);
      }
    }
    wasActive = active;
  }

  function resize() { renderScale = pickScale(); gov.done = false; gov.tried = false; gov.n = 0; gov.sum = 0; build(); }
  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(resize, 120); });
  window.addEventListener('orientationchange', function () { clearTimeout(rsT); rsT = setTimeout(resize, 250); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) K.Audio.suspend(); else { last = performance.now(); force = 3; K.Audio.unlock(); } });

  resize();
  K.Audio.setScale(K.CHAMBERS[0].scale);
  K.debug = { wheel: wheel, cells: cells, layout: function () { return L; }, scale: function () { return renderScale; }, tiles: function () { return tiles; },
              hint: hint, advance: startAdvance, tap: tap };
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
})();
