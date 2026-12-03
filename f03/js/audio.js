/* audio.js — WebAudio で合成するおだやかな音（外部ファイルなし） */
(function () {
  'use strict';
  const G = window.G;
  let ac = null, master, revIn, noiseBuf, padG, windG;
  let lit = false, nextNote = 1.5, walk = 8;
  const PENTA = [0, 2, 4, 7, 9];
  function freqOf(i) {
    const oct = Math.floor(i / 5), deg = PENTA[((i % 5) + 5) % 5];
    return 261.63 * Math.pow(2, oct + deg / 12);
  }
  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    const t = ac.currentTime;
    master = ac.createGain(); master.gain.value = 0.0001;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 5; comp.attack.value = 0.006; comp.release.value = 0.3;
    master.connect(comp); comp.connect(ac.destination);
    master.gain.setTargetAtTime(0.75, t, 0.5);
    // 残響
    const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const n = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.9);
        lp += (n - lp) * 0.42; d[i] = lp;
      }
    }
    const conv = ac.createConvolver(); conv.buffer = ir;
    revIn = ac.createGain(); revIn.gain.value = 1;
    const revOut = ac.createGain(); revOut.gain.value = 0.55;
    revIn.connect(conv); conv.connect(revOut); revOut.connect(master);
    // ノイズ源
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // 風
    const ws = ac.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.55;
    windG = ac.createGain(); windG.gain.value = 0.0001;
    ws.connect(bp); bp.connect(windG); windG.connect(master); ws.start();
    windG.gain.setTargetAtTime(0.05, t, 2.5);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.08;
    const lg = ac.createGain(); lg.gain.value = 170;
    lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    // 点灯中のやわらかい和音
    padG = ac.createGain(); padG.gain.value = 0.0001;
    const padF = ac.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 820;
    [130.81, 196.0, 261.63, 329.63, 392.0].forEach(function (f, i) {
      const o = ac.createOscillator(); o.type = i < 2 ? 'sine' : 'triangle';
      o.frequency.value = f; o.detune.value = i % 2 ? 5 : -4;
      const g = ac.createGain(); g.gain.value = [0.5, 0.4, 0.2, 0.18, 0.1][i];
      o.connect(g); g.connect(padF); o.start();
    });
    padF.connect(padG); padG.connect(master); padG.connect(revIn);
    if (lit) padG.gain.setTargetAtTime(0.05, t, 1.5);
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function bell(freq, vel, when, long, np) {
    if (!ac) return;
    const t = ac.currentTime + (when || 0);
    const out = ac.createGain(); out.gain.value = vel;
    out.connect(master);
    const send = ac.createGain(); send.gain.value = 0.7; out.connect(send); send.connect(revIn);
    const P = [[1, 1, 2.0], [2.76, 0.26, 1.0], [5.4, 0.1, 0.5], [8.93, 0.04, 0.28]];
    const n = np || P.length;
    for (let i = 0; i < n; i++) {
      const f = freq * P[i][0];
      if (f > 14000) continue;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain(); const d = P[i][2] * (long || 1);
      env(g, t, 0.004, P[i][1], d);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.1);
    }
  }
  function noise(when, dur, type, f0, f1, q, peak, attack, rev) {
    if (!ac) return;
    const t = ac.currentTime + when;
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); env(g, t, attack, peak, Math.max(0.01, dur - attack));
    src.connect(f); f.connect(g); g.connect(master);
    if (rev) { const s = ac.createGain(); s.gain.value = rev; g.connect(s); s.connect(revIn); }
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.15);
  }
  function tone(when, type, f0, f1, dur, peak, attack) {
    if (!ac) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); env(g, t, attack, peak, Math.max(0.01, dur - attack));
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.1);
  }

  G.audio = {
    unlock: function () {
      if (!ac) init();
      if (ac && ac.state === 'suspended') ac.resume();
    },
    pause: function (p) {
      if (!ac) return;
      if (p) ac.suspend(); else ac.resume();
    },
    lever: function () {
      noise(0, 0.08, 'lowpass', 1500, 450, 0.7, 0.2, 0.002);
      tone(0, 'sine', 160, 72, 0.15, 0.26, 0.003);
    },
    // 電気が走っていく音（のぼっていく鈴）
    charge: function (dur) {
      tone(0.1, 'sine', 150, 600, dur, 0.05, dur * 0.75);
      tone(0.1, 'triangle', 300, 1200, dur, 0.016, dur * 0.8);
      for (let i = 0; i < 11; i++) bell(freqOf(5 + i), 0.028 + i * 0.002, 0.12 + (i * dur) / 11.5, 1, 2);
    },
    ignite: function () {
      bell(freqOf(0), 0.15, 0, 1.6); bell(freqOf(3), 0.12, 0.01, 1.6); bell(freqOf(7), 0.11, 0.02, 1.6); bell(freqOf(10), 0.09, 0.03, 1.6);
      for (let i = 0; i < 17; i++) bell(freqOf(6 + i), 0.04, 0.05 + i * 0.045, 1, 2);
      tone(0, 'sine', 84, 52, 0.8, 0.15, 0.02);
      noise(0, 1.8, 'highpass', 6500, 9000, 0.5, 0.014, 0.25, 0.8);
      this.setLit(true);
    },
    off: function () {
      bell(freqOf(8), 0.07, 0.02); bell(freqOf(7), 0.06, 0.14); bell(freqOf(5), 0.06, 0.26);
      tone(0, 'sine', 210, 70, 0.5, 0.08, 0.01);
      this.setLit(false);
    },
    setLit: function (on) {
      lit = on; nextNote = 2.2;
      if (!ac) return;
      padG.gain.cancelScheduledValues(ac.currentTime);
      padG.gain.setTargetAtTime(on ? 0.05 : 0.0001, ac.currentTime, on ? 1.4 : 0.25);
      windG.gain.setTargetAtTime(on ? 0.028 : 0.05, ac.currentTime, 1.5);
    },
    note: function (i, n) {
      const idx = Math.round((i / Math.max(1, n - 1)) * 13) + 2;
      bell(freqOf(idx), 0.15); bell(freqOf(idx + 2), 0.07, 0.1); bell(freqOf(idx + 4), 0.05, 0.2);
    },
    chime: function () { bell(freqOf(12 + ((Math.random() * 5) | 0)), 0.06); },
    star: function (big) {
      const b = 13 + ((Math.random() * 4) | 0);
      bell(freqOf(b), big ? 0.1 : 0.045);
      if (big) { bell(freqOf(b + 2), 0.07, 0.09); bell(freqOf(b + 4), 0.06, 0.18); }
    },
    thud: function () { noise(0, 0.13, 'lowpass', 300, 130, 0.8, 0.16, 0.004); },
    launch: function () { noise(0, 0.7, 'bandpass', 320, 1150, 3, 0.02, 0.4); },
    burst: function (type) {
      noise(0, 1.2, 'lowpass', 480, 110, 0.6, 0.2, 0.005, 0.5);
      tone(0, 'sine', 76, 44, 0.45, 0.17, 0.004);
      const n = type === 2 ? 26 : 12;
      for (let k = 0; k < n; k++) noise(0.15 + Math.random() * (type === 2 ? 1.6 : 0.9), 0.022, 'highpass', 3600, 0, 0.7, 0.012 + Math.random() * 0.016, 0.001);
      if (type === 3 || type === 4) { bell(freqOf(10), 0.05, 0.05); bell(freqOf(12), 0.05, 0.16); bell(freqOf(14), 0.05, 0.27); }
    },
    // 光の粒が走り出す（小さな鈴が2つ）
    runner: function () {
      const b = 9 + ((Math.random() * 4) | 0);
      bell(freqOf(b), 0.035, 0, 0.8, 2); bell(freqOf(b + 2), 0.03, 0.08, 0.8, 2);
    },
    // 並木の木を光が通りすぎる
    pass: function (i) { bell(freqOf(10 + (i % 6)), 0.026, 0, 0.9, 2); },
    // 奥に光が届いた
    arrive: function (n) {
      const b = 7 + n * 2;
      bell(freqOf(b), 0.07, 0, 1.4); bell(freqOf(b + 2), 0.05, 0.12, 1.4); bell(freqOf(b + 4), 0.045, 0.24, 1.6);
      noise(0, 1.0, 'highpass', 5000, 8000, 0.5, 0.008, 0.3, 0.8);
    },
    // 奥から呼ばれる（光がふくらむ）
    call: function () {
      tone(0, 'sine', 130, 262, 1.5, 0.05, 1.1);
      for (let i = 0; i < 8; i++) bell(freqOf(5 + i), 0.03 + i * 0.004, 0.1 + i * 0.16, 1.2, 2);
    },
    // 視点がすべるように進む
    whoosh: function (dur) {
      noise(0, dur, 'bandpass', 260, 900, 1.2, 0.035, dur * 0.45, 0.4);
      noise(0, dur, 'highpass', 4000, 7000, 0.6, 0.008, dur * 0.5, 0.9);
    },
    // 隠れていた舞台が現れる
    reveal: function () {
      bell(freqOf(3), 0.08, 0, 2.2); bell(freqOf(5), 0.07, 0.02, 2.2); bell(freqOf(7), 0.06, 0.04, 2.2);
      for (let i = 0; i < 12; i++) bell(freqOf(8 + i), 0.035, 0.12 + i * 0.09, 1.4, 2);
      noise(0, 2.4, 'highpass', 6000, 9000, 0.5, 0.012, 0.6, 0.9);
    },
    // 舞台をさわって光がたまる
    fill: function (n) { bell(freqOf(8 + n * 2), 0.06, 0, 1.2); bell(freqOf(10 + n * 2), 0.04, 0.1, 1.2); },
    // 奥から手前へ、大きな光の波
    grand: function () {
      tone(0, 'sine', 66, 98, 2.4, 0.09, 0.8);
      bell(freqOf(0), 0.12, 0, 2.4); bell(freqOf(2), 0.1, 0.02, 2.4); bell(freqOf(4), 0.09, 0.04, 2.4); bell(freqOf(7), 0.08, 0.06, 2.4);
      for (let i = 0; i < 16; i++) bell(freqOf(20 - i), 0.032, 0.2 + i * 0.12, 1.2, 2);
      noise(0, 3.2, 'highpass', 5000, 9000, 0.5, 0.016, 1.0, 0.9);
    },
    // 消灯のあと、街灯と窓あかりだけが残る
    afterglow: function () { bell(freqOf(2), 0.05, 0.5, 2.6); bell(freqOf(4), 0.04, 0.7, 2.6); },
    // 点灯中、ぽつりぽつりと鳴るオルゴール
    tick: function (dt) {
      if (!ac || !lit) return;
      nextNote -= dt;
      if (nextNote > 0) return;
      walk += ((Math.random() * 5) | 0) - 2;
      if (walk < 5) walk = 6; if (walk > 15) walk = 13;
      bell(freqOf(walk), 0.034 + Math.random() * 0.02);
      if (Math.random() < 0.3) bell(freqOf(walk + 2), 0.026, 0.22);
      nextNote = 0.8 + Math.random() * 1.7;
    },
  };
})();
