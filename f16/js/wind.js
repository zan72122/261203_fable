'use strict';
// 風の場：そよ風（ゆっくり変わる）＋乱流（流れ関数で渦を作る）＋突風＋指の風
(function () {
  var V = TP.view;

  var W = TP.wind = {
    t: 0,
    base: 16,
    gust: null,
    puffs: [],
    gustLevel: 0,      // 0..1 音や草のため
    fingerLevel: 0,

    reset: function () { this.puffs.length = 0; this.gust = null; },

    update: function (dt) {
      this.t += dt;
      var t = this.t;
      // そよ風：左から右へ。ときどき弱まる。
      this.base = 9 + 17 * TP.noise1(t * 0.11 + 3.1) + 6 * TP.noise1(t * 0.41 + 7.7);
      // 突風
      var g = this.gust;
      if (g) {
        g.t += dt;
        g.front += g.speed * dt * g.dir;
        var e;
        if (g.t < 0.5) e = TP.smooth(g.t / 0.5);
        else if (g.t < g.dur) e = 1;
        else e = 1 - TP.smooth((g.t - g.dur) / g.fade);
        g.env = e;
        if (g.t > g.dur + g.fade) this.gust = null;
      }
      this.gustLevel = g ? g.env * g.strength / 200 : 0;
      // 指の風
      var ps = this.puffs, n = 0, fl = 0;
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        p.age += dt;
        if (p.age < p.life) {
          p.x += p.vx * dt * 0.35; p.y += p.vy * dt * 0.35;
          p.r = p.r0 + p.age * p.grow;
          var a = 1 - p.age / p.life; p.w = a * a;
          ps[n++] = p;
          var sp = p.radial ? p.strength : Math.sqrt(p.vx * p.vx + p.vy * p.vy);
          fl = Math.max(fl, sp * p.w);
        }
      }
      ps.length = n;
      this.fingerLevel = fl;
    },

    // 世界座標での風速（Yは上向き正）。out=[wx,wy,wz]
    world: function (X, Y, z, out) {
      var t = this.t;
      var hf = Y < 0 ? 0.25 : (Y > 160 ? 1 : 0.25 + 0.75 * Y / 160);
      var wx = this.base * hf, wy = 0;
      // 乱流（流れ関数 ψ = Σ A sin(kx X + ky Y + ωt)）→ 発散のない渦
      var a1 = 0.0109 * X + 0.0071 * Y + 0.43 * t;
      var a2 = -0.0061 * X + 0.0127 * Y - 0.37 * t + 1.7;
      var a3 = 0.0187 * X - 0.0151 * Y + 0.61 * t + 4.2;
      var c1 = Math.cos(a1), c2 = Math.cos(a2), c3 = Math.cos(a3);
      // A1=1500, A2=1100, A3=600
      wx += 1500 * 0.0071 * c1 + 1100 * 0.0127 * c2 - 600 * 0.0151 * c3;
      wy += -(1500 * 0.0109 * c1 - 1100 * 0.0061 * c2 + 600 * 0.0187 * c3) * 0.75;
      // ゆるい上昇気流のまだら
      wy += 10 * Math.sin(X * 0.0023 - t * 0.17 + 0.6) + 7;
      var wz = 0.07 + 0.06 * Math.sin(X * 0.004 + t * 0.23);
      var g = this.gust;
      if (g) {
        var sx = V.sx(X, z);
        var d = (g.front - sx) * g.dir;
        var gw = d <= 0 ? 0 : (d > 320 ? 1 : TP.smooth(d / 320));
        gw *= g.env;
        if (gw > 0) {
          wx += g.dir * g.strength * gw * (0.6 + 0.4 * hf);
          var lift = Y < 900 ? 1 - Y / 900 : 0;
          wy += g.strength * gw * (0.22 + 0.45 * lift) * (0.75 + 0.25 * Math.sin(X * 0.01 + t * 2.3));
          wz += 0.25 * gw;
        }
      }
      out[0] = wx; out[1] = wy; out[2] = wz;
      return out;
    },

    // 画面上の点での指の風（画面px/s）
    puff: function (x, y, out) {
      var ps = this.puffs, vx = 0, vy = 0;
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        var dx = x - p.x, dy = y - p.y;
        var r2 = p.r * p.r;
        var d2 = dx * dx + dy * dy;
        if (d2 > r2 * 6) continue;
        var w = Math.exp(-d2 / r2) * p.w;
        if (p.radial) {
          var d = Math.sqrt(d2) + 8;
          vx += dx / d * p.strength * w;
          vy += (dy / d * p.strength - p.strength * 0.35) * w;
        } else {
          vx += p.vx * w; vy += p.vy * w;
        }
      }
      out[0] = vx; out[1] = vy;
      return out;
    },

    addStroke: function (x, y, vx, vy) {
      var sp = Math.sqrt(vx * vx + vy * vy);
      if (sp > 2600) { vx *= 2600 / sp; vy *= 2600 / sp; }
      if (this.puffs.length > 60) this.puffs.shift();
      this.puffs.push({ x: x, y: y, vx: vx * 0.9, vy: vy * 0.9, r0: 70 * V.k, r: 70 * V.k, grow: 120 * V.k, age: 0, life: 0.75, w: 1 });
    },

    addTap: function (x, y, strength) {
      if (this.puffs.length > 60) this.puffs.shift();
      this.puffs.push({ x: x, y: y, radial: true, strength: strength || 260, vx: 0, vy: 0, r0: 60 * V.k, r: 60 * V.k, grow: 260 * V.k, age: 0, life: 0.6, w: 1 });
    },

    startGust: function (dir, strength, dur) {
      this.gust = {
        t: 0, dir: dir, strength: strength || 190, dur: dur || 3.2, fade: 3.0, env: 0,
        front: dir > 0 ? -0.15 * V.W : 1.15 * V.W, speed: V.W * 0.9
      };
    }
  };
})();
