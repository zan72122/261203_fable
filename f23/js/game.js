/* 鍾乳洞 — 進行：暗闇の小さな明かり → 早送りで育つ → 明かりが広がる → 鍾乳石と石筍が出会って柱に */
(function (g) {
  'use strict';
  var CV = g.CV, U = CV.U, V = CV.view, C = CV.cave, Lg = CV.light, Wt = CV.water, A = CV.audio, Form = CV.Form;
  var sstep = U.sstep, clamp = U.clamp;

  var SMAX = 40;          /* 早送りのいちばん速い倍率 */
  var REVEAL_AT = 44;     /* ここまでに必ず明かりが広がる（秒） */

  /* しずくの落ちる場所（育つ鍾乳石と石筍の組） */
  var SITES = [
    { id: 'A', X: -1.9, Z: 4.3, rw: 0.36, k: 1 / 30, note: 8, stalR: 0.105, migR: 0.17, drip: 2.3, tone: 0.55, seed: 11 },
    { id: 'B', X: 2.15, Z: 5.2, rw: 0.34, k: 1 / 40, note: 6, stalR: 0.095, migR: 0.15, drip: 3.0, tone: 0.8, seed: 23 },
    { id: 'C', X: 0.55, Z: 13.1, rw: 0.3, k: 1 / 46, note: 5, stalR: 0.12, migR: 0.16, drip: 2.7, tone: 0.35, seed: 37 },
    { id: 'D', X: -0.35, Z: 8.2, rw: 0.2, k: 1 / 70, note: 2, stalR: 0.085, drip: 1.9, tone: 0.6, seed: 41, pool: true }
  ];
  /* 照明の灯る順（手前左 → 手前右 → 奥の中央 → 奥の左右 → 天井をほんのり） */
  var LIGHT_ORDER = [0, 1, 4, 2, 3, 5];

  var G = CV.game = {
    SMAX: SMAX, REVEAL_AT: REVEAL_AT,
    t: 0, speed: 1, hold: false, autoHold: false, idle: 0, touched: false, autoClock: 0,
    phase: 'dark', revealT: -1, meets: 0, finaleT: -1,
    sites: SITES, dyn: [], drippers: [], sparks: [], motes: [],
    touchX: 0, touchY: 0, holdVis: 0,
    lanternT: { x: -0.95, y: -0.55, z: 2.9 },
    hint: { a: 0, x: 0, y: 0, r: 30 },
    lit: [false, false, false, false, false, false],
    fade: 0
  };

  /* ---------- 組を作る ---------- */
  G.initSites = function () {
    this.dyn = [];
    for (var i = 0; i < SITES.length; i++) {
      var s = SITES[i];
      if (s.p === undefined) { s.p = 0; s.met = false; s.dripT = Math.random() * 1.5; s.intv = s.drip; s.lastVis = -1; s.frac = 0; }
      s.Yc = C.ceilY(s.X, s.Z) + 0.03;
      s.Yf = s.pool ? C.Yw : C.floorY(s.X, s.Z) - 0.03;
      s.gap = s.Yc - s.Yf;
      s.tite = new Form({ kind: 0, X: s.X, Z: s.Z, Ya: s.Yc, L: 0.1, R: 0.015, Lmax: s.gap * (s.pool ? 0.4 : 0.62), Rmax: s.stalR * 1.4 + 0.03, seed: s.seed, gam: 1.7, tone: s.tone, tipR: 0.0055, dynamic: true });
      this.dyn.push(s.tite);
      if (!s.pool) {
        s.mite = new Form({ kind: 1, X: s.X, Z: s.Z, Ya: s.Yf, L: 0.05, R: 0.05, Lmax: s.gap * 0.5, Rmax: s.migR * 1.4 + 0.03, seed: s.seed + 5, tone: s.tone, dynamic: true });
        this.dyn.push(s.mite);
      }
      this.setGeom(s);
    }
    this.dyn.sort(function (a, b) { return b.Z - a.Z; });
    for (i = 0; i < this.dyn.length; i++) { var f = this.dyn[i]; f.rL = -1; f.needs = true; }
  };
  G.setGeom = function (s) {
    var pc = Math.min(1, s.p), ex = Math.max(0, s.p - 1);
    var t = s.tite;
    if (s.pool) {
      t.L = s.gap * (0.05 + 0.3 * pc);
      t.R = 0.014 + s.stalR * Math.pow(pc, 0.85);
      return;
    }
    t.L = s.gap * (0.06 + 0.49 * pc);
    t.R = 0.014 + s.stalR * Math.pow(pc, 0.85) + 0.03 * ex;
    var m = s.mite;
    m.L = s.gap * (0.035 + 0.415 * pc);
    m.R = 0.05 + s.migR * Math.pow(pc, 0.7) + 0.035 * ex;
    if (s.p >= 1) {
      var j = sstep(1, 1.32, s.p);
      t.join = m.join = j;
      t.joinY = m.joinY = s.Yc - t.L;
      t.joinR = m.joinR = m.R * 0.78;
    } else { t.join = m.join = 0; }
  };

  /* 景色の中の静かな鍾乳石から、ときどきしずくを落とすもの */
  G.pickDrippers = function () {
    var st = CV.forms.statics, list = [], water = [], dryL = [];
    for (var i = 0; i < st.length; i++) {
      var f = st[i];
      if (f.kind !== 0 || f.L < 0.12) continue;
      var sx = V.sx(f.X, f.Z), sy = V.sy(f.tipY(), f.Z);
      if (sx < 20 || sx > V.W - 20 || sy < 10 || sy > V.H * 0.6) continue;
      if (C.poolSD(f.X, f.Z) < -0.15) water.push(f); else dryL.push(f);
    }
    var rnd = U.rng(5);
    function take(arr, n) { for (var k = 0; k < n && arr.length; k++) { var idx = (rnd() * arr.length) | 0; list.push(arr.splice(idx, 1)[0]); } }
    take(water, 4); take(dryL, 3);
    this.drippers = list.map(function (f, i) {
      var w = C.poolSD(f.X, f.Z) < -0.15;
      return { f: f, water: w, ty: w ? C.Yw : C.floorY(f.X, f.Z), intv: 3 + rnd() * 6, dt: rnd() * 4, note: w ? [0, 1, 2, 3][i % 4] : [5, 7, 9][i % 3], frac: 0 };
    });
  };

  G.init = function () {
    this.initSites();
    this.pickDrippers();
    Wt.onLand = onLand;
    var la = Lg.lantern;
    la.x = this.lanternT.x; la.y = this.lanternT.y; la.z = this.lanternT.z;
    for (var i = 0; i < 36; i++) this.motes.push({ x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.2, z: (Math.random() - 0.5) * 1.6, vx: 0, vy: 0, vz: 0, ph: Math.random() * 6 });
  };

  function onLand(d) {
    if (!A.ok) return;
    var sx = V.sx(d.x, d.z), dist = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
    var vol = 0.95 / (1 + Math.pow(dist / 5.5, 1.4));
    var wet = 0.42 + 0.45 * Math.min(1, dist / 13);
    var note = d.src && d.src.note !== undefined ? d.src.note : 6;
    var f = A.note(note) * (d.kind === 'water' ? 0.62 : 1) * (1 + (Math.random() - 0.5) * 0.015);
    A.drip({ kind: d.kind, pan: (sx / V.W) * 2 - 1, vol: vol, wet: wet, f: f });
  }

  /* ---------- 指 ---------- */
  G.press = function (sx, sy) {
    this.hold = true; this.touched = true; this.idle = 0;
    this.touchX = sx; this.touchY = sy;
    this.aimLantern(sx, sy);
    /* 近くの組から、すぐにしずくを一つ */
    var best = null, bd = 1e9;
    for (var i = 0; i < SITES.length; i++) {
      var s = SITES[i]; if (s.met) continue;
      var tx = V.sx(s.X, s.Z), ty = V.sy(s.tite.tipY(), s.Z), d = (tx - sx) * (tx - sx) + (ty - sy) * (ty - sy);
      if (d < bd) { bd = d; best = s; }
    }
    if (best && best.frac > 0.25) { best.dripT = best.intv; }
  };
  G.move = function (sx, sy) {
    if (!this.hold) return;
    this.touchX = sx; this.touchY = sy; this.idle = 0;
    this.aimLantern(sx, sy);
  };
  G.release = function () { this.hold = false; };
  G.aimLantern = function (sx, sy) {
    var h = C.pick(sx, sy);
    var d = C.rayDir(sx, sy, [0, 0, 0]);
    var t = h ? h.t : 8;
    t = clamp(t - 0.7, 1.5, 8.8);
    var x = d[0] * t, y = d[1] * t, z = d[2] * t;
    var fl = Math.max(C.floorY(x, z), C.Yw), cl = C.ceilY(x, z);
    y = clamp(y, fl + 0.32, Math.max(fl + 0.32, cl - 0.3));
    x = clamp(x, -3.2, 3.2);
    this.lanternT.x = x; this.lanternT.y = y; this.lanternT.z = z;
  };

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    this.t += dt;
    var t = this.t;
    this.fade = Math.min(1, t / 2.2);
    if (!this.hold) this.idle += dt;
    var allMet = this.meets >= 3;
    /* 自動の早送り（さわらなくても進む） */
    var auto = 1;
    var autoOn = !allMet && t > 7 && this.idle > (this.touched ? 6 : 4);
    if (autoOn) {
      this.autoClock += dt;
      var cyc = this.autoClock % 9;
      auto = cyc < 6 ? SMAX * 0.65 : 1;
    }
    var holding = this.hold || this.autoHold;
    var target = holding ? SMAX : auto;
    var rate = target > this.speed ? 1.3 : 2.6;
    this.speed = target + (this.speed - target) * Math.exp(-rate * dt);
    var ff = clamp((this.speed - 1) / (SMAX - 1), 0, 1);
    this.ff = ff;
    this.holdVis = U.approach(this.holdVis, this.hold ? 1 : 0, 6, dt);

    /* 育つ */
    for (var i = 0; i < SITES.length; i++) {
      var s = SITES[i];
      var before = s.p;
      var lim = s.pool ? 1 : 1.4;
      if (s.p < lim) {
        s.p = Math.min(lim, s.p + dt * (this.speed / SMAX) * s.k);
        this.setGeom(s);
      }
      if (!s.pool && before < 1 && s.p >= 1) this.meet(s);
      this.dripSite(s, dt);
    }
    for (i = 0; i < this.drippers.length; i++) this.dripStatic(this.drippers[i], dt);

    /* 転機：明かりが広がる */
    if (this.phase === 'dark' && (t >= REVEAL_AT || (t >= 20 && SITES[0].p >= 0.45))) {
      this.phase = 'reveal'; this.revealT = t;
      A.play('reveal');
    }
    var la = Lg.lantern;
    if (this.revealT >= 0) {
      var tr = t - this.revealT, e = U.easeInOut(tr / 5.5);
      la.r0 = U.lerp(1.0, 4, e); la.r1 = U.lerp(3.6, 24, e);
      la.I = U.lerp(0.5, 0.62, e);
      for (var k = 0; k < LIGHT_ORDER.length; k++) {
        var li = LIGHT_ORDER[k], st0 = 0.9 + k * 0.75;
        Lg.w[li] = U.smooth((tr - st0) / 1.9);
        if (!this.lit[li] && Lg.w[li] > 0.04) {
          this.lit[li] = true;
          var F = Lg.FIXED[li];
          A.play('lighton', clamp(V.sx(F.x, F.z) / V.W * 2 - 1, -1, 1));
        }
      }
      Lg.amb = 0.004 * U.smooth(tr / 6);
      if (this.phase === 'reveal' && tr > 8) this.phase = 'open';
    }
    if (allMet && this.finaleT < 0) { this.finaleT = t + 3.5; }
    if (this.finaleT > 0 && t >= this.finaleT && !this.finaleDone) { this.finaleDone = true; A.play('finale'); }

    /* ランタン：指の方へゆっくり */
    var lt = this.lanternT;
    var ra = 1 - Math.exp(-2.6 * dt);
    la.x += (lt.x - la.x) * ra; la.y += (lt.y + 0.012 * Math.sin(t * 1.7) - la.y) * ra; la.z += (lt.z - la.z) * ra;
    la.flick = 1 + 0.06 * (U.n1(t * 7, 1) - 0.5) + 0.04 * (U.n1(t * 19, 2) - 0.5) + 0.05 * ff * Math.sin(t * 40);

    /* 合図の輪 */
    this.updateHint(dt);
    /* 柱ができた所のきらめき・空気のちり */
    for (i = this.sparks.length - 1; i >= 0; i--) {
      var sp = this.sparks[i]; sp.life -= dt; sp.y += sp.vy * dt; sp.x += sp.vx * dt;
      if (sp.life <= 0) this.sparks.splice(i, 1);
    }
    for (i = 0; i < this.motes.length; i++) {
      var m = this.motes[i];
      m.vx += (Math.random() - 0.5) * 0.02 * dt * 60 * 0.05; m.vy += (Math.random() - 0.5) * 0.02 * dt * 3; m.vz += (Math.random() - 0.5) * 0.02 * dt * 3;
      m.vx *= 0.99; m.vy *= 0.99; m.vz *= 0.99;
      m.x += m.vx * dt; m.y += (m.vy - 0.008) * dt; m.z += m.vz * dt;
      if (m.x * m.x + m.y * m.y + m.z * m.z > 1.2) { m.x = (Math.random() - 0.5) * 1.4; m.y = 0.5; m.z = (Math.random() - 0.5) * 1.4; }
    }
    Wt.update(dt, this.speed);
    A.update(dt, { ff: ff, open: this.revealT >= 0 ? 1 : 0 });
  };

  G.dripSite = function (s, dt) {
    if (s.met) { s.frac = 0; return; }
    s.dripT += dt * this.speed;
    var n = 0;
    while (s.dripT >= s.intv) { s.dripT -= s.intv; n++; s.intv = s.drip * (0.8 + Math.random() * 0.4); if (n > 50) { s.dripT = 0; break; } }
    s.frac = clamp(s.dripT / s.intv, 0, 1);
    if (n > 0 && this.t - s.lastVis > 0.085) {
      s.lastVis = this.t;
      var tipY = s.tite.tipY();
      var ty = s.pool ? C.Yw : s.mite.tipY();
      var fs = 1 + 0.12 * Math.min(this.speed, 12);
      Wt.release(s.X, tipY - 0.01, s.Z, ty, s.pool ? 'water' : 'stone', s, fs);
    }
  };
  G.dripStatic = function (d, dt) {
    d.dt += dt * (1 + (this.speed - 1) * 0.18);
    if (d.dt >= d.intv) {
      d.dt = 0; d.intv = 3.5 + Math.random() * 7;
      var f = d.f;
      Wt.release(f.X, f.tipY() - 0.01, f.Z, d.ty, d.water ? 'water' : 'stone', d, 1 + 0.05 * Math.min(this.speed, 10));
    }
    d.frac = clamp(d.dt / d.intv, 0, 1);
  };

  G.meet = function (s) {
    s.met = true; this.meets++;
    var y = s.Yc - s.tite.L;
    A.play('meet', clamp(V.sx(s.X, s.Z) / V.W * 2 - 1, -1, 1));
    var sx = V.sx(s.X, s.Z), sy = V.sy(y, s.Z), k = V.f / s.Z;
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2, r = Math.random() * 0.12 * k;
      this.sparks.push({ x: sx + Math.cos(a) * r, y: sy + Math.sin(a) * r * 1.5, vx: Math.cos(a) * 6, vy: -4 - Math.random() * 10, life: 1.2 + Math.random() * 1.4, L: 2.6, r: 1 + Math.random() * 2.2 });
    }
    this.meetFlash = { x: sx, y: sy, t: this.t, r: 0.22 * k };
  };

  /* 合図：はじめはランタンに、育てる時は次に出会いそうな所に、やわらかな輪 */
  G.updateHint = function (dt) {
    var h = this.hint, want = 0, x = h.x, y = h.y, r = h.r;
    if (!this.touched && this.t > 3.5) {
      var la = Lg.lantern;
      want = 1; x = V.sx(la.x, la.z); y = V.sy(la.y, la.z); r = 44;
    } else if (this.touched && this.idle > 6 && this.meets < 3) {
      var best = null;
      for (var i = 0; i < SITES.length; i++) { var s = SITES[i]; if (s.pool || s.met) continue; if (!best || s.p > best.p) best = s; }
      if (best) {
        want = 1;
        var ym = (best.tite.tipY() + best.mite.tipY()) * 0.5;
        x = V.sx(best.X, best.Z); y = V.sy(ym, best.Z); r = Math.max(36, 0.35 * V.f / best.Z);
      }
    }
    if (this.hold) want = 0;
    h.a = U.approach(h.a, want, want ? 1.5 : 5, dt);
    if (want) { h.x = x; h.y = y; h.r = r; }
  };

  /* ---------- 育つ石の絵を作り直す（1フレームに少しずつ） ---------- */
  G.refreshForms = function (maxN) {
    var cand = [];
    for (var i = 0; i < this.dyn.length; i++) {
      var f = this.dyn[i], k = V.f / f.Z;
      var m = f.needs ? 99 : Math.max(Math.abs(f.L - f.rL) * k / 0.6, Math.abs(f.R - f.rR) * k / 0.35, Math.abs(f.join - f.rJ) / 0.02);
      if (m >= 1) cand.push({ f: f, m: m });
    }
    if (!cand.length) return 0;
    cand.sort(function (a, b) { return b.m - a.m; });
    var sp = Math.min(V.dpr, 1.5), n = Math.min(maxN, cand.length);
    for (var c = 0; c < n; c++) {
      var fo = cand[c].f;
      var old = fo.cellBox;
      fo.render(sp);
      fo.rL = fo.L; fo.rR = fo.R; fo.rJ = fo.join; fo.needs = false;
      var b = fo.box, cs = C.G.cs;
      var nb = [Math.floor(b.x0 / cs) - 1, Math.floor(b.y0 / cs) - 1, Math.ceil(b.x1 / cs) + 1, Math.ceil(b.y1 / cs) + 1];
      if (old) { nb[0] = Math.min(nb[0], old[0]); nb[1] = Math.min(nb[1], old[1]); nb[2] = Math.max(nb[2], old[2]); nb[3] = Math.max(nb[3], old[3]); }
      C.restoreRect(nb[0], nb[1], nb[2], nb[3]);
      for (var q = 0; q < this.dyn.length; q++) {
        var o = this.dyn[q], ob = o.cellBox;
        if (o === fo || (ob && ob[0] <= nb[2] && ob[2] >= nb[0] && ob[1] <= nb[3] && ob[3] >= nb[1])) o.raster();
      }
      Lg.updateRect(nb[0], nb[1], nb[2], nb[3]);
      fo.makeGlints(U.rng((fo.seed * 31 + ((fo.L * 1000) | 0)) >>> 0));
      for (var gi = 0; gi < fo.glints.length; gi++) Lg.prepGlint(fo.glints[gi]);
    }
    return n;
  };
  G.dynGlints = function () {
    var out = [];
    for (var i = 0; i < this.dyn.length; i++) { var gl = this.dyn[i].glints; for (var k = 0; k < gl.length; k++) out.push(gl[k]); }
    return out;
  };
})(window);
