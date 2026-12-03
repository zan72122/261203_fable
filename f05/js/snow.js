/* f05 — 積雪のしくみ
   ・Layer   : 起動時に描いた「晩秋の絵(work)」と「雪をかぶった絵(lv)」を持つ
   ・stamp   : 雪片の着地点で、雪の絵を小さな丸い筆で work に写す = 白い点が残る
               寒くて溶けないので、点は消えずに重なり、まばら → 一面 → 厚み へ進む
   ・Grid    : 場所ごとの積雪量 v(0〜VMAX)。自動の降雪(一様)+ 指で降らせた分
   ・Flakes  : 降る雪片(奥行きつきのスプライト)                                   */
(function () {
  'use strict';
  const S = window.S;
  const { clamp, lerp, sstep } = S;

  S.VMAX = 10;
  S.V_B = 1.0; // ここから一面の薄雪
  S.V_C = 3.0; // ここから深い雪
  S.DMAX = 1.0; // 最終の積雪の深さ(m)
  S.depthOf = function (v) {
    return S.DMAX * Math.pow(clamp((v - 2.2) / (S.VMAX - 2.2), 0, 1), 0.9);
  };

  // ---- Layer -----------------------------------------------------------
  function Layer(o) {
    this.name = o.name;
    this.bbox = o.bbox;
    this.z = o.z || 0;
    this.scale = o.scale;
    this.lvScale = o.lvScale || {};
    this.levels = o.levels;
    this.paint = o.paint;
    this.obj = o.obj || null;
    this.oy = 0; // 沈み(論理px)
    this.work = S.mk(this.bbox.w * this.scale, this.bbox.h * this.scale);
    this.lv = {};
  }
  Layer.prototype._xf = function (ctx, sc) {
    ctx.setTransform(sc, 0, 0, sc, -this.bbox.x * sc, -this.bbox.y * sc);
  };
  Layer.prototype.paintAutumn = function () {
    const m = this.work;
    m.ctx.setTransform(1, 0, 0, 1, 0, 0);
    m.ctx.globalAlpha = 1;
    m.ctx.globalCompositeOperation = 'source-over';
    m.ctx.clearRect(0, 0, m.w, m.h);
    m.ctx.save();
    this._xf(m.ctx, this.scale);
    this.paint(m.ctx, 'autumn');
    m.ctx.restore();
    m.ctx.setTransform(1, 0, 0, 1, 0, 0);
    m.ctx.globalAlpha = 1;
    m.ctx.globalCompositeOperation = 'source-over';
  };
  Layer.prototype.paintLevel = function (lv) {
    const sc = this.lvScale[lv] || this.scale;
    const m = S.mk(this.bbox.w * sc, this.bbox.h * sc);
    m.ctx.save();
    this._xf(m.ctx, sc);
    this.paint(m.ctx, lv);
    m.ctx.restore();
    this.lv[lv] = { c: m.c, scale: sc };
  };
  // 仕上げ: いちばん上の雪の絵を全体にうすく重ねる
  Layer.prototype.settle = function (lv, alpha) {
    const src = this.lv[lv];
    if (!src) return;
    const c = this.work.ctx;
    c.globalAlpha = alpha;
    c.drawImage(src.c, 0, 0, src.c.width, src.c.height, 0, 0, this.work.w, this.work.h);
    c.globalAlpha = 1;
  };
  S.Layer = Layer;

  // ---- 筆 --------------------------------------------------------------
  const BR = 64;
  const tmp = S.mk(BR, BR);
  const brushes = { soft: null, lumpy: [], speck: [] };
  S.makeBrushes = function () {
    const r = S.rng(31337);
    // やわらかい丸
    let m = S.mk(BR, BR);
    let g = m.ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    m.ctx.fillStyle = g;
    m.ctx.fillRect(0, 0, BR, BR);
    brushes.soft = m.c;
    // いびつな丸
    for (let k = 0; k < 5; k++) {
      m = S.mk(BR, BR);
      for (let i = 0; i < 7; i++) {
        const a = r() * S.TAU,
          d = r() * 11;
        const x = 32 + Math.cos(a) * d,
          y = 32 + Math.sin(a) * d,
          rr = r.r(9, 17);
        g = m.ctx.createRadialGradient(x, y, rr * 0.3, x, y, rr);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        m.ctx.fillStyle = g;
        m.ctx.beginPath();
        m.ctx.arc(x, y, rr, 0, S.TAU);
        m.ctx.fill();
      }
      brushes.lumpy.push(m.c);
    }
    // まばらな点(降りはじめの、うっすら白い粒)
    for (let k = 0; k < 8; k++) {
      m = S.mk(BR, BR);
      const n = 4 + k;
      for (let i = 0; i < n; i++) {
        const a = r() * S.TAU,
          d = Math.pow(r(), 0.42) * 27;
        const x = 32 + Math.cos(a) * d,
          y = 32 + Math.sin(a) * d,
          rr = r.r(1.4, 4.4);
        g = m.ctx.createRadialGradient(x, y, rr * 0.35, x, y, rr);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        m.ctx.fillStyle = g;
        m.ctx.beginPath();
        m.ctx.arc(x, y, rr, 0, S.TAU);
        m.ctx.fill();
      }
      brushes.speck.push(m.c);
    }
  };

  function stampLayer(layer, lvName, x, y, rx, ry, alpha, brush) {
    const src = layer.lv[lvName];
    if (!src) return;
    const b = layer.bbox;
    const x0 = x - rx,
      y0 = y - ry - layer.oy,
      w = rx * 2,
      h = ry * 2;
    const ix0 = Math.max(x0, b.x),
      iy0 = Math.max(y0, b.y),
      ix1 = Math.min(x0 + w, b.x + b.w),
      iy1 = Math.min(y0 + h, b.y + b.h);
    if (ix1 - ix0 < 1 || iy1 - iy0 < 1) return;
    const t = tmp.ctx;
    const ss = src.scale;
    let sx = (ix0 - b.x) * ss,
      sy = (iy0 - b.y) * ss,
      sw = (ix1 - ix0) * ss,
      sh = (iy1 - iy0) * ss;
    if (sx + sw > src.c.width) sw = src.c.width - sx;
    if (sy + sh > src.c.height) sh = src.c.height - sy;
    if (sw < 0.5 || sh < 0.5) return;
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, BR, BR);
    t.drawImage(src.c, sx, sy, sw, sh, ((ix0 - x0) / w) * BR, ((iy0 - y0) / h) * BR, ((ix1 - ix0) / w) * BR, ((iy1 - iy0) / h) * BR);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(brush, 0, 0, BR, BR);
    const wc = layer.work.ctx,
      ws = layer.scale;
    wc.globalAlpha = alpha;
    wc.drawImage(tmp.c, 0, 0, BR, BR, (x0 - b.x) * ws, (y0 - b.y) * ws, w * ws, h * ws);
    wc.globalAlpha = 1;
  }

  // ---- Grid ------------------------------------------------------------
  const G = (S.Grid = { cell: 16, cols: 0, rows: 0, vx: null, hold: null, cdf: null, cdfIdx: null, base: 0, nHold: 0 });
  S.GROUND_TOP = 456;
  S.stampSize = function (x, y, out) {
    if (y < S.GROUND_TOP) {
      out[0] = 13;
      out[1] = 11;
      return;
    }
    const z = S.zAt(y);
    const rx = clamp((0.55 * S.F) / z, 8, 44);
    out[0] = rx;
    out[1] = rx * clamp((S.EYE / z) * 1.5, 0.3, 0.8);
  };
  G.init = function () {
    const c = G.cell;
    G.cols = Math.ceil(S.W / c);
    G.rows = Math.ceil(1000 / c);
    const n = G.cols * G.rows;
    G.vx = new Float32Array(n);
    G.hold = new Uint8Array(n);
    const wts = [];
    const idx = [];
    const sz = [0, 0];
    let tot = 0;
    G.nHold = 0;
    for (let j = 0; j < G.rows; j++) {
      for (let i = 0; i < G.cols; i++) {
        const x = (i + 0.5) * c,
          y = (j + 0.5) * c;
        if (y > S.skyline(x) - 6) {
          const k = j * G.cols + i;
          G.hold[k] = 1;
          G.nHold++;
          S.stampSize(x, y, sz);
          tot += 1 / (sz[0] * sz[1]);
          wts.push(tot);
          idx.push(k);
        }
      }
    }
    G.cdf = new Float32Array(wts.length);
    for (let i = 0; i < wts.length; i++) G.cdf[i] = wts[i] / tot;
    G.cdfIdx = new Int32Array(idx);
    G.base = 0;
    G.seq = 0.137;
  };
  G.reset = function () {
    G.vx.fill(0);
    G.base = 0;
  };
  G.at = function (x, y) {
    const i = clamp((x / G.cell) | 0, 0, G.cols - 1),
      j = clamp((y / G.cell) | 0, 0, G.rows - 1);
    const k = j * G.cols + i;
    const v = G.base + G.vx[k];
    return v > S.VMAX ? S.VMAX : v;
  };
  // なめらかに読む(小物の深さ用)
  G.sample = function (x, y) {
    const c = G.cell;
    return (G.at(x, y) * 2 + G.at(x - c, y) + G.at(x + c, y) + G.at(x, y - c) + G.at(x, y + c)) / 6;
  };
  // 指のまわりに積もらせる
  G.addBump = function (x, y, amount, sigma) {
    const c = G.cell;
    const R = sigma * 2.4;
    const i0 = Math.max(0, ((x - R) / c) | 0),
      i1 = Math.min(G.cols - 1, ((x + R) / c) | 0);
    const j0 = Math.max(0, ((y - R) / c) | 0),
      j1 = Math.min(G.rows - 1, ((y + R) / c) | 0);
    const k2 = 1 / (2 * sigma * sigma);
    for (let j = j0; j <= j1; j++) {
      const dy = (j + 0.5) * c - y;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * c - x;
        const k = j * G.cols + i;
        const nv = G.vx[k] + amount * Math.exp(-(dx * dx + dy * dy) * k2);
        G.vx[k] = nv > S.VMAX ? S.VMAX : nv;
      }
    }
  };
  // 全体の進み具合(0..1)
  G.progress = function () {
    let s = 0;
    const n = G.vx.length;
    for (let k = 0; k < n; k++) {
      if (!G.hold[k]) continue;
      const v = G.base + G.vx[k];
      s += v > S.VMAX ? S.VMAX : v;
    }
    return s / (G.nHold * S.VMAX);
  };
  // 一様な降雪の着地点をえらぶ(小さい点ほど数が要るので重みつき)
  G.pick = function (out) {
    G.seq = (G.seq + 0.6180339887) % 1;
    const u = G.seq;
    let lo = 0,
      hi = G.cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (G.cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    const k = G.cdfIdx[lo];
    const i = k % G.cols,
      j = (k / G.cols) | 0;
    out[0] = (i + Math.random()) * G.cell;
    out[1] = (j + Math.random()) * G.cell;
  };

  // ---- 着地(スタンプ) ---------------------------------------------------
  // 着地はためておき、数フレームに一度まとめて写す
  // (毎フレーム work を書きかえると、表示用の転送のたびに複製が起きるため)
  const queue = [];
  S.land = function (layers, x, y) {
    if (queue.length < 400) queue.push(x, y);
  };
  S.flushLands = function (layers) {
    for (let i = 0; i < queue.length; i += 2) landNow(layers, queue[i], queue[i + 1]);
    queue.length = 0;
  };
  const sz = [0, 0];
  function landNow(layers, x, y, sizeK) {
    const v = G.at(x, y);
    S.stampSize(x, y, sz);
    const k = (0.75 + Math.random() * 0.55) * (sizeK || 1);
    const rx = sz[0] * k,
      ry = sz[1] * k;
    for (let n = 0; n < layers.length; n++) {
      const ly = layers[n];
      const b = ly.bbox;
      if (x + rx < b.x || x - rx > b.x + b.w || y + ry < b.y + ly.oy || y - ry > b.y + b.h + ly.oy) continue;
      let rrx = rx,
        rry = ry;
      if (ly.obj) {
        // 木や屋根の上は丸い点で
        rrx = clamp(rx, 7, 20);
        rry = rrx * 0.85;
      }
      if (v < S.V_B) {
        stampLayer(ly, 'snowB', x, y, rrx * 1.7, rry * 1.7, 0.92, brushes.speck[(Math.random() * 8) | 0]);
      } else if (v < S.V_C || !ly.lv.snowC) {
        stampLayer(ly, 'snowB', x, y, rrx, rry, 0.55, brushes.lumpy[(Math.random() * 5) | 0]);
      } else {
        const big = ly.obj ? 1.1 : 1.5;
        stampLayer(ly, 'snowC', x, y, rrx * big, rry * big, 0.5, brushes.lumpy[(Math.random() * 5) | 0]);
      }
    }
  }

  // ---- 雪片 ------------------------------------------------------------
  const MAXF = 760;
  const F = (S.Flakes = {
    n: 0,
    x: new Float32Array(MAXF),
    y: new Float32Array(MAXF),
    z: new Float32Array(MAXF),
    s: new Float32Array(MAXF),
    vy: new Float32Array(MAXF),
    ph: new Float32Array(MAXF),
    land: new Float32Array(MAXF),
    age: new Float32Array(MAXF),
    sprite: null,
    wind: 0,
  });
  F.makeSprite = function () {
    const m = S.mk(96, 48);
    // やわらかい粒
    let g = m.ctx.createRadialGradient(24, 24, 0, 24, 24, 23);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    m.ctx.fillStyle = g;
    m.ctx.fillRect(0, 0, 48, 48);
    // 手前のぼけた粒
    g = m.ctx.createRadialGradient(72, 24, 0, 72, 24, 23);
    g.addColorStop(0, 'rgba(255,255,255,0.8)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    m.ctx.fillStyle = g;
    m.ctx.fillRect(48, 0, 48, 48);
    F.sprite = m.c;
  };
  function gauss() {
    return (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.87;
  }
  // finger: {x,y} か null。fill=true なら空の途中から(降りはじめの補充用)
  F.spawn = function (i, finger, fill) {
    const r = Math.random;
    let z, x, y;
    const u = r();
    if (finger) {
      if (finger.y > S.HZ + 40) {
        const zf = S.zAt(finger.y + 30);
        z = Math.max(2.3, zf * (0.55 + 0.75 * r()));
      } else {
        z = u < 0.5 ? 18 + r() * 40 : 6 + r() * 14;
      }
      x = finger.x + gauss() * 105;
      const landY = z > 3.94 ? S.gy(z) : 1040;
      const top = Math.max(-20, Math.min(finger.y, landY) - 90 - r() * 420);
      y = top;
    } else {
      if (u < 0.44) z = 22 + r() * 44;
      else if (u < 0.86) z = 7 + r() * 15;
      else z = 2.3 + r() * 4.7;
      x = -60 + r() * (S.W + 120);
      const landY = z > 3.94 ? S.gy(z) : 1040;
      y = fill ? -20 + r() * (landY + 10) : -20 - r() * 30;
    }
    F.x[i] = x;
    F.y[i] = y;
    F.z[i] = z;
    F.s[i] = clamp((0.085 * S.F) / z, 1.7, 27) * (0.7 + 0.6 * r());
    F.vy[i] = ((0.95 + 0.5 * r()) * S.F) / z;
    F.ph[i] = r() * 6.283;
    F.land[i] = z > 3.94 ? S.gy(z) + (r() - 0.5) * 6 : 1040;
    F.age[i] = 0;
  };
  // target: 出しておきたい数。fingers: 触っている指の配列。onLand(x,y): 着地の通知
  F.update = function (dt, t, target, fingers, onLand) {
    target = Math.min(MAXF, target | 0);
    const nf = fingers.length;
    // 増やす
    let add = Math.min(target - F.n, nf ? 26 : 6);
    while (add-- > 0) {
      const fg = nf && Math.random() < 0.8 ? fingers[(Math.random() * nf) | 0] : null;
      F.spawn(F.n++, fg, !fg);
    }
    const wind = F.wind;
    for (let i = 0; i < F.n; i++) {
      const k = S.F / F.z[i];
      F.age[i] += dt;
      F.y[i] += F.vy[i] * dt;
      F.x[i] += (wind * 0.5 + Math.sin(F.ph[i] + t * (0.9 + (i % 7) * 0.13)) * 0.16) * k * dt;
      if (F.y[i] >= F.land[i] || F.x[i] < -90 || F.x[i] > S.W + 90) {
        if (F.y[i] >= F.land[i] && F.land[i] < 1000 && onLand) onLand(F.x[i], F.land[i]);
        if (F.n > target) {
          // へらす: 末尾と入れかえ
          const j = --F.n;
          if (i !== j) {
            F.x[i] = F.x[j];
            F.y[i] = F.y[j];
            F.z[i] = F.z[j];
            F.s[i] = F.s[j];
            F.vy[i] = F.vy[j];
            F.ph[i] = F.ph[j];
            F.land[i] = F.land[j];
            F.age[i] = F.age[j];
            i--;
          }
        } else {
          const fg = nf && Math.random() < 0.55 ? fingers[(Math.random() * nf) | 0] : null;
          F.spawn(i, fg, false);
        }
      }
    }
  };
  F.draw = function (ctx, alpha) {
    if (F.n === 0 || alpha <= 0.01) return;
    const sp = F.sprite;
    // 遠い粒(小さな四角)
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.82 * alpha;
    for (let i = 0; i < F.n; i++) {
      const s = F.s[i];
      if (s < 3.4) ctx.fillRect(F.x[i], F.y[i], s, s);
    }
    // 中くらい
    ctx.globalAlpha = 0.95 * alpha;
    for (let i = 0; i < F.n; i++) {
      const s = F.s[i];
      if (s >= 3.4 && s < 11) {
        const d = s * 1.7;
        ctx.drawImage(sp, 0, 0, 48, 48, F.x[i] - d * 0.5, F.y[i] - d * 0.5, d, d);
      }
    }
    // 手前(大きくぼける)
    ctx.globalAlpha = 0.78 * alpha;
    for (let i = 0; i < F.n; i++) {
      const s = F.s[i];
      if (s >= 11) {
        const d = s * 1.8;
        ctx.drawImage(sp, 48, 0, 48, 48, F.x[i] - d * 0.5, F.y[i] - d * 0.5, d, d);
      }
    }
    ctx.globalAlpha = 1;
  };
  F.clear = function () {
    F.n = 0;
  };
})();
