/* アサガオ — 進行（ひとつずつ変化が起きるように）
   種をえらぶ → 植える → 水 → 発芽 → 光 → 子葉 → 本葉 → 支柱をえらぶ → つるが巻きつく →
   水と光で育つ → つぼみ → 夜 → 朝に咲く → 昼にしぼむ → 摘む → 実 → 種をとる → また植える */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, V = AG.view, cam = AG.cam, TAU = U.TAU;
  AG.events = [];

  var G = AG.game = {
    phase: 'intro', pt: 0, time: 0, idle: 0, plant: null, support: null, ci: 0, variety: 0,
    careCD: 0, budT: 0, cloudT: 18, dryT: 0, darkT: 0, firstCapture: -1, captured: false,
    sparks: [], card: null, cards: [], bloomedOnce: false, harvested: false, dayAnim: null,
    roundNo: 0, axT: 0.45, ayT: 0.5, nightHint: 0, sunHint: 0, seedFly: null, flash: 0,
    flowerCount: 0, cupFlowers: 0
  };

  function setPhase(p) { G.phase = p; G.pt = 0; }

  G.init = function () {
    AG.pot.init();
    AG.sky.init();
    AG.can.init();
    AG.packs.init();
    AG.supportPick.layout();
    AG.cards.init();
    this.newPlant(0, 0);
    AG.packs.target = 1;
    setPhase('intro');
    this.frameCamera(0, true);
  };

  G.newPlant = function (ci, variety) {
    this.ci = ci; this.variety = variety;
    this.plant = new AG.Plant(ci, variety, (Math.random() * 1e6) | 0);
    this.support = null; this.captured = false; this.bloomedOnce = false; this.harvested = false;
    this.budT = 0; this.cloudT = 22; this.germCloud = false; this.darkOpenT = 0;
  };

  /* ---------- 種をえらぶ ---------- */
  G.choosePacket = function (i) {
    var P = AG.packs;
    P.items[i].press = 1;
    AG.audio.play('choose');
    var special = 0;
    if (P.counts[i] > 0) {
      P.counts[i]--;
      if (P.special[i] > 0) { P.special[i]--; special = Math.random() < 0.55 ? 1 : 2; }
      P.save();
    }
    if (this.phase === 'intro') { this.ci = i; this.variety = special; this.plant = new AG.Plant(i, special, (Math.random() * 1e6) | 0); this.startPlanting(); }
    else { this.pendingSeed = { ci: i, v: special }; this.startSwap(); }
  };
  G.startPlanting = function () {
    AG.packs.target = 0;
    var it = AG.packs.items[this.ci];
    this.seedFly = { x: it.x, y: it.y + AG.packs.off(), t: 0 };
    this.plant.stage = 'none';
    setPhase('planting');
  };

  /* ---------- 新しい鉢に替える ---------- */
  G.startSwap = function () {
    AG.packs.target = 0; AG.supportPick.target = 0;
    if (this.plant && this.plant.snap) AG.cards.add(this.plant.snap, this.ci, this.support ? this.support.type : 'none');
    this.flash = 1; AG.audio.play('photo');
    setPhase('swapOut');
  };

  /* ---------- 支柱をえらぶ ---------- */
  G.chooseSupport = function (type) {
    if (this.support) return;
    AG.supportPick.target = 0;
    this.support = new AG.Support(type);
    this.support.ins = 0;
    this.plant.setSupport(this.support);
    AG.audio.play('choose');
    setPhase('grow');
  };

  /* ---------- 世話：水と光 ---------- */
  G.care = function (kind) {
    var p = this.plant;
    if (!p || p.stage !== 'grow') return;
    if (this.careCD > 0) return;
    var waterOK = p.water > 0.22, lightOK = AG.light.sunny > 0.45;
    if (!(waterOK && lightOK)) return;
    this.careCD = 1.1;
    /* つるが何本もあるとき（おうぎ形）は、それぞれがしっかり伸びるように */
    var got = p.grow((this.captured ? 15 : 5) * (1 + 0.6 * (p.vines.length - 1)));
    var i, f;
    for (i = 0; i < p.flowers.length; i++) {
      f = p.flowers[i];
      if (f.state === 'bud') f.b = Math.min(1, f.b + 0.22);
      if (f.state === 'pod') { if (f.pod < 1) f.pod = Math.min(1, f.pod + 0.3); else f.dry = Math.min(1, f.dry + 0.35); }
    }
    if (got > 0.5 || p.flowers.length) { AG.audio.play('grow'); this.sparkAtTips(10); }
    if (this.captured) this.tryBud(true);
  };

  G.sparkAtTips = function (n) {
    var p = this.plant;
    for (var i = 0; i < p.vines.length; i++) {
      var v = p.vines[i], tip = v.pts[v.pts.length - 1];
      var x = cam.px(tip.x, tip.z) + AG.pot.slideX(), y = cam.py(tip.y, tip.z);
      for (var k = 0; k < n; k++) this.sparks.push({ x: x, y: y, vx: U.rand(-60, 60), vy: U.rand(-90, 10), l: 0, L: U.rand(0.6, 1.2), r: U.rand(1.5, 3.5) });
    }
  };

  /* つぼみをつける（下の節から順に） */
  G.tryBud = function (force) {
    var p = this.plant;
    var startLen = { pole: 62, lantern: 80, fan: 100 }[this.support ? this.support.type : 'pole'];
    if (p.totalLen() < startLen) return;
    var active = p.countState('bud') + p.countState('night');
    if (active >= 7) return;
    var c = p.budCandidates();
    if (!c.length) return;
    c.sort(function (a, b) { return a.pos.y - b.pos.y; });
    p.addBud(c[0]);
  };

  /* ---------- 画面をさわった ---------- */
  G.tap = function (x, y) {
    this.idle = 0;
    var ph = this.phase, p = this.plant;
    /* 種袋 */
    var pk = AG.packs.hit(x, y);
    if (pk >= 0 && (ph === 'intro' || ph === 'grow')) { this.choosePacket(pk); return; }
    /* 支柱 */
    if (ph === 'support') { var st = AG.supportPick.hit(x, y); if (st) { this.chooseSupport(st); return; } }
    /* 夜：どこをさわっても朝がくる */
    if (ph === 'night' && this.pt > 1.2) { this.startDawn(); return; }
    /* じょうろ */
    if (AG.can.hit(x, y) && ph !== 'intro' && ph !== 'planting' && ph !== 'swapOut' && ph !== 'swapIn') { AG.can.hold = true; AG.can.start(false); return; }
    /* 花・実 */
    if (p && p.flowers.length) {
      var best = null, bd = 1e9;
      for (var i = 0; i < p.flowers.length; i++) {
        var f = p.flowers[i]; if (!f.scr) continue;
        var d = U.dist(x, y, f.cx, f.cy), lim = f.scr * 1.1 + 26;
        if (d < lim && d / lim < bd) { bd = d / lim; best = f; }
      }
      if (best) { this.tapFlower(best); return; }
    }
    /* 空 */
    var skyY = Math.min(V.H * 0.45, this.plantTopScreen() - 20);
    if (y < Math.max(V.H * 0.3, skyY) || (x < V.W * 0.32 && y < V.H * 0.5)) {
      var r = AG.sky.tap(x, y);
      if (r === 'cloud' || r === 'cloud2') { AG.audio.play('cloud'); this.care('light'); return; }
      if (r === 'sun') { AG.audio.play('sun'); this.care('light'); return; }
    }
    /* 植物のあたり：葉がゆれる */
    AG.wind = Math.min(1.5, (AG.wind || 0) + 0.8);
    AG.audio.play('tap');
  };
  G.release = function () { AG.can.hold = false; };

  G.tapFlower = function (f) {
    var p = this.plant;
    f.tapT = 0.6;
    if (f.state === 'open' || f.state === 'opening') { AG.audio.play('flower', this.ci); this.sparkAt(f.cx, f.cy, 8, f); }
    else if (f.state === 'wilted' || f.state === 'wilting') {
      if (f.state === 'wilting') f.state = 'wilted';
      p.dropCorolla(f, true);
      AG.cup.add(f, this.ci);
      AG.audio.play('pick');
    } else if (f.state === 'pod') {
      if (f.dry >= 0.98) this.harvest(f);
      else { AG.audio.play('blip'); }
    } else AG.audio.play('bud');
  };
  G.sparkAt = function (x, y, n) { for (var k = 0; k < n; k++) this.sparks.push({ x: x, y: y, vx: U.rand(-90, 90), vy: U.rand(-110, 30), l: 0, L: U.rand(0.5, 1.1), r: U.rand(1.5, 3.5) }); };

  /* 実をとる：種が袋へ */
  G.harvest = function (f) {
    var p = this.plant;
    if (!p.splitPod(f)) return;
    AG.audio.play('split');
    var P = AG.packs, ci = this.ci, n = f.seeds, self = this;
    P.setMode(1); P.target = 1;
    for (var k = 0; k < n; k++) {
      var sp = Math.random() < 0.12;
      (function (special, idx) {
        P.fly(f.cx + U.rand(-6, 6), f.cy + U.rand(-6, 6), ci, 0.25 + idx * 0.12, special, function () {
          P.counts[ci]++; if (special) { P.special[ci]++; AG.audio.play('special'); } else AG.audio.play('seedIn');
          P.save();
        });
      })(sp, k);
    }
    this.harvested = true;
  };

  /* ---------- 夜と朝 ---------- */
  G.animDay = function (from, to, dur) { this.dayAnim = { a: from, b: to, t: 0, d: dur }; };
  G.startDawn = function () {
    if (this.phase !== 'night') return;
    AG.audio.play('dawn');
    this.animDay(AG.sky.dayT, 1.06, 3.2);
    setPhase('dawn');
  };

  G.plantTopScreen = function () {
    var p = this.plant, top = 1e9;
    if (!p) return V.H;
    for (var i = 0; i < p.vines.length; i++) { var v = p.vines[i]; for (var j = 0; j < v.pts.length; j += 4) { var q = v.pts[j]; var y = cam.py(q.y, q.z); if (y < top) top = y; } }
    if (top > 1e8) top = cam.py(AG.pot.soilY + 4, AG.SEED_Z);
    return top;
  };

  /* ---------- カメラ ---------- */
  G.bbox = function () {
    var p = this.plant, b = { x0: -14, x1: 14, y0: 1e9, y1: -1e9 }, cT = cam.cosT, sT = cam.sinT;
    var add = function (x, y, z, m) { var yp = y * cT - z * sT; if (x - m < b.x0) b.x0 = x - m; if (x + m > b.x1) b.x1 = x + m; if (yp - m < b.y0) b.y0 = yp - m; if (yp + m > b.y1) b.y1 = yp + m; };
    add(0, AG.pot.soilY, 0, 3);
    for (var i = 0; i < p.vines.length; i++) { var v = p.vines[i]; for (var j = 0; j < v.pts.length; j += 3) { var q = v.pts[j]; add(q.x, q.y, q.z, 2); } }
    for (i = 0; i < p.nodes.length; i++) { var n = p.nodes[i]; if (n.born && n.fr && n.leafG > 0.2) add(n.fr.cx, n.fr.cy, n.fr.cz, n.blade * 0.55); }
    if (this.support && this.support.ins > 0.5) { add(-this.support.width / 2 + 5, this.support.height * 0.5, 0, 0); add(this.support.width / 2 - 5, this.support.height * 0.5, 0, 0); }
    return b;
  };
  G.frameCamera = function (dt, snap) {
    var ph = this.phase, p = this.plant, P = AG.pot, sT = cam.sinT, cT = cam.cosT;
    var soilYp = P.soilY * cT - AG.SEED_Z * sT, deckYp = P.deckY * cT;
    this.axT = 0.45; this.ayT = 0.5;
    if (ph === 'intro' || ph === 'planting' || ph === 'swapOut' || ph === 'swapIn') {
      this.ayT = 0.42;
      cam.frame(-22, 22, deckYp - 3, P.yRim * cT + 9, 0.6, 0.56);
    } else if (ph === 'germ' && p.stage !== 'open') {
      var sd = p.seed.y * cT - p.seed.z * sT;
      var e = U.smooth(p.gm.emerge), r = U.smooth(p.gm.root);
      var yA = U.lerp(U.lerp(sd - 3.2, sd - 5.6, r), soilYp - 5, e), yB = U.lerp(U.lerp(sd + 3.0, sd + 2.6, r), soilYp + 7, e);
      cam.frame(-8, 8, yA, yB, 0.8, 0.8);
    } else if (ph === 'germ' || (ph === 'young' && p.vines.length && p.vines[0].L < 4)) {
      cam.frame(-10, 10, soilYp - 4.5, soilYp + p.hypH + 9, 0.8, 0.8);
    } else {
      var b = this.bbox();
      if (ph === 'support') { this.axT = 0.585; }
      var y1 = Math.max(b.y1 + 4, soilYp + 16);
      /* 支柱の先も少し見せる（つるの行き先） */
      if (this.support && this.support.ins > 0.3) y1 = Math.max(y1, Math.min(this.support.height * cT + 4, b.y1 + 34));
      /* 背が高くなったら鉢の下を少し切って、株を大きく見せる */
      var tallK = U.sstep(48, 84, b.y1 - soilYp);
      var y0 = Math.min(b.y0, U.lerp(deckYp - 3, soilYp - 11, tallK));
      if (ph === 'support' || (ph === 'young')) y0 = Math.min(b.y0, soilYp - 8);
      /* 種袋（左下）や色水（右下）が出ているときは、株を少し左寄りのまん中へ */
      if ((AG.packs.show > 0.3 && AG.packs.modeT === 1) || AG.cup.show > 0.3) this.axT = 0.43;
      var x0 = Math.min(b.x0, -12), x1 = Math.max(b.x1, 12);
      if (ph === 'bloom' || ph === 'night' || ph === 'dawn') {
        /* 咲く花のまわりへ寄る */
        var fb = this.flowerBox();
        if (fb) { x0 = fb.x0 - 14; x1 = fb.x1 + 14; y0 = fb.y0 - 12; y1 = fb.y1 + 12; if (y1 - y0 < 50) { var my = (y0 + y1) / 2; y0 = my - 25; y1 = my + 25; } }
      }
      /* 支柱えらび：左に並ぶ支柱の絵と、右のじょうろに鉢がかからない大きさに */
      /* 水やりの最中は、土がしみていく様子が見えるよう鉢の上まで入れる */
      if (AG.can.state !== 'rest') { y0 = Math.min(y0, soilYp - 9); x0 = Math.min(x0, -14); x1 = Math.max(x1, 14); }
      cam.frame(x0, x1, y0, y1, 0.74, U.lerp(0.8, 0.95, tallK), ph === 'support' ? 18 * V.H / 1024 : 34 * V.H / 1024);
      this.keepPotClear();
    }
    if (snap) { cam.ax = this.axT; cam.ay = this.ayT; cam.snap(); }
  };
  /* 左下の種袋・右下の色水に、鉢（画面の下のほう）が重ならないように目標をずらす */
  G.keepPotClear = function () {
    var W = V.W, P = AG.pot, left = 0, right = W;
    var Pk = AG.packs, Cu = AG.cup;
    if (Pk.target > 0.5 && Pk.modeT === 1) left = Pk.items[4].mx + Pk.pw * 0.7 * 0.55 + 8;
    if (Cu.show > 0.3 || Cu.n > 0) { var cp = Cu.pos(); right = cp.x - cp.h * 1.2 - 8; }
    if (left <= 0 && right >= W) return;
    var potTopY = V.H * this.ayT - (P.yRim * cam.cosT - P.Rt * cam.sinT - cam.ty) * cam.ts;
    if (potTopY > V.H) return; /* 鉢が画面の外なら気にしない */
    var R = P.Rt + 0.6;
    for (var it = 0; it < 3; it++) {
      var sL = W * this.axT + (-R - cam.tx) * cam.ts, sR = W * this.axT + (R - cam.tx) * cam.ts;
      if (sR - sL > right - left) { cam.ts *= Math.max(0.6, (right - left) / (sR - sL)); continue; }
      if (sL < left) cam.tx -= (left - sL) / cam.ts;
      else if (sR > right) cam.tx += (sR - right) / cam.ts;
      break;
    }
  };
  G.flowerBox = function () {
    var p = this.plant, b = null, cT = cam.cosT, sT = cam.sinT;
    for (var i = 0; i < p.flowers.length; i++) {
      var f = p.flowers[i];
      if (f.state !== 'night' && f.state !== 'opening' && f.state !== 'open') continue;
      var yp = f.base.y * cT - f.base.z * sT;
      if (!b) b = { x0: f.base.x, x1: f.base.x, y0: yp, y1: yp };
      b.x0 = Math.min(b.x0, f.base.x); b.x1 = Math.max(b.x1, f.base.x); b.y0 = Math.min(b.y0, yp); b.y1 = Math.max(b.y1, yp);
    }
    return b;
  };

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    this.time += dt; this.pt += dt; this.idle += dt;
    var p = this.plant, P = AG.pot, sky = AG.sky, ph = this.phase, i;
    if (this.careCD > 0) this.careCD -= dt;
    AG.wind = Math.max(0, (AG.wind || 0) - dt * 0.5);
    this.flash = Math.max(0, this.flash - dt * 2.5);

    /* 一日の時間のアニメーション */
    if (this.dayAnim) {
      var da = this.dayAnim; da.t += dt;
      var k = U.easeInOut(da.t / da.d);
      var v = U.lerp(da.a, da.b, k); sky.dayT = v >= 1 ? v - 1 : v;
      if (da.t >= da.d) this.dayAnim = null;
    }

    /* 水やりで土がしめる */
    if (AG.can.pouring) {
      P.water(0.55 * dt);
      for (i = 0; i < p.nodes.length; i++) { var nd = p.nodes[i]; if (nd.born) nd.drops = Math.min(1.2, (nd.drops || 0) + dt * 1.5); }
    }
    for (i = 0; i < p.nodes.length; i++) { var n2 = p.nodes[i]; if (n2.drops) n2.drops = Math.max(0, n2.drops - dt * (0.05 + 0.1 * AG.light.sunny)); }

    switch (ph) {
      case 'intro':
        AG.packs.setMode(0); AG.packs.target = 1;
        if (this.idle > 3) AG.packs.hint = 0.5;
        /* 何もしない子は7秒、関係ない所ばかりさわる子も10秒で種が選ばれる（60秒以内につるが伸びるように） */
        if ((this.idle > 7 && this.time > 6) || this.time > 10) this.choosePacket((Math.random() * 5) | 0);
        break;
      case 'planting':
        this.updatePlanting(dt);
        break;
      case 'germ':
        p.germUpdate(dt, p.water, AG.light.sunny);
        if (p.stage === 'seed' && this.pt > 1.2) { if (this.idle > 1.5) AG.can.hint = 0.5; if (this.idle > 6 || this.pt > 5) { AG.can.start(true); this.idle = 0; } }
        if ((p.stage === 'root' || p.stage === 'emerge') && p.water < 0.25) { AG.can.hint = 0.5; this.germDryT = (this.germDryT || 0) + dt; if (this.idle > 5 || this.germDryT > 5) { AG.can.start(true); this.idle = 0; this.germDryT = 0; } }
        /* 芽が土から出るころ、雲が太陽をかくす → 子葉は黄色くとじたまま。雲をどけると光で緑にひらく */
        if (p.stage === 'emerge' && !this.germCloud) { this.germCloud = true; sky.sendBlocker(); }
        if (p.stage === 'open' && AG.light.sunny < 0.45) {
          var bl = sky.blockerActive(); this.sunHint = 0.5;
          this.darkOpenT = (this.darkOpenT || 0) + dt;
          /* だれもさわらないときは、少し待ってから雲が流れていく */
          if (this.darkOpenT > 3.5 && (this.idle > 3 || this.darkOpenT > 5.5) && bl) { sky.blowCloud(bl, 0); AG.audio.play('cloud'); }
        }
        if (p.stage === 'grow') setPhase('young');
        break;
      case 'young':
        p.germUpdate(dt, p.water, AG.light.sunny);
        this.passiveGrow(dt, 1.3);
        if (p.vines[0] && p.vines[0].L > 6.5 && this.pt > 2) { setPhase('support'); AG.supportPick.target = 1; }
        break;
      case 'support':
        p.germUpdate(dt, p.water, AG.light.sunny);
        this.passiveGrow(dt, 0.6);
        if (this.pt > 3) AG.supportPick.hint = 0.5;
        if (this.pt > 8 || this.time > 44) this.chooseSupport(AG.SUPPORT_TYPES[this.roundNo % 3]);
        break;
      case 'grow':
        this.updateGrow(dt);
        break;
      case 'dusk':
        this.updateGrow(dt, true);
        if (!this.dayAnim) { setPhase('night'); }
        break;
      case 'night':
        this.updateGrow(dt, true);
        if (this.pt > 2) this.nightHint = 1;
        if (this.pt > 11) this.startDawn();
        break;
      case 'dawn':
        this.updateGrow(dt, true);
        this.nightHint = 0;
        if (!this.dayAnim) {
          var n = p.dawn();
          setPhase('bloom'); this.bloomN = n;
        }
        break;
      case 'bloom':
        this.updateGrow(dt, true);
        var opening = p.countState('opening') + p.countState('night', function (f) { return f.openDelay > 0; });
        if (opening === 0 && this.pt > 2 && !this.allOpenT) { this.allOpenT = this.pt; this.takeSnap(); }
        if (this.allOpenT && this.pt - this.allOpenT > 14) { this.allOpenT = 0; this.animDay(sky.dayT, 0.46, 9); setPhase('noon'); }
        break;
      case 'noon':
        this.updateGrow(dt, true);
        if (!this.dayAnim) { p.noon(); this.bloomedOnce = true; setPhase('grow'); }
        break;
      case 'swapOut':
        P.slide = U.easeIn(this.pt / 1.2);
        if (this.pt > 1.25) {
          var ps = this.pendingSeed || { ci: 0, v: 0 };
          this.roundNo++;
          P.reset(); P.slide = -1;
          this.newPlant(ps.ci, ps.v);
          AG.cup.reset();
          this.animDay(sky.dayT > 0.5 ? sky.dayT : sky.dayT, sky.dayT > 0.5 ? 1.12 : 0.14, 1.5);
          this.firstCapture = -1;
          setPhase('swapIn');
        }
        break;
      case 'swapIn':
        P.slide = -1 + U.easeOut(this.pt / 1.0);
        if (this.pt > 1.0) { P.slide = 0; var it = AG.packs.items[this.ci]; this.seedFly = { x: it.x, y: it.y + AG.packs.off(), t: 0 }; this.plant.stage = 'none'; setPhase('planting'); }
        break;
    }
    if (this.nightHint > 0 && ph !== 'night') this.nightHint = Math.max(0, this.nightHint - dt * 2);
    this.sunHint = Math.max(0, this.sunHint - dt);

    /* 60秒の約束：まだ巻きついていなければ急ぐ */
    if (!this.captured && this.time > 50 && this.roundNo === 0) this.hurry(dt);

    var env = { budBoost: AG.sky.beam > 0.3 ? 2 : 1 };
    p.update(dt, env);
    if (this.support) this.support.ins = Math.min(1, this.support.ins + dt * 1.3);
    P.update(dt, AG.light.sunny, p.stage === 'grow' ? 0.006 + p.totalLen() * 0.00008 : 0);
    sky.update(dt);
    AG.can.update(dt); AG.packs.update(dt); AG.supportPick.update(dt); AG.cup.update(dt); AG.cards.update(dt);
    this.handleEvents();
    for (i = this.sparks.length - 1; i >= 0; i--) { var s = this.sparks[i]; s.l += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 40 * dt; if (s.l > s.L) this.sparks.splice(i, 1); }
    this.frameCamera(dt);
    cam.ax = U.approach(cam.ax, this.axT, 1.5, dt); cam.ay = U.approach(cam.ay, this.ayT, 1.5, dt);
    cam.update(dt);
    AG.audio.update(dt, { pouring: AG.can.pouring, night: sky.nightK, day: 1 - sky.nightK, wind: AG.wind });
  };

  G.hurry = function (dt) {
    var p = this.plant;
    if (this.phase === 'intro') this.choosePacket(0);
    if (this.phase === 'germ') {
      if (p.stage === 'seed') { AG.pot.water(0.6); }
      var bl = AG.sky.blockerActive(); if (bl) AG.sky.blowCloud(bl, 0);
      p.germUpdate(dt * 2, 0.6, 1);
    }
    if (this.phase === 'young' && p.vines[0]) p.grow(4 * dt);
    if (this.phase === 'support' && this.pt > 1) this.chooseSupport(AG.SUPPORT_TYPES[0]);
  };

  G.passiveGrow = function (dt, rate) {
    var p = this.plant;
    var ok = p.water > 0.22 ? 1 : p.water > 0.14 ? 0.35 : 0.1, li = AG.light.sunny > 0.45 ? 1 : 0.2;
    p.grow(rate * ok * li * (1 + AG.sky.beam) * (1 + 0.6 * Math.max(0, p.vines.length - 1)) * dt);
    /* 若い芽のころは早めに（はじめの1分でつるが伸びるように） */
    var early = this.phase === 'young' || this.phase === 'support', dLim = early ? 3 : 9;
    if (p.water < (early ? 0.22 : 0.2)) { this.dryT += dt; if (this.dryT > 1.5) AG.can.hint = 0.5; if (this.dryT > dLim && (early || this.idle > 6 || this.dryT > 18) && AG.sky.nightK < 0.2 && this.phase !== 'bloom') { AG.can.start(true); this.dryT = 0; } } else this.dryT = 0;
  };

  G.updateGrow = function (dt, quiet) {
    var p = this.plant, sky = AG.sky;
    p.germUpdate(dt, p.water, AG.light.sunny);
    this.passiveGrow(dt, this.captured ? 1.5 : 0.8);
    /* 側枝（おうぎ形） */
    if (this.support && this.support.type === 'fan' && this.captured) {
      var main = p.vines[0];
      if (p.vines.length === 1 && main.L > 22 && main.nodes[2] && main.nodes[2].born) p.addSideVine(1, main.nodes[2]);
      if (p.vines.length === 2 && main.L > 34 && main.nodes[3] && main.nodes[3].born) p.addSideVine(2, main.nodes[3]);
      if (p.vines.length === 3 && main.L > 60 && main.nodes[5] && main.nodes[5].born) p.addSideVine(3, main.nodes[5]);
      if (p.vines.length === 4 && main.L > 72 && main.nodes[6] && main.nodes[6].born) p.addSideVine(4, main.nodes[6]);
    }
    if (quiet) return;
    /* つぼみ */
    this.budT += dt * (p.water > 0.22 && AG.light.sunny > 0.4 ? 1 : 0.2);
    if (this.budT > 4) { this.budT = 0; this.tryBud(false); }
    /* 雲がときどき太陽をかくす */
    this.cloudT -= dt;
    if (this.cloudT <= 0 && !sky.blockerActive()) { sky.sendBlocker(); this.cloudT = 26 + Math.random() * 14; this.darkT = 0; }
    if (sky.blockerActive() && AG.light.sunny < 0.5) {
      this.darkT += dt; if (this.darkT > 2) this.sunHint = 0.5;
      if (this.darkT > 12 && this.idle > 8) { sky.blowCloud(sky.blockerActive(), 0); AG.audio.play('cloud'); this.darkT = 0; }
    }
    /* 乾いた実・しぼんだ花：しばらくさわらないと、そっと合図 */
    this.tapHint = null;
    if (this.idle > 5) {
      for (var hi = 0; hi < p.flowers.length; hi++) {
        var hf = p.flowers[hi];
        if (!hf.scr || hf.cx < 0 || hf.cx > V.W || hf.cy < 0 || hf.cy > V.H) continue;
        if ((hf.state === 'pod' && hf.dry >= 0.98) || hf.state === 'wilted') { this.tapHint = hf; break; }
      }
    }
    /* つぼみがそろったら夕方へ */
    var ready = p.countState('bud', function (f) { return f.b > 0.9; }), half = p.countState('bud', function (f) { return f.b > 0.55; });
    var busy = p.countState('opening') + p.countState('open') + p.countState('wilting');
    if (busy === 0 && (ready >= 3 || (ready >= 1 && half >= 3 && this.pt > 16) || (ready >= 2 && this.pt > 26) || (ready >= 1 && this.pt > 40) || (ready >= 1 && p.growthRoom() < 1 && this.pt > 12))) {
      AG.audio.play('dusk');
      this.animDay(sky.dayT, 0.88, 6);
      setPhase('dusk');
    }
    /* 花が終わったら種袋を出す（次の種をえらべる） */
    if (this.bloomedOnce && busy === 0) { AG.packs.setMode(1); AG.packs.target = 1; }
  };

  /* ---------- 植えつけ ---------- */
  G.updatePlanting = function (dt) {
    var p = this.plant, P = AG.pot, t = this.pt;
    p.holeK = U.sstep(0.0, 0.4, t) * (1 - U.sstep(1.9, 2.5, t));
    if (this.seedFly) {
      var sf = this.seedFly; sf.t = U.clamp((t - 0.3) / 1.2, 0, 1);
      if (t > 1.5 && !sf.landed) { sf.landed = true; AG.audio.play('seedDrop'); p.gm.plant = 1; }
      if (t > 1.9 && !sf.soil) { sf.soil = true; AG.audio.play('soil'); }
    }
    if (t > 2.7) { this.seedFly = null; p.stage = 'seed'; p.gm.plant = 1; setPhase('germ'); this.idle = 0; }
  };

  /* ---------- 植物からの知らせ → 音と演出 ---------- */
  G.handleEvents = function () {
    var p = this.plant, ev, i;
    var list = p.events.concat(AG.events); p.events.length = 0; AG.events.length = 0;
    for (i = 0; i < list.length; i++) {
      ev = list[i];
      switch (ev.type) {
        case 'swell': AG.audio.play('swell'); break;
        case 'root': AG.audio.play('root'); break;
        case 'crack': AG.audio.play('crack'); break;
        case 'cotyOpen': AG.audio.play('coty'); break;
        case 'leaf': if (p.stage === 'grow') AG.audio.play('leaf'); break;
        case 'capture':
          AG.audio.play('capture');
          if (!this.captured) {
            this.captured = true; this.firstCapture = this.time;
            /* はじめて巻きついた：ぐんと伸びる */
            p.grow(40);
            this.sparkAtTips(16);
          }
          break;
        case 'bud': AG.audio.play('bud'); break;
        case 'opening': break;
        case 'open': AG.audio.play('open', this.flowerCount++); this.sparkAt(ev.d.cx || V.W / 2, ev.d.cy || V.H / 2, 10); break;
        case 'wilting': AG.audio.play('wilt'); break;
        case 'drop': AG.audio.play('drop'); break;
        case 'pourStart': this.care('water'); break;
      }
    }
    if (this.support && this.support.ins > 0.98 && !this.support.thunked) { this.support.thunked = true; AG.audio.play('thunk'); }
  };

  /* 満開の写真（観察カード用） */
  G.takeSnap = function () {
    var p = this.plant; if (p.snap) return;
    p.snapPending = true;
  };
})(window);
