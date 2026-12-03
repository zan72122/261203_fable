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
  var GORE = 4;                // 帯何本で縫い目が入るか
  var SECT = 12;               // 帯何本で色が変わるか（1色＝子ども4人ぶん。8色で布を一周）
  /* 帯 j の色の区画。子ども4人がちょうど1色の中に立つよう、帯1本ぶんずらす */
  function sectOf(j) { return (((j + 1) % NT) / SECT) | 0; }
  /* 区画 g（子ども 4g..4g+3）の色。正面（手前）に 赤 橙 黄 緑 が左から並ぶように4つずらす */
  var COFF = 4;
  function colorOf(g2) { return (g2 + COFF) % 8; }
  function groupOf(c) { return (c + 8 - COFF) % 8; }
  /* ナイロンの8色（赤 橙 黄 緑 水 青 紫 桃）。布のまわりを虹の順に一周する */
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
    this.LR = new Float32Array(nq); this.LG = new Float32Array(nq); this.LB = new Float32Array(nq);
    this.GL = new Float32Array(nq); this.SP = new Float32Array(nq);
    this.crA = new Float32Array(NT); this.crP = new Float32Array(NT);
    this.crB = new Float32Array(NT); this.crQ = new Float32Array(NT);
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
      this.crA[j] = (rnd() - 0.5) * 2; this.crP[j] = rnd() * 6.283;
      this.crB[j] = (rnd() - 0.5) * 2; this.crQ[j] = rnd() * 6.283;
      this.order.push(j);
      var c = PAL[colorOf(sectOf(j))];
      this.albR[j] = c[0] / 255; this.albG[j] = c[1] / 255; this.albB[j] = c[2] / 255;
      this.rimZ[j] = cloth.rimZ; this.rimR[j] = cloth.rimR;
    }
    this.closed = true; this.time = 0;
    this._runs = [];
    /* 布を伝わる波（縁で生まれて中心へ進む盛り上がり）と、波が中心で出会ったときの「ぽこん」 */
    this.waves = []; this.WZ = new Float32Array(nv); this.wOn = false;
    this.wRad = new Float32Array(N + 1); this.wAng = new Float32Array(NT);
    this.pop = 0; this.popV = 0; this.onArrive = null;
  }

  /* th: 生まれる向き(rad)、amp: 高さ(m)、o.T: 中心に着くまでの秒、o.w: 横はば(rad)、o.om: 横へ流れる速さ(rad/s) */
  ClothRenderer.prototype.addWave = function (th, amp, o) {
    o = o || {};
    if (this.waves.length >= 14) this.waves.shift();
    this.waves.push({ th: th, amp: amp, T: o.T || 1.9, w0: o.w || 0.42, om: o.om || 0, t: 0, popped: false });
  };
  ClothRenderer.prototype.clearWaves = function () { this.waves.length = 0; };

  /* 固定の時間きざみで進める */
  ClothRenderer.prototype.stepWaves = function (dt) {
    var W2 = this.waves, i, w;
    for (i = W2.length - 1; i >= 0; i--) {
      w = W2[i]; w.t += dt;
      w.th += w.om * dt * (1 - w.t / w.T);
      if (!w.popped && w.t > w.T * 0.8) {
        w.popped = true;
        this.popV += 2.3 * w.amp / (1 + Math.max(0, this.pop) * 1.4);
        if (this.onArrive) this.onArrive(w);
      }
      if (w.t >= w.T) W2.splice(i, 1);
    }
    this.popV += (-30 * this.pop - 4.2 * this.popV) * dt;
    this.pop += this.popV * dt;
  };

  /* 波の高さを頂点ごとに足しこむ表を作る */
  ClothRenderer.prototype.buildWaveField = function () {
    var W2 = this.waves, N = this.N, WZ = this.WZ, rad = this.wRad, ang = this.wAng;
    var pop = this.pop > 0 ? Math.min(1.5, this.pop) : 0;
    this.wOn = W2.length > 0 || pop > 0.003;
    if (!this.wOn) return;
    WZ.fill(0);
    var i, j, k, u, x, TAU = PB.TAU, dTh = TAU / NT;
    for (k = 0; k < W2.length; k++) {
      var w = W2[k], p = w.t / w.T;
      /* はじめは縁の近くでふくらみ（空気が入る）、それから中心へころがっていく */
      var rho = 0.88 * (1 - PB.smooth(0.08, 1.04, p)), sig = 0.12 + 0.08 * p, wt = w.w0 * (1 + 0.8 * p);
      var env = w.amp * PB.smooth(0, 0.28, w.t) * (1 - PB.smooth(0.74, 1.0, p)) * (1 - 0.25 * p);
      if (env < 0.003) continue;
      var i0 = N, i1 = 0;
      for (i = 0; i <= N; i++) {
        u = i / N; x = (u - rho) / sig;
        var v = x * x < 9 ? Math.exp(-x * x) * (1 - PB.smooth(0.86, 1.0, u)) : 0;
        rad[i] = v * env;
        if (v > 0.004) { if (i < i0) i0 = i; i1 = i; }
      }
      if (i1 < i0) continue;
      for (j = 0; j < NT; j++) {
        var d = j * dTh - w.th;
        d -= Math.round(d / TAU) * TAU;
        x = d / wt;
        ang[j] = x * x < 9 ? Math.exp(-x * x) : 0;
      }
      for (i = i0; i <= i1; i++) {
        var ri = rad[i], row = i * NT;
        for (j = 0; j < NT; j++) if (ang[j] > 0.004) WZ[row + j] += ri * ang[j];
      }
    }
    if (pop > 0.003) {
      for (i = 0; i < N; i++) {
        u = i / N; x = u / 0.2;
        var pv = x * x < 9 ? pop * Math.exp(-x * x) : 0;
        if (pv < 0.002) break;
        for (j = 0; j < NT; j++) WZ[i * NT + j] += pv;
      }
    }
  };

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
    this.buildWaveField();
    var WZ = this.WZ, wOn = this.wOn;

    for (i = 0; i <= N; i++) {
      var ri = cl.r[i], zi = cl.z[i], si = cl.s[i];
      var u = si / Rc, wRim = u * u * u;
      var hoop = si > 0 ? si / Math.max(ri, 0.05) - 1 : 0;
      if (hoop < 0) hoop = 0; else if (hoop > 1.2) hoop = 1.2;
      var lift = PB.smooth(0.02, 0.5, zi);
      var pAmp = 0.052 * Math.max(ri, 0.3) * Math.sqrt(hoop);     // ひだの深さ ∝ 半径×√たるみ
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
        k = row + j;
        if (wOn) zz += WZ[k];
        if (i === N) zz = this.rimZ[j];
        if (zz < 0.004) zz = 0.004;
        var x = rr * c + swx * swW, y = rr * s + swy * swW;
        X[k] = x; Y[k] = y; Z[k] = zz;
        var dy = y + cD, dz = zz - cH;
        var d = dy * cp - dz * sp, uu = dy * sp + dz * cp, kk = cf / d;
        SX[k] = ccx + x * kk; SY[k] = ccy - uu * kk; SD[k] = d;
      }
    }

    /* 面の光（太陽・空・透過光・つや）をまず求める */
    var QF = this.QF, QX = this.QX, QY = this.QY, QL = this.QL;
    var LR = this.LR, LG = this.LG, LB = this.LB, GL = this.GL, SP = this.SP;
    var Lx = L.x, Ly = L.y, Lz = L.z, Cx = 0, Cy = -cD, Cz = cH;
    var infl = PB.smooth(0.6, 4.0, cl.apex);                // どれだけふくらんでいるか
    var glowK = 0.36 * infl;
    var crA = this.crA, dTh = PB.TAU / NT;
    for (j = 0; j < NT; j++) {
      var j2 = (j + 1) % NT;
      var dsum = 0, ex_ = -(sinT[j] + sinT[j2]) * 0.5, ey_ = (cosT[j] + cosT[j2]) * 0.5;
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
        var ndv = nx * vx + ny * vy + nz * vz;
        var q = i * NT + j;
        QF[q] = ndv > 0 ? 1 : 0;
        /* 細かいしわ：帯ごとに法線を少しねじる（地面でたるんだ布ほど強い） */
        var sm = cl.s[i] + cl.ds * 0.5, um = sm / Rc;
        var onG = 1 - PB.smooth(0.03, 0.45, pz);
        var cAmp = (0.035 + 0.24 * onG + 0.10 * (1 - tension) * (1 - onG)) * PB.smooth(0.10, 0.55, um);
        var thm = (j + 0.5) * dTh;
        var tw = (Math.sin(5 * thm + 0.7 * sm + time * 0.21) * 0.9 + Math.sin(9 * thm - 1.2 * sm + 1.7 - time * 0.17) * 0.8 +
                  Math.sin(16 * thm + 1.9 * sm + 4.1 + time * 0.29) * 0.6 + crA[j] * 0.45) * cAmp * 0.62;
        var tw2 = (Math.sin(4 * thm - 2.3 * sm + 2.2 + time * 0.13) + Math.sin(11 * thm + 3.1 * sm + 0.4)) * cAmp * 0.20;
        nx += ex_ * tw + cosT[j] * tw2; ny += ey_ * tw + sinT[j] * tw2;
        nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= nl; ny *= nl; nz *= nl;
        var ndl = nx * Lx + ny * Ly + nz * Lz;
        ndv = nx * vx + ny * vy + nz * vz;
        if (QF[q]) {
          if (ndv < 0.02) ndv = 0.02;
          var dif = (ndl + 0.30) / 1.30; if (dif < 0) dif = 0;       // 薄い布なので回りこむ
          var amb = 0.47 + 0.15 * nz;
          var hx = Lx + vx, hy = Ly + vy, hz = Lz + vz, hl = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz);
          var ndh = (nx * hx + ny * hy + nz * hz) * hl;
          var spec = 0;
          if (ndl > 0 && ndh > 0) { var p2 = ndh * ndh; p2 *= p2; p2 *= p2; spec = p2 * p2 * 0.26; }  // ^16
          var fr = 1 - ndv; spec += fr * fr * fr * 0.16;              // 浅い角度で空がうつる
          var ao = 0.74 + 0.26 * (PB.smooth(0.0, 1.2, pz) * infl + (1 - infl));
          var sun = dif * 0.70;
          LR[q] = (amb * 0.90 + sun) * ao; LG[q] = (amb * 0.95 + sun * 0.97) * ao; LB[q] = (amb * 1.05 + sun * 0.90) * ao;
          GL[q] = glowK * PB.smooth(0.35, -0.45, ndl) * ao;
          SP[q] = spec;
        } else {
          /* 裏側：表に当たった太陽が布を透けて光る */
          var tr = ndl > 0 ? ndl : 0;
          var am2 = 0.30 + 0.10 * (ndl < 0 ? -ndl : 0);
          LR[q] = am2 * 0.95; LG[q] = am2 * 0.95; LB[q] = am2;
          GL[q] = tr * 1.05; SP[q] = 0;
        }
        QX[q] = (SX[a] + SX[b] + SX[c2] + SX[d2]) * 0.25;
        QY[q] = (SY[a] + SY[b] + SY[c2] + SY[d2]) * 0.25;
        dsum += SD[b];
      }
      this.colDepth[j] = dsum / N;
    }
    /* となりの帯と光をなじませてから（布のやわらかさ）、色にする */
    var QR = this.QR, QG = this.QG, QB = this.QB;
    for (j = 0; j < NT; j++) {
      var jm = (j + NT - 1) % NT, jp = (j + 1) % NT;
      var aR = this.albR[j], aG = this.albG[j], aB = this.albB[j];
      for (i = 0; i < N; i++) {
        var q0 = i * NT + j, q1 = i * NT + jm, q2 = i * NT + jp;
        var w1 = QF[q1] === QF[q0] ? 0.19 : 0, w2 = QF[q2] === QF[q0] ? 0.19 : 0, w0 = 1 - w1 - w2;
        var lr = LR[q0] * w0 + LR[q1] * w1 + LR[q2] * w2, lg = LG[q0] * w0 + LG[q1] * w1 + LG[q2] * w2,
            lb2 = LB[q0] * w0 + LB[q1] * w1 + LB[q2] * w2, gl = GL[q0] * w0 + GL[q1] * w1 + GL[q2] * w2,
            sp2 = SP[q0] * w0 + SP[q1] * w1 + SP[q2] * w2;
        var cr = aR, cg = aG, cb = aB;
        if (i === 0) { cr = 0.96; cg = 0.94; cb = 0.88; }           // 中心の当て布
        QR[q0] = (cr * lr + cr * cr * gl + sp2) * 255;
        QG[q0] = (cg * lg + cg * cg * gl + sp2) * 255;
        QB[q0] = (cb * lb2 + cb * cb * gl + sp2 * 0.96) * 255;
        QL[q0] = (lr + lg + lb2) / 3 + gl * 0.5;
      }
    }
    var cdp = this.colDepth;
    this.order.sort(function (p, q2) { return cdp[q2] - cdp[p]; });
  };

  /* 地面に落ちる影：各リングを太陽の向きに地面へ投影した円板の和 */
  ClothRenderer.prototype.drawShadow = function (ctx) {
    var cl = this.cloth;
    if (cl.apex < 0.12 && cl.rimZ < 0.12) return;
    var N = this.N, X = this.X, Y = this.Y, Z = this.Z, cam = PB.cam, L = PB.SUN;
    var kx = L.x / L.z, ky = L.y / L.z, o = [0, 0, 0], i, j;
    ctx.beginPath();
    for (i = 2; i <= N; i++) {
      var row = i * NT;
      /* 地面に近い内側の輪の影は、縁の輪の影の中におさまる（布の下にかくれる）ので省く */
      if (i < N - 3) {
        var mz = 0;
        for (j = 0; j < NT; j += 4) if (Z[row + j] > mz) mz = Z[row + j];
        if (mz < 0.9) continue;
      }
      for (j = 0; j < NT; j += 2) {
        var a = row + j;
        cam.project(X[a] - Z[a] * kx, Y[a] - Z[a] * ky, 0, o);
        if (j) ctx.lineTo(o[0], o[1]); else ctx.moveTo(o[0], o[1]);
      }
      ctx.closePath();
    }
    ctx.fillStyle = 'rgba(64,48,84,0.33)';
    ctx.fill('nonzero');
    /* 布を透けた色の光が、影の中にうっすら落ちる */
    var infl = PB.smooth(0.5, 2.5, cl.apex), g, PALc = PAL;
    if (infl > 0.05) {
      for (g = 0; g < NT / SECT; g++) {
        var ja = (g * SECT + NT - 1) % NT, c = PALc[colorOf(g)], jj;
        ctx.beginPath();
        for (i = 0; i <= N; i += 2) {
          a = i * NT + ja; cam.project(X[a] - Z[a] * kx, Y[a] - Z[a] * ky, 0, o);
          if (i) ctx.lineTo(o[0], o[1]); else ctx.moveTo(o[0], o[1]);
        }
        for (jj = 2; jj <= SECT; jj += 2) { a = N * NT + (ja + jj) % NT; cam.project(X[a] - Z[a] * kx, Y[a] - Z[a] * ky, 0, o); ctx.lineTo(o[0], o[1]); }
        var jb = (ja + SECT) % NT;
        for (i = N - 2; i >= 0; i -= 2) { a = i * NT + jb; cam.project(X[a] - Z[a] * kx, Y[a] - Z[a] * ky, 0, o); ctx.lineTo(o[0], o[1]); }
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.13 * infl).toFixed(3) + ')';
        ctx.fill();
      }
    }
  };

  /* 地面に置いた布の縁の、うすい接地のかげ */
  ClothRenderer.prototype.drawContact = function (ctx) {
    var N = this.N, SX = this.SX, SY = this.SY, SD = this.SD, j, k = N * NT;
    var a = 0.30 * (1 - PB.smooth(0.05, 0.5, this.cloth.rimZ));
    if (a < 0.02) return;
    ctx.strokeStyle = 'rgba(70,50,40,' + a.toFixed(3) + ')';
    ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (j = 0; j <= NT; j++) {
      var q = k + (j % NT), off = PB.cam.f / SD[q] * 0.035;
      if (j) ctx.lineTo(SX[q] + off, SY[q] + off * 0.6); else ctx.moveTo(SX[q] + off, SY[q] + off * 0.6);
    }
    ctx.stroke();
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
        if (!face) continue;      // カメラは縁より高いので、裏は見えない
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
          var last = -1, pr_ = -99, pg_ = -99, pb_ = -99;
          for (i = a; i <= b; i++) {
            q = i * NT + j;
            var cr_ = QR[q], cg_ = QG[q], cb_ = QB[q];
            /* 色がほとんど変わらない所は止め点を省く（次の点へなめらかにつながる） */
            if (i !== a && i !== b) {
              var qn = q + NT;
              var dd = Math.abs(cr_ - (pr_ + QR[qn]) * 0.5) + Math.abs(cg_ - (pg_ + QG[qn]) * 0.5) + Math.abs(cb_ - (pb_ + QB[qn]) * 0.5);
              if (dd < 5) continue;
            }
            var t = ((QX[q] - QX[qa]) * gx + (QY[q] - QY[qa]) * gy) / gl2;
            if (t < last + 0.004) { if (i !== b) continue; t = last + 0.004; }
            if (t > 1) t = 1;
            if (i === b) t = 1;
            grd.addColorStop(t, rgb(cr_, cg_, cb_));
            last = t; pr_ = cr_; pg_ = cg_; pb_ = cb_;
            if (t >= 1) break;
          }
          ctx.fillStyle = grd;
        }
        ctx.fill();

        /* 縫い目（色の境目） */
        var seamL = ((j + 1) % GORE === 0), seamR = ((j2 + 1) % GORE === 0);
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
          var lum = 0.35 + 0.6 * QL[(N - 1) * NT + j]; if (lum > 1.08) lum = 1.08;
          ctx.lineWidth = Math.max(1.4, sc2 * 0.05);
          ctx.strokeStyle = rgb(252 * lum, 244 * lum, 214 * lum);
          ctx.beginPath(); ctx.moveTo(SX[k1], SY[k1]); ctx.lineTo(SX[k2], SY[k2]); ctx.stroke();
        }
      }
    }
  };

  PB.ClothRenderer = ClothRenderer;
  PB.PAL = PAL;
  PB.sectOf = sectOf; PB.colorOf = colorOf; PB.groupOf = groupOf;
  /* 色の区画 g（0..7）のまんなかの向き。子ども 4g..4g+3 が持つ */
  PB.sectAngle = function (g2) { return PB.TAU * (SECT * g2 + 4.5) / NT; };
})(typeof window !== 'undefined' ? window : globalThis);
