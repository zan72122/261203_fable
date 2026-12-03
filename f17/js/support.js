/* アサガオ — 支柱（まっすぐ1本 / あんどん / おうぎ）
   つるの巻きつく道すじ（ガイド）と、そのまわりの右巻きらせん（上から見て反時計回り） */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, cam = AG.cam;
  var TAU = U.TAU, PI = Math.PI;

  function v3(x, y, z) { return { x: x, y: y, z: z }; }
  function sub(a, b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
  function len(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }

  /* 折れ線をなめらかにして細かく区切る */
  function densify(poly, step, round) {
    var out = [], i;
    /* 角を丸める */
    var pts = [poly[0]];
    for (i = 1; i < poly.length - 1; i++) {
      var a = poly[i - 1], b = poly[i], c = poly[i + 1];
      var d1 = sub(a, b), d2 = sub(c, b), l1 = len(d1), l2 = len(d2), r = Math.min(round, l1 * 0.45, l2 * 0.45);
      var p1 = v3(b.x + d1.x / l1 * r, b.y + d1.y / l1 * r, b.z + d1.z / l1 * r);
      var p2 = v3(b.x + d2.x / l2 * r, b.y + d2.y / l2 * r, b.z + d2.z / l2 * r);
      for (var k = 0; k <= 6; k++) {
        var t = k / 6, it = 1 - t;
        pts.push(v3(it * it * p1.x + 2 * it * t * b.x + t * t * p2.x, it * it * p1.y + 2 * it * t * b.y + t * t * p2.y, it * it * p1.z + 2 * it * t * b.z + t * t * p2.z));
      }
    }
    pts.push(poly[poly.length - 1]);
    out.push(pts[0]);
    for (i = 1; i < pts.length; i++) {
      var p = pts[i - 1], q = pts[i], L = len(sub(q, p)), n = Math.max(1, Math.ceil(L / step));
      for (var j = 1; j <= n; j++) { var tt = j / n; out.push(v3(p.x + (q.x - p.x) * tt, p.y + (q.y - p.y) * tt, p.z + (q.z - p.z) * tt)); }
    }
    return out;
  }

  /* ガイドのまわりのらせん（弧長で引ける表） */
  function makeHelix(guide, r, pitch, phi0) {
    var n = guide.length, i, H = new Float32Array(n * 3), C = new Float32Array(n * 3), cum = new Float32Array(n), O = new Float32Array(n * 3);
    var T = [], N, B, gl = 0;
    for (i = 0; i < n; i++) {
      var a = guide[Math.max(0, i - 1)], b = guide[Math.min(n - 1, i + 1)];
      var t = sub(b, a); var l = len(t) || 1; T.push(v3(t.x / l, t.y / l, t.z / l));
    }
    /* はじめの法線：手前向き（z+）を接線に直交化 */
    N = v3(0, 0, 1);
    var d = U.dot3(N, T[0]); N = U.norm3(v3(N.x - T[0].x * d, N.y - T[0].y * d, N.z - T[0].z * d));
    var phi = phi0;
    for (i = 0; i < n; i++) {
      if (i > 0) {
        var dd = U.dot3(N, T[i]); N = U.norm3(v3(N.x - T[i].x * dd, N.y - T[i].y * dd, N.z - T[i].z * dd));
        var seg = len(sub(guide[i], guide[i - 1])); gl += seg; phi += TAU * seg / pitch;
      }
      B = U.cross3(T[i], N);
      var c = Math.cos(phi), s = Math.sin(phi);
      var ox = N.x * c + B.x * s, oy = N.y * c + B.y * s, oz = N.z * c + B.z * s;
      H[i * 3] = guide[i].x + ox * r; H[i * 3 + 1] = guide[i].y + oy * r; H[i * 3 + 2] = guide[i].z + oz * r;
      O[i * 3] = ox; O[i * 3 + 1] = oy; O[i * 3 + 2] = oz;
      C[i * 3] = guide[i].x; C[i * 3 + 1] = guide[i].y; C[i * 3 + 2] = guide[i].z;
      if (i > 0) { var dx = H[i * 3] - H[i * 3 - 3], dy = H[i * 3 + 1] - H[i * 3 - 2], dz = H[i * 3 + 2] - H[i * 3 - 1]; cum[i] = cum[i - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz); }
    }
    return { H: H, C: C, O: O, cum: cum, n: n, total: cum[n - 1] };
  }
  /* 弧長 s の位置・中心・外向き */
  function helixAt(hx, s, out) {
    var cum = hx.cum, n = hx.n;
    if (s <= 0) s = 0; if (s >= hx.total) s = hx.total - 1e-4;
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] < s) lo = mid; else hi = mid; }
    var t = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]);
    var H = hx.H, C = hx.C, i0 = lo * 3, i1 = hi * 3;
    out.x = H[i0] + (H[i1] - H[i0]) * t; out.y = H[i0 + 1] + (H[i1 + 1] - H[i0 + 1]) * t; out.z = H[i0 + 2] + (H[i1 + 2] - H[i0 + 2]) * t;
    out.cx = C[i0] + (C[i1] - C[i0]) * t; out.cy = C[i0 + 1] + (C[i1 + 1] - C[i0 + 1]) * t; out.cz = C[i0 + 2] + (C[i1 + 2] - C[i0 + 2]) * t;
    out.tx = H[i1] - H[i0]; out.ty = H[i1 + 1] - H[i0 + 1]; out.tz = H[i1 + 2] - H[i0 + 2];
    var tl = Math.sqrt(out.tx * out.tx + out.ty * out.ty + out.tz * out.tz) || 1; out.tx /= tl; out.ty /= tl; out.tz /= tl;
    return out;
  }

  var GREEN = { base: [62, 118, 64], hi: [150, 200, 140], dark: [28, 60, 34] };
  var BAMBOO = { base: [190, 160, 96], hi: [240, 222, 170], dark: [120, 92, 50] };

  /* 支柱の種類ごとの組み立て */
  var TYPES = AG.SUPPORT_TYPES = ['pole', 'lantern', 'fan'];

  AG.Support = function (type) {
    this.type = type; this.pieces = []; this.guides = []; this.ins = 0; this.drop = 0;
    this.build();
  };
  var SP = AG.Support.prototype;

  SP.addRod = function (a, b, r, mat, step) {
    var L = len(sub(b, a)), n = Math.max(1, Math.round(L / (step || 6)));
    for (var i = 0; i < n; i++) {
      var t0 = i / n, t1 = (i + 1) / n;
      this.pieces.push({ a: v3(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, a.z + (b.z - a.z) * t0),
        b: v3(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1, a.z + (b.z - a.z) * t1), r: r, m: mat, cap: i === n - 1 && mat !== 'ring', node: mat === 'bamboo' ? (i % 4 === 3) : false });
    }
  };
  SP.addRing = function (cx, cz, y, R, r, n) {
    for (var i = 0; i < n; i++) {
      var a0 = i / n * TAU, a1 = (i + 1) / n * TAU;
      this.pieces.push({ a: v3(cx + R * Math.sin(a0), y, cz + R * Math.cos(a0)), b: v3(cx + R * Math.sin(a1), y, cz + R * Math.cos(a1)), r: r, m: 'ring' });
    }
  };

  SP.build = function () {
    var soilY = AG.pot.soilY, bot = AG.pot.yBot + 3, i;
    var seedZ = AG.SEED_Z;
    if (this.type === 'pole') {
      var px = 1.3, pz = seedZ - 2.6, top = 112;
      this.addRod(v3(px, bot, pz), v3(px, top, pz), 0.55, 'green', 5);
      this.height = top; this.width = 30;
      this.guides.push({ poly: [v3(px, soilY + 4, pz), v3(px, top - 2, pz)], r: 0.8, pitch: 9.5, capY: 7 });
    } else if (this.type === 'lantern') {
      var R = 11.2, rings = [38, 74], top2 = 80, angs = [20, 110, 200, 290];
      for (i = 0; i < 4; i++) {
        var a = angs[i] * PI / 180;
        this.addRod(v3(R * Math.sin(a), bot, R * Math.cos(a)), v3(R * Math.sin(a), top2, R * Math.cos(a)), 0.42, 'green', 6);
      }
      for (i = 0; i < rings.length; i++) this.addRing(0, 0, rings[i], R, 0.3, 28);
      this.height = top2; this.width = 34;
      /* 柱をのぼり → 輪をまわり → 次の柱 … （上から見て反時計回り） */
      var poly = [], p = function (deg, y) { var aa = deg * PI / 180; poly.push(v3(R * Math.sin(aa), y, R * Math.cos(aa))); };
      p(20, soilY + 4); p(20, rings[0]);
      for (var dg = 50; dg <= 200; dg += 30) p(dg, rings[0]);
      p(200, rings[1]);
      for (dg = 230; dg <= 560; dg += 30) p(dg, rings[1]);
      this.guides.push({ poly: poly, r: 0.62, pitch: 8, capY: 7, round: 3 });
    } else {
      /* おうぎ形（竹） */
      var bx = 0, bz = seedZ - 2.4, by = soilY - 2, Lr = 104, deg2 = [-40, -20, 0, 20, 40];
      this.rods = [];
      for (i = 0; i < 5; i++) {
        var ang = deg2[i] * PI / 180, tip = v3(bx + Math.sin(ang) * Lr, by + Math.cos(ang) * Lr, bz);
        this.addRod(v3(bx + Math.sin(ang) * 1.5, bot, bz), tip, 0.45, 'bamboo', 6);
        this.rods.push({ ang: ang, tip: tip });
      }
      var arcs = [46, 88];
      for (var k = 0; k < arcs.length; k++) {
        for (i = 0; i < 16; i++) {
          var t0 = -40 + 80 * i / 16, t1 = -40 + 80 * (i + 1) / 16, ra = arcs[k];
          this.pieces.push({ a: v3(bx + Math.sin(t0 * PI / 180) * ra, by + Math.cos(t0 * PI / 180) * ra, bz - 0.6), b: v3(bx + Math.sin(t1 * PI / 180) * ra, by + Math.cos(t1 * PI / 180) * ra, bz - 0.6), r: 0.3, m: 'bamboo' });
        }
      }
      this.height = by + Lr; this.width = 150;
      var order = [2, 0, 4, 1, 3];
      for (i = 0; i < 5; i++) {
        var rd = this.rods[order[i]], an = rd.ang, s0 = 6 + Math.abs(Math.sin(an)) * 4;
        this.guides.push({ poly: [v3(bx + Math.sin(an) * s0 * 1.6, by + Math.cos(an) * s0 * 1.6 + 4, bz), v3(bx + Math.sin(an) * (Lr - 3), by + Math.cos(an) * (Lr - 3), bz)], r: 0.75, pitch: 9, capY: 8 });
      }
    }
    for (i = 0; i < this.guides.length; i++) {
      var gd = this.guides[i];
      gd.pts = densify(gd.poly, 0.5, gd.round || 2);
    }
  };

  /* つるの位置に合わせて、らせんの出発角を決める */
  SP.helixFor = function (gi, near) {
    var gd = this.guides[gi], g0 = gd.pts[0];
    var dx = near.x - g0.x, dz = near.z - g0.z;
    var phi0 = Math.atan2(dx, dz);
    return makeHelix(gd.pts, gd.r, gd.pitch, phi0);
  };
  AG.helixAt = helixAt;

  /* 描く：細かい部品ごとに奥行きを持たせ、植物と並べて描く */
  SP.collect = function (items) {
    var drop = (1 - U.easeOut(this.ins)) * 70;
    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      var my = (p.a.y + p.b.y) * 0.5 + drop, mz = (p.a.z + p.b.z) * 0.5;
      items.push({ d: cam.depth(my, mz), k: 1, o: this, i: i });
    }
  };
  SP.drawPiece = function (ctx, i) {
    var p = this.pieces[i], s = cam.s, drop = (1 - U.easeOut(this.ins)) * 70;
    var ay = p.a.y + drop, by = p.b.y + drop;
    var soil = AG.pot.soilY;
    if (Math.max(ay, by) < soil - 0.2 && p.m !== 'ring') return;
    if (ay < soil) ay = soil; if (by < soil) by = soil;
    var x0 = cam.px(p.a.x, p.a.z) + AG.pot.slideX(), y0 = cam.py(ay, p.a.z), x1 = cam.px(p.b.x, p.b.z) + AG.pot.slideX(), y1 = cam.py(by, p.b.z);
    var mat = p.m === 'bamboo' ? BAMBOO : GREEN, w = Math.max(1.2, p.r * 2 * s);
    var dx = x1 - x0, dy = y1 - y0, dl = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / dl, ny = dx / dl;
    /* 光の側へずらしたハイライト */
    var L = AG.light.L, side = (nx * L.x - ny * L.y) > 0 ? 1 : -1;
    var lit = 0.55 + 0.45 * AG.light.amount;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = U.rgb(U.mul(mat.dark, lit)); ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0 - dx / dl * 0.5, y0 - dy / dl * 0.5); ctx.lineTo(x1 + dx / dl * 0.5, y1 + dy / dl * 0.5); ctx.stroke();
    ctx.strokeStyle = U.rgb(U.mul(mat.base, lit)); ctx.lineWidth = w * 0.62;
    ctx.beginPath(); ctx.moveTo(x0 + nx * side * w * 0.12, y0 + ny * side * w * 0.12); ctx.lineTo(x1 + nx * side * w * 0.12, y1 + ny * side * w * 0.12); ctx.stroke();
    if (w > 2.5) {
      ctx.strokeStyle = U.rgb(U.mul(mat.hi, lit), 0.85); ctx.lineWidth = w * 0.18;
      ctx.beginPath(); ctx.moveTo(x0 + nx * side * w * 0.26, y0 + ny * side * w * 0.26); ctx.lineTo(x1 + nx * side * w * 0.26, y1 + ny * side * w * 0.26); ctx.stroke();
    }
    if (p.node && w > 2) {
      ctx.strokeStyle = U.rgb(U.mul(mat.dark, lit * 0.9)); ctx.lineWidth = Math.max(1, w * 0.2);
      ctx.beginPath(); ctx.moveTo(x1 - nx * w * 0.55, y1 - ny * w * 0.55); ctx.lineTo(x1 + nx * w * 0.55, y1 + ny * w * 0.55); ctx.stroke();
    }
    if (p.cap && p.m === 'green') {
      ctx.fillStyle = U.rgb(U.mul([40, 90, 44], lit));
      ctx.beginPath(); ctx.arc(x1, y1, w * 0.62, 0, TAU); ctx.fill();
    }
  };

  /* 選ぶ画面に出す小さな絵 */
  AG.drawSupportIcon = function (ctx, type, cx, cy, h, t) {
    var sc = h / 120;
    ctx.save(); ctx.translate(cx, cy); ctx.lineCap = 'round';
    var rod = function (x0, y0, x1, y1, w, col, hi) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = hi; ctx.lineWidth = w * 0.3; ctx.beginPath(); ctx.moveTo(x0 - w * 0.2, y0); ctx.lineTo(x1 - w * 0.2, y1); ctx.stroke();
    };
    if (type === 'pole') {
      rod(0, 0, 0, -118 * sc, 5 * sc + 1.5, 'rgb(56,110,60)', 'rgba(170,220,160,0.8)');
      ctx.fillStyle = 'rgb(40,90,44)'; ctx.beginPath(); ctx.arc(0, -118 * sc, 3.5 * sc + 1, 0, TAU); ctx.fill();
    } else if (type === 'lantern') {
      var R = 26 * sc, i;
      ctx.strokeStyle = 'rgb(56,110,60)'; ctx.lineWidth = 2.5 * sc + 1;
      for (i = 0; i < 2; i++) { ctx.beginPath(); ctx.ellipse(0, (-50 - i * 40) * sc, R, R * 0.28, 0, 0, TAU); ctx.stroke(); }
      var xs = [-R * 0.94, -R * 0.34, R * 0.34, R * 0.94];
      for (i = 0; i < 4; i++) rod(xs[i], 0, xs[i], -100 * sc, 3.5 * sc + 1, 'rgb(56,110,60)', 'rgba(170,220,160,0.8)');
    } else {
      var deg = [-40, -20, 0, 20, 40];
      for (var k = 0; k < 5; k++) { var a = deg[k] * PI / 180; rod(Math.sin(a) * 4 * sc, 0, Math.sin(a) * 110 * sc, -Math.cos(a) * 110 * sc, 4 * sc + 1, 'rgb(186,154,90)', 'rgba(250,236,190,0.8)'); }
      ctx.strokeStyle = 'rgb(176,144,84)'; ctx.lineWidth = 2.5 * sc + 1;
      ctx.beginPath(); ctx.arc(0, 0, 50 * sc, -PI / 2 - 0.7, -PI / 2 + 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 92 * sc, -PI / 2 - 0.7, -PI / 2 + 0.7); ctx.stroke();
    }
    ctx.restore();
  };
})(window);
