/* オーロラ — 静止した陸の層：雪山・対岸の森・湖面の山の映り込み・手前の雪原・雪をかぶったトウヒ
   同じ描き方で「雪に当たる光の型（マスク）」も作る */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, V = AR.view, D2R = U.D2R;

  /* 色の出し分け：color = 見た目の色, mask = 雪がオーロラの光を受ける量（0..1） */
  function Pal(mode) { this.mode = mode; }
  Pal.prototype.c = function (col, m) {
    if (this.mode === 'mask') { var v = Math.round(U.clamp(m, 0, 1) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; }
    return U.rgb(col);
  };
  Pal.prototype.ca = function (col, a, m) {
    if (this.mode === 'mask') { var v = Math.round(U.clamp(m, 0, 1) * 255); return 'rgba(' + v + ',' + v + ',' + v + ',' + a.toFixed(3) + ')'; }
    return U.rgba(col[0], col[1], col[2], a);
  };

  var DARK = [8, 11, 17], SNOW_T = [74, 84, 108];

  var L = AR.land = {
    farY: null, hillY: null, ridge: null, nearY: null, ys: 0, lakeBot: 0, trees: [],

    /* 方位（度、画面中心から）→ 遠い山の高度（度） */
    farElev: function (a) {
      var h = 0.9 + 1.5 * U.fbm1(a * 0.055 + 3, 11, 5);
      h += 4.4 * Math.exp(-Math.pow((a + 31) / 7, 2)) + 2.6 * Math.exp(-Math.pow((a + 15) / 5, 2));
      h += 5.0 * Math.exp(-Math.pow((a - 15) / 6.5, 2)) + 3.3 * Math.exp(-Math.pow((a - 30) / 5.5, 2));
      h += 2.0 * Math.exp(-Math.pow((a - 48) / 9, 2)) + 1.6 * Math.exp(-Math.pow((a + 52) / 8, 2));
      /* 岩の尾根のぎざぎざ */
      var rr = 1 - Math.abs(2 * U.fbm1(a * 0.42 + 9, 3, 3) - 1);
      h += (rr - 0.5) * 0.55 * Math.min(1, h / 3);
      return Math.max(0.25, h * 0.92);
    },
    hillElev: function (a) {
      var h = 0.45 + 1.1 * U.fbm1(a * 0.08 + 21, 23, 4);
      h += 1.6 * Math.exp(-Math.pow((a + 42) / 11, 2)) + 1.0 * Math.exp(-Math.pow((a - 40) / 9, 2));
      h += 0.55 * Math.exp(-Math.pow((a - 4) / 6, 2));
      return Math.max(0.2, h);
    },

    compute: function () {
      var W = Math.ceil(V.W), F = V.F, yh = V.yh, H = V.H, x;
      this.ys = yh + 1;
      var n = W + 2;
      this.farY = new Float32Array(n); this.hillY = new Float32Array(n); this.forY = new Float32Array(n);
      this.ridge = new Float32Array(n); this.nearY = new Float32Array(n);
      var k = Math.max(0.7, H / 834);
      for (x = 0; x < n; x++) {
        var a = Math.atan((x - V.cx) / F) / D2R;
        this.farY[x] = yh - F * Math.tan(this.farElev(a) * D2R);
        this.hillY[x] = yh - F * Math.tan(this.hillElev(a) * D2R);
        /* 対岸の森（とぎれとぎれ） */
        var dens = U.fbm1(x * 0.02 + 4, 31, 3);
        var th = dens > 0.36 ? (2 + 7 * U.noise1(x * 0.7, 41)) * k * U.sstep(0.36, 0.5, dens) : 0;
        this.forY[x] = this.ys - th;
        this.ridge[x] = Math.min(this.farY[x], this.hillY[x], this.forY[x]);
        var u = x / W;
        var f = 0.3 + 0.3 * Math.exp(-Math.pow((u - 0.52) / 0.3, 2)) - 0.1 * Math.exp(-Math.pow((u - 0.1) / 0.09, 2));
        f += 0.05 * (U.fbm1(u * 9 + 2, 51, 4) - 0.5);
        this.nearY[x] = yh + (H - yh) * f;
      }
      var mb = 0;
      for (x = 0; x < n; x++) mb = Math.max(mb, this.nearY[x]);
      this.lakeBot = mb;
      this.layoutTrees();
    },
    at: function (arr, x) { var i = Math.round(U.clamp(x, 0, arr.length - 1)); return arr[i]; },
    ridgeAt: function (x) { return this.at(this.ridge, x); },
    nearAt: function (x) { return this.at(this.nearY, x); },
    inLake: function (x, y) { return y > this.ys + 1 && y < this.nearAt(x) - 1; },

    layoutTrees: function () {
      var W = V.W, H = V.H, s = Math.min(1, (W / H) * 0.85) * H;
      var t = this.trees; t.length = 0;
      var add = function (u, dy, h, seed) {
        var x = u * W;
        t.push({ x: x, y: L.nearAt(x) + dy * H, h: h * s, seed: seed });
      };
      /* 左の岸の木立 */
      add(-0.012, 0.16, 0.66, 3); add(0.07, 0.13, 0.46, 7); add(0.135, 0.09, 0.3, 11); add(0.03, 0.05, 0.24, 13);
      add(0.19, 0.035, 0.13, 17); add(0.225, 0.02, 0.085, 19);
      /* 右の岸 */
      add(0.985, 0.17, 0.5, 23); add(0.915, 0.12, 0.33, 29); add(0.86, 0.05, 0.16, 31); add(0.81, 0.02, 0.085, 37);
      add(0.79, 0.015, 0.06, 41);
      t.sort(function (a, b) { return a.y - b.y; });
    },

    /* ---------- 描画 ---------- */
    build: function (cv, dpr) {
      var x = cv.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      var P = new Pal('color');
      this.drawFar(x, P);
      /* 湖面の山の映り込み：上の絵を上下に反転して、暗く・少しぼかして重ねる */
      var rh = Math.ceil(this.ys * dpr), rw = cv.width;
      var R = U.makeCanvas(rw * 0.5, rh * 0.5), rx = R.getContext('2d');
      rx.setTransform(1, 0, 0, -1, 0, R.height);
      rx.drawImage(cv, 0, 0, rw, rh, 0, 0, R.width, R.height);
      rx.setTransform(1, 0, 0, 1, 0, 0);
      rx.globalCompositeOperation = 'source-atop';
      rx.fillStyle = 'rgba(3,6,11,0.42)'; rx.fillRect(0, 0, R.width, R.height);
      x.save();
      x.globalAlpha = 0.92;
      x.drawImage(R, 0, this.ys - 0.5, V.W, this.ys);
      x.restore();
      this.drawLakeSurface(x, P);
      this.drawFore(x, P);
    },
    /* 雪のマスク（低解像度）：白 = 光を受ける雪、透明 = それ以外 */
    buildMask: function (cv, sc) {
      var x = cv.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height);
      x.setTransform(sc, 0, 0, sc, 0, 0);
      var P = new Pal('mask');
      this.drawFar(x, P);
      x.fillStyle = '#000'; x.fillRect(0, this.ys, V.W, V.H);
      this.drawFore(x, P);
      x.setTransform(1, 0, 0, 1, 0, 0);
      var im = x.getImageData(0, 0, cv.width, cv.height), d = im.data;
      for (var i = 0; i < d.length; i += 4) { var v = d[i]; d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = v; }
      x.putImageData(im, 0, 0);
    },

    /* 遠い雪山・手前の丘・対岸の森 */
    drawFar: function (x, P) {
      var W = V.W, ys = this.ys, i, X, n = this.farY.length - 1, rng = U.rng(5), top = 1e9;
      for (i = 0; i <= n; i++) top = Math.min(top, this.farY[i]);
      /* 遠い山（雪） */
      x.beginPath(); x.moveTo(0, ys);
      for (i = 0; i <= n; i++) x.lineTo(i, this.farY[i]);
      x.lineTo(W + 1, ys); x.closePath();
      var gr = x.createLinearGradient(0, top, 0, ys);
      if (P.mode === 'mask') { gr.addColorStop(0, P.c(0, 0.3)); gr.addColorStop(1, P.c(0, 0.12)); }
      else { gr.addColorStop(0, U.rgb([60, 68, 90])); gr.addColorStop(0.55, U.rgb([45, 52, 72])); gr.addColorStop(1, U.rgb([30, 37, 52])); }
      x.fillStyle = gr; x.fill();
      x.save(); x.clip();
      /* 谷すじ・岩肌（上から下へのびる暗いすじ） */
      var ng = Math.round(W / 2.2);
      for (i = 0; i < ng; i++) {
        X = rng() * W;
        var y0 = this.at(this.farY, X), hgt = ys - y0;
        if (hgt < 4) continue;
        var len = hgt * rng.range(0.25, 0.95), xx = X, yy = y0 + rng.range(0, 3);
        x.beginPath(); x.moveTo(xx, yy);
        var steps = 6, dir = rng.range(-0.45, 0.45);
        for (var s = 0; s < steps; s++) { yy += len / steps; xx += (dir + rng.range(-0.35, 0.35)) * len / steps; x.lineTo(xx, yy); }
        x.strokeStyle = P.ca([16, 21, 32], rng.range(0.18, 0.5), 0.02);
        x.lineWidth = rng.range(0.5, 1.6) * Math.max(1, hgt / 60);
        x.stroke();
      }
      /* 急な斜面は雪がつかず暗い岩 */
      for (i = 1; i < n; i += 2) {
        var sl = Math.abs(this.farY[i + 1] - this.farY[i - 1]);
        if (sl > 1.1) {
          x.fillStyle = P.ca([20, 25, 36], Math.min(0.55, (sl - 1.1) * 0.4), 0.03);
          x.fillRect(i - 1, this.farY[i], 2, (ys - this.farY[i]) * rng.range(0.15, 0.5));
        }
      }
      /* 山すその森（暗いまだら） */
      for (i = 0; i < W * 1.4; i++) {
        X = rng() * W;
        var yb = ys - rng() * rng() * (ys - this.at(this.farY, X)) * 0.55;
        x.fillStyle = P.ca([14, 18, 27], rng.range(0.25, 0.6), 0);
        var hh = rng.range(1, 3.2);
        x.fillRect(X, yb - hh, rng.range(0.6, 1.4), hh);
      }
      x.restore();
      /* 尾根のふち：雪が空の光をうけて少し明るい */
      x.beginPath();
      for (i = 0; i <= n; i += 1) { if (i === 0) x.moveTo(i, this.farY[i] + 0.6); else x.lineTo(i, this.farY[i] + 0.6); }
      x.strokeStyle = P.ca([105, 116, 142], 0.3, 0.45); x.lineWidth = 0.9; x.stroke();

      /* 手前の丘（森におおわれて暗い） */
      x.beginPath(); x.moveTo(0, ys);
      for (i = 0; i <= n; i++) x.lineTo(i, this.hillY[i]);
      x.lineTo(W + 1, ys); x.closePath();
      x.fillStyle = P.c([19, 24, 35], 0.05); x.fill();
      x.save(); x.clip();
      /* 丘の雪の斜面（森の切れ目）と木々 */
      for (i = 0; i < W * 0.12; i++) {
        X = rng() * W;
        var yt = this.at(this.hillY, X), hy = ys - yt;
        if (hy < 3) continue;
        var py = yt + rng() * hy, pw = rng.range(4, 22), ph = rng.range(1, 3);
        x.fillStyle = P.ca([48, 56, 76], rng.range(0.25, 0.55), 0.25);
        x.beginPath(); x.ellipse(X, py, pw, ph, 0, 0, U.TAU); x.fill();
      }
      for (i = 0; i < W * 2; i++) {
        X = rng() * W;
        var yt2 = this.at(this.hillY, X), yb2 = yt2 + rng() * (ys - yt2);
        x.fillStyle = P.ca(DARK, rng.range(0.3, 0.75), 0);
        var h2 = rng.range(1.2, 3.5);
        x.beginPath(); x.moveTo(X - h2 * 0.25, yb2); x.lineTo(X, yb2 - h2); x.lineTo(X + h2 * 0.25, yb2); x.fill();
      }
      x.restore();
      /* 丘の稜線の木（シルエット） */
      for (X = 0; X <= W; X += rng.range(0.8, 2.2)) {
        var yr = this.at(this.hillY, X);
        if (ys - yr < 2) continue;
        var th = rng.range(1, 3.6) * Math.max(0.8, V.H / 834);
        x.fillStyle = P.c(DARK, 0);
        x.beginPath(); x.moveTo(X - th * 0.24, yr + 1); x.lineTo(X, yr - th); x.lineTo(X + th * 0.24, yr + 1); x.fill();
      }
      /* 対岸の森 */
      x.fillStyle = P.c(DARK, 0);
      for (X = 0; X <= W; X += rng.range(0.7, 1.7)) {
        var fy = this.at(this.forY, X), h3 = ys - fy;
        if (h3 < 0.5) continue;
        h3 *= rng.range(0.6, 1.25);
        x.beginPath(); x.moveTo(X - h3 * 0.2, ys + 0.5); x.lineTo(X, ys - h3); x.lineTo(X + h3 * 0.2, ys + 0.5); x.fill();
      }
      /* 対岸の雪のふち */
      x.fillStyle = P.ca([60, 69, 90], 0.75, 0.4);
      for (X = 0; X <= W; X += 3) {
        if (this.at(this.forY, X) < ys - 1 && rng() < 0.7) continue;
        x.fillRect(X, ys - 0.6, 3.2, 1.1);
      }
    },

    /* 湖面のかすかなすじと岸の氷 */
    drawLakeSurface: function (x, P) {
      var W = V.W, ys = this.ys, rng = U.rng(9), i;
      for (i = 0; i < 26; i++) {
        var yy = ys + 3 + Math.pow(rng(), 1.6) * (this.lakeBot - ys);
        var x0 = rng() * W, len = rng.range(0.1, 0.5) * W;
        var gr = x.createLinearGradient(x0, 0, x0 + len, 0);
        gr.addColorStop(0, 'rgba(120,135,165,0)'); gr.addColorStop(0.5, 'rgba(120,135,165,' + rng.range(0.025, 0.06).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(120,135,165,0)');
        x.fillStyle = gr; x.fillRect(x0, yy, len, rng.range(0.6, 1.4));
      }
      /* 湖の岩（雪をかぶる）と映り込み */
      var rocks = [[0.64, -7, 15, 1], [0.672, -5, 8, 2], [0.36, -4, 7, 3]];
      for (i = 0; i < rocks.length; i++) {
        var rk = rocks[i], rx = rk[0] * W, ry = this.nearAt(rx) + rk[1] * V.H / 834, rr = rk[2] * V.H / 834;
        this.drawRock(x, P, rx, ry, rr, rk[3], true);
        this.drawRock(x, P, rx, ry, rr, rk[3], false);
      }
    },
    drawRock: function (x, P, cx, wy, r, seed, refl) {
      var rng = U.rng(seed * 97), pts = [], n = 9, i;
      for (i = 0; i <= n; i++) {
        var a = Math.PI + Math.PI * i / n, rr = r * rng.range(0.75, 1.1);
        pts.push([cx + Math.cos(a) * rr * 1.35, wy + Math.sin(a) * rr * 0.7]);
      }
      x.beginPath();
      for (i = 0; i < pts.length; i++) {
        var py = refl ? 2 * wy - pts[i][1] : pts[i][1];
        if (i === 0) x.moveTo(pts[i][0], py); else x.lineTo(pts[i][0], py);
      }
      x.closePath();
      x.fillStyle = refl ? P.ca([6, 9, 14], 0.85, 0) : P.c([14, 17, 24], 0); x.fill();
      if (!refl) {
        /* 雪の帽子 */
        x.beginPath();
        x.moveTo(pts[1][0], pts[1][1] + 1);
        for (i = 1; i < pts.length - 1; i++) x.lineTo(pts[i][0], pts[i][1] - 0.5);
        for (i = pts.length - 2; i >= 1; i--) x.lineTo(pts[i][0], pts[i][1] + r * 0.18 * Math.sin(Math.PI * i / n) + 0.6);
        x.closePath();
        x.fillStyle = P.c([70, 80, 104], 0.75); x.fill();
      }
      x.fillStyle = P.ca([90, 102, 128], 0.35, 0.2);
      x.fillRect(cx - r * 1.4, wy - 0.4, r * 2.8, 0.9);
    },

    /* 手前の雪原・岸・木 */
    drawFore: function (x, P) {
      var W = V.W, H = V.H, n = this.nearY.length - 1, i, rng = U.rng(13);
      var top = 1e9; for (i = 0; i <= n; i++) top = Math.min(top, this.nearY[i]);
      /* 岸の氷（湖側のうすい帯） */
      x.beginPath(); x.moveTo(0, this.nearY[0]);
      for (i = 0; i <= n; i += 2) x.lineTo(i, this.nearY[i] - 1.5 - 3 * U.noise1(i * 0.05, 61) * (H / 834));
      for (i = n; i >= 0; i -= 2) x.lineTo(i, this.nearY[i] + 1);
      x.closePath();
      x.fillStyle = P.ca([62, 72, 94], 0.45, 0.25); x.fill();
      /* 雪原 */
      x.beginPath(); x.moveTo(0, H + 2);
      for (i = 0; i <= n; i++) x.lineTo(i, this.nearY[i]);
      x.lineTo(W + 1, H + 2); x.closePath();
      var gr = x.createLinearGradient(0, top, 0, H);
      if (P.mode === 'mask') { gr.addColorStop(0, P.c(0, 0.85)); gr.addColorStop(1, P.c(0, 1)); }
      else { gr.addColorStop(0, U.rgb([76, 87, 112])); gr.addColorStop(0.4, U.rgb([66, 76, 101])); gr.addColorStop(1, U.rgb([55, 64, 88])); }
      x.fillStyle = gr; x.fill();
      x.save(); x.clip();
      /* 吹きだまりのうねり（やわらかい明暗） */
      for (i = 0; i < 70; i++) {
        var ex = rng() * W, ey = top + Math.pow(rng(), 0.7) * (H - top), d = (ey - top) / (H - top);
        var ew = rng.range(40, 220) * (0.4 + d), eh = ew * rng.range(0.06, 0.16);
        var light = rng() < 0.55;
        var gg = x.createRadialGradient(ex, ey, 0, ex, ey, ew);
        var col = light ? [120, 132, 160] : [20, 26, 40], a = light ? rng.range(0.05, 0.12) : rng.range(0.06, 0.14);
        gg.addColorStop(0, P.ca(col, a, light ? 1 : 0.6)); gg.addColorStop(1, P.ca(col, 0, light ? 1 : 0.6));
        x.save(); x.translate(ex, ey); x.scale(1, eh / ew); x.translate(-ex, -ey);
        x.fillStyle = gg; x.beginPath(); x.arc(ex, ey, ew, 0, U.TAU); x.fill(); x.restore();
      }
      /* 風紋（細いすじ） */
      for (i = 0; i < 60; i++) {
        var sy = top + 8 + Math.pow(rng(), 0.6) * (H - top), sd = (sy - top) / (H - top);
        var sx = rng() * W, sl = rng.range(20, 90) * (0.3 + sd);
        x.beginPath(); x.moveTo(sx, sy);
        x.quadraticCurveTo(sx + sl * 0.5, sy - rng.range(-3, 3) * sd, sx + sl, sy + rng.range(-2, 2));
        x.strokeStyle = P.ca(rng() < 0.5 ? [112, 124, 152] : [36, 43, 60], rng.range(0.06, 0.16), 0.8);
        x.lineWidth = 0.6 + sd; x.stroke();
      }
      /* 雪の粒 */
      if (P.mode !== 'mask') {
        for (i = 0; i < W * H * 0.0009; i++) {
          var gx = rng() * W, gy = top + rng() * (H - top);
          x.fillStyle = rng() < 0.6 ? 'rgba(150,162,190,' + rng.range(0.08, 0.3).toFixed(3) + ')' : 'rgba(25,30,45,0.18)';
          x.fillRect(gx, gy, 0.8, 0.8);
        }
      }
      x.restore();
      /* 水ぎわの影と雪の岸のふち */
      x.beginPath();
      for (i = 0; i <= n; i++) { if (i === 0) x.moveTo(i, this.nearY[i]); else x.lineTo(i, this.nearY[i]); }
      x.strokeStyle = P.ca([10, 14, 22], 0.85, 0); x.lineWidth = 1.4; x.stroke();
      x.beginPath();
      for (i = 0; i <= n; i++) { if (i === 0) x.moveTo(i, this.nearY[i] + 1.6); else x.lineTo(i, this.nearY[i] + 1.6); }
      x.strokeStyle = P.ca([104, 116, 144], 0.5, 1); x.lineWidth = 1.2; x.stroke();

      /* 雪から出た小さな枝（ヤナギ・ドワーフバーチ） */
      for (i = 0; i < 9; i++) {
        var bx = rng.range(0.25, 0.8) * W, by0 = this.nearAt(bx), by = by0 + rng.range(0.25, 1) * (H - by0);
        this.drawTwigs(x, P, bx, by, (8 + 18 * (by - by0) / (H - by0 + 1)) * (H / 834), 100 + i);
      }
      /* 木 */
      for (i = 0; i < this.trees.length; i++) {
        var t = this.trees[i];
        this.drawSpruce(x, P, t.x, t.y, t.h, t.seed);
      }
    },

    drawTwigs: function (x, P, bx, by, h, seed) {
      var rng = U.rng(seed * 31);
      x.strokeStyle = P.ca([18, 20, 26], 0.85, 0); x.lineCap = 'round';
      var n = rng.int(3, 7);
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + rng.range(-0.7, 0.7), l = h * rng.range(0.4, 1);
        var x0 = bx + rng.range(-h * 0.3, h * 0.3), x1 = x0 + Math.cos(a) * l, y1 = by + Math.sin(a) * l;
        x.lineWidth = rng.range(0.5, 1.1);
        x.beginPath(); x.moveTo(x0, by); x.quadraticCurveTo(x0 + (x1 - x0) * 0.3, by - l * 0.6, x1, y1); x.stroke();
        if (rng() < 0.6) {
          x.lineWidth = 0.5;
          x.beginPath(); x.moveTo((x0 + x1) / 2, (by + y1) / 2); x.lineTo((x0 + x1) / 2 + rng.range(-1, 1) * l * 0.3, (by + y1) / 2 - l * 0.3); x.stroke();
        }
      }
      /* ねもとの雪のくぼみ */
      x.fillStyle = P.ca([30, 36, 52], 0.25, 0.6);
      x.beginPath(); x.ellipse(bx, by + 1, h * 0.5, h * 0.08, 0, 0, U.TAU); x.fill();
    },

    /* 雪をかぶったトウヒ（細い円すい形） */
    drawSpruce: function (x, P, bx, by, h, seed) {
      var rng = U.rng(seed * 1013 + 7);
      var wB = h * rng.range(0.15, 0.2), lean = rng.range(-0.015, 0.015) * h;
      var n = Math.max(7, Math.min(110, Math.round(h / 3.6)));
      var sc = h / 300;
      /* 根もとの雪の影 */
      x.fillStyle = P.ca([22, 27, 40], 0.35, 0.5);
      x.beginPath(); x.ellipse(bx, by, wB * 0.8, wB * 0.12, 0, 0, U.TAU); x.fill();
      /* 幹 */
      x.strokeStyle = P.c(DARK, 0); x.lineWidth = Math.max(0.8, h * 0.012); x.lineCap = 'round';
      x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + lean, by - h); x.stroke();
      var snowCol = SNOW_T, i;
      for (i = 0; i < n; i++) {
        var t = (i + rng.range(0, 0.8)) / n;                       /* 0 = てっぺん, 1 = 根もと */
        var y = by - h * (1 - t) * 0.98, tx = bx + lean * (1 - t);
        var half = wB * 0.5 * (0.06 + 0.94 * Math.pow(t, 0.9));
        /* ところどころ枝が短い（細長いトウヒらしいでこぼこ） */
        half *= 0.55 + 0.6 * U.noise1(i * 0.55, seed) ;
        if (t > 0.93) half *= 0.85;
        for (var sd = -1; sd <= 1; sd += 2) {
          var Lb = half * rng.range(0.8, 1.15), dr = Lb * rng.range(0.28, 0.6), th = Math.max(0.8, Lb * 0.13);
          var ex = tx + sd * Lb, ey = y + dr;
          /* 枝のかたまり（暗い） */
          x.fillStyle = P.c(DARK, 0);
          x.beginPath();
          x.moveTo(tx, y - th * 0.6);
          x.quadraticCurveTo(tx + sd * Lb * 0.55, y + dr * 0.15 - th, ex, ey);
          x.quadraticCurveTo(tx + sd * Lb * 0.5, y + dr * 0.6 + th * 1.3, tx, y + th * 1.6);
          x.closePath(); x.fill();
          /* 下にたれる葉先 */
          var nn = Math.max(2, Math.round(Lb / (2.2 + sc)));
          x.strokeStyle = P.c(DARK, 0); x.lineWidth = Math.max(0.5, 0.35 + sc * 0.4);
          x.beginPath();
          for (var k = 1; k <= nn; k++) {
            var u = k / (nn + 1), px = tx + sd * Lb * u, py = y + dr * u * u + th * (1 - u) * 0.8;
            x.moveTo(px, py); x.lineTo(px + sd * rng.range(0, 1.5) * sc, py + rng.range(1, 3.5) * (0.5 + sc));
          }
          x.stroke();
          /* 枝の上の雪 */
          if (rng() < 0.9) {
            var s0 = rng.range(0.0, 0.2), s1 = rng.range(0.6, 0.98), sth = th * rng.range(0.9, 2.0) + 0.4;
            x.fillStyle = P.c(snowCol, 0.75);
            x.beginPath();
            var steps = 6;
            for (var q = 0; q <= steps; q++) {
              var uu = s0 + (s1 - s0) * q / steps;
              var qx = tx + sd * Lb * uu, qy = y - th * 0.5 + (dr + th * 0.5) * uu * uu * 0.9;
              if (q === 0) x.moveTo(qx, qy); else x.lineTo(qx, qy);
            }
            for (q = steps; q >= 0; q--) {
              var uu2 = s0 + (s1 - s0) * q / steps, bump = Math.sin(Math.PI * q / steps);
              var qx2 = tx + sd * Lb * uu2, qy2 = y - th * 0.5 + (dr + th * 0.5) * uu2 * uu2 * 0.9 - sth * (0.35 + 0.65 * bump);
              x.lineTo(qx2, qy2);
            }
            x.closePath(); x.fill();
            /* 雪のうらの陰 */
            x.strokeStyle = P.ca([30, 36, 52], 0.5, 0.2); x.lineWidth = Math.max(0.4, th * 0.4);
            x.beginPath();
            for (q = 0; q <= steps; q++) {
              var u3 = s0 + (s1 - s0) * q / steps, ax = tx + sd * Lb * u3, ay = y - th * 0.5 + (dr + th * 0.5) * u3 * u3 * 0.9 + 0.3;
              if (q === 0) x.moveTo(ax, ay); else x.lineTo(ax, ay);
            }
            x.stroke();
          }
        }
      }
      /* てっぺんの雪のかたまり */
      var cy = by - h * 0.97, cr = wB * 0.09 + 1;
      x.fillStyle = P.c(snowCol, 0.75);
      x.beginPath(); x.ellipse(bx + lean, cy + cr * 0.8, cr, cr * 1.7, 0, 0, U.TAU); x.fill();
      x.strokeStyle = P.c(DARK, 0); x.lineWidth = Math.max(0.6, h * 0.006);
      x.beginPath(); x.moveTo(bx + lean, cy - cr * 0.4); x.lineTo(bx + lean, by - h * 1.01); x.stroke();
    }
  };
})(window);
