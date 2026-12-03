/* 入道雲 — 空・夕焼けの色・遠くの山・野原・手前の草
   時間帯は S（0：真昼 → 0.5：午後おそく → 1：夕日 → 1.5：日の入り後 → 2：たそがれ）で表す。 */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U, V = NY.view, cam = NY.cam, SP = NY.sprites;
  var hex = U.hex;
  var SC = NY.scene = {};

  /* ---------- 色のキーフレーム ---------- */
  function K(list) { return list.map(function (e) { return [e[0], typeof e[1] === 'string' ? hex(e[1]) : e[1]]; }); }
  var sky = {
    zen: K([[0, '#1a50b0'], [0.5, '#1f4ea6'], [1, '#26397a'], [1.5, '#17265a'], [2, '#0b1431']]),
    up: K([[0, '#2c6fce'], [0.5, '#3a6fc0'], [1, '#475495'], [1.5, '#2b3470'], [2, '#151f48']]),
    mid: K([[0, '#629fe0'], [0.5, '#76a0d2'], [1, '#8c79a6'], [1.5, '#5a4e86'], [2, '#2a2e60']]),
    low: K([[0, '#a7ccee'], [0.5, '#bcc6d6'], [1, '#d99ca2'], [1.5, '#a07494'], [2, '#4c4676']]),
    hor: K([[0, '#d2e5f2'], [0.5, '#e9dcc6'], [1, '#f3c09a'], [1.5, '#d49a8a'], [2, '#7a6383']])
  };
  var cl = {
    amb: K([[0, [0.385, 0.42, 0.50]], [0.5, [0.36, 0.37, 0.47]], [0.75, [0.31, 0.29, 0.43]], [1, [0.31, 0.23, 0.41]], [1.5, [0.23, 0.18, 0.33]], [2, [0.13, 0.13, 0.24]]]),
    /* 日なたは 白 → 金色 → だいだい → もも色。日かげは 青むらさき → むらさき */
    sun: K([[0, [0.64, 0.63, 0.61]], [0.5, [0.74, 0.62, 0.42]], [0.75, [0.9, 0.64, 0.3]], [1, [0.88, 0.47, 0.25]], [1.5, [0.7, 0.29, 0.27]], [2, [0.3, 0.1, 0.14]]])
  };
  var land = {
    far: K([[0, '#94b2cf'], [0.5, '#a5abc0'], [1, '#9a86a6'], [1.5, '#5d4e78'], [2, '#2d2c52']]),
    near: K([[0, '#6e93ae'], [0.5, '#7d8aa2'], [1, '#6e5f84'], [1.5, '#3f3860'], [2, '#1e2140']]),
    tree: K([[0, '#456e4b'], [0.5, '#4f6448'], [1, '#3d3a4c'], [1.5, '#242338'], [2, '#121527']]),
    tintC: K([[0, [1, 0.85, 0.6]], [0.5, [1, 0.72, 0.42]], [1, [0.3, 0.18, 0.32]], [1.5, [0.12, 0.1, 0.22]], [2, [0.03, 0.04, 0.1]]]),
    tintA: [[0, 0], [0.5, 0.14], [1, 0.62], [1.5, 0.76], [2, 0.84]],
    grass: K([[0, '#4d8a2e'], [0.5, '#5a7e2c'], [1, '#4a4436'], [1.5, '#262636'], [2, '#10131f']]),
    grassHi: K([[0, '#9cc95a'], [0.5, '#c6b65a'], [1, '#c98a4c'], [1.5, '#4a3a4c'], [2, '#1a1c2c']]),
    head: K([[0, '#b9cf7a'], [0.5, '#d8c47a'], [1, '#e3a066'], [1.5, '#5c4a5e'], [2, '#1e2030']])
  };

  SC.pal = function (S) {
    var p = {};
    p.zen = U.keyed(sky.zen, S, true); p.up = U.keyed(sky.up, S, true); p.mid = U.keyed(sky.mid, S, true);
    p.low = U.keyed(sky.low, S, true); p.hor = U.keyed(sky.hor, S, true);
    p.amb = U.keyed(cl.amb, S, true); p.sun = U.keyed(cl.sun, S, true);
    p.mixL = U.sstep(0.05, 1.0, S);
    /* 地球の影（日が沈むと、雲の下から順に影に入る） */
    p.shadowH = S < 0.82 ? -10 : U.keyed([[0.82, -1], [1.0, 1.2], [1.3, 5], [1.6, 10.5], [1.85, 15]], S);
    var Ld = SP.Lw_day, Ls = SP.Lw_set, m = p.mixL;
    var L = [Ld[0] + (Ls[0] - Ld[0]) * m, Ld[1] + (Ls[1] - Ld[1]) * m, Ld[2] + (Ls[2] - Ld[2]) * m], l = Math.hypot(L[0], L[1], L[2]);
    p.L = [L[0] / l, L[1] / l, L[2] / l];
    p.far = U.keyed(land.far, S, true); p.near = U.keyed(land.near, S, true); p.tree = U.keyed(land.tree, S, true);
    p.tintC = U.keyed(land.tintC, S, true); p.tintA = U.keyed(land.tintA, S);
    p.grass = U.keyed(land.grass, S, true); p.grassHi = U.keyed(land.grassHi, S, true); p.head = U.keyed(land.head, S, true);
    p.stars = U.sstep(1.45, 2, S);
    p.S = S;
    return p;
  };

  /* ---------- 空 ---------- */
  SC.drawSky = function (ctx, pal) {
    var W = V.W, H = V.H, hy = cam.horizonY();
    var y = function (deg) { return cam.elevY(deg * Math.PI / 180); };
    var top = Math.min(0, y(60)), gr = ctx.createLinearGradient(0, top, 0, hy);
    var span = hy - top, st = function (deg) { return U.clamp((y(deg) - top) / span, 0, 1); };
    gr.addColorStop(0, U.css(pal.zen));
    gr.addColorStop(st(28), U.css(pal.up));
    gr.addColorStop(st(10), U.css(pal.mid));
    gr.addColorStop(st(3.2), U.css(pal.low));
    gr.addColorStop(1, U.css(pal.hor));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.ceil(hy) + 2);
    /* 太陽のある左側は少し明るい（夕方は暖かい色） */
    var S = pal.S, sx = -W * 0.25, sy = U.lerp(-H * 0.4, hy, U.sstep(0, 1, S));
    var rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.9);
    var gc = S < 0.5 ? [1, 1, 0.97] : U.mix3([1, 0.9, 0.7], [1, 0.6, 0.45], U.sat(S - 0.5) * 2);
    var ga = S < 1 ? U.lerp(0.22, 0.35, S) : U.lerp(0.35, 0.0, U.sat(S - 1));
    rg.addColorStop(0, U.css(gc, ga)); rg.addColorStop(1, U.css(gc, 0));
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, hy + 2);
  };

  /* ---------- 遠くの空気のかすみ ----------
     空と同じグラデーションをうすく重ねる。空はそのまま、遠くの雲だけが空の色に少しなじむ。 */
  SC.drawAerial = function (ctx, pal, a) {
    ctx.globalAlpha = a; SC.drawSky(ctx, pal); ctx.globalAlpha = 1;
  };

  /* ---------- 星（たそがれ） ---------- */
  var stars = null;
  function buildStars() {
    var r = U.rng(77); stars = [];
    for (var i = 0; i < 160; i++) stars.push({ x: r(), e: 6 + Math.pow(r(), 0.8) * 70, m: Math.pow(r(), 3), ph: r() * 6.28 });
  }
  SC.drawStars = function (ctx, pal, t) {
    if (pal.stars <= 0.01) return;
    if (!stars) buildStars();
    var W = V.W;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], yy = cam.elevY(s.e * Math.PI / 180);
      if (yy < -2) continue;
      var a = pal.stars * (0.25 + 0.75 * s.m) * (0.8 + 0.2 * Math.sin(t * 2.3 + s.ph)) * U.sstep(6, 20, s.e);
      ctx.fillStyle = 'rgba(235,238,255,' + a.toFixed(3) + ')';
      var rr = 0.6 + s.m * 1.1;
      ctx.fillRect(s.x * W - rr * 0.5, yy - rr * 0.5, rr, rr);
    }
  };

  /* ---------- 地平線ちかくのかすみ（雲の下のほうにかかる） ---------- */
  SC.drawHaze = function (ctx, pal) {
    var hy = cam.horizonY(), y1 = cam.elevY(10 * Math.PI / 180);
    var gr = ctx.createLinearGradient(0, y1, 0, hy);
    gr.addColorStop(0, U.css(pal.hor, 0));
    gr.addColorStop(0.6, U.css(pal.hor, 0.18));
    gr.addColorStop(1, U.css(pal.hor, 0.62));
    ctx.fillStyle = gr; ctx.fillRect(0, y1, V.W, hy - y1 + 1);
  };

  /* ---------- 遠くの山と林（毎フレーム線で描く） ---------- */
  var ridge = null;
  function buildRidges() {
    var n = U.makeNoise(4242), N = 160;
    ridge = { far: [], near: [], tree: [] };
    for (var i = 0; i <= N; i++) {
      var u = i / N;
      ridge.far.push(0.32 + 0.38 * Math.max(0, n.fbm(u * 3.2, 0.5, 4) + 0.35) + 0.18 * Math.exp(-Math.pow((u - 0.78) / 0.12, 2)));
      ridge.near.push(0.12 + 0.26 * Math.max(0, n.fbm(u * 5 + 9, 3.1, 4) + 0.2) + 0.1 * Math.exp(-Math.pow((u - 0.15) / 0.08, 2)));
    }
    /* 林：こんもりした木のかたまり */
    for (i = 0; i <= 400; i++) {
      var w = i / 400, b = n.fbm(w * 40, 7, 3), c = n.fbm(w * 7, 11, 2);
      ridge.tree.push(Math.max(0, 0.010 + 0.012 * c + 0.008 * Math.abs(b)) * (c > -0.25 ? 1 : 0.3));
    }
  }
  function drawRidge(ctx, arr, Z, color, x0f, x1f) {
    var W = V.W, n = arr.length - 1, hy = cam.horizonY();
    ctx.beginPath(); ctx.moveTo(-2, hy + 2);
    for (var i = 0; i <= n; i++) {
      var sx = U.lerp(x0f, x1f, i / n) * W, e = Math.atan((arr[i] - Z * Z / 12740 * 0) / Z);
      ctx.lineTo(sx, cam.elevY(e));
    }
    ctx.lineTo(W + 2, hy + 2); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
  }

  /* ---------- 野原（作りおきの絵） ---------- */
  var meadow = null, mScale = 1, mF0 = 1, mW = 0, mH = 0;
  SC.buildMeadow = function () {
    var W = V.W, H = V.H;
    mScale = Math.min(V.dpr, 1.5); mF0 = cam.f0;
    mW = Math.round(W * 1.3); mH = Math.round(H * 0.52);
    var c = document.createElement('canvas');
    c.width = Math.round(mW * mScale); c.height = Math.round(mH * mScale);
    var x = c.getContext('2d'); x.scale(mScale, mScale);
    var r = U.rng(99), n = U.makeNoise(31);
    /* 奥（地平線）は黄緑でかすみ、手前は濃い緑 */
    var gr = x.createLinearGradient(0, 0, 0, mH);
    gr.addColorStop(0, '#a9bd84'); gr.addColorStop(0.03, '#8fae62'); gr.addColorStop(0.12, '#6f9a42');
    gr.addColorStop(0.4, '#548a30'); gr.addColorStop(1, '#3f7424');
    x.fillStyle = gr; x.fillRect(0, 0, mW, mH);
    /* 地面の点 d（km）→ 絵の中の高さ */
    var eye = cam.eyeH, yOf = function (d) { return mF0 * eye / d; };
    /* 草のむら（遠くは横長で細かく、手前は大きく） */
    var i, d, yy, sc;
    for (i = 0; i < 2600; i++) {
      d = Math.exp(r.range(Math.log(0.004), Math.log(2.5)));
      yy = yOf(d); if (yy > mH + 20) continue;
      sc = mF0 / (d * 1000);
      var px = r() * mW, wv = n.fbm(px / 300, yy / 40, 3);
      var light = wv > 0.05;
      x.fillStyle = light ? 'rgba(170,200,95,' + (0.10 + 0.12 * r()).toFixed(3) + ')' : 'rgba(30,70,20,' + (0.08 + 0.1 * r()).toFixed(3) + ')';
      x.beginPath(); x.ellipse(px, yy, sc * r.range(1.5, 5), sc * r.range(0.25, 0.6), 0, 0, 6.283); x.fill();
    }
    /* 野の花（白・黄・うす紫） */
    var fc = ['rgba(255,255,250,0.9)', 'rgba(255,236,120,0.9)', 'rgba(220,200,255,0.85)'];
    for (i = 0; i < 700; i++) {
      d = Math.exp(r.range(Math.log(0.006), Math.log(0.35)));
      yy = yOf(d); if (yy > mH) continue;
      sc = mF0 / (d * 1000);
      var fx = r() * mW, clump = n.fbm(fx / 120, yy / 30 + 5, 2);
      if (clump < 0.08) continue;
      x.fillStyle = fc[Math.floor(r() * 3)];
      var fr = Math.max(0.5, sc * 0.018);
      x.beginPath(); x.arc(fx, yy, fr, 0, 6.283); x.fill();
    }
    /* 手前の草の葉（細い線） */
    x.lineCap = 'round';
    for (i = 0; i < 2600; i++) {
      d = Math.exp(r.range(Math.log(0.003), Math.log(0.06)));
      yy = yOf(d); if (yy > mH + 30) continue;
      sc = mF0 / (d * 1000);
      var gx = r() * mW, hh = sc * r.range(0.12, 0.35), lean = r.range(-0.4, 0.4) * hh;
      var shade = r();
      x.strokeStyle = shade < 0.5 ? 'rgba(40,90,25,0.55)' : shade < 0.85 ? 'rgba(95,150,55,0.5)' : 'rgba(175,205,105,0.45)';
      x.lineWidth = Math.max(0.6, sc * 0.006);
      x.beginPath(); x.moveTo(gx, yy); x.quadraticCurveTo(gx + lean * 0.3, yy - hh * 0.6, gx + lean, yy - hh); x.stroke();
    }
    meadow = c;
  };

  /* ---------- 地面ぜんぶ（山・林・野原・時間帯の色・風の波） ---------- */
  SC.drawGround = function (ctx, pal, t) {
    if (!ridge) buildRidges();
    if (!meadow) SC.buildMeadow();
    var W = V.W, H = V.H, hy = cam.horizonY();
    drawRidge(ctx, ridge.far, 26, U.css(pal.far), -0.05, 1.05);
    drawRidge(ctx, ridge.near, 11, U.css(pal.near), -0.05, 1.05);
    drawRidge(ctx, ridge.tree, 1.6, U.css(pal.tree), -0.02, 1.02);
    /* 野原の絵：カメラの向きに合わせて伸び縮み */
    var k = cam.f / mF0, vy = k / (cam.cp * cam.cp);
    var dw = mW * k, dh = mH * vy;
    ctx.drawImage(meadow, W * 0.5 - dw * 0.5, hy - 0.5, dw, dh);
    if (hy + dh < H) { ctx.fillStyle = '#3f7424'; ctx.fillRect(0, hy + dh - 1, W, H - hy - dh + 2); }
    /* 風が草の上をわたる（明るい帯がゆっくり動く） */
    var gx = ((t * 0.06) % 1.6 - 0.3) * W, gy = hy + (H - hy) * 0.45;
    var wg = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.35);
    var wa = 0.07 * (1 - pal.tintA);
    wg.addColorStop(0, 'rgba(220,240,160,' + wa.toFixed(3) + ')'); wg.addColorStop(1, 'rgba(220,240,160,0)');
    ctx.save(); ctx.translate(0, gy); ctx.scale(1, 0.25); ctx.translate(0, -gy);
    ctx.fillStyle = wg; ctx.fillRect(0, gy - W * 0.35, W, W * 0.7); ctx.restore();
    /* 夕方・夜の色 */
    if (pal.tintA > 0.003) { ctx.fillStyle = U.css(pal.tintC, pal.tintA); ctx.fillRect(0, hy - 0.5, W, H - hy + 1); }
    /* 地平線のかすみ（遠くの野原） */
    var hg = ctx.createLinearGradient(0, hy, 0, hy + (H - hy) * 0.12);
    hg.addColorStop(0, U.css(pal.hor, 0.38)); hg.addColorStop(1, U.css(pal.hor, 0));
    ctx.fillStyle = hg; ctx.fillRect(0, hy - 0.5, W, (H - hy) * 0.12 + 1);
  };

  /* ---------- 手前の草とねこじゃらし（風にゆれる） ---------- */
  var fg = null, headSpr = null, headVer = '';
  function buildFG() {
    var r = U.rng(555); fg = { blades: [], tails: [] };
    for (var i = 0; i < 70; i++) {
      var u = r();
      fg.blades.push({ u: u, h: r.range(0.06, 0.2), w: r.range(0.004, 0.008), lean: r.range(-0.5, 0.5), ph: r() * 6.28, dark: r() });
    }
    var xs = [0.04, 0.09, 0.13, 0.21, 0.77, 0.83, 0.88, 0.93, 0.97, 0.6];
    for (i = 0; i < xs.length; i++) {
      fg.tails.push({ u: xs[i] + r.range(-0.015, 0.015), h: r.range(0.2, 0.33), lean: r.range(-0.12, 0.12) + (xs[i] < 0.5 ? 0.05 : -0.05), ph: r() * 6.28, droop: r.range(0.3, 0.7), sz: r.range(0.85, 1.15) });
    }
  }
  /* ねこじゃらしの穂（毛がふわふわ） */
  function buildHead(pal) {
    var w = 48, h = 200, c = headSpr || document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d'), r = U.rng(3);
    x.clearRect(0, 0, w, h);
    var col = U.css(pal.head), hi = U.css(U.mix3(pal.head, [1, 1, 0.9], 0.35), 0.7);
    x.lineCap = 'round';
    for (var i = 0; i < 260; i++) {
      var t = r(), cy = 12 + t * (h - 24), wd = Math.sin(Math.PI * Math.pow(t, 0.8)) * 9 + 2;
      var ang = r.range(-1.2, 1.2) - Math.PI / 2 * 0, len = wd + r.range(2, 9);
      var sx = w / 2 + r.range(-wd, wd) * 0.5;
      x.strokeStyle = r() < 0.25 ? hi : col; x.lineWidth = 0.9;
      x.beginPath(); x.moveTo(sx, cy); x.lineTo(sx + Math.sin(ang) * len, cy - Math.cos(ang) * len * 0.6 - 2); x.stroke();
    }
    x.fillStyle = col;
    for (i = 0; i < 40; i++) { var tt = r(), yy = 12 + tt * (h - 24), ww = Math.sin(Math.PI * Math.pow(tt, 0.8)) * 7 + 1.5; x.beginPath(); x.ellipse(w / 2, yy, ww * 0.6, 4, 0, 0, 6.283); x.fill(); }
    headSpr = c;
  }
  SC.drawForeground = function (ctx, pal, t, hy0) {
    if (!fg) buildFG();
    var key = pal.head.map(function (v) { return Math.round(v * 40); }).join(',');
    if (key !== headVer) { buildHead(pal); headVer = key; }
    var W = V.W, H = V.H, hy = cam.horizonY(), base = H + (hy - hy0) * 0.42, s = Math.min(W, H * 1.3);
    var wind = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9 + 1) * 0.25;
    var i, b;
    /* 草 */
    for (i = 0; i < fg.blades.length; i++) {
      b = fg.blades[i];
      var bx = b.u * W, bh = b.h * s, sway = (wind + Math.sin(t * 2.1 + b.ph) * 0.3) * 0.08 * bh;
      var tipx = bx + b.lean * bh * 0.4 + sway, tipy = base - bh, bw = b.w * s;
      ctx.fillStyle = U.css(U.mix3(pal.grass, pal.grassHi, b.dark * 0.45));
      ctx.beginPath(); ctx.moveTo(bx - bw, base + 4);
      ctx.quadraticCurveTo(bx - bw * 0.3, base - bh * 0.55, tipx, tipy);
      ctx.quadraticCurveTo(bx + bw * 0.5, base - bh * 0.5, bx + bw, base + 4); ctx.closePath(); ctx.fill();
    }
    /* ねこじゃらし */
    ctx.lineCap = 'round';
    for (i = 0; i < fg.tails.length; i++) {
      b = fg.tails[i];
      var x0 = b.u * W, L = b.h * s, sw = (wind + Math.sin(t * 1.6 + b.ph) * 0.35) * 0.06;
      var ang = b.lean + sw, tx = x0 + Math.sin(ang) * L, ty = base - Math.cos(ang) * L;
      var cx = x0 + Math.sin(ang * 0.4) * L * 0.5, cyy = base - L * 0.55;
      ctx.strokeStyle = U.css(U.mix3(pal.grass, pal.grassHi, 0.3)); ctx.lineWidth = Math.max(1.2, s * 0.0028);
      ctx.beginPath(); ctx.moveTo(x0, base + 4); ctx.quadraticCurveTo(cx, cyy, tx, ty); ctx.stroke();
      /* 穂は先がたれる */
      var dir = Math.atan2(ty - cyy, tx - cx) + Math.PI / 2 + b.droop * (ang > 0 ? 1 : -1) * 0.6 + sw;
      var hl = L * 0.3 * b.sz, hw = hl * 48 / 200;
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(dir);
      ctx.drawImage(headSpr, -hw / 2, -hl * 0.95, hw, hl);
      ctx.restore();
    }
  };

  SC.resize = function () { meadow = null; };
})(window);
