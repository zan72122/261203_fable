'use strict';
/* ポンプ機械: はずみ車がクランクでピストンを押し、ガラスのシリンダーの水を
   ガラス管 → 池の中の管 → ノズルへ押し出す。圧力はにじ色のガラス管ゲージで見える。 */
(function () {
  var M = FS.machine = {};
  var back = null, front = null, wheelSpr = null, gaugeSpr = null, domeSpr = null;
  var k = 1, ox = 0, oy = 0, pipeTop = -20, grads = null, bub = 0, tt = 0;
  var SX = -12, SY = -74, SW = 716, SH = 258;     // スプライトが覆う機械ローカル座標の範囲

  var BRASS = [[0, '#6b4a16'], [0.16, '#d9aa48'], [0.3, '#fff2b8'], [0.5, '#c8963a'], [0.8, '#8a5f1e'], [1, '#4a300c']];
  var IRON = [[0, '#2c3140'], [0.22, '#667089'], [0.5, '#363c4e'], [1, '#12141c']];
  var ROSE = [[0, '#7a1f4c'], [0.18, '#e0669c'], [0.32, '#ffbcd9'], [0.55, '#cf4a86'], [1, '#5e1238']];
  var STEEL = [[0, '#6f7888'], [0.3, '#f0f5fc'], [0.6, '#9aa4b6'], [1, '#454c5a']];

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath();
  }
  function vg(c, y0, y1, st) { var g = c.createLinearGradient(0, y0, 0, y1); for (var i = 0; i < st.length; i++) g.addColorStop(st[i][0], st[i][1]); return g; }
  function hg(c, x0, x1, st) { var g = c.createLinearGradient(x0, 0, x1, 0); for (var i = 0; i < st.length; i++) g.addColorStop(st[i][0], st[i][1]); return g; }
  function bolt(c, x, y, r) {
    var g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, '#fff4c4'); g.addColorStop(0.5, '#c8963a'); g.addColorStop(1, '#4a300c');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
  }
  function spr(L) {
    var cv = FS.mk(SW * k * L.ms, SH * k * L.ms), c = cv.getContext('2d');
    c.setTransform(k * L.ms, 0, 0, k * L.ms, -SX * k * L.ms, -SY * k * L.ms);
    return { cv: cv, c: c };
  }

  M.build = function (L) {
    var u = L.H / 1024;
    k = Math.min(L.W / 1366, L.deckH / 179);
    ox = L.cx - 441 * k; oy = L.H - 18 * k - 170 * k;
    pipeTop = (L.pb - 20 * u - oy) / k;
    M.k = k; M.ox = ox; M.oy = oy; grads = null;
    M.entryY = L.pb - 20 * u;
    var s, c, g, i;
    FS.free(back); FS.free(front); FS.free(wheelSpr); FS.free(gaugeSpr); FS.free(domeSpr);

    // ================= うしろ側（動かない部分）=================
    s = spr(L); back = s.cv; c = s.c;
    // 床に落ちる影と、ほのかな明かり
    g = c.createRadialGradient(340, 172, 10, 340, 172, 380);
    g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.translate(0, 172); c.scale(1, 0.09); c.translate(0, -172);
    c.fillStyle = g; c.fillRect(-40, -220, 780, 780); c.restore();
    // 台
    c.fillStyle = vg(c, 150, 170, IRON); rr(c, 8, 150, 668, 20, 5); c.fill();
    c.fillStyle = 'rgba(190,205,240,0.28)'; c.fillRect(12, 151, 660, 1.2);
    for (i = 0; i < 12; i++) bolt(c, 24 + i * 58, 160, 2.6);
    // はずみ車の軸受け台
    c.fillStyle = hg(c, 58, 126, ROSE);
    c.beginPath(); c.moveTo(56, 152); c.lineTo(128, 152); c.lineTo(102, 76); c.lineTo(82, 76); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(40,6,24,0.7)'; c.lineWidth = 1.2; c.stroke();
    // クロスヘッドのレール
    c.fillStyle = vg(c, 67, 72, STEEL); c.fillRect(150, 67, 96, 5);
    c.fillStyle = vg(c, 97, 102, STEEL); c.fillRect(150, 97, 96, 5);
    c.fillStyle = hg(c, 162, 172, IRON); c.fillRect(162, 102, 10, 50);
    c.fillStyle = hg(c, 226, 236, IRON); c.fillRect(226, 102, 10, 50);
    // シリンダーの受け台
    c.fillStyle = hg(c, 266, 292, ROSE); rr(c, 266, 116, 26, 36, 3); c.fill();
    c.fillStyle = hg(c, 362, 388, ROSE); rr(c, 362, 116, 26, 36, 3); c.fill();
    // ガラスのシリンダー（奥の面）
    g = vg(c, 48, 120, [[0, 'rgba(150,195,235,0.2)'], [0.5, 'rgba(90,140,190,0.1)'], [1, 'rgba(30,50,90,0.3)']]);
    c.fillStyle = g; rr(c, 250, 48, 150, 72, 7); c.fill();
    // マニホールド（水の出口）
    c.fillStyle = hg(c, 420, 462, IRON); rr(c, 420, 118, 42, 34, 3); c.fill();
    c.fillStyle = vg(c, 54, 124, ROSE); rr(c, 410, 54, 62, 70, 10); c.fill();
    c.strokeStyle = 'rgba(40,6,24,0.7)'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.22)'; rr(c, 416, 60, 50, 7, 3.5); c.fill();
    bolt(c, 420, 114, 3); bolt(c, 462, 114, 3); bolt(c, 420, 66, 3); bolt(c, 462, 66, 3);
    c.fillStyle = vg(c, 96, 107, BRASS); c.fillRect(470, 96, 30, 11);
    // ガラス管（奥の面）
    c.fillStyle = 'rgba(120,170,215,0.16)'; c.fillRect(429, pipeTop, 24, 48 - pipeTop);
    // 圧力ゲージの台と管
    c.fillStyle = vg(c, 132, 152, BRASS); rr(c, 486, 132, 52, 20, 4); c.fill();
    c.fillStyle = hg(c, 498, 526, [[0, 'rgba(20,30,60,0.55)'], [0.5, 'rgba(70,100,150,0.25)'], [1, 'rgba(20,30,60,0.55)']]);
    rr(c, 498, 8, 28, 126, 10); c.fill();
    // 押しボタンの台
    c.fillStyle = vg(c, 98, 152, ROSE);
    c.beginPath(); c.moveTo(556, 152); c.lineTo(676, 152); c.lineTo(664, 100); c.lineTo(568, 100); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(40,6,24,0.7)'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = hg(c, 562, 670, BRASS); c.beginPath(); c.ellipse(616, 100, 54, 14, 0, 0, 6.2832); c.fill();
    c.fillStyle = '#2a0a1c'; c.beginPath(); c.ellipse(616, 99, 45, 10.5, 0, 0, 6.2832); c.fill();
    bolt(c, 572, 140, 3); bolt(c, 660, 140, 3);

    // ================= てまえ側（ガラスの照りや金具）=================
    s = spr(L); front = s.cv; c = s.c;
    // シリンダーのガラス
    g = vg(c, 48, 120, [[0, 'rgba(255,255,255,0.26)'], [0.14, 'rgba(255,255,255,0.05)'], [0.7, 'rgba(0,0,30,0)'], [1, 'rgba(0,0,30,0.3)']]);
    c.fillStyle = g; rr(c, 250, 48, 150, 72, 7); c.fill();
    c.strokeStyle = 'rgba(200,230,255,0.5)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.6)'; rr(c, 258, 53.5, 134, 4.5, 2.2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)'; rr(c, 258, 104, 134, 6, 3); c.fill();
    c.fillStyle = vg(c, 44, 48, BRASS); c.fillRect(240, 44, 172, 3.5);
    c.fillStyle = vg(c, 120, 124, BRASS); c.fillRect(240, 120.5, 172, 3.5);
    c.fillStyle = hg(c, 238, 254, BRASS); rr(c, 238, 40, 16, 88, 3); c.fill();
    c.fillStyle = hg(c, 396, 412, BRASS); rr(c, 396, 40, 16, 88, 3); c.fill();
    c.fillStyle = vg(c, 74, 94, BRASS); rr(c, 230, 74, 10, 20, 2); c.fill();
    bolt(c, 246, 46, 3.2); bolt(c, 246, 122, 3.2); bolt(c, 404, 46, 3.2); bolt(c, 404, 122, 3.2);
    // ガラス管
    c.fillStyle = hg(c, 429, 453, [[0, 'rgba(255,255,255,0.1)'], [0.16, 'rgba(255,255,255,0.55)'], [0.3, 'rgba(255,255,255,0.05)'], [0.8, 'rgba(0,0,30,0)'], [1, 'rgba(0,0,30,0.3)']]);
    c.fillRect(429, pipeTop, 24, 48 - pipeTop);
    c.fillStyle = 'rgba(200,230,255,0.55)'; c.fillRect(428.5, pipeTop, 1, 48 - pipeTop); c.fillRect(452.5, pipeTop, 1, 48 - pipeTop);
    c.fillStyle = vg(c, 44, 56, BRASS); rr(c, 424, 44, 34, 12, 3); c.fill();
    c.fillStyle = vg(c, 10, 17, BRASS); rr(c, 426, 10, 30, 7, 2); c.fill();
    // ゲージのガラスと金の輪
    c.fillStyle = hg(c, 498, 526, [[0, 'rgba(255,255,255,0.1)'], [0.18, 'rgba(255,255,255,0.5)'], [0.32, 'rgba(255,255,255,0.04)'], [1, 'rgba(0,0,30,0.25)']]);
    rr(c, 498, 8, 28, 126, 10); c.fill();
    c.strokeStyle = 'rgba(200,230,255,0.55)'; c.lineWidth = 1; c.stroke();
    for (i = 1; i < 4; i++) { c.fillStyle = hg(c, 496, 528, BRASS); c.fillRect(496, 132 - i * 29 - 1.5, 32, 3); }
    c.fillStyle = vg(c, 0, 10, BRASS); rr(c, 493, 0, 38, 10, 3); c.fill();
    c.fillStyle = hg(c, 500, 524, BRASS);
    c.beginPath(); c.moveTo(498, 0); c.lineTo(504, -9); c.lineTo(520, -9); c.lineTo(526, 0); c.closePath(); c.fill();

    // ================= はずみ車 =================
    var ws = 156;
    wheelSpr = FS.mk(ws * k * L.ms, ws * k * L.ms); c = wheelSpr.getContext('2d');
    c.setTransform(k * L.ms, 0, 0, k * L.ms, ws / 2 * k * L.ms, ws / 2 * k * L.ms);
    // おもり（回っているのが見えやすい）
    c.fillStyle = '#3a4054';
    c.beginPath(); c.arc(0, 0, 54, Math.PI - 0.62, Math.PI + 0.62); c.arc(0, 0, 30, Math.PI + 0.5, Math.PI - 0.5, true); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(160,175,215,0.35)'; c.lineWidth = 1; c.stroke();
    for (i = 0; i < 6; i++) {
      c.save(); c.rotate(i * Math.PI / 3 + Math.PI / 6);
      c.fillStyle = vg(c, -6, 6, ROSE);
      c.beginPath(); c.moveTo(10, -6.5); c.lineTo(57, -3.6); c.lineTo(57, 3.6); c.lineTo(10, 6.5); c.closePath(); c.fill();
      c.restore();
    }
    g = c.createRadialGradient(0, 0, 54, 0, 0, 72);
    g.addColorStop(0, '#4a300c'); g.addColorStop(0.22, '#b8872e'); g.addColorStop(0.5, '#ffeeb0'); g.addColorStop(0.75, '#c8963a'); g.addColorStop(1, '#4a300c');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 72, 0, 6.2832); c.arc(0, 0, 56, 0, 6.2832, true); c.fill();
    c.strokeStyle = '#d0508c'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 54.5, 0, 6.2832); c.stroke();
    g = c.createRadialGradient(-4, -4, 1, 0, 0, 16);
    g.addColorStop(0, '#fff4c4'); g.addColorStop(0.5, '#c8963a'); g.addColorStop(1, '#4a300c');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 16, 0, 6.2832); c.fill();
    c.fillStyle = '#39404f'; c.beginPath(); c.arc(26, 0, 10, 0, 6.2832); c.fill();
    c.fillStyle = '#39404f'; c.fillRect(0, -7, 26, 14);
    bolt(c, 0, 0, 5);

    // ================= ゲージの中身（にじ色の水）=================
    gaugeSpr = FS.mk(22 * k * L.ms, 120 * k * L.ms); c = gaugeSpr.getContext('2d');
    c.setTransform(k * L.ms, 0, 0, k * L.ms, 0, 0);
    g = c.createLinearGradient(0, 120, 0, 0);
    for (i = 0; i <= 10; i++) g.addColorStop(i / 10, FS.hsla((((195 - 255 * i / 10) % 360) + 360) % 360, 100, 60, 1));
    c.fillStyle = g; c.fillRect(0, 0, 22, 120);
    c.fillStyle = hg(c, 0, 22, [[0, 'rgba(0,0,40,0.35)'], [0.3, 'rgba(255,255,255,0.35)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,40,0.4)']]);
    c.fillRect(0, 0, 22, 120);

    // ================= 押しボタン =================
    domeSpr = FS.mk(96 * k * L.ms, 44 * k * L.ms); c = domeSpr.getContext('2d');
    c.setTransform(k * L.ms, 0, 0, k * L.ms, 48 * k * L.ms, 42 * k * L.ms);
    g = c.createRadialGradient(-12, -26, 2, 0, -8, 50);
    g.addColorStop(0, '#fff0f8'); g.addColorStop(0.18, '#ff9fd0'); g.addColorStop(0.55, '#f0489c'); g.addColorStop(1, '#8a1450');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-42, 0); c.bezierCurveTo(-42, -48, 42, -48, 42, 0); c.ellipse(0, 0, 42, 9, 0, 0, Math.PI); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-14, -24, 13, 6, -0.35, 0, 6.2832); c.fill();
  };

  M.update = function (dt) {
    var S = FS.show;
    tt += dt;
    bub += dt * (0.25 + S.omega * 0.25);
  };

  function mkGrads(c) {
    grads = {
      water: vg(c, 50, 118, [[0, 'rgba(120,225,255,0.62)'], [0.5, 'rgba(50,160,225,0.6)'], [1, 'rgba(20,90,170,0.7)']]),
      piston: vg(c, 51, 117, BRASS),
      rod: vg(c, 80, 88, STEEL),
      cross: vg(c, 70, 98, IRON)
    };
  }

  // ---- 池の中を通ってノズルへ向かう管と、押し出された水のかたまり ----
  M.drawUnderwater = function (ctx, L) {
    var dy = L.deckDy || 0, C = FS.water.center;
    if (dy > 40 || C.ss <= 0) return;                 // カメラが上がっている間は見えない
    var S = FS.show, cx = C.sx, y0 = M.entryY + dy, y1 = C.sy + 7, w0 = 11 * k, w1 = 2.6 * k, mx = L.cx;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(140,190,255,0.075)';
    ctx.beginPath(); ctx.moveTo(mx - w0, y0); ctx.lineTo(cx - w1, y1); ctx.lineTo(cx + w1, y1); ctx.lineTo(mx + w0, y0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(170,215,255,0.13)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(mx - w0, y0); ctx.lineTo(cx - w1, y1); ctx.moveTo(mx + w0, y0); ctx.lineTo(cx + w1, y1); ctx.stroke();
    var P = FS.PAL[FS.hueIdx(190)], pl = S.pulses;
    for (var i = 0; i < pl.length; i++) {
      var p = (pl[i] - 0.3) / 0.7;
      if (p <= 0 || p >= 1) continue;
      var y = y0 + (y1 - y0) * p, w = (w0 + (w1 - w0) * p) * 2.6, xp = mx + (cx - mx) * p;
      ctx.globalAlpha = 0.75 * (1 - p * 0.5) * Math.min(1, p * 8);
      ctx.drawImage(P.glow, xp - w, y - w * 1.3, w * 2, w * 2.6);
    }
    // 管が水に入るところ
    var a = 0.25 + 0.2 * S.strokeFlash;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(190,225,255,' + a.toFixed(3) + ')'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(mx, y0 + 1, 17 * k, 4 * k, 0, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,225,255,' + (a * 0.5).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(mx, y0 + 1, (24 + 8 * (1 - S.strokeFlash)) * k, (5.5 + 2 * (1 - S.strokeFlash)) * k, 0, 0, 6.2832); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  };

  function hand(c, x, y, s, a) {
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(-0.2);
    c.globalAlpha = a;
    c.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      if (pass === 0) { c.strokeStyle = 'rgba(24,30,70,0.7)'; c.lineWidth = 5; } else c.fillStyle = '#ffffff';
      rr(c, -8, 0, 16, 44, 8); if (pass) c.fill(); else c.stroke();
      rr(c, -10, 26, 44, 38, 13); if (pass) c.fill(); else c.stroke();
      rr(c, 9, 20, 13, 24, 6.5); if (pass) c.fill(); else c.stroke();
      rr(c, 22, 23, 12, 22, 6); if (pass) c.fill(); else c.stroke();
      c.save(); c.translate(-12, 44); c.rotate(-0.7); rr(c, -7, -16, 14, 28, 7); if (pass) c.fill(); else c.stroke(); c.restore();
    }
    c.restore();
  }

  M.draw = function (ctx, L, t) {
    var S = FS.show, ms = L.ms, i, dy = L.deckDy || 0;
    if (oy + SY * k + dy > L.H) return;               // カメラが上がっている間は画面の外
    ctx.setTransform(ms * k, 0, 0, ms * k, ms * ox, ms * (oy + dy));
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (!grads) mkGrads(ctx);
    ctx.drawImage(back, SX, SY, SW, SH);

    // クランク機構（はずみ車の回転 → ピストンの往復）
    var phi = S.phi, cr = 26, Lr = 120;
    var pinx = 92 + cr * Math.cos(phi), piny = 84 + cr * Math.sin(phi);
    var xc = 92 + cr * Math.cos(phi) + Math.sqrt(Lr * Lr - cr * cr * Math.sin(phi) * Math.sin(phi));
    var xp = xc + 80;

    // シリンダーの水（ピストンの右側）と泡
    ctx.fillStyle = grads.water; ctx.fillRect(xp + 6, 50, 398 - xp - 6, 68);
    ctx.fillStyle = 'rgba(235,250,255,0.5)';
    ctx.beginPath();
    for (i = 0; i < 7; i++) {
      var f = (i * 0.37 + bub) % 1, bx = xp + 12 + f * (392 - xp - 12), by = 58 + ((i * 53) % 52) + Math.sin(tt * 3 + i) * 2;
      ctx.moveTo(bx + 2.4, by); ctx.arc(bx, by, 1.4 + (i % 3) * 0.7, 0, 6.2832);
    }
    ctx.fill();
    // ピストン
    ctx.fillStyle = grads.rod; ctx.fillRect(xc, 80, xp - xc - 4, 8);
    ctx.fillStyle = grads.piston; rr(ctx, xp - 7, 51, 14, 66, 3); ctx.fill();
    ctx.fillStyle = 'rgba(60,35,5,0.55)'; ctx.fillRect(xp - 2.5, 52, 1.2, 64); ctx.fillRect(xp + 2, 52, 1.2, 64);
    ctx.fillStyle = grads.cross; rr(ctx, xc - 11, 70, 22, 28, 3); ctx.fill();

    // ガラス管を上る水
    var flowA = Math.min(1, S.omega / 6);
    if (flowA > 0.01) {
      ctx.fillStyle = 'rgba(90,205,245,' + (0.5 * flowA).toFixed(3) + ')';
      ctx.fillRect(431, pipeTop, 20, 48 - pipeTop);
      ctx.fillStyle = 'rgba(240,252,255,0.6)';
      ctx.beginPath();
      for (i = 0; i < 6; i++) {
        var fy = 1 - ((i * 0.31 + bub * 2.2) % 1), yy = pipeTop + fy * (48 - pipeTop), xx = 435 + ((i * 7) % 13);
        ctx.moveTo(xx + 2, yy); ctx.arc(xx, yy, 1.3 + (i % 2), 0, 6.2832);
      }
      ctx.fill();
    }
    var PG = FS.PAL[FS.hueIdx(S.gemHue)], pl = S.pulses;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < pl.length; i++) {
      var p = pl[i] / 0.3;
      if (p >= 1) continue;
      var py = 100 + (pipeTop - 100) * p;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(FS.PAL[FS.hueIdx(190)].glow, 441 - 20, py - 26, 40, 52);
    }
    // ゲージ（圧力＝水の高さ。にじ色でたまっていく）
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var lv = S.level;
    if (lv > 0.004) {
      var gh = 120 * lv;
      ctx.drawImage(gaugeSpr, 0, (120 - gh) * k * ms, 22 * k * ms, gh * k * ms, 501, 131 - gh, 22, gh);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(512, 131 - gh, 10.5, 2.2, 0, 0, 6.2832); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(PG.glow, 512 - 34, 131 - gh - 22, 68, 44);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    ctx.drawImage(front, SX, SY, SW, SH);

    // コンロッドとはずみ車
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2a1c06'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(pinx, piny); ctx.lineTo(xc, 84); ctx.stroke();
    ctx.strokeStyle = '#c8963a'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,242,184,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pinx, piny - 2); ctx.lineTo(xc, 82); ctx.stroke();
    bolt(ctx, xc, 84, 5);
    ctx.save(); ctx.translate(92, 84); ctx.rotate(phi);
    ctx.drawImage(wheelSpr, -78, -78, 156, 156);
    if (S.omega > 5) { ctx.rotate(-S.omega * 0.022); ctx.globalAlpha = 0.35; ctx.drawImage(wheelSpr, -78, -78, 156, 156); ctx.globalAlpha = 1; }
    ctx.restore();
    bolt(ctx, pinx, piny, 5.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(92, 84, 67, -2.5, -1.75); ctx.stroke();

    // 宝石（圧力がいっぱいになると光る）
    var show = S.state === 'show';
    var e = show ? 1 : Math.pow(S.P, 2.2);
    var hue = ((S.gemHue % 360) + 360) % 360, gx = 512, gy = -32;
    if (e > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = e * (0.75 + 0.2 * Math.sin(t * 7));
      var gr = 46 + 30 * e;
      ctx.drawImage(PG.glow, gx - gr, gy + 4 - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    var sat = 55 + 45 * e, lb = 24 + 40 * e;
    var F = [[-25, 0, -13, -12, -8, 0, 8], [-13, -12, 13, -12, 8, 0, 26, -8, 0], [13, -12, 25, 0, 8, 0, 2],
      [-25, 0, -8, 0, 0, 25, -6], [-8, 0, 8, 0, 0, 25, 16], [8, 0, 25, 0, 0, 25, -12]];
    for (i = 0; i < 6; i++) {
      var q = F[i], dl;
      ctx.beginPath(); ctx.moveTo(gx + q[0], gy + q[1]); ctx.lineTo(gx + q[2], gy + q[3]); ctx.lineTo(gx + q[4], gy + q[5]);
      if (i === 1) { ctx.lineTo(gx + q[7], gy + q[8]); dl = q[6]; } else dl = q[6];
      ctx.closePath();
      ctx.fillStyle = FS.hsla(Math.round(hue + (i - 2.5) * 6), Math.round(sat), Math.round(Math.min(94, lb + dl + (show ? 6 * Math.sin(t * 9 + i * 1.7) : 0))), 1);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.5 * e).toFixed(2) + ')'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gx - 25, gy); ctx.lineTo(gx - 13, gy - 12); ctx.lineTo(gx + 13, gy - 12); ctx.lineTo(gx + 25, gy); ctx.lineTo(gx, gy + 25); ctx.closePath();
    ctx.moveTo(gx - 25, gy); ctx.lineTo(gx + 25, gy); ctx.stroke();
    if (e > 0.5) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,255,255,' + ((e - 0.5) * 1.6).toFixed(2) + ')'; ctx.lineWidth = 1.4;
      var sl = 16 + 12 * Math.sin(t * 5);
      ctx.beginPath(); ctx.moveTo(gx - 8 - sl, gy - 8); ctx.lineTo(gx - 8 + sl, gy - 8); ctx.moveTo(gx - 8, gy - 8 - sl); ctx.lineTo(gx - 8, gy - 8 + sl); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    // 押しボタン（どこをさわっても押される）
    var canPump = S.state === 'calm' || S.state === 'pump';
    var pr = Math.max(S.pressed, (S.auto || show) ? S.strokeFlash * 0.8 : 0);
    var idleGlow = canPump && FS.input.n === 0 ? 0.5 + 0.5 * Math.sin(t * 3.2) : 0;
    var PK = FS.PAL[FS.hueIdx(325)];
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.3 + 0.35 * idleGlow + 0.5 * pr;
    ctx.drawImage(PK.glow, 616 - 84, 74 - 60, 168, 120);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var dh = 1 - 0.42 * pr;
    ctx.save(); ctx.translate(616, 98); ctx.scale(1, dh);
    ctx.drawImage(domeSpr, -48, -42, 96, 44);
    ctx.restore();
    if (pr > 0.05 || idleGlow > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 * idleGlow + 0.55 * pr;
      ctx.drawImage(FS.softWhite, 616 - 40, 98 - 46 * dh, 80, 50 * dh);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    // さわり方のヒント（文字なし）: ひろがる輪と、ボタンを押す手
    if (canPump && !S.auto && S.P < 0.02 && S.idle > 1.6 && FS.input.n === 0) {
      var ha = Math.min(1, (S.idle - 1.6) / 0.8), cyc = (t % 1.5) / 1.5;
      var push = cyc < 0.35 ? FS.sstep(cyc / 0.35) : 1 - FS.sstep((cyc - 0.35) / 0.3);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
      for (i = 0; i < 2; i++) {
        var rc = ((cyc + 0.65 + i * 0.3) % 1);
        ctx.globalAlpha = ha * (1 - rc) * 0.8;
        ctx.beginPath(); ctx.ellipse(616, 84, 40 + rc * 70, (40 + rc * 70) * 0.62, 0, 0, 6.2832); ctx.stroke();
      }
      hand(ctx, 622, 70 + 22 * (1 - push), 0.98, ha);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(ms, 0, 0, ms, 0, 0);
  };
})();
