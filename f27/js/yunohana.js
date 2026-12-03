/* 雪見温泉 — 湯の花（白い薄片が湯の面にひろがって、ゆらゆら流れる） */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view, S = YK.scene;
  var Y = YK.yuno = { list: [], max: 520, level: 0 };
  var spr = [];

  function makeFlake(seed) {
    var n = 48, c = U.makeCanvas(n, n), x = c.getContext('2d'), r = U.rng(seed);
    /* うすい紙をちぎったような形を数枚重ねる */
    for (var k = 0; k < 3; k++) {
      var p = [], m = 9, cx = n / 2 + r.range(-5, 5), cy = n / 2 + r.range(-5, 5), R = r.range(9, 16);
      for (var i = 0; i < m; i++) { var a = i / m * U.TAU, rr = R * r.range(0.45, 1); p.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      x.beginPath(); S.smoothPath(x, p, true);
      x.fillStyle = k === 0 ? 'rgba(236,236,224,0.55)' : 'rgba(250,248,236,0.5)';
      x.fill();
    }
    return U.softBlur(c, 1);
  }
  Y.build = function () {
    if (!spr.length) for (var i = 0; i < 5; i++) spr.push(makeFlake(70 + i));
  };

  Y.add = function (x, z, n, spread) {
    var W = YK.water;
    for (var i = 0; i < n; i++) {
      if (Y.list.length >= Y.max) return;
      var px = x + U.rand(-spread, spread), pz = z + U.rand(-spread, spread) * 0.7;
      if (!W.inPool(px, pz)) continue;
      Y.list.push({ x: px, z: pz, vx: 0, vz: 0, s: U.rand(0.008, 0.026) * (Math.random() < 0.12 ? 1.9 : 1), rot: Math.random() * 6, spr: (Math.random() * spr.length) | 0, a: 0, A: U.rand(0.3, 0.75), age: 0, life: U.rand(50, 90), jx: Math.random() * 100 });
    }
  };

  /* ひとかたまり（よりあつまった湯の花） */
  Y.patch = function (x, z) {
    var n = 6 + ((Math.random() * 12) | 0), sp = U.rand(0.05, 0.16);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * U.TAU, d = Math.pow(Math.random(), 0.7) * sp;
      Y.add(x + Math.cos(a) * d, z + Math.sin(a) * d * 0.8, 1, 0.005);
    }
  };
  var fl = { x: 0, z: 0 }, sl = { x: 0, z: 0 };
  Y.update = function (dt, touches) {
    var W = YK.water, list = Y.list;
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.age += dt;
      W.flowAt(p.x, p.z, fl);
      W.slopeAt(p.x, p.z, sl);
      /* 流れにのる＋波の坂をすべる＋指で押しのけられる */
      /* 少しずつばらける（ゆらゆら） */
      var ax = fl.x - sl.x * 18 + (U.noise1(p.age * 0.3 + p.jx, 3) - 0.5) * 0.06, az = fl.z - sl.z * 18 + (U.noise1(p.age * 0.3 + p.jx, 4) - 0.5) * 0.06;
      for (var k = 0; k < touches.length; k++) {
        var tc = touches[k], dx = p.x - tc.x, dz = p.z - tc.z, d2 = dx * dx + dz * dz;
        if (d2 < 0.16) { var d = Math.sqrt(d2) + 0.02, f = (0.4 - d) * 3.2 * tc.k; ax += dx / d * f; az += dz / d * f; }
      }
      p.vx += (ax - p.vx) * Math.min(1, dt * 2.2); p.vz += (az - p.vz) * Math.min(1, dt * 2.2);
      var nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
      if (W.inPool(nx, nz)) { p.x = nx; p.z = nz; } else { p.vx *= -0.3; p.vz *= -0.3; }
      p.rot += (p.vx - p.vz) * dt * 3;
      var target = p.age > p.life ? 0 : p.A;
      p.a += (target - p.a) * Math.min(1, dt * 0.8);
      if (p.age > p.life && p.a < 0.02) list.splice(i, 1);
    }
  };

  Y.draw = function (ctx) {
    var list = Y.list, f = V.f, h = V.eyeH;
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p.a < 0.02) continue;
      var sc = f / p.z, sx = V.px(p.x, p.z), sy = V.py(0, p.z) + YK.water.heightAt(p.x, p.z) * sc * 0.2;
      var w = p.s * sc * 2.6, hh = w * (h / p.z) * 1.15;
      if (sx < -w || sx > V.W + w) continue;
      /* 灯籠の近くは少しあたたかく見える（明るさで代用） */
      ctx.globalAlpha = p.a * (0.55 + Math.min(0.45, S.lampAt(p.x, 0, p.z) * 2));
      ctx.drawImage(spr[p.spr], sx - w / 2, sy - hh / 2, w, hh);
    }
    ctx.globalAlpha = 1;
  };
})(window);
