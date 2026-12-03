/* 雲海 — 空と光
   太陽の高さ e（度）から、空の色・地面や雲に当たる光の色を決める。
   空は小さな画像に1画素ずつ計算して、なめらかに拡大する。 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, V = UK.view, Wd = UK.world, H = U.hex;
  var S = UK.sky = {};

  /* ---------- 色の表（太陽の高さ → 色） ---------- */
  var K_ZEN = [[-10, H('#04060f')], [-7, H('#0a1230')], [-4.5, H('#1a2c5c')], [-2, H('#2e4a85')], [0.5, H('#3d63a3')], [4, H('#4c7cbc')], [9, H('#5a8cc8')]];
  var K_HIGH = [[-10, H('#060a1a')], [-7, H('#121d44')], [-4.5, H('#2c3f74')], [-2, H('#4d6299')], [0.5, H('#6a83b6')], [4, H('#86a2cc')], [9, H('#97b4d8')]];
  var K_ANTI = [[-10, H('#0a0e1e')], [-7, H('#1d2447')], [-4.5, H('#4a4c78')], [-2, H('#7c7598')], [0.5, H('#a59ab0')], [4, H('#bfc1cf')], [9, H('#c9d3e0')]];
  var K_SUNH = [[-10, H('#1c1626')], [-7, H('#5a2e3a')], [-4.5, H('#c0583c')], [-2, H('#f08a48')], [0, H('#ffab5e')], [2, H('#ffc883')], [5, H('#ffe2b8')], [9, H('#f4ead8')]];
  var K_GLOW = [[-10, 0.05], [-7, 0.35], [-4.5, 0.75], [-2, 1.0], [0, 1.0], [3, 0.75], [8, 0.45]];
  var K_GLOWC = [[-10, H('#5a2418')], [-6, H('#d8562a')], [-3, H('#ff8a3c')], [0, H('#ffb259')], [3, H('#ffd48a')], [8, H('#ffeccc')]];
  /* 地面に当たる空の光 */
  var K_AMB = [[-10, [0.035, 0.04, 0.07]], [-7, [0.075, 0.085, 0.15]], [-4.5, [0.18, 0.19, 0.29]], [-2, [0.33, 0.32, 0.41]], [0, [0.48, 0.45, 0.52]], [3, [0.64, 0.62, 0.65]], [8, [0.78, 0.78, 0.8]]];
  /* 太陽の色 */
  var K_SUN = [[-3, [1.0, 0.36, 0.3]], [-1, [1.0, 0.46, 0.3]], [0.5, [1.0, 0.6, 0.28]], [2, [1.0, 0.72, 0.38]], [4.5, [1.0, 0.82, 0.6]], [9, [1.0, 0.9, 0.76]]];
  /* 雲の上面に当たる空の光（上から） */
  var K_CAMB = [[-10, [0.03, 0.035, 0.065]], [-7, [0.08, 0.09, 0.16]], [-4.5, [0.2, 0.2, 0.32]], [-2, [0.38, 0.34, 0.46]], [0, [0.52, 0.45, 0.55]], [2.5, [0.62, 0.57, 0.64]], [6, [0.72, 0.72, 0.78]], [10, [0.76, 0.78, 0.84]]];
  /* 雲に当たる、日の出の方の空の光（ピンク） */
  var K_CGLOW = [[-10, [0.01, 0.005, 0.01]], [-7, [0.08, 0.035, 0.05]], [-4.5, [0.3, 0.14, 0.16]], [-2, [0.55, 0.27, 0.3]], [0, [0.6, 0.32, 0.32]], [2.5, [0.45, 0.3, 0.26]], [6, [0.25, 0.2, 0.17]]];

  /* 光の状態（毎フレーム更新） */
  var L = S.L = {
    e: -9, az: 0, sunDir: [0, 0, 1], sunCol: [1, 1, 1], kAll: 0, kHigh: 0, kCloud: 0,
    amb: [0, 0, 0], camb: [0, 0, 0], cglow: [0, 0, 0], stars: 1, haze: [], hazeCols: null
  };
  S.SUN_AZ0 = 17 * U.DEG;

  /* 空の色（view: 見上げ角 a(rad)、太陽との方位差 da(rad)） */
  var zen, high, anti, sunh, glowK, glowC;
  function skyCol(a, da, out) {
    var w = Math.exp(-(da * da) / (1.05 * 1.05));
    var h0 = anti[0] + (sunh[0] - anti[0]) * w, h1 = anti[1] + (sunh[1] - anti[1]) * w, h2 = anti[2] + (sunh[2] - anti[2]) * w;
    var r, gg, b;
    if (a < 0) a = 0;
    if (a < 0.52) {
      var t = Math.pow(a / 0.52, 0.62);
      r = h0 + (high[0] - h0) * t; gg = h1 + (high[1] - h1) * t; b = h2 + (high[2] - h2) * t;
    } else {
      var t2 = Math.min(1, (a - 0.52) / 1.05);
      r = high[0] + (zen[0] - high[0]) * t2; gg = high[1] + (zen[1] - high[1]) * t2; b = high[2] + (zen[2] - high[2]) * t2;
    }
    /* 東の地平線の明るい帯 */
    var gl = glowK * Math.exp(-a / 0.085) * Math.exp(-(da * da) / (0.5 * 0.5));
    r += glowC[0] * gl * 0.55; gg += glowC[1] * gl * 0.55; b += glowC[2] * gl * 0.55;
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  }
  S.skyCol = skyCol;

  /* ---------- 光の更新 ---------- */
  S.update = function (e) {
    L.e = e;
    zen = U.keyed(K_ZEN, e); high = U.keyed(K_HIGH, e); anti = U.keyed(K_ANTI, e); sunh = U.keyed(K_SUNH, e);
    glowK = U.keyed(K_GLOW, e); glowC = U.keyed(K_GLOWC, e);
    /* 太陽は右上へ（日本の緯度で地平線と約55度） */
    L.az = S.SUN_AZ0 + e * U.DEG * 0.7;
    var er = e * U.DEG;
    L.sunDir = [Math.sin(L.az) * Math.cos(er), Math.sin(er), Math.cos(L.az) * Math.cos(er)];
    L.sunCol = U.keyed(K_SUN, e);
    L.kAll = U.sstep(-0.5, 1.4, e);
    L.kHigh = Math.max(L.kAll, U.sstep(-3.2, -1.0, e) * 0.9);
    L.kCloud = U.sstep(-0.6, 1.0, e) * (0.78 + 0.22 * U.sstep(1, 7, e));
    L.amb = U.keyed(K_AMB, e);
    L.camb = U.keyed(K_CAMB, e);
    L.cglow = U.keyed(K_CGLOW, e);
    L.stars = U.sstep(-4.2, -8.5, e);
    /* かすみの色（地平線の少し上の空の色を、方位ごとに） */
    /* 地平線の色（とても遠い）と少し上の色（青み）をまぜる：数十kmの山は青むらさきにかすむ */
    var hz = [], c = [0, 0, 0], c2 = [0, 0, 0];
    for (var i = 0; i <= 8; i++) {
      var sx = V.W * i / 8, az = Math.atan((sx - V.cx) / V.f) + V.yaw;
      skyCol(0.012, az - L.az, c); skyCol(0.16, az - L.az, c2);
      hz.push([i / 8, [(c[0] * 0.5 + c2[0] * 0.5) * 0.9, (c[1] * 0.5 + c2[1] * 0.5) * 0.9, (c[2] * 0.45 + c2[2] * 0.55) * 0.97]]);
    }
    L.haze = hz;
  };
  /* 列ごとのかすみの色（雲の計算で使う） */
  S.hazeAt = function (sx, out) {
    var az = Math.atan((sx - V.cx) / V.f) + V.yaw;
    return skyCol(0.01, az - L.az, out);
  };

  /* ---------- 空の小さな画像 ---------- */
  var sc = null, sctx = null, sim = null, sw = 0, shh = 0;
  S.resize = function () {
    sw = Math.max(16, Math.round(V.cssW / 7)); shh = Math.max(16, Math.round(V.cssH * 0.62 / 7));
    sc = U.makeCanvas(sw, shh); sctx = sc.getContext('2d'); sim = sctx.createImageData(sw, shh);
    skyE = 1e9;
    S.buildStars();
  };
  var skyE = 1e9, skyN = 0;
  S.drawSky = function (ctx) {
    var skyH = V.H * 0.62;
    /* 空の色はゆっくり変わる：太陽の高さが少し変わった時だけ計算しなおす */
    if (Math.abs(L.e - skyE) > 0.012 || skyN++ > 30) { skyE = L.e; skyN = 0; buildSky(skyH); }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sc, 0, 0, sw, shh, 0, 0, V.W, skyH);
  };
  function buildSky(skyH) {
    var d = sim.data, c = [0, 0, 0], i = 0;
    for (var y = 0; y < shh; y++) {
      var py = (y + 0.5) / shh * skyH, a = Math.atan((V.hy - py) / V.f);
      for (var x = 0; x < sw; x++) {
        var px = (x + 0.5) / sw * V.W, az = Math.atan((px - V.cx) / V.f) + V.yaw;
        var aa = a * Math.cos(az - V.yaw);
        skyCol(aa, az - L.az, c);
        /* 太陽のまわりの明るさ（もや） */
        var dx = az - L.az, dy = aa - L.e * U.DEG, gam = Math.sqrt(dx * dx + dy * dy);
        var halo = (Math.exp(-gam / 0.045) * 0.55 + Math.exp(-gam / 0.2) * 0.22) * U.sstep(-4, 0.5, L.e);
        c[0] += L.sunCol[0] * halo; c[1] += L.sunCol[1] * halo * 0.92; c[2] += L.sunCol[2] * halo * 0.8;
        /* 細かい色むらでしま模様を防ぐ */
        var n = (U.hash2(x, y) - 0.5) * 2.2;
        d[i] = c[0] * 255 + n; d[i + 1] = c[1] * 255 + n; d[i + 2] = c[2] * 255 + n; d[i + 3] = 255;
        i += 4;
      }
    }
    sctx.putImageData(sim, 0, 0);
  }
  S.skyDirty = function () { skyE = 1e9; };

  /* ---------- 星・金星・月 ---------- */
  var starC = null;
  S.VENUS = { az: -11 * U.DEG, el: 7.2 * U.DEG };
  S.MOON = { az: -17.5 * U.DEG, el: 10.5 * U.DEG };
  S.buildStars = function () {
    var w = V.W, h = Math.round(V.hy + 4);
    starC = U.makeCanvas(w, h);
    var c = starC.getContext('2d'), r = U.rng(99), k = V.k;
    var n = Math.round(w * h / (5200 * k * k));
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = Math.pow(r(), 1.25) * h, m = Math.pow(r(), 3.2);
      var a = (0.25 + m * 0.75) * (1 - U.sstep(h * 0.55, h, y) * 0.85);
      var tint = r();
      c.fillStyle = tint < 0.15 ? 'rgba(255,214,180,' + a.toFixed(3) + ')' : tint < 0.3 ? 'rgba(190,210,255,' + a.toFixed(3) + ')' : 'rgba(255,255,255,' + a.toFixed(3) + ')';
      var s = (0.6 + m * 1.3) * k;
      c.beginPath(); c.arc(x, y, s * 0.5, 0, U.TAU); c.fill();
    }
  };
  S.drawStars = function (ctx, t) {
    if (L.stars <= 0.003 || !starC) return;
    ctx.globalAlpha = L.stars;
    ctx.drawImage(starC, 0, 0);
    ctx.globalAlpha = 1;
  };
  /* 金星（明けの明星）と細い月 */
  var pv = {};
  S.drawPlanets = function (ctx, t) {
    var k = V.k;
    var va = U.sstep(-0.8, -5.5, L.e);
    if (va > 0.01 && V.projDir(S.VENUS.az, S.VENUS.el, pv)) {
      var r = 1.6 * k;
      var gr = ctx.createRadialGradient(pv.x, pv.y, 0, pv.x, pv.y, r * 7);
      gr.addColorStop(0, 'rgba(255,252,236,' + va.toFixed(3) + ')');
      gr.addColorStop(0.18, 'rgba(255,248,225,' + (va * 0.55).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,240,220,0)');
      ctx.fillStyle = gr; ctx.fillRect(pv.x - r * 7, pv.y - r * 7, r * 14, r * 14);
    }
    var ma = U.sstep(4.5, -1.5, L.e);
    if (ma > 0.01 && V.projDir(S.MOON.az, S.MOON.el, pv)) {
      var R = 0.26 * U.DEG * V.f * 1.25;
      /* 太陽の方向（右下）が光る細い三日月。暗い所は地球の照り返しでうっすら */
      var ang = Math.atan2(-(L.e * U.DEG - S.MOON.el), L.az - S.MOON.az);
      ctx.save(); ctx.translate(pv.x, pv.y); ctx.rotate(-ang);
      ctx.fillStyle = 'rgba(70,80,110,' + (0.35 * ma * L.stars + 0.05 * ma).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(0, 0, R, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,246,222,' + (0.95 * ma).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
      ctx.ellipse(0, 0, R * 0.72, R, 0, Math.PI / 2, -Math.PI / 2, true); ctx.fill();
      var gr2 = ctx.createRadialGradient(0, 0, R, 0, 0, R * 3.2);
      gr2.addColorStop(0, 'rgba(255,240,210,' + (0.12 * ma).toFixed(3) + ')'); gr2.addColorStop(1, 'rgba(255,240,210,0)');
      ctx.fillStyle = gr2; ctx.beginPath(); ctx.arc(0, 0, R * 3.2, 0, U.TAU); ctx.fill();
      ctx.restore();
    }
  };

  /* ---------- 太陽 ---------- */
  var ps = {};
  S.sunScreen = function () {
    if (!V.projDir(L.az, L.e * U.DEG, ps)) return null;
    return ps;
  };
  /* 太陽の円盤（地形より奥に描く。低いときは大気でつぶれて赤い） */
  S.drawSunDisk = function (ctx) {
    var p = S.sunScreen(); if (!p) return;
    var R = 0.27 * U.DEG * V.f, sq = 0.82 + 0.18 * U.sstep(0, 3, L.e);
    if (p.y - R > V.hy + V.H * 0.05) return;
    var c = L.sunCol;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, sq);
    var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 3.5);
    gr.addColorStop(0, 'rgba(255,255,245,1)');
    gr.addColorStop(0.22, U.css([1, 0.97 * c[1] + 0.03, 0.9 * c[2] + 0.1]));
    gr.addColorStop(0.285, U.css(c, 0.92));
    gr.addColorStop(0.33, U.css(c, 0.5));
    gr.addColorStop(0.45, U.css(c, 0.22));
    gr.addColorStop(0.7, U.css(c, 0.07));
    gr.addColorStop(1, U.css(c, 0));
    /* 空に光を足す（円盤のふちが空より暗い輪にならないように） */
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R * 3.5, 0, U.TAU); ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  };
  /* 太陽が見えている割合（地形のかげ） */
  S.sunVisible = function () {
    var p = S.sunScreen(); if (!p) return 0;
    var T = UK.terrain; if (!T.skyline) return 0;
    var R = 0.27 * U.DEG * V.f, xs = Math.round(p.x);
    if (xs < 0 || xs >= T.skyline.length) return p.y < V.hy ? 1 : 0;
    var top = Infinity;
    for (var dx = -Math.ceil(R); dx <= Math.ceil(R); dx++) { var xx = xs + dx; if (xx >= 0 && xx < T.skyline.length && T.skyline[xx] < top) top = T.skyline[xx]; }
    return U.sat((top - (p.y - R)) / (2 * R));
  };
  /* まぶしさ（いちばん上に「足す」） */
  S.drawGlare = function (ctx, vis, boost) {
    var p = S.sunScreen(); if (!p || vis <= 0.001) return;
    var c = L.sunCol, a = vis * (0.85 + (boost || 0));
    var R = V.H;
    ctx.globalCompositeOperation = 'lighter';
    var gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R * 0.55);
    /* まぶしさ：段差（輪）が見えないよう、なめらかに減らす */
    var st = [[0, 0.8], [0.015, 0.62], [0.035, 0.42], [0.07, 0.25], [0.13, 0.14], [0.22, 0.075], [0.4, 0.028], [0.7, 0.007], [1, 0]];
    for (var i = 0; i < st.length; i++) gr.addColorStop(st[i][0], U.css(i === 0 ? [1, 0.95, 0.85] : c, st[i][1] * a));
    ctx.fillStyle = gr; ctx.fillRect(p.x - R * 0.55, p.y - R * 0.55, R * 1.1, R * 1.1);
    ctx.globalCompositeOperation = 'source-over';
  };
})(window);
