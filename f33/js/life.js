/* 雲海 — 小さな動き：村の明かり・車のライト・鳥・流れ星・さわった所の霧 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, V = UK.view, Wd = UK.world;
  var Lf = UK.life = {};

  /* ---------- 村の明かり ---------- */
  var lights = [], road = [], car = null;
  Lf.setup = function () {
    lights = Wd.lights();
    var C = UK.cloud, G = C.G, p = {};
    lights.forEach(function (l) {
      l.vis = false;
      if (!V.proj(l.x, l.y, l.z, p)) return;
      l.sx = p.x; l.sy = p.y; l.zc = p.z;
      /* 地形にかくれていないか */
      var i = Math.floor(p.x / C.LR), j = Math.floor(p.y / C.LR);
      if (i < 0 || j < 0 || i >= C.lw || j >= C.lh) return;
      var gz = G.gz[j * C.lw + i];
      l.vis = !(gz < p.z * 0.97);
    });
    /* 車の道（盆地の川ぞい） */
    road = [];
    var R = Wd.RIVER;
    for (var i = 4; i < 11; i++) {
      var a = R[i], b = R[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz);
      for (var s = 0; s < l; s += 40) {
        var x = a[0] + dx * s / l - dz / l * 75, z = a[1] + dz * s / l + dx / l * 75;
        road.push([x, z, Wd.h(x, z) + 2]);
      }
    }
    car = { s: 0.15, v: 0.012, dir: 1 };
  };
  var pp = {}, pp2 = {};
  function glow(ctx, x, y, r, c, a) {
    var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, U.css(c, a)); gr.addColorStop(0.25, U.css(c, a * 0.35)); gr.addColorStop(1, U.css(c, 0));
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  /* 霧の下：霧が薄いうちは光の点、濃くなるとぼんやりした光の玉になって消える */
  Lf.drawLights = function (ctx, P, t) {
    var k = V.k, e = UK.sky.L.e, C = UK.cloud;
    var dark = U.sstep(1.5, -4, e);
    if (dark <= 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < lights.length; i++) {
      var l = lights[i];
      if (!l.vis || P.T > l.off + 6) continue;
      var on = dark * (1 - U.sstep(l.off, l.off + 2, P.T));
      if (on <= 0.01) continue;
      var tau = C.fogAt(l.x, l.z, l.y - 6, P);
      var tw = 0.85 + 0.15 * Math.sin(t * 3.1 + l.ph) * Math.sin(t * 1.7 + l.ph * 2);
      var a = l.b * on * tw * Math.exp(-tau / 55);
      if (a < 0.01) continue;
      var spread = 1 + Math.min(tau, 120) / 14;
      glow(ctx, l.sx, l.sy, 3.2 * k * spread, l.c, Math.min(1, a / Math.sqrt(spread)));
      if (tau < 25) { ctx.fillStyle = U.css([1, 0.96, 0.85], a * (1 - tau / 25)); ctx.fillRect(l.sx - 0.6 * k, l.sy - 0.6 * k, 1.2 * k, 1.2 * k); }
    }
    /* 車 */
    if (car && road.length > 2 && P.T < 34) {
      car.s += car.v * (1 / 60) * car.dir;
      if (car.s > 1 || car.s < 0) { car.dir *= -1; car.s = U.clamp(car.s, 0, 1); }
      var f = car.s * (road.length - 2), i0 = f | 0, tt = f - i0, a0 = road[i0], a1 = road[i0 + 1];
      var x = U.lerp(a0[0], a1[0], tt), z = U.lerp(a0[1], a1[1], tt), y = U.lerp(a0[2], a1[2], tt);
      if (V.proj(x, y, z, pp)) {
        var tauc = C.fogAt(x, z, y - 2, P), ac = dark * Math.exp(-tauc / 40);
        /* 向かってくる時は白いライト、遠ざかる時は赤いランプ */
        var toward = (a1[1] - a0[1]) * car.dir < 0;
        var col = toward ? [1, 0.97, 0.88] : [1, 0.25, 0.15];
        if (ac > 0.02) glow(ctx, pp.x, pp.y, (toward ? 4.5 : 2.6) * k * (1 + tauc / 30), col, ac * (toward ? 0.9 : 0.6));
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 霧のひとかたまり（さわった所にすぐ出る） ---------- */
  var puffs = [];
  Lf.puff = function (sx, sy) {
    for (var i = 0; i < 7; i++) puffs.push({ x: sx + U.rand(-30, 30) * V.k, y: sy + U.rand(-10, 10) * V.k, vx: U.rand(-14, 14) * V.k, vy: U.rand(-4, 2) * V.k, r: U.rand(16, 30) * V.k, life: 0, L: U.rand(2.2, 3.4) });
    if (puffs.length > 60) puffs.splice(0, puffs.length - 60);
  };
  Lf.drawPuffs = function (ctx, dt) {
    if (!puffs.length) return;
    var c = UK.sky.L.camb, col = U.add(U.mul(c, 1.25), UK.sky.L.cglow, 0.4);
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i]; p.life += dt;
      if (p.life > p.L) { puffs.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += 22 * V.k * dt;
      var a = U.sstep(0, 0.35, p.life) * (1 - U.sstep(p.L * 0.45, p.L, p.life)) * 0.5;
      var gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      gr.addColorStop(0, U.css(col, a)); gr.addColorStop(0.6, U.css(col, a * 0.45)); gr.addColorStop(1, U.css(col, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.6, p.r * 0.7, 0, 0, U.TAU); ctx.fill();
    }
  };

  /* ---------- 流れ星 ---------- */
  var stars = [];
  Lf.shootingStar = function (sx, sy) {
    var a = U.rand(0.35, 0.6) * (Math.random() < 0.5 ? 1 : -1);
    stars.push({ x: sx, y: Math.min(sy, V.hy * 0.7), vx: Math.cos(a) * 900 * V.k * (a > 0 ? 1 : -1) * 0.6, vy: Math.abs(Math.sin(a)) * 520 * V.k, life: 0, L: 0.9 });
    UK.audio && UK.audio.cue('star');
  };
  Lf.drawStars = function (ctx, dt) {
    for (var i = stars.length - 1; i >= 0; i--) {
      var s = stars[i]; s.life += dt;
      if (s.life > s.L) { stars.splice(i, 1); continue; }
      var x = s.x + s.vx * s.life, y = s.y + s.vy * s.life, a = Math.sin(s.life / s.L * Math.PI);
      var gr = ctx.createLinearGradient(x, y, x - s.vx * 0.16, y - s.vy * 0.16);
      gr.addColorStop(0, 'rgba(255,255,240,' + (0.95 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(200,220,255,0)');
      ctx.strokeStyle = gr; ctx.lineWidth = 1.6 * V.k; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx * 0.16, y - s.vy * 0.16); ctx.stroke();
    }
  };

  /* ---------- 鳥（雲海の上を飛んでいく） ---------- */
  var birds = [];
  Lf.birds = function (sx, sy) {
    if (birds.length > 24) return;
    var dir = sx < V.W * 0.5 ? 1 : -1, n = 5 + Math.floor(Math.random() * 4), sc = U.rand(0.7, 1.15) * V.k;
    var y0 = Math.min(sy, V.hy + (V.H - V.hy) * 0.35);
    for (var i = 0; i < n; i++) {
      birds.push({ x: sx - dir * i * U.rand(14, 26) * sc, y: y0 + (i % 2 ? 1 : -1) * i * U.rand(4, 9) * sc, vx: dir * U.rand(70, 95) * sc, vy: U.rand(-14, -4) * sc, ph: Math.random() * 6, s: sc * U.rand(0.85, 1.1), life: 0 });
    }
    UK.audio && UK.audio.cue('birds');
  };
  Lf.drawBirds = function (ctx, dt) {
    if (!birds.length) return;
    var e = UK.sky.L.e, col = e < -2 ? 'rgba(20,22,34,0.85)' : 'rgba(34,30,36,0.82)';
    ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = birds.length - 1; i >= 0; i--) {
      var b = birds[i]; b.life += dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy *= Math.exp(-0.3 * dt); b.ph += dt * 9;
      if (b.x < -100 * V.k || b.x > V.W + 100 * V.k || b.life > 30) { birds.splice(i, 1); continue; }
      var w = 7 * b.s, f = Math.sin(b.ph), dir = b.vx > 0 ? 1 : -1;
      ctx.lineWidth = 1.6 * b.s;
      ctx.beginPath();
      ctx.moveTo(b.x - w, b.y - f * w * 0.55);
      ctx.quadraticCurveTo(b.x - w * 0.45, b.y - f * w * 0.15 - w * 0.12, b.x + dir * w * 0.08, b.y);
      ctx.quadraticCurveTo(b.x + w * 0.45, b.y - f * w * 0.15 - w * 0.12, b.x + w, b.y - f * w * 0.55);
      ctx.stroke();
    }
  };
})(window);
