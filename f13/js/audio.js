// 音 (すべて WebAudio で合成。穏やかに、小さめに)
(function () {
  'use strict';
  var OJ = window.OJ;
  var A = OJ.Audio = { ctx: null, ok: false };
  var master, noiseBuf, lastNote = 0, notesInWin = 0, lastRustle = 0, wind = null;
  // 5 音音階 (ド レ ミ ソ ラ ド レ ミ ソ ラ)
  var NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

  A.unlock = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { A.ctx = new AC(); } catch (e) { return; }
    var c = A.ctx;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4;
    comp.attack.value = 0.005; comp.release.value = 0.25;
    master = c.createGain(); master.gain.value = 0.6;
    master.connect(comp); comp.connect(c.destination);
    // ノイズ (葉ずれ・風)
    var n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0), b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    }
    noiseBuf = buf;
    // 弱い風の音
    var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    var g = c.createGain(); g.gain.value = 0.0;
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start();
    g.gain.setTargetAtTime(0.05, c.currentTime, 1.5);
    wind = { g: g, lp: lp };
    A.ok = true;
  };

  var lastWind = 0;
  A.update = function (now, windV) {
    if (!A.ok || !wind) return;
    var t = A.ctx.currentTime;
    if (t - lastWind < 0.3) return;
    lastWind = t;
    wind.g.gain.setTargetAtTime(0.035 + 0.025 * (windV * 0.5 + 0.5), t, 0.5);
    wind.lp.frequency.setTargetAtTime(330 + 180 * (windV * 0.5 + 0.5), t, 0.5);
  };

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  // 触ったときの小さな「とん」
  A.touch = function () {
    if (!A.ok) return;
    var c = A.ctx, t = c.currentTime;
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2;
    var g = c.createGain();
    s.connect(bp); bp.connect(g); g.connect(master);
    env(g, t, 0.004, 0.22, 0.09);
    s.start(t, Math.random()); s.stop(t + 0.15);
  };

  // 葉がおじぎしたときの音 (木琴のようなやわらかい音)。葉ごとに高さが違う。
  A.leafNote = function (idx, amp, delay) {
    if (!A.ok) return;
    var c = A.ctx, t = c.currentTime + (delay || 0);
    if (t - lastNote < 0.12) { notesInWin++; if (notesInWin > 3) return; } else notesInWin = 0;
    lastNote = t;
    var f = NOTES[OJ.clamp(idx | 0, 0, NOTES.length - 1)];
    var vol = 0.10 * (0.4 + 0.6 * amp);
    var o1 = c.createOscillator(), o2 = c.createOscillator(), g1 = c.createGain(), g2 = c.createGain();
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    o1.type = 'sine'; o1.frequency.value = f;
    o2.type = 'sine'; o2.frequency.value = f * 3.98;
    o1.connect(g1); o2.connect(g2); g1.connect(lp); g2.connect(lp); lp.connect(master);
    env(g1, t, 0.006, vol, 1.3);
    env(g2, t, 0.003, vol * 0.25, 0.18);
    o1.start(t); o2.start(t); o1.stop(t + 1.5); o2.stop(t + 0.3);
  };

  // 小葉が閉じていく「さわさわ」
  A.rustle = function (amp) {
    if (!A.ok) return;
    var c = A.ctx, t = c.currentTime;
    if (t - lastRustle < 0.07) return;
    lastRustle = t;
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200 + Math.random() * 1500; bp.Q.value = 0.9;
    var g = c.createGain();
    s.connect(bp); bp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05 * amp, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    s.start(t, Math.random() * 1.5); s.stop(t + 0.5);
  };

  // バッタが跳ぶ「ぴょん」
  A.hop = function (amp) {
    if (!A.ok) return;
    var c = A.ctx, t = c.currentTime;
    var o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(420, t);
    o.frequency.exponentialRampToValueAtTime(900, t + 0.13);
    o.connect(g); g.connect(master);
    env(g, t, 0.01, 0.06 * amp, 0.16);
    o.start(t); o.stop(t + 0.22);
  };

  // バッタがとまった「ちちっ」
  A.land = function () {
    if (!A.ok) return;
    var c = A.ctx, t = c.currentTime;
    for (var i = 0; i < 3; i++) {
      var s = c.createBufferSource(); s.buffer = noiseBuf;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 6;
      var g = c.createGain();
      s.connect(bp); bp.connect(g); g.connect(master);
      env(g, t + i * 0.07, 0.003, 0.10, 0.04);
      s.start(t + i * 0.07, Math.random()); s.stop(t + i * 0.07 + 0.06);
    }
  };

  // 花が咲いたときの鈴のような音
  A.bloom = function () {
    if (!A.ok) return;
    var c = A.ctx, t = c.currentTime;
    var fs = [659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < fs.length; i++) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = fs[i];
      o.connect(g); g.connect(master);
      env(g, t + i * 0.13, 0.01, 0.05, 1.6);
      o.start(t + i * 0.13); o.stop(t + i * 0.13 + 1.8);
    }
  };
})();
