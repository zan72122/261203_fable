/* 火山の噴火 — 湯気・噴煙・噴石（火のしぶき）
   粒は世界座標(m)で動かし、毎フレーム画面へ投影する。煙は半分の解像度の板にまとめて描く。 */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U;
  var SM = VO.smoke = { puffs: [], bombs: [] };
  var MAXP = 300, MAXB = 170;
  var sprites = { steam: [], ash: [] };
  var cv, cx, sw, sh, sscale = 0.5;
  var PP = {};

  /* もこもこした煙の絵：大小の球を重ねた形を、左上からの光で陰をつける */
  function makePuff(size, seed, base, shade, rim) {
    var c = U.makeCanvas(size, size), x = c.getContext('2d');
    var rnd = U.rng(seed), R = size / 2;
    var id = x.createImageData(size, size), d = id.data;
    var balls = [[0, 0.05, 0.5]];
    for (var i = 0; i < 7; i++) { var a = rnd() * U.TAU, rr = 0.18 + rnd() * 0.22; balls.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.8 - 0.06, 0.26 + rnd() * 0.16]); }
    for (var j = 0; j < 16; j++) { var a2 = rnd() * U.TAU, r2 = 0.38 + rnd() * 0.18; balls.push([Math.cos(a2) * r2, Math.sin(a2) * r2 * 0.82 - 0.04, 0.09 + rnd() * 0.1]); }
    var lx = -0.62, ly = -0.55, lz = 0.56;
    for (var py = 0; py < size; py++) for (var px = 0; px < size; px++) {
      var u = (px + 0.5) / R - 1, v = (py + 0.5) / R - 1;
      var best = -1, nx = 0, ny = 0, nz = 0;
      for (var k = 0; k < balls.length; k++) {
        var b = balls[k], dx = u - b[0], dy = v - b[1], q = b[2] * b[2] - dx * dx - dy * dy;
        if (q > 0) { var hz = Math.sqrt(q) + b[2] * 0.4; if (hz > best) { best = hz; nx = dx / b[2]; ny = dy / b[2]; nz = Math.sqrt(q) / b[2]; } }
      }
      var o = (py * size + px) * 4;
      if (best < 0) { d[o + 3] = 0; continue; }
      var nn = U.vn(px * 0.22 + seed * 7, py * 0.22) - 0.5, n2 = U.vn(px * 0.6 + 3, py * 0.6 + seed) - 0.5;
      nx += nn * 0.5; ny += n2 * 0.5;
      var l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
      var dif = Math.max(0, nx * lx + ny * ly + nz * lz);
      var lit = U.clamp(0.28 + dif * 0.85 + nn * 0.12, 0, 1.15);
      var edge = U.sstep(0, 0.22, best - 0.04 + nn * 0.08);
      var rimL = Math.pow(1 - nz, 3) * rim;
      d[o] = Math.min(255, base[0] * lit + shade[0] * (1 - lit) + rimL * 60);
      d[o + 1] = Math.min(255, base[1] * lit + shade[1] * (1 - lit) + rimL * 60);
      d[o + 2] = Math.min(255, base[2] * lit + shade[2] * (1 - lit) + rimL * 60);
      d[o + 3] = 255 * edge * (0.85 + 0.15 * (n2 + 0.5));
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  /* 時間帯の色をかけた絵（かけ算で陰影は残す） */
  var tinted = { steam: [], ash: [] }, tintKey = '';
  function retint(m) {
    var key = (m[0] | 0) + ',' + (m[1] | 0) + ',' + (m[2] | 0);
    if (key === tintKey) return;
    tintKey = key;
    ['steam', 'ash'].forEach(function (kind) {
      for (var i = 0; i < sprites[kind].length; i++) {
        var b = sprites[kind][i], c = tinted[kind][i];
        if (!c) { c = tinted[kind][i] = U.makeCanvas(b.width, b.height); }
        var x = c.getContext('2d');
        x.globalCompositeOperation = 'copy'; x.drawImage(b, 0, 0);
        x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgb(' + key + ')'; x.fillRect(0, 0, c.width, c.height);
        x.globalCompositeOperation = 'destination-in'; x.drawImage(b, 0, 0);
        x.globalCompositeOperation = 'source-over';
      }
    });
  }

  /* やわらかい湯気の絵（ふちが薄く、すけていて、すじのある形） */
  function makeSoft(size, seed) {
    var c = U.makeCanvas(size, size), x = c.getContext('2d');
    var rnd = U.rng(seed), R = size / 2;
    var id = x.createImageData(size, size), d = id.data;
    var bl = [];
    for (var i = 0; i < 7; i++) { var a = rnd() * U.TAU, rr = rnd() * 0.36; bl.push([Math.cos(a) * rr * 0.8, Math.sin(a) * rr, 0.2 + rnd() * 0.18]); }
    for (var py = 0; py < size; py++) for (var px = 0; px < size; px++) {
      var u = (px + 0.5) / R - 1, v = (py + 0.5) / R - 1, s0 = 0;
      for (var k = 0; k < bl.length; k++) { var b = bl[k], dx = u - b[0], dy = v - b[1]; s0 += Math.exp(-(dx * dx + dy * dy) / (b[2] * b[2])); }
      /* 上下にのびるすじ（ゆらぐ湯気） */
      var n = U.fbm(px * 0.055 + seed * 3, py * 0.022 + seed, 4), n2 = U.fbm(px * 0.11 + 40, py * 0.11 + seed * 2, 3);
      s0 *= 0.32 + 0.68 * U.sstep(0.2, 0.85, n * 0.75 + n2 * 0.4);
      var rr2 = u * u + v * v; s0 *= 1 - U.sstep(0.45, 1.0, rr2);
      var o = (py * size + px) * 4;
      /* 光の向きの陰はほとんどつけない（湯気はすけて明るい） */
      var lit = 0.92 + 0.1 * (1 - v) * 0.5;
      d[o] = 255 * lit; d[o + 1] = 255 * lit; d[o + 2] = 255 * Math.min(1, lit * 1.03);
      d[o + 3] = 255 * U.clamp(1 - Math.exp(-s0 * 1.2), 0, 1);
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  SM.init = function () {
    for (var i = 0; i < 6; i++) {
      sprites.steam.push(makeSoft(96, 11 + i * 7));
      sprites.ash.push(makePuff(112, 51 + i * 5, [196, 190, 184], [70, 66, 66], 0.3));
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
      spr: (Math.random() * 6) | 0, rot: 0, spin: 0 };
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
      /* 画面の上へ出ていったものは消す */
      var cam = VO.cam, Zc = p.z - cam.z;
      if (Zc > 1 && cam.hY - cam.f * (p.y - p.r * 1.2 - cam.h) / Zc < -20) { P.splice(i, 1); continue; }
      /* まわりの空気を巻きこんで太る（上がった距離に比例） */
      p.r += dt * p.grow * (p.kind === 1 ? (4 + Math.abs(p.vy) * 0.13 + (p.y > 2600 ? 12 : 0)) : 2.6 + Math.abs(p.vy) * 0.09 + p.r * 0.02);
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
    var ta = env.tintA, mt = [255 + (env.tint8[0] - 255) * ta, 255 + (env.tint8[1] - 255) * ta, 255 + (env.tint8[2] - 255) * ta];
    /* 少しずつしか変わらないので、8段階ごとに作り直す */
    mt[0] = Math.round(mt[0] / 8) * 8; mt[1] = Math.round(mt[1] / 8) * 8; mt[2] = Math.round(mt[2] / 8) * 8;
    retint(mt);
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
      var spr = (p.kind === 1 ? tinted.ash : tinted.steam)[p.spr];
      cx.globalAlpha = al;
      var d = rad * 2.2;
      if (p.kind === 0) {
        /* 湯気は、はじめ縦長にのぼり、だんだん横にひろがる */
        var tall = 1 + 0.6 * U.sat(1 - rad / 40);   /* 小さい湯気ほど細く縦にのびる */
        var dw = d * (0.85 + 0.45 * f) / Math.sqrt(tall), dh = d * (1.2 - 0.1 * f) * tall;
        cx.drawImage(spr, x - dw / 2, y - dh * 0.6, dw, dh);
      } else if (p.rot) {
        cx.setTransform(Math.cos(p.rot), Math.sin(p.rot), -Math.sin(p.rot), Math.cos(p.rot), x, y);
        cx.drawImage(spr, -d / 2, -d / 2, d, d);
      } else cx.drawImage(spr, x - d / 2, y - d / 2, d, d);
      n++;
    }
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1;
    /* 時間帯の色にそめる */
    cx.globalCompositeOperation = 'source-atop';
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
