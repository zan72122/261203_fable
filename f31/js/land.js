/* ロケット打ち上げ — 海・山・野原・発射場の地面 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam;
  var land = RK.land = {};
  var P = {}, Q = {}, tmp = [0, 0, 0], tmp2 = [0, 0, 0];

  /* 地形の線（奥行き z の位置で、x ごとの高さ） */
  function ridge(seed, amp, base, fr) {
    return function (x) { return base + amp * U.fbm1(x * fr + seed, 5); };
  }
  var farIsle = function (x) {     /* 遠くの島（左の沖） */
    var u = (x + 9000) / 7000; if (u < 0 || u > 1) return -20;
    return 260 * Math.pow(Math.sin(u * Math.PI), 0.7) * (0.75 + 0.35 * U.fbm1(x * 0.0009 + 3, 4)) - 20;
  };
  var hills = function (x) {       /* 左の丘（岬になって海へ落ちる） */
    var k = U.smooth(-150, -1600, x);
    return k * (70 + 150 * U.fbm1(x * 0.0011 + 9.2, 5)) + (1 - k) * 4;
  };
  var midTrees = function (x) {    /* 発射場のうしろの低い木 */
    var gap = U.smooth(-170, -260, x) + U.smooth(240, 340, x);
    return (3 + 9 * U.fbm1(x * 0.05 + 1.7, 4)) * U.clamp(gap, 0, 1) * (0.5 + 0.5 * U.smooth(-1200, -300, x));
  };
  /* 線をなぞって下を塗る */
  function profile(ctx, fn, z, x0, x1, n, yBot) {
    ctx.beginPath();
    var first = true;
    for (var i = 0; i <= n; i++) {
      var x = x0 + (x1 - x0) * i / n;
      cam.proj(x, fn(x), z, P);
      if (first) { ctx.moveTo(P.x, P.y); first = false; } else ctx.lineTo(P.x, P.y);
    }
    ctx.lineTo(P.x, yBot); cam.proj(x0, 0, z, Q); ctx.lineTo(Q.x, yBot);
    ctx.closePath();
  }
  /* 見えている x の範囲（奥行き z で） */
  function xRange(z, out) {
    var hf = Math.atan(V.W * 0.5 / cam.F) + 0.05;
    out[0] = z * Math.tan(cam.yaw - hf) - 50; out[1] = z * Math.tan(cam.yaw + hf) + 50;
    return out;
  }
  var XR = [0, 0];

  function hazeMix(c, k, out) { return U.mix(c, RK.sky.env.haze, k, out); }

  /* 見る人からの距離 d の地面の、画面の縦位置（距離で決まる帯として描く） */
  function gy(d) { return cam.elToY(Math.atan2(-RK.EYE - d * d / (2 * 7.3e6), d)); }
  function stripe(ctx, dFar, dNear, col) {
    var y0 = gy(dFar), y1 = dNear <= 0 ? V.H + 40 : gy(dNear);
    if (y1 < 0 || y0 > V.H) return;
    ctx.fillStyle = col; ctx.fillRect(0, Math.max(-2, y0 - 0.5), V.W, Math.min(V.H + 2, y1) - Math.max(-2, y0 - 0.5) + 0.5);
  }

  /* 地面の帯（z0〜z1 の平らな面）を四角で */
  function band(ctx, z0, z1, x0, x1, y) {
    ctx.beginPath();
    cam.proj(x0, y, z0, P); ctx.moveTo(P.x, P.y);
    cam.proj(x1, y, z0, P); ctx.lineTo(P.x, P.y);
    cam.proj(x1, y, z1, P); ctx.lineTo(P.x, P.y);
    cam.proj(x0, y, z1, P); ctx.lineTo(P.x, P.y);
    ctx.closePath();
  }

  land.draw = function (ctx) {
    var e = RK.sky.env, H = V.H, W = V.W;
    var hy = cam.horizonY();
    if (hy > H + 5 && cam.pitch > 0.3) return;   /* 地面が画面の外 */
    var yBot = H + 40;
    var lk = e.land;

    /* 海（水平線から海岸まで） */
    var coastY = gy(1230);
    var sg = ctx.createLinearGradient(0, hy, 0, Math.max(hy + 2, coastY));
    sg.addColorStop(0, U.rgb(e.seaFar)); sg.addColorStop(0.25, U.rgb(U.mix(e.seaFar, e.seaNear, 0.55, tmp))); sg.addColorStop(1, U.rgb(e.seaNear));
    ctx.fillStyle = sg; ctx.fillRect(0, hy - 1, W, Math.max(0, coastY - hy + 2));
    /* 波のきらめき（少し） */
    drawGlints(ctx, hy, coastY);

    /* 遠くの島 */
    xRange(14000, XR);
    if (XR[0] < -2000) {
      profile(ctx, farIsle, 14000, Math.max(-9000, XR[0]), Math.min(-2000, XR[1]), 40, hy + 1);
      ctx.fillStyle = U.rgb(hazeMix([96, 120, 118], 0.72, tmp)); ctx.fill();
    }
    /* 左の丘 */
    xRange(3400, XR);
    if (XR[0] < -150) {
      profile(ctx, hills, 3400, Math.max(-6000, XR[0]), Math.min(200, XR[1]), 90, hy + 3);
      var hg = ctx.createLinearGradient(0, cam.proj(-1500, 200, 3400, P).y, 0, hy);
      hg.addColorStop(0, U.rgb(hazeMix([70, 104, 66], 0.42, tmp))); hg.addColorStop(1, U.rgb(hazeMix([58, 88, 58], 0.5, tmp)));
      ctx.fillStyle = hg; ctx.fill();
    }
    /* 海岸の砂浜と波打ちぎわ・発射場のうしろの草地 */
    stripe(ctx, 1238, 1205, U.rgb(hazeMix([218, 206, 176], 0.25, tmp)));
    stripe(ctx, 1240, 1236, 'rgba(255,255,255,0.55)');
    stripe(ctx, 1205, 790, U.rgb(hazeMix([138, 146, 98], 0.2, tmp)));
    /* 低い木の並び */
    xRange(1120, XR);
    profile(ctx, midTrees, 1120, XR[0], XR[1], 120, cam.proj(0, 0, 1000, Q).y);
    ctx.fillStyle = U.rgb(hazeMix([62, 92, 58], 0.22, tmp)); ctx.fill();

    /* 手前の野原（少しずつ色のちがう帯） */
    var FIELD = [[800, 700, [112, 134, 80]], [700, 610, [104, 128, 74]], [610, 520, [116, 138, 82]], [520, 420, [98, 124, 70]], [420, 300, [92, 120, 66]], [300, 0, [80, 110, 58]]];
    for (var fi = 0; fi < FIELD.length; fi++) {
      var fd = FIELD[fi];
      stripe(ctx, fd[0], fd[1], U.rgb(hazeMix(fd[2], 0.1 * (fd[0] / 800), tmp)));
    }
    /* 発射場のコンクリート */
    band(ctx, 980, 800, -190, 230, 0);
    ctx.fillStyle = U.rgb(hazeMix([186, 184, 176], 0.12, tmp)); ctx.fill();
    /* レール */
    ctx.strokeStyle = 'rgba(90,88,84,0.6)'; ctx.lineWidth = Math.max(0.6, 0.25 * cam.F / RK.PAD_Z);
    for (var rz = 0; rz < 2; rz++) {
      var zz = 880 + rz * 30;
      ctx.beginPath(); cam.proj(-190, 0.05, zz, P); ctx.moveTo(P.x, P.y); cam.proj(230, 0.05, zz, P); ctx.lineTo(P.x, P.y); ctx.stroke();
    }

    /* 草むらのまだら */
    drawPatches(ctx);
    /* 道（発射場へ） */
    ctx.beginPath();
    cam.proj(-30, 0, 800, P); ctx.moveTo(P.x, P.y); cam.proj(-12, 0, 800, P); ctx.lineTo(P.x, P.y);
    cam.proj(-120, 0, 120, P); ctx.lineTo(P.x, P.y); cam.proj(-160, 0, 120, P); ctx.lineTo(P.x, P.y); ctx.closePath();
    ctx.fillStyle = U.rgb(hazeMix([156, 152, 142], 0.08, tmp)); ctx.fill();
    /* さく */
    drawFence(ctx, 760);
    /* 木のかたまり（発射台の前はあけておく） */
    drawTrees(ctx);
  };

  /* ---------- 草むら・木・さく ---------- */
  var PATCH = null, TREES = null;
  function build() {
    var r = U.rng(31), i;
    PATCH = [];
    for (i = 0; i < 70; i++) {
      var z = 330 + r() * 460, x = (r() - 0.5) * z * 1.8;
      PATCH.push({ x: x, z: z, w: 6 + r() * 16, c: r() < 0.6 ? [70, 98, 52] : [132, 146, 92] });
    }
    TREES = [];
    for (i = 0; i < 70; i++) {
      var tz = 470 + r() * 300, side = r() < 0.5 ? -1 : 1;
      var tx = side * (150 + Math.pow(r(), 0.8) * 650) * tz / 600;
      TREES.push({ x: tx, z: tz, h: 6 + r() * 7, w: 3 + r() * 3.5, seed: r() });
    }
    TREES.sort(function (a, b) { return b.z - a.z; });
  }
  function drawPatches(ctx) {
    if (!PATCH) build();
    for (var i = 0; i < PATCH.length; i++) {
      var q = PATCH[i];
      cam.proj(q.x, 0, q.z, P);
      var w = q.w * P.s; if (w < 1.5 || P.x < -w || P.x > V.W + w || P.y > V.H + w || P.y < -w) continue;
      var flat = (RK.EYE / q.z) * 1.4 + 0.02;
      ctx.fillStyle = U.rgb(hazeMix(q.c, 0.08, tmp), 0.5);
      ctx.beginPath(); ctx.ellipse(P.x, P.y, w, w * flat, 0, 0, U.TAU); ctx.fill();
    }
  }
  function drawTrees(ctx) {
    if (!TREES) build();
    for (var i = 0; i < TREES.length; i++) {
      var q = TREES[i];
      cam.proj(q.x, 0, q.z, P);
      var s = P.s, h = q.h * s, w = q.w * s;
      if (h < 1.5 || P.x < -w * 2 || P.x > V.W + w * 2 || P.y < 0 || P.y - h > V.H) continue;
      var dk = U.rgb(hazeMix([44, 70, 40], 0.12, tmp)), lt = U.rgb(hazeMix([92, 124, 66], 0.12, tmp2));
      ctx.fillStyle = 'rgba(60,50,40,0.9)'; ctx.fillRect(P.x - w * 0.06, P.y - h * 0.4, w * 0.12, h * 0.4);
      ctx.fillStyle = dk;
      ctx.beginPath();
      ctx.ellipse(P.x, P.y - h * 0.62, w, h * 0.38, 0, 0, U.TAU);
      ctx.ellipse(P.x - w * 0.55, P.y - h * 0.45, w * 0.6, h * 0.25, 0, 0, U.TAU);
      ctx.ellipse(P.x + w * 0.55, P.y - h * 0.48, w * 0.65, h * 0.26, 0, 0, U.TAU);
      ctx.fill();
      ctx.fillStyle = lt;
      ctx.beginPath(); ctx.ellipse(P.x - w * 0.3, P.y - h * 0.78, w * 0.5, h * 0.18, -0.3, 0, U.TAU); ctx.fill();
    }
  }
  function drawFence(ctx, z) {
    cam.proj(0, 0, z, P); if (P.y > V.H + 5 || P.y < -5) return;
    var s = P.s; if (s < 0.6) return;
    xRange(z, XR);
    ctx.strokeStyle = 'rgba(90,96,100,0.75)'; ctx.lineWidth = Math.max(0.5, 0.06 * s);
    ctx.beginPath();
    for (var k = 0; k < 2; k++) { cam.proj(XR[0], 1.0 + k * 0.8, z, P); ctx.moveTo(P.x, P.y); cam.proj(XR[1], 1.0 + k * 0.8, z, P); ctx.lineTo(P.x, P.y); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(110,112,112,0.9)';
    var step = 5, xs = Math.ceil(XR[0] / step) * step;
    for (var x = xs; x < XR[1]; x += step) {
      cam.proj(x, 0, z, P); var w = Math.max(0.6, 0.12 * P.s);
      ctx.fillRect(P.x - w / 2, P.y - 2 * P.s, w, 2 * P.s);
    }
  }

  /* 海面のきらめき：決まった場所でまたたく短い線 */
  var GL = null;
  function drawGlints(ctx, hy, coastY) {
    if (coastY - hy < 6) return;
    if (!GL) { GL = []; var r = U.rng(9); for (var i = 0; i < 90; i++) GL.push({ x: (r() - 0.4) * 9000, z: 1300 + Math.pow(r(), 2) * 12000, p: r() * 6.28, l: 4 + r() * 10 }); }
    var t = RK.time || 0, e = RK.sky.env;
    ctx.fillStyle = e.night > 0.5 ? 'rgba(200,210,255,0.25)' : 'rgba(255,255,255,0.55)';
    for (var i = 0; i < GL.length; i++) {
      var q = GL[i], a = Math.sin(t * 1.7 + q.p);
      if (a < 0.6) continue;
      cam.proj(q.x, 0, q.z, P);
      if (P.x < 0 || P.x > V.W || P.y < hy || P.y > coastY) continue;
      var w = q.l * P.s; if (w < 0.8) continue;
      ctx.globalAlpha = (a - 0.6) * 2.5;
      ctx.fillRect(P.x - w * 0.5, P.y, w, Math.max(0.6, w * 0.08));
    }
    ctx.globalAlpha = 1;
  }
})(window);
