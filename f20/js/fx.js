/* 干潮と満潮 — さわったときの小さな出来事（水の輪・しぶき・砂つぶ） */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, T = TD.ter;
  var P = {};
  var FX = TD.fx = {
    rings: [], drops: [],
    /* 画面の点の下にあるもの：'sea' | 'pool' | 'sand' | 'sky' */
    probe: function (sx, sy, L) {
      if (sy < cam.yh + 2) return { k: 'sky' };
      var q = cam.ground(sx, sy, {});
      var Gd = TD.water.G, ws = Gd.ws;
      var c = Math.min(Gd.bw - 1, Math.max(0, (sx * ws) | 0)), r = Math.min(Gd.bh - 1, Math.max(0, ((sy - Gd.y0) * ws) | 0));
      var i = r * Gd.bw + c, top = Gd.top[i], h = Gd.h[i];
      if (L > Gd.tops[i]) return { k: 'sea', x: q.x, z: q.z, lev: L, depth: L - h };
      if (top > h + 0.003) return { k: 'pool', x: q.x, z: q.z, lev: top, depth: top - h };
      return { k: 'sand', x: q.x, z: q.z, lev: h };
    },
    tap: function (sx, sy, L) {
      var p = this.probe(sx, sy, L);
      if (p.k === 'sea' || p.k === 'pool') {
        for (var i = 0; i < 3; i++) this.rings.push({ x: p.x, z: p.z, y: p.lev, t: -i * 0.22, L: 2.6, sp: 0.42 });
        var n = p.k === 'sea' ? 14 : 8;
        for (var j = 0; j < n; j++) {
          var a = Math.random() * U.TAU, sp = 0.3 + Math.random() * 0.7;
          this.drops.push({ x: p.x, y: p.lev, z: p.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 1.4 + Math.random() * 1.6, t: 0, k: 0, y0: p.lev });
        }
      } else if (p.k === 'sand') {
        for (var k = 0; k < 10; k++) {
          var a2 = Math.random() * U.TAU, sp2 = 0.2 + Math.random() * 0.5;
          this.drops.push({ x: p.x, y: p.lev, z: p.z, vx: Math.cos(a2) * sp2, vz: Math.sin(a2) * sp2, vy: 0.8 + Math.random() * 1.0, t: 0, k: 1, y0: p.lev });
        }
      }
      return p;
    },
    update: function (dt) {
      var i;
      for (i = this.rings.length - 1; i >= 0; i--) { var r = this.rings[i]; r.t += dt; if (r.t > r.L) this.rings.splice(i, 1); }
      for (i = this.drops.length - 1; i >= 0; i--) {
        var d = this.drops[i]; d.t += dt;
        d.vy -= 9.8 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt;
        if (d.t > 1.4 || (d.vy < 0 && d.y < d.y0)) this.drops.splice(i, 1);
      }
    },
    draw: function (ctx) {
      var i;
      for (i = 0; i < this.rings.length; i++) {
        var r = this.rings[i]; if (r.t <= 0) continue;
        var k = r.t / r.L, rad = 0.05 + r.sp * r.t;
        cam.P(r.x, r.y, r.z, P);
        var rx = rad * P.s, ry = rx * (cam.Hc / Math.sqrt(cam.Hc * cam.Hc + r.z * r.z)) * 1.05;
        if (rx < 0.6) continue;
        var a = (1 - k) * (1 - k);
        ctx.lineWidth = Math.max(0.7, Math.min(3, rx * 0.06));
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, U.TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(30,55,70,' + (0.25 * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(P.x, P.y + ctx.lineWidth, rx * 0.97, ry * 0.97, 0, 0, U.TAU); ctx.stroke();
      }
      for (i = 0; i < this.drops.length; i++) {
        var d = this.drops[i]; cam.P(d.x, Math.max(d.y, -3), d.z, P);
        var s = Math.max(1.2, 0.012 * P.s), al = U.sat(1.4 - d.t);
        ctx.fillStyle = d.k ? 'rgba(150,125,92,' + al.toFixed(3) + ')' : 'rgba(235,245,250,' + (al * 0.9).toFixed(3) + ')';
        ctx.fillRect(P.x - s / 2, P.y - s / 2, s, s);
      }
    }
  };
})(window);
