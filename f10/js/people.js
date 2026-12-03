'use strict';
/* まわりで見ている人たち（おかあさん・おとうさん・男の子・おばあちゃん）。
   正面向き。表情（見守る・わあ・にっこり・大笑い）と手のしぐさだけで気持ちを伝える。 */
(function (BB) {
  var TAU = BB.TAU;

  var KINDS = {
    // h: 頭の中心の高さ, hr: 頭の半径, sh: 肩の高さ, sw: 肩はば, hip: 腰の高さ, arm: 腕の長さ(1本分)
    mom: { h: 492, hr: 46, sh: 428, sw: 56, hip: 262, arm: 92, skin: '#ffdcc4', skinD: '#f0bea0',
      hair: '#4a2f24', top: '#8fc7ef', topD: '#6aa6d6', bottom: '#f4f1ea', shoe: '#c96a5a' },
    dad: { h: 520, hr: 47, sh: 454, sw: 66, hip: 276, arm: 100, skin: '#f6d0b2', skinD: '#e2b08f',
      hair: '#2e241e', top: '#7cc08a', topD: '#58a06a', bottom: '#5a6c8c', shoe: '#4a3a32' },
    boy: { h: 338, hr: 48, sh: 270, sw: 44, hip: 168, arm: 70, skin: '#ffd9bd', skinD: '#f0b898',
      hair: '#2a2420', top: '#ff8a5c', topD: '#e06a40', bottom: '#4f79b8', shoe: '#ffffff' },
    grandma: { h: 470, hr: 44, sh: 408, sw: 54, hip: 250, arm: 88, skin: '#f7d6bf', skinD: '#e6b79b',
      hair: '#d9d6d2', top: '#c39be0', topD: '#a27ac2', bottom: '#8a7468', shoe: '#7a5a48' }
  };
  // 手の位置（肩から見て。x は外向きが正）
  var POSE = {
    idle: [[8, 0.98], [8, 0.98]], watch: [[-30, 0.6], [-30, 0.6]], wow: [[10, -0.3], [10, -0.3]],
    cheer: [[40, -1.0], [40, -1.0]], clap: [[-30, 0.5], [-30, 0.5]], wave: [[8, 0.98], [36, -0.95]],
    point: [[8, 0.98], [70, -0.45]]
  };

  function Person(kind, x, footY, scale, opt) {
    this.k = KINDS[kind]; this.kind = kind;
    this.x = x; this.footY = footY; this.s = scale;
    this.mood = 'idle'; this.nextMood = null; this.moodDelay = 0;
    this.lookX = 0; this.lookY = 0; this.tLookX = 0; this.tLookY = 0;
    this.mouth = 0; this.smile = 0.4; this.laugh = 0;
    this.hands = [[8, 0.98], [8, 0.98]];
    this.time = Math.random() * 10; this.blinkT = 1 + Math.random() * 3; this.blink = 0;
    this.jump = 0; this.jumpT = -1;
    this.mirror = opt && opt.mirror ? -1 : 1;     // 片手のしぐさを左右どちらでするか
    this.sway = Math.random() * TAU;
  }
  Person.prototype.setMood = function (m, delay) {
    if (delay > 0) { this.nextMood = m; this.moodDelay = delay; return; }
    if (this.mood === m) return;
    this.mood = m; this.nextMood = null;
    if ((m === 'cheer' || m === 'laugh') && this.kind === 'boy') this.jumpT = 0;
  };
  // 見る先（世界座標）。null ならこちら（カメラ）を見る
  Person.prototype.lookAt = function (wx, wy) {
    if (wx == null) { this.tLookX = 0; this.tLookY = 0.05; return; }
    var hx = this.x, hy = this.footY - this.k.h * this.s;
    var dx = wx - hx, dy = wy - hy, d = Math.sqrt(dx * dx + dy * dy) + 1e-6, m = Math.min(1, d / 200);
    this.tLookX = dx / d * m; this.tLookY = dy / d * m * 0.8;
  };
  Person.prototype.update = function (dt) {
    this.time += dt;
    if (this.nextMood) { this.moodDelay -= dt; if (this.moodDelay <= 0) { var nm = this.nextMood; this.nextMood = null; this.setMood(nm, 0); } }
    var k = 1 - Math.exp(-dt * 5);
    this.lookX += (this.tLookX - this.lookX) * k; this.lookY += (this.tLookY - this.lookY) * k;
    var m = this.mood;
    var tm = m === 'wow' ? 1 : (m === 'watch' ? 0.35 : (m === 'laugh' || m === 'cheer' ? 0.85 : (m === 'clap' ? 0.6 : 0.1)));
    var ts = m === 'wow' || m === 'watch' ? 0 : (m === 'idle' || m === 'point' ? 0.45 : 1);
    var tl = m === 'laugh' || m === 'cheer' ? 1 : 0;
    var km = 1 - Math.exp(-dt * 7);
    this.mouth += (tm - this.mouth) * km; this.smile += (ts - this.smile) * km; this.laugh += (tl - this.laugh) * km;
    var pz = POSE[m === 'laugh' ? 'clap' : m] || POSE.idle, kh = 1 - Math.exp(-dt * 7);
    for (var i = 0; i < 2; i++) {
      var tx = pz[i][0], ty = pz[i][1];
      if ((m === 'clap' || m === 'laugh')) tx += Math.abs(Math.sin(this.time * 11 + i * 0.2)) * 22;
      if (m === 'wave' && i === 1) tx += Math.sin(this.time * 7) * 22;
      if (m === 'cheer') ty += Math.sin(this.time * 8 + i) * 0.05;
      this.hands[i][0] += (tx - this.hands[i][0]) * kh; this.hands[i][1] += (ty - this.hands[i][1]) * kh;
    }
    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3.5;
    this.blink = this.blinkT < 0.12 ? 1 : 0;
    if (this.jumpT >= 0) {
      this.jumpT += dt;
      this.jump = this.jumpT < 1.6 ? Math.abs(Math.sin(this.jumpT * 7)) * 22 * (1 - this.jumpT / 1.6) : 0;
      if (this.jumpT > 1.6) this.jumpT = -1;
    } else this.jump = 0;
  };

  function armPath(ctx, sx, sy, hx, hy, L, side) {
    var dx = hx - sx, dy = hy - sy, d = Math.sqrt(dx * dx + dy * dy), maxd = 2 * L - 0.5;
    if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
    var a = d / 2, h = Math.sqrt(Math.max(0, L * L - a * a));
    var nx = -dy / (d || 1), ny = dx / (d || 1);
    if (nx * side < 0) { nx = -nx; ny = -ny; }
    var ex = sx + dx / 2 + nx * h, ey = sy + dy / 2 + ny * h;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(sx + dx, sy + dy);
    return [sx + dx, sy + dy];
  }

  /* 世界座標で描く。s を上書きすると別の大きさ・位置で描ける（内側から見る画面用） */
  Person.prototype.draw = function (ctx, x, footY, s) {
    var K = this.k;
    x = x == null ? this.x : x; footY = footY == null ? this.footY : footY; s = s || this.s;
    var t = this.time, br = Math.sin(t * 1.7 + this.sway) * 1.2, sw = Math.sin(t * 0.6 + this.sway) * 0.012;
    ctx.save();
    ctx.translate(x, footY - this.jump * s);
    ctx.scale(s, s);
    ctx.rotate(sw);
    var i, side;
    var hy = -K.h - br, hr = K.hr;
    // 後ろ髪
    ctx.fillStyle = K.hair;
    if (this.kind === 'mom') {
      ctx.beginPath(); ctx.ellipse(0, hy + 4, hr * 1.22, hr * 1.18, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-hr * 1.15, hy); ctx.quadraticCurveTo(-hr * 1.35, hy + hr * 1.6, -hr * 0.8, hy + hr * 1.9);
      ctx.lineTo(hr * 0.8, hy + hr * 1.9); ctx.quadraticCurveTo(hr * 1.35, hy + hr * 1.6, hr * 1.15, hy); ctx.closePath(); ctx.fill();
    } else if (this.kind === 'grandma') {
      ctx.beginPath(); ctx.arc(0, hy - hr * 1.0, hr * 0.48, 0, TAU); ctx.fill();   // おだんご
      ctx.beginPath(); ctx.ellipse(0, hy - 2, hr * 1.12, hr * 1.08, 0, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(0, hy - 4, hr * 1.08, hr * 1.06, 0, 0, TAU); ctx.fill();
    }
    // 脚
    var legW = this.kind === 'boy' ? 19 : 24, legGap = this.kind === 'boy' ? 12 : 16;
    for (side = -1; side <= 1; side += 2) {
      ctx.fillStyle = this.kind === 'boy' ? K.skin : K.bottom;
      ctx.beginPath(); ctx.roundRect(side * legGap - legW / 2, -K.hip, legW, K.hip - 10, 6); ctx.fill();
      ctx.fillStyle = K.shoe;
      ctx.beginPath(); ctx.ellipse(side * (legGap + 3), -7, legW * 0.85, 8, 0, 0, TAU); ctx.fill();
    }
    if (this.kind === 'boy') {   // 半ズボン
      ctx.fillStyle = K.bottom;
      ctx.beginPath(); ctx.roundRect(-K.sw * 0.95, -K.hip - 6, K.sw * 1.9, 62, 8); ctx.fill();
    }
    // 胴（スカートの人はすそを広げる）
    var g = ctx.createLinearGradient(-K.sw, 0, K.sw, 0);
    g.addColorStop(0, K.top); g.addColorStop(1, K.topD);
    ctx.fillStyle = g;
    ctx.beginPath();
    var skirt = this.kind === 'mom' || this.kind === 'grandma';
    var hemY = skirt ? -K.hip + 70 : -K.hip + 8, hemW = skirt ? K.sw * 1.25 : K.sw * 0.95;
    ctx.moveTo(-K.sw * 0.82, -K.sh - 6);
    ctx.quadraticCurveTo(-K.sw * 1.05, -K.sh, -K.sw * 0.98, -K.sh + 40);
    ctx.lineTo(-hemW, hemY);
    ctx.quadraticCurveTo(0, hemY + 12, hemW, hemY);
    ctx.lineTo(K.sw * 0.98, -K.sh + 40);
    ctx.quadraticCurveTo(K.sw * 1.05, -K.sh, K.sw * 0.82, -K.sh - 6);
    ctx.closePath(); ctx.fill();
    if (skirt) {
      ctx.fillStyle = K.bottom;
      ctx.beginPath(); ctx.moveTo(-hemW * 0.92, hemY - 4); ctx.lineTo(-hemW * 1.02, hemY + 70); ctx.quadraticCurveTo(0, hemY + 82, hemW * 1.02, hemY + 70);
      ctx.lineTo(hemW * 0.92, hemY - 4); ctx.closePath(); ctx.fill();
    }
    if (this.kind === 'grandma') {   // カーディガンの前あき
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -K.sh); ctx.lineTo(0, hemY - 2); ctx.stroke();
    }
    // 腕
    var hands = this.hands;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < 2; i++) {
      side = i === 0 ? -this.mirror : this.mirror;
      var hp = hands[i];
      var sx = side * K.sw * 0.9, sy = -K.sh + 8;
      var hx = sx + side * hp[0], hyy = sy + hp[1] * K.arm * 1.9;
      var aw = this.kind === 'boy' ? 19 : 22;
      if (this.kind === 'boy') {     // 半そで: 腕は はだの色、袖だけ服の色
        ctx.strokeStyle = K.skinD; ctx.lineWidth = aw;
        var e = armPath(ctx, sx, sy, hx, hyy, K.arm, side); ctx.stroke();
        ctx.fillStyle = K.top;
        ctx.beginPath(); ctx.ellipse(sx + side * 2, sy + 6, aw * 0.75, aw * 0.85, 0, 0, TAU); ctx.fill();
      } else {
        ctx.strokeStyle = K.topD; ctx.lineWidth = aw + 2;
        e = armPath(ctx, sx, sy, hx, hyy, K.arm, side); ctx.stroke();
        ctx.strokeStyle = K.top; ctx.lineWidth = aw - 2; ctx.stroke();
      }
      ctx.fillStyle = K.skin;
      ctx.beginPath(); ctx.arc(e[0], e[1], aw * 0.62, 0, TAU); ctx.fill();
    }
    // 首と顔
    ctx.fillStyle = K.skinD;
    ctx.beginPath(); ctx.roundRect(-hr * 0.24, hy + hr * 0.7, hr * 0.48, K.h - K.sh - hr * 0.6, 5); ctx.fill();
    var fg = ctx.createRadialGradient(-hr * 0.3, hy - hr * 0.3, 4, 0, hy, hr * 1.1);
    fg.addColorStop(0, '#fff2e6'); fg.addColorStop(0.6, K.skin); fg.addColorStop(1, K.skinD);
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(0, hy, hr, hr * 1.04, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = K.skin;
    ctx.beginPath(); ctx.ellipse(-hr * 0.98, hy + 4, 6, 9, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hr * 0.98, hy + 4, 6, 9, 0, 0, TAU); ctx.fill();
    var fx = this.lookX * hr * 0.18, fy = hy + this.lookY * hr * 0.12;
    // ほっぺ
    ctx.fillStyle = 'rgba(255,120,130,' + (0.18 + 0.2 * this.smile) + ')';
    ctx.beginPath(); ctx.ellipse(fx - hr * 0.56, fy + hr * 0.34, hr * 0.2, hr * 0.13, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(fx + hr * 0.56, fy + hr * 0.34, hr * 0.2, hr * 0.13, 0, 0, TAU); ctx.fill();
    // 目
    var lw = Math.max(2.2, hr * 0.065);
    for (side = -1; side <= 1; side += 2) {
      var ex = fx + side * hr * 0.36, ey = fy + hr * 0.02;
      ctx.strokeStyle = '#3a2418'; ctx.fillStyle = '#3a2418'; ctx.lineWidth = lw; ctx.lineCap = 'round';
      if (this.laugh > 0.5 || this.blink) {
        ctx.beginPath();
        if (this.laugh > 0.5) { ctx.moveTo(ex - hr * 0.15, ey + 3); ctx.quadraticCurveTo(ex, ey - hr * 0.16, ex + hr * 0.15, ey + 3); }
        else { ctx.moveTo(ex - hr * 0.14, ey); ctx.quadraticCurveTo(ex, ey + 4, ex + hr * 0.14, ey); }
        ctx.stroke();
      } else {
        var er = hr * (0.12 + 0.035 * this.mouth);
        ctx.beginPath(); ctx.ellipse(ex + this.lookX * 3, ey + this.lookY * 2, er, er * 1.3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex + this.lookX * 3 - er * 0.35, ey + this.lookY * 2 - er * 0.45, er * 0.38, 0, TAU); ctx.fill();
      }
      if (this.kind === 'dad') {   // めがね
        ctx.strokeStyle = 'rgba(60,50,45,0.85)'; ctx.lineWidth = lw * 0.8;
        ctx.beginPath(); ctx.arc(ex, ey, hr * 0.25, 0, TAU); ctx.stroke();
      }
      // まゆ
      ctx.strokeStyle = this.kind === 'grandma' ? 'rgba(150,140,130,0.9)' : 'rgba(70,46,34,0.8)'; ctx.lineWidth = lw * 0.9;
      var bu = this.mouth * hr * 0.1;
      ctx.beginPath(); ctx.moveTo(ex - hr * 0.15, ey - hr * 0.3 - bu); ctx.quadraticCurveTo(ex, ey - hr * 0.38 - bu, ex + hr * 0.15, ey - hr * 0.3 - bu); ctx.stroke();
    }
    if (this.kind === 'dad') { ctx.beginPath(); ctx.moveTo(fx - hr * 0.11, fy); ctx.lineTo(fx + hr * 0.11, fy); ctx.stroke(); }
    // 口: 見守る(小さなo)・わあ(大きなo)・にっこり・大笑い
    var my = fy + hr * 0.5, mo = this.mouth, sm = this.smile;
    if (this.laugh > 0.3 || (sm > 0.6 && mo > 0.35)) {
      ctx.fillStyle = '#b9413f';
      ctx.beginPath(); ctx.moveTo(fx - hr * 0.28, my - 3);
      ctx.quadraticCurveTo(fx, my + hr * 0.5 * mo, fx + hr * 0.28, my - 3);
      ctx.quadraticCurveTo(fx, my + 2, fx - hr * 0.28, my - 3); ctx.fill();
      ctx.fillStyle = '#ff8f9a';
      ctx.beginPath(); ctx.ellipse(fx, my + hr * 0.16 * mo, hr * 0.12, hr * 0.07 * mo + 0.5, 0, 0, TAU); ctx.fill();
    } else if (sm > 0.3 && mo < 0.3) {
      ctx.strokeStyle = '#b9413f'; ctx.lineWidth = lw * 1.1;
      ctx.beginPath(); ctx.moveTo(fx - hr * 0.22, my - 2); ctx.quadraticCurveTo(fx, my + hr * 0.2 * sm, fx + hr * 0.22, my - 2); ctx.stroke();
    } else {
      ctx.fillStyle = '#b9413f';
      ctx.beginPath(); ctx.ellipse(fx, my + 2, hr * (0.07 + 0.08 * mo), hr * (0.05 + 0.2 * mo), 0, 0, TAU); ctx.fill();
    }
    // 前髪・帽子
    ctx.fillStyle = K.hair;
    ctx.beginPath();
    if (this.kind === 'boy') {
      ctx.ellipse(0, hy - hr * 0.55, hr * 1.02, hr * 0.55, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = '#3d8fd8';   // ぼうし
      ctx.beginPath(); ctx.ellipse(0, hy - hr * 0.62, hr * 1.04, hr * 0.62, 0, Math.PI, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hr * 0.35, hy - hr * 0.6, hr * 0.85, hr * 0.13, 0, 0, TAU); ctx.fill();
    } else if (this.kind === 'mom') {
      ctx.moveTo(-hr * 1.02, hy + hr * 0.1);
      ctx.bezierCurveTo(-hr * 1.1, hy - hr * 1.3, hr * 1.1, hy - hr * 1.3, hr * 1.02, hy + hr * 0.1);
      ctx.quadraticCurveTo(hr * 0.6, hy - hr * 0.6, -hr * 0.1, hy - hr * 0.5);
      ctx.quadraticCurveTo(-hr * 0.7, hy - hr * 0.4, -hr * 1.02, hy + hr * 0.1);
      ctx.fill();
    } else {
      ctx.moveTo(-hr * 0.98, hy - hr * 0.05);
      ctx.bezierCurveTo(-hr * 1.0, hy - hr * 1.25, hr * 1.0, hy - hr * 1.25, hr * 0.98, hy - hr * 0.05);
      ctx.quadraticCurveTo(hr * 0.7, hy - hr * 0.62, 0, hy - hr * 0.6);
      ctx.quadraticCurveTo(-hr * 0.7, hy - hr * 0.62, -hr * 0.98, hy - hr * 0.05);
      ctx.fill();
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------
  var Crowd = { list: [] };
  Crowd.init = function () {
    Crowd.list = [
      new Person('grandma', -545, 702, 0.56),
      new Person('mom', -400, 716, 0.6),
      new Person('boy', 335, 694, 0.56, { mirror: true }),
      new Person('dad', 478, 708, 0.6, { mirror: true })
    ];
  };
  Crowd.setMood = function (m, spread) {
    for (var i = 0; i < Crowd.list.length; i++) Crowd.list[i].setMood(m, spread ? Math.random() * spread : 0);
  };
  Crowd.lookAt = function (wx, wy) {
    for (var i = 0; i < Crowd.list.length; i++) Crowd.list[i].lookAt(wx, wy);
  };
  Crowd.update = function (dt) {
    for (var i = 0; i < Crowd.list.length; i++) Crowd.list[i].update(dt);
  };
  Crowd.draw = function (ctx, x0, x1) {
    for (var i = 0; i < Crowd.list.length; i++) {
      var p = Crowd.list[i];
      if (p.x + 80 < x0 || p.x - 80 > x1) continue;
      p.draw(ctx);
    }
  };
  // 内側から見る画面での並び（画面の横はば vw、高さ1000の座標）
  Crowd.drawInside = function (ctx, vw, drift) {
    var L = Crowd.list, u = vw / 1430;
    var spots = [[-470, 905, 1.0], [-215, 935, 1.12], [205, 885, 1.22], [455, 925, 1.08]];
    for (var i = 0; i < L.length; i++) {
      var sp = spots[i];
      L[i].draw(ctx, sp[0] * u + drift * (0.6 + 0.2 * i), sp[1], sp[2]);
    }
  };
  BB.Crowd = Crowd;
  BB.Person = Person;
})(window.BB);
