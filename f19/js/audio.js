/* オーロラ — 音（WebAudio で合成。夜の静けさをこわさない、小さな風とやわらかい響き） */
(function (g) {
  'use strict';
  var AR = g.AR;
  var AC = g.AudioContext || g.webkitAudioContext;

  var S = AR.audio = {
    ctx: null, master: null, ok: false, noise: null, windG: null, shimG: null, shimF: null, traceV: 0,

    unlock: function () {
      if (!AC) return;
      try {
        if (!this.ctx) this.setup();
        if (this.ctx.state !== 'running') this.ctx.resume();
        if (!this.unlocked) {
          /* iPad Safari：無音を一度鳴らすと音が出るようになる */
          var b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
          s.buffer = b; s.connect(this.ctx.destination); s.start(0);
          this.unlocked = true;
        }
      } catch (e) { /* 音が出せない環境では何もしない */ }
    },
    setup: function () {
      var c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
      /* ノイズ（風・きらめきの元） */
      var len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      this.noise = buf;
      /* 風：低いノイズがゆっくり強くなったり弱くなったり */
      var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.4;
      this.windG = c.createGain(); this.windG.gain.value = 0.0;
      src.connect(lp); lp.connect(this.windG); this.windG.connect(this.master); src.start();
      this.windF = lp;
      /* なぞったときの、かすかなきらめき（高い帯のノイズ） */
      var w2 = c.createBufferSource(); w2.buffer = this.makeWhite(); w2.loop = true;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 2.2;
      this.shimG = c.createGain(); this.shimG.gain.value = 0;
      w2.connect(bp); bp.connect(this.shimG); this.shimG.connect(this.master); w2.start();
      this.shimF = bp;
      this.ok = true;
      var self = this;
      setInterval(function () { self.tick(); }, 100);
    },
    makeWhite: function () {
      var c = this.ctx, len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    },
    tick: function () {
      if (!this.ok || this.ctx.state !== 'running') return;
      var t = this.ctx.currentTime, gm = AR.game ? AR.game.time : 0;
      var w = 0.05 + 0.035 * Math.sin(gm * 0.23) + 0.02 * Math.sin(gm * 0.61);
      this.windG.gain.setTargetAtTime(w, t, 0.8);
      this.windF.frequency.setTargetAtTime(300 + 160 * Math.sin(gm * 0.17), t, 1);
      this.traceV *= 0.6;
      this.shimG.gain.setTargetAtTime(0.012 * this.traceV, t, 0.15);
    },
    trace: function (v) {
      if (!this.ok) return;
      this.traceV = Math.min(1, this.traceV + v * 0.5);
      this.shimF.frequency.setTargetAtTime(4200 + 2400 * Math.random(), this.ctx.currentTime, 0.2);
    },
    /* やわらかい鐘のような和音 */
    bell: function (freqs, vol, dur, delay) {
      var c = this.ctx, t0 = c.currentTime + (delay || 0);
      for (var i = 0; i < freqs.length; i++) {
        var o = c.createOscillator(), gn = c.createGain();
        o.type = 'sine'; o.frequency.value = freqs[i];
        gn.gain.setValueAtTime(0, t0 + i * 0.09);
        gn.gain.linearRampToValueAtTime(vol, t0 + i * 0.09 + 0.04);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.09 + dur);
        o.connect(gn); gn.connect(this.master);
        o.start(t0 + i * 0.09); o.stop(t0 + i * 0.09 + dur + 0.1);
      }
    },
    /* ゆっくりふくらむ低い響き */
    swellTone: function (base, vol, dur) {
      var c = this.ctx, t0 = c.currentTime, fr = [base, base * 1.5, base * 2, base * 3];
      for (var i = 0; i < fr.length; i++) {
        var o = c.createOscillator(), gn = c.createGain();
        o.type = i === 0 ? 'triangle' : 'sine'; o.frequency.value = fr[i]; o.detune.value = (Math.random() - 0.5) * 8;
        gn.gain.setValueAtTime(0.0001, t0);
        gn.gain.exponentialRampToValueAtTime(vol / (i + 1), t0 + dur * 0.4);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(gn); gn.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.1);
      }
    },
    play: function (name, v) {
      if (!this.ok || this.ctx.state !== 'running') return;
      v = v === undefined ? 1 : v;
      if (name === 'appear') this.bell([1318.5, 1975.5, 2637], 0.02 * v, 2.4);
      else if (name === 'burst') { this.swellTone(110, 0.09, 7); this.bell([659.3, 987.8, 1318.5, 1975.5], 0.025, 4.5, 0.6); }
      else if (name === 'swell') this.swellTone(98, 0.05 * v, 6);
      else if (name === 'drop') {
        var c = this.ctx, t0 = c.currentTime, o = c.createOscillator(), gn = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(900, t0); o.frequency.exponentialRampToValueAtTime(420, t0 + 0.18);
        gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.05, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
        o.connect(gn); gn.connect(this.master); o.start(t0); o.stop(t0 + 0.35);
      }
    },
    pause: function (hidden) {
      if (!this.ctx) return;
      try { if (hidden) this.ctx.suspend(); else this.ctx.resume(); } catch (e) { /* なし */ }
    }
  };
})(window);
