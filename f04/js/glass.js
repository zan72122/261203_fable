/* 窓ガラスの水滴：小さなしずくがつき、大きくなったしずくは止まったり流れたりしながら落ち、
   通り道のしずくをぬぐっていく。しずくは景色をさかさまに映すので、下が明るく上が暗い。 */
'use strict';
(function () {
  var X = G.glass = {};
  var L, rs, cv, c, bead, runners = [], acc = 0, racc = 0, fadeT = 0, amount = 0;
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
    runners = []; acc = 0; racc = 0; amount = 0;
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
        q.y += dy; q.x += Math.sin(q.y * 0.043 + q.ph) * dy * 0.24;
        c.globalCompositeOperation = 'destination-out';
        c.beginPath(); c.arc(q.x, q.y - q.r * 0.3, q.r * 1.3, 0, 6.2832); c.fill();
        c.globalCompositeOperation = 'source-over';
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
      if (rain <= 0.02) {
        amount = Math.max(0, amount - f * 0.5);
        if (amount <= 0) c.clearRect(0, 0, W, L.H);
      }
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
