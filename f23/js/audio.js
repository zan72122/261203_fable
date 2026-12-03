/* 鍾乳洞 — 音（WebAudio で合成）：しずく、洞窟の残響とこだま、低い空気の音、早送り・転機・柱の音 */
(function (g) {
  'use strict';
  var CV = g.CV;
  var A = CV.audio = { ok: false };
  var ac, master, dry, revIn, echoIn, padG, shimG, shimF, airG, hasPan = false;
  var recent = [];
  /* A マイナー・ペンタトニック */
  var PENTA = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

  function makeIR(sec) {
    var sr = ac.sampleRate, n = (sr * sec) | 0, b = ac.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0;
      for (var i = 0; i < n; i++) {
        var t = i / sr;
        /* 高い音ほど早く消える（岩の洞窟） */
        var cut = 0.55 * Math.exp(-t * 1.1) + 0.05;
        lp += (Math.random() * 2 - 1 - lp) * cut;
        var env = Math.exp(-t * 1.55) * (t < 0.012 ? t / 0.012 : 1);
        d[i] = lp * env * 1.6;
      }
      /* はじめの反射（近い岩はだからの跳ね返り） */
      var taps = [0.011, 0.019, 0.031, 0.043, 0.058, 0.071, 0.093];
      for (var k = 0; k < taps.length; k++) {
        var at = ((taps[k] + (ch ? 0.004 * k : 0)) * sr) | 0;
        if (at < n) d[at] += (Math.random() < 0.5 ? -1 : 1) * 0.5 * Math.exp(-k * 0.25);
      }
    }
    return b;
  }
  function brown(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    return b;
  }
  function white(sec) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  var noiseBuf = null;

  A.unlock = function () {
    if (this.ok) { if (ac.state !== 'running') { try { ac.resume(); } catch (e) {} } return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 2.6;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ac.destination);
      dry = ac.createGain(); dry.gain.value = 0.55; dry.connect(master);
      /* 残響 */
      var conv = ac.createConvolver(); conv.buffer = makeIR(4.2);
      revIn = ac.createGain(); revIn.gain.value = 1;
      var revOut = ac.createGain(); revOut.gain.value = 0.62;
      revIn.connect(conv); conv.connect(revOut); revOut.connect(master);
      /* こだま（遠い壁からのはっきりした跳ね返り） */
      echoIn = ac.createGain(); echoIn.gain.value = 1;
      var dl = ac.createDelay(1.5); dl.delayTime.value = 0.41;
      var fb = ac.createGain(); fb.gain.value = 0.34;
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300;
      var eo = ac.createGain(); eo.gain.value = 0.32;
      echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(eo); eo.connect(master); eo.connect(revIn);
      noiseBuf = white(2);
      /* 洞窟の空気（ごく低い音） */
      var air = ac.createBufferSource(); air.buffer = brown(6); air.loop = true;
      var af = ac.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 160;
      airG = ac.createGain(); airG.gain.value = 0.05;
      air.connect(af); af.connect(airG); airG.connect(master); air.start();
      /* 早送りのやわらかな和音と、きらきらした音 */
      padG = ac.createGain(); padG.gain.value = 0; padG.connect(revIn); padG.connect(dry);
      [220, 329.63, 440, 659.25].forEach(function (f, i) {
        var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + (i - 1.5) * 0.0012);
        var og = ac.createGain(); og.gain.value = [0.5, 0.35, 0.3, 0.15][i];
        o.connect(og); og.connect(padG); o.start();
      });
      var sh = ac.createBufferSource(); sh.buffer = noiseBuf; sh.loop = true;
      shimF = ac.createBiquadFilter(); shimF.type = 'bandpass'; shimF.frequency.value = 3000; shimF.Q.value = 6;
      shimG = ac.createGain(); shimG.gain.value = 0;
      sh.connect(shimF); shimF.connect(shimG); shimG.connect(revIn); sh.start();
      hasPan = !!ac.createStereoPanner;
      /* 無音を一度鳴らす（iPad の Safari 用） */
      var sb = ac.createBufferSource(); sb.buffer = ac.createBuffer(1, 1, 22050); sb.connect(master); sb.start(0);
      this.ok = true;
      if (ac.state !== 'running') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  /* 音の出口（左右・近さ・残響の量） */
  function out(pan, vol, wet) {
    var g0 = ac.createGain(); g0.gain.value = 1;
    var node = g0;
    if (hasPan) { var p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g0.connect(p); node = p; }
    var gd = ac.createGain(); gd.gain.value = vol * (1 - wet * 0.6);
    var gw = ac.createGain(); gw.gain.value = vol * wet;
    var ge = ac.createGain(); ge.gain.value = vol * wet * 0.55;
    node.connect(gd); gd.connect(dry); node.connect(gw); gw.connect(revIn); node.connect(ge); ge.connect(echoIn);
    return g0;
  }
  function busy() {
    var t = ac.currentTime;
    while (recent.length && t - recent[0] > 0.12) recent.shift();
    if (recent.length > 6) return true;
    recent.push(t); return false;
  }

  /* しずくの音
     water: 池に落ちる「ぽちゃん」（水の中にできる泡の音：高さが上がりながら消える）
     stone: 石の上の「ぴちゃっ」 */
  A.drip = function (o) {
    if (!this.ok || busy()) return;
    var t = ac.currentTime + 0.005;
    var dst = out(o.pan || 0, o.vol || 0.5, o.wet === undefined ? 0.6 : o.wet);
    var f0 = o.f || 1200;
    if (o.kind === 'water') {
      var os = ac.createOscillator(), gn = ac.createGain();
      os.type = 'sine';
      os.frequency.setValueAtTime(f0, t); os.frequency.exponentialRampToValueAtTime(f0 * 2.1, t + 0.06);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.5, t + 0.003); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      os.connect(gn); gn.connect(dst); os.start(t); os.stop(t + 0.13);
      /* 小さなあとの泡 */
      var o2 = ac.createOscillator(), g2 = ac.createGain(), t2 = t + 0.03 + Math.random() * 0.03;
      o2.frequency.setValueAtTime(f0 * 1.5, t2); o2.frequency.exponentialRampToValueAtTime(f0 * 2.6, t2 + 0.035);
      g2.gain.setValueAtTime(0.0001, t2); g2.gain.exponentialRampToValueAtTime(0.14, t2 + 0.002); g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.05);
      o2.connect(g2); g2.connect(dst); o2.start(t2); o2.stop(t2 + 0.07);
    } else {
      var os3 = ac.createOscillator(), g3 = ac.createGain();
      os3.type = 'sine';
      os3.frequency.setValueAtTime(f0 * 1.9, t); os3.frequency.exponentialRampToValueAtTime(f0 * 2.4, t + 0.03);
      g3.gain.setValueAtTime(0.0001, t); g3.gain.exponentialRampToValueAtTime(0.26, t + 0.002); g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      os3.connect(g3); g3.connect(dst); os3.start(t); os3.stop(t + 0.07);
    }
    /* 当たった瞬間の小さな音 */
    var s = ac.createBufferSource(); s.buffer = noiseBuf;
    var bf = ac.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = o.kind === 'water' ? 2200 : 3600; bf.Q.value = 1.2;
    var ng = ac.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(o.kind === 'water' ? 0.12 : 0.3, t + 0.001); ng.gain.exponentialRampToValueAtTime(0.0001, t + (o.kind === 'water' ? 0.02 : 0.035));
    s.connect(bf); bf.connect(ng); ng.connect(dst); s.start(t, Math.random() * 1.5); s.stop(t + 0.06);
  };
  A.note = function (i) { return PENTA[Math.max(0, Math.min(PENTA.length - 1, i))]; };

  function bell(f, vol, when, dec, dst) {
    var t = ac.currentTime + (when || 0);
    var ps = [1, 2.32, 4.25, 6.63], vs = [1, 0.45, 0.22, 0.1];
    for (var i = 0; i < ps.length; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * ps[i];
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol * vs[i], t + 0.006);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dec / (1 + i * 0.7));
      o.connect(gn); gn.connect(dst); o.start(t); o.stop(t + dec + 0.1);
    }
  }
  function pad(fs, vol, att, hold, rel, dst) {
    var t = ac.currentTime;
    for (var i = 0; i < fs.length; i++) {
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = fs[i];
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + att);
      gn.gain.setValueAtTime(vol, t + att + hold); gn.gain.exponentialRampToValueAtTime(0.0001, t + att + hold + rel);
      o.connect(gn); gn.connect(dst); o.start(t); o.stop(t + att + hold + rel + 0.1);
    }
  }

  A.play = function (name, k) {
    if (!this.ok) return;
    var d;
    switch (name) {
      case 'reveal':
        d = out(0, 0.5, 0.8);
        pad([110, 164.81, 220, 329.63, 440, 659.25], 0.05, 2.4, 2.5, 5, d);
        break;
      case 'lighton':
        d = out(k || 0, 0.35, 0.8);
        bell(PENTA[[0, 2, 3, 4, 5, 1][((Math.random() * 6) | 0)]] / 2, 0.08, 0, 3.5, d);
        break;
      case 'meet':
        d = out(k || 0, 0.7, 0.75);
        bell(110, 0.22, 0, 6, d);
        bell(220, 0.1, 0.02, 5, d);
        for (var i = 0; i < 5; i++) bell(PENTA[5 + i], 0.05, 0.25 + i * 0.13, 2.5, d);
        break;
      case 'touch':
        d = out(k || 0, 0.25, 0.7);
        bell(PENTA[6 + ((Math.random() * 4) | 0)], 0.035, 0, 1.6, d);
        break;
      case 'finale':
        d = out(0, 0.5, 0.85);
        pad([220, 277.18, 329.63, 440, 554.37], 0.04, 2.0, 2.0, 6, d);
        break;
    }
  };

  /* 続く音 */
  A.update = function (dt, st) {
    if (!this.ok) return;
    var t = ac.currentTime;
    var ff = st.ff || 0;
    padG.gain.setTargetAtTime(0.022 * ff, t, 0.4);
    shimG.gain.setTargetAtTime(0.03 * ff, t, 0.3);
    shimF.frequency.setTargetAtTime(2400 + 2600 * ff, t, 0.5);
    airG.gain.setTargetAtTime(0.045 + 0.02 * (st.open || 0), t, 1.0);
  };
})(window);
