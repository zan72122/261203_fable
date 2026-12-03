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
        var f = 0.3 + 0.27 * Math.exp(-Math.pow((u - 0.56) / 0.28, 2)) - 0.11 * Math.exp(-Math.pow((u - 0.12) / 0.08, 2));
        f -= 0.05 * Math.exp(-Math.pow((u - 0.3) / 0.035, 2)) + 0.03 * Math.exp(-Math.pow((u - 0.8) / 0.05, 2));
        f += 0.06 * (U.fbm1(u * 6 + 2, 51, 4) - 0.5) + 0.018 * (U.fbm1(u * 40 + 7, 53, 3) - 0.5);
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
    /* 雪山と丘をピクセルごとに描く（谷すじ・岩の尾根・森林限界・空気の遠近） */
    paintMountains: function (x) {
      var W = Math.ceil(V.W), ys = this.ys, n = this.farY.length - 1, i, k = V.H / 834;
      var top = 1e9; for (i = 0; i <= n; i++) top = Math.min(top, this.farY[i], this.hillY[i]);
      top = Math.floor(top) - 2;
      var sc = Math.min(1.5, Math.max(1, (g.devicePixelRatio || 1) * 0.75));
      var w = Math.ceil(W * sc), h = Math.ceil((ys + 1 - top) * sc);
      var cv = U.makeCanvas(w, h), cx = cv.getContext('2d'), im = cx.createImageData(w, h), d = im.data;
      var farTop = 1e9; for (i = 0; i <= n; i++) farTop = Math.min(farTop, this.farY[i]);
      var farH = Math.max(4, ys - farTop), vn = U.vnoise2, vf = U.vfbm2;
      /* 斜面の向き（尾根の傾きをなめらかに） */
      var sl = new Float32Array(n + 1);
      for (i = 0; i <= n; i++) { var s0 = 0, c0 = 0; for (var j = -6; j <= 6; j++) { var q = U.clamp(i + j, 1, n - 1); s0 += (this.farY[q + 1] - this.farY[q - 1]) * 0.5; c0++; } sl[i] = s0 / c0; }
      for (var px = 0; px < w; px++) {
        var X = px / sc, xi = Math.min(n, Math.round(X));
        var y0 = this.farY[xi], yH = this.hillY[xi], slope = sl[xi], kd = U.clamp(-slope * 2.2, -0.95, 0.95);
        var tlY = ys - (7 + 7 * vn(X * 0.03, 3.3)) * k;
        for (var py = 0; py < h; py++) {
          var Y = top + py / sc, o = (py * w + px) * 4;
          var cf = U.clamp(Y - y0 + 0.5, 0, 1), ch = U.clamp(Y - yH + 0.5, 0, 1);
          if (cf <= 0 && ch <= 0) continue;
          var r = 0, gg = 0, b = 0;
          if (cf > 0 && ch < 1) {
            var dd = Y - y0, rel = U.clamp((ys - Y) / farH, 0, 1), Xf = X + dd * kd;
            var n1 = vf(Xf * 0.045, Y * 0.008 / k, 2), n2 = vf((Xf + 1.5) * 0.045, Y * 0.008 / k, 2);
            var sh = U.clamp((n2 - n1) * 12, -1, 1);
            var rd = 1 - Math.abs(2 * vf(Xf * 0.2 + 40, Y * 0.03 / k, 3) - 1);
            var rock = U.sstep(0.86, 0.97, rd) * U.sstep(1, 6 * k, dd) * 0.75;
            rock += U.sstep(1.0, 2.4, Math.abs(slope)) * 0.45 * U.sstep(0, 5, dd);
            var fine = vn(X * 0.7, Y * 0.5);
            rock = U.clamp(rock + (fine - 0.5) * 0.25, 0, 0.85);
            var lit = 0.92 + 0.1 * sh + 0.05 * U.clamp(-slope, -1, 1) + (vn(X * 1.3, Y * 0.9) - 0.5) * 0.1;
            r = U.lerp(44, 62, rel) * lit; gg = U.lerp(51, 70, rel) * lit; b = U.lerp(70, 93, rel) * lit;
            r = U.lerp(r, 22, rock); gg = U.lerp(gg, 27, rock); b = U.lerp(b, 38, rock);
            /* 森林限界より下は森 */
            var fy = U.sstep(tlY - 2 * k, tlY + 3 * k, Y + (vn(X * 0.4, Y * 0.2) - 0.5) * 5 * k);
            if (fy > 0) {
              var sp = vn(X * 1.7, Y * 1.3), fr = sp > 0.72 ? 36 : 15, fgc = sp > 0.72 ? 42 : 19, fb = sp > 0.72 ? 58 : 28;
              r = U.lerp(r, fr, fy * 0.92); gg = U.lerp(gg, fgc, fy * 0.92); b = U.lerp(b, fb, fy * 0.92);
            }
            /* ふもとはかすむ */
            var hz = (1 - rel) * 0.14;
            r = U.lerp(r, 26, hz); gg = U.lerp(gg, 35, hz); b = U.lerp(b, 52, hz);
            if (dd < 1.3) { r *= 1.12; gg *= 1.12; b *= 1.1; }
          }
          if (ch > 0) {
            var nn = vf(X * 0.11, Y * 0.32 / k, 3), sp2 = vn(X * 1.9, Y * 1.6);
            var hr = 17, hg = 22, hb2 = 32;
            if (nn > 0.64) { var cl = U.sstep(0.64, 0.76, nn) * 0.6; hr = U.lerp(hr, 42, cl); hg = U.lerp(hg, 49, cl); hb2 = U.lerp(hb2, 66, cl); }
            if (sp2 > 0.7) { hr *= 0.7; hg *= 0.7; hb2 *= 0.75; }
            r = U.lerp(r, hr, ch); gg = U.lerp(gg, hg, ch); b = U.lerp(b, hb2, ch);
          }
          d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = Math.round(Math.max(cf, ch) * 255);
        }
      }
      cx.putImageData(im, 0, 0);
      x.drawImage(cv, 0, top, w / sc, h / sc);
    },

    drawFar: function (x, P) {
      var W = V.W, ys = this.ys, i, n = this.farY.length - 1;
      if (P.mode === 'mask') {
        x.beginPath(); x.moveTo(0, ys);
        for (i = 0; i <= n; i++) x.lineTo(i, this.farY[i]);
        x.lineTo(W + 1, ys); x.closePath(); x.fillStyle = P.c(0, 0.26); x.fill();
        x.beginPath(); x.moveTo(0, ys);
        for (i = 0; i <= n; i++) x.lineTo(i, this.hillY[i]);
        x.lineTo(W + 1, ys); x.closePath(); x.fillStyle = P.c(0, 0.05); x.fill();
      } else this.paintMountains(x);
      var rng = U.rng(5), X;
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

    /* 雪をかぶったトウヒ（細い円すい形・枝ごとに雪のかたまり） */
    drawSpruce: function (x, P, bx, by, h, seed) {
      var rng = U.rng(seed * 1013 + 7);
      var wB = h * rng.range(0.17, 0.23), lean = rng.range(-0.012, 0.012) * h, sc = Math.max(0.35, h / 300);
      var n = Math.max(8, Math.min(150, Math.round(h / 2.6))), i;
      /* 根もとの雪のくぼみ */
      x.fillStyle = P.ca([22, 27, 40], 0.3, 0.5);
      x.beginPath(); x.ellipse(bx, by, wB * 0.7, wB * 0.1, 0, 0, U.TAU); x.fill();
      /* 幹 */
      x.strokeStyle = P.c(DARK, 0); x.lineWidth = Math.max(0.7, h * 0.011); x.lineCap = 'round';
      x.beginPath(); x.moveTo(bx, by + 1); x.lineTo(bx + lean, by - h); x.stroke();
      var br = [];
      for (i = 0; i < n; i++) {
        var t = (i + rng.range(0, 1)) / n;                         /* 0 = てっぺん, 1 = 根もと */
        var env = wB * 0.5 * (0.04 + 0.96 * Math.pow(t, 0.8));
        env *= 0.62 + 0.55 * U.noise1(t * 11 + seed, seed) + 0.12 * rng();
        if (t > 0.9) env *= 1 - (t - 0.9) * 2.5;
        br.push({ t: t, y: by - h * (1 - t), L: env * rng.range(0.6, 1.05), sd: rng() < 0.5 ? -1 : 1, dr: rng.range(0.12, 0.42), r: rng() });
      }
      /* 枝の暗いかたまり（葉先がぎざぎざにたれる） */
      for (i = 0; i < br.length; i++) {
        var B = br[i], tx = bx + lean * (1 - B.t), L = B.L, sd = B.sd, th = Math.max(0.7, L * 0.2 + 0.3);
        if (L < 0.6) continue;
        var ex = tx + sd * L, ey = B.y + L * B.dr;
        x.fillStyle = P.c(DARK, 0);
        x.beginPath();
        x.moveTo(tx, B.y - th * 0.5);
        x.quadraticCurveTo(tx + sd * L * 0.6, B.y + L * B.dr * 0.3 - th * 0.6, ex, ey);
        var kk = Math.max(2, Math.round(L / (1.6 + sc)));
        for (var q = kk; q >= 0; q--) {
          var u = q / kk, px = tx + sd * L * u, py = B.y + L * B.dr * u * u + th * (1 - u * 0.6);
          x.lineTo(px, py + (q % 2 ? rng.range(0.8, 2.6) * (0.5 + sc * 0.6) : 0));
        }
        x.closePath(); x.fill();
      }
      /* 枝の上の雪（ぎざぎざの帯。ところどころ切れる。木の中ほどは陰で少し暗い） */
      for (i = 0; i < br.length; i++) {
        var C = br[i];
        if (C.L < 0.8 || C.r < 0.06) continue;
        var tx2 = bx + lean * (1 - C.t), L2 = C.L, sd2 = C.sd, th2 = Math.max(0.6, L2 * 0.2 + 0.3);
        var shade = rng.range(0.78, 1.0) * (1 - 0.12 * C.t), col = [SNOW_T[0] * shade, SNOW_T[1] * shade, SNOW_T[2] * shade];
        x.fillStyle = P.c(col, 0.7 * shade);
        var nseg = L2 > 6 ? rng.int(1, 3) : 1, u0 = rng.range(0, 0.12);
        for (var sg = 0; sg < nseg; sg++) {
          var u1 = Math.min(0.97, u0 + rng.range(0.3, 0.9) / nseg * 1.6);
          if (u1 - u0 < 0.08) break;
          var stp = 6, q2;
          x.beginPath();
          for (q2 = 0; q2 <= stp; q2++) {
            var uu = u0 + (u1 - u0) * q2 / stp;
            x.lineTo(tx2 + sd2 * L2 * uu, C.y + L2 * C.dr * uu * uu - th2 * 0.42);
          }
          for (q2 = stp; q2 >= 0; q2--) {
            var uu2 = u0 + (u1 - u0) * q2 / stp, edge = Math.sin(Math.PI * q2 / stp);
            var thick = (0.35 + 0.9 * U.noise1(uu2 * 6 + C.r * 50, seed)) * th2 * (1 - 0.45 * uu2) * (0.35 + 0.65 * edge) + 0.3;
            x.lineTo(tx2 + sd2 * L2 * uu2, C.y + L2 * C.dr * uu2 * uu2 - th2 * 0.42 - thick);
          }
          x.closePath(); x.fill();
          u0 = u1 + rng.range(0.05, 0.2);
          if (u0 > 0.9) break;
        }
      }
      /* てっぺん：細い芯と小さな雪 */
      x.strokeStyle = P.c(DARK, 0); x.lineWidth = Math.max(0.5, h * 0.005);
      x.beginPath(); x.moveTo(bx + lean, by - h * 0.94); x.lineTo(bx + lean, by - h * 1.02); x.stroke();
      x.fillStyle = P.c(SNOW_T, 0.7);
      x.beginPath(); x.ellipse(bx + lean, by - h * 0.975, Math.max(0.8, h * 0.006), Math.max(1, h * 0.012), 0, 0, U.TAU); x.fill();
    }
  };
})(window);
