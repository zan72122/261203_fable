/* 主人公：一枚の黄色い葉っぱ。どの天気の場面でも、いつも画面の中にいる。
   石畳の上（晴れ）→ まわりに水がたまって浮く → あふれた水の流れに乗ってゆっくり動きだす
   → まんなかのくぼみでくるくる回る → 稲妻のあとの強い雨で押し出される → 庭の端の浅い水たまりで静かになる
   → 次の周は、晴れ間の風に運ばれて別の場所へ。 */
'use strict';
(function () {
  var F = G.leaf = {};
  var L, rs, D, LB = 44;
  var spr = [null, null, null];
  var st = 'rest', x = -1, y = -1, th = -0.5, vx = 0, vy = 0, bob = 0, z = 0, flip = 0;
  var basin = null, ch = null, s = 0, lat = 0, spin = 0.25, dwell = 0, released = false, leg = 0;
  var snagged = false, snagT = 0, hop = null, air = null, movedCycle = 0, outCh = null;
  var oldW = 0, oldH = 0;
  var tmp = [0, 0, 0, 0];
  F.state = function () { return st; };

  // ---- 葉っぱの絵（3枚：晴れ・ぬれた葉・うら） ----
  var SW = 1.3, SH = 0.76, OX = 0.66, OY = 0.38;
  function outline(c) {
    var pts = [], i, t, u;
    function bz(p0, p1, p2, p3, n, skipFirst) {
      for (i = skipFirst ? 1 : 0; i <= n; i++) {
        t = i / n; u = 1 - t;
        pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
                  u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
      }
    }
    bz([-0.42, 0], [-0.30, -0.27], [0.15, -0.31], [0.53, 0], 30, false);
    bz([0.53, 0], [0.20, 0.29], [-0.27, 0.28], [-0.42, 0], 30, true);
    c.beginPath();
    for (i = 0; i < pts.length; i++) {
      var p = pts[i], k = (i % 2 === 1 && i > 3 && i < pts.length - 4 && Math.abs(i - 30) > 3) ? 1.022 : 1;  // ふちの小さなぎざぎざ
      var px = 0.05 + (p[0] - 0.05) * k, py = p[1] * k;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }
  function makeSprite(mode, U) {
    var cv = G.makeCanvas(SW * U, SH * U), c = cv.getContext('2d');
    c.setTransform(U, 0, 0, U, OX * U, OY * U);
    var C = mode === 0 ? ['#e3a024', '#f2c232', '#f8d548', '#efc136'] : mode === 1 ? ['#b07818', '#cc9a24', '#d8ac30', '#cf9f2a'] : ['#d6ad4c', '#e6c466', '#eed07a', '#e0bc5c'];
    var vein = mode === 0 ? 'rgba(178,118,20,0.62)' : mode === 1 ? 'rgba(130,84,14,0.62)' : 'rgba(250,236,190,0.7)';
    var rib = mode === 0 ? '#b47a14' : mode === 1 ? '#86590e' : '#f4e2b0';
    // 葉柄
    c.lineCap = 'round'; c.strokeStyle = rib; c.lineWidth = 0.032;
    c.beginPath(); c.moveTo(-0.62, 0.035); c.quadraticCurveTo(-0.52, 0.03, -0.42, 0); c.stroke();
    // 葉身
    var g = c.createLinearGradient(-0.42, 0, 0.53, 0);
    g.addColorStop(0, C[0]); g.addColorStop(0.3, C[1]); g.addColorStop(0.62, C[2]); g.addColorStop(1, C[3]);
    outline(c); c.fillStyle = g; c.fill();
    // 少し反った面のかげ（上が明るく下がかげる）
    var g2 = c.createLinearGradient(0, -0.30, 0, 0.30);
    g2.addColorStop(0, 'rgba(255,252,210,0.30)'); g2.addColorStop(0.45, 'rgba(255,250,200,0)'); g2.addColorStop(0.55, 'rgba(120,70,0,0)'); g2.addColorStop(1, 'rgba(120,70,0,0.22)');
    c.fillStyle = g2; c.fill();
    // 葉脈
    c.strokeStyle = vein; c.lineWidth = 0.012;
    c.beginPath();
    for (var k = 0; k < 5; k++) {
      var bx = -0.31 + k * 0.165, ex = bx + 0.15, ey = 0.215 - 0.033 * k;
      c.moveTo(bx, 0); c.quadraticCurveTo(bx + 0.05, -0.07, ex, -ey);
      c.moveTo(bx, 0); c.quadraticCurveTo(bx + 0.05, 0.07, ex, ey);
    }
    c.stroke();
    c.strokeStyle = rib; c.lineWidth = 0.022;
    c.beginPath(); c.moveTo(-0.42, 0); c.quadraticCurveTo(0.05, -0.012, 0.50, 0); c.stroke();
    // ぬれた葉のつや
    if (mode === 1) {
      var g3 = c.createLinearGradient(0, -0.26, 0, -0.02);
      g3.addColorStop(0, 'rgba(255,255,255,0)'); g3.addColorStop(0.6, 'rgba(255,255,255,0.30)'); g3.addColorStop(1, 'rgba(255,255,255,0)');
      c.save(); outline(c); c.clip(); c.fillStyle = g3; c.fillRect(-0.3, -0.26, 0.7, 0.24); c.restore();
    }
    // ふち
    outline(c); c.strokeStyle = mode === 2 ? 'rgba(190,150,60,0.6)' : 'rgba(150,92,12,0.55)'; c.lineWidth = 0.014; c.stroke();
    return cv;
  }

  function startPos(b) { return [b.x + b.R0 * 0.26, b.y - b.R0 * b.sq * 0.12]; }

  F.init = function (Lx, rsx) {
    L = Lx; rs = rsx; D = G.garden;
    LB = G.clamp(Math.min(L.W, L.H * 1.334) * 0.050, 38, 84);
    var U = Math.ceil(LB * 1.2 * rs * 1.3);
    for (var i = 0; i < 3; i++) { G.freeCanvas(spr[i]); spr[i] = makeSprite(i, U); }
    if (x < 0) {
      var p = startPos(D.byId[D.startId]); x = p[0]; y = p[1]; st = 'rest';
    } else if (oldW) {
      // 作り直し：位置を新しい大きさへ
      x *= L.W / oldW; y *= L.H / oldH;
      if (basin) basin = D.byId[basin.id];
      if (ch) { var key = ch.key, fr = s / ch.len; ch = null; for (var k = 0; k < D.channels.length; k++) if (D.channels[k].key === key) ch = D.channels[k]; if (ch) { s = fr * ch.len; ch.hold = true; } else st = 'rest'; }
      if (air) { air.x0 *= L.W / oldW; air.x1 *= L.W / oldW; air.y0 *= L.H / oldH; air.y1 *= L.H / oldH; }
    }
    oldW = L.W; oldH = L.H;
  };

  function inside(b, px, py) { // くぼみの水の中か（0=中心 1=ふち）
    if (!b.gv) return 9;
    var u = (px - b.x) / (b.R * b.gv), v = (py - b.y) / (b.R * b.gv * b.sq);
    return Math.sqrt(u * u + v * v);
  }
  function findBasin(px, py) {
    for (var i = 0; i < D.basins.length; i++) { var b = D.basins[i]; if (b.f > 0.012 && inside(b, px, py) < 0.82) return b; }
    return null;
  }
  // あふれて水が流れ出ている出口（強い雨の周は太い流れのほう）
  function bestOut(b) {
    var best = null;
    for (var i = 0; i < b.outs.length; i++) { var c = b.outs[i]; if (c.q > 0.0005 && c.front > c.s0 + 8 && (!best || c.q > best.q)) best = c; }
    return best;
  }
  function land(b) { st = 'float'; basin = b; dwell = 0; released = false; outCh = null; if (G.audio && b.kind !== 0) G.audio.plink(); }

  F.update = function (dt, S) {
    var gust = S.wind * (0.6 + 0.4 * G.noise1(S.time * 0.7 + 3)), sc = D.scale(y), k = L.W / 1366;
    bob += dt * (1.2 + 2.2 * S.rain);
    if (st === 'rest') {
      if (hop) {
        hop.t += dt / hop.T;
        var u = Math.min(1, hop.t);
        x = G.lerp(hop.x0, hop.x1, u); y = G.lerp(hop.y0, hop.y1, u); z = Math.sin(u * Math.PI) * hop.h; flip += dt * hop.sp; th += dt * hop.rot;
        if (hop.t >= 1) { hop = null; z = 0; flip = 0; }
      } else {
        z = 0; flip = 0;
        var b = findBasin(x, y);
        if (b) land(b);
        // つぎの周：晴れ間の風で、別の場所へ運ばれる
        else if (S.cycle > movedCycle && (S.phase === G.PH.SUNNY && S.pt > 3.2 || S.phase === G.PH.BUILD && S.cover < 0.55)) fly(S);
      }
    } else if (st === 'float') {
      var bb = basin;
      if (bb.f <= 0.012 || inside(bb, x, y) > 1.05) { st = 'rest'; basin = null; vx = vy = 0; }
      // つぎの周：水たまりがなかなか乾かなくても、晴れ間の風が葉っぱを運んでいく
      else if (S.cycle > movedCycle && (S.phase === G.PH.SUNNY && S.pt > 6.5 || S.phase === G.PH.BUILD)) fly(S);
      else {
        dwell += dt;
        var cx = bb.x, cy = bb.y, sq = bb.sq, rp = bb.R * bb.gv;
        var ox = x - cx, oy = (y - cy) / sq, r = Math.sqrt(ox * ox + oy * oy) || 1;
        var tx = 0, ty = 0, rate = 1.2;
        var o = bb.kind === 2 ? null : bestOut(bb);
        if (o && bb.kind === 1 && !released && (dwell > 12 && (S.surge || 0) > 0.45 || dwell > 28)) released = true;
        if (o && (bb.kind === 0 || released)) {
          // 出口へ（流れのはじまりの少し手前）
          if (outCh !== o) outCh = o;
          var se = Math.max(0, o.s0 - bb.R0 * 0.22);
          D.at(o, se, tmp);
          var dx = tmp[0] - x, dy = (tmp[1] - y) / sq, dl = Math.sqrt(dx * dx + dy * dy) || 1;
          var sp = (bb.kind === 0 ? 7 : 13) * sc * k * (0.6 + 0.8 * Math.min(1, o.qv));
          tx = dx / dl * sp; ty = dy / dl * sp; rate = 0.7;
          if (dl < 5 * sc * k) { ride(o, se); return finish(dt, S); }
        } else if (bb.kind === 1) {
          // まんなかのくぼみ：うずに乗ってくるくる回る
          var rr = rp * 0.42, om = 0.45;
          tx = -oy / r * om * rr + ox / r * (rr - r) * 0.8; ty = ox / r * om * rr + oy / r * (rr - r) * 0.8;
        } else {
          // ひと休み（庭の端・まだあふれていないくぼみ）：決まった所へゆっくり寄って、雨つぶでかすかにゆれる
          var hx = bb.kind === 2 ? bb.R * 0.10 : bb.R0 * 0.26, hy = bb.kind === 2 ? -bb.R * 0.12 : -bb.R0 * 0.12;
          tx = (hx - ox) * 0.25 + G.noise1(S.time * 0.4 + 7) * 2.2 * S.rain * sc;
          ty = (hy - oy) * 0.25 + G.noise1(S.time * 0.37 + 2) * 2.2 * S.rain * sc;
          rate = 0.8;
        }
        vx = G.approach(vx, tx, rate, dt); vy = G.approach(vy, ty * sq, rate, dt);
        x += vx * dt; y += vy * dt;
        // 水からはみ出さない
        var e = inside(bb, x, y);
        if (e > 0.78) { var pull = (e - 0.78) * 2.5 * dt; x -= (x - cx) * pull; y -= (y - cy) * pull; }
        spin = G.approach(spin, 0.18 * Math.sin(S.time * 0.21 + 1) + (bb.kind === 1 && !released ? 0.5 : 0), 0.5, dt);
        th += spin * dt;
      }
    } else if (st === 'ride') {
      var v = D.speed(ch, s) * 0.85 * (1 + 0.9 * (S.surge || 0));
      if (!snagged && !ch.snagDone && leg >= 2 && S.phase === G.PH.STORM && s >= ch.snag) { snagged = true; snagT = 0; }
      if (snagged) {
        snagT += dt; v = 0;
        if ((snagT > 4 && (S.surge || 0) > 0.45) || snagT > 17) { snagged = false; ch.snagDone = true; }
      }
      s = Math.min(s + v * dt, Math.max(s, ch.front - 3 * sc * k));
      D.at(ch, s, tmp);
      var w = Math.min(1.2, ch.qv) * 6 * sc * k;
      lat = Math.sin(S.time * 0.8 + leg) * w * 0.5 + (snagged ? Math.sin(S.time * 7) * 1.2 : 0);
      x = tmp[0] - tmp[3] * lat; y = tmp[1] + tmp[2] * lat * D.squash(tmp[1]);
      // 流れの向きにそろいながら、ゆっくり回る
      var want = Math.atan2(tmp[3] / Math.max(0.2, D.squash(tmp[1])), tmp[2]) + (leg % 2 ? 0.4 : -0.3);
      var dth = Math.atan2(Math.sin(want - th), Math.cos(want - th));
      th += dth * (snagged ? 0.6 : 1.2) * dt + Math.sin(S.time * 1.3) * 0.15 * dt + (snagged ? Math.sin(S.time * 5) * 0.6 * dt : 0);
      if (inside(ch.to, x, y) < 0.7 && s > ch.s1 - 1) land(ch.to);
      else if (s >= ch.len - 1) land(ch.to);
      else if (ch.qv < 0.03 && ch.q <= 0.0005) { st = 'rest'; ch.hold = false; ch = null; }
      if (st !== 'ride' && ch) { ch.hold = false; ch = null; }
    } else if (st === 'air') {
      air.t += dt / air.T;
      var a = Math.min(1, air.t), e2 = a * a * (3 - 2 * a);
      var mx = (air.x0 + air.x1) / 2 + air.bx, my = (air.y0 + air.y1) / 2;
      x = (1 - e2) * (1 - e2) * air.x0 + 2 * (1 - e2) * e2 * mx + e2 * e2 * air.x1 + Math.sin(a * 9 + 1) * 10 * k * Math.sin(a * Math.PI);
      y = (1 - e2) * (1 - e2) * air.y0 + 2 * (1 - e2) * e2 * my + e2 * e2 * air.y1;
      z = air.h * Math.sin(a * Math.PI) * (1 + 0.15 * Math.sin(a * 13));
      flip += dt * air.sp * (1 - 0.7 * a); th += dt * 1.6 * (1 - a);
      if (air.t >= 1) { st = 'rest'; air = null; z = 0; flip = 0; }
    }
    return finish(dt, S);
  };
  function finish(dt, S) { F.x = x; F.y = y - z; F.gx = x; F.gy = y; return st; }

  function ride(c, se) {
    st = 'ride'; ch = c; s = se; leg++; snagged = false; c.snagDone = false; c.hold = true; basin = null; outCh = null;
  }

  function fly(S) {
    var b = D.byId[D.startId], p = startPos(b), k = L.W / 1366;
    movedCycle = S.cycle;
    var dist = Math.hypot(p[0] - x, p[1] - y);
    air = { x0: x, y0: y, x1: p[0], y1: p[1], t: 0, T: 2.6 + dist / 520, h: (70 + 50 * Math.random()) * k + dist * 0.12, bx: (Math.random() - 0.5) * 120 * k, sp: 9 };
    st = 'air'; basin = null; ch = null; leg = 0;
    if (G.audio) G.audio.puff(0.2);
  }

  // さわると：地面ではふわっと小さく跳ね、水の上では波に押されて少し動く
  F.poke = function (px, py) {
    var k = L.W / 1366, sc = D.scale(y), d = Math.hypot(px - x, (py - y) * 1.4);
    if (d > 110 * k * sc + 30) return false;
    if (st === 'rest' && !hop) {
      var b = D.byId[D.startId], hx = x + (Math.random() - 0.5) * 24 * k * sc, hy = y + (Math.random() - 0.5) * 8 * k * sc;
      // くぼみの外へは出ていかない
      if (b && Math.hypot(hx - b.x, (hy - b.y) / b.sq) > b.R0 * 0.6) { hx = x; hy = y; }
      hop = { x0: x, y0: y, x1: hx, y1: hy, t: 0, T: 0.55, h: (16 + 10 * Math.random()) * k * sc, sp: 10, rot: (Math.random() - 0.5) * 3 };
      if (G.audio) G.audio.puff(0.05);
      return true;
    }
    if (st === 'float') {
      var dx = x - px, dy = (y - py) / basin.sq, dl = Math.hypot(dx, dy) || 1;
      vx += dx / dl * 26 * k * sc; vy += dy / dl * 26 * k * sc * basin.sq; spin += (Math.random() - 0.5) * 1.5;
      return true;
    }
    return false;
  };

  F.moving = function () { return st === 'ride' || st === 'air' || (st === 'float' && basin && (basin.kind === 1 || outCh)); };

  // ---- 描画 ----
  function put(ctx, img, X, Y, kk, ang, sqL, fc, a) {
    var ca = Math.cos(ang), sa = Math.sin(ang);
    ctx.globalAlpha = a;
    ctx.setTransform(kk * ca * rs, kk * sqL * sa * rs, -kk * fc * sa * rs, kk * fc * sqL * ca * rs, X * rs, Y * rs);
    ctx.drawImage(img, -OX, -OY, SW, SH);
  }
  F.draw = function (ctx, S) {
    if (x < 0) return;
    var sc = D.scale(y), kk = LB * sc, sq = D.squash(y);
    var sqL = Math.min(0.9, sq * 2.0 + 0.10), gl = S.gloom, fl = S.flash || 0;
    var onWater = st === 'float' || st === 'ride';
    var Y = y - z, fc = 1, ang = th;
    if (z > 0.5 || flip !== 0) { var lift = G.clamp01(z / (30 * sc)); sqL = G.lerp(sqL, 0.9, lift); fc = Math.cos(flip); }
    if (onWater) { Y += Math.sin(bob) * 0.9 * sc; sqL *= 1 + 0.05 * Math.sin(bob * 0.7 + 1); ang += Math.sin(bob * 0.6) * 0.04; }
    else if (st === 'rest' && z < 0.5) ang += Math.sin(S.time * 3.3) * 0.05 * S.wind * (0.6 + 0.4 * G.noise1(S.time * 0.9));
    ctx.globalCompositeOperation = 'source-over';
    // 影 / 水面のふち
    ctx.setTransform(rs, 0, 0, rs, 0, 0);
    if (onWater) {
      // 水面に落ちる葉のかげと、葉のまわりの小さなもりあがり（水面に寝かせたまま、向きに合わせてわずかに傾くだけ）
      var tilt = Math.sin(ang * 2) * 0.10;
      ctx.fillStyle = 'rgba(16,18,24,' + (0.10 + 0.10 * gl).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(x + 2 * sc, y + 2 * sc, kk * 0.50, kk * 0.50 * sqL * 0.62, tilt, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(235,240,250,' + (0.16 + 0.10 * (1 - gl) + 0.3 * fl).toFixed(3) + ')'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(x, y + 1 * sc, kk * 0.58, kk * 0.58 * sqL * 0.66, tilt, 0, 6.2832); ctx.stroke();
    } else {
      var sa = (0.26 * (1 - gl) + 0.10) * (1 - G.clamp01(z / (80 * sc)) * 0.7);
      ctx.fillStyle = 'rgba(50,40,30,' + sa.toFixed(3) + ')';
      var sx = z > 0.5 ? 0 : 3 * sc, sr = kk * (0.46 - 0.12 * G.clamp01(z / (60 * sc)));
      ctx.beginPath(); ctx.ellipse(x + sx, y + 2 * sc, sr, sr * sq * 1.1, 0, 0, 6.2832); ctx.fill();
    }
    var front = fc >= 0, af = Math.abs(fc) < 0.12 ? 0.12 * (fc < 0 ? -1 : 1) : fc;
    if (front) {
      if (gl < 0.995) put(ctx, spr[0], x, Y, kk, ang, sqL, af, 1);
      if (gl > 0.005) put(ctx, spr[1], x, Y, kk, ang, sqL, af, gl);
    } else put(ctx, spr[2], x, Y, kk, ang, sqL, af, 1 - 0.45 * gl);
    if (fl > 0.01) { ctx.globalCompositeOperation = 'lighter'; put(ctx, spr[0], x, Y, kk, ang, sqL, af, 0.45 * fl); ctx.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = 1;
    ctx.setTransform(rs, 0, 0, rs, 0, 0);
    // 日なたでは、ときどき葉っぱがきらっと光る（「ここにいるよ」の合図）
    var sun = 1 - gl;
    if (sun > 0.3 && z < 0.5) {
      var cyc = (S.time * 0.31 + 0.2) % 1, tw = cyc < 0.16 ? Math.sin(cyc / 0.16 * Math.PI) : 0;
      if (tw > 0.01) {
        var gx = x + Math.cos(ang) * kk * 0.28, gy = Y + Math.sin(ang) * kk * 0.28 * sqL - 2 * sc, gr = (5 + 9 * tw) * sc;
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = tw * sun * 0.9;
        ctx.fillStyle = 'rgba(255,250,215,0.9)';
        ctx.beginPath();
        ctx.moveTo(gx, gy - gr); ctx.quadraticCurveTo(gx, gy, gx + gr * 0.8, gy); ctx.quadraticCurveTo(gx, gy, gx, gy + gr);
        ctx.quadraticCurveTo(gx, gy, gx - gr * 0.8, gy); ctx.quadraticCurveTo(gx, gy, gx, gy - gr); ctx.fill();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    }
  };

  F.info = function () {
    return { st: st, x: Math.round(x), y: Math.round(y), basin: basin ? basin.id : null, ch: ch ? ch.key : null, s: Math.round(s), leg: leg, snag: snagged, rel: released, dwell: +dwell.toFixed(1) };
  };
})();
