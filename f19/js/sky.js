/* オーロラ — 静止した空の層：夜空の色・天の川・星（実際の星の並び）・湖面の暗い水と星の映り込み */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, V = AR.view, D2R = U.D2R;

  var LAT = 65 * D2R;          /* 観測地の緯度（北緯65°：オーロラ帯の真下あたり） */
  var LST = 0.6;               /* 地方恒星時（時）: 12月の夕方。北斗七星が北の空の低いところ */

  /* 明るい星（赤経[時], 赤緯[度], 等級, 色） */
  var CAT = [
    /* おおぐま座（北斗七星とそのまわり） */
    [11.062, 61.75, 1.79, 'o'], [11.031, 56.38, 2.37, 'w'], [11.897, 53.69, 2.44, 'w'], [12.257, 57.03, 3.31, 'w'],
    [12.900, 55.96, 1.77, 'w'], [13.399, 54.93, 2.23, 'w'], [13.420, 54.99, 3.99, 'w'], [13.792, 49.31, 1.86, 'b'],
    [8.987, 48.04, 3.14, 'w'], [10.285, 42.91, 3.45, 'w'], [10.372, 41.50, 3.05, 'r'], [11.161, 44.50, 3.01, 'o'],
    [11.308, 33.09, 3.48, 'o'], [8.504, 60.72, 3.35, 'y'], [9.548, 51.68, 3.17, 'y'], [9.525, 63.06, 3.65, 'y'],
    [8.986, 41.78, 3.6, 'w'],
    /* こぐま座 */
    [2.530, 89.26, 1.98, 'y'], [14.845, 74.16, 2.08, 'o'], [15.345, 71.83, 3.05, 'w'], [16.766, 82.04, 4.2, 'y'],
    [17.537, 86.59, 4.35, 'w'], [15.734, 77.79, 4.3, 'w'], [16.292, 75.76, 4.95, 'w'],
    /* カシオペヤ座 */
    [0.675, 56.54, 2.24, 'o'], [0.153, 59.15, 2.28, 'w'], [0.945, 60.72, 2.15, 'b'], [1.430, 60.24, 2.68, 'w'], [1.907, 63.67, 3.37, 'b'],
    /* ケフェウス座 */
    [21.310, 62.59, 2.45, 'w'], [23.656, 77.63, 3.21, 'o'], [21.478, 70.56, 3.23, 'b'], [22.181, 58.20, 3.35, 'o'], [22.828, 66.20, 3.5, 'o'],
    /* ペルセウス座 */
    [3.405, 49.86, 1.79, 'y'], [3.136, 40.96, 2.12, 'b'], [3.902, 31.88, 2.85, 'b'], [3.964, 40.01, 2.88, 'b'], [3.080, 53.51, 2.93, 'y'],
    [3.715, 47.79, 3.01, 'b'],
    /* ぎょしゃ座 */
    [5.278, 46.00, 0.08, 'y'], [5.992, 44.95, 1.9, 'w'], [5.995, 37.21, 2.62, 'w'], [4.950, 33.17, 2.69, 'o'], [5.033, 43.82, 2.99, 'y'],
    [5.109, 41.23, 3.17, 'b'],
    /* はくちょう座・こと座 */
    [20.690, 45.28, 1.25, 'w'], [20.370, 40.26, 2.23, 'y'], [20.770, 33.97, 2.48, 'o'], [19.750, 45.13, 2.87, 'b'], [19.512, 27.96, 3.05, 'o'],
    [18.616, 38.78, 0.03, 'b'],
    /* りゅう座 */
    [17.943, 51.49, 2.23, 'o'], [17.507, 52.30, 2.79, 'y'], [14.073, 64.38, 3.65, 'w'], [16.400, 61.51, 2.73, 'y'], [17.146, 65.71, 3.17, 'b'],
    [15.415, 58.97, 3.29, 'o'], [19.209, 67.66, 3.07, 'y'], [19.803, 70.27, 3.83, 'y'], [12.558, 69.79, 3.85, 'w'], [11.523, 69.33, 3.82, 'r'],
    /* うしかい座・ふたご座・アンドロメダ座・やまねこ座 */
    [14.261, 19.18, -0.05, 'o'], [15.032, 40.39, 3.5, 'w'], [14.535, 38.31, 3.0, 'w'], [7.577, 31.89, 1.58, 'w'], [7.755, 28.03, 1.14, 'o'],
    [0.140, 29.09, 2.06, 'b'], [1.162, 35.62, 2.05, 'r'], [2.065, 42.33, 2.1, 'o'], [9.351, 34.39, 3.13, 'o'],
    /* ヘルクレス座・かんむり座 */
    [16.503, 21.49, 2.77, 'y'], [16.688, 31.60, 2.81, 'y'], [17.251, 36.81, 3.16, 'o'], [15.578, 26.71, 2.23, 'w']
  ];
  var COL = {
    b: [188, 206, 255], w: [234, 238, 255], y: [255, 244, 222], o: [255, 214, 164], r: [255, 186, 140]
  };
  var COLS = ['b', 'w', 'w', 'y', 'y', 'o', 'o', 'r'];

  /* 赤経・赤緯 → 高度・方位 */
  function equToHor(raDeg, decDeg) {
    var H = (LST * 15 - raDeg) * D2R, d = decDeg * D2R;
    var sl = Math.sin(LAT), cl = Math.cos(LAT), sd = Math.sin(d), cd = Math.cos(d), ch = Math.cos(H);
    var up = sl * sd + cl * cd * ch, north = cl * sd - sl * cd * ch, east = -cd * Math.sin(H);
    return { alt: Math.asin(U.clamp(up, -1, 1)), az: Math.atan2(east, north) };
  }
  /* 銀河座標 → 赤道座標（J2000） */
  var aNGP = 192.85948 * D2R, dNGP = 27.12825 * D2R, lNCP = 122.93192 * D2R;
  function galToEqu(l, b) {
    var sb = Math.sin(b), cb = Math.cos(b), dl = lNCP - l;
    var sd = Math.sin(dNGP) * sb + Math.cos(dNGP) * cb * Math.cos(dl);
    var ra = aNGP + Math.atan2(cb * Math.sin(dl), Math.cos(dNGP) * sb - Math.sin(dNGP) * cb * Math.cos(dl));
    return { ra: ra / D2R, dec: Math.asin(U.clamp(sd, -1, 1)) / D2R };
  }
  /* 大気の厚み（地平線近くの星は暗く・赤く） */
  function airmass(altDeg) {
    var a = Math.max(altDeg, -0.5);
    return 1 / (Math.sin(a * D2R) + 0.50572 * Math.pow(a + 6.07995, -1.6364));
  }

  /* 空の色（高度・度） */
  var SKY = [
    [-90, [16, 24, 38]], [0, [24, 34, 52]], [2, [21, 31, 49]], [5, [17, 26, 43]], [10, [12, 20, 36]], [18, [8, 14, 28]],
    [28, [6, 10, 22]], [40, [4, 7, 17]], [60, [3, 5, 13]], [90, [2, 4, 11]]
  ];
  function skyColor(e) {
    for (var i = 1; i < SKY.length; i++) {
      if (e <= SKY[i][0]) {
        var t = (e - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
        var c = U.mix(SKY[i - 1][1], SKY[i][1], U.smooth(t));
        /* 大気光：地平線から10〜20°あたりがほんのり緑 */
        var ag = Math.exp(-Math.pow((e - 13) / 9, 2)) * (e > 0 ? 1 : 0);
        c[0] += ag * 1.5; c[1] += ag * 5; c[2] += ag * 2;
        return c;
      }
    }
    return SKY[SKY.length - 1][1].slice();
  }

  var S = AR.sky = {
    skyColor: skyColor,
    stars: [],          /* またたく明るい星 {x, y, f, c} */
    equToHor: equToHor,

    build: function (cv, dpr) {
      var W = V.W, H = V.H, yh = V.yh;
      var x = cv.getContext('2d', { alpha: false });
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;

      /* 空 */
      var gr = x.createLinearGradient(0, 0, 0, yh), es = [70, 60, 45, 35, 28, 22, 18, 14, 10, 7, 5, 3, 2, 1, 0];
      var eTop = V.elevAt(V.cx, 0);
      gr.addColorStop(0, U.rgb(skyColor(eTop)));
      for (var i = 0; i < es.length; i++) {
        if (es[i] >= eTop) continue;
        var yy = V.yOfElev(es[i]);
        gr.addColorStop(U.clamp(yy / yh, 0, 1), U.rgb(skyColor(es[i])));
      }
      x.fillStyle = gr; x.fillRect(0, 0, W, yh + 1);

      /* 湖面（ここは陸の層の穴から見える）：空の色を映した暗い水 */
      var gw = x.createLinearGradient(0, yh, 0, H);
      for (i = 0; i <= 8; i++) {
        var yy2 = yh + (H - yh) * i / 8, e2 = V.elevAt(V.cx, 2 * yh - yy2), refl = 0.62 - 0.3 * i / 8;
        var c2 = skyColor(Math.max(0.2, e2));
        gw.addColorStop(i / 8, U.rgb([c2[0] * refl + 3, c2[1] * refl + 5, c2[2] * refl + 9]));
      }
      x.fillStyle = gw; x.fillRect(0, yh, W, H - yh);

      this.drawMilkyWay(x);
      this.drawStars(x, dpr);
    },

    /* 天の川（銀河座標から計算した帯。ちり（暗黒帯）で切れ込みを入れる） */
    drawMilkyWay: function (x) {
      var spr = U.glowSprite(64, '205,212,235', 0.05);
      var o = {}, F = V.F, rng = U.rng(77);
      var lumL = function (l) {
        var d = l / D2R;
        d = ((d % 360) + 360) % 360;
        var v = 0.42 + 0.25 * Math.cos(d * D2R);
        v += 0.55 * Math.exp(-Math.pow((d - 76) / 14, 2));   /* はくちょう座の星雲 */
        v += 0.3 * Math.exp(-Math.pow((d - 118) / 16, 2));   /* カシオペヤ */
        v += 0.18 * Math.exp(-Math.pow((d - 150) / 12, 2));  /* ペルセウス */
        return v;
      };
      x.globalCompositeOperation = 'lighter';
      for (var l = 0; l < 360; l += 1.1) {
        for (var b = -22; b <= 22; b += 1.1) {
          var lj = (l + rng.range(-0.55, 0.55)) * D2R, bj = (b + rng.range(-0.55, 0.55)) * D2R, bd = bj / D2R, ld = lj / D2R;
          var I = lumL(lj) * (0.75 * Math.exp(-bd * bd / (2 * 4.2 * 4.2)) + 0.35 * Math.exp(-bd * bd / (2 * 11 * 11)));
          /* 暗黒帯（はくちょう座のグレートリフトなど）とまだらな雲 */
          var lane = Math.exp(-Math.pow((bd - 1.6 - 1.8 * Math.sin(ld * 0.09)) / 1.7, 2)) * U.sstep(50, 62, ld) * (1 - U.sstep(95, 110, ld));
          var dust = U.fbm2(ld * 0.12, bd * 0.2, 5, 4);
          I *= (1 - 0.8 * lane) * (0.45 + 1.1 * dust * dust);
          if (I < 0.03) continue;
          var e = galToEqu(lj, bj), h = equToHor(e.ra, e.dec);
          if (h.alt < -0.02) continue;
          if (!V.altaz(h.alt, h.az, o)) continue;
          if (o.x < -40 || o.x > V.W + 40 || o.y < -40 || o.y > V.yh + 10) continue;
          var ext = Math.pow(10, -0.4 * 0.25 * (airmass(h.alt / D2R) - 1));
          var sz = 3.4 * D2R * F;
          x.globalAlpha = Math.min(1, I * 0.05 * ext);
          x.drawImage(spr, o.x - sz / 2, o.y - sz / 2, sz, sz);
        }
      }
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
      this.mwLum = lumL;
    },

    /* 星：明るい星は実際の並び、ほかは等級の分布にしたがってばらまく */
    drawStars: function (x, dpr) {
      var o = {}, rng = U.rng(2024), list = [], i, yaw = V.yaw;
      for (i = 0; i < CAT.length; i++) {
        var c = CAT[i], h = equToHor(c[0] * 15, c[1]);
        list.push({ alt: h.alt, az: h.az, m: c[2], c: COL[c[3]], cat: true });
      }
      /* 天球上で一様に（画面に入る範囲） */
      var n = 9000, s0 = Math.sin(-1 * D2R), s1 = Math.sin(72 * D2R);
      for (i = 0; i < n; i++) {
        var az = yaw + rng.range(-62, 62) * D2R, alt = Math.asin(rng.range(s0, s1));
        var m = 8.2 + Math.log(rng() || 1e-6) / Math.LN10 / 0.46;
        if (m < 3.0) m = 3.0 + rng() * 1.5;
        list.push({ alt: alt, az: az, m: m, c: COL[COLS[rng.int(0, COLS.length - 1)]] });
      }
      /* 天の川に沿った小さな星の群れ */
      if (this.mwLum) {
        for (i = 0; i < 5000; i++) {
          var l = rng() * U.TAU, b = rng.gauss() * 5 * D2R;
          if (rng() > this.mwLum(l) * 0.9) continue;
          var e = galToEqu(l, b), hh = equToHor(e.ra, e.dec);
          list.push({ alt: hh.alt, az: hh.az, m: 7.0 + rng() * 1.4, c: COL[COLS[rng.int(0, 4)]] });
        }
      }
      var glowS = {}, keyOf = function (cc) { return cc.join(','); };
      var px = 1 / dpr;
      this.stars.length = 0;
      x.globalCompositeOperation = 'lighter';
      for (i = 0; i < list.length; i++) {
        var st = list[i], ad = st.alt / D2R;
        if (ad < -0.3) continue;
        if (!V.altaz(st.alt, st.az, o)) continue;
        if (o.x < -4 || o.x > V.W + 4 || o.y < -4 || o.y > V.yh + 2) continue;
        var mm = st.m + 0.22 * (airmass(ad) - 1);
        var f = Math.pow(10, -0.4 * (mm - 6));                 /* 6等 = 1 */
        /* 地平線近くは赤み */
        var red = U.sstep(12, 1, ad), col = [st.c[0], st.c[1] * (1 - 0.18 * red), st.c[2] * (1 - 0.4 * red)];
        if (f < 2.2) {
          var a = Math.min(1, 0.07 + 0.36 * Math.sqrt(f));
          x.fillStyle = U.rgba(col[0], col[1], col[2], a);
          var sz = Math.max(px, 0.9);
          x.fillRect(o.x - sz / 2, o.y - sz / 2, sz, sz);
        } else {
          var k = keyOf([col[0] | 0, col[1] | 0, col[2] | 0]);
          var sp = glowS[k] || (glowS[k] = U.glowSprite(48, (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0), 0.08));
          var r = 1.6 + 1.25 * Math.log(f) / Math.LN2;
          x.globalAlpha = Math.min(1, 0.45 + 0.1 * Math.log(f));
          x.drawImage(sp, o.x - r, o.y - r, r * 2, r * 2);
          x.globalAlpha = 1;
          x.fillStyle = U.rgba(255, 255, 255, Math.min(1, 0.3 + f * 0.04));
          var cs = Math.max(px, Math.min(1.8, 0.7 + f * 0.012));
          x.fillRect(o.x - cs / 2, o.y - cs / 2, cs, cs);
          if (mm < 3.6) this.stars.push({ x: o.x, y: o.y, f: f, c: col, cat: !!st.cat });
        }
        /* 湖面への映り込み（明るい星だけ、少し縦にのびる） */
        if (f > 6) {
          var ry = 2 * V.yh - o.y;
          if (ry < V.H) {
            x.fillStyle = U.rgba(col[0], col[1], col[2], Math.min(0.5, 0.05 + 0.02 * f));
            x.fillRect(o.x - 0.6, ry - 1.4, 1.2, 2.8);
          }
        }
      }
      x.globalCompositeOperation = 'source-over';
    }
  };
})(window);
