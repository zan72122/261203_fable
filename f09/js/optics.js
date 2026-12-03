/* f09 まんげきょう — optics. Every tube here is a real mirror arrangement:
   three mirrors in an equilateral (60-60-60), right isosceles (45-45-90) or
   30-60-90 prism, four mirrors in a square, or two mirrors hinged at 360/n
   degrees. Three and four mirror tubes tile the plane (these are the only
   triangles that can); two mirrors give one round mandala of n images.
   The virtual images lie in the plane of the object cell, so each tile is the
   cell mirrored once per bounce, and every bounce costs a little light.       */
(function () {
  'use strict';
  var K = window.K = window.K || {};
  var TAU = Math.PI * 2, SQ3 = Math.sqrt(3);
  var RING = 3.05, VIEW_C = 0.27, VIEW_Y = 0.76, W_APEX = 0.6, W_R = 0.4;
  K.RING = RING;

  // geometry of the opening the mirrors leave, in the source canvas
  K.tubeGeom = function (L, tube) {
    var type = tube.type, Rf = L.Rf, pad = 2, k, V, vy = VIEW_Y, mirrors, joints, wedge = null, i;
    if (type === 'w2') {
      var n = tube.n || 6, al = TAU / n;
      k = Rf / W_R; vy = W_APEX;
      V = [[0, 0], [W_R * Math.cos(Math.PI / 2 - al / 2), W_R * Math.sin(Math.PI / 2 - al / 2)],
           [W_R * Math.cos(Math.PI / 2 + al / 2), W_R * Math.sin(Math.PI / 2 + al / 2)]];
      mirrors = [[0, 1], [0, 2]]; joints = [0]; wedge = { n: n, al: al };
    } else {
      k = Rf / (RING * VIEW_C);
      if (type === 'tri45') { var hy = 0.615, h = hy / 2; V = [[0, -2 * h / 3], [-hy / 2, h / 3], [hy / 2, h / 3]]; }
      else if (type === 'tri30') { var a = 0.331, b = 0.573; V = [[-b / 3, -2 * a / 3], [-b / 3, a / 3], [2 * b / 3, a / 3]]; }
      else if (type === 'sq') { var q = 0.16; V = [[-q, -q], [q, -q], [q, q], [-q, q]]; }
      else { var R = VIEW_C; V = [[0, -R], [-R * SQ3 / 2, R / 2], [R * SQ3 / 2, R / 2]]; type = 'tri60'; }
      mirrors = []; joints = [];
      for (i = 0; i < V.length; i++) { mirrors.push([i, (i + 1) % V.length]); joints.push(i); }
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    V.forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    if (wedge) maxY = W_R;                                    // the arc bulges below its chord
    var ox = pad - minX * k, oy = pad - minY * k;
    var G = {
      type: type, n: wedge ? wedge.n : 0, k: k, vx: 0, vy: vy, ox: ox, oy: oy, pad: pad,
      w: Math.ceil((maxX - minX) * k) + pad * 2, h: Math.ceil((maxY - minY) * k) + pad * 2,
      V: V.map(function (p) { return [ox + p[0] * k, oy + p[1] * k]; }), mirrors: mirrors, joints: joints, wedge: wedge,
      Rw: wedge ? W_R * k : 0, refl: wedge ? 0.92 : 0.9
    };
    G.clip = function (g) {
      var v = G.V;
      g.beginPath();
      if (wedge) { g.moveTo(v[0][0], v[0][1]); g.arc(v[0][0], v[0][1], G.Rw, Math.PI / 2 - wedge.al / 2, Math.PI / 2 + wedge.al / 2); }
      else { g.moveTo(v[0][0], v[0][1]); for (var j = 1; j < v.length; j++) g.lineTo(v[j][0], v[j][1]); }
      g.closePath();
    };
    G.inside = function (x, y, tol) {
      var v = G.V, j;
      if (wedge) {
        var dx = x - v[0][0], dy = y - v[0][1], r = Math.hypot(dx, dy);
        if (r > G.Rw + tol) return false; if (r < tol) return true;
        var a = Math.atan2(dy, dx) - Math.PI / 2, e = tol / r;
        return Math.abs(a) <= wedge.al / 2 + e;
      }
      for (j = 0; j < v.length; j++) {
        var p = v[j], q = v[(j + 1) % v.length], ex = q[0] - p[0], ey = q[1] - p[1], l = Math.hypot(ex, ey);
        if (G.orient * (ex * (y - p[1]) - ey * (x - p[0])) / l < -tol) return false;
      }
      return true;
    };
    (function () {                                            // which way round the vertices go
      var v = G.V, mx = 0, my = 0; v.forEach(function (p) { mx += p[0] / v.length; my += p[1] / v.length; });
      G.orient = ((v[1][0] - v[0][0]) * (my - v[0][1]) - (v[1][1] - v[0][1]) * (mx - v[0][0])) >= 0 ? 1 : -1;
    })();
    // world point -> source canvas
    G.toSrc = function (x, y) { return [ox + (x - G.vx) * k, oy + (y - G.vy) * k]; };
    G.toWorld = function (sx, sy) { return [G.vx + (sx - ox) / k, G.vy + (sy - oy) / k]; };
    return G;
  };

  function inv(m) {
    var det = m[0] * m[3] - m[1] * m[2];
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
  }

  // breadth-first unfolding of the mirrors; depth = number of reflections
  K.buildTiles = function (L, G) {
    var cx = L.cx, cy = L.cy, tiles = [], seen = {}, limit = L.Rf * 0.975, nv = G.V.length;
    function segDist(p, q) {
      var vx = q[0] - p[0], vy = q[1] - p[1], t = ((cx - p[0]) * vx + (cy - p[1]) * vy) / (vx * vx + vy * vy);
      t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(p[0] + vx * t - cx, p[1] + vy * t - cy);
    }
    function ap(m, p) { return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; }
    function add(m, depth) {
      var v = G.V.map(function (p) { return ap(m, p); }), gx = 0, gy = 0, j;
      for (j = 0; j < nv; j++) { gx += v[j][0] / nv; gy += v[j][1] / nv; }
      var key = Math.round(gx) + ',' + Math.round(gy);
      if (seen[key]) return null;
      if (depth > 0 && !G.wedge) {
        var dmin = Infinity;
        for (j = 0; j < nv; j++) dmin = Math.min(dmin, segDist(v[j], v[(j + 1) % nv]));
        if (dmin > limit) return null;
      }
      seen[key] = 1;
      var t = { m: m, inv: inv(m), depth: depth, v: v, alpha: Math.pow(G.refl, depth) };
      tiles.push(t); return t;
    }
    function reflect(m, p, q) {
      var ux = q[0] - p[0], uy = q[1] - p[1], l = Math.hypot(ux, uy); ux /= l; uy /= l;
      var r00 = 2 * ux * ux - 1, r01 = 2 * ux * uy, r11 = 2 * uy * uy - 1;
      var tx = m[4] - p[0], ty = m[5] - p[1];
      return [r00 * m[0] + r01 * m[1], r01 * m[0] + r11 * m[1], r00 * m[2] + r01 * m[3], r01 * m[2] + r11 * m[3],
              r00 * tx + r01 * ty + p[0], r01 * tx + r11 * ty + p[1]];
    }
    var first = add([1, 0, 0, 1, Math.round(cx - G.ox), Math.round(cy - G.oy)], 0);
    var queue = [first], qi = 0;
    while (qi < queue.length && tiles.length < 400) {
      var t = queue[qi++];
      for (var e = 0; e < G.mirrors.length; e++) {
        var mi = G.mirrors[e], nt = add(reflect(t.m, t.v[mi[0]], t.v[mi[1]]), t.depth + 1);
        if (nt) queue.push(nt);
      }
    }
    return tiles;
  };

  // which point of the source a finger on the screen is touching (through every mirror)
  K.tileAt = function (tiles, G, px, py) {
    var best = null;
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i], m = t.inv, sx = m[0] * px + m[2] * py + m[4], sy = m[1] * px + m[3] * py + m[5];
      if (G.inside(sx, sy, 1.5) && (!best || t.depth < best.depth)) best = { sx: sx, sy: sy, depth: t.depth, tile: t };
    }
    return best;
  };

  // everything that never changes: mirror seams, the joints between mirrors seen
  // in perspective, the soft edge of the eye hole, the dark inside of the tube
  K.buildOverlay = function (L, tiles, G) {
    var c = K.mk(L.W, L.H), g = c.getContext('2d'), u = L.u, cx = L.cx, cy = L.cy, Rf = L.Rf;
    var edges = {}, verts = {}, seams = [];
    tiles.forEach(function (t) {
      G.mirrors.forEach(function (mi) {
        var p = t.v[mi[0]], q = t.v[mi[1]];
        var k1 = Math.round(p[0]) + ',' + Math.round(p[1]), k2 = Math.round(q[0]) + ',' + Math.round(q[1]);
        edges[k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1] = [p, q, t.depth];
      });
      G.joints.forEach(function (j) { var p = t.v[j]; verts[Math.round(p[0]) + ',' + Math.round(p[1])] = p; });
    });
    g.lineCap = 'round';
    // where each mirror meets the cell (and every reflection of that line)
    Object.keys(edges).forEach(function (k) {
      var e = edges[k];
      seams.push(e);
      g.strokeStyle = 'rgba(10,6,4,' + (0.22 + 0.04 * Math.min(4, e[2])) + ')'; g.lineWidth = (1.0 + 0.25 * Math.min(4, e[2])) * u;
      g.beginPath(); g.moveTo(e[0][0], e[0][1]); g.lineTo(e[1][0], e[1][1]); g.stroke();
      g.strokeStyle = 'rgba(255,250,240,0.07)'; g.lineWidth = 0.6 * u;
      g.beginPath(); g.moveTo(e[0][0] + 0.9 * u, e[0][1] + 0.9 * u); g.lineTo(e[1][0] + 0.9 * u, e[1][1] + 0.9 * u); g.stroke();
    });
    // the joints between mirrors run towards the eye: in perspective each one is a
    // ray leaving its lattice point straight away from the centre of view
    var cl = Rf / RING;
    Object.keys(verts).forEach(function (k) {
      var p = verts[k], dx = p[0] - cx, dy = p[1] - cy, d = Math.hypot(dx, dy);
      if (d < 1 || d > Rf) return;
      var len = Math.min(Rf * 1.02 - d, cl * 1.7); if (len <= 0) return;
      var ux = dx / d, uy = dy / d, a0 = d < cl * 1.1 ? 0.24 : 0.12;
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
    c.seams = seams;
    return c;
  };

  /* ---------------- the light at the far end of the tube ---------------- */
  function hx(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixHex(a, b, t) { var A = hx(a), B = hx(b); return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(A[i] + (B[i] - A[i]) * t); }).join(',') + ')'; }
  // [altitude of the sun, top colour, bottom colour, darkness, lanterns] morning and evening
  var AM = [[-12, '#3a4274', '#232850', 0.85, 1], [-6, '#56609c', '#8a6ca4', 0.6, 0.6], [0, '#ffc9a0', '#ffaab0', 0.28, 0.12],
            [8, '#fff1d6', '#ffe2bc', 0.08, 0], [18, '#fffefa', '#fff5e2', 0, 0]];
  var PM = [[-12, '#3a4274', '#232850', 0.85, 1], [-6, '#56609c', '#8a6ca4', 0.6, 0.6], [0, '#ffae6a', '#ff7c5c', 0.3, 0.15],
            [8, '#ffe0a8', '#ffc488', 0.12, 0], [18, '#fffefa', '#fff5e2', 0, 0]];
  var LANTERNS = K.LIGHTS.lantern.spots;

  K.autoLight = function (sun) {
    var F = sun.am ? AM : PM, a = sun.alt, i = 0;
    if (a <= F[0][0]) i = 0; else if (a >= F[F.length - 1][0]) i = F.length - 2; else while (i < F.length - 2 && a > F[i + 1][0]) i++;
    var f0 = F[i], f1 = F[i + 1], t = Math.max(0, Math.min(1, (a - f0[0]) / (f1[0] - f0[0])));
    var sa = f0[4] + (f1[4] - f0[4]) * t;
    return { top: mixHex(f0[1], f1[1], t), bot: mixHex(f0[2], f1[2], t), dark: f0[3] + (f1[3] - f0[3]) * t,
             spots: sa > 0.02 ? LANTERNS.map(function (s) { return [s[0], s[1], s[2], s[3], s[4] * sa]; }) : null,
             hi: Math.max(0, 1 - (f0[3] + (f1[3] - f0[3]) * t) * 3), auto: true };
  };

  K.lightSpec = function (sel, sun, winImgs) {
    if (sel && sel.indexOf('win:') === 0) { var im = winImgs && winImgs[+sel.slice(4)]; if (im) return { img: im, dark: 0.18 }; sel = 'auto'; }
    if (!sel || sel === 'auto' || !K.LIGHTS[sel]) return K.autoLight(sun);
    var L = K.LIGHTS[sel];
    return { top: L.top, bot: L.bot, dark: L.dark, spots: L.spots, rainbow: L.rainbow, anim: L.anim, hi: L.dark < 0.3 ? 0.6 : 0 };
  };

  K.buildBacklight = function (w, h, spec) {
    var c = K.mk(w, h), g = c.getContext('2d'), M = Math.max(w, h);
    spec = spec || { top: '#fffefa', bot: '#fff5e2', hi: 1 };
    if (spec.img) {                                   // a stained glass window of the child's own patterns
      var s = 0.25, sm = K.mk(Math.max(2, w * s), Math.max(2, h * s)), sg = sm.getContext('2d');
      var iw = spec.img.width, ih = spec.img.height, sc = Math.max(sm.width / iw, sm.height / ih) * 1.15;
      sg.drawImage(spec.img, (sm.width - iw * sc) / 2, (sm.height - ih * sc) / 2, iw * sc, ih * sc);
      g.imageSmoothingEnabled = true; g.drawImage(sm, 0, 0, w, h);
      g.fillStyle = 'rgba(255,252,244,0.38)'; g.fillRect(0, 0, w, h);
      return c;
    }
    if (spec.rainbow) {                               // light through a prism: the spectrum
      g.fillStyle = '#fffefa'; g.fillRect(0, 0, w, h);
      var rg = g.createLinearGradient(0, h, w, 0);
      ['#ff5a5a', '#ffa03a', '#ffe84a', '#5ad85a', '#4ac0ff', '#5a6aff', '#c05aff'].forEach(function (col, i) { rg.addColorStop(i / 6, col); });
      g.globalAlpha = 0.5; g.fillStyle = rg; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
      var wg = g.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.45, M * 0.6);
      wg.addColorStop(0, 'rgba(255,255,255,0.55)'); wg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = wg; g.fillRect(0, 0, w, h);
      return c;
    }
    var lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, spec.top); lg.addColorStop(1, spec.bot);
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    if (spec.hi > 0) {
      var hg = g.createRadialGradient(w * 0.5, h * 0.3, 0, w * 0.5, h * 0.45, w * 0.7);
      hg.addColorStop(0, 'rgba(255,255,255,' + (0.9 * spec.hi).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hg; g.fillRect(0, 0, w, h);
    }
    if (spec.spots) spec.spots.forEach(function (s) {      // lanterns far beyond the end glass
      var A = hx(s[3]), sg = g.createRadialGradient(s[0] * w, s[1] * h, 0, s[0] * w, s[1] * h, s[2] * M);
      sg.addColorStop(0, 'rgba(' + A.join(',') + ',' + s[4].toFixed(3) + ')');
      sg.addColorStop(0.45, 'rgba(' + A.join(',') + ',' + (s[4] * 0.55).toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(' + A.join(',') + ',0)');
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
    });
    return c;
  };

  // lights that move: a candle flame breathing, sunlight through water
  var caus = null;
  K.lightAnim = function (g, spec, t, w, h) {
    if (!spec || !spec.anim) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    if (spec.anim === 'candle') {
      var f = 0.16 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1) + 0.03 * Math.sin(t * 23.7);
      var cg = g.createRadialGradient(w * 0.5, h * (0.55 + 0.01 * Math.sin(t * 5)), 0, w * 0.5, h * 0.55, Math.max(w, h) * 0.55);
      cg.addColorStop(0, 'rgba(255,190,110,' + f.toFixed(3) + ')'); cg.addColorStop(1, 'rgba(255,150,80,0)');
      g.fillStyle = cg; g.fillRect(0, 0, w, h);
    } else if (spec.anim === 'water') {
      if (!caus || caus.w !== w || caus.h !== h) {
        caus = K.mk(w, h * 2); caus.w = w; caus.h = h; var cgx = caus.getContext('2d'), rr = K.rng(77);
        cgx.lineCap = 'round';
        for (var i = 0; i < 26; i++) {
          var y0 = rr() * h * 2, amp = 0.03 * w + rr() * 0.05 * w, ph = rr() * TAU;
          cgx.strokeStyle = 'rgba(255,255,255,' + (0.25 + rr() * 0.3).toFixed(2) + ')'; cgx.lineWidth = 2 + rr() * Math.max(3, w * 0.012);
          cgx.beginPath();
          for (var x = 0; x <= w; x += w / 24) { var yy = y0 + Math.sin(x / w * TAU * 1.5 + ph) * amp; if (x === 0) cgx.moveTo(x, yy); else cgx.lineTo(x, yy); }
          cgx.stroke();
        }
      }
      var off = (t * h * 0.07) % h;
      g.globalAlpha = 0.5; g.drawImage(caus, 0, -h + off); g.globalAlpha = 0.3; g.drawImage(caus, 0, -off * 0.6);
    }
    g.restore();
  };
  K.SQ3 = SQ3;
})();
