/* 氷山が生まれる — 音（WebAudio で合成：風・水の音・氷のきしみ・ひび・ポチャン・崩落のとどろき・大きな水音・泡のはじける音） */
(function (g) {
  'use strict';
  var IB = g.IB;
  var A = IB.audio = { ok: false };
  var ac, master, muffle, noiseBuf, brownBuf, windG, lapG, lapF, fizzG, lastT = {};

  function noise(sec, brown) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else { last = last * 0.4 + w * 0.6; d[i] = last; }
    }
    return b;
  }
  function loopNoise(buf, rate, type, f, q, gain) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = gain;
    s.connect(fl); fl.connect(gn); gn.connect(muffle); s.start();
    return { g: gn, f: fl };
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
      muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.5;
      muffle.connect(master); master.connect(comp); comp.connect(ac.destination);
      noiseBuf = noise(3, false); brownBuf = noise(4, true);
      var w = loopNoise(brownBuf, 1, 'lowpass', 500, 0.4, 0.05); windG = w.g;
      var l = loopNoise(noiseBuf, 0.6, 'bandpass', 700, 0.6, 0.0); lapG = l.g; lapF = l.f;
      var fz = loopNoise(noiseBuf, 1.0, 'highpass', 3500, 0.7, 0.0); fizzG = fz.g;
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function burst(buf, dur, f0, f1, q, vol, type, when, rate) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate || 1;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, Math.min(0.03, dur * 0.2), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(muffle);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }
  function tone(type, f0, f1, dur, vol, when, att) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    env(gn, t, att || 0.01, dur, vol);
    o.connect(gn); gn.connect(muffle); o.start(t); o.stop(t + dur + (att || 0.01) + 0.05);
  }
  function gap(name, sec) { var now = ac.currentTime; if (lastT[name] && now - lastT[name] < sec) return false; lastT[name] = now; return true; }

  /* 氷のきしみ（低く、ぎゅーっと） */
  A.creak = function (e) {
    if (!this.ok || !gap('creak', 0.35)) return;
    var t = ac.currentTime, f = 90 + Math.random() * 120;
    var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.7 + Math.random() * 0.6), t + 0.5);
    var fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 300 + Math.random() * 300; fl.Q.value = 6;
    var am = ac.createOscillator(); am.frequency.value = 25 + Math.random() * 30; var amg = ac.createGain(); amg.gain.value = 0.5;
    var gn = ac.createGain(); env(gn, t, 0.08, 0.5 + Math.random() * 0.4, 0.05 * e);
    am.connect(amg); amg.connect(gn.gain);
    o.connect(fl); fl.connect(gn); gn.connect(muffle); o.start(t); am.start(t); o.stop(t + 1.2); am.stop(t + 1.2);
  };
  /* ひび（パキッ） */
  A.crack = function (e) {
    if (!this.ok || !gap('crack', 0.07)) return;
    burst(noiseBuf, 0.06, 3000, 1500, 1.5, 0.22 * e, 'bandpass');
    tone('sine', 900 + Math.random() * 900, 400, 0.12, 0.05 * e);
    burst(brownBuf, 0.4, 200, 80, 1, 0.12 * e, 'lowpass', 0.01);
  };
  /* ポチャン（小さなかけらが落ちる） */
  A.plop = function (e) {
    if (!this.ok || !gap('plop', 0.05)) return;
    var f = 500 + Math.random() * 300 - e * 200;
    tone('sine', f, f * 0.45, 0.14, 0.12 * Math.min(1, 0.4 + e));
    burst(noiseBuf, 0.25 + e * 0.4, 2500, 600, 0.8, 0.12 * Math.min(1.5, 0.3 + e), 'bandpass', 0.01);
    if (e > 0.6) burst(brownBuf, 0.8, 300, 60, 0.7, 0.2 * e, 'lowpass');
  };
  /* うめくような長いきしみ（倒れはじめ） */
  A.groan = function (e) {
    if (!this.ok) return;
    var t = ac.currentTime;
    for (var i = 0; i < 3; i++) {
      var o = ac.createOscillator(); o.type = 'sawtooth';
      var f = 55 + i * 23 + Math.random() * 10;
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.6, t + 4);
      var fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 260; fl.Q.value = 4;
      var gn = ac.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.06 * e, t + 1.2);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + 5);
      o.connect(fl); fl.connect(gn); gn.connect(muffle); o.start(t); o.stop(t + 5.2);
    }
    for (var k = 0; k < 7; k++) A.crackLater(0.4 + k * 0.5 + Math.random() * 0.3, 0.6);
  };
  A.crackLater = function (when, e) {
    if (!this.ok) return;
    burst(noiseBuf, 0.05, 2600, 1200, 1.5, 0.25 * e, 'bandpass', when);
    burst(brownBuf, 0.6, 180, 60, 1, 0.25 * e, 'lowpass', when + 0.01);
  };
  /* どーん（崩落のとどろき） */
  A.boom = function (e) {
    if (!this.ok) return;
    var t = ac.currentTime;
    tone('sine', 70, 28, 3.5, 0.5 * e, 0, 0.02);
    tone('triangle', 110, 40, 2.0, 0.18 * e, 0.02, 0.01);
    burst(brownBuf, 5, 400, 60, 0.7, 0.7 * e, 'lowpass', 0, 0.8);
    burst(noiseBuf, 0.3, 1800, 500, 0.8, 0.3 * e, 'bandpass');
  };
  /* ざばーん（大きな水しぶき） */
  A.roar = function (e) {
    if (!this.ok) return;
    burst(noiseBuf, 3.5 * e + 0.5, 3000, 400, 0.4, 0.45 * e, 'lowpass', 0.05);
    burst(noiseBuf, 2.2 * e + 0.3, 1500, 600, 0.6, 0.25 * e, 'bandpass', 0.3);
    for (var i = 0; i < 10 * e; i++) burst(noiseBuf, 0.3 + Math.random() * 0.4, 2500, 700, 1, 0.08, 'bandpass', 1 + Math.random() * 3);
  };
  /* 波が来た（ざざー） */
  A.wave = function (e) {
    if (!this.ok || !gap('wave', 2)) return;
    burst(noiseBuf, 2.2, 600, 1600, 0.5, 0.12 * e, 'bandpass');
    burst(brownBuf, 2.5, 200, 120, 0.5, 0.15 * e, 'lowpass', 0.4);
  };
  /* 泡がはじける（氷の中の古い空気が出てくる、ぷちぷち） */
  A.fizz = function (e) {
    if (!this.ok) return;
    var n = Math.round(4 + 10 * e);
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 1.2;
      burst(noiseBuf, 0.012 + Math.random() * 0.02, 3000 + Math.random() * 4000, 2000, 3, 0.05 + 0.08 * e * Math.random(), 'bandpass', w);
    }
  };
  /* カモメ（遠くで） */
  A.gull = function () {
    if (!this.ok || !gap('gull', 3)) return;
    var t = ac.currentTime;
    for (var i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
      var w = i * 0.28, o = ac.createOscillator(), gn = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = 'sawtooth'; var f = 900 + Math.random() * 150;
      o.frequency.setValueAtTime(f, t + w); o.frequency.linearRampToValueAtTime(f * 1.25, t + w + 0.06); o.frequency.linearRampToValueAtTime(f * 0.8, t + w + 0.2);
      fl.type = 'bandpass'; fl.frequency.value = 1800; fl.Q.value = 3;
      env(gn, t + w, 0.02, 0.2, 0.018);
      o.connect(fl); fl.connect(gn); gn.connect(muffle); o.start(t + w); o.stop(t + w + 0.3);
    }
  };
  /* ずっと鳴っている音の大きさ。under: 0..1（水の中ほどこもった音） */
  var gullT = 6;
  A.ambient = function (dt, lap, under, fizz) {
    if (!this.ok) return;
    var t = ac.currentTime;
    lapG.gain.setTargetAtTime(0.02 + 0.06 * lap * (1 - under), t, 0.3);
    lapF.frequency.setTargetAtTime(500 + 300 * Math.sin(t * 0.7), t, 0.5);
    windG.gain.setTargetAtTime(0.045 * (1 - under * 0.7), t, 0.5);
    fizzG.gain.setTargetAtTime(0.012 * fizz * under, t, 0.4);
    muffle.frequency.setTargetAtTime(under > 0.5 ? 900 : 18000, t, 0.4);
    gullT -= dt;
    if (gullT < 0) { gullT = 7 + Math.random() * 12; if (under < 0.5) A.gull(); }
  };
})(window);
