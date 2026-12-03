/* 飛行機の離陸 — 夕方の雲（遠くに浮かぶ雲を、起動時に数値で絵にする）
   雲のかたち（こさ）と、光の通りやすさ（左・右・下から）を一度だけ計算し、
   太陽の高さが変わったら色だけ塗りなおす。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, cam = AP.cam, SK = AP.sky;
  var D = U.DEG;
  var CL = AP.clouds = { list: [] };
  var noise = U.makeNoise(4401);

  /* かたちを作る。kind: 'cu'（わた雲）'sc'（横に広い雲のかたまり）'ci'（すじ雲） */
  function makeShape(kind, w, h, seed) {
    var r = U.rng(seed), n = w * h, den = new Float32Array(n), i, x, y;
    var ox = r() * 100, oy = r() * 100;
    if (kind === 'ci') {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var u = x / w, v = y / h;
        var env = Math.sin(Math.PI * u) * Math.exp(-Math.pow((v - 0.5 - 0.18 * Math.sin(u * 5 + ox)) / 0.24, 2));
        var nn = noise.fbm(u * 3 + ox, v * 14 + oy, 4) * 0.5 + 0.5;
        var st = noise.fbm(u * 9 + ox * 2, v * 3, 3) * 0.5 + 0.5;
        den[y * w + x] = U.sat((env * (0.55 + 0.6 * nn) * st - 0.18) * 1.6) * 0.7;
      }
      return den;
    }
    /* 底のそろった、もこもこの塊をいくつか並べる */
    var blobs = [], nb = kind === 'cu' ? 4 + Math.floor(r() * 3) : 7 + Math.floor(r() * 5);
    var base = kind === 'cu' ? 0.82 : 0.72;
    for (i = 0; i < nb; i++) {
      var bx = 0.14 + 0.72 * (nb === 1 ? 0.5 : i / (nb - 1)) + r.range(-0.05, 0.05);
      var mid = 1 - Math.abs(bx - 0.5) * 2;
      var br = kind === 'cu' ? (0.16 + 0.2 * mid) * r.range(0.8, 1.2) : (0.18 + 0.16 * mid) * r.range(0.7, 1.25);
      blobs.push([bx, base - br * (kind === 'cu' ? 1.0 : 0.65) * r.range(0.75, 1.1), br]);
    }
    var asp = w / h;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var u2 = x / w, v2 = y / h, e = 0;
      for (i = 0; i < nb; i++) {
        var b = blobs[i], dx = (u2 - b[0]) * asp / (kind === 'cu' ? 2 : 2.6), dy = (v2 - b[1]) / (kind === 'cu' ? 1 : 1.25);
        var q = 1 - (dx * dx + dy * dy) / (b[2] * b[2]);
        if (q > e) e = q;
      }
      var nz = noise.fbm(u2 * asp * 2.2 + ox, v2 * 2.6 + oy, 5);
      var bottom = U.sstep(base + 0.05, base - 0.04, v2);
      var dd = (e * 1.5 + nz * 0.75 - 0.2) * bottom;
      den[y * w + x] = U.sat(dd * 2.2);
    }
    return den;
  }

  /* 光の通りやすさ：方向 (lx, ly)［画素］へ数歩たどって、こさをためる */
  function transmit(den, w, h, lx, ly) {
    var out = new Float32Array(w * h), steps = 7;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var acc = 0, px = x, py = y;
      for (var s = 1; s <= steps; s++) {
        px += lx; py += ly;
        var ix = px | 0, iy = py | 0;
        if (ix < 0 || iy < 0 || ix >= w || iy >= h) break;
        acc += den[iy * w + ix];
      }
      out[y * w + x] = Math.exp(-acc * 0.75);
    }
    return out;
  }

  function Cloud(o) {
    this.kind = o.kind; this.x = o.x; this.y = o.y; this.z = o.z; this.wm = o.wm; this.hm = o.hm;
    var sw = o.kind === 'cu' ? 150 : o.kind === 'sc' ? 220 : 240, sh = o.kind === 'cu' ? 80 : o.kind === 'sc' ? 64 : 44;
    this.sw = sw; this.sh = sh;
    this.den = makeShape(o.kind, sw, sh, o.seed);
    var st = o.kind === 'ci' ? 2.5 : 3.2;
    this.tl = transmit(this.den, sw, sh, -st, st * 0.35);   /* 左下から */
    this.tr = transmit(this.den, sw, sh, st, st * 0.35);    /* 右下から */
    this.tb = transmit(this.den, sw, sh, 0, st);            /* 真下から */
    this.cv = document.createElement('canvas'); this.cv.width = sw; this.cv.height = sh;
    this.cx = this.cv.getContext('2d');
    this.img = this.cx.createImageData(sw, sh);
    this.key = -1; this.age = 99;
  }

  CL.init = function () {
    var r = U.rng(2026), L = CL.list;
    L.length = 0;
    function add(kind, az, dist, alt, wm, hm) {
      L.push(new Cloud({ kind: kind, x: Math.sin(az) * dist, z: Math.cos(az) * dist, y: alt, wm: wm, hm: hm, seed: Math.floor(r() * 1e6) }));
    }
    var i, az;
    /* 西（夕日の方）：飛行機が上がっていく先。雲の間を通る */
    add('cu', -88 * D, 6200, 1150, 1500, 700);
    add('cu', -104 * D, 8200, 1350, 2300, 950);
    add('sc', -95 * D, 11000, 1500, 4200, 900);
    add('cu', -78 * D, 9800, 1250, 1900, 800);
    add('cu', -113 * D, 12500, 1600, 2600, 1000);
    add('sc', -70 * D, 15000, 1800, 5200, 1000);
    add('sc', -122 * D, 17000, 1900, 6000, 1100);
    add('ci', -96 * D, 26000, 6500, 16000, 2200);
    add('ci', -60 * D, 30000, 7000, 18000, 2400);
    /* 北から東：夕日に照らされてもも色に光る */
    for (i = 0; i < 9; i++) {
      az = (-40 + i * 17 + r.range(-6, 6)) * D;
      var dist = r.range(9000, 22000);
      add(r() < 0.55 ? 'cu' : 'sc', az, dist, r.range(1300, 2300), r.range(1800, 4200), r.range(600, 1100));
    }
    add('ci', 20 * D, 28000, 6800, 17000, 2200);
    add('ci', 75 * D, 26000, 7200, 16000, 2000);
    add('sc', 110 * D, 16000, 2000, 5200, 1000);
  };

  /* 雲の色：日の当たる色・かげの色 */
  var sunC = [0, 0, 0], ambC = [0, 0, 0], hazC = [0, 0, 0], tmp = [0, 0, 0];
  function bake(c) {
    var P = SK.pal;
    var dist = Math.sqrt(c.x * c.x + c.z * c.z), az = Math.atan2(c.x, c.z);
    /* 高い雲ほど、日が沈んでもしばらく照らされる */
    var dip = Math.sqrt(2 * c.y / 6.371e6);
    var se = SK.sunEl + dip;
    var lit = U.sstep(-0.6 * D, 0.8 * D, se);
    var redden = U.sstep(4 * D, -0.4 * D, se);
    sunC[0] = 1.25 * lit; sunC[1] = (0.86 - 0.5 * redden) * lit; sunC[2] = (0.62 - 0.42 * redden) * lit;
    /* 日の当たらない側：空の色を少し暗く */
    SK.color(Math.sin(az) * 0.95, 0.3, Math.cos(az) * 0.95, ambC);
    ambC[0] = ambC[0] * 0.55 + 0.03; ambC[1] = ambC[1] * 0.55 + 0.03; ambC[2] = ambC[2] * 0.62 + 0.05;
    /* 遠いほど、うしろの空の色にとける */
    var el = Math.atan2(c.y, dist);
    SK.color(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), hazC);
    var haze = 1 - Math.exp(-dist / 45000);
    /* 太陽との位置：横（左右どちらから光るか）と、逆光ぐあい */
    var da = U.adiff(SK.sunAz, az);
    var side = Math.sin(da);                 /* +：太陽は雲の右 */
    var back = U.sat(Math.cos(da));          /* 1：雲の向こうに太陽 */
    var wl = U.sat(-side) * (1 - back * 0.7), wr = U.sat(side) * (1 - back * 0.7), wb = 1 - wl - wr;
    var front = 1 - back;
    var d = c.img.data, den = c.den, tl = c.tl, tr = c.tr, tb = c.tb, n = c.sw * c.sh, k = 0;
    var dk = c.kind === 'ci' ? 0.6 : 1;
    for (var i = 0; i < n; i++, k += 4) {
      var a = den[i];
      if (a < 0.004) { d[k + 3] = 0; continue; }
      var l = tl[i] * wl + tr[i] * wr + tb[i] * wb;
      /* 逆光のときは、うすいふちが光る */
      var rim = back * Math.pow(1 - a, 2) * 1.2;
      var s = l * (0.35 + 0.65 * front) + rim;
      var cr = ambC[0] + sunC[0] * s, cg = ambC[1] + sunC[1] * s, cb = ambC[2] + sunC[2] * s;
      cr += (hazC[0] - cr) * haze; cg += (hazC[1] - cg) * haze; cb += (hazC[2] - cb) * haze;
      tmp[0] = cr; tmp[1] = cg; tmp[2] = cb;
      var t = U.tone(tmp);
      d[k] = t[0] * 255; d[k + 1] = t[1] * 255; d[k + 2] = t[2] * 255;
      d[k + 3] = Math.min(1, a * 1.25) * 255 * dk * (1 - haze * 0.5);
    }
    c.cx.putImageData(c.img, 0, 0);
  }

  CL.bakeAll = function () { for (var i = 0; i < CL.list.length; i++) { bake(CL.list[i]); CL.list[i].age = 0; } };
  /* 1フレームに少しずつ塗りなおす */
  var rr = 0;
  CL.update = function (dt, n) {
    var L = CL.list;
    for (var i = 0; i < L.length; i++) { L[i].x += 7 * dt; L[i].age += dt; }
    for (var j = 0; j < n; j++) { rr = (rr + 1) % L.length; if (L[rr].age > 0.6) { bake(L[rr]); L[rr].age = 0; } }
  };

  /* 画面に出す雲を奥から順に並べる */
  var p = {}, vis = [];
  CL.prepare = function () {
    vis.length = 0;
    var L = CL.list;
    for (var i = 0; i < L.length; i++) {
      var c = L[i];
      cam.proj(c.x, c.y + c.hm * 0.5, c.z, p);
      if (p.s <= 0) continue;
      var w = c.wm * p.s, h = c.hm * p.s;
      if (p.x + w < 0 || p.x - w > cam.W || p.y + h < 0 || p.y - h > cam.H) continue;
      c.sx = p.x; c.sy = p.y; c.w = w; c.h = h; c.d = p.d;
      vis.push(c);
    }
    vis.sort(function (a, b) { return b.d - a.d; });
    return vis;
  };
  /* 奥行き dMin より遠い（または近い）雲を描く */
  CL.draw = function (ctx, farThan, nearThan) {
    for (var i = 0; i < vis.length; i++) {
      var c = vis[i];
      if (c.d <= farThan || c.d > nearThan) continue;
      ctx.drawImage(c.cv, c.sx - c.w * 0.5, c.sy - c.h * 0.5, c.w, c.h);
    }
  };
  /* 点 (x,y,z) がどれだけ雲にかくれているか（0..1）：飛行機が雲に入るとき */
  CL.cover = function (x, y, z) {
    var best = 0, L = CL.list;
    for (var i = 0; i < L.length; i++) {
      var c = L[i];
      if (c.kind === 'ci') continue;
      var dx = (x - c.x) / (c.wm * 0.45), dy = (y - (c.y + c.hm * 0.45)) / (c.hm * 0.5), dz = (z - c.z) / (c.wm * 0.3);
      var q = 1 - (dx * dx + dy * dy + dz * dz);
      if (q > best) best = q;
    }
    return U.sat(best * 2.5);
  };
})(window);
