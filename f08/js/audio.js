/* おだやかな音（すべて WebAudio で合成。外部ファイルなし） */
(function () {
  'use strict';
  var NJ = window.NJ;
  var A = NJ.audio = { ready: false };
  var ctx = null, master, delay, rainG, rainLowG, airG, padG, padOsc = [], sprayG, splashG, puffG;
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  A.unlock = function () {
    if (ctx) { if (ctx.state !== 'running' && !document.hidden) { try { ctx.resume(); } catch (e) {} } return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    var t = ctx.currentTime;
    master = ctx.createGain(); master.gain.value = 0.0001;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    var tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 7000;
    master.connect(tone); tone.connect(comp); comp.connect(ctx.destination);
    master.gain.linearRampToValueAtTime(0.85, t + 1.6);

    // チャイムの残響（やわらかい やまびこ）
    delay = ctx.createDelay(1.0); delay.delayTime.value = 0.33;
    var fb = ctx.createGain(); fb.gain.value = 0.34;
    var dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    var wet = ctx.createGain(); wet.gain.value = 0.42;
    delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(wet); wet.connect(master);

    // 雨の音: ピンクノイズをろ過
    var sr = ctx.sampleRate, len = Math.floor(sr * 3), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, i;
    for (i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    var xf = Math.floor(sr * 0.25);
    for (i = 0; i < xf; i++) { var k = i / xf; d[len - xf + i] = d[len - xf + i] * (1 - k) + d[i] * k; }
    var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    rainG = ctx.createGain(); rainG.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(rainG); rainG.connect(master);
    var lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 420;
    rainLowG = ctx.createGain(); rainLowG.gain.value = 0;
    src.connect(lp2); lp2.connect(rainLowG); rainLowG.connect(master);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    airG = ctx.createGain(); airG.gain.value = 0;
    src.connect(bp); bp.connect(airG); airG.connect(master);
    // 水しぶき: 細かい「しゃー」と、池に落ちる水の低い音
    var bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 3600; bp2.Q.value = 0.55;
    sprayG = ctx.createGain(); sprayG.gain.value = 0;
    src.connect(bp2); bp2.connect(sprayG); sprayG.connect(master);
    var bp3 = ctx.createBiquadFilter(); bp3.type = 'bandpass'; bp3.frequency.value = 950; bp3.Q.value = 0.8;
    splashG = ctx.createGain(); splashG.gain.value = 0;
    src.connect(bp3); bp3.connect(splashG); splashG.connect(master);
    puffG = ctx.createGain(); puffG.gain.value = 0;
    bp2.connect(puffG); puffG.connect(master);
    src.start();

    // やわらかい持続音（ド・ソ・ミ・レ）
    padG = ctx.createGain(); padG.gain.value = 0;
    var plp = ctx.createBiquadFilter(); plp.type = 'lowpass'; plp.frequency.value = 900;
    padG.connect(plp); plp.connect(master);
    var notes = [130.81, 196.0, 329.63, 392.0, 587.33];
    for (i = 0; i < notes.length; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = notes[i]; o.detune.value = (i % 2 ? 5 : -5);
      g.gain.value = i < 3 ? 0.5 : 0;
      o.connect(g); g.connect(padG); o.start();
      padOsc.push(g);
    }
    A.ready = true;
  };

  A.suspend = function () { if (ctx && ctx.state === 'running') ctx.suspend(); };
  A.resume = function () { if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} } };

  A.setRain = function (v) {
    if (!ctx) return;
    var t = ctx.currentTime;
    rainG.gain.setTargetAtTime(v * 0.26, t, 0.5);
    rainLowG.gain.setTargetAtTime(v * 0.16, t, 0.5);
  };
  A.setAir = function (v) { if (ctx) airG.gain.setTargetAtTime(v * 0.05, ctx.currentTime, 1.2); };
  A.setPad = function (level, bright) {
    if (!ctx) return;
    var t = ctx.currentTime;
    padG.gain.setTargetAtTime(level * 0.085, t, 1.4);
    padOsc[3].gain.setTargetAtTime(bright * 0.42, t, 1.6);
    padOsc[4].gain.setTargetAtTime(bright * 0.26, t, 1.6);
  };

  /* 水しぶき。kind: 'spr' スプリンクラー / 'fnt' 池の噴水 */
  A.setSpray = function (v, kind) {
    if (!ctx) return;
    var t = ctx.currentTime;
    sprayG.gain.setTargetAtTime(v * (kind === 'fnt' ? 0.05 : 0.085), t, 0.35);
    splashG.gain.setTargetAtTime(v * (kind === 'fnt' ? 0.09 : 0.025), t, 0.35);
  };
  /* 出はじめの「ぷしゅっ」 */
  A.puff = function (vol) {
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime;
    puffG.gain.cancelScheduledValues(t);
    puffG.gain.setValueAtTime(0.0001, t); puffG.gain.linearRampToValueAtTime(0.16 * vol, t + 0.025);
    puffG.gain.exponentialRampToValueAtTime(0.0004, t + 0.32);
  };
  /* 小さな虹を見つけたとき: 小さくのぼる音 */
  A.found = function () {
    var seq = [5, 7, 8, 10];
    for (var i = 0; i < seq.length; i++) A.chime(seq[i], 0.55, i * 0.17);
  };

  /* 水のしずく */
  A.plink = function (pitch, vol) {
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime, f0 = 520 + 760 * pitch;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.85, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.22, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0006, t + 0.20);
    o.connect(g); g.connect(master); g.connect(delay);
    o.start(t); o.stop(t + 0.24);
  };

  /* ガラスのようなチャイム。note は 0..10（ドレミソラの音階） */
  A.chime = function (note, vol, when) {
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime + (when || 0);
    var f = SCALE[NJ.clamp(Math.round(note), 0, SCALE.length - 1)];
    var parts = [[1, 1, 1.9], [2, 0.26, 1.1], [3.01, 0.07, 0.6]];
    for (var i = 0; i < parts.length; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain(), p = parts[i];
      o.type = 'sine'; o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.16 * p[1], t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, t + p[2]);
      o.connect(g); g.connect(master); g.connect(delay);
      o.start(t); o.stop(t + p[2] + 0.05);
    }
  };

  /* 小鳥 */
  A.bird = function () {
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime + 0.02, n = 2 + Math.floor(Math.random() * 4), base = 2500 + Math.random() * 1500;
    for (var i = 0; i < n; i++) {
      var ti = t + i * (0.1 + Math.random() * 0.05);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      var f1 = base * (1 + Math.random() * 0.3);
      o.frequency.setValueAtTime(f1, ti); o.frequency.exponentialRampToValueAtTime(f1 * (0.72 + Math.random() * 0.5), ti + 0.07);
      g.gain.setValueAtTime(0.0001, ti); g.gain.linearRampToValueAtTime(0.028, ti + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, ti + 0.085);
      o.connect(g); g.connect(master); g.connect(delay);
      o.start(ti); o.stop(ti + 0.1);
    }
  };

  /* 虹がかかったとき: ゆっくりのぼるアルペジオ */
  A.flourish = function () {
    var seq = [0, 2, 3, 5, 7, 8, 10], i;
    for (i = 0; i < seq.length; i++) A.chime(seq[i], 0.8, i * 0.26);
    A.chime(5, 0.6, seq.length * 0.26 + 0.3); A.chime(7, 0.6, seq.length * 0.26 + 0.32); A.chime(10, 0.5, seq.length * 0.26 + 0.34);
  };
})();
