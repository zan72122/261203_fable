/* 鍾乳洞 — 光（ランタンと照明）、毎フレームの光の地図、ぬれた面のきらめき・つや */
(function (g) {
  'use strict';
  var CV = g.CV, U = CV.U, V = CV.view, C = CV.cave;
  var sstep = U.sstep;

  /* 照明（転機で順に灯る。岩かげに置いてあるので器具は見えない） */
  var FIXED = [
    { x: -2.55, y: -0.78, z: 3.55, I: 1.25, col: [1.0, 0.80, 0.58], soft: 0.5 },
    { x: 2.85, y: -0.70, z: 4.3, I: 1.25, col: [1.0, 0.82, 0.62], soft: 0.5 },
    { x: -2.7, y: -1.25, z: 12.3, I: 2.4, col: [1.0, 0.84, 0.64], soft: 0.6 },
    { x: 2.75, y: -1.25, z: 12.7, I: 2.4, col: [1.0, 0.80, 0.58], soft: 0.6 },
    { x: -0.25, y: -1.3, z: 13.4, I: 1.7, col: [1.0, 0.88, 0.72], soft: 0.5 },
    { x: 0.3, y: 1.2, z: 8.5, I: 0.22, col: [0.95, 0.88, 0.80], soft: 5.0 }
  ];

  var Lg = CV.light = {
    FIXED: FIXED,
    w: [0, 0, 0, 0, 0, 0],
    lantern: { x: -0.9, y: -0.35, z: 3.0, I: 0.5, col: [1.0, 0.70, 0.42], r0: 1.0, r1: 3.4, flick: 1 },
    amb: 0,
    exposure: 1,
    lm: null, lctx: null, img: null,
    S: null,           /* 照明ごとの光（格子ごと） */
    SC: null,          /* 重みをかけた合計（RGB） */
    wKey: '',
    glints: [],
    stat: { ms: 0 }
  };

  /* 光の量 → 掛け算の値（トーン＋ガンマ） */
  var LUTN = 4096, LUTS = 512;   /* E は 0..8 */
  var LUT = new Uint8Array(LUTN);
  function buildLUT() {
    for (var i = 0; i < LUTN; i++) {
      var E = i / LUTS;
      var m = 1 - Math.exp(-E * 1.5);
      /* 写真のように暗い所は暗く（足もとを少しだけ持ち上げる程度） */
      var v = Math.pow(m, 0.6) * 255;
      LUT[i] = v > 255 ? 255 : v;
    }
  }
  buildLUT();

  /* 照明 k が点 p（向き n）を照らす量（やわらかい影つき） */
  function fixedAt(k, px, py, pz, nx, ny, nz) {
    var Lf = FIXED[k];
    var dx = Lf.x - px, dy = Lf.y - py, dz = Lf.z - pz;
    var d2 = dx * dx + dy * dy + dz * dz, dist = Math.sqrt(d2), inv = 1 / dist;
    var ndl = (nx * dx + ny * dy + nz * dz) * inv;
    ndl = (ndl + 0.12) / 1.12;
    if (ndl <= 0) return 0;
    /* 影：照明までの間に岩があるか（やわらかいふち） */
    var sh = 1, ox = px + nx * 0.05, oy = py + ny * 0.05, oz = pz + nz * 0.05;
    var n = Math.max(6, Math.min(34, (dist / 0.16) | 0)), gapAt = C.gapAt;
    for (var s = 1; s < n; s++) {
      var t = s / n, qx = ox + dx * t, qy = oy + dy * t, qz = oz + dz * t;
      var gp = gapAt(qx, qy, qz);
      if (gp <= 0) { sh = 0; break; }
      var pen = gp / (0.06 + 0.12 * t * dist);
      if (pen < sh) sh = pen;
    }
    if (sh <= 0) return 0;
    return ndl * sh * Lf.I / (d2 + Lf.soft);
  }
  function staticOne(k, i) {
    var G = C.G;
    return fixedAt(k, G.PX[i], G.PY[i], G.PZ[i], G.NX[i], G.NY[i], G.NZ[i]);
  }
  Lg.fixedAt = fixedAt;

  /* 育つ石の光（形にそった点ごと）。F は照明ごとの量（照明がつくまで計算しない） */
  Lg.formFixed = function (Ls) {
    var n = Ls.n, F = Ls.F, nf = FIXED.length;
    for (var i = 0; i < n; i++) {
      for (var k = 0; k < nf; k++) F[i * nf + k] = fixedAt(k, Ls.PX[i], Ls.PY[i], Ls.PZ[i], Ls.NX[i], Ls.NY[i], Ls.NZ[i]);
    }
    Ls.fOK = true;
  };
  Lg.formFrame = function (Ls) {
    var n = Ls.n, F = Ls.F, nf = FIXED.length, w = this.w, d = Ls.img.data;
    var any = false;
    for (var k = 0; k < nf; k++) if (w[k] > 0.0005) any = true;
    if (any && !Ls.fOK) this.formFixed(Ls);
    var wr = [], wg = [], wb = [];
    for (k = 0; k < nf; k++) { var c = FIXED[k].col, ww = any ? w[k] : 0; wr.push(ww * c[0]); wg.push(ww * c[1]); wb.push(ww * c[2]); }
    var a0 = this.amb;
    var la = this.lantern, lx = la.x, ly = la.y, lz = la.z;
    var I = la.I * la.flick, cr = la.col[0] * I, cg = la.col[1] * I, cb = la.col[2] * I;
    var r0 = la.r0 * la.r0, r1 = la.r1 * la.r1, ir = 1 / (r1 - r0);
    var ex = this.exposure * LUTS, mx = LUTN - 1;
    var PX = Ls.PX, PY = Ls.PY, PZ = Ls.PZ, NX = Ls.NX, NY = Ls.NY, NZ = Ls.NZ;
    for (var i = 0, p = 0; i < n; i++, p += 4) {
      var er = a0, eg = a0 * 0.95, eb = a0 * 0.88;
      if (any) {
        var b = i * nf;
        for (k = 0; k < nf; k++) { var f = F[b + k]; if (f > 0) { er += f * wr[k]; eg += f * wg[k]; eb += f * wb[k]; } }
      }
      var dx = lx - PX[i], dy = ly - PY[i], dz = lz - PZ[i], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r1) {
        var ndl = (NX[i] * dx + NY[i] * dy + NZ[i] * dz) / Math.sqrt(d2);
        ndl = (ndl + 0.2) * 0.8333;
        if (ndl > 0) {
          var fo = 1;
          if (d2 > r0) { fo = 1 - (d2 - r0) * ir; fo = fo * fo * (3 - 2 * fo); }
          var a = ndl * fo / (d2 + 0.12);
          er += a * cr; eg += a * cg; eb += a * cb;
        }
      }
      var ir_ = (er * ex) | 0, ig = (eg * ex) | 0, ib = (eb * ex) | 0;
      d[p] = LUT[ir_ > mx ? mx : ir_]; d[p + 1] = LUT[ig > mx ? mx : ig]; d[p + 2] = LUT[ib > mx ? mx : ib]; d[p + 3] = 255;
    }
    Ls.ctx.putImageData(Ls.img, 0, 0);
  };

  /* 照明の光を格子に（全体／一部） */
  Lg.buildStatic = function () {
    var G = C.G, N = G.N;
    this.S = [];
    for (var k = 0; k < FIXED.length; k++) {
      var S = new Float32Array(N);
      for (var i = 0; i < N; i++) S[i] = G.MAT[i] ? staticOne(k, i) : 0;
      this.S.push(S);
    }
    this.SC = new Float32Array(N * 3);
    this.wKey = '';
    if (!this.lm) { this.lm = U.makeCanvas(G.LW, G.LH); }
    this.lm.width = G.LW; this.lm.height = G.LH;
    this.lctx = this.lm.getContext('2d');
    this.img = this.lctx.createImageData(G.LW, G.LH);
    var d = this.img.data; for (var p = 3; p < d.length; p += 4) d[p] = 255;
    this.buildGlints();
  };
  Lg.updateRect = function (i0, j0, i1, j1) {
    var G = C.G;
    i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(G.LW - 1, i1); j1 = Math.min(G.LH - 1, j1);
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var idx = j * G.LW + i;
      for (var k = 0; k < FIXED.length; k++) this.S[k][idx] = G.MAT[idx] ? staticOne(k, idx) : 0;
    }
    this.wKey = '';
  };
  function sumStatic() {
    var key = Lg.w.map(function (v) { return v.toFixed(3); }).join(',') + '|' + Lg.amb.toFixed(4);
    if (key === Lg.wKey) return;
    Lg.wKey = key;
    var SC = Lg.SC, N = C.G.N, MAT = C.G.MAT;
    var a = Lg.amb;
    for (var i = 0, p = 0; i < N; i++, p += 3) { SC[p] = a; SC[p + 1] = a * 0.95; SC[p + 2] = a * 0.88; }
    for (var k = 0; k < FIXED.length; k++) {
      var w = Lg.w[k]; if (w <= 0.0005) continue;
      var S = Lg.S[k], c = FIXED[k].col, r = w * c[0], gg = w * c[1], b = w * c[2];
      for (i = 0, p = 0; i < N; i++, p += 3) { var s = S[i]; if (s > 0) { SC[p] += s * r; SC[p + 1] += s * gg; SC[p + 2] += s * b; } }
    }
    for (i = 0, p = 0; i < N; i++, p += 3) if (!MAT[i]) { SC[p] = SC[p + 1] = SC[p + 2] = 0; }
  }

  /* 毎フレーム：光の地図 */
  Lg.compute = function () {
    var t0 = U.now();
    sumStatic();
    var G = C.G, N = G.N, PX = G.PX, PY = G.PY, PZ = G.PZ, NX = G.NX, NY = G.NY, NZ = G.NZ, MAT = G.MAT;
    var SC = this.SC, d = this.img.data;
    var la = this.lantern, lx = la.x, ly = la.y, lz = la.z;
    var I = la.I * la.flick, cr = la.col[0] * I, cg = la.col[1] * I, cb = la.col[2] * I;
    var r0 = la.r0 * la.r0, r1 = la.r1 * la.r1, ir = 1 / (r1 - r0);
    var ex = this.exposure * LUTS, mx = LUTN - 1;
    for (var i = 0, p = 0, q = 0; i < N; i++, p += 4, q += 3) {
      var er = SC[q], eg = SC[q + 1], eb = SC[q + 2];
      if (MAT[i]) {
        var dx = lx - PX[i], dy = ly - PY[i], dz = lz - PZ[i];
        var d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r1) {
          var ndl = (NX[i] * dx + NY[i] * dy + NZ[i] * dz) / Math.sqrt(d2);
          ndl = (ndl + 0.2) * 0.8333;
          if (ndl > 0) {
            var fo = 1;
            if (d2 > r0) { fo = 1 - (d2 - r0) * ir; fo = fo * fo * (3 - 2 * fo); }
            var a = ndl * fo / (d2 + 0.12);
            er += a * cr; eg += a * cg; eb += a * cb;
          }
        }
      }
      var ir_ = (er * ex) | 0, ig = (eg * ex) | 0, ib = (eb * ex) | 0;
      d[p] = LUT[ir_ > mx ? mx : ir_]; d[p + 1] = LUT[ig > mx ? mx : ig]; d[p + 2] = LUT[ib > mx ? mx : ib];
    }
    this.lctx.putImageData(this.img, 0, 0);
    this.stat.ms = U.now() - t0;
  };
  /* 光の地図を絵にかけ合わせる */
  Lg.apply = function (ctx) {
    var G = C.G;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lm, 0, 0, G.LW, G.LH, 0, 0, G.LW * G.cs, G.LH * G.cs);
    ctx.restore();
  };

  /* ある点の明るさ（向きは考えない。しずく・波紋・ちりに使う） */
  Lg.at = function (x, y, z, out) {
    var la = this.lantern;
    var dx = la.x - x, dy = la.y - y, dz = la.z - z, d2 = dx * dx + dy * dy + dz * dz;
    var r0 = la.r0 * la.r0, r1 = la.r1 * la.r1, fo = 1;
    if (d2 > r1) fo = 0; else if (d2 > r0) { fo = 1 - (d2 - r0) / (r1 - r0); fo = fo * fo * (3 - 2 * fo); }
    var a = la.I * la.flick * fo / (d2 + 0.12);
    var r = a * la.col[0], gg = a * la.col[1], b = a * la.col[2];
    for (var k = 0; k < FIXED.length; k++) {
      var w = this.w[k]; if (w <= 0.001) continue;
      var F = FIXED[k], ex = F.x - x, ey = F.y - y, ez = F.z - z;
      var s = w * F.I / (ex * ex + ey * ey + ez * ez + F.soft) * 0.6;
      r += s * F.col[0]; gg += s * F.col[1]; b += s * F.col[2];
    }
    r += this.amb; gg += this.amb; b += this.amb;
    out = out || [0, 0, 0];
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  };

  /* ---------- きらめき（ぬれた表面に映る光の点） ---------- */
  Lg.buildGlints = function () {
    var G = C.G, rnd = U.rng(4242), list = [];
    var tries = 0;
    while (list.length < 900 && tries++ < 20000) {
      var i = (rnd() * G.N) | 0;
      var m = G.sMAT ? G.sMAT[i] : G.MAT[i];
      if (!m || m === C.M.WATER || m === C.M.FORM) continue;
      if (rnd() > G.WET[i]) continue;
      var nx = G.NX[i] + (rnd() - 0.5) * 0.7, ny = G.NY[i] + (rnd() - 0.5) * 0.7, nz = G.NZ[i] + (rnd() - 0.5) * 0.7;
      var l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      var jx = (rnd() - 0.5) * G.cs, jy = (rnd() - 0.5) * G.cs;
      var t = G.TT[i];
      list.push({ x: G.PX[i], y: G.PY[i], z: G.PZ[i], nx: nx / l, ny: ny / l, nz: nz / l, w: 0.4 + 0.6 * rnd(), sz: 0.5 + rnd() * 0.8, ox: jx, oy: jy });
    }
    var st = CV.forms.statics;
    for (var s = 0; s < st.length; s++) for (var q = 0; q < st[s].glints.length; q++) list.push(st[s].glints[q]);
    for (var n = 0; n < list.length; n++) prepGlint(list[n]);
    this.glints = list;
  };
  function prepGlint(gl) {
    var px = gl.x, py = gl.y, pz = gl.z, vl = Math.sqrt(px * px + py * py + pz * pz);
    gl.vx = -px / vl; gl.vy = -py / vl; gl.vz = -pz / vl;
    gl.sx = V.sx(px, pz) + (gl.ox || 0); gl.sy = V.sy(py, pz) + (gl.oy || 0);
    /* 照明ごとの強さは前もって計算 */
    gl.sf = [];
    for (var k = 0; k < FIXED.length; k++) gl.sf.push(specOf(gl, FIXED[k].x, FIXED[k].y, FIXED[k].z) * FIXED[k].I / ((FIXED[k].x - px) * (FIXED[k].x - px) + (FIXED[k].y - py) * (FIXED[k].y - py) + (FIXED[k].z - pz) * (FIXED[k].z - pz) + FIXED[k].soft));
  }
  Lg.prepGlint = prepGlint;
  function specOf(gl, lx, ly, lz) {
    var dx = lx - gl.x, dy = ly - gl.y, dz = lz - gl.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var hx = dx / l + gl.vx, hy = dy / l + gl.vy, hz = dz / l + gl.vz, hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
    var c = (gl.nx * hx + gl.ny * hy + gl.nz * hz) / hl;
    if (c < 0.962) return 0;
    var s = (c - 0.962) / 0.038;
    return s * s * s;
  }

  var dot = null;
  function makeDot() {
    var n = 32; dot = U.makeCanvas(n, n);
    var c = dot.getContext('2d'), gr = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,250,235,0.8)');
    gr.addColorStop(0.3, 'rgba(255,235,200,0.14)'); gr.addColorStop(1, 'rgba(255,220,180,0)');
    c.fillStyle = gr; c.fillRect(0, 0, n, n);
  }
  Lg.drawGlints = function (ctx, extra, time) {
    if (!dot) makeDot();
    var la = this.lantern, w = this.w, I = la.I * la.flick;
    var r0 = la.r0 * la.r0, r1 = la.r1 * la.r1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var lists = [this.glints, extra || []], drawn = 0;
    var tw = Math.sin(time * 0.7);
    for (var li = 0; li < 2; li++) {
      var L = lists[li];
      for (var n = 0; n < L.length; n++) {
        var gl = L[n];
        var s = 0;
        var dx = la.x - gl.x, dy = la.y - gl.y, dz = la.z - gl.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r1) {
          var sp = specOf(gl, la.x, la.y, la.z);
          if (sp > 0) {
            var fo = 1; if (d2 > r0) { fo = 1 - (d2 - r0) / (r1 - r0); fo = fo * fo * (3 - 2 * fo); }
            s += sp * I * fo / (d2 + 0.12);
          }
        }
        var sf = gl.sf;
        if (sf) for (var k = 0; k < sf.length; k++) if (sf[k] > 0 && w[k] > 0) s += sf[k] * w[k];
        s *= gl.w * 1.4;
        if (s < 0.05) continue;
        if (s > 1.4) s = 1.4;
        var sx = gl.sx, sy = gl.sy;
        if (sx === undefined) { sx = V.sx(gl.x, gl.z); sy = V.sy(gl.y, gl.z); }
        var sz = (1.3 + 2.2 * Math.min(1, s)) * gl.sz;
        ctx.globalAlpha = Math.min(1, s * (0.85 + 0.15 * tw));
        ctx.drawImage(dot, sx - sz, sy - sz, sz * 2, sz * 2);
        drawn++;
      }
    }
    ctx.restore();
    this.stat.glints = drawn;
  };

  /* ---------- 鍾乳石のつや（ぬれた円柱にできる縦の光のすじ） ---------- */
  var smp = [];
  Lg.drawSheen = function (ctx, forms) {
    var la = this.lantern, w = this.w;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var fi = 0; fi < forms.length; fi++) {
      var f = forms[fi];
      var Z = f.Z, k = V.f / Z, ax = V.sx(f.X, Z);
      var wpx = f.R * k;
      if (!f.dynamic && (wpx < 4.5 || f.kind === 1)) continue;
      var sheenK = f.kind === 1 ? 0.45 : 1;
      var n = Math.max(6, Math.min(70, Math.round(f.L * k / 3.5)));
      for (var li = -1; li < FIXED.length; li++) {
        var lx, ly, lz, I, cut = false;
        if (li < 0) { lx = la.x; ly = la.y; lz = la.z; I = la.I * la.flick; }
        else { if (w[li] < 0.01) continue; lx = FIXED[li].x; ly = FIXED[li].y; lz = FIXED[li].z; I = FIXED[li].I * w[li]; }
        var any = 0;
        smp.length = 0;
        var top = f.L + (f.join > 0 ? f.ext() * 0.45 * f.join : 0);
        for (var i = 0; i <= n; i++) {
          var s = top * (0.06 + 0.92 * i / n);
          var Y = f.yAt(s), r = f.radius(s);
          var vx = -f.X, vy = -Y, vz = -Z, vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
          var dx = lx - f.X, dy = ly - Y, dz = lz - Z, d2 = dx * dx + dy * dy + dz * dz, dl = Math.sqrt(d2);
          var hx = dx / dl + vx / vl, hy = dy / dl + vy / vl, hz = dz / dl + vz / vl;
          var hh = Math.sqrt(hx * hx + hz * hz) || 1;
          var nhx = hx / hh, nhz = hz / hh;
          if (nhz > -0.05) { smp.push(null); continue; }
          var e = 0.012, dr = (f.radius(s + e) - f.radius(s - e)) / (2 * e), ny = f.kind === 0 ? dr : -dr;
          var nl = Math.sqrt(1 + ny * ny), hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
          var c = (nhx * hx + ny * hy + nhz * hz) / (nl * hl);
          if (c < 0.6) { smp.push(null); continue; }
          var sp = Math.pow((c - 0.6) / 0.4, 6);
          var att = I / (d2 + (li < 0 ? 0.12 : FIXED[li].soft));
          if (li < 0) { var r0 = la.r0 * la.r0, r1 = la.r1 * la.r1; if (d2 > r1) att = 0; else if (d2 > r0) { var fo = 1 - (d2 - r0) / (r1 - r0); att *= fo * fo * (3 - 2 * fo); } }
          var a = sp * att * 0.4 * sheenK;
          /* すじの両はしは細くきえる（とぎれた所が角ばらないように） */
          var qq = i / n; a *= sstep(0, 0.12, qq) * sstep(1, 0.82, qq);
          if (a > 0.75) a = 0.75;
          smp.push({ x: ax + nhx * r * k, y: V.sy(Y, Z), a: a, w: r * k });
          if (a > any) any = a;
        }
        if (any < 0.025) continue;
        var col = li < 0 ? la.col : FIXED[li].col;
        var cs = 'rgb(' + ((200 + 55 * col[0]) | 0) + ',' + ((200 + 55 * col[1]) | 0) + ',' + ((190 + 55 * col[2]) | 0) + ')';
        ctx.fillStyle = cs;
        /* すじは台形をつないで描く（重なりで丸い粒ができないように） */
        for (var layer = 0; layer < 3; layer++) {
          var wk = layer === 0 ? 1.5 : layer === 1 ? 0.75 : 0.3, ak = layer === 0 ? 0.16 : layer === 1 ? 0.3 : 0.75;
          for (var m = 0; m < smp.length - 1; m++) {
            var A = smp[m], B = smp[m + 1];
            if (!A || !B) continue;
            var aa = (A.a + B.a) * 0.5; if (aa < 0.02) continue;
            /* 横に大きくとぶ所（先の細い所など）はつながない */
            if (Math.abs(A.x - B.x) > Math.abs(A.y - B.y) * 1.2 + 0.5) continue;
            var wa = Math.max(0.6, Math.min(5, A.w * 0.13)) * wk, wb = Math.max(0.6, Math.min(5, B.w * 0.13)) * wk;
            ctx.globalAlpha = aa * ak;
            ctx.beginPath();
            ctx.moveTo(A.x - wa, A.y); ctx.lineTo(A.x + wa, A.y);
            ctx.lineTo(B.x + wb, B.y); ctx.lineTo(B.x - wb, B.y);
            ctx.closePath(); ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  };
})(window);
