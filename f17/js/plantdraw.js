/* アサガオ — 植物を描く（奥行き順に並べて描く） */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, cam = AG.cam, V = AG.view, TAU = U.TAU, PI = Math.PI;
  var PP = AG.Plant.prototype;
  var SEG = 0.9;
  var UP = { x: 0, y: 1, z: 0 }, FRONT = { x: 0, y: 0, z: 1 };

  function sx(x, z) { return cam.px(x, z) + AG.pot.slideX(); }
  function sy(y, z) { return cam.py(y, z); }
  function nrm(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z) || 1; return { x: x / l, y: y / l, z: z / l }; }

  /* ---------- 種（くさび形、黒褐色、細かい毛） ---------- */
  function drawSeedShape(ctx, x, y, size, rot, swell, crack, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    var r = size * (1 + 0.5 * swell);
    var c = col || U.mix([44, 32, 26], [92, 70, 52], swell * 0.6);
    var gr = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.1);
    gr.addColorStop(0, U.rgb(U.mix(c, [200, 180, 160], 0.35))); gr.addColorStop(0.5, U.rgb(c)); gr.addColorStop(1, U.rgb(U.mul(c, 0.5)));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, r * 0.95);
    ctx.quadraticCurveTo(-r * 0.95, r * 0.2, -r * 0.7, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.2, -r * 1.1, r * 0.55, -r * 0.7);
    ctx.quadraticCurveTo(r * 1.05, -r * 0.25, r * 0.75, r * 0.3);
    ctx.quadraticCurveTo(r * 0.4, r * 0.8, -r * 0.15, r * 0.95);
    ctx.fill();
    /* へそ（白っぽい点） */
    ctx.fillStyle = 'rgba(200,190,170,0.6)';
    ctx.beginPath(); ctx.ellipse(-r * 0.12, r * 0.78, r * 0.12, r * 0.07, 0.3, 0, TAU); ctx.fill();
    /* 毛 */
    if (r > 6) {
      ctx.strokeStyle = 'rgba(210,200,180,0.25)'; ctx.lineWidth = 0.7;
      for (var i = 0; i < 14; i++) { var a = i / 14 * TAU, rr = r * 0.82; ctx.beginPath(); ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); ctx.lineTo(Math.cos(a) * rr * 1.12, Math.sin(a) * rr * 1.12); ctx.stroke(); }
    }
    if (crack > 0) {
      ctx.strokeStyle = 'rgba(240,230,200,' + (0.8 * crack).toFixed(2) + ')'; ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.6); ctx.lineTo(r * 0.2, -r * 0.1); ctx.lineTo(r * 0.3, r * 0.3); ctx.stroke();
    }
    ctx.restore();
  }
  AG.drawSeedShape = drawSeedShape;

  /* ---------- 土の中（鉢の壁ごし） ---------- */
  PP.drawUnderground = function (ctx) {
    if (this.stage === 'none') return;
    var s = cam.s, gm = this.gm, S = this.seed;
    var soil = AG.pot.soilY;
    /* 根 */
    var rg = this.rootGrow;
    if (rg > 0.05) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var ri = 0; ri < this.roots.length; ri++) {
        var R = this.roots[ri], grown = ri === 0 ? Math.min(R.len, rg) : Math.min(R.len, (rg - R.start) * 0.75);
        if (grown <= 0.05) continue;
        var nseg = Math.min(R.pts.length - 1, Math.ceil(grown / (ri === 0 ? 0.5 : 0.45)));
        var w = Math.max(1, R.w * s * (ri === 0 ? 1.2 : 1));
        /* 根毛（ふわっと） */
        ctx.strokeStyle = 'rgba(245,240,228,0.12)'; ctx.lineWidth = w * 3;
        ctx.beginPath();
        var st0 = Math.max(0, nseg - 5), en0 = Math.max(st0, nseg - 1);
        for (var k = st0; k <= en0; k++) { var p = R.pts[k]; var X = sx(p[0], S.z + 1.6), Y = sy(p[1], S.z + 1.6); if (k === st0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(240,234,214,0.95)'; ctx.lineWidth = w;
        ctx.beginPath();
        for (k = 0; k <= nseg; k++) { var q = R.pts[k]; var X2 = sx(q[0], S.z + 1.6), Y2 = sy(q[1], S.z + 1.6); if (k === 0) ctx.moveTo(X2, Y2); else ctx.lineTo(X2, Y2); }
        ctx.stroke();
        /* 根の先（少し黄色く） */
        var tp = R.pts[nseg];
        ctx.fillStyle = 'rgba(250,240,200,0.9)'; ctx.beginPath(); ctx.arc(sx(tp[0], S.z + 1.6), sy(tp[1], S.z + 1.6), w * 0.6, 0, TAU); ctx.fill();
      }
    }
    /* 下胚軸の土の中の部分 */
    if (this.hypPts.length > 1) {
      var hp = this.hypPts;
      ctx.strokeStyle = 'rgb(236,232,206)'; ctx.lineWidth = Math.max(1.2, 0.26 * s); ctx.lineCap = 'round';
      ctx.beginPath(); var started = false;
      for (var h = 0; h < hp.length; h++) {
        if (hp[h].y > soil + 0.2) break;
        var hx = sx(hp[h].x, hp[h].z + 1.6), hy = sy(hp[h].y, hp[h].z + 1.6);
        if (!started) { ctx.moveTo(hx, hy); started = true; } else ctx.lineTo(hx, hy);
      }
      ctx.stroke();
    }
    /* 種（または、子葉をつつんだ種の皮） */
    var cn = this.stage === 'seed' || this.stage === 'swell' || this.stage === 'root' ? S : this.cotNode;
    if (this.gm.plant >= 1 && cn.y < soil + 0.1 && this.coat.on) {
      var rot = this.stage === 'emerge' || this.stage === 'straight' ? Math.atan2(-this.cotDir.y, this.cotDir.x) - PI / 2 + PI : 0.4;
      drawSeedShape(ctx, sx(cn.x, cn.z + 1.6), sy(cn.y, cn.z + 1.6), 0.44 * s, rot, gm.swell, U.sstep(0.6, 1, gm.swell), null);
    }
  };

  /* ---------- 土の表面（植え穴・もりあがり・落ちた皮） ---------- */
  PP.drawSoilTop = function (ctx) {
    var s = cam.s, S = this.seed, soil = AG.pot.soilY, gm = this.gm;
    var X = sx(S.x, S.z), Y = sy(soil, S.z);
    /* 指であけた穴 */
    var hole = this.holeK || 0;
    if (hole > 0.01) {
      var hr = 0.75 * s * hole;
      var hg = ctx.createRadialGradient(X, Y, 0, X, Y, hr);
      hg.addColorStop(0, 'rgba(20,12,6,0.85)'); hg.addColorStop(0.7, 'rgba(30,18,10,0.6)'); hg.addColorStop(1, 'rgba(60,40,24,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(X, Y, hr, hr * cam.sinT * 1.6, 0, 0, TAU); ctx.fill();
    }
    /* 芽が土を押しあげる */
    var push = U.sstep(0.35, 0.65, gm.emerge) * (1 - U.sstep(0.9, 1.0, gm.straight) * 0.5);
    if (push > 0.01) {
      var mr = 1.1 * s;
      ctx.fillStyle = 'rgba(120,88,60,' + (0.6 * push).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(X, Y - 0.15 * s * push, mr, mr * 0.35, 0, PI, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(30,18,8,' + (0.7 * push).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 0.06 * s);
      for (var i = 0; i < 5; i++) {
        var a = i / 5 * TAU + 0.3;
        ctx.beginPath(); ctx.moveTo(X + Math.cos(a) * 0.2 * s, Y + Math.sin(a) * 0.06 * s);
        ctx.lineTo(X + Math.cos(a) * mr * 0.9, Y + Math.sin(a) * mr * 0.3); ctx.stroke();
      }
    }
    /* 落ちた種の皮 */
    var co = this.coat;
    if (co.ground) drawSeedShape(ctx, sx(co.x, co.z), sy(co.y, co.z), 0.28 * s, co.rot, 0.6, 1, [60, 44, 34]);
  };

  /* ---------- 奥行き順に並べる ---------- */
  PP.collect = function (items) {
    var i, j;
    if (this.stage === 'none') return;
    /* 下胚軸＋子葉 */
    if (this.hypPts.length > 1 && this.gm.emerge > 0.3) items.push({ d: cam.depth(this.cotNode.y, this.cotNode.z) - 0.3, k: 10, o: this });
    for (i = 0; i < this.vines.length; i++) {
      var v = this.vines[i], pts = v.pts, n = Math.min(pts.length, Math.floor(v.L / SEG) + 2);
      if (n < 2) continue;
      var i0 = 0, sign = pts[0].rel >= 0, cnt = 0;
      for (j = 1; j < n; j++) {
        var sg = pts[j].rel >= 0;
        cnt++;
        if (sg !== sign || cnt >= 5 || j === n - 1) {
          var a = pts[i0], b = pts[j], mcy = (a.cy + b.cy) * 0.5, mcz = (a.cz + b.cz) * 0.5;
          var rel = (a.rel + b.rel) * 0.5;
          items.push({ d: cam.depth(mcy, mcz) + rel, k: 11, o: this, v: v, i0: i0, i1: j });
          i0 = j; sign = sg; cnt = 0;
        }
      }
    }
    for (i = 0; i < this.nodes.length; i++) {
      var nd = this.nodes[i];
      if (!nd.born) continue;
      this.leafFrame(nd);
      if (nd.leafG > 0.01) items.push({ d: nd.fr.d, k: 12, o: this, n: nd });
      var f = nd.flower;
      if (f && f.state !== 'gone') {
        this.flowerFrame(f);
        /* 花は花柄で葉の外へつき出す：ひらいている花は近くの葉より手前に見せる */
        var open = f.state === 'open' || f.state === 'opening' || f.state === 'wilting' ? 9 : 0.4;
        items.push({ d: f.d + open, k: 13, o: this, f: f });
      }
    }
    for (i = 0; i < this.flowers.length; i++) { var ff = this.flowers[i]; if (ff.fall) items.push({ d: cam.depth(ff.fall.y, ff.fall.z) + 1, k: 14, o: this, f: ff }); }
  };

  PP.drawItem = function (ctx, it) {
    switch (it.k) {
      case 10: this.drawSeedling(ctx); break;
      case 11: this.drawRun(ctx, it.v, it.i0, it.i1); break;
      case 12: this.drawLeaf(ctx, it.n); break;
      case 13: this.drawFlower(ctx, it.f); break;
      case 14: this.drawFallen(ctx, it.f); break;
    }
  };

  /* ---------- くき ---------- */
  PP.stemColor = function (s, back, tip) {
    var young = [150, 196, 92], old = U.mix([92, 132, 60], this.C.stem, 0.35);
    var c = U.mix(old, young, tip);
    var lit = 0.5 + 0.5 * AG.light.amount;
    return U.mul(c, (back ? 0.72 : 1) * lit);
  };
  PP.drawRun = function (ctx, v, i0, i1) {
    var pts = v.pts, s = cam.s, L = v.L;
    var sm = i0 * SEG, w = Math.max(1, (0.34 - 0.14 * Math.min(1, sm / 140)) * s);
    var tipK = U.sstep(L - 6, L, sm);
    w *= 1 - 0.35 * tipK;
    var back = (pts[i0].rel + pts[i1].rel) < 0 && v.helix;
    var col = this.stemColor(sm, back, tipK);
    var X = [], Y = [], k;
    for (k = i0; k <= i1; k++) { var p = pts[k], ss = Math.min(k * SEG, L); if (k * SEG > L + SEG) break; X.push(sx(p.x, p.z)); Y.push(sy(p.y, p.z)); }
    if (X.length < 2) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var path = function (ox, oy) { ctx.beginPath(); ctx.moveTo(X[0] + ox, Y[0] + oy); for (var q = 1; q < X.length; q++) ctx.lineTo(X[q] + ox, Y[q] + oy); ctx.stroke(); };
    if (w >= 2.2) {
      ctx.strokeStyle = U.rgb(U.mul(col, 0.55)); ctx.lineWidth = w; path(0, 0);
      var dx = X[X.length - 1] - X[0], dy = Y[Y.length - 1] - Y[0], dl = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / dl, ny = dx / dl, Lg = AG.light.L, sd = (nx * Lg.x - ny * Lg.y) > 0 ? 1 : -1;
      ctx.strokeStyle = U.rgb(col); ctx.lineWidth = w * 0.62; path(nx * sd * w * 0.12, ny * sd * w * 0.12);
      ctx.strokeStyle = U.rgb(U.mix(col, [255, 255, 230], 0.45), 0.8); ctx.lineWidth = w * 0.2; path(nx * sd * w * 0.26, ny * sd * w * 0.26);
      /* 細い毛（近くで見たとき） */
      if (w > 7) {
        ctx.strokeStyle = 'rgba(240,250,230,0.35)'; ctx.lineWidth = 0.8;
        for (k = 0; k < X.length - 1; k++) {
          var mx = (X[k] + X[k + 1]) * 0.5, my = (Y[k] + Y[k + 1]) * 0.5;
          ctx.beginPath(); ctx.moveTo(mx + nx * w * 0.45, my + ny * w * 0.45); ctx.lineTo(mx + nx * w * 0.75 + dx / dl * w * 0.3, my + ny * w * 0.75 + dy / dl * w * 0.3);
          ctx.moveTo(mx - nx * w * 0.45, my - ny * w * 0.45); ctx.lineTo(mx - nx * w * 0.75 + dx / dl * w * 0.3, my - ny * w * 0.75 + dy / dl * w * 0.3); ctx.stroke();
        }
      }
    } else {
      ctx.strokeStyle = U.rgb(U.mul(col, 0.85)); ctx.lineWidth = w; path(0, 0);
    }
    /* 先端の芽 */
    if (i1 * SEG >= L - 0.01 || i1 === Math.floor(L / SEG) + 1) {
      var tx = X[X.length - 1], ty = Y[Y.length - 1], ex = tx - X[X.length - 2], ey = ty - Y[Y.length - 2], el = Math.sqrt(ex * ex + ey * ey) || 1;
      ctx.fillStyle = U.rgb(U.mix(col, [190, 220, 120], 0.5));
      ctx.beginPath(); ctx.ellipse(tx + ex / el * w * 0.6, ty + ey / el * w * 0.6, w * 1.2, w * 0.55, Math.atan2(ey, ex), 0, TAU); ctx.fill();
    }
  };

  /* ---------- 芽ばえ（下胚軸と子葉） ---------- */
  PP.drawSeedling = function (ctx) {
    var s = cam.s, gm = this.gm, hp = this.hypPts, soil = AG.pot.soilY, i;
    var green = gm.green;
    var col = U.mix([232, 228, 196], U.mix([120, 160, 70], this.C.stem, 0.45), green);
    col = U.mul(col, 0.55 + 0.45 * AG.light.amount);
    var w = Math.max(1.2, 0.3 * s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var X = [], Y = [];
    for (i = 0; i < hp.length; i++) { if (hp[i].y < soil - 0.05) continue; X.push(sx(hp[i].x, hp[i].z)); Y.push(sy(hp[i].y, hp[i].z)); }
    if (X.length >= 2) {
      ctx.strokeStyle = U.rgb(U.mul(col, 0.6)); ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(X[0], Y[0]); for (i = 1; i < X.length; i++) ctx.lineTo(X[i], Y[i]); ctx.stroke();
      ctx.strokeStyle = U.rgb(col); ctx.lineWidth = w * 0.6;
      ctx.beginPath(); ctx.moveTo(X[0] - w * 0.12, Y[0]); for (i = 1; i < X.length; i++) ctx.lineTo(X[i] - w * 0.12, Y[i]); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,240,0.45)'; ctx.lineWidth = w * 0.18;
      ctx.beginPath(); ctx.moveTo(X[0] - w * 0.25, Y[0]); for (i = 1; i < X.length; i++) ctx.lineTo(X[i] - w * 0.25, Y[i]); ctx.stroke();
    }
    var C = this.cotNode;
    if (C.y < soil - 0.1) return;
    this.drawCotyledons(ctx);
  };

  /* 子葉：とじて種の皮の中 → ひらいて緑に */
  PP.drawCotyledons = function (ctx) {
    var gm = this.gm, C = this.cotNode, D = this.cotDir, o = U.easeInOut(gm.open), s = cam.s;
    var LS = AG.leafSpr, set = LS.coty;
    var tilt = this.vines.length ? 0 : 0;
    for (var sd = -1; sd <= 1; sd += 2) {
      var pdC = D, pdO = nrm(sd * 0.95, 0.36, 0.14);
      var pd = nrm(U.lerp(pdC.x, pdO.x, o), U.lerp(pdC.y, pdO.y, o), U.lerp(pdC.z, pdO.z, o));
      var tO = nrm(sd * 1.0, -0.06, 0.3), tC = D;
      var t = nrm(U.lerp(tC.x, tO.x, o), U.lerp(tC.y, tO.y, o), U.lerp(tC.z, tO.z, o));
      var nC = { x: -sd, y: 0, z: 0.1 }, nO = nrm(-sd * 0.1, 0.85, 0.5);
      var n = nrm(U.lerp(nC.x, nO.x, o), U.lerp(nC.y, nO.y, o), U.lerp(nC.z, nO.z, o));
      var dd = U.dot3(n, t); n = nrm(n.x - t.x * dd, n.y - t.y * dd, n.z - t.z * dd);
      var wv = U.cross3(n, t);
      var pl = 0.55 + 0.35 * o, len = this.cotLen * (0.45 + 0.55 * o), fold = 0.3 + 0.7 * o;
      /* 葉柄 */
      var Bx = C.x + pd.x * pl, By = C.y + pd.y * pl, Bz = C.z + pd.z * pl;
      ctx.strokeStyle = U.rgb(U.mul(U.mix([220, 220, 180], [110, 160, 70], gm.green), 0.6 + 0.4 * AG.light.amount)); ctx.lineWidth = Math.max(1, 0.16 * s);
      ctx.beginPath(); ctx.moveTo(sx(C.x, C.z), sy(C.y, C.z)); ctx.lineTo(sx(Bx, Bz), sy(By, Bz)); ctx.stroke();
      if (o < 0.05 && this.coat.on) continue;
      this.blitLeaf(ctx, set, { x: Bx, y: By, z: Bz }, n, t, wv, len, fold, 1 - gm.green, 1);
    }
    /* 種の皮（とじている間） */
    if (this.coat.on) {
      var cx = C.x + D.x * 0.55, cy = C.y + D.y * 0.55, cz = C.z + D.z * 0.55;
      var rot = Math.atan2(-D.y, D.x) + PI / 2;
      drawSeedShape(ctx, sx(cx, cz), sy(cy, cz), 0.32 * s, rot + PI, 0.7, 1, [54, 40, 32]);
    }
  };

  /* 葉の絵を3次元の向きに合わせて貼る（正射影なので平らな葉は正確に写る） */
  PP.blitLeaf = function (ctx, set, B, n, t, w, len, fold, pale, alphaAll) {
    var s = cam.s, dpr = V.dpr, Vw = AG.light.Vw, L = AG.light.L;
    var px = len * s;
    var top = (n.x * Vw.x + n.y * Vw.y + n.z * Vw.z) > 0;
    var ln = n.x * L.x + n.y * L.y + n.z * L.z;
    var sun = AG.light.amount, base, over, oa;
    if (top) { base = 'shade'; if (ln > 0) { over = 'lit'; oa = Math.min(1, ln * 1.25) * sun; } else { over = 'trans'; oa = Math.min(1, -ln * 1.1) * sun * 0.95; } }
    else { base = 'under'; if (ln > 0) { over = 'trans'; oa = Math.min(1, ln) * sun * 0.7; } else { over = null; oa = 0; } }
    var spB = AG.leafSpr.pick(set, base, px), k = spB.k;
    var a = s * len / k;
    var A = a * w.x * fold, Bm = a * (-(w.y * cam.cosT - w.z * cam.sinT)) * fold;
    var Cc = a * t.x, Dd = a * (-(t.y * cam.cosT - t.z * cam.sinT));
    var X = sx(B.x, B.z), Y = sy(B.y, B.z);
    var ox = spB.ox, oy = spB.oy;
    ctx.setTransform(dpr * A, dpr * Bm, dpr * Cc, dpr * Dd, dpr * (X - A * ox - Cc * oy), dpr * (Y - Bm * ox - Dd * oy));
    if (alphaAll < 1) ctx.globalAlpha = alphaAll;
    ctx.drawImage(spB.c, 0, 0);
    if (over && oa > 0.02) {
      var spO = AG.leafSpr.pick(set, over, px);
      ctx.globalAlpha = oa * alphaAll; ctx.drawImage(spO.c, 0, 0);
    }
    if (pale > 0.02) { var spP = AG.leafSpr.pick(set, 'under', px); ctx.globalAlpha = Math.min(1, pale) * 0.85 * alphaAll; ctx.drawImage(spP.c, 0, 0); }
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  /* ---------- 葉の向き ---------- */
  PP.nodeOut = function (nd) {
    var v = nd.vine, rx, rz;
    if (v.helix && nd.s > v.capS - 1) { rx = nd.pos.x - nd.cx; rz = nd.pos.z - nd.cz; var l = Math.sqrt(rx * rx + rz * rz); if (l < 1e-3) { rx = Math.sin(nd.az); rz = Math.cos(nd.az); } else { rx /= l; rz /= l; } }
    else { rx = Math.sin(nd.az); rz = Math.cos(nd.az); }
    var type = this.support ? this.support.type : 'pole', o;
    if (type === 'lantern') o = nrm(rx * 1.0 + nd.side * 0.25, 0, rz * 1.0 + 0.4);
    else if (type === 'fan') o = nrm(rx * 0.25 + nd.side * 0.85, 0, rz * 0.25 + 0.6);
    else o = nrm(rx * 0.4 + nd.side * 0.9, 0, rz * 0.4 + 0.55);
    return o;
  };

  PP.leafFrame = function (nd) {
    var fr = nd.fr || (nd.fr = {}), o = this.nodeOut(nd), st = this.stress, Ls = AG.light.L, t = this.time;
    nd.out = o;
    var gL = nd.leafG, grow = U.easeOut(gL);
    var wind = (AG.wind || 0) * 0.5 + 0.12;
    var sw = Math.sin(t * 1.6 + nd.swayPh) * 0.06 * wind + Math.sin(t * 2.7 + nd.swayPh * 2) * 0.03 * wind;
    var pd = nrm(o.x * 0.8 + sw, 0.55 - st * 0.75, o.z * 0.8);
    var plen = nd.blade * 0.55 * (0.3 + 0.7 * grow);
    var A = nd.pos;
    var B = { x: A.x + pd.x * plen, y: A.y + pd.y * plen, z: A.z + pd.z * plen };
    var n = nrm(o.x * 0.3 + Ls.x * 0.35 + sw * 2 + nd.tw * 0.3, 0.5 + Ls.y * 0.3, 0.6 + o.z * 0.3 + Ls.z * 0.3);
    if (st > 0) n = nrm(n.x * (1 - st * 0.6) + o.x * st * 0.7, n.y * (1 - st * 0.8), n.z * (1 - st * 0.6) + o.z * st * 0.7);
    /* わかい葉は上向きにたたまれている */
    var t0 = nrm(o.x * 0.75, -0.7 - st * 1.6 + (1 - grow) * 1.4, o.z * 0.75);
    var dd = U.dot3(t0, n);
    var tt = nrm(t0.x - n.x * dd, t0.y - n.y * dd, t0.z - n.z * dd);
    var w = U.cross3(n, tt); U.norm3(w);
    fr.A = A; fr.B = B; fr.n = n; fr.t = tt; fr.w = w;
    fr.len = nd.blade * (0.22 + 0.78 * grow);
    fr.fold = (0.25 + 0.75 * U.sstep(0.1, 0.65, gL)) * (1 - st * 0.4);
    var cx = B.x + tt.x * fr.len * 0.45, cy = B.y + tt.y * fr.len * 0.45, cz = B.z + tt.z * fr.len * 0.45;
    fr.d = cam.depth(cy, cz);
    fr.cx = cx; fr.cy = cy; fr.cz = cz;
    return fr;
  };

  PP.drawLeaf = function (ctx, nd) {
    var fr = nd.fr, s = cam.s, A = fr.A, B = fr.B;
    var lit = 0.55 + 0.45 * AG.light.amount;
    ctx.strokeStyle = U.rgb(U.mul([96, 140, 62], lit)); ctx.lineWidth = Math.max(1, 0.2 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx(A.x, A.z), sy(A.y, A.z));
    var mx = (A.x + B.x) * 0.5 + fr.n.x * 0.4, my = (A.y + B.y) * 0.5 + 0.5, mz = (A.z + B.z) * 0.5;
    ctx.quadraticCurveTo(sx(mx, mz), sy(my, mz), sx(B.x, B.z), sy(B.y, B.z)); ctx.stroke();
    var set = AG.leafSpr.sets[nd.set];
    this.blitLeaf(ctx, set, B, fr.n, fr.t, fr.w, fr.len, fr.fold, (1 - nd.leafG) * 0.45, 1);
    /* 水やりのあとの水玉 */
    if (nd.drops > 0.02 && fr.len * s > 64) {
      var k, rnd = nd.k * 13.1;
      for (k = 0; k < 3; k++) {
        var u = (U.hash(rnd + k) - 0.5) * 0.5, v = 0.25 + U.hash(rnd + k * 3.3) * 0.5;
        var px = B.x + fr.w.x * u * fr.len * fr.fold + fr.t.x * v * fr.len, py = B.y + fr.w.y * u * fr.len * fr.fold + fr.t.y * v * fr.len, pz = B.z + fr.w.z * u * fr.len * fr.fold + fr.t.z * v * fr.len;
        var X = sx(px, pz), Y = sy(py, pz), r = Math.max(1.5, 0.22 * s * (0.6 + U.hash(rnd + k * 7) * 0.6));
        ctx.globalAlpha = Math.min(1, nd.drops);
        /* 水のつぶ：葉の色がすけて、下に小さな影、上に光の点 */
        ctx.fillStyle = 'rgba(20,44,18,0.22)'; ctx.beginPath(); ctx.arc(X + r * 0.2, Y + r * 0.25, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(190,226,190,0.2)'; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(235,255,235,0.3)'; ctx.beginPath(); ctx.arc(X + r * 0.25, Y + r * 0.35, r * 0.45, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(X - r * 0.35, Y - r * 0.38, r * 0.22, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  };

  /* ---------- 花 ---------- */
  PP.flowerFrame = function (f) {
    var nd = f.node, o = nd.out || this.nodeOut(nd), A = nd.pos;
    var pf = nrm(o.x * 0.72, 0.58, o.z * 0.72 + 0.42);
    var lp = 4.0 * (0.35 + 0.65 * Math.min(1, f.b * 1.3));
    if (f.state === 'pod' || f.state === 'split') lp = 4.0;
    f.base.x = A.x + pf.x * lp; f.base.y = A.y + pf.y * lp; f.base.z = A.z + pf.z * lp;
    f.ped = pf; f.pedL = lp;
    var ab = nrm(o.x * 0.3, 0.95, o.z * 0.3 + 0.12);
    var ao = nrm(o.x * 0.5 + f.ph * 0.02 - 0.06, 0.32 + U.hash(f.seed) * 0.2, 0.8 + o.z * 0.2);
    var aw = nrm(ao.x * 0.5 + o.x * 0.2, -0.75, ao.z * 0.5);
    var ap = nrm(o.x * 0.35, 0.75, o.z * 0.35 + 0.3);
    var ax;
    switch (f.state) {
      case 'opening': var k = U.smooth(f.t * 1.3); ax = nrm(U.lerp(ab.x, ao.x, k), U.lerp(ab.y, ao.y, k), U.lerp(ab.z, ao.z, k)); break;
      case 'open': ax = ao; break;
      case 'wilting': var kw = U.smooth(f.w); ax = nrm(U.lerp(ao.x, aw.x, kw), U.lerp(ao.y, aw.y, kw), U.lerp(ao.z, aw.z, kw)); break;
      case 'wilted': ax = aw; break;
      case 'pod': case 'split': ax = ap; break;
      default: ax = ab;
    }
    /* 触ったときのゆれ */
    if (f.tapT > 0) { var wob = Math.sin(f.tapT * 18) * f.tapT * 0.25; ax = nrm(ax.x + wob, ax.y, ax.z); }
    f.axis = ax;
    f.d = cam.depth(f.base.y, f.base.z);
  };

  var renderBudget = 0;
  AG.resetFlowerBudget = function (n) { renderBudget = n; };

  PP.flowerSprite = function (f) {
    var dpr = V.dpr, kWant = cam.s * dpr;
    var kq = Math.pow(1.3, Math.round(Math.log(kWant) / Math.log(1.3)));
    var anim = f.state === 'opening' || f.state === 'wilting';
    var key = f.state === 'opening' ? 'o' + Math.round(f.t * 40) : f.state === 'wilting' ? 'w' + Math.round(f.w * 30) :
      f.state + '|' + Math.round(f.b * 20) + '|' + Math.round(f.e * 10) + '|' + (f.state === 'wilted' ? 1 : 0);
    var ax = f.axis, axk = Math.round(ax.x * 25) + ',' + Math.round(ax.y * 25) + ',' + Math.round(ax.z * 25);
    key += '|' + axk + '|' + kq.toFixed(2);
    if (f.key !== key && (renderBudget > 0 || !f.spr)) {
      renderBudget--;
      var st = { t: f.t, w: f.w, e: f.e, b: f.b, C: this.C, variety: f.variety, seed: f.seed, R: f.R, ph: f.ph };
      if (f.state === 'wilted') { st.w = 1; st.t = 1; }
      var NU = anim ? 40 : (kq / dpr > 14 ? 60 : 44);
      f.spr = AG.flowerMesh.render(st, ax, kq, NU, f.spr ? f.spr.c : null);
      f.key = key;
    }
    return f.spr;
  };

  PP.drawFlower = function (ctx, f) {
    var s = cam.s, dpr = V.dpr, nd = f.node, A = nd.pos, lit = 0.55 + 0.45 * AG.light.amount;
    /* 花の柄 */
    var bx = sx(f.base.x, f.base.z), by = sy(f.base.y, f.base.z);
    ctx.strokeStyle = U.rgb(U.mul([100, 146, 64], lit)); ctx.lineWidth = Math.max(1, 0.16 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx(A.x, A.z), sy(A.y, A.z));
    var mx = (A.x + f.base.x) * 0.5, my = (A.y + f.base.y) * 0.5 + 0.4, mz = (A.z + f.base.z) * 0.5;
    ctx.quadraticCurveTo(sx(mx, mz), sy(my, mz), bx, by); ctx.stroke();
    f.sx = bx; f.sy = by;
    if (f.state === 'pod' || f.state === 'split' || f.state === 'empty') { this.drawPod(ctx, f, bx, by); return; }
    var sp = this.flowerSprite(f);
    if (!sp) return;
    var sc = s * dpr / sp.k;
    ctx.setTransform(dpr * sc / dpr * 1, 0, 0, sc, 0, 0);
    ctx.setTransform(sc, 0, 0, sc, dpr * bx - sp.ox * sc, dpr * by - sp.oy * sc);
    if (lit < 0.99) {
      ctx.drawImage(sp.c, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else {
      ctx.drawImage(sp.c, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    /* 見た目の大きさ（タップ判定用） */
    var ax = f.axis, cz = 4.2 * (f.state === 'open' ? 1 : 0.6);
    f.cx = sx(f.base.x + ax.x * cz, f.base.z + ax.z * cz); f.cy = sy(f.base.y + ax.y * cz, f.base.z + ax.z * cz);
    f.scr = (f.state === 'open' || f.state === 'opening' ? f.R : 1.8) * s;
  };

  /* 実：緑の玉 → 茶色く乾く → はじけて種 */
  PP.drawPod = function (ctx, f, bx, by) {
    var s = cam.s, ax = f.axis, p = Math.max(0.25, f.pod), dry = f.dry, lit = 0.55 + 0.45 * AG.light.amount;
    var r = 0.62 * p * s;
    var cx = bx + ax.x * 0.7 * s, cy = by - (ax.y * cam.cosT - ax.z * cam.sinT) * 0.7 * s;
    f.cx = cx; f.cy = cy; f.scr = Math.max(r * 2.2, 14);
    /* がく */
    var sepC = U.mul(U.mix([90, 140, 60], [150, 120, 74], dry), lit);
    ctx.strokeStyle = U.rgb(sepC); ctx.lineCap = 'round';
    for (var i = 0; i < 5; i++) {
      var a = i / 5 * TAU + f.ph, ex = Math.cos(a) * 1.3, ey = Math.sin(a) * 0.5 - 0.9;
      ctx.lineWidth = Math.max(1, 0.18 * s);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + ex * s * 0.5, by + ey * s * 0.2, bx + ex * s * 0.9, by + (ey + 0.8) * s * 0.9); ctx.stroke();
    }
    var col = U.mul(U.mix([118, 170, 78], [170, 128, 72], dry), lit);
    if (f.state === 'split') {
      /* 3つに割れて、黒い種がのぞく */
      var sp = f.split;
      for (var k = 0; k < 3; k++) {
        var aa = k / 3 * TAU - PI / 2 + f.ph * 0.1, ox = Math.cos(aa) * r * 0.5 * sp, oy = Math.sin(aa) * r * 0.5 * sp;
        ctx.fillStyle = U.rgb(U.mul(col, 0.9));
        ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r * 0.7, r * 0.45, aa, 0, TAU); ctx.fill();
      }
      if (sp < 0.6) { ctx.fillStyle = 'rgb(40,30,24)'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.5 * (1 - sp), 0, TAU); ctx.fill(); }
      return;
    }
    var gr = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    gr.addColorStop(0, U.rgb(U.mix(col, [255, 255, 230], 0.45))); gr.addColorStop(0.6, U.rgb(col)); gr.addColorStop(1, U.rgb(U.mul(col, 0.6)));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    /* 乾くとすじが見える */
    if (dry > 0.3) {
      ctx.strokeStyle = 'rgba(90,60,30,' + (0.6 * dry).toFixed(2) + ')'; ctx.lineWidth = Math.max(1, 0.05 * s);
      for (var j = 0; j < 3; j++) { var b = j / 3 * PI + 0.3; ctx.beginPath(); ctx.ellipse(cx, cy, r * Math.abs(Math.cos(b)), r, 0, -PI / 2, PI / 2, j % 2 === 0); ctx.stroke(); }
    }
    /* めしべのなごり */
    ctx.strokeStyle = U.rgb(U.mul([150, 130, 90], lit)); ctx.lineWidth = Math.max(1, 0.06 * s);
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + ax.x * r * 0.6, cy - r * 1.6); ctx.stroke();
  };

  PP.drawFallen = function (ctx, f) {
    var c = f.fall, s = cam.s, dpr = V.dpr;
    if (!f.spr) return;
    var X = sx(c.x, c.z), Y = sy(c.y, c.z);
    var a = Math.min(1, (26 - c.t) / 4);
    var sp = f.spr, sc = s * dpr / sp.k;
    ctx.globalAlpha = a;
    ctx.setTransform(sc * Math.cos(c.rot), sc * Math.sin(c.rot), -sc * Math.sin(c.rot), sc * Math.cos(c.rot), dpr * X, dpr * Y);
    ctx.drawImage(sp.c, -sp.ox, -sp.oy);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
  };
})(window);
