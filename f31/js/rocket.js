/* ロケット打ち上げ — ロケットの絵・飛び方・炎・補助ロケットの切り離し */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam, TAU = U.TAU, DEG = U.DEG;
  var R = RK.rocket = {
    state: 'pad',        /* pad / flight */
    tf: 0,               /* 打ち上げからの時間 */
    srbOn: true,         /* 補助ロケットがついている */
    main: 0, srb: 0,     /* 炎の強さ 0..1 */
    seps: null,          /* 切り離した補助ロケット */
    frost: 1             /* 霜（打ち上げで落ちる） */
  };
  var RS = 14;                    /* 絵の解像度 px/m */
  var LEN = 57.2, CW = 4.4, SW = 2.8, SLEN = 21.2, SX = 3.42, SB = 0.6;
  R.LEN = LEN; R.SX = SX;
  var coreImg, srbImg;

  /* 円柱の陰（左が日なた） */
  function cyl(x, x0, x1, stops) {
    var g = x.createLinearGradient(x0, 0, x1, 0);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  var WHITE = [[0, '#aeb7c2'], [0.07, '#dfe5ea'], [0.26, '#ffffff'], [0.52, '#f1f3f5'], [0.8, '#c4cbd4'], [1, '#8a93a0']];
  var FOAM = [[0, '#a8622e'], [0.07, '#d98f52'], [0.26, '#f2b47c'], [0.52, '#e29a5c'], [0.8, '#b06a34'], [1, '#7a4220']];
  var DARK = [[0, '#2b2d31'], [0.25, '#5a5e65'], [0.55, '#3a3d42'], [1, '#18191c']];
  var GREY = [[0, '#6d737b'], [0.26, '#b9bec4'], [0.6, '#8b9198'], [1, '#4b5056']];
  var NOZ = [[0, '#3c3432'], [0.3, '#8a6a58'], [0.55, '#5a4a44'], [1, '#1e1a1a']];

  function buildCore() {
    var w = CW * RS, h = (LEN + 0.2) * RS, c = U.canvas(w, h), x = c.getContext('2d');
    var cx = w / 2, r = 2.0 * RS, rr = U.rng(3);
    function Y(m) { return h - m * RS; }
    /* ノズル */
    x.fillStyle = cyl(x, cx - 0.95 * RS, cx + 0.95 * RS, NOZ);
    x.beginPath(); x.moveTo(cx - 0.95 * RS, Y(0)); x.quadraticCurveTo(cx - 0.62 * RS, Y(1.6), cx - 0.5 * RS, Y(3.1));
    x.lineTo(cx + 0.5 * RS, Y(3.1)); x.quadraticCurveTo(cx + 0.62 * RS, Y(1.6), cx + 0.95 * RS, Y(0)); x.closePath(); x.fill();
    /* 尾部 */
    x.fillStyle = cyl(x, cx - r, cx + r, DARK); x.fillRect(cx - r, Y(5.2), 2 * r, 2.2 * RS);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(cx - r, Y(5.2), 2 * r, 0.15 * RS);
    /* 1段目（断熱材の色） */
    x.fillStyle = cyl(x, cx - r, cx + r, FOAM); x.fillRect(cx - r, Y(38), 2 * r, 32.8 * RS);
    /* 断熱材のむら */
    for (var i = 0; i < 260; i++) {
      var px = cx + (rr() * 2 - 1) * r * 0.95, py = Y(5.4 + rr() * 32.4);
      x.fillStyle = rr() < 0.5 ? 'rgba(255,220,180,0.10)' : 'rgba(110,50,20,0.10)';
      x.beginPath(); x.ellipse(px, py, (0.2 + rr() * 0.5) * RS, (0.1 + rr() * 0.3) * RS, 0, 0, TAU); x.fill();
    }
    /* タンクの境目の輪 */
    x.fillStyle = 'rgba(80,40,18,0.35)';
    [5.4, 14.8, 24.2, 25.8, 37.6].forEach(function (m) { x.fillRect(cx - r, Y(m) - 0.08 * RS, 2 * r, 0.16 * RS); });
    x.fillStyle = cyl(x, cx - r, cx + r, [[0, '#7a4a2a'], [0.3, '#c9926a'], [0.7, '#9a6440'], [1, '#5a3218']]);
    x.fillRect(cx - r, Y(25.8), 2 * r, 1.6 * RS);
    /* 配線の通り道（でっぱり） */
    var tx = cx + r * 0.42;
    x.fillStyle = 'rgba(120,60,24,0.55)'; x.fillRect(tx, Y(37.4), 0.38 * RS, 31.8 * RS);
    x.fillStyle = 'rgba(255,215,170,0.35)'; x.fillRect(tx, Y(37.4), 0.08 * RS, 31.8 * RS);
    /* 霜：タンクの下の方に細い筋と、継ぎ目に沿った白い帯（控えめに） */
    for (var j = 0; j < 46; j++) {
      var fy = rr() < 0.6 ? 26.4 + rr() * 3.5 : 5.8 + rr() * 3.2;
      var fx = cx + (rr() * 2 - 1) * r * 0.85;
      x.fillStyle = 'rgba(246,249,252,' + (0.1 + rr() * 0.16).toFixed(2) + ')';
      x.fillRect(fx, Y(fy + 0.6 + rr() * 2.4), (0.06 + rr() * 0.14) * RS, (0.6 + rr() * 2.4) * RS);
    }
    var fb = x.createLinearGradient(0, Y(27.6), 0, Y(25.8));
    fb.addColorStop(0, 'rgba(246,249,252,0)'); fb.addColorStop(1, 'rgba(246,249,252,0.32)');
    x.fillStyle = fb; x.fillRect(cx - r, Y(27.6), 2 * r, 1.8 * RS);
    fb = x.createLinearGradient(0, Y(7.6), 0, Y(5.6));
    fb.addColorStop(0, 'rgba(246,249,252,0)'); fb.addColorStop(1, 'rgba(246,249,252,0.28)');
    x.fillStyle = fb; x.fillRect(cx - r, Y(7.6), 2 * r, 2.0 * RS);
    /* 段間部（黒） */
    x.fillStyle = cyl(x, cx - r, cx + r, DARK); x.fillRect(cx - r, Y(41.6), 2 * r, 3.6 * RS);
    x.fillStyle = 'rgba(255,255,255,0.16)';
    for (var k = 0; k < 3; k++) x.fillRect(cx - r, Y(38.6 + k * 1.0), 2 * r, 0.06 * RS);
    /* 2段目 */
    x.fillStyle = cyl(x, cx - r, cx + r, WHITE); x.fillRect(cx - r, Y(44.6), 2 * r, 3.0 * RS);
    x.fillStyle = 'rgba(90,100,112,0.45)'; x.fillRect(cx - r, Y(43.2), 2 * r, 0.12 * RS);
    /* フェアリング（先のとがった覆い） */
    var fr = 2.05 * RS;
    x.fillStyle = cyl(x, cx - fr, cx + fr, WHITE);
    x.beginPath(); x.moveTo(cx - fr, Y(44.6)); x.lineTo(cx - fr, Y(51.4));
    x.bezierCurveTo(cx - fr, Y(54.6), cx - fr * 0.45, Y(56.8), cx, Y(LEN));
    x.bezierCurveTo(cx + fr * 0.45, Y(56.8), cx + fr, Y(54.6), cx + fr, Y(51.4));
    x.lineTo(cx + fr, Y(44.6)); x.closePath(); x.fill();
    x.fillStyle = 'rgba(80,90,104,0.35)'; x.fillRect(cx - 0.03 * RS, Y(56.3), 0.06 * RS, 11.6 * RS);
    x.fillRect(cx - fr, Y(44.75), 2 * fr, 0.1 * RS);
    /* 目じるしの黒い四角 */
    x.fillStyle = '#1d1f23';
    x.fillRect(cx - fr * 0.92, Y(46.6), 0.5 * RS, 0.8 * RS); x.fillRect(cx + fr * 0.4, Y(42.6), 0.5 * RS, 0.7 * RS);
    return c;
  }

  function buildSRB(side) {
    var w = SW * RS, h = (SLEN + 0.1) * RS, c = U.canvas(w, h), x = c.getContext('2d');
    var cx = w / 2, r = 1.25 * RS;
    function Y(m) { return h - m * RS; }
    /* ノズル（少し外向き） */
    x.save(); x.translate(cx, Y(2.4)); x.rotate(side * 0.06);
    x.fillStyle = cyl(x, -0.78 * RS, 0.78 * RS, NOZ);
    x.beginPath(); x.moveTo(-0.78 * RS, 1.8 * RS); x.quadraticCurveTo(-0.5 * RS, 0.8 * RS, -0.42 * RS, 0); x.lineTo(0.42 * RS, 0); x.quadraticCurveTo(0.5 * RS, 0.8 * RS, 0.78 * RS, 1.8 * RS); x.closePath(); x.fill();
    x.restore();
    /* 尾部 */
    x.fillStyle = cyl(x, cx - 1.3 * RS, cx + 1.3 * RS, GREY); x.fillRect(cx - 1.3 * RS, Y(3.7), 2.6 * RS, 1.3 * RS);
    /* 胴 */
    x.fillStyle = cyl(x, cx - r, cx + r, WHITE); x.fillRect(cx - r, Y(17.6), 2 * r, 14 * RS);
    x.fillStyle = 'rgba(90,100,112,0.3)';
    [6.5, 10.0, 13.5].forEach(function (m) { x.fillRect(cx - r, Y(m), 2 * r, 0.08 * RS); });
    /* 先 */
    x.fillStyle = cyl(x, cx - r, cx + r, WHITE);
    x.beginPath(); x.moveTo(cx - r, Y(17.6)); x.bezierCurveTo(cx - r, Y(19.4), cx - r * 0.4, Y(20.7), cx, Y(SLEN));
    x.bezierCurveTo(cx + r * 0.4, Y(20.7), cx + r, Y(19.4), cx + r, Y(17.6)); x.closePath(); x.fill();
    x.fillStyle = 'rgba(70,76,86,0.55)';
    x.beginPath(); x.moveTo(cx - r * 0.38, Y(20.4)); x.quadraticCurveTo(cx, Y(21.3), cx + r * 0.38, Y(20.4)); x.closePath(); x.fill();
    /* 取り付け金具（芯の側） */
    x.fillStyle = '#5c6168';
    var ix = side > 0 ? cx - r - 0.14 * RS : cx + r - 0.02 * RS;
    x.fillRect(ix, Y(5.4), 0.16 * RS, 0.7 * RS); x.fillRect(ix, Y(16.6), 0.16 * RS, 0.7 * RS);
    return c;
  }

  /* ---------- 飛び方（決まった筋書き。起動時に表にしておく） ---------- */
  var DT = 1 / 30, TMAX = 140, TR = [];
  R.T_CLOUD = 19.5; R.T_SEP = 27; R.T_BURN = 25.2;
  var HEAD = 55 * DEG;
  function accel(t) {
    if (t < R.T_BURN) return 2.4 + 17 * U.smooth(0, 22, t);
    if (t < R.T_SEP) return U.lerp(19.4, 7, U.smooth(R.T_BURN, R.T_SEP, t));
    return 9 + 26 * U.smooth(R.T_SEP, R.T_SEP + 22, t);
  }
  function gamma(t) {
    if (t < 5.5) return 90 * DEG;
    return (90 - 62 * (1 - Math.exp(-(t - 5.5) / 24))) * DEG;
  }
  function buildTraj() {
    var x = 0, y = 0, z = 0, v = 0;
    for (var t = 0; t <= TMAX + DT; t += DT) {
      var ga = gamma(t), cg = Math.cos(ga);
      var dx = Math.sin(HEAD) * cg, dy = Math.sin(ga), dz = Math.cos(HEAD) * cg;
      TR.push([x, y, z, dx, dy, dz, v]);
      v += accel(t) * DT;
      x += dx * v * DT; y += dy * v * DT; z += dz * v * DT;
    }
  }
  /* 時刻 t のノズル出口の位置と向き（発射台の上からの相対） */
  R.sample = function (t, o) {
    var f = U.clamp(t, 0, TMAX) / DT, i = Math.floor(f), k = f - i;
    if (i >= TR.length - 1) { i = TR.length - 2; k = 1; }
    var a = TR[i], b = TR[i + 1];
    for (var j = 0; j < 7; j++) o[j] = a[j] + (b[j] - a[j]) * k;
    return o;
  };
  var S0 = [0, 0, 0, 0, 0, 0, 0];
  /* 世界座標でのノズル出口 */
  R.worldBase = function (o) {
    var s = this.state === 'flight' ? R.sample(this.tf, S0) : null;
    o.x = RK.pad.mlX + (s ? s[0] : 0); o.y = RK.pad.DECK + 0.3 + (s ? s[1] : 0); o.z = RK.PAD_Z + (s ? s[2] : 0);
    o.dx = s ? s[3] : 0; o.dy = s ? s[4] : 1; o.dz = s ? s[5] : 0; o.v = s ? s[6] : 0;
    return o;
  };

  R.init = function () {
    coreImg = buildCore(); srbImg = [buildSRB(-1), buildSRB(1)];
    buildTraj();
    /* 通りぬける雲は T_CLOUD のころの位置に */
    var s = R.sample(R.T_CLOUD, [0, 0, 0, 0, 0, 0, 0]);
    RK.sky.placePass(s[0] + 30, s[1] + RK.pad.DECK - 70, s[2] + RK.PAD_Z + 20);
  };
  R.reset = function () {
    this.state = 'pad'; this.tf = 0; this.srbOn = true; this.main = 0; this.srb = 0; this.seps = null; this.frost = 1;
  };

  /* ---------- 炎 ---------- */
  /* 長さ L・太さ W（m）の炎を、ノズルから下向きに。k は明るさ */
  function plume(ctx, L, W0, Wm, k, kind, t) {
    var fl = 1 + 0.05 * Math.sin(t * 53) + 0.04 * Math.sin(t * 31.7 + 1);
    L *= fl;
    function shape(l, w0, wm) {
      ctx.beginPath(); ctx.moveTo(-w0 / 2, 0);
      ctx.bezierCurveTo(-wm / 2, l * 0.25, -wm * 0.45, l * 0.6, 0, l);
      ctx.bezierCurveTo(wm * 0.45, l * 0.6, wm / 2, l * 0.25, w0 / 2, 0); ctx.closePath();
    }
    var gr;
    if (kind === 'srb') {
      /* 固体の炎は光る粉で不透明：明るい空でも白く飛ばないよう、下地を塗ってから光を足す */
      var op = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'source-over';
      gr = ctx.createLinearGradient(0, 0, 0, L * 0.62);
      gr.addColorStop(0, 'rgba(255,238,175,' + (0.95 * k).toFixed(3) + ')'); gr.addColorStop(0.45, 'rgba(255,196,96,' + (0.8 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(250,150,60,0)');
      ctx.fillStyle = gr; shape(L * 0.62, W0 * 1.05, Wm * 0.85); ctx.fill();
      ctx.globalCompositeOperation = op;
      gr = ctx.createLinearGradient(0, 0, 0, L);
      gr.addColorStop(0, 'rgba(255,170,90,' + (0.5 * k).toFixed(3) + ')'); gr.addColorStop(0.5, 'rgba(255,120,40,' + (0.45 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = gr; shape(L, W0 * 1.2, Wm * 1.5); ctx.fill();
      gr = ctx.createLinearGradient(0, 0, 0, L * 0.7);
      gr.addColorStop(0, 'rgba(255,225,160,' + (0.8 * k).toFixed(3) + ')'); gr.addColorStop(0.6, 'rgba(255,190,100,' + (0.6 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = gr; shape(L * 0.7, W0, Wm); ctx.fill();
      gr = ctx.createLinearGradient(0, 0, 0, L * 0.35);
      gr.addColorStop(0, 'rgba(255,255,250,' + k.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = gr; shape(L * 0.35, W0 * 0.9, Wm * 0.55); ctx.fill();
    } else {
      /* 液体の主エンジン：すきとおった炎と衝撃波のひし形 */
      gr = ctx.createLinearGradient(0, 0, 0, L);
      gr.addColorStop(0, 'rgba(255,200,170,' + (0.55 * k).toFixed(3) + ')'); gr.addColorStop(0.4, 'rgba(255,140,120,' + (0.25 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(200,120,160,0)');
      ctx.fillStyle = gr; shape(L, W0, Wm); ctx.fill();
      gr = ctx.createLinearGradient(0, 0, 0, L * 0.45);
      gr.addColorStop(0, 'rgba(230,240,255,' + (0.95 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(180,200,255,0)');
      ctx.fillStyle = gr; shape(L * 0.45, W0 * 0.85, Wm * 0.45); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,230,' + (0.55 * k).toFixed(3) + ')';
      for (var i = 1; i <= 4; i++) {
        var yy = L * 0.09 * i * (1 + i * 0.12), ww = W0 * (0.5 - i * 0.07);
        ctx.beginPath(); ctx.ellipse(0, yy, ww * 0.5, ww * 0.35, 0, 0, TAU); ctx.fill();
      }
    }
  }

  /* ロケットの絵をローカル座標（m、ノズル出口が原点、上が -y）で */
  function drawBody(ctx, withSrb) {
    ctx.drawImage(coreImg, -CW / 2, -(LEN + 0.2), CW, LEN + 0.2);
    if (withSrb) {
      ctx.drawImage(srbImg[0], -SX - SW / 2, -SB - SLEN - 0.1, SW, SLEN + 0.1);
      ctx.drawImage(srbImg[1], SX - SW / 2, -SB - SLEN - 0.1, SW, SLEN + 0.1);
    }
  }
  /* 炎（ローカル座標で、'lighter' で重ねる） */
  function drawFlames(ctx, t, alt) {
    var spread = 1 + Math.min(2.5, alt / 2500);
    var onPad = alt < 30;
    if (R.main > 0.01) plume(ctx, (onPad ? 12 : 34) * spread, 1.8, 3.4 * spread, R.main, 'core', t);
    if (R.srb > 0.01 && R.srbOn) {
      var L = (onPad ? 16 : 52 + Math.min(60, alt / 25)) * spread * (0.5 + 0.5 * R.srb);
      ctx.save(); ctx.translate(-SX, -SB);
      plume(ctx, L, 1.5, 4.2 * spread, R.srb, 'srb', t); ctx.restore();
      ctx.save(); ctx.translate(SX, -SB);
      plume(ctx, L, 1.5, 4.2 * spread, R.srb, 'srb', t + 0.37); ctx.restore();
    }
  }

  /* 弁から吹き出す白いすじ（粒のつなぎ目をなめらかに） */
  function jet(ctx, x, y, dir, L, k, t, ph) {
    L *= 1 + 0.12 * Math.sin(t * 6.3 + ph) + 0.06 * Math.sin(t * 11.1 + ph * 2);
    var g = ctx.createLinearGradient(x, -y, x + dir * L, -y + L * 0.3);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.8 * k).toFixed(3) + ')');
    g.addColorStop(0.5, 'rgba(250,252,255,' + (0.4 * k).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(245,248,252,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x, -y - 0.3);
    ctx.quadraticCurveTo(x + dir * L * 0.5, -y - 0.5 - L * 0.1, x + dir * L, -y - L * 0.08);
    ctx.lineTo(x + dir * L, -y + L * 0.42);
    ctx.quadraticCurveTo(x + dir * L * 0.45, -y + L * 0.16, x, -y + 0.3);
    ctx.closePath(); ctx.fill();
  }
  /* 発射台の上（発射台の変換の中で呼ぶ） */
  R.drawOnPad = function (ctx, mx) {
    if (R.state !== 'pad') return;
    ctx.save(); ctx.translate(mx, -(RK.pad.DECK + 0.3));
    drawBody(ctx, true);
    var k = Math.min(1, (RK.game.steamK || 0) / 2.2), t = RK.time;
    if (k > 0.02) {
      jet(ctx, 2.0, 36.6, 1, 7 + 3 * k, k, t, 0);
      jet(ctx, -2.0, 25.5, -1, 5 + 2.5 * k, k * 0.85, t, 1.7);
      jet(ctx, -2.0, 43.4, -1, 4 + 2 * k, k * 0.7, t, 3.1);
    }
    ctx.restore();
  };
  R.drawPadFlames = function (ctx) {
    if (R.state !== 'pad' || (R.main < 0.01 && R.srb < 0.01)) return;
    var Q = {}; RK.pad.begin(ctx);
    ctx.translate(RK.pad.mlX, -(RK.pad.DECK + 0.3));
    ctx.globalCompositeOperation = 'lighter';
    drawFlames(ctx, RK.time, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  };

  /* 飛んでいるときの画面上の位置・向き・大きさ */
  var B = {}, PB = {}, PN = {};
  R.screen = function (o) {
    R.worldBase(B);
    cam.proj(B.x, B.y, B.z, PB);
    cam.proj(B.x + B.dx * LEN, B.y + B.dy * LEN, B.z + B.dz * LEN, PN);
    var vx = PN.x - PB.x, vy = PN.y - PB.y, l = Math.sqrt(vx * vx + vy * vy) || 1e-6;
    /* 横幅は距離で、長さは見かけ（向こうへ飛ぶと短く見える）を少しだけ */
    o.x = PB.x; o.y = PB.y; o.ang = Math.atan2(vx, -vy); o.k = PB.s; o.kl = Math.max(l / LEN, PB.s * 0.8); o.z = PB.z;
    o.cx = (PB.x + PN.x) / 2; o.cy = (PB.y + PN.y) / 2; o.alt = B.y; o.dist = Math.sqrt((B.x) * (B.x) + (B.y - RK.EYE) * (B.y - RK.EYE) + B.z * B.z);
    o.wx = B.x; o.wy = B.y; o.wz = B.z; o.dx = B.dx; o.dy = B.dy; o.dz = B.dz; o.v = B.v;
    return o;
  };
  var SC = {};
  R.drawFlight = function (ctx, drawWhat) {
    if (R.state !== 'flight') return;
    var o = R.screen(SC), d = V.dpr, t = RK.time;
    if (o.z <= 1) return;
    var big = o.kl * LEN;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    /* 雲の中では見えない */
    var hide = Math.max(RK.sky.inPass(o.wx + o.dx * 28, o.wy + o.dy * 28, o.wz + o.dz * 28), RK.sky.inPass(o.wx + o.dx * 50, o.wy + o.dy * 50, o.wz + o.dz * 50) * 0.7);
    hide = Math.min(1, hide * 1.8);
    if (drawWhat !== 'flame') {
      if (big > 3 && hide < 0.98) {
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.ang); ctx.scale(o.k, o.kl);
        ctx.globalAlpha = 1 - hide;
        drawBody(ctx, R.srbOn);
        ctx.globalAlpha = 1;
        ctx.restore();
      }
      drawSeps(ctx, o, false);
      return;
    }
    /* 炎と光 */
    ctx.globalCompositeOperation = 'lighter';
    var hideF = Math.min(1, 1.8 * RK.sky.inPass(o.wx - o.dx * 10, o.wy - o.dy * 10, o.wz - o.dz * 10));
    if (big > 6 && hideF < 0.95) {
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.ang); ctx.scale(o.k, o.kl);
      ctx.globalAlpha = 1 - hideF;
      drawFlames(ctx, t, o.alt);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    drawSeps(ctx, o, true);
    /* 遠くからは光の点 */
    var lum = Math.max(R.main * 0.55, R.srbOn ? R.srb : 0);
    if (lum > 0.01) {
      var night = RK.sky.env.night;
      var Rg = Math.max(5, Math.min(260, o.k * (50 + 40 * night))) * (R.srbOn ? 1 : 0.6);
      var gx = o.x - Math.sin(o.ang) * o.k * 10, gy = o.y + Math.cos(o.ang) * o.k * 10;
      ctx.globalAlpha = Math.min(1, lum) * (big > 6 ? 0.12 + 0.78 * night : 1) * (1 - 0.8 * hideF);
      ctx.drawImage(RK.spr.glows.fire, gx - Rg, gy - Rg, Rg * 2, Rg * 2);
      if (big <= 6) { ctx.globalAlpha = Math.min(1, lum); var r2 = Math.max(2.2, Rg * 0.35); ctx.drawImage(RK.spr.glows.white, gx - r2, gy - r2, r2 * 2, r2 * 2); }
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 補助ロケットの切り離し ---------- */
  R.separate = function () {
    this.srbOn = false;
    this.seps = { t: 0 };
  };
  function drawSeps(ctx, o, flame) {
    var sp = R.seps; if (!sp || sp.t > 9) return;
    var ts = sp.t;
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.ang); ctx.scale(o.k, o.kl);
    for (var k = -1; k <= 1; k += 2) {
      var lx = k * (SX + 1.6 * ts + 0.9 * ts * ts), ly = -(0.5 * 16 * ts * ts + 2 * ts);
      var rot = k * (0.22 * ts + 0.05 * ts * ts);
      ctx.save(); ctx.translate(lx, -ly - SB - SLEN * 0.45); ctx.rotate(rot);
      if (!flame) {
        ctx.drawImage(srbImg[k < 0 ? 0 : 1], -SW / 2, -SLEN * 0.55, SW, SLEN + 0.1);
      } else if (ts < 1.2) {
        /* 分離用の小さなロケットの光 */
        var a = 1 - ts / 1.2;
        ctx.globalAlpha = a;
        var gw = 6;
        ctx.drawImage(RK.spr.glows.fire, -gw, -SLEN * 0.5 - gw, gw * 2, gw * 2);
        ctx.drawImage(RK.spr.glows.fire, -gw, SLEN * 0.4 - gw, gw * 2, gw * 2);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
    ctx.restore();
  }

  R.update = function (dt) {
    if (this.seps) this.seps.t += dt;
  };
})(window);
