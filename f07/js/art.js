/* さくら まんかい — はなびらの おえかき (案4)
   満開のあと、しぐさで花びらを地面の形にする: なでる(地面)=花の道 / ぐるぐる=花の輪 / ながおし=花の山 /
   ちょん(地面)=さくらの形 / 2本指=ハート。形は「地面の形の層」に焼きこみ、端末に保存して次の日には花だんになる。 */
(function () {
  'use strict';
  var S = window.SAKURA, clamp = S.clamp;
  var SQ = 0.42;    /* 地面はたてにつぶして見える */
  var A = S.Art = { marks: [], hands: [], codes: {}, seq: 0, direct: [] };

  /* ---------- 形の点 (おかの座標) ---------- */
  S.shapePoints = function (m, step) {
    var out = [], i, n, t;
    var x = m.x, y = m.y, s = m.s, rot = m.rot || 0;
    if (m.type === 'ring') {
      n = Math.max(16, Math.round(6.2832 * s / step));
      for (i = 0; i < n; i++) { t = i / n * 6.2832 + rot; out.push([x + Math.cos(t) * s, y + Math.sin(t) * s * SQ]); }
    } else if (m.type === 'heart') {
      n = Math.max(20, Math.round(6.4 * s / step));
      for (i = 0; i < n; i++) {
        t = i / n * 6.2832;
        var hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        out.push([x + hx * s / 16, y - hy * s / 16 * SQ * 1.15]);
      }
    } else if (m.type === 'line') {
      var P = m.pts, acc = 0;
      out.push([P[0][0], P[0][1]]);
      for (i = 1; i < P.length; i++) {
        var dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.sqrt(dx * dx + dy * dy);
        for (var d = step - acc; d <= l; d += step) out.push([P[i - 1][0] + dx * d / l, P[i - 1][1] + dy * d / l]);
        acc = (acc + l) % step;
      }
      /* 道ははば2列 */
      var two = [];
      for (i = 0; i < out.length; i++) { two.push([out[i][0], out[i][1] - 4]); two.push([out[i][0] + step * 0.5, out[i][1] + 4]); }
      out = two;
    } else if (m.type === 'mound') {
      n = Math.max(24, Math.round(3.1416 * s * s * 0.62 / (step * step)));
      for (i = 0; i < n; i++) {
        var q = Math.sqrt((i + 0.5) / n), a = i * 2.39996;
        out.push([x + Math.cos(a) * q * s, y + Math.sin(a) * q * s * SQ * 1.1 - s * 0.5 * (1 - q * q), q]);
      }
    } else {   /* sakura: 5まいの花びら、先に切れこみ */
      n = Math.max(30, Math.round(7.2 * s / step));
      for (i = 0; i < n; i++) {
        t = i / n * 6.2832;
        var u = (t * 5 / 6.2832) % 1, r = s * (0.38 + 0.62 * Math.pow(Math.sin(Math.PI * u), 0.55));
        r *= 1 - 0.2 * Math.exp(-Math.pow((u - 0.5) / 0.07, 2));
        out.push([x + Math.cos(t + rot) * r, y + Math.sin(t + rot) * r * SQ * 1.15]);
      }
      for (i = 0; i < 6; i++) { t = i / 6 * 6.2832; out.push([x + Math.cos(t) * s * 0.16, y + Math.sin(t) * s * 0.16 * SQ]); }
    }
    return out;
  };

  /* ---------- 準備 ---------- */
  A.init = function (V, Wm, P) {
    A.V = V; A.Wm = Wm; A.P = P;
    A.top = P.gTop; A.h = V.VH - P.gTop;
    if (!A.layer || A.layer.width !== Math.ceil(V.VW * V.k) || A.layer.height !== Math.ceil(A.h * V.k)) {
      if (A.layer) { A.layer.width = 0; A.layer.height = 0; }
      A.layer = S.makeCanvas(V.VW * V.k, A.h * V.k);
    }
    A.ctx = A.layer.getContext('2d');
    A.marks = []; A.hands = []; A.codes = {}; A.direct = [];
    A.rng = S.makeRng(Wm.seed + 909 + S.World.today);
    redraw();
    /* 今日描いた形をもどす */
    var ms = S.World.data.marks;
    for (var i = 0; i < ms.length; i++) restore(ms[i]);
  };
  A.dispose = function () { if (A.layer) { A.layer.width = 0; A.layer.height = 0; A.layer = null; } };

  function newCode() { A.seq = (A.seq % 250) + 1; return A.seq; }
  function rec(m, code) {
    var r = { m: m, code: code, st: [], shadow: false };
    A.marks.push(r); A.codes[code] = r;
    return r;
  }
  /* 花びら1枚を形の層へ */
  function stamp(r, x, y, len, pal, rot, lv) {
    var P = A.P, k = A.V.k, c = A.ctx;
    if (!r.shadow && r.m.type === 'mound') { r.shadow = true; drawShadow(r); }
    var sp = P.small[pal][lv === undefined ? 2 + A.rng.int(3) : lv], s = len / P.smallLen * k;
    var cs = Math.cos(rot), sn = Math.sin(rot);
    c.setTransform(cs * s, sn * s * SQ, -sn * s, cs * s * SQ, x * k, (y - A.top) * k);
    c.globalAlpha = 0.95;
    c.drawImage(sp, -sp.width / 2, -sp.height / 2);
    c.globalAlpha = 1; c.setTransform(1, 0, 0, 1, 0, 0);
    r.st.push(x, y, len, pal, rot, lv === undefined ? 2 : lv);
  }
  function drawShadow(r) {
    var c = A.ctx, k = A.V.k, p = S.World.toScreen(r.m.x, r.m.y), s = r.m.s;
    c.setTransform(k, 0, 0, k, 0, -A.top * k);
    var g = c.createRadialGradient(p[0] + 3, p[1] + 2, 0, p[0] + 3, p[1] + 2, s * 1.15);
    g.addColorStop(0, 'rgba(60,40,50,0.3)'); g.addColorStop(1, 'rgba(60,40,50,0)');
    c.fillStyle = g; c.save(); c.translate(p[0] + 3, p[1] + 2); c.scale(1, SQ * 1.1); c.beginPath(); c.arc(0, 0, s * 1.15, 0, 6.2832); c.restore(); c.fill();
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  S.artLand = function (code, x, y, len, pal, rot) {
    var r = A.codes[code]; if (!r) return false;
    var lv;
    if (r.m.type === 'mound') { var p = S.World.toScreen(r.m.x, r.m.y); lv = y < p[1] - r.m.s * 0.25 ? 4 : 3; }
    stamp(r, x, y, len * (r.m.type === 'mound' ? 1.05 : 1), pal, rot, lv);
    return true;
  };
  function redraw() {
    var c = A.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, A.layer.width, A.layer.height);
    for (var i = 0; i < A.marks.length; i++) {
      var r = A.marks[i], st = r.st.slice();
      r.st.length = 0; r.shadow = false;
      for (var j = 0; j < st.length; j += 6) stamp(r, st[j], st[j + 1], st[j + 2], st[j + 3], st[j + 4], st[j + 5]);
    }
  }
  function depthLen(y) { var dep = clamp((y - (A.Wm.treeY - 34)) / 120, 0, 1); return A.rng.range(6.2, 9.4) * (0.8 + 0.75 * dep); }
  /* 保存された形を、その場で描きなおす */
  function restore(m) {
    var r = rec(m, newCode()), pts = S.shapePoints(m, 7), i;
    for (i = 0; i < pts.length; i++) {
      var p = S.World.toScreen(pts[i][0], pts[i][1]);
      var lv = m.type === 'mound' ? (pts[i][2] < 0.6 ? 4 : 3) : undefined;
      stamp(r, p[0] + A.rng.range(-2, 2), p[1] + A.rng.range(-1, 1), depthLen(p[1]), m.pal || 0, A.rng.range(0, 6.28), lv);
    }
    return r;
  }

  /* ---------- 地面の場所 ---------- */
  A.ground = function (x, y, size) {
    var V = A.V, gy0 = V.gy, s = size || 30;
    var yy = y >= gy0 + 700 ? clamp(y, gy0 + 742, V.VH - 12 - s * SQ) : gy0 + 786;
    yy = Math.min(yy, V.VH - 12 - s * SQ);
    /* 左下の写真カード・右下の花かごとリースの下には つくらない (かくれてしまうので) */
    var lo = 26 + s, hi = V.VW - 26 - s;
    if (yy + s * SQ > V.VH - 160) { lo = Math.max(lo, 222 + s); hi = Math.min(hi, V.VW - 246 - s); }
    return [clamp(x, lo, Math.max(lo, hi)), yy];
  };
  A.inGround = function (y) { return y >= A.V.gy + 704; };

  /* 近くのひらいた花から (なければ地面から) 花びらをもらう */
  function source(x, y, rad) {
    var T = A.Wm.tree, r = A.rng;
    for (var tries = 0; tries < 24; tries++) {
      var s = r.int(T.count); if (T.open[s] !== 2) continue;
      var dx = T.SX[s] - x, dy = T.SY[s] - y;
      if (dx * dx + dy * dy < rad * rad) return [T.SX[s], T.SY[s], T.SP[s], 0];
    }
    var g = A.ground(x, y, 10);
    return [x + r.range(-rad, rad) * 0.7, Math.min(g[1] + r.range(-4, 10), A.V.VH - 4), A.palAt ? A.palAt(x) : 0, 1];
  }
  A.palAt = null;

  /* ---------- しぐさ ---------- */
  /* 浮かぶ花びらを集めはじめる (ぐるぐる / ながおし / ハート) */
  A.hoverStart = function (type, x, y, x2, y2) {
    if (A.hands.length >= 3) A.hands.shift().dead = true;
    var h = { type: type, code: newCode(), x: x, y: y, x2: x2, y2: y2, t: 0, n: 0, acc: 0, vort: null, vort2: null, dead: false };
    if (type !== 'mound' && S.addVortex) {
      h.vort = S.addVortex(x, y, 1.0, 120, 3, A.rng.sign()); h.vort.hold = true;
      if (type === 'heart') { h.vort2 = S.addVortex(x2, y2, 1.0, 110, 3, -h.vort.dir); h.vort2.hold = true; }
    }
    A.hands.push(h);
    if (S.Audio && S.Audio.gather) S.Audio.gather(type);
    return h;
  };
  A.hoverMove = function (h, x, y, x2, y2) {
    if (!h || h.dead) return;
    h.x = x; h.y = y; if (x2 !== undefined) { h.x2 = x2; h.y2 = y2; }
    if (h.vort) { h.vort.x = x; h.vort.y = y; }
    if (h.vort2 && x2 !== undefined) { h.vort2.x = x2; h.vort2.y = y2; }
  };
  /* 指をはなした: 地面に形をつくる。opt.careAt=[x,y] なら形はつくらず、そこへ花びらをよせる (お世話) */
  A.hoverEnd = function (h, opt) {
    if (!h || h.dead) return null;
    h.dead = true; A.hands.splice(A.hands.indexOf(h), 1);
    if (h.vort) h.vort.hold = false;
    if (h.vort2) h.vort2.hold = false;
    opt = opt || {};
    var P = A.P, r = A.rng, cx = h.type === 'heart' ? (h.x + h.x2) / 2 : h.x, cy = h.type === 'heart' ? (h.y + h.y2) / 2 : h.y;
    if (opt.careAt) {
      var ca = opt.careAt;
      S.petalsRelease(P, h.code, function () { return [ca[0] + r.range(-16, 16), ca[1] + r.range(-3, 5)]; });
      return null;
    }
    var size;
    if (h.type === 'ring') size = h.t < 2.2 ? 42 : h.t < 4 ? 58 : 74;
    else if (h.type === 'mound') size = h.t < 2.0 ? 22 : h.t < 3.5 ? 31 : 42;
    else { var dd = Math.sqrt((h.x - h.x2) * (h.x - h.x2) + (h.y - h.y2) * (h.y - h.y2)); size = clamp(dd * 0.32, 30, 64); }
    var g = A.ground(cx, cy, size), rel = S.World.toRel(g[0], g[1]);
    var m = { type: h.type, x: Math.round(rel[0]), y: Math.round(rel[1]), s: size, rot: r.range(0, 6.28), pal: dominantPal(h.code) };
    return make(m, h.code, true);
  };
  function dominantPal(code) {
    var P = A.P, c = [0, 0, 0, 0], best = 0;
    for (var i = 0; i < P.n; i++) if (P.mk[i] === code) c[P.pal[i]]++;
    for (i = 1; i < 4; i++) if (c[i] > c[best]) best = i;
    return best;
  }
  /* 形を世界に足して、花びらを着地させる */
  function make(m, code, fromHover) {
    var removed = S.World.addMark(m);
    if (removed) blowAway(removed);
    var r = rec(m, code), pts = S.shapePoints(m, 7), P = A.P, rr = A.rng, i;
    var scr = pts.map(function (p) { return S.World.toScreen(p[0], p[1]); });
    var k = 0;
    if (fromHover) {
      S.petalsRelease(P, code, function () { var p = scr[k++ % scr.length]; return [p[0] + rr.range(-2, 2), p[1]]; });
    }
    /* たりない分は空からふってくる */
    for (; k < scr.length; k++) {
      var p = scr[k], sx = p[0] + rr.range(-60, 60), sy = p[1] - rr.range(120, 260);
      var pal = m.pal;
      if (S.petalsSpawnTo(P, sx, sy, rr.range(-0.2, 0.2), rr.range(0, 0.3), pal, p[0] + rr.range(-2, 2), p[1], code, 0) < 0) A.direct.push({ r: r, x: p[0], y: p[1], pal: pal, t: rr.range(0.6, 1.8) });
    }
    if (S.Audio && S.Audio.mark) S.Audio.mark(m.type);
    return r;
  }
  /* 古い形は ふわっと舞って消える */
  function blowAway(m) {
    for (var i = 0; i < A.marks.length; i++) {
      var r = A.marks[i]; if (r.m !== m) continue;
      for (var j = 0; j < r.st.length && j < 6 * 18; j += 6 * 3) S.petalsSpawn(A.P, r.st[j], r.st[j + 1] - 2, 1, A.rng.range(-0.6, 0.6), -A.rng.range(1.2, 2.2), r.st[j + 3]);
      delete A.codes[r.code]; A.marks.splice(i, 1);
      redraw();
      return;
    }
  }
  /* 地面をなでた道 → 花の道 */
  A.line = function (path) {
    var pts = [], i, P = A.P, rr = A.rng;
    for (i = 0; i < path.length; i++) {
      var g = A.ground(path[i][0], path[i][1], 8), rel = S.World.toRel(g[0], g[1]);
      pts.push([Math.round(rel[0]), Math.round(rel[1])]);
    }
    if (pts.length < 2) return null;
    var code = newCode();
    var m = { type: 'line', x: pts[0][0], y: pts[0][1], s: 10, rot: 0, pts: pts, pal: A.palAt ? A.palAt(path[0][0]) : 0 };
    return make(m, code, false);
  };
  /* 地面をちょん → 花びらが ぴょんとはねて、さくらの形にならぶ */
  A.sakura = function (x, y) {
    var size = 30 + A.rng.range(0, 8), g = A.ground(x, y, size), rel = S.World.toRel(g[0], g[1]);
    var m = { type: 'sakura', x: Math.round(rel[0]), y: Math.round(rel[1]), s: size, rot: A.rng.range(0, 6.28), pal: A.palAt ? A.palAt(x) : 0 };
    var removed = S.World.addMark(m);
    if (removed) blowAway(removed);
    var code = newCode(), r = rec(m, code), pts = S.shapePoints(m, 7), rr = A.rng;
    for (var i = 0; i < pts.length; i++) {
      var p = S.World.toScreen(pts[i][0], pts[i][1]);
      if (S.petalsSpawnTo(A.P, g[0] + rr.range(-8, 8), g[1] - rr.range(2, 14), (p[0] - g[0]) / 120 * 0.9, -rr.range(2.0, 3.4), m.pal, p[0], p[1], code, 0) < 0)
        A.direct.push({ r: r, x: p[0], y: p[1], pal: m.pal, t: rr.range(0.6, 1.4) });
    }
    if (S.Audio && S.Audio.mark) S.Audio.mark('sakura');
    return r;
  };

  /* 花の山をさがす (ちょんで花かごへ) */
  A.moundAt = function (x, y) {
    for (var i = A.marks.length - 1; i >= 0; i--) {
      var r = A.marks[i]; if (r.m.type !== 'mound') continue;
      var p = S.World.toScreen(r.m.x, r.m.y), s = r.m.s;
      var dx = (x - p[0]) / (s + 26), dy = (y - (p[1] - s * 0.25)) / (s * 0.6 + 26);
      if (dx * dx + dy * dy < 1) return r;
    }
    return null;
  };
  /* 花の山を花かごへ。花びらの位置 (飛ぶ演出用) を返す */
  A.take = function (r) {
    var i = A.marks.indexOf(r); if (i < 0) return null;
    A.marks.splice(i, 1); delete A.codes[r.code];
    S.World.removeMark(r.m);
    redraw();
    var p = S.World.toScreen(r.m.x, r.m.y);
    return { x: p[0], y: p[1] - r.m.s * 0.3, units: r.m.s < 26 ? 1 : r.m.s < 36 ? 2 : 3, pal: r.m.pal || 0 };
  };

  /* ---------- 毎フレーム ---------- */
  A.update = function (dt) {
    var P = A.P, rr = A.rng, i;
    for (i = A.hands.length - 1; i >= 0; i--) {
      var h = A.hands[i];
      h.t += dt;
      /* 指のまわりへ花びらをよびよせる */
      var want = h.type === 'mound' ? (h.t < 2 ? 40 : h.t < 3.5 ? 70 : 110) : h.type === 'ring' ? (h.t < 2.2 ? 46 : h.t < 4 ? 64 : 84) : 64;
      h.acc += dt * (h.type === 'mound' ? 34 : 40);
      while (h.acc >= 1 && h.n < want) {
        h.acc -= 1;
        var hx = h.x, hy = h.y;
        if (h.type === 'heart' && (h.n & 1)) { hx = h.x2; hy = h.y2; }
        var src = source(hx, hy, 230);
        var j = S.petalsSpawnTo(P, src[0], src[1], rr.range(-0.3, 0.3), src[3] ? -rr.range(1.4, 2.6) : rr.range(-0.2, 0.2), src[2], hx, hy, h.code, 1);
        if (j < 0) break;
        h.n++;
      }
      if (h.type === 'heart') {
        /* 2つの指のどちらのまわりをまわるか (偶数・奇数) */
        for (var q = 0; q < P.n; q++) if (P.mk[q] === h.code && P.ph[q] === 1) { var od = P.cam[q] > 0; P.tx[q] = od ? h.x2 : h.x; P.ty[q] = od ? h.y2 : h.y; }
      } else S.petalsMove(P, h.code, h.x, h.y);
    }
    for (i = A.direct.length - 1; i >= 0; i--) {
      var d = A.direct[i]; d.t -= dt;
      if (d.t <= 0) { if (A.codes[d.r.code]) stamp(d.r, d.x, d.y, depthLen(d.y), d.pal, rr.range(0, 6.28)); A.direct.splice(i, 1); }
    }
  };
  A.draw = function (ctx) {
    if (!A.layer || !A.marks.length) return;
    ctx.drawImage(A.layer, 0, A.top, A.V.VW, A.h);
  };
})();
