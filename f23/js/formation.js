/* 鍾乳洞 — 鍾乳石・石筍・石柱（形・模様・絵・光の格子への書きこみ） */
(function (g) {
  'use strict';
  var CV = g.CV, U = CV.U, V = CV.view, C = CV.cave;
  var n2 = U.n2, fbm = U.fbm, sstep = U.sstep;

  /* asin の表（-1..1 → 0..1） */
  var AS = new Float32Array(513);
  for (var i = 0; i <= 512; i++) AS[i] = Math.asin(i / 256 - 1) / Math.PI + 0.5;

  var IVORY = [0.92, 0.88, 0.80], CREAM = [0.86, 0.78, 0.65], ORANGE = [0.79, 0.57, 0.37], TAN = [0.68, 0.53, 0.39], BROWN = [0.48, 0.35, 0.25];

  /* 育つ石の共通の形
     kind 0: 鍾乳石（天井から下へ）／ kind 1: 石筍（床から上へ） */
  function Form(o) {
    this.kind = o.kind;
    this.X = o.X; this.Z = o.Z; this.Ya = o.Ya;
    this.L = o.L; this.R = o.R;
    this.Lmax = Math.max(o.Lmax || o.L, o.L); this.Rmax = Math.max(o.Rmax || o.R, o.R);
    this.seed = o.seed || 1;
    this.tipR = o.tipR || 0.006;
    this.gam = o.gam || 1.5;
    this.taper = o.taper || 0.3;
    this.tone = o.tone === undefined ? 0.5 : o.tone;
    this.dynamic = !!o.dynamic;
    this.joinY = 0; this.join = 0; this.joinR = 0;
    this.spr = null; this.sprX = 0; this.sprY = 0; this.sprW = 0; this.sprH = 0;
    this.glints = [];
    this.makeTex();
  }

  /* 左右で少しちがう太さ（ろくろで作ったようにならないように） */
  Form.prototype.side = function (s, right) {
    var sd = this.seed + (right ? 57 : 0);
    return 1 + 0.22 * (n2(s * 5.5 + sd * 1.7, sd * 0.37 + 11) - 0.5) + 0.08 * (n2(s * 17 + sd, sd + 3) - 0.5);
  };
  /* 柱になったとき、先の向こうまでのびる長さ（つなぎ目をなめらかに） */
  Form.prototype.ext = function () { return this.join > 0 ? 0.04 + this.joinR * 2.5 : 0; };
  Form.prototype.yAt = function (s) { return this.kind === 0 ? this.Ya - s : this.Ya + s; };
  Form.prototype.tipY = function () { return this.yAt(this.L); };

  Form.prototype.radius = function (s) {
    var L = this.L, R = this.R, sd = this.seed, r;
    if (s < 0) s = 0;
    if (this.kind === 0) {
      var q = s / (L > 1e-4 ? L : 1e-4); if (q > 1) q = 1;
      r = this.tipR + (R - this.tipR) * Math.pow(1 - q, this.gam);
      r += R * 0.55 * Math.exp(-s / (0.04 + R * 0.7));
      r *= 1 + 0.14 * (n2(s * 9 + sd, sd * 3.1) - 0.5) + 0.025 * Math.sin(s * 55 + sd);
      if (r < this.tipR) r = this.tipR;
    } else {
      var Rd = Math.min(R * 1.1, L * 0.5);
      var hb = L - Rd;
      var rb = R * (1 - this.taper * Math.min(1, s / (L > 0.01 ? L : 0.01)));
      rb *= 1 + 0.012 * Math.sin(s * 31 + sd) + 0.2 * (n2(s * 4 + sd, sd) - 0.5) + 0.07 * (n2(s * 13 + sd, sd + 2) - 0.5);
      if (s > hb) { var k = (s - hb) / Rd; r = rb * Math.pow(k < 1 ? 1 - k * k : 0, 0.42); } else r = rb;
      r += R * 0.5 * Math.exp(-s / (0.03 + R * 0.35));
    }
    if (this.join > 0) {
      var y = this.yAt(s), w = 0.08 + this.joinR * 3, dj = (y - this.joinY) / w;
      var rj = this.join * this.joinR * Math.exp(-dj * dj * 0.8);
      if (rj > r) r = rj;
    }
    return r;
  };
  /* 付け根で岩にとけこむ（絵も光の格子も同じ） */
  Form.prototype.fadeAt = function (s) {
    return sstep(-0.01, this.kind === 0 ? 0.05 + this.R * 0.5 : 0.02 + this.R * 0.25, s);
  };

  var RASTER_STATIC = /[?&]rs=1/.test(g.location.search);
  function hsh(i) { var x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); }
  /* 模様（付け根を原点にした円筒の展開図） */
  Form.prototype.makeTex = function () {
    var Lm = this.Lmax + 0.25;
    var Zs = Math.max(2, this.Z);
    var pxLen = Lm * V.f / Zs * Math.min(V.dpr, 2);
    var TR = Math.max(24, Math.min(1000, Math.ceil(pxLen)));
    /* 横の細かさは、画面での太さに合わせる */
    var TC = Math.max(12, Math.min(128, Math.ceil(this.Rmax * V.f / Zs * Math.min(V.dpr, 2) * 2.4)));
    this.TR = TR; this.TC = TC; this.ds = Lm / TR;
    var tex = this.tex = new Uint8Array(TR * TC * 3);
    var sd = this.seed, tone = this.tone, Rm = this.Rmax, kind = this.kind;
    var p = 0;
    for (var r = 0; r < TR; r++) {
      var s = (r + 0.5) * this.ds;
      for (var c = 0; c < TC; c++, p += 3) {
        var a = ((c + 0.5) / TC - 0.5) * Math.PI * Rm;
        var cr, cg, cb, t;
        if (kind === 0) {
          var pp = fbm(a * 3.5 + sd, s * 2.2 + sd * 0.3, 3);
          t = sstep(0.36, 0.7, pp) * (0.45 + 0.55 * tone);
          cr = CREAM[0] + (ORANGE[0] - CREAM[0]) * t; cg = CREAM[1] + (ORANGE[1] - CREAM[1]) * t; cb = CREAM[2] + (ORANGE[2] - CREAM[2]) * t;
          var st = n2(a * 26 + sd * 5, s * 0.9);
          t = sstep(0.66, 0.86, st) * 0.55;
          cr += (TAN[0] * 0.9 - cr) * t; cg += (TAN[1] * 0.9 - cg) * t; cb += (TAN[2] * 0.9 - cb) * t;
          var kb = 0.8 + 0.2 * sstep(0, 0.25, s);
          var ring = Math.sin(s * 120 + 3 * n2(a * 2.0, s * 5 + sd));
          var flute = n2(a * 16 + sd * 2, s * 0.7 + sd);
          var k = kb * (1 + 0.025 * ring) * (0.86 + 0.24 * flute) * (0.94 + 0.12 * hsh(r * 131 + c * 7 + sd));
          cr *= k; cg *= k; cb *= k;
        } else {
          var pq = fbm(a * 2.5 + sd, s * 3 + sd, 3);
          t = sstep(0.3, 0.6, pq) * 0.6 + 0.4;
          cr = IVORY[0] + (CREAM[0] - IVORY[0]) * t; cg = IVORY[1] + (CREAM[1] - IVORY[1]) * t; cb = IVORY[2] + (CREAM[2] - IVORY[2]) * t;
          t = (0.25 + 0.6 * sstep(0.45, 0.8, pq)) * (0.45 + 0.55 * tone);
          cr += (ORANGE[0] - cr) * t; cg += (ORANGE[1] - cg) * t; cb += (ORANGE[2] - cb) * t;
          var band = n2(s * 9 + sd, 0.3 + a * 0.6);
          var ring2 = Math.sin(s * 70 + 3 * n2(a * 1.5, s * 4));
          var flow = n2(a * 12 + sd * 2, s * 1.1 + sd);
          var k2 = (0.95 + 0.05 * band) * (1 + 0.006 * ring2) * (0.82 + 0.3 * flow) * (0.92 + 0.12 * hsh(r * 131 + c * 7 + sd));
          cr *= k2; cg *= k2; cb *= k2;
          t = sstep(0.09, 0.0, s) * 0.6;
          cr += (BROWN[0] - cr) * t; cg += (BROWN[1] - cg) * t; cb += (BROWN[2] - cb) * t;
        }
        tex[p] = cr > 1 ? 255 : cr * 255; tex[p + 1] = cg > 1 ? 255 : cg * 255; tex[p + 2] = cb > 1 ? 255 : cb * 255;
      }
    }
  };

  /* 画面上の範囲（CSS px） */
  Form.prototype.screenBox = function () {
    var Z = this.Z, k = V.f / Z, ax = V.sx(this.X, Z);
    var ex = this.ext();
    var y0 = this.kind === 0 ? this.Ya + 0.03 : this.Ya + this.L + 0.02 + ex, y1 = this.kind === 0 ? this.Ya - this.L - 0.02 - ex : this.Ya - 0.03;
    var rmax = 0, n = 24;
    for (var i = 0; i <= n; i++) { var r = this.radius(this.L * i / n); if (r > rmax) rmax = r; }
    if (this.join > 0) rmax = Math.max(rmax, this.join * this.joinR);
    var hw = rmax * k * 1.2 + 2;
    return { x0: ax - hw, x1: ax + hw, y0: V.sy(y0, Z) - 2, y1: V.sy(y1, Z) + 2, ax: ax, k: k };
  };

  var tmpCanvas = null;
  /* 絵を作る（1画素ずつ。sp = CSS px あたりの画素） */
  Form.prototype.render = function (sp) {
    var b = this.screenBox();
    var w = Math.max(2, Math.ceil((b.x1 - b.x0) * sp)), h = Math.max(2, Math.ceil((b.y1 - b.y0) * sp));
    var cv = this.spr;
    if (!cv) cv = this.spr = U.makeCanvas(w, h);
    else if (cv.width < w || cv.height < h) { cv.width = Math.max(w, cv.width); cv.height = Math.max(h, cv.height); }
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(w, h), d = img.data;
    /* 育つ石：色（ふちの外まで不透明）と形（透明度）を分けて持つ。光は毎フレームかける */
    var dyn = this.dynamic, mcv = null, mctx = null, mimg = null, md = null, pad = dyn ? 2.5 : 1;
    if (dyn) {
      mcv = this.msk;
      if (!mcv) mcv = this.msk = U.makeCanvas(w, h);
      else if (mcv.width < w || mcv.height < h) { mcv.width = Math.max(w, mcv.width); mcv.height = Math.max(h, mcv.height); }
      mctx = mcv.getContext('2d'); mimg = mctx.createImageData(w, h); md = mimg.data;
    }
    var Z = this.Z, k = b.k, axp = (b.ax - b.x0) * sp, kind = this.kind;
    var tex = this.tex, TR = this.TR, TC = this.TC, ds = this.ds, L = this.L, X = this.X;
    var shTT = C.G.shTT, cs = C.G.cs;
    for (var y = 0; y < h; y++) {
      var syc = b.y0 + (y + 0.5) / sp;
      var Y = (V.cy - syc) * Z / V.f;
      var s = kind === 0 ? this.Ya - Y : Y - this.Ya;
      var exS = this.ext();
      if (s < -0.02 || s > L + exS + 0.002) continue;
      var r = this.radius(s), hw = r * k * sp;
      if (hw < 0.3) continue;
      var hwL = hw * this.side(s, false), hwR = hw * this.side(s, true);
      var fade = this.fadeAt(s);
      if (exS > 0 && s > L && kind === 0) fade *= sstep(L + exS, L + exS * 0.35, s);
      if (fade <= 0) continue;
      var tr = (s / ds) | 0; if (tr < 0) tr = 0; else if (tr >= TR) tr = TR - 1;
      var rowBase = tr * TC * 3;
      /* 先のほうは白く透きとおる */
      var tipW = 0, tipA = 1;
      if (kind === 0) { var dt = L - s; tipW = Math.exp(-Math.max(0, dt) / 0.06) * 0.75; if (dt < 0.03 && this.join <= 0) tipA = 0.82; }
      else { tipW = Math.exp(-Math.max(0, L - s) / 0.05) * 0.4; }
      tipW *= 1 - this.join;
      var Dax = Math.sqrt(X * X + Y * Y + Z * Z);
      var x0 = Math.max(0, Math.floor(axp - hwL - pad)), x1 = Math.min(w - 1, Math.ceil(axp + hwR + pad));
      for (var x = x0; x <= x1; x++) {
        var dxp = x + 0.5 - axp, hwS = dxp < 0 ? hwL : hwR;
        var u = dxp / hwS, au = u < 0 ? -u : u;
        if (au >= 1 + pad / hwS) continue;
        var al = (1 - au) * hwS + 0.5; al = al > 1 ? 1 : al < 0 ? 0 : al;
        al *= fade * tipA;
        /* 柱のつなぎ目でのびた部分は、ふちをぼかして相手の石にとけこませる */
        var xf = 0;
        if (exS > 0) {
          if (kind === 1) { xf = sstep(L - exS * 0.25, L + exS * 0.8, s); al *= 1 - xf; }
          else if (s > L) { xf = 1; al *= sstep(1.0, 0.45, au); }
        }
        if (!dyn && al <= 0.01) continue;
        /* 手前の岩にかくれる所 */
        var sxc = b.x0 + (x + 0.5) / sp;
        var st = C.tAt(sxc, syc);
        if (st < Dax - r - 0.06) { if (!dyn) continue; al = 0; }
        var uu = u > 1 ? 1 : u < -1 ? -1 : u;
        var tcf = AS[((uu + 1) * 256) | 0] * TC - 0.5; if (tcf < 0) tcf = 0; else if (tcf > TC - 1.001) tcf = TC - 1.001;
        var tc = tcf | 0, fr = tcf - tc;
        var ti = rowBase + tc * 3;
        var cz = Math.sqrt(1 - uu * uu);
        var limb = 0.68 + 0.32 * cz + (0.24 - 0.24 * cz) * xf;
        var cr = tex[ti] + (tex[ti + 3] - tex[ti]) * fr, cg = tex[ti + 1] + (tex[ti + 4] - tex[ti + 1]) * fr, cb = tex[ti + 2] + (tex[ti + 5] - tex[ti + 2]) * fr;
        if (tipW > 0) { cr += (242 - cr) * tipW; cg += (236 - cg) * tipW; cb += (222 - cb) * tipW; }
        var p = (y * w + x) * 4;
        d[p] = cr * limb; d[p + 1] = cg * limb; d[p + 2] = cb * limb;
        if (dyn) { d[p + 3] = 255; md[p + 3] = al * 255; } else d[p + 3] = al * 255;
      }
    }
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.putImageData(img, 0, 0);
    if (dyn) { mctx.clearRect(0, 0, mcv.width, mcv.height); mctx.putImageData(mimg, 0, 0); }
    this.sprX = b.x0; this.sprY = b.y0; this.sprW = w; this.sprH = h; this.sprS = sp;
    this.box = b;
    if (dyn) this.prepLight();
  };

  /* 育つ石の光の点（画面の上に粗く並べ、形の上の位置と向きを持つ） */
  Form.prototype.prepLight = function () {
    var b = this.box, st = Math.max(2.5, C.G.cs * 0.8);
    var nx = Math.ceil((b.x1 - b.x0) / st) + 3, ny = Math.ceil((b.y1 - b.y0) / st) + 3, n = nx * ny;
    var Ls = this.lit;
    if (!Ls || Ls.cap < n) {
      Ls = this.lit = { cap: n, PX: new Float32Array(n), PY: new Float32Array(n), PZ: new Float32Array(n), NX: new Float32Array(n), NY: new Float32Array(n), NZ: new Float32Array(n), F: new Float32Array(n * 6), cv: U.makeCanvas(nx, ny) };
    }
    if (Ls.cv.width !== nx || Ls.cv.height !== ny) { Ls.cv.width = nx; Ls.cv.height = ny; }
    Ls.ctx = Ls.cv.getContext('2d');
    Ls.img = Ls.ctx.createImageData(nx, ny);
    Ls.n = n; Ls.nx = nx; Ls.ny = ny; Ls.st = st; Ls.fOK = false;
    var Z = this.Z, k = b.k, ax = b.ax, kind = this.kind, X = this.X, e = 0.012;
    var sMax = this.L + this.ext();
    for (var j = 0; j < ny; j++) {
      var sy = b.y0 + (j - 1) * st;
      var Y = (V.cy - sy) * Z / V.f;
      var s = kind === 0 ? this.Ya - Y : Y - this.Ya;
      if (s < 0.004) s = 0.004; else if (s > sMax) s = sMax;
      var Yc = this.yAt(s);
      var r = this.radius(s), hw = Math.max(0.5, r * k);
      var dr = (this.radius(s + e) - this.radius(s - e)) / (2 * e), nyv = kind === 0 ? dr : -dr;
      var hwL = hw * this.side(s, false), hwR = hw * this.side(s, true);
      for (var i = 0; i < nx; i++) {
        var idx = j * nx + i;
        var dx = b.x0 + (i - 1) * st - ax;
        var u = dx / (dx < 0 ? hwL : hwR);
        if (u < -0.97) u = -0.97; else if (u > 0.97) u = 0.97;
        var cz = Math.sqrt(1 - u * u);
        Ls.PX[idx] = X + u * r; Ls.PY[idx] = Yc; Ls.PZ[idx] = Z - cz * r;
        var l = Math.sqrt(1 + nyv * nyv);
        Ls.NX[idx] = u / l; Ls.NY[idx] = nyv / l; Ls.NZ[idx] = -cz / l;
      }
    }
  };
  var litTmp = null;
  /* 色 × 光 → 形で切りぬいて描く */
  Form.prototype.drawLit = function (ctx) {
    if (!this.spr || !this.lit) return;
    var w = this.sprW, h = this.sprH, sp = this.sprS, Ls = this.lit;
    if (!litTmp) litTmp = U.makeCanvas(w, h);
    if (litTmp.width < w || litTmp.height < h) { litTmp.width = Math.max(w, litTmp.width); litTmp.height = Math.max(h, litTmp.height); }
    var t = litTmp.getContext('2d');
    t.globalCompositeOperation = 'copy';
    t.drawImage(this.spr, 0, 0, w, h, 0, 0, w, h);
    t.globalCompositeOperation = 'multiply';
    t.imageSmoothingEnabled = true;
    var o = -0.5 * Ls.st * sp;
    t.drawImage(Ls.cv, 0, 0, Ls.nx, Ls.ny, o - Ls.st * sp, o - Ls.st * sp, Ls.nx * Ls.st * sp, Ls.ny * Ls.st * sp);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(this.msk, 0, 0, w, h, 0, 0, w, h);
    t.globalCompositeOperation = 'source-over';
    ctx.drawImage(litTmp, 0, 0, w, h, this.sprX, this.sprY, w / sp, h / sp);
  };
  Form.prototype.draw = function (ctx) {
    if (!this.spr) return;
    ctx.drawImage(this.spr, 0, 0, this.sprW, this.sprH, this.sprX, this.sprY, this.sprW / this.sprS, this.sprH / this.sprS);
  };

  /* 光の格子へ書きこむ（法線・位置・材質） */
  Form.prototype.raster = function () {
    var G = C.G, cs = G.cs, LW = G.LW, LH = G.LH;
    var b = this.screenBox();
    var Z = this.Z, k = b.k, ax = b.ax, kind = this.kind, X = this.X;
    var j0 = Math.max(0, Math.floor(b.y0 / cs)), j1 = Math.min(LH - 1, Math.ceil(b.y1 / cs));
    var e = 0.012;
    for (var j = j0; j <= j1; j++) {
      var syc = (j + 0.5) * cs;
      var Y = (V.cy - syc) * Z / V.f;
      var s = kind === 0 ? this.Ya - Y : Y - this.Ya;
      if (s < 0 || s > this.L + this.ext()) continue;
      /* 付け根（岩にとけこむところ）は岩の光のままにする */
      if (this.fadeAt(s) < 0.92) continue;
      var r = this.radius(s), hw = r * k;
      if (hw < cs * 0.35) continue;
      var dr = (this.radius(s + e) - this.radius(s - e)) / (2 * e);
      var ny = kind === 0 ? dr : -dr;
      var hwL = hw * this.side(s, false), hwR = hw * this.side(s, true);
      var i0 = Math.max(0, Math.floor((ax - hwL) / cs)), i1 = Math.min(LW - 1, Math.ceil((ax + hwR) / cs));
      for (var i = i0; i <= i1; i++) {
        var dxc = (i + 0.5) * cs - ax;
        var u = dxc / (dxc < 0 ? hwL : hwR);
        if (u <= -1 || u >= 1) continue;
        var cz = Math.sqrt(1 - u * u);
        var px = X + u * r, pz = Z - cz * r, py = Y;
        var dist = Math.sqrt(px * px + py * py + pz * pz);
        var idx = j * LW + i;
        if (dist > G.TT[idx] + 0.02) continue;
        var nx = u, nz = -cz, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
        G.PX[idx] = px; G.PY[idx] = py; G.PZ[idx] = pz;
        G.NX[idx] = nx / l; G.NY[idx] = ny / l; G.NZ[idx] = nz / l;
        G.TT[idx] = dist; G.MAT[idx] = C.M.FORM;
      }
    }
    this.cellBox = [Math.floor(b.x0 / cs) - 1, j0 - 1, Math.ceil(b.x1 / cs) + 1, j1 + 1];
  };

  /* きらめく点（ぬれた表面） */
  Form.prototype.makeGlints = function (rnd) {
    var b = this.screenBox();
    var area = (b.x1 - b.x0) * (b.y1 - b.y0);
    var n = Math.max(2, Math.min(36, Math.round(area / 160)));
    var gl = this.glints = [];
    for (var i = 0; i < n; i++) {
      var s = this.L * (0.04 + 0.96 * rnd());
      if (this.fadeAt(s) < 0.5) continue;
      var phi = (rnd() * 2 - 1) * 1.35;
      var r = this.radius(s), e = 0.012;
      var dr = (this.radius(s + e) - this.radius(s - e)) / (2 * e);
      var ny = this.kind === 0 ? dr : -dr;
      var nx = Math.sin(phi), nz = -Math.cos(phi);
      /* 表面の小さなでこぼこで向きをばらす */
      nx += (rnd() - 0.5) * 0.5; ny += (rnd() - 0.5) * 0.5; nz += (rnd() - 0.5) * 0.3;
      var l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      var Y = this.yAt(s);
      gl.push({ x: this.X + Math.sin(phi) * r, y: Y, z: this.Z - Math.cos(phi) * r, nx: nx / l, ny: ny / l, nz: nz / l, w: 0.6 + 0.4 * rnd(), sz: 0.5 + rnd() * 0.7 });
    }
  };

  /* ---------- 静かな（育たない）石の配置 ---------- */
  var statics = [];
  var straws = [];
  var drapes = [];

  /* ---------- カーテン（ドレープ） ---------- */
  function drapeAt(d, t, out) {
    /* 天井につく線（少し曲がる）＋ひだで前後にゆれる */
    var px = d.X1 - d.X0, pz = d.Z1 - d.Z0, pl = Math.sqrt(px * px + pz * pz);
    var nx = -pz / pl, nz = px / pl;
    var bend = d.bend * Math.sin(t * Math.PI);
    var ph = t * d.nF * Math.PI * 2 + d.seed + 0.8 * Math.sin(t * 7.3 + d.seed);
    var o = d.amp * Math.sin(ph) * (0.6 + 0.4 * Math.sin(t * Math.PI));
    var X = d.X0 + px * t + nx * (bend + o), Z = d.Z0 + pz * t + nz * (bend + o);
    var Yt = C.ceilY(X, Z) + 0.02;
    /* 下のふち：まん中ほど長く、ひだごとに少しちがう */
    var env = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.6);
    var L = d.L * env * (0.82 + 0.18 * Math.sin(ph * 0.5 + 1.3) + 0.12 * (n2(t * 9 + d.seed, d.seed) - 0.5));
    /* ひだの向き（横向きの法線）を、見る人の側へ */
    var dph = d.nF * Math.PI * 2, dox = nx * d.amp * Math.cos(ph) * dph, doz = nz * d.amp * Math.cos(ph) * dph;
    var tx = px + dox, tz = pz + doz, tl = Math.sqrt(tx * tx + tz * tz);
    var hx = -tz / tl, hz = tx / tl;
    var vx = -X, vz = -Z, vl = Math.sqrt(vx * vx + vz * vz); vx /= vl; vz /= vl;
    var fac = hx * vx + hz * vz; if (fac < 0) { hx = -hx; hz = -hz; fac = -fac; }
    out.X = X; out.Z = Z; out.Yt = Yt; out.L = L; out.face = fac;
    /* 光は左上の手前から来るとして、ひだの明暗を少しつける */
    out.key = Math.max(0, hx * -0.55 + hz * -0.83);
    return out;
  }
  var dtmp = {};
  function drapeBox(d) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i <= 40; i++) {
      drapeAt(d, i / 40, dtmp);
      var sx = V.sx(dtmp.X, dtmp.Z), st = V.sy(dtmp.Yt, dtmp.Z), sb = V.sy(dtmp.Yt - dtmp.L, dtmp.Z);
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (st < y0) y0 = st; if (sb > y1) y1 = sb;
    }
    if (x1 < 0 || x0 > V.W || y1 < 0 || y0 > V.H) return null;
    return { x0: x0 - 2, x1: x1 + 2, y0: y0 - 2, y1: y1 + 3 };
  }
  function drawDrape(ctx, ac, d, sp) {
    var b = drapeBox(d); if (!b) return;
    var w = Math.max(2, Math.ceil((b.x1 - b.x0) * sp)), h = Math.max(2, Math.ceil((b.y1 - b.y0) * sp));
    var cv = U.makeCanvas(w, h), c = cv.getContext('2d'), img = c.createImageData(w, h), dt = img.data;
    var n = Math.ceil((b.x1 - b.x0) * sp * 3) + 20;
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      drapeAt(d, t, dtmp);
      if (dtmp.L < 0.004) continue;
      var X = dtmp.X, Z = dtmp.Z, Yt = dtmp.Yt, L = dtmp.L;
      var px = Math.floor((V.sx(X, Z) - b.x0) * sp);
      if (px < 0 || px >= w) continue;
      var yT = (V.sy(Yt, Z) - b.y0) * sp, yB = (V.sy(Yt - L, Z) - b.y0) * sp;
      var dist = Math.sqrt(X * X + Yt * Yt + Z * Z);
      var shade = (0.7 + 0.3 * dtmp.face) * (0.84 + 0.3 * dtmp.key);
      var y0 = Math.max(0, Math.floor(yT)), y1 = Math.min(h - 1, Math.ceil(yB));
      for (var y = y0; y <= y1; y++) {
        var f = (y + 0.5 - yT) / (yB - yT); if (f < 0) f = 0;
        var al = Math.min(1, yB - (y + 0.5) + 0.5);
        if (al <= 0) continue;
        var v = f * L;                 /* 天井からの長さ（m） */
        al *= sstep(0.0, 0.05, v);     /* 付け根は岩にとけこむ */
        var sxx = b.x0 + (px + 0.5) / sp, syy = b.y0 + (y + 0.5) / sp;
        if (C.tAt(sxx, syy) < dist - 0.12) continue;
        /* しま模様（ベーコンのような帯）：下のふちに平行 */
        /* 帯は下のふちに平行。太さも濃さも不ぞろい */
        var q = (L - v) * 11 + 1.6 * n2(t * 5 + d.seed, v * 3);
        var band = n2(q + d.seed * 0.7, 0.5) * 0.65 + n2(q * 3.1 + 7, 1.5) * 0.35;
        band = sstep(0.35, 0.75, band);
        var cr = CREAM[0] + (ORANGE[0] - CREAM[0]) * band * 0.7, cg = CREAM[1] + (ORANGE[1] - CREAM[1]) * band * 0.7, cb = CREAM[2] + (ORANGE[2] - CREAM[2]) * band * 0.7;
        var band2 = n2(q * 2.3 + d.seed, t * 2 + 4);
        var tb = sstep(0.7, 0.85, band2) * 0.4;
        cr += (BROWN[0] - cr) * tb; cg += (BROWN[1] - cg) * tb; cb += (BROWN[2] - cb) * tb;
        /* 下のふちは薄くて白っぽく透ける */
        var edge = Math.exp(-(L - v) / 0.025) * 0.5;
        cr += (0.95 - cr) * edge; cg += (0.92 - cg) * edge; cb += (0.86 - cb) * edge;
        var k = shade * (0.9 + 0.12 * hsh(i * 7 + y * 131));
        var p = (y * w + px) * 4;
        dt[p] = Math.min(255, cr * k * 255); dt[p + 1] = Math.min(255, cg * k * 255); dt[p + 2] = Math.min(255, cb * k * 255); dt[p + 3] = al * 255;
      }
    }
    c.putImageData(img, 0, 0);
    ctx.drawImage(cv, 0, 0, w, h, b.x0, b.y0, w / sp, h / sp);
    ac.drawImage(cv, 0, 0, w, h, b.x0, b.y0, w / sp, h / sp);
  }
  function placeStatic(sites) {
    statics = []; straws = []; drapes = [];
    var G = C.G, LW = G.LW, LH = G.LH, M = C.M;
    var rnd = U.rng(20261203);
    /* 育つ石のまわりは空けておく（手前に重ならないように） */
    var excl = [];
    for (var i = 0; i < sites.length; i++) {
      var st = sites[i];
      var zc = st.Z, kk = V.f / zc, ax = V.sx(st.X, zc);
      var top = C.ceilY(st.X, zc), bot = st.pool ? C.Yw : C.floorY(st.X, zc);
      var hw = (st.rw || 0.32) * kk + 14;
      excl.push({ x0: ax - hw, x1: ax + hw, y0: V.sy(top + 0.1, zc) - 10, y1: V.sy(bot, zc) + 10, z: zc, X: st.X });
    }
    function blocked(bx, Z) {
      for (var i = 0; i < excl.length; i++) {
        var e = excl[i];
        if (Z > e.z - 0.3) continue;
        if (bx.x1 > e.x0 && bx.x0 < e.x1 && bx.y1 > e.y0 && bx.y0 < e.y1) return true;
      }
      return false;
    }
    var placed = [];
    function near(X, Z, d) {
      for (var i = 0; i < placed.length; i++) { var p = placed[i], dx = p.X - X, dz = p.Z - Z; if (dx * dx + dz * dz < d * d) return true; }
      return false;
    }
    /* 天井の点が見えているか */
    function visibleAt(X, Y, Z) {
      var sx = V.sx(X, Z), sy = V.sy(Y, Z);
      if (sx < -30 || sx > V.W + 30 || sy < -60 || sy > V.H) return false;
      var d = Math.sqrt(X * X + Y * Y + Z * Z);
      return C.tAt(Math.max(0, Math.min(V.W - 1, sx)), Math.max(0, Math.min(V.H - 1, sy))) > d - 0.35;
    }
    function addTite(X, Z, L, R, opt) {
      var Ya = C.ceilY(X, Z);
      /* 急な壁からは生えない（下を向いた天井だけ） */
      var gx = (C.ceilY(X + 0.05, Z) - C.ceilY(X - 0.05, Z)) / 0.1, gz = (C.ceilY(X, Z + 0.05) - C.ceilY(X, Z - 0.05)) / 0.1;
      if (gx * gx + gz * gz > 1.0) return false;
      if (!visibleAt(X, Ya - 0.05, Z)) return false;
      var fl = C.floorY(X, Z), room = Ya - Math.max(fl, C.Yw);
      if (room < 0.35) return false;
      if (L > room * 0.66) L = room * 0.66;
      if (near(X, Z, 0.06 + R * 1.8)) return false;
      var f = new Form({ kind: 0, X: X, Z: Z, Ya: Ya + 0.02, L: L, R: R, seed: (rnd() * 900) | 0, gam: (opt && opt.gam) || 1.2 + rnd() * 0.9, tone: rnd(), tipR: 0.004 + rnd() * 0.003 });
      var bx = f.screenBox();
      if (bx.x1 - bx.x0 < 1.6 || bx.y1 - bx.y0 < 3) return false;
      if (blocked(bx, Z)) return false;
      placed.push({ X: X, Z: Z }); statics.push(f);
      return f;
    }
    /* カーテン状の鍾乳石（ななめの天井を水が伝ってできる、ひだのある薄い幕） */
    var DR = [
      { X0: -1.5, Z0: 8.6, X1: -2.75, Z1: 8.3, L: 0.75, nF: 6 },
      { X0: 1.6, Z0: 9.4, X1: 2.85, Z1: 9.8, L: 0.8, nF: 7 },
      { X0: -1.85, Z0: 11.4, X1: -2.9, Z1: 11.0, L: 0.6, nF: 5 },
      { X0: 1.95, Z0: 11.9, X1: 3.0, Z1: 11.5, L: 0.6, nF: 5 },
      { X0: -1.7, Z0: 6.4, X1: -2.55, Z1: 6.7, L: 0.5, nF: 4 }
    ];
    for (var di = 0; di < DR.length; di++) {
      var dd = DR[di];
      dd.seed = 40 + di * 13; dd.bend = (rnd() - 0.5) * 0.4;
      /* ひだは浅め（折り返して重ならない深さ） */
      var plen = Math.sqrt((dd.X1 - dd.X0) * (dd.X1 - dd.X0) + (dd.Z1 - dd.Z0) * (dd.Z1 - dd.Z0));
      dd.amp = plen * (0.45 + 0.2 * rnd()) / (2 * Math.PI * dd.nF);
      var mx = (dd.X0 + dd.X1) / 2, mz = (dd.Z0 + dd.Z1) / 2;
      var bb = drapeBox(dd);
      if (!bb || blocked(bb, mz)) continue;
      drapes.push(dd);
      for (var tq = 0; tq <= 1.001; tq += 0.2) placed.push({ X: dd.X0 + (dd.X1 - dd.X0) * tq, Z: dd.Z0 + (dd.Z1 - dd.Z0) * tq });
    }
    /* 割れ目にそって並ぶ鍾乳石（水は割れ目からしみ出す） */
    var nl = 0;
    for (var li = 0; li < 9; li++) {
      var X0 = -2.8 + rnd() * 5.6, Z0 = 5 + rnd() * 9, an = rnd() * Math.PI, len = 1.0 + rnd() * 2.6;
      var cx = Math.cos(an), cz = Math.sin(an);
      for (var a = 0; a < len; a += 0.1 + rnd() * 0.22) {
        var q = a / len, bump = Math.sin(q * Math.PI);
        var X1 = X0 + cx * (a - len / 2) + (rnd() - 0.5) * 0.08, Z1 = Z0 + cz * (a - len / 2) + (rnd() - 0.5) * 0.08;
        var back1 = sstep(10.8, 12.8, Z1);
        var L1 = (0.04 + (0.35 + 0.8 * back1) * bump * Math.pow(rnd(), 1.4)) * (0.6 + 0.6 * rnd());
        var R1 = 0.01 + 0.075 * Math.pow(L1 / 1.1, 0.8) * (0.7 + 0.6 * rnd());
        if (addTite(X1, Z1, L1, R1)) nl++;
      }
    }
    /* 奥の天井：たれ下がる鍾乳石のカーテン（池に映る） */
    var tries = 0, cnt = 0;
    while (tries++ < 2200 && cnt < 46) {
      var Xb = -3.4 + rnd() * 7.2, Zb = 11.2 + rnd() * 3.4;
      var r1 = rnd();
      var Lb = 0.12 + 1.25 * Math.pow(r1, 1.3);
      var Rb = 0.016 + 0.1 * Math.pow(Lb / 1.3, 0.8) * (0.7 + 0.6 * rnd());
      if (addTite(Xb, Zb, Lb, Rb)) cnt++;
    }
    /* 天井のあちこち */
    tries = 0; cnt = 0;
    while (tries++ < 2600 && cnt < 40) {
      var ci = (rnd() * LW) | 0, cj = (rnd() * LH * 0.75) | 0, idx = cj * LW + ci;
      var mat = G.MAT[idx];
      if (mat !== M.CEIL && mat !== M.WALL) continue;
      if (G.NY[idx] > -0.2) continue;
      var X = G.PX[idx], Z = G.PZ[idx];
      if (Z < 3.2 || Z > 16) continue;
      var L = 0.04 + 0.85 * Math.pow(rnd(), 2.4);
      var R = 0.012 + 0.09 * Math.pow(L / 1.2, 0.8) * (0.7 + 0.6 * rnd());
      if (addTite(X, Z, L, R)) cnt++;
    }
    /* 奥の石柱（もう出会ってしまった柱） */
    var cols = [[-1.75, 13.75, 0.15, 0.2], [2.35, 13.4, 0.13, 0.17], [-3.0, 11.6, 0.1, 0.14]];
    for (var cc = 0; cc < cols.length; cc++) {
      var Xc = cols[cc][0], Zc = cols[cc][1];
      var top = C.ceilY(Xc, Zc), bot = C.floorY(Xc, Zc);
      if (bot < C.Yw + 0.01 || top - bot < 0.5) continue;
      var gap = top - bot, jy = bot + gap * 0.47;
      var ft = new Form({ kind: 0, X: Xc, Z: Zc, Ya: top + 0.03, L: top - jy, R: cols[cc][2], seed: 300 + cc * 7, gam: 1.4, tone: 0.6 });
      var fm = new Form({ kind: 1, X: Xc, Z: Zc, Ya: bot - 0.03, L: jy - bot, R: cols[cc][3], seed: 320 + cc * 7, tone: 0.6 });
      ft.join = fm.join = 1; ft.joinY = fm.joinY = jy; ft.joinR = fm.joinR = cols[cc][3] * 0.8;
      if (blocked(ft.screenBox(), Zc) || blocked(fm.screenBox(), Zc)) continue;
      statics.push(ft); statics.push(fm); placed.push({ X: Xc, Z: Zc });
    }
    /* 床の石筍（奥の岸・棚の上） */
    tries = 0; cnt = 0;
    while (tries++ < 1500 && cnt < 11) {
      var X2 = -3.2 + rnd() * 6.8, Z2 = 6 + rnd() * 9;
      var fl2 = C.floorY(X2, Z2);
      if (fl2 < C.Yw + 0.015) continue;
      if (C.poolSD(X2, Z2) < 0.25) continue;
      var c2 = C.ceilY(X2, Z2);
      if (c2 - fl2 < 0.7) continue;
      /* 見えている床の上だけ */
      var sxx = V.sx(X2, Z2), syy = V.sy(fl2, Z2);
      if (sxx < 0 || sxx > V.W || syy < 0 || syy > V.H) continue;
      var tt = C.tAt(sxx, syy - 2), dd = Math.sqrt(X2 * X2 + fl2 * fl2 + Z2 * Z2);
      if (tt < dd - 0.15) continue;
      if (near(X2, Z2, 0.35)) continue;
      var H2 = 0.14 + 0.6 * Math.pow(rnd(), 1.3) * Math.min(1, (c2 - fl2) / 2.2);
      var R2 = 0.035 + 0.045 * rnd() + H2 * 0.09;
      var f2 = new Form({ kind: 1, X: X2, Z: Z2, Ya: fl2 - 0.02, L: H2, R: R2, seed: (rnd() * 900) | 0, tone: 0.5 + 0.5 * rnd(), taper: 0.4 + 0.3 * rnd() });
      var bx2 = f2.screenBox();
      if (blocked(bx2, Z2)) continue;
      placed.push({ X: X2, Z: Z2 }); statics.push(f2); cnt++;
      /* 真上に小さな鍾乳石 */
      var f3 = new Form({ kind: 0, X: X2 + (rnd() - 0.5) * 0.02, Z: Z2, Ya: c2 + 0.02, L: 0.08 + rnd() * 0.3 * (c2 - fl2) * 0.4, R: R2 * 0.7, seed: (rnd() * 900) | 0, tone: rnd() });
      if (!blocked(f3.screenBox(), Z2)) statics.push(f3);
    }
    /* ストロー（細い管）の群れ：線で描く */
    tries = 0;
    while (tries++ < 3000 && straws.length < 70) {
      var ci2 = (rnd() * LW) | 0, cj2 = (rnd() * LH * 0.7) | 0, id2 = cj2 * LW + ci2;
      if (G.MAT[id2] !== M.CEIL || G.NY[id2] > -0.5) continue;
      var Xs = G.PX[id2], Zs = G.PZ[id2];
      if (Zs < 3 || Zs > 15) continue;
      /* かたまって生える */
      var cl = U.n2(Xs * 1.7 + 3, Zs * 1.7 + 1);
      if (cl < 0.62) continue;
      var Ys = C.ceilY(Xs, Zs), Ls = 0.015 + 0.12 * Math.pow(rnd(), 2.5);
      var sx0 = V.sx(Xs, Zs), sy0 = V.sy(Ys, Zs), sy1 = V.sy(Ys - Ls, Zs);
      var bb = { x0: sx0 - 2, x1: sx0 + 2, y0: sy0, y1: sy1 };
      if (blocked(bb, Zs)) continue;
      straws.push({ X: Xs, Y: Ys, Z: Zs, L: Ls, x: sx0, y0: sy0, y1: sy1, w: Math.max(0.5, 0.008 * V.f / Zs) });
    }
    statics.sort(function (a, b) { return b.Z - a.Z; });
    if (RASTER_STATIC) for (var q = 0; q < statics.length; q++) statics[q].raster();
    var grnd = U.rng(99);
    for (q = 0; q < statics.length; q++) statics[q].makeGlints(grnd);
  }
  /* 静かな石の形だけ（池の映り込みを石の上に重ねないため） */
  var alphaCv = null;
  function drawStatic(ctx) {
    var sp = Math.min(V.dpr, 2);
    var aw = Math.ceil(V.W * 0.5), ah = Math.ceil(V.H * 0.5);
    if (!alphaCv) alphaCv = U.makeCanvas(aw, ah); else { alphaCv.width = aw; alphaCv.height = ah; }
    var ac = alphaCv.getContext('2d');
    ac.setTransform(0.5, 0, 0, 0.5, 0, 0);
    for (var di = 0; di < drapes.length; di++) drawDrape(ctx, ac, drapes[di], sp);
    for (var i = 0; i < statics.length; i++) {
      var f = statics[i];
      f.render(sp); f.draw(ctx); f.draw(ac);
      f.spr = null;
    }
    /* ストロー */
    ctx.lineCap = 'round';
    for (var j = 0; j < straws.length; j++) {
      var s = straws[j];
      ctx.strokeStyle = 'rgba(222,208,182,0.55)';
      ctx.lineWidth = Math.min(1.2, s.w);
      ctx.beginPath(); ctx.moveTo(s.x, s.y0); ctx.lineTo(s.x, s.y1); ctx.stroke();
    }
  }

  CV.Form = Form;
  CV.forms = {
    get statics() { return statics; },
    get straws() { return straws; },
    get drapes() { return drapes; },
    get alpha() { return alphaCv; },
    placeStatic: placeStatic,
    drawStatic: drawStatic
  };
})(window);
