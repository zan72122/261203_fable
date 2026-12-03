// scene.js — 空・遠景・地面の断面 (地層) のキャッシュと、変わった列だけ描きなおす背景合成
(function () {
  'use strict';
  var G = window.G, V = G.view, T = G.T;
  var Sc = G.Scene = {};
  var TOP = 0.5;            // 地層キャッシュは y=-0.5m から始める
  var HOR = -1.0;           // 地平線 (地面の奥の端) の高さ [m]

  function X(i) { return V.cxD + T.colX(i) * V.P; }
  function Y(y) { return V.gyD + y * V.P; }

  Sc.build = function (site) {
    var t0 = performance.now();
    Sc.site = site;
    Sc.bg = G.mkCanvas(V.WD, V.HD); Sc.bx = Sc.bg.getContext('2d');
    Sc.top = Math.round(TOP * V.P);
    buildSky(site);
    buildStrata(site);
    buildBack();
    buildGrass(site);
    buildGrain();
    Sc.cc = {};
    Sc.render(0, T.N - 1);
    Sc.buildMs = performance.now() - t0;
  };

  function pc(p, k) {
    var key = k ? p + '_' + k : p, s = Sc.cc[key];
    if (!s) { s = G.pcss(p, k); Sc.cc[key] = s; }
    return s;
  }

  // ---------------------------------------------------------------- 空と遠景
  function cloud(x, cx, cy, w, h, r) {
    var n = 9 + Math.floor(r() * 6), P = V.P;
    var blobs = [];
    for (var i = 0; i < n; i++) {
      var u = (i / (n - 1)) * 2 - 1;
      var bx = cx + u * w * 0.5 + (r() - 0.5) * w * 0.12;
      var rr = h * (0.45 + 0.55 * Math.cos(u * 1.3)) * (0.7 + r() * 0.5);
      var by = cy - rr * 0.35 + (r() - 0.5) * h * 0.2;
      blobs.push([bx, by, rr]);
    }
    // 影側 (下) → 明るい側 (上) の順に重ねる
    x.fillStyle = 'rgba(200,214,232,0.55)';
    x.beginPath();
    blobs.forEach(function (b) { x.moveTo(b[0] + b[2], b[1] + b[2] * 0.2); x.arc(b[0], b[1] + b[2] * 0.2, b[2], 0, G.TAU); });
    x.fill();
    blobs.forEach(function (b) {
      var g = x.createRadialGradient(b[0] - b[2] * 0.25, b[1] - b[2] * 0.35, b[2] * 0.1, b[0], b[1], b[2]);
      g.addColorStop(0, 'rgba(255,255,255,0.97)');
      g.addColorStop(0.7, 'rgba(250,252,255,0.85)');
      g.addColorStop(1, 'rgba(236,242,250,0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(b[0], b[1], b[2], 0, G.TAU); x.fill();
    });
    // 雲の底は平らに少し灰色
    var g2 = x.createLinearGradient(0, cy, 0, cy + h * 0.5);
    g2.addColorStop(0, 'rgba(190,204,222,0)'); g2.addColorStop(1, 'rgba(190,204,222,0.35)');
    x.fillStyle = g2;
    x.beginPath(); x.ellipse(cx, cy + h * 0.15, w * 0.48, h * 0.35, 0, 0, G.TAU); x.fill();
    return P;
  }
  var x; // 作業用 ctx

  function ridge(nf, y0, amp, freq, col, seed) {
    var W = V.WD, P = V.P;
    x.fillStyle = col;
    x.beginPath(); x.moveTo(0, Y(HOR) + 2);
    for (var px = 0; px <= W + 8; px += 8) {
      var wx = (px - V.cxD) / P;
      var h = y0 + amp * (nf(wx * freq + seed) * 0.75 + nf(wx * freq * 3.1 + seed * 2) * 0.25);
      x.lineTo(px, Y(HOR - h));
    }
    x.lineTo(W, Y(HOR) + 2); x.closePath(); x.fill();
  }
  function treeBlob(cx, cy, rad, col, dark, r) {
    var k = 3 + Math.floor(r() * 3);
    x.fillStyle = dark;
    x.beginPath();
    for (var i = 0; i < k; i++) {
      var a = (i / k) * Math.PI + Math.PI, bx = cx + Math.cos(a) * rad * 0.55, by = cy + Math.sin(a) * rad * 0.35;
      x.moveTo(bx + rad * 0.6, by); x.arc(bx, by, rad * 0.6, 0, G.TAU);
    }
    x.fill();
    x.fillStyle = col;
    x.beginPath();
    for (i = 0; i < k; i++) {
      a = (i / k) * Math.PI + Math.PI;
      bx = cx + Math.cos(a) * rad * 0.5 - rad * 0.1; by = cy + Math.sin(a) * rad * 0.35 - rad * 0.12;
      x.moveTo(bx + rad * 0.45, by); x.arc(bx, by, rad * 0.45, 0, G.TAU);
    }
    x.fill();
  }

  function buildSky(s) {
    var W = V.WD, H = V.HD, P = V.P, c = G.mkCanvas(W, H), r = G.rng(T.seed + 5);
    x = c.getContext('2d');
    var yh = Y(HOR);
    var g = x.createLinearGradient(0, 0, 0, yh);
    g.addColorStop(0, s.sky[0]); g.addColorStop(0.62, s.sky[1]); g.addColorStop(1, s.sky[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, yh + 2);
    // 太陽のにじみ
    var sx = s.sun[0] * W, sy = s.sun[1] * H;
    var rg = x.createRadialGradient(sx, sy, 0, sx, sy, P * 7);
    rg.addColorStop(0, 'rgba(255,254,240,1)'); rg.addColorStop(0.07, 'rgba(255,252,232,0.95)');
    rg.addColorStop(0.13, 'rgba(255,246,214,0.4)'); rg.addColorStop(1, 'rgba(255,240,205,0)');
    x.fillStyle = rg; x.fillRect(0, 0, W, yh);
    // 雲
    var nc = 4 + Math.floor(r() * 2);
    for (var i = 0; i < nc; i++) {
      var cx = (i + 0.3 + r() * 0.5) / nc * W, cy = (0.08 + r() * 0.2) * H;
      if (Math.abs(cx - sx) < P * 2 && Math.abs(cy - sy) < P * 2) cx += P * 4;
      cloud(x, cx, cy, P * (2.2 + r() * 2.2), P * (0.7 + r() * 0.5), r);
    }
    var nf = G.noise1(T.seed + 77), haze = s.haze;
    function hz(c0, k) { return G.css(G.mix(c0, haze, k)); }
    if (s.id === 'meadow') {
      ridge(nf, 0.9, 1.6, 0.12, hz([110, 150, 150], 0.62), 3);
      ridge(nf, 0.35, 0.9, 0.2, hz([92, 146, 78], 0.35), 17);
      // 木の列と小さな家
      for (i = 0; i < 26; i++) {
        var tx = (r() - 0.5) * 2 * V.halfW, wx = tx;
        var hh = 0.35 + 0.9 * (nf(wx * 0.2 + 17) * 0.75 + nf(wx * 0.62 + 34) * 0.25);
        var ty = HOR - hh + 0.08, rad = (0.22 + r() * 0.28) * P;
        treeBlob(V.cxD + tx * P, Y(ty), rad, hz([58, 112, 50], 0.25), hz([40, 84, 40], 0.3), r);
      }
      for (i = 0; i < 3; i++) {
        var hx = (-7 + i * 6.3 + r() * 2), hy = HOR - (0.35 + 0.9 * (nf(hx * 0.2 + 17) * 0.75 + nf(hx * 0.62 + 34) * 0.25)) + 0.05;
        var hw = 0.42 * P, hX = V.cxD + hx * P, hY = Y(hy);
        x.fillStyle = hz([238, 232, 220], 0.25); x.fillRect(hX - hw / 2, hY - hw * 0.55, hw, hw * 0.55);
        x.fillStyle = hz(i === 1 ? [70, 96, 150] : [176, 70, 58], 0.25);
        x.beginPath(); x.moveTo(hX - hw * 0.62, hY - hw * 0.5); x.lineTo(hX, hY - hw * 0.95); x.lineTo(hX + hw * 0.62, hY - hw * 0.5); x.fill();
        x.fillStyle = hz([90, 110, 130], 0.3); x.fillRect(hX - hw * 0.25, hY - hw * 0.38, hw * 0.16, hw * 0.16);
      }
    } else if (s.id === 'sand') {
      // 海: 水平線から手前の浜まで
      var sy0 = Y(HOR - 1.25);
      var sg = x.createLinearGradient(0, sy0, 0, yh);
      sg.addColorStop(0, '#2f78b8'); sg.addColorStop(0.5, '#3e95c4'); sg.addColorStop(1, '#6cc3cf');
      x.fillStyle = sg; x.fillRect(0, sy0, W, yh - sy0 + 2);
      // 島
      x.fillStyle = hz([84, 118, 108], 0.55);
      x.beginPath(); x.moveTo(V.cxD - 7.6 * P, sy0);
      x.quadraticCurveTo(V.cxD - 6.2 * P, sy0 - 0.9 * P, V.cxD - 4.4 * P, sy0); x.fill();
      x.beginPath(); x.moveTo(V.cxD + 5.2 * P, sy0);
      x.quadraticCurveTo(V.cxD + 5.8 * P, sy0 - 0.4 * P, V.cxD + 6.6 * P, sy0); x.fill();
      // 太陽のきらめき
      x.fillStyle = 'rgba(255,255,240,0.55)';
      for (i = 0; i < 160; i++) {
        var gy = sy0 + Math.pow(r(), 1.4) * (yh - sy0), spread = (0.6 + (gy - sy0) / (yh - sy0) * 2.5) * P;
        var gx = sx + (r() - 0.5) * 2 * spread;
        x.fillRect(gx, gy, (0.05 + r() * 0.2) * P, Math.max(1, P * 0.018));
      }
      // 小さなヨット
      var bx = V.cxD + 2.4 * P, by = sy0 + 0.18 * P;
      x.fillStyle = 'rgba(255,255,255,0.92)';
      x.beginPath(); x.moveTo(bx, by - 0.05 * P); x.lineTo(bx, by - 0.62 * P); x.lineTo(bx + 0.34 * P, by - 0.08 * P); x.fill();
      x.fillStyle = 'rgba(60,70,90,0.8)'; x.fillRect(bx - 0.2 * P, by - 0.05 * P, 0.48 * P, 0.07 * P);
      // 波打ちぎわ
      for (i = 0; i < 3; i++) {
        x.strokeStyle = 'rgba(255,255,255,' + (0.75 - i * 0.2) + ')';
        x.lineWidth = Math.max(1, P * (0.035 - i * 0.008));
        x.beginPath();
        var fy = yh - (0.04 + i * 0.12) * P;
        for (var px = 0; px <= W; px += 10) {
          var yy = fy + Math.sin(px / P * (1.3 + i * 0.4) + i * 2) * P * 0.03;
          if (px === 0) x.moveTo(px, yy); else x.lineTo(px, yy);
        }
        x.stroke();
      }
    } else {
      ridge(nf, 1.0, 1.8, 0.1, hz([120, 116, 160], 0.55), 5);
      ridge(nf, 0.35, 0.9, 0.2, hz([150, 120, 70], 0.3), 21);
      var autumn = [[214, 104, 40], [196, 62, 38], [232, 170, 52], [150, 112, 48], [206, 130, 44]];
      for (i = 0; i < 34; i++) {
        tx = (r() - 0.5) * 2 * V.halfW;
        hh = 0.35 + 0.9 * (nf(tx * 0.2 + 21) * 0.75 + nf(tx * 0.62 + 42) * 0.25);
        rad = (0.2 + r() * 0.3) * P;
        var ac = autumn[Math.floor(r() * autumn.length)];
        treeBlob(V.cxD + tx * P, Y(HOR - hh + 0.08), rad, hz(ac, 0.2), hz(G.shade(ac, 0.7), 0.25), r);
      }
    }
    buildPlane(s, r);
    Sc.sky = c;
  }

  // 地面の奥行き (地平線〜手前の切り口) の帯
  function buildPlane(s, r) {
    var W = V.WD, P = V.P, y0 = Y(HOR), y1 = Y(0) + 2, haze = s.haze, i;
    var g = x.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, G.css(G.mix(s.plane[1], haze, 0.4)));
    g.addColorStop(1, G.css(s.plane[0]));
    x.fillStyle = g; x.fillRect(0, y0, W, y1 - y0 + V.P * 0.3);
    // 遠くほど小さい模様
    var n = Math.round(W / P * 140);
    for (i = 0; i < n; i++) {
      var t = Math.pow(r(), 0.7), yy = y0 + t * (y1 - y0), sz = (0.015 + t * 0.05) * P;
      var xx = r() * W, k = 0.82 + r() * 0.32;
      var base = r() < 0.5 ? s.plane[0] : s.plane[1];
      var col = G.mix(G.shade(base, k), haze, (1 - t) * 0.35);
      x.fillStyle = G.css(col);
      if (s.id === 'sand') { x.fillRect(xx, yy, sz * 2.4, Math.max(1, sz * 0.4)); }
      else {
        x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + sz * 0.3, yy - sz * 1.6); x.lineTo(xx + sz * 0.6, yy); x.fill();
      }
    }
    // 花・落ち葉・貝がら
    var fl = s.flowers;
    for (i = 0; i < W / P * 5; i++) {
      t = 0.25 + r() * 0.75; yy = y0 + t * (y1 - y0); xx = r() * W;
      if (Math.abs((xx - V.cxD) / P) < 3.9) continue;
      x.fillStyle = fl[Math.floor(r() * fl.length)];
      x.beginPath(); x.arc(xx, yy, (0.012 + t * 0.03) * P, 0, G.TAU); x.fill();
    }
    // 機械のまわりは地面がむき出し、キャタピラの跡
    var bare = s.bare;
    x.save(); x.translate(V.cxD, Y(-0.4)); x.scale(1, 0.62 / 4.3);
    var bg2 = x.createRadialGradient(0, 0, 0, 0, 0, 4.3 * P);
    bg2.addColorStop(0, G.css(bare, 0.95)); bg2.addColorStop(0.6, G.css(bare, 0.8)); bg2.addColorStop(1, G.css(bare, 0));
    x.fillStyle = bg2; x.beginPath(); x.arc(0, 0, 4.3 * P, 0, G.TAU); x.fill();
    x.restore();
    for (i = 0; i < 700; i++) {
      var u = (r() - 0.5) * 2, w = Math.pow(Math.abs(u), 2);
      t = r(); yy = Y(-0.4) + (r() - 0.5) * 2 * 0.55 * P * Math.sqrt(1 - Math.min(1, u * u));
      xx = V.cxD + u * 3.6 * P;
      x.fillStyle = G.css(G.shade(bare, r() < 0.5 ? 0.82 : 1.15), 0.5 * (1 - w));
      x.beginPath(); x.ellipse(xx, yy, (0.02 + r() * 0.05) * P, (0.008 + r() * 0.015) * P, 0, 0, G.TAU); x.fill();
    }
    for (var tr = 0; tr < 2; tr++) {
      var ty = y0 + (tr ? 0.78 : 0.46) * (y1 - y0), th = (tr ? 0.1 : 0.07) * P;
      for (var gx = -3.6; gx < 3.6; gx += 0.19) {
        var a = 0.25 * (1 - Math.pow(Math.abs(gx) / 3.6, 2));
        x.fillStyle = 'rgba(40,26,14,' + a.toFixed(3) + ')';
        x.fillRect(V.cxD + gx * P, ty, 0.1 * P, th);
      }
    }
    // 掘る場所の目印のくい (ピンクのテープ)
    [2.85, 8.55].forEach(function (sx2, k) {
      var px = V.cxD + sx2 * P, pb = Y(-0.42), pt = Y(-1.32);
      x.fillStyle = 'rgba(0,0,0,0.18)';
      x.beginPath(); x.ellipse(px + 0.06 * P, pb, 0.09 * P, 0.025 * P, 0, 0, G.TAU); x.fill();
      var sg2 = x.createLinearGradient(px - 0.04 * P, 0, px + 0.04 * P, 0);
      sg2.addColorStop(0, '#d9b98a'); sg2.addColorStop(0.5, '#c4a070'); sg2.addColorStop(1, '#8e6c44');
      x.fillStyle = sg2;
      x.beginPath(); x.moveTo(px - 0.04 * P, pb); x.lineTo(px - 0.04 * P, pt + 0.05 * P); x.lineTo(px, pt);
      x.lineTo(px + 0.04 * P, pt + 0.05 * P); x.lineTo(px + 0.04 * P, pb); x.fill();
      x.fillStyle = '#ff5fa2';
      x.fillRect(px - 0.045 * P, pt + 0.12 * P, 0.09 * P, 0.06 * P);
      x.beginPath(); x.moveTo(px + 0.04 * P, pt + 0.13 * P);
      x.quadraticCurveTo(px + 0.2 * P, pt + 0.2 * P, px + (k ? 0.26 : 0.3) * P, pt + 0.34 * P);
      x.lineTo(px + 0.2 * P, pt + 0.34 * P); x.quadraticCurveTo(px + 0.14 * P, pt + 0.24 * P, px + 0.04 * P, pt + 0.19 * P); x.fill();
    });
  }

  // ---------------------------------------------------------------- 地層 (断面)
  function buildStrata(s) {
    var W = V.WD, P = V.P, top = Sc.top, H = V.HD - V.gyD + top;
    var c = G.mkCanvas(W, H), ctx = c.getContext('2d');
    var img = ctx.createImageData(W, H), d = img.data;
    var n2 = G.noise2(T.seed + 31), L = s.layers, nL = L.length;
    var col = new Int32Array(W), wxs = new Float32Array(W), px, py;
    for (px = 0; px < W; px++) { var wx = (px - V.cxD) / P; wxs[px] = wx; col[px] = G.clamp(T.colOf(wx), 0, T.N - 1); }
    var r = G.rng(T.seed + 99), B = T.bound;
    var wet = T.wt;
    for (py = 0; py < H; py++) {
      var dep = (py - top) / P, o = py * W * 4;
      for (px = 0; px < W; px++, o += 4) {
        var i = col[px], k = 0;
        while (k < nL && dep >= B[k][i]) k++;
        var cc = k < nL ? L[k].c : s.rock, vv = k < nL ? L[k].var : 16;
        var n = n2(wxs[px] * 1.2, dep * 2.6) + 0.45 * n2(wxs[px] * 5.3 + 40, dep * 10.5);
        var f;
        if (k < nL) {
          f = 1 + (n - 0.72) * vv / 40 + Math.sin(dep * 55 + n * 5) * 0.018 + (r() - 0.5) * vv / 70;
          f *= 1 - Math.max(0, dep) * 0.03;
          if (wet && dep > wet) f *= 0.86;
        } else {
          var q = Math.floor(n2(wxs[px] * 2.2 + 7, dep * 2.2) * 5) / 5;
          f = 0.82 + q * 0.3 + (r() - 0.5) * 0.08;
        }
        d[o] = cc[0] * f; d[o + 1] = cc[1] * f; d[o + 2] = cc[2] * f; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    function YY(dep) { return top + dep * P; }
    // 地層の境目にうすい影
    for (var k2 = 0; k2 < nL; k2++) {
      ctx.strokeStyle = 'rgba(30,18,8,0.16)'; ctx.lineWidth = Math.max(1, P * 0.02);
      ctx.beginPath();
      for (i = 0; i < T.N; i += 2) { var xx = V.cxD + T.colX(i) * P, yy = YY(B[k2][i]); if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
      ctx.stroke();
    }
    // 根っこ (表土)
    L.forEach(function (ly, k) {
      if (!ly.roots) return;
      var nr = Math.round(W / P * 3 * ly.roots);
      for (var j = 0; j < nr; j++) {
        var sx = r() * W, len = (0.12 + r() * 0.4) * P, yy0 = YY(0.01);
        ctx.strokeStyle = r() < 0.5 ? 'rgba(40,26,14,0.5)' : 'rgba(176,140,96,0.4)';
        ctx.lineWidth = Math.max(1, P * (0.006 + r() * 0.01));
        ctx.beginPath(); ctx.moveTo(sx, yy0);
        var cx2 = sx, cy2 = yy0;
        for (var sgm = 0; sgm < 4; sgm++) { cx2 += (r() - 0.5) * len * 0.5; cy2 += len / 4; ctx.lineTo(cx2, cy2); }
        ctx.stroke();
      }
    });
    // 石ころ
    function pebble(cx3, cy3, rx, ry, rot, base) {
      ctx.save(); ctx.translate(cx3, cy3); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(20,12,6,0.28)';
      ctx.beginPath(); ctx.ellipse(rx * 0.12, ry * 0.2, rx * 1.08, ry * 1.1, 0, 0, G.TAU); ctx.fill();
      var gg = ctx.createRadialGradient(-rx * 0.35, -ry * 0.45, rx * 0.1, 0, 0, rx * 1.1);
      gg.addColorStop(0, G.css(G.shade(base, 1.35))); gg.addColorStop(0.55, G.css(base)); gg.addColorStop(1, G.css(G.shade(base, 0.62)));
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, G.TAU); ctx.fill();
      ctx.restore();
    }
    var pebCols = [[150, 144, 134], [120, 112, 100], [176, 166, 150], [110, 104, 104], [168, 150, 128]];
    L.forEach(function (ly, k) {
      var area = 0;
      var cnt = Math.round(ly.peb * (W / P) * (k === 0 ? ly.d : (ly.d - L[k - 1].d)));
      for (var j = 0; j < cnt; j++) {
        var px2 = r() * W, ii = col[Math.floor(px2)];
        var top2 = k === 0 ? 0.04 : B[k - 1][ii], bot = B[k][ii];
        var dd = top2 + r() * (bot - top2);
        var big = k === nL - 1 ? 0.03 + r() * 0.1 : 0.02 + r() * 0.06;
        var bc = pebCols[Math.floor(r() * pebCols.length)];
        if (s.id === 'clay') bc = G.mix(bc, [190, 150, 130], 0.3);
        if (s.id === 'sand' && r() < 0.4) bc = [236, 228, 210];
        pebble(px2, YY(dd), big * P, big * P * (0.55 + r() * 0.35), (r() - 0.5) * 1.2, bc);
        area++;
      }
    });
    // 岩のひび
    ctx.strokeStyle = 'rgba(30,28,30,0.45)'; ctx.lineWidth = Math.max(1, P * 0.012);
    for (var j2 = 0; j2 < W / P * 1.2; j2++) {
      var sx2 = r() * W, ii2 = col[Math.floor(sx2)], sy2 = YY(B[nL - 1][ii2] + 0.1 + r() * 1.2);
      ctx.beginPath(); ctx.moveTo(sx2, sy2);
      for (var m = 0; m < 4; m++) { sx2 += (r() - 0.5) * 0.5 * P; sy2 += r() * 0.3 * P; ctx.lineTo(sx2, sy2); }
      ctx.stroke();
    }
    Sc.strata = c;
  }

  // 穴の奥の壁: 同じ地層を暗くし、バケットの爪あと (円弧) をつける
  function buildBack() {
    var src = Sc.strata, W = src.width, H = src.height, P = V.P, top = Sc.top;
    var c = G.mkCanvas(W, H), ctx = c.getContext('2d'), r = G.rng(T.seed + 404);
    ctx.drawImage(src, 0, 0);
    ctx.fillStyle = 'rgba(26,16,8,0.4)'; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < W / P * 3; i++) {
      var cx = r() * W, cy = top + (r() * 4 - 0.5) * P, rad = (1.2 + r() * 1.2) * P, a0 = 0.15 + r() * 0.6;
      for (var t = 0; t < 4; t++) {
        ctx.strokeStyle = t % 2 ? 'rgba(255,236,210,0.06)' : 'rgba(0,0,0,0.14)';
        ctx.lineWidth = Math.max(1, P * 0.018);
        ctx.beginPath(); ctx.arc(cx + t * 0.06 * P, cy, rad, a0, a0 + 0.5 + r() * 0.4); ctx.stroke();
      }
    }
    var g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(0.05, 'rgba(0,0,0,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, H - top);
    Sc.back = c;
  }

  // 手つかずの地面のふちの草
  function buildGrass(s) {
    var P = V.P, W = V.WD, up = Math.round(0.42 * P), H = up + Math.round(0.08 * P);
    var c = G.mkCanvas(W, H), ctx = c.getContext('2d'), r = G.rng(T.seed + 12);
    Sc.grassUp = up;
    var dens = s.id === 'meadow' ? 34 : (s.id === 'clay' ? 24 : 0);
    var n = Math.round(W / P * dens), i;
    for (i = 0; i < n; i++) {
      var bx = r() * W, h = (0.06 + r() * 0.2) * P, lean = (r() - 0.5) * h * 0.7, w = (0.012 + r() * 0.018) * P;
      ctx.fillStyle = s.grass[Math.floor(r() * s.grass.length)];
      ctx.beginPath(); ctx.moveTo(bx - w, up + 2);
      ctx.quadraticCurveTo(bx + lean * 0.3, up - h * 0.6, bx + lean, up - h);
      ctx.quadraticCurveTo(bx + lean * 0.3 + w * 0.3, up - h * 0.5, bx + w, up + 2); ctx.fill();
    }
    if (s.id === 'sand') {
      for (i = 0; i < W / P * 0.5; i++) {
        var tx = r() * W;
        for (var k = 0; k < 9; k++) {
          var hh = (0.12 + r() * 0.3) * P, ln = (r() - 0.5) * hh * 1.1;
          ctx.strokeStyle = s.grass[Math.floor(r() * 3)]; ctx.lineWidth = Math.max(1, P * 0.014);
          ctx.beginPath(); ctx.moveTo(tx + (r() - 0.5) * 0.1 * P, up + 1);
          ctx.quadraticCurveTo(tx + ln * 0.2, up - hh * 0.6, tx + ln, up - hh); ctx.stroke();
        }
      }
    }
    // 花
    for (i = 0; i < W / P * (s.id === 'meadow' ? 2.2 : 0.8); i++) {
      bx = r() * W; h = (0.1 + r() * 0.16) * P;
      ctx.strokeStyle = s.grass[0]; ctx.lineWidth = Math.max(1, P * 0.01);
      ctx.beginPath(); ctx.moveTo(bx, up); ctx.lineTo(bx + (r() - 0.5) * 0.04 * P, up - h); ctx.stroke();
      var fc = s.flowers[Math.floor(r() * s.flowers.length)], fr = (0.025 + r() * 0.02) * P;
      ctx.fillStyle = fc;
      for (k = 0; k < 5; k++) { var a = k / 5 * G.TAU; ctx.beginPath(); ctx.arc(bx + Math.cos(a) * fr, up - h + Math.sin(a) * fr, fr * 0.7, 0, G.TAU); ctx.fill(); }
      ctx.fillStyle = '#f7c531'; ctx.beginPath(); ctx.arc(bx, up - h, fr * 0.55, 0, G.TAU); ctx.fill();
    }
    Sc.grass = c;
  }

  // ほぐれた土のつぶつぶ模様 (タイル)
  function buildGrain() {
    var sz = Math.max(48, Math.round(V.P * 0.9)), c = G.mkCanvas(sz, sz), ctx = c.getContext('2d'), r = G.rng(T.seed + 3);
    for (var i = 0; i < sz * sz / 70; i++) {
      var x0 = r() * sz, y0 = r() * sz, rr = (0.012 + r() * 0.035) * V.P;
      for (var ox = -sz; ox <= sz; ox += sz) for (var oy = -sz; oy <= sz; oy += sz) {
        var px = x0 + ox, py = y0 + oy;
        if (px < -rr || px > sz + rr || py < -rr || py > sz + rr) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.beginPath(); ctx.ellipse(px, py + rr * 0.35, rr, rr * 0.75, 0, 0, G.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,215,0.13)';
        ctx.beginPath(); ctx.ellipse(px - rr * 0.15, py - rr * 0.15, rr * 0.8, rr * 0.55, 0, 0, G.TAU); ctx.fill();
      }
    }
    for (i = 0; i < sz * sz / 6; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,245,230,0.1)';
      ctx.fillRect(r() * sz, r() * sz, 1.5, 1.5);
    }
    Sc.grain = Sc.bx.createPattern(c, 'repeat');
  }

  // ---------------------------------------------------------------- 変わった列だけ描きなおす
  Sc.render = function (i0, i1) {
    var x2 = Sc.bx, P = V.P, base = T.base, base0 = T.base0, loose = T.loose, N = T.N;
    var xa = Math.max(0, Math.floor(V.cxD + (T.X0 + i0 * T.DX) * P)), xb = Math.min(V.WD, Math.ceil(V.cxD + (T.X0 + (i1 + 1) * T.DX) * P));
    if (xb <= xa) return;
    var w = xb - xa, H = V.HD, j0 = Math.max(0, i0 - 2), j1 = Math.min(N - 1, i1 + 2), i, k;
    var top = Sc.top, oy = V.gyD - top;
    x2.save();
    x2.beginPath(); x2.rect(xa, 0, w, H); x2.clip();
    x2.drawImage(Sc.sky, xa, 0, w, H, xa, 0, w, H);
    // 1) 穴の奥の壁
    var dug = false, hasLoose = false;
    for (i = j0; i <= j1; i++) {
      if (base[i] - loose[i] > base0[i] + 0.004) dug = true;
      if (loose[i] > 0.001) hasLoose = true;
    }
    if (dug) {
      x2.save(); x2.beginPath();
      for (i = j0; i <= j1; i++) x2.lineTo(X(i), Y(base0[i]) - 1);
      for (i = j1; i >= j0; i--) x2.lineTo(X(i), Y(Math.max(base0[i], base[i] - loose[i])) + 3);
      x2.closePath(); x2.clip();
      x2.drawImage(Sc.back, xa, 0, w, Sc.back.height, xa, oy, w, Sc.back.height);
      x2.restore();
    }
    // 2) ほぐれた土 (積んだ順の色の層)
    var cw = T.DX * P;
    if (hasLoose) {
      x2.save(); x2.beginPath();
      for (i = j0; i <= j1; i++) x2.lineTo(X(i), Y(base[i] - loose[i]));
      for (i = j1; i >= j0; i--) x2.lineTo(X(i), Y(base[i]) + 3);
      x2.closePath(); x2.clip();
      for (i = j0; i <= j1; i++) {
        if (loose[i] <= 0.0005) continue;
        var tt = T.stT[i], cc = T.stC[i], yb = base[i], xl = X(i) - cw * 0.5 - 1, last = tt.length - 1;
        var ext = 0;
        if (i > 0) ext = Math.max(ext, (base[i] - loose[i]) - (base[i - 1] - loose[i - 1]));
        if (i < N - 1) ext = Math.max(ext, (base[i] - loose[i]) - (base[i + 1] - loose[i + 1]));
        for (k = 0; k <= last; k++) {
          var yt = yb - tt[k];
          var dt0 = k === last ? yt - ext - 0.05 : yt, db0 = k === 0 ? yb + 0.06 : yb;
          x2.fillStyle = pc(cc[k]);
          x2.fillRect(xl, Y(dt0), cw + 2, Y(db0) - Y(dt0) + 1);
          yb = yt;
        }
      }
      x2.fillStyle = Sc.grain; x2.fillRect(xa, 0, w, H);
      x2.restore();
    }
    // 3) 地山の断面
    x2.save(); x2.beginPath();
    for (i = j0; i <= j1; i++) x2.lineTo(X(i), Y(base[i]));
    x2.lineTo(X(j1), H); x2.lineTo(X(j0), H); x2.closePath(); x2.clip();
    x2.drawImage(Sc.strata, xa, 0, w, Sc.strata.height, xa, oy, w, Sc.strata.height);
    x2.restore();
    // 4) 手つかずの地面の草
    var gu = Sc.grassUp, run = -1;
    for (i = j0; i <= j1 + 1; i++) {
      var ok = i <= j1 && Math.abs(base[i] - base0[i]) < 0.012 && loose[i] < 0.008;
      if (ok && run < 0) run = i;
      if (!ok && run >= 0) {
        var ga = Math.max(xa, Math.floor(X(run) - cw * 0.5)), gb = Math.min(xb, Math.ceil(X(i - 1) + cw * 0.5));
        if (gb > ga) x2.drawImage(Sc.grass, ga, 0, gb - ga, Sc.grass.height, ga, V.gyD - gu, gb - ga, Sc.grass.height);
        run = -1;
      }
    }
    // 5) 地表のふち: 削った面は濃い線、ほぐれた土はでこぼこの土くれ
    x2.lineWidth = Math.max(1, P * 0.016);
    x2.strokeStyle = 'rgba(30,18,8,0.35)';
    x2.beginPath();
    var pen = false;
    for (i = j0; i <= j1; i++) {
      var cut = base[i] > base0[i] + 0.012 && loose[i] < 0.01;
      if (cut) { if (!pen) x2.moveTo(X(i), Y(base[i])); else x2.lineTo(X(i), Y(base[i])); pen = true; } else pen = false;
    }
    x2.stroke();
    for (i = j0; i <= j1; i++) {
      if (loose[i] < 0.015) continue;
      var st = T.stC[i], top2 = st[st.length - 1], s0 = base[i] - loose[i];
      var h1 = G.hash(i * 3 + 1), h2 = G.hash(i * 7 + 5);
      var rr = (0.02 + 0.035 * h2) * P, cx = X(i) + (h1 - 0.5) * cw, cy = Y(s0) + rr * 0.25;
      x2.fillStyle = pc(top2, 0.7);
      x2.beginPath(); x2.ellipse(cx, cy + rr * 0.3, rr, rr * 0.7, 0, 0, G.TAU); x2.fill();
      x2.fillStyle = pc(top2, 1.12);
      x2.beginPath(); x2.ellipse(cx - rr * 0.1, cy - rr * 0.05, rr * 0.85, rr * 0.6, 0, 0, G.TAU); x2.fill();
    }
    // 6) 埋まっている宝物
    if (G.Items) G.Items.drawBuried(x2, xa, xb);
    x2.restore();
  };

  // 水たまり (毎フレーム描く: ゆらぐ)
  Sc.drawWater = function (ctx, t) {
    if (T.wl > 98) return;
    var wl = T.wl, P = V.P, base = T.base, loose = T.loose, N = T.N, i, run = -1;
    for (i = 0; i <= N; i++) {
      var wet = i < N && base[i] - loose[i] > wl + 0.002;
      if (wet && run < 0) run = i;
      if (!wet && run >= 0) {
        var a = run, b = i - 1;
        ctx.beginPath();
        ctx.moveTo(X(a) - T.DX * P * 0.5, Y(wl));
        for (var j = a; j <= b; j++) ctx.lineTo(X(j), Y(base[j] - loose[j]));
        ctx.lineTo(X(b) + T.DX * P * 0.5, Y(wl)); ctx.closePath();
        var g = ctx.createLinearGradient(0, Y(wl), 0, Y(wl + 1.5));
        g.addColorStop(0, 'rgba(92,170,182,0.72)'); g.addColorStop(1, 'rgba(36,96,110,0.85)');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(230,250,255,0.85)'; ctx.lineWidth = Math.max(1.5, P * 0.025);
        ctx.beginPath(); ctx.moveTo(X(a) - T.DX * P * 0.5, Y(wl)); ctx.lineTo(X(b) + T.DX * P * 0.5, Y(wl)); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        var x0 = X(a), x1 = X(b);
        for (var k = 0; k < 6; k++) {
          var u = ((k * 0.37 + t * 0.05 * (k % 2 ? 1 : -1)) % 1 + 1) % 1;
          ctx.fillRect(x0 + u * (x1 - x0), Y(wl) + P * (0.05 + (k % 3) * 0.06), P * 0.22, Math.max(1, P * 0.014));
        }
        run = -1;
      }
    }
  };
  Sc.HOR = HOR;
})();
