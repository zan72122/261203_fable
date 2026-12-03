/* river.js — ダム下流の水の行方（1 次元の流れ）と、その描画
 *
 * ダム → 減勢池 → 水路 1 → 段差 1（滝）→ 滝つぼ 1 → 水路 2 → 段差 2 → 滝つぼ 2 → 水路 3 → 段差 3 → 下流の淵
 *
 * 水路は 2m ごとの格子。h: 流れの深さ（満水の放水で 1 くらい）、wet: 河床の湿り（0 乾き〜1 濡れ）。
 * 流量 q = C·h^1.5（運動波）を上流側から送る。乾いた河床は水を吸うので、先端は流れより遅れて進み、
 * 放水を短く止めると、出た分の水は下流へ進みながら少しずつ吸われて、遠くまでは届かない。
 * 濡れた河床はしばらく濡れたままなので、続けてもう一度放水すると前より遠くへ届く。
 * 滝つぼと減勢池は「ため池」：入った水をため、少し遅れて次へ流す。
 */
(function (g) {
  'use strict';
  const S = g.S, U = g.U;
  const DS = 2;              // 格子の長さ (m)
  const CQ = 18;             // 満水時の流量 (h=1 で 18 h·m/s)
  const CAP = 0.62;          // 乾いた河床 1m を濡らすのに要る水
  const DRY = 95;            // 河床が乾くまでの秒数
  const JET_T = 4.2;         // ゲートから減勢池まで水が飛ぶ時間
  const rnd = Math.random;

  function River() {
    const D = S.DROPS;
    this.segs = [];
    let s0 = 0;
    for (let k = 0; k < D.length; k++) {
      const sLip = S.riverS(D[k].z);
      const n = Math.max(4, Math.round((sLip - s0) / DS));
      const sg = {
        s0: s0, s1: sLip, n: n, ds: (sLip - s0) / n,
        h: new Float32Array(n), wet: new Float32Array(n), fl: new Float32Array(n + 1),
        x: new Float32Array(n + 1), z: new Float32Array(n + 1), bed: new Float32Array(n + 1),
        hx: new Float32Array(n + 1), hz: new Float32Array(n + 1), wc: new Float32Array(n + 1),
        out: 0,                 // 落ち口から落ちる流量 0..~1（満水 1）
        front: -1               // 先端の格子
      };
      const hd = [0, 0];
      for (let i = 0; i <= n; i++) {
        const z = S.zOfS(s0 + i * sg.ds);
        sg.z[i] = z; sg.x[i] = S.riverX(z); sg.bed[i] = S.riverBed(z); sg.wc[i] = S.riverWc(z);
        S.riverHead(z, hd); sg.hx[i] = hd[0]; sg.hz[i] = hd[1];
      }
      this.segs.push(sg);
      // 滝つぼの出口から次の水路
      const zEnd = D[k].z - 3.6 - D[k].len;
      s0 = S.riverS(zEnd);
    }
    // ため池：0 = 減勢池, 1..3 = 滝つぼ
    this.tank = [0, 0, 0, 0];         // 出ていく流量（0..1）
    this.tin = [0, 0, 0, 0];          // 入ってくる流量（なめらか）
    this.fall = [0, 0, 0];            // 各段差の滝の強さ（見た目用、なめらか）
    this.born = [0, 0, 0];            // 滝が生まれた回数（合図用）
    this.alive = [false, false, false];
    this.hist = new Float32Array(256); this.hi = 0; this.ht = 0;
    this.gateD = 0;                   // 遅れて届くゲート開度
    this.t = 0;
    // 水路の泡（流れに乗って下る白い粒）
    const C = 260;
    this.cf = { n: 0, cap: C, seg: new Uint8Array(C), s: new Float32Array(C), u: new Float32Array(C), age: new Float32Array(C), life: new Float32Array(C), sz: new Float32Array(C), sd: new Float32Array(C), a: new Float32Array(C) };
    this.cfAcc = 0;
    this.bb = [0, 0, 0, 0];
  }

  /* 全体での水の届いた先（川に沿った距離 s）。水が無ければ -1 */
  River.prototype.reach = function () {
    let r = -1;
    for (let k = 0; k < this.segs.length; k++) {
      const sg = this.segs[k];
      if (sg.front >= 0) r = sg.s0 + (sg.front + 1) * sg.ds;
      if (this.fall[k] > 0.05) r = Math.max(r, S.riverS(S.DROPS[k].z - 4));
    }
    return r;
  };
  /* 川全体で動いている水の量（音・余韻の判定用） */
  River.prototype.activity = function () {
    let a = this.tank[0];
    for (let k = 0; k < 3; k++) a = Math.max(a, this.fall[k], this.tank[k + 1]);
    return a;
  };

  River.prototype.update = function (dt, gate, q, water) {
    this.t += dt;
    // ゲート開度の履歴（水が飛んで減勢池へ届くまでの遅れ）
    this.ht += dt;
    while (this.ht >= 0.05) { this.ht -= 0.05; this.hist[this.hi & 255] = gate; this.hi++; }
    const back = Math.round(JET_T / 0.05);
    const gd = this.hi > back ? this.hist[(this.hi - back) & 255] : 0;
    this.gateD = gd;
    const inflow = gd > 0.01 ? 0.25 + 0.75 * gd : 0;
    // 減勢池：あふれるまで少し遅れる
    this.tin[0] += (inflow - this.tin[0]) * Math.min(1, dt / 1.2);
    this.tank[0] += (this.tin[0] - this.tank[0]) * Math.min(1, dt / 2.2);
    let qin = this.tank[0] < 0.004 ? 0 : this.tank[0];

    const nsub = Math.max(1, Math.ceil(dt / 0.03));
    const h = dt / nsub;
    for (let k = 0; k < this.segs.length; k++) {
      const sg = this.segs[k];
      for (let it = 0; it < nsub; it++) this._flow(sg, qin, h);
      // 落ち口から落ちる量
      const out = sg.fl[sg.n] / CQ;
      sg.out = out;
      const f = this.fall[k];
      this.fall[k] += (out - f) * Math.min(1, dt / (out > f ? 0.5 : 1.4));
      if (!this.alive[k] && this.fall[k] > 0.06) { this.alive[k] = true; this.born[k]++; }
      if (this.alive[k] && this.fall[k] < 0.015) this.alive[k] = false;
      // 滝つぼ：落ちてきた水をためて次の水路へ
      const t = k + 1;
      this.tin[t] += (out - this.tin[t]) * Math.min(1, dt / 1.6);
      this.tank[t] += (this.tin[t] - this.tank[t]) * Math.min(1, dt / 2.6);
      qin = this.tank[t] < 0.004 ? 0 : this.tank[t];
    }
    // 落ちる滝の粒をダムの粒と同じ仕組みで出す
    if (water) {
      for (let k = 0; k < 3; k++) {
        const f = this.fall[k];
        if (f > 0.02) water.emitFall(k, f, q, dt);
      }
    }
    this._foam(dt, q);
  };

  /* 運動波の 1 段（風上差分）。qin: 上流から入る流量 0..1 */
  River.prototype._flow = function (sg, qin, dt) {
    const n = sg.n, H = sg.h, Wt = sg.wet, Fl = sg.fl, ds = sg.ds;
    Fl[0] = qin * CQ;
    for (let i = 0; i < n; i++) {
      const hh = H[i];
      let f = hh > 1e-4 ? CQ * hh * Math.sqrt(hh) : 0;
      const mx = hh * ds / dt;
      if (f > mx) f = mx;
      Fl[i + 1] = f;
    }
    let front = -1;
    for (let i = 0; i < n; i++) {
      let hh = H[i] + (Fl[i] - Fl[i + 1]) * dt / ds;
      // 乾いた河床が水を吸う
      const w = Wt[i];
      if (hh > 1e-4 && w < 1) {
        let take = (1 - w) * CAP;
        const lim = hh * Math.min(1, dt * 6);
        if (take > lim) take = lim;
        hh -= take; Wt[i] = w + take / CAP;
      }
      if (hh < 0.004) { Wt[i] = Math.max(0, Wt[i] - dt / DRY); if (hh < 1e-4) hh = 0; }
      H[i] = hh;
      if (hh > 0.03) front = i;
    }
    sg.front = front;
  };

  /* 水路の泡：水のある所から、流量に比例して湧いて流れ下る */
  River.prototype._foam = function (dt, q) {
    const P = this.cf;
    // 動かす
    for (let i = P.n - 1; i >= 0; i--) {
      const sg = this.segs[P.seg[i]];
      const fi = (P.s[i] - sg.s0) / sg.ds;
      const ci = Math.max(0, Math.min(sg.n - 1, fi | 0));
      const hh = sg.h[ci];
      const v = hh > 0.002 ? 0.75 * CQ * Math.sqrt(hh) : 0.5;
      P.s[i] += v * dt;
      P.age[i] += dt;
      if (P.age[i] > P.life[i] || P.s[i] >= sg.s1 - 0.5) {
        const j = --P.n;
        if (i !== j) { P.seg[i] = P.seg[j]; P.s[i] = P.s[j]; P.u[i] = P.u[j]; P.age[i] = P.age[j]; P.life[i] = P.life[j]; P.sz[i] = P.sz[j]; P.sd[i] = P.sd[j]; P.a[i] = P.a[j]; }
      }
    }
    // 湧かせる
    for (let k = 0; k < this.segs.length; k++) {
      const sg = this.segs[k];
      for (let i = 0; i < sg.n; i++) {
        const hh = sg.h[i];
        if (hh < 0.02) continue;
        const front = i === sg.front || (i === sg.front - 1);
        const rate = (0.36 * Math.min(1.2, hh) + (front ? 1.4 : 0)) * q * sg.ds / DS;
        if (rnd() < rate * dt * 3) {
          if (P.n >= P.cap) return;
          const j = P.n++;
          P.seg[j] = k; P.s[j] = sg.s0 + (i + rnd()) * sg.ds; P.u[j] = (rnd() * 2 - 1) * 0.8;
          P.age[j] = 0; P.life[j] = 0.9 + 0.9 * rnd(); P.sd[j] = rnd();
          P.sz[j] = (front ? 7 : 4.5) * (0.7 + 0.6 * rnd()) * (0.5 + 0.5 * Math.min(1, hh));
          P.a[j] = (front ? 0.95 : 0.7) * Math.min(1, 0.4 + hh);
        }
      }
    }
  };

  /* 水路の水面の半幅（流量で広がる） */
  function halfW(sg, i, hh) {
    const k = hh > 0.75 ? 1 : Math.sqrt(hh / 0.75);
    return sg.wc[i] * 0.84 * k;
  }

  const P3 = [0, 0, 0];
  /* 水路を流れる水の帯（本画面へ直接、背景のすぐ上に） */
  River.prototype.drawChannels = function (ctx, cam, t) {
    const L = this._L || (this._L = new Float32Array(400)), R = this._R || (this._R = new Float32Array(400));
    for (let k = 0; k < this.segs.length; k++) {
      const sg = this.segs[k];
      let i = 0;
      while (i < sg.n) {
        // 水のある連続区間 [a, b)
        while (i < sg.n && sg.h[i] < 0.012) i++;
        if (i >= sg.n) break;
        const a = i;
        while (i < sg.n && sg.h[i] >= 0.012) i++;
        const b = i;
        this._strip(ctx, cam, sg, a, b, L, R, 1.0, 'rgba(120,170,168,0.82)', 0.22);
        this._strip(ctx, cam, sg, a, b, L, R, 0.66, 'rgba(232,243,241,0.55)', 0.30);
        this._lines(ctx, cam, sg, a, b, t);
      }
    }
  };
  /* 流れの筋：水面に沿った白い破線が下流へ流れていく */
  River.prototype._lines = function (ctx, cam, sg, a, b, t) {
    const mid = (a + b) >> 1;
    S.project(cam, sg.x[mid], sg.bed[mid], sg.z[mid], P3);
    const k = cam.F / P3[2];                  // 1m あたりの画素
    if (k < 0.35) return;
    const hm = sg.h[mid];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(1, 0.7 * k);
    ctx.setLineDash([5 * k, 6.5 * k]);
    const v = 0.75 * CQ * Math.sqrt(Math.max(0.05, hm));
    for (let l = -1; l <= 1; l++) {
      ctx.lineDashOffset = -(t * v * k + l * 4.3 * k) % (11.5 * k);
      ctx.beginPath();
      let m = 0;
      for (let i = a + 1; i < b; i++) {
        const hh = sg.h[i];
        const w = halfW(sg, i, hh) * (0.55 * l + (l === 0 ? 0.08 : 0));
        const y = sg.bed[i] + 0.32 + Math.min(1.2, hh);
        S.project(cam, sg.x[i] - sg.hz[i] * w, y, sg.z[i] + sg.hx[i] * w, P3);
        if (m++ === 0) ctx.moveTo(P3[0], P3[1]); else ctx.lineTo(P3[0], P3[1]);
      }
      if (m > 1) ctx.stroke();
    }
    ctx.restore();
  };
  River.prototype._strip = function (ctx, cam, sg, a, b, L, R, wk, col, lift) {
    let m = 0;
    for (let i = a; i <= b; i++) {
      const ii = Math.min(i, sg.n - 1);
      // 区間の端は水量 0 へ細らせる（先端が丸くなる）
      const hh = (i === a || i === b) ? 0 : (sg.h[ii] + sg.h[Math.max(a, i - 1)]) * 0.5;
      const w = halfW(sg, i, hh) * wk;
      const y = sg.bed[i] + lift + 1.0 * Math.min(1.2, hh);
      const px = -sg.hz[i], pz = sg.hx[i];
      S.project(cam, sg.x[i] + px * w, y, sg.z[i] + pz * w, P3); L[m * 2] = P3[0]; L[m * 2 + 1] = P3[1];
      S.project(cam, sg.x[i] - px * w, y, sg.z[i] - pz * w, P3); R[m * 2] = P3[0]; R[m * 2 + 1] = P3[1];
      m++;
      if (m >= 199) break;
    }
    ctx.beginPath();
    ctx.moveTo(L[0], L[1]);
    for (let j = 1; j < m; j++) ctx.lineTo(L[j * 2], L[j * 2 + 1]);
    for (let j = m - 1; j >= 0; j--) ctx.lineTo(R[j * 2], R[j * 2 + 1]);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };

  /* 水路の泡を fx バッファへ（水面に寝かせて、流れの向きに少し伸ばす） */
  River.prototype.drawFoam = function (ctx, cam, fs, SPR) {
    const P = this.cf, F = cam.F * fs, cx = cam.cx * fs, hy = cam.hy * fs;
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const NV = SPR.NV, W = cam.W * fs, Hh = cam.H * fs;
    const bb = this.bb;
    bb[0] = 1e9; bb[1] = 1e9; bb[2] = -1e9; bb[3] = -1e9;
    for (let i = 0; i < P.n; i++) {
      const sg = this.segs[P.seg[i]];
      const fi = (P.s[i] - sg.s0) / sg.ds;
      let ci = fi | 0; if (ci < 0) ci = 0; if (ci > sg.n - 1) ci = sg.n - 1;
      const f = fi - ci < 0 ? 0 : (fi - ci > 1 ? 1 : fi - ci);
      const hh = sg.h[ci];
      const xw = sg.x[ci] + (sg.x[ci + 1] - sg.x[ci]) * f, zw = sg.z[ci] + (sg.z[ci + 1] - sg.z[ci]) * f;
      const yw = sg.bed[ci] + (sg.bed[ci + 1] - sg.bed[ci]) * f + 0.35 + Math.min(1.2, hh);
      const w = halfW(sg, ci, hh) * P.u[i];
      const X = xw - sg.hz[ci] * w, Z = zw + sg.hx[ci] * w;
      const dx = X - px, dz = Z - pz;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      const d = P.sz[i] * F / zc;
      const sx = cx + F * xc / zc, sy = hy - F * (yw - py) / zc;
      if (sx + d < 0 || sy + d < 0 || sx - d > W || sy - d > Hh) continue;
      const u = P.age[i] / P.life[i];
      const a = P.a[i] * U.sstep(0, 0.15, P.age[i]) * (1 - u * u);
      if (a < 0.02) continue;
      // 流れの向き（画面上）
      const ex = xw + sg.hx[ci] * 4 - px, ez = zw + sg.hz[ci] * 4 - pz;
      const zc2 = ex * fx + ez * fz;
      let vx = cx + F * (ex * rx + ez * rz) / zc2 - (cx + F * xc / zc), vy = (hy - F * (yw - py) / zc2) - sy;
      const vl = Math.sqrt(vx * vx + vy * vy) + 1e-4; vx /= vl; vy /= vl;
      const sq = 0.35 + (py - yw) / zc * 0.5;
      const ww = d * 1.5, hgt = d * sq;
      ctx.setTransform(vx * ww, vy * ww, -vy * hgt, vx * hgt, sx, sy);
      ctx.globalAlpha = a;
      ctx.drawImage(SPR.foam[(P.sd[i] * NV) | 0], -0.5, -0.5, 1, 1);
      if (sx - d < bb[0]) bb[0] = sx - d; if (sx + d > bb[2]) bb[2] = sx + d;
      if (sy - d < bb[1]) bb[1] = sy - d; if (sy + d > bb[3]) bb[3] = sy + d;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  };

  /* 画面上で、川の中心線のうち点 (px,py) にいちばん近い所の s（指でなぞる用）。dmax より遠ければ NaN */
  River.prototype.nearestS = function (cam, px, py, dmax, sMin, sMax) {
    let best = NaN, bd = dmax * dmax;
    for (let s = sMin; s <= sMax; s += 4) {
      const z = S.zOfS(s);
      const lv = S.riverLv(z);
      const y = lv === lv ? lv : S.riverBed(z) + 0.6;
      S.project(cam, S.riverX(z), y, z, P3);
      const dx = P3[0] - px, dy = P3[1] - py, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = s; }
    }
    return best;
  };

  g.River = River;
})(window);
