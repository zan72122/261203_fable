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

  /* ---------- 丘の森（霧の中の小さな木） ---------- */
  function drawHillForest(ctx) {
    var z = 85, W = V.W;
    var xL = V.xAt(-30, z), xR = V.xAt(W + 30, z);
    function ridge(x) { return 5 + 9 * U.fbm(x / 40 + 7, 1.3, 3, 9) + 4 * Math.sin(x / 31 + 0.4); }
    mirrorAt(ctx, z, function () {
      var n = 50, k;
      ctx.beginPath(); ctx.moveTo(-30, V.py(0, z) + 30);
      for (k = 0; k <= n; k++) { var x = xL + (xR - xL) * k / n; ctx.lineTo(V.px(x, z), V.py(ridge(x), z)); }
      ctx.lineTo(W + 30, V.py(0, z) + 30); ctx.closePath();
      var gr = ctx.createLinearGradient(0, V.py(16, z), 0, V.py(0, z));
      gr.addColorStop(0, fogc([150, 160, 178], 0.62)); gr.addColorStop(1, fogc([120, 132, 150], 0.6));
      ctx.fillStyle = gr; ctx.fill();
      /* 斜面の木（奥から手前へ） */
      var r = U.rng(31), sc = V.sc(z);
      for (var i = 0; i < 520; i++) {
        var x2 = xL + (xR - xL) * r(), top = ridge(x2), yb = r() * top;
        var zz = z - r() * 25, fk = 0.48 + (zz - 60) / 25 * 0.12;
        var hgt = r.range(4, 9), wd = hgt * r.range(0.32, 0.45), sx = V.px(x2, zz), sy = V.py(yb, zz), s2 = V.sc(zz);
        var tx = sx, ty = sy - hgt * s2;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(sx - wd * s2 * 0.5, sy); ctx.lineTo(sx + wd * s2 * 0.5, sy); ctx.closePath();
        ctx.fillStyle = fogc([38, 50, 52], fk); ctx.fill();
        /* 雪をかぶった段 */
        ctx.fillStyle = fogca([225, 232, 242], fk, 0.85);
        for (var t = 0.15; t < 0.95; t += 0.24) {
          var yy = ty + (sy - ty) * t, ww = wd * s2 * 0.5 * t;
          ctx.fillRect(tx - ww * 0.8, yy, ww * 1.6, Math.max(0.6, (sy - ty) * 0.06));
        }
      }
      void sc;
    });
  }

  /* ---------- 杉（雪をのせた段々の枝） ---------- */
  function drawCedar(ctx, x, z, Ht, Wd, seed) {
    var r = U.rng(seed), fk = fogK(z), s = V.sc(z);
    var bx = V.px(x, z), by = V.py(GROUND_Y, z);
    var lp = lampAt(x, 2, z);
    var dark = U.mix([22, 34, 30], LIGHT, lp * 0.15), snowL = U.mix([226, 233, 244], LIGHT, lp * 0.3), snowS = [120, 136, 165];
    mirrorAt(ctx, z, function () {
      /* 幹 */
      ctx.fillStyle = fogc([40, 32, 30], fk);
      var tw = Math.max(1, Wd * 0.05 * s);
      ctx.fillRect(bx - tw / 2, by - Ht * 0.9 * s, tw, Ht * 0.9 * s);
      var n = Math.max(10, Math.min(30, (Ht * s / 14) | 0)), low = 0.12;
      for (var i = 0; i < n; i++) {
        var t = i / n, h = Ht * (low + t * (1 - low) * 0.97);
        var w = Wd * 0.5 * Math.pow(1 - t, 0.95) * r.range(0.75, 1.15) + 0.15;
        var th = (Ht * (1 - low) / n) * 1.6;
        for (var sd = -1; sd <= 1; sd += 2) {
          var ww = w * r.range(0.8, 1.1), drp = ww * r.range(0.25, 0.45);
          var ax = bx, ay = by - h * s, tx = bx + sd * ww * s, ty = ay + drp * s;
          /* 葉のかたまり（下に垂れる） */
          ctx.beginPath();
          ctx.moveTo(ax, ay - th * 0.25 * s);
          ctx.quadraticCurveTo(bx + sd * ww * 0.55 * s, ay - th * 0.15 * s, tx, ty);
          ctx.quadraticCurveTo(bx + sd * ww * 0.6 * s, ay + th * 0.9 * s, ax, ay + th * 0.75 * s);
          ctx.closePath();
          ctx.fillStyle = fogc(U.mul(dark, r.range(0.8, 1.2)), fk); ctx.fill();
          /* 枝の上の雪 */
          var p = [], m = 7, j;
          for (j = 0; j <= m; j++) {
            var u = j / m, xx = U.lerp(ax, tx, u * 0.92), base = ay - th * 0.25 * s + (ty - ay + th * 0.25 * s) * Math.pow(u * 0.92, 1.6);
            var thick = th * s * (0.42 * (1 - u * 0.75)) * r.range(0.7, 1.3);
            p.push(xx, base - thick);
          }
          for (j = m; j >= 0; j--) {
            var u2 = j / m, xx2 = U.lerp(ax, tx, u2 * 0.92), base2 = ay - th * 0.25 * s + (ty - ay + th * 0.25 * s) * Math.pow(u2 * 0.92, 1.6);
            p.push(xx2, base2 + th * s * 0.18 * r.range(0.6, 1.4));
          }
          ctx.beginPath(); smoothPath(ctx, p, true);
          var gy0 = ay - th * 0.6 * s, gy1 = ty + th * 0.3 * s;
          var gs = ctx.createLinearGradient(0, gy0, 0, gy1);
          gs.addColorStop(0, fogc(snowL, fk)); gs.addColorStop(1, fogc(snowS, fk));
          ctx.fillStyle = gs; ctx.fill();
        }
      }
      /* てっぺん */
      ctx.beginPath(); ctx.moveTo(bx, by - Ht * 1.02 * s); ctx.lineTo(bx - Wd * 0.05 * s, by - Ht * 0.9 * s); ctx.lineTo(bx + Wd * 0.05 * s, by - Ht * 0.9 * s); ctx.closePath();
      ctx.fillStyle = fogc(snowS, fk); ctx.fill();
    });
  }
  function drawTrees(ctx) {
    var r = U.rng(101), list = [];
    /* 左（竹垣のうしろ）は高い杉が並ぶ。右は少しあけて遠くの山を見せる */
    var zs = [26, 24, 22, 21, 19, 17, 15, 14, 12.5, 11.5];
    for (var i = 0; i < zs.length; i++) {
      var z = zs[i], hw = V.halfW(z), fr = r();
      var x = -hw * 1.1 + fr * hw * 1.45;
      if (i < 3) x = hw * r.range(0.35, 1.05);
      list.push({ x: x, z: z, H: r.range(14, 20), W: r.range(3.2, 4.4), seed: (r() * 1e6) | 0 });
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
      /* たて板（割り竹） */
      var sw = 0.055 * s, r = U.rng(66), x;
      for (x = L; x < R; x += sw) {
        var k = r.range(0.85, 1.12), c = U.mul([118, 104, 82], k);
        ctx.fillStyle = fogc(c, fk + 0.05); ctx.fillRect(x, yt, sw + 0.6, yb - yt);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + sw * 0.82, yt, Math.max(0.5, sw * 0.18), yb - yt);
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
      for (x = L - 6; x <= R + 6; x += 5) p.push(x, yt - ch * 0.4 - (0.06 + 0.07 * U.noise1(x * 0.02, 8) + 0.02 * U.noise1(x * 0.11, 9)) * s);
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

  /* ---------- 雪をかぶった植え込み ---------- */
  function drawShrubs(ctx) {
    var r = U.rng(303), L = S.lamp, list = [];
    for (var i = 0; i < 7; i++) {
      var z = r.range(7.0, 10.5), hw = V.halfW(z);
      var x = U.lerp(L.x - 0.6, hw + 0.8, r());
      list.push({ x: x, z: z, w: r.range(0.9, 1.7), h: r.range(0.45, 0.85), seed: (r() * 1e6) | 0 });
    }
    list.sort(function (a, b) { return b.z - a.z; });
    list.forEach(function (b) {
      var s = V.sc(b.z), cx = V.px(b.x, b.z), cy = V.py(GROUND_Y, b.z), w = b.w * s, h = b.h * s, fk = fogK(b.z), rr = U.rng(b.seed);
      var lp = lampAt(b.x, GROUND_Y + 0.4, b.z);
      mirrorAt(ctx, b.z, function () {
        /* 下ののぞく葉 */
        ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.38, w * 0.5, h * 0.42, 0, 0, U.TAU);
        ctx.fillStyle = fogc([26, 40, 34], fk); ctx.fill();
        /* 雪のドーム */
        var p = [], n = 16;
        for (var k = 0; k <= n; k++) {
          var a = Math.PI * (k / n), rad = 1 + 0.08 * (rr() - 0.5);
          p.push(cx + Math.cos(a) * w * 0.52 * rad, cy - h * 0.3 - Math.sin(a) * h * 0.72 * rad);
        }
        for (k = n; k >= 0; k--) {
          var a2 = Math.PI * (k / n);
          p.push(cx + Math.cos(a2) * w * 0.5, cy - h * 0.3 + Math.sin(a2) * h * 0.08 + rr() * h * 0.08);
        }
        ctx.beginPath(); smoothPath(ctx, p, true);
        var gs = ctx.createLinearGradient(cx - w * 0.3, cy - h, cx + w * 0.2, cy - h * 0.1);
        gs.addColorStop(0, fogc(U.mix([232, 238, 248], LIGHT, lp * 0.5), fk)); gs.addColorStop(1, fogc(U.mix([128, 144, 172], LIGHT, lp * 0.4), fk));
        ctx.fillStyle = gs; ctx.fill();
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
        ctx.beginPath(); ctx.ellipse(botx, Y(0.0), lw * 1.5, lw * 0.5, 0, 0, U.TAU);
        ctx.fillStyle = 'rgb(220,206,196)'; ctx.fill();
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
      /* 笠の上のこんもりした雪 */
      var p = [], n = 22, rr = U.rng(808);
      for (var k = 0; k <= n; k++) {
        var a = Math.PI * k / n, rx = cw * 0.55, ry = 0.3 * s;
        var bump = 1 + 0.05 * (rr() - 0.5);
        p.push(bx + Math.cos(a) * rx * bump, cy - ch * 0.95 - Math.pow(Math.sin(a), 0.75) * ry * bump);
      }
      p.push(bx - cw * 0.56, cy - ch * 0.4, bx - cw * 0.5, cy - ch * 0.25, bx + cw * 0.5, cy - ch * 0.25, bx + cw * 0.56, cy - ch * 0.4);
      ctx.beginPath(); smoothPath(ctx, p, true);
      var gsn = ctx.createLinearGradient(bx - cw * 0.3, cy - 0.35 * s, bx + cw * 0.2, cy);
      gsn.addColorStop(0, 'rgb(236,240,250)'); gsn.addColorStop(0.6, 'rgb(190,200,222)'); gsn.addColorStop(1, 'rgb(150,160,186)');
      ctx.fillStyle = gsn; ctx.fill();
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
  function drawRock(ctx, rk) {
    var z = rk.z, s = V.sc(z), bx = V.px(rk.x, z), by = V.py(0, z) + 0.02 * s;
    var w = rk.w * s, h = rk.h * s, r = U.rng(rk.seed);
    if (bx + w < -20 || bx - w > V.W + 20) return;
    var lp = lampAt(rk.x, rk.h, z), lpx = V.px(S.lamp.x, S.lamp.z);
    mirrorAt(ctx, z, function () {
      var p = [], n = 18, i, a, skew = r.range(-0.25, 0.25), flat = r.range(0.55, 0.85);
      var ph = r() * 10;
      for (i = 0; i <= n; i++) {
        a = Math.PI * i / n;
        var rr = 1 + 0.09 * (U.noise1(i * 0.9 + ph, rk.seed) - 0.5) * 2;
        var sy = Math.pow(Math.sin(a), flat);
        p.push(bx + Math.cos(a) * w * 0.5 * rr + skew * w * 0.25 * sy, by - sy * h * rr);
      }
      /* 下（水ぎわ）は少しでこぼこ */
      var botN = 6;
      for (i = 1; i < botN; i++) p.push(bx - w * 0.5 + w * (i / botN), by + (r() * 0.03 + 0.01) * s);
      ctx.beginPath(); smoothPath(ctx, p, true);
      var base = rk.near ? [58, 56, 56] : [70, 68, 68];
      ctx.fillStyle = U.rgb(U.mix(base, LIGHT, lp * 0.25)); ctx.fill();
      ctx.save(); ctx.clip();
      overlayTex(ctx, texRock, 0.85, Math.max(0.25, s / 260), bx * 0.3, by * 0.7);
      /* まるみ：上は空の光、下と左右は暗く */
      var gv = ctx.createLinearGradient(0, by - h, 0, by);
      gv.addColorStop(0, 'rgba(150,165,195,0.22)'); gv.addColorStop(0.45, 'rgba(0,0,0,0)'); gv.addColorStop(0.75, 'rgba(8,10,16,0.35)'); gv.addColorStop(1, 'rgba(5,6,10,0.7)');
      ctx.fillStyle = gv; ctx.fillRect(bx - w, by - h * 1.2, w * 2, h * 1.4);
      var gr = ctx.createRadialGradient(bx + skew * w * 0.2, by - h * 0.6, 0, bx, by - h * 0.4, w * 0.62);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(4,6,10,0.55)');
      ctx.fillStyle = gr; ctx.fillRect(bx - w, by - h * 1.2, w * 2, h * 1.4);
      /* 灯籠の側があたたかく照らされる */
      if (lp > 0.03) {
        var sd = lpx > bx ? 1 : -1;
        var gl = ctx.createLinearGradient(bx - sd * w * 0.5, 0, bx + sd * w * 0.5, 0);
        gl.addColorStop(0, 'rgba(255,170,90,0)'); gl.addColorStop(1, 'rgba(255,170,90,' + Math.min(0.5, lp * 0.9).toFixed(3) + ')');
        ctx.fillStyle = gl; ctx.fillRect(bx - w, by - h * 1.2, w * 2, h * 1.4);
      }
      /* 水ぎわの濡れたつや */
      ctx.strokeStyle = 'rgba(190,205,230,0.16)'; ctx.lineWidth = Math.max(0.6, 0.008 * s);
      for (i = 0; i < 5; i++) {
        var yy = by - h * r.range(0.05, 0.3), xx = bx + w * r.range(-0.4, 0.3);
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + w * 0.08, yy - h * 0.03, xx + w * r.range(0.1, 0.25), yy + h * 0.02); ctx.stroke();
      }
      ctx.restore();
      /* 雪のかたまり（湯に近い側はとけて少しさがる） */
      if (!rk.noSnow) {
        var a0 = r.range(0.12, 0.3) * Math.PI, a1 = r.range(0.7, 0.88) * Math.PI, m = 14, T = Math.min(h * 0.5, (0.07 + r() * 0.08) * s), q = [];
        for (i = 0; i <= m; i++) {
          a = a0 + (a1 - a0) * i / m;
          var rr2 = 1 + 0.09 * (U.noise1((a / Math.PI) * n * 0.9 + ph, rk.seed) - 0.5) * 2;
          var sy2 = Math.pow(Math.sin(a), flat), u = i / m;
          var th2 = T * Math.pow(Math.sin(u * Math.PI), 0.55) * (0.85 + 0.3 * U.noise1(u * 5, rk.seed + 1));
          q.push(bx + Math.cos(a) * w * 0.5 * rr2 + skew * w * 0.25 * sy2, by - sy2 * h * rr2 - th2);
        }
        for (i = m; i >= 0; i--) {
          a = a0 + (a1 - a0) * i / m;
          var rr3 = 1 + 0.09 * (U.noise1((a / Math.PI) * n * 0.9 + ph, rk.seed) - 0.5) * 2;
          var sy3 = Math.pow(Math.sin(a), flat), u3 = i / m;
          var drop = T * (0.25 + 0.35 * Math.sin(u3 * Math.PI)) * (0.6 + r() * 0.8);
          q.push(bx + Math.cos(a) * w * 0.5 * rr3 * 0.98 + skew * w * 0.25 * sy3, by - sy3 * h * rr3 + drop);
        }
        ctx.beginPath(); smoothPath(ctx, q, true);
        var top = by - h - T, gs = ctx.createLinearGradient(bx - w * 0.2, top, bx + w * 0.1, by - h * 0.6);
        var lit = U.mix([226, 233, 245], LIGHT, lp * 0.45), shd = U.mix([118, 134, 166], LIGHT, lp * 0.3);
        gs.addColorStop(0, U.rgb(lit)); gs.addColorStop(0.55, U.rgb(U.mix(lit, shd, 0.45))); gs.addColorStop(1, U.rgb(shd));
        ctx.fillStyle = gs; ctx.fill();
        ctx.save(); ctx.clip();
        overlayTex(ctx, texSnow, 0.4, Math.max(0.3, s / 200), bx, by);
        ctx.restore();
      }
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
      ctx.strokeStyle = 'rgba(225,232,244,0.95)'; ctx.lineWidth = th * 0.35;
      ctx.beginPath(); ctx.moveTo(x0, y0 - th * 0.55); ctx.lineTo(U.lerp(x0, x1, 0.8), U.lerp(y0, y1, 0.8) - th * 0.5); ctx.stroke();
      ctx.restore();
    });
  }
  function drawRim(ctx) {
    var sp = S.spout;
    for (var i = 0; i < S.rocks.length; i++) {
      var rk = S.rocks[i];
      if (rk.spout) { drawRock(ctx, rk); drawSpoutPipe(ctx); }
      else drawRock(ctx, rk);
    }
    void sp;
  }

  /* ---------- 手前の松の枝（ぼけている） ---------- */
  function buildBranch() {
    var W = V.W, H = V.H;
    var bw = Math.round(Math.min(W * 0.55, H * 0.75)), bh = Math.round(bw * 0.62), q = 0.5;
    var c = U.makeCanvas(bw * q, bh * q), x = c.getContext('2d');
    x.scale(q, q);
    var r = U.rng(4321);
    /* 右上の外から左下へのびる枝 */
    var pts = [];
    for (var i = 0; i <= 12; i++) {
      var t = i / 12;
      pts.push({ x: bw * (1.05 - t * 0.95), y: bh * (0.02 + t * 0.32 + Math.sin(t * 3) * 0.06) });
    }
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = 'rgb(30,24,22)';
    for (i = 0; i < pts.length - 1; i++) {
      x.lineWidth = bw * 0.03 * (1 - i / pts.length) + 2;
      x.beginPath(); x.moveTo(pts[i].x, pts[i].y); x.lineTo(pts[i + 1].x, pts[i + 1].y); x.stroke();
    }
    /* 葉の房（松葉）と雪 */
    var tufts = [];
    for (i = 2; i < pts.length; i++) {
      var p = pts[i], n = i % 2 ? 2 : 1;
      for (var k = 0; k < n; k++) tufts.push({ x: p.x + r.range(-0.04, 0.04) * bw, y: p.y + r.range(0.0, 0.08) * bh, R: bw * r.range(0.06, 0.1) * (1 - i / 16) });
      /* 小枝 */
      x.lineWidth = 3; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - bw * 0.04, p.y + bh * 0.12); x.stroke();
      tufts.push({ x: p.x - bw * 0.05, y: p.y + bh * 0.14, R: bw * r.range(0.05, 0.08) * (1 - i / 16) });
    }
    tufts.forEach(function (tf) {
      for (var j = 0; j < 46; j++) {
        var a = -Math.PI * r.range(-0.1, 1.1), L = tf.R * r.range(0.6, 1.1);
        x.strokeStyle = r() < 0.5 ? 'rgb(22,40,30)' : 'rgb(34,56,40)'; x.lineWidth = 1.6;
        x.beginPath(); x.moveTo(tf.x, tf.y); x.lineTo(tf.x + Math.cos(a) * L, tf.y + Math.sin(a) * L * 0.8 + L * 0.25); x.stroke();
      }
    });
    tufts.forEach(function (tf) {
      var sx = tf.x + r.range(-0.2, 0.2) * tf.R, sy = tf.y - tf.R * 0.45, rx = tf.R * r.range(0.8, 1.05), ry = tf.R * r.range(0.35, 0.5);
      var gs = x.createLinearGradient(0, sy - ry, 0, sy + ry);
      gs.addColorStop(0, 'rgb(236,240,248)'); gs.addColorStop(1, 'rgb(150,164,192)');
      x.fillStyle = gs; x.beginPath(); x.ellipse(sx, sy, rx, ry, r.range(-0.2, 0.2), 0, U.TAU); x.fill();
    });
    /* 枝の上の雪 */
    x.strokeStyle = 'rgb(222,230,242)';
    for (i = 0; i < pts.length - 1; i++) {
      x.lineWidth = bw * 0.018 * (1 - i / pts.length) + 1;
      x.beginPath(); x.moveTo(pts[i].x, pts[i].y - x.lineWidth); x.lineTo(pts[i + 1].x, pts[i + 1].y - x.lineWidth); x.stroke();
    }
    S.branch = { c: U.softBlur(c, 2), w: bw, h: bh, tufts: tufts };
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
    drawSky(x); drawMountains(x); drawHillForest(x); drawGround(x); drawTrees(x);
    drawShrubs(x); drawFence(x); drawLantern(x); drawLampGlow(x, 1);
    /* ふちの岩は水の上に重ねる（別の層） */
    var rim = S.rim = S.rim || document.createElement('canvas');
    rim.width = Math.round(W * dpr); rim.height = Math.round(H * dpr);
    var rx = rim.getContext('2d');
    rx.setTransform(dpr, 0, 0, dpr, 0, 0); rx.clearRect(0, 0, W, H);
    drawRim(rx);
    /* 岩の層が実際に絵を持つ上端（水の上に重ねる範囲を小さくする） */
    var yTop = H;
    for (var i = 0; i < S.rocks.length; i++) { var rk = S.rocks[i]; yTop = Math.min(yTop, V.py(rk.h * 1.35 + 0.15, rk.z)); }
    S.rimTop = Math.max(0, Math.floor(yTop));
    buildBranch();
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
