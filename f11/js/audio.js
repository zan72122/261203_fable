/* はねばし — 音（すべて Web Audio で合成・穏やか）。最初にさわったときに鳴りはじめる */
(function () {
  'use strict';
  const HB = window.HB, A = HB.audio = { ok: false };
  let ac = null, master = null, noiseBuf = null, mach = null, music = null, delay = null, nextNote = 0, noteI = 0, lastGull = 0;

  A.unlock = function () {
    if (A.ok) { if (ac.state !== 'running') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch (e) { return; }
    A.ok = true;
    if (ac.state !== 'running') ac.resume();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.knee.value = 18;
    master = ac.createGain(); master.gain.value = 0.0001; master.connect(comp); comp.connect(ac.destination);
    master.gain.linearRampToValueAtTime(0.85, ac.currentTime + 1.5);
    /* ノイズ（波・油圧の音のもと） */
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
    /* 無音を一瞬鳴らして iOS の音を確実に開く */
    const s0 = ac.createBufferSource(); s0.buffer = ac.createBuffer(1, 1, ac.sampleRate); s0.connect(ac.destination); s0.start(0);
    /* 水の音（ゆっくり寄せては返す） */
    [[520, 0.11, 0.05], [1100, 0.07, 0.022]].forEach(q => {
      const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = q[0]; f.Q.value = 0.5;
      const g = ac.createGain(); g.gain.value = q[2];
      const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = q[1]; lg.gain.value = q[2] * 0.6; l.connect(lg); lg.connect(g.gain); l.start();
      s.connect(f); f.connect(g); g.connect(master); s.start(0, Math.random() * 2);
    });
    /* 機械（油圧ポンプ）のうなり: ずっと鳴らしておき、音量と高さだけ動かす */
    mach = { g: ac.createGain(), o1: ac.createOscillator(), o2: ac.createOscillator(), n: ac.createBufferSource(), nf: ac.createBiquadFilter(), ng: ac.createGain(), lp: ac.createBiquadFilter() };
    mach.g.gain.value = 0; mach.lp.type = 'lowpass'; mach.lp.frequency.value = 520;
    mach.o1.type = 'triangle'; mach.o1.frequency.value = 62; mach.o2.type = 'sine'; mach.o2.frequency.value = 124.6;
    const g1 = ac.createGain(), g2 = ac.createGain(); g1.gain.value = 0.5; g2.gain.value = 0.3;
    mach.o1.connect(g1); mach.o2.connect(g2); g1.connect(mach.lp); g2.connect(mach.lp);
    mach.n.buffer = noiseBuf; mach.n.loop = true; mach.nf.type = 'bandpass'; mach.nf.frequency.value = 780; mach.nf.Q.value = 0.9; mach.ng.gain.value = 0.5;
    mach.n.connect(mach.nf); mach.nf.connect(mach.ng); mach.ng.connect(mach.lp); mach.lp.connect(mach.g); mach.g.connect(master);
    mach.o1.start(); mach.o2.start(); mach.n.start();
    /* オルゴールふうの音楽 + やわらかい残響 */
    music = ac.createGain(); music.gain.value = 0.5;
    delay = ac.createDelay(1); delay.delayTime.value = 0.36; const fb = ac.createGain(); fb.gain.value = 0.3; const dl = ac.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    music.connect(master); music.connect(delay); delay.connect(dl); dl.connect(fb); fb.connect(delay); dl.connect(master);
    nextNote = ac.currentTime + 1.2;
  };
  document.addEventListener('visibilitychange', function () { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });

  function tone(f, t0, dur, type, gain, o) {
    o = o || {};
    const os = ac.createOscillator(), g = ac.createGain();
    os.type = type; os.frequency.setValueAtTime(f, t0);
    if (o.f1) os.frequency.exponentialRampToValueAtTime(o.f1, t0 + (o.ft || dur));
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + (o.att || 0.012));
    if (o.hold) g.gain.setValueAtTime(gain, t0 + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    os.connect(g); g.connect(o.dest || master); os.start(t0); os.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, gain, type, freq, q, att) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + (att || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * 2); s.stop(t0 + dur + 0.05);
  }
  const on = () => A.ok && ac && ac.state === 'running';

  /* 機械: level 0..1（動いている強さ）, sp 0..1（ロッドの速さ） */
  A.machine = function (level, sp) {
    if (!on()) return; const t = ac.currentTime;
    mach.g.gain.setTargetAtTime(level * 0.13, t, 0.12);
    mach.o1.frequency.setTargetAtTime(52 + 22 * sp, t, 0.2); mach.o2.frequency.setTargetAtTime(104.5 + 44 * sp, t, 0.2);
    mach.nf.frequency.setTargetAtTime(600 + 500 * sp, t, 0.2);
  };
  A.bell = function () { if (!on()) return; const t = ac.currentTime; tone(784, t, 0.5, 'sine', 0.06); tone(1568, t, 0.25, 'sine', 0.012); tone(622, t + 0.26, 0.5, 'sine', 0.06); tone(1244, t + 0.26, 0.25, 'sine', 0.012); };
  /* 汽笛: big=大きい船ほど低い。n=回数 */
  A.horn = function (big, n) {
    if (!on()) return; const t = ac.currentTime, f = big ? 138 : 196;
    for (let i = 0; i < (n || 1); i++) {
      const t0 = t + i * 0.42, dur = (n || 1) > 1 ? 0.3 : 0.85;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.connect(master);
      tone(f, t0, dur + 0.25, 'sawtooth', 0.075, { att: 0.07, hold: dur, dest: lp }); tone(f * 1.26, t0, dur + 0.25, 'sawtooth', 0.05, { att: 0.09, hold: dur, dest: lp });
      tone(f * 0.5, t0, dur + 0.25, 'sine', 0.06, { att: 0.07, hold: dur });
    }
  };
  A.thunk = function () { if (!on()) return; const t = ac.currentTime; tone(82, t, 0.34, 'sine', 0.3, { f1: 44, ft: 0.25 }); noise(t, 0.12, 0.12, 'lowpass', 420, 0.7); };
  A.click = function () { if (!on()) return; const t = ac.currentTime; tone(330, t, 0.07, 'triangle', 0.07, { f1: 220 }); noise(t, 0.03, 0.04, 'highpass', 2500, 0.7); };
  /* 視点が変わるときの「ふわっ」（やわらかい風の音と、上がっていく小さな音） */
  A.whoosh = function () { if (!on()) return; const t = ac.currentTime; noise(t, 0.7, 0.05, 'bandpass', 900, 0.9, 0.25); tone(523, t + 0.05, 0.5, 'sine', 0.035, { f1: 784, ft: 0.4, dest: music }); tone(784, t + 0.18, 0.5, 'sine', 0.025, { f1: 1047, ft: 0.4, dest: music }); };
  A.tok = function () { if (!on()) return; const t = ac.currentTime; tone(260, t, 0.09, 'triangle', 0.06, { f1: 200 }); };
  A.plip = function () { if (!on()) return; const t = ac.currentTime, f = 520 + Math.random() * 260; tone(f, t, 0.14, 'sine', 0.07, { f1: f * 2.1, ft: 0.07 }); };
  A.chime = function (kind) {
    if (!on()) return; const t = ac.currentTime;
    const seq = kind === 2 ? [523, 659, 784, 1047, 1319] : (kind === 1 ? [784, 1047] : [523, 659, 784, 1047]);
    seq.forEach((f, i) => { tone(f, t + i * 0.11, 1.0, 'sine', 0.085, { dest: music }); tone(f * 3, t + i * 0.11, 0.3, 'sine', 0.012, { dest: music }); });
  };
  A.pop = function () { if (!on()) return; const t = ac.currentTime; tone(440, t, 0.16, 'sine', 0.1, { f1: 990, ft: 0.09 }); tone(1319, t + 0.1, 0.6, 'sine', 0.06, { dest: music }); };
  A.gull = function () {
    if (!on()) return; const t = ac.currentTime; if (t - lastGull < 0.5) return; lastGull = t;
    for (let i = 0; i < 3; i++) tone(1750 - i * 60, t + i * 0.17, 0.15, 'sine', 0.022, { f1: 1150 - i * 40, att: 0.03 });
  };
  A.firework = function () { if (!on()) return; const t = ac.currentTime; tone(96, t, 0.5, 'sine', 0.13, { f1: 48, ft: 0.4 }); noise(t, 0.5, 0.05, 'lowpass', 900, 0.6); noise(t + 0.12, 0.9, 0.018, 'highpass', 4200, 0.8, 0.2); };

  /* ゆっくりしたオルゴールの旋律（五音音階・自作） */
  const N = { A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5 };
  const MEL = [['E5', 1], ['G5', 1], ['A5', 1], ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 2], ['D5', 1], ['E5', 1], ['G5', 1], ['E5', 1], ['D5', 3], [0, 1],
    ['C5', 1], ['E5', 1], ['G5', 1], ['A5', 1], ['C6', 2], ['A5', 1], ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 1], ['A4', 1], ['C5', 3], [0, 1],
    ['G4', 1], ['C5', 1], ['E5', 2], ['D5', 1], ['C5', 1], ['A4', 2], ['G4', 1], ['A4', 1], ['C5', 1], ['D5', 1], ['E5', 3], [0, 1],
    ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 1], ['A4', 2], ['C5', 1], ['D5', 1], ['C5', 4], [0, 2]];
  const BASS = ['C4', 'A3', 'C4', 'G4'];
  let beatAcc = 0;
  A.update = function (night) {
    if (!on()) return;
    const beat = night ? 0.62 : 0.52;
    while (nextNote < ac.currentTime + 0.4) {
      const m = MEL[noteI % MEL.length], dur = m[1] * beat;
      if (m[0]) {
        const f = N[m[0]] * (night ? 0.5 : 1);
        tone(f, nextNote, Math.min(2.4, dur + 1.3), 'sine', 0.05, { dest: music, att: 0.006 });
        tone(f * 2, nextNote, 0.5, 'sine', 0.012, { dest: music, att: 0.004 }); tone(f * 4.02, nextNote, 0.18, 'sine', 0.005, { dest: music, att: 0.003 });
      }
      if (Math.floor(beatAcc / 4) !== Math.floor((beatAcc + m[1]) / 4) || beatAcc === 0) {
        const bf = N[BASS[Math.floor((beatAcc + m[1]) / 4) % BASS.length]] * 0.5;
        tone(bf, nextNote, 2.6, 'sine', 0.035, { dest: music, att: 0.03 });
      }
      beatAcc += m[1]; nextNote += dur; noteI++;
    }
  };
})();
