/* util.js — 乱数・ノイズ（メインスレッド / Worker 共用） */
(function (g) {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const TS = 512, TM = TS - 1;
  const tab = new Float32Array(TS * TS);
  (function () {
    const r = mulberry32(20261203);
    for (let i = 0; i < tab.length; i++) tab[i] = r();
  })();

  /* 値ノイズ 0..1 */
  function vnoise(x, y) {
    const xf = Math.floor(x), yf = Math.floor(y);
    let fx = x - xf, fy = y - yf;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = xf & TM, x1 = (xf + 1) & TM;
    const y0 = (yf & TM) * TS, y1 = ((yf + 1) & TM) * TS;
    const a = tab[y0 + x0], b = tab[y0 + x1], c = tab[y1 + x0], d = tab[y1 + x1];
    const ab = a + (b - a) * fx, cd = c + (d - c) * fx;
    return ab + (cd - ab) * fy;
  }

  /* fBm 0..1（オクターブごとに回転して格子の癖を消す） */
  function fbm(x, y, oct) {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * vnoise(x, y);
      n += a;
      const nx = 1.6 * x - 1.2 * y + 17.3;
      y = 1.2 * x + 1.6 * y + 9.1;
      x = nx;
      a *= 0.5;
    }
    return s / n;
  }

  /* 尾根状ノイズ 0..1 */
  function ridged(x, y, oct) {
    let s = 0, a = 0.5, n = 0, prev = 1;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(2 * vnoise(x, y) - 1);
      v = v * v;
      s += a * v * prev;
      n += a;
      prev = 0.4 + 0.6 * v;
      const nx = 1.6 * x - 1.2 * y + 31.7;
      y = 1.2 * x + 1.6 * y + 4.3;
      x = nx;
      a *= 0.5;
    }
    return s / n;
  }

  function hash1(i) {
    let h = Math.imul(i | 0, 374761393) + 1013904223 | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function hash2(i, j) {
    let h = (Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sstep(a, b, x) {
    let t = (x - a) / (b - a);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t * t * (3 - 2 * t);
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  g.U = { mulberry32, vnoise, fbm, ridged, hash1, hash2, clamp, sstep, lerp };
})(typeof self !== 'undefined' ? self : this);
