/* 火山の噴火 — 進み方（しずか → ゆれ・噴煙 → 噴火 → 夜 → 朝・新しい土地）と、なぞった所の亀裂 */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U, T = VO.terrain;
  var G = VO.game = {
    state: 'load', t: 0, time: 0, energy: 0, play: 0, clock: 0, clockTo: 0, clockRate: 0,
    cycle: 0, te: -1, idle: 0, shakeAmp: 0, shakeT: 0, shakeX: 0, shakeY: 0,
    cracks: [], intensity: 0, quakeT: 4, birds: [], hint: 0, flash: 0, plumeBoost: 0
  };
  var LV = VO.lava, SM = VO.smoke;
  var PP = {};
  var wind = { x: 9, z: 2 };
  var steamAcc = 0, fumeAcc = 0, ventAcc = 0, bombAcc = 0, crackSteamAcc = 0;

  /* 時刻のめやす（秒）：噴火のはじまり te からの経過 */
  var TL = {
    duskStart: 7, duskLen: 20, nightLen: 14,      /* 昼→夕方→夜 */
    effEnd: 66, effFade: 18,                      /* 溶岩の湧き出し */
    dawnStart: 104, dawnLen: 16, dayLen: 14       /* 夜→朝→昼 */
  };
  G.TL = TL;

  G.start = function () {
    G.state = 'quiet'; G.t = 0; G.energy = 0; G.play = 0; G.te = -1; G.clock = 0;
    G.quakeT = 5;
  };

  /* ---------- 亀裂（なぞった線にそって割れ目がのびる） ---------- */
  function onMountain(px, py) {
    var p = VO.pick.at(px, py);
    if (!p || p.type !== 1) return null;
    var r = Math.sqrt(p.x * p.x + p.z * p.z);
    if (r > 4700 || p.y < 20) return null;
    return p;
  }
  function worldPt(x, z) { return [x, T.h(x, z) + 0.6, z, Math.random() < 0.3 ? 1 : 0]; }
  function steamAt(x, y, z, Z, k) {
    var sPx = VO.cam.f / Z;
    SM.add(0, x, y + 2, z, U.rand(-2, 2), U.rand(9, 15), U.rand(-2, 2), U.rand(14, 20) / sPx * 0.5 + 8, U.rand(4, 6), 0.34 + 0.08 * k, 1.8);
  }
  /* 新しい割れ目を始める */
  function startCrack(p) {
    var c = { pts: [worldPt(p.x, p.z)], br: [], age: 0, heat: 0, Z: p.Z, x: p.x, y: p.y, z: p.z, fade: 0, len: 0 };
    G.cracks.push(c);
    var tot = 0;
    for (var i = 0; i < G.cracks.length; i++) tot += G.cracks[i].pts.length;
    while (tot > 700 && G.cracks.length > 1) { tot -= G.cracks[0].pts.length; G.cracks.shift(); }
    return c;
  }
  /* 割れ目を p までのばす（ぎざぎざに） */
  function extendCrack(c, p, strength) {
    var last = c.pts[c.pts.length - 1];
    var dx = p.x - last[0], dz = p.z - last[2], L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1) return;
    var nx = -dz / L, nz = dx / L, j = L * U.rand(0.1, 0.22) * (Math.random() < 0.5 ? -1 : 1);
    /* 細かくぎざぎざに折れる */
    var tm = U.rand(0.4, 0.6), mx = last[0] + dx * tm + nx * j, mz = last[2] + dz * tm + nz * j;
    var j1 = L * U.rand(-0.12, 0.12), j2 = L * U.rand(-0.12, 0.12);
    c.pts.push(worldPt(last[0] + dx * tm * 0.5 + nx * (j * 0.5 + j1), last[2] + dz * tm * 0.5 + nz * (j * 0.5 + j1)));
    c.pts.push(worldPt(mx, mz));
    c.pts.push(worldPt(mx + (p.x - mx) * 0.5 + nx * (j * 0.5 + j2), mz + (p.z - mz) * 0.5 + nz * (j * 0.5 + j2)));
    c.pts.push(worldPt(p.x, p.z));
    c.len += L; c.Z = p.Z; c.x = p.x; c.y = p.y; c.z = p.z;
    /* ときどき小さな枝分かれ */
    if (Math.random() < 0.35) {
      var ba = Math.atan2(dx, dz) + (Math.random() < 0.5 ? 1 : -1) * U.rand(0.6, 1.3), bl = L * U.rand(0.35, 0.7);
      var bx = mx + Math.sin(ba) * bl, bz = mz + Math.cos(ba) * bl;
      var cx2 = (mx + bx) / 2 + U.rand(-0.15, 0.15) * bl, cz2 = (mz + bz) / 2 + U.rand(-0.15, 0.15) * bl;
      c.br.push([worldPt(mx, mz), worldPt(cx2, cz2), worldPt(bx, bz)]);
    }
    if (Math.random() < 0.6) steamAt(mx, T.h(mx, mz), mz, p.Z, strength);
  }
  G.crackAt = function (px, py) {
    var p = onMountain(px, py); if (!p) return false;
    var c = startCrack(p);
    var ang = Math.atan2(-p.x, -p.z) + U.rand(-0.4, 0.4), Lm = 26 / (VO.cam.f / p.Z);
    extendCrack(c, { x: p.x + Math.sin(ang) * Lm, z: p.z + Math.cos(ang) * Lm, Z: p.Z }, G.energy);
    return c;
  };

  /* なぞる・さわる */
  var lastP = {};
  G.touch = function (id, x, y, kind) {
    G.idle = 0;
    if (G.state === 'load') return;
    var lp = lastP[id];
    if (kind === 'down') { lastP[id] = { x: x, y: y, crack: null }; lp = lastP[id]; }
    if (!lp) return;
    if (kind === 'up') { delete lastP[id]; return; }
    var p = VO.pick.at(x, y);
    var canCrack = G.state === 'quiet' || G.state === 'unrest' || G.state === 'after';
    if (canCrack) {
      var mp = onMountain(x, y);
      if (!mp) { lp.crack = null; lp.x = x; lp.y = y; }
      else if (!lp.crack) {
        lp.crack = kind === 'down' ? G.crackAt(x, y) : startCrack(mp); lp.x = x; lp.y = y;
        if (kind === 'down') addPlay();
      } else {
        var dist = U.dist(x, y, lp.x, lp.y);
        if (dist >= 13) {
          /* 速くなぞっても、間をうめる */
          var n = Math.min(6, Math.ceil(dist / 40));
          for (var i = 1; i <= n; i++) {
            var q = onMountain(lp.x + (x - lp.x) * i / n, lp.y + (y - lp.y) * i / n);
            if (q) extendCrack(lp.crack, q, Math.min(1, G.energy));
          }
          lp.x = x; lp.y = y;
          addPlay();
        }
      }
    } else if (G.state === 'erupt') {
      if (kind === 'down') {
        /* 噴火中にさわると、火のしぶきがふき上がる */
        G.burst(0.6);
        VO.audio.play('whoosh');
      }
    }
    if (kind === 'down' && p && p.type === 2) VO.audio.play('wave');
  };
  function addPlay() {
    G.play += 0.018;
    if (G.state === 'after' && G.t > 6) { G.state = 'quiet'; G.newCycle(); }
    VO.audio.play('crack', G.energy);
    if (Math.random() < 0.35) VO.audio.play('hiss');
    G.shake(0.5 + G.energy * 1.0, 0.3);
  }

  G.burst = function (k) {
    G.plumeBoost = Math.min(1.5, G.plumeBoost + k);
    for (var i = 0; i < 40 * k; i++) emitBomb(1.15);
  };

  function emitBomb(power) {
    var a = Math.random() * U.TAU, sp = U.rand(4, 26) * power, up = U.rand(80, 150) * power;
    var ox = U.rand(-60, 60), oz = U.rand(-60, 60);
    SM.bomb(ox, T.RIM_H + 5, oz, Math.cos(a) * sp + wind.x * 0.2, up, Math.sin(a) * sp, U.rand(0.7, 1.4));
  }

  G.shake = function (amp, dur) {
    if (amp > G.shakeAmp) G.shakeAmp = amp;
    G.shakeT = Math.max(G.shakeT, dur);
  };

  G.newCycle = function () {
    G.cycle++;
    G.t = 0; G.te = -1; G.play = 0.3; G.energy = 0.3;
    G.quakeT = 2.5;
  };

  /* ---------- 時間の進み ---------- */
  G.update = function (dt) {
    G.time += dt; G.t += dt; G.idle += dt;
    var t = G.t, st = G.state;
    /* ゆれ */
    if (G.shakeT > 0) { G.shakeT -= dt; } else G.shakeAmp *= Math.exp(-dt * 4);
    var sa = G.shakeAmp * (G.shakeT > 0 ? 1 : 0.4);
    G.shakeX = sa * (U.vn(G.time * 22, 3.3) - 0.5) * 2;
    G.shakeY = sa * (U.vn(G.time * 19 + 40, 7.7) - 0.5) * 2;
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 0.8);

    if (st === 'quiet' || st === 'unrest') {
      G.energy = Math.min(1.2, t / 48 + G.play);
      if (st === 'quiet' && (G.energy >= 0.3 && t > 8)) { G.state = 'unrest'; G.quakeT = 0.5; flyBirds(); }
      if (G.state === 'unrest') {
        G.quakeT -= dt;
        if (G.quakeT <= 0) {
          G.quakeT = U.rand(3.5, 6) * (1.2 - G.energy * 0.6);
          var amp = 1.2 + G.energy * 2.6;
          G.shake(amp, 0.8 + G.energy * 0.9);
          VO.audio.play('rumble', G.energy);
          if (Math.random() < 0.5) for (var c = 0; c < 2; c++) puffCrater(0, 0.6 + G.energy);
        }
        if (G.energy >= 1 && t > 18) erupt();
      }
      /* 火口からの湯気（だんだん増える） */
      ventAcc += dt * (0.6 + G.energy * 5);
      while (ventAcc > 1) { ventAcc -= 1; puffCrater(0, 0.3 + G.energy); }
      /* 亀裂の湯気 */
      var cpts = 0;
      for (var ci = 0; ci < G.cracks.length; ci++) cpts += G.cracks[ci].pts.length;
      crackSteamAcc += dt * Math.min(14, cpts * (0.012 + G.energy * 0.03));
      while (crackSteamAcc > 1 && G.cracks.length) {
        crackSteamAcc -= 1;
        var ck = G.cracks[(Math.random() * G.cracks.length) | 0];
        if (ck.fade > 0.5) continue;
        var cp = ck.pts[(Math.random() * ck.pts.length) | 0];
        var s = VO.cam.f / ck.Z;
        SM.add(0, cp[0], cp[1] + 2, cp[2], U.rand(-2, 2), U.rand(8, 14), U.rand(-2, 2), 12 / s * 0.5 + 7, U.rand(4, 6), 0.3, 1.8);
      }
    } else if (st === 'erupt') {
      var te = t;
      /* 噴火の強さ：はじめ強く、波をうちながら、だんだん弱く */
      var base = te < 3 ? 1 : (te < TL.effEnd ? 0.75 + 0.25 * Math.sin(te * 0.9) * Math.sin(te * 0.37) : Math.max(0.05, 0.75 * (1 - (te - TL.effEnd) / TL.effFade)));
      G.plumeBoost = Math.max(0, G.plumeBoost - dt * 0.35);
      G.intensity = Math.min(1.4, base + G.plumeBoost);
      /* 溶岩 */
      LV.vent.rate = te < TL.effEnd ? 500 : Math.max(0, 500 * (1 - (te - TL.effEnd) / TL.effFade));
      /* 湧き出しが止まったら、表面から早めに冷えて黒くなる（時間を縮めて見せる） */
      LV.params.coolMul = te < TL.effEnd + 4 ? 1 : 1 + Math.min(9, (te - TL.effEnd - 4) * 0.35);
      /* 噴煙 */
      /* 噴煙（灰）。おさまったあとは、白い湯気がうすく立つだけ */
      var ashOn = te < TL.effEnd + TL.effFade;
      ventAcc += dt * (ashOn ? 3 + 15 * G.intensity : 0.8);
      while (ventAcc > 1) { ventAcc -= 1; puffCrater(ashOn ? 1 : 0, ashOn ? G.intensity : 0.3); }
      /* 残った灰の煙は、空にとけるように消えていく */
      if (!ashOn) for (var ai = 0; ai < SM.puffs.length; ai++) if (SM.puffs[ai].kind === 1) SM.puffs[ai].age += dt * 0.8;
      /* 火のしぶき */
      bombAcc += dt * 34 * Math.max(0, G.intensity - 0.15) * (te < TL.effEnd + 6 ? 1 : 0);
      while (bombAcc > 1) { bombAcc -= 1; emitBomb(0.6 + G.intensity * 0.5); }
      /* 時々ゆれる */
      G.quakeT -= dt;
      if (G.quakeT <= 0 && te < TL.effEnd) { G.quakeT = U.rand(4, 8); G.shake(1.2 + Math.random(), 0.7); G.burst(0.25); VO.audio.play('boom', 0.4); }
      /* 時刻 */
      if (te > TL.duskStart && G.clock < 2) G.clock = Math.min(2, G.clock + dt / (G.clock < 1 ? TL.duskLen : TL.nightLen));
      if (te > TL.dawnStart && G.clock >= 2 && G.clock < 4) {
        G.clock = Math.min(4, G.clock + dt / (G.clock < 3 ? TL.dawnLen : TL.dayLen));
        if (G.clock >= 4) { G.clock = 0; G.state = 'after'; G.t = 0; birdsReturn(); VO.audio.play('morning'); }
      }
      if (te > TL.dawnStart - 6 && !G.dawnSaid) { G.dawnSaid = true; }
    } else if (st === 'after') {
      ventAcc += dt * 0.5;
      while (ventAcc > 1) { ventAcc -= 1; puffCrater(0, 0.25); }
      LV.vent.rate = 0;
      /* 長く何もしなければ、ふたたび静かな火山から */
      if (t > 40 && G.idle > 25) { G.state = 'quiet'; G.newCycle(); }
    }
    /* 海に入った溶岩の湯気・冷えていく岩からの湯気 */
    seaSteam(dt);
    rockSteam(dt);
    /* 亀裂 */
    for (var i = 0; i < G.cracks.length; i++) {
      var cr = G.cracks[i]; cr.age += dt;
      cr.heat = U.approach(cr.heat, st === 'unrest' ? G.energy * 0.5 : st === 'erupt' && G.t < 6 ? 0.5 : 0, 0.5, dt);
    }
    if ((st === 'after' && G.t > 4) || (st === 'erupt' && G.t > 5)) {
      /* 新しい周回まで亀裂はゆっくり消える */
      for (var k = G.cracks.length - 1; k >= 0; k--) { G.cracks[k].fade += dt * (st === 'erupt' ? 0.09 : 0.05); if (G.cracks[k].fade >= 1) G.cracks.splice(k, 1); }
    }
    /* 溶岩の計算（時間を分けて） */
    if (LV.bbox()) LV.advance(dt);
    SM.update(dt, wind);
    updateBirds(dt);
    /* 合図：しばらくさわらないと、なぞる場所を示す */
    var wantHint = (st === 'quiet' || st === 'unrest' || (st === 'after' && G.t > 12)) && G.idle > 5;
    G.hint = U.approach(G.hint, wantHint ? 1 : 0, 2, dt);
  };

  function erupt() {
    G.state = 'erupt'; G.t = 0; G.te = 0; G.dawnSaid = false;
    G.flash = 0.6; G.plumeBoost = 0.6;
    G.shake(5, 1.6);
    VO.audio.play('erupt');
    /* 火口に溶岩をため、少しずつあふれさせる */
    var notch = T.PATHS[G.cycle % 2 === 0 ? 0 : 1];
    LV.fillCrater(T.RIM_H - (notch.notchDepth) - 2);
    LV.vent.x = Math.sin(notch.notch) * 60; LV.vent.z = -Math.cos(notch.notch) * 60;
    LV.vent.rate = 500; LV.params.coolMul = 1;
    for (var i = 0; i < 60; i++) emitBomb(1.2);
    for (var j = 0; j < 10; j++) puffCrater(1, 1.3);
  }
  G.erupt = erupt;

  /* 火口の煙：kind 0 湯気、1 噴煙 */
  function puffCrater(kind, k) {
    var a = Math.random() * U.TAU, rr = Math.random() * 90;
    var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (kind === 0) {
      SM.add(0, x, T.RIM_H - 10, z, U.rand(-2, 2), U.rand(14, 22) * (0.6 + k * 0.6), 0, U.rand(30, 55) * (0.6 + k * 0.5), U.rand(7, 11), 0.2 + 0.28 * Math.min(1, k), 1.6);
    } else {
      var vy = U.rand(90, 150) * (0.55 + 0.45 * k);
      SM.add(1, x * 0.4, T.RIM_H + 10, z * 0.4, U.rand(-8, 8), vy, U.rand(-8, 8), U.rand(40, 70), U.rand(16, 22), 0.95, 1.0);
    }
  }

  function seaSteam(dt) {
    var so = LV.steamOut, NX = LV.NX;
    if (!so.length) return;
    var tot = 0;
    for (var i = 1; i < so.length; i += 2) tot += so[i];
    steamAcc += dt * Math.min(13, 3 + tot * 0.3);
    while (steamAcc > 1) {
      steamAcc -= 1;
      /* 多く冷えている所ほど選ばれやすい */
      var pick = Math.random() * tot, k = so[0];
      for (var m = 1; m < so.length; m += 2) { pick -= so[m]; if (pick <= 0) { k = so[m - 1]; break; } }
      var ci = k % NX, cj = (k / NX) | 0;
      var x = LV.X0 + ci * LV.D + U.rand(-9, 9), z = LV.Z0 + cj * LV.D + U.rand(-9, 9);
      /* 海に入った所から、大きくまとまってわき上がる */
      SM.add(0, x, 4, z, U.rand(-4, 4), U.rand(24, 36), U.rand(-3, 3), U.rand(28, 44), U.rand(7, 10), 0.62, 1.6);
    }
  }

  var rockAcc = 0;
  function rockSteam(dt) {
    var bb = LV.rockBox; if (!bb) return;
    var warm = G.state === 'after' ? 2.2 : (G.state === 'erupt' && G.t > G.TL.effEnd ? 3 : 0.6);
    rockAcc += dt * warm * 0.7 * (1 - 0.5 * (G.dayLight || 0));
    var tries = 0;
    while (rockAcc > 1 && tries < 30) {
      tries++;
      var i = bb.i0 + ((Math.random() * (bb.i1 - bb.i0 + 1)) | 0), j = bb.j0 + ((Math.random() * (bb.j1 - bb.j0 + 1)) | 0);
      var k = j * LV.NX + i;
      if (LV.ROCKT[k] < 0.04 && LV.H[k] < 0.5) continue;
      if (LV.R[k] + LV.H[k] < 1) continue;
      rockAcc -= 1;
      var x = LV.X0 + i * LV.D, z = LV.Z0 + j * LV.D, y = LV.B[k] + LV.R[k] + LV.H[k];
      var sea = LV.B[k] < 0;
      SM.add(0, x, y + 3, z, U.rand(-2, 2), U.rand(10, 16), 0, U.rand(18, 30) * (sea ? 1.3 : 1), U.rand(5, 8), (sea ? 0.32 : 0.2) * (1 - 0.5 * (G.dayLight || 0)), 1.6);
    }
    if (tries >= 30) rockAcc = 0;
  }

  /* ---------- 鳥（ゆれると林から飛び立ち、朝にもどる） ---------- */
  function flyBirds() {
    var W = VO.cam.W, H = VO.cam.H;
    for (var i = 0; i < 11; i++) {
      G.birds.push({ x: W * (0.55 + Math.random() * 0.2), y: H * (0.72 + Math.random() * 0.05), vx: -U.rand(50, 80), vy: -U.rand(25, 45), ph: Math.random() * 6, s: U.rand(3.5, 5.5), t: -i * 0.12 });
    }
  }
  function birdsReturn() {
    var W = VO.cam.W, H = VO.cam.H;
    for (var i = 0; i < 9; i++) {
      G.birds.push({ x: -40 - i * 18 - Math.random() * 20, y: H * (0.3 + Math.random() * 0.08), vx: U.rand(55, 70), vy: U.rand(4, 12), ph: Math.random() * 6, s: U.rand(3.5, 5), t: 0, ret: 1 });
    }
  }
  function updateBirds(dt) {
    var B = G.birds;
    for (var i = B.length - 1; i >= 0; i--) {
      var b = B[i]; b.t += dt; if (b.t < 0) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.ph += dt * 11;
      if (!b.ret) b.vy *= Math.exp(-dt * 0.4);
      else if (b.x > VO.cam.W * 0.45) b.vy = U.approach(b.vy, 18, 1, dt);
      if (b.x < -60 || b.x > VO.cam.W + 60 || b.y < -60 || b.y > VO.cam.H * 0.9) B.splice(i, 1);
    }
  }
  G.drawBirds = function (ctx, dark) {
    var B = G.birds; if (!B.length) return;
    ctx.strokeStyle = dark > 0.5 ? 'rgba(10,12,20,0.8)' : 'rgba(30,32,38,0.85)';
    ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath();
    for (var i = 0; i < B.length; i++) {
      var b = B[i]; if (b.t < 0) continue;
      var f = Math.sin(b.ph) * 0.8, s = b.s;
      ctx.moveTo(b.x - s, b.y - f * s * 0.7);
      ctx.quadraticCurveTo(b.x - s * 0.4, b.y - s * 0.25 - f * s * 0.2, b.x, b.y);
      ctx.quadraticCurveTo(b.x + s * 0.4, b.y - s * 0.25 - f * s * 0.2, b.x + s, b.y - f * s * 0.7);
    }
    ctx.stroke();
  };

  /* ---------- 亀裂を描く ---------- */
  G.drawCracks = function (ctx, env) {
    var C = G.cracks; if (!C.length) return;
    var cam = VO.cam, i, j, c, p;
    var lit = env.dayLight;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var pass = 0; pass < 5; pass++) {
      if (pass <= 1 && lit < 0.2) continue;
      if (pass === 3) { drawWide(ctx, C, cam); continue; }
      for (i = 0; i < C.length; i++) {
        c = C[i];
        var a = 1 - c.fade;
        if (a <= 0 || c.pts.length < 2) continue;
        if (pass === 4 && c.heat * env.glowK < 0.03) continue;
        var lw = Math.max(1.3, Math.min(3.4, cam.f / c.Z * 3.6));
        ctx.beginPath();
        for (j = 0; j < c.pts.length; j++) {
          p = c.pts[j]; cam.P(p[0], p[1], p[2], PP);
          if (pass === 1) PP.y += lw * 0.6;
          if (j === 0) ctx.moveTo(PP.x, PP.y); else ctx.lineTo(PP.x, PP.y);
        }
        for (var bI = 0; bI < c.br.length; bI++) {
          var br = c.br[bI];
          for (j = 0; j < br.length; j++) { p = br[j]; cam.P(p[0], p[1], p[2], PP); if (pass === 1) PP.y += lw * 0.5; if (j === 0) ctx.moveTo(PP.x, PP.y); else ctx.lineTo(PP.x, PP.y); }
        }
        if (pass === 0) { ctx.strokeStyle = 'rgba(225,215,170,' + (0.2 * a * lit * Math.min(1, c.age * 0.4)).toFixed(3) + ')'; ctx.lineWidth = lw * 4.5; }
        else if (pass === 1) { ctx.strokeStyle = 'rgba(205,190,170,' + (0.4 * a * lit).toFixed(3) + ')'; ctx.lineWidth = lw * 0.9; }
        else if (pass === 2) { ctx.strokeStyle = 'rgba(30,22,18,' + (0.9 * a).toFixed(3) + ')'; ctx.lineWidth = lw * 0.75; }
        else { ctx.strokeStyle = 'rgba(255,' + ((90 + 60 * c.heat) | 0) + ',30,' + (c.heat * env.glowK * a * 0.6).toFixed(3) + ')'; ctx.lineWidth = lw * 0.6; ctx.globalCompositeOperation = 'lighter'; }
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  };

  /* ところどころ、割れ目が広く口をあけている */
  function drawWide(ctx, C, cam) {
    for (var i = 0; i < C.length; i++) {
      var c = C[i], a = 1 - c.fade;
      if (a <= 0 || c.pts.length < 2) continue;
      var lw = Math.max(1.3, Math.min(3.4, cam.f / c.Z * 3.6));
      ctx.beginPath();
      var px = 0, py = 0;
      for (var j = 0; j < c.pts.length; j++) {
        var p = c.pts[j]; cam.P(p[0], p[1], p[2], PP);
        if (j > 0 && p[3]) { ctx.moveTo(px, py); ctx.lineTo(PP.x, PP.y); }
        px = PP.x; py = PP.y;
      }
      ctx.strokeStyle = 'rgba(24,17,14,' + (0.85 * a).toFixed(3) + ')'; ctx.lineWidth = lw * 1.7;
      ctx.stroke();
    }
  }

  /* なぞる合図：山はだの上を光の輪がすべる */
  G.drawHint = function (ctx) {
    if (G.hint < 0.02) return;
    var cam = VO.cam, t = G.time;
    var ph = (t % 3.2) / 3.2;
    /* 山の左の中腹から右へ */
    var x0 = -1300, x1 = 1100, z0 = -1500;
    var k = U.easeInOut(U.sat(ph / 0.8));
    var x = U.lerp(x0, x1, k), z = z0 + Math.sin(k * Math.PI) * 300;
    var y = T.h(x, z);
    cam.P(x, y, z, PP);
    var a = G.hint * U.sstep(0, 0.1, ph) * (1 - U.sstep(0.75, 0.95, ph));
    var R = 22 + 4 * Math.sin(t * 6);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(PP.x, PP.y, R, 0, U.TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.25 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(PP.x, PP.y, R * 0.55, 0, U.TAU); ctx.fill();
    /* 通ったあと */
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.3 * a).toFixed(3) + ')';
    ctx.beginPath();
    for (var i = 0; i <= 12; i++) {
      var kk = k * i / 12, xx = U.lerp(x0, x1, kk), zz = z0 + Math.sin(kk * Math.PI) * 300;
      cam.P(xx, T.h(xx, zz), zz, PP);
      if (i === 0) ctx.moveTo(PP.x, PP.y); else ctx.lineTo(PP.x, PP.y);
    }
    ctx.stroke();
  };
})(window);
