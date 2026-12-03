/* 干潮と満潮 — 音（WebAudio で合成。どれも小さく、やわらかく）
   波の音は画面の波（中央の列の位相）に合わせて鳴る。潮が引くと海の音は遠く小さくなる。 */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U;
  var A = TD.audio = { ok: false };
  var ac, master, noiseBuf, seaG, seaF, swG, swF, windG, lastPsi = 0, birdT = 5, gullT = 9, lastMoonStep = -1, lastT = {};
  var SCALE = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  function loopNoise(rate, type, f, q, gain) {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = gain;
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start();
    return { g: gn, f: fl };
  }
  A.unlock = function () {
    if (this.ok) { if (ac.state !== 'running') { try { ac.resume(); } catch (e) {} } return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      /* iOS：無音を一度鳴らして音を出せる状態に */
      var sb = ac.createBuffer(1, 1, 22050), ss = ac.createBufferSource(); ss.buffer = sb; ss.connect(ac.destination); ss.start(0);
      noiseBuf = noise(4);
      var s1 = loopNoise(0.5, 'lowpass', 420, 0.4, 0.0); seaG = s1.g; seaF = s1.f;          /* 遠い海鳴り */
      var s2 = loopNoise(1.0, 'bandpass', 1800, 0.6, 0.0); swG = s2.g; swF = s2.f;           /* 寄せ波・引き波のさざめき */
      var s3 = loopNoise(0.3, 'lowpass', 500, 0.5, 0.010); windG = s3.g;                     /* 風 */
      this.ok = true;
      if (ac.state !== 'running') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function bell(f, vol, when, dec) {
    var t = ac.currentTime + (when || 0);
    var o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain(), g2 = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76;
    env(gn, t, 0.005, dec || 1.6, vol); env(g2, t, 0.003, (dec || 1.6) * 0.3, vol * 0.18);
    o.connect(gn); o2.connect(g2); gn.connect(master); g2.connect(master);
    o.start(t); o2.start(t); o.stop(t + (dec || 1.6) + 0.1); o2.stop(t + (dec || 1.6) * 0.3 + 0.1);
  }
  function sweep(f0, f1, dur, vol, when, type) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(gn, t, Math.min(0.01, dur * 0.2), dur, vol);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(type, f, q, dur, vol, when, f1) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, Math.min(0.25, dur * 0.2), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(master);
    var off = Math.random() * 2; s.start(t, off); s.stop(t + dur + 0.3);
  }
  function once(k, gap) { var n = ac.currentTime; if (lastT[k] && n - lastT[k] < gap) return false; lastT[k] = n; return true; }

  /* 波が砕けた：ざぶん（近いほど大きく明るい） */
  function crash(near) {
    burst('lowpass', 900 + 900 * near, 0.5, 1.6 + near, 0.05 + 0.16 * near, 0, 380);
    burst('bandpass', 2400, 0.7, 0.9 + near * 0.8, 0.02 + 0.05 * near, 0.08, 1200);
  }

  A.update = function (dt, GM) {
    if (!this.ok) return;
    var t = ac.currentTime, W = TD.water;
    var beach = U.sstep(0.6, 0.95, GM.tn), mid = U.sstep(0.1, 0.6, GM.tn);
    /* 海鳴り：満潮ほど近く大きい */
    seaG.gain.setTargetAtTime(0.05 + 0.10 * mid + 0.12 * beach, t, 0.4);
    seaF.frequency.setTargetAtTime(300 + 500 * beach, t, 0.4);
    windG.gain.setTargetAtTime(0.010 + 0.012 * (1 - mid), t, 1);
    /* 中央の列の波の位相 */
    if (W && W.psi) {
      var c = (W.G.bw / 2) | 0, ps = W.psi[c];
      if (lastPsi < 0.8 && ps >= 0.8) crash(0.25 + 0.75 * beach * beach + 0.15 * mid);
      /* はい上がり・引き波のさざめき */
      var sw = ps < 0.26 ? ps / 0.26 : ps < 0.6 ? 1 - (ps - 0.26) / 0.34 : 0;
      swG.gain.setTargetAtTime((0.008 + 0.05 * beach + 0.012 * mid) * sw, t, 0.12);
      swF.frequency.setTargetAtTime(ps < 0.26 ? 1500 : 2600, t, 0.3);
      lastPsi = ps;
    }
    /* 鳥の声 */
    birdT -= dt;
    if (birdT < 0) {
      birdT = 3 + Math.random() * 6;
      /* シギ：ピッ、ピピッ */
      var n = 1 + (Math.random() * 3 | 0), base = 3600 + Math.random() * 900, v = 0.016 + 0.01 * (1 - mid);
      for (var i = 0; i < n; i++) sweep(base * 1.08, base * 0.86, 0.05, v, i * 0.11);
    }
    gullT -= dt;
    if (gullT < 0) {
      gullT = 10 + Math.random() * 14;
      /* カモメ：遠くでミャーオ */
      var f0 = 1300 + Math.random() * 300;
      sweep(f0 * 0.9, f0 * 1.15, 0.12, 0.010, 0, 'triangle'); sweep(f0 * 1.15, f0 * 0.7, 0.35, 0.012, 0.12, 'triangle');
    }
    /* 月を動かすと、高さに合わせて鈴がひとつずつ鳴る */
    var step = Math.round(TD.moon.n * 9);
    if (lastMoonStep < 0) lastMoonStep = step;
    if (step !== lastMoonStep && (GM.grab || GM.glide)) { bell(SCALE[Math.max(0, Math.min(9, step))], 0.05, 0, 1.4); }
    lastMoonStep = step;
  };
  A.tap = function (k) {
    if (!this.ok) return;
    if (k === 'sea') { sweep(700, 260, 0.16, 0.09); burst('bandpass', 2500, 0.8, 0.35, 0.05, 0.02); }
    else if (k === 'pool') { sweep(1100, 380, 0.12, 0.09); sweep(1500, 700, 0.08, 0.04, 0.09); }
    else if (k === 'sand') { burst('lowpass', 1200, 0.6, 0.16, 0.07); }
  };
  A.event = function (e) {
    if (!this.ok) return;
    if (e === 'low') { [0, 2, 4, 7].forEach(function (k, i) { bell(SCALE[k], 0.05, i * 0.22, 2.2); }); }
    else if (e === 'moonTap' && once('mt', 0.4)) { bell(SCALE[TD.moon.n > 0.5 ? 2 : 6], 0.06, 0, 1.6); }
  };
})(window);
