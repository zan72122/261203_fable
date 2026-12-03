/* f05 — 除雪車と、切りひらいた道(雪の壁)。
   ・経路: 画面の左から家の妻面の前を通り、戸の前から小道へ曲がって手前へ(奥から手前へ一方向)
   ・溝 : 除雪車が進んだぶんを、地面の絵(ground.work)へ描きこむ = 毎フレームの負担は増えない
          雪面より下は「切った口」を通してしか見えないので、新しく切った口の中に、そこから見える
          奥の床(踏み固めた雪とキャタピラの跡)・内側の壁(層のすじ)を描き、口の外に投げた雪の山と縁を描く
   ・溝の深さは、その場所に積もった量で決まる(たくさん積もらせた所ほど高い雪の壁)
   ・溝の中のもの(除雪車・家の子)は、雪面より下を切り抜いて隠す(手前の口から見える所は見せる)   */
(function () {
  'use strict';
  const S = window.S,
    L = S.L;
  const { clamp, lerp, sstep } = S;
  const G = () => S.Grid;

  const HW = 1.15; // 溝の半幅(m)
  const Z_END = 1.5; // ここまで来たら画面の外

  // ---- 経路 X(Z) ----------------------------------------------------------
  // 妻面の前(家ローカル w=-10)を通る直線 → 戸の前で小道へなめらかにつなぐ
  let gate = null; // 戸の前の点
  let zStart = 32.5;
  function lineX(z) {
    return gate[0] + ((z - gate[1]) * Math.cos(L.house.th)) / -Math.sin(L.house.th);
  }
  function routeX(z) {
    const k = sstep(24.4, 21.4, z);
    return lerp(lineX(z), L.pathX(Math.min(z, L.pathZ1)), k);
  }
  function heading(z, out) {
    const d = 0.05;
    const hx = routeX(z - d) - routeX(z + d),
      hz = -2 * d;
    const l = Math.hypot(hx, hz);
    out[0] = hx / l;
    out[1] = hz / l;
  }
  function setupRoute() {
    gate = L.houseW(1.6, 0, -10.0);
    gate = [gate[0], gate[2]];
    const s0 = L.houseW(-8.6, 0, -10.0);
    zStart = s0[2];
  }

  // ---- 状態 ------------------------------------------------------------
  const P = (S.Plow = {});
  let ground = null;
  let on = false,
    t = 0,
    z = 0, // 除雪車の先頭の位置(経路の Z)
    out = false,
    lastCut = 0,
    horn = 0,
    wave = 0,
    throwSide = -1;
  const slices = []; // 切った溝のひとかけら(奥から順)
  let painted = 0;
  const hv = [0, 0];

  // 子ども
  const kid = { on: false, z: 0, t: 0, alpha: 0, wave: 0, stepAcc: 0, foot: 0, stopZ: 10.6, done: false };
  const prints = []; // 描きこみ待ちの足あと
  // 投げた雪
  const MAXP = 320;
  const pp = { n: 0, x: new Float32Array(MAXP), y: new Float32Array(MAXP), z: new Float32Array(MAXP), vx: new Float32Array(MAXP), vy: new Float32Array(MAXP), vz: new Float32Array(MAXP), s: new Float32Array(MAXP) };
  let emitAcc = 0;
  let hitBox = null,
    kidBox = null;

  P.reset = function () {
    on = false;
    t = 0;
    out = false;
    slices.length = 0;
    painted = 0;
    prints.length = 0;
    pp.n = 0;
    kid.on = false;
    kid.done = false;
    kid.alpha = 0;
    kid.wave = 0;
    horn = 0;
    wave = 0;
    hitBox = kidBox = null;
  };
  P.begin = function (groundLayer) {
    ground = groundLayer;
    setupRoute();
    P.reset();
    on = true;
    z = zStart;
    lastCut = zStart + 0.01;
  };
  P.active = () => on;
  P.moving = () => on && !out && t > 2.4;
  P.done = () => on && out;
  // 進み具合 0..1(雪の降り方を弱めるのに使う)
  P.prog = () => (on ? clamp((zStart - z) / (zStart - Z_END), 0, 1) : 0);
  P.zFront = () => z;

  function depthAt(zz) {
    const X = routeX(zz);
    const p = S.P(X, 0, zz);
    const v = G().at(p[0], Math.min(995, p[1]));
    return clamp(S.depthOf(v), 0.32, S.DMAX);
  }

  // ---- 溝を切る --------------------------------------------------------
  // 見え方の考え方: 雪面(Y=0)より下は、溝の口(切った所)を通してしか見えない。
  // 新しく切った口の中に、そこから見える奥の床と壁を描く(床と内側の壁はたがいに隠しあわない)
  const LX = -0.55,
    LZ = -0.56; // 光の来る向き(水平成分)
  function makeSlice(zz) {
    heading(zz, hv);
    const cx = routeX(zz);
    const nx = -hv[1],
      nz = hv[0]; // 進む向きの右手
    const D = depthAt(zz) * (1 + 0.04 * Math.sin(zz * 2.3));
    const e1 = [cx + nx * HW, zz + nz * HW],
      e2 = [cx - nx * HW, zz - nz * HW];
    const s = { z: zz, cx, nx, nz, D, e1, e2, side: throwSide >= 0 ? 1 : -1 };
    s.T1 = S.P(e1[0], 0, e1[1]);
    s.T2 = S.P(e2[0], 0, e2[1]);
    s.B1 = S.P(e1[0], -D, e1[1]);
    s.B2 = S.P(e2[0], -D, e2[1]);
    // キャタピラの跡
    const tr = (o) => S.P(cx + nx * o, -D, zz + nz * o);
    s.K1a = tr(0.98);
    s.K1b = tr(0.62);
    s.K2a = tr(-0.62);
    s.K2b = tr(-0.98);
    // 壁の層(つもった順のすじ)
    s.S1 = [];
    s.S2 = [];
    for (const f of [0.24, 0.5, 0.74]) {
      const yy = -D * (f + 0.035 * Math.sin(zz * 1.3 + f * 9));
      s.S1.push(S.P(e1[0], yy, e1[1]));
      s.S2.push(S.P(e2[0], yy, e2[1]));
    }
    // 内側の壁がこちらを向いているか、日の当たり方
    s.f1 = -nx * (0 - e1[0]) + -nz * (0 - e1[1]) > 0;
    s.f2 = nx * (0 - e2[0]) + nz * (0 - e2[1]) > 0;
    s.l1 = -nx * LX - nz * LZ;
    s.l2 = nx * LX + nz * LZ;
    // 投げた雪の山(投げる側の縁に)
    const sg = s.side,
      e = sg > 0 ? e1 : e2;
    const hgt = 0.16 + 0.26 * clamp(D / 1.2, 0, 1) + 0.05 * Math.sin(zz * 4.7);
    s.M = S.P(e[0] + nx * sg * 0.6, hgt, e[1] + nz * sg * 0.6);
    s.Mb = S.P(e[0] + nx * sg * 1.5, 0, e[1] + nz * sg * 1.5);
    return s;
  }
  const ppm = (zz) => S.F / Math.max(0.5, zz);
  function haze(zz) {
    return sstep(6, 34, zz);
  }
  const C_FLOOR = [182, 194, 213],
    C_TREAD = [166, 179, 201],
    C_FAR = [212, 219, 231],
    C_SH = [150, 168, 202],
    C_LIT = [230, 236, 245];
  function wallCol(l, hz) {
    const t = clamp(0.5 + 0.75 * l, 0, 1);
    return S.css(S.mix3(S.mix3(C_SH, C_LIT, t), C_FAR, hz * 0.8));
  }
  // slices[a..b] の 2 本の点列で囲んだ帯
  function strip(c, a, b, k1, k2) {
    c.moveTo(slices[a][k1][0], slices[a][k1][1]);
    for (let i = a + 1; i <= b; i++) c.lineTo(slices[i][k1][0], slices[i][k1][1]);
    for (let i = b; i >= a; i--) c.lineTo(slices[i][k2][0], slices[i][k2][1]);
    c.closePath();
  }
  // 口から見える床は、奥のほうが深いともっと先になる → いちばん深い場合で決めておく
  const LOOK = Math.ceil((1.2 * 1.7) / (2.1 * 0.011)) + 6;
  // 新しく切った slices[i0-1..i1] の口に、見える中身を描く
  function paintNew(c, i0, i1) {
    const qN = slices[i1];
    c.save();
    c.beginPath();
    strip(c, i0 - 1, i1, 'T2', 'T1');
    c.clip();
    // 下地(奥の終わりの壁が見えた時のため)
    c.fillStyle = wallCol(0, haze(qN.z));
    c.beginPath();
    strip(c, i0 - 1, i1, 'T2', 'T1');
    c.fill();
    const j0 = Math.max(0, i0 - 1 - LOOK);
    const CH = 12;
    for (let a = j0; a < i1; a += CH) {
      const b = Math.min(i1, a + CH);
      const sm = slices[(a + b) >> 1];
      const hz = haze(sm.z),
        k = ppm(sm.z);
      // 床
      c.fillStyle = S.css(S.mix3(C_FLOOR, C_FAR, hz));
      c.beginPath();
      strip(c, a, b, 'B2', 'B1');
      c.fill();
      // キャタピラの跡
      c.fillStyle = S.css(S.mix3(C_TREAD, C_FAR, hz));
      c.beginPath();
      strip(c, a, b, 'K1a', 'K1b');
      strip(c, a, b, 'K2a', 'K2b');
      c.fill();
      if (k > 16) {
        c.strokeStyle = S.css(S.mix3([142, 156, 182], C_FAR, hz));
        c.lineWidth = Math.max(0.7, 0.05 * k);
        c.beginPath();
        for (let i = a + 1; i <= b; i++) {
          const p = slices[i - 1],
            q = slices[i];
          if (Math.floor(p.z / 0.3) === Math.floor(q.z / 0.3)) continue;
          c.moveTo(q.K1a[0], q.K1a[1]);
          c.lineTo(q.K1b[0], q.K1b[1]);
          c.moveTo(q.K2a[0], q.K2a[1]);
          c.lineTo(q.K2b[0], q.K2b[1]);
        }
        c.stroke();
      }
      // 内側の壁(右・左)
      for (const sd of [1, 2]) {
        const T = sd === 1 ? 'T1' : 'T2',
          B = sd === 1 ? 'B1' : 'B2',
          fk = sd === 1 ? 'f1' : 'f2',
          lk = sd === 1 ? 'l1' : 'l2',
          SK = sd === 1 ? 'S1' : 'S2';
        let any = false,
          lsum = 0,
          ln = 0;
        c.beginPath();
        for (let i = a + 1; i <= b; i++) {
          const p = slices[i - 1],
            q = slices[i];
          if (!q[fk]) continue;
          any = true;
          lsum += q[lk];
          ln++;
          c.moveTo(p[T][0], p[T][1]);
          c.lineTo(q[T][0], q[T][1]);
          c.lineTo(q[B][0], q[B][1]);
          c.lineTo(p[B][0], p[B][1]);
          c.closePath();
        }
        if (!any) continue;
        c.fillStyle = wallCol(lsum / ln, hz);
        c.fill();
        if (k < 8) continue;
        // 層のすじと、切り口の下の陰
        c.strokeStyle = 'rgba(120,142,182,' + (0.3 - 0.2 * hz) + ')';
        c.lineWidth = Math.max(0.6, 0.022 * k);
        c.beginPath();
        for (let m = 0; m < 3; m++) {
          let pen = false;
          for (let i = a; i <= b; i++) {
            const q = slices[i];
            if (!q[fk]) {
              pen = false;
              continue;
            }
            if (pen) c.lineTo(q[SK][m][0], q[SK][m][1]);
            else c.moveTo(q[SK][m][0], q[SK][m][1]);
            pen = true;
          }
        }
        c.stroke();
      }
    }
    c.restore();
    // 投げた雪の山と、壁の上のまるい縁(口の外にも出る)
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = i0; i <= i1; i++) {
      const p = slices[i - 1],
        q = slices[i];
      if (p.side !== q.side) continue;
      const hz = haze(q.z),
        k = ppm(q.z);
      const E0 = q.side > 0 ? p.T1 : p.T2,
        E1 = q.side > 0 ? q.T1 : q.T2;
      c.fillStyle = S.css(S.mix3([234, 239, 247], [236, 240, 246], hz));
      c.beginPath();
      c.moveTo(E0[0], E0[1]);
      c.lineTo(p.M[0], p.M[1]);
      c.lineTo(p.Mb[0], p.Mb[1]);
      c.lineTo(q.Mb[0], q.Mb[1]);
      c.lineTo(q.M[0], q.M[1]);
      c.lineTo(E1[0], E1[1]);
      c.closePath();
      c.fill();
      // 山の手前側はすこし陰に
      c.fillStyle = 'rgba(150,170,205,' + (0.22 - 0.14 * hz) + ')';
      c.beginPath();
      c.moveTo(p.M[0], p.M[1]);
      c.lineTo(p.Mb[0], p.Mb[1]);
      c.lineTo(q.Mb[0], q.Mb[1]);
      c.lineTo(q.M[0], q.M[1]);
      c.closePath();
      if ((q.side > 0 ? q.f1 : q.f2) === false) c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.92)';
      c.lineWidth = Math.max(0.8, 0.06 * k);
      c.beginPath();
      c.moveTo(p.M[0], p.M[1]);
      c.lineTo(q.M[0], q.M[1]);
      c.stroke();
    }
    c.strokeStyle = 'rgba(250,252,255,0.95)';
    const kN = ppm(qN.z);
    c.lineWidth = Math.max(0.8, 0.08 * kN);
    c.beginPath();
    c.moveTo(slices[i0 - 1].T1[0], slices[i0 - 1].T1[1]);
    for (let i = i0; i <= i1; i++) c.lineTo(slices[i].T1[0], slices[i].T1[1]);
    c.moveTo(slices[i0 - 1].T2[0], slices[i0 - 1].T2[1]);
    for (let i = i0; i <= i1; i++) c.lineTo(slices[i].T2[0], slices[i].T2[1]);
    c.stroke();
    c.lineCap = 'butt';
    c.lineJoin = 'miter';
  }

  // 足あと(溝の床に)
  function paintPrint(c, f) {
    const zz = f.z;
    const k = ppm(zz);
    const p = S.P(f.x, -f.D, zz);
    const rx = Math.max(0.9, 0.085 * k),
      ry = Math.max(0.5, rx * clamp((S.EYE + f.D) / zz, 0.15, 0.8));
    c.save();
    clipOpening(c, z, zz + 0.3);
    c.fillStyle = 'rgba(96,112,148,0.6)';
    c.beginPath();
    c.ellipse(p[0], p[1], rx, ry * 1.6, 0, 0, S.TAU);
    c.fill();
    c.fillStyle = 'rgba(236,240,246,0.55)';
    c.beginPath();
    c.ellipse(p[0], p[1] - ry * 0.9, rx * 0.85, ry * 0.5, 0, 0, S.TAU);
    c.fill();
    c.restore();
  }

  // 溝の口(地面の高さ)を、z0(手前)から z1(奥)まで切り抜きに加える
  function addOpening(c, z0, z1) {
    let i0 = -1,
      i1 = -1;
    for (let i = 0; i < slices.length; i++) {
      const s = slices[i];
      if (s.z <= z1 && i0 < 0) i0 = i;
      if (s.z >= z0) i1 = i;
    }
    if (i0 < 0 || i1 <= i0) return 0;
    strip(c, i0, i1, 'T2', 'T1');
    // 向き(ほかの形と合わせて「足す」ため。逆向きだと重なりが穴になる)
    let a = 0;
    const ring = [];
    for (let i = i0; i <= i1; i++) ring.push(slices[i].T2);
    for (let i = i1; i >= i0; i--) ring.push(slices[i].T1);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a >= 0 ? 1 : -1;
  }
  function clipOpening(c, z0, z1) {
    c.beginPath();
    if (!addOpening(c, z0, z1)) c.rect(0, 0, 0, 0);
    c.clip();
  }

  P.flush = function () {
    if (!ground) return;
    const n = slices.length;
    if (painted >= n && !prints.length) return;
    const c = ground.work.ctx;
    const gs = ground.scale;
    c.setTransform(gs, 0, 0, gs, -ground.bbox.x * gs, -ground.bbox.y * gs);
    if (painted < n) {
      const i0 = Math.max(1, painted);
      if (n - 1 >= i0) paintNew(c, i0, n - 1);
      painted = n;
    }
    for (const f of prints) paintPrint(c, f);
    prints.length = 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
  };

  // ---- 進む ------------------------------------------------------------
  function speedAt(zz) {
    // 家の前は速め、小道ではゆっくり。最後は画面の外へ
    return lerp(1.5, 1.0, sstep(25.5, 22.5, zz)) + 0.9 * sstep(6.5, 2.5, zz);
  }
  P.update = function (dt, st, fingers) {
    if (!on) return;
    t += dt;
    horn = Math.max(0, horn - dt);
    wave = Math.max(0, wave - dt);
    if (!out) {
      if (t > 2.4) {
        heading(z, hv);
        z -= speedAt(z) * Math.abs(hv[1]) * dt;
        // 投げる向き: 家の前では手前へ、小道では右の畑へ
        const want = z > 22.8 ? -1 : 1;
        throwSide += clamp(want - throwSide, -dt * 1.2, dt * 1.2);
        while (lastCut - z > Math.max(0.035, 0.011 * z)) {
          lastCut -= Math.max(0.035, 0.011 * lastCut);
          const s = makeSlice(lastCut);
          s.side = throwSide >= 0 ? 1 : -1;
          slices.push(s);
        }
        emitAcc += dt * 130;
      }
      if (z < Z_END) out = true;
    }
    // 投げた雪
    if (!out && t > 2.4) {
      const E = spout();
      while (emitAcc >= 1 && pp.n < MAXP) {
        emitAcc -= 1;
        const i = pp.n++;
        const sd = E.dir;
        const sp = 3.2 + Math.random() * 1.6;
        pp.x[i] = E.p[0];
        pp.y[i] = E.p[1];
        pp.z[i] = E.p[2];
        pp.vx[i] = sd[0] * sp + (Math.random() - 0.5) * 0.7 + hv[0] * 0.4;
        pp.vz[i] = sd[1] * sp + (Math.random() - 0.5) * 0.7 + hv[1] * 0.4;
        pp.vy[i] = 2.6 + Math.random() * 1.4;
        pp.s[i] = 0.025 + Math.random() * 0.05;
      }
    }
    for (let i = 0; i < pp.n; i++) {
      pp.vy[i] -= 7.5 * dt;
      pp.x[i] += pp.vx[i] * dt;
      pp.y[i] += pp.vy[i] * dt;
      pp.z[i] += pp.vz[i] * dt;
      if (pp.y[i] < 0.05 && pp.vy[i] < 0) {
        const j = --pp.n;
        pp.x[i] = pp.x[j];
        pp.y[i] = pp.y[j];
        pp.z[i] = pp.z[j];
        pp.vx[i] = pp.vx[j];
        pp.vy[i] = pp.vy[j];
        pp.vz[i] = pp.vz[j];
        pp.s[i] = pp.s[j];
        i--;
      }
    }
    // 家の子: 除雪車が小道を半分ほど進んだら、戸から出てくる
    if (!kid.on && !kid.done && (z < 17 || out)) {
      kid.on = true;
      kid.z = gate[1] + 0.2;
      kid.t = 0;
      kid.stepAcc = 0;
    }
    if (kid.on) {
      kid.t += dt;
      kid.alpha = Math.min(1, kid.alpha + dt / 0.8);
      kid.wave = Math.max(0, kid.wave - dt);
      const ahead = out ? -99 : z + 4.2; // 除雪車に近づきすぎない
      if (kid.z > kid.stopZ && kid.z > ahead) {
        heading(kid.z, hv);
        const v = 0.95 * Math.abs(hv[1]) * dt;
        kid.z -= v;
        kid.walking = true;
        kid.stepAcc += 0.95 * dt;
        if (kid.stepAcc > 0.34) {
          kid.stepAcc -= 0.34;
          kid.foot ^= 1;
          const nx = -hv[1],
            nz = hv[0];
          const sd = kid.foot ? 0.11 : -0.11;
          const zz = kid.z + nz * sd;
          prints.push({ x: routeX(kid.z) + nx * sd, z: zz, D: depthAtSlice(kid.z) });
          if (S.Audio) S.Audio.cue('step');
        }
      } else kid.walking = false;
      if (!kid.walking && kid.z <= kid.stopZ + 0.01 && st.phase === 'finale' && st.finT > 2 && Math.random() < dt * 0.25) kid.wave = 1.6;
    }
  };
  function depthAtSlice(zz) {
    for (let i = slices.length - 1; i >= 0; i--) if (slices[i].z >= zz) return slices[i].D;
    return slices.length ? slices[0].D : 0.6;
  }

  // ---- 除雪車の形 -------------------------------------------------------
  // ローカル: f(前+) s(右手+) y(床から上)。原点 = 先頭の中心・床
  const frame = { ox: 0, oz: 0, oy: 0, hx: 0, hz: 0, nx: 0, nz: 0 };
  function setFrame() {
    heading(z, hv);
    frame.ox = routeX(z);
    frame.oz = z;
    frame.oy = -depthAtSlice(z + 0.3);
    frame.hx = hv[0];
    frame.hz = hv[1];
    frame.nx = -hv[1];
    frame.nz = hv[0];
  }
  function W3(f, s, y) {
    return [frame.ox + frame.hx * f + frame.nx * s, frame.oy + y, frame.oz + frame.hz * f + frame.nz * s];
  }
  function PJ(f, s, y) {
    const w = W3(f, s, y);
    return S.P(w[0], w[1], w[2]);
  }
  const LIGHT = [-0.55, 0.62, -0.56];
  function shade(base, nx, ny, nz, dim) {
    const d = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    const k = (0.8 + 0.3 * d) * dim;
    return S.rgb(base[0] * k, base[1] * k, base[2] * k);
  }
  // 箱をかく(見える面だけ)。col: [r,g,b]。front: 前の面を自分でかく時の関数
  function box(c, f0, f1, s0, s1, y0, y1, col, dim, frontFn) {
    const cam = [0, S.EYE, 0];
    const faceList = [
      // [法線(local f,s,y), 4点]
      [[1, 0, 0], [f1, s0, y0], [f1, s1, y0], [f1, s1, y1], [f1, s0, y1]],
      [[-1, 0, 0], [f0, s1, y0], [f0, s0, y0], [f0, s0, y1], [f0, s1, y1]],
      [[0, 1, 0], [f0, s1, y0], [f1, s1, y0], [f1, s1, y1], [f0, s1, y1]],
      [[0, -1, 0], [f1, s0, y0], [f0, s0, y0], [f0, s0, y1], [f1, s0, y1]],
      [[0, 0, 1], [f0, s0, y1], [f1, s0, y1], [f1, s1, y1], [f0, s1, y1]],
    ];
    for (const F of faceList) {
      const nl = F[0];
      const nx = frame.hx * nl[0] + frame.nx * nl[1],
        nz = frame.hz * nl[0] + frame.nz * nl[1],
        ny = nl[2];
      const w = W3(F[1][0], F[1][1], F[1][2]);
      if (nx * (cam[0] - w[0]) + ny * (cam[1] - w[1]) + nz * (cam[2] - w[2]) <= 0) continue;
      const pts = [F[1], F[2], F[3], F[4]].map((q) => PJ(q[0], q[1], q[2]));
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < 4; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.closePath();
      c.fillStyle = shade(col, nx, ny, nz, dim);
      c.fill();
      c.strokeStyle = 'rgba(50,34,20,0.4)';
      c.lineWidth = olw;
      c.stroke();
      if (nl[0] === 1 && frontFn) frontFn(pts);
    }
  }
  // 雪を吸いこむ口(前の箱)の高さ: 雪面より少し上まで出るように
  function housingH() {
    return Math.max(1.05, -frame.oy + 0.42);
  }
  function spout() {
    setFrame();
    const sd = throwSide;
    const hb = housingH();
    const top = W3(-0.42, 0.42 * sd, hb + 0.78);
    const dir = [frame.nx * sd, frame.nz * sd];
    return { p: [top[0] + dir[0] * 0.45, top[1] - 0.04, top[2] + dir[1] * 0.45], dir };
  }

  const ORANGE = [242, 142, 36],
    ORANGE_D = [214, 112, 28],
    WHITE = [240, 243, 248],
    DARK = [52, 54, 62];
  let olw = 1;
  // 除雪車を描く。ctx は論理座標
  P.drawPlow = function (c, st) {
    if (!on || out) return;
    setFrame();
    const k = ppm(z);
    const dim = 1 - 0.12 * st.dusk * st.overcast;
    const appear = clamp((t - 1.3) / 1.0, 0, 1);
    const D = -frame.oy;
    const hb = housingH();
    const yb1 = Math.max(0.95, hb * 0.84);
    const yc1 = yb1 + 1.05;
    olw = Math.max(0.8, 0.02 * k);
    // 雪面より下は、雪にかくれて見えない(足もとの四すみの下側の輪郭より上だけ)
    const corners = [PJ(0.02, -HW, D), PJ(0.02, HW, D), PJ(-3.4, HW, D), PJ(-3.4, -HW, D)];
    corners.sort((a, b) => a[0] - b[0]);
    const lo = [corners[0]];
    for (let i = 1; i < 4; i++) {
      const pnt = corners[i];
      while (lo.length >= 2) {
        const a = lo[lo.length - 2],
          b = lo[lo.length - 1];
        const cr = (b[0] - a[0]) * (pnt[1] - a[1]) - (b[1] - a[1]) * (pnt[0] - a[0]);
        if (cr >= 0) lo.pop();
        else break;
      }
      lo.push(pnt);
    }
    c.save();
    c.globalAlpha = appear;
    c.beginPath();
    c.moveTo(lo[0][0] - 2, -2000);
    c.lineTo(lo[0][0] - 2, lo[0][1] + 1.5);
    for (const q of lo) c.lineTo(q[0], q[1] + 1.5);
    const last = lo[lo.length - 1];
    c.lineTo(last[0] + 2, last[1] + 1.5);
    c.lineTo(last[0] + 2, -2000);
    c.closePath();
    c.clip();
    c.lineJoin = 'round';
    // キャタピラと胴
    box(c, -3.0, -0.8, -0.98, -0.6, 0, 0.5, DARK, dim);
    box(c, -3.0, -0.8, 0.6, 0.98, 0, 0.5, DARK, dim);
    box(c, -3.3, -0.7, -0.88, 0.88, 0.36, yb1, ORANGE, dim);
    // 運転席(大きな窓と、運転する人)
    box(c, -2.55, -1.25, -0.78, 0.74, yb1, yc1, ORANGE, dim, (pts) => {
      const a = pts[0],
        b = pts[1],
        cc = pts[2],
        d = pts[3];
      const L2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
      const w0 = L2(L2(a, d, 0.22), L2(b, cc, 0.22), 0.1),
        w1 = L2(L2(a, d, 0.22), L2(b, cc, 0.22), 0.9),
        w2 = L2(L2(a, d, 0.9), L2(b, cc, 0.9), 0.9),
        w3 = L2(L2(a, d, 0.9), L2(b, cc, 0.9), 0.1);
      c.beginPath();
      c.moveTo(w0[0], w0[1]);
      c.lineTo(w1[0], w1[1]);
      c.lineTo(w2[0], w2[1]);
      c.lineTo(w3[0], w3[1]);
      c.closePath();
      c.fillStyle = '#5f7896';
      c.fill();
      const hx = lerp(w0[0], w1[0], 0.4),
        hy = lerp(w0[1], w3[1], 0.55);
      const r = Math.max(1.5, 0.14 * k);
      c.save();
      c.clip();
      c.fillStyle = '#2f3b52';
      c.beginPath();
      c.ellipse(hx, hy + r * 2.3, r * 2.1, r * 1.5, 0, 0, S.TAU);
      c.fill();
      c.fillStyle = '#f2c9a0';
      c.beginPath();
      c.arc(hx, hy, r, 0, S.TAU);
      c.fill();
      c.fillStyle = '#3a2a24';
      c.beginPath();
      c.arc(hx - r * 0.35, hy + r * 0.05, r * 0.13, 0, S.TAU);
      c.arc(hx + r * 0.35, hy + r * 0.05, r * 0.13, 0, S.TAU);
      c.fill();
      c.fillStyle = '#3d7fd0';
      c.beginPath();
      c.arc(hx, hy - r * 0.25, r * 1.04, Math.PI, 0);
      c.fill();
      if (wave > 0) {
        const sw = Math.sin(t * 9) * 0.5;
        c.strokeStyle = '#2f3b52';
        c.lineWidth = r * 0.7;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(hx + r * 1.5, hy + r * 1.8);
        c.lineTo(hx + r * (2.3 + sw), hy - r * 0.9);
        c.stroke();
        c.fillStyle = '#f2c9a0';
        c.beginPath();
        c.arc(hx + r * (2.3 + sw), hy - r * 1.0, r * 0.45, 0, S.TAU);
        c.fill();
        c.lineCap = 'butt';
      }
      c.restore();
      // 窓の光り
      c.strokeStyle = 'rgba(230,240,255,0.4)';
      c.lineWidth = Math.max(1, 0.05 * k);
      c.beginPath();
      c.moveTo(lerp(w3[0], w2[0], 0.62), lerp(w3[1], w2[1], 0.62));
      c.lineTo(lerp(w0[0], w1[0], 0.8), lerp(w0[1], w1[1], 0.8));
      c.stroke();
    });
    // 屋根(雪がのっている)
    box(c, -2.62, -1.18, -0.84, 0.8, yc1, yc1 + 0.1, WHITE, dim);
    // 雪を吸いこむ口(前)
    box(c, -0.7, 0, -HW * 0.98, HW * 0.98, 0, hb, ORANGE, dim, (pts) => {
      const a = pts[0],
        b = pts[1],
        cc = pts[2],
        d = pts[3];
      const L2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
      const vt = 1 - 0.3 / hb; // 口の上のふち
      const i0 = L2(L2(a, d, 0.06), L2(b, cc, 0.06), 0.07),
        i1 = L2(L2(a, d, 0.06), L2(b, cc, 0.06), 0.93),
        i2 = L2(L2(a, d, vt), L2(b, cc, vt), 0.93),
        i3 = L2(L2(a, d, vt), L2(b, cc, vt), 0.07);
      c.beginPath();
      c.moveTo(i0[0], i0[1]);
      c.lineTo(i1[0], i1[1]);
      c.lineTo(i2[0], i2[1]);
      c.lineTo(i3[0], i3[1]);
      c.closePath();
      c.fillStyle = '#34363e';
      c.fill();
      c.save();
      c.clip();
      // まわる羽根(ななめのすじが流れる)
      const ph = (t * 2.4) % 1;
      c.strokeStyle = '#d4d8e0';
      c.lineWidth = Math.max(1, 0.09 * k);
      c.beginPath();
      for (let j = -2; j < 8; j++) {
        const u = (j + ph) / 6;
        const pa = L2(i0, i1, u),
          pb = L2(i3, i2, u + 0.14);
        c.moveTo(pa[0], pa[1]);
        c.lineTo(pb[0], pb[1]);
      }
      c.stroke();
      c.restore();
      // 前のあかり
      for (const u of [0.16, 0.84]) {
        const lp = L2(L2(a, d, (1 + vt) / 2), L2(b, cc, (1 + vt) / 2), u);
        const lr = Math.max(1.5, 0.08 * k);
        c.fillStyle = '#fff6d8';
        c.beginPath();
        c.arc(lp[0], lp[1], lr, 0, S.TAU);
        c.fill();
      }
    });
    // 投げる筒
    {
      const sd = throwSide;
      const b0 = PJ(-0.42, 0.42 * sd, hb - 0.05),
        b1 = PJ(-0.42, 0.42 * sd, hb + 0.7);
      const E = spout();
      const e = S.P(E.p[0], E.p[1], E.p[2]);
      const lw = Math.max(2, 0.24 * k);
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(50,34,20,0.45)';
      c.lineWidth = lw + olw * 2;
      c.beginPath();
      c.moveTo(b0[0], b0[1]);
      c.lineTo(b1[0], b1[1]);
      c.lineTo(e[0], e[1]);
      c.stroke();
      c.strokeStyle = shade(ORANGE_D, 0, 0.6, -0.6, dim);
      c.lineWidth = lw;
      c.stroke();
      c.lineCap = 'butt';
    }
    // 回転灯
    const bp = PJ(-1.9, 0, yc1 + 0.24);
    const flash = Math.pow(0.5 + 0.5 * Math.sin(t * 7.5), 3);
    const br = Math.max(2, 0.12 * k);
    c.fillStyle = flash > 0.5 ? '#ffd23a' : '#f2a51c';
    c.beginPath();
    c.ellipse(bp[0], bp[1], br, br * 0.95, 0, 0, S.TAU);
    c.fill();
    c.restore();
    // 光
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = appear;
    let g = c.createRadialGradient(bp[0], bp[1], 0, bp[0], bp[1], br * 6);
    g.addColorStop(0, 'rgba(255,190,60,' + (0.15 + 0.45 * flash) + ')');
    g.addColorStop(1, 'rgba(255,160,40,0)');
    c.fillStyle = g;
    c.fillRect(bp[0] - br * 6, bp[1] - br * 6, br * 12, br * 12);
    const facing = clamp(-frame.hz, 0, 1);
    if (facing > 0.05) {
      for (const sd of [-1, 1]) {
        const lp = PJ(0.02, 0.78 * sd, hb - 0.15);
        const lr = Math.max(2, 0.08 * k) * 4;
        g = c.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], lr);
        g.addColorStop(0, 'rgba(255,240,200,' + 0.45 * facing + ')');
        g.addColorStop(1, 'rgba(255,230,180,0)');
        c.fillStyle = g;
        c.fillRect(lp[0] - lr, lp[1] - lr, lr * 2, lr * 2);
      }
    }
    c.restore();
    // 先頭で雪がくだける(雪面の高さで)
    c.save();
    c.globalAlpha = 0.8 * appear * clamp((t - 2.4) / 0.5, 0, 1);
    c.fillStyle = '#f4f7fb';
    c.beginPath();
    for (let j = 0; j <= 14; j++) {
      const u = j / 14;
      const s = lerp(-HW, HW, u);
      const lift = 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 11 + j * 2.7));
      const p = PJ(0.12, s, D + lift);
      const rr = Math.max(1, (0.045 + 0.03 * Math.sin(t * 13 + j * 1.9)) * k);
      c.moveTo(p[0] + rr, p[1]);
      c.arc(p[0], p[1], rr, 0, S.TAU);
    }
    c.fill();
    c.restore();
    // 当たり判定用
    const fl = PJ(0.05, -HW, D),
      fr = PJ(0.05, HW, D);
    const tp = PJ(-1.9, 0, yc1 + 0.3);
    hitBox = appear > 0.3 ? { x0: Math.min(fl[0], fr[0], tp[0]) - 24, x1: Math.max(fl[0], fr[0], tp[0]) + 24, y0: tp[1] - 30, y1: Math.max(fl[1], fr[1]) + 12 } : null;
  };

  // 投げた雪(除雪車のすぐあとに)
  P.drawSpray = function (c) {
    if (!pp.n) return;
    c.fillStyle = 'rgba(246,249,253,0.9)';
    c.beginPath();
    for (let i = 0; i < pp.n; i++) {
      if (pp.z[i] < 0.8) continue;
      const p = S.P(pp.x[i], pp.y[i], pp.z[i]);
      const d = Math.max(1.2, pp.s[i] * ppm(pp.z[i]));
      c.moveTo(p[0] + d, p[1]);
      c.arc(p[0], p[1], d, 0, S.TAU);
    }
    c.fill();
  };
  // 奥から描く順番に入れるための奥行き(家より手前)
  P.drawKey = () => (on && !out ? Math.min(z + 1.2, 29.5) : -1);
  P.kidKey = () => (kid.on ? kid.z + 0.05 : -1);

  // ---- 家の子 ------------------------------------------------------------
  P.drawKid = function (c, st) {
    if (!kid.on || kid.alpha <= 0.01) return;
    const zz = kid.z;
    heading(zz, hv);
    const X = routeX(zz);
    const D = depthAtSlice(zz);
    const k = ppm(zz);
    const base = S.P(X, -D, zz);
    c.save();
    c.globalAlpha = kid.alpha;
    // 手前の雪に隠れるところは見せない: 子どもの位置の溝の縁より上 + 手前の溝の口
    c.beginPath();
    let si = 0;
    for (let i = 0; i < slices.length; i++) if (slices[i].z >= zz) si = i;
    const s = slices[si];
    if (s) {
      const xl = Math.min(s.T1[0], s.T2[0]) - 0.6 * k,
        xr = Math.max(s.T1[0], s.T2[0]) + 0.6 * k;
      const yy = Math.max(s.T1[1], s.T2[1]);
      const dir = addOpening(c, Math.max(out ? 0 : z, zz * 0.5), zz + 0.3);
      if (dir >= 0) {
        c.moveTo(xl, -2000);
        c.lineTo(xr, -2000);
        c.lineTo(xr, yy);
        c.lineTo(xl, yy);
      } else {
        c.moveTo(xl, -2000);
        c.lineTo(xl, yy);
        c.lineTo(xr, yy);
        c.lineTo(xr, -2000);
      }
      c.closePath();
    } else c.rect(-1e4, -1e4, 2e4, 2e4);
    c.clip();
    const u = k / 100; // 1 = 1m あたり 100px の時の大きさ
    const walk = kid.walking ? Math.sin(kid.t * 11) : 0;
    const bob = kid.walking ? Math.abs(Math.sin(kid.t * 11)) * 3 * u : 0;
    const x = base[0],
      y = base[1] - bob;
    // 長ぐつ
    c.fillStyle = '#2f3a52';
    for (const sd of [-1, 1]) {
      const lift = kid.walking ? Math.max(0, walk * sd) * 6 * u : 0;
      c.beginPath();
      c.ellipse(x + sd * 9 * u, y - 5 * u - lift, 8 * u, 6 * u, 0, 0, S.TAU);
      c.fill();
      c.fillRect(x + sd * 9 * u - 6 * u, y - 24 * u - lift, 12 * u, 19 * u);
    }
    // コート
    c.fillStyle = '#d8453a';
    c.beginPath();
    c.moveTo(x - 15 * u, y - 70 * u);
    c.quadraticCurveTo(x, y - 78 * u, x + 15 * u, y - 70 * u);
    c.lineTo(x + 24 * u, y - 24 * u);
    c.quadraticCurveTo(x, y - 18 * u, x - 24 * u, y - 24 * u);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(120,20,20,0.25)';
    c.fillRect(x - 1.2 * u, y - 70 * u, 2.4 * u, 46 * u);
    // うで(手をふる)
    const wv = kid.wave > 0 ? Math.sin(kid.t * 10) : 0;
    c.strokeStyle = '#c63a31';
    c.lineWidth = 9 * u;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - 14 * u, y - 64 * u);
    c.lineTo(x - 22 * u, y - 36 * u - walk * 3 * u);
    if (kid.wave > 0) {
      c.moveTo(x + 14 * u, y - 64 * u);
      c.lineTo(x + (28 + 6 * wv) * u, y - 92 * u);
    } else {
      c.moveTo(x + 14 * u, y - 64 * u);
      c.lineTo(x + 22 * u, y - 36 * u + walk * 3 * u);
    }
    c.stroke();
    c.fillStyle = '#f0c23a';
    const hand = kid.wave > 0 ? [x + (28 + 6 * wv) * u, y - 94 * u] : [x + 22 * u, y - 34 * u + walk * 3 * u];
    c.beginPath();
    c.arc(hand[0], hand[1], 5 * u, 0, S.TAU);
    c.arc(x - 22 * u, y - 34 * u - walk * 3 * u, 5 * u, 0, S.TAU);
    c.fill();
    // マフラー
    c.fillStyle = '#f0c23a';
    c.beginPath();
    c.ellipse(x, y - 72 * u, 15 * u, 6 * u, 0, 0, S.TAU);
    c.fill();
    c.fillRect(x + 5 * u, y - 72 * u, 6 * u, 18 * u);
    // 顔
    c.fillStyle = '#f6d2ae';
    c.beginPath();
    c.arc(x, y - 88 * u, 14 * u, 0, S.TAU);
    c.fill();
    c.fillStyle = '#3a2a24';
    c.beginPath();
    c.arc(x - 5 * u, y - 88 * u, 1.8 * u, 0, S.TAU);
    c.arc(x + 5 * u, y - 88 * u, 1.8 * u, 0, S.TAU);
    c.fill();
    c.fillStyle = 'rgba(240,120,110,0.55)';
    c.beginPath();
    c.arc(x - 8.5 * u, y - 83 * u, 3 * u, 0, S.TAU);
    c.arc(x + 8.5 * u, y - 83 * u, 3 * u, 0, S.TAU);
    c.fill();
    // 毛糸のぼうし
    c.fillStyle = '#d8453a';
    c.beginPath();
    c.arc(x, y - 92 * u, 14.5 * u, Math.PI * 1.02, Math.PI * 1.98);
    c.closePath();
    c.fill();
    c.fillStyle = '#f4f1ea';
    c.fillRect(x - 15 * u, y - 94 * u, 30 * u, 5 * u);
    c.beginPath();
    c.arc(x, y - 108 * u, 5 * u, 0, S.TAU);
    c.fill();
    c.restore();
    kidBox = { x0: x - 30 * u - 10, x1: x + 30 * u + 10, y0: y - 115 * u - 10, y1: y + 10 };
  };
  P.kidZ = () => (kid.on ? kid.z : -1);
  P.info = () => ({ wave, horn, kidWave: kid.wave, hit: hitBox, kidHit: kidBox });

  // 触った: 除雪車ならクラクションと手をふる、子どもなら手をふる
  P.tap = function (x, y) {
    if (hitBox && on && !out && x > hitBox.x0 && x < hitBox.x1 && y > hitBox.y0 && y < hitBox.y1) {
      if (horn <= 0) {
        horn = 0.9;
        wave = 2.2;
        if (S.Audio) S.Audio.cue('horn');
      }
      return true;
    }
    if (kidBox && kid.on && x > kidBox.x0 && x < kidBox.x1 && y > kidBox.y0 && y < kidBox.y1) {
      kid.wave = 2;
      if (S.Audio) S.Audio.cue('kid');
      return true;
    }
    return false;
  };
})();
