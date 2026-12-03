// 事前に描いておく小さな絵 (小葉・光・花・つぼみ)。描画中は drawImage だけで済むようにする。
(function () {
  'use strict';
  var OJ = window.OJ;
  var S = OJ.Sprites = {};

  // ---- 小葉 (しょうよう) ----
  // スプライト座標: x 0..1 = 付け根→先端, y -0.5..0.5 = 幅 (-側が羽片の先端側 = 主脈が寄っている側)
  var LW = 96, LH = 30;
  S.LW = LW; S.LH = LH;
  S.ND = 14;   // 表から光が当たる明るさの段階
  S.NT = 7;    // 裏から光が透ける明るさの段階

  function X(x) { return 2 + x * (LW - 5); }
  function Y(y) { return LH / 2 + y * (LH - 4); }

  // オジギソウの小葉: 細長い線形で縁はほぼ平行、付け根は斜めに切れ、先は丸くとがる。主脈は先端側の縁に寄る。
  function leafletPath(g, v) {
    var a = v * 0.04;
    g.beginPath();
    g.moveTo(X(0.0), Y(-0.16));
    g.lineTo(X(0.035), Y(-0.40));
    g.bezierCurveTo(X(0.35), Y(-0.45 - a), X(0.72), Y(-0.43), X(0.88), Y(-0.33));
    g.quadraticCurveTo(X(1.0), Y(-0.22), X(0.995), Y(-0.06));
    g.bezierCurveTo(X(0.985), Y(0.20), X(0.90), Y(0.40 + a), X(0.74), Y(0.44));
    g.bezierCurveTo(X(0.50), Y(0.49), X(0.26), Y(0.47 - a), X(0.13), Y(0.38));
    g.quadraticCurveTo(X(0.03), Y(0.22), X(0.0), Y(-0.16));
    g.closePath();
  }

  // 縁の毛 (オジギソウの小葉の縁には細かい毛がある)
  function marginHairs(g, v, col, alpha) {
    g.save();
    g.strokeStyle = col; g.globalAlpha = alpha; g.lineWidth = 0.7;
    g.beginPath();
    for (var i = 1; i < 12; i++) {
      var t = i / 12;
      // 上縁
      var ux = X(0.05 + t * 0.85), uy = Y(-0.41 - Math.sin(t * Math.PI) * 0.03 + t * t * 0.1);
      g.moveTo(ux, uy); g.lineTo(ux + 2.2, uy - 1.6);
      // 下縁
      var lx = X(0.14 + t * 0.8), ly = Y(0.40 + Math.sin(t * Math.PI) * 0.06 - t * t * 0.05);
      g.moveTo(lx, ly); g.lineTo(lx + 2.2, ly + 1.6);
    }
    g.stroke();
    g.restore();
  }

  function veins(g, col, alpha, w) {
    g.save();
    g.strokeStyle = col; g.globalAlpha = alpha; g.lineWidth = w;
    g.beginPath();
    g.moveTo(X(0.01), Y(-0.18));
    g.quadraticCurveTo(X(0.5), Y(-0.22), X(0.97), Y(-0.10));
    g.stroke();
    g.lineWidth = w * 0.55; g.globalAlpha = alpha * 0.55;
    g.beginPath();
    for (var i = 0; i < 5; i++) {
      var t = 0.12 + i * 0.17;
      var mx = X(t), my = Y(-0.21 + t * 0.06);
      g.moveTo(mx, my);
      g.quadraticCurveTo(X(t + 0.07), Y(0.08), X(t + 0.15), Y(0.36 - t * 0.12));
    }
    g.stroke();
    g.restore();
  }

  var AMB = [0.36, 0.42, 0.48], SUN = [1.10, 1.02, 0.84];
  var TOP = [66, 116, 46], BOT = [128, 158, 110];
  var TRANS = [150, 196, 58];

  function lit(alb, t) {
    return [alb[0] * (AMB[0] + SUN[0] * t), alb[1] * (AMB[1] + SUN[1] * t), alb[2] * (AMB[2] + SUN[2] * t)];
  }

  function makeLeaflet(v, under, mode, t) {
    var c = OJ.mkCanvas(LW, LH), g = c.getContext('2d');
    var alb = under ? BOT : TOP;
    var base;
    if (mode === 0) base = lit(alb, t);
    else {
      // 裏から光が透けている: 黄緑に光る。脈は暗く見える。
      var k = 0.30 + 0.85 * t;
      base = [TRANS[0] * k + alb[0] * AMB[0] * 0.5, TRANS[1] * k + alb[1] * AMB[1] * 0.5, TRANS[2] * k + alb[2] * AMB[2] * 0.4];
      if (under) base = [base[0] * 1.05, base[1] * 1.03, base[2] * 1.1];
    }
    leafletPath(g, v);
    g.fillStyle = OJ.rgb(base);
    g.fill();
    g.save();
    leafletPath(g, v);
    g.clip();
    // ふくらみの陰影 (幅方向)
    var gr = g.createLinearGradient(0, Y(-0.5), 0, Y(0.5));
    if (mode === 0) {
      gr.addColorStop(0, 'rgba(0,0,0,0.18)');
      gr.addColorStop(0.35, 'rgba(255,255,255,' + (0.05 + 0.10 * t) + ')');
      gr.addColorStop(0.7, 'rgba(255,255,255,0.0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.22)');
    } else {
      gr.addColorStop(0, 'rgba(255,255,180,0.10)');
      gr.addColorStop(0.5, 'rgba(255,255,160,' + (0.10 * t) + ')');
      gr.addColorStop(1, 'rgba(40,60,0,0.15)');
    }
    g.fillStyle = gr;
    g.fillRect(0, 0, LW, LH);
    // 先端に向けてわずかに明るく、付け根はやや濃い
    var gl = g.createLinearGradient(X(0), 0, X(1), 0);
    gl.addColorStop(0, 'rgba(0,20,0,0.18)');
    gl.addColorStop(0.25, 'rgba(0,0,0,0)');
    gl.addColorStop(1, 'rgba(255,255,220,0.06)');
    g.fillStyle = gl;
    g.fillRect(0, 0, LW, LH);
    // 表面のつや (明るい段階だけ)
    if (mode === 0 && !under && t > 0.55) {
      g.globalAlpha = (t - 0.55) * 0.35;
      g.fillStyle = 'rgb(235,245,220)';
      g.beginPath();
      g.ellipse(X(0.55), Y(0.12), LW * 0.30, LH * 0.10, -0.03, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    // 裏面のこまかい毛 (白っぽい点)
    if (under && mode === 0) {
      var rr = OJ.rng(7 + v);
      g.fillStyle = 'rgba(235,245,230,0.22)';
      for (var i = 0; i < 40; i++) g.fillRect(X(rr()), Y(rr() - 0.5), 1, 1);
    }
    g.restore();
    // 脈
    if (mode === 0) {
      var vc = under ? lit([190, 210, 175], t) : lit([120, 165, 90], t);
      veins(g, OJ.rgb(vc), under ? 0.75 : 0.5, under ? 1.6 : 1.1);
    } else {
      veins(g, 'rgb(40,70,10)', 0.38, 1.4);
    }
    // 輪郭
    leafletPath(g, v);
    g.lineWidth = 0.9;
    g.strokeStyle = mode === 0 ? OJ.rgb(lit(under ? [70, 95, 60] : [30, 60, 20], t * 0.8)) : 'rgba(210,240,120,0.55)';
    g.globalAlpha = 0.55;
    g.stroke();
    g.globalAlpha = 1;
    marginHairs(g, v, mode === 0 ? 'rgb(225,235,210)' : 'rgb(240,255,190)', mode === 0 ? 0.35 : 0.5);
    return c;
  }

  S.build = function () {
    // leaf[variant][under][mode] = array of canvases
    S.leaf = [];
    for (var v = 0; v < 2; v++) {
      var byUnder = [];
      for (var u = 0; u < 2; u++) {
        var d = [], tr = [];
        for (var i = 0; i < S.ND; i++) d.push(makeLeaflet(v, u, 0, i / (S.ND - 1)));
        for (var j = 0; j < S.NT; j++) tr.push(makeLeaflet(v, u, 1, j / (S.NT - 1)));
        byUnder.push([d, tr]);
      }
      S.leaf.push(byUnder);
    }
    S.glow = makeGlow();
    S.soft = makeSoft();
    S.flower = makeFlower();
    S.bud = makeBud();
  };

  // 合図の光 (蛍光で見えるカルシウムの合図を、穏やかな光で表す)
  function makeGlow() {
    var n = 64, c = OJ.mkCanvas(n, n), g = c.getContext('2d');
    var gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(240,255,200,1)');
    gr.addColorStop(0.18, 'rgba(190,255,150,0.75)');
    gr.addColorStop(0.45, 'rgba(110,230,120,0.25)');
    gr.addColorStop(1, 'rgba(60,200,100,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
    return c;
  }
  function makeSoft() {
    var n = 64, c = OJ.mkCanvas(n, n), g = c.getContext('2d');
    var gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
    return c;
  }

  // オジギソウの花: うす紅色の丸いぼんぼり (たくさんのおしべ)
  function makeFlower() {
    var n = 192, c = OJ.mkCanvas(n, n), g = c.getContext('2d');
    var cx = n / 2, cy = n / 2, R = n * 0.46;
    var rr = OJ.rng(31);
    var fil = [];
    for (var i = 0; i < 260; i++) {
      var z = rr() * 2 - 1, a = rr() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      var len = R * (0.78 + rr() * 0.22);
      fil.push({ x: Math.cos(a) * s, y: Math.sin(a) * s * 0.96 - 0.04, z: z, len: len, w: 0.6 + rr() * 0.5 });
    }
    fil.sort(function (a, b) { return a.z - b.z; });
    // 芯
    var gc = g.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, R * 0.28);
    gc.addColorStop(0, 'rgb(240,190,215)');
    gc.addColorStop(1, 'rgb(170,90,140)');
    g.fillStyle = gc;
    g.beginPath(); g.arc(cx, cy, R * 0.26, 0, Math.PI * 2); g.fill();
    g.lineCap = 'round';
    for (var k = 0; k < fil.length; k++) {
      var f = fil[k];
      var light = 0.55 + 0.45 * (f.z * 0.5 + 0.5) + 0.18 * (-f.x - f.y) * 0.5;
      light = OJ.clamp(light, 0.35, 1.15);
      var x1 = cx + f.x * f.len, y1 = cy + f.y * f.len;
      var gr = g.createLinearGradient(cx, cy, x1, y1);
      gr.addColorStop(0, OJ.rgb([200 * light, 110 * light, 165 * light]));
      gr.addColorStop(0.7, OJ.rgb([238 * light, 150 * light, 200 * light]));
      gr.addColorStop(1, OJ.rgb([250 * light, 205 * light, 228 * light]));
      g.strokeStyle = gr;
      g.lineWidth = f.w * 1.6;
      g.beginPath();
      g.moveTo(cx + f.x * R * 0.18, cy + f.y * R * 0.18);
      g.quadraticCurveTo(cx + f.x * f.len * 0.6 + f.y * 3, cy + f.y * f.len * 0.6 - f.x * 3, x1, y1);
      g.stroke();
      // 葯 (先端の小さな黄色い点)
      g.fillStyle = OJ.rgb([255 * light, 236 * light, 170 * light]);
      g.beginPath(); g.arc(x1, y1, 1.6, 0, Math.PI * 2); g.fill();
    }
    return c;
  }
  function makeBud() {
    var n = 64, c = OJ.mkCanvas(n, n), g = c.getContext('2d');
    var cx = n / 2, cy = n / 2, R = n * 0.42;
    var gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, 2, cx, cy, R);
    gr.addColorStop(0, 'rgb(220,205,190)');
    gr.addColorStop(0.5, 'rgb(170,150,140)');
    gr.addColorStop(1, 'rgb(105,110,80)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // 小さな花のつぶつぶ
    var rr = OJ.rng(5);
    for (var i = 0; i < 70; i++) {
      var a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * R * 0.92;
      var x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      var l = 1 - (x - cx + y - cy) / (R * 3);
      g.fillStyle = OJ.rgb([200 * l, 150 * l, 170 * l], 0.8);
      g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill();
    }
    return c;
  }
})();
