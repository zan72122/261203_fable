'use strict';
/* 女の子（シャボン玉の大きさをくらべる「ものさし」）。すべて Canvas のパスで描く */
(function (BB) {
  var TAU = BB.TAU;
  var SKIN = '#ffdcc4', SKIN_D = '#f3bfa3', HAIR = '#5a3a2a', HAIR_L = '#7d543c';
  var DRESS_L = '#ffe684', DRESS_D = '#f6c23e', BOOT = '#ff6f93', BOOT_D = '#d94a72', RIBBON = '#ff86ad';

  // 腕のポーズ（肩からの手の位置。右手用、左は左右反転）
  var POSES = {
    idle: [13, 86], watch: [16, 80], wow: [14, -44], joy: [50, -80], clap: [-33, 14], peek: [26, -20]
  };

  function Girl(x, footY) {
    this.x = x; this.footY = footY;
    this.lookX = 0; this.lookY = 0;        // 視線（-1..1）
    this.tLookX = 0; this.tLookY = 0;
    this.mood = 'idle';
    this.mouth = 0; this.happy = 0;        // 口の開き、にっこり目
    this.handR = [13, 86]; this.handL = [13, 86];
    this.blinkT = 2; this.blink = 0;
    this.jumpT = -1; this.jump = 0;
    this.tail = 0; this.tailV = 0;         // おさげのゆれ
    this.time = 0;
    this.clapT = 0;
    // 体の動き: 前かがみ（lean: 左が負）、ひざを曲げる（crouch 0..1）、歩く、指さす
    this.lean = 0; this.tLean = 0;
    this.crouch = 0; this.tCrouch = 0;
    this.walkPh = 0; this.walkAmt = 0; this.walkSpeed = 0;
    this.pointAmt = 0; this.tPoint = 0; this.pointX = 0; this.pointY = 0;
  }
  // 頭の中心（世界座標。前かがみ・しゃがみを反映）
  Girl.prototype.headPos = function () {
    var drop = this.crouch * 38, hipY = -112 + drop, L = 206;
    return [this.x + Math.sin(this.lean) * L, this.footY - this.jump + hipY - Math.cos(this.lean) * L];
  };
  /* 歩く速さ（世界単位/秒。0 で止まる） */
  Girl.prototype.setWalk = function (speed) { this.walkSpeed = speed; };
  Girl.prototype.pointAt = function (on, wx, wy) {
    this.tPoint = on ? 1 : 0;
    if (on) { this.pointX = wx; this.pointY = wy; }
  };

  Girl.prototype.setMood = function (m) {
    if (this.mood === m) return;
    this.mood = m;
    if (m === 'joy') { this.jumpT = 0; this.tailV += 3; }
    if (m === 'clap') this.clapT = 0;
  };
  // 見つめる先（世界座標）
  Girl.prototype.lookAt = function (wx, wy) {
    var hp = this.headPos(), hx = hp[0], hy = hp[1];
    var dx = wx - hx, dy = wy - hy;
    var d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
    var m = Math.min(1, d / 160);
    this.tLookX = dx / d * m; this.tLookY = dy / d * m;
  };

  Girl.prototype.update = function (dt, breeze) {
    this.time += dt;
    var k = 1 - Math.exp(-dt * 7);
    this.lookX += (this.tLookX - this.lookX) * k;
    this.lookY += (this.tLookY - this.lookY) * k;
    var m = this.mood;
    var tm = m === 'wow' ? 0.95 : (m === 'joy' ? 0.7 : (m === 'clap' ? 0.55 : (m === 'watch' ? 0.28 : 0.05)));
    var th = (m === 'joy' || m === 'clap') ? 1 : 0;
    this.mouth += (tm - this.mouth) * (1 - Math.exp(-dt * 9));
    this.happy += (th - this.happy) * (1 - Math.exp(-dt * 8));
    // 手
    var pr = POSES[m] || POSES.idle, pl = pr, kk = 1 - Math.exp(-dt * 8);
    var tx = pr[0], ty = pr[1];
    if (m === 'clap') { this.clapT += dt; tx += Math.abs(Math.sin(this.clapT * 13)) * 16; }
    if (m === 'joy') { ty += Math.sin(this.time * 9) * 5; }
    this.handR[0] += (tx - this.handR[0]) * kk; this.handR[1] += (ty - this.handR[1]) * kk;
    this.handL[0] += (tx - this.handL[0]) * kk; this.handL[1] += (ty - this.handL[1]) * kk;
    // まばたき
    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = 2.2 + Math.random() * 3;
    this.blink = this.blinkT < 0.13 ? 1 : 0;
    // ぴょんぴょん
    if (this.jumpT >= 0) {
      this.jumpT += dt;
      var jt = this.jumpT;
      this.jump = jt < 1.5 ? Math.abs(Math.sin(jt * 7.2)) * 17 * (1 - jt / 1.5) : 0;
      if (jt > 1.5) this.jumpT = -1;
    } else this.jump = 0;
    // からだの動き
    var kb = 1 - Math.exp(-dt * 4.5);
    this.lean += (this.tLean - this.lean) * kb;
    this.crouch += (this.tCrouch - this.crouch) * kb;
    this.pointAmt += (this.tPoint - this.pointAmt) * (1 - Math.exp(-dt * 6));
    var wa = Math.min(1, Math.abs(this.walkSpeed) / 120);
    this.walkAmt += (wa - this.walkAmt) * (1 - Math.exp(-dt * 8));
    this.walkPh += dt * (Math.abs(this.walkSpeed) / 38 + 2 * this.walkAmt);
    // おさげ: ばねで揺れる
    var target = (breeze || 0) * 0.25 - this.lookX * 0.12 - this.lean * 0.8 - this.walkSpeed * 0.0012;
    this.tailV += ((target - this.tail) * 60 - this.tailV * 6) * dt;
    this.tail += this.tailV * dt;
  };

  // 2本の骨で手の位置を決める（ひじは外側へ）
  function elbow(sx, sy, hx, hy, l1, l2, side) {
    var dx = hx - sx, dy = hy - sy;
    var d = Math.sqrt(dx * dx + dy * dy);
    var maxd = l1 + l2 - 0.5;
    if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
    var a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    var h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    var mx = sx + dx * a / d, my = sy + dy * a / d;
    // 垂直方向に外へ逃がす
    var nx = -dy / d, ny = dx / d;
    if ((nx * side) < 0) { nx = -nx; ny = -ny; }
    return [mx + nx * h, my + ny * h, sx + dx, sy + dy];
  }

  function arm(ctx, side, hand, sy0) {
    var sx = side * 36, sy = sy0 == null ? -238 : sy0;
    var e = elbow(sx, sy, sx + side * hand[0], sy + hand[1], 46, 46, side);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = SKIN_D; ctx.lineWidth = 20;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(e[0], e[1]); ctx.lineTo(e[2], e[3]); ctx.stroke();
    ctx.strokeStyle = SKIN; ctx.lineWidth = 17;
    ctx.beginPath(); ctx.moveTo(sx - 1, sy - 1); ctx.lineTo(e[0] - 1, e[1] - 1); ctx.lineTo(e[2] - 1, e[3] - 1); ctx.stroke();
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.arc(e[2], e[3], 12, 0, TAU); ctx.fill();
    // ふくらんだ袖
    ctx.fillStyle = side < 0 ? DRESS_L : DRESS_D;
    ctx.beginPath(); ctx.ellipse(sx + side * 1, sy + 4, 17, 15, 0, 0, TAU); ctx.fill();
  }

  // 足もとの影
  Girl.prototype.drawShadow = function (ctx) {
    ctx.fillStyle = 'rgba(90,60,30,' + (0.28 - this.jump * 0.008) + ')';
    ctx.beginPath(); ctx.ellipse(this.x + 4 + this.lean * 30, this.footY + 1, 44 + this.crouch * 10 - this.jump * 0.6, 9, 0, 0, TAU); ctx.fill();
  };

  Girl.prototype.draw = function (ctx) {
    var t = this.time;
    var breath = Math.sin(t * 1.9) * 1.4;
    var drop = this.crouch * 38;
    var wa = this.walkAmt, bob = -Math.abs(Math.sin(this.walkPh)) * 6 * wa;
    var lean = this.lean + (this.walkSpeed > 0 ? 1 : -1) * 0.05 * wa;
    ctx.save();
    ctx.translate(this.x, this.footY - this.jump);
    // 上半身は腰を中心に かたむける
    function upper() {
      ctx.translate(0, drop + bob - 112);
      ctx.rotate(lean);
      ctx.translate(0, 112);
    }
    ctx.save();
    upper();

    // --- 後ろ髪 ---
    var hx = this.lookX * 5, hy = -318 - breath + this.lookY * 3;
    ctx.fillStyle = HAIR;
    ctx.beginPath(); ctx.ellipse(hx, hy - 6, 67, 63, 0, 0, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 64, hy - 10); ctx.quadraticCurveTo(hx - 75, hy + 40, hx - 53, hy + 51);
    ctx.quadraticCurveTo(hx - 40, hy + 57, hx - 30, hy + 42);
    ctx.lineTo(hx + 30, hy + 42);
    ctx.quadraticCurveTo(hx + 40, hy + 57, hx + 53, hy + 51);
    ctx.quadraticCurveTo(hx + 75, hy + 40, hx + 64, hy - 10);
    ctx.closePath(); ctx.fill();
    // おさげ
    var s;
    for (s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.translate(hx + s * 62, hy + 22);
      ctx.rotate(this.tail + s * 0.16);
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.bezierCurveTo(-22, 26, -18, 62, 0, 74);
      ctx.bezierCurveTo(18, 62, 22, 26, 9, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = HAIR_L; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-3, 14); ctx.quadraticCurveTo(-9, 40, -1, 62); ctx.stroke();
      // リボン
      ctx.fillStyle = RIBBON;
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-17, -9); ctx.lineTo(-15, 11); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(17, -9); ctx.lineTo(15, 11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffb3cb';
      ctx.beginPath(); ctx.arc(0, 2, 5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // --- 脚と長ぐつ（しゃがむと ひざが外へ、歩くと交互に上がる） ---
    for (s = -1; s <= 1; s += 2) {
      var lift = wa * Math.max(0, Math.sin(this.walkPh + (s > 0 ? 0 : Math.PI))) * 13;
      var hipX = s * 18 + Math.sin(lean) * 6, hipY = -108 + drop + bob;
      var ankX = s * 19, ankY = -46 - lift;
      var kneeX = (hipX + ankX) / 2 + s * this.crouch * 20, kneeY = (hipY + ankY) / 2;
      ctx.strokeStyle = s < 0 ? SKIN : SKIN_D; ctx.lineWidth = 20; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(ankX, ankY); ctx.stroke();
      ctx.save(); ctx.translate(0, -lift);
      var bx = s * 19;
      var bg2 = ctx.createLinearGradient(bx - 17, 0, bx + 17, 0);
      bg2.addColorStop(0, '#ff93ae'); bg2.addColorStop(0.5, BOOT); bg2.addColorStop(1, BOOT_D);
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.moveTo(bx - 14, -50); ctx.lineTo(bx + 14, -50);
      ctx.quadraticCurveTo(bx + 15, -22, bx + 19, -10);
      ctx.quadraticCurveTo(bx + 21, 2, bx + 8, 2);
      ctx.lineTo(bx - 8, 2);
      ctx.quadraticCurveTo(bx - 21, 2, bx - 19, -10);
      ctx.quadraticCurveTo(bx - 15, -22, bx - 14, -50);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffc2d2';
      ctx.beginPath(); ctx.roundRect(bx - 15.5, -54, 31, 9, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(bx - 7, -14, 4, 8, 0.2, 0, TAU); ctx.fill();
      ctx.restore();
    }

    ctx.save();
    upper();
    // --- ワンピース ---
    var sway = this.tail * 14;
    var dg = ctx.createLinearGradient(-80, 0, 80, 0);
    dg.addColorStop(0, DRESS_L); dg.addColorStop(0.45, '#ffd95e'); dg.addColorStop(1, DRESS_D);
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(-30, -252 - breath);
    ctx.quadraticCurveTo(-44, -236, -42, -214);
    ctx.quadraticCurveTo(-52, -160, -82 + sway, -112);
    ctx.quadraticCurveTo(-60 + sway, -98, -40 + sway, -108);
    ctx.quadraticCurveTo(-20 + sway, -96, 0 + sway, -106);
    ctx.quadraticCurveTo(20 + sway, -96, 40 + sway, -108);
    ctx.quadraticCurveTo(60 + sway, -98, 82 + sway, -112);
    ctx.quadraticCurveTo(52, -160, 42, -214);
    ctx.quadraticCurveTo(44, -236, 30, -252 - breath);
    ctx.closePath(); ctx.fill();
    // すその白いふち
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-80 + sway, -113);
    ctx.quadraticCurveTo(-60 + sway, -100, -40 + sway, -110);
    ctx.quadraticCurveTo(-20 + sway, -98, 0 + sway, -108);
    ctx.quadraticCurveTo(20 + sway, -98, 40 + sway, -110);
    ctx.quadraticCurveTo(60 + sway, -100, 80 + sway, -113);
    ctx.stroke();
    // 水玉もよう
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    var dots = [[-30, -150], [8, -170], [34, -138], [-6, -128], [-48, -124], [52, -122], [-18, -196], [22, -206]];
    for (var i = 0; i < dots.length; i++) {
      ctx.beginPath(); ctx.arc(dots[i][0] + sway * (1 - (dots[i][1] + 100) / -150), dots[i][1], 4.2, 0, TAU); ctx.fill();
    }

    // --- 腕（指さすときは 片手を見ている先へのばす） ---
    var hl = this.handL, hr = this.handR;
    if (this.pointAmt > 0.01) {
      var hp = this.headPos();
      var pdx = this.pointX - this.x, pdy = this.pointY - (hp[1] + 80);
      var pa = Math.atan2(pdy, pdx) - lean, ps = pdx >= 0 ? 1 : -1;
      var hx2 = Math.cos(pa) * 86, hy2 = Math.sin(pa) * 86, m = this.pointAmt;
      var ph = [BB.lerp((ps > 0 ? hr : hl)[0], hx2 * ps, m), BB.lerp((ps > 0 ? hr : hl)[1], hy2, m)];
      if (ps > 0) hr = ph; else hl = ph;
    }
    arm(ctx, -1, hl);
    arm(ctx, 1, hr);

    // --- 首とえり ---
    ctx.fillStyle = SKIN_D;
    ctx.beginPath(); ctx.roundRect(-11, -268 - breath, 22, 22, 6); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-15, -249 - breath, 17, 9, 0.35, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(15, -249 - breath, 17, 9, -0.35, 0, TAU); ctx.fill();

    // --- 顔 ---
    var fg = ctx.createRadialGradient(hx - 18, hy - 16, 6, hx, hy, 66);
    fg.addColorStop(0, '#fff0e2'); fg.addColorStop(0.6, SKIN); fg.addColorStop(1, '#f6c6aa');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(hx, hy, 59, 56, 0, 0, TAU); ctx.fill();
    // 耳
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.ellipse(hx - 58, hy + 6, 7, 10, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 58, hy + 6, 7, 10, 0, 0, TAU); ctx.fill();

    var fx = hx + this.lookX * 14, fy = hy + this.lookY * 8;
    // ほっぺ
    ctx.fillStyle = 'rgba(255,120,135,0.34)';
    ctx.beginPath(); ctx.ellipse(fx - 36, fy + 22, 13, 8.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(fx + 36, fy + 22, 13, 8.5, 0, 0, TAU); ctx.fill();
    // 目
    var open = this.blink ? 0 : 1 - this.happy;
    for (s = -1; s <= 1; s += 2) {
      var ex = fx + s * 23, ey = fy + 6;
      if (open < 0.15) {
        ctx.strokeStyle = '#3a2418'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath();
        if (this.happy > 0.5) { ctx.moveTo(ex - 9, ey + 2); ctx.quadraticCurveTo(ex, ey - 9, ex + 9, ey + 2); }
        else { ctx.moveTo(ex - 9, ey); ctx.quadraticCurveTo(ex, ey + 5, ex + 9, ey); }
        ctx.stroke();
      } else {
        var eh = 12.5 * (0.35 + 0.65 * open) * (1 + this.mouth * 0.12);
        ctx.fillStyle = '#3a2418';
        ctx.beginPath(); ctx.ellipse(ex + this.lookX * 4, ey + this.lookY * 3, 9.2, eh, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6b4630';
        ctx.beginPath(); ctx.ellipse(ex + this.lookX * 4, ey + this.lookY * 3 + eh * 0.25, 6, eh * 0.55, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex + this.lookX * 4 - 3.2, ey + this.lookY * 3 - eh * 0.38, 3.6, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + this.lookX * 4 + 3.4, ey + this.lookY * 3 + eh * 0.3, 1.7, 0, TAU); ctx.fill();
      }
      // まゆ
      ctx.strokeStyle = 'rgba(90,58,42,0.75)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 8, ey - 20 - this.mouth * 4); ctx.quadraticCurveTo(ex, ey - 24 - this.mouth * 5, ex + 8, ey - 20 - this.mouth * 4);
      ctx.stroke();
    }
    // 口
    var mo = this.mouth, my = fy + 31;
    if (mo < 0.2) {
      ctx.strokeStyle = '#c0504a'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fx - 9, my - 2); ctx.quadraticCurveTo(fx, my + 6, fx + 9, my - 2); ctx.stroke();
    } else if (this.happy > 0.5) {
      // にっこり
      ctx.fillStyle = '#b9413f';
      ctx.beginPath(); ctx.moveTo(fx - 13, my - 3);
      ctx.quadraticCurveTo(fx, my + 20 * mo, fx + 13, my - 3);
      ctx.quadraticCurveTo(fx, my + 1, fx - 13, my - 3); ctx.fill();
      ctx.fillStyle = '#ff8f9a';
      ctx.beginPath(); ctx.ellipse(fx, my + 6 * mo, 6, 3.4 * mo, 0, 0, TAU); ctx.fill();
    } else {
      // わあ
      ctx.fillStyle = '#b9413f';
      ctx.beginPath(); ctx.ellipse(fx, my + 2, 5 + 4 * mo, 2 + 9 * mo, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff8f9a';
      ctx.beginPath(); ctx.ellipse(fx, my + 2 + 5 * mo, 3.5 + 2 * mo, 3.2 * mo, 0, 0, TAU); ctx.fill();
    }
    // 前髪
    ctx.fillStyle = HAIR;
    ctx.beginPath();
    ctx.moveTo(hx - 60, hy - 4);
    ctx.bezierCurveTo(hx - 66, hy - 70, hx + 66, hy - 70, hx + 60, hy - 4);
    ctx.quadraticCurveTo(hx + 52, hy - 26, hx + 34, hy - 24);
    ctx.quadraticCurveTo(hx + 22, hy - 18, hx + 10, hy - 26);
    ctx.quadraticCurveTo(hx - 4, hy - 16, hx - 18, hy - 26);
    ctx.quadraticCurveTo(hx - 34, hy - 18, hx - 46, hy - 26);
    ctx.quadraticCurveTo(hx - 56, hy - 20, hx - 60, hy - 4);
    ctx.closePath(); ctx.fill();
    // 髪のつや
    ctx.strokeStyle = HAIR_L; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - 40, hy - 44); ctx.quadraticCurveTo(hx - 12, hy - 58, hx + 18, hy - 52); ctx.stroke();
    ctx.restore();
    ctx.restore();
  };

  BB.Girl = Girl;
})(window.BB);
