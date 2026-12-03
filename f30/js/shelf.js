/* ろくろ陶芸 — できた器のデータと棚（ブラウザに保存して、次に開いたときも並んでいる） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, TAU = U.TAU;
  var KEY = 'f30-rokuro-shelf-v1';
  var NO = 44, NI = 30;

  var PD = RK.potData = {};
  /* 粘土の形 → 小さなデータ */
  PD.fromClay = function (clay, G) {
    var i, ro = [], ys = [], ri = [], yi = [];
    for (i = 0; i < NO; i++) { var s = i / (NO - 1); ro.push(+RK.potDraw.sampleN(G.ro, G.n, s).toFixed(3)); }
    if (G.ni > 1) for (i = 0; i < NI; i++) {
      var q = i / (NI - 1), y = G.yi[0] + (G.H - G.yi[0]) * q;
      yi.push(+y.toFixed(3)); ri.push(+sampleY(G, y).toFixed(3));
    }
    /* 模様の線（点を間引いて保存） */
    var tot = clay.linePts(), step = Math.max(1, Math.ceil(tot / 700)), lines = [];
    for (var L = 0; L < clay.lines.length; L++) {
      var src = clay.lines[L], dst = [];
      for (var m = 0; m < src.length; m += 2 * step) dst.push(+src[m].toFixed(3), +src[m + 1].toFixed(4));
      if (dst.length >= 2) lines.push(dst);
    }
    return { ci: clay.ci, H: +G.H.toFixed(3), ro: ro, yi: yi, ri: ri, lines: lines, rot: +(U.rand(0, TAU)).toFixed(3), seed: clay.seed };
  };
  function sampleY(G, y) {
    for (var i = 0; i < G.ni - 1; i++) if (y <= G.yi[i + 1]) { var f = (y - G.yi[i]) / ((G.yi[i + 1] - G.yi[i]) || 1); return G.ri[i] + (G.ri[i + 1] - G.ri[i]) * U.sat(f); }
    return G.ri[G.ni - 1];
  }

  /* データ → 描画用の形（乾いた色） */
  PD.toGeo = function (pd) {
    var n = pd.ro.length, ni = pd.ri.length;
    var G = {
      n: n, ys: new Float32Array(n), ro: new Float32Array(n), wet: new Float32Array(n), dry: new Float32Array(n),
      ni: ni, yi: new Float32Array(Math.max(1, ni)), ri: new Float32Array(Math.max(1, ni)),
      H: pd.H, topR: pd.ro[n - 1], topRi: ni ? pd.ri[ni - 1] : 0, lumpA: 0, wobE: 0, wobAng: 0, dentA: 0, rot: pd.rot || 0,
      harm: [], dents: [], col: RK.CLAYS[pd.ci % RK.CLAYS.length], dryAll: 1
    };
    for (var i = 0; i < n; i++) { G.ys[i] = pd.H * i / (n - 1); G.ro[i] = pd.ro[i]; G.wet[i] = 0; G.dry[i] = 1; }
    for (var j = 0; j < ni; j++) { G.yi[j] = pd.yi[j]; G.ri[j] = pd.ri[j]; }
    return G;
  };
  /* 棚の絵に使う「粘土」：粒と線だけ */
  PD.detailsOf = function (pd) {
    if (pd._clay) return pd._clay;
    var r = U.rng(pd.seed || 1), specks = [];
    for (var j = 0; j < 90; j++) specks.push({ u: r() * TAU, s: 0.03 + r() * 0.94, sz: 0.025 + r() * r() * 0.07, t: r() < 0.7 ? -1 : 1 });
    pd._clay = { specks: specks, dents: [], smears: [], beads: [], lines: pd.lines || [] };
    return pd._clay;
  };

  /* はじめから棚にある器（工房の先輩の作品） */
  function starter(ci, tau, seed, rot) {
    var cl = new RK.Clay(seed, ci, tau);
    cl.F = 1; cl.center = 1; cl.formed = true; cl.tau = tau; cl.settle = 1; cl.dry = 1;
    var G = cl.computeGeo({ k: 12, cosT: 1, sinT: 0.1 }, 0);
    var pd = PD.fromClay(cl, G); pd.rot = rot; pd.starter = true;
    return pd;
  }

  var SH = RK.shelf = { pots: [] };
  SH.load = function (clear) {
    var list = null;
    try { if (clear) g.localStorage.removeItem(KEY); var s = g.localStorage.getItem(KEY); if (s) list = JSON.parse(s); } catch (e) { list = null; }
    if (!list || !list.length) list = [starter(1, 0.1, 11, 0.4), starter(2, 0.95, 23, 1.6), starter(0, 0.55, 37, 2.8)];
    SH.pots = list.filter(function (p) { return p && p.ro && p.ro.length > 3; });
  };
  SH.save = function () {
    try {
      var out = SH.pots.map(function (p) { return { ci: p.ci, H: p.H, ro: p.ro, yi: p.yi, ri: p.ri, lines: p.lines, rot: p.rot, seed: p.seed, starter: p.starter }; });
      g.localStorage.setItem(KEY, JSON.stringify(out));
    } catch (e) { /* 保存できなくても遊べる */ }
  };
  /* 棚にのりきらないときは新しい器から並べる（向きを変えて棚の数が変わっても） */
  SH.offset = function () { return Math.max(0, SH.pots.length - RK.scene.slots.length); };
  /* 次に置く場所 */
  SH.nextSlot = function () {
    var n = RK.scene.slots.length;
    if (SH.pots.length < n) return SH.pots.length;
    return n - 1;
  };
  SH.add = function (pd) {
    var n = RK.scene.slots.length;
    SH.pots.push(pd);
    while (SH.pots.length > n) SH.pots.shift();
    SH.save();
  };
})(window);
