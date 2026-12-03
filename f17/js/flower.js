/* アサガオ — 花（つぼみ → 開く → しぼむ）を小さな3Dの面で組み立てて絵にする
   ろうと形の花びら・5本の曜（すじ）・白いのど・ねじれたつぼみ・がく */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, cam = AG.cam;
  var TAU = U.TAU, PI = Math.PI;

  /* 花の色（青・紫・桃・赤・白） */
  var COLORS = AG.FLOWER_COLORS = [
    { limb: [58, 96, 226], deep: [36, 58, 182], wilt: [176, 70, 150], stem: [128, 92, 86], seedBag: [70, 110, 220] },
    { limb: [126, 58, 198], deep: [88, 32, 156], wilt: [150, 50, 130], stem: [128, 84, 96], seedBag: [130, 70, 200] },
    { limb: [242, 112, 172], deep: [220, 70, 140], wilt: [190, 70, 120], stem: [126, 104, 76], seedBag: [240, 120, 175] },
    { limb: [206, 28, 72], deep: [158, 12, 52], wilt: [130, 20, 60], stem: [126, 84, 70], seedBag: [205, 40, 80] },
    { limb: [244, 246, 248], deep: [228, 232, 238], wilt: [214, 206, 200], stem: [104, 128, 70], seedBag: [240, 240, 236] }
  ];

  var VS = [0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.41, 0.45, 0.48, 0.51, 0.54, 0.575, 0.61, 0.65, 0.7, 0.755, 0.81, 0.865, 0.92, 0.965, 1.0];

  function smooth(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }

  /* 形：局所座標（軸方向 z, 半径 r, 角 psi） */
  function shape(u, v, st, out) {
    var t = st.t, w = st.w, e = st.e, b = st.b;
    /* 開いた形 */
    var ro, zo;
    if (v <= 0.5) { var q0 = v / 0.5; ro = 0.2 + 0.98 * Math.pow(q0, 1.9); zo = 4.0 * q0; }
    else {
      var q = (v - 0.5) / 0.5, sq = Math.sin(q * PI / 2);
      ro = 1.18 + (st.R - 1.18) * Math.pow(sq, 0.82);
      ro *= 1 + 0.03 * Math.cos(5 * u) * q * q;
      zo = 4.0 + 1.25 * Math.pow(sq, 0.55) + 0.25 * q * q + 0.06 * q * q * Math.cos(5 * u + 3.14);
    }
    /* つぼみの形（細長いつむ形、5つのひだ、ねじれ） */
    var Lb = 5.0 * (1 + 0.28 * e) * (0.2 + 0.8 * b);
    var rb = (0.19 + 0.44 * Math.sin(PI * Math.pow(v, 1.3))) * (1 + 0.25 * e) * (0.35 + 0.65 * b);
    var zb = v * Lb;
    var fold = 0.5 - 0.5 * Math.cos(5 * u); fold = fold * fold;
    var limbW = smooth((v - 0.38) / 0.34);
    var twB = 1.15 * PI * smooth((v - 0.3) / 0.7) * (1 - 0.25 * e);
    /* 開く：筒が先にゆるみ、あとから縁が広がる */
    var a = smooth(t / 0.55), bb = smooth((t - 0.22) / 0.78);
    var m = a + (bb - a) * limbW;
    var r = rb + (ro - rb) * m, z = zb + (zo - zb) * m;
    var foldAmt = (1 - bb) * (0.55 * limbW + 0.08);
    var tw = twB * (1 - a * 0.75 - bb * 0.25);
    /* しぼむ：縁が内へ巻きこみ、ねじれながら閉じる */
    if (w > 0) {
      var q2 = smooth((v - 0.42) / 0.58);
      r *= 1 - w * (0.72 * q2 + 0.12);
      z -= w * q2 * (1.6 + 0.3 * Math.sin(3 * u));
      foldAmt += w * 0.55 * q2;
      tw += -0.55 * PI * w * q2;
      r *= 1 + w * 0.06 * Math.sin(7 * u + v * 9);
    }
    r *= 1 - foldAmt * fold;
    out.r = r; out.z = z; out.psi = u + tw;
    out.fold = fold; out.foldAmt = foldAmt;
  }

  /* 色：内側 / 外側 */
  function colorIn(u, v, st) {
    var C = st.C, limb = C.limb, q = v <= 0.5 ? 0 : (v - 0.5) / 0.5;
    var throatW = [252, 252, 245], deepIn = [222, 234, 186];
    var col = v < 0.32 ? U.mix(deepIn, throatW, smooth(v / 0.32)) : throatW;
    var d = Math.abs(((5 * u / TAU) % 1 + 1) % 1 - 0.5); /* 0.5 = 曜（すじ）の上 */
    var rayN = smooth((d - 0.41) / 0.09), rayW = smooth((d - 0.26) / 0.24);
    /* 白いのどは曜にそって少しだけ星形にのびる（やわらかく） */
    var tr = smooth((v - 0.47 - 0.05 * rayW) / 0.11);
    var lc = U.mix(limb, C.deep, 0.05 + 0.24 * q * q);
    /* のどの近くは花びらが薄く、光が透けて淡い */
    lc = U.mix(lc, U.mix(limb, [255, 255, 255], 0.3), (1 - smooth(q / 0.22)) * 0.3);
    /* 曜：ごく細い明るいすじ（外へ行くほど消える） */
    lc = U.mix(lc, U.mix(limb, [255, 252, 255], 0.4), rayN * 0.2 * (1 - 0.75 * q));
    /* 細い縦じわ（ごく弱く） */
    lc = U.mul(lc, 0.988 + 0.012 * Math.cos(u * 22 + v * 3));
    if (st.variety === 1) lc = U.mix(lc, [252, 252, 252], smooth((q - 0.74) / 0.12));
    if (st.variety === 2) { var sn = U.noise1(u * 7.5 + 3, st.seed); lc = U.mix(lc, [252, 250, 252], smooth((sn - 0.62) / 0.1) * (0.4 + 0.6 * q)); }
    col = U.mix(col, lc, tr);
    if (st.w > 0) col = U.mix(col, U.mix(C.wilt, col, 0.25), st.w * smooth((v - 0.3) / 0.3) * 0.9);
    return col;
  }
  function colorOut(u, v, st) {
    var C = st.C, limb = C.limb;
    var d = Math.abs(((5 * u / TAU) % 1 + 1) % 1 - 0.5);
    var ray = smooth((d - 0.36) / 0.12);
    var tubeOut = [232, 238, 222], ribCol = [214, 232, 196];
    var mem = U.mix(limb, [255, 255, 255], 0.42);
    var tr = smooth((v - 0.42) / 0.3);
    var col = U.mix(tubeOut, mem, tr * (1 - ray * 0.85));
    col = U.mix(col, ribCol, ray * 0.7);
    /* 小さなつぼみは緑 */
    var gr = 1 - smooth((st.b - 0.25) / 0.5);
    if (gr > 0) col = U.mix(col, [120, 168, 80], gr * 0.85);
    /* 夜のつぼみは色が濃くなる */
    if (st.e > 0 && st.t < 0.3) col = U.mix(col, limb, st.e * 0.35 * (1 - ray));
    if (st.w > 0) col = U.mix(col, C.wilt, st.w * 0.6 * smooth((v - 0.3) / 0.3));
    return col;
  }

  var tmp = {};
  var Fl = AG.flowerMesh = {
    COLORS: COLORS,
    /* st: {t,w,e,b,C,variety,seed,R,ph}, axis: 世界の向き, k: 絵の倍率 px/cm, NU: 周の分割 */
    render: function (st, axis, k, NU, canvas) {
      var L = AG.light.L, Vw = AG.light.Vw, cosT = cam.cosT, sinT = cam.sinT;
      var a = axis, e1 = U.cross3(a, { x: 0, y: 1, z: 0 });
      if (e1.x * e1.x + e1.y * e1.y + e1.z * e1.z < 0.01) e1 = { x: 1, y: 0, z: 0 };
      U.norm3(e1); var e2 = U.cross3(a, e1);
      var NV = VS.length, i, j, n = NU * NV;
      var X = new Float32Array(n), Y = new Float32Array(n), D = new Float32Array(n);
      var WX = new Float32Array(n), WY = new Float32Array(n), WZ = new Float32Array(n);
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (j = 0; j < NV; j++) {
        for (i = 0; i < NU; i++) {
          var u = i / NU * TAU;
          shape(u, VS[j], st, tmp);
          var cr = Math.cos(tmp.psi) * tmp.r, sr = Math.sin(tmp.psi) * tmp.r;
          var wx = e1.x * cr + e2.x * sr + a.x * tmp.z;
          var wy = e1.y * cr + e2.y * sr + a.y * tmp.z;
          var wz = e1.z * cr + e2.z * sr + a.z * tmp.z;
          var id = j * NU + i;
          WX[id] = wx; WY[id] = wy; WZ[id] = wz;
          var sx = wx * k, sy = -(wy * cosT - wz * sinT) * k;
          X[id] = sx; Y[id] = sy; D[id] = wz * cosT + wy * sinT;
          if (sx < minx) minx = sx; if (sx > maxx) maxx = sx; if (sy < miny) miny = sy; if (sy > maxy) maxy = sy;
        }
      }
      /* 頂点の法線（となり同士の差から：面の境目が目立たないように） */
      var NX = new Float32Array(n), NY = new Float32Array(n), NZ = new Float32Array(n);
      for (j = 0; j < NV; j++) {
        var jp = Math.min(NV - 1, j + 1), jm = Math.max(0, j - 1);
        for (i = 0; i < NU; i++) {
          var ip = (i + 1) % NU, im = (i + NU - 1) % NU, c0 = j * NU;
          var dux = WX[c0 + ip] - WX[c0 + im], duy = WY[c0 + ip] - WY[c0 + im], duz = WZ[c0 + ip] - WZ[c0 + im];
          var dvx = WX[jp * NU + i] - WX[jm * NU + i], dvy = WY[jp * NU + i] - WY[jm * NU + i], dvz = WZ[jp * NU + i] - WZ[jm * NU + i];
          var nnx = duy * dvz - duz * dvy, nny = duz * dvx - dux * dvz, nnz = dux * dvy - duy * dvx;
          var nnl = Math.sqrt(nnx * nnx + nny * nny + nnz * nnz) || 1;
          NX[c0 + i] = nnx / nnl; NY[c0 + i] = nny / nnl; NZ[c0 + i] = nnz / nnl;
        }
      }
      /* がく（5枚、細長く先が反り返る） */
      var sep = [], si, sj, SN = 4;
      var sepLen = 2.1 * (0.5 + 0.5 * Math.min(1, st.b * 1.6 + 0.2));
      for (si = 0; si < 5; si++) {
        var ps = (si + 0.5) / 5 * TAU + 0.2;
        var row = [];
        for (sj = 0; sj <= SN; sj++) {
          var s = sj / SN, wdt = 0.36 * Math.pow(1 - s, 0.6) + 0.02;
          var rr = 0.24 + 0.16 * s + (0.9 * st.t + 0.25) * s * s * s, zz = sepLen * s;
          for (var side = -1; side <= 1; side += 2) {
            var ang = ps + side * wdt;
            var cx2 = Math.cos(ang) * rr, sx2 = Math.sin(ang) * rr;
            var px = e1.x * cx2 + e2.x * sx2 + a.x * zz, py = e1.y * cx2 + e2.y * sx2 + a.y * zz, pz = e1.z * cx2 + e2.z * sx2 + a.z * zz;
            row.push([px * k, -(py * cosT - pz * sinT) * k, pz * cosT + py * sinT]);
          }
        }
        sep.push(row);
      }
      var pad = 4;
      minx = Math.min(minx, -2.6 * k) - pad; maxx = Math.max(maxx, 2.6 * k) + pad; miny = Math.min(miny, -2.6 * k) - pad; maxy = Math.max(maxy, 2.6 * k) + pad;
      var cw = Math.ceil(maxx - minx), ch = Math.ceil(maxy - miny);
      var c = canvas;
      if (!c || c.width < cw || c.height < ch || c.width > cw * 1.6 || c.height > ch * 1.6) c = U.makeCanvas(cw, ch);
      var x = c.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, c.width, c.height);
      var ox = -minx, oy = -miny;
      /* 面を集めて奥から順に */
      var quads = [];
      for (j = 0; j < NV - 1; j++) {
        for (i = 0; i < NU; i++) {
          var i2 = (i + 1) % NU;
          var a0 = j * NU + i, a1 = j * NU + i2, a2 = (j + 1) * NU + i2, a3 = (j + 1) * NU + i;
          quads.push({ d: (D[a0] + D[a1] + D[a2] + D[a3]) * 0.25, i: i, j: j, q: [a0, a1, a2, a3], s: -1 });
        }
      }
      for (si = 0; si < 5; si++) for (sj = 0; sj < SN; sj++) quads.push({ d: (sep[si][sj * 2][2] + sep[si][sj * 2 + 3][2]) * 0.5 - 0.02, s: si, j: sj });
      quads.sort(function (p, q) { return p.d - q.d; });
      var amb = 0.56, kd = 0.55, lamt = 1;
      for (var qi = 0; qi < quads.length; qi++) {
        var Q = quads[qi], col, col1 = null, xs, ys;
        if (Q.s >= 0) {
          var rw = sep[Q.s], A0 = rw[Q.j * 2], A1 = rw[Q.j * 2 + 1], A2 = rw[Q.j * 2 + 3], A3 = rw[Q.j * 2 + 2];
          var sh = 0.75 + 0.25 * (Q.j / SN);
          col = U.mul([86, 138, 58], sh * lamt);
          xs = [A0[0], A1[0], A2[0], A3[0]]; ys = [A0[1], A1[1], A2[1], A3[1]];
        } else {
          var q0 = Q.q[0], q1 = Q.q[1], q2 = Q.q[2], q3 = Q.q[3];
          /* 法線：4つの頂点の法線の平均（向きの判定は面そのものの法線で） */
          var ux = WX[q1] - WX[q0], uy = WY[q1] - WY[q0], uz = WZ[q1] - WZ[q0];
          var vx = WX[q3] - WX[q0], vy = WY[q3] - WY[q0], vz = WZ[q3] - WZ[q0];
          var fnx = uy * vz - uz * vy, fny = uz * vx - ux * vz, fnz = ux * vy - uy * vx;
          var facing = fnx * Vw.x + fny * Vw.y + fnz * Vw.z;
          var nx = NX[q0] + NX[q1] + NX[q2] + NX[q3], ny = NY[q0] + NY[q1] + NY[q2] + NY[q3], nz = NZ[q0] + NZ[q1] + NZ[q2] + NZ[q3];
          var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
          if (nx * fnx + ny * fny + nz * fnz < 0) { nx = -nx; ny = -ny; nz = -nz; }
          var uu = (Q.i + 0.5) / NU * TAU, vv = (VS[Q.j] + VS[Q.j + 1]) * 0.5;
          var outside = facing > 0;
          if (!outside) { nx = -nx; ny = -ny; nz = -nz; }
          var cf = outside ? colorOut : colorIn;
          var base0 = cf(uu, VS[Q.j], st), base1 = cf(uu, VS[Q.j + 1], st);
          var ld = nx * L.x + ny * L.y + nz * L.z;
          var dif = ld > 0 ? ld : 0, trn = ld < 0 ? -ld : 0;
          /* 筒の奥は暗い */
          var occ = outside ? 1 : 0.72 + 0.28 * smooth((vv - 0.04) / 0.4);
          var lum = (amb + kd * dif) * occ;
          /* のどの白は光を散らして明るい（奥ほど少し暗く、段がつかないよう なめらかに） */
          if (!outside && vv < 0.56) lum = U.lerp(lum, 0.66 + 0.3 * smooth(vv / 0.46) + 0.06 * dif, 1 - smooth((vv - 0.4) / 0.16));
          /* ビロードのようなつや */
          var hx = L.x + Vw.x, hy = L.y + Vw.y, hz = L.z + Vw.z, hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
          var spec = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl);
          spec = Math.pow(spec, 6) * (outside ? 9 : 11 * smooth((vv - 0.5) / 0.12)) * lamt;
          /* 薄い花びらは光を透かす */
          var kL = lum * lamt + trn * 0.42 * lamt * occ;
          col = [base0[0] * kL + spec, base0[1] * kL + spec, base0[2] * kL + spec];
          col1 = [base1[0] * kL + spec, base1[1] * kL + spec, base1[2] * kL + spec];
          var ids = Q.q;
          xs = [X[ids[0]], X[ids[1]], X[ids[2]], X[ids[3]]]; ys = [Y[ids[0]], Y[ids[1]], Y[ids[2]], Y[ids[3]]];
        }
        /* つなぎ目が見えないよう少し広げる */
        var mx = (xs[0] + xs[1] + xs[2] + xs[3]) * 0.25, my = (ys[0] + ys[1] + ys[2] + ys[3]) * 0.25;
        if (col1 && Math.abs(col1[0] - col[0]) + Math.abs(col1[1] - col[1]) + Math.abs(col1[2] - col[2]) > 10) {
          /* 色の変わり目は内側から外側へグラデーション（輪の段を出さない） */
          var gx0 = ox + (xs[0] + xs[1]) * 0.5, gy0 = oy + (ys[0] + ys[1]) * 0.5, gx1 = ox + (xs[2] + xs[3]) * 0.5, gy1 = oy + (ys[2] + ys[3]) * 0.5;
          if (Math.abs(gx1 - gx0) + Math.abs(gy1 - gy0) > 0.5) {
            var lg = x.createLinearGradient(gx0, gy0, gx1, gy1);
            lg.addColorStop(0, U.rgb(U.clampc(col))); lg.addColorStop(1, U.rgb(U.clampc(col1)));
            x.fillStyle = lg;
          } else x.fillStyle = U.rgb(U.clampc(col));
        } else x.fillStyle = U.rgb(U.clampc(col));
        col1 = null;
        x.beginPath();
        for (var p = 0; p < 4; p++) {
          var dx = xs[p] - mx, dy = ys[p] - my, dl = Math.sqrt(dx * dx + dy * dy) || 1, ex = 0.6 / dl;
          var X0 = ox + xs[p] + dx * ex, Y0 = oy + ys[p] + dy * ex;
          if (p === 0) x.moveTo(X0, Y0); else x.lineTo(X0, Y0);
        }
        x.closePath(); x.fill();
      }
      /* めしべ（のどの奥に白く） */
      if (st.t > 0.85 && st.w < 0.3) {
        var tipz = 3.8, px3 = a.x * tipz, py3 = a.y * tipz, pz3 = a.z * tipz;
        var facingAx = a.x * Vw.x + a.y * Vw.y + a.z * Vw.z;
        if (facingAx > 0.15) {
          x.fillStyle = 'rgba(255,255,250,0.9)';
          x.beginPath(); x.arc(ox + px3 * k, oy - (py3 * cosT - pz3 * sinT) * k, Math.max(1, 0.16 * k), 0, TAU); x.fill();
        }
      }
      return { c: c, ox: ox, oy: oy, k: k, w: cw, h: ch };
    }
  };
})(window);
