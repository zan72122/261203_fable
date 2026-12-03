/* f09 まんげきょう — sound: glass grains touching become very soft bells in a
   pentatonic scale that belongs to the chamber in view. Nothing loud, nothing
   sudden. Everything is synthesised; there are no audio files.               */
(function () {
  'use strict';
  var K = window.K = window.K || {};
  var ac = null, master, bus, rattleGain, lastPing = 0, scale = null, ok = false;

  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function init() {
    if (ac) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = 0.5;
    var comp = ac.createDynamicsCompressor();
    master.connect(comp); comp.connect(ac.destination);
    bus = ac.createGain(); bus.connect(master);
    // a small soft room
    try {
      var len = (ac.sampleRate * 2.2) | 0, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (var c = 0; c < 2; c++) {
        var d = ir.getChannelData(c), lp = 0;
        for (var i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.35; d[i] = lp * Math.pow(1 - i / len, 2.8); }
      }
      var conv = ac.createConvolver(); conv.buffer = ir;
      var wet = ac.createGain(); wet.gain.value = 0.55;
      bus.connect(conv); conv.connect(wet); wet.connect(master);
    } catch (e) { /* dry is fine */ }
    // the dry whisper of grains sliding over each other
    var nl = ac.sampleRate * 2, nb = ac.createBuffer(1, nl, ac.sampleRate), nd = nb.getChannelData(0);
    for (var j = 0; j < nl; j++) nd[j] = Math.random() * 2 - 1;
    var ns = ac.createBufferSource(); ns.buffer = nb; ns.loop = true;
    var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.6;
    rattleGain = ac.createGain(); rattleGain.gain.value = 0;
    ns.connect(bp); bp.connect(rattleGain); rattleGain.connect(master); ns.start();
    ok = true;
  }

  function bell(freq, vel, when, dur) {
    if (!ok) return;
    var t = Math.max(ac.currentTime + 0.005, when || 0), g = ac.createGain(), peak = 0.085 * vel;
    dur = dur || 1.1;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var out = g;
    if (ac.createStereoPanner) { var pn = ac.createStereoPanner(); pn.pan.value = Math.random() * 1.2 - 0.6; g.connect(pn); out = pn; }
    out.connect(bus);
    [[1, 1, 1], [2.0, 0.2, 0.5], [3.01, 0.05, 0.25]].forEach(function (p) {
      var o = ac.createOscillator(), og = ac.createGain();
      o.type = 'sine'; o.frequency.value = freq * p[0];
      og.gain.setValueAtTime(p[1], t); og.gain.exponentialRampToValueAtTime(0.0001, t + dur * p[2]);
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
    });
  }

  K.Audio = {
    unlock: function () {
      init();
      if (ac && ac.state === 'suspended') ac.resume();
    },
    suspend: function () { if (ac && ac.state === 'running') ac.suspend(); },
    setScale: function (midi) { scale = midi; },
    // a grain of radius r (wheel units) landed with speed v
    hit: function (v, r) {
      if (!ok || !scale) return;
      var now = ac.currentTime;
      if (now - lastPing < 0.12) return;
      lastPing = now;
      var size = Math.max(0, Math.min(1, (0.06 - r) / 0.035));           // small grain -> high note
      var idx = Math.round(size * (scale.length - 3) + Math.random() * 2);
      bell(hz(scale[Math.max(0, Math.min(scale.length - 1, idx))]), Math.min(1, 0.25 + v * 0.5), 0, 0.9);
    },
    // a new chamber has come into view
    arrive: function (midi) {
      if (!ok) return;
      var t = ac.currentTime + 0.02, seq = [0, 2, 4, 5, 7];
      for (var i = 0; i < seq.length; i++) bell(hz(midi[seq[i]]), 0.75, t + i * 0.11, 1.9);
      bell(hz(midi[0] - 12), 0.6, t + seq.length * 0.11, 2.4);
    },
    tock: function () {
      if (!ok) return;
      var t = ac.currentTime + 0.005, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(85, t + 0.09);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
    },
    rattle: function (level) {
      if (!ok) return;
      rattleGain.gain.setTargetAtTime(Math.min(0.028, level), ac.currentTime, 0.08);
    }
  };
})();
