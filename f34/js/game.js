/* 入道雲 — 進行（はじめ → もくもく育つ → かなとこ雲 → 夕焼けと遠くの稲光）
   さわらなくても時間で進み、60秒以内にかなとこ雲になる。さわると早く、たくさん湧く。 */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U, V = NY.view, cam = NY.cam, C = NY.cloud, LT = NY.lightning;
  var G = NY.game = {};
  var rnd = U.rng(7);

  G.AUTO_START = 7;      /* さわらなくても、この秒数で育ちはじめる */
  G.GROW_TIME = 31;      /* さわらないときに、育ちはじめてから天井に届くまで（秒） */

  G.init = function () {
    G.t = 0; G.phase = 'calm'; G.grow = 0; G.boost = 0; G.anvilAt = -1; G.S = 0; G.idle = 0;
    G.nextThermal = 1.5; G.taps = 0; G.pulse = 0; G.rings = []; G.fade = G.fade || 0; G.duskT = 0;
    G.hy = 0.66; G.zoom = 1.3 * Math.pow(tallK(), 0.85); G.lastFlash = -9;
    C.reset(20261203 + Math.floor(Math.random() * 1000));
    LT.flashes.length = 0; LT.next = 5;
    cam.set(G.hy, G.zoom);
    G.hy0 = G.hy;
    G.mainTop();
    C.update(0, G.mainY, false);
  };

  /* 見た目のてっぺん → サーマルの頭の位置 */
  G.visualTop = function () { return 2.5 + (C.tropo + 1.6 - 2.5) * G.grow; };
  G.mainTop = function () {
    var vt = G.visualTop(), y = vt;
    for (var i = 0; i < 3; i++) {
      var Rc = 0.95 + 1.75 * U.sstep(2.2, 7.5, y) + 0.7 * U.sstep(8.5, C.tropo, y);
      y = vt - 0.55 * Rc;
    }
    G.mainY = Math.max(2.15, y);
    return G.mainY;
  };

  G.start = function () {
    if (G.phase !== 'calm') return;
    G.phase = 'grow'; G.startAt = G.t;
    if (NY.audio) NY.audio.swell();
  };

  /* 雲のまわりの下から、新しい雲が湧き上がる */
  function autoThermal(xHint) {
    var T = C.main, side = xHint !== undefined ? Math.sign(xHint - T.ax) || 1 : (rnd() < 0.55 ? 1 : -1);
    var Rc = rnd.range(0.75, 1.25) * (0.75 + 0.55 * G.grow);
    var x = xHint !== undefined ? U.clamp(xHint, T.ax - 8, T.ax + 8) : T.ax + side * (T.Rc * 0.8 + rnd.range(0.2, 1.0 + 3.6 * G.grow));
    if (Math.abs(x - T.ax) < T.Rc * 0.6) x = T.ax + side * T.Rc * 0.75;
    var top = G.visualTop(), out = U.sat((Math.abs(x - T.ax) - T.Rc) / 5);
    var yMax = C.base + (top - C.base) * rnd.range(0.22, 0.5) * (1 - 0.45 * out) + Rc;
    yMax = Math.min(yMax, C.tropo - 2);
    C.addThermal(x, T.az - rnd.range(0.5, 2.2), Math.max(C.base + Rc * 1.8, yMax), Rc);
  }

  G.update = function (dt) {
    G.t += dt; G.idle += dt; G.pulse += dt;
    var T = C.main;
    if (G.phase === 'calm' && G.t > G.AUTO_START) G.start();
    if (G.phase === 'grow') {
      var rate = (1 / G.GROW_TIME) * (0.62 + 0.62 * Math.sin(Math.PI * Math.min(1, G.grow)));
      G.grow = Math.min(1, G.grow + (rate + G.boost) * dt);
      G.boost = U.approach(G.boost, 0, 0.9, dt);
      G.nextThermal -= dt;
      if (G.nextThermal <= 0 && G.grow < 0.97 && C.thermals.length < 10) { autoThermal(); G.nextThermal = rnd.range(2.2, 3.6) * (1 - 0.3 * G.grow); }
      if (G.grow >= 0.9 && G.anvilAt < 0) { G.anvilAt = G.t; G.phase = 'anvil'; }
    }
    if (G.phase === 'anvil') {
      var r2 = (1 / G.GROW_TIME) * 0.7;
      G.grow = Math.min(1, G.grow + (r2 + G.boost) * dt);
      G.boost = U.approach(G.boost, 0, 0.9, dt);
      /* かなとこ雲ができて少したつと、夕方へ */
      /* 金色と紫に染まるあいだ（S 0.6〜1.35）はゆっくり */
      if (G.t - G.anvilAt > 8) G.S = Math.min(2, G.S + dt / (G.S < 0.6 ? 14 : G.S < 1.35 ? 32 : 28));
      /* たそがれのあと、しばらくすると静かに次の朝へ */
      if (G.S >= 2) { G.duskT = (G.duskT || 0) + dt; if (G.duskT > 38 && !G.fadeDir) G.fadeDir = 1; }
    }
    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 1.6, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) { var keep = G.t; G.init(); G.fade = 1; G.fadeDir = -1; G.morning = true; }
      else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
    G.mainTop();
    C.update(dt, G.mainY, G.anvilAt >= 0);
    LT.update(dt, G.S, G.S > 0.72);

    /* カメラ：雲が大きくなると見上げて、少し引く */
    var hyT = U.lerp(0.66, 0.86, U.sstep(0.06, 0.78, G.grow));
    G.hy = U.approach(G.hy, hyT, 0.9, dt);
    /* はじめは少し寄って、小さな雲を大きめに見せる */
    var zMax = U.lerp(1.3, 1, U.sstep(0.02, 0.35, G.grow)) * Math.pow(tallK(), 0.85);
    var zT = Math.min(zMax, fitZoom(G.hy, G.visualTop() + 0.5, 0.1));
    G.zoom = U.approach(G.zoom, zT, 0.9, dt);
    cam.set(G.hy, G.zoom);
    /* 縦長の画面では、雲の柱がまんなかに来るように少し横を向く */
    cam.ox = -cam.f * T.ax / T.az * U.sstep(1.05, 0.8, cam.W / cam.H);

    for (var i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
  };

  /* 縦長の画面は横はばで焦点距離が決まるので、そのぶん寄ってよい（1〜1.45） */
  function tallK() { return U.clamp(cam.H * 1.95 / cam.f0, 1, 1.45); }

  /* てっぺん（高さ top）が画面の上から frac の位置に来る zoom */
  function fitZoom(hyFrac, top, frac) {
    var z = C.main.az, lo = 0.55, hi = 1.6, e = Math.atan(top / z), H = cam.H;
    for (var k = 0; k < 18; k++) {
      var mid = (lo + hi) * 0.5, f = cam.f0 * mid, p = Math.atan((hyFrac * H - H * 0.5) / f);
      var y = H * 0.5 - f * Math.tan(e - p);
      if (y < frac * H) hi = mid; else lo = mid;
    }
    return lo;
  }

  /* ---------- さわる ---------- */
  G.tap = function (x, y) {
    G.idle = 0; G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    var p = C.hit(x, y, 1.8), T = C.main;
    if (G.phase === 'calm') {
      G.start();
      if (p) C.bulge(p);
      G.boost += 0.01;
      if (NY.audio) NY.audio.pop(0.8);
      return;
    }
    /* 夕方：雲の中がかすかに光る */
    if (G.S > 0.72) {
      if (G.t - G.lastFlash > 1.5 && (LT.time || 0) - LT.last > 1.5) {
        G.lastFlash = G.t;
        var fx, fy, fz;
        if (p && p.kind !== 'anvil') { fx = p.x; fy = p.y; fz = p.z + 0.6; }
        else { fy = U.clamp(cam.unprojY(y, T.az), 2.5, T.y - 0.5); fx = U.clamp(cam.unprojX(x, T.az), T.cx(fy) - T.Rc * 1.2, T.cx(fy) + T.Rc * 1.2); fz = T.az; }
        LT.trigger(fx, fy, fz, 0.55 + 0.3 * U.sstep(0.7, 1.6, G.S), G.S > 1.1 && Math.random() < 0.25);
      } else if (p && p.kind !== 'anvil') C.bulge(p);
      return;
    }
    if (NY.audio) NY.audio.pop(p ? 0.8 : 0.6);
    G.boost = Math.min(0.045, G.boost + 0.011);
    if (p && p.kind !== 'anvil') C.bulge(p);
    /* 雲の下や横をさわると、そこから新しい雲が湧く */
    var wy = cam.unprojY(y, T.az);
    if (!p || wy < 3.5) {
      if (G.grow < 0.97 && C.thermals.length < 11) autoThermal(cam.unprojX(x, T.az));
    }
  };
})(window);
