'use strict';
// 音：すべて WebAudio で合成。穏やかに、小さめに。
(function () {
  var PENTA = [0, 2, 4, 7, 9];
  function noteFreq(i, base) {
    var oct = Math.floor(i / 5), k = ((i % 5) + 5) % 5;
    return (base || 261.63) * Math.pow(2, oct + PENTA[k] / 12);
  }

  var A = TP.audio = {
    ctx: null, master: null, ok: false,
    windG: null, windF: null, noiseBuf: null,
    lastNote: 0, birdT: 4, breathT: 0, tinkleT: 0,

    unlock: function () {
      if (this.ctx) {
        // iPad の Safari は 'interrupted' になることもある
        if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !document.hidden) this.ctx.resume();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var c = this.ctx = new AC();
      var comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
      comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.55;
      this.master.connect(comp);
      // 穏やかな残響（短いノイズのインパルス）
      var len = Math.floor(c.sampleRate * 1.8);
      var ir = c.createBuffer(2, len, c.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * 0.5;
      }
      this.verb = c.createConvolver(); this.verb.buffer = ir;
      this.verbG = c.createGain(); this.verbG.gain.value = 0.28;
      this.verb.connect(this.verbG); this.verbG.connect(this.master);
      // ノイズ
      var nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
      var last = 0;
      for (i = 0; i < nd.length; i++) { var w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; nd[i] = last * 3.2 + w * 0.12; }
      this.noiseBuf = nb;
      // 風の音（ずっと鳴る）
      var src = c.createBufferSource(); src.buffer = nb; src.loop = true;
      this.windF = c.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.5;
      this.windG = c.createGain(); this.windG.gain.value = 0;
      src.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master);
      src.start();
      // 高めの風のさらさら
      var src2 = c.createBufferSource(); src2.buffer = nb; src2.loop = true; src2.playbackRate.value = 1.37;
      this.hissF = c.createBiquadFilter(); this.hissF.type = 'bandpass'; this.hissF.frequency.value = 2600; this.hissF.Q.value = 0.8;
      this.hissG = c.createGain(); this.hissG.gain.value = 0;
      src2.connect(this.hissF); this.hissF.connect(this.hissG); this.hissG.connect(this.master);
      src2.start();
      // 無音を一度鳴らして確実に音の出口を開く（古い iOS 対策）
      var sil = c.createBufferSource(); sil.buffer = c.createBuffer(1, 1, c.sampleRate);
      sil.connect(c.destination); sil.start(0);
      if (c.state !== 'running') c.resume();
      this.ok = true;
    },

    now: function () { return this.ctx ? this.ctx.currentTime : 0; },

    // やわらかい鐘（サイン＋倍音）
    bell: function (f, vol, dur, when, pan) {
      if (!this.ok) return;
      var c = this.ctx, t = (when || c.currentTime) + 0.005;
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = f;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.76;
      var g2 = c.createGain(); g2.gain.value = 0.18;
      o1.connect(g); o2.connect(g2); g2.connect(g);
      var out = g;
      if (c.createStereoPanner && pan) { var p = c.createStereoPanner(); p.pan.value = TP.clamp(pan, -0.8, 0.8); g.connect(p); out = p; }
      out.connect(this.master); out.connect(this.verb);
      o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    },

    // 木琴のようなぽろん
    pluck: function (f, vol, pan, when) {
      if (!this.ok) return;
      var c = this.ctx, t = (when || c.currentTime) + 0.005;
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      var o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 4.0;
      var g2 = c.createGain();
      g2.gain.setValueAtTime(vol * 0.25, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 5;
      o.connect(lp); lp.connect(g); o2.connect(g2); g2.connect(this.master);
      var out = g;
      if (c.createStereoPanner && pan) { var p = c.createStereoPanner(); p.pan.value = TP.clamp(pan, -0.8, 0.8); g.connect(p); out = p; }
      out.connect(this.master); out.connect(this.verb);
      o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 0.2);
    },

    // ふーっという息・風
    breath: function (vol, dur, f0, f1, pan) {
      if (!this.ok) return;
      var c = this.ctx, t = c.currentTime + 0.005;
      var s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      s.playbackRate.value = 1.2;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      s.connect(bp); bp.connect(g);
      var out = g;
      if (c.createStereoPanner && pan) { var p = c.createStereoPanner(); p.pan.value = TP.clamp(pan, -0.8, 0.8); g.connect(p); out = p; }
      out.connect(this.master);
      s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    },

    glide: function (f0, f1, vol, dur) {
      if (!this.ok) return;
      var c = this.ctx, t = c.currentTime + 0.005;
      var o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(this.master); g.connect(this.verb);
      o.start(t); o.stop(t + dur + 0.05);
    },

    pad: function (notes, vol, dur) {
      if (!this.ok) return;
      var c = this.ctx, t = c.currentTime + 0.01;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      var g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(0, t + dur);
      lp.connect(g); g.connect(this.master); g.connect(this.verb);
      for (var i = 0; i < notes.length; i++) {
        var o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = notes[i];
        o.detune.value = (Math.random() - 0.5) * 10;
        o.connect(lp); o.start(t); o.stop(t + dur + 0.1);
      }
    },

    panX: function (x) { return (x / TP.view.W - 0.5) * 1.4; },
    xNote: function (x, lo) { return noteFreq(Math.round(TP.clamp(x / TP.view.W, 0, 1) * 9) + (lo || 5)); },

    // ---- できごと ----
    ev: function (name, x, extra) {
      if (!this.ok) return;
      var c = this.ctx, t = c.currentTime, pan = this.panX(x || TP.view.W / 2);
      switch (name) {
        case 'open': this.bell(this.xNote(x, 7), 0.10, 1.6, 0, pan); this.bell(this.xNote(x, 7) * 1.5, 0.04, 1.2, t + 0.08, pan); break;
        case 'close': this.bell(noteFreq(9), 0.06, 1.0, 0, pan); this.bell(noteFreq(7), 0.05, 1.2, t + 0.18, pan); break;
        case 'lie': this.glide(330, 247, 0.04, 0.9); break;
        case 'rise': this.glide(247, 392, 0.04, 1.3); break;
        case 'brush': this.bell(noteFreq(10), 0.05, 1.0, 0, pan); break;
        case 'ball':
          for (var i = 0; i < 5; i++) this.bell(noteFreq(10 + i), 0.055, 1.6, t + i * 0.09, pan);
          break;
        case 'tuft': this.pluck(noteFreq(4), 0.03, pan); break;
        case 'release':
          if (t - this.breathT > 0.22) { this.breathT = t; this.breath(0.10 * (extra || 1), 0.9, 1800, 700, pan); }
          if (t - this.tinkleT > 0.09) { this.tinkleT = t; this.bell(noteFreq(12 + ((Math.random() * 6) | 0)), 0.018, 0.9, 0, pan); }
          break;
        case 'sprout':
          if (t - this.lastNote > 0.07) { this.lastNote = t; this.pluck(this.xNote(x, 5), 0.07, pan); }
          break;
        case 'tap': this.breath(0.05, 0.5, 1400, 900, pan); break;
        case 'gust':
          this.breath(0.22, 3.2, 300, 1600, -0.3);
          this.pad([noteFreq(0, 130.8), noteFreq(2, 130.8), noteFreq(4, 130.8), noteFreq(7, 130.8)], 0.05, 6);
          break;
        case 'butterfly': this.bell(noteFreq(13), 0.03, 0.6, 0, pan); this.bell(noteFreq(14), 0.025, 0.6, t + 0.07, pan); break;
      }
    },

    bird: function () {
      if (!this.ok) return;
      var c = this.ctx, t = c.currentTime + 0.01;
      var n = 2 + ((Math.random() * 3) | 0), base = 2600 + Math.random() * 1400;
      var pan = (Math.random() - 0.5) * 1.4;
      for (var i = 0; i < n; i++) {
        var o = c.createOscillator(); o.type = 'sine';
        var t0 = t + i * (0.12 + Math.random() * 0.05);
        o.frequency.setValueAtTime(base * 1.15, t0);
        o.frequency.exponentialRampToValueAtTime(base * 0.8, t0 + 0.08);
        var g = c.createGain();
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.012, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.1);
        var out = g;
        if (c.createStereoPanner) { var p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
        o.connect(g); out.connect(this.master); out.connect(this.verb);
        o.start(t0); o.stop(t0 + 0.12);
      }
    },

    update: function (dt) {
      if (!this.ok) return;
      var W = TP.wind;
      var lvl = TP.clamp(W.base / 30, 0, 1.2) * 0.35 + W.gustLevel * 0.9 + TP.clamp(W.fingerLevel / 1500, 0, 1) * 0.35;
      var t = this.ctx.currentTime;
      this.windG.gain.setTargetAtTime(0.025 + 0.06 * lvl, t, 0.25);
      this.windF.frequency.setTargetAtTime(380 + 900 * lvl, t, 0.3);
      this.hissG.gain.setTargetAtTime(0.004 + 0.02 * lvl, t, 0.3);
      this.birdT -= dt;
      if (this.birdT < 0) { this.birdT = 6 + Math.random() * 10; this.bird(); }
    }
  };
})();
