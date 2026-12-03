/* f05 ゆきが つもる — 本体: 起動・進行・天気・入力・描画ループ
   毎フレームの描画は: 空 → 遠景 → 地面 → 家や木(奥から) → 雪片。どれも Canvas 2D の転送と少数の図形だけ */
(function () {
  'use strict';
  const S = window.S,
    L = S.L,
    G = S.Grid,
    F = S.Flakes;
  const { clamp, lerp, sstep } = S;
  const q = new URLSearchParams(location.search);
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d', { alpha: false });

  // ---- 画面 ------------------------------------------------------------
  const view = { sc: 1, ox: 0, oy: 0, cssX: 0, cssY: 0, cssK: 1, quality: 1, keepW: 0 };
  // keepW を渡すと、いまの絵(論理幅 keepW)を作り直さずに画面へ収める(縦持ちにした時など)
  function measure(keepW) {
    const cw = Math.max(200, window.innerWidth),
      ch = Math.max(150, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let contentW = cw,
      contentH = ch;
    if (keepW) {
      const a = keepW / 1000;
      if (cw / ch > a) contentW = ch * a;
      else contentH = cw / a;
    } else if (cw / ch > 2.0) contentW = ch * 2.0;
    else if (cw / ch < 1.25) contentH = cw / 1.25;
    let px = dpr * view.quality;
    const maxPx = 4.3e6;
    if (cw * ch * px * px > maxPx) px = Math.sqrt(maxPx / (cw * ch));
    const pw = Math.round(cw * px),
      ph = Math.round(ch * px);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
    view.sc = (contentH * px) / 1000;
    view.ox = ((cw - contentW) / 2) * px;
    view.oy = ((ch - contentH) / 2) * px;
    view.cssX = (cw - contentW) / 2;
    view.cssY = (ch - contentH) / 2;
    view.cssK = 1000 / contentH;
    return Math.round((1000 * contentW) / contentH);
  }

  // ---- 状態 ------------------------------------------------------------
  let layers = [],
    far = null,
    ground = null,
    houseLy = null,
    drawables = [];
  let clouds = null,
    sunOv = null,
    thumb = null;
  const st = {
    booted: false,
    T: 0, // この回の経過秒
    snowT: -1, // 雪が降りはじめてからの秒
    phase: 'intro', // intro → snow → finale → reset
    overcast: 0,
    snowI: 0,
    sun: 0,
    finT: 0,
    resetT: 0,
    resetStage: 0,
    white: 0,
    touched: false,
    idle: 0,
    stampAcc: 0,
    progress: 0,
    progT: 0,
    settleN: 0,
    settleT: 0,
    houseT: 0,
    houseD: 0,
    houseCover: 0,
    stake: { d: 0, cap: 0, cover: 0, lit: 0 },
    fence: { d: [], cap: [], cover: [], lit: 0 },
    sparks: [],
    ripples: [],
    frame: 0,
    A: 0, // 降雪時計(秒)。場所ごとの積もり方はこれで決まる
    dusk: 0, // 雪雲と夕方の暗さ(窓のあかりが目立つ)
    cam: { k: 0, mode: 'wide', t: 0, done: false }, // k: 0=いつもの景色 1=家の窓の近景
    sinceClose: 0,
    pathLv: 0,
    endThumb: null,
  };
  const pointers = new Map(); // id → {x,y,down,t}
  const fingers = []; // 今フレーム有効な指

  // ---- 起動(少しずつ描いて固まらせない) -----------------------------------
  let bootSteps = [],
    bootI = 0;
  function planBoot() {
    S.W = measure();
    const sc = view.sc;
    layers = [];
    drawables = [];
    bootSteps = [];
    bootI = 0;
    const W = S.W;
    bootSteps.push(() => {
      S.makeBrushes();
      F.makeSprite();
      clouds = S.makeClouds();
    });
    bootSteps.push(() => {
      far = new S.Layer({
        name: 'far',
        bbox: { x: 0, y: 0, w: W, h: 474 },
        scale: sc * 0.64,
        levels: ['snowB'],
        region: S.R.FAR,
        paint: (c, m) => S.paintFar(c, m === 'autumn' ? 'autumn' : 'snow'),
      });
      far.paintAutumn();
    });
    bootSteps.push(() => far.paintLevel('snowB'));
    const gs = Math.min(sc, Math.sqrt(2.7e6 / (W * 556)));
    bootSteps.push(() => {
      ground = new S.Layer({
        name: 'ground',
        bbox: { x: 0, y: 444, w: W, h: 556 },
        scale: gs,
        lvScale: { snowC: gs * 0.5 },
        levels: ['snowB', 'snowC'],
        paint: (c, m) => S.paintGround(c, m),
      });
      ground.paintAutumn();
    });
    bootSteps.push(() => ground.paintLevel('snowB'));
    bootSteps.push(() => ground.paintLevel('snowC'));
    bootSteps.push(() => {
      houseLy = new S.Layer({
        name: 'house',
        bbox: S.House.bbox(),
        z: 30,
        scale: sc,
        levels: ['snowB'],
        paint: (c, m) => S.House.paint(c, m),
        obj: { house: true },
        region: S.R.ROOF,
      });
      houseLy.paintAutumn();
      houseLy.paintLevel('snowB');
      drawables.push({ z: 30, kind: 'house', ly: houseLy });
    });
    const addSprite = (o, lvK) => {
      const ly = new S.Layer({
        name: o.name,
        bbox: o.bbox,
        z: o.z,
        scale: sc,
        lvScale: { snowB: sc * lvK, snowC: sc * lvK },
        levels: o.levels,
        paint: o.paint,
        obj: o,
        region: S.R.TREE,
      });
      ly.paintAutumn();
      for (const lv of o.levels) ly.paintLevel(lv);
      ly.v = 0;
      drawables.push({ z: o.z, kind: 'sprite', ly });
      return ly;
    };
    for (const c of L.conifers) bootSteps.push(() => addSprite(S.Trees.conifer(c), 1));
    bootSteps.push(() => addSprite(S.Trees.persimmon(), 1));
    for (const d of L.susuki) bootSteps.push(() => addSprite(S.Trees.susuki(d), 0.62));
    bootSteps.push(() => {
      if (S.Close) S.Close.build(sc * 0.8);
    });
    bootSteps.push(() => {
      layers = [far, ground];
      for (const d of drawables) layers.push(d.ly);
      // 小物
      drawables.push({ z: L.stake.z, kind: 'stake' });
      L.fence.forEach((f, i) => {
        drawables.push({ z: f.z, kind: 'post', i });
        if (i < L.fence.length - 1) drawables.push({ z: f.z + 0.01, kind: 'bay', i });
      });
      drawables.sort((a, b) => b.z - a.z);
      st.fence.d = L.fence.map(() => 0);
      st.fence.cap = L.fence.map(() => 0);
      st.fence.cover = L.fence.map(() => 0);
      G.init();
      G.setObjs(
        layers
          .filter((ly) => ly.obj)
          .map((ly) => ({ region: ly.region, x: ly.bbox.x, y: ly.bbox.y, w: ly.bbox.w, h: ly.obj.house ? ly.bbox.h * 0.62 : ly.bbox.h }))
      );
      // 晴れた日の影(フィナーレ用、雪の上の青い影)
      const m = S.mk(W * 0.25, 250);
      m.ctx.scale(0.25, 0.25);
      S.drawShadows(m.ctx, { props: true, stakeH: L.stake.h - S.DMAX, fenceH: 0.4 });
      m.ctx.setTransform(1, 0, 0, 1, 0, 0);
      m.ctx.globalCompositeOperation = 'source-in';
      m.ctx.fillStyle = 'rgb(104,136,196)';
      m.ctx.fillRect(0, 0, m.w, m.h);
      sunOv = S.blurCanvas(m.c, 2.2);
      // 雪の前の景色を小さな写真に
      resetRound();
      const tw = 520,
        th = Math.round((520 * 1000) / W);
      const tm = S.mk(tw, th);
      render(tm.ctx, tw / W, 0, 0, true);
      thumb = tm.c;
      applyCarry();
      st.booted = true;
      window.__ready = true;
    });
  }

  function resetRound() {
    st.T = 0;
    st.snowT = -1;
    st.phase = 'intro';
    st.overcast = 0;
    st.snowI = 0;
    st.sun = 0;
    st.finT = 0;
    st.touched = false;
    st.idle = 0;
    st.stampAcc = 0;
    st.progress = 0;
    st.settleN = 0;
    st.houseT = 0;
    st.houseD = 0;
    st.houseCover = 0;
    st.houseV = 0;
    st.houseVb = 0;
    st.A = 0;
    st.dusk = 0;
    st.cam.k = 0;
    st.cam.mode = 'wide';
    st.cam.t = 0;
    st.cam.done = false;
    st.sinceClose = 0;
    st.pathLv = 0;
    st.endThumb = null;
    F.closeMode = false;
    if (S.Plow) S.Plow.reset();
    if (S.Close) S.Close.reset();
    st.sparks.length = 0;
    st.ripples.length = 0;
    G.reset();
    F.clear();
    for (const ly of layers) {
      ly.oy = 0;
      ly.v = 0;
    }
    st.stake.d = st.stake.cap = st.stake.cover = 0;
    for (let i = 0; i < st.fence.d.length; i++) st.fence.d[i] = st.fence.cap[i] = st.fence.cover[i] = 0;
  }

  // ---- 入力 ------------------------------------------------------------
  function toLogical(e) {
    return [(e.clientX - view.cssX) * view.cssK, (e.clientY - view.cssY) * view.cssK];
  }
  function restartHit(x, y) {
    if (st.phase !== 'finale' || st.finT < 10.2) return false;
    const bx = S.W - 92,
      by = 1000 - 92;
    return Math.hypot(x - bx, y - by) < 74;
  }
  function onDown(e) {
    e.preventDefault();
    if (S.Audio) S.Audio.unlock();
    if (!st.booted) return;
    const p = toLogical(e);
    if (restartHit(p[0], p[1])) {
      beginReset();
      return;
    }
    // 除雪車(クラクション)や家の子(手をふる)にさわった
    if (S.Plow && (st.phase === 'plow' || st.phase === 'finale') && st.cam.k < 0.01 && S.Plow.tap(p[0], p[1])) {
      st.ripples.push({ x: p[0], y: p[1], t: 0 });
      st.idle = 0;
      return;
    }
    pointers.set(e.pointerId, { x: p[0], y: p[1], down: true, t: 0, hold: 0 });
    st.ripples.push({ x: p[0], y: p[1], t: 0 });
    if (!st.touched && st.phase !== 'reset') {
      st.touched = true;
    }
    st.idle = 0;
    try {
      cv.setPointerCapture(e.pointerId);
    } catch (err) {}
  }
  function onMove(e) {
    const o = pointers.get(e.pointerId);
    if (!o) return;
    e.preventDefault();
    const p = toLogical(e);
    o.x = p[0];
    o.y = p[1];
    st.idle = 0;
  }
  function onUp(e) {
    const o = pointers.get(e.pointerId);
    if (S.Audio) S.Audio.unlock();
    if (!o) return;
    o.down = false;
    o.t = 0; // 指を離しても、しばらくは雪が降りつづく
  }
  cv.addEventListener('pointerdown', onDown, { passive: false });
  cv.addEventListener('pointermove', onMove, { passive: false });
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('lostpointercapture', onUp);
  for (const ev of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }

  // ---- 進行 ------------------------------------------------------------
  function beginReset() {
    if (st.phase === 'reset') return;
    st.phase = 'reset';
    st.resetT = 0;
    st.resetStage = 0;
    pointers.clear();
    if (S.Audio) S.Audio.cue('reset');
  }

  const pk = new Float32Array(40);
  const A_CLOSE = 33; // 近景へ切りかえる時の降雪時計
  const V_PLOW = 6.5; // 小道がこれだけ埋まると除雪車が来る
  function update(dt) {
    st.T += dt;
    st.frame++;
    const A = S.Audio;
    const Pl = S.Plow,
      Cl = S.Close;

    // リセット(まっ白 → 描き直し → もどる)
    if (st.phase === 'reset') {
      st.resetT += dt;
      if (st.resetStage === 0) {
        st.white = clamp(st.resetT / 0.8, 0, 1);
        if (st.resetT > 0.9) {
          st.resetStage = 1;
          st.resetI = 0;
        }
      } else if (st.resetStage === 1) {
        // 1フレームに1枚ずつ晩秋の絵へ描き直す
        if (st.resetI < layers.length) layers[st.resetI++].paintAutumn();
        else {
          resetRound();
          st.phase = 'reset';
          st.resetStage = 2;
          st.resetT = 0;
        }
      } else {
        st.white = 1 - clamp(st.resetT / 1.2, 0, 1);
        if (st.resetT > 1.2) {
          st.white = 0;
          st.phase = 'intro';
          st.T = 0;
        }
      }
      return;
    }

    // 指
    fingers.length = 0;
    pointers.forEach((o, id) => {
      o.t += dt;
      if (o.down) o.hold += dt;
      const life = o.down ? 1 : 1 - o.t / 0.9;
      if (life <= 0) {
        pointers.delete(id);
        return;
      }
      o.life = life;
      fingers.push(o);
    });
    if (fingers.length === 0) st.idle += dt;
    const wide = st.cam.k < 0.5; // いつもの景色を見ているか
    const scapeFingers = wide ? fingers : [];

    // 雪は自動で降りはじめる(約6秒後)。触ればすぐ
    if (st.phase === 'intro' && (st.T > 5.5 || st.touched)) {
      st.phase = 'snow';
      st.snowT = st.touched ? 1.6 : 0;
    }
    const falling = st.phase === 'snow' || st.phase === 'plow' || st.phase === 'finale';
    if (falling) st.snowT += dt;

    // 降雪時計: 降りはじめて少ししてから進む。触っている間は少し速く
    if ((st.phase === 'snow' && st.snowT > 2.6) || st.phase === 'plow') {
      st.A += dt * (1 + (st.phase === 'snow' ? 0.55 * Math.min(1, scapeFingers.length) : 0));
    }
    G.setClock(st.A);

    // 近景(家の窓)への切りかえ
    const cam = st.cam;
    if (st.phase === 'snow' && !cam.done && cam.mode === 'wide' && st.A >= A_CLOSE) {
      cam.mode = 'in';
      cam.t = 0;
      if (Cl) Cl.enter();
      if (A) A.cue('close');
    }
    if (cam.mode !== 'wide') {
      cam.t += dt;
      if (cam.mode === 'in') {
        cam.k = S.smooth(cam.t / 1.7);
        if (cam.t >= 1.7) {
          cam.mode = 'hold';
          cam.t = 0;
        }
      } else if (cam.mode === 'hold') {
        cam.k = 1;
        if (cam.t >= 10) {
          cam.mode = 'out';
          cam.t = 0;
          if (A) A.cue('wide');
        }
      } else if (cam.mode === 'out') {
        cam.k = 1 - S.smooth(cam.t / 1.7);
        if (cam.t >= 1.7) {
          cam.mode = 'wide';
          cam.k = 0;
          cam.done = true;
          st.sinceClose = 0;
        }
      }
    }
    F.closeMode = cam.k > 0.5;
    if (cam.done) st.sinceClose += dt;
    if (Cl && cam.k > 0) Cl.update(dt, st, cam.k > 0.5 ? fingers : []);

    // 天気
    let ocT = 0,
      siT = 0,
      sunT = 0,
      duT = 0;
    if (st.phase === 'snow') {
      ocT = 1;
      siT = st.snowT > 2.2 ? 0.3 + 0.7 * sstep(4, 70, st.snowT) : 0;
      duT = cam.mode !== 'wide' || cam.done ? 1 : 0;
    } else if (st.phase === 'plow') {
      ocT = 1;
      // 除雪車が進むにつれ、雪は小降りに
      siT = 0.62 - 0.4 * (Pl ? Pl.prog() : 0);
      duT = 1;
    } else if (st.phase === 'finale') {
      st.finT += dt;
      ocT = st.finT < 2.2 ? 1 : 0;
      siT = st.finT < 1.6 ? 0.2 : 0.04;
      sunT = st.finT > 2.4 ? 1 : 0;
    }
    st.overcast += clamp(ocT - st.overcast, -dt / 5, dt / 4.5);
    st.snowI += clamp(siT - st.snowI, -dt / 3.5, dt / 5);
    st.sun += clamp(sunT - st.sun, -dt / 2, dt / 4.6);
    st.dusk += clamp(duT - st.dusk, -dt / 3, dt / 7);
    F.wind = Math.sin(st.T * 0.21) * 0.5 + Math.sin(st.T * 0.083 + 1.3) * 0.4;

    // 積もる: 指の下(いつもの景色を見ている時)
    if (st.phase === 'snow' || st.phase === 'plow') {
      for (const f of scapeFingers) {
        const amt = 1.05 * dt * f.life;
        if (f.y > S.skyline(f.x) - 10) G.addBump(f.x, f.y, amt, 112);
        else {
          // 空を触ったら、その真下の景色に
          const top = S.skyline(f.x);
          for (const k of [0.12, 0.42, 0.78]) G.addBump(f.x, lerp(top, 1000, k), amt * 0.55, 150);
        }
      }
    }

    // 着地の白い点(除雪車が来たら、もう写さない: 道の切り口を消さないため)
    if (st.phase === 'snow' && st.snowT > 2.6) {
      const n = G.pickMany((110 + 190 * st.snowI) * 4.2, dt, pk);
      for (let i = 0; i < n; i++) S.land(layers, pk[i * 2], pk[i * 2 + 1]);
      for (const f of scapeFingers) {
        let m = Math.random() < 260 * dt * f.life - ((260 * dt * f.life) | 0) ? 1 : 0;
        m += (260 * dt * f.life) | 0;
        m = Math.min(m, 8);
        while (m-- > 0) {
          const x = f.x + gauss() * 100;
          let y;
          const top = S.skyline(x);
          if (f.y > top - 10) y = f.y + gauss() * 88;
          else y = lerp(top, 1000, Math.pow(Math.random(), 1.6));
          if (x < 0 || x > S.W || y < top - 8 || y > 1000) continue;
          S.land(layers, x, y);
        }
      }
    }
    if (st.frame % 3 === 0) {
      S.flushLands(layers);
      if (Pl) Pl.flush();
    }

    // 雪片
    let target = falling && st.snowT > 1.2 ? 60 + 500 * st.snowI + (st.snowI < 0.05 && st.phase === 'snow' ? 30 : 0) : 0;
    if (falling) target += Math.min(2, fingers.length) * 150;
    F.update(dt, st.T, target * view.flakeK, falling ? fingers : [], null);

    // 小道が埋まったら、除雪車
    st.progT += dt;
    if (st.progT > 0.4) {
      st.progT = 0;
      let s0 = 0;
      for (let r = 0; r < 6; r++) s0 += G.rb[r];
      st.progress = s0 / (6 * S.VEND);
      st.pathLv = G.level(S.R.PATH);
      if (st.phase === 'snow' && cam.done && cam.mode === 'wide' && Pl && ((st.sinceClose > 5 && st.pathLv >= V_PLOW) || st.A > 110)) {
        st.phase = 'plow';
        st.settleN = 0;
        st.settleT = 0;
        Pl.begin(ground, st);
        if (A) A.cue('plow');
      }
    }
    // 小道が埋まる終盤: 地面を少しずつ深い雪の絵へなじませる(道が雪で見えなくなってから除雪車が来るように)
    if (st.phase === 'snow' && st.A > 56) {
      st.lateT = (st.lateT || 0) + dt;
      if (st.lateT > 0.25) {
        st.lateT = 0;
        ground.settle('snowC', 0.05 * sstep(56, 66, st.A));
      }
    }
    // 除雪車が来る前に、景色を雪の絵へなじませる(数回に分けて)
    if (st.phase === 'plow' && st.settleN < 12) {
      st.settleT += dt;
      if (st.settleT > 0.1) {
        st.settleT = 0;
        st.settleN++;
        for (const ly of layers) ly.settle(ly.lv.snowC ? 'snowC' : 'snowB', 0.24);
      }
    }
    if (st.phase === 'plow' && Pl) {
      Pl.update(dt, st, scapeFingers);
      if (Pl.done()) {
        st.phase = 'finale';
        st.finT = 0;
        if (A) A.cue('finale');
      }
    }
    if (st.phase === 'finale' && Pl) Pl.update(dt, st, fingers);
    // 終わりの写真(晴れきったところで撮る)
    if (st.phase === 'finale' && !st.endThumb && st.finT > 7.6) st.endThumb = snapshot();

    // 家・木・小物の埋まり具合と雪の厚み
    const kk = 1 - Math.pow(0.02, dt); // なめらかに追従
    for (const d of drawables) {
      if (d.kind === 'sprite') {
        const o = d.ly.obj;
        const v = G.sample(o.baseX, Math.min(990, o.baseY - 6));
        d.ly.v += (v - d.ly.v) * kk;
        d.ly.oy = (S.depthOf(d.ly.v) * S.F) / o.z;
      } else if (d.kind === 'house') {
        const p0 = L.houseP(3, 6, -5),
          p1 = L.houseP(3, 6, 0),
          p2 = L.houseP(3, 6, 5),
          pb = L.houseP(5, 0, -8);
        const RF = S.R.ROOF;
        const vr = (G.atR(RF, p0[0], p0[1]) + G.atR(RF, p1[0], p1[1]) + G.atR(RF, p2[0], p2[1])) / 3;
        const vb = (G.sample(pb[0], pb[1] + 14) + G.sample(pb[0] - 150, pb[1]) + G.sample(pb[0] + 200, pb[1] - 10)) / 3;
        st.houseV += (vr - st.houseV) * kk;
        st.houseVb += (vb - st.houseVb) * kk;
        // 屋根の雪: 触らなければ約0.9m、たくさん積もらせると2m をこえる
        st.houseT = 2.3 * Math.pow(clamp((st.houseV - 1.3) / (S.VMAX - 1.3), 0, 1), 0.9);
        st.houseD = S.depthOf(st.houseVb);
        st.houseCover = sstep(0.9, 2.2, st.houseVb);
        d.ly.oy = (st.houseD * S.F) / S.House.zRef();
      }
    }
    {
      const b = S.P(L.stake.x, 0, L.stake.z);
      const v = G.sample(b[0], b[1] - 4);
      st.stake.v = (st.stake.v || 0) + (v - (st.stake.v || 0)) * kk;
      st.stake.d = S.depthOf(st.stake.v);
      st.stake.cap = sstep(0.5, 9, st.stake.v);
      st.stake.cover = sstep(0.9, 2.2, st.stake.v);
      st.stake.lit = st.sun;
      st.fence.lit = st.sun;
      st.fence.v = st.fence.v || L.fence.map(() => 0);
      L.fence.forEach((f, i) => {
        const p = S.P(f.x, 0, f.z);
        const vv = G.sample(p[0], Math.min(990, p[1] - 4));
        st.fence.v[i] += (vv - st.fence.v[i]) * kk;
        st.fence.d[i] = S.depthOf(st.fence.v[i]);
        st.fence.cap[i] = sstep(0.5, 9, st.fence.v[i]);
        st.fence.cover[i] = sstep(0.9, 2.2, st.fence.v[i]);
      });
    }

    // きらめき(晴れたあと)
    if (st.sun > 0.5) {
      if (st.sparks.length < 46 && Math.random() < dt * 22) {
        const x = Math.random() * S.W,
          y = lerp(470, 1000, Math.pow(Math.random(), 0.8));
        st.sparks.push({ x, y, t: 0, life: 0.5 + Math.random() * 0.9, s: (0.5 + Math.random()) * clamp(34 / S.zAt(y), 0.35, 2.2) });
      }
      for (const f of fingers) {
        if (Math.random() < dt * 30) st.sparks.push({ x: f.x + gauss() * 70, y: f.y + gauss() * 50, t: 0, life: 0.4 + Math.random() * 0.6, s: 1 + Math.random() * 1.6 });
      }
    }
    for (let i = st.sparks.length - 1; i >= 0; i--) {
      const s = st.sparks[i];
      s.t += dt;
      if (s.t > s.life) st.sparks.splice(i, 1);
    }
    for (let i = st.ripples.length - 1; i >= 0; i--) {
      st.ripples[i].t += dt;
      if (st.ripples[i].t > 0.7) st.ripples.splice(i, 1);
    }

    if (A) A.tick(dt, st, fingers);
  }
  // いまの景色を小さな写真に(雪片や案内は写さない)
  function snapshot() {
    const tw = 520,
      th = Math.round((520 * 1000) / S.W);
    const tm = S.mk(tw, th);
    render(tm.ctx, tw / S.W, 0, 0, true);
    return tm.c;
  }
  function gauss() {
    return (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.87;
  }

  // ---- 描画 ------------------------------------------------------------
  const SKY_A = [
    [96, 150, 212],
    [160, 196, 230],
    [226, 230, 222],
  ];
  const SKY_O = [
    [126, 135, 148],
    [168, 175, 186],
    [204, 209, 216],
  ];
  const SKY_F = [
    [84, 146, 212],
    [158, 200, 236],
    [246, 233, 214],
  ];
  function mixSky(i, wA, wO, wF) {
    return S.rgb(
      SKY_A[i][0] * wA + SKY_O[i][0] * wO + SKY_F[i][0] * wF,
      SKY_A[i][1] * wA + SKY_O[i][1] * wO + SKY_F[i][1] * wF,
      SKY_A[i][2] * wA + SKY_O[i][2] * wO + SKY_F[i][2] * wF
    );
  }

  // 景色だけ(雪片・案内はのせない)
  function drawScene(c, sc, ox, oy) {
    const W = S.W;
    c.setTransform(sc, 0, 0, sc, ox, oy);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    const wO = st.overcast * (1 - st.sun),
      wF = st.sun,
      wA = Math.max(0, 1 - wO - wF);

    // 空
    let g = c.createLinearGradient(0, 0, 0, 470);
    g.addColorStop(0, mixSky(0, wA, wO, wF));
    g.addColorStop(0.55, mixSky(1, wA, wO, wF));
    g.addColorStop(1, mixSky(2, wA, wO, wF));
    c.fillStyle = g;
    c.fillRect(0, 0, W, 480);
    if (wF > 0.01) {
      // 低い冬の日
      const sx = W * 0.5 - 520,
        sy = 150;
      g = c.createRadialGradient(sx, sy, 10, sx, sy, 560);
      g.addColorStop(0, 'rgba(255,250,232,' + 0.95 * wF + ')');
      g.addColorStop(0.08, 'rgba(255,244,214,' + 0.6 * wF + ')');
      g.addColorStop(0.4, 'rgba(255,236,200,' + 0.2 * wF + ')');
      g.addColorStop(1, 'rgba(255,236,200,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, W, 480);
    }
    // 雲
    if (clouds) {
      const fa = wA + wF * 0.75;
      if (fa > 0.01) {
        c.globalAlpha = fa;
        const dx = ((st.T * 3) % W) - W;
        c.drawImage(clouds.fair, dx, 0, W, 430);
        c.drawImage(clouds.fair, dx + W, 0, W, 430);
      }
      if (wO > 0.01) {
        c.globalAlpha = wO;
        const dw = Math.max(W, 1500);
        const dx = -((st.T * 9) % dw);
        c.drawImage(clouds.deck, dx, -8, dw + 1, 486);
        c.drawImage(clouds.deck, dx + dw, -8, dw + 1, 486);
      }
      c.globalAlpha = 1;
    }
    // 遠景
    c.drawImage(far.work.c, 0, 0, W, 474);
    // 降る雪のかすみ(遠くほど白くかすむ)
    const hz = (0.12 + 0.5 * st.snowI) * wO;
    if (hz > 0.01) {
      g = c.createLinearGradient(0, 100, 0, 470);
      g.addColorStop(0, 'rgba(208,214,222,0)');
      g.addColorStop(0.4, 'rgba(208,214,222,' + hz * 0.5 + ')');
      g.addColorStop(1, 'rgba(214,220,228,' + hz + ')');
      c.fillStyle = g;
      c.fillRect(0, 100, W, 372);
    }
    // 地面
    c.drawImage(ground.work.c, 0, 444, W, 556);
    if (hz > 0.01) {
      g = c.createLinearGradient(0, 452, 0, 600);
      g.addColorStop(0, 'rgba(214,220,228,' + hz * 0.85 + ')');
      g.addColorStop(1, 'rgba(214,220,228,0)');
      c.fillStyle = g;
      c.fillRect(0, 446, W, 156);
    }
    // 晴れた日の青い影と、あたたかい光
    if (wF > 0.01 && sunOv) {
      c.globalAlpha = wF * 0.5;
      c.drawImage(sunOv, 0, 0, W, 1000);
      c.globalAlpha = 1;
      g = c.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, 'rgba(255,238,206,' + 0.16 * wF + ')');
      g.addColorStop(0.7, 'rgba(255,238,206,0)');
      c.fillStyle = g;
      c.fillRect(0, 446, W, 554);
    }

    // 家・木・小物(奥から)。除雪車と家の子は、その奥行きの所に
    const Pl = S.Plow;
    let keyP = -1,
      keyK = -1;
    if (Pl && (st.phase === 'plow' || st.phase === 'finale')) {
      keyP = Pl.drawKey();
      keyK = Pl.kidKey();
    }
    const movers = (zz) => {
      while ((keyP >= 0 && keyP > zz) || (keyK >= 0 && keyK > zz)) {
        if (keyP >= keyK) {
          Pl.drawPlow(c, st);
          Pl.drawSpray(c);
          keyP = -1;
        } else {
          Pl.drawKid(c, st);
          keyK = -1;
        }
      }
    };
    for (let i = 0; i < drawables.length; i++) {
      const d = drawables[i];
      movers(d.z);
      if (d.kind === 'sprite') {
        const ly = d.ly,
          b = ly.bbox,
          o = ly.obj;
        if (ly.oy > 0.3) {
          c.save();
          c.beginPath();
          c.rect(b.x - 2, b.y - 2, b.w + 4, o.baseY - b.y + 3.5);
          c.clip();
          c.drawImage(ly.work.c, b.x, b.y + ly.oy, b.w, b.h);
          c.restore();
        } else c.drawImage(ly.work.c, b.x, b.y, b.w, b.h);
        S.Props.mound(c, o.baseX, o.baseY + 2, o.baseR * (3.2 + 2.2 * clamp(ly.oy / 40, 0, 1)), sstep(0.9, 2.2, ly.v));
      } else if (d.kind === 'house') {
        const ly = d.ly,
          b = ly.bbox;
        const bl = S.House.baseLine();
        c.save();
        c.beginPath();
        c.moveTo(b.x - 4, bl[0][1]);
        c.lineTo(bl[0][0], bl[0][1] + 1.5);
        c.lineTo(bl[1][0], bl[1][1] + 1.5);
        c.lineTo(bl[2][0], bl[2][1] + 1.5);
        c.lineTo(b.x + b.w + 4, bl[2][1]);
        c.lineTo(b.x + b.w + 4, b.y - 80);
        c.lineTo(b.x - 4, b.y - 80);
        c.closePath();
        c.clip();
        c.drawImage(ly.work.c, b.x, b.y + ly.oy, b.w, b.h);
        // 障子のあかり(くもると灯り、夕方にはしっかり)
        const glow = clamp(wO * 0.6 + st.dusk * 0.45, 0, 1);
        if (glow > 0.02) {
          c.fillStyle = 'rgba(255,196,110,' + glow * 0.6 + ')';
          for (const pq of S.House.glowPolys()) {
            c.beginPath();
            c.moveTo(pq[0][0], pq[0][1] + ly.oy);
            for (let k = 1; k < 4; k++) c.lineTo(pq[k][0], pq[k][1] + ly.oy);
            c.closePath();
            c.fill();
          }
        }
        S.House.drawSnow(c, st.houseT, ly.oy, st.sun);
        c.restore();
        S.House.drawBase(c, st.houseD, st.houseCover);
      } else if (d.kind === 'stake') S.Props.stake(c, st.stake);
      else if (d.kind === 'post') S.Props.fencePost(c, d.i, st.fence);
      else if (d.kind === 'bay') S.Props.fenceBay(c, d.i, st.fence);
    }
    movers(-1);

    // くもりの日のうす暗さ(雪雲が厚くなると、夕方のように)
    if (wO > 0.01) {
      c.fillStyle = 'rgba(78,90,112,' + 0.17 * wO + ')';
      c.fillRect(0, 0, W, 1000);
      const du = st.dusk * wO;
      if (du > 0.01) {
        c.fillStyle = 'rgba(44,56,92,' + 0.17 * du + ')';
        c.fillRect(0, 0, W, 1000);
      }
      const veil = 0.07 * st.snowI * wO;
      if (veil > 0.004) {
        c.fillStyle = 'rgba(236,240,246,' + veil + ')';
        c.fillRect(0, 0, W, 1000);
      }
      // 窓からもれる光(暗さの上にのせる)
      const gl = st.dusk * wO;
      if (gl > 0.02 && houseLy) {
        c.globalCompositeOperation = 'lighter';
        const oy = houseLy.oy;
        for (const pq of S.House.glowPolys()) {
          const x = (pq[0][0] + pq[2][0]) / 2,
            y = (pq[0][1] + pq[2][1]) / 2 + oy;
          const rr = Math.max(14, Math.abs(pq[1][0] - pq[0][0]) * 1.3);
          const g2 = c.createRadialGradient(x, y, rr * 0.15, x, y, rr);
          g2.addColorStop(0, 'rgba(255,170,80,' + 0.3 * gl + ')');
          g2.addColorStop(1, 'rgba(255,150,60,0)');
          c.fillStyle = g2;
          c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
        }
        c.globalCompositeOperation = 'source-over';
      }
    }
  }

  // 近景へ切りかえる時の注目点(いつもの景色の中の、家の窓)
  function camFocusWide() {
    const p = L.houseP(0, 3.4, -L.house.wl);
    return [p[0], p[1] + (houseLy ? houseLy.oy : 0)];
  }
  function render(c, sc, ox, oy, forThumb) {
    const W = S.W;
    if (forThumb) {
      drawScene(c, sc, ox, oy);
      return;
    }
    const k = st.cam.k;
    let fw = null,
      fc = null;
    if (k > 0.001) {
      fw = camFocusWide();
      fc = S.Close ? S.Close.focus() : fw;
    }
    // いつもの景色の家の大きさ → 近景の大きさ(1m=108px)へ
    const zEnd = 108 / (S.F / L.houseW(0, 3.4, -L.house.wl)[2]);
    if (k < 0.999) {
      if (k > 0.001) {
        // 家の窓へ寄っていく
        const zw = 1 + (zEnd - 1) * k;
        const tx = lerp(fw[0], fc[0], k) - zw * fw[0],
          ty = lerp(fw[1], fc[1], k) - zw * fw[1];
        drawScene(c, sc * zw, ox + sc * tx, oy + sc * ty);
      } else drawScene(c, sc, ox, oy);
    }
    c.setTransform(sc, 0, 0, sc, ox, oy);
    if (k > 0.001 && S.Close) {
      const zw = 1 + (zEnd - 1) * k;
      S.Close.draw(c, k >= 0.999 ? 1 : sstep(0.22, 0.97, k), zw / zEnd, lerp(fw[0], fc[0], k), lerp(fw[1], fc[1], k), st);
    }

    // 雪片
    F.draw(c, 1);

    // きらめき
    if (st.sparks.length) {
      c.strokeStyle = '#ffffff';
      c.fillStyle = '#ffffff';
      c.lineCap = 'round';
      for (const s of st.sparks) {
        const a = Math.sin((s.t / s.life) * Math.PI);
        const r = 7 * s.s * (0.5 + 0.5 * a);
        c.globalAlpha = a * 0.95;
        c.lineWidth = Math.max(0.8, 1.1 * s.s);
        c.beginPath();
        c.moveTo(s.x - r, s.y);
        c.lineTo(s.x + r, s.y);
        c.moveTo(s.x, s.y - r);
        c.lineTo(s.x, s.y + r);
        c.stroke();
        c.beginPath();
        c.arc(s.x, s.y, Math.max(0.8, 1.5 * s.s), 0, S.TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    // 触ったところの輪
    for (const rp of st.ripples) {
      const k = rp.t / 0.7;
      c.globalAlpha = (1 - k) * 0.7;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 4 * (1 - k) + 1;
      c.beginPath();
      c.arc(rp.x, rp.y, 22 + 70 * k, 0, S.TAU);
      c.stroke();
    }
    c.globalAlpha = 1;

    drawUI(c);

    if (st.white > 0.001) {
      c.fillStyle = 'rgba(246,248,252,' + st.white + ')';
      c.fillRect(0, 0, W, 1000);
    }
  }

  // ---- 文字のない案内 ----------------------------------------------------
  function hand(c, x, y, k, press) {
    // 指さす手(白、うすい影)
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    c.rotate(-0.12);
    const rr = (px, py, w, h, r) => {
      c.beginPath();
      c.moveTo(px + r, py);
      c.lineTo(px + w - r, py);
      c.quadraticCurveTo(px + w, py, px + w, py + r);
      c.lineTo(px + w, py + h - r);
      c.quadraticCurveTo(px + w, py + h, px + w - r, py + h);
      c.lineTo(px + r, py + h);
      c.quadraticCurveTo(px, py + h, px, py + h - r);
      c.lineTo(px, py + r);
      c.quadraticCurveTo(px, py, px + r, py);
      c.closePath();
    };
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 0) {
        c.translate(3, 5);
        c.fillStyle = 'rgba(30,40,60,0.28)';
      } else {
        c.translate(-3, -5);
        c.fillStyle = '#ffffff';
      }
      rr(-13, 0 + press, 26, 78, 13); // 人さし指
      c.fill();
      rr(-13, 44, 74, 62, 22); // てのひら
      c.fill();
      rr(15, 34, 24, 50, 12);
      c.fill();
      rr(41, 40, 22, 46, 11);
      c.fill();
      c.save();
      c.translate(-18, 66);
      c.rotate(-0.7);
      rr(-12, -8, 24, 52, 12); // 親指
      c.fill();
      c.restore();
    }
    c.restore();
  }
  function drawUI(c) {
    const W = S.W;
    // さわってね(手の絵と波紋)
    let ha = 0;
    if ((st.phase === 'intro' || st.phase === 'snow') && st.cam.k < 0.01) {
      if (!st.touched) {
        // はじめは出しっぱなし。雪が降りだしたら、ときどき出す
        const cyc = st.T % 22;
        ha = st.T < 13 ? sstep(2.2, 3.4, st.T) * (1 - sstep(12, 13, st.T)) : sstep(0, 1.2, cyc) * (1 - sstep(7, 8, cyc));
      } else if (st.idle > 22) ha = sstep(22, 23.5, st.idle) * (1 - sstep(30, 31, st.idle));
      if (st.idle > 44) st.idle = 0;
    }
    if (ha > 0.01) {
      const cyc = (st.T % 1.8) / 1.8;
      const press = Math.sin(clamp(cyc * 3.2, 0, 1) * Math.PI);
      const hx = W * 0.5 + 130,
        hy = 300;
      c.globalAlpha = ha;
      for (let i = 0; i < 2; i++) {
        const rk = clamp(cyc * 1.25 - 0.22 - i * 0.2, 0, 1);
        if (rk > 0 && rk < 1) {
          c.globalAlpha = ha * (1 - rk) * 0.9;
          c.strokeStyle = '#ffffff';
          c.lineWidth = 5 * (1 - rk) + 1.5;
          c.beginPath();
          c.arc(hx, hy - 4, 18 + 78 * rk, 0, S.TAU);
          c.stroke();
        }
      }
      c.globalAlpha = ha;
      hand(c, hx, hy + 8 - press * 12, 1.25, 0);
      c.globalAlpha = 1;
    }

    if (st.phase === 'finale' && thumb) {
      // はじめと、おわりの写真をならべる(くらべる)
      const pw = 272,
        ph = (pw * thumb.height) / thumb.width,
        gap = 92,
        y = 34;
      const k1 = sstep(8.0, 9.2, st.finT),
        k2 = st.endThumb ? sstep(8.6, 9.8, st.finT) : 0,
        ka = sstep(9.5, 10.2, st.finT);
      const photo = (img, cx, rot, k, from) => {
        if (k <= 0) return;
        const e = 1 - Math.pow(1 - k, 3);
        const x = lerp(from, cx, e);
        c.save();
        c.translate(x, y + ph / 2);
        c.rotate(rot + (1 - e) * 0.25 * Math.sign(rot));
        c.fillStyle = 'rgba(30,44,70,0.22)';
        c.fillRect(-pw / 2 - 10 + 5, -ph / 2 - 10 + 8, pw + 20, ph + 34);
        c.fillStyle = '#fdfdfb';
        c.fillRect(-pw / 2 - 10, -ph / 2 - 10, pw + 20, ph + 34);
        c.drawImage(img, -pw / 2, -ph / 2, pw, ph);
        c.strokeStyle = 'rgba(40,50,70,0.18)';
        c.lineWidth = 1;
        c.strokeRect(-pw / 2, -ph / 2, pw, ph);
        c.restore();
      };
      const cL = W / 2 - (pw / 2 + 10 + gap / 2),
        cR = W / 2 + (pw / 2 + 10 + gap / 2);
      photo(thumb, cL, -0.04, k1, -pw);
      if (st.endThumb) photo(st.endThumb, cR, 0.04, k2, W + pw);
      // あいだの矢印(はじめ → おわり)
      if (ka > 0) {
        const ax = W / 2,
          ay = y + ph / 2 + 6;
        const bob = 4 * Math.sin(st.T * 3);
        c.save();
        c.translate(ax + bob, ay);
        c.scale(ka, ka);
        for (let pass = 0; pass < 2; pass++) {
          c.fillStyle = pass === 0 ? 'rgba(30,44,70,0.22)' : 'rgba(255,255,255,0.96)';
          const o = pass === 0 ? 3 : 0;
          c.beginPath();
          c.moveTo(-30 + o, -10 + o);
          c.lineTo(4 + o, -10 + o);
          c.lineTo(4 + o, -24 + o);
          c.lineTo(32 + o, 0 + o);
          c.lineTo(4 + o, 24 + o);
          c.lineTo(4 + o, 10 + o);
          c.lineTo(-30 + o, 10 + o);
          c.closePath();
          c.fill();
        }
        c.restore();
      }
      // もういちど(まるい矢印)
      const kb = sstep(10.2, 11.2, st.finT);
      if (kb > 0) {
        const bx = W - 92,
          by = 1000 - 92;
        const pul = 1 + 0.05 * Math.sin(st.T * 2.6);
        c.save();
        c.translate(bx, by);
        c.scale(kb * pul, kb * pul);
        c.fillStyle = 'rgba(40,60,96,0.2)';
        c.beginPath();
        c.arc(2, 5, 56, 0, S.TAU);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.94)';
        c.beginPath();
        c.arc(0, 0, 56, 0, S.TAU);
        c.fill();
        c.strokeStyle = '#5b86c4';
        c.lineWidth = 9;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, 26, -0.5, Math.PI * 1.45);
        c.stroke();
        // 矢じり
        const ax = Math.cos(-0.5) * 26,
          ay = Math.sin(-0.5) * 26;
        c.fillStyle = '#5b86c4';
        c.beginPath();
        c.moveTo(ax + 15, ay - 3);
        c.lineTo(ax - 14, ay - 9);
        c.lineTo(ax + 1, ay + 17);
        c.closePath();
        c.fill();
        c.restore();
      }
    }
  }

  // ---- ループ ----------------------------------------------------------
  let last = 0,
    slow = 0,
    perfT = 0;
  view.flakeK = 1;
  function drawLoading(t) {
    const w = cv.width,
      h = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fb6dc');
    g.addColorStop(1, '#e6ecf0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const n = bootSteps.length || 1;
    const k = bootI / n;
    const r = Math.min(w, h) * 0.05;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r * 1.3, 0, S.TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = r * 0.28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r * 1.3, -Math.PI / 2, -Math.PI / 2 + S.TAU * k);
    ctx.stroke();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!st.booted) {
      drawLoading(now);
      if (bootI < bootSteps.length) {
        const t0 = performance.now();
        // 1フレームに1〜数ステップ
        do {
          bootSteps[bootI++]();
        } while (bootI < bootSteps.length && performance.now() - t0 < 24);
      }
      last = now;
      return;
    }
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 1 / 60;
    // 重い端末では雪片の数→解像度の順に軽くする
    if (dt < 0.25 && st.phase !== 'reset') {
      perfT += dt;
      if (dt > 0.024) slow += dt;
      if (perfT > 3) {
        if (slow > 1.6) {
          if (view.flakeK > 0.6) view.flakeK -= 0.2;
          else if (view.quality > 0.62) {
            view.quality -= 0.14;
            measure(view.keepW || 0);
          }
        }
        perfT = 0;
        slow = 0;
      }
    }
    dt = Math.min(dt, 0.05);
    update(dt);
    if (view.ox > 0.5 || view.oy > 0.5) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#1b2430';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(view.ox, view.oy, cv.width - view.ox * 2, cv.height - view.oy * 2);
      ctx.clip();
      render(ctx, view.sc, view.ox, view.oy, false);
      ctx.restore();
    } else render(ctx, view.sc, view.ox, view.oy, false);
  }

  // 画面の向き・大きさが変わったら作り直す
  let rsT = 0,
    carry = null;
  function applyCarry() {
    const c = carry;
    carry = null;
    if (!c || c.phase === 'intro') {
      if (c) st.T = Math.min(c.T, 5);
      return;
    }
    // 降った量(降雪時計)を引き継ぐ。除雪の途中だった時は、雪が積もりきった所からもう一度
    st.T = c.T;
    st.touched = c.touched;
    st.phase = 'snow';
    st.snowT = Math.max(c.snowT, 3.2);
    st.overcast = 1;
    st.snowI = 0.3 + 0.7 * sstep(4, 70, st.snowT);
    st.A = c.phase === 'snow' ? c.A : Math.max(c.A, 92);
    st.cam.done = c.camDone || st.A > A_CLOSE + 6;
    if (st.cam.done) {
      st.sinceClose = 10;
      st.dusk = 1;
    }
    G.setClock(st.A);
    const R = S.R;
    for (const ly of layers) {
      // 見た目は積雪量より少し遅れて白くなるので、控えめに塗り直す
      const b = ly.region >= 0 ? G.rb[ly.region] : (G.rb[R.GRASS] * 2 + G.rb[R.FIELD] + G.rb[R.PATH]) / 4;
      const aB = clamp(b / 4.6, 0, 1) * 0.88,
        aC = clamp((b - 3.2) / 3.4, 0, 1);
      if (aB > 0.02) ly.settle('snowB', aB);
      if (aC > 0.02 && ly.lv.snowC) ly.settle('snowC', aC);
    }
  }
  window.addEventListener('resize', () => {
    clearTimeout(rsT);
    rsT = setTimeout(() => {
      const oldW = S.W;
      pointers.clear();
      // 縦持ちにしただけなら作り直さない(積もった雪をそのまま保つ)。横に戻せば元どおり
      if (st.booted && window.innerWidth < window.innerHeight) {
        view.keepW = oldW;
        measure(oldW);
        return;
      }
      view.keepW = 0;
      const nw = measure();
      if (Math.abs(nw - oldW) > 3) {
        // 画面の形が変わった: 絵を作り直し、降り積もった量(一様ぶん)は引き継ぐ
        if (st.booted && st.phase !== 'reset') carry = { T: st.T, snowT: st.snowT, phase: st.phase, A: st.A, camDone: st.cam.done, touched: st.touched };
        st.booted = false;
        window.__ready = false;
        planBoot();
      }
    }, 350);
  });
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    if (S.Audio) S.Audio.visible(!document.hidden);
  });

  planBoot();
  requestAnimationFrame(frame);

  // ---- 確認用(通常のあそびには影響しない) ---------------------------------
  window.__dbg = {
    st,
    view,
    S,
    // n 秒ぶん早送り。touch=[x,y] を渡すと、そこを触りつづけたことにする
    ff: function (sec, touch) {
      if (touch) {
        pointers.set(999, { x: touch[0], y: touch[1], down: true, t: 0, hold: 0 });
        st.touched = true;
      }
      const n = Math.round(sec * 30);
      for (let i = 0; i < n; i++) update(1 / 30);
      pointers.delete(999);
    },
    paintSweep: function (sec) {
      // 画面じゅうをなぞったことにする
      const n = Math.round(sec * 30);
      st.touched = true;
      for (let i = 0; i < n; i++) {
        const t = i / 30;
        pointers.set(999, { x: S.W * (0.5 + 0.48 * Math.sin(t * 0.9)), y: 520 + 380 * Math.sin(t * 0.37 + 1), down: true, t: 0, hold: 0 });
        update(1 / 30);
      }
      pointers.delete(999);
    },
    mem: function () {
      let px = cv.width * cv.height;
      for (const ly of layers) {
        px += ly.work.w * ly.work.h;
        for (const k in ly.lv) px += ly.lv[k].c.width * ly.lv[k].c.height;
      }
      if (S.Close && S.Close.canvas) px += S.Close.canvas.width * S.Close.canvas.height;
      return Math.round((px * 4) / 1048576) + 'MB';
    },
    bench: function (n) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        update(1 / 60);
        render(ctx, view.sc, view.ox, view.oy, false);
      }
      // 描画命令を確実に実行させる
      ctx.getImageData(0, 0, 1, 1);
      return (performance.now() - t0) / n;
    },
  };
})();
