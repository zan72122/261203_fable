/* 流星群 — 音（WebAudio で合成。どれも小さく、夜らしく静かに）
   本物の流れ星はほとんど音がしないので、流れ星の音は遠い風鈴のようにうすく。夜の虫の声がずっと聞こえる。 */
(function (g) {
  'use strict';
  var RS = g.RS, V = RS.view;
  var A = RS.audio = { ok: false };
  var ac, master, noiseBuf, lastT = {}, bugs = [];
  /* ペンタトニック（ド レ ミ ソ ラ） */
  var P = [261.63, 293.66, 329.63, 392.0, 440.0];
  function note(i) { var o = Math.floor(i / 5), k = ((i % 5) + 5) % 5; return P[k] * Math.pow(2, o); }

  function noise(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function pan(x) {
    var p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = Math.max(-0.8, Math.min(0.8, (x / (V.W || 1)) * 2 - 1)); p.connect(master); return p; }
    return master;
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = noise(3);
      /* 夜風 */
      var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = 0.5;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      var wg = ac.createGain(); wg.gain.value = 0.02;
      s.connect(f); f.connect(wg); wg.connect(master); s.start();
      /* 虫：スズムシ（リーン）とコオロギ（コロコロ） */
      bugs = [
        bug(4300, 46, -0.55, 0.0065, 'suzu'),
        bug(4650, 52, 0.6, 0.005, 'suzu'),
        bug(3900, 17, 0.2, 0.0055, 'koro'),
        bug(3600, 15, -0.3, 0.004, 'koro')
      ];
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  function bug(f, am, p, vol, type) {
    var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    var lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = am;
    var lg = ac.createGain(); lg.gain.value = 0.5;
    var base = ac.createGain(); base.gain.value = 0.5;
    lfo.connect(lg); lg.connect(base.gain);
    var env = ac.createGain(); env.gain.value = 0;
    var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 1.6;
    o.connect(base); base.connect(lp); lp.connect(env);
    var pn = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pn) { pn.pan.value = p; env.connect(pn); pn.connect(master); } else env.connect(master);
    o.start(); lfo.start();
    return { env: env, next: ac.currentTime + 0.5 + Math.random() * 2, vol: vol, type: type };
  }
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(peak, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  /* 風鈴・鉄琴のような澄んだ音 */
  function bell(f, vol, when, dec, out) {
    var t = ac.currentTime + (when || 0), ps = [1, 2.76, 5.4], vs = [1, 0.3, 0.1];
    for (var i = 0; i < 3; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * ps[i];
      env(gn, t, 0.005, (dec || 1.6) / (1 + i), vol * vs[i]);
      o.connect(gn); gn.connect(out || master); o.start(t); o.stop(t + (dec || 1.6) + 0.1);
    }
  }
  /* カリンバのような音 */
  function pluck(f, vol, when, dec, out) {
    var t = ac.currentTime + (when || 0);
    var o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain(), g2 = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 4.02;
    env(gn, t, 0.006, dec || 1.2, vol); env(g2, t, 0.004, 0.16, vol * 0.22);
    o.connect(gn); o2.connect(g2); gn.connect(out || master); g2.connect(out || master);
    o.start(t); o2.start(t); o.stop(t + (dec || 1.2) + 0.1); o2.stop(t + 0.3);
  }
  /* 空気をすべるような、かすかな音 */
  function swish(dur, f0, f1, vol, out, when) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 1.4;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.1);
    s.connect(fl); fl.connect(gn); gn.connect(out || master);
    s.start(t, Math.random() * 2); s.stop(t + dur * 1.2 + 0.05);
  }
  function pad(freqs, vol, dur, when) {
    var t = ac.currentTime + (when || 0);
    for (var i = 0; i < freqs.length; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = freqs[i]; o.detune.value = (Math.random() - 0.5) * 8;
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  /* 流れ星 1 つの音 */
  A.meteor = function (m) {
    if (!this.ok) return;
    var now = ac.currentTime;
    if (lastT.m && now - lastT.m < 0.09) return;
    lastT.m = now;
    var out = pan(m.x0);
    if (m.kind === 'fb') {
      swish(m.dur * 0.9, 900, 260, 0.05, out);
      pad([note(0) / 2, note(3) / 2, note(5) / 2], 0.03, m.dur + 1.5);
      for (var i = 0; i < 4; i++) bell(note(10 + i), 0.018, 0.15 + i * 0.22, 2.2, out);
    } else {
      var k = 8 + ((Math.random() * 6) | 0);
      bell(note(k), Math.min(0.03, 0.012 + 0.01 * m.B), 0, 1.4 + 0.6 * m.B, out);
      swish(Math.max(0.3, m.dur), 3600, 1600, 0.012 + 0.006 * Math.min(2, m.B), out);
    }
  };

  A.play = function (name, k) {
    if (!this.ok) return;
    var now = ac.currentTime;
    if (lastT[name] && now - lastT[name] < 0.05) return;
    lastT[name] = now;
    switch (name) {
      case 'flare': swish(0.5, 700, 200, 0.05, pan(k || 0)); bell(note(7), 0.02, 0.02, 2.5); break;
      case 'shower': pad([note(0), note(2), note(4), note(7)], 0.022, 6); for (var i = 0; i < 5; i++) bell(note(9 + i), 0.012, 0.5 + i * 0.35, 2.4); break;
      case 'quiet': pad([note(-2), note(0), note(2)], 0.02, 6); break;
      case 'tink': pluck(note(12 + ((k || 0) % 5)), 0.012, 0, 0.5); break;
      case 'count': var j = (k || 0) % 10; pluck(note(5 + j), 0.05, 0, 1.1); break;
      case 'frame': bell(note(10), 0.025, 0.05, 2); bell(note(12), 0.02, 0.15, 2); bell(note(14), 0.018, 0.25, 2); break;
    }
  };

  /* 虫の声を少し先まで予約する */
  A.update = function (dt, st) {
    if (!this.ok) return;
    var t = ac.currentTime, lvl = st.bugs === undefined ? 1 : st.bugs;
    for (var i = 0; i < bugs.length; i++) {
      var b = bugs[i];
      if (b.next < t) b.next = t + 0.05;
      while (b.next < t + 0.5) {
        var s = b.next, v = b.vol * lvl * (0.7 + 0.3 * Math.random());
        if (v < 0.0002) { b.next += 1; continue; }
        if (b.type === 'suzu') {
          /* リーン：0.5 秒ほどの澄んだ音 */
          var d = 0.35 + Math.random() * 0.3;
          b.env.gain.setValueAtTime(0, s);
          b.env.gain.linearRampToValueAtTime(v, s + 0.04);
          b.env.gain.setValueAtTime(v, s + d);
          b.env.gain.linearRampToValueAtTime(0, s + d + 0.08);
          b.next = s + d + 0.5 + Math.random() * 1.4;
        } else {
          /* コロコロ：短い節をいくつか */
          var n = 3 + ((Math.random() * 4) | 0), q = s;
          for (var k = 0; k < n; k++) {
            var dd = 0.12 + Math.random() * 0.08;
            b.env.gain.setValueAtTime(0, q);
            b.env.gain.linearRampToValueAtTime(v, q + 0.02);
            b.env.gain.setValueAtTime(v, q + dd);
            b.env.gain.linearRampToValueAtTime(0, q + dd + 0.03);
            q += dd + 0.07;
          }
          b.next = q + 0.8 + Math.random() * 2.2;
        }
      }
    }
  };
})(window);
