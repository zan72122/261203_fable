/* パラバルーン — 運動会の園庭（背景）。起動時に一度だけ別キャンバスへ描いておく */
(function (g) {
  'use strict';
  var PB = g.PB, cam = PB.cam;
  var Scene = PB.Scene = { bg: null, W: 0, H: 0 };
  var o = [0, 0, 0];

  function P(x, y, z) { cam.project(x, y, z, o); return [o[0], o[1], cam.f / o[2]]; }

  /* 地面上の点 (x,y) に立つ「立て看板」。fn の中ではメートル単位・上が+で描ける */
  function bb(c, x, y, fn) {
    var p = P(x, y, 0);
    c.save(); c.translate(p[0], p[1]); c.scale(p[2], -p[2]);
    fn(c); c.restore();
  }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }

  function cloud(c, cx, cy, w, h, rnd, a) {
    var i, n = 16;
    for (i = 1; i < n - 1; i++) {
      var t = i / (n - 1), x = cx + (t - 0.5) * w + (rnd() - 0.5) * w * 0.12;
      var bump = Math.sin(t * Math.PI), r = h * (0.25 + 0.75 * bump) * (0.75 + rnd() * 0.45);
      var y = cy - r * 0.55 - bump * h * 0.25 * rnd();
      var gr = c.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.05, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,' + (0.95 * a) + ')');
      gr.addColorStop(0.55, 'rgba(250,252,255,' + (0.62 * a) + ')');
      gr.addColorStop(1, 'rgba(235,244,255,0)');
      c.fillStyle = gr; circ(c, x, y, r);
    }
  }

  function tree(c, h, rnd, kind) {
    var cols = kind === 1 ? ['#b98a22', '#e3b93a', '#f4d96a'] : kind === 2 ? ['#a8502e', '#d0703a', '#eb9a56'] :
               kind === 3 ? ['#3f7f46', '#62a85a', '#93cf7c'] : ['#2f6b3c', '#4c9450', '#7fc070'];
    var tw = h * 0.055;
    c.fillStyle = '#7b5d44';
    c.beginPath(); c.moveTo(-tw * 1.3, 0); c.lineTo(-tw * 0.7, h * 0.55); c.lineTo(tw * 0.7, h * 0.55); c.lineTo(tw * 1.3, 0); c.fill();
    c.fillStyle = 'rgba(40,20,20,0.25)';
    c.beginPath(); c.moveTo(tw * 0.2, 0); c.lineTo(tw * 0.1, h * 0.55); c.lineTo(tw * 0.7, h * 0.55); c.lineTo(tw * 1.3, 0); c.fill();
    var R = h * 0.34, cy = h * 0.66, i, blobs = [];
    for (i = 0; i < 11; i++) {
      var a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.75;
      blobs.push([Math.cos(a) * d * 1.15, cy + Math.sin(a) * d * 0.9, R * (0.38 + rnd() * 0.3)]);
    }
    c.fillStyle = cols[0]; for (i = 0; i < blobs.length; i++) circ(c, blobs[i][0] + R * 0.06, blobs[i][1] - R * 0.08, blobs[i][2]);
    c.fillStyle = cols[1]; for (i = 0; i < blobs.length; i++) circ(c, blobs[i][0] - R * 0.05, blobs[i][1] + R * 0.06, blobs[i][2] * 0.86);
    c.fillStyle = cols[2]; c.globalAlpha = 0.75;
    for (i = 0; i < blobs.length; i += 2) circ(c, blobs[i][0] - R * 0.16, blobs[i][1] + R * 0.18, blobs[i][2] * 0.5);
    c.globalAlpha = 1;
  }

  function person(c, h, rnd, sit) {
    var shirts = ['#e9eef4', '#f4d9de', '#cfe3f2', '#f6ecc6', '#d8ecd4', '#e8d8f0', '#f2f2f2', '#c5d3e6', '#f7c9b0', '#b8c9d9'];
    var pants = ['#4a5568', '#6b7a8f', '#7c6f64', '#3d4a66', '#8a8f99'];
    var skin = ['#f3d2b5', '#ecc4a2', '#f6dcc4'][(rnd() * 3) | 0];
    var hair = ['#2b2320', '#3a2c24', '#4a3828', '#1f1b1b'][(rnd() * 4) | 0];
    var bw = h * 0.15, hh = sit ? h * 0.55 : h;
    if (!sit) { c.fillStyle = pants[(rnd() * 5) | 0]; rrect(c, -bw * 0.8, 0, bw * 1.6, h * 0.5, bw * 0.3); c.fill(); }
    c.fillStyle = shirts[(rnd() * shirts.length) | 0];
    rrect(c, -bw, hh - h * 0.56, bw * 2, h * 0.42, bw * 0.7); c.fill();
    c.fillStyle = skin; circ(c, 0, hh - h * 0.07, h * 0.075);
    c.fillStyle = hair; c.beginPath(); c.arc(0, hh - h * 0.06, h * 0.08, 0.1, Math.PI - 0.1); c.fill();
    var r = rnd();
    if (r < 0.22) {            // ぼうし
      c.fillStyle = ['#f3ead2', '#fff', '#e8c9a0', '#bcd3ea'][(rnd() * 4) | 0];
      c.beginPath(); c.ellipse(0, hh - h * 0.02, h * 0.13, h * 0.025, 0, 0, 6.283); c.fill();
      c.beginPath(); c.arc(0, hh - h * 0.02, h * 0.075, 0, Math.PI); c.fill();
    }
  }

  function tent(c, w) {
    var eave = 2.15, top = 3.35, i;
    c.fillStyle = 'rgba(60,60,80,0.28)'; c.fillRect(-w / 2 + 0.1, 0, w - 0.2, eave);       // 中のかげ
    c.fillStyle = '#b9bfc8';
    for (i = 0; i <= 2; i++) c.fillRect(-w / 2 + i * w / 2 - 0.04, 0, 0.08, eave);
    c.fillStyle = '#fbfbf8';
    c.beginPath(); c.moveTo(-w / 2 - 0.15, eave); c.lineTo(-w * 0.2, top); c.lineTo(w * 0.2, top); c.lineTo(w / 2 + 0.15, eave); c.closePath(); c.fill();
    c.fillStyle = 'rgba(120,140,170,0.20)';
    c.beginPath(); c.moveTo(0.1, eave); c.lineTo(w * 0.05, top); c.lineTo(w * 0.2, top); c.lineTo(w / 2 + 0.15, eave); c.closePath(); c.fill();
    c.fillStyle = '#f4f4ef'; c.fillRect(-w / 2 - 0.15, eave - 0.32, w + 0.3, 0.34);
    c.fillStyle = 'rgba(110,130,160,0.25)'; c.fillRect(-w / 2 - 0.15, eave - 0.32, w + 0.3, 0.05);
  }

  function building(c) {
    var Wd = 50, Ht = 8.6, x0 = -Wd / 2, i, f;
    /* 壁 */
    var wg = c.createLinearGradient(0, 0, 0, Ht);
    wg.addColorStop(0, '#efe3c8'); wg.addColorStop(1, '#f9f1dc');
    c.fillStyle = wg; c.fillRect(x0, 0, Wd, Ht);
    c.fillStyle = '#e39a84'; c.fillRect(x0 - 0.4, Ht - 0.1, Wd + 0.8, 0.75);            // 屋根の帯
    c.fillStyle = '#d98a76'; c.fillRect(x0 - 0.4, Ht - 0.1, Wd + 0.8, 0.14);
    c.fillStyle = '#e8dcc0'; c.fillRect(x0, 4.05, Wd, 0.3);                               // 階の帯
    c.fillStyle = '#d9ccb0'; c.fillRect(x0, 0, Wd, 0.5);
    /* 窓 */
    for (f = 0; f < 2; f++) {
      for (i = 0; i < 15; i++) {
        var wx = x0 + 1.4 + i * 3.25, wy = 1.05 + f * 4.25;
        if (i === 7) continue;
        c.fillStyle = '#ffffff'; c.fillRect(wx - 0.08, wy - 0.08, 2.36, 2.06);
        var gg = c.createLinearGradient(0, wy, 0, wy + 1.9);
        gg.addColorStop(0, '#8fb4cc'); gg.addColorStop(1, '#c2dcea');
        c.fillStyle = gg; c.fillRect(wx, wy, 2.2, 1.9);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.beginPath(); c.moveTo(wx + 0.3, wy); c.lineTo(wx + 0.9, wy); c.lineTo(wx + 0.3, wy + 1.9); c.lineTo(wx, wy + 1.9); c.lineTo(wx, wy + 1.0); c.fill();
        c.fillStyle = '#ffffff'; c.fillRect(wx + 1.06, wy, 0.08, 1.9);
        if ((i * 7 + f * 3) % 5 === 0) { c.fillStyle = 'rgba(250,225,170,0.75)'; c.fillRect(wx, wy + 1.2, 2.2, 0.7); }
        if ((i * 5 + f) % 7 === 2) { c.fillStyle = 'rgba(245,190,200,0.7)'; c.fillRect(wx, wy + 1.3, 1.06, 0.6); }
      }
    }
    /* まんなかの玄関と時計 */
    var ex = x0 + 1.4 + 7 * 3.25 - 0.9;
    c.fillStyle = '#f6edd6'; c.fillRect(ex, 0, 4.0, Ht + 1.6);
    c.fillStyle = '#e39a84';
    c.beginPath(); c.moveTo(ex - 0.5, Ht + 1.5); c.lineTo(ex + 2.0, Ht + 3.6); c.lineTo(ex + 4.5, Ht + 1.5); c.closePath(); c.fill();
    c.fillStyle = '#6f8fa6'; rrect(c, ex + 0.7, 0, 2.6, 2.7, 0.2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(ex + 1.95, 0, 0.1, 2.7);
    c.fillStyle = '#ffffff'; circ(c, ex + 2.0, 6.6, 1.05);
    c.fillStyle = '#e6c56a'; c.beginPath(); c.arc(ex + 2.0, 6.6, 1.05, 0, 6.283); c.arc(ex + 2.0, 6.6, 0.9, 0, 6.283, true); c.fill();
    c.strokeStyle = '#59493f'; c.lineWidth = 0.1; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ex + 2.0, 6.6); c.lineTo(ex + 2.0 - 0.38, 6.6 + 0.3); c.moveTo(ex + 2.0, 6.6); c.lineTo(ex + 2.0 + 0.1, 6.6 + 0.72); c.stroke();
    for (i = 0; i < 12; i++) {
      var a = i * Math.PI / 6;
      c.fillStyle = '#8a7a6a'; circ(c, ex + 2.0 + Math.cos(a) * 0.74, 6.6 + Math.sin(a) * 0.74, i % 3 === 0 ? 0.07 : 0.04);
    }
  }

  var FLAGC = ['#e8525a', '#f7c84a', '#4fb36a', '#4c9be0', '#ffffff', '#f08fb8', '#f29a43', '#8f6fd0'];
  /* 小旗のひも。time を渡すと風でゆれる */
  function bunting(c, A, B, sag, n, seed, time) {
    var i, sway = time === undefined ? 0 : Math.sin(time * 0.7 + seed) * 0.12;
    function at(t) {
      var s2 = (sag + sway) * 4 * t * (1 - t);
      cam.project(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t - s2, o);
    }
    c.strokeStyle = 'rgba(250,250,250,0.9)'; c.lineWidth = 1; c.beginPath();
    for (i = 0; i <= 24; i++) { at(i / 24); if (i) c.lineTo(o[0], o[1]); else c.moveTo(o[0], o[1]); }
    c.stroke();
    for (i = 0; i < n; i++) {
      at((i + 0.18) / n); var x0 = o[0], y0 = o[1], k0 = cam.f / o[2];
      at((i + 0.82) / n); var x1 = o[0], y1 = o[1], sc = (k0 + cam.f / o[2]) * 0.5;
      var h1 = Math.sin(seed * 7.3 + i * 12.9898) * 43758.5453; h1 -= Math.floor(h1);
      var hgt = 0.62 * sc, sw = (h1 - 0.5) * 0.25 * sc;
      if (time !== undefined) sw += (Math.sin(time * (2.3 + h1) + i * 1.7 + seed) * 0.16 + Math.sin(time * 5.1 + i * 2.9) * 0.05) * sc;
      c.fillStyle = FLAGC[(i + ((h1 * 2) | 0) + (seed | 0)) % FLAGC.length];
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
      if (i % 3 === 1) { c.lineTo((x0 + x1) / 2 + sw, (y0 + y1) / 2 + hgt * 1.15); }
      else { c.lineTo(x1 + sw, y1 + hgt); c.lineTo(x0 + sw, y0 + hgt); }
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(40,40,80,0.10)';
      c.beginPath(); c.moveTo((x0 + x1) / 2, (y0 + y1) / 2); c.lineTo(x1, y1); c.lineTo(x1 + sw, y1 + hgt); c.closePath(); c.fill();
    }
  }

  function pole(c, x, y, h) {
    var a = P(x, y, 0), b = P(x, y, h);
    c.strokeStyle = '#e9eaee'; c.lineWidth = Math.max(1.5, a[2] * 0.12); c.lineCap = 'round';
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    c.strokeStyle = 'rgba(90,100,130,0.35)'; c.lineWidth = Math.max(0.7, a[2] * 0.04);
    c.beginPath(); c.moveTo(a[0] + a[2] * 0.03, a[1]); c.lineTo(b[0] + b[2] * 0.03, b[1]); c.stroke();
    c.fillStyle = '#f2c94c'; circ(c, b[0], b[1], Math.max(2, b[2] * 0.16));
  }

  function groundLine(c, pts, wM, alpha) {
    var i, p;
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < pts.length - 1; i++) {
        var p0 = P(pts[i][0], pts[i][1], 0), p1 = P(pts[i + 1][0], pts[i + 1][1], 0);
        if (p0[1] > cam.Hs + 300 && p1[1] > cam.Hs + 300) continue;
        var sc = (p0[2] + p1[2]) * 0.5;
        c.lineWidth = Math.max(0.8, sc * wM * (pass ? 0.34 : 0.5));
        c.strokeStyle = pass ? 'rgba(255,255,255,' + alpha + ')' : 'rgba(255,253,245,' + alpha * 0.45 + ')';
        c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
      }
    }
  }

  Scene.build = function (VW, VH, PR) {
    var S = PR;
    var bg = this.bg || (this.bg = document.createElement('canvas'));
    bg.width = Math.round(VW * S); bg.height = Math.round(VH * S);
    this.W = VW; this.H = VH;
    var c = bg.getContext('2d', { alpha: false });
    c.setTransform(S, 0, 0, S, 0, 0);
    var hz = cam.horizon, rnd = PB.rng(77), i, p;

    /* 空 */
    var sky = c.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#3f8fe4'); sky.addColorStop(0.45, '#77b4ee'); sky.addColorStop(0.85, '#bfe0f8'); sky.addColorStop(1, '#dff0fb');
    c.fillStyle = sky; c.fillRect(0, 0, VW, hz + 2);
    var sg = c.createRadialGradient(VW * 0.02, -VH * 0.05, 0, VW * 0.02, -VH * 0.05, VW * 0.7);
    sg.addColorStop(0, 'rgba(255,250,225,0.55)'); sg.addColorStop(0.4, 'rgba(255,250,230,0.14)'); sg.addColorStop(1, 'rgba(255,250,230,0)');
    c.fillStyle = sg; c.fillRect(0, 0, VW, hz);
    cloud(c, VW * 0.93, hz * 0.74, VW * 0.16, hz * 0.07, rnd, 0.7);
    cloud(c, VW * 0.06, hz * 0.86, VW * 0.14, hz * 0.05, rnd, 0.6);
    cloud(c, VW * 0.42, hz * 0.80, VW * 0.10, hz * 0.035, rnd, 0.5);
    /* 高い雲は別の小さなキャンバスにして、ゆっくり流す */
    var defs = [[0.80, 0.30, 0.26, 0.13, 0.95, 5.5], [0.22, 0.47, 0.20, 0.09, 0.8, 3.6], [0.50, 0.15, 0.15, 0.055, 0.65, 7.5], [-0.10, 0.36, 0.17, 0.07, 0.75, 4.6]];
    this.clouds = [];
    for (i = 0; i < defs.length; i++) {
      var d = defs[i], cw = VW * d[2] * 1.25, chh = hz * d[3] * 2.3;
      var cc = document.createElement('canvas'); cc.width = Math.ceil(cw * S); cc.height = Math.ceil(chh * S);
      var c3 = cc.getContext('2d'); c3.setTransform(S, 0, 0, S, 0, 0);
      cloud(c3, cw / 2, chh * 0.86, VW * d[2], hz * d[3], rnd, d[4]);
      this.clouds.push({ cv: cc, x: VW * d[0] - cw / 2, y: hz * d[1] - chh * 0.86, w: cw, h: chh, v: d[5] });
    }

    /* 遠くの山なみと町 */
    c.fillStyle = '#a9c9dd'; c.beginPath(); c.moveTo(0, hz + 1);
    for (i = 0; i <= 40; i++) c.lineTo(VW * i / 40, hz - VH * (0.022 + 0.018 * Math.sin(i * 0.55 + 1) + 0.012 * Math.sin(i * 1.7)));
    c.lineTo(VW, hz + 1); c.fill();
    c.fillStyle = '#93bd9c'; c.beginPath(); c.moveTo(0, hz + 1);
    for (i = 0; i <= 80; i++) c.lineTo(VW * i / 80, hz - VH * (0.010 + 0.007 * Math.sin(i * 0.9 + 2) + 0.005 * Math.sin(i * 2.3)));
    c.lineTo(VW, hz + 1); c.fill();

    /* 地面 */
    var gd = c.createLinearGradient(0, hz, 0, VH);
    gd.addColorStop(0, '#e9dcc0'); gd.addColorStop(0.25, '#e2d0ac'); gd.addColorStop(1, '#d1b98f');
    c.fillStyle = gd; c.fillRect(0, hz, VW, VH - hz);
    /* 土のむら */
    for (i = 0; i < 70; i++) {
      p = P((rnd() - 0.5) * 80, -16 + rnd() * 60, 0);
      var rx = p[2] * (1.5 + rnd() * 4), ry = rx * 0.16;
      c.fillStyle = rnd() < 0.5 ? 'rgba(150,120,80,0.05)' : 'rgba(255,248,225,0.07)';
      c.beginPath(); c.ellipse(p[0], p[1], rx, ry, 0, 0, 6.283); c.fill();
    }
    for (i = 0; i < 5200; i++) {
      var gy = -17 + Math.pow(rnd(), 1.6) * 60;
      p = P((rnd() - 0.5) * (40 + gy * 1.6), gy, 0);
      if (p[1] > VH || p[0] < 0 || p[0] > VW) continue;
      var sz = p[2] * (0.012 + rnd() * 0.03);
      c.fillStyle = rnd() < 0.55 ? 'rgba(120,95,60,0.16)' : 'rgba(255,250,235,0.22)';
      c.fillRect(p[0], p[1], sz * 2.2, Math.max(0.5, sz * 0.7));
    }

    /* うしろの方：柵、木、園舎、遊具 */
    var yB = 56;
    bb(c, -33, yB + 6, function (c2) { tree(c2, 12, rnd, 0); });
    bb(c, 31, yB + 5, function (c2) { tree(c2, 13, rnd, 3); });
    bb(c, 42, yB + 2, function (c2) { tree(c2, 11, rnd, 1); });
    bb(c, -3, yB, building);
    bb(c, -44, yB - 6, function (c2) { tree(c2, 11, rnd, 3); });
    bb(c, -37, yB - 9, function (c2) { tree(c2, 8.5, rnd, 1); });
    bb(c, 29, yB - 8, function (c2) { tree(c2, 9.5, rnd, 2); });
    bb(c, 37, yB - 10, function (c2) { tree(c2, 8, rnd, 0); });
    bb(c, 46, yB - 12, function (c2) { tree(c2, 9, rnd, 3); });
    /* 柵 */
    (function () {
      var a = P(-70, 44, 0), b = P(70, 44, 0), t = P(0, 44, 1.5);
      c.fillStyle = 'rgba(120,170,140,0.28)'; c.fillRect(a[0], t[1], b[0] - a[0], a[1] - t[1]);
      c.strokeStyle = 'rgba(100,150,125,0.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(a[0], t[1]); c.lineTo(b[0], t[1]); c.stroke();
      for (i = -70; i <= 70; i += 3) { var q = P(i, 44, 0); c.fillStyle = 'rgba(95,140,118,0.8)'; c.fillRect(q[0], t[1], 1, q[1] - t[1]); }
    })();
    /* すべり台とジャングルジム */
    bb(c, 27, 40, function (c2) {
      c2.lineCap = 'round'; c2.lineJoin = 'round';
      c2.strokeStyle = '#6fa8dc'; c2.lineWidth = 0.14;
      c2.beginPath(); c2.moveTo(0, 0); c2.lineTo(0, 2.6); c2.moveTo(0.9, 0); c2.lineTo(0.9, 2.6); c2.stroke();
      c2.lineWidth = 0.08; for (var k = 0; k < 5; k++) { c2.beginPath(); c2.moveTo(0, 0.4 + k * 0.5); c2.lineTo(0.9, 0.4 + k * 0.5); c2.stroke(); }
      c2.strokeStyle = '#f2c94c'; c2.lineWidth = 0.34; c2.beginPath(); c2.moveTo(0.9, 2.5); c2.quadraticCurveTo(3.4, 0.9, 5.0, 0.25); c2.stroke();
      c2.strokeStyle = '#e8727a'; c2.lineWidth = 0.12; c2.beginPath(); c2.moveTo(-0.1, 3.2); c2.lineTo(1.0, 3.2); c2.lineTo(1.0, 2.6); c2.stroke();
    });
    bb(c, -27, 41, function (c2) {
      c2.lineWidth = 0.09; var cs = ['#e8727a', '#6fa8dc', '#f2c94c', '#7cc08a'];
      for (var k = 0; k <= 4; k++) { c2.strokeStyle = cs[k % 4]; c2.beginPath(); c2.moveTo(k * 0.8, 0); c2.lineTo(k * 0.8, 2.4); c2.stroke(); }
      for (k = 1; k <= 3; k++) { c2.strokeStyle = cs[(k + 1) % 4]; c2.beginPath(); c2.moveTo(0, k * 0.8); c2.lineTo(3.2, k * 0.8); c2.stroke(); }
    });

    /* もや（遠くをうすく） */
    var hzg = c.createLinearGradient(0, hz - VH * 0.20, 0, hz + VH * 0.05);
    hzg.addColorStop(0, 'rgba(225,240,250,0)'); hzg.addColorStop(0.75, 'rgba(232,242,248,0.34)'); hzg.addColorStop(1, 'rgba(236,232,215,0)');
    c.fillStyle = hzg; c.fillRect(0, hz - VH * 0.20, VW, VH * 0.25);

    /* 白線（トラック） */
    var el = [], el2 = [];
    for (i = 0; i <= 120; i++) {
      var a = i / 120 * 6.2832;
      el.push([Math.cos(a) * 27, 3 + Math.sin(a) * 17.5]); el2.push([Math.cos(a) * 29.2, 3 + Math.sin(a) * 19.4]);
    }
    groundLine(c, el, 0.12, 0.75); groundLine(c, el2, 0.12, 0.7);

    /* 旗のポールと万国旗ふうの小旗 */
    var pl = [[-24, 33, 8.5], [24, 33, 8.5]];
    bunting(c, [-24, 33, 8.5], [-3 - 25 + 2, yB, 9.0], 1.2, 16, 1);
    bunting(c, [24, 33, 8.5], [-3 + 25 - 2, yB, 9.0], 1.2, 16, 2);
    bunting(c, [-24, 33, 8.5], [24, 33, 8.5], 2.6, 30, 3);

    /* テントと見ている人たち */
    function crowd(x0, x1, y, n, sit) {
      for (var k = 0; k < n; k++) {
        (function (k2) {
          var x = x0 + (x1 - x0) * (k2 + rnd() * 0.7) / n, yy = y + rnd() * 1.2;
          var q = P(x, yy, 0);
          c.fillStyle = 'rgba(70,55,80,0.16)';
          c.beginPath(); c.ellipse(q[0] + q[2] * 0.5, q[1] - q[2] * 0.03, q[2] * 0.6, q[2] * 0.08, 0, 0, 6.283); c.fill();
          bb(c, x, yy, function (c2) { person(c2, sit ? 1.5 : 1.5 + rnd() * 0.25, rnd, sit); });
        })(k);
      }
    }
    crowd(-33, -9, 31.5, 17, false); crowd(9, 33, 31.5, 17, false);
    bb(c, -19, 30, function (c2) { tent(c2, 7.2); }); bb(c, 19, 30, function (c2) { tent(c2, 7.2); });
    crowd(-22, -16, 29.2, 6, true); crowd(16, 22, 29.2, 6, true);
    crowd(-36, -25, 28.5, 8, false); crowd(25, 36, 28.5, 8, false);
    crowd(-9, 9, 33, 12, false);
    pole(c, pl[0][0], pl[0][1], pl[0][2]); pole(c, pl[1][0], pl[1][1], pl[1][2]);

    /* 手前をほんの少し落として、まんなかを明るく */
    var vg = c.createRadialGradient(VW / 2, VH * 0.55, VH * 0.35, VW / 2, VH * 0.55, VW * 0.78);
    vg.addColorStop(0, 'rgba(60,40,20,0)'); vg.addColorStop(1, 'rgba(60,40,20,0.20)');
    c.fillStyle = vg; c.fillRect(0, 0, VW, VH);
  };

  Scene.draw = function (ctx, time) {
    var i, cl, W2 = this.W;
    ctx.drawImage(this.bg, 0, 0, W2, this.H);
    for (i = 0; i < this.clouds.length; i++) {
      cl = this.clouds[i];
      var span = W2 + cl.w * 2, x = ((cl.x + cl.v * time + cl.w) % span + span) % span - cl.w;
      ctx.drawImage(cl.cv, x, cl.y, cl.w, cl.h);
    }
    /* 手前へのびる小旗は、風でゆれる */
    bunting(ctx, [-24, 33, 8.5], [-40, 6, 10.5], 2.2, 22, 4, time);
    bunting(ctx, [24, 33, 8.5], [40, 6, 10.5], 2.2, 22, 5, time);
  };
})(window);
