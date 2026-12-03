/* さくら まんかい — おかの景色: 苗木 (案1)・花だんと花畑 (案4)・地面のかざり・光の演出
   苗木と花だんは段階が変わったときだけ小さな画像に描きなおし、毎フレームは貼るだけ。 */
(function () {
  'use strict';
  var S = window.SAKURA, clamp = S.clamp, lerp = S.lerp, smooth = S.smooth;
  var H = S.Hill = { saps: [], fx: [], beds: null };
  var SQ = 0.42;

  /* ================= 野の花のスプライト ================= */
  var LEAF = [[92, 150, 60], [118, 172, 70], [70, 124, 50]];
  function leaf(c, x, y, len, wid, ang, col) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = S.rgb(col); c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(len * 0.5, -wid, len, 0); c.quadraticCurveTo(len * 0.5, wid, 0, 0); c.fill();
    c.strokeStyle = 'rgba(40,80,30,0.35)'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.9, 0); c.stroke();
    c.restore();
  }
  function stem(c, x0, y0, x1, y1, w, col) {
    c.strokeStyle = S.rgb(col || [88, 140, 58]); c.lineWidth = w || 0.7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + (x1 - x0) * 0.4, (y0 + y1) / 2, x1, y1); c.stroke();
  }
  function dot(c, x, y, r, col, a) { c.fillStyle = S.rgb(col, a === undefined ? 1 : a); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }
  /* 種類 sp (0 たんぽぽ 1 れんげ 2 すみれ 3 なのはな 4 しろつめくさ), 段階 st (0 芽 1 つぼみ 2 咲く)。原点=根元 */
  function drawPlant(c, sp, st, r) {
    var i, a;
    if (st === 0) {
      for (i = 0; i < 3; i++) leaf(c, r.range(-1, 1), 0, r.range(3.2, 5), r.range(1.0, 1.6), -1.57 + (i - 1) * 0.75 + r.range(-0.2, 0.2), LEAF[i % 2 ? 1 : 0]);
      return;
    }
    /* 葉 */
    if (sp === 0) { for (i = 0; i < 5; i++) leaf(c, 0, 0, r.range(5, 7.5), 1.1, 3.14 + i * 0.78 + r.range(-0.2, 0.2), LEAF[i % 3]); }
    else if (sp === 4) { for (i = 0; i < 2; i++) { var lx = (i ? 2.6 : -2.4), ly = -2.2; stem(c, 0, 0, lx, ly, 0.5); for (var t = 0; t < 3; t++) dot(c, lx + Math.cos(t * 2.09 - 1.57) * 1.1, ly + Math.sin(t * 2.09 - 1.57) * 1.0, 0.95, LEAF[t === 0 ? 1 : 0]); } }
    else if (sp === 2) { for (i = 0; i < 3; i++) { var hx = (i - 1) * 2.4, hy = -1.4; c.fillStyle = S.rgb(LEAF[i % 2 ? 2 : 0]); c.beginPath(); c.moveTo(hx, hy + 1.6); c.bezierCurveTo(hx - 2.6, hy - 0.4, hx - 1.2, hy - 2.6, hx, hy - 1.2); c.bezierCurveTo(hx + 1.2, hy - 2.6, hx + 2.6, hy - 0.4, hx, hy + 1.6); c.fill(); } }
    else { for (i = 0; i < 4; i++) leaf(c, 0, -i * 0.6, r.range(3.5, 5.5), 1.2, -1.57 + (i % 2 ? 1 : -1) * r.range(0.6, 1.1), LEAF[i % 3]); }
    var hgt = sp === 3 ? 15 : sp === 0 ? 9 : sp === 2 ? 6 : 7, tx = r.range(-1.5, 1.5), ty = -hgt;
    stem(c, 0, 0, tx, ty, sp === 3 ? 0.9 : 0.6);
    if (st === 1) {
      if (sp === 0) { c.fillStyle = 'rgb(110,160,60)'; c.beginPath(); c.ellipse(tx, ty, 1.3, 2.2, 0, 0, 6.2832); c.fill(); dot(c, tx, ty - 1.6, 0.8, [246, 214, 60]); }
      else if (sp === 1) { for (i = 0; i < 4; i++) dot(c, tx + Math.cos(i * 1.57) * 0.9, ty + Math.sin(i * 1.57) * 0.6, 0.8, [200, 110, 170]); }
      else if (sp === 2) { c.fillStyle = 'rgb(120,80,170)'; c.beginPath(); c.ellipse(tx + 0.8, ty + 0.6, 1.1, 1.8, 0.5, 0, 6.2832); c.fill(); }
      else if (sp === 3) { for (i = 0; i < 7; i++) dot(c, tx + r.range(-2, 2), ty + r.range(-2, 1), 0.75, i % 2 ? [190, 206, 80] : [226, 220, 90]); }
      else { dot(c, tx, ty, 1.5, [222, 232, 200]); dot(c, tx - 0.4, ty - 0.4, 0.6, [255, 255, 255]); }
      return;
    }
    /* 花 */
    if (sp === 0) {
      c.save(); c.translate(tx, ty); c.scale(1, 0.82);
      for (i = 0; i < 18; i++) { a = i / 18 * 6.2832; c.fillStyle = i % 2 ? 'rgb(250,206,40)' : 'rgb(255,222,70)'; c.save(); c.rotate(a); c.beginPath(); c.ellipse(2.1, 0, 1.5, 0.42, 0, 0, 6.2832); c.fill(); c.restore(); }
      dot(c, 0, 0, 1.3, [236, 170, 24]); dot(c, -0.4, -0.4, 0.5, [255, 236, 120]);
      c.restore();
    } else if (sp === 1) {
      for (i = 0; i < 8; i++) { a = i / 8 * 6.2832; c.fillStyle = i % 2 ? 'rgb(206,96,170)' : 'rgb(224,124,190)'; c.beginPath(); c.ellipse(tx + Math.cos(a) * 1.6, ty + Math.sin(a) * 1.1, 1.0, 0.65, a, 0, 6.2832); c.fill(); }
      dot(c, tx, ty, 0.8, [250, 230, 244]);
    } else if (sp === 2) {
      var P5 = [[-1.2, -1.6, 1.0, 1.5, -0.4], [1.2, -1.6, 1.0, 1.5, 0.4], [-1.8, 0, 0.9, 1.3, -1.2], [1.8, 0, 0.9, 1.3, 1.2], [0, 1.4, 1.2, 1.6, 0]];
      for (i = 0; i < 5; i++) { var q = P5[i]; c.fillStyle = i < 2 ? 'rgb(118,74,178)' : 'rgb(140,96,198)'; c.beginPath(); c.ellipse(tx + q[0], ty + q[1], q[2], q[3], q[4], 0, 6.2832); c.fill(); }
      dot(c, tx, ty + 0.5, 0.65, [250, 248, 240]); dot(c, tx, ty + 0.4, 0.3, [240, 200, 60]);
    } else if (sp === 3) {
      for (i = 0; i < 9; i++) {
        var fx = tx + r.range(-2.8, 2.8), fy = ty + r.range(-2.6, 1.2);
        for (var p = 0; p < 4; p++) dot(c, fx + Math.cos(p * 1.57 + 0.4) * 0.75, fy + Math.sin(p * 1.57 + 0.4) * 0.75, 0.68, p % 2 ? [252, 220, 40] : [255, 234, 90]);
      }
      for (i = 0; i < 3; i++) dot(c, tx + r.range(-1.5, 1.5), ty - 3 + r.range(-0.6, 0.6), 0.6, [196, 210, 80]);
    } else {
      for (i = 0; i < 22; i++) { a = r.range(0, 6.2832); var rr = Math.sqrt(r()) * 2.2; dot(c, tx + Math.cos(a) * rr, ty + Math.sin(a) * rr * 0.9, 0.62, i % 5 === 0 ? [240, 214, 220] : [252, 252, 246]); }
      dot(c, tx - 0.6, ty - 0.7, 0.7, [255, 255, 255]);
    }
  }
  var SPC = null;
  function sprites(k) {
    if (SPC && SPC.k === k) return SPC;
    SPC = { k: k, img: [] };
    for (var sp = 0; sp < 5; sp++) {
      var row = [];
      for (var st = 0; st < 3; st++) {
        var vs = [];
        for (var v = 0; v < 3; v++) {
          var w = 18, h = 22, c = S.makeCanvas(w * k, h * k), x = c.getContext('2d');
          x.setTransform(k, 0, 0, k, w / 2 * k, (h - 3) * k);
          drawPlant(x, sp, st, S.makeRng(sp * 97 + st * 13 + v * 7 + 1));
          vs.push(c);
        }
        row.push(vs);
      }
      SPC.img.push(row);
    }
    return SPC;
  }

  /* ================= 苗木 ================= */
  function sapScale(y) { var A = S.World.anchor, hz = A.gy + 600, ty = A.gy + 748; return 0.5 + 0.5 * clamp((y - hz) / (ty - hz), 0, 1); }
  /* 枝ぶりをつくる (原点=根元, 上がマイナス) */
  function sapBranches(r, s, big) {
    var segs = [], tips = [];
    function br(x, y, a, len, w, d) {
      var x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      segs.push([x, y, x2, y2, w]);
      if (d === 0) { tips.push([x2, y2]); return; }
      var n = d >= 3 ? 2 : 2 + (r() < 0.45 ? 1 : 0);
      for (var i = 0; i < n; i++) {
        var na = a + (i - (n - 1) / 2) * r.range(0.42, 0.62) + r.range(-0.12, 0.12);
        na = na * 0.88 + (-1.5708) * 0.12;
        br(x2, y2, na, len * r.range(0.66, 0.8), w * 0.66, d - 1);
      }
      if (d <= 2) tips.push([x + (x2 - x) * 0.6, y + (y2 - y) * 0.6]);
    }
    if (big) { br(0, 0, -1.5708 + r.range(-0.08, 0.08), 44 * s, 4.6 * s, 4); }
    else { br(0, 0, -1.5708 + r.range(-0.1, 0.1), 26 * s, 1.8 * s, 2); }
    return { segs: segs, tips: tips };
  }
  function drawSegs(c, segs, col) {
    c.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < segs.length; i++) {
        var g = segs[i];
        c.strokeStyle = pass ? 'rgba(140,112,100,0.55)' : S.rgb(col || [58, 40, 42]);
        c.lineWidth = pass ? Math.max(0.4, g[4] * 0.35) : Math.max(0.6, g[4]);
        c.beginPath(); c.moveTo(g[0] - (pass ? g[4] * 0.2 : 0), g[1]); c.lineTo(g[2] - (pass ? g[4] * 0.2 : 0), g[3]); c.stroke();
      }
    }
  }
  function soil(c, s, wide) {
    var g = c.createRadialGradient(0, 1, 0, 0, 1, 14 * s * wide);
    g.addColorStop(0, 'rgba(84,62,44,0.75)'); g.addColorStop(0.6, 'rgba(96,74,50,0.35)'); g.addColorStop(1, 'rgba(96,74,50,0)');
    c.fillStyle = g; c.save(); c.scale(1, 0.32); c.beginPath(); c.arc(0, 3, 14 * s * wide, 0, 6.2832); c.restore(); c.fill();
  }
  /* 苗木の絵 (段階・咲いたか)。返り値 {c, w, h, ox, oy} : ox,oy = 根元の位置 */
  function bakeSap(sap, stage, bloom, k) {
    var s = sap.sc * (stage <= 1 ? 1.55 : 1), r = S.makeRng(sap.d.sd * 7919 + 3), w, h;   /* 芽・ふたばは 遠くからでも見えるよう大きめ */
    if (stage <= 1) { w = 40 * s; h = 34 * s; } else if (stage === 2) { w = 70 * s; h = 74 * s; } else { w = 150 * s; h = 150 * s; }
    var cv = S.makeCanvas(w * k, h * k), c = cv.getContext('2d'), ox = w / 2, oy = h - 6 * s;
    c.setTransform(k, 0, 0, k, ox * k, oy * k);
    if (stage < 0) {
      soil(c, s, 0.8);
      c.fillStyle = 'rgb(122,90,60)'; c.beginPath(); c.ellipse(0, -0.6 * s, 5 * s, 2.4 * s, 0, 3.1416, 6.2832); c.fill();
      dot(c, 0.8 * s, -1.4 * s, 1.4 * s, [168, 108, 70]); dot(c, 0.4 * s, -1.9 * s, 0.5 * s, [236, 200, 160]);
    } else if (stage === 0) {
      soil(c, s, 0.9);
      c.strokeStyle = 'rgb(104,160,64)'; c.lineWidth = 1.3 * s; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-1 * s, -5 * s, 1.5 * s, -8 * s); c.stroke();
      leaf(c, 1.5 * s, -8 * s, 4.5 * s, 1.8 * s, -0.5, [134, 190, 76]);
      leaf(c, 1.5 * s, -8 * s, 3.4 * s, 1.4 * s, -2.4, [116, 176, 70]);
    } else if (stage === 1) {
      soil(c, s, 1);
      c.strokeStyle = 'rgb(110,150,64)'; c.lineWidth = 1.5 * s; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.6 * s, -7 * s, 0, -14 * s); c.stroke();
      for (var q = -1; q <= 1; q += 2) {
        c.save(); c.translate(0, -14 * s); c.rotate(q * 0.95 - 1.5708 * 0 + (q < 0 ? 3.1416 : 0));
        c.fillStyle = q < 0 ? 'rgb(120,182,72)' : 'rgb(136,196,82)';
        c.beginPath(); c.ellipse(4.6 * s, 0, 4.8 * s, 2.9 * s, 0, 0, 6.2832); c.fill();
        c.strokeStyle = 'rgba(60,110,40,0.4)'; c.lineWidth = 0.4 * s; c.beginPath(); c.moveTo(0.5 * s, 0); c.lineTo(8 * s, 0); c.stroke();
        c.restore();
      }
      dot(c, 0, -15 * s, 1.1 * s, [160, 206, 100]);
    } else {
      soil(c, s, stage === 2 ? 1.3 : 2.4);
      var B = sapBranches(r, s, stage === 3), i;
      if (stage === 2) {
        drawSegs(c, B.segs, [70, 52, 46]);
        for (i = 0; i < B.tips.length; i++) {
          var tp = B.tips[i];
          for (var j = 0; j < 3; j++) leaf(c, tp[0], tp[1], r.range(4.5, 6.5) * s, 2.2 * s, r.range(0, 6.28), LEAF[j % 3]);
        }
      } else {
        drawSegs(c, B.segs);
        if (!bloom) {
          for (i = 0; i < B.tips.length; i++) for (var b2 = 0; b2 < 3; b2++) dot(c, B.tips[i][0] + r.range(-2.5, 2.5) * s, B.tips[i][1] + r.range(-2.5, 2.5) * s, 1.0 * s, r() < 0.5 ? [176, 60, 98] : [150, 50, 84]);
        } else {
          var cols = sap.d.cols, n = 0;
          /* 樹冠のかたまり: 先端のまわりに房を */
          var pts = B.tips.slice();
          pts.sort(function (a, b) { return a[1] - b[1]; });
          for (i = 0; i < pts.length; i++) {
            var px = pts[i][0], py = pts[i][1];
            var nf = 5 + r.int(4);
            for (var f = 0; f < nf; f++) {
              var col = cols[(n++) % cols.length], PI = S.PALS[col];
              var a = r.range(0, 6.2832), rr = Math.sqrt(r()) * 6.5 * s;
              var fx = px + Math.cos(a) * rr, fy = py + Math.sin(a) * rr * 0.85;
              var lit = 0.9 + 0.18 * clamp((-fy - 60 * s) / (60 * s), -1, 1) + 0.08 * clamp(-fx / (40 * s), -1, 1);
              var kv = S.v3norm([r.range(-0.5, 0.5), r.range(-0.4, 0.5), r.range(0.4, 1)]);
              (PI.yae ? S.drawFlowerYae : S.drawFlower)(c, fx, fy, r.range(2.4, 3.1) * s * (PI.yae ? 1.12 : 1), S.basisFromAxis(kv, r.range(0, 6.28)), 1, S.makeFlowerSpec(r), { detail: 0, level: lit, pal: PI.tree, calyx: false });
            }
          }
        }
      }
    }
    return { c: cv, w: w, h: h, ox: ox, oy: oy };
  }
  function sapEntry(d) {
    var p = S.World.slotPos(d.slot), e = { d: d, x: p[0], y: p[1], sc: sapScale(p[1]), stage: S.World.sapStage(d), img: null, img2: null, bloom: 0, bloomT: 0, sched: false, grow: null, ang: 0, av: 0, warm: 0, hint: 0 };
    e.sc *= 0.94 + ((d.sd * 37) % 13) / 100;
    return e;
  }
  function bakeEntry(e, k) {
    if (e.img) { e.img.c.width = 0; e.img.c.height = 0; }
    if (e.img2) { e.img2.c.width = 0; e.img2.c.height = 0; }
    e.img = bakeSap(e, e.stage, false, k);
    e.img2 = e.stage === 3 ? bakeSap(e, 3, true, k) : null;
  }

  /* ================= 花だん・花畑・かざり (1枚の地面の画像) ================= */
  function bakeBeds() {
    var V = H.V, k = V.k, A = S.World.anchor, top = A.gy + 600, h = V.VH - top, d = S.World.data;
    if (!H.beds || H.beds.width !== Math.ceil(V.VW * k) || H.beds.height !== Math.ceil(h * k)) {
      if (H.beds) { H.beds.width = 0; H.beds.height = 0; }
      H.beds = S.makeCanvas(V.VW * k, h * k);
    }
    H.bedsTop = top; H.bedsH = h;
    var c = H.beds.getContext('2d'), sp = sprites(k), i, j, r = S.makeRng(d.seed + 55);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, H.beds.width, H.beds.height);
    c.setTransform(k, 0, 0, k, 0, -top * k);
    var items = [];
    function put(x, y, s, st, scale) { items.push([x, y, s, st, scale]); }
    /* 花畑 (種がとんで咲いた野の花) */
    var M = S.World.meadow();
    for (i = 0; i < M.length; i++) {
      var den = M[i] & 3; if (!den) continue;
      var spc = M[i] >> 2, cx = (i % S.World.MC) * 50 - 700, cy = Math.floor(i / S.World.MC) * 28 + 612;
      var rr = S.makeRng(i * 977 + 13);
      for (j = 0; j < den * 3; j++) { var p = S.World.toScreen(cx + rr.range(0, 50), cy + rr.range(0, 28)); if (p[1] < A.gy + 606) continue; put(p[0], p[1], spc, 2, 1); }
    }
    /* 花だん */
    for (i = 0; i < d.beds.length; i++) {
      var b = d.beds[i], st = S.World.bedStage(b); if (st < 0) continue;
      var spread = 1;
      if (st === 2) spread = 1 + 0.07 * Math.min(5, S.World.today - (b.day + 3));
      var m2 = { type: b.type, x: 0, y: 0, s: b.s, rot: b.rot, pts: b.pts ? b.pts.map(function (q) { return [q[0] - b.x, q[1] - b.y]; }) : null };
      var pts = S.shapePoints(m2, b.type === 'mound' ? 8 : 9), rb = S.makeRng(b.sd * 31 + 7);
      for (j = 0; j < pts.length; j++) {
        var pp = S.World.toScreen(b.x + pts[j][0] * spread, b.y + (b.type === 'mound' ? pts[j][1] + b.s * 0.5 * (1 - pts[j][2] * pts[j][2]) : pts[j][1]) * spread);
        put(pp[0] + rb.range(-2, 2), pp[1] + rb.range(-1, 1), S.TYPE_SPECIES[b.type], st, 1);
      }
    }
    items.sort(function (a, b) { return a[1] - b[1]; });
    for (i = 0; i < items.length; i++) {
      var it = items[i], dep = clamp((it[1] - (A.gy + 600)) / 234, 0, 1), sc = (0.5 + 0.7 * dep) * it[4];
      var img = sp.img[it[2]][it[3]][(i * 7) % 3];
      c.drawImage(img, it[0] - 9 * sc, it[1] - 19 * sc, 18 * sc, 22 * sc);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    /* かざり (花かご): 落ちた花びらに うもれないよう、べつの層で上にかさねる */
    if (H.deco) { H.deco.width = 0; H.deco.height = 0; H.deco = null; }
    if (S.World.shownCrafts >= 1) {
      H.deco = S.makeCanvas(V.VW * k, h * k);
      var dc = H.deco.getContext('2d');
      dc.setTransform(k, 0, 0, k, 0, -top * k);
      drawCrown(dc, S.World.toScreen(-150, 786), r);
      if (S.World.shownCrafts >= 4) drawBlanket(dc, S.World.toScreen(196, 800), r);
    }
  }
  H.bakeBeds = bakeBeds;
  /* 花かんむり: 草の上にそっと置かれた輪 */
  function drawCrown(c, p, r) {
    var x = p[0], y = p[1], rx = 26, ry = 10, i;
    c.fillStyle = 'rgba(40,60,30,0.25)'; c.beginPath(); c.ellipse(x + 2, y + 3, rx + 4, ry + 3, 0, 0, 6.2832); c.fill();
    for (i = 0; i < 34; i++) {
      var a = i / 34 * 6.2832, fx = x + Math.cos(a) * rx, fy = y + Math.sin(a) * ry;
      if (i % 3 === 0) leaf(c, fx, fy, 6, 2.2, a + 1.3, LEAF[i % 2]);
    }
    for (i = 0; i < 22; i++) {
      var b = i / 22 * 6.2832 + 0.1, fx2 = x + Math.cos(b) * rx, fy2 = y + Math.sin(b) * ry;
      var col = i % 3 === 0 ? [255, 246, 248] : i % 3 === 1 ? [248, 176, 204] : [236, 130, 176];
      for (var q = 0; q < 5; q++) dot(c, fx2 + Math.cos(q * 1.2566 + i) * 1.9, fy2 + Math.sin(q * 1.2566 + i) * 1.3, 1.5, col);
      dot(c, fx2, fy2, 0.8, [246, 200, 80]);
    }
  }
  /* 花びらのしきもの: ピンクと白のこうし。上に花びら */
  function drawBlanket(c, p, r) {
    var x = p[0], y = p[1], w = 140, d = 46, sk = 26, i, j;
    function pt(u, v) { return [x - w / 2 + u * w + (1 - v) * sk * 0.5 - sk * 0.25, y - d / 2 + v * d]; }
    c.fillStyle = 'rgba(40,60,30,0.28)'; c.beginPath();
    var a = pt(0, 0), b = pt(1, 0), cc = pt(1, 1), e = pt(0, 1);
    c.moveTo(a[0] + 3, a[1] + 4); c.lineTo(b[0] + 3, b[1] + 4); c.lineTo(cc[0] + 3, cc[1] + 4); c.lineTo(e[0] + 3, e[1] + 4); c.closePath(); c.fill();
    for (i = 0; i < 7; i++) for (j = 0; j < 4; j++) {
      var p0 = pt(i / 7, j / 4), p1 = pt((i + 1) / 7, j / 4), p2 = pt((i + 1) / 7, (j + 1) / 4), p3 = pt(i / 7, (j + 1) / 4);
      c.fillStyle = (i + j) % 2 ? 'rgb(252,236,242)' : 'rgb(244,170,198)';
      c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.lineTo(p3[0], p3[1]); c.closePath(); c.fill();
    }
    c.strokeStyle = 'rgba(200,120,150,0.5)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(cc[0], cc[1]); c.lineTo(e[0], e[1]); c.closePath(); c.stroke();
    for (i = 0; i < 26; i++) {
      var q = pt(r(), r()); c.save(); c.translate(q[0], q[1]); c.rotate(r.range(0, 6.28)); c.scale(1, 0.5);
      c.fillStyle = r() < 0.5 ? 'rgba(255,250,252,0.95)' : 'rgba(250,196,216,0.95)'; c.beginPath(); c.ellipse(0, 0, 2.6, 1.6, 0, 0, 6.2832); c.fill(); c.restore();
    }
  }
  /* くびかざり (目の前の枝にかける) */
  S.fgDeco = function (ctx, FG) {
    var d = S.World.data; if (!d || S.World.shownCrafts < 2 || !FG.main) return;
    if (!H.lei || H.leiK !== H.V.k) H.lei = bakeLei(FG);
    var L = H.lei;
    ctx.drawImage(L.c, L.x, L.y, L.w, L.h);
  };
  function bakeLei(FG) {
    var k = H.V.k, m = FG.main, a = m[15], b = m[27], x0 = Math.min(a.x, b.x) - 16, y0 = Math.min(a.y, b.y) - 8, w = Math.abs(b.x - a.x) + 32, h = 110;
    var cv = S.makeCanvas(w * k, h * k), c = cv.getContext('2d'), r = S.makeRng(77);
    c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    var N = 30, sag = 58, i;
    function at(t) { return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + sag * 4 * t * (1 - t)]; }
    c.strokeStyle = 'rgba(120,150,70,0.9)'; c.lineWidth = 1; c.beginPath();
    for (i = 0; i <= N; i++) { var p = at(i / N); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
    c.stroke();
    for (i = 1; i < N; i++) {
      var q = at(i / N), col = i % 3 === 0 ? [255, 248, 250] : i % 3 === 1 ? [250, 184, 210] : [236, 120, 170];
      if (i % 4 === 0) leaf(c, q[0], q[1], 7, 2.6, r.range(0, 6.28), LEAF[i % 2]);
      for (var f = 0; f < 5; f++) { var aa = f * 1.2566 + i; dot(c, q[0] + Math.cos(aa) * 2.6, q[1] + Math.sin(aa) * 2.6, 2.1, col); }
      dot(c, q[0], q[1], 1.1, [246, 196, 80]);
    }
    H.leiK = k;
    return { c: cv, x: x0, y: y0, w: w, h: h };
  }

  /* ================= 組み立て ================= */
  H.build = function (V, Wm) {
    H.V = V; H.Wm = Wm;
    H.dispose(true);
    var d = S.World.data, i;
    H.saps = [];
    for (i = 0; i < d.saplings.length; i++) { var e = sapEntry(d.saplings[i]); bakeEntry(e, V.k); H.saps.push(e); }
    H.saps.sort(function (a, b) { return a.y - b.y; });
    bakeBeds();
    H.fx = []; H.queue = [];
    if (!H.glow) H.glow = glowDot(32, [255, 246, 214]);
    if (!H.pink) H.pink = glowDot(32, [255, 190, 214]);
  };
  H.dispose = function (keepBeds) {
    for (var i = 0; i < H.saps.length; i++) {
      var e = H.saps[i];
      if (e.img) { e.img.c.width = 0; e.img.c.height = 0; }
      if (e.img2) { e.img2.c.width = 0; e.img2.c.height = 0; }
      if (e.hold) { e.hold.img.c.width = 0; e.hold.img.c.height = 0; }
    }
    H.saps = [];
    if (H.lei) { H.lei.c.width = 0; H.lei.c.height = 0; H.lei = null; }
    if (!keepBeds && H.beds) { H.beds.width = 0; H.beds.height = 0; H.beds = null; }
  };
  function glowDot(r, col) {
    var c = S.makeCanvas(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, S.rgb(col, 1)); g.addColorStop(0.25, S.rgb(col, 0.6)); g.addColorStop(1, S.rgb(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return c;
  }
  function entryOf(d) { for (var i = 0; i < H.saps.length; i++) if (H.saps[i].d === d) return H.saps[i]; return null; }
  /* 新しい苗木を足す (植える演出のあと) */
  H.addSap = function (d) {
    var e = entryOf(d);
    if (!e) { e = sapEntry(d); H.saps.push(e); H.saps.sort(function (a, b) { return a.y - b.y; }); }
    e.stage = S.World.sapStage(d);
    bakeEntry(e, H.V.k);
    e.grow = { t: 0, from: null };
    return e;
  };
  /* 育った: 前の絵から新しい絵へ、ぽんと大きくなる */
  H.grow = function (d) {
    var e = entryOf(d); if (!e) return;
    var old = e.img; e.img = null;
    if (e.img2) { e.img2.c.width = 0; e.img2.c.height = 0; e.img2 = null; }
    e.stage = S.World.sapStage(d);
    e.img = bakeSap(e, e.stage, false, H.V.k);
    e.img2 = e.stage === 3 ? bakeSap(e, 3, true, H.V.k) : null;
    e.grow = { t: 0, from: old };
    if (e.stage === 3 && H.bloomed) { e.sched = true; e.bloomT = -0.3; }
    H.spark(e.x, e.y - 20 * e.sc, 14, 'glow');
  };
  /* 「おはよう」: きのうの姿を見せておき、時間になったら ぽんと育つ */
  H.holdOld = function (d, from) {
    var e = entryOf(d); if (!e || from < -1 || from >= e.stage) return;
    e.hold = { img: bakeSap(e, from, false, H.V.k) };
  };
  H.revealSap = function (d) {
    var e = entryOf(d); if (!e) return;
    e.grow = { t: 0, from: e.hold ? e.hold.img : null }; e.hold = null;
    H.spark(e.x, e.y - 24 * e.sc, 12, 'glow');
  };
  H.refreshColors = function (d) { var e = entryOf(d); if (e) { bakeEntry(e, H.V.k); e.grow = { t: 0, from: null }; } };

  /* ================= 満開の波を苗木へ ================= */
  H.bloomed = false;
  H.bloomWave = function (ox, oy, sp) {
    H.bloomed = true;
    for (var i = 0; i < H.saps.length; i++) {
      var e = H.saps[i]; if (e.stage !== 3 || e.sched) continue;
      var dx = e.x - ox, dy = e.y - oy;
      e.sched = true; e.bloomT = -(0.4 + Math.sqrt(dx * dx + dy * dy) / (sp || 330));
    }
  };
  H.bloomNow = function (e) { if (e.stage === 3 && !e.sched) { e.sched = true; e.bloomT = 0; } };

  /* ================= あたり判定 ================= */
  H.sapAt = function (x, y, pad) {
    pad = pad || 0;
    for (var i = H.saps.length - 1; i >= 0; i--) {
      var e = H.saps[i], hh = (e.stage === 3 ? 120 : e.stage === 2 ? 64 : 24) * e.sc;
      var ww = (e.stage === 3 ? 52 : e.stage === 2 ? 28 : 22) * e.sc + 16 + pad;
      if (Math.abs(x - e.x) < ww && y > e.y - hh - 16 - pad && y < e.y + 26 + pad) return e;
    }
    return null;
  };
  H.bedAt = function (x, y) {
    var d = S.World.data;
    for (var i = d.beds.length - 1; i >= 0; i--) {
      var b = d.beds[i]; if (S.World.bedStage(b) < 0) continue;
      var p = S.World.toScreen(b.x, b.y), ext = b.type === 'line' ? 0 : b.s + 18;
      if (b.type === 'line') {
        for (var j = 0; j < b.pts.length; j++) { var q = S.World.toScreen(b.pts[j][0], b.pts[j][1]); if (Math.abs(q[0] - x) < 26 && Math.abs(q[1] - y) < 18) return b; }
      } else if (Math.abs(x - p[0]) < ext && Math.abs(y - p[1]) < ext * 0.5 + 10) return b;
    }
    return null;
  };
  H.bedCenter = function (b) {
    if (b.type === 'line') { var m = b.pts[Math.floor(b.pts.length / 2)]; return S.World.toScreen(m[0], m[1]); }
    return S.World.toScreen(b.x, b.y);
  };

  /* ================= 光の演出 ================= */
  H.spark = function (x, y, n, kind, col) {
    for (var i = 0; i < n; i++) {
      var a = i / n * 6.2832 + Math.random() * 0.4, sp = 30 + Math.random() * 60;
      H.fx.push({ t: 0, d: 0.7 + Math.random() * 0.6, x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 20, kind: kind || 'glow', s: 6 + Math.random() * 7 });
    }
  };
  /* 光のたまが弧をえがいて飛ぶ。col: 花の色 (0〜10) */
  H.flight = function (x0, y0, x1, y1, dur, col, done, delay) {
    H.fx.push({ fl: true, t: -(delay || 0), d: dur, x0: x0, y0: y0, x1: x1, y1: y1, cx: (x0 + x1) / 2, cy: Math.min(y0, y1) - 140 - Math.abs(x1 - x0) * 0.15, col: col, done: done, trail: [] });
  };
  H.later = function (t, fn) { H.queue.push({ t: t, fn: fn }); };

  /* ================= 毎フレーム ================= */
  H.update = function (dt) {
    var i;
    for (i = H.queue.length - 1; i >= 0; i--) { var q = H.queue[i]; q.t -= dt; if (q.t <= 0) { H.queue.splice(i, 1); q.fn(); } }
    for (i = 0; i < H.saps.length; i++) {
      var e = H.saps[i];
      if (e.grow) { e.grow.t += dt / 0.9; if (e.grow.t >= 1) { if (e.grow.from) { e.grow.from.c.width = 0; e.grow.from.c.height = 0; } e.grow = null; } }
      if (e.sched && e.bloom < 1) {
        e.bloomT += dt;
        if (e.bloomT >= 0) {
          var was = e.bloom;
          e.bloom = Math.min(1, e.bloomT / 0.55);
          if (was === 0 && e.bloom > 0) { H.spark(e.x, e.y - 80 * e.sc, 8, 'pink'); if (S.Audio) S.Audio.pop(0.6, false); }
        }
      }
      /* 風でゆれる */
      S.windAt(e.x, e.y - 50 * e.sc);
      var kS = 30;
      e.av += (-kS * e.ang - 2.2 * e.av + S.wx * 0.03 * kS * (e.stage >= 2 ? 1 : 0.4)) * dt;
      e.ang = clamp(e.ang + e.av * dt, -0.12, 0.12);
    }
    for (i = H.fx.length - 1; i >= 0; i--) {
      var f = H.fx[i]; f.t += dt;
      if (f.fl) {
        if (f.t < 0) continue;
        var u = Math.min(1, f.t / f.d), m = 1 - u, e2 = S.easeInOut(u);
        var px = m * m * f.x0 + 2 * m * u * f.cx + u * u * f.x1, py = m * m * f.y0 + 2 * m * u * f.cy + u * u * f.y1;
        f.trail.unshift([px, py]); if (f.trail.length > 14) f.trail.pop();
        f.px = px; f.py = py; f.e = e2;
        if (u >= 1) { H.fx.splice(i, 1); if (f.done) f.done(); }
      } else {
        f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 30 * dt; f.vx *= 0.97;
        if (f.t >= f.d) H.fx.splice(i, 1);
      }
    }
  };

  /* ================= 描画 ================= */
  H.drawGround = function (ctx) {
    if (H.beds) ctx.drawImage(H.beds, 0, H.bedsTop, H.V.VW, H.bedsH);
  };
  H.drawDeco = function (ctx) {
    if (H.deco) ctx.drawImage(H.deco, 0, H.bedsTop, H.V.VW, H.bedsH);
  };
  H.drawSaplings = function (ctx, kk, t) {
    for (var i = 0; i < H.saps.length; i++) {
      var e = H.saps[i], g = e.grow, a = e.ang;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(a);
      var sc = 1;
      if (g) {
        var u = clamp(g.t, 0, 1);
        sc = 0.55 + 0.45 * S.easeOutBack(u);
        if (g.from) { ctx.globalAlpha = 1 - u; ctx.drawImage(g.from.c, -g.from.ox, -g.from.oy, g.from.w, g.from.h); }
        ctx.globalAlpha = Math.min(1, u * 2);
      }
      ctx.scale(sc, sc);
      var im = e.hold ? e.hold.img : e.img;
      if (im) ctx.drawImage(im.c, -im.ox, -im.oy, im.w, im.h);
      if (e.img2 && e.bloom > 0 && !e.hold) {
        var b = e.bloom, bs = 0.92 + 0.08 * S.easeOutBack(b);
        ctx.globalAlpha *= b;
        ctx.scale(bs, bs);
        ctx.drawImage(e.img2.c, -e.img2.ox, -e.img2.oy, e.img2.w, e.img2.h);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      /* お世話できる苗木は、根元がやさしく光る */
      if (e.hint > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = e.hint * (0.35 + 0.25 * Math.sin(t * 3 + i));
        var hs = 30 + 10 * e.sc;
        ctx.drawImage(H.glow, e.x - hs, e.y - hs * 0.7, hs * 2, hs * 1.4);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    }
  };
  H.drawFx = function (ctx) {
    if (!H.fx.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < H.fx.length; i++) {
      var f = H.fx[i];
      if (f.fl) {
        if (f.t < 0 || f.px === undefined) continue;
        var spr = f.col === 10 ? H.glow : H.pink;
        for (var j = f.trail.length - 1; j >= 0; j--) {
          var tr = f.trail[j], s = 12 * (1 - j / f.trail.length) + 3;
          ctx.globalAlpha = 0.5 * (1 - j / f.trail.length);
          ctx.drawImage(spr, tr[0] - s, tr[1] - s, s * 2, s * 2);
        }
        ctx.globalAlpha = 0.95; ctx.drawImage(H.glow, f.px - 16, f.py - 16, 32, 32);
        /* 色の花 */
        ctx.globalCompositeOperation = 'source-over';
        if (f.col >= 0 && S.drawFlowerIcon) S.drawFlowerIcon(ctx, f.px, f.py, 7 + 3 * Math.sin(f.e * 3.14), f.col, f.t * 2);
        else {
          /* さくらんぼの種 (どの色が咲くかは、あしたのおたのしみ) */
          ctx.globalAlpha = 1; ctx.fillStyle = '#b07a52';
          ctx.beginPath(); ctx.ellipse(f.px, f.py, 4.2, 3.2, f.t * 3, 0, 6.2832); ctx.fill();
          ctx.fillStyle = 'rgba(255,240,220,0.8)'; ctx.beginPath(); ctx.arc(f.px - 1.3, f.py - 1.1, 1.1, 0, 6.2832); ctx.fill();
        }
        ctx.globalCompositeOperation = 'lighter';
      } else {
        var u = f.t / f.d, sz = f.s * (1 - u * 0.5);
        ctx.globalAlpha = (1 - u) * (u < 0.1 ? u * 10 : 1);
        ctx.drawImage(f.kind === 'pink' ? H.pink : H.glow, f.x - sz, f.y - sz, sz * 2, sz * 2);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };
})();
