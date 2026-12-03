/* からくり時計台 — 空・雲・まわりの家なみ・石だたみの広場・木・街灯。時間帯（S）で色が変わる。
   S：0 = 昼（2時すぎ）、1 = 夕方の金色、1.6 = 夕焼け、2 = たそがれ（街灯がつく） */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, L = KT.L, V = KT.view;
  var SC = KT.scene = {};
  var PI = Math.PI, TAU = PI * 2;
  var hex = U.hex;

  /* ---------- 色のキーフレーム ---------- */
  var K = {
    top: [[0, hex('#3d72c4')], [1, hex('#4a6fae')], [1.6, hex('#3c4f8a')], [2, hex('#232f60')], [2.4, hex('#18204a')]],
    mid: [[0, hex('#7aa7df')], [1, hex('#9fb4d2')], [1.6, hex('#b08aa4')], [2, hex('#6c5780')], [2.4, hex('#43406a')]],
    hor: [[0, hex('#cfe0ee')], [1, hex('#f6d9a8')], [1.6, hex('#ffb070')], [2, hex('#f08a62')], [2.4, hex('#b06a68')]],
    /* 地面の色をかける */
    gnd: [[0, [1, 1, 1]], [0.7, [0.86, 0.80, 0.74]], [1.2, [0.62, 0.56, 0.56]], [1.7, [0.46, 0.42, 0.48]], [2.1, [0.30, 0.30, 0.40]], [2.4, [0.24, 0.25, 0.36]]],
    sunA: [[0, 0], [0.7, 0.15], [1.2, 0.55], [1.7, 0.9], [2.1, 0.55], [2.4, 0.3]]
  };
  SC.pal = function (S) {
    var P = SC.P || (SC.P = {});
    P.S = S;
    P.top = U.keyed(K.top, S, true); P.mid = U.keyed(K.mid, S, true); P.hor = U.keyed(K.hor, S, true);
    P.gnd = U.keyed(K.gnd, S, true);
    P.sunA = U.keyed(K.sunA, S);
    /* 絵の切りかえの重み：a1 昼→夕方、a2 夕方→たそがれ */
    P.a1 = U.sstep(0.15, 1.15, S); P.a2 = U.sstep(1.15, 2.05, S);
    return P;
  };

  /* ---------- 空 ---------- */
  SC.drawSky = function (ctx, P) {
    var W = L.W, H = L.H, hy = L.hy;
    var gr = ctx.createLinearGradient(0, 0, 0, hy + 40);
    gr.addColorStop(0, U.css(P.top));
    gr.addColorStop(0.55, U.css(P.mid));
    gr.addColorStop(1, U.css(P.hor));
    ctx.fillStyle = gr;
    ctx.fillRect(-2, -2, W + 4, H + 4);
    /* 昼：左上の高い太陽の明るさ */
    var dayA = 1 - P.a1;
    if (dayA > 0.01) {
      var rg = ctx.createRadialGradient(-W * 0.1, -H * 0.25, 0, -W * 0.1, -H * 0.25, W * 0.9);
      rg.addColorStop(0, 'rgba(255,255,245,' + (0.42 * dayA).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255,255,245,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }
    /* 夕方：左の低い太陽（家なみのかげに沈む） */
    if (P.sunA > 0.01) {
      var sx = W * 0.08, sy = hy - L.k * 3;
      var rg2 = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.75);
      rg2.addColorStop(0, 'rgba(255,214,150,' + (0.75 * P.sunA).toFixed(3) + ')');
      rg2.addColorStop(0.25, 'rgba(255,170,110,' + (0.35 * P.sunA).toFixed(3) + ')');
      rg2.addColorStop(1, 'rgba(255,150,100,0)');
      ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H);
    }
  };

  /* ---------- 雲（わた雲。焼いた絵を3色ぶん持つ） ---------- */
  var clouds = [];
  function bakeCloud(w, h, seed, shade, litc, glow) {
    var sc = Math.min(1, V.dpr0) * 0.7;
    var cw = Math.round(w * sc * 1.3), ch = Math.round(h * sc * 1.8);
    var cv = U.canvas(cw, ch), c = cv.getContext('2d');
    var r = U.rng(seed), puffs = [], i;
    var baseY = ch * 0.78;
    for (i = 0; i < 34; i++) {
      var u = r() * 2 - 1, x = cw * 0.5 + u * w * sc * 0.48;
      var top = Math.sqrt(Math.max(0, 1 - u * u * 0.9));
      var rad = (0.10 + 0.16 * top * (0.6 + 0.6 * r())) * w * sc * 0.55;
      var y = baseY - rad * 0.6 - r() * top * h * sc * 0.55;
      puffs.push([x, y, rad]);
    }
    function layer(col, dx, dy, k, a) {
      for (var j = 0; j < puffs.length; j++) {
        var p = puffs[j], rr = p[2] * k;
        var gr = c.createRadialGradient(p[0] + dx * p[2], p[1] + dy * p[2], 0, p[0] + dx * p[2], p[1] + dy * p[2], rr);
        gr.addColorStop(0, U.css(col, a)); gr.addColorStop(0.55, U.css(col, a * 0.85)); gr.addColorStop(1, U.css(col, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(p[0] + dx * p[2], p[1] + dy * p[2], rr, 0, TAU); c.fill();
      }
    }
    layer(shade, 0, 0.12, 1.0, 0.9);
    layer(litc, -0.22, -0.28, 0.78, 0.8);
    if (glow) layer(glow, -0.35, -0.35, 0.5, 0.5);
    /* 底を平らに */
    c.globalCompositeOperation = 'destination-out';
    var bg = c.createLinearGradient(0, baseY - h * sc * 0.06, 0, baseY + h * sc * 0.08);
    bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = bg; c.fillRect(0, baseY - h * sc * 0.06, cw, ch);
    cv.sc = sc;
    return cv;
  }

  /* ---------- 家なみ ---------- */
  var ZB = 44;                    /* 家なみの正面までの距離 */
  var houses = [], wins = [];
  var bld = {};                   /* 焼いた絵：day / flat / eve / dusk */
  var HCOL = ['#e6c88f', '#e9b9a2', '#f0e3c6', '#c9d7b8', '#d6c3a5', '#b9c8d6', '#e8d39a', '#dca98e', '#efe8dc'];
  var SHUT = ['#3f6b4e', '#5b7f9a', '#7a4a32', '#46655c', '#8c3b33'];
  function makeHouses() {
    houses = [];
    var r = U.rng(4242), x = -40;
    var vis = (L.W * 0.5) * ZB / L.f + 3;
    x = -Math.max(vis, 18);
    while (x < Math.max(vis, 18)) {
      var w = 6.4 + r() * 3.4;
      var hgt = 10.5 + r() * 4.5;
      houses.push({
        x0: x, x1: x + w, h: hgt, col: hex(HCOL[Math.floor(r() * HCOL.length)]),
        floors: Math.max(3, Math.min(4, Math.floor((hgt - 1) / 3.1))),
        roof: r() < 0.6 ? 'eaves' : 'gable', roofH: 2.6 + r() * 1.6,
        shut: r() < 0.55 ? hex(SHUT[Math.floor(r() * SHUT.length)]) : null,
        awn: r() < 0.6 ? Math.floor(r() * 4) : -1, nwin: Math.max(2, Math.round(w / 2.2)),
        seed: Math.floor(r() * 1e6)
      });
      x += w;
    }
  }

  /* 家なみの絵の範囲（基準の座標） */
  function bldRect() {
    var top = L.hy - (17.5 + 4.5 - L.eye) * L.f / ZB;
    var bot = L.hy + L.eye * L.f / ZB + 2;
    return { x: 0, y: Math.floor(top), w: L.W, h: Math.ceil(bot - top) };
  }

  function bakeBuildings(dpr) {
    var R = bldRect(), cv = U.canvas(R.w * dpr, R.h * dpr), c = cv.getContext('2d');
    var k = L.f / ZB;               /* 1m の画素（基準） */
    /* 家の座標（x 右、h 上、メートル）→ 画素 */
    c.setTransform(dpr * k, 0, 0, dpr * k, dpr * (L.cx - R.x), dpr * (L.hy + L.eye * k - R.y));
    wins = [];
    var grain = c.createPattern(KT.tex.grain(128), 'repeat');
    for (var i = 0; i < houses.length; i++) drawHouse(c, houses[i], k, dpr, R, grain);
    cv.R = R;
    return cv;
  }
  function rgb(c, m) { return U.css(m === undefined ? c : U.scl3(c, m)); }
  function drawHouse(c, Hs, k, dpr, R, grain) {
    var x0 = Hs.x0, x1 = Hs.x1, H = Hs.h, w = x1 - x0, col = Hs.col, r = U.rng(Hs.seed), i, j;
    /* 屋根 */
    var tile = hex('#a2533a'), tileD = hex('#6e3426');
    if (Hs.roof === 'eaves') {
      var rh = Hs.roofH;
      c.beginPath(); c.moveTo(x0 - 0.25, -H - 0.1); c.lineTo(x1 + 0.25, -H - 0.1); c.lineTo(x1 - 0.6, -H - rh); c.lineTo(x0 + 0.6, -H - rh); c.closePath();
      var rg = c.createLinearGradient(0, -H - rh, 0, -H);
      rg.addColorStop(0, rgb(tile, 0.8)); rg.addColorStop(1, rgb(tile, 1.05));
      c.fillStyle = rg; c.fill();
      c.save(); c.clip();
      for (var ty = H + 0.25; ty < H + rh; ty += 0.22) {
        c.fillStyle = 'rgba(60,25,15,0.35)'; c.fillRect(x0 - 1, -ty, w + 2, 0.04);
      }
      for (var tx = x0; tx < x1; tx += 0.3) { c.fillStyle = 'rgba(60,25,15,0.12)'; c.fillRect(tx + r() * 0.1, -H - rh, 0.025, rh); }
      c.restore();
      /* 屋根窓 */
      var nd = Math.max(1, Math.round(w / 3.2));
      for (i = 0; i < nd; i++) {
        var dx = x0 + w * (i + 0.5) / nd, dh = H + rh * 0.35;
        c.fillStyle = rgb(col, 0.95); c.fillRect(dx - 0.45, -dh - 1.0, 0.9, 1.0);
        c.fillStyle = rgb(hex('#2a3340')); c.fillRect(dx - 0.3, -dh - 0.85, 0.6, 0.75);
        c.fillStyle = 'rgba(190,210,230,0.35)'; c.fillRect(dx - 0.3, -dh - 0.85, 0.6, 0.25);
        wins.push([dx - 0.3, dh + 0.1, 0.6, 0.75, r()]);
        c.beginPath(); c.moveTo(dx - 0.6, -dh - 0.95); c.lineTo(dx, -dh - 1.45); c.lineTo(dx + 0.6, -dh - 0.95); c.closePath();
        c.fillStyle = rgb(tileD, 1.1); c.fill();
      }
      /* えんとつ */
      if (r() < 0.7) {
        var cx2 = x0 + w * (0.2 + r() * 0.6);
        c.fillStyle = rgb(hex('#8a5a48')); c.fillRect(cx2, -H - rh - 0.9, 0.55, 1.4);
        c.fillStyle = rgb(hex('#5a3a30')); c.fillRect(cx2 - 0.06, -H - rh - 1.0, 0.67, 0.14);
      }
    } else {
      /* 正面が三角の切妻 */
      var gh = Hs.roofH + 1.2;
      c.beginPath(); c.moveTo(x0 - 0.15, -H); c.lineTo((x0 + x1) / 2, -H - gh); c.lineTo(x1 + 0.15, -H); c.closePath();
      c.fillStyle = rgb(col, 0.98); c.fill();
      c.strokeStyle = rgb(hex('#f2ece0')); c.lineWidth = 0.18; c.stroke();
      c.fillStyle = rgb(hex('#2a3340'));
      c.beginPath(); c.arc((x0 + x1) / 2, -H - gh * 0.42, 0.42, 0, TAU); c.fill();
      wins.push([(x0 + x1) / 2 - 0.3, H + gh * 0.42 + 0.3, 0.6, 0.6, r()]);
      c.strokeStyle = rgb(hex('#f2ece0')); c.lineWidth = 0.1; c.stroke();
    }
    /* 壁 */
    c.fillStyle = rgb(col); c.fillRect(x0, -H, w, H);
    c.save();
    c.beginPath(); c.rect(x0, -H, w, H); c.clip();
    c.globalCompositeOperation = 'multiply';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = grain; c.globalAlpha = 0.8; c.fill(); c.restore();
    var vg = c.createLinearGradient(0, -H, 0, 0);
    vg.addColorStop(0, 'rgb(255,255,255)'); vg.addColorStop(0.8, 'rgb(240,238,236)'); vg.addColorStop(1, 'rgb(200,196,196)');
    c.fillStyle = vg; c.fillRect(x0, -H, w, H);
    c.restore();
    /* 軒のじゃばら */
    c.fillStyle = rgb(hex('#f4efe4')); c.fillRect(x0 - 0.12, -H, w + 0.24, 0.32);
    c.fillStyle = 'rgba(60,50,60,0.35)'; c.fillRect(x0, -H + 0.32, w, 0.16);
    /* 階のさかいの帯 */
    var fh = (H - 4.2) / (Hs.floors - 1);
    for (j = 1; j < Hs.floors; j++) {
      var bh = 4.0 + (j - 1) * fh;
      c.fillStyle = 'rgba(255,250,240,0.55)'; c.fillRect(x0, -bh - 0.18, w, 0.18);
      c.fillStyle = 'rgba(60,50,60,0.18)'; c.fillRect(x0, -bh, w, 0.08);
    }
    /* 窓 */
    var nw = Hs.nwin, ww = 0.95;
    for (j = 1; j < Hs.floors; j++) {
      var fb = 4.0 + (j - 1) * fh + 0.75, wh = Math.min(1.9, fh - 1.1);
      for (i = 0; i < nw; i++) {
        var wx = x0 + w * (i + 0.5) / nw - ww / 2;
        if (Hs.shut) {
          c.fillStyle = rgb(Hs.shut); c.fillRect(wx - 0.48, -fb - wh, 0.44, wh); c.fillRect(wx + ww + 0.04, -fb - wh, 0.44, wh);
          c.fillStyle = 'rgba(0,0,0,0.18)';
          for (var sl = 0; sl < wh; sl += 0.12) { c.fillRect(wx - 0.48, -fb - wh + sl, 0.44, 0.03); c.fillRect(wx + ww + 0.04, -fb - wh + sl, 0.44, 0.03); }
        }
        c.fillStyle = rgb(hex('#f3eee4')); c.fillRect(wx - 0.09, -fb - wh - 0.09, ww + 0.18, wh + 0.18);
        var gg = c.createLinearGradient(0, -fb - wh, 0, -fb);
        gg.addColorStop(0, 'rgb(120,140,165)'); gg.addColorStop(0.45, 'rgb(52,62,78)'); gg.addColorStop(1, 'rgb(34,38,46)');
        c.fillStyle = gg; c.fillRect(wx, -fb - wh, ww, wh);
        /* カーテンや部屋の奥 */
        if (r() < 0.5) { c.fillStyle = 'rgba(230,220,200,0.25)'; c.fillRect(wx + (r() < 0.5 ? 0 : ww * 0.6), -fb - wh, ww * 0.4, wh); }
        c.fillStyle = rgb(hex('#f3eee4')); c.fillRect(wx + ww / 2 - 0.03, -fb - wh, 0.06, wh); c.fillRect(wx, -fb - wh * 0.62, ww, 0.05);
        wins.push([wx, fb + wh, ww, wh, r()]);
        /* 窓台と上の飾り */
        c.fillStyle = rgb(hex('#f6f1e6')); c.fillRect(wx - 0.16, -fb + 0.02, ww + 0.32, 0.1);
        c.fillStyle = 'rgba(50,40,50,0.3)'; c.fillRect(wx - 0.12, -fb + 0.12, ww + 0.24, 0.12);
        if (j === 1 && Hs.floors > 3) {
          c.beginPath(); c.moveTo(wx - 0.2, -fb - wh - 0.15); c.lineTo(wx + ww / 2, -fb - wh - 0.55); c.lineTo(wx + ww + 0.2, -fb - wh - 0.15); c.closePath();
          c.fillStyle = rgb(hex('#f6f1e6')); c.fill();
        }
        /* 植木ばち */
        if (r() < 0.3) {
          c.fillStyle = rgb(hex('#7a4a32')); c.fillRect(wx - 0.05, -fb - 0.2, ww + 0.1, 0.2);
          for (var fl = 0; fl < 7; fl++) {
            c.fillStyle = fl % 2 ? 'rgb(200,50,60)' : 'rgb(60,110,50)';
            c.beginPath(); c.arc(wx + (fl + 0.5) / 7 * ww, -fb - 0.24 - r() * 0.08, 0.09, 0, TAU); c.fill();
          }
        }
      }
    }
    /* 1階：店の窓と日よけ、入口 */
    var awnCols = [['#b8322e', '#f1ead8'], ['#2f5f8a', '#f1ead8'], ['#3d6b3f', '#efe6cf'], ['#c47a2a', '#f3ecd8']];
    c.fillStyle = rgb(col, 0.9); c.fillRect(x0, -3.9, w, 3.9);
    var nsh = Math.max(1, Math.round(w / 3.4));
    for (i = 0; i < nsh; i++) {
      var sx0 = x0 + w * i / nsh + 0.35, sw = w / nsh - 0.7;
      c.fillStyle = rgb(hex('#3a2c24')); c.fillRect(sx0 - 0.08, -3.1, sw + 0.16, 3.1);
      var sg = c.createLinearGradient(0, -3.0, 0, 0);
      sg.addColorStop(0, 'rgb(70,80,92)'); sg.addColorStop(0.5, 'rgb(40,44,52)'); sg.addColorStop(1, 'rgb(28,30,34)');
      c.fillStyle = sg; c.fillRect(sx0, -3.0, sw, 2.5);
      wins.push([sx0, 3.0, sw, 2.5, r(), 1]);
      c.fillStyle = rgb(hex('#2a201a')); c.fillRect(sx0 + sw * 0.62, -2.9, sw * 0.3, 2.9);
      if (Hs.awn >= 0) {
        var ac = awnCols[(Hs.awn + i) % awnCols.length];
        c.beginPath(); c.moveTo(sx0 - 0.25, -3.55); c.lineTo(sx0 + sw + 0.25, -3.55); c.lineTo(sx0 + sw + 0.4, -2.75); c.lineTo(sx0 - 0.4, -2.75); c.closePath();
        c.save(); c.clip();
        for (var st = sx0 - 0.5; st < sx0 + sw + 0.5; st += 0.5) { c.fillStyle = hex2(ac[(Math.round((st - sx0) / 0.5) & 1)]); c.fillRect(st, -3.6, 0.25, 0.9); c.fillStyle = hex2(ac[1 - (Math.round((st - sx0) / 0.5) & 1)]); c.fillRect(st + 0.25, -3.6, 0.25, 0.9); }
        var ag = c.createLinearGradient(0, -3.55, 0, -2.75); ag.addColorStop(0, 'rgba(255,255,255,0.15)'); ag.addColorStop(1, 'rgba(0,0,0,0.25)');
        c.fillStyle = ag; c.fillRect(sx0 - 0.5, -3.6, sw + 1, 0.9);
        c.restore();
        /* ひだのふち */
        for (st = sx0 - 0.4; st < sx0 + sw + 0.4; st += 0.25) { c.fillStyle = hex2(ac[(Math.round((st - sx0) / 0.25) & 1)]); c.beginPath(); c.arc(st + 0.125, -2.75, 0.125, 0, PI); c.fill(); }
        c.fillStyle = 'rgba(30,20,20,0.3)'; c.fillRect(sx0 - 0.4, -2.62, sw + 0.8, 0.4);
      }
    }
    /* 壁のつなぎめ（となりとの境の影） */
    c.fillStyle = 'rgba(40,35,45,0.25)'; c.fillRect(x1 - 0.1, -H, 0.1, H);
    c.fillStyle = 'rgba(255,250,240,0.15)'; c.fillRect(x0, -H, 0.08, H);
    /* 歩道との境 */
    c.fillStyle = 'rgba(40,35,40,0.35)'; c.fillRect(x0, -0.12, w, 0.12);
  }
  function hex2(h) { return h; }

  /* 太陽の向き（光が進む向き：右・下・奥） */
  var SUNDIR = [0.45, -0.62, 0.64];
  /* 時計台の影（地面と家なみの壁に落ちる）の形：画面の点の凸包 */
  function towerShadowPoly() {
    var pts = [], P = [], o = {};
    var box = [[-3.9, 0], [3.9, 0], [-3.4, 19.4], [3.4, 19.4], [-3.9, 12], [3.9, 12]];
    for (var i = 0; i < box.length; i++) for (var zz = 0; zz < 2; zz++) P.push([box[i][0], box[i][1], 30 + zz * 7]);
    P.push([0, 25.2, 33.5]); P.push([-1.5, 21.5, 33.5]); P.push([1.5, 21.5, 33.5]);
    for (i = 0; i < P.length; i++) {
      var p = P[i], tg = p[1] / -SUNDIR[1], tw = (ZB - p[2]) / SUNDIR[2], t = Math.min(tg, tw);
      var X = p[0] + SUNDIR[0] * t, Y = p[1] + SUNDIR[1] * t, Z = p[2] + SUNDIR[2] * t;
      L.world(X, Y, Z, o); pts.push([o.x, o.y]);
      /* 根もと（影の始まり）も入れる */
      L.world(p[0], 0, p[2], o); pts.push([o.x, o.y]);
    }
    return hull(pts);
  }
  function hull(p) {
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  /* やわらかいふちの影（少しずつずらして重ねる） */
  function softPoly(c, poly, ox, oy, sc, col, a, soft) {
    c.save();
    c.globalCompositeOperation = 'multiply';
    var n = 6;
    for (var k = 0; k < n; k++) {
      var an = k / n * TAU, dx = Math.cos(an) * soft, dy = Math.sin(an) * soft;
      c.globalAlpha = a / n * 1.6;
      c.beginPath();
      for (var i = 0; i < poly.length; i++) c.lineTo((poly[i][0] - ox + dx) * sc, (poly[i][1] - oy + dy) * sc);
      c.closePath(); c.fillStyle = col; c.fill();
    }
    c.restore();
  }

  /* ---------- 広場の石だたみ（画素ごとに計算） ---------- */
  var gnd = {};
  var TC = 33.5;   /* 時計台の中心までの距離 */
  function bakeGround(dpr) {
    var y0 = Math.floor(L.hy + L.eye * L.f / ZB - 3), y1 = L.H;
    var w = Math.round(L.W * dpr), h = Math.round((y1 - y0) * dpr);
    var cv = U.canvas(w, h), c = cv.getContext('2d'), im = c.createImageData(w, h), d = im.data;
    var nz = U.makeNoise(909), f = L.f, eye = L.eye, hy = L.hy, cx = L.cx;
    var RW = 0.62, H2 = U.hash2;
    for (var j = 0; j < h; j++) {
      var by = y0 + (j + 0.5) / dpr, dyh = by - hy;
      var Z = f * eye / Math.max(0.3, dyh);
      var fpZ = Z * Z / (f * eye * dpr), fpX = Z / (f * dpr);       /* 1画素あたりのメートル */
      var fp = Math.max(fpZ, fpX);
      var det = U.clamp(0.06 / fp, 0, 1);                             /* 細部の見え方 */
      for (var i = 0; i < w; i++) {
        var bx = (i + 0.5) / dpr, X = (bx - cx) * Z / f;
        var dz = Z - TC, rr = Math.sqrt(X * X + dz * dz);
        var r0, g0, b0;
        if (Z > ZB - 1.6) {
          /* 家の前の歩道（四角い敷石）と縁石 */
          var sxv = X / 0.9, szv = (Z - (ZB - 1.6)) / 0.5;
          var ci = Math.floor(sxv), cj = Math.floor(szv), hs = H2(ci, cj, 3);
          var tone = 0.66 + 0.08 * hs;
          r0 = tone * 1.0; g0 = tone * 0.97; b0 = tone * 0.93;
          var jx = Math.min(sxv - ci, 1 - (sxv - ci)) * 0.9, jz = Math.min(szv - cj, 1 - (szv - cj)) * 0.5;
          var jl = Math.min(jx / fpX, jz / fpZ);
          if (jl < 0.8) { var kk = 1 - 0.25 * det; r0 *= kk; g0 *= kk; b0 *= kk; }
          if (Z < ZB - 1.45) { r0 *= 0.7; g0 *= 0.7; b0 *= 0.72; }
        } else {
          var ring = Math.floor(rr / RW), fr = rr / RW - ring;
          var circ = TAU * (ring + 0.5) * RW, nA = Math.max(10, Math.round(circ / 0.78));
          var ang = Math.atan2(X, -dz) / TAU + 0.5 + (ring & 1) * 0.5 / nA;
          var fa = ang * nA, ai = Math.floor(fa), fa2 = fa - ai;
          var band = (ring % 7) === 3 || (ring % 7) === 4;
          var hs2 = H2(ai, ring, 7);
          var tone2, cr0, cg0, cb0;
          if (band) { tone2 = 0.40 + 0.08 * hs2; cr0 = 0.92; cg0 = 0.92; cb0 = 0.98; }
          else { tone2 = 0.70 + 0.12 * hs2 + 0.06 * (H2(ai, ring, 8) - 0.5); cr0 = 1.0; cg0 = 0.95; cb0 = 0.86 + 0.06 * H2(ai, ring, 9); }
          /* 目地までの距離（メートル）→ 画素 */
          var djr = Math.min(fr, 1 - fr) * RW, dja = Math.min(fa2, 1 - fa2) * circ / nA;
          var pjr = djr / Math.max(fpZ * Math.abs(dz) / Math.max(rr, 0.01) + fpX * Math.abs(X) / Math.max(rr, 0.01), 1e-4);
          var pja = dja / Math.max(fpX * Math.abs(dz) / Math.max(rr, 0.01) + fpZ * Math.abs(X) / Math.max(rr, 0.01), 1e-4);
          var jj = Math.min(pjr, pja);
          var joint = U.clamp(1.2 - jj, 0, 1) * (0.25 + 0.75 * det);
          var speck = (H2(i, j, 11) - 0.5) * 0.10 * det;
          var t2 = tone2 * (1 - joint * 0.32) * (1 + speck);
          r0 = t2 * cr0; g0 = t2 * cg0; b0 = t2 * cb0;
        }
        /* 大きなむら（よごれ・すりへり） */
        var nn = nz.fbm(X * 0.35, Z * 0.35, 3) * 0.10 + nz(X * 2.1, Z * 2.1) * 0.04 * det;
        var km = 1 + nn;
        /* 日なたの色 */
        r0 *= km * 1.02; g0 *= km * 1.0; b0 *= km * 0.97;
        var p = (j * w + i) * 4;
        d[p] = U.clamp(r0, 0, 1) * 255; d[p + 1] = U.clamp(g0, 0, 1) * 255; d[p + 2] = U.clamp(b0, 0, 1) * 255; d[p + 3] = 255;
      }
    }
    c.putImageData(im, 0, 0);
    /* 遠くは空気で少しかすむ */
    var hg = c.createLinearGradient(0, 0, 0, h);
    hg.addColorStop(0, 'rgba(200,210,225,0.22)'); hg.addColorStop(0.35, 'rgba(200,210,225,0.06)'); hg.addColorStop(1, 'rgba(200,210,225,0)');
    c.fillStyle = hg; c.fillRect(0, 0, w, h);
    var flat = U.canvas(w, h); flat.getContext('2d').drawImage(cv, 0, 0);
    /* 影：時計台・木・街灯（日なたの絵だけ） */
    softPoly(c, towerShadowPoly(), 0, y0, dpr, SHADE, 1, 1.2);
    for (var t = 0; t < trees.length; t++) treeShadow(c, trees[t], y0, dpr);
    for (var l = 0; l < lamps.length; l++) lampShadow(c, lamps[l], y0, dpr);
    gnd.day = cv; gnd.flat = flat; gnd.y0 = y0; gnd.h = y1 - y0;
  }
  var SHADE = 'rgb(140,148,170)';

  /* ---------- 木（プラタナス） ---------- */
  var trees = [], lamps = [];
  function layoutProps() {
    var o = {};
    var vis22 = (L.W * 0.5) * 22 / L.f;
    var tx = Math.min(10.5, vis22 - 0.6);
    trees = [{ X: -tx, Z: 22, h: 11.5, r: 3.6, seed: 5 }, { X: tx + 0.4, Z: 23, h: 12, r: 3.8, seed: 9 }];
    var vis17 = (L.W * 0.5) * 17 / L.f;
    var lx = Math.min(5.8, vis17 - 0.8);
    lamps = [{ X: -lx, Z: 17 }, { X: lx, Z: 17 }];
    for (var i = 0; i < trees.length; i++) { L.world(trees[i].X, 0, trees[i].Z, o); trees[i].sx = o.x; trees[i].sy = o.y; trees[i].k = o.s; }
    for (i = 0; i < lamps.length; i++) { L.world(lamps[i].X, 0, lamps[i].Z, o); lamps[i].sx = o.x; lamps[i].sy = o.y; lamps[i].k = o.s; }
  }
  function treeShadow(c, T0, y0, dpr) {
    var o = {}, poly = [];
    var t = 7.5 / -SUNDIR[1], X = T0.X + SUNDIR[0] * t, Z = T0.Z + SUNDIR[2] * t;
    for (var i = 0; i < 20; i++) {
      var an = i / 20 * TAU, rr = T0.r * (0.9 + 0.12 * Math.sin(an * 3 + T0.seed));
      L.world(X + Math.cos(an) * rr, 0, Z + Math.sin(an) * rr * 1.4, o); poly.push([o.x, o.y]);
    }
    softPoly(c, poly, 0, y0, dpr, SHADE, 0.85, 2.5);
    var p1 = {}, p2 = {};
    L.world(T0.X, 0, T0.Z, p1); L.world(T0.X + SUNDIR[0] * 6, 0, T0.Z + SUNDIR[2] * 6, p2);
    softPoly(c, [[p1.x - 2, p1.y], [p1.x + 2, p1.y], [p2.x + 2, p2.y], [p2.x - 2, p2.y]], 0, y0, dpr, SHADE, 0.9, 0.8);
  }
  function lampShadow(c, Lp, y0, dpr) {
    var p1 = {}, p2 = {};
    L.world(Lp.X, 0, Lp.Z, p1); L.world(Lp.X + SUNDIR[0] * 6.4, 0, Lp.Z + SUNDIR[2] * 6.4, p2);
    softPoly(c, [[p1.x - 1, p1.y], [p1.x + 1, p1.y], [p2.x + 1.4, p2.y], [p2.x - 1.4, p2.y]], 0, y0, dpr, SHADE, 0.8, 0.6);
  }

  function bakeTree(T0, dpr) {
    var k = T0.k, R0 = T0.r, Hh = T0.h;
    var w = (R0 * 2.6) * k, h = (Hh + 0.6) * k;
    var cv = U.canvas(w * dpr, h * dpr), c = cv.getContext('2d');
    c.setTransform(dpr * k, 0, 0, dpr * k, w * dpr / 2, (Hh + 0.3) * k * dpr);
    var r = U.rng(T0.seed * 77 + 1), i;
    /* 幹（プラタナスのまだらな樹皮） */
    var trunkTop = Hh - R0 * 1.3;
    c.beginPath(); c.moveTo(-0.32, 0); c.lineTo(-0.2, -trunkTop); c.lineTo(0.2, -trunkTop); c.lineTo(0.34, 0); c.closePath();
    var tg = c.createLinearGradient(-0.35, 0, 0.35, 0);
    tg.addColorStop(0, 'rgb(170,165,140)'); tg.addColorStop(0.5, 'rgb(150,145,118)'); tg.addColorStop(1, 'rgb(92,90,80)');
    c.fillStyle = tg; c.fill();
    c.save(); c.clip();
    for (i = 0; i < 40; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(220,215,190,0.55)' : 'rgba(110,105,80,0.45)';
      c.beginPath(); c.ellipse((r() - 0.5) * 0.6, -r() * trunkTop, 0.05 + r() * 0.1, 0.1 + r() * 0.2, 0, 0, TAU); c.fill();
    }
    c.restore();
    /* 枝 */
    c.strokeStyle = 'rgb(120,115,95)'; c.lineCap = 'round';
    for (i = 0; i < 6; i++) {
      var a = -PI / 2 + (r() - 0.5) * 1.6;
      c.lineWidth = 0.14;
      c.beginPath(); c.moveTo(0, -trunkTop + 0.2); c.quadraticCurveTo(Math.cos(a) * 0.8, -trunkTop + Math.sin(a) * 0.8, Math.cos(a) * 2, -trunkTop + Math.sin(a) * 2.2); c.stroke();
    }
    /* 葉のかたまり：暗い → 中 → 明るい（左上から光） */
    var cy = -(Hh - R0), blobs = [];
    for (i = 0; i < 26; i++) {
      var an = r() * TAU, d = Math.sqrt(r()) * R0 * 0.78;
      blobs.push([Math.cos(an) * d * 1.08, cy + Math.sin(an) * d * 0.9, R0 * (0.3 + r() * 0.22)]);
    }
    function lay(col, dx, dy, kk, n) {
      for (var j = 0; j < blobs.length; j++) {
        var b = blobs[j];
        for (var q = 0; q < n; q++) {
          var an2 = r() * TAU, dd = r() * b[2] * 0.75;
          var x = b[0] + Math.cos(an2) * dd + dx * b[2], y = b[1] + Math.sin(an2) * dd + dy * b[2];
          c.fillStyle = col(r());
          c.beginPath(); c.arc(x, y, b[2] * kk * (0.25 + 0.3 * r()), 0, TAU); c.fill();
        }
      }
    }
    lay(function (v) { return 'rgb(' + Math.round(38 + v * 12) + ',' + Math.round(62 + v * 14) + ',' + Math.round(34 + v * 8) + ')'; }, 0.1, 0.12, 1, 14);
    lay(function (v) { return 'rgb(' + Math.round(70 + v * 20) + ',' + Math.round(108 + v * 20) + ',' + Math.round(48 + v * 12) + ')'; }, -0.12, -0.1, 0.8, 12);
    lay(function (v) { return 'rgb(' + Math.round(120 + v * 30) + ',' + Math.round(156 + v * 24) + ',' + Math.round(74 + v * 16) + ')'; }, -0.3, -0.3, 0.55, 8);
    /* 葉のすきま（空が見える） */
    c.globalCompositeOperation = 'destination-out';
    for (i = 0; i < 26; i++) {
      var an3 = r() * TAU, d3 = (0.35 + r() * 0.55) * R0;
      c.beginPath(); c.arc(Math.cos(an3) * d3, cy + Math.sin(an3) * d3 * 0.85, 0.08 + r() * 0.18, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    cv.ox = w / 2; cv.oy = (Hh + 0.3) * k; cv.w = w; cv.h = h;
    return cv;
  }

  /* ---------- 焼く（画面の大きさが変わるたび） ---------- */
  function tintCanvas(src, stops, R) {
    var c2 = U.canvas(src.width, src.height), x = c2.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'multiply';
    var gr = x.createLinearGradient(0, 0, 0, src.height);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], U.css(stops[i][1]));
    x.fillStyle = gr; x.fillRect(0, 0, src.width, src.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(src, 0, 0);
    if (R) c2.R = R;
    return c2;
  }
  SC.tintCanvas = tintCanvas;
  SC.EVE = [[0, [1.0, 0.80, 0.62]], [0.45, [0.80, 0.66, 0.60]], [1, [0.55, 0.50, 0.55]]];
  SC.DUSK = [[0, [0.42, 0.40, 0.55]], [1, [0.26, 0.27, 0.40]]];

  SC.bake = function () {
    var dpr = V.dpr0;
    makeHouses(); layoutProps();
    /* 雲 */
    var sizes = [[300, 90, 0.10, 0.16], [210, 70, 0.42, 0.10], [380, 110, 0.74, 0.20], [170, 55, 0.95, 0.07], [260, 80, 0.25, 0.30]];
    clouds = [];
    for (var i = 0; i < sizes.length; i++) {
      var s0 = sizes[i], kk = L.H / 834;
      var w = s0[0] * kk, h = s0[1] * kk;
      clouds.push({
        x: s0[2] * L.W, y: L.H * s0[3] + 20, w: w, h: h, v: (2.2 + i * 0.6) * kk,
        day: bakeCloud(w, h, 100 + i, [0.74, 0.79, 0.88], [1, 1, 1]),
        eve: bakeCloud(w, h, 100 + i, [0.62, 0.52, 0.62], [1.0, 0.86, 0.68], [1, 0.95, 0.8]),
        dusk: bakeCloud(w, h, 100 + i, [0.36, 0.30, 0.44], [0.98, 0.58, 0.48], [1, 0.75, 0.55])
      });
    }
    /* 家なみ */
    var flat = bakeBuildings(dpr), R = flat.R;
    var day = U.canvas(flat.width, flat.height), dc = day.getContext('2d');
    dc.drawImage(flat, 0, 0);
    dc.globalCompositeOperation = 'source-atop';
    softPoly(dc, towerShadowPoly(), R.x, R.y, dpr, SHADE, 1, 1.0);
    day.R = R;
    bld.day = day;
    bld.eve = tintCanvas(flat, SC.EVE, R);
    bld.dusk = tintCanvas(flat, SC.DUSK, R);
    /* 窓あかりの位置（基準の座標） */
    var k = L.f / ZB, y00 = L.hy + L.eye * k;
    SC.wins = wins.map(function (wv) { return { x: L.cx + wv[0] * k, y: y00 - wv[1] * k, w: wv[2] * k, h: wv[3] * k, r: wv[4], shop: !!wv[5] }; });
    /* 木 */
    for (i = 0; i < trees.length; i++) {
      var tr = trees[i], tday = bakeTree(tr, dpr);
      tr.day = tday;
      tr.eve = tintCanvas(tday, [[0, [0.95, 0.75, 0.6]], [0.5, [0.62, 0.55, 0.55]], [1, [0.5, 0.46, 0.5]]]);
      tr.dusk = tintCanvas(tday, [[0, [0.3, 0.3, 0.42]], [1, [0.22, 0.23, 0.33]]]);
    }
    /* 広場 */
    bakeGround(dpr);
  };

  /* ---------- 毎フレーム ---------- */
  SC.drawClouds = function (ctx, P, t, dt) {
    for (var i = 0; i < clouds.length; i++) {
      var cl = clouds[i];
      cl.x += cl.v * dt;
      var cw = cl.day.width / cl.day.sc, ch = cl.day.height / cl.day.sc;
      if (cl.x - cw / 2 > L.W + 20) cl.x = -cw / 2 - 20;
      var x = cl.x - cw / 2, y = cl.y - ch * 0.5;
      ctx.globalAlpha = 1;
      xfade(ctx, cl, P, x, y, cw, ch);
    }
    ctx.globalAlpha = 1;
  };
  /* 昼 → 夕方 → たそがれ の絵を重ねて切りかえる */
  function xfade(ctx, o, P, x, y, w, h) {
    if (P.a2 < 0.999) {
      ctx.globalAlpha = 1; ctx.drawImage(o.day, x, y, w, h);
      if (P.a1 > 0.001) { ctx.globalAlpha = P.a1; ctx.drawImage(o.eve, x, y, w, h); }
    } else { ctx.globalAlpha = 1; ctx.drawImage(o.eve, x, y, w, h); }
    if (P.a2 > 0.001) { ctx.globalAlpha = P.a2; ctx.drawImage(o.dusk, x, y, w, h); }
    ctx.globalAlpha = 1;
  }
  SC.xfade = xfade;

  SC.drawGround = function (ctx, P) {
    var y0 = gnd.y0, h = gnd.h;
    var a = U.sstep(0.2, 0.9, P.S);
    ctx.globalAlpha = 1;
    ctx.drawImage(a < 0.999 ? gnd.day : gnd.flat, 0, y0, L.W, h);
    if (a > 0.001 && a < 0.999) { ctx.globalAlpha = a; ctx.drawImage(gnd.flat, 0, y0, L.W, h); ctx.globalAlpha = 1; }
    if (P.gnd[0] < 0.995) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = U.css(P.gnd); ctx.fillRect(-1, y0, L.W + 2, h + 2);
      ctx.globalCompositeOperation = 'source-over';
    }
  };
  SC.drawBuildings = function (ctx, P, lamps) {
    var R = bld.day.R;
    xfade(ctx, bld, P, R.x, R.y, R.w, R.h);
    /* 窓あかり（夕方からひとつずつ） */
    if (lamps > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < SC.wins.length; i++) {
        var wv = SC.wins[i], on = U.sat((lamps - wv.r * 0.7) * 4) * (wv.r < 0.72 ? 1 : 0);
        if (on <= 0.01) continue;
        ctx.fillStyle = wv.shop ? 'rgba(255,190,110,' + (0.75 * on).toFixed(3) + ')' : 'rgba(255,176,92,' + (0.62 * on).toFixed(3) + ')';
        ctx.fillRect(wv.x, wv.y, wv.w, wv.h);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  };
  SC.drawTrees = function (ctx, P, t) {
    for (var i = 0; i < trees.length; i++) {
      var tr = trees[i], sw = Math.sin(t * 0.6 + i * 2) * 0.004;
      ctx.save();
      ctx.translate(tr.sx, tr.sy); ctx.rotate(sw); ctx.translate(-tr.sx, -tr.sy);
      xfade(ctx, tr, P, tr.sx - tr.day.ox, tr.sy - tr.day.oy, tr.day.w, tr.day.h);
      ctx.restore();
    }
  };

  /* 街灯（鋳鉄の柱とランタン）：ベクターで描く */
  SC.drawLamps = function (ctx, P, lampsOn) {
    var m = U.mix3([1, 1, 1], P.gnd, 0.85);
    for (var i = 0; i < lamps.length; i++) {
      var lp = lamps[i], k = lp.k, x = lp.sx, y = lp.sy;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      var dark = U.css(U.mul3([0.13, 0.16, 0.15], m)), mid = U.css(U.mul3([0.26, 0.31, 0.29], m));
      /* 台 */
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-0.22, 0); ctx.lineTo(-0.16, -0.55); ctx.lineTo(0.16, -0.55); ctx.lineTo(0.22, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = mid; ctx.fillRect(-0.16, -0.55, 0.06, 0.5);
      /* 柱 */
      ctx.fillStyle = dark; ctx.fillRect(-0.055, -3.6, 0.11, 3.1);
      ctx.fillStyle = mid; ctx.fillRect(-0.055, -3.6, 0.03, 3.1);
      for (var r = 0; r < 3; r++) { ctx.fillStyle = dark; ctx.fillRect(-0.09, -1.0 - r * 1.1, 0.18, 0.06); }
      /* 腕と飾り */
      ctx.strokeStyle = dark; ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.quadraticCurveTo(-0.25, -3.5, -0.2, -3.25); ctx.moveTo(0, -3.4); ctx.quadraticCurveTo(0.25, -3.5, 0.2, -3.25); ctx.stroke();
      /* ランタン */
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-0.2, -3.62); ctx.lineTo(0.2, -3.62); ctx.lineTo(0.26, -3.7); ctx.lineTo(-0.26, -3.7); ctx.closePath(); ctx.fill();
      var glass = lampsOn > 0.02 ? U.css(U.mix3(U.mul3([0.62, 0.68, 0.72], m), [1.0, 0.86, 0.55], lampsOn)) : U.css(U.mul3([0.62, 0.68, 0.72], m));
      ctx.beginPath(); ctx.moveTo(-0.2, -3.7); ctx.lineTo(0.2, -3.7); ctx.lineTo(0.27, -4.18); ctx.lineTo(-0.27, -4.18); ctx.closePath();
      ctx.fillStyle = glass; ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 0.035; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -3.7); ctx.lineTo(0, -4.18); ctx.stroke();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-0.32, -4.18); ctx.lineTo(0.32, -4.18); ctx.lineTo(0.08, -4.42); ctx.lineTo(-0.08, -4.42); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -4.47, 0.06, 0, TAU); ctx.fill();
      ctx.restore();
    }
  };
  /* 街灯のあかり（地面の光だまりと、ランタンのまわりのにじみ） */
  SC.drawLampGlow = function (ctx, lampsOn) {
    if (lampsOn < 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < lamps.length; i++) {
      var lp = lamps[i], k = lp.k, x = lp.sx, y = lp.sy, gy = y - 3.94 * k;
      var rg = ctx.createRadialGradient(x, gy, 0, x, gy, 2.2 * k);
      rg.addColorStop(0, 'rgba(255,210,140,' + (0.55 * lampsOn).toFixed(3) + ')');
      rg.addColorStop(0.2, 'rgba(255,170,90,' + (0.22 * lampsOn).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - 2.2 * k, gy - 2.2 * k, 4.4 * k, 4.4 * k);
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.28);
      var pg = ctx.createRadialGradient(0, 0, 0, 0, 0, 3.4 * k);
      pg.addColorStop(0, 'rgba(255,190,110,' + (0.34 * lampsOn).toFixed(3) + ')');
      pg.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = pg; ctx.fillRect(-3.4 * k, -3.4 * k, 6.8 * k, 6.8 * k);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  SC.lampsList = function () { return lamps; };
})(window);
