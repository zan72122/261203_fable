/* 干潮と満潮 — 地形（浜・干潟・砂州と溝・みお筋・砂のうねり模様）と潮の高さ
   高さ h はメートル。潮位 L より低い所が海。 */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, cam = TD.cam;
  var pn = U.pn, fbm = U.fbm, sstep = U.sstep, sin = Math.sin, cos = Math.cos, abs = Math.abs, sqrt = Math.sqrt;
  var TAU = U.TAU;

  /* なめらかで単調な補間（Fritsch–Carlson） */
  function monotone(xs, ys) {
    var n = xs.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m.push(d[0]);
    for (i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
    m.push(d[n - 2]);
    return function (x) {
      if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
      if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
      var k = 0; while (x > xs[k + 1]) k++;
      var hh = xs[k + 1] - xs[k], t = (x - xs[k]) / hh, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * hh * m[k] + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * hh * m[k + 1];
    };
  }

  /* 浜から沖への断面：乾いた浜 → 波打ちぎわの斜面 → ゆるい干潟 → 沖の海 */
  var profile = monotone([3, 9, 17, 40, 120, 300, 420, 900, 5000], [1.25, 0.72, 0.10, -0.25, -0.62, -1.30, -2.10, -6.0, -30]);

  var T = TD.ter = {
    L_HIGH: 0.40, L_LOW: -1.46,
    profile: profile,
    /* 潮の高さ（0=干潮 … 1=満潮）→ 潮位 */
    tideL: monotone([0, 0.12, 0.25, 0.40, 0.55, 0.70, 0.85, 1.0], [-1.46, -1.15, -0.85, -0.55, -0.30, -0.10, 0.12, 0.40])
  };

  /* ---------- みお筋（潮の通り道） ---------- */
  function xA(z) {
    return -7 - 0.10 * (z - 20) + 6 * sin(z / 16 + 0.4) * sstep(20, 50, z) + 14 * sin(z / 60 + 2.0) * sstep(30, 120, z)
      + 1.2 * sin(z / 2.6 + 2.4) * sstep(18.5, 22, z) * (1 - sstep(25, 30, z));   /* 先の方の小さな蛇行 */
  }
  function xB(z) { var k = sstep(30, 104, z); return (9 + 3 * sin(z / 9 + 1.0) - 0.06 * (z - 30)) * (1 - k) + xA(z) * k; }
  function xC(z) { return 26 + 0.14 * (z - 55) + 8 * sin(z / 31 + 1.0) + 3 * sin(z / 11 + 0.3) * sstep(55, 90, z); }
  var CH = [
    { x: xA, z0: 19, w0: 1.0, wk: 0.030, d0: 0.13, dk: 0.0011 },
    { x: xB, z0: 31, w0: 0.65, wk: 0.016, d0: 0.08, dk: 0.0012, end: 112 },
    { x: xC, z0: 52, w0: 0.9, wk: 0.024, d0: 0.10, dk: 0.0010 }
  ];
  /* 行（z）ごとの水路の値：中心 x、幅、深さ、傾きの補正 */
  var chv = new Float64Array(CH.length * 4);
  function chanRow(z) {
    for (var i = 0; i < CH.length; i++) {
      var c = CH[i], k = i * 4;
      if (z < c.z0 || (c.end && z > c.end + 14)) { chv[k + 2] = 0; continue; }
      var xc = c.x(z), sl = (c.x(z + 0.5) - c.x(z - 0.5));
      var fade = sstep(c.z0, c.z0 + 16, z);
      if (c.end) fade *= 1 - sstep(c.end, c.end + 14, z);
      /* 岸は少しでこぼこ、先は細い筋になって消える */
      chv[k] = xc + (0.25 + 0.004 * z) * pn(z * 0.21, i * 7.3 + 0.5);
      chv[k + 1] = (c.w0 + c.wk * (z - c.z0)) * (0.12 + 0.88 * sstep(c.z0, c.z0 + 9, z)) * (0.6 + 0.4 * fade) * (1 + 0.22 * pn(z * 0.37, i * 5.1 + 2.2));
      chv[k + 2] = (c.d0 + c.dk * (z - c.z0)) * fade;
      chv[k + 3] = 1 / sqrt(1 + sl * sl);
    }
    return chv;
  }
  T.chanRow = chanRow;
  T.CH = CH;
  /* 水路の深さの割合（0..1）と中心からの近さ */
  var chOut = { cut: 0, core: 0, near: 0 };
  function chanAt(x) {
    var cut = 0, core = 0, near = 0;
    for (var i = 0; i < CH.length; i++) {
      var k = i * 4, D = chv[k + 2];
      if (D <= 0) continue;
      var w = chv[k + 1], d = abs(x - chv[k]) * chv[k + 3], q = d / w;
      if (q < 3) near = Math.max(near, 1 - q / 3);
      if (q >= 1) continue;
      var s = 1 - q * q; s = s * s;
      /* 外側の曲がり（土手）は少し急 */
      if (D * s > cut) cut = D * s;
      if (s > core) core = s;
    }
    chOut.cut = cut; chOut.core = core; chOut.near = near;
    return chOut;
  }
  T.chanAt = chanAt;

  /* ---------- 砂のうねり（さざなみ模様） ---------- */
  /* 枝分かれ（Y字）をつくる転位の対。0.9m 角のます目ごとに一つまで */
  var DC = 0.9;
  function dislocPhase(x, z) {
    var ix = Math.floor(x / DC), iz = Math.floor(z / DC), ph = 0;
    for (var j = iz - 1; j <= iz + 1; j++) {
      for (var i = ix - 1; i <= ix + 1; i++) {
        var hsh = U.hash2(i * 1.37 + 0.11, j * 2.11 + 0.7);
        if (hsh > 0.62) continue;
        var cx = (i + U.hash2(i + 3.3, j)) * DC, cz = (j + U.hash2(i, j + 7.7)) * DC;
        var dx = x - cx, dz = z - cz, r2 = dx * dx + dz * dz;
        if (r2 > 0.81) continue;
        var r = sqrt(r2), w = 1 - sstep(0.42, 0.88, r);
        if (w <= 0) continue;
        var s = 0.06 + 0.10 * hsh, an = (hsh - 0.3) * 1.4;
        var ux = cos(an) * s, uz = sin(an) * s * 0.3;
        var ax = dx + ux, az = dz + uz, bx = dx - ux, bz = dz - uz;
        var th = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
        ph += w * th * (hsh < 0.31 ? 1 : -1);
      }
    }
    return ph;
  }

  /* 高さ。fx, fz は1画素の大きさ（m）：細かすぎる模様は弱める */
  var hInfo = { ch: 0, core: 0, rip: 0, near: 0 };
  T.info = hInfo;
  function height(x, z, fx, fz) {
    var h = profile(z);
    var flat = sstep(15, 20, z);
    /* 大きなうねり */
    h += 0.045 * fbm(x / 11 + 3.7, z / 8.5 + 1.1, 3) * sstep(15, 25, z);
    /* 砂州と溝（岸と平行） */
    var bz = sstep(24, 44, z) * (1 - sstep(230, 300, z));
    var bar = 0;
    if (bz > 0) {
      var zw = z + 9 * pn(x / 60, 3.3) + 4 * pn(x / 21, 7.7);
      var ph = TAU * 10 * Math.log(30 + 0.1 * zw);
      var amp = 0.088 * bz * (0.5 + 0.5 * U.sat(0.6 + pn(x / 46 + 3, z / 95)));
      bar = amp * (sin(ph) + 0.22 * sin(2 * ph + 0.6));
    }
    /* みお筋 */
    var c = chanAt(x);
    h += bar * (1 - c.core);
    h -= c.cut;
    hInfo.ch = c.cut; hInfo.core = c.core; hInfo.near = c.near;
    /* 中くらいのでこぼこ */
    var fm = fx > fz ? fx : fz;
    if (fm < 0.6) h += 0.012 * pn(x / 1.5 + 9.1, z / 1.25 + 2.3) * (1 - sstep(0.25, 0.6, fm)) * flat;
    /* 浜：歩きまわられた砂のでこぼこと、乾いた所の風紋 */
    var bzn = 1 - sstep(15, 19, z);
    if (bzn > 0 && fm < 0.04) {
      var bnd = 1 - sstep(0.008, 0.035, fm);
      h += bzn * bnd * (0.006 * pn(x * 5.5 + 3.1, z * 5.2) + 0.0035 * pn(x * 13 + 1.7, z * 12 + 5.3));
      var dry = 1 - sstep(10.5, 12.8, z);
      if (dry > 0) {
        var pw = TAU / 0.07 * (x * 0.62 + z * 0.78 + 0.09 * pn(x * 0.9, z * 0.9));
        h += dry * bnd * 0.0016 * Math.sin(pw + 0.4 * Math.sin(pw)) * U.sat(pn(x * 0.45 + 9, z * 0.5) + 0.35);
      }
    }
    /* 砂のさざなみ（干潟） */
    var rip = 0;
    if (flat > 0 && (fz < 0.3 || fx < 0.14)) {
      var patch = 0.45 + 0.55 * sstep(-0.35, 0.25, pn(x / 7 + 1.3, z / 6 + 2.2));
      var calm = 1 - 0.85 * c.core;
      var A = flat * patch * calm;
      /* 水路の近くでは流れに直角（沖向き）のすじが混じる */
      var wv = U.sat(c.near * 1.4 + 0.5 * pn(x / 13 + 5, z / 11 - 3) - 0.25);
      /* 1) 岸と平行なさざなみ（波長 9cm、Y字の枝分かれ） */
      var b1 = 1 - sstep(0.016, 0.036, fz);
      if (b1 > 0 && wv < 0.98) {
        var w1 = 0.19 * fbm(x / 2.3, z / 2.1, 2);
        var p1 = TAU / 0.092 * (z + 0.26 * x + w1) + dislocPhase(x, z);
        p1 += 0.5 * sin(p1);
        var c1 = 0.5 + 0.5 * cos(p1);
        rip += 0.0062 * b1 * (c1 * c1 - 0.375) * (1 - wv);
      }
      /* 2) 沖へ向かうすじ（遠くまで見える） */
      var b2 = 1 - sstep(0.02, 0.045, fx);
      if (b2 > 0 && wv > 0.02) {
        var w2 = 0.22 * fbm(x / 2.6 + 4, z / 3.1, 2);
        var p2 = TAU / 0.11 * (x + 0.18 * z + w2);
        p2 += 0.4 * sin(p2);
        var c2 = 0.5 + 0.5 * cos(p2);
        rip += 0.0055 * b2 * (c2 * c2 - 0.375) * wv;
      }
      /* 3) 大きなうねり（波長 70cm、ななめ） */
      var b3 = 1 - sstep(0.12, 0.3, Math.min(fz * 1.4, fx * 2.2));
      if (b3 > 0) {
        var p3 = TAU / 0.72 * (z * 0.82 + x * 0.57 + 0.5 * fbm(x / 4 + 2, z / 4, 2));
        rip += 0.011 * b3 * sin(p3 + 0.35 * sin(p3)) * U.sat(0.3 + pn(x / 9 - 2, z / 8 + 6));
      }
      rip *= A;
    }
    hInfo.rip = rip;
    return h + rip;
  }
  T.height = height;

  /* ---------- 足あと（人と鳥） ---------- */
  var feet = [];
  (function () {
    var r = U.rng(77);
    /* 人：左下から沖へ */
    var x = -2.6, z = 6.2, dir = 0.20;
    for (var i = 0; i < 40; i++) {
      dir += (r() - 0.5) * 0.10 + (0.05 - dir) * 0.05;
      var side = i % 2 ? 1 : -1;
      feet.push({ x: x + side * 0.11 * cos(dir), z: z - side * 0.11 * sin(dir), a: dir, k: 0, L: 0.27, W: 0.10 });
      x += sin(dir) * 0.36; z += cos(dir) * 0.70;
    }
    /* 鳥の小さな足あと（干潟のあちこち） */
    for (var s = 0; s < 5; s++) {
      var bx = -6 + r() * 14, bzz = 15 + r() * 9, ba = r() * TAU;
      for (var j = 0; j < 14; j++) {
        ba += (r() - 0.5) * 0.7;
        feet.push({ x: bx, z: bzz, a: ba, k: 1, L: 0.045, W: 0.04 });
        bx += sin(ba) * 0.07; bzz += cos(ba) * 0.07;
      }
    }
  })();
  var footGrid = {};
  feet.forEach(function (f, i) {
    var k = Math.floor(f.x / 1.0) + ':' + Math.floor(f.z / 1.0);
    (footGrid[k] = footGrid[k] || []).push(i);
  });
  /* 足あとのへこみ（m、負） */
  T.footDent = function (x, z) {
    var ix = Math.floor(x), iz = Math.floor(z), d = 0;
    for (var j = iz - 1; j <= iz + 1; j++) for (var i = ix - 1; i <= ix + 1; i++) {
      var lst = footGrid[i + ':' + j]; if (!lst) continue;
      for (var n = 0; n < lst.length; n++) {
        var f = feet[lst[n]], dx = x - f.x, dz = z - f.z;
        var ca = cos(f.a), sa = sin(f.a);
        var u = (dx * sa + dz * ca) / (f.L * 0.5), v = (dx * ca - dz * sa) / (f.W * 0.5);
        if (f.k === 0) {
          /* かかと（後ろ）と指のふくらみ */
          var vv = v / (0.82 + 0.18 * u);
          var q = u * u + vv * vv;
          if (q < 1.3) d = Math.min(d, -0.022 * sstep(1.0, 0.45, q) * (0.75 + 0.25 * u) + 0.004 * sstep(1.3, 1.0, q) * sstep(0.8, 1.0, q));
        } else {
          /* 3本の指 */
          var rr = sqrt(dx * dx + dz * dz); if (rr > f.L) continue;
          for (var t = -1; t <= 1; t++) {
            var an = f.a + t * 0.75, ex = sin(an), ez = cos(an);
            var along = dx * ex + dz * ez, perp = abs(dx * ez - dz * ex);
            if (along > 0 && along < f.L && perp < 0.005) d = Math.min(d, -0.004 * (1 - perp / 0.005));
          }
        }
      }
    }
    return d;
  };

  /* ---------- 水の計算用の格子（画面の低解像度の格子） ---------- */
  /* ws: 1 CSS px あたりの格子数 */
  T.buildGrid = function (W, H, ws) {
    var y0 = Math.floor(cam.yh) - 1;
    var bw = Math.ceil(W * ws), bh = Math.ceil((H - y0) * ws), N = bw * bh;
    var G = { ws: ws, bw: bw, bh: bh, y0: y0, N: N };
    G.h = new Float32Array(N); G.top = new Float32Array(N);
    G.x = new Float32Array(N); G.chan = new Uint8Array(N);
    G.rowZ = new Float32Array(bh); G.rowT = new Float32Array(bh); G.rowFz = new Float32Array(bh); G.rowFx = new Float32Array(bh);
    G.rowSy = new Float32Array(bh);
    var c, r, i;
    for (r = 0; r < bh; r++) {
      var sy = y0 + (r + 0.5) / ws, z = cam.rowZ(sy), t = cam.rowT(sy);
      G.rowSy[r] = sy; G.rowZ[r] = z; G.rowT[r] = t;
      G.rowFz[r] = Math.abs(cam.rowZ(sy + 0.5 / ws) - cam.rowZ(sy - 0.5 / ws));
      G.rowFx[r] = t / cam.f / ws;
    }
    for (r = 0; r < bh; r++) {
      var zz = G.rowZ[r], tt = G.rowT[r], fz = G.rowFz[r], fx = G.rowFx[r];
      chanRow(zz);
      for (c = 0; c < bw; c++) {
        i = r * bw + c;
        var a = ((c + 0.5) / ws - cam.cx) / cam.f, xx = tt * a;
        G.x[i] = xx;
        var hh = zz > 6000 ? -40 : height(xx, zz, fx, fz);
        G.h[i] = hh;
        G.chan[i] = Math.min(255, hInfo.core * 255);
      }
    }
    flood(G);
    return G;
  };

  /* たまり水の高さ（priority flood）。沖（上の行）と左右の端から水が抜ける */
  function flood(G) {
    var bw = G.bw, bh = G.bh, N = G.N, h = G.h, F = G.top;
    var done = new Uint8Array(N), hk = new Float32Array(N + 1), hv = new Int32Array(N + 1), n = 0;
    function push(k, v) {
      var i = ++n; hk[i] = k; hv[i] = v;
      while (i > 1) { var p = i >> 1; if (hk[p] <= hk[i]) break; var tk = hk[p]; hk[p] = hk[i]; hk[i] = tk; var tv = hv[p]; hv[p] = hv[i]; hv[i] = tv; i = p; }
    }
    function pop() {
      var v = hv[1]; hk[1] = hk[n]; hv[1] = hv[n]; n--;
      var i = 1;
      for (;;) {
        var l = i * 2, r = l + 1, m = i;
        if (l <= n && hk[l] < hk[m]) m = l;
        if (r <= n && hk[r] < hk[m]) m = r;
        if (m === i) break;
        var tk = hk[m]; hk[m] = hk[i]; hk[i] = tk; var tv = hv[m]; hv[m] = hv[i]; hv[i] = tv; i = m;
      }
      return v;
    }
    var c, r, i;
    for (c = 0; c < bw; c++) { i = c; F[i] = h[i]; done[i] = 1; push(F[i], i); }
    for (r = 1; r < bh - 1; r++) {
      i = r * bw; F[i] = h[i]; done[i] = 1; push(F[i], i);
      i = r * bw + bw - 1; F[i] = h[i]; done[i] = 1; push(F[i], i);
    }
    while (n > 0) {
      var top = hk[1], k = pop();
      var kr = (k / bw) | 0, kc = k - kr * bw;
      var nb0 = kc > 0 ? k - 1 : -1, nb1 = kc < bw - 1 ? k + 1 : -1, nb2 = kr > 0 ? k - bw : -1, nb3 = kr < bh - 1 ? k + bw : -1;
      for (var q = 0; q < 4; q++) {
        var j = q === 0 ? nb0 : q === 1 ? nb1 : q === 2 ? nb2 : nb3;
        if (j < 0 || done[j]) continue;
        done[j] = 1;
        F[j] = h[j] > top ? h[j] : top;
        push(F[j], j);
      }
    }
    /* ごく浅いものは水たまりにしない。水路には流れる水を少し残す。
       pool: 水たまりの水面の高さ（水たまりでなければ -99） */
    var pool = G.pool = new Float32Array(N), S = G.tops = new Float32Array(N);
    for (i = 0; i < N; i++) {
      if (F[i] - h[i] < 0.004) F[i] = h[i];
      S[i] = F[i];   /* 海から見た面：水路を流れる水は、海が来たら海の一部になる */
      var cc = G.chan[i] / 255;
      if (cc > 0.05) { var fl = h[i] + cc * 0.075; if (fl > F[i]) F[i] = fl; }
      pool[i] = F[i] > h[i] + 0.0005 ? F[i] : -99;
    }
    var pdep = G.pdep = new Float32Array(N);
    for (i = 0; i < N; i++) pdep[i] = F[i] - h[i];
  }
})(window);
