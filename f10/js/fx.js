'use strict';
/* しぶき（膜が割れると石けん水の細かい粒になって飛ぶ）と、
   くびれて切れるときに生まれる小さな泡 */
(function (BB) {
  var TAU = BB.TAU;
  var FX = {};
  BB.FX = FX;

  var MAXD = 900;
  var dx = new Float32Array(MAXD), dy = new Float32Array(MAXD);
  var dvx = new Float32Array(MAXD), dvy = new Float32Array(MAXD);
  var dsz = new Float32Array(MAXD), dlife = new Float32Array(MAXD), dage = new Float32Array(MAXD);
  var dtau = new Float32Array(MAXD), dland = new Float32Array(MAXD);
  var nd = 0;

  /* land: 水面に落ちる高さ（0 なら空中で消える） */
  FX.drop = function (x, y, vx, vy, size, life, tau, land) {
    if (nd >= MAXD) return;
    dx[nd] = x; dy[nd] = y; dvx[nd] = vx; dvy[nd] = vy;
    dsz[nd] = size; dlife[nd] = life; dage[nd] = 0; dtau[nd] = tau; dland[nd] = land || 0;
    nd++;
  };

  var sats = [];
  FX.sats = sats;
  FX.satellite = function (x, y, vx, vy, r, life) {
    if (sats.length > 14) return;
    sats.push({ x: x, y: y, vx: vx, vy: vy, r: r, age: 0, life: life, ph: Math.random() * TAU, rot: Math.random() * TAU, wob: 0.25 });
  };
  FX.onSatPop = null;

  FX.popSat = function (i) {
    var s = sats[i];
    for (var k = 0; k < 10; k++) {
      var a = Math.random() * TAU, sp = 60 + Math.random() * 140;
      FX.drop(s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + Math.random() * 0.6, 0.3 + Math.random() * 0.25, 0.1, 0);
    }
    if (FX.onSatPop) FX.onSatPop(s);
    sats.splice(i, 1);
  };
  // さわった位置に小さな泡があれば割る
  FX.hitSat = function (wx, wy, slack) {
    for (var i = sats.length - 1; i >= 0; i--) {
      var s = sats[i], ddx = wx - s.x, ddy = wy - s.y, rr = s.r + slack;
      if (ddx * ddx + ddy * ddy < rr * rr) { FX.popSat(i); return true; }
    }
    return false;
  };

  FX.update = function (dt, time, wind) {
    var i;
    for (i = 0; i < nd; i++) {
      dage[i] += dt;
      var kill = dage[i] >= dlife[i];
      if (!kill) {
        var f = Math.exp(-dt / dtau[i]);
        dvx[i] *= f; dvy[i] = dvy[i] * f + 1100 * dtau[i] * (1 - f) * 2.2;
        dx[i] += (dvx[i] + wind * 0.3) * dt; dy[i] += dvy[i] * dt;
        if (dland[i] > 0 && dy[i] >= dland[i]) {
          BB.Scene.ripple(dx[i], dland[i], 1, 9 + dsz[i] * 5, 0.7, 0.7);
          kill = true;
        }
      }
      if (kill) {
        nd--;
        dx[i] = dx[nd]; dy[i] = dy[nd]; dvx[i] = dvx[nd]; dvy[i] = dvy[nd];
        dsz[i] = dsz[nd]; dlife[i] = dlife[nd]; dage[i] = dage[nd]; dtau[i] = dtau[nd]; dland[i] = dland[nd];
        i--;
      }
    }
    for (i = sats.length - 1; i >= 0; i--) {
      var s = sats[i];
      s.age += dt;
      // 軽い泡は風にのってただよい、ゆっくり沈む
      var gx = wind + 22 * Math.sin(time * 0.9 + s.ph) + 10 * Math.sin(time * 2.3 + s.ph * 2);
      var gy = -16 + 18 * Math.sin(time * 0.7 + s.ph * 1.3) + 0.08 * s.r * s.r;
      var k = 1 - Math.exp(-dt * 2.2);
      s.vx += (gx - s.vx) * k; s.vy += (gy - s.vy) * k;
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.rot += dt * 0.4;
      s.wob *= Math.exp(-dt * 3);
      if (s.age > s.life || s.y > 930 || s.y < -40 || Math.abs(s.x) > 1200) FX.popSat(i);
    }
  };

  // 粒は速いほど尾を引く。透明度ごとにまとめて描く（描画回数を少なく）
  FX.drawDrops = function (ctx) {
    if (!nd) return;
    ctx.lineCap = 'round';
    for (var b = 0; b < 6; b++) {
      var ab = b >> 1, big = b & 1;
      ctx.strokeStyle = ab === 0 ? 'rgba(255,255,255,0.92)' : (ab === 1 ? 'rgba(240,250,255,0.55)' : 'rgba(230,245,255,0.24)');
      ctx.lineWidth = big ? 2.6 : 1.3;
      ctx.beginPath();
      var any = false;
      for (var i = 0; i < nd; i++) {
        var u = dage[i] / dlife[i];
        var bb = u < 0.35 ? 0 : (u < 0.7 ? 1 : 2);
        if (bb !== ab || (dsz[i] > 1.4 ? 1 : 0) !== big) continue;
        var tx = dvx[i] * 0.008, ty = dvy[i] * 0.008;
        if (tx * tx + ty * ty < 0.09) tx = 0.3;
        ctx.moveTo(dx[i], dy[i]);
        ctx.lineTo(dx[i] - tx, dy[i] - ty);
        any = true;
      }
      if (any) ctx.stroke();
    }
  };

  FX.drawSats = function (ctx, tex, texR, glint, time) {
    for (var i = 0; i < sats.length; i++) {
      var s = sats[i];
      var grow = Math.min(1, s.age * 6);
      var r = s.r * grow;
      var sq = 1 + s.wob * Math.sin(s.age * 38);
      var fade = Math.min(1, (s.life - s.age) * 5);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(sq, 1 / sq);
      ctx.globalAlpha = fade;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
      var sc = r / texR, half = tex.width / 2 * sc;
      ctx.drawImage(tex, -half, -half, half * 2, half * 2);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      var gs = r * 0.9;
      ctx.drawImage(glint, s.x - r * 0.32 - gs / 2, s.y - r * 0.35 - gs / 2, gs, gs);
      ctx.restore();
    }
  };

  FX.count = function () { return nd; };
})(window.BB);
