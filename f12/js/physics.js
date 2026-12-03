/* パラバルーン — 布と空気の物理
 *
 * 布は「中心から縁までの一本の鎖（子午線）」を軸まわりに回した膜として解く。
 *   ・布はのびない（鎖の各区間は ds より長くならない）。周方向はたるんでひだになる。
 *   ・布の下の空気の量 n と、布の下の体積 V から圧力 P が決まる（n > V で布を押し上げる）。
 *   ・縁と地面のすきまが開いていると、そこから空気が出入りする。
 *     みんなが縁を持ち上げる → すきまが開く → 空気が入る → 布がふくらむ。
 *   ・縁を地面に押さえる → すきまが閉じる → 空気が閉じこめられてドームになる。
 *   ・布は大きく軽いので、動きは空気の抵抗でゆっくりになる。
 */
(function (g) {
  'use strict';
  var PB = g.PB;

  var N = 26;            // 鎖の区間数
  var G = 2.2;           // 見かけの重力（空気の付加質量込みでゆっくり落ちる）
  var KP = 120;          // 空気のかたさ
  var CL = 0.9;          // 線形の空気抵抗
  var CN = 0.9;          // 面に垂直な空気抵抗（速度の2乗）
  var ITER = 12;

  function Cloth(Rc) {
    this.N = N; this.Rc = Rc; this.ds = Rc / N;
    this.r = new Float64Array(N + 1); this.z = new Float64Array(N + 1);
    this.pr = new Float64Array(N + 1); this.pz = new Float64Array(N + 1);
    this.s = new Float64Array(N + 1); this.w = new Float64Array(N + 1);
    this.Vref = (2 / 3) * Math.PI * Math.pow(Rc * PB.W.rDome, 3);
    this.n = 0; this.P = 0; this.V = 0; this.Q = 0;
    this.rimR = Rc * PB.W.rFlat; this.rimZ = PB.W.zDown;
    /* 非軸対称のゆれ（見た目用の二次的な振動） */
    this.swx = 0; this.swy = 0; this.svx = 0; this.svy = 0;        // 横ゆれ
    this.lob = [0, 0, 0, 0, 0, 0]; this.lobv = [0, 0, 0, 0, 0, 0]; // m=2,3,4 の cos/sin… ここでは m=2,3 の cos,sin と m=4
    for (var i = 0; i <= N; i++) {
      this.s[i] = i * this.ds;
      this.w[i] = 1 / (this.s[i] + this.ds * 0.5);
      this.r[i] = this.pr[i] = this.s[i] * PB.W.rFlat;
      this.z[i] = this.pz[i] = 0;
    }
    this.w[N] = 0;
    this.apex = 0;   // いちばん高いところ
    this.dome = 0;
  }

  Cloth.prototype.volume = function () {
    var r = this.r, z = this.z, V = 0;
    for (var i = 0; i < N; i++) {
      V += (r[i + 1] - r[i]) * (z[i] * (2 * r[i] + r[i + 1]) + z[i + 1] * (r[i] + 2 * r[i + 1]));
    }
    return V * Math.PI / 3;
  };

  /* c: {rimR, rimZ, Pext, cGap, cLeak, Pkeep}
   *   Pext  … すきまの外から押しこむ圧（持ち上げ・引き下ろしで空気をつかまえる分）
   *   Pkeep … これより圧が高い分だけ布からもれる（閉じこめた空気を保つ） */
  Cloth.prototype.step = function (dt, c) {
    var SUB = 2, h = dt / SUB, h2 = h * h;
    var r = this.r, z = this.z, pr = this.pr, pz = this.pz, s = this.s, w = this.w, ds = this.ds;
    var r0 = this.rimR, z0 = this.rimZ, i, it;
    for (var sub = 1; sub <= SUB; sub++) {
      var rimR = r0 + (c.rimR - r0) * sub / SUB, rimZ = z0 + (c.rimZ - z0) * sub / SUB;

      /* 1. 体積と圧力 */
      var V = this.volume();
      var P = KP * (this.n - V) / this.Vref;
      if (P > 40) P = 40; else if (P < -8) P = -8;

      /* 2. 縁のすきまからの空気の出入りと、布からの小さなもれ */
      var gap = rimZ - 0.09; if (gap < 0) gap = 0;
      var Q = c.cGap * (2 * Math.PI * rimR * gap) * (c.Pext - P);
      this.n += Q * h;
      var pk = c.Pkeep || 0;
      if (P > pk) this.n -= c.cLeak * (P - pk) * h;
      if (this.n < 0) this.n = 0;
      this.Q = Q; this.P = P; this.V = V;

      /* 3. 力 → 位置（Verlet） */
      for (i = 0; i < N; i++) {
        var nr, nz, a;
        if (i === 0) { nr = 0; nz = 1; a = 1; }
        else {
          var tr = r[i + 1] - r[i - 1], tz = z[i + 1] - z[i - 1];
          var tl = Math.sqrt(tr * tr + tz * tz) || 1;
          nr = -tz / tl; nz = tr / tl;
          a = r[i] / s[i]; if (a > 1) a = 1;
        }
        var vr = (r[i] - pr[i]) / h, vz = (z[i] - pz[i]) / h;
        var vn = vr * nr + vz * nz, dn = CN * Math.abs(vn) * vn;
        var ar = P * a * nr - CL * vr - dn * nr;
        var az = P * a * nz - G - CL * vz - dn * nz;
        var nrr = r[i] + (r[i] - pr[i]) + ar * h2;
        var nzz = z[i] + (z[i] - pz[i]) + az * h2;
        pr[i] = r[i]; pz[i] = z[i];
        r[i] = nrr; z[i] = nzz;
      }
      pr[N] = r[N]; pz[N] = z[N];
      r[N] = rimR; z[N] = rimZ;
      r[0] = 0; pr[0] = 0;

      /* 4. 布はのびない＋地面 */
      for (it = 0; it < ITER; it++) {
        var a0 = (it & 1) ? 0 : N - 1, a1 = (it & 1) ? N : -1, st = (it & 1) ? 1 : -1;
        for (i = a0; i !== a1; i += st) {
          var dr = r[i + 1] - r[i], dz = z[i + 1] - z[i];
          var d = Math.sqrt(dr * dr + dz * dz);
          if (d > ds) {
            var k = (d - ds) / d / (w[i] + w[i + 1]);
            r[i] += dr * k * w[i]; z[i] += dz * k * w[i];
            r[i + 1] -= dr * k * w[i + 1]; z[i + 1] -= dz * k * w[i + 1];
          }
        }
        r[0] = 0;
        for (i = 0; i < N; i++) { if (z[i] < 0) z[i] = 0; if (r[i] < 0) r[i] = 0; }
      }
      /* 5. 折れ目をなめらかに（弱い曲げ剛性）と、地面のまさつ */
      for (i = 1; i < N; i++) {
        if (z[i] > 0.02) {
          r[i] += ((r[i - 1] + r[i + 1]) * 0.5 - r[i]) * 0.03;
          z[i] += ((z[i - 1] + z[i + 1]) * 0.5 - z[i]) * 0.03;
        } else {
          pr[i] = r[i] - (r[i] - pr[i]) * 0.7;
        }
      }
    }
    this.rimR = c.rimR; this.rimZ = c.rimZ;
    var ap = 0, dm = 0; for (i = 0; i <= N; i++) { if (z[i] > ap) ap = z[i]; if (i <= N - 6 && z[i] > dm) dm = z[i]; }
    this.apex = ap;
    this.dome = dm;  // 縁の近くを除いた、布のなかほどの高さ（空気でふくらんでいる量）

    /* 横ゆれ・ふくらみのゆれ（ばね） */
    var kS = 5.5, dS = 1.1;
    this.svx += (-kS * this.swx - dS * this.svx) * dt; this.swx += this.svx * dt;
    this.svy += (-kS * this.swy - dS * this.svy) * dt; this.swy += this.svy * dt;
    for (i = 0; i < 6; i++) {
      var kk = 9 + i * 3.5;
      this.lobv[i] += (-kk * this.lob[i] - 1.3 * this.lobv[i]) * dt;
      this.lob[i] += this.lobv[i] * dt;
    }
  };

  /* ぽよんと揺らす */
  Cloth.prototype.poke = function (dx, dy, amt) {
    this.svx += dx * amt; this.svy += dy * amt;
    for (var i = 0; i < 6; i++) this.lobv[i] += (Math.sin(i * 12.9898 + dx * 78.233 + dy * 37.719) ) * amt * 0.05;
  };

  PB.Cloth = Cloth;
})(typeof window !== 'undefined' ? window : globalThis);
