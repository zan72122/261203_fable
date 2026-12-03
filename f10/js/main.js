'use strict';
/* 巨大シャボン玉 — 進行・入力・描画ループ
   ながれ: ①小さな輪っかを引き上げる → 小さなシャボン玉（前）
          ②同じことを巨大な輪っかで → 人をつつむ巨大シャボン玉（後）
          ③あとは自由に何度でも */
(function (BB) {
  var TAU = BB.TAU;
  var Scene = BB.Scene, FX = BB.FX, Au = BB.Audio;
  var canvas, ctx;
  var cssW = 0, cssH = 0, dpr = 1, S = 1, viewW = 1334, viewH = 1000, worldW = 1334;
  var dprScale = 1;
  var cam = { x: -215, y: 590, z: 1.45 };
  var camA = null, camB = null, camT = 1, camDur = 1;
  var small, giant, girl, rigs;
  var satFilm, SAT_R = 33, glintSprite;
  var girlCv = null, girlCtx = null, girlK = 0;
  var phase = 'small', phaseT = 0, T = 0, lastNow = 0, frame = 0;
  var pointers = {}, nPointers = 0, idleT = 0;
  var autoFrac = { small: 0, giant: 0 };
  var moodT = 0;
  var fade = 1;
  var emaDt = 16, slowT = 0, quality = 0;
  var giantMade = 0, firstGiantAt = -1;
  var lastTouch = [0, 500];

  // ---------------------------------------------------------------
  function setup() {
    canvas = document.getElementById('c');
    ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    var B = Scene.BOWL, TR = Scene.TRAY;
    small = new BB.Rig({
      name: 'small', big: false, x: B.x, liquidY: B.y, ringR: 30, pinR: 42, domeH: 62, closeH: 150, parkH: 174,
      U: 1.25, ringT: 3.2, ropeW: 1.0, knotH: 58, hangY: Scene.STAND.armY + 12, rimW: 0.9,
      ks: 140, kd: 20, closeT: 0.22, wobF: 6.5, wobZ: 0.15, wobKick: 0.1,
      pokeSway: 30, tubeSway: 2.5, domeSway: 1.2, breezeWob: 0.3,
      life: 46, popSpeed: 3000, popSamples: 70, dropSize: 0.85, landR: 40,
      gain: 1.0, flow: 1.3, spin: 0.25
    });
    giant = new BB.Rig({
      name: 'giant', big: true, x: TR.x, liquidY: TR.y, ringR: 255, pinR: 278, domeH: 520, closeH: 640, parkH: 690,
      U: 4, ringT: 9, ropeW: 2.4, knotH: 600, hangY: -80, rimW: 1.7,
      ks: 55, kd: 13, closeT: 0.6, wobF: 1.05, wobZ: 0.085, wobKick: 0.075,
      pokeSway: 150, tubeSway: 14, domeSway: 10, breezeWob: 1,
      life: 26, popSpeed: 3000, popSamples: 620, dropSize: 1.15, landR: 250,
      gain: 0.9, flow: 1.0, spin: 0.12
    });
    rigs = [small, giant];
    small.aging = false;                      // くらべる相手として、巨大な玉ができるまで残す
    girl = new BB.Girl(TR.x, Scene.FEET_Y);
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

    small.on = rigEvent; giant.on = rigEvent;
    FX.onSatPop = function () { Au.pop(0); };

    resize();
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
    worldW = Math.max(viewW, 1250) + 4;
    Scene.build(worldW, Math.min(2.2, S * dpr));
  }

  // ---------------------------------------------------------------
  // カメラ
  // ---------------------------------------------------------------
  function clampCam(c) {
    var vw = viewW / c.z, vh = Math.min(viewH, 1000) / c.z;
    var hx = Math.max(0, (worldW - 4 - vw) / 2);
    c.x = BB.clamp(c.x, -hx, hx);
    c.y = BB.clamp(c.y, vh / 2, 1000 - vh / 2);
    if (viewH > 1000) c.y = 500 + (c.y - 500) * 1;
  }
  function moveCam(x, y, z, dur) {
    camA = { x: cam.x, y: cam.y, z: cam.z }; camB = { x: x, y: y, z: z };
    clampCam(camB);
    camT = 0; camDur = dur;
  }
  function updateCam(dt) {
    if (camT < 1) {
      camT = Math.min(1, camT + dt / camDur);
      var e = BB.ease(camT);
      // 拡大率は対数で補間すると自然に引いていく
      cam.z = Math.exp(BB.lerp(Math.log(camA.z), Math.log(camB.z), e));
      cam.x = BB.lerp(camA.x, camB.x, e); cam.y = BB.lerp(camA.y, camB.y, e);
    }
    clampCam(cam);
  }
  function toWorld(px, py) {
    var k = cam.z * S;
    return [(px - cssW / 2) / k + cam.x, (py - cssH / 2) / k + cam.y];
  }

  // ---------------------------------------------------------------
  // 入力（どこをさわっても、いま動かせる輪っかが上がる）
  // ---------------------------------------------------------------
  function pickRig(wx) {
    if (phase === 'small' || phase === 'beat') return small;
    if (phase === 'giant') return giant;
    return wx < -300 ? small : giant;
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
    var w = toWorld(e.clientX, e.clientY);
    lastTouch = w;
    if (FX.hitSat(w[0], w[1], 22 / cam.z + 8)) return;
    var rig = pickRig(w[0]);
    if (rig.hasBubble()) {
      if (rig === small && phase !== 'free') return;
      // できた直後は割れない（つづけてトントンしても、まず見られるように）
      if (rig.age > 0.9 && rig.hitBubble(w[0], w[1], rig === small ? 60 : 40)) rig.pop(w[0], w[1]);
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
    p.path += Math.abs(e.clientX - p.x) / cssH;
    p.x = e.clientX; p.y = e.clientY;
    idleT = 0;
  }
  function onUp(e) {
    if (pointers[e.pointerId]) { delete pointers[e.pointerId]; nPointers--; }
  }
  function applyPointers(dt) {
    var best = { small: -1, giant: -1 }, id, p;
    for (id in pointers) {
      p = pointers[id];
      if (!p.rig.canPull()) { delete pointers[id]; nPointers--; continue; }
      p.hold += dt * 0.11;
      var f = p.base + (p.y0 - p.y) / cssH / 0.45 + p.path * 0.25 + p.hold;
      if (f > best[p.rig.c.name]) best[p.rig.c.name] = f;
    }
    if (best.small >= 0) small.setPull(best.small);
    if (best.giant >= 0) giant.setPull(best.giant);
  }

  // ---------------------------------------------------------------
  // 進行
  // ---------------------------------------------------------------
  function setPhase(p) { phase = p; phaseT = 0; }

  function rigEvent(ev, rig) {
    var big = rig.c.big;
    if (ev === 'lift') Au.lift(big);
    else if (ev === 'dip') Au.dip(big);
    else if (ev === 'close') {
      // くびれて切れるとき、小さな泡がいくつか生まれて風にのる
      var n = big ? 5 : 2, y = rig.ly - rig.c.closeH;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        FX.satellite(rig.x + Math.cos(a) * rig.R * 0.5, y + Math.sin(a) * 6,
          Math.cos(a) * (big ? 120 : 40), -(big ? 60 : 30) - Math.random() * 40,
          big ? 9 + Math.random() * 13 : 2.6 + Math.random() * 2.2, 5 + Math.random() * 6);
      }
    } else if (ev === 'bubble') {
      Au.bubble(big);
      if (big) {
        girl.setMood('joy'); moodT = 2.4; Au.joy();
        giantMade++;
        if (firstGiantAt < 0) firstGiantAt = T;
        if (phase === 'giant') { setPhase('free'); small.aging = true; small.age = Math.max(small.age, small.c.life - 22); }
      } else {
        girl.setMood('clap'); moodT = 1.5;
        if (phase === 'small') setPhase('beat');
      }
    } else if (ev === 'pop') {
      Au.pop(big ? 1 : 0.4);
      if (big) { girl.setMood('wow'); moodT = 0.5; }
    } else if (ev === 'gone') {
      if (big) { girl.setMood('joy'); moodT = 1.6; }
    }
  }

  function updateFlow(dt) {
    phaseT += dt;
    if (phase === 'small') {
      // さわらなくても ひとりでに上がる（60秒以内に必ず巨大な玉までたどりつく）
      if (phaseT > 13 && small.canPull()) {
        autoFrac.small = Math.max(autoFrac.small, small.frac()) + dt / 2.6;
        small.pullTo(autoFrac.small);
      }
    } else if (phase === 'beat') {
      if (phaseT > 1.5) {
        setPhase('giant');
        moveCam(0, 500, 1, 2.6);
      }
    } else if (phase === 'giant') {
      if ((phaseT > 15 || T > 38) && giant.canPull()) {
        autoFrac.giant = Math.max(autoFrac.giant, giant.frac()) + dt / 4.2;
        giant.pullTo(autoFrac.giant);
      }
    }
    // 輪っかの「ここだよ」のかがやき
    var gs = (phase === 'small' && small.canPull()) ? 1 : 0, gg = (phase === 'giant' && giant.canPull()) ? 1 : 0;
    var pulse = 0.5 + 0.5 * Math.sin(T * 4.2);
    small.glow += (gs * pulse * (nPointers ? 0.2 : 1) - small.glow) * 0.2;
    giant.glow += (gg * pulse * (nPointers ? 0.2 : 1) - giant.glow) * 0.2;

    // 女の子の気持ちと視線
    moodT -= dt;
    var active = (phase === 'small' || phase === 'beat') ? small : giant;
    if (phase === 'free') active = (small.state === 'pull' || (lastTouch[0] < -300 && !giant.hasBubble() && giant.state !== 'pull')) ? small : giant;
    if (moodT <= 0) {
      if (active.state === 'pull' || active.state === 'close') girl.setMood(active === giant && giant.frac() > 0.42 ? 'wow' : 'watch');
      else if (giant.hasBubble()) girl.setMood('peek');
      else girl.setMood('idle');
    }
    if (active.state === 'pull' || active.state === 'ready' || active.state === 'close') {
      girl.lookAt(active.x + (active === giant ? 60 : 0), active.ringY() - (active === giant ? 0 : 10));
    } else if (active === small && small.hasBubble() && phase !== 'free') {
      var bc = small.bubbleCenter(); girl.lookAt(bc[0], bc[1]);
    } else if (FX.sats.length) {
      girl.lookAt(FX.sats[0].x, FX.sats[0].y);
    } else if (giant.hasBubble()) {
      girl.lookAt(giant.x + 200 * Math.sin(T * 0.5), girl.footY - 420 + 60 * Math.sin(T * 0.37));
    } else girl.lookAt(girl.x, girl.footY - 300);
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
    if (phase === 'small' && small.canPull()) rig = small;
    else if (phase === 'giant' && giant.canPull() && camT > 0.75) rig = giant;
    else if (phase === 'free' && idleT > 9) {
      // 巨大な玉があるあいだは手を出さない（玉に重なって見づらいので）
      if (giant.canPull()) rig = giant; else if (small.canPull() && !giant.hasBubble()) rig = small;
    }
    if (!rig || nPointers > 0 || idleT < 1.0 && phaseT > 2) return;
    var big = rig === giant;
    var u = (T % 2.3) / 2.3;
    var a = BB.smooth(0, 0.12, u) * (1 - BB.smooth(0.72, 0.92, u));
    var m = BB.ease(BB.clamp((u - 0.1) / 0.6, 0, 1));
    var x = rig.x + (big ? 400 : 104), y0 = big ? 800 : rig.ly + 6, y1 = big ? 360 : rig.ly - 150;
    var y = BB.lerp(y0, y1, m), sc = big ? 1.3 : 0.9;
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
    step(dt);
    render();
  }

  function step(dt) {
    T += dt; frame++;
    idleT += dt;
    var breeze = 0.5 * Math.sin(T * 0.31) + 0.3 * Math.sin(T * 0.73 + 1) + 0.2 * Math.sin(T * 1.9 + 2);
    applyPointers(dt);
    updateFlow(dt);
    for (var i = 0; i < rigs.length; i++) {
      rigs[i].update(dt, breeze);
      rigs[i].calcGeo();
    }
    Scene.update(dt);
    FX.update(dt, T, 26 + 30 * breeze);
    girl.update(dt, breeze);
    updateCam(dt);
    // 引いている間の音
    Au.pull('small', 494, small.frac(), small.state === 'pull' ? Math.min(1, Math.abs(small.v) / small.c.closeH) : 0);
    Au.pull('giant', 147, giant.frac(), giant.state === 'pull' ? Math.min(1, Math.abs(giant.v) / giant.c.closeH * 1.6) : 0);
    if (fade > 0) fade = Math.max(0, fade - dt / 0.7);
  }

  function render() {
    // 膜のテクスチャを更新
    var gCalm = quality >= 1 && giant.state === 'bubble' && Math.abs(giant.wobV) < 0.05;
    giant.renderFilm(gCalm);
    small.renderFilm(small.state === 'bubble' && giant.state !== 'ready');
    if (FX.sats.length && frame % 3 === 0) satFilm.render({ time: T * 1.4, turb: 0.2, rot: T * 0.4, gain: 1.1 });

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
    Scene.drawBackground(ctx);
    Scene.drawTrayBack(ctx, T, reflectGirl);
    Scene.drawTableBack(ctx, T);
    giant.drawBack(ctx);
    small.drawBack(ctx);
    girl.drawShadow(ctx);
    drawGirlSprite(ctx);
    small.drawFilm(ctx);
    Scene.drawTableFront(ctx);
    small.drawFront(ctx);
    giant.drawFilm(ctx);
    drawGirlThroughFilm();
    giant.drawFront(ctx);
    Scene.drawTrayFront(ctx);
    FX.drawSats(ctx, satFilm.canvas, SAT_R, glintSprite, T);
    FX.drawDrops(ctx);
    drawHint(ctx);
    if (cssH > cssW * 1.05) drawRotateHint();
    if (fade > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,' + fade + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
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
  var GW = 300, GH = 500, GFOOT = 22;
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
      T: T, phase: phase, small: small.state, giant: giant.state, giantH: giant.h, smallH: small.h,
      firstGiantAt: firstGiantAt, giantMade: giantMade, quality: quality, emaDt: emaDt, drops: FX.count(), sats: FX.sats.length,
      cam: [cam.x, cam.y, cam.z], dpr: dpr, canvas: [canvas.width, canvas.height]
    };
  };
  BB._rigs = function () { return { small: small, giant: giant, girl: girl }; };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})(window.BB);
