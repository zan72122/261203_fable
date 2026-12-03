/* さくら まんかい — 音 (WebAudio でその場で合成。外部ファイルなし・おだやかに) */
(function () {
  'use strict';
  var S = window.SAKURA;
  var ac = null, master, rev, windGain, windFilt, last = 0, lastBig = 0, voices = 0;
  var birdT = 9, started = false;
  var SCALE = [0, 2, 4, 7, 9];

  function impulse(sec) {
    var n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, n, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0;
      for (var i = 0; i < n; i++) {
        var t = i / n, w = Math.random() * 2 - 1;
        lp += (w - lp) * (0.55 - 0.4 * t);            /* うしろほど こもらせる */
        d[i] = lp * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1);
      }
    }
    return b;
  }
  function noiseBuf(sec) {
    var n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
    }
    /* つなぎ目をなめらかに */
    var f = Math.floor(ac.sampleRate * 0.25);
    for (i = 0; i < f; i++) { var u = i / f; d[i] = d[i] * u + d[n - f + i] * (1 - u); }
    return b;
  }

  function unlock() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = 0.0;
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    master.connect(comp); comp.connect(ac.destination);
    master.gain.setTargetAtTime(0.6, ac.currentTime, 0.4);
    rev = ac.createConvolver(); rev.buffer = impulse(2.8);
    var rg = ac.createGain(); rg.gain.value = 0.55; rev.connect(rg); rg.connect(master);
    /* 風: ピンクノイズをローパスで */
    var src = ac.createBufferSource(); src.buffer = noiseBuf(4); src.loop = true;
    windFilt = ac.createBiquadFilter(); windFilt.type = 'lowpass'; windFilt.frequency.value = 320; windFilt.Q.value = 0.4;
    windGain = ac.createGain(); windGain.gain.value = 0;
    src.connect(windFilt); windFilt.connect(windGain); windGain.connect(master);
    src.start();
    started = true;
  }

  /* やわらかい鈴・木琴のような1音 */
  function tone(freq, t, gain, dur, bright, wet) {
    if (voices > 16) return;
    voices++;
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    var o2 = ac.createOscillator(), g2 = ac.createGain();
    o2.type = 'sine'; o2.frequency.value = freq * (bright ? 4.0 : 2.0);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(gain * (bright ? 0.22 : 0.28), t + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.35);
    o2.connect(g2);
    var dry = ac.createGain(); dry.gain.value = 1 - wet * 0.4;
    g.connect(dry); g2.connect(dry); dry.connect(master);
    var w = ac.createGain(); w.gain.value = wet; g.connect(w); g2.connect(w); w.connect(rev);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    o.onended = function () { voices--; };
  }
  function note(idx, base) { return base * Math.pow(2, (SCALE[((idx % 5) + 5) % 5] + 12 * Math.floor(idx / 5)) / 12); }

  /* つぼみが ひらく音。h: 高さ(0下〜1上)で音の高さがかわる。big: 目の前の大きな花 */
  function pop(h, big) {
    if (!ac || ac.state !== 'running') return;
    var now = ac.currentTime;
    if (big) {
      if (now - lastBig < 0.07) return; lastBig = now;
      var i1 = Math.floor(S.clamp(h, 0, 1) * 5) + Math.floor(Math.random() * 3);
      tone(note(i1, 261.63), now + 0.005, 0.085, 1.25, true, 0.5);
    } else {
      if (now - last < 0.095) return; last = now;
      var i2 = Math.floor(S.clamp(h, 0, 1) * 7) + Math.floor(Math.random() * 3);
      tone(note(i2, 523.25), now + 0.005, 0.042, 0.7, false, 0.6);
    }
  }

  /* 満開: やわらかい和音がふくらみ、鈴が のぼっていく */
  function mankai() {
    if (!ac || ac.state !== 'running') return;
    var t = ac.currentTime + 0.1, fr = [261.63, 329.63, 392.0, 493.88, 587.33];
    for (var i = 0; i < fr.length; i++) {
      var o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = fr[i]; o.detune.value = (i % 2 ? 4 : -4);
      f.type = 'lowpass'; f.frequency.value = 1100;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.03, t + 1.8);
      g.gain.setValueAtTime(0.03, t + 4.2);
      g.gain.linearRampToValueAtTime(0.0001, t + 8.5);
      o.connect(f); f.connect(g); g.connect(master); g.connect(rev);
      o.start(t); o.stop(t + 8.7);
    }
    for (var k = 0; k < 10; k++) tone(note(k + 2, 392.0), t + 0.5 + k * 0.17, 0.04, 1.3, false, 0.75);
  }

  /* 遠くの うぐいす */
  function bird() {
    if (!ac || ac.state !== 'running') return;
    var t = ac.currentTime + 0.05, o = ac.createOscillator(), g = ac.createGain(), v = 0.03;
    o.type = 'sine';
    var f = o.frequency, gg = g.gain;
    f.setValueAtTime(1480, t); f.linearRampToValueAtTime(1540, t + 0.95);
    gg.setValueAtTime(0.0001, t); gg.linearRampToValueAtTime(v * 0.25, t + 0.25); gg.linearRampToValueAtTime(v * 0.7, t + 0.92); gg.linearRampToValueAtTime(0.0001, t + 1.0);
    /* ホ */
    f.setValueAtTime(2050, t + 1.04); f.linearRampToValueAtTime(2500, t + 1.1);
    gg.setValueAtTime(0.0001, t + 1.04); gg.linearRampToValueAtTime(v * 0.9, t + 1.06); gg.linearRampToValueAtTime(0.0001, t + 1.12);
    /* ケ */
    f.setValueAtTime(3800, t + 1.15); f.exponentialRampToValueAtTime(2900, t + 1.24);
    gg.setValueAtTime(0.0001, t + 1.15); gg.linearRampToValueAtTime(v, t + 1.17); gg.linearRampToValueAtTime(0.0001, t + 1.25);
    /* キョ */
    f.setValueAtTime(2500, t + 1.28); f.linearRampToValueAtTime(3300, t + 1.33); f.exponentialRampToValueAtTime(2050, t + 1.52);
    gg.setValueAtTime(0.0001, t + 1.28); gg.linearRampToValueAtTime(v * 0.95, t + 1.31); gg.linearRampToValueAtTime(0.0001, t + 1.55);
    var w = ac.createGain(); w.gain.value = 0.9;
    o.connect(g); g.connect(master); g.connect(w); w.connect(rev);
    o.start(t); o.stop(t + 1.7);
  }

  function tick(dt, wind, G) {
    if (!ac || ac.state !== 'running') return;
    var now = ac.currentTime, lv = S.clamp(wind, 0, 4);
    windGain.gain.setTargetAtTime(0.012 + lv * 0.03, now, 0.25);
    windFilt.frequency.setTargetAtTime(260 + lv * 330, now, 0.3);
    birdT -= dt;
    if (birdT <= 0) { birdT = 15 + Math.random() * 12; bird(); }
  }
  function visible(v) {
    if (!ac) return;
    if (v) { if (ac.state === 'suspended') ac.resume(); } else if (ac.state === 'running') ac.suspend();
  }
  S.Audio = { unlock: unlock, pop: pop, mankai: mankai, tick: tick, visible: visible, gust: function () {}, ctx: function () { return ac; } };
})();
