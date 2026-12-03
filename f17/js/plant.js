/* アサガオ — 植物のしくみ
   種 → ふくらむ → 根 → 芽（曲がったくき）→ 子葉 → 本葉 → つる（支柱へ巻きつく）→ つぼみ → 花 → 実 → 種 */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, TAU = U.TAU, PI = Math.PI;
  AG.SEED_Z = 10.2;
  var SEG = 0.9;

  function V3(x, y, z) { return { x: x, y: y, z: z }; }

  /* ---------- 根（鉢の前の壁ごしに見える 2D の枝分かれ） ---------- */
  function genRoots(rnd, sx, sy, maxDepth) {
    var roots = [], main = { pts: [[sx, sy]], start: 0, len: 0, w: 0.16 }, x = sx, y = sy, a = PI / 2, i;
    var Lm = maxDepth;
    for (i = 0; i < Lm / 0.5; i++) { a += (rnd() - 0.5) * 0.25 + (PI / 2 - a) * 0.15; x += Math.cos(a) * 0.5; y -= Math.sin(a) * 0.5; main.pts.push([x, y]); }
    main.len = Lm; roots.push(main);
    var nl = 12;
    for (var k = 0; k < nl; k++) {
      var at = 1.2 + k * (Lm - 3) / nl + rnd() * 0.6, idx = Math.min(main.pts.length - 1, Math.round(at / 0.5));
      var bp = main.pts[idx], side = (k % 2 ? 1 : -1) * (rnd() < 0.85 ? 1 : -1);
      var lat = { pts: [[bp[0], bp[1]]], start: at + 0.8, len: (2.5 + rnd() * 4.5) * (1 - k / nl * 0.5), w: 0.08 };
      var la = side > 0 ? -0.35 - rnd() * 0.5 : PI + 0.35 + rnd() * 0.5, lx = bp[0], ly = bp[1];
      for (i = 0; i < lat.len / 0.45; i++) {
        la += (rnd() - 0.5) * 0.3; var dn = Math.sin(la) < 0.8 ? 0.06 : 0; la += side > 0 ? dn : -dn;
        lx += Math.cos(la) * 0.45; ly -= Math.abs(Math.sin(la)) * 0.45 + 0.05; lat.pts.push([lx, ly]);
      }
      roots.push(lat);
    }
    return roots;
  }

  /* ---------- 植物 ---------- */
  var Plant = AG.Plant = function (ci, variety, seed) {
    var P = AG.pot;
    this.ci = ci; this.C = AG.FLOWER_COLORS[ci]; this.variety = variety || 0; this.seedNo = seed;
    this.rnd = U.rng(seed * 7 + 3);
    this.seed = V3(0, P.soilY - 1.35, AG.SEED_Z);
    this.stage = 'none';
    this.gm = { plant: 0, swell: 0, root: 0, emerge: 0, straight: 0, open: 0, green: 0 };
    this.hypH = 4.6;
    this.coat = { on: true, x: 0, y: 0, z: 0, vy: 0, falling: false, ground: false, rot: 0 };
    this.vines = []; this.nodes = []; this.flowers = []; this.support = null;
    this.roots = genRoots(this.rnd, this.seed.x, this.seed.y - 0.25, 14);
    this.rootGrow = 0;
    this.water = 0.4; this.stress = 0; this.time = 0; this.events = [];
    this.cotNode = V3(this.seed.x, this.seed.y, this.seed.z);
    this.cotDir = V3(0, 1, 0);
    this.cotLen = 2.5;
    this.hypPts = [];
    this.nightK = 0;
  };
  var PP = Plant.prototype;

  PP.emit = function (type, data) { this.events.push({ type: type, d: data }); };

  /* ---------- 下胚軸（芽のくき）：フック形で土を押し上げ、まっすぐ立つ ---------- */
  PP.updateHypocotyl = function () {
    var gm = this.gm, S = this.seed, soilD = AG.pot.soilY - S.y;
    var e = gm.emerge, k = gm.straight;
    var rH = 0.42;
    var a = U.lerp(0.05, soilD + 1.4, U.smooth(e)) + k * (this.hypH - 1.4);
    var phi = PI * (1 - U.smooth(k)) * U.smooth(e * 3);
    var dH = V3(1, 0, 0.15); U.norm3(dH);
    var pts = this.hypPts; pts.length = 0;
    var n = Math.max(2, Math.ceil(a / 0.45)), i;
    for (i = 0; i <= n; i++) pts.push(V3(S.x, S.y + a * i / n, S.z));
    var top = pts[pts.length - 1];
    var na = 8;
    var cx = top.x + dH.x * rH, cz = top.z + dH.z * rH;
    var end = top, tx = 0, ty = 1, tz = 0;
    for (i = 1; i <= na; i++) {
      var al = phi * i / na;
      end = V3(cx - dH.x * rH * Math.cos(al), top.y + rH * Math.sin(al), cz - dH.z * rH * Math.cos(al));
      pts.push(end);
      tx = dH.x * Math.sin(al); ty = Math.cos(al); tz = dH.z * Math.sin(al);
    }
    /* 風でわずかにゆれる */
    if (k > 0.5 && this.vines.length === 0) {
      var sw = Math.sin(this.time * 1.3) * 0.08 * k;
      end.x += sw;
    }
    this.cotNode = end; this.cotDir = U.norm3(V3(tx, ty, tz));
  };

  /* ---------- つる ---------- */
  function Vine(plant, base, maxL, opts) {
    this.plant = plant; this.base = base; this.L = 0; this.Lt = 0; this.maxL = maxL;
    this.pts = []; this.guide = null; this.helix = null; this.capS = 0; this.lower = null;
    this.free = 7.5; this.nutPh = plant.rnd() * TAU; this.reach = 0; this.reachTo = null;
    this.gi = opts && opts.gi !== undefined ? opts.gi : 0;
    this.parentNode = opts && opts.parentNode;
    this.speed = 0; this.side = opts && opts.side || 0;
    this.addPoint(base);
  }
  Vine.prototype.addPoint = function (p) {
    this.pts.push({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, tx: p.x, ty: p.y, tz: p.z, cx: p.x, cy: p.y, cz: p.z, rel: 0, att: 0 });
  };
  AG.Vine = Vine;

  /* 3次ベジェの弧長表 */
  function bez(p0, p1, p2, p3, n) {
    var tab = [], L = 0, prev = null;
    for (var i = 0; i <= n; i++) {
      var t = i / n, it = 1 - t, a = it * it * it, b = 3 * it * it * t, c = 3 * it * t * t, d = t * t * t;
      var p = V3(a * p0.x + b * p1.x + c * p2.x + d * p3.x, a * p0.y + b * p1.y + c * p2.y + d * p3.y, a * p0.z + b * p1.z + c * p2.z + d * p3.z);
      if (prev) L += Math.sqrt((p.x - prev.x) * (p.x - prev.x) + (p.y - prev.y) * (p.y - prev.y) + (p.z - prev.z) * (p.z - prev.z));
      p.s = L; tab.push(p); prev = p;
    }
    return { tab: tab, len: L };
  }
  function bezAt(bz, s, out) {
    var tab = bz.tab, i = 1;
    while (i < tab.length - 1 && tab[i].s < s) i++;
    var a = tab[i - 1], b = tab[i], t = U.clamp((s - a.s) / Math.max(1e-6, b.s - a.s), 0, 1);
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
    out.cx = out.x; out.cy = out.y; out.cz = out.z;
    var tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z, l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    out.tx = tx / l; out.ty = ty / l; out.tz = tz / l;
    return out;
  }

  /* 支柱をつかむ：下の部分はなめらかな曲線、そこから先はらせん */
  Vine.prototype.capture = function (support) {
    var gd = support.guides[this.gi]; if (!gd) return;
    var B = this.base;
    var near = { x: B.x, y: B.y, z: B.z };
    this.helix = support.helixFor(this.gi, near);
    this.guide = gd;
    var h0 = AG.helixAt(this.helix, 0, {});
    var dx = h0.x - B.x, dy = h0.y - B.y, dz = h0.z - B.z, D = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var up = this.parentNode ? V3(dx / D * 0.5, 0.8, dz / D * 0.5) : V3(0, 1, 0);
    var p1 = V3(B.x + up.x * D * 0.4, B.y + up.y * D * 0.4, B.z + up.z * D * 0.4);
    var p2 = V3(h0.x - h0.tx * D * 0.35, h0.y - h0.ty * D * 0.35, h0.z - h0.tz * D * 0.35);
    this.lower = bez(B, p1, p2, V3(h0.x, h0.y, h0.z), 24);
    this.capS = this.lower.len;
    this.maxL = Math.min(this.maxL, this.capS + this.helix.total + 14);
  };

  var tmpA = {}, tmpB = {};
  /* 弧長 s の目標位置（中心・外向きも） */
  Vine.prototype.target = function (s, t, out) {
    var L = this.L, plant = this.plant;
    if (!this.helix) return null;
    var sEnd = Math.max(this.capS, Math.min(L - this.free, this.capS + this.helix.total - 0.01));
    if (s <= this.capS) { bezAt(this.lower, s, out); out.att = 1; return out; }
    if (s <= sEnd) { AG.helixAt(this.helix, s - this.capS, out); out.att = 1; return out; }
    /* 先端：らせんの接線方向へ伸び、ぐるぐる探しながら外へふくらむ */
    var E = sEnd <= this.capS ? bezAt(this.lower, this.capS, tmpA) : AG.helixAt(this.helix, sEnd - this.capS, tmpA);
    var d = s - sEnd, f = Math.max(4, this.free), q = d / f;
    var ox = E.x - E.cx, oz = E.z - E.cz, ol = Math.sqrt(ox * ox + oz * oz) || 1; ox /= ol; oz /= ol;
    var ph = this.nutPh + t * 0.8;
    var over = Math.max(0, L - (this.capS + this.helix.total));
    var droop = U.sstep(4, 16, over);
    var gx = this.guide ? this.helix.H[this.helix.n * 3 - 3] - this.helix.H[this.helix.n * 3 - 6] : 0;
    out.x = E.x + E.tx * d + (Math.sin(ph) * 0.3 + ox * 0.35) * d * q;
    out.y = E.y + E.ty * d * (1 - droop * 0.6 * q) + (0.25 - droop * 0.9) * d * q;
    out.z = E.z + E.tz * d + (Math.cos(ph) * 0.3 + oz * 0.35) * d * q;
    out.cx = E.cx; out.cy = E.cy + d * 0.5; out.cz = E.cz;
    out.tx = E.tx; out.ty = E.ty; out.tz = E.tz; out.att = 0;
    return out;
  };

  /* 支柱がないとき：上へ伸びながら先がゆっくり円をえがく（回旋運動） */
  Vine.prototype.freeShape = function (t) {
    var pts = this.pts, n = pts.length, L = Math.max(this.L, 0.01), B = this.base;
    var amp = 0.22 + U.sstep(5, 24, L) * 0.63, droop = U.sstep(26, 55, L) * 0.9;
    var Ls = AG.light.L;
    var ph = this.nutPh + t * 0.85;
    var x = B.x, y = B.y, z = B.z, i;
    var rx = 0, rz = 0;
    if (this.reachTo) { rx = this.reachTo.x - B.x; rz = this.reachTo.z - B.z; var rl = Math.sqrt(rx * rx + rz * rz) || 1; rx = rx / rl * this.reach * 1.4; rz = rz / rl * this.reach * 1.4; }
    for (i = 0; i < n; i++) {
      var s = Math.min(i * SEG, L), fr = s / L;
      if (i > 0) {
        var ds = Math.min(SEG, L - (i - 1) * SEG);
        var dx = Ls.x * 0.12 * fr + Math.sin(ph - fr * 1.2) * amp * fr * fr + rx * fr;
        var dz = Ls.z * 0.06 * fr + Math.cos(ph - fr * 1.2) * amp * fr * fr + rz * fr;
        var dy = 1 - droop * fr * fr * 1.6;
        /* 先端はうなずくように曲がり、まわりながら支えをさがす */
        var tipK = U.sstep(L - 3.2, L, s) * U.sstep(2, 6, L) * 1.1;
        dx += Math.sin(ph) * tipK; dz += Math.cos(ph) * tipK; dy -= tipK * 0.55;
        var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        x += dx / dl * ds; y += dy / dl * ds; z += dz / dl * ds;
      }
      var p = pts[i]; p.tx = x; p.ty = y; p.tz = z; p.cx = x; p.cy = y; p.cz = z; p.att = 0;
    }
  };

  Vine.prototype.update = function (dt, t) {
    var plant = this.plant;
    /* 伸びる */
    if (this.L < this.Lt) {
      var gap = this.Lt - this.L;
      var sp = Math.min(gap, (2.2 + gap * 0.9) * dt);
      this.L = Math.min(this.maxL, this.L + sp);
      this.speed = sp / dt;
    } else this.speed = 0;
    var need = Math.floor(this.L / SEG) + 2;
    while (this.pts.length < need) { var last = this.pts[this.pts.length - 1]; this.addPoint(last); }
    var pts = this.pts, n = pts.length, i;
    if (this.parentNode) { var bp = this.parentNode.pos; if (bp) { this.base.x = bp.x; this.base.y = bp.y; this.base.z = bp.z; } }
    if (!this.helix) this.freeShape(t);
    else {
      for (i = 0; i < n; i++) {
        var s = Math.min(i * SEG, this.L);
        var o = this.target(s, t, tmpB), p = pts[i];
        p.tx = o.x; p.ty = o.y; p.tz = o.z; p.cx = o.cx; p.cy = o.cy; p.cz = o.cz; p.att = o.att;
      }
    }
    /* ばね：つかんだ部分はしっかり、先はゆらゆら */
    var wind = AG.wind || 0;
    for (i = 0; i < n; i++) {
      var q = pts[i];
      if (i === 0) { q.x = this.base.x; q.y = this.base.y; q.z = this.base.z; q.vx = q.vy = q.vz = 0; continue; }
      var freeK = q.att ? 0 : Math.min(1, (i * SEG) / 30 + 0.3);
      var k = q.att ? 70 : 26, c = q.att ? 13 : 6.5;
      var sw = Math.sin(t * 1.4 + i * 0.12) * wind * 0.5 * freeK;
      var ax = (q.tx + sw - q.x) * k - q.vx * c, ay = (q.ty - q.y) * k - q.vy * c, az = (q.tz - q.z) * k - q.vz * c;
      q.vx += ax * dt; q.vy += ay * dt; q.vz += az * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    }
    /* 支柱の中心から見た前後（描く順番のため） */
    var Vw = AG.light.Vw;
    for (i = 0; i < n; i++) { var r = pts[i]; r.rel = (r.x - r.cx) * Vw.x + (r.y - r.cy) * Vw.y + (r.z - r.cz) * Vw.z; }
  };

  /* s の位置（実際の点を補間） */
  Vine.prototype.posAt = function (s, out) {
    var pts = this.pts, f = s / SEG, i = Math.floor(f);
    if (i >= pts.length - 1) { var l = pts[pts.length - 1]; out.x = l.x; out.y = l.y; out.z = l.z; out.cx = l.cx; out.cy = l.cy; out.cz = l.cz; return out; }
    if (i < 0) i = 0;
    var a = pts[i], b = pts[i + 1], t = f - i;
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
    out.cx = a.cx + (b.cx - a.cx) * t; out.cy = a.cy + (b.cy - a.cy) * t; out.cz = a.cz + (b.cz - a.cz) * t;
    out.dx = b.x - a.x; out.dy = b.y - a.y; out.dz = b.z - a.z;
    return out;
  };

  /* ---------- 節（葉・花のつくところ） ---------- */
  PP.makeNodes = function (vine, first) {
    var rnd = this.rnd, s = first ? 1.0 : 3.5, k = 0, side = rnd() < 0.5 ? 1 : -1;
    var az = rnd() * TAU;
    while (s < vine.maxL + 20 && k < 60) {
      var idx = first ? k : k + 3;
      var blade = Math.min(12.4, 4.6 + idx * 1.4) * (0.92 + rnd() * 0.16);
      var node = {
        vine: vine, s: s, k: k, side: side, az: az, set: idx < 2 ? 0 : 1 + Math.floor(rnd() * 4),
        blade: blade, leafG: 0, leafT: 0, born: false, pos: V3(0, 0, 0), out: V3(0, 0, 1),
        flower: null, canFlower: idx >= 4 && rnd() < 0.88, swayPh: rnd() * TAU, tw: (rnd() - 0.5) * 0.5
      };
      vine.nodes = vine.nodes || []; vine.nodes.push(node); this.nodes.push(node);
      s += first ? Math.min(7.4, 2.6 + k * 1.25) + rnd() * 0.6 : 6.6 + rnd() * 1.2;
      side = -side; az += 2.4; k++;
    }
  };

  PP.addMainVine = function () {
    var v = new Vine(this, this.cotNode, 60);
    this.vines.push(v); this.makeNodes(v, true);
    return v;
  };

  /* 支柱を立てた：つるがそちらへ傾き、ふれたら巻きつく */
  PP.setSupport = function (sup) {
    this.support = sup;
    var main = this.vines[0];
    if (!main) return;
    main.maxL = 400;
    var gd = sup.guides[0], g0 = gd.pts[0];
    main.reachTo = g0;
  };

  PP.addSideVine = function (gi, node) {
    var v = new Vine(this, V3(node.pos.x, node.pos.y, node.pos.z), 120, { gi: gi, parentNode: node, side: gi });
    v.capture(this.support);
    this.vines.push(v); this.makeNodes(v, false);
    v.Lt = 2;
    return v;
  };

  /* ---------- 成長（ゲームから呼ぶ） ---------- */
  PP.totalLen = function () { var s = 0; for (var i = 0; i < this.vines.length; i++) s += this.vines[i].L; return s; };
  PP.maxTotal = function () { var s = 0; for (var i = 0; i < this.vines.length; i++) s += this.vines[i].maxL; return s; };
  /* 伸ばす量を、伸びられるつるへ配る */
  PP.grow = function (cm) {
    var vs = this.vines, i, room = [], tot = 0;
    for (i = 0; i < vs.length; i++) { var r = Math.max(0, vs[i].maxL - vs[i].Lt); room.push(r); tot += r; }
    if (tot <= 0) return 0;
    var given = Math.min(cm, tot);
    for (i = 0; i < vs.length; i++) {
      var share = i === 0 ? 1.4 : 1;
      vs[i].Lt = Math.min(vs[i].maxL, vs[i].Lt + given * share * room[i] / tot);
    }
    return given;
  };
  PP.growthRoom = function () { var r = 0; for (var i = 0; i < this.vines.length; i++) r += Math.max(0, this.vines[i].maxL - this.vines[i].Lt); return r; };

  /* ---------- 花 ---------- */
  PP.addBud = function (node) {
    var fl = {
      node: node, state: 'bud', b: 0.02, e: 0, t: 0, w: 0, pod: 0, dry: 0, split: 0,
      ph: this.rnd() * TAU, seed: (this.rnd() * 1000) | 0, spr: null, key: '', R: 5.2 + this.rnd() * 0.9,
      axis: V3(0, 1, 0), base: V3(0, 0, 0), sx: 0, sy: 0, scr: 0, openDelay: 0, pick: 0, tapT: 0, nod: 0,
      variety: this.variety, seeds: 4 + Math.floor(this.rnd() * 3), fall: null
    };
    node.flower = fl; this.flowers.push(fl);
    this.emit('bud', fl);
    return fl;
  };
  PP.budCandidates = function () {
    var out = [];
    for (var i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i];
      if (n.born && n.canFlower && !n.flower && n.leafG > 0.85 && n.vine.L - n.s > 9) out.push(n);
    }
    return out;
  };
  PP.countState = function (st, extra) {
    var c = 0;
    for (var i = 0; i < this.flowers.length; i++) { var f = this.flowers[i]; if (f.state === st && (!extra || extra(f))) c++; }
    return c;
  };

  /* ---------- 毎フレーム ---------- */
  PP.update = function (dt, env) {
    this.time += dt;
    var t = this.time, gm = this.gm, i;
    var P = AG.pot;
    /* 水の具合 → しおれ */
    this.water = P.rootWater(this.rootDepth());
    var thirsty = this.stage === 'grow' ? U.sstep(0.3, 0.13, this.water) : 0;
    this.stress = U.approach(this.stress, thirsty, thirsty > this.stress ? 0.5 : 1.6, dt);
    this.nightK = AG.sky.nightK;

    if (this.stage !== 'none' && this.stage !== 'seed') this.updateHypocotyl();
    /* 根はくきと一緒に伸びる */
    var rootTarget = gm.root * 3 + gm.emerge * 3 + Math.min(10, this.totalLen() * 0.06) + gm.open * 1.5;
    this.rootGrow = U.approach(this.rootGrow, rootTarget, 0.8, dt);
    P.rootDepth = this.rootDepth();

    /* 種の皮がはずれて落ちる */
    var co = this.coat;
    if (co.falling && !co.ground) {
      co.vy -= 60 * dt; co.y += co.vy * dt; co.x += co.vx * dt; co.rot += dt * 6;
      if (co.y < P.soilY + 0.15) { co.y = P.soilY + 0.15; co.ground = true; this.emit('coat', co); }
    }

    for (i = 0; i < this.vines.length; i++) {
      var v = this.vines[i];
      if (i === 0) { v.base.x = this.cotNode.x; v.base.y = this.cotNode.y; v.base.z = this.cotNode.z; }
      /* まだ巻きついていない：支柱へ手をのばす */
      if (!v.helix && v.reachTo) {
        v.reach = Math.min(1, v.reach + dt * 0.9);
        var tip = v.pts[v.pts.length - 1];
        var dx = tip.x - v.reachTo.x, dz = tip.z - v.reachTo.z;
        if ((v.reach >= 1 && v.L > 6) || (Math.sqrt(dx * dx + dz * dz) < 2.2 && v.L > 6)) { v.capture(this.support); this.emit('capture', v); }
      }
      v.update(dt, t);
    }
    /* 節：位置と葉の展開 */
    var tmp = {};
    for (i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i], vv = n.vine;
      if (vv.L < n.s + 0.6) continue;
      vv.posAt(n.s, tmp);
      n.pos.x = tmp.x; n.pos.y = tmp.y; n.pos.z = tmp.z;
      n.cx = tmp.cx; n.cy = tmp.cy; n.cz = tmp.cz;
      if (!n.born) { n.born = true; this.emit('leaf', n); }
      var target = U.sstep(0.6, 11, vv.L - n.s);
      var rate = vv.speed > 4 ? 1.1 : 0.55;
      n.leafG = Math.min(target, n.leafG + dt * rate);
      if (n.leafG < target * 0.2) n.leafG = Math.max(n.leafG, 0);
      n.leafT += dt;
    }
    this.updateFlowers(dt, env);
  };

  PP.rootDepth = function () { return 2 + Math.min(14, this.rootGrow); };

  PP.updateFlowers = function (dt, env) {
    var fl = this.flowers, i, light = AG.light.amount, ok = this.water > 0.15 ? 1 : 0.4;
    for (i = 0; i < fl.length; i++) {
      var f = fl[i];
      if (f.tapT > 0) f.tapT -= dt;
      switch (f.state) {
        case 'bud':
          f.b = Math.min(1, f.b + dt * 0.07 * ok * (0.4 + light) * (env.budBoost || 1));
          /* 夜のあいだに、大きくなったつぼみはぐっと伸びる（朝に咲く準備） */
          if (this.nightK > 0.6 && f.b > 0.5) f.b = Math.min(1, f.b + dt * 0.09);
          if (this.nightK > 0.6 && f.b > 0.92) f.state = 'night';
          break;
        case 'night':
          f.b = Math.min(1, f.b + dt * 0.1);
          if (this.nightK > 0.3) f.e = Math.min(1, f.e + dt * 0.35);
          if (f.openDelay > 0) { f.openDelay -= dt; if (f.openDelay <= 0) { f.state = 'opening'; this.emit('opening', f); } }
          break;
        case 'opening':
          f.t = Math.min(1, f.t + dt / 2.6);
          if (f.t >= 1) { f.state = 'open'; f.openT = 0; this.emit('open', f); }
          break;
        case 'open':
          f.openT += dt;
          if (f.wiltDelay !== undefined) { f.wiltDelay -= dt; if (f.wiltDelay <= 0) { f.state = 'wilting'; this.emit('wilting', f); } }
          break;
        case 'wilting':
          f.w = Math.min(1, f.w + dt / 3.2);
          if (f.w >= 1) { f.state = 'wilted'; f.wiltedT = 0; }
          break;
        case 'wilted':
          f.wiltedT += dt;
          if (f.wiltedT > 16) this.dropCorolla(f, false);
          break;
        case 'pod':
          f.pod = Math.min(1, f.pod + dt * 0.08 * ok * (0.5 + light));
          if (f.pod >= 1) f.dry = Math.min(1, f.dry + dt * 0.07 * (0.5 + light));
          break;
        case 'split':
          f.split = Math.min(1, f.split + dt * 2);
          break;
      }
      if (f.fall) {
        var c = f.fall; c.vy -= 40 * dt; c.y += c.vy * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.rot += c.vr * dt; c.t += dt;
        if (c.y < AG.pot.soilY + 0.5 && Math.abs(c.x) < 11 && Math.abs(c.z) < 11) { c.y = AG.pot.soilY + 0.5; c.vy = 0; c.vx *= 0.5; c.vz *= 0.5; c.vr = 0; c.ground = true; }
        if (c.y < AG.pot.deckY + 0.5) { c.y = AG.pot.deckY + 0.5; c.vy = 0; c.vx = 0; c.vz = 0; c.vr = 0; c.ground = true; }
        if (c.t > 26) f.fall = null;
      }
    }
  };

  /* しぼんだ花がとれる（つみとる / 自然に落ちる） → 実がふくらみはじめる */
  PP.dropCorolla = function (f, picked) {
    if (f.state !== 'wilted' && f.state !== 'wilting') return false;
    f.state = 'pod'; f.pod = 0.02;
    if (!picked) f.fall = { x: f.base.x, y: f.base.y + 1.5, z: f.base.z, vx: (Math.random() - 0.5) * 3, vy: 2, vz: 2, rot: 0, vr: (Math.random() - 0.5) * 3, t: 0, ax: f.axis };
    this.emit(picked ? 'pick' : 'drop', f);
    return true;
  };
  PP.splitPod = function (f) {
    if (f.state !== 'pod' || f.dry < 0.98) return false;
    f.state = 'split'; f.split = 0;
    this.emit('split', f);
    return true;
  };

  /* 夜明け：夜のつぼみを順に開かせる */
  PP.dawn = function () {
    var list = [], i;
    for (i = 0; i < this.flowers.length; i++) if (this.flowers[i].state === 'night' || (this.flowers[i].state === 'bud' && this.flowers[i].b > 0.95)) list.push(this.flowers[i]);
    list.sort(function (a, b) { return a.base.y - b.base.y; });
    for (i = 0; i < list.length; i++) { list[i].state = 'night'; list[i].e = Math.max(list[i].e, 0.8); list[i].openDelay = 0.4 + i * 0.75; }
    return list.length;
  };
  /* 昼：開いた花を順にしぼませる */
  PP.noon = function () {
    var n = 0;
    for (var i = 0; i < this.flowers.length; i++) { var f = this.flowers[i]; if (f.state === 'open') { f.wiltDelay = 0.2 + n * 0.9; n++; } }
    return n;
  };

  /* ---------- 発芽の進行（ゲームから呼ぶ） ---------- */
  PP.germUpdate = function (dt, water, light) {
    var gm = this.gm;
    switch (this.stage) {
      case 'seed':
        /* 水が種のところまでしみると、ふくらむ */
        if (AG.pot.wet[1] > 0.42 || AG.pot.wet[2] > 0.42) { this.stage = 'swell'; this.emit('swell'); }
        break;
      case 'swell':
        gm.swell = Math.min(1, gm.swell + dt / 2.2);
        if (gm.swell >= 1) { this.stage = 'root'; this.emit('root'); }
        break;
      case 'root':
        gm.root = Math.min(1, gm.root + dt / 2.6);
        if (gm.root >= 0.6 && water > 0.25) { this.stage = 'emerge'; this.emit('emerge'); }
        break;
      case 'emerge':
        gm.root = Math.min(1, gm.root + dt / 2.6);
        gm.emerge = Math.min(1, gm.emerge + dt / (water > 0.22 ? 3.4 : 9));
        if (gm.emerge > 0.55 && !this.crackT) { this.crackT = 1; this.emit('crack'); }
        if (gm.emerge >= 1) { this.stage = 'straight'; }
        break;
      case 'straight':
        gm.straight = Math.min(1, gm.straight + dt / 2.0);
        if (gm.straight >= 1) { this.stage = 'open'; this.emit('needLight'); }
        break;
      case 'open':
        /* 光が当たると子葉がひらいて緑になる */
        if (light > 0.45) {
          if (gm.open === 0) this.emit('cotyOpen');
          gm.open = Math.min(1, gm.open + dt / 2.4);
          gm.green = Math.min(1, gm.green + dt / 3.2);
          if (gm.open > 0.25 && this.coat.on) {
            this.coat.on = false; this.coat.falling = true;
            var c = this.cotNode; this.coat.x = c.x + 0.5; this.coat.y = c.y + 0.8; this.coat.z = c.z + 0.3; this.coat.vy = 4; this.coat.vx = 2.2;
            this.emit('coatOff');
          }
        } else gm.green = Math.min(1, gm.green + dt / 30);
        if (gm.open >= 1) { this.stage = 'grow'; this.addMainVine(); this.emit('grow'); }
        break;
      case 'grow':
        gm.green = Math.min(1, gm.green + dt / 3);
        break;
    }
  };
})(window);
