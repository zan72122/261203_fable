/* パラバルーン — 音（WebAudio で合成。穏やかに） */
(function (g) {
  'use strict';
  var PB = g.PB;
  var A = PB.Audio = { ctx: null, ok: false };
  var ac, master, windG, windF, rustG, noiseBuf, clapBuf, lastStep = -1, birdT = 3, ambG;
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function makeNoise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), i, last = 0;
    for (i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  /* 見ている人たちの、やさしい拍手 */
  function makeClap(sec) {
    var sr = ac.sampleRate, n = (sr * sec) | 0, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), i, k;
    var claps = 520;
    for (k = 0; k < claps; k++) {
      var t = Math.pow(Math.random(), 0.85) * (sec - 0.1), env = Math.sin(Math.min(1, t / sec * 1.05) * Math.PI);
      var st = (t * sr) | 0, len = (sr * (0.006 + Math.random() * 0.008)) | 0, amp = (0.25 + Math.random() * 0.5) * (0.25 + 0.75 * env);
      for (i = 0; i < len && st + i < n; i++) d[st + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / len * 4.5);
    }
    return b;
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = this.ctx = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = makeNoise(2.5); clapBuf = makeClap(3.6);
      /* 風（空気が流れる音） */
      var src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 420; windF.Q.value = 0.7;
      windG = ac.createGain(); windG.gain.value = 0;
      src.connect(windF); windF.connect(windG); windG.connect(master); src.start();
      /* 布のさらさら */
      var src2 = ac.createBufferSource(); src2.buffer = noiseBuf; src2.loop = true; src2.playbackRate.value = 1.7;
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
      rustG = ac.createGain(); rustG.gain.value = 0;
      src2.connect(hp); hp.connect(rustG); rustG.connect(master); src2.start();
      /* そとの空気 */
      var src3 = ac.createBufferSource(); src3.buffer = noiseBuf; src3.loop = true; src3.playbackRate.value = 0.5;
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      ambG = ac.createGain(); ambG.gain.value = 0.02;
      src3.connect(lp); lp.connect(ambG); ambG.connect(master); src3.start();
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };

  A.pause = function (hidden) {
    if (!this.ok) return;
    try { if (hidden) ac.suspend(); else ac.resume(); } catch (e) {}
  };

  /* やわらかい鉄琴のような音 */
  function note(f, vol, when, dur) {
    if (!A.ok) return;
    var t = ac.currentTime + (when || 0), d = dur || 1.1;
    var gn = ac.createGain(); gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol, t + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    gn.connect(master);
    var parts = [[1, 1], [2, 0.28], [3.01, 0.08]];
    for (var i = 0; i < parts.length; i++) {
      var o = ac.createOscillator(), pg = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * parts[i][0]; pg.gain.value = parts[i][1];
      o.connect(pg); pg.connect(gn); o.start(t); o.stop(t + d + 0.05);
    }
  }
  function pad(fs, vol, when, dur) {
    if (!A.ok) return;
    var t = ac.currentTime + (when || 0);
    var gn = ac.createGain(); gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(vol, t + 0.5); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    gn.connect(master);
    for (var i = 0; i < fs.length; i++) {
      var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = fs[i];
      o.connect(gn); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  /* 木をたたくような短い音 */
  function tok(f, vol) {
    if (!A.ok) return;
    var t = ac.currentTime, o = ac.createOscillator(), gn = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.04, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.3);
  }
  /* ふわっと風がすいこまれる音 */
  function whoosh(vol) {
    if (!A.ok) return;
    var t = ac.currentTime, src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
    src.buffer = noiseBuf; bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(320, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.35); bp.frequency.exponentialRampToValueAtTime(500, t + 0.7);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.12); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    src.connect(bp); bp.connect(gn); gn.connect(master); src.start(t, Math.random() * 1.5); src.stop(t + 0.8);
  }
  function chirp(when) {
    var t = ac.currentTime + when, i;
    for (i = 0; i < 3; i++) {
      var o = ac.createOscillator(), gn = ac.createGain(), t0 = t + i * 0.13, f = 2900 + Math.random() * 900;
      o.type = 'sine'; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * 1.25, t0 + 0.05);
      o.frequency.exponentialRampToValueAtTime(f * 0.9, t0 + 0.09);
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.013, t0 + 0.015); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + 0.12);
    }
  }

  A.event = function (name, v) {
    if (!this.ok) return;
    var i, t;
    switch (name) {
      case 'lift': note(SCALE[3], 0.10, 0, 0.9); lastStep = -1; break;
      case 'whistle':                    // 先生の合図（やさしい2音）
        for (i = 0; i < 2; i++) {
          t = ac.currentTime + i * 0.2;
          var o = ac.createOscillator(), gn = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
          o.type = 'sine'; o.frequency.value = 1560; lfo.frequency.value = 24; lg.gain.value = 26;
          lfo.connect(lg); lg.connect(o.frequency);
          gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.045, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
          o.connect(gn); gn.connect(master); o.start(t); lfo.start(t); o.stop(t + 0.17); lfo.stop(t + 0.17);
        }
        break;
      case 'giant':
        [5, 7, 8, 10].forEach(function (s, k) { note(SCALE[s], 0.11, 0.05 + k * 0.11, 1.8); });
        note(SCALE[10] * 1.5, 0.05, 0.55, 2.2);
        pad([130.81, 196.0, 329.63], 0.05, 0, 3.8);
        var cs = ac.createBufferSource(); cs.buffer = clapBuf;
        var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.6;
        var cg = ac.createGain(); cg.gain.value = 0.13;
        cs.connect(bp); bp.connect(cg); cg.connect(master); cs.start(ac.currentTime + 0.25);
        break;
      case 'seal': note(SCALE[2], 0.07, 0, 0.8); note(SCALE[0], 0.07, 0.12, 1.0); break;
      case 'thump':                       // 縁を地面におろす「ぽふっ」
        var o2 = ac.createOscillator(), g2 = ac.createGain(); t = ac.currentTime;
        o2.type = 'sine'; o2.frequency.setValueAtTime(110, t); o2.frequency.exponentialRampToValueAtTime(55, t + 0.22);
        g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o2.connect(g2); g2.connect(master); o2.start(t); o2.stop(t + 0.32);
        break;
      case 'poke':
        var o3 = ac.createOscillator(), g3 = ac.createGain(); t = ac.currentTime;
        var f0 = 150 + (v || 0) * 60;
        o3.type = 'sine'; o3.frequency.setValueAtTime(f0, t); o3.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + 0.07); o3.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + 0.3);
        g3.gain.setValueAtTime(0.0001, t); g3.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        o3.connect(g3); g3.connect(master); o3.start(t); o3.stop(t + 0.4);
        note(SCALE[5 + ((Math.random() * 5) | 0)], 0.05, 0.02, 0.7);
        break;
      case 'reset': note(SCALE[4], 0.06, 0, 1.2); note(SCALE[2], 0.06, 0.25, 1.2); note(SCALE[0], 0.06, 0.5, 1.6); break;
      /* 予兆：腰を落とした色の音を、低く小さく「とん」（色ごとに音の高さが決まっている） */
      case 'omen':
        tok(SCALE[Math.min(7, v | 0)] * 0.5, (arguments[2] || 1) >= 1 ? 0.07 : 0.035);
        break;
      /* 波：その色（一周する波では順番）の音を明るく＋布の下へ風がすいこまれる音 */
      case 'wave':
        note(SCALE[Math.min(10, v | 0)], 0.085 * Math.min(1.3, arguments[2] || 1), 0, 1.1);
        whoosh(0.05 * Math.min(1.4, arguments[2] || 1));
        break;
      case 'meet':                        // 両側からの波が出会った
        note(SCALE[5], 0.09, 0, 1.4); note(SCALE[7], 0.08, 0.02, 1.4); note(SCALE[9], 0.06, 0.12, 1.6);
        break;
      case 'bonus':                       // 予想があたった：きらきら
        for (i = 0; i < 4; i++) note(SCALE[6 + i] * 2, 0.03, 0.18 + i * 0.07, 0.5);
        break;
      case 'gather':                      // みんなで腰を落とす：やわらかい低い和音で「せーの…」
        pad([130.81, 164.81, 196.0], 0.035, 0, 2.6);
        tok(SCALE[0] * 0.5, 0.06);
        break;
    }
  };

  /* 毎コマ：流れの量 → 風の音、布の動き → さらさら、ふくらみ → 音階 */
  A.update = function (dt, cloth, G) {
    if (!this.ok) return;
    var t = ac.currentTime;
    var q = Math.abs(cloth.Q), open = cloth.rimZ > 0.2 ? 1 : 0;
    var wv = Math.min(0.20, q * 0.0011) * open + (G.mode === 'reset' && cloth.apex > 0.3 ? 0.035 : 0);
    windG.gain.setTargetAtTime(wv, t, 0.12);
    windF.frequency.setTargetAtTime(cloth.Q >= 0 ? 380 + Math.min(700, q * 2.4) : 300, t, 0.2);
    var sp = Math.abs(G.rimSpeed || 0);
    rustG.gain.setTargetAtTime(Math.min(0.05, sp * 0.03 + Math.min(0.012, q * 0.00006)), t, 0.08);
    if (G.mode === 'lift') {
      var st = Math.floor(G.A * 8);
      if (st > lastStep && st >= 1 && st <= 7) { note(SCALE[st], 0.085, 0, 1.0); }
      if (st > lastStep) lastStep = st;
    }
    birdT -= dt;
    if (birdT <= 0) { birdT = 5 + Math.random() * 8; chirp(0); if (Math.random() < 0.5) chirp(0.5); }
  };
})(window);
