/* 風車 — 丘の重なり（奥の山 → 尾根 → 丘 → 手前の丘 → 足もとの草原）
   それぞれの層は「尾根の線（奥行き z）から手前へ下る斜面」。起動時と画面サイズが変わったときに
   地面の模様を画素ごとに作っておき、毎フレームは切りぬいて貼るだけ（夕方の色は multiply でかける）。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam, V = WF.view;
  var LD = WF.land = { layers: [], lights: [] };
  var N = null, N2 = null;

  /* 層の定義：z 尾根の奥行き、zN 斜面のふもとの奥行き、hv ふもとの高さ(m)、haze かすみ、tx 風車の位置(世界の x, m) */
  var DEFS = [
    { name: 'mtn', z: 14000, zN: 6000, hv: 260, haze: 0.66, tx: [] },
    { name: 'ridgeA', z: 5200, zN: 2600, hv: 90, haze: 0.42, tx: [-2050, -1420, -790, -160, 470, 1100, 1730, 2330] },
    { name: 'ridgeB', z: 2500, zN: 1200, hv: 45, haze: 0.25, tx: [-800, -250, 330, 880] },
    { name: 'hill', z: 1150, zN: 520, hv: 22, haze: 0.12, tx: [-470, 40, 500] },
    { name: 'near', z: 460, zN: 170, hv: 14, haze: 0.045, tx: [-100, 108] },
    { name: 'meadow', z: 160, zN: 22, hv: 22, haze: 0.0, tx: [] }
  ];

  function bumps(x, tx, A, w) {
    var s = 0;
    for (var i = 0; i < tx.length; i++) { var d = (x - tx[i]) / w; s += A * Math.exp(-d * d); }
    return s;
  }
  /* 尾根の高さ(m) */
  function prof(i, x) {
    var d = DEFS[i], s = Math.sin;
    switch (d.name) {
      case 'mtn': return 560 + 240 * s(x / 2700 + 1.1) + 150 * s(x / 1150 + 2.4) + 70 * s(x / 450 + 0.7) + 90 * N.fbm(x / 800, 0.5, 4);
      case 'ridgeA': return 222 + 46 * s(x / 1500 + 0.2) + 24 * s(x / 610 + 1.9) + 16 * N.fbm(x / 330, 2.5, 3) + bumps(x, d.tx, 16, 210)
        + 4 * forestAt(i, x) * N2(x / 24, 1.5);
      case 'ridgeB': return 146 + 30 * s(x / 820 + 2.2) + 14 * s(x / 330 + 0.4) + 9 * N.fbm(x / 160, 4.5, 3) + bumps(x, d.tx, 12, 130)
        + 5 * forestAt(i, x) * (0.5 + 0.5 * N2(x / 12, 3.5));
      case 'hill': return 88 + 20 * s(x / 520 + 2.9) + 8 * s(x / 210 + 1) + 5 * N.fbm(x / 90, 6.5, 3) + bumps(x, d.tx, 9, 90)
        - 30 * U.sstep(560, 760, x) + 9 * forestAt(i, x) * (0.6 + 0.4 * N2(x / 6, 7.5));
      case 'near':
        return 40 + 26 * Math.exp(-Math.pow((x + 100) / 115, 2)) + 17 * Math.exp(-Math.pow((x - 108) / 70, 2))
          - 26 * U.sstep(150, 260, x) - 8 * U.sstep(-230, -330, x) + 2.2 * N.fbm(x / 40, 9.5, 3);
      default: return 21.5 + 2.4 * s(x / 55 + 0.5) + 1.2 * s(x / 19 + 2) + 0.7 * N.fbm(x / 8, 12.5, 2);
    }
  }
  /* 尾根の上が森かどうか（風車のまわりは切りひらかれている） */
  function forestAt(i, x) {
    var d = DEFS[i];
    var f = U.sstep(0.0, 0.25, N.fbm(x / 500 + i * 30, 0.7, 3) + 0.05);
    for (var k = 0; k < d.tx.length; k++) f *= U.sstep(60 * (d.z / 1150) * 0.6, 140 * (d.z / 1150) * 0.5 + 40, Math.abs(x - d.tx[k]));
    return f;
  }
  LD.prof = prof;
  LD.DEFS = DEFS;

  LD.init = function (seed) {
    N = U.makeNoise(seed || 38);
    N2 = U.makeNoise((seed || 38) + 11);
  };

  /* 斜面の点（尾根から v=0、ふもと v=1）の画面の位置 */
  LD.ground = function (i, x, v, out) {
    var d = DEFS[i], z = U.lerp(d.z, d.zN, v), h = U.lerp(prof(i, x), d.hv, Math.pow(v, 0.85));
    out = out || {};
    out.x = cam.sx(x, z); out.y = cam.sy(h, z); out.z = z; out.s = cam.f / z;
    return out;
  };

  /* ---------- 地面の模様をつくる ---------- */
  var GRASS_A = [0.39, 0.55, 0.20], GRASS_B = [0.57, 0.62, 0.31], GRASS_C = [0.27, 0.45, 0.17];
  var FOREST = [0.13, 0.25, 0.12], FOREST_L = [0.25, 0.39, 0.17];

  LD.build = function () {
    var W = cam.W, Hh = cam.H, f = cam.f, hy = cam.hy, e = cam.e;
    var bs = U.clamp(V.dpr * 0.72, 1, 1.4);       /* 模様の解像度（CSS px あたり） */
    var cols = Math.ceil(W * bs) + 1, i, j, c;
    LD.bs = bs; LD.lights.length = 0;
    var crest = [];
    for (i = 0; i < DEFS.length; i++) {
      var cr = new Float32Array(cols), sl = new Float32Array(cols);
      for (c = 0; c < cols; c++) {
        var sx = c / bs, x = cam.wx(sx, DEFS[i].z);
        var h = prof(i, x);
        cr[c] = cam.sy(h, DEFS[i].z);
        sl[c] = (prof(i, x + 6) - prof(i, x - 6)) / 12;
      }
      crest.push({ y: cr, sl: sl });
    }
    LD.layers.length = 0;
    for (i = 0; i < DEFS.length; i++) {
      var d = DEFS[i], cy = crest[i].y, slope = crest[i].sl;
      /* 手前の層にかくれるところまでで十分 */
      var cover = new Float32Array(cols), top = 1e9, bot = 0;
      for (c = 0; c < cols; c++) {
        var cv = Hh + 2;
        for (j = i + 1; j < DEFS.length; j++) cv = Math.min(cv, crest[j].y[c] + 6);
        cover[c] = cv;
        if (cy[c] < top) top = cy[c];
        if (cv > bot) bot = cv;
      }
      top = Math.max(-10, Math.floor(top - 4)); bot = Math.min(Hh + 2, Math.ceil(bot));
      var tw = cols, th = Math.max(2, Math.ceil((bot - top) * bs));
      var tex = U.canvas(tw, th), tctx = tex.getContext('2d');
      var img = tctx.createImageData(tw, th), D = img.data;
      var bottomY = cam.sy(d.hv, d.zN);
      for (c = 0; c < cols; c++) {
        var sx2 = c / bs;
        var y0 = Math.max(top, cy[c] - 3), y1 = Math.min(bot, cover[c]);
        var hc = (hy - cy[c]) * d.z / f + e;   /* 尾根の高さ */
        for (var py = y0; py < y1; py += 1 / bs) {
          /* この画素の斜面の上での位置 v（透視で解く） */
          var A = (hy - py) / f;
          var v = (A * d.z - (hc - e)) / ((d.hv - hc) - A * (d.zN - d.z));
          v = U.clamp(isFinite(v) ? v : 1, 0, 1);
          var col = groundColor(i, d, sx2, py, v, slope[c], cy[c], bottomY);
          var o = (Math.round((py - top) * bs) * tw + c) * 4;
          if (o < 0 || o >= D.length) continue;
          D[o] = col[0] * 255; D[o + 1] = col[1] * 255; D[o + 2] = col[2] * 255; D[o + 3] = 255;
        }
      }
      tctx.putImageData(img, 0, 0);
      /* 道・風車の足もと・家 */
      tctx.setTransform(bs, 0, 0, bs, 0, -top * bs);
      decorate(tctx, i, d, cover);
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      /* 切りぬき用の形 */
      var path = new Path2D();
      path.moveTo(-2, Hh + 2);
      for (c = 0; c < cols; c += 2) path.lineTo(c / bs, cy[c]);
      path.lineTo(W + 2, cy[cols - 1]); path.lineTo(W + 2, Hh + 2); path.closePath();
      LD.layers.push({ d: d, i: i, tex: tex, top: top, bot: bot, path: path, crest: cy, cover: cover });
    }
    LD.grassInit();
  };

  function groundColor(i, d, sx, py, v, slope, crestY, bottomY) {
    var z = U.lerp(d.z, d.zN, v), wx = (sx - cam.W * 0.5) * z / cam.f, wz = z;
    var col, n1, n2, fm, sh;
    if (d.name === 'mtn') {
      n1 = N.fbm(wx / 900, wz / 900, 3);
      col = U.mix3([0.20, 0.31, 0.22], [0.30, 0.38, 0.26], 0.5 + 0.5 * n1);
      sh = 1 + 0.35 * U.clamp(slope * 1.6, -1, 1) - 0.25 * U.sat((py - crestY) / 50);
      return U.scale3(col, sh);
    }
    var sc = d.name === 'meadow' ? 14 : d.name === 'near' ? 45 : d.name === 'hill' ? 110 : 220;
    n1 = N.fbm(wx / sc, wz / sc, 3);
    n2 = N2(wx / (sc * 0.12), wz / (sc * 0.12));
    col = U.mix3(GRASS_A, GRASS_B, U.sstep(-0.15, 0.45, n1));
    col = U.mix3(col, GRASS_C, U.sstep(0.0, 0.5, -n1 - 0.1) * 0.8);
    /* 森（遠くの尾根と丘の上のほう、谷すじ）。風車の近くは草地 */
    if (d.name !== 'meadow' && d.name !== 'near') {
      fm = U.sstep(0.02, 0.16, N.fbm(wx / (sc * 2.2) + i * 30, wz / (sc * 2.2), 3) + 0.25 * v - 0.08);
      fm = Math.max(fm, v < 0.06 ? forestAt(i, wx) : 0);
      for (var k = 0; k < d.tx.length; k++) fm *= U.sstep(d.z * 0.05, d.z * 0.12, Math.hypot(wx - d.tx[k], (z - d.z) * 2));
      if (fm > 0.01) {
        var cn = N2(wx / (d.z * 0.006 + 2), wz / (d.z * 0.006 + 2));
        var fc = U.mix3(FOREST, FOREST_L, U.sat(0.5 + 0.7 * cn));
        col = U.mix3(col, fc, fm);
      }
    }
    if (d.name === 'meadow') {
      /* 草の筋（たて方向）と小さな花 */
      var st = N2(sx / 2.2, py / 14);
      col = U.scale3(col, 0.92 + 0.14 * st);
      col = U.mix3(col, [0.22, 0.36, 0.14], U.sat((py - crestY) / (cam.H - crestY)) * 0.45);
    }
    sh = 1 + 0.22 * U.clamp(slope * 2.2, -1, 1) + 0.07 * (1 - U.sstep(0, 0.1, v)) - 0.16 * v + 0.07 * n2;
    return U.scale3(col, sh);
  }

  /* ---------- 道・風車の足場・家（模様の上に描きこむ） ---------- */
  var tmpP = {};
  function decorate(c, i, d, cover) {
    var k, p, r = U.rng(100 + i);
    /* 風車の足場（砂利のひろば） */
    for (k = 0; k < d.tx.length; k++) {
      p = LD.ground(i, d.tx[k], 0.015, tmpP);
      var rw = 15 * p.s, rh = Math.max(1, 5 * p.s * 0.35);
      c.fillStyle = 'rgba(176,166,140,0.85)';
      c.beginPath(); c.ellipse(p.x, p.y + rh * 0.6, rw, rh, 0, 0, U.TAU); c.fill();
    }
    if (d.name === 'near') {
      /* 管理用の道：ふもとから丘をのぼって2つの足場へ */
      road(c, i, [[330, 1.0], [210, 0.78], [90, 0.62], [150, 0.4], [108, 0.06]], 5);
      road(c, i, [[90, 0.62], [-10, 0.45], [-60, 0.3], [-100, 0.04]], 4.5);
    }
    if (d.name === 'hill') {
      road(c, i, [[-700, 0.9], [-560, 0.6], [-470, 0.05]], 5);
      road(c, i, [[260, 0.85], [120, 0.5], [40, 0.05]], 5);
      /* 集落：手前の丘にかくれないところに家を置く */
      houses(c, i, d, cover, r, [[300, 760], [-760, -520]], 9, [0.55, 0.95]);
    }
    if (d.name === 'ridgeB') houses(c, i, d, cover, r, [[-1200, 1200]], 7, [0.5, 0.95]);
  }

  function road(c, i, pts, wm) {
    var q = [], k, a, b;
    /* なめらかに（Catmull-Rom 風に細かく） */
    for (k = 0; k < pts.length - 1; k++) {
      a = pts[k]; b = pts[k + 1];
      var p0 = pts[Math.max(0, k - 1)], p3 = pts[Math.min(pts.length - 1, k + 2)];
      for (var s = 0; s < 12; s++) {
        var t = s / 12, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * a[0]) + (-p0[0] + b[0]) * t + (2 * p0[0] - 5 * a[0] + 4 * b[0] - p3[0]) * t2 + (-p0[0] + 3 * a[0] - 3 * b[0] + p3[0]) * t3);
        var v = 0.5 * ((2 * a[1]) + (-p0[1] + b[1]) * t + (2 * p0[1] - 5 * a[1] + 4 * b[1] - p3[1]) * t2 + (-p0[1] + 3 * a[1] - 3 * b[1] + p3[1]) * t3);
        q.push(LD.ground(i, x, v, {}));
      }
    }
    q.push(LD.ground(i, pts[pts.length - 1][0], pts[pts.length - 1][1], {}));
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? 'rgb(184,174,150)' : 'rgba(120,112,88,0.55)';
      for (k = 0; k < q.length - 1; k++) {
        a = q[k]; b = q[k + 1];
        c.lineWidth = Math.max(0.8, wm * (a.s + b.s) * 0.5 * 0.55 * (pass ? 1 : 1.35));
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }
  }

  /* 家（白いかべ・青や赤茶の屋根）。窓の明かりの場所をおぼえておく */
  function houses(c, i, d, cover, r, ranges, n, vr) {
    var roofs = ['#4a5a78', '#6a3a30', '#3a4250', '#7a4a2a', '#405a6a'];
    var walls = ['#e8e4d8', '#d8d0bc', '#efe9dc', '#c8bca4'];
    var tries = 0, made = 0;
    while (made < n && tries < 200) {
      tries++;
      var R = ranges[Math.floor(r() * ranges.length)];
      var x = r.range(R[0], R[1]), v = r.range(vr[0], vr[1]);
      var p = LD.ground(i, x, v, {});
      if (p.x < 4 || p.x > cam.W - 4) continue;
      var col = Math.round(p.x * LD.bs);
      var s = p.s, w = r.range(8, 13) * s, h = r.range(5, 6.5) * s, rh = h * 0.6;
      if (p.y > cover[col] - 8 - h * 0.2 || p.y - h - rh < 0) continue;
      var bad = false;
      for (var k = 0; k < LD.lights.length; k++) { var L = LD.lights[k]; if (L.layer === i && Math.abs(L.x - p.x) < w * 1.2 && Math.abs(L.y - p.y) < h * 2) bad = true; }
      if (bad) continue;
      var x0 = p.x - w * 0.5, y0 = p.y - h;
      c.fillStyle = walls[Math.floor(r() * walls.length)];
      c.fillRect(x0, y0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x0 + w * 0.62, y0, w * 0.38, h);   /* 日かげの面 */
      c.fillStyle = roofs[Math.floor(r() * roofs.length)];
      c.beginPath(); c.moveTo(x0 - w * 0.08, y0); c.lineTo(x0 + w * 0.3, y0 - rh); c.lineTo(x0 + w * 1.08, y0 - rh * 0.92); c.lineTo(x0 + w * 1.08, y0); c.closePath(); c.fill();
      /* 庭の木 */
      if (r() < 0.6) {
        c.fillStyle = 'rgb(46,74,34)';
        c.beginPath(); c.ellipse(x0 + (r() < 0.5 ? -w * 0.25 : w * 1.25), p.y - h * 0.55, w * 0.22, h * 0.6, 0, 0, U.TAU); c.fill();
      }
      /* 窓（夜に灯る） */
      var nw = w > 9 ? 2 : 1;
      for (var q = 0; q < nw; q++) {
        LD.lights.push({ layer: i, kind: 'win', x: x0 + w * (0.25 + 0.4 * q), y: y0 + h * 0.5, s: s, on: 0.95 + r() * 0.5 + made * 0.04, ph: r() * 10 });
      }
      made++;
    }
    /* 道ぞいの街灯 */
    if (d.name === 'hill') {
      for (var m = 0; m < 6; m++) {
        var pp = LD.ground(i, -700 + m * 85, 0.92 - m * 0.05, {});
        var cc = Math.round(U.clamp(pp.x, 0, cam.W) * LD.bs);
        if (pp.x > 0 && pp.x < cam.W && pp.y < cover[cc] - 4) LD.lights.push({ layer: i, kind: 'lamp', x: pp.x, y: pp.y - 7 * pp.s, s: pp.s, on: 1.15 + m * 0.05, ph: 0 });
      }
    }
  }

  /* ---------- 毎フレーム ---------- */
  var shImg = null;
  function shadowSprite() {
    var s = U.canvas(128, 64), c = s.getContext('2d');
    var gr = c.createRadialGradient(64, 32, 0, 64, 32, 32);
    gr.addColorStop(0, 'rgba(18,30,48,1)'); gr.addColorStop(0.55, 'rgba(18,30,48,0.85)'); gr.addColorStop(1, 'rgba(18,30,48,0)');
    c.setTransform(2, 0, 0, 1, 0, 0); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    return s;
  }

  LD.drawLayer = function (ctx, k, p, sheens) {
    var L = LD.layers[k], d = L.d;
    ctx.save();
    ctx.clip(L.path);
    ctx.drawImage(L.tex, 0, L.top, cam.W + 1 / LD.bs, L.tex.height / LD.bs);
    var land = p.land;
    if (land[0] < 0.995 || land[1] < 0.995 || land[2] < 0.995) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = U.css(land); ctx.fillRect(0, L.top, cam.W, L.bot - L.top);
      ctx.globalCompositeOperation = 'source-over';
    }
    /* 雲の影 */
    if (d.name !== 'meadow') drawShadows(ctx, k, p);
    /* 草が風になびいて光る帯 */
    if (sheens && (d.name === 'near' || d.name === 'meadow' || d.name === 'hill')) sheens(ctx, k, p);
    /* 遠いほどかすむ */
    var hz = d.haze * p.hazeK;
    if (hz > 0.003) { ctx.fillStyle = U.css(p.haze, hz); ctx.fillRect(0, L.top, cam.W, L.bot - L.top); }
    ctx.restore();
  };

  function drawShadows(ctx, k, p) {
    if (!shImg) shImg = shadowSprite();
    var d = DEFS[k], q = tmpS;
    WF.clouds.eachShadow(p, function (xg, zg, wm, a) {
      if (zg > d.z + wm * 0.3 || zg < d.zN - wm * 0.3) return;
      var v = U.clamp((d.z - zg) / (d.z - d.zN), 0, 1);
      LD.ground(k, xg, v, q);
      var w = wm * q.s * 1.1, h = Math.max(w * 0.22, Math.min(w * 0.5, (LD.layers[k].bot - LD.layers[k].top) * 0.5));
      if (q.x + w < 0 || q.x - w > cam.W) return;
      ctx.globalAlpha = a;
      ctx.drawImage(shImg, q.x - w, q.y - h, w * 2, h * 2);
    });
    ctx.globalAlpha = 1;
  }
  var tmpS = {};

  /* 雲の影がその場所にかかっているか（風車を暗くする） */
  LD.shadowAt = function (k, x, p) {
    var d = DEFS[k], s = 0;
    WF.clouds.eachShadow(p, function (xg, zg, wm, a) {
      var dx = (x - xg) / (wm * 0.55), dz = (d.z - zg) / (wm * 0.35);
      var q = 1 - (dx * dx + dz * dz);
      if (q > 0) s = Math.max(s, a * U.sat(q * 2.2));
    });
    return s;
  };

  /* 家の窓と街灯（夕方から灯る） */
  LD.drawLights = function (ctx, k, p, t) {
    var S = p.S, i, L;
    if (S < 0.9) return;
    for (i = 0; i < LD.lights.length; i++) {
      L = LD.lights[i];
      if (L.layer !== k) continue;
      var a = U.sstep(L.on, L.on + 0.12, S);
      if (a < 0.01) continue;
      var r = Math.max(0.9, L.s * (L.kind === 'lamp' ? 0.9 : 1.1));
      var gr = Math.max(3, r * (L.kind === 'lamp' ? 7 : 5));
      var col = L.kind === 'lamp' ? '255,214,150' : '255,196,120';
      var rg = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, gr);
      rg.addColorStop(0, 'rgba(' + col + ',' + (0.5 * a).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = rg; ctx.fillRect(L.x - gr, L.y - gr, gr * 2, gr * 2);
      ctx.fillStyle = 'rgba(255,232,180,' + a.toFixed(3) + ')';
      ctx.fillRect(L.x - r * 0.6, L.y - r * 0.6, r * 1.2, r * 1.2);
    }
  };

  /* ---------- 足もとの草（風でなびく） ---------- */
  var tufts = [];
  LD.grassInit = function () {
    tufts.length = 0;
    var r = U.rng(77), k = DEFS.length - 1, L = LD.layers[k];
    var n = Math.round(U.clamp(cam.W * (cam.H - cam.hy) / 1400, 120, 320));
    for (var i = 0; i < n; i++) {
      var sx = r() * (cam.W + 40) - 20;
      var v = Math.pow(r(), 0.75);
      var x = cam.wx(sx, U.lerp(DEFS[k].z, DEFS[k].zN, v));
      var p = LD.ground(k, x, v, {});
      if (p.y < L.crest[Math.round(U.clamp(p.x, 0, cam.W) * LD.bs)] + 2) continue;
      var bl = [];
      var nb = 3 + Math.floor(r() * 4);
      for (var j = 0; j < nb; j++) bl.push({ dx: (r() - 0.5) * 0.25, h: r.range(0.25, 0.6), lean: (r() - 0.5) * 0.5, c: Math.floor(r() * 3) });
      tufts.push({ x: p.x, y: p.y, s: p.s, wx: x, bl: bl, ph: r() * 10 });
    }
    tufts.sort(function (a, b) { return a.y - b.y; });
  };
  var GC = [[0.30, 0.47, 0.17], [0.42, 0.58, 0.22], [0.58, 0.66, 0.30]];
  LD.drawGrass = function (ctx, p, wind, t) {
    var lt = p.land, cols = [], i, j, k;
    for (k = 0; k < 3; k++) cols.push(U.css(U.mul3(GC[k], lt)));
    for (var sz = 0; sz < 2; sz++) {
      for (k = 0; k < 3; k++) {
        ctx.strokeStyle = cols[k]; ctx.lineWidth = sz ? 2.2 : 1.1; ctx.lineCap = 'round';
        ctx.beginPath();
        for (i = 0; i < tufts.length; i++) {
          var T = tufts[i];
          if ((T.s > 9) !== (sz === 1)) continue;
          var bend = wind.bend(T.wx, T.x, t + T.ph * 0.05);
          for (j = 0; j < T.bl.length; j++) {
            var b = T.bl[j];
            if (b.c !== k) continue;
            var L = b.h * T.s, a = b.lean + bend * (0.8 + 0.4 * b.h) + 0.05 * Math.sin(t * 2.3 + T.ph + j);
            var x0 = T.x + b.dx * T.s, y0 = T.y;
            var x1 = x0 + Math.sin(a) * L, y1 = y0 - Math.cos(a) * L * 0.95;
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(x0 + Math.sin(a * 0.4) * L * 0.5, y0 - L * 0.55, x1, y1);
          }
        }
        ctx.stroke();
      }
    }
  };
})(window);
