/* 火山の噴火 — 湯気・噴煙・噴石（火のしぶき）
   粒は世界座標(m)で動かし、毎フレーム画面へ投影する。煙は半分の解像度の板にまとめて描く。 */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U;
  var SM = VO.smoke = { puffs: [], bombs: [] };
  var MAXP = 260, MAXB = 170;
  var sprites = { steam: [], ash: [] };
  var cv, cx, sw, sh, sscale = 0.5;
  var PP = {};

  /* もこもこした煙の絵（上から光が当たる） */
  function makePuff(size, seed, base, shade) {
    var c = U.makeCanvas(size, size), x = c.getContext('2d');
    var rnd = U.rng(seed), R = size / 2;
    var id = x.createImageData(size, size), d = id.data;
    /* こぶ（小さな球）をいくつか重ねた形 */
    var lumps = [];
    for (var i = 0; i < 9; i++) {
      var a = rnd() * U.TAU, rr = rnd() * 0.42;
      lumps.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.85 - 0.05, 0.32 + rnd() * 0.22]);
    }
    lumps.push([0, 0, 0.5]);
    for (var py = 0; py < size; py++) for (var px = 0; px < size; px++) {
      var u = (px + 0.5) / R - 1, v = (py + 0.5) / R - 1;
      var dens = 0, ny = 0, nx = 0;
      for (var k = 0; k < lumps.length; k++) {
        var L = lumps[k], dx = u - L[0], dy = v - L[1], q = (dx * dx + dy * dy) / (L[2] * L[2]);
        if (q < 1) { var w = (1 - q) * (1 - q); dens += w; nx += dx / L[2] * w; ny += dy / L[2] * w; }
      }
      var nz = U.vn(px * 0.18 + seed * 13, py * 0.18) * 0.5 + U.vn(px * 0.45 + 7, py * 0.45 + seed) * 0.3;
      dens = dens * (0.75 + nz * 0.5);
      var al = U.sstep(0.05, 0.6, dens);
      /* 光：左上から */
      var lit = U.clamp(0.62 - (nx * 0.35 + ny * 0.55) / (dens + 0.3) + (nz - 0.4) * 0.3, 0.12, 1.1);
      var o = (py * size + px) * 4;
      d[o] = base[0] * lit + shade[0] * (1 - lit);
      d[o + 1] = base[1] * lit + shade[1] * (1 - lit);
      d[o + 2] = base[2] * lit + shade[2] * (1 - lit);
      d[o + 3] = al * 255;
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  SM.init = function () {
    for (var i = 0; i < 4; i++) {
      sprites.steam.push(makePuff(72, 11 + i * 7, [252, 252, 255], [150, 160, 178]));
      sprites.ash.push(makePuff(72, 51 + i * 5, [168, 160, 152], [62, 58, 58]));
    }
    SM.sprites = sprites;
  };
  SM.resize = function (W, H) {
    sw = Math.ceil(W * sscale); sh = Math.ceil(H * sscale);
    if (!cv) { cv = U.makeCanvas(sw, sh); cx = cv.getContext('2d'); }
    else { cv.width = sw; cv.height = sh; }
    SM.cv = cv;
  };

  /* 煙の粒：kind 0 湯気（白）、1 火山灰の噴煙 */
  SM.add = function (kind, x, y, z, vx, vy, vz, r, life, alpha, grow) {
    var P = SM.puffs;
    if (P.length >= MAXP) {
      /* いちばん古い湯気と入れかえる */
      var oi = -1, oa = -1;
      for (var i = 0; i < P.length; i++) { var a = P[i].age / P[i].life; if (a > oa) { oa = a; oi = i; } }
      if (oa < 0.4) return null;
      P.splice(oi, 1);
    }
    var p = { kind: kind, x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, r: r, life: life, age: 0, a: alpha, grow: grow || 1,
      spr: (Math.random() * 4) | 0, rot: Math.random() * U.TAU, spin: (Math.random() - 0.5) * 0.15 };
    P.push(p);
    return p;
  };
  SM.bomb = function (x, y, z, vx, vy, vz, size) {
    if (SM.bombs.length >= MAXB) return;
    SM.bombs.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, px: 0, py: 0, ok: false, age: 0, life: 6, s: size || 1, heat: 1 });
  };

  SM.update = function (dt, wind) {
    var P = SM.puffs, i;
    for (i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      p.age += dt;
      if (p.age >= p.life) { P.splice(i, 1); continue; }
      /* 上へ行くほど風が強い */
      var wx = wind.x * (0.4 + Math.max(0, p.y - 300) * 0.0011), wz = wind.z * (0.4 + Math.max(0, p.y) * 0.0006);
      var k = p.kind === 1 ? 0.55 : 0.9;
      p.vx += (wx - p.vx) * Math.min(1, k * dt);
      p.vz += (wz - p.vz) * Math.min(1, k * dt);
      if (p.kind === 1) {
        /* 噴煙：最初は勢いよく、だんだん浮力だけで */
        var buoy = 26 + 30 * (1 - Math.min(1, p.age / 9));
        p.vy += (buoy - p.vy) * Math.min(1, 0.55 * dt);
        if (p.y > 3200) p.vy *= Math.exp(-dt * 0.8);
      } else {
        p.vy += (p.lift || 14) * 0.1 * dt;
        p.vy *= Math.exp(-dt * 0.12);
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.r += dt * p.grow * (p.kind === 1 ? (14 + Math.abs(p.vy) * 0.18) : 3.2 + p.r * 0.05);
      p.rot += p.spin * dt;
    }
    var B = SM.bombs, G = 9.8 * 3.2;
    for (i = B.length - 1; i >= 0; i--) {
      var b = B[i];
      b.age += dt;
      b.vy -= G * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.heat -= dt * 0.22;
      var gh = VO.lava.surfH(b.x, b.z);
      if (b.y < gh || b.age > b.life || b.heat <= 0) {
        if (b.y < gh && b.heat > 0.2 && SM.onLand) SM.onLand(b);
        B.splice(i, 1);
      }
    }
  };

  /* 煙を板に描く。env.tint, env.lit（溶岩の照り返し）など */
  SM.draw = function (ctx, env, view) {
    var P = SM.puffs, cam = VO.cam;
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.clearRect(0, 0, sw, sh);
    if (!P.length) return;
    /* 遠い順 */
    P.sort(function (a, b) { return b.z - a.z; });
    var s = sscale, n = 0;
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      cam.P(p.x, p.y, p.z, PP);
      var rad = p.r * PP.s * s;
      if (rad < 0.6) continue;
      var x = PP.x * s, y = PP.y * s;
      if (x + rad < 0 || x - rad > sw || y + rad < 0 || y - rad > sh) continue;
      var f = p.age / p.life;
      var al = p.a * U.sstep(0, 0.12, f) * (1 - U.sstep(0.55, 1, f));
      if (al < 0.01) continue;
      var spr = (p.kind === 1 ? sprites.ash : sprites.steam)[p.spr];
      cx.globalAlpha = al;
      var d = rad * 2.2;
      if (p.rot) {
        cx.setTransform(Math.cos(p.rot), Math.sin(p.rot), -Math.sin(p.rot), Math.cos(p.rot), x, y);
        cx.drawImage(spr, -d / 2, -d / 2, d, d);
      } else cx.drawImage(spr, x - d / 2, y - d / 2, d, d);
      n++;
    }
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1;
    /* 時間帯の色にそめる */
    cx.globalCompositeOperation = 'source-atop';
    if (env.tintA > 0.01) { cx.fillStyle = U.rgb(env.tint8, env.tintA); cx.fillRect(0, 0, sw, sh); }
    /* 溶岩の照り返し（下から） */
    var L = env.lights;
    for (var j = 0; j < L.length; j++) {
      var l = L[j];
      if (l.a < 0.01) continue;
      cam.P(l.x, l.y, l.z, PP);
      var lx = PP.x * s, ly = PP.y * s, lr = l.r * PP.s * s;
      var gr = cx.createRadialGradient(lx, ly, 0, lx, ly, lr);
      gr.addColorStop(0, 'rgba(255,150,60,' + (l.a).toFixed(3) + ')');
      gr.addColorStop(0.45, 'rgba(235,90,30,' + (l.a * 0.55).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(200,60,20,0)');
      cx.fillStyle = gr;
      cx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    }
    cx.globalCompositeOperation = 'source-over';
    ctx.drawImage(cv, 0, 0, sw, sh, view.x, view.y, view.w, view.h);
    SM.drawn = n;
  };

  /* 火のしぶき（加算で光る線） */
  SM.drawBombs = function (ctx, env) {
    var B = SM.bombs, cam = VO.cam; if (!B.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < B.length; i++) {
      var b = B[i];
      cam.P(b.x, b.y, b.z, PP);
      var x = PP.x, y = PP.y;
      if (!b.ok) { b.px = x; b.py = y; b.ok = true; }
      var h = Math.max(0, b.heat);
      var a = Math.min(1, h * 1.4) * env.bombA;
      if (a > 0.02) {
        var gcol = (150 + 100 * h) | 0, bcol = (40 + 90 * h * h) | 0;
        ctx.strokeStyle = 'rgba(255,' + gcol + ',' + bcol + ',' + a.toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, b.s * PP.s * 14);
        ctx.beginPath(); ctx.moveTo(b.px, b.py); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke();
      }
      b.px = x; b.py = y;
    }
    ctx.globalCompositeOperation = 'source-over';
  };
})(window);
