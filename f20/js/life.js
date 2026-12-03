/* 干潮と満潮 — 干潟の上のもの：沖へ並ぶ古い杭、つながれた小舟、シギの群れ、サギ、カモメ
   どれも世界の座標に置き、遠い順に描く。水の中の部分は水の色に沈め、水や濡れた砂には映り込みを描く。 */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, T = TD.ter, SUN = TD.SUN;
  var sstep = U.sstep, P = {}, P2 = {}, P3 = {};

  function groundH(x, z) { T.chanRow(z); return T.height(x, z, 0.08, 0.08); }
  /* その場所の水面（海か水たまり）。なければ -99 */
  function waterAt(x, z, L) {
    var Gd = TD.water.G; if (!Gd) return -99;
    cam.P(x, 0, z, P3);
    var c = (P3.x * Gd.ws) | 0, r = ((P3.y - Gd.y0) * Gd.ws) | 0;
    if (c < 0 || r < 0 || c >= Gd.bw || r >= Gd.bh) return -99;
    var i = r * Gd.bw + c, top = Gd.top[i], h = Gd.h[i];
    if (L > Gd.tops[i]) return L;
    if (top > h + 0.003) return top;
    return -99;
  }
  /* 影の向き（地面の上、太陽と反対） */
  var shX = -SUN.x / SUN.y, shZ = -SUN.z / SUN.y;

  /* ---------- 杭 ---------- */
  var posts = [];
  (function () {
    var r = U.rng(31);
    for (var i = 0; i < 9; i++) {
      var z = 19 + i * 10.5 + r() * 2, x = 7.5 + (z - 19) * 0.16 + (r() - 0.5) * 0.4;
      posts.push({ x: x, z: z, H: 1.25 + r() * 0.35 - (i === 4 ? 0.5 : 0), w: 0.13 + r() * 0.04, lean: (r() - 0.5) * 0.06, tone: 0.85 + r() * 0.3, base: 0 });
    }
  })();
  function drawPost(ctx, p, L, t) {
    var by = p.base, top = by + p.H;
    cam.P(p.x, by, p.z, P); cam.P(p.x + p.lean * p.H, top, p.z, P2);
    var s = P.s, w = Math.max(1.2, p.w * s), x0 = P.x, y0 = P.y, x1 = P2.x, y1 = P2.y;
    var wl = waterAt(p.x, p.z, L), under = wl > by + 0.005;
    var wy = under ? cam.P(p.x, wl, p.z, P3).y : y0;
    /* 影（乾いた所だけ） */
    if (!under) {
      var ex = p.x + shX * p.H, ez = p.z + shZ * p.H;
      cam.P(ex, by, ez, P3);
      var ws2 = Math.max(1.2, p.w * P3.s);
      var sg = ctx.createLinearGradient(x0, y0, P3.x, P3.y);
      sg.addColorStop(0, 'rgba(40,30,25,0.26)'); sg.addColorStop(1, 'rgba(40,30,25,0.05)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(x0 - w * 0.5, y0); ctx.lineTo(P3.x - ws2 * 0.7, P3.y); ctx.lineTo(P3.x + ws2 * 0.7, P3.y); ctx.lineTo(x0 + w * 0.5, y0); ctx.fill();
    }
    /* 映り込み（水面、または濡れた砂） */
    var my = under ? wy : y0, rl = (under ? 0.32 : 0.12);
    var hAbove = top - (under ? wl : by);
    if (hAbove > 0) {
      var ry = my + (my - y1) * 1.0;
      ctx.fillStyle = 'rgba(40,34,30,' + rl + ')';
      var wob = under ? Math.sin(t * 3 + p.z) * w * 0.3 : 0;
      ctx.beginPath(); ctx.moveTo(x0 - w / 2, my); ctx.lineTo(x0 + w / 2, my); ctx.lineTo(x1 + w / 2 + wob, ry); ctx.lineTo(x1 - w / 2 - wob, ry); ctx.fill();
    }
    /* 杭そのもの：右から光、満潮線より下は濡れて黒っぽく藻がつく */
    var gr = ctx.createLinearGradient(x0 - w / 2, 0, x0 + w / 2, 0);
    var k = p.tone;
    gr.addColorStop(0, U.rgb(70 * k, 60 * k, 50 * k)); gr.addColorStop(0.6, U.rgb(120 * k, 104 * k, 86 * k)); gr.addColorStop(1, U.rgb(150 * k, 132 * k, 108 * k));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(x0 - w / 2, y0); ctx.lineTo(x1 - w / 2, y1 + w * 0.15); ctx.quadraticCurveTo(x1, y1 - w * 0.15, x1 + w / 2, y1 + w * 0.1); ctx.lineTo(x0 + w / 2, y0); ctx.fill();
    /* 満潮線までの藻と濡れ */
    var hw = Math.min(top, T.L_HIGH + 0.05);
    if (hw > by) {
      var yh = cam.P(p.x, hw, p.z, P3).y;
      ctx.fillStyle = 'rgba(38,48,30,0.55)';
      ctx.fillRect(x0 - w / 2, yh, w, y0 - yh);
      ctx.fillStyle = 'rgba(90,110,60,0.35)';
      ctx.fillRect(x0 - w / 2, yh, w, Math.max(1, (y0 - yh) * 0.15));
    }
    /* 水の中の部分は水に沈める＋水面の輪 */
    if (under) {
      var dep = wl - by;
      ctx.fillStyle = 'rgba(48,82,88,' + Math.min(0.85, 0.35 + dep * 1.4).toFixed(3) + ')';
      ctx.fillRect(x0 - w / 2 - 0.5, wy, w + 1, y0 - wy + 1);
      var rw = w * (0.9 + 0.15 * Math.sin(t * 2.2 + p.z));
      ctx.strokeStyle = 'rgba(230,240,245,0.55)'; ctx.lineWidth = Math.max(0.8, w * 0.12);
      ctx.beginPath(); ctx.ellipse(x0, wy, rw * 0.75, rw * 0.18, 0, 0, U.TAU); ctx.stroke();
    }
  }

  /* ---------- 小舟（板張りでなく、白い小さな和船ふうの船体） ---------- */
  var boat = { x: -10.5, z: 31, yaw: 0.95, base: 0, y: 0, roll: 0, pitch: 0, float: 1 };
  var hull = null;
  function buildHull() {
    var Lb = 4.6, B = 1.55, n = 9, pts = { sh: [], ch: [], kl: [] };
    for (var i = 0; i <= n; i++) {
      var u = -Lb / 2 + Lb * i / n, q = (u + Lb / 2) / Lb;                /* 0=とも 1=へさき */
      var half = B / 2 * (q < 0.55 ? 0.82 + 0.18 * Math.sin(q / 0.55 * Math.PI / 2) : Math.cos((q - 0.55) / 0.45 * Math.PI / 2) * 0.98 + 0.02);
      var sheer = 0.56 + 0.06 * (1 - q) + 0.30 * Math.pow(q, 2.5);
      var keel = 0.0 + 0.18 * Math.max(0, q - 0.75) / 0.25;
      pts.sh.push([u, half, sheer]); pts.ch.push([u, half * 0.78, keel + 0.13 + 0.1 * Math.max(0, q - 0.7)]); pts.kl.push([u, 0, keel]);
    }
    hull = pts;
  }
  buildHull();
  function bxf(p, out) {
    /* 船の座標 → 世界（ロール → ヨー → 平行移動） */
    var u = p[0], v = p[1], w = p[2];
    var cr = Math.cos(boat.roll), sr = Math.sin(boat.roll), cp = Math.cos(boat.pitch), sp = Math.sin(boat.pitch);
    var v1 = v * cr - w * sr, w1 = v * sr + w * cr;
    var u2 = u * cp - w1 * sp, w2 = u * sp + w1 * cp;
    var cy = Math.cos(boat.yaw), sy = Math.sin(boat.yaw);
    out[0] = boat.x + u2 * cy - v1 * sy; out[2] = boat.z + u2 * sy + v1 * cy; out[1] = boat.y + w2;
    return out;
  }
  var polys = [];
  function addPoly(pts, col, kind) { polys.push({ p: pts, c: col, k: kind }); }
  function boatPolys() {
    polys.length = 0;
    var sh = hull.sh, ch = hull.ch, kl = hull.kl, n = sh.length - 1, i, sgn;
    for (sgn = -1; sgn <= 1; sgn += 2) {
      for (i = 0; i < n; i++) {
        var a = [sh[i][0], sh[i][1] * sgn, sh[i][2]], b = [sh[i + 1][0], sh[i + 1][1] * sgn, sh[i + 1][2]];
        var c = [ch[i + 1][0], ch[i + 1][1] * sgn, ch[i + 1][2]], d = [ch[i][0], ch[i][1] * sgn, ch[i][2]];
        var e = [kl[i + 1][0], 0, kl[i + 1][2]], f = [kl[i][0], 0, kl[i][2]];
        addPoly([a, b, c, d], [222, 232, 238], 'out');
        addPoly([d, c, e, f], [150, 70, 52], 'out');
        /* 内側（上から見える） */
        var ia = [a[0], a[1] * 0.9, a[2] - 0.03], ib = [b[0], b[1] * 0.9, b[2] - 0.03];
        var ic = [b[0], b[1] * 0.55, 0.2], id = [a[0], a[1] * 0.55, 0.2];
        addPoly([ia, id, ic, ib], [196, 206, 212], 'in');
      }
    }
    /* 床 */
    var fl = [];
    for (i = 0; i <= n; i++) fl.push([sh[i][0], sh[i][1] * 0.55, 0.2]);
    for (i = n; i >= 0; i--) fl.push([sh[i][0], -sh[i][1] * 0.55, 0.2]);
    addPoly(fl, [178, 188, 192], 'floor');
    /* とも板 */
    addPoly([[sh[0][0], sh[0][1], sh[0][2]], [sh[0][0], -sh[0][1], sh[0][2]], [ch[0][0], -ch[0][1], ch[0][2]], [kl[0][0], 0, kl[0][2]], [ch[0][0], ch[0][1], ch[0][2]]], [226, 226, 220], 'out');
    /* 船外機（ともに小さく） */
    var su = sh[0][0] - 0.05;
    addPoly([[su - 0.28, -0.14, 0.62], [su - 0.28, 0.14, 0.62], [su - 0.28, 0.14, 0.98], [su - 0.28, -0.14, 0.98]], [70, 74, 80], 'motor');
    addPoly([[su - 0.28, -0.14, 0.98], [su - 0.28, 0.14, 0.98], [su + 0.02, 0.14, 0.98], [su + 0.02, -0.14, 0.98]], [96, 100, 108], 'motor');
    addPoly([[su - 0.28, 0.14, 0.62], [su + 0.02, 0.14, 0.62], [su + 0.02, 0.14, 0.98], [su - 0.28, 0.14, 0.98]], [80, 84, 90], 'motor');
    addPoly([[su - 0.28, -0.14, 0.62], [su + 0.02, -0.14, 0.62], [su + 0.02, -0.14, 0.98], [su - 0.28, -0.14, 0.98]], [80, 84, 90], 'motor');
    /* 腰かけ板 */
    [-0.75, 0.55].forEach(function (u) {
      var k = Math.round((u + 2.3) / 4.6 * n), hw = sh[k][1] * 0.86;
      addPoly([[u - 0.13, -hw, 0.42], [u + 0.13, -hw, 0.42], [u + 0.13, hw, 0.42], [u - 0.13, hw, 0.42]], [150, 112, 72], 'seat');
    });
  }
  var tmp = [0, 0, 0];
  function shade(col, nrm) {
    var d = nrm[0] * SUN.x + nrm[1] * SUN.y + nrm[2] * SUN.z;
    var k = 0.5 + 0.25 * nrm[1] + 0.75 * Math.max(0, d);
    return [col[0] * k * 1.02, col[1] * k * 0.98, col[2] * k * 0.92];
  }
  function drawBoat(ctx, L, t) {
    var Lb = boatState(L, t);
    boatPolys();
    var list = [], i, j;
    for (i = 0; i < polys.length; i++) {
      var pp = polys[i], wpts = [];
      for (j = 0; j < pp.p.length; j++) wpts.push(bxf(pp.p[j], [0, 0, 0]));
      /* 法線と向き */
      var a = wpts[0], b = wpts[1], c = wpts[2];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var cx = 0, cy = 0, cz = 0;
      for (j = 0; j < wpts.length; j++) { cx += wpts[j][0]; cy += wpts[j][1]; cz += wpts[j][2]; }
      cx /= wpts.length; cy /= wpts.length; cz /= wpts.length;
      var vxc = cx, vyc = cy - cam.Hc, vzc = cz;
      var facing = nx * vxc + ny * vyc + nz * vzc;
      if (pp.k === 'motor' && facing > 0) continue;
      if (pp.k !== 'floor' && pp.k !== 'seat' && pp.k !== 'motor' && facing > 0) { nx = -nx; ny = -ny; nz = -nz; if (pp.k === 'out') continue; }
      if (pp.k === 'in' && facing < 0) continue;
      list.push({ w: wpts, d: cam.P(cx, cy, cz, P).d - (pp.k === 'seat' ? 0.3 : pp.k === 'floor' ? -0.2 : 0), col: shade(pp.c, [Math.abs(nx) * Math.sign(nx), Math.abs(ny), nz]), k: pp.k });
    }
    list.sort(function (p, q) { return q.d - p.d; });
    var wl = Lb.wl, under = wl > -50;
    /* 影と映り込み */
    var outline = [], sh = hull.sh;
    for (i = 0; i < sh.length; i++) outline.push(bxf(sh[i], [0, 0, 0]));
    for (i = sh.length - 1; i >= 0; i--) outline.push(bxf([sh[i][0], -sh[i][1], sh[i][2]], [0, 0, 0]));
    if (!under) {
      ctx.fillStyle = 'rgba(40,30,25,0.16)'; ctx.beginPath();
      for (i = 0; i < outline.length; i++) {
        var o = outline[i], k = (o[1] - boat.base);
        cam.P(o[0] + shX * k, boat.base, o[2] + shZ * k, P);
        if (i === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y);
      }
      ctx.fill();
    }
    var mirror = under ? wl : boat.base;
    ctx.save();
    ctx.globalAlpha = under ? 0.3 : 0.12;
    for (i = 0; i < list.length; i++) {
      var it = list[i]; if (it.k !== 'out') continue;
      ctx.fillStyle = U.rgb(it.col[0] * 0.6, it.col[1] * 0.62, it.col[2] * 0.66);
      ctx.beginPath();
      for (j = 0; j < it.w.length; j++) { var q = it.w[j]; cam.P(q[0], 2 * mirror - Math.max(q[1], mirror), q[2], P); if (j === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y); }
      ctx.fill();
    }
    ctx.restore();
    /* 船体 */
    for (i = 0; i < list.length; i++) {
      var it2 = list[i];
      ctx.fillStyle = U.rgb(it2.col[0], it2.col[1], it2.col[2]);
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (j = 0; j < it2.w.length; j++) { var q2 = it2.w[j]; cam.P(q2[0], q2[1], q2[2], P); if (j === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    /* ふなべり（青い線） */
    ctx.strokeStyle = 'rgb(40,86,150)'; ctx.lineWidth = Math.max(1, 0.05 * cam.P(boat.x, boat.y, boat.z, P).s);
    for (var sg = -1; sg <= 1; sg += 2) {
      ctx.beginPath();
      for (i = 0; i < sh.length; i++) { var o2 = bxf([sh[i][0], sh[i][1] * sg, sh[i][2] - 0.02], tmp); cam.P(o2[0], o2[1], o2[2], P); if (i === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y); }
      ctx.stroke();
    }
    /* 水に沈んだ部分：船体の面を水面で切って、下の部分を水の色に沈める */
    if (under) {
      ctx.fillStyle = 'rgba(44,78,84,0.80)';
      for (i = 0; i < list.length; i++) {
        var it3 = list[i]; if (it3.k !== 'out') continue;
        var cp = clipBelow(it3.w, wl);
        if (cp.length < 3) continue;
        ctx.beginPath();
        for (j = 0; j < cp.length; j++) { cam.P(cp[j][0], cp[j][1], cp[j][2], P); if (j === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y); }
        ctx.closePath(); ctx.fill();
      }
    }
    /* もやい綱（へさき → 杭） */
    var bow = bxf([2.25, 0, 0.75], [0, 0, 0]), ak = { x: boat.x + 5.5, z: boat.z + 3.2 };
    var aky = groundH(ak.x, ak.z);
    cam.P(bow[0], bow[1], bow[2], P); cam.P(ak.x, aky + 0.35, ak.z, P2);
    var sag = under ? 0.15 : 0.6, mid = cam.P((bow[0] + ak.x) / 2, Math.max(aky + 0.02, (bow[1] + aky) / 2 - sag), (bow[2] + ak.z) / 2, P3);
    ctx.strokeStyle = 'rgba(80,70,55,0.9)'; ctx.lineWidth = Math.max(0.7, 0.025 * P.s);
    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.quadraticCurveTo(2 * mid.x - (P.x + P2.x) / 2, 2 * mid.y - (P.y + P2.y) / 2, P2.x, P2.y); ctx.stroke();
    var s2 = cam.P(ak.x, aky, ak.z, P3).s;
    ctx.fillStyle = 'rgb(90,74,58)'; ctx.fillRect(P2.x - 0.05 * s2, P2.y, 0.1 * s2, 0.35 * s2);
  }
  /* 3次元の多角形のうち y < lev の部分 */
  function clipBelow(pts, lev) {
    var out = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n], ina = a[1] < lev, inb = b[1] < lev;
      if (ina) out.push(a);
      if (ina !== inb) { var k = (lev - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * k, lev, a[2] + (b[2] - a[2]) * k]); }
    }
    return out;
  }
  function boatState(L, t) {
    if (!boat.base) boat.base = groundH(boat.x, boat.z);
    var draft = 0.16, rest = boat.base;
    var fl = L - draft;
    var floating = sstep(rest - 0.02, rest + 0.08, fl);
    boat.float = floating;
    var bob = 0.035 * Math.sin(t * 1.25) + 0.02 * Math.sin(t * 2.1 + 1);
    boat.y = Math.max(rest, fl) + bob * floating;
    boat.roll = (0.13 * (1 - floating)) + floating * 0.04 * Math.sin(t * 1.1 + 0.5);
    boat.pitch = floating * 0.025 * Math.sin(t * 1.25 + 1.7) - 0.03 * (1 - floating);
    /* 浮いているときは少し流されて向きが変わる */
    boat.yaw = 0.95 + floating * 0.12 * Math.sin(t * 0.13);
    var wl = L > rest + 0.01 ? L : -99;
    return { wl: wl };
  }

  /* ---------- 鳥 ---------- */
  var birds = [];   /* シギ */
  function makeFlock(n, x, z, tag) {
    var r = U.rng(n * 7 + (tag || 0));
    for (var i = 0; i < n; i++) birds.push({ x: x + (r() - 0.5) * 3, z: z + (r() - 0.5) * 1.6, y: 0, tx: x, tz: z, vx: 0, vz: 0, face: r() < 0.5 ? -1 : 1,
      st: 'walk', tt: r() * 2, ph: r() * 10, peck: 0, fly: 0, alt: 0, ox: (r() - 0.5) * 3.5, oz: (r() - 0.5) * 1.8, size: 0.95 + r() * 0.15, tag: tag || 0, hidden: tag ? 1 : 0 });
  }
  makeFlock(7, -4, 13.5, 0);
  makeFlock(9, 30, 40, 1);       /* 干潮になると来る群れ */
  var egret = { x: 0, z: 34, y: 0, st: 'away', t: 0, ph: 0, face: 1, fly: 1, alt: 6, tx: 0, tz: 34, strike: 0 };
  var gulls = [];
  (function () { var r = U.rng(9); for (var i = 0; i < 3; i++) gulls.push({ az: -0.5 + r() * 1.0, el: 0.05 + r() * 0.07, d: 0.004 + r() * 0.004, ph: r() * 10, sp: 0.006 + r() * 0.01, dir: r() < 0.5 ? -1 : 1 }); })();

  /* 岸の目安：その x で潮位 L になる距離 */
  function shoreZat(x, L) {
    var z0 = 6, z1 = 600;
    T.chanRow(z1);
    for (var k = 0; k < 22; k++) { var zm = (z0 + z1) / 2; if (groundH(x, zm) > L) z0 = zm; else z1 = zm; }
    return z0;
  }

  function drawSandpiper(ctx, b, t, L) {
    cam.P(b.x, b.y + b.alt, b.z, P);
    var s = P.s * b.size, x = P.x, y = P.y, f = b.face;
    if (s < 6) { ctx.fillStyle = 'rgba(90,80,70,0.8)'; ctx.fillRect(x - 1, y - 1.5, 2, 1.5); return; }
    var gy = cam.P(b.x, b.y, b.z, P2).y;
    /* 影・映り込み */
    if (b.alt < 0.05) {
      ctx.fillStyle = 'rgba(40,30,25,0.2)';
      ctx.beginPath(); ctx.ellipse(x - 0.06 * s, gy + 0.004 * s, 0.07 * s, 0.014 * s, 0, 0, U.TAU); ctx.fill();
    }
    var fl = b.fly;
    if (fl > 0.01) {
      /* 飛ぶ：細い翼をはばたく */
      var wing = Math.sin(t * 26 + b.ph) * 0.09 * s;
      ctx.strokeStyle = 'rgba(70,64,58,0.95)'; ctx.lineWidth = Math.max(1, 0.022 * s);
      ctx.beginPath(); ctx.moveTo(x - 0.13 * s, y - 0.06 * s - wing); ctx.lineTo(x, y - 0.06 * s); ctx.lineTo(x + 0.13 * s, y - 0.06 * s - wing); ctx.stroke();
      ctx.fillStyle = 'rgb(232,230,224)';
      ctx.beginPath(); ctx.ellipse(x, y - 0.055 * s, 0.06 * s, 0.02 * s, 0, 0, U.TAU); ctx.fill();
      return;
    }
    var run = b.st === 'run' ? 1 : 0, stride = Math.sin(t * 30 + b.ph) * 0.025 * s * run;
    var peck = b.peck;
    /* 脚 */
    ctx.strokeStyle = 'rgba(30,28,26,0.9)'; ctx.lineWidth = Math.max(0.7, 0.008 * s);
    ctx.beginPath(); ctx.moveTo(x - 0.01 * s, y - 0.05 * s); ctx.lineTo(x - 0.01 * s + stride, gy);
    ctx.moveTo(x + 0.01 * s, y - 0.05 * s); ctx.lineTo(x + 0.01 * s - stride, gy); ctx.stroke();
    /* からだ（背は灰褐色、腹は白） */
    var by = y - 0.075 * s - peck * 0.01 * s, tilt = f * (0.12 + peck * 0.35);
    ctx.save(); ctx.translate(x, by); ctx.rotate(tilt);
    ctx.fillStyle = 'rgb(236,234,228)';
    ctx.beginPath(); ctx.ellipse(0, 0.008 * s, 0.075 * s, 0.035 * s, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgb(128,116,100)';
    ctx.beginPath(); ctx.ellipse(-f * 0.008 * s, -0.012 * s, 0.072 * s, 0.026 * s, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,215,0.35)';
    ctx.beginPath(); ctx.ellipse(-f * 0.005 * s + 0.02 * s, -0.022 * s, 0.035 * s, 0.01 * s, 0, 0, U.TAU); ctx.fill();
    /* 頭とくちばし */
    var hx = f * 0.065 * s, hy = -0.03 * s + peck * 0.05 * s;
    ctx.fillStyle = 'rgb(140,128,112)';
    ctx.beginPath(); ctx.arc(hx, hy, 0.024 * s, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgb(25,22,20)'; ctx.lineWidth = Math.max(0.7, 0.007 * s);
    ctx.beginPath(); ctx.moveTo(hx + f * 0.02 * s, hy + 0.004 * s); ctx.lineTo(hx + f * 0.055 * s, hy + 0.012 * s + peck * 0.02 * s); ctx.stroke();
    ctx.restore();
  }

  function drawEgret(ctx, e, t) {
    if (e.st === 'away' && e.alt > 30) return;
    cam.P(e.x, e.y + e.alt, e.z, P);
    var s = P.s, x = P.x, y = P.y, f = e.face;
    var gy = cam.P(e.x, e.y, e.z, P2).y;
    if (e.fly > 0.05) {
      var wing = Math.sin(t * 5.5) * 0.35 * s;
      ctx.fillStyle = 'rgb(246,246,242)';
      ctx.beginPath(); ctx.moveTo(x - 0.5 * s, y - 0.3 * s - wing); ctx.quadraticCurveTo(x - 0.2 * s, y - 0.42 * s, x, y - 0.32 * s);
      ctx.quadraticCurveTo(x + 0.2 * s, y - 0.42 * s, x + 0.5 * s, y - 0.3 * s - wing); ctx.quadraticCurveTo(x + 0.15 * s, y - 0.26 * s, x, y - 0.27 * s);
      ctx.quadraticCurveTo(x - 0.15 * s, y - 0.26 * s, x - 0.5 * s, y - 0.3 * s - wing); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y - 0.3 * s, 0.14 * s, 0.045 * s, 0, 0, U.TAU); ctx.fill();
      ctx.strokeStyle = 'rgb(30,30,30)'; ctx.lineWidth = Math.max(0.6, 0.012 * s);
      ctx.beginPath(); ctx.moveTo(x - f * 0.12 * s, y - 0.3 * s); ctx.lineTo(x - f * 0.32 * s, y - 0.28 * s); ctx.stroke();
      return;
    }
    var wl = waterAt(e.x, e.z, TD.game.L), wade = wl > e.y ? Math.min(0.12, wl - e.y) : 0;
    /* 映り込み */
    ctx.save(); ctx.globalAlpha = wade > 0 ? 0.3 : 0.15;
    ctx.fillStyle = 'rgb(200,200,196)';
    ctx.beginPath(); ctx.ellipse(x - f * 0.02 * s, gy + 0.36 * s, 0.11 * s, 0.05 * s, 0, 0, U.TAU); ctx.fill();
    ctx.restore();
    if (wade <= 0) { ctx.fillStyle = 'rgba(40,30,25,0.18)'; ctx.beginPath(); ctx.ellipse(x - 0.3 * s, gy, 0.3 * s, 0.03 * s, 0, 0, U.TAU); ctx.fill(); }
    /* 脚（黒） */
    var step = Math.sin(e.ph) * 0.05 * s;
    ctx.strokeStyle = 'rgb(28,28,28)'; ctx.lineWidth = Math.max(0.8, 0.012 * s);
    ctx.beginPath(); ctx.moveTo(x - 0.01 * s, y - 0.3 * s); ctx.lineTo(x - 0.01 * s + step, gy);
    ctx.moveTo(x + 0.01 * s, y - 0.3 * s); ctx.lineTo(x + 0.01 * s - step, gy); ctx.stroke();
    /* 黄色い足 */
    ctx.fillStyle = 'rgb(230,200,60)';
    ctx.fillRect(x - 0.03 * s + step, gy - 0.012 * s, 0.03 * s, 0.012 * s); ctx.fillRect(x - 0.0 * s - step, gy - 0.012 * s, 0.03 * s, 0.012 * s);
    /* からだ（白） */
    var str = e.strike;
    ctx.fillStyle = 'rgb(247,247,243)';
    ctx.beginPath(); ctx.ellipse(x - f * 0.03 * s, y - 0.36 * s, 0.13 * s, 0.065 * s, f * -0.35, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(190,195,205,0.5)';
    ctx.beginPath(); ctx.ellipse(x - f * 0.05 * s, y - 0.33 * s, 0.10 * s, 0.035 * s, f * -0.35, 0, U.TAU); ctx.fill();
    /* S字の首 */
    var nx = x + f * (0.08 + str * 0.15) * s, ny = y - (0.56 - str * 0.3) * s;
    ctx.strokeStyle = 'rgb(247,247,243)'; ctx.lineWidth = Math.max(1.2, 0.035 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + f * 0.07 * s, y - 0.38 * s);
    ctx.bezierCurveTo(x + f * 0.16 * s, y - 0.45 * s, x + f * 0.0 * s, y - 0.5 * s, nx, ny); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.fillStyle = 'rgb(247,247,243)'; ctx.beginPath(); ctx.arc(nx, ny, 0.028 * s, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgb(25,25,25)'; ctx.lineWidth = Math.max(0.8, 0.012 * s);
    ctx.beginPath(); ctx.moveTo(nx + f * 0.02 * s, ny); ctx.lineTo(nx + f * 0.12 * s, ny + 0.015 * s + str * 0.05 * s); ctx.stroke();
    /* 水に入っている脚は水に沈める */
    if (wade > 0) {
      var wy = cam.P(e.x, wl, e.z, P3).y;
      ctx.fillStyle = 'rgba(70,100,105,0.7)'; ctx.fillRect(x - 0.06 * s, wy, 0.12 * s, gy - wy + 1);
      ctx.strokeStyle = 'rgba(230,240,245,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(x, wy, 0.07 * s, 0.015 * s, 0, 0, U.TAU); ctx.stroke();
    }
  }

  function drawGull(ctx, gl, t) {
    var p = cam.dirP(gl.az, gl.el, P);
    var sz = V.H * 0.012 / (gl.d / 0.006);
    var wing = Math.sin(t * 4 + gl.ph);
    ctx.strokeStyle = 'rgba(70,72,78,0.85)'; ctx.lineWidth = Math.max(1, sz * 0.14); ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - sz, p.y - wing * sz * 0.35); ctx.quadraticCurveTo(p.x - sz * 0.45, p.y - sz * 0.25 - wing * sz * 0.2, p.x, p.y);
    ctx.quadraticCurveTo(p.x + sz * 0.45, p.y - sz * 0.25 - wing * sz * 0.2, p.x + sz, p.y - wing * sz * 0.35);
    ctx.stroke();
  }

  /* ---------- 更新 ---------- */
  var Lf = TD.life = {
    lowArrived: false,
    update: function (dt, GM) {
      var L = GM.L, t = GM.time, i;
      /* シギ：波打ちぎわの少し陸側で、走ってはついばむ */
      for (i = 0; i < birds.length; i++) {
        var b = birds[i];
        if (b.tag === 1 && !Lf.lowArrived) { b.hidden = 1; continue; }
        b.hidden = 0;
        var szx = shoreZat(b.tx + b.ox, L) - 1.2 - (b.tag ? 0.5 : 0) + b.oz;
        szx = Math.min(szx, (b.tag === 1 ? 36 : 22) + b.oz * 2);
        if (!isFinite(szx)) szx = 13;
        b.tz = szx;
        var dx = b.tx + b.ox - b.x, dz = b.tz - b.z, d = Math.sqrt(dx * dx + dz * dz);
        b.tt -= dt;
        if (b.st === 'fly' || d > 7) {
          b.st = 'fly'; b.fly = U.approach(b.fly, 1, 6, dt); b.alt = U.approach(b.alt, 1.2, 3, dt);
          var sp = 6;
          if (d > 0.4) { b.x += dx / d * sp * dt; b.z += dz / d * sp * dt; b.face = dx > 0 ? 1 : -1; }
          if (d < 1.0) b.st = 'walk';
        } else {
          b.fly = U.approach(b.fly, 0, 8, dt); b.alt = U.approach(b.alt, 0, 6, dt);
          if (b.tt < 0) {
            /* 次の行動 */
            var rr = Math.random();
            if (d > 1.5 || rr < 0.35) { b.st = 'run'; b.tt = 0.4 + Math.random() * 0.8; b.vx = (dx / (d || 1)) * 1.3 + (Math.random() - 0.5) * 0.9; b.vz = (dz / (d || 1)) * 1.3 + (Math.random() - 0.5) * 0.4; }
            else { b.st = 'peck'; b.tt = 0.3 + Math.random() * 1.2; }
          }
          if (b.st === 'run') { b.x += b.vx * dt; b.z += b.vz * dt; if (Math.abs(b.vx) > 0.1) b.face = b.vx > 0 ? 1 : -1; b.peck = U.approach(b.peck, 0, 12, dt); }
          else b.peck = 0.5 + 0.5 * Math.sin(t * 9 + b.ph) > 0.4 ? U.approach(b.peck, 1, 14, dt) : U.approach(b.peck, 0, 14, dt);
          /* 波が来たら走って逃げる。深くなったら飛ぶ */
          var gh = groundH(b.x, b.z);
          if (L - 0.04 > gh) { b.st = 'fly'; }
          else if (L + 0.03 > gh) { b.st = 'run'; b.tt = 0.5; b.vz = -1.8; b.vx *= 0.5; }
        }
        b.y = groundH(b.x, b.z);
      }
      /* サギ：干潮になると水路のふちへ降りてくる。潮が満ちてくると飛び去る */
      var e = egret;
      e.t += dt;
      if (e.st === 'away') {
        e.alt = U.approach(e.alt, 40, 0.5, dt); e.fly = 1;
        if (Lf.lowArrived && GM.tn < 0.2) { e.st = 'come'; e.x = 40; e.z = 60; e.alt = 14; T.chanRow(30); e.tx = T.CH[0].x(31) + 1.4; e.tz = 31; }
      } else if (e.st === 'come') {
        var ddx = e.tx - e.x, ddz = e.tz - e.z, dd = Math.sqrt(ddx * ddx + ddz * ddz);
        if (dd > 0.3) { var vv = Math.min(7, dd * 1.2 + 1); e.x += ddx / dd * vv * dt; e.z += ddz / dd * vv * dt; e.face = ddx > 0 ? 1 : -1; }
        e.alt = U.approach(e.alt, dd < 3 ? 0 : Math.min(8, dd * 0.4), 1.6, dt);
        e.fly = e.alt > 0.15 ? 1 : U.approach(e.fly, 0, 4, dt);
        e.y = groundH(e.x, e.z);
        if (dd < 0.35 && e.alt < 0.05) { e.st = 'wade'; e.t = 0; }
      } else if (e.st === 'wade') {
        e.fly = 0; e.alt = 0;
        /* ゆっくり歩いて、ときどき首をのばして魚をとる */
        var cyc = e.t % 9;
        if (cyc < 4) { e.ph += dt * 2.2; e.z += dt * 0.12 * (e.face); e.x += dt * 0.18 * e.face; e.strike = 0; }
        else if (cyc > 6.5 && cyc < 7.1) e.strike = U.approach(e.strike, 1, 14, dt);
        else e.strike = U.approach(e.strike, 0, 5, dt);
        if (cyc > 8.9) e.face = -e.face;
        e.y = groundH(e.x, e.z);
        if (GM.tn > 0.42 || waterAt(e.x, e.z, GM.L) - e.y > 0.16) { e.st = 'leave'; }
      } else if (e.st === 'leave') {
        e.alt += dt * 2.5; e.fly = 1; e.x -= dt * 5; e.z += dt * 3;
        if (e.alt > 30) { e.st = 'away'; }
      }
      if (Lf.lowArrived && GM.tn > 0.6) Lf.lowArrived = false;
      for (i = 0; i < gulls.length; i++) { var gl = gulls[i]; gl.az += gl.sp * gl.dir * dt; gl.el = 0.05 + 0.04 * Math.sin(t * 0.07 + gl.ph) + 0.03; if (gl.az > 0.7) gl.dir = -1; if (gl.az < -0.7) gl.dir = 1; }
    },
    onLow: function () {
      this.lowArrived = true;
      for (var i = 0; i < birds.length; i++) if (birds[i].tag === 1) { birds[i].x = 70 + Math.random() * 8; birds[i].z = 70 + Math.random() * 6; birds[i].st = 'fly'; birds[i].alt = 4; birds[i].fly = 1; }
    },
    tap: function (sx, sy) {
      /* 近くの鳥は少し飛んでまた降りる */
      for (var i = 0; i < birds.length; i++) {
        var b = birds[i]; if (b.hidden) continue;
        cam.P(b.x, b.y, b.z, P);
        if (Math.abs(P.x - sx) < Math.max(40, P.s * 0.6) && Math.abs(P.y - sy) < Math.max(40, P.s * 0.6)) {
          b.st = 'fly'; b.fly = 1; b.alt = 0.3; b.ox = (Math.random() - 0.5) * 6; b.oz = (Math.random() - 0.5) * 2;
          b.x += (Math.random() - 0.5) * 0.3;
          this.flushed = (this.flushed || 0) + 1;
        }
      }
      var e = egret;
      if (e.st === 'wade') { cam.P(e.x, e.y, e.z, P); if (Math.abs(P.x - sx) < 50 && Math.abs(P.y - sy - 0.3 * P.s) < 60) { e.face = -e.face; e.strike = 1; } }
    },
    draw: function (ctx, GM) {
      var L = GM.L, t = GM.time, list = [], i;
      for (i = 0; i < gulls.length; i++) drawGull(ctx, gulls[i], t);
      for (i = 0; i < posts.length; i++) { var p = posts[i]; if (!p.base) p.base = groundH(p.x, p.z); list.push({ z: p.z, k: 0, o: p }); }
      list.push({ z: boat.z, k: 1, o: boat });
      for (i = 0; i < birds.length; i++) if (!birds[i].hidden) list.push({ z: birds[i].z, k: 2, o: birds[i] });
      if (egret.st !== 'away' || egret.alt < 30) list.push({ z: egret.z, k: 3, o: egret });
      list.sort(function (a, b) { return b.z - a.z; });
      for (i = 0; i < list.length; i++) {
        var it = list[i];
        if (it.k === 0) drawPost(ctx, it.o, L, t);
        else if (it.k === 1) drawBoat(ctx, L, t);
        else if (it.k === 2) drawSandpiper(ctx, it.o, t, L);
        else drawEgret(ctx, it.o, t);
      }
    }
  };
})(window);
