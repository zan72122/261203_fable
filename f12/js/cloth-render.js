/* パラバルーン — 布の描画（素の Canvas 2D）
 *
 * 子午線の鎖を 96 本の「たて帯」に展開し、帯ごとに線形グラデーションで塗る。
 *   ・面ごとの法線から 太陽光／空の光／布を透ける光／ナイロンのつや を計算
 *   ・周方向のたるみ（r < s）は実際の「ひだ」形状としてメッシュに入れる
 *   ・奥の帯から手前へ塗る（画家のアルゴリズム）。表・裏は別々の区間として塗る
 */
(function (g) {
  'use strict';
  var PB = g.PB;
  var NT = 96;                 // たて帯の数（子ども1人あたり3本、布1枚あたり4本）
  var GORE = 4;                // 帯何本で色が変わるか
  /* ナイロンの8色（赤 橙 黄 緑 水 青 紫 桃） */
  var PAL = [
    [232, 44, 52], [246, 132, 30], [253, 214, 44], [70, 184, 78],
    [70, 186, 232], [44, 96, 204], [142, 78, 196], [242, 110, 168]
  ];

  function ClothRenderer(cloth) {
    this.cloth = cloth;
    var N = this.N = cloth.N; this.NT = NT;
    var nv = (N + 1) * NT, nq = N * NT;
    this.X = new Float32Array(nv); this.Y = new Float32Array(nv); this.Z = new Float32Array(nv);
    this.SX = new Float32Array(nv); this.SY = new Float32Array(nv); this.SD = new Float32Array(nv);
    this.QR = new Float32Array(nq); this.QG = new Float32Array(nq); this.QB = new Float32Array(nq);
    this.QL = new Float32Array(nq);                    // 明るさ（縁テープ用）
    this.QF = new Uint8Array(nq);                      // 1=表が見える
    this.QX = new Float32Array(nq); this.QY = new Float32Array(nq);
    this.cosT = new Float32Array(NT); this.sinT = new Float32Array(NT);
    this.pleat = new Float32Array(NT);                 // ひだの山谷（-1..1）
    this.ph = new Float32Array(NT * 3);                // さざ波の位相
    this.colDepth = new Float32Array(NT);
    this.order = []; this.rimZ = new Float32Array(NT); this.rimR = new Float32Array(NT);
    this.albR = new Float32Array(NT); this.albG = new Float32Array(NT); this.albB = new Float32Array(NT);
    var rnd = PB.rng(20261203), j;
    for (j = 0; j < NT; j++) {
      var th = PB.TAU * j / NT;
      this.cosT[j] = Math.cos(th); this.sinT[j] = Math.sin(th);
      /* 子どもが持つ帯(3本ごと)は内へ引かれ、その間がふくらむ＋ランダム */
      var base = (j % 3 === 0) ? -0.75 : 0.45;
      this.pleat[j] = base + (rnd() - 0.5) * 0.9;
      this.order.push(j);
      var c = PAL[((j / GORE) | 0) % 8];
      this.albR[j] = c[0] / 255; this.albG[j] = c[1] / 255; this.albB[j] = c[2] / 255;
      this.rimZ[j] = cloth.rimZ; this.rimR[j] = cloth.rimR;
    }
    this.closed = true; this.time = 0;
    this._runs = [];
  }

  /* メッシュを作って投影し、面の色を決める */
  ClothRenderer.prototype.update = function (time) {
    var cl = this.cloth, N = this.N, cam = PB.cam, L = PB.SUN, Rc = cl.Rc;
    var X = this.X, Y = this.Y, Z = this.Z, SX = this.SX, SY = this.SY, SD = this.SD;
    var cosT = this.cosT, sinT = this.sinT, pleat = this.pleat;
    var i, j, k, rimZm = 0, rimRm = 0;
    this.time = time;
    for (j = 0; j < NT; j++) { rimZm += this.rimZ[j]; rimRm += this.rimR[j]; }
    rimZm /= NT; rimRm /= NT;
    var lob = cl.lob, swx = cl.swx, swy = cl.swy;
    var tension = PB.smooth(0.5, 9, cl.P);                 // 張り具合
    var cp = cam.cp, sp = cam.sp, cf = cam.f, ccx = cam.cx, ccy = cam.cy, cD = cam.D, cH = cam.H;
    var minRimZ = 1e9;
    for (j = 0; j < NT; j++) if (this.rimZ[j] < minRimZ) minRimZ = this.rimZ[j];
    this.closed = minRimZ < 0.12;

    for (i = 0; i <= N; i++) {
      var ri = cl.r[i], zi = cl.z[i], si = cl.s[i];
      var u = si / Rc, wRim = u * u * u;
      var hoop = si > 0 ? si / Math.max(ri, 0.05) - 1 : 0;
      if (hoop < 0) hoop = 0; else if (hoop > 1.2) hoop = 1.2;
      var lift = PB.smooth(0.02, 0.5, zi);
      var pAmp = 0.20 * Math.sqrt(hoop) * Math.min(1, u * 1.6);
      var swW = zi / 3.2; if (swW > 1.7) swW = 1.7;
      var lobW = (zi > 2 ? 1 : zi / 2);
      /* さざ波：地面でたるんだ布はしわが寄り、ふくらんだ布は張りで消える */
      var ripG = (1 - lift) * (0.012 + 0.05 * Math.min(1, hoop * 4)) * Math.min(1, u * 5);
      var ripA = lift * 0.05 * (1 - tension * 0.85) * Math.min(1, u * 3);
      var row = i * NT;
      for (j = 0; j < NT; j++) {
        var c = cosT[j], s = sinT[j], th = PB.TAU * j / NT;
        var lb = (lob[0] * Math.cos(2 * th) + lob[1] * Math.sin(2 * th) + lob[2] * Math.cos(3 * th) +
                  lob[3] * Math.sin(3 * th) + lob[4] * Math.cos(4 * th) + lob[5] * Math.sin(4 * th)) * lobW;
        var isKid = (j % 3 === 0);
        var pl = pleat[j] * pAmp;
        if (i === N) pl = isKid ? 0 : pl * 0.6;
        var rr = ri * (1 + lb) + pl * (0.35 + 0.65 * lift) + (this.rimR[j] - rimRm) * wRim;
        var rp = Math.sin(3 * th + 1.9 * si - 0.7 * time) * 0.5 +
                 Math.sin(7 * th - 2.6 * si + 1.1 * time + 1.3) * 0.3 +
                 Math.sin(13 * th + 4.3 * si + 1.9 * time + 4.0) * 0.2;
        var zz = zi + (this.rimZ[j] - rimZm) * wRim + rp * ripA + (rp * 0.5 + 0.5) * ripG +
                 Math.abs(pl) * (1 - lift) * 0.35;
        if (i === N) zz = this.rimZ[j];
        if (zz < 0.004) zz = 0.004;
        var x = rr * c + swx * swW, y = rr * s + swy * swW;
        k = row + j;
        X[k] = x; Y[k] = y; Z[k] = zz;
        var dy = y + cD, dz = zz - cH;
        var d = dy * cp - dz * sp, uu = dy * sp + dz * cp, kk = cf / d;
        SX[k] = ccx + x * kk; SY[k] = ccy - uu * kk; SD[k] = d;
      }
    }

    /* 面の色 */
    var QR = this.QR, QG = this.QG, QB = this.QB, QF = this.QF, QX = this.QX, QY = this.QY, QL = this.QL;
    var Lx = L.x, Ly = L.y, Lz = L.z, Cx = 0, Cy = -cD, Cz = cH;
    var infl = PB.smooth(0.6, 4.0, cl.apex);                // どれだけふくらんでいるか
    var glowK = 0.26 * infl;
    for (j = 0; j < NT; j++) {
      var j2 = (j + 1) % NT;
      var aR = this.albR[j], aG = this.albG[j], aB = this.albB[j];
      var dsum = 0;
      for (i = 0; i < N; i++) {
        var a = i * NT + j, b = a + NT, c2 = (i + 1) * NT + j2, d2 = i * NT + j2;
        var e1x = X[c2] - X[a], e1y = Y[c2] - Y[a], e1z = Z[c2] - Z[a];
        var e2x = X[d2] - X[b], e2y = Y[d2] - Y[b], e2z = Z[d2] - Z[b];
        var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-9;
        nx /= nl; ny /= nl; nz /= nl;
        var px = (X[a] + X[b] + X[c2] + X[d2]) * 0.25, py = (Y[a] + Y[b] + Y[c2] + Y[d2]) * 0.25,
            pz = (Z[a] + Z[b] + Z[c2] + Z[d2]) * 0.25;
        var vx = Cx - px, vy = Cy - py, vz = Cz - pz, vl = 1 / Math.sqrt(vx * vx + vy * vy + vz * vz);
        vx *= vl; vy *= vl; vz *= vl;
        var ndv = nx * vx + ny * vy + nz * vz, ndl = nx * Lx + ny * Ly + nz * Lz;
        var q = i * NT + j, r_, g_, b_, lum;
        var cr = aR, cg = aG, cb = aB;
        if (i === 0) { cr = 0.96; cg = 0.94; cb = 0.88; }           // 中心の当て布
        if (ndv > 0) {
          var dif = ndl > 0 ? ndl : 0;
          var amb = 0.40 + 0.17 * nz;
          var hx = Lx + vx, hy = Ly + vy, hz = Lz + vz, hl = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz);
          var ndh = (nx * hx + ny * hy + nz * hz) * hl;
          var spec = 0;
          if (ndl > 0 && ndh > 0) { var p2 = ndh * ndh; p2 *= p2; p2 *= p2; spec = p2 * p2 * p2 * 0.30; }  // ^24
          var fr = 1 - ndv; fr *= fr; fr *= fr; spec += fr * 0.10;
          var glow = glowK * PB.smooth(0.25, -0.5, ndl);
          var ao = 0.70 + 0.30 * PB.smooth(0.0, 1.1, pz) * infl + 0.30 * (1 - infl);
          var sun = dif * 0.82;
          lum = (amb + sun) * ao;
          r_ = cr * (amb * 0.86 + sun) * ao + cr * cr * glow + spec;
          g_ = cg * (amb * 0.93 + sun * 0.97) * ao + cg * cg * glow + spec;
          b_ = cb * (amb * 1.04 + sun * 0.90) * ao + cb * cb * glow + spec * 0.95;
          QF[q] = 1;
        } else {
          /* 裏側：表に当たった太陽が布を透けて光る */
          var tr = ndl > 0 ? ndl : 0;
          var am2 = 0.30 + 0.10 * (ndl < 0 ? -ndl : 0);
          lum = am2 + tr * 0.8;
          r_ = cr * am2 * 0.95 + Math.pow(cr, 1.5) * tr * 1.0;
          g_ = cg * am2 * 0.95 + Math.pow(cg, 1.5) * tr * 0.98;
          b_ = cb * am2 * 1.0 + Math.pow(cb, 1.5) * tr * 0.92;
          QF[q] = 0;
        }
        QR[q] = r_ * 255; QG[q] = g_ * 255; QB[q] = b_ * 255; QL[q] = lum;
        QX[q] = (SX[a] + SX[b] + SX[c2] + SX[d2]) * 0.25;
        QY[q] = (SY[a] + SY[b] + SY[c2] + SY[d2]) * 0.25;
        dsum += SD[b];
      }
      this.colDepth[j] = dsum / N;
    }
    var cdp = this.colDepth;
    this.order.sort(function (p, q2) { return cdp[q2] - cdp[p]; });
  };

  /* 地面に落ちる影（太陽の向きに投影） */
  ClothRenderer.prototype.drawShadow = function (ctx) {
    var cl = this.cloth;
    if (cl.apex < 0.12 && cl.rimZ < 0.12) return;
    var N = this.N, X = this.X, Y = this.Y, Z = this.Z, cam = PB.cam, L = PB.SUN;
    var kx = L.x / L.z, ky = L.y / L.z, o = [0, 0, 0], i, j, pts = this._sh || (this._sh = new Float32Array((N + 1) * 4));
    ctx.beginPath();
    for (j = 0; j < NT; j++) {
      var j2 = (j + 1) % NT, n = 0, area = 0;
      for (i = 0; i <= N; i += 2) {
        var a = i * NT + j;
        cam.project(X[a] - Z[a] * kx, Y[a] - Z[a] * ky, 0, o); pts[n++] = o[0]; pts[n++] = o[1];
      }
      for (i = N; i >= 0; i -= 2) {
        var b = i * NT + j2;
        cam.project(X[b] - Z[b] * kx, Y[b] - Z[b] * ky, 0, o); pts[n++] = o[0]; pts[n++] = o[1];
      }
      for (i = 0; i < n; i += 2) {
        var i2 = (i + 2) % n;
        area += pts[i] * pts[i2 + 1] - pts[i2] * pts[i + 1];
      }
      if (area > 0) {
        ctx.moveTo(pts[0], pts[1]);
        for (i = 2; i < n; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      } else {
        ctx.moveTo(pts[n - 2], pts[n - 1]);
        for (i = n - 4; i >= 0; i -= 2) ctx.lineTo(pts[i], pts[i + 1]);
      }
      ctx.closePath();
    }
    ctx.fillStyle = 'rgba(58,44,78,0.34)';
    ctx.fill('nonzero');
  };

  ClothRenderer.prototype.draw = function (ctx) {
    var N = this.N, SX = this.SX, SY = this.SY, SD = this.SD, QF = this.QF, QR = this.QR, QG = this.QG, QB = this.QB;
    var QX = this.QX, QY = this.QY, QL = this.QL, rgb = PB.rgb, cam = PB.cam;
    var oi, i, j, a, b, q;
    var closed = this.closed && this.cloth.apex > 1.0;   // 閉じたドームは裏が見えない
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (oi = 0; oi < NT; oi++) {
      j = this.order[oi];
      var j2 = (j + 1) % NT;
      /* 表裏が同じ面の続きを1区間として塗る。区間は奥から */
      var runs = this._runs; runs.length = 0;
      i = 0;
      while (i < N) {
        var f = QF[i * NT + j], st = i;
        while (i < N && QF[i * NT + j] === f) i++;
        runs.push(st, i - 1, f);
      }
      var nr = runs.length / 3, ri;
      /* 奥の区間から（区間の中央の奥行きで並べる） */
      var idx = [];
      for (ri = 0; ri < nr; ri++) idx.push(ri);
      if (nr > 1) {
        idx.sort(function (p, r2) {
          var m1 = ((runs[p * 3] + runs[p * 3 + 1] + 1) >> 1) * NT + j, m2 = ((runs[r2 * 3] + runs[r2 * 3 + 1] + 1) >> 1) * NT + j;
          return SD[m2] - SD[m1];
        });
      }
      for (var rk = 0; rk < nr; rk++) {
        ri = idx[rk];
        a = runs[ri * 3]; b = runs[ri * 3 + 1]; var face = runs[ri * 3 + 2];
        if (!face && closed) continue;
        /* 帯の多角形（右辺は少し外へふくらませて、帯のすきまを消す） */
        ctx.beginPath();
        ctx.moveTo(SX[a * NT + j], SY[a * NT + j]);
        for (i = a + 1; i <= b + 1; i++) ctx.lineTo(SX[i * NT + j], SY[i * NT + j]);
        for (i = b + 1; i >= a; i--) {
          var kL = i * NT + j, kR = i * NT + j2;
          var ex = SX[kR] - SX[kL], ey = SY[kR] - SY[kL], el = Math.sqrt(ex * ex + ey * ey);
          if (el > 0.001) { ex = ex / el * 0.7; ey = ey / el * 0.7; } else { ex = ey = 0; }
          ctx.lineTo(SX[kR] + ex, SY[kR] + ey);
        }
        ctx.closePath();
        var qa = a * NT + j, qb = b * NT + j;
        var gx = QX[qb] - QX[qa], gy = QY[qb] - QY[qa], gl2 = gx * gx + gy * gy;
        if (a === b || gl2 < 9) {
          var qm = ((a + b) >> 1) * NT + j;
          ctx.fillStyle = rgb(QR[qm], QG[qm], QB[qm]);
        } else {
          var grd = ctx.createLinearGradient(QX[qa], QY[qa], QX[qb], QY[qb]);
          var last = -1;
          for (i = a; i <= b; i++) {
            q = i * NT + j;
            var t = ((QX[q] - QX[qa]) * gx + (QY[q] - QY[qa]) * gy) / gl2;
            if (t < last + 0.004) { if (i !== b) continue; t = last + 0.004; }
            if (t > 1) t = 1;
            if (i === b) t = 1;
            grd.addColorStop(t, rgb(QR[q], QG[q], QB[q]));
            last = t;
            if (t >= 1) break;
          }
          ctx.fillStyle = grd;
        }
        ctx.fill();

        /* 縫い目（色の境目） */
        var seamL = (j % GORE === 0), seamR = (j2 % GORE === 0);
        if (seamL || seamR) {
          var sc = cam.f / SD[((a + b + 1) >> 1) * NT + j];
          ctx.lineWidth = Math.max(0.8, Math.min(2.2, sc * 0.02));
          ctx.strokeStyle = face ? 'rgba(40,20,50,0.26)' : 'rgba(40,20,50,0.18)';
          ctx.beginPath();
          var jj = seamL ? j : j2;
          ctx.moveTo(SX[a * NT + jj], SY[a * NT + jj]);
          for (i = a + 1; i <= b + 1; i++) ctx.lineTo(SX[i * NT + jj], SY[i * NT + jj]);
          ctx.stroke();
        }
        /* 縁のテープ */
        if (b === N - 1) {
          var k1 = N * NT + j, k2 = N * NT + j2, sc2 = cam.f / SD[k1];
          var lum = QL[(N - 1) * NT + j]; if (lum > 1.15) lum = 1.15;
          ctx.lineWidth = Math.max(1.6, sc2 * 0.07);
          ctx.strokeStyle = rgb(250 * lum, 246 * lum, 232 * lum);
          ctx.beginPath(); ctx.moveTo(SX[k1], SY[k1]); ctx.lineTo(SX[k2], SY[k2]); ctx.stroke();
        }
      }
    }
  };

  PB.ClothRenderer = ClothRenderer;
  PB.PAL = PAL;
})(typeof window !== 'undefined' ? window : globalThis);
