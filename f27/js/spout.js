/* 雪見温泉 — 湯口（竹の筒から落ちるお湯・しぶき・泡） */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view, S = YK.scene;
  var Sp = YK.spout = { drops: [], foam: [], t: 0 };
  var G = 9.8;

  function path(k, out) {
    /* 筒の口から放物線 */
    var m = S.spout, mz = m.z + 0.12, x0 = m.x + 0.02, y0 = 0.4, v = 0.55 + 0.25 * (YK.water.surge - 1);
    var tEnd = Math.sqrt(2 * y0 / G), t = tEnd * k;
    out.x = x0 + v * 0.95 * t; out.z = mz - v * 0.3 * t; out.y = y0 - 0.5 * G * t * t;
    return out;
  }
  Sp.hit = function () { var o = {}; path(1, o); return o; };

  var tmp = {};
  Sp.update = function (dt) {
    var W = YK.water, st = YK.steam, sg = W.surge;
    Sp.t += dt;
    var h = Sp.hit();
    /* 落ちたところの波・泡・湯けむり */
    if (Math.random() < dt * 40 * sg) W.poke(h.x + U.rand(-0.03, 0.03), h.z + U.rand(-0.03, 0.03), -0.004 * sg, 0.035);
    if (Math.random() < dt * 14 * sg) Sp.foam.push({ x: h.x + U.rand(-0.04, 0.04), z: h.z + U.rand(-0.03, 0.03), r: U.rand(0.008, 0.02), t: 0, L: U.rand(1.5, 4) });
    if (Math.random() < dt * 30 * sg) Sp.drops.push({ x: h.x, y: 0.01, z: h.z, vx: U.rand(-0.4, 0.5), vy: U.rand(0.4, 1.1) * Math.sqrt(sg), vz: U.rand(-0.3, 0.2), r: U.rand(0.002, 0.005) });
    if (Math.random() < dt * 2.2 * (0.5 + sg * 0.6)) st.emit(h.x + U.rand(-0.2, 0.2), h.z + U.rand(-0.12, 0.1), { a: 0.3, vy: 0.18, s1: 1.1 });
    var fl = { x: 0, z: 0 };
    for (var i = Sp.foam.length - 1; i >= 0; i--) {
      var f = Sp.foam[i]; f.t += dt;
      W.flowAt(f.x, f.z, fl); f.x += fl.x * dt * 1.5; f.z += fl.z * dt * 1.5;
      if (f.t > f.L || !W.inPool(f.x, f.z)) Sp.foam.splice(i, 1);
    }
    if (Sp.foam.length > 120) Sp.foam.splice(0, Sp.foam.length - 120);
    for (i = Sp.drops.length - 1; i >= 0; i--) {
      var d = Sp.drops[i]; d.vy -= G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0) { Sp.drops.splice(i, 1); if (Math.random() < 0.3) W.poke(d.x, d.z, -0.0015, 0.02); }
    }
    if (Sp.drops.length > 80) Sp.drops.splice(0, Sp.drops.length - 80);
  };

  /* 泡（湯の面の上） */
  Sp.drawSurface = function (ctx) {
    var f = V.f;
    ctx.fillStyle = 'rgb(226,232,236)';
    for (var i = 0; i < Sp.foam.length; i++) {
      var o = Sp.foam[i], u = o.t / o.L, r = o.r * f / o.z * (1 - u * 0.5), k = V.eyeH / o.z;
      ctx.globalAlpha = (1 - u) * 0.55;
      ctx.beginPath(); ctx.ellipse(V.px(o.x, o.z), V.py(0, o.z), r, Math.max(0.5, r * k), 0, 0, U.TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  /* 落ちるお湯（筒の口から） */
  Sp.draw = function (ctx) {
    var sg = YK.water.surge, n = 14, i, p = [], m = S.spout, s = V.sc(m.z);
    for (i = 0; i <= n; i++) { path(i / n, tmp); p.push(V.px(tmp.x, tmp.z), V.py(tmp.y, tmp.z)); }
    var w0 = 0.032 * s * (0.8 + 0.25 * sg);
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    /* 本体（すきとおった湯。うしろの暗さを少し明るくする） */
    ctx.strokeStyle = 'rgba(190,205,215,0.28)'; ctx.lineWidth = w0;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke();
    /* ふちの明るいすじ（すきとおった筒のように見える） */
    ctx.lineWidth = Math.max(0.6, w0 * 0.12);
    for (var e = -1; e <= 1; e += 2) {
      ctx.strokeStyle = 'rgba(222,230,238,0.3)';
      ctx.beginPath(); ctx.moveTo(p[0] + e * w0 * 0.38, p[1]); for (i = 2; i < p.length; i += 2) ctx.lineTo(p[i] + e * w0 * 0.38 * (1 - i / p.length * 0.35), p[i + 1]); ctx.stroke();
    }
    /* 流れていく光（長さのちがう、うすい光のつぶ） */
    ctx.lineWidth = Math.max(0.7, w0 * 0.18);
    for (var k = 0; k < 2; k++) {
      var off = (k - 0.5) * w0 * 0.3, L = w0 * (2.2 + k);
      ctx.strokeStyle = 'rgba(240,238,232,' + (0.22 + 0.1 * Math.sin(Sp.t * 7 + k * 2)).toFixed(3) + ')';
      ctx.setLineDash([L * 0.25, L * 0.4, L * 0.12, L * 0.6]); ctx.lineDashOffset = -((Sp.t * (2.2 + k * 0.6)) % 1) * L * 1.37 * 3;
      ctx.beginPath(); ctx.moveTo(p[0] + off, p[1]); for (i = 2; i < p.length; i += 2) ctx.lineTo(p[i] + off * (1 - i / p.length * 0.5), p[i + 1]); ctx.stroke();
    }
    ctx.setLineDash([]);
    /* しずく */
    ctx.fillStyle = 'rgba(230,236,242,0.8)';
    for (i = 0; i < Sp.drops.length; i++) {
      var d = Sp.drops[i], r = Math.max(0.7, d.r * V.f / d.z);
      ctx.beginPath(); ctx.arc(V.px(d.x, d.z), V.py(d.y, d.z), r, 0, U.TAU); ctx.fill();
    }
    /* 落ちたところの白いしぶき */
    var h = Sp.hit(), hx = V.px(h.x, h.z), hy = V.py(0, h.z), R = 0.07 * s * (0.8 + 0.3 * sg);
    var gr = ctx.createRadialGradient(hx, hy, 0, hx, hy, R);
    gr.addColorStop(0, 'rgba(235,240,244,0.75)'); gr.addColorStop(1, 'rgba(235,240,244,0)');
    ctx.fillStyle = gr; ctx.save(); ctx.translate(hx, hy); ctx.scale(1, 0.45); ctx.translate(-hx, -hy);
    ctx.beginPath(); ctx.arc(hx, hy, R, 0, U.TAU); ctx.fill(); ctx.restore();
    ctx.restore();
  };
})(window);
