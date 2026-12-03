/* ロケット打ち上げ — 空に残る煙の筋 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam;
  var tr = RK.trail = { pts: [], acc: 0 };
  var pool = U.pool(function () { return {}; });
  var W = {}, P = {};

  tr.clear = function () { for (var i = 0; i < this.pts.length; i++) pool.put(this.pts[i]); this.pts.length = 0; };

  /* 筋の点を足す（太さ w0 m、濃さ a、寿命 L 秒、広がる速さ sp m/s） */
  tr.add = function (x, y, z, w0, a, L, sp) {
    var p = pool.get();
    p.x = x; p.y = y; p.z = z; p.w0 = w0; p.a = a; p.L = L; p.sp = sp; p.age = 0;
    p.n = 0.7 + Math.random() * 0.6; p.si = (Math.random() * 5) | 0;
    this.pts.push(p);
    if (this.pts.length > 1800) this.thin();
  };
  tr.thin = function () {
    var a = this.pts, out = [], half = a.length >> 1;
    for (var i = 0; i < a.length; i++) { if (i < half && (i & 1)) { pool.put(a[i]); continue; } out.push(a[i]); }
    this.pts = out;
  };

  tr.update = function (dt) {
    var a = this.pts, n = 0;
    for (var i = 0; i < a.length; i++) {
      var p = a[i];
      p.age += dt;
      if (p.age > p.L) { pool.put(p); continue; }
      RK.smoke.wind(p.y, W);
      var k = U.smooth(0, 3, p.age);   /* 出たばかりはロケットの勢いのまま */
      p.x += W.x * dt * k; p.z += W.z * dt * k; p.y += 0.6 * dt * k;
      a[n++] = p;
    }
    a.length = n;
  };

  /* もこもこの粒を、重なりすぎない間かくで並べて描く（細く遠いところは線で） */
  tr.draw = function (ctx) {
    var a = this.pts, n = a.length;
    if (n < 2) return;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    var S = RK.spr.puffs, sky = RK.sky, Wd = V.W, Hd = V.H, DECK = RK.pad.DECK;
    var lx = -1e9, ly = -1e9, lsz = 0, thin = 0;
    ctx.strokeStyle = 'rgba(244,246,250,0.6)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var i = n - 1; i >= 0; i--) {
      var p = a[i];
      cam.proj(p.x, p.y, p.z, P);
      if (P.z <= 2) { lx = -1e9; continue; }
      var w = (p.w0 + p.sp * p.age) * (0.8 + 0.4 * p.n);
      var sz = w * P.s * 1.7;
      var al = p.a * U.smooth(25, 140, p.y - DECK) * (1 - U.smooth(p.L * 0.4, p.L, p.age));
      if (sky.pass) al *= 1 - 0.9 * sky.inPass(p.x, p.y, p.z);
      if (al < 0.01) { lx = -1e9; continue; }
      if (sz < 3) {
        /* 遠くの細い筋 */
        if (lx > -1e8 && lsz < 3) { ctx.lineTo(P.x, P.y); thin++; } else ctx.moveTo(P.x, P.y);
        lx = P.x; ly = P.y; lsz = sz;
        continue;
      }
      var dx = P.x - lx, dy = P.y - ly, sp = 0.3 * Math.min(sz, lsz || sz);
      if (dx * dx + dy * dy < sp * sp) continue;
      lx = P.x; ly = P.y; lsz = sz;
      var h = sz * 0.5;
      if (P.x + h < 0 || P.x - h > Wd || P.y + h < 0 || P.y - h > Hd) continue;
      ctx.globalAlpha = Math.min(1, al * 0.55);
      ctx.drawImage(S[p.si], P.x - h, P.y - h, sz, sz);
    }
    ctx.globalAlpha = 1;
    if (thin) { ctx.lineWidth = 1.7; ctx.stroke(); }
  };
})(window);
