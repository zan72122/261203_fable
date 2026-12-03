/* さくら まんかい — 画面の小物: アルバムのひも (写真)・色のリース (見つけた色)・花かご
   文字は使わない。どれも大きめで、ゆるいあたり判定。 */
(function () {
  'use strict';
  var S = window.SAKURA, clamp = S.clamp, lerp = S.lerp, smooth = S.smooth;
  var U = S.Album = { page: 0, zoom: null, fly: [], pop: {}, bump: 0, newPhoto: null, leafT: 0 };
  var PER = 6;

  /* ---------- 色の花のアイコン (平らな5弁。八重は2重) ---------- */
  var ICON = {};
  function iconOf(col, k) {
    var key = col + ':' + k;
    if (ICON[key]) return ICON[key];
    var R = 16, c = S.makeCanvas(R * 2 * k, R * 2 * k), x = c.getContext('2d'), PI = S.PALS[col], p = PI.near;
    x.setTransform(k, 0, 0, k, R * k, R * k);
    function petals(sc, rot) {
      for (var i = 0; i < 5; i++) {
        x.save(); x.rotate(rot + i * 1.2566);
        var g = x.createLinearGradient(0, 0, 0, -13 * sc);
        g.addColorStop(0, S.rgb(p.base)); g.addColorStop(0.5, S.rgb(p.mid)); g.addColorStop(1, S.rgb(p.tip));
        x.fillStyle = g; x.beginPath();
        x.moveTo(0, 0); x.bezierCurveTo(-7 * sc, -4 * sc, -7.5 * sc, -12 * sc, -2.2 * sc, -13.5 * sc);
        x.lineTo(0, -11.6 * sc); x.lineTo(2.2 * sc, -13.5 * sc);
        x.bezierCurveTo(7.5 * sc, -12 * sc, 7 * sc, -4 * sc, 0, 0); x.fill();
        x.strokeStyle = S.rgb(p.edge, 0.5); x.lineWidth = 0.6; x.stroke();
        x.restore();
      }
    }
    petals(1, 0);
    if (PI.yae) petals(0.72, 0.628);
    x.fillStyle = col === 10 ? 'rgb(150,170,80)' : 'rgb(214,80,120)'; x.beginPath(); x.arc(0, 0, 2.6, 0, 6.2832); x.fill();
    x.fillStyle = 'rgb(250,214,90)';
    for (var j = 0; j < 7; j++) { var a = j * 0.9; x.beginPath(); x.arc(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0.9, 0, 6.2832); x.fill(); }
    ICON[key] = c;
    return c;
  }
  S.drawFlowerIcon = function (ctx, x, y, r, col, rot) {
    var im = iconOf(col, Math.max(1, Math.round(U.V ? U.V.k : 2)));
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.drawImage(im, -r, -r, r * 2, r * 2);
    ctx.restore();
  };

  U.init = function (V) { U.V = V; U.zoom = null; U.fly = []; };

  /* ---------- 位置 ---------- */
  function ropeGeo() {
    var V = U.V, x0 = V.VW - 572, x1 = V.VW - 18, y0 = 12, y1 = 18;
    return { x0: x0, x1: x1, y0: y0, y1: y1, sag: 22 };
  }
  function ropeAt(g, t) { return [lerp(g.x0, g.x1, t), lerp(g.y0, g.y1, t) + g.sag * 4 * t * (1 - t)]; }
  function photoSlots() {
    var d = S.World.data, n = d.album.length, pages = Math.max(1, Math.ceil(n / PER)), pg = U.page % pages;
    /* 新しい写真ほど 1ページ目。ページの中は古い順に左から */
    var end = n - pg * PER, start = Math.max(0, end - PER), out = [], g = ropeGeo();
    for (var i = start; i < end; i++) {
      var t = (i - start + 0.7) / (PER + 0.4), p = ropeAt(g, t);
      out.push({ item: d.album[i], idx: i, x: p[0], y: p[1], t: t });
    }
    return { list: out, pages: pages, pg: pg, g: g };
  }
  function photoSize() { var w = 76; return [w, w * U.V.VH / U.V.VW]; }
  U.wreathPos = function () { return [U.V.VW - 64, U.V.VH - 70]; };
  U.basketPos = function () { return [U.V.VW - 168, U.V.VH - 56]; };
  U.socket = function (col) {
    var w = U.wreathPos(), order = [0, 4, 1, 8, 3, 6, 9, 2, 5, 7, 10], i = order.indexOf(col), a = -1.5708 + i / 11 * 6.2832;
    return [w[0] + Math.cos(a) * 36, w[1] + Math.sin(a) * 36];
  };

  /* ---------- 写真をとる (おわりの景色)。ひもへとぶ ---------- */
  U.capture = function (src) {
    var it = S.World.addPhoto(src);
    U.page = 0;
    U.newPhoto = { id: it.id, t: 0 };
    if (S.Audio && S.Audio.shutter) S.Audio.shutter();
    return it;
  };
  /* 花びらが花かごへ */
  U.toBasket = function (x, y, units, pal) {
    var b = U.basketPos();
    for (var i = 0; i < 8 + units * 4; i++) U.fly.push({ x0: x + (Math.random() - 0.5) * 30, y0: y + (Math.random() - 0.5) * 12, x1: b[0] + (Math.random() - 0.5) * 30, y1: b[1] - 12, t: -i * 0.04, d: 0.75, pal: pal, rot: Math.random() * 6 });
  };
  U.popSocket = function (col) { U.pop[col] = 0; };

  /* ---------- あたり判定 ---------- */
  U.hit = function (x, y, G) {
    var d = S.World.data;
    if (U.zoom) { U.zoom.closing = true; return 'zoom'; }
    if (!d.album.length) return null;
    var ps = photoSlots(), sz = photoSize(), i;
    for (i = ps.list.length - 1; i >= 0; i--) {
      var p = ps.list[i];
      if (x > p.x - sz[0] / 2 - 10 && x < p.x + sz[0] / 2 + 10 && y > p.y - 4 && y < p.y + sz[1] + 22) {
        U.zoom = { item: p.item, x: p.x, y: p.y + sz[1] / 2, t: 0, closing: false };
        if (S.Audio) S.Audio.pop(0.8, true);
        return 'photo';
      }
    }
    if (ps.pages > 1) {
      var g = ps.g;
      if (Math.abs(x - g.x0) < 34 && Math.abs(y - g.y0 - 6) < 34) { U.page = (U.page + 1) % ps.pages; if (S.Audio) S.Audio.pop(0.7, false); return 'peg'; }
    }
    return null;
  };

  /* ---------- 毎フレーム ---------- */
  U.update = function (dt) {
    var i;
    if (U.zoom) { U.zoom.t += dt * (U.zoom.closing ? -3 : 3); if (U.zoom.t > 1) U.zoom.t = 1; if (U.zoom.t < 0) U.zoom = null; }
    if (U.newPhoto) { U.newPhoto.t += dt; if (U.newPhoto.t > 1.4) U.newPhoto = null; }
    for (var k in U.pop) { U.pop[k] += dt; if (U.pop[k] > 1.6) delete U.pop[k]; }
    for (i = U.fly.length - 1; i >= 0; i--) {
      var f = U.fly[i]; f.t += dt;
      if (f.t >= f.d) { U.fly.splice(i, 1); U.bump = 1; }
    }
    U.bump = Math.max(0, U.bump - dt * 3);
    U.leafT += dt;
  };

  /* ---------- 描画 ---------- */
  U.draw = function (ctx, G, uiA) {
    drawRope(ctx, G);
    if (uiA > 0.01) { ctx.globalAlpha = uiA; drawWreath(ctx, G); drawBasket(ctx, G); ctx.globalAlpha = 1; }
    drawFly(ctx);
    if (U.zoom) drawZoom(ctx, G);
  };
  function polaroid(ctx, img, w, h, wob) {
    var b = 4.5;
    ctx.fillStyle = 'rgba(60,30,50,0.2)'; ctx.fillRect(-w / 2 - b + 2, -b + 3, w + b * 2, h + b * 2 + 7);
    ctx.fillStyle = '#fffdf8'; ctx.fillRect(-w / 2 - b, -b, w + b * 2, h + b * 2 + 7);
    if (img) ctx.drawImage(img, -w / 2, 0, w, h);
    else { ctx.fillStyle = '#e9dfe3'; ctx.fillRect(-w / 2, 0, w, h); }
    ctx.strokeStyle = 'rgba(120,90,100,0.22)'; ctx.lineWidth = 0.8; ctx.strokeRect(-w / 2, 0, w, h);
  }
  function clip(ctx) {
    ctx.fillStyle = '#c99a6a'; ctx.fillRect(-3.5, -9, 7, 14);
    ctx.fillStyle = '#e3bb8a'; ctx.fillRect(-3.5, -9, 2.5, 14);
    ctx.fillStyle = 'rgba(80,50,30,0.5)'; ctx.fillRect(-0.4, -9, 0.8, 14);
  }
  function drawRope(ctx, G) {
    var d = S.World.data; if (!d || (!d.album.length && S.World.shownCrafts < 3)) return;
    var ps = photoSlots(), g = ps.g, sz = photoSize(), i, t = G.t;
    /* ひも */
    ctx.strokeStyle = 'rgba(150,110,90,0.95)'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (i = 0; i <= 24; i++) { var p = ropeAt(g, i / 24); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
    ctx.stroke();
    /* ガーランド (花かごのかざり 3) */
    if (S.World.shownCrafts >= 3) {
      for (i = 0; i < 26; i++) {
        var q = ropeAt(g, (i + 0.5) / 26);
        S.drawFlowerIcon(ctx, q[0], q[1] + 1.5, i % 2 ? 5 : 6.5, [0, 1, 2, 3][i % 4], i * 0.7 + Math.sin(t + i) * 0.1);
      }
    }
    /* はしの木のくい (ページめくり) */
    ctx.fillStyle = '#9a6e4c'; ctx.beginPath(); ctx.arc(g.x0, g.y0, 7, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#c8986c'; ctx.beginPath(); ctx.arc(g.x0 - 1.5, g.y0 - 1.5, 3.5, 0, 6.2832); ctx.fill();
    if (ps.pages > 1) {
      for (i = 0; i < ps.pages; i++) {
        ctx.fillStyle = i === ps.pg ? 'rgba(238,127,166,0.95)' : 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.arc(g.x0 - (ps.pages - 1) * 7 + i * 14, g.y0 + 18, 4.5, 0, 6.2832); ctx.fill();
      }
    }
    /* 写真 */
    var prevDay = null;
    for (i = 0; i < ps.list.length; i++) {
      var s = ps.list[i], img = S.World.photo(s.item);
      var wob = Math.sin(t * 1.3 + i * 1.7) * 0.03, drop = 0, al = 1;
      if (U.newPhoto && U.newPhoto.id === s.item.id) { var u = clamp(U.newPhoto.t / 1.1, 0, 1); drop = (1 - S.easeOutBack(u)) * -90; al = Math.min(1, u * 3); wob += (1 - u) * 0.4; }
      ctx.save(); ctx.globalAlpha = al; ctx.translate(s.x, s.y + 2 + drop); ctx.rotate(wob + (prevDay !== null && prevDay !== s.item.day ? 0.04 : -0.02));
      polaroid(ctx, img, sz[0], sz[1]);
      ctx.translate(0, -2); clip(ctx);
      ctx.restore();
      prevDay = s.item.day;
    }
    ctx.globalAlpha = 1;
  }
  function drawWreath(ctx, G) {
    var w = U.wreathPos(), d = S.World.data, i, t = G.t;
    /* つるの輪 */
    ctx.strokeStyle = 'rgba(110,140,70,0.95)'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(w[0], w[1], 36, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,180,96,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(w[0], w[1], 37.5, 3.6, 5.4); ctx.stroke();
    for (i = 0; i < 16; i++) {
      var a = i / 16 * 6.2832 + 0.2, lx = w[0] + Math.cos(a) * 36, ly = w[1] + Math.sin(a) * 36;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(a + (i % 2 ? 0.9 : 2.2));
      ctx.fillStyle = i % 3 ? 'rgb(118,166,74)' : 'rgb(96,146,62)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -3, 9, 0); ctx.quadraticCurveTo(4, 3, 0, 0); ctx.fill();
      ctx.restore();
    }
    for (var c = 0; c < 11; c++) {
      var p = U.socket(c), has = d.found.indexOf(c) >= 0, pp = U.pop[c];
      if (!has) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6; ctx.setLineDash([2.5, 2.5]);
        ctx.beginPath(); ctx.arc(p[0], p[1], 7.5, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 6.2832); ctx.fill();
        continue;
      }
      var sc = 1;
      if (pp !== undefined) {
        sc = 1 + 0.9 * Math.sin(Math.min(1, pp / 0.6) * 3.1416) * (1 - Math.min(1, pp / 1.6));
        ctx.globalCompositeOperation = 'lighter'; var ga = ctx.globalAlpha; ctx.globalAlpha = ga * (1 - pp / 1.6) * 0.8;
        if (S.Hill.glow) ctx.drawImage(S.Hill.glow, p[0] - 26, p[1] - 26, 52, 52);
        ctx.globalAlpha = ga; ctx.globalCompositeOperation = 'source-over';
      }
      S.drawFlowerIcon(ctx, p[0], p[1], 10.5 * sc, c, c * 0.6 + Math.sin(t * 0.8 + c) * 0.06);
    }
  }
  function drawBasket(ctx, G) {
    var b = U.basketPos(), d = S.World.data, n = d.basket, x = b[0], y = b[1], bs = 1 + U.bump * 0.08, i;
    ctx.save(); ctx.translate(x, y); ctx.scale(bs, 2 - bs);
    /* とって */
    ctx.strokeStyle = '#a77a4c'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.ellipse(0, -14, 28, 30, 0, 3.4, 6.03); ctx.stroke();
    ctx.strokeStyle = '#d2a571'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, -14, 28, 30, 0, 3.5, 5.9); ctx.stroke();
    /* 中の花びら */
    var f = clamp(n / 14, 0, 1), top = -10 - f * 14;
    var r = S.makeRng(n * 7 + 3);
    if (n > 0) {
      for (i = 0; i < Math.min(60, 6 + n * 3); i++) {
        var px = r.range(-27, 27) * (0.8 + 0.2 * f), py = top + r.range(-2, 9);
        ctx.save(); ctx.translate(px, py); ctx.rotate(r.range(0, 6.28)); ctx.scale(1, 0.6);
        ctx.fillStyle = r() < 0.5 ? 'rgb(252,214,228)' : r() < 0.5 ? 'rgb(246,168,198)' : 'rgb(255,244,248)';
        ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.8, 0, 0, 6.2832); ctx.fill(); ctx.restore();
      }
    }
    /* かご (あみめ) */
    ctx.fillStyle = '#c08e5a'; ctx.beginPath(); ctx.moveTo(-34, -10); ctx.lineTo(34, -10); ctx.lineTo(26, 20); ctx.quadraticCurveTo(0, 26, -26, 20); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    for (i = -40; i <= 40; i += 8) { ctx.strokeStyle = 'rgba(120,80,44,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(i, -12); ctx.lineTo(i * 0.78, 26); ctx.stroke(); }
    for (i = -6; i <= 22; i += 6) { ctx.strokeStyle = 'rgba(232,196,146,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-40, i); ctx.quadraticCurveTo(0, i + 3, 40, i); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#d9aa72'; ctx.beginPath(); ctx.ellipse(0, -10, 35, 4.5, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#a77a4c'; ctx.lineWidth = 1; ctx.stroke();
    /* つくれるかざりの しるし (できた数だけ小さな花) */
    for (i = 0; i < S.World.shownCrafts; i++) S.drawFlowerIcon(ctx, -20 + i * 13, 13, 4.5, [1, 0, 3, 2][i], i);
    ctx.restore();
  }
  function drawFly(ctx) {
    for (var i = 0; i < U.fly.length; i++) {
      var f = U.fly[i]; if (f.t < 0) continue;
      var u = S.easeInOut(clamp(f.t / f.d, 0, 1)), m = 1 - u;
      var cx = (f.x0 + f.x1) / 2, cy = Math.min(f.y0, f.y1) - 90;
      var x = m * m * f.x0 + 2 * m * u * cx + u * u * f.x1, y = m * m * f.y0 + 2 * m * u * cy + u * u * f.y1;
      ctx.save(); ctx.translate(x, y); ctx.rotate(f.rot + f.t * 6); ctx.scale(1, 0.55 + 0.45 * Math.sin(f.t * 9));
      var PN = S.PALS[f.pal].near;
      ctx.fillStyle = S.rgb(S.mix3(PN.mid, PN.base, 0.3)); ctx.beginPath(); ctx.ellipse(0, 0, 5, 3, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }
  function drawZoom(ctx, G) {
    var z = U.zoom, e = S.easeOutCubic(clamp(z.t, 0, 1)), V = U.V, img = S.World.photo(z.item);
    ctx.fillStyle = 'rgba(60,30,50,' + (0.32 * e).toFixed(3) + ')'; ctx.fillRect(0, 0, V.VW, V.VH);
    var w0 = photoSize()[0], w1 = Math.min(V.VW * 0.6, 640), w = lerp(w0, w1, e), h = w * V.VH / V.VW;
    var cx = lerp(z.x, V.VW / 2, e), cy = lerp(z.y, V.VH / 2 - 10, e);
    ctx.save(); ctx.translate(cx, cy - h / 2); ctx.rotate(lerp(0.05, -0.025, e));
    var b = lerp(4.5, 16, e);
    ctx.fillStyle = 'rgba(40,20,30,0.3)'; ctx.fillRect(-w / 2 - b + 5, -b + 8, w + b * 2, h + b * 2 + b * 1.6);
    ctx.fillStyle = '#fffdf8'; ctx.fillRect(-w / 2 - b, -b, w + b * 2, h + b * 2 + b * 1.6);
    if (img) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, -w / 2, 0, w, h); }
    ctx.restore();
  }
})();
