/* 湖の結氷 — 小さな効果（風に舞う雪けむり・けずりくず・きらめき・ダイヤモンドダスト・朝日の照り返し・合図） */
(function (g) {
  'use strict';
  var KO = g.KO, U = KO.U, V = KO.view, W = KO.world;

  var FX = KO.fx = {
    dust: [], shav: [], spark: [], dd: [], waves: [], mists: [], spr: null, glow: null, glare: null,
    init: function () {
      /* きらめき（4本の光の筋） */
      var c = this.spr = U.makeCanvas(64, 64), x = c.getContext('2d');
      var gr = x.createRadialGradient(32, 32, 0, 32, 32, 14);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,250,235,0.55)'); gr.addColorStop(1, 'rgba(255,245,225,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      x.globalCompositeOperation = 'lighter';
      for (var r = 0; r < 2; r++) {
        x.save(); x.translate(32, 32); x.rotate(r * Math.PI / 2);
        var lg = x.createLinearGradient(-32, 0, 32, 0);
        lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.95)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = lg; x.fillRect(-32, -1.2, 64, 2.4); x.restore();
      }
      c = this.glow = U.makeCanvas(64, 64); x = c.getContext('2d');
      gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      /* 照り返しの帯（縦長） */
      c = this.glare = U.makeCanvas(32, 128); x = c.getContext('2d');
      var lg2 = x.createLinearGradient(0, 0, 32, 0);
      lg2.addColorStop(0, 'rgba(255,240,215,0)'); lg2.addColorStop(0.5, 'rgba(255,240,215,1)'); lg2.addColorStop(1, 'rgba(255,240,215,0)');
      x.fillStyle = lg2; x.fillRect(0, 0, 32, 128);
      x.globalCompositeOperation = 'destination-in';
      var vg = x.createLinearGradient(0, 0, 0, 128);
      vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.25, 'rgba(0,0,0,0.6)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = vg; x.fillRect(0, 0, 32, 128);
      for (var i = 0; i < 70; i++) this.dd.push({ x: Math.random(), y: Math.random(), ph: Math.random() * 6, sp: 0.2 + Math.random() * 0.6, z: 0.3 + Math.random() * 0.7 });
    },
    /* 風：雪けむり（水面の少し上を、風の向きに流れる細かい雪） */
    snowDust: function (X, Z, dX, dZ, str) {
      var n = Math.round(30 * str);
      for (var i = 0; i < n && this.dust.length < 320; i++) {
        var sp = (2.5 + Math.random() * 4) * (0.6 + 0.5 * str) * (0.4 + Z * 0.06);
        var a = (Math.random() - 0.5) * 0.6, c = Math.cos(a), s = Math.sin(a);
        var r = (0.3 + Z * 0.08);
        this.dust.push({ X: X + (Math.random() - 0.5) * r * 2, Z: Z + (Math.random() - 0.5) * r, h: Math.random() * 0.25 * (0.5 + Z * 0.05),
          vx: (dX * c - dZ * s) * sp, vz: (dX * s + dZ * c) * sp, vh: Math.random() * 0.15, age: 0, life: 0.8 + Math.random() * 1.2, r: 0.5 + Math.random() * 1.3 });
      }
    },
    /* さわった所から白い冷気がふわっと流れる */
    mist: function (x, y, dx, dy) {
      var l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
      for (var i = 0; i < 4 && this.mists.length < 40; i++) {
        var sp = 60 + Math.random() * 90;
        this.mists.push({ x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 14, vx: dx * sp + (Math.random() - 0.5) * 30, vy: dy * sp * 0.6 - 8, age: 0, life: 0.9 + Math.random() * 0.7, r: 26 + Math.random() * 30 });
      }
    },
    shavings: function (x, y, tx, tz, k) {
      var n = 2 + (k * 5) | 0;
      for (var i = 0; i < n && this.shav.length < 200; i++) {
        var a = Math.random() * U.TAU, sp = 40 + Math.random() * 140 * k;
        this.shav.push({ x: x, y: y, vx: Math.cos(a) * sp - tx * 60, vy: -Math.abs(Math.sin(a)) * sp * 0.8, age: 0, life: 0.4 + Math.random() * 0.5, r: 0.6 + Math.random() * 1.2 });
      }
    },
    sparkle: function (x, y, size, life, a) {
      if (this.spark.length > 260) return;
      this.spark.push({ x: x, y: y, s: size, age: 0, life: life || 0.4 + Math.random() * 0.4, a: a || 1, rot: Math.random() * 0.6 });
    },
    burst: function (x, y) {
      for (var i = 0; i < 12; i++) { var a = Math.random() * U.TAU, r = Math.random() * 60; this.sparkle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, 8 + Math.random() * 14, 0.4 + Math.random() * 0.6); }
    },
    /* 湖一面が凍った瞬間：光の帯が手前から奥へ走る */
    shimmer: function () { this.waves.push({ age: 0, life: 1.8 }); },
    update: function (dt, T, wind, sunUp, ice, skate, sun) {
      var i, a;
      for (i = this.dust.length - 1; i >= 0; i--) {
        a = this.dust[i]; a.age += dt; a.px = a.X; a.pz = a.Z; a.ph = a.h;
        a.X += a.vx * dt; a.Z += a.vz * dt; a.h += a.vh * dt; a.vx *= Math.exp(-0.6 * dt); a.vz *= Math.exp(-0.6 * dt);
        if (a.age > a.life || a.Z < 3.2) this.dust.splice(i, 1);
      }
      for (i = this.mists.length - 1; i >= 0; i--) {
        a = this.mists[i]; a.age += dt; a.x += a.vx * dt; a.y += a.vy * dt; a.vx *= Math.exp(-1.2 * dt); a.vy *= Math.exp(-1.2 * dt); a.r += 40 * dt;
        if (a.age > a.life) this.mists.splice(i, 1);
      }
      for (i = this.shav.length - 1; i >= 0; i--) {
        a = this.shav[i]; a.age += dt; a.x += a.vx * dt; a.y += a.vy * dt; a.vy += 260 * dt;
        if (a.age > a.life) this.shav.splice(i, 1);
      }
      for (i = this.spark.length - 1; i >= 0; i--) { a = this.spark[i]; a.age += dt; if (a.age > a.life) this.spark.splice(i, 1); }
      for (i = this.waves.length - 1; i >= 0; i--) { a = this.waves[i]; a.age += dt; if (a.age > a.life) this.waves.splice(i, 1); }
      for (i = 0; i < this.dd.length; i++) {
        a = this.dd[i]; a.x += (0.004 + wind.x * 0.02) * a.z * dt; a.y += 0.006 * a.sp * dt;
        a.x -= Math.floor(a.x); a.y -= Math.floor(a.y);
      }
      /* 朝日のきらめき */
      if (sunUp > 0.05) {
        var rate = sunUp * 26 * dt, p;
        /* 太陽の下の照り返しの道 */
        var n = Math.floor(rate + Math.random());
        for (i = 0; i < n; i++) {
          var u = Math.pow(Math.random(), 1.7), y = KO.sky.yw(sun.x) + 3 + u * (V.H - V.hY) * 0.8;
          var spread = 6 + (y - V.hY) * 0.32, x = sun.x + (Math.random() + Math.random() - 1) * spread;
          if (ice.atScreen(x, y) < 1) continue;
          this.sparkle(x, y, 3 + u * 11, 0.15 + Math.random() * 0.35, 0.8);
        }
        /* 霜の花・結晶の先・ひび */
        var an = ice.anchors;
        n = Math.floor(rate * 0.8 + Math.random());
        for (i = 0; i < n && an.length; i++) {
          var q = an[(Math.random() * an.length) | 0];
          if (q.Z > 60 || ice.at(q.X, q.Z) < 1) continue;
          this.sparkle(V.sx(q.X, q.Z), V.sy(q.Z), 4 + 26 / Math.sqrt(q.Z), 0.25 + Math.random() * 0.4, 0.75);
        }
        /* スケートの跡 */
        var sg = skate.segs;
        n = Math.floor(rate * 0.6 + Math.random());
        for (i = 0; i < n && sg.length; i++) {
          var r = Math.random(), k = sg.length - 1 - Math.floor(r * r * Math.min(sg.length, 3000));
          var s = sg[k]; if (!s) continue;
          this.sparkle(V.sx(s.x1, s.z1), V.sy(s.z1), 3 + 20 / Math.sqrt(s.z1), 0.2 + Math.random() * 0.3, 0.7);
        }
        /* 手前の雪 */
        if (Math.random() < rate * 0.5) {
          var bb = KO.shore.bbox;
          this.sparkle(Math.random() * V.W, bb.y + bb.h * (0.35 + Math.random() * 0.65), 4 + Math.random() * 7, 0.2 + Math.random() * 0.3, 0.6);
        }
      }
    },
    /* 朝日の照り返し（氷の上） */
    drawGlare: function (ctx, sun, sunUp, iceF) {
      if (sunUp <= 0.01) return;
      var yw = KO.sky.yw(sun.x);
      ctx.globalCompositeOperation = 'lighter';
      /* 太陽の鏡像（氷はつやがある） */
      var my = 2 * yw - sun.y, r = sun.r * 1.3;
      if (my > yw + 1) {
        ctx.globalAlpha = 0.55 * sunUp * iceF;
        ctx.drawImage(this.glow, sun.x - r * 2.2, my - r * 1.2, r * 4.4, r * 2.4);
      }
      ctx.globalAlpha = 0.26 * sunUp;
      var gw = V.W * 0.16, gh = (V.H - yw) * 0.95;
      ctx.drawImage(this.glare, sun.x - gw * 0.5, yw, gw, gh);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
    drawShimmer: function (ctx, ice) {
      for (var i = 0; i < this.waves.length; i++) {
        var w = this.waves[i], u = w.age / w.life;
        /* 手前（下）から奥（地平線）へ */
        var y = V.H - (V.H - V.hY) * U.easeOut(u), h = 30 + (y - V.hY) * 0.5;
        var a = Math.sin(Math.PI * u) * 0.35;
        var gr = ctx.createLinearGradient(0, y - h, 0, y + h * 0.3);
        gr.addColorStop(0, 'rgba(235,245,255,0)'); gr.addColorStop(0.75, 'rgba(235,245,255,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(235,245,255,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = gr; ctx.fillRect(0, y - h, V.W, h * 1.3);
        ctx.globalCompositeOperation = 'source-over';
      }
    },
    drawAir: function (ctx, sunUp, T) {
      var i, a;
      /* 冷気 */
      for (i = 0; i < this.mists.length; i++) {
        a = this.mists[i]; var u = a.age / a.life;
        ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u) * 0.35;
        ctx.drawImage(this.glow, a.x - a.r, a.y - a.r * 0.6, a.r * 2, a.r * 1.2);
      }
      ctx.globalAlpha = 1;
      /* 雪けむり（濃さ5段・太さ2段にまとめて描く） */
      if (this.dust.length) {
        var bk = this._db || (this._db = []), k;
        for (k = 0; k < 10; k++) { bk[k] = bk[k] || []; bk[k].length = 0; }
        for (i = 0; i < this.dust.length; i++) {
          a = this.dust[i]; var e = Math.sin(Math.PI * a.age / a.life);
          var x1 = V.sx(a.X, a.Z), y1 = V.syh(a.Z, a.h), x0 = V.sx(a.X - a.vx * 0.06, a.Z - a.vz * 0.06), y0 = V.syh(a.Z - a.vz * 0.06, a.h - a.vh * 0.06);
          var lw = a.r * Math.min(1.5, 6 / Math.sqrt(a.Z));
          bk[Math.min(4, (e * 5) | 0) + (lw > 1.2 ? 5 : 0)].push(x0, y0, x1, y1);
        }
        ctx.strokeStyle = 'rgb(240,246,255)'; ctx.lineCap = 'round';
        for (k = 0; k < 10; k++) {
          var q = bk[k]; if (!q.length) continue;
          ctx.globalAlpha = ((k % 5) + 0.5) / 5 * 0.6; ctx.lineWidth = k >= 5 ? 1.8 : 0.9;
          ctx.beginPath();
          for (var j = 0; j < q.length; j += 4) { ctx.moveTo(q[j], q[j + 1]); ctx.lineTo(q[j + 2], q[j + 3]); }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (this.shav.length) {
        ctx.fillStyle = 'rgba(248,252,255,0.9)';
        for (i = 0; i < this.shav.length; i++) { a = this.shav[i]; ctx.globalAlpha = 1 - a.age / a.life; ctx.fillRect(a.x - a.r * 0.5, a.y - a.r * 0.5, a.r, a.r); }
        ctx.globalAlpha = 1;
      }
      /* ダイヤモンドダスト（朝日の中で光る氷のつぶ） */
      if (sunUp > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < this.dd.length; i++) {
          a = this.dd[i];
          var x = a.x * V.W, y = a.y * V.H * 0.9;
          var tw = Math.pow(Math.max(0, Math.sin(T * (1.3 + a.sp) + a.ph * 7)), 12);
          ctx.globalAlpha = sunUp * (0.25 + tw * 0.75) * a.z;
          var sz = 1 + a.z * 1.5;
          ctx.fillStyle = '#fffaf0'; ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
          if (tw > 0.3) { var ss = (6 + 10 * a.z) * tw; ctx.drawImage(this.spr, x - ss, y - ss, ss * 2, ss * 2); }
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      this.drawSparks(ctx);
    },
    drawSparks: function (ctx) {
      if (!this.spark.length) return;
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < this.spark.length; i++) {
        var s = this.spark[i], u = s.age / s.life, e = u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7;
        var sz = s.s * (0.6 + 0.6 * e);
        ctx.globalAlpha = e * s.a;
        ctx.drawImage(this.spr, s.x - sz, s.y - sz, sz * 2, sz * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    },
    /* 合図：光る指先が動いてみせる */
    drawHint: function (ctx, hint, T) {
      if (!hint || hint.a <= 0.01) return;
      var pts = hint.trail, i;
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < pts.length; i++) {
        var p = pts[i], k = i / pts.length;
        ctx.globalAlpha = hint.a * k * 0.35;
        var r = 6 + 14 * k;
        ctx.drawImage(this.glow, p.x - r, p.y - r, r * 2, r * 2);
      }
      if (pts.length) {
        var q = pts[pts.length - 1], R = 26 + 4 * Math.sin(T * 6);
        ctx.globalAlpha = hint.a * 0.9;
        ctx.drawImage(this.glow, q.x - R, q.y - R, R * 2, R * 2);
        ctx.globalAlpha = hint.a * 0.7; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(q.x, q.y, R * 0.85, 0, U.TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };
})(window);
