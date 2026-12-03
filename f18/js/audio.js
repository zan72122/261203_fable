/* 火山の噴火 — 音（WebAudio で合成。こわくならないよう、低く・やわらかく・小さく） */
(function (g) {
  'use strict';
  var VO = g.VO;
  var A = VO.audio = { ok: false };
  var ac, master, noiseBuf, windG, waveG, waveF, roarG, roarF, steamG, crickG, birdT = 3, lastT = {}, crackleT = 0;
  /* ペンタトニック（ド レ ミ ソ ラ） */
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  function loopNoise(rate, type, f, q, gain) {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = gain;
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start();
    return { g: gn, f: fl };
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = noise(4);
      windG = loopNoise(0.35, 'lowpass', 500, 0.4, 0.012).g;
      var w = loopNoise(0.6, 'bandpass', 420, 0.5, 0.0); waveG = w.g; waveF = w.f;
      var r = loopNoise(0.25, 'lowpass', 120, 0.8, 0); roarG = r.g; roarF = r.f;
      steamG = loopNoise(1.0, 'highpass', 2600, 0.4, 0).g;
      /* 夜の虫 */
      var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 4200;
      var am = ac.createOscillator(); am.frequency.value = 19; var amG = ac.createGain(); amG.gain.value = 0.5;
      var base = ac.createGain(); base.gain.value = 0.5; am.connect(amG); amG.connect(base.gain);
      crickG = ac.createGain(); crickG.gain.value = 0;
      o.connect(base); base.connect(crickG); crickG.connect(master); o.start(); am.start();
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function pluck(f, vol, when, dec) {
    var t = ac.currentTime + (when || 0);
    var o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain(), g2 = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 3.01;
    env(gn, t, 0.006, dec || 1.0, vol); env(g2, t, 0.004, 0.15, vol * 0.2);
    o.connect(gn); o2.connect(g2); gn.connect(master); g2.connect(master);
    o.start(t); o2.start(t); o.stop(t + (dec || 1.0) + 0.1); o2.stop(t + 0.3);
  }
  function bell(f, vol, when, dec) {
    var t = ac.currentTime + (when || 0), ps = [1, 2.76, 5.4], vs = [1, 0.3, 0.1];
    for (var i = 0; i < 3; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * ps[i];
      env(gn, t, 0.005, (dec || 1.8) / (1 + i), vol * vs[i]);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + (dec || 1.8) + 0.1);
    }
  }
  function burst(dur, f0, f1, q, vol, type, when, att) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, att || Math.min(0.05, dur * 0.3), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master);
    s.start(t, Math.random() * 3); s.stop(t + dur + (att || 0.05) + 0.1);
  }
  function low(f0, f1, dur, vol, when, att) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(gn, t, att || 0.08, dur, vol); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + (att || 0.08) + 0.1);
  }
  function chirp(when) {
    var t = ac.currentTime + when, o = ac.createOscillator(), gn = ac.createGain();
    var f = 2500 + Math.random() * 1500;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.07); o.frequency.exponentialRampToValueAtTime(f * 0.9, t + 0.12);
    env(gn, t, 0.01, 0.11, 0.02); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.2);
  }

  var cnote = 0;
  A.play = function (name, k) {
    if (!this.ok) return;
    var now = ac.currentTime;
    if (lastT[name] && now - lastT[name] < 0.07) return;
    lastT[name] = now;
    k = k || 0;
    switch (name) {
      case 'crack':
        for (var i = 0; i < 3; i++) burst(0.05, 2400 + Math.random() * 1500, 1200, 3, 0.035, 'bandpass', i * 0.035);
        cnote = (cnote + 1 + ((Math.random() * 2) | 0)) % 6;
        pluck(SCALE[[0, 2, 3, 4, 5, 7][cnote]] * 0.5, 0.05, 0.02, 0.9);
        break;
      case 'hiss': burst(0.7, 4000, 2500, 0.6, 0.025, 'highpass', 0, 0.1); break;
      case 'rumble': burst(1.6 + k, 140, 60, 0.7, 0.1 + k * 0.08, 'lowpass', 0, 0.3); low(48, 36, 1.4 + k, 0.08 + k * 0.05, 0, 0.3); break;
      case 'erupt':
        low(62, 32, 2.6, 0.22, 0, 0.05);
        burst(2.4, 400, 90, 0.6, 0.22, 'lowpass', 0, 0.06);
        burst(3.5, 1800, 500, 0.5, 0.05, 'bandpass', 0.2, 0.4);
        for (var b = 0; b < 5; b++) bell(SCALE[5 + b % 4] * 0.5, 0.025, 0.6 + b * 0.18, 2.2);
        break;
      case 'boom': low(55, 38, 1.2, 0.1 * (0.5 + k), 0, 0.05); burst(1.0, 300, 90, 0.6, 0.08 * (0.5 + k), 'lowpass'); break;
      case 'whoosh':
        burst(0.9, 600, 1800, 0.8, 0.07, 'bandpass', 0, 0.08);
        for (var j = 0; j < 4; j++) pluck(SCALE[4 + ((Math.random() * 6) | 0)], 0.03, 0.15 + j * 0.09, 0.6);
        break;
      case 'wave': burst(0.8, 900, 400, 0.6, 0.05, 'bandpass', 0, 0.2); break;
      case 'morning':
        bell(SCALE[5], 0.05, 0, 3); bell(SCALE[7], 0.04, 0.3, 3); bell(SCALE[9], 0.035, 0.6, 3);
        for (var c = 0; c < 4; c++) chirp(1.0 + c * 0.2);
        break;
      case 'sizzle': burst(0.25, 3500, 2000, 1.2, 0.02 + k * 0.02, 'bandpass'); break;
    }
  };

  /* 続く音 */
  A.update = function (dt, st) {
    if (!this.ok) return;
    var t = ac.currentTime;
    waveG.gain.setTargetAtTime(0.018 + 0.012 * Math.sin(st.time * 0.7) * Math.sin(st.time * 0.31), t, 0.3);
    roarG.gain.setTargetAtTime(0.12 * st.roar, t, 0.4);
    roarF.frequency.setTargetAtTime(90 + 60 * st.roar, t, 0.5);
    steamG.gain.setTargetAtTime(Math.min(0.03, st.steam * 0.006), t, 0.5);
    crickG.gain.setTargetAtTime(st.night * 0.004, t, 0.8);
    windG.gain.setTargetAtTime(0.01 + st.day * 0.006, t, 0.6);
    if (st.day > 0.6 && !st.roar) {
      birdT -= dt;
      if (birdT <= 0) { birdT = 5 + Math.random() * 8; var n = 1 + ((Math.random() * 3) | 0); for (var i = 0; i < n; i++) chirp(i * 0.15); }
    }
    if (st.lava > 0.05) {
      crackleT -= dt;
      if (crackleT <= 0) { crackleT = 0.08 + Math.random() * 0.35; burst(0.03, 2000 + Math.random() * 2500, 1200, 4, 0.012 + st.lava * 0.01, 'bandpass'); }
    }
  };
})(window);
