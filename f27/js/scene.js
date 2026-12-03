/* 雪見温泉 — 背景（空・山・森・杉・竹垣・植え込み・雪見灯籠・湯船のふちの岩・手前の松の枝）
   すべて起動時に作りおく。水面の映り込み用に、同じ絵を「水面で上下反転」した版も描ける。 */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view;
  var S = YK.scene = { mir: false };

  /* 夕暮れの青い時間、雪の日の色 */
  var SKY_TOP = [24, 33, 50], SKY_MID = [52, 66, 92], SKY_HOR = [100, 114, 140];
  var FOG = [92, 106, 132];
  var LIGHT = [255, 176, 98];      /* 灯籠のあかり */
  var GROUND_Y = 0.35;             /* 湯船のまわりの地面の高さ（湯面から） */
  S.FOG = FOG; S.LIGHT = LIGHT; S.GROUND_Y = GROUND_Y;

  function fogK(z) { return 1 - Math.exp(-z / 75); }
  function fogc(c, k) { return U.rgb(U.mix(c, FOG, k)); }
  function fogca(c, k, a) { return U.rgb(U.mix(c, FOG, k), a); }

  /* 灯籠の火袋（世界の位置）からの光の強さ */
  function lampAt(x, y, z) {
    var L = S.lamp; if (!L) return 0;
    var dx = x - L.x, dy = y - L.y, dz = z - L.z, d2 = dx * dx + dy * dy + dz * dz;
    return 1 / (1 + d2 * 0.9);
  }
  S.lampAt = lampAt;

  /* 鏡うつし：水面（Y=0）でその奥行きの絵を上下反転する */
  function mirrorAt(ctx, z, fn) {
    if (!S.mir) { fn(); return; }
    var ym = V.py(0, z);
    ctx.save(); ctx.translate(0, 2 * ym); ctx.scale(1, -1); fn(); ctx.restore();
  }

  /* 点列を通るなめらかな線 */
  function smoothPath(ctx, p, close) {
    var n = p.length / 2, i, j;
    if (n < 2) return;
    if (close) {
      ctx.moveTo((p[(n - 1) * 2] + p[0]) / 2, (p[(n - 1) * 2 + 1] + p[1]) / 2);
      for (i = 0; i < n; i++) { j = (i + 1) % n; ctx.quadraticCurveTo(p[i * 2], p[i * 2 + 1], (p[i * 2] + p[j * 2]) / 2, (p[i * 2 + 1] + p[j * 2 + 1]) / 2); }
      ctx.closePath();
    } else {
      ctx.moveTo(p[0], p[1]);
      for (i = 1; i < n - 1; i++) ctx.quadraticCurveTo(p[i * 2], p[i * 2 + 1], (p[i * 2] + p[i * 2 + 2]) / 2, (p[i * 2 + 1] + p[i * 2 + 3]) / 2);
      ctx.lineTo(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
    }
  }
  S.smoothPath = smoothPath;

  /* ---------- 作りおきのテクスチャ ---------- */
  function pnoise(x, y, per, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), H = U.hash2;
    var x0 = ((ix % per) + per) % per, x1 = (x0 + 1) % per, y0 = ((iy % per) + per) % per, y1 = (y0 + 1) % per;
    var a = H(x0, y0, s), b = H(x1, y0, s), c = H(x0, y1, s), d = H(x1, y1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function makeTex(n, base, oct, s, fn) {
    var c = U.makeCanvas(n, n), x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data;
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
      var v = 0, a = 0.5, per = base, tot = 0;
      for (var o = 0; o < oct; o++) { v += a * pnoise(i / n * per, j / n * per, per, s + o * 31); tot += a; a *= 0.55; per *= 2; }
      v /= tot;
      var col = fn(v, i, j), k = (j * n + i) * 4;
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  var texRock, texSnow, texBamboo;
  function buildTex() {
    if (texRock) return;
    /* 岩肌：まだらと細かい粒（重ねがけ用に中間の灰色が基準） */
    texRock = makeTex(256, 6, 6, 11, function (v, i, j) {
      var sp = U.hash2(i, j, 5), g2 = 128 + (v - 0.5) * 210;
      if (sp > 0.985) g2 += 50; else if (sp < 0.02) g2 -= 55;
      g2 = U.clamp(g2, 0, 255);
      return [g2, g2, g2];
    });
    /* 雪の面：ごくわずかなむら */
    texSnow = makeTex(128, 5, 4, 23, function (v) { var g2 = 128 + (v - 0.5) * 70; return [g2, g2, g2]; });
    /* 竹のすじ */
    texBamboo = makeTex(128, 4, 4, 41, function (v, i) { var g2 = 128 + (v - 0.5) * 60 + Math.sin(i * 0.9) * 10; return [g2, g2, g2]; });
  }
  function overlayTex(ctx, tex, a, sc, ox, oy) {
    var pat = ctx.createPattern(tex, 'repeat');
    if (pat.setTransform && g.DOMMatrix) { var m = new g.DOMMatrix(); m.a = m.d = sc || 1; m.e = ox || 0; m.f = oy || 0; pat.setTransform(m); }
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = a; ctx.fillStyle = pat;
    ctx.fill(); ctx.restore();
  }

  /* ---------- 配置（画面の向きで少し変える） ---------- */
  S.layout = function () {
    var hw6 = V.halfW(6.2);
    S.lamp = { x: Math.min(1.75, hw6 * 0.55), y: GROUND_Y + 0.67, z: 6.2 };
    S.spout = { x: -Math.min(1.8, V.halfW(4.8) * 0.6), z: 4.78 };
    S.farEdge = function (x) { return 5.0 + 0.12 * Math.sin(x * 1.7 + 1) + 0.07 * Math.sin(x * 3.3 + 2); };
    S.side = 2.85;
    var r = U.rng(77), rocks = [], x, hwFar = Math.max(3.2, V.halfW(5.2) + 0.4);
    /* 奥のふちの岩 */
    x = -hwFar;
    while (x < hwFar) {
      var w = r.range(0.55, 1.15), h = r.range(0.24, 0.52);
      var cx = x + w * 0.45;
      rocks.push({ x: cx, z: S.farEdge(cx) + r.range(0.05, 0.22), w: w, h: h, seed: (r() * 1e6) | 0 });
      x += w * r.range(0.55, 0.8);
    }
    /* 岩のうしろの雪の山 */
    var nr = rocks.length;
    for (var mi = 0; mi < nr; mi += 1) {
      var rb = rocks[mi];
      rocks.push({ x: rb.x + rb.w * r.range(0.2, 0.5), z: rb.z + r.range(0.25, 0.45), w: rb.w * r.range(1.1, 1.6), h: r.range(0.12, 0.22) + rb.h * 0.5, seed: (r() * 1e6) | 0, kind: 'mound' });
    }
    /* 湯口の岩（少し大きい） */
    rocks.push({ x: S.spout.x - 0.25, z: S.spout.z + 0.42, w: 1.0, h: 0.62, seed: 4242, spout: true });
    /* 左右の岸の岩（横向きの画面で見える） */
    for (var zz = 4.9; zz > 3.0; zz -= r.range(0.45, 0.7)) {
      rocks.push({ x: -S.side - 0.15, z: zz, w: r.range(0.7, 1.0), h: r.range(0.3, 0.5), seed: (r() * 1e6) | 0 });
      rocks.push({ x: S.side + 0.15, z: zz - 0.2, w: r.range(0.7, 1.0), h: r.range(0.3, 0.5), seed: (r() * 1e6) | 0 });
    }
    /* 手前の角の大きな岩 */
    var zn = 1.45, hn = V.halfW(zn);
    rocks.push({ x: -hn * 0.98, z: zn, w: 0.75, h: 0.24, seed: 9001, near: true });
    rocks.push({ x: hn * 1.02, z: zn + 0.25, w: 0.65, h: 0.2, seed: 9002, near: true });
    rocks.sort(function (a, b) { return b.z - a.z; });
    S.rocks = rocks;
    layoutShrubs();
  };

  /* ---------- 空 ---------- */
  function drawSky(ctx) {
    var W = V.W, H = V.H, hz = V.hz;
    var y0 = S.mir ? hz : -H * 0.6, y1 = S.mir ? H * 2.2 : hz + 2;
    ctx.save();
    if (S.mir) { ctx.translate(0, 2 * hz); ctx.scale(1, -1); }
    var top = hz - H * 1.4;
    var gr = ctx.createLinearGradient(0, top, 0, hz);
    gr.addColorStop(0, U.rgb(SKY_TOP)); gr.addColorStop(0.55, U.rgb(SKY_MID)); gr.addColorStop(0.9, U.rgb(SKY_HOR)); gr.addColorStop(1, U.rgb(U.mix(SKY_HOR, [150, 140, 150], 0.25)));
    ctx.fillStyle = gr; ctx.fillRect(0, top, W, hz - top + 4);
    /* 雪雲のむら */
    var r = U.rng(5);
    for (var i = 0; i < 26; i++) {
      var cx = r() * W, cy = hz - r() * (hz - top) * 0.9, rx = W * r.range(0.15, 0.4), ry = rx * r.range(0.12, 0.25);
      var gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      var dark = r() < 0.5;
      gg.addColorStop(0, dark ? 'rgba(20,26,40,0.10)' : 'rgba(150,160,185,0.07)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg; ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.translate(-cx, -cy);
      ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); ctx.restore();
    }
    ctx.restore();
    void y0; void y1;
  }

  /* ---------- 遠くの山 ---------- */
  function drawMountains(ctx) {
    var z = 520, W = V.W;
    mirrorAt(ctx, z, function () {
      var pts = [], n = 60, xL = V.xAt(-40, z), xR = V.xAt(W + 40, z);
      for (var i = 0; i <= n; i++) {
        var x = xL + (xR - xL) * i / n;
        var hgt = 40 + 95 * U.fbm(x / 260 + 3, 0.5, 4, 3) + 50 * Math.max(0, Math.sin(x / 300 + 1.2));
        pts.push(V.px(x, z), V.py(hgt, z));
      }
      ctx.beginPath(); ctx.moveTo(-40, V.py(0, z) + 20);
      for (var k = 0; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.lineTo(W + 40, V.py(0, z) + 20); ctx.closePath();
      var top = V.py(160, z);
      var gr = ctx.createLinearGradient(0, top, 0, V.py(0, z));
      gr.addColorStop(0, fogc([150, 160, 182], 0.55)); gr.addColorStop(1, fogc([110, 122, 146], 0.75));
      ctx.fillStyle = gr; ctx.fill();
      /* 斜面の林のすじ */
      ctx.save(); ctx.clip();
      var r = U.rng(19);
      ctx.strokeStyle = fogca([60, 72, 92], 0.6, 0.35); ctx.lineWidth = 1.2;
      for (var s = 0; s < 70; s++) {
        var sx = r() * W, sy = V.py(r.range(20, 120), z);
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + r.range(-6, 6), sy + r.range(8, 30)); ctx.stroke();
      }
      ctx.restore();
    });
  }

  /* ---------- 丘の森（霧の中の小さな木）：半分の解像度で作りおき、少しぼかす ---------- */
  var hillCache = null;
  function hillRidge(x) { return 5 + 9 * U.fbm(x / 40 + 7, 1.3, 3, 9) + 4 * Math.sin(x / 31 + 0.4); }
  function paintHill(ctx, q) {
    var z = 85, W = V.W, cw = Math.ceil(W * q), ch = Math.ceil(V.H * q);
    var yG = V.py(0, z), yTop = V.py(26, z);
    var j0 = Math.max(0, Math.floor(yTop * q)), j1 = Math.min(ch, Math.ceil((yG + 6) * q));
    if (j1 <= j0) return;
    var im = ctx.createImageData(cw, j1 - j0), d = im.data;
    var dark = U.mix([30, 42, 44], FOG, 0.5), snow = U.mix([200, 208, 224], FOG, 0.5), base = U.mix([150, 160, 178], FOG, 0.55);
    for (var i = 0; i < cw; i++) {
      var X = i / q, xw = V.xAt(X, z), yR = V.py(hillRidge(xw), z);
      /* 尾根の線は木の先でぎざぎざ */
      var cell = X / 4.5, fr = cell - Math.floor(cell), sp = (1 - Math.abs(fr * 2 - 1)) * (2 + 4 * U.hash2(Math.floor(cell), 1, 3));
      var yE = yR - sp;
      for (var j = j0; j < j1; j++) {
        var Y = j / q; if (Y < yE - 1) continue;
        var k = ((j - j0) * cw + i) * 4;
        var dep = U.sat((Y - yE) / Math.max(10, yG - yE));
        var n1 = U.fbm(X / 5.5, Y / 16, 3, 21), n2 = U.fbm(X / 4.2 + 9, Y / 5.5, 3, 22);
        var tree = U.sstep(0.42, 0.62, n1), sn = U.sstep(0.35, 0.7, n2 + (1 - dep) * 0.1);
        var cr = U.lerp(dark[0], snow[0], sn), cg = U.lerp(dark[1], snow[1], sn), cb = U.lerp(dark[2], snow[2], sn);
        var t2 = tree * (0.85 - dep * 0.25);
        cr = U.lerp(base[0], cr, t2); cg = U.lerp(base[1], cg, t2); cb = U.lerp(base[2], cb, t2);
        /* ふもとほど霧が濃い */
        var fg = 0.25 + dep * 0.35;
        d[k] = U.lerp(cr, FOG[0] + 20, fg); d[k + 1] = U.lerp(cg, FOG[1] + 20, fg); d[k + 2] = U.lerp(cb, FOG[2] + 22, fg);
        d[k + 3] = 255 * U.sat(Y - yE + 1);
      }
    }
    ctx.putImageData(im, 0, j0);
  }
  function drawHillForest(ctx) {
    var z = 85;
    if (!hillCache || hillCache.W !== V.W || hillCache.H !== V.H) {
      var q = 0.5, c = U.makeCanvas(V.W * q, V.H * q), x = c.getContext('2d');
      paintHill(x, q);
      hillCache = { c: c, W: V.W, H: V.H };
    }
    mirrorAt(ctx, z, function () { ctx.drawImage(hillCache.c, 0, 0, V.W, V.H); });
  }

  /* ---------- 杉（雪をのせた枝が段々に重なる。正面の枝も描いて中をうめる） ---------- */
  function bough(ctx, pts, th, seed, dark, snowL, snowS, fk, yTop, yBot) {
    var n = pts.length / 2, i, top = [], bot = [], fr = [];
    for (i = 0; i < n; i++) {
      var u = i / (n - 1), x = pts[i * 2], y = pts[i * 2 + 1];
      var thick = th * (0.5 * (1 - u * 0.65)) * (0.65 + 0.7 * U.noise1(u * 7 + seed * 0.37, seed));
      top.push(x, y - thick);
      bot.push(x, y + th * (0.06 + 0.14 * U.noise1(u * 11 + seed, seed + 3)));
      fr.push(x, y + th * (0.45 + 0.55 * U.noise1(u * 13 + seed * 0.7, seed + 5)) * (0.6 + 0.6 * u));
    }
    /* 暗い葉（ぎざぎざに垂れる） */
    ctx.beginPath(); ctx.moveTo(top[0], top[1] + th * 0.2);
    for (i = 0; i < n; i++) ctx.lineTo(bot[i * 2], bot[i * 2 + 1] - th * 0.1);
    for (i = n - 1; i >= 0; i--) {
      var jx = fr[i * 2], jy = fr[i * 2 + 1];
      ctx.lineTo(jx + th * 0.12, jy - th * 0.15); ctx.lineTo(jx, jy);
    }
    ctx.closePath();
    ctx.fillStyle = fogc(dark, fk); ctx.fill();
    /* 雪のかたまり */
    var p = top.concat([]);
    for (i = n - 1; i >= 0; i--) p.push(bot[i * 2], bot[i * 2 + 1]);
    ctx.beginPath(); smoothPath(ctx, p, true);
    var gs = ctx.createLinearGradient(0, yTop, 0, yBot);
    gs.addColorStop(0, fogc(snowL, fk)); gs.addColorStop(0.6, fogc(U.mix(snowL, snowS, 0.5), fk)); gs.addColorStop(1, fogc(snowS, fk));
    ctx.fillStyle = gs; ctx.fill();
  }
  function drawCedar(ctx, x, z, Ht, Wd, seed) {
    var r = U.rng(seed), fk = fogK(z) + 0.06, s = V.sc(z);
    var bx = V.px(x, z), by = V.py(GROUND_Y, z);
    var lp = lampAt(x, 2, z);
    var dark = U.mix([18, 27, 25], LIGHT, lp * 0.12), snowL = U.mix([206, 214, 230], LIGHT, lp * 0.25), snowS = [118, 132, 160];
    mirrorAt(ctx, z, function () {
      var tw = Math.max(1, Wd * 0.045 * s);
      ctx.fillStyle = fogc([32, 27, 26], fk);
      ctx.fillRect(bx - tw / 2, by - Ht * 0.9 * s, tw, Ht * 0.9 * s);
      /* 幹のまわりの暗い芯（すきまから見える） */
      ctx.beginPath(); ctx.moveTo(bx, by - Ht * s); ctx.lineTo(bx - Wd * 0.3 * s, by - Ht * 0.12 * s); ctx.lineTo(bx + Wd * 0.3 * s, by - Ht * 0.12 * s); ctx.closePath();
      ctx.fillStyle = fogc([14, 21, 20], fk); ctx.fill();
      var n = Math.max(12, Math.min(30, (Ht * s / 13) | 0)), low = 0.1;
      var tierH = Ht * (1 - low) / n, th = tierH * s * 1.25;
      var h = Ht * low;
      for (var i = 0; i < n; i++) {
        var t = (h / Ht - low) / (1 - low);
        if (t > 0.98) break;
        var wmax = Wd * 0.5 * Math.pow(1 - t, 0.92) + 0.12;
        var ay = by - h * s;
        var sides = [-1, 1, 0];
        for (var k = 0; k < sides.length; k++) {
          var sd = sides[k];
          if (sd !== 0 && r() < 0.08) continue;
          var w = wmax * (sd === 0 ? r.range(0.35, 0.6) : r.range(0.7, 1.12)), drp = w * r.range(0.25, 0.55);
          var pts = [], m = 9;
          for (var j = 0; j < m; j++) {
            var u = j / (m - 1);
            if (sd === 0) pts.push(bx + (u * 2 - 1) * w * s, ay + Math.abs(u * 2 - 1) * Math.abs(u * 2 - 1) * drp * 0.6 * s + tierH * 0.25 * s);
            else pts.push(bx + sd * w * u * s, ay + drp * Math.pow(u, 1.5) * s);
          }
          if (sd === 0) { /* 正面の枝は左右対称に近いので、両はしから中へ2つに分ける */
            var half = pts.slice(0, 10), half2 = pts.slice(8);
            bough(ctx, half.reverse().reduce(function (acc, v, ii, arr) { if (ii % 2 === 0) acc.push(arr[ii + 1], v); return acc; }, []), th, seed + i * 7 + k, dark, snowL, snowS, fk, ay - th, ay + th + drp * s);
            bough(ctx, half2, th, seed + i * 7 + k + 3, dark, snowL, snowS, fk, ay - th, ay + th + drp * s);
          } else bough(ctx, pts, th, seed + i * 7 + k, dark, snowL, snowS, fk, ay - th, ay + th + drp * s);
        }
        h += tierH * r.range(0.8, 1.2);
      }
      ctx.fillStyle = fogc(snowS, fk);
      ctx.beginPath(); ctx.ellipse(bx, by - Ht * s, Wd * 0.025 * s, Ht * 0.04 * s, 0, 0, U.TAU); ctx.fill();
    });
  }
  /* 杉の葉の質感：垂れた短い葉のすじ（暗い）と、葉先の雪のつぶ（明るい）。すきとおった模様 */
  var needle = null;
  function needleTex() {
    if (needle) return needle;
    var n = 192, c = U.makeCanvas(n, n), x = c.getContext('2d'), r = U.rng(515);
    x.lineCap = 'round';
    for (var i = 0; i < 1400; i++) {
      var px = r() * n, py = r() * n, L = r.range(2, 6), an = Math.PI * 0.5 + r.range(-0.7, 0.7);
      var dark = r() < 0.72;
      x.strokeStyle = dark ? 'rgba(6,12,12,' + r.range(0.18, 0.42).toFixed(2) + ')' : 'rgba(225,232,245,' + r.range(0.08, 0.22).toFixed(2) + ')';
      x.lineWidth = dark ? r.range(0.8, 1.6) : r.range(0.8, 1.3);
      for (var ox = -n; ox <= n; ox += n) for (var oy = -n; oy <= n; oy += n) {
        if (px + ox < -8 || px + ox > n + 8 || py + oy < -8 || py + oy > n + 8) continue;
        x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(an) * L, py + oy + Math.sin(an) * L); x.stroke();
      }
    }
    needle = c;
    return c;
  }
  function drawTrees(ctx) {
    var r = U.rng(101), list = [];
    /* 左（竹垣のうしろ）は高い杉が並ぶ。右は少しあけて遠くの山を見せる */
    var zs = [30, 27, 25, 23, 21, 19, 17, 15.5, 14, 12.5, 11.5, 10.5];
    for (var i = 0; i < zs.length; i++) {
      var z = zs[i], hw = V.halfW(z), fr = r();
      var x = -hw * 1.15 + fr * hw * 1.45;
      if (i < 4) x = hw * r.range(0.3, 1.05);
      list.push({ x: x, z: z, H: r.range(15, 22), W: r.range(3.0, 4.2), seed: (r() * 1e6) | 0 });
    }
    list.sort(function (a, b) { return b.z - a.z; });
    for (var k = 0; k < list.length; k++) { var t = list[k]; drawCedar(ctx, t.x, t.z, t.H, t.W, t.seed); }
  }

  /* ---------- 雪の地面 ---------- */
  function drawGround(ctx) {
    var W = V.W, zN = 3.2, zF = 60, Y = S.mir ? -GROUND_Y : GROUND_Y;
    var yN = V.py(Y, zN), yF = V.py(Y, zF);
    if (S.mir) { var tmp = yN; yN = yF; yF = tmp; }
    var gr = ctx.createLinearGradient(0, Math.min(yN, yF), 0, Math.max(yN, yF));
    var cN = [178, 192, 214], cF = U.mix([150, 162, 186], FOG, 0.5);
    if (S.mir) { gr.addColorStop(0, fogc(cF, 0)); gr.addColorStop(1, U.rgb(cN)); }
    else { gr.addColorStop(0, U.rgb(cF)); gr.addColorStop(1, U.rgb(cN)); }
    ctx.fillStyle = gr; ctx.fillRect(0, Math.min(yN, yF), W, Math.abs(yN - yF) + 2);
    if (S.mir) return;
    /* 雪面のうねり */
    var r = U.rng(55);
    for (var i = 0; i < 40; i++) {
      var z = r.range(5.6, 30), x = r.range(-V.halfW(z), V.halfW(z)), rx = r.range(0.6, 2.4) * V.sc(z), ry = rx * (V.eyeH - GROUND_Y) / z * 0.9;
      var cx = V.px(x, z), cy = V.py(GROUND_Y, z);
      var gg = ctx.createRadialGradient(cx, cy - ry * 0.3, 0, cx, cy, rx);
      gg.addColorStop(0, 'rgba(235,240,250,0.18)'); gg.addColorStop(0.6, 'rgba(120,135,165,0.08)'); gg.addColorStop(1, 'rgba(120,135,165,0)');
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.translate(-cx, -cy);
      ctx.fillStyle = gg; ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); ctx.restore();
    }
    /* 灯籠のまわりのあたたかい光だまり */
    var L = S.lamp, lx = V.px(L.x, L.z), ly = V.py(GROUND_Y, L.z), R = 2.6 * V.sc(L.z);
    ctx.save(); ctx.translate(lx, ly); ctx.scale(1, 0.24); ctx.translate(-lx, -ly);
    var gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
    gl.addColorStop(0, 'rgba(255,190,120,0.55)'); gl.addColorStop(0.35, 'rgba(255,170,100,0.22)'); gl.addColorStop(1, 'rgba(255,160,90,0)');
    ctx.fillStyle = gl; ctx.fillRect(lx - R, ly - R, R * 2, R * 2); ctx.restore();
  }

  /* ---------- 竹垣（建仁寺垣） ---------- */
  function drawFence(ctx) {
    var z = 8.2, x0 = -V.halfW(z) - 0.5, x1 = Math.min(S.lamp.x - 0.9, 0.9), Hf = 1.85;
    var fk = fogK(z), s = V.sc(z);
    mirrorAt(ctx, z, function () {
      var L = V.px(x0, z), R = V.px(x1, z), yb = V.py(GROUND_Y, z), yt = V.py(GROUND_Y + Hf, z);
      /* たて板（割り竹）：古びて色がまちまち */
      var sw = 0.055 * s, r = U.rng(66), x;
      for (x = L; x < R; x += sw * r.range(0.85, 1.15)) {
        var k = r.range(0.78, 1.12), gray = r() < 0.25 ? r.range(0.2, 0.5) : 0;
        var c = U.mix(U.mul([116, 102, 80], k), [96, 96, 98], gray);
        ctx.fillStyle = fogc(c, fk + 0.05); ctx.fillRect(x, yt, sw + 0.8, yb - yt);
        ctx.fillStyle = 'rgba(0,0,0,' + r.range(0.18, 0.4).toFixed(2) + ')'; ctx.fillRect(x + sw * 0.8, yt, Math.max(0.5, sw * 0.2), yb - yt);
        if (r() < 0.3) { var py0 = yt + (yb - yt) * r(), ph = Math.min((yb - yt) * r.range(0.1, 0.4), yb - py0); ctx.fillStyle = 'rgba(20,24,30,0.18)'; ctx.fillRect(x, py0, sw, ph); }
      }
      ctx.beginPath(); ctx.rect(L, yt, R - L, yb - yt);
      overlayTex(ctx, texBamboo, 0.35, Math.max(0.3, s / 90), 0, 0);
      /* 下は湿って暗い・上はうす暗い */
      var gr = ctx.createLinearGradient(0, yt, 0, yb);
      gr.addColorStop(0, 'rgba(10,14,24,0.35)'); gr.addColorStop(0.5, 'rgba(10,14,24,0.15)'); gr.addColorStop(1, 'rgba(10,14,24,0.45)');
      ctx.fillStyle = gr; ctx.fillRect(L, yt, R - L, yb - yt);
      /* 灯籠の光 */
      var lx = V.px(S.lamp.x, S.lamp.z), ly = V.py(S.lamp.y, S.lamp.z);
      var gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, 3.2 * s);
      gl.addColorStop(0, 'rgba(255,170,90,0.32)'); gl.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = gl; ctx.fillRect(L, yt, R - L, yb - yt);
      /* 横の押縁と雪 */
      var rails = [0.22, 0.62, 1.05, 1.45];
      for (var i = 0; i < rails.length; i++) {
        var yy = V.py(GROUND_Y + rails[i], z), rh = 0.045 * s;
        ctx.fillStyle = fogc([84, 74, 58], fk); ctx.fillRect(L, yy - rh / 2, R - L, rh);
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(L, yy - rh / 2, R - L, rh * 0.3);
        /* しゅろ縄の結び目 */
        ctx.fillStyle = fogc([22, 18, 16], fk);
        for (var kx = L + 0.27 * s * ((i % 2) + 0.5); kx < R; kx += 0.54 * s) ctx.fillRect(kx - rh * 0.35, yy - rh * 0.7, rh * 0.7, rh * 1.4);
        var sp = [];
        for (x = L - 4; x <= R + 4; x += 6) sp.push(x, yy - rh / 2 - (0.012 + 0.012 * U.noise1(x * 0.05, i + 3)) * s);
        sp.push(R + 4, yy - rh * 0.3, L - 4, yy - rh * 0.3);
        ctx.beginPath(); ctx.moveTo(sp[0], sp[1]); for (var q = 2; q < sp.length; q += 2) ctx.lineTo(sp[q], sp[q + 1]); ctx.closePath();
        ctx.fillStyle = fogc([214, 222, 236], fk); ctx.fill();
      }
      /* 笠木と上の雪 */
      var ch = 0.07 * s;
      ctx.fillStyle = fogc([70, 60, 48], fk); ctx.fillRect(L - 2, yt - ch * 0.4, R - L + 4, ch);
      var p = [];
      for (x = L - 6; x <= R + 6; x += 4) p.push(x, yt - ch * 0.4 - (0.04 + 0.1 * U.noise1(x * 0.015, 8) + 0.03 * U.noise1(x * 0.09, 9)) * s);
      p.push(R + 6, yt - ch * 0.4 + 3, L - 6, yt - ch * 0.4 + 3);
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (q = 2; q < p.length; q += 2) ctx.lineTo(p[q], p[q + 1]); ctx.closePath();
      var gs = ctx.createLinearGradient(0, yt - 0.14 * s, 0, yt);
      gs.addColorStop(0, fogc([232, 238, 248], fk)); gs.addColorStop(1, fogc([150, 165, 192], fk));
      ctx.fillStyle = gs; ctx.fill();
      /* 根元の吹きだまり */
      p = [];
      for (x = L - 6; x <= R + 6; x += 8) p.push(x, yb - (0.08 + 0.1 * U.noise1(x * 0.015, 12)) * s);
      p.push(R + 6, yb + 4, L - 6, yb + 4);
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (q = 2; q < p.length; q += 2) ctx.lineTo(p[q], p[q + 1]); ctx.closePath();
      ctx.fillStyle = fogc([190, 202, 222], fk); ctx.fill();
    });
  }

  /* ---------- 雪をかぶった植え込み（1画素ずつ陰影） ---------- */
  function layoutShrubs() {
    var r = U.rng(303), L = S.lamp, list = [];
    for (var i = 0; i < 7; i++) {
      var z = r.range(7.0, 10.5), hw = V.halfW(z);
      var x = U.lerp(L.x - 0.6, hw + 0.8, r());
      list.push({ x: x, z: z, w: r.range(0.9, 1.7), h: r.range(0.45, 0.85), seed: (r() * 1e6) | 0 });
    }
    list.sort(function (a, b) { return b.z - a.z; });
    S.shrubs = list;
  }
  function prepShrubs() {
    var L = S.lamp;
    S.shrubs.forEach(function (b) {
      var s = V.sc(b.z), dx = L.x - b.x, dy = L.y - b.h * 0.6, dz = L.z - b.z, d2 = dx * dx + dy * dy + dz * dz;
      b.img = YK.renderBlob({ w: b.w * s, h: b.h * s, T0: 0.1 * s, us: 0.95, rs: Math.min(V.dpr, 1.5), seed: b.seed, kind: 'shrub', lamp: { d: [dx, dy, -dz], k: 2.6 / (1 + d2 * 0.75) }, wet: false });
    });
  }
  function drawShrubs(ctx) {
    S.shrubs.forEach(function (b) {
      if (!b.img) return;
      var s = V.sc(b.z), cx = V.px(b.x, b.z), cy = V.py(GROUND_Y, b.z), fk = fogK(b.z), im = b.img;
      mirrorAt(ctx, b.z, function () {
        /* 足もとのかげ */
        ctx.fillStyle = 'rgba(60,72,100,0.25)';
        ctx.beginPath(); ctx.ellipse(cx, cy, b.w * s * 0.55, b.w * s * 0.06, 0, 0, U.TAU); ctx.fill();
        ctx.drawImage(im.c, cx - im.ox, cy - im.oy, im.w, im.h);
        if (fk > 0.05) { ctx.globalAlpha = fk * 0.8; ctx.globalCompositeOperation = 'source-atop'; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
      });
    });
  }

  /* ---------- 雪見灯籠 ---------- */
  function drawLantern(ctx) {
    var L = S.lamp, z = L.z, s = V.sc(z), bx = V.px(L.x, z), by = V.py(GROUND_Y, z);
    function Y(m) { return by - m * s; }
    var stone = [92, 92, 94], sDark = [44, 46, 52], warm = [255, 190, 120];
    mirrorAt(ctx, z, function () {
      ctx.save();
      /* 脚（3本の猫足） */
      var legs = [-0.33, 0.0, 0.31];
      for (var i = 0; i < legs.length; i++) {
        var lx = legs[i], topx = bx + lx * 0.55 * s, botx = bx + lx * s;
        var lw = 0.07 * s;
        ctx.beginPath();
        ctx.moveTo(topx - lw * 0.5, Y(0.45));
        ctx.quadraticCurveTo(botx - lw * 0.2 - lx * 0.1 * s, Y(0.2), botx - lw * 0.8, Y(0.0));
        ctx.lineTo(botx + lw * 0.8, Y(0.0));
        ctx.quadraticCurveTo(botx + lw * 0.6 - lx * 0.1 * s, Y(0.2), topx + lw * 0.5, Y(0.45));
        ctx.closePath();
        var gl = ctx.createLinearGradient(botx - lw, 0, botx + lw, 0);
        gl.addColorStop(0, U.rgb(U.mul(sDark, 0.9))); gl.addColorStop(0.6, U.rgb(U.mix(stone, warm, 0.25))); gl.addColorStop(1, U.rgb(sDark));
        ctx.fillStyle = gl; ctx.fill();
        /* 足もとの雪 */
        /* 足もとの雪（足をうめる小さな盛り上がり。ふちはまわりの雪になじむ） */
        var fy = Y(0.0) - lw * 0.05, fr = lw * 1.9;
        ctx.save(); ctx.translate(botx, fy); ctx.scale(1, 0.42);
        var gf = ctx.createRadialGradient(0, -fr * 0.25, 0, 0, 0, fr);
        gf.addColorStop(0, 'rgba(238,226,216,0.95)'); gf.addColorStop(0.45, 'rgba(230,216,206,0.75)'); gf.addColorStop(1, 'rgba(222,208,198,0)');
        ctx.fillStyle = gf; ctx.beginPath(); ctx.arc(0, 0, fr, 0, U.TAU); ctx.fill();
        ctx.restore();
      }
      /* 中台（六角の台） */
      var mw = 0.62 * s, mh = 0.1 * s, my = Y(0.52);
      ctx.beginPath();
      ctx.moveTo(bx - mw * 0.5, my + mh); ctx.lineTo(bx - mw * 0.42, my); ctx.lineTo(bx + mw * 0.42, my); ctx.lineTo(bx + mw * 0.5, my + mh); ctx.closePath();
      var gm = ctx.createLinearGradient(0, my, 0, my + mh);
      gm.addColorStop(0, U.rgb(U.mix(stone, warm, 0.45))); gm.addColorStop(1, U.rgb(sDark));
      ctx.fillStyle = gm; ctx.fill();
      /* 中台の上の雪（火袋の外側） */
      ctx.beginPath(); ctx.ellipse(bx - mw * 0.32, my, mw * 0.16, mh * 0.35, 0, Math.PI, U.TAU); ctx.fillStyle = 'rgb(236,214,192)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(bx + mw * 0.34, my, mw * 0.14, mh * 0.3, 0, Math.PI, U.TAU); ctx.fill();
      /* 火袋（六角：正面と左右の面） */
      var fw = 0.4 * s, fy0 = Y(0.86), fy1 = Y(0.52);
      var fl = bx - fw * 0.5, fr = bx + fw * 0.5, side = fw * 0.22;
      ctx.fillStyle = U.rgb(U.mix(stone, warm, 0.3));
      ctx.fillRect(fl - side, fy0, side, fy1 - fy0);
      ctx.fillStyle = U.rgb(U.mix(sDark, warm, 0.12));
      ctx.fillRect(fr, fy0, side * 0.7, fy1 - fy0);
      ctx.fillStyle = U.rgb(U.mix(stone, warm, 0.2));
      ctx.fillRect(fl, fy0, fw, fy1 - fy0);
      /* 窓（障子があたたかく光る） */
      var wx0 = fl + fw * 0.17, wx1 = fr - fw * 0.17, wy0 = fy0 + (fy1 - fy0) * 0.16, wy1 = fy1 - (fy1 - fy0) * 0.14;
      var gw = ctx.createRadialGradient((wx0 + wx1) / 2, (wy0 + wy1) / 2, 0, (wx0 + wx1) / 2, (wy0 + wy1) / 2, (wy1 - wy0) * 0.75);
      gw.addColorStop(0, 'rgb(255,244,214)'); gw.addColorStop(0.6, 'rgb(255,206,130)'); gw.addColorStop(1, 'rgb(238,150,72)');
      ctx.fillStyle = gw; ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
      ctx.strokeStyle = 'rgba(120,70,40,0.55)'; ctx.lineWidth = Math.max(0.6, 0.008 * s);
      ctx.beginPath(); ctx.moveTo((wx0 + wx1) / 2, wy0); ctx.lineTo((wx0 + wx1) / 2, wy1);
      ctx.moveTo(wx0, (wy0 + wy1) / 2); ctx.lineTo(wx1, (wy0 + wy1) / 2); ctx.stroke();
      /* 左の面の小窓 */
      ctx.fillStyle = 'rgba(255,200,130,0.85)';
      ctx.fillRect(fl - side * 0.75, wy0 + (wy1 - wy0) * 0.1, side * 0.5, (wy1 - wy0) * 0.8);
      /* 笠（とても広い六角の屋根。目の高さより上なので裏側が少し見える） */
      var cw = 1.12 * s, cy = Y(0.88), ch = 0.1 * s;
      ctx.beginPath();
      ctx.moveTo(bx - cw * 0.5, cy - ch * 0.55);
      ctx.quadraticCurveTo(bx - cw * 0.3, cy + ch * 0.1, bx - fw * 0.45, cy + ch * 0.3);
      ctx.lineTo(bx + fw * 0.45, cy + ch * 0.3);
      ctx.quadraticCurveTo(bx + cw * 0.3, cy + ch * 0.1, bx + cw * 0.5, cy - ch * 0.55);
      ctx.lineTo(bx + cw * 0.48, cy - ch * 0.9); ctx.lineTo(bx - cw * 0.48, cy - ch * 0.9); ctx.closePath();
      var gu = ctx.createLinearGradient(0, cy - ch, 0, cy + ch * 0.4);
      gu.addColorStop(0, U.rgb(sDark)); gu.addColorStop(1, 'rgb(196,128,72)');
      ctx.fillStyle = gu; ctx.fill();
      /* 笠のふち */
      ctx.fillStyle = U.rgb(U.mix(sDark, stone, 0.4));
      ctx.beginPath(); ctx.moveTo(bx - cw * 0.52, cy - ch * 0.5); ctx.lineTo(bx - cw * 0.47, cy - ch * 1.0); ctx.lineTo(bx + cw * 0.47, cy - ch * 1.0); ctx.lineTo(bx + cw * 0.52, cy - ch * 0.5); ctx.closePath(); ctx.fill();
      /* 笠の上のこんもりした雪（1画素ずつ陰影をつけた絵） */
      if (!S.lampCap || S.lampCap.key !== s) {
        S.lampCap = YK.renderBlob({ w: cw * 1.12, h: 0.28 * s, T0: 0, rs: Math.min(V.dpr, 1.5), seed: 808, kind: 'mound', lamp: { d: [0.1, -1, 0.5], k: 0.9 }, wet: false });
        S.lampCap.key = s;
      }
      var lc = S.lampCap;
      ctx.drawImage(lc.c, bx - lc.ox, cy - ch * 0.62 - lc.oy, lc.w, lc.h);
      /* 雪のふちが下から照らされる */
      ctx.beginPath(); ctx.ellipse(bx, cy - ch * 0.35, cw * 0.5, ch * 0.22, 0, 0, Math.PI);
      ctx.fillStyle = 'rgba(255,196,140,0.55)'; ctx.fill();
      ctx.restore();
    });
  }
  /* 灯籠の光のにじみ（空気中の雪で光がひろがる） */
  function drawLampGlow(ctx, k) {
    var L = S.lamp, s = V.sc(L.z), x = V.px(L.x, L.z), y = V.py(L.y, L.z);
    if (S.mir) y = 2 * V.py(0, L.z) - y;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var R = 1.6 * s * (k || 1);
    var gl = ctx.createRadialGradient(x, y, 0, x, y, R);
    gl.addColorStop(0, 'rgba(255,200,130,0.45)'); gl.addColorStop(0.15, 'rgba(255,170,90,0.2)'); gl.addColorStop(0.5, 'rgba(255,150,80,0.06)'); gl.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = gl; ctx.fillRect(x - R, y - R, R * 2, R * 2);
    ctx.restore();
  }
  S.drawLampGlow = drawLampGlow;

  /* ---------- 湯船のふちの岩 ---------- */
  /* 岩は1画素ずつ陰影をつけた絵を作りおく（YK.renderBlob） */
  function prepRock(rk) {
    var z = rk.z, s = V.sc(z), L = S.lamp;
    var dx = L.x - rk.x, dy = L.y - rk.h * 0.6, dz = L.z - z, dist2 = dx * dx + dy * dy + dz * dz;
    var r = U.rng(rk.seed + 3);
    var kind = rk.kind || 'rock';
    rk.img = YK.renderBlob({
      w: rk.w * s, h: rk.h * s, T0: (kind === 'mound' ? 0 : (rk.snowT || (rk.near ? r.range(0.03, 0.06) : r.range(0.02, 0.09)))) * s, us: rk.near ? r.range(0.5, 0.65) : r.range(0.45, 0.75),
      snowTh: rk.near ? 0.62 : r.range(0.55, 0.75),
      rs: Math.min(V.dpr, rk.near ? 1.25 : 1.5), seed: rk.seed, kind: kind,
      lamp: { d: [dx, dy, -dz], k: 2.6 / (1 + dist2 * 0.75) },
      base: rk.near ? [0.25, 0.24, 0.235] : [0.29, 0.275, 0.26],
      wet: kind === 'rock', under: kind === 'rock' ? Math.min(rk.h * 0.6, 0.12) * s : 0,
      wl: kind === 'rock' ? V.f * V.eyeH * rk.w * 0.22 / (z * z) : 0
    });
  }
  function drawRock(ctx, rk) {
    var z = rk.z, s = V.sc(z), bx = V.px(rk.x, z), by = V.py(0, z) + (rk.kind === 'mound' ? -0.0 : 0.006) * s;
    if (!rk.img) return;
    var im = rk.img;
    if (bx + im.w < -20 || bx - im.w > V.W + 20) return;
    mirrorAt(ctx, z, function () {
      ctx.drawImage(im.c, bx - im.ox, by - im.oy, im.w, im.h);
    });
  }
  /* 湯口（竹の筒） */
  function drawSpoutPipe(ctx) {
    var sp = S.spout, z = sp.z + 0.12, s = V.sc(z);
    var x0 = V.px(sp.x - 0.38, z + 0.12), y0 = V.py(0.47, z + 0.12), x1 = V.px(sp.x + 0.02, z), y1 = V.py(0.4, z);
    S.spoutMouth = { x: x1, y: y1, z: z };
    mirrorAt(ctx, z, function () {
      var th = 0.075 * s;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgb(70,78,46)'; ctx.lineWidth = th;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,200,140,0.35)'; ctx.lineWidth = th * 0.25;
      ctx.beginPath(); ctx.moveTo(x0, y0 - th * 0.22); ctx.lineTo(x1, y1 - th * 0.22); ctx.stroke();
      /* 節 */
      ctx.strokeStyle = 'rgba(40,44,26,0.8)'; ctx.lineWidth = Math.max(0.8, th * 0.12);
      var nx = U.lerp(x0, x1, 0.45), ny = U.lerp(y0, y1, 0.45);
      ctx.beginPath(); ctx.moveTo(nx, ny - th * 0.5); ctx.lineTo(nx + 1, ny + th * 0.5); ctx.stroke();
      /* 切り口 */
      ctx.fillStyle = 'rgb(40,36,24)'; ctx.beginPath(); ctx.ellipse(x1, y1, th * 0.22, th * 0.5, 0.2, 0, U.TAU); ctx.fill();
      /* 筒の上の雪 */
      /* お湯で筒があたたかいので、雪は奥のほうにだけ薄く、厚さがまちまち */
      var sn = [], m = 10, tE = 0.62, rr = U.rng(77);
      for (var k = 0; k <= m; k++) {
        var t = k / m * tE, hgt = th * (0.06 + 0.3 * Math.pow(Math.sin(Math.PI * k / m), 0.8) * rr.range(0.7, 1.1));
        sn.push(U.lerp(x0, x1, t), U.lerp(y0, y1, t) - th * 0.46 - hgt);
      }
      ctx.beginPath(); ctx.moveTo(x0, y0 - th * 0.42);
      for (k = 0; k < sn.length; k += 2) ctx.lineTo(sn[k], sn[k + 1]);
      ctx.lineTo(U.lerp(x0, x1, tE), U.lerp(y0, y1, tE) - th * 0.42); ctx.closePath();
      var gsn = ctx.createLinearGradient(0, y0 - th * 0.9, 0, y0 - th * 0.4);
      gsn.addColorStop(0, 'rgb(226,232,244)'); gsn.addColorStop(1, 'rgb(176,186,206)');
      ctx.fillStyle = gsn; ctx.fill();
      ctx.restore();
    });
  }
  /* skipNear: 手前の角の岩は湯けむりより手前なので、あとで別に描く */
  function drawRim(ctx, skipNear) {
    var sp = S.spout;
    for (var i = 0; i < S.rocks.length; i++) {
      var rk = S.rocks[i];
      if (skipNear && rk.near) continue;
      if (rk.spout) { drawRock(ctx, rk); drawSpoutPipe(ctx); }
      else drawRock(ctx, rk);
    }
    void sp;
  }

  /* ---------- 手前の松の枝（庭の松の葉の段に雪がのる。少しぼけている） ---------- */
  function buildBranch() {
    var W = V.W, H = V.H;
    var bw = Math.round(Math.min(W * 0.5, H * 0.7)), bh = Math.round(bw * 0.6), q = 0.6;
    var c = U.makeCanvas(bw * q, bh * q), x = c.getContext('2d');
    x.scale(q, q);
    var r = U.rng(4321);
    x.lineCap = 'round'; x.lineJoin = 'round';
    /* 枝：右上の外から左下へ。ところどころ曲がる */
    var pts = [], px0 = bw * 1.05, py0 = -bh * 0.05;
    for (var i = 0; i <= 10; i++) {
      var t = i / 10;
      pts.push({ x: px0 - t * bw * 0.9 + Math.sin(t * 5) * bw * 0.03, y: py0 + t * bh * 0.42 + Math.sin(t * 3.3 + 1) * bh * 0.05 });
    }
    function limb(p, wid) {
      x.strokeStyle = 'rgb(26,20,18)';
      for (var k = 0; k < p.length - 1; k++) { x.lineWidth = wid * (1 - k / p.length * 0.7); x.beginPath(); x.moveTo(p[k].x, p[k].y); x.lineTo(p[k + 1].x, p[k + 1].y); x.stroke(); }
    }
    limb(pts, bw * 0.035);
    /* 葉の段（平たいかたまり） */
    var pads = [
      { t: 0.25, dx: -0.02, dy: 0.1, rx: 0.2 }, { t: 0.5, dx: 0.02, dy: 0.13, rx: 0.17 },
      { t: 0.72, dx: -0.03, dy: 0.08, rx: 0.15 }, { t: 0.92, dx: -0.02, dy: 0.06, rx: 0.12 }, { t: 0.4, dx: 0.06, dy: 0.32, rx: 0.13 }
    ];
    pads.forEach(function (pd) {
      var idx = Math.round(pd.t * 10), bp = pts[idx];
      var cx = bp.x + pd.dx * bw, cy = bp.y + pd.dy * bh, rx = pd.rx * bw, ry = rx * 0.26;
      /* 小枝 */
      x.strokeStyle = 'rgb(30,24,20)'; x.lineWidth = bw * 0.01;
      x.beginPath(); x.moveTo(bp.x, bp.y); x.quadraticCurveTo(cx + rx * 0.2, bp.y + (cy - bp.y) * 0.3, cx, cy); x.stroke();
      /* 松葉（下と横へつんつん） */
      for (var k = 0; k < 320; k++) {
        var a = r.range(-0.15, 1.15) * Math.PI, rr = Math.sqrt(r());
        var sx = cx + Math.cos(a) * rx * 0.85 * rr, sy = cy + Math.sin(a) * ry * 0.6 * rr;
        var L = rx * r.range(0.16, 0.34), an = a + r.range(-0.5, 0.5);
        x.strokeStyle = r() < 0.5 ? 'rgb(18,32,24)' : 'rgb(30,48,34)'; x.lineWidth = r.range(1.2, 2.2);
        x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + Math.cos(an) * L, sy + Math.abs(Math.sin(an)) * L * 0.8 + L * 0.2); x.stroke();
      }
      /* 雪の山（でこぼこ） */
      var p = [], m = 14;
      for (k = 0; k <= m; k++) {
        var aa = Math.PI * (1 - k / m), bump = 1 + 0.12 * (r() - 0.5) + 0.08 * Math.sin(k * 2.1);
        p.push(cx + Math.cos(aa) * rx * 0.95 * bump, cy - ry * 0.15 - Math.sin(aa) * ry * 1.25 * bump);
      }
      for (k = m; k >= 0; k--) { var a2 = Math.PI * (1 - k / m); p.push(cx + Math.cos(a2) * rx * 0.9, cy + ry * 0.12 + Math.sin(a2 * 3) * ry * 0.08); }
      x.beginPath(); smoothPath(x, p, true);
      var gs = x.createLinearGradient(cx - rx * 0.3, cy - ry * 1.4, cx + rx * 0.2, cy + ry * 0.2);
      gs.addColorStop(0, 'rgb(214,222,238)'); gs.addColorStop(0.6, 'rgb(168,180,206)'); gs.addColorStop(1, 'rgb(112,124,152)');
      x.fillStyle = gs; x.fill();
    });
    /* 枝の上の雪 */
    x.strokeStyle = 'rgb(196,206,226)';
    for (i = 0; i < pts.length - 1; i++) {
      x.lineWidth = bw * 0.014 * (1 - i / pts.length) + 1;
      x.beginPath(); x.moveTo(pts[i].x, pts[i].y - x.lineWidth * 0.8); x.lineTo(pts[i + 1].x, pts[i + 1].y - x.lineWidth * 0.8); x.stroke();
    }
    S.branch = { c: U.softBlur(c, 2), w: bw, h: bh };
  }
  S.drawBranch = function (ctx, sway, drop) {
    var b = S.branch; if (!b) return;
    var ax = V.W + b.w * 0.02, ay = -b.h * 0.02;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(sway * 0.025 - drop * 0.02); ctx.translate(-b.w, 0);
    ctx.drawImage(b.c, 0, 0, b.w, b.h);
    ctx.restore();
  };

  /* ---------- まとめて作る ---------- */
  S.build = function () {
    buildTex();
    S.layout();
    var W = V.W, H = V.H, dpr = V.dpr;
    var bg = S.bg = S.bg || document.createElement('canvas');
    bg.width = Math.round(W * dpr); bg.height = Math.round(H * dpr);
    var x = bg.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.mir = false;
    prepShrubs();
    drawSky(x); drawMountains(x); drawHillForest(x); drawGround(x);
    /* 奥の杉は少しぼかす（ピントは湯船と灯籠） */
    var tc = U.makeCanvas(bg.width, bg.height), tx = tc.getContext('2d');
    tx.setTransform(dpr, 0, 0, dpr, 0, 0); drawTrees(tx);
    /* 葉のこまかい質感（平らなぬりにならないように、木の上だけにのせる） */
    tx.setTransform(1, 0, 0, 1, 0, 0);
    var np = tx.createPattern(needleTex(), 'repeat');
    tx.save(); tx.globalCompositeOperation = 'source-atop'; tx.fillStyle = np; tx.fillRect(0, 0, tc.width, tc.height); tx.restore();
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(U.softBlur(tc, dpr > 1.5 ? 2 : 1), 0, 0); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    tc.width = tc.height = 1;
    drawShrubs(x); drawFence(x); drawLantern(x); drawLampGlow(x, 1);
    /* ふちの岩は水の上に重ねる（別の層） */
    for (var ri = 0; ri < S.rocks.length; ri++) prepRock(S.rocks[ri]);
    var rim = S.rim = S.rim || document.createElement('canvas');
    rim.width = Math.round(W * dpr); rim.height = Math.round(H * dpr);
    var rx = rim.getContext('2d');
    rx.setTransform(dpr, 0, 0, dpr, 0, 0); rx.clearRect(0, 0, W, H);
    drawRim(rx, true);
    /* 岩の層が実際に絵を持つ上端（水の上に重ねる範囲を小さくする） */
    var yTop = H;
    for (var i = 0; i < S.rocks.length; i++) { var rk = S.rocks[i]; if (rk.near) continue; yTop = Math.min(yTop, V.py(rk.h * 1.35 + 0.15, rk.z)); }
    S.rimTop = Math.max(0, Math.floor(yTop));
    /* 下の端も（手前の角の岩は別に描くので、層の下半分は空） */
    var yBot = S.rimTop + 1;
    for (i = 0; i < S.rocks.length; i++) {
      rk = S.rocks[i]; if (rk.near || !rk.img) continue;
      yBot = Math.max(yBot, V.py(0, rk.z) + 0.006 * V.sc(rk.z) - rk.img.oy + rk.img.h + 2);
    }
    S.rimBot = Math.min(H, Math.ceil(yBot));
    void prepRock;
    buildBranch();
  };

  /* 手前の角の岩（湯けむりの上に重ねる） */
  S.drawNear = function (ctx) {
    for (var i = 0; i < S.rocks.length; i++) if (S.rocks[i].near) drawRock(ctx, S.rocks[i]);
  };

  /* 水面の映り込み：呼ぶ側で座標の変換を決めておく */
  S.drawReflScene = function (x) {
    S.mir = true;
    drawSky(x); drawMountains(x); drawHillForest(x); drawGround(x); drawTrees(x);
    drawShrubs(x); drawFence(x); drawLantern(x); drawLampGlow(x, 1.2);
    drawRim(x);
    S.mir = false;
  };
})(window);
