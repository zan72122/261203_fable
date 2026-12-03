// audio.js — WebAudio で合成するおだやかな音 (エンジン・油圧・土・宝物のチャイム・まわりの音)
(function () {
  'use strict';
  var G = window.G;
  var A = G.Audio = { on: false };
  var ac, master, noiseBuf, eng, hyd, dig, pour, amb, ambSite;

  function noise() {
    var len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  function src() { var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.loopStart = Math.random(); return s; }
  function gain(v) { var g = ac.createGain(); g.gain.value = v; return g; }
  function filt(type, f, q) { var b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; }

  A.unlock = function () {
    if (A.on) { if (ac.state === 'suspended') ac.resume(); return; }
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try { ac = new C(); } catch (e) { return; }
    A.on = true;
    master = gain(0.0);
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ac.destination);
    master.gain.setTargetAtTime(0.6, ac.currentTime, 0.6);
    noiseBuf = noise();
    // エンジン (低いディーゼル音、とても小さく)
    eng = {};
    eng.o1 = ac.createOscillator(); eng.o1.type = 'sawtooth'; eng.o1.frequency.value = 29;
    eng.o2 = ac.createOscillator(); eng.o2.type = 'triangle'; eng.o2.frequency.value = 58.5;
    eng.f = filt('lowpass', 150, 0.8);
    eng.g = gain(0.0);
    eng.lfo = ac.createOscillator(); eng.lfo.frequency.value = 10.5; eng.lg = gain(0.012);
    eng.lfo.connect(eng.lg); eng.lg.connect(eng.g.gain);
    eng.o1.connect(eng.f); eng.o2.connect(eng.f); eng.f.connect(eng.g); eng.g.connect(master);
    eng.o1.start(); eng.o2.start(); eng.lfo.start();
    // 油圧 (やわらかい「シュー」)
    hyd = { s: src(), f: filt('bandpass', 750, 1.4), g: gain(0) };
    hyd.s.connect(hyd.f); hyd.f.connect(hyd.g); hyd.g.connect(master); hyd.s.start();
    hyd.w = ac.createOscillator(); hyd.w.type = 'sine'; hyd.w.frequency.value = 330; hyd.wg = gain(0);
    hyd.w.connect(hyd.wg); hyd.wg.connect(master); hyd.w.start();
    // 土を削る音
    dig = { s: src(), f: filt('lowpass', 700, 0.9), g: gain(0) };
    dig.s.connect(dig.f); dig.f.connect(dig.g); dig.g.connect(master); dig.s.start();
    // 土がこぼれる音
    pour = { s: src(), f: filt('bandpass', 420, 0.6), g: gain(0) };
    pour.s.connect(pour.f); pour.f.connect(pour.g); pour.g.connect(master); pour.s.start();
    // まわりの音
    amb = { s: src(), f: filt('lowpass', 400, 0.5), g: gain(0) };
    amb.s.connect(amb.f); amb.f.connect(amb.g); amb.g.connect(master); amb.s.start();
    A.site(ambSite);
  };
  A.site = function (id) {
    ambSite = id;
    if (!A.on) return;
    var t = ac.currentTime;
    amb.f.frequency.setTargetAtTime(id === 'sand' ? 520 : 300, t, 0.3);
    amb.base = id === 'sand' ? 0.05 : (id === 'clay' ? 0.018 : 0.0);
  };
  A.suspend = function (b) { if (!A.on) return; if (b) ac.suspend(); else ac.resume(); };

  var birdT = 3, t0 = 0;
  // 毎フレーム: busy 0..1, swing 0..1, digRate [m²/s], pourRate [m²/s]
  A.update = function (dt, st) {
    if (!A.on) return;
    var t = ac.currentTime, k = 0.08;
    t0 += dt;
    var b = st.busy || 0;
    eng.g.gain.setTargetAtTime(st.idle ? 0 : 0.045 + 0.03 * b, t, 0.25);
    eng.f.frequency.setTargetAtTime(140 + 120 * b, t, 0.3);
    eng.o1.frequency.setTargetAtTime(29 + 7 * b, t, 0.4);
    eng.o2.frequency.setTargetAtTime(58.5 + 14 * b, t, 0.4);
    eng.lfo.frequency.setTargetAtTime(10.5 + 3 * b, t, 0.4);
    hyd.g.gain.setTargetAtTime(0.022 * Math.min(1, b * 1.3 + (st.swing || 0) * 0.5), t, k);
    hyd.wg.gain.setTargetAtTime(0.004 * b, t, k);
    hyd.w.frequency.setTargetAtTime(300 + 90 * b, t, 0.2);
    var dg = Math.min(1, (st.dig || 0) * 1.6);
    dig.g.gain.setTargetAtTime(0.13 * dg * (0.6 + Math.random() * 0.4), t, 0.03);
    var pg = Math.min(1, (st.pour || 0) * 0.9);
    pour.g.gain.setTargetAtTime(0.11 * pg, t, 0.06);
    // 波・風はゆっくりふくらむ
    var sw = 0.5 + 0.5 * Math.sin(t0 * (ambSite === 'sand' ? 0.55 : 0.21));
    amb.g.gain.setTargetAtTime((amb.base || 0) * (0.35 + 0.65 * sw), t, 0.4);
    if (ambSite === 'meadow' || ambSite === 'clay') {
      birdT -= dt;
      if (birdT < 0) { birdT = 4 + Math.random() * 7; bird(); }
    }
  };
  function bird() {
    var t = ac.currentTime, n = 2 + Math.floor(Math.random() * 3), f0 = 2600 + Math.random() * 900;
    for (var i = 0; i < n; i++) {
      var o = ac.createOscillator(), g = gain(0), s = t + i * 0.16;
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * 1.35, s + 0.06); o.frequency.exponentialRampToValueAtTime(f0 * 0.9, s + 0.11);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.012, s + 0.02); g.gain.linearRampToValueAtTime(0, s + 0.12);
      o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.14);
    }
  }
  // マリンバのような音
  function note(f, when, vol, len) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), o2 = ac.createOscillator(), g = gain(0), g2 = gain(0);
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 4;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + (len || 1.1));
    g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(vol * 0.25, t + 0.005); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
    o.connect(g); o2.connect(g2); g.connect(master); g2.connect(master);
    o.start(t); o2.start(t); o.stop(t + (len || 1.1) + 0.05); o2.stop(t + 0.2);
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  A.found = function () { if (!A.on) return; [0, 2, 4, 7].forEach(function (k, i) { note(PENTA[k], i * 0.09, 0.08, 1.2); }); };
  A.arrive = function () { if (!A.on) return; note(PENTA[5], 0, 0.07, 0.9); note(PENTA[7], 0.07, 0.05, 1.0); };
  A.done = function () {
    if (!A.on) return;
    [0, 2, 4, 5, 7].forEach(function (k, i) { note(PENTA[k], i * 0.14, 0.075, 1.4); });
    note(PENTA[0] / 2, 0.7, 0.06, 2.2); note(PENTA[4], 0.7, 0.05, 2.2); note(PENTA[7], 0.7, 0.05, 2.2);
  };
  A.tap = function (hi) { if (!A.on) return; note(hi ? 880 : 659.25, 0, 0.04, 0.35); };
  // 岩に当たった「コツン」
  A.clunk = function () {
    if (!A.on) return;
    var t = ac.currentTime, o = ac.createOscillator(), g = gain(0);
    o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  };
  // 土の山にどさっ
  A.thud = function (v) {
    if (!A.on) return;
    var t = ac.currentTime, s = src(), f = filt('lowpass', 260, 0.8), g = gain(0);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08 * v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.5);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.55);
  };
  A.splash = function () {
    if (!A.on) return;
    var t = ac.currentTime, s = src(), f = filt('highpass', 1400, 0.7), g = gain(0);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.4);
  };
})();
