/* 間欠泉 — 湯気（半分の解像度のキャンバスに描いて重ねる） */
(function (g) {
  'use strict';
  var GY = g.GY, U = GY.U, V = GY.view, LD = GY.land;

  /* 湯気のかたまりの絵（ふちがちぎれた丸）。太陽は右うしろ → 右上が明るく、左下はうす青い灰色 */
  function makePuff(seed, size, crisp, bright, tint) {
    var c = U.canvas(size, size), x = c.getContext('2d'), img = x.createImageData(size, size), d = img.data;
    var h = size / 2, ox = seed * 13.7, oy = seed * 7.3;
    for (var j = 0; j < size; j++) {
      for (var i = 0; i < size; i++) {
        var dx = (i + 0.5 - h) / h, dy = (j + 0.5 - h) / h, r = Math.sqrt(dx * dx + dy * dy);
        if (r >= 1) continue;
        var n = U.fbm(dx * 2.1 + ox, dy * 2.1 + oy, 4), n2 = U.fbm(dx * 5 + oy, dy * 5 + ox, 3);
        var edge = 1 - r + (n - 0.5) * 0.9 + (n2 - 0.5) * 0.25;
        var a = crisp ? U.sstep(0.02, 0.3, edge) : U.sstep(0.0, 0.6, edge) * (0.55 + 0.45 * n);
        a *= U.sstep(1, 0.8, r);
        var lit = U.sat(0.62 + 0.5 * (dx * 0.35 - dy * 0.55) + (n - 0.5) * 0.5 + (n2 - 0.5) * 0.25);
        var o = (j * size + i) * 4;
        if (tint) { d[o] = U.lerp(130, 238, lit); d[o + 1] = U.lerp(206, 251, lit); d[o + 2] = U.lerp(214, 252, lit); }
        else { d[o] = U.lerp(176, 255, lit) * bright; d[o + 1] = U.lerp(186, 253, lit) * bright; d[o + 2] = U.lerp(200, 247, lit) * bright; }
        d[o + 3] = U.clamp(a * 255, 0, 255);
      }
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function makeSoft(size) {
    var c = U.canvas(size, size), x = c.getContext('2d'), h = size / 2;
    var gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.75, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, size, size);
    return c;
  }

  var pool = [];
  function get() { return pool.length ? pool.pop() : {}; }

  var S = GY.steam = {
    parts: [], max: 280, spr: [], core: [], soft: null,
    cv: null, cc: null, scale: 0.5, tf: 0, bb: { x0: 0, y0: 0, x1: 0, y1: 0 },   /* scale は CSS ピクセルに対する割合 */
    init: function () {
      for (var i = 0; i < 6; i++) this.spr.push(makePuff(i + 1, 112, false, 1));
      for (var k = 0; k < 4; k++) this.core.push(makePuff(k + 20, 96, true, 1));
      /* ドームのかけら（青緑がかった水） */
      for (var q = 0; q < 2; q++) this.core.push(makePuff(q + 40, 96, true, 1, true));
      this.soft = makeSoft(64);
    },
    resize: function () {
      var sc = Math.min(V.dpr, 1) * this.scale, w = Math.ceil(V.W * sc), h = Math.ceil(V.H * sc);
      this.sc = sc;
      if (!this.cv) { this.cv = U.canvas(w, h); this.cc = this.cv.getContext('2d'); }
      else if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
      this.bb.x0 = 0; this.bb.y0 = 0; this.bb.x1 = w; this.bb.y1 = h;
    },
    /* kind: 0=ふつうの湯気 1=遠くの湯気 */
    emit: function (x, y, z, vx, vy, vz, r, dr, a, L, buoy) {
      if (this.parts.length >= this.max) {
        /* 一番古くてうすいものと入れ替える */
        var old = this.parts.shift(); pool.push(old);
      }
      var p = get();
      p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.r = r; p.dr = dr; p.a = a; p.t = 0; p.L = L;
      p.b = buoy === undefined ? 0.9 : buoy; p.s = (Math.random() * 6) | 0; p.ph = Math.random() * 10;
      this.parts.push(p);
      return p;
    },
    /* 湯面からふわっと立つ湯気 */
    surfacePuff: function (x, z, r, a) {
      this.emit(x, 0.15, z, U.rand(-0.3, 0.3), U.rand(0.5, 1.0), U.rand(-0.2, 0.2), r, U.rand(0.25, 0.45), a, U.rand(3.5, 6), 0.7);
    },
    /* 噴き口からのまとまった湯気 */
    ventPuff: function (strength, size) {
      var n = Math.round(1 + strength * 3);
      for (var i = 0; i < n; i++) {
        var th = Math.random() * U.TAU, rr = Math.random() * 1.0;
        this.emit(V.vx + Math.cos(th) * rr, 0.3 + Math.random() * 0.5, V.vz + Math.sin(th) * rr * 0.6,
          U.rand(-0.4, 0.4), U.rand(1.0, 2.2) * (0.6 + strength * 0.6), U.rand(-0.3, 0.3),
          U.rand(0.5, 0.9) * size, U.rand(0.35, 0.6), U.rand(0.35, 0.55) * Math.min(1, 0.5 + strength), U.rand(4.5, 7.5), 0.8);
      }
    },
    update: function (dt) {
      var wind = GY.wind.u, ps = this.parts;
      for (var i = ps.length - 1; i >= 0; i--) {
        var p = ps[i];
        p.t += dt;
        if (p.t >= p.L) { ps.splice(i, 1); pool.push(p); continue; }
        /* 風に流され、浮かび、ゆらぐ */
        var hk = U.sat(p.y / 3);
        var wu = wind * (0.45 + 0.55 * hk) + Math.sin(p.ph + p.t * 0.9) * 0.35;
        p.vx += (wu - p.vx) * 0.6 * dt;
        p.vz += (Math.sin(p.ph * 1.7 + p.t * 0.6) * 0.3 - p.vz) * 0.5 * dt;
        p.vy += (p.b - p.vy) * 0.35 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.r += p.dr * dt;
        p.dr *= 1 - 0.08 * dt;
        if (p.y < 0.1) { p.y = 0.1; if (p.vy < 0) p.vy = 0; }
      }
    },
    alpha: function (p) {
      var k = p.t / p.L, fin = U.sat(p.t / 0.6);
      return p.a * fin * fin * (1 - k) * (1 - k * 0.4);
    },
    count: function () { return this.parts.length; },
    draw: function (ctx) {
      var ps = this.parts;
      if (!ps.length && !(GY.jet && GY.jet.mist.length)) return;
      var c = this.cc, sc = this.sc, W = V.W, H = V.H, f = V.f, bb = this.bb;
      /* 前のフレームで描いた範囲だけ消す */
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (bb.x1 > bb.x0) c.clearRect(bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0);
      c.setTransform(sc, 0, 0, sc, 0, 0);
      var drawn = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        if (p.z < 1) continue;
        var a = this.alpha(p);
        if (a < 0.012) continue;
        var sx = V.sx(p.x, p.z), sy = V.sy(p.y, p.z), sr = f * p.r / p.z;
        if (sx + sr < 0 || sx - sr > W || sy + sr < 0 || sy - sr > H) continue;
        c.globalAlpha = a > 1 ? 1 : a;
        c.drawImage(this.spr[p.s], sx - sr, sy - sr, sr * 2, sr * 2);
        if (sx - sr < x0) x0 = sx - sr; if (sx + sr > x1) x1 = sx + sr;
        if (sy - sr < y0) y0 = sy - sr; if (sy + sr > y1) y1 = sy + sr;
        drawn++;
      }
      c.globalAlpha = 1;
      /* 霧（細かいしぶき）もここで描く */
      if (GY.jet) {
        var mb = GY.jet.drawMist(c);
        if (mb.n) { drawn += mb.n; x0 = Math.min(x0, mb.x0); y0 = Math.min(y0, mb.y0); x1 = Math.max(x1, mb.x1); y1 = Math.max(y1, mb.y1); }
      }
      this.drawn = drawn;
      if (!drawn) { bb.x0 = bb.x1 = 0; return; }
      /* 描いた範囲だけ画面へ重ねる */
      var cw = this.cv.width, ch = this.cv.height;
      bb.x0 = Math.max(0, Math.floor(x0 * sc) - 1); bb.y0 = Math.max(0, Math.floor(y0 * sc) - 1);
      bb.x1 = Math.min(cw, Math.ceil(x1 * sc) + 1); bb.y1 = Math.min(ch, Math.ceil(y1 * sc) + 1);
      if (bb.x1 <= bb.x0 || bb.y1 <= bb.y0) { bb.x0 = bb.x1 = 0; return; }
      var bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0;
      ctx.drawImage(this.cv, bb.x0, bb.y0, bw, bh, bb.x0 / sc, bb.y0 / sc, bw / sc, bh / sc);
    }
  };
  void LD;
})(window);
