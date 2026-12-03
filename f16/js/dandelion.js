'use strict';
// タンポポ1株：状態（つぼみ→花→とじる→たおれる→おきあがる→わたげ→はだか→かれる）と描画
(function () {
  var V = TP.view;
  var lerp = TP.lerp, clamp = TP.clamp;

  // 光：右上・やや後ろから（x右, y上, z手前）
  var LX = 0.52, LY = 0.74, LZ = 0.30;
  (function () { var l = Math.sqrt(LX * LX + LY * LY + LZ * LZ); LX /= l; LY /= l; LZ /= l; })();

  var COL = {
    yellow: { outer: [255, 221, 64], inner: [247, 168, 8], under: [222, 186, 74], stripe: [128, 104, 58], style: [234, 150, 0], edge: 'rgba(196,128,0,0.20)', vein: 'rgba(220,150,0,0.18)' },
    white: { outer: [255, 253, 244], inner: [252, 236, 160], under: [236, 230, 206], stripe: [184, 172, 136], style: [230, 190, 60], edge: 'rgba(160,150,120,0.20)', vein: 'rgba(200,190,160,0.20)' }
  };
  var WILT = [158, 120, 56];
  var BRACT = [92, 136, 48], BRACT_IN = [150, 182, 96], BRACT_OUT = [72, 108, 42];
  var BROWN = [128, 100, 58];

  var _p = { x: 0, y: 0, d: 0 };
  var _w = [0, 0, 0], _f = [0, 0];

  function shade(c, lit, back) {
    var k = 0.60 + 0.52 * lit;
    if (back) k += 0.12; // 薄い花びらは光が透ける
    return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  }

  // ------------------------------------------------------------------
  var nextId = 1;
  function Plant(o) {
    this.id = nextId++;
    this.X = o.X; this.z = o.z;
    this.white = !!o.white;
    this.hero = !!o.hero;
    this.rseed = (Math.random() * 1e9) | 0;
    var r = TP.rng(this.rseed);
    this.r = r;
    var H = V.H;
    var big = this.hero ? 1.08 : 1;
    this.Lb = H * 0.36 * (0.86 + 0.26 * r()) * big;
    this.Ls = this.Lb * (1.36 + 0.14 * r());
    this.Rf = H * 0.090 * (0.92 + 0.16 * r()) * big;
    this.Rb = H * 0.122 * (0.93 + 0.12 * r()) * big;
    this.lean = (r() - 0.5) * 0.16;
    this.lieDir = r() < 0.5 ? -1 : 1;
    this.sway = 0; this.swayV = 0; this.swayPhase = r() * 10;
    this.state = o.state || 'flower';
    this.st = 0;
    this.o = 1; this.w = 0; this.e = 0; this.lie = 0; this.grow = 1; this.bud = 1;
    this.alpha = 1; this.dead = false; this.brown = 0;
    this.L = this.Lb;
    this.autoT = o.autoT !== undefined ? o.autoT : 40 + r() * 30;
    this.relAcc = 0;
    this.touchT = 0;
    this.tuft = false;
    this.flash = 0;
    this.lod = -1;
    this.spr = null; this.sprKey = '';
    this.leafSpr = null; this.leafKey = '';
    this.head = { x: 0, y: 0, ang: 0, r: 10, ok: false };
    this.pts = new Float32Array(26);
    this.setState(this.state);
  }
  TP.Plant = Plant;

  Plant.prototype.setState = function (s) {
    this.state = s; this.st = 0;
    switch (s) {
      case 'sprout': this.grow = 0; this.L = 0; this.o = 0; this.bud = 0.3; break;
      case 'bud': this.o = 0; this.w = 0; this.bud = 0.45; break;
      case 'flower': this.o = 1; this.w = 0; this.bud = 1; this.L = this.Lb; this.grow = 1; break;
      case 'ball': this.e = 1; this.L = this.Ls; this.o = 0; this.w = 1; this.lie = 0; this.grow = 1; this.bud = 1;
        if (!this.seeds) this.makeSeeds(); break;
    }
  };

  Plant.prototype.isFlower = function () { return this.state === 'flower' || this.state === 'opening'; };
  Plant.prototype.isBall = function () { return this.state === 'ball'; };
  Plant.prototype.busy = function () {
    var s = this.state; return s === 'closing' || s === 'lying' || s === 'rising' || s === 'unfurl';
  };

  // ---- 形のデータ（LODごと） ----
  Plant.prototype.computeLod = function () {
    var rDev = this.Rb * V.dpr / this.z;
    var lod = rDev > 80 ? 2 : (rDev > 26 ? 1 : 0);
    if (lod !== this.lod) {
      this.lod = lod;
      this.dispose();
      this.makeShape();
    }
  };

  Plant.prototype.makeShape = function () {
    var r = TP.rng(this.rseed + 17);
    var lod = Math.max(1, this.lod);
    // 舌状花（花びら）
    var counts = lod === 2 ? [36, 32, 28, 24, 20, 16, 11, 7] : [24, 20, 16, 12, 8];
    var K = counts.length, lig = [];
    for (var i = 0; i < K; i++) {
      var t = i / (K - 1), n = counts[i], off = r() * 6.283;
      for (var j = 0; j < n; j++) {
        lig.push({
          a: off + j / n * 6.2832 + (r() - 0.5) * 0.13, t: t,
          len: lerp(1.0, 0.26, Math.pow(t, 0.8)) * (0.92 + 0.13 * r()),
          wid: lerp(0.18, 0.115, t) * (0.88 + 0.24 * r()),
          elO: lerp(0.07, 1.30, Math.pow(t, 1.2)) + (r() - 0.5) * 0.12,
          bR: lerp(0.20, 0.04, t), z0: lerp(0.0, 0.13, t),
          curl: (r() - 0.5) * 0.09, cj: r()
        });
      }
    }
    this.lig = lig;
    // 総苞片
    var ib = [], nib = lod === 2 ? 18 : 11;
    for (i = 0; i < nib; i++) ib.push({ a: i / nib * 6.2832 + (r() - 0.5) * 0.2, len: 0.9 + 0.2 * r(), wid: 0.20 + 0.04 * r(), cj: r() });
    this.ib = ib;
    var ob = [], nob = lod === 2 ? 13 : 8;
    for (i = 0; i < nob; i++) ob.push({ a: (i + 0.5) / nob * 6.2832 + (r() - 0.5) * 0.35, len: 0.85 + 0.3 * r(), wid: 0.10 + 0.03 * r(), cj: r(), curl: 0.6 + 0.4 * r() });
    this.ob = ob;
    // 花柱（中心の小さなくるくる）
    var sty = [];
    if (lod === 2) for (i = 0; i < 90; i++) { var rr = Math.sqrt(r()) * 0.27, aa = r() * 6.283; sty.push({ x: Math.cos(aa) * rr, y: Math.sin(aa) * rr, a: r() * 6.283, s: 0.5 + 0.7 * r() }); }
    this.sty = sty;
    // 葉
    var leaves = [], nl = 5 + ((r() * 4) | 0), base = r() * 6.283;
    for (i = 0; i < nl; i++) {
      var lobes = [];
      var nlo = 3 + ((r() * 3) | 0);
      for (var s = 0; s < 2; s++) {
        var side = [];
        for (j = 0; j < nlo; j++) {
          var u = 0.16 + (j + r() * 0.35) * (0.56 / nlo);
          side.push({ u: u, w: 0.07 + 0.09 * (j / nlo) + r() * 0.05, back: 0.03 + r() * 0.05 });
        }
        lobes.push(side);
      }
      leaves.push({
        phi: base + i / nl * 6.283 + (r() - 0.5) * 0.7,
        lift: 0.18 + r() * 0.42, len: (0.30 + 0.16 * r()), droop: 0.1 + r() * 0.25,
        lobes: lobes, tipW: 0.10 + r() * 0.05, col: r(), red: r()
      });
    }
    this.leaves = leaves;
  };

  // 種（綿毛）を球面に並べる（下側は花茎なので空ける）
  Plant.prototype.makeSeeds = function () {
    var lod = Math.max(1, this.lod < 0 ? 1 : this.lod);
    var n = this.hero ? 176 : (lod === 2 ? 150 : 96);
    if (this.lod === 0) n = 70;
    var r = TP.rng(this.rseed + 99);
    var seeds = [];
    var ga = Math.PI * (3 - Math.sqrt(5));
    var m = Math.round(n / 0.88);
    for (var i = 0; i < m && seeds.length < n; i++) {
      var y = 1 - (i + 0.5) / m * 2;
      if (y < -0.76) continue;
      var rad = Math.sqrt(1 - y * y), th = ga * i + (r() - 0.5) * 0.3;
      var dx = Math.cos(th) * rad, dz = Math.sin(th) * rad, dy = y;
      // ゆらぎ
      dx += (r() - 0.5) * 0.08; dy += (r() - 0.5) * 0.08; dz += (r() - 0.5) * 0.08;
      var l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      seeds.push({ x: dx / l, y: dy / l, z: dz / l, on: true, ps: r() * 6.283, lj: 0.94 + 0.1 * r(), pj: 0.9 + 0.2 * r(), bj: 0.9 + 0.2 * r() });
    }
    this.seeds = seeds;
    this.nSeeds = seeds.length;
    this.nOn = seeds.length;
  };
  // Safari はキャンバスのメモリをすぐに返さないので、幅0にして手ばなす
  Plant.prototype.dispose = function () {
    if (this.spr) { this.spr.cv.width = 0; this.spr.cv.height = 0; }
    if (this.leafSpr) { this.leafSpr.back.width = 0; this.leafSpr.front.width = 0; }
    this.spr = null; this.sprKey = ''; this.leafSpr = null; this.leafKey = '';
  };

  // ---- 状態の更新 ----
  Plant.prototype.update = function (dt, game) {
    this.st += dt;
    var st = this.st;
    if (this.flash > 0) this.flash -= dt;
    switch (this.state) {
      case 'sprout':
        this.grow = TP.easeOut(st / 2.2);
        if (st > 2.2) { this.setState('bud'); this.L = 0; game.onPlantEvent(this, 'bud'); }
        break;
      case 'bud':
        this.L = this.Lb * 0.62 * TP.easeOut(st / 1.6);
        this.bud = lerp(0.45, 0.85, TP.smooth(st / 1.6));
        if (st > 1.6 + this.budWait) this.startOpen(game);
        break;
      case 'opening':
        var k = st / 1.5;
        this.o = TP.easeInOut(k);
        this.bud = lerp(0.85, 1, TP.smooth(k));
        this.L = lerp(this.Lb * 0.62, this.Lb, TP.easeOut(k));
        if (k >= 1) { this.setState('flower'); }
        break;
      case 'flower':
        if (st > this.autoT) this.startClose(game);
        break;
      case 'closing':
        k = st / 1.3;
        this.o = 1 - TP.easeInOut(k);
        this.w = TP.smooth(k * 1.3);
        if (k >= 1) { this.setState('lying'); game.onPlantEvent(this, 'lie'); }
        break;
      case 'lying':
        this.o = 0; this.w = 1;
        this.lie = TP.easeInOut(st / 1.0);
        if (st > 1.5) { this.setState('rising'); game.onPlantEvent(this, 'rise'); }
        break;
      case 'rising':
        k = st / 1.5;
        this.lie = 1 - TP.easeInOut(k);
        this.L = lerp(this.Lb, this.Ls, TP.easeInOut(k));
        if (k >= 1) {
          this.lie = 0; this.e = 0;
          if (!this.seeds) this.makeSeeds();
          this.setState('unfurl');
          game.onPlantEvent(this, 'brush');
        }
        break;
      case 'unfurl':
        k = st / 2.1;
        this.e = TP.clamp(k, 0, 1);
        if (!this.tuft && st > 0.35) { this.tuft = true; game.onPlantEvent(this, 'tuft'); }
        if (k >= 1) { this.setState('ball'); game.onPlantEvent(this, 'ball'); }
        break;
      case 'ball':
        if (this.nOn <= 0) { this.setState('bald'); this.baldT = 9 + Math.random() * 8; }
        break;
      case 'bald':
        if (st > this.baldT) this.setState('wither');
        break;
      case 'wither':
        k = st / 3.5;
        this.brown = TP.smooth(k * 1.6);
        this.alpha = 1 - TP.smooth((k - 0.35) / 0.65);
        if (k >= 1) this.dead = true;
        break;
    }
    if (this.state !== 'sprout' && this.grow < 1) this.grow = Math.min(1, this.grow + dt);
    this.updateSway(dt, game);
  };

  Plant.prototype.startOpen = function (game) {
    if (this.state !== 'bud') return false;
    this.setState('opening');
    game.onPlantEvent(this, 'open');
    return true;
  };
  Plant.prototype.startClose = function (game) {
    if (this.state !== 'flower' && this.state !== 'opening') return false;
    this.w = 0;
    this.setState('closing');
    this.o = 1;
    game.onPlantEvent(this, 'close');
    return true;
  };

  Plant.prototype.updateSway = function (dt, game) {
    var h = this.head;
    var area;
    switch (this.state) {
      case 'ball': area = 0.25 + 0.75 * this.nOn / this.nSeeds; break;
      case 'unfurl': area = 0.2 + 0.6 * this.e; break;
      case 'flower': case 'opening': area = 0.45; break;
      case 'sprout': area = 0; break;
      default: area = 0.18;
    }
    var hx = h.ok ? h.x : V.sx(this.X, this.z), hy = h.ok ? h.y : V.groundY(this.z) - this.L / this.z;
    var Yw = V.C - (hy - V.horizon) * this.z;
    TP.wind.world(this.X, Math.max(0, Yw), this.z, _w);
    TP.wind.puff(hx, hy, _f);
    var fx = _w[0] + _f[0] * this.z * 0.5;
    var L = Math.max(30, this.L);
    var torque = fx * area * 0.0042 * (300 / L) * (1 + 0.4 * Math.sin(TP.wind.t * 2.1 + this.swayPhase));
    var K = 16, D = 2.6;
    this.swayV += (torque - K * this.sway - D * this.swayV) * dt;
    this.sway += this.swayV * dt;
    if (this.sway > 0.7) { this.sway = 0.7; this.swayV *= -0.3; }
    if (this.sway < -0.7) { this.sway = -0.7; this.swayV *= -0.3; }
    // 綿毛：風で種がはなれる
    if (this.state === 'ball' && this.nOn > 0) {
      var wy = _w[1] - _f[1] * this.z * 0.5;
      var sp = Math.sqrt(fx * fx + wy * wy);
      var fsp = Math.sqrt(_f[0] * _f[0] + _f[1] * _f[1]) * this.z;
      var th = 62;
      if (sp > th) {
        var q = (sp - th) / 240;
        var rate = this.nOn * 0.9 * q * Math.sqrt(q);
        if (fsp > 300) rate *= 1.6;
        this.relAcc += rate * dt;
        var cnt = 0;
        while (this.relAcc >= 1 && this.nOn > 0 && cnt < 40) {
          this.relAcc -= 1; cnt++;
          game.releaseSeed(this, fx, wy, sp);
        }
        if (this.nOn <= 0) this.relAcc = 0;
      } else {
        this.relAcc *= 0.9;
      }
      // 残り少ない綿毛は、しぜんにぽろぽろ落ちていく
      var frac = this.nOn / this.nSeeds;
      var trickle = frac < 0.35 ? 0.12 : 0.004;
      if (Math.random() < this.nOn * trickle * dt) game.releaseSeed(this, _w[0] + 20, 10, 40);
    }
  };

  // ---- 花茎の形（根元から先へ曲がる） ----
  Plant.prototype.computeStalk = function (t) {
    var z = this.z;
    var bx = V.sx(this.X, z), by = V.groundY(z);
    var Ls = this.L / z * this.grow;
    var pts = this.pts, N = 12;
    var lean = this.lean + this.sway;
    var lieA = this.lie * this.lieDir * 1.42;
    var sb = 0.24;
    var wit = this.brown * 0.9 * this.lieDir;
    var x = bx, y = by, ds = Ls / N;
    pts[0] = x; pts[1] = y;
    var th = 0;
    for (var i = 1; i <= N; i++) {
      var s = (i - 0.5) / N;
      th = lean * s + lieA * Math.min(1, s / sb) + wit * s * s;
      x += Math.sin(th) * ds; y -= Math.cos(th) * ds;
      pts[i * 2] = x; pts[i * 2 + 1] = y;
    }
    var s1 = 1;
    this.tipAng = lean * s1 + lieA + wit;
    this.tipX = x; this.tipY = y;
    this.baseX = bx; this.baseY = by;
  };

  // ---- 頭（花／綿毛）のスプライト描画 ----
  // 花：局所座標 円盤(x,y) + 法線 z、単位 = Rf。傾き tau で手前へ向く。
  function renderFlower(ctx, p, S, o, w, budK, spent) {
    var lod = Math.max(1, p.lod);
    var E = TP.easeInOut(o);
    var tau = lerp(0.16, 0.98, TP.easeOut(o));
    var st = Math.sin(tau), ct = Math.cos(tau);
    var col = p.white ? COL.white : COL.yellow;
    S *= budK;
    var els = [];
    var i, L = p.lig;
    var lenK = spent ? lerp(0.56, 1, E) * (1 - 0.12 * w) : lerp(0.50, 1, E);
    var bRK = lerp(0.40, 1, E);
    // 花びら
    for (i = 0; i < L.length; i++) {
      var g = L[i];
      var el = lerp(spent ? 1.40 : 1.53, g.elO, E);
      if (spent) el += (g.cj - 0.5) * 0.5 * w * (1 - E);
      var ca = Math.cos(g.a), sa = Math.sin(g.a), ce = Math.cos(el), se = Math.sin(el);
      var len = g.len * lenK, bR = g.bR * bRK;
      var bx = bR * ca, by = bR * sa, bz = g.z0 * E;
      var droop = 0.10 * (1 - g.t) * E;
      var tx = bx + len * ce * ca, ty = by + len * ce * sa, tz = bz + len * se - droop * len;
      var bul = (0.05 + g.curl) * len * E;
      var mx = bx + 0.5 * len * ce * ca, my = by + 0.5 * len * ce * sa, mz = bz + 0.5 * len * se + bul;
      var hw = g.wid * 0.5 * lerp(0.55, 1, E) * (spent ? 1 - 0.35 * w : 1);
      var wx = -sa * hw, wy = ca * hw;
      // 法線（表）
      var nx = -se * ca, ny = -se * sa, nz = ce;
      var nzc = -ny * ct + nz * st; // 手前向き成分
      var nyc = ny * st + nz * ct;
      var front = nzc >= 0;
      var lit = nx * LX + nyc * LY + nzc * LZ;
      if (!front) lit = -lit;
      var c = TP.mix(col.outer, col.inner, Math.pow(g.t, 0.85) * 0.92 + g.cj * 0.08);
      if (!front) {
        // 裏側：外側の花びらだけ、すじの入った少し暗い色
        var ot = (1 - g.t) * (1 - g.t);
        c = TP.mix(TP.mix(c, [230, 190, 80], 0.25), TP.mix(col.under, col.stripe, 0.2 + 0.3 * g.cj), ot);
      }
      if (w > 0 && spent) c = TP.mix(c, WILT, w * (0.45 + 0.55 * (1 - g.t)));
      var kk = 0.80 + 0.30 * Math.max(0, lit) + (!front && E > 0.3 ? 0.06 : 0);
      c = [Math.min(255, c[0] * kk), Math.min(255, c[1] * kk), Math.min(255, c[2] * kk)];
      var cDeep = TP.rgb([c[0] * 0.93, c[1] * 0.80, c[2] * 0.55]);
      var cTip = TP.rgb([Math.min(255, c[0] * 1.03), Math.min(255, c[1] * 1.04), Math.min(255, c[2] * 1.1 + 8)]);
      els.push({ k: 0, d: (-my * ct + mz * st) + 0.02 * g.t, g: g,
        bx: bx, by: by, bz: bz, mx: mx, my: my, mz: mz, tx: tx, ty: ty, tz: tz, wx: wx, wy: wy,
        dx: ce * ca, dy: ce * sa, dz: se, c: TP.rgb(c), cd: cDeep, ct: cTip, front: front });
    }
    // 内側の総苞片：閉じると花を包む
    var ib = p.ib;
    var bEl = lerp(1.74, 1.30, E), bLen = lerp(spent ? 0.84 : 0.86, 0.56, E);
    for (i = 0; i < ib.length; i++) {
      var b = ib[i];
      ca = Math.cos(b.a); sa = Math.sin(b.a);
      var r0 = 0.15;
      var ce2 = Math.cos(bEl), se2 = Math.sin(bEl);
      var l = bLen * b.len;
      var b0x = r0 * ca, b0y = r0 * sa, b0z = -0.27;
      var dx = ce2 * ca, dy = ce2 * sa, dz = se2;
      // 外向き法線
      nx = se2 * ca; ny = se2 * sa; nz = -ce2;
      nzc = -ny * ct + nz * st; nyc = ny * st + nz * ct;
      front = nzc >= 0;
      lit = nx * LX + nyc * LY + nzc * LZ; if (!front) lit = -lit * 0.6;
      c = front ? TP.mix(BRACT, BRACT_IN, b.cj * 0.3) : BRACT_IN;
      if (p.brown) c = TP.mix(c, BROWN, p.brown);
      c = shade(c, Math.max(0, lit), false);
      var hw2 = b.wid * 0.5;
      els.push({ k: 1, d: (-(b0y + dy * l * 0.5) * ct + (b0z + dz * l * 0.5) * st) - 0.05,
        bx: b0x, by: b0y, bz: b0z, dx: dx, dy: dy, dz: dz, l: l, wx: -sa * hw2, wy: ca * hw2, bul: 0.06 + 0.06 * (1 - E),
        nx: ca, ny: sa, c: TP.rgb(c), front: front });
    }
    // 外側の総苞片：セイヨウは反りかえる、シロバナは立つ
    var ob = p.ob;
    for (i = 0; i < ob.length; i++) {
      b = ob[i];
      ca = Math.cos(b.a); sa = Math.sin(b.a);
      var oel = p.white ? 1.25 : lerp(0.2, -1.05, TP.smooth(o * 1.5 + 0.3)) * b.curl;
      ce2 = Math.cos(oel); se2 = Math.sin(oel);
      l = (p.white ? 0.34 : 0.44) * b.len;
      b0x = 0.15 * ca; b0y = 0.15 * sa; b0z = -0.30;
      dx = ce2 * ca; dy = ce2 * sa; dz = se2;
      nx = se2 * ca; ny = se2 * sa; nz = -ce2;
      nzc = -ny * ct + nz * st; nyc = ny * st + nz * ct;
      front = nzc >= 0;
      lit = nx * LX + nyc * LY + nzc * LZ; if (!front) lit = -lit * 0.6;
      c = TP.mix(BRACT_OUT, [128, 100, 92], b.cj * 0.35);
      if (p.brown) c = TP.mix(c, BROWN, p.brown);
      c = shade(c, Math.max(0, lit), false);
      hw2 = b.wid * 0.5;
      els.push({ k: 1, d: (-(b0y + dy * l * 0.5) * ct + (b0z + dz * l * 0.5) * st) - 0.08,
        bx: b0x, by: b0y, bz: b0z, dx: dx, dy: dy, dz: dz, l: l, wx: -sa * hw2, wy: ca * hw2, bul: -0.08,
        nx: ca, ny: sa, c: TP.rgb(c), front: front });
    }
    // 花床（中心の黄色い台）
    if (E > 0.15) els.push({ k: 2, d: -0.18 });
    els.sort(function (a, b) { return a.d - b.d; });

    // 射影
    function PX(x, y, z) { return x * S; }
    function PY(x, y, z) { return -(y * st + z * ct) * S; }

    var lw = Math.max(0.5, S * 0.006);
    ctx.lineJoin = 'round';
    for (i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.k === 2) {
        var dr = 0.25 * S * lerp(0.5, 1, E), dyc = PY(0, 0, 0.08 * E);
        var dg = ctx.createRadialGradient(0, dyc - dr * 0.2 * st, 0, 0, dyc, dr);
        dg.addColorStop(0, p.white ? '#f4dc80' : '#f0a400');
        dg.addColorStop(1, p.white ? '#f8e8a8' : '#f8c418');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.ellipse(0, dyc, dr, dr * st, 0, 0, 6.2832); ctx.fill();
        continue;
      }
      ctx.beginPath();
      if (e.k === 0) {
        var bx0 = e.bx, by0 = e.by, bz0 = e.bz;
        var wx0 = e.wx, wy0 = e.wy;
        ctx.moveTo(PX(bx0 - wx0 * 0.35), PY(0, by0 - wy0 * 0.35, bz0));
        ctx.quadraticCurveTo(PX(e.mx - wx0 * 1.05), PY(0, e.my - wy0 * 1.05, e.mz), PX(e.tx - wx0 * 0.92), PY(0, e.ty - wy0 * 0.92, e.tz));
        // 先端の5つのぎざぎざ
        var nt = lod === 2 ? 5 : 3;
        var ddx = e.dx * 0.035 * e.g.len, ddy = e.dy * 0.035 * e.g.len, ddz = e.dz * 0.035 * e.g.len;
        for (var q = 1; q < nt * 2; q++) {
          var f = -0.92 + 1.84 * q / (nt * 2);
          var inset = (q % 2 === 1) ? 0 : 1;
          var xx = e.tx + wx0 * f - ddx * inset, yy = e.ty + wy0 * f - ddy * inset, zz = e.tz - ddz * inset;
          if (q % 2 === 1) { xx += ddx * 0.4; yy += ddy * 0.4; zz += ddz * 0.4; }
          ctx.lineTo(PX(xx), PY(0, yy, zz));
        }
        ctx.lineTo(PX(e.tx + wx0 * 0.92), PY(0, e.ty + wy0 * 0.92, e.tz));
        ctx.quadraticCurveTo(PX(e.mx + wx0 * 1.05), PY(0, e.my + wy0 * 1.05, e.mz), PX(bx0 + wx0 * 0.35), PY(0, by0 + wy0 * 0.35, bz0));
        ctx.closePath();
        if (lod === 2 && S > 40) {
          // 花びらごとに、根元は濃く先は明るく
          var lgr = ctx.createLinearGradient(PX(bx0), PY(0, by0, bz0), PX(e.tx), PY(0, e.ty, e.tz));
          lgr.addColorStop(0, e.cd); lgr.addColorStop(0.45, e.c); lgr.addColorStop(1, e.ct);
          ctx.fillStyle = lgr;
        } else ctx.fillStyle = e.c;
        ctx.fill();
        if (lod === 2 && S > 40) {
          ctx.strokeStyle = col.edge; ctx.lineWidth = lw * 0.8; ctx.stroke();
          if (e.front) {
            ctx.beginPath();
            for (var v = -1; v <= 1; v += 2) {
              ctx.moveTo(PX(bx0 + wx0 * 0.12 * v), PY(0, by0 + wy0 * 0.12 * v, bz0));
              ctx.quadraticCurveTo(PX(e.mx + wx0 * 0.4 * v), PY(0, e.my + wy0 * 0.4 * v, e.mz), PX(e.tx + wx0 * 0.38 * v - e.dx * 0.06), PY(0, e.ty + wy0 * 0.38 * v - e.dy * 0.06, e.tz - e.dz * 0.06));
            }
            ctx.strokeStyle = col.vein; ctx.lineWidth = lw * 0.8; ctx.stroke();
          }
        } else if (lod >= 1) {
          ctx.strokeStyle = col.edge; ctx.lineWidth = lw * 0.8; ctx.stroke();
        }
      } else {
        // 総苞片：ひ針形
        var l2 = e.l;
        var mx2 = e.bx + e.dx * l2 * 0.45 + e.nx * e.bul * l2, my2 = e.by + e.dy * l2 * 0.45 + e.ny * e.bul * l2, mz2 = e.bz + e.dz * l2 * 0.45;
        var tx2 = e.bx + e.dx * l2, ty2 = e.by + e.dy * l2, tz2 = e.bz + e.dz * l2;
        ctx.moveTo(PX(e.bx - e.wx * 0.7), PY(0, e.by - e.wy * 0.7, e.bz));
        ctx.bezierCurveTo(PX(e.bx - e.wx * 1.25 + e.dx * l2 * 0.25), PY(0, e.by - e.wy * 1.25 + e.dy * l2 * 0.25, e.bz + e.dz * l2 * 0.25),
          PX(mx2 - e.wx * 0.9), PY(0, my2 - e.wy * 0.9, mz2), PX(tx2), PY(0, ty2, tz2));
        ctx.bezierCurveTo(PX(mx2 + e.wx * 0.9), PY(0, my2 + e.wy * 0.9, mz2),
          PX(e.bx + e.wx * 1.25 + e.dx * l2 * 0.25), PY(0, e.by + e.wy * 1.25 + e.dy * l2 * 0.25, e.bz + e.dz * l2 * 0.25), PX(e.bx + e.wx * 0.7), PY(0, e.by + e.wy * 0.7, e.bz));
        ctx.closePath();
        ctx.fillStyle = e.c; ctx.fill();
        if (lod === 2) { ctx.strokeStyle = 'rgba(40,70,20,0.35)'; ctx.lineWidth = lw; ctx.stroke(); }
      }
    }
    // 中心の花柱（くるっと巻いた柱頭）
    if (lod === 2 && E > 0.55 && !spent) {
      var a = (E - 0.55) / 0.45;
      ctx.strokeStyle = TP.rgb(col.style, 0.75 * a);
      ctx.lineWidth = Math.max(0.5, S * 0.008);
      ctx.beginPath();
      var sty = p.sty, rr = S * 0.016;
      for (i = 0; i < sty.length; i++) {
        var s = sty[i];
        var cx = PX(s.x), cy = PY(0, s.y, 0.16 + 0.1 * (1 - Math.hypot(s.x, s.y) / 0.3));
        ctx.moveTo(cx + Math.cos(s.a) * rr * s.s, cy + Math.sin(s.a) * rr * s.s);
        ctx.arc(cx, cy, rr * s.s, s.a, s.a + 3.6);
      }
      ctx.stroke();
    }
    // 花茎のつけね（受け口）の位置を返す
    return { x: 0, y: -(0 * st + (-0.42) * ct) * S };
  }

  // 綿毛の球：局所座標 x右 y上(花茎の向き) z手前、単位 = Rb
  function renderBall(ctx, p, S, e, lod) {
    var E = TP.easeInOut(e);
    var Eb = TP.smooth(e / 0.5);
    var seeds = p.seeds;
    var i, s;
    var rn0 = lerp(0.44, 0.86, E);
    var phi = lerp(0.07, 1.18, Math.pow(E, 0.75));
    var cphi = Math.cos(phi), sphi = Math.sin(phi);
    var nb = lod === 2 ? (p.hero ? 22 : 17) : 9;
    var bl = 0.31;
    var r0 = 0.08;
    var backB = new Path2D(), frontB = new Path2D(), backK = new Path2D(), frontK = new Path2D();
    var ach = [];
    var lw = Math.max(0.5, S * 0.0052);
    var bundle = 0.10;
    for (i = 0; i < seeds.length; i++) {
      s = seeds[i];
      if (!s.on) continue;
      // 向き（つぼみの束 → 球）
      var bx = s.x * bundle, by = 1, bz = s.z * bundle;
      var bL = Math.sqrt(bx * bx + by * by + bz * bz); bx /= bL; by /= bL; bz /= bL;
      var dx = lerp(bx, s.x, E), dy = lerp(by, s.y, E), dz = lerp(bz, s.z, E);
      var dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
      var rn = rn0 * s.lj;
      var nx = dx * rn, ny = dy * rn, nz = dz * rn;
      var back = dz < -0.05;
      var K = back ? backK : frontK, B = back ? backB : frontB;
      // くちばし（細い柄）
      var ar = r0 + 0.17;
      K.moveTo(dx * ar * S, -dy * ar * S);
      K.lineTo(nx * S, -ny * S);
      ach.push(dx, dy, dz);
      // 冠毛（かさ）
      var e1x, e1y, e1z;
      if (Math.abs(dz) < 0.9) { e1x = dy; e1y = -dx; e1z = 0; } else { e1x = 0; e1y = dz; e1z = -dy; }
      var el = Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z); e1x /= el; e1y /= el; e1z /= el;
      var e2x = dy * e1z - dz * e1y, e2y = dz * e1x - dx * e1z, e2z = dx * e1y - dy * e1x;
      var cp = cphi, sp = sphi * s.pj;
      if (sp > 1) sp = 1;
      var L = bl * s.bj * S;
      var sx0 = nx * S, sy0 = -ny * S;
      for (var j = 0; j < nb; j++) {
        var ps = s.ps + j / nb * 6.2832;
        var cps = Math.cos(ps), sps = Math.sin(ps);
        var ux = dx * cp + (e1x * cps + e2x * sps) * sp;
        var uy = dy * cp + (e1y * cps + e2y * sps) * sp;
        B.moveTo(sx0, sy0);
        // 先がすこし上へそる（遠い株は直線で軽く）
        if (lod === 2) B.quadraticCurveTo(sx0 + ux * L * 0.55, sy0 - uy * L * 0.55, sx0 + (ux + dx * 0.12) * L, sy0 - (uy + dy * 0.12) * L);
        else B.lineTo(sx0 + (ux + dx * 0.1) * L, sy0 - (uy + dy * 0.1) * L);
      }
    }
    // 総苞片（閉じた筒 → 反りかえって垂れる）
    // 球のうす白いにじみ（毛が重なった明るさ）
    if (E > 0.4) {
      var hz = ctx.createRadialGradient(0, 0, 0.2 * S, 0, 0, 1.18 * S);
      var ha = (E - 0.4) / 0.6 * (lod === 2 ? 1 : 0.8);
      hz.addColorStop(0, 'rgba(255,255,255,0)');
      hz.addColorStop(0.62, 'rgba(255,255,255,' + (0.07 * ha).toFixed(3) + ')');
      hz.addColorStop(0.9, 'rgba(255,255,255,' + (0.16 * ha).toFixed(3) + ')');
      hz.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hz; ctx.beginPath(); ctx.arc(0, 0, 1.18 * S, 0, 6.2832); ctx.fill();
    }
    var bracts = function (wantFront) {
      var ib = p.ib, ob = p.ob;
      var all = [];
      for (var q = 0; q < ib.length; q++) all.push([ib[q], 0]);
      for (q = 0; q < ob.length; q++) all.push([ob[q], 1]);
      for (q = 0; q < all.length; q++) {
        var b = all[q][0], outer = all[q][1];
        var ca = Math.cos(b.a), sa = Math.sin(b.a);
        var fz = sa; // 手前向き
        if ((fz >= 0) !== wantFront) continue;
        var elc = outer ? (p.white ? 1.25 : -0.9) : 1.70;
        var elr = outer ? (p.white ? -0.6 : -1.25) : -1.15;
        var elv = lerp(elc, elr, outer && !p.white ? 1 : Eb);
        var len = (outer ? 0.22 : lerp(0.56, 0.36, Eb)) * b.len;
        var r1 = lerp(0.16, 0.09, Eb);
        var b0x = r1 * ca, b0y = -0.16, b0z = r1 * sa;
        var ce = Math.cos(elv), se = Math.sin(elv);
        var ddx = ce * ca, ddy = se, ddz = ce * sa;
        var hw = b.wid * 0.5 * (outer ? 0.45 : lerp(0.95, 0.24, Eb));
        var wx = -sa * hw, wz = ca * hw;
        var mx = b0x + ddx * len * 0.5 + ca * 0.05 * Eb, my = b0y + ddy * len * 0.5 + 0.04 * Eb, mz = b0z + ddz * len * 0.5;
        var tx = b0x + ddx * len, ty = b0y + ddy * len - 0.04 * Eb, tz = b0z + ddz * len;
        var lit = (ca * se) * LX + (-ce) * LY + (sa * se) * LZ;
        var c = outer ? BRACT_OUT : BRACT;
        c = TP.mix(c, [150, 150, 96], 0.25 + 0.5 * Eb);
        if (p.brown) c = TP.mix(c, BROWN, p.brown);
        c = shade(c, Math.max(0, -lit) * 0.6 + 0.25, false);
        ctx.beginPath();
        ctx.moveTo((b0x - wx * 0.6) * S, -b0y * S);
        ctx.quadraticCurveTo((mx - wx) * S, -my * S, tx * S, -ty * S);
        ctx.quadraticCurveTo((mx + wx) * S, -my * S, (b0x + wx * 0.6) * S, -b0y * S);
        ctx.closePath();
        ctx.fillStyle = TP.rgb(c); ctx.fill();
        if (lod === 2) { ctx.strokeStyle = 'rgba(40,60,20,0.3)'; ctx.lineWidth = lw; ctx.stroke(); }
      }
    };
    var white = p.brown ? TP.rgb(TP.mix([255, 255, 255], [200, 190, 160], p.brown)) : '#fff';
    ctx.lineCap = 'round';
    // 奥の冠毛
    ctx.strokeStyle = white;
    ctx.globalAlpha = lod === 2 ? 0.30 : 0.38;
    ctx.lineWidth = lw; ctx.stroke(backB);
    ctx.globalAlpha = 0.32; ctx.lineWidth = lw * 1.1; ctx.stroke(backK);
    ctx.globalAlpha = 1;
    bracts(false);
    // 痩果（茶色の実）と花床
    ctx.strokeStyle = 'rgba(150,126,84,0.6)';
    ctx.lineWidth = Math.max(0.6, S * 0.010);
    ctx.beginPath();
    for (i = 0; i < ach.length; i += 3) {
      if (ach[i + 2] < -0.35) continue;
      ctx.moveTo(ach[i] * (r0 - 0.02) * S, -ach[i + 1] * (r0 - 0.02) * S);
      ctx.lineTo(ach[i] * (r0 + 0.12) * S, -ach[i + 1] * (r0 + 0.12) * S);
    }
    ctx.stroke();
    var gr = ctx.createRadialGradient(-0.02 * S, -0.03 * S, 0, 0, 0, 0.08 * S);
    gr.addColorStop(0, '#efe8d0'); gr.addColorStop(1, '#b4a27a');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, 0.075 * S, 0, 6.2832); ctx.fill();
    bracts(true);
    // 手前の冠毛
    ctx.strokeStyle = white;
    ctx.globalAlpha = 0.5; ctx.lineWidth = lw * 1.1; ctx.stroke(frontK);
    ctx.globalAlpha = lod === 2 ? 0.62 : 0.7; ctx.lineWidth = lw; ctx.stroke(frontB);
    ctx.globalAlpha = 1;
    return { x: 0, y: 0.16 * S };
  }

  // 種がすべて飛んだあとの花床（はだか）
  function renderBald(ctx, p, S, lod) {
    var lw = Math.max(0.5, S * 0.006);
    var all = [];
    for (var q = 0; q < p.ib.length; q++) all.push([p.ib[q], 0]);
    for (q = 0; q < p.ob.length; q++) all.push([p.ob[q], 1]);
    all.sort(function (a, b) { return Math.sin(a[0].a) - Math.sin(b[0].a); });
    var drawB = function (front) {
      for (q = 0; q < all.length; q++) {
        var b = all[q][0], outer = all[q][1];
        var ca = Math.cos(b.a), sa = Math.sin(b.a);
        if ((sa >= 0) !== front) continue;
        var elv = outer ? (p.white ? -0.6 : -1.25) : -1.2 - 0.15 * b.cj;
        var len = (outer ? 0.20 : 0.34) * b.len;
        var b0x = 0.09 * ca, b0y = -0.16;
        var ce = Math.cos(elv), se = Math.sin(elv);
        var tx = b0x + ce * ca * len, ty = b0y + se * len;
        var mx = b0x + ce * ca * len * 0.5 + ca * 0.05, my = b0y + se * len * 0.5 + 0.04;
        var hw = b.wid * (outer ? 0.28 : 0.18), wx = -sa * hw;
        var c = TP.mix(outer ? BRACT_OUT : BRACT, [150, 146, 92], 0.55);
        if (p.brown) c = TP.mix(c, BROWN, p.brown);
        c = shade(c, front ? 0.45 : 0.2, false);
        ctx.beginPath();
        ctx.moveTo((b0x - wx * 0.6) * S, -b0y * S);
        ctx.quadraticCurveTo((mx - wx) * S, -my * S, tx * S, -ty * S);
        ctx.quadraticCurveTo((mx + wx) * S, -my * S, (b0x + wx * 0.6) * S, -b0y * S);
        ctx.closePath(); ctx.fillStyle = TP.rgb(c); ctx.fill();
        if (lod === 2) { ctx.strokeStyle = 'rgba(40,60,20,0.3)'; ctx.lineWidth = lw; ctx.stroke(); }
      }
    };
    drawB(false);
    // 花床：小さな丸いでっぱり、種のついていた小さなくぼみ
    var R = 0.135 * S;
    var gr = ctx.createRadialGradient(-0.35 * R, -0.45 * R, 0, 0, 0, R * 1.05);
    var c0 = p.brown ? TP.mix([236, 228, 200], [170, 150, 110], p.brown) : [236, 228, 200];
    gr.addColorStop(0, TP.rgb(c0)); gr.addColorStop(1, TP.rgb(TP.mix(c0, [150, 132, 90], 0.6)));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(0, -0.02 * S, R, R * 0.92, 0, 0, 6.2832); ctx.fill();
    if (lod === 2) {
      ctx.fillStyle = 'rgba(140,120,80,0.55)';
      var ga = 2.39996;
      for (var i = 0; i < 40; i++) {
        var rr = Math.sqrt((i + 0.5) / 40) * R * 0.88, a = i * ga;
        var x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.92 - 0.02 * S;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, S * 0.006), 0, 6.2832); ctx.fill();
      }
    }
    drawB(true);
    return { x: 0, y: 0.16 * S };
  }

  // 遠くの株用の共通スプライト
  var generic = null;
  TP.buildGenericSprites = function () {
    var dummyY = new Plant({ X: 0, z: 1, state: 'flower' });
    var dummyW = new Plant({ X: 0, z: 1, white: true, state: 'flower' });
    dummyY.lod = 1; dummyY.makeShape(); dummyY.makeSeeds();
    dummyW.lod = 1; dummyW.makeShape();
    var S = 34;
    function mk(fn) {
      var cv = TP.makeCanvas(S * 2.8, S * 2.8), c = cv.getContext('2d');
      c.translate(S * 1.4, S * 1.4);
      var at = fn(c);
      return { cv: cv, ox: S * 1.4, oy: S * 1.4, ax: at.x, ay: at.y, S: S };
    }
    generic = {
      S: S,
      flowerY: mk(function (c) { return renderFlower(c, dummyY, S, 1, 0, 1, false); }),
      flowerW: mk(function (c) { return renderFlower(c, dummyW, S, 1, 0, 1, false); }),
      bud: mk(function (c) { return renderFlower(c, dummyY, S, 0, 0, 1, false); }),
      spent: mk(function (c) { return renderFlower(c, dummyY, S, 0, 1, 1, true); }),
      brush: mk(function (c) { return renderBall(c, dummyY, S, 0.05, 1); }),
      ball: mk(function (c) { return renderBall(c, dummyY, S, 1, 1); }),
      bald: mk(function (c) { return renderBald(c, dummyY, S, 1); })
    };
    TP.generic = generic;
  };

  // ---- スプライトの更新 ----
  Plant.prototype.headMode = function () {
    switch (this.state) {
      case 'sprout': return 0;
      case 'bud': case 'opening': case 'flower': return 1;
      case 'closing': case 'lying': case 'rising': return 2;
      case 'unfurl': case 'ball': return 3;
      case 'bald': case 'wither': return 4;
    }
    return 0;
  };

  Plant.prototype.sprKeyNow = function () {
    var m = this.headMode();
    if (m === 1) return '1|' + Math.round(this.o * 40) + '|' + Math.round(this.bud * 20);
    if (m === 2) return '2|' + Math.round(this.o * 40) + '|' + Math.round(this.w * 20);
    if (m === 3) {
      // 種が減るたびに毎回描きなおすと重いので、少しずつまとめて
      var step = this.lod === 2 ? Math.max(1, Math.round(this.nSeeds / 60)) : Math.max(2, Math.round(this.nSeeds / 24));
      var q = this.nOn === 0 ? -1 : Math.ceil(this.nOn / step);
      return '3|' + Math.round(this.e * 50) + '|' + q + '|' + Math.round(this.brown * 10);
    }
    if (m === 4) return '4|' + Math.round(this.brown * 12);
    return '0';
  };

  // 返り値: true = 描きなおした
  Plant.prototype.refreshSprite = function (force) {
    if (this.lod === 0) return false;
    var key = this.sprKeyNow();
    if (key === this.sprKey && this.spr) return false;
    if (!force && this.spr && this.sprKey.charAt(0) === key.charAt(0)) return 'defer';
    this.renderSprite(key);
    return true;
  };

  Plant.prototype.renderSprite = function (key) {
    var dpr = V.dpr;
    var Sb = this.Rb * dpr / this.z;
    var size = Math.ceil(Sb * 2.9);
    if (!this.spr || this.spr.cv.width !== size) {
      if (this.spr) { this.spr.cv.width = 0; }
      var cv = TP.makeCanvas(size, size);
      this.spr = { cv: cv, ctx: cv.getContext('2d'), ox: size / 2, oy: size / 2, ax: 0, ay: 0 };
    }
    var c = this.spr.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, size, size);
    c.translate(this.spr.ox, this.spr.oy);
    var m = this.headMode(), at = { x: 0, y: 0 };
    var Sf = this.Rf * dpr / this.z;
    if (m === 1) at = renderFlower(c, this, Sf, this.o, 0, this.bud, false);
    else if (m === 2) at = renderFlower(c, this, Sf, this.o, this.w, 1, true);
    else if (m === 3) at = renderBall(c, this, Sb, this.e, this.lod);
    else if (m === 4) at = renderBald(c, this, Sb, this.lod);
    if ((m === 1 || m === 2) && this.o > 0.25) {
      var oa = TP.smooth((this.o - 0.25) / 0.5);
      var Sf2 = Sf * (m === 1 ? this.bud : 1);
      c.globalCompositeOperation = 'source-atop';
      var rg = c.createRadialGradient(0, -0.04 * Sf2, 0, 0, 0, Sf2 * 1.05);
      if (this.white) {
        rg.addColorStop(0, 'rgba(200,170,60,' + (0.30 * oa).toFixed(3) + ')');
        rg.addColorStop(0.32, 'rgba(210,190,110,' + (0.10 * oa).toFixed(3) + ')');
      } else {
        rg.addColorStop(0, 'rgba(206,104,0,' + (0.34 * oa).toFixed(3) + ')');
        rg.addColorStop(0.32, 'rgba(226,130,0,' + (0.12 * oa).toFixed(3) + ')');
      }
      rg.addColorStop(0.62, 'rgba(255,255,255,0)');
      rg.addColorStop(1, 'rgba(255,252,230,' + (0.12 * oa).toFixed(3) + ')');
      c.fillStyle = rg; c.fillRect(-size / 2, -size / 2, size, size);
      var lg = c.createLinearGradient(Sf2 * 0.9, -Sf2 * 0.8, -Sf2 * 0.9, Sf2 * 0.8);
      lg.addColorStop(0, 'rgba(255,255,235,0.14)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0)');
      lg.addColorStop(1, 'rgba(110,80,10,0.16)');
      c.fillStyle = lg; c.fillRect(-size / 2, -size / 2, size, size);
      c.globalCompositeOperation = 'source-over';
    }
    // 光の向きで陰をつける（右上が明るい）
    if (m === 3) {
      c.globalCompositeOperation = 'source-atop';
      var g = c.createLinearGradient(Sb * 0.8, -Sb * 0.9, -Sb * 0.8, Sb * 0.9);
      g.addColorStop(0, 'rgba(255,248,226,0.10)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(120,138,160,0.30)');
      c.fillStyle = g; c.fillRect(-size / 2, -size / 2, size, size);
      c.globalCompositeOperation = 'source-over';
    }
    this.spr.ax = at.x; this.spr.ay = at.y;
    this.sprKey = key;
  };

  // ---- 葉（ロゼット）：奥の葉と手前の葉を別々に ----

  Plant.prototype.renderLeaves = function () {
    var dpr = V.dpr, z = this.z;
    var g = this.grow;
    var key = Math.round(g * 12) + '|' + Math.round(this.brown * 6);
    if (key === this.leafKey && this.leafSpr) return;
    this.leafKey = key;
    var sc = dpr / z;
    var Lmax = this.Lb * 0.52;
    var w = Math.ceil(Lmax * 2.3 * sc), h = Math.ceil(Lmax * 1.05 * sc + Lmax * 0.9 * sc * 0.42 / z + 6);
    if (!this.leafSpr || this.leafSpr.back.width !== w || this.leafSpr.back.height !== h) {
      if (this.leafSpr) { this.leafSpr.back.width = 0; this.leafSpr.front.width = 0; }
      this.leafSpr = { back: TP.makeCanvas(w, h), front: TP.makeCanvas(w, h), ox: w / 2, oy: Math.ceil(Lmax * 0.95 * sc) };
    }
    var LS = this.leafSpr;
    var cb = LS.back.getContext('2d'), cf = LS.front.getContext('2d');
    cb.setTransform(1, 0, 0, 1, 0, 0); cb.clearRect(0, 0, w, h);
    cf.setTransform(1, 0, 0, 1, 0, 0); cf.clearRect(0, 0, w, h);
    cb.translate(LS.ox, LS.oy); cf.translate(LS.ox, LS.oy);
    var fore = 0.42 / z;
    var lod = this.lod;
    var leaves = this.leaves.slice().sort(function (a, b) { return Math.sin(a.phi) - Math.sin(b.phi); });
    for (var i = 0; i < leaves.length; i++) {
      var lf = leaves[i];
      var ctx = Math.sin(lf.phi) > 0.05 ? cf : cb;
      var len = lf.len * this.Lb * g * (0.6 + 0.4 * g);
      var cph = Math.cos(lf.phi), sph = Math.sin(lf.phi);
      var lift = lf.lift * (0.5 + 0.5 * g);
      // 葉の局所 (u:長さ方向, v:幅方向) → 画面
      var proj = function (u, v, out) {
        var along = u * len;
        var hgt = (Math.sin(lift) * u - lf.droop * u * u * 1.2) * len - cph * v * len * 0.9 * (1 - u * 0.3);
        var hor = Math.cos(lift) * along;
        var X = cph * hor - sph * v * len;
        var Zc = sph * hor + cph * v * len;
        out[0] = X * sc; out[1] = (-hgt + Zc * fore) * sc;
      };
      var P = [0, 0];
      var pts = [];
      // 右側（v>0）を根元→先、左側を先→根元
      var lob = lf.lobes[0];
      pts.push([0.0, 0.018]);
      for (var j = 0; j < lob.length; j++) {
        var lb = lob[j];
        pts.push([lb.u, 0.03 + 0.01 * j]);
        pts.push([lb.u + 0.02 - lb.back, lb.w]);
        if (lod === 2) pts.push([lb.u + 0.06, lb.w * 0.72]);
        pts.push([lb.u + 0.12, 0.045 + 0.012 * j]);
      }
      pts.push([0.80, lf.tipW]);
      pts.push([1.0, 0]);
      lob = lf.lobes[1];
      var left = [];
      for (j = 0; j < lob.length; j++) {
        lb = lob[j];
        left.push([lb.u, -(0.03 + 0.01 * j)]);
        left.push([lb.u + 0.02 - lb.back, -lb.w]);
        if (lod === 2) left.push([lb.u + 0.06, -lb.w * 0.72]);
        left.push([lb.u + 0.12, -(0.045 + 0.012 * j)]);
      }
      left.push([0.80, -lf.tipW * 0.95]);
      for (j = left.length - 1; j >= 0; j--) pts.push(left[j]);
      pts.push([0.0, -0.018]);
      ctx.beginPath();
      for (j = 0; j < pts.length; j++) {
        proj(pts[j][0], pts[j][1], P);
        if (j === 0) ctx.moveTo(P[0], P[1]); else ctx.lineTo(P[0], P[1]);
      }
      ctx.closePath();
      // 色：上向きの面は明るい
      var up = Math.cos(lift) * 0.7 + 0.3;
      var base = TP.mix([62, 118, 34], [88, 140, 44], lf.col);
      if (this.brown) base = TP.mix(base, [110, 100, 50], this.brown * 0.6);
      var c0 = shade(base, up * 0.6 + 0.15 * cph, false);
      proj(0, 0, P); var x0 = P[0], y0 = P[1];
      proj(1, 0, P); var x1 = P[0], y1 = P[1];
      var gr = ctx.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, TP.rgb(TP.mix(c0, [150, 168, 80], 0.45)));
      gr.addColorStop(0.35, TP.rgb(c0));
      gr.addColorStop(1, TP.rgb(TP.mix(c0, [30, 70, 20], 0.25)));
      ctx.fillStyle = gr; ctx.fill();
      if (lod === 2) { ctx.strokeStyle = 'rgba(30,60,15,0.35)'; ctx.lineWidth = Math.max(0.6, sc * 0.6); ctx.stroke(); }
      // 中央の葉脈（つけねは赤むらさき）
      ctx.beginPath();
      proj(0, 0, P); ctx.moveTo(P[0], P[1]);
      proj(0.5, 0, P); var mx = P[0], my = P[1];
      proj(0.95, 0, P); ctx.quadraticCurveTo(mx, my, P[0], P[1]);
      var gv = ctx.createLinearGradient(x0, y0, x1, y1);
      gv.addColorStop(0, lf.red > 0.4 ? 'rgba(170,90,90,0.9)' : 'rgba(200,220,150,0.9)');
      gv.addColorStop(0.4, 'rgba(196,214,150,0.75)');
      gv.addColorStop(1, 'rgba(170,200,120,0.2)');
      ctx.strokeStyle = gv; ctx.lineWidth = Math.max(0.8, sc * 2.2 * (len / 140)); ctx.stroke();
      if (lod === 2) {
        ctx.beginPath();
        lob = lf.lobes[0];
        for (j = 0; j < lob.length; j++) {
          proj(lob[j].u + 0.07, 0, P); ctx.moveTo(P[0], P[1]);
          proj(lob[j].u + 0.02 - lob[j].back * 0.6, lob[j].w * 0.8, P); ctx.lineTo(P[0], P[1]);
          proj(lf.lobes[1][j].u + 0.07, 0, P); ctx.moveTo(P[0], P[1]);
          proj(lf.lobes[1][j].u + 0.02 - lf.lobes[1][j].back * 0.6, -lf.lobes[1][j].w * 0.8, P); ctx.lineTo(P[0], P[1]);
        }
        ctx.strokeStyle = 'rgba(190,215,140,0.35)'; ctx.lineWidth = Math.max(0.5, sc * 0.7); ctx.stroke();
      }
    }
  };

  // ---- 描画 ----
  Plant.prototype.drawBack = function (ctx) {
    if (this.lod >= 1 && this.grow > 0.02) {
      this.renderLeaves();
      var LS = this.leafSpr, d = V.dpr;
      ctx.globalAlpha = this.alpha;
      ctx.drawImage(LS.back, this.baseX - LS.ox / d, this.baseY - LS.oy / d, LS.back.width / d, LS.back.height / d);
      ctx.globalAlpha = 1;
    }
  };

  Plant.prototype.drawStalk = function (ctx) {
    if (this.state === 'sprout' || this.L < 2) return;
    var pts = this.pts, N = 12, z = this.z;
    var wB = this.Lb * 0.021 / z, wT = this.Lb * 0.015 / z;
    var col = TP.mix([150, 184, 92], [138, 112, 64], this.brown);
    ctx.globalAlpha = this.alpha;
    if (this.lod === 0 || wB < 2.2) {
      ctx.strokeStyle = TP.rgb(col);
      ctx.lineWidth = Math.max(0.8, (wB + wT) * 0.5);
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      for (var i = 1; i <= N; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    // 帯として塗る
    var L = [], R = [];
    for (i = 0; i <= N; i++) {
      var i0 = Math.max(0, i - 1), i1 = Math.min(N, i + 1);
      var dx = pts[i1 * 2] - pts[i0 * 2], dy = pts[i1 * 2 + 1] - pts[i0 * 2 + 1];
      var dl = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / dl, ny = dx / dl;
      var w = lerp(wB, wT, i / N) * 0.5;
      L.push(pts[i * 2] - nx * w, pts[i * 2 + 1] - ny * w);
      R.push(pts[i * 2] + nx * w, pts[i * 2 + 1] + ny * w);
    }
    ctx.beginPath();
    ctx.moveTo(L[0], L[1]);
    for (i = 1; i <= N; i++) ctx.lineTo(L[i * 2], L[i * 2 + 1]);
    for (i = N; i >= 0; i--) ctx.lineTo(R[i * 2], R[i * 2 + 1]);
    ctx.closePath();
    var g = ctx.createLinearGradient(pts[0], pts[1], pts[N * 2], pts[N * 2 + 1]);
    g.addColorStop(0, TP.rgb(TP.mix([156, 98, 84], col, 0.25)));
    g.addColorStop(0.28, TP.rgb(TP.mix([170, 150, 96], col, 0.6)));
    g.addColorStop(0.55, TP.rgb(col));
    g.addColorStop(1, TP.rgb(TP.mix(col, [190, 210, 140], 0.3)));
    ctx.fillStyle = g; ctx.fill();
    // 陰（左）とつや（右）
    ctx.lineWidth = Math.max(0.6, wB * 0.22);
    ctx.strokeStyle = 'rgba(40,70,20,0.35)';
    ctx.beginPath(); ctx.moveTo(L[0], L[1]);
    for (i = 1; i <= N; i++) ctx.lineTo(L[i * 2], L[i * 2 + 1]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,255,210,0.55)';
    ctx.lineWidth = Math.max(0.5, wB * 0.16);
    ctx.beginPath();
    for (i = 0; i <= N; i++) {
      var x = lerp(pts[i * 2], R[i * 2], 0.45), y = lerp(pts[i * 2 + 1], R[i * 2 + 1], 0.45);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  Plant.prototype.drawFront = function (ctx) {
    if (this.lod >= 1 && this.grow > 0.02 && this.leafSpr) {
      var LS = this.leafSpr, d = V.dpr;
      ctx.globalAlpha = this.alpha;
      ctx.drawImage(LS.front, this.baseX - LS.ox / d, this.baseY - LS.oy / d, LS.front.width / d, LS.front.height / d);
      ctx.globalAlpha = 1;
    }
  };

  // 頭の画面位置（当たり判定・種の放出に使う）
  Plant.prototype.computeHead = function () {
    var h = this.head, m = this.headMode();
    h.ok = m > 0;
    if (!h.ok) { h.x = this.baseX; h.y = this.baseY; h.r = 0; return; }
    var a = this.tipAng, ca = Math.cos(a), sa = Math.sin(a);
    var R, off;
    if (m === 3 || m === 4) { R = this.Rb / this.z; off = 0.16 * R; }
    else { R = this.Rf / this.z * this.bud; off = 0.30 * R * (m === 1 ? lerp(0.6, 1, this.o) : 0.9); }
    h.x = this.tipX + sa * off; h.y = this.tipY - ca * off;
    h.ang = a;
    h.r = m === 3 ? R * (0.5 + 0.5 * this.e) * (this.nOn > 0 ? 1 : 0.3) : (m === 4 ? R * 0.2 : R * (m === 1 ? lerp(0.35, 1, this.o) : 0.35));
  };

  Plant.prototype.drawHead = function (ctx, glowSpr) {
    var m = this.headMode();
    if (m === 0) return;
    var d = V.dpr;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.tipX, this.tipY);
    ctx.rotate(this.tipAng);
    var sc;
    if (this.lod === 0) {
      var G = TP.generic, spr, sz;
      if (m === 1) { spr = this.o > 0.5 ? (this.white ? G.flowerW : G.flowerY) : G.bud; sz = this.Rf * this.bud; }
      else if (m === 2) { spr = this.o > 0.5 ? (this.white ? G.flowerW : G.flowerY) : G.spent; sz = this.Rf; }
      else if (m === 3) { spr = this.e < 0.5 ? G.brush : G.ball; sz = this.Rb; }
      else { spr = G.bald; sz = this.Rb; }
      sc = (sz / this.z) / G.S;
      if (m === 3 && this.e >= 0.5) {
        var f = this.nOn / this.nSeeds;
        ctx.save(); ctx.scale(sc, sc);
        ctx.drawImage(G.bald.cv, -G.bald.ox - G.bald.ax, -G.bald.oy - G.bald.ay);
        ctx.globalAlpha = this.alpha * Math.min(1, f * 1.3);
        var bs = 0.6 + 0.4 * f;
        ctx.translate(-spr.ax, -spr.ay);
        ctx.scale(bs, bs);
        ctx.drawImage(spr.cv, -spr.ox, -spr.oy);
        ctx.restore();
      } else {
        ctx.scale(sc, sc);
        ctx.drawImage(spr.cv, -spr.ox - spr.ax, -spr.oy - spr.ay);
      }
    } else if (this.spr) {
      var S = this.spr;
      if (m === 3 && this.e > 0.3 && glowSpr) {
        // ふわっとした光のにじみ
        var fr = this.nOn / this.nSeeds;
        var R = this.Rb / this.z * (0.4 + 0.6 * this.e) * (0.6 + 0.4 * fr);
        ctx.globalAlpha = this.alpha * 0.3 * Math.min(1, (this.e - 0.3) / 0.4) * fr;
        ctx.drawImage(glowSpr, -S.ax / d - R * 1.45, -S.ay / d - R * 1.45, R * 2.9, R * 2.9);
        ctx.globalAlpha = this.alpha;
      }
      ctx.drawImage(S.cv, (-S.ox - S.ax) / d, (-S.oy - S.ay) / d, S.cv.width / d, S.cv.height / d);
    }
    ctx.restore();
  };

  // 種の現在の画面位置（放出のとき）
  Plant.prototype.seedScreenPos = function (s, out) {
    var R = this.Rb / this.z;
    var a = this.tipAng, ca = Math.cos(a), sa = Math.sin(a);
    var off = 0.16 * R;
    var cx = this.tipX + sa * off, cy = this.tipY - ca * off;
    var rn = 0.86 * s.lj * R;
    var lx = s.x * rn, ly = -s.y * rn;
    out[0] = cx + lx * ca - ly * sa;
    out[1] = cy + lx * sa + ly * ca;
    out[2] = s.z;
    return out;
  };
})();
