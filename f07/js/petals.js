/* さくら まんかい — 風と、風に舞う花びらの物理
   花びらは「うすい板」として扱う: 面に垂直な向きには空気の抵抗が大きく、面に沿う向きには小さい。
   この異方性と、面を流れに正対させようとする回転モーメントから、ひらひら(フラッター)と
   くるくる(タンブリング)が自然に生まれる。速度は m/s、画面へは花びらごとの px/m で写す。 */
(function () {
  'use strict';
  var S = window.SAKURA;
  var clamp = S.clamp;

  /* ================= 風 ================= */
  var wind = { t: 0, lively: 0.2, base: 0.2, gusts: [], vort: [], level: 0, nextWave: 6 };
  S.wx = 0; S.wy = 0;
  S.windUpdate = function (dt, lively) {
    wind.t += dt;
    wind.lively += (lively - wind.lively) * Math.min(1, dt * 1.5);
    var t = wind.t, L = wind.lively;
    wind.base = L * Math.max(0.06, 0.55 + 0.38 * Math.sin(t * 0.21) + 0.3 * Math.sin(t * 0.53 + 1.3) + 0.2 * Math.sin(t * 1.13 + 0.4));
    var g = wind.gusts, i;
    for (i = g.length - 1; i >= 0; i--) {
      var q = g[i]; q.age += dt; q.x += q.dx * q.sp * dt; q.y += q.dy * q.sp * dt;
      if (q.age >= q.life) g.splice(i, 1);
    }
    var vv = wind.vort;
    for (i = vv.length - 1; i >= 0; i--) {
      var o = vv[i]; o.age += dt;
      if (o.hold) o.age = Math.min(o.age, 0.6);
      if (o.age >= o.life) vv.splice(i, 1);
    }
    /* ときどき ひとりでに通りすぎる風 */
    if (L > 0.8) {
      wind.nextWave -= dt;
      if (wind.nextWave <= 0) {
        wind.nextWave = 7 + 6 * Math.abs(Math.sin(t * 12.9898) * 43758.5453 % 1);
        S.addGust(-200, 260 + 200 * Math.sin(t * 1.7), 1, 0.04, 1.5, 520, 3.4, 420);
      }
    }
    var lv = wind.base, m = 0;
    for (i = 0; i < g.length; i++) { var e = env(g[i]); if (e * g[i].str > m) m = e * g[i].str; }
    lv += m * 0.6;
    wind.level += (lv - wind.level) * Math.min(1, dt * 4);
  };
  function env(q) { var u = q.age / q.life, e = (1 - u); return e * e * Math.min(1, q.age / 0.1); }
  S.windLevel = function () { return wind.level; };
  /* つむじ風: まわりながら上へ。hold のあいだは消えない */
  S.addVortex = function (x, y, str, r, life, dir) {
    var v = { x: x, y: y, str: str, r: r || 150, life: life || 2.2, age: 0, dir: dir || 1, hold: false };
    if (wind.vort.length >= 4) wind.vort.shift();
    wind.vort.push(v);
    return v;
  };
  function venv(o) { var u = o.age / o.life; return (1 - u) * Math.min(1, o.age / 0.3); }
  S.addGust = function (x, y, dx, dy, str, r, life, sp) {
    var g = wind.gusts;
    if (g.length >= 14) g.shift();
    g.push({ x: x, y: y, dx: dx, dy: dy, str: str, r: r || 210, life: life || 1.5, sp: sp === undefined ? 240 : sp, age: 0 });
  };
  /* 位置 (画面px) の風 → S.wx, S.wy [m/s] (yは下向きが正) */
  S.windAt = function (x, y) {
    var t = wind.t, b = wind.base, L = wind.lively;
    /* そよ風 + 場所ごとにちがう うず (花びらが ふわっと持ちあがったり、まわりこんだりする) */
    var wx = b * (1 + 0.32 * Math.sin(x * 0.0041 - t * 0.9 + y * 0.002)) + L * (0.26 * Math.sin(y * 0.011 + t * 1.3 + x * 0.003) + 0.2 * Math.sin(y * 0.023 - t * 0.8 + x * 0.007 + 1.9));
    var wy = L * (0.24 * Math.sin(x * 0.009 - t * 1.1 + y * 0.004) + 0.2 * Math.sin(x * 0.019 + t * 0.7 - y * 0.013 + 0.6)) + 0.08 * b * Math.sin(t * 0.37);
    var g = wind.gusts;
    for (var i = 0; i < g.length; i++) {
      var q = g[i], ex = x - q.x, ey = y - q.y, d2 = ex * ex + ey * ey, r2 = q.r * q.r;
      if (d2 > r2 * 6) continue;
      var f = Math.exp(-d2 / r2) * env(q) * q.str;
      var perp = (ex * -q.dy + ey * q.dx) / q.r;   /* 進む向きの左右どちらにいるか */
      wx += (q.dx - q.dy * perp * 0.55) * f; wy += (q.dy + q.dx * perp * 0.55) * f;
    }
    var vv = wind.vort;
    for (i = 0; i < vv.length; i++) {
      var o = vv[i], ox = x - o.x, oy = y - o.y, od2 = ox * ox + oy * oy, or2 = o.r * o.r;
      if (od2 > or2 * 5) continue;
      var od = Math.sqrt(od2) || 1, fo = Math.exp(-od2 / or2) * venv(o) * o.str;
      var vt = 2.8 * Math.min(1, od / (o.r * 0.45));
      wx += (-oy / od * vt * o.dir - ox / od * 0.7) * fo;
      wy += (ox / od * vt * o.dir - oy / od * 0.7 - 2.4) * fo;
    }
    S.wx = wx; S.wy = wy;
  };
  S.windReset = function () { wind.gusts.length = 0; wind.vort.length = 0; wind.lively = 0.2; wind.level = 0; wind.nextWave = 5; };

  /* ================= 花びら ================= */
  var MAXP = 700;
  var NPAL = 4;   /* 花びらの色: しぐさの色 0〜3 */
  var PP = S.PP = { G: 9.8, CN: 9.5, CT: 0.8, KT: 46, NOISE: 5.5 };
  var LIGHT = null;
  var NLV = 5;
  var LV_I = [0.8, 0.89, 0.97, 1.04, 1.1];
  var LV_T = [[0.95, 0.9, 1.0], [0.975, 0.94, 1.0], [1, 0.985, 0.995], [1.0, 1.0, 0.99], [1.02, 1.0, 0.97]];

  function petalSprite(len, lv, blur, pal) {
    var O = S.PETAL_OUTLINE, w = Math.ceil(len * 1.12) + 4, h = Math.ceil(len * 0.96) + 4;
    var c = S.makeCanvas(w, h), x = c.getContext('2d');
    var I = LV_I[lv], T = LV_T[lv];
    function col(a) { return S.rgb([a[0] * I * T[0], a[1] * I * T[1], a[2] * I * T[2]]); }
    x.translate(2, h / 2);
    x.beginPath();
    for (var q = 0; q < O.N; q++) { var px = O.U[q] * len, py = O.W[q] * len; if (q === 0) x.moveTo(px, py); else x.lineTo(px, py); }
    x.closePath();
    var g = x.createLinearGradient(0, 0, len, 0);
    if (!pal) { g.addColorStop(0, col([240, 132, 176])); g.addColorStop(0.4, col([252, 200, 222])); g.addColorStop(1, col([255, 234, 243])); }
    else { var PN = S.PALS[pal].near; g.addColorStop(0, col(PN.base)); g.addColorStop(0.4, col(PN.mid)); g.addColorStop(1, col(PN.tip)); }
    x.fillStyle = g; x.fill();
    if (len > 20) {
      x.strokeStyle = S.rgb([228, 128, 170], 0.22); x.lineWidth = Math.max(0.5, len * 0.014);
      x.beginPath();
      for (var v = -3; v <= 3; v++) { x.moveTo(len * 0.05, v * len * 0.006); x.quadraticCurveTo(len * 0.5, v * len * 0.085, len * 0.9, v * len * 0.105); }
      x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = Math.max(0.6, len * 0.03); x.stroke();
    }
    if (blur) return S.softBlur(c, blur);
    return c;
  }

  S.makePetals = function (V, W) {
    LIGHT = S.LIGHT;
    var P = { V: V, W: W, n: 0, max: MAXP };
    var f = ['x', 'y', 'vx', 'vy', 'vz', 'nx', 'ny', 'nz', 'ax', 'ay', 'az', 'ox', 'oy', 'oz', 'k', 'ppm', 'gy', 'age', 'al', 'cw', 'cam', 'tx', 'ty', 'gd', 'orb'];
    for (var i = 0; i < f.length; i++) P[f[i]] = new Float32Array(MAXP);
    P.kind = new Uint8Array(MAXP); P.bucket = new Uint8Array(MAXP);
    P.pal = new Uint8Array(MAXP); P.mk = new Uint8Array(MAXP); P.ph = new Uint8Array(MAXP);
    P.rng = S.makeRng(W.seed + 4242);
    /* スプライト: 大(手前用)・小(遠く用)・ぼけ(レンズのすぐ前) */
    var bigLen = Math.round(26 * V.k), smallLen = Math.round(8 * V.k);
    P.big = []; P.small = [];
    for (var pc = 0; pc < NPAL; pc++) {
      var bl = [], sl = [];
      for (var l = 0; l < NLV; l++) { bl.push(petalSprite(bigLen, l, 0, pc)); sl.push(petalSprite(smallLen, l, 0, pc)); }
      P.big.push(bl); P.small.push(sl);
    }
    P.blur = petalSprite(Math.round(40 * V.k), 3, 5);
    P.bigLen = bigLen; P.smallLen = smallLen; P.blurLen = Math.round(40 * V.k);
    /* 地面に つもった花びら */
    var hz = W.scene.hz;
    P.gTop = hz + 20; P.gH = V.VH - P.gTop;
    P.ground = S.makeCanvas(V.VW * V.k, P.gH * V.k); P.gctx = P.ground.getContext('2d');
    P.landed = 0;
    S.windReset();
    return P;
  };

  S.petalsSpawn = function (P, x, y, kind, vx, vy, pal) {
    if (P.n >= P.max) return -1;
    var r = P.rng, i = P.n++, V = P.V, W = P.W;
    S.windAt(x, y);
    P.x[i] = x; P.y[i] = y; P.kind[i] = kind; P.age[i] = 0; P.al[i] = 1;
    P.pal[i] = pal > 0 && pal < NPAL ? pal : 0; P.mk[i] = 0; P.ph[i] = 0; P.gd[i] = 0; P.orb[i] = 0;
    P.vx[i] = S.wx * 0.5 + (vx || 0) + r.range(-0.15, 0.15); P.vy[i] = S.wy * 0.5 + (vy || 0) + r.range(-0.05, 0.2); P.vz[i] = r.range(-0.2, 0.2);
    var n = S.v3norm([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    var a = S.v3norm(S.v3cross(n, [r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]));
    P.nx[i] = n[0]; P.ny[i] = n[1]; P.nz[i] = n[2]; P.ax[i] = a[0]; P.ay[i] = a[1]; P.az[i] = a[2];
    P.ox[i] = r.range(-5, 5); P.oy[i] = r.range(-5, 5); P.oz[i] = r.range(-5, 5);
    /* 1枚ごとに形がちがう: 回転の抵抗が小さいものは くるくる回り、大きいものは ひらひら揺れる */
    P.cw[i] = 4.9 + 2.0 * Math.pow(r(), 0.7); P.cam[i] = r.range(5, 12) * r.sign();
    if (kind === 0) {
      P.k[i] = r.range(5.6, 8.6); P.ppm[i] = 104;
      if (r() < 0.3) { P.bucket[i] = 0; P.gy[i] = W.treeY - r.range(4, 34); }
      else { P.bucket[i] = 1; P.gy[i] = Math.min(V.VH - 3, W.treeY + 6 + 76 * Math.pow(r(), 1.3)); }
    } else if (kind === 1) {
      P.k[i] = r.range(8, 15); P.ppm[i] = 150 + (P.k[i] - 8) * 14; P.bucket[i] = 1; P.gy[i] = V.VH + 60;
    } else if (kind === 2) {
      P.k[i] = r.range(18, 24); P.ppm[i] = 250; P.bucket[i] = 2; P.gy[i] = V.VH + 80;
    } else {
      P.k[i] = r.range(40, 60); P.ppm[i] = 380; P.bucket[i] = 2; P.gy[i] = V.VH + 160; P.al[i] = 0.6;
    }
    return i;
  };
  /* 地面の形へみちびく花びら。ph 1: (tx,ty) のまわりに浮かぶ / 0: (tx,ty) に着地する */
  S.petalsSpawnTo = function (P, x, y, vx, vy, pal, tx, ty, mk, ph) {
    var i = S.petalsSpawn(P, x, y, 0, vx, vy, pal);
    if (i < 0) return -1;
    var r = P.rng;
    P.k[i] = r.range(6.2, 9.4); P.ppm[i] = 120; P.bucket[i] = 1;
    P.tx[i] = tx; P.ty[i] = ty; P.gd[i] = 1; P.mk[i] = mk; P.ph[i] = ph ? 1 : 0; P.orb[i] = r.range(0, 6.2832);
    P.gy[i] = ph ? 1e9 : ty;
    return i;
  };
  /* 浮かんでいた花びらを着地へ切りかえる。where(i) が [x,y] を返す */
  S.petalsRelease = function (P, mk, where) {
    for (var i = 0; i < P.n; i++) {
      if (P.mk[i] !== mk || P.ph[i] !== 1) continue;
      var t = where(i);
      P.ph[i] = 0; P.tx[i] = t[0]; P.ty[i] = t[1]; P.gy[i] = t[1]; P.age[i] = Math.min(P.age[i], 2);
    }
  };
  S.petalsMove = function (P, mk, x, y) {
    for (var i = 0; i < P.n; i++) if (P.mk[i] === mk && P.ph[i] === 1) { P.tx[i] = x; P.ty[i] = y; }
  };

  function land(P, i) {
    /* 地面のレイヤーへ: ねかせて(たてにつぶして)焼きこむ */
    var V = P.V, c = P.gctx, r = P.rng, k = V.k;
    var dep = clamp((P.gy[i] - (P.W.treeY - 34)) / 120, 0, 1), len = P.k[i] * (0.8 + 0.75 * dep);
    var rot = r.range(0, 6.2832), cs = Math.cos(rot), sn = Math.sin(rot), sq = 0.42;
    if (P.mk[i] && S.artLand && S.artLand(P.mk[i], P.x[i], P.gy[i], len, P.pal[i], rot)) { P.landed++; return; }
    var sp = P.small[P.pal[i]][2 + r.int(3)], s = len / P.smallLen * k;
    c.setTransform(cs * s, sn * s * sq, -sn * s, cs * s * sq, P.x[i] * k, (P.gy[i] - P.gTop) * k);
    c.globalAlpha = 0.92;
    c.drawImage(sp, -sp.width / 2, -sp.height / 2);
    P.landed++;
  }
  function kill(P, i) {
    var j = --P.n;
    if (i === j) return;
    P.x[i] = P.x[j]; P.y[i] = P.y[j]; P.vx[i] = P.vx[j]; P.vy[i] = P.vy[j]; P.vz[i] = P.vz[j];
    P.nx[i] = P.nx[j]; P.ny[i] = P.ny[j]; P.nz[i] = P.nz[j]; P.ax[i] = P.ax[j]; P.ay[i] = P.ay[j]; P.az[i] = P.az[j];
    P.ox[i] = P.ox[j]; P.oy[i] = P.oy[j]; P.oz[i] = P.oz[j]; P.k[i] = P.k[j]; P.ppm[i] = P.ppm[j]; P.gy[i] = P.gy[j];
    P.age[i] = P.age[j]; P.al[i] = P.al[j]; P.kind[i] = P.kind[j]; P.bucket[i] = P.bucket[j]; P.cw[i] = P.cw[j]; P.cam[i] = P.cam[j];
    P.pal[i] = P.pal[j]; P.mk[i] = P.mk[j]; P.ph[i] = P.ph[j]; P.tx[i] = P.tx[j]; P.ty[i] = P.ty[j]; P.gd[i] = P.gd[j]; P.orb[i] = P.orb[j];
  }

  /* 1枚ぶんの物理を dt だけ進める */
  function stepOne(P, i, dt, wx, wy) {
    var r = P.rng;
    var nx = P.nx[i], ny = P.ny[i], nz = P.nz[i], ax = P.ax[i], ay = P.ay[i], az = P.az[i];
    var ox = P.ox[i], oy = P.oy[i], oz = P.oz[i];
    var rx = P.vx[i] - wx, ry = P.vy[i] - wy, rz = P.vz[i];
    var vn = rx * nx + ry * ny + rz * nz;
    var tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz;
    /* 力: 面に垂直な抵抗(速度の2乗) + 面に沿う弱い抵抗 + 重力 */
    var fn = -PP.CN * Math.abs(vn) * vn;
    var fx = fn * nx - PP.CT * tx, fy = fn * ny - PP.CT * ty + PP.G, fz = fn * nz - PP.CT * tz - 1.2 * P.vz[i];
    /* モーメント: 面を流れに正対させる向き (n × v_rel)·vn、 反りによる自転、回転の抵抗、乱れ */
    var cx = ny * rz - nz * ry, cy = nz * rx - nx * rz, cz = nx * ry - ny * rx;
    var sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
    var tq = PP.KT * vn, cam = P.cam[i] * vn * sp, ns = PP.NOISE * (0.3 + sp), CW = P.cw[i];
    var mx = tq * cx + cam * ax - CW * ox * (1 + 0.25 * sp) + ns * (r() - 0.5);
    var my = tq * cy + cam * ay - CW * oy * (1 + 0.25 * sp) + ns * (r() - 0.5);
    var mz = tq * cz + cam * az - CW * oz * (1 + 0.25 * sp) + ns * (r() - 0.5);
    ox += mx * dt; oy += my * dt; oz += mz * dt;
    var om = ox * ox + oy * oy + oz * oz;
    if (om > 900) { var sc = 30 / Math.sqrt(om); ox *= sc; oy *= sc; oz *= sc; }
    /* 向きの更新 */
    var dnx = (oy * nz - oz * ny) * dt, dny = (oz * nx - ox * nz) * dt, dnz = (ox * ny - oy * nx) * dt;
    var dax = (oy * az - oz * ay) * dt, day = (oz * ax - ox * az) * dt, daz = (ox * ay - oy * ax) * dt;
    nx += dnx; ny += dny; nz += dnz; ax += dax; ay += day; az += daz;
    var l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l;
    var d = ax * nx + ay * ny + az * nz; ax -= d * nx; ay -= d * ny; az -= d * nz;
    l = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1); ax *= l; ay *= l; az *= l;
    P.nx[i] = nx; P.ny[i] = ny; P.nz[i] = nz; P.ax[i] = ax; P.ay[i] = ay; P.az[i] = az;
    P.ox[i] = ox; P.oy[i] = oy; P.oz[i] = oz;
    P.vx[i] += fx * dt; P.vy[i] += fy * dt; P.vz[i] += fz * dt;
    P.x[i] += P.vx[i] * P.ppm[i] * dt; P.y[i] += P.vy[i] * P.ppm[i] * dt;
  }
  S.petalStep = stepOne;

  S.petalsUpdate = function (P, dt) {
    var V = P.V, i, sub = dt > 0.02 ? 2 : 1, h = dt / sub;
    for (i = P.n - 1; i >= 0; i--) {
      S.windAt(P.x[i], P.y[i]);
      var wx = S.wx, wy = S.wy;
      if (P.gd[i] > 0) { wx *= 0.35; wy *= 0.35; }
      for (var s = 0; s < sub; s++) stepOne(P, i, h, wx, wy);
      P.age[i] += dt;
      if (P.gd[i] > 0) {
        if (steer(P, i, dt)) continue;
        if (P.x[i] < -260 || P.x[i] > V.VW + 260 || P.y[i] < -400 || P.age[i] > 45) kill(P, i);
        continue;
      }
      if (P.y[i] >= P.gy[i]) {
        if (P.gy[i] < V.VH) { P.y[i] = P.gy[i]; land(P, i); }
        kill(P, i);
      } else if (P.x[i] < -260 || P.x[i] > V.VW + 260 || P.y[i] < -400 || P.age[i] > 45) kill(P, i);
    }
  };

  /* みちびかれる花びら: ひらひらは物理のまま、向かう先へ速度をよせる。true = 着地した */
  function steer(P, i, dt) {
    var ppm = P.ppm[i], ex = (P.tx[i] - P.x[i]) / ppm, ey = (P.ty[i] - P.y[i]) / ppm, a;
    if (P.ph[i] === 1) {
      /* 指のまわりを ふわふわまわる */
      P.orb[i] += dt * 2.4;
      var rr = 0.32 + 0.12 * Math.sin(P.orb[i] * 0.7 + i);
      ex += Math.cos(P.orb[i]) * rr; ey += Math.sin(P.orb[i]) * rr * 0.6;
      a = Math.min(1, dt * 5);
      P.vx[i] += (ex * 3 - P.vx[i]) * a; P.vy[i] += (ey * 3 - P.vy[i]) * a;
      P.age[i] = Math.min(P.age[i], 30);
      return false;
    }
    a = Math.min(1, dt * 3.2);
    P.vx[i] += (ex * 2.2 - P.vx[i]) * a;
    var near = Math.abs(P.tx[i] - P.x[i]) < 16;
    if (P.y[i] >= P.ty[i] - 2) {
      if (near || P.age[i] > 3.2) {
        P.x[i] = P.x[i] + (P.tx[i] - P.x[i]) * 0.85; P.y[i] = P.gy[i] = P.ty[i];
        land(P, i); kill(P, i); return true;
      }
      if (P.vy[i] > -0.4) P.vy[i] = -0.4;
    } else if (ey < 0.5 && !near && P.vy[i] > 0.6) P.vy[i] *= 0.9;
    return false;
  }

  S.petalsDrawGround = function (ctx, P) {
    if (P.landed) ctx.drawImage(P.ground, 0, P.gTop, P.V.VW, P.gH);
  };

  S.petalsDraw = function (ctx, P, bucket) {
    var kk = P.V.kk, k = P.V.k, n = P.n, i, L = LIGHT;
    for (i = 0; i < n; i++) {
      if (P.bucket[i] !== bucket) continue;
      var nx = P.nx[i], ny = P.ny[i], nz = P.nz[i], ax = P.ax[i], ay = P.ay[i], az = P.az[i];
      var bx = ny * az - nz * ay, by = nz * ax - nx * az;
      var sgn = nz < 0 ? -1 : 1;
      var dd = (nx * L[0] + ny * L[1] + nz * L[2]) * sgn;
      var lv = dd > 0 ? 2.2 + dd * 2.9 : 1.4 + (-dd) * 3.2;     /* 順光 / 逆光で透ける */
      lv = lv < 0 ? 0 : lv > 4 ? 4 : lv | 0;
      var kind = P.kind[i], len = P.k[i], sp, s;
      if (kind === 3) { sp = P.blur; s = len / P.blurLen * k; }
      else if (len > 11) { sp = P.big[P.pal[i]][lv]; s = len / P.bigLen * k; }
      else { sp = P.small[P.pal[i]][lv]; s = len / P.smallLen * k; }
      /* 真横を向いても、反りのぶんだけ厚みが残る */
      var det = ax * by - ay * bx;
      if (det < 0.1 && det > -0.1) { var e = (det < 0 ? -1 : 1) * 0.1; bx += -ay * e; by += ax * e; }
      var q = s * kk / k;
      ctx.setTransform(ax * q, ay * q, bx * q, by * q, P.x[i] * kk, P.y[i] * kk);
      var al = P.al[i]; if (P.age[i] < 0.25) al *= P.age[i] * 4;
      ctx.globalAlpha = al;
      ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(kk, 0, 0, kk, 0, 0);
  };
})();
