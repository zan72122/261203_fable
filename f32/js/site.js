/* ビル建設 — 現場の小物：鉄骨置き場（角材の上の鉄骨）・トレーラー・作業員・火花 */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, light = BL.light, sky = BL.sky;

  const timberM = BL.mat([128, 94, 62]);
  const truckM = {
    cab: BL.mat([236, 238, 240]), stripe: BL.mat([40, 120, 90]), glass: BL.mat([40, 52, 64]),
    frame: BL.mat([60, 62, 66]), tire: BL.mat([26, 26, 28]), bed: BL.mat([96, 100, 104])
  };
  const TRUCK_Z = -25.1;

  /* 置き場の鉄骨（最初からあるもの） */
  function initialStock() {
    return [
      /* 最初の鉄骨：3階分の柱（寝かせてある） */
      { key: 'c1', t: 'C', x1: -14.5, y1: 0.55, z1: -15.6, x2: -2.5, y2: 0.55, z2: -15.6, w: 0.55, d: 0.55, vis: 1 },
      { key: 'c2', t: 'C', x1: -14.5, y1: 0.55, z1: -14.2, x2: -2.5, y2: 0.55, z2: -14.2, w: 0.55, d: 0.55, vis: 1 },
      { key: 'b1', t: 'G', x1: -13, y1: 0.63, z1: -17.4, x2: -7, y2: 0.63, z2: -17.4, w: 0.3, d: 0.7, vis: 1 },
      /* 積んである梁（いつもある） */
      { key: 'p1', t: 'G', x1: -6, y1: 0.63, z1: -17.6, x2: 0, y2: 0.63, z2: -17.6, w: 0.3, d: 0.7, vis: 1, pile: 1 },
      { key: 'p2', t: 'G', x1: -6, y1: 0.63, z1: -17.1, x2: 0, y2: 0.63, z2: -17.1, w: 0.3, d: 0.7, vis: 1, pile: 1 },
      { key: 'p3', t: 'G', x1: -6, y1: 1.33, z1: -17.35, x2: 0, y2: 1.33, z2: -17.35, w: 0.3, d: 0.7, vis: 1, pile: 1 },
      { key: 'p4', t: 'S', x1: -6, y1: 0.5, z1: -18.6, x2: 0, y2: 0.5, z2: -18.6, w: 0.2, d: 0.45, vis: 1, pile: 1 },
      { key: 'p5', t: 'C', x1: -13.5, y1: 0.55, z1: -18.7, x2: -7.5, y2: 0.55, z2: -18.7, w: 0.55, d: 0.55, vis: 1, pile: 1 }
    ];
  }
  const TIMBERS = [[-13, -16.4, -13.2], [-9, -16.4, -13.2], [-4, -16.4, -13.2], [-12, -18.2, -16.6], [-8, -18.2, -16.6], [-5, -19.2, -16.6], [-1, -19.2, -16.6]];

  function Site() { this.reset(); }
  BL.Site = Site;
  Site.prototype.reset = function () {
    this.stock = initialStock();
    this.sparks = [];
    this.truck = { x: -150, state: 'off', t: 0 };
    this.workers = [
      { x: -7.5, y: 0, z: -16.6, tx: -7.5, ty: 0, tz: -16.6, act: 0, ph: 0, vest: [214, 230, 70], hat: [250, 250, 246] },
      { x: -4.0, y: 0, z: -12.6, tx: -4.0, ty: 0, tz: -12.6, act: 1, ph: 1, vest: [240, 150, 50], hat: [250, 220, 60] },
      { x: -2.0, y: 0, z: -7.5, tx: -2.0, ty: 0, tz: -7.5, act: 0, ph: 2, vest: [214, 230, 70], hat: [250, 250, 246] },
      { x: 2.2, y: 0, z: -7.2, tx: 2.2, ty: 0, tz: -7.2, act: 0, ph: 3, vest: [214, 230, 70], hat: [250, 250, 246] }
    ];
  };
  Site.prototype.snapshot = function () {
    const s = new Site();
    s.stock = this.stock.map((o) => Object.assign({}, o));
    s.truck = Object.assign({}, this.truck);
    s.workers = this.workers.map((o) => Object.assign({}, o));
    s.sparks = [];
    return s;
  };
  Site.prototype.find = function (key) { return this.stock.find((s) => s.key === key); };

  Site.prototype.update = function (dt, time) {
    for (const w of this.workers) {
      const dx = w.tx - w.x, dz = w.tz - w.z, dd = Math.hypot(dx, dz), sp = (w.fast ? 9 : 1.6) * dt;
      if (dd > 0.05) { const k = Math.min(1, sp / dd); w.x += dx * k; w.z += dz * k; w.walk = true; w.ph += dt * 9; }
      else w.walk = false;
      w.y = U.approach(w.y, w.ty, w.fast ? 12 : 5, dt);
    }
    /* 火花 */
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.l -= dt;
      if (p.l <= 0) this.sparks.splice(i, 1);
    }
    /* トレーラー */
    const tr = this.truck;
    if (tr.state === 'in') { tr.x = U.approach(tr.x, -9, 1.1, dt); if (Math.abs(tr.x + 9) < 0.3) { tr.state = 'stop'; tr.t = 0; } }
    else if (tr.state === 'stop') { tr.t += dt; }
    else if (tr.state === 'out') { tr.v = Math.min(14, (tr.v || 0) + 6 * dt); tr.x += tr.v * dt; if (tr.x > 160) tr.state = 'off'; }
    void time;
  };
  Site.prototype.truckIn = function () { if (this.truck.state === 'off') { this.truck.state = 'in'; this.truck.x = -150; this.truck.v = 0; } };
  Site.prototype.truckOut = function () { if (this.truck.state === 'stop' || this.truck.state === 'in') { this.truck.state = 'out'; this.truck.v = 0; } };
  Site.prototype.burst = function (x, y, z, n, big) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * U.TAU, s = (big ? 3 : 1.8) * (0.4 + Math.random());
      this.sparks.push({ x, y, z, vx: Math.cos(a) * s, vy: 1 + Math.random() * (big ? 4 : 2.5), vz: Math.sin(a) * s, l: 0.35 + Math.random() * 0.45, L: 0.8 });
    }
    if (this.sparks.length > 160) this.sparks.splice(0, this.sparks.length - 160);
  };

  /* ---------- 描画 ---------- */
  function drawStockItem(ctx, s) {
    BL.drawFreeMember(ctx, s.t, s.x1, s.y1, s.z1, s.x2, s.y2, s.z2, s.w, s.d);
  }
  function drawTimbers(ctx) {
    for (const t of TIMBERS) BL.aabb(ctx, t[0] - 0.2, 0, t[1], t[0] + 0.2, 0.28, t[2], timberM);
  }
  /* 作業員（ヘルメット・反射ベスト） */
  const sh = [0, 0, 0];
  BL.drawWorker = function (ctx, w, time) {
    if (!cam.p(w.x, w.y, w.z)) return;
    const k = cam.k(cam.sz), x = cam.sx, y = cam.sy;
    const H = 1.7 * k;
    if (H < 3) { ctx.fillStyle = U.css(light.shade(w.vest, 0, 0.6, -0.5, sh)); ctx.fillRect(x - 1, y - H, 2, H); return; }
    const sw = w.walk ? Math.sin(w.ph) * 0.18 : 0;
    const pants = U.css(light.shade([46, 52, 70], 0, 0.5, -0.6, sh));
    ctx.lineCap = 'round';
    /* 脚 */
    ctx.strokeStyle = pants; ctx.lineWidth = Math.max(1, 0.15 * k);
    ctx.beginPath();
    ctx.moveTo(x - 0.07 * k, y - 0.88 * k); ctx.lineTo(x - 0.1 * k + sw * k, y);
    ctx.moveTo(x + 0.07 * k, y - 0.88 * k); ctx.lineTo(x + 0.1 * k - sw * k, y);
    ctx.stroke();
    /* 胴（ベスト） */
    ctx.fillStyle = U.css(light.shade(w.vest, 0.2, 0.5, -0.7, sh));
    ctx.beginPath(); U.rrect(ctx, x - 0.2 * k, y - 1.45 * k, 0.4 * k, 0.62 * k, 0.08 * k); ctx.fill();
    /* 腕 */
    ctx.strokeStyle = U.css(light.shade([70, 84, 110], 0, 0.5, -0.6, sh)); ctx.lineWidth = Math.max(1, 0.11 * k);
    ctx.beginPath();
    const wave = w.act === 1 ? Math.sin(time * 5 + w.ph) * 0.15 : 0;
    if (w.act === 1) { ctx.moveTo(x + 0.18 * k, y - 1.38 * k); ctx.lineTo(x + (0.42 + wave) * k, y - 1.9 * k); }
    else { ctx.moveTo(x + 0.18 * k, y - 1.38 * k); ctx.lineTo(x + (0.26 - sw * 0.5) * k, y - 0.95 * k); }
    ctx.moveTo(x - 0.18 * k, y - 1.38 * k); ctx.lineTo(x - (0.26 - sw * 0.5) * k, y - 0.95 * k);
    ctx.stroke();
    /* 顔とヘルメット */
    ctx.fillStyle = U.css(light.shade([228, 190, 156], 0, 0.4, -0.7, sh));
    ctx.beginPath(); ctx.arc(x, y - 1.55 * k, 0.11 * k, 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.css(light.shade(w.hat, 0, 0.8, -0.4, sh));
    ctx.beginPath(); ctx.arc(x, y - 1.6 * k, 0.14 * k, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - 0.17 * k, y - 1.62 * k, 0.34 * k, 0.04 * k);
  };
  function drawTruck(ctx, tr) {
    const x = tr.x, z = TRUCK_Z, w = 1.25;
    const M = truckM;
    BL.aabb(ctx, x - 7, 0.15, z - w + 0.2, x + 9, 1.0, z + w - 0.2, M.tire);
    BL.aabb(ctx, x - 7.5, 1.0, z - w, x + 6.2, 1.35, z + w, M.bed);
    /* 荷台の鉄骨 */
    if (tr.loaded !== false) {
      for (let i = 0; i < 3; i++) BL.aabb(ctx, x - 7, 1.35, z - 0.9 + i * 0.6, x + 5.5, 1.35 + 0.55, z - 0.9 + i * 0.6 + 0.45, BL.B.MAT.col);
      BL.aabb(ctx, x - 6, 1.9, z - 0.6, x + 4.5, 2.5, z + 0.3, BL.B.MAT.gir);
    }
    /* 運転台（東向き） */
    BL.aabb(ctx, x + 6.4, 1.0, z - w, x + 9.0, 3.6, z + w, M.cab);
    BL.aabb(ctx, x + 6.4, 1.5, z - w - 0.01, x + 9.0, 1.8, z + w + 0.01, M.stripe);
    BL.aabb(ctx, x + 8.4, 2.3, z - w + 0.1, x + 9.02, 3.4, z + w - 0.1, M.glass);
  }

  Site.prototype.items = function (list, time) {
    list.push({ d: cam.depth(-8, 0.2, -16), f: drawTimbers, o: null, x: -8, z: -16 });
    for (const s of this.stock) {
      if (!s.vis) continue;
      const x = (s.x1 + s.x2) / 2, z = (s.z1 + s.z2) / 2;
      list.push({ d: cam.depth(x, (s.y1 + s.y2) / 2, z), f: drawStockItem, o: s, x, z });
    }
    for (const w of this.workers) {
      if (w.hide) continue;
      list.push({ d: cam.depth(w.x, w.y + 0.9, w.z) - 0.3, f: (c, o) => BL.drawWorker(c, o, time), o: w, x: w.x, z: w.z, y: w.y, worker: 1 });
    }
    if (this.truck.state !== 'off') list.push({ d: cam.depth(this.truck.x, 1.5, TRUCK_Z), f: drawTruck, o: this.truck, x: this.truck.x, z: TRUCK_Z });
  };
  Site.prototype.drawSparks = function (ctx) {
    if (!this.sparks.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of this.sparks) {
      if (!cam.p(p.x, p.y, p.z)) continue;
      const x = cam.sx, y = cam.sy, k = cam.k(cam.sz);
      if (!cam.p(p.x - p.vx * 0.03, p.y - p.vy * 0.03, p.z - p.vz * 0.03)) continue;
      const a = U.sat(p.l / 0.4);
      ctx.strokeStyle = 'rgba(255,' + (200 + 55 * a | 0) + ',' + (120 + 100 * a | 0) + ',' + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, 0.06 * k);
      ctx.beginPath(); ctx.moveTo(cam.sx, cam.sy); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  Site.prototype.shadows = function (ctx) {
    const L = light.L; if (L[1] < 0.03) return;
    const tr = this.truck;
    if (tr.state !== 'off') BL.boxShadow(ctx, tr.x - 7.5, TRUCK_Z - 1.25, tr.x + 9, TRUCK_Z + 1.25, 0, 3);
  };
  Site.TRUCK_Z = TRUCK_Z;
})(window);
