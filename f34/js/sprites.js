/* 入道雲 — 雲のかけら（パフ）の絵を起動時に作る
   球をいくつも重ねたカリフラワー形の「高さの地図」をつくり、そこから法線・くぼみの暗さ・自分の影を計算して
   数値で持っておく（昼の日の向きと夕方の日の向きの2通り）。
   色が変わる時間帯には、その数値から少しずつ塗りなおす。
   描くときは「空の光の層（ふつうに重ねる）」と「日の光の層（足し算で重ねる）」の2枚を使う。 */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U;
  var SP = NY.sprites = { list: [], puff: [], base: [], anvil: [], ver: 0 };

  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  /* 日の向き（世界：x 右・y 上・z 奥）。太陽は見ている人の左うしろ。 */
  SP.Lw_day = norm([-0.52, 0.72, -0.46]);
  SP.Lw_set = norm([-0.90, 0.07, -0.42]);
  function toSprite(L) { return [L[0], -L[1], -L[2]]; }

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ---------- 高さの地図を球で組み立てる ---------- */
  function splat(hm, sd, W, H, s, kSm) {
    var k = s.k || 1, zf = s.zf || 1, ry = s.r / k;
    var x0 = Math.max(0, Math.floor(s.x - s.r - 3)), x1 = Math.min(W - 1, Math.ceil(s.x + s.r + 3));
    var y0 = Math.max(0, Math.floor(s.y - ry - 3)), y1 = Math.min(H - 1, Math.ceil(s.y + ry + 3));
    var r2 = s.r * s.r;
    for (var y = y0; y <= y1; y++) {
      var dy = (y + 0.5 - s.y) * k, row = y * W;
      for (var x = x0; x <= x1; x++) {
        var dx = x + 0.5 - s.x, d2 = dx * dx + dy * dy, i = row + x;
        var d = Math.sqrt(d2), e = (s.r - d) / (k > 1 ? Math.sqrt(k) : 1);
        if (e > sd[i]) sd[i] = e;
        if (d2 < r2) {
          var hk = s.z + Math.sqrt(r2 - d2) * zf, a = hm[i];
          if (a < -1e8) hm[i] = hk;
          else { /* なめらかな max（ふくらみの間にやわらかい谷ができる） */
            var m = a > hk ? a : hk, df = Math.abs(a - hk), t = kSm - df;
            hm[i] = t > 0 ? m + t * t / (4 * kSm) : m;
          }
        }
      }
    }
  }

  function boxBlur(src, W, H, r) {
    var tmp = new Float32Array(W * H), out = new Float32Array(W * H), x, y, s, n = 2 * r + 1;
    for (y = 0; y < H; y++) {
      var row = y * W; s = 0;
      for (x = -r; x <= r; x++) s += src[row + U.clamp(x, 0, W - 1)];
      for (x = 0; x < W; x++) {
        tmp[row + x] = s / n;
        s += src[row + Math.min(W - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (x = 0; x < W; x++) {
      s = 0;
      for (y = -r; y <= r; y++) s += tmp[U.clamp(y, 0, H - 1) * W + x];
      for (y = 0; y < H; y++) {
        out[y * W + x] = s / n;
        s += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
      }
    }
    return out;
  }

  /* 日の向きに向かって高さの地図をたどり、ほかのふくらみの影に入っているかを調べる */
  var STEPS = [1.5, 3, 5, 7.5, 10.5, 14, 18.5, 24, 31, 40, 52, 67];
  function shadowMap(hm, inside, W, H, L, unit) {
    var out = new Float32Array(W * H);
    var lxy = Math.hypot(L[0], L[1]), dx = L[0] / lxy, dy = L[1] / lxy, slope = L[2] / lxy;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var i = y * W + x;
        if (!inside[i]) continue;
        var h0 = hm[i], occ = 0;
        for (var k = 0; k < STEPS.length; k++) {
          var s = STEPS[k] * unit, px = Math.round(x + dx * s), py = Math.round(y + dy * s);
          if (px < 0 || py < 0 || px >= W || py >= H) break;
          var hs = hm[py * W + px] - (h0 + slope * s);
          if (hs > 0) { var o = hs / (1.5 * unit + 0.22 * s); if (o > occ) occ = o; }
        }
        out[i] = 1 - U.clamp(occ, 0, 1);
      }
    }
    return out;
  }

  /* 法線・光・空の光・不透明度を計算して variant に入れる */
  function shade(v, hm, sd, W, H, opt) {
    var n = W * H, A = new Float32Array(n), inside = new Uint8Array(n), i, x, y;
    var edge = opt.edge;
    for (i = 0; i < n; i++) {
      var a = U.sstep(-edge * 0.35, edge, sd[i]);
      if (opt.alphaMod) a *= opt.alphaMod(i % W, (i / W) | 0);
      A[i] = a;
      if (hm[i] < -1e8) hm[i] = 0;
      if (a > 0.003) inside[i] = 1;
    }
    var blur = boxBlur(boxBlur(hm, W, H, opt.aoR), W, H, opt.aoR);
    /* 雲の中で光が散らばるので、表面の向きは少しぼかしてやわらかく */
    var hs = boxBlur(boxBlur(hm, W, H, opt.nR || 2), W, H, opt.nR || 2);
    var Ld = toSprite(SP.Lw_day), Ls = toSprite(SP.Lw_set), u = opt.unit;
    var shD = shadowMap(hm, inside, W, H, Ld, u), shS = shadowMap(hm, inside, W, H, Ls, u);
    var Dd = new Float32Array(n), Ds = new Float32Array(n), Am = new Float32Array(n);
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        if (!inside[i]) continue;
        var hl = hs[y * W + Math.max(0, x - 1)], hr = hs[y * W + Math.min(W - 1, x + 1)];
        var hu = hs[Math.max(0, y - 1) * W + x], hd = hs[Math.min(H - 1, y + 1) * W + x];
        var nx = -(hr - hl) * 0.5, ny = -(hd - hu) * 0.5, nz = 1, nl = Math.sqrt(nx * nx + ny * ny + 1);
        nx /= nl; ny /= nl; nz /= nl;
        var ao = 1 - U.clamp((blur[i] - hm[i]) / opt.aoK, 0, 1) * 0.38;
        var up = -ny;
        /* 空の光：上向きの面ほど明るく、太陽のある左上の空からも少し */
        var aoA = 1 - U.clamp((blur[i] - hm[i]) / opt.aoK, 0, 1) * 0.55;
        var am = (0.68 + 0.32 * up) * (0.88 + 0.12 * nz) * (0.95 + 0.07 * U.clamp(-nx * 0.6 + up * 0.4, -1, 1)) * aoA;
        if (opt.bottomDark) am *= 1 - opt.bottomDark * U.sstep(opt.cy - opt.R * 0.25, opt.cy + opt.R, y);
        var dd = nx * Ld[0] + ny * Ld[1] + nz * Ld[2], ds = nx * Ls[0] + ny * Ls[1] + nz * Ls[2];
        dd = U.sstep(-0.32, 0.72, dd); ds = U.sstep(-0.22, 0.8, ds);
        var aoD = 0.6 + 0.4 * ao;
        Dd[i] = dd * (0.42 + 0.58 * shD[i]) * aoD;
        Ds[i] = ds * (0.45 + 0.55 * shS[i]) * aoD;
        Am[i] = am;
      }
    }
    v.A = A; v.Dd = Dd; v.Ds = Ds; v.Am = Am; v.inside = inside;
  }

  function finish(v) {
    v.amb = canvas(v.w, v.h); v.sun = canvas(v.w, v.h); v.glow = canvas(v.w, v.h);
    v.ia = v.amb.getContext('2d').createImageData(v.w, v.h);
    v.is = v.sun.getContext('2d').createImageData(v.w, v.h);
    v.bakedVer = -1;
    /* 稲光で内側から光るときの絵（色は固定） */
    var gc = v.glow.getContext('2d'), gi = gc.createImageData(v.w, v.h), d = gi.data, n = v.w * v.h;
    for (var i = 0; i < n; i++) {
      var a = v.A[i]; if (a <= 0.003) continue;
      var k = 0.35 + 0.65 * v.Am[i];
      d[i * 4] = 205; d[i * 4 + 1] = 200; d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.round(a * k * 255);
    }
    gc.putImageData(gi, 0, 0);
    SP.list.push(v);
  }

  /* ---------- もこもこのかけら ---------- */
  function genPuff(seed, isBase, lobe) {
    var W = 256, H = 256, r = U.rng(seed), nz = U.makeNoise(seed * 7 + 3);
    var cx = W * 0.5, cy = H * (isBase ? 0.6 : 0.55), R = W * 0.33;
    var sph = [{ x: cx, y: cy, z: 0, r: R }];
    var n1 = isBase ? 6 : 8, i, k;
    var lvl1 = [];
    for (i = 0; i < n1; i++) {
      var pol = (isBase ? r.range(-1.45, 1.45) : r.range(-1.75, 1.75)) * (0.6 + 0.4 * r());
      var az = r.range(0, Math.PI);
      var d = [Math.sin(pol) * (0.75 + 0.25 * Math.cos(az)), -Math.cos(pol), Math.abs(Math.sin(pol)) * Math.sin(az) * 0.6 + 0.12];
      d = norm(d);
      var rb = R * r.range(0.3, 0.5) * (1 - 0.25 * Math.abs(pol) / 1.75);
      var c = { x: cx + d[0] * (R - rb * 0.5), y: cy + d[1] * (R - rb * 0.5), z: d[2] * (R - rb * 0.5), r: rb, d: d };
      sph.push(c); lvl1.push(c);
    }
    /* 2段目・3段目：上向きのふくらみの上にさらに小さなふくらみ */
    for (i = 0; i < lvl1.length; i++) {
      var b = lvl1[i];
      if (b.d[1] > 0.35) continue;
      var m = 1 + Math.floor(r() * 3);
      for (k = 0; k < m; k++) {
        var dd = norm([b.d[0] + r.range(-0.9, 0.9), b.d[1] - 0.45 + r.range(-0.5, 0.3), Math.max(0.05, b.d[2] + r.range(-0.3, 0.5))]);
        var r2 = b.r * r.range(0.34, 0.52);
        var c2 = { x: b.x + dd[0] * (b.r - r2 * 0.72), y: b.y + dd[1] * (b.r - r2 * 0.72), z: b.z + dd[2] * (b.r - r2 * 0.72), r: r2, d: dd };
        sph.push(c2);
        if (dd[1] < -0.3 && r() < 0.35) {
          var d3 = norm([dd[0] + r.range(-0.7, 0.7), dd[1] - 0.3, Math.max(0.05, dd[2] + r.range(-0.2, 0.4))]);
          var r3 = r2 * r.range(0.35, 0.5);
          sph.push({ x: c2.x + d3[0] * (r2 - r3 * 0.7), y: c2.y + d3[1] * (r2 - r3 * 0.7), z: c2.z + d3[2] * (r2 - r3 * 0.7), r: r3 });
        }
      }
    }
    var n = W * H, hm = new Float32Array(n).fill(-1e9), sd = new Float32Array(n).fill(-1e9);
    for (i = 0; i < sph.length; i++) splat(hm, sd, W, H, sph[i], 9);
    /* こまかなでこぼこ */
    var cutY = cy + R * 0.06;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      i = y * W + x;
      var fn = nz.fbm(x / 13, y / 13, 4);
      if (hm[i] > -1e8) hm[i] += fn * 1.6 + nz.fbm(x / 5 + 50, y / 5, 2) * 0.35;
      sd[i] += fn * 2.4;
      if (isBase) { /* 下を平らに切る（少しぎざぎざ） */
        var cut = cutY + nz.fbm(x / 9 + 30, 3, 3) * 2.5 - y;
        if (cut < sd[i]) sd[i] = cut;
      }
    }
    var v = { kind: isBase ? 'base' : 'puff', w: W, h: H, cx: cx, cy: cy, rad: R };
    /* ふくらみ（ローブ）は下半分を透明にとかして、うしろの雲となじませる */
    var fadeN = U.makeNoise(seed + 5);
    shade(v, hm, sd, W, H, {
      edge: 2.4, aoR: 9, aoK: 18, nR: 2, unit: 1, cy: cy, R: R, bottomDark: isBase ? 0.12 : lobe ? 0.1 : 0.2,
      alphaMod: lobe ? function (x, y) { return U.sstep(cy + R * 0.95, cy + R * 0.1, y + fadeN.fbm(x / 18, y / 18, 3) * R * 0.35); } : null
    });
    if (isBase) {
      /* 下から見上げたときの平らな雲の底（暗い楕円） */
      var rx = 0, ry = R * 0.15, row = Math.round(cutY) * W;
      for (x = 0; x < W; x++) if (v.A[row - 2 * W + x] > 0.5) rx = Math.max(rx, Math.abs(x + 0.5 - cx));
      rx = Math.max(rx * 0.97, R * 0.8);
      for (y = Math.floor(cutY - ry - 2); y <= Math.ceil(cutY + ry + 2); y++) for (x = 0; x < W; x++) {
        i = y * W + x;
        var ex = (x + 0.5 - cx) / rx, ey = (y + 0.5 - cutY) / ry, e = 1 - (ex * ex + ey * ey);
        var en = e + nz.fbm(x / 7, y / 3 + 9, 3) * 0.25;
        if (en <= 0) continue;
        var ua = U.sstep(0, 0.35, en);
        var under = (0.52 + 0.06 * ey) * (0.93 + 0.07 * nz.fbm(x / 10, y / 2, 2));
        var aa = v.A[i];
        v.Am[i] = U.lerp(v.Am[i], under, ua);
        v.Dd[i] *= 1 - ua; v.Ds[i] *= 1 - ua;
        v.A[i] = Math.max(aa, ua);
        v.inside[i] = 1;
      }
    }
    v.baseY = cutY;
    finish(v);
    return v;
  }

  /* ---------- かなとこ雲（平たく広がる氷の雲） ----------
     「前のふち」：上の面がうすく光り、下へいくほど暗くなって透明にとける。すじ状の模様。
     「下面」：かなとこの下側（夕方は下から照らされて光る）。 */
  function genAnvilEdge(seed, thin) {
    var W = 512, H = 192, nz = U.makeNoise(seed * 13 + 1), n = W * H, x, y, i;
    var cx = W * 0.5, a = W * 0.46, b = H * 0.26, cy = H * 0.34;
    var v = { kind: 'anvil', w: W, h: H, cx: cx, cy: cy + b, rad: a, radY: b };
    var A = new Float32Array(n), Dd = new Float32Array(n), Ds = new Float32Array(n), Am = new Float32Array(n), ins = new Uint8Array(n);
    for (x = 0; x < W; x++) {
      var u = (x + 0.5 - cx) / a, au = Math.abs(u);
      var prof = au < 1 ? Math.pow(1 - au * au, 0.35) : 0;
      var top = cy + (1 - prof) * b * 0.9 + nz.fbm(x / 70, 3.3, 3) * b * 0.12 + nz.fbm(x / 18, 8.1, 2) * b * 0.04;
      var depth = b * (thin ? 1.0 : 1.7) * (0.35 + 0.65 * prof);
      for (y = 0; y < H; y++) {
        i = y * W + x;
        var fib = nz.fbm(x / 90, y / 3.6 + 30, 4), fib2 = nz.fbm(x / 30, y / 2 + 70, 3);
        var vv = (y + 0.5 - top) / depth;
        if (vv < -0.2) continue;
        var al = U.sstep(-0.02, 0.06, (y + 0.5 - top) / b) * U.sstep(1.0, 0.35, vv + fib * 0.25);
        al *= U.sstep(1.0, thin ? 0.55 : 0.75, au + fib * 0.18 + fib2 * 0.05);
        if (thin) al *= 0.75 + 0.25 * fib;
        if (al <= 0.003) continue;
        A[i] = al; ins[i] = 1;
        var tex = 1 + 0.10 * fib + 0.05 * fib2;
        /* 上の面は空からの光で明るく、下の面は暗い */
        Am[i] = (0.74 + 0.24 * Math.exp(-Math.max(0, vv) * 4)) * tex;
        Dd[i] = U.clamp((Math.exp(-Math.max(0, vv) * 1.8) * 0.78 + 0.22) * (0.85 + 0.15 * fib) * tex, 0, 1);
        Ds[i] = U.clamp((Math.exp(-Math.max(0, vv) * 2.2) * 0.85 + 0.15) * (0.75 + 0.25 * (1 - u) * 0.5) * tex, 0, 1);
      }
    }
    v.A = A; v.Dd = Dd; v.Ds = Ds; v.Am = Am; v.inside = ins;
    finish(v);
    return v;
  }
  function genAnvilUnder(seed) {
    var W = 384, H = 112, nz = U.makeNoise(seed * 3 + 7), n = W * H, x, y, i;
    var cx = W / 2, cy = H / 2, a = W * 0.46, b = H * 0.4;
    var v = { kind: 'anvil', w: W, h: H, cx: cx, cy: cy, rad: a, radY: b, under: true };
    var A = new Float32Array(n), Dd = new Float32Array(n), Ds = new Float32Array(n), Am = new Float32Array(n), ins = new Uint8Array(n);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x;
      var ex = (x + 0.5 - cx) / a, ey = (y + 0.5 - cy) / b, f = nz.fbm(x / 50, y / 8, 4);
      var al = U.sstep(1.0, 0.4, Math.sqrt(ex * ex + ey * ey) + f * 0.3);
      if (al <= 0.003) continue;
      A[i] = al * 0.7; ins[i] = 1;
      var tex = 1 + 0.12 * f;
      Am[i] = 0.66 * tex; Dd[i] = 0.05; Ds[i] = 0.55 * tex;
    }
    v.A = A; v.Dd = Dd; v.Ds = Ds; v.Am = Am; v.inside = ins;
    finish(v);
    return v;
  }

  SP.init = function () {
    var t0 = g.performance.now(), i;
    for (i = 0; i < 6; i++) SP.puff.push(genPuff(101 + i * 31, false, true));
    SP.solid = [genPuff(601, false, false), genPuff(733, false, false)];
    for (i = 0; i < 2; i++) SP.base.push(genPuff(907 + i * 17, true));
    SP.anvil.push(genAnvilEdge(5, false)); SP.anvil.push(genAnvilEdge(77, false)); SP.anvil.push(genAnvilEdge(19, true));
    SP.under = [genAnvilUnder(3), genAnvilUnder(11)];
    SP.genMs = g.performance.now() - t0;
  };

  /* ---------- 色をぬる ---------- */
  /* pal: { amb:[r,g,b], sun:[r,g,b], mixL: 0（昼の向き）..1（夕方の向き） } */
  function bake(v, pal) {
    var A = v.A, Dd = v.Dd, Ds = v.Ds, Am = v.Am, ins = v.inside, ia = v.ia.data, is = v.is.data, n = v.w * v.h;
    var ar = pal.amb[0] * 255, ag = pal.amb[1] * 255, ab = pal.amb[2] * 255;
    var sr = pal.sun[0] * 255, sg = pal.sun[1] * 255, sb = pal.sun[2] * 255, m = pal.mixL;
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      if (!ins[i]) continue;
      var a = A[i] * 255, am = Am[i], d = Dd[i] + (Ds[i] - Dd[i]) * m;
      ia[j] = ar * am; ia[j + 1] = ag * am; ia[j + 2] = ab * am; ia[j + 3] = a;
      is[j] = sr * d; is[j + 1] = sg * d; is[j + 2] = sb * d; is[j + 3] = a;
    }
    v.amb.getContext('2d').putImageData(v.ia, 0, 0);
    v.sun.getContext('2d').putImageData(v.is, 0, 0);
    v.bakedVer = SP.ver;
  }
  var lastPal = null, rr = 0;
  function palDiff(a, b) {
    if (!a) return 1;
    return Math.max(Math.abs(a.amb[0] - b.amb[0]), Math.abs(a.amb[1] - b.amb[1]), Math.abs(a.amb[2] - b.amb[2]),
      Math.abs(a.sun[0] - b.sun[0]), Math.abs(a.sun[1] - b.sun[1]), Math.abs(a.sun[2] - b.sun[2]), Math.abs(a.mixL - b.mixL) * 0.5);
  }
  /* 色が変わったら、1フレームに数枚ずつ塗りなおす（全部そろうまで同じ色を使う） */
  SP.update = function (pal, perFrame) {
    if (palDiff(lastPal, pal) > 0.006 && (!SP.pending)) {
      lastPal = { amb: pal.amb.slice(), sun: pal.sun.slice(), mixL: pal.mixL };
      SP.ver++; SP.pending = lastPal;
    }
    if (!SP.pending) return;
    var done = 0, L = SP.list;
    for (var k = 0; k < L.length && done < perFrame; k++) {
      var v = L[(rr + k) % L.length];
      if (v.bakedVer !== SP.ver) { bake(v, SP.pending); done++; }
    }
    rr = (rr + done) % L.length;
    var all = true;
    for (k = 0; k < L.length; k++) if (L[k].bakedVer !== SP.ver) { all = false; break; }
    if (all) SP.pending = null;
  };
  SP.bakeAll = function (pal) { SP.pending = null; lastPal = null; SP.update(pal, 99); };
})(window);
