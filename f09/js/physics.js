/* f09 まんげきょう — physics: an off-axis object wheel with sealed chambers of
   loose glass grains. Grains are rigid discs solved with sequential impulses
   (warm-started), gravity pulls them down, the wheel walls are kinematic.     */
(function (root) {
  'use strict';
  var K = root.K = root.K || {};
  var TAU = Math.PI * 2;

  var P = K.P = {
    N: 5,                 // chambers on the wheel
    DELTA: TAU / 5,
    R_RIM: 1.0,
    R_HUB: 0.2,
    WALL_HALF: 0.017,     // half thickness of a chamber divider
    VIEW_Y: 0.76,         // where the mirror tube looks at the wheel (below the axle)
    VIEW_C: 0.27,         // circumradius of the mirror triangle, wheel units
    G: 5.0
  };

  var T = K.TUNE = { LIN_DAMP: 0.45, ANG_DAMP: 1.4, MARGIN: 0.006, SLOP: 0.0012, BETA: 0.55,
                     MU_BB: 0.32, MU_W: 0.6, E_BB: 0.16, E_W: 0.1, V_REST: 0.25, ITER: 8, PITER: 3,
                     WS: 0.95, SLEEP_V: 0.03, SLEEP_STEPS: 45, WEAR: 0.15 };
  var NW = 4;

  function Cell(chamber, layer, radii, kinds) {
    var n = radii.length;
    this.chamber = chamber; this.layer = layer; this.n = n;
    this.aCenter = Math.PI / 2 - chamber * P.DELTA;
    this.x = new Float64Array(n); this.y = new Float64Array(n);
    this.vx = new Float64Array(n); this.vy = new Float64Array(n);
    this.a = new Float64Array(n); this.w = new Float64Array(n);
    this.r = new Float64Array(n); this.im = new Float64Array(n); this.ii = new Float64Array(n);
    this.kind = new Int16Array(n);
    this.born = new Int32Array(n); this.wear = new Float32Array(n); this.ret = new Uint8Array(n);
    this.lev = 0;                                  // 0..1 while a finger holds the grains up
    for (var i = 0; i < n; i++) {
      var r = radii[i], m = r * r;
      this.r[i] = r; this.im[i] = 1 / m; this.ii[i] = 2 / (m * r * r); this.kind[i] = kinds[i];
    }
    var maxC = n * 10 + 16;
    this.ci = new Int16Array(maxC); this.cj = new Int16Array(maxC);
    this.cnx = new Float64Array(maxC); this.cny = new Float64Array(maxC);
    this.cjn = new Float64Array(maxC); this.cjt = new Float64Array(maxC);
    this.ctg = new Float64Array(maxC); this.ckey = new Int32Array(maxC);
    this.maxC = maxC; this.m = 0;
    var ks = n * (n + NW);
    this.wsJn = new Float32Array(ks); this.wsJt = new Float32Array(ks); this.wsStamp = new Int32Array(ks);
    this.stamp = 1;
    this.awake = true; this.still = 0;
    this.hitV = 0; this.hitR = 0; this.energy = 0;
    this.n0x = 0; this.n0y = 0; this.n1x = 0; this.n1y = 0;
  }

  Cell.prototype.wake = function () { this.awake = true; this.still = 0; };

  Cell.prototype.walls = function (theta) {
    var a0 = theta + this.aCenter - P.DELTA / 2, a1 = theta + this.aCenter + P.DELTA / 2;
    this.n0x = -Math.sin(a0); this.n0y = Math.cos(a0);
    this.n1x = Math.sin(a1); this.n1y = -Math.cos(a1);
  };

  // gather candidate contacts (normal always points towards body i)
  Cell.prototype.collect = function () {
    var n = this.n, x = this.x, y = this.y, r = this.r, ci = this.ci, cj = this.cj,
        cnx = this.cnx, cny = this.cny, maxC = this.maxC;
    var n0x = this.n0x, n0y = this.n0y, n1x = this.n1x, n1y = this.n1y;
    var m = 0, i, j, px, py, ri, d, dx, dy, rr, d2;
    for (i = 0; i < n; i++) {
      px = x[i]; py = y[i]; ri = r[i];
      d = Math.sqrt(px * px + py * py) || 1e-9;
      if (d + ri - P.R_RIM > -T.MARGIN && m < maxC) { ci[m] = i; cj[m] = -1; cnx[m] = -px / d; cny[m] = -py / d; m++; }
      if (P.R_HUB + ri - d > -T.MARGIN && m < maxC) { ci[m] = i; cj[m] = -2; cnx[m] = px / d; cny[m] = py / d; m++; }
      if (ri + P.WALL_HALF - (px * n0x + py * n0y) > -T.MARGIN && m < maxC) { ci[m] = i; cj[m] = -3; cnx[m] = n0x; cny[m] = n0y; m++; }
      if (ri + P.WALL_HALF - (px * n1x + py * n1y) > -T.MARGIN && m < maxC) { ci[m] = i; cj[m] = -4; cnx[m] = n1x; cny[m] = n1y; m++; }
    }
    for (i = 0; i < n; i++) {
      px = x[i]; py = y[i]; ri = r[i];
      for (j = i + 1; j < n; j++) {
        dx = px - x[j]; dy = py - y[j]; rr = ri + r[j] + T.MARGIN; d2 = dx * dx + dy * dy;
        if (d2 < rr * rr && m < maxC) {
          d = Math.sqrt(d2) || 1e-9;
          ci[m] = i; cj[m] = j; cnx[m] = dx / d; cny[m] = dy / d; m++;
        }
      }
    }
    this.m = m;
  };

  Cell.prototype.penOf = function (k) {
    var i = this.ci[k], j = this.cj[k], x = this.x, y = this.y, r = this.r, d, dx, dy;
    if (j >= 0) {
      dx = x[i] - x[j]; dy = y[i] - y[j]; d = Math.sqrt(dx * dx + dy * dy) || 1e-9;
      this.cnx[k] = dx / d; this.cny[k] = dy / d;
      return r[i] + r[j] - d;
    }
    if (j === -1) { d = Math.sqrt(x[i] * x[i] + y[i] * y[i]) || 1e-9; this.cnx[k] = -x[i] / d; this.cny[k] = -y[i] / d; return d + r[i] - P.R_RIM; }
    if (j === -2) { d = Math.sqrt(x[i] * x[i] + y[i] * y[i]) || 1e-9; this.cnx[k] = x[i] / d; this.cny[k] = y[i] / d; return P.R_HUB + r[i] - d; }
    if (j === -3) return r[i] + P.WALL_HALF - (x[i] * this.n0x + y[i] * this.n0y);
    return r[i] + P.WALL_HALF - (x[i] * this.n1x + y[i] * this.n1y);
  };

  Cell.prototype.solvePositions = function (iters, beta) {
    var m = this.m, x = this.x, y = this.y, im = this.im, ci = this.ci, cj = this.cj, cnx = this.cnx, cny = this.cny;
    for (var it = 0; it < iters; it++) {
      for (var k = 0; k < m; k++) {
        var pen = this.penOf(k);
        if (pen <= T.SLOP) continue;
        var c = (pen - T.SLOP) * beta, i = ci[k], j = cj[k], nx = cnx[k], ny = cny[k];
        if (j >= 0) {
          var s = im[i] + im[j], a = c * im[i] / s, b = c * im[j] / s;
          x[i] += nx * a; y[i] += ny * a; x[j] -= nx * b; y[j] -= ny * b;
        } else { x[i] += nx * c; y[i] += ny * c; }
      }
    }
  };

  // untangle freshly scattered grains
  Cell.prototype.relax = function (theta, iters) {
    this.walls(theta);
    for (var it = 0; it < iters; it++) { this.collect(); this.solvePositions(1, 0.5); }
  };

  Cell.prototype.step = function (dt, theta, omega) {
    var n = this.n, x = this.x, y = this.y, vx = this.vx, vy = this.vy, w = this.w, a = this.a,
        r = this.r, im = this.im, ii = this.ii;
    var ci = this.ci, cj = this.cj, cnx = this.cnx, cny = this.cny, cjn = this.cjn, cjt = this.cjt,
        ctg = this.ctg, ckey = this.ckey, wsJn = this.wsJn, wsJt = this.wsJt, wsStamp = this.wsStamp;
    var i, j, k, it, nx, ny, tx, ty, ri, rj, vn, vt, kn, kt, dj, djt, old, nw, mx, Px, Py, pcx, pcy, wvx, wvy;
    var stamp = ++this.stamp, prevStamp = stamp - 1, nk = n + NW, wearA = this.wear;

    this.walls(theta);
    var lev = this.lev, ld = Math.max(0, 1 - (T.LIN_DAMP + 2.5 * lev) * dt), ad = Math.max(0, 1 - T.ANG_DAMP * dt), g = P.G * dt * (1 - 1.15 * lev);
    for (i = 0; i < n; i++) { vy[i] += g; vx[i] *= ld; vy[i] *= ld; w[i] *= ad; }
    if (lev > 0) for (i = 0; i < n; i++) { vx[i] += (Math.random() - 0.5) * lev * 1.6 * dt; vy[i] += (Math.random() - 0.5) * lev * 1.2 * dt; w[i] += (Math.random() - 0.5) * lev * 6 * dt; }

    this.collect();
    var m = this.m, hitV = 0, hitR = 0;

    // prepare: restitution / speculative targets (measured before any warm start touches the velocities)
    for (k = 0; k < m; k++) {
      i = ci[k]; j = cj[k]; ri = r[i];
      var pen = this.penOf(k); nx = cnx[k]; ny = cny[k];
      if (j >= 0) vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
      else { pcx = x[i] - nx * ri; pcy = y[i] - ny * ri; vn = (vx[i] + omega * pcy) * nx + (vy[i] - omega * pcx) * ny; }
      if (pen >= 0) {
        if (vn < -T.V_REST) {
          ctg[k] = -(j >= 0 ? T.E_BB : T.E_W) * vn;
          var wr = (-vn - T.V_REST) * T.WEAR; wearA[i] += wr; if (j >= 0) wearA[j] += wr;
          if (-vn > hitV) { hitV = -vn; hitR = j >= 0 ? Math.min(ri, r[j]) : ri; }
        } else ctg[k] = 0;
      } else ctg[k] = pen / dt;
    }
    // warm start with last step's impulses
    for (k = 0; k < m; k++) {
      i = ci[k]; j = cj[k]; nx = cnx[k]; ny = cny[k]; tx = -ny; ty = nx; ri = r[i];
      var key = i * nk + (j + NW); ckey[k] = key;
      if (wsStamp[key] === prevStamp) {
        dj = wsJn[key] * T.WS; djt = wsJt[key] * T.WS; cjn[k] = dj; cjt[k] = djt;
        Px = nx * dj + tx * djt; Py = ny * dj + ty * djt;
        vx[i] += Px * im[i]; vy[i] += Py * im[i]; w[i] -= ri * djt * ii[i];
        if (j >= 0) { rj = r[j]; vx[j] -= Px * im[j]; vy[j] -= Py * im[j]; w[j] -= rj * djt * ii[j]; }
      } else { cjn[k] = 0; cjt[k] = 0; }
    }

    for (it = 0; it < T.ITER; it++) {
      for (k = 0; k < m; k++) {
        i = ci[k]; j = cj[k]; nx = cnx[k]; ny = cny[k]; tx = -ny; ty = nx; ri = r[i];
        if (j >= 0) {
          rj = r[j];
          vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
          vt = (vx[i] - vx[j]) * tx + (vy[i] - vy[j]) * ty - w[i] * ri - w[j] * rj;
          kn = im[i] + im[j]; kt = kn + ri * ri * ii[i] + rj * rj * ii[j]; mx = T.MU_BB;
        } else {
          pcx = x[i] - nx * ri; pcy = y[i] - ny * ri; wvx = -omega * pcy; wvy = omega * pcx;
          vn = (vx[i] - wvx) * nx + (vy[i] - wvy) * ny;
          vt = (vx[i] - wvx) * tx + (vy[i] - wvy) * ty - w[i] * ri;
          kn = im[i]; kt = kn + ri * ri * ii[i]; mx = T.MU_W;
        }
        dj = (ctg[k] - vn) / kn; old = cjn[k]; nw = old + dj; if (nw < 0) nw = 0; dj = nw - old; cjn[k] = nw;
        mx *= nw;
        djt = -vt / kt; old = cjt[k]; nw = old + djt; if (nw > mx) nw = mx; else if (nw < -mx) nw = -mx; djt = nw - old; cjt[k] = nw;
        Px = nx * dj + tx * djt; Py = ny * dj + ty * djt;
        vx[i] += Px * im[i]; vy[i] += Py * im[i]; w[i] -= ri * djt * ii[i];
        if (j >= 0) { vx[j] -= Px * im[j]; vy[j] -= Py * im[j]; w[j] -= rj * djt * ii[j]; }
      }
    }
    for (k = 0; k < m; k++) { key = ckey[k]; wsJn[key] = cjn[k]; wsJt[key] = cjt[k]; wsStamp[key] = stamp; }

    var maxV2 = 0, e = 0, v2;
    for (i = 0; i < n; i++) {
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; a[i] += w[i] * dt;
      v2 = vx[i] * vx[i] + vy[i] * vy[i] + w[i] * w[i] * r[i] * r[i];
      e += v2; if (v2 > maxV2) maxV2 = v2;
    }
    this.solvePositions(T.PITER, T.BETA);

    this.hitV = hitV; this.hitR = hitR; this.energy = e / (n || 1);
    if (omega === 0 && lev === 0 && maxV2 < T.SLEEP_V * T.SLEEP_V) {
      if (++this.still > T.SLEEP_STEPS) {
        this.awake = false; this.energy = 0;
        for (i = 0; i < n; i++) { vx[i] = 0; vy[i] = 0; w[i] = 0; }
      }
    } else this.still = 0;
  };

  Cell.prototype.jolt = function (s, rnd) {
    for (var i = 0; i < this.n; i++) {
      this.vx[i] += (rnd() - 0.5) * 2 * s; this.vy[i] -= (0.35 + rnd() * 0.65) * s; this.w[i] += (rnd() - 0.5) * 14 * s;
    }
    this.wake();
  };

  // replace one grain with another (same slot, so nothing is reallocated)
  Cell.prototype.setSlot = function (i, kind, r, x, y, vx, vy, born, wear, ret) {
    var m = r * r, nk = this.n + NW, j;
    this.kind[i] = kind; this.r[i] = r; this.im[i] = 1 / m; this.ii[i] = 2 / (m * r * r);
    this.x[i] = x; this.y[i] = y; this.vx[i] = vx || 0; this.vy[i] = vy || 0; this.w[i] = 0; this.a[i] = Math.random() * TAU;
    this.born[i] = born; this.wear[i] = wear || 0; this.ret[i] = ret ? 1 : 0;
    for (j = 0; j < nk; j++) this.wsStamp[i * nk + j] = 0;
    for (j = 0; j < this.n; j++) this.wsStamp[j * nk + i + NW] = 0;
    this.wake();
  };
  Cell.prototype.oldest = function (except) {
    var b = Infinity, k = 0;
    for (var i = 0; i < this.n; i++) if (i !== except && this.born[i] < b) { b = this.born[i]; k = i; }
    return k;
  };
  // a fingertip on the glass: grains near (px, py) hop; returns the grains it moved
  Cell.prototype.poke = function (px, py, R, s, rnd) {
    var hit = [];
    for (var i = 0; i < this.n; i++) {
      var dx = this.x[i] - px, dy = this.y[i] - py, d = Math.sqrt(dx * dx + dy * dy) || 1e-6, reach = R + this.r[i];
      if (d >= reach) continue;
      var f = s * Math.sqrt(1 - d / reach);
      this.vx[i] += dx / d * f * 0.55 + (rnd() - 0.5) * f * 0.4; this.vy[i] -= f * (0.75 + rnd() * 0.5); this.w[i] += (rnd() - 0.5) * 14 * f;
      this.wear[i] += f * 0.03; hit.push(i);
    }
    if (hit.length) this.wake();
    return hit;
  };
  // positions are stored in the chamber's own frame, so they survive any wheel angle
  Cell.prototype.dump = function (theta) {
    var c = Math.cos(-theta), s = Math.sin(-theta), out = [];
    for (var i = 0; i < this.n; i++) {
      var x = this.x[i], y = this.y[i];
      out.push([K.Kinds.get(this.kind[i]).key, +(x * c - y * s).toFixed(4), +(x * s + y * c).toFixed(4), +this.a[i].toFixed(2),
                +this.wear[i].toFixed(3), this.born[i], this.ret[i], +this.r[i].toFixed(4)]);
    }
    return out;
  };
  Cell.prototype.load = function (arr, theta) {
    if (!arr || arr.length !== this.n) return false;
    var c = Math.cos(theta), s = Math.sin(theta);
    for (var i = 0; i < this.n; i++) {
      var g = arr[i], kind = K.Kinds.id(g[0]), r = g[7] || K.Kinds.get(kind).r, m = r * r;
      this.kind[i] = kind; this.r[i] = r; this.im[i] = 1 / m; this.ii[i] = 2 / (m * r * r);
      this.x[i] = g[1] * c - g[2] * s; this.y[i] = g[1] * s + g[2] * c; this.a[i] = g[3];
      this.vx[i] = 0; this.vy[i] = 0; this.w[i] = 0; this.wear[i] = g[4]; this.born[i] = g[5]; this.ret[i] = g[6];
    }
    this.stamp += 2; this.relax(theta, 20); this.wake();
    return true;
  };

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0; var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  K.rng = rng;

  // CHAMBERS (content.js) -> world of cells, already settled under gravity
  K.buildWorld = function (seed) {
    var rnd = rng(seed), cells = [];
    K.CHAMBERS.forEach(function (ch, ci) {
      ['B', 'A'].forEach(function (layer) {
        var radii = [], kidx = [];
        ch[layer].forEach(function (spec) {
          var id = K.Kinds.id(K.baseKey(spec));
          rnd();                                     // (keeps the original random sequence, so the first picture is unchanged)
          for (var q = 0; q < spec[3]; q++) { radii.push(spec[2] * (0.94 + rnd() * 0.12)); kidx.push(id); }
        });
        // shuffle so kinds are mixed through the pile
        for (var i = radii.length - 1; i > 0; i--) {
          var j = (rnd() * (i + 1)) | 0, t = radii[i]; radii[i] = radii[j]; radii[j] = t;
          t = kidx[i]; kidx[i] = kidx[j]; kidx[j] = t;
        }
        var cell = new Cell(ci, layer, radii, kidx);
        for (i = 0; i < cell.n; i++) { cell.born[i] = i - 100000; cell.ret[i] = layer === 'A' ? 1 : 0; }
        for (i = 0; i < cell.n; i++) {
          var ang = cell.aCenter + (rnd() - 0.5) * P.DELTA * 0.7;
          var rad = Math.sqrt(0.12 + rnd() * 0.7);
          cell.x[i] = Math.cos(ang) * rad; cell.y[i] = Math.sin(ang) * rad; cell.a[i] = rnd() * TAU;
        }
        cell.relax(0, 120);
        for (var s = 0; s < 480 && cell.awake; s++) cell.step(1 / 120, 0, 0);
        cell.awake = true; cell.still = 0;
        cells.push(cell);
      });
    });
    return { cells: cells, rnd: rnd };
  };
})(typeof window !== 'undefined' ? window : globalThis);
