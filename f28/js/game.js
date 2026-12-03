/* 砂丘 — 進行（文字なし）
   はじめ : 夕方前。しずかな砂丘。しばらくすると「なぞってごらん」の光の指が地面をすべる。
   中盤   : なぞった向きに突風 → 砂粒が飛び、地面に風紋ができる。
   転機   : 風が強まり（遅くとも約46秒で始まり、50秒すぎには強風）、稜線から砂が煙のように流れ、砂丘が動く。
   余韻   : 風がやむ。夕日が沈み、影がのびて色が変わる。風紋だけが残る。夜になったらさわると次の日。 */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;

  /* 太陽の高さ（転機からの時間 tt） */
  var SUNK = [[0, 10.5], [20, 8.2], [34, 4.8], [52, 1.6], [64, 0.0], [72, -1.4], [92, -4.2], [118, -7.4]];
  function keyf(K, t) {
    if (t <= K[0][0]) return K[0][1];
    for (var i = 0; i < K.length - 1; i++) {
      if (t <= K[i + 1][0]) { var a = (t - K[i][0]) / (K[i + 1][0] - K[i][0]); return K[i][1] + (K[i + 1][1] - K[i][1]) * (a * a * (3 - 2 * a) * 0.5 + a * 0.5); }
    }
    return K[K.length - 1][1];
  }

  var G = SD.game = {
    time: 0, sunE: 13, sunAz: -26 * U.DEG, dust: 0, plumeOn: 0,
    tFirst: -1, tLastSwipe: -100, tTurn: 46, turned: false, phase: 'calm',
    hintT: 0, hint: null, fade: 0, fadeDir: 0, ended: false, swipeAcc: 0, gustT: 0,
    wish: { x: 1, y: 0 }, prevail: { x: 1, y: 0 },
    tmp: { x: 0, y: 0 },

    init: function (cfg) {
      this.cfg = cfg;
      if (cfg.saz !== undefined) this.sunAz = cfg.saz * U.DEG;
      var T = SD.terrain;
      this.prevail = { x: T.wx, y: T.wy };
      this.reset();
    },
    reset: function () {
      this.time = 0; this.tFirst = -1; this.tLastSwipe = -100; this.tTurn = 46; this.turned = false;
      this.phase = 'calm'; this.hintT = 2.5; this.hint = null; this.ended = false; this.endT = 0;
      this.dust = 0; this.plumeOn = 0; this.autoT = 0; this.demoCount = 0;
      SD.terrain.mig = 0;
      var Rp = SD.rip;
      Rp.baseX = this.prevail.x; Rp.baseY = this.prevail.y; Rp.baseS = 1.5;
      this.wish = { x: this.prevail.x, y: this.prevail.y };
      this.sunE = this.cfg.e !== undefined ? this.cfg.e : 13;
    },

    /* 0..1 : 転機の強さ */
    storm: function () {
      if (!this.turned) return 0;
      var tt = this.time - this.tTurn;
      return U.sstep(0, 7, tt) * (1 - U.sstep(30, 42, tt));
    },

    update: function (dt) {
      this.time += dt;
      var t = this.time, Rp = SD.rip, T = SD.terrain;
      /* 転機の時刻：はじめてなぞってから約24秒（早くて30秒、おそくても46秒） */
      if (!this.turned) {
        if (this.tFirst >= 0) this.tTurn = U.clamp(this.tFirst + 24, 30, 46);
        if (t >= this.tTurn) { this.turned = true; this.phase = 'storm'; SD.audio.cue('storm'); }
      }
      var tt = t - this.tTurn, st = this.storm();
      /* 太陽 */
      if (this.cfg.e === undefined) {
        if (!this.turned) this.sunE = 13.5 - 3 * U.sat(t / this.tTurn);
        else this.sunE = keyf(SUNK, tt);
      }
      /* 全体の風：はじめはそよ風。なぞると少しだけその向きに。転機は卓越風が強く。最後は止む */
      var calmAfter = this.turned ? U.sstep(32, 46, tt) : 0;
      var breeze = (1.4 + 1.6 * U.sat((t - this.tLastSwipe < 6 ? 1 : 0))) * (1 - calmAfter);
      var target = breeze + st * 10.5;
      if (this.turned && tt > 46) target = 0;
      Rp.baseS = U.approach(Rp.baseS, target, target > Rp.baseS ? 0.9 : 0.5, dt);
      /* 向き：強風のときは卓越風、ふだんはなぞった向きへゆっくり */
      var wx = U.lerp(this.wish.x, this.prevail.x, U.sat(st * 1.4)), wy = U.lerp(this.wish.y, this.prevail.y, U.sat(st * 1.4));
      var wl = Math.sqrt(wx * wx + wy * wy) || 1;
      Rp.baseX = U.approach(Rp.baseX, wx / wl, 1.2, dt); Rp.baseY = U.approach(Rp.baseY, wy / wl, 1.2, dt);
      var bl = Math.sqrt(Rp.baseX * Rp.baseX + Rp.baseY * Rp.baseY) || 1; Rp.baseX /= bl; Rp.baseY /= bl;
      /* 砂ぼこり・稜線の砂けむり・砂丘の移動 */
      this.dust = U.approach(this.dust, st * 0.32, 0.6, dt);
      this.plumeOn = st;
      var ex = Math.max(0, Rp.baseS - 6.5);
      T.mig += ex * ex * 0.005 * dt;
      /* 合図：なぞったことがない／しばらくさわっていない → 光の指 */
      this.hintT -= dt;
      var idle = t - this.tLastSwipe;
      if (!this.hint && this.hintT <= 0 && !this.ended && (this.tFirst < 0 ? t > 2.5 : idle > 14) && !this.turned) {
        this.startHint();
      }
      if (this.hint) this.updHint(dt);
      /* 何もしなくても進むように：ときどき自然の突風 */
      this.autoT -= dt;
      if (!this.turned && this.tFirst < 0 && t > 9 && this.autoT <= 0) { this.autoT = 2.2 + Math.random() * 1.5; this.naturalGust(); }
      /* 夜：さわると次の日 */
      if (this.turned && tt > 100 && !this.ended) { this.ended = true; this.endT = 0; }
      if (this.ended) this.endT += dt;
      if (this.fadeDir) {
        this.fade = U.clamp(this.fade + this.fadeDir * dt / 1.4, 0, 1);
        if (this.fadeDir > 0 && this.fade >= 1) { this.newDay(); this.fadeDir = -1; }
        if (this.fadeDir < 0 && this.fade <= 0) this.fadeDir = 0;
      }
    },

    newDay: function () {
      var Rp = SD.rip;
      for (var l = 0; l < Rp.A.length; l++) { Rp.A[l].fill(0); Rp.layers[l].on = false; Rp.layers[l].mass = 0; }
      Rp.gusts.length = 0; Rp.baseLayer = -1; Rp.S.fill(0);
      SD.particles.grains.length = 0; SD.particles.puffs.length = 0;
      this.reset();
      SD.render.setCam(SD.render.camH);
      SD.render.geomAll(); SD.render.sgAll(); SD.render.geomAll();
    },

    /* ---------- 画面 → 近くの地面 ---------- */
    ground: function (sx, sy, out) {
      var R = SD.render, V = SD.view, ix = sx / V.sx, iy = sy / V.sx;
      var c = U.clamp(ix | 0, 0, R.Wi - 1);
      var z;
      var p = R.pick(ix, iy);
      if (p && p.z < 26) z = p.z;
      else {
        /* 空や遠くをなぞったとき：足もとの高さの平らな地面に写す */
        var dyp = iy - R.hy;
        z = dyp > 1 ? R.camH * R.F / dyp : 26;
        z = U.clamp(z, 2.5, 26);
      }
      out.x = R.cx + R.cDx[c] * z; out.y = R.cy + R.cDy[c] * z; out.z = z;
      return out;
    },

    down: function (x, y) {
      if (this.ended && this.endT > 2 && !this.fadeDir) { this.fadeDir = 1; SD.audio.cue('day'); return; }
    },

    swipe: function (x0, y0, x1, y1, dt) {
      if (this.fadeDir) return;
      var t = this.time;
      if (this.tFirst < 0) this.tFirst = t;
      this.tLastSwipe = t;
      if (this.hint && !this.hint.demo) this.hint = null;
      if (this.hint) { this.hint = null; }
      this.hintT = 6;
      var a = this.ground(x0, y0, {}), b = this.ground(x1, y1, {});
      var dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy);
      var R = SD.render;
      var sdx = x1 - x0, sdy = y1 - y0, sl = Math.sqrt(sdx * sdx + sdy * sdy);
      /* 遠くでは画面の向きをそのまま使う（右→右、上→奥） */
      if (l < 0.05 * sl / 40 || l < 0.02) {
        dx = R.rx * sdx - R.fx * sdy; dy = R.ry * sdx - R.fy * sdy; l = Math.sqrt(dx * dx + dy * dy) || 1;
      }
      dx /= l; dy /= l;
      var speed = sl / dt;                  /* 画面の速さ px/s */
      this.wish.x = U.lerp(this.wish.x, dx, 0.25); this.wish.y = U.lerp(this.wish.y, dy, 0.25);
      this.swipeAcc += sl;
      this.gustT -= dt;
      if (this.swipeAcc > 70 || this.gustT <= 0) {
        this.swipeAcc = 0; this.gustT = 0.14;
        var str = U.clamp(7.5 + speed / 260, 8, 13.5);
        /* 風が止んだ後（余韻）は、なぞってもそよ風くらい（風紋はほとんど変わらない） */
        if (this.turned) str *= 1 - 0.4 * U.sstep(40, 48, this.time - this.tTurn);
        SD.rip.gust(a.x, a.y, dx, dy, str);
        this.kick(a.x, a.y, dx, dy, str, 10);
        SD.audio.whoosh(U.sat(speed / 2500));
      }
      /* 遠くの砂丘の上をなぞったら、そこからも少し砂けむり */
      var p = R.pick(x1 / SD.view.sx, y1 / SD.view.sx);
      if (p && p.z > 40 && p.z < 700 && Math.random() < 0.5) {
        var T = SD.terrain, h = T.height(p.x, p.y, 1);
        SD.particles.addPuff(p.x, p.y, h + 0.3, dx * 5, dy * 5, 0.6, 0.6 + p.z * 0.012, 2.2, 0.35);
      }
    },

    /* なぞった所から砂粒をまきあげる */
    kick: function (x, y, dx, dy, str, n) {
      var T = SD.terrain, P = SD.particles;
      for (var i = 0; i < n; i++) {
        var ox = x + (Math.random() - 0.5) * 1.6, oy = y + (Math.random() - 0.5) * 1.6;
        var gh = T.height(ox, oy, 0);
        var v = str * (0.25 + Math.random() * 0.25);
        P.addGrain(ox, oy, gh, dx * v, dy * v, 0.6 + Math.random() * 1.4);
      }
    },

    tap: function (x, y) {
      if (this.fadeDir) return;
      if (this.ended && this.endT > 2) { this.fadeDir = 1; SD.audio.cue('day'); return; }
      var a = this.ground(x, y, {}), T = SD.terrain, P = SD.particles, Rp = SD.rip;
      var gh = T.height(a.x, a.y, 0);
      var w = Rp.windAt(a.x, a.y, {});
      for (var i = 0; i < 26; i++) {
        var an = Math.random() * U.TAU, sp = 0.6 + Math.random() * 1.6;
        P.addGrain(a.x, a.y, gh, Math.cos(an) * sp + w.x * 0.3, Math.sin(an) * sp + w.y * 0.3, 1.0 + Math.random() * 1.6);
      }
      P.addPuff(a.x, a.y, gh + 0.15, w.x * 0.3, w.y * 0.3, 0.25, 0.25, 1.6, 0.3);
      SD.audio.puff();
      if (this.tFirst < 0) this.hintT = Math.min(this.hintT, 0.5);
    },

    /* 自然の突風（何もしない子のため） */
    naturalGust: function () {
      var R = SD.render, Rp = SD.rip;
      var d = 4 + Math.random() * 10, side = (Math.random() - 0.5) * 0.8;
      var x = R.cx + R.fx * d + R.rx * (side * d - 4), y = R.cy + R.fy * d + R.ry * (side * d - 4);
      var dx = this.prevail.x * 0.8 + R.rx * 0.6, dy = this.prevail.y * 0.8 + R.ry * 0.6, l = Math.sqrt(dx * dx + dy * dy);
      Rp.gust(x, y, dx / l, dy / l, 8.5);
    },

    /* ---------- 合図：光の指が地面をすべる ---------- */
    startHint: function () {
      var V = SD.view;
      var y = V.H * (V.portrait ? 0.80 : 0.78);
      this.hint = { t: 0, x0: V.W * 0.2, x1: V.W * 0.8, y: y, dur: 2.4, gusted: 0, demo: true };
      this.hintT = 7;
    },
    updHint: function (dt) {
      var h = this.hint;
      h.t += dt;
      var k = U.sat((h.t - 0.5) / h.dur);
      /* 実際に風もふかせる（見本） */
      if (k > 0 && k < 1 && h.t - h.gusted > 0.12) {
        h.gusted = h.t;
        var x = U.lerp(h.x0, h.x1, U.smooth(k)), a = this.ground(x, h.y, {}), R = SD.render;
        var dx = R.rx, dy = R.ry;
        if (h.t - (h.g2 || 0) > 0.35) { h.g2 = h.t; SD.rip.gust(a.x, a.y, dx, dy, 7.2); }
        this.kick(a.x, a.y, dx, dy, 9, 6);
      }
      if (h.t > h.dur + 1.2) { this.hint = null; this.demoCount++; }
    },

    drawUI: function (ctx, V) {
      var h = this.hint, t = this.time;
      if (h) {
        var k = U.sat((h.t - 0.5) / h.dur), x = U.lerp(h.x0, h.x1, U.smooth(k)), y = h.y - Math.sin(k * Math.PI) * V.H * 0.03;
        var al = U.sstep(0, 0.4, h.t) * (1 - U.sstep(h.dur + 0.5, h.dur + 1.2, h.t));
        /* 光のすじ */
        var n = 14;
        for (var i = n; i >= 0; i--) {
          var kk = U.sat(k - i * 0.022), xx = U.lerp(h.x0, h.x1, U.smooth(kk)), yy = h.y - Math.sin(kk * Math.PI) * V.H * 0.03;
          ctx.fillStyle = 'rgba(255,248,230,' + (al * 0.16 * (1 - i / n)).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(xx, yy, V.H * 0.018 * (1 - i / n * 0.5), 0, U.TAU); ctx.fill();
        }
        var r = V.H * 0.03;
        var gr = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8);
        gr.addColorStop(0, 'rgba(255,252,240,' + (0.85 * al).toFixed(3) + ')');
        gr.addColorStop(0.5, 'rgba(255,245,225,' + (0.35 * al).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(255,240,220,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, U.TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * al).toFixed(3) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r * (1.1 + 0.15 * Math.sin(t * 6)), 0, U.TAU); ctx.stroke();
      }
      /* 夜：さわると次の日（地平線の東がうっすら） */
      if (this.ended && this.endT > 2 && !this.fadeDir) {
        var a2 = U.sat((this.endT - 2) / 3) * (0.55 + 0.45 * Math.sin(t * 2.2));
        var cx = V.W * 0.5, cy = V.H * 0.62, rr = Math.min(V.W, V.H) * 0.06;
        ctx.strokeStyle = 'rgba(255,240,210,' + (0.5 * a2).toFixed(3) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, rr * (1 + 0.1 * Math.sin(t * 2.2)), 0, U.TAU); ctx.stroke();
        var g3 = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr * 0.8);
        g3.addColorStop(0, 'rgba(255,225,170,' + (0.5 * a2).toFixed(3) + ')'); g3.addColorStop(1, 'rgba(255,200,140,0)');
        ctx.fillStyle = g3; ctx.beginPath(); ctx.arc(cx, cy, rr * 0.8, 0, U.TAU); ctx.fill();
      }
      if (this.fade > 0) { ctx.fillStyle = 'rgba(0,0,0,' + this.fade.toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
    }
  };
})(window);
