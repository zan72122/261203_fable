/* 雨・はね・波紋・空気中の水の粒・手前の枝としずく */
(function () {
  'use strict';
  var NJ = window.NJ;
  var clamp = NJ.clamp, smooth = NJ.smooth, lerp = NJ.lerp;
  var TAU = Math.PI * 2;

  /* ---------- 水の粒のスプライト ---------- */
  function dropSprite(r, lit) {
    var s = Math.ceil(r * 2 + 6), c = NJ.canvas(s, s), x = c.getContext('2d'), m = s / 2, g;
    // 水の粒は小さなレンズ: 景色が上下さかさまに映る（上が暗い地面、下が明るい空）
    x.save(); x.beginPath(); x.arc(m, m, r, 0, TAU); x.clip();
    g = x.createLinearGradient(0, m - r, 0, m + r);
    if (lit) {
      g.addColorStop(0, 'rgba(70,96,70,0.34)'); g.addColorStop(0.42, 'rgba(210,222,214,0.20)');
      g.addColorStop(0.62, 'rgba(255,252,236,0.62)'); g.addColorStop(1, 'rgba(255,255,255,0.96)');
    } else {
      g.addColorStop(0, 'rgba(34,48,48,0.50)'); g.addColorStop(0.42, 'rgba(120,134,142,0.20)');
      g.addColorStop(0.64, 'rgba(206,214,222,0.44)'); g.addColorStop(1, 'rgba(238,243,248,0.74)');
    }
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    g = x.createRadialGradient(m, m + r * 0.5, r * 0.02, m, m + r * 0.36, r * 0.62);
    g.addColorStop(0, lit ? 'rgba(255,255,255,1)' : 'rgba(250,252,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    // ふちは光が曲がって暗く見える
    g = x.createRadialGradient(m, m, r * 0.62, m, m, r);
    g.addColorStop(0, 'rgba(30,44,52,0)'); g.addColorStop(0.8, lit ? 'rgba(60,70,60,0.16)' : 'rgba(30,44,52,0.30)');
    g.addColorStop(1, lit ? 'rgba(70,80,60,0.34)' : 'rgba(24,36,44,0.55)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.restore();
    // やわらかい外ぶち
    x.globalCompositeOperation = 'destination-in';
    g = x.createRadialGradient(m, m, r * 0.86, m, m, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.globalCompositeOperation = 'source-over';
    x.save(); x.translate(m - r * 0.34, m - r * 0.40); x.rotate(-0.7);
    x.fillStyle = lit ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.86)';
    x.beginPath(); x.ellipse(0, 0, r * 0.2, r * 0.12, 0, 0, TAU); x.fill(); x.restore();
    return c;
  }
  function pendantSprite(r, lit) {
    var w = Math.ceil(r * 2 + 8), h = Math.ceil(r * 2.9 + 8), c = NJ.canvas(w, h), x = c.getContext('2d');
    var m = w / 2, cy = h - 4 - r, g;
    function path() {
      x.beginPath(); x.moveTo(m, cy - r * 1.85);
      x.bezierCurveTo(m + r * 0.22, cy - r * 1.05, m + r, cy - r * 0.78, m + r, cy);
      x.arc(m, cy, r, 0, Math.PI);
      x.bezierCurveTo(m - r, cy - r * 0.78, m - r * 0.22, cy - r * 1.05, m, cy - r * 1.85);
      x.closePath();
    }
    g = x.createRadialGradient(m, cy - r * 0.1, r * 0.1, m, cy - r * 0.2, r * 1.25);
    if (lit) { g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.62, 'rgba(255,255,246,0.2)'); g.addColorStop(0.9, 'rgba(255,248,224,0.7)'); g.addColorStop(1, 'rgba(255,250,230,0.85)'); }
    else { g.addColorStop(0, 'rgba(226,232,238,0.08)'); g.addColorStop(0.62, 'rgba(200,210,220,0.14)'); g.addColorStop(0.9, 'rgba(60,76,92,0.5)'); g.addColorStop(1, 'rgba(50,64,80,0.62)'); }
    x.fillStyle = g; path(); x.fill();
    x.save(); path(); x.clip();
    g = x.createRadialGradient(m, cy + r * 0.62, r * 0.04, m, cy + r * 0.42, r * 0.8);
    g.addColorStop(0, lit ? 'rgba(255,255,255,0.98)' : 'rgba(244,248,252,0.66)');
    g.addColorStop(0.5, lit ? 'rgba(255,252,240,0.5)' : 'rgba(226,232,240,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    g = x.createLinearGradient(0, cy - r * 1.8, 0, cy);
    g.addColorStop(0, lit ? 'rgba(50,90,40,0.34)' : 'rgba(26,44,34,0.46)'); g.addColorStop(1, 'rgba(30,50,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.restore();
    x.save(); x.translate(m - r * 0.38, cy - r * 0.42); x.rotate(-0.8);
    x.fillStyle = lit ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.85)';
    x.beginPath(); x.ellipse(0, 0, r * 0.2, r * 0.36, 0, 0, TAU); x.fill(); x.restore();
    c.anchorY = (cy - r * 1.85);       // つけ根の位置
    return c;
  }
  function glowSprite(col, size, core) {
    return NJ.radial(size, col, function (r) { return core * Math.exp(-r * r * 5.2) * (1 - r * r); });
  }
  function starSprite(size) {
    var c = NJ.canvas(size, size), x = c.getContext('2d'), m = size / 2, g, i;
    g = x.createRadialGradient(m, m, 0, m, m, m * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,252,236,0.5)'); g.addColorStop(1, 'rgba(255,250,230,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    for (i = 0; i < 2; i++) {
      x.save(); x.translate(m, m); x.rotate(i * Math.PI / 2 + 0.26);
      g = x.createLinearGradient(-m, 0, m, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath(); x.moveTo(-m, 0); x.quadraticCurveTo(0, -size * 0.035, m, 0); x.quadraticCurveTo(0, size * 0.035, -m, 0); x.fill();
      x.restore();
    }
    return c;
  }

  NJ.buildFx = function (G, L) {
    var W = G.W, H = G.H, U = G.U, yh = G.yh;
    var F = {};
    var rnd = NJ.rng(4242);
    var sc = [0, 0, 0];

    F.drop = [dropSprite(6 * U, false), dropSprite(11 * U, false), dropSprite(18 * U, false)];
    F.dropLit = [dropSprite(6 * U, true), dropSprite(11 * U, true), dropSprite(18 * U, true)];
    F.hue = [];
    for (var hI = 0; hI < 12; hI++) { NJ.spectrum((hI + 0.5) / 12, sc); F.hue.push(glowSprite([sc[0], sc[1], sc[2]], 64, 0.95)); }
    F.star = starSprite(96);
    F.warm = glowSprite([255, 240, 200], 128, 0.8);
    F.white = glowSprite([255, 255, 255], 64, 1);
    F.pend = pendantSprite(15 * U, false);
    F.pendLit = pendantSprite(15 * U, true);

    /* ================= 雨 ================= */
    var NR = 560;
    var rx = new Float32Array(NR), ry = new Float32Array(NR), rg = new Float32Array(NR), rl = new Uint8Array(NR), ron = new Uint8Array(NR);
    var LAY = [
      { sp: 0.95, len: 0.020, lw: 1.0, a: 0.20, g0: 0.61, g1: 0.67 },
      { sp: 1.45, len: 0.040, lw: 1.35, a: 0.24, g0: 0.67, g1: 0.82 },
      { sp: 2.05, len: 0.075, lw: 2.0, a: 0.27, g0: 0.82, g1: 1.08 }
    ];
    function respawn(i, anyY) {
      var l = rl[i], ly = LAY[l];
      rx[i] = (rnd() * 1.3 - 0.05) * W;
      rg[i] = lerp(ly.g0, ly.g1, rnd()) * H;
      ry[i] = anyY ? rnd() * rg[i] : -rnd() * 0.25 * H;
      ron[i] = 1;
    }
    for (var i0 = 0; i0 < NR; i0++) { rl[i0] = i0 % 10 < 4 ? 0 : (i0 % 10 < 8 ? 1 : 2); respawn(i0, true); }

    var splashes = [];    // 地面のはね
    var ripples = [];     // 水たまりの波紋
    F.ripples = ripples; F.splashes = splashes;
    var pd = L.puddle;
    F.addRipple = function (x, y, size, strength) {
      if (ripples.length > 46) ripples.shift();
      ripples.push({ x: x, y: y, t: 0, life: 1.5 + size * 0.8, s: size, k: strength || 1 });
    };
    F.addSplash = function (x, y, size) {
      if (splashes.length > 70) splashes.shift();
      splashes.push({ x: x, y: y, t: 0, life: 0.30 + size * 0.12, s: size });
    };
    F.inPuddle = function (x, y) {
      if (x < pd.x0 || x > pd.x1 || y < pd.y0 || y > pd.y1) return false;
      return pd.e(x, y) < 0.86;
    };
    F.hit = function (x, y, size) {       // 水が地面に落ちた
      if (F.inPuddle(x, y)) F.addRipple(x, y, size, 1);
      else if (y > yh + 0.01 * H) F.addSplash(x, y, size);
    };

    F.rainUpdate = function (dt, inten, wind) {
      var act = Math.floor(NR * clamp(inten, 0, 1));
      for (var i = 0; i < NR; i++) {
        if (!ron[i]) { if (i < act) respawn(i, false); continue; }
        var ly = LAY[rl[i]], v = ly.sp * H * dt;
        ry[i] += v; rx[i] -= v * wind;
        if (ry[i] >= rg[i]) {
          if (rl[i] > 0 && rnd() < 0.55) F.hit(rx[i], rg[i], rl[i] === 2 ? 1 : 0.55);
          else if (rl[i] === 2) F.hit(rx[i], rg[i], 1);
          if (i < act) respawn(i, false); else ron[i] = 0;
        }
      }
      // 水たまりには雨つぶが次々おちる
      if (inten > 0.02 && rnd() < inten * dt * 26) {
        var px = lerp(pd.x0, pd.x1, rnd()), py = lerp(pd.y0, pd.y1, rnd());
        if (F.inPuddle(px, py)) F.addRipple(px, py, 0.5 + rnd() * 0.5, 0.7);
      }
      var j;
      for (j = splashes.length - 1; j >= 0; j--) { splashes[j].t += dt; if (splashes[j].t > splashes[j].life) splashes.splice(j, 1); }
      for (j = ripples.length - 1; j >= 0; j--) { ripples[j].t += dt; if (ripples[j].t > ripples[j].life) ripples.splice(j, 1); }
    };
    F.rainDraw = function (ctx, wind, fade) {
      ctx.lineCap = 'round';
      for (var l = 0; l < 3; l++) {
        var ly = LAY[l], len = ly.len * H, n = 0;
        ctx.beginPath();
        for (var i = l === 0 ? 0 : 0; i < NR; i++) {
          if (rl[i] !== l || !ron[i]) continue;
          ctx.moveTo(rx[i], ry[i]); ctx.lineTo(rx[i] + len * wind, ry[i] - len); n++;
        }
        if (!n) continue;
        ctx.strokeStyle = 'rgba(214,222,230,' + (ly.a * fade).toFixed(3) + ')';
        ctx.lineWidth = ly.lw * U * 1.25;
        ctx.stroke();
      }
    };
    F.splashDraw = function (ctx) {
      var n = splashes.length;
      if (!n) return;
      ctx.lineCap = 'round';
      for (var i = 0; i < n; i++) {
        // 小さな水の輪と、はね上がるしぶき
        var s = splashes[i], k = s.t / s.life, ps = (0.45 + (s.y - yh) / (H - yh) * 1.5) * s.s;
        var rad = (2 + 10 * k) * U * ps, a = 0.6 * (1 - k);
        ctx.strokeStyle = 'rgba(226,232,238,' + a.toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 1.2 * U * ps);
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rad, rad * 0.3, 0, 0, TAU); ctx.stroke();
        var up = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 9 * U * ps;
        ctx.fillStyle = 'rgba(236,242,246,' + (a * 1.2).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y - up, Math.max(0.9, 1.5 * U * ps), 0, TAU);
        ctx.arc(s.x - rad * 0.7, s.y - up * 0.6, Math.max(0.7, 1.0 * U * ps), 0, TAU);
        ctx.arc(s.x + rad * 0.8, s.y - up * 0.5, Math.max(0.7, 1.0 * U * ps), 0, TAU);
        ctx.fill();
      }
    };
    F.rippleDraw = function (ctx, bright) {
      var n = ripples.length;
      for (var i = 0; i < n; i++) {
        var r = ripples[i], k = r.t / r.life;
        var persp = 0.5 + (r.y - pd.y0) / (pd.y1 - pd.y0) * 0.9;
        var rad = (6 + 78 * Math.pow(k, 0.7) * r.s) * U * persp;
        var a = (1 - k) * (1 - k) * 0.55 * r.k;
        ctx.lineWidth = Math.max(1, 2.2 * U * (1 - k * 0.6));
        ctx.strokeStyle = 'rgba(' + bright + ',' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * 0.26, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(10,16,22,' + (a * 0.55).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(r.x, r.y + 1.6 * U, rad * 0.96, rad * 0.25, 0, 0, TAU); ctx.stroke();
        if (k > 0.25) {
          var rad2 = rad * 0.58;
          ctx.strokeStyle = 'rgba(' + bright + ',' + (a * 0.6).toFixed(3) + ')';
          ctx.beginPath(); ctx.ellipse(r.x, r.y, rad2, rad2 * 0.26, 0, 0, TAU); ctx.stroke();
        }
      }
    };

    /* ================= 空気中の水の粒（大きさだけ誇張） ================= */
    var ND = 250;
    var D = [];
    var bandMid = (G.dIn + G.dOut) * 0.5, bandHalf = (G.dOut - G.dIn) * 0.5;
    for (var d0 = 0; d0 < ND; d0++) {
      var o = { z: Math.pow(rnd(), 1.6), ph: rnd() * TAU, tw: 0.6 + rnd() * 1.6, band: d0 < ND * 0.56 };
      if (o.band) {
        o.th = lerp(G.thMin - 0.02, G.thMax + 0.02, rnd());
        o.del = bandMid + (rnd() + rnd() + rnd() - 1.5) / 1.5 * bandHalf * 1.25;
        o.dth = (rnd() - 0.5) * 0.004;
      } else {
        o.x = rnd() * W; o.y = rnd() * H * 0.80;
        o.vx = -(4 + rnd() * 8) * U; o.vy = (1 + rnd() * 3) * U;
      }
      o.r = (2.4 + 8.8 * o.z) * U;
      o.si = o.r < 4.5 * U ? 0 : (o.r < 8 * U ? 1 : 2);
      o.a = 0.5 + 0.5 * rnd();
      D.push(o);
    }
    D.sort(function (a, b) { return a.z - b.z; });
    // 雨粒が減っていくとき、どの粒から消えるか（消える順のしきい値）
    var rc = NJ.rng(31337);
    for (var dc = 0; dc < ND; dc++) D[dc].cut = 0.05 + 0.9 * rc();
    F.drops = D;
    /* lightFn(th) → その方角にさしている日の光の量 0..1 */
    F.dropsUpdate = function (dt, time) {
      for (var i = 0; i < ND; i++) {
        var o = D[i];
        if (o.band) {
          o.th += o.dth * dt;
          if (o.th < G.thMin - 0.03) o.th = G.thMax + 0.02; if (o.th > G.thMax + 0.03) o.th = G.thMin - 0.02;
          var rr = (o.del + 0.25 * Math.sin(time * 0.5 * o.tw + o.ph)) * G.k;
          o.x = G.Ax + Math.cos(o.th) * rr; o.y = G.Ay - Math.sin(o.th) * rr + Math.sin(time * 0.8 * o.tw + o.ph * 2) * 2.5 * U;
          o.cth = o.th; o.cdel = o.del;
        } else {
          o.x += o.vx * dt + Math.sin(time * 0.6 * o.tw + o.ph) * 3 * U * dt;
          o.y += o.vy * dt;
          if (o.x < -30 * U) o.x = W + 30 * U; if (o.y > H * 0.82) { o.y = -20 * U; o.x = rnd() * W; }
          var dx = o.x - G.Ax, dy = G.Ay - o.y;
          o.cth = Math.atan2(dy, dx); o.cdel = Math.sqrt(dx * dx + dy * dy) / G.k;
        }
      }
    };
    /* frac: 空気中に残っている粒の割合（1=雨上がりすぐ, 0=すっかり消えた）。粒はひとつずつ下へ落ちて消える */
    F.dropsDraw = function (ctx, vis, lightFn, time, colorGain, frac) {
      if (vis <= 0.003) return;
      if (frac === undefined) frac = 1;
      if (frac <= 0.003) return;
      var i, o, l, sp, s, lights = F._l || (F._l = new Float32Array(ND)), keep = F._k || (F._k = new Float32Array(ND));
      for (i = 0; i < ND; i++) {
        o = D[i];
        var kp = frac >= 0.999 ? 1 : smooth(o.cut - 0.05, o.cut + 0.05, frac);
        keep[i] = kp;
        if (kp <= 0.01) { lights[i] = 0; continue; }
        var oy = o.y + (1 - kp) * 0.05 * H;
        l = lightFn(o.cth) * kp;
        lights[i] = l;
        sp = F.drop[o.si]; s = o.r * 2 / (sp.width - 6) * sp.width;
        if (l < 0.66) {   // すっかり光った粒は、光った絵だけで足りる（描く枚数を減らす）
          ctx.globalAlpha = vis * kp * o.a * (0.62 + 0.3 * o.z) * (1 - 0.55 * l) * (1 - smooth(0.48, 0.66, l));
          ctx.drawImage(sp, o.x - s / 2, oy - s / 2, s, s);
        }
        if (l > 0.03) {
          ctx.globalAlpha = vis * Math.min(1, l * 1.4);
          ctx.drawImage(F.dropLit[o.si], o.x - s / 2, oy - s / 2, s, s);
        }
      }
      // 光が当たった粒: 虹の輪の上の粒は、場所ごとの色に光る
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < ND; i++) {
        l = lights[i];
        if (l <= 0.03) continue;
        o = D[i];
        var oyy = o.y + (1 - keep[i]) * 0.05 * H;
        var tw = 0.72 + 0.28 * Math.sin(time * 2.6 * o.tw + o.ph);
        var t = (o.cdel - G.dIn) / (G.dOut - G.dIn);
        if (t > -0.12 && t < 1.12) {
          var hi = clamp(Math.floor(t * 12), 0, 11);
          var edge = smooth(-0.12, 0.08, t) * (1 - smooth(0.92, 1.12, t));
          var gs = o.r * 6.0;
          ctx.globalAlpha = vis * l * edge * tw * colorGain;
          ctx.drawImage(F.hue[hi], o.x - gs / 2, oyy - gs / 2, gs, gs);
          if (o.z > 0.35) {
            var ss = o.r * 4.0 * tw;
            ctx.globalAlpha = vis * l * edge * 0.6 * tw;
            ctx.drawImage(F.star, o.x - ss / 2, oyy - ss / 2, ss, ss);
          }
        } else if (o.z > 0.5) {
          var s2 = o.r * 3.2 * tw;
          ctx.globalAlpha = vis * l * 0.5 * tw;
          ctx.drawImage(F.star, o.x - s2 / 2, oyy - s2 / 2, s2, s2);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    /* ================= タッチで落ちる大つぶ（雨のあいだ） ================= */
    var big = [];
    F.big = big;
    F.squeeze = function (x, y, n) {
      for (var i = 0; i < n; i++) {
        if (big.length > 60) big.shift();
        var gy = Math.max(y + 0.05 * H, lerp(0.66, 1.0, rnd()) * H);
        big.push({ x: x + (rnd() - 0.5) * 0.17 * H, y: y + (rnd() - 0.5) * 0.05 * H, vy: (0.04 + rnd() * 0.12) * H, vx: 0, gy: gy, r: (5 + rnd() * 6) * U, t: -rnd() * 0.6 });
      }
    };
    F.bigUpdate = function (dt, wind, onLand) {
      for (var i = big.length - 1; i >= 0; i--) {
        var b = big[i];
        b.t += dt; if (b.t < 0) continue;
        b.vy += 1.5 * H * dt; b.y += b.vy * dt; b.x -= b.vy * dt * wind * 0.5;
        if (b.y >= b.gy) { F.hit(b.x, b.gy, 1.4); if (onLand) onLand(b.x, b.gy); big.splice(i, 1); }
      }
    };
    F.bigDraw = function (ctx, lit) {
      for (var i = 0; i < big.length; i++) {
        var b = big[i]; if (b.t < 0) continue;
        var sp = lit > 0.5 ? F.dropLit[1] : F.drop[1], s = b.r * 2.3, st = 1 + Math.min(0.5, b.vy / H * 0.35);
        ctx.globalAlpha = 0.95;
        ctx.drawImage(sp, b.x - s / 2, b.y - s * st / 2, s, s * st);
      }
      ctx.globalAlpha = 1;
    };

    /* ================= 手前の枝・ぬれた葉・しずく ================= */
    var bw = Math.round(W * 0.30), bh = Math.round(H * 0.50), bx0 = W - bw;
    var brO = NJ.canvas(bw, bh), brS = NJ.canvas(bw, bh);
    var PALB = {
      O: { d: [26, 46, 34], m: [50, 80, 54], l: [92, 120, 92], rib: [120, 146, 116], twig: [50, 42, 38], twl: [104, 100, 98], sheen: 'rgba(214,224,230,' },
      S: { d: [34, 92, 20], m: [96, 162, 34], l: [182, 218, 84], rib: [214, 236, 130], twig: [96, 70, 44], twl: [190, 160, 116], sheen: 'rgba(255,255,236,' }
    };
    var r2 = NJ.rng(977);
    // 枝の骨組み（右上から左下へしなだれる）
    function bez(p, t) {
      var u = 1 - t;
      return [u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6],
              u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]];
    }
    function tang(p, t) { var a = bez(p, Math.max(0, t - 0.02)), b = bez(p, Math.min(1, t + 0.02)); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
    // 虹をかくさないよう、右上のすみ（虹の輪の外がわ）に沿ってたれる
    var twigs = [
      { p: [bw * 1.05, bh * 0.025, bw * 0.86, bh * 0.09, bw * 0.64, bh * 0.16, bw * 0.42, bh * 0.27], w: 8 },
      { p: [bw * 0.80, bh * 0.105, bw * 0.80, bh * 0.25, bw * 0.84, bh * 0.40, bw * 0.78, bh * 0.56], w: 4.5 },
      { p: [bw * 0.60, bh * 0.175, bw * 0.48, bh * 0.15, bw * 0.36, bh * 0.14, bw * 0.22, bh * 0.17], w: 4 },
      { p: [bw * 0.95, bh * 0.05, bw * 0.97, bh * 0.25, bw * 0.99, bh * 0.45, bw * 0.95, bh * 0.70], w: 4.5 }
    ];
    var leaves = [];
    for (var ti = 0; ti < twigs.length; ti++) {
      var tw = twigs[ti], nL = ti === 0 ? 7 : (ti === 2 ? 4 : 6);
      for (var li = 0; li < nL; li++) {
        var tt = (li + 0.6 + r2() * 0.5) / (nL + 0.4);
        if (ti === 0 && tt < 0.12) continue;
        var pt = bez(tw.p, Math.min(1, tt)), ta = tang(tw.p, Math.min(1, tt));
        var side = (li % 2 ? 1 : -1);
        var ang = ta + side * (0.55 + r2() * 0.5);
        // ぬれて重い葉は下へたれる
        var down = Math.PI * 0.5 + (r2() - 0.5) * 0.5;
        var dd = Math.atan2(Math.sin(down - ang), Math.cos(down - ang));
        ang += dd * (0.45 + r2() * 0.25);
        if (li === nL - 1) ang = lerp(ta, down, 0.55);
        var len = (0.078 + r2() * 0.04) * H * (ti === 0 ? 1 : 0.92);
        leaves.push({ x: pt[0], y: pt[1], a: ang, len: len, wid: len * (0.40 + r2() * 0.1), s: r2(), k: r2(), q: r2() });
      }
    }
    leaves.sort(function (a, b) { return a.k - b.k; });
    function drawLeaf(ctx, pal, lf, sun) {
      var len = lf.len, wd = lf.wid, i;
      ctx.save(); ctx.translate(lf.x, lf.y); ctx.rotate(lf.a);
      ctx.strokeStyle = NJ.rgba(pal.rib, 0.9); ctx.lineWidth = 2.2 * U; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-len * 0.10, 0); ctx.lineTo(len * 0.04, 0); ctx.stroke();
      function path() {
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(len * 0.22, -wd * 0.66, len * 0.70, -wd * 0.46, len, 0);
        ctx.bezierCurveTo(len * 0.72, wd * 0.52, len * 0.20, wd * 0.62, 0, 0);
        ctx.closePath();
      }
      var sh = 0.25 + lf.s * 0.6;
      var cA = NJ.mix3(pal.d, pal.m, sh), cB = NJ.mix3(pal.m, pal.l, sh * 0.8), cC = NJ.mix3(pal.d, pal.m, sh * 0.6);
      var g = ctx.createLinearGradient(0, -wd * 0.55, 0, wd * 0.55);
      g.addColorStop(0, NJ.rgba(cA, 1)); g.addColorStop(0.44, NJ.rgba(cB, 1)); g.addColorStop(0.5, NJ.rgba(pal.rib, 1));
      g.addColorStop(0.56, NJ.rgba(NJ.mix3(cB, cC, 0.5), 1)); g.addColorStop(1, NJ.rgba(cC, 1));
      ctx.fillStyle = g; path(); ctx.fill();
      ctx.save(); path(); ctx.clip();
      // つけ根→先の明暗
      g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, NJ.rgba(pal.d, 0.45)); g.addColorStop(0.3, NJ.rgba(pal.d, 0)); g.addColorStop(0.85, NJ.rgba(pal.l, 0)); g.addColorStop(1, NJ.rgba(pal.l, sun ? 0.5 : 0.25));
      ctx.fillStyle = g; ctx.fillRect(-len * 0.1, -wd, len * 1.2, wd * 2);
      // 葉脈
      ctx.strokeStyle = NJ.rgba(pal.rib, sun ? 0.42 : 0.3); ctx.lineWidth = 1.1 * U;
      ctx.beginPath();
      for (i = 1; i <= 6; i++) {
        var vx = len * (0.08 + i * 0.125);
        ctx.moveTo(vx, 0); ctx.quadraticCurveTo(vx + len * 0.08, -wd * 0.22, vx + len * 0.16, -wd * 0.5);
        ctx.moveTo(vx, 0); ctx.quadraticCurveTo(vx + len * 0.08, wd * 0.22, vx + len * 0.16, wd * 0.5);
      }
      ctx.stroke();
      // ぬれた面のてり
      g = ctx.createRadialGradient(len * 0.46, -wd * 0.2, 0, len * 0.46, -wd * 0.2, len * 0.34);
      g.addColorStop(0, pal.sheen + (sun ? 0.55 : 0.34) + ')'); g.addColorStop(1, pal.sheen + '0)');
      ctx.save(); ctx.scale(1, 0.36); ctx.translate(0, -wd * 0.34); ctx.fillStyle = g; ctx.fillRect(0, -len, len * 1.1, len * 2); ctx.restore();
      ctx.restore();
      ctx.strokeStyle = NJ.rgba(pal.d, 0.55); ctx.lineWidth = 1.2 * U; path(); ctx.stroke();
      // 葉の上の水玉
      var nb = 1 + Math.floor(lf.q * 3.2), spd = sun ? F.dropLit[1] : F.drop[1];
      for (i = 0; i < nb; i++) {
        var u = 0.24 + ((lf.q * 7.3 + i * 0.37) % 1) * 0.56, v = (((lf.s * 5.1 + i * 0.61) % 1) - 0.5) * 0.55;
        var rr = (5 + ((lf.k * 3.7 + i * 0.43) % 1) * 7) * U, s = rr * 2.5;
        ctx.globalAlpha = 0.95; ctx.drawImage(spd, len * u - s / 2, wd * v - s * 0.4, s, s * 0.8); ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
    function drawBranch(c, pal, sun) {
      var ctx = c.getContext('2d'), i, k;
      // 奥の葉 → 枝 → 手前の葉
      for (i = 0; i < leaves.length; i++) if (leaves[i].k < 0.4) drawLeaf(ctx, pal, leaves[i], sun);
      ctx.lineCap = 'round';
      for (i = 0; i < twigs.length; i++) {
        var tw = twigs[i], n = 22, prev = bez(tw.p, 0);
        for (k = 1; k <= n; k++) {
          var cur = bez(tw.p, k / n), wv = (tw.w * (1 - 0.72 * k / n) + 1.2) * U;
          ctx.strokeStyle = NJ.rgba(pal.twig, 1); ctx.lineWidth = wv;
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(cur[0], cur[1]); ctx.stroke();
          ctx.strokeStyle = NJ.rgba(pal.twl, sun ? 0.75 : 0.5); ctx.lineWidth = Math.max(0.8, wv * 0.26);
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1] - wv * 0.26); ctx.lineTo(cur[0], cur[1] - wv * 0.26); ctx.stroke();
          prev = cur;
        }
      }
      for (i = 0; i < leaves.length; i++) if (leaves[i].k >= 0.4) drawLeaf(ctx, pal, leaves[i], sun);
    }
    drawBranch(brO, PALB.O, false); drawBranch(brS, PALB.S, true);
    F.branchO = brO; F.branchS = brS; F.bx0 = bx0; F.bw = bw; F.bh = bh;
    F.pivot = [W * 1.02, 0];
    // しずくがぶら下がる葉先（低くたれた葉から選ぶ）
    var tips = [];
    for (var q0 = 0; q0 < leaves.length; q0++) {
      var lf = leaves[q0];
      if (Math.sin(lf.a) < 0.55) continue;
      tips.push([bx0 + lf.x + Math.cos(lf.a) * lf.len * 0.985, lf.y + Math.sin(lf.a) * lf.len * 0.985]);
    }
    tips.sort(function (a, b) { return b[1] - a[1]; });
    var hero = [];
    for (var q1 = 0; q1 < tips.length && hero.length < 5; q1++) {
      var ok = true;
      for (var q2 = 0; q2 < hero.length; q2++) if (Math.abs(hero[q2].ax - tips[q1][0]) < 0.035 * W) ok = false;
      if (ok) hero.push({ ax: tips[q1][0], ay: tips[q1][1], g: r2() * 0.8, rate: 0.14 + r2() * 0.1, fall: false, x: 0, y: 0, vy: 0, gy: 0 });
    }
    F.hero = hero;
    F.shake = 0;
    F.heroUpdate = function (dt, rate, sway, onDrip) {
      var ca = Math.cos(sway), sa = Math.sin(sway);
      for (var i = 0; i < hero.length; i++) {
        var h = hero[i];
        var dx = h.ax - F.pivot[0], dy = h.ay - F.pivot[1];
        h.px = F.pivot[0] + dx * ca - dy * sa; h.py = F.pivot[1] + dx * sa + dy * ca;
        if (h.fall) {
          h.vy += 2.4 * H * dt; h.y += h.vy * dt;
          if (h.y >= h.gy) { h.fall = false; h.g = 0; F.hit(h.x, h.gy, 1.5); if (onDrip) onDrip(h.x, h.gy); }
        } else {
          h.g += dt * h.rate * rate;
          if (h.g >= 1 || (F.shake > 0.6 && h.g > 0.3)) {
            h.fall = true; h.x = h.px; h.y = h.py + 20 * U; h.vy = 0.05 * H; h.sz = clamp(h.g, 0.4, 1);
            h.gy = lerp(0.70, 0.97, r2()) * H; h.g = 0;
          }
        }
      }
      F.shake = Math.max(0, F.shake - dt * 1.6);
    };
    F.heroDraw = function (ctx, lit, sway) {
      var i, h, sp, s;
      for (i = 0; i < hero.length; i++) {
        h = hero[i];
        if (!h.fall || h.y < h.py + 60 * U) {
          var g = h.fall ? 0.12 : h.g;
          var k = 0.25 + 0.75 * Math.pow(clamp(g, 0, 1), 0.6);
          sp = F.pend;
          var w = sp.width * k, hh = sp.height * k * (0.86 + 0.14 * g);
          ctx.globalAlpha = 1;
          ctx.drawImage(sp, h.px - w / 2, h.py - sp.anchorY * k - 3 * U, w, hh);
          if (lit > 0.02) { ctx.globalAlpha = lit; ctx.drawImage(F.pendLit, h.px - w / 2, h.py - sp.anchorY * k - 3 * U, w, hh); }
        }
        if (h.fall) {
          s = 30 * U * (h.sz || 1);
          ctx.globalAlpha = 1; ctx.drawImage(F.drop[2], h.x - s / 2, h.y - s * 0.62, s, s * 1.24);
          if (lit > 0.02) { ctx.globalAlpha = lit; ctx.drawImage(F.dropLit[2], h.x - s / 2, h.y - s * 0.62, s, s * 1.24); }
        }
      }
      ctx.globalAlpha = 1;
    };
    F.heroGlints = function (ctx, lit, time) {
      if (lit <= 0.03) return;
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < hero.length; i++) {
        var h = hero[i]; if (h.fall) continue;
        var tw = 0.6 + 0.4 * Math.sin(time * 2.2 + i * 1.9), k = 0.3 + 0.7 * clamp(h.g, 0, 1);
        var s = 120 * U * k * tw, yy = h.py + 30 * U * k;
        ctx.globalAlpha = lit * 0.85 * tw; ctx.drawImage(F.star, h.px - s / 2 - 5 * U * k, yy - s / 2 - 8 * U * k, s, s);
        var gs = 70 * U * k;
        ctx.globalAlpha = lit * 0.5 * tw; ctx.drawImage(F.hue[(i * 3 + Math.floor(time * 0.7)) % 12], h.px - gs / 2, yy - gs / 2, gs, gs);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    };

    /* ================= 草の露のきらめき ================= */
    var beads = L.beads, glint = [];
    for (var b0 = 0; b0 + 2 < beads.length; b0 += 3) { if (r2() < 0.34) glint.push({ x: beads[b0], y: beads[b0 + 1], r: beads[b0 + 2], ph: r2() * TAU, sp: 0.7 + r2() * 1.8 }); }
    F.glints = glint;
    F.glintDraw = function (ctx, amt, time) {
      if (amt <= 0.02) return;
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < glint.length; i++) {
        var g = glint[i], v = Math.sin(time * g.sp + g.ph);
        if (v < 0.55) continue;
        var k = (v - 0.55) / 0.45, s = (9 + g.r * 6) * U * (0.5 + k);
        ctx.globalAlpha = amt * k;
        ctx.drawImage(F.star, g.x - s / 2, g.y - s / 2, s, s);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    };

    return F;
  };
})();
