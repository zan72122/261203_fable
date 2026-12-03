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
    },

    /* 水に映る月。水面は鏡なので、月と同じ仰角だけ地平線の下に映る。
       低い月ほど水面は強く映す（すれすれの角度）。海では波でゆれてちぎれ、水たまりではくっきり。 */
    moonRefl: function (ctx, L, t) {
      var M = TD.moon, Gd = TD.water.G;
      if (!Gd || !M.sprW) return;
      var p = cam.dirP(M.az, -M.el, P2), sw = M.sprW.width * M.sprScale;
      var bwp = Math.ceil(sw), bhp = Math.ceil(sw * 1.25);
      var x0 = Math.round(p.x - bwp / 2), y0 = Math.round(p.y - bhp * 0.45);
      if (y0 > V.H || y0 + bhp < cam.yh + 2 || x0 > V.W || x0 + bwp < 0) return;
      /* 水のある所の型（海の格子の細かさで） */
      var ws = Gd.ws, gx0 = Math.floor(x0 * ws), gy0 = Math.floor((y0 - Gd.y0) * ws);
      var gw = Math.ceil(bwp * ws) + 2, gh = Math.ceil(bhp * ws) + 2;
      if (!mc || mc.width < gw || mc.height < gh) { mc = U.makeCanvas(gw, gh); mx = mc.getContext('2d'); mimg = mx.createImageData(gw, gh); }
      var md = mimg.data, any = 0, sea = 0, n = 0;
      for (var j = 0; j < gh; j++) {
        var r = gy0 + j, okR = r >= 0 && r < Gd.bh;
        for (var i = 0; i < gw; i++) {
          var c = gx0 + i, k = (j * gw + i) * 4, a = 0;
          if (okR && c >= 0 && c < Gd.bw) {
            var q = r * Gd.bw + c;
            if (L > Gd.tops[q]) { a = 255; sea++; } else if (Gd.top[q] > Gd.h[q] + 0.004) a = 255;
          }
          md[k] = md[k + 1] = md[k + 2] = 255; md[k + 3] = a; if (a) any++;
          n++;
        }
      }
      if (!any) return;
      mx.putImageData(mimg, 0, 0);
      var seaK = sea / any;
      /* 月を上下さかさに、横にゆらして描く */
      if (!rc || rc.width < bwp || rc.height < bhp) { rc = U.makeCanvas(bwp, bhp); rx = rc.getContext('2d'); }
      rx.setTransform(1, 0, 0, 1, 0, 0);
      rx.globalCompositeOperation = 'source-over'; rx.globalAlpha = 1;
      rx.clearRect(0, 0, rc.width, rc.height);
      var warm = U.sstep(0.45, 0.0, M.n), spr = warm > 0.5 ? M.sprWarm : M.sprW;
      var sp = spr.width, squash = 1 - 0.07 * U.sstep(0.25, 0.0, M.n);
      var stretch = 1 + 0.25 * seaK, cy0 = bhp * 0.45, hh = sw * squash * stretch;
      var amp = sw * (0.015 + 0.10 * seaK), sl = 2;
      for (var y = 0; y < hh; y += sl) {
        var v = (1 - (y + sl * 0.5) / hh) * sp;              /* さかさ */
        var off = amp * (Math.sin(y * 0.55 + t * 2.3) + 0.6 * Math.sin(y * 1.7 - t * 3.9 + 1.3));
        rx.globalAlpha = 1 - seaK * 0.55 * (0.5 + 0.5 * Math.sin(y * 0.9 + t * 1.7));
        rx.drawImage(spr, 0, Math.max(0, v - sp / hh * sl), sp, sp / hh * sl, (bwp - sw) / 2 + off, cy0 - hh / 2 + y, sw, sl + 0.5);
      }
      /* 水のある所だけ残す */
      rx.globalAlpha = 1;
      rx.globalCompositeOperation = 'destination-in';
      rx.imageSmoothingEnabled = true;
      rx.drawImage(mc, 0, 0, gw, gh, gx0 / ws - x0, gy0 / ws + Gd.y0 - y0, gw / ws, gh / ws);
      rx.globalCompositeOperation = 'source-over';
      /* 水面の反射率（すれすれほど強い） */
      var ci = Math.sin(M.el), fr = 0.02 + 0.98 * Math.pow(1 - ci, 5);
      ctx.globalAlpha = Math.min(0.75, fr * 0.85);
      ctx.drawImage(rc, 0, 0, bwp, bhp, x0, y0, bwp, bhp);
      ctx.globalAlpha = 1;
    }
  };
  var P2 = {}, mc = null, mx = null, mimg = null, rc = null, rx = null;
})(window);
