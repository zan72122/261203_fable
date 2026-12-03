'use strict';
/* 音: すべて WebAudio で合成（外部ファイルなし）。水音・ポンプのやわらかい拍・オルゴール風の音楽。音量はひかえめ。 */
(function () {
  var A = FS.audio = {};
  var ac = null, master = null, rev = null, noiseBuf = null;
  var wFilt = null, wGain = null, rGain = null;
  var unlocked = false, failed = false;
  var music = { on: false, next: 0, step: 0, tr: 0 };
  var EIGHTH = 60 / 84 / 2;
  var CH = [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]];
  var ARP = [0, 1, 2, 3, 2, 1, 2, 3];
  var MEL = [[79, 76, 72, 76], [81, 76, 72, 76], [77, 81, 84, 81], [79, 83, 86, 83]];
  var PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
  var TR = [0, 2, -3, 5];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function init() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { failed = true; return; }
    try { ac = new AC(); } catch (e) { failed = true; ac = null; return; }
    var now = ac.currentTime, i, ch;
    master = ac.createGain(); master.gain.value = 0.0001;
    master.gain.setTargetAtTime(0.9, now, 0.5);
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -22; comp.knee.value = 24; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.35;
    master.connect(comp); comp.connect(ac.destination);

    // 残響（広い屋外のひびき）
    var len = Math.floor(ac.sampleRate * 2.3), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch);
      for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
    }
    rev = ac.createConvolver(); rev.buffer = ir;
    var ro = ac.createGain(); ro.gain.value = 0.42; rev.connect(ro); ro.connect(master);

    // ノイズ（水音のもと）
    var nl = ac.sampleRate * 2;
    noiseBuf = ac.createBuffer(1, nl, ac.sampleRate);
    var nd = noiseBuf.getChannelData(0), lp = 0;
    for (i = 0; i < nl; i++) { var w = Math.random() * 2 - 1; lp += (w - lp) * 0.35; nd[i] = w * 0.6 + lp * 0.8; }

    var ws = ac.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
    wFilt = ac.createBiquadFilter(); wFilt.type = 'lowpass'; wFilt.frequency.value = 1400; wFilt.Q.value = 0.4;
    wGain = ac.createGain(); wGain.gain.value = 0;
    ws.connect(hp); hp.connect(wFilt); wFilt.connect(wGain); wGain.connect(master);
    ws.start();

    var rs = ac.createBufferSource(); rs.buffer = noiseBuf; rs.loop = true; rs.playbackRate.value = 0.55;
    var rf = ac.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 380;
    rGain = ac.createGain(); rGain.gain.value = 0;
    rs.connect(rf); rf.connect(rGain); rGain.connect(master);
    rs.start(0, 0.7);
  }

  // resume/suspend は Promise を返す。ユーザー操作の外で拒否されても何も起こさない
  function quiet(fn) {
    try { var p = fn(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
  }

  A.unlock = function () {
    if (failed) return;
    if (!ac) init();
    if (ac && ac.state !== 'running' && !document.hidden) quiet(function () { return ac.resume(); });
    unlocked = true;
  };
  A.visible = function (v) {
    if (!ac) return;
    quiet(function () { return v ? (unlocked ? ac.resume() : null) : ac.suspend(); });
  };
  function ready() { return ac && ac.state === 'running'; }
  A.state = function () { return ac ? ac.state : 'none'; };

  // オルゴールのような、やわらかい音
  function tone(midi, when, dur, gain, wet) {
    var f = mtof(midi);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    o.connect(g); o.start(when); o.stop(when + dur + 0.05);
    if (f < 2200) {
      var o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = 'sine'; o2.frequency.value = f * 3.01;
      g2.gain.setValueAtTime(0.16, when); g2.gain.exponentialRampToValueAtTime(0.001, when + dur * 0.35);
      o2.connect(g2); g2.connect(g); o2.start(when); o2.stop(when + dur * 0.4);
    }
    g.connect(master);
    if (wet !== 0) g.connect(rev);
  }
  function pad(midi, when, dur, gain) {
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.7);
    g.gain.setValueAtTime(gain, when + dur - 0.9);
    g.gain.linearRampToValueAtTime(0.0001, when + dur + 0.4);
    var o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(midi);
    var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    o.connect(f); f.connect(g); g.connect(master); g.connect(rev);
    o.start(when); o.stop(when + dur + 0.5);
  }
  function puff(when, dur, f0, f1, gain) {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(f0, when); bp.frequency.exponentialRampToValueAtTime(f1, when + dur);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(bp); bp.connect(g); g.connect(master); g.connect(rev);
    s.start(when, Math.random()); s.stop(when + dur + 0.05);
  }

  // ピストンが水を押す一拍。水が高いほど音も高い（押す強さ＝高さ）
  A.stroke = function (P, inShow) {
    if (!ready()) return;
    var now = ac.currentTime;
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(92, now); o.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(inShow ? 0.035 : 0.1, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    o.connect(g); g.connect(master); o.start(now); o.stop(now + 0.25);
    puff(now, 0.16, 300, 700, inShow ? 0.012 : 0.03);
    if (!inShow && P > 0.01) {
      var idx = Math.min(PENTA.length - 1, Math.floor(P * 10.99));
      tone(PENTA[idx] + music.tr, now + 0.02, 1.1, 0.085);
    }
  };

  A.flame = function () {
    if (!ready()) return;
    puff(ac.currentTime, 0.55, 110, 420, 0.06);   // 火柱の「ぼうっ」（ひかえめ）
  };

  A.tapNote = function (xn) {
    if (!ready()) return;
    var idx = Math.max(0, Math.min(9, Math.floor(xn * 10)));
    tone(PENTA[idx] + 12 + music.tr, ac.currentTime + 0.01, 1.3, 0.06);
  };

  A.showStart = function (theme) {
    music.tr = TR[theme % 4];
    if (!ready()) { music.on = true; music.step = 0; music.next = 0; return; }
    var now = ac.currentTime, i;
    puff(now, 1.6, 350, 3200, 0.07);                       // 噴き上がる水の「しゅわー」
    var sp = [84, 88, 91, 96];
    for (i = 0; i < 4; i++) tone(sp[i] + music.tr, now + 0.05 + i * 0.075, 1.6, 0.05);
    music.on = true; music.step = 0; music.next = now + 0.5;
  };
  // 池の模様をえらんだ: 模様ごとにちがう 3 つの音（はな=上がる和音 / なみ=ゆれる / まる=くりかえす）
  var SEL = [[72, 76, 79, 84], [74, 72, 74, 79], [79, 84, 79, 84]];
  A.select = function (p) {
    if (!ready()) return;
    var now = ac.currentTime, q = SEL[p % 3];
    for (var i = 0; i < q.length; i++) tone(q[i] + music.tr, now + 0.02 + i * 0.09, 1.2, 0.05);
  };
  // 視点が上空へ上がっていく: ふわっと上がる風と、のぼっていく音
  A.rise = function () {
    if (!ready()) return;
    var now = ac.currentTime;
    puff(now, 6.5, 260, 1800, 0.028);
    var up = [60, 64, 67, 72, 76, 79];
    for (var i = 0; i < up.length; i++) tone(up[i] + 12 + music.tr, now + 0.6 + i * 1.0, 2.4, 0.03);
    pad(48 + music.tr, now + 0.2, 7, 0.026);
  };
  // 中央から外へ立ち上がるたびに、ひとつずつ高い音
  A.bloom = function (i) {
    if (!ready()) return;
    var now = ac.currentTime;
    tone(PENTA[Math.min(PENTA.length - 1, 3 + i)] + 12 + music.tr, now + 0.01, 1.5, 0.045);
  };
  // 外側から低くなるたびに、ひとつずつ低い音
  A.fade = function (i) {
    if (!ready()) return;
    var now = ac.currentTime;
    tone(PENTA[Math.max(0, 9 - i)] + music.tr, now + 0.01, 2.2, 0.05);
  };
  A.showEnd = function () {
    music.on = false;
    if (!ready()) return;
    var now = ac.currentTime, fin = [60, 67, 72, 76, 84];
    for (var i = 0; i < fin.length; i++) tone(fin[i] + music.tr, now + 0.1 + i * 0.16, 3.2, 0.055);
    pad(48 + music.tr, now + 0.1, 3, 0.03);
  };

  function schedule(step, when, ts) {
    var bar = Math.floor(step / 8) % 4, e = step % 8, tr = music.tr, fin = ts > FS.show.T_CLX;
    var ch = CH[bar];
    tone(ch[ARP[e]] + 12 + tr, when, 0.9, fin ? 0.046 : 0.038);
    if (e % 2 === 0) tone(MEL[bar][e / 2] + tr, when, 1.5, 0.072);
    if (fin && e % 2 === 1) tone(MEL[bar][(e - 1) / 2] + 12 + tr, when, 0.8, 0.022);
    if (e === 0) {
      pad(ch[0] - 12 + tr, when, EIGHTH * 8, 0.034);
      pad(ch[2] - 12 + tr, when, EIGHTH * 8, 0.022);
      pad(ch[1] + tr, when, EIGHTH * 8, 0.016);
    }
  }

  A.update = function (dt, Wt, S) {
    if (!ready()) return;
    var now = ac.currentTime;
    var f = Math.min(1, Wt.flow / 620), sp = Math.min(1, Wt.land / 2600);
    var lv = Math.max(f, sp * 0.85);
    wGain.gain.setTargetAtTime(0.004 + 0.085 * Math.sqrt(lv), now, 0.18);
    wFilt.frequency.setTargetAtTime(1100 + 2900 * lv, now, 0.25);
    var c = Math.min(1, Wt.center.hs / 38);
    rGain.gain.setTargetAtTime(0.085 * c * Math.sqrt(c) + 0.03 * f, now, 0.25);

    if (music.on && S.state === 'show') {
      if (music.next < now) music.next = now + 0.03;
      while (music.next < now + 0.22) {
        if (S.ts < S.MUSIC_END) schedule(music.step, music.next, S.ts);
        music.step++; music.next += EIGHTH;
      }
    }
  };
})();
