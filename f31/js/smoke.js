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

  /* front: 発射台より手前の粒だけ / 奥の粒だけ */
  sm.draw = function (ctx, front) {
    var l = this.list, S = RK.spr, Wd = V.W, Hd = V.H, zc = RK.PAD_Z - 1;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      if (p.kind === SPARK || p.kind === FIRE) continue;
      if ((p.z < zc) !== front) continue;
      cam.proj(p.x, p.y, p.z, P);
      if (P.z <= 1) continue;
      if (p.kind === ICE) {
        var w = Math.max(0.8, 0.5 * P.s);
        ctx.globalAlpha = alphaOf(p); ctx.fillStyle = '#f4f8ff';
        ctx.fillRect(P.x, P.y, w, w);
        continue;
      }
      var sz = 2 * p.r * P.s;
      if (sz < 0.6) continue;
      var hx = sz * 0.5;
      if (P.x + hx < 0 || P.x - hx > Wd || P.y + hx < 0 || P.y - hx > Hd) continue;
      var a = alphaOf(p); if (a < 0.01) continue;
      ctx.globalAlpha = a;
      if (p.kind === STEAM) { ctx.drawImage(S.steams[p.sp & 3], P.x - hx, P.y - hx, sz, sz); continue; }
      /* 炎のそばはオレンジに照らされる */
      var w = p.warm * RK.game.glow;
      if (w > 0.03) {
        ctx.globalAlpha = a * (1 - 0.8 * Math.min(1, w));
        ctx.drawImage(S.puffs[p.sp], P.x - hx, P.y - hx, sz, sz);
        ctx.globalAlpha = a * 0.8 * Math.min(1, w);
        ctx.drawImage(S.warms[p.sp], P.x - hx, P.y - hx, sz, sz);
      } else ctx.drawImage(S.puffs[p.sp], P.x - hx, P.y - hx, sz, sz);
    }
    ctx.globalAlpha = 1;
  };

  /* 炎のそばの煙を明るく（加算）、火の粉 */
  sm.drawAdd = function (ctx) {
    var l = this.list, S = RK.spr;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      if (p.kind === SPARK || p.kind === FIRE) {
        cam.proj(p.x, p.y, p.z, P);
        if (P.z <= 1) continue;
        var a = alphaOf(p);
        var sz = p.kind === SPARK ? Math.max(2.5, 2 * p.r * P.s) : 2 * p.r * P.s;
        ctx.globalAlpha = Math.min(1, a);
        ctx.drawImage(p.kind === SPARK ? S.spark : S.glows.fire, P.x - sz / 2, P.y - sz / 2, sz, sz);
      } else if (p.warm > 0.02 && p.kind === SMOKE) {
        cam.proj(p.x, p.y, p.z, P);
        if (P.z <= 1) continue;
        var s2 = 2 * p.r * P.s * 1.1;
        ctx.globalAlpha = Math.min(1, p.warm) * alphaOf(p) * 0.3 * (0.3 + RK.sky.env.night);
        ctx.drawImage(S.glows.fire, P.x - s2 / 2, P.y - s2 / 2, s2, s2);
      }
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
