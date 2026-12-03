/* f09 まんげきょう — glass: every grain is painted once into a small sprite.
   Colours are transmittances (the cell is lit from behind), so thickness is
   modelled with Beer–Lambert: colour(d) = tint^d. Sprites are later composited
   with 'multiply', which is what stacked coloured glass does to back light.   */
(function () {
  'use strict';
  var K = window.K = window.K || {};
  var TAU = Math.PI * 2, PI = Math.PI;

  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  K.mk = mk;

  function hex(h) {
    var n = parseInt(h.slice(1), 16);
    return [Math.max(0.03, ((n >> 16) & 255) / 255), Math.max(0.03, ((n >> 8) & 255) / 255), Math.max(0.03, (n & 255) / 255)];
  }
  function ch(v) { return Math.max(0, Math.min(255, Math.round(v * 255))); }
  function rgb(T, d, mul) { mul = mul === undefined ? 1 : mul; return 'rgb(' + ch(Math.pow(T[0], d) * mul) + ',' + ch(Math.pow(T[1], d) * mul) + ',' + ch(Math.pow(T[2], d) * mul) + ')'; }
  function rgba(T, d, a) { return 'rgba(' + ch(Math.pow(T[0], d)) + ',' + ch(Math.pow(T[1], d)) + ',' + ch(Math.pow(T[2], d)) + ',' + a + ')'; }

  function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function polyPts(n, rot, rad) { var p = []; for (var k = 0; k < n; k++) { var a = rot + k * TAU / n; p.push([Math.cos(a) * rad, Math.sin(a) * rad]); } return p; }
  function trace(g, pts, round) {
    var n = pts.length, i; g.beginPath();
    if (!round) { g.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < n; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); return; }
    var p0 = pts[n - 1], p1 = pts[0]; g.moveTo((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
    for (i = 0; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; g.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, round); }
    g.closePath();
  }
  function scalePts(pts, s) { return pts.map(function (p) { return [p[0] * s, p[1] * s]; }); }
  function fillPoly(g, pts, style) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fillStyle = style; g.fill(); }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // soft darkening towards the silhouette (clip must already be the shape)
  function edgeDark(g, path, T, a, widths) {
    widths = widths || [0.62, 0.46, 0.32, 0.2, 0.11];
    g.lineJoin = 'round'; g.strokeStyle = rgba(T, 2.4, a);
    for (var i = 0; i < widths.length; i++) { g.lineWidth = widths[i]; path(g); g.stroke(); }
  }
  function outline(g, path, T, a, w) { g.lineJoin = 'round'; g.lineWidth = w || 0.035; g.strokeStyle = rgba(T, 3.2, a === undefined ? 0.6 : a); path(g); g.stroke(); }
  function bubbles(g, T, rnd, n, R) {
    for (var i = 0; i < n; i++) {
      var a = rnd() * TAU, d = rnd() * (R || 0.5), r = 0.03 + rnd() * 0.035, x = Math.cos(a) * d, y = Math.sin(a) * d;
      circ(g, x, y, r); g.fillStyle = rgba(T, 0.15, 0.7); g.fill();
      g.lineWidth = 0.014; g.strokeStyle = rgba(T, 2.6, 0.55); g.stroke();
    }
  }

  var PAINT = {};

  PAINT.bead = function (g, o) {
    var T = o.T, gr = g.createRadialGradient(-0.1, -0.12, 0.04, 0, 0, 1);
    gr.addColorStop(0, rgb(T, 0.42)); gr.addColorStop(0.42, rgb(T, 0.72)); gr.addColorStop(0.72, rgb(T, 1.1));
    gr.addColorStop(0.89, rgb(T, 1.9)); gr.addColorStop(1, rgb(T, 3.0, 0.82));
    circ(g, 0, 0, 1); g.fillStyle = gr; g.fill();
    g.save(); circ(g, 0, 0, 1); g.clip();
    var lg = g.createLinearGradient(0, -0.17, 0, 0.17);          // the threading hole
    lg.addColorStop(0, rgba(T, 0.3, 0)); lg.addColorStop(0.5, rgba(T, 0.2, 0.5)); lg.addColorStop(1, rgba(T, 0.3, 0));
    g.fillStyle = lg; g.fillRect(-1, -0.17, 2, 0.34);
    g.fillStyle = rgba(T, 2.8, 0.5);
    g.beginPath(); g.ellipse(0.85, 0, 0.05, 0.13, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(-0.85, 0, 0.05, 0.13, 0, 0, TAU); g.fill();
    g.lineCap = 'round';
    g.strokeStyle = rgba(T, 0.18, 0.5); g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0, 0.62, 0.4, 1.3); g.stroke();
    g.strokeStyle = rgba(T, 2.6, 0.22); g.lineWidth = 0.1; g.beginPath(); g.arc(0, 0, 0.74, 3.5, 4.6); g.stroke();
    g.restore();
    outline(g, function (g) { circ(g, 0, 0, 0.985); }, T, 0.55, 0.03);
  };

  PAINT.ring = function (g, o) {
    var T = o.T, ri = 0.4, gr = g.createRadialGradient(0, 0, ri, 0, 0, 1);
    gr.addColorStop(0, rgb(T, 2.8, 0.8)); gr.addColorStop(0.1, rgb(T, 1.5)); gr.addColorStop(0.36, rgb(T, 0.5));
    gr.addColorStop(0.62, rgb(T, 0.95)); gr.addColorStop(0.88, rgb(T, 1.8)); gr.addColorStop(1, rgb(T, 3.0, 0.82));
    g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.arc(0, 0, ri, 0, TAU, true); g.fillStyle = gr; g.fill();
    g.lineCap = 'round'; g.strokeStyle = rgba(T, 0.12, 0.55); g.lineWidth = 0.09;
    g.beginPath(); g.arc(0, 0, 0.64, 3.6, 4.9); g.stroke();
    g.beginPath(); g.arc(0, 0, 0.66, 0.6, 1.3); g.stroke();
    outline(g, function (g) { circ(g, 0, 0, 0.985); }, T, 0.55, 0.03);
    outline(g, function (g) { circ(g, 0, 0, ri + 0.012); }, T, 0.5, 0.03);
  };

  // ohajiki: flat disc of clear soda glass with a ribbon of colour inside
  PAINT.ohajiki = function (g, o) {
    var T = o.T, C = [0.84, 0.95, 0.92], gr = g.createRadialGradient(-0.08, -0.1, 0.05, 0, 0, 1);
    gr.addColorStop(0, rgb(C, 0.4)); gr.addColorStop(0.6, rgb(C, 1)); gr.addColorStop(0.88, rgb(C, 2.4)); gr.addColorStop(1, rgb(C, 5, 0.85));
    circ(g, 0, 0, 1); g.fillStyle = gr; g.fill();
    g.save(); circ(g, 0, 0, 0.93); g.clip();
    g.rotate(o.rnd() * TAU);
    var rib = function (w, a, d, x0, y0, x1, y1, x2, y2, x3, y3) {
      g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = rgba(T, d, a);
      g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x1, y1, x2, y2, x3, y3); g.stroke();
    };
    rib(0.3, 0.55, 0.9, -0.62, -0.3, -0.1, -0.75, 0.15, 0.7, 0.62, 0.22);
    rib(0.17, 0.9, 1.3, -0.62, -0.3, -0.1, -0.75, 0.15, 0.7, 0.62, 0.22);
    rib(0.12, 0.8, 1.1, -0.5, 0.42, -0.2, 0.2, -0.05, 0.5, 0.2, 0.7);
    rib(0.08, 0.7, 0.8, 0.1, -0.62, 0.4, -0.5, 0.55, -0.3, 0.6, -0.1);
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.1; g.beginPath(); g.arc(0, 0, 0.74, 0.5, 1.3); g.stroke();
    bubbles(g, C, o.rnd, 2, 0.6);
    g.restore();
    outline(g, function (g) { circ(g, 0, 0, 0.985); }, [0.3, 0.5, 0.48], 0.5, 0.035);
  };

  // faceted round stone
  PAINT.hexgem = function (g, o) {
    var T = o.T, n = 6, outer = polyPts(n, 0, 1), table = polyPts(n, PI / n, 0.5), k;
    var dA = [0.6, 1.6, 0.9, 2.0, 0.75, 1.35], dB = [1.3, 0.55, 1.75, 0.8, 1.5, 1.0];
    trace(g, outer, 0); g.fillStyle = rgb(T, 1); g.fill();
    for (k = 0; k < n; k++) {
      fillPoly(g, [outer[k], table[(k + n - 1) % n], table[k]], rgb(T, dA[k % 6]));
      fillPoly(g, [outer[k], outer[(k + 1) % n], table[k]], rgb(T, dB[k % 6]));
    }
    var lg = g.createLinearGradient(-0.4, -0.4, 0.4, 0.4); lg.addColorStop(0, rgb(T, 0.45)); lg.addColorStop(1, rgb(T, 0.95));
    fillPoly(g, table, lg);
    g.lineWidth = 0.022; g.strokeStyle = rgba(T, 0.12, 0.4); g.lineJoin = 'round';
    for (k = 0; k < n; k++) {
      g.beginPath(); g.moveTo(table[(k + n - 1) % n][0], table[(k + n - 1) % n][1]); g.lineTo(outer[k][0], outer[k][1]); g.lineTo(table[k][0], table[k][1]); g.stroke();
    }
    trace(g, table, 0); g.stroke();
    outline(g, function (g) { trace(g, outer, 0); }, T, 0.6, 0.035);
  };

  // flat cut shard with bevelled sides
  function shard(pts, round) {
    return function (g, o) {
      var T = o.T, n = pts.length, inner = scalePts(pts, 0.6), k, path = function (g) { trace(g, pts, round); };
      path(g); g.fillStyle = rgb(T, 1); g.fill();
      g.save(); path(g); g.clip();
      for (k = 0; k < n; k++) {
        var a = pts[k], b = pts[(k + 1) % n], mx = a[0] + b[0], my = a[1] + b[1], ang = Math.atan2(my, mx);
        fillPoly(g, [a, b, inner[(k + 1) % n], inner[k]], rgb(T, 1.2 + 0.8 * Math.cos(ang - 2.3)));
      }
      var lg = g.createLinearGradient(-0.5, -0.5, 0.5, 0.5); lg.addColorStop(0, rgb(T, 0.5)); lg.addColorStop(1, rgb(T, 0.92));
      fillPoly(g, inner, lg);
      g.lineWidth = 0.022; g.strokeStyle = rgba(T, 0.12, 0.42);
      for (k = 0; k < n; k++) { g.beginPath(); g.moveTo(pts[k][0], pts[k][1]); g.lineTo(inner[k][0], inner[k][1]); g.stroke(); }
      trace(g, inner, 0); g.stroke();
      bubbles(g, T, o.rnd, 2, 0.3);
      g.restore();
      outline(g, path, T, 0.6, 0.035);
    };
  }
  PAINT.tri = shard(polyPts(3, -PI / 2, 1), 0.1);
  PAINT.square = shard(polyPts(4, PI / 4, 1), 0.08);
  PAINT.diamond = shard([[0, -1], [0.62, 0], [0, 1], [-0.62, 0]], 0.07);

  // bugle bead: a little glass tube
  PAINT.rod = function (g, o) {
    var T = o.T, hw = 0.3, path = function (g) { rrect(g, -1, -hw, 2, hw * 2, hw * 0.5); };
    var lg = g.createLinearGradient(0, -hw, 0, hw);
    lg.addColorStop(0, rgb(T, 3, 0.82)); lg.addColorStop(0.16, rgb(T, 1.4)); lg.addColorStop(0.36, rgb(T, 0.55)); lg.addColorStop(0.5, rgb(T, 0.36));
    lg.addColorStop(0.64, rgb(T, 0.55)); lg.addColorStop(0.84, rgb(T, 1.4)); lg.addColorStop(1, rgb(T, 3, 0.82));
    path(g); g.fillStyle = lg; g.fill();
    g.save(); path(g); g.clip();
    g.strokeStyle = rgba(T, 2.2, 0.35); g.lineWidth = 0.02;
    g.beginPath(); g.moveTo(-1, -0.1); g.lineTo(1, -0.1); g.moveTo(-1, 0.1); g.lineTo(1, 0.1); g.stroke();
    var eg = g.createLinearGradient(-1, 0, 1, 0);
    eg.addColorStop(0, rgba(T, 3, 0.7)); eg.addColorStop(0.09, rgba(T, 3, 0)); eg.addColorStop(0.91, rgba(T, 3, 0)); eg.addColorStop(1, rgba(T, 3, 0.7));
    g.fillStyle = eg; g.fillRect(-1, -hw, 2, hw * 2);
    g.restore();
    outline(g, path, T, 0.6, 0.035);
  };

  // twisted candy cane of clear glass with a coloured spiral
  PAINT.candy = function (g, o) {
    var T = o.T, C = [0.95, 0.94, 0.9], hw = 0.31, path = function (g) { rrect(g, -1, -hw, 2, hw * 2, hw * 0.9); };
    path(g); g.fillStyle = rgb(C, 1); g.fill();
    g.save(); path(g); g.clip();
    g.fillStyle = rgb(T, 1.1);
    for (var k = -4; k < 5; k++) { g.beginPath(); var x = k * 0.44; g.moveTo(x, -hw); g.lineTo(x + 0.2, -hw); g.lineTo(x + 0.5, hw); g.lineTo(x + 0.3, hw); g.closePath(); g.fill(); }
    var lg = g.createLinearGradient(0, -hw, 0, hw);
    lg.addColorStop(0, 'rgba(60,20,30,0.55)'); lg.addColorStop(0.22, 'rgba(60,20,30,0.1)'); lg.addColorStop(0.42, 'rgba(255,255,255,0.35)');
    lg.addColorStop(0.6, 'rgba(60,20,30,0.02)'); lg.addColorStop(0.85, 'rgba(60,20,30,0.2)'); lg.addColorStop(1, 'rgba(60,20,30,0.6)');
    g.fillStyle = lg; g.fillRect(-1, -hw, 2, hw * 2);
    g.restore();
    outline(g, path, T, 0.55, 0.035);
  };

  PAINT.star = function (g, o) {
    var T = o.T, pts = [], k;
    for (k = 0; k < 10; k++) { var a = -PI / 2 + k * PI / 5, r = k % 2 ? 0.5 : 1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    var path = function (g) { trace(g, pts, 0.07); };
    path(g); g.fillStyle = rgb(T, 1); g.fill();
    g.save(); path(g); g.clip();
    for (k = 0; k < 10; k++) fillPoly(g, [[0, 0], pts[k], pts[(k + 1) % 10]], rgb(T, k % 2 ? 1.6 : 0.62));
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.5); gr.addColorStop(0, rgba(T, 0.2, 0.75)); gr.addColorStop(1, rgba(T, 0.2, 0));
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2);
    g.lineWidth = 0.02; g.strokeStyle = rgba(T, 0.1, 0.4);
    for (k = 0; k < 10; k += 2) { g.beginPath(); g.moveTo(0, 0); g.lineTo(pts[k][0], pts[k][1]); g.stroke(); }
    g.restore();
    outline(g, path, T, 0.6, 0.035);
  };

  PAINT.heart = function (g, o) {
    var T = o.T, path = function (g) {
      g.beginPath(); g.moveTo(0, 0.94);
      g.bezierCurveTo(-0.26, 0.68, -1.0, 0.26, -1.0, -0.3); g.bezierCurveTo(-1.0, -0.8, -0.44, -1.0, 0, -0.5);
      g.bezierCurveTo(0.44, -1.0, 1.0, -0.8, 1.0, -0.3); g.bezierCurveTo(1.0, 0.26, 0.26, 0.68, 0, 0.94); g.closePath();
    };
    path(g); g.fillStyle = rgb(T, 1.1); g.fill();
    g.save(); path(g); g.clip();
    var gr = g.createRadialGradient(-0.2, -0.2, 0.05, 0, -0.05, 0.95); gr.addColorStop(0, rgba(T, 0.3, 0.95)); gr.addColorStop(0.55, rgba(T, 0.6, 0.5)); gr.addColorStop(1, rgba(T, 0.8, 0));
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2);
    edgeDark(g, path, T, 0.17);
    g.lineCap = 'round'; g.strokeStyle = rgba(T, 0.1, 0.6); g.lineWidth = 0.12;
    g.beginPath(); g.arc(-0.48, -0.36, 0.3, 3.3, 4.6); g.stroke();
    g.lineWidth = 0.08; g.beginPath(); g.arc(0.5, -0.36, 0.3, 4.2, 5.0); g.stroke();
    bubbles(g, T, o.rnd, 2, 0.35);
    g.restore();
    outline(g, path, T, 0.6, 0.035);
  };

  PAINT.flower = function (g, o) {
    var T = o.T, T2 = o.T2 || [1, 0.82, 0.12], n = 5, k, a, x, y;
    for (k = 0; k < n; k++) {
      a = -PI / 2 + k * TAU / n; x = Math.cos(a) * 0.55; y = Math.sin(a) * 0.55;
      var gr = g.createRadialGradient(x * 1.1, y * 1.1, 0.03, x, y, 0.45);
      gr.addColorStop(0, rgb(T, 0.4)); gr.addColorStop(0.6, rgb(T, 0.95)); gr.addColorStop(0.9, rgb(T, 1.8)); gr.addColorStop(1, rgb(T, 2.8, 0.85));
      circ(g, x, y, 0.45); g.fillStyle = gr; g.fill();
      g.lineWidth = 0.03; g.strokeStyle = rgba(T, 3, 0.45); g.stroke();
    }
    var cg = g.createRadialGradient(-0.05, -0.06, 0.02, 0, 0, 0.3);
    cg.addColorStop(0, rgb(T2, 0.4)); cg.addColorStop(0.7, rgb(T2, 1.1)); cg.addColorStop(1, rgb(T2, 2.6, 0.85));
    circ(g, 0, 0, 0.3); g.fillStyle = cg; g.fill();
    g.lineWidth = 0.03; g.strokeStyle = rgba(T2, 3.4, 0.5); g.stroke();
  };

  PAINT.drop = function (g, o) {
    var T = o.T, path = function (g) {
      g.beginPath(); g.moveTo(0, -1); g.bezierCurveTo(0.22, -0.56, 0.7, -0.14, 0.7, 0.3);
      g.arc(0, 0.3, 0.7, 0, PI); g.bezierCurveTo(-0.7, -0.14, -0.22, -0.56, 0, -1); g.closePath();
    };
    var gr = g.createRadialGradient(-0.08, 0.2, 0.05, 0, 0.2, 1.05);
    gr.addColorStop(0, rgb(T, 0.42)); gr.addColorStop(0.45, rgb(T, 0.85)); gr.addColorStop(0.7, rgb(T, 1.3)); gr.addColorStop(1, rgb(T, 2.2));
    path(g); g.fillStyle = gr; g.fill();
    g.save(); path(g); g.clip();
    edgeDark(g, path, T, 0.13, [0.4, 0.26, 0.14]);
    g.lineCap = 'round'; g.strokeStyle = rgba(T, 0.15, 0.5); g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(0, -0.7); g.quadraticCurveTo(0.08, 0.1, 0, 0.8); g.stroke();
    g.lineWidth = 0.11; g.beginPath(); g.arc(0, 0.3, 0.47, 0.5, 1.4); g.stroke();
    g.restore();
    outline(g, path, T, 0.6, 0.035);
  };

  PAINT.moon = function (g, o) {
    var T = o.T, gr = g.createRadialGradient(-0.3, 0, 0.1, 0, 0, 1);
    gr.addColorStop(0, rgb(T, 0.5)); gr.addColorStop(0.6, rgb(T, 1.0)); gr.addColorStop(0.9, rgb(T, 1.8)); gr.addColorStop(1, rgb(T, 2.8, 0.85));
    circ(g, 0, 0, 1); g.fillStyle = gr; g.fill();
    outline(g, function (g) { circ(g, 0, 0, 0.985); }, T, 0.6, 0.035);
    g.globalCompositeOperation = 'destination-out'; circ(g, 0.5, 0, 0.82); g.fill();
    g.globalCompositeOperation = 'source-atop';
    g.lineWidth = 0.16; g.strokeStyle = rgba(T, 2.4, 0.3); circ(g, 0.5, 0, 0.84); g.stroke();
    g.lineWidth = 0.06; g.strokeStyle = rgba(T, 3.2, 0.6); circ(g, 0.5, 0, 0.83); g.stroke();
    g.lineCap = 'round'; g.lineWidth = 0.09; g.strokeStyle = rgba(T, 0.12, 0.55); g.beginPath(); g.arc(0, 0, 0.8, 2.3, 3.4); g.stroke();
    g.globalCompositeOperation = 'source-over';
  };

  // millefiori: a slice of fused cane with a flower inside
  PAINT.mille = function (g, o) {
    var T = o.T, T2 = o.T2, T3 = o.T3, C = [0.96, 0.95, 0.9], k, a;
    circ(g, 0, 0, 1); g.fillStyle = rgb(C, 1); g.fill();
    g.save(); circ(g, 0, 0, 1); g.clip();
    g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.arc(0, 0, 0.78, 0, TAU, true); g.fillStyle = rgb(T, 1.1); g.fill();
    for (k = 0; k < 7; k++) {
      a = k * TAU / 7; g.save(); g.rotate(a);
      g.beginPath(); g.ellipse(0.48, 0, 0.24, 0.13, 0, 0, TAU); g.fillStyle = rgb(T2, 1); g.fill();
      g.lineWidth = 0.02; g.strokeStyle = rgba(T2, 3, 0.5); g.stroke(); g.restore();
    }
    circ(g, 0, 0, 0.2); g.fillStyle = rgb(T3, 1.05); g.fill(); g.lineWidth = 0.02; g.strokeStyle = rgba(T3, 3, 0.5); g.stroke();
    g.lineWidth = 0.025; g.strokeStyle = rgba(T, 3, 0.5); circ(g, 0, 0, 0.78); g.stroke();
    var gr = g.createRadialGradient(-0.1, -0.1, 0.1, 0, 0, 1);
    gr.addColorStop(0, 'rgba(255,255,255,0.3)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(30,20,40,0.06)'); gr.addColorStop(1, 'rgba(30,20,40,0.5)');
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2);
    g.restore();
    outline(g, function (g) { circ(g, 0, 0, 0.985); }, T, 0.6, 0.035);
  };

  // tumbled sea glass: pale, soft, lies behind the grains
  PAINT.pebble = function (g, o) {
    var T = o.T, n = 7, pts = [], k;
    for (k = 0; k < n; k++) { var a = k * TAU / n + (o.rnd() - 0.5) * 0.4, r = 0.74 + o.rnd() * 0.26; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    var path = function (g) { trace(g, pts, 0.34); };
    var gr = g.createRadialGradient(-0.1, -0.1, 0.1, 0, 0, 1);
    gr.addColorStop(0, rgb(T, 0.55)); gr.addColorStop(0.7, rgb(T, 1.15)); gr.addColorStop(1, rgb(T, 2.4));
    path(g); g.fillStyle = gr; g.fill();
    g.save(); path(g); g.clip(); edgeDark(g, path, T, 0.12, [0.3, 0.18, 0.09]); g.restore();
    outline(g, path, T, 0.3, 0.03);
  };

  // how large each shape is drawn relative to its collision disc, and how it glints
  var SHAPE = {
    bead: [1.0, 1], ring: [1.0, 1], ohajiki: [1.0, 1], hexgem: [1.1, 2], tri: [1.36, 2], square: [1.2, 2],
    diamond: [1.3, 2], rod: [1.3, 2], candy: [1.3, 1], star: [1.3, 2], heart: [1.14, 1], flower: [1.12, 1],
    drop: [1.2, 1], moon: [1.18, 1], mille: [1.0, 1], pebble: [0.86, 0]
  };

  // kinds -> sprites sized for the current pixels-per-wheel-unit
  K.buildSprites = function (kinds, pxPerUnit) {
    kinds.forEach(function (kd) {
      var sh = SHAPE[kd.shape], R = kd.r * sh[0] * pxPerUnit, S = Math.ceil(R * 2 + 6);
      if (S % 2) S++;
      var c = mk(S, S), g = c.getContext('2d'), tints = kd.tint.split('|').map(hex);
      g.translate(S / 2, S / 2); g.scale(R, R);
      PAINT[kd.shape](g, { T: tints[0], T2: tints[1], T3: tints[2], rnd: K.rng(kd.seed) });
      kd.sprite = c; kd.half = S / 2; kd.glint = sh[1]; kd.drawR = R; kd.reach = kd.r * sh[0];
    });
    // light from the front catching the glass, composited with 'lighter':
    // a small crisp window highlight for round things, a sparkle for cut facets
    var G = 48, hi = mk(G * 2, G * 2), g1 = hi.getContext('2d');
    g1.translate(G, G); g1.rotate(-0.7); g1.scale(1, 0.58);
    var gr = g1.createRadialGradient(0, 0, 0, 0, 0, G);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.42, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g1.fillStyle = gr; g1.beginPath(); g1.arc(0, 0, G, 0, TAU); g1.fill();
    var sp = mk(G * 2, G * 2), g2 = sp.getContext('2d');
    g2.translate(G, G);
    var cg = g2.createRadialGradient(0, 0, 0, 0, 0, G * 0.5);
    cg.addColorStop(0, 'rgba(255,255,255,1)'); cg.addColorStop(0.3, 'rgba(255,255,255,0.6)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    g2.fillStyle = cg; g2.beginPath(); g2.arc(0, 0, G * 0.5, 0, TAU); g2.fill();
    g2.fillStyle = 'rgba(255,255,255,0.9)';
    for (var q = 0; q < 4; q++) {
      g2.rotate(Math.PI / 2); g2.beginPath(); g2.moveTo(0, -G * 0.07); g2.quadraticCurveTo(G * 0.3, 0, G * 0.98, 0); g2.quadraticCurveTo(G * 0.3, 0, 0, G * 0.07); g2.closePath(); g2.fill();
    }
    return { hi: hi, spark: sp, glintHalf: G };
  };
})();
