/* 砂丘 — 地形（解析的な高さ関数）
   横に並んだ砂丘の列（横列砂丘）。1つの砂丘は
     風上側: ゆるい斜面（下はくぼみ、上はふくらむ）
     稜線  : 鋭い角（ブリンク）
     風下側: 安息角（約32°）のすべり面
   を持ち、稜線は蛇行し、高さも場所で変わる。風で稜線が風下へ少しずつ動く。 */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;

  var K = 16, N = 1024, DV = 2;          /* 砂丘の本数（周期）、稜線方向の表の数と間隔[m] */
  var PV = N * DV;                        /* 稜線方向の周期 2048m */
  var TANR = Math.tan(32 * U.DEG);        /* 安息角 */
  var CW = 5.2;                           /* 風上斜面の長さ ＝ 高さ×CW */
  var A_CONVEX = 0.62;

  var T = SD.terrain = {
    K: K, N: N, DV: DV, TANR: TANR,
    lam: 150,           /* 砂丘の間隔 */
    alpha: 0,           /* 卓越風の向き（東から反時計回り） */
    wx: 1, wy: 0,       /* 卓越風（砂丘が動く向き） */
    u0: 0, v0: 0,
    mig: 0,             /* 稜線の移動量の基準[m] */
    Hmax: 40,
    /* 出力（height を呼んだあと） */
    gx: 0, gy: 0, dune: 0, slip: 0, crestH: 0,
    Ct: null, Cd: null, Ht: null, Hd: null, Gt: null, Gd: null, St: null,

    init: function (seed, cfg) {
      cfg = cfg || {};
      var r = U.rng(seed || 1);
      this.alpha = (cfg.alpha !== undefined ? cfg.alpha : -12) * U.DEG;
      this.wx = Math.cos(this.alpha); this.wy = Math.sin(this.alpha);
      this.lam = cfg.lam || 150;
      this.Ct = new Float32Array(K * N); this.Cd = new Float32Array(K * N);
      this.Ht = new Float32Array(K * N); this.Hd = new Float32Array(K * N);
      this.Gt = new Float32Array(K * N); this.Gd = new Float32Array(K * N);
      var S = U.noise1Table(N, [6, 17, 41], r);
      var hmax = 0;
      for (var k = 0; k < K; k++) {
        var dl = U.noise1Table(N, [13, 29], r), hn = U.noise1Table(N, [9, 23, 53], r);
        var H0 = r.range(17, 30), rate = r.range(0.8, 1.2);
        if (k === 0) H0 = cfg.h0 || 24;
        if (k === 1) H0 = cfg.h1 || 27;
        for (var i = 0; i < N; i++) {
          var j = k * N + i;
          this.Ct[j] = S[i] * 34 + dl[i] * 13;
          var hh = H0 * (0.62 + 0.38 * hn[i]);
          /* ところどころ低い鞍部 */
          var dip = U.sstep(-0.55, -0.85, hn[i]);
          hh *= 1 - 0.45 * dip;
          this.Ht[j] = hh;
          this.Gt[j] = rate * U.clamp(Math.sqrt(22 / Math.max(hh, 4)), 0.7, 1.7);
          if (hh > hmax) hmax = hh;
        }
        for (var i2 = 0; i2 < N; i2++) {
          var a = k * N + ((i2 + N - 1) % N), b = k * N + ((i2 + 1) % N), c = k * N + i2;
          this.Cd[c] = (this.Ct[b] - this.Ct[a]) / (2 * DV);
          this.Hd[c] = (this.Ht[b] - this.Ht[a]) / (2 * DV);
          this.Gd[c] = (this.Gt[b] - this.Gt[a]) / (2 * DV);
        }
      }
      this.Hmax = hmax + 3;
      /* カメラの場所（原点）を、砂丘0 の稜線の少し風上（稜線の上に立つ）に置く */
      /* 稜線0 のいちばん高いあたり（前方へ下っていく所）を探す */
      var bi = 0, bh = -1e9, mode = cfg.mode || 1;
      for (var q = 0; q < N; q++) {
        var hq = this.Ht[q], sc;
        if (mode === 1) {
          /* 前方で稜線が高くなっていく所（稜線を見上げる） */
          var a1 = this.Ht[(q + 15) % N], a2 = this.Ht[(q + 35) % N];
          sc = (a1 - hq) * 0.6 + (a2 - hq) * 0.6 + hq * 0.35 - Math.abs(this.Cd[(q + 10) % N]) * 30;
        } else {
          var ahead = this.Ht[((q + 60) % N)];
          sc = hq - 0.35 * ahead;
        }
        if (sc > bh) { bh = sc; bi = q; }
      }
      if (cfg.vi !== undefined) bi = cfg.vi;
      this.v0 = bi * DV;
      this.camI = bi;
      var want = cfg.camd !== undefined ? cfg.camd : (mode === 1 ? 11 : 0.8);  /* 稜線0 まで風下へ何m */
      this.u0 = want - this.Ct[bi];
      /* 足もとの稜線はゆっくり、前方や遠くの稜線はしっかり動く（近くのふちは画面上で大きく動き、作り直しが追いつかないため） */
      for (var i3 = 0; i3 < N; i3++) {
        var dvv = Math.abs(((i3 - bi + N * 1.5) % N) - N * 0.5) * DV;
        this.Gt[i3] *= 0.12 + 0.88 * U.sstep(18, 55, dvv);
      }
      for (var i4 = 0; i4 < N; i4++) this.Gd[i4] = (this.Gt[(i4 + 1) % N] - this.Gt[(i4 + N - 1) % N]) / (2 * DV);
    },

    /* 稜線 k の、稜線方向の位置 v での u 座標と高さ */
    crestAt: function (k, v) {
      v += this.v0;
      var kk = ((k % K) + K) % K, vi = v / DV, i0 = Math.floor(vi), f = vi - i0;
      i0 = ((i0 % N) + N) % N; var i1 = (i0 + 1) % N, b = kk * N;
      var C = this.Ct[b + i0] + (this.Ct[b + i1] - this.Ct[b + i0]) * f;
      var G = this.Gt[b + i0] + (this.Gt[b + i1] - this.Gt[b + i0]) * f;
      var H = this.Ht[b + i0] + (this.Ht[b + i1] - this.Ht[b + i0]) * f;
      this.crestH = H;
      return k * this.lam + this.u0 + C + this.mig * G;
    },

    /* 高さと勾配（T.gx, T.gy）。dune: 砂丘部分の高さ、slip: すべり面らしさ */
    height: function (x, y, lod) {
      var wx = this.wx, wy = this.wy, lam = this.lam, mig = this.mig;
      var u = x * wx + y * wy, v = -x * wy + y * wx + this.v0;
      var vi = v / DV, i0 = Math.floor(vi), f = vi - i0;
      i0 = i0 & (N - 1); var i1 = (i0 + 1) & (N - 1);
      var Ct = this.Ct, Cd = this.Cd, Ht = this.Ht, Hd = this.Hd, Gt = this.Gt, Gd = this.Gd;
      /* おおよその番号（共有の蛇行は砂丘0の表で代用） */
      var kc = Math.round((u - this.u0 - Ct[i0] - mig) / lam);
      var best = 0, bu = 0, bv = 0, second = -1, su = 0, sv = 0, slip = 0;
      for (var m = -1; m <= 1; m++) {
        var k = kc + m, kk = k & (K - 1), b = kk * N;
        var a0 = b + i0, a1 = b + i1;
        var H = Ht[a0] + (Ht[a1] - Ht[a0]) * f;
        if (H < 0.3) continue;
        var C = k * lam + this.u0 + Ct[a0] + (Ct[a1] - Ct[a0]) * f + mig * (Gt[a0] + (Gt[a1] - Gt[a0]) * f);
        var Cp = Cd[a0] + (Cd[a1] - Cd[a0]) * f + mig * (Gd[a0] + (Gd[a1] - Gd[a0]) * f);
        var Hp = Hd[a0] + (Hd[a1] - Hd[a0]) * f;
        var d = u - C, P, Pd, PH, sl = 0;
        if (d <= 0) {
          var Lw = CW * H, t = -d / Lw;
          if (t >= 1) continue;
          var om = 1 - t;
          var fv = A_CONVEX * (1 - 3 * t * t + 2 * t * t * t) + (1 - A_CONVEX) * om;
          var fp = A_CONVEX * (6 * t * t - 6 * t) - (1 - A_CONVEX);
          P = H * fv; Pd = -fp / CW; PH = fv - t * fp;
        } else {
          P = H - d * TANR;
          if (P <= -2) continue;
          Pd = -TANR; PH = 1; sl = 1;
        }
        var pu = Pd, pv = -Pd * Cp + PH * Hp;
        /* なめらかな最大 */
        if (second < 0) { best = P; bu = pu; bv = pv; second = 0; slip = sl; }
        else {
          var kk2 = 2.0, diff = best - P, ad = diff < 0 ? -diff : diff;
          if (ad >= kk2) { if (P > best) { best = P; bu = pu; bv = pv; slip = sl; } }
          else {
            var hh = (kk2 - ad) / kk2, wA;
            if (best > P) wA = 1 - hh * 0.5; else wA = hh * 0.5;
            var nb = (best > P ? best : P) + hh * hh * kk2 * 0.25;
            bu = bu * wA + pu * (1 - wA); bv = bv * wA + pv * (1 - wA);
            slip = slip * wA + sl * (1 - wA);
            best = nb;
          }
        }
      }
      /* 地面（0）とのなめらかな最大：すべり面のすそ */
      if (second < 0) { best = 0; bu = 0; bv = 0; }
      else {
        var kt = 2.5, ad2 = best < 0 ? -best : best;
        if (ad2 < kt) {
          var h2 = (kt - ad2) / kt, w2 = best > 0 ? 1 - h2 * 0.5 : h2 * 0.5;
          best = (best > 0 ? best : 0) + h2 * h2 * kt * 0.25;
          bu *= w2; bv *= w2; slip *= w2;
        } else if (best < 0) { best = 0; bu = 0; bv = 0; slip = 0; }
      }
      /* 地面のゆるい起伏 */
      U.noise2g(x * 0.016 + 11.3, y * 0.016 + 3.7);
      var b1 = U.n2v * 1.6, b1x = U.n2x * 1.6 * 0.016, b1y = U.n2y * 1.6 * 0.016;
      var b2 = 0, b2x = 0, b2y = 0;
      if (!lod) { U.noise2g(x * 0.055 + 41.1, y * 0.055 + 17.9); b2 = U.n2v * 0.35; b2x = U.n2x * 0.35 * 0.055; b2y = U.n2y * 0.35 * 0.055; }
      this.gx = bu * wx - bv * wy + b1x + b2x;
      this.gy = bu * wy + bv * wx + b1y + b2y;
      this.dune = best; this.slip = slip;
      return best + b1 + b2;
    },

    /* 影の計算用：高さだけ（勾配なし） */
    heightOnly: function (x, y) {
      var wx = this.wx, wy = this.wy, lam = this.lam, mig = this.mig;
      var u = x * wx + y * wy, v = -x * wy + y * wx + this.v0;
      var vi = v / DV, i0 = Math.floor(vi), f = vi - i0;
      i0 = i0 & (N - 1); var i1 = (i0 + 1) & (N - 1);
      var Ct = this.Ct, Ht = this.Ht, Gt = this.Gt;
      var kc = Math.round((u - this.u0 - Ct[i0] - mig) / lam), best = 0;
      for (var m = -1; m <= 1; m++) {
        var k = kc + m, b = (k & (K - 1)) * N, a0 = b + i0, a1 = b + i1;
        var H = Ht[a0] + (Ht[a1] - Ht[a0]) * f;
        var C = k * lam + this.u0 + Ct[a0] + (Ct[a1] - Ct[a0]) * f + mig * (Gt[a0] + (Gt[a1] - Gt[a0]) * f);
        var d = u - C, P;
        if (d <= 0) {
          var t = -d / (CW * H);
          if (t >= 1) continue;
          P = H * (A_CONVEX * (1 - 3 * t * t + 2 * t * t * t) + (1 - A_CONVEX) * (1 - t));
        } else P = H - d * TANR;
        if (P > best) best = P;
      }
      return best + U.noise2g(x * 0.016 + 11.3, y * 0.016 + 3.7) * 1.6;
    }
  };
})(window);
