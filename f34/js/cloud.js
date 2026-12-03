/* 入道雲 — 雲のしくみ
   雲は「上昇気流（サーマル）」ごとのかたまり。
   ・頭（キャップ）：ドーム形。てっぺんで新しいふくらみが生まれ、外側へころがって横で雲にとけこむ（もくもく）。
   ・柱の皮（スキン）：頭が上がるたびに、その高さに一周ぶんのふくらみを並べる。雲が太ると皮も外へ広がる。
   ・中身（フィル）：皮のすき間から空が見えないように、柱の中を大きなかけらでうめる。
   底は描くときに一本の線で平らに切り、下から見上げた暗い底面を別に描く。
   いちばん上（対流圏の天井）に届くと、かなとこ雲が風下へ広がる。単位は km（x 右、y 上、z 奥）。 */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U, SP = NY.sprites;
  var C = NY.cloud = {};
  var PI = Math.PI;
  var BUDGET = 720;
  var rnd = U.rng(20261203);

  C.base = 1.25;     /* 雲の底の高さ */
  C.tropo = 11.3;    /* かなとこの高さ */
  C.puffs = []; C.thermals = [];

  function pickPuff() { return SP.puff[Math.floor(rnd() * SP.puff.length)]; }
  function pickSolid() { return SP.solid[Math.floor(rnd() * SP.solid.length)]; }

  function Puff(x, y, z, r, kind) {
    this.x = x; this.y = y; this.z = z; this.r = r; this.rx = r; this.ry = r;
    this.kind = kind;
    this.v = kind === 'base' ? SP.base[Math.floor(rnd() * SP.base.length)] : (kind === 'fill' || kind === 'skirt' || kind === 'far') ? pickSolid() : pickPuff();
    this.g = 0; this.gs = 0.8; this.a = 1; this.fade = 0;
    this.lit = 1; this.litT = 1; this.glow = 0; this.dead = false; this.age = 0; this.T = null;
    this.sx = 0; this.sy = 0; this.sd = 1; this.ss = 0; this.ph2 = rnd() * 6.28;
  }
  function add(p) { C.puffs.push(p); return p; }
  /* かなとこ雲のぶんは取っておく */
  C.budget = BUDGET;   /* とても重い端末では main.js が下げる */
  C.room = function (n, anvil) { return C.puffs.length + (n || 0) < C.budget - (anvil ? 0 : 70); };

  /* ---------- サーマル ---------- */
  function Thermal(o) {
    this.ax = o.x; this.az = o.z; this.y = o.y; this.yMax = o.yMax || 99; this.vy = o.vy || 0.3;
    this.Rc = o.Rc; this.RcMax = o.RcMax || o.Rc; this.main = !!o.main; this.caps = []; this.nCap = o.nCap || 8;
    this.om = o.om || 0.3; this.lean = o.lean || 0.04;
    this.nextBand = C.base + o.Rc * 0.3; this.age = 0; this.matured = 0; this.grow = o.grow || 0; this.szK = o.szK || 1;
  }
  Thermal.prototype.cx = function (y) { return this.ax + this.lean * (y - C.base); };
  /* 柱の太さ（下は少し細い） */
  Thermal.prototype.col = function (y) {
    var w = this.main ? 1 + 0.1 * Math.sin(y * 0.85 + 1.7) + 0.05 * Math.sin(y * 2.1) : 1;
    return this.Rc * (0.78 + 0.22 * U.sstep(C.base, C.base + 2.5, y)) * w;
  };
  Thermal.prototype.spawnCap = function (th0) {
    var p = new Puff(0, 0, 0, 0.1, 'cap');
    p.T = this; p.th = th0 !== undefined ? th0 : rnd.range(0, 0.45);
    p.ph = rnd.range(-PI - 0.25, 0.25);
    p.sz = rnd.range(0.32, 0.48) * this.szK;
    p.g = th0 !== undefined ? 1 : 0; p.gs = 1 / rnd.range(1.4, 2.4);
    this.placeCap(p);
    this.caps.push(p); add(p);
    return p;
  };
  Thermal.prototype.placeCap = function (p) {
    var R = this.Rc, cy = this.y - R * 0.55, rr = R * 0.6, st = Math.sin(p.th);
    p.x = this.cx(this.y) + rr * st * Math.cos(p.ph);
    p.y = cy + rr * Math.cos(p.th);
    p.z = this.az + rr * st * Math.sin(p.ph) * 0.88;
    p.r = R * p.sz;
  };
  /* 柱の皮：その高さに一周ぶん（手前半分）のふくらみ */
  Thermal.prototype.band = function (yb) {
    var R = this.col(yb), n = Math.round(3 + 2.3 * this.Rc), i;
    for (i = 0; i < n && C.room(); i++) {
      var ph = -PI - 0.25 + (PI + 0.5) * (i + rnd.range(0.15, 0.85)) / n;
      var p = add(new Puff(0, 0, 0, 0.1, 'skin'));
      p.T = this; p.ph = ph; p.fr = rnd.range(0.5, 0.72); p.yb = yb + rnd.range(-0.12, 0.12) * this.Rc; p.sr = rnd.range(0.3, 0.46);
      p.gs = 1 / rnd.range(0.8, 1.4);
      /* 日の当たる側には小さなふくらみ（カリフラワーのつぶ）を重ねる */
      if (ph < -PI * 0.4 && this.Rc > 0.9 && rnd() < 0.3 && C.room()) {
        var q = add(new Puff(0, 0, 0, 0.1, 'skin'));
        q.T = this; q.ph = ph + rnd.range(-0.15, 0.15); q.fr = p.fr + rnd.range(0.22, 0.32); q.yb = p.yb + rnd.range(0.05, 0.25) * this.Rc;
        q.sr = rnd.range(0.18, 0.27); q.gs = p.gs;
      }
    }
    if (C.room()) {
      var f = add(new Puff(0, 0, 0, 0.1, 'fill'));
      f.T = this; f.ph = -PI / 2; f.fr = -0.3; f.yb = yb; f.sr = 0.64; f.gs = 1 / 1.2;
    }
    this.placeAll();
  };
  Thermal.prototype.placeAll = function () { /* 位置は C.update でまとめて計算 */ };
  Thermal.prototype.update = function (dt) {
    this.age += dt;
    if (!this.main) {
      var room = U.sstep(this.yMax, this.yMax - 1.2, this.y);
      this.y = Math.min(this.yMax, this.y + this.vy * dt * (0.25 + 0.75 * room));
      this.Rc = Math.min(this.RcMax, this.Rc + this.grow * dt);
      if (this.y >= this.yMax - 0.02) this.matured += dt;
    }
    var om = this.om * (this.matured > 0 ? Math.max(0, 1 - this.matured / 7) : 1);
    for (var i = this.caps.length - 1; i >= 0; i--) {
      var p = this.caps[i];
      if (om > 0) p.th += om * dt * (0.35 + 0.65 * Math.sin(p.th + 0.35));
      this.placeCap(p);
      /* 横まで来たふくらみは、柱の皮にとけこむ */
      if (p.th > 1.85) { this.caps.splice(i, 1); p.fade = 1e-3; p.T = null; }
    }
    var want = this.matured > 6 ? this.caps.length : this.nCap;
    while (this.caps.length < want && C.room(0, this === C.main)) this.spawnCap();   /* 本体の頭はいつも湧きつづける */
    while (this.nextBand < this.y - this.Rc * 0.7 && C.room(3, this === C.main)) {
      this.band(this.nextBand);
      this.nextBand += Math.max(0.4, this.Rc * 0.45);
    }
  };

  /* ---------- 雲をつくる ---------- */
  C.reset = function (seed) {
    rnd = U.rng(seed || 20261203);
    C.puffs.length = 0; C.thermals.length = 0; C.anvil = null;
    C.foot = null;
    /* はじめの小さな白い雲（わた雲） */
    var T = new Thermal({ x: -2.2, z: 30, y: 2.05, Rc: 0.95, main: true, nCap: 8, om: 0.14, lean: 0.07, szK: 1.0 });
    C.main = T; C.thermals.push(T);
    for (var i = 0; i < T.nCap; i++) T.spawnCap(rnd.range(0.1, 1.8));
    T.update(0);
    /* 横にひろがった、底の平らなわた雲 */
    var side = [[-1.35, 0.55], [-0.75, 0.62], [0.8, 0.6], [1.35, 0.5]];
    for (i = 0; i < side.length; i++) {
      var sp = add(new Puff(T.ax + side[i][0], C.base + side[i][1] * 0.55, T.az - 0.4 + rnd.range(-0.2, 0.2), side[i][1], 'skirt'));
      sp.v = pickPuff();
    }
    for (i = 0; i < C.puffs.length; i++) C.puffs[i].g = 1;
    /* 遠くの小さな雲 */
    var far = [[-34, 62, 1.1], [-15, 80, 0.9], [22, 70, 1.2], [40, 55, 1.0], [8, 95, 0.8]];
    for (i = 0; i < far.length; i++) C.addSmallCloud(far[i][0], far[i][1], far[i][2]);
  };

  C.addSmallCloud = function (x, z, s) {
    var n = 3 + Math.floor(rnd() * 3);
    for (var k = 0; k < n; k++) {
      var u = (k / (n - 1)) * 2 - 1;
      var p = add(new Puff(x + u * 1.1 * s, C.base + 0.35 * s + (1 - u * u) * 0.35 * s, z + rnd.range(-0.3, 0.3), s * rnd.range(0.5, 0.7), 'far'));
      p.g = 1;
    }
    for (k = 0; k < 2; k++) { var b = add(new Puff(x + (k - 0.5) * 1.1 * s, C.base, z - 0.3, s * 0.75, 'base')); b.g = 1; b.far = true; }
  };

  /* 雲の足もと：サーマルの間を低いふくらみでつなぐ */
  C.ensureSkirt = function (x0, x1, zc, depth) {
    var step = 0.9;
    for (var x = x0; x <= x1; x += step) {
      var ok = false;
      for (var i = 0; i < C.puffs.length; i++) {
        var p = C.puffs[i];
        if (p.kind === 'skirt' && Math.abs(p.x - x) < step * 0.7) { ok = true; break; }
      }
      if (!ok && C.room()) {
        var r = rnd.range(0.6, 0.9);
        var b = add(new Puff(x + rnd.range(-0.25, 0.25), C.base + r * 0.35, zc - depth * rnd.range(0.35, 0.8), r, 'skirt'));
        b.gs = 1 / 1.5;
      }
    }
  };

  /* 下から新しいサーマルが湧き上がる */
  C.addThermal = function (x, z, yMax, Rc) {
    if (!C.room(60)) return null;
    var T = new Thermal({ x: x, z: z, y: C.base + Rc * 0.5, yMax: yMax, Rc: Rc * 0.55, vy: rnd.range(0.34, 0.46), nCap: 5 + Math.round(Rc * 2), om: 0.45, lean: rnd.range(0.02, 0.08), grow: Rc * 0.09 });
    T.RcMax = Rc;
    for (var i = 0; i < T.nCap; i++) { var p = T.spawnCap(rnd.range(0.0, 1.6)); p.g = 0; p.gs = 1 / rnd.range(0.7, 1.4); }
    C.thermals.push(T);
    C.ensureSkirt(x - Rc * 0.7, x + Rc * 0.7, z, Rc * 0.8);
    return T;
  };

  /* さわったところが、もこっとふくらむ */
  C.bulge = function (p) {
    if (!p || !C.room(4)) return;
    var T = p.T || C.main;
    var n = 2 + Math.floor(rnd() * 2);
    for (var k = 0; k < n; k++) {
      var q = add(new Puff(0, 0, 0, 0.1, 'bulge'));
      if (p.kind === 'skin' || p.kind === 'bulge') {
        q.T = T; q.ph = p.ph + rnd.range(-0.25, 0.25); q.fr = (p.fr || 0.6) + rnd.range(0.15, 0.3);
        q.yb = p.yb + rnd.range(0.0, 0.3) * T.Rc; q.sr = (p.sr || 0.35) * rnd.range(0.45, 0.65);
      } else {
        /* 頭や中身をさわったとき：そのかけらの外側にくっつける */
        var dx = p.x - T.cx(p.y), dz = p.z - T.az, ang = Math.atan2(dz / 0.88, dx);
        if (Math.sin(ang) > 0.2) ang = -ang;
        q.T = T; q.ph = ang + rnd.range(-0.2, 0.2); q.fr = Math.min(1.1, Math.hypot(dx, dz / 0.88) / Math.max(0.3, T.col(p.y)) + 0.2);
        q.yb = p.y + rnd.range(0, 0.4) * p.r; q.sr = (p.r / T.Rc) * rnd.range(0.45, 0.62);
      }
      q.gs = 1 / rnd.range(0.6, 0.95); q.pop = true;
    }
  };

  /* ---------- かなとこ雲 ---------- */
  /* 天井に届いたら、風下（右）へ広がる板のような雲。広がる前線が届いた場所から順に現れる。
     前のふち（上の面が光る）を横に並べ、その奥に下面、柱の上にはきのこの笠のような張り出し。 */
  C.startAnvil = function () {
    if (C.anvil) return;
    var T = C.main, cx = T.cx(C.tropo), az = T.az, list = [], x;
    for (x = -5.6; x <= 19; x += 2.1) {
      var dx = x + rnd.range(-0.5, 0.5);
      /* かなとこは柱から四方へ広がるので、手前のふちは柱の前（こちら側）にある。風下ほど幅が広い */
      var hw = dx >= 0 ? 3.9 + 0.08 * dx : 3.9 * Math.max(0.3, 1 + dx / 7);
      list.push({ dx: dx, dz: -hw + rnd.range(-0.3, 0.3), d: Math.abs(dx) * (dx < 0 ? 1.6 : 1), type: 'edge' });
    }
    /* 柱の上の、きのこの笠のような張り出し（塔とかなとこをつなぐ） */
    for (var k = 0; k < 9; k++) {
      var a = -PI * (k + 0.5) / 9;
      list.push({ dx: Math.cos(a) * 3.0 + 0.4, dz: Math.sin(a) * 1.5, d: 0.5 + k * 0.1, type: 'core', yo: rnd.range(-0.5, 0.2) });
    }
    list.sort(function (p, q) { return p.d - q.d; });
    C.anvil = { t: 0, R: 0, cx: cx, az: az, items: list, made: 0 };
  };
  function anvilStep(dt) {
    var A = C.anvil; if (!A) return;
    A.t += dt;
    A.R = 21 * (1 - Math.exp(-A.t / 10));
    while (A.made < A.items.length && A.items[A.made].d < A.R + 1.0 && C.room(0, true)) {
      var it = A.items[A.made++], d = Math.abs(it.dx);
      var p;
      if (it.type === 'core') {
        p = add(new Puff(0, 0, 0, 1, 'core'));
        p.item = it; p.gs = 1 / 2.2; p.r = rnd.range(1.7, 2.2); p.ytop = C.tropo - 0.75 + it.yo;
        continue;
      }
      p = add(new Puff(0, 0, 0, 1, 'anvil'));
      p.item = it; p.gs = 1 / 2.6;
      if (it.type === 'edge') {
        p.v = d > 11 ? SP.anvil[2] : SP.anvil[A.made % 2];
        p.rx = rnd.range(2.6, 3.2) * (d > 11 ? 1.2 : 1);
        p.ry = U.lerp(1.55, 0.42, U.sat(d / 17)) * (it.dx < 0 ? 0.8 : 1);
      } else {
        p.v = SP.under[A.made % 2]; p.under = true;
        p.rx = rnd.range(3.2, 4.2); p.ry = 0.9;
      }
      /* 手前のふちは見上げると高く見えるので、少しだけおさえて板の上の線をそろえる */
      p.ytop = (C.tropo + 0.3 + it.dx * 0.012 + rnd.range(-0.06, 0.06)) * Math.sqrt((A.az + it.dz) / A.az);
      p.slide = 2.5;
    }
  }
  function placeAnvil(p) {
    var A = C.anvil, it = p.item, k = 1 - p.g, d = Math.max(1, Math.abs(it.dx));
    var s = 1 - p.slide * k / d;
    p.x = A.cx + it.dx * s + A.t * 0.015; p.z = A.az + it.dz;
    if (p.kind === 'core') { p.y = p.ytop; return; }
    p.y = p.under ? p.ytop - 1.3 - p.ry * 0.3 : p.ytop - p.ry; p.r = p.rx;
  }

  /* ---------- 毎フレーム ---------- */
  C.update = function (dt, mainTop, anvilOn) {
    var T = C.main, i;
    if (mainTop !== undefined) {
      var prevY = T.y;
      T.y = mainTop;
      /* 高くなるほど太く、天井ちかくで横に張り出す */
      T.Rc = 0.95 + 1.55 * U.sstep(2.2, 7.5, T.y) + 0.6 * U.sstep(8.5, C.tropo, T.y);
      T.nCap = Math.round(8 + 6 * U.sstep(2.2, 8, T.y));
      T.om = 0.14 + 0.24 * U.sat((T.y - prevY) / Math.max(dt, 1e-4) / 0.2);
      if (T.y > 2.7) C.ensureSkirt(T.ax - T.Rc * 1.1, T.ax + T.Rc * 1.1, T.az, T.Rc * 0.9);
    }
    for (i = 0; i < C.thermals.length; i++) C.thermals[i].update(dt);
    if (anvilOn) { C.startAnvil(); anvilStep(dt); }
    var P = C.puffs, t = C.time = (C.time || 0) + dt;
    for (i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      p.age += dt;
      if (p.g < 1) p.g = Math.min(1, p.g + p.gs * dt);
      if (p.kind === 'anvil' || p.kind === 'core') placeAnvil(p);
      else if (p.T && p.kind !== 'cap') {
        /* 皮・中身・ふくらみ：サーマルが太ると外へ広がる */
        var Tp = p.T, R = Tp.col(p.yb), br = 1 + 0.025 * Math.sin(t * 0.35 + p.ph2);
        p.x = Tp.cx(p.yb) + R * p.fr * Math.cos(p.ph);
        p.z = Tp.az + R * p.fr * Math.sin(p.ph) * 0.88;
        p.y = p.yb;
        p.r = Tp.Rc * p.sr * br * (p.kind === 'fill' ? 1 : (0.8 + 0.2 * U.sstep(C.base, C.base + 2.5, p.yb)));
      }
      /* 横まで来たふくらみは、縮みながら雲の中へ（最後にすっと消える） */
      if (p.fade > 0) { p.fade += dt * 0.8; p.a = 1 - U.sstep(0.55, 1, p.fade); p.r *= 1 - 0.5 * dt; if (p.fade >= 1) p.dead = true; }
      if (p.dead) P.splice(i, 1);
    }
    updateFoot(dt);
  };

  /* 雲の底の足あと（だ円）：底を平らに切る線と、下から見える底面に使う */
  var segs = [];
  function updateFoot(dt) {
    var P = C.puffs, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0, iv = [];
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (p.kind === 'far' || p.far || p.kind === 'anvil' || p.a < 0.5) continue;
      if (p.y - p.r * Math.max(0.2, p.g) > C.base + 0.05) continue;
      var rr = p.r * Math.max(0.2, p.g) * 0.8;
      x0 = Math.min(x0, p.x - rr); x1 = Math.max(x1, p.x + rr);
      if (p.g > 0.3) iv.push([p.x - rr * 0.9, p.x + rr * 0.9]);
      z0 = Math.min(z0, p.z - rr * 0.6); z1 = Math.max(z1, p.z + rr * 0.4); n++;
    }
    if (!n) return;
    /* 雲がある区間（すき間には底面を描かない） */
    iv.sort(function (a, b) { return a[0] - b[0]; });
    segs.length = 0;
    for (var k = 0; k < iv.length; k++) {
      var L = segs[segs.length - 1];
      if (L && iv[k][0] <= L[1] + 0.1) L[1] = Math.max(L[1], iv[k][1]); else segs.push([iv[k][0], iv[k][1]]);
    }
    var f = { cx: (x0 + x1) / 2, a: (x1 - x0) / 2, cz: (z0 + z1) / 2, b: Math.max(0.4, (z1 - z0) / 2) };
    if (!C.foot) C.foot = f;
    else {
      var k = 1 - Math.exp(-dt * 2), F = C.foot;
      F.cx += (f.cx - F.cx) * k; F.a += (f.a - F.a) * k; F.cz += (f.cz - F.cz) * k; F.b += (f.b - F.b) * k;
    }
  }

  /* ---------- 日の光がとどくか ----------
     塔ごとの「向き」（太陽に向いた側が明るい）と、ほかの塔（円柱で近似）・かなとこ雲（楕円体）の影。
     かけら1つずつの重なりでは計算しない（まだらにならないように）。 */
  var cyl = [];
  function rayCyl(o, L, c) {
    /* 鉛直な円柱 (c.x, c.z, 半径 c.r, 高さ c.y0..c.y1) を通る長さ */
    var ox = o[0] - c.x, oz = o[2] - c.z, a = L[0] * L[0] + L[2] * L[2];
    if (a < 1e-6) return 0;
    var b = 2 * (ox * L[0] + oz * L[2]), cc = ox * ox + oz * oz - c.r * c.r, disc = b * b - 4 * a * cc;
    if (disc <= 0) return 0;
    var sq = Math.sqrt(disc), t0 = (-b - sq) / (2 * a), t1 = (-b + sq) / (2 * a);
    if (t1 <= 0) return 0;
    if (t0 < 0) t0 = 0;
    if (L[1] > 1e-4) {
      var ty0 = (c.y0 - o[1]) / L[1], ty1 = (c.y1 - o[1]) / L[1];
      if (ty0 > t0) t0 = ty0; if (ty1 < t1) t1 = ty1;
    } else if (o[1] < c.y0 || o[1] > c.y1) return 0;
    return t1 > t0 ? t1 - t0 : 0;
  }
  var lcur = 0, O = [0, 0, 0];
  C.light = function (L, shadowH, frac, dt) {
    var P = C.puffs, n = P.length, i, j, T;
    cyl.length = 0;
    for (i = 0; i < C.thermals.length; i++) {
      T = C.thermals[i];
      var top = T.y + T.Rc * 0.1;
      cyl.push({ T: T, x: T.cx((C.base + top) * 0.5), z: T.az + T.Rc * 0.1, r: T.col(top) * 0.78, y0: C.base, y1: top });
    }
    var anv = [];
    for (i = 0; i < n; i++) if (P[i].kind === 'anvil' && !P[i].under && P[i].g > 0.2) anv.push(P[i]);
    var M = C.main, lx = L[0], ly = L[1], lz = L[2];
    var baseDk = C.baseDk = 0.18 + 0.3 * U.sstep(3, 9.5, M.y);
    var cnt = Math.ceil(n * frac);
    for (var c = 0; c < cnt; c++) {
      i = (lcur + c) % n;
      var q = P[i];
      if (q.kind === 'far' || q.far) { q.litT = shadowH > -5 ? U.sstep(shadowH - 0.6, shadowH + 0.6, q.y) : 1; continue; }
      /* 塔の向き */
      var nx, ny, nz, shape;
      if (q.kind === 'anvil') { nx = 0; ny = 1; nz = -0.3; if (q.under) { nx = 0; ny = -1; nz = 0; } }
      else if (q.kind === 'cap') { var st = Math.sin(q.th); nx = st * Math.cos(q.ph); ny = Math.cos(q.th) * 0.8 + 0.1; nz = st * Math.sin(q.ph) * 0.88; }
      else if (q.T && q.kind !== 'fill') { nx = Math.cos(q.ph); ny = 0.12; nz = Math.sin(q.ph) * 0.88; }
      else if (q.kind === 'fill') { nx = 0; ny = 0.12; nz = -0.88; }
      else { nx = q.x - M.cx(q.y); ny = 0.3; nz = (q.z - M.az) - 0.6; }
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      shape = U.sstep(-0.5, 0.45, (nx * lx + ny * ly + nz * lz) / nl);
      /* 夕日が低くなると、かなとこの下面が下から照らされる */
      if (q.under) shape = U.sstep(0.3, 0.1, ly);
      /* ほかの塔・かなとこの影 */
      var ro = q.kind === 'anvil' ? q.ry : q.r * 0.8, sum = 0;
      O[0] = q.x + lx * ro; O[1] = q.y + ly * ro; O[2] = q.z + lz * ro;
      for (j = 0; j < cyl.length; j++) if (cyl[j].T !== q.T || q.kind === 'anvil') sum += rayCyl(O, L, cyl[j]) * (q.kind === 'anvil' ? 0.3 : 1);
      var anvK = q.kind === 'anvil' ? 0 : 0.22;
      for (j = 0; j < anv.length; j++) {
        var a = anv[j]; if (a === q) continue;
        var k = a.rx / Math.max(0.2, a.ry * 0.9), dx = a.x - O[0], dy = (a.y - O[1]) * k, dz = a.z - O[2];
        var lyk = ly * k, ll = Math.sqrt(lx * lx + lyk * lyk + lz * lz), t = (dx * lx + dy * lyk + dz * lz) / ll;
        if (t <= 0) continue;
        var rj = a.rx * 0.8 * a.g, d2 = dx * dx + dy * dy + dz * dz - t * t;
        if (d2 < rj * rj) sum += 2 * Math.sqrt(rj * rj - d2) / Math.sqrt(k) * anvK;
      }
      var lit = shape * (0.04 + 0.96 * Math.exp(-sum * 0.55));
      /* 雲の底のほう：育って厚くなるほど上の雲の影に入り、灰色にくもる */
      lit *= 1 - baseDk * (1 - U.sstep(C.base, C.base + 2.7, q.y - (q.kind === 'anvil' ? 0 : q.r * 0.3)));
      if (shadowH > -5) lit *= U.sstep(shadowH - 0.6, shadowH + 0.9, q.y + (q.kind === 'anvil' ? q.ry : q.r * 0.5));
      q.litT = lit;
    }
    lcur = n ? (lcur + cnt) % n : 0;
    var k2 = 1 - Math.exp(-dt * 4);
    for (i = 0; i < n; i++) { var pp = P[i]; pp.lit += (pp.litT - pp.lit) * (pp.age < 0.1 ? 1 : k2); }
  };

  /* ---------- 描く ---------- */
  var order = [];
  C.project = function (cam) {
    var P = C.puffs, n = P.length;
    order.length = 0;
    for (var i = 0; i < n; i++) {
      var p = P[i];
      cam.proj(p.x, p.y, p.z, p);
      if (p.sd > 0.3) order.push(p);
    }
    order.sort(function (a, b) { return b.sd - a.sd; });
    return order;
  };
  function popScale(p) {
    var t = p.g;
    if (p.pop) { var c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
    /* 新しいかけらは、半分くらいの大きさから、すっと現れる */
    var s0 = p.kind === 'anvil' ? 0 : p.kind === 'cap' ? 0.2 : 0.45;
    return s0 + (1 - s0) * (1 - Math.pow(1 - t, 3));
  }
  function drawPuff(ctx, cam, p, W, H) {
    var v = p.v, s = p.ss, w, h, x0, y0;
    if (p.kind === 'anvil') {
      var gx = 0.25 + 0.75 * popScale(p);
      var rxp = p.rx * s * gx, ryp = p.ry * s * (0.5 + 0.5 * gx);
      w = rxp / v.rad * v.w; h = ryp / v.radY * v.h;
      x0 = p.sx - v.cx / v.w * w; y0 = p.sy - v.cy / v.h * h;
    } else {
      var rp = p.r * s * Math.max(0.001, popScale(p));
      w = rp / v.rad * v.w; h = w;
      x0 = p.sx - v.cx / v.rad * rp; y0 = p.sy - (p.kind === 'base' ? v.baseY : v.cy) / v.rad * rp;
    }
    if (x0 > W || y0 > H || x0 + w < 0 || y0 + h < 0 || w < 0.5) { p.vis = false; return; }
    p.vis = true; p.hx = x0 + w * 0.5; p.hy = y0 + h * 0.5; p.hr = (p.kind === 'anvil' ? h * 0.4 : w * 0.3);
    var a = p.a * (p.pop || p.kind === 'anvil' ? 1 : U.sstep(0, p.kind === 'cap' ? 0.25 : 0.35, p.g));
    if (a < 0.005) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    ctx.drawImage(v.amb, x0, y0, w, h);
    var la = p.lit * a;
    if (la > 0.01 || p.glow > 0.01) ctx.globalCompositeOperation = 'lighter';
    if (la > 0.01) { ctx.globalAlpha = la > 1 ? 1 : la; ctx.drawImage(v.sun, x0, y0, w, h); }
    if (p.glow > 0.01) { ctx.globalAlpha = Math.min(1, p.glow * a); ctx.drawImage(v.glow, x0, y0, w, h); }
  }
  /* 底の線（手前のふち）の画面の高さ */
  var tmp = {};
  function baseY(cam, x, z) { cam.proj(x, C.base, z, tmp); return tmp.sy; }
  C.draw = function (ctx, cam, pal, flashI) {
    var W = cam.W, H = cam.H, list = order, i, F = C.foot;
    /* 遠くの小さな雲（そのまま） */
    var clipOn = false, k;
    for (i = 0; i < list.length; i++) {
      var p = list[i];
      var main = !(p.kind === 'far' || p.far);
      if (main && !clipOn && F) {
        /* ここから先は本体：底を平らに切る */
        ctx.save(); ctx.beginPath();
        var N = 20, yl = baseY(cam, F.cx - F.a, F.cz), yr = baseY(cam, F.cx + F.a, F.cz);
        ctx.moveTo(-10, -H); ctx.lineTo(W + 10, -H); ctx.lineTo(W + 10, yr);
        for (k = N; k >= 0; k--) {
          var u = (k / N) * 2 - 1, xx = F.cx + F.a * u, zz = F.cz - F.b * Math.sqrt(Math.max(0, 1 - u * u));
          cam.proj(xx, C.base, zz, tmp); ctx.lineTo(tmp.sx, tmp.sy);
        }
        ctx.lineTo(-10, yl); ctx.closePath(); ctx.clip();
        clipOn = true;
      }
      drawPuff(ctx, cam, p, W, H);
    }
    if (clipOn) ctx.restore();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (F) drawUnder(ctx, cam, pal, flashI || 0);
  };
  /* 下から見上げた、平らで少し暗い雲の底 */
  function drawUnder(ctx, cam, pal, flashI) {
    var F = C.foot, k, yTop = 1e9, yBot = -1e9;
    ctx.beginPath();
    for (var si = 0; si < segs.length; si++) {
      var xa = Math.max(segs[si][0], F.cx - F.a), xb = Math.min(segs[si][1], F.cx + F.a);
      if (xb - xa < 0.2) continue;
      var N = Math.max(6, Math.round((xb - xa) * 2)), front = [], back = [];
      for (k = 0; k <= N; k++) {
        var xx = xa + (xb - xa) * k / N, u = (xx - F.cx) / F.a, sq = Math.sqrt(Math.max(0, 1 - u * u));
        /* 区間の両はしは細くする */
        var taper = U.sstep(0, 0.9, Math.min(xx - xa, xb - xx));
        cam.proj(xx, C.base, F.cz - F.b * sq, tmp); front.push(tmp.sx, tmp.sy);
        var wob = Math.sin(xx * 1.7 + 1.3) * 0.08 + Math.sin(xx * 4.3) * 0.04;
        cam.proj(xx, C.base, F.cz - F.b * sq + 2 * F.b * sq * (0.92 + wob) * taper, tmp); back.push(tmp.sx, tmp.sy);
        if (front[front.length - 1] < yTop) yTop = front[front.length - 1];
        if (back[back.length - 1] > yBot) yBot = back[back.length - 1];
      }
      ctx.moveTo(front[0], front[1]);
      for (k = 1; k <= N; k++) ctx.lineTo(front[k * 2], front[k * 2 + 1]);
      for (k = N; k >= 0; k--) ctx.lineTo(back[k * 2], back[k * 2 + 1]);
      ctx.closePath();
    }
    if (yBot - yTop < 0.8) return;
    var a = pal.amb, m = 0.74 - 0.3 * (C.baseDk || 0), dk = [a[0] * m + flashI * 0.3, a[1] * m + flashI * 0.28, a[2] * (m + 0.04) + flashI * 0.4];
    var far = U.mix3(dk, pal.hor, 0.35);
    var gr = ctx.createLinearGradient(0, yTop, 0, yBot);
    gr.addColorStop(0, U.css(dk)); gr.addColorStop(0.7, U.css(U.mix3(dk, far, 0.6))); gr.addColorStop(1, U.css(far, 0.85));
    ctx.fillStyle = gr; ctx.fill();
  }

  /* さわった場所にいちばん近い手前のかけら */
  C.hit = function (x, y, slack) {
    var best = null, bd = 1e9;
    for (var i = order.length - 1; i >= 0; i--) {
      var p = order[i];
      if (!p.vis || p.kind === 'far' || p.far || p.a < 0.5) continue;
      var d = Math.hypot(p.hx - x, p.hy - y) / Math.max(8, p.hr);
      if (d < 1 && p.kind !== 'anvil') return p;
      if (d < bd) { bd = d; best = p; }
    }
    return bd < (slack || 2.2) ? best : null;
  };
  /* 画面での雲のひろがり */
  C.bounds = function () {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i < order.length; i++) {
      var p = order[i]; if (!p.vis || p.kind === 'far' || p.far) continue;
      x0 = Math.min(x0, p.hx - p.hr * 1.5); x1 = Math.max(x1, p.hx + p.hr * 1.5);
      y0 = Math.min(y0, p.hy - p.hr * 1.5); y1 = Math.max(y1, p.hy + p.hr * 1.5);
    }
    return { x0: x0, x1: x1, y0: y0, y1: y1 };
  };
})(window);
