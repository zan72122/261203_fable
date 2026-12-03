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
  var nearBush = function (x) {    /* 手前の茂み（発射台の前はあけておく） */
    var open = 1 - U.smooth(-230, -110, x) * (1 - U.smooth(110, 260, x));
    return (2 + 14 * Math.pow(U.fbm1(x * 0.03 + 4.4, 5), 1.6)) * open;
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
    var coastY = (cam.proj(0, 0, 1230, P), P.y);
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
    /* 海岸の砂浜と波打ちぎわ */
    xRange(1240, XR);
    band(ctx, 1238, 1205, XR[0], XR[1], 0);
    ctx.fillStyle = U.rgb(hazeMix([218, 206, 176], 0.25, tmp)); ctx.fill();
    band(ctx, 1240, 1236, XR[0], XR[1], 0.1);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
    /* 発射場のうしろの草地 */
    xRange(1205, XR);
    band(ctx, 1205, 900, XR[0], XR[1], 0);
    ctx.fillStyle = U.rgb(hazeMix([138, 146, 98], 0.2, tmp)); ctx.fill();
    /* 低い木の並び */
    xRange(1120, XR);
    profile(ctx, midTrees, 1120, XR[0], XR[1], 120, cam.proj(0, 0, 1000, Q).y);
    ctx.fillStyle = U.rgb(hazeMix([62, 92, 58], 0.22, tmp)); ctx.fill();

    /* 発射場のコンクリート */
    band(ctx, 980, 800, -190, 230, 0);
    ctx.fillStyle = U.rgb(hazeMix([186, 184, 176], 0.12, tmp)); ctx.fill();
    /* レール */
    ctx.strokeStyle = 'rgba(90,88,84,0.6)'; ctx.lineWidth = Math.max(0.6, 0.25 * cam.F / RK.PAD_Z);
    for (var rz = 0; rz < 2; rz++) {
      var zz = 880 + rz * 30;
      ctx.beginPath(); cam.proj(-190, 0.05, zz, P); ctx.moveTo(P.x, P.y); cam.proj(230, 0.05, zz, P); ctx.lineTo(P.x, P.y); ctx.stroke();
    }

    /* 手前の野原 */
    xRange(800, XR);
    band(ctx, 800, 60, XR[0] * 0.6, XR[1] * 0.6, 0);
    cam.proj(0, 0, 800, P); var y800 = P.y;
    var fg = ctx.createLinearGradient(0, y800, 0, Math.max(y800 + 1, cam.proj(0, 0, 150, Q).y));
    fg.addColorStop(0, U.rgb(hazeMix([110, 132, 78], 0.12, tmp))); fg.addColorStop(1, U.rgb([80, 112, 58]));
    ctx.fillStyle = fg; ctx.fill();
    /* 道（発射場へ） */
    ctx.beginPath();
    cam.proj(-30, 0, 800, P); ctx.moveTo(P.x, P.y); cam.proj(-10, 0, 800, P); ctx.lineTo(P.x, P.y);
    cam.proj(-120, 0, 120, P); ctx.lineTo(P.x, P.y); cam.proj(-160, 0, 120, P); ctx.lineTo(P.x, P.y); ctx.closePath();
    ctx.fillStyle = U.rgb(hazeMix([150, 146, 136], 0.08, tmp)); ctx.fill();
    /* 手前の茂み */
    xRange(560, XR);
    profile(ctx, nearBush, 560, XR[0], XR[1], 160, yBot);
    ctx.fillStyle = U.rgb(hazeMix([56, 84, 46], 0.08, tmp)); ctx.fill();
    xRange(330, XR);
    profile(ctx, function (x) { return nearBush(x * 1.7 + 300) * 1.2; }, 330, XR[0], XR[1], 160, yBot);
    ctx.fillStyle = 'rgb(48,72,40)'; ctx.fill();
  };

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
