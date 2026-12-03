/* 砂丘 — 音（WebAudio で合成。風・砂のさらさら・なぞった時のひゅう） */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;
  var A = SD.audio = {
    ac: null, ok: false, master: null, noise: null,
    windG: null, windF: null, hissG: null, hissF: null, padG: null,
    unlock: function () {
      if (this.ok) { if (this.ac && this.ac.state === 'suspended') this.ac.resume(); return; }
      var AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return;
      try {
        var ac = this.ac = new AC();
        this.master = ac.createGain(); this.master.gain.value = 0.55; this.master.connect(ac.destination);
        /* 雑音（2秒） */
        var len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), b0 = 0, b1 = 0, b2 = 0;
        for (var i = 0; i < len; i++) {
          var w = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
          d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;   /* ピンクノイズ */
        }
        this.noise = buf;
        /* 風：低めの帯域 */
        var src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
        this.windF = ac.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.7;
        this.windG = ac.createGain(); this.windG.gain.value = 0;
        src.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master); src.start();
        /* 砂のさらさら：高い帯域 */
        var src2 = ac.createBufferSource(); src2.buffer = buf; src2.loop = true; src2.playbackRate.value = 1.37;
        this.hissF = ac.createBiquadFilter(); this.hissF.type = 'bandpass'; this.hissF.frequency.value = 5200; this.hissF.Q.value = 0.8;
        this.hissG = ac.createGain(); this.hissG.gain.value = 0;
        src2.connect(this.hissF); this.hissF.connect(this.hissG); this.hissG.connect(this.master); src2.start();
        /* 夕暮れの低い響き */
        this.padG = ac.createGain(); this.padG.gain.value = 0; this.padG.connect(this.master);
        [110, 164.8, 220.5].forEach(function (f, i) {
          var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + i * 0.0015);
          var gg = ac.createGain(); gg.gain.value = [0.5, 0.3, 0.18][i];
          o.connect(gg); gg.connect(A.padG); o.start();
        });
        this.ok = true;
      } catch (e) { this.ok = false; }
    },
    pause: function (h) { if (!this.ac) return; if (h) this.ac.suspend(); else this.ac.resume(); },
    update: function (dt) {
      if (!this.ok) return;
      var Rp = SD.rip, G = SD.game, t = this.ac.currentTime;
      /* 近くの風の強さ（全体＋突風） */
      var w = Rp.baseS, gmax = 0;
      for (var i = 0; i < Rp.gusts.length; i++) { var gu = Rp.gusts[i], env = U.sstep(0, 0.25, gu.age) * (1 - U.sstep(gu.life * 0.5, gu.life, gu.age)); gmax = Math.max(gmax, gu.s * env); }
      var ws = Math.max(w, gmax * 0.8);
      var lvl = U.sat(ws / 13);
      var gust = 0.85 + 0.15 * Math.sin(t * 0.9) * Math.sin(t * 2.3 + 1);
      this.windG.gain.setTargetAtTime(0.05 + lvl * lvl * 0.9 * gust, t, 0.15);
      this.windF.frequency.setTargetAtTime(260 + lvl * 1300, t, 0.2);
      var sal = U.sat((ws - Rp.WT) / 6);
      this.hissG.gain.setTargetAtTime(sal * 0.32, t, 0.12);
      /* 夕日が沈むころ、低く静かな響き */
      var pad = G.turned ? U.sstep(2.5, 0, G.sunE) * (1 - U.sstep(-6, -8, G.sunE)) * 0.06 : 0;
      this.padG.gain.setTargetAtTime(pad, t, 1.5);
    },
    burst: function (f0, f1, dur, vol, q) {
      if (!this.ok) return;
      var ac = this.ac, t = ac.currentTime;
      var s = ac.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1 + Math.random() * 0.3;
      var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1.2;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var gg = ac.createGain(); gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25); gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(gg); gg.connect(this.master);
      s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    },
    lastWhoosh: 0,
    whoosh: function (k) {
      if (!this.ok) return;
      var t = this.ac.currentTime;
      if (t - this.lastWhoosh < 0.16) return;
      this.lastWhoosh = t;
      this.burst(500 + k * 600, 1800 + k * 2400, 0.45 + k * 0.2, 0.22 + k * 0.3, 0.9);
    },
    puff: function () { this.burst(2400, 900, 0.35, 0.25, 1.4); },
    cue: function (n) {
      if (!this.ok) return;
      if (n === 'storm') this.burst(180, 900, 2.5, 0.35, 0.6);
      if (n === 'day') this.burst(900, 300, 1.2, 0.15, 0.8);
    }
  };
})(window);
