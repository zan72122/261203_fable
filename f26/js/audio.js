/* 渦潮 — 音（WebAudio で合成。どれも小さく、やわらかく）
   潮の流れのざあざあ（流れの強さで大きく）・渦潮のごうごう（回る速さでうねる）・静かな海のちゃぷちゃぷ・カモメ */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, F = UZ.flow;
  var A = UZ.audio = { ok: false };
  var ac, master, noiseBuf, brownBuf, rush, roar, whoosh, strokeG, gullT = 9, lapT = 2, lastT = {};
  var SCALE = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  var note = 0;

  function mkNoise(sec, brown) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else { last = last * 0.4 + w * 0.6; d[i] = last; }
    }
    return b;
  }
  function loop(buf, type, f, q, gain, rate) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate || 1;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = gain;
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start(0, Math.random() * 2);
    return { g: gn, f: fl, s: s };
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = mkNoise(3, false); brownBuf = mkNoise(4, true);
      rush = loop(noiseBuf, 'lowpass', 900, 0.4, 0, 1);            /* ざあざあ */
      roar = loop(brownBuf, 'lowpass', 220, 0.6, 0, 1);            /* ごうごう */
      whoosh = loop(noiseBuf, 'bandpass', 500, 1.6, 0, 0.8);       /* ぐるぐる */
      strokeG = loop(noiseBuf, 'bandpass', 1400, 1.2, 0, 1.2);     /* なぞる音 */
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function out(pan) {
    if (ac.createStereoPanner && pan) { var p = ac.createStereoPanner(); p.pan.value = U.clamp(pan, -0.9, 0.9); p.connect(master); return p; }
    return master;
  }
  function tone(f0, f1, dur, vol, type, when, pan) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(gn, t, 0.008, dur, vol); o.connect(gn); gn.connect(out(pan)); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(dur, f0, f1, q, vol, type, when, pan) {
    var t = ac.currentTime + (when || 0);
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = ac.createGain(); env(gn, t, Math.min(0.06, dur * 0.3), dur, vol);
    s.connect(fl); fl.connect(gn); gn.connect(out(pan));
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }
  /* マリンバのようなやわらかい音 */
  function mallet(f, vol, when, pan) {
    var t = ac.currentTime + (when || 0);
    [[1, 1], [3.9, 0.22]].forEach(function (p) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * p[0];
      env(gn, t, 0.005, p[0] > 1 ? 0.12 : 0.9, vol * p[1]);
      o.connect(gn); gn.connect(out(pan)); o.start(t); o.stop(t + 1);
    });
  }
  function gull(when) {
    var t = ac.currentTime + when, pan = U.rand(-0.7, 0.7);
    for (var k = 0; k < 2 + (Math.random() * 2 | 0); k++) {
      var tt = t + k * 0.32, o = ac.createOscillator(), gn = ac.createGain(), vib = ac.createOscillator(), vg = ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1500, tt); o.frequency.linearRampToValueAtTime(1900, tt + 0.06); o.frequency.exponentialRampToValueAtTime(1100, tt + 0.26);
      vib.frequency.value = 28; vg.gain.value = 40; vib.connect(vg); vg.connect(o.frequency);
      env(gn, tt, 0.02, 0.26, 0.018);
      o.connect(gn); gn.connect(out(pan)); o.start(tt); o.stop(tt + 0.35); vib.start(tt); vib.stop(tt + 0.35);
    }
  }

  A.play = function (name, o) {
    if (!this.ok) return;
    o = o || {};
    var now = ac.currentTime;
    if (lastT[name] && now - lastT[name] < 0.05) return;
    lastT[name] = now;
    var pan = o.x !== undefined ? o.x : 0;
    switch (name) {
      case 'tap':
        tone(520, 180, 0.16, 0.12, 'sine', 0, pan);
        burst(0.18, 1600, 700, 1.4, 0.07, 'bandpass', 0, pan);
        break;
      case 'plop':
        tone(700, 220, 0.12, 0.1, 'sine', 0, pan);
        burst(0.25, 1200, 500, 1.2, 0.06);
        break;
      case 'eddy':
        /* ぐるっと回る音＋小さな音階 */
        burst(0.7, 380, 1500, 2.2, 0.08, 'bandpass', 0, pan);
        burst(0.6, 1500, 520, 2.2, 0.05, 'bandpass', 0.35, pan);
        mallet(SCALE[note % SCALE.length] * (o.s > 0.6 ? 1 : 0.5) * 2, 0.07, 0.02, pan);
        note = (note + 1 + (Math.random() * 2 | 0)) % SCALE.length;
        break;
      case 'boing':
        tone(300, 900, 0.18, 0.12, 'sine');
        tone(900, 600, 0.2, 0.06, 'triangle', 0.16);
        break;
      case 'swell':
        /* 大きな渦潮ができる：低いうなりと、ゆっくりした和音 */
        burst(4.5, 120, 600, 0.8, 0.12, 'lowpass');
        [261.63, 329.63, 392.0, 523.25].forEach(function (f, i) { mallet(f, 0.06, 0.3 + i * 0.35); });
        break;
      case 'turn':
        /* 潮が変わる：やさしく下りる音 */
        [783.99, 659.25, 523.25, 392.0].forEach(function (f, i) { mallet(f, 0.05, i * 0.5); });
        break;
    }
  };
  /* なぞっている間のしゃーっという音 */
  var strokeAmt = 0;
  A.stroke = function (spd) { strokeAmt = Math.max(strokeAmt, 0.2 + 0.8 * spd); };

  A.update = function (dt) {
    if (!this.ok) return;
    var t = ac.currentTime, S = F.S, b = F.big, bs = b ? U.sat(Math.abs(b.G) / 230) : 0;
    var ph = UZ.game ? UZ.game.phase : '';
    rush.g.gain.setTargetAtTime(0.025 + 0.13 * S * S, t, 0.4);
    rush.f.frequency.setTargetAtTime(500 + 900 * S, t, 0.5);
    roar.g.gain.setTargetAtTime(0.02 + 0.28 * bs, t, 0.6);
    var rot = b ? Math.abs(b.G) / (U.TAU * b.rc * b.rc) : 0;        /* 中心の回る速さ rad/s */
    var wob = 0.5 + 0.5 * Math.sin(F.t * U.TAU * Math.min(1.2, rot * 0.5 + 0.15));
    whoosh.g.gain.setTargetAtTime(0.11 * bs * (0.35 + 0.65 * wob), t, 0.12);
    whoosh.f.frequency.setTargetAtTime(350 + 500 * wob * bs, t, 0.12);
    strokeAmt = U.approach(strokeAmt, 0, 6, dt);
    strokeG.g.gain.setTargetAtTime(0.06 * strokeAmt, t, 0.05);
    /* 静かな海：ちゃぷちゃぷ */
    lapT -= dt;
    if (lapT <= 0) {
      lapT = U.rand(0.5, 1.6) * (S > 0.5 ? 2.5 : 1);
      var calm = 1 - S;
      if (calm > 0.3) burst(U.rand(0.25, 0.5), U.rand(500, 900), U.rand(250, 400), 1.0, 0.035 * calm, 'bandpass', 0, U.rand(-0.6, 0.6));
    }
    /* カモメ（ときどき） */
    gullT -= dt;
    if (gullT <= 0) { gullT = U.rand(14, 30); if (ph !== 'climax') gull(0); }
  };
})(window);
