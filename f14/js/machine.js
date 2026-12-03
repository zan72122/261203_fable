// machine.js — 油圧ショベル: 寸法・逆運動学・油圧の動き・バケットと土のやりとり・描画
//  腕の平面座標: u = 旋回中心から前方 [m], v = 地面から上 [m]。
//  上部旋回体は 3D の箱として旋回角 th で投影する (th=0 で右向き、th=π で左向き、奥側を通って回る)。
(function () {
  'use strict';
  var G = window.G, V = G.view, T = G.T, D = G.DEG;
  var M = G.M = {};
  var P0 = [0.30, 1.86], L1 = 5.7, L2 = 2.92, L3 = 1.45;
  M.P0 = P0; M.L1 = L1; M.L2 = L2; M.L3 = L3;
  var LIM = { a1: [-40 * D, 63 * D], r2: [-158 * D, -26 * D], r3: [-152 * D, 40 * D] };
  var SPD = { th: 128 * D, a1: 64 * D, r2: 82 * D, r3: 150 * D };
  var ACC = { th: 210 * D, a1: 260 * D, r2: 320 * D, r3: 700 * D };
  M.CAP = 1.0;                   // バケット山盛り容量 (断面 m²、ほぐれた土で)

  // ---- 形 (各部品のローカル座標: s = 長さ方向, t = 左回り 90°)
  var BOOM = [[-0.34, 0.04], [-0.24, -0.27], [0.2, -0.35], [1.2, -0.2], [1.92, -0.02], [2.0, -0.2], [2.36, -0.22], [2.46, 0.1],
    [2.9, 0.38], [3.6, 0.38], [4.6, 0.08], [5.42, -0.2], [5.7, -0.31], [5.98, -0.14], [6.0, 0.14], [5.76, 0.3],
    [4.7, 0.62], [3.6, 1.06], [2.95, 1.26], [2.5, 1.25], [1.5, 0.9], [0.5, 0.48], [-0.12, 0.34]];
  var ARM = [[-0.9, 0.2], [-0.8, 0.38], [-0.55, 0.44], [0.1, 0.4], [0.36, 0.54], [0.66, 0.44], [1.7, 0.3], [2.6, 0.2],
    [2.98, 0.15], [3.1, 0.0], [2.98, -0.17], [2.5, -0.21], [1.4, -0.3], [0.4, -0.35], [-0.12, -0.31], [-0.5, -0.12], [-0.82, 0.02]];
  var BKT = [[-0.22, 0.2], [-0.1, 0.5], [0.25, 0.72], [0.68, 0.8], [1.05, 0.7], [1.3, 0.45], [1.4, 0.18], [1.34, 0.02],
    [1.22, -0.05], [0.24, -0.32], [-0.08, -0.26]];
  var TOOTH = [[1.22, 0.14], [1.47, 0.03], [1.46, -0.02], [1.24, -0.06]];
  var HULL = BKT.concat([[1.47, 0.03], [1.46, -0.02]]);   // 掘るときの外形
  var ARM_TAIL = [-0.72, 0.2], ARM_A = [2.5, 0.15], ARM_CB = [0.48, 0.47];
  var BOOM_CYL = [2.2, -0.12], BOOM_ACB = [2.78, 1.42], FRAME_BC = [1.2, 1.3];
  var BKT_B = [-0.12, 0.45], LINK_A = 0.5, LINK_B = 0.52;
  var LIP = [1.22, -0.05], MOUTH = [0.24, -0.32];
  M.CENTER = [0.66, 0.24];       // バケット本体の見た目の中心 (指で動かす点)

  // ---- 状態
  M.reset = function (site) {
    M.site = site;
    M.q = { th: 0, a1: 30 * D, r2: -112 * D, r3: -46 * D };
    M.v = { th: 0, a1: 0, r2: 0, r3: 0 };
    M.t = { th: 0, a1: M.q.a1, r2: M.q.r2, r3: M.q.r3 };
    M.a3goal = null;
    M.fill = 0; M.col = [120, 90, 60]; M.item = null; M.dirt = 0.25;
    M.pour = 0; M.dug = 0; M.busy = 0; M.inSoil = false; M.rockHit = 0; M.blocked = 0;
    M.speedK = 1; M.bucketK = 1; M.swinging = 0;
    M.f = {}; fk(M.q, M.f);
    M.lipPrev = null;
    M.dirtCol = G.css(site.layers[1].c);
  };

  function rot(a, p, ox, oy) { var c = Math.cos(a), s = Math.sin(a); return [ox + p[0] * c - p[1] * s, oy + p[0] * s + p[1] * c]; }
  M.rot = rot;
  function fk(q, o) {
    var a1 = q.a1, a2 = a1 + q.r2, a3 = a2 + q.r3;
    o.a1 = a1; o.a2 = a2; o.a3 = a3;
    o.p1x = P0[0] + L1 * Math.cos(a1); o.p1y = P0[1] + L1 * Math.sin(a1);
    o.p2x = o.p1x + L2 * Math.cos(a2); o.p2y = o.p1y + L2 * Math.sin(a2);
    o.tx = o.p2x + L3 * Math.cos(a3); o.ty = o.p2y + L3 * Math.sin(a3);
    return o;
  }
  M.fk = fk;
  M.side = function () { return Math.cos(M.t.th) >= 0 ? 1 : -1; };
  M.facing = function () { return Math.abs(Math.sin(M.q.th)) < 0.06 ? (Math.cos(M.q.th) > 0 ? 1 : -1) : 0; };
  // 平面上の点 → ワールド (x 右, y 下)
  M.toWorld = function (u, v) { return [u * Math.cos(M.q.th), -v]; };
  M.bucketCenter = function () { var f = M.f; return rot(f.a3, M.CENTER, f.p2x, f.p2y); };
  M.mouthUp = function () { return -Math.cos(M.f.a3); };   // バケットの口が上を向いている度合い (1=真上)

  // ---- 逆運動学: バケットのピンを (u,v) へ。ブームの先は地面にもぐらせない。
  M.aimPin = function (u, v) {
    var dx = u - P0[0], dy = v - P0[1], d = Math.hypot(dx, dy);
    d = G.clamp(d, Math.abs(L1 - L2) + 0.5, L1 + L2 - 0.04);
    var base = Math.atan2(dy, dx);
    var cA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d);
    var a1 = base + Math.acos(G.clamp(cA, -1, 1));
    // ブーム先端の下の地面より上に保つ
    for (var it = 0; it < 2; it++) {
      var pu = P0[0] + L1 * Math.cos(a1);
      var hs = -T.topIn(pu * M.side() - 0.6, pu * M.side() + 0.6) + 0.45;
      var need = (hs - P0[1]) / L1;
      if (need > -1 && need < 1) { var amin = Math.asin(need); if (a1 < amin) a1 = amin; }
    }
    a1 = G.clamp(a1, LIM.a1[0], LIM.a1[1]);
    var p1x = P0[0] + L1 * Math.cos(a1), p1y = P0[1] + L1 * Math.sin(a1);
    var a2 = Math.atan2(v - p1y, u - p1x);
    var r2 = G.wrap(a2 - a1 + 92 * D) - 92 * D;
    M.t.a1 = a1; M.t.r2 = G.clamp(r2, LIM.r2[0], LIM.r2[1]);
  };
  // バケット本体の中心を (u,v) へ (今のバケット角を使う)
  M.aimCenter = function (u, v) {
    var a3 = M.a3goal === null ? M.f.a3 : M.f.a3 * 0.5 + M.a3goal * 0.5;
    var c = rot(a3, M.CENTER, 0, 0);
    M.aimPin(u - c[0], v - c[1]);
  };
  M.aimBucket = function (a3) { M.a3goal = a3; };
  M.aimSwing = function (side) { M.t.th = side > 0 ? 0 : Math.PI; };

  function drive(k, dt, scale) {
    var q = M.q[k], v = M.v[k], vmax = SPD[k] * scale, ac = ACC[k];
    var err = M.t[k] - q;
    var vd = (err > 0 ? 1 : -1) * Math.min(vmax, Math.sqrt(2 * ac * Math.abs(err)) * 0.9);
    if (Math.abs(err) < 1e-4) vd = 0;
    var dv = G.clamp(vd - v, -ac * dt, ac * dt);
    v += dv; q += v * dt;
    if (LIM[k]) { if (q < LIM[k][0]) { q = LIM[k][0]; v = 0; } if (q > LIM[k][1]) { q = LIM[k][1]; v = 0; } }
    M.q[k] = q; M.v[k] = v;
    return Math.abs(v) / SPD[k];
  }

  // ---- 毎フレーム
  M.update = function (dt, items) {
    var soilK = M.inSoil ? (0.62 - (M.site.sticky || 0) * 0.2) : 1;
    var f = M.f;
    if (M.a3goal !== null) {
      var r3 = M.a3goal - f.a2;
      r3 = G.wrap(r3 + 56 * D) - 56 * D;
      M.t.r3 = G.clamp(r3, LIM.r3[0], LIM.r3[1]);
    }
    var b = 0;
    b += drive('th', dt, 1);
    b += drive('a1', dt, soilK * M.speedK);
    b += drive('r2', dt, soilK * M.speedK);
    b += drive('r3', dt, M.bucketK);
    M.swinging = Math.abs(M.v.th) / SPD.th;
    M.busy += (Math.min(1, b) - M.busy) * Math.min(1, dt * 6);
    fk(M.q, f);
    var side = M.facing();
    M.inSoil = false; M.blocked = 0; M.rockHit = 0; M.dug = 0;
    if (side) carve(side, items);
    pour(dt, side);
  };

  // バケットの外形 → ワールドの点列
  var hullW = [];
  function hullWorld(side) {
    var f = M.f, c = Math.cos(f.a3), s = Math.sin(f.a3);
    hullW.length = 0;
    for (var k = 0; k < HULL.length; k++) {
      var p = HULL[k];
      var u = f.p2x + p[0] * c - p[1] * s, v = f.p2y + p[0] * s + p[1] * c;
      hullW.push(u * side, -v);
    }
    return hullW;
  }
  function lowerEnv(h, x) {
    var n = h.length / 2, best = -99;
    for (var k = 0; k < n; k++) {
      var j = (k + 1) % n, x0 = h[k * 2], y0 = h[k * 2 + 1], x1 = h[j * 2], y1 = h[j * 2 + 1];
      if ((x0 <= x && x <= x1) || (x1 <= x && x <= x0)) {
        var y = x1 === x0 ? Math.max(y0, y1) : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
        if (y > best) best = y;
      }
    }
    return best;
  }
  var acc = [0, 0, 0, 0];
  function carve(side, items) {
    var h = hullWorld(side), mn = 99, mx = -99, k;
    for (k = 0; k < h.length; k += 2) { if (h[k] < mn) mn = h[k]; if (h[k] > mx) mx = h[k]; }
    var i0 = Math.max(0, T.colOf(mn)), i1 = Math.min(T.N - 1, T.colOf(mx));
    var swell = M.site.swell, got = 0;
    acc[0] = acc[1] = acc[2] = acc[3] = 0;
    for (var i = i0; i <= i1; i++) {
      var x = T.colX(i), env = lowerEnv(h, x);
      if (env < -50) continue;
      var s = T.base[i] - T.loose[i];
      if (env > T.rock[i] + 0.01) M.rockHit = Math.max(M.rockHit, env - T.rock[i]);
      if (env <= s + 0.002) continue;
      M.inSoil = true;
      if (M.fill >= M.CAP) { M.blocked = Math.max(M.blocked, env - s); continue; }
      var a = T.cut(i, env, acc);
      var vol = (a - T.cutIn) + T.cutIn * swell;
      M.fill += vol; got += a;
      if (env - (T.base[i] - T.loose[i]) > 0.01) M.blocked = Math.max(M.blocked, env - (T.base[i] - T.loose[i]));
      // 宝物をすくう
      if (items && !M.item) for (var n = 0; n < items.length; n++) {
        var it = items[n];
        if ((it.state === 'buried' || it.state === 'surface') && Math.abs(it.x - x) < 0.12 && it.y < env + 0.05) {
          it.state = 'bucket'; M.item = it; if (G.onItemScoop) G.onItemScoop(it);
        }
      }
    }
    if (acc[0] > 0) {
      var w = Math.min(1, acc[0] / Math.max(0.02, M.fill));
      M.col = G.mix(M.col, [acc[1] / acc[0], acc[2] / acc[0], acc[3] / acc[0]], w);
      M.dirtCol = G.css(G.shade(M.col, 0.8));
    }
    if (got > 0) M.dirt = Math.min(1, M.dirt + got * 2);
    M.dug = got;
  }

  // 口が下を向くと土がこぼれる (粒になって落ち、着いたところに積もる)
  function pour(dt, side) {
    var f = M.f, lip = rot(f.a3, LIP, f.p2x, f.p2y), mo = rot(f.a3, MOUTH, f.p2x, f.p2y);
    var vx = 0, vy = 0;
    if (M.lipPrev && dt > 0) { vx = (lip[0] - M.lipPrev[0]) / dt; vy = (lip[1] - M.lipPrev[1]) / dt; }
    M.lipPrev = lip;
    M.pour = 0;
    if (M.fill <= 0.0005 || M.inSoil) return;
    var up = M.mouthUp();
    var hold = M.CAP * G.clamp((up + 0.3) / 0.95, 0, 1.05);
    var sticky = M.site.sticky || 0;
    var spill = 0;
    if (M.fill > hold) spill = Math.min(M.fill - hold, (1.3 - sticky * 0.45) * dt * (0.4 + Math.min(1, (M.fill - hold) * 3)));
    // 運んでいる途中の少しのこぼれ
    var sp = Math.hypot(vx, vy);
    if (M.fill > 0.25 && sp > 1.2 && Math.random() < dt * sp * 0.6) spill += 0.004;
    if (spill <= 0) return;
    spill = Math.min(spill, M.fill);
    M.fill -= spill; M.pour = spill / dt;
    var th = M.q.th, cs = Math.cos(th);
    var pcol = G.pack(M.col);
    var n = Math.max(1, Math.round(spill / 0.0075));
    for (var k = 0; k < n; k++) {
      var t = Math.random(), m = spill / n;
      var u = lip[0] + (mo[0] - lip[0]) * t * 0.85, v = lip[1] + (mo[1] - lip[1]) * t * 0.85;
      var cv = G.mix(M.col, [M.col[0] * 1.15, M.col[1] * 1.12, M.col[2] * 1.1], Math.random() * 0.6);
      G.FX.soil(u * cs, -v, vx * cs * 0.6 + (Math.random() - 0.5) * 0.4, -vy * 0.6 - Math.random() * 0.3, m, cv, pcol);
    }
    if (M.item && M.fill < 0.3) {
      // 宝物は口からころがり出る → 拾う
      if (G.onItemDrop) G.onItemDrop(M.item, lip[0] * cs, -lip[1]);
      M.item = null;
    }
  }

  // ================================================================ 描画
  var PAINT = { hi: '#ffdb55', base: '#f3b10b', mid: '#e3a000', lo: '#a96f00', deep: '#6e4800' };
  var grad = {};
  function lg(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
    return g;
  }
  M.prepare = function (ctx, site) {
    grad.boom = lg(ctx, 0, 1.3, 0, -0.4, [0, PAINT.hi, 0.12, PAINT.base, 0.55, PAINT.mid, 0.85, PAINT.lo, 1, PAINT.deep]);
    grad.arm = lg(ctx, 0, 0.55, 0, -0.36, [0, PAINT.hi, 0.15, PAINT.base, 0.6, PAINT.mid, 1, PAINT.lo]);
    grad.bkt = lg(ctx, 0, -0.35, 0, 0.82, [0, '#7a7068', 0.1, PAINT.base, 0.45, PAINT.mid, 0.7, '#8a6a2e', 1, '#4a443e']);
    grad.chrome = lg(ctx, 0, -0.07, 0, 0.07, [0, '#55595e', 0.25, '#e9edf0', 0.45, '#ffffff', 0.6, '#b6bcc2', 1, '#4a4e52']);
    grad.barrel = lg(ctx, 0, -0.13, 0, 0.13, [0, PAINT.lo, 0.3, PAINT.hi, 0.55, PAINT.base, 1, PAINT.deep]);
    grad.barrelBlk = lg(ctx, 0, -0.1, 0, 0.1, [0, '#1d1d1d', 0.35, '#6a6a6a', 0.6, '#2e2e2e', 1, '#111']);
    grad.link = lg(ctx, 0, -0.08, 0, 0.08, [0, '#3a3a3a', 0.4, '#8c8c8c', 1, '#262626']);
    grad.tooth = lg(ctx, 1.22, 0, 1.47, 0, [0, '#3c3c3e', 0.75, '#5b5b5e', 1, '#c9c9c4']);
    buildUnder(site);
  };

  function path(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function smoothPath(ctx, pts) {
    var n = pts.length;
    ctx.beginPath();
    var m0 = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2];
    ctx.moveTo(m0[0], m0[1]);
    for (var i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    ctx.closePath();
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, G.TAU); }
  function pinBoss(ctx, x, y, r) {
    circle(ctx, x, y, r); ctx.fillStyle = PAINT.mid; ctx.fill();
    ctx.lineWidth = 0.018; ctx.strokeStyle = 'rgba(60,35,0,0.55)'; ctx.stroke();
    circle(ctx, x, y, r * 0.55); ctx.fillStyle = '#4b4b4b'; ctx.fill();
    circle(ctx, x - r * 0.12, y + r * 0.12, r * 0.28); ctx.fillStyle = '#9a9a9a'; ctx.fill();
  }
  // 油圧シリンダ (チューブ + クロムのロッド)
  function cylinder(ctx, ax, ay, bx, by, rad, barrelLen, blk) {
    var dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    var bl = Math.min(barrelLen, L - 0.12);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = grad.chrome;
    ctx.save(); ctx.scale(1, rad / 0.13 * 0.55); ctx.fillRect(bl - 0.05, -0.07, L - bl + 0.05, 0.14); ctx.restore();
    ctx.fillStyle = blk ? grad.barrelBlk : grad.barrel;
    ctx.save(); ctx.scale(1, rad / 0.13);
    ctx.beginPath(); ctx.moveTo(-0.02, -0.13); ctx.lineTo(bl, -0.13); ctx.lineTo(bl + 0.04, -0.09); ctx.lineTo(bl + 0.04, 0.09); ctx.lineTo(bl, 0.13); ctx.lineTo(-0.02, 0.13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(bl - 0.1, -0.13, 0.05, 0.26);
    ctx.restore();
    circle(ctx, 0, 0, rad * 0.95); ctx.fillStyle = blk ? '#2a2a2a' : PAINT.mid; ctx.fill();
    circle(ctx, L, 0, rad * 0.7); ctx.fillStyle = '#6f7378'; ctx.fill();
    circle(ctx, L, 0, rad * 0.3); ctx.fillStyle = '#2b2b2b'; ctx.fill();
    ctx.restore();
  }
  function bar(ctx, ax, ay, bx, by, w) {
    var dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = grad.link;
    ctx.beginPath(); ctx.arc(0, 0, w, Math.PI / 2, Math.PI * 1.5); ctx.arc(L, 0, w, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill();
    circle(ctx, 0, 0, w * 0.45); ctx.fillStyle = '#222'; ctx.fill();
    circle(ctx, L, 0, w * 0.45); ctx.fill();
    ctx.restore();
  }

  // 腕 (ブーム・アーム・バケット・シリンダ・リンク) を平面座標で描く
  function drawArm(ctx, flat) {
    var f = M.f, a1 = f.a1, a2 = f.a2, a3 = f.a3;
    var cb = rot(a1, BOOM_CYL, P0[0], P0[1]);
    var acb = rot(a1, BOOM_ACB, P0[0], P0[1]);
    var tail = rot(a2, ARM_TAIL, f.p1x, f.p1y);
    var A = rot(a2, ARM_A, f.p1x, f.p1y), Cb = rot(a2, ARM_CB, f.p1x, f.p1y);
    var B = rot(a3, BKT_B, f.p2x, f.p2y);
    // H リンクの合流点 C
    var dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1e-3, C;
    if (d < LINK_A + LINK_B && d > Math.abs(LINK_A - LINK_B)) {
      var aa = (LINK_A * LINK_A - LINK_B * LINK_B + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, LINK_A * LINK_A - aa * aa));
      var mx = A[0] + aa * dx / d, my = A[1] + aa * dy / d;
      var c1 = [mx - hh * dy / d, my + hh * dx / d], c2 = [mx + hh * dy / d, my - hh * dx / d];
      var d1 = Math.hypot(c1[0] - f.p2x, c1[1] - f.p2y), d2 = Math.hypot(c2[0] - f.p2x, c2[1] - f.p2y);
      C = d1 > d2 ? c1 : c2;
    } else C = [(A[0] + B[0]) / 2 + (A[0] - f.p2x) * 0.6, (A[1] + B[1]) / 2 + (A[1] - f.p2y) * 0.6];

    if (flat) {
      ctx.fillStyle = flat;
      ctx.save(); ctx.translate(P0[0], P0[1]); ctx.rotate(a1); smoothPath(ctx, BOOM); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(f.p1x, f.p1y); ctx.rotate(a2); smoothPath(ctx, ARM); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(f.p2x, f.p2y); ctx.rotate(a3); smoothPath(ctx, BKT); ctx.fill(); ctx.restore();
      return;
    }
    // ブーム
    ctx.save(); ctx.translate(P0[0], P0[1]); ctx.rotate(a1);
    smoothPath(ctx, BOOM); ctx.fillStyle = grad.boom; ctx.fill();
    ctx.lineWidth = 0.022; ctx.strokeStyle = 'rgba(70,40,0,0.6)'; ctx.stroke();
    // 側板の溶接線とハイライト
    ctx.strokeStyle = 'rgba(255,240,180,0.55)'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(0.3, 0.38); ctx.quadraticCurveTo(1.6, 0.86, 2.7, 1.14); ctx.quadraticCurveTo(3.7, 0.96, 5.5, 0.22); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,55,0,0.35)'; ctx.lineWidth = 0.02;
    ctx.beginPath(); ctx.moveTo(0.4, -0.2); ctx.quadraticCurveTo(1.7, -0.05, 2.7, 0.3); ctx.quadraticCurveTo(3.8, 0.28, 5.4, -0.12); ctx.stroke();
    // 腕シリンダの台座
    ctx.fillStyle = PAINT.mid;
    ctx.beginPath(); ctx.moveTo(2.5, 1.22); ctx.lineTo(2.7, 1.58); ctx.lineTo(2.92, 1.58); ctx.lineTo(3.1, 1.18); ctx.closePath(); ctx.fill();
    // 作業灯
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(1.05, 0.62, 0.26, 0.18);
    ctx.fillStyle = '#eef3f6'; ctx.fillRect(1.28, 0.64, 0.05, 0.14);
    pinBoss(ctx, 0, 0, 0.3);
    pinBoss(ctx, L1, 0, 0.26);
    ctx.restore();
    // ブームシリンダ
    cylinder(ctx, FRAME_BC[0], FRAME_BC[1], cb[0], cb[1], 0.13, 1.0);
    // 油圧ホース (ブームの上を通ってアームへ)
    var h0 = rot(a1, [0.3, 0.42], P0[0], P0[1]), h1 = rot(a1, [2.6, 1.32], P0[0], P0[1]), h2 = rot(a1, [5.0, 0.62], P0[0], P0[1]);
    var h3 = rot(a2, [0.2, 0.46], f.p1x, f.p1y);
    ctx.strokeStyle = '#151515'; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.quadraticCurveTo(h1[0] - 0.4, h1[1] + 0.1, h1[0], h1[1]);
    ctx.quadraticCurveTo(h2[0], h2[1] + 0.25, h3[0], h3[1] + 0.05); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.018; ctx.stroke();
    // アーム
    ctx.save(); ctx.translate(f.p1x, f.p1y); ctx.rotate(a2);
    smoothPath(ctx, ARM); ctx.fillStyle = grad.arm; ctx.fill();
    ctx.lineWidth = 0.022; ctx.strokeStyle = 'rgba(70,40,0,0.6)'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,180,0.5)'; ctx.lineWidth = 0.025;
    ctx.beginPath(); ctx.moveTo(-0.5, 0.36); ctx.lineTo(0.7, 0.36); ctx.lineTo(2.8, 0.12); ctx.stroke();
    // 先のほうは土で汚れている
    if (M.dirt > 0.05) {
      ctx.save(); smoothPath(ctx, ARM); ctx.clip();
      var dg = ctx.createLinearGradient(1.6, 0, 3.1, 0);
      dg.addColorStop(0, 'rgba(0,0,0,0)'); dg.addColorStop(1, M.dirtCol);
      ctx.globalAlpha = 0.55 * M.dirt; ctx.fillStyle = dg; ctx.fillRect(1.5, -0.5, 1.7, 1.1);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    pinBoss(ctx, ARM_TAIL[0], ARM_TAIL[1], 0.17);
    ctx.restore();
    // アームシリンダ (ブームの上)
    cylinder(ctx, acb[0], acb[1], tail[0], tail[1], 0.14, 2.1);
    // バケットシリンダ
    cylinder(ctx, Cb[0], Cb[1], C[0], C[1], 0.11, 1.08);
    // バケット
    drawBucket(ctx);
    // リンク
    bar(ctx, A[0], A[1], C[0], C[1], 0.085);
    bar(ctx, B[0], B[1], C[0], C[1], 0.095);
    circle(ctx, C[0], C[1], 0.07); ctx.fillStyle = '#5a5a5a'; ctx.fill();
    // ピン
    pinBoss(ctx, f.p1x, f.p1y, 0.2);
    pinBoss(ctx, f.p2x, f.p2y, 0.15);
  }

  function drawBucket(ctx) {
    var f = M.f;
    ctx.save(); ctx.translate(f.p2x, f.p2y); ctx.rotate(f.a3);
    // 中の土 (口の上に盛り上がって見える)。重力の向きに盛る
    if (M.fill > 0.02) {
      var k = Math.min(1.15, M.fill / M.CAP), h = 0.06 + 0.36 * k;
      var upx = Math.sin(f.a3), upy = Math.cos(f.a3);          // ワールドの上 (ローカル)
      var lx = LIP[0], ly = LIP[1], mx = MOUTH[0], my = MOUTH[1];
      var cx = (lx + mx) / 2 + upx * h * 1.6 - 0.05, cy = (ly + my) / 2 + upy * h * 1.6;
      var col = G.css(M.col), hi = G.css(G.shade(M.col, 1.18)), lo = G.css(G.shade(M.col, 0.72));
      ctx.beginPath(); ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo((lx + cx) / 2 + upx * h * 0.4, (ly + cy) / 2 + upy * h * 0.4, cx, cy);
      ctx.quadraticCurveTo((mx + cx) / 2 + upx * h * 0.3, (my + cy) / 2 + upy * h * 0.3, mx, my);
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
      ctx.save(); ctx.clip();
      for (var n = 0; n < 9; n++) {
        var t = (n + 0.5) / 9, px = lx + (mx - lx) * t + upx * h * (0.4 + 0.9 * Math.sin(t * Math.PI)) * 0.9, py = ly + (my - ly) * t + upy * h * (0.4 + 0.9 * Math.sin(t * Math.PI)) * 0.9;
        circle(ctx, px, py, 0.05 + (n % 3) * 0.02); ctx.fillStyle = n % 2 ? hi : lo; ctx.fill();
      }
      ctx.restore();
    }
    // 本体
    smoothPath(ctx, BKT); ctx.fillStyle = grad.bkt; ctx.fill();
    ctx.lineWidth = 0.022; ctx.strokeStyle = 'rgba(50,30,0,0.65)'; ctx.stroke();
    // すり減った刃先と底の鉄
    ctx.save(); smoothPath(ctx, BKT); ctx.clip();
    ctx.fillStyle = 'rgba(70,66,62,0.75)';
    ctx.beginPath(); ctx.moveTo(1.0, 0.9); ctx.lineTo(1.5, 0.3); ctx.lineTo(1.5, -0.2); ctx.lineTo(1.12, -0.2); ctx.lineTo(1.1, 0.4); ctx.lineTo(0.7, 0.9); ctx.closePath(); ctx.fill();
    if (M.dirt > 0.05) {
      ctx.globalAlpha = 0.65 * M.dirt; ctx.fillStyle = M.dirtCol;
      ctx.beginPath(); ctx.moveTo(0.1, 0.9); ctx.quadraticCurveTo(0.5, 0.45, 0.8, 0.55); ctx.quadraticCurveTo(1.1, 0.3, 1.25, -0.1); ctx.lineTo(1.6, -0.1); ctx.lineTo(1.6, 0.9); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = 'rgba(255,240,190,0.45)'; ctx.lineWidth = 0.025;
    ctx.beginPath(); ctx.moveTo(-0.08, -0.2); ctx.lineTo(0.24, -0.28); ctx.lineTo(1.18, -0.03); ctx.stroke();
    ctx.restore();
    // 側板の補強と耳
    ctx.fillStyle = PAINT.mid;
    ctx.beginPath(); ctx.moveTo(-0.22, 0.05); ctx.lineTo(BKT_B[0] - 0.1, BKT_B[1] + 0.05); ctx.lineTo(BKT_B[0] + 0.12, BKT_B[1] + 0.06); ctx.lineTo(0.2, 0.06); ctx.lineTo(0.12, -0.14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,35,0,0.5)'; ctx.lineWidth = 0.016; ctx.stroke();
    // 爪
    path(ctx, TOOTH); ctx.fillStyle = grad.tooth; ctx.fill();
    ctx.strokeStyle = 'rgba(20,20,20,0.6)'; ctx.lineWidth = 0.012; ctx.stroke();
    // 宝物
    if (M.item && G.Items) {
      var up2 = [Math.sin(f.a3), Math.cos(f.a3)], ic = [(LIP[0] + MOUTH[0]) / 2 + up2[0] * 0.22, (LIP[1] + MOUTH[1]) / 2 + up2[1] * 0.22];
      ctx.save(); ctx.translate(ic[0], ic[1]); ctx.rotate(-f.a3); ctx.scale(1, -1);
      G.Items.drawLocal(ctx, M.item, 0.3);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- 上部旋回体 (3D の箱)
  var curTh = 0, cth = 1, sth = 0;
  function sx(X, Z) { return X * cth + Z * sth; }
  function depth(X, Z) { return -X * sth + Z * cth; }
  // 柱状の箱 plan=[[X,Z]...] (反時計回りでなくてよい)、y0..y1 [m]
  function prism(ctx, plan, y0, y1, col, deco) {
    var n = plan.length, cxp = 0, czp = 0, i, mnx = 99, mxx = -99, prevK = null;
    for (i = 0; i < n; i++) { cxp += plan[i][0]; czp += plan[i][1]; }
    cxp /= n; czp /= n;
    for (i = 0; i < n; i++) {
      var a = plan[i], b = plan[(i + 1) % n];
      var nx = b[1] - a[1], nz = -(b[0] - a[0]), ln = Math.hypot(nx, nz) || 1;
      nx /= ln; nz /= ln;
      if (nx * ((a[0] + b[0]) / 2 - cxp) + nz * ((a[1] + b[1]) / 2 - czp) < 0) { nx = -nx; nz = -nz; }
      var dn = -nx * sth + nz * cth;
      if (dn <= 0.02) continue;
      var xa = sx(a[0], a[1]), xb = sx(b[0], b[1]);
      var snx = nx * cth + nz * sth;
      var k = 0.7 + 0.22 * dn - 0.2 * snx;
      var g = ctx.createLinearGradient(0, y1, 0, y0);
      g.addColorStop(0, G.css(G.shade(col, k * 1.13)));
      g.addColorStop(0.18, G.css(G.shade(col, k)));
      g.addColorStop(1, G.css(G.shade(col, k * 0.78)));
      ctx.fillStyle = g;
      var l = Math.min(xa, xb), r = Math.max(xa, xb);
      ctx.fillRect(l, y0, r - l + 0.004, y1 - y0);
      if (l < mnx) mnx = l; if (r > mxx) mxx = r;
      // はっきりした角だけ線を引く
      if (prevK !== null && Math.abs(prevK - k) > 0.12 && n <= 4) {
        ctx.strokeStyle = 'rgba(40,25,0,0.3)'; ctx.lineWidth = 0.012;
        ctx.beginPath(); ctx.moveTo(xa, y0); ctx.lineTo(xa, y1); ctx.stroke();
      }
      prevK = k;
      if (deco) deco(ctx, i, a, b, xa, xb, dn, k);
    }
    if (mxx > mnx) {
      ctx.strokeStyle = 'rgba(40,25,0,0.4)'; ctx.lineWidth = 0.016;
      ctx.strokeRect(mnx, y0, mxx - mnx, y1 - y0);
      ctx.fillStyle = 'rgba(255,245,210,0.35)'; ctx.fillRect(mnx, y1 - 0.025, mxx - mnx, 0.025);
    }
  }
  function box(X0, X1, Z0, Z1) { return [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]]; }
  // 面の上の点 (X,Z の内分 s) のスクリーン x
  function onFace(a, b, s) { return sx(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s); }
  // 面の X 座標 → s
  function sOfX(a, b, X) { return (b[0] - a[0]) === 0 ? 0.5 : (X - a[0]) / (b[0] - a[0]); }

  var YELLOW = [243, 177, 11], DARK = [52, 52, 54], CW = [60, 60, 62], CAB = [238, 184, 30];
  var CW_PLAN = (function () {
    var p = [[-1.9, 1.35]];
    for (var k = 0; k <= 8; k++) { var a = -Math.PI / 2 + k / 8 * Math.PI; p.push([-2.05 - Math.cos(a) * 0.73, Math.sin(a) * -1.35]); }
    p.push([-1.9, -1.35]);
    return p;
  })();

  function glassFill(ctx, l, r, y0, y1) {
    var g = ctx.createLinearGradient(0, y1, 0, y0);
    g.addColorStop(0, '#a9c3d2'); g.addColorStop(0.35, '#4f6c7c'); g.addColorStop(1, '#1d2a31');
    ctx.fillStyle = g; ctx.fillRect(l, y0, r - l, y1 - y0);
  }
  function sheen(ctx, l, r, y0, y1) {
    ctx.save(); ctx.beginPath(); ctx.rect(l, y0, r - l, y1 - y0); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    var w = r - l;
    ctx.beginPath(); ctx.moveTo(l + w * 0.15, y1); ctx.lineTo(l + w * 0.45, y1); ctx.lineTo(l + w * 0.1, y0); ctx.lineTo(l - w * 0.2, y0); ctx.fill();
    ctx.restore();
  }
  function operator(ctx, cx, fwd, y) {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#20272c'; ctx.fillRect(cx - fwd * 0.28, y - 0.62, 0.16 * fwd, 0.7);   // 座席の背
    ctx.fillStyle = '#2d5d9a';
    ctx.beginPath(); ctx.ellipse(cx - fwd * 0.05, y - 0.18, 0.15, 0.27, 0, 0, G.TAU); ctx.fill();
    ctx.fillStyle = '#e8b892'; circle(ctx, cx, y + 0.2, 0.11); ctx.fill();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath(); ctx.arc(cx - fwd * 0.01, y + 0.24, 0.125, 0, Math.PI); ctx.fill();
    ctx.fillRect(cx - 0.02, y + 0.22, fwd * 0.17, 0.035);
    ctx.globalAlpha = 1;
  }

  function cabDeco(ctx, i, a, b, xa, xb, dn) {
    var l = Math.min(xa, xb), r = Math.max(xa, xb), w = r - l;
    if (w < 0.03) return;
    var front = Math.abs(a[0] - b[0]) < 1e-6 && a[0] > 0.5, back = Math.abs(a[0] - b[0]) < 1e-6 && a[0] < 0.5;
    ctx.fillStyle = '#222';
    if (front) {
      ctx.fillRect(l, 1.5, w, 1.45);
      glassFill(ctx, l + w * 0.07, r - w * 0.07, 1.58, 2.9); sheen(ctx, l + w * 0.07, r - w * 0.07, 1.58, 2.9);
      ctx.fillStyle = '#222'; ctx.fillRect(l, 2.08, w, 0.04);
    } else if (back) {
      ctx.fillRect(l + w * 0.15, 2.35, w * 0.7, 0.5);
      glassFill(ctx, l + w * 0.2, r - w * 0.2, 2.4, 2.8);
    } else {
      // 側面: 窓とドア、中に運転手さん
      var s0 = sOfX(a, b, 0.0), s1 = sOfX(a, b, 1.5), s2 = sOfX(a, b, 0.72);
      var x0 = onFace(a, b, s0), x1 = onFace(a, b, s1), xm = onFace(a, b, s2);
      var L0 = Math.min(x0, x1), R0 = Math.max(x0, x1);
      ctx.fillRect(L0 - 0.04, 1.6, R0 - L0 + 0.08, 1.33);
      glassFill(ctx, L0, R0, 1.68, 2.88);
      var fwd = x1 > x0 ? 1 : -1;
      operator(ctx, onFace(a, b, sOfX(a, b, 0.55)), fwd, 2.05);
      sheen(ctx, L0, R0, 1.68, 2.88);
      ctx.fillStyle = '#222'; ctx.fillRect(xm - 0.03, 1.62, 0.06, 1.3);
      ctx.fillRect(L0, 2.22, R0 - L0, 0.04);
      // 取っ手
      ctx.fillStyle = '#9a9a9a'; ctx.fillRect(xm - fwd * 0.18 - 0.05, 2.02, 0.1, 0.03);
    }
  }
  function hoodDeco(ctx, i, a, b, xa, xb) {
    var sideFace = Math.abs(a[1] - b[1]) < 1e-6;
    if (!sideFace) return;
    var x0 = onFace(a, b, sOfX(a, b, -1.75)), x1 = onFace(a, b, sOfX(a, b, -0.75));
    var L0 = Math.min(x0, x1), R0 = Math.max(x0, x1);
    if (R0 - L0 < 0.05) return;
    ctx.fillStyle = 'rgba(40,25,0,0.5)';
    for (var k = 0; k < 6; k++) ctx.fillRect(L0, 1.52 + k * 0.085, R0 - L0, 0.035);
    ctx.strokeStyle = 'rgba(60,35,0,0.4)'; ctx.lineWidth = 0.014;
    var xs = onFace(a, b, sOfX(a, b, -0.45));
    ctx.beginPath(); ctx.moveTo(xs, 1.3); ctx.lineTo(xs, 2.15); ctx.stroke();
  }
  function coverDeco(ctx, i, a, b, xa, xb) {
    var sideFace = Math.abs(a[1] - b[1]) < 1e-6;
    if (!sideFace) return;
    ctx.strokeStyle = 'rgba(60,35,0,0.42)'; ctx.lineWidth = 0.014;
    var xs = [0.55, 1.1].map(function (X) { return onFace(a, b, sOfX(a, b, X)); });
    ctx.beginPath(); xs.forEach(function (x) { ctx.moveTo(x, 1.32); ctx.lineTo(x, 1.95); }); ctx.stroke();
    ctx.fillStyle = '#3a3a3a';
    var hx = onFace(a, b, sOfX(a, b, 0.82));
    ctx.fillRect(hx - 0.06, 1.62, 0.12, 0.035);
  }
  function cwDeco(ctx, i, a, b, xa, xb) {
    var l = Math.min(xa, xb), r = Math.max(xa, xb);
    ctx.fillStyle = 'rgba(45,45,48,0.92)'; ctx.fillRect(l, 1.1, r - l, 0.34);
  }

  M.drawHouse = function (ctx, armFn) {
    var parts = [];
    function add(X, Z, fn, bias) { parts.push({ d: depth(X, Z) + (bias || 0), fn: fn }); }
    add(-0.1, 0, function () { prism(ctx, box(-2.05, 1.72, -1.35, 1.35), 1.0, 1.25, DARK); }, -5);
    add(-2.4, 0, function () { prism(ctx, CW_PLAN, 1.1, 2.18, YELLOW, cwDeco); });
    add(-1.1, 0.01, function () {
      prism(ctx, box(-1.95, -0.25, -1.3, 1.32), 1.25, 2.24, YELLOW, hoodDeco);
      // マフラー
      var ex = sx(-0.92, 0.86);
      ctx.fillStyle = '#3d3d3d'; ctx.fillRect(ex - 0.06, 2.24, 0.12, 0.42);
      ctx.fillStyle = '#262626'; ctx.fillRect(ex - 0.085, 2.62, 0.17, 0.05);
    });
    add(0.35, 0, function () { prism(ctx, box(0.0, 0.7, -0.33, 0.33), 1.25, 1.98, G.shade(YELLOW, 0.9)); }, -0.02);
    add(0.72, -0.86, function () {
      prism(ctx, box(-0.12, 1.6, -1.32, -0.4), 1.25, 3.0, CAB, cabDeco);
      // 屋根と回転灯
      var l = Math.min(sx(-0.12, -1.32), sx(1.6, -1.32), sx(-0.12, -0.4), sx(1.6, -0.4)), r = Math.max(sx(-0.12, -1.32), sx(1.6, -1.32), sx(-0.12, -0.4), sx(1.6, -0.4));
      ctx.fillStyle = '#2b2b2b'; ctx.fillRect(l - 0.03, 2.98, r - l + 0.06, 0.06);
      var bx = sx(0.2, -0.9);
      ctx.fillStyle = '#333'; ctx.fillRect(bx - 0.06, 3.04, 0.12, 0.05);
      var glow = M.busy > 0.05 ? 0.6 + 0.4 * Math.sin(M.time * 9) : 0.35;
      ctx.fillStyle = 'rgba(255,' + Math.round(140 + 40 * glow) + ',40,' + (0.75 + 0.25 * glow).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(bx, 3.09, 0.075, 0, Math.PI); ctx.fill();
    });
    add(0.69, 0.87, function () {
      prism(ctx, box(-0.25, 1.62, 0.42, 1.32), 1.25, 2.02, YELLOW, coverDeco);
      // 手すりとミラー
      ctx.strokeStyle = '#e2a400'; ctx.lineWidth = 0.035; ctx.lineCap = 'round';
      var p1 = sx(-0.1, 1.2), p2 = sx(0.8, 1.2), p3 = sx(1.45, 1.2);
      ctx.beginPath(); ctx.moveTo(p1, 2.02); ctx.lineTo(p1, 2.36); ctx.lineTo(p3, 2.36); ctx.lineTo(p3, 2.02);
      ctx.moveTo(p2, 2.02); ctx.lineTo(p2, 2.36); ctx.stroke();
      var mx = sx(1.58, 1.28);
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 0.025;
      ctx.beginPath(); ctx.moveTo(mx, 2.0); ctx.lineTo(mx, 2.55); ctx.stroke();
      ctx.fillStyle = '#1e1e1e'; ctx.fillRect(mx - 0.06, 2.5, 0.12, 0.2);
      ctx.fillStyle = 'rgba(170,200,215,0.8)'; ctx.fillRect(mx - 0.045, 2.52, 0.09, 0.16);
    });
    add(0.5, 0, armFn, 0.05);
    parts.sort(function (p, q) { return p.d - q.d; });
    for (var k = 0; k < parts.length; k++) parts[k].fn();
  };

  // 横を向いている途中: 部品の厚み (Z 方向の幅 w) を押し出した影の形をスクリーン座標で塗る
  function extrude(ctx, pts, ox, oy, ang, w, col) {
    var c = Math.cos(ang), s = Math.sin(ang), n = pts.length, xs = [], ys = [], k;
    var d = w / 2 * sth;
    for (k = 0; k < n; k++) {
      var u = ox + pts[k][0] * c - pts[k][1] * s, v = oy + pts[k][0] * s + pts[k][1] * c;
      xs.push(u * cth); ys.push(v);
    }
    // すべての部分形を同じ向き (正の面積) で足して nonzero で塗る → 重なっても穴があかない
    var area = 0;
    for (k = 0; k < n; k++) { var j0 = (k + 1) % n; area += xs[k] * ys[j0] - xs[j0] * ys[k]; }
    ctx.fillStyle = col;
    ctx.beginPath();
    for (var e = -1; e <= 1; e += 2) {
      for (k = 0; k < n; k++) { var kk = area >= 0 ? k : n - 1 - k; ctx.lineTo(xs[kk] + e * d, ys[kk]); }
      ctx.closePath();
    }
    for (k = 0; k < n; k++) {
      var j = (k + 1) % n;
      var q = [xs[k] - d, ys[k], xs[j] - d, ys[j], xs[j] + d, ys[j], xs[k] + d, ys[k]];
      var qa = (q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3]) + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7]);
      if (Math.abs(qa) < 1e-9) continue;
      if (qa > 0) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); ctx.lineTo(q[4], q[5]); ctx.lineTo(q[6], q[7]); }
      else { ctx.moveTo(q[6], q[7]); ctx.lineTo(q[4], q[5]); ctx.lineTo(q[2], q[3]); ctx.lineTo(q[0], q[1]); }
      ctx.closePath();
    }
    ctx.fill('nonzero');
  }
  function drawArmBulk(ctx) {
    var f = M.f, sideCol = cth * sth >= 0 ? '#b97f00' : '#c98c00';
    extrude(ctx, BOOM, P0[0], P0[1], f.a1, 0.56, sideCol);
    extrude(ctx, ARM, f.p1x, f.p1y, f.a2, 0.42, sideCol);
    extrude(ctx, BKT, f.p2x, f.p2y, f.a3, 1.02, '#9a6c10');
    // シリンダと土の影も少し
    if (M.fill > 0.05) {
      var lip = rot(f.a3, LIP, f.p2x, f.p2y), mo = rot(f.a3, MOUTH, f.p2x, f.p2y);
      var cx = (lip[0] + mo[0]) / 2 * cth, cy = Math.max(lip[1], mo[1]) + 0.08, ww = 0.48 * Math.abs(sth) + 0.5 * Math.abs(cth);
      ctx.fillStyle = G.css(M.col);
      ctx.beginPath(); ctx.ellipse(cx, cy, ww, 0.14 + 0.2 * Math.min(1, M.fill / M.CAP), 0, 0, Math.PI); ctx.fill();
    }
  }

  M.time = 0;
  M.draw = function (ctx, t) {
    M.time = t;
    var P = V.P, th = M.q.th;
    curTh = th; cth = Math.cos(th); sth = Math.sin(th);
    var jy = (Math.sin(t * 157) * 0.5 + Math.sin(t * 97) * 0.5) * (0.0025 + M.busy * 0.004);
    // 下部走行体
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(M.under, V.cxD + M.uOX, V.gyD + M.uOY);
    var base = [P, 0, 0, -P, V.cxD, V.gyD + jy * P];
    ctx.setTransform(base[0], 0, 0, base[3], base[4], base[5]);
    M.drawHouse(ctx, function () {
      var sgn = cth >= 0 ? 1 : -1;
      if (Math.abs(sth) > 0.04) drawArmBulk(ctx);
      if (Math.abs(cth) > 0.04) {
        ctx.setTransform(P * cth, 0, 0, -P, V.cxD + 0.26 * sgn * sth * P, V.gyD + jy * P);
        drawArm(ctx, null);
      }
      ctx.setTransform(base[0], 0, 0, base[3], base[4], base[5]);
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
  M.mouthWorld = function () {
    var f = M.f, lip = rot(f.a3, LIP, f.p2x, f.p2y), cs = Math.cos(M.q.th);
    return [lip[0] * cs, -lip[1]];
  };
  M.tipWorld = function () { var cs = Math.cos(M.q.th); return [M.f.tx * cs, -M.f.ty]; };

  // ---------------------------------------------------------------- 下部走行体 (動かないのでキャッシュ)
  function buildUnder(site) {
    var P = V.P, x0 = -2.9, x1 = 2.9, yTop = 1.1, yBot = -0.32;
    var W = Math.ceil((x1 - x0) * P), H = Math.ceil((yTop - yBot) * P);
    var c = G.mkCanvas(W, H), ctx = c.getContext('2d');
    M.uOX = Math.round(x0 * P); M.uOY = Math.round(-yTop * P);
    ctx.setTransform(P, 0, 0, -P, -x0 * P, yTop * P);
    var mud = site.layers[1].c, mudS = G.css(G.shade(mud, 0.8), 0.85), mudL = G.css(G.shade(mud, 1.05), 0.7);
    // 接地の影 (地面の奥へ)
    var sg = ctx.createRadialGradient(0, 0.18, 0.2, 0, 0.18, 2.8);
    sg.addColorStop(0, 'rgba(20,12,4,0.45)'); sg.addColorStop(0.7, 'rgba(20,12,4,0.2)'); sg.addColorStop(1, 'rgba(20,12,4,0)');
    ctx.save(); ctx.scale(1, 0.16); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 1.1, 2.8, 0, G.TAU); ctx.fill(); ctx.restore();
    // 車体中央と旋回輪
    ctx.fillStyle = '#2c2c2e'; ctx.fillRect(-1.15, 0.8, 2.3, 0.22);
    ctx.fillStyle = '#3c3c3f'; ctx.fillRect(-0.95, 0.98, 1.9, 0.06);
    // クローラ外形
    var sR = 0.43, sX = -1.86, iX = 1.84, cy = 0.43;
    function stadium(r) {
      ctx.beginPath();
      ctx.moveTo(sX, cy - r); ctx.lineTo(iX, cy - r);
      ctx.arc(iX, cy, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(sX, cy + r);
      ctx.arc(sX, cy, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
    }
    stadium(sR); ctx.fillStyle = '#1b1b1c'; ctx.fill();
    // フレーム
    stadium(sR - 0.13); ctx.fillStyle = '#2f2f31'; ctx.fill();
    var fg = ctx.createLinearGradient(0, 0.72, 0, 0.16);
    fg.addColorStop(0, '#4a4a4d'); fg.addColorStop(0.3, '#333336'); fg.addColorStop(1, '#202022');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-1.5, 0.72); ctx.lineTo(1.45, 0.72); ctx.lineTo(1.62, 0.5); ctx.lineTo(1.3, 0.22); ctx.lineTo(-1.3, 0.22); ctx.lineTo(-1.62, 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.moveTo(-1.45, 0.7); ctx.lineTo(1.42, 0.7); ctx.stroke();
    // 下ローラ・上ローラ
    for (var k = 0; k < 7; k++) {
      var rx = -1.32 + k * 0.44;
      circle(ctx, rx, 0.2, 0.11); ctx.fillStyle = '#28282a'; ctx.fill();
      circle(ctx, rx, 0.2, 0.06); ctx.fillStyle = '#4b4b4e'; ctx.fill();
    }
    [-0.6, 0.65].forEach(function (rx) { circle(ctx, rx, 0.74, 0.075); ctx.fillStyle = '#3a3a3c'; ctx.fill(); });
    // スプロケット (後ろ) と アイドラ (前)
    circle(ctx, sX, cy, 0.33); ctx.fillStyle = '#2a2a2c'; ctx.fill();
    for (k = 0; k < 11; k++) {
      var a = k / 11 * G.TAU;
      ctx.save(); ctx.translate(sX, cy); ctx.rotate(a);
      ctx.fillStyle = '#333336'; ctx.fillRect(0.26, -0.045, 0.1, 0.09); ctx.restore();
    }
    circle(ctx, sX, cy, 0.2); ctx.fillStyle = '#3e3e41'; ctx.fill();
    for (k = 0; k < 6; k++) { a = k / 6 * G.TAU; circle(ctx, sX + Math.cos(a) * 0.13, cy + Math.sin(a) * 0.13, 0.025); ctx.fillStyle = '#77777a'; ctx.fill(); }
    circle(ctx, sX, cy, 0.06); ctx.fillStyle = '#58585b'; ctx.fill();
    circle(ctx, iX, cy, 0.3); ctx.fillStyle = '#2b2b2d'; ctx.fill();
    circle(ctx, iX, cy, 0.22); ctx.fillStyle = '#39393c'; ctx.fill();
    circle(ctx, iX, cy, 0.08); ctx.fillStyle = '#5a5a5d'; ctx.fill();
    // 履板 (シュー) とグローサ
    var per = 2 * (iX - sX) + 2 * Math.PI * sR, pitch = 0.19, n = Math.round(per / pitch);
    pitch = per / n;
    for (k = 0; k < n; k++) {
      var d = k * pitch, px, py, ang;
      if (d < iX - sX) { px = sX + d; py = cy - sR; ang = 0; }
      else if (d < iX - sX + Math.PI * sR) { var aa = (d - (iX - sX)) / sR; px = iX + Math.sin(aa) * sR; py = cy - Math.cos(aa) * sR; ang = aa; }
      else if (d < 2 * (iX - sX) + Math.PI * sR) { px = iX - (d - (iX - sX) - Math.PI * sR); py = cy + sR; ang = Math.PI; }
      else { aa = (d - 2 * (iX - sX) - Math.PI * sR) / sR; px = sX - Math.sin(aa) * sR; py = cy + Math.cos(aa) * sR; ang = Math.PI + aa; }
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.fillStyle = k % 2 ? '#303033' : '#29292b';
      ctx.fillRect(-pitch * 0.48, -0.0, pitch * 0.94, 0.14);
      ctx.fillStyle = '#3d3d40'; ctx.fillRect(-pitch * 0.2, -0.05, pitch * 0.4, 0.06);    // グローサ
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(-pitch * 0.48, 0.12, pitch * 0.94, 0.02);
      circle(ctx, pitch * 0.47, 0.1, 0.022); ctx.fillStyle = '#4a4a4d'; ctx.fill();
      ctx.restore();
    }
    // 泥
    var r = G.rng(91);
    for (k = 0; k < 34; k++) {
      var t = r(), mx2 = -1.9 + t * 3.8, my = 0.0 + r() * 0.16;
      if (r() < 0.25) { mx2 = -1.5 + r() * 3.0; my = 0.15 + r() * 0.08; }
      ctx.fillStyle = r() < 0.5 ? mudS : mudL;
      ctx.beginPath(); ctx.ellipse(mx2, my, 0.04 + r() * 0.12, 0.02 + r() * 0.05, (r() - 0.5) * 0.5, 0, G.TAU); ctx.fill();
    }
    M.under = c;
  }
})();
