/* はなび — 進行（玉を見せる → さわる → 筒へ → 打ち上げ → 開花）と入力・メインループ */
(function () {
  'use strict';
  var HB = window.HB, FW = HB.fw, SC = HB.scene, SH = HB.shells, AU = HB.audio;
  var clamp = HB.clamp, lerp = HB.lerp, rand = HB.rand, TAU = HB.TAU;

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var L = null;
  var params = {};
  location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (m, k, v) { params[k] = v; });
  var fixedS = params.s ? parseFloat(params.s) : 0;
  var qualityCap = fixedS || 2;
  var autoPlay = params.auto !== '0';

  var time = 0, idle = 0, autoT = 0, launches = 0;
  var queued = null;
  var ripples = [];
  var hintA = 0, quiet = 0;
  var loader = { def: null, art: null, phase: 'none', t: 0, x: 0, y: 0, rot: 0, sc: 1, win: 0, behind: false, target: null, readyT: 0 };

  /* ---------------- 画面の割りつけ ---------------- */
  function layout() {
    var W = window.innerWidth, H = window.innerHeight;
    var S = Math.min(Math.min(window.devicePixelRatio || 1, 2), qualityCap);
    if (fixedS) S = fixedS;
    canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    var U = Math.min(H / 834, W / 1000);
    L = { W: W, H: H, S: S, U: U };
    L.horizon = Math.round(H * 0.775);
    L.bankTop = H * 0.905;
    var cx = W * 0.5 - 34 * U;
    var td = [{ dx: -152, w: 46, h: 66 }, { dx: -78, w: 58, h: 84 }, { dx: 8, w: 72, h: 104 }];
    L.tubes = [];
    for (var i = 0; i < td.length; i++) L.tubes.push({ x: cx + td[i].dx * U, w: td[i].w * U, h: td[i].h * U, top: L.bankTop - td[i].h * U });
    L.stand = { x: cx + 176 * U, y: L.bankTop + 6 * U };
    L.Rmax = Math.min(0.31 * W, 0.475 * L.horizon);
    SC.build(L);
    FW.build(L);
    if (loader.def) { loader.art = SH.buildArt(loader.def, U, S); placeAtStand(); }
  }

  function placeAtStand() {
    if (loader.phase === 'ready' || loader.phase === 'reveal') {
      loader.x = L.stand.x; loader.y = L.stand.y - loader.art.r; loader.rot = 0; loader.sc = 1;
    }
  }

  /* ---------------- 玉の出し入れ ---------------- */
  function newShell(first) {
    loader.def = SH.next();
    loader.art = SH.buildArt(loader.def, L.U, L.S);
    loader.t = 0; loader.sc = 1; loader.behind = false; loader.readyT = 0;
    if (first) { loader.phase = 'ready'; loader.win = 1; placeAtStand(); }
    else { loader.phase = 'rollin'; loader.win = 0; }
  }

  function canFire() { return loader.phase === 'ready' && !FW.isRising(); }

  function aim(x, y, def) {
    var W = L.W, H = L.H, R = L.Rmax * def.size.R, tx, ty;
    if (y > L.horizon - 0.05 * H) { tx = W * (0.5 + rand(-0.2, 0.2)); ty = H * rand(0.22, 0.34); }
    else { tx = x; ty = y; }
    var mx = Math.max(R * 0.72, W * 0.1), top = Math.max(R * 0.98, H * 0.12), bot = Math.min(L.horizon - R * 0.95, H * 0.5);
    if (bot < top) bot = top;
    return { x: clamp(tx, mx, W - mx), y: clamp(ty, top, bot) };
  }

  function tryFire() {
    if (!queued || !canFire()) return;
    if (time - queued.t > 5) { queued = null; return; }
    loader.target = aim(queued.x, queued.y, loader.def);
    queued = null;
    loader.phase = 'closing'; loader.t = 0; autoT = 0;
  }

  function fire() {
    var def = loader.def, tube = L.tubes[def.size.tube], U = L.U;
    var sh = FW.launch(def, tube.x, tube.top + 2 * U, loader.target.x, loader.target.y, L.Rmax * def.size.R);
    AU.pon(def.boom);
    AU.rise(sh.T, !!def.rise.whistle);
    SC.puff(tube.x, tube.top - 12 * U, 18 * U, { vy: -26 * U, life: 3.6, a: 1, grow: 30 * U });
    SC.puff(tube.x + 6 * U, tube.top - 30 * U, 14 * U, { vy: -40 * U, life: 3.0, a: 1, grow: 26 * U, delay: 0.08 });
    launches++;
  }

  FW.onBurst = function (sh) {
    var d = sh.def, R = sh.R;
    AU.boom(d.boom, 0.14);
    if (d.crackle) AU.crackle(d.crackle, d.id === 'kamuro' ? 1.0 : 0.45, d.id === 'kamuro' ? 3.8 : 2.2);
    for (var i = 0; i < 5; i++) {
      SC.puff(sh.x + rand(-0.36, 0.36) * R, sh.y + rand(-0.3, 0.3) * R, R * rand(0.34, 0.52),
        { delay: 0.5 + Math.random() * 0.9, life: 9 + Math.random() * 3, a: 0.5, grow: R * 0.14, vy: 2 * L.U });
    }
  };
  FW.onMini = function (n) { AU.pops(n); };

  function updateLoader(dt) {
    var a = loader.art, st = L.stand, U = L.U, u;
    if (!a) return;
    var r = a.r;
    switch (loader.phase) {
      case 'rollin':
        loader.t += dt; u = Math.min(1, loader.t / 0.95);
        var e = 1 - Math.pow(1 - u, 3);
        loader.x = lerp(L.W + r * 1.6, st.x, e);
        loader.rot = (loader.x - st.x) / r;
        loader.y = st.y - r - Math.abs(Math.sin(u * Math.PI * 2.5)) * (1 - u) * 9 * U;
        if (u >= 1) { loader.phase = 'reveal'; loader.t = 0; loader.rot = 0; }
        break;
      case 'reveal':
        loader.t += dt; loader.win = Math.min(1, loader.t / 0.35);
        if (loader.win >= 1) { loader.phase = 'ready'; loader.readyT = 0; }
        break;
      case 'ready':
        loader.readyT += dt;
        break;
      case 'closing':
        loader.t += dt; loader.win = Math.max(0, 1 - loader.t / 0.16);
        if (loader.t >= 0.16) { loader.phase = 'hop'; loader.t = 0; }
        break;
      case 'hop':
        loader.t += dt; u = Math.min(1, loader.t / 0.48);
        var tube = L.tubes[loader.def.size.tube];
        var scEnd = tube.w * 0.4 / r;
        loader.x = lerp(st.x, tube.x, u);
        loader.y = lerp(st.y - r, tube.top + tube.w * 0.34, u * u) - Math.sin(u * Math.PI) * 78 * U;
        loader.sc = lerp(1, scEnd, HB.smooth(u));
        loader.rot = -u * TAU;
        loader.behind = u > 0.74;
        if (u >= 1) { fire(); loader.phase = 'gone'; loader.t = 0; }
        break;
      case 'gone':
        loader.t += dt;
        if (loader.t > 0.3) newShell(false);
        break;
    }
  }

  /* ---------------- 絵：玉・手の合図・タッチの波紋 ---------------- */
  function drawBall() {
    var a = loader.art;
    if (!a || loader.phase === 'gone' || loader.phase === 'none') return;
    var r = a.r, U = L.U, i;
    ctx.globalCompositeOperation = 'source-over';
    if (!loader.behind && loader.phase !== 'hop') {
      /* 足もとの影と、玉からもれる淡い明かり */
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.ellipse(loader.x, L.stand.y + 1 * U, r * 0.85, r * 0.13, 0, 0, TAU); ctx.fill();
    }
    ctx.save();
    ctx.translate(loader.x, loader.y);
    var br = loader.phase === 'ready' ? 1 + 0.018 * Math.sin(time * 2.6) : 1;
    if (loader.win > 0.01 && !loader.behind) {
      /* 中の星の光が外へにじむ */
      var pulse = 0.5 + 0.5 * Math.sin(time * 2.6);
      var halo = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.9);
      var hc = loader.def.label[0];
      halo.addColorStop(0, HB.css(hc, (0.2 + 0.14 * pulse) * loader.win));
      halo.addColorStop(1, HB.css(hc, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = halo; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.rotate(loader.rot);
    ctx.scale(loader.sc * br, loader.sc * br);
    ctx.drawImage(a.closed, -a.half, -a.half, a.half * 2, a.half * 2);
    if (loader.win > 0.01) {
      ctx.globalAlpha = loader.win;
      ctx.drawImage(a.cut, -a.half, -a.half, a.half * 2, a.half * 2);
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < a.glows.length; i++) {
        var g = a.glows[i], gr = g.r * r * 2.7;
        ctx.globalAlpha = loader.win * (0.34 + 0.22 * Math.sin(time * 3.1 + i * 1.7));
        ctx.drawImage(g.spr, g.x * r - gr, g.y * r - gr, gr * 2, gr * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function rr(x, y, w, h, r) {
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    ctx.lineTo(x + w, y + h - r); ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  }
  /* 「さわってね」の手（文字を使わない合図）。指先が (0,0) */
  function drawHand(x, y, s, alpha) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.42); ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    rr(-8, 0, 16, 44, 8);            /* ひとさし指 */
    rr(8, 22, 14, 30, 7);            /* なか指のこぶ */
    rr(21, 26, 13, 28, 6.5);
    rr(33, 31, 12, 24, 6);
    rr(-8, 30, 53, 40, 13);          /* てのひら */
    rr(-22, 34, 22, 15, 7.5);        /* おや指 */
    ctx.fillStyle = 'rgba(16,22,44,0.75)';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(16,22,44,0.75)'; ctx.stroke();
    ctx.fillStyle = '#fff7ee'; ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawHint(dt) {
    /* 空が静かなときだけ出す（花火を見ているあいだは邪魔をしない） */
    quiet = FW.count() === 0 ? quiet + dt : 0;
    var show = canFire() && !queued && loader.readyT > 0.7 && (launches === 0 ? idle > 1.0 : (idle > 6.5 && quiet > 1.2));
    hintA += ((show ? 1 : 0) - hintA) * Math.min(1, dt * (show ? 3 : 9));
    if (hintA < 0.02 || !loader.art) return;
    var U = L.U, r = loader.art.r;
    var ph = (time * 0.9) % 1;                       /* とん…とん… */
    var press = ph < 0.25 ? HB.smooth(ph / 0.25) : (ph < 0.45 ? 1 - HB.smooth((ph - 0.25) / 0.2) : 0);
    var fx = loader.x + r * 0.2 + (1 - press) * 20 * U, fy = loader.y + r * 0.15 + (1 - press) * 24 * U;
    /* 押したときの波紋 */
    if (ph > 0.22 && ph < 0.8) {
      var q = (ph - 0.22) / 0.58;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - q) * hintA).toFixed(3) + ')';
      ctx.lineWidth = 3 * U;
      ctx.beginPath(); ctx.arc(loader.x + r * 0.2, loader.y + r * 0.15, (10 + 40 * q) * U, 0, TAU); ctx.stroke();
    }
    drawHand(fx, fy, U * 1.15, hintA * 0.95);
  }

  function drawRipples(dt) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var p = ripples[i];
      p.t += dt;
      var u = p.t / 0.5;
      if (u >= 1) { ripples.splice(i, 1); continue; }
      var k = (1 - u) * (1 - u);
      /* 指のあとに、ぽっと小さな明かり（花火とまぎれない程度に） */
      var gr = (16 + 22 * u) * L.U;
      var gd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, gr);
      gd.addColorStop(0, 'rgba(255,238,214,' + (0.5 * k).toFixed(3) + ')');
      gd.addColorStop(0.4, 'rgba(255,206,160,' + (0.16 * k).toFixed(3) + ')');
      gd.addColorStop(1, 'rgba(255,190,140,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gd;
      ctx.fillRect(p.x - gr, p.y - gr, gr * 2, gr * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255,236,246,' + (0.55 * k).toFixed(3) + ')';
      ctx.lineWidth = (3 - 2 * u) * L.U;
      ctx.beginPath(); ctx.arc(p.x, p.y, (8 + 44 * HB.smooth(u)) * L.U, 0, TAU); ctx.stroke();
    }
  }

  /* ---------------- 入力：どこをさわってもよい ---------------- */
  function onTap(x, y) {
    idle = 0; hintA = 0;
    AU.unlock();
    FW.tapSpark(x, y, 12);
    ripples.push({ x: x, y: y, t: 0 });
    if (ripples.length > 8) ripples.shift();
    queued = { x: x, y: y, t: time };
    tryFire();
  }
  var down = {};
  function pt(e) { var b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  if (window.PointerEvent) {
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var p = pt(e); down[e.pointerId] = p; onTap(p.x, p.y);
    }, { passive: false });
    canvas.addEventListener('pointermove', function (e) {
      var p0 = down[e.pointerId];
      if (!p0) return;
      var p = pt(e);
      if (Math.hypot(p.x - p0.x, p.y - p0.y) > 16 * L.U) { FW.tapSpark(p.x, p.y, 3); down[e.pointerId] = p; idle = 0; }
    }, { passive: true });
    var up = function (e) { delete down[e.pointerId]; AU.unlock(); };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', up);
  } else {
    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) { var p = pt(e.changedTouches[i]); onTap(p.x, p.y); }
    }, { passive: false });
    canvas.addEventListener('mousedown', function (e) { var p = pt(e); onTap(p.x, p.y); });
  }
  /* iOS は指を離した瞬間でないと音を解禁できないことがある */
  window.addEventListener('touchend', function () { AU.unlock(); }, { passive: true });
  window.addEventListener('click', function () { AU.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onTap(L.W * rand(0.3, 0.7), L.H * rand(0.2, 0.4)); }
  });

  /* ---------------- 更新と描画 ---------------- */
  function update(dt) {
    idle += dt;
    updateLoader(dt);
    if (queued) tryFire();
    /* だれもさわらなくても、最初の大きな花火は必ず上がる（開始から約10秒）。そのあとも、ときどき上がる */
    if (autoPlay && canFire() && !queued) {
      autoT += dt;
      var lim = launches === 0 ? 8.5 : 15;
      if (autoT > lim && idle > lim) {
        queued = { x: L.W * rand(0.36, 0.64), y: L.H * rand(0.22, 0.32), t: time };
        tryFire();
      }
    }
    FW.update(dt);
    SC.updateSmoke(dt);
  }

  function render(dt) {
    SC.drawBack(ctx, time);
    FW.render(ctx, dt);
    if (FW.glowOn) SC.drawReflection(ctx, FW.bloom, FW.GS, time);
    if (loader.behind) drawBall();
    SC.drawFront(ctx, FW.light);
    if (!loader.behind) drawBall();
    drawRipples(dt);
    drawHint(dt);
    if (time < 1.4) {
      ctx.fillStyle = 'rgba(0,0,0,' + (1 - time / 1.4).toFixed(3) + ')';
      ctx.fillRect(0, 0, L.W, L.H);
    }
  }

  /* 重いときは内部解像度を一段ずつ下げる（iPad でカクつかないための保険）。
     起動直後の暗転中に、いちばん重い重ね描きを空打ちして測り、最初の花火より前に決めてしまう */
  var gBuf = [], gCool = 0.35, relayout = false, cpuAcc = 0, cpuN = 0, calib = !fixedS;
  function stepDown() {
    qualityCap = qualityCap > 1.5 ? 1.5 : (qualityCap > 1.25 ? 1.25 : 1);
    relayout = true;
  }
  function median() {
    gBuf.sort(function (a, b) { return a - b; });
    var m = gBuf[gBuf.length >> 1];
    gBuf.length = 0;
    return m;
  }
  function governor(dtRaw) {
    if (fixedS) return;
    FW.stress = calib;
    if (gCool > 0) { gCool -= dtRaw; return; }
    gBuf.push(dtRaw);
    if (calib) {
      if (gBuf.length >= 24) {
        /* 中央値で見る（読みこみ直後の一瞬のひっかかりに惑わされない） */
        if (median() > 0.0195 && L.S > 1) { stepDown(); gCool = 0.3; }
        else { calib = false; FW.stress = false; gCool = 2; }
      }
      return;
    }
    if (gBuf.length >= 90 && median() > 0.021 && L.S > 1) { stepDown(); gCool = 4; }
  }

  var last = 0, raf = 0, running = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dtRaw = (now - last) / 1000; last = now;
    if (dtRaw > 0.25 || dtRaw <= 0) dtRaw = 1 / 60;
    var dt = Math.min(dtRaw, 1 / 24);
    time += dt;
    governor(dtRaw);
    if (relayout && FW.count() === 0) { relayout = false; layout(); last = performance.now(); }
    var t0 = performance.now();
    update(dt);
    render(dt);
    cpuAcc += performance.now() - t0; cpuN++;
  }
  function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stop(); AU.suspend(); } else { start(); AU.resume(); }
  });
  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(layout, 160); });
  window.addEventListener('orientationchange', function () { clearTimeout(rsT); rsT = setTimeout(layout, 260); });

  if (params.seq) for (var k = 0; k < parseInt(params.seq, 10); k++) SH.next();
  layout();
  newShell(true);
  if (!params.manual) start();

  /* 動作確認用 */
  HB.debug = {
    tap: onTap,
    state: function () { return { time: time, phase: loader.phase, id: loader.def && loader.def.id, launches: launches, S: L.S, fw: FW.stats() }; },
    cpu: function () { var v = cpuN ? cpuAcc / cpuN : 0; cpuAcc = 0; cpuN = 0; return v; },
    /* ?manual=1 のとき、ゲーム内時間を手で進める */
    advance: function (sec, step) {
      step = step || 1 / 60;
      for (var t = 0; t < sec - 1e-6; t += step) { time += step; update(step); render(step); }
      return time;
    }
  };
})();
