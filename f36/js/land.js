/* 天文台の望遠鏡 — 地上（遠くの山・町の灯り・手前の丘・木・小道・手前のススキ）
   座標は「引きの構図」の CSS px。層ごとに視差 p をもつ。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky;
  var LD = OB.land = {};
  var hex = U.hex;
  var ridges = [], town = [], hill = [], blades = [], trees = [], susuki = [], pathPts = null;

  function K(list) { return list.map(function (a) { return [a[0], typeof a[1] === 'string' ? hex(a[1]) : a[1]]; }); }
  var KDARK = K([[0, '#3c3a58'], [0.25, '#2d2c48'], [0.5, '#1a1d36'], [0.75, '#0d1124'], [1, '#070a16']]);
  var KHT = K([[0, '#4a5638'], [0.22, '#3b4632'], [0.5, '#1f2629'], [0.75, '#10151b'], [1, '#0a0d13']]);
  var KHB = K([[0, '#28321f'], [0.22, '#212a1e'], [0.5, '#12181a'], [0.75, '#090c11'], [1, '#05070b']]);
  var KTREE = K([[0, '#26301f'], [0.22, '#1f281d'], [0.5, '#11171a'], [0.75, '#080b10'], [1, '#04060a']]);

  LD.hillY = function (x) {
    var W = V.W, H = V.H, X0 = L.X0, r = L.rW, gy = L.groundY;
    var flat = r * 1.5, y = gy;
    if (x < X0 - flat) {
      var u = (X0 - flat - x) / (W * (L.land ? 0.62 : 0.6));
      y += H * (L.land ? 0.3 : 0.24) * Math.pow(U.smooth(Math.min(1, u)), 0.9) + H * 0.05 * Math.max(0, u - 1);
    } else if (x > X0 + flat) {
      var v = (x - X0 - flat) / (W * (L.land ? 0.42 : 0.5));
      y += H * (L.land ? 0.17 : 0.15) * Math.pow(U.smooth(Math.min(1, v)), 0.85) + H * 0.04 * Math.max(0, v - 1);
    }
    return y + LD.bump(x);
  };
  var bumpN = U.makeNoise(5);
  LD.bump = function (x) {
    var d = Math.abs(x - L.X0) / L.rW, k = U.sstep(1.2, 2.2, d);
    return (bumpN(x / 90, 0.3) * 5 + bumpN(x / 23, 2.1) * 1.4) * k;
  };

  LD.resize = function () {
    var W = V.W, H = V.H, n = U.makeNoise(11), r = U.rng(7);
    ridges = [];
    /* 遠くの山：2列。太陽のあたりで地平線から少し上（太陽がそこに沈む） */
    var defs = [
      { p: 0.04, base: L.horizon + 2, hgt: H * 0.07, sc: 260, seed: 1, mix: 0.28 },
      { p: 0.09, base: L.horizon + H * 0.012, hgt: H * 0.045, sc: 150, seed: 2, mix: 0.52 },
      { p: 0.22, base: L.horizon + H * 0.03, hgt: H * 0.03, sc: 70, seed: 3, mix: 0.78 }
    ];
    for (var k = 0; k < defs.length; k++) {
      var D = defs[k], pts = [];
      for (var x = -W * 0.4; x <= W * 1.4; x += 4) {
        var u = x / D.sc + D.seed * 13;
        var rid = 1 - Math.abs(n(u, D.seed));
        var h = 0.35 * n.fbm(u * 0.35, D.seed + 4, 4) + 0.45 * rid * rid + 0.2 * n.fbm(u * 2, D.seed, 3);
        if (k === 2) h = 0.5 + 0.35 * n.fbm(u * 0.5, 7, 3) + 0.25 * Math.max(0, n(u * 4.5, 3)); /* 近い丘：木のでこぼこ */
        /* 太陽が沈むあたりは低め */
        var ds = Math.abs(x - SKY.sunX) / W;
        if (k === 0) h *= 0.45 + 0.55 * U.sstep(0.02, 0.16, ds);
        pts.push(x, D.base - D.hgt * U.clamp(h, 0.05, 1.2));
      }
      ridges.push({ p: D.p, pts: pts, base: D.base, mix: D.mix, top: D.base - D.hgt });
    }
    /* 町の灯り：谷あい（2列目と3列目の山のあいだ） */
    town = [];
    var tN = Math.round(110 * W / 1366);
    for (var i = 0; i < tN; i++) {
      var tx = W * (-0.05 + Math.pow(r(), 1.3) * 0.75);
      var ty = L.horizon + H * (0.017 + 0.02 * r());
      var warm = r();
      town.push({ x: tx, y: ty, on: 0.3 + 0.4 * r(), c: warm < 0.55 ? '255,190,110' : warm < 0.85 ? '255,236,200' : '200,225,255', s: 0.8 + r() * 1.3, ph: r() * 50 });
    }
    /* 手前の丘の輪郭と、ふちの草 */
    hill = [];
    for (x = -W * 0.6; x <= W * 1.6; x += 5) hill.push(x, LD.hillY(x));
    blades = [];
    for (x = -W * 0.3; x <= W * 1.3; x += 2.2 + r() * 2) {
      var y = LD.hillY(x), d = Math.abs(x - L.X0) / L.rW;
      if (d < 1.05) continue;
      blades.push(x, y + 1, x + (r() - 0.5) * 3, y - 2 - r() * 5 * (d < 1.6 ? 0.5 : 1));
    }
    /* 木：天文台の右うしろに針葉樹、左に広葉樹 */
    trees = [];
    var R = L.rW;
    trees.push(makeTree(L.X0 + R * 2.05, R * 2.3, R * 0.55, 'c', 21));
    trees.push(makeTree(L.X0 + R * 2.6, R * 1.7, R * 0.45, 'c', 22));
    trees.push(makeTree(L.X0 + R * 1.75, R * 1.35, R * 0.38, 'c', 23));
    trees.push(makeTree(L.X0 - R * 2.9, R * 1.75, R * 1.05, 'b', 24));
    /* 小道：ドアから左下へ */
    var dx = L.X0 - R * 0.35, dy = L.groundY;
    pathPts = { x0: dx, y0: dy + 1, c1x: dx - R * 0.6, c1y: dy + R * 0.5, c2x: L.X0 - W * 0.12, c2y: dy + H * 0.08, x1: L.X0 - W * 0.36, y1: V.H * 1.08 };
    /* ススキ（手前のすみ） */
    susuki = [];
    var sr = U.rng(31), base = Math.max(W, H);
    function clump(cx, n, hgt, lean) {
      for (var j = 0; j < n; j++) {
        var h = hgt * (0.65 + 0.45 * sr());
        susuki.push({ x: cx + (sr() - 0.5) * base * 0.06, h: h, lean: lean + (sr() - 0.5) * 0.35, ph: sr() * 10, plume: sr() < 0.8, w: 1.2 + sr() * 1.4 });
      }
    }
    clump(W * 0.04, 9, H * 0.3, 0.18);
    clump(W * 0.97, 8, H * 0.26, -0.15);
    if (!L.land) clump(W * 0.5, 3, H * 0.14, 0.05);
  };

  function makeTree(x, h, w, type, seed) {
    var n = U.makeNoise(seed), pts = [], N = 90;
    var by = LD.hillY(x) + 2;
    for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI;   /* 左のすそ → てっぺん → 右のすそ */
      var u = Math.cos(a), yy, xx;
      if (type === 'c') {
        /* 針葉樹：三角の層 */
        var v = 1 - Math.abs(u);
        yy = by - h * (0.12 + 0.88 * Math.pow(v, 1.1));
        var tier = 0.75 + 0.25 * Math.abs(Math.sin(v * 9 + seed));
        xx = x + u * w * (1 - v * 0.95) * tier + n(i * 0.35, 1) * w * 0.08;
      } else {
        /* 広葉樹：まるい樹冠 */
        var rr = 1 + 0.16 * n(i * 0.25, 2) + 0.07 * n(i * 0.9, 3);
        xx = x + u * w * rr;
        yy = by - h * 0.32 - Math.sin(a) * h * 0.62 * rr;
      }
      pts.push(xx, yy);
    }
    return { x: x, by: by, h: h, w: w, type: type, pts: pts };
  }

  LD.colors = function (p) {
    return { dark: U.keyed(KDARK, p.S, true), ht: U.keyed(KHT, p.S, true), hb: U.keyed(KHB, p.S, true), tree: U.keyed(KTREE, p.S, true) };
  };

  /* 遠くの山・町の灯り・近い丘 */
  LD.drawFar = function (ctx, p, t) {
    var C = LD.colors(p), W = V.W;
    for (var k = 0; k < ridges.length; k++) {
      var R = ridges[k];
      cam.layer(ctx, R.p);
      var top = U.mix3(p.hor, C.dark, R.mix), botc = U.mix3(U.mix3(p.hor, p.low, 0.5), C.dark, R.mix * 0.8);
      /* 太陽側は少し明るく、かすんで見える */
      var gr = ctx.createLinearGradient(0, R.top, 0, R.base + 30);
      gr.addColorStop(0, U.css(top)); gr.addColorStop(1, U.css(botc));
      ctx.fillStyle = gr;
      ctx.beginPath();
      var P = R.pts;
      ctx.moveTo(P[0], P[1]);
      for (var i = 2; i < P.length; i += 2) ctx.lineTo(P[i], P[i + 1]);
      ctx.lineTo(P[P.length - 2], V.H * 3); ctx.lineTo(P[0], V.H * 3); ctx.closePath();
      ctx.fill();
      if (p.glowI > 0.05 && k < 2) {
        var sg = ctx.createRadialGradient(SKY.sunX, R.base, 0, SKY.sunX, R.base, W * 0.5);
        sg.addColorStop(0, U.css(p.glow, 0.28 * p.glowI * (1 - k * 0.5)));
        sg.addColorStop(1, U.css(p.glow, 0));
        ctx.fillStyle = sg; ctx.fill();
      }
      /* 町の灯りは2列目の山の手前 */
      if (k === 1) drawTown(ctx, p, t);
    }
  };

  function drawTown(ctx, p, t) {
    var S = p.S;
    if (S < 0.28) return;
    cam.layer(ctx, 0.15);
    for (var i = 0; i < town.length; i++) {
      var q = town[i], a = U.sat((S - q.on) / 0.06);
      if (a <= 0) continue;
      a *= 0.75 + 0.25 * Math.sin(t * 2.3 + q.ph) * Math.sin(t * 5.1 + q.ph * 2);
      ctx.fillStyle = 'rgba(' + q.c + ',' + (a * 0.9).toFixed(3) + ')';
      ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
      if (q.s > 1.7) {
        ctx.fillStyle = 'rgba(' + q.c + ',' + (a * 0.12).toFixed(3) + ')';
        ctx.fillRect(q.x - q.s * 1.5, q.y - q.s * 1.5, q.s * 3, q.s * 3);
      }
    }
  }

  /* 手前の丘（天文台が立つ丘）と、そのうしろの木 */
  LD.drawHill = function (ctx, p, t) {
    var C = LD.colors(p), S = p.S;
    cam.layer(ctx, 1);
    /* 天文台のうしろの木 */
    for (var i = 0; i < trees.length; i++) drawTree(ctx, trees[i], C, p, t);
    var gy = L.groundY;
    var gr = ctx.createLinearGradient(0, gy - 10, 0, V.H * 1.1);
    gr.addColorStop(0, U.css(C.ht)); gr.addColorStop(0.35, U.css(U.mix3(C.ht, C.hb, 0.6))); gr.addColorStop(1, U.css(C.hb));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(hill[0], hill[1]);
    for (i = 2; i < hill.length; i += 2) ctx.lineTo(hill[i], hill[i + 1]);
    ctx.lineTo(hill[hill.length - 2], V.H * 3); ctx.lineTo(hill[0], V.H * 3); ctx.closePath();
    ctx.fill();
    /* ふちの草 */
    ctx.strokeStyle = U.css(C.ht); ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (i = 0; i < blades.length; i += 4) { ctx.moveTo(blades[i], blades[i + 1]); ctx.lineTo(blades[i + 2], blades[i + 3]); }
    ctx.stroke();
    /* 夕日側（右）のふちが少し明るい */
    if (p.glowI > 0.1) {
      ctx.strokeStyle = U.css(U.mix3(C.ht, p.glow, 0.5), 0.5 * p.glowI);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      var st = false;
      for (i = 0; i < hill.length; i += 2) {
        if (hill[i] < L.X0 + L.rW * 1.2) continue;
        if (!st) { ctx.moveTo(hill[i], hill[i + 1] + 0.5); st = true; } else ctx.lineTo(hill[i], hill[i + 1] + 0.5);
      }
      ctx.stroke();
    }
    /* 小道 */
    var P = pathPts, pc = U.mix3(C.ht, U.mix3(p.low, [0.6, 0.55, 0.48], 0.5), 0.22 * (1 - S * 0.6));
    ctx.fillStyle = U.css(pc, 0.8);
    ctx.beginPath();
    ctx.moveTo(P.x0 - L.rW * 0.12, P.y0);
    ctx.bezierCurveTo(P.c1x - L.rW * 0.15, P.c1y, P.c2x - L.rW * 0.4, P.c2y, P.x1 - L.rW * 1.6, P.y1);
    ctx.lineTo(P.x1 + L.rW * 1.6, P.y1);
    ctx.bezierCurveTo(P.c2x + L.rW * 0.4, P.c2y, P.c1x + L.rW * 0.15, P.c1y, P.x0 + L.rW * 0.12, P.y0);
    ctx.closePath(); ctx.fill();
  };

  function drawTree(ctx, T, C, p, t) {
    var sway = Math.sin(t * 0.7 + T.x) * T.h * 0.004;
    ctx.fillStyle = U.css(C.tree);
    ctx.beginPath();
    var P = T.pts;
    ctx.moveTo(P[0], P[1]);
    for (var i = 2; i < P.length; i += 2) {
      var k = 1 - (P[i + 1] - (T.by - T.h)) / T.h;
      ctx.lineTo(P[i] + sway * k * 3, P[i + 1]);
    }
    ctx.closePath(); ctx.fill();
    /* 幹 */
    if (T.type === 'b') { ctx.fillRect(T.x - T.w * 0.07, T.by - T.h * 0.38, T.w * 0.14, T.h * 0.38); }
    else ctx.fillRect(T.x - T.w * 0.05, T.by - T.h * 0.14, T.w * 0.1, T.h * 0.14);
    /* 夕日のふち */
    if (p.glowI > 0.12) {
      ctx.strokeStyle = U.css(U.mix3(C.tree, p.glow, 0.55), 0.35 * p.glowI);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      var mid = (P.length / 2) | 0; mid -= mid % 2;
      ctx.moveTo(P[mid], P[mid + 1]);
      for (i = mid + 2; i < P.length - 6; i += 2) ctx.lineTo(P[i] + sway * 2, P[i + 1]);
      ctx.stroke();
    }
  }

  /* 手前のススキ：夕方は穂が光り、夜は影になる */
  LD.drawFore = function (ctx, p, t) {
    var S = p.S, C = LD.colors(p);
    cam.layer(ctx, 1.35);
    var H = V.H, stem = U.mix3(C.hb, [0.1, 0.1, 0.08], 0.3);
    var plumeC = U.mix3(U.mix3([0.92, 0.8, 0.62], p.glow, 0.35), C.ht, U.sstep(0.15, 0.7, S) * 0.85);
    var bottom = H * 1.05;
    ctx.lineCap = 'round';
    for (var i = 0; i < susuki.length; i++) {
      var s = susuki[i];
      var w = Math.sin(t * 0.9 + s.ph) * 0.06 + Math.sin(t * 2.1 + s.ph * 1.7) * 0.025;
      var lean = s.lean + w;
      var tx = s.x + Math.sin(lean) * s.h, ty = bottom - Math.cos(lean) * s.h;
      var cx = s.x + Math.sin(lean * 0.4) * s.h * 0.5, cy = bottom - s.h * 0.55;
      ctx.strokeStyle = U.css(stem); ctx.lineWidth = s.w;
      ctx.beginPath(); ctx.moveTo(s.x, bottom); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
      /* 葉：根もとから弓なりに */
      ctx.lineWidth = s.w * 1.3;
      ctx.beginPath(); ctx.moveTo(s.x, bottom);
      ctx.quadraticCurveTo(s.x + (lean > 0 ? -1 : 1) * s.h * 0.2, bottom - s.h * 0.45, s.x + (lean > 0 ? -1 : 1) * s.h * 0.32, bottom - s.h * 0.2 + w * 30);
      ctx.stroke();
      if (!s.plume) continue;
      /* 穂：先から垂れる細い毛 */
      ctx.strokeStyle = U.css(plumeC, 0.75); ctx.lineWidth = 1;
      ctx.beginPath();
      var dx = Math.sin(lean), dy = -Math.cos(lean), L2 = s.h * 0.22;
      for (var j = 0; j < 9; j++) {
        var u = j / 8, bx = tx - dx * L2 * u, by = ty - dy * L2 * u;
        var side = (j % 2 ? 1 : -1), fl = L2 * (0.45 + 0.3 * Math.sin(j * 2.3 + s.ph));
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + side * fl * 0.35 + dx * fl * 0.2, by + fl * 0.15, bx + side * fl * 0.5 + w * 40, by + fl * 0.75);
      }
      ctx.stroke();
    }
  };
})(window);
