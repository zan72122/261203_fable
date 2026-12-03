/* ガラス吹き工房 — ガラスの形としくみ
   竿の先からの距離 u（cm）ごとに、外の半径 R・中の空気の半径 Ri・中心線のずれ C を持つ回転体。
   ふくらみ b（0=玉 → 1=花瓶）でキーの形をなめらかにつなぐ。
   回さないと重さで垂れ（たるみ S）、かたよった玉（ゆがみ ecc）は回すとそろう。 */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U;
  var N = 112, U0 = -0.9, PIPE_R = 0.82, BORE = 0.36;

  /* ガラスの色（1cm あたりの吸収 r,g,b）と、皿の色 */
  GB.COLORS = [
    { k: 'gold', sig: [0.02, 0.2, 1.05], dish: [236, 176, 52] },
    { k: 'blue', sig: [1.35, 0.72, 0.05], dish: [40, 92, 214] },
    { k: 'green', sig: [0.95, 0.07, 0.80], dish: [44, 170, 86] },
    { k: 'purple', sig: [0.30, 1.15, 0.22], dish: [150, 70, 190] },
    { k: 'aqua', sig: [1.05, 0.10, 0.16], dish: [40, 190, 200] },
    { k: 'rose', sig: [0.04, 1.05, 0.62], dish: [232, 84, 120] }
  ];

  /* ---- キーの形 ---- */
  /* out: 外形の点 [x̂, R]（x̂: 0=竿の上 1=先端）, cap: 先の丸みの長さ cm, K: 壁の厚さを決める数, L: 長さ cm */
  function keyframes(v) {
    var bR = v.belly, bp = v.bellyPos, nk = v.neck;
    return [
      { b: 0, L: 7.0, cap: 2.7, K: 99, out: [[0, 0.86], [0.07, 1.3], [0.16, 2.0], [0.32, 2.72], [0.55, 3.02], [0.78, 2.95], [1, 2.7]] },
      { b: 0.26, L: 7.9, cap: 2.9, K: 7.6, out: [[0, 0.86], [0.07, 1.36], [0.16, 2.12], [0.32, 2.92], [0.55, 3.22], [0.78, 3.12], [1, 2.85]] },
      { b: 0.56, L: 10.8, cap: 3.6, K: 5.6, out: [[0, 0.86], [0.06, 1.38], [0.15, 2.25], [0.3, 3.35], [0.55, 4.05], [0.78, 4.0], [1, 3.7]] },
      { b: 1, L: v.len, cap: 3.1, K: 2 * bR * 0.36 - 0.13, out: [[0, 0.86], [0.035, 1.5], [0.07, nk * 1.0], [0.13 + v.neckLen, nk * 0.96], [0.2 + v.neckLen, nk * 1.12],
        [0.33 + v.neckLen * 0.6, bR * 0.6], [bp - 0.13, bR * 0.88], [bp, bR], [bp + 0.14, bR * 0.97], [0.89, bR * 0.84], [1, bR * 0.66]] }
    ];
  }

  function sampleKey(k, R, Ri, Rb, Ka) {
    U.sampleCurve(k.out, N, R);
    var span = k.L - U0, xc = 1 - k.cap / span;
    for (var i = 0; i < N; i++) {
      var x = i / (N - 1);
      Rb[i] = R[i];
      if (x > xc) { var q = (x - xc) / (1 - xc); R[i] *= Math.sqrt(Math.max(0, 1 - q * q)); }
      /* 竿に近いほど壁が厚い */
      var bias = 0.55 + 0.45 * U.sstep(0, 0.42, x);
      var K = Ka[i] = Math.min(60, k.K * bias);
      Ri[i] = k.K >= 90 ? 0 : Math.sqrt(Math.max(0, R[i] * R[i] - K));
    }
  }

  var Glass = GB.Glass = function (opt) {
    opt = opt || {};
    var r = this.rnd = U.rng(opt.seed || 7);
    this.color = GB.COLORS[opt.color || 0];
    this.colorIdx = opt.color || 0;
    /* できあがりの形のばらつき */
    this.v = { belly: 5.5, bellyPos: 0.6, neck: 1.85, neckLen: 0.02, len: 18.5 };
    this.setStyle(0.5, r);
    this.N = N; this.u0 = U0; this.u1 = 7;
    this.R = new Float32Array(N); this.Ri = new Float32Array(N); this.C = new Float32Array(N);
    this._kR = []; this._kRi = []; this._kRb = []; this._kK = [];
    for (var i = 0; i < 4; i++) { this._kR.push(new Float32Array(N)); this._kRi.push(new Float32Array(N)); this._kRb.push(new Float32Array(N)); this._kK.push(new Float32Array(N)); }
    this.Rb = new Float32Array(N); this.Ka = new Float32Array(N);
    this.keysDirty = true;
    this.b = 0;            /* ふくらみ */
    this.bShow = 0;        /* 見た目のふくらみ（息のたびに少し先に） */
    this.puff = 0;         /* ひと吹きのふるえ */
    this.phi = r() * 6;    /* 竿の回転 */
    this.omega = 0;
    this.Sp = -0.15; this.Sz = 0.1;  /* たるみ（先端のずれ cm、上下・手前奥） */
    this.ecc = 0.55; this.eccA = r() * 6; /* かたより */
    this.heat = 1;         /* やわらかさ（1=よく流れる） */
    this.glow = 0.8;       /* 光の温度（0.8 = 真っ赤〜オレンジ） */
    this.tc = 0;           /* 冷め（0=真っ赤 → 1=透明な色ガラス） */
    this.emit = 1;         /* 光っている強さ */
    this.flare = 0;        /* 口を開いた形への変化（棚へ運ぶとき） */
    this.seeds = [];
    for (i = 0; i < 9; i++) this.seeds.push({ x: r.range(0.18, 0.92), a: r() * 6.283, d: r.range(0.25, 0.85), r: r.range(0.04, 0.11) });
    this.update(0);
  };

  /* 吹き方で形を変える（たくさん吹く → まるく大きい／やさしく → すらりと細い） */
  Glass.prototype.setStyle = function (big, r) {
    r = r || this.rnd;
    var v = this.v;
    v.belly = 4.9 + 1.25 * big + r.range(-0.15, 0.15);
    v.len = 19.6 - 2.6 * big + r.range(-0.4, 0.4);
    v.bellyPos = 0.62 - 0.05 * big + r.range(-0.03, 0.03);
    v.neck = 1.75 + r.range(0, 0.3);
    v.neckLen = r.range(0, 0.06) + (1 - big) * 0.04;
    this.keysDirty = true;
  };

  Glass.prototype.buildKeys = function () {
    this.keys = keyframes(this.v);
    for (var i = 0; i < 4; i++) sampleKey(this.keys[i], this._kR[i], this._kRi[i], this._kRb[i], this._kK[i]);
    this.keysDirty = false;
  };

  /* 形（R, Ri, C）を今のふくらみ・たるみから作る */
  Glass.prototype.shape = function () {
    if (this.keysDirty) this.buildKeys();
    var ks = this.keys, b = U.clamp(this.bShow, 0, 1), k = 0;
    while (k < 2 && b > ks[k + 1].b) k++;
    var t = U.smooth((b - ks[k].b) / (ks[k + 1].b - ks[k].b));
    var A = this._kR[k], B = this._kR[k + 1], Ai = this._kRi[k], Bi = this._kRi[k + 1];
    var L = U.lerp(ks[k].L, ks[k + 1].L, t);
    /* ひと吹きのふるえ：少しふくらんで戻る */
    var pf = 1 + this.puff * 0.03;
    this.u0 = U0; this.u1 = L;
    var span = L - U0, R = this.R, Ri = this.Ri, C = this.C;
    var bubbleStarted = false;
    var Ab = this._kRb[k], Bb = this._kRb[k + 1], AK = this._kK[k], BK = this._kK[k + 1];
    for (var i = 0; i < N; i++) {
      var x = i / (N - 1), u = U0 + span * x;
      var r = U.lerp(A[i], B[i], t), ri = U.lerp(Ai[i], Bi[i], t);
      this.Rb[i] = U.lerp(Ab[i], Bb[i], t) * pf; this.Ka[i] = U.lerp(AK[i], BK[i], t);
      if (u > 0.3) { r *= pf; ri *= pf; }
      /* 竿の中は空気の通り道 */
      if (u < 0) ri = Math.max(ri, BORE);
      R[i] = r; Ri[i] = Math.min(ri, r - 0.16);
      if (Ri[i] < 0) Ri[i] = 0;
    }
    /* 竿の穴から泡までの細い通り道 */
    for (i = 0; i < N; i++) {
      if (Ri[i] > BORE) { bubbleStarted = true; break; }
      Ri[i] = Math.max(Ri[i], BORE * (1 - U.sstep(0.2, 0.9, U0 + span * i / (N - 1))));
    }
    /* たるみ・かたより：先へ行くほど大きくずれる */
    var ec = this.ecc * Math.cos(this.phi + this.eccA);
    for (i = 0; i < N; i++) {
      var uu = Math.max(0, U0 + span * i / (N - 1)) / L;
      C[i] = this.Sp * Math.pow(uu, 1.8) + ec * uu * uu;
    }
    if (this.flare > 0) this.applyFinish(this.flare);
  };

  /* 棚に置く形：竿から外して口を開き、底を平らにする（f=0 竿の上の形 → 1 棚の形） */
  Glass.prototype.applyFinish = function (f) {
    var R = this.R, Ri = this.Ri, C = this.C, n = N, L = this.u1;
    var span0 = L - U0, a = U.smooth(f);
    var Rb2 = this._fRb || (this._fRb = new Float32Array(N)), Ri2 = this._fRi || (this._fRi = new Float32Array(N)), K2 = this._fK || (this._fK = new Float32Array(N));
    /* 口（u=0）から先だけを取り出す */
    for (var i = 0; i < n; i++) {
      var u = L * i / (n - 1), fi = (u - U0) / span0 * (n - 1), i0 = Math.min(n - 2, fi | 0), t = fi - i0;
      Rb2[i] = this.Rb[i0] + (this.Rb[i0 + 1] - this.Rb[i0]) * t;
      Ri2[i] = Ri[i0] + (Ri[i0 + 1] - Ri[i0]) * t;
      K2[i] = this.Ka[i0] + (this.Ka[i0 + 1] - this.Ka[i0]) * t;
    }
    var neckR = 0, bodyMax = 0;
    for (i = 0; i < n * 0.2; i++) neckR = Math.max(neckR, Rb2[i]);
    for (i = 0; i < n; i++) bodyMax = Math.max(bodyMax, Rb2[i]);
    var capF = 1.1, base = 0.75;
    for (i = 0; i < n; i++) {
      var uu = L * i / (n - 1), d = L - uu;
      /* 底：角を少し丸めた平らな底 */
      var env = d >= capF ? 1 : Math.pow(Math.max(0, 1 - Math.pow(1 - d / capF, 3)), 1 / 3);
      var r = Rb2[i] * env;
      /* 中：底は厚く、内側の角も丸く */
      var di = d - base, envI = di <= 0 ? 0 : di >= 1.3 ? 1 : Math.sqrt(1 - Math.pow(1 - di / 1.3, 2));
      var ri = Math.sqrt(Math.max(0, Rb2[i] * Rb2[i] - K2[i])) * envI;
      /* 口：少し広げて、中を開ける */
      var lip = 1 - U.sstep(0, 1.5, uu);
      r += lip * neckR * 0.22;
      ri = U.lerp(r - 0.28, Math.min(ri, Ri2[i] > 0 ? Math.max(Ri2[i], ri * 0.95) : ri), U.sstep(0, 1.5, uu));
      R[i] = U.lerp(R[i], r, a);
      Ri[i] = U.lerp(Ri[i], Math.min(ri, r - 0.14), a);
      if (Ri[i] < 0) Ri[i] = 0;
      C[i] = C[i] * (1 - a);
    }
    this.u0 = U.lerp(U0, 0, a);
    this.bodyMax = bodyMax;
  };

  /* しくみを進める。inp: { blow: 息の強さ 0..1, spin: 回す速さ rad/s（指） } */
  Glass.prototype.update = function (dt, inp) {
    inp = inp || {};
    var fluid = U.clamp(1 - this.tc * 1.6, 0, 1) * this.heat;
    /* 回転：指の回しと、ゆっくり止まる慣性 */
    if (inp.spin !== undefined && inp.spin !== null) this.omega = U.approach(this.omega, inp.spin, 9, dt);
    else this.omega = U.approach(this.omega, 0, 1.4, dt);
    var dphi = this.omega * dt;
    this.phi += dphi;
    /* たるみ：回すと向きが回り、重さはいつも下へ */
    var c = Math.cos(dphi), s = Math.sin(dphi), sp = this.Sp * c - this.Sz * s, sz = this.Sp * s + this.Sz * c;
    var heavy = 0.55 + 0.45 * (this.u1 / 7);
    sp -= 0.7 * heavy * fluid * dt;
    var rel = Math.exp(-0.2 * fluid * dt);
    this.Sp = sp * rel; this.Sz = sz * rel;
    var lim = 0.3 * this.u1;
    var m = Math.sqrt(this.Sp * this.Sp + this.Sz * this.Sz);
    if (m > lim) { this.Sp *= lim / m; this.Sz *= lim / m; }
    /* 息：ふくらむ。回さずに吹くと少しかたよる */
    var blow = inp.blow || 0;
    if (blow > 0 && fluid > 0.2) {
      this.b = Math.min(1, this.b + blow * dt);
      this.ecc = Math.min(0.9, this.ecc + blow * dt * 0.9 * U.clamp(1 - Math.abs(this.omega) / 2, 0, 1));
    }
    this.ecc *= Math.exp(-0.16 * Math.abs(dphi));
    this.bShow = U.approach(this.bShow, this.b, 3.2, dt);
    this.puff = U.approach(this.puff, 0, 5, dt);
    this.shape();
  };

  /* いまの形の、たるみ量（cm） */
  Glass.prototype.droop = function () { return Math.abs(this.Sp) + Math.abs(this.ecc) * 0.7; };
  Glass.prototype.maxR = function () { var m = 0; for (var i = 0; i < N; i++) if (this.R[i] > m) m = this.R[i]; return m; };

  /* 指定の u での値（線形補間） */
  Glass.prototype.at = function (u) {
    var f = (u - this.u0) / (this.u1 - this.u0) * (N - 1);
    f = U.clamp(f, 0, N - 1.001);
    var i = f | 0, t = f - i;
    return { R: this.R[i] + (this.R[i + 1] - this.R[i]) * t, Ri: this.Ri[i] + (this.Ri[i + 1] - this.Ri[i]) * t, C: this.C[i] + (this.C[i + 1] - this.C[i]) * t };
  };

  GB.PIPE_R = PIPE_R;
})(window);
