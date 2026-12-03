/* はなび — 花火本体（上昇・開花・空気抵抗・重力で落ちる火の粉・残光・にじむ光） */
(function () {
  'use strict';
  var HB = window.HB, TAU = HB.TAU, clamp = HB.clamp, mix = HB.mix, css = HB.css, C = HB.COL, SH = HB.shells, rand = HB.rand;
  var FW = HB.fw = {};

  var L = null, S = 1, U = 1;
  var fx = null, fxc = null;            /* 残光レイヤ（黒地・不透明。加算で空に重ねる） */
  var glowA = null, ga = null, glowB = null, gb = null, glowC = null, gc = null, bloom = null, bc = null;
  var GS = 0.25;                        /* にじみ用の縮小率 */
  var shells = [];
  var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  var fxEmpty = true, fxIdle = 0, fadeAcc = 0, fxTau = 0.45, subAcc = 0, canDiff = false, glowIdle = 9;
  var light = FW.light = { r: 1, g: 1, b: 1, level: 0 };
  var lr = 0, lg = 0, lb = 0;
  var flashes = [];
  var G0 = 44;                          /* 見かけの重力 px/s^2（×U） */

  FW.build = function (layout) {
    L = layout; S = L.S; U = L.U;
    HB.free(fx); HB.free(glowA); HB.free(glowB); HB.free(glowC); HB.free(bloom);
    fx = HB.canvas(L.W * S, L.H * S);
    fxc = fx.getContext('2d', { alpha: false });
    fxc.fillStyle = '#000'; fxc.fillRect(0, 0, fx.width, fx.height);
    fxc.globalCompositeOperation = 'difference';
    canDiff = fxc.globalCompositeOperation === 'difference';
    fxc.globalCompositeOperation = 'source-over';
    glowA = HB.canvas(L.W * GS, L.H * GS);
    ga = glowA.getContext('2d', { alpha: false });
    ga.fillStyle = '#000'; ga.fillRect(0, 0, glowA.width, glowA.height);
    glowB = HB.canvas(glowA.width / 4, glowA.height / 4);
    gb = glowB.getContext('2d', { alpha: false });
    glowC = HB.canvas(glowB.width / 2, glowB.height / 2);
    gc = glowC.getContext('2d', { alpha: false });
    bloom = HB.canvas(glowA.width, glowA.height);
    bc = bloom.getContext('2d', { alpha: false });
    bc.fillStyle = '#000'; bc.fillRect(0, 0, bloom.width, bloom.height);
    bx0 = by0 = 1e9; bx1 = by1 = -1e9; fxEmpty = true; fxIdle = 0; fadeAcc = 0; glowIdle = 9;
    FW.bloom = bloom; FW.GS = GS;
  };

  function box(x, y) {
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
    if (y < by0) by0 = y; if (y > by1) by1 = y;
    fxEmpty = false; fxIdle = 0;
  }
  /* にじみを描く範囲（毎フレーム求める） */
  var qx0 = 1e9, qy0 = 1e9, qx1 = -1e9, qy1 = -1e9, pq = [1e9, 1e9, -1e9, -1e9];
  function gbox(x, y) {
    if (x < qx0) qx0 = x; if (x > qx1) qx1 = x;
    if (y < qy0) qy0 = y; if (y > qy1) qy1 = y;
  }
  var _r = [0, 0, 0, 0];
  function devRect() {
    var x0 = Math.max(0, Math.floor((bx0 - 4) * S)), y0 = Math.max(0, Math.floor((by0 - 4) * S));
    var x1 = Math.min(fx.width, Math.ceil((bx1 + 4) * S)), y1 = Math.min(fx.height, Math.ceil((by1 + 4) * S));
    _r[0] = x0; _r[1] = y0; _r[2] = x1 - x0; _r[3] = y1 - y0;
    return _r[2] > 0 && _r[3] > 0;
  }

  /* ---------------- 火の粉（細かい粒） ---------------- */
  var SPN = 1600;
  var sx = new Float32Array(SPN), sy = new Float32Array(SPN), svx = new Float32Array(SPN), svy = new Float32Array(SPN);
  var sage = new Float32Array(SPN), slife = new Float32Array(SPN), ssize = new Float32Array(SPN), skind = new Uint8Array(SPN);
  var sn = 0;
  var SPCOL = [[255, 196, 120], [230, 236, 255], [255, 132, 60], [255, 214, 236]];
  function spark(x, y, vx, vy, life, size, kind) {
    if (sn >= SPN) return;
    var i = sn++;
    sx[i] = x; sy[i] = y; svx[i] = vx; svy[i] = vy; sage[i] = 0; slife[i] = life; ssize[i] = size; skind[i] = kind;
  }
  FW.spark = spark;
  function updateSparks(dt) {
    var g = 34 * U * dt, f = 1 / (1 + 2.6 * dt), i = 0;
    while (i < sn) {
      var a = sage[i] + dt;
      if (a >= slife[i]) {
        sn--;
        sx[i] = sx[sn]; sy[i] = sy[sn]; svx[i] = svx[sn]; svy[i] = svy[sn];
        sage[i] = sage[sn]; slife[i] = slife[sn]; ssize[i] = ssize[sn]; skind[i] = skind[sn];
        continue;
      }
      sage[i] = a;
      svx[i] *= f; svy[i] = svy[i] * f + g;
      sx[i] += svx[i] * dt; sy[i] += svy[i] * dt;
      i++;
    }
  }
  function drawSparks(ctx) {
    if (!sn) return;
    for (var k = 0; k < SPCOL.length; k++) {
      ctx.fillStyle = css(SPCOL[k], 0.92);
      for (var i = 0; i < sn; i++) {
        if (skind[i] !== k) continue;
        if (Math.random() < 0.2) continue;                 /* ちらちら瞬く */
        var u = sage[i] / slife[i], s = ssize[i] * (1 - u * u);
        ctx.fillRect(sx[i] - s * 0.5, sy[i] - s * 0.5, s, s);
      }
    }
  }

  /* ---------------- 星の初速の校正（指定時間で半径1に届く速さ） ---------------- */
  var v0cache = {};
  function calibV0(k1, k2, T) {
    var key = k1 + '_' + k2 + '_' + T;
    if (v0cache[key]) return v0cache[key];
    var lo = 0, hi = 600;
    for (var it = 0; it < 44; it++) {
      var mid = (lo + hi) / 2, v = mid, d = 0, dt = 1 / 240;
      for (var t = 0; t < T; t += dt) { v /= (1 + (k1 + k2 * v) * dt); d += v * dt; }
      if (d < 1) lo = mid; else hi = mid;
    }
    return (v0cache[key] = (lo + hi) / 2);
  }

  /* 星の色の移り変わり。_sq.a が今の色、変わり目だけ _sq.b へ u の割合で移る */
  var _sq = { a: null, b: null, u: 0 };
  function seqAt(seq, f) {
    for (var i = seq.length - 1; i > 0; i--) {
      if (f >= seq[i][0]) {
        var u = (f - seq[i][0]) / 0.05;
        if (u >= 1) { _sq.a = seq[i][1]; _sq.b = null; }
        else { _sq.a = seq[i - 1][1]; _sq.b = seq[i][1]; _sq.u = u; }
        return;
      }
    }
    _sq.a = seq[0][1]; _sq.b = null;
  }

  /* 星ひとつ分の光のにじみ（芯は白く、まわりは炎の色） */
  function halo(col) {
    if (col.spr) return col.spr;
    var n = 64, cv = HB.canvas(n, n), g = cv.getContext('2d');
    var gd = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gd.addColorStop(0, css(mix(col, C.WHITE, 0.7), 1));
    gd.addColorStop(0.1, css(mix(col, C.WHITE, 0.3), 0.8));
    gd.addColorStop(0.26, css(col, 0.3));
    gd.addColorStop(0.55, css(col, 0.08));
    gd.addColorStop(1, css(col, 0));
    g.fillStyle = gd; g.fillRect(0, 0, n, n);
    col.spr = cv;
    return cv;
  }

  /* 広いにじみ用の、やわらかい光の玉 */
  function soft(col) {
    if (col.sft) return col.sft;
    var n = 32, cv = HB.canvas(n, n), g = cv.getContext('2d');
    var gd = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gd.addColorStop(0, css(col, 0.6));
    gd.addColorStop(0.3, css(col, 0.26));
    gd.addColorStop(0.65, css(col, 0.06));
    gd.addColorStop(1, css(col, 0));
    g.fillStyle = gd; g.fillRect(0, 0, n, n);
    col.sft = cv;
    return cv;
  }

  /* ---------------- 星の層 ---------------- */
  function makeLayer(def, cx, cy, R, bvx, bvy) {
    var pts = SH.points(def);
    pts.sort(function (a, b) { return a.g - b.g; });
    var n = pts.length, G = 1, i, g;
    for (i = 0; i < n; i++) if (pts[i].g + 1 > G) G = pts[i].g + 1;
    var ly = {
      def: def, n: n, G: G, R: R, age: 0, dead: false,
      x: new Float32Array(n), y: new Float32Array(n), px: new Float32Array(n), py: new Float32Array(n),
      vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n),
      seed: new Float32Array(n), grp: new Uint8Array(n),
      gs: new Int32Array(G + 1), gLife: new Float32Array(G), gPh: new Float32Array(G), maxLife: 0,
      minx: cx, maxx: cx, miny: cy, maxy: cy
    };
    var v0 = calibV0(def.k1, def.k2, def.calibT) * def.spread * R;
    for (i = 0; i < n; i++) {
      var p = pts[i];
      ly.x[i] = ly.px[i] = cx; ly.y[i] = ly.py[i] = cy;
      ly.vx[i] = p.x * v0 + bvx; ly.vy[i] = p.y * v0 + bvy; ly.vz[i] = p.z * v0;
      ly.seed[i] = Math.random(); ly.grp[i] = p.g;
    }
    var gi = 0;
    for (g = 0; g <= G; g++) { while (gi < n && pts[gi].g < g) gi++; ly.gs[g] = gi; }
    var off = (Math.random() * G) | 0;
    for (g = 0; g < G; g++) {
      var o = G > 1 ? (((g + off) % G) / (G - 1) - 0.5) * 2 : 0;
      ly.gLife[g] = def.life * (1 + def.lifeVar * o);
      ly.gPh[g] = Math.random() * TAU;
      if (ly.gLife[g] > ly.maxLife) ly.maxLife = ly.gLife[g];
    }
    return ly;
  }

  function updateLayer(ly, dt) {
    var def = ly.def;
    ly.age += dt;
    if (ly.age >= ly.maxLife) { ly.dead = true; return; }
    var k1 = def.k1, k2 = def.k2 / (def.spread * ly.R), g = def.grav * G0 * U * dt;
    var x = ly.x, y = ly.y, px = ly.px, py = ly.py, vx = ly.vx, vy = ly.vy, vz = ly.vz, n = ly.n;
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (var i = 0; i < n; i++) {
      var ax = vx[i], ay = vy[i], az = vz[i];
      px[i] = x[i]; py[i] = y[i];
      var f = 1 / (1 + (k1 + k2 * Math.sqrt(ax * ax + ay * ay + az * az)) * dt);
      ax *= f; az *= f; ay = ay * f + g;
      var nx = x[i] + ax * dt, ny = y[i] + ay * dt;
      x[i] = nx; y[i] = ny; vx[i] = ax; vy[i] = ay; vz[i] = az;
      if (nx < minx) minx = nx; if (nx > maxx) maxx = nx;
      if (ny < miny) miny = ny; if (ny > maxy) maxy = ny;
    }
    ly.minx = minx; ly.maxx = maxx; ly.miny = miny; ly.maxy = maxy;
    /* 尾からこぼれる火の粉 */
    if (def.sparks) {
      var cnt = n * def.sparks * dt, m = Math.floor(cnt);
      if (Math.random() < cnt - m) m++;
      for (var j = 0; j < m; j++) {
        var k = (Math.random() * n) | 0;
        var lf = ly.gLife[ly.grp[k]];
        if (ly.age > lf - def.fade * 0.5) continue;
        spark(x[k] + rand(-1, 1) * U, y[k] + rand(-1, 1) * U,
          vx[k] * 0.14 + rand(-9, 9) * U, vy[k] * 0.14 + rand(-6, 12) * U,
          rand(0.3, 0.9), rand(1.0, 1.7) * U, def.sparkKind);
      }
    }
  }

  function drawLayer(ctx, ly) {
    var def = ly.def, age = ly.age, G = ly.G;
    var x = ly.x, y = ly.y, px = ly.px, py = ly.py, seed = ly.seed;
    var sizeU = def.size * U, i, s, e;
    var tail = def.tail;
    if (tail) { box(ly.minx, ly.miny); box(ly.maxx, ly.maxy); }
    for (var g = 0; g < G; g++) {
      var life = ly.gLife[g];
      if (age >= life) continue;
      s = ly.gs[g]; e = ly.gs[g + 1];
      if (e <= s) continue;
      var env = clamp((life - age) / def.fade, 0, 1);
      seqAt(def.gseq ? def.gseq[g] : def.seq, age / life);
      var cA = _sq.a, cB = _sq.b, cu = _sq.u;
      var col = cB ? mix(cA, cB, cu) : cA;
      var fl = 0.84 + 0.16 * Math.sin(age * (15 + g * 2.1) + ly.gPh[g]);
      var a = env * fl * def.bright;

      if (tail) {
        /* 引き：星が通ったあとに残る炭火の尾。残光レイヤに描いてゆっくり消す */
        fxc.beginPath();
        var skip = tail.w > 2 ? 0 : 0.14;                  /* 細い尾は粒の集まりなので、少しまだらに */
        for (i = s; i < e; i++) {
          if (skip && Math.random() < skip) continue;
          fxc.moveTo(px[i], py[i]); fxc.lineTo(x[i], y[i]);
        }
        fxc.lineWidth = tail.w * U;
        fxc.strokeStyle = css(tail.c, tail.a * env);
        fxc.stroke();
      }

      /* 星の芯（動きの速いうちは流れて線に見える） */
      var tw = def.twinkle && age > 0.35, tph = age * 6.5, q;
      ctx.beginPath();
      for (i = s; i < e; i++) {
        if (tw) { q = tph + seed[i] * 17; if (q - Math.floor(q) > 0.36) continue; }
        var X = x[i], Y = y[i], PX = px[i], PY = py[i], dx = X - PX, dy = Y - PY;
        if (dx * dx + dy * dy < 0.3) { PX = X; PY = Y - 0.55; }
        ctx.moveTo(PX, PY); ctx.lineTo(X, Y);
      }
      ctx.lineWidth = sizeU; ctx.strokeStyle = css(mix(col, C.WHITE, 0.55), a); ctx.stroke();

      /* 星のまわりの光 */
      /* 開いた直後は星が密集しているので、光を重ねすぎない（白い円盤に見えないように） */
      var ramp = age < 0.3 ? 0.03 + 0.97 * (age / 0.3) * (age / 0.3) : 1;
      var hs = sizeU * def.halo, hd = hs * 2, sprA = halo(cA), sprB = cB ? halo(cB) : null;
      var aA = a * ramp * (cB ? 1 - cu : 1), aB = a * ramp * cu;
      ctx.globalAlpha = aA > 1 ? 1 : aA;
      for (i = s; i < e; i++) {
        if (tw) { q = tph + seed[i] * 17; if (q - Math.floor(q) > 0.36) continue; }
        ctx.drawImage(sprA, x[i] - hs, y[i] - hs, hd, hd);
      }
      if (sprB) {
        ctx.globalAlpha = aB > 1 ? 1 : aB;
        for (i = s; i < e; i++) ctx.drawImage(sprB, x[i] - hs, y[i] - hs, hd, hd);
      }
      ctx.globalAlpha = 1;

      /* 空と水面を染める広い光（低解像度にやわらかい光の玉を置き、あとでぼかして重ねる） */
      var gsp = soft(cB && cu > 0.5 ? cB : cA), gq = def.glowR, gq2 = gq * 2, st = def.glowStep;
      var gal = a * def.glow * ramp * 2.4;
      ga.globalAlpha = gal > 1 ? 1 : gal;
      for (i = s; i < e; i += st) {
        if (tw) { q = tph + seed[i] * 17; if (q - Math.floor(q) > 0.36) continue; }
        ga.drawImage(gsp, x[i] * GS - gq, y[i] * GS - gq, gq2, gq2);
      }
      ga.globalAlpha = 1;

      var w = a * (e - s) / 220 * (def.glow + 0.3);
      lr += col[0] * w; lg += col[1] * w; lb += col[2] * w;
    }
    glowIdle = 0;
    gbox(ly.minx, ly.miny); gbox(ly.maxx, ly.maxy);
  }

  /* ---------------- 千輪の小玉 ---------------- */
  var MINI = null;
  function makeCarriers(sh) {
    var sr = sh.def.senrin, n = sr.n, k = 2.4, rot = Math.random() * TAU;
    for (var i = 0; i < n; i++) {
      var rad = Math.sqrt((i + 0.5) / n) * 0.9, ang = i * 2.39996 + rot;
      var d = rad * sh.R, v0 = d * k / (1 - Math.exp(-k * sr.delay));
      sh.carriers.push({
        x: sh.x, y: sh.y, px: sh.x, py: sh.y, vx: Math.cos(ang) * v0, vy: Math.sin(ang) * v0,
        delay: sr.delay + Math.random() * 0.24, c: sr.colors[(i * 3 + (i >> 2)) % sr.colors.length], done: false
      });
    }
  }
  function updateCarriers(sh, dt) {
    var cs = sh.carriers, f = 1 / (1 + 2.4 * dt), popped = 0;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.done) continue;
      c.px = c.x; c.py = c.y;
      c.vx *= f; c.vy = c.vy * f + 20 * U * dt;
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (sh.age >= c.delay) {
        c.done = true; popped++;
        var def = {
          kind: 'sphere', n: 22, spread: 1, life: 1.2, lifeVar: 0.04, fade: 0.25, k1: 1.4, k2: 1.6, grav: 1, calibT: 0.9,
          size: 1.9, halo: 5, bright: 1, glow: 0.7, glowR: 3.6, groups: 1, seq: [[0, c.c], [0.9, C.WHITE]], gseq: null, tail: null,
          sparks: 0, sparkKind: 0, twinkle: 0, glowStep: 1
        };
        sh.layers.push(makeLayer(def, c.x, c.y, sh.R * 0.2, c.vx, c.vy));
        flashes.push({ x: c.x, y: c.y, r: sh.R * 0.18, t: 0, dur: 0.12, c: [255, 244, 225], k: 0.35 });
      }
    }
    if (popped && FW.onMini) FW.onMini(popped);
  }

  /* ---------------- 打ち上げ ---------------- */
  FW.launch = function (def, x0, y0, tx, ty, R) {
    var h = Math.max(60 * U, y0 - ty);
    var T = 1.4 + 1.0 * clamp(h / (L.H * 0.75), 0, 1);
    var sh = {
      def: def, phase: 'rise', t: 0, T: T, x0: x0, y0: y0, tx: tx, h: h,
      x: x0, y: y0, px: x0, py: y0, R: R, layers: [], carriers: [], age: 0, wob: Math.random() * TAU
    };
    shells.push(sh);
    /* 筒口の火と火の粉 */
    flashes.push({ x: x0, y: y0 - 4 * U, r: 52 * U * (0.7 + 0.5 * def.boom), t: 0, dur: 0.17, c: [255, 176, 96], k: 0.55 });
    for (var i = 0; i < 28; i++) {
      spark(x0 + rand(-7, 7) * U, y0, rand(-45, 45) * U, -rand(70, 360) * U, rand(0.25, 0.7), rand(1.4, 2.4) * U, 2);
    }
    return sh;
  };
  FW.isRising = function () {
    for (var i = 0; i < shells.length; i++) if (shells[i].phase === 'rise') return true;
    return false;
  };
  FW.count = function () { return shells.length; };

  function burst(sh) {
    sh.phase = 'bloom'; sh.age = 0;
    var def = sh.def, vy0 = -(2 * 0.06 / 1.06) * sh.h / sh.T;
    /* 玉の中心で割薬が爆ぜ、まわりに並んだ星が一気に外へ飛ぶ */
    for (var i = 0; i < def.layers.length; i++) sh.layers.push(makeLayer(def.layers[i], sh.x, sh.y, sh.R, 0, vy0));
    if (def.senrin) makeCarriers(sh);
    flashes.push({ x: sh.x, y: sh.y, r: sh.R * 0.6, t: 0, dur: 0.2, c: [255, 240, 220], k: 0.85 });
    if (FW.onBurst) FW.onBurst(sh);
  }

  function updateRise(sh, dt) {
    sh.t += dt;
    var u = sh.t / sh.T;
    if (u > 1) u = 1;
    var e = 0.06;
    var yu = (2 * u - (1 - e) * u * u) / (1 + e);        /* 重力で減速しながら上がる */
    var xu = 0.6 * u + 0.4 * (1 - (1 - u) * (1 - u));
    sh.px = sh.x; sh.py = sh.y;
    sh.x = sh.x0 + (sh.tx - sh.x0) * xu + Math.sin(sh.t * 21 + sh.wob) * 0.7 * U * (1 - u);
    sh.y = sh.y0 - sh.h * yu;
    var tm = sh.def.rise.tail;
    if (u < 0.86) {
      var cnt = (tm === 2 ? 230 : (tm === 1 ? 36 : 95)) * dt, n = Math.floor(cnt);
      if (Math.random() < cnt - n) n++;
      for (var i = 0; i < n; i++) {
        spark(sh.x + rand(-1.5, 1.5) * U, sh.y + rand(0, 7) * U, rand(-15, 15) * U, rand(8, 64) * U,
          rand(0.25, 0.8), rand(1.1, 1.9) * U, tm === 1 ? 1 : 0);
      }
    }
    if (u >= 1) burst(sh);
  }

  function drawRise(ctx, sh) {
    var u = sh.t / sh.T, tm = sh.def.rise.tail;
    /* 開く直前、昇りの火が消えて一瞬暗くなる */
    var dim = u < 0.86 ? 1 : Math.max(0.22, 1 - (u - 0.86) / 0.06);
    if (u < 0.88) {
      fxc.beginPath(); fxc.moveTo(sh.px, sh.py); fxc.lineTo(sh.x, sh.y);
      fxc.lineWidth = (tm === 2 ? 3.2 : 1.5) * U;
      fxc.strokeStyle = tm === 1 ? 'rgba(200,206,232,0.3)' : css(C.GOLDT, tm === 2 ? 0.8 : 0.6);
      fxc.stroke();
      box(sh.x, sh.y); box(sh.px, sh.py);
    }
    ctx.beginPath(); ctx.moveTo(sh.px, sh.py); ctx.lineTo(sh.x, sh.y + 0.5);
    ctx.lineWidth = 2.1 * U; ctx.strokeStyle = css([255, 238, 214], 0.95 * dim); ctx.stroke();
    var hs = 13 * U;
    ctx.globalAlpha = dim;
    ctx.drawImage(halo(C.GOLD), sh.x - hs, sh.y - hs, hs * 2, hs * 2);
    ctx.globalAlpha = 1;
    ga.globalAlpha = 0.8 * dim;
    ga.drawImage(soft(C.GOLD), sh.x * GS - 4, sh.y * GS - 4, 8, 8);
    ga.globalAlpha = 1;
    gbox(sh.x, sh.y);
    glowIdle = 0;
    var w = 0.05 * dim;
    lr += 255 * w; lg += 190 * w; lb += 120 * w;
  }

  FW.tapSpark = function (x, y, n) {
    n = n || 10;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = rand(25, 150) * U;
      spark(x, y, Math.cos(a) * v, Math.sin(a) * v - 30 * U, rand(0.35, 0.8), rand(1.8, 3.0) * U, i % 3 === 0 ? 0 : 3);
    }
  };

  /* ---------------- 更新 ---------------- */
  FW.update = function (dt) {
    var tauT = 0.45, i, j;
    for (i = shells.length - 1; i >= 0; i--) {
      var sh = shells[i];
      if (sh.phase === 'rise') { updateRise(sh, dt); continue; }
      sh.age += dt;
      var alive = false;
      if (sh.carriers.length) updateCarriers(sh, dt);
      for (j = sh.layers.length - 1; j >= 0; j--) {
        var ly = sh.layers[j];
        if (ly.dead) continue;
        updateLayer(ly, dt);
        if (!ly.dead) {
          alive = true;
          if (ly.def.tail && ly.def.tail.tau > tauT) tauT = ly.def.tail.tau;
        }
      }
      for (j = 0; j < sh.carriers.length; j++) if (!sh.carriers[j].done) alive = true;
      if (!alive) { shells.splice(i, 1); if (FW.onDone) FW.onDone(sh); }
    }
    fxTau += (tauT - fxTau) * Math.min(1, dt * 2.5);
    updateSparks(dt);
    for (i = flashes.length - 1; i >= 0; i--) {
      flashes[i].t += dt;
      if (flashes[i].t >= flashes[i].dur) flashes.splice(i, 1);
    }
  };

  /* ---------------- 描画 ---------------- */
  FW.render = function (ctx, dt) {
    var i, j;
    /* 残光をうすくする（8bitの切り捨てで残るごく淡い跡は、差の合成で確実に消す） */
    if (!fxEmpty) {
      fxIdle += dt;
      fxc.setTransform(1, 0, 0, 1, 0, 0);
      if (fxIdle > fxTau * 6 + 1.2) {
        fxc.globalCompositeOperation = 'source-over';
        fxc.fillStyle = '#000'; fxc.fillRect(0, 0, fx.width, fx.height);
        fxEmpty = true; bx0 = by0 = 1e9; bx1 = by1 = -1e9;
      } else if (devRect()) {
        fadeAcc += dt / fxTau;
        if (fadeAcc >= 0.05) {
          fxc.globalCompositeOperation = 'source-over';
          fxc.fillStyle = 'rgba(0,0,0,' + (1 - Math.exp(-fadeAcc)).toFixed(4) + ')';
          fxc.fillRect(_r[0], _r[1], _r[2], _r[3]);
          fadeAcc = 0;
        }
        subAcc += dt;
        if (canDiff && subAcc >= 0.25) {
          subAcc = 0;
          fxc.globalCompositeOperation = 'difference';
          fxc.fillStyle = '#010101';
          fxc.fillRect(_r[0], _r[1], _r[2], _r[3]);
          fxc.fillRect(_r[0], _r[1], _r[2], _r[3]);
        }
      }
    }
    fxc.setTransform(S, 0, 0, S, 0, 0);
    fxc.globalCompositeOperation = 'lighter';
    fxc.lineCap = 'butt';

    glowIdle += dt;
    var glowOn = glowIdle < 0.6 || flashes.length > 0;
    if (glowOn) {
      ga.globalCompositeOperation = 'source-over';
      ga.globalAlpha = 1;
      ga.fillStyle = '#000';
      ga.fillRect(0, 0, glowA.width, glowA.height);
      ga.globalCompositeOperation = 'lighter';
    }

    lr = lg = lb = 0;
    qx0 = qy0 = 1e9; qx1 = qy1 = -1e9;
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';

    for (i = 0; i < shells.length; i++) {
      var sh = shells[i];
      if (sh.phase === 'rise') { drawRise(ctx, sh); continue; }
      for (j = 0; j < sh.layers.length; j++) if (!sh.layers[j].dead) drawLayer(ctx, sh.layers[j]);
      if (sh.carriers.length) {
        ctx.beginPath();
        var any = false;
        for (j = 0; j < sh.carriers.length; j++) {
          var c = sh.carriers[j];
          if (c.done) continue;
          ctx.moveTo(c.px, c.py); ctx.lineTo(c.x, c.y + 0.5); any = true;
        }
        if (any) { ctx.lineWidth = 1.6 * U; ctx.strokeStyle = 'rgba(255,170,100,0.55)'; ctx.stroke(); }
      }
    }
    drawSparks(ctx);

    /* 閃光 */
    for (i = 0; i < flashes.length; i++) {
      var f = flashes[i], u = f.t / f.dur, a = (1 - u) * (1 - u) * f.k, r = f.r * (0.55 + 0.9 * u);
      var gd = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      gd.addColorStop(0, css(f.c, a));
      gd.addColorStop(0.28, css(f.c, a * 0.42));
      gd.addColorStop(1, css(f.c, 0));
      ctx.fillStyle = gd;
      ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
      var q = r * 0.6 * GS, gx = f.x * GS, gy = f.y * GS;
      var g2 = ga.createRadialGradient(gx, gy, 0, gx, gy, q);
      g2.addColorStop(0, css(f.c, a));
      g2.addColorStop(0.4, css(f.c, a * 0.4));
      g2.addColorStop(1, css(f.c, 0));
      ga.fillStyle = g2;
      ga.fillRect(gx - q, gy - q, q * 2, q * 2);
      gbox(f.x - r * 0.6, f.y - r * 0.6); gbox(f.x + r * 0.6, f.y + r * 0.6);
      lr += f.c[0] * a * 0.9; lg += f.c[1] * a * 0.9; lb += f.c[2] * a * 0.9;
    }

    /* 起動直後の負荷計測：真っ黒な残光・にじみを画面いっぱいに重ねて（見た目は変わらない）実機の速さを測る */
    if (FW.stress) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fx, 0, 0);
      ctx.setTransform(S, 0, 0, S, 0, 0);
      glowIdle = 0;
    }
    /* 残光を空へ */
    if (!FW.stress && !fxEmpty && devRect()) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fx, _r[0], _r[1], _r[2], _r[3], _r[0], _r[1], _r[2], _r[3]);
      ctx.setTransform(S, 0, 0, S, 0, 0);
    }

    /* 広いにじみ：空気が花火の色に染まる。段階的に縮めて戻すことで、なめらかにぼかす。水面の映りこみにも使う */
    if (glowOn) {
      HB.scene.smokeGlow(ga, GS, light, gbox);
      gb.globalCompositeOperation = 'copy';
      gb.drawImage(glowA, 0, 0, glowB.width, glowB.height);
      gc.globalCompositeOperation = 'copy';
      gc.drawImage(glowB, 0, 0, glowC.width, glowC.height);
      bc.globalCompositeOperation = 'copy';
      bc.globalAlpha = 1;
      bc.drawImage(glowA, 0, 0);
      bc.globalCompositeOperation = 'lighter';
      bc.globalAlpha = 0.9;
      bc.drawImage(glowB, 0, 0, bloom.width, bloom.height);
      bc.globalAlpha = 1;
      bc.drawImage(glowC, 0, 0, bloom.width, bloom.height);
      /* 光っているあたりだけを重ねる（画面全体を毎回ぬらない） */
      var m = 96 * U;
      var ux0 = Math.min(qx0, pq[0]) - m, uy0 = Math.min(qy0, pq[1]) - m, ux1 = Math.max(qx1, pq[2]) + m, uy1 = Math.max(qy1, pq[3]) + m;
      if (FW.stress) { ux0 = 0; uy0 = 0; ux1 = L.W; uy1 = L.H; }
      var sx0 = Math.max(0, Math.floor(ux0 * GS)), sy0 = Math.max(0, Math.floor(uy0 * GS));
      var sx1 = Math.min(bloom.width, Math.ceil(ux1 * GS)), sy1 = Math.min(bloom.height, Math.ceil(uy1 * GS));
      if (sx1 > sx0 && sy1 > sy0) {
        ctx.globalAlpha = 0.9;
        ctx.drawImage(bloom, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0 / GS, sy0 / GS, (sx1 - sx0) / GS, (sy1 - sy0) / GS);
        ctx.globalAlpha = 1;
      }
    }
    pq[0] = qx0; pq[1] = qy0; pq[2] = qx1; pq[3] = qy1;
    FW.glowOn = glowOn;

    var m = Math.max(lr, lg, lb);
    if (m > 0.5) { light.r = lr / m; light.g = lg / m; light.b = lb / m; }
    light.level = clamp(m / 255, 0, 1);
    ctx.globalCompositeOperation = 'source-over';
  };

  FW.stats = function () { return { shells: shells.length, sparks: sn, fxEmpty: fxEmpty }; };
  /* 動作確認用：残光レイヤに残っている明るさの最大値と、0でない画素の割合 */
  FW.fxResidue = function () {
    var d = fxc.getImageData(0, 0, fx.width, fx.height).data, mx = 0, nz = 0;
    for (var i = 0; i < d.length; i += 4) {
      var v = Math.max(d[i], d[i + 1], d[i + 2]);
      if (v > mx) mx = v;
      if (v > 0) nz++;
    }
    return { max: mx, nonzero: nz / (d.length / 4) };
  };
})();
