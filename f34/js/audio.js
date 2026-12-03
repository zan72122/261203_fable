/* 入道雲 — 音（WebAudio で合成。外部の音声ファイルは使わない）
   風・遠くのセミ（昼）・ヒグラシ（夕方）・さわったときの「ぽふっ」・遠い雷のかすかな響き。音量はひかえめ。 */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U;
  var A = NY.audio = { ctx: null };
  var master, noiseBuf, wind, windF, cic, cicAM, nextHigu = 3, paused = false;

  A.unlock = function () {
    try {
      if (!A.ctx) {
        var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
        A.ctx = new AC(); setup();
      }
      if (A.ctx.state === 'suspended' && !paused) A.ctx.resume();
    } catch (e) { /* 音が出せなくても遊べる */ }
  };
  A.pause = function (p) {
    paused = p; if (!A.ctx) return;
    try { if (p) A.ctx.suspend(); else A.ctx.resume(); } catch (e) { }
  };

  function setup() {
    var c = A.ctx;
    master = c.createGain(); master.gain.value = 0.9; master.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 風：ひくい音のざわめき */
    var ws = c.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    windF = c.createBiquadFilter(); windF.type = 'lowpass'; windF.frequency.value = 420; windF.Q.value = 0.4;
    wind = c.createGain(); wind.gain.value = 0;
    ws.connect(windF); windF.connect(wind); wind.connect(master); ws.start();
    /* 遠くのセミの合唱（ジーー） */
    var cs = c.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true; cs.playbackRate.value = 0.97;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4600; bp.Q.value = 2.2;
    cicAM = c.createGain(); cicAM.gain.value = 0.6;
    var lfo = c.createOscillator(); lfo.frequency.value = 47; var lg = c.createGain(); lg.gain.value = 0.4;
    lfo.connect(lg); lg.connect(cicAM.gain); lfo.start();
    cic = c.createGain(); cic.gain.value = 0;
    cs.connect(bp); bp.connect(cicAM); cicAM.connect(cic); cic.connect(master); cs.start();
  }

  function pan(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }

  /* 時間帯に合わせて、風・セミ・ヒグラシ */
  A.update = function (dt, S, t) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var now = A.ctx.currentTime;
    var wv = 0.03 + 0.02 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1);
    wind.gain.setTargetAtTime(wv, now, 0.5);
    windF.frequency.setTargetAtTime(380 + 160 * Math.sin(t * 0.21), now, 0.8);
    var cv = 0.010 * (1 - U.sstep(0.35, 0.85, S)) * (0.75 + 0.25 * Math.sin(t * 0.17));
    cic.gain.setTargetAtTime(cv, now, 0.6);
    if (S > 0.6 && S < 1.9) {
      nextHigu -= dt;
      if (nextHigu <= 0) { higurashi(Math.random() * 1.2 - 0.6, 0.5 + 0.5 * Math.random()); nextHigu = 7 + Math.random() * 8; }
    }
  };

  /* ヒグラシ「カナカナカナ…」 */
  function higurashi(p, vol) {
    var c = A.ctx, t0 = c.currentTime + 0.05;
    var o = c.createOscillator(); o.type = 'sine';
    var gn = c.createGain(); gn.gain.value = 0;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    o.connect(gn); gn.connect(hp); pan(hp, p).connect(master);
    var N = 14 + Math.floor(Math.random() * 8), t = t0, f0 = 4650 + Math.random() * 300;
    for (var i = 0; i < N; i++) {
      var u = i / (N - 1), env = Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.05)) * (1 - 0.6 * u);
      var pk = 0.012 * vol * Math.max(0.15, env), f = f0 - u * 450;
      o.frequency.setValueAtTime(f + 220, t);
      o.frequency.linearRampToValueAtTime(f - 280, t + 0.075);
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(pk, t + 0.012);
      gn.gain.linearRampToValueAtTime(pk * 0.45, t + 0.05);
      gn.gain.linearRampToValueAtTime(0, t + 0.085);
      t += 0.105 + u * u * 0.08;
    }
    o.start(t0); o.stop(t + 0.2);
  }

  /* ぽふっ（さわったとき） */
  A.pop = function (v) {
    if (!A.ctx) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.3);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.16 * v, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    s.connect(f); f.connect(gn); gn.connect(master);
    s.start(t, Math.random() * 1.5); s.stop(t + 0.42);
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(210 + Math.random() * 60, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.22);
    var og = c.createGain(); og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.12 * v, t + 0.015); og.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.28);
  };

  /* 育ちはじめ：ふわっと空気がふくらむ音 */
  A.swell = function () {
    if (!A.ctx) return;
    var c = A.ctx, t = c.currentTime + 0.02;
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(900, t + 2.2);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.06, t + 1.2); gn.gain.linearRampToValueAtTime(0, t + 3);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t); s.stop(t + 3.1);
  };

  /* 遠い雷：光ってから少しおくれて、ひくく小さくゴロゴロ */
  A.thunder = function (strength, delay) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var c = A.ctx, t = c.currentTime + delay, dur = 3.5 + Math.random() * 1.5;
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = 0.5;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140; f.Q.value = 0.7;
    var f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 220;
    var gn = c.createGain(), v = 0.22 * strength;
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(v * 0.6, t + 0.35);
    for (var k = 1; k < 5; k++) gn.gain.linearRampToValueAtTime(v * (0.4 + 0.6 * Math.random()) * (1 - k / 6), t + 0.35 + k * dur / 6);
    gn.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(f2); f2.connect(gn); gn.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  };
})(window);
