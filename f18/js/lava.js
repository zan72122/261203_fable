/* 火山の噴火 — 溶岩の流れ（格子の上の粘い流れ）と、その重ね描き
   h：溶岩の厚さ(m)、T：温度(1 = 噴き出したて、0 = 冷えきった)、R：固まった岩の厚さ(m)
   海の中に入った溶岩は急に冷えて岩になり、積もって海面より上に出ると新しい陸になる。 */
(function (g) {
  'use strict';
  var VO = g.VO, U = VO.U, T = VO.terrain;
  var sstep = U.sstep;

  var LV = VO.lava = {};
  var X0 = -2700, Z0 = -5300, D = 18, NX = 252, NZ = 312;   /* x: -2700..1818, z: -5300..298 */
  LV.X0 = X0; LV.Z0 = Z0; LV.D = D; LV.NX = NX; LV.NZ = NZ;
  var N = NX * NZ;
  var B, R, H, TT, Q, F, dH, dQ, ROCKT, AGE;
  var bx0, bx1, bz0, bz1;            /* 動いている範囲（セル） */
  LV.vent = { x: 0, z: 0, rate: 0 };
  LV.stats = { lavaVol: 0, seaCells: 0, newLand: 0, maxZreach: 0 };
  LV.steamOut = [];                  /* 湯気を出す場所（海へ入った所） */

  LV.init = function () {
    B = new Float32Array(N); R = new Float32Array(N); H = new Float32Array(N); TT = new Float32Array(N);
    Q = new Float32Array(N); F = new Float32Array(N); dH = new Float32Array(N); dQ = new Float32Array(N);
    ROCKT = new Float32Array(N); AGE = new Float32Array(N);
    for (var j = 0; j < NZ; j++) for (var i = 0; i < NX; i++) {
      var x = X0 + i * D, z = Z0 + j * D;
      /* 少しざらざらさせて、流れが自然に分かれるように */
      B[j * NX + i] = T.h(x, z) + (U.vn(x * 0.03, z * 0.03) - 0.5) * 1.6;
    }
    LV.rockBox = null;
    LV.B = B; LV.R = R; LV.H = H; LV.T = TT; LV.F = F; LV.ROCKT = ROCKT; LV.AGE = AGE;
    bx0 = NX; bx1 = -1; bz0 = NZ; bz1 = -1;
  };
  LV.cellOf = function (x, z) { return { i: Math.round((x - X0) / D), j: Math.round((z - Z0) / D) }; };
  LV.surfH = function (x, z) {
    var i = Math.round((x - X0) / D), j = Math.round((z - Z0) / D);
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return T.h(x, z);
    var k = j * NX + i; return B[k] + R[k] + H[k];
  };

  function grow(i, j) {
    if (i - 2 < bx0) bx0 = Math.max(1, i - 2);
    if (i + 2 > bx1) bx1 = Math.min(NX - 2, i + 2);
    if (j - 2 < bz0) bz0 = Math.max(1, j - 2);
    if (j + 2 > bz1) bz1 = Math.min(NZ - 2, j + 2);
  }

  /* 火口に溶岩をためる（噴火のはじまり） */
  LV.fillCrater = function (level) {
    for (var j = 0; j < NZ; j++) for (var i = 0; i < NX; i++) {
      var x = X0 + i * D, z = Z0 + j * D, k = j * NX + i;
      if (x * x + z * z < (T.RC - 10) * (T.RC - 10)) {
        var top = B[k] + R[k];
        if (top < level) { H[k] = level - top; TT[k] = 1; Q[k] = H[k]; grow(i, j); }
      }
    }
  };

  /* 火口の中の湧き出し口（毎秒 vol m の厚さ相当を数セルに） */
  function addSource(dt) {
    var v = LV.vent; if (v.rate <= 0) return;
    var ci = Math.round((v.x - X0) / D), cj = Math.round((v.z - Z0) / D);
    var tot = 0, ks = [];
    for (var dj = -2; dj <= 2; dj++) for (var di = -2; di <= 2; di++) {
      if (di * di + dj * dj > 5) continue;
      ks.push((cj + dj) * NX + ci + di);
    }
    var add = v.rate * dt / ks.length;
    for (var n = 0; n < ks.length; n++) { var k = ks[n]; H[k] += add; Q[k] += add * 1.0; tot += add; }
    grow(ci, cj);
  }

  var NB = [-1, 1, -NX, NX, -NX - 1, -NX + 1, NX - 1, NX + 1];
  var ND = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
  var W8 = new Float32Array(8);
  LV.params = { mob: 4, cool: 0.005, seaCool: 0.9, solid: 0.1, stop: 0.2, coolMul: 1 };

  var acc = 0;
  LV.advance = function (dt) {
    acc += dt; var n = 0;
    while (acc >= LV.SDT && n < 4) { LV.step(LV.SDT); acc -= LV.SDT; n++; }
    if (n >= 4) acc = 0;
  };
  LV.SDT = 1 / 60;
  LV.step = function (dt) {
    if (bx1 < 0) return;
    var P = LV.params;
    addSource(dt);
    var i, j, k, n;
    for (j = bz0; j <= bz1; j++) { k = j * NX + bx0; for (i = bx0; i <= bx1; i++, k++) { dH[k] = 0; dQ[k] = 0; } }
    /* 流れ：高い所から低い所へ、温度が低いほど動きにくい */
    for (j = bz0; j <= bz1; j++) {
      k = j * NX + bx0;
      for (i = bx0; i <= bx1; i++, k++) {
        var h = H[k]; if (h < 0.05) continue;
        var t = Q[k] / h; if (t < P.stop) continue;
        var hy = 0.6 + 7.5 * (1 - t) * (1 - t);           /* 動きだすのに要る厚さ */
        var avail = h - hy; if (avail <= 0) continue;
        var Hi = B[k] + R[k] + h, sw = 0;
        for (n = 0; n < 8; n++) {
          var kk = k + NB[n], d = Hi - (B[kk] + R[kk] + H[kk]);
          if (d > 0) { var w = d / ND[n]; W8[n] = w; sw += w; } else W8[n] = 0;
        }
        if (sw <= 0) continue;
        var mob = P.mob * t * t * t;
        var out = mob * sw * avail * dt;
        var lim = avail * 0.45; if (out > lim) out = lim;
        var tq = out * t;
        dH[k] -= out; dQ[k] -= tq;
        var inv = 1 / sw;
        for (n = 0; n < 8; n++) if (W8[n] > 0) { var f = W8[n] * inv; dH[k + NB[n]] += out * f; dQ[k + NB[n]] += tq * f; }
        F[k] = F[k] * 0.9 + out / dt * 0.1;
      }
    }
    /* 反映・冷える・固まる */
    var nbx0 = NX, nbx1 = -1, nbz0 = NZ, nbz1 = -1, vol = 0;
    LV.steamOut.length = 0;
    for (j = bz0; j <= bz1; j++) {
      k = j * NX + bx0;
      for (i = bx0; i <= bx1; i++, k++) {
        var hh = H[k] + dH[k];
        if (ROCKT[k] > 0) { ROCKT[k] -= dt * 0.006; if (ROCKT[k] < 0) ROCKT[k] = 0; AGE[k] += dt; }
        if (hh < 0.02) {
          if (H[k] > 0 || dH[k] !== 0) { R[k] += Math.max(0, hh) * 0.9; }
          H[k] = 0; Q[k] = 0; F[k] *= 0.9;
          if (ROCKT[k] > 0) { if (i < nbx0) nbx0 = i; if (i > nbx1) nbx1 = i; if (j < nbz0) nbz0 = j; if (j > nbz1) nbz1 = j; }
          continue;
        }
        var qq = Q[k] + dQ[k], tt = qq / hh;
        if (tt > 1) tt = 1;
        /* 冷える：うすいほど早い。海の中ではとても早い */
        var cool = P.cool * P.coolMul * (0.35 + tt) / (0.35 + hh * 0.08);
        var sea = B[k] + R[k] < -0.3;
        if (sea) {
          var c2 = P.seaCool * dt;
          var lost = Math.min(tt, c2);
          tt -= lost;
          if (lost > 0.01) LV.steamOut.push(k, lost * hh);
        }
        tt -= cool * dt;
        if (tt < P.solid) {
          /* 固まって岩になる */
          R[k] += hh * 0.92; ROCKT[k] = Math.max(ROCKT[k], 0.35 + (sea ? 0 : 0.25)); AGE[k] = 0;
          H[k] = 0; Q[k] = 0; F[k] = 0;
        } else {
          H[k] = hh; Q[k] = hh * tt; TT[k] = tt; vol += hh;
        }
        if (i < nbx0) nbx0 = i; if (i > nbx1) nbx1 = i; if (j < nbz0) nbz0 = j; if (j > nbz1) nbz1 = j;
      }
    }
    LV.stats.lavaVol = vol;
    if (nbx1 >= 0) { bx0 = Math.max(1, nbx0 - 2); bx1 = Math.min(NX - 2, nbx1 + 2); bz0 = Math.max(1, nbz0 - 2); bz1 = Math.min(NZ - 2, nbz1 + 2); }
    else { bx0 = NX; bx1 = -1; }
    if (bx1 >= 0) LV.rockBox = LV.unionBox(LV.rockBox, { i0: bx0, i1: bx1, j0: bz0, j1: bz1 });
    var v = LV.vent; if (v.rate > 0) grow(Math.round((v.x - X0) / D), Math.round((v.z - Z0) / D));
  };
  LV.bbox = function () { return bx1 < 0 ? null : { i0: bx0, i1: bx1, j0: bz0, j1: bz1 }; };

  /* 一番手前（海側）まで届いた溶岩の z */
  LV.frontZ = function () {
    var best = 1e9;
    if (bx1 < 0) return best;
    for (var j = bz0; j <= bz1; j++) { var k = j * NX + bx0; for (var i = bx0; i <= bx1; i++, k++) if (H[k] > 0.3) { var z = Z0 + j * D; if (z < best) best = z; break; } }
    return best;
  };

  /* 煙を照らす明かりの場所（熱い溶岩の重心・海に入った所） */
  LV.hotSpots = function () {
    var out = [];
    if (bx1 < 0) return out;
    var sx = 0, sz = 0, sh = 0, sw = 0, n = 0;
    for (var j = bz0; j <= bz1; j += 2) {
      var k = j * NX + bx0;
      for (var i = bx0; i <= bx1; i += 2, k += 2) {
        var h = H[k]; if (h < 0.5) continue;
        var t = Q[k] / h; if (t < 0.4) continue;
        var w = h * t * t; sx += (X0 + i * D) * w; sz += (Z0 + j * D) * w; sh += (B[k] + R[k] + h) * w; sw += w; n++;
      }
    }
    if (sw > 0) out.push({ x: sx / sw, y: sh / sw + 80, z: sz / sw, r: 900, a: Math.min(0.6, n * 0.004) });
    var so = LV.steamOut, sl = LV.seaLight;
    if (so.length) {
      var ax = 0, az = 0, aw = 0;
      for (var m = 0; m < so.length; m += 2) { var kk = so[m], ww = so[m + 1]; ax += (X0 + (kk % NX) * D) * ww; az += (Z0 + ((kk / NX) | 0) * D) * ww; aw += ww; }
      if (aw > 0) {
        if (!sl) sl = LV.seaLight = { x: ax / aw, z: az / aw, a: 0 };
        sl.x += (ax / aw - sl.x) * 0.3; sl.z += (az / aw - sl.z) * 0.3; sl.a = Math.min(0.85, sl.a * 0.7 + 0.3 * (0.6 + aw * 0.08));
      }
    } else if (sl) sl.a *= 0.85;
    if (sl && sl.a > 0.02) out.push({ x: sl.x, y: 80, z: sl.z, r: 800, a: sl.a });
    return out;
  };

  /* ---------- 重ね描き ---------- */
  var PK, pw, ph, mapU, mapV, lum, crack, crack2, cv, cx2, img, glowCv, glowCx, glowImg, gw, gh;
  var pxIdx, emB, rip;
  LV.buildMap = function () {
    PK = VO.pick; pw = PK.w; ph = PK.h;
    var n = pw * ph;
    mapU = new Float32Array(n); mapV = new Float32Array(n);
    lum = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    crack = new Uint8Array(n); crack2 = new Uint8Array(n);
    var V = VO.VARS, names = VO.VNAMES;
    for (var p = 0; p < n; p++) {
      mapU[p] = -1;
      if (PK.type[p] === 0) continue;
      var x = PK.wx[p], z = PK.wz[p];
      var u = (x - X0) / D, v = (z - Z0) / D;
      if (u < 1 || v < 1 || u > NX - 2 || v > NZ - 2) continue;
      mapU[p] = u; mapV[p] = v;
      /* 光の当たり方（溶岩の岩の面として） */
      var gr = T.grad(x, z, D);
      var nl = 1 / Math.sqrt(gr.x * gr.x + 1 + gr.z * gr.z), nx = -gr.x * nl, ny = nl, nz = -gr.z * nl;
      for (var q = 0; q < 4; q++) {
        var VV = V[names[q]], L = VV.L;
        var ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        if (ndl > 0) ndl *= VO.shadowAt(VV, x, z);
        var up = 0.5 + 0.5 * ny;
        lum[q][p] = (VV.sun[0] + VV.sun[1] + VV.sun[2]) / 3 * ndl + (VV.amb[0] + VV.amb[1] + VV.amb[2]) / 3 * up;
      }
      /* ひび（溶岩の表面の割れ目の網） */
      var c1 = 1 - Math.abs(U.vn(x / 34 + 3, z / 34 + 5) * 2 - 1);
      var c2 = 1 - Math.abs(U.vn(x / 13 + 11, z / 13 + 2) * 2 - 1);
      var cc = U.clamp(c1 * 0.7 + c2 * 0.3, 0, 1);
      crack[p] = Math.round(255 * cc * cc * cc * cc);
      crack2[p] = Math.round(255 * U.vn(x / 9 + 7, z / 9 + 1));
    }
    emB = new Float32Array(n * 3);
    rip = new Uint8Array(n);
    for (var p2 = 0; p2 < n; p2++) {
      if (PK.type[p2] !== 2) continue;
      var xx = PK.wx[p2], zz = PK.wz[p2];
      rip[p2] = Math.round(255 * U.vn(xx * 0.02, zz * 0.09));
    }
    cv = U.makeCanvas(pw, ph); cx2 = cv.getContext('2d');
    img = cx2.createImageData(pw, ph);
    gw = Math.ceil(pw / 4); gh = Math.ceil(ph / 4);
    glowCv = U.makeCanvas(gw, gh); glowCx = glowCv.getContext('2d');
    glowImg = glowCx.createImageData(gw, gh);
    LV.cv = cv; LV.glowCv = glowCv;
    LV.mapReady = true;
  };

  /* 温度 → 光の色（線形、強さこみ） */
  var EM = new Float32Array(3);
  function emit(t) {
    /* 黒体の色をおおまかに */
    var r = sstep(0.12, 0.5, t), gg = sstep(0.5, 1.0, t), b = sstep(0.88, 1.1, t);
    var I = 0.2 + 2.4 * Math.pow(U.sat((t - 0.1) / 0.9), 2.0);
    EM[0] = r * 1.0 * I; EM[1] = (gg * 0.36 + r * 0.06) * I; EM[2] = b * 0.08 * I;
    return EM;
  }

  var dirty = null;
  /* 流れる模様（64×64、くり返し） */
  var FT = new Uint8Array(64 * 64);
  (function () {
    for (var y = 0; y < 64; y++) for (var x = 0; x < 64; x++) {
      var a = 0, s = 0.5, f = 4 / 64, n = 0;
      for (var o = 0; o < 3; o++) {
        var px = x * f, py = y * f * 0.5, P = 64 * f;
        /* くり返しになるよう4隅を混ぜる */
        var v = U.vn(px, py) * (1 - x / 64) * (1 - y / 64) + U.vn(px - P, py) * (x / 64) * (1 - y / 64) + U.vn(px, py - P * 0.5) * (1 - x / 64) * (y / 64) + U.vn(px - P, py - P * 0.5) * (x / 64) * (y / 64);
        a += s * (1 - Math.abs(v * 2 - 1)); n += s; s *= 0.5; f *= 2;
      }
      FT[y * 64 + x] = Math.round(255 * U.sat((a / n - 0.3) / 0.7));
    }
  })();
  /* 毎フレーム（または数フレームに1回）呼ぶ */
  LV.paint = function (env, time) {
    if (!LV.mapReady) return;
    if (!LV.rockBox) return;
    /* 画面の範囲：セルの範囲の角を投影 */
    var box = LV.screenBox(LV.rockBox);
    if (!box) return;
    box.y1 = ph - 1;   /* 海に映る光の分 */
    var d = img.data, gd = glowImg.data;
    var tone = U.tone, LK = U.LUTK, LN = U.LUTN;
    var w0 = env.w[0], w1 = env.w[1], w2 = env.w[2], w3 = env.w[3];
    reflK = 0.12 + 0.38 * (1 - env.dayLight);
    var dayHide = env.dayLight * 0.08;
    var emK = env.emit, fogK = env.fogK, hz = env.haze, lavaAlb = 0.0145;
    var scroll = Math.floor(time * 9) ;
    var ex = env.exp;
    for (var y = box.y0; y <= box.y1; y++) {
      var o = y * pw + box.x0;
      for (var x = box.x0; x <= box.x1; x++, o++) {
        var o4 = o * 4, e3 = o * 3;
        emB[e3] = 0; emB[e3 + 1] = 0; emB[e3 + 2] = 0;
        var u = mapU[o];
        if (u < 0) {
          if (PK.type[o] === 2) waterRefl(d, o, o4, x, y, time, ex, tone, LK, LN); else d[o4 + 3] = 0;
          continue;
        }
        var v = mapV[o];
        var iu = u | 0, iv = v | 0, fu = u - iu, fv = v - iv;
        var k = iv * NX + iu;
        var w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
        var hL = H[k] * w00 + H[k + 1] * w10 + H[k + NX] * w01 + H[k + NX + 1] * w11;
        var rL = R[k] * w00 + R[k + 1] * w10 + R[k + NX] * w01 + R[k + NX + 1] * w11;
        var tot = hL + rL;
        if (tot < 0.25) {
          if (PK.type[o] === 2) waterRefl(d, o, o4, x, y, time, ex, tone, LK, LN); else d[o4 + 3] = 0;
          continue;
        }
        var a = sstep(0.25, 1.4, tot);
        var qL = Q[k] * w00 + Q[k + 1] * w10 + Q[k + NX] * w01 + Q[k + NX + 1] * w11;
        var t = hL > 0.05 ? qL / hL : 0;
        var fl = F[k] * w00 + F[k + 1] * w10 + F[k + NX] * w01 + F[k + NX + 1] * w11;
        var rt = ROCKT[k] * w00 + ROCKT[k + 1] * w10 + ROCKT[k + NX] * w01 + ROCKT[k + NX + 1] * w11;
        /* 岩・冷えた表面の色（光を受ける） */
        var li = lum[0][o] * w0 + lum[1][o] * w1 + lum[2][o] * w2 + lum[3][o] * w3;
        var ag = Math.min(1, AGE[k] / 200);
        var alb = lavaAlb * (0.75 + 0.5 * (crack2[o] / 255)) * (1 + ag * 0.5);
        var cr = alb * li * env.tint[0], cg = alb * li * env.tint[1] * 1.0, cb = alb * li * env.tint[2] * 1.08;
        /* 光る部分 */
        var hotFrac = hL / (tot + 0.01);
        var gr = 0, gg = 0, gb = 0;
        if (t > 0.12 && hotFrac > 0.05) {
          /* 流れの速さ（対数）：速い所は殻が割れて明るい。止まった所は黒い殻に光るひび */
          var flow = U.sat(Math.log(fl + 1) * 0.2 - 0.38);
          var ck = crack[o] / 255;
          var crust = U.sat(1.02 - flow * 1.15) * (0.75 + 0.25 * sstep(0.95, 0.6, t));
          var th = crust * 0.92 + dayHide;
          var open = sstep(th - 0.04, th + 0.08, ck * 0.88 + 0.12 * (crack2[o] / 255));
          /* 流れている所は模様が下へ動く */
          if (flow > 0.2) open = Math.max(open, (flow - 0.2) * 1.25 * (0.35 + 0.65 * (FT[(((y - scroll) & 63) << 6) + (x & 63)] / 255)));
          open *= hotFrac;
          var hotness = t * (0.7 + 0.18 * open + 0.12 * flow);
          var e = emit(hotness);
          var ek = open * emK * (0.55 + 0.45 * flow);
          gr = e[0] * ek; gg = e[1] * ek; gb = e[2] * ek;
          /* うっすら赤い照り（殻の下の熱） */
          var under = sstep(0.55, 0.95, t) * 0.05 * emK * hotFrac * (1 - env.dayLight * 0.7);
          gr += under; gg += under * 0.12;
        } else if (rt > 0.02) {
          /* まだ温かい岩：夜だけ、ひびが暗い赤に */
          var dull = sstep(0.05, 0.6, rt) * sstep(0.55, 0.85, crack[o] / 255) * 0.5;
          gr = dull * emK * 0.6; gg = dull * emK * 0.08; gb = 0;
        }
        /* 大気でかすむ */
        var Zp = PK.Z[o], ext = Math.exp(-Zp * fogK);
        cr = cr * ext + hz[0] * (1 - ext); cg = cg * ext + hz[1] * (1 - ext); cb = cb * ext + hz[2] * (1 - ext);
        cr += gr * ext; cg += gg * ext; cb += gb * ext;
        emB[e3] = gr * ext; emB[e3 + 1] = gg * ext; emB[e3 + 2] = gb * ext;
        var i0 = (cr * ex * LK) | 0, i1 = (cg * ex * LK) | 0, i2 = (cb * ex * LK) | 0;
        d[o4] = tone[i0 > LN ? LN : i0]; d[o4 + 1] = tone[i1 > LN ? LN : i1]; d[o4 + 2] = tone[i2 > LN ? LN : i2];
        d[o4 + 3] = (a * 255) | 0;
      }
    }
    cx2.putImageData(img, 0, 0, box.x0, box.y0, box.x1 - box.x0 + 1, box.y1 - box.y0 + 1);
    /* 光のにじみ用（1/4 の大きさ） */
    var gx0 = box.x0 >> 2, gx1 = Math.min(gw - 1, box.x1 >> 2), gy0 = box.y0 >> 2, gy1 = Math.min(gh - 1, box.y1 >> 2);
    for (var yy = gy0; yy <= gy1; yy++) {
      for (var xx = gx0; xx <= gx1; xx++) {
        var s0 = 0, s1 = 0, s2 = 0;
        for (var sy = 0; sy < 4; sy += 2) for (var sx = 0; sx < 4; sx += 2) {
          var pp = ((yy * 4 + sy) * pw + xx * 4 + sx), u2 = mapU[pp];
          if (u2 < 0 || (yy * 4 + sy) >= ph || (xx * 4 + sx) >= pw) continue;
          var v2 = mapV[pp], kk = (v2 | 0) * NX + (u2 | 0);
          var hh = H[kk]; if (hh < 0.3) continue;
          var tt = Q[kk] / hh; if (tt < 0.2) continue;
          var e2 = emit(tt);
          s0 += e2[0]; s1 += e2[1]; s2 += e2[2];
        }
        var go = (yy * gw + xx) * 4, gk = env.glow * 0.25 * 26;
        gd[go] = Math.min(255, s0 * gk); gd[go + 1] = Math.min(255, s1 * gk); gd[go + 2] = Math.min(255, s2 * gk); gd[go + 3] = 255;
      }
    }
    glowCx.putImageData(glowImg, 0, 0, gx0, gy0, gx1 - gx0 + 1, gy1 - gy0 + 1);
    dirty = box;
  };

  /* 海に映る溶岩の光（波で縦にゆれて、すじになる） */
  var reflK = 0.4;
  function waterRefl(d, o, o4, x, y, time, ex, tone, LK, LN) {
    var src = PK.msrc[o];
    if (src < 0) { d[o4 + 3] = 0; return; }
    var rp = rip[o] / 255;
    var off = Math.round((rp - 0.5) * 8 + Math.sin(time * 1.7 + y * 0.45 + rp * 6) * 1.6);
    var s2 = src + off * pw;
    if (s2 < 0 || s2 >= pw * ph) s2 = src;
    var q = s2 * 3, r = emB[q], gg = emB[q + 1], b = emB[q + 2];
    if (r + gg + b < 0.01) { var q2 = src * 3; r = emB[q2]; gg = emB[q2 + 1]; b = emB[q2 + 2]; if (r + gg + b < 0.01) { d[o4 + 3] = 0; return; } }
    var k = reflK * (0.35 + 1.0 * rp * rp);
    r *= k * ex; gg *= k * ex; b *= k * ex;
    var m = Math.max(r, gg, b);
    var al = U.sat(m * 1.6);
    if (al < 0.01) { d[o4 + 3] = 0; return; }
    var inv = 1 / Math.max(m, 0.5);
    var i0 = (r * inv * 0.9 * LK) | 0, i1 = (gg * inv * 0.75 * LK) | 0, i2 = (b * inv * 0.7 * LK) | 0;
    d[o4] = tone[i0 > LN ? LN : i0]; d[o4 + 1] = tone[i1 > LN ? LN : i1]; d[o4 + 2] = tone[i2 > LN ? LN : i2];
    d[o4 + 3] = (al * 255) | 0;
  }

  LV.unionBox = function (a, b) {
    if (!a) return b; if (!b) return a;
    return { i0: Math.min(a.i0, b.i0), i1: Math.max(a.i1, b.i1), j0: Math.min(a.j0, b.j0), j1: Math.max(a.j1, b.j1) };
  };
  var PP = {};
  LV.screenBox = function (bb) {
    if (!bb) return null;
    var cam = VO.cam, s = PK.scale, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    var xs = [X0 + bb.i0 * D, X0 + bb.i1 * D], zs = [Z0 + bb.j0 * D, Z0 + bb.j1 * D];
    for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
      var hb = T.h(xs[a], zs[b]);
      for (var c = 0; c < 3; c++) {
        var hh = c === 0 ? -5 : c === 1 ? hb + 40 : 1600;
        if (c === 2 && zs[b] < -600) hh = Math.max(hb + 40, T.coneH(Math.sqrt(xs[a] * xs[a] + zs[b] * zs[b]) * 0.7) + 60);
        cam.P(xs[a], hh, zs[b], PP);
        x0 = Math.min(x0, PP.x); x1 = Math.max(x1, PP.x); y0 = Math.min(y0, PP.y); y1 = Math.max(y1, PP.y);
      }
    }
    var r = { x0: Math.max(0, Math.floor(x0 * s) - 2), x1: Math.min(pw - 1, Math.ceil(x1 * s) + 2), y0: Math.max(0, Math.floor(y0 * s) - 2), y1: Math.min(ph - 1, Math.ceil(y1 * s) + 2) };
    if (r.x1 < r.x0 || r.y1 < r.y0) return null;
    return r;
  };
})(window);
