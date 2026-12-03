/* ガラス吹き工房 — 窓辺の棚（できた花瓶が並び、光を通して色の光を棚に落とす） */
(function (g) {
  'use strict';
  var GB = g.GB, U = GB.U, V = GB.view, cam = GB.cam;

  var SH = GB.shelf = { bg: null, base: null, slots: [], vases: [], t: 0, glints: [], motes: [], ring: null };
  var rr = function () { return GB.studio.rr.apply(null, arguments); };

  /* 窓から入る光の向き（ガラスの映りこみ用） */
  SH.lights = [
    { x: 0.62, y: -0.18, wx: 0.07, wy: 0.9, r: 255, g: 252, b: 245, i: 0.9 },
    { x: -0.55, y: -0.3, wx: 0.06, wy: 0.9, r: 255, g: 236, b: 210, i: 0.35 }
  ];
  SH.amb = [120, 130, 140];

  SH.scale = function () { return V.s * (V.portrait ? 0.4 : 0.45); };

  SH.layout = function () {
    var W = V.W, H = V.H, rows, cols;
    if (V.portrait) { rows = 3; cols = 3; } else { rows = 2; cols = 4; }
    SH.rows = rows; SH.cols = cols;
    SH.win = V.portrait ? { x0: W * 0.08, x1: W * 0.92, y0: H * 0.06, y1: H * 0.9 } : { x0: W * 0.1, x1: W * 0.9, y0: H * 0.05, y1: H * 0.9 };
    var ys = [];
    for (var r = 0; r < rows; r++) ys.push(V.portrait ? H * (0.34 + r * 0.25) : H * (0.47 + r * 0.38));
    SH.shelfY = ys;
    SH.slots = [];
    var x0 = SH.win.x0 + W * 0.06, x1 = SH.win.x1 - W * 0.06;
    for (r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      SH.slots.push({ r: r, c: c, x: x0 + (x1 - x0) * (c + 0.5) / cols, y: ys[r], vase: null });
    }
    /* 置く順：下の段のまんなか → 上の段のまんなか → 外がわ */
    var groups = [], mid = (cols - 1) / 2, cs = [];
    for (c = 0; c < cols; c++) cs.push(c);
    cs.sort(function (a, b) { return Math.abs(a - mid) - Math.abs(b - mid) || a - b; });
    for (var i = 0; i < cs.length;) {
      var d = Math.abs(cs[i] - mid), grp = [];
      while (i < cs.length && Math.abs(cs[i] - mid) === d) grp.push(cs[i++]);
      grp.sort(function (a, b) { return a - b; });
      groups.push(grp);
    }
    SH.pref = [];
    for (var gi = 0; gi < groups.length; gi++) for (r = rows - 1; r >= 0; r--) for (var k = 0; k < groups[gi].length; k++) SH.pref.push(r * cols + groups[gi][k]);
    for (i = 0; i < SH.vases.length; i++) {
      var v = SH.vases[i];
      if (v.si === undefined || v.si < 0 || v.si >= SH.slots.length) { v.slot = null; continue; }
      v.slot = SH.slots[v.si]; v.slot.vase = v;
    }
  };

  /* はじめから棚にある花瓶（前に作ったもの） */
  SH.seed = function () {
    var cols = [1, 2, 3, 4, 5];
    var presets = [[1, 0.8], [2, 0.3], [3, 0.55], [4, 0.95], [5, 0.15]];
    SH.vases = [];
    for (var i = 0; i < presets.length; i++) {
      var gl = new GB.Glass({ seed: 300 + i * 31, color: presets[i][0] });
      gl.setStyle(presets[i][1]);
      gl.b = 1; gl.bShow = 1; gl.tc = 1; gl.Sp = 0; gl.Sz = 0; gl.ecc = 0; gl.flare = 1;
      gl.shape();
      SH.vases.push({ gl: gl, slot: null, spr: null, pre: true, si: -1 });
    }
  };
  SH.assignSeeds = function () {
    for (var i = 0; i < SH.vases.length; i++) if (SH.vases[i].pre && SH.vases[i].si < 0) SH.vases[i].si = SH.pref[SH.pref.length - 1 - i];
    SH.layout();
  };

  /* 窓の外（空・遠くの木）と、壁・窓わく・棚板 */
  SH.buildBase = function () {
    var W = V.W, H = V.H, dpr = V.dpr, w = SH.win;
    var cv = U.makeCanvas(W * dpr, H * dpr), c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = U.rng(5);
    /* 壁（しっくい） */
    var gr = c.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#d9cbb4'); gr.addColorStop(1, '#a8957a');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (var i = 0; i < 900; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(90,70,50,0.05)' : 'rgba(255,250,240,0.06)'; c.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 1 + rnd() * 2); }
    /* 窓の外 */
    c.save(); c.beginPath(); c.rect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0); c.clip();
    gr = c.createLinearGradient(0, w.y0, 0, w.y1);
    gr.addColorStop(0, '#8fc2ee'); gr.addColorStop(0.45, '#c6e1f4'); gr.addColorStop(0.75, '#f3ecd8'); gr.addColorStop(1, '#f6e2bf');
    c.fillStyle = gr; c.fillRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0);
    /* 太陽のにじみ（左上） */
    gr = c.createRadialGradient(w.x0 + (w.x1 - w.x0) * 0.18, w.y0 + H * 0.06, 0, w.x0 + (w.x1 - w.x0) * 0.18, w.y0 + H * 0.06, H * 0.55);
    gr.addColorStop(0, 'rgba(255,253,240,1)'); gr.addColorStop(0.25, 'rgba(255,248,225,0.6)'); gr.addColorStop(1, 'rgba(255,248,225,0)');
    c.fillStyle = gr; c.fillRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0);
    /* 遠くの木（ピントの合っていない葉：やわらかい光の玉を重ねる） */
    var hz = w.y0 + (w.y1 - w.y0) * 0.6;
    for (var k = 0; k < 3; k++) {
      var base = k === 0 ? [176, 200, 182] : k === 1 ? [130, 172, 128] : [96, 142, 94];
      var yk = hz + k * H * 0.055;
      c.fillStyle = U.rgb(base);
      c.fillRect(w.x0, yk + H * 0.03, w.x1 - w.x0, H);
      for (i = 0; i < 70 + k * 20; i++) {
        var x = w.x0 + rnd() * (w.x1 - w.x0), y = yk + H * 0.03 - Math.pow(rnd(), 1.5) * H * (0.07 + k * 0.01) * (1 + 0.6 * Math.sin(x * 0.01 + k));
        var r = H * (0.025 + rnd() * 0.035) * (1 + k * 0.3), sh = 0.88 + rnd() * 0.28;
        var gr2 = c.createRadialGradient(x, y, 0, x, y, r);
        gr2.addColorStop(0, U.rgb(U.mul(base, sh), 0.9)); gr2.addColorStop(0.6, U.rgb(U.mul(base, sh), 0.55)); gr2.addColorStop(1, U.rgb(U.mul(base, sh), 0));
        c.fillStyle = gr2; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    /* 木もれ日のきらめき（ぼけた光の粒） */
    for (i = 0; i < 26; i++) {
      var bx = w.x0 + rnd() * (w.x1 - w.x0), by = hz - H * 0.02 + rnd() * H * 0.1, br = H * (0.008 + rnd() * 0.012);
      var gr3 = c.createRadialGradient(bx, by, 0, bx, by, br);
      gr3.addColorStop(0, 'rgba(255,255,235,0.55)'); gr3.addColorStop(1, 'rgba(255,255,235,0)');
      c.fillStyle = gr3; c.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    /* ぼかしたように見せる：うすく白をかける */
    c.fillStyle = 'rgba(245,245,240,0.22)'; c.fillRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0);
    c.restore();
    /* 窓わく（木） */
    var fw = Math.max(10, W * 0.012);
    c.fillStyle = '#6d4a2e';
    c.fillRect(w.x0 - fw, w.y0 - fw, w.x1 - w.x0 + fw * 2, fw);
    c.fillRect(w.x0 - fw, w.y1, w.x1 - w.x0 + fw * 2, fw * 1.6);
    c.fillRect(w.x0 - fw, w.y0 - fw, fw, w.y1 - w.y0 + fw * 2);
    c.fillRect(w.x1, w.y0 - fw, fw, w.y1 - w.y0 + fw * 2);
    var nv = V.portrait ? 2 : 3, nh = 2, mw = fw * 0.55;
    for (i = 1; i < nv; i++) { var mx = w.x0 + (w.x1 - w.x0) * i / nv; c.fillRect(mx - mw / 2, w.y0, mw, w.y1 - w.y0); }
    for (i = 1; i < nh; i++) { var my = w.y0 + (w.y1 - w.y0) * i / nh * 0.9; c.fillRect(w.x0, my - mw / 2, w.x1 - w.x0, mw); }
    c.fillStyle = 'rgba(255,230,190,0.25)';
    c.fillRect(w.x0 - fw, w.y0 - fw, w.x1 - w.x0 + fw * 2, 2);
    /* 窓ぎわの影 */
    gr = c.createLinearGradient(w.x0 - fw * 4, 0, w.x0 - fw, 0);
    gr.addColorStop(0, 'rgba(60,40,20,0)'); gr.addColorStop(1, 'rgba(60,40,20,0.25)');
    c.fillStyle = gr; c.fillRect(w.x0 - fw * 4, w.y0 - fw, fw * 3, w.y1 - w.y0 + fw * 2);
    /* 棚板 */
    for (var r = 0; r < SH.shelfY.length; r++) drawBoard(c, SH.shelfY[r], rnd);
    /* 部屋のすみを少し暗く */
    gr = c.createRadialGradient(W * 0.5, H * 0.45, H * 0.4, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    gr.addColorStop(0, 'rgba(40,25,10,0)'); gr.addColorStop(1, 'rgba(40,25,10,0.4)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    SH.base = cv;
  };

  function drawBoard(c, y, rnd) {
    var W = V.W, H = V.H, w = SH.win, x0 = w.x0 - W * 0.03, x1 = w.x1 + W * 0.03;
    var top = H * 0.026, th = H * 0.022;
    /* 上の面（少し上から見えている） */
    var gr = c.createLinearGradient(0, y - top, 0, y);
    gr.addColorStop(0, '#b98d5e'); gr.addColorStop(1, '#d9b080');
    c.fillStyle = gr; c.fillRect(x0, y - top, x1 - x0, top);
    /* 木目 */
    for (var i = 0; i < 10; i++) { c.strokeStyle = 'rgba(110,70,35,' + (0.08 + rnd() * 0.1).toFixed(3) + ')'; c.lineWidth = 1; var yy = y - top + rnd() * top; c.beginPath(); c.moveTo(x0, yy); c.bezierCurveTo(x0 + (x1 - x0) * 0.3, yy + rnd() * 3 - 1.5, x0 + (x1 - x0) * 0.6, yy + rnd() * 3 - 1.5, x1, yy); c.stroke(); }
    /* 窓からの日だまり（棚の上） */
    c.globalCompositeOperation = 'lighter';
    gr = c.createLinearGradient(0, y - top, 0, y);
    gr.addColorStop(0, 'rgba(255,240,200,0.0)'); gr.addColorStop(0.5, 'rgba(255,240,200,0.18)'); gr.addColorStop(1, 'rgba(255,240,200,0.05)');
    c.fillStyle = gr; c.fillRect(w.x0, y - top, w.x1 - w.x0, top);
    c.globalCompositeOperation = 'source-over';
    /* 前の面 */
    gr = c.createLinearGradient(0, y, 0, y + th);
    gr.addColorStop(0, '#7a5232'); gr.addColorStop(1, '#4e321d');
    c.fillStyle = gr; c.fillRect(x0, y, x1 - x0, th);
    c.fillStyle = 'rgba(255,230,190,0.35)'; c.fillRect(x0, y, x1 - x0, 1.2);
    /* 棚受け */
    c.fillStyle = '#3e2a1a';
    c.fillRect(x0 + W * 0.02, y + th, W * 0.012, H * 0.03); c.fillRect(x1 - W * 0.032, y + th, W * 0.012, H * 0.03);
    /* 下にできる影 */
    gr = c.createLinearGradient(0, y + th, 0, y + th + H * 0.035);
    gr.addColorStop(0, 'rgba(40,25,10,0.3)'); gr.addColorStop(1, 'rgba(40,25,10,0)');
    c.fillStyle = gr; c.fillRect(x0, y + th, x1 - x0, H * 0.035);
  }

  /* 花瓶の絵を作って棚の絵に重ねる */
  function vaseFrame(v) {
    var s = SH.scale(), sl = v.slot, gl = v.gl;
    return { ox: sl.x, oy: sl.y - gl.u1 * s - V.H * 0.004, ax: 0, ay: 1, s: s };
  }
  SH.look = function (gl, phi) {
    return { phi: phi || 0.7, heat: 0, emit: 0, tc: 1, sigma: gl.color.sig, dens: 0.8, lights: SH.lights, amb: SH.amb, spec: 0.8, gq: Math.min(1.6, 1.2 * V.dpr), maxPix: 4e5, cords: 1, bg: SH.bgData, refr: 0.12 };
  };
  SH.bakeVase = function (v) {
    v.spr = GB.glassDraw.bake(v.gl, vaseFrame(v), SH.look(v.gl));
  };

  /* 花瓶を通った光が棚に落ちる（色のかげ ＋ 集まった光） */
  function caustic(c, v) {
    var sl = v.slot, gl = v.gl, s = SH.scale(), col = gl.color.sig, H = V.H;
    var R = (gl.bodyMax || gl.maxR()) * s, y = sl.y - H * 0.009;
    var tr = [Math.exp(-col[0] * 0.9), Math.exp(-col[1] * 0.9), Math.exp(-col[2] * 0.9)];
    var cx = sl.x + R * 0.25;
    c.save();
    c.translate(cx, y); c.scale(1, 0.2);
    c.globalCompositeOperation = 'multiply';
    var gr = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.5);
    gr.addColorStop(0, U.rgb([255 * (0.35 + 0.6 * tr[0]), 255 * (0.35 + 0.6 * tr[1]), 255 * (0.35 + 0.6 * tr[2])]));
    gr.addColorStop(0.6, U.rgb([255 * (0.6 + 0.4 * tr[0]), 255 * (0.6 + 0.4 * tr[1]), 255 * (0.6 + 0.4 * tr[2])]));
    gr.addColorStop(1, 'rgb(255,255,255)');
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R * 1.5, 0, 6.283); c.fill();
    c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(R * 0.1, 0, 0, R * 0.1, 0, R * 0.7);
    gr.addColorStop(0, U.rgb([255 * tr[0], 255 * tr[1], 255 * tr[2]], 1)); gr.addColorStop(0.35, U.rgb([255 * tr[0], 255 * tr[1], 255 * tr[2]], 0.5)); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(R * 0.1, 0, R * 0.7, 0, 6.283); c.fill();
    c.restore();
    c.globalCompositeOperation = 'source-over';
  }

  /* 口（上から少し見える楕円） */
  function mouth(c, v) {
    var f = vaseFrame(v);
    SH.drawMouth(c, v.gl, f.ox, f.oy, f.s, 1);
  }
  SH.drawMouth = function (c, gl, x, y0, s, al) {
    var a = gl.at(0.05), r = a.R * s, ri = a.Ri * s, y = y0 + 1, k = 0.2;
    c.save(); c.globalAlpha = al;
    c.fillStyle = 'rgba(40,30,20,0.18)'; c.beginPath(); c.ellipse(x, y, ri, ri * k, 0, 0, 6.283); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.2;
    c.beginPath(); c.ellipse(x, y, r * 0.98, r * k, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.25)';
    c.beginPath(); c.ellipse(x, y, ri, ri * k, 0, 0.1, Math.PI - 0.1); c.stroke();
    c.restore();
  };

  SH.build = function () {
    SH.layout();
    SH.buildBase();
    var bc = SH.base.getContext('2d');
    SH.bgData = { data: bc.getImageData(0, 0, SH.base.width, SH.base.height).data, w: SH.base.width, h: SH.base.height, k: V.dpr };
    SH.compose();
  };
  /* 棚の絵 ＝ 下地 ＋ 花瓶（花瓶の絵は作りおき。新しい花瓶だけ作る） */
  SH.compose = function () {
    /* 下地と同じ細かさで描く（画質だけ変わったときは作り直さず、描くときに拡大縮小する） */
    var dpr = SH.bgData.k, bw = SH.base.width, bh = SH.base.height;
    var cv = SH.bg && SH.bg.width === bw && SH.bg.height === bh ? SH.bg : U.makeCanvas(bw, bh);
    var c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(SH.base, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var i = 0; i < SH.vases.length; i++) {
      var v = SH.vases[i];
      if (!v.slot) continue;
      caustic(c, v);
      if (!v.spr) SH.bakeVase(v);
      if (v.spr) GB.glassDraw.drawSprite(c, v.spr, dpr);
      mouth(c, v);
    }
    SH.bg = cv;
  };
  SH.resize = function (keep) { if (!keep) for (var i = 0; i < SH.vases.length; i++) SH.vases[i].spr = null; SH.build(); };

  /* 次に置く場所 */
  SH.nextSlot = function () {
    for (var i = 0; i < SH.pref.length; i++) { var sl = SH.slots[SH.pref[i]]; if (!sl.vase) return sl; }
    /* いっぱいなら、はじめからあった花瓶 → いちばん古い花瓶の場所を使う */
    var idx = -1;
    for (i = 0; i < SH.vases.length; i++) if (SH.vases[i].pre) { idx = i; break; }
    if (idx < 0) idx = 0;
    var old = SH.vases.splice(idx, 1)[0];
    old.slot.vase = null;
    return old.slot;
  };
  SH.place = function (gl, slot) {
    var v = { gl: gl, slot: slot, si: SH.slots.indexOf(slot), spr: null, pre: false, born: SH.t };
    slot.vase = v; SH.vases.push(v);
    SH.compose();
    SH.last = v;
    for (var i = 0; i < 6; i++) SH.glintOn(v);
  };

  SH.update = function (dt) {
    SH.t += dt;
    if (Math.random() < dt * 1.6 && SH.vases.length) SH.glintOn(SH.vases[(Math.random() * SH.vases.length) | 0]);
    for (var i = SH.glints.length - 1; i >= 0; i--) { SH.glints[i].l += dt; if (SH.glints[i].l > SH.glints[i].L) SH.glints.splice(i, 1); }
    if (SH.motes.length < 40) SH.motes.push({ x: Math.random(), y: Math.random(), v: U.rand(0.004, 0.012), p: Math.random() * 6 });
    for (i = 0; i < SH.motes.length; i++) { var m = SH.motes[i]; m.y -= m.v * dt; m.p += dt * 0.5; if (m.y < -0.05) m.y = 1.05; }
  };
  SH.glintOn = function (v) {
    if (!v || !v.slot) return;
    var gl = v.gl, s = SH.scale(), u = U.rand(0.2, 0.85) * gl.u1, a = gl.at(u);
    var side = Math.random() < 0.65 ? 1 : -1;
    SH.glints.push({ x: v.slot.x + side * a.R * s * U.rand(0.5, 0.85), y: v.slot.y - (gl.u1 - u) * s, r: U.rand(6, 12), l: 0, L: U.rand(0.7, 1.2) });
  };

  SH.tap = function (x, y) {
    if (GB.game.phase !== 'shelf') return;
    var ox = V.W * (1 - cam.pan);
    /* 炉のほうの光（左のはし）→ 工房へもどる */
    if (x - ox < V.W * 0.1 && GB.game.pt > 1) { GB.game.goBack(); return; }
    for (var i = 0; i < SH.vases.length; i++) {
      var v = SH.vases[i]; if (!v.slot) continue;
      var s = SH.scale(), R = (v.gl.bodyMax || v.gl.maxR()) * s;
      if (Math.abs(x - ox - v.slot.x) < R * 1.1 && y < v.slot.y + 6 && y > v.slot.y - v.gl.u1 * s - 10) {
        for (var k = 0; k < 4; k++) SH.glintOn(v);
        GB.audio.chime(v.gl.colorIdx, v.gl.u1);
        return;
      }
    }
    GB.audio.play('tink', 0.25);
  };

  SH.draw = function (c, ox) {
    var W = V.W, H = V.H;
    if (!SH.bg) return;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(SH.bg, Math.round(ox * V.dpr), 0, Math.round(V.W * V.dpr), Math.round(V.H * V.dpr));
    c.restore();
    /* 窓から差しこむ光の帯と、ただよう小さなほこり */
    var w = SH.win, t = SH.t;
    c.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 3; k++) {
      var x0 = ox + w.x0 + (w.x1 - w.x0) * (0.1 + k * 0.28), sw = (w.x1 - w.x0) * 0.12;
      var al = 0.045 + 0.02 * Math.sin(t * 0.4 + k * 2);
      var gr = c.createLinearGradient(x0, w.y0, x0 + sw * 2.2, H);
      gr.addColorStop(0, 'rgba(255,245,215,' + al.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,245,215,0)');
      c.fillStyle = gr;
      c.beginPath(); c.moveTo(x0, w.y0); c.lineTo(x0 + sw, w.y0); c.lineTo(x0 + sw * 2.6, H); c.lineTo(x0 + sw * 1.4, H); c.closePath(); c.fill();
    }
    for (var i = 0; i < SH.motes.length; i++) {
      var m = SH.motes[i], mx = ox + w.x0 + m.x * (w.x1 - w.x0) + Math.sin(m.p) * 8, my = m.y * H;
      c.fillStyle = 'rgba(255,250,230,' + (0.25 + 0.2 * Math.sin(m.p * 3)).toFixed(3) + ')';
      c.fillRect(mx, my, 1.6, 1.6);
    }
    /* きらめき */
    for (i = 0; i < SH.glints.length; i++) {
      var gg = SH.glints[i], a = Math.sin(gg.l / gg.L * Math.PI);
      GB.drawStar(c, gg.x + ox, gg.y, gg.r * (0.6 + 0.4 * a), a);
    }
    c.globalCompositeOperation = 'source-over';
    /* 左のはし：工房の炉の光（さわると次のガラスへ） */
    if (GB.game.phase === 'shelf') {
      var p = 0.5 + 0.5 * Math.sin(t * 2.2), ex = ox;
      c.globalCompositeOperation = 'lighter';
      gr = c.createRadialGradient(ex, H * 0.5, 0, ex, H * 0.5, W * 0.12);
      gr.addColorStop(0, 'rgba(255,140,50,' + (0.35 + 0.2 * p).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,100,30,0)');
      c.fillStyle = gr; c.fillRect(ex, H * 0.5 - W * 0.12, W * 0.12, W * 0.24);
      c.globalCompositeOperation = 'source-over';
      /* 竿の先の赤い玉がのぞく */
      var bx = ex + W * 0.025 + p * W * 0.006, by = H * 0.5, br = V.s * 1.3;
      c.fillStyle = '#3d3633'; c.fillRect(ex - 5, by - V.s * 0.3, bx - ex, V.s * 0.6);
      gr = c.createRadialGradient(bx + br * 0.2, by - br * 0.1, 0, bx, by, br);
      gr.addColorStop(0, '#fff1b0'); gr.addColorStop(0.4, '#ffb040'); gr.addColorStop(0.85, '#e0400c'); gr.addColorStop(1, 'rgba(160,20,0,0.9)');
      c.fillStyle = gr; c.beginPath(); c.arc(bx, by, br, 0, 6.283); c.fill();
      if (GB.game.idle > 5) GB.drawHint(c, bx, by, br * 2.2, t);
    }
  };
})(window);
