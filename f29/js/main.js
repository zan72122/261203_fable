/* ガラス吹き工房 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U, V = GB.view, cam = GB.cam;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var G = GB.game, S = GB.studio, SH = GB.shelf, P = GB.pipe, D = GB.glassDraw;
  var params = (g.location && g.location.search) || '';
  var speed = /speed=(\d+(\.\d+)?)/.exec(params); speed = speed ? parseFloat(speed[1]) : 1;

  /* 工房の映りこみ（反射の向き → 光） */
  var STUDIO_L = [
    { x: -0.5, y: -0.45, wx: 0.2, wy: 0.2, r: 255, g: 200, b: 130, i: 1.0 },
    { x: 0.05, y: -0.9, wx: 0.7, wy: 0.16, r: 200, g: 208, b: 225, i: 0.65 },
    { x: 0.72, y: -0.2, wx: 0.12, wy: 0.3, r: 255, g: 220, b: 180, i: 0.35 }
  ];
  var STUDIO_AMB = [80, 52, 34];

  /* 小さな絵：きらめき・合図の輪 */
  GB.drawStar = function (c, x, y, r, a) {
    c.fillStyle = 'rgba(255,255,250,' + (0.9 * a).toFixed(3) + ')';
    c.beginPath();
    c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r * 0.22, y); c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r * 0.22, y); c.quadraticCurveTo(x, y, x, y - r); c.fill();
    c.beginPath();
    c.moveTo(x - r * 0.7, y); c.quadraticCurveTo(x, y, x, y - r * 0.16); c.quadraticCurveTo(x, y, x + r * 0.7, y);
    c.quadraticCurveTo(x, y, x, y + r * 0.16); c.quadraticCurveTo(x, y, x - r * 0.7, y); c.fill();
    var gr = c.createRadialGradient(x, y, 0, x, y, r * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,' + (0.8 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(x - r * 0.5, y - r * 0.5, r, r);
  };
  GB.drawHint = function (c, x, y, r, t) {
    for (var k = 0; k < 2; k++) {
      var p = ((t * 0.7 + k * 0.5) % 1), rr = r * (0.7 + p * 0.6), a = (1 - p) * 0.55;
      c.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; c.lineWidth = 3 + (1 - p) * 3;
      c.beginPath(); c.arc(x, y, rr, 0, 6.283); c.stroke();
    }
  };

  function build() {
    S.build(); SH.build(); P.layoutDishes();
  }
  SH.seed();
  SH.layout(); SH.assignSeeds();
  build();
  var lastW0 = V.W, lastH0 = V.H;
  G.init();

  function studioLook(gl) {
    return { phi: gl.phi, heat: gl.glow, emit: gl.emit, tc: gl.tc, sigma: gl.color.sig, dens: 1, lights: STUDIO_L, amb: STUDIO_AMB, spec: 0.9, gq: V.gq };
  }

  /* ---------- 描画 ---------- */
  function render() {
    var dpr = V.dpr, W = V.W, H = V.H, t = S.t;
    var oxA = -cam.pan * W, oxB = W * (1 - cam.pan);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (cam.pan < 0.999) ctx.drawImage(S.bg, Math.round(oxA * dpr), 0, Math.round(W * dpr), Math.round(H * dpr));
    if (cam.pan > 0.001) SH.draw(ctx, oxB);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var gl = G.glass;
    if (cam.pan < 0.999) {
      /* 工房の場面の中だけに描く（竿などが棚の場面にはみ出さない） */
      ctx.save(); ctx.beginPath(); ctx.rect(oxA, 0, W, H); ctx.clip();
      drawStudio(oxA, gl, t);
      ctx.restore();
    }
    if (G.phase === 'carry' && G.carry && G.carry.ox !== undefined) drawCarry(gl);
    drawFx(t);
  }

  function drawStudio(ox, gl, t) {
    var W = V.W, H = V.H, L = V.L, s = V.s;
    S.drawLive(ctx, ox);
    var tp = G.tipPos(), tx = tp.x + ox, ty = tp.y;
    var onPipe = G.phase !== 'carry' && G.phase !== 'shelf' && G.phase !== 'back';
    var mid = gl.u1 * 0.5, cx = tx + L.ax * mid * s, cy = ty + L.ay * mid * s, mr = gl.maxR() * s;
    /* 熱いガラスの光が床・台を照らす */
    if (onPipe && gl.emit > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      var fy = L.floorY + (H - L.floorY) * 0.3, e = gl.emit;
      ctx.save(); ctx.translate(cx, fy); ctx.scale(1, 0.25);
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, mr * 3.2);
      gr.addColorStop(0, 'rgba(255,110,30,' + (0.28 * e).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,110,30,0)');
      ctx.fillStyle = gr; ctx.fillRect(-mr * 3.2, -mr * 3.2, mr * 6.4, mr * 6.4);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }
    /* 色ガラスの皿 */
    G.dishA = U.approach(G.dishA, (G.phase === 'pick' || G.phase === 'dip' || G.phase === 'out') ? 1 : 0, 4, 1 / 60);
    if (G.dishA > 0.01 && P.dishes.length) {
      ctx.save(); ctx.translate(ox, 0); P.drawDishes(ctx, G.dishA, t, G.pick);
      if (G.phase === 'pick' && G.pt > 2.5) { var hd = P.dishes[G.colorNext % P.dishes.length]; GB.drawHint(ctx, hd.x, hd.y - 6, hd.r * 1.3, t); }
      ctx.restore();
    }
    /* 竿 */
    var st = { x: tx, y: ty, ax: L.ax, ay: L.ay, phi: gl.phi, glow: onPipe ? 0.12 + 0.88 * gl.emit : 0.1 };
    P.drawRollers(ctx, st, ox);
    P.draw(ctx, st);
    /* ガラス */
    if (onPipe) {
      D.render(ctx, gl, { ox: tx, oy: ty, ax: L.ax, ay: L.ay, s: s }, studioLook(gl));
      drawSeeds(gl, tx, ty, L.ax, L.ay, s);
      if (gl.chips) drawChips(gl, tx, ty, L.ax, L.ay, s);
      /* まわりのにじむ光 */
      if (gl.emit > 0.02) {
        ctx.globalCompositeOperation = 'lighter';
        var gr2 = ctx.createRadialGradient(cx, cy, mr * 0.4, cx, cy, mr * 2.6);
        var e2 = gl.emit * S.flick;
        gr2.addColorStop(0, 'rgba(255,120,40,' + (0.2 * e2).toFixed(3) + ')'); gr2.addColorStop(0.5, 'rgba(255,80,20,' + (0.07 * e2).toFixed(3) + ')'); gr2.addColorStop(1, 'rgba(255,60,10,0)');
        ctx.fillStyle = gr2; ctx.fillRect(cx - mr * 2.6, cy - mr * 2.6, mr * 5.2, mr * 5.2);
        ctx.globalCompositeOperation = 'source-over';
      }
      /* 合図：押して吹く（玉の上で輪がふくらむ）／回す（竿のまわりを回る点） */
      if (G.hint > 0.02) { ctx.globalAlpha = G.hint * 0.7; GB.drawHint(ctx, cx, cy, mr * 1.3, t); ctx.globalAlpha = 1; }
      if (G.hintSpin > 0.02) drawSpinHint(tx - L.ax * s * 9, ty - L.ay * s * 9, s, t, G.hintSpin);
    }
  }

  /* 小さな気泡（回すと一緒に回る。冷めるとよく見える） */
  function drawSeeds(gl, ox, oy, ax, ay, s) {
    var px = -ay, py = ax, vis = 0.15 + 0.85 * U.sstep(0.3, 1, gl.tc);
    for (var i = 0; i < gl.seeds.length; i++) {
      var sd = gl.seeds[i], u = gl.u0 + (gl.u1 - gl.u0) * sd.x, a = gl.at(u);
      if (a.R < 0.3) continue;
      var rad = a.Ri + (a.R - a.Ri) * sd.d, ang = sd.a + gl.phi, cs = Math.cos(ang);
      var v = a.C + rad * Math.sin(ang);
      var x = ox + ax * u * s + px * v * s, y = oy + ay * u * s + py * v * s;
      var r = Math.max(1.2, sd.r * s), al = vis * (cs > 0 ? 0.8 : 0.35);
      ctx.strokeStyle = 'rgba(255,255,255,' + (al * 0.7).toFixed(3) + ')'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + (al * 0.8).toFixed(3) + ')';
      ctx.fillRect(x - r * 0.45, y - r * 0.55, r * 0.5, r * 0.4);
    }
  }

  /* 色ガラスのかけら（皿で転がしたあと）：玉にくっつき、ふくらむと溶けてなじむ */
  function drawChips(gl, ox, oy, ax, ay, s) {
    var px = -ay, py = ax, col = U.mix(gl.color.dish, [255, 120, 40], 0.3), melt = U.sstep(0.0, 0.22, gl.b);
    if (melt >= 1) return;
    var stick = G.phase === 'dip' ? U.sstep(1.0, 2.0, G.pickT) : 1;
    for (var i = 0; i < gl.chips.length; i++) {
      var c = gl.chips[i];
      if (c.on > 1 + stick) continue;
      var u = gl.u0 + (gl.u1 - gl.u0) * c.x, a = gl.at(u);
      if (a.R < 0.4) continue;
      var ang = c.a + gl.phi, cs = Math.cos(ang);
      if (cs < 0.05) continue;
      var v = a.C + a.R * Math.sin(ang);
      var x = ox + ax * u * s + px * v * s, y = oy + ay * u * s + py * v * s;
      var r = c.s * s * (1 + melt * 1.5) * (0.5 + 0.5 * cs);
      ctx.fillStyle = U.rgb(U.mul(col, 0.8), (1 - melt) * 0.7 * cs);
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.4 + 0.6 * cs), Math.atan2(py, px), 0, 6.283); ctx.fill();
    }
  }

  function drawSpinHint(x, y, s, t, a) {
    var rx = s * 1.7, ry = s * 2.4;
    ctx.save(); ctx.globalAlpha = a;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y, rx * 0.5, ry, 0, 0, 6.283); ctx.stroke();
    for (var k = 0; k < 3; k++) {
      var ang = t * 3 + k * 2.094, cs = Math.cos(ang);
      var px = x + Math.cos(ang) * rx * 0.5, py = y + Math.sin(ang) * ry;
      ctx.fillStyle = 'rgba(255,255,255,' + (cs > 0 ? 0.95 : 0.35).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(px, py, 6, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }

  /* 運ぶとき：工房の光から窓の光へ */
  function drawCarry(gl) {
    var c = G.carry, k = cam.pan;
    var lights = k < 0.5 ? STUDIO_L : SH.lights, amb = k < 0.5 ? STUDIO_AMB : SH.amb;
    D.render(ctx, gl, { ox: c.ox, oy: c.oy, ax: Math.cos(c.a), ay: Math.sin(c.a), s: c.s },
      { phi: gl.phi, heat: 1, emit: 0, tc: 1, sigma: gl.color.sig, dens: 1, lights: lights, amb: amb, spec: 1.0, gq: Math.min(1.4, V.gq * 1.4) });
    /* 起き上がったら、開いた口が上から少し見える */
    var up = U.sstep(0.35, 0.05, Math.abs(c.a - Math.PI / 2)) * U.sstep(0.5, 0.9, gl.flare);
    if (up > 0.01) SH.drawMouth(ctx, gl, c.ox, c.oy, c.s, up);
  }

  function drawFx(t) {
    if (G.sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < G.sparks.length; i++) {
        var s = G.sparks[i], a = Math.sin(s.l / s.L * Math.PI);
        GB.drawStar(ctx, s.x - cam.pan * V.W * (G.phase === 'carry' ? 0 : 1), s.y, s.r * (0.5 + 0.5 * a), a);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (G.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (G.flash * 0.5).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  var ptrs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: g.performance.now() }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    GB.audio.unlock();
    var p = pos(e); ptrs[e.pointerId] = p;
    G.down(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    var q = ptrs[e.pointerId]; if (!q) return;
    var p = pos(e), dt = (p.t - q.t) / 1000;
    if (dt <= 0) return;
    G.move(p.x - q.x, p.y - q.y, dt);
    ptrs[e.pointerId] = p;
  });
  function up(e) { GB.audio.unlock(); delete ptrs[e.pointerId]; if (!Object.keys(ptrs).length) G.up(); }
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { GB.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  var lastW = lastW0, lastH = lastH0;
  function doResize() {
    V.resize(); S.build();
    /* 大きさが同じ（画質だけ変えた）なら、花瓶の絵は作り直さない */
    SH.resize(V.W === lastW && V.H === lastH);
    lastW = V.W; lastH = V.H;
    P.layoutDishes();
  }
  document.addEventListener('visibilitychange', function () { GB.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) {
    V.quality = q; V.gq = U.clamp(0.8 * Math.sqrt(q), 0.45, 0.8);
    lastAdapt = g.performance.now(); ft.length = 0;
    /* 画面の細かさだけを変える（背景の絵は作り直さない：引っかかりを出さない） */
    V.resize();
  }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.4) { ceil = V.quality * 0.95; setQuality(V.quality * 0.8); }
    else if (avg < 17.5 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { G.update(dt); S.update(dt); P.update(dt); }
    GB.audio.spin(G.glass.omega);
    var t0 = g.performance.now();
    render();
    GB.renderMs = g.performance.now() - t0;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  GB.render = render;
})(window);
