'use strict';
/* 噴水の配置（3 つの模様）。どれも 64 本 + 中央の大噴水。
   正面（地上）からはつぶれた列にしか見えないが、上空から見ると はな / なみ / まる の形になっている。
   形の「ふち」にそってとなりのノズルへ水のアーチをかけると、上空から線になって見える。
   池のさわった所で模様が決まる: 左 = なみ、まんなか = はな、右 = まる。 */
(function () {
  var TAU = FS.TAU, NJ = 64;
  FS.NJ = NJ;

  function J(x, z) {
    return { x: x, z: z, seq: 0, out: 0, side: 0, cross: 1, ctx: 0, ctz: 0, ch: 8, otx: 0, otz: 0, grp: 0, idx: 0, trace: 0, front: -1, u: 0, a: 0, r: 0, k: 0 };
  }
  function dir(D, dx, dz, s, key) {      // 水平の向き (dx,dz) に、傾き sin(α)=s
    var l = Math.sqrt(dx * dx + dz * dz) || 1;
    D[key + 'x'] = dx / l * s; D[key + 'z'] = dz / l * s;
  }
  // 鎖（ふちの順）にそって、となり（step 先）へ向かう向き
  function chain(list, closed, s, key, back, step) {
    step = step || 1;
    for (var i = 0; i < list.length; i++) {
      var a = list[i], j = i + step, b = list[j];
      if (!b && closed) b = list[j % list.length];
      if (!b) b = list[list.length - 1];
      if (b !== a) dir(a, b.x - a.x, b.z - a.z, s, key);
      else { var p = list[i - 1]; dir(a, a.x - p.x, a.z - p.z, s, key); }
      if (back) { a[key + 'x'] *= -1; a[key + 'z'] *= -1; }
    }
  }

  // ---- はな: 8 枚の花びら。花びら 1 枚 = 根元 1 + 左のふち 3 + 先 1 + 右のふち 3 ----
  function flower() {
    var js = [], r0 = 6.5, r1 = 26.5;
    var SS = [0.2, 0.5, 0.8];
    for (var k = 0; k < 8; k++) {
      var ph = -Math.PI / 2 + k * Math.PI / 4, dx = Math.cos(ph), dz = Math.sin(ph), qx = -dz, qz = dx;
      var base = J(dx * r0, dz * r0), tip = J(dx * r1, dz * r1), left = [], right = [];
      base.grp = 0; tip.grp = 2;
      for (var q = 0; q < 3; q++) {
        var s = SS[q], rr = r0 + (r1 - r0) * s, w = 4.4 * Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * s)), 0.7);
        var Lj = J(dx * rr - qx * w, dz * rr - qz * w), Rj = J(dx * rr + qx * w, dz * rr + qz * w);
        Lj.grp = Rj.grp = 1; Lj.s = Rj.s = s;
        left.push(Lj); right.push(Rj);
      }
      var ring = [base].concat(left, [tip], right.slice().reverse());   // ふちを一周する順
      chain(ring, true, 0.42, 'ot');                                     // 転機: 小さなアーチでふちをなぞる
      // 頂点: ふちは先へ向かってアーチをつなぎ、根元は花びらの筋、先はまっすぐ高く
      chain(left.concat([tip]), false, 0.3, 'ct');
      chain(right.concat([tip]), false, 0.3, 'ct');
      dir(base, dx, dz, 0.36, 'ct'); base.ch = 12;
      dir(tip, dx, dz, 0.06, 'ct'); tip.ch = 11.5;
      for (q = 0; q < 3; q++) {
        var h = 7.2 + 1.6 * (1 - Math.abs(SS[q] - 0.5) * 2);
        left[q].ch = right[q].ch = h;
        left[q].seq = right[q].seq = 0.22 + SS[q] * 0.55 + k * 0.012;
        left[q].out = right[q].out = 0.62 - SS[q] * 0.6;
      }
      base.seq = 0.06 + k * 0.012; base.out = 0.9;
      tip.seq = 0.88 + k * 0.012; tip.out = 0;
      for (var i = 0; i < ring.length; i++) { ring[i].k = k; ring[i].trace = (k * 8 + i) / NJ; js.push(ring[i]); }
    }
    var PH = [330, 20, 52, 120, 175, 210, 260, 295];      // 花びらごとの色（にじ）
    return {
      js: js, hue: 330,
      base: function (D) { return D.grp === 0 ? FS.GOLD : FS.hueIdx(PH[D.k]); },
      mid: function (D) { return D.grp === 0 ? FS.GOLD : FS.hueIdx(D.grp === 2 ? 345 : 322); },
      climax: function (D, ts) {
        if (D.grp === 0) return FS.GOLD;
        return FS.hueIdx(PH[D.k] + 14 * Math.sin(ts * 0.8 + D.k) + (D.grp === 2 ? 12 : 0));
      }
    };
  }

  // ---- なみ: 奥行きをずらした 4 本の波線 ----
  function wave() {
    var js = [], A = 4.3, kx = TAU / 27;
    for (var r = 0; r < 4; r++) {
      var zr = -20 + r * 13.3, row = [];
      for (var i = 0; i < 16; i++) {
        var x = -27 + i * 3.6, ph = kx * x;
        var D = J(x, zr - A * Math.cos(ph));
        D.ch = 7.4; D.grp = r; D.crest = Math.cos(ph) > 0.92 ? 1 : 0;
        D.seq = (x + 27) / 54 * 0.82 + r * 0.05;
        D.trace = (r * 16 + i) / NJ; D.row = r; D.ph = ph;
        row.push(D); js.push(D);
      }
      chain(row, false, 0.42, 'ot');
      chain(row, false, 0.33, 'ct', false, 2); // 波の線にそって水をつなぐ（2 つ先へ: 曲がりにそう）
    }
    var RH = [186, 198, 212, 228];
    return {
      js: js, hue: 200, outByR: true, yaw: 0.12,           // 波は回すと階段に見えるので、ほとんど回さない
      base: function (D) { return D.crest ? FS.WHITE : FS.hueIdx(RH[D.grp]); },
      mid: function (D) { return D.crest ? FS.WHITE : FS.hueIdx(RH[D.grp]); },
      climax: function (D, ts) {
        var w = Math.sin(D.ph - ts * 2.2 + D.grp * 0.6);
        return w > 0.84 ? FS.WHITE : FS.hueIdx(200 + 30 * w + D.grp * 8);
      },
      height: function (D, ts) { return 1 + 0.28 * Math.sin(D.ph - ts * 2.2 + D.grp * 0.6); }   // 波が流れる
    };
  }

  // ---- まる: 3 重の輪 ----
  function rings() {
    var js = [], R = [7, 16.5, 26], N = [12, 20, 32], H = [10.5, 8.6, 7.4], S = [0.3, 0.33, 0.35];
    for (var r = 0; r < 3; r++) {
      var ring = [];
      for (var i = 0; i < N[r]; i++) {
        var a = -Math.PI / 2 + i * TAU / N[r] + (r === 1 ? Math.PI / N[r] : 0);
        var D = J(R[r] * Math.cos(a), R[r] * Math.sin(a));
        D.ch = H[r]; D.grp = r;
        var ai = i / N[r];
        D.seq = 0.08 + r * 0.33 + ai * 0.16; D.out = (2 - r) * 0.38 + ai * 0.12;
        D.trace = (r === 0 ? 0 : r === 1 ? 12 : 32) / NJ + ai * N[r] / NJ;
        ring.push(D); js.push(D);
      }
      chain(ring, true, 0.42, 'ot');
      chain(ring, true, S[r], 'ct', r === 1);  // 輪にそって水をつなぐ（まん中の輪だけ逆回り）
    }
    var RH = [48, 160, 300];
    return {
      js: js, hue: 48,
      base: function (D) { return D.grp === 0 ? FS.GOLD : FS.hueIdx(RH[D.grp]); },
      mid: function (D) { return D.grp === 0 ? FS.GOLD : FS.hueIdx(RH[D.grp]); },
      climax: function (D, ts) { return D.grp === 0 && ts % 6 < 3 ? FS.GOLD : FS.hueIdx(RH[D.grp] + ts * 28 + D.grp * 20); }
    };
  }

  // 共通の値（正面の数本・左右から増える順・交差の向き・外側からの順）
  function finish(P) {
    var js = P.js, i, D, maxX = 0, maxR = 0;
    for (i = 0; i < js.length; i++) {
      D = js[i]; D.idx = i;
      D.r = Math.sqrt(D.x * D.x + D.z * D.z); D.a = Math.atan2(D.z, D.x);
      if (Math.abs(D.x) > maxX) maxX = Math.abs(D.x);
      if (D.r > maxR) maxR = D.r;
    }
    var byX = js.slice().sort(function (a, b) { return a.x - b.x; });
    for (i = 0; i < byX.length; i++) byX[i].cross = (i & 1) ? 1 : -1;
    for (i = 0; i < js.length; i++) {
      D = js[i];
      D.u = D.x / maxX;
      D.side = 1 - Math.abs(D.x) / maxX;                    // 0 = いちばん外側（最初に出る）
      if (P.outByR) D.out = 1 - D.r / maxR;                  // 外側から順に
    }
    // 正面の数本（ポンプで最初に上がる）: 手前で、左右にちらばるもの
    var sc = js.map(function (d) { return { d: d, s: Math.round((d.z + 0.12 * Math.abs(d.x)) * 10) / 10 }; });
    sc.sort(function (a, b) { return a.s - b.s; });
    var cut = sc[4].s, n = 0;
    for (i = 0; i < sc.length && sc[i].s <= cut; i++) sc[i].d.front = n++;
    P.nFront = n;
    P.maxR = maxR;
    return P;
  }

  FS.patterns = [finish(flower()), finish(wave()), finish(rings())];
  FS.PAT_FLOWER = 0; FS.PAT_WAVE = 1; FS.PAT_RINGS = 2;
})();
