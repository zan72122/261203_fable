/* ガラス吹き工房 — 吹き竿・竿受けのローラー・色ガラスの皿 */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U, V = GB.view;

  var P = GB.pipe = { puffs: [] };
  var MARKS = [{ a: 0.3, w: 1.6, k: 0.55 }, { a: 2.2, w: 1.0, k: 0.4 }, { a: 4.1, w: 2.2, k: 0.5 }, { a: 5.3, w: 0.8, k: 0.3 }];

  /* 息が竿の中を通っていく合図 */
  P.puff = function (strength) { P.puffs.push({ p: 0, k: strength || 1 }); };
  P.update = function (dt) {
    for (var i = P.puffs.length - 1; i >= 0; i--) { P.puffs[i].p += dt * 1.6; if (P.puffs[i].p > 1) P.puffs.splice(i, 1); }
  };

  /* st: { x, y: 竿の先, ax, ay: ガラスの向き, phi, glow: 先の熱 0..1, light: 炉の光, ox } */
  P.draw = function (c, st) {
    var s = V.s, r = GB.PIPE_R * s, ax = st.ax, ay = st.ay, px = -ay, py = ax;
    var len = V.W * 1.2;
    var ex = st.x - ax * len, ey = st.y - ay * len;   /* 右の奥（画面の外）へ */
    var tx = st.x + ax * s * 0.2, ty = st.y + ay * s * 0.2;
    c.save();
    /* 本体（丸い鉄の棒） */
    c.beginPath();
    c.moveTo(tx + px * r, ty + py * r); c.lineTo(ex + px * r, ey + py * r);
    c.lineTo(ex - px * r, ey - py * r); c.lineTo(tx - px * r, ty - py * r); c.closePath();
    var gr = c.createLinearGradient(st.x + px * r, st.y + py * r, st.x - px * r, st.y - py * r);
    gr.addColorStop(0, '#6b625c'); gr.addColorStop(0.18, '#b4aaa2'); gr.addColorStop(0.32, '#5d5550');
    gr.addColorStop(0.7, '#2b2725'); gr.addColorStop(1, '#141211');
    c.fillStyle = gr; c.fill();
    c.clip();
    /* 先の方は熱で色が変わる（にぶい赤 → わら色 → 紫 → 青 → 鉄） */
    var hl = s * 7;
    gr = c.createLinearGradient(st.x, st.y, st.x - ax * hl, st.y - ay * hl);
    var gw = st.glow;
    gr.addColorStop(0, 'rgba(255,90,20,' + (0.75 * gw).toFixed(3) + ')');
    gr.addColorStop(0.18, 'rgba(160,60,20,' + (0.4 * gw + 0.1).toFixed(3) + ')');
    gr.addColorStop(0.35, 'rgba(190,150,70,0.28)');
    gr.addColorStop(0.55, 'rgba(110,60,140,0.26)');
    gr.addColorStop(0.75, 'rgba(50,80,150,0.22)');
    gr.addColorStop(1, 'rgba(50,80,150,0)');
    c.globalCompositeOperation = 'overlay';
    c.fillStyle = gr; c.fillRect(Math.min(st.x, st.x - ax * hl) - r * 2, Math.min(st.y, st.y - ay * hl) - r * 2, Math.abs(ax * hl) + r * 4, Math.abs(ay * hl) + r * 4);
    c.globalCompositeOperation = 'lighter';
    gr = c.createLinearGradient(st.x, st.y, st.x - ax * s * 2.5, st.y - ay * s * 2.5);
    gr.addColorStop(0, 'rgba(255,110,30,' + (0.55 * gw).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,110,30,0)');
    c.fillStyle = gr; c.fillRect(st.x - r * 2, st.y - r * 2, s * 3 + r * 4, r * 4);
    c.globalCompositeOperation = 'source-over';
    /* 回すと流れて見えるすじ */
    for (var k = 0; k < MARKS.length; k++) {
      var m = MARKS[k], a = m.a + st.phi, cs = Math.cos(a);
      if (cs < -0.1) continue;
      var off = Math.sin(a) * r * 0.92, al = U.clamp(cs, 0, 1) * m.k;
      c.strokeStyle = 'rgba(20,16,14,' + (al * 0.8).toFixed(3) + ')'; c.lineWidth = m.w;
      c.beginPath(); c.moveTo(st.x - ax * s * 1.5 + px * off, st.y - ay * s * 1.5 + py * off); c.lineTo(ex + px * off, ey + py * off); c.stroke();
      c.strokeStyle = 'rgba(255,230,210,' + (al * 0.25).toFixed(3) + ')'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(st.x - ax * s * 1.5 + px * (off - m.w), st.y - ay * s * 1.5 + py * (off - m.w)); c.lineTo(ex + px * (off - m.w), ey + py * (off - m.w)); c.stroke();
    }
    /* 竿のつなぎ目の輪 */
    var cl = s * 16;
    for (var q = 0; q < 2; q++) {
      var d = cl + q * s * 0.7, cx = st.x - ax * d, cy = st.y - ay * d;
      c.strokeStyle = 'rgba(15,12,11,0.7)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(cx + px * r, cy + py * r); c.lineTo(cx - px * r, cy - py * r); c.stroke();
    }
    /* 息が通る光 */
    if (P.puffs.length) {
      c.globalCompositeOperation = 'lighter';
      for (var i = 0; i < P.puffs.length; i++) {
        var pf = P.puffs[i], dd = (1 - pf.p) * (V.W - st.x + s * 4), al2 = Math.sin(pf.p * Math.PI) * 0.35 * pf.k;
        var bx = st.x - ax * dd, by = st.y - ay * dd;
        gr = c.createRadialGradient(bx, by - r * 0.3, 0, bx, by, r * 3);
        gr.addColorStop(0, 'rgba(255,240,220,' + al2.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,240,220,0)');
        c.fillStyle = gr; c.fillRect(bx - r * 3, by - r * 3, r * 6, r * 6);
      }
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
    /* 上下のふち */
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(tx - px * r, ty - py * r); c.lineTo(ex - px * r, ey - py * r); c.stroke();
  };

  /* 竿受けのローラー（竿と逆に回る）：竿が受けにのっているときだけ */
  P.drawRollers = function (c, st, ox) {
    var s = V.s, Y = GB.studio.yoke;
    if (!Y) return;
    var x = Y.x + ox, w = s * 1.25, rr = Y.rr;
    var lift = st.y - V.L.tipY;     /* 竿が持ち上がっているとき */
    for (var k = -1; k <= 1; k += 2) {
      var wx = x + k * w * 0.62, wy = Y.armY - rr * 0.1 - rr * 0.35;
      c.fillStyle = '#1f1b19'; c.beginPath(); c.arc(wx, wy, rr, 0, 6.283); c.fill();
      c.strokeStyle = '#5a514c'; c.lineWidth = 2; c.beginPath(); c.arc(wx, wy, rr - 1.5, 0, 6.283); c.stroke();
      var a0 = -st.phi * (GB.PIPE_R * s / rr);
      c.strokeStyle = 'rgba(170,160,150,0.6)'; c.lineWidth = 2;
      for (var j = 0; j < 3; j++) {
        var a = a0 + j * 2.094;
        c.beginPath(); c.moveTo(wx + Math.cos(a) * rr * 0.25, wy + Math.sin(a) * rr * 0.25); c.lineTo(wx + Math.cos(a) * rr * 0.8, wy + Math.sin(a) * rr * 0.8); c.stroke();
      }
      c.fillStyle = '#7a706a'; c.beginPath(); c.arc(wx, wy, rr * 0.2, 0, 6.283); c.fill();
    }
  };

  function rrect(c, x, y, w, h, r) { GB.studio.rr(c, x, y, w, h, r); }

  /* ---------- 色ガラスの皿（2回目から：好きな色をえらぶ） ---------- */
  var dishes = P.dishes = [];
  P.layoutDishes = function () {
    dishes.length = 0;
    var n = GB.COLORS.length;
    /* 手前の鉄のトレーに、色ガラスの皿を大きく並べる */
    var x0 = V.W * 0.05, x1 = V.portrait ? V.W * 0.95 : V.W * 0.6, w = (x1 - x0) / n;
    var r = Math.min(w * 0.44, V.H * 0.06);
    P.tray = { x0: x0 - r * 0.6, x1: x1 + r * 0.6, y: V.H * 0.935, h: r * 0.9 };
    for (var i = 0; i < n; i++) dishes.push({ i: i, x: x0 + w * (i + 0.5), y: V.H * 0.93, r: r, pop: 0 });
  };
  /* どこをさわっても、いちばん近い皿をえらぶ（ねらわなくていい） */
  P.hitDish = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < dishes.length; i++) {
      var d = dishes[i], dx = x - d.x, dy = (y - d.y) * 0.35, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  };
  P.drawDishes = function (c, alpha, t, pick) {
    if (alpha <= 0.01) return;
    c.save(); c.globalAlpha = alpha;
    /* トレー */
    var T = P.tray;
    if (T) {
      var gr0 = c.createLinearGradient(0, T.y - T.h * 0.5, 0, T.y + T.h * 0.6);
      gr0.addColorStop(0, '#3a3532'); gr0.addColorStop(0.55, '#24201e'); gr0.addColorStop(1, '#0d0b0a');
      c.fillStyle = 'rgba(0,0,0,0.45)'; rrect(c, T.x0 + 6, T.y - T.h * 0.4 + 8, T.x1 - T.x0, T.h, 8); c.fill();
      c.fillStyle = gr0; rrect(c, T.x0, T.y - T.h * 0.45, T.x1 - T.x0, T.h, 8); c.fill();
      c.fillStyle = 'rgba(255,190,130,0.25)'; c.fillRect(T.x0 + 8, T.y - T.h * 0.45, T.x1 - T.x0 - 16, 1.2);
    }
    for (var i = 0; i < dishes.length; i++) {
      var d = dishes[i], col = GB.COLORS[d.i].dish, r = d.r * (1 + d.pop * 0.12), y = d.y - d.pop * 6;
      /* 皿（鉄の浅い皿） */
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(d.x + 3, d.y + 4, r * 1.05, r * 0.32, 0, 0, 6.283); c.fill();
      c.fillStyle = '#3b3633'; c.beginPath(); c.ellipse(d.x, y, r, r * 0.3, 0, 0, 6.283); c.fill();
      c.fillStyle = '#1c1918'; c.beginPath(); c.ellipse(d.x, y - 1, r * 0.86, r * 0.24, 0, 0, 6.283); c.fill();
      /* 色ガラスのかけら（小さな山） */
      var rnd = U.rng(100 + i);
      for (var k = 0; k < 40; k++) {
        var a = rnd() * 6.283, rad = Math.sqrt(rnd()) * r * 0.75;
        var gx = d.x + Math.cos(a) * rad, gy = y - 2 + Math.sin(a) * rad * 0.26 - (1 - rad / r) * r * 0.32;
        var sz = r * (0.09 + rnd() * 0.09), sh = 0.65 + rnd() * 0.55;
        c.fillStyle = U.rgb([col[0] * sh, col[1] * sh, col[2] * sh]);
        c.beginPath(); c.moveTo(gx - sz, gy); c.lineTo(gx - sz * 0.2, gy - sz * 0.9); c.lineTo(gx + sz, gy - sz * 0.3); c.lineTo(gx + sz * 0.4, gy + sz * 0.6); c.closePath(); c.fill();
        if (rnd() < 0.35) { c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(gx - sz * 0.3, gy - sz * 0.6, sz * 0.4, sz * 0.25); }
      }
      if (pick === d.i) {
        c.globalCompositeOperation = 'lighter';
        var gr = c.createRadialGradient(d.x, y - r * 0.2, 0, d.x, y - r * 0.2, r * 1.6);
        gr.addColorStop(0, U.rgb(col, 0.35)); gr.addColorStop(1, U.rgb(col, 0));
        c.fillStyle = gr; c.fillRect(d.x - r * 1.6, y - r * 1.8, r * 3.2, r * 3.2);
        c.globalCompositeOperation = 'source-over';
      }
    }
    c.restore();
  };
})(window);
