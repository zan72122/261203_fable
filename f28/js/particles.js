/* 砂丘 — 飛ぶ砂
   grains : 地面すれすれをはねて飛ぶ砂粒（細いすじで描く）
   puffs  : 稜線から煙のように流れる砂・さわった所の砂けむり（やわらかい点の絵） */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;
  var MAXG = 700, MAXP = 520, PUFF_RATE = 260;

  var P = SD.particles = {
    grains: [], puffs: [], crest: [], crestT: 0, spr: null, sprT: 0, sprCol: '',
    wind: { x: 0, y: 0 },
    init: function () {
      this.grains = []; this.puffs = []; this.crest = []; this.crestT = 0;
      /* やわらかい砂けむりの絵（ふちが少しもやもや） */
      this.sprs = [];
      var r = U.rng(99);
      for (var v = 0; v < 3; v++) {
        var c = U.makeCanvas(64, 64), x = c.getContext('2d');
        var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
        x.globalCompositeOperation = 'destination-out';
        for (var i = 0; i < 26; i++) {
          var a = r() * U.TAU, d = 8 + r() * 20, rr = 3 + r() * 7;
          var g2 = x.createRadialGradient(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 0, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d, rr);
          g2.addColorStop(0, 'rgba(0,0,0,0.35)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
          x.fillStyle = g2; x.fillRect(0, 0, 64, 64);
        }
        this.sprs.push({ mask: c, tint: U.makeCanvas(64, 64) });
      }
    },

    /* 砂けむりの色を今の光で作りなおす */
    tint: function () {
      var R = SD.render, S = SD.sky, ex = S.expo;
      /* 太陽の方を向くと、舞う砂は光をすかして明るく見える */
      var k = [R.alb[0], R.alb[1], R.alb[2]];
      var col = [0, 0, 0];
      /* 舞う砂は細かく薄いので、地面より明るく白っぽい（空の光も散らす） */
      var hc = R.Wi >> 1, hz = [R.hzR[hc], R.hzG[hc], R.hzB[hc]];
      for (var i = 0; i < 3; i++) col[i] = (k[i] * (S.sun[i] * 1.0 + S.amb[i] * 1.4) * 0.72 + hz[i] * 0.45) * ex;
      var lut = SD.tone.lut, N = SD.tone.N - 1;
      var cs = 'rgb(' + lut[Math.min(N, (col[0] * 1024) | 0)] + ',' + lut[Math.min(N, (col[1] * 1024) | 0)] + ',' + lut[Math.min(N, (col[2] * 1024) | 0)] + ')';
      /* 砂粒は日なたの砂の色 */
      var gc = [0, 0, 0];
      for (var i2 = 0; i2 < 3; i2++) gc[i2] = k[i2] * (S.sun[i2] * 1.05 + S.amb[i2] * 1.2) * ex;
      this.grainCol = 'rgb(' + lut[Math.min(N, (gc[0] * 1024) | 0)] + ',' + lut[Math.min(N, (gc[1] * 1024) | 0)] + ',' + lut[Math.min(N, (gc[2] * 1024) | 0)] + ')';
      if (cs === this.sprCol) return;
      this.sprCol = cs;
      for (var v = 0; v < this.sprs.length; v++) {
        var s = this.sprs[v], x = s.tint.getContext('2d');
        x.globalCompositeOperation = 'copy'; x.drawImage(s.mask, 0, 0);
        x.globalCompositeOperation = 'source-in'; x.fillStyle = cs; x.fillRect(0, 0, 64, 64);
      }
    },

    /* 砂粒を1つ */
    addGrain: function (x, y, gh, vx, vy, up) {
      if (this.grains.length >= MAXG) return;
      this.grains.push({ x: x, y: y, h: gh + 0.01, gh: gh, vx: vx, vy: vy, vh: up, px: 0, py: 0, ok: false, life: 0, br: 0.7 + Math.random() * 0.5 });
    },
    addPuff: function (x, y, h, vx, vy, vh, size, life, a, str) {
      if (this.puffs.length >= MAXP) this.puffs.shift();
      this.puffs.push({ x: x, y: y, h: h, vx: vx, vy: vy, vh: vh, s: size, s0: size, age: 0, life: life, a: a, v: (Math.random() * 3) | 0, str: str || 0 });
    },

    /* 見えている稜線の点を集める（ときどき） */
    findCrest: function () {
      var T = SD.terrain, R = SD.render, out = [], cam = { x: R.cx, y: R.cy };
      var pr = {}, wsum = 0;
      for (var k = -3; k <= 3; k++) {
        var v = -60;
        while (v < 1400) {
          var u = T.crestAt(k, v), H = T.crestH;
          var x = u * T.wx - v * T.wy, y = u * T.wy + v * T.wx;
          var d = Math.sqrt((x - cam.x) * (x - cam.x) + (y - cam.y) * (y - cam.y));
          var step = 2.5 + d * 0.025;
          if (H > 3) {
            var h = T.height(x, y, 1);
            if (R.proj(x, y, h, pr) && pr.x >= -4 && pr.x < R.Wi + 4 && pr.y > 0 && pr.y < R.Hi) {
              var ix = U.clamp(pr.x | 0, 0, R.Wi - 1), iy = U.clamp((pr.y - 0.6) | 0, 0, R.Hi - 1);
              var zt = R.pZ[ix * R.Hi + iy];
              if (zt > pr.z * 0.97 - 1) {
                /* 出す割合：近い稜線ほど多く（遠くは大きな煙を少し） */
                var wgt = U.sat(H / 10) * step / Math.pow(d + 15, 1.25);
                wsum += wgt;
                out.push({ x: x, y: y, h: h, d: d, H: H, k: k, v: v, step: step, cw: wsum });
              }
            }
          }
          v += step;
        }
      }
      this.crest = out; this.crestW = wsum;
    },
    /* 重みにしたがって稜線の点を1つ選ぶ */
    pickCrest: function () {
      var cr = this.crest, r = Math.random() * this.crestW, lo = 0, hi = cr.length - 1;
      while (lo < hi) { var m = (lo + hi) >> 1; if (cr[m].cw < r) lo = m + 1; else hi = m; }
      return cr[lo];
    },

    update: function (dt) {
      var T = SD.terrain, Rp = SD.rip, R = SD.render, G = SD.game;
      var w = this.wind;
      /* 稜線の砂けむり */
      this.crestT -= dt;
      if (this.crestT <= 0) { this.crestT = 0.5; if (R.pZ) this.findCrest(); }
      var bS = Rp.baseS, bx = Rp.baseX, by = Rp.baseY;
      var plume = U.sat((bS - 7) / 4.5) * (G.plumeOn || 0);
      if (plume > 0 && this.crest.length && this.crestW > 0) {
        /* 1秒に出す数は決めておく（多すぎると古い煙がすぐ消えてしまう） */
        var perp = U.sat((bx * T.wx + by * T.wy) * 1.4);
        var nn = plume * perp * PUFF_RATE * dt;
        while (nn > 0) {
          if (nn < 1 && Math.random() > nn) break;
          nn -= 1;
          var c = this.pickCrest();
          var sz = 0.22 + c.d * 0.011;
          var sp = bS * (0.6 + Math.random() * 0.4), j1 = (Math.random() - 0.5) * c.step;
          this.addPuff(c.x - T.wy * j1, c.y + T.wx * j1, c.h + 0.05 + Math.random() * 0.3, bx * sp, by * sp, 0.4 + Math.random() * 1.3, sz, 1.1 + Math.random() * 1.3, 0.15 + 0.22 * plume, 1);
        }
      }
      /* 砂粒：近くの地面で、砂が動いている所から */
      var spawnN = (Rp.baseS > Rp.WT * 0.7 || Rp.gusts.length) ? 70 : 0;
      for (var s = 0; s < spawnN; s++) {
        if (this.grains.length >= MAXG) break;
        var dist = 1.2 + Math.pow(Math.random(), 1.6) * 22;
        var ang = R.yaw + (Math.random() - 0.5) * 1.25;
        var x = R.cx + Math.sin(ang) * dist, y = R.cy + Math.cos(ang) * dist;
        var sal = Rp.saltAt(x, y);
        if (sal <= 0.02 || Math.random() > sal * dt * 18) continue;
        Rp.windAt(x, y, w);
        var gh = T.height(x, y, 0);
        if (T.slip > 0.5) continue;
        this.addGrain(x, y, gh, w.x * 0.25, w.y * 0.25, 0.5 + Math.random() * 1.3 * (0.5 + sal));
      }
      var gs = this.grains;
      for (var j = gs.length - 1; j >= 0; j--) {
        var q = gs[j];
        q.life += dt;
        Rp.windAt(q.x, q.y, w);
        var hk = U.sat((q.h - q.gh) / 0.25) * 0.6 + 0.4;   /* 上ほど風が強い */
        q.vx += (w.x * hk - q.vx) * 2.2 * dt; q.vy += (w.y * hk - q.vy) * 2.2 * dt;
        q.vh -= 9.8 * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.h += q.vh * dt;
        if (q.h <= q.gh) {
          var sal2 = Rp.saltAt(q.x, q.y);
          if (q.life < 3.5 && Math.random() < 0.55 + sal2 * 0.4 && q.vx * q.vx + q.vy * q.vy > 2) {
            q.h = q.gh; q.vh = (0.35 + Math.random() * 0.9) * Math.min(1.4, Math.sqrt(q.vx * q.vx + q.vy * q.vy) / 5);
            q.vx *= 0.55; q.vy *= 0.55;
            q.gh = T.heightOnly(q.x, q.y) + (q.gh - T.heightOnly(q.x - q.vx * 0.01, q.y - q.vy * 0.01)) * 0;
          } else { gs.splice(j, 1); continue; }
        }
      }
      /* 砂けむり */
      var ps = this.puffs;
      for (var k2 = ps.length - 1; k2 >= 0; k2--) {
        var p = ps[k2];
        p.age += dt;
        if (p.age >= p.life) { ps.splice(k2, 1); continue; }
        Rp.windAt(p.x, p.y, w);
        var wl = Math.sqrt(w.x * w.x + w.y * w.y);
        /* 稜線をこえた砂は、風下側のよどみで少しおそくなる */
        var wk = p.str ? 0.5 : 0.8;
        if (wl > 0.1) { p.vx += (w.x * wk - p.vx) * 0.9 * dt; p.vy += (w.y * wk - p.vy) * 0.9 * dt; }
        else { p.vx *= 1 - dt; p.vy *= 1 - dt; }
        if (p.str) p.vh -= 0.9 * dt; else p.vh += (-0.35 - p.vh) * 0.9 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt;
        p.s += dt * (0.6 + p.s0 * 0.9);
      }
    },

    draw: function (ctx, V) {
      var R = SD.render, k = V.sx, pr = {}, pr2 = {}, dpr = V.dpr;
      this.sprT -= 1;
      if (this.sprT <= 0) { this.tint(); this.sprT = 10; }
      /* 砂けむり（奥から） */
      var ps = this.puffs;
      if (ps.length) {
        ps.sort(function (a, b) { return (b.x - R.cx) * R.fx + (b.y - R.cy) * R.fy - ((a.x - R.cx) * R.fx + (a.y - R.cy) * R.fy); });
        for (var i = 0; i < ps.length; i++) {
          var p = ps[i];
          if (!R.proj(p.x, p.y, p.h, pr)) continue;
          var sz = p.s * R.F / pr.z * k;
          if (sz < 0.6) continue;
          var ix = pr.x | 0, iy = U.clamp((pr.y + sz / k * 0.3) | 0, 0, R.Hi - 1);
          if (ix < 0 || ix >= R.Wi || pr.y < -sz / k) continue;
          /* 手前の砂丘にかくれる */
          var zt = R.pZ[ix * R.Hi + iy];
          if (zt < pr.z * 0.9 - 2) continue;
          var t = p.age / p.life, al = p.a * U.sstep(0, 0.07, p.age) * (1 - U.sstep(0.45, 1, t));
          if (al < 0.01) continue;
          ctx.globalAlpha = al;
          var sx = pr.x * k, sy = pr.y * k;
          if (p.str && R.proj(p.x + p.vx * 0.22, p.y + p.vy * 0.22, p.h + p.vh * 0.22, pr2)) {
            /* 風の向きに細長くのばす（すじ） */
            var ddx = (pr2.x - pr.x) * k, ddy = (pr2.y - pr.y) * k, ln = Math.sqrt(ddx * ddx + ddy * ddy) + 1e-3;
            var ca = ddx / ln, sa = ddy / ln, ww = sz * 1.3 + ln * 1.3, hh = sz * 0.75;
            ctx.setTransform(dpr * ca, dpr * sa, -dpr * sa, dpr * ca, dpr * (sx + ddx * 0.4), dpr * (sy + ddy * 0.4));
            ctx.drawImage(this.sprs[p.v].tint, -ww * 0.5, -hh * 0.5, ww, hh);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          } else ctx.drawImage(this.sprs[p.v].tint, sx - sz, sy - sz * 0.75, sz * 2, sz * 1.5);
        }
        ctx.globalAlpha = 1;
      }
      /* 砂粒（細いすじ） */
      var gs = this.grains;
      if (gs.length) {
        ctx.strokeStyle = this.grainCol || '#d9a46a';
        ctx.lineCap = 'round';
        for (var band = 0; band < 3; band++) {
          ctx.beginPath();
          var any = false;
          for (var j = 0; j < gs.length; j++) {
            var q = gs[j];
            if (!R.proj(q.x, q.y, q.h, pr)) { q.ok = false; continue; }
            var b = pr.z < 3 ? 0 : pr.z < 8 ? 1 : 2;
            if (b !== band) continue;
            var x1 = pr.x * k, y1 = pr.y * k;
            if (!R.proj(q.x - q.vx * 0.022, q.y - q.vy * 0.022, q.h - q.vh * 0.022, pr2)) continue;
            ctx.moveTo(pr2.x * k, pr2.y * k); ctx.lineTo(x1, y1); any = true;
          }
          if (any) {
            ctx.lineWidth = band === 0 ? 1.6 : band === 1 ? 1.1 : 0.8;
            ctx.globalAlpha = band === 0 ? 0.7 : band === 1 ? 0.5 : 0.36;
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
    }
  };
})(window);
