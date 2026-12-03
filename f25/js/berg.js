/* 氷山が生まれる — 新しい氷山（水の上の白い部分と、水の中の大きな青い部分）。浮き上がり・揺れ・ただよい */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, L = IB.light.L;

  var B = IB.berg = { list: [] };
  /* 形（m）。x は中心から、y は水面から上 */
  var AX0 = -31, AX1 = 31, AY0 = -10, AY1 = 29, APPM = 13;
  var UX0 = -58, UX1 = 58, UY0 = -88, UY1 = 2, UPPM = 7;
  function xL(y) { return y >= 0 ? -24 + 0.24 * y + 1.2 * N.n1(y / 2.5, 101) : -24 + 0.5 * y + 1.0 * N.n1(y / 2.5, 101); }
  function xR(y) { return y >= 0 ? 25 - 0.5 * y + 1.5 * N.n1(y / 3, 102) : 25 - 0.45 * y + 1.2 * N.n1(y / 3, 102); }
  function topA(x) {
    var t = 7 + 16 * Math.exp(-Math.pow((x + 6) / 6.5, 2)) + 6.5 * Math.exp(-Math.pow((x - 10) / 7, 2)) +
      2.5 * N.n1(x / 3.5, 103) + 1.1 * N.n1(x / 1.2, 104) + 0.4 * N.n1(x / 0.45, 105);
    return Math.max(2.5, t);
  }
  function uwL(y) { var d = -y; return -(25 + 23 * U.sstep(0, 32, d) - 14 * U.sstep(40, 80, d) + 2.5 * N.n1(d / 6, 111) + 1.2 * N.n1(d / 2, 112)); }
  function uwR(y) { var d = -y; return 26 + 27 * U.sstep(0, 22, d) - 20 * U.sstep(34, 82, d) + 3 * N.n1(d / 7, 113) + 1.2 * N.n1(d / 2.2, 114); }
  function uwBot(x) { return -(70 + 9 * N.n1(x / 13, 115) - 0.004 * x * x * 0.5); }
  B.shape = { xL: xL, xR: xR, topA: topA, AX0: AX0, AX1: AX1, AY0: AY0, AY1: AY1, APPM: APPM, UX0: UX0, UX1: UX1, UY0: UY0, UY1: UY1, UPPM: UPPM };

  var SUN = [255, 238, 216], SKYA = [148, 178, 214];
  B.jobs = function (queue, pixelJob) {
    var aw = Math.ceil((AX1 - AX0) * APPM), ah = Math.ceil((AY1 - AY0) * APPM);
    queue.push(pixelJob(aw, ah, function (px, py, o) {
      var x = AX0 + (px + 0.5) / APPM, y = AY1 - (py + 0.5) / APPM;
      var top = topA(x), l = xL(y), r = xR(y);
      var dT = top - y, dL = x - l, dR = r - x;
      var cov = U.sat(dT * APPM + 0.5) * U.sat(dL * APPM + 0.5) * U.sat(dR * APPM + 0.5);
      if (cov <= 0) { o[3] = 0; return; }
      /* 面の向き：ふちで丸く、大きな割れ面ごとに少し違う（さかいめはなめらかに） */
      var cl = N.cell(x / 9 + 0.3 * N.n2(x / 6, y / 6), y / 7);
      var wgt = U.sstep(0, 0.35, cl.f2 - cl.f1);
      var t1x = N.hash(cl.id) - 0.5, t2x = N.hash(cl.id2) - 0.5, t1y = N.hash(cl.id + 5) - 0.4, t2y = N.hash(cl.id2 + 5) - 0.4;
      var fx = U.lerp((t1x + t2x) * 0.5, t1x, wgt), fyy = U.lerp((t1y + t2y) * 0.5, t1y, wgt);
      var nx = fx * 0.5 - 1.3 * Math.exp(-dL / 2.4) + 1.3 * Math.exp(-dR / 2.8);
      var ny = fyy * 0.45 + 1.4 * Math.exp(-dT / 1.8);
      nx += 0.16 * N.n2(x / 3.5, y / 5) + 0.05 * N.n2(x * 1.2, y / 1.5);
      ny += 0.1 * N.n2(x / 4 + 9, y / 3);
      var nz = -1, nl = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= nl; ny /= nl; nz /= nl;
      var diff = nx * L.x + ny * L.y + nz * L.z; if (diff < 0) diff = 0;
      /* 右がわは割れたばかりの青い面、ほかは白い氷。横にねた層のすじ */
      var fr = U.sstep(4, 10, x + 3 * N.n1(y / 5, 106)) * U.sstep(0.5, 3, dT) * 0.85 + 0.12 + 0.2 * N.fbm(x / 7, y / 6, 3);
      fr = U.sat(fr);
      var band = Math.sin(y * 1.1 + x * 0.12 + 2.2 * N.n2(x / 9, y / 9));
      var str = U.sstep(0.8, 0.98, band) * 0.12;
      var ar = U.lerp(238, 110, fr), ag = U.lerp(242, 190, fr), ab = U.lerp(245, 236, fr);
      ar = U.lerp(ar, 150, str); ag = U.lerp(ag, 160, str); ab = U.lerp(ab, 170, str);
      var sky = 0.66 + 0.2 * ny;
      diff *= 0.92;
      var R = ar / 255 * (SUN[0] * diff + SKYA[0] * sky), G = ag / 255 * (SUN[1] * diff + SKYA[1] * sky), Bc = ab / 255 * (SUN[2] * diff + SKYA[2] * sky);
      var gl = (1 - U.sat(diff * 1.6)) * (0.25 + 0.75 * fr);
      R += -14 * gl; G += 30 * gl; Bc += 66 * gl;
      /* 水ぎわ：波でけずられたくぼみ（ぬれて暗い） */
      if (y < 1.6) {
        var wv = U.sstep(1.6, -0.2, y);
        R = U.lerp(R, R * 0.55, wv); G = U.lerp(G, G * 0.72, wv); Bc = U.lerp(Bc, Bc * 0.86, wv);
      }
      if (y < 0) { var dd = U.sat(-y / 10); R = U.lerp(R, 90, dd * 0.6); G = U.lerp(G, 190, dd * 0.5); Bc = U.lerp(Bc, 215, dd * 0.4); }
      var fine = 1 + 0.03 * N.n2(x * 2.5, y * 2.5);
      o[0] = R * fine; o[1] = G * fine; o[2] = Bc * fine; o[3] = cov * 255;
    }, function (cv) { B.sprA = cv; }));
    var uw = Math.ceil((UX1 - UX0) * UPPM), uh = Math.ceil((UY1 - UY0) * UPPM);
    queue.push(pixelJob(uw, uh, function (px, py, o) {
      var x = UX0 + (px + 0.5) / UPPM, y = UY1 - (py + 0.5) / UPPM;
      if (y > 0.6) { o[3] = 0; return; }
      var l = uwL(y), r = uwR(y), bt = uwBot(x);
      /* 水面のすぐ下は上の部分の幅につなぐ */
      if (y > -2) { var k = U.sat(-y / 2); l = U.lerp(xL(0), l, k); r = U.lerp(xR(0), r, k); }
      var dL = x - l, dR = r - x, dB = y - bt;
      var cov = U.sat(dL * UPPM + 0.5) * U.sat(dR * UPPM + 0.5) * U.sat(dB * UPPM + 0.5);
      if (cov <= 0) { o[3] = 0; return; }
      var d = -y;
      /* 深さで色が変わる：水面近くは明るい青緑、深いほど濃い青 */
      var t1 = U.sstep(0, 26, d), t2 = U.sstep(24, 75, d);
      var R = U.lerp(150, 50, t1), G = U.lerp(232, 150, t1), Bc = U.lerp(236, 214, t1);
      R = U.lerp(R, 22, t2); G = U.lerp(G, 78, t2); Bc = U.lerp(Bc, 150, t2);
      /* とけてできた小さなくぼみ（スカラップ）：上からの光で、くぼみの下がわが明るく上がわが暗い */
      var c = N.cell(x / 3.6 + 0.3 * N.n2(x / 9, y / 9), y / 2.4 + 0.3 * N.n2(x / 7 + 4, y / 7));
      var dyc = (y / 2.4 + 0.3 * N.n2(x / 7 + 4, y / 7)) - c.cy;
      var mask = U.sstep(-0.3, 0.6, N.n2(x / 16 + 7, y / 12));
      var dimple = U.clamp(-dyc * 1.4, -1, 1) * U.sstep(0.0, 0.45, c.f1) * mask;
      var big = N.fbm(x / 14, y / 12, 3);
      var lit = 0.92 + 0.035 * dimple + 0.2 * big + 0.1 * U.sstep(-30, 0, y);
      /* 横のふちは丸く暗く、ふちの線は少し光る */
      var side = Math.min(dL, dR, dB * 1.4);
      var edge = Math.exp(-side / 4);
      lit *= 1 - 0.3 * edge;
      lit += 0.22 * Math.exp(-side / 0.9) * (1 - t2);
      lit *= 1 + 0.12 * (x < 0 ? 1 : -1) * U.sat(Math.abs(x) / 40);
      /* うっすら白い層（気泡の多い氷）。ほぼ水平でゆるやかに曲がる */
      var lay = U.sstep(0.86, 0.99, Math.sin(y * 0.33 + x * 0.03 + 1.6 * N.n2(x / 26, y / 18))) * 0.1 * (0.5 + 0.5 * N.n2(x / 15, y / 30 + 3));
      R = U.lerp(R, 190, lay * (1 - t2)); G = U.lerp(G, 236, lay * (1 - t2)); Bc = U.lerp(Bc, 245, lay * (1 - t2));
      o[0] = R * lit; o[1] = G * lit; o[2] = Bc * lit; o[3] = cov * 255;
    }, function (cv) { B.sprU = cv; }));
  };

  /* ---------- 1つの氷山 ---------- */
  function Berg(x, z) {
    this.x = x; this.z = z; this.y = -30; this.vy = 13; this.roll = 0.3; this.vr = -0.05;
    this.vx = 0.5; this.vz = -1.6; this.t = 0; this.alive = true; this.fizz = 0;
  }
  Berg.prototype.update = function (dt, waveH) {
    this.t += dt;
    /* 浮力（ばね）と水の抵抗。浮き上がりはゆっくり止まる */
    var k = 0.9, c = 0.32;
    var target = waveH || 0;
    this.vy += (-(this.y - target) * k - this.vy * c) * dt;
    this.y += this.vy * dt;
    this.vr += (-this.roll * 0.45 - this.vr * 0.22 + (this.vy * 0.004)) * dt;
    this.roll += this.vr * dt;
    /* ゆっくりただよう（はじめは波に押されて少し速い） */
    var slow = Math.exp(-this.t / 25);
    this.x += this.vx * dt * (0.3 + slow);
    this.z += this.vz * dt * (0.25 + 0.75 * slow);
  };
  B.Berg = Berg;
  B.add = function (x, z) { var b = new Berg(x, z); B.list.push(b); return b; };

  /* 描く：mode 0 水の上の見え方、1 水面の鏡像、2 水の中（その下の青い部分） */
  var P = {};
  B.drawOne = function (ctx, b, base, mode, uwFade) {
    if (!B.sprA) return;
    cam.P(b.x, b.y, b.z, P);
    var s = P.s, wl = cam.sy(0, b.z);
    var bs = base.s, bx = base.ox, by = base.oy;
    var X = (P.x + bx) * bs, Y = P.y * bs, WL = wl * bs;
    var cr = Math.cos(-b.roll), sr = Math.sin(-b.roll);
    if (mode === 0 || mode === 1) {
      var sc = s / APPM * bs;
      ctx.save();
      ctx.beginPath();
      if (mode === 0) ctx.rect(-10, -10, 1e5, WL + 10);
      else ctx.rect(-10, WL, 1e5, 1e5);
      ctx.clip();
      var a = cr * sc, bb = sr * sc, c = -sr * sc, d = cr * sc;
      if (mode === 1) { bb = -bb; d = -d; Y = 2 * WL - Y; }
      ctx.setTransform(a, bb, c, d, X, Y);
      ctx.drawImage(B.sprA, AX0 * APPM, -AY1 * APPM);
      ctx.restore();
    }
    if ((mode === 0 || mode === 2) && B.sprU) {
      var su = s / UPPM * bs;
      if (mode === 0) {
        /* 上から見た水の中：水面のすぐ下だけ青緑にすけて、深いほど消える（帯に分けて薄く） */
        var band = s * bs * 1.4;
        for (var k = 0; k < 4; k++) {
          ctx.save();
          ctx.beginPath(); ctx.rect(-10, WL + k * band, 1e5, band); ctx.clip();
          ctx.setTransform(cr * su, sr * su, -sr * su, cr * su, X, Y);
          ctx.globalAlpha = 0.32 * (1 - k / 4) * (1 - k / 4);
          ctx.drawImage(B.sprU, UX0 * UPPM, -UY1 * UPPM);
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.beginPath(); ctx.rect(-10, WL, 1e5, 1e5); ctx.clip();
        ctx.setTransform(cr * su, sr * su, -sr * su, cr * su, X, Y);
        ctx.globalAlpha = uwFade === undefined ? 1 : uwFade;
        ctx.drawImage(B.sprU, UX0 * UPPM, -UY1 * UPPM);
        ctx.restore();
      }
    }
  };
  /* 水ぎわの白い波（泡のふち） */
  B.drawFoam = function (ctx, b, base, t) {
    var s = cam.f / Math.max(1, b.z - cam.z), wl = cam.sy(0, b.z), bs = base.s;
    var x0 = cam.sx(b.x + xL(0) * Math.cos(b.roll) - 1, b.z), x1 = cam.sx(b.x + xR(0) * Math.cos(b.roll) + 1, b.z);
    ctx.save(); ctx.setTransform(bs, 0, 0, bs, base.ox * bs, 0);
    ctx.fillStyle = 'rgba(235,245,250,0.55)';
    var n = 14;
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, x = U.lerp(x0, x1, u), w = (x1 - x0) / n * (0.7 + 0.5 * Math.sin(t * 1.3 + i * 2.1));
      ctx.fillRect(x - w * 0.5, wl - 0.6 - 0.4 * Math.sin(t * 2 + i), w, Math.max(1, s * 0.35));
    }
    ctx.restore();
  };
  /* 画面の点が氷山の上か */
  B.hit = function (sx, sy) {
    for (var i = 0; i < B.list.length; i++) {
      var b = B.list[i];
      var x0 = cam.sx(b.x + AX0 * 0.8, b.z), x1 = cam.sx(b.x + AX1 * 0.8, b.z);
      var y0 = cam.sy(b.y + 24, b.z), y1 = cam.sy(-12, b.z);
      if (sx > x0 && sx < x1 && sy > y0 && sy < y1) return b;
    }
    return null;
  };
})(window);
