/* 渦潮 — 景色：空・雲・島（淡路島・鳴門側）・吊り橋（塔・トラス桁・ケーブル）・橋脚
   ふつうの見た目と、海面に映った鏡像（反射用の低解像度）を同じ関数で描く */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, cam = UZ.cam, V = UZ.view;
  var S = UZ.scene = { sky: null, over: null, overY0: 0, overH: 0, mirror: null };

  /* ---- 色 ---- */
  var SKY_Z = [58, 118, 196], SKY_M = [118, 170, 222], SKY_H = [206, 224, 236], HAZE = [196, 214, 226];
  function skyCol(e) { /* e: 仰角[rad] */
    var a = U.sstep(0, 0.5, e);
    var c = U.mix(SKY_H, SKY_M, U.sstep(0, 0.16, e));
    return U.mix(c, SKY_Z, a);
  }
  S.skyCol = skyCol; S.HAZE = HAZE;
  function hazeMix(c, dist, k) { return U.mix(c, HAZE, U.clamp(1 - Math.exp(-dist / (k || 2600)), 0, 0.92)); }

  /* ---- 橋の配置（大鳴門橋：中央径間 876m・塔の高さ 約144m・桁下 約41m） ---- */
  var BR = S.bridge = {
    yaw: 0.16, z0: 430, towerX: -150, span: 876, side: 330, towerH: 144, deckY: 41, deckD: 12.5, halfW: 15, legW: 3.4,
    zAt: function (x) { return this.z0 + x * this.yaw; },
    /* ケーブルの高さ（放物線） */
    cableY: function (x) {
      var t0 = this.towerX, mid = t0 + this.span / 2, low = this.deckY + this.deckD + 3;
      if (x >= t0) { var u = (x - mid) / (this.span / 2); return low + (this.towerH - 2 - low) * u * u; }
      var a = t0 - this.side, us = (x - a) / this.side; /* 側径間：アンカレイジ(低い)から塔へ */
      return (this.deckY + this.deckD + 1) + (this.towerH - 2 - this.deckY - this.deckD - 1) * (0.25 * us + 0.75 * us * us);
    }
  };
  var PIER = S.pier = { x: BR.towerX, z: BR.zAt(BR.towerX), hw: 24, hd: 17, top: 9 };

  /* ---- 雲（方位角・仰角で置く。鏡像では仰角が負になる） ---- */
  var clouds = [];
  (function () {
    var r = U.rng(26);
    for (var i = 0; i < 11; i++) {
      var low = i < 7;
      clouds.push({ az: r.range(-0.75, 0.75), el: low ? r.range(0.025, 0.09) : r.range(0.16, 0.42),
        w: low ? r.range(0.10, 0.22) : r.range(0.12, 0.3), h: low ? r.range(0.022, 0.045) : r.range(0.012, 0.03),
        a: low ? r.range(0.55, 0.9) : r.range(0.25, 0.5), seed: r() * 1000, low: low });
    }
  })();
  var cloudSpr = {};
  function cloudSprite(c) {
    var key = c.seed | 0;
    if (cloudSpr[key]) return cloudSpr[key];
    var w = 256, h = 96, cv = U.makeCanvas(w, h), x = cv.getContext('2d'), r = U.rng(key + 7);
    var n = c.low ? 26 : 16;
    for (var i = 0; i < n; i++) {
      var u = r.range(0.1, 0.9), px = u * w, base = c.low ? h * 0.72 : h * 0.55;
      var py = base - (c.low ? Math.sin(u * Math.PI) * h * r.range(0.2, 0.55) : r.range(-8, 8));
      var rad = (c.low ? r.range(14, 30) : r.range(18, 34)) * (0.6 + 0.6 * Math.sin(u * Math.PI));
      var gr = x.createRadialGradient(px, py, 0, px, py, rad);
      var top = c.low ? 'rgba(255,255,255,0.75)' : 'rgba(250,252,255,0.45)';
      gr.addColorStop(0, top); gr.addColorStop(0.6, c.low ? 'rgba(244,247,250,0.35)' : 'rgba(244,247,250,0.15)'); gr.addColorStop(1, 'rgba(240,244,248,0)');
      x.fillStyle = gr;
      if (!c.low) { x.save(); x.translate(px, py); x.scale(2.4, 0.5); x.translate(-px, -py); }
      x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
      if (!c.low) x.restore();
    }
    if (c.low) { /* 底は平ら・少し灰色 */
      x.globalCompositeOperation = 'source-atop';
      var lg = x.createLinearGradient(0, 0, 0, h);
      lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.62, 'rgba(190,200,214,0)'); lg.addColorStop(0.85, 'rgba(176,188,204,0.6)');
      x.fillStyle = lg; x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'destination-out';
      x.fillStyle = 'rgba(0,0,0,1)'; x.fillRect(0, h * 0.8, w, h);
    }
    cloudSpr[key] = cv;
    return cv;
  }

  /* 方位角 az・仰角 el の方向を画面へ（mir=true で鏡像） */
  var tmp = {};
  function dirP(az, el, mir) {
    var D = 1e5, x = Math.sin(az) * D, z = Math.cos(az) * D, y = Math.tan(el) * D;
    return mir ? cam.Pm(x, y, z, tmp) : cam.P(x, y, z, tmp);
  }
  function yOfElev(e, mir) { return mir ? cam.cy - cam.f * Math.tan(cam.th - e) : cam.cy - cam.f * Math.tan(cam.th + e); }

  function drawSky(c, mir, W, y0, y1) {
    /* 仰角 → 画面 y が非線形なので色の区切りを多めに */
    var ya = y0, yb = y1, gr = c.createLinearGradient(0, ya, 0, yb), n = 14;
    for (var i = 0; i <= n; i++) {
      var y = ya + (yb - ya) * i / n;
      var ang = Math.atan((cam.cy - y) / cam.f);   /* 視軸からの角度 */
      var e = mir ? cam.th - ang : ang - cam.th;
      gr.addColorStop(i / n, U.rgb(skyCol(Math.max(0, e))));
    }
    c.fillStyle = gr; c.fillRect(0, ya, W, yb - ya);
    /* 太陽側（左）が少し明るい */
    var sx = W * -0.1, sy = mir ? yOfElev(0.15, true) : yOfElev(0.15, false);
    var rg = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.8);
    rg.addColorStop(0, 'rgba(255,252,240,0.30)'); rg.addColorStop(1, 'rgba(255,252,240,0)');
    c.fillStyle = rg; c.fillRect(0, ya, W, yb - ya);
    /* 雲 */
    for (var k = 0; k < clouds.length; k++) {
      var cl = clouds[k], p = dirP(cl.az, cl.el, mir), px = p.x, py = p.y;
      var w = cl.w * cam.f, h = cl.h * cam.f * 2.2, spr = cloudSprite(cl);
      c.globalAlpha = cl.a;
      if (mir) { c.save(); c.translate(px, py); c.scale(1, -1); c.drawImage(spr, -w / 2, -h * 0.8, w, h); c.restore(); }
      else c.drawImage(spr, px - w / 2, py - h * 0.8, w, h);
    }
    c.globalAlpha = 1;
  }

  /* ---- 陸地：輪郭の点列（x と z、上の高さ）を作っておく ---- */
  var lands = null;
  function buildLands() {
    lands = [];
    var r;
    /* 1) いちばん奥の山なみ（淡路島の奥・遠くの島） */
    var far = { pts: [], col: [128, 152, 170], dist: 5200, shade: 0.06 };
    r = U.rng(3);
    for (var i = 0; i <= 120; i++) {
      var u = i / 120, x = -5200 + u * 10400, z = 5600 + Math.sin(u * 3.1) * 600;
      var h = 120 + 190 * U.fbm2(u * 5.2, 1.3, 4) * U.sstep(0.0, 0.25, u) * (1 - 0.6 * U.sstep(0.55, 0.85, u));
      far.pts.push({ x: x, z: z, h: h });
    }
    lands.push(far);
    /* 2) 淡路島の手前の岬（右寄り、緑） */
    var aw = { pts: [], col: [70, 104, 84], dist: 1900, shade: 0.12, trees: 1, rock: [150, 146, 132] };
    for (i = 0; i <= 110; i++) {
      u = i / 110; x = -420 + u * 2600;
      z = 1500 + (x > 900 ? (x - 900) * 0.25 : 0) + Math.sin(u * 7) * 40;
      h = (40 + 120 * U.fbm2(u * 6 + 9, 4.1, 5)) * U.sstep(0, 0.12, u) * (0.8 + 0.4 * U.sstep(0.3, 0.9, u));
      aw.pts.push({ x: x, z: z, h: h });
    }
    lands.push(aw);
    /* 3) 鳴門側の岬（左、松の林・岩の崖） */
    var nr = { pts: [], col: [44, 78, 52], dist: 620, shade: 0.2, trees: 2, rock: [128, 118, 104] };
    for (i = 0; i <= 90; i++) {
      u = i / 90;
      /* 左手前から奥へ回りこむ海岸線 */
      x = -380 + u * 330; z = 380 + Math.pow(u, 1.6) * 520;
      h = (95 - 70 * u) * (0.8 + 0.4 * U.fbm2(u * 8 + 2, 7.7, 4)) * U.sstep(1.0, 0.9, u);
      nr.pts.push({ x: x, z: z, h: Math.max(0, h) });
    }
    nr.pts.unshift({ x: -1400, z: 360, h: 110 });
    lands.push(nr);
  }

  function drawLand(c, L, mir) {
    var P = mir ? cam.Pm.bind(cam) : cam.P.bind(cam), pts = L.pts, n = pts.length, i, p = {}, q = {};
    var top = [], bot = [];
    for (i = 0; i < n; i++) {
      var a = pts[i];
      P(a.x, a.h, a.z, p); top.push(p.x, p.y);
      P(a.x, 0, a.z, q); bot.push(q.x, q.y);
    }
    var col = hazeMix(L.col, L.dist * 0.75, 2400), yTop = 1e9, yBot = -1e9;
    for (i = 1; i < top.length; i += 2) { if (top[i] < yTop) yTop = top[i]; if (bot[i] > yBot) yBot = bot[i]; }
    c.beginPath();
    c.moveTo(top[0], top[1]);
    for (i = 2; i < top.length; i += 2) c.lineTo(top[i], top[i + 1]);
    for (i = bot.length - 2; i >= 0; i -= 2) c.lineTo(bot[i], bot[i + 1] + (mir ? -0.5 : 0.5));
    c.closePath();
    var gr = c.createLinearGradient(0, Math.min(yTop, yBot), 0, Math.max(yTop, yBot));
    var lit = U.mix(col, [230, 236, 220], L.shade), dk = U.mul(col, 0.86);
    gr.addColorStop(0, U.rgb(mir ? dk : lit)); gr.addColorStop(1, U.rgb(mir ? lit : dk));
    c.fillStyle = gr; c.fill();
    if (mir || !L.trees) return;
    /* 木々：小さな樹冠をたくさん（左上が明るく、右下が影） */
    c.save(); c.clip();
    var r = U.rng(L.trees * 77), s, k;
    var nT = L.trees === 2 ? 2600 : 1800;
    for (k = 0; k < nT; k++) {
      var t = r() * (n - 1), i0 = Math.floor(t), f = t - i0, A = pts[i0], B = pts[i0 + 1];
      var x = U.lerp(A.x, B.x, f), z = U.lerp(A.z, B.z, f), h = U.lerp(A.h, B.h, f);
      var yy = h * (1.02 - Math.pow(r(), 0.8) * 0.9);
      P(x, yy, z + r.range(-30, 30), p);
      s = cam.f / p.d * r.range(3, 6.5);
      if (s < 0.5) continue;
      var shade = r(), dk2 = 0.62 + 0.22 * shade;
      c.fillStyle = U.rgb(U.mix(U.mul(col, dk2), [20, 34, 26], 0.1), 0.5);
      c.beginPath(); c.ellipse(p.x + s * 0.2, p.y + s * 0.15, s, s * 0.8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = U.rgb(U.mix(col, [176, 196, 150], 0.08 + 0.14 * shade), 0.42);
      c.beginPath(); c.ellipse(p.x - s * 0.25, p.y - s * 0.25, s * 0.55, s * 0.45, 0, 0, Math.PI * 2); c.fill();
    }
    /* 波打ちぎわの岩（明るい帯） */
    if (L.rock) {
      for (i = 0; i < n - 1; i++) {
        var a0 = pts[i], b0 = pts[i + 1];
        if (a0.h < 2) continue;
        P(a0.x, 0, a0.z, q); P(b0.x, 0, b0.z, p);
        var rh = cam.f / q.d * (L.trees === 2 ? 5 : 3.5), h0 = 0.7 + 0.5 * U.hash(i * 1.7), h1 = 0.7 + 0.5 * U.hash((i + 1) * 1.7);
        c.fillStyle = U.rgb(hazeMix(U.mul(L.rock, 0.88 + 0.18 * U.hash(i * 3.1)), L.dist * 0.7, 2400));
        c.beginPath(); c.moveTo(q.x, q.y + 1); c.lineTo(q.x, q.y - rh * h0); c.lineTo(p.x, p.y - rh * h1); c.lineTo(p.x, p.y + 1); c.fill();
      }
    }
    c.restore();
  }

  /* ---- 橋 ---- */
  var BRIDGE_LIT = [236, 240, 242], BRIDGE_SH = [150, 166, 182], BRIDGE_DK = [96, 112, 128];
  function bCol(c, dist, k) { return U.rgb(hazeMix(c, dist, 2200), k); }

  function quad(c, P, a, b, cc, d) {
    c.beginPath(); P(a[0], a[1], a[2], tmp); c.moveTo(tmp.x, tmp.y);
    P(b[0], b[1], b[2], tmp); c.lineTo(tmp.x, tmp.y);
    P(cc[0], cc[1], cc[2], tmp); c.lineTo(tmp.x, tmp.y);
    P(d[0], d[1], d[2], tmp); c.lineTo(tmp.x, tmp.y); c.closePath(); c.fill();
  }
  function line3(c, P, x0, y0, z0, x1, y1, z1) {
    P(x0, y0, z0, tmp); c.moveTo(tmp.x, tmp.y); P(x1, y1, z1, tmp); c.lineTo(tmp.x, tmp.y);
  }

  function drawTower(c, P, mir, side) {
    var B = BR, tx = B.towerX, tz = B.zAt(tx), lw = B.legW, H = B.towerH, dist = tz;
    /* 脚（橋の奥側 side=1・手前側 side=-1）。横から見て細長い箱 */
    {
      var lz = tz + side * (B.halfW + 1), x0 = tx - lw, x1 = tx + lw;
      var top = H, base = PIER.top;
      /* 正面（日の当たる左） */
      c.fillStyle = bCol(side > 0 ? BRIDGE_SH : BRIDGE_LIT, dist);
      quad(c, P, [x0, base, lz - lw], [x1, base, lz - lw], [x1 * 0.6 + tx * 0.4, top, lz - lw * 0.7], [x0 * 0.6 + tx * 0.4, top, lz - lw * 0.7]);
      /* 左の側面（光） */
      c.fillStyle = bCol(BRIDGE_LIT, dist);
      quad(c, P, [x0, base, lz - lw], [x0, base, lz + lw], [x0 * 0.6 + tx * 0.4, top, lz + lw * 0.7], [x0 * 0.6 + tx * 0.4, top, lz - lw * 0.7]);
      /* 右の側面（影）*/
      c.fillStyle = bCol(BRIDGE_SH, dist);
      var p1 = {}, p2 = {};
      P(x1, base, lz - lw, p1); P(x1 * 0.6 + tx * 0.4, top, lz - lw * 0.7, p2);
      c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); P(x1 * 0.6 + tx * 0.4 + 0.8, top, lz - lw * 0.7, tmp); c.lineTo(tmp.x, tmp.y); P(x1 + 1.2, base, lz - lw, tmp); c.lineTo(tmp.x, tmp.y); c.fill();
    }
    if (side > 0) return;
    /* 横ばり（桁の下・中ほど・てっぺん） */
    var beams = [B.deckY - 4, 92, H - 6];
    for (var i = 0; i < beams.length; i++) {
      var by = beams[i], bh = i === 2 ? 6 : 5;
      c.fillStyle = bCol(BRIDGE_LIT, dist);
      quad(c, P, [tx - lw * 0.9, by, tz - B.halfW], [tx - lw * 0.9, by, tz + B.halfW], [tx - lw * 0.9, by + bh, tz + B.halfW], [tx - lw * 0.9, by + bh, tz - B.halfW]);
      c.fillStyle = bCol(BRIDGE_DK, dist, 0.9);
      quad(c, P, [tx - lw * 0.9, by, tz - B.halfW], [tx - lw * 0.9, by, tz + B.halfW], [tx + lw * 0.9, by, tz + B.halfW], [tx + lw * 0.9, by, tz - B.halfW]);
    }
  }

  function drawDeck(c, P, mir) {
    var B = BR, x, xa = -700, xb = 700, step = 13;
    var yb = B.deckY, yt = B.deckY + B.deckD;
    /* 桁の下面（影）・奥の面 */
    c.fillStyle = bCol(BRIDGE_DK, 300);
    quad(c, P, [xa, yb, B.zAt(xa) - B.halfW], [xb, yb, B.zAt(xb) - B.halfW], [xb, yb, B.zAt(xb) + B.halfW], [xa, yb, B.zAt(xa) + B.halfW]);
    /* 奥のトラス面と床版（すきまから見える暗い帯） */
    c.fillStyle = bCol([128, 142, 158], 300);
    quad(c, P, [xa, yb, B.zAt(xa) + B.halfW], [xb, yb, B.zAt(xb) + B.halfW], [xb, yt, B.zAt(xb) + B.halfW], [xa, yt, B.zAt(xa) + B.halfW]);
    c.fillStyle = bCol([170, 182, 194], 300);
    quad(c, P, [xa, yb + 4.5, B.zAt(xa) - B.halfW], [xb, yb + 4.5, B.zAt(xb) - B.halfW], [xb, yb + 4.5, B.zAt(xb) + B.halfW], [xa, yb + 4.5, B.zAt(xa) + B.halfW]);
    /* 手前のトラス：上弦・下弦・垂直材・斜材 */
    var zf = function (xx) { return B.zAt(xx) - B.halfW; };
    var p = {};
    P(0, yb, zf(0), p);
    var lw = Math.max(0.6, cam.f / p.d * 0.9);
    c.strokeStyle = bCol(BRIDGE_LIT, 300); c.lineCap = 'butt';
    c.lineWidth = lw * 1.6;
    c.beginPath(); line3(c, P, xa, yt, zf(xa), xb, yt, zf(xb)); line3(c, P, xa, yb, zf(xa), xb, yb, zf(xb)); line3(c, P, xa, yb + 4.5, zf(xa), xb, yb + 4.5, zf(xb)); c.stroke();
    c.lineWidth = lw;
    c.beginPath();
    for (x = xa; x < xb; x += step) {
      line3(c, P, x, yb, zf(x), x, yt, zf(x));
      var up = (Math.round((x - xa) / step) & 1) === 0;
      if (up) line3(c, P, x, yb, zf(x), x + step, yt, zf(x + step)); else line3(c, P, x, yt, zf(x), x + step, yb, zf(x + step));
    }
    c.stroke();
    /* 影になった斜材の裏側（立体感） */
    c.strokeStyle = bCol(BRIDGE_SH, 300, 0.7); c.lineWidth = lw * 0.6;
    c.beginPath();
    for (x = xa; x < xb; x += step) { if ((Math.round((x - xa) / step) & 1) === 0) line3(c, P, x + 0.8, yb, zf(x) + 0.5, x + step + 0.8, yt, zf(x + step) + 0.5); else line3(c, P, x + 0.8, yt, zf(x) + 0.5, x + step + 0.8, yb, zf(x + step) + 0.5); }
    c.stroke();
    /* 欄干の明るい線 */
    c.strokeStyle = bCol([248, 250, 250], 300); c.lineWidth = lw * 0.7;
    c.beginPath(); line3(c, P, xa, yt + 1.4, zf(xa), xb, yt + 1.4, zf(xb)); c.stroke();
  }

  function drawCables(c, P, mir, side) {
    var B = BR, x, p = {};
    P(0, 60, B.zAt(0), p);
    var lw = Math.max(0.8, cam.f / p.d * 0.9);
    {
      var dz = side * B.halfW;
      /* ハンガー（細い縦線） */
      c.strokeStyle = bCol(side > 0 ? [180, 190, 200] : [214, 222, 228], 300, 0.85); c.lineWidth = Math.max(0.5, lw * 0.32);
      c.beginPath();
      for (x = B.towerX - B.side + 8; x < B.towerX + B.span; x += 12) {
        if (Math.abs(x - B.towerX) < 6) continue;
        var cy = B.cableY(x);
        line3(c, P, x, cy, B.zAt(x) + dz, x, B.deckY + B.deckD, B.zAt(x) + dz);
      }
      c.stroke();
      /* 主ケーブル */
      c.strokeStyle = bCol(side > 0 ? [170, 180, 192] : [226, 232, 236], 300); c.lineWidth = lw * 1.3;
      c.beginPath();
      var first = true;
      for (x = B.towerX - B.side; x <= B.towerX + B.span; x += 6) {
        P(x, B.cableY(x), B.zAt(x) + dz, p);
        if (first) { c.moveTo(p.x, p.y); first = false; } else c.lineTo(p.x, p.y);
      }
      c.stroke();
    }
  }

  function drawPier(c, P, mir) {
    var x0 = PIER.x - PIER.hw, x1 = PIER.x + PIER.hw, z0 = PIER.z - PIER.hd, z1 = PIER.z + PIER.hd, top = PIER.top, d = PIER.z;
    var CON = [176, 170, 158], CON_SH = [118, 116, 110];
    /* 手前の面 */
    c.fillStyle = bCol(CON, d);
    quad(c, P, [x0, -1, z0], [x1, -1, z0], [x1, top, z0], [x0, top, z0]);
    /* 左の面（光） */
    c.fillStyle = bCol([196, 190, 176], d);
    quad(c, P, [x0, -1, z0], [x0, -1, z1], [x0, top, z1], [x0, top, z0]);
    /* 上面 */
    c.fillStyle = bCol([200, 196, 186], d);
    quad(c, P, [x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]);
    /* 波に洗われる下のほうは黒っぽく濡れて、海藻の色 */
    c.fillStyle = bCol([70, 76, 64], d, 0.75);
    quad(c, P, [x0, -1, z0], [x1, -1, z0], [x1, 2.6, z0], [x0, 2.6, z0]);
    c.fillStyle = bCol(CON_SH, d, 0.5);
    quad(c, P, [x0, -1, z0], [x0, -1, z1], [x0, 2.2, z1], [x0, 2.2, z0]);
  }

  /* 景色の前面（陸・橋）をまとめて描く */
  function drawFront(c, mir) {
    var P = mir ? cam.Pm.bind(cam) : cam.P.bind(cam);
    for (var i = 0; i < lands.length; i++) drawLand(c, lands[i], mir);
    drawCables(c, P, mir, 1);
    drawTower(c, P, mir, 1);
    drawDeck(c, P, mir);
    drawCables(c, P, mir, -1);
    drawTower(c, P, mir, -1);
    drawPier(c, P, mir);
  }

  /* ---- 作り直し（画面サイズが変わったとき） ---- */
  S.build = function () {
    if (!lands) buildLands();
    var W = V.W, H = V.H, dpr = V.dpr;
    /* 空：水平線より少し下まで */
    var skyH = Math.ceil(cam.hy + 8);
    S.sky = U.makeCanvas(W * dpr, skyH * dpr);
    var c = S.sky.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(c, false, W, 0, skyH);
    /* 前面：陸・橋・橋脚（上端〜橋脚の足もとまで） */
    var pb = cam.P(PIER.x, 0, PIER.z - PIER.hd, {});
    var oy1 = Math.ceil(Math.max(cam.hy + 14, pb.y + 4));
    S.overH = oy1;
    S.over = U.makeCanvas(W * dpr, oy1 * dpr);
    c = S.over.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFront(c, false);
  };

  /* 鏡像（反射）を水面バッファの解像度で作る。y0: 水面バッファの上端（CSS px）、s: CSS px / 画素 */
  S.buildMirror = function (Wb, Hb, y0, s, sv) {
    var cv = U.makeCanvas(Wb, Hb), c = cv.getContext('2d');
    sv = sv || s;
    c.setTransform(1 / s, 0, 0, 1 / sv, 0, -y0 / sv);
    drawSky(c, true, V.W, y0, y0 + Hb * sv);
    drawFront(c, true);
    return c.getImageData(0, 0, Wb, Hb).data;
  };

  S.drawSky = function (ctx) { ctx.drawImage(S.sky, 0, 0, V.W, S.sky.height / V.dpr); };
  S.drawFront = function (ctx) { ctx.drawImage(S.over, 0, 0, V.W, S.over.height / V.dpr); };
})(window);
