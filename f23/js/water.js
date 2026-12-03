/* 鍾乳洞 — 水：しずく（ふくらむ・落ちる）、はね、池の波紋、池に映る景色 */
(function (g) {
  'use strict';
  var CV = g.CV, U = CV.U, V = CV.view, C = CV.cave, Lg = CV.light;
  var sstep = U.sstep;
  var GR = 9.8;

  var W = CV.water = {
    drops: [], parts: [], ripples: [], jets: [],
    onLand: null,
    stat: { refl: 0 }
  };
  var lt = [0, 0, 0];
  function lum(x, y, z) { Lg.at(x, y, z, lt); return (lt[0] * 0.5 + lt[1] * 0.35 + lt[2] * 0.15); }
  function litCol(b, a) {
    var k = Math.min(1, b);
    var r = 120 + 135 * k, gg = 105 + 140 * k, bb = 90 + 150 * k;
    return 'rgba(' + (r | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ',' + a.toFixed(3) + ')';
  }

  /* しずくを落とす */
  W.release = function (x, y, z, targetY, kind, src, fs) {
    this.drops.push({ x: x, y: y, z: z, vy: 0, ty: targetY, kind: kind, src: src, fs: fs || 1, py: y, age: 0 });
  };

  W.update = function (dt, speed) {
    var i, d;
    for (i = this.drops.length - 1; i >= 0; i--) {
      d = this.drops[i];
      var h = dt * d.fs;
      d.py = d.y; d.age += h;
      d.vy -= GR * h; d.y += d.vy * h;
      if (d.y <= d.ty) {
        d.y = d.ty;
        this.land(d);
        this.drops.splice(i, 1);
      }
    }
    for (i = this.parts.length - 1; i >= 0; i--) {
      var p = this.parts[i];
      p.vy -= GR * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt;
      if (p.life <= 0 || p.y < p.floor) this.parts.splice(i, 1);
    }
    for (i = this.ripples.length - 1; i >= 0; i--) {
      var r = this.ripples[i]; r.age += dt;
      if (r.age > 3.2) this.ripples.splice(i, 1);
    }
    for (i = this.jets.length - 1; i >= 0; i--) {
      var j = this.jets[i]; j.age += dt;
      if (j.age > 0.5) this.jets.splice(i, 1);
    }
    if (this.parts.length > 260) this.parts.splice(0, this.parts.length - 260);
    if (this.ripples.length > 40) this.ripples.splice(0, this.ripples.length - 40);
  };

  W.land = function (d) {
    var n, k, a, sp;
    if (d.kind === 'water') {
      this.ripples.push({ x: d.x, z: d.z, age: 0, amp: 1 });
      this.jets.push({ x: d.x, z: d.z, age: 0 });
      n = 4 + ((Math.random() * 3) | 0);
      for (k = 0; k < n; k++) {
        a = Math.random() * Math.PI * 2; sp = 0.25 + Math.random() * 0.35;
        this.parts.push({ x: d.x, y: d.ty, z: d.z, vx: Math.cos(a) * sp, vy: 0.6 + Math.random() * 0.7, vz: Math.sin(a) * sp, life: 0.5, floor: d.ty - 0.01, r: 0.003 });
      }
    } else {
      n = 3 + ((Math.random() * 4) | 0);
      for (k = 0; k < n; k++) {
        a = Math.random() * Math.PI * 2; sp = 0.35 + Math.random() * 0.6;
        this.parts.push({ x: d.x, y: d.ty + 0.005, z: d.z, vx: Math.cos(a) * sp, vy: 0.4 + Math.random() * 0.9, vz: Math.sin(a) * sp * 0.6, life: 0.6, floor: d.ty - 0.25, r: 0.0025 });
      }
      this.jets.push({ x: d.x, z: d.z, y: d.ty, age: 0, stone: true });
    }
    if (this.onLand) this.onLand(d);
  };

  /* 鍾乳石の先にふくらむしずく */
  W.drawTip = function (ctx, x, y, z, frac, fast) {
    var k = V.f / z;
    var rd = Math.max(1.1, 0.011 * k) * (0.45 + 0.55 * frac);
    var sx = V.sx(x, z), sy = V.sy(y, z) + rd * 0.8;
    var b = lum(x, y, z);
    if (b < 0.004) return;
    var al = Math.min(1, b * 3);
    ctx.fillStyle = 'rgba(40,36,32,' + (0.45 * al).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(sx, sy, rd * 0.92, rd, 0, 0, Math.PI * 2); ctx.fill();
    /* 光の点（光の方向へ） */
    var la = Lg.lantern, hx = la.x - x, hy = la.y - y, hl = Math.sqrt(hx * hx + hy * hy) || 1;
    var ox = hx / hl * rd * 0.45, oy = -hy / hl * rd * 0.45;
    ctx.fillStyle = litCol(b * 2, Math.min(1, b * 4));
    ctx.beginPath(); ctx.arc(sx + ox, sy + oy, Math.max(0.6, rd * 0.38), 0, Math.PI * 2); ctx.fill();
    /* 反対側にうつる光（水滴はレンズ） */
    ctx.fillStyle = litCol(b, Math.min(0.6, b * 1.5));
    ctx.beginPath(); ctx.arc(sx - ox * 0.8, sy - oy * 0.6 + rd * 0.25, Math.max(0.5, rd * 0.22), 0, Math.PI * 2); ctx.fill();
  };

  /* 落ちるしずく・はね（水面より上の物） */
  W.draw = function (ctx) {
    var i;
    ctx.save();
    ctx.lineCap = 'round';
    for (i = 0; i < this.drops.length; i++) {
      var d = this.drops[i], k = V.f / d.z;
      var b = lum(d.x, d.y, d.z);
      if (b < 0.004) continue;
      var rd = Math.max(0.9, 0.009 * k);
      var sx = V.sx(d.x, d.z), sy = V.sy(d.y, d.z), sy0 = V.sy(d.y - d.vy * 0.022, d.z);
      var al = Math.min(1, b * 3.5);
      ctx.strokeStyle = litCol(b * 1.6, al * 0.55);
      ctx.lineWidth = rd * 1.5;
      ctx.beginPath(); ctx.moveTo(sx, Math.min(sy0, sy - rd)); ctx.lineTo(sx, sy); ctx.stroke();
      ctx.fillStyle = litCol(b * 2.4, al);
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.7, rd * 0.7), 0, Math.PI * 2); ctx.fill();
    }
    for (i = 0; i < this.parts.length; i++) {
      var p = this.parts[i], kp = V.f / p.z;
      var bp = lum(p.x, p.y, p.z);
      if (bp < 0.006) continue;
      var rp = Math.max(0.6, p.r * kp);
      ctx.fillStyle = litCol(bp * 2, Math.min(1, bp * 3) * Math.min(1, p.life * 3));
      ctx.beginPath(); ctx.arc(V.sx(p.x, p.z), V.sy(p.y, p.z), rp, 0, Math.PI * 2); ctx.fill();
    }
    /* 石の上のはねたしずくの光 */
    for (i = 0; i < this.jets.length; i++) {
      var j = this.jets[i];
      if (!j.stone) continue;
      var bj = lum(j.x, j.y, j.z); if (bj < 0.01) continue;
      var kj = V.f / j.z, a = (1 - j.age / 0.5);
      ctx.fillStyle = litCol(bj * 2, Math.min(1, bj * 2) * a * 0.8);
      ctx.beginPath(); ctx.ellipse(V.sx(j.x, j.z), V.sy(j.y, j.z), Math.max(1, 0.03 * kj * (0.5 + j.age * 2)), Math.max(0.5, 0.006 * kj), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  /* 水面のしずく・波紋 */
  W.drawPool = function (ctx) {
    var Yw = C.Yw, i;
    ctx.save();
    for (i = 0; i < this.ripples.length; i++) {
      var r = this.ripples[i], z = r.z, k = V.f / z;
      var b = lum(r.x, Yw + 0.3, z);
      if (b < 0.004) continue;
      var cx = V.sx(r.x, z), cy = V.sy(Yw, z);
      for (var n = 0; n < 3; n++) {
        var ag = r.age - n * 0.16;
        if (ag <= 0) continue;
        var rho = 0.012 + 0.26 * ag;
        var amp = Math.exp(-ag * 1.3) / (1 + rho * 9) * (n === 0 ? 1 : 0.6);
        if (amp < 0.01) continue;
        var rx = rho * k, ry = rho * V.f * (-Yw) / (z * z);
        ctx.lineWidth = Math.max(0.6, 0.012 * k * (1 - n * 0.2));
        ctx.strokeStyle = 'rgba(0,0,0,' + Math.min(0.5, amp * 0.9).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(cx, cy + ctx.lineWidth * 0.6, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = litCol(b * 2, Math.min(0.85, amp * Math.min(1, b * 4)));
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    for (i = 0; i < this.jets.length; i++) {
      var j = this.jets[i];
      if (j.stone) continue;
      var bj = lum(j.x, Yw + 0.1, j.z); if (bj < 0.006) continue;
      var kj = V.f / j.z, t = j.age;
      var h = Math.max(0, 0.05 * Math.sin(Math.min(1, t / 0.3) * Math.PI));
      var x = V.sx(j.x, j.z), y0 = V.sy(Yw, j.z), y1 = V.sy(Yw + h, j.z);
      ctx.strokeStyle = litCol(bj * 2, Math.min(1, bj * 3) * (1 - t / 0.5));
      ctx.lineWidth = Math.max(0.8, 0.008 * kj); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
      if (t > 0.12 && t < 0.45) {
        var yd = V.sy(Yw + 0.05 + 0.05 * Math.sin((t - 0.12) / 0.33 * Math.PI), j.z);
        ctx.fillStyle = litCol(bj * 2.4, Math.min(1, bj * 3));
        ctx.beginPath(); ctx.arc(x, yd, Math.max(0.7, 0.006 * kj), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  };

  /* ---------- 池に映る景色 ---------- */
  var mask = null, refl = null, rs = 1, yM = 0, yTop = 0, yBot = 0;
  var span = [0, 0];
  W.buildMask = function () {
    var Wc = V.W, Hc = V.H;
    rs = Math.max(0.5, Math.min(1, V.dpr * 0.5));
    var mw = Math.ceil(Wc * rs), mh = Math.ceil(Hc * rs);
    if (!mask) { mask = U.makeCanvas(mw, mh); refl = U.makeCanvas(mw, mh); }
    mask.width = refl.width = mw; mask.height = refl.height = mh;
    var c = mask.getContext('2d'), img = c.createImageData(mw, mh), d = img.data;
    var Yw = C.Yw;
    yM = V.sy(Yw, 13.2);
    yTop = 1e9; yBot = -1;
    for (var y = 0; y < mh; y++) {
      var sy = (y + 0.5) / rs;
      var dyv = -(sy - V.cy) / V.f;
      if (dyv >= -0.002) continue;
      var sinT = -dyv / Math.sqrt(1 + dyv * dyv);
      var R = 0.02 + 0.98 * Math.pow(1 - sinT, 5);
      var A = Math.min(1, R * 1.45 + 0.07);
      for (var x = 0; x < mw; x++) {
        var sx = (x + 0.5) / rs;
        var dxv = (sx - V.cx) / V.f, l = Math.sqrt(dxv * dxv + dyv * dyv + 1);
        var tw = Yw / (dyv / l);
        var ts = C.tAt(sx, sy);
        /* 岸のふちは、格子のなめらかな値ではなく画素ごとに調べる（階段状にならないように） */
        C.tSpan(sx, sy, span);
        if (span[0] < tw + 0.05 && span[1] > tw - 0.05) {
          var ex = C.march(dxv / l, dyv / l, 1 / l, Math.max(0.05, tw - 1.6));
          ts = ex < 0 ? (ex === -2 ? 0 : 99) : ex;
        }
        if (ts <= tw) continue;
        var a = A * sstep(0, 0.04, ts - tw);
        d[(y * mw + x) * 4 + 3] = a * 255;
        if (sy < yTop) yTop = sy;
        if (sy > yBot) yBot = sy;
      }
    }
    c.putImageData(img, 0, 0);
    /* 手前に立つ静かな石の上には映さない */
    var sa = CV.forms && CV.forms.alpha;
    if (sa) { c.globalCompositeOperation = 'destination-out'; c.drawImage(sa, 0, 0, sa.width, sa.height, 0, 0, Wc * rs, Hc * rs); c.globalCompositeOperation = 'source-over'; }
    if (yTop < yM) yM = yTop - 1;
  };
  W.reflect = function (ctx, src, occ) {
    if (!mask || yBot < 0) return;
    var t0 = U.now();
    var rc = refl.getContext('2d');
    var y0 = Math.max(yM, yTop - 2), y1 = Math.min(V.H, yBot + 2);
    var s0 = Math.max(0, 2 * yM - y1);
    rc.setTransform(1, 0, 0, 1, 0, 0);
    rc.globalCompositeOperation = 'source-over';
    rc.clearRect(0, 0, refl.width, refl.height);
    if (yM - s0 > 1) {
      rc.setTransform(rs, 0, 0, -rs, 0, 2 * yM * rs);
      var dpr = src.width / V.W;
      rc.drawImage(src, 0, s0 * dpr, src.width, (yM - s0) * dpr, 0, s0, V.W, yM - s0);
      rc.setTransform(1, 0, 0, 1, 0, 0);
    }
    rc.globalCompositeOperation = 'destination-in';
    rc.drawImage(mask, 0, 0);
    /* 育つ石（水より手前）の上には映さない */
    if (occ) {
      rc.globalCompositeOperation = 'destination-out';
      for (var i = 0; i < occ.length; i++) {
        var f = occ[i]; if (!f.msk) continue;
        rc.drawImage(f.msk, 0, 0, f.sprW, f.sprH, f.sprX * rs, f.sprY * rs, f.sprW / f.sprS * rs, f.sprH / f.sprS * rs);
      }
    }
    rc.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(refl, 0, y0 * rs, refl.width, (y1 - y0) * rs, 0, y0, V.W, y1 - y0);
    ctx.restore();
    this.stat.refl = U.now() - t0;
  };
  /* 水面の上の点が池に映る位置（池でなければ null） */
  W.mirror = function (x, y, z) {
    var Yw = C.Yw;
    if (y <= Yw) return null;
    var my = 2 * Yw - y;
    var sx = V.sx(x, z), sy = V.sy(my, z);
    if (sx < 0 || sx >= V.W || sy < 0 || sy >= V.H || !mask) return null;
    /* 水の上か（格子で確かめる） */
    var dyv = -(sy - V.cy) / V.f; if (dyv >= 0) return null;
    var dxv = (sx - V.cx) / V.f, l = Math.sqrt(dxv * dxv + dyv * dyv + 1);
    var tw = Yw / (dyv / l), ts = C.tAt(sx, sy);
    if (ts <= tw) return null;
    var sinT = -dyv / Math.sqrt(1 + dyv * dyv);
    var R = Math.min(1, (0.02 + 0.98 * Math.pow(1 - sinT, 5)) * 1.45 + 0.07);
    return { sx: sx, sy: sy, R: R };
  };
  /* 落ちるしずくの映り */
  W.drawDropReflections = function (ctx) {
    ctx.save();
    for (var i = 0; i < this.drops.length; i++) {
      var d = this.drops[i];
      if (d.kind !== 'water') continue;
      var m = this.mirror(d.x, d.y, d.z); if (!m) continue;
      var b = lum(d.x, d.y, d.z); if (b < 0.004) continue;
      var k = V.f / d.z, rd = Math.max(0.8, 0.009 * k);
      ctx.fillStyle = litCol(b * 2, Math.min(1, b * 3) * m.R);
      ctx.beginPath(); ctx.arc(m.sx, m.sy, rd * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };
  W.isWaterAt = function (sx, sy) {
    var dyv = -(sy - V.cy) / V.f; if (dyv >= 0) return false;
    var dxv = (sx - V.cx) / V.f, l = Math.sqrt(dxv * dxv + dyv * dyv + 1);
    return C.tAt(sx, sy) > C.Yw / (dyv / l);
  };
})(window);
