/* はねばし — ゲーム進行・油圧の動き・入力・画面の合成 */
(function () {
  'use strict';
  const HB = window.HB, W = HB.water, cam = HB.cam, BR = HB.BR, UI = HB.ui, FX = HB.fx, Pp = HB.people, A = HB.audio, V3 = HB.v3;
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
      () => { s.clouds = HB.buildClouds(P); s.cargo = HB.buildCargo(P); }, () => { s.glint = W.buildGlint(P); }, () => { s.console = UI.buildConsole(P); s.console3 = UI.buildConsole(P, true); }] };
  }
  function buildNow(tod) { const b = planSet(tod); b.steps.forEach(f => f()); return b.set; }
  function freeSet(s) {
    if (!s) return;
    [s.far, s.town, s.br && s.br.back, s.br && s.br.front, s.console, s.console3].forEach(L => L && HB.free(L.c));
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
  /* 一日の5そう: 朝=漁船が漁から帰る, 昼=ヨットが帰る, 午後=観光船が海へ, 夕=タグボートが帰る, 夜=ちょうちんの船が海へ。
     同じ「橋が開いて閉じる」を、そうごとにちがう立場から見る（plan: 場面ごとの視点）
       quay=岸壁（操作する人） ship=船の上（前を見る） shipback=船の上（うしろを見る） girl=女の子のうしろ ped=向こう岸で待つ人たち */
  const VOY = [
    { ship: 4, dir: -1, story: true, plan: { arrive: 'quay', open: 'ship', close: 'girl' } },
    { ship: 1, dir: -1, plan: { arrive: 'ship', open: 'ship', close: 'shipback' } },
    { ship: 2, dir: 1, plan: { arrive: 'quay', clear: 'ped', open: 'ped', close: 'ped' } },
    { ship: 3, dir: -1, plan: { arrive: 'quay', open: 'ship', close: 'quay' } },
    { ship: 2, dir: 1, plan: { arrive: 'quay', open: 'quay', close: 'quay' } }
  ];
  const G = { T: 0, state: 'ARRIVE', stT: 0, voyage: 0, ext: 0, vRod: 0, th: 0, thPrev: 0, omPrev: 0, wob: 0, wobV: 0, fly: 0,
    gate: 0, bellT: 0, bellN: 0, latch: 0, fresh: false, auto: false, idle: 0, press: 0, running: false, shake: 0, handA: 0,
    got: [], popT: 9, stick: null, firstOpen: false, miss: 0, fwT: 0, dropT: 0, cargoX: -260, lhT: 0, readyFx: 0, turned: false, moved: false, homeT: 0 };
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
    /* はじめの船は、水路の奥（はじめから見える所）からやって来る */
    const s = { sp: sp, idx: v.ship, dir: v.dir, z: out ? (first ? 30 : 12.4) : (first ? 158 : 180), v: out ? (first ? 3.2 : 2.6) : (first ? 5.5 : 7.5), waitZ: out ? 44 : 93,
      mode: 'approach', t: 0, ph: Math.random() * 6, X: 0, roll: 0, heave: 0, alpha: 1, wake: { pts: [] }, lastWZ: 0, puffT: 0, tooted: false, passed: false, dec: out ? 0.8 : 0.85 };
    s.X = lane(s.z, s.dir); s.lastWZ = s.z;
    ships.push(s); ship = s; G.turned = false;
    /* 物語: 黄色い帽子の女の子が橋を渡ろうとやって来る。向こう岸ではおばあちゃんが待っている */
    if (v.story) { Pp.addStory(-Math.min(Pp.edge - 1, 33), 27.4); Pp.star = 5; G.homeT = 0; s.hello = G.T + 2.2; }   // 遠くの船が「ポー」と知らせる
    r3Prefetch();
  }
  function shipScreen(s) { const sc = cam.f / s.z; return { sc: sc, cx: s.X * sc, wy: cam.h * sc }; }
  function toot(s, n) {
    const h = s.sp.def.horn;
    if (VW.mode === 'quay') { const q = shipScreen(s); FX.ring(q.cx + h[0] * q.sc, q.wy - h[1] * q.sc, clamp(q.sc / 26, 0.5, 1.6)); }
    else if (s === VW.camShip) FX.ring(0, HB.view.y0 + 90, 1.6);
    else { const p = toUI(s.X + h[0], h[1], s.z); if (p) FX.ring(p[0], p[1], clamp(p[2] / 26, 0.5, 1.6)); }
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

  function setState(st) { G.state = st; G.stT = 0; G.latch = 0; G.fresh = false; G.auto = false; G.idle = 0; G.miss = 0; G.moved = false; }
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
    if (dir !== 0 && Math.abs(G.vRod) > 0.02) G.moved = true;
    const keep = dir !== 0 && G.moved && VW.mode !== 'quay';   // 視点が変わったあとは、最後まで動きつづける
    if (keep) G.idle = 0;
    G.running = dir !== 0 && (G.latch > 0 || G.auto || keep);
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
    if (VW.mode === 'quay' && G.vRod > 0.05 && th > 0.03 && th < 0.75) {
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
    V3.addRipple(BR.leaf[0].X + 2, V3.ZF - 0.8, 1.6); V3.addRipple(BR.leaf[1].X - 2, V3.ZF - 0.8, 1.6);
    const q = shipSprites[VOY[G.voyage].ship];
    const from = (VW.mode === 'quay' ? null : toUI(4.85, BR.deckY + 1.5, 70)) || [HB.bx(4.85), HB.by(BR.deckY) - 30];
    G.stick = { t: 0, idx: VOY[G.voyage].ship, sp: q, from: [from[0], from[1]] };
  }

  /* ---- 進行 ---- */
  function updGame(dt, t) {
    G.stT += dt; G.popT += dt;
    const st = G.state;
    if (ship && ship.hello && G.T > ship.hello) { ship.hello = 0; toot(ship, 1); }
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
      if (st === 'LIFT' && !G.firstOpen && G.T > 27) G.auto = true;
      if (st === 'LIFT' && G.th > 0.035) G.turned = true;   // 橋が上がりはじめた（ここで視点が変わる）
      if (G.idle > 15) G.auto = true;
    } else if (st === 'PASS') {
      const s = ship;
      /* 船の最後尾が橋（z=70）を十分に過ぎてから下ろせる。海へ出る船は船尾、帰る船は船首が見えているので船の長さぶん余裕を見る */
      if (!s.passed && ((s.dir > 0 && s.z > 84) || (s.dir < 0 && s.z < 46))) { s.passed = true; setState('LOWER'); A.chime(1); G.readyFx = 1; }
    } else if (st === 'REOPEN') {
      G.gate = Math.max(0, G.gate - dt / 1.2);
      /* 物語: 遮断機が上がったら、待っていた女の子が向こう岸のおばあちゃんのところへ。着くまで見とどける */
      let hold = false;
      if (VOY[G.voyage].story && Pp.girl) {
        if (G.gate <= 0.02) Pp.goGirl = true;
        if (Pp.girl.script === 'home') G.homeT += dt;
        hold = G.homeT < 1.6 && G.stT < 40;
        if (Pp.girl.script === 'hug' && Pp.hug < dt * 1.5) { Pp.star = 3; A.chime(0); }
      }
      const linger = VOY[G.voyage].plan.close !== 'quay' ? 6.5 : 3.4;   // 橋のたもとの視点では、人が渡りはじめるまで見る
      if (G.stT > linger && !G.stick && !hold) {
        if (G.voyage === VOY.length - 1) { setState('FINALE'); G.fwT = 0.3; }
        else { G.voyage++; gotoTod(G.voyage); setState('SHIFT'); r3Prefetch(); }
      }
    } else if (st === 'FINALE') {
      /* 夜のしめくくり: 海峡の花火 */
      G.fwT -= dt;
      if (G.stT < 12.5 && G.fwT <= 0) { const v = HB.view; FX.shell(lerp(-400, 330, Math.random()), lerp(Math.max(v.y0 + 150, -300), -190, Math.random())); G.fwT = 0.55 + Math.random() * 0.6; }
      if (G.stT > 16) { G.voyage = 0; G.got = []; G.popT = 9; gotoTod(0); setState('SHIFT'); r3Prefetch(); }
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
      Pp.hearts -= dt; const hugging = Pp.girl && Pp.girl.script === 'hug', c = hugging ? Pp.girl : Pp.couple();
      if (c && (hugging || Math.abs(c.X) < BR.waitX + 4) && Math.random() < dt * (hugging ? 8 : 5)) {
        if (VW.mode === 'quay') FX.heart(HB.bx(c.X), HB.by(BR.deckY) - 36);
        else { const p = toUI(c.X, BR.deckY + c.a.h * 1.25, c.lz); if (p) FX.heart(p[0], p[1]); }
      }
    }
    Pp.star = Math.max(0, Pp.star - dt * 0.4);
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
  function drawQuay(t) {
    const P = Pc;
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

  }

  /* ================= 3Dの視点（船の上・橋のたもと）================= */
  const VW = { mode: 'quay', irisT: 1, snap: null, camShip: null, gx: 0, cam: { x: 0, y: 5, z: 0, yaw: 0, f: 760, h: 5 }, force: null };
  const F3 = 760;   // 3Dの視点の焦点距離（設計px）
  /* 船ごとの目の位置（船の中心から: 右, 高さ, 前） */
  const EYE = { 0: [0, 3.4, -2.2], 1: [-0.9, 2.85, -3.4], 2: [0, 5.8, 2.0], 3: [0, 4.5, -0.8], 4: [0, 3.4, -2.2] };
  const EYEB = { 0: [0, 3.2, -3.4], 1: [0.5, 2.7, -3.0], 2: [0, 5.6, -6.0], 3: [0, 4.4, -3.2], 4: [0, 3.2, -3.4] };
  const PED = { x: 26.2, y: HB.BANK.Y + 1.3, z: 50, yaw: -0.70 };
  function camFor(mode, o) {
    const s = VW.camShip || ship;
    if ((mode === 'ship' || mode === 'shipback') && s) {
      const d = s.dir, e = (mode === 'ship' ? EYE : EYEB)[s.idx];
      o.x = s.X + d * e[0]; o.y = e[1] + s.heave * 0.6; o.z = s.z + d * e[2]; o.h = e[1];
      o.yaw = (mode === 'ship') === (d > 0) ? 0 : Math.PI;
      if (mode === 'shipback') o.z = d < 0 ? Math.max(30, o.z) : Math.min(110, o.z);   // 遠ざかりすぎない
    } else if (mode === 'girl') { o.x = VW.gx; o.y = BR.deckY + 1.1; o.z = 70.0; o.yaw = Math.PI / 2; o.h = o.y; }
    else { o.x = PED.x; o.y = PED.y; o.z = PED.z; o.yaw = PED.yaw; o.h = PED.y; }
    o.f = F3; return o;
  }
  function wantView() {
    if (VW.force) return VW.force;
    const pl = VOY[G.voyage].plan, st = G.state;
    let m = 'quay';
    if (st === 'ARRIVE') m = pl.arrive;
    else if (st === 'CLEAR') m = pl.clear || pl.arrive;
    else if (st === 'LIFT') m = G.turned ? pl.open : (pl.clear || pl.arrive);
    else if (st === 'PASS') m = pl.open;
    else if (st === 'LOWER' || st === 'REOPEN') m = pl.close;
    if (m === 'girl' && !Pp.girl) m = 'quay';
    if ((m === 'ship' || m === 'shipback') && !ship) m = 'quay';
    return m;
  }
  /* 視点を変える: いまの画面を写しておき、新しい視点を丸くひろげて見せる */
  function updView(dt) {
    const m = wantView();
    if (m !== VW.mode && VW.irisT >= 1) {
      const v = HB.view;
      if (!VW.snap || VW.snap.width !== v.cw || VW.snap.height !== v.ch) { if (VW.snap) HB.free(VW.snap); VW.snap = HB.mk(v.cw, v.ch); }
      const sc = VW.snap.getContext('2d'); sc.setTransform(1, 0, 0, 1, 0, 0); sc.drawImage(canvas, 0, 0);
      VW.mode = m; VW.irisT = 0;
      VW.camShip = (m === 'ship' || m === 'shipback') ? ship : null;
      if (m === 'girl' && Pp.girl) VW.gx = Pp.girl.X - 3.4;
      A.whoosh && A.whoosh();
    }
    if (VW.irisT < 1) { VW.irisT = Math.min(1, VW.irisT + dt / 1.1); if (VW.irisT >= 1 && VW.snap) { HB.free(VW.snap); VW.snap = null; } }
    if (VW.mode === 'girl' && Pp.girl) VW.gx += (Pp.girl.X - 3.4 - VW.gx) * Math.min(1, dt * 2.0);
  }
  /* 3D用の作りおき（時間帯ごと）: 空と遠景・木・横から見た船 */
  const R3 = { tod: -1, back: {}, trees: null, side: {}, todo: [], wait: 0 };
  function r3Free() {
    for (const k in R3.back) HB.free(R3.back[k].c);
    if (R3.trees) R3.trees.forEach(t => HB.free(t.c));
    for (const k in R3.side) HB.free(R3.side[k].c);
    R3.back = {}; R3.trees = null; R3.side = {};
  }
  function r3Set() { return setB || setA; }
  function r3Sync() { const s = r3Set(); if (s.tod !== R3.tod) { r3Free(); R3.tod = s.tod; } return s; }
  function r3Back(yaw) { const k = yaw.toFixed(3); r3Sync(); return R3.back[k] || (R3.back[k] = V3.buildBack(r3Set().P, yaw, F3)); }
  function r3Trees() { r3Sync(); return R3.trees || (R3.trees = V3.buildTrees(r3Set().P)); }
  function r3Side(idx) { r3Sync(); return R3.side[idx] || (R3.side[idx] = HB.buildShipSide(r3Set().P, idx)); }
  /* このそうで使う視点の絵を、前もって1枚ずつ作っておく（入ったときの引っかかりを防ぐ） */
  function r3Prefetch() {
    const v = VOY[G.voyage], pl = v.plan, ms = [pl.arrive, pl.clear, pl.open, pl.close];
    R3.todo.length = 0;
    if (ms.every(m => !m || m === 'quay')) return;
    R3.todo.push(() => r3Trees());
    ms.forEach(m => {
      if (!m || m === 'quay') return;
      const yaw = m === 'girl' ? Math.PI / 2 : (m === 'ped' ? PED.yaw : ((m === 'ship') === (v.dir > 0) ? 0 : Math.PI));
      R3.todo.push(() => r3Back(yaw));
      if (m === 'girl' || m === 'ped') R3.todo.push(() => r3Side(v.ship));
    });
  }
  function r3Step() {
    if (build || !R3.todo.length) return;
    if (R3.wait > 0) { R3.wait--; return; }
    R3.todo.shift()(); R3.wait = 3;
  }
  /* 3Dの点 → 操作盤と同じ設計座標（ハート・波紋の輪など） */
  const TP = [0, 0, 0];
  function toUI(X, Y, Z) {
    if (VW.mode === 'quay') { const sc = cam.f / Z; return [X * sc, (cam.h - Y) * sc, sc]; }
    const c = camFor(VW.mode, VW.cam); V3.setCam(c.x, c.y, c.z, c.yaw, c.f);
    const q = V3.proj(X, Y, Z, TP); if (!q) return null;
    return [q[0], q[1] - V3.frame.y0 + HB.view.y0, q[2]];
  }
  /* 3Dの中の船: 前後から見るときは岸壁用の絵、横から見るときは横向きの絵 */
  function drawShip3D(c, s, refl) {
    if (s === VW.camShip) return;
    const C = V3.cam, q = V3.proj(s.X, 0, s.z, TP); if (!q || s.alpha < 0.02) return;
    const k = q[2], x0 = q[0], y0 = q[1], dx = s.X - C.x, dz = s.z - C.z, lat = Math.abs(dx) / Math.hypot(dx, dz);
    let sp = s.sp, sx = 1;
    if (lat > 0.45) { sp = r3Side(s.idx); sx = Math.max(0.5, lat) * (-s.dir * C.s < 0 ? -1 : 1); }
    const hw = sp.def.hw * Math.abs(sx), top = sp.def.top;
    c.save();
    if (!refl) {   // 水に落ちる船のかげ
      c.fillStyle = css(HB.mix(Pc.waterNear, [0, 0, 0], 0.4), 0.36 * s.alpha);
      c.beginPath(); c.ellipse(x0, y0 + 0.1 * k, (hw + 0.4) * k, Math.max(1, 0.5 * k * C.y * k / C.f), 0, 0, HB.TAU); c.fill();
    }
    c.beginPath();
    if (refl) c.rect(x0 - (hw + 3) * k, y0 - 0.03 * k, (hw + 3) * 2 * k, (top + 3) * k);
    else c.rect(x0 - (hw + 3) * k, y0 - (top + 3) * k, (hw + 3) * 2 * k, (top + 3) * k + 0.03 * k);
    c.clip();
    c.translate(x0, y0); c.scale(k * sx, refl ? -k : k); c.translate(0, -s.heave); c.rotate(s.roll);
    c.globalAlpha = s.alpha * (refl ? 0.9 : 1);
    c.drawImage(sp.c, sp.xmin, -sp.ymax, sp.wm, sp.hm);
    c.restore();
    if (!refl) {   // 水ぎわの白い泡
      const foam = HB.mix(Pc.shade([255, 255, 255], 0.95), Pc.glint, 0.3), kk = clamp(s.v / 3, 0, 1);
      c.fillStyle = css(foam, (0.35 + 0.35 * kk) * s.alpha);
      for (let i = 0; i < 5; i++) { const u = (i - 2) / 2, w = (0.5 + 0.2 * Math.sin(G.T * 3 + i * 1.7)) * k * (1 + kk * 0.4); c.beginPath(); c.ellipse(x0 + u * hw * 0.92 * k, y0 + 0.02 * k, w, Math.max(0.8, 0.07 * k), 0, 0, HB.TAU); c.fill(); }
    }
  }
  /* 3Dの中の人: 橋の床（deckY）に立つ。橋に沿って見るときは正面・うしろ姿 */
  function drawPerson3D(c, p) {
    const C = V3.cam, q = V3.proj(p.X, BR.deckY, p.lz, TP); if (!q) return;
    const d = V3.depth(p.X, p.lz), near = VW.mode === 'girl' ? 2.6 : 1.6;   // 目の前に来た人は描かない（大きく画面をふさぐので）
    if (d < near && !p.story) return;
    const k = q[2] / cam.S, a = p.story ? 1 : clamp((d - near) / 0.5, 0, 1);
    c.save(); c.translate(q[0], q[1]); c.scale(k, k); c.globalAlpha = a;
    if (Math.abs(C.s) < 0.5) { const d0 = p.dir; p.dir = C.c >= 0 ? d0 : -d0; Pp.drawOne(c, Pc, p, 0, 0.6, G.T, 'side', 0); p.dir = d0; }
    else Pp.drawOne(c, Pc, p, 0, 0.6, G.T, 'fb', p.dir * C.s < 0);
    if (p === Pp.girl) Pp.drawStar(c, p, 0, 0.6, G.T);
    c.restore();
  }
  /* うしろを見るときの、自分の船の船尾（手すり） */
  function drawStern(c, s) {
    const d = s.dir, P = Pc;
    const toW = (lx, ly, lz) => [s.X + d * lx, ly + s.heave * 0.6, s.z + d * lz];
    const hw = Math.min(1.9, s.sp.def.hw), y0 = s.idx === 3 ? 2.2 : (s.idx === 2 ? 4.0 : 1.25), zb = (s.idx === 2 ? -9.6 : (s.idx === 3 ? -7.2 : -5.6));
    const pts = [[-hw, y0, zb + 2.4], [-hw * 0.8, y0, zb + 0.5], [0, y0, zb], [hw * 0.8, y0, zb + 0.5], [hw, y0, zb + 2.4]];
    c.fillStyle = css(P.shade(HB.hex(s.idx === 3 ? '#7a6a58' : '#f1efe8'), 0.85)); c.beginPath();
    const fl = []; pts.forEach(p => { const w = toW(p[0], p[1], p[2]); fl.push(w[0], w[1], w[2]); }); V3.poly(c, fl); c.fill();
    c.fillStyle = css(P.shade(HB.hex('#e6ecf0'), 0.8));
    for (let i = 0; i < pts.length - 1; i++) {
      const a0 = toW(pts[i][0], pts[i][1] + 0.85, pts[i][2]), b0 = toW(pts[i + 1][0], pts[i + 1][1] + 0.85, pts[i + 1][2]);
      c.beginPath(); V3.beam(c, a0[0], a0[1], a0[2], b0[0], b0[1], b0[2], 0.05); c.fill();
      const p0 = toW(pts[i][0], pts[i][1], pts[i][2]); c.beginPath(); V3.beam(c, p0[0], p0[1], p0[2], a0[0], a0[1], a0[2], 0.04); c.fill();
    }
    /* 船尾の旗 */
    const fp = toW(0, y0 + 0.4, zb + 0.2), ft = toW(0, y0 + 2.2, zb + 0.2);
    c.fillStyle = css(P.shade(HB.hex('#eeeeea'), 0.8)); c.beginPath(); V3.beam(c, fp[0], fp[1], fp[2], ft[0], ft[1], ft[2], 0.04); c.fill();
    const fw = Math.sin(G.T * 4) * 0.08, f1 = toW(0.05, y0 + 2.2, zb + 0.2), f2 = toW(0.9, y0 + 2.1 + fw, zb + 0.1), f3 = toW(0.9, y0 + 1.6 + fw, zb + 0.1), f4 = toW(0.05, y0 + 1.65, zb + 0.2);
    c.fillStyle = css(P.shade(HB.hex('#e8483a'), 0.95)); c.beginPath(); V3.poly(c, [f1[0], f1[1], f1[2], f2[0], f2[1], f2[2], f3[0], f3[1], f3[2], f4[0], f4[1], f4[2]]); c.fill();
  }
  const S3 = { P: null, t: 0, set: null, back: null, trees: null, glint: null, cloudX: [], th: null, gate: 0, blink: 0, moving: false, green: false,
    ships: ships, people: null, drawShip: drawShip3D, drawPerson: drawPerson3D, puffs: FX.puffs };
  function draw3D(t, mode) {
    const c = camFor(mode, VW.cam), set = r3Sync();
    V3.prepare(c.f, c.h); V3.setCam(c.x, c.y, c.z, c.yaw, c.f);
    S3.P = Pc; S3.t = t; S3.set = set; S3.back = r3Back(c.yaw); S3.trees = r3Trees();
    S3.glint = glints();
    for (let i = 0; i < clouds.length; i++) S3.cloudX[i] = clouds[i].x;
    S3.th = leafAngles(); S3.gate = G.gate; S3.moving = Math.abs(G.vRod) > 0.01; S3.green = G.ext >= BR.stroke - 0.001;
    S3.blink = (G.state === 'CLEAR' || G.state === 'LIFT' || G.state === 'PASS' || G.state === 'LOWER') ? t : 0;
    S3.people = Pp.list; S3.ships = ships;
    V3.draw(ctx, S3);
    const s = VW.camShip;
    if (s && mode === 'ship') {
      const d = s.dir, toW = (lx, ly, lz) => [s.X + d * lx, ly + s.heave * 0.6 + lx * s.roll * 0.6, s.z + d * lz];
      HB.drawDeck(ctx, Pc, s.idx, t, toW, V3);
    } else if (s && mode === 'shipback') drawStern(ctx, s);
  }
  function glints() { const gl = [{ tex: setA.glint, a: setB ? 1 - fadeK : 1 }]; if (setB) gl.push({ tex: setB.glint, a: fadeK }); return gl; }

  function draw(t) {
    if (VW.mode === 'quay') drawQuay(t); else draw3D(t, VW.mode);
    /* 視点の切りかえ: 前の画面を、ひろがる丸の外に残す */
    if (VW.irisT < 1 && VW.snap) {
      const v = HB.view, u = HB.ease(VW.irisT), cx = v.cw / 2, cy = v.ch * 0.5, R = Math.hypot(v.cw, v.ch) * 0.55 * u;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath(); ctx.rect(0, 0, v.cw, v.ch); ctx.arc(cx, cy, R, 0, HB.TAU, true); ctx.clip('evenodd');
      ctx.drawImage(VW.snap, 0, 0);
      ctx.restore();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = css([255, 255, 255], 0.85 * (1 - u * 0.5)); ctx.lineWidth = 7 * v.px; ctx.beginPath(); ctx.arc(cx, cy, R, 0, HB.TAU); ctx.stroke();
      ctx.restore();
    }
    drawUI(t);
  }

  function drawUI(t) {
    /* --- 手前: 操作盤・ボタン・ごほうび --- */
    const P = Pc, q3 = VW.mode !== 'quay';
    HB.setDesign(ctx);
    if (q3) FX.drawGulls(ctx, P);
    blitAB(ctx, s => q3 ? s.console3 : s.console);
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
    else if (VW.mode !== 'quay') {   // 3Dの視点: 空や橋のあたりを押しても橋を動かせる。水面は波紋
      const y3 = y - HB.view.y0 + V3.frame.y0, g = y3 > 4 ? V3.ground(x, y3) : null;
      if (liftable() && !g) { rec.machine = true; pressMachine(); }
      else if (g) { rec.water = true; V3.addRipple(g[0], g[1], 1); A.plip(); }
      else { FX.gull(x, y); A.gull(); }
    }
    else if ((s = hitShip(x, y))) { if (!s.tootT || G.T - s.tootT > 0.9) { s.tootT = G.T; toot(s, 1); } if (liftable()) G.miss++; }
    else if (liftable() && inBridge(x, y)) { rec.machine = true; pressMachine(); }
    else if (y > HB.FAR_WL + 6) { rec.water = true; W.addRippleAt(x, y, 1); A.plip(); if (liftable()) G.miss++; }
    else { FX.gull(x, y); A.gull(); if (liftable()) G.miss++; }
  }
  function onMove(e) {
    const rec = pointers.get(e.pointerId); if (!rec) return; e.preventDefault();
    const p = toDesign(e);
    if (rec.water && Math.hypot(p[0] - rec.x, p[1] - rec.y) > 30 && !UI.inButton(p[0], p[1])) {
      if (VW.mode !== 'quay') { const g = V3.ground(p[0], p[1] - HB.view.y0 + V3.frame.y0); if (g) { rec.x = p[0]; rec.y = p[1]; V3.addRipple(g[0], g[1], 0.8); } }
      else if (p[1] > HB.FAR_WL + 6) { rec.x = p[0]; rec.y = p[1]; W.addRippleAt(p[0], p[1], 0.8); }
    }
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
    HB.layout(canvas); W.init(); UI.layout(); FX.init(); V3.layout(); V3.invalidate(); r3Free(); R3.tod = -1; R3.todo.length = 0;
    const tod = keep && setA ? (setB ? setB.tod : setA.tod) : G.voyage;
    freeSet(setA); freeSet(setB); setB = null; build = null; fadeK = 0; pendingTod = -1;
    setA = buildNow(tod); Pc = setA.P;
    const edge = Math.max(-HB.view.x0, HB.view.x1) / cam.S;
    if (!keep) Pp.reset(edge); else Pp.edge = edge;
    ships.forEach(s => { HB.free(s.sp.c); s.sp = shipSprites[s.idx] = HB.buildShip(setA.P, s.idx); });
    if (ship) r3Prefetch();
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
    W.updateRipples(dt); V3.updateRipples(dt); FX.update(dt, G.T);
    updView(dt); r3Step();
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
    tod: n => { gotoTod(n); }, state: () => G.state, view: m => { VW.force = m || null; }, iris: () => VW.irisT, mode: () => VW.mode, VW: VW, Pp: Pp };
})();
