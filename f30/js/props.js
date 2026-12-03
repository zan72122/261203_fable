/* ろくろ陶芸 — 動くもの：回る台のピン穴とどべ、足もとのどべ、しぶき、スポンジと水、竹べら、切り糸 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, PI = Math.PI, TAU = U.TAU;

  /* ---------- 回る台 ---------- */
  var WH = RK.wheel = { rot: 0, omega: 0, slurry: 0.25, marks: [], parts: [] };
  (function () {
    var r = U.rng(4);
    for (var i = 0; i < 14; i++) WH.marks.push({ a: r() * TAU, r: 6.5 + r() * 7.5, len: 0.15 + r() * 0.5, w: 0.25 + r() * 0.6, al: 0.1 + r() * 0.18 });
  })();

  function P(cam, x, y, z, o) { o.x = cam.cx + x * cam.k; o.y = cam.cy - y * cam.k * cam.cosT + z * cam.k * cam.sinT; return o; }
  var T1 = { x: 0, y: 0 }, T2 = { x: 0, y: 0 };

  /* 器より先に描く（奥のものは器にかくれる） */
  WH.drawHead = function (ctx, cam, baseR, wetness, dryK) {
    var rot = WH.rot, om = WH.omega, i;
    var blur = Math.min(1.4, om * TAU / 60);       /* 1フレームで回る角度 */
    ctx.lineCap = 'round';
    /* ピン穴（2つ）。速く回るときは弧のかたちにぶれる */
    for (i = 0; i < 2; i++) {
      var a = rot + i * PI, rr = 11.6, pr = 0.5;
      P(cam, Math.sin(a) * rr, 0, Math.cos(a) * rr, T1);
      if (blur < 0.05) {
        ctx.fillStyle = 'rgba(28,30,34,0.85)';
        ctx.beginPath(); ctx.ellipse(T1.x, T1.y, pr * cam.k, pr * cam.k * cam.sinT, 0, 0, TAU); ctx.fill();
      } else {
        var arcL = blur * rr;
        ctx.strokeStyle = 'rgba(28,30,34,' + (0.85 * U.clamp(pr * 2 / (arcL + pr * 2), 0.12, 1)).toFixed(3) + ')';
        ctx.lineWidth = pr * 2 * cam.k * cam.sinT * 1.1;
        ctx.beginPath();
        for (var s = 0; s <= 8; s++) {
          var aa = a - blur * s / 8;
          P(cam, Math.sin(aa) * rr, 0, Math.cos(aa) * rr, T2);
          if (s) ctx.lineTo(T2.x, T2.y); else ctx.moveTo(T2.x, T2.y);
        }
        ctx.stroke();
      }
    }
    /* どべのあと（回るのが見える） */
    var mess = U.sat(WH.slurry) * (1 - dryK * 0.6);
    for (i = 0; i < WH.marks.length; i++) {
      var m = WH.marks[i], a0 = rot + m.a, l = m.len + blur;
      ctx.strokeStyle = 'rgba(118,86,60,' + (m.al * 0.8 * (0.35 + mess)).toFixed(3) + ')';
      ctx.lineWidth = m.w * cam.k * cam.sinT * 2.2;
      ctx.beginPath();
      for (var q = 0; q <= 6; q++) {
        var ang = a0 - l * q / 6;
        P(cam, Math.sin(ang) * m.r, 0, Math.cos(ang) * m.r, T1);
        if (q) ctx.lineTo(T1.x, T1.y); else ctx.moveTo(T1.x, T1.y);
      }
      ctx.stroke();
    }
    /* 足もとにたまったどべ（ぬれてつやがある） */
    if (baseR > 0) {
      var R0 = baseR, R1 = baseR + 0.6 + 1.6 * mess;
      ctx.save();
      ctx.translate(cam.cx, cam.cy); ctx.scale(1, cam.sinT);
      var gr = ctx.createRadialGradient(0, 0, R0 * cam.k * 0.9, 0, 0, R1 * cam.k);
      var c = dryK > 0.5 ? '170,150,130' : '104,74,52';
      gr.addColorStop(0, 'rgba(' + c + ',' + (0.75 * (0.4 + mess)).toFixed(3) + ')');
      gr.addColorStop(0.6, 'rgba(' + c + ',' + (0.45 * (0.4 + mess)).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R1 * cam.k, 0, TAU); ctx.fill();
      /* 窓が映るつや */
      if (wetness > 0.05) {
        ctx.strokeStyle = 'rgba(255,248,232,' + (0.3 * wetness * (1 - dryK)).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 0.25 * cam.k);
        ctx.beginPath(); ctx.arc(0, 0, (R0 + 0.35 + 0.5 * mess) * cam.k, PI * 1.05, PI * 1.45); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, (R0 + 0.3) * cam.k, PI * 0.15, PI * 0.42); ctx.stroke();
      }
      ctx.restore();
    }
  };

  /* しぶき・水のつぶ（画面座標） */
  WH.spray = function (x, y, vx, vy, n, col, size) {
    for (var i = 0; i < n && WH.parts.length < 160; i++)
      WH.parts.push({ x: x, y: y, vx: vx + U.rand(-1, 1) * 60, vy: vy + U.rand(-1, 0.3) * 60, l: 0, L: 0.35 + Math.random() * 0.4, r: (size || 1.4) * (0.6 + Math.random() * 0.8), c: col || 0 });
  };
  WH.updateParts = function (dt) {
    for (var i = WH.parts.length - 1; i >= 0; i--) {
      var p = WH.parts[i];
      p.l += dt; p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.l > p.L) WH.parts.splice(i, 1);
    }
  };
  WH.drawParts = function (ctx) {
    for (var i = 0; i < WH.parts.length; i++) {
      var p = WH.parts[i], a = 1 - p.l / p.L;
      ctx.fillStyle = p.c ? 'rgba(110,80,58,' + (0.7 * a).toFixed(3) + ')' : 'rgba(225,235,240,' + (0.65 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 1.3, 0, 0, TAU); ctx.fill();
    }
  };

  /* ---------- スポンジと水 ---------- */
  var SP = RK.sponge = { st: 'rest', t: 0, x: 0, y: 0, sq: 0, wet: 1, drops: [], onDrop: null };
  SP.restPos = function () { var b = RK.scene.bucket; return { x: b.x + b.r * 0.5, y: (b.top || b.y) - b.r * 0.12 }; };
  SP.start = function (target) {
    if (this.st !== 'rest') return false;
    this.st = 'go'; this.t = 0; this.target = target;
    var r = this.restPos(); this.x0 = r.x; this.y0 = r.y;
    return true;
  };
  SP.update = function (dt, target) {
    var r = this.restPos();
    if (target) this.target = target;
    this.t += dt;
    if (this.st === 'rest') { this.x = r.x; this.y = r.y; this.sq = U.approach(this.sq, 0, 8, dt); this.wet = Math.min(1, this.wet + dt * 0.5); }
    else if (this.st === 'go') {
      var k = U.easeInOut(this.t / 0.55);
      this.x = U.lerp(this.x0, this.target.x, k); this.y = U.lerp(this.y0, this.target.y, k) - Math.sin(k * PI) * 60;
      if (this.t >= 0.55) { this.st = 'squeeze'; this.t = 0; RK.audio.play('squeeze'); }
    } else if (this.st === 'squeeze') {
      this.x = this.target.x; this.y = this.target.y;
      this.sq = Math.sin(U.sat(this.t / 0.8) * PI) * 0.9;
      if (this.t < 0.7 && Math.random() < dt * 40) {
        var w = 26 * this.sizeK();
        this.drops.push({ x: this.x + U.rand(-w, w) * 0.6, y: this.y + 14 * this.sizeK(), vy: U.rand(30, 90), vx: U.rand(-15, 15), l: 0 });
      }
      if (this.t >= 0.9) { this.st = 'back'; this.t = 0; this.wet = 0.2; this.x0 = this.x; this.y0 = this.y; }
    } else if (this.st === 'back') {
      var k2 = U.easeInOut(this.t / 0.5);
      this.x = U.lerp(this.x0, r.x, k2); this.y = U.lerp(this.y0, r.y, k2) - Math.sin(k2 * PI) * 40;
      if (this.t >= 0.5) { this.st = 'rest'; this.t = 0; RK.audio.play('dip'); }
    }
    /* しずく */
    for (var i = this.drops.length - 1; i >= 0; i--) {
      var d = this.drops[i];
      d.l += dt; d.vy += 1100 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      if (this.onDrop && this.onDrop(d)) { this.drops.splice(i, 1); continue; }
      if (d.l > 2 || d.y > V.H + 20) this.drops.splice(i, 1);
    }
  };
  SP.sizeK = function () { return Math.max(0.9, Math.min(V.W, V.H) / 560); };
  SP.hit = function (x, y) {
    var b = RK.scene.bucket; if (!b) return false;
    var dx = (x - b.x) / (b.r * 1.15), dy = (y - b.y) / (b.r * 1.05);
    if (dx * dx + dy * dy < 1) return true;
    return U.dist(x, y, this.x, this.y) < 45 * this.sizeK();
  };
  SP.draw = function (ctx, alpha) {
    var s = this.sizeK(), w = 30 * s, h = 17 * s, sq = this.sq;
    var ww = w * (1 + sq * 0.12), hh = h * (1 - sq * 0.45);
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.st === 'rest' ? -0.25 : 0.05);
    var wet = this.wet;
    var gr = ctx.createLinearGradient(0, -hh, 0, hh);
    gr.addColorStop(0, U.rgb(U.mix([236, 200, 96], [196, 156, 70], wet * 0.6)));
    gr.addColorStop(1, U.rgb(U.mix([196, 150, 60], [150, 110, 40], wet * 0.6)));
    ctx.fillStyle = gr;
    rr(ctx, -ww, -hh, ww * 2, hh * 2, Math.min(ww, hh) * 0.55); ctx.fill();
    /* 小さな穴 */
    var r = U.rng(9);
    ctx.fillStyle = 'rgba(120,84,30,0.45)';
    for (var i = 0; i < 46; i++) {
      var px = (r() * 2 - 1) * ww * 0.85, py = (r() * 2 - 1) * hh * 0.75, pr = (0.6 + r() * 1.4) * s;
      ctx.beginPath(); ctx.ellipse(px, py, pr, pr * (1 - sq * 0.4), 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,250,220,0.25)';
    rr(ctx, -ww * 0.85, -hh * 0.9, ww * 1.7, hh * 0.5, hh * 0.25); ctx.fill();
    ctx.restore();
    /* しずく */
    ctx.fillStyle = 'rgba(214,228,236,0.85)';
    for (var j = 0; j < this.drops.length; j++) {
      var d = this.drops[j], v = Math.min(3, d.vy / 300);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, 1.6 * s, (1.8 + v * 1.6) * s, 0, 0, TAU); ctx.fill();
    }
  };
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  RK.rrect = rr;

  /* ---------- 竹べら ---------- */
  var TL = RK.tool = { vis: 0, x: 0, y: 0, ang: -2.3, active: false };
  TL.draw = function (ctx, x, y, ang, alpha) {
    if (alpha <= 0.01) return;
    var s = Math.max(0.75, Math.min(V.W, V.H) / 800), L = 175 * s, w = 12 * s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.rotate(ang);
    /* 影 */
    ctx.fillStyle = 'rgba(30,20,10,0.18)';
    ctx.beginPath(); ctx.moveTo(4 * s, 6 * s); ctx.lineTo(L + 4 * s, 6 * s - w * 0.5); ctx.lineTo(L + 4 * s, 6 * s + w * 0.5); ctx.closePath(); ctx.fill();
    var gr = ctx.createLinearGradient(0, -w, 0, w);
    gr.addColorStop(0, '#f1dca8'); gr.addColorStop(0.45, '#d8b878'); gr.addColorStop(1, '#a88450');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(L * 0.12, -w * 0.55, L * 0.25, -w * 0.5);
    ctx.lineTo(L, -w * 0.5); ctx.quadraticCurveTo(L + w * 0.6, 0, L, w * 0.5); ctx.lineTo(L * 0.25, w * 0.5);
    ctx.quadraticCurveTo(L * 0.12, w * 0.55, 0, 0); ctx.closePath(); ctx.fill();
    /* 節 */
    ctx.strokeStyle = 'rgba(120,86,40,0.7)'; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.moveTo(L * 0.62, -w * 0.5); ctx.lineTo(L * 0.62, w * 0.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,245,210,0.6)'; ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.moveTo(L * 0.28, -w * 0.25); ctx.lineTo(L * 0.95, -w * 0.25); ctx.stroke();
    ctx.restore();
  };

  /* ---------- 切り糸 ---------- */
  RK.drawWire = function (ctx, cam, z, alpha) {
    var k = cam.k, half = 17;
    P(cam, -half, 0.15, z, T1); P(cam, half, 0.15, z, T2);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(70,70,74,0.9)'; ctx.lineWidth = Math.max(1, 0.06 * k);
    ctx.beginPath(); ctx.moveTo(T1.x, T1.y); ctx.lineTo(T2.x, T2.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(T1.x, T1.y - 0.6); ctx.lineTo(T2.x, T2.y - 0.6); ctx.stroke();
    /* 両はしの木の持ち手 */
    for (var i = 0; i < 2; i++) {
      var p = i ? T2 : T1, w = 0.6 * k, h = 2.2 * k;
      var gr = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
      gr.addColorStop(0, '#8a5a32'); gr.addColorStop(0.5, '#c08a56'); gr.addColorStop(1, '#7a4c28');
      ctx.fillStyle = gr; rr(ctx, p.x - w, p.y - h * 0.5, w * 2, h, w * 0.8); ctx.fill();
    }
    ctx.restore();
  };
})(window);
