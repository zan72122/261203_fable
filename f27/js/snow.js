/* 雪見温泉 — 降る雪・湯に落ちてとける雪・枝から落ちる雪のかたまり */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view, S = YK.scene;
  var Sn = YK.snow = { flakes: [], melts: [], clumps: [], dust: [], count: 360, rate: 1, onMelt: null, onClump: null };
  var spr = {}, ZMIN = 0.55, ZMAX = 32;

  function makeDot(R, soft, col) {
    var n = Math.ceil(R * 2 + 4), c = U.makeCanvas(n, n), x = c.getContext('2d'), m = n / 2;
    var gr = x.createRadialGradient(m, m, 0, m, m, R);
    gr.addColorStop(0, U.rgb(col, 1)); gr.addColorStop(soft, U.rgb(col, 0.85)); gr.addColorStop(1, U.rgb(col, 0));
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    return c;
  }
  function makeClump(seed) {
    /* でこぼこの雪のかたまり（上が明るく下が青いかげ） */
    var n = 64, c = U.makeCanvas(n, n), x = c.getContext('2d'), r = U.rng(seed), p = [], m = 12;
    for (var i = 0; i < m; i++) { var a = i / m * U.TAU, rr = n * 0.36 * r.range(0.65, 1); p.push(n / 2 + Math.cos(a) * rr, n / 2 + Math.sin(a) * rr * 0.8); }
    x.beginPath(); YK.scene.smoothPath(x, p, true);
    var gr = x.createLinearGradient(n * 0.3, n * 0.15, n * 0.6, n * 0.85);
    gr.addColorStop(0, 'rgb(226,232,242)'); gr.addColorStop(0.55, 'rgb(182,194,216)'); gr.addColorStop(1, 'rgb(120,134,164)');
    x.fillStyle = gr; x.fill();
    for (i = 0; i < 6; i++) { x.fillStyle = 'rgba(240,244,250,0.5)'; x.beginPath(); x.arc(n / 2 + r.range(-12, 8), n / 2 + r.range(-14, 0), r.range(3, 7), 0, U.TAU); x.fill(); }
    return c;
  }
  function makeSlush(seed) {
    /* 湯に浮いてとけていく雪（うすい灰白色のまだら） */
    var n = 64, c = U.makeCanvas(n, n), x = c.getContext('2d'), r = U.rng(seed);
    for (var i = 0; i < 10; i++) {
      var cx = n / 2 + r.range(-16, 16), cy = n / 2 + r.range(-10, 10), rr = r.range(5, 13);
      var gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gr.addColorStop(0, 'rgba(214,222,232,0.7)'); gr.addColorStop(1, 'rgba(200,210,224,0)');
      x.fillStyle = gr; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
    return c;
  }
  Sn.build = function () {
    if (!spr.cool) {
      spr.cool = makeDot(16, 0.45, [226, 233, 244]);
      spr.warm = makeDot(16, 0.45, [255, 226, 190]);
      spr.bokeh = makeDot(16, 0.1, [214, 222, 238]);
      spr.clump = [makeClump(1), makeClump(2), makeClump(3)];
      spr.slush = [makeSlush(4), makeSlush(5), makeSlush(6)];
    }
  };

  function topY(z) { return V.eyeH + V.hz * z / V.f + 0.15; }
  function spawn(p, fill) {
    var u = Math.random();
    p.z = ZMIN * Math.pow(ZMAX / ZMIN, u);
    var hw = V.halfW(p.z) * 1.15 + 0.4;
    p.x = U.rand(-hw, hw);
    var ty = topY(p.z);
    p.y = fill ? U.rand(0, ty) : ty + U.rand(0, 0.4);
    var big = Math.random() < 0.08;
    p.r = big ? U.rand(0.008, 0.014) : U.rand(0.003, 0.007);
    p.vy = U.rand(0.55, 0.95) * (big ? 1.1 : 1);
    p.ph = Math.random() * U.TAU; p.wf = U.rand(0.8, 2.2); p.wa = U.rand(0.05, 0.16);
    p.lamp = S.lampAt(p.x, 1, p.z);
  }
  Sn.reset = function () {
    Sn.flakes.length = 0;
    for (var i = 0; i < Sn.count; i++) { var p = {}; spawn(p, true); Sn.flakes.push(p); }
  };

  var wpos = { x: 0, z: 0 };
  Sn.update = function (dt, t, swirlFn) {
    var fl = Sn.flakes, W = YK.water, st = YK.steam;
    /* 数の調整（降り方の強さ） */
    var want = Math.round(Sn.count * Sn.rate);
    while (fl.length < want) { var np = {}; spawn(np, false); fl.push(np); }
    if (fl.length > want) fl.length = want;
    for (var i = 0; i < fl.length; i++) {
      var p = fl[i];
      var wind = st.windAt(p.y, t) * 0.9;
      p.x += (wind + Math.cos(t * p.wf + p.ph) * p.wa) * dt;
      p.y -= p.vy * dt;
      if (swirlFn) swirlFn(p, dt);
      var inPool = p.z < 5.6 && W.inPool(p.x, p.z);
      var ground = inPool ? 0 : S.GROUND_Y;
      if (p.y <= ground || V.py(p.y, p.z) > V.H + 20) {
        if (inPool && p.y <= 0.02) {
          /* 湯に落ちて、すっととける */
          W.poke(p.x, p.z, -0.0012 - p.r * 0.12, 0.02 + p.r);
          if (p.z < 4.2 && Sn.melts.length < 80) Sn.melts.push({ x: p.x, z: p.z, r: p.r, t: 0, L: U.rand(0.25, 0.5) });
          if (Sn.onMelt) Sn.onMelt(p);
        }
        spawn(p, false);
        continue;
      }
      var hw = V.halfW(p.z) * 1.2 + 0.6;
      if (p.x > hw) p.x -= hw * 2; else if (p.x < -hw) p.x += hw * 2;
    }
    for (i = Sn.melts.length - 1; i >= 0; i--) { var m = Sn.melts[i]; m.t += dt; if (m.t > m.L) Sn.melts.splice(i, 1); }
    /* 雪のかたまり */
    for (i = Sn.clumps.length - 1; i >= 0; i--) {
      var c = Sn.clumps[i];
      if (c.floating) {
        c.t += dt;
        W.flowAt(c.x, c.z, wpos);
        c.x += wpos.x * dt; c.z += wpos.z * dt;
        c.size *= Math.exp(-dt * 0.6);
        if (Math.random() < dt * 3) W.poke(c.x + U.rand(-0.05, 0.05), c.z + U.rand(-0.05, 0.05), -0.002, 0.03);
        if (Math.random() < dt * 2.5) st.emit(c.x, c.z, { a: 0.3, s0: 0.15, s1: 0.7 });
        if (c.size < 0.015) Sn.clumps.splice(i, 1);
        continue;
      }
      c.vy -= 9.8 * dt * 0.8; c.vx += (st.windAt(c.y, t) - c.vx) * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
      if (Math.random() < dt * 30) Sn.dust.push({ x: c.x + U.rand(-0.05, 0.05), y: c.y, z: c.z + U.rand(-0.05, 0.05), vx: c.vx * 0.3 + U.rand(-0.1, 0.1), vy: c.vy * 0.15, t: 0, L: U.rand(0.8, 1.6), r: U.rand(0.004, 0.01) });
      if (c.y <= 0.02) {
        if (W.inPool(c.x, c.z)) {
          W.poke(c.x, c.z, -0.018 * c.size / 0.12, 0.05 + c.size * 0.3);
          c.floating = true; c.t = 0; c.y = 0;
          if (Sn.onClump) Sn.onClump(c);
        } else Sn.clumps.splice(i, 1);
      }
    }
    for (i = Sn.dust.length - 1; i >= 0; i--) {
      var d = Sn.dust[i]; d.t += dt;
      d.vy += (-0.3 - d.vy) * dt * 2; d.vx += (st.windAt(d.y, t) - d.vx) * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.t > d.L || d.y < 0) Sn.dust.splice(i, 1);
    }
    if (Sn.dust.length > 260) Sn.dust.splice(0, Sn.dust.length - 260);
  };

  /* 枝や岩から雪のかたまりを落とす */
  Sn.drop = function (x, y, z, size) {
    Sn.clumps.push({ x: x, y: y, z: z, vx: U.rand(-0.1, 0.1), vy: 0, size: size || U.rand(0.06, 0.12), rot: Math.random() * 6, vr: U.rand(-2, 2), spr: (Math.random() * 3) | 0, floating: false });
  };

  /* 奥の雪（z が大きい）と手前の雪を分けて描く */
  Sn.draw = function (ctx, near, lampK) {
    var fl = Sn.flakes, f = V.f;
    for (var i = 0; i < fl.length; i++) {
      var p = fl[i];
      if (near ? p.z >= 5.4 : p.z < 5.4) continue;
      var rs = p.r * f / p.z, sx = V.px(p.x, p.z), sy = V.py(p.y, p.z);
      if (sy < -20 || sx < -20 || sx > V.W + 20) continue;
      var a = 0.85, img = spr.cool, R = rs * 1.8;
      if (p.z < 1.2) { img = spr.bokeh; R = rs * 2.6 + 3; a = 0.32; }
      else if (rs < 0.7) { a = 0.85 * rs / 0.7 + 0.12; R = 1.3; }
      if (p.lamp > 0.12) { img = spr.warm; a = Math.min(1, a * (0.8 + p.lamp * (lampK || 1))); }
      ctx.globalAlpha = a;
      ctx.drawImage(img, sx - R, sy - R, R * 2, R * 2);
    }
    ctx.globalAlpha = 1;
  };
  /* 湯の上：とけていく雪・浮いているかたまり */
  Sn.drawSurface = function (ctx) {
    var f = V.f, i;
    for (i = 0; i < Sn.melts.length; i++) {
      var m = Sn.melts[i], u = m.t / m.L, rs = m.r * f / m.z * (1.3 - u * 0.9);
      var sx = V.px(m.x, m.z), sy = V.py(0, m.z), sq = V.eyeH / m.z;
      ctx.globalAlpha = (1 - u) * 0.75;
      ctx.drawImage(spr.cool, sx - rs * 1.6, sy - rs * 1.6 * sq, rs * 3.2, rs * 3.2 * sq);
    }
    for (i = 0; i < Sn.clumps.length; i++) {
      var c = Sn.clumps[i]; if (!c.floating) continue;
      var s = c.size * f / c.z, cx = V.px(c.x, c.z), cy = V.py(0, c.z), k = V.eyeH / c.z;
      ctx.globalAlpha = Math.min(1, c.size / 0.04) * 0.85;
      ctx.drawImage(spr.slush[c.spr], cx - s * 1.3, cy - s * k * 1.2, s * 2.6, s * 2.4 * k);
    }
    ctx.globalAlpha = 1;
  };
  Sn.drawFalling = function (ctx) {
    var f = V.f, i;
    for (i = 0; i < Sn.clumps.length; i++) {
      var c = Sn.clumps[i]; if (c.floating) continue;
      var s = c.size * f / c.z, cx = V.px(c.x, c.z), cy = V.py(c.y, c.z);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(c.rot); ctx.drawImage(spr.clump[c.spr], -s, -s, s * 2, s * 2); ctx.restore();
    }
    for (i = 0; i < Sn.dust.length; i++) {
      var d = Sn.dust[i], r = Math.max(0.8, d.r * f / d.z), x = V.px(d.x, d.z), y = V.py(d.y, d.z);
      ctx.globalAlpha = (1 - d.t / d.L) * 0.7;
      ctx.drawImage(spr.cool, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  };
})(window);
