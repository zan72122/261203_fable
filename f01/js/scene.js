/* はなび — 夜の川辺の景色（空・山・対岸の灯・水面・手前の土手と打ち上げ筒・煙） */
(function () {
  'use strict';
  var HB = window.HB, TAU = HB.TAU, clamp = HB.clamp, css = HB.css;
  var SC = HB.scene = {};

  var L = null;
  var bg = null, fg = null, fgLit = null, tint = null, tintCtx = null, smokeSpr = null, smokeTint = null, smokeTintCtx = null;
  var fgY0 = 0, fgH = 0;
  var twinkles = [];
  var puffs = [];

  function makeRidge(rnd) {
    var a = [];
    for (var i = 0; i < 64; i++) a.push(rnd());
    return function (x) {
      var s = 0, amp = 1, f = 4, norm = 0;
      for (var o = 0; o < 4; o++) {
        var p = x * f + o * 7.3;
        var i0 = Math.floor(p), fr = p - i0;
        var v0 = a[(i0 * 13 + o * 5) & 63], v1 = a[((i0 + 1) * 13 + o * 5) & 63];
        var u = fr * fr * (3 - 2 * fr);
        s += (v0 + (v1 - v0) * u) * amp;
        norm += amp; amp *= 0.5; f *= 2.1;
      }
      return s / norm;
    };
  }

  function bankY(x) {
    var U = L.U;
    return L.bankTop + Math.sin(x * 0.0041 / U + 1.0) * 4 * U + Math.sin(x * 0.0137 / U) * 2 * U;
  }
  SC.bankY = bankY;

  /* ---------------- 背景（1回だけ描いて毎フレーム貼る） ---------------- */
  function buildBg() {
    var W = L.W, H = L.H, S = L.S, U = L.U, hz = L.horizon;
    bg = HB.canvas(W * S, H * S);
    var g = bg.getContext('2d', { alpha: false });
    g.scale(S, S);
    var rnd = HB.rng(20261203);

    /* 夜空 */
    var grd = g.createLinearGradient(0, 0, 0, hz);
    grd.addColorStop(0, '#01020a');
    grd.addColorStop(0.45, '#030616');
    grd.addColorStop(0.82, '#070d24');
    grd.addColorStop(1, '#101733');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, hz + 2);
    /* 地平線近くの、町あかりのもや */
    var hzg = g.createLinearGradient(0, hz - H * 0.2, 0, hz);
    hzg.addColorStop(0, 'rgba(60,44,70,0)');
    hzg.addColorStop(1, 'rgba(78,54,72,0.26)');
    g.fillStyle = hzg;
    g.fillRect(0, hz - H * 0.2, W, H * 0.2);

    /* 暗いグラデーションに出る縞（バンディング）を、ごく細かいざらつきで散らす */
    var nz = HB.canvas(96, 96), ng = nz.getContext('2d'), nd = ng.createImageData(96, 96);
    for (var q = 0; q < nd.data.length; q += 4) {
      var v = rnd() < 0.5 ? 0 : 255;
      nd.data[q] = nd.data[q + 1] = nd.data[q + 2] = v; nd.data[q + 3] = 5 + rnd() * 5;
    }
    ng.putImageData(nd, 0, 0);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = g.createPattern(nz, 'repeat');
    g.fillRect(0, 0, bg.width, Math.ceil((hz + 2) * S));
    g.restore();

    /* 星 */
    twinkles = [];
    var nStars = Math.round(280 * (W * H) / (1194 * 834));
    for (var i = 0; i < nStars; i++) {
      var sx = rnd() * W, sy = Math.pow(rnd(), 1.35) * hz * 0.93;
      var m = rnd();
      var r = (0.35 + m * m * 0.9) * U;
      var al = 0.2 + rnd() * 0.6;
      var tone = rnd();
      var col = tone < 0.15 ? [255, 226, 200] : (tone < 0.35 ? [200, 216, 255] : [236, 240, 255]);
      /* 地平線に近いほど大気でかすむ */
      al *= 1 - 0.7 * Math.pow(sy / hz, 3);
      g.fillStyle = css(col, al);
      g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
      if (m > 0.86) {
        g.fillStyle = css(col, al * 0.18);
        g.beginPath(); g.arc(sx, sy, r * 2.6, 0, TAU); g.fill();
        if (twinkles.length < 40) twinkles.push({ x: sx, y: sy, r: r * 1.05, ph: rnd() * TAU, sp: 0.8 + rnd() * 2.4, c: col });
      }
    }

    /* 遠くの山なみ（2層、遠いほど淡い） */
    var ridgeA = makeRidge(rnd), ridgeB = makeRidge(rnd);
    function ridge(fn, base, amp, color) {
      g.beginPath(); g.moveTo(0, hz + 2);
      for (var x = 0; x <= W; x += 4) g.lineTo(x, hz - (base + amp * fn(x / W * 1.6)) * H);
      g.lineTo(W, hz + 2); g.closePath();
      g.fillStyle = color; g.fill();
    }
    ridge(ridgeA, 0.03, 0.075, '#0a1027');
    ridge(ridgeB, 0.008, 0.04, '#060a1a');

    /* 水面 */
    var wg = g.createLinearGradient(0, hz, 0, H);
    wg.addColorStop(0, '#0c1330');
    wg.addColorStop(0.25, '#080d22');
    wg.addColorStop(1, '#03050d');
    g.fillStyle = wg;
    g.fillRect(0, hz, W, H - hz);

    /* 対岸の灯と、その映りこみ */
    var nL = Math.round(34 * W / 1194);
    for (i = 0; i < nL; i++) {
      var cl = rnd() < 0.55 ? (rnd() < 0.5 ? 0.08 + rnd() * 0.26 : 0.62 + rnd() * 0.3) : rnd();
      var lx = cl * W, ly = hz - (1 + rnd() * 5) * U;
      var warm = rnd() < 0.75;
      var lc = warm ? [255, 214 - rnd() * 30, 150 - rnd() * 40] : [200, 225, 255];
      var lr = (0.7 + rnd() * 0.8) * U, la = 0.5 + rnd() * 0.45;
      var gl = g.createRadialGradient(lx, ly, 0, lx, ly, lr * 6);
      gl.addColorStop(0, css(lc, 0.3 * la)); gl.addColorStop(1, css(lc, 0));
      g.fillStyle = gl; g.fillRect(lx - lr * 6, ly - lr * 6, lr * 12, lr * 12);
      g.fillStyle = css(lc, la);
      g.beginPath(); g.arc(lx, ly, lr, 0, TAU); g.fill();
      var len = (16 + rnd() * 34) * U;
      var rg = g.createLinearGradient(0, hz, 0, hz + len);
      rg.addColorStop(0, css(lc, 0.3 * la)); rg.addColorStop(1, css(lc, 0));
      g.fillStyle = rg;
      g.fillRect(lx - lr * 0.9, hz + 1, lr * 1.8, len);
    }
    /* 岸の線 */
    g.fillStyle = '#04060e';
    g.fillRect(0, hz - 1.2 * U, W, 2.4 * U);

    /* さざ波（映りこみを横に切る暗い筋と、かすかな明るい筋） */
    var nR = Math.round(170 * W / 1194);
    for (i = 0; i < nR; i++) {
      var ry = hz + 2 * U + Math.pow(rnd(), 1.4) * (H - hz);
      var dep = (ry - hz) / (H - hz);
      var rl = (14 + rnd() * 70) * U * (0.5 + dep);
      var rx = rnd() * W;
      g.fillStyle = i % 3 === 0 ? 'rgba(130,150,200,' + (0.03 + 0.05 * rnd()).toFixed(3) + ')' : 'rgba(2,4,10,' + (0.35 + 0.3 * rnd()).toFixed(3) + ')';
      g.fillRect(rx, ry, rl, (0.6 + dep * 1.2) * U);
    }
  }

  /* ---------------- 手前（土手・草・打ち上げ筒）。lit=true は花火に照らされた版 ---------------- */
  function buildFg(lit) {
    var W = L.W, H = L.H, S = L.S, U = L.U;
    var c = HB.canvas(W * S, fgH * S);
    var g = c.getContext('2d');
    g.scale(S, S);
    g.translate(0, -fgY0);
    if (lit) { g.fillStyle = '#000'; g.fillRect(0, fgY0, W, fgH); }
    var rnd = HB.rng(777);
    var x, i;

    /* 筒を束ねる木枠 */
    var tb = L.tubes;
    var x0 = tb[0].x - tb[0].w * 0.5 - 16 * U, x1 = tb[2].x + tb[2].w * 0.5 + 16 * U;
    var beamY = L.bankTop - 30 * U;
    g.fillStyle = lit ? '#4c463f' : '#07070c';
    g.fillRect(x0, beamY, x1 - x0, 8 * U);
    g.fillRect(x0 + 2 * U, beamY - 4 * U, 7 * U, 44 * U);
    g.fillRect(x1 - 9 * U, beamY - 4 * U, 7 * U, 44 * U);
    if (lit) { g.fillStyle = '#8a8177'; g.fillRect(x0, beamY, x1 - x0, 1.6 * U); }

    /* 筒 */
    for (i = 0; i < tb.length; i++) {
      var t = tb[i], hw = t.w * 0.5, ry = t.w * 0.17;
      var body = g.createLinearGradient(t.x - hw, 0, t.x + hw, 0);
      if (lit) {
        body.addColorStop(0, '#15151a'); body.addColorStop(0.3, '#8d8d99');
        body.addColorStop(0.5, '#b4b4c2'); body.addColorStop(0.8, '#4c4c57'); body.addColorStop(1, '#101014');
      } else {
        body.addColorStop(0, '#07080d'); body.addColorStop(0.35, '#161823');
        body.addColorStop(0.55, '#1b1d2a'); body.addColorStop(1, '#06070b');
      }
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(t.x - hw, t.top);
      g.lineTo(t.x - hw, L.bankTop + 16 * U);
      g.lineTo(t.x + hw, L.bankTop + 16 * U);
      g.lineTo(t.x + hw, t.top);
      g.ellipse(t.x, t.top, hw, ry, 0, 0, Math.PI, true);
      g.closePath(); g.fill();
      if (lit) {
        /* 上から照らされるので、下へ行くほど暗い */
        var sh = g.createLinearGradient(0, t.top, 0, L.bankTop + 10 * U);
        sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.78)');
        g.fillStyle = sh; g.fillRect(t.x - hw, t.top - ry, t.w, t.h + 30 * U);
      }
      /* たが */
      g.strokeStyle = lit ? 'rgba(210,210,225,0.55)' : 'rgba(40,42,60,0.9)';
      g.lineWidth = 2.2 * U;
      for (var k = 0; k < 2; k++) {
        var by = t.top + t.h * (k === 0 ? 0.26 : 0.7);
        g.beginPath(); g.ellipse(t.x, by, hw, ry, 0, 0.02, Math.PI - 0.02); g.stroke();
      }
      /* 口 */
      g.beginPath(); g.ellipse(t.x, t.top, hw, ry, 0, 0, TAU);
      g.fillStyle = lit ? '#d9d9e6' : '#262838'; g.fill();
      g.beginPath(); g.ellipse(t.x, t.top + 0.6 * U, hw - 3.2 * U, ry - 2 * U, 0, 0, TAU);
      g.fillStyle = '#000'; g.fill();
    }

    /* 土手 */
    g.beginPath(); g.moveTo(0, H + 2);
    for (x = 0; x <= W + 6; x += 6) g.lineTo(x, bankY(x));
    g.lineTo(W, H + 2); g.closePath();
    if (lit) {
      var bgd = g.createLinearGradient(0, L.bankTop - 6 * U, 0, L.bankTop + 46 * U);
      bgd.addColorStop(0, '#56664a'); bgd.addColorStop(0.35, '#2a3326'); bgd.addColorStop(1, '#000000');
      g.fillStyle = bgd;
    } else {
      var bgu = g.createLinearGradient(0, L.bankTop, 0, H);
      bgu.addColorStop(0, '#04060b'); bgu.addColorStop(1, '#010103');
      g.fillStyle = bgu;
    }
    g.fill();

    /* 草 */
    var nG = Math.round(520 * W / 1194);
    g.lineCap = 'round';
    for (i = 0; i < nG; i++) {
      x = rnd() * W;
      var gy = bankY(x) + 3 * U, gh = (5 + rnd() * 13) * U, lean = (rnd() - 0.5) * 12 * U;
      var shade = rnd();
      if (lit) g.strokeStyle = 'rgb(' + ((70 + shade * 50) | 0) + ',' + ((105 + shade * 55) | 0) + ',' + ((60 + shade * 30) | 0) + ')';
      else g.strokeStyle = 'rgb(' + ((3 + shade * 4) | 0) + ',' + ((6 + shade * 5) | 0) + ',' + ((8 + shade * 5) | 0) + ')';
      g.lineWidth = (0.9 + rnd() * 0.9) * U;
      g.beginPath(); g.moveTo(x, gy);
      g.quadraticCurveTo(x + lean * 0.2, gy - gh * 0.6, x + lean, gy - gh);
      g.stroke();
    }
    drawDecor(g, lit);
    return c;
  }

  /* ---------------- 土手の花畑（打ち上げた花の色の花が、ひとつずつ咲いていく。保存） ---------------- */
  var FLC = [[255, 120, 180], [255, 226, 96], [110, 220, 255], [255, 96, 80], [100, 230, 130], [190, 130, 255], [255, 200, 110]];
  var FL_MAX = 400;
  function flowerAt(i) {
    var r = HB.rng(i * 2654435761 + 99), W = L.W, U = L.U;
    var x = 8 * U + r() * (W - 16 * U), depth = r();
    return { x: x, y: bankY(x) + (4 + depth * depth * 44) * U, s: (0.8 + depth * 0.7) * U, kind: (r() * 3) | 0, rot: r() * TAU, h: (5 + r() * 7) * U };
  }
  function drawFlower(g, i, fam, lit) {
    var f = flowerAt(i), col = FLC[fam] || FLC[6], s = f.s, k;
    var c = lit ? col : [col[0] * 0.42 + 6, col[1] * 0.42 + 8, col[2] * 0.42 + 14];
    g.strokeStyle = lit ? 'rgb(70,120,70)' : 'rgb(8,14,14)';
    g.lineWidth = 0.9 * s;
    g.beginPath(); g.moveTo(f.x, f.y + f.h * 0.6); g.quadraticCurveTo(f.x + 1.5 * s, f.y + f.h * 0.3, f.x, f.y); g.stroke();
    g.fillStyle = css(c);
    if (f.kind === 0) {
      for (k = 0; k < 5; k++) { var a = f.rot + k / 5 * TAU; g.beginPath(); g.arc(f.x + Math.cos(a) * 1.9 * s, f.y + Math.sin(a) * 1.9 * s, 1.55 * s, 0, TAU); g.fill(); }
      g.fillStyle = lit ? 'rgb(255,240,170)' : 'rgb(30,30,24)';
      g.beginPath(); g.arc(f.x, f.y, 1.1 * s, 0, TAU); g.fill();
    } else if (f.kind === 1) {
      g.beginPath(); g.moveTo(f.x - 2.4 * s, f.y - 2.6 * s); g.lineTo(f.x - 1.2 * s, f.y - 1.2 * s); g.lineTo(f.x, f.y - 2.8 * s);
      g.lineTo(f.x + 1.2 * s, f.y - 1.2 * s); g.lineTo(f.x + 2.4 * s, f.y - 2.6 * s); g.quadraticCurveTo(f.x + 2.4 * s, f.y + 1.2 * s, f.x, f.y + 1.2 * s);
      g.quadraticCurveTo(f.x - 2.4 * s, f.y + 1.2 * s, f.x - 2.4 * s, f.y - 2.6 * s); g.fill();
    } else {
      for (k = 0; k < 3; k++) { g.beginPath(); g.arc(f.x + (k - 1) * 1.7 * s, f.y - (k === 1 ? 1.3 : 0) * s, 1.5 * s, 0, TAU); g.fill(); }
    }
  }
  function drawDecor(g, lit) {
    var S0 = HB.save ? HB.save.S : null;
    if (!S0) return;
    var U = L.U, i, miles = S0.miles | 0;
    if (miles >= 2) drawPath(g, lit);
    if (miles >= 3) drawBench(g, lit);
    var str = S0.flowers || '';
    for (i = 0; i < str.length && i < FL_MAX; i++) drawFlower(g, i, +str.charAt(i), lit);
  }
  /* 花が100本をこえると、土手に小道ができる */
  function drawPath(g, lit) {
    var U = L.U, rnd = HB.rng(5150), x0 = L.tubes[0].x - L.tubes[0].w - 30 * U;
    for (var i = 0; i < 22; i++) {
      var u = i / 21, x = 10 * U + (x0 - 10 * U) * u, y = bankY(x) + (34 - 20 * Math.sin(u * Math.PI)) * U * 0.9 + rnd() * 3 * U;
      g.fillStyle = lit ? 'rgb(' + ((120 + rnd() * 30) | 0) + ',' + ((112 + rnd() * 20) | 0) + ',96)' : 'rgb(14,15,20)';
      g.beginPath(); g.ellipse(x, y, (5 + rnd() * 3) * U, (2 + rnd()) * U, 0, 0, TAU); g.fill();
    }
  }
  /* 花が300本をこえると、ベンチに座って見上げる人影が来る */
  function drawBench(g, lit) {
    var U = L.U, x = Math.max(60 * U, L.W * 0.07), y = bankY(x) + 2 * U;
    var dark = lit ? '#5a5560' : '#020308';
    g.fillStyle = dark;
    g.fillRect(x - 30 * U, y - 12 * U, 60 * U, 3 * U);
    g.fillRect(x - 27 * U, y - 12 * U, 2.5 * U, 13 * U); g.fillRect(x + 25 * U, y - 12 * U, 2.5 * U, 13 * U);
    g.fillRect(x - 30 * U, y - 22 * U, 60 * U, 2.4 * U);
    /* 大きい人と小さい人（後ろ姿、空を指さしている） */
    function person(px, sc, arm) {
      g.beginPath(); g.arc(px, y - (34 * sc + 13) * U, 6.2 * sc * U, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(px - 8 * sc * U, y - 12 * U); g.quadraticCurveTo(px - 9 * sc * U, y - (28 * sc + 12) * U, px, y - (28 * sc + 13) * U);
      g.quadraticCurveTo(px + 9 * sc * U, y - (28 * sc + 12) * U, px + 8 * sc * U, y - 12 * U); g.closePath(); g.fill();
      if (arm) { g.lineWidth = 3 * sc * U; g.strokeStyle = dark; g.lineCap = 'round'; g.beginPath(); g.moveTo(px + 4 * sc * U, y - (24 * sc + 12) * U); g.lineTo(px + 14 * sc * U, y - (40 * sc + 14) * U); g.stroke(); }
    }
    person(x - 10 * U, 1, false);
    person(x + 12 * U, 0.62, true);
    /* ちょうちんの明かり */
    var lx = x + 36 * U, ly = y - 26 * U;
    var gl = g.createRadialGradient(lx, ly, 0, lx, ly, 22 * U);
    gl.addColorStop(0, 'rgba(255,190,110,' + (lit ? 0.5 : 0.35) + ')'); gl.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = gl; g.fillRect(lx - 22 * U, ly - 22 * U, 44 * U, 44 * U);
    g.fillStyle = '#ffb870'; g.beginPath(); g.ellipse(lx, ly, 4 * U, 5.5 * U, 0, 0, TAU); g.fill();
    g.strokeStyle = dark; g.lineWidth = 1.2 * U; g.beginPath(); g.moveTo(lx, ly - 5.5 * U); g.lineTo(lx, y); g.stroke();
  }
  /* 新しく咲いた花を、手前の絵（暗い版・照らされた版）に描き足す */
  SC.addFlower = function (i, fam) {
    if (i >= FL_MAX || !fg) return;
    var cs = [fg, fgLit];
    for (var k = 0; k < 2; k++) {
      var g = cs[k].getContext('2d');
      g.setTransform(L.S, 0, 0, L.S, 0, -fgY0 * L.S);
      g.globalCompositeOperation = 'source-over';
      drawFlower(g, i, fam, k === 1);
    }
  };
  SC.flowerPos = function (i) { return flowerAt(i); };
  SC.rebuildFg = function () { HB.free(fg); HB.free(fgLit); fg = buildFg(false); fgLit = buildFg(true); };

  function buildSmokeSprite() {
    var n = 128;
    smokeSpr = HB.canvas(n, n);
    var g = smokeSpr.getContext('2d');
    var rnd = HB.rng(4242);
    for (var i = 0; i < 22; i++) {
      var a = rnd() * TAU, d = rnd() * n * 0.2;
      var x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d;
      var r = n * (0.18 + rnd() * 0.12);
      var gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.1)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.045)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, n, n);
    }
  }

  SC.build = function (layout) {
    L = layout;
    fgY0 = Math.floor(L.bankTop - L.tubes[2].h - 26 * L.U);
    fgH = L.H - fgY0;
    SC.fgY0 = fgY0;
    HB.free(bg); HB.free(fg); HB.free(fgLit); HB.free(tint);
    buildBg();
    fg = buildFg(false);
    fgLit = buildFg(true);
    tint = HB.canvas(fgLit.width / 2, fgLit.height / 2);
    tintCtx = tint.getContext('2d');
    if (!smokeSpr) { buildSmokeSprite(); smokeTint = HB.canvas(smokeSpr.width, smokeSpr.height); smokeTintCtx = smokeTint.getContext('2d'); }
  };

  /* ---------------- 毎フレーム ---------------- */
  SC.drawBack = function (ctx, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(L.S, 0, 0, L.S, 0, 0);
    /* 星のまたたき */
    for (var i = 0; i < twinkles.length; i++) {
      var s = twinkles[i];
      var a = 0.3 + 0.3 * Math.sin(time * s.sp + s.ph);
      if (a <= 0.02) continue;
      ctx.fillStyle = css(s.c, a);
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
  };

  /* 煙。暗いときはほとんど見えず、次の花火に照らされて浮かぶ */
  SC.puff = function (x, y, r, o) {
    if (puffs.length > 22) puffs.shift();
    o = o || {};
    puffs.push({
      x: x, y: y, r: r, gr: o.grow === undefined ? r * 0.35 : o.grow,
      vx: (o.vx || 0) + L.U * 5, vy: o.vy === undefined ? -3 * L.U : o.vy,
      age: 0, life: o.life || 9, a: o.a === undefined ? 1 : o.a, delay: o.delay || 0
    });
  };
  SC.updateSmoke = function (dt) {
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (p.age >= p.life) { puffs.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy *= (1 - 0.5 * dt);
      p.r += p.gr * dt / (1 + p.age * 0.6);
    }
  };
  /* 煙は自分では光らず、花火に照らされて初めて見える。にじみ用の低解像度キャンバスへ淡く重ねる */
  SC.smokeGlow = function (g, GS, light, mark) {
    if (!puffs.length) return;
    var lv = clamp(light.level * 1.1, 0, 1);
    if (lv < 0.03) return;
    smokeTintCtx.globalCompositeOperation = 'copy';
    smokeTintCtx.drawImage(smokeSpr, 0, 0);
    smokeTintCtx.globalCompositeOperation = 'source-atop';
    smokeTintCtx.fillStyle = css([150 + light.r * 105, 150 + light.g * 105, 160 + light.b * 95], 0.75);
    smokeTintCtx.fillRect(0, 0, smokeTint.width, smokeTint.height);
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      if (p.delay > 0) continue;
      var u = p.age / p.life;
      var env = (u < 0.12 ? u / 0.12 : 1) * (1 - u) * (1 - u);
      var a = p.a * env * lv;
      if (a < 0.03) continue;
      g.globalAlpha = a * 0.16;
      g.drawImage(smokeTint, (p.x - p.r) * GS, (p.y - p.r) * GS, p.r * 2 * GS, p.r * 2 * GS);
      mark(p.x - p.r * 0.7, p.y - p.r * 0.7); mark(p.x + p.r * 0.7, p.y + p.r * 0.7);
    }
    g.globalAlpha = 1;
  };

  /* 水面への映りこみ：にじんだ光のキャンバスを上下反転し、さざ波でゆらして重ねる */
  SC.drawReflection = function (ctx, src, GS, time) {
    var hz = L.horizon, U = L.U, W = L.W;
    var wh = L.bankTop + 8 * U - hz;
    var n = 26, sh = wh / n;
    var K = (hz * 0.92) / wh;           /* 空の高さ全体を水の帯に押しこむ */
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.62;
    for (var i = 0; i < n; i++) {
      var d0 = i * sh;
      var syTop = (hz - (d0 + sh) * K) * GS;
      var sH = sh * K * GS;
      if (syTop < 0) { sH += syTop; syTop = 0; }
      if (sH <= 0.2) continue;
      var off = Math.sin(i * 1.7 + time * 1.9) * (1.5 + i * 0.22) * U + Math.sin(i * 0.63 - time * 1.1) * 2 * U;
      ctx.drawImage(src, 0, syTop, src.width, sH, off - 6 * U, hz + d0, W + 12 * U, sh + 0.6);
    }
    ctx.globalAlpha = 1;
  };

  SC.drawFront = function (ctx, light) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(fg, 0, fgY0, L.W, fgH);
    var lv = clamp(light.level, 0, 1);
    if (lv > 0.015) {
      tintCtx.globalCompositeOperation = 'copy';
      tintCtx.drawImage(fgLit, 0, 0, tint.width, tint.height);
      tintCtx.globalCompositeOperation = 'multiply';
      tintCtx.fillStyle = css([light.r * 255, light.g * 255, light.b * 255]);
      tintCtx.fillRect(0, 0, tint.width, tint.height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = lv * 0.9;
      ctx.drawImage(tint, 0, fgY0, L.W, fgH);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  };
})();
