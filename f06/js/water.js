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
    this.lv = f();           // この粒が落ちる水面の高さ（減勢池・滝つぼ）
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
    this.lv[i] = this.lv[j];
    this.kind[i] = this.kind[j];
  };

  function Water() {
    this.jet = new Pool(1450);
    this.veil = new Pool(460);
    this.splash = new Pool(420);
    this.foam = new Pool(360);
    this.mist = new Pool(470);
    this.drop = new Pool(460);
    this.accF = [0, 0, 0]; this.accFs = [0, 0, 0];
    this.accB = [0, 0]; this.accC = [0, 0]; this.accS = [0, 0];
    this.accMist = 0;
    this.impact = 0;         // 着水の強さ 0..1（なめらか）
    this.landed = 0;
    this.flow = 0;           // 放水口での流れ 0..1
    this.t = 0;
    this.wind = [-0.55, 0.2, -0.7];
    this.bb = [0, 0, 0, 0];      // 直近の描画で触った範囲（バッファ座標）
  }

  Water.prototype.active = function () {
    return this.jet.n + this.veil.n + this.splash.n + this.foam.n + this.mist.n + this.drop.n > 0;
  };

  /* 放水口 k から 1 粒 */
  Water.prototype._emit = function (k, gate, kind, sub) {
    const core = kind === 1;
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
    P.age[i] = sub; P.sd[i] = rnd(); P.ln[i] = lane; P.lv[i] = S.POOL;
    const edge = Math.abs(uo) / 5.3;
    if (core) {
      P.kind[i] = 1;
      P.life[i] = 0.8 + 0.6 * rnd();
      P.s0[i] = (2.5 + 2.6 * gate) * (0.8 + 0.4 * rnd());
      P.gr[i] = 2.4 + rnd();
      P.k[i] = 0.004 + 0.003 * rnd();
      P.a0[i] = 1;
    } else if (kind === 2) {
      // 水の筋：重い塊ほど抵抗が小さく、先行して落ちる
      P.kind[i] = 2;
      P.life[i] = 10;
      P.s0[i] = (0.9 + 1.3 * gate) * (0.7 + 0.6 * rnd());
      P.gr[i] = 0.5 + 0.5 * rnd();
      P.k[i] = 0.0026 + 0.003 * rnd();
      P.a0[i] = 0.55 + 0.4 * rnd();
    } else {
      P.kind[i] = 0;
      P.life[i] = 10;
      P.s0[i] = (3.2 + 3.8 * gate) * (0.8 + 0.4 * rnd());
      P.gr[i] = 3.0 + 1.9 * rnd();
      P.k[i] = 0.0042 + 0.004 * rnd() + 0.0035 * edge * edge;
      P.a0[i] = 0.80 + 0.20 * rnd();
    }
  };

  /* 段差 k の落ち口から滝の粒を出す。f: 滝の強さ（満水 1） */
  const HD = [0, 0];
  Water.prototype.emitFall = function (k, f, q, dt) {
    const dr = S.DROPS[k];
    const fk = f > 1.2 ? 1.2 : f;
    this.accF[k] += 36 * q * (0.25 + 0.75 * fk) * dt;
    this.accFs[k] += 12 * q * (0.3 + 0.7 * fk) * dt;
    if (this.accF[k] < 1 && this.accFs[k] < 1) return;
    const z0 = dr.z + 0.6, x0 = S.riverX(z0), y0 = dr.top + 0.4;
    S.riverHead(z0, HD);
    const hx = HD[0], hz = HD[1], px = -hz, pz = hx;
    const wHalf = 1.8 + 6.4 * Math.sqrt(fk);
    const P = this.jet;
    while (this.accF[k] >= 1 || this.accFs[k] >= 1) {
      const streak = this.accFs[k] >= 1 && (this.accF[k] < 1 || rnd() < 0.3);
      if (streak) this.accFs[k] -= 1; else this.accF[k] -= 1;
      const i = P.add();
      if (i < 0) { this.accF[k] = 0; this.accFs[k] = 0; return; }
      const u = (rnd() + rnd() - 1) * wHalf, sub = rnd() * dt;
      const sp = (4.5 + 3.5 * fk) * (0.85 + 0.3 * rnd());
      P.vx[i] = hx * sp + px * (rnd() - 0.5) * 1.6; P.vy[i] = 0.4 + rnd() * 0.8; P.vz[i] = hz * sp + pz * (rnd() - 0.5) * 1.6;
      P.x[i] = x0 + px * u + P.vx[i] * sub; P.y[i] = y0 + rnd() * 0.7 * fk + P.vy[i] * sub; P.z[i] = z0 + pz * u + P.vz[i] * sub;
      P.age[i] = sub; P.sd[i] = rnd(); P.ln[i] = rnd() * 2 - 1; P.lv[i] = dr.lv; P.life[i] = 10;
      if (streak) {
        P.kind[i] = 2; P.s0[i] = (0.6 + 0.9 * fk) * (0.7 + 0.6 * rnd()); P.gr[i] = 0.35 + 0.35 * rnd();
        P.k[i] = 0.003 + 0.003 * rnd(); P.a0[i] = 0.5 + 0.4 * rnd();
      } else {
        P.kind[i] = 0; P.s0[i] = (1.5 + 2.3 * fk) * (0.8 + 0.4 * rnd()); P.gr[i] = 1.1 + 1.0 * rnd();
        P.k[i] = 0.006 + 0.006 * rnd(); P.a0[i] = 0.78 + 0.2 * rnd();
      }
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

  /* 泡が流れ出ていく先の z（ため池の出口） */
  function zMinOf(lv) {
    if (lv > 0) return S.WEIR_Z + 2;
    for (let k = 0; k < S.DROPS.length - 1; k++) if (Math.abs(S.DROPS[k].lv - lv) < 0.5) return S.DROPS[k].z - 3.6 - S.DROPS[k].len;
    return S.RIVER_Z1 + 20;
  }
  function floorAt(x, z, lv) {
    const vb = S.valleyBase(x, z);
    return vb > lv ? vb : lv;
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
      const rb = 44 * q * (0.40 + 0.60 * gate), rc = 44 * q * (0.45 + 0.55 * gate);
      for (let k = 0; k < 2; k++) {
        this.accB[k] += rb * dt; this.accC[k] += rc * dt;
        this.accS[k] += 20 * q * (0.3 + 0.7 * gate) * dt;
        while (this.accB[k] >= 1) { this.accB[k] -= 1; this._emit(k, gate, 0, rnd() * dt); }
        while (this.accC[k] >= 1) { this.accC[k] -= 1; this._emit(k, gate, 1, rnd() * dt); }
        while (this.accS[k] >= 1) { this.accS[k] -= 1; this._emit(k, gate, 2, rnd() * dt); }
      }
    }

    /* --- 本流 --- */
    let landed = 0;
    for (let i = J.n - 1; i >= 0; i--) {
      integrate(J, i, dt, wx * 0.3, 0, wz * 0.3);
      const age = J.age[i];
      if (J.kind[i] === 1) { if (age > J.life[i]) J.kill(i); continue; }
      if (J.kind[i] === 2) {
        if (age > J.life[i] || (J.y[i] < J.lv[i] + 12 && J.y[i] < floorAt(J.x[i], J.z[i], J.lv[i]) + 1.0)) J.kill(i);
        continue;
      }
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
            V.k[j] = 0.03 + 0.045 * rnd(); V.sd[j] = rnd(); V.ln[j] = J.ln[i]; V.a0[j] = 0.26 + 0.14 * rnd(); V.lv[j] = J.lv[i];
          }
        }
        if (age < 3.0 && rnd() < 0.42 * q * dt) {
          const j = D.add();
          if (j >= 0) {
            const sz = J.s0[i] + J.gr[i] * age;
            D.x[j] = J.x[i] + (rnd() - 0.5) * sz * 0.7; D.y[j] = J.y[i] + (rnd() - 0.3) * sz * 0.5; D.z[j] = J.z[i] + (rnd() - 0.5) * sz * 0.7;
            D.vx[j] = J.vx[i] * (0.8 + 0.3 * rnd()) + (rnd() - 0.5) * 7; D.vy[j] = J.vy[i] + (rnd() - 0.2) * 7; D.vz[j] = J.vz[i] * (0.8 + 0.3 * rnd()) + (rnd() - 0.5) * 7;
            D.age[j] = 0; D.life[j] = 0.7 + 1.1 * rnd(); D.k[j] = 0.012 + 0.012 * rnd(); D.sd[j] = rnd(); D.s0[j] = 0.25 + 0.35 * rnd(); D.a0[j] = 0.9; D.lv[j] = J.lv[i];
          }
        }
      }
      // 着水
      const lv = J.lv[i];
      if (J.y[i] < lv + 12 && J.y[i] < floorAt(J.x[i], J.z[i], lv) + 1.0) {
        const dam = lv > 0;
        if (dam) landed++;
        const x = J.x[i], z = J.z[i], y0 = floorAt(x, z, lv);
        const hitWater = y0 <= lv + 0.01;
        const sc = dam ? 1 : 0.6;
        if (rnd() < 0.75 * q) {
          const j = SP.add();
          if (j >= 0) {
            SP.x[j] = x; SP.y[j] = y0 + 1; SP.z[j] = z;
            SP.vx[j] = (rnd() - 0.5) * 20 + J.vx[i] * 0.15; SP.vy[j] = 8 + 15 * rnd(); SP.vz[j] = J.vz[i] * 0.25 + (rnd() - 0.5) * 16;
            SP.age[j] = 0; SP.life[j] = 1.4 + 1.2 * rnd(); SP.s0[j] = 5 + 4 * rnd(); SP.gr[j] = 6 + 4 * rnd();
            SP.k[j] = 0.018 + 0.02 * rnd(); SP.sd[j] = rnd(); SP.ln[j] = rnd() * 2 - 1; SP.a0[j] = 0.72; SP.lv[j] = lv;
            if (!dam) { SP.s0[j] *= 0.6; SP.gr[j] *= 0.6; SP.vy[j] *= 0.7; }
          }
        }
        if (hitWater && rnd() < 0.42 * q) {
          const j = FO.add();
          if (j >= 0) {
            const a = rnd() * 6.283, s = 3 + 5 * rnd();
            FO.x[j] = x; FO.y[j] = lv + 0.2; FO.z[j] = z; FO.lv[j] = lv;
            FO.k[j] = zMinOf(lv);
            FO.vx[j] = Math.cos(a) * s; FO.vy[j] = 0; FO.vz[j] = Math.sin(a) * s - 4.5;
            FO.age[j] = 0; FO.life[j] = 5 + 5 * rnd(); FO.s0[j] = 7 + 6 * rnd(); FO.gr[j] = 1.8 + 1.4 * rnd();
            FO.sd[j] = rnd(); FO.a0[j] = 0.62 + 0.25 * rnd();
            if (!dam) { FO.s0[j] *= 0.75; FO.gr[j] *= 0.8; }
          }
        }
        if (rnd() < 0.16 * q * sc) this._mist(x, y0 + 3, z, (rnd() - 0.5) * 16, 2 + 7 * rnd(), -2 + (rnd() - 0.5) * 16, dam ? 1.0 : 0.85, 0, lv);
        if (rnd() < 0.07 * q * (dam ? 1 : 1.3)) this._mist(x, y0 + 6, z, (rnd() - 0.5) * 18, 5 + 7 * rnd(), -1 + (rnd() - 0.5) * 18, dam ? 1.0 : 0.9, 1, lv);
        J.kill(i);
        continue;
      }
      if (age > J.life[i]) J.kill(i);
    }
    this.landed += (landed / Math.max(dt, 1e-3) / (88 * q + 1) - this.landed) * Math.min(1, dt * 3);
    this.impact += (Math.min(1, this.landed) - this.impact) * Math.min(1, dt * 1.5);

    // 本流の途中からも霧が剥がれる
    if (J.n > 20) {
      this.accMist += 5 * q * this.flow * dt;
      while (this.accMist >= 1) {
        this.accMist -= 1;
        const i = (rnd() * J.n) | 0;
        if (J.kind[i] === 0 && J.age[i] > 0.6) this._mist(J.x[i], J.y[i], J.z[i], J.vx[i] * 0.25 + (rnd() - 0.5) * 6, J.vy[i] * 0.2 + 1, J.vz[i] * 0.25 + (rnd() - 0.5) * 6, 0.8, rnd() < 0.5 ? 1 : 0, J.lv[i]);
      }
    }

    /* --- しぶきの幕 --- */
    for (let i = V.n - 1; i >= 0; i--) {
      integrate(V, i, dt, wx, 0, wz);
      if (V.age[i] > V.life[i]) { V.kill(i); continue; }
      if (V.y[i] < V.lv[i] + 12 && V.y[i] < floorAt(V.x[i], V.z[i], V.lv[i])) {
        if (rnd() < 0.10 * q) this._mist(V.x[i], V.y[i] + 4, V.z[i], (rnd() - 0.5) * 6, 1 + 3 * rnd(), (rnd() - 0.5) * 6, 0.8, 0, V.lv[i]);
        V.kill(i);
      }
    }
    /* --- はね --- */
    for (let i = SP.n - 1; i >= 0; i--) {
      integrate(SP, i, dt, wx, 0, wz);
      if (SP.age[i] > SP.life[i] || SP.y[i] < SP.lv[i] - 1) SP.kill(i);
    }
    /* --- 泡（水面を広がりながら下流へ） --- */
    const dmp = Math.exp(-dt * 0.9);
    for (let i = FO.n - 1; i >= 0; i--) {
      FO.vx[i] *= dmp; FO.vz[i] = (FO.vz[i] + 4.6) * dmp - 4.6;
      const lv = FO.lv[i];
      if (lv < 0) {
        // 滝つぼ・淵の泡は川の中心へ寄りながら下る
        FO.vx[i] += ((S.riverX(FO.z[i]) - FO.x[i]) * 0.25 - FO.vx[i]) * Math.min(1, dt * 0.6);
      }
      FO.x[i] += FO.vx[i] * dt; FO.z[i] += FO.vz[i] * dt;
      FO.age[i] += dt;
      if (FO.age[i] > FO.life[i] || FO.z[i] < FO.k[i] || S.valleyBase(FO.x[i], FO.z[i]) > lv + (lv > 0 ? 3 : 0.8)) FO.kill(i);
      else if (lv < -90) { const l2 = S.riverLv(FO.z[i]); if (l2 === l2) FO.y[i] = l2 + 0.2; }
    }
    /* --- 水滴 --- */
    for (let i = D.n - 1; i >= 0; i--) {
      integrate(D, i, dt, wx, 0, wz);
      if (D.age[i] > D.life[i] || D.y[i] < D.lv[i]) D.kill(i);
    }
    /* --- 水煙：空気に乗って漂い、ゆっくり昇って消える --- */
    for (let i = M.n - 1; i >= 0; i--) {
      const age = M.age[i] + dt;
      M.age[i] = age;
      if (age > M.life[i]) { M.kill(i); continue; }
      const sd = M.sd[i] * 40;
      const rise = M.k[i] * Math.exp(-age / (M.kind[i] ? 11 : 5.5)) + 0.35;
      const sp = M.kind[i] ? 2.6 : 1.6;
      const tx = wx + (M.sd[i] - 0.5) * (M.kind[i] ? 7.5 : 3.0) * Math.exp(-age / 9) + sp * Math.sin(t * 0.61 + sd) + 0.9 * Math.sin(t * 1.3 + sd * 1.7);
      const ty = wy + rise + 0.9 * Math.sin(t * 0.83 + sd * 2.3);
      const tz = wz + 1.4 * Math.cos(t * 0.57 + sd * 1.3);
      const f = Math.min(1, dt * 1.1);
      M.vx[i] += (tx - M.vx[i]) * f; M.vy[i] += (ty - M.vy[i]) * f; M.vz[i] += (tz - M.vz[i]) * f;
      M.x[i] += M.vx[i] * dt; M.y[i] += M.vy[i] * dt; M.z[i] += M.vz[i] * dt;
      // 地面より下へは潜らない
      const fl = M.lv[i] + 4;
      if (M.y[i] < fl) { M.y[i] = fl; if (M.vy[i] < 0) M.vy[i] = 0; }
    }
  };

  /* thin=0: 着水点まわりの濃い水煙 / thin=1: 高く昇って広がる薄い霧（虹はここに出る） */
  Water.prototype._mist = function (x, y, z, vx, vy, vz, amt, thin, lv) {
    const M = this.mist, j = M.add();
    if (j < 0) return;
    M.x[j] = x; M.y[j] = y; M.z[j] = z; M.vx[j] = vx; M.vy[j] = vy; M.vz[j] = vz;
    M.age[j] = 0; M.sd[j] = rnd(); M.kind[j] = thin; M.lv[j] = lv;
    if (thin) {
      M.life[j] = 15 + 9 * rnd(); M.s0[j] = 22 + 15 * rnd(); M.gr[j] = 3.6 + 2.0 * rnd();
      M.a0[j] = (0.085 + 0.06 * rnd()) * amt; M.k[j] = 3.8 + 2.6 * rnd();          // k: 上昇の強さ
    } else {
      M.life[j] = 8 + 5 * rnd(); M.s0[j] = 15 + 11 * rnd(); M.gr[j] = 2.8 + 1.6 * rnd();
      M.a0[j] = (0.13 + 0.11 * rnd()) * amt; M.k[j] = 2.2 + 1.0 * rnd();
    }
  };

  /* 霧の総量（虹や音のきっかけに使う） */
  Water.prototype.mistAmount = function () { return this.mist.n / this.mist.cap; };

  /* ---------- 描画 ---------- */
  /* 本流・幕・はね・泡を fx バッファ（等倍の fs 倍）へ */
  Water.prototype.drawFx = function (ctx, cam, fs, SPR) {
    const F = cam.F * fs, cx = cam.cx * fs, hy = cam.hy * fs;
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const NV = SPR.NV;
    const bb = this.bb;
    const BW = cam.W * fs, BH = cam.H * fs;
    bb[0] = 1e9; bb[1] = 1e9; bb[2] = -1e9; bb[3] = -1e9;

    // 泡（水面に寝ている。見下ろし角ぶん縦につぶす）
    const FO = this.foam;
    for (let i = 0; i < FO.n; i++) {
      const dx = FO.x[i] - px, dz = FO.z[i] - pz;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      const age = FO.age[i], u = age / FO.life[i];
      const d = (FO.s0[i] + FO.gr[i] * age) * F / zc;
      const a = FO.a0[i] * U.sstep(0, 0.5, age) * (1 - u) * (1 - u * 0.5);
      const sq = (py - FO.y[i]) / zc;                     // 俯角の tan → 縦のつぶれ
      const fxp = cx + F * xc / zc, fyp = hy - F * (FO.y[i] - py) / zc;
      if (fxp + d < 0 || fyp + d < 0 || fxp - d > BW || fyp - d > BH || a < 0.01) continue;
      if (fxp - d < bb[0]) bb[0] = fxp - d; if (fxp + d > bb[2]) bb[2] = fxp + d;
      if (fyp - d < bb[1]) bb[1] = fyp - d; if (fyp + d > bb[3]) bb[3] = fyp + d;
      ctx.setTransform(d, 0, 0, d * (0.25 + sq * 0.6), fxp, fyp);
      ctx.globalAlpha = a;
      ctx.drawImage(SPR.foam[(FO.sd[i] * NV) | 0], -0.5, -0.5, 1, 1);
    }

    this._drawAligned(ctx, this.veil, SPR.veil, NV, F, cx, hy, cam, 0);
    this._drawAligned(ctx, this.jet, SPR.shade, NV, F, cx, hy, cam, 1);     // 下側（陰）
    this._drawAligned(ctx, this.jet, SPR.white, NV, F, cx, hy, cam, 2);     // 上側（日なた）
    this._drawAligned(ctx, this.jet, SPR.streak, NV, F, cx, hy, cam, 5);    // 水の筋
    this._drawAligned(ctx, this.jet, SPR.white, NV, F, cx, hy, cam, 3);     // 芯
    this._drawAligned(ctx, this.splash, SPR.white, NV, F, cx, hy, cam, 4);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  };

  /* 速度方向へ引き伸ばして描く。mode: 0 幕, 1 本流の陰, 2 本流の光, 3 芯, 4 はね */
  Water.prototype._drawAligned = function (ctx, P, spr, NV, F, cx, hy, cam, mode) {
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const bb = this.bb, BW = F / cam.F * cam.W, BH = F / cam.F * cam.H;
    for (let i = 0; i < P.n; i++) {
      const kind = P.kind[i], ln = P.ln[i];
      if (mode === 1) { if (kind !== 0 || ln >= 0.0) continue; }
      else if (mode === 2) { if (kind !== 0 || ln < 0.0) continue; }
      else if (mode === 3) { if (kind !== 1) continue; }
      else if (mode === 5) { if (kind !== 2) continue; }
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
      } else if (mode === 5) {
        size = P.s0[i] + P.gr[i] * age;
        a = P.a0[i] * (age < 0.1 ? age / 0.1 : 1) * (1.0 - 0.08 * age);
        blur = 0.34;
      } else {
        size = P.s0[i] + P.gr[i] * Math.pow(age, 0.9);
        a = P.a0[i] * (age < 0.06 ? age / 0.06 : 1) * (1.0 - 0.085 * age);
        if (a < 0.4) a = 0.4;
        blur = 0.11;
      }
      const d = size * F * iz;
      let st = 1 + sp * blur / d;
      if (mode === 5) { if (st > 9) st = 9; } else if (st > 3.2) st = 3.2;
      const c = svx / sp, s = svy / sp;
      const w = d * st, h = P.sd[i] > 0.5 ? d : -d;
      const sxp = cx + F * xc * iz, syp = hy - F * dy * iz, ext = w * 0.75;
      if (sxp + ext < 0 || syp + ext < 0 || sxp - ext > BW || syp - ext > BH || a < 0.008) continue;
      if (sxp - ext < bb[0]) bb[0] = sxp - ext; if (sxp + ext > bb[2]) bb[2] = sxp + ext;
      if (syp - ext < bb[1]) bb[1] = syp - ext; if (syp + ext > bb[3]) bb[3] = syp + ext;
      ctx.setTransform(c * w, s * w, -s * h, c * h, sxp, syp);
      ctx.globalAlpha = a;
      ctx.drawImage(spr[(P.sd[i] * 97 % 1 * NV) | 0], -0.5, -0.5, 1, 1);
    }
  };

  /* 落水が壁に落とす影（太陽方向へ粒を壁面まで延ばした位置に、淡い暗がりを重ねる） */
  Water.prototype.drawShadows = function (ctx, cam, SPR) {
    const J = this.jet;
    const F = cam.F, cx = cam.cx, hy = cam.hy;
    const dx = -S.Lx, dy = -S.Ly, dz = -S.Lz, a = dx * dx + dz * dz;
    for (let i = 0; i < J.n; i += 2) {
      const kind = J.kind[i], age = J.age[i];
      if (kind === 2 || age > (kind === 1 ? 1.0 : 2.0)) continue;
      const x = J.x[i], y = J.y[i], z = J.z[i];
      let r = 236, s = 0, ys = 0;
      for (let it = 0; it < 2; it++) {
        const b = 2 * (x * dx + z * dz), c = x * x + z * z - r * r;
        const disc = b * b - 4 * a * c;
        if (disc < 0) { s = -1; break; }
        s = (-b + Math.sqrt(disc)) / (2 * a);
        ys = y + dy * s;
        r = S.faceR(ys < 0 ? 0 : ys);
      }
      if (s <= 0 || ys < 6) continue;
      const xs = x + dx * s, zs = z + dz * s;
      const ex = xs - cam.px, ez = zs - cam.pz;
      const zc = ex * cam.fx + ez * cam.fz, xc = ex * cam.rx + ez * cam.rz;
      const d = (J.s0[i] + J.gr[i] * age) * 1.35 * F / zc;
      const u = age / (kind === 1 ? 1.0 : 2.0);
      ctx.globalAlpha = 0.15 * (1 - u * u) * (age < 0.1 ? age / 0.1 : 1);
      ctx.drawImage(SPR.shadow[i & 3], cx + F * xc / zc - d * 0.5, hy - F * (ys - cam.py) / zc - d * 1.1, d, d * 2.2);
    }
    ctx.globalAlpha = 1;
  };

  /* 水煙を低解像度バッファへ */
  Water.prototype.drawMist = function (ctx, cam, ms, SPR) {
    const F = cam.F * ms, cx = cam.cx * ms, hy = cam.hy * ms;
    const px = cam.px, py = cam.py, pz = cam.pz, fx = cam.fx, fz = cam.fz, rx = cam.rx, rz = cam.rz;
    const M = this.mist;
    const BW = cam.W * ms, BH = cam.H * ms;
    const bb = this.bbM || (this.bbM = [0, 0, 0, 0]);
    bb[0] = 1e9; bb[1] = 1e9; bb[2] = -1e9; bb[3] = -1e9;
    for (let i = 0; i < M.n; i++) {
      const dx = M.x[i] - px, dz = M.z[i] - pz;
      const zc = dx * fx + dz * fz, xc = dx * rx + dz * rz;
      if (zc < 60) continue;
      const age = M.age[i], u = age / M.life[i];
      const d = (M.s0[i] + M.gr[i] * Math.pow(age, 0.92) * 1.25) * F / zc;
      const a = M.a0[i] * U.sstep(0, 1.3, age) * (1 - U.sstep(0.5, 1, u));
      const rot = M.sd[i] * 6.283 + age * (M.sd[i] - 0.5) * 0.25;
      const c = Math.cos(rot) * d, s = Math.sin(rot) * d;
      const mxp = cx + F * xc / zc, myp = hy - F * (M.y[i] - py) / zc, ext = d * 0.72;
      if (mxp + ext < 0 || myp + ext < 0 || mxp - ext > BW || myp - ext > BH || a < 0.004) continue;
      if (mxp - ext < bb[0]) bb[0] = mxp - ext; if (mxp + ext > bb[2]) bb[2] = mxp + ext;
      if (myp - ext < bb[1]) bb[1] = myp - ext; if (myp + ext > bb[3]) bb[3] = myp + ext;
      ctx.setTransform(c, s, -s, c, mxp, myp);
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
      if ((i & 1) && F < 1.5 * zc) continue;      // 引いて見ている時は、点にしかならない滴を半分に
      ctx.fillRect(cx + F * xc / zc - d * 0.5, hy - F * (D.y[i] - py) / zc - d * 0.5, d, d);
    }
    ctx.globalAlpha = 1;
  };

  g.Water = Water;
})(window);
