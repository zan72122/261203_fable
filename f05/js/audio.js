/* f05 — 音(WebAudio で合成。音源ファイルは使わない)
   ・雪の日の静かな風  ・オルゴールのようなやさしい音(ゆっくり)  ・触っている間の小さな鈴
   どれも小さめの音量で、角のない音色にしてある */
(function () {
  'use strict';
  const S = window.S;
  let ac = null,
    master = null,
    send = null,
    windGain = null,
    windFilter = null,
    shhGain = null;
  let nextNote = 0,
    nextPad = 0,
    touchT = 0,
    deg = 4,
    bright = 0,
    lastDepthStep = 0;
  // 除雪車のエンジン(低いうなり)と、雪を投げる音
  let eng = null;
  const PENTA = [0, 2, 4, 7, 9];
  const BASE = 261.63; // ド
  function hz(d) {
    // d: 5音音階の通し番号(0 = ド)
    const o = Math.floor(d / 5),
      i = ((d % 5) + 5) % 5;
    return BASE * Math.pow(2, o + PENTA[i] / 12);
  }

  function build() {
    master = ac.createGain();
    master.gain.value = 0.0001;
    // 念のためのやわらかいリミッター(複数の音が重なっても割れないように)
    let out = ac.destination;
    try {
      const cp = ac.createDynamicsCompressor();
      cp.threshold.value = -14;
      cp.knee.value = 12;
      cp.ratio.value = 4;
      cp.attack.value = 0.01;
      cp.release.value = 0.3;
      cp.connect(ac.destination);
      out = cp;
    } catch (e) {}
    master.connect(out);
    master.gain.linearRampToValueAtTime(1.0, ac.currentTime + 1.2);
    // やわらかい残響(フィードバックつきディレイ)
    send = ac.createGain();
    send.gain.value = 0.5;
    const d1 = ac.createDelay(1.0),
      d2 = ac.createDelay(1.0);
    d1.delayTime.value = 0.29;
    d2.delayTime.value = 0.43;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1700;
    const fb = ac.createGain();
    fb.gain.value = 0.34;
    send.connect(d1);
    send.connect(d2);
    d1.connect(lp);
    d2.connect(lp);
    lp.connect(fb);
    fb.connect(d1);
    lp.connect(master);
    // ノイズ(風・雪のさらさら)
    const len = ac.sampleRate * 3;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0,
      b1 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.985 * b0 + 0.015 * w;
      b1 = 0.9 * b1 + 0.1 * w;
      ch[i] = b0 * 5 + b1 * 0.5;
    }
    // ループの継ぎ目をなじませる
    for (let i = 0; i < 2000; i++) {
      const k = i / 2000;
      ch[i] = ch[i] * k + ch[len - 2000 + i] * (1 - k);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopEnd = (len - 2000) / ac.sampleRate;
    windFilter = ac.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.45;
    windGain = ac.createGain();
    windGain.gain.value = 0;
    src.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    const hp = ac.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 3200;
    hp.Q.value = 0.6;
    shhGain = ac.createGain();
    shhGain.gain.value = 0;
    src.connect(hp);
    hp.connect(shhGain);
    shhGain.connect(master);
    src.start();
    nextNote = ac.currentTime + 0.6;
    nextPad = ac.currentTime + 2;
  }

  function bell(freq, when, vol, dur) {
    const parts = [
      [1, 1, dur],
      [2, 0.22, dur * 0.5],
      [3.01, 0.07, dur * 0.25],
    ];
    for (const p of parts) {
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * p[0];
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol * p[1], when + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0002, when + p[2]);
      o.connect(g);
      g.connect(master);
      g.connect(send);
      o.start(when);
      o.stop(when + p[2] + 0.05);
    }
  }
  function pad(freq, when, vol, dur) {
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const g = ac.createGain();
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    o.connect(lp);
    lp.connect(g);
    g.connect(master);
    g.connect(send);
    o.start(when);
    o.stop(when + dur + 0.1);
  }

  // 短いノイズ(足音・雪のくだける音)
  let nbuf = null;
  function noiseBuf() {
    if (nbuf) return nbuf;
    const len = (ac.sampleRate * 0.5) | 0;
    nbuf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = nbuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    return nbuf;
  }
  function puff(when, freq, q, vol, dur) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuf();
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0002, when + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(when);
    src.stop(when + dur + 0.05);
  }
  function soft(freq, when, vol, dur, type) {
    const o = ac.createOscillator();
    o.type = type || 'triangle';
    o.frequency.value = freq;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.03);
    g.gain.setValueAtTime(vol, when + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    o.connect(lp);
    lp.connect(g);
    g.connect(master);
    o.start(when);
    o.stop(when + dur + 0.05);
  }
  function engine() {
    if (eng) return eng;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf();
    src.loop = true;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 52;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 7.5;
    const lg = ac.createGain();
    lg.gain.value = 3;
    lfo.connect(lg);
    lg.connect(o.frequency);
    const og = ac.createGain();
    og.gain.value = 0.5;
    const g = ac.createGain();
    g.gain.value = 0;
    src.connect(lp);
    lp.connect(g);
    o.connect(og);
    og.connect(g);
    g.connect(master);
    // 雪を投げる「しゅー」
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 0.7;
    const bg = ac.createGain();
    bg.gain.value = 0;
    src.connect(bp);
    bp.connect(bg);
    bg.connect(master);
    src.start();
    o.start();
    lfo.start();
    eng = { g, bg };
    return eng;
  }

  const A = (S.Audio = {
    unlock: function () {
      try {
        if (!ac) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ac = new AC();
          build();
        }
        if (ac.state === 'suspended') ac.resume();
      } catch (e) {}
    },
    visible: function (v) {
      if (!ac) return;
      try {
        if (v) ac.resume();
        else ac.suspend();
      } catch (e) {}
    },
    cue: function (name, arg) {
      if (!ac || ac.state !== 'running') return;
      const t = ac.currentTime + 0.05;
      if (name === 'finale') {
        // 晴れていく: ゆっくり上がる分散和音
        const seq = [5, 7, 8, 10, 12, 13, 15];
        seq.forEach((d, i) => bell(hz(d), t + 2.6 + i * 0.26, 0.11, 2.6));
        pad(hz(0) / 2, t + 2.4, 0.07, 7);
        pad(hz(2) / 1, t + 3.2, 0.045, 6);
        bright = 1;
        nextNote = t + 6.5;
      } else if (name === 'close') {
        // 家の窓へ寄る: やわらかい和音
        pad(hz(0), t, 0.05, 4.5);
        pad(hz(2), t + 0.15, 0.04, 4.2);
        [7, 9, 12].forEach((d, i) => bell(hz(d), t + 0.25 + i * 0.22, 0.05, 2.2));
      } else if (name === 'wide') {
        [12, 9, 7].forEach((d, i) => bell(hz(d), t + i * 0.2, 0.04, 1.8));
      } else if (name === 'window') {
        // 窓ごとに高さの違う鈴
        const d = 7 + ((arg | 0) % 8);
        bell(hz(d), t, 0.07, 1.8);
        bell(hz(d + 2), t + 0.12, 0.04, 1.4);
      } else if (name === 'plow') {
        engine();
        [5, 7, 9].forEach((d, i) => bell(hz(d), t + i * 0.3, 0.04, 1.6));
      } else if (name === 'horn') {
        // ぷっ ぷー(やわらかい2音)
        soft(392, t, 0.07, 0.18);
        soft(494, t, 0.04, 0.18);
        soft(392, t + 0.26, 0.07, 0.42);
        soft(494, t + 0.26, 0.04, 0.42);
      } else if (name === 'kid') {
        [9, 11, 14].forEach((d, i) => bell(hz(d), t + i * 0.1, 0.05, 1.2));
      } else if (name === 'step') {
        puff(t, 700 + Math.random() * 300, 0.9, 0.03, 0.09);
      } else if (name === 'reset') {
        [10, 8, 7, 5].forEach((d, i) => bell(hz(d), t + i * 0.2, 0.08, 1.6));
        bright = 0;
        nextNote = t + 3;
      }
    },
    tick: function (dt, st, fingers) {
      if (!ac || ac.state !== 'running') return;
      const now = ac.currentTime;
      // 風: 降りが強いほど少しだけ。深く積もると音がこもる(雪は音を吸う)
      const dep = st.progress || 0;
      const wv = st.phase === 'intro' ? 0.012 : 0.02 + 0.05 * st.snowI + 0.012 * st.sun;
      windGain.gain.setTargetAtTime(wv * (0.8 + 0.3 * Math.sin(st.T * 0.31)), now, 0.6);
      windFilter.frequency.setTargetAtTime(300 + 110 * Math.sin(st.T * 0.17) - 80 * dep, now, 0.8);
      // 触っている間のさらさら
      const nf = (st.phase === 'snow' && st.cam.k < 0.5) || st.phase === 'finale' ? fingers.length : 0;
      shhGain.gain.setTargetAtTime(nf ? 0.016 : 0, now, 0.25);
      // ゆっくりしたオルゴール
      if (now >= nextNote) {
        const step = [-2, -1, -1, 1, 1, 2, 3, -3][(Math.random() * 8) | 0];
        deg = Math.max(2, Math.min(12, deg + step));
        const oct = bright ? 5 : 0;
        bell(hz(deg + oct), now + 0.03, 0.05, 2.8);
        if (Math.random() < 0.3) bell(hz(deg + oct + 2), now + 0.33, 0.032, 2.2);
        nextNote = now + (st.phase === 'intro' ? 1.9 : 1.35) + Math.random() * 1.3;
      }
      if (now >= nextPad) {
        const root = [0, 3, 0, 2][(Math.random() * 4) | 0];
        pad(hz(root) / 2, now + 0.05, 0.035, 7.5);
        pad(hz(root + 2) / 2, now + 0.3, 0.022, 7);
        nextPad = now + 7.2 + Math.random() * 2;
      }
      // 触っている間の小さな鈴(指の位置で高さが変わる)
      if (nf) {
        touchT -= dt;
        if (touchT <= 0) {
          const f = fingers[(Math.random() * fingers.length) | 0];
          const d = 7 + Math.round((f.x / S.W) * 8) + ((Math.random() * 3) | 0) - 1;
          bell(hz(d), now + 0.02, st.phase === 'finale' ? 0.05 : 0.04, 1.3);
          touchT = 0.17 + Math.random() * 0.16;
        }
      } else touchT = 0;
      // 除雪車: 近づくほど少し大きく
      if (eng) {
        const P = S.Plow;
        let ev = 0,
          bv = 0;
        if (P && P.active() && !P.done() && st.phase === 'plow') {
          const zz = P.zFront();
          const near = S.sstep(32, 3, zz);
          ev = 0.05 + 0.11 * near;
          bv = (0.008 + 0.022 * near) * (P.moving() ? 1 : 0);
        }
        eng.g.gain.setTargetAtTime(ev, now, 0.5);
        eng.bg.gain.setTargetAtTime(bv, now, 0.4);
      }
      // 雪が一段深くなるたびに、ぽふっと低い音
      const stp = Math.floor(st.stake.d * 4);
      if (stp > lastDepthStep && st.phase === 'snow') {
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(170, now);
        o.frequency.exponentialRampToValueAtTime(70, now + 0.22);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0002, now + 0.35);
        o.connect(g);
        g.connect(master);
        o.start(now);
        o.stop(now + 0.4);
      }
      lastDepthStep = stp;
    },
  });
  // iOS は指を離した瞬間の操作で音を許可するので、ここでも呼ぶ
  for (const ev of ['touchend', 'mouseup', 'click', 'keydown']) {
    window.addEventListener(ev, () => A.unlock(), true);
  }
})();
