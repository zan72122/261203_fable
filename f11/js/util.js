/* はねばし — 共通ユーティリティ / レイアウト / カメラ（素の Canvas 2D のみ） */
(function () {
  'use strict';
  const HB = window.HB = {};
  HB.TAU = Math.PI * 2;
  HB.clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  HB.lerp = (a, b, t) => a + (b - a) * t;
  HB.sstep = (a, b, x) => { const t = HB.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  HB.ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  /* 再現性のある乱数 */
  HB.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  HB.hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  HB.vn1 = (x, seed) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return HB.lerp(HB.hash(i + seed * 57.31), HB.hash(i + 1 + seed * 57.31), u);
  };
  HB.fbm1 = (x, seed, oct) => {
    let s = 0, a = 0.5, n = 0;
    for (let o = 0; o < (oct || 4); o++) { s += a * HB.vn1(x, seed + o * 13.7); n += a; x *= 2.03; a *= 0.5; }
    return s / n;
  };

  /* 色（[r,g,b] 0..255） */
  HB.hex = h => [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
  HB.mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  HB.mulc = (a, m) => [a[0] * m[0], a[1] * m[1], a[2] * m[2]];
  HB.scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const c8 = v => v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0);
  HB.css = (c, al) => al === undefined
    ? 'rgb(' + c8(c[0]) + ',' + c8(c[1]) + ',' + c8(c[2]) + ')'
    : 'rgba(' + c8(c[0]) + ',' + c8(c[1]) + ',' + c8(c[2]) + ',' + (al < 0 ? 0 : al > 1 ? 1 : al).toFixed(3) + ')';

  HB.mk = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  };
  HB.free = function (c) { if (c) { c.width = 1; c.height = 1; } };

  HB.rr = function (ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
  };
  HB.poly = function (ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  HB.line = function (ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };

  /* 光のにじみ（放射グラデーション） */
  HB.glow = function (ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, HB.css(col, a)); g.addColorStop(0.35, HB.css(col, a * 0.42)); g.addColorStop(1, HB.css(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };

  /* 素材の粒（鉄・コンクリートのざらつき）: source-atop で形の内側だけに重ねる */
  HB.grainTex = function (size, seed, alpha) {
    const c = HB.mk(size, size), x = c.getContext('2d'), im = x.createImageData(size, size), d = im.data, r = HB.rng(seed);
    for (let i = 0; i < d.length; i += 4) {
      const v = r(), w = r() < 0.5 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = w; d[i + 3] = (v * v * alpha * 255) | 0;
    }
    x.putImageData(im, 0, 0); return c;
  };
  let grainA = null;
  HB.applyGrain = function (ctx, x, y, w, h, alpha, scale) {
    if (!grainA) grainA = HB.grainTex(192, 7, 0.55);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = alpha;
    const s = scale || 1, p = ctx.createPattern(grainA, 'repeat');
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = p; ctx.fillRect(0, 0, w / s, h / s);
    ctx.restore();
  };

  /* ---------- カメラ（透視）----------
     世界: X=右[m], Y=水面からの高さ[m], Z=奥行き[m]。画面(設計px): 原点=水平線の中央, y 下向き。 */
  const cam = HB.cam = { f: 1190, h: 6.5, D: 70 };
  cam.S = cam.f / cam.D;             // 橋の面での px/m (=17)
  cam.yw = cam.f * cam.h / cam.D;    // 橋の面の水際 y
  HB.px3 = (X, Z) => cam.f * X / Z;
  HB.py3 = (Y, Z) => cam.f * (cam.h - Y) / Z;
  HB.bx = X => X * cam.S;                 // 橋の面: m → 設計px
  HB.by = Y => cam.yw - Y * cam.S;
  HB.zOfY = y => cam.f * cam.h / Math.max(0.5, y);   // 水面上の画面 y → 奥行き

  /* ---------- レイアウト ---------- */
  HB.quality = 1;
  const view = HB.view = {};
  HB.layout = function (canvas) {
    const W = Math.max(64, window.innerWidth), H = Math.max(64, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxPx = 4.3e6 * HB.quality;
    const k = Math.sqrt(maxPx / (W * H * dpr * dpr));
    if (k < 1) dpr *= k;
    const scale = Math.min(W / 1366, H / 800);
    view.W = W; view.H = H; view.dpr = dpr; view.scale = scale;
    view.px = scale * dpr;
    view.cw = Math.round(W * dpr); view.ch = Math.round(H * dpr);
    view.dw = view.cw / view.px; view.dh = view.ch / view.px;
    view.x0 = -view.dw / 2; view.x1 = view.dw / 2;
    view.y0 = -view.dh * 0.45; view.y1 = view.dh * 0.55;
    canvas.width = view.cw; canvas.height = view.ch;
  };
  HB.setDesign = function (ctx) {
    const p = view.px; ctx.setTransform(p, 0, 0, p, -view.x0 * p, -view.y0 * p);
  };
  /* 設計座標の矩形を覆うオフスクリーンレイヤー（デバイスpxに整列） */
  HB.layer = function (x0, y0, x1, y1, res) {
    const p = view.px * (res || 1);
    if (!res || res === 1) {
      x0 = view.x0 + Math.floor((x0 - view.x0) * p) / p;
      y0 = view.y0 + Math.floor((y0 - view.y0) * p) / p;
    }
    const c = HB.mk((x1 - x0) * p, (y1 - y0) * p), ctx = c.getContext('2d');
    ctx.setTransform(p, 0, 0, p, -x0 * p, -y0 * p);
    return { c: c, ctx: ctx, x0: x0, y0: y0, w: c.width / p, h: c.height / p, s: p };
  };
  HB.blit = function (ctx, L, alpha) {
    if (alpha !== undefined) { if (alpha <= 0.003) return; ctx.globalAlpha = alpha; }
    ctx.drawImage(L.c, L.x0, L.y0, L.w, L.h);
    if (alpha !== undefined) ctx.globalAlpha = 1;
  };
})();
