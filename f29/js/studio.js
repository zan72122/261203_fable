/* ガラス吹き工房 — 工房の場面（炉・壁・床・道具）
   動かないものは起動時（と画面の大きさが変わったとき）に1枚の絵へまとめる。
   毎フレームは、炉の口の光のゆらぎ・炎・火の粉だけを重ねる。 */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U, V = GB.view;

  var S = GB.studio = { bg: null, sparks: [], t: 0, flick: 1 };

  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  S.rr = rr;

  /* 炉の光がとどく強さ（0..1） */
  function lightAt(x, y) {
    var L = V.L, dx = (x - L.holeX - V.W * 0.12) / (V.W * 0.62), dy = (y - L.holeY - V.H * 0.1) / (V.H * 0.62);
    return Math.exp(-(dx * dx + dy * dy) * 1.5);
  }

  /* レンガの壁 */
  function bricks(c, x0, y0, x1, y1, bh, base, lit, rnd, sootY) {
    var bw = bh * 2.5, row = 0;
    for (var y = y0; y < y1; y += bh, row++) {
      var off = (row % 2) * bw * 0.5;
      for (var x = x0 - off; x < x1; x += bw) {
        var cx = x + bw / 2, cy = y + bh / 2, l = lit(cx, cy);
        var v = 0.7 + rnd() * 0.45, k = (0.07 + 0.85 * l * l) * v;
        if (sootY) k *= U.lerp(0.35, 1, U.sstep(sootY[0], sootY[1], cy));
        c.fillStyle = U.rgb([base[0] * k, base[1] * k, base[2] * k]);
        c.fillRect(x + 1.2, y + 1.2, bw - 2.4, bh - 2.4);
        /* 上の角に少し光、下に影 */
        c.fillStyle = 'rgba(255,200,150,' + (0.05 + 0.12 * l).toFixed(3) + ')';
        c.fillRect(x + 1.2, y + 1.2, bw - 2.4, Math.max(1, bh * 0.12));
        c.fillStyle = 'rgba(0,0,0,0.22)';
        c.fillRect(x + 1.2, y + bh - 1.2 - bh * 0.14, bw - 2.4, bh * 0.14);
        /* ざらつき */
        for (var q = 0; q < 5; q++) { c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,210,170,' + (0.03 + 0.05 * l).toFixed(3) + ')'; c.fillRect(x + 2 + rnd() * (bw - 6), y + 2 + rnd() * (bh - 5), 1 + rnd() * 3, 1 + rnd() * 2); }
        /* しみ・欠け */
        if (rnd() < 0.3) { c.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.18).toFixed(3) + ')'; c.fillRect(x + rnd() * bw * 0.6, y + rnd() * bh * 0.5, bw * 0.3, bh * 0.35); }
      }
    }
  }

  S.build = function () {
    var W = V.W, H = V.H, dpr = V.dpr, L = V.L;
    var cv = S.bg && S.bg.width === Math.round(W * dpr) && S.bg.height === Math.round(H * dpr) ? S.bg : U.makeCanvas(W * dpr, H * dpr);
    var c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = U.rng(29);
    /* 奥の壁 */
    var gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0a0605'); gr.addColorStop(0.6, '#160d09'); gr.addColorStop(1, '#0c0807');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0b0706'; c.fillRect(0, 0, W, L.floorY);
    bricks(c, 0, -H * 0.01, W, L.floorY, H * 0.034, [128, 62, 40], lightAt, rnd, [0, L.floorY * 0.6]);
    /* 壁の上は暗く、すすけている */
    gr = c.createLinearGradient(0, 0, 0, L.floorY);
    gr.addColorStop(0, 'rgba(6,3,2,0.85)'); gr.addColorStop(0.45, 'rgba(6,3,2,0.25)'); gr.addColorStop(1, 'rgba(6,3,2,0.35)');
    c.fillStyle = gr; c.fillRect(0, 0, W, L.floorY);

    drawToolsWall(c, rnd);
    drawAnnealer(c);
    drawFloor(c, rnd);
    drawFurnace(c, rnd);
    drawYoke(c);
    drawBucket(c, rnd);
    drawMarver(c);

    /* 炉の光が部屋をあたためる（下地） */
    c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(L.holeX, L.holeY, L.holeR * 0.5, L.holeX, L.holeY, W * 0.75);
    gr.addColorStop(0, 'rgba(255,120,40,0.22)'); gr.addColorStop(0.35, 'rgba(200,70,20,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    /* 四すみを暗く */
    gr = c.createRadialGradient(W * 0.45, H * 0.5, H * 0.35, W * 0.45, H * 0.5, Math.max(W, H) * 0.85);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    S.bg = cv;
  };

  /* 壁の道具かけ（ジャック・はさみ・パドル） */
  function steelGrad(c, x0, x1, lit) {
    var g2 = c.createLinearGradient(x0, 0, x1, 0);
    g2.addColorStop(0, U.rgb([30 + 40 * lit, 27 + 34 * lit, 25 + 30 * lit]));
    g2.addColorStop(0.35, U.rgb([70 + 120 * lit, 62 + 95 * lit, 56 + 80 * lit]));
    g2.addColorStop(1, U.rgb([18, 16, 15]));
    return g2;
  }
  function blade(c, x0, y0, x1, y1, w0, w1, fill) {
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy), nx = -dy / l, ny = dx / l;
    c.beginPath();
    c.moveTo(x0 + nx * w0, y0 + ny * w0); c.lineTo(x1 + nx * w1, y1 + ny * w1);
    c.lineTo(x1 - nx * w1, y1 - ny * w1); c.lineTo(x0 - nx * w0, y0 - ny * w0); c.closePath();
    c.fillStyle = fill; c.fill();
  }
  function drawToolsWall(c, rnd) {
    var W = V.W, H = V.H, x0 = V.portrait ? W * 0.5 : W * 0.47, x1 = W * 0.98, y = H * 0.17;
    /* 木の板 */
    var gr = c.createLinearGradient(0, y - H * 0.02, 0, y + H * 0.02);
    gr.addColorStop(0, '#3c2a1c'); gr.addColorStop(0.5, '#4a3322'); gr.addColorStop(1, '#22170f');
    c.fillStyle = gr; c.fillRect(x0, y - H * 0.02, x1 - x0, H * 0.04);
    c.fillStyle = 'rgba(255,170,110,0.12)'; c.fillRect(x0, y - H * 0.02, x1 - x0, 1.5);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x0, y + H * 0.02, x1 - x0, 4);
    var n = 7, sp = (x1 - x0) / n;
    for (var i = 0; i < n; i++) {
      var x = x0 + sp * (i + 0.5), kind = i % 3, len = H * (0.17 + rnd() * 0.06);
      var lit = 0.35 * lightAt(x, y + len * 0.5) + 0.1;
      /* 壁に落ちる影 */
      c.save(); c.translate(6, 4); c.globalAlpha = 0.35;
      c.fillStyle = '#000';
      c.fillRect(x - 6, y, 12, len * 0.9);
      c.restore();
      /* くぎ */
      c.fillStyle = '#1a1614'; c.beginPath(); c.arc(x, y, 3.5, 0, 6.283); c.fill();
      if (kind === 0) {
        /* ジャック：U字のばねでつながった2枚の長い刃 */
        var sg = steelGrad(c, x - 14, x + 14, lit);
        blade(c, x - 6, y + 14, x - 9, y + len * 0.42, 3.2, 2.6, sg);
        blade(c, x - 9, y + len * 0.42, x - 4, y + len, 2.6, 1.4, sg);
        blade(c, x + 6, y + 14, x + 9, y + len * 0.42, 3.2, 2.6, sg);
        blade(c, x + 9, y + len * 0.42, x + 4, y + len, 2.6, 1.4, sg);
        c.strokeStyle = sg; c.lineWidth = 5;
        c.beginPath(); c.arc(x, y + 14, 6, Math.PI, 0); c.stroke();
        c.strokeStyle = 'rgba(255,200,150,' + (0.15 + 0.3 * lit).toFixed(3) + ')'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x - 8, y + 16); c.lineTo(x - 10.5, y + len * 0.42); c.lineTo(x - 5.5, y + len * 0.98); c.stroke();
      } else if (kind === 1) {
        /* 木のパドル */
        gr = c.createLinearGradient(x - 16, 0, x + 16, 0);
        gr.addColorStop(0, '#2c1a0f'); gr.addColorStop(0.4, U.rgb([90 + 80 * lit, 56 + 50 * lit, 32 + 30 * lit])); gr.addColorStop(1, '#1e120a');
        c.fillStyle = gr; rr(c, x - 3.5, y, 7, len * 0.5, 3); c.fill();
        rr(c, x - 16, y + len * 0.46, 32, len * 0.54, 7); c.fill();
        c.strokeStyle = 'rgba(30,15,8,0.4)'; c.lineWidth = 1;
        for (var k = 0; k < 4; k++) { var gx = x - 11 + k * 7 + rnd() * 2; c.beginPath(); c.moveTo(gx, y + len * 0.5); c.lineTo(gx + rnd() * 2 - 1, y + len * 0.98); c.stroke(); }
        /* 焦げあと */
        gr = c.createLinearGradient(0, y + len * 0.75, 0, y + len);
        gr.addColorStop(0, 'rgba(10,5,2,0)'); gr.addColorStop(1, 'rgba(10,5,2,0.75)');
        c.fillStyle = gr; rr(c, x - 16, y + len * 0.46, 32, len * 0.54, 7); c.fill();
      } else {
        /* はさみ */
        var sg2 = steelGrad(c, x - 12, x + 12, lit);
        blade(c, x - 3, y + len * 0.36, x + 3, y + len * 0.95, 3.4, 0.8, sg2);
        blade(c, x + 3, y + len * 0.36, x - 3, y + len * 0.95, 3.4, 0.8, sg2);
        c.strokeStyle = sg2; c.lineWidth = 3.5;
        c.beginPath(); c.ellipse(x - 7, y + len * 0.2, 6, 11, 0.15, 0, 6.283); c.stroke();
        c.beginPath(); c.ellipse(x + 7, y + len * 0.2, 6, 11, -0.15, 0, 6.283); c.stroke();
        c.fillStyle = '#3a3330'; c.beginPath(); c.arc(x, y + len * 0.36, 3, 0, 6.283); c.fill();
      }
    }
  }

  /* 徐冷炉（ゆっくり冷ます箱） */
  function drawAnnealer(c) {
    var W = V.W, H = V.H, L = V.L;
    var x = V.portrait ? W * 0.62 : W * 0.9, w = V.portrait ? W * 0.45 : W * 0.2, y = H * 0.4, h = L.floorY - y;
    var gr = c.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, '#2a2624'); gr.addColorStop(0.5, '#34302d'); gr.addColorStop(1, '#1d1a19');
    c.fillStyle = gr; rr(c, x, y, w, h, 6); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 2; rr(c, x + w * 0.06, y + h * 0.1, w * 0.88, h * 0.62, 4); c.stroke();
    c.fillStyle = 'rgba(255,200,150,0.06)'; c.fillRect(x + w * 0.06, y + h * 0.1, w * 0.88, 2);
    /* 取っ手 */
    c.fillStyle = '#4a4542'; rr(c, x + w * 0.4, y + h * 0.75, w * 0.2, h * 0.04, 3); c.fill();
    /* 小さな灯り */
    c.fillStyle = '#ff5a2a'; c.beginPath(); c.arc(x + w * 0.86, y + h * 0.05, 3.2, 0, 6.283); c.fill();
    var g2 = c.createRadialGradient(x + w * 0.86, y + h * 0.05, 0, x + w * 0.86, y + h * 0.05, 14);
    g2.addColorStop(0, 'rgba(255,90,40,0.5)'); g2.addColorStop(1, 'rgba(255,90,40,0)');
    c.fillStyle = g2; c.fillRect(x + w * 0.86 - 14, y + h * 0.05 - 14, 28, 28);
    c.fillStyle = '#2f9a52'; c.beginPath(); c.arc(x + w * 0.79, y + h * 0.05, 2.6, 0, 6.283); c.fill();
  }

  function drawFloor(c, rnd) {
    var W = V.W, H = V.H, L = V.L, fy = L.floorY;
    var gr = c.createLinearGradient(0, fy, 0, H);
    gr.addColorStop(0, '#2a1c15'); gr.addColorStop(0.3, '#20150f'); gr.addColorStop(1, '#100a07');
    c.fillStyle = gr; c.fillRect(0, fy, W, H - fy);
    /* 床のつぎめ（奥へ向かう線） */
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5;
    for (var i = -6; i <= 12; i++) {
      var xb = W * 0.5 + i * W * 0.16, xt = W * 0.5 + i * W * 0.07;
      c.beginPath(); c.moveTo(xt, fy); c.lineTo(xb, H); c.stroke();
    }
    c.beginPath(); c.moveTo(0, fy + (H - fy) * 0.38); c.lineTo(W, fy + (H - fy) * 0.38); c.stroke();
    /* 細かいざらつき */
    for (i = 0; i < 600; i++) {
      var x = rnd() * W, y = fy + Math.pow(rnd(), 0.8) * (H - fy);
      c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,200,160,0.05)';
      c.fillRect(x, y, 1 + rnd() * 2, 1);
    }
    /* 壁ぎわの影 */
    gr = c.createLinearGradient(0, fy, 0, fy + H * 0.05);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(0, fy, W, H * 0.05);
    /* 炉の光が床にうつる */
    c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(L.holeX, fy + (H - fy) * 0.25, 0, L.holeX, fy + (H - fy) * 0.25, W * 0.4);
    gr.addColorStop(0, 'rgba(255,120,40,0.28)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    c.save(); c.translate(L.holeX, fy + (H - fy) * 0.25); c.scale(1, 0.35); c.translate(-L.holeX, -(fy + (H - fy) * 0.25));
    c.fillStyle = gr; c.fillRect(L.holeX - W * 0.4, fy - H, W * 0.8, H * 3); c.restore();
    c.globalCompositeOperation = 'source-over';
  }

  /* 炉（グローリーホール）：鉄の箱に、耐火材の丸い口 */
  function drawFurnace(c, rnd) {
    var W = V.W, H = V.H, L = V.L, hx = L.holeX, hy = L.holeY, hr = L.holeR;
    var x0 = -W * 0.03, x1 = L.furnR, y0 = L.furnT, y1 = L.floorY - H * 0.04;
    /* フード（煙を吸う） */
    var hw0 = x1 + W * 0.04, hb = y0 - H * 0.01;
    c.beginPath(); c.moveTo(-W * 0.04, hb); c.lineTo(hw0, hb); c.lineTo(hw0 - W * 0.07, -2); c.lineTo(-W * 0.04, -2); c.closePath();
    var gr = c.createLinearGradient(0, 0, hw0, 0);
    gr.addColorStop(0, '#1d1b1a'); gr.addColorStop(0.45, '#3a3532'); gr.addColorStop(0.62, '#2a2624'); gr.addColorStop(1, '#151312');
    c.fillStyle = gr; c.fill();
    gr = c.createLinearGradient(0, 0, 0, hb);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(255,130,60,0.22)');
    c.fillStyle = gr; c.fill();
    c.fillStyle = '#100e0d'; c.fillRect(-W * 0.04, hb - 5, hw0 + W * 0.04, 6);
    c.fillStyle = 'rgba(255,150,80,0.3)'; c.fillRect(-W * 0.04, hb, hw0 + W * 0.04, 1.2);
    /* 脚と台 */
    c.fillStyle = '#141110';
    c.fillRect(x0 + W * 0.05, y1, W * 0.025, L.floorY + H * 0.03 - y1);
    c.fillRect(x1 - W * 0.06, y1, W * 0.025, L.floorY + H * 0.03 - y1);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse((x0 + x1) / 2, L.floorY + H * 0.03, (x1 - x0) * 0.55, H * 0.02, 0, 0, 6.283); c.fill();
    /* 本体：鉄の箱（口のまわりだけ明るい） */
    gr = c.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, '#171413'); gr.addColorStop(0.55, '#2b2523'); gr.addColorStop(0.9, '#211c1a'); gr.addColorStop(1, '#0f0d0c');
    c.fillStyle = gr; rr(c, x0, y0, x1 - x0, y1 - y0, 14); c.fill();
    c.save(); rr(c, x0, y0, x1 - x0, y1 - y0, 14); c.clip();
    /* 熱で焼けた鉄の色（口のまわり：わら色 → 紫 → 青 → 黒） */
    gr = c.createRadialGradient(hx, hy, hr * 1.2, hx, hy, hr * 3.4);
    gr.addColorStop(0, 'rgba(150,110,60,0.55)'); gr.addColorStop(0.25, 'rgba(110,70,90,0.35)'); gr.addColorStop(0.5, 'rgba(50,60,100,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    /* 口の上のすす */
    gr = c.createRadialGradient(hx, hy - hr * 1.6, hr * 0.3, hx, hy - hr * 1.4, hr * 2.2);
    gr.addColorStop(0, 'rgba(5,3,2,0.7)'); gr.addColorStop(1, 'rgba(5,3,2,0)');
    c.fillStyle = gr; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    /* 板のざらつき・しみ */
    for (var i = 0; i < 260; i++) {
      var sx = x0 + rnd() * (x1 - x0), sy = y0 + rnd() * (y1 - y0);
      c.fillStyle = rnd() < 0.6 ? 'rgba(0,0,0,' + (0.1 + rnd() * 0.2).toFixed(3) + ')' : 'rgba(255,190,140,' + (0.02 + rnd() * 0.04).toFixed(3) + ')';
      c.beginPath(); c.ellipse(sx, sy, 2 + rnd() * 10, 1 + rnd() * 5, rnd() * 3, 0, 6.283); c.fill();
    }
    /* 炉の光が板の右がわを照らす */
    c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(hx, hy, hr, hx, hy, hr * 2.6);
    gr.addColorStop(0, 'rgba(255,120,40,0.35)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = gr; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.globalCompositeOperation = 'source-over';
    c.restore();
    /* ふちの折り返し・つなぎ目・リベット */
    c.lineWidth = 3; c.strokeStyle = '#0c0a09'; rr(c, x0, y0, x1 - x0, y1 - y0, 14); c.stroke();
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,170,110,0.22)';
    c.beginPath(); c.moveTo(x1 - 2.5, y0 + 14); c.lineTo(x1 - 2.5, y1 - 14); c.stroke();
    c.beginPath(); c.moveTo(x0 + 14, y0 + 2); c.lineTo(x1 - 14, y0 + 2); c.stroke();
    var seamY = y0 + (y1 - y0) * 0.72;
    c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, seamY); c.lineTo(x1, seamY); c.stroke();
    c.strokeStyle = 'rgba(255,170,110,0.12)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0, seamY + 2); c.lineTo(x1, seamY + 2); c.stroke();
    for (var bx = x0 + 22; bx < x1 - 10; bx += 34) {
      [y0 + 12, seamY + 10, y1 - 12].forEach(function (yy) {
        c.fillStyle = '#0d0b0a'; c.beginPath(); c.arc(bx, yy, 3, 0, 6.283); c.fill();
        c.fillStyle = 'rgba(255,190,140,0.25)'; c.beginPath(); c.arc(bx - 0.8, yy - 0.8, 1.1, 0, 6.283); c.fill();
      });
    }
    /* 下の小窓（中の炎がのぞく） */
    var px0 = x1 - W * 0.09, py0 = seamY + (y1 - seamY) * 0.35, pw = W * 0.05, ph = (y1 - seamY) * 0.3;
    c.fillStyle = '#0a0807'; rr(c, px0, py0, pw, ph, 4); c.fill();
    gr = c.createLinearGradient(0, py0, 0, py0 + ph);
    gr.addColorStop(0, 'rgba(255,120,30,0.15)'); gr.addColorStop(1, 'rgba(255,90,20,0.7)');
    c.fillStyle = gr; rr(c, px0 + 3, py0 + 3, pw - 6, ph - 6, 3); c.fill();
    /* ガスの管とバルブ */
    c.strokeStyle = '#2a2422'; c.lineWidth = 8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x1 + 8, L.floorY); c.lineTo(x1 + 8, seamY + 20); c.lineTo(x1 - 10, seamY + 20); c.stroke();
    c.strokeStyle = 'rgba(255,170,110,0.18)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x1 + 10, L.floorY); c.lineTo(x1 + 10, seamY + 22); c.stroke();
    c.fillStyle = '#8a2a1c'; c.beginPath(); c.arc(x1 + 8, seamY + 48, 7, 0, 6.283); c.fill();
    c.fillStyle = 'rgba(255,190,150,0.35)'; c.beginPath(); c.arc(x1 + 6, seamY + 46, 2.2, 0, 6.283); c.fill();
    /* 口のまわりの耐火材の厚い輪 */
    var ring = hr * 1.38;
    gr = c.createRadialGradient(hx, hy, hr * 0.98, hx, hy, ring);
    gr.addColorStop(0, '#f0a060'); gr.addColorStop(0.12, '#c97a45'); gr.addColorStop(0.45, '#7a5440'); gr.addColorStop(0.85, '#4a3a33'); gr.addColorStop(1, '#2a2220');
    c.fillStyle = gr; c.beginPath(); c.arc(hx, hy, ring, 0, 6.283); c.fill();
    /* 輪のひび・欠け */
    c.strokeStyle = 'rgba(30,18,12,0.5)'; c.lineWidth = 1;
    for (i = 0; i < 9; i++) {
      var a0 = rnd() * 6.283, r0 = hr * (1.05 + rnd() * 0.1);
      c.beginPath(); c.moveTo(hx + Math.cos(a0) * r0, hy + Math.sin(a0) * r0);
      c.lineTo(hx + Math.cos(a0 + 0.05) * ring * 0.95, hy + Math.sin(a0 + 0.05) * ring * 0.95); c.stroke();
    }
    c.strokeStyle = '#120e0c'; c.lineWidth = 3; c.beginPath(); c.arc(hx, hy, ring, 0, 6.283); c.stroke();
    /* 口の中：右から少しのぞくので、左の内壁が厚く見え、奥はまぶしい */
    c.save(); c.beginPath(); c.arc(hx, hy, hr, 0, 6.283); c.clip();
    c.fillStyle = '#e8701e'; c.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
    var bxc = hx + hr * 0.2, byc = hy + hr * 0.04;
    gr = c.createRadialGradient(bxc, byc, hr * 0.05, bxc, byc, hr * 0.86);
    gr.addColorStop(0, '#fffdf0'); gr.addColorStop(0.3, '#fff0b8'); gr.addColorStop(0.6, '#ffc865'); gr.addColorStop(0.85, '#ff9a38'); gr.addColorStop(1, 'rgba(255,140,50,0)');
    c.fillStyle = gr; c.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
    /* 内側の筒（左の壁）：明るさのむら */
    c.beginPath(); c.arc(hx, hy, hr, Math.PI * 0.5, Math.PI * 1.5); c.ellipse(hx + hr * 0.02, hy, hr * 0.56, hr, 0, Math.PI * 1.5, Math.PI * 0.5, true); c.closePath();
    gr = c.createLinearGradient(hx - hr, 0, hx - hr * 0.45, 0);
    gr.addColorStop(0, 'rgba(150,40,8,0.95)'); gr.addColorStop(0.6, 'rgba(225,95,25,0.7)'); gr.addColorStop(1, 'rgba(255,160,70,0.25)');
    c.fillStyle = gr; c.fill();
    /* 下に溜まった光（奥の床） */
    gr = c.createLinearGradient(0, hy + hr * 0.4, 0, hy + hr);
    gr.addColorStop(0, 'rgba(255,200,120,0)'); gr.addColorStop(1, 'rgba(200,80,20,0.5)');
    c.fillStyle = gr; c.fillRect(hx - hr, hy + hr * 0.4, hr * 2, hr * 0.6);
    c.restore();
    /* 口の縁の明るい線 */
    c.strokeStyle = 'rgba(255,210,150,0.8)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(hx, hy, hr * 1.005, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  }

  /* 竿受け（ヨーク）：柱の上の腕に2つのローラー。竿はその上で転がる */
  function drawYoke(c) {
    var H = V.H, L = V.L, s = V.s, x = L.yokeX, fy = L.floorY;
    var pipeY = L.tipY - (x - L.tipX) * Math.tan(L.tilt), rr = s * 0.5;
    var armY = pipeY + GB.PIPE_R * s + rr * 0.9;
    S.yoke = { x: x, armY: armY, rr: rr, pipeY: pipeY };
    c.lineCap = 'round';
    /* 3本足 */
    c.strokeStyle = '#1e1a18'; c.lineWidth = 7;
    var foot = fy - H * 0.06;
    c.beginPath(); c.moveTo(x, foot); c.lineTo(x - H * 0.09, fy + H * 0.05); c.stroke();
    c.beginPath(); c.moveTo(x, foot); c.lineTo(x + H * 0.085, fy + H * 0.06); c.stroke();
    c.beginPath(); c.moveTo(x, foot); c.lineTo(x + H * 0.01, fy + H * 0.1); c.stroke();
    /* 柱 */
    var gr = c.createLinearGradient(x - 8, 0, x + 8, 0);
    gr.addColorStop(0, '#1a1615'); gr.addColorStop(0.35, '#57504b'); gr.addColorStop(1, '#141110');
    c.fillStyle = gr; c.fillRect(x - 7, armY, 14, foot - armY);
    /* 高さを止めるつまみ */
    c.fillStyle = '#2d2725'; c.fillRect(x - 11, armY + (foot - armY) * 0.35, 22, 12);
    c.strokeStyle = '#3a3330'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 11, armY + (foot - armY) * 0.35 + 6); c.lineTo(x + 26, armY + (foot - armY) * 0.35 + 2); c.stroke();
    /* ローラーをのせる腕（V字） */
    var w = s * 1.25;
    c.strokeStyle = '#3c3532'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(x - w, armY - rr * 0.1); c.lineTo(x, armY + rr * 0.9); c.lineTo(x + w, armY - rr * 0.1); c.stroke();
    c.strokeStyle = 'rgba(255,190,140,0.18)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x - w, armY - rr * 0.1 - 2); c.lineTo(x, armY + rr * 0.9 - 2); c.stroke();
    /* 影 */
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x + H * 0.005, fy + H * 0.08, H * 0.1, H * 0.018, 0, 0, 6.283); c.fill();
  }

  /* 水の入った木のバケツと木のブロック */
  function drawBucket(c, rnd) {
    var W = V.W, H = V.H, L = V.L;
    var cx = V.portrait ? W * 0.86 : W * 0.93, by = H * 0.985, w = Math.min(W, H) * 0.15, h = H * 0.13, ty = by - h;
    c.fillStyle = '#2f1d12';
    c.beginPath(); c.moveTo(cx - w * 0.5, ty); c.lineTo(cx + w * 0.5, ty); c.lineTo(cx + w * 0.43, by); c.lineTo(cx - w * 0.43, by); c.closePath(); c.fill();
    for (var i = 0; i < 7; i++) {
      var f = (i + 0.5) / 7 - 0.5;
      c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(cx + f * w, ty); c.lineTo(cx + f * w * 0.86, by); c.stroke();
    }
    c.fillStyle = '#3a3532'; c.fillRect(cx - w * 0.49, ty + h * 0.2, w * 0.98, 5); c.fillRect(cx - w * 0.45, ty + h * 0.75, w * 0.9, 5);
    /* 水面 */
    c.fillStyle = '#120c0a'; c.beginPath(); c.ellipse(cx, ty, w * 0.5, w * 0.09, 0, 0, 6.283); c.fill();
    c.fillStyle = 'rgba(255,140,70,0.25)'; c.beginPath(); c.ellipse(cx - w * 0.1, ty + 1, w * 0.25, w * 0.03, 0, 0, 6.283); c.fill();
    /* 木のブロック（柄が出ている） */
    c.save(); c.translate(cx + w * 0.1, ty); c.rotate(-0.35);
    c.fillStyle = '#5a3a22'; rr(c, -5, -h * 1.0, 10, h * 1.0, 4); c.fill();
    c.fillStyle = 'rgba(255,190,130,0.15)'; c.fillRect(-4, -h * 1.0, 3, h * 0.95);
    c.restore();
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(cx, by, w * 0.55, H * 0.012, 0, 0, 6.283); c.fill();
  }

  /* マーバー（鉄の台）：ガラスを転がして整える */
  function drawMarver(c) {
    var W = V.W, H = V.H, L = V.L;
    var x0 = -10, x1 = V.portrait ? W * 0.5 : W * 0.42, y = H * 0.885, th = H * 0.035, dep = H * 0.03;
    S.marver = { x0: x0, x1: x1, y: y };
    /* 脚と横木 */
    c.fillStyle = '#100d0c'; c.fillRect(x1 - 46, y + th, 16, H - y); c.fillRect(x0 + 60, y + th, 16, H - y);
    c.fillStyle = '#1a1614'; c.fillRect(x0, y + th + H * 0.05, x1 - x0 - 30, 8);
    /* 天板の上の面（みがかれた鉄：炉の光が細長く映る） */
    var gr = c.createLinearGradient(0, y - dep, 0, y);
    gr.addColorStop(0, '#2b2725'); gr.addColorStop(0.6, '#4a4542'); gr.addColorStop(1, '#5d5753');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.lineTo(x1 - W * 0.014, y - dep); c.lineTo(x0, y - dep); c.closePath(); c.fill();
    c.save(); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.lineTo(x1 - W * 0.014, y - dep); c.lineTo(x0, y - dep); c.closePath(); c.clip();
    c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(L.holeX, y - dep * 0.5, 0, L.holeX, y - dep * 0.5, W * 0.22);
    gr.addColorStop(0, 'rgba(255,190,110,0.7)'); gr.addColorStop(0.3, 'rgba(255,130,50,0.3)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    c.save(); c.translate(L.holeX, y - dep * 0.5); c.scale(1, 0.15); c.translate(-L.holeX, -(y - dep * 0.5));
    c.fillStyle = gr; c.fillRect(L.holeX - W * 0.22, y - dep * 4, W * 0.44, dep * 8); c.restore();
    /* こまかな傷 */
    var rnd = U.rng(77);
    c.globalCompositeOperation = 'source-over';
    for (var i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,220,190,' + (rnd() * 0.08).toFixed(3) + ')'; c.fillRect(x0 + rnd() * (x1 - x0), y - dep + rnd() * dep, 6 + rnd() * 20, 0.8); }
    c.restore();
    /* 前の厚み */
    gr = c.createLinearGradient(0, y, 0, y + th);
    gr.addColorStop(0, '#3b3633'); gr.addColorStop(0.3, '#262220'); gr.addColorStop(1, '#0f0d0c');
    c.fillStyle = gr; c.fillRect(x0, y, x1 - x0, th);
    c.fillStyle = 'rgba(255,200,150,0.45)'; c.fillRect(x0, y, x1 - x0, 1.3);
    c.fillStyle = '#0c0a09'; c.fillRect(x1 - 2, y - dep * 0.2, 3, th + dep * 0.2);
  }

  /* ---------- 毎フレーム：炉の口の光・炎・火の粉 ---------- */
  S.update = function (dt) {
    S.t += dt;
    var t = S.t;
    S.flick = 0.9 + 0.06 * Math.sin(t * 7.3) + 0.05 * (U.noise1(t * 3.1, 2) - 0.5) * 2;
    var L = V.L;
    if (Math.random() < dt * 5) {
      S.sparks.push({ x: L.holeX + U.rand(-0.6, 0.6) * L.holeR, y: L.holeY - L.holeR * U.rand(0.6, 0.95), vx: U.rand(-15, 25), vy: U.rand(-90, -40), l: 0, L: U.rand(0.8, 2.2), r: U.rand(0.8, 1.8) });
    }
    for (var i = S.sparks.length - 1; i >= 0; i--) {
      var s = S.sparks[i];
      s.l += dt; s.vy -= 10 * dt; s.vx += (U.noise1(s.l * 2 + i, 5) - 0.5) * 60 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.l > s.L) S.sparks.splice(i, 1);
    }
  };

  S.drawLive = function (c, ox) {
    var L = V.L, hx = L.holeX + ox, hy = L.holeY, hr = L.holeR, t = S.t, f = S.flick;
    c.globalCompositeOperation = 'lighter';
    /* 口の中の明るさのゆらぎ */
    var gr = c.createRadialGradient(hx + hr * 0.15, hy, 0, hx, hy, hr * 1.05);
    gr.addColorStop(0, 'rgba(255,245,210,' + (0.32 * f).toFixed(3) + ')'); gr.addColorStop(0.7, 'rgba(255,150,50,' + (0.18 * f).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,100,30,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(hx, hy, hr * 1.05, 0, 6.283); c.fill();
    /* 口からあふれる光 */
    gr = c.createRadialGradient(hx, hy, hr * 0.9, hx, hy, hr * 3.2);
    gr.addColorStop(0, 'rgba(255,150,60,' + (0.3 * f).toFixed(3) + ')'); gr.addColorStop(0.4, 'rgba(255,110,40,' + (0.1 * f).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,90,30,0)');
    c.fillStyle = gr; c.fillRect(hx - hr * 3.2, hy - hr * 3.2, hr * 6.4, hr * 6.4);
    /* 炎：口の上のふちから、やわらかい光がゆらゆら立ちのぼる */
    for (var k = 0; k < 7; k++) {
      var p = (t * 0.55 + k / 7) % 1, ph = k * 2.3;
      var a = -Math.PI * 0.5 + (k - 3) * 0.16 + Math.sin(t * 1.3 + ph) * 0.1;
      var bx = hx + Math.cos(a) * hr * 0.98 + Math.sin(t * 2.1 + ph) * hr * 0.06 * p;
      var by = hy + Math.sin(a) * hr * 0.98 - p * hr * 0.95;
      var r = hr * (0.36 - 0.22 * p), al = Math.sin(p * Math.PI) * (1 - p * 0.4) * 0.26 * f;
      gr = c.createRadialGradient(bx, by, 0, bx, by, r);
      gr.addColorStop(0, 'rgba(255,' + (170 - p * 80 | 0) + ',60,' + al.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,90,20,0)');
      c.fillStyle = gr; c.fillRect(bx - r, by - r, r * 2, r * 2);
    }
    /* 火の粉 */
    for (var i = 0; i < S.sparks.length; i++) {
      var s = S.sparks[i], al = 1 - s.l / s.L;
      c.fillStyle = 'rgba(255,' + (150 + 80 * al | 0) + ',60,' + (al * 0.9).toFixed(3) + ')';
      c.fillRect(s.x + ox - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    c.globalCompositeOperation = 'source-over';
  };

  S.lightAt = lightAt;
})(window);
