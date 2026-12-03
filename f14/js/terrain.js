// terrain.js — 地面の高さ場 (地山 base + ほぐれた土の積み重ね) と、土の崩れ (安息角) のシミュレーション
//  y は下向き。base[i] = 地山の上面の深さ (0 = もとの地面)。ほぐれた土は列ごとに色つきの層として積む。
(function () {
  'use strict';
  var G = window.G;
  var T = G.T = {};
  T.X0 = -11; T.X1 = 11; T.DX = 0.05;
  T.N = Math.round((T.X1 - T.X0) / T.DX);
  T.LOCK = 2.35;               // 機械の足元 (この範囲の地山は崩れない・掘れない)

  T.colX = function (i) { return T.X0 + (i + 0.5) * T.DX; };
  T.colOf = function (x) { return Math.floor((x - T.X0) / T.DX); };

  var acc = [0, 0, 0, 0];      // 取り出した土の [面積, r*面積, g*面積, b*面積]

  T.init = function (site, seed) {
    var N = T.N, nz = G.noise1(seed + 7), i, k;
    T.site = site; T.seed = seed;
    T.base = new Float32Array(N); T.base0 = new Float32Array(N);
    T.loose = new Float32Array(N);
    T.rock = new Float32Array(N);
    T.lock = new Uint8Array(N);
    T.stT = []; T.stC = [];
    // 地層の境目は少しうねる (見た目と掘ったときの色が一致するよう、ここで一度だけ決める)
    T.bound = [];
    var L = site.layers;
    for (k = 0; k < L.length; k++) {
      var nb = G.noise1(seed * 3 + k * 101), arr = new Float32Array(N);
      var amp = k === L.length - 1 ? 0.22 : 0.1 + k * 0.03;
      for (i = 0; i < N; i++) {
        var x = T.colX(i);
        arr[i] = L[k].d + (nb(x * 0.45) - 0.5) * 2 * amp + (nb(x * 1.7 + 40) - 0.5) * amp * 0.5;
      }
      T.bound.push(arr);
    }
    for (i = 0; i < N; i++) {
      var xx = T.colX(i), ax = Math.abs(xx);
      var b = (nz(xx * 0.55) - 0.5) * 0.05 + (nz(xx * 2.3 + 9) - 0.5) * 0.012;
      b *= G.smooth((ax - 2.4) / 1.2);
      T.base[i] = b; T.base0[i] = b;
      T.rock[i] = T.bound[L.length - 1][i];
      T.lock[i] = ax < T.LOCK ? 1 : 0;
      T.stT.push([]); T.stC.push([]);
    }
    T.mL = Math.tan(site.repose * G.DEG) * T.DX;
    T.mI = Math.tan(site.insitu * G.DEG) * T.DX;
    T.wt = site.water || 0;
    T.wl = 99;                 // 水面 (y 下向き)。99 = 水なし
    T.flip = false;
    T.moving = 0;
    T.d0 = 0; T.d1 = N - 1;    // 描きなおす列の範囲
  };

  T.markDirty = function (i0, i1) {
    if (i1 === undefined) i1 = i0;
    if (i0 < T.d0) T.d0 = i0;
    if (i1 > T.d1) T.d1 = i1;
  };
  T.takeDirty = function () {
    if (T.d0 > T.d1) return null;
    var r = [Math.max(0, T.d0 - 2), Math.min(T.N - 1, T.d1 + 2)];
    T.d0 = 1e9; T.d1 = -1;
    return r;
  };

  T.surf = function (i) { return T.base[i] - T.loose[i]; };
  T.surfAt = function (x) {
    var f = (x - T.X0) / T.DX - 0.5, i = Math.floor(f), t = f - i;
    if (i < 0) return T.surf(0);
    if (i >= T.N - 1) return T.surf(T.N - 1);
    return T.surf(i) * (1 - t) + T.surf(i + 1) * t;
  };
  // 区間 [x0,x1] でいちばん高い地表 (y が最小)
  T.topIn = function (x0, x1) {
    var i0 = G.clamp(T.colOf(x0), 0, T.N - 1), i1 = G.clamp(T.colOf(x1), 0, T.N - 1), m = 99;
    for (var i = i0; i <= i1; i++) { var s = T.base[i] - T.loose[i]; if (s < m) m = s; }
    return m;
  };
  T.layerAt = function (i, d) {
    var B = T.bound;
    for (var k = 0; k < B.length; k++) if (d < B[k][i]) return k;
    return B.length;          // 岩
  };
  T.layerCol = function (k) {
    var L = T.site.layers;
    return k < L.length ? L[k].c : T.site.rock;
  };
  // 地山の [d0,d1] を取り出したときの色を acc に足す
  function insituMix(i, d0, d1, a) {
    var d = d0;
    while (d < d1 - 1e-6) {
      var k = T.layerAt(i, d + 1e-5);
      var e = k < T.bound.length ? Math.min(d1, T.bound[k][i]) : d1;
      if (e <= d) e = d1;
      var c = T.layerCol(k), m = (e - d) * T.DX;
      a[0] += m; a[1] += c[0] * m; a[2] += c[1] * m; a[3] += c[2] * m;
      d = e;
    }
  }
  function addPacked(a, p, m) {
    a[0] += m; a[1] += ((p >> 16) & 255) * m; a[2] += ((p >> 8) & 255) * m; a[3] += (p & 255) * m;
  }
  function recount(i) {
    var tt = T.stT[i], s = 0;
    for (var k = 0; k < tt.length; k++) s += tt[k];
    T.loose[i] = s;
  }
  // 列 i の上からほぐれた土を厚さ m ぶん取り除き、色を a に足す
  function popLoose(i, m, a) {
    var tt = T.stT[i], cc = T.stC[i], got = 0;
    while (m > 1e-7 && tt.length) {
      var k = tt.length - 1, t = tt[k], q = t < m ? t : m;
      if (a) addPacked(a, cc[k], q * T.DX);
      tt[k] -= q; m -= q; got += q;
      if (tt[k] <= 1e-6) { tt.pop(); cc.pop(); }
    }
    recount(i);
    return got;
  }

  // ほぐれた土を列 i に厚さ t だけ積む (色 p)
  T.add = function (i, t, p) {
    if (t <= 0 || i < 0 || i >= T.N) return;
    var tt = T.stT[i], cc = T.stC[i], k = tt.length - 1;
    if (k >= 0 && cc[k] === p) tt[k] += t;
    else if (k >= 0 && tt[k] < 0.035) {
      // 薄い層は混ぜて 1 層にする (層が細かくなりすぎないように)
      var w = tt[k] / (tt[k] + t), c0 = G.unpack(cc[k]), c1 = G.unpack(p);
      cc[k] = G.pack(G.mix(c1, c0, w)); tt[k] += t;
    } else { tt.push(t); cc.push(p); }
    if (tt.length > 40) { // 下の 2 層を混ぜる
      var a = tt[0] + tt[1], u = G.unpack(cc[0]), v = G.unpack(cc[1]);
      cc[1] = G.pack(G.mix(u, v, tt[1] / a)); tt[1] = a; tt.shift(); cc.shift();
    }
    T.loose[i] += t;
    T.markDirty(i);
  };
  // 面積 area [m²] の土を x を中心に幅 w で広げて積む
  T.deposit = function (x, area, p, w) {
    w = w || 0.12;
    var i0 = T.colOf(x - w), i1 = T.colOf(x + w), n = i1 - i0 + 1, i, tot = 0, wts = [];
    for (i = 0; i < n; i++) { var u = (i + 0.5) / n * 2 - 1, q = 1 - u * u; wts.push(q); tot += q; }
    for (i = 0; i < n; i++) {
      var j = i0 + i;
      if (j < 0 || j >= T.N) continue;
      T.add(j, area * wts[i] / tot / T.DX, p);
    }
  };

  // 列 i の地表を深さ to まで下げる (上から削る)。取れた面積を返し、色を a に足す
  T.cut = function (i, to, a) {
    if (i < 0 || i >= T.N) return 0;
    var s = T.base[i] - T.loose[i];
    if (to <= s + 1e-5) return 0;
    var need = to - s, got = 0;
    T.cutIn = 0;
    if (T.loose[i] > 0) { var g = popLoose(i, Math.min(need, T.loose[i]), a); need -= g; got += g; }
    if (need > 1e-6 && !T.lock[i]) {
      var b0 = T.base[i], b1 = Math.min(b0 + need, T.rock[i]);
      if (b1 > b0) { insituMix(i, b0, b1, a); T.base[i] = b1; got += b1 - b0; T.cutIn = (b1 - b0) * T.DX; }
    }
    if (got > 0) T.markDirty(i);
    return got * T.DX;
  };

  // 地山の崩れ: 列 i の上面から厚さ m をほぐれた土に変える
  function collapse(i, m) {
    var b0 = T.base[i], b1 = Math.min(b0 + m, T.rock[i]);
    if (b1 <= b0 + 1e-6) return;
    acc[0] = acc[1] = acc[2] = acc[3] = 0;
    insituMix(i, b0, b1, acc);
    T.base[i] = b1;
    var p = G.pack([acc[1] / acc[0], acc[2] / acc[0], acc[3] / acc[0]]);
    T.add(i, (b1 - b0) * T.site.swell, p);
    T.moving += b1 - b0;
  }
  // ほぐれた土を i から j へ厚さ m 移す (上の層から順に、色を保ったまま)
  function move(i, j, m) {
    var tt = T.stT[i], cc = T.stC[i];
    while (m > 1e-7 && tt.length) {
      var k = tt.length - 1, q = tt[k] < m ? tt[k] : m, p = cc[k];
      tt[k] -= q; m -= q;
      if (tt[k] <= 1e-6) { tt.pop(); cc.pop(); }
      T.add(j, q, p);
      T.moving += q;
    }
    recount(i);
    T.markDirty(i);
  }

  // 1 フレームぶんの崩れ。ほぐれた土は安息角より急なら低いほうへ流れる。
  T.relax = function () {
    var N = T.N, base = T.base, loose = T.loose, mL = T.mL, mI = T.mI;
    T.moving = 0;
    for (var pass = 0; pass < 3; pass++) {
      T.flip = !T.flip;
      for (var n = 0; n < N - 1; n++) {
        var i = T.flip ? n : N - 2 - n, j = i + 1;
        var si = base[i] - loose[i], sj = base[j] - loose[j];
        // 地山: となりの地表 (ほぐれた土の支えを含む) との段差が切り立ちすぎていたら崩れる
        var e1 = sj - base[i];
        if (e1 > mI + 0.004 && !T.lock[i] && loose[i] < 0.02) collapse(i, (e1 - mI) * 0.22);
        else {
          var e2 = si - base[j];
          if (e2 > mI + 0.004 && !T.lock[j] && loose[j] < 0.02) collapse(j, (e2 - mI) * 0.22);
        }
        // 掘り跡の細いとがり (両どなりより高い地山) は崩れて底がならされる
        if (j < N - 1 && !T.lock[j] && loose[j] < 0.02) {
          var sk = base[j + 1] - loose[j + 1], si2 = base[i] - loose[i], lo = Math.min(si2, sk);
          if (lo > base[j] + 0.05 && base[j] > T.base0[j] + 0.05) collapse(j, (lo - base[j]) * 0.25);
        }
        si = base[i] - loose[i]; sj = base[j] - loose[j];
        var e = sj - si;            // >0: i のほうが高い
        if (e > mL + 0.003 && loose[i] > 1e-5) move(i, j, Math.min(loose[i], (e - mL) * 0.3));
        else if (-e > mL + 0.003 && loose[j] > 1e-5) move(j, i, Math.min(loose[j], (-e - mL) * 0.3));
      }
    }
    // 掘り跡のあいだに残った細い土の壁 (幅 ~0.7m 未満で両側がもっと深い) は、少しずつ崩れて底がなめらかになる
    var K = 7;
    for (var j = K; j < N - K; j++) {
      if (T.lock[j] || loose[j] > 0.04) continue;
      var lo = Math.min(base[j - K] - loose[j - K], base[j + K] - loose[j + K]);
      if (lo > base[j] + 0.1) collapse(j, (lo - base[j] - 0.1) * 0.06 + 0.003);
    }
    return T.moving;
  };

  // 水 (浜): 穴の底が地下水位より深くなると、ゆっくり水がしみ出してたまる
  T.updateWater = function (dt) {
    if (!T.wt) return;
    var deep = -99, i;
    for (i = 0; i < T.N; i++) { var s = T.base[i] - T.loose[i]; if (s > deep) deep = s; }
    if (deep < T.wt + 0.04) { T.wl = 99; return; }
    if (T.wl > deep) T.wl = deep;
    T.wl = Math.max(T.wt, T.wl - dt * 0.07);
  };

  // 片側 (side) の穴の中心・幅・深さ
  T.holeInfo = function (side) {
    var sw = 0, sx = 0, mx = 0, x0 = 99, x1 = -99;
    for (var i = 0; i < T.N; i++) {
      var x = T.colX(i);
      if (x * side < 2.4) continue;
      var d = T.base[i] - T.loose[i] - T.base0[i];
      if (d > 0.08) { sw += d; sx += d * x; if (d > mx) mx = d; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    }
    return sw > 0.02 ? { c: sx / sw, max: mx, x0: x0, x1: x1, area: sw * T.DX } : null;
  };
  // もとの地面より下にあいている広さ [m²] (= 穴の大きさ) と、上に盛られた広さ
  T.holeArea = function () {
    var s = 0;
    for (var i = 0; i < T.N; i++) { var d = T.base[i] - T.loose[i] - T.base0[i]; if (d > 0) s += d; }
    return s * T.DX;
  };
  T.pileArea = function () {
    var s = 0;
    for (var i = 0; i < T.N; i++) { var d = T.base0[i] - (T.base[i] - T.loose[i]); if (d > 0) s += d; }
    return s * T.DX;
  };
  T.acc = acc;
})();
