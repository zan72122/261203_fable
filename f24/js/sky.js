/* 流星群 — 夜空（空の色・天の川・星・またたき・地上のシルエット）
   重い絵（空・天の川・暗い星・地上）は画面の大きさが変わったときだけ作り、毎フレームは貼るだけ。 */
(function (g) {
  'use strict';
  var RS = g.RS, U = RS.U, V = RS.view;
  var exp = Math.exp, sqrt = Math.sqrt;

  var sky = RS.sky = {
    bg: null, fg: null, fgY: 0, stars: [], planet: null, radiant: { x: 0, y: 0 },
    built: false, buildMs: 0
  };

  /* ---------- 天の川の帯の座標（u：帯にそって 0〜1、v：帯の中心からのずれ、どちらも帯の長さ L が単位） ---------- */
  var B = { ox: 0, oy: 0, dx: 1, dy: 0, nx: 0, ny: 1, L: 1, bow: 0.05 };
  function bandSetup() {
    var W = V.W, H = V.H, hy = V.hy;
    var ox = W * 0.15, oy = hy + H * 0.03, ex = W * 0.98, ey = -H * 0.12;
    if (H > W) { ox = W * 0.04; ex = W * 1.04; ey = -H * 0.05; }
    var dx = ex - ox, dy = ey - oy, L = sqrt(dx * dx + dy * dy);
    B.ox = ox; B.oy = oy; B.dx = dx / L; B.dy = dy / L; B.nx = -B.dy; B.ny = B.dx; B.L = L;
  }
  function bandXY(u, v) {
    var vv = v - B.bow * 4 * u * (1 - u);
    return { x: B.ox + (u * B.dx + vv * B.nx) * B.L, y: B.oy + (u * B.dy + vv * B.ny) * B.L };
  }
  sky.bandXY = bandXY;

  /* 天の川の明るさ（u, v → 0〜2 くらい）
     星の雲（明るいむら）を、帯にそって細長くのびた暗黒星雲（ちり）がけずる。ちりは「光をさえぎる厚み」として exp(-tau) で効かせる。 */
  function sq(x) { return x * x; }
  function mwIntensity(u, vr) {
    var w = 0.06 + 0.052 * exp(-sq((u - 0.06) / 0.22));
    var c0 = 0.014 * (U.fbm(u * 3 + 11, 0.5, 2) - 0.5);
    var q2 = sq((vr - c0) / w);
    if (q2 > 16) return 0;
    var prof = 0.58 * exp(-q2 * 1.15) + 0.42 * exp(-q2 / 5);
    var A = 0.34 + 1.0 * exp(-sq((u - 0.05) / 0.17)) + 0.28 * exp(-sq((u - 0.7) / 0.11)) + 0.14 * exp(-sq((u - 0.34) / 0.07));
    /* ゆがめた座標で、ちぎれたような形に */
    var wx = U.fbm(u * 7 + 5, vr * 12 + 3, 3) - 0.5, wy = U.fbm(u * 7 + 21, vr * 12 + 8, 3) - 0.5;
    var uu = u + wx * 0.035, vv = vr + wy * 0.022;
    var cl = U.fbm(uu * 15 + 3.1, vv * 26 + 7.7, 4);
    var bright = A * prof * (0.38 + 1.35 * Math.pow(cl, 1.6));
    /* いて座・たて座・はくちょう座の明るい星の雲 */
    bright += 0.8 * exp(-sq((u - 0.065) / 0.05) - sq((vr + 0.004) / 0.032)) * (0.6 + 0.8 * cl);
    bright += 0.42 * exp(-sq((u - 0.2) / 0.035) - sq((vr - 0.01) / 0.024)) * (0.6 + 0.8 * cl);
    /* ちりは銀河面（帯のまんなか）に集まっている → 外側はなめらか、まんなかに暗い構造 */
    var plane = exp(-sq(vr / (w * 0.75)));
    /* 暗黒帯：はくちょう座からいて座へつづく大きな裂け目 */
    var off = 0.011 * Math.sin(u * 7 + 1) + 0.002 + wy * 0.02;
    var wd = w * (0.1 + 0.16 * U.fbm(u * 8, 3.3, 2));
    var rq2 = sq((vr - off) / wd);
    var rift = exp(-rq2 * rq2 * 0.8) * U.sstep(0.06, 0.2, u) * (1 - U.sstep(0.8, 0.96, u)) * (0.22 + 0.95 * U.sstep(0.36, 0.66, U.fbm(uu * 9 + 7, vv * 16, 3)));
    /* 核のそばの、ちぎれた暗い雲と細い筋 */
    var rn = U.fbm(uu * 13 + 50, vv * 30 + 20, 4), ridge = 1 - Math.abs(rn * 2 - 1);
    var fil = U.sstep(0.86, 0.97, ridge) * exp(-sq((u - 0.12) / 0.18));
    var pt = U.sstep(0.6, 0.72, U.fbm(uu * 20 + 100, vv * 28 + 100, 4));
    var tau = rift * 2.3 + (fil * 1.1 + pt * 1.1) * plane;
    return bright * exp(-tau);
  }

  /* ---------- 星の色（スペクトル型のちがい） ---------- */
  var COLS = [
    [180, 200, 255],  /* 青白 */
    [225, 235, 255],  /* 白 */
    [255, 246, 228],  /* 黄白 */
    [255, 228, 184],  /* 黄 */
    [255, 200, 148],  /* だいだい */
    [255, 172, 128]   /* 赤っぽい */
  ];
  function pickCol(r) {
    var x = r();
    return x < 0.12 ? 0 : x < 0.42 ? 1 : x < 0.7 ? 2 : x < 0.86 ? 3 : x < 0.96 ? 4 : 5;
  }
  var spr = [];   /* 色ごとの星の絵 */
  function makeSprites() {
    spr = [];
    for (var i = 0; i < COLS.length; i++) spr.push(U.glowSprite(48, COLS[i], 0.09, 2.6));
    sky.redSpr = U.glowSprite(48, [255, 90, 70], 0.1, 2.2);
    sky.blueSpr = U.glowSprite(48, [90, 150, 255], 0.1, 2.2);
  }

  var cache = null;
  function release(c) { if (c) { c.width = 0; c.height = 0; } }
  function computeMW(W, H, hy, mS, key) {
    var bw = Math.ceil(W * mS), bh = Math.ceil((hy + H * 0.04) * mS);
    var mw = U.makeCanvas(bw, bh), mx = mw.getContext('2d');
    var img = mx.createImageData(bw, bh), d = img.data;
    var inten = new Float32Array(bw * bh);
    var L = B.L, cwm = [172, 190, 238], cwr = [255, 212, 162];
    for (var j = 0; j < bh; j++) {
      var py = (j + 0.5) / mS;
      var ext = 0.28 + 0.72 * U.sstep(0, H * 0.24, hy - py);
      for (var i = 0; i < bw; i++) {
        var px = (i + 0.5) / mS, ddx = px - B.ox, ddy = py - B.oy;
        var u = (ddx * B.dx + ddy * B.dy) / L, v = (ddx * B.nx + ddy * B.ny) / L;
        var vr = v + B.bow * 4 * u * (1 - u);
        var k = j * bw + i, o4 = k * 4;
        d[o4 + 3] = 255;
        var I = mwIntensity(u, vr);
        inten[k] = I;
        if (I <= 0.001) continue;
        var o = (1 - exp(-I * 0.95)) * ext * 90;
        var wm = exp(-sq((u - 0.05) / 0.2));
        d[o4] = o * (cwm[0] + (cwr[0] - cwm[0]) * wm) / 255;
        d[o4 + 1] = o * (cwm[1] + (cwr[1] - cwm[1]) * wm) / 255;
        d[o4 + 2] = o * (cwm[2] + (cwr[2] - cwm[2]) * wm) / 255;
      }
    }
    mx.putImageData(img, 0, 0);
    var blur = U.makeCanvas(Math.ceil(bw / 5), Math.ceil(bh / 5)), bx = blur.getContext('2d');
    bx.imageSmoothingEnabled = true; bx.drawImage(mw, 0, 0, blur.width, blur.height);
    return { key: key, bw: bw, bh: bh, mw: mw, blur: blur, inten: inten };
  }

  /* ---------- 作る ---------- */
  sky.build = function (seed) {
    var t0 = g.performance.now();
    var W = V.W, H = V.H, dpr = V.dpr, hy = V.hy, cw = V.canvas.width, ch = V.canvas.height;
    var sd = seed || 2408;
    /* 層ごとに別の乱数（解像度を変えて作り直しても、星や林の位置が変わらないように） */
    var r = U.rng(sd), rB = U.rng(sd * 3 + 1), rM = U.rng(sd * 5 + 2), rT = U.rng(sd * 7 + 3);
    bandSetup();
    if (!spr.length) makeSprites();
    /* 放射点：天の川の上のほう（ペルセウス座のあたり）、画面の右上のすこし外 */
    var rp = bandXY(1.04, 0.015);
    sky.radiant.x = rp.x; sky.radiant.y = rp.y;

    var bg = sky.bg && sky.bg.width === cw && sky.bg.height === ch ? sky.bg : null;
    /* iPad の Safari は古いキャンバスのメモリをなかなか手放さないので、大きさを 0 にしてから作り直す */
    if (!bg) { release(sky.bg); bg = U.makeCanvas(cw, ch); }
    var x = bg.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;

    /* 空の色：天頂は深い紺、地平線にむかって大気光でほんのり明るい */
    var gr = x.createLinearGradient(0, 0, 0, hy);
    gr.addColorStop(0, 'rgb(4,6,15)');
    gr.addColorStop(0.45, 'rgb(7,11,24)');
    gr.addColorStop(0.78, 'rgb(13,19,35)');
    gr.addColorStop(0.93, 'rgb(22,29,44)');
    gr.addColorStop(1, 'rgb(30,37,50)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    /* 地平線ちかくの大気光（うすい緑みどり）と、遠い町のあかり（左の低いところ） */
    x.globalCompositeOperation = 'lighter';
    var ag = x.createLinearGradient(0, hy - H * 0.22, 0, hy);
    ag.addColorStop(0, 'rgba(20,40,28,0)'); ag.addColorStop(0.7, 'rgba(14,26,18,0.35)'); ag.addColorStop(1, 'rgba(10,18,12,0.5)');
    x.fillStyle = ag; x.fillRect(0, hy - H * 0.22, W, H * 0.22 + 2);
    var tx = W * (H > W ? 0.12 : 0.07);
    var tg = x.createRadialGradient(tx, hy + H * 0.02, 0, tx, hy + H * 0.02, H * 0.42);
    tg.addColorStop(0, 'rgba(60,40,22,0.55)'); tg.addColorStop(0.4, 'rgba(36,24,16,0.25)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = tg; x.fillRect(0, hy - H * 0.45, W * 0.7, H * 0.5);

    /* 天の川：低い解像度で光の分布を計算して、ぼかして重ねる（同じ画面の大きさなら計算は 1 回だけ） */
    var mS = 0.55;
    var key = W + 'x' + H;
    if (!cache || cache.key !== key) { if (cache) { release(cache.mw); release(cache.blur); } cache = computeMW(W, H, hy, mS, key); }
    var bw = cache.bw, bh = cache.bh, mw = cache.mw, inten = cache.inten;
    x.imageSmoothingEnabled = true;
    try { x.imageSmoothingQuality = 'high'; } catch (e) {}
    x.drawImage(mw, 0, 0, bw / mS, bh / mS);
    /* もう一度、大きくぼかして重ねる（光のにじみ） */
    x.globalAlpha = 0.5;
    x.drawImage(cache.blur, 0, 0, bw / mS, bh / mS);
    x.globalAlpha = 1;
    function mwAt(px, py) {
      var i = (px * mS) | 0, j = (py * mS) | 0;
      if (i < 0 || j < 0 || i >= bw || j >= bh) return 0;
      return inten[j * bw + i];
    }
    sky.mwAt = mwAt;

    /* 暗い星：一面に散らばるものと、天の川にむらがるもの（1 フレームごとには描かない） */
    x.setTransform(1, 0, 0, 1, 0, 0);
    var area = (W * hy) / (1366 * 800);
    var nField = Math.round(3000 * area), nBand = Math.round(15000 * area * (0.6 + 0.4 * V.quality));
    var pd = dpr;
    function dot(sx, sy, b, col) {
      var ext = 0.25 + 0.75 * U.sstep(0, H * 0.2, hy - sy);
      var a = b * ext;
      if (a < 0.02) return;
      x.fillStyle = U.rgb(col, a > 1 ? 1 : a);
      var s = pd * (b > 0.42 ? 1.25 : 0.9);
      x.fillRect(sx * pd - s / 2, sy * pd - s / 2, s, s);
    }
    for (var n = 0; n < nField; n++) {
      var sx = r() * W, sy = r() * hy;
      dot(sx, sy, 0.07 + 0.42 * Math.pow(r(), 3), COLS[pickCol(r)]);
    }
    var tries = 0, placed = 0;
    while (placed < nBand && tries < nBand * 12) {
      tries++;
      var bx = rB() * W, by = rB() * hy, I2 = mwAt(bx, by);
      if (rB() * 1.3 > I2) continue;
      placed++;
      dot(bx, by, 0.06 + 0.36 * Math.pow(rB(), 3.2), COLS[pickCol(rB)]);
    }
    /* すこし明るい星（またたきはほとんど見えないので止めて描く） */
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.globalCompositeOperation = 'lighter';
    var nMid = Math.round(380 * area);
    for (n = 0; n < nMid; n++) {
      var mx2 = rM() * W, my = rM() * (hy - 4), c = pickCol(rM), b2 = 0.25 + 0.2 * rM();
      var e2 = 0.3 + 0.7 * U.sstep(0, H * 0.2, hy - my);
      var sz = 2.2 + 2.4 * b2;
      x.globalAlpha = b2 * e2;
      x.drawImage(spr[c], mx2 - sz / 2, my - sz / 2, sz, sz);
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    sky.bg = bg;

    /* またたく星（毎フレーム描く） */
    var st = [];
    function addStar(sx, sy, b, c) {
      if (sy > hy - 2 || sx < -4 || sx > W + 4 || sy < -4) return;
      var alt = U.sat((hy - sy) / (hy * 0.9));
      st.push({
        x: sx, y: sy, b: b, c: c,
        amp: 0.05 + 0.42 * Math.pow(1 - alt, 2.2),
        ext: 0.35 + 0.65 * U.sstep(0, H * 0.18, hy - sy),
        w1: 5 + rT() * 6, w2: 12 + rT() * 9, w3: 0.6 + rT() * 1.2,
        p1: rT() * 6.28, p2: rT() * 6.28, p3: rT() * 100,
        ct: alt < 0.35 && b > 0.8   /* 低い明るい星は色もちらつく */
      });
    }
    var nTw = Math.round(300 * area);
    for (n = 0; n < nTw; n++) {
      var ty = rT() * hy, tx2 = rT() * W;
      /* 天の川のあたりに少し多く */
      if (rT() < 0.35) { var tries2 = 0; while (tries2++ < 6 && mwAt(tx2, ty) < 0.4) { tx2 = rT() * W; ty = rT() * hy; } }
      addStar(tx2, ty, 0.42 + 0.55 * Math.pow(rT(), 2.2), pickCol(rT));
    }
    /* 夏の大三角とそのまわり（はくちょう座・わし座・こと座） */
    var named = [
      [0.60, -0.18, 1.55, 0],  /* ベガ */
      [0.74, 0.012, 1.2, 1],   /* デネブ */
      [0.42, 0.095, 1.35, 1],  /* アルタイル */
      [0.405, 0.085, 0.72, 4], /* タラゼド */
      [0.435, 0.104, 0.55, 3], /* アルシャイン */
      [0.69, 0.006, 0.85, 3],  /* サドル */
      [0.665, 0.058, 0.72, 3], /* ギェナー */
      [0.705, -0.05, 0.66, 1], /* デルタ */
      [0.565, 0.012, 0.6, 3],  /* アルビレオ */
      [0.607, -0.155, 0.5, 1], /* こと座 */
      [0.592, -0.148, 0.48, 1],
      [0.612, -0.137, 0.46, 1],
      [0.597, -0.130, 0.46, 1],
      [0.03, 0.17, 1.1, 5]     /* アンタレス（低い赤い星） */
    ];
    for (n = 0; n < named.length; n++) {
      var p = bandXY(named[n][0], named[n][1]);
      addStar(p.x, p.y, named[n][2], named[n][3]);
    }
    st.sort(function (a, b) { return b.b - a.b; });
    sky.stars = st;
    /* 木星（またたかない） */
    var jp = bandXY(0.27, 0.27);
    if (jp.y > hy - H * 0.12 || jp.x > W * 0.95) jp = { x: W * 0.62, y: hy * 0.55 };
    sky.planet = { x: jp.x, y: jp.y };

    buildLand(U.rng(sd * 11 + 4));
    sky.built = true;
    sky.buildMs = g.performance.now() - t0;
  };

  /* ---------- 地上：遠い山なみ・林・草はら ---------- */
  function buildLand(r) {
    var W = V.W, H = V.H, dpr = V.dpr, hy = V.hy;
    var top = Math.floor(hy - H * 0.16);
    sky.fgY = top;
    var fw = V.canvas.width, fh = Math.ceil((H - top) * dpr) + 1;
    var fg = sky.fg && sky.fg.width === fw && sky.fg.height === fh ? sky.fg : null;
    if (!fg) { release(sky.fg); fg = U.makeCanvas(fw, fh); }
    var x = fg.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, fw, fh);
    x.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
    var sd = r() * 50;
    /* 遠い山（空の光でうっすら見える） */
    var ridge = [];
    x.beginPath(); x.moveTo(0, H);
    for (var i = 0; i <= 96; i++) {
      var px = W * i / 96;
      var py = hy - H * (0.012 + 0.05 * Math.pow(U.fbm(i / 96 * 3.2 + sd, 1.7, 4), 1.6) * 1.6);
      ridge.push(py);
      x.lineTo(px, py);
    }
    x.lineTo(W, H); x.closePath();
    var mg = x.createLinearGradient(0, hy - H * 0.08, 0, hy + H * 0.04);
    mg.addColorStop(0, 'rgb(15,19,29)'); mg.addColorStop(1, 'rgb(8,10,16)');
    x.fillStyle = mg; x.fill();
    /* 遠くの家のあかり */
    var lights = [0.31, 0.335, 0.72];
    for (i = 0; i < lights.length; i++) {
      var lx = W * lights[i], li = Math.round(lights[i] * 96), ly = ridge[li] + H * (0.006 + 0.006 * i);
      var lg = x.createRadialGradient(lx, ly, 0, lx, ly, 3.2);
      lg.addColorStop(0, 'rgba(255,214,150,0.95)'); lg.addColorStop(0.18, 'rgba(255,180,100,0.5)'); lg.addColorStop(0.45, 'rgba(255,150,80,0.12)'); lg.addColorStop(1, 'rgba(255,150,80,0)');
      x.fillStyle = lg; x.fillRect(lx - 3.2, ly - 3.2, 6.4, 6.4);
    }
    /* 手前の丘と林 */
    var near = [];
    for (i = 0; i <= 120; i++) near.push(hy + H * (0.018 + 0.03 * (U.fbm(i / 120 * 2.4 + sd + 40, 5.5, 3) - 0.5)));
    function nearY(px) { var f = U.clamp(px / W, 0, 1) * 120, k = Math.floor(f), t = f - k; return near[k] + (near[Math.min(120, k + 1)] - near[k]) * t; }
    x.fillStyle = 'rgb(3,4,8)';
    x.beginPath(); x.moveTo(0, H);
    for (i = 0; i <= 120; i++) x.lineTo(W * i / 120, near[i]);
    x.lineTo(W, H); x.closePath(); x.fill();
    /* 木：杉のような三角と、丸い広葉樹。左右に林、まんなかは開けて空が広い */
    function cedar(cx, by, h) {
      var w = h * (0.24 + r() * 0.1), n = 10 + (r() * 6 | 0), lean = (r() - 0.5) * h * 0.06;
      x.beginPath(); x.moveTo(cx - w * 0.08, by + 2);
      for (var k = 0; k <= n; k++) {
        var t = k / n, yy = by - h * t, hw = w * 0.5 * Math.pow(1 - t, 0.95) * (k % 2 ? 0.55 + r() * 0.25 : 0.85 + r() * 0.3);
        x.lineTo(cx - hw - r() * w * 0.05 + lean * t, yy);
      }
      x.lineTo(cx + lean, by - h * 1.03);
      for (k = n; k >= 0; k--) {
        var t2 = k / n, yy2 = by - h * t2 - (k % 2 ? 0 : h * 0.015), hw2 = w * 0.5 * Math.pow(1 - t2, 0.95) * (k % 2 ? 0.55 + r() * 0.25 : 0.85 + r() * 0.3);
        x.lineTo(cx + hw2 + r() * w * 0.05 + lean * t2, yy2);
      }
      x.lineTo(cx + w * 0.08, by + 2); x.closePath(); x.fill();
    }
    function broad(cx, by, h) {
      /* 広葉樹：小さな葉のかたまりをたくさん重ねて、ふちがでこぼこの樹冠に */
      var w = h * (0.75 + r() * 0.5), cy = by - h * 0.6;
      x.fillRect(cx - h * 0.025, by - h * 0.4, h * 0.05, h * 0.42);
      /* 中は塗りつぶし、ふちに小さな葉のかたまりをたくさん（細かいでこぼこ） */
      var rx = w * 0.4, ry = h * 0.3;
      x.beginPath(); x.ellipse(cx, cy, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2); x.fill();
      for (var k = 0; k < 70; k++) {
        var a = r() * Math.PI * 2, rad = 0.72 + 0.3 * r();
        var bump = 1 + 0.18 * Math.sin(a * 3 + cx) + 0.1 * Math.sin(a * 7 + cy);
        var ex = cx + Math.cos(a) * rx * rad * bump, ey = cy + Math.sin(a) * ry * rad * bump;
        if (ey > by - h * 0.28) continue;
        var rr = h * (0.022 + r() * 0.035);
        x.beginPath(); x.arc(ex, ey, rr, 0, Math.PI * 2); x.fill();
      }
    }
    function forest(x0, x1, hmin, hmax, dens) {
      var px2 = x0;
      while (px2 < x1) {
        var hh = H * (hmin + (hmax - hmin) * r());
        if (r() < 0.7) cedar(px2, nearY(px2), hh); else broad(px2, nearY(px2), hh * 0.8);
        px2 += hh * (0.16 + r() * 0.22) / dens;
      }
      /* 木の根もとのやぶ（木と木をつなぐ） */
      x.beginPath(); x.moveTo(x0, nearY(x0) + 2);
      for (var q = 0; q <= 40; q++) {
        var bx2 = x0 + (x1 - x0) * q / 40;
        x.lineTo(bx2, nearY(bx2) - H * hmin * (0.25 + 0.35 * U.fbm(bx2 * 0.05 + sd, 2.2, 3)));
      }
      x.lineTo(x1, nearY(x1) + 2); x.closePath(); x.fill();
    }
    forest(-20, W * 0.2, 0.05, 0.11, 1);
    forest(W * 0.2, W * 0.3, 0.02, 0.05, 0.8);
    forest(W * 0.74, W * 0.84, 0.03, 0.06, 0.8);
    forest(W * 0.84, W + 20, 0.06, 0.12, 1);
    /* 草はら（手前ほど暗い）と草の穂 */
    var gg = x.createLinearGradient(0, hy, 0, H);
    gg.addColorStop(0, 'rgba(2,3,6,0)'); gg.addColorStop(1, 'rgba(1,1,3,0.9)');
    x.fillStyle = gg; x.fillRect(0, hy, W, H - hy);
    x.strokeStyle = 'rgb(4,5,9)'; x.lineCap = 'round';
    var nb = Math.round(W / 6);
    for (i = 0; i < nb; i++) {
      var gx = r() * W, gy = nearY(gx) + 1, gh = H * (0.006 + r() * 0.016), lean = (r() - 0.5) * gh * 0.8;
      x.lineWidth = 0.8 + r() * 0.8;
      x.beginPath(); x.moveTo(gx, gy + 2); x.quadraticCurveTo(gx + lean * 0.2, gy - gh * 0.6, gx + lean, gy - gh); x.stroke();
    }
    sky.fg = fg;
    sky.nearY = nearY;
  }

  /* ---------- 毎フレーム ---------- */
  sky.drawBg = function (c, alpha) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (alpha < 1) { c.fillStyle = '#000'; c.fillRect(0, 0, V.canvas.width, V.canvas.height); c.globalAlpha = alpha; }
    c.drawImage(sky.bg, 0, 0);
    c.globalAlpha = 1;
  };
  sky.drawFg = function (c) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(sky.fg, 0, Math.round(sky.fgY * V.dpr));
  };
  /* またたき：小さく速いゆらぎ（地平線に近いほど強い） */
  sky.drawStars = function (c, t, vis, limit) {
    var st = sky.stars, n = Math.min(st.length, limit || st.length);
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < n; i++) {
      var s = st[i];
      /* 目が慣れるまでは明るい星から見えてくる */
      var seen = U.sat((vis - (1.5 - s.b) * 0.55) * 2.2);
      if (seen <= 0) continue;
      var n3 = U.noise1(t * s.w3 * 2.3 + s.p3, 3) - 0.5;
      var tw = 1 + s.amp * (0.5 * Math.sin(t * s.w1 + s.p1) + 0.3 * Math.sin(t * s.w2 + s.p2) + 0.9 * n3);
      if (tw < 0.15) tw = 0.15;
      var b = s.b * s.ext * tw * seen;
      var sz = 2.2 + 4 * Math.pow(b, 1.3) + (b > 1 ? 6 * (b - 1) : 0);
      var a = 0.3 + 0.6 * b; if (a > 1) a = 1;
      c.globalAlpha = a;
      c.drawImage(spr[s.c], s.x - sz / 2, s.y - sz / 2, sz, sz);
      if (b > 0.85) {
        /* 明るい星のまわりのにじみ */
        var hs = sz * 2.6;
        c.globalAlpha = Math.min(0.35, (b - 0.85) * 0.4);
        c.drawImage(spr[s.c], s.x - hs / 2, s.y - hs / 2, hs, hs);
      }
      if (s.ct) {
        /* 低い明るい星は赤・青にちらちら色がかわる */
        var ph = Math.sin(t * s.w2 * 0.9 + s.p1 * 3) + 0.6 * Math.sin(t * s.w1 * 1.7 + s.p2);
        c.globalAlpha = Math.min(0.5, Math.abs(ph) * 0.3) * seen;
        var cs = sz * 1.15;
        c.drawImage(ph > 0 ? sky.redSpr : sky.blueSpr, s.x - cs / 2, s.y - cs / 2, cs, cs);
      }
    }
    /* 惑星：またたかずに、しずかに光る */
    var p = sky.planet;
    if (p) {
      var ps = U.sat(vis * 2);
      c.globalAlpha = 0.95 * ps;
      c.drawImage(spr[2], p.x - 5.5, p.y - 5.5, 11, 11);
      c.globalAlpha = 0.25 * ps;
      c.drawImage(spr[3], p.x - 11, p.y - 11, 22, 22);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  };
})(window);
