/* 部屋の中：窓枠・窓台、窓台にすわって外を見ているねこ、てるてるぼうず、ヒントの手。 */
'use strict';
(function () {
  var M = G.room = {};
  var L, rs, frameCv;
  var earT = 9, headX = 0, lookT = 0;

  M.build = function (Lx, rsx) {
    L = Lx; rs = rsx;
    var W = L.W, H = L.H, fl = L.fl, ft = L.ft, vb = L.viewB;
    frameCv = G.makeCanvas(W * rs, H * rs);
    var c = frameCv.getContext('2d'); c.setTransform(rs, 0, 0, rs, 0, 0);
    var face = [224, 211, 190];
    // 上・左右のわく
    var g = c.createLinearGradient(0, 0, 0, ft);
    g.addColorStop(0, 'rgb(206,192,170)'); g.addColorStop(1, G.rgb(face));
    c.fillStyle = g; c.fillRect(0, 0, W, ft);
    g = c.createLinearGradient(0, 0, fl, 0);
    g.addColorStop(0, 'rgb(204,190,168)'); g.addColorStop(1, G.rgb(face));
    c.fillStyle = g; c.fillRect(0, 0, fl, vb);
    g = c.createLinearGradient(W, 0, W - fl, 0);
    g.addColorStop(0, 'rgb(204,190,168)'); g.addColorStop(1, G.rgb(face));
    c.fillStyle = g; c.fillRect(W - fl, 0, fl, vb);
    // 内側のふち（外の光があたる細い面と、ガラスとの境のかげ）
    c.fillStyle = 'rgb(246,239,226)';
    c.fillRect(fl - 4, ft - 4, W - fl * 2 + 8, 4); c.fillRect(fl - 4, ft - 4, 4, vb - ft + 4); c.fillRect(W - fl, ft - 4, 4, vb - ft + 4);
    c.fillStyle = 'rgba(46,36,28,0.55)';
    c.fillRect(fl, ft, W - fl * 2, 1.5); c.fillRect(fl, ft, 1.5, vb - ft); c.fillRect(W - fl - 1.5, ft, 1.5, vb - ft);
    // 窓台
    var sh = L.sill, top = sh * 0.60;
    g = c.createLinearGradient(0, vb, 0, vb + top);
    g.addColorStop(0, 'rgb(214,200,178)'); g.addColorStop(0.18, 'rgb(240,231,214)'); g.addColorStop(1, 'rgb(228,216,196)');
    c.fillStyle = g; c.fillRect(0, vb, W, top);
    g = c.createLinearGradient(0, vb + top, 0, H);
    g.addColorStop(0, 'rgb(202,188,166)'); g.addColorStop(1, 'rgb(176,162,142)');
    c.fillStyle = g; c.fillRect(0, vb + top, W, sh - top);
    c.fillStyle = 'rgba(255,252,244,0.8)'; c.fillRect(0, vb + top - 1, W, 2);
    c.fillStyle = 'rgba(46,36,28,0.5)'; c.fillRect(fl, vb - 1.5, W - fl * 2, 1.5);
    M.frame = frameCv;
    buildHand();
  };

  // ---- ヒントの手（人さし指でそっとたたく） ----
  function buildHand() {
    var s = Math.max(0.8, L.W / 1366), w = 110 * s, h = 130 * s;
    var cv = G.makeCanvas(w * rs, h * rs), c = cv.getContext('2d');
    c.setTransform(rs * s, 0, 0, rs * s, 40 * s * rs, 10 * s * rs);
    function shape() {
      c.beginPath();
      G.roundRect(c, -9, 0, 18, 62, 9);        // 人さし指
      G.roundRect(c, 8, 34, 16, 40, 8);        // まげた指
      G.roundRect(c, 23, 37, 16, 38, 8);
      G.roundRect(c, 38, 42, 15, 34, 7.5);
      G.roundRect(c, -9, 50, 62, 56, 20);      // 手のひら
      c.save(); c.translate(-8, 74); c.rotate(-0.72); G.roundRect(c, -27, -9, 34, 18, 9); c.restore(); // 親指
    }
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(60,48,44,0.85)'; c.lineWidth = 6; shape(); c.stroke();
    c.fillStyle = '#fffaf0'; shape(); c.fill();
    c.strokeStyle = 'rgba(60,48,44,0.28)'; c.lineWidth = 1.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(9, 46); c.lineTo(9, 60); c.moveTo(23.5, 48); c.lineTo(23.5, 60); c.moveTo(38.5, 50); c.lineTo(38.5, 60); c.stroke();
    M.hand = cv; M.handW = w; M.handH = h; M.handOx = 40 * s; M.handOy = 10 * s;
  }

  M.startle = function () { earT = 0; };

  M.update = function (dt, st) {
    earT += dt; lookT += dt;
    // 動いている葉っぱがあれば、それを目で追う
    var lx = G.leaf && G.leaf.moving() ? G.leaf.x : st.lastX;
    var tx = lx === undefined ? 0 : G.clamp((lx - L.W * 0.3) / L.W, -0.4, 0.6) * 9;
    headX = G.approach(headX, tx, 1.5, dt);
  };

  function catPath(c, hx, er, tail) {
    c.beginPath();
    c.moveTo(-44, 0);
    c.bezierCurveTo(-54, -30, -42, -62, -22, -78);
    c.bezierCurveTo(-18, -84, -17, -88, -18 + hx * 0.4, -94);
    c.lineTo(18 + hx * 0.4, -94);
    c.bezierCurveTo(17, -88, 18, -84, 22, -78);
    c.bezierCurveTo(42, -62, 54, -30, 44, 0);
    c.closePath();
    // 頭と耳
    c.moveTo(hx + 30, -106); c.ellipse(hx, -106, 30, 26, 0, 0, 6.2832);
    c.moveTo(hx - 28, -112); c.lineTo(hx - 26 - er * 5, -148 + er * 3); c.lineTo(hx - 5, -128); c.closePath();
    c.moveTo(hx + 28, -112); c.lineTo(hx + 5, -128); c.lineTo(hx + 26 + er * 5, -148 + er * 3); c.closePath(); // 頭と同じ回り方向（逆だと重なりが抜ける）
  }
  function tailPath(c, sway) {
    c.beginPath(); c.moveTo(30, -9);
    c.bezierCurveTo(66, -2, 100, 0, 104 + sway * 5, -22 - sway * 2);
    c.bezierCurveTo(105 + sway * 8, -34, 96 + sway * 12, -44, 88 + sway * 14, -46);
  }

  M.draw = function (ctx, st) {
    var W = L.W, H = L.H, fl = L.fl, ft = L.ft, vb = L.viewB, f = frameCv;
    // ねこ（外の光で、ふちだけほんのり明るい影）
    var k = H / 1024 * 0.98, cx = W * 0.118, cy = vb + L.sill * 0.30;
    var light = 0.30 + 0.34 * (1 - st.gloom) + 0.55 * st.flash;
    var er = earT < 0.5 ? Math.sin(earT / 0.5 * 3.1416) : 0;
    var sway = Math.sin(st.time * 0.9) * 0.6 + Math.sin(st.time * 2.3) * 0.25 + er * 0.8;
    // わく
    ctx.drawImage(f, 0, 0, W * rs, ft * rs, 0, 0, W, ft);
    ctx.drawImage(f, 0, ft * rs, fl * rs, (vb - ft) * rs, 0, ft, fl, vb - ft);
    ctx.drawImage(f, (W - fl) * rs, ft * rs, fl * rs, (vb - ft) * rs, W - fl, ft, fl, vb - ft);
    ctx.drawImage(f, 0, vb * rs, W * rs, (H - vb) * rs, 0, vb, W, H - vb);
    // ねこの落とすかげ
    ctx.fillStyle = 'rgba(60,46,36,0.22)';
    ctx.beginPath(); ctx.ellipse(cx + 14 * k, cy + 3 * k, 78 * k, 9 * k, 0, 0, 6.2832); ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var rim = 'rgba(' + Math.round(150 + 60 * st.flash) + ',' + Math.round(160 + 60 * st.flash) + ',' + Math.round(182 + 60 * st.flash) + ',' + Math.min(1, light).toFixed(3) + ')';
    tailPath(ctx, sway); ctx.strokeStyle = rim; ctx.lineWidth = 17; ctx.stroke();
    ctx.translate(0, 2.2); tailPath(ctx, sway); ctx.strokeStyle = 'rgb(50,45,48)'; ctx.lineWidth = 15; ctx.stroke(); ctx.translate(0, -2.2);
    catPath(ctx, headX, er, sway); ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgb(50,45,48)'; ctx.fill();
    // 首輪
    ctx.strokeStyle = 'rgb(214,74,78)'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(-18 + headX * 0.4, -90); ctx.quadraticCurveTo(headX * 0.4, -85, 18 + headX * 0.4, -90); ctx.stroke();
    ctx.restore();
    // てるてるぼうず
    var tx = W * 0.905, ty = ft - 2, tk = H / 1024, an = Math.sin(st.time * 1.1) * 0.05 + Math.sin(st.time * 0.37) * 0.03;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(an); ctx.scale(tk, tk);
    ctx.strokeStyle = 'rgba(120,104,88,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 38); ctx.stroke();
    ctx.fillStyle = 'rgba(40,30,30,0.16)';
    ctx.beginPath(); ctx.moveTo(-9, 76); ctx.quadraticCurveTo(-30, 112, -31, 126); ctx.quadraticCurveTo(0, 138, 35, 126); ctx.quadraticCurveTo(30, 108, 13, 76); ctx.closePath(); ctx.fill();
    var bg = ctx.createLinearGradient(-30, 0, 30, 0); bg.addColorStop(0, '#fffdf7'); bg.addColorStop(1, '#e6e2dc');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(-10, 74);
    ctx.quadraticCurveTo(-30, 108, -32, 122);
    ctx.quadraticCurveTo(-24, 128, -16, 121); ctx.quadraticCurveTo(-8, 129, 0, 122); ctx.quadraticCurveTo(8, 129, 16, 121); ctx.quadraticCurveTo(24, 128, 32, 122);
    ctx.quadraticCurveTo(30, 108, 10, 74); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 58, 21, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgb(226,110,120)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-10, 77); ctx.quadraticCurveTo(0, 81, 10, 77); ctx.stroke();
    ctx.fillStyle = 'rgb(70,58,56)';
    ctx.beginPath(); ctx.arc(-7.5, 56, 2.5, 0, 6.2832); ctx.arc(7.5, 56, 2.5, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgb(70,58,56)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 60.5, 6, 0.35, 2.8); ctx.stroke();
    ctx.fillStyle = 'rgba(244,150,150,0.5)';
    ctx.beginPath(); ctx.arc(-13, 62, 3.4, 0, 6.2832); ctx.arc(13, 62, 3.4, 0, 6.2832); ctx.fill();
    ctx.restore();
  };

  // 文字のかわりの合図：やさしく脈うつ輪と、たたく手
  M.drawHint = function (ctx, x, y, a, time, wipe) {
    if (a < 0.01) return;
    if (wipe) { // ぬぐう手：指先を窓にあてて左右に動かす
      ctx.globalAlpha = a * 0.92;
      ctx.drawImage(M.hand, x - M.handOx, y - M.handOy + 2, M.handW, M.handH);
      ctx.globalAlpha = 1;
      return;
    }
    var cyc = (time * 0.72) % 1, press = Math.max(0, Math.sin(cyc * 6.2832));
    var ring = cyc < 0.25 ? 0 : (cyc - 0.25) / 0.75;
    ctx.globalAlpha = a * (1 - ring) * 0.85;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 14 + 52 * ring, 0, 6.2832); ctx.stroke();
    ctx.globalAlpha = a * 0.95;
    var lift = (1 - press) * 16;
    ctx.drawImage(M.hand, x - M.handOx, y - M.handOy + 4 + lift, M.handW, M.handH);
    ctx.globalAlpha = 1;
  };
})();
