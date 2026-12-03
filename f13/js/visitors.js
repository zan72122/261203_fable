// 葉を食べに来るバッタ、花に来るチョウ、触った所の波紋、ヒントの手
(function () {
  'use strict';
  var OJ = window.OJ, Sc = OJ.Scene, P = OJ.Plant;
  var V = OJ.Visitors = { hoppers: [], butterflies: [], ripples: [], onLeave: null, onLand: null };

  var KINDS = [
    { body: [150, 196, 70], dark: [72, 112, 36], light: [214, 230, 130], eye: [70, 52, 36], len: 4.4 },   // きみどり
    { body: [176, 168, 84], dark: [102, 96, 46], light: [222, 214, 150], eye: [72, 50, 34], len: 4.2 },   // うす茶
    { body: [170, 206, 84], dark: [86, 124, 40], light: [226, 238, 150], eye: [66, 50, 36], len: 3.2 },   // 子ども
    { body: [184, 150, 96], dark: [112, 86, 52], light: [228, 204, 156], eye: [60, 42, 30], len: 4.0 }    // 茶色
  ];

  // ---------------- バッタ ----------------
  // 状態: 0 飛んで来る, 1 葉の上, 2 びっくり, 3 跳んでいく, 4 いなくなった
  V.spawnHopper = function (pair, delay, kind) {
    var h = {
      pair: pair, leaf: pair.leaf, state: -1, t: -(delay || 0), kind: KINDS[kind % KINDS.length],
      x: 0, y: 0, sc: 1, flip: false, rot: 0, sx: 0, sy: 0, ex: 0, ey: 0, dur: 1.15,
      ph: Math.random() * 6, munch: 0, startleT: 0.15 + Math.random() * 0.12, lifted: 0, wave: V.wave
    };
    V.hoppers.push(h);
    return h;
  };

  function anchor(h, out) {
    var pr = h.pair, k = Sc.f / pr.sz;
    out[0] = pr.sx; out[1] = pr.sy - 0.15 * k; out[2] = h.kind.len * k / 100;
    // 羽片の向きに合わせて向きを決める
    var pn = pr.pin, cr = Sc.r, cu = Sc.u;
    var rx = pn.r[0] * cr[0] + pn.r[1] * cr[1] + pn.r[2] * cr[2], ry = -(pn.r[0] * cu[0] + pn.r[1] * cu[1] + pn.r[2] * cu[2]);
    out[3] = rx; out[4] = ry;
    return out;
  }
  var A = [0, 0, 0, 0, 0];

  V.update = function (now, dt) {
    var W = Sc.BW, H = Sc.BH, i;
    for (i = V.hoppers.length - 1; i >= 0; i--) {
      var h = V.hoppers[i];
      h.t += dt;
      if (h.state === -1) {
        if (h.t < 0) continue;
        // 画面の外から跳んでくる
        anchor(h, A);
        var fromLeft = A[0] < W * 0.5;
        h.sx = fromLeft ? -W * 0.06 : W * 1.06;
        h.sy = A[1] - H * (0.15 + Math.random() * 0.2);
        h.flip = !fromLeft;
        h.state = 0; h.t = 0;
        if (V.onJump) V.onJump(h, 0.6);
      }
      if (h.state === 0) {
        anchor(h, A);
        var k = Math.min(1, h.t / h.dur);
        var e = k;
        h.x = OJ.lerp(h.sx, A[0], e);
        h.y = OJ.lerp(h.sy, A[1], e) - Math.sin(Math.PI * k) * H * 0.22;
        h.sc = A[2] * (1 + 0.25 * Math.sin(Math.PI * k));
        var vy = OJ.lerp(h.sy, A[1], Math.min(1, k + 0.02)) - Math.sin(Math.PI * Math.min(1, k + 0.02)) * H * 0.22 - h.y;
        h.rot = OJ.clamp(Math.atan2(vy, (h.flip ? -1 : 1) * Math.abs(A[0] - h.sx) * 0.02) * 0.5, -0.6, 0.6) * (h.flip ? -1 : 1);
        if (k >= 1) {
          h.state = 1; h.t = 0; h.leaf.hop++;
          h.flip = A[3] < 0;
          if (V.onLand) V.onLand(h);
        }
      } else if (h.state === 1) {
        anchor(h, A);
        h.x = A[0]; h.y = A[1]; h.sc = A[2];
        var ang = Math.atan2(A[4], Math.abs(A[3]) + 1e-3);
        h.rot = OJ.clamp(ang * 0.5, -0.25, 0.25) * (h.flip ? -1 : 1);
        h.munch += dt;
        if (P.disturbed(h.pair) > 0.10) {
          h.state = 2; h.t = 0;
        }
      } else if (h.state === 2) {
        // びっくり: 少しかがんでから跳ぶ (葉といっしょに動く)
        anchor(h, A);
        h.x = A[0]; h.y = A[1]; h.sc = A[2];
        if (h.t >= h.startleT) {
          h.state = 3; h.t = 0; h.leaf.hop--;
          var cx = Sc.cx;
          var dir = h.x < cx ? -1 : 1;
          if (Math.abs(h.x - cx) < W * 0.08) dir = Math.random() < 0.5 ? -1 : 1;
          h.flip = dir < 0;
          h.sx = h.x; h.sy = h.y;
          h.ex = h.x + dir * W * (0.45 + Math.random() * 0.2);
          h.ey = h.y - H * (0.25 + Math.random() * 0.25);
          h.dur = 0.95;
          if (V.onJump) V.onJump(h, 1);
        }
      } else if (h.state === 3) {
        var k2 = h.t / h.dur;
        h.x = OJ.lerp(h.sx, h.ex, k2);
        h.y = OJ.lerp(h.sy, h.ey, k2) - Math.sin(Math.PI * Math.min(1, k2)) * H * 0.16;
        h.sc *= 1 + dt * 0.25;
        h.rot = (-0.55 + k2 * 0.9) * (h.flip ? -1 : 1);
        if (k2 >= 1 || h.x < -W * 0.15 || h.x > W * 1.15 || h.y < -H * 0.2) {
          h.state = 4;
          if (V.onLeave) V.onLeave(h);
          V.hoppers.splice(i, 1);
        }
      }
    }
    updateButterflies(now, dt);
    for (i = V.ripples.length - 1; i >= 0; i--) {
      V.ripples[i].t += dt;
      if (V.ripples[i].t > V.ripples[i].life) V.ripples.splice(i, 1);
    }
  };

  // まだ画面にいる (または来る途中の) バッタの数
  V.active = function () {
    var n = 0;
    for (var i = 0; i < V.hoppers.length; i++) if (V.hoppers[i].state !== 4) n++;
    return n;
  };
  // 葉の上にいる (または向かっている) バッタの数
  V.onPlant = function () {
    var n = 0;
    for (var i = 0; i < V.hoppers.length; i++) if (V.hoppers[i].state <= 2) n++;
    return n;
  };
  V.sitting = function () {
    for (var i = 0; i < V.hoppers.length; i++) if (V.hoppers[i].state === 1) return V.hoppers[i];
    return null;
  };

  // バッタの絵 (横向き・右向きが基準)。単位は体長 100。足元が原点。
  function hindLeg(g, ext, crouch, col, colD, colL, near) {
    var hipx = 0, hipy = -16 + crouch * 4;
    var kx = OJ.lerp(-34, -26, ext), ky = OJ.lerp(-46 + crouch * 8, -10, ext);
    var fx = OJ.lerp(-42, -66, ext), fy = OJ.lerp(-1, 10, ext);
    // もも (太く、ひし形の模様)
    var dx = kx - hipx, dy = ky - hipy, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    g.beginPath();
    g.moveTo(hipx + nx * 6, hipy + ny * 6);
    g.quadraticCurveTo((hipx + kx) / 2 + nx * 9.5, (hipy + ky) / 2 + ny * 9.5, kx + nx * 2.2, ky + ny * 2.2);
    g.lineTo(kx - nx * 2.2, ky - ny * 2.2);
    g.quadraticCurveTo((hipx + kx) / 2 - nx * 4.5, (hipy + ky) / 2 - ny * 4.5, hipx - nx * 5.5, hipy - ny * 5.5);
    g.closePath();
    if (near) {
      var gf = g.createLinearGradient(hipx + nx * 8, hipy + ny * 8, hipx - nx * 6, hipy - ny * 6);
      gf.addColorStop(0, OJ.rgb([colL[0], colL[1], colL[2]]));
      gf.addColorStop(1, OJ.rgb(col));
      g.fillStyle = gf;
      g.fill();
      g.strokeStyle = OJ.rgb(colD); g.lineWidth = 1.4;
      g.stroke();
      // 杉の葉のような模様
      g.strokeStyle = OJ.rgb(colD, 0.55); g.lineWidth = 0.9;
      g.beginPath();
      for (var i = 1; i < 6; i++) {
        var t = i / 6, cx = hipx + dx * t + nx * 2, cy = hipy + dy * t + ny * 2;
        g.moveTo(cx + nx * 4 - dx / l * 3, cy + ny * 4 - dy / l * 3); g.lineTo(cx, cy); g.lineTo(cx - nx * 3 - dx / l * 3, cy - ny * 3 - dy / l * 3);
      }
      g.stroke();
    } else {
      g.fillStyle = OJ.rgb([colD[0] * 0.95, colD[1] * 0.95, colD[2] * 0.95]);
      g.fill();
    }
    // すね (細い)
    g.strokeStyle = OJ.rgb(near ? colD : [colD[0] * 0.75, colD[1] * 0.75, colD[2] * 0.75]);
    g.lineWidth = 2.8;
    g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.lineTo(fx - 5, fy + 0.5); g.stroke();
  }

  function drawHopper(g, h, now) {
    var c = h.kind, sc = h.sc;
    if (sc <= 0) return;
    var crouch = 0, ext = 0, bob = 0;
    if (h.state === 1) { bob = Math.sin(h.munch * 9 + h.ph) * 0.8; }
    if (h.state === 2) { crouch = Math.min(1, h.t / h.startleT) ; }
    if (h.state === 0) { var k = h.t / h.dur; ext = k < 0.85 ? 1 - k * 0.6 : (1 - k) * 2; crouch = k > 0.9 ? (k - 0.9) * 8 : 0; }
    if (h.state === 3) { var k3 = h.t / h.dur; ext = k3 < 0.25 ? 1 : 1 - (k3 - 0.25) * 0.7; }
    g.save();
    g.translate(h.x, h.y);
    g.rotate(h.rot);
    g.scale(h.flip ? -sc : sc, sc);
    g.lineCap = 'round'; g.lineJoin = 'round';
    var col = c.body, colD = c.dark, colL = c.light;
    // 葉の上の接地影
    if (h.state === 1 || h.state === 2) {
      g.fillStyle = 'rgba(20,40,10,0.28)';
      g.beginPath(); g.ellipse(-6, 1, 40, 5, 0, 0, 6.283); g.fill();
    }
    g.translate(0, crouch * 4 + bob * 0.3);
    // 葉の緑にまぎれないよう、うすい影のふちどり
    g.fillStyle = 'rgba(20,30,10,0.22)';
    g.beginPath(); g.ellipse(-8, -22, 56, 17, 0, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(32, -24, 17, 16, 0, 0, 6.283); g.fill();
    // 向こう側の足
    hindLeg(g, ext, crouch, col, colD, colL, false);
    g.strokeStyle = OJ.rgb([colD[0] * 0.8, colD[1] * 0.8, colD[2] * 0.8]); g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(20, -14); g.lineTo(27, -6); g.lineTo(31, 0);
    g.moveTo(10, -13); g.lineTo(6, -5); g.lineTo(9, 0);
    g.stroke();
    // おなか
    var gb = g.createLinearGradient(0, -32, 0, -8);
    gb.addColorStop(0, OJ.rgb([col[0] * 1.08, col[1] * 1.08, col[2] * 1.05]));
    gb.addColorStop(1, OJ.rgb(colL));
    g.fillStyle = gb;
    g.beginPath();
    g.moveTo(-56, -17);
    g.bezierCurveTo(-46, -30, -18, -31, 6, -29);
    g.lineTo(8, -12);
    g.bezierCurveTo(-14, -9, -44, -9, -56, -17);
    g.closePath();
    g.fill();
    // 節の線
    g.strokeStyle = OJ.rgb(colD, 0.35); g.lineWidth = 1;
    g.beginPath();
    for (var s = 0; s < 6; s++) { var sx = -44 + s * 8; g.moveTo(sx, -12.5); g.lineTo(sx + 1.5, -18); }
    g.stroke();
    // はね (たたんだ前ばね)
    g.fillStyle = OJ.rgb([col[0] * 0.9, col[1] * 0.92, col[2] * 0.85]);
    g.beginPath();
    g.moveTo(10, -31);
    g.bezierCurveTo(-10, -35, -40, -31, -60, -22);
    g.bezierCurveTo(-42, -23, -14, -23, 8, -24);
    g.closePath();
    g.fill();
    g.strokeStyle = OJ.rgb(colL, 0.5); g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(6, -29); g.quadraticCurveTo(-24, -31, -54, -23); g.stroke();
    // 手前の後ろ足
    hindLeg(g, ext, crouch, col, colD, colL, true);
    // むね
    var gt = g.createLinearGradient(0, -36, 0, -12);
    gt.addColorStop(0, OJ.rgb([col[0] * 1.12, col[1] * 1.1, col[2] * 1.05]));
    gt.addColorStop(1, OJ.rgb(col));
    g.fillStyle = gt;
    g.beginPath();
    g.moveTo(4, -13); g.lineTo(4, -31);
    g.quadraticCurveTo(15, -38, 27, -33);
    g.lineTo(28, -14);
    g.quadraticCurveTo(16, -10, 4, -13);
    g.fill();
    // あたま (まるく、少し前下がり)
    var hb = (h.state === 1 ? Math.sin(h.munch * 9 + h.ph) * 1.2 : 0);
    g.save();
    g.translate(33, -23 + hb * 0.4);
    var gh = g.createRadialGradient(-3, -6, 2, 0, 0, 14);
    gh.addColorStop(0, OJ.rgb([col[0] * 1.2, col[1] * 1.15, col[2] * 1.1]));
    gh.addColorStop(1, OJ.rgb(col));
    g.fillStyle = gh;
    g.beginPath(); g.ellipse(0, 0, 12.5, 12, 0.35, 0, 6.283); g.fill();
    // 口
    g.fillStyle = OJ.rgb(colD);
    g.beginPath(); g.ellipse(9, 8 + (h.state === 1 ? Math.abs(Math.sin(h.munch * 9 + h.ph)) * 1.5 : 0), 3.2, 2.4, 0.4, 0, 6.283); g.fill();
    // 目 (大きく、光る点)
    g.fillStyle = OJ.rgb(c.eye);
    g.beginPath(); g.ellipse(2.5, -3.5, 5.6, 6.6, 0.15, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath(); g.arc(0.8, -6.2, 2.0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.arc(4.6, -0.8, 0.9, 0, 6.283); g.fill();
    // 触角
    var up = h.state === 2 ? -8 : 0, sw = Math.sin(now * 3 + h.ph) * 3;
    g.strokeStyle = OJ.rgb(colD); g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(4, -11); g.quadraticCurveTo(14, -26 + up, 30 + sw, -34 + up);
    g.moveTo(1, -11); g.quadraticCurveTo(8, -28 + up, 20 - sw * 0.6, -38 + up);
    g.stroke();
    g.restore();
    // 手前の前足・中足
    g.strokeStyle = OJ.rgb(colD); g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(24, -15); g.lineTo(31, -7); g.lineTo(35, 0);
    g.moveTo(13, -13); g.lineTo(10, -5); g.lineTo(14, 0);
    g.stroke();
    g.restore();
  }

  // 触った所にバッタがいれば、そのバッタ (のいる葉) を優先する
  V.pickHopper = function (x, y, r) {
    var best = null, bd = r * r;
    for (var i = 0; i < V.hoppers.length; i++) {
      var h = V.hoppers[i];
      if (h.state !== 1 && h.state !== 2) continue;
      // 体の中心は足元より少し上・後ろ
      var cx = h.x + (h.flip ? 1 : -1) * 0.1 * h.sc * 100 * 0.3, cy = h.y - 0.22 * h.sc * 100;
      var dx = cx - x, dy = cy - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  };
  // 葉の上にいるバッタは、見失わないよう植物の上に描く
  V.drawSitting = function (ctx, now) {
    for (var i = 0; i < V.hoppers.length; i++) {
      var h = V.hoppers[i];
      if (h.state === 1 || h.state === 2) drawHopper(ctx, h, now);
    }
  };
  V.drawOnLeaf = function (ctx, lf, now) {
    for (var i = 0; i < V.hoppers.length; i++) {
      var h = V.hoppers[i];
      if (h.leaf === lf && (h.state === 1 || h.state === 2)) drawHopper(ctx, h, now);
    }
  };
  V.drawShadows = function (g, ss) {
    var a = [0, 0, 0];
    for (var i = 0; i < V.hoppers.length; i++) {
      var h = V.hoppers[i];
      if (h.state !== 1 && h.state !== 2) continue;
      var pr = h.pair;
      Sc.shadowPt(pr.wx, pr.wy, pr.wz, a);
      var r = h.kind.len * 0.45 * Sc.f / a[2] * ss;
      g.beginPath(); g.ellipse(a[0], a[1], r, r * 0.45, 0, 0, 6.283); g.fill();
    }
  };

  // ---------------- チョウ (花が咲くとやって来る) ----------------
  V.flowersOpen = function () {
    var a = [];
    for (var i = 0; i < P.flowers.length; i++) if (P.flowers[i].state === 2) a.push(P.flowers[i]);
    return a;
  };
  function newButterfly(yellow) {
    var W = Sc.BW, H = Sc.BH;
    return { x: Math.random() < 0.5 ? -W * 0.05 : W * 1.05, y: H * (0.1 + Math.random() * 0.4), vx: 0, vy: 0, ph: Math.random() * 6,
      flap: 0, state: 0, t: 0, target: null, rest: 0, yellow: yellow, tx: W / 2, ty: H / 3, size: 2.3 + Math.random() * 0.4 };
  }
  function updateButterflies(now, dt) {
    var open = V.flowersOpen(), want = open.length >= 2 ? (open.length >= 4 ? 2 : 1) : 0;
    while (V.butterflies.length < want) V.butterflies.push(newButterfly(V.butterflies.length === 1));
    var W = Sc.BW, H = Sc.BH;
    for (var i = V.butterflies.length - 1; i >= 0; i--) {
      var b = V.butterflies[i];
      b.t += dt;
      b.ph += dt * (b.state === 2 ? 2.2 : 15);
      if (b.state === 0) {
        // 次にとまる花を選ぶ
        if (open.length) { b.target = open[Math.floor(Math.random() * open.length)]; b.state = 1; b.t = 0; }
        else { b.tx = b.x < W / 2 ? -W * 0.2 : W * 1.2; b.ty = b.y - H * 0.2; b.state = 3; }
      }
      if (b.state === 1 || b.state === 3) {
        if (b.state === 1) { b.tx = b.target.hs[0]; b.ty = b.target.hs[1] - Sc.f / b.target.hs[2] * 0.6; }
        var dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
        var sp = Sc.pxPerCm * 9;
        var wob = Math.sin(now * 4.3 + b.ph * 0.1) * 0.9;
        var ax = dx / (d + 1) * sp * 2.2 + Math.cos(now * 2.1 + i) * sp * 1.2;
        var ay = dy / (d + 1) * sp * 2.2 + wob * sp * 1.4;
        b.vx += (ax - b.vx) * Math.min(1, dt * 2.5);
        b.vy += (ay - b.vy) * Math.min(1, dt * 2.5);
        b.x += b.vx * dt; b.y += b.vy * dt + Math.sin(b.ph * 0.5) * sp * 0.05;
        if (b.state === 1 && d < Sc.pxPerCm * 0.8) { b.state = 2; b.t = 0; b.rest = 3 + Math.random() * 4; }
        if (b.state === 3 && (b.x < -W * 0.15 || b.x > W * 1.15)) { V.butterflies.splice(i, 1); continue; }
      } else if (b.state === 2) {
        b.x = b.target.hs[0]; b.y = b.target.hs[1] - Sc.f / b.target.hs[2] * 0.6;
        if (b.t > b.rest || b.target.state !== 2) { b.state = 0; b.vy = -Sc.pxPerCm * 10; }
      }
    }
  }
  // 上から見たチョウ (頭は +x)。翅の幅ははばたきで変わる
  function wingPaths(g, side, open, fore) {
    var o = side * open;
    g.beginPath();
    if (fore) {
      g.moveTo(1.5, 0.6 * side);
      g.bezierCurveTo(3.5, 4 * o, 7.5, 9.5 * o, 9.0, 11.5 * o);
      g.bezierCurveTo(7.0, 12.8 * o, 2.0, 12.0 * o, -1.2, 9.0 * o);
      g.quadraticCurveTo(-1.6, 4.5 * o, -0.6, 0.6 * side);
    } else {
      g.moveTo(-0.4, 0.6 * side);
      g.bezierCurveTo(1.0, 5.5 * o, 0.2, 9.0 * o, -2.5, 9.2 * o);
      g.bezierCurveTo(-5.8, 9.4 * o, -8.2, 6.0 * o, -7.6, 3.0 * o);
      g.quadraticCurveTo(-5.5, 1.0 * side, -1.8, 0.5 * side);
    }
    g.closePath();
  }
  function drawButterfly(g, b) {
    var s = 2.1 * Sc.pxPerCm / 11;
    var open = b.state === 2 ? 0.45 + 0.55 * Math.abs(Math.sin(b.ph * 0.5)) : 0.12 + 0.88 * Math.abs(Math.sin(b.ph));
    var ang = b.state === 2 ? -0.4 : Math.atan2(b.vy, b.vx);
    g.save();
    g.translate(b.x, b.y);
    g.rotate(ang);
    g.scale(s, s * 0.8);
    var Y = b.yellow;
    var base = Y ? 'rgb(246,226,110)' : 'rgb(246,246,236)';
    var inner = Y ? 'rgb(232,208,84)' : 'rgb(232,234,218)';
    for (var side = -1; side <= 1; side += 2) {
      // 後ろばね
      wingPaths(g, side, open, false);
      g.fillStyle = Y ? 'rgb(240,216,96)' : 'rgb(240,240,222)';
      g.fill();
      g.strokeStyle = 'rgba(120,110,80,0.35)'; g.lineWidth = 0.35; g.stroke();
      // 前ばね
      wingPaths(g, side, open, true);
      var gr = g.createLinearGradient(0, 0, 6, 11 * side * open);
      gr.addColorStop(0, inner); gr.addColorStop(0.4, base); gr.addColorStop(1, base);
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = 'rgba(120,110,80,0.35)'; g.lineWidth = 0.35; g.stroke();
      // 模様
      g.save();
      wingPaths(g, side, open, true);
      g.clip();
      if (!Y) {
        g.fillStyle = 'rgba(70,70,70,0.8)';
        g.beginPath(); g.ellipse(8.2, 11.0 * side * open, 2.6, 2.4 * Math.max(0.3, open), 0.5 * side, 0, 6.283); g.fill();
        g.beginPath(); g.ellipse(3.6, 6.6 * side * open, 0.9, 0.9 * Math.max(0.3, open), 0, 0, 6.283); g.fill();
        g.beginPath(); g.ellipse(1.6, 8.6 * side * open, 0.8, 0.8 * Math.max(0.3, open), 0, 0, 6.283); g.fill();
      } else {
        g.fillStyle = 'rgba(150,110,40,0.7)';
        g.beginPath(); g.ellipse(4.2, 6.4 * side * open, 0.6, 0.6 * Math.max(0.3, open), 0, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(120,90,30,0.6)'; g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(9.0, 11.5 * side * open); g.lineTo(7.0, 12.6 * side * open); g.stroke();
      }
      g.restore();
    }
    // からだ
    g.fillStyle = Y ? 'rgb(90,84,50)' : 'rgb(56,56,52)';
    g.beginPath(); g.ellipse(-0.6, 0, 4.6, 0.9, 0, 0, 6.283); g.fill();
    g.beginPath(); g.arc(4.1, 0, 1.0, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(60,58,50,0.9)'; g.lineWidth = 0.35;
    g.beginPath(); g.moveTo(4.6, -0.4); g.quadraticCurveTo(7, -1.5, 8.4, -2.6); g.moveTo(4.6, 0.4); g.quadraticCurveTo(7, 1.5, 8.4, 2.6); g.stroke();
    g.fillStyle = 'rgb(60,58,50)';
    g.beginPath(); g.arc(8.4, -2.6, 0.45, 0, 6.283); g.arc(8.4, 2.6, 0.45, 0, 6.283); g.fill();
    g.restore();
  }

  // ---------------- 自由に飛んでいるもの・波紋 (いちばん上に描く) ----------------
  V.addRipple = function (x, y, strong) { V.ripples.push({ x: x, y: y, t: 0, life: strong ? 0.9 : 0.6, strong: strong }); };

  V.drawFree = function (ctx, now) {
    var i;
    V.drawSitting(ctx, now);
    for (i = 0; i < V.hoppers.length; i++) {
      var h = V.hoppers[i];
      if (h.state === 0 || h.state === 3) drawHopper(ctx, h, now);
    }
    for (i = 0; i < V.butterflies.length; i++) drawButterfly(ctx, V.butterflies[i]);
    var d = Sc.dpr;
    for (i = 0; i < V.ripples.length; i++) {
      var r = V.ripples[i], k = r.t / r.life;
      ctx.strokeStyle = 'rgba(255,255,240,' + (0.55 * (1 - k)) + ')';
      ctx.lineWidth = (r.strong ? 3 : 2) * d;
      ctx.beginPath(); ctx.arc(r.x, r.y, (14 + 46 * OJ.easeOut(k)) * d, 0, 6.283); ctx.stroke();
    }
  };

  // 押している間の光の輪 (長く押すほど大きく、遠くまで合図が届く)
  V.drawHold = function (ctx, x, y, strength, now) {
    var d = Sc.dpr, r = (26 + strength * 40) * d;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 + 0.2 * Math.sin(now * 10);
    var S = OJ.Sprites;
    ctx.drawImage(S.glow, x - r, y - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(220,255,190,' + (0.35 + 0.25 * strength) + ')';
    ctx.lineWidth = 2.5 * d;
    ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, 6.283); ctx.stroke();
  };

  // ---------------- ヒントの手 ----------------
  V.drawHand = function (ctx, x, y, t, mode) {
    var d = Sc.dpr, cyc = mode === 1 ? 2.6 : 1.7, k = (t % cyc) / cyc;
    var press = mode === 1 ? (k > 0.2 && k < 0.8 ? 1 : 0) : (k > 0.35 && k < 0.5 ? 1 : 0);
    var lift = mode === 1 ? (k < 0.2 ? (0.2 - k) * 5 : k > 0.8 ? (k - 0.8) * 5 : 0) : (k < 0.35 ? (0.35 - k) / 0.35 : k > 0.5 ? (k - 0.5) / 0.5 : 0);
    var a = Math.min(1, t * 2) * 0.92;
    // 押した瞬間の輪
    if (mode === 0 && k > 0.4 && k < 0.95) {
      var rk = (k - 0.4) / 0.55;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - rk) * a) + ')';
      ctx.lineWidth = 3 * d;
      ctx.beginPath(); ctx.arc(x, y, (12 + 40 * rk) * d, 0, 6.283); ctx.stroke();
    }
    if (mode === 1 && press) {
      var hk = (k - 0.2) / 0.6;
      ctx.strokeStyle = 'rgba(220,255,190,' + (0.6 * a) + ')';
      ctx.lineWidth = 3 * d;
      ctx.beginPath(); ctx.arc(x, y, (20 + 50 * hk) * d, 0, 6.283); ctx.stroke();
    }
    ctx.save();
    ctx.translate(x + 8 * d + lift * 18 * d, y + 10 * d + lift * 22 * d);
    ctx.scale(d * (press ? 0.94 : 1), d * (press ? 0.94 : 1));
    ctx.globalAlpha = a;
    // 影
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    handPath(ctx, 6, 8);
    ctx.fill();
    ctx.fillStyle = 'rgb(255,250,244)';
    handPath(ctx, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,100,90,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };
  // 人さし指で指す手 (指先が原点の少し左上)
  function handPath(g, ox, oy) {
    g.beginPath();
    g.moveTo(ox - 6, oy - 4);
    g.quadraticCurveTo(ox - 8, oy - 14, ox + 2, oy - 13);
    g.lineTo(ox + 26, oy + 22);
    g.quadraticCurveTo(ox + 36, oy + 18, ox + 40, oy + 26);
    g.quadraticCurveTo(ox + 50, oy + 24, ox + 52, oy + 33);
    g.quadraticCurveTo(ox + 62, oy + 33, ox + 62, oy + 44);
    g.quadraticCurveTo(ox + 66, oy + 66, ox + 50, oy + 80);
    g.quadraticCurveTo(ox + 30, oy + 92, ox + 14, oy + 76);
    g.lineTo(ox + 2, oy + 54);
    g.quadraticCurveTo(ox - 4, oy + 44, ox + 6, oy + 42);
    g.lineTo(ox + 14, oy + 46);
    g.closePath();
  }
})();
