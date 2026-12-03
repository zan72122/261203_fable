'use strict';
// 飛んでいく種（痩果＋くちばし＋冠毛）。抵抗が大きく、風にのってゆっくり落ちる。
(function () {
  var V = TP.view;
  var _w = [0, 0, 0], _f = [0, 0];

  var S = TP.Seeds = {
    list: [],
    landed: [],
    spr: null,
    max: 1300,

    // ---- スプライト ----
    build: function () {
      var dpr = V.dpr;
      var mk = function (Lref, nb, tv, detail) {
        var bl = Lref * 0.41;
        var W = Math.ceil(bl * 2.2 + 6), Hh = Math.ceil(Lref + bl * 0.75 + 6);
        var cv = TP.makeCanvas(W, Hh), c = cv.getContext('2d');
        var px = W / 2, py = Math.ceil(bl * 0.62 + 3);
        c.translate(px, py);
        // にじむ光
        var g = c.createRadialGradient(0, -bl * 0.05, 0, 0, -bl * 0.05, bl * 1.05);
        g.addColorStop(0, 'rgba(255,255,255,0.10)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.03)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, -bl * 0.05, bl * 1.05, 0, 6.2832); c.fill();
        // くちばし（細い柄）
        var achL = Lref * 0.22;
        c.strokeStyle = 'rgba(236,236,220,0.85)';
        c.lineWidth = Math.max(0.6, Lref * 0.009);
        c.lineCap = 'round';
        c.beginPath(); c.moveTo(0, 0); c.lineTo(0, Lref - achL); c.stroke();
        // 痩果（茶色の紡錘形、上のほうに小さなとげ）
        var aw = Math.max(1.2, Lref * 0.034);
        var top = Lref - achL, bot = Lref;
        var ag = c.createLinearGradient(-aw, 0, aw, 0);
        ag.addColorStop(0, '#5d4a2c'); ag.addColorStop(0.55, '#9a7f50'); ag.addColorStop(1, '#6a5532');
        c.fillStyle = ag;
        c.beginPath();
        c.moveTo(0, top - aw * 0.5);
        c.quadraticCurveTo(aw * 1.25, top + achL * 0.35, 0, bot);
        c.quadraticCurveTo(-aw * 1.25, top + achL * 0.35, 0, top - aw * 0.5);
        c.fill();
        if (detail) {
          c.strokeStyle = 'rgba(70,55,30,0.7)'; c.lineWidth = Math.max(0.5, aw * 0.18);
          c.beginPath();
          for (var i = 0; i < 6; i++) {
            var yy = top + achL * (0.08 + i * 0.07), sgn = i % 2 ? 1 : -1;
            c.moveTo(sgn * aw * 0.7, yy); c.lineTo(sgn * aw * 1.35, yy - aw * 0.5);
          }
          c.moveTo(0, top + achL * 0.2); c.lineTo(0, bot - achL * 0.1);
          c.stroke();
        }
        // 冠毛：かさのように開いた細い毛
        var phi = 1.2;
        var ct = Math.cos(tv), st = Math.sin(tv);
        c.lineWidth = Math.max(0.5, Lref * 0.0062);
        var back = new Path2D(), front = new Path2D();
        for (i = 0; i < nb; i++) {
          var ps = i / nb * 6.2832 + (i % 3) * 0.07;
          var pj = phi * (0.9 + 0.2 * ((i * 7919) % 13) / 13);
          var dx = Math.sin(pj) * Math.cos(ps), dy = Math.cos(pj), dz = Math.sin(pj) * Math.sin(ps);
          // 見る角度（下からのぞく）
          var sy = -(dy * ct - dz * st), sz = dy * st + dz * ct;
          var L = bl * (0.88 + 0.24 * ((i * 4729) % 11) / 11);
          var P = sz < 0 ? back : front;
          P.moveTo(0, 0);
          P.quadraticCurveTo(dx * L * 0.55, sy * L * 0.55, dx * L, sy * L - L * 0.10 * ct);
        }
        c.strokeStyle = 'rgba(255,255,255,0.45)'; c.stroke(back);
        c.strokeStyle = 'rgba(255,255,255,0.78)'; c.stroke(front);
        // 冠毛の根元の小さな結び目
        c.fillStyle = 'rgba(255,255,250,0.9)';
        c.beginPath(); c.arc(0, 0, Math.max(0.7, Lref * 0.012), 0, 6.2832); c.fill();
        return { cv: cv, px: px, py: py, L: Lref };
      };
      var blur = function (src, f) {
        var w = Math.max(2, Math.round(src.cv.width / f)), h = Math.max(2, Math.round(src.cv.height / f));
        var small = TP.makeCanvas(w, h), sc = small.getContext('2d');
        sc.drawImage(src.cv, 0, 0, w, h);
        var out = TP.makeCanvas(src.cv.width, src.cv.height), oc = out.getContext('2d');
        oc.imageSmoothingEnabled = true;
        oc.drawImage(small, 0, 0, src.cv.width, src.cv.height);
        return { cv: out, px: src.px, py: src.py, L: src.L };
      };
      var big = [], med = [], small = [], soft = [];
      var tvs = [0.12, 0.55, 1.05];
      for (var t = 0; t < 3; t++) {
        big.push(mk(Math.round(170 * Math.min(1.2, dpr / 2)), 72, tvs[t], true));
        med.push(mk(64, 30, tvs[t], true));
        small.push(mk(26, 12, tvs[t], false));
      }
      for (t = 0; t < 3; t++) soft.push(blur(big[t], 6));
      this.spr = { big: big, med: med, small: small, soft: soft };
    },

    // o: {X,Y,z,vx,vy,size,white,ang}
    spawn: function (o) {
      if (this.list.length >= this.max) {
        // いっぱいのときは、遠くの種をひとつゆずってもらう（手前の種を優先）
        if (o.z > 2.5) return null;
        var L = this.list, idx = -1;
        for (var j = 0; j < L.length; j++) if (L[j].z > 3.5 && !L[j].caught) { idx = j; break; }
        if (idx < 0) return null;
        L[idx] = L[L.length - 1]; L.length--;
      }
      var s = {
        X: o.X, Y: o.Y, z: o.z, vx: o.vx || 0, vy: o.vy || 0,
        size: o.size, white: !!o.white, ang: o.ang || 0, angV: 0,
        spin: Math.random() * 6.28, spinV: 0.4 + Math.random() * 1.2,
        view: (Math.random() * 3) | 0, t: 0, wob: Math.random() * 6.28,
        dz: (Math.random() - 0.6) * 0.18, from: o.from || 0, sx: 0, sy: 0,
        tau: 0.22 + Math.random() * 0.2, vt: 27 + Math.random() * 14,
        wa: 16 + Math.random() * 26, wf: 0.7 + Math.random() * 1.4
      };
      this.list.push(s);
      return s;
    },

    update: function (dt, game) {
      var L = this.list, n = 0;
      var W = V.W, H = V.H;
      for (var i = 0; i < L.length; i++) {
        var s = L[i];
        if (s.caught) continue;
        s.t += dt;
        TP.wind.world(s.X, s.Y, s.z, _w);
        var sx = V.sx(s.X, s.z), sy = V.sy(s.Y, s.z);
        TP.wind.puff(sx, sy, _f);
        // 指の風は強すぎないように（画面上で毎秒 ~340px まで）
        var fx = _f[0], fy = _f[1], fm = Math.sqrt(fx * fx + fy * fy);
        if (fm > 340) { fx *= 340 / fm; fy *= 340 / fm; }
        var ux = _w[0] + fx * s.z, uy = _w[1] - fy * s.z;
        // 1粒ごとの小さな渦（かさのまわりの乱れ）
        ux += s.wa * Math.sin(s.t * s.wf + s.wob);
        uy += s.wa * 0.8 * Math.cos(s.t * s.wf * 1.31 + s.wob * 2.0);
        // dv/dt = (u - v)/τ - g を陰的に解く（終端速度 = vt）
        var a = dt / s.tau;
        var gk = s.t < 0.5 ? 0.25 + 1.5 * s.t : 1;
        s.vx = (s.vx + a * ux) / (1 + a);
        s.vy = (s.vy + a * (uy - s.vt * gk)) / (1 + a);
        s.X += s.vx * dt;
        s.Y += s.vy * dt;
        // 奥行き：風下（奥）へ少しずつ流れる
        s.z += (_w[2] + s.dz) * dt * (0.6 + 0.35 * s.z);
        if (s.z < 0.36) s.z = 0.36;
        if (s.z > 11) s.z = 11;
        // 向き：横からの相対風でかさが傾く
        var rel = ux - s.vx;
        var target = TP.clamp(rel * 0.012, -0.7, 0.7) + 0.14 * Math.sin(s.t * 1.7 + s.wob);
        s.angV += ((target - s.ang) * 14 - s.angV * 5) * dt;
        s.ang += s.angV * dt;
        s.spin += s.spinV * dt;
        sx = V.sx(s.X, s.z); sy = V.sy(s.Y, s.z);
        s.sx = sx; s.sy = sy;
        // 着地
        if (s.Y <= 0) {
          s.Y = 0;
          var gy = V.groundY(s.z);
          if (gy < H + 10 && sx > -20 && sx < W + 20) game.onSeedLand(s, sx, gy);
          continue;
        }
        var sc = s.size / s.z;
        if (sx < -sc * 1.5 - 60 || sx > W + sc * 1.5 + 60 || sy > H + sc * 1.6 + 40 || sy < -H * 0.9) continue;
        // 遠くへ行きすぎた種・空の上にいつづける種はおしまい
        if (s.z > 10.5 || s.t > 45) continue;
        if (sy < -40) { s.up = (s.up || 0) + dt; if (s.up > 6) continue; } else s.up = 0;
        L[n++] = s;
      }
      L.length = n;
      // 地面に落ちた種
      var D = this.landed; n = 0;
      for (i = 0; i < D.length; i++) {
        var d = D[i];
        d.life -= dt;
        if (d.life > 0) D[n++] = d;
      }
      D.length = n;
    },

    addLanded: function (s, sx, sy) {
      if (this.landed.length > 260) this.landed.shift();
      this.landed.push({ x: sx, y: sy, sc: s.size / s.z, ang: (Math.random() - 0.5) * 2.2, life: 4 + Math.random() * 4, max: 8, z: s.z, view: s.view });
    },

    sort: function () {
      this.list.sort(function (a, b) { return b.z - a.z; });
    },

    // 1粒描く（ctx は CSS px 単位の変換が入っている前提で setTransform する）
    drawOne: function (ctx, s, alpha) {
      var d = V.dpr;
      var len = s.size / s.z; // css px（痩果の下〜冠毛のつけね）
      var lenDev = len * d;
      var set = this.spr;
      var spr, a = alpha;
      if (s.z > 9) a *= TP.clamp((10.5 - s.z) / 1.5, 0, 1);
      if (s.t > 42) a *= TP.clamp((45 - s.t) / 3, 0, 1);
      if (s.z < 0.75) { spr = set.soft[s.view]; a *= TP.clamp((s.z - 0.36) / 0.3, 0.25, 0.85); }
      else if (lenDev > 72) spr = set.big[s.view];
      else if (lenDev > 26) spr = set.med[s.view];
      else spr = set.small[s.view];
      var sc = lenDev / spr.L;
      var fx = 0.82 + 0.18 * Math.cos(s.spin);
      var ca = Math.cos(s.ang) * sc, sa = Math.sin(s.ang) * sc;
      ctx.globalAlpha = a;
      ctx.setTransform(ca * fx, sa * fx, -sa, ca, s.sx * d, s.sy * d);
      ctx.drawImage(spr.cv, -spr.px, -spr.py);
    },

    drawRange: function (ctx, zHi, zLo, from) {
      // list は z の大きい順。from から zLo より大きいものを描く
      var L = this.list, i = from;
      while (i < L.length && L[i].z > zLo) {
        this.drawOne(ctx, L[i], 1);
        i++;
      }
      return i;
    },

    drawLanded: function (ctx) {
      var D = this.landed, d = V.dpr, set = this.spr;
      for (var i = 0; i < D.length; i++) {
        var s = D[i];
        var lenDev = s.sc * d;
        var spr = lenDev > 26 ? set.med[s.view] : set.small[s.view];
        var sc = lenDev / spr.L * 0.9;
        var a = TP.clamp(s.life / 2, 0, 1) * 0.85;
        var ca = Math.cos(s.ang) * sc, sa = Math.sin(s.ang) * sc;
        ctx.globalAlpha = a;
        // 着地点が冠毛のつけね近く
        ctx.setTransform(ca, sa, -sa, ca, s.x * d, (s.y - s.sc * 0.15) * d);
        ctx.drawImage(spr.cv, -spr.px, -spr.py);
      }
    }
  };
})();
