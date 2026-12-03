/* 飛行機の離陸 — 空港（滑走路・誘導路・エプロン・灯火・建物・遠くの山と町・デッキの手すり） */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam, SK = AP.sky;
  var D = U.DEG;
  var W = AP.world = {};

  /* 配置（m）：見る人は原点、高さ16mの展望デッキ。北が奥 */
  W.RZ = 205;          /* 滑走路の中心線（東西） */
  W.RW = 45;           /* 滑走路の幅 */
  W.RX0 = -2700;       /* 西の端 */
  W.RX1 = 330;         /* 東の端（ここから西へ離陸） */
  W.TZ = 92;           /* 平行誘導路 */
  W.TW = 23;
  W.CX = 262;          /* 滑走路へ入る連絡誘導路 */
  W.HZ = 150;          /* 停止線（ここで待つ） */

  var rnd = U.rng(77);
  var pp = [], pt = {}, pts = [];
  function quad(x0, z0, x1, z1, y) { y = y || 0; return [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; }

  /* ---------- 灯火 ---------- */
  /* 種類ごとの色。dir：決まった向きにだけ明るい灯（なければ全方向） */
  var LC = {
    edge: [1, 0.93, 0.78], cl: [1, 0.96, 0.88], thr: [0.35, 1, 0.5], end: [1, 0.18, 0.12], txe: [0.25, 0.45, 1],
    txc: [0.3, 1, 0.45], stop: [1, 0.15, 0.1], apron: [1, 0.78, 0.45], red: [1, 0.12, 0.08], white: [1, 1, 1], amber: [1, 0.7, 0.25],
    win: [1, 0.82, 0.55], city: [1, 0.8, 0.55], papi: [1, 0.2, 0.15]
  };
  W.lights = [];
  function L(x, y, z, kind, size, extra) {
    var o = { x: x, y: y, z: z, c: LC[kind], k: kind, s: size || 1, on: 1, ph: rnd() * 10 };
    if (extra) for (var k in extra) o[k] = extra[k];
    W.lights.push(o); return o;
  }

  /* ---------- 地面の形 ---------- */
  W.polys = [];      /* {pts, col, kind} を奥から順に */
  function P(ptsArr, col, kind) { W.polys.push({ p: ptsArr, col: col, kind: kind || 'pave' }); }

  W.init = function () {
    var x, i, z;
    W.lights.length = 0; W.polys.length = 0;
    var RZ = W.RZ, hw = W.RW / 2, TZ = W.TZ, tw = W.TW / 2;
    /* 向こう側の誘導路 */
    P(quad(W.RX0 + 100, RZ + 150 - tw, W.RX1 - 150, RZ + 150 + tw), [0.30, 0.30, 0.31], 'pave');
    /* 滑走路（両端の過走帯も） */
    P(quad(W.RX0 - 60, RZ - hw - 7, W.RX1 + 60, RZ + hw + 7), [0.33, 0.33, 0.32], 'shoulder');
    P(quad(W.RX0, RZ - hw, W.RX1, RZ + hw), [0.27, 0.27, 0.28], 'runway');
    /* タイヤのあと（着地するところが黒っぽい） */
    P(quad(W.RX1 - 900, RZ - 9, W.RX1 - 300, RZ + 9), [0.17, 0.17, 0.18], 'mark');
    P(quad(W.RX0 + 300, RZ - 9, W.RX0 + 900, RZ + 9), [0.17, 0.17, 0.18], 'mark');
    /* 平行誘導路・連絡誘導路 */
    P(quad(W.RX0 + 100, TZ - tw, W.RX1 + 30, TZ + tw), [0.31, 0.31, 0.32], 'pave');
    P(quad(W.CX - tw - 4, TZ, W.CX + tw + 4, RZ - hw), [0.31, 0.31, 0.32], 'pave');
    /* 曲がり角のふくらみ（すみ切り） */
    P([[W.CX - tw - 36, 0, TZ + tw], [W.CX + tw + 36, 0, TZ + tw], [W.CX + tw + 4, 0, TZ + tw + 34], [W.CX - tw - 4, 0, TZ + tw + 34]], [0.31, 0.31, 0.32], 'pave');
    P([[W.CX - tw - 4, 0, RZ - hw - 36], [W.CX + tw + 4, 0, RZ - hw - 36], [W.CX + tw + 40, 0, RZ - hw], [W.CX - tw - 40, 0, RZ - hw]], [0.31, 0.31, 0.32], 'pave');
    for (i = 0; i < 4; i++) {
      x = -500 - i * 520;
      P(quad(x - tw - 3, TZ, x + tw + 3, RZ - hw), [0.31, 0.31, 0.32], 'pave');
    }
    /* 手前のエプロン（明るいコンクリート） */
    P(quad(-900, 22, 700, TZ - tw - 6), [0.47, 0.47, 0.46], 'apron');

    /* 白いしるし：滑走路の端のしま（ピアノの鍵盤のような） */
    var mk = [0.86, 0.86, 0.84];
    for (var e = 0; e < 2; e++) {
      var xe = e === 0 ? W.RX1 - 8 : W.RX0 + 8, sg = e === 0 ? -1 : 1;
      for (i = 0; i < 8; i++) {
        var zz = RZ - hw + 3 + i * 2.6 + (i >= 4 ? 8.6 : 0);
        P(quad(xe, zz, xe + sg * 45, zz + 1.8), mk, 'mark');
      }
      /* 接地点のしるし（大きな長方形） */
      var xa = e === 0 ? W.RX1 - 400 : W.RX0 + 400;
      P(quad(xa, RZ - 11, xa + sg * 60, RZ - 4), mk, 'mark');
      P(quad(xa, RZ + 4, xa + sg * 60, RZ + 11), mk, 'mark');
      for (i = 1; i < 4; i++) {
        var xt = xe + sg * (150 * i + 60);
        P(quad(xt, RZ - 12, xt + sg * 22, RZ - 9), mk, 'mark');
        P(quad(xt, RZ + 9, xt + sg * 22, RZ + 12), mk, 'mark');
      }
    }
    /* 中心線（破線）と端の線 */
    for (x = W.RX0 + 90; x < W.RX1 - 90; x += 50) P(quad(x, RZ - 0.45, x + 30, RZ + 0.45), mk, 'mark');
    P(quad(W.RX0, RZ - hw + 0.4, W.RX1, RZ - hw + 1.3), mk, 'mark');
    P(quad(W.RX0, RZ + hw - 1.3, W.RX1, RZ + hw - 0.4), mk, 'mark');
    /* 誘導路の黄色い中心線と停止線 */
    var yl = [0.85, 0.66, 0.18];
    P(quad(W.RX0 + 100, TZ - 0.15, W.RX1, TZ + 0.15), yl, 'mark');
    P(quad(W.CX - 0.15, TZ, W.CX + 0.15, RZ - hw), yl, 'mark');
    for (i = 0; i < 2; i++) P(quad(W.CX - tw, W.HZ + i * 0.9, W.CX + tw, W.HZ + i * 0.9 + 0.3), yl, 'mark');

    /* ---------- 灯火の配置 ---------- */
    /* 滑走路灯（両側、60mごと） */
    for (x = W.RX0; x <= W.RX1; x += 60) {
      L(x, 0.4, RZ - hw - 1.5, 'edge', 1); L(x, 0.4, RZ + hw + 1.5, 'edge', 1);
    }
    /* 中心線灯（うめこみ、15mごと。横からは弱く見える） */
    for (x = W.RX0 + 15; x < W.RX1; x += 15) L(x, 0.05, RZ, 'cl', 0.55, { dim: 0.45 });
    /* 両端：東は緑（進入側）、西は赤（終わり） */
    for (z = RZ - hw; z <= RZ + hw; z += 3.2) { L(W.RX1 + 1, 0.3, z, 'thr', 0.9); L(W.RX0 - 1, 0.3, z, 'end', 0.9); }
    /* 進入灯：東の先に白い光のならび */
    for (x = W.RX1 + 60; x <= W.RX1 + 900; x += 60) {
      for (i = -2; i <= 2; i++) L(x, 1.5 + (x - W.RX1) * 0.004, RZ + i * 1.1, 'white', 0.75, { app: x });
    }
    /* PAPI（着陸の角度を知らせる赤と白の灯） */
    for (i = 0; i < 4; i++) L(W.RX1 - 330 - i * 9, 0.8, RZ - hw - 15, i < 2 ? 'papi' : 'white', 0.9, { dim: 0.6 });
    /* 誘導路灯（青、両側）と中心線灯（緑） */
    for (x = W.RX0 + 100; x <= W.RX1 + 30; x += 32) {
      L(x, 0.35, TZ - tw - 1.5, 'txe', 0.85); L(x, 0.35, TZ + tw + 1.5, 'txe', 0.85);
    }
    for (z = TZ + tw + 6; z < RZ - hw - 6; z += 18) { L(W.CX - tw - 2, 0.35, z, 'txe', 0.85); L(W.CX + tw + 2, 0.35, z, 'txe', 0.85); }
    for (z = TZ + 8; z < RZ - 3; z += 7.5) L(W.CX, 0.05, z, 'txc', 0.7, { lead: 1 });
    /* 滑走路へ導く緑の灯（入ると滑走路の中心線へ曲がる） */
    for (i = 1; i <= 6; i++) { var a = i / 6 * Math.PI / 2; L(W.CX - 30 + Math.cos(a) * 30, 0.05, RZ - 30 + Math.sin(a) * 30, 'txc', 0.7, { lead: 1 }); }
    for (i = 0; i < 4; i++) {
      x = -500 - i * 520;
      for (z = TZ + tw + 8; z < RZ - hw - 6; z += 18) { L(x - tw - 2, 0.35, z, 'txe', 0.85); L(x + tw + 2, 0.35, z, 'txe', 0.85); }
    }
    /* 停止線の赤い灯（飛行機が入るときに消える） */
    W.stopBar = [];
    for (x = W.CX - tw; x <= W.CX + tw + 0.1; x += 3.3) W.stopBar.push(L(x, 0.3, W.HZ - 2, 'stop', 0.85));
    /* エプロンの照明塔（あたたかい色の大きな明かり） */
    W.masts = [];
    for (x = -700; x <= 600; x += 220) {
      W.masts.push({ x: x, z: 40 });
      L(x, 28, 40, 'apron', 4.2, { mast: 1 });
    }
    /* 風見（吹き流し） */
    W.sock = { x: W.RX1 - 260, z: RZ - hw - 60 };
    L(W.sock.x, 6.5, W.sock.z, 'white', 0.7, { dim: 0.7 });

    /* ---------- 建物 ---------- */
    W.blds = [];
    function B(x, z, w, d, h, col, win, roof) { W.blds.push({ x: x, z: z, w: w, d: d, h: h, col: col, win: win, roof: roof || 0 }); }
    /* 向こう側の格納庫と建物 */
    B(-420, 560, 150, 70, 34, [0.42, 0.44, 0.47], 0.25, 1);
    B(-620, 560, 150, 70, 34, [0.44, 0.45, 0.48], 0.25, 1);
    B(-160, 520, 90, 40, 18, [0.38, 0.36, 0.34], 0.7);
    B(80, 540, 140, 50, 22, [0.40, 0.40, 0.42], 0.6);
    B(-1100, 600, 220, 80, 30, [0.40, 0.42, 0.45], 0.3, 1);
    B(-1600, 580, 120, 60, 20, [0.37, 0.37, 0.40], 0.6);
    B(420, 600, 200, 60, 16, [0.38, 0.38, 0.40], 0.6);
    B(-2300, 620, 160, 60, 26, [0.40, 0.41, 0.44], 0.4, 1);
    /* 管制塔 */
    W.tower = { x: -260, z: 470, h: 62 };
    L(-260, W.tower.h + 13, 470, 'red', 1.3, { blink: 1 });
    /* 遠くの町の明かり（北と東の地平線） */
    W.city = [];
    for (i = 0; i < 260; i++) {
      var az = (-60 + rnd() * 190) * D, dist = 3500 + Math.pow(rnd(), 0.7) * 14000;
      W.city.push({ x: Math.sin(az) * dist, z: Math.cos(az) * dist, y: rnd() * 30, c: rnd() < 0.7 ? 0 : 1, ph: rnd() * 10, s: 0.5 + rnd() * 0.8 });
    }
    /* 遠くの建物と木のならび（地平線のでこぼこ） */
    W.sky = [];
    var az0 = -180;
    for (az = az0; az < 180; az += 0.6) {
      var a2 = az * D, n = 0.5 + 0.5 * Math.sin(az * 0.21) * Math.sin(az * 0.047 + 1);
      var hh = 0.12 + 0.18 * rnd() + (rnd() < 0.08 + 0.15 * n ? rnd() * 0.35 : 0);
      W.sky.push([a2, hh * D]);
    }
    makeGlow();
  };

  /* ---------- 光の点（にじみ）の絵 ---------- */
  var glow = null;
  function makeGlow() {
    var c = document.createElement('canvas'), n = 64; c.width = c.height = n;
    var x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.08, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.22, 'rgba(255,255,255,0.28)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    glow = c;
    W.glow = c;
    /* 色つきのにじみ（よく使う色だけ用意） */
    W.tint = {};
    for (var k in LC) W.tint[k] = tinted(LC[k]);
  }
  function tinted(col) {
    var c = document.createElement('canvas'), n = 64; c.width = c.height = n;
    var x = c.getContext('2d');
    x.drawImage(glow, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    var gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgb(255,255,255)');
    gr.addColorStop(0.12, U.css(U.mix3(col, [1, 1, 1], 0.35)));
    gr.addColorStop(0.3, U.css(col));
    gr.addColorStop(1, U.css(col));
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    return c;
  }
  W.tinted = tinted;

  /* ---------- 描く ---------- */
  var poly = [];
  /* 地平線のでこぼこ（遠くの建物・木）。太陽はこのうしろに沈む */
  W.drawSkyline = function (ctx) {
    var P2 = SK.pal, hz = cam.horizonY();
    var c = U.mix3(U.scale3(P2.hAnti, 0.5), P2.grass, 0.4);
    ctx.fillStyle = U.css(c);
    ctx.beginPath();
    var started = false, half = Math.atan(cam.W * 0.5 / cam.f) + 0.05;
    for (var i = 0; i < W.sky.length; i++) {
      var s = W.sky[i], da = U.adiff(s[0], cam.yaw);
      if (Math.abs(da) > half) continue;
      cam.dirToScreen(s[0], s[1], pt);
      if (pt.s <= 0) continue;
      if (!started) { ctx.moveTo(pt.x, hz + 4); started = true; }
      ctx.lineTo(pt.x, pt.y);
    }
    if (started) { ctx.lineTo(pt.x, hz + 4); ctx.closePath(); ctx.fill(); }
  };

  /* 地面の形：舗装・しるし */
  W.drawGround = function (ctx, night) {
    var P2 = SK.pal;
    /* 舗装の明るさ：空の明かり ＋ 日ざし */
    var amb = U.add3(U.scale3(P2.ambTop, 0.75), U.scale3(P2.sun, Math.max(0, SK.dir[1]) * 2 + 0.12));
    for (var i = 0; i < W.polys.length; i++) {
      var q = W.polys[i];
      if (q.kind === 'mark' && cam.zoom < 1.05 && q.p[0][2] > 300) continue;
      if (V.projPoly(q.p, poly) < 3) continue;
      /* 画面の外なら描かない */
      var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      for (var j = 0; j < poly.length; j += 2) {
        if (poly[j] < mnx) mnx = poly[j]; if (poly[j] > mxx) mxx = poly[j];
        if (poly[j + 1] < mny) mny = poly[j + 1]; if (poly[j + 1] > mxy) mxy = poly[j + 1];
      }
      if (mxx < 0 || mnx > cam.W || mxy < 0 || mny > cam.H) continue;
      var c = U.mul3(q.col, amb);
      /* 遠いほど、かすむ */
      var cz = q.p[0][2] - cam.z, cx = q.p[0][0] - cam.x;
      var dist = Math.sqrt(cz * cz + cx * cx * 0.15);
      ctx.fillStyle = U.css(U.tone(c), q.kind === 'mark' ? 0.85 : 1);
      ctx.globalAlpha = q.kind === 'mark' ? U.clamp(1.2 - dist / 2500, 0.2, 1) : 1;
      V.path(ctx, poly);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  /* 建物（箱）：見える面だけ。窓の明かり */
  var bp = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  function face(ctx, pts4, col) {
    if (V.projPoly(pts4, poly) < 3) return false;
    ctx.fillStyle = col; V.path(ctx, poly); ctx.fill(); return true;
  }
  function setq(a, b, c, d) { bp[0] = a; bp[1] = b; bp[2] = c; bp[3] = d; return bp; }
  W.drawBuildings = function (ctx, night, t) {
    var P2 = SK.pal, list = W.blds.slice();
    list.sort(function (a, b) { return (b.z - cam.z) * (b.z - cam.z) + (b.x - cam.x) * (b.x - cam.x) - ((a.z - cam.z) * (a.z - cam.z) + (a.x - cam.x) * (a.x - cam.x)); });
    for (var i = 0; i < list.length; i++) {
      var b = list[i], x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, h = b.h;
      /* 正面（南向き）・横（東か西）・屋根 */
      var lit = Math.max(0, -SK.dir[2]) * 0.5;
      var front = U.add3(U.mul3(b.col, U.add3(U.scale3(P2.ambTop, 0.55), U.scale3(P2.sun, lit))), [0, 0, 0]);
      var side = U.mul3(b.col, U.add3(U.scale3(P2.ambTop, 0.42), U.scale3(P2.sun, Math.max(0, -SK.dir[0]) * 0.6)));
      var roof = U.mul3(b.col, U.add3(U.scale3(P2.ambTop, 0.8), U.scale3(P2.sun, Math.max(0, SK.dir[1]))));
      /* 西の面 */
      if (cam.x < x0) face(ctx, setq([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]), U.css(U.tone(side)));
      if (cam.x > x1) face(ctx, setq([x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]), U.css(U.tone(U.scale3(side, 0.75))));
      face(ctx, setq([x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]), U.css(U.tone(front)));
      if (b.roof) {
        /* かまぼこ屋根 */
        var rh = h * 0.22;
        face(ctx, setq([x0, h, z0], [x1, h, z0], [x1, h + rh, b.z], [x0, h + rh, b.z]), U.css(U.tone(roof)));
        /* 大きな扉の明かり */
        if (night > 0.15) {
          ctx.globalAlpha = U.sstep(0.15, 0.6, night) * 0.8;
          face(ctx, setq([x0 + b.w * 0.1, 0, z0 - 0.3], [x1 - b.w * 0.1, 0, z0 - 0.3], [x1 - b.w * 0.1, h * 0.8, z0 - 0.3], [x0 + b.w * 0.1, h * 0.8, z0 - 0.3]), 'rgb(255,214,160)');
          ctx.globalAlpha = 1;
        }
      } else if (night > 0.05) {
        /* 窓の帯 */
        ctx.globalAlpha = U.sstep(0.05, 0.5, night) * b.win;
        for (var fl = 0; fl < Math.floor(h / 4.5); fl++) {
          var y0 = 2 + fl * 4.5;
          face(ctx, setq([x0 + 3, y0, z0 - 0.3], [x1 - 3, y0, z0 - 0.3], [x1 - 3, y0 + 1.6, z0 - 0.3], [x0 + 3, y0 + 1.6, z0 - 0.3]), fl % 2 ? 'rgb(255,226,180)' : 'rgb(230,240,255)');
        }
        ctx.globalAlpha = 1;
      }
    }
    drawTower(ctx, night);
  };
  function drawTower(ctx, night) {
    var T = W.tower, P2 = SK.pal, r = 4.2;
    var col = U.mul3([0.62, 0.62, 0.6], U.add3(U.scale3(P2.ambTop, 0.7), U.scale3(P2.sun, 0.35)));
    var cs = U.css(U.tone(col));
    /* 柱 */
    face(ctx, setq([T.x - r, 0, T.z], [T.x + r, 0, T.z], [T.x + r * 0.8, T.h, T.z], [T.x - r * 0.8, T.h, T.z]), cs);
    /* 管制室（ガラス、あたたかい明かり） */
    var cr = 9;
    face(ctx, setq([T.x - cr, T.h, T.z - 2], [T.x + cr, T.h, T.z - 2], [T.x + cr * 1.15, T.h + 7, T.z - 2], [T.x - cr * 1.15, T.h + 7, T.z - 2]),
      U.css(U.tone(U.mix3([0.25, 0.35, 0.42], [1.0, 0.85, 0.6], 0.25 + 0.6 * night))));
    face(ctx, setq([T.x - cr * 1.25, T.h + 7, T.z - 2], [T.x + cr * 1.25, T.h + 7, T.z - 2], [T.x + cr * 0.9, T.h + 10, T.z - 2], [T.x - cr * 0.9, T.h + 10, T.z - 2]), cs);
    face(ctx, setq([T.x - 0.5, T.h + 10, T.z - 2], [T.x + 0.5, T.h + 10, T.z - 2], [T.x + 0.3, T.h + 13, T.z - 2], [T.x - 0.3, T.h + 13, T.z - 2]), cs);
    /* 照明塔の柱 */
    ctx.strokeStyle = U.css(U.tone(U.scale3(col, 0.55)));
    for (var i = 0; i < W.masts.length; i++) {
      var m = W.masts[i];
      var a = cam.proj(m.x, 0, m.z, {}), b = cam.proj(m.x, 28, m.z, pt);
      if (a.s <= 0 || b.s <= 0) continue;
      ctx.lineWidth = Math.max(1, 0.8 * a.s);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(b.x - 2.2 * b.s, b.y - 0.8 * b.s, 4.4 * b.s, 1.6 * b.s);
    }
  }

  /* 吹き流し：赤白のしま。風でゆれる */
  W.drawSock = function (ctx, t) {
    var s = W.sock, P2 = SK.pal;
    var a = cam.proj(s.x, 0, s.z, {}), b = cam.proj(s.x, 6.5, s.z, pt);
    if (a.s <= 0) return;
    ctx.strokeStyle = U.css(U.tone(U.mul3([0.7, 0.7, 0.7], P2.ambTop)));
    ctx.lineWidth = Math.max(0.8, 0.15 * a.s);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    var wob = Math.sin(t * 2.3) * 0.25 + Math.sin(t * 5.1) * 0.1;
    var base = U.add3(U.scale3(P2.ambTop, 0.9), U.scale3(P2.sun, 0.7));
    for (var i = 0; i < 5; i++) {
      var u0 = i / 5, u1 = (i + 1) / 5;
      var p0 = cam.proj(s.x + u0 * 7, 6.4 - u0 * 0.9 + wob * u0, s.z - u0 * 2, {}), p1 = cam.proj(s.x + u1 * 7, 6.4 - u1 * 0.9 + wob * u1, s.z - u1 * 2, {});
      var r0 = (0.75 - u0 * 0.3) * p0.s, r1 = (0.75 - u1 * 0.3) * p1.s;
      ctx.fillStyle = U.css(U.tone(U.mul3(i % 2 ? [0.95, 0.95, 0.95] : [1, 0.35, 0.1], base)));
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y - r0); ctx.lineTo(p1.x, p1.y - r1); ctx.lineTo(p1.x, p1.y + r1); ctx.lineTo(p0.x, p0.y + r0); ctx.closePath(); ctx.fill();
    }
  };

  /* 灯火：にじみを重ねて描く（lighter）。maxD：この奥行きより手前だけ（飛行機の前後を分ける） */
  var lp = {};
  W.drawLights = function (ctx, t, night, minD, maxD, G) {
    var vis = 0.35 + 0.65 * night;
    ctx.globalCompositeOperation = 'lighter';
    var Ls = W.lights, sz0 = Math.max(1.6, cam.f / 900 * 2.2);
    for (var i = 0; i < Ls.length; i++) {
      var l = Ls[i];
      if (!l.on) continue;
      cam.proj(l.x, l.y, l.z, lp);
      if (lp.s <= 0 || lp.d < minD || lp.d >= maxD) continue;
      if (lp.x < -40 || lp.x > cam.W + 40 || lp.y < -40 || lp.y > cam.H + 40) continue;
      var a = vis * l.on * (l.dim || 1);
      if (l.blink) a *= (Math.sin(t * 3.2 + l.ph) > 0.2 ? 1 : 0.15);
      /* 進入灯の流れる光（タップや夜に） */
      if (l.app !== undefined && G) {
        var ph = ((G.rabbit || 0) - (W.RX1 + 900 - l.app) / 900 * 0.5);
        if (ph > 0 && ph < 0.06) a += 2.5;
      }
      if (l.mast) a *= 0.55 + 0.45 * night;
      /* 遠い灯は小さく、でも消えない */
      var sz = sz0 * l.s * (0.6 + Math.min(1.6, 250 / Math.max(60, lp.d)));
      if (l.mast) sz = Math.max(sz, 8 * l.s * lp.s * 0.6);
      var spr = W.tint[l.k] || glow;
      ctx.globalAlpha = U.clamp(a, 0, 1);
      ctx.drawImage(spr, lp.x - sz, lp.y - sz, sz * 2, sz * 2);
      if (a > 1) { ctx.globalAlpha = U.clamp(a - 1, 0, 1); ctx.drawImage(spr, lp.x - sz * 2, lp.y - sz * 2, sz * 4, sz * 4); }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 遠くの町の明かり */
  W.drawCity = function (ctx, t, night) {
    if (night < 0.05) return;
    var a0 = U.sstep(0.05, 0.6, night);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < W.city.length; i++) {
      var c = W.city[i];
      cam.proj(c.x, c.y, c.z, lp);
      if (lp.s <= 0 || lp.x < 0 || lp.x > cam.W || lp.y < 0 || lp.y > cam.H) continue;
      var tw = 0.75 + 0.25 * Math.sin(t * (1.3 + c.ph * 0.2) + c.ph);
      ctx.globalAlpha = a0 * tw * 0.7;
      var sz = 2.2 * c.s * Math.max(1, cam.zoom * 0.7);
      ctx.drawImage(c.c ? W.tint.white : W.tint.city, lp.x - sz, lp.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 展望デッキの手すり（いちばん手前） */
  W.drawRail = function (ctx) {
    var P2 = SK.pal;
    var col = U.mul3([0.55, 0.57, 0.6], U.add3(U.scale3(P2.ambTop, 0.6), U.scale3(P2.sun, 0.3)));
    var dk = U.css(U.tone(U.scale3(col, 0.55)));
    /* 手すりは z=3.2 に沿って東西にのびる */
    var zr = 3.2, yTop = cam.y - 1.05, yBot = cam.y - 2.2;
    var x0 = cam.x - 60, x1 = cam.x + 60;
    /* ガラスの板（うすく空を映す） */
    if (V.projPoly([[x0, yBot, zr], [x1, yBot, zr], [x1, yTop, zr], [x0, yTop, zr]], poly) >= 3) {
      ctx.fillStyle = U.css(U.tone(U.scale3(P2.ambTop, 0.6)), 0.18);
      V.path(ctx, poly); ctx.fill();
    }
    /* 上の手すり（太い） */
    if (V.projPoly([[x0, yTop - 0.05, zr - 0.05], [x1, yTop - 0.05, zr - 0.05], [x1, yTop + 0.06, zr - 0.05], [x0, yTop + 0.06, zr - 0.05]], poly) >= 3) {
      ctx.fillStyle = U.css(U.tone(col)); V.path(ctx, poly); ctx.fill();
    }
    /* 柱 */
    ctx.fillStyle = dk;
    for (var x = Math.floor(x0 / 2.4) * 2.4; x < x1; x += 2.4) {
      if (V.projPoly([[x - 0.04, yBot - 2, zr], [x + 0.04, yBot - 2, zr], [x + 0.04, yTop, zr], [x - 0.04, yTop, zr]], poly) >= 3) { V.path(ctx, poly); ctx.fill(); }
    }
  };
})(window);
