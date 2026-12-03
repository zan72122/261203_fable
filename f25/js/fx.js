/* 氷山が生まれる — 粒（しぶきの水滴・霧・落ちる氷のかけら・雪のけむり・水面の泡・水の中の泡） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, SP = IB.sprites;
  var GR = 9.8, rnd = Math.random;

  function Pool(cap) {
    this.cap = cap; this.n = 0;
    var f = function () { return new Float32Array(cap); };
    this.x = f(); this.y = f(); this.z = f(); this.vx = f(); this.vy = f(); this.vz = f();
    this.age = f(); this.life = f(); this.sz = f(); this.rot = f(); this.vr = f(); this.a = f();
    this.k = new Uint8Array(cap);
  }
  Pool.prototype.add = function () { return this.n < this.cap ? this.n++ : -1; };
  Pool.prototype.kill = function (i) {
    var j = --this.n; if (i === j) return;
    var A = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 'sz', 'rot', 'vr', 'a', 'k'];
    for (var q = 0; q < A.length; q++) this[A[q]][i] = this[A[q]][j];
  };

  var FX = IB.fx = {
    drop: new Pool(1600), mist: new Pool(220), chp: new Pool(120), dust: new Pool(500), foam: new Pool(160), bub: new Pool(260),
    onSplash: null   /* 水に落ちたとき（音・波） */
  };

  function addDrop(x, y, z, vx, vy, vz, sz, life) {
    var P = FX.drop, i = P.add(); if (i < 0) return;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.age[i] = 0; P.life[i] = life || 6; P.sz[i] = sz; P.a[i] = 0.55 + rnd() * 0.45;
  }
  function addMist(x, y, z, vx, vy, vz, sz, life, a) {
    var P = FX.mist, i = P.add(); if (i < 0) return;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.age[i] = 0; P.life[i] = life; P.sz[i] = sz; P.a[i] = a; P.k[i] = (rnd() * 3) | 0; P.rot[i] = rnd() * 6.28;
  }
  FX.addMist = addMist;
  function addFoam(x, z, sz, life, a) {
    var P = FX.foam, i = P.add(); if (i < 0) return;
    P.x[i] = x; P.y[i] = 0; P.z[i] = z; P.vx[i] = (rnd() - 0.5) * 0.6; P.vz[i] = -0.4 - rnd() * 0.6; P.vy[i] = 0;
    P.age[i] = 0; P.life[i] = life; P.sz[i] = sz; P.a[i] = a; P.k[i] = (rnd() * 3) | 0; P.rot[i] = rnd();
  }
  FX.addFoam = addFoam;

  /* 小さな水しぶき（かけらが落ちたところ） */
  FX.splash = function (x, z, e) {
    var n = Math.round(18 + 50 * e);
    for (var i = 0; i < n; i++) {
      var a = rnd() * U.TAU, sp = (1.5 + rnd() * 5) * (0.6 + e);
      addDrop(x + (rnd() - 0.5) * 2 * e, 0.2, z + (rnd() - 0.5) * 2 * e, Math.cos(a) * sp * 0.5, (4 + rnd() * 9) * (0.5 + e), Math.sin(a) * sp * 0.4, 0.12 + rnd() * 0.25 * (0.5 + e), 4);
    }
    for (i = 0; i < 2 + 4 * e; i++) addMist(x + (rnd() - 0.5) * 3, 1 + rnd() * 3 * e, z, (rnd() - 0.5) * 1.5, 1 + rnd() * 2, 0, 2.5 + 4 * e * rnd(), 2.5 + rnd() * 2, 0.35 + 0.3 * e);
    for (i = 0; i < 2 + 3 * e; i++) addFoam(x + (rnd() - 0.5) * 3 * (1 + e), z + (rnd() - 0.5) * 3, 1.5 + 3 * e * rnd(), 8 + rnd() * 8, 0.6);
  };
  /* 大きな塊が落ちたしぶき（x0..x1 の線にそって） */
  FX.bigSplash = function (x0, x1, z, e) {
    var i, n = Math.round(1100 * e);
    for (i = 0; i < n; i++) {
      var u = rnd(), x = U.lerp(x0, x1, u), zz = z + (rnd() - 0.5) * 14;
      var up = 12 + Math.pow(rnd(), 0.7) * 34, out = (rnd() - 0.3) * 14;
      addDrop(x + (rnd() - 0.5) * 4, 1 + rnd() * 6, zz, (rnd() - 0.5) * 12 + (u - 0.5) * 10, up, -Math.abs(out) - 2, 0.2 + rnd() * 0.9, 7);
    }
    for (i = 0; i < 90 * e; i++) {
      var u2 = rnd(), xm = U.lerp(x0 - 6, x1 + 6, u2);
      addMist(xm, 2 + rnd() * 14, z - 4 + (rnd() - 0.5) * 16, (u2 - 0.5) * 8 + (rnd() - 0.5) * 3, 6 + rnd() * 18, -3 - rnd() * 5, 9 + rnd() * 16, 9 + rnd() * 9, 0.5 + 0.3 * rnd());
    }
    for (i = 0; i < 60 * e; i++) addFoam(U.lerp(x0 - 10, x1 + 10, rnd()), z + (rnd() - 0.5) * 34, 4 + rnd() * 9, 25 + rnd() * 25, 0.75);
  };
  /* 崖から落ちる氷のかけら */
  FX.chip = function (x, y, z, sz, vx) {
    var P = FX.chp, i = P.add(); if (i < 0) return;
    P.x[i] = x; P.y[i] = y; P.z[i] = z - 1; P.vx[i] = vx || (rnd() - 0.5) * 1.5; P.vy[i] = -1 - rnd() * 2; P.vz[i] = -0.8 - rnd() * 2;
    P.age[i] = 0; P.life[i] = 12; P.sz[i] = sz; P.rot[i] = rnd() * 6.28; P.vr[i] = (rnd() - 0.5) * 4; P.k[i] = (rnd() * 10) | 0; P.a[i] = 1;
    /* 白い雪けむりがいっしょに落ちる */
    for (var j = 0; j < 6 + sz * 4; j++) FX.dust1(x + (rnd() - 0.5) * sz * 2, y + rnd() * sz, z - 1);
  };
  FX.dust1 = function (x, y, z) {
    var P = FX.dust, i = P.add(); if (i < 0) return;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = (rnd() - 0.5) * 1.2; P.vy[i] = -0.5 - rnd() * 3; P.vz[i] = -rnd() * 1.2;
    P.age[i] = 0; P.life[i] = 3 + rnd() * 3; P.sz[i] = 0.12 + rnd() * 0.3; P.a[i] = 0.5 + rnd() * 0.5;
  };
  FX.bubble = function (x, y, z, sz) {
    var P = FX.bub, i = P.add(); if (i < 0) return;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = (rnd() - 0.5) * 0.2; P.vy[i] = 0.6 + rnd() * 0.8; P.vz[i] = 0;
    P.age[i] = 0; P.life[i] = 30; P.sz[i] = sz || (0.04 + rnd() * 0.12); P.rot[i] = rnd() * 6.28; P.a[i] = 1;
  };

  FX.update = function (dt, waveAt) {
    var P = FX.drop, i;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      var dr = Math.exp(-0.18 * dt / Math.max(0.15, P.sz[i]));
      P.vx[i] *= dr; P.vz[i] *= dr; P.vy[i] = P.vy[i] * dr - GR * dt;
      P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
      if ((P.y[i] < 0 && P.vy[i] < 0) || P.age[i] > P.life[i]) {
        if (P.sz[i] > 0.6 && rnd() < 0.2 && FX.onDrop) FX.onDrop(P.x[i], P.z[i], P.sz[i]);
        P.kill(i);
      }
    }
    P = FX.mist;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      var d2 = Math.exp(-1.1 * dt);
      P.vx[i] *= d2; P.vz[i] *= d2; P.vy[i] = P.vy[i] * d2 + 0.15 * dt;
      P.x[i] += (P.vx[i] + 0.4) * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
      P.sz[i] += dt * (0.8 + P.sz[i] * 0.06);
      if (P.age[i] > P.life[i]) P.kill(i);
    }
    P = FX.chp;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      P.vy[i] -= GR * dt;
      P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt; P.rot[i] += P.vr[i] * dt;
      if (P.y[i] < 0) {
        if (FX.onSplash) FX.onSplash(P.x[i], P.z[i], P.sz[i]);
        P.kill(i);
      }
    }
    P = FX.dust;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      P.vy[i] = U.approach(P.vy[i], -1.5, 0.8, dt);
      P.x[i] += (P.vx[i] + 0.5) * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
      if (P.age[i] > P.life[i] || P.y[i] < 0) P.kill(i);
    }
    P = FX.foam;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      P.x[i] += P.vx[i] * dt; P.z[i] += P.vz[i] * dt * Math.exp(-P.age[i] / 15);
      P.sz[i] += dt * 0.12;
      if (P.age[i] > P.life[i]) P.kill(i);
    }
    P = FX.bub;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      P.vy[i] = U.approach(P.vy[i], 0.9 + P.sz[i] * 4, 1, dt);
      P.x[i] += (P.vx[i] + 0.15 * Math.sin(P.age[i] * 3 + P.rot[i])) * dt; P.y[i] += P.vy[i] * dt;
      if (P.y[i] > -0.05 || P.age[i] > P.life[i]) P.kill(i);
    }
  };

  /* ---------- 描画 ---------- */
  var pr = {};
  /* 水面の泡（平たい白いもや） */
  FX.drawFoam = function (ctx, base) {
    var P = FX.foam, bs = base.s, puf = SP.puffs;
    if (!puf[0]) return;
    for (var i = 0; i < P.n; i++) {
      cam.P(P.x[i], 0, P.z[i], pr);
      if (pr.d < 2) continue;
      var w = P.sz[i] * pr.s * bs, h = w * Math.max(0.05, cam.h / pr.d) * 1.3;
      if (w < 0.6) continue;
      var f = P.age[i] / P.life[i], a = P.a[i] * (1 - f) * U.sat(P.age[i] * 2);
      ctx.globalAlpha = a * 0.8;
      ctx.drawImage(puf[P.k[i]], (pr.x + base.ox) * bs - w, pr.y * bs - h, w * 2, h * 2);
    }
    ctx.globalAlpha = 1;
  };
  /* 空中の粒：かけら・雪けむり・水滴・霧 */
  FX.drawAir = function (ctx, base, mirror) {
    var bs = base.s, ox = base.ox, i, P, a;
    var wlFn = function (z) { return cam.sy(0, z); };
    /* かけら */
    P = FX.chp;
    for (i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      var sc = P.sz[i] * pr.s * bs / 40 * 2;
      var X = (pr.x + ox) * bs, Y = pr.y * bs;
      if (mirror) Y = 2 * wlFn(P.z[i]) * bs - Y;
      var c = Math.cos(P.rot[i]) * sc, s = Math.sin(P.rot[i]) * sc;
      ctx.setTransform(c, s, -s, mirror ? -c : c, X, Y);
      var im = SP.chips[P.k[i]];
      if (im) ctx.drawImage(im, -20, -20);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    /* 雪けむり */
    P = FX.dust;
    ctx.fillStyle = '#f4f8fb';
    for (i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      a = P.a[i] * (1 - P.age[i] / P.life[i]) * 0.7;
      var r = Math.max(0.7, P.sz[i] * pr.s * bs);
      var yy = mirror ? 2 * wlFn(P.z[i]) - pr.y : pr.y;
      ctx.globalAlpha = a * (mirror ? 0.4 : 1);
      ctx.fillRect((pr.x + ox) * bs - r * 0.5, yy * bs - r * 0.5, r, r);
    }
    /* 水滴 */
    P = FX.drop;
    ctx.fillStyle = '#eef5f8';
    for (i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      var rr = P.sz[i] * pr.s * bs;
      a = P.a[i] * U.sat(1.5 - P.age[i] / P.life[i] * 1.5);
      if (rr < 0.8) { a *= rr / 0.8; rr = 0.8; }
      var yv = mirror ? 2 * wlFn(P.z[i]) - pr.y : pr.y;
      /* 速い粒は少し縦にのびる */
      var st = Math.min(4, Math.abs(P.vy[i]) * pr.s * bs * 0.012);
      ctx.globalAlpha = a * (mirror ? 0.35 : 0.9);
      ctx.fillRect((pr.x + ox) * bs - rr * 0.5, yv * bs - rr * 0.5 - st * 0.5, rr, rr + st);
    }
    /* 霧 */
    P = FX.mist;
    var puf = SP.puffs;
    if (puf[0]) for (i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      if (pr.d < 2) continue;
      var f = P.age[i] / P.life[i];
      a = P.a[i] * U.sat(P.age[i] * 3) * (1 - f) * (1 - f);
      var w = P.sz[i] * pr.s * bs;
      var ym = mirror ? 2 * wlFn(P.z[i]) - pr.y : pr.y;
      ctx.globalAlpha = a * (mirror ? 0.4 : 1);
      ctx.drawImage(puf[P.k[i]], (pr.x + ox) * bs - w, ym * bs - w, w * 2, w * 2);
    }
    ctx.globalAlpha = 1;
  };
  /* 水の中の泡 */
  FX.drawBubbles = function (ctx, base, alpha) {
    var P = FX.bub, bs = base.s;
    ctx.strokeStyle = 'rgba(220,245,255,0.8)'; ctx.fillStyle = 'rgba(200,240,255,0.25)';
    for (var i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      var r = Math.max(0.8, P.sz[i] * pr.s * bs);
      ctx.globalAlpha = alpha * U.sat(P.age[i] * 2) * U.sat(-P.y[i] * 3);
      ctx.beginPath(); ctx.arc((pr.x + base.ox) * bs, pr.y * bs, r, 0, 6.283); ctx.fill();
      ctx.lineWidth = Math.max(0.6, r * 0.25); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  FX.clear = function () { FX.drop.n = FX.mist.n = FX.chp.n = FX.dust.n = FX.foam.n = FX.bub.n = 0; };
  FX.busy = function () { return FX.drop.n + FX.mist.n; };
})(window);
