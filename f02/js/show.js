'use strict';
/* 進行: しずかな池 → ポンプで押す（圧力↑＝水が高く）→ 満タンで巨大噴水ショー → しずかな池にもどる
   因果はひとつだけ:「機械が水を強く押し出すほど、水は高く上がる」 */
(function () {
  var TAU = FS.TAU, sstep = FS.sstep, clamp = FS.clamp;
  var Wt = FS.water;
  var S = FS.show = {
    state: 'calm',      // calm | pump | show | settle
    P: 0,               // 圧力 0..1
    t: 0, real: 0, ts: 0, calmT: 0, settleT: 0, lastTouch: 99,
    theme: 0, round: 0, auto: false,
    phi: Math.PI * 0.5, omega: 0, strokeFlash: 0, pressed: 0,
    laser: 0, gemHue: 195, level: 0, idle: 0, firstShowAt: -1
  };
  var burst = new Float32Array(40), burstC = 0, pulses = [];
  S.pulses = pulses;

  var T_B = 6, T_C = 13, T_D = 19, T_E = 26, T_F = 36, T_END = 41.5;
  var FIRST_AUTO = 22, FIRST_FORCE = 44, IDLE_AUTO = 38;
  S.SHOW_LEN = T_END;

  function win(ts, a, b) { return sstep((ts - a) / 1.0) * (1 - sstep((ts - b) / 1.0)); }
  function pulse(p) { p = p - Math.floor(p); var tri = 1 - Math.abs(2 * p - 1); return sstep(tri * 1.7 - 0.35); }

  var strokeCool = 0;
  function fireStroke() {
    S.strokeFlash = 1;
    pulses.push(0);
    if (pulses.length > 8) pulses.shift();
    FS.audio.stroke(S.P, S.state === 'show');
  }

  function startShow() {
    S.state = 'show'; S.ts = 0; S.P = 1; S.auto = false;
    if (S.firstShowAt < 0) S.firstShowAt = S.real;
    burstC = 0; for (var i = 0; i < burst.length; i++) burst[i] = 0;
    FS.audio.showStart(S.theme);
  }

  function onTap(x, y, L) {
    S.idle = 0;
    if (S.state === 'calm' || S.state === 'pump') {
      S.P = Math.min(1, S.P + 0.125);
      S.lastTouch = 0;                       // 短いタップでも、押した直後は圧力が下がらない
      // 1 タップ = ピストンのひと押し（押した瞬間に水が押し出されるのが見える）
      if (S.omega < TAU * 0.6) S.phi = Math.PI + Math.floor(S.phi / TAU) * TAU;
      S.omega = Math.max(S.omega, TAU * 2.0);
      if (strokeCool <= 0) { fireStroke(); strokeCool = 0.3; }
    } else if (S.state === 'show') {
      var row = Wt.row, sig = L.W * 0.075;
      for (var i = 0; i < row.length; i++) {
        var d = (row[i].x - x) / sig;
        burst[i] = Math.min(1.3, burst[i] + Math.exp(-d * d));
      }
      var dc = (L.cx - x) / (L.W * 0.12);
      burstC = Math.min(1.2, burstC + Math.exp(-dc * dc));
      FS.audio.tapNote(x / L.W);
    }
  }

  // ---- テーマごとの光の色 ----
  function rowPal(theme, u, ts, i, fin) {
    if (theme === 0 || fin > 0.5) {
      var sp = fin > 0.5 ? 70 : 24;
      return FS.hueIdx((u * 0.5 + 0.5) * 300 + ts * sp);
    }
    var w = Math.sin(TAU * (u * 0.9 + ts * 0.08));
    if (theme === 1) return (i % 5 === 2) ? FS.GOLD : FS.hueIdx(138 + 26 * w);          // エメラルドと金
    if (theme === 2) return (i % 5 === 2) ? FS.WHITE : FS.hueIdx(308 + 34 * w);         // ローズとアメジスト
    return (i % 5 === 2) ? FS.WHITE : FS.hueIdx(207 + 28 * w);                          // サファイアとアクア
  }
  var FANPAL = [-1, FS.GOLD, 0, 0], ARCHPAL = [FS.GOLD, 0, 0, FS.GOLD];

  function choreo(ts, dt, L) {
    var row = Wt.row, C = Wt.center, fans = Wt.fans, arches = Wt.arches;
    var th = S.theme, i, J;
    var wA = 1 - sstep((ts - T_B) / 1.0), wB = win(ts, T_B, T_C), wC = win(ts, T_C, T_D),
      wD = win(ts, T_D, T_E), wE = sstep((ts - T_E) / 1.0);
    var fin = wE;
    var pm = 1 + 0.025 * Math.sin(S.phi);
    var inp = FS.input, kb = Math.exp(-dt / 0.55);

    for (i = 0; i < row.length; i++) {
      J = row[i];
      var u = J.u, d = Math.abs(u);
      var hA = 15 * sstep((ts - 0.5 - d * 2.4) / 0.9);
      var hB = 15 * (0.5 + 0.45 * Math.sin(TAU * (u * 1.1 - (ts - T_B) * 0.42)));
      var hC = 2 + 12.5 * pulse((ts - T_C) / 1.6 + (i & 1) * 0.5);
      var hD = 11;
      var hE = 18 + 2.5 * Math.sin(TAU * (u * 2 - ts * 0.9));
      var h = hA * wA + hB * wB + hC * wC + hD * wD + hE * wE;
      var out = 1 - sstep((ts - T_F - (1 - d) * 2.2) / 1.4);
      // さわった所の近くは、もっと強く押し出される
      var infl = burst[i];
      for (var k = 0; k < inp.list.length; k++) {
        var dd = (J.x - inp.list[k].x) / (L.W * 0.075);
        infl += 0.6 * Math.exp(-dd * dd);
      }
      burst[i] *= kb;
      J.h = h * out * pm * (1 + 0.32 * Math.min(1.3, infl));
      J.ang = 0.27 * Math.sin(TAU * ((ts - T_D) * 0.45 - u * 0.9)) * wD;
      J.pal = rowPal(th, u, ts, i, fin);
      J.bright = 1;
    }

    var hc = 38 * wA * sstep(ts / 0.3) + (23 + 5 * Math.sin(ts * 1.3)) * wB + (12 + 24 * pulse((ts - T_C) / 3.0)) * wC + 27 * wD + 38 * wE;
    C.h = hc * (1 - sstep((ts - 38.4) / 1.8)) * (1 + 0.03 * Math.sin(S.phi)) * (1 + 0.1 * Math.min(1, burstC));
    burstC *= kb;
    C.pal = (th === 0) ? (ts < T_B ? FS.WHITE : FS.hueIdx(200 + ts * 26)) : (fin > 0.5 ? FS.hueIdx(ts * 60) : FS.WHITE);
    if (th === 0 && fin > 0.5) C.pal = FS.WHITE;
    C.ang = 0;

    var hf = 9 * sstep((ts - 2.5) / 1.0) * wA + 7 * wB + 11 * wD + 13 * wE;
    hf *= (1 - sstep((ts - T_F) / 1.5)) * pm;
    var open = 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(TAU * (ts - T_D) / 3.5));
    var spread = 0.84 * (wA + wB + wE + wD * open);
    for (i = 0; i < fans.length; i++) {
      J = fans[i];
      J.h = hf;
      J.ang = J.fa * spread + 0.16 * Math.sin(ts * 1.4 + J.side) * (wB + wD);
      J.pal = th === 0 || fin > 0.5 ? FS.hueIdx(ts * 30 + 150 + J.side * 60 + J.fa * 40)
        : FANPAL[th] ? FANPAL[th] : FS.hueIdx(th === 2 ? 275 : 185);
      J.bright = 1;
    }

    var wa = sstep((ts - 3.5) / 1.0) * wA + wB + wC + 1.08 * wE;
    wa *= (1 - sstep((ts - T_F) / 1.5)) * pm;
    for (i = 0; i < arches.length; i++) {
      J = arches[i];
      J.h = (Math.abs(J.xm) < 10 ? 11.4 : 6.35) * wa;
      J.ang = J.dir * 0.454;
      J.pal = th === 0 || fin > 0.5 ? FS.hueIdx(ts * 40 + i * 60)
        : ARCHPAL[th] ? ARCHPAL[th] : FS.hueIdx(th === 1 ? 160 : 335);
      J.bright = 1;
    }
    S.laser = wE * (1 - sstep((ts - T_F) / 1.2));
  }

  S.update = function (dt, L, rdt) {
    if (rdt === undefined) rdt = dt;
    S.t += dt; S.real += rdt; S.idle += rdt;
    var In = FS.input, touching = In.n > 0, jets = Wt.jets, i;
    while (In.taps.length) { var tp = In.taps.pop(); onTap(tp.x, tp.y, L); }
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
      for (i = 0; i < jets.length; i++) { jets[i].h = 0; }
      var C = Wt.center;
      C.h = 24 * S.P * (1 + 0.07 * Math.sin(S.phi));
      C.pal = FS.WHITE;                     // ポンプの間は「高さ」だけが変わる（光は白いまま）
      C.ang = 0; C.bright = 1;
      S.laser = 0;
      if (S.P >= 1 || (S.round === 0 && S.real > FIRST_FORCE)) startShow();
    } else if (S.state === 'show') {
      S.ts += dt;
      choreo(S.ts, dt, L);
      if (S.ts >= T_END) {
        S.state = 'settle'; S.settleT = 0;
        for (i = 0; i < jets.length; i++) jets[i].h = 0;
        FS.audio.showEnd();
      }
    } else { // settle
      S.settleT += dt;
      S.P = Math.max(0, 1 - S.settleT / 2.4);
      for (i = 0; i < jets.length; i++) jets[i].h = 0;
      if (S.settleT > 2.6) {
        S.state = 'calm'; S.P = 0; S.calmT = 0; S.idle = 0; S.lastTouch = 99; S.auto = false;
        S.round++; S.theme = S.round % 4;
        In.taps.length = 0;
      }
    }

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
  var fX = new Float32Array(FMAX), fY = new Float32Array(FMAX), fVX = new Float32Array(FMAX), fVY = new Float32Array(FMAX),
    fAge = new Float32Array(FMAX), fLife = new Float32Array(FMAX), fS = new Float32Array(FMAX);
  var FLAME_T = [0.7, 4.0, 7.3], FLAME_X = [-24.4, -8.2, 8.2, 24.4];
  function flames(dt, L) {
    var on = false, i, sc = L.ppm / 18;
    if (S.state === 'show') {
      var tf = S.ts - T_E;
      for (i = 0; i < FLAME_T.length; i++) if (tf >= FLAME_T[i] && tf < FLAME_T[i] + 0.6) on = true;
    }
    if (on && !flameOn) FS.audio.flame();
    flameOn = on;
    if (on) {
      for (var e = 0; e < FLAME_X.length; e++) {
        var cnt = 46 * dt, n = (cnt | 0) + (Math.random() < cnt % 1 ? 1 : 0);
        for (i = 0; i < n && fN < FMAX; i++) {
          var q = fN++;
          fX[q] = L.cx + FLAME_X[e] * L.ppm + (Math.random() - 0.5) * 8 * sc; fY[q] = L.base + 2;
          fVX[q] = (Math.random() - 0.5) * 26 * sc; fVY[q] = -(150 + Math.random() * 120) * sc;
          fAge[q] = 0; fLife[q] = 0.45 + Math.random() * 0.4; fS[q] = (15 + Math.random() * 14) * sc;
        }
      }
    }
    for (i = 0; i < fN;) {
      fAge[i] += dt;
      if (fAge[i] >= fLife[i]) { fN--; fX[i] = fX[fN]; fY[i] = fY[fN]; fVX[i] = fVX[fN]; fVY[i] = fVY[fN]; fAge[i] = fAge[fN]; fLife[i] = fLife[fN]; fS[i] = fS[fN]; continue; }
      fVY[i] *= 1 - 1.6 * dt; fVX[i] += (Math.random() - 0.5) * 240 * sc * dt;
      fX[i] += fVX[i] * dt; fY[i] += fVY[i] * dt;
      i++;
    }
  }
  S.flames = flames;

  // ---- レーザー（フィナーレのみ。霧に当たって見える細い光の筋）----
  S.drawLasers = function (c, L) {
    if (fN) {
      var PA = FS.PAL[FS.GOLD], PB = FS.PAL[FS.hueIdx(30)], PC = FS.PAL[FS.hueIdx(13)];
      c.globalCompositeOperation = 'lighter';
      for (var fi = 0; fi < fN; fi++) {
        var lf = fAge[fi] / fLife[fi], sz = fS[fi] * (1.1 - 0.55 * lf);
        c.globalAlpha = (1 - lf) * 0.85;
        c.drawImage(lf < 0.3 ? PA.glow : lf < 0.62 ? PB.glow : PC.glow, fX[fi] - sz, fY[fi] - sz * 1.3, sz * 2, sz * 2.6);
      }
      c.globalAlpha = 1;
    }
    if (S.laser < 0.02) return;
    var sc = L.ppm / 18, len = L.W * 0.9, t = S.t;
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'butt';
    for (var s = -1; s <= 1; s += 2) {
      var ex = L.cx + s * 33 * L.ppm, ey = L.base - 6 * sc;
      for (var b = 0; b < 4; b++) {
        var a = -s * (0.28 + 0.24 * b + 0.2 * Math.sin(t * 0.9 + b * 1.3 + s));
        var dx = Math.sin(a), dy = -Math.cos(a);
        var P = FS.PAL[FS.hueIdx(t * 50 + b * 72 + (s > 0 ? 36 : 0))];
        c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + dx * len, ey + dy * len);
        c.globalAlpha = 0.13 * S.laser; c.strokeStyle = P.solid; c.lineWidth = 5 * sc; c.stroke();
        c.globalAlpha = 0.5 * S.laser; c.lineWidth = 1.2; c.stroke();
      }
    }
    c.globalAlpha = 1;
  };
})();
