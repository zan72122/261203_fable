/* 雪見温泉 — お湯の面
   ・高さの格子（2.5cm）で波を計算する（なぞった跡・雪の粒・湯口の落ち湯）
   ・低い解像度のバッファに、1画素ずつ「映り込み」と「底の石が透けて見える色」を波の傾きでずらして合成
   ・湯の花のにごり（乳白色）も同じところで混ぜる */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view, S = YK.scene;
  var W = YK.water = { q: 0.5 };

  /* 格子（世界の座標） */
  var X0 = -3.05, X1 = 3.05, Z0 = 0.55, Z1 = 5.5, C = 0.025;
  var NX = Math.round((X1 - X0) / C), NZ = Math.round((Z1 - Z0) / C), N = NX * NZ;
  var h0 = new Float32Array(N), h1 = new Float32Array(N), mask = new Uint8Array(N);
  var sx = new Float32Array(N), sz = new Float32Array(N);
  /* にごり（湯の花）用の粗い格子 */
  var TC = 0.1, TX = Math.round((X1 - X0) / TC), TZ = Math.round((Z1 - Z0) / TC), turb = new Float32Array(TX * TZ), turb2 = new Float32Array(TX * TZ);
  /* 風のさざなみ（小さな繰り返し模様。1マス＝格子1マス、2.5cm） */
  var RT = 128, rsx = new Float32Array(RT * RT), rsz = new Float32Array(RT * RT);
  (function () {
    var r = U.rng(9), waves = [];
    for (var k = 0; k < 14; k++) {
      var kz = Math.round(r.range(3, 26)), kx = Math.round(r.range(-14, 14));
      waves.push({ kx: kx, kz: kz, a: r.range(0.4, 1) / Math.sqrt(kx * kx + kz * kz), p: r() * 6.28 });
    }
    for (var j = 0; j < RT; j++) for (var i = 0; i < RT; i++) {
      var ax = 0, az = 0;
      for (var w = 0; w < waves.length; w++) {
        var q = waves[w], ph = (q.kx * i + q.kz * j) / RT * U.TAU + q.p, c = Math.cos(ph) * q.a;
        ax += c * q.kx; az += c * q.kz;
      }
      rsx[j * RT + i] = ax / 14 * 0.25; rsz[j * RT + i] = az / 14 * 0.25;
    }
  })();

  W.inPool = function (x, z) {
    if (z < 0.62 || z > S.farEdge(x) - 0.03) return false;
    var sd = S.side - 0.06 * Math.max(0, 5 - z);
    if (Math.abs(x) > sd) return false;
    return true;
  };
  function buildMask() {
    for (var j = 0; j < NZ; j++) for (var i = 0; i < NX; i++) {
      var x = X0 + (i + 0.5) * C, z = Z0 + (j + 0.5) * C, m = W.inPool(x, z) ? 1 : 0;
      if (m) {
        /* 岩が湯の中に少し出ているところ */
        for (var k = 0; k < S.rocks.length; k++) {
          var rk = S.rocks[k], dx = (x - rk.x) / (rk.w * 0.46), dz = (z - rk.z) / 0.2;
          if (dx * dx + dz * dz < 1) { m = 0; break; }
        }
      }
      mask[j * NX + i] = (i === 0 || j === 0 || i === NX - 1 || j === NZ - 1) ? 0 : m;
    }
  }

  /* ---------- 波の計算 ---------- */
  var C2 = 0.085, DAMP = 0.994, acc = 0;
  function step() {
    var a = h0, b = h1;
    for (var j = 1; j < NZ - 1; j++) {
      var o = j * NX;
      for (var i = 1; i < NX - 1; i++) {
        var k = o + i;
        if (!mask[k]) { a[k] = 0; continue; }
        var c = b[k], lap = b[k - 1] + b[k + 1] + b[k - NX] + b[k + NX] - 4 * c;
        a[k] = (c + (c - a[k]) * DAMP + C2 * lap) * 0.9995;
      }
    }
    h0 = b; h1 = a;
  }
  function slopes() {
    var h = h1;
    for (var j = 1; j < NZ - 1; j++) {
      var o = j * NX;
      for (var i = 1; i < NX - 1; i++) {
        var k = o + i;
        sx[k] = (h[k + 1] - h[k - 1]) * 0.5; sz[k] = (h[k + NX] - h[k - NX]) * 0.5;
      }
    }
  }
  /* 指・雪・湯口から：小さな山（またはくぼみ）を足す */
  W.poke = function (x, z, amp, rad) {
    var ci = (x - X0) / C, cj = (z - Z0) / C, R = Math.max(1, rad / C), R2 = R * R, ir = Math.ceil(R * 1.8);
    var i0 = Math.max(1, Math.floor(ci - ir)), i1 = Math.min(NX - 2, Math.ceil(ci + ir));
    var j0 = Math.max(1, Math.floor(cj - ir)), j1 = Math.min(NZ - 2, Math.ceil(cj + ir));
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var k = j * NX + i; if (!mask[k]) continue;
      var dx = i - ci, dz = j - cj, d2 = (dx * dx + dz * dz) / R2;
      if (d2 > 3.2) continue;
      var v = amp * Math.exp(-d2 * 1.5);
      h1[k] += v; h0[k] += v * 0.6;
    }
  };
  W.heightAt = function (x, z) {
    var i = ((x - X0) / C) | 0, j = ((z - Z0) / C) | 0;
    if (i < 1 || j < 1 || i >= NX - 1 || j >= NZ - 1) return 0;
    return h1[j * NX + i];
  };
  W.slopeAt = function (x, z, out) {
    var i = ((x - X0) / C) | 0, j = ((z - Z0) / C) | 0;
    if (i < 1 || j < 1 || i >= NX - 1 || j >= NZ - 1) { out.x = 0; out.z = 0; return out; }
    out.x = sx[j * NX + i]; out.z = sz[j * NX + i]; return out;
  };

  /* ---------- にごり（湯の花の乳白色） ---------- */
  W.turbAdd = function (x, z, amt, rad) {
    var ci = (x - X0) / TC, cj = (z - Z0) / TC, R = rad / TC, ir = Math.ceil(R * 1.5);
    for (var j = Math.max(0, Math.floor(cj - ir)); j <= Math.min(TZ - 1, Math.ceil(cj + ir)); j++)
      for (var i = Math.max(0, Math.floor(ci - ir)); i <= Math.min(TX - 1, Math.ceil(ci + ir)); i++) {
        var dx = i - ci, dz = j - cj, d2 = (dx * dx + dz * dz) / (R * R);
        if (d2 < 2.2) { var k = j * TX + i; turb[k] = Math.min(1, turb[k] + amt * Math.exp(-d2 * 1.6)); }
      }
  };
  /* ゆっくりした湯の流れ（湯口から外へ＋大きなうず＋風に押される） */
  W.flowAt = function (x, z, out) {
    var sp = S.spout, dx = x - sp.x, dz = z - (sp.z - 0.25), d = Math.sqrt(dx * dx + dz * dz) + 0.2;
    var k = 0.1 * Math.exp(-d / 1.4) / d * W.surge;
    var cx = x - 0, cz = z - 3.2;
    out.x = dx * k - cz * 0.018 + W.windX * 0.035;
    out.z = dz * k + cx * 0.018;
    return out;
  };
  W.surge = 1; W.windX = 0;
  var fl = { x: 0, z: 0 }, turbT = 0;
  function turbStep(dt) {
    /* 流れにのせて動かし、少しずつひろげる（粗い格子なので軽い） */
    var a = turb, b = turb2;
    for (var j = 0; j < TZ; j++) for (var i = 0; i < TX; i++) {
      var x = X0 + (i + 0.5) * TC, z = Z0 + (j + 0.5) * TC;
      W.flowAt(x, z, fl);
      var si = i - fl.x * dt / TC, sj = j - fl.z * dt / TC;
      si = U.clamp(si, 0, TX - 1.001); sj = U.clamp(sj, 0, TZ - 1.001);
      var i0 = si | 0, j0 = sj | 0, fx = si - i0, fz = sj - j0, k0 = j0 * TX + i0;
      var v = (a[k0] * (1 - fx) + a[k0 + 1] * fx) * (1 - fz) + (a[k0 + TX] * (1 - fx) + a[k0 + TX + 1] * fx) * fz;
      b[j * TX + i] = v;
    }
    /* ひろがり（少しずつうすれる） */
    var D = Math.min(0.2, dt * 1.2), keep = Math.exp(-dt * 0.02);
    for (j = 1; j < TZ - 1; j++) for (i = 1; i < TX - 1; i++) {
      var k = j * TX + i;
      a[k] = (b[k] + D * (b[k - 1] + b[k + 1] + b[k - TX] + b[k + TX] - 4 * b[k])) * keep;
    }
  }
  W.turbMean = 0;

  /* ---------- 描画バッファ ---------- */
  var buf, bctx, img, px32, bw = 0, bh = 0, rows, refl, bot, yW0;
  var rowZ, rowF, rowKR, rowKT, rowGz, rowGx0, rowDgx, rowY, rowLvl, rowTz, rowA;
  W.build = function () {
    buildMask();
    var q = W.q, H = V.H, Wd = V.W;
    yW0 = Math.max(0, Math.floor(V.py(0, Z1 - 0.05)) - 1);
    /* 大きな画面でも1画素ずつの計算が増えすぎないように（約13万画素まで） */
    var est = Wd * q * (H - yW0) * (0.28 * Math.min(1, q * 1.7) + 0.72 * q * 0.85);
    if (est > 130000) q *= Math.sqrt(130000 / est);
    W.qEff = q;
    /* 奥（遠く）は細かく、手前は粗く：帯ごとに縦の解像度を変える */
    var ySplit = yW0 + (H - yW0) * 0.28;
    var bands = [{ y0: yW0, y1: ySplit, qy: Math.min(1, q * 1.7) }, { y0: ySplit, y1: H, qy: q * 0.85 }];
    rows = [];
    bands.forEach(function (bd) {
      var n = Math.max(1, Math.round((bd.y1 - bd.y0) * bd.qy));
      bd.n = n; bd.r0 = rows.length;
      for (var j = 0; j < n; j++) rows.push(bd.y0 + (j + 0.5) * (bd.y1 - bd.y0) / n);
    });
    W.bands = bands;
    bw = Math.max(16, Math.round(Wd * q)); bh = rows.length;
    buf = U.makeCanvas(bw, bh); bctx = buf.getContext('2d');
    img = bctx.createImageData(bw, bh); px32 = new Uint32Array(img.data.buffer);
    /* 行ごとの値 */
    rowZ = new Float32Array(bh); rowF = new Float32Array(bh); rowKR = new Float32Array(bh); rowKT = new Float32Array(bh);
    rowGz = new Float32Array(bh); rowGx0 = new Float32Array(bh); rowDgx = new Float32Array(bh); rowY = new Float32Array(bh);
    rowLvl = new Uint8Array(bh); rowTz = new Int32Array(bh); rowA = new Float32Array(bh);
    var f = V.f, h = V.eyeH;
    for (var j = 0; j < bh; j++) {
      var y = rows[j], z = V.zAt(y);
      rowY[j] = y; rowZ[j] = z;
      var ct = h / Math.sqrt(h * h + z * z), F = 0.02 + 0.98 * Math.pow(1 - ct, 5);
      rowF[j] = F;
      rowKR[j] = 2 * f * q * 0.45;                 /* 映り込みのずれ（バッファの画素／傾き1あたり） */
      rowKT[j] = 0.25 * 0.5 * f / z * q;            /* 底の透けのずれ */
      rowGz[j] = (z - Z0) / C;
      var x0 = V.xAt(0, z), x1 = V.xAt(Wd, z);
      rowGx0[j] = (x0 - X0) / C; rowDgx[j] = (x1 - x0) / C / bw;
      /* 1行が格子何マス分か：多ければ傾きの値を大きくぼかしてある方を使う */
      var dzRow = z * z / (f * h) * (rows[1] - rows[0] || 1);
      rowLvl[j] = dzRow / C > 1.6 ? 1 : 0;
      rowTz[j] = U.clamp(Math.floor((z - Z0) / TC), 0, TZ - 1);
      /* さざなみの模様が画素より細かい行は弱める（ちらつき防止） */
      var texPerPx = Math.max((x1 - x0) / C / bw, dzRow / C);
      rowA[j] = Math.min(1, 1 / Math.max(0.5, texPerPx * 1.2));
    }
    /* 映り込み */
    var rc = U.makeCanvas(bw, bh), rx = rc.getContext('2d');
    /* 帯ごとに縦の倍率が違うので、帯ごとに描いて貼る */
    bands.forEach(function (bd) {
      var c = U.makeCanvas(bw, bd.n), x = c.getContext('2d');
      x.setTransform(q, 0, 0, bd.n / (bd.y1 - bd.y0), 0, -bd.y0 * bd.n / (bd.y1 - bd.y0));
      S.mir = true;
      S.drawReflScene(x);
      S.mir = false;
      rx.drawImage(c, 0, bd.r0);
    });
    /* ごく細かい波で映り込みは少しにじむ */
    var rid = rx.getImageData(0, 0, bw, bh);
    U.boxBlur(rid.data, bw, bh, 1);
    refl = rid.data;
    buildBottom();
    W.yW0 = yW0;
    slopes();
  };

  /* 底の石（湯を通して見える色）を作りおく */
  function buildBottom() {
    bot = new Uint8ClampedArray(bw * bh * 3);
    var h = V.eyeH, L = S.lamp, waterC = [11, 26, 30];
    for (var j = 0; j < bh; j++) {
      var z = rowZ[j];
      for (var i = 0; i < bw; i++) {
        var x = V.xAt((i + 0.5) / W.qEff, z), d = Math.sqrt(x * x + z * z);
        var si = d / Math.sqrt(d * d + h * h), st = si / 1.333, tt = st / Math.sqrt(1 - st * st), ct = Math.sqrt(1 - st * st);
        var edge = Math.min(1, Math.max(0, (S.farEdge(x) - z) / 0.9), Math.max(0, (S.side - Math.abs(x)) / 0.7));
        var D = 0.25 + 0.4 * U.smooth(edge);
        var bx = x + x / d * D * tt, bz = z + z / d * D * tt;
        /* 平たい石を敷きつめた底（ボロノイ） */
        var cs = 0.22, gx = bx / cs, gz = bz / cs, ix = Math.floor(gx), iz = Math.floor(gz), best = 9, sec = 9, bid = 0;
        for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++) {
          var cx = ix + a, cz = iz + b, hx = U.hash2(cx, cz, 3), hz = U.hash2(cx, cz, 4);
          var px = cx + 0.15 + hx * 0.7 - gx, pz = cz + 0.15 + hz * 0.7 - gz, dd = Math.sqrt(px * px + pz * pz);
          if (dd < best) { sec = best; best = dd; bid = U.hash2(cx, cz, 5); } else if (dd < sec) sec = dd;
        }
        var gap = U.smooth((sec - best) / 0.06);
        var tone = 0.75 + bid * 0.3, nn = U.noise2(bx * 14, bz * 14, 7) * 0.2 + 0.88 + (U.noise2(bx * 3, bz * 3, 8) - 0.5) * 0.3;
        var sr = 70 * tone * nn, sg = 66 * tone * nn, sb = 60 * tone * nn;
        sr *= 0.7 + 0.3 * gap; sg *= 0.7 + 0.3 * gap; sb *= 0.7 + 0.3 * gap;
        /* 光：空のうす明かり＋灯籠 */
        var dx = bx - L.x, dz = bz - L.z, lp = 1 / (1 + (dx * dx + dz * dz + 1.4) * 0.6);
        var lr = 0.55 + lp * 1.6, lg = 0.6 + lp * 1.05, lb = 0.75 + lp * 0.45;
        sr *= lr; sg *= lg; sb *= lb;
        /* 湯の中を通る間に色がつく */
        var path = D / ct, att = Math.exp(-path * 2.2);
        var k = (j * bw + i) * 3;
        bot[k] = sr * att + waterC[0] * (1 - att);
        bot[k + 1] = sg * att + waterC[1] * (1 - att);
        bot[k + 2] = sb * att + waterC[2] * (1 - att);
      }
    }
  }

  /* ---------- 毎フレーム ---------- */
  var t = 0, sx1 = null, sz1 = null;
  W.update = function (dt) {
    t += dt;
    acc += dt;
    var n = 0;
    while (acc >= 1 / 60 && n < 3) { step(); acc -= 1 / 60; n++; }
    if (acc > 0.1) acc = 0;
    turbT += dt;
    if (turbT > 0.1) { turbStep(turbT); turbT = 0; }
    slopes();
  };
  /* 遠くの行に使う、ぼかした傾き */
  function blurSlopes() {
    if (!sx1) { sx1 = new Float32Array(N); sz1 = new Float32Array(N); }
    for (var j = 2; j < NZ - 2; j++) {
      var o = j * NX;
      for (var i = 2; i < NX - 2; i++) {
        var k = o + i;
        sx1[k] = (sx[k] * 2 + sx[k - NX] + sx[k + NX] + sx[k - 2 * NX] * 0.5 + sx[k + 2 * NX] * 0.5) / 5;
        sz1[k] = (sz[k] * 2 + sz[k - NX] + sz[k + NX] + sz[k - 2 * NX] * 0.5 + sz[k + 2 * NX] * 0.5) / 5;
      }
    }
  }

  W.render = function (ctx, ripple) {
    if (!buf) return;
    blurSlopes();
    var R = refl, B = bot, out = px32, w = bw, hgt = bh;
    var rip = ripple || 0, rOffX = (t * 9 * (0.3 + W.windX * 3)) % RT + RT, rOffZ = (t * 2.5) % RT + RT, wind = W.windX;
    var milkR = W.milk[0], milkG = W.milk[1], milkB = W.milk[2];
    var Lx = S.lamp.x, Lz = S.lamp.z;
    for (var j = 0; j < hgt; j++) {
      var z = rowZ[j], gz = rowGz[j], jz = gz | 0, fz = gz - jz, F0 = rowF[j], KR = rowKR[j], KT = rowKT[j];
      var gx = rowGx0[j], dgx = rowDgx[j], useL1 = rowLvl[j], tzo = rowTz[j] * TX, o = j * w;
      var SX = useL1 ? sx1 : sx, SZ = useL1 ? sz1 : sz;
      var inZ = jz >= 1 && jz < NZ - 2;
      var vz = gz + rOffZ, ivz = vz | 0, fvz = vz - ivz, rzRow = (ivz & 127) * RT, rzRow2 = ((ivz + 1) & 127) * RT, ripA = rip * rowA[j];
      var farE = 0;
      for (var i = 0; i < w; i++, gx += dgx) {
        var ix = gx | 0, nx = 0, nz = 0;
        if (inZ && ix >= 1 && ix < NX - 2) {
          var fx = gx - ix, k = jz * NX + ix;
          var a0 = SX[k] + (SX[k + 1] - SX[k]) * fx, a1 = SX[k + NX] + (SX[k + NX + 1] - SX[k + NX]) * fx;
          var b0 = SZ[k] + (SZ[k + 1] - SZ[k]) * fx, b1 = SZ[k + NX] + (SZ[k + NX + 1] - SZ[k + NX]) * fx;
          nx = (a0 + (a1 - a0) * fz) * 40; nz = (b0 + (b1 - b0) * fz) * 40;
        }
        /* 風のさざなみ（なめらかに補間） */
        if (ripA > 0.002) {
          var ux = gx + rOffX, iu = ux | 0, fu = ux - iu, i00 = rzRow + (iu & 127), i01 = rzRow + ((iu + 1) & 127), i10 = rzRow2 + (iu & 127), i11 = rzRow2 + ((iu + 1) & 127);
          nx += ((rsx[i00] + (rsx[i01] - rsx[i00]) * fu) * (1 - fvz) + (rsx[i10] + (rsx[i11] - rsx[i10]) * fu) * fvz) * ripA;
          nz += ((rsz[i00] + (rsz[i01] - rsz[i00]) * fu) * (1 - fvz) + (rsz[i10] + (rsz[i11] - rsz[i10]) * fu) * fvz) * ripA;
        }
        /* 映り込み（傾きでずれる。ずれすぎないように） */
        if (nx > 0.12) nx = 0.12; else if (nx < -0.12) nx = -0.12;
        if (nz > 0.12) nz = 0.12; else if (nz < -0.12) nz = -0.12;
        var fxr = i + nx * KR, fyr = j + nz * KR * 0.8;
        if (fxr < 0) fxr = 0; else if (fxr > w - 1.001) fxr = w - 1.001;
        if (fyr < 0) fyr = 0; else if (fyr > hgt - 1.001) fyr = hgt - 1.001;
        var rx0 = fxr | 0, ry0 = fyr | 0, ax = fxr - rx0, ay = fyr - ry0;
        var q00 = (ry0 * w + rx0) << 2, q10 = q00 + 4, q01 = q00 + (w << 2), q11 = q01 + 4;
        var w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        var Rr = R[q00] * w00 + R[q10] * w10 + R[q01] * w01 + R[q11] * w11;
        var Rg = R[q00 + 1] * w00 + R[q10 + 1] * w10 + R[q01 + 1] * w01 + R[q11 + 1] * w11;
        var Rb = R[q00 + 2] * w00 + R[q10 + 2] * w10 + R[q01 + 2] * w01 + R[q11 + 2] * w11;
        /* 灯りのようにとても明るいものは、映り込みでも明るく光る */
        var lum = Rr + Rg + Rb;
        if (lum > 540 && Rr > Rb * 1.05) { var bk = 1 + (lum - 540) * 0.011; if (bk > 2.3) bk = 2.3; Rr *= bk; Rg *= 1 + (bk - 1) * 0.55; Rb *= 1 + (bk - 1) * 0.05; }
        /* 底の透け */
        var tx = (i + nx * KT) | 0, ty = (j + nz * KT) | 0;
        if (tx < 0) tx = 0; else if (tx >= w) tx = w - 1;
        if (ty < 0) ty = 0; else if (ty >= hgt) ty = hgt - 1;
        var ti = (ty * w + tx) * 3;
        var F = F0 - nz * 0.9 + (nx * nx + nz * nz) * 0.6;
        if (F < 0.02) F = 0.02; else if (F > 0.95) F = 0.95;
        var cr = B[ti], cg = B[ti + 1], cb = B[ti + 2];
        /* 湯の花のにごり */
        var tix = (gx * C / TC) | 0;
        if (tix >= 0 && tix < TX) {
          var m = turb[tzo + tix];
          if (m > 0.004) { m = m > 1 ? 0.62 : m * 0.62; cr += (milkR - cr) * m; cg += (milkG - cg) * m; cb += (milkB - cb) * m; }
        }
        var r = cr + (Rr - cr) * F, gg = cg + (Rg - cg) * F, bb = cb + (Rb - cb) * F;
        if (r > 255) r = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
        out[o + i] = 0xff000000 | (bb << 16) | (gg << 8) | (r | 0);
      }
      void farE; void z; void Lx; void Lz; void wind;
    }
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    var bands = W.bands;
    for (var b = 0; b < bands.length; b++) {
      var bd = bands[b];
      ctx.drawImage(buf, 0, bd.r0, bw, bd.n, 0, bd.y0, V.W, bd.y1 - bd.y0);
    }
  };
  W.milk = [118, 136, 132];

  /* 平均のにごり（音や進行の目安） */
  W.turbLevel = function () {
    var s = 0; for (var k = 0; k < turb.length; k += 7) s += turb[k];
    return s / (turb.length / 7);
  };
  W.grid = { X0: X0, Z0: Z0, C: C, NX: NX, NZ: NZ };
})(window);
