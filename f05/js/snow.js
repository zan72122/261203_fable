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

  S.VMAX = 16; // 指でたくさん積もらせた時の上限
  S.VEND = 7; // 触らずに降り終えた時の量(場所ごとの差が残るよう、上限より低い)
  S.V_B = 1.0; // ここから一面の薄雪
  S.V_C = 3.0; // ここから深い雪
  S.DMAX = 1.7; // 上限まで積もらせた時の深さ(m)。触らなければ約0.66m
  S.depthOf = function (v) {
    return S.DMAX * Math.pow(clamp((v - 2.2) / (S.VMAX - 2.2), 0, 1), 0.9);
  };

  // ---- 場所(積もる順番) ---------------------------------------------------
  // 屋根 → 遠い山 → 木 → 草地 → 畑 → 小道 の順に白くなる。
  // win: 降雪時計 A(秒) がこの範囲を進む間に、その場所の量が 0 → VEND へ上がる
  const R = (S.R = { FAR: 0, ROOF: 1, TREE: 2, GRASS: 3, FIELD: 4, PATH: 5, N: 6 });
  S.REGION_WIN = [
    [4, 38], // FAR
    [6, 32], // ROOF   (触らなければ 降りはじめて約15秒で白く。触ると数秒)
    [10, 42], // TREE
    [18, 56], // GRASS
    [28, 66], // FIELD
    [40, 74], // PATH
  ];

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
    this.region = o.region === undefined ? -1 : o.region; // -1: 格子の場所に従う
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

  // ---- Grid ----------------------------------------------------------
  // 場所ごとの量 = 場所の基本量 rb[場所](降雪時計で増える) + 指で積もらせた分 vx[マス]
  const G = (S.Grid = { cell: 16, cols: 0, rows: 0, vx: null, hold: null, reg: null, rb: new Float32Array(6), objs: [], seq: null });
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
  // 画面の点がどの場所か(地面と遠景のみ)
  G.classify = function (x, y) {
    if (y < S.GROUND_TOP) return R.FAR;
    const z = S.zAt(y);
    const X = ((x - S.W * 0.5) * z) / S.F;
    if (L().inPath(X, z) || L().inYard(X, z)) return R.PATH;
    if (L().inField(X, z)) return R.FIELD;
    return R.GRASS;
  };
  function L() {
    return S.L;
  }
  G.init = function () {
    const c = G.cell;
    G.cols = Math.ceil(S.W / c);
    G.rows = Math.ceil(1000 / c);
    const n = G.cols * G.rows;
    G.vx = new Float32Array(n);
    G.hold = new Uint8Array(n);
    G.reg = new Uint8Array(n);
    const wts = [[], [], [], [], [], []],
      idx = [[], [], [], [], [], []],
      tot = new Float64Array(6);
    const sz = [0, 0];
    G.nReg = new Int32Array(6);
    for (let j = 0; j < G.rows; j++) {
      for (let i = 0; i < G.cols; i++) {
        const x = (i + 0.5) * c,
          y = (j + 0.5) * c;
        const k = j * G.cols + i;
        const r = G.classify(x, y);
        G.reg[k] = r;
        G.nReg[r]++;
        if (y > S.skyline(x) - 6) {
          G.hold[k] = 1;
          S.stampSize(x, y, sz);
          tot[r] += 1 / (sz[0] * sz[1]);
          wts[r].push(tot[r]);
          idx[r].push(k);
        }
      }
    }
    G.cdf = [];
    G.cdfIdx = [];
    G.regW = new Float64Array(6);
    for (let r = 0; r < 6; r++) {
      const a = new Float32Array(wts[r].length);
      for (let i = 0; i < a.length; i++) a[i] = wts[r][i] / (tot[r] || 1);
      G.cdf[r] = a;
      G.cdfIdx[r] = new Int32Array(idx[r]);
      G.regW[r] = tot[r];
    }
    G.seq = new Float64Array(6);
    for (let r = 0; r < 6; r++) G.seq[r] = 0.137 + r * 0.31;
    G.rb.fill(0);
    G.objs = [];
  };
  // 屋根・木の絵(画面上の範囲)。着地点をえらぶ時に使う
  G.setObjs = function (list) {
    G.objs = list;
    for (const o of list) o.w8 = (o.w * o.h) / (13 * 11 * 256);
  };
  G.reset = function () {
    G.vx.fill(0);
    G.rb.fill(0);
  };
  // 降雪時計 A から、場所ごとの基本量を決める
  G.setClock = function (A) {
    for (let r = 0; r < 6; r++) {
      const w = S.REGION_WIN[r];
      G.rb[r] = S.VEND * sstep(w[0], w[1], A);
    }
  };
  G.cellAt = function (x, y) {
    const i = clamp((x / G.cell) | 0, 0, G.cols - 1),
      j = clamp((y / G.cell) | 0, 0, G.rows - 1);
    return j * G.cols + i;
  };
  // 地面(または遠景)のその点の量
  G.at = function (x, y) {
    const k = G.cellAt(x, y);
    const v = G.rb[G.reg[k]] + G.vx[k];
    return v > S.VMAX ? S.VMAX : v;
  };
  // 場所を指定して読む(屋根や木の上)
  G.atR = function (r, x, y) {
    const v = G.rb[r] + G.vx[G.cellAt(x, y)];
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
    const Rr = sigma * 2.4;
    const i0 = Math.max(0, ((x - Rr) / c) | 0),
      i1 = Math.min(G.cols - 1, ((x + Rr) / c) | 0);
    const j0 = Math.max(0, ((y - Rr) / c) | 0),
      j1 = Math.min(G.rows - 1, ((y + Rr) / c) | 0);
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
  // ある場所の平均の量(指で積もらせた分もふくむ)
  G.level = function (r) {
    let s = 0,
      n = 0;
    const N = G.vx.length;
    for (let k = 0; k < N; k++) {
      if (G.reg[k] !== r) continue;
      s += Math.min(S.VMAX, G.rb[r] + G.vx[k]);
      n++;
    }
    return n ? s / n : G.rb[r];
  };
  // 着地点をえらぶ。いま白くなりつつある場所に多く降らせる
  // 戻り値: 選んだ数
  const act = new Float64Array(8);
  // rateAll: すべての場所が白くなりつつある時の、1秒あたりの数
  G.pickMany = function (rateAll, dt, out) {
    let tot = 0,
      all = 0;
    for (let r = 0; r < 6; r++) {
      const b = G.rb[r] / S.VEND;
      const a = b <= 0.01 ? 0 : b < 0.985 ? 1 : 0.12;
      let w = 0;
      if (r === R.ROOF || r === R.TREE) {
        for (const o of G.objs) if (o.region === r) w += o.w8;
      } else w = G.regW[r];
      act[r] = a * w;
      tot += act[r];
      all += w;
    }
    if (tot <= 0) return 0;
    G.acc = (G.acc || 0) + ((rateAll * tot) / all) * dt;
    let n = Math.min(18, G.acc | 0);
    G.acc -= G.acc | 0;
    if (G.acc > 2) G.acc = 2;
    let m = 0;
    while (n-- > 0) {
      let u = Math.random() * tot,
        r = 0;
      while (r < 5 && u > act[r]) {
        u -= act[r];
        r++;
      }
      if (r === R.ROOF || r === R.TREE) {
        // 絵の範囲の中から
        let ww = 0;
        for (const o of G.objs) if (o.region === r) ww += o.w8;
        let v = Math.random() * ww;
        let o = null;
        for (const q of G.objs) {
          if (q.region !== r) continue;
          o = q;
          v -= q.w8;
          if (v <= 0) break;
        }
        if (!o) continue;
        out[m * 2] = o.x + Math.random() * o.w;
        out[m * 2 + 1] = o.y + Math.random() * o.h;
      } else {
        const cdf = G.cdf[r];
        if (!cdf.length) continue;
        G.seq[r] = (G.seq[r] + 0.6180339887) % 1;
        const uu = G.seq[r];
        let lo = 0,
          hi = cdf.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cdf[mid] < uu) lo = mid + 1;
          else hi = mid;
        }
        const k = G.cdfIdx[r][lo];
        out[m * 2] = ((k % G.cols) + Math.random()) * G.cell;
        out[m * 2 + 1] = (((k / G.cols) | 0) + Math.random()) * G.cell;
      }
      m++;
    }
    return m;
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
    const kc = G.cellAt(x, y);
    const vxk = G.vx[kc];
    const vGround = Math.min(S.VMAX, G.rb[G.reg[kc]] + vxk);
    S.stampSize(x, y, sz);
    const k = (0.75 + Math.random() * 0.55) * (sizeK || 1);
    const rx = sz[0] * k,
      ry = sz[1] * k;
    for (let n = 0; n < layers.length; n++) {
      const ly = layers[n];
      const b = ly.bbox;
      if (x + rx < b.x || x - rx > b.x + b.w || y + ry < b.y + ly.oy || y - ry > b.y + b.h + ly.oy) continue;
      // まだ積もらない場所では、とけて消える(写さない)
      const v = ly.region >= 0 ? Math.min(S.VMAX, G.rb[ly.region] + vxk) : vGround;
      if (v < 0.12) continue;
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
    closeMode: false, // 近景(家の窓)では、画面の下まで落ちる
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
      y = fill ? -20 + r() * ((F.closeMode ? 1040 : landY) + 10) : -20 - r() * 30;
    }
    F.x[i] = x;
    F.y[i] = y;
    F.z[i] = z;
    F.s[i] = clamp((0.085 * S.F) / z, 1.7, 27) * (0.7 + 0.6 * r());
    F.vy[i] = ((0.95 + 0.5 * r()) * S.F) / z;
    F.ph[i] = r() * 6.283;
    F.land[i] = F.closeMode ? 1060 : z > 3.94 ? S.gy(z) + (r() - 0.5) * 6 : 1040;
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
