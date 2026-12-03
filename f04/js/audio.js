/* 音：すべて WebAudio で合成（外部ファイルなし）。全体に小さく穏やかに。
   雷鳴は低くゆっくり立ち上がる遠雷で、鋭い破裂音は入れない。 */
'use strict';
(function () {
  var A = G.audio = {};
  var ac = null, master, ok = false;
  var nWhite, nBrown;
  var rainHi, rainLo, windG, windF;
  var nextBird = 0, nextPat = 0;
  var rnd = Math.random;

  function noiseBuf(sec, brown) {
    var n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0, i;
    for (i = 0; i < n; i++) {
      var w = rnd() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    // つなぎ目をなめらかに
    var f = Math.floor(ac.sampleRate * 0.05);
    for (i = 0; i < f; i++) { var t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
    return b;
  }
  function loopSrc(buf, rate) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = buf.duration - 0.05;
    if (rate) s.playbackRate.value = rate;
    s.start(0, rnd() * (buf.duration - 0.1));
    return s;
  }
  function biq(type, f, q) { var b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }
  function gain(v) { var g = ac.createGain(); g.gain.value = v; return g; }
  function chain() { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1]; }
  function panTo(node, p) {
    if (ac.createStereoPanner) { var sp = ac.createStereoPanner(); sp.pan.value = p; node.connect(sp); sp.connect(master); }
    else node.connect(master);
  }

  function setup() {
    master = gain(0.9);
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = 0.012; comp.release.value = 0.3;
    chain(master, comp, ac.destination);
    nWhite = noiseBuf(2.5, false); nBrown = noiseBuf(5, true);
    rainHi = gain(0); chain(loopSrc(nWhite), biq('highpass', 1200), biq('lowpass', 6800), rainHi, master);
    rainLo = gain(0); chain(loopSrc(nBrown), biq('lowpass', 900), biq('highpass', 140), rainLo, master);
    windG = gain(0); windF = biq('bandpass', 380, 0.7); chain(loopSrc(nBrown, 0.8), windF, windG, master);
    ok = true;
  }

  A.unlock = function () {
    try {
      if (!ac) {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC(); setup();
      }
      if (ac.state !== 'running') ac.resume();
    } catch (e) { ok = false; }
  };
  A.visible = function (v) { if (!ac) return; try { if (v) ac.resume(); else ac.suspend(); } catch (e) {} };

  A.update = function (dt, S) {
    if (!ok || ac.state !== 'running') return;
    var t = ac.currentTime, rain = S.rain;
    rainHi.gain.setTargetAtTime(0.075 * Math.pow(rain, 1.5), t, 0.3);
    rainLo.gain.setTargetAtTime(0.20 * rain, t, 0.3);
    windG.gain.setTargetAtTime(0.015 + 0.09 * S.wind * (0.6 + 0.4 * G.noise1(S.time * 0.5)), t, 0.4);
    windF.frequency.setTargetAtTime(300 + 240 * S.wind + 70 * G.noise1(S.time * 0.9), t, 0.4);
    // 晴れているあいだは小鳥。雲が空を覆うと鳴きやむ
    if (S.gloom < 0.3 && rain < 0.05 && S.time > nextBird) { chirp(); nextBird = S.time + 1.6 + rnd() * 3.8; }
    // 大粒の雨のぱらぱら
    if (rain > 0.01 && S.time > nextPat) {
      patter(rain < 0.3 ? 0.05 : 0.022);
      nextPat = S.time + (0.04 + rnd() * 0.26) / (0.35 + rain * 2.2);
    }
  };

  function chirp() {
    var n = 2 + ((rnd() * 4) | 0), f0 = 2500 + rnd() * 1700, t = ac.currentTime + 0.03, vol = 0.016 + rnd() * 0.014;
    var out = gain(1); panTo(out, rnd() * 1.6 - 0.8);
    for (var k = 0; k < n; k++) {
      var o = ac.createOscillator(), g = gain(0);
      o.type = 'sine';
      o.frequency.setValueAtTime(f0 * (1 + 0.14 * rnd()), t);
      o.frequency.exponentialRampToValueAtTime(f0 * (0.74 + rnd() * 0.5), t + 0.075);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.10);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
      t += 0.09 + rnd() * 0.06;
    }
  }

  function patter(vol) {
    var t = ac.currentTime + 0.01, s = ac.createBufferSource(); s.buffer = nWhite;
    var f = biq('bandpass', 1500 + rnd() * 2200, 2.2), g = gain(0);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * (0.5 + rnd()), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045 + rnd() * 0.03);
    s.connect(f); f.connect(g); panTo(g, rnd() * 1.8 - 0.9);
    s.start(t, rnd() * 2, 0.1);
  }

  // 遠雷：ごろごろ…と低く、ゆっくり大きくなってゆっくり消える
  A.thunder = function () {
    if (!ok || ac.state !== 'running') return;
    var t = ac.currentTime + 0.03, dur = 5.2;
    var s = ac.createBufferSource(); s.buffer = nBrown; s.loop = true;
    var lp = biq('lowpass', 300, 0.4);
    lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(120, t + 3.6);
    var g = gain(0), pk = 0.50;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pk, t + 0.5);
    g.gain.linearRampToValueAtTime(pk * 0.62, t + 0.95);
    g.gain.linearRampToValueAtTime(pk * 0.9, t + 1.4);
    g.gain.linearRampToValueAtTime(pk * 0.5, t + 1.95);
    g.gain.linearRampToValueAtTime(pk * 0.64, t + 2.5);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    var body = biq('bandpass', 360, 0.7), bg = gain(0.34);   // 小さなスピーカーでも聞こえる高さの成分を少し
    chain(s, lp, g, master);
    chain(s, body, bg, g);
    s.start(t, rnd() * 3); s.stop(t + dur + 0.1);
  };

  // 稲妻が走るときの、ごく小さな「さーっ」
  A.zap = function () {
    if (!ok || ac.state !== 'running') return;
    var t = ac.currentTime + 0.01, s = ac.createBufferSource(); s.buffer = nWhite; s.loop = true;
    var f = biq('bandpass', 2600, 0.8), g = gain(0);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.028, t + 0.38); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    chain(s, f, g, master); s.start(t); s.stop(t + 1.2);
  };

  // 電気がたまる音：たまるほど高くなる、やわらかい鈴のような音
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568];
  A.spark = function (charge) {
    if (!ok || ac.state !== 'running') return;
    var t = ac.currentTime + 0.01, f = SCALE[Math.min(SCALE.length - 1, Math.floor(G.clamp01(charge) * SCALE.length))];
    var o = ac.createOscillator(), o2 = ac.createOscillator(), g = gain(0), g2 = gain(0.22);
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.01;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(master);
    o.start(t); o2.start(t); o.stop(t + 0.55); o2.stop(t + 0.55);
    // かすかな、ぱちっ
    var s = ac.createBufferSource(); s.buffer = nWhite; var hp = biq('highpass', 4200), cg = gain(0);
    cg.gain.setValueAtTime(0.02, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    chain(s, hp, cg, master); s.start(t, rnd() * 2, 0.08);
  };

  // 雲がふくらむ：ふわっ
  A.puff = function (cover) {
    if (!ok || ac.state !== 'running') return;
    var t = ac.currentTime + 0.01, s = ac.createBufferSource(); s.buffer = nBrown; s.loop = true;
    var f = biq('bandpass', 420, 0.9), g = gain(0);
    f.frequency.setValueAtTime(380 + 200 * cover, t); f.frequency.exponentialRampToValueAtTime(900 + 300 * cover, t + 0.28);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    chain(s, f, g, master); s.start(t, rnd() * 3); s.stop(t + 0.5);
  };

  // しずくの音：ぽちゃん
  A.plink = function () {
    if (!ok || ac.state !== 'running') return;
    var t = ac.currentTime + 0.01, o = ac.createOscillator(), g = gain(0), f0 = 700 + rnd() * 500;
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.9, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
  };
})();
