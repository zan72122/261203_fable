/* 湖の結氷 — 音（WebAudio で合成。小さく、やわらかく） */
(function (g) {
  'use strict';
  var KO = g.KO;
  var A = KO.audio = { ok: false };
  var ac, master, echoIn, noiseBuf, waterG, waterF, windG, windF, scrapeG, scrapeF, lastT = {}, birdT = 3;
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1568.0];

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.4 + w * 0.6; d[i] = last; }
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
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      /* 凍った湖の広がりを感じるこだま */
      echoIn = ac.createGain(); echoIn.gain.value = 1;
      var dl = ac.createDelay(1); dl.delayTime.value = 0.19;
      var fb = ac.createGain(); fb.gain.value = 0.38;
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      var wet = ac.createGain(); wet.gain.value = 0.5;
      echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
      noiseBuf = noise(3);
      var w = loopNoise(0.7, 'bandpass', 650, 0.7, 0); waterG = w.g; waterF = w.f;
      var wi = loopNoise(0.35, 'lowpass', 500, 0.4, 0.01); windG = wi.g; windF = wi.f;
      var sc = loopNoise(1.2, 'bandpass', 4200, 1.2, 0); scrapeG = sc.g; scrapeF = sc.f;
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function bell(f, vol, when, dec, echo) {
    var t = ac.currentTime + (when || 0), ps = [1, 2.76, 5.4], vs = [1, 0.3, 0.1];
    for (var i = 0; i < 3; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * ps[i];
      env(gn, t, 0.004, (dec || 1.6) / (1 + i), vol * vs[i]);
      o.connect(gn); gn.connect(master); if (echo) gn.connect(echoIn);
      o.start(t); o.stop(t + (dec || 1.6) + 0.1);
    }
  }
  function burst(dur, f0, f1, q, vol, type, when, echo) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, Math.min(0.05, dur * 0.3), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master); if (echo) gn.connect(echoIn);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }
  /* 氷が鳴る「ピューン」（高い音から低い音へすべり落ちる） */
  function sing(vol, when, f0, f1, dur) {
    var t = ac.currentTime + (when || 0);
    var o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain(), g2 = ac.createGain();
    o.type = 'sine'; o2.type = 'triangle';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o2.frequency.setValueAtTime(f0 * 1.5, t); o2.frequency.exponentialRampToValueAtTime(f1 * 1.5, t + dur * 0.8);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env(g2, t, 0.01, dur * 0.6, vol * 0.25);
    o.connect(gn); o2.connect(g2); gn.connect(master); g2.connect(master); gn.connect(echoIn); g2.connect(echoIn);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  /* 低いきしみ（やさしく） */
  function creak(vol, when, dur) {
    var t = ac.currentTime + (when || 0);
    var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(85 + Math.random() * 40, t);
    o.frequency.linearRampToValueAtTime(70 + Math.random() * 60, t + dur);
    var lfo = ac.createOscillator(); lfo.frequency.value = 14 + Math.random() * 10; var lg = ac.createGain(); lg.gain.value = 12;
    lfo.connect(lg); lg.connect(o.frequency);
    var fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 520; fl.Q.value = 2;
    var gn = ac.createGain(); env(gn, t, dur * 0.3, dur * 0.7, vol);
    o.connect(fl); fl.connect(gn); gn.connect(master); gn.connect(echoIn);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  }
  function thump(vol, when) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.6);
    env(gn, t, 0.02, 0.9, vol); o.connect(gn); gn.connect(master); gn.connect(echoIn); o.start(t); o.stop(t + 1.1);
    burst(0.5, 300, 120, 0.8, vol * 0.5, 'lowpass', when, true);
  }
  function chirp(when) {
    var t = ac.currentTime + when, o = ac.createOscillator(), gn = ac.createGain();
    var f = 3200 + Math.random() * 1400;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.75, t + 0.09);
    env(gn, t, 0.008, 0.09, 0.02); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.15);
  }

  A.play = function (name, k) {
    if (!this.ok) return;
    var now = ac.currentTime;
    if (lastT[name] && now - lastT[name] < 0.07) return;
    lastT[name] = now;
    var i;
    switch (name) {
      case 'gust': burst(1.0, 380 + Math.random() * 200, 1300 + Math.random() * 500, 0.7, 0.09 * (k || 1), 'bandpass'); burst(0.7, 2500, 5000, 0.5, 0.015, 'highpass', 0.1); break;
      case 'crystal': bell(SCALE[8 + ((Math.random() * 6) | 0)] * 2, 0.012, 0, 1.0, true); break;
      case 'freeze': for (i = 0; i < 5; i++) burst(0.012, 5000, 3000, 2, 0.02 + Math.random() * 0.02, 'highpass', Math.random() * 0.35); break;
      case 'full':
        bell(SCALE[5], 0.05, 0, 3, true); bell(SCALE[7], 0.04, 0.15, 3, true); bell(SCALE[9], 0.035, 0.3, 3, true); bell(SCALE[12], 0.025, 0.45, 3, true);
        sing(0.05, 0.9, 2600, 220, 0.7); break;
      case 'sing': sing(0.045 * (k || 1), 0, 1800 + Math.random() * 1800, 160 + Math.random() * 160, 0.35 + Math.random() * 0.35);
        if (Math.random() < 0.5) sing(0.03 * (k || 1), 0.12 + Math.random() * 0.1, 2200 + Math.random() * 1000, 200, 0.4); break;
      case 'creak': creak(0.05 * (k || 1), 0, 0.5 + Math.random() * 0.5); break;
      case 'crack': burst(0.03, 3500, 2000, 1.5, 0.08, 'highpass', 0, true); for (i = 0; i < 4; i++) burst(0.01, 4000, 2500, 2, 0.03, 'highpass', 0.03 + Math.random() * 0.15); break;
      case 'boom': thump(0.12, 0); sing(0.04, 0.05, 1500, 120, 1.1); break;
      case 'tap': burst(0.02, 4200, 2500, 1.5, 0.07, 'highpass', 0, true); sing(0.04, 0.02, 2400 + Math.random() * 1200, 300, 0.3); break;
      case 'sunrise': for (i = 0; i < 5; i++) bell(SCALE[5 + i], 0.03, i * 0.22, 2.5, true); break;
      case 'twinkle': bell(SCALE[9 + ((Math.random() * 5) | 0)] * 2, 0.01, 0, 0.6, true); break;
      case 'blip': bell(SCALE[7], 0.02, 0, 0.6, false); break;
    }
  };

  /* 続く音：水のさざめき・風・スケートの刃・小鳥 */
  A.update = function (dt, st) {
    if (!this.ok) return;
    var t = ac.currentTime;
    var lap = st.open * (0.03 + 0.025 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1));
    waterG.gain.setTargetAtTime(Math.max(0, lap), t, 0.3);
    waterF.frequency.setTargetAtTime(550 + 250 * Math.sin(t * 0.5), t, 0.5);
    windG.gain.setTargetAtTime(0.008 + st.rough * 0.04, t, 0.3);
    windF.frequency.setTargetAtTime(420 + st.rough * 500, t, 0.3);
    scrapeG.gain.setTargetAtTime(Math.min(0.09, st.scrape * 0.08), t, 0.05);
    scrapeF.frequency.setTargetAtTime(3500 + st.scrape * 2000, t, 0.1);
    if (st.day > 0.6) {
      birdT -= dt;
      if (birdT <= 0) { birdT = 7 + Math.random() * 10; var n = 2 + ((Math.random() * 3) | 0); for (var i = 0; i < n; i++) chirp(i * 0.14); }
    }
  };
})(window);
