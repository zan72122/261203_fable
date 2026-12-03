/* ロケット打ち上げ — 発射台（移動発射台・へその緒の塔・避雷塔・明かり・水の噴射） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam, TAU = U.TAU;
  var pad = RK.pad = {
    mlX: 0,            /* 移動発射台の位置（入れかえのとき動く） */
    arm: 0,            /* 0: つながっている → 1: 離れた */
    deluge: 0,         /* 水の噴射の強さ */
    scorch: 0,         /* 打ち上げ後のすす */
    lightCol: null, lightOn: 0, lightRate: 1, lightLevel: 0,
    flood: 0,          /* 夜の投光器 */
    old: null          /* 入れかえで出ていく空の発射台 */
  };
  var DECK = 10;       /* 発射台の上面の高さ */
  pad.DECK = DECK;
  var ARMS = [33, 41, 52, 61];
  var ARM_X0 = 13, ARM_X1 = [2.05, 2.05, 2.05, 2.1];
  var P = {};
  var TK = 14, TW = 13, TH = 88, TX0 = 11.5;     /* 塔の絵：14px/m、x 11.5〜24.5、高さ 88m */
  var towerImg = null;

  function buildTower() {
    var K = TK, c = U.canvas(TW * K, TH * K), x = c.getContext('2d');
    function X(m) { return (m - TX0) * K; }
    function Y(m) { return (TH - m) * K; }
    var top = 72, cols = [13, 16, 19, 22], h, i;
    /* 奥の昇降機の箱（格子のすきまから見える） */
    x.fillStyle = 'rgba(78,84,94,0.75)'; x.fillRect(X(15.7), Y(top), 2.6 * K, top * K);
    x.fillStyle = 'rgba(60,66,76,0.35)'; x.fillRect(X(13), Y(top), 9 * K, top * K);
    /* ななめの筋かい */
    x.strokeStyle = '#8c949e'; x.lineWidth = 0.2 * K; x.lineCap = 'butt';
    x.beginPath();
    for (h = 0; h < top - 0.1; h += 3.6) {
      for (i = 0; i < cols.length - 1; i++) {
        var a = cols[i], b = cols[i + 1];
        x.moveTo(X(a), Y(h)); x.lineTo(X(b), Y(h + 3.6));
        x.moveTo(X(b), Y(h)); x.lineTo(X(a), Y(h + 3.6));
      }
    }
    x.stroke();
    /* 横の梁 */
    for (h = 0; h <= top + 0.01; h += 3.6) {
      x.fillStyle = '#6a727c'; x.fillRect(X(12.8), Y(h) - 0.22 * K, 9.4 * K, 0.4 * K);
      x.fillStyle = 'rgba(220,226,232,0.6)'; x.fillRect(X(12.8), Y(h) - 0.22 * K, 9.4 * K, 0.1 * K);
    }
    /* 柱（左が日なた） */
    for (i = 0; i < cols.length; i++) {
      var cx = cols[i], wdt = (i === 0 || i === 3) ? 0.75 : 0.5;
      var lg = x.createLinearGradient(X(cx - wdt / 2), 0, X(cx + wdt / 2), 0);
      lg.addColorStop(0, '#e2e6ea'); lg.addColorStop(0.45, '#a9b0b8'); lg.addColorStop(1, '#5f666f');
      x.fillStyle = lg; x.fillRect(X(cx - wdt / 2), Y(top), wdt * K, top * K);
    }
    /* 作業床と手すり */
    var floors = [11, 23, 31, 42, 51, 60, 68];
    for (i = 0; i < floors.length; i++) {
      var fy = floors[i];
      x.fillStyle = '#4d535b'; x.fillRect(X(12.2), Y(fy), 10.6 * K, 0.7 * K);
      x.fillStyle = '#c3c8ce'; x.fillRect(X(12.2), Y(fy), 10.6 * K, 0.16 * K);
      x.strokeStyle = 'rgba(210,214,220,0.9)'; x.lineWidth = 0.1 * K;
      x.beginPath(); x.moveTo(X(12.2), Y(fy + 1.1)); x.lineTo(X(22.8), Y(fy + 1.1));
      for (var px = 12.4; px < 22.9; px += 1.5) { x.moveTo(X(px), Y(fy)); x.lineTo(X(px), Y(fy + 1.1)); }
      x.stroke();
    }
    /* 小部屋 */
    function room(x0, y0, w, hh, col) {
      x.fillStyle = col; x.fillRect(X(x0), Y(y0 + hh), w * K, hh * K);
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(X(x0), Y(y0 + hh), w * K, 0.25 * K);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(X(x0 + w - 0.5), Y(y0 + hh), 0.5 * K, hh * K);
      x.fillStyle = 'rgba(40,60,80,0.7)'; x.fillRect(X(x0 + w * 0.25), Y(y0 + hh * 0.7), w * 0.3 * K, hh * 0.3 * K);
    }
    room(19.2, 31.7, 4.2, 3.2, '#d9dcde'); room(19.6, 51.7, 3.6, 2.8, '#d0d4d8'); room(13.2, 11.7, 4.5, 3.4, '#cfd3d6');
    /* てっぺん：ふた・クレーン・避雷針 */
    x.fillStyle = '#7c838c'; x.fillRect(X(12.4), Y(top + 1.6), 10.2 * K, 1.6 * K);
    x.fillStyle = '#dfe3e7'; x.fillRect(X(12.4), Y(top + 1.6), 10.2 * K, 0.3 * K);
    x.strokeStyle = '#8d949c'; x.lineWidth = 0.35 * K;
    x.beginPath(); x.moveTo(X(20.5), Y(top + 1.6)); x.lineTo(X(20.5), Y(top + 6)); x.lineTo(X(12.2), Y(top + 4.2)); x.stroke();
    x.lineWidth = 0.12 * K; x.beginPath(); x.moveTo(X(12.6), Y(top + 4.3)); x.lineTo(X(12.6), Y(top + 1.2)); x.stroke();
    x.fillStyle = '#9aa1a9';
    x.beginPath(); x.moveTo(X(17.1), Y(top + 1.6)); x.lineTo(X(17.9), Y(top + 1.6)); x.lineTo(X(17.55), Y(TH - 0.2)); x.lineTo(X(17.45), Y(TH - 0.2)); x.closePath(); x.fill();
    return c;
  }

  pad.init = function () { towerImg = buildTower(); };

  /* 発射台を描くための変換（ローカルは m、y は上が負） */
  pad.begin = function (ctx) {
    cam.proj(0, 0, RK.PAD_Z, P);
    var d = V.dpr;
    this.ox = P.x; this.oy = P.y; this.s = P.s;
    ctx.setTransform(d * P.s, 0, 0, d * P.s, d * P.x, d * P.y);
    return P.s;
  };
  pad.toScreen = function (x, y, out) { out.x = this.ox + x * this.s; out.y = this.oy - y * this.s; out.s = this.s; return out; };

  /* ---------- 動かない設備（うしろ） ---------- */
  function mast(ctx, x0, hgt) {
    ctx.strokeStyle = '#8e959e'; ctx.lineWidth = 0.45;
    ctx.beginPath(); ctx.moveTo(x0 - 1.2, 0); ctx.lineTo(x0 - 0.25, -hgt); ctx.moveTo(x0 + 1.2, 0); ctx.lineTo(x0 + 0.25, -hgt); ctx.stroke();
    ctx.lineWidth = 0.18; ctx.beginPath();
    for (var h = 0; h < hgt - 4; h += 4) {
      var w0 = 1.2 - 0.95 * h / hgt, w1 = 1.2 - 0.95 * (h + 4) / hgt;
      ctx.moveTo(x0 - w0, -h); ctx.lineTo(x0 + w1, -h - 4); ctx.moveTo(x0 + w0, -h); ctx.lineTo(x0 - w1, -h - 4);
    }
    ctx.stroke();
    ctx.lineWidth = 0.25; ctx.beginPath(); ctx.moveTo(x0, -hgt); ctx.lineTo(x0, -hgt - 6); ctx.stroke();
  }
  function tankSphere(ctx, x0, r, y0) {
    ctx.strokeStyle = '#8a9098'; ctx.lineWidth = 0.6; ctx.beginPath();
    for (var i = -2; i <= 2; i++) { ctx.moveTo(x0 + i * r * 0.38, 0); ctx.lineTo(x0 + i * r * 0.42, -y0); }
    ctx.stroke();
    var gr = ctx.createRadialGradient(x0 - r * 0.4, -y0 - r * 0.4, r * 0.1, x0, -y0, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#dfe3e8'); gr.addColorStop(1, '#a3abb6');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x0, -y0, r, 0, TAU); ctx.fill();
  }
  function building(ctx, x0, w, h, col) {
    ctx.fillStyle = col; ctx.fillRect(x0, -h, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x0, -h, w, 0.5);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x0 + w * 0.8, -h, w * 0.2, h);
    ctx.fillStyle = 'rgba(40,52,64,0.55)';
    for (var i = 0; i < 4; i++) ctx.fillRect(x0 + w * (0.1 + i * 0.18), -h * 0.62, w * 0.08, h * 0.22);
  }
  function floodPole(ctx, x0) {
    ctx.fillStyle = '#7d848c'; ctx.fillRect(x0 - 0.35, -40, 0.7, 40);
    ctx.fillStyle = '#5b6168'; ctx.fillRect(x0 - 3, -43.2, 6, 3.2);
    ctx.fillStyle = '#e8ecef';
    for (var i = 0; i < 4; i++) for (var j = 0; j < 2; j++) ctx.fillRect(x0 - 2.6 + i * 1.4, -42.8 + j * 1.4, 1.0, 1.0);
  }

  pad.drawBack = function (ctx) {
    /* 避雷塔と電線 */
    mast(ctx, -66, 118); mast(ctx, 92, 118);
    ctx.strokeStyle = 'rgba(60,64,70,0.7)'; ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.moveTo(-66, -123); ctx.quadraticCurveTo(13, -82, 92, -123); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-66, -118); ctx.lineTo(-110, 0); ctx.moveTo(92, -118); ctx.lineTo(140, 0); ctx.stroke();
    /* 給水塔・タンク・建物 */
    ctx.strokeStyle = '#8a9098'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-106, 0); ctx.lineTo(-104, -28); ctx.moveTo(-94, 0); ctx.lineTo(-96, -28); ctx.moveTo(-106, -10); ctx.lineTo(-94, -20); ctx.moveTo(-94, -10); ctx.lineTo(-106, -20); ctx.stroke();
    var tg = ctx.createLinearGradient(-106, 0, -94, 0); tg.addColorStop(0, '#f2f4f6'); tg.addColorStop(1, '#9ea7b2');
    ctx.fillStyle = tg; ctx.fillRect(-106.5, -39, 13, 11);
    ctx.fillStyle = '#c3cad2'; ctx.beginPath(); ctx.ellipse(-100, -39, 6.5, 1.4, 0, 0, TAU); ctx.fill();
    tankSphere(ctx, -150, 9, 12); tankSphere(ctx, 172, 7, 10);
    building(ctx, 110, 30, 8, '#d6d3cb'); building(ctx, -205, 26, 11, '#cfccc4');
    floodPole(ctx, -36); floodPole(ctx, 56);
    /* 炎を流す溝の壁（左右に口があいている） */
    ctx.fillStyle = '#bdb8ae';
    ctx.beginPath(); ctx.moveTo(-50, 0); ctx.lineTo(-47, -5); ctx.lineTo(-18, -5); ctx.lineTo(-18, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(54, 0); ctx.lineTo(51, -5); ctx.lineTo(27, -5); ctx.lineTo(27, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-47, -5, 29, 0.4); ctx.fillRect(27, -5, 24, 0.4);
    var sc = pad.scorch;
    ctx.fillStyle = 'rgba(28,24,22,' + (0.85).toFixed(2) + ')';
    ctx.fillRect(-50, -3.8, 4.2, 3.8); ctx.fillRect(49.8, -3.8, 4.2, 3.8);
    if (sc > 0) {
      ctx.fillStyle = 'rgba(40,34,30,' + (0.45 * sc).toFixed(3) + ')';
      ctx.fillRect(-58, -2, 12, 2); ctx.fillRect(50, -2, 12, 2);
    }
  };

  /* ---------- 移動発射台（塔ごと） ---------- */
  function drawML(ctx, mx, sc, armK, rocketOn) {
    /* 台車 */
    ctx.fillStyle = '#4f545a';
    var bx = [-15, -6, 13, 22];
    for (var i = 0; i < 4; i++) {
      ctx.fillRect(mx + bx[i] - 2.2, -3.2, 4.4, 2.2);
      ctx.fillStyle = '#2f3237';
      ctx.beginPath(); ctx.arc(mx + bx[i] - 1.2, -0.9, 0.9, 0, TAU); ctx.arc(mx + bx[i] + 1.2, -0.9, 0.9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4f545a';
    }
    /* 塔（絵） */
    ctx.drawImage(towerImg, mx + TX0, -DECK - TH, TW, TH);
    /* 台の本体 */
    var lg = ctx.createLinearGradient(0, -DECK, 0, -3);
    lg.addColorStop(0, '#8e949b'); lg.addColorStop(0.12, '#6c7279'); lg.addColorStop(1, '#4c5157');
    ctx.fillStyle = lg; ctx.fillRect(mx - 17, -DECK, 43, DECK - 3);
    ctx.fillStyle = '#c7ccd1'; ctx.fillRect(mx - 17, -DECK, 43, 0.45);
    ctx.fillStyle = 'rgba(30,33,37,0.5)';
    for (var rx = -14; rx < 26; rx += 3.4) ctx.fillRect(mx + rx, -DECK + 0.9, 0.35, DECK - 4.3);
    ctx.fillStyle = 'rgba(30,33,37,0.55)'; ctx.fillRect(mx - 17, -5.4, 43, 0.35);
    /* 黄色い注意の帯 */
    ctx.fillStyle = '#d6b23a'; ctx.fillRect(mx - 17, -3.9, 43, 0.6);
    /* 尾部の作業台（ロケットの横の低い塔） */
    ctx.fillStyle = '#7b8189'; ctx.fillRect(mx - 9.5, -DECK - 4.2, 3.2, 4.2); ctx.fillRect(mx + 6.4, -DECK - 4.2, 3.2, 4.2);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(mx - 9.5, -DECK - 4.2, 3.2, 0.3); ctx.fillRect(mx + 6.4, -DECK - 4.2, 3.2, 0.3);
    if (sc > 0) {
      /* すす：台の上面と側面を黒っぽく */
      var sg = ctx.createLinearGradient(mx - 17, 0, mx + 26, 0);
      sg.addColorStop(0, 'rgba(30,26,22,' + (0.25 * sc).toFixed(3) + ')'); sg.addColorStop(0.4, 'rgba(30,26,22,' + (0.55 * sc).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(30,26,22,' + (0.2 * sc).toFixed(3) + ')');
      ctx.fillStyle = sg; ctx.fillRect(mx - 17, -DECK, 43, DECK - 3);
      ctx.fillRect(mx - 9.5, -DECK - 4.2, 3.2, 4.2); ctx.fillRect(mx + 6.4, -DECK - 4.2, 3.2, 4.2);
    }
  }

  /* へその緒の腕：k=0 つながる / 1 たたむ（横から見ると短くなる） */
  function drawArms(ctx, mx, k) {
    for (var i = 0; i < ARMS.length; i++) {
      var y = ARMS[i], ang = U.smooth(i * 0.12, 0.55 + i * 0.12, k) * 1.45;
      var L = (ARM_X0 - ARM_X1[i]) * Math.cos(ang), x0 = mx + ARM_X0, x1 = x0 - L;
      var hh = 1.5;
      ctx.fillStyle = '#7c838b'; ctx.fillRect(x1, -y - hh, L, 0.35); ctx.fillRect(x1, -y - 0.35, L, 0.35);
      ctx.strokeStyle = '#8f969e'; ctx.lineWidth = 0.18; ctx.beginPath();
      var n = Math.max(1, Math.round(L / 1.6));
      for (var j = 0; j < n; j++) { var a = x1 + L * j / n, b = x1 + L * (j + 1) / n; ctx.moveTo(a, -y); ctx.lineTo((a + b) / 2, -y - hh); ctx.lineTo(b, -y); }
      ctx.stroke();
      /* ホース */
      ctx.strokeStyle = 'rgba(40,40,44,0.85)'; ctx.lineWidth = 0.32; ctx.beginPath();
      ctx.moveTo(x0, -y + 0.2); ctx.quadraticCurveTo((x0 + x1) / 2, -y + 2.2 * Math.max(0.2, L / 11), x1 + 0.3, -y + 0.4); ctx.stroke();
      /* 先の板 */
      ctx.fillStyle = k < 0.05 ? '#e9edf0' : '#b9c0c7'; ctx.fillRect(x1 - 0.25, -y - 1.7, 0.6, 2.4);
    }
  }

  /* 水の噴射（発射の音をやわらげる水） */
  var NOZ = [[-16.5, 1], [-11, 1], [24.5, -1], [19, -1]];
  function drawDeluge(ctx, mx, k, t) {
    if (k <= 0.01) return;
    ctx.strokeStyle = 'rgba(240,246,252,' + (0.55 * k).toFixed(3) + ')';
    ctx.lineWidth = 0.35; ctx.lineCap = 'round';
    ctx.beginPath();
    for (var i = 0; i < NOZ.length; i++) {
      var nx = mx + NOZ[i][0], dir = NOZ[i][1];
      for (var j = 0; j < 12; j++) {
        var u = (t * 1.3 + j / 12 + i * 0.37) % 1, T = 1.6;
        var tt = u * T, vx = dir * (6 + (j % 3)) * k, vy = 9 + (j % 4) * 1.2;
        var x = nx + vx * tt, y = DECK + 0.5 + vy * tt - 4.9 * tt * tt;
        if (y < DECK - 0.3) continue;
        var tt2 = tt + 0.06, x2 = nx + vx * tt2, y2 = DECK + 0.5 + vy * tt2 - 4.9 * tt2 * tt2;
        ctx.moveTo(x, -y); ctx.lineTo(x2, -y2);
      }
    }
    ctx.stroke();
  }

  /* 発射台ぜんたい。rocketDraw はロケットを描く関数（台の上にいるとき） */
  pad.draw = function (ctx, rocketDraw) {
    this.begin(ctx);
    this.drawBack(ctx);
    var t = RK.time || 0;
    if (this.old) drawML(ctx, this.old.x, 1, 1, false);
    drawML(ctx, this.mlX, this.scorch, this.arm, true);
    if (rocketDraw) rocketDraw(ctx, this.mlX);
    drawArms(ctx, this.mlX, this.arm);
    if (this.old) drawArms(ctx, this.old.x, 1);
    drawDeluge(ctx, this.mlX, this.deluge, t);
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  };

  /* 夜：投光器に照らされたロケットと塔（色づけのあとにもう一度、明るく描く） */
  pad.drawFloodLit = function (ctx, rocketDraw) {
    var k = this.flood;
    this.begin(ctx);
    ctx.globalAlpha = 0.35 * k;
    ctx.drawImage(towerImg, this.mlX + TX0, -DECK - TH, TW, TH);
    if (rocketDraw) {
      /* 光のすじ */
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      var fl = [-36, 56];
      for (var i = 0; i < 2; i++) {
        var fx = fl[i], g = ctx.createLinearGradient(fx, -42, this.mlX, -30);
        g.addColorStop(0, 'rgba(200,215,255,' + (0.06 * k).toFixed(3) + ')'); g.addColorStop(1, 'rgba(200,215,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(fx, -42); ctx.lineTo(this.mlX - 4, -70); ctx.lineTo(this.mlX + 4, -12); ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.72 * k;
      rocketDraw(ctx, this.mlX);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  };

  /* ---------- 明かり（色でカウントダウン） ---------- */
  var LIGHTS = [[13, 26], [22, 26], [13, 46], [22, 46], [13, 66], [22, 66], [17.5, 97.5], [-17, 10.3], [26, 10.3], [-8.2, 14.2], [8.2, 14.2]];
  pad.lightPos = LIGHTS;
  pad.drawLights = function (ctx) {
    var lv = this.lightLevel;
    var S = RK.spr, Q = {};
    this.begin(ctx); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    if (lv > 0.01 && this.lightCol) {
      var im = S.glows[this.lightCol], col = S.COL[this.lightCol];
      /* ランプそのもの（はっきりした色の丸） */
      ctx.globalCompositeOperation = 'source-over';
      for (var k = 0; k < LIGHTS.length; k++) {
        this.toScreen(this.mlX + LIGHTS[k][0], LIGHTS[k][1], Q);
        var rr = Math.max(2.2, 0.75 * Q.s) * (k === 6 ? 1.3 : 1);
        ctx.fillStyle = U.rgb([40 + (col[0] - 40) * lv, 40 + (col[1] - 40) * lv, 40 + (col[2] - 40) * lv]);
        ctx.beginPath(); ctx.arc(Q.x, Q.y, rr, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < LIGHTS.length; i++) {
        var L = LIGHTS[i];
        this.toScreen(this.mlX + L[0], L[1], Q);
        var R = Math.max(7, 6.5 * Q.s) * (i === 6 ? 1.4 : 1);
        ctx.globalAlpha = lv * 0.8;
        ctx.drawImage(im, Q.x - R, Q.y - R, R * 2, R * 2);
      }
    }
    /* 夜の投光器 */
    if (this.flood > 0.01) {
      var fl = [[-36, 41.5], [56, 41.5]];
      for (var j = 0; j < 2; j++) {
        this.toScreen(fl[j][0], fl[j][1], Q);
        var R2 = Math.max(8, 9 * Q.s);
        ctx.globalAlpha = this.flood;
        ctx.drawImage(S.glows.white, Q.x - R2, Q.y - R2, R2 * 2, R2 * 2);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  /* 蒸気の出口などで使う（世界座標） */
  pad.armTip = function (i) { return { x: this.mlX + ARM_X1[i] + 0.3, y: ARMS[i] }; };
  pad.ARMS = ARMS;
  pad.trenchL = -48; pad.trenchR = 52;
})(window);
