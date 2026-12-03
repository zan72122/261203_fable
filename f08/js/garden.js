/* にじの しゅつげん — 庭（スプリンクラー・池の噴水）、その水しぶきの中の小さな虹、自分のかげ

   虹は「太陽と反対の点 A」を中心とする角度 42 度の輪の上に、水の粒があるところだけ見える。
   A は見ている子どもの頭のかげの位置そのもの。だから
   ・空の虹も、庭のしぶきの虹も、同じ輪（頭のかげを中心とする輪）の上にできる
   ・しぶきが動いても、虹の見える場所は動かない（色は「粒がどの角度にあるか」で決まる）
   ・主虹は外が赤・内が紫、副虹は色の順が逆
   視点を下へ傾けると景色も輪もいっしょにずれるので、しぶきの中の虹は輪の下の方の一部になる。 */
(function () {
  'use strict';
  var NJ = window.NJ;
  var clamp = NJ.clamp, smooth = NJ.smooth, lerp = NJ.lerp;
  var TAU = Math.PI * 2, GRAV = 9.8;

  NJ.buildGarden = async function (G, L, F) {
    var W = G.W, H = G.H, yh = G.yh, f = G.f, cx = G.Ax, Ax = G.Ax, Ay = G.Ay, R = G.R, k = G.k, U = G.U;
    var HC = NJ.HCAM, D = Ay - yh;
    var ybot = H + G.T;                    // 庭を見下ろしたときの画面の下はし（景色の座標）
    var GD = { kind: 'spr' };
    var rnd = NJ.rng(5150);
    var tmp = [0, 0], tmp2 = [0, 0];
    function proj(X, Y, Z, o) { o[0] = cx + X * f / Z; o[1] = yh + (HC - Y) * f / Z; return o; }
    function angDeg(x, y) { var dx = x - Ax, dy = y - Ay; return Math.sqrt(dx * dx + dy * dy) / k; }

    /* ---------- 置き場所: しぶきの「外がわ」が輪（42度）に重なるように ---------- */
    function place(phi, ox, oy, rFoot, minGap) {
      for (var it = 0; it < 40; it++) {
        var px = Ax + R * Math.cos(phi), py = Ay + R * Math.sin(phi);
        var Z = (HC - oy) * f / (py - yh);
        var X = (px - cx) * Z / f - ox;
        var by = yh + HC * f / (Z - rFoot);          // いちばん手前のふち
        if (by < ybot - minGap) return { X: X, Z: Z, phi: phi };
        phi += phi < Math.PI / 2 ? -0.03 : 0.03;     // 画面の下に切れるなら、輪の上の方へずらす
      }
      return { X: X, Z: Z, phi: phi };
    }
    var spr = place(0.70, 0.22, 0.16, 0.42, 0.02 * H);
    spr.hub = 0.10; spr.arm = 0.075;
    var fnt = place(Math.PI - 0.80, -0.19, 0.24, 0.30, 0.03 * H);
    fnt.rp = 0.27;                                   // 池の半径
    GD.spr = spr; GD.fnt = fnt;
    proj(spr.X, 0, spr.Z, tmp); spr.sx = tmp[0]; spr.sy = tmp[1]; spr.sc = f / spr.Z;
    proj(fnt.X, 0, fnt.Z, tmp); fnt.sx = tmp[0]; fnt.sy = tmp[1]; fnt.sc = f / fnt.Z;

    /* ---------- しぶきの届く範囲（虹のマスクを作る四角） ---------- */
    function bbox(o, rr, hh) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (var a = 0; a < 16; a++) for (var hI = 0; hI <= 2; hI++) {
        var X = o.X + Math.cos(a / 16 * TAU) * rr, Z = o.Z + Math.sin(a / 16 * TAU) * rr;
        proj(X, hh * hI / 2, Math.max(0.3, Z), tmp);
        x0 = Math.min(x0, tmp[0]); x1 = Math.max(x1, tmp[0]); y0 = Math.min(y0, tmp[1]); y1 = Math.max(y1, tmp[1]);
      }
      x0 = Math.max(0, x0 - 0.02 * H); x1 = Math.min(W, x1 + 0.02 * H);
      y0 = Math.max(yh, y0 - 0.03 * H); y1 = Math.min(H + G.EX, y1 + 0.02 * H);
      return { x0: x0, y0: y0, w: Math.max(4, x1 - x0), h: Math.max(4, y1 - y0) };
    }
    spr.box = bbox(spr, 0.75, 0.45);
    fnt.box = bbox(fnt, 0.48, 0.80);

    /* ---------- 輪の色（主虹・副虹）をその四角の中だけ画素で作る ---------- */
    var MR = 0.34;
    function ringTex(b) {
      var mw = Math.max(2, Math.round(b.w * MR)), mh = Math.max(2, Math.round(b.h * MR));
      var c = NJ.canvas(mw, mh), x = c.getContext('2d'), im = x.createImageData(mw, mh), d = im.data, sc = [0, 0, 0];
      for (var j = 0; j < mh; j++) {
        var sy = b.y0 + (j + 0.5) / mh * b.h;
        for (var i = 0; i < mw; i++) {
          var sx = b.x0 + (i + 0.5) / mw * b.w;
          var del = angDeg(sx, sy), p = (j * mw + i) * 4, a = 0;
          var t1 = (del - G.dIn) / (G.dOut - G.dIn);
          var e1 = smooth(-0.06, 0.16, t1) * (1 - smooth(0.90, 1.07, t1)) * (0.62 + 0.38 * smooth(0.0, 0.62, t1));
          var t2 = (del - G.d2In) / (G.d2Out - G.d2In);
          var e2 = smooth(-0.08, 0.2, t2) * (1 - smooth(0.82, 1.08, t2)) * 0.45;
          var gl = del < G.dIn + 0.8 ? 0.20 * Math.exp((del - G.dIn) / 7) * smooth(G.dIn + 0.8, G.dIn - 0.7, del) : 0;   // 主虹の内側は白っぽく明るい
          if (e1 + gl > 0.003) {                                       // 主虹: 外(大きい角度)が赤
            NJ.spectrum(t1, sc); a = e1 + gl;
            sc[0] = (sc[0] * e1 + 240 * gl) / a; sc[1] = (sc[1] * e1 + 244 * gl) / a; sc[2] = (sc[2] * e1 + 255 * gl) / a;
          }
          else if (e2 > 0.003) { NJ.spectrum(1 - t2, sc); a = e2; }   // 副虹: 色の順が逆
          if (a > 0) { d[p] = sc[0]; d[p + 1] = sc[1]; d[p + 2] = sc[2]; d[p + 3] = a * 255; }
        }
      }
      x.putImageData(im, 0, 0);
      return c;
    }
    spr.ring = ringTex(spr.box); fnt.ring = ringTex(fnt.box);
    var mw0 = Math.max(spr.ring.width, fnt.ring.width), mh0 = Math.max(spr.ring.height, fnt.ring.height);
    var maskC = NJ.canvas(mw0, mh0), maskX = maskC.getContext('2d');
    var blob = NJ.radial(32, [255, 255, 255], function (r) { return Math.exp(-r * r * 3.2) * (1 - r * r); });
    await NJ.pause();

    /* ================= 動かない庭（日なたの地面に描きこむ） ================= */
    var xS = L.sun.getContext('2d');
    xS.save(); xS.translate(0, -L.top);
    var zb = L.zb;

    // ホース（スプリンクラーから右手前へ。画面の外まで）
    (function () {
      var pts = [], n = 40, i;
      for (i = 0; i <= n; i++) {
        var t = i / n;
        var X = spr.X + 0.06 + t * 0.95 + 0.10 * Math.sin(t * 7.5);
        var Z = spr.Z - 0.02 - t * 0.85 + 0.07 * Math.sin(t * 5.2 + 1);
        pts.push([X, Math.max(0.4, Z)]);
      }
      xS.lineCap = 'round'; xS.lineJoin = 'round';
      for (var pass = 0; pass < 3; pass++) {
        for (i = 0; i < n; i++) {
          proj(pts[i][0], 0.012, pts[i][1], tmp); proj(pts[i + 1][0], 0.012, pts[i + 1][1], tmp2);
          var wd = 0.024 * f / pts[i][1];
          if (pass === 0) { xS.strokeStyle = 'rgba(20,50,20,0.45)'; xS.lineWidth = wd * 1.35; xS.beginPath(); xS.moveTo(tmp[0], tmp[1] + wd * 0.25); xS.lineTo(tmp2[0], tmp2[1] + wd * 0.25); xS.stroke(); }
          else if (pass === 1) { xS.strokeStyle = 'rgb(46,140,70)'; xS.lineWidth = wd; xS.beginPath(); xS.moveTo(tmp[0], tmp[1]); xS.lineTo(tmp2[0], tmp2[1]); xS.stroke(); }
          else { xS.strokeStyle = 'rgba(170,236,170,0.75)'; xS.lineWidth = Math.max(1, wd * 0.26); xS.beginPath(); xS.moveTo(tmp[0], tmp[1] - wd * 0.22); xS.lineTo(tmp2[0], tmp2[1] - wd * 0.22); xS.stroke(); }
        }
      }
    })();

    // 池（地面と同じ高さ。ふちに丸い石）
    function ellipseAt(c, X, Z, rx, rz, Y) {
      // 地面の上の円を、遠近つきの楕円として描く
      c.beginPath();
      for (var i = 0; i <= 36; i++) {
        var a = i / 36 * TAU;
        proj(X + Math.cos(a) * rx, Y || 0, Z + Math.sin(a) * rz, tmp);
        if (i === 0) c.moveTo(tmp[0], tmp[1]); else c.lineTo(tmp[0], tmp[1]);
      }
      c.closePath();
    }
    (function () {
      var X = fnt.X, Z = fnt.Z, rp = fnt.rp, i;
      // 水面: 手前は水底が見えて深い色、奥は空を映して明るい
      proj(X, 0, Z + rp, tmp); var yFar = tmp[1]; proj(X, 0, Z - rp, tmp); var yNear = tmp[1];
      var g = xS.createLinearGradient(0, yFar, 0, yNear);
      g.addColorStop(0, 'rgb(196,222,238)'); g.addColorStop(0.35, 'rgb(120,170,200)'); g.addColorStop(1, 'rgb(40,92,108)');
      xS.fillStyle = 'rgb(70,58,44)'; ellipseAt(xS, X, Z, rp * 1.02, rp * 1.02); xS.fill();
      xS.fillStyle = g; ellipseAt(xS, X, Z, rp * 0.93, rp * 0.93); xS.fill();
      // 水面の奥に映る空のつや
      xS.fillStyle = 'rgba(255,255,255,0.22)'; ellipseAt(xS, X, Z + rp * 0.45, rp * 0.55, rp * 0.28); xS.fill();
      // ふちの石（奥→手前）
      var stones = [];
      for (i = 0; i < 18; i++) { var a = i / 18 * TAU + 0.1 * rnd(); stones.push([a, Math.sin(a)]); }
      stones.sort(function (p, q) { return q[1] - p[1]; });
      for (i = 0; i < stones.length; i++) {
        var a2 = stones[i][0], sX = X + Math.cos(a2) * rp, sZ = Z + Math.sin(a2) * rp;
        proj(sX, 0.022, sZ, tmp);
        var s = f / sZ, rx = (0.052 + 0.016 * rnd()) * s, ry = rx * (0.55 + 0.1 * rnd());
        var sh = 150 + 50 * rnd();
        xS.fillStyle = 'rgba(30,40,30,0.35)'; xS.beginPath(); xS.ellipse(tmp[0], tmp[1] + ry * 0.45, rx * 1.05, ry * 0.8, 0, 0, TAU); xS.fill();
        var gs = xS.createRadialGradient(tmp[0] - rx * 0.2, tmp[1] - ry * 0.45, rx * 0.1, tmp[0], tmp[1], rx * 1.05);
        gs.addColorStop(0, 'rgb(' + (sh + 52) + ',' + (sh + 48) + ',' + (sh + 40) + ')');
        gs.addColorStop(0.6, 'rgb(' + sh + ',' + (sh - 4) + ',' + (sh - 12) + ')');
        gs.addColorStop(1, 'rgb(' + (sh - 60) + ',' + (sh - 62) + ',' + (sh - 66) + ')');
        xS.fillStyle = gs; xS.beginPath(); xS.ellipse(tmp[0], tmp[1], rx, ry, 0, 0, TAU); xS.fill();
      }
      // 噴き出し口
      proj(X, 0.01, Z, tmp);
      var nr = 0.022 * f / Z;
      xS.fillStyle = 'rgb(150,120,60)'; xS.beginPath(); xS.ellipse(tmp[0], tmp[1], nr, nr * 0.55, 0, 0, TAU); xS.fill();
      xS.fillStyle = 'rgba(255,240,190,0.9)'; xS.beginPath(); xS.ellipse(tmp[0] - nr * 0.25, tmp[1] - nr * 0.15, nr * 0.35, nr * 0.2, 0, 0, TAU); xS.fill();
      fnt.wx = X; fnt.wz = Z;
      proj(X, 0, Z, tmp); fnt.cxs = tmp[0]; fnt.cys = tmp[1];
    })();

    // スプリンクラーの台（地面にすわる緑のまるい台）
    (function () {
      var X = spr.X, Z = spr.Z, s = f / Z;
      proj(X, 0, Z, tmp);
      var bx = tmp[0], by = tmp[1], r = 0.075 * s;
      xS.fillStyle = 'rgba(20,40,20,0.4)'; xS.beginPath(); xS.ellipse(bx, by + r * 0.12, r * 1.15, r * 0.42, 0, 0, TAU); xS.fill();
      var g = xS.createLinearGradient(0, by - r * 0.6, 0, by + r * 0.3);
      g.addColorStop(0, 'rgb(120,200,110)'); g.addColorStop(0.5, 'rgb(46,140,64)'); g.addColorStop(1, 'rgb(24,80,36)');
      xS.fillStyle = g; xS.beginPath(); xS.ellipse(bx, by - r * 0.1, r, r * 0.42, 0, Math.PI, TAU); xS.lineTo(bx + r, by - r * 0.05);
      xS.ellipse(bx, by - r * 0.05, r, r * 0.38, 0, 0, Math.PI); xS.closePath(); xS.fill();
      xS.fillStyle = 'rgba(210,255,200,0.5)'; xS.beginPath(); xS.ellipse(bx - r * 0.25, by - r * 0.32, r * 0.4, r * 0.1, 0, 0, TAU); xS.fill();
    })();

    // 花だんの花（低い草花。ふだんの画面には入らない高さ）
    var plants = [];
    (function () {
      var COLS = [[255, 140, 186], [255, 255, 250], [255, 214, 60], [176, 128, 236], [255, 120, 80], [255, 180, 210]];
      for (var i = 0; i < 70; i++) {
        var X = (rnd() * 2 - 1) * 2.6;
        var Z = zb(X) - 0.035 - rnd() * 0.15;
        proj(X, 0, Z, tmp);
        if (tmp[0] < -0.05 * W || tmp[0] > 1.05 * W) continue;
        plants.push({ X: X, Z: Z, y: tmp[1], c: COLS[Math.floor(rnd() * COLS.length)], n: 3 + Math.floor(rnd() * 4), h: 0.06 + rnd() * 0.08, q: rnd() });
      }
      plants.sort(function (a, b) { return a.y - b.y; });
    })();
    function drawPlant(c, p) {
      var s = f / p.Z, i;
      proj(p.X, 0, p.Z, tmp);
      var bx = tmp[0], by = tmp[1];
      // 葉
      for (i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + (i - 2) * 0.55 + (p.q - 0.5) * 0.4, ll = (0.05 + 0.03 * ((p.q * 7 + i * 0.37) % 1)) * s;
        c.fillStyle = i % 2 ? 'rgb(48,116,36)' : 'rgb(74,150,46)';
        c.save(); c.translate(bx, by); c.rotate(a);
        c.beginPath(); c.ellipse(ll * 0.5, 0, ll * 0.5, ll * 0.2, 0, 0, TAU); c.fill(); c.restore();
      }
      // 花
      for (i = 0; i < p.n; i++) {
        var dx = (((p.q * 13 + i * 0.61) % 1) - 0.5) * 0.10, hh = p.h * (0.7 + 0.3 * ((p.q * 5 + i * 0.29) % 1));
        proj(p.X + dx, hh, p.Z + (((p.q * 3 + i * 0.53) % 1) - 0.5) * 0.05, tmp2);
        c.strokeStyle = 'rgb(60,120,40)'; c.lineWidth = Math.max(1, 0.004 * s);
        c.beginPath(); c.moveTo(bx + dx * s * 0.4, by); c.quadraticCurveTo(bx + dx * s * 0.8, (by + tmp2[1]) / 2, tmp2[0], tmp2[1]); c.stroke();
        var br = 0.017 * s, col = p.c;
        for (var pe = 0; pe < 5; pe++) {
          var pa = pe / 5 * TAU + p.q * 3;
          c.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
          c.beginPath(); c.ellipse(tmp2[0] + Math.cos(pa) * br * 0.62, tmp2[1] + Math.sin(pa) * br * 0.42, br * 0.55, br * 0.42, pa, 0, TAU); c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(tmp2[0] - br * 0.2, tmp2[1] - br * 0.25, br * 0.3, 0, TAU); c.fill();
        c.fillStyle = col[1] > 200 && col[2] < 100 ? 'rgb(230,130,30)' : 'rgb(250,210,60)';
        c.beginPath(); c.arc(tmp2[0], tmp2[1], br * 0.28, 0, TAU); c.fill();
      }
    }
    for (var pi = 0; pi < plants.length; pi++) drawPlant(xS, plants[pi]);
    await NJ.pause();

    // 芝生の葉（短く刈りこまれた葉を一本ずつ）と、ところどころのシロツメクサ
    (function () {
      var bl = [], i;
      var yTop = yh + HC * f / (L.zHide(0.0) - 0.05);
      for (i = 0; i < 6200; i++) {
        var y = lerp(yTop, ybot + 0.03 * H, Math.pow(rnd(), 0.9)), x = (rnd() * 1.06 - 0.03) * W;
        var Z = HC * f / (y - yh), X = (x - cx) * Z / f;
        var r1 = rnd(), r2 = rnd(), r3 = rnd();
        if (Z > zb(X) - 0.17) continue;
        var dp = (X - fnt.X) * (X - fnt.X) + (Z - fnt.Z) * (Z - fnt.Z);
        if (dp < (fnt.rp * 1.05) * (fnt.rp * 1.05)) continue;
        var s = f / Z;
        bl.push({ x: x, y: y, h: (0.022 + 0.045 * r1 * r1) * s, w: Math.max(1, 0.0042 * s * (0.7 + 0.6 * r2)), lean: (r3 - 0.5) * 0.8, c: r2 * 0.7 + r1 * 0.3, fl: rnd() < 0.012 ? 1 : 0 });
      }
      bl.sort(function (a, b) { return a.y - b.y; });
      for (i = 0; i < bl.length; i++) {
        var b = bl[i];
        var cc = NJ.mix3([46, 108, 22], [156, 206, 70], b.c);
        xS.fillStyle = NJ.rgba(cc, 0.92);
        var tx = b.x + b.lean * b.h * 0.5, ty = b.y - b.h;
        xS.beginPath(); xS.moveTo(b.x - b.w * 0.5, b.y);
        xS.quadraticCurveTo(b.x - b.w * 0.3 + b.lean * b.h * 0.1, b.y - b.h * 0.6, tx, ty);
        xS.quadraticCurveTo(b.x + b.w * 0.5 + b.lean * b.h * 0.1, b.y - b.h * 0.6, b.x + b.w * 0.5, b.y);
        xS.closePath(); xS.fill();
        if (b.fl) {   // シロツメクサの小さな白い花（花びらの集まり）
          var fr = Math.max(1.2, 0.009 * (b.y - yh) / HC);
          for (var q = 0; q < 6; q++) {
            var qa = q / 6 * TAU;
            xS.fillStyle = q % 2 ? 'rgba(246,248,236,0.95)' : 'rgba(226,232,214,0.95)';
            xS.beginPath(); xS.arc(tx + Math.cos(qa) * fr * 0.55, ty + Math.sin(qa) * fr * 0.4, fr * 0.5, 0, TAU); xS.fill();
          }
          xS.fillStyle = 'rgba(255,255,250,1)'; xS.beginPath(); xS.arc(tx, ty - fr * 0.1, fr * 0.45, 0, TAU); xS.fill();
        }
      }
    })();
    xS.restore();
    await NJ.pause();

    /* ================= 自分のかげ ================= */
    // からだの点 (X 横, Y 高さ) のかげは、太陽の光の向きにそって地面に落ちる。
    // 目から見ると x = A.x + X*D/Y, y = 水平線 + 目の高さ*D/Y（頭のかげがちょうど A に来る）
    var Ymin = HC * D / (H + G.EX - yh) * 0.85;
    function sm(X, Y, o) { Y = Math.max(Y, Ymin); o[0] = Ax + X * D / Y; o[1] = yh + HC * D / Y; return o; }
    var halfW = Math.max(0.14 * D / Ymin, 0.62 * D) + 4;
    var shX0 = Ax - halfW, shX1 = Ax + halfW;
    sm(0, 1.3, tmp); var shY0 = tmp[1];
    var shY1 = H + G.EX;
    var SR = 0.22;
    var shC = NJ.canvas((shX1 - shX0) * SR, (shY1 - shY0) * SR), shXc = shC.getContext('2d');
    GD.shadowBox = { x: shX0, y: shY0, w: shX1 - shX0, h: shY1 - shY0 };
    var armW = [0, 0];                     // 左右のうでの上がり具合 0..1
    function shPoly(list) {
      shXc.beginPath();
      for (var i = 0; i < list.length; i++) {
        sm(list[i][0], list[i][1], tmp);
        var px = (tmp[0] - shX0) * SR, py = (tmp[1] - shY0) * SR;
        if (i === 0) shXc.moveTo(px, py); else shXc.lineTo(px, py);
      }
      shXc.closePath(); shXc.fill();
    }
    function capsule(x0, y0, x1, y1, r) {       // 太さ r の棒（両はしが丸い）
      var a = Math.atan2(y1 - y0, x1 - x0), pts = [], i, t;
      for (i = 0; i <= 8; i++) { t = a - Math.PI / 2 + i / 8 * Math.PI; pts.push([x1 + Math.cos(t) * r, y1 + Math.sin(t) * r]); }
      for (i = 0; i <= 8; i++) { t = a + Math.PI / 2 + i / 8 * Math.PI; pts.push([x0 + Math.cos(t) * r, y0 + Math.sin(t) * r]); }
      return pts;
    }
    function renderShadow() {
      shXc.setTransform(1, 0, 0, 1, 0, 0);
      shXc.clearRect(0, 0, shC.width, shC.height);
      shXc.fillStyle = 'rgb(14,30,46)';
      var i, hd = [];
      for (i = 0; i < 28; i++) { var a = i / 28 * TAU; hd.push([0.102 * Math.cos(a), 1.065 + 0.100 * Math.sin(a)]); }
      shPoly(hd);
      shPoly([[-0.045, 0.99], [0.045, 0.99], [0.05, 0.9], [-0.05, 0.9]]);
      shPoly([[-0.10, 0.935], [0.10, 0.935], [0.150, 0.905], [0.165, 0.865], [0.135, 0.80], [0.128, 0.56], [-0.128, 0.56], [-0.135, 0.80], [-0.165, 0.865], [-0.150, 0.905]]);
      shPoly([[-0.126, 0.60], [-0.012, 0.60], [-0.022, 0.02], [-0.104, 0.02]]);
      shPoly([[0.126, 0.60], [0.012, 0.60], [0.022, 0.02], [0.104, 0.02]]);
      for (var s = 0; s < 2; s++) {
        var sg = s ? 1 : -1, w = armW[s];
        var th = lerp(-1.28, 1.15, w), L0 = 0.31;    // 下ろした角度（少し開く）→ 上げた角度
        var sx = sg * 0.148, sy = 0.872;
        var hx = sx + sg * Math.cos(th) * L0, hy = sy + Math.sin(th) * L0;
        shPoly(capsule(sx, sy, hx, hy, 0.040));
        var hd2 = [];
        for (i = 0; i < 12; i++) { var a3 = i / 12 * TAU; hd2.push([hx + 0.045 * Math.cos(a3), hy + 0.045 * Math.sin(a3)]); }
        shPoly(hd2);
      }
    }
    renderShadow();
    var lastArm = [0, 0], wave = [0, 0];   // wave: 残り時間
    GD.wave = function (side) { wave[side] = 1.8; };
    GD.drawShadow = function (ctx, a, dt, time) {
      for (var s = 0; s < 2; s++) {
        var target = 0;
        if (wave[s] > 0) { wave[s] -= dt; target = wave[s] > 0.45 ? 0.86 + 0.14 * Math.sin(time * 15) : 0; }
        armW[s] += (target - armW[s]) * Math.min(1, dt * 9);
      }
      if (Math.abs(armW[0] - lastArm[0]) > 0.01 || Math.abs(armW[1] - lastArm[1]) > 0.01) { renderShadow(); lastArm[0] = armW[0]; lastArm[1] = armW[1]; }
      if (a <= 0.004) return;
      ctx.globalAlpha = a * 0.34;
      ctx.drawImage(shC, shX0, shY0, shX1 - shX0, shY1 - shY0);
      ctx.globalAlpha = 1;
    };

    /* ================= 水しぶき（3D の粒） =================
       すじ: ノズルから飛ぶ速い水。霧: すじからちぎれた細かい粒で、ゆっくり漂う（虹はおもにこの霧に出る） */
    var NP = 560, NM = 320;
    var px = new Float32Array(NP), py = new Float32Array(NP), pz = new Float32Array(NP);
    var vx = new Float32Array(NP), vy = new Float32Array(NP), vz = new Float32Array(NP);
    var age = new Float32Array(NP), on = new Uint8Array(NP), sxA = new Float32Array(NP), syA = new Float32Array(NP), dA = new Float32Array(NP);
    var qx = new Float32Array(NM), qy = new Float32Array(NM), qz = new Float32Array(NM);
    var qvx = new Float32Array(NM), qvy = new Float32Array(NM), qvz = new Float32Array(NM);
    var qa = new Float32Array(NM), ql = new Float32Array(NM), qon = new Uint8Array(NM), qsx = new Float32Array(NM), qsy = new Float32Array(NM), qd = new Float32Array(NM);
    var head = 0, qhead = 0, acc = 0, rot = 0, spin = 0, alive = 0, qalive = 0;
    var ripples = [];
    GD.press = 0;
    function emit(X, Y, Z, VX, VY, VZ) {
      var i = head; head = (head + 1) % NP;
      px[i] = X; py[i] = Y; pz[i] = Z; vx[i] = VX; vy[i] = VY; vz[i] = VZ; age[i] = 0; on[i] = 1;
    }
    function mist(X, Y, Z, VX, VY, VZ, life) {
      var i = qhead; qhead = (qhead + 1) % NM;
      qx[i] = X; qy[i] = Y; qz[i] = Z; qvx[i] = VX; qvy[i] = VY; qvz[i] = VZ; qa[i] = 0; ql[i] = life; qon[i] = 1;
    }
    /* 水を出す（level: 0..1 水の量, boost: 0..1 さわって強くした分） */
    GD.update = function (dt, time, level, boost) {
      var kind = GD.kind, i;
      var pr = level * (1 + 0.32 * boost);
      GD.press = pr;
      // スプリンクラーの回転（水の勢いで回る）
      var ws = kind === 'spr' ? (level > 0.02 ? 7.5 * (0.55 + 0.45 * level) * (1 + 0.35 * boost) : 0) : 0;
      spin += (ws - spin) * Math.min(1, dt * 2.5);
      rot += spin * dt;
      if (pr > 0.01) {
        var rate = (kind === 'spr' ? 480 : 380) * clamp(level, 0, 1) * (1 + 0.5 * boost);
        acc += rate * dt;
        while (acc >= 1) {
          acc -= 1;
          var r1 = rnd(), r2 = rnd(), r3 = rnd();
          if (kind === 'spr') {
            var a = rot - spin * dt * r1 + (r2 < 0.5 ? 0 : Math.PI);
            var nx = spr.X + Math.cos(a) * spr.arm, nz = spr.Z + Math.sin(a) * spr.arm;
            var dir = a + 0.38 + (r3 - 0.5) * 0.25;
            var el = 0.88 + 0.28 * rnd(), v = (1.95 + 0.5 * rnd()) * (0.55 + 0.45 * pr) * (1 + 0.14 * boost);
            emit(nx, spr.hub, nz, Math.cos(dir) * v * Math.cos(el), v * Math.sin(el), Math.sin(dir) * v * Math.cos(el));
          } else {
            var ang = r1 * TAU, hv = 0.08 + 0.34 * Math.sqrt(r2);
            var up = (3.0 + 0.35 * r3) * (0.6 + 0.4 * pr) * (1 + 0.1 * boost);
            emit(fnt.X, 0.02, fnt.Z, Math.cos(ang) * hv, up, Math.sin(ang) * hv);
          }
        }
      }
      var drag = Math.exp(-(kind === 'spr' ? 1.5 : 0.7) * dt);
      var mk = (kind === 'spr' ? 2.4 : 1.1) * dt;
      alive = 0;
      for (i = 0; i < NP; i++) {
        if (!on[i]) continue;
        age[i] += dt;
        vx[i] *= drag; vz[i] *= drag; vy[i] = vy[i] * drag - GRAV * dt;
        px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
        if (py[i] < 0 || age[i] > 2.2 || pz[i] < 0.35) {
          on[i] = 0;
          if (kind === 'fnt') {
            var dx = px[i] - fnt.X, dz = pz[i] - fnt.Z;
            if (dx * dx + dz * dz < fnt.rp * fnt.rp) {
              if (rnd() < 0.05 && ripples.length < 24) ripples.push({ X: px[i], Z: pz[i], t: 0, s: 0.5 + rnd() * 0.6 });
              if (rnd() < 0.3) mist(px[i], 0.02, pz[i], (rnd() - 0.5) * 0.3, 0.25 + 0.45 * rnd(), (rnd() - 0.5) * 0.3, 1.0 + 1.0 * rnd());
            }
          }
          continue;
        }
        // 水のすじから、細かい霧がちぎれる
        if (age[i] > 0.05 && rnd() < mk * (kind === 'fnt' && vy[i] < 0.6 ? 2.2 : 1)) {
          mist(px[i], py[i], pz[i], vx[i] * 0.22 + (rnd() - 0.5) * 0.12, vy[i] * 0.12 + 0.04, vz[i] * 0.22 + (rnd() - 0.5) * 0.12, 1.1 + 1.1 * rnd());
        }
        alive++;
      }
      var qdrag = Math.exp(-2.4 * dt);
      qalive = 0;
      for (i = 0; i < NM; i++) {
        if (!qon[i]) continue;
        qa[i] += dt;
        qvx[i] = qvx[i] * qdrag + (rnd() - 0.5) * 0.25 * dt; qvz[i] = qvz[i] * qdrag + (rnd() - 0.5) * 0.25 * dt;
        qvy[i] = qvy[i] * qdrag - 0.5 * dt;
        qx[i] += qvx[i] * dt; qy[i] += qvy[i] * dt; qz[i] += qvz[i] * dt;
        if (qa[i] > ql[i] || qy[i] < 0 || qz[i] < 0.35) { qon[i] = 0; continue; }
        qalive++;
      }
      for (i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > 1.1) ripples.splice(i, 1); }
    };
    /* 水を急に出す（はじめのぷしゅっ） */
    GD.puff = function (n) {
      for (var i = 0; i < n; i++) {
        var r1 = rnd(), r2 = rnd();
        if (GD.kind === 'spr') {
          var a = rnd() * TAU, v = 0.9 + 0.9 * r1;
          emit(spr.X + Math.cos(a) * spr.arm, spr.hub, spr.Z + Math.sin(a) * spr.arm, Math.cos(a) * v * 0.6, v * 0.9, Math.sin(a) * v * 0.6);
          if (i % 3 === 0) mist(spr.X, spr.hub + 0.05, spr.Z, Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3, 0.8 + 0.6 * r2);
        } else {
          var b = r1 * TAU;
          emit(fnt.X, 0.02, fnt.Z, Math.cos(b) * 0.2 * r2, 1.2 + 1.0 * r2, Math.sin(b) * 0.2 * r2);
        }
      }
    };
    GD.count = function () { return alive + qalive; };
    GD.sample = function (n) {
      var out = [];
      for (var i = 0; i < NP && out.length < n; i++) if (on[i]) out.push([+px[i].toFixed(2), +py[i].toFixed(2), +pz[i].toFixed(2), +age[i].toFixed(2), Math.round(sxA[i]), Math.round(syA[i])]);
      return out;
    };

    /* ---------- 描く ---------- */
    GD.drawDevices = function (ctx, time, show) {
      var i, s;
      if (show <= 0.01) return;
      // スプリンクラーの頭（回る2本のうで）
      s = f / spr.Z;
      proj(spr.X, 0.05, spr.Z, tmp);
      var bx = tmp[0], by = tmp[1];
      proj(spr.X, spr.hub, spr.Z, tmp2);
      ctx.strokeStyle = 'rgb(170,176,180)'; ctx.lineWidth = Math.max(1.5, 0.016 * s); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tmp2[0], tmp2[1]); ctx.stroke();
      var hx = tmp2[0], hy = tmp2[1];
      if (spin > 4) {      // 速く回るとうでがかすんで円盤のように見える
        ctx.fillStyle = 'rgba(255,200,60,' + (0.16 * clamp((spin - 4) / 4, 0, 1)).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(hx, hy, spr.arm * s * 1.05, spr.arm * s * 0.62, 0, 0, TAU); ctx.fill();
      }
      for (i = 0; i < 2; i++) {
        var a = rot + i * Math.PI;
        proj(spr.X + Math.cos(a) * spr.arm, spr.hub + 0.012, spr.Z + Math.sin(a) * spr.arm, tmp);
        ctx.strokeStyle = 'rgb(230,150,30)'; ctx.lineWidth = Math.max(1.5, 0.014 * s);
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tmp[0], tmp[1]); ctx.stroke();
        ctx.fillStyle = 'rgb(255,214,70)'; ctx.beginPath(); ctx.arc(tmp[0], tmp[1], Math.max(1.5, 0.011 * s), 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgb(255,200,50)'; ctx.beginPath(); ctx.ellipse(hx, hy, 0.02 * s, 0.014 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,230,0.9)'; ctx.beginPath(); ctx.arc(hx - 0.006 * s, hy - 0.004 * s, 0.006 * s, 0, TAU); ctx.fill();
      // 池の波紋
      if (ripples.length) {
        ctx.lineWidth = Math.max(1, 1.6 * U);
        for (i = 0; i < ripples.length; i++) {
          var rp = ripples[i], kk = rp.t / 1.1, rr = (0.02 + 0.12 * Math.pow(kk, 0.7)) * rp.s;
          proj(rp.X, 0, rp.Z, tmp);
          var sc = f / rp.Z;
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - kk) * (1 - kk)).toFixed(3) + ')';
          ctx.beginPath(); ctx.ellipse(tmp[0], tmp[1], rr * sc, rr * sc * 0.3, 0, 0, TAU); ctx.stroke();
        }
      }
    };

    var densC = NJ.canvas(maskC.width, maskC.height), densX = densC.getContext('2d');
    /* しぶき・小さな虹・きらめき。sun: 日の当たり, bowA: 虹の見え方(0..1) */
    GD.drawSpray = function (ctx, sun, bowA, time) {
      if (!alive && !qalive) return;
      var i, o = GD.kind === 'spr' ? spr : fnt, b = o.box;
      var rw = o.ring.width, rh = o.ring.height, mwk = rw / b.w, mhk = rh / b.h;
      // 画面上の位置と、A からの角度を先に求める
      for (i = 0; i < NP; i++) {
        if (!on[i]) continue;
        proj(px[i], py[i], pz[i], tmp);
        sxA[i] = tmp[0]; syA[i] = tmp[1]; dA[i] = angDeg(tmp[0], tmp[1]);
      }
      for (i = 0; i < NM; i++) {
        if (!qon[i]) continue;
        proj(qx[i], qy[i], qz[i], tmp);
        qsx[i] = tmp[0]; qsy[i] = tmp[1]; qd[i] = angDeg(tmp[0], tmp[1]);
      }
      // ① しぶきの濃さ（霧＋すじ）を小さな画面に描く
      densX.globalCompositeOperation = 'source-over';
      densX.clearRect(0, 0, rw, rh);
      for (i = 0; i < NM; i++) {
        if (!qon[i]) continue;
        var u = qa[i] / ql[i], env = smooth(0, 0.12, u) * (1 - smooth(0.55, 1, u));
        var rr = (0.05 + 0.07 * u) * f / qz[i] * mwk;
        densX.globalAlpha = 0.24 * env;
        densX.drawImage(blob, (qsx[i] - b.x0) * mwk - rr, (qsy[i] - b.y0) * mhk - rr, rr * 2, rr * 2);
      }
      for (i = 0; i < NP; i += 2) {
        if (!on[i] || age[i] < 0.04) continue;
        var rj = (0.022 + 0.03 * Math.min(age[i], 0.6)) * f / pz[i] * mwk;
        densX.globalAlpha = 0.16;
        densX.drawImage(blob, (sxA[i] - b.x0) * mwk - rj, (syA[i] - b.y0) * mhk - rj, rj * 2, rj * 2);
      }
      densX.globalAlpha = 1;
      // ② 白いもや（日を受けて白く光る）
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.30 * (0.3 + 0.7 * sun);
      ctx.drawImage(densC, 0, 0, rw, rh, b.x0, b.y0, b.w, b.h);
      ctx.globalCompositeOperation = 'source-over';
      // ③ 虹: しぶきの濃さ × 輪の色（輪は A ＝ 自分の頭のかげ を中心とする 42 度）
      if (bowA > 0.01 && sun > 0.01) {
        maskX.globalCompositeOperation = 'source-over';
        maskX.clearRect(0, 0, maskC.width, maskC.height);
        maskX.drawImage(densC, 0, 0, rw, rh, 0, 0, rw, rh);
        maskX.globalCompositeOperation = 'source-in';
        maskX.drawImage(o.ring, 0, 0);
        maskX.globalCompositeOperation = 'source-over';
        var ga = bowA * clamp(sun * 1.2, 0, 1);
        ctx.globalAlpha = 0.5 * ga;
        ctx.drawImage(maskC, 0, 0, rw, rh, b.x0, b.y0, b.w, b.h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1.0 * ga;
        ctx.drawImage(maskC, 0, 0, rw, rh, b.x0, b.y0, b.w, b.h);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
      // ④ 水のすじ（ひとつのパスでまとめて描く）
      var near = o.Z;
      ctx.lineCap = 'round';
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        var n = 0;
        for (i = 0; i < NP; i++) {
          if (!on[i]) continue;
          if ((pz[i] < near) !== (pass === 1)) continue;
          proj(px[i] - vx[i] * 0.022, py[i] - vy[i] * 0.022, pz[i] - vz[i] * 0.022, tmp);
          ctx.moveTo(tmp[0], tmp[1]); ctx.lineTo(sxA[i] + 0.01, syA[i]);
          n++;
        }
        if (!n) continue;
        ctx.strokeStyle = 'rgba(238,247,255,' + (0.30 + 0.22 * sun).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 0.0034 * f / near * (pass ? 1.25 : 0.85));
        ctx.stroke();
      }
      // ⑤ 虹の輪にいる粒は、その角度の色にきらりと光る
      if (bowA > 0.05 && sun > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        var cnt = 0;
        for (i = (Math.floor(time * 60) % 3); i < NP && cnt < 34; i += 3) {
          if (!on[i]) continue;
          var d3 = dA[i], t = (d3 - G.dIn) / (G.dOut - G.dIn), hi;
          if (t > -0.1 && t < 1.1) hi = clamp(Math.floor(t * 12), 0, 11);
          else { var t2 = (d3 - G.d2In) / (G.d2Out - G.d2In); if (t2 > -0.1 && t2 < 1.1) hi = clamp(11 - Math.floor(t2 * 12), 0, 11); else continue; }
          var tw = 0.6 + 0.4 * Math.sin(time * 9 + i * 1.7);
          var gs = 0.045 * f / pz[i] * tw;
          ctx.globalAlpha = 0.5 * bowA * sun;
          ctx.drawImage(F.hue[hi], sxA[i] - gs / 2, syA[i] - gs / 2, gs, gs);
          if ((i & 7) === 0) { var ss = gs * 0.9; ctx.globalAlpha = 0.45 * bowA * sun * tw; ctx.drawImage(F.star, sxA[i] - ss / 2, syA[i] - ss / 2, ss, ss); }
          cnt++;
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    };
    /* 虹がいま見えている量（しぶきが輪にかかっている粒の数の割合） */
    GD.onRing = function () {
      var n = 0, i;
      for (i = 0; i < NP; i += 2) if (on[i] && dA[i] > G.dIn - 0.5 && dA[i] < G.dOut + 0.5) n++;
      for (i = 0; i < NM; i += 2) if (qon[i] && qd[i] > G.dIn - 0.5 && qd[i] < G.dOut + 0.5) n++;
      return n;
    };
    return GD;
  };
})();
