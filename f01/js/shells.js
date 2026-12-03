/* はなび — 花火玉の種類（星の並び・色・燃え方）と、玉の絵（閉じた玉／中が見える断面） */
(function () {
  'use strict';
  var HB = window.HB, C = HB.COL, TAU = HB.TAU, mix = HB.mix, css = HB.css;
  var SH = HB.shells = {};

  /* ============ 星の飛ぶ向き（玉の中での星の並び）を作る ============ */

  /* 割物：星を球の表面に均等に並べる → 開くと真ん丸になる */
  function sphere(n, jitter, groups) {
    var pts = [], ga = Math.PI * (3 - Math.sqrt(5));
    var a = Math.random() * TAU, b = Math.random() * TAU;
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    for (var i = 0; i < n; i++) {
      var z = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - z * z), th = i * ga;
      var x = r * Math.cos(th), y = r * Math.sin(th);
      var y2 = y * ca - z * sa, z2 = y * sa + z * ca;       /* X軸まわり */
      var x3 = x * cb + z2 * sb, z3 = -x * sb + z2 * cb;    /* Y軸まわり */
      var m = 1 + (Math.random() - 0.5) * 2 * jitter;
      pts.push({ x: x3 * m, y: y2 * m, z: z3 * m, g: (i * 7) % groups });
    }
    return pts;
  }
  /* 色分けした球（万華鏡）：経度で色を分ける */
  function sectorSphere(n, sectors) {
    var pts = sphere(n, 0.02, 1);
    var ax = Math.random() * TAU;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var ang = Math.atan2(p.y, p.x) + ax;
      p.g = ((Math.floor((ang / TAU + 2) * sectors)) % sectors + sectors) % sectors;
    }
    return pts;
  }
  /* 輪（土星の輪など）：平面上の円を傾けて見る */
  function ring(n, tilt, roll, g) {
    var pts = [], ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n * TAU, x = Math.cos(t), y = Math.sin(t) * ct, z = Math.sin(t) * st;
      pts.push({ x: x * cr - y * sr, y: x * sr + y * cr, z: z, g: g || 0 });
    }
    return pts;
  }
  /* 折れ線を等間隔に n 点へ */
  function resample(poly, n, closed) {
    var pts = poly.slice();
    if (closed) pts.push(poly[0]);
    var len = [0], i;
    for (i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var total = len[len.length - 1], out = [], j = 1;
    for (i = 0; i < n; i++) {
      var d = closed ? total * i / n : (n === 1 ? total / 2 : total * i / (n - 1));
      while (j < pts.length - 1 && len[j] < d) j++;
      var seg = len[j] - len[j - 1] || 1, u = (d - len[j - 1]) / seg;
      out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u]);
    }
    return out;
  }
  function addPts(out, arr, g) { for (var i = 0; i < arr.length; i++) out.push({ x: arr[i][0], y: arr[i][1], z: 0, g: g }); }
  function ellipsePoly(cx, cy, rx, ry, rot, a0, a1) {
    var p = [], cr = Math.cos(rot), sr = Math.sin(rot);
    a0 = a0 === undefined ? 0 : a0; a1 = a1 === undefined ? TAU : a1;
    for (var i = 0; i <= 48; i++) {
      var t = a0 + (a1 - a0) * i / 48, x = Math.cos(t) * rx, y = Math.sin(t) * ry;
      p.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return p;
  }
  function tiltAll(pts) {
    /* 型物は少しだけ傾いて見えることが多い。子どもにわかるよう、ほぼ正面で */
    var roll = (Math.random() - 0.5) * 0.2, cr = Math.cos(roll), sr = Math.sin(roll);
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], x = p.x, y = p.y;
      p.x = x * cr - y * sr; p.y = x * sr + y * cr;
    }
    return pts;
  }

  var SHAPES = {
    heart: function (q) {
      var poly = [];
      for (var i = 0; i < 160; i++) {
        var t = i / 160 * TAU, s = Math.sin(t);
        poly.push([16 * s * s * s / 16.5, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 16.5]);
      }
      var out = [];
      addPts(out, resample(poly, Math.round(56 * (q || 1)), true), 0);
      return out;
    },
    smile: function (q) {
      var out = [];
      addPts(out, resample(ellipsePoly(0, 0, 1, 1, 0), Math.round(40 * (q || 1)), true), 0);
      addPts(out, [[-0.36, -0.42], [-0.36, -0.29], [-0.36, -0.16], [0.36, -0.42], [0.36, -0.29], [0.36, -0.16]], 1);
      addPts(out, resample(ellipsePoly(0, -0.02, 0.58, 0.58, 0, 0.42, Math.PI - 0.42), Math.round(10 * (q || 1)), false), 2);
      return out;
    },
    cat: function (q) {
      /* 顔の輪郭と耳をひと続きの線にして、星を等間隔に並べる */
      var out = [], cx = 0, cy = 0.2, rx = 0.84, ry = 0.7, D = Math.PI / 180, poly = [], t;
      function hp(deg) { return [cx + rx * Math.cos(deg * D), cy + ry * Math.sin(deg * D)]; }
      for (t = -26; t <= 206; t += 4) poly.push(hp(t));
      poly.push([-0.8, -0.86]);
      for (t = 246; t <= 294; t += 4) poly.push(hp(t));
      poly.push([0.8, -0.86]);
      addPts(out, resample(poly, Math.round(48 * (q || 1)), true), 0);
      addPts(out, [[-0.32, 0.0], [-0.32, 0.14], [0.32, 0.0], [0.32, 0.14]], 1);
      addPts(out, [[0, 0.36]], 2);
      addPts(out, resample([[-0.5, 0.36], [-1.1, 0.24]], 3, false), 3);
      addPts(out, resample([[-0.5, 0.5], [-1.1, 0.62]], 3, false), 3);
      addPts(out, resample([[0.5, 0.36], [1.1, 0.24]], 3, false), 3);
      addPts(out, resample([[0.5, 0.5], [1.1, 0.62]], 3, false), 3);
      return out;
    },
    star: function (q) {
      var poly = [];
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 === 0 ? 1 : 0.44;
        poly.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      var out = [];
      addPts(out, resample(poly, Math.round(10 * Math.round(5 * (q || 1))), true), 0);
      return out;
    },
    butterfly: function (q) {
      var out = [], i;
      var w = [[0.05, -0.2], [0.3, -0.72], [0.72, -0.96], [1.02, -0.72], [0.98, -0.3], [0.62, -0.02], [0.36, 0.08],
        [0.72, 0.3], [0.8, 0.62], [0.55, 0.9], [0.25, 0.72], [0.05, 0.3]];
      var wing = curve(w, 10), n = Math.round(25 * (q || 1));
      var r = resample(wing, n, false), l = [];
      for (i = 0; i < r.length; i++) l.push([-r[i][0], r[i][1]]);
      addPts(out, r, 0); addPts(out, l, 0);
      addPts(out, [[0.62, -0.5], [-0.62, -0.5], [0.5, 0.52], [-0.5, 0.52]], 1);
      addPts(out, resample([[0, -0.32], [0, 0.42]], 4, false), 2);
      addPts(out, [[0.12, -0.6], [0.3, -0.84], [-0.12, -0.6], [-0.3, -0.84]], 2);
      return out;
    },
    rabbit: function (q) {
      /* うさぎ：まるい顔と長い耳をひと続きの線に */
      var out = [], D = Math.PI / 180, poly = [], t, cx = 0, cy = 0.28, rx = 0.62, ry = 0.56;
      for (t = -60; t <= 240; t += 6) poly.push([cx + rx * Math.cos(t * D), cy + ry * Math.sin(t * D)]);
      poly.push([-0.46, -0.62], [-0.44, -1.02], [-0.3, -1.0], [-0.14, -0.3]);
      poly.push([0.14, -0.3], [0.3, -1.0], [0.44, -1.02], [0.46, -0.62]);
      addPts(out, resample(poly, Math.round(52 * (q || 1)), true), 0);
      addPts(out, [[-0.22, 0.16], [0.22, 0.16]], 1);
      addPts(out, [[0, 0.36]], 2);
      return out;
    }
  };
  /* 点をなめらかにつなぐ（Catmull-Rom） */
  function curve(p, seg) {
    var out = [], n = p.length;
    for (var i = 0; i < n - 1; i++) {
      var p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(n - 1, i + 2)];
      for (var j = 0; j < seg; j++) {
        var t = j / seg, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3)
        ]);
      }
    }
    out.push(p[n - 1]);
    return out;
  }

  /* ============ 星の層の設定 ============ */
  function LY(o) {
    var d = {
      kind: 'sphere', n: 200, spread: 1, life: 2.8, lifeVar: 0.05, fade: 0.3,
      k1: 0.9, k2: 2.2, grav: 1, calibT: 1.6,
      size: 2.1, halo: 5.2, bright: 1, glow: 0.5, glowR: 4.6, groups: 6,
      seq: [[0, C.WHITE]], gseq: null,
      tail: null, sparks: 0, sparkKind: 0, twinkle: 0, glowStep: 2
    };
    for (var k in o) d[k] = o[k];
    return d;
  }
  function shapeLayer(name, o) {
    var d = LY({ kind: 'shape', shape: name, k1: 2.3, k2: 0, calibT: 2.2, life: 2.5, lifeVar: 0.02, size: 2.6, halo: 5.6, groups: 1, glow: 0.8, glowR: 4.2, glowStep: 1, grav: 0.8 });
    for (var k in o) d[k] = o[k];
    return d;
  }

  SH.points = function (ly) {
    if (ly.kind === 'sphere') return sphere(ly.n, 0.03, ly.groups);
    if (ly.kind === 'sector') return sectorSphere(ly.n, ly.groups);
    if (ly.kind === 'ring') return ring(ly.n, ly.tilt, ly.roll, 0);
    if (ly.kind === 'shape') return tiltAll(SHAPES[ly.shape]());
    return [];
  };

  /* ============ 花火玉の種類 ============ */
  var GOLDTAIL = { c: C.GOLDT, a: 0.5, w: 1.25 };

  var TYPES = [
    { /* 菊：金の尾を引いて、先が色に変わる */
      id: 'kiku', size: 'XL', make: function (v) {
        var p = [[C.PINK, C.LEMON], [C.AQUA, C.PINK], [C.GREEN, C.PURPLE], [C.RED, C.AQUA]][v % 4];
        return {
          rise: { tail: 0, whistle: true }, boom: 1,
          layers: [
            LY({ n: 300, life: 3.1, tail: GOLDTAIL, sparks: 1.4, seq: [[0, C.GOLD], [0.56, p[0]], [0.95, C.WHITE]] }),
            LY({ n: 84, spread: 0.42, life: 2.5, size: 2.0, seq: [[0, p[1]]] })
          ]
        };
      }
    },
    { /* 型物：ハート */
      id: 'heart', size: 'M', make: function (v) {
        var c = [C.PINK, C.RED, C.PURPLE][v % 3];
        return { rise: { tail: 1 }, boom: 0.55, layers: [shapeLayer('heart', { seq: [[0, c]] })] };
      }
    },
    { /* 牡丹：尾を引かない光の点。色が変わる。芯入り */
      id: 'botan', size: 'L', make: function (v) {
        var p = [[C.PURPLE, C.AQUA, C.YELLOW], [C.RED, C.YELLOW, C.GREEN], [C.BLUE, C.PINK, C.LEMON]][v % 3];
        return {
          rise: { tail: 1 }, boom: 0.8,
          layers: [
            LY({ n: 240, life: 2.7, size: 2.4, glow: 0.7, seq: [[0, p[0]], [0.5, p[1]]] }),
            LY({ n: 70, spread: 0.4, life: 2.2, size: 2.2, glow: 0.7, seq: [[0, p[2]]] })
          ]
        };
      }
    },
    { /* 冠菊（しだれ柳）：金色の火の粉が長く垂れる */
      id: 'kamuro', size: 'XL', make: function () {
        return {
          rise: { tail: 0, whistle: true }, boom: 1, crackle: 0.9,
          layers: [
            LY({
              n: 230, life: 4.4, lifeVar: 0.16, fade: 1.0, k1: 0.72, k2: 1.6, grav: 1.3, calibT: 1.9,
              size: 1.5, bright: 0.85, glow: 0.4, tail: { c: [255, 172, 84], a: 0.6, w: 1.25, tau: 1.0 },
              sparks: 4.2, seq: [[0, C.GOLD]]
            })
          ]
        };
      }
    },
    { /* 千輪：小さな玉がたくさん飛び出し、いっせいに小さな花になる */
      id: 'senrin', size: 'L', make: function () {
        return {
          rise: { tail: 1 }, boom: 0.7, crackle: 0.25,
          layers: [],
          senrin: { n: 26, delay: 0.85, colors: [C.PINK, C.AQUA, C.YELLOW, C.GREEN, C.PURPLE, C.ORANGE, C.RED, C.LEMON] }
        };
      }
    },
    { /* 型物：にこにこ */
      id: 'smile', size: 'L', make: function (v) {
        var f = [C.YELLOW, C.ORANGE, C.LEMON][v % 3];
        return { rise: { tail: 1 }, boom: 0.6, layers: [shapeLayer('smile', { gseq: [[[0, f]], [[0, C.AQUA]], [[0, C.PINK]]] })] };
      }
    },
    { /* 変化菊＋芯 */
      id: 'kiku2', size: 'L', make: function (v) {
        var p = [[C.GREEN, C.PURPLE, C.ORANGE], [C.AQUA, C.YELLOW, C.RED], [C.RED, C.GREEN, C.SILVER]][v % 3];
        return {
          rise: { tail: 0 }, boom: 0.85,
          layers: [
            LY({ n: 260, life: 2.9, tail: { c: C.GOLDT, a: 0.34, w: 1.1 }, sparks: 0.8, seq: [[0, p[0]], [0.52, p[1]]] }),
            LY({ n: 76, spread: 0.43, life: 2.4, seq: [[0, p[2]]] })
          ]
        };
      }
    },
    { /* 型物：土星（丸い玉と輪） */
      id: 'saturn', size: 'L', make: function (v) {
        var p = [[C.BLUE, C.YELLOW], [C.PINK, C.AQUA], [C.GREEN, C.ORANGE]][v % 3];
        var roll = (Math.random() - 0.5) * 0.7;
        return {
          rise: { tail: 1 }, boom: 0.7,
          layers: [
            LY({ kind: 'ring', n: 64, tilt: 1.2, roll: roll, k1: 2.3, k2: 0, calibT: 2.2, life: 2.6, lifeVar: 0.02, size: 2.5, groups: 1, glow: 0.8, glowStep: 1, grav: 0.8, seq: [[0, p[1]]] }),
            LY({ n: 130, spread: 0.52, k1: 2.3, k2: 0, calibT: 2.2, life: 2.5, grav: 0.8, size: 2.2, glow: 0.7, seq: [[0, p[0]]] })
          ]
        };
      }
    },
    { /* 銀の点滅（きらきら） */
      id: 'strobe', size: 'L', make: function () {
        return {
          rise: { tail: 1 }, boom: 0.8, crackle: 0.3,
          layers: [
            LY({ n: 170, life: 3.6, lifeVar: 0.3, fade: 0.5, k1: 1.0, k2: 2.0, grav: 0.8, size: 2.5, glow: 0.5, glowStep: 1, twinkle: 1, seq: [[0, C.GOLD], [0.12, C.SILVER]] })
          ]
        };
      }
    },
    { /* 型物：ねこ */
      id: 'cat', size: 'L', make: function (v) {
        var f = [C.PINK, C.YELLOW, C.AQUA][v % 3];
        return { rise: { tail: 1 }, boom: 0.6, layers: [shapeLayer('cat', { gseq: [[[0, f]], [[0, C.GREEN]], [[0, C.RED]], [[0, C.WHITE]]] })] };
      }
    },
    { /* 八重芯：三重の輪 */
      id: 'yaeshin', size: 'XL', make: function (v) {
        var p = [[C.GREEN, C.BLUE, C.RED], [C.PINK, C.YELLOW, C.AQUA], [C.PURPLE, C.GREEN, C.ORANGE]][v % 3];
        return {
          rise: { tail: 0, whistle: true }, boom: 1,
          layers: [
            LY({ n: 310, life: 3.2, tail: GOLDTAIL, sparks: 1.2, seq: [[0, C.GOLD], [0.5, p[0]], [0.95, C.WHITE]] }),
            LY({ n: 110, spread: 0.62, life: 2.7, seq: [[0, p[1]]] }),
            LY({ n: 50, spread: 0.3, life: 2.4, seq: [[0, p[2]]] })
          ]
        };
      }
    },
    { /* 椰子：太い金の腕 */
      id: 'palm', size: 'L', make: function () {
        return {
          rise: { tail: 2 }, boom: 0.85, crackle: 0.25,
          layers: [
            LY({ n: 13, life: 2.8, lifeVar: 0.1, fade: 0.6, k1: 0.85, k2: 1.1, grav: 1.5, calibT: 1.7, size: 3.8, halo: 6.5, glow: 1.0, glowR: 6, glowStep: 1, groups: 3, tail: { c: [255, 176, 86], a: 1, w: 5, tau: 0.95 }, sparks: 70, seq: [[0, C.GOLD]] }),
            LY({ n: 46, spread: 0.26, life: 1.5, fade: 0.4, size: 1.8, glow: 0.6, twinkle: 1, seq: [[0, C.SILVER]] })
          ]
        };
      }
    },
    { /* 万華鏡：色分けした牡丹 */
      id: 'mangekyo', size: 'L', make: function (v) {
        var sets = [[C.PINK, C.YELLOW, C.AQUA, C.GREEN], [C.RED, C.SILVER, C.BLUE, C.LEMON], [C.PURPLE, C.ORANGE, C.GREEN, C.PINK]];
        var s = sets[v % 3], gseq = [];
        for (var i = 0; i < 8; i++) gseq.push([[0, s[i % 4]]]);
        return {
          rise: { tail: 1 }, boom: 0.85,
          layers: [
            LY({ kind: 'sector', n: 260, groups: 8, life: 2.8, size: 2.4, glow: 0.7, gseq: gseq }),
            LY({ n: 60, spread: 0.36, life: 2.3, seq: [[0, C.WHITE]] })
          ]
        };
      }
    },
    { /* 型物：ほし */
      id: 'star', size: 'M', make: function (v) {
        var c = [C.LEMON, C.AQUA, C.PINK][v % 3];
        return { rise: { tail: 1 }, boom: 0.55, layers: [shapeLayer('star', { seq: [[0, c]] })] };
      }
    },
    { /* 型物：ちょうちょ */
      id: 'butterfly', size: 'L', make: function (v) {
        var p = [[C.PURPLE, C.AQUA], [C.PINK, C.LEMON], [C.ORANGE, C.GREEN]][v % 3];
        return { rise: { tail: 1 }, boom: 0.6, layers: [shapeLayer('butterfly', { gseq: [[[0, p[0]]], [[0, p[1]]], [[0, C.YELLOW]]] })] };
      }
    }
  ];

  var SIZE = { M: { R: 0.66, ball: 52, tube: 0 }, L: { R: 0.84, ball: 62, tube: 1 }, XL: { R: 1.0, ball: 74, tube: 2 } };

  var seqI = 0;
  SH.next = function () {
    var i = seqI % TYPES.length, v = Math.floor(seqI / TYPES.length);
    seqI++;
    var t = TYPES[i], def = t.make(v);
    def.id = t.id; def.size = SIZE[t.size]; def.sizeName = t.size;
    return def;
  };
  SH.count = TYPES.length;

  /* ============ 玉の絵 ============ */

  function uniqColors(seq, tail) {
    var out = [], i;
    for (i = 0; i < seq.length && out.length < 3; i++) {
      var c = seq[i][1];
      if (c === C.WHITE && seq.length > 1 && i === seq.length - 1 && seq[i][0] > 0.9) continue; /* 消え際の光は層にしない */
      if (!out.length || out[out.length - 1] !== c) out.push(c);
    }
    if (tail && out[0] !== C.GOLD) out.unshift(C.GOLD);
    return out.slice(0, 3);
  }

  /* 断面で見える星のつぶ（玉の半径を1とした座標） */
  function grainList(def) {
    var gr = [], i, k;
    var ls = def.layers;
    if (def.senrin) {
      var cols = def.senrin.colors;
      for (i = 0; i < 7; i++) {
        var a = i === 0 ? 0 : (i - 1) / 6 * TAU + 0.5, d = i === 0 ? 0 : 0.52;
        gr.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.225, cols: [cols[i % cols.length]], mini: true });
      }
      return gr;
    }
    var spheres = [], shapes = [];
    for (i = 0; i < ls.length; i++) (ls[i].kind === 'shape' ? shapes : spheres).push(ls[i]);
    if (shapes.length) {
      var ly = shapes[0], pts = SHAPES[ly.shape](0.62);
      var md = 1e9;
      for (i = 0; i < pts.length; i++) for (k = i + 1; k < pts.length; k++) {
        var dd = Math.hypot(pts[i].x - pts[k].x, pts[i].y - pts[k].y);
        if (dd < md) md = dd;
      }
      var sc = 0.7, rr = Math.min(0.078, md * sc * 0.5);
      for (i = 0; i < pts.length; i++) {
        var sq = ly.gseq ? ly.gseq[pts[i].g] : ly.seq;
        gr.push({ x: pts[i].x * sc, y: pts[i].y * sc, r: rr, cols: uniqColors(sq, ly.gold ? ly.tail : null), hs: ly.heartStar, tw: ly.twinkle });
      }
      /* 形のまわりの金の輪（外の星）や、形の中の芯 */
      for (k = 0; k < spheres.length; k++) {
        var sp = spheres[k], outer = sp.spread >= 0.9, R0 = outer ? 0.82 : 0.17, g1 = outer ? 0.04 : 0.05;
        var N0 = Math.floor(TAU * R0 / (g1 * 2.2));
        for (i = 0; i < N0; i++) {
          var a0 = (i + 0.5) / N0 * TAU;
          gr.push({ x: Math.cos(a0) * R0, y: Math.sin(a0) * R0, r: g1, cols: uniqColors(sp.seq, sp.tail), tw: sp.twinkle });
        }
      }
      return gr;
    }
    var nL = Math.min(4, spheres.length);
    var RAD = [[0.72], [0.745, 0.4], [0.76, 0.51, 0.27], [0.79, 0.59, 0.41, 0.22]];
    var GRS = [[0.1], [0.088, 0.08], [0.074, 0.068, 0.064], [0.064, 0.058, 0.055, 0.052]];
    var DIV = [[], [0.575], [0.635, 0.39], [0.69, 0.5, 0.315]];
    var radii = RAD[nL - 1] || [], grs = GRS[nL - 1] || [];
    for (k = 0; k < nL; k++) {
      var l2 = spheres[k], R = radii[k], g0 = grs[k];
      if (l2.n < 20) { g0 = 0.135; R = 0.68; }
      var N = Math.min(Math.floor(TAU * R / (g0 * 2.08)), l2.n);
      for (i = 0; i < N; i++) {
        var an = (i + 0.5) / N * TAU - Math.PI / 2;
        var sq2 = l2.gseq ? l2.gseq[Math.floor(i / N * l2.gseq.length)] : l2.seq;
        gr.push({ x: Math.cos(an) * R, y: Math.sin(an) * R, r: g0, cols: uniqColors(sq2, l2.tail), ring: k, hs: l2.heartStar, tw: l2.twinkle });
      }
    }
    gr.dividers = nL === 2 ? [spheres[0].n < 20 ? 0.51 : 0.575] : (DIV[nL - 1] || []);
    return gr;
  }

  function drawFuse(g, r, inside) {
    /* 導火線：玉の外から中心の割薬まで火を運ぶ */
    g.lineCap = 'round';
    g.strokeStyle = '#7c6240'; g.lineWidth = r * 0.085;
    g.beginPath(); g.moveTo(0, -r * 1.27); g.lineTo(0, inside ? 0 : -r * 0.93); g.stroke();
    g.strokeStyle = '#b89a6c'; g.lineWidth = r * 0.05;
    g.beginPath(); g.moveTo(0, -r * 1.27); g.lineTo(0, inside ? 0 : -r * 0.93); g.stroke();
    g.strokeStyle = 'rgba(50,34,20,0.75)'; g.lineWidth = r * 0.018;
    g.setLineDash([r * 0.04, r * 0.035]);
    g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(0, inside ? 0 : -r * 0.93); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#3a2a1c';
    g.beginPath(); g.arc(0, -r * 1.27, r * 0.03, 0, TAU); g.fill();
  }

  function drawClosed(g, r, def) {
    var rnd = HB.rng(99);
    drawFuse(g, r, false);
    var grd = g.createRadialGradient(-0.36 * r, -0.42 * r, r * 0.05, 0, 0, r * 1.03);
    grd.addColorStop(0, '#e6cb9d'); grd.addColorStop(0.45, '#b48a58'); grd.addColorStop(1, '#553a20');
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = grd; g.fill();
    g.save(); g.clip();
    /* 貼り重ねたクラフト紙の帯 */
    g.rotate(-0.35);
    g.strokeStyle = 'rgba(64,38,14,0.3)'; g.lineWidth = r * 0.02;
    var ph = [0.16, 0.4, 0.64, 0.86];
    for (var i = 0; i < ph.length; i++) { g.beginPath(); g.ellipse(0, 0, r * ph[i], r, 0, 0, TAU); g.stroke(); }
    g.strokeStyle = 'rgba(255,236,200,0.12)'; g.lineWidth = r * 0.012;
    for (i = 0; i < ph.length; i++) { g.beginPath(); g.ellipse(r * 0.015, 0, r * ph[i], r, 0, 0, TAU); g.stroke(); }
    g.rotate(0.35);
    for (i = 0; i < 90; i++) {
      var a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
      g.fillStyle = rnd() < 0.5 ? 'rgba(60,36,14,0.1)' : 'rgba(255,240,210,0.07)';
      g.fillRect(Math.cos(a) * d, Math.sin(a) * d, r * 0.05 * rnd() + 0.5, r * 0.012 + 0.4);
    }
    g.restore();
    /* 色を示すラベル紙 */
    var cols = def.label;
    g.save(); g.translate(r * 0.24, r * 0.3); g.rotate(0.12);
    g.fillStyle = 'rgba(250,244,232,0.94)';
    var lw = r * 0.5, lh = r * 0.34;
    g.fillRect(-lw / 2, -lh / 2, lw, lh);
    for (i = 0; i < cols.length; i++) {
      g.fillStyle = css(mix(cols[i], [40, 30, 30], 0.12));
      g.beginPath(); g.arc(-lw / 2 + lw * (i + 0.5) / cols.length, 0, Math.min(lh * 0.3, lw / cols.length * 0.36), 0, TAU); g.fill();
    }
    g.restore();
    g.strokeStyle = 'rgba(30,18,8,0.55)'; g.lineWidth = r * 0.035;
    g.beginPath(); g.arc(0, 0, r * 0.985, 0, TAU); g.stroke();
    if (def.deco) decorate(g, r, def.deco);
  }

  /* 特別な玉の見た目（きょうの玉のリボン、金・虹・月の玉の紙） */
  function decorate(g, r, deco) {
    var i;
    g.save();
    g.beginPath(); g.arc(0, 0, r * 0.97, 0, TAU); g.clip();
    if (deco === 'golden') {
      var gg = g.createLinearGradient(-r, -r, r, r);
      gg.addColorStop(0, 'rgba(255,236,150,0.75)'); gg.addColorStop(0.5, 'rgba(230,170,40,0.6)'); gg.addColorStop(1, 'rgba(150,90,10,0.7)');
      g.fillStyle = gg; g.fillRect(-r, -r, 2 * r, 2 * r);
      g.fillStyle = 'rgba(255,255,230,0.5)';
      g.beginPath(); g.ellipse(-r * 0.35, -r * 0.4, r * 0.3, r * 0.14, -0.6, 0, TAU); g.fill();
    } else if (deco === 'rainbow') {
      var rb = [C.RED, C.ORANGE, C.YELLOW, C.GREEN, C.AQUA, C.PURPLE];
      g.lineWidth = r * 0.12;
      for (i = 0; i < rb.length; i++) {
        g.strokeStyle = css(rb[i], 0.55);
        g.beginPath(); g.arc(0, r * 0.9, r * (1.4 - i * 0.12), Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      }
    } else if (deco === 'moon') {
      g.fillStyle = 'rgba(210,220,245,0.5)'; g.fillRect(-r, -r, 2 * r, 2 * r);
      g.fillStyle = 'rgba(255,250,215,0.95)';
      g.beginPath(); g.arc(-r * 0.3, -r * 0.25, r * 0.3, 0, TAU); g.fill();
      g.fillStyle = 'rgba(190,200,230,0.95)';
      g.beginPath(); g.arc(-r * 0.18, -r * 0.33, r * 0.27, 0, TAU); g.fill();
    } else if (deco === 'ribbon') {
      g.fillStyle = 'rgba(255,120,170,0.85)';
      g.save(); g.rotate(-0.5); g.fillRect(-r * 1.2, -r * 0.1, r * 2.4, r * 0.2); g.restore();
    }
    g.restore();
    if (deco === 'ribbon') {
      /* 結んだリボン */
      g.save(); g.translate(-r * 0.62, -r * 0.6); g.rotate(-0.5);
      g.fillStyle = '#ff7ab0'; g.strokeStyle = 'rgba(120,30,60,0.6)'; g.lineWidth = r * 0.02;
      for (i = -1; i <= 1; i += 2) {
        g.beginPath(); g.moveTo(0, 0);
        g.bezierCurveTo(i * r * 0.35, -r * 0.3, i * r * 0.45, r * 0.18, 0, 0);
        g.fill(); g.stroke();
      }
      g.beginPath(); g.arc(0, 0, r * 0.07, 0, TAU); g.fillStyle = '#ffa6cc'; g.fill();
      g.restore();
    }
  }

  function heartPath(g, x, y, s) {
    g.beginPath();
    g.moveTo(x, y + s * 0.9);
    g.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.8, y - s * 1.3, x, y - s * 0.45);
    g.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
    g.closePath();
  }
  SH.heartPath = heartPath;
  function drawGrain(g, x, y, rad, cols, hs, tw) {
    if (hs) {
      /* ハートの星：つぶがハートの形 */
      var c0 = cols[cols.length - 1], s = rad * 0.95;
      var hg = g.createRadialGradient(x - s * 0.3, y - s * 0.4, s * 0.05, x, y, s * 1.3);
      hg.addColorStop(0, css(mix(c0, [255, 255, 255], 0.55))); hg.addColorStop(1, css(mix(c0, [0, 0, 0], 0.3)));
      heartPath(g, x, y + s * 0.15, s);
      g.fillStyle = hg; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(0.5, rad * 0.08); g.stroke();
      return;
    }
    var n = cols.length, fr = n === 1 ? [1] : (n === 2 ? [1, 0.58] : [1, 0.68, 0.36]);
    for (var i = 0; i < n; i++) {
      var c = cols[i], rr = rad * fr[i];
      var gd = g.createRadialGradient(x - rr * 0.3, y - rr * 0.35, rr * 0.05, x, y, rr);
      gd.addColorStop(0, css(mix(c, [255, 255, 255], 0.45)));
      gd.addColorStop(0.6, css(mix(c, [0, 0, 0], 0.08)));
      gd.addColorStop(1, css(mix(c, [0, 0, 0], 0.38)));
      g.fillStyle = gd;
      g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = Math.max(0.6, rad * 0.1);
    g.beginPath(); g.arc(x, y, rad, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.arc(x - rad * 0.32, y - rad * 0.36, rad * 0.2, 0, TAU); g.fill();
    if (tw) {
      /* 銀のきらきら：つぶに小さな光の十字 */
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(0.5, rad * 0.12);
      g.beginPath(); g.moveTo(x + rad * 0.1, y - rad * 0.75); g.lineTo(x + rad * 0.1, y + rad * 0.55);
      g.moveTo(x - rad * 0.5, y - rad * 0.1); g.lineTo(x + rad * 0.7, y - rad * 0.1); g.stroke();
    }
  }

  function drawCut(g, r, def, grains) {
    var rnd = HB.rng(31337), i;
    drawFuse(g, r, false);
    /* 玉皮（紙を何重にも貼った殻） */
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = '#c7a473'; g.fill();
    g.strokeStyle = 'rgba(96,64,30,0.5)'; g.lineWidth = Math.max(0.6, r * 0.012);
    for (i = 1; i <= 3; i++) { g.beginPath(); g.arc(0, 0, r * (1 - 0.034 * i), 0, TAU); g.stroke(); }
    g.strokeStyle = 'rgba(30,18,8,0.6)'; g.lineWidth = r * 0.03;
    g.beginPath(); g.arc(0, 0, r * 0.985, 0, TAU); g.stroke();
    /* 割薬（中心で爆ぜて星を外へ押し出す火薬） */
    var ri = r * 0.865;
    var cg = g.createRadialGradient(0, 0, ri * 0.2, 0, 0, ri);
    cg.addColorStop(0, '#232127'); cg.addColorStop(1, '#0f0e12');
    g.beginPath(); g.arc(0, 0, ri, 0, TAU); g.fillStyle = cg; g.fill();
    g.save(); g.clip();
    for (i = 0; i < 300; i++) {
      var a = rnd() * TAU, d = Math.sqrt(rnd()) * ri, s = r * (0.012 + rnd() * 0.022);
      var t = rnd();
      g.fillStyle = t < 0.4 ? '#34313a' : (t < 0.8 ? '#08080a' : '#4a4338');
      g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, s, 0, TAU); g.fill();
    }
    /* 殻の内側の影（くぼんで見えるように） */
    var sg = g.createRadialGradient(0, 0, ri * 0.72, 0, 0, ri);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = sg; g.fillRect(-r, -r, 2 * r, 2 * r);
    g.restore();
    /* 芯を分ける紙 */
    var dv = grains.dividers || [];
    for (i = 0; i < dv.length; i++) {
      g.strokeStyle = '#b8966a'; g.lineWidth = r * 0.03;
      g.beginPath(); g.arc(0, 0, r * dv[i], 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(60,40,20,0.6)'; g.lineWidth = Math.max(0.5, r * 0.008);
      g.beginPath(); g.arc(0, 0, r * dv[i], 0, TAU); g.stroke();
    }
    /* 導火線は中心まで */
    g.save();
    g.beginPath(); g.rect(-r, -r * 0.97, 2 * r, r * 0.97); g.clip();
    g.strokeStyle = '#7c6240'; g.lineWidth = r * 0.075; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(0, -r); g.lineTo(0, 0); g.stroke();
    g.strokeStyle = '#b89a6c'; g.lineWidth = r * 0.042;
    g.beginPath(); g.moveTo(0, -r); g.lineTo(0, 0); g.stroke();
    g.restore();
    /* 星 */
    for (i = 0; i < grains.length; i++) {
      var gr = grains[i];
      if (gr.mini) {
        /* 千輪の小玉：小さな玉の中にも星 */
        g.fillStyle = '#c7a473';
        g.beginPath(); g.arc(gr.x * r, gr.y * r, gr.r * r, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(30,18,8,0.6)'; g.lineWidth = r * 0.015; g.stroke();
        g.fillStyle = '#141318';
        g.beginPath(); g.arc(gr.x * r, gr.y * r, gr.r * r * 0.8, 0, TAU); g.fill();
        for (var m = 0; m < 6; m++) {
          var ma = m / 6 * TAU + i;
          drawGrain(g, (gr.x + Math.cos(ma) * gr.r * 0.5) * r, (gr.y + Math.sin(ma) * gr.r * 0.5) * r, gr.r * r * 0.22, gr.cols);
        }
      } else {
        drawGrain(g, gr.x * r, gr.y * r, gr.r * r, gr.cols, gr.hs, gr.tw);
      }
    }
  }

  /* 光のにじみ用スプライト（色ごとにキャッシュ） */
  var glowCache = {};
  SH.glowSprite = function (c) {
    var key = (c[0] | 0) + '_' + (c[1] | 0) + '_' + (c[2] | 0);
    if (glowCache[key]) return glowCache[key];
    var n = 48, cv = HB.canvas(n, n), g = cv.getContext('2d');
    var gd = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gd.addColorStop(0, css(mix(c, [255, 255, 255], 0.5), 0.9));
    gd.addColorStop(0.25, css(c, 0.5));
    gd.addColorStop(1, css(c, 0));
    g.fillStyle = gd; g.fillRect(0, 0, n, n);
    return (glowCache[key] = cv);
  };

  var artClosed = null, artCut = null;
  SH.buildArt = function (def, U, S) {
    var r = def.size.ball * U;
    var half = r * 1.42, px = Math.ceil(half * 2 * S);
    var grains = grainList(def);
    /* ラベルの色＝星の最後の色 */
    var label = [], seen = {};
    for (var i = 0; i < grains.length && label.length < 4; i++) {
      var c = grains[i].cols[grains[i].cols.length - 1], k = c.join(',');
      if (!seen[k]) { seen[k] = 1; label.push(c); }
    }
    def.label = label;
    /* 玉の絵は2枚のキャンバスを使い回す（玉ごとに作り直さない） */
    if (!artClosed) { artClosed = HB.canvas(px, px); artCut = HB.canvas(px, px); }
    var closed = artClosed, cut = artCut;
    closed.width = cut.width = px; closed.height = cut.height = px;   /* 大きさを入れ直すと中身も消える */
    var g = closed.getContext('2d');
    g.setTransform(S, 0, 0, S, 0, 0); g.translate(half, half); drawClosed(g, r, def);
    g = cut.getContext('2d');
    g.setTransform(S, 0, 0, S, 0, 0); g.translate(half, half); drawCut(g, r, def, grains);
    var glows = [];
    for (i = 0; i < grains.length; i++) {
      var gr = grains[i];
      glows.push({ x: gr.x, y: gr.y, r: gr.r, spr: SH.glowSprite(gr.cols[gr.cols.length - 1]) });
    }
    return { r: r, half: half, closed: closed, cut: cut, glows: glows };
  };

  /* ============ 案1：つめた星から玉をつくる／花の情報／特別な玉 ============ */
  SH.LY = LY; SH.shapeLayer = shapeLayer; SH.SIZE = SIZE; SH.GOLDTAIL = GOLDTAIL;
  /* 小皿の6色（色の系統）。0 ピンク 1 きいろ 2 みずいろ 3 あか 4 みどり 5 むらさき（6 は金） */
  var FAMC = SH.FAMC = [C.PINK, C.YELLOW, C.AQUA, C.RED, C.GREEN, C.PURPLE];
  SH.SHAPE_LIST = ['round', 'heart', 'star', 'cat', 'butterfly', 'smile', 'rabbit'];
  function famOf(c) {
    if (c === C.PINK) return 0;
    if (c === C.YELLOW || c === C.LEMON) return 1;
    if (c === C.AQUA || c === C.BLUE) return 2;
    if (c === C.RED || c === C.ORANGE) return 3;
    if (c === C.GREEN) return 4;
    if (c === C.PURPLE) return 5;
    return -1;
  }
  SH.famOf = famOf;
  function contrast(c) { return c === C.AQUA ? C.PINK : C.AQUA; }
  /* 形ごとの色の割りあて（0番が形の線、ほかは目・鼻など） */
  function shapeColors(shape, seq, c1, c3) {
    if (shape === 'smile') return { gseq: [seq, [[0, c3 || contrast(c1)]], [[0, c3 || C.PINK]]] };
    if (shape === 'cat') return { gseq: [seq, [[0, c3 || C.GREEN]], [[0, C.PINK]], [[0, C.WHITE]]] };
    if (shape === 'butterfly') return { gseq: [seq, [[0, c3 || contrast(c1)]], [[0, C.YELLOW]]] };
    if (shape === 'rabbit') return { gseq: [seq, [[0, c3 || C.PINK]], [[0, C.PINK]]] };
    return { seq: seq };
  }
  function shapeCore(c, n) {
    return LY({ n: n, spread: 0.28, k1: 2.3, k2: 0, calibT: 2.2, life: 2.3, lifeVar: 0.02, grav: 0.8, size: 2.0, glow: 0.7, seq: [[0, c]] });
  }
  var SZN = ['M', 'L', 'XL'];
  /* rc = { c:[開く色, 変わる色, 芯の色], sz:0〜2, gold:0〜2, silver, heart, shape }。mlv＝同じ玉を上げた回数（名人の玉） */
  SH.fromRecipe = function (rc, mlv) {
    mlv = mlv || 0;
    var cs = rc.c && rc.c.length ? rc.c : [0];
    var c1 = FAMC[cs[0]], c2 = cs.length > 1 ? FAMC[cs[1]] : null, c3 = cs.length > 2 ? FAMC[cs[2]] : null;
    var sz = Math.max(0, Math.min(2, rc.sz | 0)), shape = rc.shape || 'round', gold = rc.gold || 0, layers = [];
    var seq = c2 ? [[0, c1], [0.5, c2]] : [[0, c1]];
    if (shape === 'round' || !SHAPES[shape]) {
      var n = [190, 250, 310][sz], life = [2.6, 2.9, 3.2][sz], o;
      if (gold >= 2) {
        /* しだれ：金で長く垂れて、先が自分の色に */
        o = LY({
          n: Math.round(n * 0.8), life: life + 1.2, lifeVar: 0.16, fade: 1.0, k1: 0.72, k2: 1.6, grav: 1.3, calibT: 1.9, size: 1.6, bright: 0.9, glow: 0.45,
          tail: { c: [255, 172, 84], a: 0.6, w: 1.25, tau: 1.0 }, sparks: 3.2, seq: c2 ? [[0, C.GOLD], [0.45, c1], [0.75, c2]] : [[0, C.GOLD], [0.5, c1]]
        });
      } else {
        o = LY({ n: n, life: life, size: 2.2, glow: 0.6, seq: seq, tail: gold ? GOLDTAIL : null, sparks: gold ? 1.2 : 0 });
      }
      if (rc.silver) { o.twinkle = 1; o.lifeVar = 0.25; o.fade = 0.5; }
      if (rc.heart) { o.heartStar = 1; o.size = 2.3; o.n = Math.round(o.n * 0.62); }
      layers.push(o);
      if (mlv >= 10) layers.push(LY({ n: Math.round(n * 0.36), spread: 0.66, life: life - 0.2, size: 2.0, seq: [[0, c2 || c1]] }));
      if (c3) layers.push(LY({ n: [60, 76, 90][sz], spread: 0.4, life: life - 0.5, size: 2.0, seq: [[0, c3]] }));
      if (mlv >= 5) layers.push(LY({ n: 44, spread: 0.22, life: life - 0.7, size: 1.9, seq: [[0, c3 ? C.WHITE : (c2 || C.WHITE)]] }));
    } else {
      var o2 = shapeLayer(shape, shapeColors(shape, seq, c1, c3));
      if (gold >= 2) { o2.tail = { c: [255, 172, 84], a: 0.55, w: 1.2, tau: 1.0 }; o2.gold = 1; o2.life += 1.0; o2.fade = 0.9; o2.grav = 1.1; o2.sparks = 2.0; }
      else if (gold) o2.sparks = 1.6;
      if (rc.silver) o2.twinkle = 1;
      if (rc.heart) o2.heartStar = 1;
      if (mlv >= 10) o2.size *= 1.15;
      layers.push(o2);
      if (c3 && (shape === 'heart' || shape === 'star')) layers.push(shapeCore(c3, 40));
      else if (mlv >= 5) layers.push(shapeCore(C.WHITE, 30));
    }
    var def = { rise: { tail: gold ? 0 : 1, whistle: sz === 2 }, boom: [0.6, 0.8, 1.0][sz], crackle: gold >= 2 ? 0.9 : (rc.silver ? 0.3 : 0), layers: layers };
    def.id = 'craft'; def.sizeName = SZN[sz]; def.size = SIZE[def.sizeName]; def.recipe = rc; def.mlv = mlv;
    return def;
  };

  /* 花の情報：どの色の系統を含むか、いちばんの色、形、金・銀・ハート・大玉か */
  SH.info = function (def) {
    var fams = 0, main = null, shape = 'round', gold = false, silver = false, heart = false, i, j;
    function scan(seq) { for (var k = 0; k < seq.length; k++) { var f = famOf(seq[k][1]); if (f >= 0) fams |= 1 << f; } }
    function lastCol(seq) { for (var k = seq.length - 1; k > 0; k--) if (seq[k][1] !== C.WHITE) return seq[k][1]; return seq[0][1]; }
    var ls = def.layers || [];
    for (i = 0; i < ls.length; i++) {
      var ly = ls[i];
      if (ly.kind === 'shape' && shape === 'round') shape = ly.shape;
      if (ly.gseq) { for (j = 0; j < ly.gseq.length; j++) scan(ly.gseq[j]); } else scan(ly.seq);
      if (!main) main = ly.gseq ? lastCol(ly.gseq[0]) : lastCol(ly.seq);
      if (ly.tail) gold = true;
      if (ly.twinkle) silver = true;
      if (ly.heartStar) heart = true;
    }
    if (def.senrin) {
      for (i = 0; i < def.senrin.colors.length; i++) { var f0 = famOf(def.senrin.colors[i]); if (f0 >= 0) fams |= 1 << f0; }
      main = def.senrin.colors[0];
    }
    var mf = main ? famOf(main) : -1;
    if (mf < 0 && main !== C.GOLD) { for (i = 0; i < 6; i++) if (fams & (1 << i)) { mf = i; break; } }
    if (mf < 0) mf = 6;
    return {
      fams: fams, mainFam: mf, mainCol: mf < 6 ? FAMC[mf] : C.GOLD, shape: shape, shapeIdx: Math.max(0, SH.SHAPE_LIST.indexOf(shape)),
      gold: gold, silver: silver, heart: heart, big: def.sizeName === 'XL', id: def.id
    };
  };

  /* 特別な玉：きょうの玉・にじの玉・月見の玉・金の玉 */
  SH.special = function (name, seed) {
    var def, i;
    if (name === 'today') {
      var rnd = HB.rng((seed | 0) * 7919 + 17), a = (rnd() * 6) | 0, b = (a + 1 + ((rnd() * 5) | 0)) % 6, c = (b + 1 + ((rnd() * 4) | 0)) % 6;
      if (c === a) c = (c + 1) % 6;
      def = SH.fromRecipe({ c: [a, b, c], sz: 2, gold: 1, silver: 0, heart: 0, shape: 'round' }, 0);
      def.deco = 'ribbon';
    } else if (name === 'rainbow') {
      var RB = [C.RED, C.ORANGE, C.YELLOW, C.GREEN, C.AQUA, C.BLUE, C.PURPLE, C.PINK], gs = [];
      for (i = 0; i < 8; i++) gs.push([[0, RB[i]]]);
      def = {
        rise: { tail: 1, whistle: true }, boom: 0.9, crackle: 0.3,
        layers: [LY({ kind: 'sector', n: 280, groups: 8, life: 3.0, size: 2.4, glow: 0.75, gseq: gs }), LY({ n: 70, spread: 0.38, life: 2.4, twinkle: 1, seq: [[0, C.WHITE]] })]
      };
      def.sizeName = 'XL'; def.deco = 'rainbow';
    } else if (name === 'moon') {
      var rab = shapeLayer('rabbit', { gseq: [[[0, C.WHITE], [0.6, C.SILVER]], [[0, C.PINK]], [[0, C.PINK]]] });
      def = {
        rise: { tail: 0, whistle: true }, boom: 0.95, crackle: 0.7,
        layers: [rab, LY({
          n: 170, spread: 1.15, life: 4.0, lifeVar: 0.15, fade: 1.0, k1: 0.72, k2: 1.6, grav: 1.25, calibT: 1.9, size: 1.5, bright: 0.85, glow: 0.4,
          tail: { c: [255, 196, 120], a: 0.5, w: 1.2, tau: 1.0 }, sparks: 2.5, seq: [[0, C.GOLD]]
        })]
      };
      def.sizeName = 'XL'; def.deco = 'moon';
    } else {
      def = {
        rise: { tail: 0, whistle: true }, boom: 1, crackle: 1,
        layers: [
          LY({ n: 260, life: 4.6, lifeVar: 0.16, fade: 1.0, k1: 0.72, k2: 1.6, grav: 1.3, calibT: 1.9, size: 1.6, bright: 0.9, glow: 0.45, tail: { c: [255, 180, 90], a: 0.65, w: 1.3, tau: 1.0 }, sparks: 4.5, seq: [[0, C.GOLD]] }),
          LY({ n: 120, spread: 0.7, life: 3.6, lifeVar: 0.3, fade: 0.5, k1: 1.0, k2: 2.0, grav: 0.8, size: 2.4, glow: 0.5, twinkle: 1, seq: [[0, C.GOLD], [0.2, C.SILVER]] }),
          LY({ n: 60, spread: 0.32, life: 2.6, size: 2.2, seq: [[0, C.WHITE], [0.4, C.GOLD]] })
        ]
      };
      def.sizeName = 'XL'; def.deco = 'golden'; name = 'golden';
    }
    def.id = name; def.special = name; def.size = SIZE[def.sizeName];
    return def;
  };

  /* しめのスターマインの1発 */
  SH.finalePiece = function (o) {
    var layers, sz = 'M';
    if (o.big) {
      layers = [
        LY({ n: 300, life: 3.3, tail: GOLDTAIL, sparks: 1.3, seq: [[0, C.GOLD], [0.5, o.c1], [0.8, o.c2]] }),
        LY({ n: 100, spread: 0.55, life: 2.7, seq: [[0, o.c2]] }),
        LY({ n: 50, spread: 0.3, life: 2.4, seq: [[0, o.c3 || C.WHITE]] })
      ];
      sz = 'XL';
    } else if (o.shape) {
      layers = [shapeLayer(o.shape, shapeColors(o.shape, [[0, o.c1]], o.c1, o.c2))];
    } else {
      layers = [LY({
        n: 120, life: 2.4, size: 2.1, glow: 0.7, tail: o.gold ? { c: C.GOLDT, a: 0.4, w: 1.1 } : null, sparks: o.gold ? 0.8 : 0,
        seq: o.c2 ? [[0, o.c1], [0.55, o.c2]] : [[0, o.c1]]
      })];
    }
    var def = { rise: { tail: o.gold ? 0 : 1 }, boom: o.big ? 1 : 0.5, layers: layers, id: 'finale' };
    def.sizeName = sz; def.size = SIZE[sz];
    return def;
  };
  /* 三つ星のおまけの花 */
  SH.bonus = function (col) {
    var def = {
      rise: { tail: 1 }, boom: 0.5,
      layers: [LY({ n: 140, life: 2.5, size: 2.1, glow: 0.7, seq: [[0, col], [0.85, C.WHITE]] }), LY({ n: 36, spread: 0.3, life: 2.2, twinkle: 1, seq: [[0, C.WHITE]] })]
    };
    def.id = 'bonus'; def.sizeName = 'M'; def.size = SIZE.M;
    return def;
  };

  /* もとの15種 */
  SH.typeIds = TYPES.map(function (t) { return t.id; });
  SH.make = function (id, v) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) {
      var t = TYPES[i], def = t.make(v || 0);
      def.id = t.id; def.size = SIZE[t.size]; def.sizeName = t.size;
      return def;
    }
    return null;
  };
  var tcol = {};
  SH.typeColor = function (id) {
    if (!tcol[id]) { var d = SH.make(id, 0); tcol[id] = d ? SH.info(d).mainCol : C.GOLD; }
    return tcol[id];
  };
  SH.getSeq = function () { return seqI; };
  SH.setSeq = function (n) { seqI = Math.max(0, n | 0); };
})();
