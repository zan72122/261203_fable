/* ろくろ陶芸 — 進行と指の扱い
   ready（止まった塊）→ shape（回してなぞる）→ formed（器になった！）→ decorate（竹べらで線）
   → stop（止まる）→ cut（糸で切る）→ dry（乾く）→ lift（棚へ）→ drop（次の塊がどすん）→ ready */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, PI = Math.PI, TAU = U.TAU;
  var PD = RK.potDraw, WH = RK.wheel, SP = RK.sponge, A = RK.audio;

  var TAUS = [0.08, 0.93, 0.5, 0.2, 0.75];   /* 何もしないときに、その回で目指す器（茶碗・壺・湯のみ…） */
  var OM_SHAPE = 2.0, OM_DECO = 0.75;           /* 回る速さ（回/秒） */

  var G = RK.game = {
    phase: 'ready', t: 0, time: 0, round: 0, idle: 0, tSpin: 0, clay: null, geo: null,
    ptrs: {}, contacts: [], ghost: null, sparks: [], glints: [], spongeCool: 0, squeezes: 0,
    lineCount: 0, ghostDecoDone: false, wireZ: -20, lightShift: 0, warm: 0, flight: null, shelfFlash: null,
    stats: { formedAt: -1, startedAt: -1 }
  };

  function newClay(round) {
    var seed = (Math.random() * 1e9) | 0;
    var ci = round % RK.CLAYS.length;
    var tau = TAUS[round % TAUS.length] + U.rand(-0.05, 0.05);
    return new RK.Clay(seed, ci, U.clamp(tau, 0, 1));
  }

  G.init = function () {
    this.clay = newClay(0);
    this.setPhase('ready');
    SP.onDrop = dropHit;
  };
  G.setPhase = function (p) { this.phase = p; this.t = 0; };

  /* ---------- 入力 ---------- */
  G.down = function (id, x, y) {
    this.idle = 0;
    var p = { x: x, y: y, px: x, py: y, vx: 0, vy: 0, side: x >= V.cam.cx ? 1 : -1, line: false, t: 0 };
    this.ptrs[id] = p;
    /* 棚の器をさわる → ちいさく鳴る */
    var si = shelfHit(x, y);
    if (si >= 0) { A.play('tink', si); this.shelfFlash = { i: si, t: 0 }; return; }
    /* 水おけ → スポンジで水をかける */
    if (SP.hit(x, y) && (this.phase === 'shape' || this.phase === 'ready' || this.phase === 'formed' || this.phase === 'decorate')) {
      squeeze(); p.dead = true;
      if (this.phase !== 'ready') return;
    }
    if (this.phase === 'ready') { startSpin(); return; }
    if (this.phase === 'decorate' && !p.dead) { this.clay.lineStart(); p.line = true; this.lineCount++; }
  };
  G.move = function (id, x, y) {
    var p = this.ptrs[id]; if (!p) return;
    p.x = x; p.y = y; this.idle = 0;
  };
  G.up = function (id) {
    var p = this.ptrs[id]; if (!p) return;
    if (p.line) this.clay.lineEnd();
    delete this.ptrs[id];
  };
  G.anyDown = function () { for (var k in this.ptrs) if (!this.ptrs[k].dead) return true; return false; };

  function shelfHit(x, y) {
    var S = RK.scene, pots = RK.shelf.pots, off = RK.shelf.offset();
    for (var i = off; i < pots.length; i++) {
      var sp = pots[i]._sp, sl = S.slots[i - off]; if (!sp || !sl) continue;
      if (Math.abs(x - sl.x) < sp.w * 0.55 && y < sl.y + 4 && y > sl.y - sp.h) return i - off;
    }
    return -1;
  }

  function startSpin() {
    G.setPhase('shape'); G.tSpin = 0; G.stats.startedAt = G.time;
    A.play('start');
  }
  function squeeze() {
    if (SP.st !== 'rest') return;
    var cam = V.cam, H = G.geo ? G.geo.H : 7, r = G.geo ? G.geo.topR : 3;
    SP.start({ x: cam.cx + r * 0.25 * cam.k, y: cam.cy - (H + 3.2) * cam.k * cam.cosT - 30 * SP.sizeK() });
    G.squeezes++; G.spongeCool = 0;
  }
  /* しずくが器や台に当たった */
  function dropHit(d) {
    var cam = V.cam, Gm = G.geo; if (!Gm || G.flight) return false;
    var hx = (d.x - cam.cx) / cam.k;
    var topY = cam.cy - Gm.H * cam.k * cam.cosT;
    if (Math.abs(hx) < Gm.topR + 0.2 && d.y >= topY) {
      G.clay.addWater(1, 0.22);
      if (Math.random() < 0.4) WH.spray(d.x, d.y, (Math.random() - 0.5) * 80, -60, 2, 0, 1.1);
      A.play('drip', 0.7);
      return true;
    }
    if (Math.abs(hx) < PD.sampleN(Gm.ro, Gm.n, U.sat((cam.cy - d.y) / (cam.k * cam.cosT) / Gm.H)) && d.y > topY) {
      G.clay.addWater(U.sat((cam.cy - d.y) / (cam.k * cam.cosT) / Gm.H), 0.18); return true;
    }
    var headY = cam.cy + Math.sqrt(Math.max(0, 225 - hx * hx)) * cam.k * cam.sinT * 0.3;
    if (d.y > headY && Math.abs(hx) < 15) {
      WH.slurry = Math.min(1, WH.slurry + 0.02);
      WH.spray(d.x, d.y, (Math.random() - 0.5) * 60, -40, 2, 0, 1);
      return true;
    }
    return false;
  }

  /* ---------- 指 → 粘土への力 ---------- */
  function makeContact(p, dt) {
    var cam = V.cam, Gm = G.geo, k = cam.k, H = Gm.H;
    var hx = (p.x - cam.cx) / k, hy = (cam.cy - p.y) / (k * cam.cosT);
    var s = U.clamp(hy / H, 0.04, 0.97);
    if (Math.abs(hx) > 0.4) p.side = hx > 0 ? 1 : -1;
    var rS = PD.sampleN(Gm.ro, Gm.n, s);
    var vx = U.clamp(p.vx / k, -40, 40), vy = U.clamp(-p.vy / (k * cam.cosT), -40, 40);
    var d = Math.abs(hx) - rS, dv = hy < 0 ? -hy : hy > H ? hy - H : 0;
    var far = Math.max(d, dv);
    var w = far < 2.5 ? 1 : Math.max(0.35, 1 - (far - 2.5) / 10);
    /* 触れている点（粘土の表面） */
    var inside = d < 0 && dv === 0;
    var sx = inside ? p.x : cam.cx + p.side * rS * k * 0.98;
    var sy = cam.cy - s * H * k * cam.cosT + (inside ? 0 : Math.sqrt(Math.max(0, rS * rS * 0.04)) * k * cam.sinT);
    if (inside) sy = p.y;
    return { s: s, side: p.side, vOut: vx * p.side, vUp: vy, w: w, ghost: false, sx: sx, sy: sy };
  }

  /* お手本の指：下から上へ、器の右の面をなでる */
  function ghostContact(dt) {
    var gh = G.ghost;
    if (!gh) gh = G.ghost = { t: 0, a: 0 };
    gh.t += dt;
    var cyc = 2.4, pause = 0.6, ph = gh.t % (cyc + pause), on = ph < cyc;
    gh.a = U.approach(gh.a, on ? 1 : 0, 6, dt);
    if (!on) return null;
    var q = U.easeInOut(ph / cyc), Gm = G.geo, cam = V.cam;
    var s = U.lerp(0.1, 0.9, q), H = Gm.H, rS = PD.sampleN(Gm.ro, Gm.n, s);
    var vUp = 0.8 * H / cyc * (q > 0.05 && q < 0.95 ? 1.3 : 0.4);
    gh.sx = cam.cx + rS * cam.k * 0.99; gh.sy = cam.cy - s * H * cam.k * cam.cosT;
    gh.trail = gh.trail || [];
    gh.trail.push({ x: gh.sx, y: gh.sy, l: 0 });
    return { s: s, side: 1, vOut: 0, vUp: vUp, w: 0.6, ghost: true, sx: gh.sx, sy: gh.sy };
  }

  /* 模様：指の位置 → 器の表面（手前を向いた所）の点 */
  function decoPoint(p) {
    var cam = V.cam, Gm = G.geo, k = cam.k, H = Gm.H;
    var hx = (p.x - cam.cx) / k, h = (cam.cy - p.y) / (k * cam.cosT), r;
    for (var it = 0; it < 3; it++) {
      r = PD.sampleN(Gm.ro, Gm.n, U.clamp(h / H, 0, 1));
      var z = Math.sqrt(Math.max(0, r * r - hx * hx));
      h = (cam.cy - p.y + z * k * cam.sinT) / (k * cam.cosT);
    }
    var s = U.clamp(h / H, 0.06, 0.96);
    r = PD.sampleN(Gm.ro, Gm.n, s);
    var xn = U.clamp(hx / Math.max(0.5, r), -0.9, 0.9);
    var th = Math.asin(xn);
    return { s: s, u: th - WH.rot, th: th };
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    this.time += dt; this.t += dt; this.idle += dt;
    var clay = this.clay, cam = V.cam, ph = this.phase, k;
    /* 指の速さ（なめらかに） */
    for (k in this.ptrs) {
      var p = this.ptrs[k];
      var ivx = (p.x - p.px) / Math.max(dt, 0.008), ivy = (p.y - p.py) / Math.max(dt, 0.008);
      p.vx = U.approach(p.vx, ivx, 18, dt); p.vy = U.approach(p.vy, ivy, 18, dt);
      p.px = p.x; p.py = p.y; p.t += dt;
    }

    /* 回る速さ */
    var omT = 0;
    if (ph === 'shape') omT = OM_SHAPE * (this.anyDown() ? 0.92 : 1);
    else if (ph === 'formed') omT = U.lerp(OM_SHAPE, OM_DECO, U.sat(this.t / 1.4));
    else if (ph === 'decorate') omT = OM_DECO;
    else omT = 0;
    WH.omega = U.approach(WH.omega, omT, ph === 'stop' ? 1.2 : 2.2, dt);
    if (ph === 'stop' && WH.omega < 0.03) WH.omega = Math.max(0, WH.omega - dt * 0.1);
    WH.rot += WH.omega * TAU * dt;

    this.contacts.length = 0;
    var squish = 0, carve = 0;

    if (ph === 'ready') {
      /* 60秒以内に器になるよう、6秒さわらなければ自分で回り出す */
      if (this.t > (this.round === 0 ? 6 : 5) && !this.anyDown()) startSpin();
    } else if (ph === 'shape') {
      this.tSpin += dt;
      this.geo = clay.computeGeo(cam, WH.rot);
      var touching = false;
      for (k in this.ptrs) {
        var pp = this.ptrs[k]; if (pp.dead) continue;
        var ct = makeContact(pp, dt);
        clay.touch(dt, ct); this.contacts.push(ct); touching = true;
        var spd = Math.sqrt(ct.vOut * ct.vOut + ct.vUp * ct.vUp);
        squish += ct.w * Math.min(1, 0.25 + spd / 14);
        if (Math.random() < dt * 6 * ct.w) WH.spray(ct.sx, ct.sy, ct.side * U.rand(40, 140), U.rand(-80, -20), 1, 1, 1.2);
      }
      if (!touching && this.idle > 2.5) {
        var gct = ghostContact(dt);
        if (gct) { clay.touch(dt, gct); this.contacts.push(gct); squish += 0.25 * this.ghost.a; }
      } else if (this.ghost) { this.ghost.a = U.approach(this.ghost.a, 0, 8, dt); if (this.ghost.a < 0.02) this.ghost = null; }
      clay.update(dt, true, true, this.tSpin, touching);
      /* 水：はじめに一度、あとは乾いてきたら */
      this.spongeCool += dt;
      if ((this.squeezes === 0 && this.tSpin > 1.4) || (clay.wetAvg() < 0.26 && this.spongeCool > 7 && this.tSpin > 4)) squeeze();
      if (clay.formed) {
        this.setPhase('formed'); this.stats.formedAt = this.time;
        A.play('formed');
        for (var i = 0; i < 26; i++) this.sparks.push({ a: Math.random() * TAU, s: Math.random(), l: -Math.random() * 0.5, L: 0.8 + Math.random() * 0.6 });
        this.ghost = null;
      }
    } else if (ph === 'formed') {
      clay.update(dt, true, false, this.tSpin, false);
      this.geo = clay.computeGeo(cam, WH.rot);
      if (this.t > 1.5) { this.setPhase('decorate'); this.idle = Math.min(this.idle, 0.5); }
    } else if (ph === 'decorate') {
      clay.update(dt, true, false, this.tSpin, false);
      this.geo = clay.computeGeo(cam, WH.rot);
      var drawing = false;
      for (k in this.ptrs) {
        var pd = this.ptrs[k]; if (pd.dead) continue;
        if (!pd.line) { clay.lineStart(); pd.line = true; this.lineCount++; }
        var dp = decoPoint(pd);
        /* 指の高さはなめらかに追う（ふるえや飛びで線がガタガタにならない） */
        if (pd.ds === undefined) pd.ds = dp.s; else pd.ds = U.approach(pd.ds, dp.s, 14, dt);
        dp.s = pd.ds;
        clay.linePoint(dp.u, dp.s);
        pd.dp = dp; drawing = true; carve = 1;
      }
      /* お手本：一度だけ、波の線を一周ひいてみせる */
      if (!drawing && this.lineCount === 0 && !this.ghostDecoDone && this.idle > 2.2) {
        var gd = this.ghostDeco;
        if (!gd) { gd = this.ghostDeco = { t: 0 }; clay.lineStart(); }
        gd.t += dt;
        var q = gd.t / 1.8;
        var s = 0.5 + 0.12 * Math.sin(q * TAU * 3), th = -0.35;
        gd.s = s; gd.th = th;
        clay.linePoint(th - WH.rot, s);
        carve = 0.6;
        if (q >= 1) { clay.lineEnd(); this.ghostDecoDone = true; }
      }
      var endT = this.lineCount > 0 ? 6.5 : 5;
      if (this.t > 30 || (!drawing && this.idle > endT && (this.lineCount > 0 || this.ghostDecoDone))) {
        for (k in this.ptrs) if (this.ptrs[k].line) { clay.lineEnd(); this.ptrs[k].line = false; }
        this.setPhase('stop');
      }
    } else if (ph === 'stop') {
      clay.update(dt, false, false, this.tSpin, false);
      this.geo = clay.computeGeo(cam, WH.rot);
      if (WH.omega < 0.004 || this.t > 4.5) { WH.omega = 0; this.setPhase('cut'); A.play('wire'); }
    } else if (ph === 'cut') {
      this.wireZ = U.lerp(-19, 19, U.easeInOut(this.t / 1.3));
      this.geo = clay.computeGeo(cam, WH.rot);
      if (this.t > 1.5) { this.setPhase('dry'); this.wireZ = -30; }
    } else if (ph === 'dry') {
      clay.dry = U.smooth(this.t / 4.2);
      this.lightShift = U.smooth(this.t / 4.2) * 0.9;
      this.warm = Math.sin(U.sat(this.t / 4.2) * PI);
      WH.slurry = Math.max(0.15, WH.slurry - dt * 0.12);
      clay.update(dt, false, false, this.tSpin, false);
      this.geo = clay.computeGeo(cam, WH.rot);
      if (this.t > 0.6 && !this.dryChime) { this.dryChime = true; A.play('dry'); }
      if (this.t > 4.6) startLift();
    } else if (ph === 'lift') {
      var f = this.flight, e = U.easeInOut(this.t / f.dur);
      var slots = RK.scene.slots, slot = slots[Math.min(f.slot, slots.length - 1)];   /* とちゅうで向きが変わっても */
      var T = U.lerp(V.T, RK.scene.shelfT, e);
      f.cam = V.makeCam(U.lerp(cam.cx, slot.x, e), U.lerp(cam.cy, slot.y, e) - Math.sin(e * PI) * V.H * 0.12, U.lerp(cam.k, RK.scene.ks, e), T);
      f.geo = clay.computeGeo(f.cam, WH.rot);
      this.lightShift = U.lerp(0.9, 0, U.sat(this.t / f.dur));
      if (this.t >= f.dur) {
        RK.shelf.add(f.pd);
        RK.scene.build(RK.shelf.pots);
        A.play('knock'); A.play('shelf');
        var si = RK.shelf.pots.indexOf(f.pd) - RK.shelf.offset();
        this.shelfFlash = { i: si, t: 0 };
        for (var j = 0; j < 14; j++) this.sparks.push({ a: Math.random() * TAU, s: Math.random(), l: -Math.random() * 0.3, L: 0.7 + Math.random() * 0.5, shelf: si });
        this.flight = null;
        this.round++;
        this.clay = newClay(this.round);
        this.clay.squash = 1;
        this.geo = null;
        this.setPhase('drop');
      }
    } else if (ph === 'drop') {
      var fall = 0.5;
      if (this.t < fall) { this.dropY = (1 - U.easeIn(this.t / fall)) * (V.H * 0.9); this.clay.squash = 1.08; }
      else {
        if (!this.plopped) { this.plopped = true; A.play('plop'); WH.slurry = 0.25; WH.spray(cam.cx - 5 * cam.k, cam.cy, -120, -90, 6, 1, 1.6); WH.spray(cam.cx + 5 * cam.k, cam.cy, 120, -90, 6, 1, 1.6); }
        this.dropY = 0;
        var tt = this.t - fall;
        this.clay.squash = 1 - 0.16 * Math.exp(-tt * 7) * Math.cos(tt * 22);
      }
      this.geo = this.clay.computeGeo(cam, WH.rot);
      if (this.t > fall + 0.9) { this.clay.squash = 1; this.plopped = false; this.dropY = 0; this.lightShift = 0; this.warm = 0; this.dryChime = false; this.lineCount = 0; this.ghostDecoDone = false; this.ghostDeco = null; this.squeezes = 0; this.setPhase('ready'); this.idle = 0; }
    }
    if (ph === 'ready') this.geo = clay.computeGeo(cam, WH.rot);

    /* 道具・しずく・きらきら */
    var tgt = null;
    if (SP.st === 'squeeze' && this.geo) tgt = { x: cam.cx + this.geo.topR * 0.25 * cam.k, y: cam.cy - (this.geo.H + 3.2) * cam.k * cam.cosT - 30 * SP.sizeK() };
    SP.update(dt, tgt);
    WH.updateParts(dt);
    for (var si2 = this.sparks.length - 1; si2 >= 0; si2--) { var sp = this.sparks[si2]; sp.l += dt; if (sp.l > sp.L) this.sparks.splice(si2, 1); }
    if (this.shelfFlash) { this.shelfFlash.t += dt; if (this.shelfFlash.t > 1.2) this.shelfFlash = null; }
    if (this.ghost && this.ghost.trail) {
      var tr = this.ghost.trail;
      for (var ti = tr.length - 1; ti >= 0; ti--) { tr[ti].l += dt; if (tr[ti].l > 0.5) tr.splice(ti, 1); }
    }
    /* 竹べら：器になったら台のふちに現れる */
    var tl = RK.tool;
    tl.vis = U.approach(tl.vis, (ph === 'formed' || ph === 'decorate') ? 1 : 0, 5, dt);
    A.loops(WH.omega / OM_SHAPE, Math.min(1, squish), carve * Math.min(1, WH.omega / OM_DECO + 0.2));
  };

  function startLift() {
    var cl = G.clay;
    var gq = cl.computeGeo(V.cam, WH.rot);
    var pd = RK.potData.fromClay(cl, gq);
    pd.rot = U.rand(0, TAU);
    G.flight = { pd: pd, dur: 2.3, slot: RK.shelf.nextSlot(), cam: V.cam, geo: gq };
    G.setPhase('lift');
    A.play('blip', 4);
  }

  /* デバッグ・確認用 */
  G.info = function () {
    var c = this.clay;
    return { phase: this.phase, t: +this.t.toFixed(2), time: +this.time.toFixed(2), F: +c.F.toFixed(3), center: +c.center.toFixed(2), tau: +c.tau.toFixed(2),
      H: this.geo ? +this.geo.H.toFixed(2) : 0, formedAt: this.stats.formedAt, startedAt: this.stats.startedAt, lines: c.lines.length, shelf: RK.shelf.pots.length, omega: +WH.omega.toFixed(2), wet: +c.wetAvg().toFixed(2) };
  };
})(window);
