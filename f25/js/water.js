/* 氷山が生まれる — 海（鏡のような水面・ゆれる反射・波の輪・浮かぶ小さな氷） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, BG = IB.bg, SP = IB.sprites;
  var W = IB.water = { rings: [], brash: [], t: 0, M: 48, calm: 1 };
  var refl = null, rctx = null, rs = 0.5;
  var lt = {};

  W.resize = function () {
    rs = V.dpr * 0.5;
    var w = Math.ceil((V.W + 2 * W.M) * rs), h = Math.ceil(V.H * rs);
    if (!refl || refl.width !== w || refl.height !== h) { refl = U.makeCanvas(w, h); rctx = refl.getContext('2d'); }
    W.rbase = { s: rs, ox: W.M };
  };

  /* ---------- 波 ---------- */
  /* 波の輪：x,z 中心, A 高さ(m), lam 波長, v 速さ, sig 波群の幅 */
  W.addRing = function (x, z, A, lam, v, sig, life) {
    W.rings.push({ x: x, z: z, A: A, lam: lam, v: v, sig: sig, R: 0, t: 0, life: life || 60, R0: Math.max(4, lam * 0.5) });
  };
  function ringAmp(r) { return r.A * Math.sqrt(r.R0 / (r.R + r.R0)) * Math.exp(-r.t / (r.life * 0.45)) * U.sat(r.t * 2); }
  W.heightAt = function (x, z) {
    var h = 0;
    for (var i = 0; i < W.rings.length; i++) {
      var r = W.rings[i], dx = x - r.x, dz = z - r.z, d = Math.sqrt(dx * dx + dz * dz), e = d - r.R;
      if (e > r.sig * 2.2 || e < -r.sig * 2.2) continue;
      h += ringAmp(r) * Math.exp(-(e * e) / (r.sig * r.sig)) * Math.cos(e / r.lam * U.TAU);
    }
    return h;
  };
  W.slopeAt = function (x, z) { return (W.heightAt(x + 1.5, z) - W.heightAt(x - 1.5, z)) / 3; };
  W.energy = function () { var e = 0; for (var i = 0; i < W.rings.length; i++) e += ringAmp(W.rings[i]); return e; };

  /* ---------- 浮かぶ小さな氷 ---------- */
  W.makeBrash = function (n) {
    W.brash = [];
    var r = U.rng(4242);
    for (var i = 0; i < n; i++) W.brash.push(newBrash(r, true));
  };
  function newBrash(r, init) {
    var z = 30 + Math.pow(r(), 0.55) * 195;
    var xr = (V.W * 0.62) * z / cam.base.f;
    var big = r() < 0.12;
    return { x: (r() * 2 - 1) * xr, z: init ? z : 215 + r() * 15, k: (r() * 12) | 0, sz: big ? 5 + r() * 6 : 0.8 + Math.pow(r(), 2) * 3.5,
      ph: r() * 10, vx: 0.08 + r() * 0.12, vz: -0.15 - r() * 0.2, fl: (r() * 2) | 0 };
  }
  W.addBrash = function (x, z, sz) {
    if (W.brash.length > 110) W.brash.shift();
    W.brash.push({ x: x, z: z, k: (Math.random() * 12) | 0, sz: sz, ph: Math.random() * 10, vx: 0.05, vz: -0.5, fl: (Math.random() * 2) | 0 });
  };

  W.update = function (dt) {
    W.t += dt;
    for (var i = W.rings.length - 1; i >= 0; i--) {
      var r = W.rings[i]; r.t += dt; r.R += r.v * dt;
      if (r.t > r.life) W.rings.splice(i, 1);
    }
    for (i = 0; i < W.brash.length; i++) {
      var b = W.brash[i];
      b.x += b.vx * dt; b.z += b.vz * dt;
      /* 波に押される */
      var sl = W.slopeAt(b.x, b.z);
      b.z -= sl * 6 * dt;
      if (b.z < cam.z + 18) { var nb = newBrash(Math.random, false); W.brash[i] = nb; }
    }
  };

  /* ---------- 鏡像の下地（毎コマ）：遠くの層 → 崖の層 → 動くもの ---------- */
  W.composeRefl = function (drawDyn) {
    if (!refl || !BG.R0) return;
    var c = rctx, bs = BG.s;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#8fa7bd'; c.fillRect(0, 0, refl.width, refl.height);
    /* R0, R2 は背景の半分の解像度 */
    cam.layerT(S.DFAR, lt);
    c.setTransform(lt.k * 2 / BG.s0 * rs, 0, 0, lt.k * 2 / BG.s0 * rs, (lt.ox + W.M) * rs, lt.oy * rs);
    c.drawImage(BG.R0, 0, 0);
    cam.layerT(S.ZC, lt);
    c.setTransform(lt.k * 2 / bs * rs, 0, 0, lt.k * 2 / bs * rs, (lt.ox + W.M) * rs, lt.oy * rs);
    c.drawImage(BG.R2, 0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (drawDyn) drawDyn(c, W.rbase);
  };

  /* ---------- 水面 ---------- */
  var WAVES = [
    { k: U.TAU / 46, a: 0.008, dir: 0.15, ph: 0 },
    { k: U.TAU / 17, a: 0.0045, dir: -0.5, ph: 2 },
    { k: U.TAU / 6.5, a: 0.003, dir: 0.9, ph: 4 },
    { k: U.TAU / 2.6, a: 0.0022, dir: -1.2, ph: 1 }
  ];
  W.draw = function (ctx) {
    var dpr = V.dpr, Wd = V.W, H = V.H, hy = cam.hy, f = cam.f, t = W.t;
    if (hy >= H) return;
    var top = Math.max(0, hy);
    /* 水の色（深い青緑） */
    var gr = ctx.createLinearGradient(0, top * dpr, 0, H * dpr);
    gr.addColorStop(0, '#5f7a8a'); gr.addColorStop(0.25, '#2d4a58'); gr.addColorStop(1, '#11232c');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = gr; ctx.fillRect(0, top * dpr, Wd * dpr, (H - top) * dpr + 2);
    if (!refl) return;
    /* 反射を横の帯にしてゆらす */
    var e = W.energy(), calm = W.calm;
    var y = top, M = W.M;
    while (y < H) {
      var frac = (y - hy) / Math.max(1, H - hy);
      var hs = 1.2 + 4.8 * frac * frac + 1.5 * frac;
      var ym = y + hs * 0.5, z = cam.rowZ(ym), dz = z - cam.z;
      /* 水面の傾き → 反射の上下・左右のずれ */
      var sl = 0, sx = 0;
      for (var i = 0; i < WAVES.length; i++) {
        var wv = WAVES[i];
        var lamPx = f * Math.max(0.05, cam.h) * (U.TAU / wv.k) / (dz * dz);
        var aa = U.sstep(hs * 1.5, hs * 5, lamPx);
        var om = Math.sqrt(9.8 * wv.k);
        var ph = wv.k * z - om * t + wv.ph + wv.dir * Math.sin(t * 0.13 + i);
        sl += wv.a * aa * Math.cos(ph);
        if (i < 2) sx += wv.a * aa * Math.sin(ph * 0.7 + wv.dir) * wv.dir;
      }
      sl *= calm; sx *= calm;
      /* 大きな波が来ているときはよけいにゆれる */
      if (e > 0.01) { var rx = W.rings.length ? W.rings[0].x : cam.x; sl += (W.heightAt(rx, z + 1.5) - W.heightAt(rx, z - 1.5)) / 3 * 0.35; }
      var dyp = 2 * f * sl * 0.5, dxp = 2 * f * sx * 0.12 * Math.min(1, 60 / dz);
      if (dxp > M - 2) dxp = M - 2; else if (dxp < -(M - 2)) dxp = -(M - 2);
      var srcY = (ym + dyp) * rs;
      if (srcY < 0) srcY = 0;
      if (srcY > refl.height - 2) srcY = refl.height - 2;
      var sh = Math.max(1, hs * rs);
      if (srcY + sh > refl.height) sh = refl.height - srcY;
      ctx.drawImage(refl, (M - dxp) * rs, srcY, Wd * rs, sh, 0, y * dpr, Wd * dpr, hs * dpr + 0.6);
      y += hs;
    }
    /* 見下ろすほど反射は弱く、水の色が見える */
    var g2 = ctx.createLinearGradient(0, top * dpr, 0, H * dpr);
    g2.addColorStop(0, 'rgba(26,52,64,0.10)');
    g2.addColorStop(0.12, 'rgba(26,52,64,0.42)');
    g2.addColorStop(0.45, 'rgba(18,40,52,0.70)');
    g2.addColorStop(1, 'rgba(12,28,38,0.84)');
    ctx.fillStyle = g2; ctx.fillRect(0, top * dpr, Wd * dpr, (H - top) * dpr + 2);
    /* 氷河の前は細かい泥で少し乳白の青緑 */
    var yF0 = cam.sy(0, 260), yF1 = cam.sy(0, 120);
    if (yF1 > top) {
      var g3 = ctx.createLinearGradient(0, yF0 * dpr, 0, yF1 * dpr);
      g3.addColorStop(0, 'rgba(120,160,160,0.22)'); g3.addColorStop(1, 'rgba(120,160,160,0)');
      ctx.fillStyle = g3; ctx.fillRect(0, Math.max(top, yF0) * dpr, Wd * dpr, (yF1 - Math.max(top, yF0)) * dpr);
    }
  };

  /* 波の輪（水面より上に盛り上がる面） */
  var pr = {}, pts = [];
  W.drawRings = function (ctx, base) {
    var bs = base.s, ox = base.ox;
    for (var i = 0; i < W.rings.length; i++) {
      var r = W.rings[i], A = ringAmp(r);
      if (A < 0.01) continue;
      for (var n = -2; n <= 2; n++) {
        var d = r.R + n * r.lam;
        if (d < 1) continue;
        var a = A * Math.exp(-(n * r.lam) * (n * r.lam) / (r.sig * r.sig));
        if (a < 0.02) continue;
        var seg = Math.max(24, Math.min(140, Math.round(d * 0.8)));
        pts.length = 0;
        for (var k = 0; k <= seg; k++) {
          var th = k / seg * U.TAU, x = r.x + Math.cos(th) * d, z = r.z + Math.sin(th) * d;
          if (z < cam.z + 3 || z > S.zFront(x) - 2) { pts.push(null); continue; }
          cam.P(x, a, z, pr);
          var X = (pr.x + ox) * bs, Yt = pr.y * bs;
          cam.P(x, 0, z - r.lam * 0.22, pr);
          pts.push(X, Yt, (pr.x + ox) * bs, pr.y * bs, pr.s);
        }
        /* 手前の面（空を映して明るい帯）と、うしろの暗い帯。近くの若い波はてっぺんが白くくだける */
        var alpha = U.sat(a * 0.7) * 0.42;
        var run = [];
        for (var q = 0; q <= pts.length; q++) {
          if (q < pts.length && pts[q] !== null) {
            run.push(pts[q], pts[q + 1], pts[q + 2], pts[q + 3], pts[q + 4]); q += 4; continue;
          }
          if (run.length >= 10) {
            var m;
            /* 暗い帯（波の後ろ）：てっぺんの線を少し上へずらした帯 */
            ctx.beginPath();
            for (m = 0; m < run.length; m += 5) { var up = run[m + 4] * bs * a * 0.9; if (m === 0) ctx.moveTo(run[m], run[m + 1] - up); else ctx.lineTo(run[m], run[m + 1] - up); }
            for (m = run.length - 5; m >= 0; m -= 5) ctx.lineTo(run[m], run[m + 1]);
            ctx.closePath();
            ctx.fillStyle = 'rgba(14,34,46,' + (alpha * 0.8).toFixed(3) + ')'; ctx.fill();
            ctx.beginPath();
            for (m = 0; m < run.length; m += 5) { if (m === 0) ctx.moveTo(run[m], run[m + 1]); else ctx.lineTo(run[m], run[m + 1]); }
            for (m = run.length - 5; m >= 0; m -= 5) ctx.lineTo(run[m + 2], run[m + 3]);
            ctx.closePath();
            ctx.fillStyle = 'rgba(168,192,208,' + alpha.toFixed(3) + ')'; ctx.fill();
            if (r.t < 4 && a > 0.8 && r.lam > 20) {
              ctx.beginPath();
              for (m = 0; m < run.length; m += 5) { if (m === 0) ctx.moveTo(run[m], run[m + 1]); else ctx.lineTo(run[m], run[m + 1]); }
              ctx.strokeStyle = 'rgba(240,248,252,' + (U.sat((a - 0.4) * 0.8) * U.sat(9 - r.t)).toFixed(3) + ')';
              ctx.lineWidth = Math.max(1, run[4] * bs * 0.5);
              ctx.stroke();
            }
          }
          run.length = 0;
        }
      }
    }
  };

  /* 浮かぶ氷（遠い順）。鏡像も下に */
  W.drawBrash = function (ctx, base, zMin, zMax) {
    var bs = base.s, ox = base.ox, br = SP.brash;
    if (!br[0]) return;
    W.brash.sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < W.brash.length; i++) {
      var b = W.brash[i];
      if (b.z < zMin || b.z >= zMax) continue;
      var sp = br[b.k], hgt = W.heightAt(b.x, b.z);
      var bob = 0.08 * Math.sin(W.t * 1.3 + b.ph) + hgt;
      cam.P(b.x, bob, b.z, pr);
      var sc = b.sz * pr.s * bs / (sp.ww * 2);
      if (sc * sp.w < 1.5) continue;
      var X = (pr.x + ox) * bs, Y = pr.y * bs;
      var w = sp.w * sc, h = sp.h * sc;
      ctx.save();
      ctx.translate(X, Y);
      if (b.fl) ctx.scale(-1, 1);
      ctx.drawImage(sp.c, -w / 2, -sp.wl * sc, w, h);
      /* 鏡像（水の上の部分だけ） */
      ctx.globalAlpha = 0.3;
      ctx.scale(1, -1);
      ctx.drawImage(sp.c, 0, 0, sp.w, sp.wl, -w / 2, -sp.wl * sc, w, sp.wl * sc);
      ctx.restore();
    }
  };

  /* 小さな波紋（かけらが落ちたところ）を足す */
  W.ripple = function (x, z, e) { if (W.rings.length > 26 && e < 0.5) return; W.addRing(x, z, 0.25 + 0.6 * e, 2.5 + 3 * e, 3.5 + 2 * e, 3 + 4 * e, 10 + 6 * e); };
})(window);
