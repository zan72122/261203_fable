/* オーロラ — 3次元のカーテン（高さ100km〜、地球の丸みつき）を遠近法で投影し、
   磁力線にそった光の筋を色ごとに作りおいた絵で加算して描く。湖への映り込み・空のにじみもここで作る。 */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, V = AR.view, D2R = U.D2R;

  var SPR_W = 16, SPR_H = 192, NM = 14, NB = 96;
  /* 光の柱の下の「くっきり描く」部分の割合（背の高い柱ほど小さい割合でよい） */
  var FS = [0.3, 0.15, 0.07], NLO = [58, 29, 13], OV = 6;
  var sprLo = [[], [], []], sprHi = [[], [], []];
  var sprites = [], sprAvg = [], haze = [], HZ_W = 32, HZ_H = 64;

  /* ---------- 光の柱の絵：下のふちがくっきり、上へ薄れる。m = 0（緑）→ 1（上が紫・下のふちがピンク） ---------- */
  function buildSprites() {
    sprites.length = 0; sprAvg.length = 0;
    for (var z = 0; z < FS.length; z++) { sprLo[z].length = 0; sprHi[z].length = 0; }
    for (var j = 0; j < NM; j++) {
      var m = j / (NM - 1);
      var c = U.makeCanvas(SPR_W, SPR_H), cx = c.getContext('2d'), im = cx.createImageData(SPR_W, SPR_H), d = im.data;
      var sr = 0, sg = 0, sb = 0, sa = 0;
      for (var v = 0; v < SPR_H; v++) {
        var h = 1 - (v + 0.5) / SPR_H;                      /* 0 = 下のふち, 1 = いちばん上 */
        var rise = U.sstep(0.004 + 0.018 * m, 0.028 + 0.02 * m, h);
        /* 緑（557.7nm）：下のふちのすぐ上が一番明るく、上へ長く薄れる */
        var gP = rise * (0.24 + 0.76 * Math.exp(-h / 0.09)) * Math.exp(-h / 0.5) * Math.pow(1 - h, 1.2);
        /* 上の方の赤紫（高い所の酸素の赤＋青） */
        var pP = Math.exp(-Math.pow((h - 0.55) / 0.26, 2)) * Math.pow(1 - h, 0.5) * U.sstep(0.1, 0.38, h);
        /* 下のふちのピンク（窒素）：細い帯 */
        var kP = Math.exp(-Math.pow((h - 0.012 - 0.008 * m) / (0.013 + 0.01 * m), 2));
        var gA = 1 - 0.12 * m - 0.4 * m * U.sstep(0.12, 0.45, h);
        var pA = 0.05 + 0.62 * m, kA = 0.8 * m;
        var r = gP * gA * 0.24 + pP * pA * 0.62 + kP * kA * 1.0;
        var gg = gP * gA * 1.0 + pP * pA * 0.2 + kP * kA * 0.32;
        var b = gP * gA * 0.46 + pP * pA * 0.88 + kP * kA * 0.62;
        for (var u = 0; u < SPR_W; u++) {
          var w = 0.5 - 0.5 * Math.cos(U.TAU * (u + 0.5) / SPR_W);
          var er = r * w, eg = gg * w, eb = b * w, a = Math.max(er, eg, eb, 1e-6);
          if (a > 1) { er /= a; eg /= a; eb /= a; a = 1; }
          var o = (v * SPR_W + u) * 4;
          d[o] = Math.round(er / a * 255); d[o + 1] = Math.round(eg / a * 255); d[o + 2] = Math.round(eb / a * 255);
          d[o + 3] = Math.round(a * 255);
          sr += er; sg += eg; sb += eb; sa += a;
        }
      }
      cx.putImageData(im, 0, 0);
      sprites.push(c);
      /* 下の明るい部分（くっきり描く）と上の薄い部分（半分の解像度で描く）に分ける */
      /* つなぎめは OV 行ぶん重ねて、なめらかに入れかえる（線が出ないように） */
      for (var fs = 0; fs < FS.length; fs++) {
        var nl = NLO[fs], nh = SPR_H - nl, lo = U.makeCanvas(SPR_W, nl + OV), hi = U.makeCanvas(SPR_W, nh + OV);
        var li = lo.getContext('2d').createImageData(SPR_W, nl + OV), hd = hi.getContext('2d').createImageData(SPR_W, nh + OV);
        for (var ry = 0; ry < nl + OV; ry++) {
          var sy = nh - OV + ry, f1 = ry < OV ? (ry + 0.5) / OV : 1;
          for (var rx = 0; rx < SPR_W * 4; rx++) li.data[ry * SPR_W * 4 + rx] = rx % 4 === 3 ? d[sy * SPR_W * 4 + rx] * f1 : d[sy * SPR_W * 4 + rx];
        }
        for (ry = 0; ry < nh + OV; ry++) {
          var f2 = ry >= nh - OV ? 1 - (ry - (nh - OV) + 0.5) / OV : 1;
          for (rx = 0; rx < SPR_W * 4; rx++) hd.data[ry * SPR_W * 4 + rx] = rx % 4 === 3 ? d[ry * SPR_W * 4 + rx] * f2 : d[ry * SPR_W * 4 + rx];
        }
        lo.getContext('2d').putImageData(li, 0, 0); hi.getContext('2d').putImageData(hd, 0, 0);
        sprLo[fs].push(lo); sprHi[fs].push(hi);
      }
      var mx = Math.max(sr, sg, sb);
      sprAvg.push([sr / mx, sg / mx, sb / mx]);
    }
    /* 下のふちのまわりの、ぼんやりした光（拡散オーロラと大気のにじみ） */
    haze.length = 0;
    var hc = [[0.3, 1, 0.55], [0.9, 0.35, 0.8]];
    for (var q = 0; q < 2; q++) {
      var hcv = U.makeCanvas(HZ_W, HZ_H), hx = hcv.getContext('2d'), hi = hx.createImageData(HZ_W, HZ_H), hd = hi.data;
      for (var yy = 0; yy < HZ_H; yy++) {
        var vv = (yy + 0.5) / HZ_H - 0.5, gv = vv < 0 ? Math.exp(-vv * vv / (2 * 0.13 * 0.13)) : Math.exp(-vv * vv / (2 * 0.2 * 0.2));
        for (var xx = 0; xx < HZ_W; xx++) {
          var wv = 0.5 - 0.5 * Math.cos(U.TAU * (xx + 0.5) / HZ_W), al = gv * wv, oo = (yy * HZ_W + xx) * 4;
          hd[oo] = hc[q][0] * 255; hd[oo + 1] = hc[q][1] * 255; hd[oo + 2] = hc[q][2] * 255; hd[oo + 3] = Math.round(al * 255);
        }
      }
      hx.putImageData(hi, 0, 0);
      haze.push(hcv);
    }
  }

  /* ---------- カーテン ---------- */
  function Curtain(o) {
    var r = U.rng(o.seed || 1);
    this.seed = o.seed || 1;
    this.z0 = o.z0; this.z0t = o.z0;          /* 南北の位置 km（前方への距離） */
    this.yaw = o.yaw || 0;                     /* 東西からのかたむき */
    this.hb = o.hb || 105;                     /* 下のふちの高さ km */
    this.Hh = o.Hh || 160;                     /* 光る高さ km */
    this.S = o.S || 2600;                      /* 東西の半分の長さ km */
    this.I = 0; this.It = o.I || 0;            /* 明るさ */
    this.fill = o.fill === undefined ? 1 : o.fill;   /* なぞっていない所の明るさ（0 = なぞった所だけ光る） */
    this.act = o.act || 0;                     /* 動きの激しさ 0..1 */
    this.m = 0;                                /* 色（0 緑 → 1 紫・ピンク） */
    this.mWave = 0;
    this.speed = 1;
    this.wv = 0;                               /* ひだの大きさ（0 = 動きの激しさから決める） */
    this.folds = [];
    var ks = [[700, 1.0], [310, 0.5], [140, 0.22], [64, 0.09]];
    for (var i = 0; i < ks.length; i++) {
      this.folds.push({ k: U.TAU / (ks[i][0] * r.range(0.8, 1.25)), a: ks[i][1], ph: r() * U.TAU,
        w: r.range(0.04, 0.09) * (i + 1) * (r() < 0.5 ? -1 : 1), curl: r.range(0.4, 1.0) });
    }
    this.rp = [r() * 100, r() * 100, r() * 100, r() * 100];
    this.env = new Float32Array(NB);           /* なぞった所の明るさ */
    this.colb = new Float32Array(NB);          /* なぞった所の色の変化 */
    this.kinks = [];                           /* なぞった所から走るひだ */
    this.t = r() * 50;
    this.rayT = r() * 50;
    this.N = 440;
    var N = this.N;
    this.bx = new Float32Array(N); this.by = new Float32Array(N); this.tx = new Float32Array(N); this.ty = new Float32Array(N);
    this.ok = new Uint8Array(N); this.eps = new Float32Array(N); this.mc = new Float32Array(N); this.dist = new Float32Array(N);
    this.X = new Float32Array(N); this.Z = new Float32Array(N); this.Hi = new Float32Array(N);
  }
  /* なぞった所の記録は「方位」ごと（近いカーテンでも遠いカーテンでも、画面の上でのひろがりが同じになる） */
  Curtain.prototype.bin = function (s) { return U.clamp(Math.round((Math.atan2(s, this.z0) / Math.PI + 0.5) * (NB - 1)), 0, NB - 1); };
  /* 画面の点に近い s（東西の位置）を求める */
  Curtain.prototype.sOfScreen = function (X, Y) {
    var d = V.unproj(X, Y), az = Math.atan2(d.x, d.z), c = Math.cos(az - this.yaw);
    return U.clamp(this.z0 * Math.tan(az - this.yaw), -this.S * 0.95, this.S * 0.95) * (c > 0 ? 1 : 0);
  };
  /* この方位で下のふちが画面のどこにあるか（ひだを無視した近似） */
  Curtain.prototype.baseYAt = function (X) {
    var az = Math.atan((X - V.cx) / V.F), dd = this.z0 / Math.max(0.2, Math.cos(az - this.yaw));
    var y = this.hb - dd * dd / (2 * V.R), o = {};
    if (!V.proj(dd * Math.sin(az), y, dd * Math.cos(az), o)) return -1e4;
    return o.y;
  };
  Curtain.prototype.poke = function (s, amt, col) {
    var b = this.bin(s), spread = 5;
    for (var i = -spread; i <= spread; i++) {
      var j = b + i; if (j < 0 || j >= NB) continue;
      var w = Math.exp(-i * i / 6);
      this.env[j] = Math.min(3, this.env[j] + amt * w);
      if (col) this.colb[j] = Math.min(1, this.colb[j] + col * w);
    }
  };
  Curtain.prototype.kink = function (s, amp) {
    if (this.kinks.length > 6) this.kinks.shift();
    this.kinks.push({ s: s, a: amp, v: (Math.random() < 0.5 ? -1 : 1) * U.rand(180, 320), age: 0, life: 7 });
  };
  Curtain.prototype.update = function (dt) {
    this.I = U.approach(this.I, this.It, 1.2, dt);
    this.z0 = U.approach(this.z0, this.z0t, 0.35, dt);
    var sp = (0.35 + 1.4 * this.act) * this.speed;
    this.t += dt * sp;
    this.rayT += dt * (0.4 + 2.2 * this.act) * this.speed;
    /* なぞった所の明るさは、カーテンにそってひろがりながら少しずつ消える */
    var e = this.env, c = this.colb, tmp = Curtain._tmp || (Curtain._tmp = new Float32Array(NB)), i;
    var dif = Math.min(0.45, dt * 3);
    for (i = 0; i < NB; i++) tmp[i] = e[Math.max(0, i - 1)] + e[Math.min(NB - 1, i + 1)] - 2 * e[i];
    for (i = 0; i < NB; i++) e[i] = Math.max(0, (e[i] + tmp[i] * dif) * Math.exp(-dt * 0.12));
    for (i = 0; i < NB; i++) tmp[i] = c[Math.max(0, i - 1)] + c[Math.min(NB - 1, i + 1)] - 2 * c[i];
    for (i = 0; i < NB; i++) c[i] = Math.max(0, (c[i] + tmp[i] * dif) * Math.exp(-dt * 0.1));
    for (i = this.kinks.length - 1; i >= 0; i--) {
      var k = this.kinks[i]; k.age += dt; k.s += k.v * dt;
      if (k.age > k.life) this.kinks.splice(i, 1);
    }
  };

  /* 3次元の形を計算して投影（CSS px） */
  var tmpO = {}, tmpT = {};
  Curtain.prototype.shape = function () {
    var N = this.N, S = this.S, t = this.t, act = this.act, R = V.R;
    var cyaw = Math.cos(this.yaw), syaw = Math.sin(this.yaw);
    var fa = this.wv > 0 ? this.wv : 10 + 105 * act;      /* ひだの大きさ km */
    var curl = 0.25 + 0.75 * act;
    var rp = this.rp, rt = this.rayT, I = this.I;
    var mW = this.mWave, mB = this.m;
    for (var i = 0; i < N; i++) {
      var s = -S + 2 * S * i / (N - 1);
      var dz = 0, dx = 0;
      for (var j = 0; j < this.folds.length; j++) {
        var f = this.folds[j], ph = f.k * s + f.ph + f.w * t * (j + 1);
        var amp = fa * f.a;
        dz += amp * Math.sin(ph);
        dx += amp * f.curl * curl * Math.cos(ph);
      }
      for (j = 0; j < this.kinks.length; j++) {
        var kk = this.kinks[j], gk = (s - kk.s) / 160, env = Math.exp(-gk * gk) * Math.sin(Math.PI * Math.min(1, kk.age / 1.2)) * (1 - kk.age / kk.life);
        if (env > 0.001) { dz += kk.a * env * Math.sin(gk * 2.2); dx += kk.a * 0.8 * env * Math.cos(gk * 2.2); }
      }
      var lx = s + dx, lz = this.z0 + dz;
      var X = lx * cyaw + lz * syaw, Z = -lx * syaw + lz * cyaw;
      var drop = (X * X + Z * Z) / (2 * R);
      /* 光の筋：細かい筋がカーテンにそって流れ、ときどき強まる */
      var n1 = U.noise1(s / 11 + rt * 1.3 + rp[0], this.seed), n2 = U.noise1(s / 37 - rt * 0.55 + rp[1], this.seed + 1);
      var n3 = U.noise1(s / 5.5 + rt * 2.4 + rp[2], this.seed + 2);
      var ray = 0.42 + 0.9 * n1 * n1 + 0.45 * n2 + 0.35 * n3 * n3 * act;
      var hb = this.hb + 6 * (U.noise1(s / 90 + t * 0.2, this.seed + 3) - 0.5);
      var Hi = this.Hh * (0.6 + 0.55 * n2 + 0.35 * n1 * act);
      var b = this.bin(s);
      var big = U.fbm1(s / 650 + t * 0.06 + rp[3], this.seed + 4, 3);
      var taper = 1 - U.sstep(S * 0.62, S * 0.98, Math.abs(s));
      var e = I * taper * (this.fill * (0.07 + 1.5 * big * big * big) + this.env[b] * 0.9) * ray;
      this.eps[i] = e;
      this.Hi[i] = Hi;
      var mm = mB + mW * Math.sin(s / 520 - t * 0.9 + this.seed) + this.colb[b] * 0.9;
      this.mc[i] = mm < 0 ? 0 : mm > 1 ? 1 : mm;
      this.X[i] = X; this.Z[i] = Z;
      var ok = V.proj(X, hb - drop, Z, tmpO) && V.proj(X, hb + Hi - drop, Z, tmpT);
      this.ok[i] = ok ? 1 : 0;
      if (ok) {
        this.bx[i] = tmpO.x; this.by[i] = tmpO.y; this.tx[i] = tmpT.x; this.ty[i] = tmpT.y;
        this.dist[i] = Math.sqrt(X * X + Z * Z + hb * hb);
      }
    }
  };

  var A = AR.aurora = {
    curtains: [], Curtain: Curtain,
    k: 0.5, O: null, ox: null, Wo: 0, Ho: 0, cv: null, cx: null,
    gain: 1, quads: 0, stepPx: 2.2, maxQuads: 1500,
    bins: new Float32Array(10), binR: new Float32Array(10), binG: new Float32Array(10), binB: new Float32Array(10),
    total: 0, ripple: 0,

    init: function (cv) { this.cv = cv; this.cx = cv.getContext('2d'); buildSprites(); },
    resize: function (k) {
      this.k = k;
      var W = Math.max(8, Math.round(V.W * k)), H = Math.max(8, Math.round(V.H * k));
      this.cv.width = W; this.cv.height = H;
      this.Wo = W; this.Ho = Math.max(8, Math.ceil(V.yh * k) + 2);
      this.O = U.makeCanvas(W, this.Ho); this.ox = this.O.getContext('2d');
      this.S1 = U.makeCanvas(W / 2, this.Ho / 2); this.S2 = U.makeCanvas(W / 4, this.Ho / 4); this.S3 = U.makeCanvas(W / 8, this.Ho / 8); this.S4 = U.makeCanvas(W / 16, this.Ho / 16);
      this.HZ = U.makeCanvas(W / 4, this.Ho / 4); this.hzx = this.HZ.getContext('2d');
      this.OH = U.makeCanvas(W / 2, this.Ho / 2); this.ohx = this.OH.getContext('2d');
      this.G = U.makeCanvas(W / 4, this.Ho / 4); this.Gx = this.G.getContext('2d');
      this.S1x = this.S1.getContext('2d'); this.S2x = this.S2.getContext('2d'); this.S3x = this.S3.getContext('2d'); this.S4x = this.S4.getContext('2d');
    },

    /* カーテンを O に描く */
    drawCurtain: function (c, x) {
      var k = this.k, N = c.N, Wo = this.Wo, Ho = this.Ho, Fk = V.F * k, step = this.stepPx, wMin = 1.1;
      var bx = c.bx, by = c.by, tx = c.tx, ty = c.ty, ok = c.ok;
      var idx = A._idx || (A._idx = new Int32Array(2048)), n = 0, last = -1, acc = 0, accKm = 0, i;
      /* 描く点をえらぶ：画面での間かくか、実際の長さ（横から見たひだは重なって明るくなる） */
      for (i = 0; i < N; i++) {
        if (!ok[i] || c.eps[i] < 0.002) { last = -1; continue; }
        if (last < 0) { idx[n++] = i; last = i; acc = 0; accKm = 0; continue; }
        var dx = (bx[i] - bx[i - 1]) * k, dy = (by[i] - by[i - 1]) * k;
        acc += Math.sqrt(dx * dx + dy * dy);
        var dX = c.X[i] - c.X[i - 1], dZ = c.Z[i] - c.Z[i - 1];
        accKm += Math.sqrt(dX * dX + dZ * dZ);
        if (acc >= step || accKm >= 24 || i === N - 1) {
          if (n < idx.length) idx[n++] = i;
          last = i; acc = 0; accKm = 0;
        }
      }
      var cnt = 0, bins = this.bins, nb = bins.length;
      for (var q = 0; q < n; q++) {
        i = idx[q];
        var ip = q > 0 ? idx[q - 1] : i, inx = q < n - 1 ? idx[q + 1] : i;
        if (ip === i && inx === i) continue;
        var Bx = bx[i] * k, By = by[i] * k, Tx = tx[i] * k, Ty = ty[i] * k;
        /* 画面外 */
        if ((Bx < -30 && Tx < -30) || (Bx > Wo + 30 && Tx > Wo + 30)) continue;
        if (By > Ho + 30 && Ty > Ho + 10) continue;
        if (By < -10 && Ty < -10) continue;
        var ux = (bx[inx] - bx[ip]) * k * 0.5, uy = (by[inx] - by[ip]) * k * 0.5;
        if (ip === i || inx === i) { ux *= 2; uy *= 2; }
        var w = Math.sqrt(ux * ux + uy * uy);
        var hx = Bx - Tx, hy = By - Ty, hl = Math.sqrt(hx * hx + hy * hy) || 1;
        if (w < wMin) {
          /* 横から見ている：光の柱に直角な向きに最小の幅 */
          var px = -hy / hl, py = hx / hl;
          if (px * ux + py * uy < 0) { px = -px; py = -py; }
          ux = px * wMin; uy = py * wMin; w = wMin;
        }
        var dX2 = c.X[inx] - c.X[ip], dZ2 = c.Z[inx] - c.Z[ip], L3 = Math.sqrt(dX2 * dX2 + dZ2 * dZ2) * ((ip === i || inx === i) ? 1 : 0.5);
        var d = c.dist[i];
        var fh = Math.min(7, (Fk * L3 / d) / w);
        var fv = Math.min(2.4, (Fk * c.Hi[i] / d) / hl);
        /* 地平線近くは大気で暗く */
        var el = Math.atan2((c.hb + c.Hi[i] * 0.3), Math.sqrt(c.X[i] * c.X[i] + c.Z[i] * c.Z[i])) / D2R - (c.X[i] * c.X[i] + c.Z[i] * c.Z[i]) / (2 * V.R) / d / D2R;
        var ext = el > 0 ? Math.pow(10, -0.06 * (1 / (Math.sin(Math.max(0.5, el) * D2R) + 0.15) - 1)) : 0.08;
        var a = c.eps[i] * fh * fv * ext * this.gain;
        if (a < 0.004) continue;
        a *= 1.25;
        if (a > 1) a = 1;
        var mi = Math.round(c.mc[i] * (NM - 1));
        x.globalAlpha = a;
        var fsi = hl * 0.15 >= 26 ? (hl * 0.07 >= 26 ? 2 : 1) : 0;
        var nlo = NLO[fsi] + OV, nhi = SPR_H - NLO[fsi] + OV, fl = nlo / SPR_H;
        var qw = 1.6, Mx = Bx - hx * fl, My = By - hy * fl, ox0 = ux * qw * 0.5, oy0 = uy * qw * 0.5;
        x.setTransform(qw * ux / SPR_W, qw * uy / SPR_W, hx / SPR_H, hy / SPR_H, Mx - ox0, My - oy0);
        x.drawImage(sprLo[fsi][mi], 0, 0);
        if (My > -4) {
          var ohx = this.ohx;
          ohx.globalAlpha = a;
          ohx.setTransform(qw * ux / SPR_W * 0.5, qw * uy / SPR_W * 0.5, hx / SPR_H * 0.5, hy / SPR_H * 0.5, (Tx - ox0) * 0.5, (Ty - oy0) * 0.5);
          ohx.drawImage(sprHi[fsi][mi], 0, 0);
        }
        cnt++;
        if (q % 5 === 0) {
          /* ぼんやりした光：幅5本分、下のふちの上下にひろがる */
          var ha = a * 0.09, mh = c.mc[i];
          var hux = ux * 5, huy = uy * 5, hk = Math.min(1, 90 * k / hl);
          var ptx = Bx - hx * 0.4 * hk, pty = By - hy * 0.4 * hk;
          /* 1/4 の解像度の別の絵に描く（やわらかい光なので十分・軽い） */
          var hzx = this.hzx, f4 = 0.25;
          hzx.setTransform(2 * hux / HZ_W * f4, 2 * huy / HZ_W * f4, hx * 0.8 * hk / HZ_H * f4, hy * 0.8 * hk / HZ_H * f4, (ptx - hux) * f4, (pty - huy) * f4);
          if (mh < 0.97) { hzx.globalAlpha = ha * (1 - mh * 0.8); hzx.drawImage(haze[0], 0, 0); }
          if (mh > 0.03) { hzx.globalAlpha = ha * mh * 0.7; hzx.drawImage(haze[1], 0, 0); }
        }
        /* 雪を照らす光の集計（画面の左右で） */
        var area = a * w * 2 * hl, bi = Math.max(0, Math.min(nb - 1, (Bx / Wo * nb) | 0)), av = sprAvg[mi];
        bins[bi] += area; this.binR[bi] += area * av[0]; this.binG[bi] += area * av[1]; this.binB[bi] += area * av[2];
      }
      return cnt;
    },

    render: function (t, dt) {
      var x = this.ox, Wo = this.Wo, Ho = this.Ho, i;
      for (i = 0; i < this.bins.length; i++) { this.bins[i] = 0; this.binR[i] = 0; this.binG[i] = 0; this.binB[i] = 0; }
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      x.clearRect(0, 0, Wo, Ho);
      x.globalCompositeOperation = 'lighter';
      var hzx = this.hzx;
      hzx.setTransform(1, 0, 0, 1, 0, 0); hzx.globalAlpha = 1; hzx.globalCompositeOperation = 'source-over';
      hzx.clearRect(0, 0, this.HZ.width, this.HZ.height);
      hzx.globalCompositeOperation = 'lighter';
      var ohx = this.ohx;
      ohx.setTransform(1, 0, 0, 1, 0, 0); ohx.globalAlpha = 1; ohx.globalCompositeOperation = 'source-over';
      ohx.clearRect(0, 0, this.OH.width, this.OH.height);
      ohx.globalCompositeOperation = 'lighter';
      var cnt = 0;
      for (i = 0; i < this.curtains.length; i++) {
        var c = this.curtains[i];
        if (c.I < 0.003) continue;
        c.shape();
        cnt += this.drawCurtain(c, x);
      }
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
      var P = this.prof; if (P) P('curtains');
      this.quads = cnt;
      /* 描く本数が多すぎたら次のフレームは間かくを広げる */
      if (cnt > this.maxQuads) this.stepPx = Math.min(5, this.stepPx * 1.08);
      else if (cnt < this.maxQuads * 0.75 && this.stepPx > this.minStep) this.stepPx = Math.max(this.minStep, this.stepPx * 0.97);

      var tot = 0; for (i = 0; i < this.bins.length; i++) tot += this.bins[i];
      this.total = tot / (Wo * Ho);
      var B = this.cv, bx = this.cx;
      bx.setTransform(1, 0, 0, 1, 0, 0);
      bx.globalCompositeOperation = 'source-over'; bx.globalAlpha = 1;
      if (cnt === 0) {
        if (!this.blank) { bx.clearRect(0, 0, B.width, B.height); this.blank = true; }
        return;
      }
      this.blank = false;
      /* 強いオーロラの光は大気で散らばり、地平線近くの空がほんのり明るくなる */
      if (this.total > 0.05) {
        var R = 0, Gc = 0, Bc2 = 0;
        for (i = 0; i < this.bins.length; i++) { R += this.binR[i]; Gc += this.binG[i] * 1.5; Bc2 += this.binB[i] * 0.75; }
        var mxc = Math.max(R, Gc, Bc2, 1e-9), sa = Math.min(0.08, this.total * 0.017);
        var sg = x.createLinearGradient(0, 0, 0, Ho);
        var cs = Math.round(255 * R / mxc) + ',' + Math.round(255 * Gc / mxc) + ',' + Math.round(255 * Bc2 / mxc);
        sg.addColorStop(0, 'rgba(' + cs + ',' + (sa * 0.35).toFixed(3) + ')');
        sg.addColorStop(0.7, 'rgba(' + cs + ',' + (sa * 0.7).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(' + cs + ',' + sa.toFixed(3) + ')');
        x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0);
        x.fillStyle = sg; x.fillRect(0, 0, Wo, Ho);
      }
      /* 光の柱の上の部分を重ねる */
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1;
      x.drawImage(this.OH, 0, 0, Wo, Ho);
      if (P) P('upper');
      /* 空のにじみ（大気で散らばる光） */
      var s1 = this.S1x, s2 = this.S2x, s3 = this.S3x;
      s1.globalCompositeOperation = 'copy'; s1.drawImage(this.O, 0, 0, this.S1.width, this.S1.height);
      s2.globalCompositeOperation = 'copy'; s2.drawImage(this.S1, 0, 0, this.S2.width, this.S2.height);
      s3.globalCompositeOperation = 'copy'; s3.drawImage(this.S2, 0, 0, this.S3.width, this.S3.height);
      var s4 = this.S4x;
      s4.globalCompositeOperation = 'copy'; s4.drawImage(this.S3, 0, 0, this.S4.width, this.S4.height);
      /* にじみ・ぼんやりした光は 1/4 の絵にまとめてから、1回だけ拡大して重ねる */
      var gq = this.Gx, gw = this.G.width, gh = this.G.height;
      gq.globalCompositeOperation = 'copy'; gq.globalAlpha = 0.3; gq.drawImage(this.S2, 0, 0, gw, gh);
      gq.globalCompositeOperation = 'lighter';
      gq.globalAlpha = 0.42; gq.drawImage(this.S3, 0, 0, gw, gh);
      gq.globalAlpha = 0.5; gq.drawImage(this.S4, 0, 0, gw, gh);
      gq.globalAlpha = 1; gq.drawImage(this.HZ, 0, 0, gw, gh);
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1;
      x.drawImage(this.G, 0, 0, Wo, Ho);
      x.globalCompositeOperation = 'source-over';
      if (P) P('bloom');

      bx.clearRect(0, 0, B.width, B.height);
      bx.drawImage(this.O, 0, 0);
      /* 湖への映り込み（上下を返して、細い帯ごとに少しゆらす） */
      var L = AR.land, k = this.k, y0 = Math.floor(L.ys * k), y1 = Math.min(B.height, Math.ceil(L.lakeBot * k) + 2), yh2 = 2 * V.yh * k;
      var hs = 1, rip = this.ripple;
      for (var y = y0; y < y1; y += hs) {
        var sy = yh2 - y - hs;
        if (sy < 0) break;
        var rel = (y - y0) / Math.max(1, y1 - y0);
        var amp = (0.06 + 0.9 * Math.pow(rel, 1.6)) * (1 + rip * 1.3) * k * 2;
        var yc = y / k;
        var dxr = amp * (Math.sin(yc * 0.45 + t * 1.1) * 0.6 + Math.sin(yc * 0.17 - t * 0.7) * 0.4);
        bx.globalAlpha = 0.8 - 0.42 * rel;
        bx.drawImage(this.O, 0, sy, Wo, hs, dxr, y, Wo, hs);
      }
      bx.globalAlpha = 1;
      if (P) P('refl');
    },

    /* 雪に当たる光の色と強さ（左右の位置ごと） */
    tint: function (out) {
      var n = this.bins.length, tot = 0, R = 0, G = 0, Bc = 0, i;
      for (i = 0; i < n; i++) { tot += this.bins[i]; R += this.binR[i]; G += this.binG[i]; Bc += this.binB[i]; }
      var area = this.Wo * this.Ho;
      for (i = 0; i < n; i++) {
        var lo = 0, lr = 0, lg = 0, lb = 0;
        for (var j = 0; j < n; j++) {
          var w = Math.exp(-Math.pow((i - j) / 2.2, 2));
          lo += this.bins[j] * w; lr += this.binR[j] * w; lg += this.binG[j] * w; lb += this.binB[j] * w;
        }
        var amt = 0.45 * tot / area + 0.55 * lo * n / 3.9 / area;
        /* 目に見える明るさは緑（557.7nm）がほとんど：緑を重く数える */
        lr *= 0.9; lg *= 1.5; lb *= 0.75;
        var mx = Math.max(lr, lg, lb, 1e-9);
        out[i] = { a: amt, r: lr / mx, g: lg / mx, b: lb / mx };
      }
      return out;
    }
  };
  A.minStep = 2.2;
})(window);
