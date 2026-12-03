'use strict';
/* 巨大シャボン玉 — 進行・入力・描画ループ
   ながれ（シャルダン『シャボン玉』の「見る人と作る人」「視点の逆転」を借りた構成）:
   ① 小さな輪 → 小さなシャボン玉。女の子が顔を近づけて見つめる
   ② 少し大きな輪 → できた玉が風にのって飛ぶ。女の子が目で追い、ついていく
   ③ 足もとに置かれた巨大な輪の中に入る
   ④ 上へなぞると巨大な膜が女の子をつつむ → 視点が膜の内側へ（虹色の膜ごしに外の景色）
   ⑤ 膜が割れる → 女の子もまわりの人も笑顔。視点は外へもどる
   ⑥ くりかえし: 2回目は外から眺める / 3回目は内側からじっくり観察（自分で割るか、しぜんに割れるのを待つか） */
(function (BB) {
  var TAU = BB.TAU;
  var Scene = BB.Scene, FX = BB.FX, Au = BB.Audio, Crowd = BB.Crowd, Inside = BB.Inside;
  var canvas, ctx;
  var cssW = 0, cssH = 0, dpr = 1, S = 1, viewW = 1334, viewH = 1000;
  var worldL = -1500, worldR = 700;
  var dprScale = 1;
  var CAM_SMALL = [-930, 600, 1.45], CAM_LOOK = [-952, 646, 1.85], CAM_MED = [-770, 560, 1.22], CAM_GIANT = [0, 500, 1];
  var cam = { x: CAM_SMALL[0], y: CAM_SMALL[1], z: CAM_SMALL[2] }, camV = { x: 0, y: 0, z: 0 };
  var camT = { x: cam.x, y: cam.y, z: cam.z }, camW = 2.2;
  var small, medium, giant, girl, rigs, floater;
  var satFilm, SAT_R = 33, glintSprite;
  var girlCv = null, girlCtx = null, girlK = 0;
  var phase = 'small', phaseT = 0, T = 0, lastNow = 0, frame = 0;
  var pointers = {}, nPointers = 0, idleT = 0, touchedInside = false;
  var autoFrac = { small: 0, medium: 0, giant: 0 };
  var moodT = 0, crowdT = 0;
  var fade = 1;
  var emaDt = 16, slowT = 0, quality = 0, jsMs = 0, jsPeak = 0;
  var giantMade = 0, firstGiantAt = -1, cycle = 0, dived = false;
  var view = 'outside', viewT = 0, veil = 0;      // outside | dive | inside | out
  var floatGone = false, floatLast = [0, 0], enterStep = 0, stepT = 0, hopFrom = null, lastStepPh = 0;
  var timeline = {};                               // 自動テスト用: できごとの時刻

  function mark(k) { if (timeline[k] == null) timeline[k] = Math.round(T * 100) / 100; }

  // ---------------------------------------------------------------
  function setup() {
    canvas = document.getElementById('c');
    ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    var B = Scene.BOWL, TR = Scene.TRAY, TU = Scene.TUB;
    small = new BB.Rig({
      name: 'small', big: false, x: B.x, liquidY: B.y, ringR: 30, pinR: 42, domeH: 62, closeH: 150, parkH: 174,
      U: 1.25, ringT: 3.2, ropeW: 1.0, knotH: 58, hangY: Scene.STAND.armY + 12, rimW: 0.9,
      ks: 140, kd: 20, closeT: 0.22, wobF: 6.5, wobZ: 0.15, wobKick: 0.1,
      pokeSway: 30, tubeSway: 2.5, domeSway: 1.2, breezeWob: 0.3,
      life: 46, popSpeed: 3000, popSamples: 70, dropSize: 0.85, landR: 40,
      gain: 1.0, flow: 1.3, spin: 0.25
    });
    medium = new BB.Rig({
      name: 'medium', big: false, float: true, x: TU.x, liquidY: TU.y, ringR: 56, pinR: 70, domeH: 120, floatR: 80,
      closeH: 230, parkH: 252, U: 1.8, ringT: 4.6, ropeW: 1.3, knotH: 92, hangY: Scene.TSTAND.armY + 12, rimW: 1.1,
      ks: 110, kd: 18, closeT: 1.15, wobF: 2.6, wobZ: 0.1, wobKick: 0.1,
      pokeSway: 50, tubeSway: 5, domeSway: 3, breezeWob: 0.5,
      life: 30, popSpeed: 3000, popSamples: 120, dropSize: 0.95, landR: 60,
      gain: 1.0, flow: 1.2, spin: 0.2
    });
    giant = new BB.Rig({
      name: 'giant', big: true, x: TR.x, liquidY: TR.y, ringR: 255, pinR: 278, domeH: 520, closeH: 640, parkH: 690,
      U: 4, ringT: 9, ropeW: 2.4, knotH: 600, hangY: -80, rimW: 1.7,
      ks: 55, kd: 13, closeT: 0.6, wobF: 1.05, wobZ: 0.085, wobKick: 0.075,
      pokeSway: 150, tubeSway: 14, domeSway: 10, breezeWob: 1,
      life: 26, popSpeed: 3000, popSamples: 620, dropSize: 1.15, landR: 250,
      gain: 0.9, flow: 1.0, spin: 0.12
    });
    rigs = [small, medium, giant];
    small.aging = false;                      // 最初の小さな玉は、思い出として台の上に残しておく
    girl = new BB.Girl(-868, Scene.GROUND_Y);
    floater = new BB.Floater();
    floater.on = floaterEvent;
    Crowd.init();
    glintSprite = BB.makeGlint();

    satFilm = new BB.RevFilm(72, 72);
    satFilm.setThickness(170, 720, 1.2);
    for (var j = 0; j < 72; j++) {
      var dy = j + 0.5 - 36;
      if (Math.abs(dy) < SAT_R) {
        var r = Math.sqrt(SAT_R * SAT_R - dy * dy);
        satFilm.rowR[j] = r; satFilm.rowRw[j] = r; satFilm.rowCx[j] = 36;
        satFilm.rowNy[j] = -dy / SAT_R; satFilm.rowCh[j] = r / SAT_R;
        satFilm.rowDepth[j] = (dy + SAT_R) / (2 * SAT_R); satFilm.rowZc[j] = dy / SAT_R;
      }
    }
    satFilm.render({ time: 0, turb: 0.2, rot: 0, gain: 1.1 });

    small.on = rigEvent; medium.on = rigEvent; giant.on = rigEvent;
    FX.onSatPop = function () { Au.pop(0); };

    resize();
    snapCam(CAM_SMALL[0], CAM_SMALL[1], CAM_SMALL[2]);
    // 画面の大きさが変わったら、落ち着いてから一度だけ作り直す（背景の描き直しは重いので）
    var rsTimer = 0;
    function onResize() {
      canvas.style.width = window.innerWidth + 'px'; canvas.style.height = window.innerHeight + 'px';
      clearTimeout(rsTimer);
      rsTimer = setTimeout(function () {
        if (Math.abs(window.innerWidth - cssW) > 1 || Math.abs(window.innerHeight - cssH) > 1) resize();
      }, 160);
    }
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onUp);
    ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dblclick'].forEach(function (n) {
      document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
    });
    // iOS は指を離した瞬間にしか音を許可しないことがある
    ['touchend', 'pointerup', 'mouseup', 'keydown'].forEach(function (n) {
      document.addEventListener(n, function () { Au.unlock(); }, { passive: true });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) Au.suspend(); else { Au.resume(); lastNow = 0; }
    });
    requestAnimationFrame(loop);
  }

  function resize() {
    cssW = Math.max(200, window.innerWidth); cssH = Math.max(200, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    // 画素数を抑える（iPad Pro 12.9 の全画素を毎フレーム塗らない）
    dpr = Math.min(dpr, Math.sqrt(4.3e6 / (cssW * cssH))) * dprScale;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    S = Math.min(cssH / 1000, cssW / 1250);
    viewW = cssW / S; viewH = cssH / S;
    // 世界: 右はしは巨大な輪が画面のまんなかに来る幅、左へ小さな輪・中くらいの輪がならぶ
    var half = Math.max(viewW / 2, 640) + 2;
    worldR = half; worldL = -half - 860;
    Scene.build(worldL, worldR, Math.min(2.2, S * dpr));
    Inside.resize(1000 * cssW / cssH);
    clampCam(cam); clampCam(camT);
  }

  // ---------------------------------------------------------------
  // カメラ（目標へ ばねで なめらかに寄っていく）
  // ---------------------------------------------------------------
  function clampCam(c) {
    var vw = viewW / c.z, vh = Math.min(viewH, 1000) / c.z;
    var lo = worldL + vw / 2, hi = worldR - vw / 2;
    c.x = lo > hi ? (worldL + worldR) / 2 : BB.clamp(c.x, lo, hi);
    c.y = BB.clamp(c.y, vh / 2, 1000 - vh / 2);
  }
  function setCam(x, y, z, w) {
    camT.x = x; camT.y = y; camT.z = z; clampCam(camT);
    camW = w || 2.2;
  }
  function setCamA(a, w) { setCam(a[0], a[1], a[2], w); }
  function snapCam(x, y, z) {
    cam.x = x; cam.y = y; cam.z = z; clampCam(cam);
    camV.x = camV.y = camV.z = 0;
    camT.x = cam.x; camT.y = cam.y; camT.z = cam.z;
  }
  function updateCam(dt) {
    var w = camW, w2 = w * w, k = 2 * w;
    var lz = Math.log(cam.z), tz = Math.log(camT.z);
    camV.x += (w2 * (camT.x - cam.x) - k * camV.x) * dt;
    camV.y += (w2 * (camT.y - cam.y) - k * camV.y) * dt;
    camV.z += (w2 * (tz - lz) - k * camV.z) * dt;
    cam.x += camV.x * dt; cam.y += camV.y * dt; cam.z = Math.exp(lz + camV.z * dt);
    clampCam(cam);
  }
  function toWorld(px, py) {
    var k = cam.z * S;
    return [(px - cssW / 2) / k + cam.x, (py - cssH / 2) / k + cam.y];
  }

  // ---------------------------------------------------------------
  // 入力（どこをさわっても、いま動かせる輪っかが上がる）
  // ---------------------------------------------------------------
  function activeRig() {
    if (phase === 'small' || phase === 'look') return small;
    if (phase === 'medium') return medium;
    if (phase === 'giant' || phase === 'free' || phase === 'gaze') return giant;
    return null;
  }
  var wake = null;
  function keepAwake() {
    // 見ているだけの時間に画面が消えないように（対応している端末だけ）
    if (wake || !navigator.wakeLock) return;
    try {
      wake = navigator.wakeLock.request('screen');
      wake.then(function (w) { w.addEventListener('release', function () { wake = null; }); }, function () { wake = null; });
    } catch (err) { wake = null; }
  }
  function onDown(e) {
    e.preventDefault();
    Au.unlock();
    keepAwake();
    idleT = 0;
    if (view === 'inside') {
      // 膜の内側: なぞると模様をかきまぜる、とんとたたくと（3回目から）割れる
      touchedInside = true;
      var v = Inside.toV(e.clientX, e.clientY, cssW, cssH);
      if (!pointers[e.pointerId]) nPointers++;
      pointers[e.pointerId] = { inside: true, vx: v[0], vy: v[1], t0: T, moved: 0, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (view !== 'outside') return;
    var w = toWorld(e.clientX, e.clientY);
    if (floater.hit(w[0], w[1], 26 / cam.z + 10)) { floater.pop(w[0], w[1]); return; }
    if (FX.hitSat(w[0], w[1], 22 / cam.z + 8)) return;
    var rig = activeRig();
    if (!rig) return;
    if (rig.hasBubble()) {
      // できた直後は割れない（つづけてトントンしても、まず見られるように）
      var canPop = rig === giant && (phase === 'gaze' || phase === 'free') && rig.age > 0.9;
      if (canPop && rig.hitBubble(w[0], w[1], 40)) rig.pop(w[0], w[1]);
      else rig.poke(w[0] < rig.x ? 1 : -1, 1);
      return;
    }
    if (!rig.canPull()) return;
    var base = Math.max(rig.frac(), rig.target / rig.c.closeH) + 0.13;
    if (!pointers[e.pointerId]) nPointers++;
    pointers[e.pointerId] = { rig: rig, base: base, y0: e.clientY, x: e.clientX, y: e.clientY, path: 0, hold: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMove(e) {
    var p = pointers[e.pointerId];
    if (!p) return;
    e.preventDefault();
    idleT = 0;
    if (p.inside) {
      if (view !== 'inside') return;
      var v = Inside.toV(e.clientX, e.clientY, cssW, cssH);
      var m = Inside.stir(v[0], v[1], v[0] - p.vx, v[1] - p.vy);
      if (m > 0) Au.stir(m);
      p.moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
      p.vx = v[0]; p.vy = v[1]; p.x = e.clientX; p.y = e.clientY;
      return;
    }
    p.path += Math.abs(e.clientX - p.x) / cssH;
    p.x = e.clientX; p.y = e.clientY;
  }
  function onUp(e) {
    var p = pointers[e.pointerId];
    if (!p) return;
    delete pointers[e.pointerId]; nPointers--;
    // 内側で「とん」とたたいた（すばやく・あまり動かさず）→ 3回目からは そこから割れる
    // 入ってすぐ（2秒）は割れない。トントンを続けていても まず内側を見られるように
    if (p.inside && view === 'inside' && Inside.mode === 'observe' && Inside.t > 2 && T - p.t0 < 0.45 && p.moved < cssH * 0.06) {
      popInside(p.vx, p.vy);
    }
  }
  function applyPointers(dt) {
    var best = { small: -1, medium: -1, giant: -1 }, id, p;
    for (id in pointers) {
      p = pointers[id];
      if (p.inside) { if (view !== 'inside') { delete pointers[id]; nPointers--; } continue; }
      if (!p.rig.canPull() || activeRig() !== p.rig) { delete pointers[id]; nPointers--; continue; }
      p.hold += dt * 0.11;
      var f = p.base + (p.y0 - p.y) / cssH / 0.45 + p.path * 0.25 + p.hold;
      if (f > best[p.rig.c.name]) best[p.rig.c.name] = f;
    }
    if (best.small >= 0) small.setPull(best.small);
    if (best.medium >= 0) medium.setPull(best.medium);
    if (best.giant >= 0) giant.setPull(best.giant);
  }
  function autoPull(rig, dur, dt) {
    var n = rig.c.name;
    autoFrac[n] = Math.max(autoFrac[n], rig.frac()) + dt / dur;
    rig.pullTo(autoFrac[n]);
  }

  // ---------------------------------------------------------------
  // できごと
  // ---------------------------------------------------------------
  function setPhase(p) { phase = p; phaseT = 0; mark('phase:' + p); }

  function rigEvent(ev, rig) {
    var big = rig.c.big, name = rig.c.name;
    if (ev === 'lift') Au.lift(big);
    else if (ev === 'dip') { if (rig.visible) Au.dip(big); }
    else if (ev === 'close' && !rig.c.float) {
      // くびれて切れるとき、小さな泡がいくつか生まれて風にのる
      var n = big ? 5 : 2, y = rig.ly - rig.c.closeH;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        FX.satellite(rig.x + Math.cos(a) * rig.R * 0.5, y + Math.sin(a) * 6,
          Math.cos(a) * (big ? 120 : 40), -(big ? 60 : 30) - Math.random() * 40,
          big ? 9 + Math.random() * 13 : 2.6 + Math.random() * 2.2, 5 + Math.random() * 6);
      }
    } else if (ev === 'detach') {
      // 水面から はなれるとき（中くらいの輪）
      Au.dip(false);
      for (var k = 0; k < 2; k++) FX.satellite(rig.x + (k ? 1 : -1) * rig.R * 0.25, rig.ly - 12, (k ? 1 : -1) * 30, -50, 3 + Math.random() * 2.5, 4 + Math.random() * 3);
    } else if (ev === 'release') {
      var r = rig.release;
      floater.launch(r.x, r.y, r.r, r.vx, r.vy, floatPath(r.x, r.y));
      Au.release();
      girl.setMood('wow'); moodT = 1.3;
      floatGone = false; floatLast = [r.x, r.y];
      mark('release');
      if (phase === 'medium') { setPhase('float'); floatWalk = 0; }
    } else if (ev === 'bubble') {
      Au.bubble(big);
      if (big) {
        girl.setMood('joy'); moodT = 2.4; Au.joy();
        giantMade++; cycle++; dived = false;
        if (firstGiantAt < 0) firstGiantAt = T;
        mark('giant' + cycle);
        Crowd.setMood('wow', 0.5); crowdT = 0;
        if (cycle === 1) setPhase('climax');
        else if (cycle % 2 === 0) setPhase('gaze');
        else setPhase('observe');
      } else if (name === 'small') {
        girl.setMood('clap'); moodT = 1.2;
        mark('small');
        if (phase === 'small') setPhase('look');
      }
    } else if (ev === 'pop') {
      if (big && view === 'outside') {
        Au.pop(1); Au.applause(1);
        girl.setMood('wow'); moodT = 0.5;
        Crowd.setMood('laugh', 0.35); crowdT = 0;
      } else if (!big) Au.pop(0.4);
    } else if (ev === 'gone') {
      if (big) {
        if (view === 'outside') { girl.setMood('joy'); moodT = 2.2; }
        if (phase === 'gaze' || phase === 'free' || phase === 'giant') setPhase('after');
      }
    }
  }
  function floaterEvent(ev) {
    if (ev === 'pop') { Au.pop(0.45); girl.setMood('wow'); moodT = 0.9; mark('floatPop'); }
    else if (ev === 'gone') floatGone = true;
  }
  // 風が運ぶ道すじ: たらいから舞い上がり、右へ流れて、巨大な輪の上でしぜんに割れる
  function floatPath(x0, y0) {
    return [[0, x0, y0], [1.0, x0 + 95, y0 + 10], [2.3, x0 + 225, y0 - 70], [3.7, x0 + 370, y0 - 205],
      [5.0, -180, 340], [6.2, -90, 405], [7.1, -32, 472]];
  }

  // ---------------------------------------------------------------
  // 女の子を歩かせる・跳ばせる
  // ---------------------------------------------------------------
  function walkTo(tx, ty, sp, dt, wet) {
    var dx = tx - girl.x, dy = ty - girl.footY, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) { girl.x = tx; girl.footY = ty; girl.setWalk(0); return true; }
    var st = Math.min(d, sp * dt);
    girl.x += dx / d * st; girl.footY += dy / d * st;
    girl.setWalk(dx >= 0 ? sp : -sp);
    var ph = Math.floor(girl.walkPh / Math.PI);
    if (ph !== lastStepPh) {
      lastStepPh = ph;
      Au.step(wet);
      if (wet) Scene.ripple(girl.x + (ph & 1 ? 19 : -19), girl.footY + 2, 3, 34, 0.9, 0.8);
    }
    return false;
  }
  var FLOAT_WALK = [[-735, 926], [-500, 926], [-335, 880]], floatWalk = 0;
  var ENTER = [
    { x: -335, y: 880 },                    // トレーのふちまで
    { pause: 1.1 },                         // 足もとに 巨大な輪があるのに気づく
    { x: -236, y: 858, hop: 0.5 },          // ふちをまたいで 輪の中へ
    { x: -92, y: 851, wet: true },          // 石けん水の中を ちゃぷちゃぷ
    { x: 0, y: Scene.FEET_Y, hop: 0.55 }    // 踏み台に のぼる
  ];
  function updateEnter(dt) {
    var s = ENTER[enterStep];
    if (!s) return true;
    stepT += dt;
    if (s.pause) {
      girl.setWalk(0);
      girl.lookAt(girl.x + 110, girl.footY + 20);
      girl.pointAt(stepT > 0.3, girl.x + 150, girl.footY + 10);
      if (moodT <= 0) girl.setMood('wow');
      if (stepT >= s.pause) { enterStep++; stepT = 0; girl.pointAt(false); }
    } else if (s.hop) {
      if (!hopFrom) { hopFrom = [girl.x, girl.footY]; Au.hop(); }
      var u = Math.min(1, stepT / s.hop);
      girl.setWalk(0);
      girl.x = BB.lerp(hopFrom[0], s.x, BB.ease(u));
      girl.footY = BB.lerp(hopFrom[1], s.y, u) - Math.sin(Math.PI * u) * 34;
      girl.lookAt(s.x + 40, s.y - 120);
      if (u >= 1) {
        girl.footY = s.y;
        Au.step(true);
        if (Math.abs(girl.x) < 250) {
          Scene.ripple(girl.x, s.y < 845 ? Scene.TRAY.y + 3 : s.y + 2, s.y < 845 ? 72 : 4, s.y < 845 ? 130 : 46, 1.1, 0.9);
        }
        hopFrom = null; enterStep++; stepT = 0;
      }
    } else {
      girl.lookAt(girl.x + 160, girl.footY - 200);
      if (walkTo(s.x, s.y, 210, dt, s.wet)) { enterStep++; stepT = 0; }
    }
    return enterStep >= ENTER.length;
  }

  // ---------------------------------------------------------------
  // 膜の内側へ / 外へ
  // ---------------------------------------------------------------
  function startDive(mode) {
    view = 'dive'; viewT = 0; dived = true;
    Inside.enter(mode);
    giant.aging = false;                      // 内側にいるあいだは 外の玉は勝手に割れない
    var hp = girl.headPos();
    setCam(hp[0], hp[1] + 10, 2.8, 3.4);
    mark('dive' + cycle);
  }
  function popInside(vx, vy) {
    if (!Inside.pop(vx, vy)) return;
    Au.pop(1); Au.inside(false);
    giant.pop();                              // 外から見た玉も同時に割れる
    mark('insidePop' + cycle);
  }
  function updateView(dt) {
    viewT += dt;
    if (view === 'dive') {
      veil = BB.smooth(0.25, 1.0, viewT / 1.05);
      if (viewT >= 1.05) {
        view = 'inside'; viewT = 0; touchedInside = false;
        Au.inside(true);
        Crowd.setMood(Inside.mode === 'observe' ? 'watch' : 'wow', 0.5); crowdT = 0;
        Crowd.lookAt(null);
        mark('inside' + cycle);
      }
    } else if (view === 'inside') {
      veil = 1 - BB.smooth(0, 0.75, viewT);
      Inside.update(dt);
      // のぞきこむ人たちの気持ち
      var it = Inside.t;
      if (!Inside.popped()) {
        if (Inside.mode === 'first') {
          if (it > 2.2 && crowdT < 2.2) Crowd.setMood('wave', 0.6);
          if (it > 4.4 && crowdT < 4.4) Crowd.setMood('smile', 0.6);
        } else {
          if (it > 4 && crowdT < 4) Crowd.setMood('smile', 0.8);
          if (it > 12 && crowdT < 12) Crowd.setMood('wave', 1.2);
          if (it > 17 && crowdT < 17) Crowd.setMood('watch', 1.2);
        }
        crowdT = it;
        if (it > Inside.life()) popInside();
      }
      if (Inside.popDone()) {
        // 視点が外へもどる: 笑顔の女の子に寄ったところから すっと引く
        view = 'out'; viewT = 0;
        Inside.leave();
        var hp = girl.headPos();
        snapCam(hp[0], hp[1] + 60, 2.0);
        setCamA(CAM_GIANT, 1.7);
        Au.applause(1);
        girl.setMood('joy'); moodT = 2.8;
        Crowd.setMood('laugh', 0.3); crowdT = 0;
        giant.aging = true;
        setPhase('after');
        mark('out' + cycle);
      }
    } else if (view === 'out') {
      veil = 0.85 * (1 - BB.smooth(0, 0.65, viewT));
      if (viewT > 0.65) { view = 'outside'; veil = 0; }
    }
  }

  // ---------------------------------------------------------------
  // 進行
  // ---------------------------------------------------------------
  function updateFlow(dt) {
    phaseT += dt;
    moodT -= dt;
    var hp = girl.headPos(), bc;
    if (phase === 'small') {
      setCamA(CAM_SMALL);
      girl.tLean = -0.06; girl.tCrouch = 0;
      // さわらなくても ひとりでに上がる（60秒以内に必ず巨大な玉までたどりつく）
      if (phaseT > 7 && small.canPull()) autoPull(small, 2.6, dt);
      if (small.state === 'pull' || small.state === 'close') girl.lookAt(small.x, small.ringY() - 10);
      else girl.lookAt(small.x, small.ly - 6);
      if (moodT <= 0) girl.setMood(small.state === 'pull' ? 'watch' : 'idle');
      Crowd.lookAt(girl.x, hp[1]);
    } else if (phase === 'look') {
      // 顔を近づけて、じっと見つめる
      setCamA(CAM_LOOK, 1.9);
      girl.tLean = -0.36; girl.tCrouch = 0.85;
      bc = small.bubbleCenter(); girl.lookAt(bc[0], bc[1]);
      if (moodT <= 0) girl.setMood('watch');
      if (phaseT > 3.4) { setPhase('medium'); girl.tLean = 0; girl.tCrouch = 0; girl.setMood('idle'); }
    } else if (phase === 'medium') {
      setCamA(CAM_MED, 1.8);
      girl.tLean = 0.05; girl.tCrouch = 0;
      if (phaseT > 5.5 && medium.canPull()) autoPull(medium, 2.8, dt);
      girl.lookAt(medium.x + 10, medium.ringY() - (medium.state === 'close' ? 60 : 20));
      if (moodT <= 0) girl.setMood(medium.state === 'pull' || medium.state === 'close' ? 'watch' : 'idle');
    } else if (phase === 'float') {
      // 風にのって飛んでいく玉を 目で追い、指さし、ついていく
      if (floater.active()) { floatLast[0] = floater.x; floatLast[1] = floater.y; }
      var fx = floatLast[0], fy = floatLast[1];
      girl.lookAt(fx, fy);
      girl.tLean = 0; girl.tCrouch = 0;
      girl.pointAt(phaseT > 0.5 && phaseT < 3.3 && floater.active(), fx, fy);
      if (moodT <= 0) girl.setMood(floater.active() ? 'watch' : 'idle');
      // たらいの手前を回って、巨大な輪のトレーのふちまで
      var arrived = false;
      if (phaseT > 2.2 && floatWalk < FLOAT_WALK.length) {
        var wp = FLOAT_WALK[floatWalk];
        if (walkTo(wp[0], wp[1], 220, dt, false)) floatWalk++;
      } else girl.setWalk(0);
      arrived = floatWalk >= FLOAT_WALK.length;
      Crowd.lookAt(fx, fy);
      if (phaseT > 0.8 && phaseT < 0.9) Crowd.list[2].setMood('point');
      var cx = (hp[0] + fx) / 2, cy = Math.min(560, (hp[1] + fy) / 2 + 40);
      setCam(cx, cy, BB.lerp(1.2, 1.04, BB.smooth(0, 5, phaseT)), 1.6);
      if (floatGone && arrived && phaseT > 2.5) {
        setPhase('enter'); enterStep = 0; stepT = 0; hopFrom = null;
        if (girl.x > -337) enterStep = 1;
        Crowd.setMood('watch', 0.6);
      }
    } else if (phase === 'enter') {
      setCam(-60, 510, 1.04, 1.6);
      Crowd.lookAt(girl.x, hp[1]);
      if (updateEnter(dt)) {
        girl.setWalk(0); girl.setMood('idle');
        setPhase('giant');
      }
    } else if (phase === 'giant') {
      setCamA(CAM_GIANT, 2.0);
      if (phaseT > 7.5 && giant.canPull()) autoPull(giant, 4.2, dt);
      Crowd.lookAt(girl.x, hp[1] - 60);
      if (giant.state === 'pull') Crowd.setMood('watch', 0.5);
    } else if (phase === 'climax' || phase === 'observe') {
      setCamA(CAM_GIANT, 2.0);
      if (!dived && phaseT > 1.3 && view === 'outside') startDive(phase === 'climax' ? 'first' : 'observe');
    } else if (phase === 'gaze') {
      // 2回目: 外から巨大シャボン玉を ゆっくり眺める（すこし寄りながら、左右に回りこむように）
      var e = BB.smooth(0, 9, phaseT);
      setCam(70 * Math.sin(phaseT * 0.32), BB.lerp(500, 585, e), Math.exp(BB.lerp(0, Math.log(1.17), e)), 1.1);
      if (phaseT > 3 && phaseT < 3.1) Crowd.list[2].setMood('point');
      if (phaseT > 6 && crowdT < 6) Crowd.setMood('smile', 1.0);
      crowdT = phaseT;
      Crowd.lookAt(giant.x + 120 * Math.sin(T * 0.4), 560);
    } else if (phase === 'after') {
      if (view === 'outside') setCamA(CAM_GIANT, 1.6);
      if (phaseT > 3 && crowdT < 3) Crowd.setMood('clap', 0.5);
      if (phaseT > 5.5 && crowdT < 5.5) Crowd.setMood('smile', 0.8);
      crowdT = phaseT;
      Crowd.lookAt(girl.x, hp[1]);
      if (phaseT > 3.2 && giant.state === 'ready') { setPhase('free'); autoFrac.giant = 0; }
    } else if (phase === 'free') {
      setCamA(CAM_GIANT, 1.6);
      // 長いあいだ さわらなくても、ひとりでに次がはじまる
      if (Math.min(idleT, phaseT) > 22 && giant.canPull()) autoPull(giant, 4.2, dt);
      Crowd.lookAt(girl.x, hp[1]);
    }

    // 巨大な輪のまわりの女の子の気持ちと視線
    if (phase === 'giant' || phase === 'climax' || phase === 'observe' || phase === 'gaze' || phase === 'after' || phase === 'free') {
      if (moodT <= 0) {
        if (giant.state === 'pull' || giant.state === 'close') girl.setMood(giant.frac() > 0.42 ? 'wow' : 'watch');
        else if (giant.hasBubble()) girl.setMood('peek');
        else girl.setMood('idle');
      }
      if (giant.state === 'pull' || giant.state === 'ready' || giant.state === 'close') girl.lookAt(giant.x + 60, giant.ringY());
      else if (FX.sats.length) girl.lookAt(FX.sats[0].x, FX.sats[0].y);
      else if (giant.hasBubble()) girl.lookAt(giant.x + 200 * Math.sin(T * 0.5), girl.footY - 420 + 60 * Math.sin(T * 0.37));
      else girl.lookAt(girl.x, girl.footY - 300);
      girl.tLean = 0; girl.tCrouch = 0;
    }

    // 輪っかの「ここだよ」のかがやき
    var pulse = 0.5 + 0.5 * Math.sin(T * 4.2), np = nPointers ? 0.2 : 1;
    var rs = [small, medium, giant], on = [phase === 'small', phase === 'medium', phase === 'giant' || (phase === 'free' && idleT > 4)];
    for (var i = 0; i < 3; i++) rs[i].glow += ((on[i] && rs[i].canPull() ? 1 : 0) * pulse * np - rs[i].glow) * 0.2;
  }

  // ---------------------------------------------------------------
  // 手のヒント（文字のかわり）
  // ---------------------------------------------------------------
  function drawHand(ctx, x, y, s, a) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(30,60,50,0.25)';
    ctx.beginPath(); ctx.roundRect(-17, 6, 46, 44, 16); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(70,110,130,0.9)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.lineTo(-8, -34); ctx.quadraticCurveTo(-8, -43, 0, -43); ctx.quadraticCurveTo(8, -43, 8, -34);
    ctx.lineTo(8, -4);
    ctx.quadraticCurveTo(14, -10, 19, -5); ctx.quadraticCurveTo(26, -10, 30, -3);
    ctx.quadraticCurveTo(38, -6, 39, 6);
    ctx.lineTo(38, 26); ctx.quadraticCurveTo(36, 44, 18, 45);
    ctx.lineTo(4, 45); ctx.quadraticCurveTo(-10, 44, -18, 30);
    ctx.lineTo(-27, 14); ctx.quadraticCurveTo(-30, 5, -21, 4); ctx.quadraticCurveTo(-14, 4, -8, 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function drawHint(ctx) {
    var rig = null;
    var camNear = Math.abs(cam.x - camT.x) < 40 / cam.z && Math.abs(Math.log(cam.z / camT.z)) < 0.1;
    if (phase === 'small' && small.canPull()) rig = small;
    else if (phase === 'medium' && medium.canPull() && camNear) rig = medium;
    else if (phase === 'giant' && giant.canPull() && camNear) rig = giant;
    else if (phase === 'free' && idleT > 4 && giant.canPull()) rig = giant;
    if (!rig || nPointers > 0 || idleT < 1.0 && phaseT > 2) return;
    if (rig.state === 'pull' && rig.target > 0 && rig.holdT < 0.5) return;   // ひとりでに上がっているときは出さない
    var big = rig === giant, mid = rig === medium;
    var u = (T % 2.3) / 2.3;
    var a = BB.smooth(0, 0.12, u) * (1 - BB.smooth(0.72, 0.92, u));
    var m = BB.ease(BB.clamp((u - 0.1) / 0.6, 0, 1));
    var x = rig.x + (big ? 400 : (mid ? 150 : -95));
    var y0 = big ? 800 : rig.ly + 6, y1 = big ? 360 : rig.ly - (mid ? 230 : 150);
    var y = BB.lerp(y0, y1, m), sc = big ? 1.3 : (mid ? 1.0 : 0.9);
    // 上向きの点々の道すじ
    ctx.fillStyle = '#ffffff';
    for (var i = 0; i < 7; i++) {
      var yy = BB.lerp(y0, y1, i / 6);
      if (yy < y - 30 * sc) continue;
      ctx.globalAlpha = a * 0.55;
      ctx.beginPath(); ctx.arc(x, yy - 20 * sc, 3.2 * sc, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawHand(ctx, x, y, sc, a);
  }
  // 内側でのヒント: 指が くるりと円をかく（なぞると模様がうごく）
  function drawInsideHint(ctx) {
    if (Inside.mode !== 'observe' || touchedInside || Inside.popped()) return;
    var t = Inside.t - 3;
    if (t < 0 || t > 5) return;
    var a = BB.smooth(0, 0.5, t) * (1 - BB.smooth(4.3, 5, t));
    var cx = 0, cy = 330, ang = t * 2.6;            // 人の顔にかからない 空のあたり
    var x = cx + Math.cos(ang) * 70, y = cy + Math.sin(ang) * 46;
    ctx.fillStyle = '#ffffff';
    for (var i = 1; i <= 8; i++) {
      var aa = ang - i * 0.32;
      ctx.globalAlpha = a * 0.5 * (1 - i / 9);
      ctx.beginPath(); ctx.arc(cx + Math.cos(aa) * 70, cy + Math.sin(aa) * 46 - 40, 4.2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawHand(ctx, x, y, 1.25, a);
  }

  // ---------------------------------------------------------------
  // 1フレーム
  // ---------------------------------------------------------------
  function loop(now) {
    requestAnimationFrame(loop);
    if (!lastNow) lastNow = now;
    var raw = now - lastNow;
    lastNow = now;
    var dt = Math.min(0.05, raw / 1000) * (BB.timeScale || 1);
    if (dt <= 0) return;
    // 重い端末では自動で軽くする（1: 静かな膜の更新を半分に、2: 解像度を下げる）
    emaDt += (Math.min(raw, 100) - emaDt) * 0.05;
    var lim = quality === 0 ? 22 : 40;
    if (emaDt > lim && frame > 120) { slowT += dt; } else slowT = Math.max(0, slowT - dt);
    if (slowT > 3 && quality < 2) {
      quality++; slowT = 0;
      if (quality === 2) { dprScale = 0.8; resize(); }
    }
    var t0 = performance.now();
    step(dt);
    render();
    var el = performance.now() - t0;
    jsMs += (el - jsMs) * 0.03;
    jsPeak = Math.max(jsPeak * 0.995, el);
  }

  function step(dt) {
    T += dt; frame++;
    idleT += dt;
    var breeze = 0.5 * Math.sin(T * 0.31) + 0.3 * Math.sin(T * 0.73 + 1) + 0.2 * Math.sin(T * 1.9 + 2);
    applyPointers(dt);
    updateFlow(dt);
    updateView(dt);
    var vr = viewRect();
    for (var i = 0; i < rigs.length; i++) {
      rigs[i].update(dt, breeze);
      rigs[i].calcGeo();
      rigs[i].checkVisible(vr[0], vr[1], vr[2], vr[3]);
    }
    floater.update(dt);
    Scene.update(dt);
    FX.update(dt, T, 26 + 30 * breeze);
    girl.update(dt, breeze);
    Crowd.update(dt);
    updateCam(dt);
    // 引いている間の音
    Au.pull('small', 494, small.frac(), small.state === 'pull' ? Math.min(1, Math.abs(small.v) / small.c.closeH) : 0);
    Au.pull('medium', 330, medium.frac(), medium.state === 'pull' ? Math.min(1, Math.abs(medium.v) / medium.c.closeH * 1.2) : 0);
    Au.pull('giant', 147, giant.frac(), giant.state === 'pull' ? Math.min(1, Math.abs(giant.v) / giant.c.closeH * 1.6) : 0);
    if (fade > 0) fade = Math.max(0, fade - dt / 0.7);
  }
  function viewRect() {
    var hw = viewW / 2 / cam.z, hh = viewH / 2 / cam.z;
    return [cam.x - hw, cam.x + hw, cam.y - hh, cam.y + hh];
  }

  function render() {
    if (view === 'inside') renderInside();
    else renderOutside();
    if (veil > 0.001) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (view === 'dive') {
        // 膜の中へ: 虹色の膜が画面いっぱいに広がって 白くひかる
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, veil * 1.4);
        ctx.drawImage(Inside.film.canvas, 0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(246,251,255,' + (veil * 0.72) + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (cssH > cssW * 1.05) drawRotateHint();
    if (fade > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,' + fade + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function renderInside() {
    var obsCalm = quality >= 1 && Inside.mode === 'observe' && !Inside.popped();
    if (!(obsCalm && (frame & 1))) Inside.render(T);
    var v = Inside.view(), k = canvas.height / 1000 * v.z;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.setTransform(k, 0, 0, k, canvas.width / 2 - v.x * k, canvas.height / 2 - v.y * k);
    Inside.draw(ctx, Crowd, T);
    drawInsideHint(ctx);
  }

  function renderOutside() {
    // 膜のテクスチャを更新
    var gCalm = quality >= 1 && giant.state === 'bubble' && Math.abs(giant.wobV) < 0.05;
    giant.renderFilm(gCalm);
    medium.renderFilm(false);
    small.renderFilm(small.state === 'bubble' && phase !== 'look');
    if (floater.active() && !(quality >= 1 && (frame & 1))) floater.render();
    if (FX.sats.length && frame % 3 === 0) satFilm.render({ time: T * 1.4, turb: 0.2, rot: T * 0.4, gain: 1.1 });
    if (view === 'dive') Inside.render(T);

    var k = cam.z * S * dpr;
    renderGirlSprite(k);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (viewH > 1000.5) {
      // 縦長の画面では上下に空と芝の色をのばす
      var bandY = canvas.height / 2;
      ctx.fillStyle = '#7fb8ec'; ctx.fillRect(0, 0, canvas.width, bandY);
      ctx.fillStyle = '#2a6630'; ctx.fillRect(0, bandY, canvas.width, canvas.height - bandY);
    }
    ctx.setTransform(k, 0, 0, k, canvas.width / 2 - cam.x * k, canvas.height / 2 - cam.y * k);
    var vr = viewRect();
    Scene.drawBackground(ctx);
    Crowd.draw(ctx, vr[0], vr[1]);
    if (vr[0] < 360 && vr[1] > -360) Scene.drawTrayBack(ctx, T, Math.abs(girl.x) < 250 && girl.footY < 862 ? reflectGirl : null);
    if (vr[0] < -520 && vr[1] > -800) Scene.drawTubBack(ctx, T);
    if (vr[0] < -900) Scene.drawTableBack(ctx, T);
    giant.drawBack(ctx);
    if (medium.visible) medium.drawBack(ctx);
    if (small.visible) small.drawBack(ctx);
    if (small.visible) { small.drawFilm(ctx); Scene.drawTableFront(ctx); small.drawFront(ctx); }
    if (medium.visible) { medium.drawFilm(ctx); Scene.drawTubFront(ctx); medium.drawFront(ctx); }
    girl.drawShadow(ctx);
    drawGirlSprite(ctx);
    giant.drawFilm(ctx);
    drawGirlThroughFilm();
    giant.drawFront(ctx);
    if (vr[0] < 360 && vr[1] > -360) Scene.drawTrayFront(ctx);
    floater.draw(ctx);
    FX.drawSats(ctx, satFilm.canvas, SAT_R, glintSprite, T);
    FX.drawDrops(ctx);
    if (view === 'outside') drawHint(ctx);
  }

  // 縦に持っているとき: 横にしてね、の絵
  function drawRotateHint() {
    var u = (T % 2.6) / 2.6, a = BB.ease(BB.clamp(u * 2.2, 0, 1)) * Math.PI / 2;
    var s = cssW * dpr / 9;
    ctx.setTransform(1, 0, 0, 1, canvas.width / 2, s * 1.6);
    ctx.rotate(-a);
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = 'rgba(60,100,120,0.9)'; ctx.lineWidth = s * 0.06;
    ctx.beginPath(); ctx.roundRect(-s * 0.42, -s * 0.6, s * 0.84, s * 1.2, s * 0.1); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(140,200,240,0.9)';
    ctx.beginPath(); ctx.roundRect(-s * 0.34, -s * 0.5, s * 0.68, s * 1.0, s * 0.05); ctx.fill();
  }

  /* 女の子は1フレームに1回だけ小さなキャンバスへ描き、
     本体・水面の映り込み・膜ごしの補正の3か所で使い回す */
  var GW = 380, GH = 520, GFOOT = 22;
  function renderGirlSprite(k) {
    var kk = Math.min(k, 2.6);
    if (!girlCv || Math.abs(kk - girlK) > 0.01) {
      if (girlCv) { girlCv.width = 1; girlCv.height = 1; }
      girlK = kk;
      girlCv = BB.makeCanvas(GW * kk, GH * kk);
      girlCtx = girlCv.getContext('2d');
    }
    girlCtx.setTransform(1, 0, 0, 1, 0, 0);
    girlCtx.clearRect(0, 0, girlCv.width, girlCv.height);
    girlCtx.setTransform(kk, 0, 0, kk, (GW / 2 - girl.x) * kk, (GH - GFOOT - girl.footY) * kk);
    girl.draw(girlCtx);
  }
  function drawGirlSprite(c) {
    c.drawImage(girlCv, girl.x - GW / 2, girl.footY - GH + GFOOT, GW, GH);
  }
  // 石けん水の面は鏡のように映す（足もとが上下さかさまに映る）
  function reflectGirl(c) {
    var my = Scene.TRAY.y + 3;
    c.save();
    c.globalAlpha = 0.2;
    c.translate(0, 2 * my); c.scale(1, -1);
    drawGirlSprite(c);
    c.restore();
  }
  /* 膜の裏側の面は女の子より奥にある。1枚のテクスチャに表裏をまとめて塗っているぶん
     手前に重なりすぎるので、女の子をうすく重ね描きして補う（膜がなければ何も変わらない） */
  function drawGirlThroughFilm() {
    if (giant.filmA <= 0.01 || giant.state === 'ready' || giant.state === 'return') return;
    ctx.globalAlpha = 0.45 * giant.filmA;
    drawGirlSprite(ctx);
    ctx.globalAlpha = 1;
  }

  // 自動テスト用ののぞき窓
  BB.debug = function () {
    return {
      T: T, phase: phase, phaseT: phaseT, view: view, cycle: cycle, small: small.state, medium: medium.state, giant: giant.state,
      giantH: giant.h, floater: floater.state, girl: [girl.x, girl.footY], insideT: Inside.t, insideMode: Inside.mode,
      firstGiantAt: firstGiantAt, giantMade: giantMade, quality: quality, emaDt: emaDt, jsMs: jsMs, jsPeak: jsPeak,
      drops: FX.count(), sats: FX.sats.length, cam: [cam.x, cam.y, cam.z], dpr: dpr, canvas: [canvas.width, canvas.height],
      timeline: timeline
    };
  };
  BB._rigs = function () { return { small: small, medium: medium, giant: giant, girl: girl, floater: floater }; };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})(window.BB);
