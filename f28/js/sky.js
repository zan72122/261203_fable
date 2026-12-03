/* 砂丘 — 空と光（太陽の高さで色が変わる）
   値はすべて線形の明るさ。最後に SD.tone でトーンマップして sRGB にする。 */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U, DEG = U.DEG;

  /* 太陽高度ごとの色（線形） */
  var KEYS = [20, 12, 6, 2, 0, -2, -5, -9];
  var ZEN = [[0.055, 0.15, 0.50], [0.065, 0.16, 0.48], [0.085, 0.165, 0.42], [0.105, 0.155, 0.36], [0.105, 0.13, 0.30], [0.08, 0.09, 0.22], [0.035, 0.045, 0.11], [0.008, 0.011, 0.03]];
  var HSUN = [[0.75, 0.72, 0.66], [0.95, 0.78, 0.55], [1.15, 0.72, 0.38], [1.25, 0.58, 0.22], [1.10, 0.42, 0.13], [0.85, 0.28, 0.10], [0.38, 0.13, 0.07], [0.05, 0.03, 0.04]];
  var HANTI = [[0.42, 0.52, 0.66], [0.45, 0.52, 0.64], [0.52, 0.52, 0.60], [0.58, 0.48, 0.54], [0.52, 0.40, 0.48], [0.32, 0.26, 0.38], [0.11, 0.10, 0.19], [0.02, 0.02, 0.05]];

  function keyed(tab, e, out) {
    var n = KEYS.length;
    if (e >= KEYS[0]) { out[0] = tab[0][0]; out[1] = tab[0][1]; out[2] = tab[0][2]; return out; }
    if (e <= KEYS[n - 1]) { out[0] = tab[n - 1][0]; out[1] = tab[n - 1][1]; out[2] = tab[n - 1][2]; return out; }
    for (var i = 0; i < n - 1; i++) {
      if (e <= KEYS[i] && e >= KEYS[i + 1]) {
        var t = (KEYS[i] - e) / (KEYS[i] - KEYS[i + 1]);
        t = t * t * (3 - 2 * t);
        for (var c = 0; c < 3; c++) out[c] = tab[i][c] + (tab[i + 1][c] - tab[i][c]) * t;
        return out;
      }
    }
    return out;
  }

  /* トーンマップ表：線形 0..8 → 0..255 */
  var TONE_N = 8192, TONE_S = 1024;
  var tone = new Uint8Array(TONE_N);
  (function () {
    for (var i = 0; i < TONE_N; i++) {
      var x = i / TONE_S * 0.8;
      /* フィルムのような S 字（ACES 近似） */
      var y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
      y = y <= 0.0031308 ? y * 12.92 : 1.055 * Math.pow(y, 1 / 2.4) - 0.055;
      tone[i] = Math.round(U.clamp(y, 0, 1) * 255);
    }
  })();
  SD.tone = { lut: tone, N: TONE_N, S: TONE_S };

  var S = SD.sky = {
    e: 12, az: 0,         /* 太陽の高度[度]・方位[rad]（北=0、東が正） */
    Lx: 0, Ly: 1, Lz: 0,  /* 太陽へ向かう単位ベクトル */
    sun: [1, 1, 1], amb: [0.3, 0.35, 0.45], zen: [0, 0, 0], hsun: [0, 0, 0], hanti: [0, 0, 0],
    expo: 1, dust: 0,
    canvas: null, cctx: null, img: null, cw: 0, ch: 0, stamp: -1,

    setSun: function (e, az) {
      this.e = e; this.az = az;
      var ce = Math.cos(e * DEG), se = Math.sin(e * DEG);
      this.Lx = Math.sin(az) * ce; this.Ly = Math.cos(az) * ce; this.Lz = se;
      keyed(ZEN, e, this.zen); keyed(HSUN, e, this.hsun); keyed(HANTI, e, this.hanti);
      /* 大気を通った太陽の色（空気の厚さ → 青から先に弱まる） */
      var ee = Math.max(e, -1.5);
      var m = 1 / (Math.sin(Math.max(ee, -0.5) * DEG) + 0.15 * Math.pow(Math.max(ee, -0.5) + 3.885, -1.253));
      var beta = [0.040, 0.085, 0.185], aer = 0.022 + this.dust * 0.04;
      var I = 3.1 * U.sstep(-1.2, 0.6, e);
      for (var c = 0; c < 3; c++) this.sun[c] = I * Math.exp(-(beta[c] + aer) * m);
      /* 空からの光（地面の陰を照らす） */
      for (var c2 = 0; c2 < 3; c2++) this.amb[c2] = (this.zen[c2] * 0.72 + this.hanti[c2] * 0.28) * 0.85;
      /* 目のなれ（夕暮れは少し明るく見る） */
      this.expo = 1.0 + 0.55 * U.sstep(4, -6, e);
    },

    /* 空の色。daz: 太陽からの方位差[rad]、el: 見上げる角度[度] */
    col: function (daz, el, out) {
      var e = this.e, ad = Math.abs(daz);
      var w = 0.5 + 0.5 * Math.cos(ad); w = w * w;
      var hr = this.hanti[0] + (this.hsun[0] - this.hanti[0]) * w;
      var hg = this.hanti[1] + (this.hsun[1] - this.hanti[1]) * w;
      var hb = this.hanti[2] + (this.hsun[2] - this.hanti[2]) * w;
      var a = el < 0 ? 0 : el;
      var t = 1 - Math.exp(-a / (4.2 + 3 * U.sat(e / 15)));
      t = Math.pow(t, 0.8);
      var r = hr + (this.zen[0] - hr) * t, gg = hg + (this.zen[1] - hg) * t, b = hb + (this.zen[2] - hb) * t;
      /* 太陽のまわりの明るさ（前方散乱） */
      var ce = Math.cos(e * DEG), se = Math.sin(e * DEG), cl = Math.cos(a * DEG), sl = Math.sin(a * DEG);
      var cosT = ce * cl * Math.cos(daz) + se * sl, th = Math.acos(U.clamp(cosT, -1, 1));
      var hz = 1 - 0.6 * t;
      var gl = (0.6 * Math.exp(-th / 0.04) + 0.22 * Math.exp(-th / 0.17) + 0.07 * Math.exp(-th / 0.6)) * hz;
      var vis = U.sstep(-4, 1, e);
      r += this.sun[0] * gl * vis * 0.5; gg += this.sun[1] * gl * vis * 0.5; b += this.sun[2] * gl * vis * 0.5;
      /* 砂ぼこり：地平線ぞいが黄土色にかすむ */
      if (this.dust > 0) {
        var dz = this.dust * (1 - t * 0.7) * 0.6;
        var dr = (this.sun[0] * 0.18 + this.amb[0] * 0.8), dg = (this.sun[1] * 0.14 + this.amb[1] * 0.6), db = (this.sun[2] * 0.10 + this.amb[2] * 0.4);
        r += (dr - r) * dz; gg += (dg - gg) * dz; b += (db - b) * dz;
      }
      out[0] = r; out[1] = gg; out[2] = b;
      return out;
    },

    /* 空を小さな画像で作って画面いっぱいに広げる */
    build: function (view) {
      var cw = Math.max(48, Math.round(view.W / 7)), ch = Math.max(48, Math.round(view.H / 7));
      if (!this.canvas || this.cw !== cw || this.ch !== ch) {
        this.canvas = U.makeCanvas(cw, ch); this.cctx = this.canvas.getContext('2d');
        this.img = this.cctx.createImageData(cw, ch); this.cw = cw; this.ch = ch;
      }
      var d = this.img.data, R = SD.render, out = [0, 0, 0], lut = tone, ex = this.expo * TONE_S;
      var sx = R.Wi / cw, sy = R.Hi / ch, F = R.F;
      for (var y = 0; y < ch; y++) {
        var yy = (y + 0.5) * sy;
        for (var x = 0; x < cw; x++) {
          var xc = ((x + 0.5) * sx - R.Wi * 0.5) / F, th = Math.atan(xc);
          var el = Math.atan((R.hy - yy) / F * Math.cos(th)) / DEG;
          var daz = U.wrap(R.yaw + th - this.az);
          this.col(daz, el, out);
          var o = (y * cw + x) * 4, dith = (((x * 7 + y * 13) & 7) - 3.5) * 0.25;
          d[o] = Math.min(255, lut[Math.min(TONE_N - 1, (out[0] * ex) | 0)] + dith);
          d[o + 1] = Math.min(255, lut[Math.min(TONE_N - 1, (out[1] * ex) | 0)] + dith);
          d[o + 2] = Math.min(255, lut[Math.min(TONE_N - 1, (out[2] * ex) | 0)] + dith);
          d[o + 3] = 255;
        }
      }
      this.cctx.putImageData(this.img, 0, 0);
    },

    /* 星（夜になるとうっすら） */
    stars: null,
    buildStars: function () {
      var r = U.rng(77), a = [];
      for (var i = 0; i < 260; i++) a.push({ x: r(), y: r() * 0.62, m: Math.pow(r(), 3), tw: r() * 6.28 });
      this.stars = a;
    }
  };
  U.wrap = function (a) { while (a > Math.PI) a -= U.TAU; while (a < -Math.PI) a += U.TAU; return a; };
})(window);
