/* 雷：雲の中にたまる電気（やわらかい光のかたまり）と、いっぱいになったときの稲妻。
   光は急に点滅させず、ゆっくり立ち上がってゆっくり消える。 */
'use strict';
(function () {
  var Z = G.lightning = {};
  var L, rs, CW, CH, sx, sy;
  var glowCv, gctx, blob, blobBig;
  var cells = [], fil = [];
  var bolt = null;
  var rnd = Math.random;
  Z.flash = 0;       // まわりを照らす明るさ 0..1
  Z.active = false;  // 稲妻が出ているあいだ true
  Z.glowOn = false;

  function makeBlob(size, c0, c1) {
    var cv = G.makeCanvas(size, size), c = cv.getContext('2d'), h = size / 2;
    var g = c.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, 'rgba(' + c0 + ',1)'); g.addColorStop(0.25, 'rgba(' + c0 + ',0.62)');
    g.addColorStop(0.6, 'rgba(' + c1 + ',0.2)'); g.addColorStop(1, 'rgba(' + c1 + ',0)');
    c.fillStyle = g; c.fillRect(0, 0, size, size);
    return cv;
  }

  Z.init = function (Lx, rsx, cw, ch) {
    L = Lx; rs = rsx; CW = cw; CH = ch; sx = CW / L.W; sy = CH / L.skyH;
    glowCv = G.makeCanvas(CW, CH); gctx = glowCv.getContext('2d');
    blob = makeBlob(128, '226,232,255', '150,170,255');
    blobBig = makeBlob(192, '232,236,255', '160,176,255');
    cells = []; fil = []; bolt = null; Z.flash = 0; Z.active = false;
  };

  function cloudY(y) { // 電気は雲の中（空の上のほう）にたまる
    var lo = L.H * 0.07, hi = L.H * 0.40;
    if (y >= lo && y <= hi) return y;
    return L.H * (0.13 + rnd() * 0.22);
  }

  // 触れた場所（または自然に）電気がたまる
  Z.addCharge = function (x, y, amt, kick) {
    if (x === undefined || x === null) { x = L.W * (0.12 + rnd() * 0.76); y = -1; }
    x = G.clamp(x, L.W * 0.06, L.W * 0.94);
    var best = null, bd = 1e9, i;
    for (i = 0; i < cells.length; i++) {
      var d = Math.abs(cells[i].x - x) + Math.abs(cells[i].y - y) * (y < 0 ? 0 : 0.6);
      if (d < bd) { bd = d; best = cells[i]; }
    }
    if (!best || (bd > L.W * 0.13 && cells.length < 8)) {
      best = { x: x, y: cloudY(y), l: 0, t: 0, kick: 0, ph: rnd() * 6.28, om: 2.0 + rnd() * 1.6, dx: (rnd() - 0.5) * 6, fz: rnd() * 2 };
      cells.push(best);
    }
    best.t = Math.min(1, best.t + amt * 3.2);
    if (kick) best.kick = 1;
    return best;
  };
  Z.clearCharge = function () { for (var i = 0; i < cells.length; i++) cells[i].t = 0; };
  Z.cellCount = function () { return cells.length; };

  // ---- 稲妻の形 ----
  function walk(x, y, x1, y1, bias, pts, maxLen) {
    var dir = bias, len = 0;
    pts.push([x, y]);
    while (y < y1 && len < maxLen) {
      var step = 9 + rnd() * 20;
      var tx = (x1 - x) / Math.max(60, y1 - y);
      dir = dir * 0.5 + (rnd() - 0.5) * 2.0 + tx * 0.9 + bias * 0.5;
      x += dir * step * 0.55; y += step * (0.5 + rnd() * 0.5);
      len += step;
      pts.push([x, y]);
    }
    return pts;
  }

  Z.strike = function (x0, yEnd) {
    var c, i, b, p;
    // いちばん電気のたまった所から
    var best = null;
    for (i = 0; i < cells.length; i++) if (!best || cells[i].l > best.l) best = cells[i];
    var ox = x0 !== undefined && x0 !== null ? x0 : (best ? best.x : L.W * 0.5);
    ox = G.clamp(ox, L.W * 0.14, L.W * 0.88);
    var oy = best ? G.clamp(best.y, L.H * 0.12, L.H * 0.34) : L.H * 0.22;
    var ex = G.clamp(ox + (rnd() - 0.5) * L.W * 0.22, L.W * 0.1, L.W * 0.92), ey = yEnd || L.H * 0.60;
    var main = walk(ox, oy, ex, ey, 0, [], 1e9);
    var segs = [{ pts: main, w: 1 }];
    for (i = 3; i < main.length - 3; i++) {
      if (rnd() < 0.20 && segs.length < 9) {
        var side = rnd() < 0.5 ? -1 : 1, left = ey - main[i][1];
        var br = walk(main[i][0], main[i][1], main[i][0] + side * left * 0.8, main[i][1] + left * (0.3 + rnd() * 0.4), side * 0.7, [], left * (0.25 + rnd() * 0.4));
        segs.push({ pts: br, w: 0.5 });
        if (rnd() < 0.45 && br.length > 5) {
          var k = 2 + ((rnd() * (br.length - 4)) | 0);
          segs.push({ pts: walk(br[k][0], br[k][1], br[k][0] - side * 80, br[k][1] + 120, -side * 0.5, [], 40 + rnd() * 70), w: 0.3 });
        }
      }
    }
    var x0b = 1e9, x1b = -1e9, y0b = 1e9, y1b = -1e9;
    for (b = 0; b < segs.length; b++) for (p = 0; p < segs[b].pts.length; p++) {
      var q = segs[b].pts[p];
      if (q[0] < x0b) x0b = q[0]; if (q[0] > x1b) x1b = q[0]; if (q[1] < y0b) y0b = q[1]; if (q[1] > y1b) y1b = q[1];
    }
    var pad = 34; x0b -= pad; y0b -= pad; x1b += pad; y1b += 6;
    var bw = x1b - x0b, bh = y1b - y0b;
    var cv = G.makeCanvas(bw * rs, bh * rs); c = cv.getContext('2d');
    c.setTransform(rs, 0, 0, rs, -x0b * rs, -y0b * rs);
    c.lineCap = 'round'; c.lineJoin = 'round';
    var passes = [[30, 'rgba(120,140,255,0.045)'], [17, 'rgba(140,160,255,0.08)'], [8, 'rgba(176,192,255,0.20)'], [3.4, 'rgba(214,224,255,0.55)'], [1.7, 'rgba(250,251,255,0.98)']];
    for (var ps = 0; ps < passes.length; ps++) {
      c.strokeStyle = passes[ps][1];
      for (b = 0; b < segs.length; b++) {
        var sg = segs[b];
        c.lineWidth = passes[ps][0] * (ps === 4 ? (0.55 + 0.75 * sg.w) : (0.35 + 0.65 * sg.w));
        c.globalAlpha = sg.w >= 1 ? 1 : (0.45 + 0.4 * sg.w);
        c.beginPath(); c.moveTo(sg.pts[0][0], sg.pts[0][1]);
        for (p = 1; p < sg.pts.length; p++) c.lineTo(sg.pts[p][0], sg.pts[p][1]);
        c.stroke();
      }
    }
    // 雲の中から出てくるので、上のはしはぼかす
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in';
    var mg = c.createLinearGradient(0, y0b, 0, y0b + pad + bh * 0.16);
    mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.35, 'rgba(0,0,0,0.25)'); mg.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = mg; c.fillRect(x0b, y0b, bw, bh);
    bolt = { cv: cv, x: x0b, y: y0b, w: bw, h: bh, t: 0, ox: ox, oy: oy, ex: main[main.length - 1][0], ey: ey, a: 0, f: 0 };
    Z.active = true; Z.boltX = ox; Z.boltEndX = bolt.ex;
    for (i = 0; i < cells.length; i++) cells[i].t = 0;
    return bolt;
  };

  var T_LEAD = 0.30, T_RISE = 0.16, T_HOLD = 0.16, T_END = 1.9;

  Z.update = function (dt, st) {
    var i, c, any = false;
    for (i = cells.length - 1; i >= 0; i--) {
      c = cells[i];
      c.l = G.approach(c.l, c.t, c.t > c.l ? 5 : (Z.active ? 9 : 1.2), dt);
      c.kick = Math.max(0, c.kick - dt * 2.2);
      c.x += c.dx * dt;
      if (c.l < 0.01 && c.t <= 0 && c.kick <= 0) { cells.splice(i, 1); continue; }
      any = true;
      // 雲の中の小さな放電（ゆっくり明滅する細い光）
      c.fz -= dt * (0.4 + c.l * 1.6);
      if (c.fz <= 0 && c.l > 0.3 && fil.length < 6) {
        c.fz = 0.8 + rnd() * 1.6;
        var pts = [], x = c.x + (rnd() - 0.5) * 30, y = c.y + (rnd() - 0.5) * 20, an = rnd() * 6.28, n = 5 + ((rnd() * 5) | 0);
        for (var k = 0; k < n; k++) { pts.push([x, y]); an += (rnd() - 0.5) * 1.5; x += Math.cos(an) * (12 + rnd() * 16); y += Math.sin(an) * (7 + rnd() * 9); }
        fil.push({ pts: pts, t: 0, life: 0.7 + rnd() * 0.4, a: 0.35 + 0.4 * c.l });
      }
    }
    for (i = fil.length - 1; i >= 0; i--) { fil[i].t += dt; if (fil[i].t > fil[i].life) fil.splice(i, 1); }
    if (bolt) {
      bolt.t += dt;
      var t = bolt.t;
      if (t < T_LEAD) { bolt.f = t / T_LEAD; bolt.a = 0.30; Z.flash = 0.10 * bolt.f; }
      else if (t < T_LEAD + T_RISE) { var u = (t - T_LEAD) / T_RISE; u = u * u * (3 - 2 * u); bolt.f = 1; bolt.a = 0.30 + 0.70 * u; Z.flash = 0.10 + 0.90 * u; }
      else if (t < T_LEAD + T_RISE + T_HOLD) { bolt.f = 1; bolt.a = 1; Z.flash = 1; }
      else { var d = t - (T_LEAD + T_RISE + T_HOLD); bolt.f = 1; bolt.a = Math.exp(-d * 3.6); Z.flash = Math.exp(-d * 2.8); }
      if (t > T_END) { bolt = null; Z.active = false; Z.flash = 0; }
    } else Z.flash = 0;
    Z.glowOn = any || fil.length > 0 || Z.flash > 0.004;
    Z.time = st.time;
  };

  // 雲の内側の光をつくる（低解像度）。mask = 雲の透け具合
  Z.composeGlow = function (mask) {
    if (!Z.glowOn) return false;
    var i, c, t = Z.time;
    gctx.globalCompositeOperation = 'source-over'; gctx.globalAlpha = 1;
    gctx.clearRect(0, 0, CW, CH);
    gctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < cells.length; i++) {
      c = cells[i];
      var sh = 0.62 + 0.38 * Math.sin(t * c.om + c.ph) * Math.sin(t * c.om * 0.37 + c.ph * 2);
      var a = c.l * sh * 0.50 + c.kick * 0.22;
      if (a < 0.004) continue;
      var r = L.W * (0.075 + 0.075 * c.l + 0.02 * c.kick);
      gctx.globalAlpha = a > 1 ? 1 : a;
      gctx.drawImage(blob, (c.x - r) * sx, (c.y - r * 0.72) * sy, r * 2 * sx, r * 1.44 * sy);
    }
    if (fil.length) {
      gctx.lineCap = 'round'; gctx.lineJoin = 'round'; gctx.lineWidth = 1.6;
      for (i = 0; i < fil.length; i++) {
        var f = fil[i], u = f.t / f.life;
        gctx.globalAlpha = Math.sin(u * 3.1416) * f.a;
        gctx.strokeStyle = 'rgb(236,240,255)';
        gctx.beginPath(); gctx.moveTo(f.pts[0][0] * sx, f.pts[0][1] * sy);
        for (var k = 1; k < f.pts.length; k++) gctx.lineTo(f.pts[k][0] * sx, f.pts[k][1] * sy);
        gctx.stroke();
      }
    }
    if (bolt && Z.flash > 0.004) {
      var R1 = L.W * 0.36, R2 = L.W * 0.85;
      gctx.globalAlpha = Math.min(1, Z.flash * 0.9);
      gctx.drawImage(blobBig, (bolt.ox - R1) * sx, (bolt.oy - R1 * 0.6) * sy, R1 * 2 * sx, R1 * 1.2 * sy);
      gctx.globalAlpha = Z.flash * 0.34;
      gctx.drawImage(blobBig, (bolt.ox - R2) * sx, (bolt.oy - R2 * 0.6) * sy, R2 * 2 * sx, R2 * 1.2 * sy);
    }
    gctx.globalAlpha = 1; gctx.globalCompositeOperation = 'destination-in';
    gctx.drawImage(mask, 0, 0);
    gctx.globalCompositeOperation = 'source-over';
    return true;
  };

  Z.drawGlow = function (ctx, a) {
    if (!Z.glowOn) return;
    ctx.globalCompositeOperation = 'lighter';
    if (a !== undefined) ctx.globalAlpha = a;
    ctx.drawImage(glowCv, 0, 0, CW, CH, 0, 0, L.W, L.skyH);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  Z.drawBolt = function (ctx, a) {
    if (!bolt) return;
    var al = bolt.a * (a === undefined ? 1 : a);
    if (al < 0.004) return;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al;
    var f = bolt.f;
    if (f >= 1) ctx.drawImage(bolt.cv, bolt.x, bolt.y, bolt.w, bolt.h);
    else { var sh = Math.max(1, Math.round(bolt.cv.height * f)); ctx.drawImage(bolt.cv, 0, 0, bolt.cv.width, sh, bolt.x, bolt.y, bolt.w, sh / rs); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };
})();
