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
    drop: new Pool(1600), mist: new Pool(300), chp: new Pool(120), dust: new Pool(500), foam: new Pool(160), bub: new Pool(260),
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
    P.age[i] = 0; P.life[i] = life; P.sz[i] = sz; P.a[i] = a; P.k[i] = (rnd() * 4) | 0; P.rot[i] = rnd() * 6.28; P.vr[i] = 0;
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
    for (i = 0; i < 1 + 2.5 * e; i++) addMist(x + (rnd() - 0.5) * 3, 1 + rnd() * 3 * e, z, (rnd() - 0.5) * 1.5, 1 + rnd() * 2, 0, 2.5 + 4 * e * rnd(), 2.5 + rnd() * 2, 0.35 + 0.3 * e);
    for (i = 0; i < 2 + 3 * e; i++) addFoam(x + (rnd() - 0.5) * 3 * (1 + e), z + (rnd() - 0.5) * 3, 1.5 + 3 * e * rnd(), 8 + rnd() * 8, 0.6);
  };
  /* 大きな塊が落ちたしぶき（x0..x1 の線にそって）。水の柱・水滴・霧・飛び散る氷・泡 */
  FX.bigSplash = function (x0, x1, z, e) {
    var i, n = Math.round(700 * e);
    for (i = 0; i < n; i++) {
      var u = rnd(), x = U.lerp(x0, x1, u), zz = z + (rnd() - 0.5) * 12;
      var up = 10 + Math.pow(rnd(), 0.6) * 32, out = rnd() * 10;
      addDrop(x + (rnd() - 0.5) * 4, 1 + rnd() * 5, zz, (rnd() - 0.5) * 10 + (u - 0.5) * 12, up, -out - 1, 0.18 + Math.pow(rnd(), 2) * 0.8, 7);
    }
    /* 水の柱：はじめは速く上がり、空気の抵抗で止まってふくらむ */
    FX.pending.push({ x0: x0, x1: x1, z: z, e: e, t: 0, n: Math.round(70 * e) });
    for (i = 0; i < 24 * e; i++) addFoam(U.lerp(x0 - 10, x1 + 10, rnd()), z + (rnd() - 0.5) * 30, 5 + rnd() * 9, 30 + rnd() * 25, 0.7);
    /* 飛び散る氷のかけら */
    for (i = 0; i < 26 * e; i++) {
      var P = FX.chp, j = P.add(); if (j < 0) break;
      P.x[j] = U.lerp(x0, x1, rnd()); P.y[j] = 2 + rnd() * 8; P.z[j] = z + (rnd() - 0.5) * 8;
      P.vx[j] = (rnd() - 0.5) * 18; P.vy[j] = 8 + rnd() * 18; P.vz[j] = -2 - rnd() * 8;
      P.age[j] = 0; P.life[j] = 12; P.sz[j] = 0.8 + rnd() * 2.5; P.rot[j] = rnd() * 6.28; P.vr[j] = (rnd() - 0.5) * 6; P.k[j] = (rnd() * 10) | 0; P.a[j] = 1;
    }
  };
  FX.pending = [];
  function plume(dt) {
    for (var q = FX.pending.length - 1; q >= 0; q--) {
      var p = FX.pending[q];
      p.t += dt;
      /* 0.5 秒かけて下から次々に噴き上がる */
      var want = Math.round(p.n * U.sat(p.t / 0.5)), made = p.made || 0;
      for (; made < want; made++) {
        /* 真ん中に多く */
        var u = 0.5 + (rnd() - 0.5) * (0.45 + 0.55 * rnd()), x = U.lerp(p.x0 - 4, p.x1 + 4, u), k = made / p.n;
        /* 真ん中ほど高く */
        var mid = 1 - Math.abs(u - 0.5) * 1.2;
        var up = (26 + rnd() * 26) * (0.55 + 0.45 * mid) * (1 - k * 0.35) * (0.5 + 0.5 * p.e);
        addMist(x, 1 + rnd() * 4, p.z + (rnd() - 0.5) * 10, (u - 0.5) * 8 + (rnd() - 0.5) * 4, up, -2 - rnd() * 4, 2.5 + rnd() * 4, 11 + rnd() * 9, 0.55 + 0.3 * rnd());
        FX.mist.vr[FX.mist.n - 1] = 1;
        /* 根元の白いかべ（水面ちかくで広がるしぶき） */
        if (made % 2 === 0) addMist(x + (rnd() - 0.5) * 6, 1 + rnd() * 3, p.z - 4 + (rnd() - 0.5) * 8, (u - 0.5) * 10, 3 + rnd() * 6 * p.e, -3 - rnd() * 3, 5 + rnd() * 5 * p.e, 7 + rnd() * 5, 0.6);
      }
      p.made = made;
      if (made >= p.n) FX.pending.splice(q, 1);
    }
  }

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
    plume(dt);
    P = FX.mist;
    for (i = P.n - 1; i >= 0; i--) {
      P.age[i] += dt;
      var d2 = Math.exp(-(P.vr[i] ? 0.62 : 1.1) * dt);
      P.vx[i] *= d2; P.vz[i] *= d2; P.vy[i] = P.vy[i] * d2 + (P.vr[i] ? -6.5 * U.sat(P.age[i] - 0.9) * U.sat(4 - P.age[i]) : 0.15) * dt;
      P.x[i] += (P.vx[i] + 0.4) * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
      /* ふくらむ（大きくなりすぎると重いので上限） */
      if (P.sz[i] < 22) P.sz[i] += dt * (P.vr[i] ? 1.5 + P.sz[i] * 0.07 : 0.8 + P.sz[i] * 0.05);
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
    /* 水滴：小さいものは点、大きいものはやわらかい丸（速いと縦にのびる） */
    P = FX.drop;
    ctx.fillStyle = '#eef5f8';
    var dsp = SP.drop;
    for (i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      var rr = P.sz[i] * pr.s * bs;
      if (mirror && rr < 0.8) continue;
      a = P.a[i] * U.sat(1.5 - P.age[i] / P.life[i] * 1.5);
      var yv = mirror ? 2 * wlFn(P.z[i]) - pr.y : pr.y;
      ctx.globalAlpha = a * (mirror ? 0.35 : 0.9);
      if (rr < 1.4 || !dsp) {
        if (rr < 0.8) { ctx.globalAlpha *= rr / 0.8; rr = 0.8; }
        ctx.fillRect((pr.x + ox) * bs - rr * 0.5, yv * bs - rr * 0.5, rr, rr);
      } else {
        /* 大きなしずくは飛ぶ向きにのびた筋（丸い点がならばないように） */
        var vxs = P.vx[i] * pr.s * bs, vys = (mirror ? P.vy[i] : -P.vy[i]) * pr.s * bs;
        var vl = Math.sqrt(vxs * vxs + vys * vys) + 1e-3;
        var ln = U.clamp(vl * 0.05, rr * 1.3, rr * 7), wd = rr * 0.8;
        var ux = vxs / vl, uy = vys / vl;
        ctx.globalAlpha *= 0.8;
        ctx.setTransform(ux * ln / 8, uy * ln / 8, -uy * wd / 8, ux * wd / 8, (pr.x + ox) * bs, yv * bs);
        ctx.drawImage(dsp, -8, -8);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    /* 霧 */
    P = FX.mist;
    var puf = SP.puffs;
    if (puf[0]) for (i = 0; i < P.n; i++) {
      cam.P(P.x[i], P.y[i], P.z[i], pr);
      if (pr.d < 2) continue;
      var f = P.age[i] / P.life[i];
      a = P.a[i] * U.sat(P.age[i] * 3) * (1 - f) * (1 - f);
      if (a < (mirror ? 0.05 : 0.015)) continue;
      var w = P.sz[i] * pr.s * bs;
      var ym = mirror ? 2 * wlFn(P.z[i]) - pr.y : pr.y;
      ctx.globalAlpha = a * (mirror ? 0.4 : 1);
      /* 速く上がっている水の柱はたてにのびる */
      var stv = P.vr[i] ? 1 + U.clamp(Math.abs(P.vy[i]) * 0.035, 0, 1.2) : 1;
      if (w > 30 || stv > 1.05) {
        var cr = Math.cos(P.rot[i]) * w, sr = Math.sin(P.rot[i]) * w * 0.3;
        ctx.setTransform(cr / 56, sr / 56 * stv, -sr / 56, (mirror ? -cr : cr) / 56 * stv, (pr.x + ox) * bs, ym * bs);
        ctx.drawImage(puf[P.k[i]], -56, -56);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else ctx.drawImage(puf[P.k[i]], (pr.x + ox) * bs - w, ym * bs - w, w * 2, w * 2);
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
  FX.clear = function () { FX.drop.n = FX.mist.n = FX.chp.n = FX.dust.n = FX.foam.n = FX.bub.n = 0; FX.pending = []; };
  FX.busy = function () { return FX.drop.n + FX.mist.n; };
})(window);
