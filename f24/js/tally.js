/* 流星群 — 記録：流れ星 1 つにつき星のマーク 1 つ。10 こずつの枠（2 だん × 5 れつ）にならべるので数えやすい。
   数字は使わない。火球は尾のついた大きめの星で、やはり 1 つぶん。 */
(function (g) {
  'use strict';
  var RS = g.RS, U = RS.U, V = RS.view;
  var MAX = 100;

  var T = RS.tally = {
    items: [], flyers: [], frames: [], mode: 'play', zoom: 0,
    count: null, done: false
  };
  var starSpr = null, fbSpr = null, glowSpr = null, dotSpr = null, sprPx = 0;

  /* ---------- マークの絵 ---------- */
  function starPath(x, cx, cy, R, rIn) {
    x.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? rIn : R;
      var px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath();
  }
  function makeStar(px, inner, outer, glowCol, tail) {
    var c = U.makeCanvas(px, px), x = c.getContext('2d'), m = px / 2;
    var R = px * 0.3;
    /* やわらかい光 */
    var gl = x.createRadialGradient(m, m, 0, m, m, m);
    gl.addColorStop(0, U.rgb(glowCol, 0.45)); gl.addColorStop(0.45, U.rgb(glowCol, 0.12)); gl.addColorStop(1, U.rgb(glowCol, 0));
    x.fillStyle = gl; x.fillRect(0, 0, px, px);
    if (tail) {
      /* 火球のしるし：放射点のほう（右上）へのびる尾 */
      var tx = m + px * 0.46, ty = m - px * 0.46;
      var tg = x.createLinearGradient(m, m, tx, ty);
      tg.addColorStop(0, 'rgba(255,214,140,0.95)'); tg.addColorStop(0.5, 'rgba(255,160,90,0.45)'); tg.addColorStop(1, 'rgba(255,120,70,0)');
      x.fillStyle = tg;
      var nx = 0.7071, ny = 0.7071, w = R * 0.55;
      x.beginPath(); x.moveTo(m + nx * w, m + ny * w); x.lineTo(tx, ty); x.lineTo(m - nx * w, m - ny * w); x.closePath(); x.fill();
    }
    x.lineJoin = 'round';
    starPath(x, m, m + R * 0.06, R, R * 0.47);
    var fg = x.createRadialGradient(m, m - R * 0.2, 0, m, m, R * 1.1);
    fg.addColorStop(0, U.rgb(inner)); fg.addColorStop(1, U.rgb(outer));
    x.fillStyle = fg; x.fill();
    x.lineWidth = Math.max(1, R * 0.12); x.strokeStyle = U.rgb(outer); x.stroke();
    return c;
  }
  function makeSprites() {
    var px = Math.ceil(56 * Math.min(2, V.dpr) / 2) * 2;
    if (px === sprPx) return;
    sprPx = px;
    starSpr = makeStar(px, [255, 252, 225], [244, 214, 120], [255, 230, 150], false);
    fbSpr = makeStar(px, [255, 240, 200], [255, 160, 70], [255, 170, 90], true);
    glowSpr = U.glowSprite(64, [255, 236, 170], 0.1, 1.8);
    dotSpr = U.glowSprite(16, [170, 185, 235], 0.3, 1.5);
  }

  /* ---------- ならび方 ---------- */
  function layoutRows(nf, s) {
    var pad = s * 0.38, fw = 5 * s + pad * 2, fh = 2 * s + pad * 2, gap = s * 0.7;
    var maxRow = Math.max(1, Math.floor((V.W * 0.94 + gap) / (fw + gap)));
    var rows = Math.ceil(nf / maxRow);
    return { pad: pad, fw: fw, fh: fh, gap: gap, rows: rows, per: Math.ceil(nf / rows), h: rows * fh + (rows - 1) * gap };
  }
  function layout() {
    var n = T.items.length, nf = Math.max(1, Math.ceil(n / 10));
    var s = U.clamp(Math.min(V.W, V.H) * 0.027, 13, 24) * (1 + 0.28 * T.zoom);
    var mb = Math.max(12, V.H * 0.025);
    /* 地面の中におさまる大きさにする（山や林にかからないように） */
    var room = V.H - mb - (V.hy + V.H * 0.035), Lr = layoutRows(nf, s);
    while (Lr.h > room && s > 11) { s *= 0.94; Lr = layoutRows(nf, s); }
    var pad = Lr.pad, fw = Lr.fw, fh = Lr.fh, gap = Lr.gap;
    var per = Lr.per;
    var top = V.H - mb - Lr.h;
    if (Lr.h < room) top -= Math.min(room - Lr.h, V.H * 0.03) * T.zoom;
    for (var f = 0; f < nf; f++) {
      var r = Math.floor(f / per), cIdx = f % per, inRow = Math.min(per, nf - r * per);
      var rowW = inRow * fw + (inRow - 1) * gap;
      var fx = (V.W - rowW) / 2 + cIdx * (fw + gap), fy = top + r * (fh + gap);
      var fr = T.frames[f];
      if (!fr) { fr = T.frames[f] = { x: fx, y: fy, a: 0, hl: 0 }; }
      fr.tx = fx; fr.ty = fy; fr.w = fw; fr.h = fh; fr.pad = pad; fr.s = s;
    }
    T.frames.length = nf;
  }
  function slotPos(i, useTarget) {
    var f = T.frames[Math.floor(i / 10)], j = i % 10;
    if (!f) return { x: V.W / 2, y: V.H - 30 };
    var fx = useTarget ? f.tx : f.x, fy = useTarget ? f.ty : f.y;
    return { x: fx + f.pad + (j % 5 + 0.5) * f.s, y: fy + f.pad + (Math.floor(j / 5) + 0.5) * f.s };
  }

  /* ---------- ふえる ---------- */
  T.add = function (kind, x, y) {
    if (T.items.length >= MAX) return;
    var it = { kind: kind, shown: false, pop: 0, hl: 0, ph: U.R() * 6.28 };
    T.items.push(it);
    layout();
    var idx = T.items.length - 1;
    /* 小さな光がマークの場所へ飛んでいく */
    var sy = Math.min(y, V.hy - 6);
    T.flyers.push({ x0: x, y0: sy, idx: idx, t: 0, dur: 0.95 + 0.25 * U.R(), kind: kind, bend: (U.R() - 0.5) * 0.5 });
  };

  /* ---------- 最後にひとつずつ光らせて、いっしょに数える ---------- */
  T.startCount = function () {
    T.mode = 'show';
    T.count = { i: -1, timer: 0.6 };
  };

  T.update = function (dt) {
    makeSprites();
    T.zoom = U.approach(T.zoom, T.mode === 'show' ? 1 : 0, 1.6, dt);
    layout();
    var i;
    for (i = 0; i < T.frames.length; i++) {
      var fr = T.frames[i];
      fr.x = U.approach(fr.x, fr.tx, 5, dt); fr.y = U.approach(fr.y, fr.ty, 5, dt);
      fr.a = Math.min(1, fr.a + dt * 1.5);
      fr.hl = Math.max(0, fr.hl - dt * 0.9);
    }
    for (i = T.flyers.length - 1; i >= 0; i--) {
      var fl = T.flyers[i];
      fl.t += dt;
      if (fl.t >= fl.dur) {
        T.flyers.splice(i, 1);
        var it = T.items[fl.idx];
        if (it) {
          it.shown = true; it.pop = 1;
          if (RS.audio) RS.audio.play('tink', fl.idx);
          /* 数えおわったあとにふえたものは、そのまま光らせる */
          if (T.count && T.count.i >= fl.idx - 1 && T.done) it.hl = 1;
        }
      }
    }
    for (i = 0; i < T.items.length; i++) {
      var im = T.items[i];
      im.pop = Math.max(0, im.pop - dt * 2.2);
      im.hl = Math.max(0, im.hl - dt * 0.8);
    }
    /* 数える */
    var c = T.count;
    if (c) {
      c.timer -= dt;
      var n = T.items.length;
      var iv = U.clamp(12 / Math.max(1, n), 0.26, 0.45);
      if (c.timer <= 0 && c.i < n - 1) {
        var nx = c.i + 1;
        if (T.items[nx].shown) {
          c.i = nx; c.timer = iv;
          T.items[nx].hl = 1;
          var j = nx % 10, last = nx === n - 1;
          if (RS.audio) RS.audio.play('count', nx);
          if (j === 9 || last) {
            /* 10 こ（または最後）までいったら枠ごと光る */
            T.frames[Math.floor(nx / 10)].hl = 1;
            c.timer += iv * 1.6;
            if (RS.audio) RS.audio.play('frame', Math.floor(nx / 10));
          }
          if (last) T.done = true;
        } else c.timer = 0.1;
      }
    }
  };

  /* ---------- 描く ---------- */
  T.draw = function (cx, t) {
    if (!T.items.length) return;
    makeSprites();
    cx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    var i, f;
    /* 枠 */
    for (i = 0; i < T.frames.length; i++) {
      f = T.frames[i];
      var a = f.a * (0.75 + 0.25 * T.zoom);
      cx.globalAlpha = a;
      cx.fillStyle = 'rgba(18,24,48,0.32)';
      roundRect(cx, f.x, f.y, f.w, f.h, f.s * 0.35); cx.fill();
      cx.lineWidth = 1 + f.hl * 1.5;
      cx.strokeStyle = 'rgba(' + (160 + 95 * f.hl | 0) + ',' + (178 + 60 * f.hl | 0) + ',' + (240 - 60 * f.hl | 0) + ',' + (0.22 + 0.5 * f.hl).toFixed(3) + ')';
      cx.stroke();
      /* まんなかの仕切り（5 と 5） */
      cx.strokeStyle = 'rgba(160,178,240,0.08)'; cx.lineWidth = 1;
      cx.beginPath(); cx.moveTo(f.x + f.pad * 0.6, f.y + f.h / 2); cx.lineTo(f.x + f.w - f.pad * 0.6, f.y + f.h / 2); cx.stroke();
      /* 空いている場所 */
      for (var j = 0; j < 10; j++) {
        var idx = i * 10 + j;
        if (idx < T.items.length && T.items[idx].shown) continue;
        var p = slotPos(idx), ds = f.s * 0.32;
        cx.globalAlpha = a * 0.5;
        cx.drawImage(dotSpr, p.x - ds / 2, p.y - ds / 2, ds, ds);
      }
    }
    cx.globalAlpha = 1;
    /* 星のマーク */
    var allGlow = T.done ? 1 : 0;
    for (i = 0; i < T.items.length; i++) {
      var it = T.items[i];
      if (!it.shown) continue;
      f = T.frames[Math.floor(i / 10)];
      var q = slotPos(i), s = f.s;
      var tw = allGlow ? 0.9 + 0.1 * Math.sin(t * 1.7 + it.ph) : 1;
      var sz = s * (it.kind === 'fb' ? 1.28 : 1.08) * (1 + 0.55 * it.pop * it.pop + 0.4 * it.hl) * tw;
      if (it.hl > 0 || it.pop > 0) {
        var gs = sz * 1.8, ga = Math.max(it.hl, it.pop) * 0.8;
        cx.globalCompositeOperation = 'lighter';
        cx.globalAlpha = ga;
        cx.drawImage(glowSpr, q.x - gs / 2, q.y - gs / 2, gs, gs);
        cx.globalCompositeOperation = 'source-over';
      }
      cx.globalAlpha = (T.mode === 'show' ? 1 : 0.86) * (0.92 + 0.08 * tw);
      cx.drawImage(it.kind === 'fb' ? fbSpr : starSpr, q.x - sz / 2, q.y - sz / 2, sz, sz);
    }
    cx.globalAlpha = 1;
    /* 飛んでいく光 */
    cx.globalCompositeOperation = 'lighter';
    for (i = 0; i < T.flyers.length; i++) {
      var fl = T.flyers[i];
      for (var k = 0; k < 4; k++) {
        var tt = U.sat((fl.t - k * 0.035) / fl.dur);
        if (tt <= 0) break;
        var e = U.easeInOut(tt), tp = slotPos(fl.idx);
        var mx = (fl.x0 + tp.x) / 2 + (tp.y - fl.y0) * fl.bend, my = Math.min(fl.y0, tp.y) - V.H * 0.05;
        var px = (1 - e) * (1 - e) * fl.x0 + 2 * (1 - e) * e * mx + e * e * tp.x;
        var py = (1 - e) * (1 - e) * fl.y0 + 2 * (1 - e) * e * my + e * e * tp.y;
        var r = (fl.kind === 'fb' ? 9 : 6.5) * (1 - k * 0.2);
        cx.globalAlpha = (1 - k * 0.24) * U.sstep(0, 0.12, tt) * 0.85;
        cx.drawImage(glowSpr, px - r, py - r, r * 2, r * 2);
      }
    }
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = 'source-over';
  };
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  T.resize = function () { sprPx = 0; makeSprites(); layout(); for (var i = 0; i < T.frames.length; i++) { T.frames[i].x = T.frames[i].tx; T.frames[i].y = T.frames[i].ty; } };
})(window);
