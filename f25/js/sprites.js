/* 氷山が生まれる — 起動時に作りおく絵（塊の各面・氷のかけら・しぶきの霧・浮かぶ氷・新しい氷山） */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, L = IB.light.L;

  var SP = IB.sprites = { ready: false, chips: [], brash: [], puffs: [] };
  var queue = [];

  /* 1画素ずつ絵を作る仕事（行ごとに時間を分ける）。fn(px, py, out) は out[0..3] に色と不透明度を入れる */
  function pixelJob(w, h, fn, done) {
    var c = U.makeCanvas(w, h), img = new ImageData(c.width, c.height), d = img.data, y = 0, o4 = [0, 0, 0, 0];
    return function (budget) {
      var t0 = g.performance.now();
      while (y < h) {
        for (var x = 0; x < w; x++) {
          o4[3] = 255; fn(x, y, o4);
          var o = (y * w + x) * 4;
          d[o] = o4[0]; d[o + 1] = o4[1]; d[o + 2] = o4[2]; d[o + 3] = o4[3];
        }
        y++;
        if (g.performance.now() - t0 > budget) return false;
      }
      c.getContext('2d').putImageData(img, 0, 0);
      done(c);
      return true;
    };
  }

  /* ---------- 塊の各面 ---------- */
  function blockJobs(b) {
    var ppm = Math.min(16, 1.15 * cam.base.f / b.z0 * V.dpr);
    b.ppm = ppm;
    var Hm = 0, sum = 0, n = 0;
    for (var u = 0; u <= b.w; u += 0.25) { var t = b.topAt(u); Hm = Math.max(Hm, t); sum += t; n++; }
    b.Hmax = Hm + 0.5; b.Htop = sum / n;
    b.faces = {};
    var tw = Math.ceil(b.w * ppm), th = Math.ceil(b.Hmax * ppm), c = [0, 0, 0];
    var tops = new Float32Array(tw);
    for (var i = 0; i < tw; i++) tops[i] = b.topAt((i + 0.5) / ppm);
    /* 前の面（崖と同じ模様・同じ光） */
    queue.push(pixelJob(tw, th, function (px, py, o) {
      var u = (px + 0.5) / ppm, v = b.Hmax - (py + 0.5) / ppm, top = tops[px];
      var a = U.sat((top - v) * ppm + 0.5);
      if (a <= 0) { o[3] = 0; return; }
      S.cliffPixel(b.x0 + u, v, top, 0, -1, 0.05, 0, b.z0, c);
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = a * 255;
    }, function (cv) { b.faces.front = { c: cv, w: b.w, h: b.Hmax }; }));
    /* 後ろ・横・上の面は倒れるときにしか見えないので半分の細かさ */
    var hp = ppm * 0.5, htw = Math.ceil(b.w * hp), hth = Math.ceil(b.Hmax * hp);
    /* 後ろの面（割れたばかりの青い氷） */
    queue.push(pixelJob(htw, hth, function (px, py, o) {
      var u = (px + 0.5) / hp, v = b.Hmax - (py + 0.5) / hp;
      var top = b.Htop + 2 * N.n1(u / 4, 81);
      var a = U.sat((top - v) * hp + 0.5);
      if (a <= 0) { o[3] = 0; return; }
      S.shadeScar(b.x1 - u + 13, v, 0, 1, c);
      o[0] = c[0] * 0.9; o[1] = c[1] * 0.95; o[2] = c[2]; o[3] = a * 255;
    }, function (cv) { b.faces.back = { c: cv, w: b.w, h: b.Hmax }; }));
    /* 横の面（左・右）: 割れ口の白っぽい青 */
    var sw = Math.ceil(b.t * hp);
    ['left', 'right'].forEach(function (side, si) {
      var t0 = si ? b.topAt(b.w - 0.3) : b.topAt(0.3);
      queue.push(pixelJob(sw, hth, function (px, py, o) {
        var t = (px + 0.5) / hp, v = b.Hmax - (py + 0.5) / hp;
        var top = U.lerp(t0, b.Htop, U.sat(t / b.t)) + 1.2 * N.n1(t / 2 + si * 9, 82);
        var a = U.sat((top - v) * hp + 0.5);
        if (a <= 0) { o[3] = 0; return; }
        S.shadeIce(t * 1.3 + 300 + si * 50, v, si ? 1 : -1, 0, 0.55, c);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = a * 255;
      }, function (cv) { b.faces[side] = { c: cv, w: b.t, h: b.Hmax }; }));
    });
    /* 上の面（雪）。前のふちは前の面のぎざぎざに合わせて欠ける */
    queue.push(pixelJob(htw, sw, function (px, py, o) {
      var u = (px + 0.5) / hp, t = b.t - (py + 0.5) / hp;   /* py=0 が奥 */
      /* 前のふちは少しだけぎざぎざに（大きく欠くと陰影だけが空に残るので） */
      var cut = 0.6 + 0.6 * N.n1(u / 2.5, 83);
      var a = U.sat((t - cut) * hp + 0.5);
      if (a <= 0) { o[3] = 0; return; }
      S.shadeSnow(u, t, c);
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = a * 255;
    }, function (cv) { b.faces.top = { c: cv, w: b.w, h: b.t }; }));
  }

  /* ---------- 小さな氷のかけら（崖から落ちる） ---------- */
  function chipJob(k) {
    var r = U.rng(900 + k), sz = 40, R = sz * 0.5 - 2;
    var nv = 6 + Math.floor(r() * 5), pts = [];
    for (var i = 0; i < nv; i++) { var a = i / nv * U.TAU + r() * 0.5; pts.push([Math.cos(a) * R * (0.55 + 0.45 * r()), Math.sin(a) * R * (0.6 + 0.4 * r())]); }
    var blue = r() * 0.8, c = [0, 0, 0];
    function inside(x, y) {
      var ins = false;
      for (var i = 0, j = nv - 1; i < nv; j = i++) {
        var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
      }
      return ins;
    }
    return pixelJob(sz, sz, function (px, py, o) {
      var x = px + 0.5 - sz / 2, y = py + 0.5 - sz / 2, n = 0;
      for (var s2 = 0; s2 < 4; s2++) if (inside(x + (s2 & 1 ? 0.25 : -0.25), y + (s2 & 2 ? 0.25 : -0.25))) n++;
      if (!n) { o[3] = 0; return; }
      /* 面ごとに向きの違うかけら */
      var cl = N.cell(px / 9 + k * 3, py / 9);
      var lx = (N.hash(cl.id) - 0.5) * 1.6, ly = (N.hash(cl.id + 3) - 0.5) * 1.4;
      var d = U.sat(0.55 - lx * L.x * 0.9 + ly * 0.5);
      var b = U.sat(blue + 0.3 * N.n2(px / 6, py / 6));
      c[0] = U.lerp(120, 250, d) - 60 * b; c[1] = U.lerp(150, 250, d) - 10 * b; c[2] = U.lerp(190, 252, d) + 6 * b;
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = n / 4 * 255;
    }, function (cv) { SP.chips[k] = cv; });
  }

  /* ---------- 霧（しぶき）の雲：いくつかの丸いかたまりが重なった形。左上が日なた ---------- */
  function puffJob(k) {
    var sz = 112, c0 = sz / 2, r = U.rng(300 + k), blobs = [];
    for (var i = 0; i < 8; i++) {
      var a = r() * U.TAU, d = Math.pow(r(), 0.7) * 0.34;
      blobs.push([Math.cos(a) * d, Math.sin(a) * d * 0.9, 0.18 + r() * 0.16]);
    }
    function dens(x, y) {
      var v = 0;
      for (var i = 0; i < blobs.length; i++) { var dx = x - blobs[i][0], dy = y - blobs[i][1], rr = blobs[i][2]; v += Math.exp(-(dx * dx + dy * dy) / (rr * rr)); }
      return v + 0.35 * N.fbm(x * 3 + k * 5, y * 3, 4);
    }
    return pixelJob(sz, sz, function (px, py, o) {
      var x = (px + 0.5 - c0) / c0, y = (py + 0.5 - c0) / c0, rr = Math.sqrt(x * x + y * y);
      var d = dens(x, y);
      var ef = U.sat((1 - rr) * 1.8);
      var a = U.sstep(0.12, 1.3, d) * ef * ef * 0.95;
      if (a <= 0) { o[3] = 0; return; }
      /* 光の来る方向（左上）へ少しずらした密度との差で陰影（やわらかく） */
      var dl = dens(x - 0.07, y - 0.06);
      var lit = U.sat(0.62 + (d - dl) * -1.0 - y * 0.22);
      o[0] = U.lerp(170, 255, lit); o[1] = U.lerp(186, 252, lit); o[2] = U.lerp(204, 246, lit); o[3] = a * 255;
    }, function (cv) { SP.puffs[k] = cv; });
  }
  /* 水滴（やわらかい丸） */
  function dropSprite() {
    var c = U.makeCanvas(16, 16), x = c.getContext('2d');
    var gr = x.createRadialGradient(8, 8, 0, 8, 8, 8);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(245,250,252,0.85)'); gr.addColorStop(1, 'rgba(235,245,250,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 16, 16);
    SP.drop = c;
  }

  /* ---------- 浮かぶ小さな氷（横から見た形・水面の下は青くすける） ---------- */
  function brashJob(k) {
    var r = U.rng(500 + k), w = 64, h = 40, wl = 26;   /* wl: 水面の行 */
    var hh = 4 + r() * 12, ww = 22 + r() * 9, ph = r() * 10, blue = r() * 0.7, c = [0, 0, 0];
    return pixelJob(w, h, function (px, py, o) {
      var x = (px + 0.5 - w / 2) / ww, y = (wl - py - 0.5);
      if (Math.abs(x) > 1) { o[3] = 0; return; }
      var top = hh * Math.pow(1 - x * x, 0.6) * (0.75 + 0.25 * N.n1(x * 3 + ph, 91)) + 1.2 * N.n1(x * 9 + ph, 92);
      var bot = -(hh * 0.9 + 4) * Math.pow(1 - x * x, 0.5);
      if (y > top + 0.5 || y < bot) { o[3] = 0; return; }
      var a = U.sat(top - y + 0.5);
      var lit = U.sat(0.65 - x * 0.45 + 0.2 * N.n2(px / 5 + k, py / 5));
      if (y >= 0) {
        c[0] = U.lerp(150, 250, lit) - 50 * blue; c[1] = U.lerp(176, 252, lit) - 8 * blue; c[2] = U.lerp(206, 252, lit);
        if (y < 1.2) { c[0] *= 0.82; c[1] *= 0.9; c[2] *= 0.95; }
      } else {
        /* 水の下：青緑にすけて、深いほど消える */
        var dd = U.sat(-y / (hh * 0.9 + 4));
        c[0] = 70 - 40 * dd; c[1] = 170 - 70 * dd; c[2] = 190 - 50 * dd; a *= 0.55 * (1 - dd);
      }
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = a * 255;
    }, function (cv) { SP.brash[k] = { c: cv, wl: wl, w: w, h: h, ww: ww }; });
  }

  SP.build = function () {
    queue = [];
    SP.ready = false;
    for (var i = 0; i < S.blocks.length; i++) blockJobs(S.blocks[i]);
    for (i = 0; i < 4; i++) queue.push(puffJob(i));
    dropSprite();
    for (i = 0; i < 10; i++) queue.push(chipJob(i));
    for (i = 0; i < 12; i++) queue.push(brashJob(i));
    SP.later = [];
    if (IB.berg && IB.berg.jobs) IB.berg.jobs(SP.later, pixelJob);
  };
  /* 始まってから少しずつ作るもの（新しい氷山の絵） */
  SP.stepLater = function (budget) {
    if (!SP.later || !SP.later.length) return true;
    var t0 = g.performance.now();
    while (SP.later.length) {
      var left = budget - (g.performance.now() - t0);
      if (left <= 0) return false;
      if (SP.later[0](left)) SP.later.shift(); else return false;
    }
    return true;
  };
  SP.job = function (budget) {
    if (!SP.started) { SP.build(); SP.started = true; }
    var t0 = g.performance.now();
    while (queue.length) {
      var left = budget - (g.performance.now() - t0);
      if (left <= 0) return false;
      if (queue[0](left)) queue.shift(); else return false;
    }
    SP.ready = true;
    return true;
  };
  SP.pixelJob = pixelJob;
})(window);
