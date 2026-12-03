'use strict';
// ゲーム本体：野原の管理・タッチ・突風・ヒントの手・描画ループ
(function () {
  var V = TP.view;
  var cv = document.getElementById('c');
  var ctx = cv.getContext('2d', { alpha: false });

  var G = TP.game = {
    plants: [], fx: [], t: 0, idle: 0, hintT: 0, hintAlpha: 0, everTouched: false,
    firstGust: false, lastGust: -100, gustCool: 0, rainT: 0,
    resScale: 1, slowT: 0, fastT: 0, avgDt: 1 / 60, lastResize: 0,
    W0: 0, H0: 0, built: false, frame: 0
  };

  // ------------------------------------------------------------------
  // 画面サイズ・解像度
  function resize(force) {
    var W = Math.max(320, window.innerWidth), H = Math.max(240, window.innerHeight);
    var dpr = Math.min(window.devicePixelRatio || 1, 2) * G.resScale;
    var maxPx = 3.9e6;
    if (W * H * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (W * H));
    dpr = Math.max(0.75, dpr);
    if (!force && G.built && W === V.W && H === V.H && Math.abs(dpr - V.dpr) < 0.01) return;
    var oldH = V.H, hadBuilt = G.built;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    V.setup(W, H, dpr);
    if (hadBuilt && Math.abs(oldH - H) > 1) rescaleWorld(H / oldH);
    TP.scene.build();
    TP.grass.build();
    TP.Seeds.build();
    TP.buildGenericSprites();
    for (var i = 0; i < G.plants.length; i++) { G.plants[i].lod = -1; G.plants[i].computeLod(); }
    if (!G.built) { G.built = true; initMeadow(); }
    G.lastResize = G.t;
  }

  function rescaleWorld(k) {
    var P = G.plants;
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      p.X *= k; p.Lb *= k; p.Ls *= k; p.Rf *= k; p.Rb *= k; p.L *= k;
    }
    var S = TP.Seeds.list;
    for (i = 0; i < S.length; i++) { S[i].X *= k; S[i].Y *= k; S[i].size *= k; }
  }

  // ------------------------------------------------------------------
  // 野原をつくる
  function addPlant(o) {
    var p = new TP.Plant(o);
    p.computeLod();
    if (o.state === 'flower') { p.o = 1; p.L = p.Lb; }
    p.budWait = o.budWait !== undefined ? o.budWait : 0.3 + Math.random() * 2.2;
    p.computeStalk(); p.computeHead();
    G.plants.push(p);
    return p;
  }

  function initMeadow() {
    var W = V.W, H = V.H;
    G.plants.length = 0;
    var heroX = W * (0.33 + Math.random() * 0.05);
    G.hero = addPlant({ X: V.XFromSx(heroX, 1.1), z: 1.1, hero: true, state: 'flower', autoT: 24 });
    // 中くらいの距離
    var mids = [];
    var nMid = 8;
    var whiteIdx = 2 + ((Math.random() * 4) | 0);
    var tries = 0;
    while (mids.length < nMid && tries++ < 400) {
      var z = 1.5 + Math.random() * 1.8;
      var x = W * (0.04 + Math.random() * 0.92);
      if (z < 2.6 && Math.abs(x - heroX) < W * 0.13) continue;
      var ok = true;
      for (var j = 0; j < mids.length; j++) if (Math.abs(mids[j].x - x) < W * 0.085 && Math.abs(mids[j].z - z) < 0.8) ok = false;
      if (!ok) continue;
      mids.push({ x: x, z: z });
    }
    for (j = 0; j < mids.length; j++) {
      addPlant({ X: V.XFromSx(mids[j].x, mids[j].z), z: mids[j].z, state: 'flower', white: j === whiteIdx, autoT: 12 + j * 2.6 + Math.random() * 2 });
    }
    // 遠く
    var nFar = 26;
    for (j = 0; j < nFar; j++) {
      z = 3.4 + Math.pow(Math.random(), 0.8) * 5.6;
      x = W * ((j + Math.random()) / nFar);
      addPlant({ X: V.XFromSx(x, z), z: z, state: 'flower', autoT: 14 + Math.random() * 22 });
    }
  }

  // ------------------------------------------------------------------
  // できごと（植物から呼ばれる）
  G.onPlantEvent = function (p, ev) {
    var x = p.head.ok ? p.head.x : V.sx(p.X, p.z);
    var near = p.z < 2.2;
    if (ev === 'tuft') {
      if (p.lod >= 1) G.fx.push({ k: 'tuft', x: p.head.x, y: p.head.y - p.Rb / p.z * 0.35, vx: 10, vy: -20, t: 0, life: 3.5, s: p.Rf / p.z * 0.5, white: p.white, rot: 0 });
      if (near) TP.audio.ev('tuft', x);
      return;
    }
    if (ev === 'ball' && p.lod >= 1) G.fx.push({ k: 'bloom', x: p.head.x, y: p.head.y, t: 0, life: 1.2, r: p.Rb / p.z });
    if (ev === 'open' && p.lod >= 1) G.fx.push({ k: 'bloomY', x: p.head.x, y: p.head.y, t: 0, life: 1.0, r: p.Rf / p.z, white: p.white });
    if (near || ev === 'open' || ev === 'ball') {
      if (!near && Math.random() < 0.6) return;
      TP.audio.ev(ev, x);
    }
  };

  var _sp = [0, 0, 0];
  G.releaseSeed = function (p, wx, wy, sp) {
    var seeds = p.seeds, best = null, bd = -9;
    var ca = Math.cos(p.tipAng), sa = Math.sin(p.tipAng);
    var inv = 1 / (Math.sqrt(wx * wx + wy * wy) + 1e-3);
    var ux = wx * inv, uy = wy * inv;
    for (var k = 0; k < 7; k++) {
      var s = seeds[(Math.random() * seeds.length) | 0];
      if (!s.on) continue;
      // 画面上の向き（上が正）
      var dx = s.x * ca + s.y * sa, dy = s.y * ca - s.x * sa;
      var dd = dx * ux + dy * uy + s.z * 0.3;
      if (dd > bd) { bd = dd; best = s; }
    }
    if (!best) {
      for (k = 0; k < seeds.length; k++) if (seeds[k].on) { best = seeds[k]; break; }
      if (!best) return;
    }
    best.on = false; p.nOn--;
    var S = TP.Seeds;
    var ratio = p.lod === 2 ? 1 : (p.lod === 1 ? 0.55 : 0.35);
    if (S.list.length > 1250 && p.z > 2.5) ratio *= 0.3;
    if (Math.random() > ratio) return;
    p.seedScreenPos(best, _sp);
    var z = p.z;
    var X = V.XFromSx(_sp[0], z), Y = V.C - (_sp[1] - V.horizon) * z;
    var dX = best.x * ca + best.y * sa, dY = best.y * ca - best.x * sa;
    var sp2 = 0.2 + Math.random() * 0.25;
    var wm = Math.sqrt(wx * wx + wy * wy), wk = wm > 260 ? 260 / wm : 1;
    var s2 = S.spawn({
      X: X, Y: Math.max(1, Y), z: z, vx: wx * wk * sp2 + dX * (50 + Math.random() * 80) + (Math.random() - 0.5) * 50, vy: wy * wk * sp2 * 0.6 + dY * (50 + Math.random() * 80) + 30 + (Math.random() - 0.3) * 40,
      size: 0.76 * p.Rb, white: p.white, ang: Math.atan2(dX, dY), from: p.id
    });
    if (s2 && p.z < 3) TP.audio.ev('release', p.head.x, p.z < 1.6 ? 1 : 0.5);
  };

  // 種が地面に落ちた
  function spaceFree(sx, z) {
    var P = G.plants, r = 0.122 * V.H / z;
    for (var i = 0; i < P.length; i++) {
      var q = P[i];
      if (q.dead) continue;
      var qx = V.sx(q.X, q.z), rq = q.Rb / q.z;
      if (Math.abs(q.z - z) / z < 0.28 && Math.abs(qx - sx) < Math.max(r, rq) * 1.5) return false;
    }
    return true;
  }

  G.onSeedLand = function (s, sx, gy) {
    var forced = !!s.planted;
    if (s.z < 7.5) TP.Seeds.addLanded(s, sx, gy);
    if (s.z < 1.0 || s.z > 9.5 || sx < V.W * 0.03 || sx > V.W * 0.97) return;
    var P = G.plants, alive = 0, near = 0, mid = 0;
    for (var i = 0; i < P.length; i++) {
      var q = P[i];
      if (q.state === 'wither') continue;
      alive++;
      if (q.z < 1.45) near++; else if (q.z < 3) mid++;
    }
    var z = s.z, X = s.X, x = sx;
    // 手前に大きな株がひとつもなければ、近くに落ちた種から育てる
    if (!forced && near === 0 && s.z < 1.8 && sx > V.W * 0.1 && sx < V.W * 0.9 && G.t - (G.nearForceT || -99) > 3) {
      z = 1.05 + Math.random() * 0.3; X = V.XFromSx(sx, z); forced = true; G.nearForceT = G.t;
    }
    if (!forced) {
      var prob = alive < 12 ? 0.16 : (alive < 24 ? 0.08 : 0.05);
      if (Math.random() > prob) return;
    }
    if (alive >= (forced ? 52 : 46)) return;
    if (z < 1.45 && near >= (forced ? 4 : 3)) return;
    if (z >= 1.45 && z < 3 && mid >= (forced ? 15 : 12)) return;
    if (!spaceFree(x, z)) {
      if (!forced) return;
      var step = 0.122 * V.H / z * 1.6, okx = null;
      for (var k = 1; k <= 2 && okx === null; k++) {
        if (spaceFree(x + step * k, z) && x + step * k < V.W * 0.95) okx = x + step * k;
        else if (spaceFree(x - step * k, z) && x - step * k > V.W * 0.05) okx = x - step * k;
      }
      if (okx === null) return;
      x = okx; X = V.XFromSx(x, z);
    }
    var gy2 = V.groundY(z);
    var p = addPlant({ X: X, z: z, state: 'sprout', white: s.white, autoT: 26 + Math.random() * 26, budWait: (s.planted ? 0.3 : 0.4) + Math.random() * (s.planted ? 1 : 3) });
    p.grow = 0;
    G.fx.push({ k: 'sprout', x: x, y: gy2, t: 0, life: 1.4, r: 40 * V.k / z });
    TP.audio.ev('sprout', x);
  };

  // ------------------------------------------------------------------
  // 指で綿毛をつかまえる → はなした所に植わる
  function catchNear(q, x, y, rad, max) {
    if (q.caught.length >= max) return 0;
    var L = TP.Seeds.list, n = 0, r2 = rad * rad;
    for (var i = L.length - 1; i >= 0 && q.caught.length < max; i--) {
      var s = L[i];
      if (s.caught || s.t < 0.35 || s.z < 0.6) continue;
      var dx = s.sx - x, dy = s.sy - y;
      if (dx * dx + dy * dy > r2) continue;
      s.caught = true;
      q.caught.push({ s: s, a: Math.random() * 6.28, r: 10 + Math.random() * 18, ox: dx, oy: dy, k: 0 });
      n++;
    }
    if (n) {
      TP.audio.pluck(523.25 * Math.pow(2, (q.caught.length % 5) * 2 / 12), 0.05, TP.audio.panX(x));
    }
    return n;
  }

  function releaseCaught(q) {
    var C = q.caught;
    if (!C.length) return;
    var x = q.x, y = q.y;
    var plant = y > V.horizon + 8;
    for (var i = 0; i < C.length; i++) {
      var c = C[i], s = c.s;
      s.caught = false;
      var px = x + Math.cos(c.a) * c.r * 1.6, py = y - 12 * V.k + Math.sin(c.a) * c.r * 0.5;
      if (plant) {
        // 指の下の地面へふわっと下りる
        var z = TP.clamp(V.C / Math.max(4, py + 14 * V.k - V.horizon), 1.0, 9.0);
        s.z = z; s.X = V.XFromSx(px + (i - C.length / 2) * 26 * V.k, z); s.Y = 22 + i * 8;
        s.planted = true;
      } else {
        s.Y = Math.max(5, V.C - (py - V.horizon) * s.z); s.X = V.XFromSx(px, s.z);
      }
      s.vx = (Math.random() - 0.5) * 20; s.vy = 6; s.t = 0.5; s.ang = 0; s.angV = 0;
      TP.Seeds.list.push(s);
    }
    if (plant) TP.audio.ev('open', x);
    G.fx.push({ k: 'ring', x: x, y: y, t: 0, life: 0.6, r: 24 * V.k });
    q.caught = [];
  }

  // 指のあと（指が風をつくっているのが見えるように）
  function drawTrails(c) {
    for (var id in pointers) {
      var tr = pointers[id].trail;
      if (!tr || tr.length < 3) continue;
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (var i = 1; i < tr.length; i++) {
        var a = 1 - (G.t - tr[i].t) / 0.35;
        var sp = Math.min(1, tr[i].s / 900);
        if (sp < 0.15) continue;
        c.strokeStyle = 'rgba(255,255,255,' + (0.28 * a * sp).toFixed(3) + ')';
        c.lineWidth = (4 + 10 * a) * V.k;
        c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.stroke();
      }
    }
  }

  function drawCaught(c) {
    var d = V.dpr;
    for (var id in pointers) {
      var q = pointers[id];
      if (!q.caught || !q.caught.length) continue;
      c.setTransform(d, 0, 0, d, 0, 0);
      var gr = c.createRadialGradient(q.x, q.y - 14 * V.k, 0, q.x, q.y - 14 * V.k, 60 * V.k);
      gr.addColorStop(0, 'rgba(255,255,240,0.35)'); gr.addColorStop(1, 'rgba(255,255,240,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(q.x, q.y - 14 * V.k, 60 * V.k, 0, 6.2832); c.fill();
      for (var i = 0; i < q.caught.length; i++) {
        var cc = q.caught[i], s = cc.s;
        cc.k = Math.min(1, cc.k + 0.08);
        var tx = q.x + Math.cos(cc.a + G.t * 0.8) * cc.r * 1.6, ty = q.y - 12 * V.k + Math.sin(cc.a + G.t * 0.8) * cc.r * 0.5;
        var px = TP.lerp(q.x + cc.ox, tx, TP.smooth(cc.k)), py = TP.lerp(q.y + cc.oy, ty, TP.smooth(cc.k));
        var oz = s.z;
        s.z = TP.clamp(s.z, 1.0, 1.7);
        s.sx = px; s.sy = py; s.ang = Math.sin(G.t * 2 + cc.a) * 0.25;
        TP.Seeds.drawOne(c, s, 1);
        s.z = oz;
      }
    }
    c.setTransform(d, 0, 0, d, 0, 0); c.globalAlpha = 1;
  }

  // ------------------------------------------------------------------
  // 突風
  function startGust(dir, strength) {
    TP.wind.startGust(dir, strength || 200, 3.4);
    G.lastGust = G.t;
    G.gustSpawn = 3.2;
    G.gustDir = dir;
    TP.audio.ev('gust', dir > 0 ? 0 : V.W);
  }

  function spawnIncoming(n, dir) {
    var S = TP.Seeds;
    var whites = 0, total = 0;
    for (var i = 0; i < G.plants.length; i++) { total++; if (G.plants[i].white) whites++; }
    for (i = 0; i < n; i++) {
      var z = Math.random() < 0.4 ? 0.55 + Math.random() * 0.65 : 1.2 + Math.pow(Math.random(), 1.3) * 5.5;
      var sx = dir > 0 ? -30 : V.W + 30;
      var sy = V.H * (0.04 + Math.random() * (z < 1.2 ? 0.8 : 0.62));
      var Y = V.C - (sy - V.horizon) * z;
      if (Y < 20) Y = 20 + Math.random() * 60;
      S.spawn({ X: V.XFromSx(sx, z), Y: Y, z: z, vx: dir * 160, vy: 10, size: 0.76 * 0.122 * V.H * (0.9 + Math.random() * 0.2), white: Math.random() < whites / Math.max(1, total), ang: dir * 0.4 });
    }
  }

  // 野原の外から種がふわふわ飛んでくる
  function spawnRain(n) {
    var S = TP.Seeds;
    for (var i = 0; i < n; i++) {
      var z = 1.0 + Math.random() * 3.5;
      var sx = -20 - Math.random() * 80;
      var sy = V.H * (0.08 + Math.random() * 0.4);
      var Y = Math.max(60, V.C - (sy - V.horizon) * z);
      var s = S.spawn({ X: V.XFromSx(sx, z), Y: Y, z: z, vx: 60 + Math.random() * 40, vy: 0, size: 0.76 * 0.122 * V.H * (0.9 + Math.random() * 0.2), white: Math.random() < 0.15, ang: 0.3 });
      if (s) s.dz = -0.05;
    }
  }

  // ------------------------------------------------------------------
  // タッチ
  var pointers = {};

  function pickPlant(x, y) {
    var best = null, bs = 1e9;
    var P = G.plants;
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (!p.head.ok || p.dead || p.state === 'wither') continue;
      var h = p.head;
      var rr = Math.max(44 * V.k, h.r * 1.25);
      var dx = x - h.x, dy = y - h.y;
      var d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) continue;
      var score = Math.sqrt(d2) / rr + p.z * 0.08;
      if (score < bs) { bs = score; best = p; }
    }
    return best;
  }

  function onDown(e) {
    e.preventDefault();
    TP.audio.unlock();
    var x = e.clientX, y = e.clientY;
    var q0 = pointers[e.pointerId] = { x: x, y: y, t: performance.now(), sx: x, sy: y, st: performance.now(), len: 0, vx: 0, vy: 0, caught: [], spd: 0 };
    G.idle = 0; G.everTouched = true;
    if (TP.butterflies.poke(x, y)) TP.audio.ev('butterfly', x);
    var p = pickPlant(x, y);
    if (p) {
      if (p.state === 'bud' && p.st > 0.3) { p.startOpen(G); return; }
      if (p.state === 'flower' || (p.state === 'opening' && p.o > 0.6)) {
        if (p.state === 'opening') p.setState('flower');
        p.startClose(G);
        G.fx.push({ k: 'ring', x: p.head.x, y: p.head.y, t: 0, life: 0.7, r: p.head.r });
        return;
      }
      if (p.state === 'ball') {
        // さわるとぽろぽろはなれる
        var n = Math.max(6, Math.round(p.nOn * 0.12));
        var dx = p.head.x - x, dy = p.head.y - y, d = Math.sqrt(dx * dx + dy * dy) + 1;
        for (var i = 0; i < n && p.nOn > 0; i++) G.releaseSeed(p, dx / d * 120 + (Math.random() - 0.5) * 120, -dy / d * 120 + 60, 120);
        p.swayV += (dx > 0 ? 1 : -1) * 1.2;
        TP.wind.addTap(x, y, 160);
        return;
      }
      p.swayV += 1.5;
      return;
    }
    if (catchNear(q0, x, y, 64 * V.k, 6)) return;
    TP.wind.addTap(x, y, 240);
    G.fx.push({ k: 'ring', x: x, y: y, t: 0, life: 0.6, r: 30 * V.k });
    TP.audio.ev('tap', x);
  }

  function onMove(e) {
    var q = pointers[e.pointerId];
    if (!q) return;
    e.preventDefault();
    var now = performance.now();
    var x = e.clientX, y = e.clientY;
    var dt = Math.max(8, now - q.t) / 1000;
    var dx = x - q.x, dy = y - q.y;
    var vx = dx / dt, vy = dy / dt;
    q.vx = q.vx * 0.4 + vx * 0.6; q.vy = q.vy * 0.4 + vy * 0.6;
    var dist = Math.sqrt(dx * dx + dy * dy);
    q.len += dist;
    q.spd = Math.sqrt(q.vx * q.vx + q.vy * q.vy);
    G.idle = 0;
    if (q.spd < 320) catchNear(q, x, y, 50 * V.k, 6);
    if (dist > 2) {
      var steps = Math.min(6, Math.ceil(dist / (26 * V.k)));
      for (var i = 1; i <= steps; i++) TP.wind.addStroke(q.x + dx * i / steps, q.y + dy * i / steps, q.vx, q.vy);
    }
    q.x = x; q.y = y; q.t = now;
    // 大きく速くなでると突風
    var el = (now - q.st) / 1000;
    var span = Math.abs(x - q.sx);
    if (span > V.W * 0.42 && el < 0.9 && G.gustCool <= 0) {
      startGust(x > q.sx ? 1 : -1, 230);
      G.gustCool = 7;
      q.sx = x; q.st = now;
    }
    if (el > 0.9) { q.sx = x; q.sy = y; q.st = now; }
  }

  function onUp(e) {
    if (e.type === 'pointerup') TP.audio.unlock();
    var q = pointers[e.pointerId];
    if (q) releaseCaught(q);
    delete pointers[e.pointerId];
  }

  cv.addEventListener('pointerdown', onDown, { passive: false });
  cv.addEventListener('pointermove', onMove, { passive: false });
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', onUp);
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', function () { TP.audio.unlock(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('resize', function () { resize(false); });
  document.addEventListener('visibilitychange', function () {
    if (!TP.audio.ctx) return;
    if (document.hidden) TP.audio.ctx.suspend(); else TP.audio.ctx.resume();
  });

  // ------------------------------------------------------------------
  // 更新
  function update(dt) {
    G.t += dt; G.idle += dt; G.frame++;
    if (G.gustCool > 0) G.gustCool -= dt;
    TP.wind.update(dt);
    TP.scene.update(dt);
    var P = G.plants;
    var balls = 0, flowers = 0;
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      p.update(dt, G);
      p.computeStalk();
      p.computeHead();
      if (p.state === 'ball') balls++;
      if (p.state === 'flower') flowers++;
    }
    for (i = P.length - 1; i >= 0; i--) if (P[i].dead) { P[i].dispose(); P.splice(i, 1); }
    G.balls = balls; G.flowers = flowers;
    // はじめての大きな風（60秒以内に一面の綿毛）
    var pending = 0;
    for (i = 0; i < P.length; i++) { var ps = P[i].state; if (ps === 'flower' || ps === 'opening' || ps === 'closing' || ps === 'lying' || ps === 'rising' || ps === 'unfurl') pending++; }
    if (!G.firstGust && ((G.t > 24 && balls >= 6 && pending <= Math.max(2, balls * 0.12)) || G.t > 45)) {
      G.firstGust = true;
      startGust(1, 220);
    }
    // ときどき自然の風
    if (G.firstGust && G.t - G.lastGust > 55 && balls >= 5 && G.idle > 10) startGust(Math.random() < 0.8 ? 1 : -1, 170);
    if (G.gustSpawn > 0) {
      G.gustSpawn -= dt;
      var rate = 80;
      G.gustAcc = (G.gustAcc || 0) + rate * dt;
      var n = Math.floor(G.gustAcc); G.gustAcc -= n;
      if (n > 0) spawnIncoming(n, G.gustDir);
    }
    // 野原がさびしくなったら、遠くから種が飛んでくる
    G.rainT -= dt;
    var alive = 0;
    for (i = 0; i < P.length; i++) if (P[i].state !== 'wither') alive++;
    if (alive < 6 && G.rainT < 0) {
      G.rainT = 7;
      spawnRain(28);
    }
    // それでも野原がからっぽなら、地面に残っていた種から芽が出る
    if (alive < 3) { G.emptyT = (G.emptyT || 0) + dt; } else G.emptyT = 0;
    if (G.emptyT > 9) {
      G.emptyT = 0;
      for (var e = 0; e < 4; e++) {
        var ez = 1.15 + Math.random() * 2.5, ex = V.W * (0.12 + 0.76 * Math.random());
        if (!spaceFree(ex, ez)) continue;
        var np = addPlant({ X: V.XFromSx(ex, ez), z: ez, state: 'sprout', white: Math.random() < 0.15, autoT: 26 + Math.random() * 20, budWait: 0.5 + e * 0.8 });
        np.grow = 0;
        G.fx.push({ k: 'sprout', x: ex, y: V.groundY(ez), t: 0, life: 1.4, r: 40 * V.k / ez });
      }
    }
    for (var pid in pointers) {
      var pq = pointers[pid];
      pq.spd *= 0.9;
      if (pq.spd < 200 && pq.caught.length < 6) catchNear(pq, pq.x, pq.y, 46 * V.k, 6);
    }
    TP.Seeds.update(dt, G);
    TP.grass.update(dt);
    TP.butterflies.update(dt, P);
    TP.audio.update(dt);
    // 演出
    var F = G.fx, m = 0;
    for (i = 0; i < F.length; i++) {
      var f = F[i];
      f.t += dt;
      if (f.k === 'streak') { f.x += f.dir * f.sp * dt; }
      if (f.k === 'tuft') {
        f.vy += 260 * dt; f.vx += (TP.wind.base * 1.2 - f.vx) * dt; f.vy *= (1 - 1.2 * dt);
        f.x += f.vx * dt; f.y += f.vy * dt; f.rot += dt * 2;
      }
      if (f.t < f.life) F[m++] = f;
    }
    F.length = m;
    // 突風の通り道に見える風のすじ
    var gg = TP.wind.gust;
    if (gg && gg.env > 0.3 && Math.random() < dt * 9 * gg.env) {
      var gx = gg.front - gg.dir * (80 + Math.random() * 500) * V.k;
      if (gx > -100 && gx < V.W + 100) G.fx.push({ k: 'streak', x: gx, y: V.H * (0.08 + Math.random() * 0.75), t: 0, life: 1.1, dir: gg.dir, len: (160 + Math.random() * 220) * V.k, amp: (6 + Math.random() * 14) * V.k, sp: 700 * V.k });
    }
    for (var pid2 in pointers) {
      var qq = pointers[pid2];
      if (!qq.trail) qq.trail = [];
      qq.trail.push({ x: qq.x, y: qq.y, t: G.t, s: qq.spd });
      while (qq.trail.length && G.t - qq.trail[0].t > 0.35) qq.trail.shift();
    }
    // ヒント
    updateHint(dt);
  }

  // ------------------------------------------------------------------
  // ヒントの手（文字のかわり）
  function updateHint(dt) {
    var wait = G.everTouched ? 9 : 3.5;
    var show = G.idle > wait;
    var target = null, mode = 0;
    if (show) {
      var P = G.plants, best = 1e9;
      for (var i = 0; i < P.length; i++) {
        var p = P[i];
        if (!p.head.ok || p.z > 2.6) continue;
        var sc = p.z + (p.hero ? -1 : 0);
        if (p.state === 'ball' && p.nOn > p.nSeeds * 0.3) { if (sc - 3 < best) { best = sc - 3; target = p; mode = 2; } }
        else if (p.state === 'flower' || p.state === 'bud') { if (sc < best) { best = sc; target = p; mode = 1; } }
      }
    }
    if (target !== G.hintTarget || mode !== G.hintMode) { G.hintT = 0; }
    G.hintTarget = target; G.hintMode = mode;
    G.hintAlpha += ((target ? 1 : 0) - G.hintAlpha) * Math.min(1, dt * 4);
    G.hintT += dt;
  }

  function drawHand(c, x, y, s, press) {
    c.save();
    c.translate(x, y);
    c.rotate(-0.35);
    c.scale(s * (1 - press * 0.08), s * (1 - press * 0.08));
    c.shadowColor = 'rgba(0,30,0,0.25)'; c.shadowBlur = 10 * s; c.shadowOffsetY = 4 * s;
    c.fillStyle = 'rgba(255,248,240,0.95)';
    c.strokeStyle = 'rgba(150,120,100,0.55)'; c.lineWidth = 2;
    c.beginPath();
    // 人さし指（先端が原点）
    c.moveTo(-9, 6);
    c.lineTo(-9, 48);
    c.bezierCurveTo(-24, 40, -34, 50, -26, 60);
    c.bezierCurveTo(-18, 70, -10, 80, -4, 96);
    c.lineTo(36, 96);
    c.bezierCurveTo(44, 84, 46, 70, 44, 56);
    c.bezierCurveTo(44, 46, 34, 44, 30, 50);
    c.bezierCurveTo(30, 40, 20, 38, 17, 46);
    c.bezierCurveTo(17, 36, 8, 34, 7, 42);
    c.lineTo(7, 6);
    c.bezierCurveTo(7, -5, -9, -5, -9, 6);
    c.closePath();
    c.fill();
    c.shadowColor = 'transparent';
    c.stroke();
    c.restore();
  }

  function drawHint(c) {
    var p = G.hintTarget;
    if (G.hintAlpha < 0.02 || !p) return;
    var h = p.head, t = G.hintT, s = 1.0 * V.k;
    c.globalAlpha = G.hintAlpha;
    if (G.hintMode === 1) {
      var ph = (t % 1.6) / 1.6;
      var press = ph < 0.25 ? TP.smooth(ph / 0.25) : (ph < 0.45 ? 1 - TP.smooth((ph - 0.25) / 0.2) : 0);
      var x = h.x + 4, y = h.y + 6 - (1 - press) * 22 * s;
      if (ph > 0.2 && ph < 0.8) {
        var rp = (ph - 0.2) / 0.6;
        c.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - rp)).toFixed(3) + ')';
        c.lineWidth = 3 * s;
        c.beginPath(); c.arc(h.x, h.y, (16 + 50 * rp) * s, 0, 6.2832); c.stroke();
      }
      drawHand(c, x, y, s, press);
    } else if (G.hintMode === 2) {
      ph = (t % 2.0) / 2.0;
      var R = Math.max(40 * s, h.r);
      var u = TP.easeInOut(TP.clamp(ph / 0.7, 0, 1));
      x = h.x - R * 1.6 + u * R * 3.2; y = h.y + R * 0.2 - Math.sin(u * Math.PI) * R * 0.35;
      var a = ph < 0.7 ? 1 : 1 - (ph - 0.7) / 0.3;
      c.globalAlpha = G.hintAlpha * a;
      // なでる線
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 6 * s; c.lineCap = 'round';
      c.beginPath();
      for (var i = 0; i <= 12; i++) {
        var uu = u * i / 12;
        var xx = h.x - R * 1.6 + uu * R * 3.2, yy = h.y + R * 0.2 - Math.sin(uu * Math.PI) * R * 0.35;
        if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
      }
      c.stroke();
      drawHand(c, x, y, s, 0.3);
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------------
  // 演出の描画
  function drawFx(c) {
    var F = G.fx;
    for (var i = 0; i < F.length; i++) {
      var f = F[i], k = f.t / f.life;
      if (f.k === 'ring') {
        c.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - k)).toFixed(3) + ')';
        c.lineWidth = 3 * V.k * (1 - k) + 0.5;
        c.beginPath(); c.arc(f.x, f.y, f.r * (0.6 + k * 0.9), 0, 6.2832); c.stroke();
      } else if (f.k === 'sprout') {
        var a = Math.sin(k * Math.PI);
        c.fillStyle = 'rgba(255,255,220,' + (0.5 * a).toFixed(3) + ')';
        c.beginPath(); c.ellipse(f.x, f.y, f.r * (0.4 + k), f.r * (0.15 + k * 0.3), 0, 0, 6.2832); c.fill();
        c.strokeStyle = 'rgba(255,255,240,' + (0.8 * a).toFixed(3) + ')';
        c.lineWidth = 1.5;
        for (var j = 0; j < 4; j++) {
          var aa = j * 1.57 + k * 2, rr = f.r * (0.3 + k * 0.8);
          var gx = f.x + Math.cos(aa) * rr, gy = f.y - Math.abs(Math.sin(aa)) * rr * 0.6 - k * f.r * 0.5;
          var gs = f.r * 0.12 * a + 1;
          c.beginPath(); c.moveTo(gx - gs, gy); c.lineTo(gx + gs, gy); c.moveTo(gx, gy - gs); c.lineTo(gx, gy + gs); c.stroke();
        }
      } else if (f.k === 'bloom' || f.k === 'bloomY') {
        a = (1 - k) * (1 - k);
        var col = f.k === 'bloom' ? '255,255,255' : (f.white ? '255,255,240' : '255,236,120');
        var gr = c.createRadialGradient(f.x, f.y, f.r * 0.3, f.x, f.y, f.r * (1.2 + k * 0.8));
        gr.addColorStop(0, 'rgba(' + col + ',' + (0.35 * a).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + col + ',0)');
        c.fillStyle = gr;
        c.beginPath(); c.arc(f.x, f.y, f.r * (1.2 + k * 0.8), 0, 6.2832); c.fill();
      } else if (f.k === 'streak') {
        a = Math.sin(k * Math.PI) * 0.35;
        c.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        c.lineWidth = 2.2 * V.k; c.lineCap = 'round';
        c.beginPath();
        for (j = 0; j <= 10; j++) {
          var u = j / 10;
          var xx = f.x - f.dir * u * f.len, yy = f.y + Math.sin(u * 5 + f.t * 6) * f.amp * Math.sin(u * Math.PI);
          if (j === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
        }
        c.stroke();
      } else if (f.k === 'tuft') {
        // 咲き終わった花びらのかたまりが落ちる
        a = 1 - TP.smooth((k - 0.6) / 0.4);
        c.save(); c.translate(f.x, f.y); c.rotate(Math.sin(f.rot) * 0.6);
        c.globalAlpha = a;
        c.fillStyle = f.white ? 'rgb(214,200,160)' : 'rgb(196,150,60)';
        for (j = 0; j < 7; j++) {
          var an = -1.2 + j * 0.4;
          c.beginPath();
          c.ellipse(Math.sin(an) * f.s * 0.3, -Math.cos(an) * f.s * 0.3, f.s * 0.12, f.s * 0.42, an, 0, 6.2832);
          c.fill();
        }
        c.fillStyle = 'rgb(120,120,60)';
        c.beginPath(); c.ellipse(0, f.s * 0.05, f.s * 0.2, f.s * 0.14, 0, 0, 6.2832); c.fill();
        c.restore(); c.globalAlpha = 1;
      }
    }
  }

  // ------------------------------------------------------------------
  // 描画
  function render() {
    var d = V.dpr;
    TP.scene.drawBack(ctx);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    var P = G.plants;
    // スプライトの描きなおし（近いものを優先、1フレームに数個まで）
    P.sort(function (a, b) { return b.z - a.z; });
    var budget = 3;
    for (var i = P.length - 1; i >= 0; i--) {
      var r = P[i].refreshSprite(false);
      if (r === 'defer' && budget > 0) { P[i].renderSprite(P[i].sprKeyNow()); budget--; }
    }
    // 地面に落ちた種
    TP.Seeds.drawLanded(ctx);
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1;
    // 奥から順に：株と飛んでいる種をまぜて描く
    var S = TP.Seeds;
    S.sort();
    var si = 0, SL = S.list;
    var glow = TP.scene.glow;
    for (i = 0; i < P.length; i++) {
      var p = P[i];
      if (si < SL.length && SL[si].z > p.z) {
        si = S.drawRange(ctx, 99, p.z, si);
        ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1;
      }
      p.drawBack(ctx);
      p.drawStalk(ctx);
      p.drawFront(ctx);
      p.drawHead(ctx, glow);
    }
    si = S.drawRange(ctx, 99, 0.82, si);
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1;
    TP.butterflies.draw(ctx);
    TP.grass.draw(ctx);
    // カメラのすぐ前を横切る種（ぼけている）
    si = S.drawRange(ctx, 99, 0, si);
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1;
    drawFx(ctx);
    drawTrails(ctx);
    drawCaught(ctx);
    TP.scene.drawOverlay(ctx);
    drawHint(ctx);
  }

  // ------------------------------------------------------------------
  // ループと解像度の自動調整
  var last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    var now = ts / 1000;
    var dt = last ? now - last : 1 / 60;
    last = now;
    if (dt > 0.25) dt = 1 / 60; // 復帰直後
    G.avgDt = G.avgDt * 0.94 + dt * 0.06;
    var sdt = Math.min(dt, 1 / 24);
    update(sdt);
    render();
    adapt(dt);
  }

  function adapt(dt) {
    if (G.t - G.lastResize < 3) return;
    if (G.avgDt > 1 / 44) { G.slowT += dt; G.fastT = 0; }
    else if (G.avgDt < 1 / 57) { G.fastT += dt; G.slowT = 0; }
    else { G.slowT = 0; G.fastT = 0; }
    if (G.slowT > 2.5 && G.resScale > 0.55) {
      G.resScale = Math.max(0.55, G.resScale - 0.15);
      G.slowT = 0; G.lowered = (G.lowered || 0) + 1;
      resize(true);
    } else if (G.fastT > 25 && G.resScale < 1 && (G.lowered || 0) < 3) {
      G.resScale = Math.min(1, G.resScale + 0.15);
      G.fastT = 0;
      resize(true);
    }
  }

  resize(true);
  requestAnimationFrame(loop);

  // テスト用
  G._update = update; G._render = render;
})();
