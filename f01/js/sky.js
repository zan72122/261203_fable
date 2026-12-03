/* はなび — 案5「よぞらの おもいで」の空
   ・月：本物の日付で満ち欠け。満月の夜はうさぎの影と「月見の玉」
   ・星座：「ぴったり」の金の星が下絵の点に入り、そろうと動物が空を歩いて、おみやげを落とす（保存）
   ・おもいでぼし：咲いた花が、その色と形の小さな星になって残る。同じ色が3つで線がつながる（保存）
   ・流れ星：「ぴったり」が3回つづくと横切る。さわると次の玉が「にじの玉」に
   ・しめのスターマイン：12発ごと（または三つ星が3つ）に、その回の色と形で組んだ連発。空はまっさらに戻る */
(function () {
  'use strict';
  var HB = window.HB, C = HB.COL, TAU = HB.TAU, css = HB.css, mix = HB.mix, clamp = HB.clamp, rand = HB.rand;
  var SH = HB.shells, FW = HB.fw, AU = HB.audio, SV = HB.save, CR = HB.craft;
  var SK = HB.sky = {};
  var S = SV.S;
  var L = null;

  /* ---------------- 月 ---------------- */
  var SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14);
  SK.moonPhase = function () {
    if (SV.params.moon !== undefined) return ((parseFloat(SV.params.moon) || 0) % 1 + 1) % 1;
    var d = (SV.now() - NEW0) / 86400000;
    return ((d / SYN) % 1 + 1) % 1;
  };
  SK.isFull = function () { return Math.abs(SK.moonPhase() - 0.5) < 0.034; };
  function moonPos() { return { x: L.W * 0.885, y: L.horizon * 0.13, r: 17 * L.U }; }
  var moonSpr = null, moonKey = '';
  function buildMoon(p) {
    var m = moonPos(), r = m.r, n = Math.ceil(r * 2 * L.S) + 4, cv = HB.canvas(n, n), g = cv.getContext('2d');
    g.setTransform(L.S, 0, 0, L.S, 0, 0); g.translate(n / L.S / 2, n / L.S / 2);
    /* 影の部分もうっすら（地球照） */
    g.fillStyle = 'rgba(70,80,110,0.28)';
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    var waxing = p < 0.5, q = waxing ? p : 1 - p, k = Math.cos(q * TAU), sgn = waxing ? 1 : -1, i, a;
    if (q > 0.012) {
      g.beginPath();
      for (i = 0; i <= 24; i++) { a = -Math.PI / 2 + i / 24 * Math.PI; g.lineTo(sgn * r * Math.cos(a), r * Math.sin(a)); }
      for (i = 24; i >= 0; i--) { a = -Math.PI / 2 + i / 24 * Math.PI; g.lineTo(sgn * k * r * Math.cos(a), r * Math.sin(a)); }
      g.closePath();
      var gd = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      gd.addColorStop(0, '#fffbe6'); gd.addColorStop(1, '#e8dcae');
      g.fillStyle = gd; g.fill();
      /* 海（うすいもよう） */
      g.save(); g.clip();
      g.fillStyle = 'rgba(170,160,130,0.35)';
      g.beginPath(); g.arc(-r * 0.25, -r * 0.2, r * 0.28, 0, TAU); g.fill();
      g.beginPath(); g.arc(r * 0.3, r * 0.25, r * 0.22, 0, TAU); g.fill();
      if (Math.abs(p - 0.5) < 0.034) {
        /* 満月：うさぎの影 */
        g.fillStyle = 'rgba(150,135,105,0.6)';
        g.beginPath(); g.ellipse(r * 0.05, r * 0.2, r * 0.36, r * 0.27, 0, 0, TAU); g.fill();
        g.beginPath(); g.arc(r * 0.34, -r * 0.08, r * 0.17, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(r * 0.3, -r * 0.42, r * 0.06, r * 0.24, 0.25, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(r * 0.44, -r * 0.4, r * 0.06, r * 0.22, 0.55, 0, TAU); g.fill();
      }
      g.restore();
    }
    return cv;
  }
  function drawMoon(ctx, time) {
    var p = SK.moonPhase(), key = (p * 200 | 0) + '_' + L.W + '_' + L.H + '_' + L.S;
    if (key !== moonKey) { HB.free(moonSpr); moonSpr = buildMoon(p); moonKey = key; }
    var m = moonPos(), lit = 1 - Math.abs(p - 0.5) * 2, lf = 0.5 - 0.5 * Math.cos(p * TAU);
    if (lf > 0.02) {
      var gr = m.r * (3 + 2 * lf), gd = ctx.createRadialGradient(m.x, m.y, m.r * 0.6, m.x, m.y, gr);
      gd.addColorStop(0, 'rgba(255,246,210,' + (0.16 * lf).toFixed(3) + ')'); gd.addColorStop(1, 'rgba(255,246,210,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gd; ctx.fillRect(m.x - gr, m.y - gr, gr * 2, gr * 2);
      /* 水にうつる月の道 */
      var hz = L.horizon;
      for (var i = 0; i < 9; i++) {
        var y = hz + (4 + i * 7) * L.U, w = (6 + i * 1.6 + Math.sin(time * 1.3 + i) * 2) * L.U;
        ctx.fillStyle = 'rgba(255,240,200,' + (0.09 * lf * (1 - i / 10)).toFixed(3) + ')';
        ctx.fillRect(m.x - w, y, w * 2, 1.4 * L.U);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    var n = moonSpr.width / L.S;
    ctx.drawImage(moonSpr, m.x - n / 2, m.y - n / 2, n, n);
    return lit;
  }

  /* ---------------- 星座（8つの動物） ---------------- */
  var CONS = [
    { /* うさぎ */ p: [[-0.25, -1], [-0.1, -0.3], [0.15, -0.95], [0.12, -0.3], [-0.35, 0], [0.4, -0.05], [0.7, 0.4], [0.2, 0.75], [-0.5, 0.7], [-0.75, 0.3]], l: [[0, 1], [2, 3], [1, 4], [3, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 4]], c: [255, 200, 230] },
    { /* ねこ */ p: [[-0.6, -0.9], [-0.35, -0.45], [0.35, -0.45], [0.6, -0.9], [0.75, -0.2], [0.55, 0.4], [0, 0.6], [-0.55, 0.4], [-0.75, -0.2]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 0]], c: [255, 230, 150] },
    { /* くじら */ p: [[-1, 0.1], [-0.6, -0.35], [0, -0.45], [0.5, -0.3], [0.75, 0], [0.6, 0.35], [0, 0.45], [-0.6, 0.35], [0.95, -0.4], [1.0, 0.3], [-0.55, -0.8]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [4, 8], [4, 9], [1, 10]], c: [150, 220, 255] },
    { /* ことり */ p: [[-0.9, 0], [-0.4, -0.4], [0.2, -0.45], [0.55, -0.75], [0.8, -0.45], [0.6, 0], [0.1, 0.35], [-0.5, 0.3], [1.0, -0.5]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [4, 8]], c: [200, 255, 190] },
    { /* さかな */ p: [[-0.6, 0], [-0.2, -0.4], [0.3, -0.35], [0.7, 0], [0.3, 0.35], [-0.2, 0.4], [-0.95, -0.4], [-0.95, 0.4]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 7], [7, 0]], c: [170, 200, 255] },
    { /* かめ */ p: [[-0.6, 0.1], [-0.3, -0.4], [0.3, -0.4], [0.6, 0.1], [0.9, -0.05], [-0.45, 0.45], [0.45, 0.45], [-0.9, 0.2]], l: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [0, 5], [3, 6], [0, 7]], c: [190, 255, 220] },
    { /* りす */ p: [[0.3, -0.6], [0.5, -0.9], [0.55, -0.35], [0.4, 0.3], [0.1, 0.7], [-0.3, 0.5], [-0.7, 0], [-0.6, -0.6], [-0.2, -0.85]], l: [[1, 0], [0, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]], c: [255, 205, 160] },
    { /* くま */ p: [[-0.6, -0.75], [-0.35, -0.55], [0.35, -0.55], [0.6, -0.75], [0.7, -0.1], [0.45, 0.5], [-0.45, 0.5], [-0.7, -0.1], [0, 0.12]], l: [[0, 1], [1, 2], [2, 3], [1, 7], [2, 4], [4, 5], [5, 6], [6, 7]], c: [255, 220, 190] }
  ];
  SK.CONS_N = CONS.length;
  var SLOT = [[0.13, 0.22], [0.33, 0.12], [0.56, 0.1], [0.73, 0.3], [0.1, 0.5], [0.9, 0.48], [0.28, 0.4], [0.68, 0.52]];
  var CONS_DAY = 2;
  function consScale() { return Math.min(L.W, L.horizon * 1.4) * 0.058; }
  function consPt(ci, j) {
    var sl = SLOT[ci], c = CONS[ci].p[j], s = consScale();
    return { x: sl[0] * L.W + c[0] * s, y: sl[1] * L.horizon + c[1] * s };
  }
  function consFull(ci) { return (1 << CONS[ci].p.length) - 1; }
  function consToday() {
    var t = SV.today();
    if (S.consDay !== t) { S.consDay = t; S.consN = 0; }
    return S.consN;
  }

  /* ---------------- 天の川（星座がそろった日や、そろいきったあとの金の星） ---------------- */
  var milky = [];
  function buildMilky() {
    milky = [];
    var rnd = HB.rng(808);
    for (var i = 0; i < 600; i++) {
      var u = rnd(), off = (rnd() + rnd() + rnd() - 1.5) * 0.09;
      milky.push({ x: (0.02 + u * 0.96) * L.W, y: (0.62 - u * 0.5 + off) * L.horizon, r: (0.4 + rnd() * 0.8) * L.U, ph: rnd() * TAU, c: rnd() < 0.3 ? [255, 230, 190] : [220, 230, 255] });
    }
  }

  /* ---------------- 動いているもの ---------------- */
  var flyers = [];      /* 金の星が星座・天の川へ飛ぶ */
  var walker = null;    /* 空を歩く動物 */
  var shooting = null;  /* 流れ星 */
  var memFx = [];       /* おもいでぼしのきらめき */
  var finale = null;
  var strollT = 0;

  SK.layout = function (layout) { L = layout; buildMilky(); moonKey = ''; };

  /* 「ぴったり」の金の星 → いちばん近い空き点へ */
  SK.addGoldStar = function (x, y) {
    var ci = S.cons;
    if (ci < CONS.length && consToday() < CONS_DAY) {
      var best = -1, bd = 1e9;
      for (var j = 0; j < CONS[ci].p.length; j++) {
        if (S.cfill & (1 << j)) continue;
        var taken = false;
        for (var k = 0; k < flyers.length; k++) if (flyers[k].ci === ci && flyers[k].j === j) taken = true;
        if (taken) continue;
        var p = consPt(ci, j), d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = j; }
      }
      if (best >= 0) {
        var q = consPt(ci, best);
        flyers.push({ x0: x, y0: y, x1: q.x, y1: q.y, t: 0, dur: 1.1, ci: ci, j: best });
        return;
      }
    }
    var m = milky[(S.milky * 7) % milky.length];
    flyers.push({ x0: x, y0: y, x1: m.x, y1: m.y, t: 0, dur: 1.2, ci: -1, j: -1 });
  };
  function landStar(f) {
    if (f.ci < 0) { S.milky++; SV.dirty(); AU.star(0); return; }
    if (f.ci !== S.cons) return;
    S.cfill |= 1 << f.j;
    AU.star(f.j);
    if (S.cfill === consFull(f.ci)) {
      /* 星座ができた！ 動物が空を歩いて、おみやげを落とす */
      S.cons++; S.cfill = 0; consToday(); S.consN++;
      startWalk(f.ci, true);
      AU.fanfare();
    }
    SV.dirty();
  }
  function startWalk(ci, gift) {
    var dir = Math.random() < 0.5 ? 1 : -1, s = consScale() * 1.5;
    walker = { ci: ci, t: 0, dur: 8, dir: dir, s: s, y: L.horizon * rand(0.22, 0.34), gift: gift, dropped: false, glow: gift ? 1 : 0.6 };
  }
  SK.stroll = function () { if (!walker && S.cons > 0) startWalk((Math.random() * Math.min(S.cons, CONS.length)) | 0, false); };

  /* ---------------- おもいでぼし ---------------- */
  var MEM_MAX = 24;
  function memXY(m) { return { x: m.x * L.W, y: m.y * L.horizon }; }
  SK.addMemory = function (x, y, fam, shapeIdx) {
    if (finale) return;
    var mem = S.mem;
    if (mem.length >= MEM_MAX) {
      for (var i = 0; i < mem.length; i++) if (!mem[i].l) { mem.splice(i, 1); break; }
      if (mem.length >= MEM_MAX) mem.shift();
    }
    var m = { id: S.memId++, x: clamp(x / L.W, 0.03, 0.97), y: clamp(y / L.horizon, 0.05, 0.9), f: fam, s: shapeIdx | 0, l: 0 };
    mem.push(m);
    memFx.push({ id: m.id, t: 0 });
    checkTrio(fam);
    SV.dirty();
  };
  /* 同じ色のおもいでぼしが3つ → 線でつながって三つ星に。まんなかから、おまけの花 */
  function checkTrio(fam) {
    var free = [];
    for (var i = 0; i < S.mem.length; i++) if (S.mem[i].f === fam && !S.mem[i].l) free.push(S.mem[i]);
    if (free.length < 3) return;
    var tr = free.slice(-3), id = S.trios.length + 1, cx = 0, cy = 0;
    for (i = 0; i < 3; i++) { tr[i].l = id; var p = memXY(tr[i]); cx += p.x / 3; cy += p.y / 3; }
    S.trios.push({ f: fam, ids: [tr[0].id, tr[1].id, tr[2].id] });
    S.cycle.t++;
    var col = fam < 6 ? SH.FAMC[fam] : C.GOLD;
    FW.bloomAt(SH.bonus(col), cx, cy, L.Rmax * 0.42, { kind: 'bonus', info: { mainCol: col, mainFam: fam, fams: fam < 6 ? 1 << fam : 0 } });
    AU.chime(fam);
    memFx.push({ id: -id, t: 0 });
    if (SK.onTrio) SK.onTrio(fam);
  }
  SK.smokeTouch = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < S.mem.length; i++) { var p = memXY(S.mem[i]), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = S.mem[i]; } }
    if (best && bd < 200 * L.U) memFx.push({ id: best.id, t: 0 });
  };

  /* ---------------- 流れ星 ---------------- */
  SK.shootingStar = function () {
    if (shooting) return;
    var dir = Math.random() < 0.5 ? 1 : -1;
    shooting = { t: 0, dur: 3.2, dir: dir, x0: dir > 0 ? -40 * L.U : L.W + 40 * L.U, y0: L.horizon * rand(0.08, 0.2), vx: dir * L.W / 3.0, vy: L.horizon * 0.08, caught: false };
    AU.shimmer();
  };
  function shootPos() { var s = shooting; return { x: s.x0 + s.vx * s.t, y: s.y0 + s.vy * s.t }; }
  SK.hit = function (x, y) {
    if (shooting && !shooting.caught) {
      var p = shootPos();
      if (Math.hypot(x - p.x, y - p.y) < Math.max(110 * L.U, 60)) {
        shooting.caught = true; shooting.ct = 0; shooting.cx = p.x; shooting.cy = p.y;
        AU.fanfare();
        if (SK.onCatch) SK.onCatch(p.x, p.y);
        return true;
      }
    }
    return false;
  };

  /* ---------------- しめのスターマイン ---------------- */
  SK.finaleDue = function () { return !finale && (S.cycle.n >= 12 || S.cycle.t >= 3); };
  SK.inFinale = function () { return !!finale; };
  /* その回に上げた色の多い順の3色 × いちばん多かった形 */
  SK.finalePlan = function () {
    var f = S.cycle.f, order = [0, 1, 2, 3, 4, 5, 6];
    order.sort(function (a, b) { return f[b] - f[a] || a - b; });
    var top = order.slice(0, 3), shp = 'round', best = 0;
    for (var k in S.cycle.sh) if (k !== 'round' && S.cycle.sh[k] > best) { best = S.cycle.sh[k]; shp = k; }
    return { top: top, shape: shp };
  };
  SK.startFinale = function () {
    var plan = SK.finalePlan(), cols = [], i;
    for (i = 0; i < 3; i++) cols.push(plan.top[i] < 6 ? SH.FAMC[plan.top[i]] : C.GOLD);
    var shots = [];
    for (i = 0; i < 14; i++) {
      var a = cols[i % 3], b = cols[(i + 1) % 3], o = { c1: a, c2: i % 2 ? b : null, gold: i % 4 === 3 };
      if (plan.shape !== 'round' && i % 4 === 1) o.shape = plan.shape;
      shots.push({ at: 0.2 + i * 0.42 + (i > 7 ? 0.3 : 0), def: SH.finalePiece(o), x: L.W * (0.18 + ((i * 0.37) % 1) * 0.64), y: L.horizon * rand(0.22, 0.5), sz: o.shape ? 0.55 : 0.5 });
    }
    shots.push({ at: 7.4, def: SH.finalePiece({ big: true, c1: cols[0], c2: cols[1], c3: cols[2] }), x: L.W * 0.5, y: L.horizon * 0.3, sz: 1, crown: true });
    finale = { t: 0, shots: shots, k: 0, plan: plan, memRise: S.mem.slice(), end: 13 };
    S.mem = []; S.trios = [];
    SV.dirty();
    if (SK.onFinale) SK.onFinale(plan);
    return plan;
  };
  function updateFinale(dt) {
    var f = finale;
    f.t += dt;
    while (f.k < f.shots.length && f.t >= f.shots[f.k].at) {
      var s = f.shots[f.k], tube = L.tubes[s.sz >= 1 ? 2 : (f.k % 2)];
      var meta = { kind: 'finale', pitOK: false, noTouch: true, info: SH.info(s.def) };
      var sh = FW.launch(s.def, tube.x, tube.top + 2 * L.U, s.x, s.y, L.Rmax * s.sz * (s.sz >= 1 ? 1 : 0.9), meta);
      if (s.crown) sh.pit = true;
      AU.pon(s.def.boom);
      f.k++;
    }
    if (f.t > f.end && FW.count() === 0) {
      finale = null;
      S.cycle = { n: 0, f: [0, 0, 0, 0, 0, 0, 0], sh: {}, t: 0 };
      SV.dirty();
      if (SK.onFinaleEnd) SK.onFinaleEnd();
    }
  }

  /* ---------------- 更新 ---------------- */
  SK.update = function (dt) {
    var i;
    for (i = flyers.length - 1; i >= 0; i--) { flyers[i].t += dt; if (flyers[i].t >= flyers[i].dur) { landStar(flyers[i]); flyers.splice(i, 1); } }
    for (i = memFx.length - 1; i >= 0; i--) { memFx[i].t += dt; if (memFx[i].t > 1.6) memFx.splice(i, 1); }
    if (walker) {
      walker.t += dt;
      if (walker.gift && !walker.dropped && walker.t > walker.dur * 0.5) {
        walker.dropped = true;
        var wp = walkPos();
        if (SK.onGift) SK.onGift(wp.x, wp.y + walker.s);
      }
      if (walker.t >= walker.dur) walker = null;
    }
    if (shooting) {
      shooting.t += dt;
      if (shooting.caught) { shooting.ct += dt; if (shooting.ct > 1.2) shooting = null; }
      else if (shooting.t > shooting.dur) shooting = null;
    }
    if (finale) updateFinale(dt);
    /* 完成した星座の動物が、ときどき散歩に来る */
    if (S.cons > 0 && !walker && !finale) {
      strollT += dt;
      if (strollT > 110) { strollT = rand(0, 40); SK.stroll(); }
    }
  };
  function walkPos() {
    var w = walker, u = w.t / w.dur, span = L.W + w.s * 4;
    return { x: w.dir > 0 ? -w.s * 2 + span * u : L.W + w.s * 2 - span * u, y: w.y + Math.sin(w.t * 5) * 4 * L.U };
  }

  /* ---------------- 絵 ---------------- */
  function starGlyph(ctx, x, y, r, col, a) {
    ctx.globalAlpha = a;
    ctx.drawImage(CR.glow(col), x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.fillStyle = css(mix(col, C.WHITE, 0.6));
    ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function figure(ctx, ci, cx, cy, s, a, time, lineA) {
    var c = CONS[ci], col = c.c, i, pts = [];
    for (i = 0; i < c.p.length; i++) pts.push({ x: cx + c.p[i][0] * s, y: cy + c.p[i][1] * s });
    ctx.strokeStyle = css(col, lineA);
    ctx.lineWidth = 1.2 * L.U;
    ctx.beginPath();
    for (i = 0; i < c.l.length; i++) { var p0 = pts[c.l[i][0]], p1 = pts[c.l[i][1]]; ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); }
    ctx.stroke();
    for (i = 0; i < pts.length; i++) starGlyph(ctx, pts[i].x, pts[i].y, (1.7 + 0.4 * Math.sin(time * 2 + i)) * L.U, [255, 226, 150], a);
  }
  function memGlyph(ctx, m, a, time) {
    var p = memXY(m), col = m.f < 6 ? SH.FAMC[m.f] : C.GOLD, shape = SH.SHAPE_LIST[m.s] || 'round', i;
    var tw = 0.75 + 0.25 * Math.sin(time * 1.7 + m.id * 2.3);
    ctx.globalAlpha = a * tw * 0.7;
    var gr = 9 * L.U;
    ctx.drawImage(CR.glow(col), p.x - gr, p.y - gr, gr * 2, gr * 2);
    ctx.fillStyle = css(mix(col, C.WHITE, 0.5), a * tw * 0.85);
    ctx.globalAlpha = 1;
    if (shape === 'round') {
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.5 * L.U, 0, TAU); ctx.fill();
      ctx.fillRect(p.x - 4 * L.U, p.y - 0.4 * L.U, 8 * L.U, 0.8 * L.U); ctx.fillRect(p.x - 0.4 * L.U, p.y - 4 * L.U, 0.8 * L.U, 8 * L.U);
    } else {
      var pts = CR.shapeDots(shape), s = 6 * L.U;
      for (i = 0; i < pts.length; i++) { ctx.beginPath(); ctx.arc(p.x + pts[i].x * s, p.y + pts[i].y * s, 0.75 * L.U, 0, TAU); ctx.fill(); }
    }
  }

  /* 空の奥（月・星座・天の川・おもいでぼし）。花火より先に描く */
  SK.draw = function (ctx, time) {
    if (!L) return;
    var i, j;
    ctx.globalCompositeOperation = 'lighter';
    /* 天の川 */
    var nm = Math.min(milky.length, S.milky * 4);
    for (i = 0; i < nm; i++) {
      var m = milky[i];
      ctx.fillStyle = css(m.c, 0.35 + 0.25 * Math.sin(time * 1.1 + m.ph));
      ctx.fillRect(m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }
    drawMoon(ctx, time);
    ctx.globalCompositeOperation = 'lighter';
    /* できあがった星座 */
    var done = Math.min(S.cons, CONS.length);
    for (i = 0; i < done; i++) {
      if (walker && walker.ci === i) continue;
      var sl = SLOT[i];
      figure(ctx, i, sl[0] * L.W, sl[1] * L.horizon, consScale(), 0.5, time, 0.12);
    }
    /* 次の星座の下絵（淡い点）と、入った金の星 */
    if (S.cons < CONS.length && !finale) {
      var ci = S.cons, c = CONS[ci];
      for (j = 0; j < c.p.length; j++) {
        var q = consPt(ci, j);
        if (S.cfill & (1 << j)) starGlyph(ctx, q.x, q.y, 2 * L.U, [255, 214, 120], 0.9);
        else { ctx.fillStyle = 'rgba(200,210,255,' + (0.16 + 0.06 * Math.sin(time * 1.5 + j)).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, 1.3 * L.U, 0, TAU); ctx.fill(); }
      }
      ctx.strokeStyle = 'rgba(255,214,140,0.16)'; ctx.lineWidth = L.U;
      ctx.beginPath();
      for (j = 0; j < c.l.length; j++) {
        var a0 = c.l[j][0], a1 = c.l[j][1];
        if ((S.cfill & (1 << a0)) && (S.cfill & (1 << a1))) { var p0 = consPt(ci, a0), p1 = consPt(ci, a1); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); }
      }
      ctx.stroke();
    }
    /* おもいでぼしと三つ星の線 */
    var byId = {};
    for (i = 0; i < S.mem.length; i++) byId[S.mem[i].id] = S.mem[i];
    for (i = 0; i < S.trios.length; i++) {
      var tr = S.trios[i], ms = [byId[tr.ids[0]], byId[tr.ids[1]], byId[tr.ids[2]]];
      if (!ms[0] || !ms[1] || !ms[2]) continue;
      var tc = tr.f < 6 ? SH.FAMC[tr.f] : C.GOLD;
      ctx.strokeStyle = css(tc, 0.28); ctx.lineWidth = 1.1 * L.U;
      ctx.beginPath();
      var pA = memXY(ms[0]); ctx.moveTo(pA.x, pA.y);
      for (j = 1; j <= 3; j++) { var pB = memXY(ms[j % 3]); ctx.lineTo(pB.x, pB.y); }
      ctx.stroke();
    }
    for (i = 0; i < S.mem.length; i++) memGlyph(ctx, S.mem[i], 1, time);
    for (i = 0; i < memFx.length; i++) {
      var fx = memFx[i], mm = byId[fx.id];
      if (!mm) continue;
      var pp = memXY(mm), u = fx.t / 1.6, rr = (6 + 26 * u) * L.U;
      ctx.strokeStyle = css(mm.f < 6 ? SH.FAMC[mm.f] : C.GOLD, 0.6 * (1 - u)); ctx.lineWidth = 1.5 * L.U;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, rr, 0, TAU); ctx.stroke();
    }
    /* しめ：おもいでぼしが空へ昇って消えていく */
    if (finale) {
      for (i = 0; i < finale.memRise.length; i++) {
        var mr = finale.memRise[i], p2 = memXY(mr), up = finale.t * finale.t * 40 * L.U;
        var al = clamp(1 - finale.t / 3, 0, 1);
        if (al <= 0) continue;
        starGlyph(ctx, p2.x, p2.y - up, 2.2 * L.U, mr.f < 6 ? SH.FAMC[mr.f] : C.GOLD, al);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 手前（飛ぶ金の星・流れ星・歩く動物）。花火のあとに描く */
  SK.drawTop = function (ctx, time) {
    if (!L) return;
    var i;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < flyers.length; i++) {
      var f = flyers[i], u = f.t / f.dur, e = u * u * (3 - 2 * u);
      var x = f.x0 + (f.x1 - f.x0) * e, y = f.y0 + (f.y1 - f.y0) * e - Math.sin(u * Math.PI) * 50 * L.U;
      starGlyph(ctx, x, y, (3.2 - u) * L.U, [255, 214, 120], 1);
    }
    if (walker) {
      var wp = walkPos(), fade = Math.min(1, walker.t / 0.8, (walker.dur - walker.t) / 0.8);
      ctx.save(); ctx.translate(wp.x, wp.y); ctx.scale(walker.dir, 1); ctx.rotate(Math.sin(walker.t * 5) * 0.05);
      var gw = walker.s * 2.4;
      ctx.globalAlpha = 0.35 * fade * walker.glow;
      ctx.drawImage(CR.glow(CONS[walker.ci].c), -gw, -gw, gw * 2, gw * 2);
      ctx.globalAlpha = 1;
      figure(ctx, walker.ci, 0, 0, walker.s, fade, time, 0.55 * fade);
      ctx.restore();
    }
    if (shooting) {
      var s = shooting, p = shootPos();
      if (!s.caught) {
        var tl = 90 * L.U, nx = -s.vx, ny = -s.vy, nl = Math.hypot(nx, ny);
        nx /= nl; ny /= nl;
        var gd = ctx.createLinearGradient(p.x, p.y, p.x + nx * tl, p.y + ny * tl);
        gd.addColorStop(0, 'rgba(255,250,230,0.9)'); gd.addColorStop(1, 'rgba(180,200,255,0)');
        ctx.strokeStyle = gd; ctx.lineWidth = 2.4 * L.U; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + nx * tl, p.y + ny * tl); ctx.stroke();
        starGlyph(ctx, p.x, p.y, 4 * L.U, [255, 246, 220], 1);
      } else {
        var cu = s.ct / 1.2, cr = (10 + 80 * cu) * L.U, rb = [C.RED, C.ORANGE, C.YELLOW, C.GREEN, C.AQUA, C.PURPLE];
        for (i = 0; i < 6; i++) {
          ctx.strokeStyle = css(rb[i], 0.7 * (1 - cu)); ctx.lineWidth = 2.5 * L.U;
          ctx.beginPath(); ctx.arc(s.cx || p.x, s.cy || p.y, cr * (1 - i * 0.08), 0, TAU); ctx.stroke();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 確認用 */
  SK._state = function () { return { flyers: flyers.length, walker: !!walker, shooting: !!shooting, finale: !!finale, phase: SK.moonPhase() }; };
  SK._walk = function (ci, gift) { startWalk(ci || 0, !!gift); };
})();
