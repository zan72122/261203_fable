/* 雪見温泉 — 音（WebAudio で合成：湯口のちょろちょろ・風・指で湯をなでる音・雪のかたまり・湯けむりの柱） */
(function (g) {
  'use strict';
  var YK = g.YK;
  var A = YK.audio = { ok: false };
  var ac, master, noiseBuf, trickleG, trickleF, windG, windF, lowG, lastSplash = 0;

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  /* 小さな泡がはじける音をたくさん並べた「ちょろちょろ」 */
  function trickleBuffer(sec) {
    var sr = ac.sampleRate, n = (sr * sec) | 0, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0);
    var count = Math.round(sec * 70);
    for (var k = 0; k < count; k++) {
      var t0 = (Math.random() * (n - sr * 0.08)) | 0, f0 = 500 + Math.random() * 1300, dur = 0.015 + Math.random() * 0.05, a = 0.08 + Math.random() * 0.2;
      var len = (dur * sr) | 0, ph = 0;
      for (var i = 0; i < len; i++) {
        var u = i / len, f = f0 * (1 + u * 0.9);
        ph += f / sr * 6.2832;
        d[t0 + i] += Math.sin(ph) * a * Math.exp(-u * 5) * Math.min(1, i / 40);
      }
    }
    /* 細かい水音 */
    var last = 0;
    for (i = 0; i < n; i++) { last = last * 0.3 + (Math.random() * 2 - 1) * 0.7; d[i] += last * 0.025; }
    /* ループのつなぎ目をなめらかに */
    var fade = (sr * 0.05) | 0;
    for (i = 0; i < fade; i++) { var k2 = i / fade; d[i] = d[i] * k2 + d[n - fade + i] * (1 - k2); }
    return b;
  }
  function loop(buf, rate, type, f, q, gain) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = gain;
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start();
    return { g: gn, f: fl, s: s };
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state !== 'running') { try { ac.resume(); } catch (e) {} } return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      /* iOS：無音を一度鳴らして目をさます */
      var sb = ac.createBufferSource(); sb.buffer = ac.createBuffer(1, 1, 22050); sb.connect(ac.destination); sb.start(0);
      noiseBuf = noise(3);
      var tr = loop(trickleBuffer(4), 1, 'bandpass', 1400, 0.5, 0.0); trickleG = tr.g; trickleF = tr.f;
      var w = loop(noiseBuf, 0.35, 'lowpass', 500, 0.6, 0.0); windG = w.g; windF = w.f;
      var lo = loop(noiseBuf, 0.2, 'lowpass', 160, 0.8, 0.0); lowG = lo.g;
      master.gain.setTargetAtTime(0.55, ac.currentTime, 1.2);
      this.ok = true;
      if (ac.state !== 'running') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  /* 環境の音を状態に合わせる */
  A.setEnv = function (surge, wind) {
    if (!this.ok) return;
    var t = ac.currentTime;
    trickleG.gain.setTargetAtTime(0.18 + 0.16 * (surge - 1), t, 0.4);
    trickleF.frequency.setTargetAtTime(1300 + 300 * (surge - 1), t, 0.4);
    lowG.gain.setTargetAtTime(0.05 + 0.12 * (surge - 1), t, 0.6);
    windG.gain.setTargetAtTime(0.03 + wind * 0.22, t, 0.5);
    windF.frequency.setTargetAtTime(380 + wind * 900, t, 0.5);
  };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  /* 水の泡の音（ぽこっ） */
  function bubble(f0, vol, when, dur) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 2.1, t + dur);
    env(gn, t, 0.004, dur, vol);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(dur, f0, f1, q, vol, when, att) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, att || Math.min(0.05, dur * 0.3), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master);
    s.start(t, Math.random() * 2); s.stop(t + dur + (att || 0) + 0.1);
  }

  A.play = function (name, k) {
    if (!this.ok || ac.state !== 'running') return;
    var now = ac.currentTime;
    k = k === undefined ? 1 : k;
    switch (name) {
      case 'stroke': /* 湯をなでる：ちゃぷ */
        if (now - lastSplash < 0.09) return; lastSplash = now;
        hiss(0.18, 900 + Math.random() * 600, 500, 0.9, 0.05 * k);
        bubble(320 + Math.random() * 380, 0.05 * k, Math.random() * 0.05, 0.06 + Math.random() * 0.05);
        if (Math.random() < 0.5) bubble(500 + Math.random() * 500, 0.035 * k, 0.05 + Math.random() * 0.08, 0.05);
        break;
      case 'tap': /* 指を入れた：ぽちゃ */
        hiss(0.25, 1200, 400, 0.8, 0.07);
        bubble(260 + Math.random() * 200, 0.08, 0.01, 0.1);
        bubble(420 + Math.random() * 300, 0.05, 0.07, 0.07);
        break;
      case 'plop': /* 雪のかたまりが落ちた */
        hiss(0.35, 700, 220, 0.7, 0.09);
        bubble(170 + Math.random() * 60, 0.1, 0.0, 0.16);
        bubble(330, 0.05, 0.12, 0.08);
        break;
      case 'thud': /* 枝から雪が落ちる：どさっ */
        hiss(0.5, 380, 120, 0.6, 0.12, 0, 0.02);
        break;
      case 'column': /* 大きな湯けむりの柱：ふわーっ */
        hiss(2.6, 300, 900, 0.5, 0.06, 0, 0.9);
        break;
      case 'surge': /* 湯がどっと湧く */
        for (var i = 0; i < 10; i++) bubble(160 + Math.random() * 300, 0.06, i * 0.12 + Math.random() * 0.1, 0.12 + Math.random() * 0.1);
        hiss(2.5, 250, 600, 0.5, 0.08, 0, 0.6);
        break;
      case 'gust':
        hiss(3.5, 250, 700, 0.4, 0.07, 0, 1.4);
        break;
      case 'chime': /* 灯籠にさわった：やわらかい音 */
        var f = [523.25, 659.25, 783.99][(Math.random() * 3) | 0];
        var o = ac.createOscillator(), gn = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
        env(gn, now, 0.01, 1.6, 0.05); o.connect(gn); gn.connect(master); o.start(now); o.stop(now + 1.8);
        break;
    }
  };
})(window);
