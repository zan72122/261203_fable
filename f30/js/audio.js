/* ろくろ陶芸 — 音（WebAudio で合成。どれも小さく、やわらかく） */
(function (g) {
  'use strict';
  var RK = g.RK;
  var A = RK.audio = { ok: false };
  var ac, master, noiseBuf, motorG, motorO1, motorO2, motorF, whirG, whirF, squishG, squishF, carveG, carveF;
  var SCALE = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  function loopNoise(rate, type, f, q) {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = 0;
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start();
    return { g: gn, f: fl };
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state !== 'running') { try { ac.resume(); } catch (e) {} } return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      /* iOS：無音を一度鳴らしておく */
      var sb = ac.createBuffer(1, 1, 22050), ss = ac.createBufferSource(); ss.buffer = sb; ss.connect(ac.destination); ss.start(0);
      noiseBuf = noise(3);
      /* モーター（低いうなり） */
      motorF = ac.createBiquadFilter(); motorF.type = 'lowpass'; motorF.frequency.value = 240; motorF.Q.value = 0.8;
      motorG = ac.createGain(); motorG.gain.value = 0;
      motorO1 = ac.createOscillator(); motorO1.type = 'sawtooth'; motorO1.frequency.value = 48;
      motorO2 = ac.createOscillator(); motorO2.type = 'sine'; motorO2.frequency.value = 96;
      var g2 = ac.createGain(); g2.gain.value = 0.6;
      motorO1.connect(motorF); motorO2.connect(g2); g2.connect(motorF); motorF.connect(motorG); motorG.connect(master);
      motorO1.start(); motorO2.start();
      var w = loopNoise(0.5, 'bandpass', 520, 0.8); whirG = w.g; whirF = w.f;
      var sq = loopNoise(0.7, 'bandpass', 600, 1.4); squishG = sq.g; squishF = sq.f;
      var cv = loopNoise(1.0, 'highpass', 2600, 0.7); carveG = cv.g; carveF = cv.f;
      this.ok = true;
      if (ac.state !== 'running') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  /* 続く音：毎フレーム呼ぶ */
  A.loops = function (spin, squish, carve) {
    if (!this.ok) return;
    var t = ac.currentTime;
    motorG.gain.setTargetAtTime(0.05 * spin, t, 0.12);
    motorO1.frequency.setTargetAtTime(38 + 26 * spin, t, 0.2);
    motorO2.frequency.setTargetAtTime(76 + 52 * spin, t, 0.2);
    whirG.gain.setTargetAtTime(0.03 * spin, t, 0.15);
    whirF.frequency.setTargetAtTime(300 + 500 * spin, t, 0.2);
    squishG.gain.setTargetAtTime(0.16 * squish, t, 0.05);
    squishF.frequency.setTargetAtTime(380 + 500 * Math.random() + 300 * squish, t, 0.03);
    carveG.gain.setTargetAtTime(0.05 * carve, t, 0.05);
  };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(f, vol, when, dec, type, f2) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dec);
    env(gn, t, 0.005, dec, vol); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dec + 0.05);
  }
  function burst(vol, when, dur, type, f, q, f2) {
    var t = ac.currentTime + (when || 0), s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q || 1;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    var gn = ac.createGain(); env(gn, t, 0.01, dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }
  /* カリンバのような音 */
  function pluck(f, vol, when) { tone(f, vol, when, 1.3, 'sine'); tone(f * 4.01, vol * 0.18, when, 0.2, 'sine'); }

  var last = {};
  A.play = function (name, p) {
    if (!this.ok) return;
    var now = ac.currentTime;
    if (last[name] && now - last[name] < 0.05) return;
    last[name] = now;
    switch (name) {
      case 'start': tone(90, 0.12, 0, 0.25, 'sine', 60); burst(0.05, 0, 0.08, 'bandpass', 1800, 2); break;
      case 'squeeze':
        burst(0.12, 0, 0.7, 'bandpass', 2200, 1.2, 900);
        for (var i = 0; i < 6; i++) tone(900 + Math.random() * 900, 0.04, 0.15 + i * 0.09, 0.08, 'sine', 400);
        break;
      case 'dip': burst(0.1, 0, 0.25, 'bandpass', 700, 1.5, 300); tone(320, 0.05, 0.02, 0.12, 'sine', 180); break;
      case 'drip': tone(700 + Math.random() * 700, 0.05 * (p || 1), 0, 0.07, 'sine', 350); break;
      case 'splash': burst(0.06, 0, 0.12, 'bandpass', 1500, 1.2); break;
      case 'plop': tone(120, 0.32, 0, 0.32, 'sine', 55); burst(0.14, 0, 0.18, 'lowpass', 500, 0.8); break;
      case 'formed':
        var base = [0, 2, 4, 7];
        for (var j = 0; j < base.length; j++) pluck(SCALE[base[j]], 0.11, j * 0.13);
        break;
      case 'knock': tone(520, 0.12, 0, 0.12, 'triangle', 380); burst(0.06, 0, 0.05, 'bandpass', 1200, 2); tone(780, 0.05, 0.09, 0.1, 'triangle', 600); break;
      case 'wire': burst(0.1, 0, 0.9, 'bandpass', 3000, 3, 1200); break;
      case 'tink': var f = SCALE[(p | 0) % SCALE.length] * 2; tone(f, 0.07, 0, 0.6, 'sine'); tone(f * 2.76, 0.025, 0, 0.25, 'sine'); break;
      case 'blip': pluck(SCALE[(p | 0) % SCALE.length], 0.06, 0); break;
      case 'dry': for (var m = 0; m < 3; m++) pluck(SCALE[[5, 4, 2][m]], 0.06, m * 0.3); break;
      case 'shelf': pluck(SCALE[2], 0.1, 0); pluck(SCALE[4], 0.09, 0.12); pluck(SCALE[7], 0.08, 0.24); break;
    }
  };
})(window);
