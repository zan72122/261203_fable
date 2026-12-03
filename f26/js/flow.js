/* 渦潮 — 流れ：潮の流れ（速い本流と遅い岸側の間に「ずれ」の帯）＋渦
   渦はスカリー型（vθ = Γ r / 2π(r²+rc²)）。くぼみは遠心力とのつりあい：h = -Γ² / (8π² g (r²+rc²)) */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, TAU = U.TAU;
  var GRAV = 9.81, DEPTH_K = 0.95;     /* くぼみは少しだけ強調する */

  var F = UZ.flow = {
    S: 0.3,          /* 潮の強さ 0..1 */
    dir: 1,          /* +1: 左 → 右、-1: 右 → 左 */
    Umax: 3.4,       /* 本流の最大速度 m/s（実際の鳴門は最大 5m/s ほど） */
    phi: 0.28,       /* 流れの向き：右へ行くほど少し手前へ */
    shearN: 28,      /* ずれの帯（岸からの距離） */
    vort: [],
    big: null,
    t: 0,
    /* 平坦化した配列（描画ループ用） */
    n: 0, ax: new Float32Array(64), az: new Float32Array(64), aG: new Float32Array(64), arc2: new Float32Array(64),
    acut2: new Float32Array(64), aD: new Float32Array(64), aDc: new Float32Array(64)
  };
  var cphi = Math.cos(F.phi), sphi = Math.sin(F.phi);
  F.cdir = function () { return { x: F.dir * cphi, z: -F.dir * sphi }; };
  /* 岸からの距離（流れに直交する座標） */
  F.ncoord = function (x, z) { return x * sphi + z * cphi; };
  /* 本流の速さの分布（0..1） */
  F.prof = function (n) { return 0.3 + 0.7 * U.sstep(10, 52, n); };
  /* ずれの強さ（渦や泡のできやすさ） */
  F.shear = function (n) { var d = (n - F.shearN) / 12; return Math.exp(-d * d); };
  F.spin = function () { return -F.dir; };   /* ずれでできる渦の回る向き */

  /* 流れのゆらぎ（ゆっくり蛇行） */
  function wob(x, z, t) {
    return 0.22 * Math.sin(x * 0.045 - t * 0.21 + Math.sin(z * 0.06) * 1.3) + 0.12 * Math.sin(z * 0.11 + x * 0.02 + t * 0.33);
  }

  /* 基本の流れ（渦なし） */
  F.base = function (x, z, out) {
    var n = x * sphi + z * cphi, sp = F.Umax * F.S * F.prof(n) * F.dir;
    var w = wob(x, z, F.t) * F.S * F.Umax * 0.25;
    out.x = sp * cphi + w * sphi; out.z = -sp * sphi + w * cphi;
    return out;
  };

  /* 渦の配列を描画ループ用に平らにする */
  F.prep = function () {
    var v = F.vort, n = Math.min(v.length, 64);
    for (var i = 0; i < n; i++) {
      var o = v[i], rc2 = o.rc * o.rc, cut = o.rc * (o.big ? 9 : 6);
      F.ax[i] = o.x; F.az[i] = o.z; F.aG[i] = o.G / TAU; F.arc2[i] = rc2; F.acut2[i] = cut * cut;
      var D = DEPTH_K * o.G * o.G / (8 * Math.PI * Math.PI * GRAV * rc2);
      if (D > 3.1) D = 3.1;
      o.D = D; F.aD[i] = D; F.aDc[i] = (o.rc * 4.5) * (o.rc * 4.5);
    }
    F.n = n;
  };

  /* 流速（基本＋渦）。out.x, out.z、out.w = 渦度 */
  F.vel = function (x, z, out) {
    F.base(x, z, out);
    var vor = 0;
    for (var i = 0; i < F.n; i++) {
      var dx = x - F.ax[i], dz = z - F.az[i], r2 = dx * dx + dz * dz;
      if (r2 > F.acut2[i]) continue;
      var rc2 = F.arc2[i], den = r2 + rc2, f = F.aG[i] / den;
      var tap = 1 - U.sstep(0.45, 1, r2 / F.acut2[i]);
      f *= tap;
      /* 外側では少し中心へ吸いこむ（泡がらせんを描く） */
      var inflow = 0.16 * Math.abs(f) * U.sstep(0.15, 0.9, r2 / rc2);
      out.x += -dz * f - inflow * dx; out.z += dx * f - inflow * dz;
      vor += 2 * F.aG[i] * rc2 / (den * den) * tap;
    }
    out.w = vor;
    return out;
  };

  /* 海面の高さとこう配（くぼみ） */
  F.height = function (x, z, out) {
    var h = 0, gx = 0, gz = 0;
    for (var i = 0; i < F.n; i++) {
      var D = F.aD[i]; if (D < 0.01) continue;
      var dx = x - F.ax[i], dz = z - F.az[i], r2 = dx * dx + dz * dz;
      if (r2 > F.aDc[i] * 1.6) continue;
      /* 描画と同じ形：半径 3.5rc で 0 になる */
      var rc2 = F.arc2[i], den = r2 + rc2, q = rc2 / den, qc = 1 / 13.25, Dp = D / (1 - qc);
      if (r2 > rc2 * 12.25) continue;
      h -= Dp * (q - qc);
      var k = 2 * Dp * q / den;
      gx += k * dx; gz += k * dz;
    }
    out.h = h; out.gx = gx; out.gz = gz;
    return out;
  };

  /* 渦をつくる */
  F.spawn = function (x, z, G, rc, opt) {
    if (F.vort.length >= 40) {
      /* いちばん弱い小さな渦と入れかえ */
      var wi = -1, wg = 1e9;
      for (var i = 0; i < F.vort.length; i++) if (!F.vort[i].big && Math.abs(F.vort[i].G) < wg) { wg = Math.abs(F.vort[i].G); wi = i; }
      if (wi >= 0) F.vort.splice(wi, 1); else return null;
    }
    var o = { x: x, z: z, G: G, rc: rc, age: 0, big: false, life: (opt && opt.life) || U.rand(16, 26), D: 0, born: 0, user: !!(opt && opt.user) };
    F.vort.push(o);
    return o;
  };

  var tv = {};
  F.update = function (dt) {
    F.t += dt;
    F.prep();
    var v = F.vort, i, j, o, big = F.big;
    /* 移動：その場所の流れ＋ほかの渦に押される */
    for (i = 0; i < v.length; i++) {
      o = v[i];
      F.base(o.x, o.z, tv);
      var ux = tv.x, uz = tv.z;
      for (j = 0; j < v.length && j < 64; j++) {
        if (j === i) continue;
        var dx = o.x - F.ax[j], dz = o.z - F.az[j], r2 = dx * dx + dz * dz;
        if (r2 > F.acut2[j]) continue;
        var f = F.aG[j] / (r2 + F.arc2[j]) * 0.7;
        ux += -dz * f; uz += dx * f;
      }
      if (o.big) {
        /* 大きな渦は流れにほとんど流されず、ゆっくり下手へ */
        o.vx = U.approach(o.vx || 0, ux * 0.06 + (o.ax - o.x) * 0.25, 1.5, dt);
        o.vz = U.approach(o.vz || 0, uz * 0.06 + (o.az - o.z) * 0.25, 1.5, dt);
        o.x += o.vx * dt; o.z += o.vz * dt;
      } else {
        if (big && Math.sign(o.G) === Math.sign(big.G)) {
          /* 大きな渦に引きよせられる（ずれの帯に沿って集まる） */
          var bx = big.x - o.x, bz = big.z - o.z, bd = Math.sqrt(bx * bx + bz * bz) || 1;
          var pull = 1.9 * U.sstep(70, 12, bd) * (F.bigGrow || 0);
          ux += bx / bd * pull; uz += bz / bd * pull;
        }
        o.x += ux * dt; o.z += uz * dt;
      }
      o.age += dt;
    }
    /* 合体：同じ向きの渦が重なると一つに */
    for (i = 0; i < v.length; i++) {
      for (j = i + 1; j < v.length; j++) {
        var a = v[i], b = v[j];
        if (a.G * b.G <= 0) continue;
        var ddx = a.x - b.x, ddz = a.z - b.z, rr = (a.rc + b.rc) * 0.85;
        if (ddx * ddx + ddz * ddz > rr * rr) continue;
        var keep = (b.big || (!a.big && Math.abs(b.G) > Math.abs(a.G))) ? b : a, gone = keep === a ? b : a;
        var wa = Math.abs(keep.G), wb = Math.abs(gone.G);
        if (!keep.big) { keep.x = (keep.x * wa + gone.x * wb) / (wa + wb); keep.z = (keep.z * wa + gone.z * wb) / (wa + wb); }
        keep.G += gone.G * (keep.big ? 0.8 : 1);
        if (!keep.big) keep.rc = Math.min(3.4, Math.sqrt(keep.rc * keep.rc + gone.rc * gone.rc * 0.6));
        keep.life = Math.max(keep.life, gone.life) + 4;
        keep.merged = (keep.merged || 0) + 1;
        if (F.onMerge) F.onMerge(keep, gone);
        v.splice(v.indexOf(gone), 1);
        i = -1; break;
      }
    }
    /* 弱まる・消える */
    for (i = v.length - 1; i >= 0; i--) {
      o = v[i];
      if (o.big) continue;
      var calm = 1 - F.S;
      var tau = o.age > o.life ? 3.5 : 22 - 14 * calm;
      o.G *= Math.exp(-dt / tau);
      var nn = F.ncoord(o.x, o.z);
      if (Math.abs(o.G) < 1.2 || nn < 4 || nn > 260 || Math.abs(o.x) > 40 + o.z * 1.1) v.splice(i, 1);
    }
    F.prep();
  };

  F.reset = function () { F.vort.length = 0; F.big = null; F.n = 0; };
})(window);
