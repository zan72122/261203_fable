/* ビル建設 — ジブ（起伏）式タワークレーン：格子のマスト・旋回体・運転室・Aフレーム・ジブ・ロープ・フック
   ビルの中に立ち、ビルと一緒に上へのぼる（フロアクライミング） */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, light = BL.light, sky = BL.sky, D = U.DEG;

  const MW = 2.4, LJ = 32, FOOT_F = 1.2, FOOT_U = 1.7, RING = 1.2;
  const PHI_MIN = 12 * D, PHI_MAX = 86 * D;
  const COL = {
    white: [236, 234, 226], red: [204, 44, 38], grey: [150, 150, 146], deck: [92, 100, 112],
    yellow: [232, 182, 40], glass: [44, 58, 72], dark: [40, 40, 44], blue: [52, 96, 160]
  };
  const found = BL.mat([162, 160, 154]);
  const frameM = BL.mat(COL.yellow);

  function Crane() { this.reset(); }
  BL.Crane = Crane;
  Crane.LJ = LJ;
  Crane.prototype.reset = function () {
    this.mx = 0; this.mz = 0;
    this.mastBase = 0; this.mastLen = 30;
    this.th = 212 * D; this.R = 20; this.hy = 14;     /* フックの位置（方位・半径・高さ） */
    this.seg = null; this.queue = [];
    this.phi = 0; this.rope = 0;
    this.sx = 0; this.sz = 0; this.vx = 0; this.vz = 0; /* 揺れ */
    this.tipPrev = null; this.tipV = [0, 0];
    this.motor = 0;     /* 動いている度合い（音用） */
    this.climb = null;  /* クライミング中 */
    this.hookX = 0; this.hookY = 0; this.hookZ = 0;
    this.tip = [0, 0, 0];
    this.solve();
  };
  Crane.prototype.copyFrom = function (o) {
    for (const k of ['mastBase', 'mastLen', 'th', 'R', 'hy', 'phi', 'rope', 'sx', 'sz']) this[k] = o[k];
    this.solve();
  };
  Crane.prototype.topY = function () { return this.mastBase + this.mastLen + RING; };
  /* 方位・半径・高さ → ジブの角度とロープの長さ */
  Crane.prototype.solve = function () {
    const c = Math.max(-1, Math.min(1, (this.R - FOOT_F) / LJ));
    this.phi = U.clamp(Math.acos(c), PHI_MIN, PHI_MAX);
    const dx = Math.sin(this.th), dz = Math.cos(this.th);
    const ty = this.topY();
    const r = FOOT_F + LJ * Math.cos(this.phi);
    this.tip[0] = this.mx + dx * (r + 0.35); this.tip[1] = ty + FOOT_U + LJ * Math.sin(this.phi); this.tip[2] = this.mz + dz * (r + 0.35);
    this.rope = Math.max(1.5, this.tip[1] - this.hy);
    this.hookX = this.tip[0] + this.sx; this.hookY = this.tip[1] - this.rope; this.hookZ = this.tip[2] + this.sz;
  };
  /* 目標（世界座標）→ 方位・半径 */
  Crane.prototype.polar = function (x, z) {
    return [Math.atan2(x - this.mx, z - this.mz), Math.hypot(x - this.mx, z - this.mz)];
  };
  /* 動きの予定：[方位, 半径, 高さ, 秒, ease] を順に */
  Crane.prototype.go = function (th, R, hy, dur, done) {
    this.queue.push({ th, R, hy, dur: Math.max(0.05, dur), done });
  };
  Crane.prototype.goXYZ = function (x, y, z, dur, done) {
    const p = this.polar(x, z);
    this.go(p[0], p[1], y, dur, done);
  };
  Crane.prototype.busy = function () { return !!this.seg || this.queue.length > 0; };
  Crane.prototype.clear = function () { this.queue.length = 0; this.seg = null; };
  Crane.prototype.update = function (dt) {
    /* クライミング */
    if (this.climb) {
      const c = this.climb;
      c.t += dt;
      const u = U.easeInOut(c.t / c.dur);
      this.mastBase = c.from + (c.to - c.from) * u;
      this.hy = c.hy0 + (c.to - c.from) * u;
      if (c.t >= c.dur) { this.mastBase = c.to; this.climb = null; if (c.done) c.done(); }
    }
    if (!this.seg && this.queue.length) {
      const q = this.queue.shift();
      this.seg = { t: 0, dur: q.dur, th0: this.th, R0: this.R, y0: this.hy, th1: this.th + U.wrapAngle(q.th - this.th), R1: q.R, y1: q.hy, done: q.done };
    }
    let mv = 0;
    if (this.seg) {
      const s = this.seg;
      s.t += dt;
      const u = U.easeInOut(s.t / s.dur);
      this.th = s.th0 + (s.th1 - s.th0) * u;
      this.R = s.R0 + (s.R1 - s.R0) * u;
      this.hy = s.y0 + (s.y1 - s.y0) * u;
      mv = Math.min(1, (Math.abs(s.th1 - s.th0) * 6 + Math.abs(s.R1 - s.R0) * 0.15 + Math.abs(s.y1 - s.y0) * 0.1) / s.dur * 0.6);
      if (s.t >= s.dur) { this.seg = null; if (s.done) s.done(); }
    }
    this.motor = U.approach(this.motor, mv, 6, dt);
    this.solve();
    /* 揺れ：先端の加速度で振られる振り子 */
    const tx = this.tip[0], tz = this.tip[2];
    if (this.tipPrev && dt > 0) {
      const vx = (tx - this.tipPrev[0]) / dt, vz = (tz - this.tipPrev[1]) / dt;
      const ax = (vx - this.tipV[0]) / dt, az = (vz - this.tipV[1]) / dt;
      this.tipV[0] = vx; this.tipV[1] = vz;
      const w2 = 9.8 / Math.max(2, this.rope), damp = this.damp || 0.9;
      const lim = 40;
      this.vx += (-w2 * this.sx - damp * this.vx - U.clamp(ax, -lim, lim) * 0.35) * dt;
      this.vz += (-w2 * this.sz - damp * this.vz - U.clamp(az, -lim, lim) * 0.35) * dt;
      this.sx += this.vx * dt; this.sz += this.vz * dt;
      const m = Math.hypot(this.sx, this.sz), mx = 1.4;
      if (m > mx) { this.sx *= mx / m; this.sz *= mx / m; }
    }
    this.tipPrev = [tx, tz];
    if (this.calm) { this.sx = U.approach(this.sx, 0, this.calm, dt); this.sz = U.approach(this.sz, 0, this.calm, dt); this.vx *= Math.exp(-this.calm * dt); this.vz *= Math.exp(-this.calm * dt); }
    this.hookX = this.tip[0] + this.sx; this.hookY = this.tip[1] - this.rope; this.hookZ = this.tip[2] + this.sz;
  };
  Crane.prototype.startClimb = function (to, dur, done) {
    this.climb = { t: 0, dur, from: this.mastBase, to, hy0: this.hy, done };
  };

  /* ---------- 描画 ---------- */
  function lw(x, y, z, w) { return Math.max(0.6, w * cam.k(cam.depth(x, y, z))); }
  const tmpc = [0, 0, 0];
  function colFacing(base, nx, nz) {
    /* カメラに向いた側の面の色 */
    const vx = cam.x, vz = cam.z;
    let s = nx * vx + nz * vz; s = s >= 0 ? 1 : -1;
    return U.css(light.shade(base, nx * s * 0.8, 0.45, nz * s * 0.8, tmpc));
  }

  /* マスト（y0〜y1 の範囲だけ） */
  Crane.prototype.drawMast = function (ctx, y0, y1) {
    const b = this.mastBase, t = b + this.mastLen;
    y0 = Math.max(y0, b); y1 = Math.min(y1, t);
    if (y1 <= y0) return;
    const h = MW / 2, x = this.mx, z = this.mz;
    const C = [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]];
    const mid = (y0 + y1) / 2;
    ctx.lineCap = 'butt';
    /* 弦材 */
    ctx.strokeStyle = colFacing(COL.white, 1, -1);
    ctx.lineWidth = lw(x, mid, z, 0.22);
    ctx.beginPath();
    for (const c of C) BL.line(ctx, c[0], y0, c[1], c[0], y1, c[1]);
    ctx.stroke();
    /* 斜材（4m の節ごとにジグザグ） */
    ctx.lineWidth = lw(x, mid, z, 0.12);
    ctx.beginPath();
    const st = 2;
    const k0 = Math.floor((y0 - b) / st), k1 = Math.ceil((y1 - b) / st);
    for (let k = k0; k < k1; k++) {
      const ya = b + k * st, yb = ya + st;
      for (let f = 0; f < 4; f++) {
        const p = C[f], q = C[(f + 1) % 4];
        const flip = (k + f) & 1;
        const sa = flip ? p : q, sb = flip ? q : p;
        /* 範囲で切る */
        const ca = Math.max(ya, y0), cb = Math.min(yb, y1);
        if (cb <= ca) continue;
        const u0 = (ca - ya) / st, u1 = (cb - ya) / st;
        BL.line(ctx, sa[0] + (sb[0] - sa[0]) * u0, ca, sa[1] + (sb[1] - sa[1]) * u0, sa[0] + (sb[0] - sa[0]) * u1, cb, sa[1] + (sb[1] - sa[1]) * u1);
        if (ya >= y0 && ya <= y1 && (k & 1) === 0) BL.line(ctx, p[0], ya, p[1], q[0], ya, q[1]);
      }
    }
    ctx.stroke();
  };
  /* ビルの階ごとに入れるマストのかけら */
  Crane.prototype.mastExtras = function (list, SH, NS, topS) {
    const b = this.mastBase, t = b + this.mastLen;
    for (let s = 0; s <= topS && s < NS; s++) {
      const y0 = s * SH, y1 = (s + 1) * SH;
      if (y1 <= b || y0 >= t) continue;
      const self = this, a = y0, c = y1;
      list.push({ s, d: cam.depth(this.mx, (y0 + y1) / 2, this.mz), draw: (ctx) => self.drawMast(ctx, a, c) });
    }
    /* 足もとの支え枠 */
    if (b > 0.5) {
      const s = Math.floor((b + 0.1) / SH), self = this;
      if (s <= topS) list.push({ s, d: cam.depth(this.mx, b, this.mz) - 0.5, draw: (ctx) => self.drawFrames(ctx) });
    }
  };
  Crane.prototype.drawFrames = function (ctx) {
    const h = MW / 2 + 0.25, x = this.mx, z = this.mz;
    for (const y of [this.mastBase, this.mastBase + 8]) {
      BL.aabb(ctx, x - h - 0.4, y, z - h - 0.4, x + h + 0.4, y + 0.6, z - h, frameM);
      BL.aabb(ctx, x - h - 0.4, y, z + h, x + h + 0.4, y + 0.6, z + h + 0.4, frameM);
      BL.aabb(ctx, x - h - 0.4, y, z - h, x - h, y + 0.6, z + h, frameM);
      BL.aabb(ctx, x + h, y, z - h, x + h + 0.4, y + 0.6, z + h, frameM);
    }
  };
  Crane.prototype.drawFoundation = function (ctx) {
    BL.aabb(ctx, this.mx - 3, 0, this.mz - 3, this.mx + 3, 1.0, this.mz + 3, found);
  };

  /* 向きのある箱（旋回体のローカル座標: 前 f、上 u、横 s） */
  const ax = [0, 0, 0], bx = [0, 0, 0], ex = [0, 0, 0];
  function lbox(ctx, cr, f0, f1, u0, u1, s0, s1, col) {
    const dx = Math.sin(cr.th), dz = Math.cos(cr.th), lx = Math.cos(cr.th), lz = -Math.sin(cr.th);
    const ty = cr.topY();
    const fc = (f0 + f1) / 2, uc = (u0 + u1) / 2, sc = (s0 + s1) / 2;
    const cx = cr.mx + dx * fc + lx * sc, cy = ty + uc, cz = cr.mz + dz * fc + lz * sc;
    ax[0] = dx * (f1 - f0) / 2; ax[1] = 0; ax[2] = dz * (f1 - f0) / 2;
    bx[0] = lx * (s1 - s0) / 2; bx[1] = 0; bx[2] = lz * (s1 - s0) / 2;
    ex[0] = 0; ex[1] = (u1 - u0) / 2; ex[2] = 0;
    BL.obox(ctx, cx, cy, cz, ax, bx, ex, col);
  }
  function lpt(cr, f, u, s, out) {
    const dx = Math.sin(cr.th), dz = Math.cos(cr.th), lx = Math.cos(cr.th), lz = -Math.sin(cr.th);
    out[0] = cr.mx + dx * f + lx * s; out[1] = cr.topY() + u; out[2] = cr.mz + dz * f + lz * s;
    return out;
  }
  const P1 = [0, 0, 0], P2 = [0, 0, 0];

  /* 旋回体（機械室・カウンターウエイト・運転室） */
  Crane.prototype.drawHead = function (ctx) {
    const cr = this;
    const parts = [
      [-6.4, 2.2, -0.6, 0.0, -1.8, 1.8, COL.deck],     /* 台 */
      [-6.3, -4.9, 0.0, 3.4, -1.5, 1.5, COL.grey],     /* カウンターウエイト */
      [-4.8, -0.9, 0.0, 3.0, -1.6, 1.6, COL.white],    /* 機械室 */
      [0.2, 2.2, 0.2, 2.6, 1.15, 2.6, COL.white]       /* 運転室 */
    ];
    /* 奥から描く */
    const dl = parts.map((p) => { lpt(cr, (p[0] + p[1]) / 2, (p[2] + p[3]) / 2, (p[4] + p[5]) / 2, P1); return [cam.depth(P1[0], P1[1], P1[2]), p]; });
    dl.sort((a, b) => b[0] - a[0]);
    for (const it of dl) {
      const p = it[1];
      lbox(ctx, cr, p[0], p[1], p[2], p[3], p[4], p[5], p[6]);
      if (p[6] === COL.white && p[0] > 0) {
        /* 運転室の窓 */
        ctx.fillStyle = U.css(U.mix(light.shade(COL.glass, 0, 0.3, 0, tmpc), sky.zen, 0.25));
        ctx.beginPath();
        lpt(cr, 2.21, 0.9, 1.3, P1); lpt(cr, 2.21, 0.9, 2.45, P2);
        const a = P1.slice(), b = P2.slice();
        lpt(cr, 2.21, 2.4, 2.45, P1); lpt(cr, 2.21, 2.4, 1.3, P2);
        if (cam.depth(...lpt(cr, 3, 1.5, 1.9, [0, 0, 0])) < cam.depth(...lpt(cr, 1.2, 1.5, 1.9, [0, 0, 0]))) {
          BL.quad(ctx, a[0], a[1], a[2], b[0], b[1], b[2], P1[0], P1[1], P1[2], P2[0], P2[1], P2[2]);
          ctx.fill();
        }
      }
      if (p[6] === COL.white && p[0] < 0) {
        /* 機械室の青い帯 */
        ctx.strokeStyle = U.css(light.shade(COL.blue, 0, 0.5, 0, tmpc));
        ctx.lineWidth = lw(cr.mx, cr.topY() + 2, cr.mz, 0.35);
        ctx.beginPath();
        for (const s of [-1.62, 1.62]) { lpt(cr, -4.8, 2.3, s, P1); lpt(cr, -0.9, 2.3, s, P2); BL.line(ctx, P1[0], P1[1], P1[2], P2[0], P2[1], P2[2]); }
        ctx.stroke();
      }
    }
  };
  /* Aフレーム（ジブを起こすロープの支え） */
  Crane.prototype.drawAFrame = function (ctx) {
    const cr = this;
    ctx.strokeStyle = colFacing(COL.white, Math.cos(cr.th), -Math.sin(cr.th));
    lpt(cr, -2, 6, 0, P1);
    ctx.lineWidth = lw(P1[0], P1[1], P1[2], 0.32);
    ctx.beginPath();
    for (const s of [-1.3, 1.3]) {
      lpt(cr, -0.6, 0, s, P1); lpt(cr, -2.2, 10.5, s * 0.25, P2); BL.line(ctx, P1[0], P1[1], P1[2], P2[0], P2[1], P2[2]);
      lpt(cr, -4.6, 0, s, P1); BL.line(ctx, P1[0], P1[1], P1[2], P2[0], P2[1], P2[2]);
    }
    ctx.stroke();
  };
  /* ジブ（格子） */
  Crane.prototype.drawJib = function (ctx) {
    const cr = this;
    const dx = Math.sin(cr.th), dz = Math.cos(cr.th), lx = Math.cos(cr.th), lz = -Math.sin(cr.th);
    const cp = Math.cos(cr.phi), sp = Math.sin(cr.phi);
    const ty = cr.topY();
    const fx = cr.mx + dx * FOOT_F, fy = ty + FOOT_U, fz = cr.mz + dz * FOOT_F;
    /* ジブの軸・横・法線 */
    const axx = dx * cp, axy = sp, axz = dz * cp;
    const nx = -dx * sp, ny = cp, nz = -dz * sp;
    const pt = (u, a, b) => [fx + axx * u + lx * a + nx * b, fy + axy * u + ny * b, fz + axz * u + lz * a + nz * b];
    const wAt = (u) => 0.85 - 0.45 * u / LJ, hAt = (u) => 0.75 - 0.35 * u / LJ;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const mid = pt(LJ / 2, 0, 0);
    const base = COL.white;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = colFacing(base, lx, lz);
    ctx.lineWidth = lw(mid[0], mid[1], mid[2], 0.2);
    ctx.beginPath();
    const tipStart = LJ - 4.5;
    for (const c of corners) {
      const a = pt(0, c[0] * wAt(0), c[1] * hAt(0)), b = pt(tipStart, c[0] * wAt(tipStart), c[1] * hAt(tipStart));
      BL.line(ctx, a[0], a[1], a[2], b[0], b[1], b[2]);
    }
    ctx.stroke();
    /* 斜材 */
    ctx.lineWidth = lw(mid[0], mid[1], mid[2], 0.1);
    ctx.beginPath();
    const st = 2.0;
    for (let u = 0, k = 0; u < tipStart - 0.01; u += st, k++) {
      const u1 = Math.min(tipStart, u + st);
      for (let f = 0; f < 4; f++) {
        const p = corners[f], q = corners[(f + 1) % 4];
        const sa = (k + f) & 1 ? p : q, sb = (k + f) & 1 ? q : p;
        const a = pt(u, sa[0] * wAt(u), sa[1] * hAt(u)), b = pt(u1, sb[0] * wAt(u1), sb[1] * hAt(u1));
        BL.line(ctx, a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
    ctx.stroke();
    /* 先端：赤白のしま（航空法の塗り分け） */
    const segs = 3, sl = (LJ - tipStart) / segs;
    for (let i = 0; i < segs; i++) {
      const u0 = tipStart + i * sl, u1 = u0 + sl;
      ctx.strokeStyle = colFacing(i % 2 === 0 ? COL.red : base, lx, lz);
      ctx.lineWidth = lw(mid[0], mid[1], mid[2], 0.26);
      ctx.beginPath();
      for (const c of corners) {
        const a = pt(u0, c[0] * wAt(u0), c[1] * hAt(u0)), b = pt(u1, c[0] * wAt(u1), c[1] * hAt(u1));
        BL.line(ctx, a[0], a[1], a[2], b[0], b[1], b[2]);
      }
      ctx.stroke();
    }
    /* 先端の滑車 */
    const tp = pt(LJ + 0.2, 0, 0);
    if (cam.p(tp[0], tp[1], tp[2])) {
      ctx.fillStyle = colFacing(COL.dark, lx, lz);
      const r = Math.max(1.2, 0.5 * cam.k(cam.sz));
      ctx.beginPath(); ctx.arc(cam.sx, cam.sy, r, 0, U.TAU); ctx.fill();
    }
    /* 起伏ロープ（Aフレームの頂点 → ジブの先のほう） */
    lpt(cr, -2.2, 10.5, 0, P1);
    const lr = pt(LJ * 0.82, 0, hAt(LJ * 0.82));
    ctx.strokeStyle = 'rgba(40,40,44,0.75)';
    ctx.lineWidth = lw(P1[0], P1[1], P1[2], 0.06);
    ctx.beginPath();
    for (const s of [-0.25, 0.25]) BL.line(ctx, P1[0] + lx * s, P1[1], P1[2] + lz * s, lr[0] + lx * s, lr[1], lr[2] + lz * s);
    ctx.stroke();
  };
  /* 巻きロープとフック */
  Crane.prototype.drawHook = function (ctx) {
    const t = this.tip, hx = this.hookX, hy = this.hookY, hz = this.hookZ;
    const blockH = 1.3, by = hy + blockH;
    ctx.strokeStyle = 'rgba(36,36,40,0.85)';
    ctx.lineWidth = lw(t[0], (t[1] + by) / 2, t[2], 0.05);
    ctx.beginPath();
    const lx = Math.cos(this.th) * 0.22, lz = -Math.sin(this.th) * 0.22;
    BL.line(ctx, t[0] - lx, t[1], t[2] - lz, hx - lx, by, hz - lz);
    BL.line(ctx, t[0] + lx, t[1], t[2] + lz, hx + lx, by, hz + lz);
    ctx.stroke();
    /* フックブロック（黄色と黒） */
    const dx = Math.sin(this.th), dz = Math.cos(this.th);
    ax[0] = Math.cos(this.th) * 0.5; ax[1] = 0; ax[2] = -Math.sin(this.th) * 0.5;
    bx[0] = dx * 0.28; bx[1] = 0; bx[2] = dz * 0.28;
    ex[0] = 0; ex[1] = blockH / 2 - 0.3; ex[2] = 0;
    BL.obox(ctx, hx, hy + 0.3 + blockH / 2 - 0.3 + 0.3, hz, ax, bx, ex, COL.yellow);
    ex[1] = 0.12;
    BL.obox(ctx, hx, hy + 0.3 + blockH * 0.55, hz, ax, bx, ex, COL.dark);
    /* フック */
    if (cam.p(hx, hy + 0.6, hz)) {
      const k = cam.k(cam.sz), x = cam.sx, y = cam.sy;
      ctx.strokeStyle = U.css(light.shade(COL.red, 0, 0.5, -0.5, tmpc));
      ctx.lineWidth = Math.max(1, 0.12 * k);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 0.15 * k);
      ctx.arc(x - 0.12 * k, y + 0.2 * k, 0.14 * k, 0, Math.PI * 0.9); ctx.stroke();
    }
  };
  /* クレーンの上の部分（ビルより上のマスト・旋回体・ジブ・フック）。load: 吊り荷の描画 */
  Crane.prototype.drawTop = function (ctx, fromY, load) {
    const ty = this.topY();
    const parts = [];
    const self = this;
    if (fromY < ty - RING) parts.push([cam.depth(this.mx, (fromY + ty) / 2, this.mz), () => { self.drawMast(ctx, fromY, ty - RING); }]);
    parts.push([cam.depth(this.mx, ty - 0.5, this.mz) + 0.01, () => {
      /* 旋回台の輪 */
      BL.aabb(ctx, self.mx - 1.5, ty - RING, self.mz - 1.5, self.mx + 1.5, ty - 0.1, self.mz + 1.5, BL.B.MAT.unit);
    }]);
    const hc = lpt(this, -2, 1.5, 0, [0, 0, 0]);
    parts.push([cam.depth(hc[0], hc[1], hc[2]), () => self.drawHead(ctx)]);
    const af = lpt(this, -2, 6, 0, [0, 0, 0]);
    parts.push([cam.depth(af[0], af[1], af[2]) + 0.5, () => self.drawAFrame(ctx)]);
    const jm = [(this.mx + this.tip[0]) / 2, (ty + this.tip[1]) / 2, (this.mz + this.tip[2]) / 2];
    parts.push([cam.depth(jm[0], jm[1], jm[2]), () => self.drawJib(ctx)]);
    parts.sort((a, b) => b[0] - a[0]);
    for (const p of parts) p[1]();
    /* フックと吊り荷はいちばん手前に */
    const hd = cam.depth(this.hookX, this.hookY, this.hookZ);
    if (load && load.d !== undefined && load.d > hd) { load.draw(ctx); this.drawHook(ctx); }
    else { this.drawHook(ctx); if (load) load.draw(ctx); }
  };
  /* 影 */
  Crane.prototype.shadows = function (ctx, fromY) {
    const L = light.L; if (L[1] < 0.03) return;
    const kx = -L[0] / L[1], kz = -L[2] / L[1];
    const ty = this.topY(), b = Math.max(this.mastBase, fromY || 0);
    const h = MW / 2;
    /* マスト */
    BL.quad(ctx, this.mx - h + kx * b, 0.12, this.mz + kz * b, this.mx + h + kx * b, 0.12, this.mz + kz * b, this.mx + h + kx * ty, 0.12, this.mz + kz * ty, this.mx - h + kx * ty, 0.12, this.mz + kz * ty);
    /* 旋回体 */
    lpt(this, -6.4, 0, -1.8, P1); lpt(this, 2.2, 0, 1.8, P2);
    const pts = [];
    for (const f of [-6.4, 2.2]) for (const s of [-1.8, 1.8]) { lpt(this, f, 1.5, s, P1); pts.push([P1[0] + kx * P1[1], P1[2] + kz * P1[1]]); }
    const hp = BL.hull(pts);
    const arr = new Float64Array(hp.length * 3);
    hp.forEach((p, i) => { arr[i * 3] = p[0]; arr[i * 3 + 1] = 0.12; arr[i * 3 + 2] = p[1]; });
    BL.poly(ctx, arr, hp.length);
    /* ジブ */
    const dx = Math.sin(this.th), dz = Math.cos(this.th), lx = Math.cos(this.th) * 0.7, lz = -Math.sin(this.th) * 0.7;
    const fy = ty + FOOT_U, fx = this.mx + dx * FOOT_F, fz = this.mz + dz * FOOT_F;
    const t = this.tip;
    const ax0 = fx + kx * fy, az0 = fz + kz * fy, ax1 = t[0] + kx * t[1], az1 = t[2] + kz * t[1];
    BL.quad(ctx, ax0 - lx, 0.12, az0 - lz, ax0 + lx, 0.12, az0 + lz, ax1 + lx * 0.5, 0.12, az1 + lz * 0.5, ax1 - lx * 0.5, 0.12, az1 - lz * 0.5);
  };
  Crane.prototype.shadowLines = function (ctx) {
    const L = light.L; if (L[1] < 0.03) return;
    const kx = -L[0] / L[1], kz = -L[2] / L[1];
    const t = this.tip;
    BL.line(ctx, t[0] + kx * t[1], 0.12, t[2] + kz * t[1], this.hookX + kx * this.hookY, 0.12, this.hookZ + kz * this.hookY);
  };
  /* 夜：赤い航空障害灯 */
  Crane.prototype.drawLights = function (ctx, time) {
    const n = Math.max(sky.night, sky.dusk * 0.6);
    if (n < 0.05) return;
    const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 3.2), 3);
    ctx.globalCompositeOperation = 'lighter';
    const pts = [this.tip.slice(), lpt(this, -2.2, 10.7, 0, [0, 0, 0])];
    for (const p of pts) {
      if (!cam.p(p[0], p[1] + 0.3, p[2])) continue;
      const r = Math.max(6, cam.k(cam.sz) * 2.6);
      const gr = ctx.createRadialGradient(cam.sx, cam.sy, 0, cam.sx, cam.sy, r);
      gr.addColorStop(0, 'rgba(255,90,70,' + (n * blink).toFixed(3) + ')'); gr.addColorStop(0.25, 'rgba(255,40,30,' + (0.5 * n * blink).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = gr; ctx.fillRect(cam.sx - r, cam.sy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  Crane.prototype.footY = function () { return this.topY() + FOOT_U; };
})(window);
