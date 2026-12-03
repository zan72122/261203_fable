/* ビル建設 — 透視カメラ・投影・近面での切り取り・光と材質 */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U;

  /* ---------- カメラ ---------- */
  /* 世界座標: x=東, y=上, z=北（メートル）。地面は y=0 */
  const cam = BL.cam = {
    W: 1194, H: 834, cx: 597, cy: 417, f: 900, near: 0.6,
    x: 0, y: 0, z: -100,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1,
    sx: 0, sy: 0, sz: 1,
    /* 位置と向き（ヨー：北から東まわり、ピッチ：上向きが正）・縦の画角 */
    set(px, py, pz, yaw, pitch, fov) {
      this.x = px; this.y = py; this.z = pz; this.yaw = yaw; this.pitch = pitch; this.fov = fov;
      const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
      this.fx = sy * cp; this.fy = sp; this.fz = cy * cp;
      this.rx = cy; this.ry = 0; this.rz = -sy;
      /* up = forward × right */
      this.ux = this.fy * this.rz - this.fz * this.ry;
      this.uy = this.fz * this.rx - this.fx * this.rz;
      this.uz = this.fx * this.ry - this.fy * this.rx;
      this.f = (this.H * 0.5) / Math.tan(fov * 0.5);
      this.cx = this.W * 0.5; this.cy = this.H * 0.5;
    },
    size(W, H) { this.W = W; this.H = H; this.cx = W * 0.5; this.cy = H * 0.5; },
    /* 投影：結果は sx, sy, sz（奥行き）。手前すぎるときは false */
    p(x, y, z) {
      const dx = x - this.x, dy = y - this.y, dz = z - this.z;
      const zc = dx * this.fx + dy * this.fy + dz * this.fz;
      this.sz = zc;
      if (zc < this.near) return false;
      const k = this.f / zc;
      this.sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      this.sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      return true;
    },
    depth(x, y, z) { return (x - this.x) * this.fx + (y - this.y) * this.fy + (z - this.z) * this.fz; },
    /* 距離 d での 1m の画面上の長さ */
    k(d) { return this.f / Math.max(this.near, d); },
    /* 無限遠の方向（地平線・太陽・雲） */
    pdir(dx, dy, dz) {
      const zc = dx * this.fx + dy * this.fy + dz * this.fz;
      this.sz = zc;
      if (zc <= 1e-4) return false;
      const k = this.f / zc;
      this.sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      this.sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      return true;
    },
    /* 画面上の地平線の高さ（画面中央の列で） */
    horizonY() {
      /* 水平な前方向 */
      const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw);
      this.pdir(hx, 0, hz);
      return this.sy;
    },
    /* 画面の点 → 地面 y=h との交点 */
    unproject(sx, sy, h) {
      const xs = (sx - this.cx) / this.f, ys = -(sy - this.cy) / this.f;
      const dx = this.fx + this.rx * xs + this.ux * ys;
      const dy = this.fy + this.ry * xs + this.uy * ys;
      const dz = this.fz + this.rz * xs + this.uz * ys;
      if (Math.abs(dy) < 1e-6) return null;
      const t = (h - this.y) / dy;
      if (t <= 0) return null;
      return { x: this.x + dx * t, y: h, z: this.z + dz * t };
    }
  };

  /* ---------- 近面で切り取りながらパスを作る ---------- */
  const CX = new Float64Array(64), CY = new Float64Array(64), CZ = new Float64Array(64);
  const OX = new Float64Array(80), OY = new Float64Array(80), OZ = new Float64Array(80);
  /* pts: [x,y,z, x,y,z, ...]（n 点）を今のパスに追加。描けたら true */
  BL.poly = function (ctx, pts, n) {
    let behind = 0;
    for (let i = 0; i < n; i++) {
      const dx = pts[i * 3] - cam.x, dy = pts[i * 3 + 1] - cam.y, dz = pts[i * 3 + 2] - cam.z;
      CX[i] = dx * cam.rx + dz * cam.rz;
      CY[i] = dx * cam.ux + dy * cam.uy + dz * cam.uz;
      CZ[i] = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      if (CZ[i] < cam.near) behind++;
    }
    if (behind === n) return false;
    let m = n, X = CX, Y = CY, Z = CZ;
    if (behind) {
      m = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ai = CZ[i] >= cam.near, aj = CZ[j] >= cam.near;
        if (ai) { OX[m] = CX[i]; OY[m] = CY[i]; OZ[m] = CZ[i]; m++; }
        if (ai !== aj) {
          const t = (cam.near - CZ[i]) / (CZ[j] - CZ[i]);
          OX[m] = CX[i] + (CX[j] - CX[i]) * t; OY[m] = CY[i] + (CY[j] - CY[i]) * t; OZ[m] = cam.near; m++;
        }
      }
      if (m < 3) return false;
      X = OX; Y = OY; Z = OZ;
    }
    const f = cam.f, cx = cam.cx, cy = cam.cy;
    ctx.moveTo(cx + X[0] * f / Z[0], cy - Y[0] * f / Z[0]);
    for (let i = 1; i < m; i++) ctx.lineTo(cx + X[i] * f / Z[i], cy - Y[i] * f / Z[i]);
    ctx.closePath();
    return true;
  };
  const Q = new Float64Array(12);
  BL.quad = function (ctx, x1, y1, z1, x2, y2, z2, x3, y3, z3, x4, y4, z4) {
    Q[0] = x1; Q[1] = y1; Q[2] = z1; Q[3] = x2; Q[4] = y2; Q[5] = z2;
    Q[6] = x3; Q[7] = y3; Q[8] = z3; Q[9] = x4; Q[10] = y4; Q[11] = z4;
    return BL.poly(ctx, Q, 4);
  };
  /* 線分を今のパスに追加 */
  BL.line = function (ctx, x1, y1, z1, x2, y2, z2) {
    let dx = x1 - cam.x, dy = y1 - cam.y, dz = z1 - cam.z;
    let ax = dx * cam.rx + dz * cam.rz, ay = dx * cam.ux + dy * cam.uy + dz * cam.uz, az = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    dx = x2 - cam.x; dy = y2 - cam.y; dz = z2 - cam.z;
    let bx = dx * cam.rx + dz * cam.rz, by = dx * cam.ux + dy * cam.uy + dz * cam.uz, bz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    const n = cam.near;
    if (az < n && bz < n) return false;
    if (az < n) { const t = (n - az) / (bz - az); ax += (bx - ax) * t; ay += (by - ay) * t; az = n; }
    else if (bz < n) { const t = (n - bz) / (az - bz); bx += (ax - bx) * t; by += (ay - by) * t; bz = n; }
    const f = cam.f;
    ctx.moveTo(cam.cx + ax * f / az, cam.cy - ay * f / az);
    ctx.lineTo(cam.cx + bx * f / bz, cam.cy - by * f / bz);
    return true;
  };

  /* ---------- 光 ---------- */
  /* 法線の番号: 0:+x 1:-x 2:+y 3:-y 4:+z 5:-z */
  const NRM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const light = BL.light = {
    L: [0.4, 0.7, -0.6],      /* 太陽への向き */
    sun: [1, 0.97, 0.9],      /* 直射光の色と強さ */
    amb: [0.42, 0.46, 0.55],  /* 空からの光 */
    bounce: [0.12, 0.11, 0.1],/* 地面からの照り返し（下向きの面） */
    haze: [180, 196, 214], hazeK: 0,
    shadowA: 0.35,
    night: 0,
    frame: 0
  };
  /* 任意の法線での色 */
  light.shade = function (base, nx, ny, nz, out) {
    const L = light.L, s = light.sun, a = light.amb, b = light.bounce;
    let d = nx * L[0] + ny * L[1] + nz * L[2]; if (d < 0) d = 0;
    const up = 0.62 + 0.38 * ny, dn = ny < 0 ? -ny : 0;
    const h = light.hazeK, hc = light.haze;
    out = out || [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const v = base[i] * (a[i] * up + b[i] * dn + s[i] * d);
      out[i] = v * (1 - h) + hc[i] * h;
    }
    return out;
  };
  const tmp = [0, 0, 0];
  light.css = function (base, nx, ny, nz, alpha) { return U.css(light.shade(base, nx, ny, nz, tmp), alpha); };

  /* 材質：基本色と6方向の色（毎フレーム作り直す） */
  const mats = [];
  BL.mat = function (hex, opt) {
    const m = { base: typeof hex === 'string' ? U.hex(hex) : hex, c: ['', '', '', '', '', ''], r: [], opt: opt || {} };
    for (let i = 0; i < 6; i++) m.r.push([0, 0, 0]);
    mats.push(m);
    if (light.frame) BL.updateMat(m);
    return m;
  };
  BL.updateMat = function (m) {
    for (let i = 0; i < 6; i++) {
      const n = NRM[i];
      light.shade(m.base, n[0], n[1], n[2], m.r[i]);
      m.c[i] = U.css(m.r[i]);
    }
  };
  light.updateMats = function () {
    light.frame++;
    for (let i = 0; i < mats.length; i++) BL.updateMat(mats[i]);
  };

  /* ---------- 箱 ---------- */
  /* 軸にそろった箱（見える面だけ、面ごとに色を変えて塗る） */
  BL.aabb = function (ctx, x0, y0, z0, x1, y1, z1, m) {
    const c = m.c;
    if (cam.y > y1) { ctx.fillStyle = c[2]; ctx.beginPath(); BL.quad(ctx, x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1); ctx.fill(); }
    else if (cam.y < y0) { ctx.fillStyle = c[3]; ctx.beginPath(); BL.quad(ctx, x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1); ctx.fill(); }
    if (cam.x > x1) { ctx.fillStyle = c[0]; ctx.beginPath(); BL.quad(ctx, x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1); ctx.fill(); }
    else if (cam.x < x0) { ctx.fillStyle = c[1]; ctx.beginPath(); BL.quad(ctx, x0, y0, z0, x0, y1, z0, x0, y1, z1, x0, y0, z1); ctx.fill(); }
    if (cam.z > z1) { ctx.fillStyle = c[4]; ctx.beginPath(); BL.quad(ctx, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1); ctx.fill(); }
    else if (cam.z < z0) { ctx.fillStyle = c[5]; ctx.beginPath(); BL.quad(ctx, x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0); ctx.fill(); }
  };

  /* 向きのある箱: 中心 c、半分の長さをもつ3つの軸ベクトル a, b, e（直交） */
  const BP = new Float64Array(12);
  const sh = [0, 0, 0];
  BL.obox = function (ctx, cx, cy, cz, a, b, e, base, alpha) {
    const ax = [a, b, e];
    for (let k = 0; k < 3; k++) {
      const v = ax[k], o1 = ax[(k + 1) % 3], o2 = ax[(k + 2) % 3];
      const len = Math.hypot(v[0], v[1], v[2]) || 1;
      for (let s = -1; s <= 1; s += 2) {
        const fcx = cx + v[0] * s, fcy = cy + v[1] * s, fcz = cz + v[2] * s;
        const nx = v[0] * s / len, ny = v[1] * s / len, nz = v[2] * s / len;
        if ((cam.x - fcx) * nx + (cam.y - fcy) * ny + (cam.z - fcz) * nz <= 0) continue;
        BP[0] = fcx + o1[0] + o2[0]; BP[1] = fcy + o1[1] + o2[1]; BP[2] = fcz + o1[2] + o2[2];
        BP[3] = fcx - o1[0] + o2[0]; BP[4] = fcy - o1[1] + o2[1]; BP[5] = fcz - o1[2] + o2[2];
        BP[6] = fcx - o1[0] - o2[0]; BP[7] = fcy - o1[1] - o2[1]; BP[8] = fcz - o1[2] - o2[2];
        BP[9] = fcx + o1[0] - o2[0]; BP[10] = fcy + o1[1] - o2[1]; BP[11] = fcz + o1[2] - o2[2];
        ctx.fillStyle = U.css(light.shade(base, nx, ny, nz, sh), alpha);
        ctx.beginPath(); BL.poly(ctx, BP, 4); ctx.fill();
      }
    }
  };
})(window);
