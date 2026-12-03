// カメラ (自前の透視投影)・地面の背景・影のレイヤー
(function () {
  'use strict';
  var OJ = window.OJ;

  // 世界座標: 単位 cm、y が上、地面 y=0、x が右、z が手前 (カメラ側)
  var Sc = OJ.Scene = {
    C: [0, 60, 52],          // カメラの位置
    T: [0, 9, -3],          // 注視点
    r: [1, 0, 0], u: [0, 1, 0], w: [0, 0, -1],
    f: 1000, cx: 0, cy: 0,
    BW: 1, BH: 1, dpr: 1, W: 1, H: 1,
    // 太陽の向き (地面から太陽へ向かう単位ベクトル): 左上の奥から差し込む
    L: null,
    bg: null, shadow: null, shadowScale: 1 / 6
  };
  (function () {
    var l = [-0.46, 0.84, -0.30], n = Math.hypot(l[0], l[1], l[2]);
    Sc.L = [l[0] / n, l[1] / n, l[2] / n];
  })();

  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  Sc.setup = function (W, H, dpr) {
    Sc.W = W; Sc.H = H; Sc.dpr = dpr;
    Sc.BW = Math.round(W * dpr); Sc.BH = Math.round(H * dpr);
    var C = Sc.C, T = Sc.T;
    Sc.w = norm([T[0] - C[0], T[1] - C[1], T[2] - C[2]]);
    Sc.r = norm(cross(Sc.w, [0, 1, 0]));
    Sc.u = cross(Sc.r, Sc.w);
    var dist = Math.hypot(T[0] - C[0], T[1] - C[1], T[2] - C[2]);
    // 植物の広がり (横 66cm, 縦 46cm) が画面に収まる焦点距離
    Sc.f = Math.min(Sc.BW / 47, Sc.BH / 33) * dist;
    Sc.cx = Sc.BW / 2;
    Sc.cy = Sc.BH * 0.47;
    Sc.pxPerCm = Sc.f / dist;   // 注視点付近での 1cm あたりの画素数 (デバイス画素)
  };

  // 点の集まりが画面に収まるように焦点距離と中心を合わせる (margin: 画面に対する余白の割合)
  Sc.fit = function (pts, mx, myTop, myBot) {
    var o = [0, 0, 0], i, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (i = 0; i < pts.length; i++) {
      Sc.proj(pts[i][0], pts[i][1], pts[i][2], o);
      var ax = (o[0] - Sc.cx) / Sc.f, ay = (o[1] - Sc.cy) / Sc.f;
      if (ax < x0) x0 = ax; if (ax > x1) x1 = ax; if (ay < y0) y0 = ay; if (ay > y1) y1 = ay;
    }
    var aw = Sc.BW * (1 - 2 * mx), ah = Sc.BH * (1 - myTop - myBot);
    Sc.f = Math.min(aw / (x1 - x0), ah / (y1 - y0));
    Sc.cx = Sc.BW * mx + (aw - (x1 - x0) * Sc.f) / 2 - x0 * Sc.f;
    Sc.cy = Sc.BH * myTop + (ah - (y1 - y0) * Sc.f) / 2 - y0 * Sc.f;
    var dist = Math.hypot(Sc.T[0] - Sc.C[0], Sc.T[1] - Sc.C[1], Sc.T[2] - Sc.C[2]);
    Sc.pxPerCm = Sc.f / dist;
  };

  // 投影 (結果を out に書く: [sx, sy, depth])
  Sc.proj = function (x, y, z, out) {
    var C = Sc.C, r = Sc.r, u = Sc.u, w = Sc.w;
    var qx = x - C[0], qy = y - C[1], qz = z - C[2];
    var zc = qx * w[0] + qy * w[1] + qz * w[2];
    var k = Sc.f / zc;
    out[0] = Sc.cx + k * (qx * r[0] + qy * r[1] + qz * r[2]);
    out[1] = Sc.cy - k * (qx * u[0] + qy * u[1] + qz * u[2]);
    out[2] = zc;
    return out;
  };

  // 画面上の点から地面 (y=0) への逆投影
  Sc.unprojectGround = function (sx, sy) {
    var C = Sc.C, r = Sc.r, u = Sc.u, w = Sc.w;
    var a = (sx - Sc.cx) / Sc.f, b = -(sy - Sc.cy) / Sc.f;
    var d = [w[0] + r[0] * a + u[0] * b, w[1] + r[1] * a + u[1] * b, w[2] + r[2] * a + u[2] * b];
    if (d[1] >= -1e-4) return null;
    var t = -C[1] / d[1];
    return [C[0] + d[0] * t, 0, C[2] + d[2] * t];
  };

  // ---- 地面 (庭の土) ----
  // ピントは植物に合っているので、地面は半分の解像度で描いて引き伸ばし、自然なぼけにする。
  Sc.buildBackground = function () {
    var BW = Sc.BW, BH = Sc.BH;
    var q = 0.5;
    var lw = Math.max(2, Math.round(BW * q)), lh = Math.max(2, Math.round(BH * q));
    var lo = OJ.mkCanvas(lw, lh), g = lo.getContext('2d');
    g.scale(q, q);
    // 土の地色 (奥ほど少し明るく灰みがかる)
    var gr = g.createLinearGradient(0, 0, 0, BH);
    gr.addColorStop(0, 'rgb(96,82,66)');
    gr.addColorStop(0.45, 'rgb(78,62,47)');
    gr.addColorStop(1, 'rgb(58,44,33)');
    g.fillStyle = gr;
    g.fillRect(0, 0, BW, BH);

    var rnd = OJ.rng(1234);
    var p = [0, 0, 0];
    // 見えている地面の範囲
    var c0 = Sc.unprojectGround(0, 0) || [-120, 0, -200], c1 = Sc.unprojectGround(BW, 0) || [120, 0, -200];
    var c2 = Sc.unprojectGround(0, BH), c3 = Sc.unprojectGround(BW, BH);
    var xmin = Math.min(c0[0], c2[0]) - 10, xmax = Math.max(c1[0], c3[0]) + 10;
    var zmin = Math.min(c0[2], c1[2]) - 10, zmax = Math.max(c2[2], c3[2]) + 10;
    xmin = Math.max(xmin, -260); xmax = Math.min(xmax, 260); zmin = Math.max(zmin, -320);

    // 大きなむら (湿った所・乾いた所)
    for (var i = 0; i < 70; i++) {
      var x = OJ.lerp(xmin, xmax, rnd()), z = OJ.lerp(zmin, zmax, rnd());
      Sc.proj(x, 0, z, p);
      if (p[2] <= 0) continue;
      var rad = (6 + rnd() * 16) * Sc.f / p[2];
      var dry = rnd() < 0.5;
      var gg = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], rad);
      gg.addColorStop(0, dry ? 'rgba(140,120,96,0.22)' : 'rgba(30,22,16,0.25)');
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gg;
      g.save(); g.translate(p[0], p[1]); g.scale(1, 0.62); g.translate(-p[0], -p[1]);
      g.fillRect(p[0] - rad, p[1] - rad, rad * 2, rad * 2);
      g.restore();
    }
    // 土の粒
    var area = (xmax - xmin) * (zmax - zmin);
    var n = Math.min(26000, Math.round(area * 0.9));
    for (var j = 0; j < n; j++) {
      var x2 = OJ.lerp(xmin, xmax, rnd()), z2 = OJ.lerp(zmin, zmax, rnd());
      Sc.proj(x2, 0, z2, p);
      if (p[2] <= 0 || p[0] < -4 || p[0] > BW + 4 || p[1] < -4 || p[1] > BH + 4) continue;
      var s = (0.10 + rnd() * 0.22) * Sc.f / p[2];
      var v = rnd();
      if (v < 0.45) g.fillStyle = 'rgba(40,30,22,0.55)';
      else if (v < 0.8) g.fillStyle = 'rgba(128,108,84,0.45)';
      else g.fillStyle = 'rgba(150,130,104,0.3)';
      g.fillRect(p[0], p[1], s, s * 0.7);
    }
    // 土のかたまりと小石
    for (var k = 0; k < 420; k++) {
      var x3 = OJ.lerp(xmin, xmax, rnd()), z3 = OJ.lerp(zmin, zmax, rnd());
      Sc.proj(x3, 0, z3, p);
      if (p[2] <= 0 || p[0] < -20 || p[0] > BW + 20 || p[1] < -20 || p[1] > BH + 20) continue;
      var pebble = rnd() < 0.12;
      var rr = (pebble ? 0.25 + rnd() * 0.5 : 0.3 + rnd() * 0.6) * Sc.f / p[2];
      var asp = 0.55 + rnd() * 0.2;
      // 影
      g.fillStyle = 'rgba(25,18,12,0.45)';
      g.beginPath(); g.ellipse(p[0] + rr * 0.25, p[1] + rr * 0.2, rr * 1.05, rr * asp * 1.05, 0, 0, Math.PI * 2); g.fill();
      var gp = g.createRadialGradient(p[0] - rr * 0.35, p[1] - rr * 0.35, rr * 0.1, p[0], p[1], rr);
      if (pebble) {
        var t = 120 + rnd() * 45;
        gp.addColorStop(0, OJ.rgb([t + 40, t + 32, t + 20]));
        gp.addColorStop(1, OJ.rgb([t * 0.55, t * 0.5, t * 0.45]));
      } else {
        gp.addColorStop(0, 'rgb(118,96,72)');
        gp.addColorStop(1, 'rgb(62,47,35)');
      }
      g.fillStyle = gp;
      g.beginPath(); g.ellipse(p[0], p[1], rr, rr * asp, rnd() * 0.6 - 0.3, 0, Math.PI * 2); g.fill();
    }
    // 落ちた枯れ葉のかけら・小さな芽 (ぼけて見える程度)
    for (var m = 0; m < 60; m++) {
      var x4 = OJ.lerp(xmin, xmax, rnd()), z4 = OJ.lerp(zmin, zmax, rnd());
      Sc.proj(x4, 0, z4, p);
      if (p[2] <= 0) continue;
      var sz = (0.5 + rnd() * 0.8) * Sc.f / p[2];
      g.save();
      g.translate(p[0], p[1]); g.rotate(rnd() * Math.PI); g.scale(1, 0.6);
      if (rnd() < 0.6) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(150,120,70,0.75)' : 'rgba(120,95,55,0.75)';
        g.beginPath(); g.ellipse(0, 0, sz * 1.4, sz * 0.45, 0, 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = 'rgba(80,120,50,0.7)';
        for (var q2 = 0; q2 < 3; q2++) {
          g.beginPath(); g.ellipse(Math.cos(q2 * 2.1) * sz * 0.6, Math.sin(q2 * 2.1) * sz * 0.6, sz * 0.6, sz * 0.5, q2 * 2.1, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    }
    // 木もれ日 (やわらかい明るい斑点)
    g.globalCompositeOperation = 'lighter';
    for (var d = 0; d < 9; d++) {
      var dx = BW * (0.05 + rnd() * 0.9), dy = BH * (0.05 + rnd() * 0.9);
      var dr = BW * (0.06 + rnd() * 0.1);
      var gd = g.createRadialGradient(dx, dy, 0, dx, dy, dr);
      gd.addColorStop(0, 'rgba(70,55,30,0.30)');
      gd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gd;
      g.save(); g.translate(dx, dy); g.scale(1.3, 0.75); g.translate(-dx, -dy);
      g.fillRect(dx - dr, dy - dr, dr * 2, dr * 2);
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';

    // 本番の解像度へ引き伸ばす (ぼけ) + 周辺減光
    var bg = OJ.mkCanvas(BW, BH), b = bg.getContext('2d');
    b.imageSmoothingEnabled = true;
    // いったんさらに縮めてから戻すことで、もう少しぼかす
    var t2 = OJ.mkCanvas(Math.round(lw * 0.5), Math.round(lh * 0.5));
    t2.getContext('2d').drawImage(lo, 0, 0, t2.width, t2.height);
    b.drawImage(t2, 0, 0, BW, BH);
    b.globalAlpha = 0.55;
    b.drawImage(lo, 0, 0, BW, BH);
    b.globalAlpha = 1;
    // 光の向き: 左上がやや明るい
    var gs = b.createLinearGradient(0, 0, BW, BH);
    gs.addColorStop(0, 'rgba(255,240,200,0.10)');
    gs.addColorStop(0.6, 'rgba(0,0,0,0)');
    gs.addColorStop(1, 'rgba(0,0,0,0.18)');
    b.fillStyle = gs;
    b.fillRect(0, 0, BW, BH);
    var gv = b.createRadialGradient(BW / 2, BH * 0.48, Math.min(BW, BH) * 0.35, BW / 2, BH * 0.5, Math.max(BW, BH) * 0.75);
    gv.addColorStop(0, 'rgba(0,0,0,0)');
    gv.addColorStop(1, 'rgba(10,8,4,0.55)');
    b.fillStyle = gv;
    b.fillRect(0, 0, BW, BH);
    Sc.bg = bg;

    // 影のレイヤー (低解像度 → 引き伸ばしで半影がやわらかくなる)
    var sw = Math.max(2, Math.round(BW * Sc.shadowScale)), sh = Math.max(2, Math.round(BH * Sc.shadowScale));
    Sc.shadow = OJ.mkCanvas(sw, sh);
  };

  // 点 (x,y,z) が地面に落とす影の位置を、影レイヤーの座標で返す
  Sc.shadowPt = function (x, y, z, out) {
    var L = Sc.L, t = y / L[1];
    Sc.proj(x - L[0] * t, 0, z - L[2] * t, out);
    out[0] *= Sc.shadowScale; out[1] *= Sc.shadowScale;
    return out;
  };
})();
