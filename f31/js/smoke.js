/* ロケット打ち上げ — 蒸気・煙・火の粉・氷のかけら（粒） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, cam = RK.cam;
  var STEAM = 0, SMOKE = 1, SPARK = 2, ICE = 3, FIRE = 4;
  var sm = RK.smoke = { list: [], STEAM: STEAM, SMOKE: SMOKE, SPARK: SPARK, ICE: ICE, FIRE: FIRE, MAX: 700 };
  var pool = U.pool(function () { return {}; });
  var P = {};

  /* 風（高さで向きと強さが変わる → 煙の筋がゆっくり折れ曲がる） */
  sm.wind = function (y, o) {
    o.x = 2.2 + 5 * U.smooth(0, 1500, y) + 6 * Math.sin(y / 1100 + 0.6) * U.smooth(300, 2500, y);
    o.z = 1.0 + 3 * Math.cos(y / 1700 + 1.3) * U.smooth(200, 3000, y);
    return o;
  };
  var W = {};

  /* 粒をひとつ足す */
  sm.add = function (kind, x, y, z, vx, vy, vz, r, gr, a, L, drag, buoy) {
    var l = this.list;
    if (l.length >= this.MAX) {
      if (kind === STEAM || kind === SPARK || kind === ICE) return null;
      /* 古い煙を消して入れる */
      for (var i = 0; i < l.length; i++) if (l[i].kind !== SMOKE || l[i].life > l[i].L * 0.5) { pool.put(l[i]); l.splice(i, 1); break; }
      if (l.length >= this.MAX) return null;
    }
    var p = pool.get();
    p.kind = kind; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.r = r; p.gr = gr; p.a = a; p.L = L; p.life = 0; p.drag = drag; p.buoy = buoy;
    p.sp = (Math.random() * 5) | 0; p.flip = Math.random() < 0.5;
    p.warm = 0;
    l.push(p);
    return p;
  };

  sm.update = function (dt) {
    var l = this.list, n = 0;
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      p.life += dt;
      if (p.life >= p.L) { pool.put(p); continue; }
      if (p.kind === SPARK || p.kind === ICE) {
        p.vy -= 9.8 * dt * (p.kind === ICE ? 0.9 : 1);
        var kd = Math.exp(-p.drag * dt); p.vx *= kd; p.vz *= kd;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0) { p.y = 0; p.vy *= -0.2; p.vx *= 0.5; }
      } else {
        sm.wind(p.y, W);
        var k = 1 - Math.exp(-p.drag * dt);
        p.vx += (W.x - p.vx) * k; p.vz += (W.z - p.vz) * k; p.vy += (p.buoy - p.vy) * k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.r += p.gr * dt; p.gr *= Math.exp(-0.25 * dt);
        /* 地面にあたると横へ広がる */
        var fl = p.r * 0.35;
        if (p.y < fl) { p.y = fl; if (p.vy < 0) { var sp = -p.vy * 0.7; p.vy = 0; p.vx += (p.vx >= 0 ? sp : -sp); } }
        if (p.warm > 0) p.warm = Math.max(0, p.warm - dt * 0.8);
      }
      l[n++] = p;
    }
    l.length = n;
  };

  function alphaOf(p) {
    var t = p.life / p.L, fi = p.kind === FIRE ? 0.05 : p.kind === STEAM ? 0.03 : 0.04;
    return p.a * Math.min(1, t / fi) * (1 - U.smooth(p.kind === SMOKE ? 0.35 : 0.12, 1, t));
  }

  /* ---------- 煙は低い解像度の下書きに描いてから一度に重ねる（重なりが多くても軽い） ----------
     source-over も加算も「まとめて重ねる」と結果は同じなので、見た目は解像度だけの違い */
  var LB = { c: null, x: null, bs: 1, k: 1, x0: 0, y0: 0, x1: 0, y1: 0 };
  function layerBegin() {
    var bs = U.clamp(0.85 / V.dpr, 0.5, 1), w = Math.ceil(V.W * V.dpr * bs), h = Math.ceil(V.H * V.dpr * bs);
    if (!LB.c || LB.c.width !== w || LB.c.height !== h) { LB.c = U.canvas(w, h); LB.x = LB.c.getContext('2d'); }
    LB.bs = bs; LB.k = V.dpr * bs;
    LB.x.setTransform(LB.k, 0, 0, LB.k, 0, 0);
    LB.x0 = 1e9; LB.y0 = 1e9; LB.x1 = -1e9; LB.y1 = -1e9;
    return LB.x;
  }
  function grow(x, y, h) {
    if (x - h < LB.x0) LB.x0 = x - h; if (y - h < LB.y0) LB.y0 = y - h;
    if (x + h > LB.x1) LB.x1 = x + h; if (y + h > LB.y1) LB.y1 = y + h;
  }
  function layerEnd(ctx, op) {
    var b = LB.x; b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
    if (LB.x1 <= LB.x0) return;
    var k = LB.k, cw = LB.c.width, ch = LB.c.height;
    var bx0 = Math.max(0, Math.floor(LB.x0 * k) - 1), by0 = Math.max(0, Math.floor(LB.y0 * k) - 1);
    var bx1 = Math.min(cw, Math.ceil(LB.x1 * k) + 1), by1 = Math.min(ch, Math.ceil(LB.y1 * k) + 1);
    if (bx1 <= bx0 || by1 <= by0) return;
    var bw = bx1 - bx0, bh = by1 - by0, inv = 1 / LB.bs;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = op;
    ctx.drawImage(LB.c, bx0, by0, bw, bh, bx0 * inv, by0 * inv, bw * inv, bh * inv);
    ctx.globalCompositeOperation = 'source-over';
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(bx0, by0, bw, bh);
  }

  /* front: 発射台より手前の粒だけ / 奥の粒だけ */
  sm.draw = function (ctx, front) {
    var l = this.list, S = RK.spr, Wd = V.W, Hd = V.H, zc = RK.PAD_Z - 1;
    if (!l.length) return;
    var b = layerBegin(), warmK = RK.game.glow;
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      if (p.kind === SPARK || p.kind === FIRE) continue;
      if ((p.z < zc) !== front) continue;
      cam.proj(p.x, p.y, p.z, P);
      if (P.z <= 1) continue;
      if (p.kind === ICE) {
        var w = Math.max(0.8, 0.5 * P.s);
        if (P.x < 0 || P.x > Wd || P.y < 0 || P.y > Hd) continue;
        b.globalAlpha = alphaOf(p); b.fillStyle = '#f4f8ff';
        b.fillRect(P.x, P.y, w, w); grow(P.x, P.y, w + 1);
        continue;
      }
      var sz = 2 * p.r * P.s;
      if (sz < 0.6) continue;
      var hx = sz * 0.5;
      if (P.x + hx < 0 || P.x - hx > Wd || P.y + hx < 0 || P.y - hx > Hd) continue;
      var a = alphaOf(p); if (a < 0.01) continue;
      grow(P.x, P.y, hx);
      b.globalAlpha = a;
      if (p.kind === STEAM) { b.drawImage(S.steams[p.sp & 3], P.x - hx, P.y - hx, sz, sz); continue; }
      /* 炎のそばはオレンジに照らされる */
      var wm = p.warm * warmK;
      if (wm > 0.03) {
        b.globalAlpha = a * (1 - 0.8 * Math.min(1, wm));
        b.drawImage(S.puffs[p.sp], P.x - hx, P.y - hx, sz, sz);
        b.globalAlpha = a * 0.8 * Math.min(1, wm);
        b.drawImage(S.warms[p.sp], P.x - hx, P.y - hx, sz, sz);
      } else b.drawImage(S.puffs[p.sp], P.x - hx, P.y - hx, sz, sz);
    }
    layerEnd(ctx, 'source-over');
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  };

  /* 炎のそばの煙を明るく（加算）、火の粉 */
  sm.drawAdd = function (ctx) {
    var l = this.list, S = RK.spr, Wd = V.W, Hd = V.H;
    if (!l.length) return;
    var night = RK.sky.env.night, wk = 0.3 * (0.3 + night);
    /* 照らされた煙の光（大きいので下書きへ） */
    var b = layerBegin();
    b.globalCompositeOperation = 'lighter';
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      if (p.kind !== SMOKE || p.warm <= 0.02) continue;
      var ga = Math.min(1, p.warm) * alphaOf(p) * wk;
      if (ga < 0.012) continue;
      cam.proj(p.x, p.y, p.z, P);
      if (P.z <= 1) continue;
      var s2 = 2 * p.r * P.s * 1.1, h2 = s2 / 2;
      if (P.x + h2 < 0 || P.x - h2 > Wd || P.y + h2 < 0 || P.y - h2 > Hd) continue;
      b.globalAlpha = ga; grow(P.x, P.y, h2);
      b.drawImage(S.glows.fire, P.x - h2, P.y - h2, s2, s2);
    }
    layerEnd(ctx, 'lighter');
    /* 火の粉と火のかたまり（小さいのでそのまま） */
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (var j = 0; j < l.length; j++) {
      var q = l[j];
      if (q.kind !== SPARK && q.kind !== FIRE) continue;
      cam.proj(q.x, q.y, q.z, P);
      if (P.z <= 1) continue;
      var sz = q.kind === SPARK ? Math.max(2.5, 2 * q.r * P.s) : 2 * q.r * P.s;
      if (P.x + sz < 0 || P.x - sz > Wd || P.y + sz < 0 || P.y - sz > Hd) continue;
      ctx.globalAlpha = Math.min(1, alphaOf(q));
      ctx.drawImage(q.kind === SPARK ? S.spark : S.glows.fire, P.x - sz / 2, P.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  /* 炎のそばの粒を温める（明るくする） */
  sm.heat = function (x, y, rad, k) {
    var l = this.list, r2 = rad * rad;
    for (var i = 0; i < l.length; i++) {
      var p = l[i]; if (p.kind !== SMOKE) continue;
      var dx = p.x - x, dy = p.y - y, d2 = dx * dx + dy * dy;
      if (d2 < r2) { var w = k * (1 - d2 / r2); if (w > p.warm) p.warm = w; }
    }
  };

  sm.count = function () { return this.list.length; };
  sm.clear = function () { for (var i = 0; i < this.list.length; i++) pool.put(this.list[i]); this.list.length = 0; };
})(window);
