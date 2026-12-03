'use strict';
/* 進行: しずかな池 → ポンプで押す（圧力↑＝水が高く）→ 満タンで巨大噴水ショー → しずかな池にもどる
   因果はひとつだけ:「機械が水を強く押し出すほど、水は高く上がる」
   ショーは「視点の転換による再発見」の構造（群舞映画の真上からの撮影に学んだもの）:
     開始   正面の数本が高く上がる
     中盤   左右から水の柱が増え、交差するアーチになる
     転機   視点が池の上空へゆっくり移る（正面からは分からなかった配置が見える）
     頂点   中央から外へ順々に立ち上がり、幅60mの模様になる → 地上から見上げる
     余韻   外側から順に低くなり、中央の一本が残って消える。波紋が広がる */
(function () {
  var TAU = FS.TAU, sstep = FS.sstep, clamp = FS.clamp, NJ = FS.NJ;
  var Wt = FS.water, Cam = FS.cam;
  var S = FS.show = {
    state: 'calm',      // calm | pump | show | settle
    P: 0,               // 圧力 0..1
    t: 0, real: 0, ts: 0, calmT: 0, settleT: 0, lastTouch: 99,
    pat: 0, round: 0, auto: false, picked: false, selFlash: 0,
    phi: Math.PI * 0.5, omega: 0, strokeFlash: 0, pressed: 0,
    laser: 0, gemHue: 195, level: 0, idle: 0, firstShowAt: -1
  };
  var burst = new Float32Array(NJ), burstC = 0, pulses = [];
  S.pulses = pulses;

  // ---- 時間割（ショー開始からの秒）----
  var T_MID = 5.5, T_MID_IN = 4.2, T_TURN = 17, T_UP = 17.6, T_UP_END = 25.2, T_CLX = 25.6,
    T_DN = 34.6, T_DN_END = 40.2, T_FIN = 39.2, T_AFT = 44.8, T_BACK_END = 50, T_COFF = 50.6, T_END = 55;
  var FIRST_AUTO = 22, FIRST_FORCE = 44, IDLE_AUTO = 38;
  S.SHOW_LEN = T_END; S.MUSIC_END = T_AFT; S.T_CLX = T_CLX;
  S.T = { MID: T_MID, TURN: T_TURN, UP: T_UP, UP_END: T_UP_END, CLX: T_CLX, DN: T_DN, DN_END: T_DN_END, FIN: T_FIN, AFT: T_AFT, COFF: T_COFF, END: T_END };

  function win(ts, a, b) { return sstep((ts - a) / 1.0) * (1 - sstep((ts - b) / 1.0)); }
  function ease(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }

  var strokeCool = 0;
  function fireStroke() {
    S.strokeFlash = 1;
    pulses.push(0);
    if (pulses.length > 8) pulses.shift();
    FS.audio.stroke(S.P, S.state === 'show');
  }

  var noteUp = 0, noteDown = 0, upSnd = false, endSnd = false;
  function startShow() {
    S.state = 'show'; S.ts = 0; S.P = 1; S.auto = false;
    if (S.firstShowAt < 0) S.firstShowAt = S.real;
    burstC = 0; for (var i = 0; i < burst.length; i++) burst[i] = 0;
    noteUp = 0; noteDown = 0; upSnd = false; endSnd = false;
    Wt.place(FS.patterns[S.pat], false);
    FS.audio.showStart(S.round);
  }

  // 池のどこをさわったかで、次の模様が決まる（左 = なみ / まんなか = はな / 右 = まる）
  function pickPattern(x, y, L) {
    if (!Cam.atRest || y < L.hz + 6 || y > L.pb - 10) return;
    var p = x < L.W / 3 ? FS.PAT_WAVE : x > L.W * 2 / 3 ? FS.PAT_RINGS : FS.PAT_FLOWER;
    S.picked = true;
    if (p !== S.pat) {
      S.pat = p;
      Wt.place(FS.patterns[p], false);
      S.selFlash = 1;
      FS.audio.select(p);
    } else S.selFlash = Math.max(S.selFlash, 0.55);
  }
  S.zoneHue = function (x, L) {
    var p = x < L.W / 3 ? FS.PAT_WAVE : x > L.W * 2 / 3 ? FS.PAT_RINGS : FS.PAT_FLOWER;
    return FS.patterns[p].hue;
  };

  function onTap(x, y, L) {
    S.idle = 0;
    if (S.state === 'calm' || S.state === 'pump') {
      pickPattern(x, y, L);
      S.P = Math.min(1, S.P + 0.125);
      S.lastTouch = 0;                       // 短いタップでも、押した直後は圧力が下がらない
      // 1 タップ = ピストンのひと押し（押した瞬間に水が押し出されるのが見える）
      if (S.omega < TAU * 0.6) S.phi = Math.PI + Math.floor(S.phi / TAU) * TAU;
      S.omega = Math.max(S.omega, TAU * 2.0);
      if (strokeCool <= 0) { fireStroke(); strokeCool = 0.3; }
    } else if (S.state === 'show') {
      // さわった所の近くの噴水が、もっと強く押し出される（どの視点でも、画面で近いもの）
      var js = Wt.pj, sig = Math.max(60, L.W * 0.075);
      for (var i = 0; i < js.length; i++) {
        var dx = (js[i].sx - x) / sig, dy = (js[i].sy - y) / (sig * 1.4);
        burst[i] = Math.min(1.3, burst[i] + Math.exp(-dx * dx - dy * dy));
      }
      var C = Wt.center, dc = (C.sx - x) / (L.W * 0.12);
      burstC = Math.min(1.2, burstC + Math.exp(-dc * dc));
      FS.audio.tapNote(x / L.W);
    }
  }

  function rainbow(u, ts) { return FS.hueIdx((u * 0.5 + 0.5) * 300 + ts * 70); }

  function choreo(ts, dt, L) {
    var P = FS.patterns[S.pat], js = Wt.pj, C = Wt.center, i, J, D;
    var w1 = 1 - sstep((ts - T_TURN) / 1.2);              // 開始〜中盤 → 転機以降
    var dnW = ease((ts - T_DN) / (T_DN_END - T_DN));      // 見上げる姿勢へ
    var fin = win(ts, T_FIN, T_AFT + 0.5);
    var pm = 1 + 0.025 * Math.sin(S.phi);
    var inp = FS.input, kb = Math.exp(-dt / 0.55), sig = Math.max(60, L.W * 0.075);
    var colMid = sstep((ts - T_MID - 0.5) / 1.5), lampT;
    var nUp = 0, nDown = 0;

    for (i = 0; i < js.length; i++) {
      J = js[i]; D = P.js[i];
      // 開始: 正面の数本 / 中盤: 左右の外側から順に加わり、となり同士が逆に傾いて交差するアーチ
      var hO = D.front >= 0 ? 15.5 * sstep((ts - 0.15 - D.front * 0.16) / 0.7) * (1 + 0.06 * Math.sin(ts * 2 + D.front)) : 0;
      var act = sstep((ts - T_MID - D.side * T_MID_IN) / 0.5);
      var hM = 8.6 + 2.6 * Math.sin(TAU * (D.u * 0.8 - (ts - T_MID) * 0.32));
      var sway = 0.43 + 0.12 * Math.sin(TAU * (ts - T_MID) * 0.17 + D.u * 2.2);
      var h1 = hO * (1 - act) + hM * act, t1x = act * D.cross * sway;
      // 転機: 低く真上へ（上空から並びが見える）/ 頂点: 中央から外へ順々に立ち上がり、模様になる
      var hT = 3.3 + 0.5 * Math.sin(ts * 2.4 + D.trace * TAU * 2);
      var rise = sstep((ts - T_CLX - 0.5 - D.seq * 3.8) / 0.65);
      if (rise > 0.5) nUp++;
      var breathe = 1 + 0.1 * Math.sin(TAU * (ts * 0.45 - D.seq));
      var hX = D.ch * breathe * (P.height ? P.height(D, ts) : 1) * (1 + 0.08 * dnW + 0.08 * fin);
      var h2 = hT + (hX - hT) * rise;
      // 余韻: 外側から順に低くなる
      var down = 1 - sstep((ts - T_AFT - D.out * 4.8) / 0.8);
      if (down < 0.5) nDown++;
      if (down < 0.3 && 1 - sstep((ts - dt - T_AFT - D.out * 4.8) / 0.8) >= 0.3) Wt.ring(J.x, J.z, 2.4, 2.8);   // 止まったところに波紋
      var h = (h1 * w1 + h2 * (1 - w1)) * down;
      // さわった所の近くは、もっと強く押し出される
      var infl = burst[i];
      for (var k = 0; k < inp.list.length; k++) {
        var dd = (J.sx - inp.list[k].x) / sig, de = (J.sy - inp.list[k].y) / (sig * 1.4);
        infl += 0.6 * Math.exp(-dd * dd - de * de);
      }
      burst[i] *= kb;
      J.h = h * pm * (1 + 0.32 * Math.min(1.3, infl));
      // 転機: 小さなアーチでふちをなぞる → 頂点: 大きなアーチで形をつなぐ
      J.tx = t1x * w1 + (D.otx + (D.ctx - D.otx) * rise) * (1 - w1);
      J.tz = (D.otz + (D.ctz - D.otz) * rise) * (1 - w1);
      // 光の色: 開始は白（高さだけが変わる）→ 模様の色 → 頂点で模様ごとの色 → フィナーレはにじ色
      var pal;
      if (fin > 0.5) pal = rainbow(D.u, ts);
      else if (ts >= T_CLX && rise > 0.02) pal = P.climax(D, ts);
      else if (ts > T_TURN + 0.6) pal = P.base(D);        // 転機: 並びの色（しずかな池の水中ライトと同じ色）
      else if (colMid > 0.5 || D.front < 0) pal = P.mid(D);
      else pal = FS.WHITE;
      J.pal = pal; J.lpal = pal;
      J.bright = 1;
      // 水中ライト: 上空へ移る間はとくに明るく（並びがはっきり見える）
      lampT = ts < T_TURN ? 0.45 : ts < T_CLX + 1 ? 1 : 0.65;
      J.lamp = lampT * Math.max(0.15, down);
    }

    // 中央の大噴水
    var c1 = 38 * sstep(ts / 0.3) * (1 - sstep((ts - T_MID) / 1.5)) + (23 + 4 * Math.sin(ts * 1.3)) * sstep((ts - T_MID) / 1.5);
    var cRise = sstep((ts - T_CLX - 0.1) / 0.6);
    var c2 = (8.5 + 1.5 * Math.sin(ts * 2)) * (1 - cRise) + (29 + 3 * Math.sin(ts * 1.1) + 9 * dnW) * cRise;
    var cOff = 1 - sstep((ts - T_COFF) / 2.4);
    C.h = (c1 * w1 + c2 * (1 - w1)) * cOff * (1 + 0.03 * Math.sin(S.phi)) * (1 + 0.1 * Math.min(1, burstC));
    burstC *= kb;
    C.pal = (ts < T_MID + 1) ? FS.WHITE : (S.pat === FS.PAT_FLOWER && ts > T_CLX && fin < 0.5) ? FS.GOLD : FS.WHITE;
    C.tx = 0; C.tz = 0; C.bright = 1; C.lamp = 0;
    S.laser = fin * (1 - sstep((ts - T_AFT) / 1.0));

    // 立ち上がり・低くなる順にあわせて音を鳴らす
    var up8 = Math.floor(nUp / NJ * 8 + 0.001), dn8 = Math.floor(nDown / NJ * 8 + 0.001);
    while (noteUp < up8) FS.audio.bloom(noteUp++);
    while (noteDown < dn8) FS.audio.fade(noteDown++);
    if (ts > T_UP && !upSnd) { upSnd = true; FS.audio.rise(); }
    // 最後の一本が消えるとき: 大きな波紋がひろがる
    if (ts > T_COFF + 1.6 && !endSnd) {
      endSnd = true; FS.audio.showEnd();
      for (var q = 0; q < 4; q++) Wt.ring(C.x, C.z, 4 + q * 2.2, 3.2 + q * 0.5);
    }
  }

  // カメラの動き（ショーの間だけ。ふだんは正面）
  function camera(ts) {
    if (ts < T_DN) Cam.mix(Cam.rest, Cam.air, ease((ts - T_UP) / (T_UP_END - T_UP)));
    else if (ts < T_AFT) Cam.mix(Cam.air, Cam.look, ease((ts - T_DN) / (T_DN_END - T_DN)));
    else Cam.mix(Cam.look, Cam.rest, ease((ts - T_AFT) / (T_BACK_END - T_AFT)));
    // 上空ではゆっくり回る（万華鏡のように）
    var ya = FS.patterns[S.pat].yaw;
    Cam.yaw = (ya === undefined ? 0.5 : ya) * sstep((ts - T_UP - 3) / 8) * (1 - sstep((ts - T_DN - 0.3) / 4.8));
  }

  // しずかな池: 水中ライトが模様の順に光って走る（地上からも並びの形が分かる）
  function lamps(dt) {
    var P = FS.patterns[S.pat], js = Wt.pj, ph = (S.t * 0.32) % 1;
    for (var i = 0; i < js.length; i++) {
      var D = P.js[i], d = ph - D.trace;
      d -= Math.round(d);
      var chase = Math.exp(-d * d * 900);
      js[i].lamp = 0.34 + 0.5 * chase + 0.6 * S.selFlash;
      js[i].lpal = P.base(D);
      js[i].pal = FS.WHITE;
    }
    S.selFlash *= Math.exp(-dt / 0.6);
  }

  S.update = function (dt, L, rdt) {
    if (rdt === undefined) rdt = dt;
    S.t += dt; S.real += rdt; S.idle += rdt;
    var In = FS.input, touching = In.n > 0, jets = Wt.jets, pj = Wt.pj, i;
    while (In.taps.length) { var tp = In.taps.shift(); onTap(tp.x, tp.y, L); }
    if (touching) S.idle = 0;
    S.pressed += ((touching ? 1 : 0) - S.pressed) * (1 - Math.exp(-dt / 0.05));

    if (S.state === 'calm' || S.state === 'pump') {
      S.calmT += rdt;
      if (touching) { S.P += 0.3 * dt; S.lastTouch = 0; } else S.lastTouch += dt;
      // 60 秒以内にかならず大きな噴水が上がるようにする仕掛け（機械がひとりでに動きだす）
      if (!S.auto) {
        if (S.round === 0 ? S.real > FIRST_AUTO : (S.idle > IDLE_AUTO && S.calmT > IDLE_AUTO)) S.auto = true;
      }
      if (S.auto) S.P += rdt / 15;
      else if (!touching && S.lastTouch > 0.8) S.P -= 0.07 * dt;
      S.P = clamp(S.P, 0, 1);
      S.state = S.P > 0.002 ? 'pump' : 'calm';
      Cam.set(Cam.rest);
      lamps(dt);
      // ポンプの間は「正面の数本」と中央だけが、圧力のぶんだけ上がる（光は白いまま）
      var P = FS.patterns[S.pat];
      for (i = 0; i < pj.length; i++) {
        var D = P.js[i];
        pj[i].h = D.front >= 0 ? 11 * S.P * (1 + 0.06 * Math.sin(S.phi + D.front)) : 0;
        pj[i].tx = 0; pj[i].tz = 0; pj[i].bright = 1;
      }
      var C = Wt.center;
      C.h = 24 * S.P * (1 + 0.07 * Math.sin(S.phi));
      C.pal = FS.WHITE;
      C.tx = 0; C.tz = 0; C.bright = 1;
      S.laser = 0;
      if (S.P >= 1 || (S.round === 0 && S.real > FIRST_FORCE)) startShow();
    } else if (S.state === 'show') {
      S.ts += dt;
      choreo(S.ts, dt, L);
      camera(S.ts);
      if (S.ts >= T_END) {
        S.state = 'settle'; S.settleT = 0;
        for (i = 0; i < jets.length; i++) jets[i].h = 0;
        Cam.set(Cam.rest);
      }
    } else { // settle
      S.settleT += dt;
      S.P = Math.max(0, 1 - S.settleT / 2.4);
      for (i = 0; i < jets.length; i++) jets[i].h = 0;
      for (i = 0; i < pj.length; i++) pj[i].lamp *= Math.exp(-dt / 0.5);
      Cam.set(Cam.rest);
      if (S.settleT > 2.6) {
        S.state = 'calm'; S.P = 0; S.calmT = 0; S.idle = 0; S.lastTouch = 99; S.auto = false;
        S.round++;
        // 次の模様へ（池をさわれば、さわった所の模様になる）
        S.pat = (S.pat + 1) % FS.patterns.length;
        S.picked = false;
        Wt.place(FS.patterns[S.pat], false);
        S.selFlash = 0.8;
        In.taps.length = 0;
      }
    }
    Cam.apply();

    // ---- ポンプ（はずみ車とピストン）----
    var run = S.state === 'show' || ((S.state === 'calm' || S.state === 'pump') && (touching || S.auto));
    var target = run ? TAU * (S.state === 'show' ? 2.0 : 0.75 + 1.4 * S.P) : 0;
    S.omega += (target - S.omega) * (1 - Math.exp(-dt / (run ? 0.22 : 0.6)));
    var prev = S.phi;
    S.phi += S.omega * dt;
    S.strokeFlash *= Math.exp(-dt / 0.18);
    strokeCool -= dt;
    if (Math.floor((S.phi - Math.PI) / TAU) !== Math.floor((prev - Math.PI) / TAU)) {
      // ピストンが水を押しはじめる瞬間
      if (strokeCool <= 0) fireStroke();
    }
    for (i = 0; i < pulses.length;) { pulses[i] += dt * 1.6; if (pulses[i] > 1) pulses.splice(i, 1); else i++; }

    flames(dt, L);
    S.level = S.P;
    S.gemHue = S.state === 'show' ? (S.t * 90) % 360 : 195 - 255 * S.P;
  };

  // ---- 炎（フィナーレのアクセント。実際のショーにもある、短く上がる火柱）----
  var FMAX = 150, fN = 0, flameOn = false;
  var fX = new Float32Array(FMAX), fY = new Float32Array(FMAX), fZ = new Float32Array(FMAX), fVX = new Float32Array(FMAX), fVY = new Float32Array(FMAX),
    fAge = new Float32Array(FMAX), fLife = new Float32Array(FMAX), fS = new Float32Array(FMAX);
  var FLAME_T = [1.3, 3.0, 4.6], FLAME_X = [-24.4, -8.2, 8.2, 24.4], FLAME_Z = -33;
  function flames(dt) {
    var on = false, i, R = Math.random;
    if (S.state === 'show') {
      var tf = S.ts - T_FIN;
      for (i = 0; i < FLAME_T.length; i++) if (tf >= FLAME_T[i] && tf < FLAME_T[i] + 0.6) on = true;
    }
    if (on && !flameOn) FS.audio.flame();
    flameOn = on;
    if (on) {
      for (var e = 0; e < FLAME_X.length; e++) {
        var cnt = 46 * dt, n = (cnt | 0) + (R() < cnt % 1 ? 1 : 0);
        for (i = 0; i < n && fN < FMAX; i++) {
          var q = fN++;
          fX[q] = FLAME_X[e] + (R() - 0.5) * 0.45; fY[q] = 0.1; fZ[q] = FLAME_Z + (R() - 0.5) * 0.4;
          fVX[q] = (R() - 0.5) * 1.45; fVY[q] = 8.3 + R() * 6.7;
          fAge[q] = 0; fLife[q] = 0.45 + R() * 0.4; fS[q] = 0.83 + R() * 0.8;
        }
      }
    }
    for (i = 0; i < fN;) {
      fAge[i] += dt;
      if (fAge[i] >= fLife[i]) {
        fN--; fX[i] = fX[fN]; fY[i] = fY[fN]; fZ[i] = fZ[fN]; fVX[i] = fVX[fN]; fVY[i] = fVY[fN]; fAge[i] = fAge[fN]; fLife[i] = fLife[fN]; fS[i] = fS[fN];
        continue;
      }
      fVY[i] *= 1 - 1.6 * dt; fVX[i] += (R() - 0.5) * 13 * dt;
      fX[i] += fVX[i] * dt; fY[i] += fVY[i] * dt;
      i++;
    }
  }
  S.flames = flames;

  // ---- 炎とレーザー（フィナーレのみ。霧に当たって見える細い光の筋）----
  S.drawLasers = function (c, L) {
    var kz = Wt.kz;
    if (fN) {
      var PA = FS.PAL[FS.GOLD], PB = FS.PAL[FS.hueIdx(30)], PC = FS.PAL[FS.hueIdx(13)];
      c.globalCompositeOperation = 'lighter';
      for (var fi = 0; fi < fN; fi++) {
        var s = Cam.proj(fX[fi], fY[fi], fZ[fi]);
        if (s <= 0) continue;
        var lf = fAge[fi] / fLife[fi], sz = fS[fi] * Math.min(s, L.ppm * 1.3) * kz * (1.1 - 0.55 * lf);
        c.globalAlpha = (1 - lf) * 0.85;
        c.drawImage(lf < 0.3 ? PA.glow : lf < 0.62 ? PB.glow : PC.glow, Cam.X - sz, Cam.Y - sz * 1.3, sz * 2, sz * 2.6);
      }
      c.globalAlpha = 1;
    }
    if (S.laser < 0.02) return;
    var t = S.t, sc = L.ppm / 18;
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'butt';
    for (var sd = -1; sd <= 1; sd += 2) {
      if (Cam.proj(sd * 33, 0.3, 0) <= 0) continue;
      var ex = Cam.X, ey = Cam.Y;
      for (var b = 0; b < 4; b++) {
        var a = -sd * (0.28 + 0.24 * b + 0.2 * Math.sin(t * 0.9 + b * 1.3 + sd));
        if (Cam.proj(sd * 33 + Math.sin(a) * 160, 0.3 + Math.cos(a) * 160, 12) <= 0) continue;
        var P = FS.PAL[FS.hueIdx(t * 50 + b * 72 + (sd > 0 ? 36 : 0))];
        c.beginPath(); c.moveTo(ex, ey); c.lineTo(Cam.X, Cam.Y);
        c.globalAlpha = 0.13 * S.laser; c.strokeStyle = P.solid; c.lineWidth = 5 * sc; c.stroke();
        c.globalAlpha = 0.5 * S.laser; c.lineWidth = 1.2; c.stroke();
      }
    }
    c.globalAlpha = 1;
  };
})();
