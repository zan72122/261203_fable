/* f09 まんげきょう — optics: three mirrors in an equilateral prism.
   The virtual images all lie in the plane of the object cell, so the eye sees a
   flat triangular tiling; each tile is the cell mirrored once per bounce and
   every bounce costs a little light.                                         */
(function () {
  'use strict';
  var K = window.K = window.K || {};
  var TAU = Math.PI * 2, SQ3 = Math.sqrt(3);
  var REFLECTANCE = 0.9;

  // breadth-first unfolding of the mirror prism; depth = number of reflections
  K.buildTiles = function (L) {
    var s = L.s, h = L.h, pad = L.pad, cx = L.cx, cy = L.cy;
    var A = [pad + s / 2, pad], B = [pad, pad + h], C = [pad + s, pad + h];
    var tiles = [], seen = {}, limit = L.Rf * 0.975;
    function segDist(p, q) {
      var vx = q[0] - p[0], vy = q[1] - p[1], t = ((cx - p[0]) * vx + (cy - p[1]) * vy) / (vx * vx + vy * vy);
      t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(p[0] + vx * t - cx, p[1] + vy * t - cy);
    }
    function ap(m, p) { return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; }
    function add(m, depth) {
      var a = ap(m, A), b = ap(m, B), c = ap(m, C), gx = (a[0] + b[0] + c[0]) / 3, gy = (a[1] + b[1] + c[1]) / 3;
      var key = Math.round(gx) + ',' + Math.round(gy);
      if (seen[key]) return null;
      if (depth > 0 && Math.min(segDist(a, b), segDist(b, c), segDist(c, a)) > limit) return null;
      seen[key] = 1;
      var t = { m: m, depth: depth, v: [a, b, c], alpha: Math.pow(REFLECTANCE, depth) };
      tiles.push(t); return t;
    }
    function reflect(m, p, q) {
      var ux = q[0] - p[0], uy = q[1] - p[1], l = Math.hypot(ux, uy); ux /= l; uy /= l;
      var r00 = 2 * ux * ux - 1, r01 = 2 * ux * uy, r11 = 2 * uy * uy - 1;
      var tx = m[4] - p[0], ty = m[5] - p[1];
      return [r00 * m[0] + r01 * m[1], r01 * m[0] + r11 * m[1], r00 * m[2] + r01 * m[3], r01 * m[2] + r11 * m[3],
              r00 * tx + r01 * ty + p[0], r01 * tx + r11 * ty + p[1]];
    }
    var first = add([1, 0, 0, 1, Math.round(cx - (pad + s / 2)), Math.round(cy - (pad + 2 * h / 3))], 0);
    var queue = [first], qi = 0;
    while (qi < queue.length) {
      var t = queue[qi++];
      for (var e = 0; e < 3; e++) {
        var nt = add(reflect(t.m, t.v[e], t.v[(e + 1) % 3]), t.depth + 1);
        if (nt) queue.push(nt);
      }
    }
    return tiles;
  };

  // everything that never changes: mirror seams, the prism's corner joints seen
  // in perspective, the soft edge of the eye hole, the dark inside of the tube
  K.buildOverlay = function (L, tiles) {
    var c = K.mk(L.W, L.H), g = c.getContext('2d'), u = L.u, cx = L.cx, cy = L.cy, Rf = L.Rf;
    var edges = {}, verts = {};
    tiles.forEach(function (t) {
      for (var e = 0; e < 3; e++) {
        var p = t.v[e], q = t.v[(e + 1) % 3];
        var k1 = Math.round(p[0]) + ',' + Math.round(p[1]), k2 = Math.round(q[0]) + ',' + Math.round(q[1]);
        edges[k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1] = [p, q, t.depth];
        verts[k1] = p;
      }
    });
    g.lineCap = 'round';
    // where each mirror meets the cell (and every reflection of that line)
    Object.keys(edges).forEach(function (k) {
      var e = edges[k];
      g.strokeStyle = 'rgba(10,6,4,' + (0.22 + 0.04 * Math.min(4, e[2])) + ')'; g.lineWidth = (1.0 + 0.25 * Math.min(4, e[2])) * u;
      g.beginPath(); g.moveTo(e[0][0], e[0][1]); g.lineTo(e[1][0], e[1][1]); g.stroke();
      g.strokeStyle = 'rgba(255,250,240,0.07)'; g.lineWidth = 0.6 * u;
      g.beginPath(); g.moveTo(e[0][0] + 0.9 * u, e[0][1] + 0.9 * u); g.lineTo(e[1][0] + 0.9 * u, e[1][1] + 0.9 * u); g.stroke();
    });
    // the joints between mirrors run towards the eye: in perspective each one is a
    // ray leaving its lattice point straight away from the centre of view
    Object.keys(verts).forEach(function (k) {
      var p = verts[k], dx = p[0] - cx, dy = p[1] - cy, d = Math.hypot(dx, dy);
      if (d < 1 || d > Rf) return;
      var len = Math.min(Rf * 1.02 - d, L.c * 1.7); if (len <= 0) return;
      var ux = dx / d, uy = dy / d, a0 = d < L.c * 1.1 ? 0.24 : 0.12;
      var gr = g.createLinearGradient(p[0], p[1], p[0] + ux * len, p[1] + uy * len);
      gr.addColorStop(0, 'rgba(10,6,4,' + a0 + ')'); gr.addColorStop(1, 'rgba(10,6,4,0)');
      g.strokeStyle = gr; g.lineWidth = 1.3 * u;
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + ux * len, p[1] + uy * len); g.stroke();
    });
    // the eye hole is far out of focus: a soft, round vignette
    var rg = g.createRadialGradient(cx, cy, Rf * 0.46, cx, cy, Rf);
    rg.addColorStop(0, 'rgba(3,2,2,0)'); rg.addColorStop(0.4, 'rgba(3,2,2,0.07)'); rg.addColorStop(0.68, 'rgba(3,2,2,0.3)');
    rg.addColorStop(0.86, 'rgba(3,2,2,0.68)'); rg.addColorStop(0.96, 'rgba(3,2,2,0.95)'); rg.addColorStop(1, 'rgba(3,2,2,1)');
    g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, Rf + 1, 0, TAU); g.fill();
    g.beginPath(); g.rect(0, 0, L.W, L.H); g.arc(cx, cy, Rf, 0, TAU, true); g.fillStyle = '#030202'; g.fill();
    // a breath of warm light on the rim of the eyepiece
    var og = g.createRadialGradient(cx, cy, Rf * 0.99, cx, cy, Rf * 1.16);
    og.addColorStop(0, 'rgba(70,46,28,0)'); og.addColorStop(0.3, 'rgba(70,46,28,0.2)'); og.addColorStop(0.55, 'rgba(50,32,20,0.1)'); og.addColorStop(1, 'rgba(40,26,16,0)');
    g.fillStyle = og; g.beginPath(); g.arc(cx, cy, Rf * 1.16, 0, TAU); g.arc(cx, cy, Rf * 0.99, 0, TAU, true); g.fill();
    return c;
  };

  // the frosted end glass, lit from behind
  K.buildBacklight = function (w, h) {
    var c = K.mk(w, h), g = c.getContext('2d');
    var lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, '#fffefa'); lg.addColorStop(1, '#fff5e2');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    var rg = g.createRadialGradient(w * 0.5, h * 0.3, 0, w * 0.5, h * 0.45, w * 0.7);
    rg.addColorStop(0, 'rgba(255,255,255,0.9)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    return c;
  };
  K.SQ3 = SQ3;
})();
