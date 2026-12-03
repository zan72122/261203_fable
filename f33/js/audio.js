/* 雲海 — 音（すべてその場で作る：風・朝の小鳥・雲海と日の出の和音・さわった時の音）
   最初にさわった時に音が出るようになる（ブラウザの決まり）。 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U;
  var A = UK.audio = { on: false };
  var ac = null, master = null, wet = null, noise = null, windG = null, windF = null, rumbleG = null;
  var last = {}, nextBird = 0, gustT = 0;
  var PENTA = [523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5];

  function build() {
    var AC = g.AudioContext || g.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    comp.connect(ac.destination);
    master = ac.createGain(); master.gain.value = 0; master.connect(comp);
    /* 山の上の広がり（短い響き） */
    var len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    var conv = ac.createConvolver(); conv.buffer = ir;
    wet = ac.createGain(); wet.gain.value = 0.35; wet.connect(conv); conv.connect(master);
    /* 雑音のもと */
    var nl = ac.sampleRate * 2, nb = ac.createBuffer(1, nl, ac.sampleRate), nd = nb.getChannelData(0);
    for (var j = 0; j < nl; j++) nd[j] = Math.random() * 2 - 1;
    noise = nb;
    /* 風：ゆっくり強くなったり弱くなったり */
    var s1 = ac.createBufferSource(); s1.buffer = noise; s1.loop = true;
    windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 520; windF.Q.value = 0.7;
    windG = ac.createGain(); windG.gain.value = 0.0;
    s1.connect(windF); windF.connect(windG); windG.connect(master);
    var s2 = ac.createBufferSource(); s2.buffer = noise; s2.loop = true; s2.playbackRate.value = 0.7;
    var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170;
    rumbleG = ac.createGain(); rumbleG.gain.value = 0.0;
    s2.connect(lp); lp.connect(rumbleG); rumbleG.connect(master);
    s1.start(); s2.start();
    return true;
  }

  A.unlock = function () {
    if (!ac) { if (!build()) return; }
    if (ac.state === 'suspended') ac.resume();
    if (!A.on) {
      A.on = true;
      /* iOS：無音を一度鳴らして目を覚ます */
      var b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(0);
      master.gain.setTargetAtTime(0.9, ac.currentTime, 0.8);
      /* 途中から音が出るとき、もう過ぎた節目の和音を静かに */
      var G = UK.game;
      if (G && G.seaDone) pad([196.0, 293.7, 392.0, 493.9], 0.5, 2, 3, 5);
    }
  };
  A.pause = function (hidden) {
    if (!ac) return;
    if (hidden) ac.suspend(); else if (A.on) ac.resume();
  };

  /* ---------- 部品 ---------- */
  function out(pan, dry, wetAmt) {
    var gn = ac.createGain(), node = gn;
    if (ac.createStereoPanner) { var p = ac.createStereoPanner(); p.pan.value = pan || 0; gn.connect(p); node = p; }
    var d = ac.createGain(); d.gain.value = dry == null ? 1 : dry; node.connect(d); d.connect(master);
    if (wetAmt) { var w = ac.createGain(); w.gain.value = wetAmt; node.connect(w); w.connect(wet); }
    return gn;
  }
  function tone(f, t0, dur, vol, type, pan, wetAmt, f1) {
    var o = ac.createOscillator(), e = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    e.gain.setValueAtTime(0.0001, t0);
    e.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.2));
    e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(e); e.connect(out(pan, 1, wetAmt));
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  /* やわらかい和音（ゆっくりわきあがって消える） */
  function pad(freqs, vol, att, hold, rel) {
    var t0 = ac.currentTime + 0.05, lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t0); lp.frequency.linearRampToValueAtTime(1600, t0 + att + hold);
    var e = ac.createGain(); e.gain.setValueAtTime(0.0001, t0);
    e.gain.linearRampToValueAtTime(0.06 * vol, t0 + att);
    e.gain.setValueAtTime(0.06 * vol, t0 + att + hold);
    e.gain.linearRampToValueAtTime(0.0001, t0 + att + hold + rel);
    lp.connect(e); e.connect(out(0, 0.8, 0.6));
    freqs.forEach(function (f, i) {
      [-4, 4].forEach(function (det) {
        var o = ac.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle';
        o.frequency.value = f; o.detune.value = det + (Math.random() - 0.5) * 3;
        o.connect(lp); o.start(t0); o.stop(t0 + att + hold + rel + 0.1);
      });
    });
  }
  function noiseBurst(t0, dur, vol, type, f0, f1, q, pan) {
    var s = ac.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    var f = ac.createBiquadFilter(); f.type = type; f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.6);
    var e = ac.createGain(); e.gain.setValueAtTime(0.0001, t0);
    e.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.3);
    e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(e); e.connect(out(pan, 1, 0.25));
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  }
  /* 小鳥のさえずり（遠くの声は小さく、こもる） */
  function chirp(t0, vol, pan) {
    var kind = Math.random(), n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800, t = t0;
    for (var i = 0; i < n; i++) {
      var d = 0.05 + Math.random() * 0.07;
      if (kind < 0.5) tone(base * (1 + 0.08 * i), t, d, vol, 'sine', pan, 0.5, base * (0.78 + 0.1 * i));
      else tone(base * 0.9, t, d, vol, 'sine', pan, 0.5, base * 1.25);
      t += d + 0.03 + Math.random() * 0.05;
    }
  }

  /* ---------- 節目と、さわった時 ---------- */
  A.cue = function (name) {
    if (!ac || !A.on) return;
    var now = ac.currentTime;
    if (last[name] && now - last[name] < 0.12) return;
    last[name] = now;
    var r = Math.random;
    switch (name) {
      case 'sea':      /* 谷がすっかり雲の海になった */
        pad([196.0, 293.7, 392.0, 493.9], 1, 4, 4, 7); break;
      case 'sunrise':  /* 朝日：あたたかい和音と、きらきら */
        pad([261.6, 329.6, 392.0, 523.3, 659.3], 1.1, 3, 6, 9);
        [1046.5, 1318.5, 1568.0, 2093.0, 1568.0, 2637.0].forEach(function (f, i) { tone(f, now + 0.6 + i * 0.32, 2.4, 0.05, 'sine', (i % 2 ? 0.4 : -0.4), 0.8); });
        gustT = 3; break;
      case 'whoosh':   /* 霧がふわっとわく */
        noiseBurst(now, 1.1, 0.22, 'bandpass', 300, 1100, 0.9, (r() - 0.5) * 0.6);
        tone(PENTA[Math.floor(r() * 4)] / 2, now + 0.05, 0.9, 0.04, 'sine', 0, 0.7); break;
      case 'ripple':   /* 雲海に輪がひろがる：やさしい音 */
        tone(PENTA[Math.floor(r() * PENTA.length)], now, 1.6, 0.09, 'sine', (r() - 0.5) * 0.6, 0.8);
        tone(420 + r() * 80, now, 0.45, 0.06, 'sine', 0, 0.4, 210);
        noiseBurst(now, 0.8, 0.05, 'lowpass', 900, 300, 0.7, 0); break;
      case 'star':     /* 流れ星 */
        for (var i = 0; i < 6; i++) tone(PENTA[7 - i] * 2, now + i * 0.07, 0.9, 0.035, 'sine', 0.6 - i * 0.2, 0.9); break;
      case 'birds':
        chirp(now, 0.06, (r() - 0.5) * 1.2); chirp(now + 0.35 + r() * 0.3, 0.045, (r() - 0.5) * 1.2); break;
      case 'rustle':   /* 草がざわっ */
        noiseBurst(now, 0.55, 0.12, 'highpass', 2600, 4200, 0.6, (r() - 0.5) * 0.8);
        noiseBurst(now + 0.12, 0.45, 0.07, 'highpass', 3200, 2400, 0.6, (r() - 0.5) * 0.8); break;
    }
  };

  /* ---------- いつも流れている音（太陽の高さで変わる） ---------- */
  var upd = 0;
  A.update = function (dt, e, T) {
    if (!ac || !A.on) return;
    upd -= dt; gustT = Math.max(0, gustT - dt);
    if (upd > 0) return;
    upd = 0.4;
    var now = ac.currentTime;
    /* 風：日の出のころ少し吹く（山の上の朝の風） */
    var w = 0.05 + 0.035 * Math.sin(now * 0.23) * Math.sin(now * 0.071 + 1) + 0.04 * (gustT > 0 ? 1 : 0);
    windG.gain.setTargetAtTime(Math.max(0.015, w), now, 0.9);
    windF.frequency.setTargetAtTime(420 + 260 * (0.5 + 0.5 * Math.sin(now * 0.17)), now, 1.2);
    rumbleG.gain.setTargetAtTime(0.06, now, 2);
    /* 朝の小鳥：空が明るくなるほど よく鳴く */
    var rate = U.sstep(-3, 2, e);
    if (rate > 0.02 && now > nextBird) {
      chirp(now + 0.05, 0.012 + 0.02 * Math.random(), (Math.random() - 0.5) * 1.6);
      nextBird = now + (2.5 + Math.random() * 5) / rate;
    }
  };
})(window);
