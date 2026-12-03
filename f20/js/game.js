/* 干潮と満潮 — 進行：月の位置 → 潮。何もしなくても月がゆっくり動き、60秒以内に広い干潟が出る */
(function (g) {
  'use strict';
  var TD = g.TD, U = TD.U, V = TD.view, cam = TD.cam, T = TD.ter, M = TD.moon;

  var G = TD.game = {
    time: 0,
    tn: 1,               /* 潮（1=満潮, 0=干潮） */
    moonT: 1,            /* 月の目標 */
    glide: false,        /* タップで月がゆっくり動いている */
    grab: null,          /* 指でつかんでいる */
    idle: 0,             /* 月をさわっていない時間 */
    reachedLow: false,   /* 一度、干潮になった */
    lowT: 0,             /* 干潮になった時刻 */
    autoDir: 0,          /* 自動で動かしている向き（-1: 沈む, 1: のぼる） */
    hint: 0,             /* 合図の濃さ */
    hintDir: -1,
    L: 0.4,
    events: [],
    init: function () {
      M.n = 1; this.moonT = 1; this.tn = 1; this.L = T.tideL(1);
    },
    update: function (dt) {
      var t = this.time += dt;
      this.idle += dt;
      /* ---- 自動で進める ---- */
      if (!this.reachedLow) {
        /* はじめの一回：12秒から月が沈みはじめ、38秒で地平線の近くへ */
        var ceil = 1 - U.easeInOut((t - 12) / 26);
        if (!this.grab && this.moonT > ceil) { this.moonT = ceil; this.autoDir = -1; }
        var cap = ceil + 0.25 * (1 - U.sstep(38, 50, t));
        if (this.grab && this.moonT > cap) this.moonT = cap;
      } else if (!this.grab) {
        /* そのあと：しばらくさわらないと、満ち引きを自動でくりかえす */
        var wait = 22;
        if (this.idle > wait && !this.glide) {
          if (this.autoDir === 0) this.autoDir = M.n < 0.5 ? 1 : -1;
          this.moonT = U.clamp(this.moonT + this.autoDir * dt / 16, 0, 1);
          if ((this.autoDir > 0 && this.moonT >= 1 && this.tn > 0.97) || (this.autoDir < 0 && this.moonT <= 0 && this.tn < 0.03)) {
            this.autoDir = 0; this.idle = wait - 10;   /* 少し休んでから逆へ */
          }
        }
      }
      /* ---- 月 ---- */
      var rate = this.grab ? 16 : this.glide ? 1.3 : 2.2;
      var prevN = M.n;
      M.n = U.approach(M.n, this.moonT, rate, dt);
      if (Math.abs(M.n - this.moonT) < 0.003) { M.n = this.moonT; this.glide = false; }
      this.moonV = (M.n - prevN) / Math.max(dt, 1e-4);
      M.place();
      /* ---- 潮：月を追いかける（速さに上限） ---- */
      var d = M.n - this.tn, vmax = 1 / 15;
      var v = U.clamp(d * 0.9, -vmax, vmax);
      this.tn = U.clamp(this.tn + v * dt, 0, 1);
      this.tideV = v;
      this.L = T.tideL(this.tn);
      if (!this.reachedLow && this.tn < 0.13) {
        this.reachedLow = true; this.lowT = t; this.idle = Math.min(this.idle, 6);
        this.events.push('low');
      }
      /* ---- 合図：月をさわってほしい向きへ、うすい月がすべる ---- */
      var want = 0;
      if (this.idle > 4 && !this.grab && !this.glide && Math.abs(this.moonV) < 0.01) {
        want = 1; this.hintDir = M.n > 0.5 ? -1 : 1;
      }
      if (!this.reachedLow && t > 3 && M.n > 0.6 && !this.grab) { want = 1; this.hintDir = -1; }
      this.hint = U.approach(this.hint, want, want ? 1.5 : 4, dt);
    },

    /* ---- 入力 ---- */
    onDown: function (id, x, y) {
      var dx = x - M.x, dy = y - M.y, r = Math.sqrt(dx * dx + dy * dy);
      var onMoon = r < M.R * 2.6;
      var p = { id: id, x0: x, y0: y, x: x, y: y, n0: this.moonT, onMoon: onMoon, moved: 0, t0: this.time };
      if (!this.grab) this.grab = p;
      return p;
    },
    onMove: function (p, x, y) {
      p.moved = Math.max(p.moved, Math.abs(y - p.y0) + Math.abs(x - p.x0) * 0.5);
      p.x = x; p.y = y;
      if (this.grab !== p) return;
      if (p.moved < 8) return;
      this.glide = false;
      if (p.onMoon) {
        /* 月を指で直接つかむ */
        var q = cam.scrDir(M.x, y, {});
        this.moonT = U.clamp((q.el - M.elLow) / (M.elHigh - M.elLow), 0, 1);
      } else {
        /* 画面のどこでも、たてにすべらせる */
        this.moonT = U.clamp(p.n0 - (y - p.y0) / (V.H * 0.5), 0, 1);
      }
      this.idle = 0; this.autoDir = 0;
    },
    onUp: function (p) {
      var tap = p.moved < 14 && this.time - p.t0 < 0.6;
      if (this.grab === p) this.grab = null;
      if (tap) {
        if (p.onMoon) {
          /* 月をタップ：反対の端までゆっくり動く */
          this.moonT = M.n > 0.5 ? 0 : 1; this.glide = true; this.idle = 0; this.autoDir = 0;
          this.events.push('moonTap');
        } else {
          this.events.push({ tap: true, x: p.x0, y: p.y0 });
        }
      } else if (p.moved >= 8) {
        this.events.push('drag');
      }
    }
  };
})(window);
