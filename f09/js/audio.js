/* f09 まんげきょう — sound: glass grains touching become very soft bells in a
   pentatonic scale that belongs to the chamber in view. Nothing loud, nothing
   sudden. Everything is synthesised; there are no audio files.               */
(function () {
  'use strict';
  var K = window.K = window.K || {};
  var ac = null, master, bus, rattleGain, seaGain = null, lastPing = 0, scale = null, ok = false;
  var memo = [];                                   // the last few seconds of bells, for the medals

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

  function bell(freq, vel, when, dur, keep) {
    if (!ok) return;
    var t = Math.max(ac.currentTime + 0.005, when || 0), g = ac.createGain(), peak = 0.085 * vel;
    if (keep !== false) { memo.push([freq, vel, t, dur || 1.1]); if (memo.length > 64) memo.shift(); }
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
    },
    // a grain dropped in through the little window
    drop: function (r) {
      if (!ok || !scale) return;
      var i = Math.max(0, Math.min(scale.length - 1, Math.round((0.06 - (r || 0.045)) / 0.03 * 5) + 2));
      bell(hz(scale[i] + 12), 0.5, 0, 0.7);
    },
    // a piece of sea glass picked up from the sand
    pick: function (k) {
      if (!ok) return;
      var t = ac.currentTime + 0.01, b = 84 + (k || 0) % 5;
      bell(hz(b), 0.55, t, 0.9); bell(hz(b + 7), 0.45, t + 0.09, 1.2);
    },
    // the lens: a soft shutter, then a little chord
    shutter: function () {
      if (!ok) return;
      noise(0.07, 2600, 0.12); var t = ac.currentTime + 0.08, sc = scale || [72, 74, 76, 79, 81];
      bell(hz(sc[0] + 12), 0.4, t, 1.4, false); bell(hz(sc[2] + 12), 0.35, t + 0.05, 1.4, false); bell(hz(sc[4] + 12), 0.3, t + 0.1, 1.6, false);
    },
    whoosh: function (len) { if (ok) noise(len || 0.6, 900, 0.09, true); },
    kiln: function () { if (ok) { noise(1.4, 420, 0.12, true); bell(hz(55), 0.5, ac.currentTime + 0.1, 2.2, false); } },
    ready: function () {
      if (!ok) return;
      var t = ac.currentTime + 0.02, n = [79, 83, 86, 91, 95];
      for (var i = 0; i < n.length; i++) bell(hz(n[i]), 0.5, t + i * 0.07, 1.4, false);
    },
    // glass parting in two: a clear high ping, never a crash
    split: function () { if (ok) { var t = ac.currentTime + 0.005; bell(hz(98), 0.55, t, 0.8); bell(hz(103.3), 0.3, t + 0.02, 0.6); } },
    chime: function () { if (ok) { var t = ac.currentTime + 0.01; bell(hz(88), 0.4, t, 1, false); bell(hz(95), 0.35, t + 0.1, 1.2, false); } },
    tap: function (n) { if (ok && scale) bell(hz(scale[Math.min(scale.length - 1, 2 + n)] + 12), 0.25 + 0.1 * n, 0, 0.6); },
    // a secret found: a run up the scale over a deep bell
    secret: function () {
      if (!ok) return;
      var t = ac.currentTime + 0.03, sc = scale || [72, 74, 76, 79, 81, 84, 86, 88];
      for (var i = 0; i < 10; i++) bell(hz(sc[i % sc.length] + 12 * Math.floor(i / sc.length)), 0.55, t + i * 0.085, 1.8, false);
      bell(hz(sc[0] - 24), 0.7, t, 3.5, false);
    },
    // the sea outside the window
    sea: function (on) {
      if (!ok) return;
      if (!seaGain) {
        var nl = ac.sampleRate * 4, nb = ac.createBuffer(1, nl, ac.sampleRate), nd = nb.getChannelData(0), lp = 0;
        for (var j = 0; j < nl; j++) { lp += ((Math.random() * 2 - 1) - lp) * 0.08; nd[j] = lp * 3; }
        var src = ac.createBufferSource(); src.buffer = nb; src.loop = true;
        var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
        var swell = ac.createGain(); swell.gain.value = 0.5;
        var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.45; lfo.connect(lg); lg.connect(swell.gain); lfo.start();
        seaGain = ac.createGain(); seaGain.gain.value = 0;
        src.connect(f); f.connect(swell); swell.connect(seaGain); seaGain.connect(master); src.start();
      }
      seaGain.gain.setTargetAtTime(on ? 0.09 : 0, ac.currentTime, 0.6);
    },
    // the bells of the last few seconds, as a little tune to keep with a photo
    recent: function (sec) {
      if (!ok) return [];
      var now = ac.currentTime, out = [], t0 = null;
      memo.forEach(function (m) { if (now - m[2] <= sec && m[2] <= now + 0.05) { if (t0 === null) t0 = m[2]; out.push([Math.round(m[0]), +m[1].toFixed(2), Math.round((m[2] - t0) * 1000), +m[3].toFixed(2)]); } });
      return out.slice(-24);
    },
    play: function (notes) {
      if (!ok || !notes || !notes.length) return;
      var t = ac.currentTime + 0.05;
      notes.forEach(function (n) { bell(n[0], n[1], t + n[2] / 1000, n[3], false); });
    }
  };

  function noise(len, freq, vol, swell) {
    var n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var s = ac.createBufferSource(); s.buffer = b;
    var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    var g = ac.createGain(), t = ac.currentTime + 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (swell ? len * 0.4 : 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + len + 0.05);
  }
})();
