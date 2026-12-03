/* 窓ガラスの水滴：小さなしずくがつき、大きくなったしずくは止まったり流れたりしながら落ち、
   通り道のしずくをぬぐっていく。しずくは景色をさかさまに映すので、下が明るく上が暗い。 */
'use strict';
(function () {
  var X = G.glass = {};
  var L, rs, cv, c, bead, brush, fogG, runners = [], acc = 0, racc = 0, fadeT = 0, amount = 0;
  X.fogA = 0;   // 窓の下のほうのくもり具合（めやす）
  var rnd = Math.random;

  function makeBead(S) {
    var b = G.makeCanvas(S, S), k = b.getContext('2d'), h = S / 2, R = h - 2;
    k.save(); k.beginPath(); k.arc(h, h, R, 0, 6.2832); k.clip();
    var g = k.createLinearGradient(0, h - R, 0, h + R);
    g.addColorStop(0, 'rgba(8,16,30,0.46)'); g.addColorStop(0.46, 'rgba(8,16,30,0.10)');
    g.addColorStop(0.60, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0.66)');
    k.fillStyle = g; k.fillRect(0, 0, S, S);
    k.restore();
    k.strokeStyle = 'rgba(6,12,24,0.34)'; k.lineWidth = S / 26; k.beginPath(); k.arc(h, h, R, 0, 6.2832); k.stroke();
    k.fillStyle = 'rgba(255,255,255,0.88)';
    k.beginPath(); k.ellipse(h - R * 0.32, h - R * 0.38, R * 0.22, R * 0.13, -0.6, 0, 6.2832); k.fill();
    return b;
  }

  X.init = function (Lx, rsx) {
    L = Lx; rs = rsx;
    cv = G.makeCanvas(L.W * rs, L.H * rs); c = cv.getContext('2d');
    c.setTransform(rs, 0, 0, rs, 0, 0);
    bead = makeBead(56);
    runners = []; acc = 0; racc = 0; amount = 0; X.fogA = 0;
    // ぬぐう指（ふちのやわらかい丸）
    brush = G.makeCanvas(64, 64); var bk = brush.getContext('2d'), bg = bk.createRadialGradient(32, 32, 0, 32, 32, 32);
    bg.addColorStop(0, 'rgba(0,0,0,1)'); bg.addColorStop(0.55, 'rgba(0,0,0,0.9)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    bk.fillStyle = bg; bk.fillRect(0, 0, 64, 64);
    // 雨の日の窓のくもり：下のほうほど濃い（雷の空はくもらせない）
    var y0 = L.ft, y1 = L.viewB;
    fogG = c.createLinearGradient(0, y0 + (y1 - y0) * 0.36, 0, y1);
    fogG.addColorStop(0, 'rgba(214,222,232,0)'); fogG.addColorStop(0.45, 'rgba(214,222,232,0.014)'); fogG.addColorStop(1, 'rgba(214,222,232,0.032)');
  };

  X.update = function (dt, st) {
    var rain = st.rain, W = L.W, x, y, r, i;
    var x0 = L.fl, x1 = W - L.fl, y0 = L.ft, y1 = L.viewB;
    if (rain > 0.02) {
      acc += dt * (5 + 30 * rain);
      while (acc >= 1) {
        acc -= 1;
        x = x0 + rnd() * (x1 - x0); y = y0 + rnd() * (y1 - y0); r = 1.3 + rnd() * rnd() * 4.4;
        c.drawImage(bead, x - r, y - r, r * 2, r * 2);
      }
      racc += dt * (0.2 + 1.4 * rain);
      while (racc >= 1) {
        racc -= 1;
        if (runners.length < 14) runners.push({ x: x0 + 8 + rnd() * (x1 - x0 - 16), y: y0 + rnd() * (y1 - y0) * 0.6, r: 5 + rnd() * 3.6, vy: 0, vmax: 150 + rnd() * 330, stick: 0.2 + rnd() * 1.4, ph: rnd() * 6.28, tr: 0 });
      }
      amount = Math.min(1, amount + dt * 0.12);
    }
    for (i = runners.length - 1; i >= 0; i--) {
      var q = runners[i];
      if (q.stick > 0) { q.stick -= dt; q.vy = G.approach(q.vy, 0, 9, dt); }
      else { q.vy = G.approach(q.vy, q.vmax, 2.2, dt); if (rnd() < dt * 0.55) q.stick = 0.15 + rnd() * 0.9; }
      var dy = q.vy * dt;
      if (dy > 0.02) {
        // ほぼまっすぐ落ちる（ときどき少しだけ横にずれる）。通り道は、くもりを半分ほどだけぬぐう
        q.y += dy; q.x += Math.sin(q.y * 0.021 + q.ph) * dy * 0.07;
        q.st = (q.st || 0) + dy;
        if (q.st > q.r * 0.6) {
          q.st = 0;
          c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 0.32;
          c.beginPath(); c.arc(q.x, q.y - q.r * 0.3, q.r * 1.05, 0, 6.2832); c.fill();
          c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        }
        q.tr += dy;
        if (q.tr > 10 + rnd() * 16) {
          q.tr = 0; r = 0.8 + rnd() * 1.3;
          c.drawImage(bead, q.x - r + (rnd() - 0.5) * 2, q.y - q.r * 1.8 - r, r * 2, r * 2);
          q.r -= 0.05;
        }
      }
      if (q.y - q.r * 2 > y1 || q.r < 2.6) runners.splice(i, 1);
    }
    // 乾いていく
    fadeT += dt;
    if (fadeT > 1.2 && amount > 0) {
      fadeT = 0;
      var f = rain > 0.02 ? 0.03 : 0.05 + 0.06 * (1 - st.gloom);
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,' + f.toFixed(3) + ')';
      c.fillRect(0, 0, W, L.H); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000';
      X.fogA *= 1 - f;
      if (rain > 0.08 && X.fogA < 0.42) { var fk = Math.min(1, rain * 1.6); c.globalAlpha = fk; c.fillStyle = fogG; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.globalAlpha = 1; c.fillStyle = '#000'; X.fogA += 0.032 * fk * (1 - X.fogA); }
      if (rain <= 0.02) {
        amount = Math.max(0, amount - f * 0.5);
        if (amount <= 0) c.clearRect(0, 0, W, L.H);
      }
    }
  };

  // 指でぬぐう：通ったところの水滴とくもりをとる。a = 強さ（0..1）
  X.wipe = function (xa, ya, xb, yb, a) {
    if (!c || (amount <= 0 && !runners.length)) return;
    var k = Math.min(L.W, L.H) / 1024, r = 44 * k, d = Math.hypot(xb - xa, yb - ya), n = Math.max(1, Math.ceil(d / (r * 0.35))), i;
    c.globalCompositeOperation = 'destination-out'; c.globalAlpha = a === undefined ? 1 : a;
    for (i = 0; i <= n; i++) { var t = i / n; c.drawImage(brush, xa + (xb - xa) * t - r, ya + (yb - ya) * t - r, r * 2, r * 2); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    for (i = runners.length - 1; i >= 0; i--) { // ぬぐった所を流れていた大きなしずくも消える
      var q = runners[i], u = G.clamp01(((q.x - xa) * (xb - xa) + (q.y - ya) * (yb - ya)) / (d * d || 1));
      if (Math.hypot(q.x - (xa + (xb - xa) * u), q.y - (ya + (yb - ya) * u)) < r * 0.8 && (a === undefined || a > 0.5)) runners.splice(i, 1);
    }
  };

  X.draw = function (ctx, st) {
    if (amount <= 0 && !runners.length) return;
    ctx.globalAlpha = Math.min(1, 0.50 + 0.30 * (1 - st.gloom) + 0.25 * st.flash);
    if (amount > 0) ctx.drawImage(cv, 0, 0, L.W, L.H);
    for (var i = 0; i < runners.length; i++) {
      var q = runners[i];
      ctx.drawImage(bead, q.x - q.r, q.y - q.r * 1.7, q.r * 2, q.r * 2.7);
    }
    ctx.globalAlpha = 1;
  };
})();
