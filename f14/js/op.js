// op.js — オペレーター: 子どもの指の動きを「すくう・はこぶ・あける」の動作に変える
//  ・地面をタップ → そこを 1 杯すくって、反対側の山へあける (自動)
//  ・なぞる → バケットが指についてくる (土の中では重くなり、すくえる)。はなすと山へ運ぶ
//  ・土の入ったバケットを好きな場所まで運んではなす → そこにあける (山の形を自分で作れる)
//  ・何もしないでいると、手のヒント → それでも待つとオペレーターが 1 杯掘ってみせる
(function () {
  'use strict';
  var G = window.G, T = G.T, M = G.M, D = G.DEG;
  var Op = G.Op = {};
  var A_READY = -88 * D, A_CARRY = -196 * D, A_DUMP = -12 * D;

  Op.reset = function () {
    Op.mode = 'idle'; Op.ph = 0; Op.t = 0;
    Op.queue = [];
    Op.digSide = 1; Op.lastDigX = 5.2;
    Op.finger = null;
    Op.idleT = 0; Op.helpT = 0; Op.hint = null;
    Op.target = null; Op.sw = null; Op.toManual = false;
    Op.scoops = 0;
  };
  function vS(x) { return -T.surfAt(x); }                    // 地表の高さ (上向き)
  function topV(x0, x1) { return -T.topIn(Math.min(x0, x1), Math.max(x0, x1)); }
  function tuckV() { return Math.max(3.4, topV(3.0, 9.6) + 2.0, topV(-9.6, -3.0) + 2.0); }
  function bucketW() { var c = M.bucketCenter(), cs = Math.cos(M.q.th); return [c[0] * cs, -c[1]]; }
  function lowV() { return Math.min(M.f.ty, M.f.p2y - 0.85); }
  function setMode(m) { Op.mode = m; Op.ph = 0; Op.t = 0; }
  function curl() {
    if (M.inSoil) return -96 * D - 92 * D * Math.min(1, M.fill / M.CAP);
    if (M.fill > 0.05) return A_CARRY;
    return A_READY;
  }
  // 掘るのにちょうどよい場所 (まだ浅いところ、まん中寄り)
  Op.suggest = function () {
    var its = G.Items.list;                       // 顔を出している宝物があれば、まずそれをすくう
    for (var k = 0; k < its.length; k++) {
      var it = its[k];
      if (it.state === 'surface' && it.x * Op.digSide > 3.2 && it.x * Op.digSide < 8.4) return it.x;
    }
    var h = T.holeInfo(Op.digSide), c = h ? G.clamp(h.c, 4.2 * Op.digSide, 7.2 * Op.digSide) : 5.4 * Op.digSide;
    if (Op.digSide < 0) c = h ? G.clamp(h.c, -7.2, -4.2) : -5.4;
    var best = c, bs = 1e9;
    for (var x = c - 1.5; x <= c + 1.5; x += 0.25) {
      if (Math.abs(x) < 3.2 || Math.abs(x) > 8.4) continue;
      var d = T.surfAt(x) - T.base0[T.colOf(x)];
      var s = d + 0.22 * Math.abs(x - c);
      if (s < bs) { bs = s; best = x; }
    }
    return best;
  };
  // タップした場所を、近くにある穴のまん中へ少し寄せる (宝物をねらったタップはそのまま)
  Op.aimDig = function (x) {
    var side = x > 0 ? 1 : -1, h = T.holeInfo(side);
    if (!h) return x;
    if (x < h.x0 - 1.6 || x > h.x1 + 1.6) return x;
    var its = G.Items.list;
    for (var k = 0; k < its.length; k++) if ((its[k].state === 'buried' || its[k].state === 'surface') && Math.abs(its[k].x - x) < 0.7) return x;
    return x + (h.c - x) * 0.38;
  };
  // あける場所: 山のまん中寄りで、低いところ (山が横に広がる)
  Op.dumpSpot = function (side) {
    if (side !== Op.digSide) return side * (5.75 + (Math.random() - 0.5) * 0.7);   // 山のてっぺんへ → 1 つの山に育つ
    var best = 6 * side, bs = 1e9;                                                // 穴の側へ戻すときは低いところへ
    for (var u = 3.4; u <= 8.2; u += 0.2) {
      var x = u * side, s = vS(x) + 0.2 * Math.abs(u - 5.6);
      if (s < bs) { bs = s; best = x; }
    }
    return best;
  };

  // 反対側へ回る (持ち上げる → 旋回)
  function swingStep(side) {
    var s = Op.sw;
    s.t += Op.dt;
    var f = M.f;
    M.aimBucket(M.fill > 0.05 ? A_CARRY : -125 * D);
    if (s.ph === 0) {
      var bw = bucketW();
      M.aimPin(Math.max(4.4, f.p2x - 0.3), Math.max(f.p2y + 0.6, tuckV()));
      if (lowV() > topV(bw[0] - 1.2, bw[0] + 1.2) + 0.45 || s.t > 2.4) { s.ph = 1; s.t = 0; }
    } else {
      M.aimSwing(side);
      M.aimPin(5.0, tuckV());
      if (Math.abs(G.wrap(M.q.th - M.t.th)) < 0.03 && Math.abs(M.v.th) < 0.25) return true;
    }
    return false;
  }

  Op.startScoop = function (x, depth) {
    setMode('scoop');
    Op.target = { x: x, depth: G.clamp(depth || 0.7, 0.45, 1.15) };
    Op.sw = null;
    Op.hint = null;
  };
  Op.startCarry = function (side, x) {
    setMode('carry');
    Op.target = { side: side, x: x === undefined ? Op.dumpSpot(side) : x };
    Op.sw = null;
  };
  Op.startDump = function () { setMode('dump'); };

  Op.update = function (dt) {
    Op.dt = dt; Op.t += dt;
    var f = M.f, side = M.side(), fg = Op.finger;
    M.bucketK = 1;
    if (fg && fg.down) { Op.idleT = 0; Op.hint = null; }
    switch (Op.mode) {
      case 'idle': {
        Op.idleT += dt;
        if (Op.queue.length) { var q = Op.queue.shift(); Op.startScoop(q.x, q.d); break; }
        if (Op.idleT > 6.5 && !Op.hint) Op.hint = { x: Op.suggest(), t: 0 };
        if (Op.hint) Op.hint.t += dt;
        if (Op.idleT > 15) { Op.idleT = 6.5; Op.helpT++; Op.startScoop(Op.hint ? Op.hint.x : Op.suggest(), 1.05); }
        break;
      }
      case 'manual': {
        if (!fg) { setMode('idle'); break; }
        if (Op.sw) { if (swingStep(Op.sw.side)) Op.sw = null; break; }
        var want = Math.abs(fg.x) > 1.6 ? (fg.x > 0 ? 1 : -1) : side;
        if (want !== side) { Op.sw = { side: want, ph: 0, t: 0 }; break; }
        var u = G.clamp(fg.x * side, 2.95, 9.1), v = G.clamp(-fg.y + 0.25, -4.7, 6.2);
        var rv = -T.rock[G.clamp(T.colOf(fg.x), 0, T.N - 1)] + 0.55;
        if (v < rv) v = rv;
        if (M.rockHit > 0) v += M.rockHit;
        M.aimCenter(u, v);
        M.aimBucket(curl());
        if (M.inSoil && M.dug > 0) { Op.digSide = side; Op.lastDigX = fg.x; }
        if (M.fill >= M.CAP * 0.98 && (M.inSoil || M.blocked > 0)) { Op.toManual = true; Op.startCarry(-side); }
        break;
      }
      case 'reach': {
        var tg = Op.target;
        if (Op.sw) { if (swingStep(Op.sw.side)) Op.sw = null; break; }
        if ((tg.x > 0 ? 1 : -1) !== side) { Op.sw = { side: tg.x > 0 ? 1 : -1, ph: 0, t: 0 }; break; }
        M.aimCenter(G.clamp(Math.abs(tg.x), 2.95, 9.1), G.clamp(-tg.y, vS(tg.x) + 0.6, 6.2));
        M.aimBucket(curl());
        if (Op.t > 2.2) setMode('idle');
        break;
      }
      case 'scoop': {
        var S = Op.target, sd = S.x > 0 ? 1 : -1, ud = Math.abs(S.x);
        if (Op.sw) { if (swingStep(Op.sw.side)) { Op.sw = null; Op.t = 0; } break; }
        if (sd !== side || !M.facing()) { Op.sw = { side: sd, ph: 0, t: 0 }; break; }
        var sv = vS(S.x), rockV = -T.rock[T.colOf(S.x)] + 1.5;
        var dep = Math.min(S.depth, sv + 1.45 - rockV);
        var hv = Math.max(sv + 1.85, topV(S.x - 0.4, S.x + 1.2) + 1.55);
        if (Op.ph === 0) {            // 真上へ
          M.aimPin(ud + 0.45, hv);
          M.aimBucket(-80 * D);
          if ((Math.hypot(f.p2x - ud - 0.45, f.p2y - hv) < 0.4 && Op.t > 0.2) || Op.t > 1.8) { Op.ph = 1; Op.t = 0; }
        } else if (Op.ph === 1) {     // 爪を土にさす
          M.aimPin(ud + 0.35, sv + 1.45 - dep);
          M.aimBucket(-90 * D);
          if (Op.t > 1.1 || M.f.p2y < sv + 1.55 - dep || M.rockHit > 0.02) { Op.ph = 2; Op.t = 0; }
        } else if (Op.ph === 2) {     // 底をなでるように手前へ引きながら巻きこむ
          var k = Math.min(1, Op.t / 1.0);
          M.aimPin(ud - 0.9, sv + 1.45 - dep + 0.12 + k * 0.32);
          M.aimBucket(-90 * D - 105 * D * k);
          if (M.dug > 0) { Op.digSide = sd; Op.lastDigX = S.x; }
          if (Op.t > 1.15 || M.fill >= M.CAP) { Op.scoops++; Op.startCarry(-sd); }
        }
        break;
      }
      case 'carry': {
        var C = Op.target;
        if (Op.ph === 0) {            // 持ち上げる
          M.aimBucket(A_CARRY);
          var bw = bucketW();
          M.aimPin(Math.max(4.2, f.p2x - 0.15), Math.max(f.p2y + 0.9, topV(bw[0] - 1.3, bw[0] + 1.3) + 2.3));
          if ((lowV() > topV(bw[0] - 1.2, bw[0] + 1.2) + 0.45 && Op.t > 0.25) || Op.t > 1.8) {
            if (Op.toManual) { Op.toManual = false; if (fg && fg.down) { setMode('manual'); break; } }
            if (M.fill < 0.04) { setMode('return'); break; }
            Op.ph = 1; Op.t = 0; Op.sw = { side: C.side, ph: 1, t: 0 };
          }
        } else if (Op.ph === 1) {     // 旋回
          if (swingStep(C.side)) { Op.sw = null; Op.ph = 2; Op.t = 0; }
        } else if (Op.ph === 2) {     // あける場所の上へ
          M.aimBucket(A_CARRY);
          var cu = Math.abs(C.x), cv = Math.max(topV(C.x - 1.1, C.x + 1.1) + 2.15, 2.4);
          M.aimPin(cu + 0.25, cv);
          if ((Math.hypot(f.p2x - cu - 0.25, f.p2y - cv) < 0.45 && Op.t > 0.2) || Op.t > 1.8) setMode('dump');
        }
        break;
      }
      case 'dump': {
        M.aimPin(f.p2x, f.p2y);
        if (Op.ph === 0) {
          M.bucketK = 0.75;
          M.aimBucket(A_DUMP);
          if ((M.fill < 0.02 && Op.t > 0.45) || Op.t > 2.2) { Op.ph = 1; Op.t = 0; }
        } else if (Op.ph === 1) {     // ねばる土はゆすって落とす
          M.bucketK = 1.4;
          M.aimBucket(A_DUMP + (Math.floor(Op.t / 0.13) % 2 ? 14 : -10) * D);
          if (Op.t > (M.site.sticky > 0.5 ? 0.55 : 0.26)) {
            M.fill = Math.min(M.fill, 0.0);
            if (fg && fg.down) setMode('manual'); else setMode('return');
          }
        }
        break;
      }
      case 'return': {
        if (Op.queue.length) { var q2 = Op.queue.shift(); Op.startScoop(q2.x, q2.d); break; }
        if (Op.ph === 0) {
          if (M.side() !== Op.digSide || !M.facing()) { if (!Op.sw) Op.sw = { side: Op.digSide, ph: 1, t: 0 }; if (swingStep(Op.digSide)) Op.sw = null; break; }
          Op.ph = 1; Op.t = 0;
        }
        var rx = Op.lastDigX, ru = G.clamp(Math.abs(rx), 3.2, 8.6);
        M.aimPin(ru + 0.4, Math.max(vS(rx) + 2.4, topV(rx - 1, rx + 1) + 1.9));
        M.aimBucket(A_READY);
        if (Op.t > 1.4) setMode('idle');
        break;
      }
    }
  };

  // ---- 指
  Op.down = function (x, y) {
    Op.finger = { x: x, y: y, sx: x, sy: y, t0: performance.now(), moved: 0, down: true, took: false };
    Op.idleT = 0; Op.hint = null;
    if (Op.mode === 'idle' || Op.mode === 'reach') { setMode('manual'); Op.finger.took = true; }
  };
  Op.move = function (x, y) {
    var fg = Op.finger; if (!fg) return;
    fg.moved = Math.max(fg.moved, Math.hypot(x - fg.sx, y - fg.sy));
    fg.x = x; fg.y = y;
    if (!fg.took && (fg.moved > 0.6 || performance.now() - fg.t0 > 450)) {
      if (Op.mode === 'scoop' || Op.mode === 'return' || (Op.mode === 'carry' && Op.ph !== 0)) { setMode('manual'); fg.took = true; Op.sw = null; }
      else if (Op.mode === 'carry' && Op.ph === 0) { Op.toManual = true; fg.took = true; }
    }
  };
  Op.hold = function () {
    var fg = Op.finger;
    if (fg && fg.down && !fg.took && performance.now() - fg.t0 > 450) Op.move(fg.x, fg.y);
  };
  Op.up = function () {
    var fg = Op.finger; if (!fg) return;
    fg.down = false;
    var tap = performance.now() - fg.t0 < 380 && fg.moved < 0.6;
    if (tap) { Op.tap(fg.sx, fg.sy); Op.finger = null; return; }
    if (Op.mode === 'manual') {
      if (Op.sw) Op.sw = null;
      if (M.fill > 0.1 * M.CAP) {
        var b = bucketW(), bs = b[0] > 0 ? 1 : -1;
        var away = bs !== Op.digSide || Math.abs(b[0] - Op.lastDigX) > 2.3;
        var above = lowV() > topV(b[0] - 0.8, b[0] + 0.8) + 0.35;
        if (away && above && M.facing()) Op.startDump();
        else Op.startCarry(-Op.digSide);
      } else setMode('idle');
    }
    Op.finger = null;
  };
  Op.tap = function (x, y) {
    if (Math.abs(x) < 2.7) { if (Op.mode === 'manual') setMode('idle'); return; }
    var s = T.surfAt(x), onGround = y > Math.min(s - 0.7, T.base0[G.clamp(T.colOf(x), 0, T.N - 1)] - 0.35);
    var busy = Op.mode !== 'idle' && Op.mode !== 'manual' && Op.mode !== 'reach';
    if (G.Audio) G.Audio.tap(!onGround);
    if (busy) {
      if (Op.mode === 'carry' && Op.ph < 2 && Math.abs(x) > 3.2 && (x > 0 ? 1 : -1) !== Op.digSide) { Op.target.side = x > 0 ? 1 : -1; Op.target.x = x; return; }
      if (onGround && Op.queue.length < 2) Op.queue.push({ x: Op.aimDig(x), d: G.clamp(y - s + 0.5, 0.95, 1.15) });
      return;
    }
    if (M.fill > 0.1 * M.CAP) { Op.startCarry(x > 0 ? 1 : -1, x); return; }
    if (onGround) Op.startScoop(Op.aimDig(x), G.clamp(y - s + 0.5, 0.95, 1.15));
    else { setMode('reach'); Op.target = { x: x, y: y }; Op.sw = null; }
  };
  Op.isAuto = function () { return Op.mode !== 'idle' && Op.mode !== 'manual'; };
})();
