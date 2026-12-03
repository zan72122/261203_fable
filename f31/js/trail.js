/* ロケット打ち上げ — 空に残る煙の筋 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam;
  var tr = RK.trail = { pts: [], acc: 0 };
  var pool = U.pool(function () { return {}; });
  var W = {}, P = {};
  var SX = new Float32Array(4096), SY = new Float32Array(4096), SW = new Float32Array(4096), SA = new Float32Array(4096), SOK = new Uint8Array(4096);

  tr.clear = function () { for (var i = 0; i < this.pts.length; i++) pool.put(this.pts[i]); this.pts.length = 0; };

  /* 筋の点を足す（太さ w0 m、濃さ a、寿命 L 秒、広がる速さ sp m/s） */
  tr.add = function (x, y, z, w0, a, L, sp) {
    var p = pool.get();
    p.x = x; p.y = y; p.z = z; p.w0 = w0; p.a = a; p.L = L; p.sp = sp; p.age = 0;
    p.n = 0.7 + Math.random() * 0.6;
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

  var LIT = [255, 255, 255], SHD = [170, 178, 196];
  function ribbon(ctx, n, wk, off, col, ak) {
    /* 12点ずつに分けて、それぞれの濃さで塗る */
    var CH = 12;
    for (var s = 0; s < n - 1; s += CH) {
      var e = Math.min(n - 1, s + CH), aa = 0, cnt = 0, i;
      for (i = s; i <= e; i++) { if (!SOK[i]) break; aa += SA[i]; cnt++; }
      if (i <= e || cnt === 0) continue;
      aa = aa / cnt * ak;
      if (aa < 0.008) continue;
      ctx.beginPath();
      for (i = s; i <= e; i++) {
        var tx, ty;
        var i0 = i > 0 ? i - 1 : i, i1 = i < n - 1 ? i + 1 : i;
        tx = SX[i1] - SX[i0]; ty = SY[i1] - SY[i0];
        var l = Math.sqrt(tx * tx + ty * ty) || 1, nx = -ty / l, ny = tx / l, hw = SW[i] * wk;
        var cx = SX[i] - hw * off, cy = SY[i] - hw * off;
        if (i === s) ctx.moveTo(cx + nx * hw, cy + ny * hw); else ctx.lineTo(cx + nx * hw, cy + ny * hw);
      }
      for (i = e; i >= s; i--) {
        var j0 = i > 0 ? i - 1 : i, j1 = i < n - 1 ? i + 1 : i;
        var ux = SX[j1] - SX[j0], uy = SY[j1] - SY[j0];
        var m = Math.sqrt(ux * ux + uy * uy) || 1, mx = -uy / m, my = ux / m, hv = SW[i] * wk;
        ctx.lineTo(SX[i] - hv * off - mx * hv, SY[i] - hv * off - my * hv);
      }
      ctx.closePath();
      ctx.fillStyle = U.rgb(col, aa);
      ctx.fill();
    }
  }

  tr.draw = function (ctx) {
    var a = this.pts, n = Math.min(a.length, 4096);
    if (n < 2) return;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    for (var i = 0; i < n; i++) {
      var p = a[i];
      cam.proj(p.x, p.y, p.z, P);
      SOK[i] = P.z > 2 ? 1 : 0;
      SX[i] = P.x; SY[i] = P.y;
      var w = (p.w0 + p.sp * p.age) * (0.85 + 0.3 * p.n);
      SW[i] = Math.max(0.5, 0.5 * w * P.s);
      /* 低いところは煙の粒にまかせる */
      var lowK = U.smooth(90, 320, p.y - RK.pad.DECK);
      SA[i] = p.a * lowK * (1 - U.smooth(p.L * 0.45, p.L, p.age)) * Math.min(1, p.age * 4 + 0.25);
    }
    ribbon(ctx, n, 1.0, 0, SHD, 0.7);
    ribbon(ctx, n, 0.72, 0.22, LIT, 0.85);
  };
})(window);
