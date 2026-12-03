'use strict';
/* 石けん膜の光学
   - 薄膜干渉: 膜の厚さ → 反射色（分光して計算した実際のニュートン色列）
   - フレネル反射: 斜めに見るほど強く映り込む（縁が光る理由）
   - 映り込み: 膜の表側（凸面）は景色を正立で、裏側（凹面）は倒立で映す
   - RevFilm: 回転体（筒・ドーム・球）の膜を小さなテクスチャに毎フレーム描く */
(function (BB) {
  var TAU = BB.TAU;

  // ---------------------------------------------------------------
  // 1) 膜厚 → 干渉色 LUT
  // ---------------------------------------------------------------
  var LUT_N = 1024, LUT_MAX = 1500;           // 横軸: 厚さ×cosθt [nm]
  var LK = (LUT_N - 1) / LUT_MAX;
  var filmLUT = new Float32Array(LUT_N * 3);
  var N_FILM = 1.33;

  function gauss(l, mu, s1, s2) {
    var t = (l - mu) / (l < mu ? s1 : s2);
    return Math.exp(-0.5 * t * t);
  }
  (function buildFilmLUT() {
    var lam = [], cx = [], cy = [], cz = [];
    var l;
    for (l = 385; l <= 735; l += 5) {
      lam.push(l);
      // CIE1931 等色関数の解析近似 (Wyman, Sloan, Shirley 2013)
      cx.push(1.056 * gauss(l, 599.8, 37.9, 31.0) + 0.362 * gauss(l, 442.0, 16.0, 26.7) - 0.065 * gauss(l, 501.1, 20.4, 26.2));
      cy.push(0.821 * gauss(l, 568.8, 46.9, 40.5) + 0.286 * gauss(l, 530.9, 16.3, 31.1));
      cz.push(1.217 * gauss(l, 437.0, 11.8, 36.0) + 0.681 * gauss(l, 459.0, 26.0, 13.8));
    }
    function toRGB(X, Y, Z) {
      return [
        3.2406 * X - 1.5372 * Y - 0.4986 * Z,
        -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
        0.0557 * X - 0.2040 * Y + 1.0570 * Z
      ];
    }
    var i, k, X = 0, Y = 0, Z = 0;
    for (k = 0; k < lam.length; k++) { X += cx[k]; Y += cy[k]; Z += cz[k]; }
    var white = toRGB(X, Y, Z);
    for (i = 0; i < LUT_N; i++) {
      var d = i / LK;                      // nm
      X = Y = Z = 0;
      for (k = 0; k < lam.length; k++) {
        // 表と裏の反射光の位相差。片方だけ半波長ずれるので sin^2 になる
        var sn = Math.sin(TAU * N_FILM * d / lam[k]);
        var R = sn * sn;
        X += R * cx[k]; Y += R * cy[k]; Z += R * cz[k];
      }
      var c = toRGB(X, Y, Z);
      // 平均 0.5 → 1 に正規化
      var r = Math.max(0, c[0] / white[0]) * 2;
      var g = Math.max(0, c[1] / white[1]) * 2;
      var b = Math.max(0, c[2] / white[2]) * 2;
      // 高次（厚い膜）ほど色が淡くなるのは計算から自然に出る
      filmLUT[i * 3] = r; filmLUT[i * 3 + 1] = g; filmLUT[i * 3 + 2] = b;
    }
  })();

  // 表示用: 膜厚 nm → CSS色（縁取りやリング上の膜に使う）
  BB.filmColor = function (nm, gain, alpha) {
    var i = BB.clamp((nm * LK) | 0, 0, LUT_N - 1) * 3;
    gain = gain || 1;
    function ch(v) { return Math.round(255 * Math.pow(BB.clamp(1 - Math.exp(-v * gain), 0, 1), 1 / 2.2)); }
    return 'rgba(' + ch(filmLUT[i]) + ',' + ch(filmLUT[i + 1]) + ',' + ch(filmLUT[i + 2]) + ',' + (alpha == null ? 1 : alpha) + ')';
  };
  BB.filmRGB = function (nm) {
    var i = BB.clamp((nm * LK) | 0, 0, LUT_N - 1) * 3;
    return [filmLUT[i], filmLUT[i + 1], filmLUT[i + 2]];
  };

  // ---------------------------------------------------------------
  // 2) フレネル（空気→石けん水 n=1.33、無偏光）
  // ---------------------------------------------------------------
  var FRES = new Float32Array(256);   // 膜1枚の平均反射率
  var COST = new Float32Array(256);   // 膜内の屈折角の cos
  var OCC1 = new Float32Array(256);   // 膜1枚が背景をさえぎる量(0..255)
  var OCC2 = new Float32Array(256);   // 膜2枚（表と裏）
  (function () {
    for (var i = 0; i < 256; i++) {
      var ci = (i + 0.5) / 256;
      var si = Math.sqrt(1 - ci * ci);
      var st = si / N_FILM, ct = Math.sqrt(1 - st * st);
      var rs = (ci - N_FILM * ct) / (ci + N_FILM * ct);
      var rp = (N_FILM * ci - ct) / (N_FILM * ci + ct);
      var F = 0.5 * (rs * rs + rp * rp);
      var Rf = 2 * F / (1 + F);          // 表面2つ分
      FRES[i] = Rf;
      COST[i] = ct;
      OCC1[i] = 255 * Rf;
      OCC2[i] = 255 * (1 - (1 - Rf) * (1 - Rf));
    }
  })();

  // ---------------------------------------------------------------
  // 3) まわりの景色（映り込み用）
  // ---------------------------------------------------------------
  var SUN = BB.SUN;
  // dir: x右, y上, z手前（カメラ側）。戻り値は線形のRGB（空は1を超える）
  function envColor(dx, dy, dz, out) {
    var el = Math.asin(BB.clamp(dy, -1, 1));
    var az = Math.atan2(dx, dz);                  // 0=カメラの背後, ±π=奥
    var r, g, b;
    // 空
    var t = Math.pow(1 - Math.max(0, dy), 3.2);
    r = BB.lerp(0.16, 0.86, t) * 1.5; g = BB.lerp(0.36, 0.95, t) * 1.5; b = BB.lerp(0.92, 1.06, t) * 1.5;
    // 太陽のまわりのにじみ（芯は別スプライトで描く）
    var cs = Math.max(0, dx * SUN[0] + dy * SUN[1] + dz * SUN[2]);
    var glow = 5.0 * Math.pow(cs, 90) + 1.1 * Math.pow(cs, 9);
    r += glow * 1.0; g += glow * 0.95; b += glow * 0.8;
    // 雲
    if (dy > 0.03) {
      var px = dx / (dy + 0.22), pz = dz / (dy + 0.22);
      var c = BB.fbm(px * 0.9 + 3.1, pz * 0.9 + 7.7, 11, 4);
      c = BB.smooth(0.50, 0.70, c) * BB.smooth(0.03, 0.2, dy);
      r = BB.lerp(r, 2.5, c * 0.85); g = BB.lerp(g, 2.5, c * 0.85); b = BB.lerp(b, 2.55, c * 0.85);
    }
    // 木立（地平線のまわり。奥ほど高い）
    var back = 0.5 - 0.5 * Math.cos(az);          // 0=背後, 1=奥
    var th = 0.10 + 0.34 * back + 0.22 * (BB.fbm(az * 2.2 + 5, 0.5, 23, 3) - 0.5) + 0.06 * (BB.fbm(az * 9, 1.5, 29, 2) - 0.5);
    var tm = 1 - BB.smooth(th - 0.035, th + 0.02, el);
    if (el < 0) tm = 1;
    if (tm > 0) {
      var leaf = BB.fbm(az * 14, el * 14 + 2, 31, 3);
      var lit = BB.smooth(th - 0.16, th, el) * (0.5 + 0.5 * Math.cos(az - Math.atan2(SUN[0], SUN[2])));
      var tr = 0.035 + 0.10 * leaf + 0.16 * lit, tg = 0.10 + 0.20 * leaf + 0.24 * lit, tb = 0.03 + 0.05 * leaf + 0.04 * lit;
      r = BB.lerp(r, tr, tm); g = BB.lerp(g, tg, tm); b = BB.lerp(b, tb, tm);
    }
    // 地面（芝）
    if (dy < 0) {
      var gt = BB.smooth(0, -0.25, dy);
      var grassN = BB.fbm(dx / (0.3 - dy) * 3, dz / (0.3 - dy) * 3, 37, 3);
      var gr = 0.20 + 0.14 * grassN, gg = 0.40 + 0.18 * grassN, gb = 0.10 + 0.05 * grassN;
      // 真下は石けん水のトレーが空を映して明るい
      var tray = BB.smooth(-0.55, -0.9, dy);
      gr = BB.lerp(gr, 0.42, tray); gg = BB.lerp(gg, 0.56, tray); gb = BB.lerp(gb, 0.70, tray);
      r = BB.lerp(r, gr, gt); g = BB.lerp(g, gg, gt); b = BB.lerp(b, gb, gt);
    }
    out[0] = r; out[1] = g; out[2] = b;
  }
  BB.envColor = envColor;

  // 法線(nx,ny) → 映り込む景色。表面は M[n]、裏面は M[-n]
  var MS = 256, MS1 = MS - 1, MSH = MS1 / 2;
  var matcap = new Float32Array(MS * MS * 3);
  (function () {
    var o = [0, 0, 0], i, j, k;
    for (j = 0; j < MS; j++) {
      for (i = 0; i < MS; i++) {
        var nx = (i + 0.5) / (MS / 2) - 1, ny = 1 - (j + 0.5) / (MS / 2);
        var l2 = nx * nx + ny * ny;
        if (l2 > 0.998) { var l = Math.sqrt(l2 / 0.998); nx /= l; ny /= l; l2 = 0.998; }
        var nz = Math.sqrt(1 - l2);
        envColor(2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1, o);
        k = (j * MS + i) * 3;
        matcap[k] = o[0]; matcap[k + 1] = o[1]; matcap[k + 2] = o[2];
      }
    }
    // 膜はゆれているので映り込みは少しぼける（最近傍参照のギザつきも消える）
    var tmp = new Float32Array(MS * MS * 3), pass, c;
    for (pass = 0; pass < 2; pass++) {
      for (j = 0; j < MS; j++) for (i = 0; i < MS; i++) for (c = 0; c < 3; c++) {
        var i0 = i > 0 ? i - 1 : i, i1 = i < MS1 ? i + 1 : i;
        tmp[(j * MS + i) * 3 + c] = (matcap[(j * MS + i0) * 3 + c] + 2 * matcap[(j * MS + i) * 3 + c] + matcap[(j * MS + i1) * 3 + c]) * 0.25;
      }
      for (j = 0; j < MS; j++) for (i = 0; i < MS; i++) for (c = 0; c < 3; c++) {
        var j0 = j > 0 ? j - 1 : j, j1 = j < MS1 ? j + 1 : j;
        matcap[(j * MS + i) * 3 + c] = (tmp[(j0 * MS + i) * 3 + c] + 2 * tmp[(j * MS + i) * 3 + c] + tmp[(j1 * MS + i) * 3 + c]) * 0.25;
      }
    }
  })();

  // ---------------------------------------------------------------
  // 4) 共通テーブル
  // ---------------------------------------------------------------
  var SN = 4096, SM = SN - 1, SKK = SN / TAU;
  var SIN = new Float32Array(SN);
  var i;
  for (i = 0; i < SN; i++) SIN[i] = Math.sin(i / SN * TAU);

  var SQ = new Float32Array(1024);     // sqrt(1-s^2)
  var PSIK = new Float32Array(1024);   // acos(s) を SIN表の位相単位で
  for (i = 0; i < 1024; i++) {
    var s = (i + 0.5) / 512 - 1;
    SQ[i] = Math.sqrt(Math.max(0, 1 - s * s));
    PSIK[i] = Math.acos(BB.clamp(s, -1, 1)) * SKK;
  }

  // 線形 → 表示値（肩のあるトーンカーブ + ガンマ）
  var TN = 2048, TK = 512;             // 入力 0..4
  var TONE = new Uint8Array(TN);
  for (i = 0; i < TN; i++) {
    var x = i / TK;
    TONE[i] = Math.round(255 * Math.pow(1 - Math.exp(-1.15 * x), 1 / 2.2));
  }
  var INV = new Float32Array(256);
  for (i = 1; i < 256; i++) INV[i] = 255 / i;

  // ---------------------------------------------------------------
  // 5) 回転体の膜テクスチャ
  //    行ごとに 半径・中心・傾き を与えると、膜の色と映り込みを塗る
  // ---------------------------------------------------------------
  function RevFilm(w, h) {
    this.w = w; this.h = h;
    this.canvas = BB.makeCanvas(w, h);
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(w, h);
    this.d32 = new Uint32Array(this.img.data.buffer);
    this.rowR = new Float32Array(h);      // 半径（テクセル）。0 なら空の行
    this.rowCx = new Float32Array(h);     // 中心x（テクセル）
    this.rowNy = new Float32Array(h);     // 法線の上向き成分
    this.rowCh = new Float32Array(h);     // 法線の水平成分の大きさ
    this.rowDepth = new Float32Array(h);  // 0=膜のてっぺん … 1=底（厚さの層）
    this.rowZc = new Float32Array(h);     // 模様の縦座標（ラジアン相当）
    this.rowRw = new Float32Array(h);     // 3D上の半径（割れる穴の計算用）
    this.prevX0 = new Int16Array(h).fill(1);
    this.prevX1 = new Int16Array(h).fill(0);
    this.DL = new Float32Array(512);      // 層の位置 → 膜厚[nm]
    this.setThickness(260, 1000, 1.25);
  }

  // e∈[-0.5,1.5] → 厚さ。上が薄く下が厚い（重力で石けん水が下がる）
  RevFilm.prototype.setThickness = function (top, bottom, gamma) {
    var DL = this.DL;
    for (var i = 0; i < 512; i++) {
      var e = i / 256 - 0.5;
      var t = e < 0 ? e * 0.5 : Math.pow(e, gamma);
      var v = top + (bottom - top) * t;
      DL[i] = v < 0 ? 0 : (v > 1420 ? 1420 : v);
    }
  };

  RevFilm.prototype.clearRows = function () {
    this.rowR.fill(0);
  };

  /* o = { time, turb, rot, gain, hole:{x,y,z,r,rim} | null } */
  RevFilm.prototype.render = function (o) {
    var w = this.w, h = this.h, d32 = this.d32;
    var rowR = this.rowR, rowCx = this.rowCx, rowNy = this.rowNy, rowCh = this.rowCh;
    var rowDepth = this.rowDepth, rowZc = this.rowZc, rowRw = this.rowRw;
    var prevX0 = this.prevX0, prevX1 = this.prevX1, DL = this.DL;
    var t = o.time, tb = o.turb, gain = (o.gain == null ? 1 : o.gain) * TK;
    var rot = o.rot || 0;
    // 模様の流れ（ゆっくり回りながら、うずを巻いて下へ流れる）
    var q1 = (t * 0.23 + rot) * SKK, q2 = (-t * 0.17 + 2 * rot + 1.3) * SKK;
    var q3 = (t * 0.31 + 3 * rot + 4.1) * SKK, q4 = (-t * 0.12 + 5 * rot + 2.2) * SKK;
    var W1 = 1.9 * SKK, W2 = 2.3 * SKK, W3 = 1.6 * SKK;
    var hole = o.hole || null;
    var hx = 0, hy = 0, hz = 0, hr = 0, hrim = 1;
    if (hole) { hx = hole.x; hy = hole.y; hz = hole.z; hr = hole.r; hrim = hole.rim; }
    var x, y;
    for (y = 0; y < h; y++) {
      var off = y * w;
      var px0 = prevX0[y], px1 = prevX1[y];
      var r = rowR[y];
      if (!(r > 0)) {
        if (px1 >= px0) d32.fill(0, off + px0, off + px1 + 1);
        prevX0[y] = 1; prevX1[y] = 0;
        continue;
      }
      var cx = rowCx[y];
      var x0 = Math.floor(cx - r - 2), x1 = Math.ceil(cx + r + 2);
      if (x0 < 0) x0 = 0;
      if (x1 > w - 1) x1 = w - 1;
      if (px1 >= px0) {
        if (px0 < x0) d32.fill(0, off + px0, off + Math.min(px1 + 1, x0));
        if (px1 > x1) d32.fill(0, off + Math.max(px0, x1 + 1), off + px1 + 1);
      }
      prevX0[y] = x0; prevX1[y] = x1;

      var invR = 1 / r, ch = rowCh[y], ny = rowNy[y], depth = rowDepth[y], zc = rowZc[y], rw = rowRw[y];
      var my = ((1 - ny) * MSH) | 0;
      var myF = my * MS, myB = (MS1 - my) * MS;
      var rp1 = (1.3 * zc) * SKK + q1, rp2 = (-2.1 * zc) * SKK + q2;
      var rp3 = (3.4 * zc) * SKK + q3, rp4 = (-4.7 * zc) * SKK + q4;
      var dy = y + 0.5 - hy, dy2 = dy * dy;

      for (x = x0; x <= x1; x++) {
        var s = (x + 0.5 - cx) * invR;
        if (s < -1) s = -1; else if (s > 1) s = 1;
        var si = ((s + 1) * 511.5) | 0;
        var nzs = SQ[si];
        var fi = (nzs * ch * 255) | 0;
        var F = FRES[fi], ct = COST[fi];
        var mx = ((s * ch + 1) * MSH) | 0;
        var mf = (myF + mx) * 3, mb = (myB + MS1 - mx) * 3;
        var pk = PSIK[si];

        // 割れているとき: 穴の中は膜なし。穴のふちは石けん水が集まって白く光る
        var keepF = 1, keepB = 1, rimF = 0, rimB = 0;
        if (hole) {
          var ddx = x + 0.5 - hx;
          var zf = nzs * rw;
          var dxy = ddx * ddx + dy2;
          var df = Math.sqrt(dxy + (zf - hz) * (zf - hz)) - hr;
          var db = Math.sqrt(dxy + (zf + hz) * (zf + hz)) - hr;
          keepF = df + 0.5; keepF = keepF < 0 ? 0 : (keepF > 1 ? 1 : keepF);
          keepB = db + 0.5; keepB = keepB < 0 ? 0 : (keepB > 1 ? 1 : keepB);
          if (keepF <= 0 && keepB <= 0) { d32[off + x] = 0; continue; }
          if (df < hrim) { rimF = df < 0 ? 1 : 1 - df / hrim; rimF *= rimF; }
          if (db < hrim) { rimB = db < 0 ? 1 : 1 - db / hrim; rimB *= rimB; }
        }

        var cr = 0, cg = 0, cb = 0, a, e, di, li, L;
        if (keepF > 0) {
          a = SIN[(pk + rp1) & SM];
          a = SIN[(2 * pk + rp2 + W1 * a) & SM]; e = 0.55 * a;
          a = SIN[(3 * pk + rp3 + W2 * a) & SM]; e += 0.30 * a;
          a = SIN[(5 * pk + rp4 + W3 * a) & SM]; e += 0.15 * a;
          di = ((depth + tb * e + 0.5) * 256) | 0;
          if (di < 0) di = 0; else if (di > 511) di = 511;
          li = ((DL[di] * ct * LK) | 0) * 3;
          a = 1.7 * rimF;
          L = filmLUT[li]; cr = keepF * ((L + (1 - L) * F) * matcap[mf] + a);
          L = filmLUT[li + 1]; cg = keepF * ((L + (1 - L) * F) * matcap[mf + 1] + a);
          L = filmLUT[li + 2]; cb = keepF * ((L + (1 - L) * F) * matcap[mf + 2] + a);
        }
        if (keepB > 0) {
          a = SIN[(rp1 - pk) & SM];
          a = SIN[(rp2 - 2 * pk + W1 * a) & SM]; e = 0.55 * a;
          a = SIN[(rp3 - 3 * pk + W2 * a) & SM]; e += 0.30 * a;
          a = SIN[(rp4 - 5 * pk + W3 * a) & SM]; e += 0.15 * a;
          di = ((depth + tb * e + 0.5) * 256) | 0;
          if (di < 0) di = 0; else if (di > 511) di = 511;
          li = ((DL[di] * ct * LK) | 0) * 3;
          a = 1.1 * rimB;
          L = filmLUT[li]; cr += keepB * ((L + (1 - L) * F) * matcap[mb] + a);
          L = filmLUT[li + 1]; cg += keepB * ((L + (1 - L) * F) * matcap[mb + 1] + a);
          L = filmLUT[li + 2]; cb += keepB * ((L + (1 - L) * F) * matcap[mb + 2] + a);
        }
        var fg = F * gain;
        var ri = (cr * fg) | 0, gi = (cg * fg) | 0, bi = (cb * fg) | 0;
        ri = TONE[ri > 2047 ? 2047 : ri]; gi = TONE[gi > 2047 ? 2047 : gi]; bi = TONE[bi > 2047 ? 2047 : bi];
        var al = (keepF >= 1 && keepB >= 1) ? OCC2[fi] : OCC1[fi] * (keepF + keepB);
        if (ri > al) al = ri;
        if (gi > al) al = gi;
        if (bi > al) al = bi;
        al = al | 0;
        if (al <= 0) { d32[off + x] = 0; continue; }
        var iv = INV[al];
        d32[off + x] = (al << 24) | (((bi * iv) | 0) << 16) | (((gi * iv) | 0) << 8) | ((ri * iv) | 0);
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
  };

  BB.RevFilm = RevFilm;

  // ---------------------------------------------------------------
  // 5b) 内側から見た膜（画面いっぱいの球面を内側から見る）
  //     画面の座標（横 vw、縦 1000）に合わせた小さなテクスチャに毎フレーム塗り、
  //     'lighter' で景色に足す（膜の反射光は景色の上に足される光なので）。
  // ---------------------------------------------------------------
  var EXPK = new Float32Array(256);    // exp(-x) を 0..8 で
  for (i = 0; i < 256; i++) EXPK[i] = Math.exp(-i / 32);

  function InsideFilm(tw, th, vw) {
    this.w = tw; this.h = th; this.vw = vw;
    this.canvas = BB.makeCanvas(tw, th);
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(tw, th);
    this.d32 = new Uint32Array(this.img.data.buffer);
    var n = tw * th;
    this.ph = new Float32Array(n);     // 横の位相（方位角）
    this.zc = new Float32Array(n);     // 縦の位置（高さ）
    this.dep = new Float32Array(n);    // 0=てっぺん（薄い）… 1=下（厚い）
    this.env = new Float32Array(n * 3);
    this.mask = new Float32Array(n);   // 膜があるところ（下のふちより上）
    this.DL = new Float32Array(512);
    this.setThickness(300, 1000, 1.2);
    this.build();
  }
  InsideFilm.prototype.setThickness = RevFilm.prototype.setThickness;
  // 膜の下のふち（水面とふれる線）の高さ。画面の横の位置 vx に対して
  InsideFilm.prototype.baseY = function (vx) { return 905 + 0.00011 * vx * vx; };
  InsideFilm.prototype.build = function () {
    var w = this.w, h = this.h, vw = this.vw, o = [0, 0, 0];
    var tanX = 1.25, tanY = tanX * 1000 / vw, pitch = -0.12;
    var F0 = FRES[255];
    for (var j = 0; j < h; j++) {
      for (var i = 0; i < w; i++) {
        var k = j * w + i;
        var X = ((i + 0.5) / w * 2 - 1) * tanX, Y = (1 - (j + 0.5) / h * 2) * tanY + pitch;
        var len = Math.sqrt(X * X + Y * Y + 1), dx = X / len, dy = Y / len, dz = 1 / len;
        var az = Math.atan2(dx, dz);
        this.ph[k] = az * 2.4 * SKK;
        this.zc[k] = dy * 2.6;
        this.dep[k] = BB.clamp(0.45 - 0.75 * dy, 0, 1);
        // 内側の面が映すのは うしろ側の景色（上下も逆になる）。見やすいよう空の明るさを少し混ぜる
        envColor(-dx, -dy, dz, o);
        var vx = (i + 0.5) / w * vw - vw / 2, vy = (j + 0.5) / h * 1000;
        var by = this.baseY(vx), near = (by - vy) / 46;
        // ふち（水面との境・画面のはし）は球を斜めに見るので 強く映る
        var ex = vx / (vw / 2), ey = (vy - 470) / 560;
        var boost = (1 + 1.3 * Math.exp(-near * near)) * (0.75 + 0.9 * (ex * ex * 0.8 + ey * ey));
        for (var c = 0; c < 3; c++) this.env[k * 3 + c] = (0.45 * o[c] + 0.55 * [1.3, 1.36, 1.45][c]) * F0 * boost;
        this.mask[k] = BB.clamp((by - vy) / 10, 0, 1);
      }
    }
  };
  /* o = { time, turb, gain, rot, hole:{x,y,r,rim}|null（テクセル座標）, vort:[{x,y,r,a}] } */
  InsideFilm.prototype.render = function (o) {
    var w = this.w, h = this.h, d32 = this.d32, ph = this.ph, zc = this.zc, dep = this.dep, env = this.env, mask = this.mask, DL = this.DL;
    var t = o.time, tb = o.turb, gain = o.gain == null ? 1 : o.gain, rot = o.rot || 0;
    var q1 = (t * 0.23 + rot) * SKK, q2 = (-t * 0.17 + 2 * rot + 1.3) * SKK;
    var q3 = (t * 0.31 + 3 * rot + 4.1) * SKK, q4 = (-t * 0.12 + 5 * rot + 2.2) * SKK;
    var W1 = 1.9 * SKK, W2 = 2.3 * SKK, W3 = 1.6 * SKK;
    var K1 = 1.3 * SKK, K2 = -2.1 * SKK, K3 = 3.4 * SKK, K4 = -4.7 * SKK;
    var hole = o.hole, hx = 0, hy = 0, hr = 0, hrim = 1;
    if (hole) { hx = hole.x; hy = hole.y; hr = hole.r; hrim = hole.rim; }
    var vt = o.vort || [], nv = vt.length, vi;
    var x, y;
    for (y = 0; y < h; y++) {
      var off = y * w;
      for (x = 0; x < w; x++) {
        var k = off + x, m = mask[k];
        if (m <= 0) { d32[k] = 0xff000000; continue; }
        var src = k;
        if (nv) {
          // 指でかきまぜた うず（その場所の模様を回して持ってくる）
          var px = x + 0.5, py = y + 0.5, moved = false;
          for (vi = 0; vi < nv; vi++) {
            var V = vt[vi], ddx = px - V.x, ddy = py - V.y, d2 = ddx * ddx + ddy * ddy, r2 = V.r * V.r;
            if (d2 > r2 * 6) continue;
            var ang = V.a * EXPK[Math.min(255, (d2 / r2 * 32) | 0)];
            var ai = (ang * SKK) | 0, sn = SIN[ai & SM], cs = SIN[(ai + 1024) & SM];
            px = V.x + ddx * cs - ddy * sn; py = V.y + ddx * sn + ddy * cs; moved = true;
          }
          if (moved) {
            var si = px | 0, sj = py | 0;
            if (si < 0) si = 0; else if (si > w - 1) si = w - 1;
            if (sj < 0) sj = 0; else if (sj > h - 1) sj = h - 1;
            src = sj * w + si;
          }
        }
        var pk = ph[src], z = zc[src];
        var a = SIN[(pk + K1 * z + q1) & SM], e;
        a = SIN[(2 * pk + K2 * z + q2 + W1 * a) & SM]; e = 0.55 * a;
        a = SIN[(3 * pk + K3 * z + q3 + W2 * a) & SM]; e += 0.30 * a;
        a = SIN[(5 * pk + K4 * z + q4 + W3 * a) & SM]; e += 0.15 * a;
        var di = ((dep[src] + tb * e + 0.5) * 256) | 0;
        if (di < 0) di = 0; else if (di > 511) di = 511;
        var li = ((DL[di] * LK) | 0) * 3, s3 = src * 3, g = gain * m * 255;
        var cr = filmLUT[li] * env[s3] * g, cg = filmLUT[li + 1] * env[s3 + 1] * g, cb = filmLUT[li + 2] * env[s3 + 2] * g;
        if (hole) {
          var hdx = x + 0.5 - hx, hdy = y + 0.5 - hy, dd = Math.sqrt(hdx * hdx + hdy * hdy) - hr;
          if (dd < -1.2) { d32[k] = 0xff000000; continue; }
          if (dd < hrim) { var rb = (1 - Math.max(0, dd) / hrim); rb = rb * rb * 230; cr += rb; cg += rb; cb += rb; }
          // ふちを 1テクセルほど ぼかして ギザギザを消す
          if (dd < 0.6) { var cv = (dd + 1.2) / 1.8; cv *= cv; cr *= cv; cg *= cv; cb *= cv; }
        }
        // 足し算で重ねるので 表示値のまま（トーンカーブなし）
        var ri = cr | 0, gi = cg | 0, bi = cb | 0;
        if (ri > 255) ri = 255; if (gi > 255) gi = 255; if (bi > 255) bi = 255;
        d32[k] = 0xff000000 | (bi << 16) | (gi << 8) | ri;
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
  };
  BB.InsideFilm = InsideFilm;

  // ---------------------------------------------------------------
  // 6) 太陽のきらめき（小さく鋭い点 + にじみ）
  // ---------------------------------------------------------------
  BB.makeGlint = function () {
    var S = 160, c = BB.makeCanvas(S, S), g = c.getContext('2d');
    var gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.045, 'rgba(255,255,252,0.98)');
    gr.addColorStop(0.10, 'rgba(255,252,240,0.42)');
    gr.addColorStop(0.28, 'rgba(255,248,230,0.10)');
    gr.addColorStop(0.6, 'rgba(255,245,225,0.025)');
    gr.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // ごく細い光条（まぶしさ）
    g.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 3; k++) {
      g.save(); g.translate(S / 2, S / 2); g.rotate(k * Math.PI / 3 + 0.35);
      var lg = g.createLinearGradient(-S / 2, 0, S / 2, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,' + (k === 0 ? 0.32 : 0.16) + ')');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.beginPath(); g.ellipse(0, 0, S * (k === 0 ? 0.42 : 0.3), 0.8, 0, 0, TAU); g.fill();
      g.restore();
    }
    return c;
  };

  // 輪っかに張った平らな膜（うずを巻く干渉色）。小さな正方形テクスチャ
  BB.makeFlatFilm = function (seed) {
    var S = 96, c = BB.makeCanvas(S, S), g = c.getContext('2d');
    var im = g.createImageData(S, S), d = im.data;
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var u = x / S * 3, v = y / S * 3;
      var wq = BB.fbm(u + 1.7, v + 9.2, seed, 3);
      var n = BB.fbm(u + 2.5 * wq, v - 2.0 * wq, seed + 5, 4);
      var nm = 180 + 620 * n;
      var c3 = BB.filmRGB(nm * 0.82);
      var k = (y * S + x) * 4;
      d[k] = 255 * Math.pow(BB.clamp(c3[0] * 0.55, 0, 1), 1 / 2.2);
      d[k + 1] = 255 * Math.pow(BB.clamp(c3[1] * 0.55, 0, 1), 1 / 2.2);
      d[k + 2] = 255 * Math.pow(BB.clamp(c3[2] * 0.55, 0, 1), 1 / 2.2);
      d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  };
})(window.BB);
