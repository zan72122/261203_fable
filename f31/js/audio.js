/* ロケット打ち上げ — 音（WebAudio で合成。耳にやさしい大きさで） */
(function (g) {
  'use strict';
  var RK = g.RK;
  var A = RK.audio = { ok: false };
  var ac, master, comp, white, brown, nodes = {};

  function makeNoise(sec, brownian) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (brownian) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  function loop(buf, rate, type, f, q, gain) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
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
      master = ac.createGain(); master.gain.value = 0.6;
      comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.knee.value = 10;
      master.connect(comp); comp.connect(ac.destination);
      white = makeNoise(3, false); brown = makeNoise(4, true);
      nodes.wind = loop(brown, 0.5, 'lowpass', 380, 0.4, 0.05);
      nodes.wave = loop(white, 0.6, 'lowpass', 520, 0.5, 0);
      nodes.steam = loop(white, 1, 'bandpass', 3200, 0.6, 0);
      nodes.hiss2 = loop(white, 0.8, 'highpass', 6000, 0.4, 0);
      nodes.rumble = loop(brown, 1, 'lowpass', 150, 0.7, 0);
      nodes.roar = loop(white, 0.7, 'bandpass', 520, 0.6, 0);
      nodes.crack = loop(white, 1.0, 'bandpass', 1400, 1.2, 0);
      nodes.water = loop(white, 1.2, 'bandpass', 1800, 0.5, 0);
      /* ポンプのうなり */
      var o1 = ac.createOscillator(), o2 = ac.createOscillator(), hf = ac.createBiquadFilter(), hg = ac.createGain();
      o1.type = 'sawtooth'; o1.frequency.value = 58; o2.type = 'sine'; o2.frequency.value = 116.5;
      hf.type = 'lowpass'; hf.frequency.value = 260; hg.gain.value = 0;
      o1.connect(hf); o2.connect(hf); hf.connect(hg); hg.connect(master); o1.start(); o2.start();
      nodes.hum = { g: hg };
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function set(n, v, tc) { if (nodes[n]) nodes[n].g.gain.setTargetAtTime(v, ac.currentTime, tc || 0.15); }

  /* 毎フレームの音の量（0..1） */
  var crackT = 0;
  A.update = function (s, dt) {
    if (!this.ok) return;
    set('wind', 0.035 + 0.03 * s.calm, 0.5);
    set('wave', 0.02 + 0.05 * s.calm, 0.8);
    set('steam', 0.05 * s.steam, 0.3);
    set('hiss2', 0.025 * s.steam, 0.3);
    set('hum', 0.07 * s.hum, 0.4);
    set('water', 0.06 * s.water, 0.3);
    set('rumble', 0.9 * s.rumble, 0.25);
    set('roar', 0.16 * s.rumble, 0.25);
    /* ばりばりという音（ときどき強く） */
    crackT -= dt;
    if (crackT <= 0) { crackT = 0.03 + Math.random() * 0.09; set('crack', s.rumble * (0.04 + Math.random() * 0.16), 0.02); }
    nodes.rumble.f.frequency.setTargetAtTime(110 + 120 * s.rumble, ac.currentTime, 0.3);
  };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f, vol, when, dec, f2) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dec);
    env(gn, t, 0.006, dec, vol); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dec + 0.05);
  }
  function burst(f, q, vol, dec, when) {
    var t = ac.currentTime + (when || 0), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), gn = ac.createGain();
    s.buffer = white; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
    env(gn, t, 0.005, dec, vol); s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t, Math.random() * 2); s.stop(t + dec + 0.05);
  }

  /* 短い音 */
  var BEEP = [784, 880, 988, 1175];
  A.play = function (name, arg) {
    if (!this.ok) return;
    switch (name) {
      case 'press':   /* ボタンの手ごたえ */
        tone('sine', 180, 0.25, 0, 0.12, 90); burst(2400, 1.5, 0.08, 0.04); break;
      case 'beep':    /* ランプの音（段ごとに少し高く） */
        tone('sine', BEEP[arg | 0] || 880, 0.07, 0, 0.18); tone('sine', (BEEP[arg | 0] || 880) * 2, 0.02, 0, 0.1); break;
      case 'vent':    /* 蒸気がぷしゅー */
        burst(2600, 0.5, 0.12, 0.9); break;
      case 'clunk':   /* 腕が離れる */
        tone('triangle', 120, 0.14, 0, 0.3, 70); burst(800, 1, 0.06, 0.2); break;
      case 'ignite':  /* 点火の瞬間 */
        burst(300, 0.4, 0.35, 1.2); tone('sine', 60, 0.3, 0, 1.4, 40); break;
      case 'pop':     /* 遠くで分離 */
        burst(500, 1, 0.05, 0.25); break;
      case 'chirp':   /* 鳥 */
        var f0 = 2600 + Math.random() * 1400;
        for (var i = 0; i < 2 + (Math.random() * 3 | 0); i++) tone('sine', f0, 0.025, i * 0.13, 0.09, f0 * 1.35);
        break;
      case 'roll':    /* 発射台が動く */
        tone('sawtooth', 48, 0.05, 0, 2.5, 44); break;
    }
  };
})(window);
