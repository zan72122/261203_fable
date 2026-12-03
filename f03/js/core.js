/* core.js — 共通ユーティリティ・投影・スプライト (Canvas 2D のみ) */
(function () {
  'use strict';
  const G = (window.G = {});
  const TAU = (G.TAU = Math.PI * 2);

  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.smooth = (a, b, x) => {
    x = G.clamp((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
  G.easeOut = (t) => 1 - Math.pow(1 - G.clamp(t, 0, 1), 3);

  // 乱数 (mulberry32)
  G.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // 値ノイズ / fBm
  function hash2(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  G.vnoise = function (x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  G.fbm = function (x, y, seed, oct) {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * G.vnoise(x * f, y * f, seed + i * 17);
      n += a; a *= 0.5; f *= 2.03;
    }
    return s / n;
  };

  // オフスクリーン用キャンバス（DOM には追加しない）
  G.mk = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };

  // --- 投影（仮想座標: 高さ1000, x は中央=0） ---
  // カメラ: 地平線 y=HZ, 焦点距離 F, 目の高さ EYE(m)
  G.HZ = 560; G.F = 1000; G.EYE = 4.5;
  G.proj = function (X, Y, Z) {
    return { x: (G.F * X) / Z, y: G.HZ + (G.F * (G.EYE - Y)) / Z, s: G.F / Z };
  };
  // 視点（カメラ）: 位置 (x, z)、目の高さ h、向き yaw（0 = 奥 +Z）、焦点距離 f
  G.camA = { x: 0, z: 0, h: 4.5, yaw: 0 };
  // 画面上の地面の点 → ワールド
  G.groundAt = function (x, y) {
    const Z = (G.F * G.EYE) / Math.max(1, y - G.HZ);
    return { X: (x * Z) / G.F, Z: Z };
  };

  // --- 色 ---
  const COL = (G.COL = {
    gold: [255, 186, 104],   // シャンパンゴールド
    warm: [255, 214, 160],   // 電球色
    ice: [196, 228, 255],    // 白(寒色)
    blue: [58, 116, 255],
    cyan: [64, 214, 255],
    green: [52, 232, 128],
    red: [255, 58, 66],
    pink: [255, 92, 172],
    purple: [172, 104, 255],
    amber: [255, 156, 58],   // ウッドランタン
    spark: [255, 232, 150],  // 電気
    white: [255, 255, 255],
  });
  G.rgb = (c, a) =>
    a === undefined
      ? 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'
      : 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  G.mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  G.mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  G.addc = (a, b) => [Math.min(255, a[0] + b[0]), Math.min(255, a[1] + b[1]), Math.min(255, a[2] + b[2])];

  // --- スプライト ---
  const cache = {};
  // LED の光: 白く飛んだ芯 + 色のにじみ
  function makeGlow(c) {
    const s = 64, cv = G.mk(s, s), x = cv.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    const hi = G.mixc(c, [255, 255, 255], 0.72);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.055, G.rgb(hi, 1));
    g.addColorStop(0.13, G.rgb(c, 0.9));
    g.addColorStop(0.24, G.rgb(c, 0.36));
    g.addColorStop(0.45, G.rgb(c, 0.11));
    g.addColorStop(0.72, G.rgb(c, 0.03));
    g.addColorStop(1, G.rgb(c, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    return cv;
  }
  // 玉ボケ（ピント外の電球）
  function makeBokeh(c) {
    const s = 64, cv = G.mk(s, s), x = cv.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    const hi = G.mixc(c, [255, 255, 255], 0.35);
    g.addColorStop(0, G.rgb(hi, 0.5));
    g.addColorStop(0.62, G.rgb(c, 0.52));
    g.addColorStop(0.8, G.rgb(hi, 0.74));
    g.addColorStop(0.88, G.rgb(c, 0.5));
    g.addColorStop(0.97, G.rgb(c, 0.05));
    g.addColorStop(1, G.rgb(c, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    return cv;
  }
  // やわらかい色の玉（広いにじみ・照り返し用）
  function makeSoft(c) {
    const s = 64, cv = G.mk(s, s), x = cv.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, G.rgb(c, 1));
    g.addColorStop(0.2, G.rgb(c, 0.72));
    g.addColorStop(0.45, G.rgb(c, 0.3));
    g.addColorStop(0.75, G.rgb(c, 0.07));
    g.addColorStop(1, G.rgb(c, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    return cv;
  }
  // 光芒（クロスフィルター風）
  function makeSpike(c) {
    const s = 128, cv = G.mk(s, s), x = cv.getContext('2d');
    const h = s / 2;
    x.globalCompositeOperation = 'lighter';
    function ray(len, wid, a) {
      const g = x.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0, G.rgb(c, 0));
      g.addColorStop(0.35, G.rgb(c, 0.25 * a));
      g.addColorStop(0.5, 'rgba(255,255,255,' + a + ')');
      g.addColorStop(0.65, G.rgb(c, 0.25 * a));
      g.addColorStop(1, G.rgb(c, 0));
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(-len, 0);
      x.quadraticCurveTo(0, -wid, len, 0);
      x.quadraticCurveTo(0, wid, -len, 0);
      x.fill();
    }
    x.translate(h, h);
    ray(h, 2.6, 1);
    x.rotate(Math.PI / 2); ray(h, 2.6, 1);
    x.rotate(Math.PI / 4); ray(h * 0.5, 1.8, 0.6);
    x.rotate(Math.PI / 2); ray(h * 0.5, 1.8, 0.6);
    x.setTransform(1, 0, 0, 1, 0, 0);
    const g = x.createRadialGradient(h, h, 0, h, h, h * 0.36);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.25, G.rgb(c, 0.5));
    g.addColorStop(1, G.rgb(c, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    return cv;
  }
  function getter(prefix, maker) {
    return function (name) {
      const k = prefix + name;
      return cache[k] || (cache[k] = maker(typeof name === 'string' ? COL[name] : name));
    };
  }
  G.glow = getter('g:', makeGlow);
  G.bokeh = getter('b:', makeBokeh);
  G.soft = getter('s:', makeSoft);
  G.spike = getter('k:', makeSpike);

  // ノイズタイル（階調のバンディング防止と雪の粒状感）
  G.noiseTile = function (seed, lo, hi) {
    const k = 'n:' + seed + ':' + lo + ':' + hi;
    if (cache[k]) return cache[k];
    const s = 192, cv = G.mk(s, s), x = cv.getContext('2d');
    const im = x.createImageData(s, s), d = im.data, r = G.rng(seed);
    for (let i = 0; i < s * s; i++) {
      const v = r();
      const w = v > 0.5 ? 255 : 0;
      d[i * 4] = w; d[i * 4 + 1] = w; d[i * 4 + 2] = w;
      d[i * 4 + 3] = lo + Math.abs(v - 0.5) * 2 * (hi - lo);
    }
    x.putImageData(im, 0, 0);
    return (cache[k] = cv);
  };

  // 折れ線の弧長サンプラー
  G.makePath = function (pts) {
    const n = pts.length, acc = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      acc[i] = acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    return {
      pts: pts, acc: acc, len: acc[n - 1],
      at: function (s) {
        s = G.clamp(s, 0, this.len);
        let lo = 0, hi = n - 1;
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1;
          if (acc[m] <= s) lo = m; else hi = m;
        }
        const seg = acc[hi] - acc[lo] || 1, t = (s - acc[lo]) / seg;
        return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
      },
    };
  };
  // Catmull-Rom で制御点を滑らかな折れ線に
  G.spline = function (cp, per) {
    const out = [];
    const P = (i) => cp[G.clamp(i, 0, cp.length - 1)];
    for (let i = 0; i < cp.length - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let j = 0; j < per; j++) {
        const t = j / per, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    out.push(cp[cp.length - 1].slice());
    return out;
  };
})();
