'use strict';
/* 音（WebAudio だけで合成。外部ファイルなし）。全体にやわらかく小さめ。 */
(function (BB) {
  var A = {};
  BB.Audio = A;
  var ac = null, master = null, noiseBuf = null;
  var pulls = {};

  function ensure() {
    if (ac) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ac = new AC(); } catch (e) { return false; }
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    master = ac.createGain(); master.gain.value = 0.0;
    master.connect(comp); comp.connect(ac.destination);
    master.gain.linearRampToValueAtTime(0.75, ac.currentTime + 1.2);
    // ノイズ（風・ぱちん用）
    var len = ac.sampleRate * 2;
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    var d = noiseBuf.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    startAmbient();
    return true;
  }

  A.unlock = function () {
    if (!ensure()) return;
    if (ac.state === 'suspended') ac.resume();
  };
  A.suspend = function () { if (ac && ac.state === 'running') ac.suspend(); };
  A.resume = function () { if (ac && ac.state === 'suspended') ac.resume(); };

  function env(g, t, a, peak, d) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f0, f1, t, a, peak, d, dest) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d * 0.8);
    env(g, t, a, peak, d);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  function noise(t, dur, f0, f1, q, peak, type) {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = ac.createGain(); env(g, t, 0.004, peak, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  // やわらかい鈴
  function bell(freq, t, peak, dur) {
    tone('sine', freq, freq, t, 0.008, peak, dur);
    tone('sine', freq * 2.01, freq * 2.01, t, 0.006, peak * 0.28, dur * 0.5);
    tone('sine', freq * 3.02, freq * 3.02, t, 0.004, peak * 0.1, dur * 0.25);
  }

  // そよ風と、ときどき遠くの小鳥
  var birdTimer = null;
  function startAmbient() {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.3;
    var g = ac.createGain(); g.gain.value = 0.05;
    var lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 0.09; lg.gain.value = 0.028;
    lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(); lfo.start();
    function bird() {
      if (ac.state === 'running') {
        var t = ac.currentTime + 0.05, n = 2 + (Math.random() * 3 | 0);
        var base = 2300 + Math.random() * 1500;
        for (var i = 0; i < n; i++) {
          var f0 = base * (1 + Math.random() * 0.15);
          tone('sine', f0, f0 * (Math.random() < 0.5 ? 1.25 : 0.8), t + i * (0.11 + Math.random() * 0.05), 0.012, 0.012, 0.07);
        }
      }
      birdTimer = setTimeout(bird, 5000 + Math.random() * 9000);
    }
    birdTimer = setTimeout(bird, 3500);
  }

  /* 膜を引き伸ばしている間の音。高さで音程が上がる（大きい装置ほど低い音） */
  A.pull = function (key, base, frac, speed) {
    if (!ac) return;
    var p = pulls[key];
    if (!p) {
      p = pulls[key] = {};
      p.o1 = ac.createOscillator(); p.o2 = ac.createOscillator();
      p.o1.type = 'sine'; p.o2.type = 'triangle';
      p.g = ac.createGain(); p.g.gain.value = 0;
      p.g2 = ac.createGain(); p.g2.gain.value = 0.25;
      p.f = ac.createBiquadFilter(); p.f.type = 'lowpass'; p.f.frequency.value = 1400;
      p.o1.connect(p.g); p.o2.connect(p.g2); p.g2.connect(p.g); p.g.connect(p.f); p.f.connect(master);
      p.o1.start(); p.o2.start();
    }
    var t = ac.currentTime;
    var fr = base * Math.pow(2, BB.clamp(frac, 0, 1.1) * 1.0);
    p.o1.frequency.setTargetAtTime(fr, t, 0.04);
    p.o2.frequency.setTargetAtTime(fr * 1.503, t, 0.04);
    p.g.gain.setTargetAtTime(Math.min(0.075, speed * 0.075), t, 0.07);
  };

  A.lift = function (big) {
    if (!ac) return;
    var t = ac.currentTime;
    noise(t, 0.16, big ? 500 : 1300, big ? 900 : 2200, 1.2, 0.035);
    tone('sine', big ? 240 : 620, big ? 330 : 900, t, 0.01, 0.045, 0.12);
  };
  A.dip = function (big) {
    if (!ac) return;
    var t = ac.currentTime;
    tone('sine', big ? 330 : 760, big ? 150 : 380, t, 0.006, 0.06, 0.14);
    noise(t, 0.2, big ? 700 : 1800, big ? 300 : 900, 0.9, 0.03);
  };
  /* 閉じてシャボン玉になった */
  A.bubble = function (big) {
    if (!ac) return;
    var t = ac.currentTime;
    if (big) {
      tone('sine', 150, 82, t, 0.03, 0.2, 0.9);                 // ぼわん
      var notes = [261.6, 392.0, 523.3, 659.3, 784.0, 1046.5];
      for (var i = 0; i < notes.length; i++) bell(notes[i], t + 0.12 + i * 0.13, 0.075, 2.4);
      // あたたかい和音がふわっと広がる
      [130.8, 196.0, 329.6].forEach(function (f) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 3.7);
      });
    } else {
      tone('sine', 560, 900, t, 0.01, 0.1, 0.16);               // ぽわ
      bell(1046.5, t + 0.1, 0.05, 0.9);
      bell(1318.5, t + 0.22, 0.04, 0.9);
    }
  };
  /* 割れる。scale: 0=小さい泡 … 1=巨大 */
  A.pop = function (scale) {
    if (!ac) return;
    var t = ac.currentTime;
    if (scale > 0.6) {
      noise(t, 0.3, 2600, 500, 0.7, 0.13);
      tone('sine', 110, 60, t, 0.008, 0.12, 0.2);
      for (var i = 0; i < 12; i++) {                            // しぶきが落ちる音
        var f = 1800 + Math.random() * 3200;
        tone('sine', f, f * 0.8, t + 0.15 + Math.random() * 0.9, 0.003, 0.012 + Math.random() * 0.012, 0.05);
      }
    } else if (scale > 0.2) {
      noise(t, 0.06, 2400, 1500, 1.1, 0.1);
      tone('sine', 520, 300, t, 0.004, 0.05, 0.06);
    } else {
      noise(t, 0.03, 4200, 3000, 1.4, 0.045);
      tone('sine', 1800, 1300, t, 0.002, 0.02, 0.03);
    }
  };
  A.joy = function () {
    if (!ac) return;
    var t = ac.currentTime + 0.25, n = [783.99, 987.77, 1174.66, 1567.98];
    for (var i = 0; i < n.length; i++) bell(n[i], t + i * 0.09, 0.035, 0.6);
  };
})(window.BB);
