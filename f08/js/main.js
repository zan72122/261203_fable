/* にじの しゅつげん — 進行・タッチ・合成
   雨上がり（雲の切れ間から光）→ 光が粒に当たって虹の一部 → 約60秒で空いっぱいの虹と副虹
   → 空気中の雨粒が減って虹がうすれる → 視線が足もとの庭へ → スプリンクラーのしぶきに小さな虹（余韻）
   → 雲がもどって雨 → また雨上がり。3回目は池の噴水のしぶきに見つかる */
(function () {
  'use strict';
  var NJ = window.NJ;
  var clamp = NJ.clamp, smooth = NJ.smooth, lerp = NJ.lerp;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var G, S, L, F, GD;
  var ready = false, buildId = 0;
  var view = { x: 0, y: 0, w: 1, h: 1 };
  var qs = 1;                         // 重いときに内部解像度を下げる係数
  var W = 0, H = 0;

  var maskC, maskX, bowC, bowX, rayC, rayX, lmC, lmX, bakeC, bakeX, landC, landX, poolSp;
  var pools = [];
  var maskIm, maskBin;                // マスクの画素ごとの「どの方角か」
  var MS = 8;                         // マスクの縮小率
  var NB = 72;                        // 虹を方角で分けた区画の数
  var Lb = new Float32Array(NB);      // その方角の水の粒に日が当たっている量
  var maskDirty = true, landDirty = true, frame = 0;

  var st = {
    name: 'after', t: 0, game: 0, cycle: 1, rain0: 0.42,
    rain: 0.42, q: 0.1, sun: 0, fin: 0, mist: 0.6, fog: 0.9, gland: 0, p: 0,
    wet: 1,            // 空気中に残る雨粒（へると空の虹がうすれる）
    tilt: 0,           // 視線の下がり具合 0（空）..1（足もとの庭）
    site: 'spr',       // 小さな虹が見つかる場所: 'spr' スプリンクラー / 'fnt' 池の噴水
    water: 0, boost: 0, gbow: 0, puffs: 0, linger: 38, found: false,
    lastTouch: -99, lastAuto: -99, gainT: 0, gainP: 0, fade: 0, offO: 0, offB: 0, offN: 0, offF: 0
  };
  /* 1・2回目はスプリンクラー（2回目は「来るぞ」と待てる）、3回目は池の噴水。そのあとは交互 */
  function siteFor(c) { return c <= 2 ? 'spr' : (c === 3 ? 'fnt' : (c % 2 === 0 ? 'spr' : 'fnt')); }
  var beams = [], pointers = {}, time = 0;
  var WIND = 0.17;
  var birds = [], birdT = 6;
  var dbg = {};

  /* ---------------- 画面の大きさ ---------------- */
  function layout() {
    var cw = window.innerWidth, ch = window.innerHeight;
    var vw = cw, vh = ch, asp = cw / ch;
    if (asp < 1.25) vh = cw / 1.3333; else if (asp > 2.05) vw = ch * 2.05;
    view.w = vw; view.h = vh; view.x = (cw - vw) / 2; view.y = (ch - vh) / 2;
    canvas.style.left = view.x + 'px'; canvas.style.top = view.y + 'px';
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.round(vw * dpr), h = Math.round(vh * dpr);
    if (w > 1800) { h = Math.round(h * 1800 / w); w = 1800; }
    return [w, h];
  }
  function applyCanvasSize() {
    canvas.width = Math.round(W * qs); canvas.height = Math.round(H * qs);
  }

  async function build() {
    var id = ++buildId;
    ready = false;
    var wh = layout();
    W = wh[0]; H = wh[1];
    applyCanvasSize();
    drawLoading();
    await NJ.pause();
    var g = NJ.makeGeom(W, H);
    var s = await NJ.buildSky(g);
    if (id !== buildId) return;
    drawLoading();
    var l = await NJ.buildLand(g);
    if (id !== buildId) return;
    var f = NJ.buildFx(g, l);
    var gd = await NJ.buildGarden(g, l, f);
    if (id !== buildId) return;
    G = g; S = s; L = l; F = f; GD = gd; GD.kind = st.site;
    NJ.debug.GD = GD; NJ.debug.G = G;
    maskC = NJ.canvas(W / MS, H / MS); maskX = maskC.getContext('2d');
    (function () {
      var mw = maskC.width, mh = maskC.height, d, i, x, y;
      maskIm = maskX.createImageData(mw, mh); d = maskIm.data;
      maskBin = new Float32Array(mw * mh);
      for (i = 0; i < d.length; i++) d[i] = (i & 3) === 3 ? 0 : 255;
      for (y = 0; y < mh; y++) for (x = 0; x < mw; x++) {
        var th = Math.atan2(g.Ay - (y + 0.5) * MS, (x + 0.5) * MS - g.Ax);
        if (th < -Math.PI / 2) th += Math.PI * 2;
        maskBin[y * mw + x] = clamp((th - g.thMin) / (g.thMax - g.thMin) * (NB - 1), 0, NB - 1.001);
      }
    })();
    bowC = NJ.canvas(S.bw, S.bh); bowX = bowC.getContext('2d');
    rayC = NJ.canvas(S.rw, S.rh); rayX = rayC.getContext('2d');
    lmC = NJ.canvas(W / MS, L.h / MS); lmX = lmC.getContext('2d');
    bakeC = NJ.canvas(W / MS, L.h / MS); bakeX = bakeC.getContext('2d');
    pools.length = 0;
    landC = NJ.canvas(W, L.h); landX = landC.getContext('2d');
    poolSp = NJ.radial(64, [255, 255, 255], function (r) { return Math.exp(-r * r * 3.4) * (1 - r * r * r); });
    maskDirty = true; landDirty = true;
    // 作り直したとき、日なたの跡は方角の記録から描きなおす
    repaintLandMask();
    ready = true;
    st.fade = 0;
  }
  function drawLoading() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, '#787e86'); g.addColorStop(0.6, '#a9adb1'); g.addColorStop(1, '#6f7673');
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  /* ---------------- 幾何の小物 ---------------- */
  function binAngle(i) { return G.thMin + (G.thMax - G.thMin) * (i / (NB - 1)); }
  function binOf(th) { return (th - G.thMin) / (G.thMax - G.thMin) * (NB - 1); }
  function lightAt(th) {          // その方角にさす日の光（0..1）
    var f = binOf(th), v = 0;
    if (f > -1 && f < NB) {
      var i = Math.floor(f), u = f - i;
      var a = Lb[clamp(i, 0, NB - 1)], b = Lb[clamp(i + 1, 0, NB - 1)];
      v = (a + (b - a) * u) * 0.72 * st.sun;
    }
    for (var k = 0; k < beams.length; k++) {
      var d = (th - beams[k].th) / 0.085;
      if (d > -3 && d < 3) v += beams[k].env * Math.exp(-d * d);
    }
    return v > 1 ? 1 : v;
  }
  function angleFor(x, y) {
    var dx = x - G.Ax, dy = G.Ay - y;
    if (dy < 0) dy = -dy;
    if (dy < 0.14 * G.R) dy = 0.14 * G.R;
    return clamp(Math.atan2(dy, dx), G.thMin + 0.03, G.thMax - 0.03);
  }

  /* ---------------- 光の束 ---------------- */
  function addBeam(x, y, opt) {
    var th = opt.th !== undefined ? opt.th : angleFor(x, y);
    var b = {
      th: th, x: x, y: y, born: time, held: !!opt.pt, pt: opt.pt || null, auto: !!opt.auto,
      life: opt.life || 1.7, env: 0, sw: opt.sw || 0, note: -1, noteT: -9, fx: !!opt.fx,
      onLand: y > G.yh + 0.02 * H && !opt.auto, ph: Math.random() * 6.28
    };
    beams.push(b);
    if (beams.length > 7) {
      for (var i = 0; i < beams.length; i++) if (!beams[i].held) { beams.splice(i, 1); break; }
    }
    return b;
  }
  function beamNote(b, vol) {
    var n = Math.round((G.thMax - b.th) / (G.thMax - G.thMin) * 10);
    if (n !== b.note && time - b.noteT > 0.13) { b.note = n; b.noteT = time; NJ.audio.chime(n, vol); }
  }
  function autoBeam(first) {
    var th;
    if (first) th = Math.PI * 0.64;
    else {
      // まだ光の当たっていない方角をえらぶ
      var best = 0, bv = 9, tries = 6;
      while (tries--) { var i = Math.floor(Math.random() * NB); var v = Lb[i] + Math.random() * 0.15; if (v < bv) { bv = v; best = i; } }
      th = binAngle(best);
    }
    var rr = G.R * 1.02;
    var b = addBeam(G.Ax + Math.cos(th) * rr, G.Ay - Math.sin(th) * rr, { th: th, auto: true, life: first ? 4.2 : 3.2, sw: (Math.random() < 0.5 ? -1 : 1) * 0.035 });
    st.lastAuto = time;
    beamNote(b, 0.42);
  }
  function updateBeams(dt) {
    var deposit = (st.name === 'reveal' || st.name === 'finale');
    for (var k = beams.length - 1; k >= 0; k--) {
      var b = beams[k];
      var alive = b.held || (time - b.born < b.life);
      if (b.held && b.pt) {
        b.x = b.pt.x; b.y = b.pt.y;
        var tt = angleFor(b.x, b.y);
        b.th += (tt - b.th) * Math.min(1, dt * 12);
        b.onLand = b.y > G.yh + 0.02 * H;
        beamNote(b, 0.5);
      } else if (b.sw) {
        b.th = clamp(b.th + b.sw * dt, G.thMin + 0.03, G.thMax - 0.03);
      }
      if (alive) b.env = Math.min(1, b.env + dt * 3.6);
      else { b.env -= dt / 1.25; if (b.env <= 0) { beams.splice(k, 1); continue; } }
      if (deposit && !b.fx) {
        var age = time - b.born, sig = lerp(0.05, 0.12, smooth(0, 0.8, age));
        var f = binOf(b.th), i0 = Math.max(0, Math.floor(f - 14)), i1 = Math.min(NB - 1, Math.ceil(f + 14));
        var rate = 0.92 * b.env * dt;
        for (var i = i0; i <= i1; i++) {
          var d = (binAngle(i) - b.th) / sig;
          var add = rate * Math.exp(-d * d);
          if (add > 0.0004 && Lb[i] < 1) { Lb[i] = Math.min(1, Lb[i] + add); maskDirty = true; }
        }
        paintPools(b, dt);
      }
    }
  }
  function poolList(b) {
    // 光の束が地面にとどく場所（遠く・丘・手前）
    var out = [], u = [Math.cos(b.th), -Math.sin(b.th)], d = G.Ay - G.yh;
    if (b.onLand) out.push([b.x, b.y]);
    var rho = Math.min((d - 0.04 * H) / Math.sin(b.th), 0.8 * G.R);
    var wob = 0.75 + 0.25 * Math.sin(time * 0.9 + b.ph);
    out.push([G.Ax + u[0] * rho * wob, G.Ay + u[1] * rho * wob]);
    out.push([G.Ax + u[0] * rho * 0.48 * wob, G.Ay + u[1] * rho * 0.48 * wob]);
    var rh = (d + 0.05 * H) / Math.sin(b.th);
    if (rh < 1.3 * G.R) out.push([G.Ax + u[0] * rh, G.yh - 0.05 * H]);
    return out;
  }
  function poolSize(y) {
    var s = clamp((y - G.yh) / (H - G.yh), -0.2, 1);
    var rx = (0.11 + 0.30 * Math.max(0, s)) * H;
    return [rx, rx * (s < 0 ? 0.7 : (0.20 + 0.34 * s))];
  }
  function poolBlit(c, p, a) {
    c.globalAlpha = a;
    c.drawImage(poolSp, (p.x - p.rx) / MS, (p.y - L.top - p.ry) / MS, p.rx * 2 / MS, p.ry * 2 / MS);
  }
  function paintPools(b, dt) {
    var pl = poolList(b);
    if (!b.pl) b.pl = [];
    for (var i = 0; i < pl.length; i++) {
      var cur = b.pl[i], x = pl[i][0], y = pl[i][1];
      if (!cur || Math.abs(cur.x - x) > cur.rx * 0.4 || Math.abs(cur.y - y) > cur.ry * 0.5) {
        var sz = poolSize(y);
        cur = { x: x, y: y, rx: sz[0] * 1.25, ry: sz[1] * 1.25, e: 0 };
        pools.push(cur); b.pl[i] = cur;
      }
      cur.e = Math.min(1, cur.e + dt * 1.7 * b.env);
    }
    if (pools.length > 80) {          // 古いものは下絵に焼きこむ
      for (var k = 0; k < 40; k++) poolBlit(bakeX, pools[k], pools[k].e);
      bakeX.globalAlpha = 1;
      pools.splice(0, 40);
    }
    landDirty = true;
  }
  function redrawLandMask() {
    lmX.clearRect(0, 0, lmC.width, lmC.height);
    lmX.globalAlpha = 1; lmX.drawImage(bakeC, 0, 0);
    for (var i = 0; i < pools.length; i++) poolBlit(lmX, pools[i], pools[i].e);
    lmX.globalAlpha = 1;
  }
  function repaintLandMask() {
    bakeX.clearRect(0, 0, bakeC.width, bakeC.height);
    pools.length = 0;
    for (var i = 0; i < NB; i += 3) {
      if (Lb[i] < 0.3) continue;
      var fake = { th: binAngle(i), onLand: false, ph: i, env: 1 };
      var pl = poolList(fake);
      for (var k = 0; k < pl.length; k++) {
        var sz = poolSize(pl[k][1]);
        poolBlit(bakeX, { x: pl[k][0], y: pl[k][1], rx: sz[0] * 1.25, ry: sz[1] * 1.25 }, Lb[i]);
      }
    }
    bakeX.globalAlpha = 1; landDirty = true;
  }

  /* ---------------- 進行 ---------------- */
  function enter(name) {
    st.name = name; st.t = 0;
    if (name === 'finale') { NJ.audio.flourish(); }
    if (name === 'reveal') { st.gainT = time; st.gainP = st.p; NJ.audio.plink(0.3, 0.4); }
    if (name === 'garden') { st.puffs = 0; st.linger = 38; st.found = false; st.water = 0; GD.kind = st.site; }
    if (name === 'after') {
      // 新しい回: 雨がやむところから
      st.game = 0; st.cycle++; st.rain0 = st.rain; st.site = siteFor(st.cycle); GD.kind = st.site;
      st.water = 0; st.gbow = 0; st.tilt = 0; st.wet = 1;
      for (var i = 0; i < NB; i++) Lb[i] = 0;
      bakeX.clearRect(0, 0, bakeC.width, bakeC.height); pools.length = 0;
      beams.length = 0; birds.length = 0; maskDirty = true; landDirty = true;
    }
  }
  function ease(cur, target, dt, tau) { return cur + (target - cur) * (1 - Math.exp(-dt / tau)); }

  function update(dt) {
    time += dt; st.t += dt; st.game += dt;
    st.fade = Math.min(1, st.fade + dt / 1.2);
    var i, sum = 0;
    for (i = 0; i < NB; i++) sum += Lb[i];
    st.p = sum / NB;
    var qT = 0, sunT = 0, mistT = 0, fogT = 0.7, glT = 0, tauSun = 0.9;
    switch (st.name) {
      case 'after': {
        // 雨上がり: 最後の小雨がやみ、雲の切れ間から光がさしこむ
        var dec = 2.2 + 3.4 * st.rain0;
        st.rain = st.rain0 * (1 - smooth(0, dec, st.t));
        qT = 0.18; mistT = 1; fogT = 1; st.wet = 1;
        if (st.t > Math.max(2.4, dec * 0.72)) { enter('reveal'); if (!beams.length) autoBeam(true); }
        break;
      }
      case 'reveal':
        st.rain = 0; qT = 0.18 + 0.5 * st.p; sunT = 1; mistT = 1; fogT = 1 - 0.45 * st.p;
        glT = smooth(0.5, 1, st.p) * 0.5;
        if (st.p > st.gainP + 0.012) { st.gainP = st.p; st.gainT = time; }
        // 雲のすきまは少しずつ広がる（同じ所ばかりさわっていても、やがて全部に日がさす）。
        // 時間とともに早まり、さわらなくても約60秒で空いっぱいになる
        var grow = 0.006 + 0.026 * smooth(32, 58, st.game);
        for (i = 0; i < NB; i++) if (Lb[i] < 1) { Lb[i] = Math.min(1, Lb[i] + dt * grow); maskDirty = true; }
        if ((st.p >= 0.9 && st.game >= 56) || st.game >= 64) enter('finale');
        else if (time - st.lastAuto > 4.0 && ((time - st.lastTouch > 4.5 && !beams.length) || time - st.gainT > 7)) { autoBeam(false); st.gainT = time; }
        break;
      case 'finale':
        st.rain = 0; sunT = 1; mistT = 0.45; glT = 1;
        st.fin = Math.min(1, st.fin + dt / 5);
        qT = 0.65 + 0.35 * st.fin; fogT = 0.5 - 0.22 * st.fin;
        for (i = 0; i < NB; i++) if (Lb[i] < 1) { Lb[i] = Math.min(1, Lb[i] + dt * 0.5); maskDirty = true; }
        if (st.t > 22) enter('fade');
        break;
      case 'fade':
        // 空気中の雨粒が落ちてへっていく → 日は照ったままでも、空の虹はうすれていく
        st.rain = 0; sunT = 1; glT = 1; st.fin = 1;
        st.wet = 1 - smooth(0, 11, st.t);
        mistT = 0.45 * st.wet; qT = 1; fogT = 0.12 + 0.16 * st.wet;
        if (st.t > 9.0) enter('garden');
        break;
      case 'garden':
        // 視線が足もとの庭へ。しばらくすると水が出て、しぶきの中に小さな虹
        st.rain = 0; sunT = 1; glT = 1; qT = 1; mistT = 0; fogT = 0.12;
        st.wet = Math.max(0, st.wet - dt / 2.5);
        st.tilt = smooth(0.3, 5.2, st.t);
        if (st.puffs === 0 && st.t > 5.0) { GD.puff(26); NJ.audio.puff(0.6); st.puffs = 1; }
        if (st.puffs === 1 && st.t > 5.8) { GD.puff(40); NJ.audio.puff(0.85); st.puffs = 2; }
        if (st.t > 6.5) st.water = Math.min(1, st.water + dt / 1.4);
        st.gbow = ease(st.gbow, st.water > 0.15 ? 1 : 0, dt, 0.7);
        if (!st.found && st.t > 7.5 && GD.onRing() > 5) { st.found = true; NJ.audio.found(); }
        if (st.t > st.linger) enter('return');
        break;
      case 'return':
        // 水が止まり、視線が空へもどる。雲がもどって日がかくれ、また雨
        st.water = Math.max(0, st.water - dt / 1.2);
        st.gbow = ease(st.gbow, 0, dt, 0.6);
        st.tilt = 1 - smooth(1.4, 5.8, st.t);
        if (st.t < 6) { sunT = 1; glT = 1; qT = 1; }
        else {
          sunT = 0; tauSun = 3.0; glT = 0;
          qT = 1 - smooth(6, 12, st.t);
          st.fin = Math.max(0, st.fin - dt / 4);
          for (i = 0; i < NB; i++) if (Lb[i] > 0) { Lb[i] = Math.max(0, Lb[i] - dt / 6); maskDirty = true; }
        }
        mistT = 0; fogT = 0.12 + 0.58 * smooth(6, 12, st.t);
        st.rain = smooth(10, 14, st.t);
        st.wet = smooth(9, 14, st.t);
        if (st.t >= 17.5) enter('after');
        break;
    }
    st.q = ease(st.q, qT, dt, 1.5);
    st.sun = ease(st.sun, sunT, dt, tauSun);
    st.mist = ease(st.mist, mistT, dt, 1.2);
    st.fog = ease(st.fog, fogT, dt, 2.0);
    st.gland = ease(st.gland, glT, dt, st.name === 'return' ? 3.5 : 2.2);
    // さわっている間は水の勢いが強くなる
    var held = 0;
    for (var pid in pointers) if (pointers[pid].garden) held++;
    st.boost = held ? Math.min(1, st.boost + dt * 4) : Math.max(0, st.boost - dt / 1.6);
    GD.kind = st.site;
    GD.update(dt, time, st.water, st.boost);

    st.offO += dt * 7 * G.U; st.offB += dt * 1.6 * G.U; st.offN += dt * 4.2 * G.U; st.offF += dt * 5 * G.U;

    updateBeams(dt);
    F.rainUpdate(dt, st.rain, WIND);
    F.bigUpdate(dt, WIND, function () { NJ.audio.plink(0.2 + Math.random() * 0.6, 0.35); });
    F.dropsUpdate(dt, time);
    var sway = swayAngle();
    F.heroUpdate(dt, st.rain > 0.02 ? 0.6 + 2.6 * st.rain : (st.name === 'after' ? 1.3 : 0.75), sway,
      function () { NJ.audio.plink(0.15 + Math.random() * 0.5, 0.42); });

    // 小鳥のむれ
    if ((st.name === 'finale' || st.name === 'fade') && st.fin > 0.8) {
      birdT -= dt;
      if (birdT <= 0 && !birds.length) {
        birdT = 16 + Math.random() * 10;
        var dir = Math.random() < 0.5 ? 1 : -1, by = (0.20 + Math.random() * 0.2) * H, nb = 4 + Math.floor(Math.random() * 4);
        for (var bi = 0; bi < nb; bi++) {
          birds.push({ x: (dir > 0 ? -0.05 : 1.05) * W - dir * (bi * 0.035 + Math.random() * 0.02) * W, y: by + (Math.random() - 0.5) * 0.07 * H + bi * 0.008 * H,
            v: dir * (0.085 + Math.random() * 0.012) * W, s: (5 + Math.random() * 3) * G.U, ph: Math.random() * 6.28, f: 5.5 + Math.random() * 1.5 });
        }
        NJ.audio.bird();
      }
    }
    for (var bj = birds.length - 1; bj >= 0; bj--) {
      var bd = birds[bj];
      bd.x += bd.v * dt; bd.y += Math.sin(time * 0.7 + bd.ph) * 3 * G.U * dt - 2 * G.U * dt;
      if (bd.x < -0.2 * W || bd.x > 1.2 * W) birds.splice(bj, 1);
    }

    // 音
    NJ.audio.setRain(st.rain);
    NJ.audio.setAir(1 - st.rain);
    NJ.audio.setPad(st.sun * (0.45 + 0.55 * st.p) * (1 - 0.35 * st.tilt), st.fin);
    NJ.audio.setSpray(Math.min(1, st.water * (1 + 0.4 * st.boost)), st.site);
    if (st.sun > 0.5 && Math.random() < dt * (0.10 + 0.22 * st.p)) NJ.audio.bird();
  }
  function swayAngle() {
    return 0.010 * Math.sin(time * 0.8) + 0.005 * Math.sin(time * 1.9 + 1) + F.shake * 0.03 * Math.sin(time * 22);
  }

  /* ---------------- 描画の部品 ---------------- */
  function tile(c, tex, off, a) {
    if (a <= 0.003) return;
    c.globalAlpha = a;
    var tw = S.tileW, x = -(((off % tw) + tw) % tw);
    for (; x < W; x += tw) c.drawImage(tex, x, 0, tw + 1, G.skyH);
    c.globalAlpha = 1;
  }
  function drawSky(c) {
    var aO = 1 - smooth(0.0, 0.5, st.q), aH = 1 - smooth(0.5, 1.0, st.q);
    if (aO < 0.997) {
      c.drawImage(S.clear, 0, 0, 4, 256, 0, 0, W, G.skyH);
      tile(c, S.bank, st.offB, 1);
      tile(c, S.near, st.offN, 0.96);
      tile(c, S.overHoles, st.offO, aH);
    }
    tile(c, S.over, st.offO, aO);
  }
  function updateMask() {
    // 画素ごとに方角の明るさを補間して書く（つなぎ目のないなめらかなマスク）
    var d = maskIm.data, n = maskBin.length, p = 3;
    for (var i = 0; i < n; i++, p += 4) {
      var f = maskBin[i], k = f | 0, a0 = Lb[k];
      d[p] = (a0 + (Lb[k + 1] - a0) * (f - k)) * 255;
    }
    maskX.putImageData(maskIm, 0, 0);
    // 虹 = 「水の粒の輪」×「日が当たっている方角」
    bowX.globalCompositeOperation = 'source-over';
    bowX.clearRect(0, 0, S.bw, S.bh);
    bowX.drawImage(maskC, 0, 0, S.bw, S.bh);
    bowX.globalCompositeOperation = 'source-in';
    bowX.drawImage(S.bow, 0, 0);
    bowX.globalCompositeOperation = 'source-over';
    maskDirty = false;
  }
  function wedge(c, th, hw, sc) {
    var ax = G.Ax * sc, ay = G.Ay * sc, RR = G.R * 2.7 * sc;
    c.beginPath(); c.moveTo(ax, ay);
    c.lineTo(ax + Math.cos(th - hw) * RR, ay - Math.sin(th - hw) * RR);
    c.lineTo(ax + Math.cos(th + hw) * RR, ay - Math.sin(th + hw) * RR);
    c.closePath(); c.fill();
  }
  function updateRays() {
    var sc = S.rw / W;
    rayX.globalCompositeOperation = 'source-over';
    rayX.clearRect(0, 0, S.rw, S.rh);
    rayX.globalCompositeOperation = 'lighter';
    var pa = (0.30 - 0.10 * st.fin) * st.sun * (0.9 + 0.1 * Math.sin(time * 0.6));
    if (pa > 0.004) { rayX.globalAlpha = pa; rayX.drawImage(maskC, 0, 0, S.rw, S.rh); }
    rayX.fillStyle = '#fff';
    for (var k = 0; k < beams.length; k++) {
      var b = beams[k], e = b.env * (b.fx ? 0.6 : 1);
      rayX.globalAlpha = 0.17 * e; wedge(rayX, b.th, 0.16, sc);
      rayX.globalAlpha = 0.30 * e; wedge(rayX, b.th, 0.092, sc);
      rayX.globalAlpha = 0.48 * e; wedge(rayX, b.th, 0.044, sc);
    }
    rayX.globalAlpha = 1;
    rayX.globalCompositeOperation = 'source-in';
    rayX.drawImage(S.rays, 0, 0);
    rayX.globalCompositeOperation = 'source-over';
  }
  function fullBow() { return st.p > 0.999 && (st.name === 'finale' || st.name === 'fade' || st.name === 'garden'); }
  /* gain: 主虹, gain2: 副虹（副虹はもともと暗いので、雨粒がへると先に見えなくなる） */
  function drawBow(c, gain, gain2) {
    var img = fullBow() ? S.bow : bowC;
    if (st.p <= 0.0005) return;
    if (gain > 0.004) {
      c.globalAlpha = 0.46 * gain; c.drawImage(img, 0, 0, W, H);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.62 * gain; c.drawImage(img, 0, 0, W, H);
      c.globalCompositeOperation = 'source-over';
    }
    if (st.fin > 0.01 && gain2 > 0.004) {
      c.globalAlpha = 0.55 * st.fin * gain2; c.drawImage(S.bow2, 0, 0, W, H);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.55 * st.fin * gain2; c.drawImage(S.bow2, 0, 0, W, H);
      c.globalCompositeOperation = 'source-over';
    }
    c.globalAlpha = 1;
  }
  function updateLandComposite() {
    redrawLandMask();
    landX.globalCompositeOperation = 'source-over';
    landX.clearRect(0, 0, W, L.h);
    landX.drawImage(lmC, 0, 0, W, L.h);
    landX.globalCompositeOperation = 'source-in';
    landX.drawImage(L.sun, 0, 0);
    landX.globalCompositeOperation = 'source-over';
    landDirty = false;
  }
  function fogBand(y0, hh, off, a, warm) {
    if (a <= 0.004) return;
    var tw = S.fogTileW, x0 = -(((off % tw) + tw) % tw), x;
    if (warm < 0.995) { ctx.globalAlpha = a * (1 - warm); for (x = x0; x < W; x += tw) ctx.drawImage(S.fogCool, x, y0, tw + 1, hh); }
    if (warm > 0.005) { ctx.globalAlpha = a * warm; for (x = x0; x < W; x += tw) ctx.drawImage(S.fogWarm, x, y0, tw + 1, hh); }
    ctx.globalAlpha = 1;
  }

  /* ---------------- 1コマ描く ---------------- */
  var lastDt = 0.016;
  function draw() {
    // 視線を下げる = 景色ぜんたい（空・虹の輪・地面）が同じだけ上へずれる
    var ty = st.tilt * G.T;
    ctx.setTransform(qs, 0, 0, qs, 0, -ty * qs);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var sunny = st.sun > 0.004, pd = L.puddle, wet = st.wet;
    var bowGain = (0.86 + 0.14 * st.fin) * clamp(st.sun * 1.3, 0, 1);
    var g1 = bowGain * Math.pow(wet, 0.9), g2 = bowGain * wet * wet;
    var skyBow = sunny && st.p > 0.0005 && g1 > 0.004;
    var raysA = 0.6 * (0.15 + 0.85 * wet) * (1 - smooth(0.2 * H, 0.45 * H, ty));

    if (maskDirty) updateMask();
    if (sunny && raysA > 0.01) updateRays();

    // 空
    drawSky(ctx);
    if (skyBow) drawBow(ctx, g1, g2);
    if (sunny && raysA > 0.01 && !dbg.rays) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = raysA;
      ctx.drawImage(rayC, 0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    // 水たまり: 空をさかさまに映す（水平線で折り返す）
    ctx.save();
    ctx.beginPath(); ctx.rect(pd.x0, pd.y0, pd.x1 - pd.x0, pd.y1 - pd.y0); ctx.clip();
    ctx.translate(0, 2 * G.yh); ctx.scale(1, -1);
    drawSky(ctx);
    if (skyBow) drawBow(ctx, g1 * 0.9, g2 * 0.9);
    ctx.restore();
    ctx.fillStyle = 'rgba(26,28,26,' + (0.36 - 0.08 * st.gland).toFixed(3) + ')';
    ctx.fillRect(pd.x0, pd.y0, pd.x1 - pd.x0, pd.y1 - pd.y0);
    F.rippleDraw(ctx, st.gland > 0.5 ? '255,255,248' : '226,232,238');

    // 地面
    if (st.gland < 0.997) {
      ctx.drawImage(L.over, 0, L.top);
      if (sunny) {
        if (landDirty && (frame % 3) === 0) updateLandComposite();
        ctx.globalAlpha = clamp(st.sun * 1.2, 0, 1); ctx.drawImage(landC, 0, L.top); ctx.globalAlpha = 1;
      }
    }
    if (st.gland > 0.003) { ctx.globalAlpha = st.gland; ctx.drawImage(L.sun, 0, L.top); ctx.globalAlpha = 1; }

    // 虹は遠くの山や丘の手前にもうっすら見える（雨つぶは山より手前にもある）
    if (skyBow) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34 * g1;
      ctx.drawImage(fullBow() ? S.bow : bowC, 0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    // 日なたの草原を、ちぎれ雲のかげがゆっくり流れる
    if (st.gland > 0.02) {
      var tws = S.fogTileW * 1.6, xs = -(((st.offN * 1.4 % tws) + tws) % tws);
      ctx.globalAlpha = 0.30 * st.gland;
      for (; xs < W; xs += tws) ctx.drawImage(S.shade, xs, 0.585 * H, tws + 1, 0.47 * H);
      ctx.globalAlpha = 1;
    }

    // 谷の霧
    var warm = clamp(st.sun * 0.45 + st.gland * 0.55, 0, 1);
    fogBand(0.452 * H, 0.185 * H, st.offF, st.fog * 0.92, warm);
    fogBand(0.548 * H, 0.135 * H, -st.offF * 0.6 + 300, st.fog * 0.6, warm);

    // 光が地面にとどいた所
    var k, b;
    if (beams.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (k = 0; k < beams.length; k++) {
        b = beams[k];
        var pl = poolList(b);
        for (var i = 0; i < pl.length; i++) {
          var sz = poolSize(pl[i][1]);
          ctx.globalAlpha = 0.20 * b.env;
          ctx.drawImage(F.warm, pl[i][0] - sz[0], pl[i][1] - sz[1], sz[0] * 2, sz[1] * 2);
        }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    // 自分のかげ（頭のかげ = 太陽と反対の点 = 虹の輪の中心）
    GD.drawShadow(ctx, st.sun * smooth(0.3, 1, st.gland) * (1 - st.rain), lastDt, time);

    // 庭: スプリンクラーと池、しぶきと小さな虹
    if (ty > 0.04 * H || GD.count()) {
      GD.drawDevices(ctx, time, 1);
      GD.drawSpray(ctx, st.sun, st.gbow, time);
    }

    F.glintDraw(ctx, st.gland * st.sun, time);
    if (birds.length) {
      ctx.strokeStyle = 'rgba(40,46,58,0.85)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (k = 0; k < birds.length; k++) {
        var bd = birds[k], fl = Math.sin(time * bd.f + bd.ph), sp = bd.s, wy = -sp * 0.75 * fl;
        ctx.lineWidth = Math.max(1.2, sp * 0.26);
        ctx.beginPath();
        ctx.moveTo(bd.x - sp * 1.5, bd.y + wy); ctx.quadraticCurveTo(bd.x - sp * 0.6, bd.y + wy * 0.2 - sp * 0.25, bd.x, bd.y);
        ctx.quadraticCurveTo(bd.x + sp * 0.6, bd.y + wy * 0.2 - sp * 0.25, bd.x + sp * 1.5, bd.y + wy);
        ctx.stroke();
      }
    }

    // 空気中の水の粒（へっていくと、ひとつずつ落ちて消える）
    F.dropsDraw(ctx, st.mist, lightAt, time, 0.9 - 0.3 * st.fin, wet);

    // 雨
    var veil = Math.max(st.rain * 0.92, 0.2 * st.mist * (1 - st.sun) + 0.06 * (1 - st.gland));
    if (veil > 0.004 && !dbg.veil) { ctx.globalAlpha = veil; ctx.drawImage(S.veil, 0, 0, 8, 128, 0, 0, W, H); ctx.globalAlpha = 1; }
    F.splashDraw(ctx);
    if (st.rain > 0.003) F.rainDraw(ctx, WIND, 0.55 + 0.45 * st.rain);
    F.bigDraw(ctx, st.gland);

    // 手前の枝としずく（視線を下げると画面の上へ出ていく）
    var sway = swayAngle();
    if (ty < 0.56 * H) {
      ctx.save();
      ctx.translate(F.pivot[0], F.pivot[1]); ctx.rotate(sway); ctx.translate(-F.pivot[0], -F.pivot[1]);
      var bl = clamp(st.gland * 0.85 + st.sun * 0.15 * st.p, 0, 1);
      if (bl < 0.997) ctx.drawImage(F.branchO, F.bx0, 0);
      if (bl > 0.003) { ctx.globalAlpha = bl; ctx.drawImage(F.branchS, F.bx0, 0); ctx.globalAlpha = 1; }
      ctx.restore();
    }
    F.heroDraw(ctx, clamp(st.sun * (0.35 + 0.65 * st.p), 0, 1), sway);
    if (ty < 0.56 * H) F.heroGlints(ctx, st.sun * st.p, time);

    // 指のところのあかり
    for (var id in pointers) {
      var pt = pointers[id], gs = (sunny ? 0.26 : 0.14) * H;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = sunny ? 0.42 : 0.2;
      ctx.drawImage(sunny ? F.warm : F.white, pt.x - gs / 2, pt.y - gs / 2, gs, gs);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    // ここから下は画面に固定（視線を下げても動かない）
    ctx.setTransform(qs, 0, 0, qs, 0, 0);
    ctx.globalAlpha = dbg.vig ? 0 : 1 - 0.45 * st.gland;
    ctx.drawImage(S.vignette, 0, 0, W, H);
    ctx.globalAlpha = 1;
    if (st.fade < 1) { ctx.fillStyle = 'rgba(134,140,146,' + (1 - st.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  /* ---------------- タッチ ---------------- */
  function pos(e) {
    // 景色の座標で返す（視線を下げているときは、そのぶん下の景色をさわっている）
    return { x: (e.clientX - view.x) / view.w * W, y: (e.clientY - view.y) / view.h * H + st.tilt * G.T };
  }
  function rainTouch(pt) {
    if (pt.y < G.yh) { F.squeeze(pt.x, pt.y, 9); }
    else { for (var i = 0; i < 3; i++) F.hit(pt.x + (Math.random() - 0.5) * 0.08 * H, pt.y + (Math.random() - 0.5) * 0.03 * H, 1.5); }
    NJ.audio.plink(0.2 + Math.random() * 0.7, 0.5);
    pt.sx = pt.x; pt.sy = pt.y; pt.rain = true;
  }
  function gardenTouch(pt) {
    // 庭ではどこをさわっても水の勢いが強くなり、かげが手をふる
    pt.garden = true;
    if (st.name === 'garden') st.linger = Math.min(80, Math.max(st.linger, st.t + 14));
    GD.wave(pt.x < G.Ax ? 0 : 1);
    NJ.audio.chime(Math.round(clamp(pt.x / W, 0, 1) * 9) + 1, 0.42);
    if (F.inPuddle(pt.x, pt.y)) F.addRipple(pt.x, pt.y, 1.3, 1);
  }
  function touchStart(pt) {
    st.lastTouch = time;
    var n = st.name;
    // 枝をさわると、しずくが落ちる
    if (st.tilt < 0.3 && pt.x > F.bx0 + F.bw * 0.1 && pt.y < F.bh * (0.35 + 0.6 * (pt.x - F.bx0) / F.bw)) F.shake = 1;
    if (n === 'garden' || (n === 'return' && st.t < 3)) {
      gardenTouch(pt);
    } else if ((n === 'return' && st.rain > 0.05) || (n === 'after' && st.rain > 0.22)) {
      rainTouch(pt);
    } else if (n === 'after' || n === 'reveal') {
      if (n === 'after') enter('reveal');
      pt.beam = addBeam(pt.x, pt.y, { pt: pt });
      beamNote(pt.beam, 0.55);
      if (F.inPuddle(pt.x, pt.y)) F.addRipple(pt.x, pt.y, 1.3, 1);
    } else if (n === 'finale' || n === 'fade') {
      pt.beam = addBeam(pt.x, pt.y, { pt: pt, fx: true });
      beamNote(pt.beam, 0.5);
      GD.wave(pt.x < G.Ax ? 0 : 1);
      if (F.inPuddle(pt.x, pt.y)) { F.addRipple(pt.x, pt.y, 1.3, 1); NJ.audio.plink(0.5, 0.4); }
    }
  }
  function touchMove(pt) {
    st.lastTouch = time;
    var n = st.name;
    if (pt.rain && pt.sx !== undefined && st.rain > 0.05) {
      var dx = pt.x - pt.sx, dy = pt.y - pt.sy;
      if (dx * dx + dy * dy > 0.07 * H * 0.07 * H) {
        pt.sx = pt.x; pt.sy = pt.y;
        if (pt.y < G.yh) F.squeeze(pt.x, pt.y, 4); else F.hit(pt.x, pt.y, 1.4);
        if (Math.random() < 0.5) NJ.audio.plink(0.2 + Math.random() * 0.7, 0.35);
      }
    } else if ((n === 'reveal' || n === 'finale' || n === 'fade') && !pt.beam && !pt.garden) {
      pt.beam = addBeam(pt.x, pt.y, { pt: pt, fx: n !== 'reveal' });
    }
    if (F.inPuddle(pt.x, pt.y) && Math.random() < 0.25) F.addRipple(pt.x, pt.y, 1.0, 0.8);
  }
  function down(e) {
    e.preventDefault();
    NJ.audio.unlock();
    if (!ready) return;
    var p = pos(e), pt = { x: p.x, y: p.y, beam: null };
    pointers[e.pointerId] = pt;
    touchStart(pt);
  }
  function move(e) {
    e.preventDefault();
    var pt = pointers[e.pointerId];
    if (!pt || !ready) return;
    var p = pos(e); pt.x = p.x; pt.y = p.y;
    touchMove(pt);
  }
  function up(e) {
    var pt = pointers[e.pointerId];
    if (pt) { if (pt.beam) { pt.beam.held = false; pt.beam.pt = null; pt.beam.born = Math.max(pt.beam.born, time - pt.beam.life + 0.9); } delete pointers[e.pointerId]; }
  }
  canvas.addEventListener('pointerdown', down, { passive: false });
  canvas.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  // iOS では指をはなした時にしか音を出す許可がおりないことがある
  ['pointerup', 'touchend', 'mousedown', 'keydown'].forEach(function (n) {
    window.addEventListener(n, function () { NJ.audio.unlock(); }, { passive: true });
  });
  ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });

  /* ---------------- ループ ---------------- */
  var last = 0, slow = 0, hold = 0, paused = false;
  var avg = 0.0167, qBase = 0, qLock = false;
  function loop(now) {
    requestAnimationFrame(loop);
    if (paused) { last = now; return; }
    var raw = (now - last) / 1000; last = now;
    if (!ready) return;
    if (raw > 0.25) raw = 0.016;
    var dt = Math.min(raw, 0.05);
    lastDt = dt;
    update(dt);
    draw();
    frame++;
    // 重い端末では内部解像度を一段ずつ下げる
    hold -= raw;
    avg += (raw - avg) * 0.05;
    if (hold <= 0 && !qLock) {
      if (raw > 0.024) slow++; else slow = Math.max(0, slow - 1);
      if (slow > 50) {
        if (qs > 0.6) {
          if (qs >= 1) qBase = avg;
          qs = Math.max(0.6, qs - 0.15); applyCanvasSize(); slow = 0; hold = 2.5;
        } else {
          // 一番下まで下げても速くならないなら（省電力で30コマに抑えられている等）、元の細かさにもどして固定
          if (avg > qBase * 0.88) { qs = 1; applyCanvasSize(); }
          qLock = true;
        }
      }
    }
  }
  document.addEventListener('visibilitychange', function () {
    paused = document.hidden;
    if (paused) NJ.audio.suspend(); else NJ.audio.resume();
  });
  var rz = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () {
      var wh = layout();
      if (Math.abs(wh[0] - W) > 2 || Math.abs(wh[1] - H) > 2) build();
    }, 350);
  });

  NJ.debug = {
    st: st, Lb: Lb, beams: beams, dbg: dbg,
    jump: function (name) { enter(name); },
    skip: function (sec) { var n = Math.round(sec * 30); for (var i = 0; i < n; i++) update(1 / 30); },
    until: function (name, max) { var n = Math.round((max || 300) * 30); for (var i = 0; i < n && st.name !== name; i++) update(1 / 30); return st.game; },
    setP: function (v) { for (var i = 0; i < NB; i++) Lb[i] = v; maskDirty = true; repaintLandMask(); },
    qs: function () { return qs; }
  };

  build().then(function () { requestAnimationFrame(function (t) { last = t; loop(t); }); });
})();
