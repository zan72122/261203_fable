/* 干潮と満潮 — 空（夕方前の光）・遠くの陸・雲・月。
   空の色は「方向 → 色」の関数にして、画面の空と、水面・濡れた砂への映り込みの両方で同じものを使う。 */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, SUN = TD.SUN;
  var pn = U.pn, fbm = U.fbm, sstep = U.sstep, exp = Math.exp;

  /* 遠くの陸の高さ（仰角, rad）。0 なら陸なし */
  function landTop(az) {
    var h = 0;
    /* 左：岬と低い山（木の並ぶ丘）。海へなだらかに下がる */
    if (az > -1.10 && az < -0.30) {
      var k = sstep(-1.08, -0.86, az);
      var tail = 1 - sstep(-0.62, -0.31, az);
      var hill = 0.0068 + 0.0078 * sstep(-0.98, -0.80, az) * (1 - sstep(-0.80, -0.58, az));
      hill += 0.0020 * pn(az * 9, 1.3) + 0.0009 * pn(az * 37, 2.1);
      hill = hill * tail * tail * (3 - 2 * tail);
      /* 木のでこぼこ */
      hill += 0.0005 * Math.abs(pn(az * 160, 5.7)) * U.sat(hill / 0.002);
      h = Math.max(h, k * hill);
    }
    /* 右：沖の島（丸い背） */
    if (az > 0.15 && az < 0.42) {
      var q = (az - 0.275) / 0.12;
      if (q > -1 && q < 1) {
        var isl = (1 - q * q); isl = Math.sqrt(isl) * 0.0030 + 0.0016 * Math.exp(-((az - 0.245) * (az - 0.245)) / 0.0004);
        isl += 0.00025 * pn(az * 80, 8.2);
        h = Math.max(h, isl - 0.0006);
      }
    }
    /* 右の奥：対岸のうすい陸 */
    if (az > 0.44) {
      var k3 = sstep(0.44, 0.62, az);
      h = Math.max(h, k3 * (0.0018 + 0.0008 * pn(az * 14, 3.3) + 0.0003 * pn(az * 70, 1.1)));
    }
    return h;
  }

  /* 空の色（0..255 の浮動小数） */
  function skyCol(az, el, o) {
    var e = el < 0 ? 0 : el;
    var ce = Math.cos(e), dx = ce * Math.sin(az), dy = Math.sin(e), dz = ce * Math.cos(az);
    var cg = dx * SUN.x + dy * SUN.y + dz * SUN.z;
    if (cg > 1) cg = 1; if (cg < -1) cg = -1;
    var gam = Math.acos(cg);
    var warm = (cg + 1) * 0.5; warm = warm * warm * warm;
    /* 地平線近く ⇔ 天頂 */
    var hr = 204 + 50 * warm, hg = 212 + 6 * warm, hb = 222 - 50 * warm;
    var t = 1 - exp(-e / 0.17); t = Math.pow(t, 0.85);
    var zr = 84 + 30 * warm, zg = 132 + 16 * warm, zb = 200 - 6 * warm;
    var r = hr + (zr - hr) * t, gg = hg + (zg - hg) * t, b = hb + (zb - hb) * t;
    /* 太陽のまわりの光 */
    var glow = exp(-gam / 0.11) * 0.5 + exp(-gam / 0.42) * 0.32;
    r += 255 * glow * 0.42; gg += 205 * glow * 0.42; b += 150 * glow * 0.42;
    /* 地平線のもや */
    var hz = exp(-e / 0.022);
    r += (236 + 14 * warm - r) * hz * 0.55; gg += (226 + 2 * warm - gg) * hz * 0.55; b += (214 - 26 * warm - b) * hz * 0.55;

    /* 低い積雲（地平線ぞいの帯） */
    if (e < 0.13) {
      var band = sstep(0.003, 0.012, e) * (1 - sstep(0.05, 0.12, e));
      if (band > 0) {
        var u = az * 11, v = e * 95;
        var d = fbm(u, v * 2.2 + 3.1, 5) * 0.5 + 0.5;
        var cov = 0.30 + 0.12 * pn(az * 2.2, 9.1);
        var c = sstep(1 - cov, 1 - cov + 0.16, d) * band;
        if (c > 0.002) {
          /* 太陽側が明るい・下が少し暗い */
          var lit = 0.55 + 0.45 * U.sat((fbm(u + 0.35, v * 2.2 + 3.1 + 0.25, 3) * 0.5 + 0.5 - d) * 6 + 0.5);
          lit *= 0.8 + 0.2 * sstep(0.004, 0.03, e);
          var cr = (168 + (255 - 168) * lit) * (0.92 + 0.08 * warm) + 20 * warm * lit;
          var cgc = 172 + (238 - 172) * lit - 6 * warm * (1 - lit);
          var cb = 192 + (222 - 192) * lit - 30 * warm * lit;
          /* 遠い雲はもやにかすむ */
          var fade = 0.55 + 0.45 * sstep(0.004, 0.04, e);
          c *= fade;
          r += (cr - r) * c; gg += (cgc - gg) * c; b += (cb - b) * c;
        }
      }
    }
    /* 高い巻雲（すじ雲） */
    if (e > 0.06 && e < 1.0) {
      var bd = sstep(0.06, 0.16, e) * (1 - sstep(0.6, 1.0, e));
      var su = az * 2.6 + e * 1.4, sv = e * 26;
      var dd = fbm(su, sv, 4) * 0.5 + 0.5;
      var streak = fbm(su * 5.0 + sv * 0.2, sv * 0.35, 3) * 0.5 + 0.5;
      var cc = sstep(0.52, 0.78, dd) * (0.45 + 0.55 * streak) * bd * 0.55;
      if (cc > 0.002) {
        var wr = 255, wg = 242 - 10 * warm, wb = 228 - 30 * warm;
        r += (wr - r) * cc; gg += (wg - gg) * cc; b += (wb - b) * cc;
      }
    }
    /* 遠くの陸 */
    var lt = landTop(az);
    if (lt > 0 && e < lt + 0.0008) {
      var edge = U.sat((lt - e) / 0.0008 + 0.0);
      /* 遠さで色が変わる（右の島はより淡い） */
      var far = az > 0 ? 0.62 : 0.38;
      var lr = 118 + 70 * far + 20 * warm, lg = 136 + 60 * far + 6 * warm, lb = 166 + 44 * far - 10 * warm;
      /* 斜面の陰影（左の丘は右から光） */
      var sh = az < 0 ? 0.92 + 0.08 * U.sat(pn(az * 30, e * 400 + 1) + 0.5) : 1;
      lr *= sh; lg *= sh; lb *= sh;
      /* ふもとはもやで白っぽい */
      var mist = exp(-e / 0.0035) * 0.45;
      lr += (232 - lr) * mist; lg += (228 - lg) * mist; lb += (222 - lb) * mist;
      r += (lr - r) * edge; gg += (lg - gg) * edge; b += (lb - b) * edge;
    }
    o[0] = r > 255 ? 255 : r; o[1] = gg > 255 ? 255 : gg; o[2] = b > 255 ? 255 : b;
    return o;
  }

  var S = TD.sky = {
    canvas: null, h: 0,
    /* 映り込み用の表：仰角 0..70°（0.1°刻み）× 方位 -50..50°（0.5°刻み） */
    ELN: 700, AZN: 201, tab: null,
    col: skyCol,
    landTop: landTop,
    /* 水面用の小さな表：仰角 0..50°（0.25°刻み）× 方位 -50..50°（1°刻み） */
    WEL: 200, WAZ: 101, wtab: null,
    buildTab: function () {
      if (this.tab) return;
      var wt = this.wtab = new Uint8Array(200 * 101 * 3), oo = [0, 0, 0];
      for (var a = 0; a < 200; a++) for (var b = 0; b < 101; b++) {
        skyCol((b - 50) * Math.PI / 180, (a * 0.25) * Math.PI / 180, oo);
        var kw = (a * 101 + b) * 3; wt[kw] = oo[0]; wt[kw + 1] = oo[1]; wt[kw + 2] = oo[2];
      }
      var ELN = this.ELN, AZN = this.AZN, tab = this.tab = new Uint8Array(ELN * AZN * 3), o = [0, 0, 0];
      for (var i = 0; i < ELN; i++) {
        var el = (i / 10) * Math.PI / 180;
        for (var j = 0; j < AZN; j++) {
          var az = ((j * 0.5) - 50) * Math.PI / 180;
          skyCol(az, el, o);
          var k = (i * AZN + j) * 3;
          tab[k] = o[0]; tab[k + 1] = o[1]; tab[k + 2] = o[2];
        }
      }
    },
    /* 画面の空を1枚に焼く（CSS解像度） */
    build: function () {
      var W = V.W, sh = Math.ceil(cam.yh) + 3, sc = 1;
      if (!this.canvas || this.canvas.width !== Math.ceil(W * sc) || this.canvas.height !== Math.ceil(sh * sc)) this.canvas = U.makeCanvas(W * sc, sh * sc);
      this.h = sh;
      var cw = this.canvas.width, ch = this.canvas.height, c = this.canvas.getContext('2d');
      var img = c.createImageData(cw, ch), d = img.data, o = [0, 0, 0], q = {};
      for (var y = 0; y < ch; y++) {
        for (var x = 0; x < cw; x++) {
          cam.scrDir((x + 0.5) / sc, (y + 0.5) / sc, q);
          skyCol(q.az, q.el, o);
          var k = (y * cw + x) * 4;
          /* わずかなディザ（グラデーションの段を消す） */
          var n = (U.hash2(x, y) - 0.5) * 1.6;
          d[k] = o[0] + n; d[k + 1] = o[1] + n; d[k + 2] = o[2] + n; d[k + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
    },
    draw: function (ctx) {
      ctx.drawImage(this.canvas, 0, 0, V.W, this.h);
    }
  };

  /* ---------- 月 ---------- */
  var M = TD.moon = {
    n: 1, R: 30, x: 0, y: 0, el: 0, az: 0, sprW: null, sprWarm: null,
    elLow: 0.05, elHigh: 0.2,
    layout: function () {
      var W = V.W, H = V.H;
      this.R = U.clamp(0.034 * Math.min(W, H), 22, 50);
      var q = cam.scrDir(cam.cx, 0, {});
      var rAng = this.R / cam.f;
      this.elHigh = Math.min(0.36, q.el - rAng * 1.6 - 0.012);
      this.elLow = 0.012 + rAng * 1.25;
      this.build();
      this.place();
    },
    place: function () {
      var n = this.n;
      this.el = this.elLow + (this.elHigh - this.elLow) * n;
      this.az = -0.20 - (1 - n) * 0.07;
      var p = cam.dirP(this.az, this.el, {});
      this.x = p.x; this.y = p.y;
      /* n=1 のとき画面上端から少し下 */
    },
    build: function () {
      var R = Math.ceil(this.R * Math.min(2, Math.max(1, V.dpr))), s = Math.ceil(R * 2.6);
      this.sprW = drawMoon(R, s, false);
      this.sprWarm = drawMoon(R, s, true);
      this.sprScale = this.R / R;
    },
    draw: function (ctx) {
      var n = this.n, warm = U.sstep(0.45, 0.0, n);
      var spr = this.sprW, sw = spr.width * this.sprScale;
      var squash = 1 - 0.07 * U.sstep(0.25, 0.0, n);
      var al = 0.95 - 0.12 * warm;
      ctx.save();
      ctx.translate(this.x, this.y); ctx.scale(1, squash);
      ctx.globalAlpha = al * (1 - warm);
      if (1 - warm > 0.01) ctx.drawImage(spr, -sw / 2, -sw / 2, sw, sw);
      ctx.globalAlpha = al * warm;
      if (warm > 0.01) ctx.drawImage(this.sprWarm, -sw / 2, -sw / 2, sw, sw);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  };

  /* 昼の月（右から光の当たる、ふくらんだ月） */
  function drawMoon(R, s, warm) {
    var c = U.makeCanvas(s, s), x = c.getContext('2d'), cx = s / 2, cy = s / 2;
    var img = x.createImageData(s, s), d = img.data;
    /* 光の向き（右・やや下） */
    var lx = 0.62, ly = 0.16, lz = 0.77, ll = Math.sqrt(lx * lx + ly * ly + lz * lz); lx /= ll; ly /= ll; lz /= ll;
    var base = warm ? [255, 226, 186] : [246, 246, 240];
    for (var j = 0; j < s; j++) {
      for (var i = 0; i < s; i++) {
        var u = (i + 0.5 - cx) / R, v = (j + 0.5 - cy) / R, rr = u * u + v * v, k = (j * s + i) * 4;
        if (rr > 1.0) {
          /* うすい光のかさ */
          var rd = Math.sqrt(rr), hal = Math.exp(-(rd - 1) * 3.2) * 0.10 * (rd < 2.2 ? 1 : 0);
          d[k] = base[0]; d[k + 1] = base[1]; d[k + 2] = base[2]; d[k + 3] = Math.max(0, hal * 255);
          continue;
        }
        var w = Math.sqrt(1 - rr);
        /* 照らされ方（明暗境界は少しぼかす） */
        var lam = u * lx + v * ly + w * lz;
        var lit = U.sstep(-0.10, 0.12, lam);
        /* 海（暗い所）：日本で「うさぎ」に見える並び */
        var wu = u + 0.06 * U.pn(u * 4 + 2, v * 4), wv2 = v + 0.06 * U.pn(u * 4 + 9, v * 4 + 3);
        var mare = 0;
        mare = Math.max(mare, blob(wu, wv2, -0.36, -0.36, 0.30, 0.24));   /* 雨の海 */
        mare = Math.max(mare, blob(wu, wv2, 0.14, -0.38, 0.19, 0.17));    /* 晴れの海 */
        mare = Math.max(mare, blob(wu, wv2, 0.00, -0.14, 0.12, 0.10));    /* 蒸気の海 */
        mare = Math.max(mare, blob(wu, wv2, 0.30, -0.06, 0.21, 0.17));    /* 静かの海 */
        mare = Math.max(mare, blob(wu, wv2, 0.64, -0.30, 0.11, 0.10));    /* 危難の海 */
        mare = Math.max(mare, blob(wu, wv2, 0.54, 0.13, 0.12, 0.20));     /* 豊かの海 */
        mare = Math.max(mare, blob(wu, wv2, 0.32, 0.26, 0.10, 0.09));     /* 神酒の海 */
        mare = Math.max(mare, blob(wu, wv2, -0.62, -0.02, 0.24, 0.42));   /* 嵐の大洋 */
        mare = Math.max(mare, blob(wu, wv2, -0.16, 0.36, 0.17, 0.12));    /* 雲の海 */
        mare = Math.max(mare, blob(wu, wv2, -0.44, 0.36, 0.10, 0.09));    /* 湿りの海 */
        mare = Math.max(mare, blob(wu, wv2, -0.05, -0.72, 0.42, 0.07));   /* 氷の海 */
        mare *= 0.85 + 0.15 * U.pn(u * 9, v * 9);
        var tone = 1 - 0.17 * mare + 0.025 * U.fbm(u * 7, v * 7, 2);
        /* 南のクレーター（明るい点と光条） */
        var ty = Math.sqrt((u + 0.05) * (u + 0.05) + (v - 0.66) * (v - 0.66));
        tone += 0.10 * Math.exp(-ty * ty / 0.0025);
        /* 縁は少し暗い（ほぼ平らな月面） */
        tone *= 0.88 + 0.12 * Math.pow(w, 0.4);
        var a = lit * (0.86 + 0.14 * tone);
        d[k] = base[0] * tone; d[k + 1] = base[1] * tone; d[k + 2] = base[2] * (tone * 0.98 + 0.02);
        d[k + 3] = Math.min(255, a * 255);
      }
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function blob(u, v, x0, y0, rx, ry) {
    var a = (u - x0) / rx, b = (v - y0) / ry, r = Math.sqrt(a * a + b * b);
    return U.sstep(1.15, 0.75, r);
  }
})(window);
