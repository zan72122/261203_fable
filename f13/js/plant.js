// オジギソウの植物モデル
//  茎 (枝) → 葉柄 (付け根に主葉枕) → 4 枚の羽片 (付け根に副葉枕) → 小葉の対 (付け根に小葉枕)
//  触った所から合図が植物の中を一定の速さで伝わり、届いた葉枕から順に動く。
(function () {
  'use strict';
  var OJ = window.OJ, D = OJ.DEG, Sc = OJ.Scene;

  // ---------------- 動く部品 (葉枕) ----------------
  // v: 閉じ具合 0 (開) .. 1 (閉)
  function Act() { this.v = 0; this.a = 0; this.from = 0; this.t0 = 0; this.ph = 0; this.tHold = 0; this.cd = 0.3; this.od = 10; }
  Act.prototype.trigger = function (amp, now, cd, hold, delay, od) {
    var start = now + (delay || 0);
    if ((this.ph === 1 || this.ph === 2) && amp <= this.a + 0.03) {
      this.tHold = Math.max(this.tHold, start + cd + hold);
      return false;
    }
    this.from = this.v;
    this.a = Math.max(amp, this.v);
    this.t0 = start; this.cd = cd; this.od = od; this.ph = 1;
    this.tHold = start + cd + hold;
    return true;
  };
  Act.prototype.update = function (now) {
    var k;
    if (this.ph === 1) {
      k = (now - this.t0) / this.cd;
      if (k < 0) { this.v = this.from; return; }
      if (k >= 1) { this.v = this.a; this.ph = 2; }
      else { var e = 1 - (1 - k) * (1 - k); this.v = this.from + (this.a - this.from) * e; }
    }
    if (this.ph === 2 && now >= this.tHold) { this.ph = 3; this.from = this.v; this.t0 = now; }
    if (this.ph === 3) {
      k = (now - this.t0) / this.od;
      if (k >= 1) { this.v = 0; this.ph = 0; }
      else this.v = this.from * (1 - OJ.easeInOut(k));
    }
  };
  OJ.Act = Act;

  // ---------------- 形を作る ----------------
  var P = OJ.Plant = {
    branches: [], leaves: [], pinnae: [], pairs: [], markers: [], flowers: [], targets: [], stimuli: [],
    SPEED: 13,        // 合図の速さ (cm/秒, ゲーム内時間)
    TAP_R: 34,        // ちょんと触ったときに合図が届く道のり (cm)
    EDGE: 7,          // 届く範囲のはしで反応が弱まる幅 (cm)
    onLeafDrop: null, onPinnaClose: null,
    wind: 0
  };

  function bez(a, b, c, t) {
    var u = 1 - t;
    return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]];
  }

  function makeBranch(p0, p1, p2, r0, r1, col0, col1) {
    var N = 120, raw = [], acc = [0], i;
    for (i = 0; i <= N; i++) raw.push(bez(p0, p1, p2, i / N));
    for (i = 1; i <= N; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2]));
    var len = acc[N], step = 0.5, n = Math.max(2, Math.ceil(len / step) + 1);
    var br = { len: len, n: n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), s: new Float32Array(n), rad: new Float32Array(n),
      sx: new Float32Array(n), sy: new Float32Array(n), sz: new Float32Array(n), col0: col0, col1: col1, prickles: [] };
    var j = 0;
    for (i = 0; i < n; i++) {
      var s = Math.min(len, i * len / (n - 1));
      while (j < N - 1 && acc[j + 1] < s) j++;
      var t = (s - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
      br.x[i] = OJ.lerp(raw[j][0], raw[j + 1][0], t);
      br.y[i] = OJ.lerp(raw[j][1], raw[j + 1][1], t);
      br.z[i] = OJ.lerp(raw[j][2], raw[j + 1][2], t);
      br.s[i] = s;
      br.rad[i] = OJ.lerp(r0, r1, Math.pow(s / len, 0.8));
    }
    return br;
  }

  function branchAt(br, s) {
    var f = OJ.clamp(s / br.len, 0, 1) * (br.n - 1), i = Math.min(br.n - 2, Math.floor(f)), t = f - i;
    var p = [OJ.lerp(br.x[i], br.x[i + 1], t), OJ.lerp(br.y[i], br.y[i + 1], t), OJ.lerp(br.z[i], br.z[i + 1], t)];
    var d = [br.x[i + 1] - br.x[i], br.y[i + 1] - br.y[i], br.z[i + 1] - br.z[i]], l = Math.hypot(d[0], d[1], d[2]) || 1;
    return { p: p, t: [d[0] / l, d[1] / l, d[2] / l], r: OJ.lerp(br.rad[i], br.rad[i + 1], t) };
  }
  P.branchAt = branchAt;

  // 葉を 1 枚つける
  function addLeaf(bi, s, azDeg, scale, rnd, opts) {
    var br = P.branches[bi], at = branchAt(br, s);
    opts = opts || {};
    var leaf = {
      id: P.leaves.length, b: bi, s: s,
      base: [at.p[0], at.p[1] + at.r * 0.6, at.p[2]],
      az: azDeg * D, scale: scale,
      elO: (opts.el !== undefined ? opts.el : 30 + rnd() * 8) * D,
      elC: (-46 - rnd() * 10) * D,
      plen: (4.3 + rnd() * 0.9) * scale,
      pins: [], drop: new Act(), el: 0, elV: 0,
      phase: rnd() * 6.28, flex: 0.7 + rnd() * 0.6,
      ao: opts.ao !== undefined ? opts.ao : 1,
      sag: 0, hop: 0,
      depth: 0, tip: [0, 0, 0], tipS: [0, 0, 0], baseS: [0, 0, 0],
      note: 0, ptMark: []
    };
    leaf.el = leaf.elO;
    var defs = opts.two ? [[-16, 1.0], [16, 1.0]] : [[-41, 0.82], [-13, 1.0], [13, 1.0], [41, 0.84]];
    for (var i = 0; i < defs.length; i++) {
      var len = (7.4 + rnd() * 0.6) * defs[i][1] * scale;
      var pin = {
        id: P.pinnae.length, leaf: leaf, i: i,
        gam: (defs[i][0] + (rnd() - 0.5) * 6) * D,
        len: len, conv: new Act(), p0: P.pairs.length, n: 0,
        elOpen: (-3 + rnd() * 5) * D, maxFold: 0, cache: null, cacheKey: -1, cacheK: 0,
        r: [1, 0, 0], s: [0, 0, 1], nrm: [0, 1, 0], T: [0, 0, 0], arch: 0.010,
        depth: 0, tipW: [0, 0, 0], midS: [0, 0, 0], open: 1, glowT: -99, glowA: 0
      };
      var n = Math.max(6, Math.round((len - 0.5) / 0.40));
      pin.n = n;
      var leafletLen = 1.18 * scale * (0.92 + rnd() * 0.12);
      var pinJit = (rnd() - 0.5) * 0.10;
      for (var k = 0; k < n; k++) {
        var t = n === 1 ? 0.5 : k / (n - 1);
        var size = 0.60 + 0.40 * Math.sin(Math.PI * (0.13 + 0.80 * t));
        P.pairs.push({
          id: P.pairs.length, pin: pin, leaf: leaf, k: k,
          x: 0.35 + t * (len - 0.55),
          len: leafletLen * size, wid: leafletLen * size * 0.27,
          fold: new Act(), glowT: -99, glowA: 0,
          wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, sz: 1,
          var: rnd() < 0.5 ? 0 : 1, ph: rnd() * 6.28,
          jit: (rnd() - 0.5) * 0.12 - (k < 2 ? 0.08 : 0) + pinJit
        });
      }
      leaf.pins.push(pin);
      P.pinnae.push(pin);
    }
    // 葉柄の上の合図の目印 (光る点)
    for (var m = 0.4; m < leaf.plen; m += 0.55) {
      var mk = { kind: 'pet', leaf: leaf, l: m, glowT: -99, glowA: 0, wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, sz: 1 };
      leaf.ptMark.push(mk);
      P.markers.push(mk);
    }
    P.leaves.push(leaf);
    return leaf;
  }

  P.build = function () {
    var rnd = OJ.rng(20221028);
    P.branches = []; P.leaves = []; P.pinnae = []; P.pairs = []; P.markers = []; P.flowers = []; P.stimuli = [];
    var J = [0.2, 6.0, 4.0];
    // 0: 地面から分かれ目までの太い茎 (s は分かれ目から下へ測る)
    P.branches.push(makeBranch(J, [0.3, 2.8, 5.6], [0.6, 0, 7.5], 0.36, 0.42, [112, 68, 52], [100, 60, 48]));
    // 1: 左, 2: 奥, 3: 右, 4: 手前右, 5: 手前左
    P.branches.push(makeBranch(J, [-8, 12.5, 5], [-21, 12, -3], 0.30, 0.12, [116, 70, 54], [98, 124, 60]));
    P.branches.push(makeBranch(J, [-1, 15.5, -2], [1.5, 16.5, -19], 0.30, 0.12, [116, 70, 54], [98, 124, 60]));
    P.branches.push(makeBranch(J, [8.5, 12, 5], [21, 11, -4], 0.30, 0.12, [116, 70, 54], [98, 124, 60]));
    P.branches.push(makeBranch(J, [5, 9, 8], [11, 9.5, 12], 0.22, 0.12, [116, 70, 54], [100, 122, 60]));
    P.branches.push(makeBranch(J, [-4.5, 8.5, 8], [-10.5, 9, 12.5], 0.22, 0.12, [116, 70, 54], [100, 122, 60]));

    function along(bi, fr) { return P.branches[bi].len * fr; }
    // 枝ごとの葉 [枝, 位置(割合), 方位(度: 0=右, 90=手前, -90=奥), 大きさ, オプション]
    var L = [
      [1, 0.27, 105, 1.05], [1, 0.52, -112, 1.05], [1, 0.76, 135, 1.0], [1, 1.0, -165, 0.68, { two: true }],
      [2, 0.25, -172, 1.05], [2, 0.50, -8, 1.05], [2, 0.74, -165, 1.0], [2, 1.0, -85, 0.68, { two: true }],
      [3, 0.27, -75, 1.05], [3, 0.52, 72, 1.05], [3, 0.76, -48, 1.0], [3, 1.0, 12, 0.68, { two: true }],
      [4, 0.95, 38, 1.0],
      [5, 0.95, 140, 1.0]
    ];
    for (var i = 0; i < L.length; i++) {
      var d = L[i];
      var lf = addLeaf(d[0], along(d[0], d[1]) - (d[1] >= 1 ? 0.3 : 0), d[2] + (rnd() - 0.5) * 10, d[3] * 1.2, rnd, d[4]);
      lf.ao = 0.84 + 0.16 * OJ.clamp((lf.base[1] - 7) / 9, 0, 1);
    }
    // 音の高さ: 高い位置の葉ほど高い音 (5 音音階)
    var order = P.leaves.slice().sort(function (a, b) { return a.base[1] - b.base[1]; });
    for (var o = 0; o < order.length; o++) order[o].note = Math.round(o * 9 / (order.length - 1));

    // 茎のとげ (下向きに曲がった小さなとげ)
    for (var b = 0; b < P.branches.length; b++) {
      var br = P.branches[b];
      var cnt = 0;
      for (var s = 1.2; s < br.len - 1.5; s += 1.5 + rnd() * 0.8) {
        var at = branchAt(br, s), a = cnt * 2.4 + rnd();
        cnt++;
        // 茎の向きに直交する 2 本の軸
        var t = at.t, ref = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        var e1 = norm(cross(t, ref)), e2 = cross(t, e1);
        var dir = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)];
        br.prickles.push({ s: s, p: at.p, dir: dir, t: t, r: at.r, len: 0.28 + rnd() * 0.12 });
      }
    }
    // 茎の上の合図の目印
    for (var b2 = 0; b2 < P.branches.length; b2++) {
      var br2 = P.branches[b2];
      for (var s2 = 0.3; s2 < br2.len; s2 += 0.7) {
        var at2 = branchAt(br2, s2);
        P.markers.push({ kind: 'stem', b: b2, s: s2, wx: at2.p[0], wy: at2.p[1], wz: at2.p[2], glowT: -99, glowA: 0, sx: 0, sy: 0, sz: 1 });
      }
    }
    // 花のつく場所 (葉のわきから花柄がのびる)
    var fl = [1, 5, 9, 6, 10, 2, 0];
    for (var f = 0; f < fl.length; f++) {
      var lf2 = P.leaves[fl[f]], at3 = branchAt(P.branches[lf2.b], lf2.s);
      var hd = [Math.cos(lf2.az + 0.5), 0, Math.sin(lf2.az + 0.5)];
      var dir2 = norm([hd[0] * 0.55 + at3.t[0] * 0.25, 1.0, hd[2] * 0.55 + at3.t[2] * 0.25]);
      P.flowers.push({ leaf: lf2, base: at3.p, dir: dir2, len: 4.2 + rnd() * 0.8, state: 0, t: 0, head: [0, 0, 0], hs: [0, 0, 0], ph: rnd() * 6, glowT: -99 });
    }
    buildTargets();
  };

  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  // ---------------- 合図の道のり ----------------
  // 位置の書き方: { b: 枝, s: 枝の上の位置, leaf: 葉 (-1 = 茎), pin: 羽片 (-1 = 葉柄), l: 茎から葉に入ってからの道のり }
  function stemDist(b1, s1, b2, s2) { return b1 === b2 ? Math.abs(s1 - s2) : s1 + s2; }
  function dist(A, B) {
    if (A.leaf >= 0 && A.leaf === B.leaf) {
      if (A.pin >= 0 && A.pin === B.pin) return Math.abs(A.l - B.l);
      var pl = P.leaves[A.leaf].plen;
      if (A.pin >= 0 && B.pin >= 0) return (A.l - pl) + (B.l - pl);
      return Math.abs(A.l - B.l);
    }
    return A.l + stemDist(A.b, A.s, B.b, B.s) + B.l;
  }
  P.dist = dist;

  function buildTargets() {
    var T = P.targets = [];
    var i;
    for (i = 0; i < P.pairs.length; i++) {
      var pr = P.pairs[i], lf = pr.leaf;
      T.push({ kind: 0, ref: pr, b: lf.b, s: lf.s, leaf: lf.id, pin: pr.pin.i, l: lf.plen + pr.x });
    }
    for (i = 0; i < P.pinnae.length; i++) {
      var pn = P.pinnae[i];
      T.push({ kind: 1, ref: pn, b: pn.leaf.b, s: pn.leaf.s, leaf: pn.leaf.id, pin: pn.i, l: pn.leaf.plen });
    }
    for (i = 0; i < P.leaves.length; i++) {
      var l2 = P.leaves[i];
      T.push({ kind: 2, ref: l2, b: l2.b, s: l2.s, leaf: l2.id, pin: -1, l: 0.15 });
    }
    for (i = 0; i < P.markers.length; i++) {
      var m = P.markers[i];
      if (m.kind === 'pet') T.push({ kind: 3, ref: m, b: m.leaf.b, s: m.leaf.s, leaf: m.leaf.id, pin: -1, l: m.l });
      else T.push({ kind: 3, ref: m, b: m.b, s: m.s, leaf: -1, pin: -1, l: 0 });
    }
    for (i = 0; i < P.flowers.length; i++) {
      var fw = P.flowers[i];
      T.push({ kind: 4, ref: fw, b: fw.leaf.b, s: fw.leaf.s, leaf: -1, pin: -1, l: 0.5 });
    }
  }

  // 触った: 合図を出す
  P.stimulate = function (src, now, holding) {
    var T = P.targets, n = T.length;
    var st = { src: src, t0: now, R: P.TAP_R, holding: !!holding, holdStart: now, d: new Float32Array(n), got: new Float32Array(n), done: false, maxD: 0 };
    for (var i = 0; i < n; i++) { st.d[i] = dist(src, T[i]); }
    P.stimuli.push(st);
    return st;
  };
  P.release = function (st, now) {
    if (st && st.holding) { st.holding = false; }
  };

  function triggerTarget(tg, a, now) {
    var r = tg.ref, hold;
    switch (tg.kind) {
      case 0:
        hold = 4.0 + r.k * 0.03 + (r.ph % 1) * 0.6;
        r.fold.trigger(a, now, 0.30, hold, 0.04, 8.5 + (r.ph % 1.3));
        r.glowT = now; r.glowA = Math.max(a, r.glowA * 0.5);
        break;
      case 1:
        if (r.conv.trigger(a, now, 0.55, 4.3, 0.06, 8.5) && P.onPinnaClose) P.onPinnaClose(r, a);
        r.glowT = now; r.glowA = a;
        break;
      case 2:
        if (r.drop.trigger(a, now, 0.10, 3.4, 0.08, 8.0) && P.onLeafDrop) P.onLeafDrop(r, a, now);
        break;
      case 3:
        r.glowT = now; r.glowA = a;
        break;
      case 4:
        r.glowT = now;
        break;
    }
  }

  function updateStimuli(now) {
    var T = P.targets, n = T.length, E = P.EDGE;
    for (var si = P.stimuli.length - 1; si >= 0; si--) {
      var st = P.stimuli[si];
      if (st.holding) {
        var h = now - st.holdStart;
        if (h > 0.3) st.R = Math.max(st.R, P.TAP_R + (h - 0.3) * 48);
        if (st.R > 400) st.R = 400;
      }
      var front = P.SPEED * (now - st.t0);
      var any = false;
      for (var i = 0; i < n; i++) {
        var d = st.d[i];
        if (d > front) { if (d < st.R) any = true; continue; }
        if (d >= st.R) continue;
        var a = OJ.smooth((st.R - d) / E);
        if (a > st.got[i] + 0.04) { st.got[i] = a; triggerTarget(T[i], a, now); }
      }
      if (!any && !st.holding && front > st.R) P.stimuli.splice(si, 1);
    }
  }

  // ---------------- 毎フレームの更新 ----------------
  var tmp = [0, 0, 0];
  P.update = function (now, dt) {
    updateStimuli(now);
    var i, k;
    // 風 (ごく弱いそよ風: 葉は閉じない程度)
    var w = 0.55 * Math.sin(now * 0.63) + 0.30 * Math.sin(now * 1.71 + 1.3) + 0.15 * Math.sin(now * 3.1 + 0.4);
    P.wind = w;
    for (i = 0; i < P.pairs.length; i++) P.pairs[i].fold.update(now);
    for (i = 0; i < P.pinnae.length; i++) P.pinnae[i].conv.update(now);
    var sub = Math.max(1, Math.ceil(dt / 0.008)), h = dt / sub;
    for (i = 0; i < P.leaves.length; i++) {
      var lf = P.leaves[i];
      lf.drop.update(now);
      // 乗っている虫の重みで少したわむ
      lf.sag += ((lf.hop > 0 ? 1 : 0) - lf.sag) * Math.min(1, dt * 4);
      var target = OJ.lerp(lf.elO, lf.elC, lf.drop.v) + (w * 1.3 * lf.flex + Math.sin(now * 1.3 + lf.phase) * 0.5) * D - lf.sag * 4 * D;
      // 主葉枕: ばねとして動かす (閉じる時はすばやく少し揺れて止まる)
      var K = 60, Cd = 8.5;
      for (k = 0; k < sub; k++) {
        lf.elV += (K * (target - lf.el) - Cd * lf.elV) * h;
        lf.el += lf.elV * h;
      }
    }
    for (i = 0; i < P.flowers.length; i++) {
      var fw = P.flowers[i];
      if (fw.state === 1) { fw.t += dt; if (fw.t > 2.6) { fw.state = 2; } }
    }
    computeGeometry(now);
  };

  // 全体がどれくらい開いているか (0..1)
  P.openness = function () {
    var s = 0;
    for (var i = 0; i < P.leaves.length; i++) s += P.leaves[i].drop.v;
    var s2 = 0;
    for (var j = 0; j < P.pinnae.length; j++) s2 += P.pinnae[j].conv.v;
    return 1 - 0.5 * (s / P.leaves.length + s2 / P.pinnae.length);
  };
  P.leafOpen = function (lf) {
    if (lf.drop.v > 0.04 || lf.drop.ph !== 0) return false;
    for (var i = 0; i < lf.pins.length; i++) if (lf.pins[i].conv.v > 0.04 || lf.pins[i].conv.ph !== 0) return false;
    return true;
  };
  // その小葉のまわりが動き出したか (虫がびっくりする)
  P.disturbed = function (pr) {
    var pn = pr.pin, n = P.pairs, lo = Math.max(pn.p0, pr.id - 2), hi = Math.min(pn.p0 + pn.n - 1, pr.id + 2), m = 0;
    for (var i = lo; i <= hi; i++) m = Math.max(m, n[i].fold.v);
    return Math.max(m, pn.conv.v * 1.2, pr.leaf.drop.v * 1.5);
  };

  // ---------------- 形の計算 (3D → 画面) ----------------
  function computeGeometry(now) {
    var i, j, k;
    var proj = Sc.proj;
    for (i = 0; i < P.leaves.length; i++) {
      var lf = P.leaves[i];
      var az = lf.az + Math.sin(now * 0.9 + lf.phase) * 0.012 * lf.flex + P.wind * 0.01;
      var ce = Math.cos(lf.el), se = Math.sin(lf.el);
      var dx = ce * Math.cos(az), dy = se, dz = ce * Math.sin(az);
      var B = lf.base;
      var tx = B[0] + dx * lf.plen, ty = B[1] + dy * lf.plen, tz = B[2] + dz * lf.plen;
      lf.tip[0] = tx; lf.tip[1] = ty; lf.tip[2] = tz;
      lf.dir = [dx, dy, dz];
      proj(B[0], B[1], B[2], lf.baseS);
      proj(tx, ty, tz, lf.tipS);
      // 葉柄の目印
      for (k = 0; k < lf.ptMark.length; k++) {
        var mk = lf.ptMark[k];
        mk.wx = B[0] + dx * mk.l; mk.wy = B[1] + dy * mk.l; mk.wz = B[2] + dz * mk.l;
        proj(mk.wx, mk.wy, mk.wz, tmp); mk.sx = tmp[0]; mk.sy = tmp[1]; mk.sz = tmp[2];
      }
      var depthSum = 0;
      for (j = 0; j < lf.pins.length; j++) {
        var pn = lf.pins[j], c = pn.conv.v;
        var paz = az + pn.gam * (1 - 0.86 * c) + Math.sin(now * 2.1 + lf.phase + j) * 0.012;
        var pel = lf.el + OJ.lerp(pn.elOpen - lf.elO, -9 * D, c);
        var cp = Math.cos(pel);
        var rx = cp * Math.cos(paz), ry = Math.sin(pel), rz = cp * Math.sin(paz);
        var sl = Math.hypot(rz, rx) || 1;
        var sx = -rz / sl, sy = 0, sz = rx / sl;
        // n = s × r
        var nx = sy * rz - sz * ry, ny = sz * rx - sx * rz, nz = sx * ry - sy * rx;
        pn.r[0] = rx; pn.r[1] = ry; pn.r[2] = rz;
        pn.s[0] = sx; pn.s[1] = sy; pn.s[2] = sz;
        pn.nrm[0] = nx; pn.nrm[1] = ny; pn.nrm[2] = nz;
        pn.T[0] = tx; pn.T[1] = ty; pn.T[2] = tz;
        var p0 = pn.p0, n = pn.n, open = 0, mf = 0;
        for (k = 0; k < n; k++) {
          var pr = P.pairs[p0 + k], x = pr.x;
          pr.wx = tx + rx * x; pr.wy = ty + ry * x; pr.wz = tz + rz * x;
          proj(pr.wx, pr.wy, pr.wz, tmp);
          pr.sx = tmp[0]; pr.sy = tmp[1]; pr.sz = tmp[2];
          open += 1 - pr.fold.v;
          if (pr.fold.v > mf) mf = pr.fold.v;
        }
        pn.open = open / n;
        pn.maxFold = mf;
        var mid = P.pairs[p0 + (n >> 1)], last = P.pairs[p0 + n - 1];
        pn.depth = mid.sz;
        pn.midS[0] = mid.sx; pn.midS[1] = mid.sy;
        pn.tipW[0] = last.wx; pn.tipW[1] = last.wy; pn.tipW[2] = last.wz;
        depthSum += mid.sz;
      }
      lf.depth = (lf.baseS[2] + 3 * depthSum / lf.pins.length) / 4;
    }
    for (i = 0; i < P.flowers.length; i++) {
      var fw = P.flowers[i], bs = fw.base;
      var sway = Math.sin(now * 1.1 + fw.ph) * 0.05;
      fw.head[0] = bs[0] + (fw.dir[0] + sway) * fw.len;
      fw.head[1] = bs[1] + fw.dir[1] * fw.len;
      fw.head[2] = bs[2] + fw.dir[2] * fw.len;
      proj(fw.head[0], fw.head[1], fw.head[2], fw.hs);
    }
  }

  // 静止している茎の画面位置 (画面サイズが変わったら計算し直す)
  P.projectStatic = function () {
    for (var b = 0; b < P.branches.length; b++) {
      var br = P.branches[b];
      for (var i = 0; i < br.n; i++) {
        Sc.proj(br.x[i], br.y[i], br.z[i], tmp);
        br.sx[i] = tmp[0]; br.sy[i] = tmp[1]; br.sz[i] = tmp[2];
      }
    }
    for (var m = 0; m < P.markers.length; m++) {
      var mk = P.markers[m];
      if (mk.kind === 'stem') { Sc.proj(mk.wx, mk.wy, mk.wz, tmp); mk.sx = tmp[0]; mk.sy = tmp[1]; mk.sz = tmp[2]; }
    }
  };

  // 開いた状態で画面に収めたい点 (羽片の先・茎の根もと)
  P.fitPoints = function () {
    var pts = [], i;
    computeGeometry(0);
    for (i = 0; i < P.pinnae.length; i++) {
      var pn = P.pinnae[i], pr = P.pairs[pn.p0 + pn.n - 1];
      // 小葉の広がりのぶんだけ外側まで
      pts.push([pr.wx + pn.s[0] * pr.len, pr.wy, pr.wz + pn.s[2] * pr.len]);
      pts.push([pr.wx - pn.s[0] * pr.len, pr.wy, pr.wz - pn.s[2] * pr.len]);
      pts.push([pr.wx + pn.r[0] * pr.len * 0.5, pr.wy, pr.wz + pn.r[2] * pr.len * 0.5]);
    }
    var g = P.branches[0];
    pts.push([g.x[g.n - 1], g.y[g.n - 1], g.z[g.n - 1]]);
    return pts;
  };

  // ---------------- 当たり判定 (正確さはいらない: 近くの部分を選ぶ) ----------------
  P.pick = function (sx, sy, maxR) {
    var best = null, bd = maxR * maxR, i, dx, dy, d;
    for (i = 0; i < P.pairs.length; i++) {
      var pr = P.pairs[i];
      dx = pr.sx - sx; dy = pr.sy - sy; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = pr; }
    }
    var bestM = null, bdm = bd * 0.6;   // 葉のほうを少し優先
    for (i = 0; i < P.markers.length; i++) {
      var mk = P.markers[i];
      dx = mk.sx - sx; dy = mk.sy - sy; d = dx * dx + dy * dy;
      if (d < bdm) { bdm = d; bestM = mk; }
    }
    if (bestM) {
      if (bestM.kind === 'pet') return { src: { b: bestM.leaf.b, s: bestM.leaf.s, leaf: bestM.leaf.id, pin: -1, l: bestM.l }, leaf: bestM.leaf, x: bestM.sx, y: bestM.sy };
      return { src: { b: bestM.b, s: bestM.s, leaf: -1, pin: -1, l: 0 }, leaf: null, x: bestM.sx, y: bestM.sy };
    }
    if (best) {
      var lf = best.leaf;
      return { src: { b: lf.b, s: lf.s, leaf: lf.id, pin: best.pin.i, l: lf.plen + best.x }, leaf: lf, pin: best.pin, pair: best, x: best.sx, y: best.sy };
    }
    return null;
  };
})();
