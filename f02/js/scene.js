'use strict';
/* 夜の遊園地の池。背景は起動時に一度だけオフスクリーンへ描き、毎フレームは転送するだけ。 */
(function () {
  var Sc = FS.scene = {};
  var bg = null, fg = null, rip = null, tw = [], wheel = { x: 0, y: 0, R: 0 };
  var NST = 40, stripZ = new Float32Array(NST + 1), stripS = new Float32Array(NST + 1),
    stripX = new Float32Array(NST + 1), stripY = new Float32Array(NST + 1), stripK = new Float32Array(NST + 1);
  // 上空から見たときの水面のきらめき（世界座標の水面に置く）
  var NSP = 480, spX = new Float32Array(NSP), spZ = new Float32Array(NSP), spL = new Float32Array(NSP), spP = new Float32Array(NSP);
  (function () {
    var R = FS.rng(9090);
    for (var i = 0; i < NSP; i++) {
      var q = R();
      spX[i] = (R() - 0.5) * 150; spZ[i] = -52 + R() * 118; spL[i] = 0.35 + q * q * 1.3; spP[i] = R() * 6.28;
    }
  })();
  var B = { x: 0, y: 0, sx: 1, sy: 1, on: true, Yf: 0 };
  var JW = [[255, 70, 120], [255, 150, 70], [255, 215, 90], [80, 255, 165], [80, 220, 255], [100, 140, 255], [185, 120, 255], [255, 130, 225], [255, 255, 255]];
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  Sc.rgba = rgba;

  function glowDot(c, x, y, r, col, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.4, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  Sc.build = function (L) {
    var W = L.W, H = L.H, ms = L.ms, hz = L.hz, pb = L.pb, u = H / 1024, R = FS.rng(20261203);
    var i, k, x, y, g;
    FS.free(bg); FS.free(fg);
    bg = FS.mk(W * ms, H * ms);
    var c = bg.getContext('2d');
    c.setTransform(ms, 0, 0, ms, 0, 0);
    tw.length = 0;

    // ---- 夜空 ----
    g = c.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#030716'); g.addColorStop(0.4, '#081030'); g.addColorStop(0.78, '#151a46'); g.addColorStop(1, '#2a2158');
    c.fillStyle = g; c.fillRect(0, 0, W, hz + 2);
    c.globalCompositeOperation = 'lighter';
    glowDot(c, W * 0.78, hz - 40 * u, W * 0.42, [150, 70, 170], 0.22);
    glowDot(c, W * 0.2, hz - 20 * u, W * 0.36, [60, 110, 200], 0.2);
    glowDot(c, W * 0.5, hz, W * 0.3, [200, 120, 90], 0.1);
    c.globalCompositeOperation = 'source-over';
    for (i = 0; i < 170; i++) {
      x = R() * W; y = Math.pow(R(), 1.5) * hz * 0.8;
      var sr = 0.5 + R() * 0.9;
      c.fillStyle = 'rgba(' + (200 + R() * 55 | 0) + ',' + (210 + R() * 45 | 0) + ',255,' + (0.15 + R() * 0.6).toFixed(2) + ')';
      c.beginPath(); c.arc(x, y, sr * u, 0, 6.2832); c.fill();
      if (R() < 0.16) tw.push({ x: x, y: y, c: 8, sp: 1 + R() * 2.5, ph: R() * 6.28, s: 1.6 * u });
    }
    // 月
    var mx = W * 0.13, my = H * 0.12, mr = 30 * u;
    c.globalCompositeOperation = 'lighter';
    glowDot(c, mx, my, mr * 5, [190, 205, 255], 0.16);
    c.globalCompositeOperation = 'source-over';
    var mc = FS.mk(mr * 3 * ms, mr * 3 * ms), m2 = mc.getContext('2d');
    m2.setTransform(ms, 0, 0, ms, 0, 0);
    g = m2.createRadialGradient(mr * 1.3, mr * 1.3, mr * 0.2, mr * 1.5, mr * 1.5, mr);
    g.addColorStop(0, '#fffbe6'); g.addColorStop(1, '#f1e3b0');
    m2.fillStyle = g; m2.beginPath(); m2.arc(mr * 1.5, mr * 1.5, mr, 0, 6.2832); m2.fill();
    m2.globalCompositeOperation = 'destination-out';
    m2.beginPath(); m2.arc(mr * 1.5 + mr * 0.52, mr * 1.5 - mr * 0.2, mr * 0.92, 0, 6.2832); m2.fill();
    c.drawImage(mc, mx - mr * 1.5, my - mr * 1.5, mr * 3, mr * 3);

    // ---- 光のじゅうたんの丘 ----
    function hillY(px) {
      var q = px / W;
      return hz - u * (92 + 46 * Math.sin(q * 3.3 + 0.4) + 20 * Math.sin(q * 8.1 + 2.1) + 62 * FS.sstep((q - 0.5) / 0.4));
    }
    c.fillStyle = '#060a1c';
    c.beginPath(); c.moveTo(0, hz + 2);
    for (x = 0; x <= W + 8; x += 8) c.lineTo(x, hillY(x));
    c.lineTo(W, hz + 2); c.closePath(); c.fill();

    var nd = Math.round(5600 * (W * H) / (1366 * 1024));
    var groups = [[], [], [], [], [], [], [], [], []];
    for (i = 0; i < nd; i++) {
      x = R() * W;
      var top = hillY(x) + 7 * u;
      y = top + Math.pow(R(), 0.85) * (hz - 12 * u - top);
      var f = Math.sin(x * 0.0052 / u + y * 0.021 / u) + Math.sin(x * 0.0121 / u - y * 0.033 / u + 2) + Math.sin(x * 0.0031 / u + 4.2);
      var ci = ((Math.floor(f * 1.6 + 5) % 8) + 8) % 8;
      if (R() < 0.05) ci = 8;
      groups[ci].push(x, y, 0.55 + R() * 0.9, 0.45 + R() * 0.55);
      if (R() < 0.013) tw.push({ x: x, y: y, c: ci, sp: 1.2 + R() * 3, ph: R() * 6.28, s: 2 * u });
    }
    for (k = 0; k < 9; k++) {
      var arr = groups[k];
      c.fillStyle = rgba(JW[k], 1);
      for (i = 0; i < arr.length; i += 4) {
        c.globalAlpha = arr[i + 3];
        var ds = arr[i + 2] * 1.5 * u;
        c.fillRect(arr[i] - ds / 2, arr[i + 1] - ds / 2, ds, ds);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter';
    for (k = 0; k < 8; k++) {
      arr = groups[k];
      for (i = 0; i < arr.length; i += 4 * 26) glowDot(c, arr[i], arr[i + 1], 34 * u, JW[k], 0.11);
    }
    c.globalCompositeOperation = 'source-over';

    // ---- ジェットコースター（左奥）----
    function trackY(s) {
      var lift = FS.sstep(s / 0.55) * (1 - FS.sstep((s - 0.55) / 0.22) * 0.86);
      var hump = s > 0.78 ? Math.sin((s - 0.78) / 0.22 * Math.PI) * 0.22 : 0;
      return 46 + 250 * lift + 250 * hump;
    }
    c.strokeStyle = '#121938'; c.lineWidth = 1;
    c.beginPath();
    for (i = 0; i <= 26; i++) {
      var s0 = i / 26; x = W * 0.38 * s0 - 6;
      c.moveTo(x, hz - u * trackY(s0)); c.lineTo(x, hz - 4 * u);
      if (i < 26) { c.moveTo(x, hz - u * trackY(s0)); c.lineTo(W * 0.38 * (i + 1) / 26 - 6, hz - u * trackY((i + 1) / 26) * 0.55); }
    }
    c.stroke();
    c.strokeStyle = '#1e2858'; c.lineWidth = 2.4 * u; c.lineJoin = 'round';
    c.beginPath();
    for (i = 0; i <= 120; i++) { s0 = i / 120; x = W * 0.38 * s0 - 6; y = hz - u * trackY(s0); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,200,120,0.1)'; c.lineWidth = 7 * u; c.stroke();
    for (i = 0; i <= 150; i++) {
      s0 = i / 150; x = W * 0.38 * s0 - 6; y = hz - u * trackY(s0);
      c.fillStyle = 'rgba(255,226,165,0.95)'; c.fillRect(x - 0.8 * u, y - 0.8 * u, 1.6 * u, 1.6 * u);
      if (i % 9 === 4) tw.push({ x: x, y: y, c: 2, sp: 2 + R() * 2, ph: R() * 6.28, s: 2.2 * u });
    }
    c.globalCompositeOperation = 'source-over';

    // ---- 観覧車（右奥）----
    var wx = W * 0.805, wR = 108 * u, wy = hillY(wx) - wR - 34 * u;
    wheel.x = wx; wheel.y = wy; wheel.R = wR; wheel.u = u;
    c.lineCap = 'round';
    c.strokeStyle = '#161d42'; c.lineWidth = 5 * u;
    c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx - wR * 0.5, hillY(wx) + 10 * u); c.moveTo(wx, wy); c.lineTo(wx + wR * 0.5, hillY(wx) + 10 * u); c.stroke();
    c.strokeStyle = '#2a3468'; c.lineWidth = 1.6 * u;
    c.beginPath(); c.arc(wx, wy, wR, 0, 6.2832); c.moveTo(wx + wR * 0.9, wy); c.arc(wx, wy, wR * 0.9, 0, 6.2832); c.stroke();
    c.strokeStyle = '#1c2450'; c.lineWidth = 0.8 * u;
    c.beginPath();
    for (i = 0; i < 40; i++) { var wa = i / 40 * 6.2832; c.moveTo(wx, wy); c.lineTo(wx + Math.cos(wa) * wR, wy + Math.sin(wa) * wR); }
    c.stroke();
    for (i = 0; i < 32; i++) {
      wa = i / 32 * 6.2832 + 0.05;
      var gx = wx + Math.cos(wa) * wR, gy = wy + Math.sin(wa) * wR + 4 * u;
      c.fillStyle = rgba(JW[i % 8], 0.85);
      c.beginPath(); c.arc(gx, gy, 3.1 * u, 0, 6.2832); c.fill();
    }
    c.globalCompositeOperation = 'lighter';
    glowDot(c, wx, wy, wR * 1.5, [150, 120, 255], 0.16);
    // 映り込み用に、静止した LED を薄く焼き込む
    for (i = 0; i < 40; i++) {
      wa = i / 40 * 6.2832;
      c.strokeStyle = rgba(JW[(i / 5 | 0) % 8], 0.4); c.lineWidth = 1 * u;
      c.beginPath(); c.moveTo(wx + Math.cos(wa) * wR * 0.1, wy + Math.sin(wa) * wR * 0.1); c.lineTo(wx + Math.cos(wa) * wR * 0.96, wy + Math.sin(wa) * wR * 0.96); c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#39447e'; c.beginPath(); c.arc(wx, wy, 6 * u, 0, 6.2832); c.fill();

    // ---- イルミネーションの木（向こう岸）----
    function tree(tx, ty, th, col) {
      var dots = [];
      function br(x1, y1, ang, len, depth, w) {
        var x2 = x1 + Math.sin(ang) * len, y2 = y1 - Math.cos(ang) * len;
        c.strokeStyle = '#0a0d1c'; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
        var n = Math.max(2, (len / (2.6 * u)) | 0);
        for (var q = 0; q <= n; q++) dots.push(x1 + (x2 - x1) * q / n + (R() - 0.5) * 1.6 * u, y1 + (y2 - y1) * q / n + (R() - 0.5) * 1.6 * u);
        if (depth > 0) {
          var nb = R() < 0.45 ? 3 : 2;
          for (var b = 0; b < nb; b++) br(x2, y2, ang + (b - (nb - 1) / 2) * 0.62 + (R() - 0.5) * 0.5, len * (0.62 + R() * 0.16), depth - 1, w * 0.66);
        }
      }
      br(tx, ty, (R() - 0.5) * 0.12, th * 0.36, 4, 2.6 * u);
      c.globalCompositeOperation = 'lighter';
      glowDot(c, tx, ty - th * 0.62, th * 0.62, col, 0.2);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = rgba(col, 1);
      for (var q2 = 0; q2 < dots.length; q2 += 2) {
        c.globalAlpha = 0.55 + R() * 0.45;
        c.fillRect(dots[q2] - 0.7 * u, dots[q2 + 1] - 0.7 * u, 1.4 * u, 1.4 * u);
        if (R() < 0.012) tw.push({ x: dots[q2], y: dots[q2 + 1], c: 8, sp: 1.5 + R() * 3, ph: R() * 6.28, s: 2.2 * u });
      }
      c.globalAlpha = 1;
    }
    function cone(tx, ty, th, col) {
      var hw = th * 0.24;
      c.fillStyle = '#080b18';
      c.beginPath(); c.moveTo(tx, ty - th); c.lineTo(tx + hw, ty); c.lineTo(tx - hw, ty); c.closePath(); c.fill();
      c.globalCompositeOperation = 'lighter';
      glowDot(c, tx, ty - th * 0.45, th * 0.6, col, 0.2);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = rgba(col, 1);
      var rows = Math.round(th / (3.4 * u));
      for (var r0 = 0; r0 < rows; r0++) {
        var v = r0 / rows, yy = ty - th * (1 - v), ww = hw * v;
        var n = Math.max(1, Math.round(ww / (1.7 * u)));
        for (var q = 0; q <= n; q++) {
          var xx = tx - ww + 2 * ww * q / n + Math.sin(r0 * 1.7 + q) * 0.8 * u;
          c.globalAlpha = 0.5 + R() * 0.5;
          c.fillRect(xx - 0.65 * u, yy + (q / n - 0.5) * 2.4 * u, 1.3 * u, 1.3 * u);
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'lighter';
      glowDot(c, tx, ty - th, 9 * u, [255, 245, 200], 0.9);
      c.globalCompositeOperation = 'source-over';
      tw.push({ x: tx, y: ty - th, c: 2, sp: 2.4, ph: R() * 6.28, s: 3.4 * u });
    }
    var nt = Math.max(9, Math.round(W / 92));
    for (i = 0; i < nt; i++) {
      x = (i + 0.5 + (R() - 0.5) * 0.4) * W / nt;
      tree(x, hz - 5 * u, u * (78 + R() * 62), JW[(i * 3 + 1) % 8]);
      if (i % 2 === 0) cone(x + W / nt * 0.5, hz - 6 * u, u * (44 + R() * 26), i % 4 === 0 ? [255, 236, 190] : [255, 170, 220]);
    }

    // ---- 向こう岸の歩道・街灯・見物の人かげ ----
    g = c.createLinearGradient(0, hz - 9 * u, 0, hz + 1);
    g.addColorStop(0, '#272d58'); g.addColorStop(1, '#0c1028');
    c.fillStyle = g; c.fillRect(0, hz - 8 * u, W, 9 * u);
    c.fillStyle = '#060814';
    for (x = 4 * u; x < W; x += (7 + R() * 9) * u) {
      if (R() < 0.3) { x += 30 * u * R(); continue; }
      var hr = (2.4 + R() * 1.1) * u, hh = (9 + R() * 7) * u;
      c.beginPath(); c.arc(x, hz - 7 * u - hh, hr, 0, 6.2832); c.fill();
      c.fillRect(x - hr * 1.15, hz - 7 * u - hh + hr * 0.6, hr * 2.3, hh);
    }
    c.fillStyle = '#0c1028'; c.fillRect(0, hz - 7 * u, W, 8 * u);
    var nl = Math.round(W / (105 * u));
    for (i = 0; i < nl; i++) {
      x = (i + 0.5) * W / nl;
      c.fillStyle = '#0d1126'; c.fillRect(x - 0.9 * u, hz - 36 * u, 1.8 * u, 30 * u);
      c.globalCompositeOperation = 'lighter';
      glowDot(c, x, hz - 37 * u, 20 * u, [255, 210, 140], 0.55);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(x, hz - 37 * u, 2.2 * u, 0, 6.2832); c.fill();
    }
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(120,235,255,0.14)'; c.fillRect(0, hz - 4.5 * u, W, 6 * u);
    c.fillStyle = 'rgba(150,240,255,0.8)'; c.fillRect(0, hz - 2 * u, W, 1.3 * u);
    c.globalCompositeOperation = 'source-over';

    // ---- 池: 背景の光がたてに伸びて映る ----
    var ph = pb - hz + 4;
    var tmp = FS.mk(W * ms, ph * ms), tc = tmp.getContext('2d');
    tc.setTransform(1, 0, 0, -1, 0, tmp.height);
    tc.drawImage(bg, 0, (hz - ph) * ms, W * ms, ph * ms, 0, 0, tmp.width, tmp.height);
    g = c.createLinearGradient(0, hz, 0, pb);
    g.addColorStop(0, '#0d1638'); g.addColorStop(0.35, '#081028'); g.addColorStop(1, '#040816');
    c.fillStyle = g; c.fillRect(0, hz, W, H - hz);
    c.globalCompositeOperation = 'lighter';
    for (k = 0; k < 10; k++) {
      c.globalAlpha = 0.085;
      c.drawImage(tmp, (R() - 0.5) * 2 * u, hz + 1 + k * 2.4 * u, W, ph * (1 + k * 0.04));
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    g = c.createLinearGradient(0, hz, 0, pb);
    g.addColorStop(0, 'rgba(3,6,20,0)'); g.addColorStop(1, 'rgba(3,6,20,0.5)');
    c.fillStyle = g; c.fillRect(0, hz, W, pb - hz);
    c.fillStyle = '#05070f'; c.fillRect(0, pb, W, H - pb);
    FS.free(tmp); FS.free(mc);

    buildFg(L);
    buildRipple();

    // 池の帯ごとの奥行き（正面のカメラで測る）: カメラが動いたら、帯をその奥行きの所へ置きなおす
    var Cam = FS.cam, gp;
    var sh = (pb - hz + 2) / NST;
    for (i = 0; i <= NST; i++) {
      gp = Cam.ground(L.cx, hz + i * sh);
      stripZ[i] = gp ? gp.z : 400;
      stripS[i] = Cam.proj(0, 0, stripZ[i]);
    }
    L.zFar = stripZ[0];
    gp = Cam.ground(L.cx, pb); L.zNear = gp ? gp.z : -40;
    L.sFar = Cam.proj(0, 0, L.zFar);
    Cam.proj(0, 10, L.zFar); L.hFar10 = hz - Cam.Y;
    Cam.proj(0, 0, L.zNear - 6); L.yDeck0 = Cam.Y;     // デッキ（見ている人の足もと）の目安
  };

  // ---- 手前のデッキ（石の縁・ぬれた床・足もと灯）----
  function buildFg(L) {
    var W = L.W, H = L.H, ms = L.ms, pb = L.pb, u = H / 1024, R = FS.rng(77);
    var top = 30;
    fg = FS.mk(W * ms, (H - pb + top) * ms);
    var c = fg.getContext('2d'), g, x, i;
    c.setTransform(ms, 0, 0, ms, 0, (top - pb) * ms);
    g = c.createLinearGradient(0, pb - top, 0, pb - 4);
    g.addColorStop(0, 'rgba(2,4,12,0)'); g.addColorStop(1, 'rgba(2,4,12,0.75)');
    c.fillStyle = g; c.fillRect(0, pb - top, W, top);
    // 床
    g = c.createLinearGradient(0, pb + 8 * u, 0, H);
    g.addColorStop(0, '#1b1f33'); g.addColorStop(0.5, '#131626'); g.addColorStop(1, '#0a0c16');
    c.fillStyle = g; c.fillRect(0, pb + 6 * u, W, H - pb);
    c.strokeStyle = 'rgba(0,0,0,0.42)'; c.lineWidth = 1.2;
    c.beginPath();
    var vpY = L.hz - 60 * u, floorTop = pb + 12 * u;
    for (i = -14; i <= 14; i++) {
      var xb = L.cx + i * 150 * u;
      var xt = L.cx + (xb - L.cx) * (floorTop - vpY) / (H - vpY);
      c.moveTo(xt, floorTop); c.lineTo(xb, H);
    }
    for (i = 1; i < 5; i++) { var yy = floorTop + (H - floorTop) * Math.pow(i / 5, 1.5); c.moveTo(0, yy); c.lineTo(W, yy); }
    c.stroke();
    // ぬれた床のにぶい照り
    c.globalCompositeOperation = 'lighter';
    for (i = 0; i < 46; i++) {
      x = R() * W; var y = floorTop + R() * (H - floorTop), w = (30 + R() * 120) * u;
      c.fillStyle = 'rgba(120,150,220,' + (0.012 + R() * 0.03).toFixed(3) + ')';
      c.fillRect(x - w / 2, y, w, 1 + R() * 2);
    }
    c.globalCompositeOperation = 'source-over';
    // 石の縁
    g = c.createLinearGradient(0, pb - 7 * u, 0, pb + 13 * u);
    g.addColorStop(0, '#666d8a'); g.addColorStop(0.25, '#4a5070'); g.addColorStop(0.6, '#2a2f47'); g.addColorStop(1, '#10121d');
    c.fillStyle = g; c.fillRect(0, pb - 7 * u, W, 20 * u);
    c.fillStyle = 'rgba(205,220,255,0.38)'; c.fillRect(0, pb - 7 * u, W, 1.2);
    c.fillStyle = 'rgba(0,0,0,0.35)';
    for (x = (R() * 60) * u; x < W; x += 132 * u) c.fillRect(x, pb - 6 * u, 1.3, 18 * u);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(0, pb + 12 * u, W, 3 * u);
    // 足もと灯
    for (i = 0; i < 2; i++) {
      x = i ? W - 62 * u : 62 * u;
      var by = pb + 62 * u;
      c.globalCompositeOperation = 'lighter';
      c.save(); c.translate(x, by + 4 * u); c.scale(1, 0.32);
      glowDot(c, 0, 0, 150 * u, [255, 196, 120], 0.34);
      c.restore();
      glowDot(c, x, by - 52 * u, 46 * u, [255, 205, 140], 0.4);
      c.globalCompositeOperation = 'source-over';
      g = c.createLinearGradient(x - 7 * u, 0, x + 7 * u, 0);
      g.addColorStop(0, '#0d0f1a'); g.addColorStop(0.45, '#3c4258'); g.addColorStop(1, '#0a0b14');
      c.fillStyle = g; c.fillRect(x - 6 * u, by - 44 * u, 12 * u, 46 * u);
      c.fillStyle = '#0a0b14'; c.fillRect(x - 9 * u, by, 18 * u, 4 * u);
      g = c.createLinearGradient(x - 7 * u, 0, x + 7 * u, 0);
      g.addColorStop(0, '#f0b868'); g.addColorStop(0.5, '#fff6dc'); g.addColorStop(1, '#e8a85c');
      c.fillStyle = g; c.fillRect(x - 6.5 * u, by - 62 * u, 13 * u, 18 * u);
      c.fillStyle = '#1a1c2a'; c.fillRect(x - 8 * u, by - 66 * u, 16 * u, 5 * u);
    }
  }

  // ---- さざ波のきらめき（手前ほど大きく見える）----
  function buildRipple() {
    var tw_ = 512, th = 256, s = 1.5, R = FS.rng(4242);
    if (rip) return;
    rip = FS.mk(tw_ * s, th * s);
    var c = rip.getContext('2d');
    c.setTransform(s, 0, 0, s, 0, 0);
    for (var i = 0; i < 620; i++) {
      var v = Math.pow(R(), 0.8), sc = 0.35 + 1.9 * v;
      var w = (5 + R() * 24) * sc, h = (0.5 + R() * 0.8) * sc, x = R() * tw_, y = 2 + v * (th - 6);
      c.fillStyle = 'rgba(185,212,255,' + (0.05 + R() * 0.2).toFixed(3) + ')';
      for (var q = -1; q <= 1; q++) { c.beginPath(); c.ellipse(x + q * tw_, y, w / 2, h / 2, 0, 0, 6.2832); c.fill(); }
    }
  }

  Sc.drawBack = function (ctx, L, t) {
    var W = L.W, H = L.H, ms = L.ms, hz = L.hz, pb = L.pb, u = H / 1024, Wt = FS.water, Cam = FS.cam, i, g;
    var rest = Cam.atRest, pm = Cam.pm;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    // ---- 空と遠景: 向こう岸の線が映る所へ、平行移動と拡大だけで合わせる ----
    var sF = Cam.proj(0, 0, L.zFar), Yf = Cam.Y, Xf = Cam.X;
    if (sF > 0) {
      Cam.proj(0, 10, L.zFar);
      B.sx = rest ? 1 : Math.max(1, sF / L.sFar);
      B.sy = rest ? 1 : FS.clamp((Yf - Cam.Y) / L.hFar10, 0.3, 3);
      B.x = rest ? 0 : Xf - L.cx * B.sx; B.y = rest ? 0 : Yf - hz * B.sy;
    } else Yf = -1;
    if (rest) Yf = hz;
    B.on = Yf > 0; B.Yf = Yf;
    if (B.on) {
      if (rest) ctx.drawImage(bg, 0, 0, W * ms, hz * ms, 0, 0, W, hz);
      else {
        if (B.y > 0 || B.x > 0 || B.x + W * B.sx < W) { ctx.fillStyle = '#030716'; ctx.fillRect(0, 0, W, Math.min(H, Yf + 1)); }
        ctx.drawImage(bg, 0, 0, W * ms, hz * ms, B.x, B.y, W * B.sx, hz * B.sy);
      }
    }

    // ---- 池 ----
    var wTop = B.on ? Math.max(0, Yf) : 0;
    var ag = Math.min(1, Wt.land / 1800), sh = (pb - hz + 2) / NST;
    var Yn = pb;
    if (!rest) {
      var sN = Cam.proj(0, 0, L.zNear); Yn = sN > 0 ? Cam.Y : H;
      // 上空から見た水面の地の色
      g = ctx.createLinearGradient(0, wTop, 0, H);
      g.addColorStop(0, '#0b1434'); g.addColorStop(1, '#050a1d');
      ctx.fillStyle = g; ctx.fillRect(0, wTop, W, H - wTop);
      for (i = 0; i <= NST; i++) {
        stripK[i] = Cam.proj(0, 0, stripZ[i]) / stripS[i];
        stripX[i] = Cam.X; stripY[i] = Cam.Y;
      }
    }
    // 正面の絵（映り込み）: 細い帯ごとに少しずつずらして、ゆらす
    if (pm > 0.002) {
      ctx.globalAlpha = pm;
      for (i = 0; i < NST; i++) {
        var sy = hz + i * sh, v = i / NST;
        var amp = (0.35 + 2.4 * v) * (0.55 + 1.6 * ag) * u;
        var ox = Math.sin(t * 1.25 + i * 0.83) * amp + Math.sin(t * 2.1 - i * 0.37) * amp * 0.6;
        if (rest) { ctx.drawImage(bg, 0, sy * ms, W * ms, sh * ms, ox - 5, sy, W + 10, sh + 0.5); continue; }
        var k = stripK[i], dh = stripY[i + 1] - stripY[i];
        if (k <= 0 || stripK[i + 1] <= 0 || dh <= 0 || stripY[i + 1] < 0 || stripY[i] > H) continue;
        ctx.drawImage(bg, 0, sy * ms, W * ms, sh * ms, stripX[i] + (ox - 5 - L.cx) * k, stripY[i], (W + 10) * k, dh + 0.5);
      }
      ctx.globalAlpha = 1;
    }

    ctx.globalCompositeOperation = 'lighter';
    var lum = Wt.lum;
    if (!rest && pm < 0.998) {
      // 上空から: 噴水の光が水面をそめる
      if (lum > 0.01) {
        var s0 = Cam.proj(0, 0, 0);
        if (s0 > 0) {
          var rr = 44 * s0, fl = Math.max(0.15, Math.min(1, Cam.y * s0 / Cam.f));
          ctx.save(); ctx.translate(Cam.X, Cam.Y); ctx.scale(1, fl);
          g = ctx.createRadialGradient(0, 0, 0, 0, 0, rr);
          g.addColorStop(0, rgba(Wt.rgb, 0.32 * lum * (1 - pm))); g.addColorStop(0.55, rgba(Wt.rgb, 0.1 * lum * (1 - pm))); g.addColorStop(1, rgba(Wt.rgb, 0));
          ctx.fillStyle = g; ctx.fillRect(-rr, -rr, rr * 2, rr * 2);
          ctx.restore();
        }
      }
      // 水面のきらめき（世界の水面に置いてあるので、カメラが動くと流れて見える）
      ctx.lineWidth = Math.max(1, 1.3 * u); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgb(185,212,255)';
      for (var gi = 0; gi < 3; gi++) {
        ctx.globalAlpha = (1 - pm) * (0.08 + 0.08 * Math.sin(t * 1.7 + gi * 2.1) + 0.12 * ag + 0.08 * lum);
        ctx.beginPath();
        for (i = gi; i < NSP; i += 3) {
          var x = spX[i] + Math.sin(t * 0.35 + spP[i]) * 0.9, z = spZ[i];
          var s1 = Cam.proj(x, 0, z);
          if (s1 <= 0) continue;
          var x1 = Cam.X, y1 = Cam.Y;
          if (y1 < wTop || y1 > H + 4 || x1 < -40 || x1 > W + 40) continue;
          Cam.proj(x + spL[i], 0, z);
          ctx.moveTo(x1, y1); ctx.lineTo(Cam.X, Cam.Y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 噴水の光で夜空がほんのり染まる
    if (lum > 0.01 && B.on) {
      if (Cam.proj(0, 12, 0) > 0) {
        var gx = Cam.X, gy = Cam.Y;
        g = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.6 * B.sx);
        g.addColorStop(0, rgba(Wt.rgb, 0.2 * lum)); g.addColorStop(0.5, rgba(Wt.rgb, 0.07 * lum)); g.addColorStop(1, rgba(Wt.rgb, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.min(H, Yf));
      }
    }
    if (B.on && Yf > 2) {
      if (!rest) ctx.setTransform(ms * B.sx, 0, 0, ms * B.sy, ms * B.x, ms * B.y);
      // 観覧車の LED（ゆっくり色が回る）
      var wx = wheel.x, wy = wheel.y, wR = wheel.R;
      ctx.lineWidth = 1.3 * u; ctx.lineCap = 'butt';
      var rot = t * 0.02;
      for (var s = 0; s < 8; s++) {
        ctx.strokeStyle = FS.PAL[FS.hueIdx(s * 45 + t * 24)].solid;
        ctx.globalAlpha = 0.62 + 0.25 * Math.sin(t * 1.7 + s);
        ctx.beginPath();
        for (var kk = 0; kk < 5; kk++) {
          var a = (s * 5 + kk) / 40 * 6.2832 + rot, ca = Math.cos(a), sa = Math.sin(a);
          ctx.moveTo(wx + ca * wR * 0.1, wy + sa * wR * 0.1); ctx.lineTo(wx + ca * wR * 0.96, wy + sa * wR * 0.96);
        }
        ctx.stroke();
      }
      // またたき
      ctx.fillStyle = '#ffffff';
      for (i = 0; i < tw.length; i++) {
        var p = tw[i], sv = Math.sin(t * p.sp + p.ph);
        if (sv < 0.7) continue;
        ctx.globalAlpha = (sv - 0.7) / 0.3 * 0.95;
        ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        ctx.fillRect(p.x - p.s * 1.4, p.y - p.s * 0.18, p.s * 2.8, p.s * 0.36);
        ctx.fillRect(p.x - p.s * 0.18, p.y - p.s * 1.4, p.s * 0.36, p.s * 2.8);
      }
      if (!rest) ctx.setTransform(ms, 0, 0, ms, 0, 0);
    }
    // さざ波のきらめき（正面の絵）
    if (pm > 0.002) {
      var top = rest ? hz + 2 : Math.max(wTop, -1e4), bot = rest ? pb : Math.min(H, Yn);
      if (bot > top + 2) {
        for (var ly = 0; ly < 2; ly++) {
          var tile = 512 * u * (ly ? 1.37 : 1), off = (t * (ly ? -9 : 14) * u) % tile;
          if (off > 0) off -= tile;
          ctx.globalAlpha = (ly ? 0.5 : 0.75) * (0.4 + 0.6 * ag + 0.35 * lum) * pm;
          for (var xx = off; xx < W; xx += tile) ctx.drawImage(rip, xx, top, tile, bot - top);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  // 手前のデッキ（カメラが上がると下へ消え、地上にもどると現れる）
  Sc.drawFront = function (ctx, L) {
    var dy = L.deckDy || 0;
    if (dy > L.H - L.pb + 30) return;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.drawImage(fg, 0, L.pb - 30 + dy, L.W, L.H - L.pb + 30);
  };

  // 噴水の光がデッキと機械をうっすら照らす
  Sc.drawSpill = function (ctx, L) {
    var lum = FS.water.lum, dy = L.deckDy || 0;
    if (lum < 0.01 || dy > L.H - L.pb) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(0, dy);
    var g = ctx.createLinearGradient(0, L.pb - 8, 0, L.H);
    g.addColorStop(0, rgba(FS.water.rgb, 0.2 * lum)); g.addColorStop(0.3, rgba(FS.water.rgb, 0.07 * lum)); g.addColorStop(1, rgba(FS.water.rgb, 0.015 * lum));
    ctx.fillStyle = g; ctx.fillRect(0, L.pb - 8, L.W, L.H - L.pb + 8);
    ctx.translate(0, -dy);
    ctx.globalCompositeOperation = 'source-over';
  };
})();
