/* ビル建設 — WebAudio で合成する音（街のざわめき・クレーンのモーター・鉄骨の音・ボルト・シャッター・明かり） */
(function (g) {
  'use strict';
  const BL = g.BL;
  const A = BL.audio = { on: false };
  let ac, master, noiseBuf, amb, mot, hyd;

  function noise() {
    const len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = last * 0.55 + w * 0.45; d[i] = last; }
    return b;
  }
  function src() { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
  function gain(v) { const n = ac.createGain(); n.gain.value = v; return n; }
  function filt(type, f, q) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; }

  A.unlock = function () {
    if (A.on) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = g.AudioContext || g.webkitAudioContext;
    if (!C) return;
    try { ac = new C(); } catch (e) { return; }
    A.on = true;
    master = gain(0);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ac.destination);
    master.gain.setTargetAtTime(0.7, ac.currentTime, 0.5);
    noiseBuf = noise();
    /* 街のざわめき */
    amb = { s: src(), f: filt('lowpass', 380, 0.5), g: gain(0.05) };
    amb.s.connect(amb.f); amb.f.connect(amb.g); amb.g.connect(master); amb.s.start();
    /* クレーンのモーター（低いうなり） */
    mot = { o: ac.createOscillator(), o2: ac.createOscillator(), f: filt('bandpass', 260, 2.0), g: gain(0) };
    mot.o.type = 'sawtooth'; mot.o.frequency.value = 62; mot.o2.type = 'square'; mot.o2.frequency.value = 124.5;
    mot.o.connect(mot.f); mot.o2.connect(mot.f); mot.f.connect(mot.g); mot.g.connect(master); mot.o.start(); mot.o2.start();
    /* 油圧（クライミング） */
    hyd = { s: src(), f: filt('bandpass', 520, 1.2), g: gain(0), o: ac.createOscillator(), og: gain(0) };
    hyd.o.type = 'sine'; hyd.o.frequency.value = 96;
    hyd.s.connect(hyd.f); hyd.f.connect(hyd.g); hyd.g.connect(master); hyd.s.start();
    hyd.o.connect(hyd.og); hyd.og.connect(master); hyd.o.start();
  };
  A.pause = function (b) { if (!A.on) return; if (b) ac.suspend(); else ac.resume(); };

  let birdT = 2;
  /* 毎フレーム：motor 0〜1, climb 0/1, night 0〜1, fast（早回し） */
  A.update = function (dt, st) {
    if (!A.on) return;
    const t = ac.currentTime;
    const m = st.motor || 0;
    mot.g.gain.setTargetAtTime(0.05 * m, t, 0.12);
    mot.o.frequency.setTargetAtTime(52 + 40 * m + (st.fast ? 30 : 0), t, 0.2);
    mot.o2.frequency.setTargetAtTime(104.5 + 80 * m + (st.fast ? 60 : 0), t, 0.2);
    mot.f.frequency.setTargetAtTime(200 + 260 * m, t, 0.2);
    hyd.g.gain.setTargetAtTime(st.climb ? 0.05 : 0, t, 0.2);
    hyd.og.gain.setTargetAtTime(st.climb ? 0.04 : 0, t, 0.2);
    amb.g.gain.setTargetAtTime(0.045 * (1 - 0.5 * (st.night || 0)), t, 0.5);
    if ((st.night || 0) < 0.3) {
      birdT -= dt;
      if (birdT < 0) { birdT = 5 + Math.random() * 8; bird(); }
    }
  };
  function bird() {
    const t = ac.currentTime, n = 2 + Math.floor(Math.random() * 3), f0 = 2800 + Math.random() * 900;
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), gg = gain(0), s = t + i * 0.15;
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * 1.3, s + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.92, s + 0.1);
      gg.gain.setValueAtTime(0, s); gg.gain.linearRampToValueAtTime(0.01, s + 0.02); gg.gain.linearRampToValueAtTime(0, s + 0.11);
      o.connect(gg); gg.connect(master); o.start(s); o.stop(s + 0.13);
    }
  }
  /* 鉄の「カーン」（少しずれた倍音） */
  A.clank = function (v) {
    if (!A.on) return;
    v = v === undefined ? 1 : v;
    const t = ac.currentTime, base = 380 + Math.random() * 60;
    [1, 2.76, 5.4, 8.93].forEach((r, i) => {
      const o = ac.createOscillator(), gg = gain(0);
      o.type = 'sine'; o.frequency.value = base * r;
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.05 * v / (i + 1), t + 0.004);
      gg.gain.exponentialRampToValueAtTime(0.0004, t + 0.9 / (1 + i * 0.6));
      o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 1);
    });
    const s = src(), f = filt('bandpass', 2400, 0.8), gg = gain(0);
    gg.gain.setValueAtTime(0.06 * v, t); gg.gain.exponentialRampToValueAtTime(0.0004, t + 0.08);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + 0.1);
  };
  /* インパクトレンチの「ダダダッ」 */
  A.bolt = function () {
    if (!A.on) return;
    const t = ac.currentTime;
    for (let i = 0; i < 7; i++) {
      const s = src(), f = filt('bandpass', 1300 + i * 40, 3), gg = gain(0), st = t + 0.08 + i * 0.045;
      gg.gain.setValueAtTime(0, st); gg.gain.linearRampToValueAtTime(0.06, st + 0.004); gg.gain.exponentialRampToValueAtTime(0.0005, st + 0.035);
      s.connect(f); f.connect(gg); gg.connect(master); s.start(st); s.stop(st + 0.05);
    }
  };
  /* 小さな「コン」（早回しの取り付け） */
  A.tick = function () {
    if (!A.on) return;
    const t = ac.currentTime, o = ac.createOscillator(), gg = gain(0);
    o.type = 'triangle'; o.frequency.value = 900 + Math.random() * 500;
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.018, t + 0.003); gg.gain.exponentialRampToValueAtTime(0.0004, t + 0.12);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.14);
  };
  A.shutter = function () {
    if (!A.on) return;
    const t = ac.currentTime;
    [0, 0.07].forEach((d, i) => {
      const s = src(), f = filt('highpass', 1800, 0.7), gg = gain(0);
      gg.gain.setValueAtTime(0, t + d); gg.gain.linearRampToValueAtTime(i ? 0.09 : 0.12, t + d + 0.003); gg.gain.exponentialRampToValueAtTime(0.0005, t + d + 0.05);
      s.connect(f); f.connect(gg); gg.connect(master); s.start(t + d); s.stop(t + d + 0.07);
    });
  };
  function note(f, when, vol, len, type) {
    const t = ac.currentTime + (when || 0), o = ac.createOscillator(), o2 = ac.createOscillator(), gg = gain(0), g2 = gain(0);
    o.type = type || 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 3.01;
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(vol, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0005, t + (len || 1.2));
    g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(vol * 0.2, t + 0.005); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
    o.connect(gg); o2.connect(g2); gg.connect(master); g2.connect(master);
    o.start(t); o2.start(t); o.stop(t + (len || 1.2) + 0.05); o2.stop(t + 0.35);
  }
  const SC = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  A.light = function (i) { if (!A.on) return; note(SC[(i || 0) % SC.length] * 1, 0, 0.035, 1.4); };
  A.tap = function () { if (!A.on) return; note(SC[4], 0, 0.03, 0.4); };
  A.topOut = function () {
    if (!A.on) return;
    [0, 2, 4, 7].forEach((k, i) => note(SC[k], i * 0.16, 0.06, 1.6));
    note(SC[0] / 2, 0.64, 0.05, 2.4); note(SC[4], 0.64, 0.04, 2.4); note(SC[7], 0.64, 0.04, 2.4);
  };
  A.evening = function () {
    if (!A.on) return;
    [4, 3, 2, 0, 1, 2].forEach((k, i) => note(SC[k] / 2, i * 0.5, 0.05, 2.2, 'triangle'));
  };
  A.climb = function () {
    if (!A.on) return;
    const t = ac.currentTime, o = ac.createOscillator(), gg = gain(0);
    o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.2);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.07, t + 0.005); gg.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.4);
  };
})(window);
