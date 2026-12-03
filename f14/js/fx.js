// fx.js — 土の粒 (落ちて積もる)・土ぼこり・きらきら・排気・水しぶき
(function () {
  'use strict';
  var G = window.G, V = G.view, T = G.T;
  var FX = G.FX = { list: [], cnt: 0 };
  var MAX = 420;

  function push(p) {
    if (FX.list.length >= MAX) {
      // 古い見た目だけの粒から捨てる (土の粒は質量を持つので捨てずに即座に積む)
      for (var i = 0; i < FX.list.length; i++) if (FX.list[i].k !== 0) { FX.list.splice(i, 1); break; }
      if (FX.list.length >= MAX) { var q = FX.list.shift(); if (q.k === 0) land(q); }
    }
    FX.list.push(p);
  }
  // 質量を持つ土の粒 (着地したところに積もる)
  FX.soil = function (x, y, vx, vy, m, col, pcol) {
    push({ k: 0, x: x, y: y, vx: vx, vy: vy, m: m, r: Math.sqrt(m / Math.PI) * 1.15, c: G.css(col), c2: G.css(G.shade(col, 1.25)), p: pcol, a: Math.random() * 6, w: (Math.random() - 0.5) * 8 });
  };
  // 見た目だけのかけら
  FX.crumb = function (x, y, vx, vy, col, r) {
    push({ k: 1, x: x, y: y, vx: vx, vy: vy, r: r || 0.025 + Math.random() * 0.03, c: G.css(col), life: 1.2 });
  };
  FX.dust = function (x, y, col, big) {
    push({ k: 2, x: x, y: y, vx: (Math.random() - 0.5) * 0.6, vy: -0.15 - Math.random() * 0.25, r: (big ? 0.25 : 0.12) + Math.random() * 0.12, gr: big ? 0.9 : 0.55,
      c: col, life: 0, max: 1.1 + Math.random() * 0.6, al: big ? 0.3 : 0.22 });
  };
  FX.sparkle = function (x, y, col, sz, scr) {
    var k = scr ? V.P : 1;
    push({ k: 3, x: x, y: y, vx: (Math.random() - 0.5) * 1.2 * k, vy: (-0.4 - Math.random() * 0.9) * k, r: sz || 0.12, c: col || '#fff7c0', life: 0, max: 0.7 + Math.random() * 0.6, scr: !!scr, rot: Math.random() * 3 });
  };
  FX.smoke = function (x, y) {
    push({ k: 4, x: x, y: y, vx: 0.15 + Math.random() * 0.2, vy: -0.5 - Math.random() * 0.2, r: 0.07, life: 0, max: 1.6 });
  };
  FX.splash = function (x, y) {
    for (var i = 0; i < 6; i++) push({ k: 5, x: x, y: y, vx: (Math.random() - 0.5) * 2, vy: -1 - Math.random() * 1.6, r: 0.025 + Math.random() * 0.03, life: 0.9 });
  };

  function land(p) {
    T.deposit(p.x, p.m, p.p, 0.06 + p.r * 1.2);
    FX.landed += p.m;
  }
  FX.landed = 0;

  FX.update = function (dt) {
    var L = FX.list, g = 9.8, out = 0;
    FX.landed = 0;
    for (var i = 0; i < L.length; i++) {
      var p = L[i], dead = false;
      if (p.k === 0) {
        p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt;
        if (T.wl < 98 && p.y > T.wl && !p.wet) { p.wet = true; p.vy *= 0.35; p.vx *= 0.4; if (Math.random() < 0.25) FX.splash(p.x, T.wl); }
        if (p.wet) { p.vy = Math.min(p.vy, 1.2); }
        var s = T.surfAt(p.x);
        if (p.y + p.r * 0.5 >= s && p.vy > 0) {
          land(p); dead = true;
          if (Math.random() < 0.08 && !p.wet) FX.dust(p.x, s - 0.05, p.c, false);
        }
      } else if (p.k === 1) {
        p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.y >= T.surfAt(p.x) || p.life <= 0) dead = true;
      } else if (p.k === 2) {
        p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.97;
        if (p.life > p.max) dead = true;
      } else if (p.k === 3) {
        p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.scr ? 0.6 * V.P : 0.6) * dt;
        if (p.life > p.max) dead = true;
      } else if (p.k === 4) {
        p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 0.985;
        if (p.life > p.max) dead = true;
      } else if (p.k === 5) {
        p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0 || (p.vy > 0 && p.y > T.wl)) dead = true;
      }
      if (!dead) L[out++] = p;
    }
    L.length = out;
    return out;
  };
  FX.active = function () { return FX.list.length > 0; };
  FX.flow = function () { var s = 0; for (var i = 0; i < FX.list.length; i++) if (FX.list[i].k === 0) s += FX.list[i].m; return s; };

  function star(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = rot + i * Math.PI / 4, rr = i % 2 ? r * 0.28 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }
  FX.star = star;

  FX.draw = function (ctx) {
    var L = FX.list, P = V.P, cx = V.cxD, gy = V.gyD;
    for (var i = 0; i < L.length; i++) {
      var p = L[i], X = cx + p.x * P, Y = gy + p.y * P, r = p.r * P;
      if (p.k === 0) {
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.82, p.a, 0, G.TAU); ctx.fill();
        ctx.fillStyle = p.c2;
        ctx.beginPath(); ctx.ellipse(X - r * 0.2, Y - r * 0.25, r * 0.5, r * 0.36, p.a, 0, G.TAU); ctx.fill();
      } else if (p.k === 1) {
        ctx.fillStyle = p.c; ctx.fillRect(X - r, Y - r, r * 2, r * 2);
      } else if (p.k === 2) {
        var t = p.life / p.max, rr = r * (1 + t * 2.2 * p.gr / 0.55);
        ctx.globalAlpha = p.al * (1 - t) * Math.min(1, p.life * 6);
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(X, Y, rr, 0, G.TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.k === 3) {
        var tt = p.life / p.max, sc = Math.sin(tt * Math.PI);
        if (p.scr) { X = p.x; Y = p.y; }
        ctx.globalAlpha = Math.min(1, sc * 1.4);
        ctx.fillStyle = p.c; star(ctx, X, Y, r * (0.4 + sc), p.rot + tt * 2);
        ctx.globalAlpha = 1;
      } else if (p.k === 4) {
        var t4 = p.life / p.max;
        ctx.globalAlpha = 0.16 * (1 - t4);
        ctx.fillStyle = '#8a8a8a'; ctx.beginPath(); ctx.arc(X, Y, r * (1 + t4 * 5), 0, G.TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.k === 5) {
        ctx.fillStyle = 'rgba(220,245,255,0.85)'; ctx.beginPath(); ctx.arc(X, Y, r, 0, G.TAU); ctx.fill();
      }
    }
  };
  FX.clear = function () {
    for (var i = 0; i < FX.list.length; i++) if (FX.list[i].k === 0) land(FX.list[i]);
    FX.list.length = 0;
  };
})();
