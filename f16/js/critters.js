'use strict';
// チョウ：咲いている花が多いほど集まってくる（モンシロチョウ・モンキチョウ）
(function () {
  var V = TP.view;

  var B = TP.butterflies = {
    list: [],
    spawnT: 3,

    update: function (dt, plants) {
      var W = V.W, H = V.H;
      var flowers = [];
      for (var i = 0; i < plants.length; i++) {
        var p = plants[i];
        if (p.state === 'flower' && p.head.ok && p.z < 4.5 && p.head.y > 20) flowers.push(p);
      }
      var want = flowers.length === 0 ? 0 : Math.min(5, 1 + Math.floor(flowers.length / 5));
      var active = 0;
      for (i = 0; i < this.list.length; i++) if (!this.list[i].leaving) active++;
      this.spawnT -= dt;
      if (active < want && this.spawnT < 0) {
        this.spawnT = 2.5 + Math.random() * 3;
        var fromL = Math.random() < 0.5;
        this.list.push({
          x: fromL ? -30 : W + 30, y: H * (0.15 + Math.random() * 0.35),
          vx: fromL ? 60 : -60, vy: 0, z: 1.1 + Math.random() * 1.6,
          ph: Math.random() * 6, kind: Math.random() < 0.65 ? 0 : 1,
          state: 'fly', t: 0, target: null, leaving: false, wander: Math.random() * 6, rest: 0
        });
      } else if (active > want) {
        for (i = 0; i < this.list.length; i++) if (!this.list[i].leaving) { this.list[i].leaving = true; this.list[i].state = 'fly'; break; }
      }
      var n = 0;
      for (i = 0; i < this.list.length; i++) {
        var b = this.list[i];
        b.t += dt;
        if (b.state === 'land') {
          var tp = b.target;
          if (!tp || tp.state !== 'flower' || tp.dead) { b.state = 'fly'; b.vy = -80; b.target = null; }
          else {
            b.x = tp.head.x + Math.sin(tp.head.ang) * tp.head.r * 0.1;
            b.y = tp.head.y - tp.head.r * 0.32;
            b.ph += dt * 1.3;
            b.rest -= dt;
            if (b.rest < 0) { b.state = 'fly'; b.vy = -90; b.vx = (Math.random() - 0.5) * 120; b.target = null; b.t = 0; }
          }
        } else {
          b.ph += dt * 15;
          b.wander += dt * (1.5 + Math.random());
          var tx, ty;
          if (b.leaving) { tx = b.x < W / 2 ? -100 : W + 100; ty = -80; }
          else {
            if ((!b.target || b.target.state !== 'flower') && flowers.length && b.t > 1.2) {
              b.target = flowers[(Math.random() * flowers.length) | 0];
            }
            if (b.target) { tx = b.target.head.x; ty = b.target.head.y - b.target.head.r * 0.32; }
            else { tx = W * 0.5 + Math.sin(b.t * 0.3) * W * 0.4; ty = H * 0.3; }
          }
          var dx = tx - b.x, dy = ty - b.y, dd = Math.sqrt(dx * dx + dy * dy) + 1;
          var sp = 95 * V.k;
          var ax = dx / dd * sp - b.vx, ay = dy / dd * sp - b.vy;
          ax += Math.cos(b.wander) * 160; ay += Math.sin(b.wander * 1.7) * 200;
          b.vx += ax * dt * 1.6; b.vy += ay * dt * 1.6;
          // 指の風に流される
          var f = TP.wind.puff(b.x, b.y, [0, 0]);
          b.x += (b.vx + f[0] * 0.5 + TP.wind.base * 0.6) * dt;
          b.y += (b.vy + f[1] * 0.5) * dt;
          if (b.target && !b.leaving && dd < 14 && b.t > 1.5) {
            b.state = 'land'; b.rest = 3 + Math.random() * 5; b.ph = 0;
          }
        }
        if (b.leaving && (b.x < -120 || b.x > W + 120 || b.y < -120)) continue;
        this.list[n++] = b;
      }
      this.list.length = n;
    },

    // 指でさわると飛びたつ
    poke: function (x, y) {
      var hit = false;
      for (var i = 0; i < this.list.length; i++) {
        var b = this.list[i];
        var dx = b.x - x, dy = b.y - y;
        if (dx * dx + dy * dy < 70 * 70 * V.k * V.k) {
          b.state = 'fly'; b.target = null; b.t = 0;
          var d = Math.sqrt(dx * dx + dy * dy) + 1;
          b.vx = dx / d * 220; b.vy = -160;
          hit = true;
        }
      }
      return hit;
    },

    draw: function (ctx) {
      for (var i = 0; i < this.list.length; i++) this.drawOne(ctx, this.list[i]);
    },

    drawOne: function (ctx, b) {
      var s = 24 * V.k / b.z;
      var open;
      if (b.state === 'land') open = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(b.ph));
      else open = 0.15 + 0.85 * Math.abs(Math.cos(b.ph));
      var ang = b.state === 'land' ? 0 : TP.clamp(b.vx * 0.002, -0.35, 0.35);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      var white = b.kind === 0;
      var wcol = white ? '#fbfaf2' : '#f4ea9a';
      var wcol2 = white ? '#ece9d6' : '#e6d978';
      var edge = white ? 'rgba(80,80,80,0.85)' : 'rgba(90,70,40,0.8)';
      for (var side = -1; side <= 1; side += 2) {
        ctx.save();
        ctx.scale(side * open, 1);
        // 後ろばね
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(s * 0.25, s * 0.15, s * 0.85, s * 0.25, s * 0.7, s * 0.75);
        ctx.bezierCurveTo(s * 0.5, s * 0.95, s * 0.15, s * 0.7, 0, s * 0.2);
        ctx.closePath();
        ctx.fillStyle = wcol2; ctx.fill();
        if (!white) { ctx.fillStyle = 'rgba(230,140,50,0.8)'; ctx.beginPath(); ctx.arc(s * 0.45, s * 0.48, s * 0.07, 0, 6.28); ctx.fill(); }
        // 前ばね
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.05);
        ctx.bezierCurveTo(s * 0.2, -s * 0.6, s * 0.75, -s * 0.85, s * 1.0, -s * 0.62);
        ctx.bezierCurveTo(s * 1.05, -s * 0.25, s * 0.6, s * 0.1, 0, s * 0.12);
        ctx.closePath();
        var g = ctx.createLinearGradient(0, 0, s, -s * 0.7);
        g.addColorStop(0, wcol2); g.addColorStop(0.4, wcol); g.addColorStop(1, wcol);
        ctx.fillStyle = g; ctx.fill();
        // 先の黒いふち・黒い点
        ctx.save(); ctx.clip();
        ctx.fillStyle = edge;
        ctx.beginPath(); ctx.arc(s * 1.02, -s * 0.72, s * (white ? 0.3 : 0.36), 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(s * 0.55, -s * 0.32, s * 0.08, 0, 6.28); ctx.fill();
        ctx.restore();
        ctx.restore();
      }
      // 胴体
      ctx.fillStyle = '#3a3a34';
      ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.07, s * 0.42, 0, 0, 6.28); ctx.fill();
      ctx.strokeStyle = 'rgba(40,40,36,0.8)'; ctx.lineWidth = Math.max(0.6, s * 0.03);
      ctx.beginPath(); ctx.moveTo(0, -s * 0.25); ctx.quadraticCurveTo(-s * 0.1, -s * 0.5, -s * 0.2, -s * 0.62);
      ctx.moveTo(0, -s * 0.25); ctx.quadraticCurveTo(s * 0.1, -s * 0.5, s * 0.2, -s * 0.62); ctx.stroke();
      ctx.restore();
    }
  };
})();
