/* ろくろ陶芸 — 粘土のしくみ（高さごとの半径で表す回転体）
   進み具合 F: 0〜0.2 芯出し（いびつな塊がまるく落ち着く）→ 0.18〜0.36 穴をあける → 0.32〜1 壁をのばして器へ。
   指の動き: 上へなぞる → 背が高く（壺のほうへ）、下へ → 低く、外へ → その高さがふくらむ／広がる、内へ → しぼる。
   なにもしなくても時間で進み、60秒以内に必ず器の形になる。 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, TAU = U.TAU;

  /* 形の節点（高さの割合 → 半径 cm） */
  var SK = [0, 0.12, 0.28, 0.44, 0.6, 0.74, 0.86, 0.94, 1];
  var SHAPES = {
    raw: { H: 7.4, r: [5.5, 5.85, 5.75, 5.35, 4.7, 3.85, 2.9, 1.9, 0.0] },
    puck: { H: 6.6, r: [5.4, 5.5, 5.45, 5.3, 5.0, 4.5, 3.7, 2.8, 1.5] },
    puckOpen: { H: 6.1, r: [5.45, 5.55, 5.55, 5.5, 5.35, 5.1, 4.8, 4.45, 4.0] },
    bowl: { H: 7.6, r: [3.3, 4.45, 5.5, 6.2, 6.65, 6.9, 7.0, 7.0, 6.88] },
    cup: { H: 10.8, r: [3.65, 3.85, 3.9, 3.82, 3.76, 3.8, 3.95, 4.05, 4.18] },
    jar: { H: 15.4, r: [3.8, 5.0, 5.95, 6.15, 5.7, 4.5, 3.1, 2.8, 3.35] }
  };
  RK.SHAPES = SHAPES; RK.SK = SK;

  /* 粘土の種類（ぬれた色・乾いた色・粒の色） */
  RK.CLAYS = [
    { wet: [164, 104, 72], dry: [226, 184, 146], spk: [84, 52, 36] },    /* 赤土 */
    { wet: [172, 162, 150], dry: [240, 233, 220], spk: [100, 90, 80] },  /* 白土 */
    { wet: [170, 132, 92], dry: [238, 212, 166], spk: [96, 72, 50] },    /* 黄土（信楽ふう） */
    { wet: [110, 99, 92], dry: [176, 166, 157], spk: [48, 44, 42] }      /* 黒土 */
  ];

  var NDEV = 25, NG = 200, NW = 25, MAXN = 200, MAXF = 640;
  function sampleN(a, n, s) {
    var f = (s < 0 ? 0 : s > 1 ? 1 : s) * (n - 1), i = f | 0;
    if (i >= n - 1) return a[n - 1];
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  }

  function Clay(seed, clayIdx, tau0) {
    var r = U.rng(seed);
    this.seed = seed; this.r = r;
    this.ci = clayIdx; this.col = RK.CLAYS[clayIdx % RK.CLAYS.length];
    this.F = 0; this.center = 0; this.tau = tau0; this.tau0 = tau0; this.tauLock = false;
    this.hBoost = 0; this.childAmt = 0; this.formed = false; this.settle = 0;
    this.dev = new Float32Array(NDEV); this.dev2 = new Float32Array(NDEV);
    this.grooves = new Float32Array(NG); this.gtmp = new Float32Array(NG);
    this.wet = new Float32Array(NW);
    for (var i = 0; i < NW; i++) this.wet[i] = 0.0;
    this.dry = 0;            /* 乾き（0 ぬれ → 1 からから） */
    this.squash = 1;         /* 落ちてきたときのつぶれ */
    this.psi = r() * TAU;
    this.ringSp = 0.8 + r() * 0.25;   /* ろくろ目の間かく(cm) */
    /* いびつな塊のでこぼこ（回すと形がゆれて見える） */
    this.harm = [];
    for (var k = 2; k <= 5; k++) this.harm.push([k, (0.5 + r()) * (k === 2 ? 0.55 : k === 3 ? 0.4 : 0.22), r() * TAU, (r() - 0.5) * 2.2]);
    /* 粒（回転を見せる） */
    this.specks = [];
    for (var j = 0; j < 150; j++) this.specks.push({ u: r() * TAU, s: 0.03 + r() * 0.94, sz: 0.025 + r() * r() * 0.07, t: r() < 0.7 ? -1 : 1 });
    /* 塊の上のくぼみ（手でたたいたあと） */
    this.dents = [];
    for (var d = 0; d < 4; d++) this.dents.push({ u: r() * TAU, s: 0.2 + r() * 0.6, sz: 0.35 + r() * 0.9, el: 0.5 + r() * 0.9 });
    /* こねたときのしわ */
    this.folds = [];
    /* こねた（菊練り）ときのしわ：ななめ縦に流れる */
    var fu = r() * TAU;
    for (var f = 0; f < 5; f++) this.folds.push({ u: fu + f * (0.5 + r() * 0.5), s: 0.12 + r() * 0.2, du: 0.15 + r() * 0.3, ds: 0.35 + r() * 0.35 });
    this.smears = []; this.beads = []; this.lines = []; this.curLine = null;
    this.geo = {
      n: 0, ys: new Float32Array(MAXF), ro: new Float32Array(MAXF), wet: new Float32Array(MAXF), dry: new Float32Array(MAXF),
      ni: 0, yi: new Float32Array(MAXN), ri: new Float32Array(MAXN),
      H: 6, topR: 0, topRi: 0, lumpA: 0, wobE: 0, wobAng: 0, rot: 0, harm: this.harm, col: this.col, dents: this.dents, dentA: 0
    };
    this.K = new Array(SK.length);
  }
  RK.Clay = Clay;
  var P = Clay.prototype;

  P.stage = function () {
    var F = this.F;
    return { open: U.sstep(0.17, 0.36, F), m: this.formed ? 1 : U.sstep(0.3, 0.97, F) };
  };

  function vesselR(i, tau) {
    var b = SHAPES.bowl.r[i], c = SHAPES.cup.r[i], j = SHAPES.jar.r[i];
    return tau < 0.5 ? U.lerp(b, c, tau / 0.5) : U.lerp(c, j, (tau - 0.5) / 0.5);
  }
  function vesselH(tau) {
    return tau < 0.5 ? U.lerp(SHAPES.bowl.H, SHAPES.cup.H, tau / 0.5) : U.lerp(SHAPES.cup.H, SHAPES.jar.H, (tau - 0.5) / 0.5);
  }

  /* ---------- 指（またはお手本の指）がふれているあいだの効果 ---------- */
  /* ct: { s:高さの割合, vOut:外向きの速さ cm/s, vUp:上向きの速さ cm/s, w:強さ0..1, ghost:お手本か } */
  P.touch = function (dt, ct) {
    if (this.formed) return;
    var w = ct.w, up = Math.max(0, ct.vUp), down = Math.max(0, -ct.vUp), out = Math.max(0, ct.vOut), inn = Math.max(0, -ct.vOut);
    var sp = Math.min(30, Math.sqrt(ct.vOut * ct.vOut + ct.vUp * ct.vUp));
    this.center = Math.min(1, this.center + dt * 0.55 * w);
    this.F += dt * w * (ct.ghost ? 0.008 : 0.012 + sp * 0.0016);
    var st = this.stage();
    if (!ct.ghost) {
      this.childAmt += dt * w * (sp + 1);
      if (!this.tauLock && st.m > 0.02) this.tau = U.clamp(this.tau + dt * w * (0.03 * up - 0.024 * down - 0.022 * out + 0.012 * inn), 0, 1);
      if (!this.tauLock && st.m <= 0.02) this.tau = U.clamp(this.tau + dt * w * (0.012 * up - 0.01 * down - 0.008 * out), 0, 1);
      this.hBoost = U.clamp(this.hBoost + dt * w * (0.24 * up - 0.2 * down), -2.2, st.m > 0.5 ? 3.0 : 4.8);
      /* その高さをふくらませる／しぼる */
      var amt = dt * w * (0.036 * out - 0.04 * inn) * (0.55 + 0.45 * st.m);
      if (amt !== 0) {
        for (var i = 0; i < NDEV; i++) {
          var ds = i / (NDEV - 1) - ct.s, gg = Math.exp(-ds * ds / (2 * 0.12 * 0.12));
          this.dev[i] = U.clamp(this.dev[i] + amt * gg, -0.3, 0.36);
        }
      }
    }
    /* ろくろ目（指の跡）：らせん状にならぶ細い溝 */
    /* 指が通った所は、前の跡が消えて新しいろくろ目になる（足し算しないので縞にならない） */
    var H = this.geo.H || 7, sig = 0.55 / H, rate = dt * w * (ct.ghost ? 2.2 : 4.5), sp2 = this.ringSp;
    var lo = Math.max(0, Math.floor((ct.s - 3 * sig) * (NG - 1))), hi = Math.min(NG - 1, Math.ceil((ct.s + 3 * sig) * (NG - 1)));
    for (var q = lo; q <= hi; q++) {
      var sq = q / (NG - 1), dd = (sq - ct.s) / sig, yq = sq * H;
      var ph = TAU * yq / sp2 + 0.9 * Math.sin(yq * 0.7 + this.psi) + 0.5 * Math.sin(yq * 1.9);
      var c0 = 0.5 + 0.5 * Math.cos(ph), ring = c0 * c0 * (0.03 + 0.024 * (0.5 + 0.5 * Math.sin(yq * 1.3 + this.psi * 2)));
      var kk = Math.min(1, rate * Math.exp(-dd * dd * 0.5));
      this.grooves[q] += (ring - this.grooves[q]) * kk;
    }
    /* 指のまわりはどべと水でつやが出る */
    var wi = Math.round(ct.s * (NW - 1));
    for (var v = Math.max(0, wi - 2); v <= Math.min(NW - 1, wi + 2); v++) this.wet[v] = Math.min(1, this.wet[v] + dt * 0.12 * w);
    /* どべのすじ */
    if (this.r() < dt * 3.5 * w && this.smears.length < 26)
      this.smears.push({ u: this.r() * TAU, s: U.clamp(ct.s + (this.r() - 0.5) * 0.06, 0.03, 0.97), len: 0.5 + this.r() * 1.4, a: 0.22 + this.r() * 0.2, life: 5 + this.r() * 5, l: 0 });
  };

  /* 水をかけた（スポンジから落ちたしずく） */
  P.addWater = function (s, amt) {
    var wi = Math.round(U.sat(s) * (NW - 1));
    for (var v = 0; v < NW; v++) { var d = Math.abs(v - wi); if (d < 4) this.wet[v] = Math.min(1, this.wet[v] + amt * (1 - d / 4)); }
    if (this.beads.length < 34) this.beads.push({ u: this.r() * TAU, s: U.clamp(s + (this.r() - 0.5) * 0.1, 0.05, 0.98), sz: 0.08 + this.r() * 0.1, life: 3 + this.r() * 4, l: 0 });
  };
  P.wetAvg = function () { var a = 0; for (var i = 0; i < NW; i++) a += this.wet[i]; return a / NW; };

  /* ---------- 毎フレームの進行 ---------- */
  /* spinning: 回っているか / auto: 時間で進めるか / tSpin: 回り始めてからの秒 */
  P.update = function (dt, spinning, auto, tSpin, touching) {
    var i;
    if (spinning && auto && !this.formed) {
      /* 時間でも進む。40秒をすぎたら急いで仕上げる（60秒以内に必ず器になる） */
      var rate = 1 / 40 + (tSpin > 36 ? 0.06 : 0);
      this.F += dt * rate;
      this.center = Math.max(this.center, Math.min(1, this.F / 0.2));
      /* 子どもがあまり動かしていないときは、その回の器のほうへ少しずつ */
      var drift = 0.12 * Math.exp(-this.childAmt / 10);
      if (!this.tauLock) this.tau += (this.tau0 - this.tau) * Math.min(1, drift * dt);
    }
    if (this.F > 0.88) this.tauLock = true;
    /* 進み具合の上限（速すぎないように） */
    if (!this.formed && this.F >= 1) { this.F = 1; this.formed = true; this.settle = 0; this.finalize(); }
    if (this.formed) {
      this.settle = Math.min(1, this.settle + dt / 1.3);
      if (this.devTarget) for (i = 0; i < NDEV; i++) this.dev[i] = U.approach(this.dev[i], this.devTarget[i], 4, dt);
    }

    /* 一時的なのび（上へなぞったとき）はゆっくり形へなじむ */
    this.hBoost = U.approach(this.hBoost, 0, this.formed ? 2.2 : touching ? 0.12 : 0.35, dt);
    /* なめらかに */
    var d = this.dev, d2 = this.dev2, k = Math.min(1, dt * (this.formed ? 3 : 0.6));
    for (i = 0; i < NDEV; i++) { var a = d[i > 0 ? i - 1 : 0], b = d[i < NDEV - 1 ? i + 1 : NDEV - 1]; d2[i] = d[i] + ((a + b) * 0.5 - d[i]) * k; }
    for (i = 0; i < NDEV; i++) d[i] = d2[i];
    /* 水は上から下へ流れ、少しずつかわく */
    var wt = this.wet, dec = spinning ? 0.012 : 0.006;
    for (i = NW - 2; i >= 0; i--) if (wt[i + 1] > wt[i]) wt[i] += (wt[i + 1] - wt[i]) * Math.min(1, 0.9 * dt);
    for (i = 0; i < NW; i++) wt[i] = Math.max(0.06, wt[i] - dec * dt);
    /* どべのすじ・水玉 */
    for (i = this.smears.length - 1; i >= 0; i--) { var sm = this.smears[i]; sm.l += dt; if (sm.l > sm.life) this.smears.splice(i, 1); }
    for (i = this.beads.length - 1; i >= 0; i--) {
      var bd = this.beads[i]; bd.l += dt; bd.s -= dt * 0.018;
      if (bd.l > bd.life || bd.s < 0.02) this.beads.splice(i, 1);
    }
  };

  /* 器になった瞬間：ふくらみ・しぼりをなめらかにして、ほどよい大きさにおさめる */
  P.finalize = function () {
    var d = this.dev, i, it;
    for (it = 0; it < 6; it++) {
      for (i = 1; i < NDEV - 1; i++) this.dev2[i] = (d[i - 1] + 2 * d[i] + d[i + 1]) / 4;
      this.dev2[0] = d[0]; this.dev2[NDEV - 1] = d[NDEV - 1];
      for (i = 0; i < NDEV; i++) d[i] = this.dev2[i];
    }
    this.devTarget = new Float32Array(NDEV);
    for (i = 0; i < NDEV; i++) this.devTarget[i] = U.clamp(d[i] * 0.75, -0.16, 0.2);
    this.tauLock = true;
  };

  /* ---------- 描画用の形を作る ---------- */
  /* cam: 画面の大きさから輪切りの数を決める */
  P.computeGeo = function (cam, rot) {
    var G = this.geo, st = this.stage(), c = U.smooth(this.center), m = st.m, o = st.open, i;
    var raw = SHAPES.raw, puck = SHAPES.puck, K = this.K, K2 = this.K2 || (this.K2 = new Array(SK.length));
    for (i = 0; i < SK.length; i++) {
      K[i] = U.lerp(puck.r[i], SHAPES.puckOpen.r[i], o);
      K2[i] = vesselR(i, this.tau);
    }
    var Hk = U.lerp(U.lerp(raw.H, U.lerp(puck.H, SHAPES.puckOpen.H, o), c), vesselH(this.tau), m);
    var H = Math.max(2.5, Hk + this.hBoost) * this.squash;
    var wsc = Math.sqrt(Hk / Math.max(2.5, Hk + this.hBoost)) / Math.sqrt(this.squash);
    G.H = H;
    /* 形は細かい等間隔で持つ（描くときに輪郭の長さで輪切りを選び直す） */
    var n = Math.round(H * cam.k * cam.cosT / 2.3) * 3;
    n = n < 42 ? 42 : n > MAXF ? MAXF : n;
    G.n = n;
    var minR = U.lerp(1.2, 2.3, m);
    for (i = 0; i < n; i++) {
      var s = i / (n - 1);
      /* 生の塊はまるい山（式で）、芯が出た塊と器は節点から */
      var rRaw = 5.75 * Math.sqrt(Math.max(0, 1 - Math.pow(s, 2.4))) * (1 + 0.04 * (1 - s));
      var rb = c < 0.999 ? U.lerp(rRaw, U.herm(SK, K, s), c) : U.herm(SK, K, s);
      if (m > 0.001) rb = U.lerp(rb, U.herm(SK, K2, s), m);
      var r = rb * wsc * (1 + U.sampleArr(this.dev, s));
      if (s < 0.95 || m > 0.2 || c > 0.5) r = Math.max(minR, r);
      r -= U.sampleArr(this.grooves, s);
      G.ys[i] = s * H; G.ro[i] = Math.max(0, r);
      G.wet[i] = U.sampleArr(this.wet, s);
      G.dry[i] = this.dry <= 0 ? 0 : U.sat((this.dry * 1.75 - (1 - s)) / 0.75);
    }
    /* 底のきわ：ろくろにどべがたまって少し広がる */
    for (i = 0; i < 6; i++) G.ro[i] += 0.18 * Math.exp(-i * 0.7);
    G.topR = G.ro[n - 1];
    /* 中の空洞 */
    G.ni = 0; G.topRi = 0;
    if (o > 0.004) {
      var t = U.lerp(1.3, 0.72, m), f = 1.0;
      var riTopU = o * Math.max(0, G.topR - t);
      var depthU = o * (H - f);
      var yFloor = H - depthU;
      var ni = Math.round((H - yFloor) * cam.k * cam.cosT / 2.4);
      ni = ni < 6 ? 6 : ni > MAXN ? MAXN : ni;
      G.ni = ni;
      for (i = 0; i < ni; i++) {
        var q = i / (ni - 1), y = yFloor + (H - yFloor) * q;
        var uU = riTopU * Math.sqrt(q);
        var roY = sampleN(G.ro, n, y / H);
        var off = Math.max(0, roY - t) * Math.sqrt(U.sat((y - f) / 1.6));
        var ri = U.lerp(uU, off, m);
        ri = Math.min(ri, roY - 0.45);
        ri -= U.sampleArr(this.grooves, y / H) * 0.6;
        G.yi[i] = y; G.ri[i] = Math.max(0, ri);
      }
      G.ri[0] = 0;
      G.topRi = G.ri[ni - 1];
    }
    G.lumpA = 0.1 * Math.pow(1 - c, 1.5);
    G.dentA = Math.pow(1 - c, 1.2);
    G.wobE = 0.9 * Math.pow(1 - c, 1.3);
    G.rot = rot; G.wobAng = rot + this.psi;
    G.dryAll = this.dry;
    return G;
  };

  /* 模様の線（u: 粘土の上の角度, s: 高さの割合） */
  P.lineStart = function () { this.curLine = []; this.lines.push(this.curLine); };
  P.linePoint = function (u, s) {
    var L = this.curLine; if (!L) return;
    var n = L.length;
    if (n >= 2) { var du = u - L[n - 2], ds = s - L[n - 1]; if (du * du * 9 + ds * ds * 900 < 0.0016) return; }
    if (n > 1400) return;
    L.push(u, s);
  };
  P.lineEnd = function () { if (this.curLine && this.curLine.length < 4) { this.lines.pop(); } this.curLine = null; };
  P.linePts = function () { var n = 0; for (var i = 0; i < this.lines.length; i++) n += this.lines[i].length / 2; return n; };
})(window);
