/* はねばし — ゲーム進行・油圧の動き・入力・画面の合成 */
(function () {
  'use strict';
  const HB = window.HB, W = HB.water, cam = HB.cam, BR = HB.BR, UI = HB.ui, FX = HB.fx, Pp = HB.people, A = HB.audio;
  const css = HB.css, clamp = HB.clamp, lerp = HB.lerp;
  const canvas = document.getElementById('c'), ctx = canvas.getContext('2d', { alpha: false });
  const qs = new URLSearchParams(location.search), DBG = qs.has('debug');

  /* ================= 時間帯ごとの絵のセット ================= */
  let setA = null, setB = null, fadeK = 0, build = null, pendingTod = -1, Pc = null;
  const FADE = 4.5;
  function planSet(tod) {
    const P = HB.pal(tod), s = { tod: tod, P: P };
    return { set: s, i: 0, wait: 0, steps: [
      () => { s.far = HB.buildFar(P); }, () => { s.town = HB.buildTown(P); }, () => { s.br = HB.buildBridgeStatic(P); },
      () => { s.leaf = [HB.buildLeaf(P, 0)]; }, () => { s.leaf.push(HB.buildLeaf(P, 1)); },
      () => { s.clouds = HB.buildClouds(P); s.cargo = HB.buildCargo(P); }, () => { s.glint = W.buildGlint(P); }, () => { s.console = UI.buildConsole(P); }] };
  }
  function buildNow(tod) { const b = planSet(tod); b.steps.forEach(f => f()); return b.set; }
  function freeSet(s) {
    if (!s) return;
    [s.far, s.town, s.br && s.br.back, s.br && s.br.front, s.console].forEach(L => L && HB.free(L.c));
    (s.leaf || []).forEach(l => { HB.free(l.back); HB.free(l.front); });
    (s.clouds || []).forEach(c => HB.free(c.c)); if (s.cargo) HB.free(s.cargo.c); (s.glint || []).forEach(HB.free);
  }
  function gotoTod(tod) { if (build || setB) { pendingTod = tod; return; } if (setA.tod === tod) return; build = planSet(tod); }
  function updateSets(dt) {
    if (build) {   // 1コマに1枚ずつ作って引っかかりを散らす
      if (build.wait > 0) build.wait--;
      else { build.steps[build.i++](); build.wait = 4; if (build.i >= build.steps.length) { setB = build.set; build = null; fadeK = 0; } }
    } else if (setB) {
      fadeK += dt / FADE;
      if (fadeK >= 1) { freeSet(setA); setA = setB; setB = null; fadeK = 0; if (pendingTod >= 0) { const p = pendingTod; pendingTod = -1; gotoTod(p); } }
    }
    if (setB) { let d = setB.tod - setA.tod; if (d < 0) d += HB.TOD_N; Pc = HB.pal(setA.tod + d * HB.ease(fadeK)); }
    else Pc = setA.P;
  }
  function blitAB(c, get) { HB.blit(c, get(setA)); if (setB) HB.blit(c, get(setB), fadeK); }

  /* ================= ゲームの状態 ================= */
  const VMAX = 0.40;   // ロッドの速さ [m/s]
  /* 一日の5そう: 朝=漁船が海へ, 昼=ヨットが帰る, 午後=観光船が海へ, 夕=タグボートが帰る, 夜=ちょうちんの船が海へ */
  const VOY = [{ ship: 0, dir: 1 }, { ship: 1, dir: -1 }, { ship: 2, dir: 1 }, { ship: 3, dir: -1 }, { ship: 2, dir: 1 }];
  const G = { T: 0, state: 'ARRIVE', stT: 0, voyage: 0, ext: 0, vRod: 0, th: 0, thPrev: 0, omPrev: 0, wob: 0, wobV: 0, fly: 0,
    gate: 0, bellT: 0, bellN: 0, latch: 0, fresh: false, auto: false, idle: 0, press: 0, running: false, shake: 0, handA: 0,
    got: [], popT: 9, stick: null, firstOpen: false, miss: 0, fwT: 0, dropT: 0, cargoX: -260, lhT: 0, readyFx: 0 };
  let ships = [], ship = null;
  const shipSprites = {};
  const pointers = new Map();
  const clouds = HB.CLOUD_DEF.map(d => ({ x: d.x }));

  /* 航路: 橋の近くは真ん中の開口部を通り、離れたら右側通行（海へ出る船は右＝+X、帰る船は左＝-X）。
     行き違っても重ならない */
  function lane(z, dir) {
    if (z >= 70) return dir > 0 ? -2.6 + 5.5 * HB.sstep(76, 150, z) : -2.6 - 4.6 * HB.sstep(80, 165, z);
    if (z >= 44) return -2.6 - 0.4 * (70 - z) / 26;
    return -3.0 - Math.pow(44 - z, 1.5) * 0.0615;
  }
  function spawnShip(first) {
    const v = VOY[G.voyage], out = v.dir > 0;
    if (shipSprites[v.ship]) HB.free(shipSprites[v.ship].c);
    const sp = shipSprites[v.ship] = HB.buildShip((setB || setA).P, v.ship);
    const s = { sp: sp, idx: v.ship, dir: v.dir, z: out ? (first ? 30 : 12.4) : 180, v: out ? (first ? 3.2 : 2.6) : 7.5, waitZ: out ? 44 : 93,
      mode: 'approach', t: 0, ph: Math.random() * 6, X: 0, roll: 0, heave: 0, alpha: 1, wake: { pts: [] }, lastWZ: 0, puffT: 0, tooted: false, passed: false, dec: out ? 0.8 : 0.85 };
    s.X = lane(s.z, s.dir); s.lastWZ = s.z;
    ships.push(s); ship = s;
  }
  function shipScreen(s) { const sc = cam.f / s.z; return { sc: sc, cx: s.X * sc, wy: cam.h * sc }; }
  function toot(s, n) {
    const q = shipScreen(s), h = s.sp.def.horn;
    FX.ring(q.cx + h[0] * q.sc, q.wy - h[1] * q.sc, clamp(q.sc / 26, 0.5, 1.6));
    A.horn(s.idx >= 2, n || 1);
    if (s.sp.def.steam) for (let i = 0; i < 3; i++) FX.puff(s.X + h[0], h[1] + 0.3, s.z, [250, 250, 250], 0.45);
  }
  function updShip(s, dt, t) {
    s.t += dt;
    let vT, aUp = 1.0;
    if (s.mode === 'approach') {
      const dist = (s.waitZ - s.z) * s.dir;
      vT = Math.min(s.dir > 0 ? 3.6 : 7.5, Math.sqrt(Math.max(0, 2 * s.dec * dist)) * 0.92);
      if (dist < 0.2) { s.mode = 'wait'; }
    } else if (s.mode === 'wait') vT = 0; else { vT = 4.5; aUp = 0.9; }   // 港の中なので 4.5m/s（約9ノット）まで
    const acc = clamp((vT - s.v) * 3, -s.dec * 1.3, aUp);
    s.v = Math.max(0, s.v + acc * dt); s.z += s.v * s.dir * dt; s.X = lane(s.z, s.dir);
    const calm = 1 + Math.min(1.5, s.v * 0.2);
    s.roll = (0.020 * Math.sin(t * 1.9 + s.ph) + 0.011 * Math.sin(t * 3.13 + s.ph * 2)) * calm;
    s.heave = 0.05 * Math.sin(t * 1.5 + s.ph * 1.7) - 0.03 * acc * s.dir * 0.3;
    s.alpha = s.dir > 0 ? 1 - HB.sstep(190, 320, s.z) : HB.sstep(180, 164, s.z);
    /* 航跡 */
    const pts = s.wake.pts;
    for (let i = pts.length - 1; i >= 0; i--) { pts[i].age += dt; if (pts[i].age > 7) pts.splice(i, 1); }
    if (s.v > 0.3) {   // 先頭の点はいつも船の位置（船と航跡のあいだにすき間を作らない）
      if (!pts.length || Math.abs(s.z - s.lastWZ) > 1.1) { pts.unshift({ X: s.X, Z: s.z, age: 0, w: s.sp.def.hw * 1.7, v: 0, str: 0 }); s.lastWZ = s.z; if (pts.length > 84) pts.pop(); }
      const p0 = pts[0]; p0.X = s.X; p0.Z = s.z; p0.age = 0; p0.v = Math.min(s.v, 5); p0.str = clamp(s.v / 3.5, 0, 1) * s.alpha;
    }
    /* 排気・湯気 */
    const ex = s.sp.def.exhaust;
    if (ex) { s.puffT -= dt * (0.6 + s.v * 0.5); if (s.puffT <= 0 && s.alpha > 0.5) { s.puffT = 0.42; FX.puff(s.X + ex[0], ex[1], s.z, s.sp.def.steam ? [245, 245, 245] : [200, 204, 208], s.sp.def.steam ? 0.55 : 0.28); } }
  }

  function setState(st) { G.state = st; G.stT = 0; G.latch = 0; G.fresh = false; G.auto = false; G.idle = 0; G.miss = 0; }
  const liftable = () => G.state === 'LIFT' || G.state === 'LOWER';
  function pressMachine() {
    G.idle = 0;
    if (liftable()) { G.latch = Math.max(G.latch, 1.7); G.fresh = true; A.click(); }
    else { G.shake = 1; A.tok(); }
  }

  /* ---- 油圧: ポンプの流量でロッドが伸び、三角形の幾何で桁の角度が決まる ---- */
  function updBridge(dt) {
    const dir = G.state === 'LIFT' ? 1 : (G.state === 'LOWER' ? -1 : 0);
    let held = false; pointers.forEach(p => { if (p.machine) held = true; });
    G.latch = Math.max(0, G.latch - dt); if (held && G.fresh) G.latch = Math.max(G.latch, 0.25);
    G.running = dir !== 0 && (G.latch > 0 || G.auto);
    let vT = G.running ? dir * VMAX : 0;
    if (G.running) { const rem = dir > 0 ? BR.stroke - G.ext : G.ext; vT *= clamp(rem / 0.24, 0.10, 1); }   // 終端のクッション
    G.vRod += clamp(vT - G.vRod, -1.3 * dt, 1.3 * dt);
    G.ext += G.vRod * dt;
    if (G.ext >= BR.stroke) { G.ext = BR.stroke; if (G.vRod > 0) G.vRod = 0; if (G.state === 'LIFT') onOpen(); }
    if (G.ext <= 0) { G.ext = 0; if (G.vRod < 0) G.vRod = 0; if (G.state === 'LOWER') onSeat(); }
    const th = BR.angOfExt(G.ext), om = (th - G.thPrev) / dt, al = (om - G.omPrev) / dt;
    G.thPrev = th; G.omPrev = om; G.th = th;
    /* 桁のしなり（先端のゆれ）: 動き出し・止まるときに小さく揺れて収まる */
    const w0 = HB.TAU * 1.25, a = -w0 * w0 * G.wob - 2 * 0.11 * w0 * G.wobV - 0.05 * clamp(al, -2.5, 2.5);
    G.wobV += a * dt; G.wob = clamp(G.wob + G.wobV * dt, -0.012, 0.012);
    G.fly += G.vRod * 9 * dt;
    /* 桁の下から落ちるしずく */
    if (G.vRod > 0.05 && th > 0.03 && th < 0.75) {
      G.dropT -= dt * (1 - th / 0.8) * 16;
      if (G.dropT <= 0) { G.dropT = 1; const lf = BR.leaf[Math.random() < 0.65 ? 0 : 1], x = lerp(lf.lugX, lf.len, Math.random()), p = BR.toScreen(lf, th, x, BR.bot(lf, x)); FX.drop(p[0], p[1]); }
    }
    A.machine(Math.min(1, Math.abs(G.vRod) / VMAX * 1.2 + (G.running ? 0.25 : 0)), Math.abs(G.vRod) / VMAX);
  }
  function onOpen() {
    G.firstOpen = true; setState('PASS'); A.chime(0);
    FX.spark(UI.bx, UI.by, [190, 255, 200], 10, 90);
    ship.mode = 'go'; toot(ship, 2);
  }
  function onSeat() {
    setState('REOPEN'); A.thunk(); G.wobV += 0.05;
    W.addRipple(BR.leaf[0].X + 2, cam.D - 1, 1.2, 2.2); W.addRipple(BR.leaf[1].X - 2, cam.D - 1, 1.2, 2.2);
    const q = shipSprites[VOY[G.voyage].ship];
    G.stick = { t: 0, idx: VOY[G.voyage].ship, sp: q, from: [HB.bx(4.85), HB.by(BR.deckY) - 30] };
  }

  /* ---- 進行 ---- */
  function updGame(dt, t) {
    G.stT += dt; G.popT += dt;
    const st = G.state;
    if (st === 'ARRIVE') {
      Pp.open = true;
      const dist = ship ? (ship.waitZ - ship.z) * ship.dir : 99;
      if (ship && dist < 9 + ship.v * 3 && G.T > 4.5) {   // はじめの数秒は、人が橋を渡るふつうの様子を見せる   // 船が近づいてきたら（止まりきる前から）人を退避させる
        setState('CLEAR'); G.bellN = 5; G.bellT = 0; toot(ship, 1); }
    } else if (st === 'CLEAR') {
      G.bellT -= dt; if (G.bellN > 0 && G.bellT <= 0) { A.bell(); G.bellN--; G.bellT = 0.62; }
      if (Pp.cleared()) G.gate = Math.min(1, G.gate + dt / 1.2);
      if (G.gate >= 1) {
        setState('LIFT'); A.chime(1); G.readyFx = 1;
        pointers.forEach(p => { if (p.machine) { G.fresh = true; G.latch = 0.3; } });   // 押したまま待っていたら、そのまま上がりはじめる
      }
    } else if (st === 'LIFT' || st === 'LOWER') {
      G.idle += dt;
      /* 60秒以内に必ず大きく開く: さわらなくても係員（おてほんの手）がボタンを押す */
      if (st === 'LIFT' && !G.firstOpen && G.T > 38) G.auto = true;
      if (G.idle > 15) G.auto = true;
    } else if (st === 'PASS') {
      const s = ship;
      /* 船の最後尾が橋（z=70）を十分に過ぎてから下ろせる。海へ出る船は船尾、帰る船は船首が見えているので船の長さぶん余裕を見る */
      if (!s.passed && ((s.dir > 0 && s.z > 84) || (s.dir < 0 && s.z < 46))) { s.passed = true; setState('LOWER'); A.chime(1); G.readyFx = 1; }
    } else if (st === 'REOPEN') {
      G.gate = Math.max(0, G.gate - dt / 1.2);
      if (G.stT > 3.4 && !G.stick) {
        if (G.voyage === VOY.length - 1) { setState('FINALE'); G.fwT = 0.3; }
        else { G.voyage++; gotoTod(G.voyage); setState('SHIFT'); }
      }
    } else if (st === 'FINALE') {
      /* 夜のしめくくり: 海峡の花火 */
      G.fwT -= dt;
      if (G.stT < 12.5 && G.fwT <= 0) { const v = HB.view; FX.shell(lerp(-400, 330, Math.random()), lerp(Math.max(v.y0 + 150, -300), -190, Math.random())); G.fwT = 0.55 + Math.random() * 0.6; }
      if (G.stT > 16) { G.voyage = 0; G.got = []; G.popT = 9; gotoTod(0); setState('SHIFT'); }
    } else if (st === 'SHIFT') {
      /* 時間がすすむ（空の色が変わる）あいだは人が橋を渡るだけ。変わりおえてから次の船が来る */
      if ((G.stT > 1 && !build && (!setB || fadeK > 0.55)) || G.stT > 14) { spawnShip(false); setState('ARRIVE'); }
    }
    /* 浮き輪へ飛んでいくごほうび */
    if (G.stick) {
      G.stick.t += dt / 1.3;
      const p = stickPos(G.stick); if (Math.random() < 0.5) FX.spark(p[0], p[1], [255, 240, 170], 1, 26);
      if (G.stick.t >= 1) { G.got.push(G.stick.idx); G.popT = 0; const q = UI.slotPos(G.got.length - 1); FX.spark(q[0], q[1], [255, 240, 170], 14, 80); A.pop(); G.stick = null; }
    }
    /* 橋が閉じて人が渡れるあいだ: 手をつないだふたりからハート */
    const openForPeople = (st === 'ARRIVE' || st === 'SHIFT' || st === 'FINALE' || (st === 'REOPEN' && G.gate <= 0.02));
    Pp.update(dt, openForPeople, st === 'PASS' || st === 'FINALE');
    if (openForPeople && Pp.hearts > 0) {
      Pp.hearts -= dt; const c = Pp.couple();
      if (c && Math.abs(c.X) < BR.waitX + 4 && Math.random() < dt * 5) FX.heart(HB.bx(c.X), HB.by(BR.deckY) - 36);
    }
    if (st === 'REOPEN' && G.stT < dt * 1.5) Pp.hearts = 9;
    /* 手のヒント */
    const wantHand = liftable() && (G.idle > 3.2 || G.auto || G.miss >= 2) && !(G.latch > 0 && !G.auto);
    G.handA = clamp(G.handA + (wantHand ? dt * 3 : -dt * 4), 0, 1);
    G.press += ((G.running || G.shake > 0.5) ? 1 - G.press : -G.press) * Math.min(1, dt * 18);
    G.shake = Math.max(0, G.shake - dt * 5); G.readyFx = Math.max(0, G.readyFx - dt * 1.5);
    for (let i = ships.length - 1; i >= 0; i--) {
      const s = ships[i]; updShip(s, dt, t);
      if ((s.dir > 0 && s.z > 322) || (s.dir < 0 && s.z < 12.3)) ships.splice(i, 1);
    }
    G.cargoX += dt * 4.2; if (G.cargoX > 1500) G.cargoX = -1500;
    for (let i = 0; i < clouds.length; i++) { const d = HB.CLOUD_DEF[i]; clouds[i].x += d.sp * dt * 0.6; if (clouds[i].x > HB.view.x1 + 60) clouds[i].x = HB.view.x0 - d.w - 60; }
  }
  function stickPos(s) {
    const u = HB.ease(clamp(s.t, 0, 1)), to = UI.slotPos(G.got.length);
    return [lerp(s.from[0], to[0], u), lerp(s.from[1], to[1], u) - Math.sin(u * Math.PI) * 60];
  }

  /* ================= 描画 ================= */
  function drawFar(c) {
    blitAB(c, s => s.far);
    for (let i = 0; i < clouds.length; i++) {
      const d = HB.CLOUD_DEF[i];
      c.drawImage(setA.clouds[i].c, clouds[i].x, d.y - d.h, d.w, d.h);
      if (setB) { c.globalAlpha = fadeK; c.drawImage(setB.clouds[i].c, clouds[i].x, d.y - d.h, d.w, d.h); c.globalAlpha = 1; }
    }
  }
  const CARGO_Z = 520;
  function drawCargo(c) {
    const s = setA.cargo, sc = 1.0, wy = cam.f * cam.h / CARGO_Z;
    if (G.cargoX < HB.view.x0 - 220 || G.cargoX > HB.view.x1 + 30) return;
    c.drawImage(s.c, G.cargoX, wy - s.wl * sc, s.w * sc, s.h * sc);
    if (setB) { c.globalAlpha = fadeK; c.drawImage(setB.cargo.c, G.cargoX, wy - s.wl * sc, s.w * sc, s.h * sc); c.globalAlpha = 1; }
  }
  function leafAngles() { return [Math.max(0, G.th + G.wob), Math.max(0, G.th + G.wob * 0.6)]; }
  function drawBridge(c, P, refl, t) {
    const an = leafAngles(), moving = Math.abs(G.vRod) > 0.01;
    blitAB(c, s => s.br.back);
    if (!refl) { HB.drawFlywheel(c, P, -1, G.fly, moving); HB.drawFlywheel(c, P, 1, G.fly, moving); }
    for (let i = 0; i < 2; i++) { HB.drawLeaf(c, setA.leaf[i], i, an[i], 'back'); if (setB) HB.drawLeaf(c, setB.leaf[i], i, an[i], 'back', fadeK); }
    if (!refl) Pp.draw(c, P, t);
    for (let i = 0; i < 2; i++) { HB.drawLeaf(c, setA.leaf[i], i, an[i], 'front'); if (setB) HB.drawLeaf(c, setB.leaf[i], i, an[i], 'front', fadeK); HB.drawCylinder(c, P, i, an[i]); }
    blitAB(c, s => s.br.front);
    const blink = (G.state === 'CLEAR' || G.state === 'LIFT' || G.state === 'PASS' || G.state === 'LOWER') ? t : 0;
    HB.drawGate(c, P, -1, G.gate, blink); HB.drawGate(c, P, 1, G.gate, blink);
    HB.drawBeacon(c, P, -1, t, moving); HB.drawBeacon(c, P, 1, t, moving);
    const green = G.ext >= BR.stroke - 0.001;
    HB.drawSignal(c, P, -1, green); HB.drawSignal(c, P, 1, green);
  }
  function drawShipFull(c, s, P, refl, t) {
    const q = shipScreen(s), hw = s.sp.def.hw;
    if (!refl) {   // 水に落ちる船のかげ
      c.fillStyle = css(HB.mix(P.waterNear, [0, 0, 0], 0.4), 0.42 * s.alpha);
      c.beginPath(); c.ellipse(q.cx, q.wy + 0.12 * q.sc, (hw + 0.5) * q.sc, Math.max(1, 0.34 * q.sc * (cam.h / s.z) * 3), 0, 0, HB.TAU); c.fill();
    }
    HB.drawShip(c, s.sp, s.X, s.z, s.roll, s.heave, s.alpha);
    if (!refl) {
      /* 水ぎわの白い泡・船首の波 */
      const foam = HB.mix(P.shade([255, 255, 255], 0.95), P.glint, 0.3), k = clamp(s.v / 3, 0, 1);
      c.fillStyle = css(foam, (0.4 + 0.35 * k) * s.alpha);
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) / 2, w = (0.5 + 0.2 * Math.sin(t * 3 + i * 1.7)) * q.sc * (1 + k * 0.4);
        c.beginPath(); c.ellipse(q.cx + u * hw * 0.92 * q.sc, q.wy + 0.02 * q.sc, w, Math.max(0.8, 0.07 * q.sc), 0, 0, HB.TAU); c.fill();
      }
    }
  }
  function draw(t) {
    const P = Pc, v = HB.view;
    if (ships.length > 1) ships.sort((a, b) => b.z - a.z);   // 遠い船から描く
    /* --- 水に映る景色を先に組み立てる（上下反転）--- */
    const r = W.reflBegin();
    W.reflFlip(HB.FAR_WL); drawFar(r); FX.drawFireworks(r);
    W.reflFlip(cam.f * cam.h / CARGO_Z); drawCargo(r);
    W.reflFlip(HB.BACK_WL); blitAB(r, s => s.town);
    for (let i = 0; i < ships.length; i++) { const s = ships[i]; if (s.z > cam.D) { W.reflFlip(cam.f * cam.h / s.z); drawShipFull(r, s, P, true, t); } }
    W.reflFlip(cam.yw); drawBridge(r, P, true, t);
    for (let i = 0; i < ships.length; i++) { const s = ships[i]; if (s.z <= cam.D) { W.reflFlip(cam.f * cam.h / s.z); drawShipFull(r, s, P, true, t); } }

    /* --- 本番 --- */
    HB.setDesign(ctx);
    drawFar(ctx); FX.drawFireworks(ctx);
    const gl = [{ tex: setA.glint, a: setB ? 1 - fadeK : 1 }]; if (setB) gl.push({ tex: setB.glint, a: fadeK });
    W.draw(ctx, P, t, gl);
    HB.drawBankWet(ctx, P);
    for (let i = 0; i < ships.length; i++) W.drawWake(ctx, P, ships[i].wake);
    W.drawRipples(ctx, P);
    drawCargo(ctx);
    blitAB(ctx, s => s.town);
    if (P.lights > 0.3) {   // 灯台の灯り（ゆっくり明滅）
      for (let i = 0; i < 2; i++) { const p = HB.lighthousePos(i), a = Math.pow(Math.max(0, Math.sin(t * (i ? 1.3 : 1.6) + i * 2)), 3); HB.glow(ctx, p[0], p[1], 7 + 26 * a, i ? [140, 255, 170] : [255, 110, 90], P.lights * (0.3 + 0.7 * a)); }
    }
    for (let i = 0; i < ships.length; i++) if (ships[i].z > cam.D) drawShipFull(ctx, ships[i], P, false, t);
    FX.drawPuffs(ctx, P, cam.D, 1e9);
    drawBridge(ctx, P, false, t);
    for (let i = 0; i < ships.length; i++) if (ships[i].z <= cam.D) drawShipFull(ctx, ships[i], P, false, t);
    FX.drawPuffs(ctx, P, 0, cam.D);
    FX.drawDrops(ctx, P);
    FX.drawGulls(ctx, P);

    /* --- 手前: 操作盤・ボタン・ごほうび --- */
    blitAB(ctx, s => s.console);
    UI.drawMimic(ctx, P, G.th, G.state, t);
    const mode = G.state === 'LIFT' ? 'up' : (G.state === 'LOWER' ? 'down' : 'off');
    UI.drawButton(ctx, P, mode, G.press, t, liftable() && !G.running);
    if (G.readyFx > 0) { ctx.strokeStyle = css([255, 255, 255], G.readyFx * 0.8); ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(UI.bx, UI.by, UI.R + 20 + (1 - G.readyFx) * 90, 0, HB.TAU); ctx.stroke(); }
    UI.drawSlots(ctx, P, G.got, shipSprites, t, G.popT);
    if (G.stick && G.stick.sp) {
      const p = stickPos(G.stick), sp = G.stick.sp, sc = lerp(9, 4.4, clamp(G.stick.t, 0, 1));
      ctx.save(); ctx.translate(p[0], p[1] + 14); ctx.scale(sc, sc); ctx.drawImage(sp.c, sp.xmin, -sp.ymax, sp.wm, sp.hm); ctx.restore();
    }
    FX.drawOverlay(ctx, P, t);
    UI.drawHand(ctx, P, t, G.auto && liftable(), G.handA);
  }

  /* ================= 入力 ================= */
  function toDesign(e) { const r = canvas.getBoundingClientRect(), v = HB.view; return [v.x0 + (e.clientX - r.left) / v.scale, v.y0 + (e.clientY - r.top) / v.scale]; }
  function hitShip(x, y) {
    for (let i = ships.length - 1; i >= 0; i--) { const s = ships[i], q = shipScreen(s), d = s.sp.def; if (s.alpha > 0.5 && Math.abs(x - q.cx) < (d.hw + 0.7) * q.sc && y > q.wy - (d.top + 0.3) * q.sc && y < q.wy + 0.6 * q.sc) return s; }
    return null;
  }
  const inBridge = (x, y) => Math.abs(x) < 450 && y > -345 && y < cam.yw - 3;
  function onDown(e) {
    e.preventDefault(); A.unlock();
    const p = toDesign(e), x = p[0], y = p[1], rec = { machine: false, water: false, x: x, y: y };
    pointers.set(e.pointerId, rec);
    let s;
    if (UI.inButton(x, y)) { rec.machine = true; pressMachine(); }
    else if ((s = hitShip(x, y))) { if (!s.tootT || G.T - s.tootT > 0.9) { s.tootT = G.T; toot(s, 1); } if (liftable()) G.miss++; }
    else if (liftable() && inBridge(x, y)) { rec.machine = true; pressMachine(); }
    else if (y > HB.FAR_WL + 6) { rec.water = true; W.addRippleAt(x, y, 1); A.plip(); if (liftable()) G.miss++; }
    else { FX.gull(x, y); A.gull(); if (liftable()) G.miss++; }
  }
  function onMove(e) {
    const rec = pointers.get(e.pointerId); if (!rec) return; e.preventDefault();
    const p = toDesign(e);
    if (rec.water && Math.hypot(p[0] - rec.x, p[1] - rec.y) > 30 && p[1] > HB.FAR_WL + 6 && !UI.inButton(p[0], p[1])) { rec.x = p[0]; rec.y = p[1]; W.addRippleAt(p[0], p[1], 0.8); }
  }
  function onUp(e) { pointers.delete(e.pointerId); }
  /* iPad の Safari は「指をはなした」ときにしか音を開けないので、ここでも開ける */
  function onRelease(e) { onUp(e); A.unlock(); }
  canvas.addEventListener('pointerdown', onDown, { passive: false });
  canvas.addEventListener('pointermove', onMove, { passive: false });
  canvas.addEventListener('pointerup', onRelease); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('pointerout', onUp);
  document.addEventListener('touchend', () => A.unlock(), { passive: true });
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
  window.addEventListener('blur', () => pointers.clear());

  /* ================= ループ ================= */
  let last = 0, fAcc = 0, fN = 0, qDrops = 0, started = false, rzT = 0;
  function setup(keep) {
    HB.layout(canvas); W.init(); UI.layout(); FX.init();
    const tod = keep && setA ? (setB ? setB.tod : setA.tod) : G.voyage;
    freeSet(setA); freeSet(setB); setB = null; build = null; fadeK = 0; pendingTod = -1;
    setA = buildNow(tod); Pc = setA.P;
    const edge = Math.max(-HB.view.x0, HB.view.x1) / cam.S;
    if (!keep) Pp.reset(edge); else Pp.edge = edge;
    ships.forEach(s => { HB.free(s.sp.c); s.sp = shipSprites[s.idx] = HB.buildShip(setA.P, s.idx); });
  }
  let cAcc = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    let dt = (ts - last) / 1000; last = ts;
    if (!(dt > 0) || dt > 0.5) dt = 1 / 60;
    dt = Math.min(dt, 1 / 20);
    const c0 = performance.now();
    step(dt);
    draw(G.T);
    /* 描画が重い端末では解像度を一段さげる（最大2回）。
       低電力モードの30fps制限と区別するため、1コマの計算時間も見る */
    if (!DBG && G.T > 3 && !build && !setB) {
      fAcc += dt; cAcc += performance.now() - c0; fN++;
      if (fN >= 120) {
        const avg = fAcc / fN, cpu = cAcc / fN; fAcc = 0; cAcc = 0; fN = 0;
        if (qDrops < 2 && (cpu > 13 || (avg > 0.022 && cpu > 8))) { qDrops++; HB.quality *= 0.7; setup(true); }
      }
    } else { fAcc = 0; cAcc = 0; fN = 0; }
  }
  function step(dt) {
    G.T += dt;
    updateSets(dt);
    updGame(dt, G.T);
    updBridge(dt);
    W.updateRipples(dt); FX.update(dt, G.T);
    A.update(Pc.lights > 0.7);
  }
  function start() {
    const v0 = parseInt(qs.get('voyage') || '0', 10) || 0;
    G.voyage = clamp(v0, 0, VOY.length - 1);
    setup(false);
    for (let i = 0; i < G.voyage; i++) { G.got.push(VOY[i].ship); if (!shipSprites[VOY[i].ship]) shipSprites[VOY[i].ship] = HB.buildShip(Pc, VOY[i].ship); }
    spawnShip(true);
    started = true;
    requestAnimationFrame(ts => { last = ts; requestAnimationFrame(frame); });
  }
  window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (started) setup(true); }, 220); });
  window.addEventListener('orientationchange', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (started) setup(true); }, 350); });
  start();

  /* 動作確認用（画面には何も出さない） */
  if (DBG) HB.dbg = { G: G, ships: ships, step: step, draw: () => draw(G.T), press: () => { G.latch = 99; G.fresh = true; }, release: () => { G.latch = 0; },
    run: (sec, hold) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { if (hold && liftable()) { G.latch = 1; G.fresh = true; } step(1 / 60); } draw(G.T); return G.state + ' ext=' + G.ext.toFixed(2) + ' T=' + G.T.toFixed(1); },
    tod: n => { gotoTod(n); }, state: () => G.state };
})();
