/* 湖の結氷 — 氷（岸から広がる氷・結晶の模様・厚みで変わる色・気泡・ひび・霜の花） */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world;

  /* 同じ太さ・濃さの線をまとめて1回で描く（重なりの継ぎ目が明るくならない・速い） */
  function Batch() { this.b = {}; this.n = 0; }
  Batch.prototype.add = function (x0, y0, x1, y1, w, a) {
    if (a < 0.01) return;
    if (w < 0.6) { a *= w / 0.6; w = 0.6; }
    var k = ((w * 4 + 0.5) | 0) * 64 + Math.min(63, (a * 32 + 0.5) | 0), q = this.b[k];
    if (!q) q = this.b[k] = [];
    q.push(x0, y0, x1, y1); this.n++;
  };
  Batch.prototype.flush = function (x, rgb, wMul) {
    if (!this.n) return;
    x.lineCap = 'round';
    for (var k in this.b) {
      var q = this.b[k]; if (!q.length) continue;
      var w = ((k / 64) | 0) / 4, a = (k % 64) / 32;
      x.lineWidth = w * (wMul || 1); x.strokeStyle = 'rgba(' + rgb + ',' + Math.min(1, a).toFixed(3) + ')';
      x.beginPath();
      for (var i = 0; i < q.length; i += 4) { x.moveTo(q[i], q[i + 1]); x.lineTo(q[i + 2], q[i + 3]); }
      x.stroke();
      q.length = 0;
    }
    this.n = 0;
  };
  KO.Batch = Batch;

  var I = KO.ice = {
    cs: 5, gw: 0, gh: 0, maskW: 0, maskH: 0,
    PX: null, PZ: null, lake: null, tf: null, jf: null, n1: null, n2: null, sd: null, fr: null,
    maskC: null, tintC: null, mImg: null, tImg: null,
    F: 0, J: 0, Jrate: 1, full: false, tFull: -1,
    crys: null, det: null, segs: [], pend: [], cracks: [], cpend: [], bubbles: [], frost: [], anchors: [],
    buckets: {}, nFrozen: 0, nLake: 1, newly: [], tintDirty: true, lastTint: -1,
    light: [0.8, 0.82, 0.95], crysA: 1, old: null,
    bA: new Batch(), bB: new Batch(),

    build: function () {
      var cs = this.cs = Math.max(4, Math.round(V.W / 240));
      var gw = this.gw = Math.ceil(V.W / cs), gh = this.gh = Math.ceil(V.LH / cs);
      this.maskW = gw * cs; this.maskH = gh * cs;
      var N = gw * gh, i, j, p = {};
      var PX = new Float32Array(N), PZ = new Float32Array(N), lake = new Uint8Array(N), tf = new Float32Array(N), jf = new Float32Array(N);
      var n1 = new Float32Array(N), n2 = new Float32Array(N), sd = new Float32Array(N), fr = new Float32Array(N), key = new Float32Array(N);
      var idx = [];
      for (j = 0; j < gh; j++) {
        var yy = V.y0 + (j + 0.5) * cs;
        for (i = 0; i < gw; i++) {
          var k = j * gw + i, xx = (i + 0.5) * cs;
          jf[k] = -1; tf[k] = 9;
          if (yy <= V.hY + 0.8) continue;
          V.toPlan(xx, yy, p); PX[k] = p.X; PZ[k] = p.Z;
          fr[k] = V.fresnel(p.Z);
          if (!W.isLake(p.X, p.Z)) continue;
          lake[k] = 1;
          var d = Math.max(0, W.shoreDist(p.X, p.Z)); sd[k] = d;
          /* 画面上でそろった大きさのゆらぎ（遠近の角度と距離の対数で） */
          var u = p.X / p.Z * 7, v = Math.log(p.Z) * 4.2;
          var na = U.noise2(u + 3.1, v + 1.7) * 0.65 + U.noise2(u * 2.7 + 9, v * 2.7) * 0.35;
          /* 横に流れる筋（風で吹きよせられた霜） */
          var nb = U.noise2(u * 1.3 + 20, v * 3.2) * 0.6 + U.noise2(u * 4 + 7, v * 7) * 0.4;
          n1[k] = na; n2[k] = nb;
          key[k] = Math.pow(d + 0.15, 0.85) * (0.55 + 0.9 * na) * (0.85 + 0.3 * nb);
          idx.push(k);
        }
      }
      idx.sort(function (a, b) { return key[a] - key[b]; });
      var nl = idx.length;
      for (i = 0; i < nl; i++) tf[idx[i]] = 0.015 + 0.97 * i / Math.max(1, nl - 1);
      /* 前の画面の状態を引きつぐ（向きを変えたときなど） */
      var o = this.old;
      if (o) {
        for (i = 0; i < nl; i++) {
          k = idx[i];
          var osx = o.cx + o.f * PX[k] / PZ[k], osy = o.hY + o.f * o.hc / PZ[k];
          var oi = Math.floor(osx / o.cs), oj = Math.floor((osy - o.y0) / o.cs);
          if (oi < 0 || oj < 0 || oi >= o.gw || oj >= o.gh) continue;
          var ok = oj * o.gw + oi; if (!o.lake[ok]) continue;
          tf[k] = o.tf[ok]; jf[k] = o.jf[ok];
        }
      }
      this.PX = PX; this.PZ = PZ; this.lake = lake; this.tf = tf; this.jf = jf; this.n1 = n1; this.n2 = n2; this.sd = sd; this.fr = fr;
      this.nLake = Math.max(1, nl);
      this.maskC = U.makeCanvas(gw, gh); this.tintC = U.makeCanvas(gw, gh);
      this.mImg = this.maskC.getContext('2d').createImageData(gw, gh);
      this.tImg = this.tintC.getContext('2d').createImageData(gw, gh);
      this.old = { cx: V.cx, f: V.f, hc: V.hc, hY: V.hY, y0: V.y0, cs: cs, gw: gw, gh: gh, lake: lake, tf: tf, jf: jf };
      /* 模様の層 */
      var s = V.dpr;
      this.crys = U.makeCanvas(V.W * s, V.LH * s); this.det = U.makeCanvas(V.W * s, V.LH * s);
      this.bakeC = null; this.bakeDirty = true;
      this.buckets = {};
      this.tintDirty = true;
      this.paintAll();
    },
    reset: function () {
      this.F = 0; this.J = 0; this.Jrate = 1; this.full = false; this.tFull = -1;
      this.segs = []; this.pend = []; this.cracks = []; this.cpend = []; this.bubbles = []; this.frost = []; this.anchors = [];
      this.old = null;
    },
    /* ---------- 問い合わせ ---------- */
    cellAt: function (x, y) {
      var i = Math.floor(x / this.cs), j = Math.floor((y - V.y0) / this.cs);
      if (i < 0 || j < 0 || i >= this.gw || j >= this.gh) return -1;
      return j * this.gw + i;
    },
    /* 凍っている割合 0〜1 */
    at: function (X, Z) {
      var k = this.cellAt(V.sx(X, Z), V.sy(Z));
      if (k < 0 || !this.lake[k]) return this.F > 0.02 ? 1 : 0;
      return U.sat((this.F - this.tf[k]) / 0.012);
    },
    atScreen: function (x, y) {
      var k = this.cellAt(x, y);
      if (k < 0 || !this.lake[k]) return 0;
      return U.sat((this.F - this.tf[k]) / 0.012);
    },
    thick: function (X, Z) {
      var k = this.cellAt(V.sx(X, Z), V.sy(Z));
      if (k < 0 || this.jf[k] < 0) return 0;
      return this.J - this.jf[k];
    },
    coverage: function () { return this.nFrozen / this.nLake; },
    /* 風が吹いた所は早く凍る（待ち時間を縮める） */
    boost: function (x, y, R, amt) {
      var cs = this.cs, i0 = Math.max(0, Math.floor((x - R) / cs)), i1 = Math.min(this.gw - 1, Math.ceil((x + R) / cs));
      var j0 = Math.max(0, Math.floor((y - R * 0.6 - V.y0) / cs)), j1 = Math.min(this.gh - 1, Math.ceil((y + R * 0.6 - V.y0) / cs));
      var F = this.F;
      for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
        var k = j * this.gw + i; if (!this.lake[k] || this.tf[k] <= F) continue;
        var dx = ((i + 0.5) * cs - x) / R, dy = (V.y0 + (j + 0.5) * cs - y) / (R * 0.6), dd = dx * dx + dy * dy;
        if (dd >= 1) continue;
        var fo = (1 - dd) * (1 - dd) * (0.6 + 0.8 * this.n2[k]);
        this.tf[k] = Math.max(F + 0.002, this.tf[k] - (this.tf[k] - F) * amt * fo);
      }
    },
    /* ---------- 進行 ---------- */
    update: function (dt, T) {
      this.J += dt * this.Jrate;
      var F = this.F, tf = this.tf, jf = this.jf, lake = this.lake, n = tf.length, cnt = 0;
      this.newly.length = 0;
      for (var k = 0; k < n; k++) {
        if (!lake[k]) continue;
        if (jf[k] < 0) {
          if (F >= tf[k] + 0.006) { jf[k] = this.J; this.newly.push(k); cnt++; }
        } else cnt++;
      }
      this.nFrozen = cnt;
      if (this.newly.length) this.spawnFromFront(T);
      /* 厚くなると結晶の模様はうすれ、気泡や霜の花が出てくる */
      var since = this.full ? T - this.tFull : -1;
      this.crysA = since < 0 ? 1 : 1 - 0.62 * U.sstep(4, 26, since);
      if (since > 2 && since < 34 && this.bubbles.length < 170 && Math.random() < dt * 9) this.spawnBubbleCluster(T);
      if (since > 12 && this.frost.length < 260 && Math.random() < dt * 14) this.spawnFrostRandom(T);
    },
    /* ---------- 色（厚さ th で変わる） ---------- */
    color: function (th, n1, n2, sd, fr, out) {
      var s1 = U.sstep(0, 5, th), s2 = U.sstep(5, 16, th), s3 = U.sstep(16, 42, th);
      /* うす氷（ほぼ透明・つや） → 灰色 → 黒い透明な氷 → 厚い所は青緑 → 岸ぞいと筋は白い霜 */
      var r = 190, gg = 204, b = 222, a = 0.2;
      r = U.lerp(r, 78, s1); gg = U.lerp(gg, 92, s1); b = U.lerp(b, 110, s1); a = U.lerp(a, 0.3, s1);
      var dark = 0.8 + 0.4 * n2;
      r = U.lerp(r, 12 * dark, s2); gg = U.lerp(gg, 22 * dark, s2); b = U.lerp(b, 32 * dark, s2); a = U.lerp(a, 0.58, s2);
      var teal = U.sstep(0.3, 0.65, n1) * s3 * 0.85;
      r = U.lerp(r, 32, teal); gg = U.lerp(gg, 82, teal); b = U.lerp(b, 104, teal); a = U.lerp(a, 0.54, teal);
      var wh = U.sstep(26, 62, th) * U.sat(Math.exp(-sd / 2.2) * 0.9 + U.sstep(0.6, 0.85, n1 * 0.45 + n2 * 0.65) * 0.65);
      r = U.lerp(r, 205, wh * 0.9); gg = U.lerp(gg, 218, wh * 0.9); b = U.lerp(b, 232, wh * 0.9);
      var trans = 1 - wh;
      /* 氷の表面は水と同じように空を映す：透明な氷の色は、映りこみの少ない手前ほど見える */
      a = a * (1 - 0.92 * fr * trans) * (1 - wh * 0.4) + wh * 0.5;
      out[0] = r; out[1] = gg; out[2] = b; out[3] = a;
      return out;
    },
    /* 粗い格子の色と形を作る（毎フレームではなく間引いて） */
    updateTint: function (T, force) {
      if (!force && T - this.lastTint < 1 / 15) return;
      this.lastTint = T;
      var md = this.mImg.data, td = this.tImg.data, n = this.tf.length, F = this.F, J = this.J;
      var L = this.light, c = [0, 0, 0, 0];
      for (var k = 0; k < n; k++) {
        var o = k * 4;
        if (!this.lake[k]) { md[o + 3] = 0; td[o + 3] = 0; continue; }
        var fa = U.sat((F - this.tf[k]) / 0.012);
        if (fa <= 0) { md[o + 3] = 0; td[o + 3] = 0; continue; }
        md[o + 3] = fa * 255;
        var th = this.jf[k] >= 0 ? (J - this.jf[k]) * (0.65 + 0.7 * this.n1[k]) : 0;
        this.color(th, this.n1[k], this.n2[k], this.sd[k], this.fr[k], c);
        var a = c[3] * fa;
        /* 氷のふち（先端）は光る */
        if (fa < 1) { var rim = Math.sin(Math.PI * fa) * 0.5; c[0] = U.lerp(c[0], 235, rim); c[1] = U.lerp(c[1], 244, rim); c[2] = U.lerp(c[2], 252, rim); a = Math.max(a, rim * 0.4); }
        td[o] = Math.min(255, c[0] * L[0]); td[o + 1] = Math.min(255, c[1] * L[1]); td[o + 2] = Math.min(255, c[2] * L[2]); td[o + 3] = a * 255;
      }
      this.maskC.getContext('2d').putImageData(this.mImg, 0, 0);
      this.tintC.getContext('2d').putImageData(this.tImg, 0, 0);
      this.buildEdge();
    },
    /* 氷のふち（凍った所と水の境目）の線：粗い格子から等高線を引く */
    buildEdge: function () {
      var e = this.edge || (this.edge = []); e.length = 0;
      var F = this.F; if (F <= 0.004 || F >= 1.01) return;
      var gw = this.gw, gh = this.gh, cs = this.cs, tf = this.tf, lake = this.lake, y0 = V.y0;
      var shoreV = F > 0.02 ? 0.02 : -0.02;
      var val = function (k) { return lake[k] ? F - tf[k] - 0.006 : shoreV; };
      for (var j = 0; j < gh - 1; j++) {
        for (var i = 0; i < gw - 1; i++) {
          var k = j * gw + i;
          var a = val(k), b = val(k + 1), c = val(k + gw + 1), d = val(k + gw);
          var idx = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
          if (idx === 0 || idx === 15) continue;
          if (!lake[k] && !lake[k + 1] && !lake[k + gw] && !lake[k + gw + 1]) continue;
          var x = (i + 0.5) * cs, y = y0 + (j + 0.5) * cs, p = [];
          if ((a > 0) !== (b > 0)) p.push(x + cs * a / (a - b), y);
          if ((b > 0) !== (c > 0)) p.push(x + cs, y + cs * b / (b - c));
          if ((d > 0) !== (c > 0)) p.push(x + cs * d / (d - c), y + cs);
          if ((a > 0) !== (d > 0)) p.push(x, y + cs * a / (a - d));
          if (p.length >= 4) e.push(p[0], p[1], p[2], p[3]);
          if (p.length >= 8) e.push(p[4], p[5], p[6], p[7]);
        }
      }
    },
    drawEdge: function (ctx) {
      var e = this.edge; if (!e || !e.length) return;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (var i = 0; i < e.length; i += 4) { ctx.moveTo(e[i], e[i + 1]); ctx.lineTo(e[i + 2], e[i + 3]); }
      var L = this.light;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(230,240,255,0.07)'; ctx.stroke();
      ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(236,244,255,0.3)'; ctx.stroke();
    },
    /* ---------- 結晶 ---------- */
    bucketOK: function (x, y, max) {
      var k = ((x / 58) | 0) + ',' + ((y / 48) | 0), n = this.buckets[k] || 0;
      if (n >= max) return false;
      this.buckets[k] = n + 1; return true;
    },
    spawnFromFront: function (T) {
      var nw = this.newly, gw = this.gw, cs = this.cs;
      var m = Math.min(nw.length, 40);
      for (var q = 0; q < m; q++) {
        var k = nw[(Math.random() * nw.length) | 0], Z = this.PZ[k], X = this.PX[k];
        if (Z > 55 || Math.random() > 0.17) continue;
        var sx = V.sx(X, Z), sy = V.sy(Z);
        if (!this.bucketOK(sx, sy, 1)) continue;
        /* 開いた水の方向（tf が増える向き） */
        var i = k % gw, j = (k / gw) | 0, gx = 0, gz = 0;
        for (var dj = -2; dj <= 2; dj += 2) for (var di = -2; di <= 2; di += 2) {
          var ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= gw || jj >= this.gh) continue;
          var kk = jj * gw + ii; if (!this.lake[kk]) continue;
          var dt = this.tf[kk] - this.tf[k];
          gx += (this.PX[kk] - X) * dt; gz += (this.PZ[kk] - Z) * dt;
        }
        var ang = Math.atan2(gz, gx) + (Math.random() - 0.5) * 1.1;
        if (!(gx || gz)) ang = Math.random() * U.TAU;
        var len = (0.4 + Math.random() * 1.2) * U.clamp(Z / 6, 0.7, 4);
        if (Math.random() < 0.22) this.spawnStar(X, Z, len * 0.28, T);
        else this.spawnNeedle(X, Z, Math.cos(ang), Math.sin(ang), len, T);
      }
    },
    addSeg: function (x0, z0, x1, z1, t0, dur, w, a) {
      this.pend.push({ x0: x0, z0: z0, x1: x1, z1: z1, t: t0 + dur, w: w, a: a });
    },
    /* 羽根のような針状の結晶（60°ずつ枝分かれ） */
    spawnNeedle: function (X, Z, dx, dz, len, T) {
      var n = Math.max(5, Math.min(14, Math.round(len / 0.07))), v = len / (0.9 + Math.random() * 1.3);
      var w = 0.0035 + Math.random() * 0.003, a = 0.24 + Math.random() * 0.18;
      var px = X, pz = Z, small = V.ppm(Z) * len < 70;
      for (var i = 0; i < n; i++) {
        var u = (i + 1) / n, l = len / n;
        var bend = (Math.random() - 0.5) * 0.06;
        var c = Math.cos(bend), s = Math.sin(bend); var ndx = dx * c - dz * s; dz = dx * s + dz * c; dx = ndx;
        var nx = px + dx * l, nz = pz + dz * l, t0 = T + (i * l) / v;
        this.addSeg(px, pz, nx, nz, t0, l / v, w * (1.2 - u * 0.5), a);
        /* 羽根：前向きの短い小枝が左右にならぶ（先へいくほど短い） */
        if (i > 0 && i < n - 1 && Math.random() < 0.85) {
          var bl = len * 0.13 * Math.pow(1 - u, 0.6) * (0.7 + Math.random() * 0.5);
          for (var sd = -1; sd <= 1; sd += 2) {
            if (Math.random() < 0.12) continue;
            var ba = sd * (0.85 + Math.random() * 0.2), bc = Math.cos(ba), bs = Math.sin(ba);
            var bdx = dx * bc - dz * bs, bdz = dx * bs + dz * bc;
            this.branch(px, pz, bdx, bdz, bl, t0, v * 0.5, w * 0.6, a * 0.7, (!small && Math.random() < 0.25) ? 1 : 0, T);
          }
        }
        px = nx; pz = nz;
      }
      this.anchors.push({ X: px, Z: pz, k: 0 });
    },
    branch: function (X, Z, dx, dz, len, t0, v, w, a, depth) {
      var n = Math.max(2, Math.min(6, Math.round(len / 0.05))), px = X, pz = Z;
      for (var i = 0; i < n; i++) {
        var l = len / n, nx = px + dx * l, nz = pz + dz * l, tt = t0 + i * l / v;
        this.addSeg(px, pz, nx, nz, tt, l / v, w, a);
        if (depth > 0 && i > 0 && Math.random() < 0.5) {
          var sd = Math.random() < 0.5 ? -1 : 1, ba = sd * Math.PI / 3, bc = Math.cos(ba), bs = Math.sin(ba);
          this.branch(px, pz, dx * bc - dz * bs, dz * bc + dx * bs, len * 0.35 * (1 - i / n), tt, v * 0.7, w * 0.8, a * 0.8, 0);
        }
        px = nx; pz = nz;
      }
    },
    /* 星形の結晶（6本の腕に小枝） */
    spawnStar: function (X, Z, R, T) {
      var rot = Math.random() * Math.PI, v = R / (1.4 + Math.random() * 1.2), w = 0.003 + Math.random() * 0.002, a = 0.34 + Math.random() * 0.2;
      var small = V.ppm(Z) * R < 25;
      for (var arm = 0; arm < 6; arm++) {
        var ang = rot + arm * Math.PI / 3, dx = Math.cos(ang), dz = Math.sin(ang);
        var n = small ? 2 : 4, px = X, pz = Z;
        for (var i = 0; i < n; i++) {
          var l = R / n, nx = px + dx * l, nz = pz + dz * l, t0 = T + i * l / v;
          this.addSeg(px, pz, nx, nz, t0, l / v, w * (1.3 - i / n * 0.5), a);
          if (!small && i > 0) {
            for (var sd = -1; sd <= 1; sd += 2) {
              var ba = sd * Math.PI / 3, bc = Math.cos(ba), bs = Math.sin(ba);
              this.branch(px, pz, dx * bc - dz * bs, dz * bc + dx * bs, R * 0.38 * (1 - i / n) * (0.7 + Math.random() * 0.5), t0, v * 0.6, w * 0.7, a * 0.8, 0);
            }
          }
          px = nx; pz = nz;
        }
        this.anchors.push({ X: px, Z: pz, k: 0 });
      }
      /* 中心のうすい六角形 */
      this.addSeg(X, Z, X, Z, T, 0.01, R * 0.18, a * 0.35);
    },
    /* ---------- ひび ---------- */
    spawnCrack: function (X, Z, len, ang, T, speed) {
      var n = Math.max(4, Math.min(26, Math.round(len / (0.05 + Z * 0.004)))), l = len / n, px = X, pz = Z, v = speed || len / 0.35;
      var dx = Math.cos(ang), dz = Math.sin(ang), t0 = T;
      for (var i = 0; i < n; i++) {
        var jit = (Math.random() - 0.5) * 0.7, c = Math.cos(jit), s = Math.sin(jit);
        var ddx = dx * c - dz * s, ddz = dx * s + dz * c;
        var nx = px + ddx * l, nz = pz + ddz * l;
        if (!W.isLake(nx, nz)) break;
        this.cpend.push({ x0: px, z0: pz, x1: nx, z1: nz, t: t0 + l / v, w: 0.006 + Math.random() * 0.004, a: 0.75 });
        if (Math.random() < 0.18 && len > 0.3) {
          var sd = Math.random() < 0.5 ? -1 : 1;
          this.spawnCrackBranch(nx, nz, Math.atan2(ddz, ddx) + sd * (0.5 + Math.random() * 0.6), len * (0.15 + Math.random() * 0.25), t0 + l / v, v);
        }
        px = nx; pz = nz; t0 += l / v;
      }
      this.anchors.push({ X: px, Z: pz, k: 1 });
    },
    spawnCrackBranch: function (X, Z, ang, len, t0, v) {
      var n = Math.max(2, Math.round(len / (0.05 + Z * 0.004))), l = len / n, px = X, pz = Z;
      for (var i = 0; i < n; i++) {
        ang += (Math.random() - 0.5) * 0.6;
        var nx = px + Math.cos(ang) * l, nz = pz + Math.sin(ang) * l;
        this.cpend.push({ x0: px, z0: pz, x1: nx, z1: nz, t: t0 + (i + 1) * l / v, w: 0.004, a: 0.55 });
        px = nx; pz = nz;
      }
    },
    /* たたいた所から放射状の小さなひび */
    spawnStarCrack: function (X, Z, T) {
      var n = 3 + (Math.random() * 3) | 0, R = (0.12 + Math.random() * 0.15) * U.clamp(Z / 5, 0.8, 5), a0 = Math.random() * U.TAU;
      for (var i = 0; i < n; i++) this.spawnCrack(X, Z, R * (0.6 + Math.random() * 0.7), a0 + i * U.TAU / n + (Math.random() - 0.5) * 0.6, T, R / 0.18);
    },
    /* ---------- 気泡・霜の花 ---------- */
    randomIcePoint: function (nearBias) {
      var p = {};
      for (var t = 0; t < 12; t++) {
        var y = V.hY + 6 + Math.pow(Math.random(), nearBias) * (V.H - V.hY - 6), x = Math.random() * V.W;
        V.toPlan(x, y, p);
        if (W.isLake(p.X, p.Z) && this.atScreen(x, y) >= 1 && p.Z < 70) return p;
      }
      return null;
    },
    spawnBubbleCluster: function (T) {
      var p = this.randomIcePoint(0.55); if (!p) return;
      var n = 4 + (Math.random() * 18) | 0, R = (0.08 + Math.random() * 0.4) * U.clamp(p.Z / 5, 0.8, 4);
      var stack = Math.random() < 0.4;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * U.TAU, r = Math.sqrt(Math.random()) * R;
        var b = { X: p.X + Math.cos(a) * r, Z: p.Z + Math.sin(a) * r * 0.8, r: (0.005 + Math.random() * Math.random() * 0.028) * U.clamp(p.Z / 5, 0.8, 3), st: stack ? 2 + (Math.random() * 3) | 0 : 1, t: T + Math.random() * 1.5, done: false };
        this.bubbles.push(b);
      }
    },
    spawnFrostRandom: function (T) {
      var p = this.randomIcePoint(0.7); if (!p) return;
      var n = 1 + (Math.random() * 4) | 0;
      for (var i = 0; i < n; i++) {
        var f = { X: p.X + (Math.random() - 0.5) * 0.3 * p.Z / 5, Z: p.Z + (Math.random() - 0.5) * 0.3 * p.Z / 5, r: (0.01 + Math.random() * 0.022) * U.clamp(p.Z / 5, 0.8, 3), seed: (Math.random() * 1e6) | 0, t: T + Math.random() * 2, done: false };
        this.frost.push(f);
        this.anchors.push({ X: f.X, Z: f.Z, k: 2 });
      }
    },
    /* ---------- 層へ描く ---------- */
    proj: function (X, Z, s, out) { out.x = V.sx(X, Z) * s; out.y = (V.sy(Z) - V.y0) * s; return out; },
    drawSeg: function (bt, q, s) {
      var Zm = (q.z0 + q.z1) * 0.5;
      if (Zm < 0.5) return;
      var x0 = V.sx(q.x0, q.z0) * s, y0 = (V.sy(q.z0) - V.y0) * s, x1 = V.sx(q.x1, q.z1) * s, y1 = (V.sy(q.z1) - V.y0) * s;
      var dx = q.x1 - q.x0, dz = q.z1 - q.z0;
      var w = (dx || dz) ? V.lineW(Zm, dx, dz, q.w) * s : q.w * V.ppm(Zm) * s;
      bt.add(x0, y0, x1, y1, w, q.a);
    },
    paint: function (T, all) {
      var s = V.dpr, x = this.crys.getContext('2d'), i, q;
      var list = all ? this.segs : this.pend, keep = [];
      for (i = 0; i < list.length; i++) {
        q = list[i];
        if (!all && q.t > T) { keep.push(q); continue; }
        this.drawSeg(this.bA, q, s);
        this.drawSeg(this.bB, { x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1, w: q.w * 3.2, a: q.a * 0.13 }, s);
        if (!all) this.segs.push(q);
      }
      if (!all) this.pend = keep;
      if (this.bA.n) { this.bB.flush(x, '210,228,248'); this.bA.flush(x, '238,246,255'); this.bakeDirty = true; }
      /* ひび・気泡・霜の花 */
      var d = this.det.getContext('2d');
      list = all ? this.cracks : this.cpend; keep = [];
      for (i = 0; i < list.length; i++) {
        q = list[i];
        if (!all && q.t > T) { keep.push(q); continue; }
        this.drawSeg(this.bA, q, s);
        this.drawSeg(this.bB, { x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1, w: q.w * 4, a: q.a * 0.2 }, s);
        if (!all) this.cracks.push(q);
      }
      if (!all) this.cpend = keep;
      if (this.bA.n) { this.bB.flush(d, '220,236,250'); this.bA.flush(d, '248,252,255'); this.bakeDirty = true; }
      var bs = this.bubbles, p = {};
      for (i = 0; i < bs.length; i++) {
        var b = bs[i]; if (b.done && !all) continue; if (b.t > T) continue;
        b.done = true; this.bakeDirty = true;
        var cx = V.sx(b.X, b.Z) * s, cy = (V.sy(b.Z) - V.y0) * s, rx = b.r * V.ppm(b.Z) * s, ry = rx * Math.min(0.9, V.hc / b.Z * 1.3);
        if (rx < 0.4) continue;
        for (var st = 0; st < b.st; st++) {
          var oy = st * ry * 1.4, sc = 1 - st * 0.2, al = 0.26 - st * 0.07;
          d.fillStyle = 'rgba(235,244,252,' + al.toFixed(3) + ')';
          d.beginPath(); d.ellipse(cx, cy + oy, rx * sc, ry * sc, 0, 0, U.TAU); d.fill();
          if (rx > 2) { d.strokeStyle = 'rgba(255,255,255,' + (al + 0.2).toFixed(3) + ')'; d.lineWidth = Math.max(0.5, rx * 0.12); d.stroke(); }
        }
      }
      var fs = this.frost;
      for (i = 0; i < fs.length; i++) {
        var f = fs[i]; if (f.done && !all) continue; if (f.t > T) continue;
        f.done = true; this.drawFrost(d, f, s); this.bakeDirty = true;
      }
    },
    /* 霜の花：氷の上に立つ小さな羽毛のようなかたまり */
    drawFrost: function (d, f, s) {
      var cx = V.sx(f.X, f.Z) * s, cy = (V.sy(f.Z) - V.y0) * s, r = f.r * V.ppm(f.Z) * s;
      if (r < 0.7) return;
      var rnd = U.rng(f.seed), n = 10 + (rnd() * 8) | 0;
      var g2 = d.createRadialGradient(cx, cy - r * 0.2, 0, cx, cy - r * 0.2, r);
      g2.addColorStop(0, 'rgba(255,255,255,0.55)'); g2.addColorStop(0.5, 'rgba(240,248,255,0.22)'); g2.addColorStop(1, 'rgba(240,248,255,0)');
      d.fillStyle = g2; d.beginPath(); d.ellipse(cx, cy - r * 0.2, r, r * 0.75, 0, 0, U.TAU); d.fill();
      d.lineCap = 'round'; d.strokeStyle = 'rgba(252,254,255,0.5)'; d.lineWidth = Math.max(0.4, r * 0.06);
      d.beginPath();
      for (var i = 0; i < n; i++) {
        var a = rnd() * U.TAU, l = r * (0.35 + rnd() * 0.6);
        d.moveTo(cx, cy - r * 0.15); d.lineTo(cx + Math.cos(a) * l, cy - r * 0.15 + Math.sin(a) * l * 0.7);
      }
      d.stroke();
    },
    paintAll: function () {
      var s = V.dpr;
      this.crys.getContext('2d').clearRect(0, 0, this.crys.width, this.crys.height);
      this.det.getContext('2d').clearRect(0, 0, this.det.width, this.det.height);
      for (var i = 0; i < this.bubbles.length; i++) this.bubbles[i].done = false;
      for (i = 0; i < this.frost.length; i++) this.frost[i].done = false;
      this.paint(KO.game ? KO.game.T : 0, true);
    },
    /* ---------- 落ち着いたあとは、水面・氷の色・模様を1枚にまとめて描く（軽くする） ---------- */
    rebake: function (drawUnder) {
      var s = V.dpr;
      if (!this.bakeC) this.bakeC = U.makeCanvas(V.W * s, V.LH * s);
      var b = this.bakeC.getContext('2d');
      b.setTransform(s, 0, 0, s, 0, -V.y0 * s);
      b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
      drawUnder(b);
      this.drawTint(b); this.drawLayers(b);
      this.bakeDirty = false;
    },
    drawBaked: function (ctx) {
      ctx.drawImage(this.bakeC, 0, 0, this.bakeC.width, this.bakeC.height, 0, V.y0, V.W, V.LH);
    },
    /* ---------- 画面へ ---------- */
    drawTint: function (ctx) {
      if (this.F <= 0) return;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.tintC, 0, 0, this.gw, this.gh, 0, V.y0, this.maskW, this.maskH);
    },
    drawLayers: function (ctx) {
      if (this.segs.length || this.pend.length) {
        ctx.globalAlpha = this.crysA;
        ctx.drawImage(this.crys, 0, 0, this.crys.width, this.crys.height, 0, V.y0, V.W, V.LH);
        ctx.globalAlpha = 1;
      }
      if (this.cracks.length || this.bubbles.length || this.frost.length)
        ctx.drawImage(this.det, 0, 0, this.det.width, this.det.height, 0, V.y0, V.W, V.LH);
    }
  };
})(window);
