'use strict';
/* 公園の背景（最初に一度だけ描いて使い回す）と、
   石けん水のトレー・小さな台とボウルの描画 */
(function (BB) {
  var TAU = BB.TAU;
  var Scene = {};
  BB.Scene = Scene;

  // 世界の配置
  Scene.TRAY = { x: 0, y: 850, rx: 290 };             // 巨大な輪の石けん水の面
  Scene.BOWL = { x: -1015, y: 694, rx: 47 };          // 小さなボウルの水面
  Scene.TUB = { x: -620, y: 806, rx: 70 };            // 中くらいのたらいの水面
  Scene.FEET_Y = 836;                                 // 女の子の足もと（踏み台の上）
  Scene.GROUND_Y = 885;                               // 芝の上に立つときの足もと

  var bg = null, bgX0 = 0, bgW = 0, bgPPU = 1;

  function blob(g, x, y, rx, ry, col) {
    g.fillStyle = col;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
  }
  function softBlob(g, x, y, r, rgb, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* x0..x1: 世界の左右のはし, ppu: 1単位あたりのピクセル数 */
  Scene.build = function (x0, x1, ppu) {
    if (bg) { bg.width = 1; bg.height = 1; }        // 前の背景のメモリをすぐ返す
    var worldW = x1 - x0;
    bgX0 = x0; bgW = worldW; bgPPU = ppu;
    var W = Math.round(worldW * ppu), H = Math.round(1000 * ppu);
    var rnd = BB.rng(20261203);
    var dens = worldW / 1430;                       // 横に長いぶんだけ数をふやす
    function N(n) { return Math.round(n * dens); }
    function rx() { return x0 + rnd() * worldW; }

    // --- 1) ぼかした遠景（小さく描いて引き伸ばす＝ピントの外） ---
    var q = 0.2;                                    // 世界1単位 = 0.2px
    var lw = Math.ceil(worldW * q), lh = Math.ceil(1000 * q);
    var lo = BB.makeCanvas(lw, lh), g = lo.getContext('2d');
    g.setTransform(q, 0, 0, q, -x0 * q, 0);           // 世界座標で描く

    var sky = g.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#7fb8ec'); sky.addColorStop(0.45, '#b4d9f6'); sky.addColorStop(1, '#e6f3fb');
    g.fillStyle = sky; g.fillRect(x0, 0, worldW, 500);
    softBlob(g, -560, 30, 520, '255,250,225', 0.95);  // 太陽のにじみ
    softBlob(g, -560, 30, 180, '255,255,245', 0.9);
    var i;
    for (i = 0; i < N(7); i++) {                      // 雲
      var cxp = rx(), cyp = 30 + rnd() * 110;
      softBlob(g, cxp, cyp, 90 + rnd() * 120, '255,255,255', 0.55);
      softBlob(g, cxp + 70, cyp + 14, 70 + rnd() * 60, '255,255,255', 0.45);
    }

    // 遠くの木立（うすく青みがかる）
    var nf = N(60);
    for (i = 0; i < nf; i++) {
      var fx = x0 + (i / (nf - 1)) * worldW + (rnd() - 0.5) * 30;
      var fy = 250 + 40 * BB.fbm(i * 0.21, 3.3, 5, 3) + rnd() * 20;
      blob(g, fx, fy + 60, 46 + rnd() * 34, 70 + rnd() * 30, 'rgb(' + (58 + rnd() * 16 | 0) + ',' + (104 + rnd() * 20 | 0) + ',' + (78 + rnd() * 14 | 0) + ')');
    }
    g.fillStyle = '#3f7350'; g.fillRect(x0, 300, worldW, 220);

    // 手前の木立（濃い緑。シャボン玉の色がよく見える背景）。世界のはしでは低くなる
    for (i = 0; i < N(90); i++) {
      var tx = x0 - 40 + rnd() * (worldW + 80);
      var eR = BB.clamp((tx - (x1 - 720)) / 720, 0, 1), eL = BB.clamp(((x0 + 500) - tx) / 500, 0, 1);
      var edge = Math.max(eR, eL);
      var top = 150 + 90 * BB.fbm(tx * 0.004 + 9, 1.7, 7, 3) - 60 * edge * edge + rnd() * 60;
      var rr = 60 + rnd() * 70;
      var sh = rnd();
      blob(g, tx, top + rr, rr, rr * (0.8 + rnd() * 0.4),
        'rgb(' + (20 + sh * 22 | 0) + ',' + (58 + sh * 34 | 0) + ',' + (30 + sh * 16 | 0) + ')');
    }
    var tg = g.createLinearGradient(0, 250, 0, 500);
    tg.addColorStop(0, 'rgba(24,62,34,0.0)'); tg.addColorStop(0.3, 'rgba(22,58,32,0.9)'); tg.addColorStop(1, 'rgba(14,42,24,1)');
    g.fillStyle = tg; g.fillRect(x0, 250, worldW, 250);
    // 葉の間の光（玉ボケ）
    for (i = 0; i < N(150); i++) {
      var bx = rx(), by = 130 + rnd() * 330;
      var br = 10 + rnd() * 26;
      var kind = rnd();
      var col = kind < 0.5 ? '96,150,70' : (kind < 0.8 ? '150,190,90' : '210,230,170');
      softBlob(g, bx, by, br * 1.6, col, 0.10 + rnd() * 0.22);
    }
    for (i = 0; i < N(26); i++) {                     // 上の方は空がのぞく
      softBlob(g, rx(), 120 + rnd() * 150, 14 + rnd() * 26, '215,236,250', 0.35 + rnd() * 0.3);
    }
    // 左上から差す光
    softBlob(g, -540, 190, 430, '255,244,190', 0.26);

    // 芝生
    var lawn = g.createLinearGradient(0, 468, 0, 1000);
    lawn.addColorStop(0, '#2c6a34'); lawn.addColorStop(0.10, '#4f9242'); lawn.addColorStop(0.45, '#4c8f3d'); lawn.addColorStop(1, '#2f6f31');
    g.fillStyle = lawn; g.fillRect(x0, 468, worldW, 540);
    var shd = g.createLinearGradient(0, 462, 0, 560);
    shd.addColorStop(0, 'rgba(12,40,22,0.95)'); shd.addColorStop(1, 'rgba(12,40,22,0)');
    g.fillStyle = shd; g.fillRect(x0, 462, worldW, 100);
    for (i = 0; i < N(46); i++) {                     // 木もれ日
      var lx = rx(), ly = 520 + rnd() * 470;
      var ls = (ly - 430) / 500;
      g.save(); g.translate(lx, ly); g.scale(1, 0.32);
      softBlob(g, 0, 0, (50 + rnd() * 110) * ls, rnd() < 0.6 ? '190,225,110' : '30,84,40', 0.16 + rnd() * 0.14);
      g.restore();
    }
    // ピントの外の手前の葉（巨大な輪を見る画面の上のすみ・世界のはし）
    var leafX = [x0 + 20, -700, x1 - 20];
    for (i = 0; i < 24; i++) {
      var side = i % 2 ? 1 : -1, lxc = leafX[i % 3];
      var px = lxc + side * rnd() * 230, py = -20 + rnd() * 110;
      softBlob(g, px, py, 80 + rnd() * 90, i % 3 ? '26,72,36' : '60,120,52', 0.75);
    }

    // --- 2) 引き伸ばして合成 ---
    bg = BB.makeCanvas(W, H);
    var b = bg.getContext('2d');
    var mid = BB.makeCanvas(lw * 2.5, lh * 2.5), mg = mid.getContext('2d');
    mg.imageSmoothingEnabled = true; mg.imageSmoothingQuality = 'high';
    mg.drawImage(lo, 0, 0, mid.width, mid.height);
    b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'high';
    b.drawImage(mid, 0, 0, W, H);
    lo.width = lo.height = 1; mid.width = mid.height = 1;

    // --- 3) ピントの合う手前の細部 ---
    b.setTransform(ppu, 0, 0, ppu, -x0 * ppu, 0);
    // 芝の葉
    b.lineCap = 'round';
    for (i = 0; i < N(2600); i++) {
      var gy = 540 + Math.pow(rnd(), 0.7) * 470;
      var gx = rx();
      var gs = (gy - 440) / 520;
      var gl = (5 + rnd() * 9) * gs;
      var lean = (rnd() - 0.5) * 5 * gs;
      var light = rnd();
      b.strokeStyle = light < 0.55 ? 'rgba(36,96,44,0.35)' : (light < 0.9 ? 'rgba(120,180,80,0.32)' : 'rgba(200,230,130,0.3)');
      b.lineWidth = 1.1 * gs + 0.3;
      b.beginPath(); b.moveTo(gx, gy); b.quadraticCurveTo(gx + lean * 0.3, gy - gl * 0.6, gx + lean, gy - gl); b.stroke();
    }
    // 小さな花
    for (i = 0; i < N(70); i++) {
      var fy2 = 560 + Math.pow(rnd(), 0.8) * 430;
      var fx2 = rx();
      // トレー・たらい・台のまわりには置かない
      if (Math.abs(fx2) < 350 && fy2 > 720) continue;
      if (fx2 > -1180 && fx2 < -910 && fy2 > 780) continue;
      if (fx2 > -760 && fx2 < -500 && fy2 > 770) continue;
      var fs = (fy2 - 430) / 520, pr = 2.6 * fs + 0.6;
      var pc = rnd();
      var pcol = pc < 0.5 ? '#ffffff' : (pc < 0.75 ? '#ffe9a8' : '#ffc9dc');
      b.fillStyle = 'rgba(30,80,40,0.4)';
      b.fillRect(fx2 - 0.4 * fs, fy2, 0.8 * fs, 6 * fs);
      b.fillStyle = pcol;
      for (var p = 0; p < 5; p++) {
        var pa = p / 5 * TAU + rnd();
        b.beginPath(); b.ellipse(fx2 + Math.cos(pa) * pr, fy2 + Math.sin(pa) * pr * 0.7, pr * 0.8, pr * 0.6, 0, 0, TAU); b.fill();
      }
      b.fillStyle = '#f2b530';
      b.beginPath(); b.arc(fx2, fy2, pr * 0.6, 0, TAU); b.fill();
    }
    // 地面に落ちる影（トレー・たらい・台・支柱）
    b.save(); b.translate(26, 884); b.scale(1, 0.30);
    softBlob(b, 0, 0, 400, '10,40,20', 0.55); b.restore();
    b.save(); b.translate(Scene.BOWL.x + 10, 882); b.scale(1, 0.22);
    softBlob(b, 0, 0, 130, '10,40,20', 0.5); b.restore();
    b.save(); b.translate(Scene.TUB.x + 12, 886); b.scale(1, 0.26);
    softBlob(b, 0, 0, 120, '10,40,20', 0.5); b.restore();
    // 上と下、世界の両はしを少し落として写真らしく（カメラが動くので横は はしだけ）
    b.setTransform(1, 0, 0, 1, 0, 0);
    var vt = b.createLinearGradient(0, 0, 0, H);
    vt.addColorStop(0, 'rgba(0,20,10,0.30)'); vt.addColorStop(0.16, 'rgba(0,20,10,0)');
    vt.addColorStop(0.86, 'rgba(0,20,10,0)'); vt.addColorStop(1, 'rgba(0,20,10,0.30)');
    b.fillStyle = vt; b.fillRect(0, 0, W, H);
    var ew = 380 * ppu;
    var vr = b.createLinearGradient(W - ew, 0, W, 0);
    vr.addColorStop(0, 'rgba(0,20,10,0)'); vr.addColorStop(1, 'rgba(0,20,10,0.32)');
    b.fillStyle = vr; b.fillRect(W - ew, 0, ew, H);
    var vl = b.createLinearGradient(0, 0, ew, 0);
    vl.addColorStop(0, 'rgba(0,20,10,0.32)'); vl.addColorStop(1, 'rgba(0,20,10,0)');
    b.fillStyle = vl; b.fillRect(0, 0, ew, H);
  };

  Scene.drawBackground = function (ctx) {
    ctx.drawImage(bg, bgX0, 0, bgW, 1000);
  };
  // 世界の一部（x,y,w,h）だけを描く（内側から見る画面で使う）
  Scene.drawBackgroundPart = function (ctx, sx, sy, sw, sh, dx, dy, dw, dh) {
    var k = bgPPU;
    ctx.drawImage(bg, (sx - bgX0) * k, sy * k, sw * k, sh * k, dx, dy, dw, dh);
  };
  Scene.bgRange = function () { return [bgX0, bgX0 + bgW]; };

  // ---------------------------------------------------------------
  // 石けん水のトレー
  // ---------------------------------------------------------------
  var ripples = [];
  /* 水面の波紋: (x,y)=水面上の点（世界座標）, r0→r1 に広がる */
  Scene.ripple = function (x, y, r0, r1, life, strength) {
    if (ripples.length > 40) ripples.shift();
    ripples.push({ x: x, y: y, r0: r0, r1: r1, t: 0, life: life, s: strength == null ? 1 : strength });
  };
  Scene.update = function (dt) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      ripples[i].t += dt;
      if (ripples[i].t > ripples[i].life) ripples.splice(i, 1);
    }
  };
  function drawRipples(ctx, yMin, yMax, xMin, xMax) {
    for (var i = 0; i < ripples.length; i++) {
      var rp = ripples[i];
      if (rp.y < yMin || rp.y > yMax || rp.x < xMin || rp.x > xMax) continue;
      var u = rp.t / rp.life, r = BB.lerp(rp.r0, rp.r1, BB.easeOut(u));
      var k = BB.persp(rp.y);
      var a = (1 - u) * 0.5 * rp.s;
      ctx.lineWidth = 1.2 + 1.6 * (1 - u);
      ctx.strokeStyle = 'rgba(255,255,255,' + a + ')';
      ctx.beginPath(); ctx.ellipse(rp.x, rp.y, r, r * k, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,60,90,' + a * 0.5 + ')';
      ctx.beginPath(); ctx.ellipse(rp.x, rp.y + 1.5, r * 0.97, r * 0.97 * k, 0, 0, TAU); ctx.stroke();
    }
  }

  var foam = null;
  function makeFoam() {
    var rnd = BB.rng(77), T = Scene.TRAY, k = BB.persp(T.y), out = [];
    for (var i = 0; i < 46; i++) {
      var a = rnd() * TAU, rr = T.rx * (0.93 + rnd() * 0.05);
      // ふちに寄った泡のかたまり
      a = Math.round(a * 2.2) / 2.2 + (rnd() - 0.5) * 0.35;
      out.push({ x: T.x + Math.cos(a) * rr, y: T.y + Math.sin(a) * rr * k, r: 1.6 + rnd() * 3.6 });
    }
    return out;
  }

  /* reflect(ctx): 水面に映るものを描く関数（水面の形に切り抜いた状態で呼ぶ） */
  Scene.drawTrayBack = function (ctx, time, reflect) {
    var T = Scene.TRAY, k = BB.persp(T.y);
    var rimY = T.y - 9, rimRx = T.rx + 24, rimK = BB.persp(rimY);
    var baseY = T.y + 24, baseRx = T.rx + 15, baseK = BB.persp(baseY);
    // 外側の壁
    var wg = ctx.createLinearGradient(T.x - rimRx, 0, T.x + rimRx, 0);
    wg.addColorStop(0, '#8fe0dc'); wg.addColorStop(0.3, '#5cc3c6'); wg.addColorStop(0.75, '#3a9fae'); wg.addColorStop(1, '#2c8597');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(T.x, rimY, rimRx, rimRx * rimK, 0, 0, Math.PI, false);
    ctx.ellipse(T.x, baseY, baseRx, baseRx * baseK, 0, Math.PI, 0, true);
    ctx.closePath(); ctx.fill();
    // ふちの上面
    ctx.fillStyle = '#b9f0ea';
    ctx.beginPath(); ctx.ellipse(T.x, rimY, rimRx, rimRx * rimK, 0, 0, TAU); ctx.fill();
    // 内側の壁（奥）
    ctx.fillStyle = '#2f8d9c';
    ctx.beginPath(); ctx.ellipse(T.x, rimY + 1, T.rx + 9, (T.rx + 9) * rimK, 0, 0, TAU); ctx.fill();
    // 石けん水の面: 奥は木立、手前は空を映す
    var lg = ctx.createLinearGradient(0, T.y - T.rx * k, 0, T.y + T.rx * k);
    lg.addColorStop(0, '#2d6a55'); lg.addColorStop(0.35, '#5f9d92'); lg.addColorStop(0.7, '#a9d3e6'); lg.addColorStop(1, '#d9eefa');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.ellipse(T.x, T.y, T.rx, T.rx * k, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(T.x, T.y, T.rx, T.rx * k, 0, 0, TAU); ctx.clip();
    // 石けんの虹色のうすい照り
    var sh = [['255,170,220', -150, 30, 120], ['150,235,220', 120, 46, 150], ['255,240,160', -20, 62, 130], ['170,190,255', 190, 10, 90]];
    for (var i = 0; i < sh.length; i++) {
      var s = sh[i], ox = Math.sin(time * 0.13 + i * 1.7) * 26;
      ctx.save(); ctx.translate(T.x + s[1] + ox, T.y + s[2]); ctx.scale(1, k * 0.9);
      softBlob(ctx, 0, 0, s[3], s[0], 0.20); ctx.restore();
    }
    // 太陽側のかがやき
    ctx.save(); ctx.translate(T.x - 150, T.y + 20); ctx.scale(1, k);
    softBlob(ctx, 0, 0, 150, '255,255,245', 0.42); ctx.restore();
    if (reflect) reflect(ctx);
    drawRipples(ctx, T.y - 120, T.y + 120, T.x - T.rx - 20, T.x + T.rx + 20);
    ctx.restore();
    // ふちの泡
    if (!foam) foam = makeFoam();
    for (i = 0; i < foam.length; i++) {
      var f = foam[i];
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(f.x - f.r * 0.3, f.y - f.r * 0.3, f.r * 0.35, 0, TAU); ctx.fill();
    }
    // 踏み台（まんなか）
    var py = Scene.FEET_Y, prx = 70, pk = BB.persp(py);
    var pg = ctx.createLinearGradient(-prx, 0, prx, 0);
    pg.addColorStop(0, '#e9c79a'); pg.addColorStop(0.5, '#c99e6c'); pg.addColorStop(1, '#a37a4f');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(T.x, py, prx, prx * pk, 0, 0, Math.PI, false);
    ctx.ellipse(T.x, T.y + 3, prx, prx * k, 0, Math.PI, 0, true);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4dcb6';
    ctx.beginPath(); ctx.ellipse(T.x, py, prx, prx * pk, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(170,125,80,0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(T.x, py, prx * 0.62, prx * 0.62 * pk, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(T.x, py, prx * 0.3, prx * 0.3 * pk, 0, 0, TAU); ctx.stroke();
    // 踏み台が水にふれる線
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(T.x, T.y + 3, prx + 1, (prx + 1) * k, 0, 0.1, Math.PI - 0.1, false); ctx.stroke();
  };

  // 手前のふち（膜より手前に描く）
  Scene.drawTrayFront = function (ctx) {
    var T = Scene.TRAY;
    var rimY = T.y - 9, rimRx = T.rx + 24, rimK = BB.persp(rimY);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#b9f0ea'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.ellipse(T.x, rimY, rimRx - 7, (rimRx - 7) * rimK, 0, 0.02, Math.PI - 0.02, false); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(T.x, rimY - 1, rimRx - 6, (rimRx - 6) * rimK, 0, 0.9, 2.4, false); ctx.stroke();
  };

  // ---------------------------------------------------------------
  // 中くらいのたらい（少し大きな輪っか用）と、その支柱
  // ---------------------------------------------------------------
  Scene.TSTAND = { poleX: -735, armY: 296, pulleyX: -620 };
  Scene.drawTubBack = function (ctx, time) {
    var U = Scene.TUB, S = Scene.TSTAND;
    // 支柱と腕（たらいの左うしろ）
    var dir = S.pulleyX > S.poleX ? 1 : -1;
    var pgr = ctx.createLinearGradient(S.poleX - 7, 0, S.poleX + 7, 0);
    pgr.addColorStop(0, '#e3bf8e'); pgr.addColorStop(1, '#a87c4e');
    ctx.fillStyle = pgr;
    ctx.fillRect(S.poleX - 6, S.armY - 4, 12, 890 - S.armY);
    ctx.beginPath(); ctx.ellipse(S.poleX, 889, 24, 6.5, 0, 0, TAU); ctx.fillStyle = '#9a7146'; ctx.fill();
    ctx.fillStyle = '#d9b382';
    ctx.beginPath();
    ctx.moveTo(S.poleX - dir * 10, S.armY - 6); ctx.lineTo(S.pulleyX + dir * 16, S.armY - 6);
    ctx.quadraticCurveTo(S.pulleyX + dir * 24, S.armY, S.pulleyX + dir * 16, S.armY + 6);
    ctx.lineTo(S.poleX - dir * 10, S.armY + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a87c4e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(S.poleX + dir * 4, S.armY + 46); ctx.lineTo(S.poleX + dir * 46, S.armY + 5); ctx.stroke();
    ctx.fillStyle = '#f0f0ea'; ctx.beginPath(); ctx.arc(S.pulleyX, S.armY + 12, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9aa6ad'; ctx.beginPath(); ctx.arc(S.pulleyX, S.armY + 12, 3, 0, TAU); ctx.fill();
    // たらい（うす紫のほうろう）
    var rimY = U.y - 5, rimRx = U.rx + 13, rk = BB.persp(rimY);
    var baseY = 882, baseRx = U.rx - 2, bk = BB.persp(baseY);
    var wg = ctx.createLinearGradient(U.x - rimRx, 0, U.x + rimRx, 0);
    wg.addColorStop(0, '#e6dcff'); wg.addColorStop(0.35, '#c4b2f2'); wg.addColorStop(0.8, '#9c86d8'); wg.addColorStop(1, '#836cc4');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(U.x, rimY, rimRx, rimRx * rk, 0, 0, Math.PI, false);
    ctx.ellipse(U.x, baseY, baseRx, baseRx * bk, 0, Math.PI, 0, true);
    ctx.closePath(); ctx.fill();
    // 胴のつやと、まんなかの帯
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(U.x, 846, U.rx + 6, (U.rx + 6) * BB.persp(846), 0, 0.15, Math.PI - 0.15, false); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.ellipse(U.x - rimRx * 0.55, 842, 7, 26, 0.12, 0, TAU); ctx.fill();
    ctx.fillStyle = '#efe8ff';
    ctx.beginPath(); ctx.ellipse(U.x, rimY, rimRx, rimRx * rk, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7d68bd';
    ctx.beginPath(); ctx.ellipse(U.x, rimY + 1, U.rx + 4, (U.rx + 4) * rk, 0, 0, TAU); ctx.fill();
    // 石けん水
    var k = BB.persp(U.y);
    var lg = ctx.createLinearGradient(0, U.y - U.rx * k, 0, U.y + U.rx * k);
    lg.addColorStop(0, '#3f7f74'); lg.addColorStop(0.45, '#7fb6b0'); lg.addColorStop(1, '#d8eefa');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.ellipse(U.x, U.y, U.rx, U.rx * k, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(U.x, U.y, U.rx, U.rx * k, 0, 0, TAU); ctx.clip();
    ctx.save(); ctx.translate(U.x - 22 + Math.sin(time * 0.2) * 6, U.y + 3); ctx.scale(1, k);
    softBlob(ctx, 0, 0, 44, '255,255,255', 0.45); ctx.restore();
    ctx.save(); ctx.translate(U.x + 26, U.y - 2); ctx.scale(1, k);
    softBlob(ctx, 0, 0, 36, '255,190,230', 0.22); ctx.restore();
    drawRipples(ctx, U.y - 30, U.y + 30, U.x - U.rx - 10, U.x + U.rx + 10);
    ctx.restore();
  };
  Scene.drawTubFront = function (ctx) {
    var U = Scene.TUB, rimY = U.y - 5, rimRx = U.rx + 13, rk = BB.persp(rimY);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#efe8ff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(U.x, rimY, rimRx - 4.5, (rimRx - 4.5) * rk, 0, 0.03, Math.PI - 0.03, false); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(U.x, rimY - 1, rimRx - 4, (rimRx - 4) * rk, 0, 0.8, 2.3, false); ctx.stroke();
  };

  // ---------------------------------------------------------------
  // 小さな台とボウル、ひもをかける支柱
  // ---------------------------------------------------------------
  Scene.STAND = { poleX: -1150, armY: 372, pulleyX: -1015 };
  Scene.drawTableBack = function (ctx, time) {
    var B = Scene.BOWL, S = Scene.STAND;
    var topY = B.y + 13, trx = 78, tk = BB.persp(topY);
    // 支柱
    var pgr = ctx.createLinearGradient(S.poleX - 7, 0, S.poleX + 7, 0);
    pgr.addColorStop(0, '#e3bf8e'); pgr.addColorStop(1, '#a87c4e');
    ctx.fillStyle = pgr;
    ctx.fillRect(S.poleX - 6, S.armY - 4, 12, 892 - S.armY);
    ctx.beginPath(); ctx.ellipse(S.poleX, 890, 26, 7, 0, 0, TAU); ctx.fillStyle = '#9a7146'; ctx.fill();
    ctx.fillStyle = '#d9b382';
    ctx.beginPath();
    ctx.moveTo(S.poleX - 10, S.armY - 6); ctx.lineTo(S.pulleyX + 16, S.armY - 6);
    ctx.quadraticCurveTo(S.pulleyX + 24, S.armY, S.pulleyX + 16, S.armY + 6);
    ctx.lineTo(S.poleX - 10, S.armY + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a87c4e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(S.poleX + 4, S.armY + 44); ctx.lineTo(S.poleX + 44, S.armY + 5); ctx.stroke();
    // 滑車
    ctx.fillStyle = '#f0f0ea'; ctx.beginPath(); ctx.arc(S.pulleyX, S.armY + 12, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9aa6ad'; ctx.beginPath(); ctx.arc(S.pulleyX, S.armY + 12, 3, 0, TAU); ctx.fill();
    // 台の脚
    ctx.strokeStyle = '#b98b5a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(B.x - 50, topY + 8); ctx.lineTo(B.x - 62, 884); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(B.x + 50, topY + 8); ctx.lineTo(B.x + 62, 884); ctx.stroke();
    ctx.strokeStyle = '#9c7347';
    ctx.beginPath(); ctx.moveTo(B.x, topY + 4); ctx.lineTo(B.x, 874); ctx.stroke();
    // 天板
    var tgr = ctx.createLinearGradient(B.x - trx, 0, B.x + trx, 0);
    tgr.addColorStop(0, '#e9c79a'); tgr.addColorStop(1, '#b88a59');
    ctx.fillStyle = tgr;
    ctx.beginPath();
    ctx.ellipse(B.x, topY, trx, trx * tk, 0, 0, Math.PI, false);
    ctx.ellipse(B.x, topY + 11, trx, trx * tk, 0, Math.PI, 0, true);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6dfba';
    ctx.beginPath(); ctx.ellipse(B.x, topY, trx, trx * tk, 0, 0, TAU); ctx.fill();
    // ボウル（外側）
    var k = BB.persp(B.y), brx = B.rx + 5;
    var bgr = ctx.createLinearGradient(B.x - brx, 0, B.x + brx, 0);
    bgr.addColorStop(0, '#ffd0de'); bgr.addColorStop(0.4, '#ff9fbc'); bgr.addColorStop(1, '#e56f95');
    ctx.fillStyle = bgr;
    ctx.beginPath();
    ctx.moveTo(B.x - brx, B.y - 3);
    ctx.bezierCurveTo(B.x - brx, B.y + 12, B.x - 30, topY + 2, B.x - 26, topY + 1);
    ctx.lineTo(B.x + 26, topY + 1);
    ctx.bezierCurveTo(B.x + 30, topY + 2, B.x + brx, B.y + 12, B.x + brx, B.y - 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe3ec';
    ctx.beginPath(); ctx.ellipse(B.x, B.y - 3, brx, brx * k, 0, 0, TAU); ctx.fill();
    // 石けん水
    var lg = ctx.createLinearGradient(0, B.y - B.rx * k, 0, B.y + B.rx * k);
    lg.addColorStop(0, '#4f8f86'); lg.addColorStop(1, '#d5ecf8');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.ellipse(B.x, B.y, B.rx, B.rx * k, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(B.x, B.y, B.rx, B.rx * k, 0, 0, TAU); ctx.clip();
    ctx.save(); ctx.translate(B.x - 16, B.y + 2); ctx.scale(1, k);
    softBlob(ctx, 0, 0, 30, '255,255,255', 0.5); ctx.restore();
    drawRipples(ctx, B.y - 20, B.y + 20, B.x - B.rx - 10, B.x + B.rx + 10);
    ctx.restore();
  };
  // ボウルの手前のふち
  Scene.drawTableFront = function (ctx) {
    var B = Scene.BOWL, k = BB.persp(B.y), brx = B.rx + 5;
    ctx.strokeStyle = '#ffe3ec'; ctx.lineWidth = 3; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.ellipse(B.x, B.y - 3, brx - 1.5, (brx - 1.5) * k, 0, 0.03, Math.PI - 0.03, false); ctx.stroke();
  };
})(window.BB);
