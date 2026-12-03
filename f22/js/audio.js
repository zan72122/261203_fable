/* 間欠泉 — 音（WebAudio で合成。こわくない大きさに） */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U;
  var A = GY.audio = { ok: false };
  var ac, master, noiseBuf, brownBuf, simG, rumG, windG, lastBlub = 0;

  function mkNoise(sec, brown) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else { last = last * 0.5 + w * 0.5; d[i] = last; }
    }
    return b;
  }
  function src(buf, rate, loop) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = !!loop; s.playbackRate.value = rate || 1; return s;
  }
  function filt(type, f, q) { var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7; return fl; }
  function gain(v) { var gn = ac.createGain(); gn.gain.value = v; return gn; }
  function loop(buf, rate, type, f, q, v) {
    var s = src(buf, rate, true), fl = filt(type, f, q), gn = gain(v);
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start();
    return gn;
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = gain(0.55);
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = mkNoise(3, false); brownBuf = mkNoise(4, true);
      windG = loop(brownBuf, 0.6, 'lowpass', 420, 0.5, 0.05);
      simG = loop(noiseBuf, 0.8, 'bandpass', 900, 0.8, 0.004);
      rumG = loop(brownBuf, 0.5, 'lowpass', 120, 0.7, 0);
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) { } };

  function env(gn, t, a, hold, d, peak) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(peak, t + a);
    if (hold > 0) gn.gain.setValueAtTime(peak, t + a + hold);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
  }
  function burst(buf, rate, type, f, q, t, a, hold, d, peak) {
    var s = src(buf, rate), fl = filt(type, f, q), gn = gain(0);
    s.connect(fl); fl.connect(gn); gn.connect(master);
    env(gn, t, a, hold, d, peak);
    s.start(t); s.stop(t + a + hold + d + 0.1);
    return { s: s, f: fl, g: gn };
  }
  function tone(type, f0, f1, t, a, d, peak) {
    var o = ac.createOscillator(), gn = gain(0);
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    o.connect(gn); gn.connect(master); env(gn, t, a, 0, d, peak);
    o.start(t); o.stop(t + a + d + 0.05);
  }

  /* ずっと鳴っている音の大きさ（a: 圧力のたまり具合） */
  var lastLevel = 0;
  A.level = function (a, holding) {
    if (!this.ok) return;
    var t = ac.currentTime;
    if (t - lastLevel < 0.1) return;
    lastLevel = t;
    simG.gain.setTargetAtTime(0.004 + 0.035 * a + (holding ? 0.01 : 0), t, 0.3);
    rumG.gain.setTargetAtTime(0.18 * a * a, t, 0.4);
    windG.gain.setTargetAtTime(0.04 + 0.02 * Math.sin(t * 0.3), t, 1);
  };
  /* 地面を押した「どん」 */
  A.thump = function (a) {
    if (!this.ok) return;
    var t = ac.currentTime;
    tone('sine', 85, 42, t, 0.01, 0.28, 0.22 + 0.1 * a);
    burst(brownBuf, 1, 'lowpass', 220, 0.7, t, 0.01, 0, 0.22, 0.2);
  };
  /* 地下でごろごろ */
  A.rumble = function (a) {
    if (!this.ok) return;
    var t = ac.currentTime;
    burst(brownBuf, 0.7, 'lowpass', 150, 0.8, t, 0.15, 0.1, 0.7, 0.12 + 0.22 * a);
  };
  /* 泡がはじける「ぽこ」 */
  A.blub = function (r) {
    if (!this.ok) return;
    var t = ac.currentTime;
    if (t - lastBlub < 0.06) return;
    lastBlub = t;
    var f = 260 + Math.random() * 240 - r * 400;
    tone('sine', Math.max(140, f), Math.max(200, f * 2.1), t, 0.005, 0.07, 0.05);
  };
  /* 盛り上がった湯がくずれる「ざぶん」 */
  A.slosh = function (amp) {
    if (!this.ok) return;
    var t = ac.currentTime;
    burst(noiseBuf, 0.7, 'bandpass', 520, 0.9, t, 0.06, 0.05, 0.5, 0.05 + 0.1 * amp);
  };
  /* ドームがふくらむ */
  A.swell = function () {
    if (!this.ok) return;
    var t = ac.currentTime;
    var b = burst(brownBuf, 0.8, 'lowpass', 90, 1.2, t, 0.9, 0.2, 0.3, 0.3);
    b.f.frequency.setValueAtTime(90, t); b.f.frequency.exponentialRampToValueAtTime(700, t + 1.2);
  };
  /* 噴出：ごうっ → ざあっと降る */
  A.erupt = function (p, extra) {
    if (!this.ok) return;
    var t = ac.currentTime, len = 3.5 + (extra || 0);
    tone('sine', 60, 30, t, 0.02, 1.4, 0.3);
    var r = burst(noiseBuf, 0.9, 'lowpass', 300, 0.6, t, 0.08, 1.2, len, 0.45 * Math.min(1.2, p));
    r.f.frequency.setValueAtTime(300, t); r.f.frequency.exponentialRampToValueAtTime(3200, t + 0.25);
    r.f.frequency.exponentialRampToValueAtTime(900, t + 2.5); r.f.frequency.exponentialRampToValueAtTime(300, t + 1.3 + len);
    /* 落ちてくる水の音 */
    var rain = burst(noiseBuf, 1.2, 'highpass', 2200, 0.5, t + 1.4, 0.8, 1.2 + (extra || 0) * 0.6, 3.5, 0.11);
    void rain;
    if (extra) {
      var t2 = t + 2.3, r2 = burst(noiseBuf, 0.9, 'lowpass', 400, 0.6, t2, 0.08, 0.6, 2.2, 0.22);
      r2.f.frequency.setValueAtTime(400, t2); r2.f.frequency.exponentialRampToValueAtTime(2000, t2 + 0.2); r2.f.frequency.exponentialRampToValueAtTime(400, t2 + 2.5);
    }
  };
  /* 湯が穴へ引く「ごぼごぼ」 */
  A.drain = function () {
    if (!this.ok) return;
    var t = ac.currentTime;
    for (var i = 0; i < 9; i++) {
      var tt = t + 0.2 + i * 0.33 + Math.random() * 0.15, f = 110 + Math.random() * 120;
      tone('sine', f, f * 1.9, tt, 0.01, 0.12, 0.07);
    }
    burst(brownBuf, 0.9, 'bandpass', 260, 1.2, t, 0.4, 1.8, 1.2, 0.12);
  };
  /* 水がしずかにもどる */
  A.refill = function () {
    if (!this.ok) return;
    var t = ac.currentTime;
    burst(noiseBuf, 1, 'bandpass', 1800, 1.5, t, 1.5, 3, 4, 0.025);
  };
  void U;
})(window);
