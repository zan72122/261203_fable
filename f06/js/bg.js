/* bg.js — 背景の生成管理（Worker に列を配って、出来た順に Canvas へ貼る） */
(function (g) {
  'use strict';
  const S = g.S;

  function BgManager() {
    this.canvas = document.createElement('canvas');
    this.fg = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.fctx = this.fg.getContext('2d');
    this.gen = 0;
    this.workers = [];
    this.progress = 0;       // 0..1
    this.ready = false;      // プレビューが出た
    this.done = false;       // 本描画が終わった
    this.onDone = null;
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
    if (this.jobs && !this._starting) this.start(this.W, this.H);
  };

  BgManager.prototype.start = function (W, H) {
    this.gen++;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    this.fg.width = W; this.fg.height = H;
    this.progress = 0; this.ready = false; this.done = false;
    this.pending = [];
    // プレビュー（1/8）→ 本描画（中央から外へ）
    const pw = Math.max(64, Math.round(W / 8)), ph = Math.max(48, Math.round(H / 8));
    this.jobs = [];
    const pc = 4, pcw = Math.ceil(pw / pc);
    for (let i = 0; i < pc; i++) this.jobs.push({ pass: 0, W: pw, H: ph, x0: i * pcw, x1: Math.min(pw, (i + 1) * pcw), fg: false });
    const CW = 24, list = [];
    for (let x = 0; x < W; x += CW) list.push({ pass: 1, W: W, H: H, x0: x, x1: Math.min(W, x + CW), fg: true });
    const mid = W * 0.47;
    list.sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - mid) - Math.abs((b.x0 + b.x1) / 2 - mid));
    this.total = list.length; this.finished = 0; this.prevLeft = pc;
    this.prev = document.createElement('canvas');
    this.prev.width = pw; this.prev.height = ph;
    for (const j of list) this.jobs.push(j);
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
      w.postMessage({ type: 'cols', gen: this.gen, pass: j.pass, W: j.W, H: j.H, x0: j.x0, x1: j.x1, fg: j.fg });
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
        if (!cam || cam.W !== j.W || cam.H !== j.H) cam = S.makeCamera(j.W, j.H);
        const x1 = Math.min(j.x1, j.x0 + 4), cw = x1 - j.x0;      // メインスレッドでは 4 列ずつ
        const out = new Uint8ClampedArray(cw * j.H * 4);
        const fg = j.fg ? new Uint8ClampedArray(cw * j.H * 4) : null;
        g.BG.renderCols(cam, j.x0, x1, out, fg);
        const whole = x1 >= j.x1;
        self._apply({ gen: gen, pass: j.pass, x0: j.x0, x1: x1, W: j.W, H: j.H, out: out.buffer, fg: fg ? fg.buffer : null }, whole ? 1 : 0);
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
    const cw = m.x1 - m.x0;
    const img = new ImageData(new Uint8ClampedArray(m.out), cw, m.H);
    if (m.pass === 0) {
      this.prev.getContext('2d').putImageData(img, m.x0, 0);
      this.prevLeft -= count;
      if (this.prevLeft <= 0 && !this.ready) {
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';
        this.ctx.drawImage(this.prev, 0, 0, this.W, this.H);
        this.ready = true;
        // プレビューより先に届いていた本描画をここで貼る（プレビューで上書きしないため）
        const pend = this.pending; this.pending = [];
        for (const pm of pend) this._apply(pm, 1);
      }
      return;
    }
    if (!this.ready) { this.pending.push(m); return; }
    this.ctx.putImageData(img, m.x0, 0);
    if (m.fg) this.fctx.putImageData(new ImageData(new Uint8ClampedArray(m.fg), cw, m.H), m.x0, 0);
    this.finished += count;
    this.progress = this.finished / this.total;
    if (this.finished >= this.total && !this.done) {
      this.done = true;
      if (this.onDone) this.onDone();
    }
  };

  g.BgManager = BgManager;
})(window);
