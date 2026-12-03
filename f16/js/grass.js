'use strict';
// 手前の草：風と指の風でなびく
(function () {
  var V = TP.view;
  var _w = [0, 0, 0], _f = [0, 0];

  var G = TP.grass = {
    blades: [], groups: [], grads: [],
    build: function () {
      var W = V.W, H = V.H, k = V.k;
      var r = TP.rng(4242);
      var n = Math.round(W / 5.2);
      var b = [];
      for (var i = 0; i < n; i++) {
        var front = r();
        var y0 = H + 6 - front * H * 0.07;
        var h = H * (0.05 + 0.15 * Math.pow(r(), 1.4)) * (0.7 + 0.5 * front);
        b.push({
          x: r() * (W + 40) - 20, y: y0, h: h, w: (3 + r() * 6) * k * (0.6 + 0.6 * (1 - front * 0.5)),
          lean: (r() - 0.5) * 0.5, ph: r() * 6.28, c: (r() * 5) | 0, stiff: 0.7 + r() * 0.6, bend: 0, bendV: 0
        });
      }
      b.sort(function (a, c) { return a.y - c.y; });
      this.blades = b;
      var cols = [
        [[176, 206, 96], [58, 104, 30]],
        [[150, 192, 78], [48, 92, 26]],
        [[196, 214, 120], [72, 118, 36]],
        [[128, 176, 64], [40, 80, 24]],
        [[208, 226, 140], [84, 130, 44]]
      ];
      this.cols = cols;
      this.grads = null;
    },

    update: function (dt) {
      var b = this.blades, t = TP.wind.t;
      for (var i = 0; i < b.length; i++) {
        var g = b[i];
        var tipY = g.y - g.h * 0.8;
        TP.wind.world((g.x - V.cx) * 0.8, g.h * 0.6, 0.8, _w);
        TP.wind.puff(g.x, tipY, _f);
        var force = (_w[0] / 0.8) * 0.0042 + _f[0] * 0.0011;
        force += Math.sin(t * 1.9 + g.ph + g.x * 0.01) * 0.05;
        g.bendV += ((force - g.bend) * 30 * g.stiff - g.bendV * 6) * dt;
        g.bend += g.bendV * dt;
        if (g.bend > 1.1) g.bend = 1.1; if (g.bend < -1.1) g.bend = -1.1;
      }
    },

    draw: function (ctx) {
      var H = V.H;
      if (!this.grads) {
        this.grads = [];
        for (var c = 0; c < this.cols.length; c++) {
          var gr = ctx.createLinearGradient(0, H * 0.72, 0, H);
          gr.addColorStop(0, TP.rgb(this.cols[c][0]));
          gr.addColorStop(1, TP.rgb(this.cols[c][1]));
          this.grads.push(gr);
        }
      }
      var paths = [];
      for (c = 0; c < this.cols.length; c++) paths.push(new Path2D());
      var b = this.blades;
      for (var i = 0; i < b.length; i++) {
        var g = b[i];
        var bend = g.bend + g.lean;
        var tx = g.x + Math.sin(bend) * g.h * 0.9;
        var ty = g.y - Math.cos(bend) * g.h * (1 - 0.12 * bend * bend);
        var mx = g.x + Math.sin(bend * 0.45) * g.h * 0.45, my = g.y - g.h * 0.55;
        var p = paths[g.c], w = g.w;
        p.moveTo(g.x - w * 0.5, g.y);
        p.quadraticCurveTo(mx - w * 0.28, my, tx, ty);
        p.quadraticCurveTo(mx + w * 0.28, my, g.x + w * 0.5, g.y);
      }
      for (c = 0; c < paths.length; c++) { ctx.fillStyle = this.grads[c]; ctx.fill(paths[c]); }
    },

    reset: function () { this.grads = null; }
  };
})();
