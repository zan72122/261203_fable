'use strict';
/* 風にのって飛んでいくシャボン玉（中くらいの輪から生まれる）。
   膜の色は RevFilm で球として毎フレーム塗る。さわると穴が広がって割れる。 */
(function (BB) {
  var TAU = BB.TAU;
  var NH = (function () {                 // 太陽がきらっと映る法線
    var s = BB.SUN, x = s[0], y = s[1], z = s[2] + 1;
    var l = Math.sqrt(x * x + y * y + z * z);
    return [x / l, y / l];
  })();

  function Floater() {
    this.TR = 36;                         // テクスチャ上の半径
    this.S = this.TR * 2 + 4;
    this.film = new BB.RevFilm(this.S, this.S);
    this.film.setThickness(210, 960, 1.25);
    var f = this.film, TR = this.TR, C = this.S / 2;
    for (var j = 0; j < this.S; j++) {
      var dy = j + 0.5 - C;
      if (Math.abs(dy) < TR) {
        var r = Math.sqrt(TR * TR - dy * dy);
        f.rowR[j] = r; f.rowRw[j] = r; f.rowCx[j] = C;
        f.rowNy[j] = -dy / TR; f.rowCh[j] = r / TR;
        f.rowDepth[j] = (dy + TR) / (2 * TR); f.rowZc[j] = dy / TR * 1.6;
      } else f.rowR[j] = 0;
    }
    this.state = 'off';
    this.glint = BB.makeGlint();
    this.on = function () {};
  }

  /* path: [[t, x, y], ...] 風が運ぶ道すじ（時刻つき）。最後の点で しぜんに割れる */
  Floater.prototype.launch = function (x, y, r, vx, vy, path) {
    this.x = x; this.y = y; this.r = r; this.vx = vx || 0; this.vy = vy || 0;
    this.age = 0; this.time = Math.random() * 20; this.state = 'fly';
    this.path = path; this.sq = 0; this.sqV = 1.6; this.hole = null; this.holePrev = 0; this.popT = 0;
    this.turb = 0.3; this.rot = 0;
    this.render(true);
  };
  Floater.prototype.active = function () { return this.state === 'fly' || this.state === 'pop'; };

  function pathAt(path, t, out) {
    var n = path.length;
    if (t <= path[0][0]) { out[0] = path[0][1]; out[1] = path[0][2]; return; }
    if (t >= path[n - 1][0]) { out[0] = path[n - 1][1]; out[1] = path[n - 1][2]; return; }
    var i = 0;
    while (i < n - 2 && t > path[i + 1][0]) i++;
    var p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(n - 1, i + 2)];
    var u = (t - p1[0]) / (p2[0] - p1[0]), u2 = u * u, u3 = u2 * u;
    for (var k = 1; k <= 2; k++) {        // カトマル・ロム曲線でなめらかに
      out[k - 1] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
    }
  }
  var tmp = [0, 0];

  Floater.prototype.update = function (dt) {
    if (this.state === 'off') return;
    this.time += dt;
    if (this.state === 'fly') {
      this.age += dt;
      pathAt(this.path, this.age, tmp);
      // 風の道すじへ ばねで寄せる（ふわふわした小さなゆらぎつき）
      var gx = tmp[0] + 14 * Math.sin(this.time * 1.3), gy = tmp[1] + 10 * Math.sin(this.time * 1.7 + 1);
      var k = 7, c = 4.2;
      this.vx += ((gx - this.x) * k - this.vx * c) * dt;
      this.vy += ((gy - this.y) * k - this.vy * c) * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      // 生まれたての ぷるん、風を受けた ゆらぎ
      var w = TAU * 2.2;
      this.sqV += (-w * w * this.sq - 2 * 0.12 * w * this.sqV + (this.vx * 0.004) * Math.sin(this.time * 3)) * dt;
      this.sq = BB.clamp(this.sq + this.sqV * dt, -0.12, 0.12);
      this.turb += (0.12 - this.turb) * (1 - Math.exp(-dt * 0.6));
      this.rot += dt * (0.25 + this.vx * 0.002);
      if (this.age >= this.path[this.path.length - 1][0]) this.pop();
    } else if (this.state === 'pop') {
      this.popT += dt;
      this.holePrev = this.hole.r;
      this.hole.r = 1500 * this.popT;
      this.spray();
      if (this.hole.r > this.r * 2.2) { this.state = 'off'; this.hole = null; this.on('gone', this); }
    }
  };

  Floater.prototype.hit = function (wx, wy, slack) {
    if (this.state !== 'fly') return false;
    var dx = wx - this.x, dy = wy - this.y, rr = this.r + slack;
    return dx * dx + dy * dy < rr * rr;
  };
  // (wx,wy) から割る。省略時は いちばん薄いてっぺん近くから
  Floater.prototype.pop = function (wx, wy) {
    if (this.state !== 'fly') return;
    var dx = wx == null ? -0.2 * this.r : wx - this.x, dy = wy == null ? -0.9 * this.r : wy - this.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > this.r * 0.97) { dx *= this.r * 0.97 / d; dy *= this.r * 0.97 / d; d = this.r * 0.97; }
    this.hole = { x: dx, y: dy, z: Math.sqrt(Math.max(0, this.r * this.r - d * d)), r: 0 };
    this.holePrev = 0; this.popT = 0; this.state = 'pop';
    this.on('pop', this);
  };
  Floater.prototype.spray = function () {
    var hl = this.hole, r0 = this.holePrev, r1 = hl.r, R = this.r;
    for (var i = 0; i < 90; i++) {
      var cz = Math.random() * 2 - 1, ph = Math.random() * TAU, sz = Math.sqrt(1 - cz * cz);
      var px = R * sz * Math.cos(ph), py = R * cz, pz = R * sz * Math.sin(ph);
      var ddx = px - hl.x, ddy = py - hl.y, ddz = pz - hl.z;
      var d = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
      if (d < r0 || d >= r1) continue;
      var sp = 1500 * (0.05 + 0.2 * Math.random());
      BB.FX.drop(this.x + px, this.y + py, ddx / d * sp + (Math.random() - 0.5) * 50, ddy / d * sp + (Math.random() - 0.5) * 50,
        0.7 + Math.random() * 0.8, 0.3 + Math.random() * 0.6, 0.06 + Math.random() * 0.1, 0);
    }
  };

  Floater.prototype.render = function (force) {
    if (this.state === 'off') return;
    var U = this.r / this.TR, C = this.S / 2, hole = null;
    if (this.hole) hole = { x: C + this.hole.x / U, y: C + this.hole.y / U, z: this.hole.z / U, r: this.hole.r / U, rim: 2.2 };
    this.film.render({ time: this.time, turb: this.turb, rot: this.rot, gain: 1.05, hole: hole });
  };

  Floater.prototype.draw = function (ctx) {
    if (this.state === 'off') return;
    var x = this.x, y = this.y, r = this.r, k = 1 + this.sq, S = this.S, U = r / this.TR;
    var grow = Math.min(1, this.age * 8 + 0.6);
    ctx.save();
    ctx.translate(x, y); ctx.scale(k * grow, grow / k);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
    ctx.drawImage(this.film.canvas, -S / 2 * U, -S / 2 * U, S * U, S * U);
    ctx.restore();
    var a = this.state === 'pop' ? Math.max(0, 1 - this.popT * 1500 / (r * 0.9)) : 1;
    if (a <= 0.01) return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k * grow, grow / k);
    var lg = ctx.createLinearGradient(0, -r, 0, r);
    lg.addColorStop(0, 'rgba(235,248,255,' + 0.8 * a + ')');
    lg.addColorStop(0.45, 'rgba(200,255,225,' + 0.4 * a + ')');
    lg.addColorStop(0.75, 'rgba(255,225,245,' + 0.5 * a + ')');
    lg.addColorStop(1, 'rgba(255,255,255,' + 0.8 * a + ')');
    ctx.strokeStyle = lg; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    var tw = 1 + 0.12 * Math.sin(this.time * 7.3);
    var gs = r * 0.55 * tw;
    ctx.globalAlpha = a;
    ctx.drawImage(this.glint, NH[0] * r * 0.92 - gs / 2, -NH[1] * r * 0.92 - gs / 2, gs, gs);
    gs = r * 0.3 * tw; ctx.globalAlpha = a * 0.7;
    ctx.drawImage(this.glint, -NH[0] * r * 0.85 - gs / 2, NH[1] * r * 0.85 - gs / 2, gs, gs);
    ctx.restore();
  };

  BB.Floater = Floater;
})(window.BB);
