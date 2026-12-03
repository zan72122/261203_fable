/* water.js — 放水の粒子シミュレーション（3D・実時間・実寸）と Canvas 2D への描画
 *
 * 物理: 放水口から水頭ぶんの速さ（√2gh の実効値 ≒ 27 m/s）でほぼ水平に噴出。
 *       重力 9.8 m/s² と速度二乗の空気抵抗。細かい水滴ほど抵抗が大きく、霧は風に乗る。
 * 種類: jet(本流/芯) → veil(しぶきの幕) → splash(着水のはね) / foam(水面の泡) / mist(水煙) / drop(光る水滴)
 */
(function (g) {
  'use strict';
  const S = g.S, U = g.U;
  const GR = 9.8;
  const rnd = Math.random;

  function Pool(cap) {
    this.cap = cap; this.n = 0;
    const f = () => new Float32Array(cap);
    this.x = f(); this.y = f(); this.z = f();
    this.vx = f(); this.vy = f(); this.vz = f();
    this.age = f(); this.life = f(); this.s0 = f(); this.gr = f();
    this.k = f(); this.sd = f(); this.ln = f(); this.a0 = f();
    this.kind = new Uint8Array(cap);
  }
  Pool.prototype.add = function () { return this.n < this.cap ? this.n++ : -1; };
  Pool.prototype.kill = function (i) {
    const j = --this.n;
    if (i === j) return;
    this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.z[i] = this.z[j];
    this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
    this.age[i] = this.age[j]; this.life[i] = this.life[j]; this.s0[i] = this.s0[j]; this.gr[i] = this.gr[j];
    this.k[i] = this.k[j]; this.sd[i] = this.sd[j]; this.ln[i] = this.ln[j]; this.a0[i] = this.a0[j];
    this.kind[i] = this.kind[j];
  };

  function Water() {
    this.jet = new Pool(1000);
    this.veil = new Pool(420);
    this.splash = new Pool(260);
    this.foam = new Pool(240);
    this.mist = new Pool(340);
    this.drop = new Pool(420);
    this.accB = [0, 0]; this.accC = [0, 0];
    this.accMist = 0;
    this.impact = 0;         // 着水の強さ 0..1（なめらか）
    this.landed = 0;
    this.flow = 0;           // 放水口での流れ 0..1
    this.t = 0;
    this.wind = [-1.5, 0.25, -0.9];
  }

  Water.prototype.active = function () {
    return this.jet.n + this.veil.n + this.splash.n + this.foam.n + this.mist.n + this.drop.n > 0;
  };

  /* 放水口 k から 1 粒 */
  Water.prototype._emit = function (k, gate, core, sub) {
    const P = this.jet, i = P.add();
    if (i < 0) return;
    const o = S.OUTLETS[k];
    const uo = (rnd() * 2 - 1) * 5.3;
    const lane = rnd() * 2 - 1;
    const gapH = 1.0 + gate * 9.0;
    const v = S.OUT_Y0 + 0.5 + (lane * 0.5 + 0.5) * gapH;
    const th = o.th + uo / S.UA;
    const r = S.faceR(v) - 0.8;
    const yaw = (k === 0 ? -1 : 1) * 0.045 + uo * 0.007 + (rnd() - 0.5) * 0.02;
    const el = 0.075 + lane * 0.04 + (rnd() - 0.5) * 0.035;
    const sp = 27 * (0.93 + 0.14 * rnd()) * (0.84 + 0.16 * Math.sqrt(gate));
    const ce = Math.cos(el);
    P.vx[i] = sp * Math.sin(yaw) * ce; P.vy[i] = sp * Math.sin(el); P.vz[i] = -sp * Math.cos(yaw) * ce;
    P.x[i] = r * Math.sin(th) + P.vx[i] * sub;
    P.y[i] = v + P.vy[i] * sub;
    P.z[i] = r * Math.cos(th) + P.vz[i] * sub;
    P.age[i] = sub; P.sd[i] = rnd(); P.ln[i] = lane;
    const edge = Math.abs(uo) / 5.3;
    if (core) {
      P.kind[i] = 1;
      P.life[i] = 0.9 + 0.8 * rnd();
      P.s0[i] = (2.3 + 2.4 * gate) * (0.8 + 0.4 * rnd());
      P.gr[i] = 2.4 + rnd();
      P.k[i] = 0.004 + 0.003 * rnd();
      P.a0[i] = 1;
    } else {
      P.kind[i] = 0;
      P.life[i] = 10;
      P.s0[i] = (3.0 + 3.6 * gate) * (0.8 + 0.4 * rnd());
      P.gr[i] = 2.5 + 1.5 * rnd();
      P.k[i] = 0.0042 + 0.004 * rnd() + 0.0035 * edge * edge;
      P.a0[i] = 0.82 + 0.18 * rnd();
    }
  };

  function integrate(P, i, dt, wx, wy, wz) {
    const rx = P.vx[i] - wx, ry = P.vy[i] - wy, rz = P.vz[i] - wz;
    const sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const d = P.k[i] * sp * dt;
    const f = 1 / (1 + d);                       // 陰的に解いて安定させる
    P.vx[i] = wx + rx * f; P.vy[i] = wy + ry * f - GR * dt; P.vz[i] = wz + rz * f;
    P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
    P.age[i] += dt;
  }

  function floorAt(x, z) {
    const vb = S.valleyBase(x, z);
    return vb > S.POOL ? vb : S.POOL;
  }

  Water.prototype.update = function (dt, gate, q) {
    this.t += dt;
    const t = this.t;
    const W0 = this.wind;
    const gust = 0.75 + 0.5 * U.vnoise(t * 0.13, 3.7);
    const wx = W0[0] * gust, wy = W0[1], wz = W0[2] * gust;
    const J = this.jet, V = this.veil, SP = this.splash, FO = this.foam, M = this.mist, D = this.drop;

    /* --- 噴出 --- */
    this.flow += ((gate > 0.01 ? 0.25 + 0.75 * gate : 0) - this.flow) * Math.min(1, dt * 8);
    if (gate > 0.012) {
      const rb = 44 * q * (0.40 + 0.60 * gate), rc = 58 * q * (0.45 + 0.55 * gate);
      for (let k = 0; k < 2; k++) {
        this.accB[k] += rb * dt; this.accC[k] += rc * dt;
        while (this.accB[k] >= 1) { this.accB[k] -= 1; this._emit(k, gate, false, rnd() * dt); }
        while (this.accC[k] >= 1) { this.accC[k] -= 1; this._emit(k, gate, true, rnd() * dt); }
      }
    }

    /* --- 本流 --- */
    let landed = 0;
    for (let i = J.n - 1; i >= 0; i--) {
      integrate(J, i, dt, wx * 0.3, 0, wz * 0.3);
      const age = J.age[i];
      if (J.kind[i] === 1) { if (age > J.life[i]) J.kill(i); continue; }
      // しぶきの幕と水滴を振りまく
      if (age > 0.25 && age < 4.2) {
        if (rnd() < 0.13 * q * dt) {
          const j = V.add();
          if (j >= 0) {
            const sz = J.s0[i] + J.gr[i] * Math.pow(age, 0.9);
            V.x[j] = J.x[i] + (rnd() - 0.5) * sz * 0.5; V.y[j] = J.y[i] - rnd() * sz * 0.3; V.z[j] = J.z[i] + (rnd() - 0.5) * sz * 0.5;
            const f = 0.5 + 0.3 * rnd();
            V.vx[j] = J.vx[i] * f + (rnd() - 0.5) * 3; V.vy[j] = J.vy[i] * f - rnd() * 2; V.vz[j] = J.vz[i] * f + (rnd() - 0.5) * 3;
            V.age[j] = 0; V.life[j] = 3.6 + 2.2 * rnd(); V.s0[j] = sz * 0.75; V.gr[j] = 2.0 + rnd();
            V.k[j] = 0.03 + 0.045 * rnd(); V.sd[j] = rnd(); V.ln[j] = J.ln[i]; V.a0[j] = 0.26 + 0.14 * rnd();
          }
        }
        if (age < 3.0 && rnd() < 0.42 * q * dt) {
          const j = D.add();
          if (j >= 0) {
            const sz = J.s0[i] + J.gr[i] * age;
            D.x[j] = J.x[i] + (rnd() - 0.5) * sz * 0.7; D.y[j] = J.y[i] + (rnd() - 0.3) * sz * 0.5; D.z[j] = J.z[i] + (rnd() - 0.5) * sz * 0.7;
            D.vx[j] = J.vx[i] * (0.8 + 0.3 * rnd()) + (rnd() - 0.5) * 7; D.vy[j] = J.vy[i] + (rnd() - 0.2) * 7; D.vz[j] = J.vz[i] * (0.8 + 0.3 * rnd()) + (rnd() - 0.5) * 7;
            D.age[j] = 0; D.life[j] = 0.7 + 1.1 * rnd(); D.k[j] = 0.012 + 0.012 * rnd(); D.sd[j] = rnd(); D.s0[j] = 0.25 + 0.35 * rnd(); D.a0[j] = 0.9;
          }
        }
      }
      // 着水
      if (J.y[i] < 14 && J.y[i] < floorAt(J.x[i], J.z[i]) + 1.0) {
        landed++;
        const x = J.x[i], z = J.z[i], y0 = floorAt(x, z);
        const hitWater = y0 <= S.POOL + 0.01;
        if (rnd() < 0.6 * q) {
          const j = SP.add();
          if (j >= 0) {
            SP.x[j] = x; SP.y[j] = y0 + 1; SP.z[j] = z;
            SP.vx[j] = (rnd() - 0.5) * 15 + J.vx[i] * 0.15; SP.vy[j] = 7 + 11 * rnd(); SP.vz[j] = J.vz[i] * 0.22 + (rnd() - 0.5) * 13;
            SP.age[j] = 0; SP.life[j] = 1.2 + 1.0 * rnd(); SP.s0[j] = 4.5 + 3.5 * rnd(); SP.gr[j] = 5 + 3 * rnd();
            SP.k[j] = 0.018 + 0.02 * rnd(); SP.sd[j] = rnd(); SP.ln[j] = rnd() * 2 - 1; SP.a0[j] = 0.72;
          }
        }
        if (hitWater && rnd() < 0.24 * q) {
          const j = FO.add();
          if (j >= 0) {
            const a = rnd() * 6.283, s = 3 + 5 * rnd();
            FO.x[j] = x; FO.y[j] = S.POOL + 0.2; FO.z[j] = z;
            FO.vx[j] = Math.cos(a) * s; FO.vy[j] = 0; FO.vz[j] = Math.sin(a) * s - 3.5;
            FO.age[j] = 0; FO.life[j] = 5 + 5 * rnd(); FO.s0[j] = 6 + 5 * rnd(); FO.gr[j] = 1.5 + 1.2 * rnd();
            FO.sd[j] = rnd(); FO.a0[j] = 0.55 + 0.25 * rnd();
          }
        }
        if (rnd() < 0.17 * q) this._mist(x, y0 + 3, z, (rnd() - 0.5) * 12, 2 + 6 * rnd(), -2 + (rnd() - 0.5) * 12, 1.0);
        J.kill(i);
        continue;
      }
      if (age > J.life[i]) J.kill(i);
    }
    this.landed += (landed / Math.max(dt, 1e-3) / (88 * q + 1) - this.landed) * Math.min(1, dt * 3);
    this.impact += (Math.min(1, this.landed) - this.impact) * Math.min(1, dt * 1.5);

    // 本流の途中からも霧が剥がれる
    if (J.n > 20) {
      this.accMist += 7 * q * this.flow * dt;
      while (this.accMist >= 1) {
        this.accMist -= 1;
        const i = (rnd() * J.n) | 0;
        if (J.kind[i] === 0 && J.age[i] > 0.6) this._mist(J.x[i], J.y[i], J.z[i], J.vx[i] * 0.25, J.vy[i] * 0.2 + 1, J.vz[i] * 0.25, 0.7);
      }
    }

    /* --- しぶきの幕 --- */
    for (let i = V.n - 1; i >= 0; i--) {
      integrate(V, i, dt, wx, 0, wz);
      if (V.age[i] > V.life[i]) { V.kill(i); continue; }
      if (V.y[i] < 14 && V.y[i] < floorAt(V.x[i], V.z[i])) {
        if (rnd() < 0.10 * q) this._mist(V.x[i], V.y[i] + 4, V.z[i], (rnd() - 0.5) * 6, 1 + 3 * rnd(), (rnd() - 0.5) * 6, 0.8);
        V.kill(i);
      }
    }
    /* --- はね --- */
    for (let i = SP.n - 1; i >= 0; i--) {
      integrate(SP, i, dt, wx, 0, wz);
      if (SP.age[i] > SP.life[i] || SP.y[i] < S.POOL - 1) SP.kill(i);
    }
    /* --- 泡（水面を広がりながら下流へ） --- */
    for (let i = FO.n - 1; i >= 0; i--) {
      const dmp = Math.exp(-dt * 0.9);
      FO.vx[i] *= dmp; FO.vz[i] = (FO.vz[i] + 3.2) * dmp - 3.2;
      FO.x[i] += FO.vx[i] * dt; FO.z[i] += FO.vz[i] * dt;
      FO.age[i] += dt;
      if (FO.age[i] > FO.life[i] || S.valleyBase(FO.x[i], FO.z[i]) > S.POOL + 3) FO.kill(i);
    }
    /* --- 水滴 --- */
    for (let i = D.n - 1; i >= 0; i--) {
      integrate(D, i, dt, wx, 0, wz);
      if (D.age[i] > D.life[i] || D.y[i] < S.POOL) D.kill(i);
    }
    /* --- 水煙：空気に乗って漂い、ゆっくり昇って消える --- */
    for (let i = M.n - 1; i >= 0; i--) {
      const age = M.age[i] + dt;
      M.age[i] = age;
      if (age > M.life[i]) { M.kill(i); continue; }
      const sd = M.sd[i] * 40;
      const rise = 2.6 * Math.exp(-age / 5.5) + 0.35;
      const tx = wx + 1.6 * Math.sin(t * 0.61 + sd) + 0.9 * Math.sin(t * 1.3 + sd * 1.7);
      const ty = wy + rise + 0.9 * Math.sin(t * 0.83 + sd * 2.3);
      const tz = wz + 1.4 * Math.cos(t * 0.57 + sd * 1.3);
      const f = Math.min(1, dt * 1.1);
      M.vx[i] += (tx - M.vx[i]) * f; M.vy[i] += (ty - M.vy[i]) * f; M.vz[i] += (tz - M.vz[i]) * f;
      M.x[i] += M.vx[i] * dt; M.y[i] += M.vy[i] * dt; M.z[i] += M.vz[i] * dt;
      // 地面より下へは潜らない
      if (M.y[i] < 6) { M.y[i] = 6; if (M.vy[i] < 0) M.vy[i] = 0; }
    }
  };

  Water.prototype._mist = function (x, y, z, vx, vy, vz, amt) {
    const M = this.mist, j = M.add();
    if (j < 0) return;
    M.x[j] = x; M.y[j] = y; M.z[j] = z; M.vx[j] = vx; M.vy[j] = vy; M.vz[j] = vz;
    M.age[j] = 0; M.life[j] = 9 + 6 * rnd(); M.s0[j] = 13 + 10 * rnd(); M.gr[j] = 2.6 + 1.6 * rnd();
    M.sd[j] = rnd(); M.a0[j] = (0.15 + 0.11 * rnd()) * amt;
  };

  /* 霧の総量（虹や音のきっかけに使う） */
  Water.prototype.mistAmount = function () { return this.mist.n / this.mist.cap; };

  /* ---------- 描画 ---------- */
  /* 本流・幕・はね・泡を fx バッファ（等倍の fs 倍）へ */
  Water.prototype.drawFx = function (ctx, cam, fs, SPR) {
    const F = cam.F * fs, cx = cam.cx * fs, hy = cam.hy * fs;
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const NV = SPR.NV;

    // 泡（水面に寝ている。見下ろし角ぶん縦につぶす）
    const FO = this.foam;
    for (let i = 0; i < FO.n; i++) {
      const dx = FO.x[i] - px, dz = FO.z[i] - pz;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      const age = FO.age[i], u = age / FO.life[i];
      const d = (FO.s0[i] + FO.gr[i] * age) * F / zc;
      const a = FO.a0[i] * U.sstep(0, 0.5, age) * (1 - u) * (1 - u * 0.5);
      const sq = (py - FO.y[i]) / zc;                     // 俯角の tan → 縦のつぶれ
      ctx.setTransform(d, 0, 0, d * (0.25 + sq * 0.6), cx + F * xc / zc, hy - F * (FO.y[i] - py) / zc);
      ctx.globalAlpha = a;
      ctx.drawImage(SPR.foam[(FO.sd[i] * NV) | 0], -0.5, -0.5, 1, 1);
    }

    this._drawAligned(ctx, this.veil, SPR.veil, NV, F, cx, hy, cam, 0);
    this._drawAligned(ctx, this.jet, SPR.shade, NV, F, cx, hy, cam, 1);     // 下側（陰）
    this._drawAligned(ctx, this.jet, SPR.white, NV, F, cx, hy, cam, 2);     // 上側（日なた）
    this._drawAligned(ctx, this.jet, SPR.white, NV, F, cx, hy, cam, 3);     // 芯
    this._drawAligned(ctx, this.splash, SPR.white, NV, F, cx, hy, cam, 4);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  };

  /* 速度方向へ引き伸ばして描く。mode: 0 幕, 1 本流の陰, 2 本流の光, 3 芯, 4 はね */
  Water.prototype._drawAligned = function (ctx, P, spr, NV, F, cx, hy, cam, mode) {
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    for (let i = 0; i < P.n; i++) {
      const kind = P.kind[i], ln = P.ln[i];
      if (mode === 1) { if (kind !== 0 || ln >= -0.15) continue; }
      else if (mode === 2) { if (kind !== 0 || ln < -0.15) continue; }
      else if (mode === 3) { if (kind !== 1) continue; }
      const age = P.age[i];
      const dx = P.x[i] - px, dz = P.z[i] - pz, dy = P.y[i] - py;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      if (zc < 40) continue;
      const iz = 1 / zc;
      const zcd = P.vx[i] * fx + P.vz[i] * fz, xcd = P.vx[i] * rx + P.vz[i] * rz;
      const svx = F * (xcd * zc - xc * zcd) * iz * iz;
      const svy = -F * (P.vy[i] * zc - dy * zcd) * iz * iz;
      const sp = Math.sqrt(svx * svx + svy * svy) + 1e-4;
      let size, a, blur;
      if (mode === 0) {
        const u = age / P.life[i];
        size = P.s0[i] + P.gr[i] * age;
        a = P.a0[i] * U.sstep(0, 0.4, age) * (1 - u * u);
        blur = 0.16;
      } else if (mode === 3) {
        const u = age / P.life[i];
        size = P.s0[i] + P.gr[i] * age;
        a = (1 - u * u) * (age < 0.05 ? age / 0.05 : 1);
        blur = 0.07;
      } else if (mode === 4) {
        const u = age / P.life[i];
        size = P.s0[i] + P.gr[i] * age;
        a = P.a0[i] * (1 - u) * U.sstep(0, 0.12, age);
        blur = 0.05;
      } else {
        size = P.s0[i] + P.gr[i] * Math.pow(age, 0.9);
        a = P.a0[i] * (age < 0.06 ? age / 0.06 : 1) * (1.0 - 0.07 * age);
        if (a < 0.45) a = 0.45;
        blur = 0.075;
      }
      const d = size * F * iz;
      let st = 1 + sp * blur / d;
      if (st > 3.2) st = 3.2;
      const c = svx / sp, s = svy / sp;
      const w = d * st, h = P.sd[i] > 0.5 ? d : -d;
      ctx.setTransform(c * w, s * w, -s * h, c * h, cx + F * xc * iz, hy - F * dy * iz);
      ctx.globalAlpha = a;
      ctx.drawImage(spr[(P.sd[i] * 97 % 1 * NV) | 0], -0.5, -0.5, 1, 1);
    }
  };

  /* 水煙を低解像度バッファへ */
  Water.prototype.drawMist = function (ctx, cam, ms, SPR) {
    const F = cam.F * ms, cx = cam.cx * ms, hy = cam.hy * ms;
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const M = this.mist;
    for (let i = 0; i < M.n; i++) {
      const dx = M.x[i] - px, dz = M.z[i] - pz;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      if (zc < 60) continue;
      const age = M.age[i], u = age / M.life[i];
      const d = (M.s0[i] + M.gr[i] * Math.pow(age, 0.92) * 1.25) * F / zc;
      const a = M.a0[i] * U.sstep(0, 1.3, age) * (1 - U.sstep(0.5, 1, u));
      const rot = M.sd[i] * 6.283 + age * (M.sd[i] - 0.5) * 0.25;
      const c = Math.cos(rot) * d, s = Math.sin(rot) * d;
      ctx.setTransform(c, s, -s, c, cx + F * xc / zc, hy - F * (M.y[i] - py) / zc);
      ctx.globalAlpha = a;
      ctx.drawImage(SPR.mist[(M.sd[i] * 4) | 0], -0.5, -0.5, 1, 1);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  };

  /* 光る水滴を等倍キャンバスへ（小さな矩形なので軽い） */
  Water.prototype.drawDrops = function (ctx, cam) {
    const F = cam.F, cx = cam.cx, hy = cam.hy;
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const D = this.drop;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < D.n; i++) {
      const dx = D.x[i] - px, dz = D.z[i] - pz;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      const u = D.age[i] / D.life[i];
      const tw = 0.55 + 0.45 * Math.sin(D.age[i] * 31 + D.sd[i] * 50);       // きらめき
      ctx.globalAlpha = D.a0[i] * (1 - u) * tw;
      const d = Math.max(1.2, D.s0[i] * F / zc * 1.6);
      ctx.fillRect(cx + F * xc / zc - d * 0.5, hy - F * (D.y[i] - py) / zc - d * 0.5, d, d);
    }
    ctx.globalAlpha = 1;
  };

  g.Water = Water;
})(window);
