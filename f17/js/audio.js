/* アサガオ — 音（WebAudio で合成。どれも小さく、やわらかく） */
(function (g) {
  'use strict';
  var AG = g.AG;
  var A = AG.audio = { ok: false };
  var ac, master, noiseBuf, pourG, pourF, windG, crickG, birdT = 4, step = 0, lastT = {};
  /* ペンタトニック（ド レ ミ ソ ラ） */
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.55 + w * 0.45; d[i] = last; }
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
      master = ac.createGain(); master.gain.value = 0.5;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = noise(3);
      var p = loopNoise(1.0, 'bandpass', 1500, 0.9, 0); pourG = p.g; pourF = p.f;
      var w = loopNoise(0.4, 'lowpass', 600, 0.5, 0.012); windG = w.g;
      /* 夜の虫（高い音を細かく区切る） */
      var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 4300;
      var am = ac.createOscillator(); am.frequency.value = 22; var amG = ac.createGain(); amG.gain.value = 0.5;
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
  /* カリンバのような音 */
  function pluck(f, vol, when, dec) {
    var t = ac.currentTime + (when || 0);
    var o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain(), g2 = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 4.02;
    env(gn, t, 0.006, dec || 1.2, vol); env(g2, t, 0.004, 0.18, vol * 0.25);
    o.connect(gn); o2.connect(g2); gn.connect(master); g2.connect(master);
    o.start(t); o2.start(t); o.stop(t + (dec || 1.2) + 0.1); o2.stop(t + 0.3);
  }
  /* 鉄琴のような澄んだ音 */
  function bell(f, vol, when, dec) {
    var t = ac.currentTime + (when || 0);
    var ps = [1, 2.76, 5.4], vs = [1, 0.35, 0.12];
    for (var i = 0; i < 3; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * ps[i];
      env(gn, t, 0.004, (dec || 1.6) / (1 + i), vol * vs[i]);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + (dec || 1.6) + 0.1);
    }
  }
  function burst(dur, f0, f1, q, vol, type, when) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, Math.min(0.05, dur * 0.3), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }
  function chirp(when) {
    var t = ac.currentTime + when, o = ac.createOscillator(), gn = ac.createGain();
    var f = 2600 + Math.random() * 1400;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.3 + Math.random() * 0.3), t + 0.07);
    o.frequency.exponentialRampToValueAtTime(f * 0.9, t + 0.12);
    env(gn, t, 0.01, 0.11, 0.025); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.2);
  }

  A.play = function (name, k) {
    if (!this.ok) return;
    var now = ac.currentTime;
    if (lastT[name] && now - lastT[name] < 0.06) return;
    lastT[name] = now;
    switch (name) {
      case 'tap': pluck(SCALE[(Math.random() * 5 + 3) | 0], 0.05, 0, 0.6); break;
      case 'choose': pluck(SCALE[4], 0.08, 0); pluck(SCALE[7], 0.07, 0.09); break;
      case 'seedDrop': pluck(SCALE[9], 0.05, 0, 0.3); burst(0.25, 900, 500, 1, 0.05, 'bandpass', 0.15); break;
      case 'soil': burst(0.35, 700, 300, 0.8, 0.07, 'bandpass'); break;
      case 'swell': pluck(SCALE[2], 0.06, 0, 1.5); pluck(SCALE[4], 0.05, 0.25, 1.5); break;
      case 'root': pluck(SCALE[1], 0.05, 0, 1.2); pluck(SCALE[3], 0.04, 0.2, 1.2); break;
      case 'crack': burst(0.12, 1800, 900, 2, 0.05, 'bandpass'); pluck(SCALE[5], 0.06, 0.05); break;
      case 'coty': pluck(SCALE[5], 0.07, 0); pluck(SCALE[7], 0.06, 0.12); pluck(SCALE[9], 0.05, 0.24); break;
      case 'grow': step = (step + 1) % 8; pluck(SCALE[[2, 3, 4, 5, 4, 6, 7, 5][step]], 0.06, 0, 1.4); break;
      case 'leaf': burst(0.3, 3000, 1800, 0.7, 0.025, 'highpass'); pluck(SCALE[(5 + (Math.random() * 4) | 0)], 0.04, 0.05, 1.0); break;
      case 'capture': for (var i = 0; i < 5; i++) pluck(SCALE[3 + i], 0.05, i * 0.11, 1.2); break;
      case 'cloud': burst(0.9, 500, 1400, 0.6, 0.06, 'bandpass'); break;
      case 'sun': bell(SCALE[5], 0.04, 0, 2.5); bell(SCALE[7], 0.03, 0.12, 2.5); bell(SCALE[9], 0.025, 0.24, 2.5); break;
      case 'drip': pluck(1400 + Math.random() * 600, 0.02, 0, 0.15); break;
      case 'thunk': burst(0.18, 300, 120, 1, 0.12, 'lowpass'); pluck(SCALE[0] / 2, 0.08, 0, 0.4); break;
      case 'bud': pluck(SCALE[8], 0.035, 0, 0.8); break;
      case 'open': var n = (k || 0) % 6; bell(SCALE[4 + n], 0.05, 0, 2.2); break;
      case 'wilt': pluck(SCALE[4], 0.03, 0, 1.0); pluck(SCALE[2], 0.03, 0.15, 1.0); break;
      case 'pick': pluck(SCALE[6], 0.05, 0); burst(0.15, 2000, 1000, 1, 0.03); break;
      case 'split': burst(0.08, 2500, 1500, 3, 0.08, 'bandpass'); for (var j = 0; j < 5; j++) pluck(1800 + Math.random() * 800, 0.025, 0.08 + j * 0.06, 0.1); break;
      case 'seedIn': pluck(SCALE[7 + ((Math.random() * 3) | 0)], 0.04, 0, 0.5); break;
      case 'dusk': bell(SCALE[2], 0.03, 0, 3); bell(SCALE[0], 0.03, 0.4, 3); break;
      case 'dawn': for (var b = 0; b < 4; b++) chirp(0.1 + b * 0.18 + Math.random() * 0.1); bell(SCALE[5], 0.04, 0.3, 3); break;
      case 'flower': var cc = [5, 4, 7, 3, 9][k || 0] || 5; bell(SCALE[cc], 0.05, 0, 1.6); break;
      case 'photo': burst(0.06, 4000, 3000, 1, 0.06, 'highpass'); bell(SCALE[7], 0.04, 0.1, 1.5); break;
      case 'special': for (var m = 0; m < 4; m++) bell(SCALE[6 + m], 0.035, m * 0.09, 1.8); break;
      case 'squish': burst(0.25, 400, 900, 1.5, 0.06, 'bandpass'); break;
      case 'drop': pluck(SCALE[3], 0.03, 0, 0.6); break;
      case 'blip': pluck(SCALE[3], 0.035, 0, 0.5); break;
    }
  };

  /* 続く音：水・夜の虫・小鳥 */
  A.update = function (dt, st) {
    if (!this.ok) return;
    var t = ac.currentTime;
    pourG.gain.setTargetAtTime(st.pouring ? 0.11 : 0, t, 0.08);
    if (st.pouring) pourF.frequency.setTargetAtTime(1300 + Math.random() * 500, t, 0.05);
    crickG.gain.setTargetAtTime(st.night * 0.006, t, 0.5);
    windG.gain.setTargetAtTime(0.008 + (st.wind || 0) * 0.02, t, 0.5);
    if (st.day > 0.5) {
      birdT -= dt;
      if (birdT <= 0) { birdT = 6 + Math.random() * 9; var n = 1 + ((Math.random() * 3) | 0); for (var i = 0; i < n; i++) chirp(i * 0.16); }
    }
  };
})(window);
