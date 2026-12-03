// f15 ふうせん — 音（WebAudio で合成。どれも小さく、やわらかく）
'use strict';

const Sound = (function () {
  let ac = null, master = null, noiseBuf = null, ok = false;
  let lastCreak = 0, lastBounce = 0;
  // ド レ ミ ソ ラ（ペンタトニック）を上へ
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];

  function init() {
    if (ac) { if (ac.state !== 'running' && ac.state !== 'closed') { try { ac.resume(); } catch (_) {} } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ac = new AC();
    } catch (e) { ac = null; return; }
    master = ac.createGain();
    master.gain.value = 0.55;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4;
    comp.attack.value = 0.005; comp.release.value = 0.25;
    master.connect(comp); comp.connect(ac.destination);
    // ノイズ
    const len = ac.sampleRate * 2;
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2.0; }
    // iOS のロック解除用の無音
    const o = ac.createOscillator(); const g = ac.createGain(); g.gain.value = 0;
    o.connect(g); g.connect(master); o.start(); o.stop(ac.currentTime + 0.05);
    if (ac.state === 'suspended') ac.resume();
    ok = true;
  }

  function now() { return ac.currentTime; }

  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function noise(t, dur, type, f0, f1, q, peak, attack) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ac.createGain();
    env(g, t, attack || 0.03, peak, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 1.0); s.stop(t + dur + 0.05);
    return g;
  }

  function tone(t, freq, dur, peak, type, freqEnd, attack) {
    const o = ac.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = ac.createGain();
    env(g, t, attack || 0.008, peak, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // やわらかい木琴のような音
  function mallet(t, freq, peak) {
    tone(t, freq, 0.9, peak, 'sine');
    tone(t, freq * 2, 0.35, peak * 0.25, 'sine');
    tone(t, freq * 4.0, 0.12, peak * 0.08, 'sine');
  }

  return {
    init: init,
    get ready() { return ok; },

    // ポンプをひと押し: シュッ という空気
    pump(strength, hard) {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      const s = clamp(strength, 0.3, 1);
      noise(t, 0.34, 'bandpass', 1500, 520, 0.9, 0.16 * s, 0.05);
      noise(t + 0.02, 0.25, 'lowpass', 500, 160, 0.7, 0.10 * s, 0.03);
      tone(t, 95, 0.12, 0.10 * s, 'sine', 60);
      if (hard) tone(t + 0.04, 620, 0.12, 0.02, 'sine', 560);
    },
    // ポンプを戻す: かすかな吸い込み
    pumpUp() {
      if (!ok || ac.state !== 'running') return;
      noise(now(), 0.22, 'bandpass', 800, 1300, 1.2, 0.035, 0.06);
    },
    // ふくらむたびに上がっていく音
    grow(level) {
      if (!ok || ac.state !== 'running') return;
      const i = clamp(Math.round(level), 0, SCALE.length - 1);
      const f = 392 * Math.pow(2, SCALE[i] / 12);
      mallet(now() + 0.05, f, 0.07);
    },
    // ゴムがきゅっとこすれる（ごく小さく）
    creak(amount) {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      if (t - lastCreak < 0.25) return;
      lastCreak = t;
      const o = ac.createOscillator(); o.type = 'triangle';
      const base = 520 + Math.random() * 260;
      o.frequency.setValueAtTime(base, t);
      o.frequency.linearRampToValueAtTime(base * (1.08 + Math.random() * 0.1), t + 0.12);
      const lfo = ac.createOscillator(); lfo.frequency.value = 38;
      const lg = ac.createGain(); lg.gain.value = 18;
      lfo.connect(lg); lg.connect(o.frequency);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      const g = ac.createGain();
      env(g, t, 0.03, 0.022 * clamp(amount, 0.2, 1), 0.16);
      o.connect(f); f.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.2); lfo.start(t); lfo.stop(t + 0.2);
    },
    // ふうせんを選んだ
    pick() {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      tone(t, 660, 0.18, 0.06, 'sine', 880);
      noise(t, 0.12, 'highpass', 2500, 3000, 0.7, 0.02, 0.01);
    },
    // ノズルにはまった
    attach() {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      tone(t, 300, 0.1, 0.07, 'sine', 210);
      noise(t, 0.08, 'bandpass', 900, 700, 2, 0.03, 0.005);
    },
    // 口をむすぶ: きゅっきゅっ ＋ ちりん
    tie() {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      tone(t, 700, 0.07, 0.035, 'triangle', 980);
      tone(t + 0.12, 760, 0.07, 0.035, 'triangle', 1060);
      mallet(t + 0.28, 1046.5, 0.06);
      mallet(t + 0.40, 1318.5, 0.05);
      mallet(t + 0.52, 1568, 0.045);
    },
    // ふわっと放る
    toss() {
      if (!ok || ac.state !== 'running') return;
      noise(now(), 0.5, 'bandpass', 500, 1200, 0.8, 0.05, 0.12);
    },
    // ゆかで ぼよん
    bounce(v) {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      if (t - lastBounce < 0.06) return;
      lastBounce = t;
      const k = clamp(v, 0, 1);
      if (k < 0.05) return;
      tone(t, 150 + Math.random() * 40, 0.2, 0.09 * k, 'sine', 95);
      tone(t, 320, 0.08, 0.02 * k, 'triangle', 240);
    },
    // ノズルから外れて飛んでいく（ぷしゅ〜〜）
    fly(dur) {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
      f.frequency.setValueAtTime(1100, t);
      f.frequency.exponentialRampToValueAtTime(380, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.08);
      g.gain.setValueAtTime(0.09, t + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      // ふるえ
      const trem = ac.createGain(); trem.gain.value = 0.6;
      const lfo = ac.createOscillator(); lfo.frequency.setValueAtTime(22, t);
      lfo.frequency.linearRampToValueAtTime(12, t + dur);
      const lg = ac.createGain(); lg.gain.value = 0.4;
      lfo.connect(lg); lg.connect(trem.gain);
      s.connect(f); f.connect(trem); trem.connect(g); g.connect(master);
      s.start(t); s.stop(t + dur + 0.1); lfo.start(t); lfo.stop(t + dur + 0.1);
      // 口笛のような高い音が下がっていく
      const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(900, t);
      o.frequency.exponentialRampToValueAtTime(330, t + dur);
      const og = ac.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.03, t + 0.1);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const v = ac.createOscillator(); v.frequency.value = 9;
      const vg = ac.createGain(); vg.gain.value = 25;
      v.connect(vg); vg.connect(o.frequency);
      o.connect(og); og.connect(master);
      o.start(t); o.stop(t + dur + 0.1); v.start(t); v.stop(t + dur + 0.1);
    },
    // ノズルからぽんと外れる（割れる音ではない）
    popOff() {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      tone(t, 420, 0.14, 0.08, 'sine', 230);
      noise(t, 0.1, 'bandpass', 1200, 600, 1.5, 0.04, 0.005);
    },
    // しぼんだゴムが箱にぽとっ
    plop() {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      tone(t, 240, 0.1, 0.05, 'sine', 150);
    },
    // 集まった数がふえたときの小さなお祝い
    cheer(n) {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (let i = 0; i < Math.min(5, 2 + n); i++) mallet(t + i * 0.11, notes[i], 0.045);
    },
    // つついたとき
    poke() {
      if (!ok || ac.state !== 'running') return;
      const t = now();
      tone(t, 260 + Math.random() * 60, 0.16, 0.05, 'sine', 180);
    },
  };
})();
