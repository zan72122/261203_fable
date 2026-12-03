/* オーロラ — いちばん上の層：星のまたたき・流れ星・指の光・湖の波紋・なぞり方の合図 */
(function (g) {
  'use strict';
  var AR = g.AR, U = AR.U, V = AR.view;

  var FX = AR.fx = {
    cv: null, x: null, dpr: 1,
    meteors: [], motes: [], ripples: [], hint: null, lakePath: null,
    sprW: null, sprG: null,

    init: function (cv) {
      this.cv = cv; this.x = cv.getContext('2d');
      this.sprW = U.glowSprite(32, '255,255,255', 0.12);
      this.sprG = U.glowSprite(48, '150,255,190', 0.1);
      this.sprP = U.glowSprite(48, '255,150,215', 0.1);
    },
    resize: function (dpr) {
      this.dpr = dpr;
      this.cv.width = Math.round(V.W * dpr); this.cv.height = Math.round(V.H * dpr);
      /* 湖の形 */
      var L = AR.land, p = new Path2D(), n = L.nearY.length - 1;
      p.moveTo(0, L.ys);
      p.lineTo(V.W + 1, L.ys);
      for (var i = n; i >= 0; i -= 2) p.lineTo(i, L.nearY[i] - 1);
      p.closePath();
      this.lakePath = p;
    },

    /* 流れ星 */
    spawnMeteor: function (big) {
      var W = V.W, H = V.H, L = AR.land;
      for (var tries = 0; tries < 8; tries++) {
        var sx = U.rand(0.08, 0.92) * W, sy = U.rand(0.03, 0.3) * H;
        /* 斜め下へ（左右どちらにも） */
        var ang = U.rand(18, 62) * U.D2R, dir = Math.random() < 0.5 ? 1 : -1;
        var dx = Math.cos(ang) * dir, dy = Math.sin(ang);
        var len = U.rand(0.12, 0.26) * Math.max(W, H) * (big ? 1.3 : 1);
        var ex = sx + dx * len, ey = sy + dy * len;
        if (ex < 0 || ex > W || ey > L.ridgeAt(ex) - 0.06 * H) continue;
        this.meteors.push({ x: sx, y: sy, dx: dx, dy: dy, len: len, dur: U.rand(0.45, 0.95) * (big ? 1.4 : 1), age: 0,
          b: big ? 1 : U.rand(0.55, 0.9), w: big ? 2.2 : U.rand(1.1, 1.7), tint: Math.random() });
        return true;
      }
      return false;
    },
    /* 指のまわりの光の粒 */
    addMotes: function (x, y, n, pink) {
      for (var i = 0; i < n; i++) {
        if (this.motes.length > 90) this.motes.shift();
        this.motes.push({ x: x + U.rand(-8, 8), y: y + U.rand(-8, 8), vx: U.rand(-14, 14), vy: U.rand(-36, -8),
          age: 0, life: U.rand(0.8, 1.6), r: U.rand(5, 12), p: pink && Math.random() < 0.6 });
      }
    },
    addRipple: function (x, y) {
      if (this.ripples.length > 10) this.ripples.shift();
      this.ripples.push({ x: x, y: y, age: 0, life: 3.2 });
    },
    showHint: function (pts, dur) { this.hint = { pts: pts, dur: dur, age: 0, trail: [] }; },
    hintPos: function () {
      var h = this.hint;
      if (!h || h.age > h.dur) return null;
      var u = U.clamp(h.age / h.dur, 0, 1), n = h.pts.length - 1, f = u * n, i = Math.min(n - 1, Math.floor(f)), r = f - i;
      var a = h.pts[i], b = h.pts[i + 1];
      return { x: U.lerp(a[0], b[0], r), y: U.lerp(a[1], b[1], r), u: u };
    },

    update: function (dt) {
      var i;
      for (i = this.meteors.length - 1; i >= 0; i--) { this.meteors[i].age += dt; if (this.meteors[i].age > this.meteors[i].dur + 0.4) this.meteors.splice(i, 1); }
      for (i = this.motes.length - 1; i >= 0; i--) {
        var m = this.motes[i]; m.age += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.vy *= Math.exp(-dt * 0.8);
        if (m.age > m.life) this.motes.splice(i, 1);
      }
      var rip = 0;
      for (i = this.ripples.length - 1; i >= 0; i--) {
        var r = this.ripples[i]; r.age += dt;
        if (r.age > r.life) this.ripples.splice(i, 1); else rip += 1 - r.age / r.life;
      }
      AR.aurora.ripple = U.approach(AR.aurora.ripple, Math.min(1.5, rip * 0.6), 3, dt);
      if (this.hint) {
        var h = this.hint; h.age += dt;
        var p = this.hintPos();
        if (p) {
          /* フレームの間があいても点線にならないよう、間を埋める */
          var lq = h.trail[h.trail.length - 1];
          if (lq) {
            var gx = p.x - lq.x, gy = p.y - lq.y, ns = Math.min(8, Math.floor(Math.sqrt(gx * gx + gy * gy) / 7));
            for (var s = 1; s <= ns; s++) { var f = s / (ns + 1); h.trail.push({ x: lq.x + gx * f, y: lq.y + gy * f, t: U.lerp(lq.t, h.age, f) }); }
          }
          h.trail.push({ x: p.x, y: p.y, t: h.age });
        }
        while (h.trail.length && h.age - h.trail[0].t > 0.7) h.trail.shift();
        if (h.age > h.dur + 0.8) this.hint = null;
      }
    },

    draw: function (t, tint) {
      var x = this.x, dpr = this.dpr, i, L = AR.land;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      x.clearRect(0, 0, this.cv.width, this.cv.height);
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.globalCompositeOperation = 'lighter';
      /* 星のまたたき（地平線に近いほど強く、色もちらつく） */
      var st = AR.sky.stars, dim = 1 - Math.min(0.6, AR.aurora.total * 2.2);
      for (i = 0; i < st.length; i++) {
        var s = st[i];
        if (s.y > L.ridgeAt(s.x) - 3) continue;
        var low = U.sstep(V.yh - V.H * 0.12, V.yh, s.y);
        var n = U.noise1(t * (3 + 6 * low) + i * 13.7, 3), tw = Math.pow(n, 3);
        var a = (0.12 + 0.35 * tw * (0.5 + low)) * Math.min(1, 0.2 + s.f * 0.04) * dim;
        if (a < 0.02) continue;
        var r = 1.2 + 0.8 * Math.log(s.f) / Math.LN2;
        x.globalAlpha = a;
        x.drawImage(this.sprW, s.x - r, s.y - r, r * 2, r * 2);
      }
      /* 流れ星（湖にもうっすら映る） */
      for (i = 0; i < this.meteors.length; i++) this.drawMeteor(x, this.meteors[i], false);
      if (this.meteors.length) {
        x.save(); x.clip(this.lakePath);
        for (i = 0; i < this.meteors.length; i++) this.drawMeteor(x, this.meteors[i], true);
        x.restore();
      }
      /* 湖の波紋（オーロラの色を映す） */
      if (this.ripples.length) {
        x.save(); x.clip(this.lakePath);
        x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1;
        var tc = tint || { r: 0.4, g: 1, b: 0.6, a: 0.1 };
        for (i = 0; i < this.ripples.length; i++) {
          var rp = this.ripples[i], u = rp.age / rp.life, depth = U.clamp((rp.y - L.ys) / (L.lakeBot - L.ys), 0.05, 1);
          for (var k = 0; k < 3; k++) {
            var rr = (rp.age - k * 0.32) * (40 + 60 * depth) * (V.H / 834);
            if (rr <= 1) continue;
            var al = (1 - u) * (1 - k * 0.28), ry = rr * (0.08 + 0.2 * depth);
            /* 波の山（空の光を映して明るい）と谷（暗い）。左右の端はうすく */
            var gr = x.createLinearGradient(rp.x - rr, 0, rp.x + rr, 0);
            var cc = U.rgba(70 + 185 * tc.r, 70 + 185 * tc.g, 80 + 175 * tc.b, al * (0.1 + Math.min(0.22, tc.a * 0.12)));
            var c0 = U.rgba(70 + 185 * tc.r, 70 + 185 * tc.g, 80 + 175 * tc.b, 0);
            gr.addColorStop(0, c0); gr.addColorStop(0.3, cc); gr.addColorStop(0.7, cc); gr.addColorStop(1, c0);
            x.globalCompositeOperation = 'lighter';
            x.strokeStyle = gr; x.lineWidth = 0.8 + depth * 0.8;
            x.beginPath(); x.ellipse(rp.x, rp.y, rr, ry, 0, 0, U.TAU); x.stroke();
            x.globalCompositeOperation = 'source-over';
            x.strokeStyle = 'rgba(2,4,8,' + (al * 0.22).toFixed(3) + ')'; x.lineWidth = 1 + depth;
            x.beginPath(); x.ellipse(rp.x, rp.y + 0.8 + depth, rr * 0.97, ry * 0.95, 0, 0, U.TAU); x.stroke();
          }
        }
        x.restore();
      }
      /* 指の光の粒 */
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1;
      for (i = 0; i < this.motes.length; i++) {
        var m = this.motes[i], mu = m.age / m.life, ma = Math.sin(Math.PI * Math.min(1, mu * 1.6 + 0.1)) * (1 - mu);
        x.globalAlpha = ma * 0.55;
        var mr = m.r * (0.6 + 0.6 * mu);
        x.drawImage(m.p ? this.sprP : this.sprG, m.x - mr, m.y - mr, mr * 2, mr * 2);
      }
      /* 合図：やさしい光の点が空をなぞる */
      if (this.hint) {
        var h = this.hint, tr = h.trail, fade = h.age > h.dur ? 1 - (h.age - h.dur) / 0.8 : Math.min(1, h.age / 0.4);
        for (i = 0; i < tr.length; i++) {
          var q = tr[i], qa = 1 - (h.age - q.t) / 0.7;
          x.globalAlpha = Math.max(0, qa * qa * 0.35 * fade);
          var qr = 10 + 8 * qa;
          x.drawImage(this.sprG, q.x - qr, q.y - qr, qr * 2, qr * 2);
        }
        var hp = this.hintPos();
        if (hp) {
          var pr = 16 + 4 * Math.sin(t * 6);
          x.globalAlpha = 0.75 * fade;
          x.drawImage(this.sprW, hp.x - pr * 0.6, hp.y - pr * 0.6, pr * 1.2, pr * 1.2);
          x.globalAlpha = 0.5 * fade;
          x.drawImage(this.sprG, hp.x - pr * 1.6, hp.y - pr * 1.6, pr * 3.2, pr * 3.2);
        }
      }
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    },

    drawMeteor: function (x, m, refl) {
      var u = Math.min(1, m.age / m.dur), fade = m.age > m.dur ? 1 - (m.age - m.dur) / 0.4 : 1;
      var bright = Math.pow(Math.sin(Math.PI * Math.min(0.999, u * 0.9 + 0.05)), 0.8) * m.b * fade;
      if (bright <= 0.01) return;
      var hx = m.x + m.dx * m.len * u, hy = m.y + m.dy * m.len * u;
      var tl = Math.min(m.len * u, m.len * 0.45), tx = hx - m.dx * tl, ty = hy - m.dy * tl;
      if (m.age > m.dur) { tx = hx - m.dx * tl * (1 - (m.age - m.dur) / 0.4); ty = hy - m.dy * tl * (1 - (m.age - m.dur) / 0.4); }
      var k = 1;
      if (refl) { hy = 2 * V.yh - hy; ty = 2 * V.yh - ty; k = 0.35; }
      var gr = x.createLinearGradient(tx, ty, hx, hy);
      var cr = 220 + 35 * m.tint, cg = 255, cb = 235 - 40 * m.tint;
      gr.addColorStop(0, U.rgba(cr, cg, cb, 0));
      gr.addColorStop(0.7, U.rgba(cr, cg, cb, 0.35 * bright * k));
      gr.addColorStop(1, U.rgba(255, 255, 255, 0.95 * bright * k));
      x.globalAlpha = 1;
      x.strokeStyle = gr; x.lineWidth = m.w; x.lineCap = 'round';
      x.beginPath(); x.moveTo(tx, ty); x.lineTo(hx, hy); x.stroke();
      x.globalAlpha = 0.6 * bright * k;
      var r = 3 + 3 * m.w;
      x.drawImage(this.sprW, hx - r, hy - r, r * 2, r * 2);
      x.globalAlpha = 1;
    }
  };
})(window);
