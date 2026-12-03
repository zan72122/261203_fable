/* 氷山が生まれる — 崩れる塊（模様を貼った3Dの箱を遠近法どおりに傾ける）と、その割れ目 */
(function (g) {
  'use strict';
  var IB = g.IB, U = IB.U, N = IB.N, V = IB.view, cam = IB.cam, S = IB.S, L = IB.light.L;
  var Block = S.Block, BP = Block.prototype;

  /* ---------- 状態 ---------- */
  BP.reset = function () {
    this.state = 'rest'; this.phi = 0; this.om = 0; this.psi = 0; this.oy = 0; this.oz = 0; this.ox = 0;
    this.crack = 0; this.creepT = 0; this.shake = 0; this.impacted = false; this.t = 0; this.sinkV = 0;
    this.px = this.x0 + this.w * 0.62; this.py = 0; this.pz = this.z0;
    this.makeCracks();
  };
  /* 割れ目の線（前の面の上、m 単位）。それぞれ出はじめる進み具合 s0 をもつ */
  BP.makeCracks = function () {
    var r = U.rng(77 + this.id * 13), cr = [], b = this;
    function line(u, v, du, dv, len, wig, s0, wd) {
      var pts = [[u, v]], n = Math.max(3, Math.round(len / 1.6));
      for (var i = 1; i <= n; i++) {
        u += du * len / n + (r() - 0.5) * wig; v += dv * len / n + (r() - 0.5) * wig * 0.5;
        pts.push([u, v]);
      }
      cr.push({ p: pts, s0: s0, wd: wd });
      return pts;
    }
    /* 主な割れ目：左のふちにそって、てっぺんから水面まで */
    var u0 = 2.2, main = line(u0, b.topAt(u0) - 0.3, 0.02, -1, b.topAt(u0) - 0.5, 1.4, 0, 1.0);
    /* 枝分かれ */
    for (var k = 0; k < 6; k++) {
      var pi = 2 + Math.floor(r() * (main.length - 4)), p = main[pi];
      var dir = r() < 0.75 ? 1 : -0.3;
      line(p[0], p[1], dir * (0.6 + r() * 0.6), -(0.2 + r() * 0.8), 4 + r() * 10, 1.0, 0.15 + k * 0.1 + r() * 0.1, 0.55);
    }
    /* 上のほうを横切るひび */
    line(1, b.topAt(1) - 6 - r() * 4, 1, -0.15, b.w * 0.55, 1.2, 0.5, 0.6);
    this.cracks = cr;
  };
  BP.lean = function () { if (this.state === 'rest') { this.state = 'creep'; this.creepT = 0; } };

  /* 局所 (u: 左から, v: 上へ, t: 奥へ) → 世界 */
  BP.W = function (u, v, t, o) {
    var dx = this.x0 + u - this.px, dy = v - this.py, dz = this.z0 + t - this.pz;
    var cf = Math.cos(this.phi), sf = Math.sin(this.phi), cp = Math.cos(this.psi), sp = Math.sin(this.psi);
    var y1 = dy * cf + dz * sf, z1 = -dy * sf + dz * cf;
    var x2 = dx * cp + y1 * sp, y2 = -dx * sp + y1 * cp;
    o.x = this.px + x2 + this.ox; o.y = this.py + y2 + this.oy; o.z = this.pz + z1 + this.oz;
    return o;
  };
  BP.Nrm = function (nx, ny, nz, o) {
    var cf = Math.cos(this.phi), sf = Math.sin(this.phi), cp = Math.cos(this.psi), sp = Math.sin(this.psi);
    var y1 = ny * cf + nz * sf, z1 = -ny * sf + nz * cf;
    o.x = nx * cp + y1 * sp; o.y = -nx * sp + y1 * cp; o.z = z1;
    return o;
  };

  /* 1コマ進める。impact() は水面に当たった瞬間に1回だけ呼ぶ */
  var tmpP = { x: 0, y: 0, z: 0 };
  BP.update = function (dt, ev) {
    this.t += dt;
    if (this.state === 'creep') {
      this.creepT += dt;
      /* ぎしぎし：ほんの少しずつ前へ */
      var k = U.sat(this.creepT / 3.2);
      this.phi = 0.028 * k * k + 0.002 * Math.sin(this.creepT * 9) * k;
      this.psi = this.phi * 0.35;
      this.shake = 0.3 + 0.7 * k;
      if (this.creepT > 3.2) { this.state = 'fall'; this.om = 0.02; }
    } else if (this.state === 'fall') {
      /* 下の端を軸に倒れる（重力のモーメント）＋根元がくずれて沈む */
      var acc = 0.34 * Math.sin(this.phi + 0.06);
      this.om += acc * dt; this.phi += this.om * dt;
      this.psi = this.phi * 0.32;
      var s = Math.max(0, this.phi - 0.3);
      this.oy = -s * s * 9; this.oz = s * 6;
      this.W(this.w * 0.45, this.Htop, 0, tmpP);
      if (!this.impacted && tmpP.y < 3) {
        this.impacted = true; this.state = 'plunge'; this.plT = 0; this.sinkV = 6;
        if (ev && ev.impact) ev.impact(this, tmpP.x, tmpP.z);
      }
    } else if (this.state === 'plunge') {
      this.plT += dt;
      /* 水の抵抗で回転はゆるみ、どんどん沈む */
      this.om = U.approach(this.om, 0.25, 1.5, dt);
      this.phi = Math.min(1.75, this.phi + this.om * dt);
      this.psi = U.approach(this.psi, 0.5, 1, dt);
      this.sinkV += 7 * dt;
      this.oy -= this.sinkV * dt; this.oz -= 3 * dt;
      if (this.plT > 4) this.state = 'gone';
    }
  };
  BP.visible = function () { return this.state !== 'gone'; };
  BP.moving = function () { return this.state === 'fall' || this.state === 'plunge' || (this.state === 'creep' && this.phi > 0.002); };

  /* ---------- 描画 ---------- */
  /* proj(x,y,z,out) は世界 → 描く先の画素。mode: 0 水の上, 1 水面の鏡像, 2 水の中 */
  var FACES = [
    { k: 'top', o: function (b) { return [0, b.Htop, b.t]; }, U: function (b) { return [b.w, 0, 0]; }, Vv: function (b) { return [0, 0, -b.t]; }, n: [0, 1, 0] },
    { k: 'left', o: function (b) { return [0, b.Hmax, b.t]; }, U: function (b) { return [0, 0, -b.t]; }, Vv: function (b) { return [0, -b.Hmax, 0]; }, n: [-1, 0, 0] },
    { k: 'right', o: function (b) { return [b.w, b.Hmax, 0]; }, U: function (b) { return [0, 0, b.t]; }, Vv: function (b) { return [0, -b.Hmax, 0]; }, n: [1, 0, 0] },
    { k: 'back', o: function (b) { return [b.w, b.Hmax, b.t]; }, U: function (b) { return [-b.w, 0, 0]; }, Vv: function (b) { return [0, -b.Hmax, 0]; }, n: [0, 0, 1] },
    { k: 'front', o: function (b) { return [0, b.Hmax, 0]; }, U: function (b) { return [b.w, 0, 0]; }, Vv: function (b) { return [0, -b.Hmax, 0]; }, n: [0, 0, -1] }
  ];
  var w4 = [{}, {}, {}, {}], poly = [], pp = [], nrm = {}, pr = {}, q = {};
  function lightOf(n) { var d = n.x * L.x + n.y * L.y + n.z * L.z; return 0.45 + 0.8 * (d > 0 ? d : 0); }
  function clipY(pts, keepAbove) {
    var out = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      var ia = keepAbove ? a.y >= 0 : a.y <= 0, ib = keepAbove ? b.y >= 0 : b.y <= 0;
      if (ia) out.push(a);
      if (ia !== ib) { var t = a.y / (a.y - b.y); out.push({ x: a.x + (b.x - a.x) * t, y: 0, z: a.z + (b.z - a.z) * t }); }
    }
    return out;
  }

  function over(ctx, tex, key, color, alpha, comp, s0, s1) {
    var m = tex[key];
    if (!m) {
      m = tex[key] = U.makeCanvas(tex.c.width, tex.c.height);
      var x = m.getContext('2d');
      x.drawImage(tex.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, m.width, m.height);
    }
    ctx.globalAlpha = alpha;
    if (comp) ctx.globalCompositeOperation = comp;
    ctx.drawImage(m, 0, s0, m.width, s1 - s0, 0, s0, m.width, s1 - s0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  BP.draw = function (ctx, proj, mode, camPos) {
    if (!this.faces || !this.faces.front || this.state === 'gone') return;
    var moving = Math.abs(this.phi) > 0.004 || Math.abs(this.psi) > 0.004 || this.oy < -0.01;
    var nb = moving ? 6 : 1;
    for (var fi = 0; fi < FACES.length; fi++) {
      var F = FACES[fi], tex = this.faces[F.k];
      if (!tex) continue;
      /* 裏向きの面はかかない */
      this.Nrm(F.n[0], F.n[1], F.n[2], nrm);
      var o = F.o(this), Uu = F.U(this), Vv = F.Vv(this);
      this.W(o[0] + Uu[0] * 0.5 + Vv[0] * 0.5, o[1] + Uu[1] * 0.5 + Vv[1] * 0.5, o[2] + Uu[2] * 0.5 + Vv[2] * 0.5, q);
      var vis = nrm.x * (camPos.x - q.x) + nrm.y * (camPos.y - (mode === 1 ? -q.y : q.y)) * (mode === 1 ? -1 : 1) + nrm.z * (camPos.z - q.z);
      if (mode === 1) vis = nrm.x * (camPos.x - q.x) + (-nrm.y) * (camPos.y + q.y) + nrm.z * (camPos.z - q.z);
      if (vis <= 0) continue;
      if (!moving && F.k !== 'front') continue;
      var c = tex.c, tw = c.width, th = c.height;
      /* 光の当たり方の変化 */
      var r0 = F.n, l0 = lightOf({ x: r0[0], y: r0[1], z: r0[2] }), l1 = lightOf(nrm);
      var shade = l1 / l0;
      for (var j = 0; j < nb; j++) {
        var v0 = j / nb, v1 = (j + 1) / nb;
        this.W(o[0] + Vv[0] * v0, o[1] + Vv[1] * v0, o[2] + Vv[2] * v0, w4[0]);
        this.W(o[0] + Uu[0] + Vv[0] * v0, o[1] + Uu[1] + Vv[1] * v0, o[2] + Uu[2] + Vv[2] * v0, w4[1]);
        this.W(o[0] + Uu[0] + Vv[0] * v1, o[1] + Uu[1] + Vv[1] * v1, o[2] + Uu[2] + Vv[2] * v1, w4[2]);
        this.W(o[0] + Vv[0] * v1, o[1] + Vv[1] * v1, o[2] + Vv[2] * v1, w4[3]);
        var cl = clipY(w4, mode !== 2);
        if (cl.length < 3) continue;
        /* 頂点の投影（鏡像は y を反転） */
        pp.length = 0;
        var mx = 0, my = 0;
        for (var i = 0; i < cl.length; i++) {
          proj(cl[i].x, mode === 1 ? -cl[i].y : cl[i].y, cl[i].z, pr);
          pp.push(pr.x, pr.y); mx += pr.x; my += pr.y;
        }
        mx /= cl.length; my /= cl.length;
        var A = proj(w4[0].x, mode === 1 ? -w4[0].y : w4[0].y, w4[0].z, {});
        var B = proj(w4[1].x, mode === 1 ? -w4[1].y : w4[1].y, w4[1].z, {});
        var C = proj(w4[3].x, mode === 1 ? -w4[3].y : w4[3].y, w4[3].z, {});
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        for (i = 0; i < pp.length; i += 2) {
          /* 帯のすき間が見えないように少し広げる */
          var ex = pp[i] - mx, ey = pp[i + 1] - my, el = Math.sqrt(ex * ex + ey * ey) || 1, gr = nb > 1 ? 0.8 : 0;
          var X = pp[i] + ex / el * gr, Y = pp[i + 1] + ey / el * gr;
          if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
        }
        ctx.closePath();
        ctx.clip();
        var sy0 = v0 * th, sh = (v1 - v0) * th;
        var a = (B.x - A.x) / tw, b = (B.y - A.y) / tw, cc = (C.x - A.x) / sh, d = (C.y - A.y) / sh;
        ctx.setTransform(a, b, cc, d, A.x - cc * sy0, A.y - d * sy0);
        var s0 = Math.max(0, Math.floor(sy0 - 1)), s1 = Math.min(th, Math.ceil(sy0 + sh + 1));
        ctx.drawImage(c, 0, s0, tw, s1 - s0, 0, s0, tw, s1 - s0);
        if (F.k === 'front' && mode === 0 && this.crack > 0) this.drawCracks(ctx);
        /* 色の重ね（氷の画素の上だけ。透明なところに色が残らないよう、同じ形の単色の絵を重ねる） */
        if (mode === 2) over(ctx, tex, 'uw', '#147896', 0.45, null, s0, s1);
        if (Math.abs(shade - 1) > 0.02) {
          if (shade < 1) over(ctx, tex, 'dk', '#0e2648', U.sat((1 - shade) * 0.9), null, s0, s1);
          else over(ctx, tex, 'lt', '#fff0de', U.sat((shade - 1) * 0.25), 'lighter', s0, s1);
        }
        if (mode === 1) over(ctx, tex, 'rf', '#1e3c50', 0.18, null, s0, s1);
        ctx.restore();
      }
    }
  };
  /* 割れ目（前の面の上。今の変換は面の絵の画素） */
  BP.drawCracks = function (ctx) {
    var ppm = this.ppm, Hm = this.Hmax, P = this.crack;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var k = 0; k < this.cracks.length; k++) {
      var cr = this.cracks[k];
      var f = U.sat((P - cr.s0) / 0.35);
      if (f <= 0) continue;
      var n = cr.p.length, m = 1 + (n - 1) * f, mi = Math.floor(m);
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (var i = 0; i <= Math.min(mi, n - 1); i++) {
          var p = cr.p[i], x = p[0] * ppm, y = (Hm - p[1]) * ppm;
          if (pass) { x += 0.5; y -= 0.5; }
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        if (mi < n - 1) {
          var a = cr.p[mi], b = cr.p[mi + 1], t = m - mi;
          ctx.lineTo((a[0] + (b[0] - a[0]) * t) * ppm + (pass ? 0.5 : 0), (Hm - (a[1] + (b[1] - a[1]) * t)) * ppm - (pass ? 0.5 : 0));
        }
        var wd = cr.wd * (0.5 + 0.9 * U.sat(P * 1.2)) * ppm * 0.22;
        if (pass === 0) { ctx.strokeStyle = 'rgba(16,46,86,0.85)'; ctx.lineWidth = Math.max(1, wd); }
        else { ctx.strokeStyle = 'rgba(210,236,255,0.45)'; ctx.lineWidth = Math.max(0.6, wd * 0.35); }
        ctx.stroke();
      }
    }
  };
  /* 塊の上の点（画面の当たり判定用）：前の面の中心 */
  BP.center = function (o) { return this.W(this.w * 0.5, this.Htop * 0.5, 0, o); };
})(window);
