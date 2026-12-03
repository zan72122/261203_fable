/* bg.js — 背景の生成管理
 *
 * 視点は 1 か所で、画面は像面の切り出し。切り出し（ショット）ごとに背景を Worker で描いておき、
 * 視点が動くときは拡大・平行移動して重ねる（同じ視点なのでずれない）。
 * 最初のショットだけは 1/8 の下描きを先に出す。列は Worker に配って、出来た順に貼る。
 */
(function (g) {
  'use strict';
  const S = g.S;

  function BgManager() {
    this.gen = 0;
    this.workers = [];
    this.shots = [];
    this.ready = false;      // 最初のショットの下描きが出た
    this.onShotDone = null;
  }

  BgManager.prototype._spawn = function () {
    if (this.workers.length || this.noWorker) return;
    let n = (navigator.hardwareConcurrency || 4) - 1;
    n = Math.max(1, Math.min(4, n));
    try {
      for (let i = 0; i < n; i++) {
        const w = new Worker('js/bgworker.js');
        w.onmessage = (e) => this._onMsg(w, e.data);
        w.onerror = () => { this._fallback(); };
        w.busy = false;
        this.workers.push(w);
      }
    } catch (err) {
      this._fallback();
    }
  };

  /* Worker が使えない環境ではメインスレッドで少しずつ描く */
  BgManager.prototype._fallback = function () {
    if (this.noWorker) return;
    this.noWorker = true;
    for (const w of this.workers) { try { w.terminate(); } catch (e) { /* noop */ } }
    this.workers = [];
    if (this.defs && !this._starting) this.start(this.W, this.H, this.defs);
  };

  /* defs: [{ name, view: {ux, uy, F}, scale: 解像度の倍率, pad: 外側の余白（画面比）, fade: 余白をぼかすか }] */
  BgManager.prototype.start = function (W, H, defs) {
    this.gen++;
    this.W = W; this.H = H; this.defs = defs;
    this.ready = false;
    this.pending = [];
    this.jobs = [];
    const old = this.shots;
    this.shots = [];
    for (let k = 0; k < defs.length; k++) {
      const d = defs[k], sc = d.scale || 1, pad = d.pad || 0;
      const w = Math.ceil(W * (1 + 2 * pad) * sc), h = Math.ceil(H * (1 + 2 * pad) * sc);
      const cv = (old[k] && old[k].canvas) || document.createElement('canvas');
      cv.width = w; cv.height = h;
      const sh = {
        name: d.name, canvas: cv, ctx: cv.getContext('2d'), W: w, H: h,
        F: d.view.F * sc,
        cx: (W * 0.5 - d.view.F * d.view.ux + pad * W) * sc,
        hy: (H * 0.5 + d.view.F * d.view.uy + pad * H) * sc,
        pad: pad, sc: sc, fade: !!d.fade, done: false, finished: 0, total: 0
      };
      this.shots.push(sh);
      // 下描き（最初のショットのみ）
      if (k === 0) {
        const pw = Math.max(64, Math.round(w / 8)), ph = Math.max(48, Math.round(h / 8)), ps = pw / w;
        sh.prev = document.createElement('canvas');
        sh.prev.width = pw; sh.prev.height = ph; sh.prevLeft = 4;
        const pcw = Math.ceil(pw / 4);
        for (let i = 0; i < 4; i++) this.jobs.push({ shot: k, pass: 0, W: pw, H: ph, F: sh.F * ps, cx: sh.cx * ps, hy: sh.hy * ps, x0: i * pcw, x1: Math.min(pw, (i + 1) * pcw) });
      }
      const CW = 24, list = [];
      for (let x = 0; x < w; x += CW) list.push({ shot: k, pass: 1, W: w, H: h, F: sh.F, cx: sh.cx, hy: sh.hy, x0: x, x1: Math.min(w, x + CW) });
      const mid = w * 0.47;
      list.sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - mid) - Math.abs((b.x0 + b.x1) / 2 - mid));
      sh.total = list.length;
      for (const j of list) this.jobs.push(j);
    }
    this._starting = true;
    this._spawn();
    this._starting = false;
    if (this.noWorker) this._pumpMain(); else this._pump();
  };

  BgManager.prototype._pump = function () {
    for (const w of this.workers) {
      if (w.busy || !this.jobs.length) continue;
      const j = this.jobs.shift();
      w.busy = true;
      w.postMessage({ type: 'cols', gen: this.gen, shot: j.shot, pass: j.pass, W: j.W, H: j.H, F: j.F, cx: j.cx, hy: j.hy, x0: j.x0, x1: j.x1 });
    }
  };

  BgManager.prototype._pumpMain = function () {
    const self = this, gen = this.gen;
    let cam = null;
    function slice() {
      if (gen !== self.gen) return;
      const t0 = performance.now();
      while (self.jobs.length && performance.now() - t0 < 10) {
        const j = self.jobs[0];
        if (!cam || cam.W !== j.W || cam.H !== j.H || cam.F !== j.F || cam.cx !== j.cx || cam.hy !== j.hy) cam = S.camFrom(j.W, j.H, j.F, j.cx, j.hy);
        const x1 = Math.min(j.x1, j.x0 + 4), cw = x1 - j.x0;      // メインスレッドでは 4 列ずつ
        const out = new Uint8ClampedArray(cw * j.H * 4);
        g.BG.renderCols(cam, j.x0, x1, out, null);
        const whole = x1 >= j.x1;
        self._apply({ gen: gen, shot: j.shot, pass: j.pass, x0: j.x0, x1: x1, W: j.W, H: j.H, out: out.buffer }, whole ? 1 : 0);
        if (whole) self.jobs.shift(); else j.x0 = x1;
      }
      if (self.jobs.length) setTimeout(slice, 0);
    }
    setTimeout(slice, 0);
  };

  BgManager.prototype._onMsg = function (w, m) {
    w.busy = false;
    if (m.gen === this.gen) this._apply(m, 1);
    this._pump();
  };

  BgManager.prototype._apply = function (m, count) {
    const sh = this.shots[m.shot];
    const cw = m.x1 - m.x0;
    const img = new ImageData(new Uint8ClampedArray(m.out), cw, m.H);
    if (m.pass === 0) {
      sh.prev.getContext('2d').putImageData(img, m.x0, 0);
      sh.prevLeft -= count;
      if (sh.prevLeft <= 0 && !this.ready) {
        sh.ctx.imageSmoothingEnabled = true;
        sh.ctx.imageSmoothingQuality = 'high';
        sh.ctx.drawImage(sh.prev, 0, 0, sh.W, sh.H);
        sh.prev = null;
        this.ready = true;
        // 下描きより先に届いていた本描画をここで貼る（下描きで上書きしないため）
        const pend = this.pending; this.pending = [];
        for (const pm of pend) this._apply(pm, 1);
      }
      return;
    }
    if (m.shot === 0 && !this.ready) { this.pending.push(m); return; }
    sh.ctx.putImageData(img, m.x0, 0);
    sh.finished += count;
    if (sh.finished >= sh.total && !sh.done) {
      if (sh.fade) fadeEdges(sh);
      sh.done = true;
      if (this.onShotDone) this.onShotDone(m.shot);
    }
  };

  /* 余白をぼかして、広いショットの上に重ねた時の境目を目立たなくする */
  function fadeEdges(sh) {
    const c = sh.ctx, w = sh.W, h = sh.H;
    const ex = Math.max(2, Math.floor(sh.pad / (1 + 2 * sh.pad) * w)), ey = Math.max(2, Math.floor(sh.pad / (1 + 2 * sh.pad) * h));
    c.save();
    c.globalCompositeOperation = 'destination-out';
    const edge = function (x0, y0, x1, y1, rx, ry, rw, rh) {
      const gr = c.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, ex, 0, 0, 0, ex, h);
    edge(w, 0, w - ex, 0, w - ex, 0, ex, h);
    edge(0, 0, 0, ey, 0, 0, w, ey);
    edge(0, h, 0, h - ey, 0, h - ey, w, ey);
    c.restore();
  }

  /* 現在の切り出しへ、出来ているショットを重ねる。戻り値: 描いた枚数 */
  /* 矩形 R[a..b) の和集合が画面 [0,W]×[0,H] を覆うか（各矩形の辺で区切った小区画の中心を調べる） */
  const XS = [], YS = [];
  function coveredBy(R, a, b, W, H) {
    XS.length = 0; YS.length = 0;
    XS.push(0, W); YS.push(0, H);
    for (let j = a; j < b; j++) {
      const r = R[j];
      if (r[0] > 0 && r[0] < W) XS.push(r[0]); if (r[2] > 0 && r[2] < W) XS.push(r[2]);
      if (r[1] > 0 && r[1] < H) YS.push(r[1]); if (r[3] > 0 && r[3] < H) YS.push(r[3]);
    }
    XS.sort((p, q) => p - q); YS.sort((p, q) => p - q);
    for (let ix = 0; ix < XS.length - 1; ix++) {
      const x = (XS[ix] + XS[ix + 1]) * 0.5;
      if (XS[ix + 1] - XS[ix] < 1e-6) continue;
      for (let iy = 0; iy < YS.length - 1; iy++) {
        if (YS[iy + 1] - YS[iy] < 1e-6) continue;
        const y = (YS[iy] + YS[iy + 1]) * 0.5;
        let hit = false;
        for (let j = a; j < b && !hit; j++) { const r = R[j]; hit = x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }
        if (!hit) return false;
      }
    }
    return true;
  }
  BgManager.prototype.draw = function (ctx, cam) {
    const W = cam.W, H = cam.H;
    let base = -1, bestF = -1;
    // 画面を丸ごと覆う、いちばん細かいショットを探す
    for (let k = 0; k < this.shots.length; k++) {
      const sh = this.shots[k];
      if (!(sh.done || (k === 0 && this.ready))) continue;
      const s = cam.F / sh.F, ox = cam.cx - s * sh.cx, oy = cam.hy - s * sh.hy;
      const e = sh.fade ? sh.pad / (1 + 2 * sh.pad) : 0;
      const x0 = ox + sh.W * s * e, y0 = oy + sh.H * s * e, x1 = ox + sh.W * s * (1 - e), y1 = oy + sh.H * s * (1 - e);
      if (x0 <= 0.5 && y0 <= 0.5 && x1 >= W - 0.5 && y1 >= H - 0.5 && sh.F > bestF) { base = k; bestF = sh.F; }
    }
    let n = 0;
    // 覆うものが無ければ、いちばん広いものから順に重ねる
    const order = [];
    for (let k = 0; k < this.shots.length; k++) {
      const sh = this.shots[k];
      if (!(sh.done || (k === 0 && this.ready))) continue;
      if (base >= 0 && (k !== base && sh.F <= bestF)) continue;
      order.push(k);
    }
    order.sort((a, b) => this.shots[a].F - this.shots[b].F);
    // 各ショットのうち、縁のぼかしを除いた「確かな」範囲（画面座標）
    const RC = this._rc || (this._rc = []);
    for (let j = 0; j < order.length; j++) {
      const sh = this.shots[order[j]];
      const s = cam.F / sh.F, ox = cam.cx - s * sh.cx, oy = cam.hy - s * sh.hy;
      const e = sh.fade ? sh.pad / (1 + 2 * sh.pad) : 0;
      RC[j] = [ox + sh.W * s * e, oy + sh.H * s * e, ox + sh.W * s * (1 - e), oy + sh.H * s * (1 - e)];
    }
    for (let j = 0; j < order.length; j++) {
      const k = order[j];
      // 後から重ねる細かいショットだけで画面が埋まるなら、この広いショットは描かない
      if (j < order.length - 1 && coveredBy(RC, j + 1, order.length, W, H)) continue;
      const sh = this.shots[k];
      const s = cam.F / sh.F, ox = cam.cx - s * sh.cx, oy = cam.hy - s * sh.hy;
      // 画面にかからないものは飛ばす
      if (ox > W || oy > H || ox + sh.W * s < 0 || oy + sh.H * s < 0) continue;
      if (Math.abs(s - 1) < 1e-4 && Math.abs(ox - Math.round(ox)) < 1e-3 && Math.abs(oy - Math.round(oy)) < 1e-3) ctx.drawImage(sh.canvas, Math.round(ox), Math.round(oy));
      else {
        // 画面に入る部分だけを切り出して拡大する（大きく拡大したときに画面外を処理しない）
        const dx0 = Math.max(0, ox), dy0 = Math.max(0, oy);
        const dx1 = Math.min(W, ox + sh.W * s), dy1 = Math.min(H, oy + sh.H * s);
        if (dx1 - dx0 < 1 || dy1 - dy0 < 1) continue;
        ctx.drawImage(sh.canvas, (dx0 - ox) / s, (dy0 - oy) / s, (dx1 - dx0) / s, (dy1 - dy0) / s, dx0, dy0, dx1 - dx0, dy1 - dy0);
      }
      n++;
    }
    return n;
  };

  /* 像面の矩形 [x0,y0,x1,y1] が出来ているショットで覆われているか（覆われていない所へは視点を進めない） */
  BgManager.prototype.covered = function (r) {
    for (let k = 0; k < this.shots.length; k++) {
      const sh = this.shots[k];
      if (!sh.done) continue;
      const tx0 = (0 - sh.cx) / sh.F, tx1 = (sh.W - sh.cx) / sh.F, ty1 = sh.hy / sh.F, ty0 = (sh.hy - sh.H) / sh.F;
      if (r[0] >= tx0 && r[2] <= tx1 && r[1] >= ty0 && r[3] <= ty1) return true;
    }
    return false;
  };

  g.BgManager = BgManager;
})(window);
