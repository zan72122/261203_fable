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

  /* ---------- 亀裂 ---------- */
  function addCrack(px, py, strength) {
    var p = VO.pick.at(px, py);
    if (!p || p.type !== 1) return false;
    var r = Math.sqrt(p.x * p.x + p.z * p.z);
    if (r > 4600 || p.y < 25) return false;
    var cam = VO.cam;
    var sPx = cam.f / p.Z;                       /* 1m が何 px か */
    var Lm = U.rand(18, 34) / sPx * (0.8 + 0.4 * strength);
    /* 山頂へ向かう向き（放射状の割れ目）を少しずらす */
    var ang = Math.atan2(-p.x, -p.z) + U.rand(-0.5, 0.5);
    var ux = Math.sin(ang), uz = Math.cos(ang), nx = uz, nz = -ux;
    var n = 7, pts = [], jit = Lm * 0.09;
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1) - 0.5, j = (i === 0 || i === n - 1) ? 0 : U.rand(-1, 1) * jit;
      var x = p.x + ux * t * Lm + nx * j, z = p.z + uz * t * Lm + nz * j;
      pts.push([x, T.h(x, z) + 0.5, z]);
    }
    var br = [];
    if (Math.random() < 0.7) {
      var k = 2 + ((Math.random() * 3) | 0), b0 = pts[k], ba = ang + (Math.random() < 0.5 ? 1 : -1) * U.rand(0.5, 1.0), bl = Lm * U.rand(0.25, 0.45);
      var bx = b0[0] + Math.sin(ba) * bl, bz = b0[2] + Math.cos(ba) * bl;
      var mx = (b0[0] + bx) / 2 + U.rand(-1, 1) * jit, mz = (b0[2] + bz) / 2 + U.rand(-1, 1) * jit;
      br = [b0, [mx, T.h(mx, mz) + 0.5, mz], [bx, T.h(bx, bz) + 0.5, bz]];
    }
    G.cracks.push({ pts: pts, br: br, age: 0, open: 0, w: (0.9 + strength * 0.5), x: p.x, y: p.y, z: p.z, Z: p.Z, steam: 1, heat: 0 });
    if (G.cracks.length > 46) G.cracks.shift();
    /* 湯気 */
    for (var s = 0; s < 3; s++) {
      SM.add(0, p.x + U.rand(-0.3, 0.3) * Lm, p.y + 2, p.z + U.rand(-0.3, 0.3) * Lm, 0, U.rand(10, 18), 0, U.rand(9, 16) / sPx * 0.35 + 6, U.rand(3.5, 5.5), 0.75, 0.8);
    }
    return true;
  }

  /* なぞる・さわる */
  var lastP = {};
  G.touch = function (id, x, y, kind) {
    G.idle = 0;
    if (G.state === 'load') return;
    var lp = lastP[id];
    if (kind === 'down') { lastP[id] = { x: x, y: y, acc: 0 }; lp = lastP[id]; }
    if (!lp) return;
    if (kind === 'up') { delete lastP[id]; return; }
    var dist = kind === 'down' ? 30 : U.dist(x, y, lp.x, lp.y);
    lp.acc += dist; lp.x = x; lp.y = y;
    var p = VO.pick.at(x, y);
    var onMt = p && p.type === 1 && Math.sqrt(p.x * p.x + p.z * p.z) < 4600;
    if (G.state === 'quiet' || G.state === 'unrest' || G.state === 'after') {
      if (lp.acc >= 22 || kind === 'down') {
        var made = addCrack(x, y, Math.min(1, G.energy));
        lp.acc = 0;
        if (made) {
          G.play += 0.032;
          if (G.state === 'after') { G.play += 0.02; if (G.t > 6) { G.state = 'quiet'; G.newCycle(); } }
          VO.audio.play('crack', G.energy);
          if (Math.random() < 0.5) VO.audio.play('hiss');
          G.shake(0.6 + G.energy * 1.2, 0.35);
        }
      }
    } else if (G.state === 'erupt') {
      if (kind === 'down') {
        /* 噴火中にさわると、火のしぶきがふき上がる */
        G.burst(0.6);
        VO.audio.play('whoosh');
      }
    }
    if (kind === 'down' && !onMt && p && p.type === 2) VO.audio.play('wave');
  };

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
      crackSteamAcc += dt * G.cracks.length * (0.08 + G.energy * 0.25);
      while (crackSteamAcc > 1 && G.cracks.length) {
        crackSteamAcc -= 1;
        var ck = G.cracks[(Math.random() * G.cracks.length) | 0];
        var s = VO.cam.f / ck.Z;
        SM.add(0, ck.x + U.rand(-15, 15), ck.y + 2, ck.z + U.rand(-15, 15), 0, U.rand(8, 14), 0, 7 / s * 0.35 + 5, U.rand(3, 4.5), 0.45, 0.7);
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
      ventAcc += dt * (3 + 15 * G.intensity) * (te < TL.effEnd + TL.effFade ? 1 : 0.2);
      while (ventAcc > 1) { ventAcc -= 1; puffCrater(1, G.intensity); }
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
    /* 海に入った溶岩の湯気・溶岩の上のゆらぎ */
    seaSteam(dt);
    /* 亀裂 */
    for (var i = 0; i < G.cracks.length; i++) {
      var cr = G.cracks[i]; cr.age += dt; cr.open = Math.min(1, cr.open + dt * 3);
      cr.heat = U.approach(cr.heat, st === 'unrest' ? G.energy * 0.5 : st === 'erupt' ? 0.7 : 0, 0.5, dt);
    }
    if (st === 'after' && G.t > 4) {
      /* 新しい周回まで亀裂はゆっくり消える */
      for (var k = G.cracks.length - 1; k >= 0; k--) { G.cracks[k].fade = (G.cracks[k].fade || 0) + dt * 0.05; if (G.cracks[k].fade >= 1) G.cracks.splice(k, 1); }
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
      SM.add(0, x, T.RIM_H - 10, z, U.rand(-2, 2), U.rand(14, 22) * (0.6 + k * 0.6), 0, U.rand(30, 55) * (0.6 + k * 0.5), U.rand(7, 11), 0.32 + 0.35 * Math.min(1, k), 1.4);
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
    steamAcc += dt * Math.min(22, 4 + tot * 0.5);
    while (steamAcc > 1) {
      steamAcc -= 1;
      /* 多く冷えている所ほど選ばれやすい */
      var pick = Math.random() * tot, k = so[0];
      for (var m = 1; m < so.length; m += 2) { pick -= so[m]; if (pick <= 0) { k = so[m - 1]; break; } }
      var ci = k % NX, cj = (k / NX) | 0;
      var x = LV.X0 + ci * LV.D + U.rand(-9, 9), z = LV.Z0 + cj * LV.D + U.rand(-9, 9);
      SM.add(0, x, 4, z, U.rand(-3, 3), U.rand(22, 34), U.rand(-2, 2), U.rand(22, 36), U.rand(7, 10), 0.9, 1.2);
    }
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
    for (i = 0; i < C.length; i++) {
      c = C[i];
      var a = (1 - (c.fade || 0));
      if (a <= 0) continue;
      var n = c.pts.length, mid = (n - 1) / 2, half = mid * c.open;
      var sc = cam.f / c.Z;
      var lw = Math.max(1.2, Math.min(3.2, sc * 3.5)) * c.w;
      /* 光の縁（下側を少し明るく）→ 暗い割れ目 → 熱で赤く */
      for (var pass = 0; pass < 3; pass++) {
        if (pass === 0 && lit < 0.2) continue;
        if (pass === 2 && c.heat * env.glowK < 0.03) continue;
        ctx.beginPath();
        for (j = 0; j < n; j++) {
          if (Math.abs(j - mid) > half + 0.001) continue;
          p = c.pts[j]; cam.P(p[0], p[1], p[2], PP);
          if (pass === 0) PP.y += lw * 0.6;
          if (j === 0 || Math.abs(j - 1 - mid) > half + 0.001) ctx.moveTo(PP.x, PP.y); else ctx.lineTo(PP.x, PP.y);
        }
        if (c.br.length && c.open > 0.6) {
          for (j = 0; j < c.br.length; j++) { p = c.br[j]; cam.P(p[0], p[1], p[2], PP); if (pass === 0) PP.y += lw * 0.6; if (j === 0) ctx.moveTo(PP.x, PP.y); else ctx.lineTo(PP.x, PP.y); }
        }
        if (pass === 0) { ctx.strokeStyle = 'rgba(205,190,170,' + (0.35 * a * lit).toFixed(3) + ')'; ctx.lineWidth = lw * 0.8; }
        else if (pass === 1) { ctx.strokeStyle = 'rgba(28,20,16,' + (0.88 * a).toFixed(3) + ')'; ctx.lineWidth = lw; }
        else { ctx.strokeStyle = 'rgba(255,' + (90 + 60 * c.heat) + ',30,' + (c.heat * env.glowK * a).toFixed(3) + ')'; ctx.lineWidth = lw * 0.55; ctx.globalCompositeOperation = 'lighter'; }
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  };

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
