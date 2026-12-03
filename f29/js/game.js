/* ガラス吹き工房 — 進行（吹く・回す・冷ます・棚へ）と、手伝い（入力がなくても60秒以内に進む） */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U, V = GB.view, cam = GB.cam;

  var G = GB.game = {
    phase: 'work', time: 0, pt: 0, idle: 0, round: 0,
    glass: null, pressing: false, spinIn: null, spinT: 9, lastSpin: 0,
    autoSpin: 0, autoPuffT: 0, puffT: 0, blowSum: 0, puffs: 0,
    tip: { x: 0, y: 0 }, tipOff: { x: 0, y: 0 },
    carry: null, sparks: [], flash: 0, colorNext: 1, pickT: 0, pick: -1, dishA: 0,
    hint: 0, hintSpin: 0
  };

  G.init = function () {
    G.newRound(0, true);
  };

  /* 新しいガラスの玉 */
  G.newRound = function (color, first) {
    G.round++;
    G.glass = new GB.Glass({ seed: 1000 + G.round * 77, color: color });
    G.time = 0; G.pt = 0; G.idle = 0; G.blowSum = 0; G.puffs = 0; G.autoSpin = 0;
    G.pick = -1; G.carry = null; G.styled = false;
    if (first) { G.phase = 'work'; G.tipOff.x = 0; G.tipOff.y = 0; }
    else {
      /* 炉の口から玉を取り出してくる */
      G.phase = 'out';
      G.tipOff.x = (V.L.holeX - V.L.tipX); G.tipOff.y = (V.L.holeY - V.L.tipY);
      G.glass.glow = 1.0;   /* 炉から出したては明るい */
    }
  };

  G.tipPos = function () { return { x: V.L.tipX + G.tipOff.x, y: V.L.tipY + G.tipOff.y }; };

  /* ---------- 入力 ---------- */
  G.down = function (x, y) {
    G.idle = 0;
    if (cam.pan > 0.5 || G.phase === 'shelf') { GB.shelf.tap(x, y); return; }
    if (G.phase === 'pick') {
      var d = GB.pipe.hitDish(x, y);
      if (d) { G.choose(d.i); return; }
    }
    if (G.phase === 'work') {
      G.pressing = true;
      G.glass.puff = 1; G.puffs++;
      G.glass.b = Math.min(1, G.glass.b + 0.022);
      GB.pipe.puff(1);
      GB.audio.breath(true);
    } else if (G.phase === 'cool' || G.phase === 'shine') {
      GB.audio.play('tink', 0.5);
      G.sparkAt(x, y, 4);
    }
  };
  G.move = function (dx, dy, dtm) {
    if (cam.pan > 0.5) return;
    /* どの向きに動かしても回る（たての動きが竿を転がす向き） */
    var v = (Math.abs(dy) > Math.abs(dx) * 0.6 ? dy : dx * 0.7) / Math.max(0.008, dtm);
    var w = U.clamp(v * 0.011, -7, 7);
    if (Math.abs(w) > 0.4) { G.spinIn = w; G.spinT = 0; G.idle = 0; }
  };
  G.up = function () {
    G.pressing = false;
    GB.audio.breath(false);
  };

  G.choose = function (i) {
    if (G.phase !== 'pick') return;
    G.pick = i; G.pickT = 0;
    G.glass.color = GB.COLORS[i]; G.glass.colorIdx = i;
    /* 色ガラスのかけら：玉の表面について、ふくらむうちに溶けて広がる */
    var gl = G.glass, r = gl.rnd;
    gl.chips = [];
    for (var k = 0; k < 70; k++) gl.chips.push({ x: r.range(0.12, 0.97), a: r() * 6.283, s: r.range(0.05, 0.11), on: r.range(1.05, 1.9) });
    GB.audio.play('pick');
    G.phase = 'dip';
  };

  G.sparkAt = function (x, y, n) {
    for (var i = 0; i < n; i++) G.sparks.push({ x: x + U.rand(-10, 10), y: y + U.rand(-10, 10), r: U.rand(5, 11), l: 0, L: U.rand(0.5, 1.0) });
  };

  /* ---------- 進める ---------- */
  G.update = function (dt) {
    var gl = G.glass;
    G.time += dt; G.pt += dt; G.idle += dt; G.spinT += dt;
    G.flash = Math.max(0, G.flash - dt * 1.5);
    var inp = { blow: 0, spin: null };
    if (G.spinT < 0.12) inp.spin = G.spinIn; else G.spinIn = null;

    switch (G.phase) {
      case 'out': {
        /* 炉の口から竿を引き出す（約2秒） */
        var k = U.easeInOut(G.pt / 2.2);
        G.tipOff.x = (V.L.holeX - V.L.tipX) * (1 - k); G.tipOff.y = (V.L.holeY - V.L.tipY) * (1 - k);
        inp.spin = 2.5;
        if (G.pt > 2.2) { G.phase = 'pick'; G.pt = 0; G.tipOff.x = 0; G.tipOff.y = 0; }
        break;
      }
      case 'pick':
        /* 色の皿をえらぶ。えらばなければ順番の色 */
        inp.spin = 1.6;
        if (G.pt > 7) G.choose(G.colorNext % GB.COLORS.length);
        break;
      case 'dip': {
        /* マーバーの上の色の皿へ玉をおろして転がす */
        G.pickT += dt;
        var d = GB.pipe.dishes[G.pick], tp = G.tipPos();
        var dd = d ? { x: d.x + V.s * 3.4 - V.L.tipX, y: d.y - d.r * 0.3 - V.s * 2.4 - V.L.tipY } : { x: 0, y: 0 };
        var e = U.sstep(0, 1, G.pickT) * (1 - U.sstep(2.1, 3.0, G.pickT));
        G.tipOff.x = dd.x * e; G.tipOff.y = dd.y * e;
        inp.spin = 3;
        if (G.pickT > 1 && G.pickT < 2.1 && Math.random() < dt * 14 && d) G.sparkAt(d.x + U.rand(-20, 20), d.y - 10, 1);
        if (G.pickT > 3.0) { G.phase = 'work'; G.pt = 0; G.time = 0; G.tipOff.x = 0; G.tipOff.y = 0; G.colorNext = G.pick + 1; }
        break;
      }
      case 'work': workUpdate(dt, inp); break;
      case 'finish':
        /* 形をそろえる仕上げの回転 */
        inp.spin = 3.2;
        if (G.pt > 1.6) { G.phase = 'cool'; G.pt = 0; GB.audio.play('cool'); }
        break;
      case 'cool':
        gl.tc = U.clamp(G.pt / 9, 0, 1);
        if (inp.spin === null) inp.spin = 1.2 * (1 - gl.tc) + 0.5;
        if (Math.random() < dt * 3 * gl.tc) G.glint();
        if (G.pt > 9) { G.phase = 'shine'; G.pt = 0; GB.audio.play('done'); G.glint(); G.glint(); }
        break;
      case 'shine':
        if (inp.spin === null) inp.spin = 0.5;
        if (Math.random() < dt * 4) G.glint();
        if (G.pt > 2.2) G.startCarry();
        break;
      case 'carry':
        G.carryUpdate(dt);
        break;
      case 'shelf':
        GB.shelf.update(dt);
        if (G.idle > 28) G.goBack();
        break;
      case 'back':
        cam.pan = 1 - U.easeInOut(G.pt / 1.8);
        if (G.pt > 1.8) { cam.pan = 0; G.newRound(0, false); }
        break;
    }
    if (G.phase !== 'out') gl.glow = U.approach(gl.glow, 0.8, 0.5, dt);
    if (G.phase !== 'carry' && G.phase !== 'shelf' && G.phase !== 'back') gl.update(dt, inp);
    else if (G.phase === 'carry') gl.update(dt, { spin: 0 });
    /* ガラスの光る強さ */
    gl.emit = U.clamp(1 - U.sstep(0.6, 0.98, gl.tc), 0, 1);
    for (var i = G.sparks.length - 1; i >= 0; i--) { G.sparks[i].l += dt; if (G.sparks[i].l > G.sparks[i].L) G.sparks.splice(i, 1); }
    G.hint = U.approach(G.hint, G.phase === 'work' && G.idle > 3.5 && gl.b < 0.9 ? 1 : 0, 3, dt);
    G.hintSpin = U.approach(G.hintSpin, G.phase === 'work' && gl.droop() > 0.9 && G.spinT > 2 ? 1 : 0, 3, dt);
  };

  function workUpdate(dt, inp) {
    var gl = G.glass, t = G.time;
    if (G.pressing) { inp.blow = 0.068; G.blowSum += dt; G.puffT += dt; if (G.puffT > 0.9) { G.puffT = 0; GB.pipe.puff(0.7); } }
    /* 手伝い：時間がたつと、だれかがそっと吹いてくれる（入力がなくても 36 秒で花瓶の形） */
    var bMin = U.clamp((t - 6) / 30, 0, 1);
    if (gl.b < bMin) {
      inp.blow = Math.max(inp.blow, 0.06);
      G.autoPuffT += dt;
      if (G.autoPuffT > 1.3) { G.autoPuffT = 0; GB.pipe.puff(0.6); gl.puff = 0.6; GB.audio.play('puff', 0.6); }
    }
    /* 手伝い：たれてきたら、そっと回してくれる */
    if (G.spinT > 2.4 && (gl.droop() > 1.1 || (t > 20 && gl.droop() > 0.6))) G.autoSpin = 2.2;
    if (G.autoSpin > 0) {
      if (inp.spin === null) inp.spin = 2.6;
      G.autoSpin -= dt;
      if (gl.droop() < 0.25) G.autoSpin = Math.min(G.autoSpin, 0.3);
    }
    /* 吹いた量で形のちがい（よく吹く → まるく大きく） */
    if (gl.b > 0.5 && !G.styled) {
      G.styled = true;
      var big = U.clamp(G.blowSum / 9 + G.puffs / 30, 0, 1);
      gl.setStyle(0.25 + big * 0.7);
    }
    if (gl.b >= 0.999 && gl.bShow > 0.985) {
      G.phase = 'finish'; G.pt = 0; G.pressing = false; GB.audio.breath(false);
      GB.audio.play('shape');
    }
  }

  /* 冷めたガラスのきらめき */
  G.glint = function () {
    var gl = G.glass, tp = G.tipPos();
    var u = U.rand(0.25, 0.9) * gl.u1, a = gl.at(u), side = Math.random() < 0.5 ? 1 : -1;
    var v = (a.C + side * a.R * U.rand(0.55, 0.92)) * V.s;
    var x = tp.x + V.L.ax * u * V.s + (-V.L.ay) * v, y = tp.y + V.L.ay * u * V.s + V.L.ax * v;
    G.sparks.push({ x: x, y: y, r: U.rand(8, 16), l: 0, L: U.rand(0.6, 1.1), glint: 1 });
  };

  /* ---------- 竿から外して棚へ ---------- */
  G.startCarry = function () {
    var tp = G.tipPos(), slot = GB.shelf.nextSlot();
    G.phase = 'carry'; G.pt = 0;
    GB.audio.play('crack');
    G.sparkAt(tp.x + V.L.ax * V.s * 0.3, tp.y, 5);
    G.carry = { x0: tp.x, y0: tp.y, a0: Math.atan2(V.L.ay, V.L.ax), s0: V.s, si: GB.shelf.slots.indexOf(slot) };
  };
  G.carryUpdate = function (dt) {
    var c = G.carry, gl = G.glass, T = 3.2;
    var k = U.clamp(G.pt / T, 0, 1);
    /* 竿から離れて少し下がり → 起き上がりながら棚へ */
    gl.flare = U.sstep(0.05, 0.6, k);
    cam.pan = U.easeInOut(U.clamp((G.pt - 0.6) / 2.2, 0, 1));
    /* 画面の大きさが途中で変わっても、置き場所は番号で引き直す */
    var sl = GB.shelf.slots[c.si], s1 = GB.shelf.scale();
    var L1 = gl.u1;
    var e = U.easeInOut(U.clamp((G.pt - 0.3) / (T - 0.3), 0, 1));
    var ang = U.lerp(c.a0, Math.PI / 2, U.easeInOut(U.clamp((G.pt - 0.2) / 1.8, 0, 1)));
    var s = U.lerp(c.s0, s1, e);
    /* 行き先は棚の場面の中（画面の右に1枚分ずれた所） */
    var tx = sl.x + V.W * (1 - cam.pan), ty = sl.y - L1 * s1;
    var drop = Math.sin(U.clamp(G.pt / 0.6, 0, 1) * Math.PI * 0.5) * V.s * 0.6;
    c.ox = U.lerp(c.x0 - V.W * cam.pan, tx, e);
    c.oy = U.lerp(c.y0 + drop, ty, e) - Math.sin(e * Math.PI) * V.H * 0.08;
    c.a = ang; c.s = s;
    if (G.pt > T) {
      GB.shelf.place(gl, sl);
      G.phase = 'shelf'; G.pt = 0; G.idle = 0; cam.pan = 1;
      GB.audio.play('place');
    }
  };

  G.goBack = function () {
    if (G.phase !== 'shelf') return;
    G.phase = 'back'; G.pt = 0;
    GB.audio.play('whoosh');
  };
})(window);
