/* アサガオ — 葉の絵（起動時に一度だけ描いておく）
   本葉：3つに分かれたハート形。子葉：V字に切れこんだ蝶のような形 */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U;

  /* 右半分の輪郭（u: 横, v: 付け根0→先端1） lobe: 0=ハート形 1=深い3裂 */
  function leafOutline(lobe, wide, tip) {
    var s = U.lerp(0.42, 0.2, lobe), sv = U.lerp(0.42, 0.47, lobe);
    var pts = [
      [0, 0], [0.09, -0.06], [0.22, -0.1], [0.36, -0.05], [0.49, 0.08],
      [0.58 * wide, 0.24 + 0.02 * lobe], [0.52, 0.3 + 0.02 * lobe],
      [U.lerp(0.48, 0.36, lobe), U.lerp(0.34, 0.39, lobe)], [s, sv],
      [U.lerp(0.42, 0.27, lobe), 0.56], [U.lerp(0.38, 0.28, lobe), 0.66],
      [U.lerp(0.29, 0.21, lobe), 0.78], [0.12, 0.89 + tip * 0.02], [0.035, 0.965], [0, 1.0]
    ];
    if (lobe < 0.25) pts.splice(6, 2);
    return pts;
  }
  function cotyOutline() {
    /* つけ根は幅広く、先が深くV字に切れこむ（チョウのような形） */
    return [[0, 0], [0.1, 0.015], [0.27, 0.07], [0.45, 0.19], [0.58, 0.37], [0.63, 0.57], [0.6, 0.76], [0.5, 0.92], [0.34, 0.99], [0.19, 0.93], [0.07, 0.78], [0, 0.6]];
  }

  /* なめらかな閉曲線（左右対称に） */
  function pathSym(x, half, k, ox, oy) {
    var pts = [], i;
    for (i = 0; i < half.length; i++) pts.push([half[i][0], half[i][1]]);
    for (i = half.length - 2; i >= 1; i--) pts.push([-half[i][0], half[i][1]]);
    var n = pts.length;
    x.beginPath();
    for (i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      var X1 = ox + p1[0] * k, Y1 = oy + p1[1] * k, X2 = ox + p2[0] * k, Y2 = oy + p2[1] * k;
      var c1x = X1 + (p2[0] - p0[0]) * k / 6, c1y = Y1 + (p2[1] - p0[1]) * k / 6;
      var c2x = X2 - (p3[0] - p1[0]) * k / 6, c2y = Y2 - (p3[1] - p1[1]) * k / 6;
      if (i === 0) x.moveTo(X1, Y1);
      x.bezierCurveTo(c1x, c1y, c2x, c2y, X2, Y2);
    }
    x.closePath();
  }

  /* 葉脈 */
  function veins(x, k, ox, oy, lobe, kind, col, w0, rnd) {
    x.lineCap = 'round';
    var main = function (pts, w) {
      x.lineWidth = w; x.beginPath(); x.moveTo(ox + pts[0][0] * k, oy + pts[0][1] * k);
      for (var i = 1; i < pts.length - 1; i += 2) x.quadraticCurveTo(ox + pts[i][0] * k, oy + pts[i][1] * k, ox + pts[i + 1][0] * k, oy + pts[i + 1][1] * k);
      x.stroke();
    };
    x.strokeStyle = col;
    if (kind === 'coty') {
      main([[0, 0.02], [0.0, 0.3], [0.0, 0.6]], w0 * 0.8);
      for (var c = -1; c <= 1; c += 2) {
        main([[0, 0.1], [0.18 * c, 0.4], [0.34 * c, 0.82]], w0 * 0.5);
        main([[0, 0.3], [0.12 * c, 0.5], [0.15 * c, 0.75]], w0 * 0.35);
      }
      return;
    }
    main([[0, 0], [0, 0.5], [0, 0.97]], w0);
    for (var sd = -1; sd <= 1; sd += 2) {
      /* 横の裂片へ */
      main([[0, 0.02], [0.3 * sd, 0.1], [0.55 * sd, 0.24]], w0 * 0.72);
      /* 付け根の耳へ */
      main([[0, 0.01], [0.15 * sd, -0.02], [0.3 * sd, -0.06]], w0 * 0.45);
      main([[0.2 * sd, 0.07], [0.28 * sd, 0.01], [0.42 * sd, -0.02]], w0 * 0.3);
      main([[0.33 * sd, 0.15], [0.38 * sd, 0.24], [0.44 * sd, 0.3]], w0 * 0.3);
      main([[0.22 * sd, 0.1], [0.3 * sd, 0.2], [0.33 * sd, 0.3]], w0 * 0.25);
      /* 中央の裂片の側脈 */
      var vs = [0.22, 0.36, 0.5, 0.63, 0.76];
      for (var j = 0; j < vs.length; j++) {
        var v = vs[j], reach = (0.3 - j * 0.035) * (1 - lobe * 0.15);
        main([[0, v], [reach * 0.55 * sd, v + 0.04], [reach * sd, v + 0.12]], w0 * (0.42 - j * 0.04));
      }
    }
    /* 細かい網目 */
    x.lineWidth = Math.max(0.5, w0 * 0.12);
    for (var r = 0; r < 120; r++) {
      var u = (rnd() * 2 - 1) * 0.45, vv = rnd() * 0.9;
      var a = rnd() * U.TAU, L = 0.02 + rnd() * 0.04;
      x.beginPath(); x.moveTo(ox + u * k, oy + vv * k); x.lineTo(ox + (u + Math.cos(a) * L) * k, oy + (vv + Math.sin(a) * L) * k); x.stroke();
    }
  }

  /* 1枚の葉の絵（4種類の光の当たり方）
     mode: 'lit' 表・日なた / 'shade' 表・日かげ / 'under' 裏 / 'trans' 透けた光 */
  function render(kind, lobe, wide, tip, mode, N, seed) {
    var k = N / 1.3, c = U.makeCanvas(N, N), x = c.getContext('2d');
    var ox = N / 2, oy = kind === 'coty' ? N * 0.12 : 0.14 * k + 2;
    var rnd = U.rng(seed);
    var half = kind === 'coty' ? cotyOutline() : leafOutline(lobe, wide, tip);
    var base, mid, edge, vein, veinDark;
    if (kind === 'coty') {
      base = { lit: [140, 196, 70], shade: [74, 128, 48], under: [160, 196, 120], trans: [190, 230, 96] }[mode];
    } else {
      base = { lit: [86, 146, 52], shade: [40, 88, 40], under: [120, 160, 96], trans: [150, 206, 70] }[mode];
    }
    mid = base;
    x.save();
    pathSym(x, half, k, ox, oy);
    x.clip();
    /* 下地：付け根は黄みがかり、先へ深い緑 */
    var gr = x.createLinearGradient(0, oy - 0.1 * k, 0, oy + k);
    gr.addColorStop(0, U.rgb(U.mix(mid, [210, 220, 120], mode === 'shade' ? 0.06 : 0.16)));
    gr.addColorStop(0.5, U.rgb(mid));
    gr.addColorStop(1, U.rgb(U.mul(mid, mode === 'trans' ? 0.95 : 0.88)));
    x.fillStyle = gr; x.fillRect(0, 0, N, N);
    /* 左右で傾きが違う（中央脈で少し折れている） */
    var lg = x.createLinearGradient(ox - 0.6 * k, 0, ox + 0.6 * k, 0);
    if (mode === 'lit') { lg.addColorStop(0, 'rgba(255,255,220,0.16)'); lg.addColorStop(0.5, 'rgba(255,255,220,0.0)'); lg.addColorStop(0.5, 'rgba(0,20,0,0.06)'); lg.addColorStop(1, 'rgba(0,20,0,0.12)'); }
    else { lg.addColorStop(0, 'rgba(255,255,255,0.05)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,10,20,0.1)'); }
    x.fillStyle = lg; x.fillRect(0, 0, N, N);
    /* まだら（葉肉のむら） */
    for (var i = 0; i < 70; i++) {
      var bx = rnd() * N, by = rnd() * N, br = (0.03 + rnd() * 0.08) * k;
      var bgc = x.createRadialGradient(bx, by, 0, bx, by, br);
      var light = rnd() < 0.5;
      bgc.addColorStop(0, light ? 'rgba(220,240,160,0.05)' : 'rgba(10,40,10,0.05)'); bgc.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = bgc; x.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    /* 葉脈：表はくぼんで影、中心は明るい */
    var w0 = Math.max(1, k * 0.022);
    if (mode === 'trans') {
      veins(x, k, ox, oy, lobe, kind, 'rgba(60,110,20,0.55)', w0 * 1.2, U.rng(seed + 1));
    } else if (mode === 'under') {
      veins(x, k, ox, oy, lobe, kind, 'rgba(70,100,60,0.35)', w0 * 1.9, U.rng(seed + 1));
      veins(x, k, ox, oy, lobe, kind, 'rgba(225,240,200,0.8)', w0 * 1.1, U.rng(seed + 1));
    } else {
      veins(x, k, ox, oy, lobe, kind, mode === 'lit' ? 'rgba(20,60,10,0.35)' : 'rgba(10,30,10,0.35)', w0 * 2.0, U.rng(seed + 1));
      veins(x, k, ox, oy, lobe, kind, mode === 'lit' ? 'rgba(200,230,140,0.75)' : 'rgba(120,160,90,0.6)', w0 * 0.75, U.rng(seed + 1));
    }
    /* つや（やわらかい光の反射） */
    if (mode === 'lit') {
      var sg = x.createRadialGradient(ox - 0.18 * k, oy + 0.36 * k, 0, ox - 0.18 * k, oy + 0.36 * k, 0.42 * k);
      sg.addColorStop(0, 'rgba(255,255,240,0.22)'); sg.addColorStop(1, 'rgba(255,255,240,0)');
      x.fillStyle = sg; x.fillRect(0, 0, N, N);
    }
    if (mode === 'trans') {
      var tg = x.createRadialGradient(ox, oy + 0.45 * k, 0, ox, oy + 0.45 * k, 0.6 * k);
      tg.addColorStop(0, 'rgba(255,255,170,0.25)'); tg.addColorStop(1, 'rgba(255,255,170,0)');
      x.fillStyle = tg; x.fillRect(0, 0, N, N);
    }
    x.restore();
    /* ふち：細い毛が光る */
    pathSym(x, half, k, ox, oy);
    x.lineWidth = Math.max(0.8, k * 0.008);
    x.strokeStyle = mode === 'trans' ? 'rgba(230,255,170,0.7)' : mode === 'lit' ? 'rgba(200,230,150,0.5)' : 'rgba(30,60,30,0.5)';
    x.stroke();
    return { c: c, ox: ox, oy: oy, k: k, N: N };
  }

  /* 小さくした版（遠くから見るとき用） */
  function shrink(sp, N2) {
    var c = U.makeCanvas(N2, N2), x = c.getContext('2d'), r = N2 / sp.N;
    x.imageSmoothingQuality = 'high';
    x.drawImage(sp.c, 0, 0, N2, N2);
    return { c: c, ox: sp.ox * r, oy: sp.oy * r, k: sp.k * r, N: N2 };
  }

  var MODES = ['lit', 'shade', 'under', 'trans'];
  var LS = AG.leafSpr = {
    sets: [], coty: null,
    init: function () {
      var defs = [[0.15, 1.0, 0], [0.55, 1.0, 0.5], [0.85, 1.02, 1], [0.95, 0.96, 0.5], [0.7, 1.06, 0]];
      this.sets = [];
      for (var i = 0; i < defs.length; i++) {
        var set = {};
        for (var m = 0; m < MODES.length; m++) {
          var big = render('leaf', defs[i][0], defs[i][1], defs[i][2], MODES[m], 256, 40 + i * 13);
          set[MODES[m]] = [big, shrink(big, 112)];
        }
        this.sets.push(set);
      }
      var cs = {};
      for (var mm = 0; mm < MODES.length; mm++) {
        var b2 = render('coty', 0, 1, 0, MODES[mm], 220, 7);
        cs[MODES[mm]] = [b2, shrink(b2, 96)];
      }
      this.coty = cs;
    },
    /* 描く大きさに合った解像度を選ぶ */
    pick: function (set, mode, pxLen) { var arr = set[mode]; return pxLen > 90 ? arr[0] : arr[1]; }
  };
})(window);
