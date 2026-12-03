/* ガラス吹き工房 — 音（WebAudio で合成。どれも小さく、やわらかく） */
(function (g) {
  'use strict';
  var GB = g.GB;
  var A = GB.audio = { ok: false };
  var ac, master, noiseBuf, roarG, breathG, breathF, rollG;
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1568.0, 1760.0];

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
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = noise(3);
      /* 炉のゴーッという低い音 */
      var r = loopNoise(0.5, 'lowpass', 260, 0.7, 0.0); roarG = r.g;
      roarG.gain.setTargetAtTime(0.07, ac.currentTime, 1.5);
      /* 息 */
      var b = loopNoise(1.0, 'bandpass', 900, 0.8, 0); breathG = b.g; breathF = b.f;
      /* 竿がローラーの上で転がる音 */
      var ro = loopNoise(0.6, 'bandpass', 380, 2.5, 0); rollG = ro.g;
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  /* ガラスのチーンという音（倍音がずれて重なる） */
  function bell(f, vol, when, dec) {
    var t = ac.currentTime + (when || 0);
    var ps = [1, 2.32, 4.25, 6.63], vs = [1, 0.45, 0.22, 0.1];
    for (var i = 0; i < ps.length; i++) {
      if (f * ps[i] > 15000) break;
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * ps[i] * (1 + (Math.random() - 0.5) * 0.004);
      env(gn, t, 0.003, (dec || 1.8) / (1 + i * 0.7), vol * vs[i]);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + (dec || 1.8) + 0.1);
    }
  }
  function burst(dur, f0, f1, q, vol, type, when) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, Math.min(0.05, dur * 0.3), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }

  A.breath = function (on) {
    if (!this.ok) return;
    var t = ac.currentTime;
    breathG.gain.cancelScheduledValues(t);
    breathG.gain.setTargetAtTime(on ? 0.16 : 0, t, on ? 0.06 : 0.12);
    breathF.frequency.setTargetAtTime(on ? 1100 : 700, t, 0.3);
  };
  A.spin = function (w) {
    if (!this.ok) return;
    rollG.gain.setTargetAtTime(Math.min(0.08, Math.abs(w) * 0.018), ac.currentTime, 0.08);
  };

  A.play = function (name, vol) {
    if (!this.ok) return;
    vol = vol === undefined ? 1 : vol;
    switch (name) {
      case 'puff': burst(0.45, 700, 1200, 0.8, 0.08 * vol); break;
      case 'tink': bell(SCALE[5 + ((Math.random() * 4) | 0)] * 1.5, 0.05 * vol, 0, 0.6); break;
      case 'pick': bell(SCALE[2], 0.08, 0, 1); bell(SCALE[4], 0.06, 0.08, 1); burst(0.4, 3000, 1500, 1.5, 0.05); break;
      case 'shape': bell(SCALE[0], 0.07, 0, 1.6); bell(SCALE[2], 0.06, 0.12, 1.6); bell(SCALE[4], 0.06, 0.24, 1.8); break;
      case 'cool':
        /* 冷めていくときのチリチリ */
        for (var i = 0; i < 14; i++) bell(SCALE[5 + ((Math.random() * 5) | 0)] * 1.5, 0.012 + Math.random() * 0.012, 0.4 + i * 0.55 + Math.random() * 0.3, 0.3);
        break;
      case 'done': bell(SCALE[0], 0.09, 0, 2.2); bell(SCALE[2], 0.07, 0.15, 2.2); bell(SCALE[4], 0.07, 0.3, 2.2); bell(SCALE[7], 0.06, 0.45, 2.6); break;
      case 'crack': bell(2400, 0.07, 0, 0.35); burst(0.08, 5000, 3000, 2, 0.08); break;
      case 'place': burst(0.12, 900, 500, 1.2, 0.08); bell(SCALE[3], 0.06, 0.05, 2.0); bell(SCALE[5], 0.05, 0.2, 2.2); break;
      case 'whoosh': burst(1.0, 400, 1200, 0.7, 0.07); break;
    }
  };
  /* 棚の花瓶をさわると、その花瓶の音（大きいほど低い） */
  A.chime = function (ci, len) {
    if (!this.ok) return;
    var f = SCALE[(ci * 2) % 6] * (19 / Math.max(12, len)) * 0.9;
    bell(f, 0.1, 0, 2.4); bell(f * 1.5, 0.04, 0.06, 1.6);
  };
})(window);
