/* 入道雲 — 遠くの稲光（雲の中がかすかに光る。雨は降らない）
   まぶしすぎないように明るさをおさえ、光る間隔もあける（続けて点滅しない）。 */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U, cam = NY.cam, C = NY.cloud;
  var LT = NY.lightning = { flashes: [], next: 4, last: -9, sky: 0 };

  /* 雲の中の1か所が、2〜3回ちらちらと光る */
  LT.trigger = function (x, y, z, strength, bolt) {
    var r = Math.random, f = { x: x, y: y, z: z, t: 0, amp: strength, pulses: [], bolt: null };
    var n = 2 + Math.floor(r() * 2), t0 = 0;
    for (var i = 0; i < n; i++) { f.pulses.push({ t0: t0, d: 0.05 + r() * 0.05, a: i === 0 ? 1 : 0.45 + r() * 0.45 }); t0 += 0.09 + r() * 0.16; }
    f.dur = t0 + 0.4;
    if (bolt) f.bolt = makeBolt(x + (r() - 0.5) * 2, z - 1);
    LT.flashes.push(f);
    LT.last = LT.time || 0;
    if (NY.audio) NY.audio.thunder(strength, 3 + r() * 3);
    return f;
  };
  function makeBolt(x, z) {
    var pts = [], y = C.base + 0.2, xx = x, r = Math.random;
    pts.push([xx, y]);
    while (y > 0.02) {
      var step = 0.12 + r() * 0.22;
      y -= step; xx += (r() - 0.5) * step * 1.6;
      pts.push([xx, Math.max(0, y)]);
    }
    return { pts: pts, z: z };
  }
  function inten(f) {
    var s = 0;
    for (var i = 0; i < f.pulses.length; i++) {
      var p = f.pulses[i], u = (f.t - p.t0) / p.d;
      if (u > -2 && u < 6) s += p.a * (u < 0 ? Math.exp(-u * u * 2) : Math.exp(-u * 0.9));
    }
    return Math.min(1.2, s) * f.amp;
  }

  /* S（時間帯）が進むと、ときどき自然に光る */
  LT.update = function (dt, S, active) {
    LT.time = (LT.time || 0) + dt;
    var P = C.puffs, i, j;
    for (i = 0; i < P.length; i++) P[i].glow = 0;
    LT.sky = 0; LT.skyX = 0; LT.skyY = 0;
    if (active) {
      LT.next -= dt;
      /* さわって光らせた直後は、自然の稲光を少し待つ（続けて光らない） */
      if (LT.next <= 0 && LT.time - LT.last < 2.5) LT.next = 2.5 - (LT.time - LT.last);
      if (LT.next <= 0) {
        var T = C.main, vis = U.sstep(0.7, 1.6, S);
        LT.next = U.lerp(7, 4, vis) + Math.random() * 4;
        var yy = U.lerp(3, Math.min(9, T.y - 1), Math.random()), xx = T.cx(yy) + (Math.random() - 0.5) * T.Rc * 1.4;
        LT.trigger(xx, yy, T.az + (Math.random() - 0.2) * T.Rc * 0.6, 0.5 + 0.4 * vis, S > 1.15 && Math.random() < 0.35);
      }
    }
    for (i = LT.flashes.length - 1; i >= 0; i--) {
      var f = LT.flashes[i];
      f.t += dt;
      if (f.t > f.dur) { LT.flashes.splice(i, 1); continue; }
      var I = inten(f);
      f.I = I;
      if (I < 0.005) continue;
      /* 昼間はほとんど見えない */
      var see = 0.25 + 0.75 * U.sstep(0.6, 1.5, S);
      var Rf = 3.2;
      for (j = 0; j < P.length; j++) {
        var p = P[j]; if (p.kind === 'far' || p.far) continue;
        var dx = p.x - f.x, dy = (p.y - f.y) * 0.8, dz = (p.z - f.z) * 0.6, d2 = (dx * dx + dy * dy + dz * dz) / (Rf * Rf);
        if (d2 > 6) continue;
        p.glow += I * see * Math.exp(-d2) * 0.75;
      }
      LT.sky = Math.max(LT.sky, I * see);
      var o = {}; cam.proj(f.x, f.y, f.z, o); LT.skyX = o.sx; LT.skyY = o.sy;
    }
  };

  /* 空がうっすら明るくなる（雲のうしろ） */
  LT.drawSky = function (ctx) {
    if (LT.sky < 0.01) return;
    var r = cam.f * 0.6, gr = ctx.createRadialGradient(LT.skyX, LT.skyY, 0, LT.skyX, LT.skyY, r);
    gr.addColorStop(0, 'rgba(190,180,255,' + (LT.sky * 0.16).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(190,180,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gr; ctx.fillRect(LT.skyX - r, LT.skyY - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  };
  /* 遠くの細い稲妻（ごくたまに） */
  LT.drawBolts = function (ctx) {
    var o = {};
    for (var i = 0; i < LT.flashes.length; i++) {
      var f = LT.flashes[i]; if (!f.bolt || !f.I || f.I < 0.05) continue;
      var a = Math.min(0.75, f.I * 0.6), pts = f.bolt.pts;
      ctx.beginPath();
      for (var k = 0; k < pts.length; k++) {
        cam.proj(pts[k][0], pts[k][1], f.bolt.z, o);
        if (k === 0) ctx.moveTo(o.sx, o.sy); else ctx.lineTo(o.sx, o.sy);
      }
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(200,190,255,' + (a * 0.22).toFixed(3) + ')'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = 'rgba(245,240,255,' + a.toFixed(3) + ')'; ctx.lineWidth = 1.3; ctx.stroke();
    }
  };
})(window);
