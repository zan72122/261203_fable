/* audio.js — 音はすべて WebAudio で合成（外部ファイルなし）。全体に小さく、やわらかく。
 * 静かな谷の風と鳥 → ゲートの低い作動音 → 放水口のサーッという音 → 少し遅れて落水の低いゴォー
 * （水が谷底へ届くまでの数秒の遅れは粒子シミュレーションの着水量から来る）→ 虹が出たら小さな鈴。
 * 下流の段差に水が届いて滝が生まれると、やわらかい水音と二つの音。滝のザーという音は滝の強さと視点の近さで決まる。
 */
(function (g) {
  'use strict';
  let ac = null, master = null, out = null;
  let gWind, gHiss, gBody, gRoar, fRoar, gFall, fFall, delay, burst;
  let nextBird = 3, chimeArmed = true, tAcc = 0;
  const bornSeen = [0, 0, 0];
  let bornSync = false;
  const Snd = {};

  function noise(kind, sec) {
    const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      else d[i] = w;
    }
    // ループの継ぎ目をならす
    const f = Math.floor(ac.sampleRate * 0.05);
    for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
    return b;
  }
  function loop(buf, filterType, freq, q, gain) {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const gn = ac.createGain(); gn.gain.value = gain;
    s.connect(f); f.connect(gn); gn.connect(master);
    s.start();
    return { g: gn, f: f };
  }

  function init() {
    const AC = g.AudioContext || g.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.5;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
    out = ac.createGain(); out.gain.value = 0.85;
    master.connect(lp); lp.connect(comp); comp.connect(out); out.connect(ac.destination);
    master.gain.setTargetAtTime(1, ac.currentTime, 0.8);

    const brown = noise('brown', 4.1), pink = noise('pink', 3.7), white = noise('white', 2.3);
    gWind = loop(brown, 'bandpass', 360, 0.4, 0.03).g;
    gHiss = loop(white, 'bandpass', 1500, 0.45, 0).g;
    gBody = loop(pink, 'bandpass', 620, 0.3, 0).g;
    const r = loop(brown, 'lowpass', 300, 0.3, 0);
    gRoar = r.g; fRoar = r.f;
    const fl = loop(pink, 'bandpass', 950, 0.4, 0);
    gFall = fl.g; fFall = fl.f;
    burst = noise('white', 0.8);

    // 鈴のための短いエコー
    delay = ac.createDelay(1.0); delay.delayTime.value = 0.29;
    const fb = ac.createGain(); fb.gain.value = 0.32;
    const wet = ac.createGain(); wet.gain.value = 0.3;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
  }

  Snd.unlock = function () {
    if (!ac) init();
    if (ac && ac.state === 'suspended') ac.resume();
  };

  function tone(type, f0, f1, t0, dur, peak, dest) {
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.03, dur * 0.3));
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn); gn.connect(dest || master);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return gn;
  }

  /* ゲートの作動音：低いうなり */
  Snd.gate = function (open) {
    if (!ac) return;
    const t = ac.currentTime, dur = open ? 2.8 : 2.4;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.085, t + 0.25);
    gn.gain.setValueAtTime(0.085, t + dur - 0.3);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(gn); gn.connect(master);
    [55, 82.6, 110.4].forEach(function (hz, i) {
      const o = ac.createOscillator(); o.type = i === 0 ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(hz * (open ? 0.94 : 1.03), t);
      o.frequency.linearRampToValueAtTime(hz * (open ? 1.03 : 0.94), t + dur);
      const og = ac.createGain(); og.gain.value = i === 0 ? 1 : 0.22;
      o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.1);
    });
    tone('sine', 300, 180, t, 0.12, 0.05);
  };
  /* 止まる時の「ごとん」 */
  Snd.gateStop = function () {
    if (!ac) return;
    const t = ac.currentTime;
    tone('sine', 74, 46, t, 0.34, 0.16);
    tone('triangle', 148, 90, t, 0.12, 0.04);
  };
  Snd.tick = function () {
    if (!ac) return;
    tone('sine', 660, 520, ac.currentTime, 0.09, 0.03);
  };

  function bird(t) {
    const base = 2300 + Math.random() * 1500, n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const tt = t + i * (0.13 + Math.random() * 0.05);
      tone('sine', base * (0.9 + Math.random() * 0.2), base * (1.15 + Math.random() * 0.25), tt, 0.09 + Math.random() * 0.05, 0.022);
    }
  }
  function chime(t) {
    const notes = [523.25, 659.25, 783.99, 880.0, 1046.5, 1318.5];
    notes.forEach(function (hz, i) {
      const tt = t + i * 0.17;
      const a = tone('sine', hz, hz, tt, 1.9, 0.05);
      a.connect(delay);
      tone('sine', hz * 2, hz * 2, tt, 0.9, 0.012);
    });
  }

  /* 滝が生まれた：ザブンというやわらかい水音と、上がっていく二つの音（下流の滝ほど少し低い） */
  function fallBorn(t, k) {
    const s = ac.createBufferSource(); s.buffer = burst;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.7);
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.08, t + 0.03); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    s.connect(f); f.connect(gn); gn.connect(master);
    s.start(t); s.stop(t + 0.8);
    const p = [523.25, 440.0, 392.0][k] || 392.0;
    tone('sine', p, p, t + 0.12, 0.7, 0.035).connect(delay);
    tone('sine', p * 1.5, p * 1.5, t + 0.3, 0.9, 0.03).connect(delay);
  }

  /* 毎フレーム：流れと着水量に合わせて音量をなめらかに追従させる。
     river: 下流の川（滝の強さ fall[]・生まれた回数 born[]）、ear: [ダム, 滝1, 滝2, 滝3] の聞こえ方（視点の近さ 0..1） */
  Snd.update = function (dt, flow, impact, mist, gate, river, ear) {
    if (!ac || ac.state !== 'running') return;
    tAcc += dt;
    const t = ac.currentTime;
    const e0 = ear ? ear[0] : 1;
    gHiss.gain.setTargetAtTime(0.050 * flow * e0, t, 0.25);
    gBody.gain.setTargetAtTime((0.045 * flow + 0.10 * impact) * e0, t, 0.4);
    gRoar.gain.setTargetAtTime((0.05 * flow + 0.30 * impact) * (0.5 + 0.5 * e0), t, 0.5);
    fRoar.frequency.setTargetAtTime(240 + 160 * impact, t, 0.6);
    let fs = 0;
    if (river) {
      if (!bornSync) { bornSync = true; for (let k = 0; k < 3; k++) bornSeen[k] = river.born[k]; }   // 音が使えるようになる前の分は鳴らさない
      for (let k = 0; k < 3; k++) {
        fs += river.fall[k] * (ear ? ear[k + 1] : 0.6);
        if (river.born[k] !== bornSeen[k]) {
          if (river.born[k] > bornSeen[k]) fallBorn(t + 0.05, k);
          bornSeen[k] = river.born[k];
        }
      }
    }
    gFall.gain.setTargetAtTime(0.05 * Math.min(1.5, fs), t, 0.5);
    fFall.frequency.setTargetAtTime(800 + 250 * Math.min(1, fs), t, 0.6);
    gWind.gain.setTargetAtTime(0.03 + 0.012 * Math.sin(tAcc * 0.23) + 0.008 * Math.sin(tAcc * 0.61), t, 0.5);
    // 鳥は静かな時だけ
    nextBird -= dt;
    if (nextBird <= 0) {
      if (flow < 0.15 && impact < 0.15 && fs < 0.15) bird(t + 0.05);
      nextBird = 4 + Math.random() * 6;
    }
    // 虹が出るころ（水煙が十分に広がった時）に一度だけ鈴
    if (chimeArmed && mist > 0.45) { chimeArmed = false; chime(t + 0.1); }
    if (!chimeArmed && mist < 0.06 && gate < 0.05) chimeArmed = true;
  };

  document.addEventListener('visibilitychange', function () {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else ac.resume();
  });

  g.Snd = Snd;
})(window);
