/* 渦潮 — 細い泡のすじ（全解像度）
   流れに乗る泡のつぶを、少し前までの位置をつないだ線で描く。
   渦のまわりの「泡の出口」から出つづけると、巻きこまれてらせんの腕になる */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, cam = UZ.cam, V = UZ.view, F = UZ.flow, TAU = U.TAU;
  var N = 1100, H = 7;                        /* つぶの数・軌跡の点の数 */
  var T = UZ.tracers = { n: 0, max: 1100 };
  var px = new Float32Array(N), pz = new Float32Array(N), age = new Float32Array(N), life = new Float32Array(N);
  var hx = new Float32Array(N * H), hz = new Float32Array(N * H), hn = new Uint8Array(N), hk = new Float32Array(N), wd = new Float32Array(N);
  var alive = new Uint8Array(N), free = [];
  for (var i = N - 1; i >= 0; i--) free.push(i);
  var tv = {}, HSTEP = 0.11;

  function add(x, z, L, w) {
    if (!free.length || T.n >= T.max) return -1;
    var i = free.pop();
    alive[i] = 1; px[i] = x; pz[i] = z; age[i] = 0; life[i] = L; hn[i] = 1; hk[i] = 0; wd[i] = w || 1;
    hx[i * H] = x; hz[i * H] = z;
    T.n++;
    return i;
  }
  T.add = add;
  /* なぞった所にぱっと散る泡 */
  T.burst = function (x, z, k) {
    var n = Math.round(10 * k);
    for (var j = 0; j < n; j++) { var a = Math.random() * TAU, r = Math.random() * 1.4; add(x + Math.cos(a) * r, z + Math.sin(a) * r, U.rand(2.5, 5), U.rand(0.7, 1.3)); }
  };

  var emitT = 0;
  T.update = function (dt) {
    var i, k;
    T.updateScars(dt);
    /* 出口から生まれる */
    for (k = 0; k < F.vort.length; k++) {
      var o = F.vort[k];
      if (!o.em) continue;
      var str = Math.abs(o.G) / (TAU * o.rc), pw = U.sat(str / (o.big ? 6 : 2.4));
      o.tr = (o.tr || 0) + dt * (o.big ? 85 : 8) * pw * (0.4 + 0.6 * F.S);
      while (o.tr >= 1) {
        o.tr -= 1;
        var em = o.em[(Math.random() * o.em.length) | 0], er = o.rc * em.r * (o.big ? U.rand(0.9, 1.15) : 0.8);
        var a = em.a + U.rand(-0.25, 0.25);
        add(o.x + Math.cos(a) * er, o.z + Math.sin(a) * er, o.big ? U.rand(5, 9) : U.rand(3, 5), o.big ? U.rand(0.6, 1.7) : U.rand(0.7, 1.2));
      }
    }
    /* ずれの帯（本流のふち）の白いすじ */
    emitT += dt * F.S * F.S * 6;
    while (emitT >= 1) {
      emitT -= 1;
      var n0 = F.shearN + U.rand(-8, 6), x0 = U.rand(-45, 30) * F.dir;
      add(x0, (n0 - x0 * Math.sin(F.phi)) / Math.cos(F.phi), U.rand(2, 4), U.rand(0.6, 1.3));
    }
    /* 動かす */
    for (i = 0; i < N; i++) {
      if (!alive[i]) continue;
      age[i] += dt;
      F.vel(px[i], pz[i], tv);
      px[i] += tv.x * dt; pz[i] += tv.z * dt;
      hk[i] += dt;
      if (hk[i] >= HSTEP) {
        hk[i] -= HSTEP;
        /* 軌跡に点を足す（いっぱいなら古いのを捨てる） */
        var b = i * H;
        if (hn[i] < H) hn[i]++;
        else for (var q = 0; q < H - 1; q++) { hx[b + q] = hx[b + q + 1]; hz[b + q] = hz[b + q + 1]; }
        hx[b + hn[i] - 1] = px[i]; hz[b + hn[i] - 1] = pz[i];
      }
      /* 中心に吸いこまれる・寿命・画面の外 */
      var dead = age[i] > life[i];
      if (F.big) { var dx = px[i] - F.big.x, dz = pz[i] - F.big.z; if (dx * dx + dz * dz < F.big.rc * F.big.rc * 0.12) dead = true; }
      if (pz[i] < 3 || pz[i] > 400 || Math.abs(px[i]) > 30 + pz[i] * 0.95) dead = true;
      if (dead) { alive[i] = 0; free.push(i); T.n--; }
    }
  };

  /* 線の描画：明るさ5段×太さ3段のまとまりごとに一つのパスで。
     軌跡の新しい半分は明るく、古い半分は薄く（すじの先が細く消える） */
  var NB = 15, bx = [], bl = [], sxa = new Float32Array(N * (H + 1)), sya = new Float32Array(N * (H + 1)), pp = {}, hd = {};
  for (var q0 = 0; q0 < NB; q0++) { bx.push([]); }
  var ALPH = [0.1, 0.18, 0.28, 0.4, 0.52], WID = [1.0, 1.6, 2.4];
  T.draw = function (ctx) {
    T.drawScars(ctx);
    var i, k, b, big = F.big;
    for (k = 0; k < NB; k++) bx[k].length = 0;
    for (i = 0; i < N; i++) {
      if (!alive[i]) continue;
      var u = age[i] / life[i], a = Math.min(1, age[i] * 3) * (1 - u * u);
      if (a < 0.06) continue;
      var n = hn[i]; b = i * H;
      var deep = big && (px[i] - big.x) * (px[i] - big.x) + (pz[i] - big.z) * (pz[i] - big.z) < big.rc * big.rc * 16;
      var o = i * (H + 1);
      for (var q = 0; q < n; q++) {
        cam.P(hx[b + q], deep ? F.height(hx[b + q], hz[b + q], hd).h : 0, hz[b + q], pp);
        sxa[o + q] = pp.x; sya[o + q] = pp.y;
      }
      cam.P(px[i], deep ? F.height(px[i], pz[i], hd).h : 0, pz[i], pp);
      sxa[o + n] = pp.x; sya[o + n] = pp.y;
      var sc = cam.scaleAt(px[i], pz[i]), w = wd[i] * U.clamp(sc / 24, 0.45, 1.7) * 1.3;
      var wi = w < 1.25 ? 0 : w < 2.1 ? 1 : 2;
      var ah = Math.min(4, Math.round(a * 4.4 * (0.55 + 0.45 * ((i * 0.618) % 1)))), at = Math.max(0, ah - 2);
      var mid = n >> 1;
      bx[ah * 3 + wi].push(o, mid, n);       /* 新しい半分 */
      if (mid > 0) bx[at * 3 + Math.max(0, wi - 1)].push(o, 0, mid);   /* 古い半分 */
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (k = 0; k < NB; k++) {
      var L = bx[k]; if (!L.length) continue;
      ctx.beginPath();
      for (var j = 0; j < L.length; j += 3) {
        var oo = L[j], s0 = L[j + 1], s1 = L[j + 2];
        ctx.moveTo(sxa[oo + s0], sya[oo + s0]);
        for (var m = s0 + 1; m <= s1; m++) ctx.lineTo(sxa[oo + m], sya[oo + m]);
      }
      ctx.strokeStyle = 'rgba(240,248,248,' + ALPH[(k / 3) | 0] + ')';
      ctx.lineWidth = WID[k % 3];
      ctx.stroke();
    }
  };
  /* ---------- 渦の跡の泡：らせんの形に残る泡 ----------
     ・海面の泡（water.js の泡の場）にらせんの形で泡を置く → レースのような泡になって流れにほどける
     ・その上に、ところどころ切れた細い白いすじ。点は流れにゆっくり運ばれる */
  var scars = [];
  T.scar = function (cx, cz, rc, spin) {
    var arms = 3, a0 = Math.random() * TAU, g = { t: 0, L: U.rand(26, 32), st: [] };
    for (var m = 0; m < arms; m++) {
      for (var k = 0; k < 5; k++) {
        var u0 = U.rand(0, 0.3), u1 = U.rand(0.65, 1), n = 30, off = U.rand(-1, 1), xs = [], zs = [];
        var dth = U.rand(-0.15, 0.15);
        for (var q = 0; q < n; q++) {
          var u = u0 + (u1 - u0) * q / (n - 1), rr = rc * (0.55 + 2.9 * u) + off * 0.5 + U.rand(-0.12, 0.12);
          var th = a0 + m * TAU / arms + dth - spin * u * 3.0;
          xs.push(cx + Math.cos(th) * rr); zs.push(cz + Math.sin(th) * rr);
          if (q % 2 === k % 2 && UZ.water) UZ.water.addFoam(xs[q], zs[q], U.rand(0.6, 1.2), U.rand(0.15, 0.3));
        }
        /* 切れ目と、区間ごとの濃さ */
        var segs = [], q0 = 0;
        while (q0 < n - 2) {
          var len = 5 + ((Math.random() * 10) | 0), q1 = Math.min(n - 1, q0 + len);
          segs.push(q0, q1, U.rand(0.35, 1), U.rand(0.6, 1.35));
          q0 = q1 + (Math.random() < 0.5 ? 0 : 1 + ((Math.random() * 2) | 0));
        }
        g.st.push({ x: xs, z: zs, seg: segs, w: U.rand(0.08, 0.2), a: U.rand(0.18, 0.4) });
      }
    }
    scars.push(g);
    if (scars.length > 3) scars.shift();
  };
  T.updateScars = function (dt) {
    for (var i = scars.length - 1; i >= 0; i--) {
      var g = scars[i]; g.t += dt;
      if (g.t > g.L) { scars.splice(i, 1); continue; }
      for (var j = 0; j < g.st.length; j++) {
        var st = g.st[j];
        for (var q = 0; q < st.x.length; q++) { F.vel(st.x[q], st.z[q], tv); st.x[q] += tv.x * dt * 0.85; st.z[q] += tv.z * dt * 0.85; }
      }
    }
  };
  var sxs = new Float32Array(64), sys = new Float32Array(64), sp2 = {};
  T.drawScars = function (ctx) {
    if (!scars.length) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 0; i < scars.length; i++) {
      var g = scars[i], A = Math.min(1, g.t / 3) * Math.pow(U.sat((g.L - g.t) / 18), 1.5);
      if (A <= 0.01) continue;
      for (var j = 0; j < g.st.length; j++) {
        var st = g.st[j], n = st.x.length, q;
        for (q = 0; q < n; q++) { cam.P(st.x[q], 0, st.z[q], sp2); sxs[q] = sp2.x; sys[q] = sp2.y; }
        var sc = cam.scaleAt(st.x[n >> 1], st.z[n >> 1]);
        var lw = st.w * sc * (1 + g.t * 0.015);
        for (var e = 0; e < st.seg.length; e += 4) {
          var al = st.a * st.seg[e + 2] * A, w = lw * st.seg[e + 3];
          ctx.beginPath(); ctx.moveTo(sxs[st.seg[e]], sys[st.seg[e]]);
          for (q = st.seg[e] + 1; q <= st.seg[e + 1]; q++) {
            /* 流れで引きのばされたところは切る */
            var ddx = st.x[q] - st.x[q - 1], ddz = st.z[q] - st.z[q - 1];
            if (ddx * ddx + ddz * ddz > 6) ctx.moveTo(sxs[q], sys[q]); else ctx.lineTo(sxs[q], sys[q]);
          }
          /* うすく広がった泡と、芯 */
          ctx.strokeStyle = 'rgba(232,244,244,' + (al * 0.22).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.6, w * 3.2); ctx.stroke();
          ctx.strokeStyle = 'rgba(244,250,250,' + al.toFixed(3) + ')'; ctx.lineWidth = Math.max(0.7, w); ctx.stroke();
        }
      }
    }
  };
  /* ---------- 小さな渦のくぼみ（中心が少し下がって暗く見える）。重い視差計算はせず、やわらかい影を重ねる ---------- */
  var dimSpr = null, dp = {};
  T.drawDimples = function (ctx) {
    if (!dimSpr) {
      dimSpr = U.makeCanvas(96, 96);
      var x = dimSpr.getContext('2d'), gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
      gr.addColorStop(0, 'rgba(3,22,32,0.62)'); gr.addColorStop(0.25, 'rgba(4,26,36,0.42)');
      gr.addColorStop(0.6, 'rgba(6,34,44,0.12)'); gr.addColorStop(1, 'rgba(6,34,44,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 96, 96);
    }
    for (var k = 0; k < F.vort.length; k++) {
      var o = F.vort[k];
      if (o.big || o.D > 0.8) continue;
      var str = Math.abs(o.G) / (TAU * o.rc), a = U.sat((str - 0.3) / 1.2) * 0.55 * Math.min(1, o.age * 2);
      if (a < 0.02) continue;
      cam.P(o.x, 0, o.z, dp);
      var w = o.rc * 1.7 * cam.scaleAt(o.x, o.z), h = w * cam.squashAt(o.x, o.z);
      if (dp.y < cam.hy || w < 2) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(dimSpr, dp.x - w, dp.y - h, w * 2, h * 2);
    }
    ctx.globalAlpha = 1;
  };
  T.clear = function () { for (var i = 0; i < N; i++) if (alive[i]) { alive[i] = 0; free.push(i); } T.n = 0; };
})(window);
