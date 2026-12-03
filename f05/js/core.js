/* f05 ゆきが つもる — core: 共有ユーティリティ(乱数・ノイズ・投影・キャンバス補助)
   描画はすべて素の Canvas 2D。外部ライブラリ・画像・フォントは使わない。 */
(function () {
  'use strict';
  const S = (window.S = {});

  // ---- 論理座標系 ------------------------------------------------------
  // 高さは常に 1000。幅は画面の縦横比で決まる(iPad Pro 11" ≒ 1432 / 12.9" ≒ 1334)
  S.H = 1000;
  S.W = 1334;
  S.HZ = 440; // 地平線の画面y
  S.F = 1050; // 焦点距離(論理px)
  S.EYE = 2.1; // 目の高さ(m)

  // ワールド(X右, Y上, Z奥 / m) → 画面
  S.P = function (X, Y, Z) {
    return [S.W * 0.5 + (S.F * X) / Z, S.HZ - (S.F * (Y - S.EYE)) / Z];
  };
  S.gy = function (z) {
    return S.HZ + (S.F * S.EYE) / z;
  };
  S.zAt = function (y) {
    return (S.F * S.EYE) / Math.max(0.5, y - S.HZ);
  };
  S.ppm = function (z) {
    return S.F / z;
  };

  // ---- 数学 ------------------------------------------------------------
  S.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.smooth = (t) => {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  };
  S.sstep = (a, b, x) => S.smooth((x - a) / (b - a));
  S.TAU = Math.PI * 2;

  // ---- 乱数 (mulberry32) ----------------------------------------------
  S.rng = function (seed) {
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.r = (lo, hi) => lo + (hi - lo) * f();
    f.i = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    f.n = () => (f() + f() + f() + f() - 2) * 0.866; // おおよそ正規分布(σ≈0.5)
    return f;
  };

  // ---- 値ノイズ --------------------------------------------------------
  S.makeNoise = function (seed) {
    const r = S.rng(seed);
    const perm = new Uint8Array(512);
    const val = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      perm[i] = i;
      val[i] = r();
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = perm[i];
      perm[i] = perm[j];
      perm[j] = t;
    }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
    function lat(ix, iy) {
      return val[perm[(ix & 255) + perm[iy & 255]]];
    }
    // period>0 でタイル化
    function n2(x, y, period) {
      let x0 = Math.floor(x),
        y0 = Math.floor(y);
      const fx = x - x0,
        fy = y - y0;
      let x1 = x0 + 1,
        y1 = y0 + 1;
      if (period) {
        x0 = ((x0 % period) + period) % period;
        y0 = ((y0 % period) + period) % period;
        x1 = ((x1 % period) + period) % period;
        y1 = ((y1 % period) + period) % period;
      }
      const u = fx * fx * (3 - 2 * fx),
        v = fy * fy * (3 - 2 * fy);
      const a = lat(x0, y0),
        b = lat(x1, y0),
        c = lat(x0, y1),
        d = lat(x1, y1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(x, y, oct, period) {
      let s = 0,
        amp = 0.5,
        tot = 0;
      for (let o = 0; o < oct; o++) {
        s += amp * n2(x, y, period);
        tot += amp;
        x *= 2;
        y *= 2;
        if (period) period *= 2;
        amp *= 0.5;
      }
      return s / tot;
    }
    function n1(x) {
      return n2(x, 7.31, 0);
    }
    function fbm1(x, oct) {
      return fbm(x, 3.17, oct, 0);
    }
    return { n2, fbm, n1, fbm1 };
  };

  // ---- キャンバス補助 --------------------------------------------------
  S.mk = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const ctx = c.getContext('2d');
    return { c, ctx, w: c.width, h: c.height };
  };

  // タイル化できるノイズ画像。fn(t, x, y) → [r,g,b,a(0-255)]
  S.noiseTile = function (size, cells, oct, seed, fn) {
    const { c, ctx } = S.mk(size, size);
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const nz = S.makeNoise(seed);
    const k = cells / size;
    let p = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const t = nz.fbm(x * k, y * k, oct, cells);
        const col = fn(t, x, y);
        d[p++] = col[0];
        d[p++] = col[1];
        d[p++] = col[2];
        d[p++] = col[3];
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  };

  // 色
  S.rgb = (r, g, b, a) =>
    a === undefined
      ? 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'
      : 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')';
  S.mix3 = (c1, c2, t) => [
    c1[0] + (c2[0] - c1[0]) * t,
    c1[1] + (c2[1] - c1[1]) * t,
    c1[2] + (c2[2] - c1[2]) * t,
  ];
  S.css = (c, a) => S.rgb(c[0], c[1], c[2], a);
  S.hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  // ぼかし(縮小→拡大)。ctx.filter は使わない(Safari 互換)
  S.blurCanvas = function (src, factor) {
    const w = Math.max(2, Math.round(src.width / factor)),
      h = Math.max(2, Math.round(src.height / factor));
    const a = S.mk(w, h);
    a.ctx.imageSmoothingEnabled = true;
    a.ctx.imageSmoothingQuality = 'high';
    a.ctx.drawImage(src, 0, 0, w, h);
    const b = S.mk(src.width, src.height);
    b.ctx.imageSmoothingEnabled = true;
    b.ctx.imageSmoothingQuality = 'high';
    b.ctx.drawImage(a.c, 0, 0, src.width, src.height);
    return b.c;
  };

  // 地面のパターンを遠近つきで敷く(帯ごとのアフィン近似)
  // pat: CanvasPattern, tilePx: タイルの1辺px, tileM: タイル1辺が何mか
  S.groundFill = function (ctx, pat, tilePx, tileM, alpha, zNear, zFar, op, tileMz) {
    tileMz = tileMz || tileM;
    const n = 110;
    const W = S.W,
      cx = W * 0.5;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (op) ctx.globalCompositeOperation = op;
    ctx.fillStyle = pat;
    const ratio = Math.pow(zNear / zFar, 1 / n);
    let zf = zFar;
    for (let i = 0; i < n; i++) {
      const zn = zf * ratio;
      const y0 = S.gy(zf),
        y1 = S.gy(zn);
      const zm = 2 / (1 / zf + 1 / zn);
      const kx = (S.F / zm) * (tileM / tilePx);
      const ky = ((y1 - y0) / (zn - zf)) * (tileMz / tilePx); // 負(奥ほど上)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0 - 0.3, W, y1 - y0 + 0.8);
      ctx.clip();
      // world(m)→pattern px: u = X/tileM*tilePx, v = Z/tileM*tilePx
      ctx.transform(kx, 0, 0, ky, cx, y0 - (zf / tileMz) * tilePx * ky);
      ctx.fillRect(-60000, -60000, 120000, 120000);
      ctx.restore();
      zf = zn;
    }
    ctx.restore();
  };

  // 汎用: 点列を滑らかに結ぶ
  S.smoothPath = function (ctx, pts, close) {
    const n = pts.length;
    if (n < 2) return;
    ctx.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
    if (!close) ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = close ? 0 : 1; i < n - (close ? 0 : 1); i++) {
      const a = pts[i],
        b = pts[(i + 1) % n];
      ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    if (!close) ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
    else ctx.closePath();
  };

  // 白タイルを色つきにする
  const tintCache = new Map();
  S.tint = function (tile, color) {
    // 同じ組み合わせは作り直さない(やり直しのたびに一時キャンバスを増やさない)
    let per = tintCache.get(tile);
    if (!per) {
      per = new Map();
      tintCache.set(tile, per);
    }
    const hit = per.get(color);
    if (hit) return hit;
    const m = S.mk(tile.width, tile.height);
    per.set(color, m.c);
    m.ctx.drawImage(tile, 0, 0);
    m.ctx.globalCompositeOperation = 'source-in';
    m.ctx.fillStyle = color;
    m.ctx.fillRect(0, 0, tile.width, tile.height);
    return m.c;
  };

  // 凸包(画面座標の点列)
  S.hull = function (pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [];
    for (const q of p) {
      while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
      lo.push(q);
    }
    const up = [];
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
      up.push(q);
    }
    lo.pop();
    up.pop();
    return lo.concat(up);
  };

  S.poly = function (ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
})();
