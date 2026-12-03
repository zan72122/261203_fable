/* はなび — 音（WebAudio で合成。すべて穏やかに、低めの音量で） */
(function () {
  'use strict';
  var HB = window.HB;
  var AU = HB.audio = {};
  var ctx = null, master = null, revIn = null, noiseBuf = null, crackBuf = null, ambGain = null;
  var failed = false;

  function makeNoise(sec) {
    var n = (ctx.sampleRate * sec) | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  /* ぱらぱら…という火の粉の音 */
  function makeCrackle(sec) {
    var sr = ctx.sampleRate, n = (sr * sec) | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    var env = 0, dec = Math.exp(-1 / (sr * 0.004));
    for (var i = 0; i < n; i++) {
      if (Math.random() < 0.0011) env = 0.25 + Math.random() * 0.75;
      d[i] = (Math.random() * 2 - 1) * env;
      env *= dec;
    }
    return b;
  }
  /* 遠くの山にひびく残響 */
  function makeIR(sec) {
    var sr = ctx.sampleRate, n = (sr * sec) | 0, b = ctx.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0;
      for (var i = 0; i < n; i++) {
        var t = i / n;
        var k = 0.5 * (1 - t) + 0.03;             /* 後ろほどこもる */
        lp += ((Math.random() * 2 - 1) - lp) * k;
        d[i] = lp * Math.pow(1 - t, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
      }
    }
    return b;
  }
  /* 夏の夜の虫の声（ループ） */
  function makeAmbient() {
    var sr = ctx.sampleRate, sec = 8, n = sr * sec, b = ctx.createBuffer(2, n, sr);
    var Lc = b.getChannelData(0), Rc = b.getChannelData(1), TAU = Math.PI * 2;
    for (var i = 0; i < n; i++) {
      var t = i / sr;
      /* 鈴虫ふう：リーン、リーン */
      var p1 = t % 2, e1 = p1 < 1.15 ? Math.sin(Math.PI * p1 / 1.15) : 0;
      var v1 = Math.sin(TAU * 4100 * t) * (0.5 + 0.5 * Math.sin(TAU * 36 * t)) * e1 * e1;
      /* こおろぎふう：コロコロコロ */
      var p2 = (t + 0.7) % 1.6, v2 = 0;
      if (p2 < 0.66) { var q = (p2 % 0.22) / 0.22; v2 = Math.sin(TAU * 2900 * t) * (q < 0.6 ? Math.sin(Math.PI * q / 0.6) : 0); }
      /* 遠くの細い声 */
      var v3 = Math.sin(TAU * 5200 * t) * (0.5 + 0.5 * Math.sin(TAU * 58 * t)) * (0.6 + 0.4 * Math.sin(TAU * t / 4));
      Lc[i] = v1 * 0.5 + v2 * 0.12 + v3 * 0.1;
      Rc[i] = v1 * 0.18 + v2 * 0.34 + v3 * 0.13;
    }
    return b;
  }

  function init() {
    var AC = AU._AC || window.AudioContext || window.webkitAudioContext;
    if (!AC) { failed = true; return; }
    try {
      ctx = new AC();
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* なくてもよい */ }
      master = ctx.createGain(); master.gain.value = 0.62;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8500;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.005; comp.release.value = 0.3;
      master.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
      var rev = ctx.createConvolver(); rev.buffer = makeIR(2.8);
      var rg = ctx.createGain(); rg.gain.value = 0.55;
      revIn = ctx.createGain(); revIn.connect(rev); rev.connect(rg); rg.connect(master);
      noiseBuf = makeNoise(2.5);
      crackBuf = makeCrackle(3.2);
      /* 虫の声 */
      var amb = ctx.createBufferSource(); amb.buffer = makeAmbient(); amb.loop = true;
      ambGain = ctx.createGain(); ambGain.gain.value = 0;
      var alp = ctx.createBiquadFilter(); alp.type = 'lowpass'; alp.frequency.value = 6500;
      amb.connect(alp); alp.connect(ambGain); ambGain.connect(master);
      amb.start();
      ambGain.gain.setValueAtTime(0, ctx.currentTime);
      ambGain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 4);
    } catch (e) { failed = true; ctx = null; }
  }

  AU.unlock = function () {
    if (failed) return;
    if (!ctx) init();
    if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* 無視 */ } }
  };
  AU.suspend = function () { if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) { /* 無視 */ } } };
  AU.resume = function () { if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* 無視 */ } } };
  function ok() { return ctx && (ctx.state === 'running' || AU._AC); }
  AU._ctx = function () { return ctx; };
  AU.ready = ok;

  function noise(t, dur, type, f0, f1, q, peak, attack, send) {
    if (!isFinite(t + dur + f0 + f1 + peak)) return;   /* 音は遊びの飾り。おかしな値なら鳴らさないだけ */
    var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(master);
    if (send) { var s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(revIn); }
    src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
  }
  function tone(t, dur, f0, f1, peak, attack, send, type) {
    if (!isFinite(t + dur + f0 + f1 + peak)) return;
    var o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    if (send) { var s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(revIn); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  /* 筒から打ち出す「ポン」 */
  AU.pon = function (size) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01;
    tone(t, 0.3, 150 - 30 * size, 52, 0.3 + 0.14 * size, 0.008, 0.25);
    tone(t, 0.2, 290 - 50 * size, 110, 0.07 + 0.04 * size, 0.006, 0.25, 'triangle');   /* 小さなスピーカーでも聞こえる帯域 */
    noise(t, 0.2, 'lowpass', 900, 220, 0.5, 0.2, 0.006, 0.2);
  };

  /* 昇っていく「しゅるる…」。大玉には、やさしい笛 */
  AU.rise = function (dur, whistle) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.05;
    var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 1.4;
    fl.frequency.setValueAtTime(1700, t);
    fl.frequency.exponentialRampToValueAtTime(700, t + dur * 0.85);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.85);
    src.connect(fl); fl.connect(g); g.connect(master);
    src.start(t, Math.random() * 2); src.stop(t + dur);
    if (whistle) {
      var o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(1180, t);
      o.frequency.exponentialRampToValueAtTime(760, t + dur * 0.82);
      var lfo = ctx.createOscillator(); lfo.frequency.value = 10.5;
      var lg = ctx.createGain(); lg.gain.value = 26;
      lfo.connect(lg); lg.connect(o.frequency);
      var wg = ctx.createGain();
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.022, t + 0.25);
      wg.gain.setValueAtTime(0.022, t + dur * 0.5);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.84);
      o.connect(wg); wg.connect(master);
      var ws = ctx.createGain(); ws.gain.value = 0.5; wg.connect(ws); ws.connect(revIn);
      o.start(t); lfo.start(t); o.stop(t + dur); lfo.stop(t + dur);
    }
  };

  /* 開く「ドーン」。おなかにひびく低い音＋やわらかい余韻 */
  AU.boom = function (size, delay) {
    if (!ok()) return;
    var t = ctx.currentTime + (delay || 0);
    tone(t, 1.0 + 0.7 * size, 104 - 26 * size, 36, 0.3 + 0.42 * size, 0.012, 0.5);
    tone(t, 0.6 + 0.4 * size, 215 - 50 * size, 78, 0.06 + 0.1 * size, 0.012, 0.5, 'triangle');
    noise(t, 0.9 + 0.7 * size, 'lowpass', 1100, 110, 0.4, 0.12 + 0.22 * size, 0.012, 0.6);
    noise(t, 0.08, 'bandpass', 1700, 1700, 0.7, 0.05 + 0.04 * size, 0.004, 0.4);
    /* 山からのこだま */
    noise(t + 0.62, 1.1, 'lowpass', 300, 90, 0.4, 0.05 + 0.05 * size, 0.08, 0.5);
  };

  /* 火の粉の「ぱらぱら」「さらさら」 */
  AU.crackle = function (level, delay, dur) {
    if (!ok() || !level) return;
    var t = ctx.currentTime + (delay || 0);
    dur = dur || 2.4;
    var src = ctx.createBufferSource(); src.buffer = crackBuf; src.loop = true;
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.085 * level, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(master);
    var s = ctx.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(revIn);
    src.start(t, Math.random() * 3); src.stop(t + dur + 0.05);
  };

  /* ---------------- 遊びの効果音（やさしい、ペンタトニックの音） ---------------- */
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760];
  function bellNote(t, f, peak, dur, send) {
    tone(t, dur, f, f * 0.998, peak, 0.004, send || 0.5);
    tone(t, dur * 0.6, f * 2.01, f * 2, peak * 0.3, 0.003, send || 0.5);
    tone(t, dur * 0.35, f * 3.02, f * 3, peak * 0.12, 0.002, send || 0.5);
  }
  /* 小皿をさわった「ぽろん」（色ごとに音の高さがちがう） */
  AU.plink = function (i, v) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.005, f = PENTA[(((i | 0) % PENTA.length) + PENTA.length) % PENTA.length];
    bellNote(t, f, 0.06 * (v === undefined ? 1 : v), 0.5, 0.3);
  };
  /* 「ぴったり」の鈴 */
  AU.bell = function () {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01;
    bellNote(t, 1568, 0.09, 1.6, 0.7);
    bellNote(t + 0.09, 2093, 0.06, 1.4, 0.7);
    noise(t, 0.25, 'highpass', 6000, 6000, 0.7, 0.03, 0.002, 0.5);
  };
  /* 図鑑の点が灯る・三つ星 */
  AU.chime = function (i) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.02, b = (((i | 0) % 5) + 5) % 5;
    for (var k = 0; k < 3; k++) bellNote(t + k * 0.11, PENTA[b + k * 2], 0.05, 0.9, 0.6);
  };
  /* 金の星が星座に入る */
  AU.star = function (i) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01;
    bellNote(t, PENTA[5 + ((((i | 0) % 5) + 5) % 5)], 0.05, 1.0, 0.7);
  };
  /* 色の波「しゃらら」 */
  AU.shimmer = function (i) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01, b = (((i | 0) % 4) + 4) % 4;
    for (var k = 0; k < 5; k++) bellNote(t + k * 0.06, PENTA[b + k], 0.03, 0.6, 0.6);
  };
  /* 分かれる「ぴゅいっ」 */
  AU.split = function (n) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01;
    for (var k = 0; k < Math.min(n, 3); k++) tone(t + k * 0.05, 0.25, 900 + k * 220, 1500 + k * 260, 0.035, 0.01, 0.4);
  };
  /* 曲がる「すいっ」 */
  AU.swish = function () {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01;
    noise(t, 0.3, 'bandpass', 900, 2400, 2, 0.05, 0.03, 0.3);
  };
  /* 咲き直し「ぱちぱち」 */
  AU.sparkle = function (n) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.02;
    for (var k = 0; k < Math.min(n || 3, 6); k++) {
      var tt = t + k * 0.045 + Math.random() * 0.02;
      tone(tt, 0.16, 1400 + Math.random() * 900, 700, 0.03, 0.003, 0.5);
      noise(tt, 0.06, 'highpass', 3000, 3000, 0.7, 0.03, 0.002, 0.4);
    }
  };
  /* 新しい小皿・星座・流れ星 */
  AU.fanfare = function () {
    if (!ok()) return;
    var t = ctx.currentTime + 0.02, seq = [0, 2, 4, 5, 7];
    for (var k = 0; k < seq.length; k++) bellNote(t + k * 0.1, PENTA[seq[k]], 0.055, 1.2, 0.6);
  };
  /* おねがいがかなった：遠くの歓声と拍手 */
  AU.cheer = function () {
    if (!ok()) return;
    var t = ctx.currentTime + 0.05;
    noise(t, 1.6, 'bandpass', 1200, 900, 0.8, 0.05, 0.25, 0.6);
    for (var k = 0; k < 14; k++) noise(t + Math.random() * 1.2, 0.05, 'bandpass', 2200, 2200, 1.2, 0.04, 0.002, 0.4);
    AU.chime(2);
  };
  /* ほしのこの声（ことばではない、小さな鳴き声） */
  AU.chirp = function (kind) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.01;
    if (kind === 'giggle') { for (var k = 0; k < 4; k++) tone(t + k * 0.08, 0.09, 1300 + k * 60, 1700, 0.03, 0.005, 0.3, 'triangle'); }
    else if (kind === 'yawn') { tone(t, 1.1, 700, 380, 0.035, 0.2, 0.4, 'triangle'); }
    else if (kind === 'hop') { tone(t, 0.14, 600, 1200, 0.03, 0.005, 0.3, 'triangle'); }
    else if (kind === 'happy') { tone(t, 0.2, 880, 1320, 0.035, 0.005, 0.4, 'triangle'); tone(t + 0.16, 0.25, 1100, 1760, 0.035, 0.005, 0.4, 'triangle'); }
    else if (kind === 'wake') { tone(t, 0.18, 800, 1300, 0.035, 0.01, 0.4, 'triangle'); tone(t + 0.22, 0.18, 900, 1500, 0.035, 0.01, 0.4, 'triangle'); }
  };

  /* 千輪の小さな花の「ぽ、ぽぽ、ぽ」 */
  AU.pops = function (n) {
    if (!ok()) return;
    var t = ctx.currentTime + 0.1;
    for (var i = 0; i < Math.min(n, 3); i++) {
      var tt = t + Math.random() * 0.06;
      tone(tt, 0.22, 230 + Math.random() * 90, 90, 0.07, 0.005, 0.5);
      noise(tt, 0.12, 'lowpass', 1500, 400, 0.5, 0.045, 0.004, 0.4);
    }
  };
})();
