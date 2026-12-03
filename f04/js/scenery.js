/* 窓の外の景色：遠くの丘・家・庭の地面（晴れ版と雷雨版を事前に描いて重ねる）、
   風でゆれる木とあじさい。すべて Canvas 2D のパスで描く。 */
'use strict';
(function () {
  var S = G.scenery = {};
  var DAY = 0, STORM = 1;

  // 雷雨の下の色：暗く、彩度を落とし、少し青く
  function tone(c, mode) {
    if (mode === DAY) return c;
    var l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    return [(c[0] * 0.6 + l * 0.4) * 0.35 + 5, (c[1] * 0.6 + l * 0.4) * 0.38 + 9, (c[2] * 0.6 + l * 0.4) * 0.45 + 19];
  }
  function col(c, mode, a) { return G.rgb(tone(c, mode), a); }
  S.tone = tone;

  function ridge(c, W, yBase, amp, seed, cTop, cBot, mode, yBottom) {
    var g = c.createLinearGradient(0, yBase - amp, 0, yBase + amp * 0.4);
    g.addColorStop(0, col(cTop, mode)); g.addColorStop(1, col(cBot, mode));
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-10, yBottom);
    for (var x = -10; x <= W + 10; x += 6) {
      var u = x / W;
      var v = 0.5 + 0.30 * Math.sin(u * 5.1 + seed) + 0.16 * Math.sin(u * 11.7 + seed * 2.3) + 0.22 * G.noise1(u * 9 + seed * 7);
      c.lineTo(x, yBase - amp * v);
    }
    c.lineTo(W + 10, yBottom); c.closePath(); c.fill();
  }

  function treeBlob(c, x, y, r, mode, rr) {
    // いくつかの丸を重ねた、こんもりした木
    var k, n = 5, pts = [];
    for (k = 0; k < n; k++) pts.push([x + (rr() - 0.5) * r * 1.3, y + (rr() - 0.5) * r * 0.8 - (k === 0 ? r * 0.3 : 0), r * (0.55 + rr() * 0.35)]);
    c.fillStyle = col([44, 92, 54], mode); c.beginPath();
    for (k = 0; k < n; k++) { c.moveTo(pts[k][0] + pts[k][2], pts[k][1]); c.arc(pts[k][0], pts[k][1], pts[k][2], 0, 6.2832); }
    c.rect(x - r * 0.75, y, r * 1.5, r * 0.95); c.fill();
    c.fillStyle = col([70, 124, 62], mode, 0.9); c.beginPath();
    for (k = 0; k < n; k++) { c.moveTo(pts[k][0] - pts[k][2] * 0.2 + pts[k][2] * 0.62, pts[k][1] - pts[k][2] * 0.24); c.arc(pts[k][0] - pts[k][2] * 0.2, pts[k][1] - pts[k][2] * 0.24, pts[k][2] * 0.62, 0, 6.2832); }
    c.fill();
    c.fillStyle = col([104, 156, 74], mode, 0.75); c.beginPath();
    for (k = 0; k < n; k++) { c.moveTo(pts[k][0] - pts[k][2] * 0.36 + pts[k][2] * 0.3, pts[k][1] - pts[k][2] * 0.42); c.arc(pts[k][0] - pts[k][2] * 0.36, pts[k][1] - pts[k][2] * 0.42, pts[k][2] * 0.3, 0, 6.2832); }
    c.fill();
  }

  function house(c, x, by, w, h, roofCol, wallCol, mode, kind) {
    var rh = h * 0.78, x0 = x - w / 2;
    // 壁
    var g = c.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, col(wallCol, mode)); g.addColorStop(1, col([wallCol[0] * 0.84, wallCol[1] * 0.84, wallCol[2] * 0.86], mode));
    c.fillStyle = g; c.fillRect(x0, by - h, w, h);
    // 屋根
    c.fillStyle = col(roofCol, mode); c.beginPath();
    if (kind === 0) { c.moveTo(x0 - w * 0.08, by - h + 1); c.lineTo(x0 + w * 0.14, by - h - rh); c.lineTo(x0 + w * 0.86, by - h - rh); c.lineTo(x0 + w * 1.08, by - h + 1); }
    else { c.moveTo(x0 - w * 0.08, by - h + 1); c.lineTo(x, by - h - rh * 1.15); c.lineTo(x0 + w * 1.08, by - h + 1); }
    c.closePath(); c.fill();
    c.fillStyle = col([roofCol[0] * 0.75, roofCol[1] * 0.75, roofCol[2] * 0.78], mode);
    c.fillRect(x0 - w * 0.08, by - h - 1, w * 1.16, Math.max(2, h * 0.07));
    // 窓とドア。雷雨のときは部屋のあかりがともる
    var ww = w * 0.2, wh = h * 0.36, wy = by - h * 0.78;
    var wins = [x0 + w * 0.14, x0 + w * 0.66];
    for (var i = 0; i < 2; i++) {
      if (mode === STORM) {
        var hg = c.createRadialGradient(wins[i] + ww / 2, wy + wh / 2, 0, wins[i] + ww / 2, wy + wh / 2, ww * 2.2);
        hg.addColorStop(0, 'rgba(255,206,120,0.42)'); hg.addColorStop(1, 'rgba(255,206,120,0)');
        c.fillStyle = hg; c.fillRect(wins[i] - ww * 2, wy - wh * 2, ww * 5, wh * 5);
        c.fillStyle = 'rgb(255,220,146)';
      } else c.fillStyle = 'rgb(120,156,190)';
      c.fillRect(wins[i], wy, ww, wh);
      c.fillStyle = mode === STORM ? 'rgba(120,84,50,0.7)' : 'rgba(246,246,240,0.9)';
      c.fillRect(wins[i] + ww / 2 - 0.7, wy, 1.4, wh);
    }
    c.fillStyle = col([126, 88, 62], mode); c.fillRect(x - w * 0.07, by - h * 0.5, w * 0.14, h * 0.5);
  }

  function paintFar(c, L, mode) {
    var W = L.W, H = L.H, r = G.rng(4242), i, x;
    ridge(c, W, H * 0.590, H * 0.085, 1.1, [122, 156, 190], [162, 190, 208], mode, H * 0.72);
    ridge(c, W, H * 0.606, H * 0.050, 2.3, [96, 144, 130], [132, 174, 140], mode, H * 0.72);
    // 草はら
    var g = c.createLinearGradient(0, H * 0.606, 0, H * 0.70);
    g.addColorStop(0, col([150, 192, 110], mode)); g.addColorStop(1, col([120, 170, 80], mode));
    c.fillStyle = g; c.fillRect(0, H * 0.610, W, H * 0.11);
    // 遠い木立ち
    var by = H * 0.622;
    for (x = -10; x < W + 20;) {
      var rr = H * (0.014 + r() * 0.020);
      treeBlob(c, x, by - rr * 0.9, rr, mode, r);
      x += rr * (0.9 + r() * 2.2);
    }
    // 家
    var hs = [[0.385, 0, [196, 92, 70], [244, 236, 220]], [0.545, 1, [92, 116, 158], [238, 226, 206]],
              [0.70, 0, [150, 104, 76], [246, 240, 228]], [0.885, 1, [200, 104, 78], [240, 230, 212]]];
    for (i = 0; i < hs.length; i++) {
      var hw = W * (0.048 + r() * 0.012), hh = H * (0.030 + r() * 0.006);
      house(c, W * hs[i][0], by + H * 0.006, hw, hh, hs[i][2], hs[i][3], mode, hs[i][1]);
      treeBlob(c, W * hs[i][0] - hw * 0.85, by - H * 0.012, H * 0.022, mode, r);
      treeBlob(c, W * hs[i][0] + hw * 0.95, by - H * 0.008, H * 0.018, mode, r);
    }
  }

  // 石畳の小道：手前（窓の下）から奥の生け垣へ、ゆるく曲がる。石は手前ほど大きく、奥ほど細い
  var PATH = [[0.47, 0.97], [0.37, 0.85], [0.45, 0.75], [0.565, 0.692]];
  function pathAt(L, y) { // 高さ y での小道の中心 x と幅
    var lo = 0, hi = 1, t = 0.5, i, P = PATH, H = L.H;
    for (i = 0; i < 26; i++) {
      t = (lo + hi) / 2;
      var u = 1 - t, py = (u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]) * H;
      if (py > y) lo = t; else hi = t;
    }
    var v = 1 - t, px = (v * v * v * P[0][0] + 3 * v * v * t * P[1][0] + 3 * v * t * t * P[2][0] + t * t * t * P[3][0]) * L.W;
    var d = G.clamp01((y - H * 0.672) / (H * 0.328));
    return [px, L.W * (0.055 + 0.21 * d), d];
  }
  S.pathAt = pathAt;
  function paintPath(c, L, mode) {
    var H = L.H, r = G.rng(4321), y1 = H * 0.975, yEnd = H * 0.694, i, k, rows = [];
    // 行に分ける（奥ほど低い行）
    while (y1 > yEnd) {
      var q = pathAt(L, y1), sq = 0.20 + 0.24 * q[2];
      var h = Math.max(4, q[1] * 0.36 * sq * (0.85 + 0.3 * r()));
      var y0 = Math.max(yEnd, y1 - h);
      rows.push([y0, y1]); y1 = y0;
    }
    // 目地（石と石のあいだの土とこけ）
    c.fillStyle = col([128, 116, 94], mode);
    c.beginPath();
    for (i = 0; i <= 40; i++) { var yy = yEnd + (H * 0.975 - yEnd) * i / 40, a = pathAt(L, yy); if (i === 0) c.moveTo(a[0] - a[1] * 0.52, yy); else c.lineTo(a[0] - a[1] * 0.52, yy); }
    for (i = 40; i >= 0; i--) { var yb = yEnd + (H * 0.975 - yEnd) * i / 40, b2 = pathAt(L, yb); c.lineTo(b2[0] + b2[1] * 0.52, yb); }
    c.closePath(); c.fill();
    for (i = 0; i < 260; i++) {
      var my = yEnd + (H * 0.975 - yEnd) * Math.pow(r(), 0.8), m = pathAt(L, my), ms = 0.8 + 2.2 * m[2];
      c.fillStyle = col(r() < 0.6 ? [96, 132, 70] : [74, 104, 58], mode, 0.8);
      c.beginPath(); c.ellipse(m[0] + (r() - 0.5) * m[1], my, ms * (1 + r()), ms * 0.6, 0, 0, 6.2832); c.fill();
    }
    var PAL = [[184, 176, 162], [170, 166, 156], [192, 184, 168], [162, 156, 146], [178, 170, 154], [196, 190, 178]];
    for (k = 0; k < rows.length; k++) {
      var ya = rows[k][0], yb2 = rows[k][1], A = pathAt(L, ya), B = pathAt(L, yb2);
      var d = (A[2] + B[2]) / 2, gap = Math.max(1.0, 1.2 + 2.6 * d);
      var n = A[1] > L.W * 0.12 ? (r() < 0.45 ? 3 : 2) : (r() < 0.6 ? 2 : 1);
      var cuts = [-0.5];
      for (i = 1; i < n; i++) cuts.push(-0.5 + i / n + (r() - 0.5) * 0.35 / n);
      cuts.push(0.5);
      for (i = 0; i < n; i++) {
        var uL = cuts[i], uR = cuts[i + 1], jx = 0.10 * (uR - uL), jy = 0.14 * (yb2 - ya);
        var pts = [[A[0] + uL * A[1] + (r() - 0.5) * jx * A[1], ya + (r() - 0.5) * jy], [A[0] + uR * A[1] + (r() - 0.5) * jx * A[1], ya + (r() - 0.5) * jy],
                   [B[0] + uR * B[1] + (r() - 0.5) * jx * B[1], yb2 + (r() - 0.5) * jy], [B[0] + uL * B[1] + (r() - 0.5) * jx * B[1], yb2 + (r() - 0.5) * jy]];
        var cx = 0, cy = 0, j;
        for (j = 0; j < 4; j++) { cx += pts[j][0] / 4; cy += pts[j][1] / 4; }
        for (j = 0; j < 4; j++) { // 目地のぶん内側へ
          var vx = cx - pts[j][0], vy = cy - pts[j][1], vl = Math.hypot(vx, vy * 2.2) || 1;
          pts[j][0] += vx / vl * gap * 1.3; pts[j][1] += vy / vl * gap * 0.6;
        }
        var base = PAL[(r() * PAL.length) | 0], br = 0.92 + r() * 0.16;
        var top = [base[0] * br + 14, base[1] * br + 14, base[2] * br + 12], bot = [base[0] * br * 0.86, base[1] * br * 0.86, base[2] * br * 0.88];
        var gg = c.createLinearGradient(0, ya, 0, yb2);
        gg.addColorStop(0, col(top, mode)); gg.addColorStop(1, col(bot, mode));
        c.fillStyle = gg;
        c.beginPath(); c.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
        for (j = 1; j <= 4; j++) { var p0 = pts[j % 4], p1 = pts[(j + 1) % 4]; c.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2); }
        c.closePath(); c.fill();
        c.strokeStyle = col([96, 86, 74], mode, 0.35); c.lineWidth = 1; c.stroke();
        // 石の小さな粒
        var sw = Math.abs(pts[1][0] - pts[0][0]);
        for (j = 0; j < 3 + sw / 14; j++) {
          c.fillStyle = col(r() < 0.5 ? [120, 112, 102] : [222, 216, 204], mode, 0.45);
          c.beginPath(); c.ellipse(cx + (r() - 0.5) * sw * 0.7, cy + (r() - 0.5) * (yb2 - ya) * 0.5, 0.6 + d * 1.4, 0.4 + d * 0.8, 0, 0, 6.2832); c.fill();
        }
      }
    }
  }

  function paintNear(c, L, mode) {
    var W = L.W, H = L.H, r = G.rng(777), i, x, y, t;
    var y0 = H * 0.672;
    // 庭の土
    var g = c.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, col([214, 192, 154], mode)); g.addColorStop(1, col([196, 168, 128], mode));
    c.fillStyle = g; c.fillRect(0, y0, W, H - y0);
    // 土のむら
    for (i = 0; i < 46; i++) {
      t = r(); y = y0 + (H - y0) * t; x = r() * W;
      var rx = W * (0.03 + r() * 0.07) * (0.5 + t), ry = rx * (0.16 + 0.2 * t);
      var dk = r() < 0.5;
      var rg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, col(dk ? [150, 124, 92] : [236, 218, 184], mode, 0.20)); rg.addColorStop(1, col(dk ? [150, 124, 92] : [236, 218, 184], mode, 0));
      c.save(); c.translate(x, y); c.scale(rx, ry); c.fillStyle = rg; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
    }
    paintPath(c, L, mode);
    // 水たまりになるくぼみ（ほんの少し暗い）
    var P = G.rain.puddles;
    for (i = 0; i < P.length; i++) {
      var p = P[i];
      var pg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      pg.addColorStop(0, col([150, 122, 90], mode, 0.20)); pg.addColorStop(0.7, col([150, 122, 90], mode, 0.10)); pg.addColorStop(1, col([150, 122, 90], mode, 0));
      c.save(); c.translate(p.x, p.y); c.scale(p.R * 1.25, p.R * p.sq * 1.3); c.fillStyle = pg; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
    }
    // 小石
    for (i = 0; i < 620; i++) {
      t = r(); t = t * t * 0.4 + t * 0.6; y = y0 + 6 + (H - y0) * t; x = r() * W;
      var s = (0.5 + 2.4 * t) * (0.5 + r());
      var lc = r() < 0.5 ? [246, 232, 204] : [142, 116, 86];
      c.fillStyle = col(lc, mode, 0.35 + r() * 0.3);
      c.beginPath(); c.ellipse(x, y, s, s * 0.55, 0, 0, 6.2832); c.fill();
    }
    if (mode === DAY) {
      // 日なたの影（木と生け垣）。雲が空を覆うと影は消える
      c.fillStyle = 'rgba(70,60,70,0.20)';
      for (i = 0; i < 26; i++) {
        var a = r() * 6.28, d = Math.sqrt(r());
        c.beginPath(); c.ellipse(W * 0.225 + Math.cos(a) * d * W * 0.14, H * 0.765 + Math.sin(a) * d * H * 0.038, W * (0.02 + r() * 0.03), H * (0.006 + r() * 0.008), 0, 0, 6.2832); c.fill();
      }
      var sg = c.createLinearGradient(0, y0, 0, y0 + H * 0.03);
      sg.addColorStop(0, 'rgba(70,60,70,0.30)'); sg.addColorStop(1, 'rgba(70,60,70,0)');
      c.fillStyle = sg; c.fillRect(0, y0, W, H * 0.03);
    }
    // 生け垣
    var hy = H * 0.648, hb = H * 0.682;
    c.fillStyle = col([44, 96, 54], mode); c.beginPath(); c.moveTo(-10, hb);
    for (x = -10; x <= W + 10; x += 8) c.lineTo(x, hy + H * 0.006 * Math.sin(x * 0.045) + H * 0.005 * G.noise1(x * 0.06 + 3));
    c.lineTo(W + 10, hb); c.closePath(); c.fill();
    for (i = 0; i < 520; i++) {
      x = r() * W; t = r(); y = hy + H * 0.004 + (hb - hy) * t;
      var lit = r() < 0.55 - t * 0.4;
      c.fillStyle = col(lit ? [92, 148, 70] : [34, 80, 46], mode, 0.75);
      c.beginPath(); c.ellipse(x, y, 3 + r() * 3.5, 1.8 + r() * 2, r() * 3, 0, 6.2832); c.fill();
    }
    var hgd = c.createLinearGradient(0, hb - H * 0.012, 0, hb + 2);
    hgd.addColorStop(0, col([24, 60, 36], mode, 0)); hgd.addColorStop(1, col([24, 60, 36], mode, 0.8));
    c.fillStyle = hgd; c.fillRect(0, hb - H * 0.012, W, H * 0.012 + 2);
    // 草（生け垣の根もとと庭のすみ）
    function tuft(tx, ty, sc) {
      for (var k = 0; k < 7; k++) {
        var an = -1.57 + (r() - 0.5) * 1.5, ln = sc * (5 + r() * 9);
        c.strokeStyle = col(r() < 0.5 ? [96, 156, 70] : [62, 122, 56], mode);
        c.lineWidth = sc * (1 + r());
        c.beginPath(); c.moveTo(tx + (r() - 0.5) * 6 * sc, ty);
        c.quadraticCurveTo(tx + Math.cos(an) * ln * 0.5, ty + Math.sin(an) * ln * 0.8, tx + Math.cos(an) * ln * 1.1, ty + Math.sin(an) * ln);
        c.stroke();
      }
    }
    c.lineCap = 'round';
    for (x = 0; x < W; x += 9 + r() * 22) tuft(x, hb + 2 + r() * 4, 0.8);
    function patch(cx, cy, rx2, ry2, n) {
      var pg2 = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      pg2.addColorStop(0, col([112, 164, 78], mode, 0.95)); pg2.addColorStop(0.75, col([112, 164, 78], mode, 0.8)); pg2.addColorStop(1, col([112, 164, 78], mode, 0));
      c.save(); c.translate(cx, cy); c.scale(rx2, ry2); c.fillStyle = pg2; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
      for (var k = 0; k < n; k++) {
        var a2 = r() * 6.28, d2 = Math.sqrt(r()) * 0.95;
        tuft(cx + Math.cos(a2) * d2 * rx2, cy + Math.sin(a2) * d2 * ry2, 1 + (cy - y0) / (H - y0) * 1.2);
      }
    }
    patch(W * 0.03, H * 0.80, W * 0.10, H * 0.085, 70);
    patch(W * 0.99, H * 0.76, W * 0.075, H * 0.06, 50);
    patch(W * 0.93, H * 0.93, W * 0.16, H * 0.06, 90);
  }

  // ---- 木 ----
  var TREE = { clumps: [], sprites: [], trunk: [] };
  var CLUMPS = [[-2, -14, 9.5, 0], [8, -12, 9, 0], [-9, -6, 8.5, 0], [15, -4, 8, 0], [3, -3, 10, 0], [-4, 4, 8, 0], [11, 5, 8, 0],
                [-7, -11, 7.5, 1], [4, -15, 7.5, 1], [13, -9, 7, 1], [-11, 0, 7, 1], [1, -7, 8.5, 1], [9, 0, 7.5, 1], [18, 2, 6, 1], [-2, 7, 6.5, 1], [6, 8, 6, 1]];

  function buildClump(R, rs, seed, mode, front) {
    var size = (R * 2 + 24), cv = G.makeCanvas(size * rs, size * rs), c = cv.getContext('2d');
    c.setTransform(rs, 0, 0, rs, size * rs / 2, size * rs / 2);
    var r = G.rng(seed), i;
    // 葉の奥のかげ。葉のつく範囲と同じ形で少し小さくし、ふちは葉でかくれるようにする（ぼかさない）
    c.fillStyle = col([34, 78, 44], mode, 0.92); c.beginPath();
    for (i = 0; i <= 40; i++) {
      var ba = i / 40 * 6.2832, bd = R * (0.82 + 0.16 * Math.sin(ba * 3 + seed)) * 0.74;
      c.lineTo(Math.cos(ba) * bd, Math.sin(ba) * bd);
    }
    c.closePath(); c.fill();
    var leaves = [];
    for (i = 0; i < 340; i++) {
      var a = r() * 6.2832, d = Math.pow(r(), 0.60) * R * (0.82 + 0.16 * Math.sin(a * 3 + seed));
      var lx = Math.cos(a) * d, ly = Math.sin(a) * d;
      var lit = (-lx * 0.55 - ly * 0.83) / R * 0.5 + 0.5 + (r() - 0.5) * 0.5; // 左上から日があたる
      leaves.push([lit, lx, ly, 5 + r() * 5, r() * 3.14]);
    }
    leaves.sort(function (p, q) { return p[0] - q[0]; });
    var dkc = front ? [44, 98, 52] : [36, 82, 46], ltc = front ? [142, 190, 88] : [104, 156, 74];
    for (i = 0; i < leaves.length; i++) {
      var lf = leaves[i], tt = G.clamp01(lf[0]);
      c.fillStyle = col(G.mixRGB(dkc, ltc, tt * tt), mode);
      c.beginPath(); c.ellipse(lf[1], lf[2], lf[3], lf[3] * 0.5, lf[4], 0, 6.2832); c.fill();
    }
    return cv;
  }

  function buildTree(L, rs) {
    var W = L.W, H = L.H, u = W * 0.01 * 0.82;
    TREE.cx = W * 0.082; TREE.cy = H * 0.365; TREE.u = u; TREE.R = 100;
    TREE.sprites = [];
    for (var m = 0; m < 2; m++) {
      var arr = [];
      for (var k = 0; k < 5; k++) arr.push(buildClump(TREE.R, rs, 100 + k * 7, m, k >= 2));
      TREE.sprites.push(arr);
    }
    // 幹と枝（静止）
    var tw = W * 0.32, th = H * 0.56, ty0 = H * 0.17;
    TREE.tx = 0; TREE.ty = ty0; TREE.tw = tw; TREE.th = th;
    TREE.trunk = [];
    for (m = 0; m < 2; m++) {
      var cv = G.makeCanvas(tw * rs, th * rs), c = cv.getContext('2d');
      c.setTransform(rs, 0, 0, rs, 0, -ty0 * rs);
      var bx = TREE.cx + W * 0.012, by = H * 0.716;
      c.lineCap = 'round'; c.lineJoin = 'round';
      var passes = [[1, [78, 58, 44], 0], [0.62, [116, 88, 64], -0.16], [0.22, [156, 124, 92], -0.30]];
      for (var p = 0; p < 3; p++) {
        var ws = passes[p][0], off = passes[p][2];
        c.strokeStyle = col(passes[p][1], m);
        var bw = W * 0.030;
        // 幹
        c.lineWidth = bw * ws; c.beginPath(); c.moveTo(bx + off * bw, by); c.bezierCurveTo(bx - W * 0.004 + off * bw, H * 0.62, bx + W * 0.006 + off * bw, H * 0.54, bx + off * bw, H * 0.46); c.stroke();
        // 根もと
        c.lineWidth = bw * 0.7 * ws; c.beginPath(); c.moveTo(bx - bw * 0.7 + off * bw, by + 3); c.quadraticCurveTo(bx - bw * 0.2 + off * bw, by - H * 0.01, bx + off * bw, by - H * 0.04); c.stroke();
        c.beginPath(); c.moveTo(bx + bw * 0.8 + off * bw, by + 3); c.quadraticCurveTo(bx + bw * 0.25 + off * bw, by - H * 0.01, bx + off * bw, by - H * 0.04); c.stroke();
        // 枝
        var br = [[-0.075, 0.30, 0.6], [0.02, 0.24, 0.7], [0.10, 0.30, 0.6], [0.165, 0.38, 0.42], [-0.04, 0.40, 0.4]];
        for (var b = 0; b < br.length; b++) {
          c.lineWidth = bw * br[b][2] * ws;
          var ex = bx + W * br[b][0], ey = H * br[b][1];
          c.beginPath(); c.moveTo(bx + off * bw * 0.6, H * 0.475);
          c.quadraticCurveTo(bx + (ex - bx) * 0.3 + off * bw * 0.6, H * 0.40, ex, ey); c.stroke();
        }
      }
      TREE.trunk.push(cv);
    }
    TREE.clumps = [];
    var r = G.rng(31);
    for (var i = 0; i < CLUMPS.length; i++) {
      var q = CLUMPS[i];
      TREE.clumps.push({ x: TREE.cx + q[0] * u, y: TREE.cy + q[1] * u, R: q[2] * u, sp: q[3] ? 2 + (i % 3) : (i % 2), ph: r() * 6.28, om: 1.1 + r() * 0.9, rot: r() * 6.28 });
    }
  }

  // ---- あじさい ----
  var HYD = { cv: [], x: 0, y: 0, w: 0, h: 0 };
  function buildHydrangea(L, rs) {
    var W = L.W, H = L.H, w = W * 0.30, h = H * 0.25;
    HYD.w = w; HYD.h = h; HYD.x = W * 0.705; HYD.y = H * 0.705; HYD.px = W * 0.86; HYD.py = H * 0.95;
    HYD.cv = [];
    var heads = [[0.30, 0.52, 0.115, 0], [0.50, 0.36, 0.13, 1], [0.72, 0.44, 0.12, 2], [0.88, 0.62, 0.10, 0],
                 [0.14, 0.72, 0.10, 3], [0.42, 0.68, 0.12, 2], [0.63, 0.70, 0.125, 3], [0.80, 0.86, 0.10, 1]];
    var hues = [[104, 138, 238], [156, 128, 228], [236, 150, 204], [146, 186, 246]];
    for (var m = 0; m < 2; m++) {
      var cv = G.makeCanvas(w * rs, h * rs), c = cv.getContext('2d');
      c.setTransform(rs, 0, 0, rs, 0, 0);
      var r = G.rng(555), i, k;
      // 葉
      for (i = 0; i < 64; i++) {
        var lx = w * (0.06 + r() * 0.88), t = r(), ly = h * (0.34 + 0.62 * t);
        var edge = Math.abs(lx / w - 0.5) * 2; if (ly < h * (0.30 + edge * edge * 0.42)) continue;
        var ls = w * (0.05 + r() * 0.03), an = (r() - 0.5) * 1.6 - 0.3;
        var lit = r() < 0.45;
        c.save(); c.translate(lx, ly); c.rotate(an);
        c.fillStyle = col(lit ? [70, 138, 72] : [40, 98, 58], m);
        c.beginPath(); c.moveTo(-ls, 0); c.quadraticCurveTo(0, -ls * 0.72, ls, 0); c.quadraticCurveTo(0, ls * 0.72, -ls, 0); c.fill();
        c.strokeStyle = col(lit ? [120, 176, 96] : [70, 130, 72], m, 0.8); c.lineWidth = 1; c.beginPath(); c.moveTo(-ls * 0.9, 0); c.lineTo(ls * 0.9, 0); c.stroke();
        c.restore();
      }
      // 花（小さな花びら4枚のあつまり）
      for (i = 0; i < heads.length; i++) {
        var hd = heads[i], hx = hd[0] * w, hy = hd[1] * h, hr = hd[2] * w, hue = hues[hd[3]];
        c.fillStyle = col([hue[0] * 0.62, hue[1] * 0.62, hue[2] * 0.72], m); c.beginPath(); c.arc(hx, hy, hr * 0.93, 0, 6.2832); c.fill();
        var fl = [];
        for (k = 0; k < 74; k++) {
          var a = r() * 6.2832, d = Math.sqrt(r()) * hr * 0.9;
          fl.push([Math.cos(a) * d, Math.sin(a) * d, r()]);
        }
        fl.sort(function (p, q) { return (p[0] * 0.5 + p[1] * 0.8) > (q[0] * 0.5 + q[1] * 0.8) ? -1 : 1; });
        for (k = 0; k < fl.length; k++) {
          var f = fl[k], lit2 = G.clamp01((-f[0] * 0.5 - f[1] * 0.8) / hr * 0.55 + 0.5 + (f[2] - 0.5) * 0.4);
          var cc = G.mixRGB([hue[0] * 0.74, hue[1] * 0.74, hue[2] * 0.84], [hue[0] * 0.5 + 128, hue[1] * 0.5 + 128, hue[2] * 0.4 + 153], lit2);
          c.fillStyle = col(cc, m);
          var ps = hr * 0.105, ro = f[2] * 1.57;
          c.beginPath();
          for (var q = 0; q < 4; q++) { var qa = ro + q * 1.5708; c.moveTo(hx + f[0] + Math.cos(qa) * ps + ps, hy + f[1] + Math.sin(qa) * ps); c.arc(hx + f[0] + Math.cos(qa) * ps, hy + f[1] + Math.sin(qa) * ps, ps, 0, 6.2832); }
          c.fill();
          c.fillStyle = col([250, 246, 220], m, 0.9); c.beginPath(); c.arc(hx + f[0], hy + f[1], ps * 0.32, 0, 6.2832); c.fill();
        }
      }
      HYD.cv.push(cv);
    }
  }

  S.build = function (L, rs) {
    var W = L.W, H = L.H;
    S.rs = rs;
    S.farY = H * 0.48; S.farH = H * 0.24;
    S.nearY = H * 0.635; S.nearH = H - S.nearY;
    S.far = []; S.near = [];
    mixes = {}; treeCv = null;
    for (var m = 0; m < 2; m++) {
      var f = G.makeCanvas(W * rs, S.farH * rs), c = f.getContext('2d');
      c.setTransform(rs, 0, 0, rs, 0, -S.farY * rs); paintFar(c, L, m); S.far.push(f);
      var n = G.makeCanvas(W * rs, S.nearH * rs), d = n.getContext('2d');
      d.setTransform(rs, 0, 0, rs, 0, -S.nearY * rs); paintNear(d, L, m); S.near.push(n);
    }
    buildTree(L, rs); buildHydrangea(L, rs);
  };

  // sa = 雷雨版の濃さ（0=晴れ, 1=雷雨）
  function pair(ctx, arr, x, y, w, h, sa) {
    if (sa < 0.995) ctx.drawImage(arr[0], x, y, w, h);
    if (sa > 0.005) { ctx.globalAlpha = sa >= 0.995 ? 1 : sa; ctx.drawImage(arr[1], x, y, w, h); ctx.globalAlpha = 1; }
  }
  // 移り変わりの途中は、まぜた絵を1枚つくっておいて使い回す（毎フレーム2枚重ねない）
  var mixes = {};
  function mixed(key, arr, sa) {
    if (sa >= 0.995) return arr[1];
    if (sa <= 0.005) return arr[0];
    var m = mixes[key];
    if (!m || m.cv.width !== arr[0].width || m.cv.height !== arr[0].height) {
      m = mixes[key] = { cv: G.makeCanvas(arr[0].width, arr[0].height), sa: -1 }; m.ctx = m.cv.getContext('2d');
    }
    if (Math.abs(m.sa - sa) > 0.012) {
      m.ctx.globalAlpha = 1; m.ctx.clearRect(0, 0, m.cv.width, m.cv.height); m.ctx.drawImage(arr[0], 0, 0);
      m.ctx.globalAlpha = sa; m.ctx.drawImage(arr[1], 0, 0); m.sa = sa;
    }
    return m.cv;
  }
  S.drawFar = function (ctx, L, sa) { ctx.drawImage(mixed('far', S.far, sa), 0, S.farY, L.W, S.farH); };
  S.drawNear = function (ctx, L, sa) { ctx.drawImage(mixed('near', S.near, sa), 0, S.nearY, L.W, S.nearH); };

  // 木は1フレームおきに専用キャンバスへ描き直し、画面へは1枚として貼る（塗りの重なりを減らす）
  var treeCv = null, treeCtx = null, treeTick = 0, treeSa = -1;
  function paintTree(c, time, wind, sa) {
    var rs = S.rs, T = TREE, i;
    c.setTransform(rs, 0, 0, rs, 0, 0);
    c.clearRect(0, 0, T.cw, T.ch);
    pair(c, T.trunk, T.tx, T.ty, T.tw, T.th, sa);
    var gust = wind * (0.6 + 0.4 * G.noise1(time * 0.7));
    var lean = gust * T.u * 2.2;
    var size = T.R * 2 + 24;
    for (i = 0; i < T.clumps.length; i++) {
      var q = T.clumps[i];
      var hf = 0.6 + (T.cy + 9 * T.u - q.y) / (24 * T.u);       // 上の枝ほど大きくゆれる
      var sw = Math.sin(time * q.om * (1 + wind * 1.3) + q.ph);
      var dx = (lean + sw * T.u * (0.25 + 1.5 * gust)) * hf;
      var dy = Math.cos(time * q.om * 1.3 + q.ph) * T.u * (0.12 + 0.5 * gust);
      var sc = q.R / T.R;
      var an = q.rot + sw * (0.015 + 0.07 * gust);
      var cs = Math.cos(an) * sc * rs, sn = Math.sin(an) * sc * rs;
      c.setTransform(cs, sn, -sn, cs, (q.x + dx) * rs, (q.y + dy) * rs);
      if (sa < 0.995) c.drawImage(T.sprites[0][q.sp], -size / 2, -size / 2, size, size);
      if (sa > 0.005) { c.globalAlpha = sa >= 0.995 ? 1 : sa; c.drawImage(T.sprites[1][q.sp], -size / 2, -size / 2, size, size); c.globalAlpha = 1; }
    }
  }
  S.drawTree = function (ctx, L, time, wind, sa) {
    var T = TREE;
    if (!treeCv || treeCv._rs !== S.rs || treeCv._w !== L.W || treeCv._h !== L.H) {
      T.cw = L.W * 0.37; T.ch = L.H * 0.74;
      treeCv = G.makeCanvas(T.cw * S.rs, T.ch * S.rs); treeCtx = treeCv.getContext('2d');
      treeCv._rs = S.rs; treeCv._w = L.W; treeCv._h = L.H; treeTick = 0;
    }
    if ((treeTick++ & 1) === 0 || Math.abs(sa - treeSa) > 0.08) { paintTree(treeCtx, time, wind, sa); treeSa = sa; }
    ctx.drawImage(treeCv, 0, 0, T.cw, T.ch);
  };

  S.drawFlowers = function (ctx, L, time, wind, rain, sa) {
    var rs = S.rs, Hy = HYD;
    var gust = wind * (0.6 + 0.4 * G.noise1(time * 0.7 + 5));
    var an = Math.sin(time * 1.7) * (0.004 + 0.02 * gust) + gust * 0.018 + Math.sin(time * 9.1) * 0.002 * rain;
    var c = Math.cos(an) * rs, s = Math.sin(an) * rs;
    ctx.setTransform(c, s, -s, c, Hy.px * rs, Hy.py * rs);
    ctx.drawImage(mixed('hyd', Hy.cv, sa), Hy.x - Hy.px, Hy.y - Hy.py, Hy.w, Hy.h);
    ctx.setTransform(rs, 0, 0, rs, 0, 0);
  };
})();
