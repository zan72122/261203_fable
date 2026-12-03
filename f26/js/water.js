/* 渦潮 — 水面
   ・低解像度のバッファに 1 画素ずつ陰影を計算して拡大表示（フレネル・鏡像の映り込み・太陽・泡・遠くのかすみ）
   ・模様（さざ波・泡のレース）の座標は粗い画面格子で流れに運ぶ（セミラグランジュ移流・2位相）
     → 渦のまわりでは模様が自然にらせんに巻かれる
   ・渦のくぼみは視線との交点をずらして（視差）描く */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, cam = UZ.cam, V = UZ.view, F = UZ.flow, TAU = U.TAU;
  var Wt = UZ.water = { s: 3, asp: 0.6, ready: false, period: 5.5, calm: 0, foamTau: 8, chop: 1 };

  /* ================= テクスチャ ================= */
  var NT = 256, TEX_M = 20, LACE_M = 13, ROUGH_N = 64, ROUGH_M = 150;
  var nmX = [], lace = [], NMIP = 6, rough = null, NSC = 1 / 127;

  function boxDown(src, n) {
    var m = n >> 1, out = new Float32Array(m * m);
    for (var j = 0; j < m; j++) for (var i = 0; i < m; i++) {
      var a = (2 * j) * n + 2 * i;
      out[j * m + i] = 0.25 * (src[a] + src[a + 1] + src[a + n] + src[a + n + 1]);
    }
    return out;
  }

  function to8(a) { var o = new Uint8Array(a.length); for (var i = 0; i < a.length; i++) o[i] = Math.round(U.clamp(a[i], 0, 1) * 255); return o; }
  function buildTextures() {
    var N = NT, h = new Float32Array(N * N), r = U.rng(11), i, j, k;
    var sx = new Float32Array(N), cx = new Float32Array(N), sy = new Float32Array(N), cy = new Float32Array(N);
    for (k = 0; k < 56; k++) {
      var mag = 2 + Math.pow(r(), 1.5) * 44, ang = r() * TAU;
      var kx = Math.round(Math.cos(ang) * mag), ky = Math.round(Math.sin(ang) * mag);
      if (!kx && !ky) continue;
      var km = Math.sqrt(kx * kx + ky * ky), a = Math.pow(km, -1.55), ph = r() * TAU;
      for (i = 0; i < N; i++) { var A = TAU * kx * i / N + ph; sx[i] = Math.sin(A); cx[i] = Math.cos(A); }
      for (j = 0; j < N; j++) { var B = TAU * ky * j / N; sy[j] = Math.sin(B); cy[j] = Math.cos(B); }
      for (j = 0; j < N; j++) {
        var row = j * N, syj = sy[j], cyj = cy[j];
        for (i = 0; i < N; i++) h[row + i] += a * (sx[i] * cyj + cx[i] * syj);
      }
    }
    /* 波の山を少しとがらせる */
    var mx = 0;
    for (i = 0; i < N * N; i++) if (Math.abs(h[i]) > mx) mx = Math.abs(h[i]);
    for (i = 0; i < N * N; i++) { var v = h[i] / mx; h[i] = v + 0.35 * v * v; }
    /* 法線（各ミップ）。傾きの大きさは mip0 の RMS で正規化 */
    var hm = h, n = N, norm = 0;
    for (var m = 0; m < NMIP; m++) {
      var dm = TEX_M / n, X = new Float32Array(n * n), Z = new Float32Array(n * n), s2 = 0;
      for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
        var gx = (hm[j * n + ((i + 1) & (n - 1))] - hm[j * n + ((i - 1) & (n - 1))]) / (2 * dm);
        var gz = (hm[((j + 1) & (n - 1)) * n + i] - hm[((j - 1) & (n - 1)) * n + i]) / (2 * dm);
        X[j * n + i] = -gx; Z[j * n + i] = -gz; s2 += gx * gx + gz * gz;
      }
      if (m === 0) norm = 0.2 / Math.sqrt(s2 / (n * n));
      for (i = 0; i < n * n; i++) { X[i] *= norm; Z[i] *= norm; }
      if (m === 0) { var mxa = 0; for (i = 0; i < n * n; i++) mxa = Math.max(mxa, Math.abs(X[i]), Math.abs(Z[i])); NSC = mxa / 127; }
      var P8 = new Int8Array(2 * n * n);
      for (i = 0; i < n * n; i++) { P8[2 * i] = Math.round(X[i] / NSC); P8[2 * i + 1] = Math.round(Z[i] / NSC); }
      nmX.push(P8);
      if (m < NMIP - 1) { hm = boxDown(hm, n); n >>= 1; }
    }
    /* 泡のレース（ボロノイの境目＋むら） */
    var L = new Float32Array(N * N), C = 14, pts = [];
    for (j = 0; j < C; j++) for (i = 0; i < C; i++) pts.push([(i + 0.15 + 0.7 * r()) / C, (j + 0.15 + 0.7 * r()) / C]);
    var C2 = 26, pts2 = [];
    for (j = 0; j < C2; j++) for (i = 0; i < C2; i++) pts2.push([(i + 0.1 + 0.8 * r()) / C2, (j + 0.1 + 0.8 * r()) / C2]);
    function worley(u, v, P, Cn) {
      var ci = Math.floor(u * Cn), cj = Math.floor(v * Cn), f1 = 9, f2 = 9;
      for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++) {
        var ii = (ci + a + Cn) % Cn, jj = (cj + b + Cn) % Cn, p = P[jj * Cn + ii];
        /* 端をつなぐ */
        var px = p[0] + (ci + a < 0 ? -1 : ci + a >= Cn ? 1 : 0); var py = p[1] + (cj + b < 0 ? -1 : cj + b >= Cn ? 1 : 0);
        var dx = (u - px) * Cn, dy = (v - py) * Cn, d = Math.sqrt(dx * dx + dy * dy);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      return f2 - f1;
    }
    /* つなぎ目のないむら（正弦波の和） */
    var pw = [];
    for (k = 0; k < 9; k++) pw.push({ kx: Math.round(r.range(-6, 6)) || 2, ky: Math.round(r.range(-6, 6)), ph: r() * TAU, a: r.range(0.4, 1) / (1 + k * 0.15) });
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      var u = i / N, vv = j / N;
      var e1 = worley(u, vv, pts, C), e2 = worley(u, vv, pts2, C2);
      var web = Math.exp(-e1 / 0.11) * 0.9 + Math.exp(-e2 / 0.14) * 0.5;
      var pn = 0;
      for (k = 0; k < pw.length; k++) pn += pw[k].a * Math.sin(TAU * (pw[k].kx * u + pw[k].ky * vv) + pw[k].ph);
      pn = 0.5 + 0.5 * Math.tanh(pn * 0.8);
      /* 小さな泡つぶ */
      var speck = U.hash(i * 7.13 + j * 131.7) > 0.965 ? 0.6 : 0;
      L[j * N + i] = U.clamp((web + speck) * (0.25 + 0.95 * pn), 0, 1);
    }
    /* ミップ：ぼかしたあと、値の分布を元の解像度にそろえる（遠くでも泡の「おおう割合」が変わらない） */
    var ref = Array.prototype.slice.call(L).sort(function (a, b) { return a - b; });
    n = N; var lm = L;
    for (m = 0; m < NMIP; m++) {
      if (m > 0) {
        var idx = [], cnt = n * n;
        for (i = 0; i < cnt; i++) idx.push(i);
        idx.sort(function (a, b) { return lm[a] - lm[b]; });
        var eq = new Float32Array(cnt);
        for (i = 0; i < cnt; i++) eq[idx[i]] = ref[Math.floor((i + 0.5) / cnt * ref.length)] * 0.75 + lm[idx[i]] * 0.25;
        lace.push(to8(eq));
      } else lace.push(to8(lm));
      if (m < NMIP - 1) { lm = boxDown(lm, n); n >>= 1; }
    }
    /* あらさのむら（なめらかな「潮目」とさざ波の多い所） */
    rough = new Float32Array(ROUGH_N * ROUGH_N);
    var rw = [];
    for (k = 0; k < 7; k++) rw.push({ kx: Math.round(r.range(-4, 4)) || 1, ky: Math.round(r.range(-4, 4)), ph: r() * TAU, a: r.range(0.5, 1) });
    for (j = 0; j < ROUGH_N; j++) for (i = 0; i < ROUGH_N; i++) {
      var s = 0;
      for (k = 0; k < rw.length; k++) s += rw[k].a * Math.sin(TAU * (rw[k].kx * i + rw[k].ky * j) / ROUGH_N + rw[k].ph);
      rough[j * ROUGH_N + i] = 0.62 + 0.38 * Math.tanh(s * 0.7);
    }
  }

  /* ================= バッファ ================= */
  var Wb = 0, Hb = 0, y0 = 0, s = 3, sv = 3, jStart = 0;
  var pdx, pdy, pdz, pwx, pwz, pt, plod, plodL, pmw, phz, pch, pnf;
  var GW = 0, GH = 0, mL = 8, mB = 3, gn = 0;
  var nwx, nwz, nfar, nvx, nvz, nprof, ns1, nc1, ns2, nc2, nsh;
  var uAx, uAz, uBx, uBz, fo, uAx2, uAz2, uBx2, uBz2, fo2;
  var ageA = 0, ageB = 0, offA = [0, 0], offB = [37, 11];
  var mirror = null, mirB = null, img = null, buf32 = null, cv = null, cx2 = null;
  var FR = new Float32Array(256);
  for (var q = 0; q < 256; q++) { var cc = q / 255, m5 = Math.pow(1 - cc, 5); FR[q] = 0.02 + 0.98 * m5; }

  /* 鏡像を少しぼかす（波でゆれる映り込みがかくかくしないように） */
  function blurRGBA(d, w, h) {
    var o = new Uint8ClampedArray(d.length), i, j, c, k;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      var i0 = i > 0 ? i - 1 : 0, i1 = i < w - 1 ? i + 1 : i;
      for (c = 0; c < 3; c++) o[(j * w + i) * 4 + c] = (d[(j * w + i0) * 4 + c] + 2 * d[(j * w + i) * 4 + c] + d[(j * w + i1) * 4 + c]) >> 2;
      o[(j * w + i) * 4 + 3] = 255;
    }
    var o2 = new Uint8ClampedArray(d.length);
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      var j0 = j > 0 ? j - 1 : 0, j1 = j < h - 1 ? j + 1 : j;
      for (c = 0; c < 3; c++) o2[(j * w + i) * 4 + c] = (o[(j0 * w + i) * 4 + c] + 2 * o[(j * w + i) * 4 + c] + o[(j1 * w + i) * 4 + c]) >> 2;
      o2[(j * w + i) * 4 + 3] = 255;
    }
    return o2;
  }
  /* 縦方向にぼかした鏡像（遠くの海：細かい波が映り込みを縦ににじませる） */
  function vblur(d, w, h, r) {
    var o = new Uint8ClampedArray(d.length), n = 2 * r + 1;
    for (var i = 0; i < w; i++) for (var c = 0; c < 3; c++) {
      var acc = 0, j;
      for (j = -r; j <= r; j++) acc += d[(U.clamp(j, 0, h - 1) * w + i) * 4 + c];
      for (j = 0; j < h; j++) {
        o[(j * w + i) * 4 + c] = acc / n;
        acc += d[(Math.min(h - 1, j + r + 1) * w + i) * 4 + c] - d[(Math.max(0, j - r) * w + i) * 4 + c];
      }
    }
    for (var k = 3; k < o.length; k += 4) o[k] = 255;
    return o;
  }
  Wt.resize = function () {
    if (!nmX.length) buildTextures();
    var W = V.W, H = V.H;
    y0 = Math.floor(cam.hy - 3);
    /* 水面の画素数がおよそ Wt.target になるように */
    var sb = Math.sqrt(W * (H - y0) / Wt.target);
    s = Wt.s = U.clamp(sb / Math.max(0.45, V.quality), 2.2, 6.5);
    /* 画素は横長（遠くの海は縦につぶれて見えるので、縦を細かく）。数は同じ */
    sv = s * Math.sqrt(Wt.asp); s = s / Math.sqrt(Wt.asp); Wt.sv = sv; Wt.sx = s;
    Wb = Math.ceil(W / s); Hb = Math.ceil((H - y0) / sv);
    var n = Wb * Hb;
    pdx = new Float32Array(n); pdy = new Float32Array(n); pdz = new Float32Array(n);
    pwx = new Float32Array(n); pwz = new Float32Array(n); pt = new Float32Array(n);
    plod = new Uint8Array(n); plodL = new Uint8Array(n); pmw = new Uint8Array(n); phz = new Float32Array(n); pch = new Float32Array(n); pnf = new Float32Array(n);
    var o = {};
    jStart = Hb;
    for (var j = 0; j < Hb; j++) for (var i = 0; i < Wb; i++) {
      var k = j * Wb + i, sx = (i + 0.5) * s, sy = y0 + (j + 0.5) * sv;
      var a = (sx - cam.cx) / cam.f, b = -(sy - cam.cy) / cam.f;
      var dx = a, dy = -cam.sinT + b * cam.cosT, dz = cam.cosT + b * cam.sinT, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx /= l; dy /= l; dz /= l;
      pdx[k] = dx; pdy[k] = dy; pdz[k] = dz;
      if (dy > -0.0025) { pt[k] = -1; continue; }
      if (j < jStart) jStart = j;
      var t = Math.min(7000, -cam.Hc / dy);
      pt[k] = t; pwx[k] = dx * t; pwz[k] = dz * t;
      /* 画素の足あと（横×縦の幾何平均）からミップを決める */
      var fw = s * t / cam.f, fd = sv * t / cam.f / Math.max(0.02, -dy);
      var fp = Math.sqrt(fw * fd) * 1.1;
      plod[k] = U.clamp(Math.round(Math.log(fp * 1.5 / (TEX_M / NT)) / Math.LN2), 0, NMIP - 1);
      pmw[k] = Math.round(255 * U.sstep(0.3, 1.4, fp));
      plodL[k] = U.clamp(Math.round(Math.log(fp * 1.15 / (LACE_M / NT)) / Math.LN2), 0, NMIP - 1);
      phz[k] = U.clamp(1 - Math.exp(-t / 2200), 0, 0.97);
      pch[k] = F.prof(F.ncoord(pwx[k], pwz[k]));
      pnf[k] = 1 / (1 + Math.pow(fp / 1.4, 1.3));
    }
    /* 格子（2画素ごと）。左右と下に余白。模様の座標は「その点の位置＋ずれ」で持ち、ずれを運ぶ */
    GW = (Wb >> 1) + 2 + 2 * mL; GH = (Hb >> 1) + 2 + mB; gn = GW * GH;
    nwx = new Float32Array(gn); nwz = new Float32Array(gn); nfar = new Uint8Array(gn);
    nvx = new Float32Array(gn); nvz = new Float32Array(gn); nprof = new Float32Array(gn); nsh = new Float32Array(gn);
    ns1 = new Float32Array(gn); nc1 = new Float32Array(gn); ns2 = new Float32Array(gn); nc2 = new Float32Array(gn);
    uAx = new Float32Array(gn); uAz = new Float32Array(gn); uBx = new Float32Array(gn); uBz = new Float32Array(gn); fo = new Float32Array(gn);
    uAx2 = new Float32Array(gn); uAz2 = new Float32Array(gn); uBx2 = new Float32Array(gn); uBz2 = new Float32Array(gn); fo2 = new Float32Array(gn);
    for (var gj = 0; gj < GH; gj++) for (var gi = 0; gi < GW; gi++) {
      var id = gj * GW + gi, px = (gi - mL) * 2, py = gj * 2;
      var sx2 = (px + 0.5) * s, sy2 = y0 + (py + 0.5) * sv;
      var w = cam.toWater(sx2, Math.max(sy2, cam.hy + 2), o);
      var wx = w.x, wz = w.z;
      if (wz > 6000) { wx *= 6000 / wz; wz = 6000; }
      if (sy2 < cam.hy + 2) nfar[id] = 1;
      nwx[id] = wx; nwz[id] = wz;
      var nn = F.ncoord(wx, wz);
      nprof[id] = F.prof(nn); nsh[id] = F.shear(nn);
      var p1 = wx * 0.045 + Math.sin(wz * 0.06) * 1.3, p2 = wz * 0.11 + wx * 0.02;
      ns1[id] = Math.sin(p1); nc1[id] = Math.cos(p1); ns2[id] = Math.sin(p2); nc2[id] = Math.cos(p2);
      uAx[id] = offA[0]; uAz[id] = offA[1]; uBx[id] = offB[0]; uBz[id] = offB[1];
      fo[id] = 0;
    }
    /* 映り込み（鏡像）と出力画像 */
    mirror = blurRGBA(UZ.scene.buildMirror(Wb, Hb, y0, s, sv), Wb, Hb);
    mirB = vblur(vblur(mirror, Wb, Hb, 2), Wb, Hb, 2);
    cv = U.makeCanvas(Wb, Hb); cx2 = cv.getContext('2d');
    img = cx2.createImageData(Wb, Hb); buf32 = new Uint32Array(img.data.buffer);
    Wt.ready = true;
    Wt.y0 = y0; Wt.Wb = Wb; Wt.Hb = Hb;
  };
  Wt.target = 86000;

  /* ================= 移流 ================= */
  var foamSrc = [];   /* 外から足す泡 {x,z,r,a} */
  Wt.addFoam = function (x, z, r, a) { foamSrc.push({ x: x, z: z, r: r, a: a }); };

  function sampleGrid(arr, gx, gy) {
    var i0 = gx | 0, j0 = gy | 0, fx = gx - i0, fy = gy - j0, k = j0 * GW + i0;
    var a = arr[k], b = arr[k + 1], c = arr[k + GW], d = arr[k + GW + 1];
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  }

  Wt.update = function (dt) {
    if (!Wt.ready) return;
    var t = F.t, Sx = F.S, Um = F.Umax * Sx * F.dir;
    var cph = Math.cos(F.phi), sph = Math.sin(F.phi);
    var cb1 = Math.cos(t * 0.21), sb1 = Math.sin(t * 0.21), cb2 = Math.cos(t * 0.33), sb2 = Math.sin(t * 0.33);
    var wamp = Sx * F.Umax * 0.25, nv = F.n, AX = F.ax, AZ = F.az, AG = F.aG, ARC = F.arc2, ACUT = F.acut2;
    var i, k, id;
    /* 1) 格子点の流速：まず潮の流れ、次に渦ごとにその近くの格子点へ足す */
    for (id = 0; id < gn; id++) {
      var sp = Um * nprof[id];
      var wv = wamp * (0.22 * (ns1[id] * cb1 - nc1[id] * sb1) + 0.12 * (ns2[id] * cb2 + nc2[id] * sb2));
      nvx[id] = sp * cph + wv * sph; nvz[id] = -sp * sph + wv * cph;
    }
    for (k = 0; k < nv; k++) {
      var cut2 = ACUT[k], R = Math.sqrt(cut2), vx0 = AX[k], vz0 = AZ[k], rc2 = ARC[k], Gk = AG[k];
      var rg = nodeRange(vx0, vz0, R);
      for (var j = rg.j0; j <= rg.j1; j++) {
        var base = j * GW;
        for (var ii = rg.i0; ii <= rg.i1; ii++) {
          id = base + ii;
          var dx = nwx[id] - vx0, dz = nwz[id] - vz0, r2 = dx * dx + dz * dz;
          if (r2 > cut2) continue;
          var f = Gk / (r2 + rc2), q2 = r2 / cut2;
          if (q2 > 0.45) { var tq = (q2 - 0.45) / 0.55; f *= 1 - tq * tq * (3 - 2 * tq); }
          var rr = r2 / rc2, inflow = rr < 0.15 ? 0 : 0.16 * (f < 0 ? -f : f) * (rr > 0.9 ? 1 : (rr - 0.15) / 0.75);
          nvx[id] += -dz * f - inflow * dx; nvz[id] += dx * f - inflow * dz;
        }
      }
    }
    /* 2) 位相 */
    var T = Wt.period;
    ageA += dt; ageB += dt;
    var resetA = false, resetB = false;
    if (ageA >= T) { ageA -= T; resetA = true; offA = [Math.random() * 400, Math.random() * 400]; }
    if (ageB >= T) { ageB -= T; resetB = true; offB = [Math.random() * 400, Math.random() * 400]; }
    /* 3) 逆向きにたどって前の値を拾う。ずれ(新) = ずれ(たどった先) − 速度×dt */
    var f_ = cam.f, ccx = cam.cx, ccy = cam.cy, Hc = cam.Hc, sT = cam.sinT, cT = cam.cosT;
    var tau = Wt.foamTau, dec = Math.exp(-dt / tau);
    var gwMax = GW - 1.001, ghMax = GH - 1.001;
    var sh = Sx * Sx, inv2s = 0.5 / s, inv2v = 0.5 / sv;
    for (var gj = 0; gj < GH; gj++) {
      for (var gi = 0; gi < GW; gi++) {
        id = gj * GW + gi;
        var vx = nvx[id], vz = nvz[id], mx = vx * dt, mz = vz * dt;
        var bx = nwx[id] - mx, bz = nwz[id] - mz;
        if (nfar[id]) {
          uAx2[id] = uAx[id] - mx; uAz2[id] = uAz[id] - mz; uBx2[id] = uBx[id] - mx; uBz2[id] = uBz[id] - mz; fo2[id] = fo[id] * dec;
          continue;
        }
        var zc = Hc * sT + bz * cT, yc = -Hc * cT + bz * sT;
        var gx = (ccx + f_ * bx / zc) * inv2s - 0.25 + mL, gy = (ccy - f_ * yc / zc - y0) * inv2v - 0.25;
        if (gx >= 0 && gy >= 0 && gx < gwMax && gy < ghMax && zc > 0.5) {
          var i0 = gx | 0, j0 = gy | 0, fx = gx - i0, fy = gy - j0, q0 = j0 * GW + i0, q1 = q0 + 1, q2_ = q0 + GW, q3 = q2_ + 1;
          var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
          uAx2[id] = uAx[q0] * w00 + uAx[q1] * w10 + uAx[q2_] * w01 + uAx[q3] * w11 - mx;
          uAz2[id] = uAz[q0] * w00 + uAz[q1] * w10 + uAz[q2_] * w01 + uAz[q3] * w11 - mz;
          uBx2[id] = uBx[q0] * w00 + uBx[q1] * w10 + uBx[q2_] * w01 + uBx[q3] * w11 - mx;
          uBz2[id] = uBz[q0] * w00 + uBz[q1] * w10 + uBz[q2_] * w01 + uBz[q3] * w11 - mz;
          fo2[id] = (fo[q0] * w00 + fo[q1] * w10 + fo[q2_] * w01 + fo[q3] * w11) * dec;
        } else {
          /* 画面の外から入ってくる水：一様に流れてきたとみなす */
          uAx2[id] = offA[0] - vx * ageA; uAz2[id] = offA[1] - vz * ageA;
          uBx2[id] = offB[0] - vx * ageB; uBz2[id] = offB[1] - vz * ageB;
          var pn = Math.sin(bz * 0.31 + t * 0.53 + Math.sin(bz * 0.07 - t * 0.21) * 2.5) * Math.sin(bz * 0.13 - t * 0.37 + 1.3);
          fo2[id] = pn > 0.25 ? 0.7 * sh * (pn - 0.25) * (0.35 + 0.65 * nsh[id] + 0.3 * nprof[id]) : 0;
        }
      }
    }
    /* 入れかえ */
    var tt;
    tt = uAx; uAx = uAx2; uAx2 = tt; tt = uAz; uAz = uAz2; uAz2 = tt;
    tt = uBx; uBx = uBx2; uBx2 = tt; tt = uBz; uBz = uBz2; uBz2 = tt;
    tt = fo; fo = fo2; fo2 = tt;
    if (resetA) for (id = 0; id < gn; id++) { uAx[id] = offA[0]; uAz[id] = offA[1]; }
    if (resetB) for (id = 0; id < gn; id++) { uBx[id] = offB[0]; uBz[id] = offB[1]; }
    /* 4) 渦の泡：ふちのまわりのいくつかの「泡の出口」から出つづける泡は、流れに巻かれてらせんの腕になる
          （流れの可視化の「流脈線」と同じ）。出口は流れより遅くゆっくり回る。中心では吸いこまれて消える */
    for (k = 0; k < nv; k++) {
      var o = F.vort[k], G = Math.abs(o.G), rc = o.rc;
      var str = G / (TAU * rc), pw = U.sat(str / (o.big ? 6 : 2.4)) * (0.35 + 0.65 * Sx);
      if (!o.em) { o.em = []; var ne = o.big ? 5 : 2; for (var e = 0; e < ne; e++) o.em.push({ a: Math.random() * TAU, r: U.rand(1.6, 2.9), w: U.rand(0.7, 1.3) }); }
      if (o.big && o.em.length < 5) o.em.push({ a: Math.random() * TAU, r: U.rand(1.6, 2.9), w: U.rand(0.7, 1.3) });
      var spinDir = o.G > 0 ? 1 : -1, wrot = spinDir * (o.big ? 0.06 : 0.12);
      for (var e2 = 0; e2 < o.em.length; e2++) {
        var em = o.em[e2];
        em.a += wrot * dt * em.w;
        var er = rc * em.r * (o.big ? 1 : 0.8);
        addBlob(o.x + Math.cos(em.a) * er, o.z + Math.sin(em.a) * er, rc * (o.big ? 0.22 : 0.4), 1.5 * pw * dt * em.w, 0.8);
      }
      /* ばらばらの小さな泡 */
      o.puff = (o.puff || 0) + (o.big ? 9 : 2) * pw * dt;
      while (o.puff >= 1) {
        o.puff -= 1;
        var ang = Math.random() * TAU, rr2 = rc * (o.big ? U.rand(1.0, 2.6) : U.rand(0.8, 1.6));
        addBlob(o.x + Math.cos(ang) * rr2, o.z + Math.sin(ang) * rr2, rc * (o.big ? U.rand(0.2, 0.4) : U.rand(0.3, 0.5)), U.rand(0.3, 0.6), 0.85);
      }
      if (o.big && o.D > 0.3) sinkCore(o.x, o.z, rc, dt, o.D);
    }
    /* 5) 橋脚のまわりの白波 */
    var P = UZ.scene.pier;
    addBlob(P.x, P.z - P.hd, P.hw * 1.15, 1.6 * sh * dt, 0.5);
    addBlob(P.x + F.dir * (P.hw + 10), P.z - P.hd * 0.4, P.hw * 0.9, 1.0 * sh * dt, 0.7);
    /* 6) 外から足す泡（なぞった跡など） */
    for (i = 0; i < foamSrc.length; i++) { var fs = foamSrc[i]; addBlob(fs.x, fs.z, fs.r, fs.a, 1); }
    foamSrc.length = 0;
  };

  /* 世界の点のまわりの格子点を集める */
  var pp = {}, pa = {}, pb = {}, pc = {}, pd = {};
  function nodeRange(x, z, R) {
    var a = cam.P(x - R, 0, z - R, pa), b = cam.P(x + R, 0, z - R, pb), c = cam.P(x - R, 0, z + R, pc), d = cam.P(x + R, 0, z + R, pd);
    var sx0 = Math.min(a.x, c.x), sx1 = Math.max(b.x, d.x), sy0 = Math.min(c.y, d.y), sy1 = Math.max(a.y, b.y);
    pp.i0 = Math.max(0, Math.floor((sx0 / s - 0.5) * 0.5 + mL)); pp.i1 = Math.min(GW - 1, Math.ceil((sx1 / s - 0.5) * 0.5 + mL));
    pp.j0 = Math.max(0, Math.floor(((sy0 - y0) / sv - 0.5) * 0.5)); pp.j1 = Math.min(GH - 1, Math.ceil(((sy1 - y0) / sv - 0.5) * 0.5));
    return pp;
  }
  function addBlob(x, z, R, amt, cap) {
    if (amt <= 0) return;
    var r = nodeRange(x, z, R), R2 = R * R;
    for (var j = r.j0; j <= r.j1; j++) for (var i = r.i0; i <= r.i1; i++) {
      var id = j * GW + i, dx = nwx[id] - x, dz = nwz[id] - z, d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      var w = 1 - d2 / R2;
      fo[id] = Math.min(cap === undefined ? 1.2 : Math.max(cap, fo[id]), fo[id] + amt * w * w);
    }
  }
  function sinkCore(x, z, rc, dt, D) {
    var r = nodeRange(x, z, rc * 0.9), R2 = rc * rc * 0.8, sink = Math.exp(-dt * 2.2 * U.sat(D * 0.5));
    for (var j = r.j0; j <= r.j1; j++) for (var i = r.i0; i <= r.i1; i++) {
      var id = j * GW + i, dx = nwx[id] - x, dz = nwz[id] - z, d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      fo[id] *= U.lerp(sink, 1, d2 / R2);
    }
  }

  /* ================= 描画 ================= */
  var DEEP = [14, 56, 74], MID = [24, 92, 104], AER = [70, 156, 156], HZ = [196, 214, 226];
  Wt.colors = { DEEP: DEEP, MID: MID, AER: AER };
  var dXa = new Float32Array(16), dZa = new Float32Array(16), dDa = new Float32Array(16), dRa = new Float32Array(16), dCa = new Float32Array(16), dQa = new Float32Array(16), dOa = new Float32Array(16);

  Wt.render = function () {
    if (!Wt.ready) return;
    var sun = UZ.sun;
    var nv = F.n, AX = F.ax, AZ = F.az, AD = F.aD, ARC = F.arc2, ADC = F.aDc;
    var i, j, k, nd = 0;
    /* 深いくぼみのある渦だけを視差の計算に使う */
    var bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
    for (k = 0; k < nv && nd < 16; k++) if (AD[k] > 0.1) {
      /* くぼみは半径 3.5rc で 0 になるように（高さが連続） */
      var Rc2 = ARC[k] * 12.25, qc = ARC[k] / (Rc2 + ARC[k]);
      dXa[nd] = AX[k]; dZa[nd] = AZ[k]; dDa[nd] = AD[k] / (1 - qc); dRa[nd] = ARC[k]; dCa[nd] = Rc2; dQa[nd] = qc; dOa[nd] = AD[k]; nd++;
      var Rc = Math.sqrt(Rc2);
      var pn = cam.P(AX[k], 0, AZ[k] - Rc, pa), pf = cam.P(AX[k], 0, AZ[k] + Rc, pb), pl = cam.P(AX[k] - Rc, 0, AZ[k] - Rc, pc), pr = cam.P(AX[k] + Rc, 0, AZ[k] - Rc, pd);
      bx0 = Math.min(bx0, pl.x / s - 1); bx1 = Math.max(bx1, pr.x / s + 1); by0 = Math.min(by0, (pf.y - y0) / sv - 1); by1 = Math.max(by1, (pn.y - y0) / sv + 1);
    }
    var T = Wt.period, wA = 1 - Math.abs(1 - 2 * ageA / T), wB = 1 - wA;
    var chop = Wt.chop;
    var invT = NT / TEX_M, invL = NT / LACE_M, invR = ROUGH_N / ROUGH_M;
    var sx_ = sun.x, sy_ = sun.y, sz_ = sun.z;
    var Kr = cam.f / s * 0.9, Krv = cam.f / sv * 0.9;
    var mir = mirror, mb = mirB, out = buf32;
    var dR = DEEP[0], dG = DEEP[1], dB = DEEP[2], mR = MID[0] - dR, mG = MID[1] - dG, mBc = MID[2] - dB;
    var aR = AER[0], aG = AER[1], aB = AER[2];
    var hR = HZ[0], hG = HZ[1], hB = HZ[2];
    var turb = 0.22 * F.S * chop, calmK = 1 - 0.55 * Wt.calm;

    /* 水平線より上の行は鏡像（空・陸の映り込み）で埋める */
    for (j = 0; j < jStart; j++) for (i = 0; i < Wb; i++) { k = j * Wb + i; var m4 = k * 4; out[k] = 0xff000000 | (mir[m4 + 2] << 16) | (mir[m4 + 1] << 8) | mir[m4]; }

    for (j = jStart; j < Hb; j++) {
      var gj0 = j >> 1, fy = (j & 1) * 0.5, row = j * Wb, grow = gj0 * GW + mL;
      for (i = 0; i < Wb; i++) {
        k = row + i;
        var t = pt[k];
        if (t < 0) { var m40 = k * 4; out[k] = 0xff000000 | (mir[m40 + 2] << 16) | (mir[m40 + 1] << 8) | mir[m40]; continue; }
        var ddx = pdx[k], ddy = pdy[k], ddz = pdz[k];
        var x = ddx * t, z = ddz * t;
        /* 模様の座標 = 位置 + ずれ（いちばん近い格子点） */
        var gk = grow + (i >> 1);
        var ax = x + uAx[gk], az = z + uAz[gk], bx = x + uBx[gk], bz = z + uBz[gk];
        /* 泡（あるときだけ双一次補間） */
        var f0 = fo[gk], f1 = fo[gk + 1], f2 = fo[gk + GW], f3 = fo[gk + GW + 1], foam = 0;
        if (f0 + f1 + f2 + f3 > 0.04) {
          var fx = (i & 1) * 0.5;
          foam = (f0 + (f1 - f0) * fx) * (1 - fy) + (f2 + (f3 - f2) * fx) * fy;
        }
        /* 渦のくぼみ：視線との交点をずらす */
        var hgx = 0, hgz = 0, hh = 0, deep = 0;
        if (nd && i >= bx0 && i <= bx1 && j >= by0 && j <= by1) {
          var xs = x, zs = z, sft = 0;
          for (var it = 0; it < 2; it++) {
            hh = 0; hgx = 0; hgz = 0;
            for (var d = 0; d < nd; d++) {
              var ex = xs - dXa[d], ez = zs - dZa[d], r2 = ex * ex + ez * ez;
              if (r2 > dCa[d]) continue;
              var rc2 = dRa[d], den = r2 + rc2, qq = rc2 / den, D = dDa[d];
              hh -= D * (qq - dQa[d]); var kk = 2 * D * qq / den; hgx += kk * ex; hgz += kk * ez;
              var Do = dOa[d];
              if (Do > 0.5) { var dq = qq * (Do > 2.5 ? 1 : Do * 0.4); if (dq > deep) deep = dq; }
            }
            if (hh === 0) break;
            sft = hh / ddy;          /* hh<0, ddy<0 → 奥へ */
            xs = x + ddx * sft; zs = z + ddz * sft;
          }
          if (hh !== 0) { var ox = xs - x, oz = zs - z; ax += ox; az += oz; bx += ox; bz += oz; }
        }
        /* さざ波の法線（2位相） */
        var lod = plod[k], NM = nmX[lod], sz = NT >> lod, msk = sz - 1, sc = invT / (1 << lod);
        var ia = ((((ax * sc) | 0) & msk) + ((((az * sc) | 0) & msk) * sz)) << 1;
        var ib = ((((bx * sc) | 0) & msk) + ((((bz * sc) | 0) & msk) * sz)) << 1;
        var nx = (NM[ia] * wA + NM[ib] * wB) * NSC, nz = (NM[ia + 1] * wA + NM[ib + 1] * wB) * NSC;
        if (lod === 0) {
          /* 手前だけ：細かいさざ波を重ねる（向きを変えて 3.7 倍の細かさ） */
          var sc2 = invT * 3.7;
          var ja = ((((az * sc2 + 77) | 0) & 255) + ((((-ax * sc2) | 0) & 255) << 8)) << 1;
          var jb = ((((bz * sc2 + 77) | 0) & 255) + ((((-bx * sc2) | 0) & 255) << 8)) << 1;
          nx += (NM[ja] * wA + NM[jb] * wB) * NSC * 0.45; nz += (NM[ja + 1] * wA + NM[jb + 1] * wB) * NSC * 0.45;
        }
        /* あらさ：本流ほど波立つ、潮目のむら */
        var rv = rough[(((x * invR) | 0) & 63) + ((((z * invR) | 0) & 63) << 6)];
        var pc_ = pch[k];
        var rgh = (rv * (0.5 + 0.8 * pc_ * chop) + 0.2) * pnf[k] * calmK;
        nx = nx * rgh - hgx; nz = nz * rgh - hgz;
        var s2 = nx * nx + nz * nz, il = s2 < 0.2 ? 1 - s2 * (0.5 - 0.375 * s2) : 1 / Math.sqrt(1 + s2);
        var Nx = nx * il, Ny = il, Nz = nz * il;
        /* フレネル */
        var cosi = -(ddx * Nx + ddy * Ny + ddz * Nz);
        if (cosi < 0.02) cosi = 0.02;
        var Fr = FR[(cosi * 255) | 0];
        /* 映り込み（鏡像を法線でずらして読む） */
        var rxp = i + ((Nx * Kr * (0.15 - ddy * 1.6)) | 0), ryp = j - ((Nz * Krv * 0.55) | 0);
        if (rxp < 0) rxp = 0; else if (rxp >= Wb) rxp = Wb - 1;
        if (ryp < 0) ryp = 0; else if (ryp >= Hb) ryp = Hb - 1;
        var mi = (ryp * Wb + rxp) * 4;
        /* 水の色：深い青緑。光の側を向いた波・泡の下の気泡で明るく、くぼみの奥は暗い */
        var up = 0.8 + 1.9 * (Nx * sx_ + Nz * sz_) - 1.4 * (1 - Ny);
        if (up < 0.35) up = 0.35;
        var aer = foam * 0.8 + turb * (1 - rv) * pc_; if (aer > 1) aer = 1;
        var mid = 0.3 + 0.45 * pc_;
        var bR = (dR + mR * mid) * up, bG = (dG + mG * mid) * up, bB = (dB + mBc * mid) * up;
        bR += (aR - bR) * aer * 0.7; bG += (aG - bG) * aer * 0.7; bB += (aB - bB) * aer * 0.7;
        if (deep > 0) { var dk = 1 - 0.62 * deep * (0.4 + 0.6 * deep); bR *= dk; bG *= dk; bB *= dk; }
        var rR = mir[mi], rG = mir[mi + 1], rB = mir[mi + 2], mw = pmw[k];
        if (mw) { mw *= 0.0039216; rR += (mb[mi] - rR) * mw; rG += (mb[mi + 1] - rG) * mw; rB += (mb[mi + 2] - rB) * mw; }
        if (deep > 0) {
          /* くぼみの中では、映るのは空ではなく向こう側の水の壁 */
          var oc = deep * 1.8; if (oc > 1) oc = 1;
          rR += (bR * 0.8 - rR) * oc; rG += (bG * 0.8 - rG) * oc; rB += (bB * 0.8 - rB) * oc;
        }
        var cR = bR + (rR - bR) * Fr, cG = bG + (rG - bG) * Fr, cB = bB + (rB - bB) * Fr;
        /* 太陽のきらめき */
        var dn = ddx * Nx + ddy * Ny + ddz * Nz;
        var sd = (ddx - 2 * dn * Nx) * sx_ + (ddy - 2 * dn * Ny) * sy_ + (ddz - 2 * dn * Nz) * sz_;
        if (sd > 0.985) { var sp = (sd - 0.985) * 66.7; sp = sp * sp * 260 * (1 - deep); cR += sp; cG += sp; cB += sp * 0.95; }
        /* 泡（レースの模様で、濃いほど白く広く） */
        if (foam > 0.03) {
          var ll = plodL[k], LA = lace[ll], lsz = NT >> ll, lm = lsz - 1, lsc = invL / (1 << ll);
          var la = LA[(((ax * lsc * 0.55) | 0) & lm) + ((((az * lsc) | 0) & lm) * lsz)] * wA + LA[(((bx * lsc * 0.55) | 0) & lm) + ((((bz * lsc) | 0) & lm) * lsz)] * wB;
          la *= 0.0039216;
          var cov = (foam * 1.45 - (1 - la)) * 1.9;
          if (cov > 0) {
            if (cov > 1) cov = 1;
            cov *= 0.94;
            var lit = 0.84 + 0.2 * Ny + 0.25 * (Nx * sx_ + Nz * sz_) - 0.32 * deep;
            cR += (236 * lit - cR) * cov; cG += (243 * lit - cG) * cov; cB += (244 * lit - cB) * cov;
          }
        }
        /* 遠くのかすみ */
        var hz = phz[k];
        cR += (hR - cR) * hz; cG += (hG - cG) * hz; cB += (hB - cB) * hz;
        out[k] = 0xff000000 | ((cB > 255 ? 255 : cB < 0 ? 0 : cB) << 16) | ((cG > 255 ? 255 : cG < 0 ? 0 : cG) << 8) | (cR > 255 ? 255 : cR < 0 ? 0 : cR);
      }
    }
    cx2.putImageData(img, 0, 0);
  };

  Wt.draw = function (ctx) {
    if (!Wt.ready) return;
    ctx.imageSmoothingEnabled = true;
    try { ctx.imageSmoothingQuality = 'high'; } catch (e) {}
    ctx.drawImage(cv, 0, 0, Wb, Hb, 0, y0, Wb * s, Hb * sv);
  };

  /* 海面の泡の量（浮かぶもの・音のため） */
  Wt.stats = function () { var mx = 0, sm = 0; for (var i = 0; i < gn; i++) { if (fo[i] > mx) mx = fo[i]; sm += fo[i]; } return { max: mx, mean: sm / gn, gn: gn }; };
  Wt.bench = function (n) { var t0 = performance.now(); for (var i = 0; i < n; i++) Wt.render(); return (performance.now() - t0) / n; };
  Wt.foamAt = function (x, z) {
    if (!Wt.ready) return 0;
    var p = cam.P(x, 0, z, pa), gx = (p.x / s - 0.5) * 0.5 + mL, gy = ((p.y - y0) / sv - 0.5) * 0.5;
    if (gx < 0 || gy < 0 || gx >= GW - 1.001 || gy >= GH - 1.001) return 0;
    return sampleGrid(fo, gx, gy);
  };
})(window);
