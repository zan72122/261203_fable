/* 雲海 — 時の流れ（夜明け前 → 霧が流れこむ → 雲海と日の出 → 余韻）とさわったときの反応 */
(function (g) {
  'use strict';
  var UK = g.UK, U = UK.U, V = UK.view, Wd = UK.world;
  var G = UK.game = {
    T: 0,          /* 物語の時間（秒）。何もしなくても進む */
    time: 0,       /* 実際の経過時間 */
    boost: 0,      /* さわると少し早く進む */
    idle: 0,
    P: { T: 0, L: 560, base: -800, riseRate: 42, wamp: 6, gap: 0, gaps: [], drift: [0, 0], tWave: 0, mist: 22 },
    sunriseDone: false, seaDone: false,
    flash: 0
  };
  /* 区切り（物語の時間） */
  G.T_FOG = 6;        /* 霧が流れこみはじめる */
  G.T_SEA = 40;       /* 谷全体が雲海になる */
  G.T_SUN = 47;       /* 日の出（太陽の高さ0度） */
  /* 雲の切れ間（谷の上）：x, z, 半径, 最初に開く時刻, 開いて閉じるまでの秒 */
  var GAPS = [[300, 3000, 330, 72, 48], [-1500, 5200, 460, 88, 58], [1500, 4200, 380, 104, 52], [0, 8600, 560, 122, 64], [-700, 3800, 340, 150, 50]];

  /* 太陽の高さ（度） */
  G.sunElev = function (T) {
    if (T < G.T_SUN) return -8.6 + 8.6 * Math.pow(T / G.T_SUN, 1.08);
    var x = T - G.T_SUN;
    return 4.6 * (1 - Math.exp(-x / 100)) + x * 0.0015;
  };
  /* 霧の上面 */
  G.fogTop = function (T) {
    if (T < G.T_FOG) return 560;
    var k = U.sat((T - G.T_FOG) / (G.T_SEA - G.T_FOG));
    k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    return 590 + (Wd.SEA - 590) * k;
  };

  G.update = function (dt) {
    G.time += dt;
    G.idle += dt;
    /* さわると、霧の場面だけ少し早く進む */
    var rate = 1;
    if (G.T < G.T_SEA) rate += Math.min(1.2, G.boost);
    G.boost = U.approach(G.boost, 0, 0.35, dt);
    G.T += dt * rate;
    var T = G.T, P = G.P;
    P.T = T;
    P.L = G.fogTop(T);
    P.mist = 24 * (1 - U.sstep(20, 34, T));
    P.base = U.lerp(-800, 820, U.sstep(62, 150, T));
    P.wamp = U.lerp(5, 30, U.sstep(38, 70, T));
    var gs = U.sstep(74, 105, T);
    P.gap = gs * (0.62 + 0.38 * Math.sin(T * 0.045 + 1.2));
    /* 余韻：ときどき雲が切れて、下の谷の緑がのぞく（開いて、また閉じる） */
    P.gaps.length = 0;
    for (var gi = 0; gi < GAPS.length; gi++) {
      var gq = GAPS[gi], ph = (T - gq[3]) / gq[4];
      if (ph <= 0) continue;
      var o = Math.sin((ph % 1) * Math.PI);
      o = o * o * U.sstep(0, 0.3, ph);
      if (o > 0.01) P.gaps.push(gq[0] + T * 1.5, gq[1] - T * 0.4, gq[2], o);
    }
    P.drift[0] = T * 5.5; P.drift[1] = -T * 1.6;
    P.tWave = T;
    UK.sky.update(G.sunElev(T));
    if (!G.seaDone && T > G.T_SEA) { G.seaDone = true; UK.audio && UK.audio.cue('sea'); }
    if (!G.sunriseDone && UK.sky.sunVisible() > 0.05) { G.sunriseDone = true; G.flash = 1; UK.audio && UK.audio.cue('sunrise'); }
    G.flash = Math.max(0, G.flash - dt * 0.25);
    if (G.hintT > 0) G.hintT -= dt;
  };

  /* ---------- さわったとき ---------- */
  G.tap = function (sx, sy) {
    G.idle = 0;
    var T = G.T, C = UK.cloud, life = UK.life;
    /* 空 */
    var horizonY = V.hy + V.f * 0.012;
    if (sy < horizonY || (UK.terrain.skyline && sy < UK.terrain.skyline[Math.max(0, Math.min(V.W - 1, Math.round(sx)))])) {
      if (UK.sky.L.e < -3.2) life.shootingStar(sx, sy);
      else life.birds(sx, sy);
      return;
    }
    /* 足もとの草：ざわっとゆれる */
    if (UK.fore && UK.fore.hit(sx, sy)) { UK.fore.poke(sx); UK.audio && UK.audio.cue('rustle'); return; }
    if (T < G.T_SEA - 2) {
      /* 霧を呼ぶ：さわった谷に霧がわく */
      var p = C.pick(sx, sy, G.P.L);
      if (p) {
        var gp = p.terrain ? p : { x: p.x, z: p.z };
        C.addTouch(gp.x, gp.z, T, 'fog');
        G.boost += 0.55;
      }
      life.puff(sx, sy);
      UK.audio && UK.audio.cue('whoosh');
    } else {
      /* 雲海：波の輪がひろがり、まんなかに切れ間ができて谷の緑が見える */
      var q = C.pick(sx, sy, Wd.SEA);
      if (q && !q.terrain) { C.addTouch(q.x, q.z, T, 'ripple'); UK.audio && UK.audio.cue('ripple'); }
      else { life.birds(sx, sy); }
    }
  };

  /* ---------- しばらくさわらないと、さわる所に輪が出る ---------- */
  G.hintPos = function () {
    if (G.idle < 7) return null;
    if (G.T < G.T_SEA - 2) return { x: V.W * 0.52, y: V.hy + (V.H - V.hy) * 0.42 };
    return { x: V.W * 0.4, y: V.hy + (V.H - V.hy) * 0.3 };
  };
  G.drawHint = function (ctx) {
    var h = G.hintPos(); if (!h) return;
    var t = G.time, k = V.k, a = U.sstep(7, 9, G.idle);
    for (var i = 0; i < 2; i++) {
      var ph = ((t * 0.55 + i * 0.5) % 1);
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.55 * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(h.x, h.y, (18 + ph * 46) * k, 0, U.TAU); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.35 * (0.6 + 0.4 * Math.sin(t * 3.4))).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(h.x, h.y, 10 * k, 0, U.TAU); ctx.fill();
  };
})(window);
