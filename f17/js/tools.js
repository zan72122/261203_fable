/* アサガオ — 道具（じょうろ・種袋・支柱えらび・合図の光・飛んでいく種） */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, V = AG.view, cam = AG.cam, TAU = U.TAU, PI = Math.PI;

  /* ---------- じょうろ ---------- */
  var Can = AG.can = {
    x: 0, y: 0, rx: 0, ry: 0, ang: 0, state: 'rest', t: 0, pourT: 0, hold: false, hint: 0, size: 100, auto: false,
    drops: [], splash: [], img: null,
    rest: function () { return { x: V.W * 0.875, y: V.H * 0.86 }; },
    init: function () { var r = this.rest(); this.x = r.x; this.y = r.y; this.size = Math.min(V.W, V.H) * 0.2; this.build(); },
    resize: function () { this.size = Math.min(V.W, V.H) * 0.2; this.build(); if (this.state === 'rest') { var r = this.rest(); this.x = r.x; this.y = r.y; } },
    hit: function (x, y) {
      var r = this.rest();
      return U.dist(x, y, this.x, this.y) < this.size * 0.75 || U.dist(x, y, r.x, r.y) < this.size * 0.75 || (x > V.W * 0.72 && y > V.H * 0.62);
    },
    /* じょうろの絵（プラスチック、水色） */
    build: function () {
      var S = this.size, w = Math.ceil(S * 1.9), h = Math.ceil(S * 1.25), c = U.makeCanvas(w * V.dpr, h * V.dpr), x = c.getContext('2d');
      x.scale(V.dpr, V.dpr);
      var ox = w - S * 0.75, oy = h * 0.6;
      x.translate(ox, oy); x.scale(-1, 1);
      var bw = S * 0.62, bh = S * 0.62;
      /* そそぎ口（長い管） */
      x.save(); x.rotate(-0.62);
      var sg = x.createLinearGradient(0, -S * 0.06, 0, S * 0.06);
      sg.addColorStop(0, 'rgb(150,214,236)'); sg.addColorStop(0.5, 'rgb(90,170,210)'); sg.addColorStop(1, 'rgb(50,120,170)');
      x.fillStyle = sg; x.beginPath(); x.moveTo(-S * 0.3, -S * 0.06); x.lineTo(S * 0.82, -S * 0.035); x.lineTo(S * 0.82, S * 0.035); x.lineTo(-S * 0.3, S * 0.075); x.closePath(); x.fill();
      /* はす口 */
      var rg = x.createLinearGradient(S * 0.8, -S * 0.12, S * 0.95, S * 0.12);
      rg.addColorStop(0, 'rgb(240,240,236)'); rg.addColorStop(1, 'rgb(170,176,180)');
      x.fillStyle = rg; x.beginPath(); x.moveTo(S * 0.8, -S * 0.045); x.lineTo(S * 0.92, -S * 0.13); x.lineTo(S * 0.95, S * 0.13); x.lineTo(S * 0.8, S * 0.045); x.closePath(); x.fill();
      x.fillStyle = 'rgba(80,90,100,0.6)';
      for (var i = -3; i <= 3; i++) { x.beginPath(); x.arc(S * 0.94, i * S * 0.032, S * 0.008, 0, TAU); x.fill(); }
      x.restore();
      /* 胴 */
      var bg = x.createLinearGradient(-bw * 0.6, 0, bw * 0.6, 0);
      bg.addColorStop(0, 'rgb(170,226,244)'); bg.addColorStop(0.35, 'rgb(120,196,230)'); bg.addColorStop(0.8, 'rgb(60,140,196)'); bg.addColorStop(1, 'rgb(40,108,160)');
      x.fillStyle = bg;
      x.beginPath();
      x.moveTo(-bw * 0.5, -bh * 0.45); x.quadraticCurveTo(-bw * 0.56, bh * 0.2, -bw * 0.5, bh * 0.5);
      x.quadraticCurveTo(0, bh * 0.6, bw * 0.5, bh * 0.5); x.quadraticCurveTo(bw * 0.56, bh * 0.2, bw * 0.5, -bh * 0.45);
      x.quadraticCurveTo(0, -bh * 0.56, -bw * 0.5, -bh * 0.45); x.closePath(); x.fill();
      /* 上のふた */
      x.fillStyle = 'rgb(100,180,220)'; x.beginPath(); x.ellipse(0, -bh * 0.46, bw * 0.5, bh * 0.1, 0, 0, TAU); x.fill();
      x.fillStyle = 'rgb(40,90,130)'; x.beginPath(); x.ellipse(-bw * 0.1, -bh * 0.47, bw * 0.24, bh * 0.05, 0, 0, TAU); x.fill();
      /* 取っ手 */
      x.strokeStyle = 'rgb(80,160,206)'; x.lineWidth = S * 0.07; x.lineCap = 'round';
      x.beginPath(); x.moveTo(-bw * 0.42, -bh * 0.4); x.bezierCurveTo(-bw * 0.4, -bh * 1.15, bw * 0.3, -bh * 1.15, bw * 0.36, -bh * 0.45); x.stroke();
      x.strokeStyle = 'rgba(220,246,255,0.7)'; x.lineWidth = S * 0.02;
      x.beginPath(); x.moveTo(-bw * 0.4, -bh * 0.5); x.bezierCurveTo(-bw * 0.38, -bh * 1.1, bw * 0.26, -bh * 1.1, bw * 0.3, -bh * 0.55); x.stroke();
      /* つや */
      var hg = x.createLinearGradient(-bw * 0.4, 0, -bw * 0.2, 0);
      hg.addColorStop(0, 'rgba(255,255,255,0)'); hg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = hg; x.fillRect(-bw * 0.42, -bh * 0.35, bw * 0.24, bh * 0.75);
      this.img = c; this.ox = ox; this.oy = oy; this.iw = w; this.ih = h;
      /* はす口の位置（絵の中、左上） */
      this.roseX = -Math.cos(0.62) * S * 0.95; this.roseY = -Math.sin(0.62) * S * 0.95;
    },
    POUR_ANG: -1.0,
    pourPos: function () {
      /* はす口が植物の根もとの少し上にくる位置 */
      var P = AG.pot, px = cam.px(2.5, AG.SEED_Z) + P.slideX(), py = cam.py(P.soilY, AG.SEED_Z);
      var rx = Math.max(V.W * 0.2, Math.min(V.W * 0.7, px + this.size * 0.35)), ry = Math.max(this.size * 0.5, Math.min(py - V.H * 0.2, V.H * 0.5));
      var a = this.POUR_ANG, ca = Math.cos(a), sa = Math.sin(a);
      var ox = this.roseX * ca - this.roseY * sa, oy = this.roseX * sa + this.roseY * ca;
      return { x: Math.min(V.W - this.size * 0.3, rx - ox), y: ry - oy };
    },
    start: function (auto) {
      if (this.state === 'rest' || this.state === 'back') { this.state = 'lift'; this.t = 0; this.pourT = auto ? 2.2 : 1.6; this.auto = !!auto; }
      else if (this.state === 'pour') this.pourT = Math.max(this.pourT, 1.2);
    },
    update: function (dt) {
      var r = this.rest(), p = this.pourPos();
      this.t += dt; this.hint = Math.max(0, this.hint - dt);
      var tx = r.x, ty = r.y, ta = 0;
      if (this.state === 'lift') { tx = p.x; ty = p.y; ta = -0.15; if (this.t > 0.45) { this.state = 'pour'; this.t = 0; AG.events.push({ type: 'pourStart' }); } }
      else if (this.state === 'pour') {
        tx = p.x; ty = p.y; ta = this.POUR_ANG;
        if (!this.hold) this.pourT -= dt;
        if (this.pourT <= 0) { this.state = 'back'; this.t = 0; AG.events.push({ type: 'pourEnd' }); }
      } else if (this.state === 'back') { if (this.t > 0.6) this.state = 'rest'; }
      var k = this.state === 'rest' ? 6 : 7;
      this.x = U.approach(this.x, tx, k, dt); this.y = U.approach(this.y, ty, k, dt); this.ang = U.approach(this.ang, ta, 6, dt);
      if (this.state === 'rest' && this.hint > 0) this.y += Math.sin(this.t * 6) * 3;
      /* 水滴 */
      var pouring = this.state === 'pour' && this.ang < this.POUR_ANG * 0.6;
      this.pouring = pouring;
      if (pouring) {
        var ca = Math.cos(this.ang), sa = Math.sin(this.ang);
        var rx = this.x + this.roseX * ca - this.roseY * sa, ry = this.y + this.roseX * sa + this.roseY * ca;
        this.rx = rx; this.ry = ry;
        var n = Math.round(130 * dt * (V.H / 1024 + 0.4));
        var dx0 = -Math.cos(0.62), dy0 = -Math.sin(0.62);
        var dxr = dx0 * ca - dy0 * sa, dyr = dx0 * sa + dy0 * ca;
        for (var i = 0; i < n; i++) {
          var sp = U.rand(-1, 1), v0 = U.rand(120, 220) * V.H / 1024, pr = U.rand(-1, 1) * this.size * 0.11;
          this.drops.push({ x: rx - dyr * pr, y: ry + dxr * pr, vx: dxr * v0 - dyr * sp * 40, vy: dyr * v0 + dxr * sp * 40, l: 0 });
        }
      }
      var P = AG.pot, soilYs = cam.py(P.soilY, 0), cx = cam.px(0, 0) + P.slideX(), rr = P.r(P.soilY) * cam.s;
      var gy = 1500 * V.H / 1024;
      for (var j = this.drops.length - 1; j >= 0; j--) {
        var d = this.drops[j];
        d.vy += gy * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.l += dt;
        var inPot = Math.abs(d.x - cx) < rr * 0.98;
        var hitY = inPot ? soilYs + (U.hash(j) - 0.5) * rr * cam.sinT * 1.4 : cam.py(P.deckY, 6);
        if (d.y > hitY || d.l > 2.5) {
          if (Math.random() < 0.35) this.splash.push({ x: d.x, y: hitY, vx: U.rand(-60, 60), vy: U.rand(-140, -50), l: 0 });
          this.drops.splice(j, 1);
        }
      }
      for (var s2 = this.splash.length - 1; s2 >= 0; s2--) {
        var q = this.splash[s2]; q.vy += gy * 0.7 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.l += dt;
        if (q.l > 0.35) this.splash.splice(s2, 1);
      }
    },
    draw: function (ctx) {
      /* 水 */
      var sc = V.H / 1024;
      if (this.drops.length) {
        ctx.strokeStyle = 'rgba(210,235,255,0.75)'; ctx.lineWidth = 2.2 * sc + 0.6; ctx.lineCap = 'round';
        ctx.beginPath();
        for (var i = 0; i < this.drops.length; i++) { var d = this.drops[i]; ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.vx * 0.018, d.y - d.vy * 0.018); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (i = 0; i < this.drops.length; i += 3) { var e = this.drops[i]; ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - e.vx * 0.008, e.y - e.vy * 0.008); }
        ctx.stroke();
      }
      if (this.splash.length) {
        ctx.fillStyle = 'rgba(220,240,255,0.7)';
        for (var j = 0; j < this.splash.length; j++) { var s = this.splash[j]; ctx.beginPath(); ctx.arc(s.x, s.y, 1.6 * sc + 0.5, 0, TAU); ctx.fill(); }
      }
      /* 合図 */
      if (this.hint > 0 && this.state === 'rest') AG.drawHint(ctx, this.x, this.y - this.size * 0.1, this.size * 0.75, this.t);
      /* 影 */
      if (this.state === 'rest') {
        ctx.fillStyle = 'rgba(40,26,14,0.28)'; ctx.beginPath(); ctx.ellipse(this.x + this.size * 0.1, this.y + this.size * 0.36, this.size * 0.5, this.size * 0.08, 0, 0, TAU); ctx.fill();
      }
      ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.ang);
      ctx.drawImage(this.img, -this.ox, -this.oy, this.iw, this.ih);
      ctx.restore();
    }
  };

  /* ---------- 合図（やわらかく光る輪） ---------- */
  AG.drawHint = function (ctx, x, y, r, t) {
    var k = (t * 0.8) % 1;
    for (var i = 0; i < 2; i++) {
      var kk = (k + i * 0.5) % 1, rr = r * (0.75 + kk * 0.5), a = (1 - kk) * 0.55;
      ctx.strokeStyle = 'rgba(255,252,220,' + a.toFixed(3) + ')'; ctx.lineWidth = r * 0.08 * (1 - kk) + 2;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke();
    }
    var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,250,210,0.18)'); gr.addColorStop(1, 'rgba(255,250,210,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  };

  /* ---------- 種袋 ---------- */
  var Packs = AG.packs = {
    show: 0, target: 0, items: [], imgs: [], hint: 0, t: 0, flyers: [],
    counts: [0, 0, 0, 0, 0], special: [0, 0, 0, 0, 0],
    init: function () {
      try {
        var s = JSON.parse(g.localStorage.getItem('f17_seeds') || 'null');
        if (s && s.c) { this.counts = s.c; this.special = s.sp || [0, 0, 0, 0, 0]; }
      } catch (e) {}
      this.build();
    },
    save: function () { try { g.localStorage.setItem('f17_seeds', JSON.stringify({ c: this.counts, sp: this.special })); } catch (e) {} },
    /* 2つの並べ方：mode 0 = はじめに大きく横一列、mode 1 = 左下の角に小さく扇形に重ねる */
    mode: 0, modeT: 0,
    layout: function () {
      var W = V.W, H = V.H, pw = Math.min(W * 0.1, H * 0.13), ph = pw * 1.42, gap = pw * 0.22;
      var x0 = W * 0.04;
      var y = H - ph * 0.62 - H * 0.025;
      this.pw = pw; this.ph = ph;
      var ms = 0.7, mpw = pw * ms, mph = ph * ms, mx0 = W * 0.03 + mpw * 0.55, my = H - mph * 0.56 - H * 0.02;
      for (var i = 0; i < 5; i++) {
        var it = this.items[i] || (this.items[i] = { i: i, bob: 0, press: 0 });
        it.bx = x0 + pw / 2 + i * (pw + gap); it.by = y;
        it.mx = mx0 + i * mpw * 0.66; it.my = my + Math.abs(i - 2) * mph * 0.03; it.mr = (i - 2) * 0.07;
      }
      this.place();
    },
    place: function () {
      var k = U.easeInOut(this.mode);
      for (var i = 0; i < 5; i++) {
        var it = this.items[i];
        it.x = U.lerp(it.bx, it.mx, k); it.y = U.lerp(it.by, it.my, k);
        it.s = U.lerp(1, 0.7, k); it.rot = U.lerp((i - 2) * 0.03, it.mr, k);
      }
    },
    build: function () {
      this.layout();
      var pw = this.pw, ph = this.ph, dpr = V.dpr;
      for (var i = 0; i < 5; i++) {
        var c = U.makeCanvas(pw * dpr, ph * dpr), x = c.getContext('2d');
        x.scale(dpr, dpr);
        /* 紙袋 */
        var pg = x.createLinearGradient(0, 0, pw, 0);
        pg.addColorStop(0, 'rgb(236,228,210)'); pg.addColorStop(0.5, 'rgb(250,246,236)'); pg.addColorStop(1, 'rgb(222,212,192)');
        x.fillStyle = pg; x.fillRect(0, 0, pw, ph);
        x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(0, 0, pw, ph * 0.12);
        x.strokeStyle = 'rgba(120,100,70,0.35)'; x.lineWidth = 1; x.strokeRect(0.5, 0.5, pw - 1, ph - 1);
        x.beginPath(); x.moveTo(0, ph * 0.12); x.lineTo(pw, ph * 0.12); x.stroke();
        /* 絵：花と葉（同じ部品で描く） */
        var bgc = AG.FLOWER_COLORS[i].limb;
        var lg = x.createRadialGradient(pw / 2, ph * 0.45, 2, pw / 2, ph * 0.45, pw * 0.6);
        lg.addColorStop(0, 'rgba(255,255,255,0.9)'); lg.addColorStop(1, U.rgb(U.mix(bgc, [255, 255, 255], 0.75), 0.9));
        x.fillStyle = lg; x.fillRect(pw * 0.08, ph * 0.17, pw * 0.84, ph * 0.56);
        var set = AG.leafSpr.sets[2], sp = set.lit[1];
        x.save(); x.translate(pw * 0.3, ph * 0.5); x.rotate(2.3); x.scale(pw * 0.42 / sp.k, pw * 0.42 / sp.k); x.drawImage(sp.c, -sp.ox, -sp.oy); x.restore();
        x.save(); x.translate(pw * 0.72, ph * 0.56); x.rotate(-2.2); x.scale(pw * 0.36 / sp.k, pw * 0.36 / sp.k); x.drawImage(sp.c, -sp.ox, -sp.oy); x.restore();
        var fr = AG.flowerMesh.render({ t: 1, w: 0, e: 0, b: 1, C: AG.FLOWER_COLORS[i], variety: 0, seed: 1, R: 5, ph: 0 }, U.norm3({ x: 0.05, y: 0.25, z: 0.97 }), pw * 0.075 * dpr, 60);
        x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
        x.drawImage(fr.c, pw / 2 * dpr - fr.ox - pw * 0.02 * dpr, ph * 0.42 * dpr - fr.oy + pw * 0.06 * dpr);
        x.restore();
        /* 下の小窓 */
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.strokeStyle = 'rgba(120,100,70,0.35)';
        x.beginPath(); x.rect(pw * 0.14, ph * 0.78, pw * 0.72, ph * 0.15); x.fill(); x.stroke();
        this.imgs[i] = c;
      }
    },
    hit: function (x, y) {
      if (this.show < 0.6) return -1;
      var best = -1, bd = 1e9;
      /* 重なっているときは上（右）にあるものを優先 */
      for (var i = 4; i >= 0; i--) {
        var it = this.items[i], dx = Math.abs(x - it.x), dy = Math.abs(y - (it.y + this.off()));
        var hw = this.pw * it.s * (this.mode > 0.5 ? 0.5 : 0.75), hh = this.ph * it.s * 0.7;
        if (dx < hw && dy < hh) {
          if (this.mode > 0.5) return i;
          var d = dx + dy; if (d < bd) { bd = d; best = i; }
        }
      }
      return best;
    },
    off: function () { return (1 - U.easeOut(this.show)) * this.ph * 1.4; },
    /* 位置の切りかえは、かくれているあいだに */
    setMode: function (m) { this.modeT = m; },
    update: function (dt) {
      this.t += dt; this.show = U.approach(this.show, this.target, 5, dt); this.hint = Math.max(0, this.hint - dt);
      if (this.mode !== this.modeT) { this.mode = this.show < 0.05 ? this.modeT : U.approach(this.mode, this.modeT, 4, dt); if (Math.abs(this.mode - this.modeT) < 0.002) this.mode = this.modeT; this.place(); }
      for (var i = 0; i < this.items.length; i++) { var it = this.items[i]; it.press = Math.max(0, it.press - dt * 2); }
      for (var j = this.flyers.length - 1; j >= 0; j--) {
        var f = this.flyers[j]; f.t += dt / f.dur;
        if (f.t >= 1) { this.flyers.splice(j, 1); if (f.done) f.done(); }
      }
    },
    /* 種が袋へ飛んでいく */
    fly: function (x, y, ci, delay, special, done) {
      var it = this.items[ci];
      this.flyers.push({ x0: x, y0: y, ci: ci, t: -delay, dur: 1.0, sp: special, done: done, rot: Math.random() * 6 });
    },
    draw: function (ctx) {
      if (this.show < 0.02 && !this.flyers.length) return;
      var off = this.off(), pw = this.pw, ph = this.ph;
      for (var i = 0; i < 5; i++) {
        var it = this.items[i], x = it.x, y = it.y + off + it.press * 6;
        if (this.show < 0.02) continue;
        var bob = this.hint > 0 ? Math.sin(this.t * 5 + i * 0.9) * 4 : 0;
        ctx.fillStyle = 'rgba(30,20,10,0.25)'; ctx.beginPath(); ctx.ellipse(x + 4, y + ph * 0.5 * it.s, pw * 0.55 * it.s, ph * 0.06 * it.s, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(x, y + bob); ctx.rotate(it.rot); ctx.scale(it.s, it.s);
        ctx.drawImage(this.imgs[i], -pw / 2, -ph / 2, pw, ph);
        /* 小窓の種 */
        var n = Math.min(12, this.counts[i]);
        for (var k = 0; k < n; k++) {
          var sx = -pw * 0.3 + (k % 6) * pw * 0.11, sy = ph * 0.3 + Math.floor(k / 6) * ph * 0.055;
          AG.drawSeedShape(ctx, sx, sy, pw * 0.04, k * 1.7, 0, 0, null);
        }
        if (this.special[i] > 0) {
          var tw = 0.5 + 0.5 * Math.sin(this.t * 4 + i);
          ctx.fillStyle = 'rgba(255,240,160,' + (0.5 + tw * 0.5).toFixed(2) + ')';
          AG.drawSparkle(ctx, pw * 0.36, ph * 0.33, pw * 0.09 * (0.7 + tw * 0.3));
        }
        ctx.restore();
        if (this.hint > 0) AG.drawHint(ctx, x, y + bob, pw * 0.85 * it.s, this.t + i * 0.2);
      }
      /* 飛んでいる種 */
      for (var j = 0; j < this.flyers.length; j++) {
        var f = this.flyers[j]; if (f.t < 0) continue;
        var t = U.easeInOut(f.t), tt = this.items[f.ci];
        var tx = tt.x, ty = tt.y + off + ph * 0.3 * tt.s;
        var fx = U.lerp(f.x0, tx, t), fy = U.lerp(f.y0, ty, t) - Math.sin(t * PI) * V.H * 0.18;
        AG.drawSeedShape(ctx, fx, fy, Math.max(5, pw * 0.06), f.rot + t * 8, 0, 0, null);
        if (f.sp) { ctx.fillStyle = 'rgba(255,240,160,0.9)'; AG.drawSparkle(ctx, fx, fy, pw * 0.12); }
      }
    }
  };

  AG.drawSparkle = function (ctx, x, y, r) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var a = i / 8 * TAU, rr = i % 2 ? r * 0.28 : r; if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  };

  /* ---------- 支柱えらび ---------- */
  var Pick = AG.supportPick = {
    show: 0, target: 0, t: 0, hint: 0, items: [],
    layout: function () {
      var W = V.W, H = V.H, h = H * 0.3;
      this.h = h;
      var xs = [W * 0.075, W * 0.175, W * 0.3];
      this.items = [{ type: 'pole', x: xs[0] }, { type: 'lantern', x: xs[1] }, { type: 'fan', x: xs[2] }];
      for (var i = 0; i < 3; i++) this.items[i].y = H * 0.93;
    },
    hit: function (x, y) {
      if (this.show < 0.6) return null;
      var best = null, bd = 1e9;
      for (var i = 0; i < 3; i++) {
        var it = this.items[i], dx = Math.abs(x - it.x), dy = y - (it.y - this.h * 0.45);
        if (dx < V.W * 0.055 && Math.abs(dy) < this.h * 0.62) { if (dx < bd) { bd = dx; best = it.type; } }
      }
      if (!best && x < V.W * 0.36 && y > V.H * 0.45) {
        for (i = 0; i < 3; i++) { var d2 = Math.abs(x - this.items[i].x); if (d2 < bd) { bd = d2; best = this.items[i].type; } }
      }
      return best;
    },
    update: function (dt) { this.t += dt; this.show = U.approach(this.show, this.target, 4, dt); this.hint = Math.max(0, this.hint - dt); },
    draw: function (ctx) {
      if (this.show < 0.02) return;
      var off = (1 - U.easeOut(this.show)) * V.H * 0.5;
      for (var i = 0; i < 3; i++) {
        var it = this.items[i], x = it.x, y = it.y + off;
        var bob = this.hint > 0 ? Math.sin(this.t * 4 + i) * 4 : 0;
        /* 小さな台 */
        ctx.fillStyle = 'rgba(40,26,14,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 4, V.W * 0.04, V.H * 0.012, 0, 0, TAU); ctx.fill();
        AG.drawSupportIcon(ctx, it.type, x, y + bob, this.h * 0.85, this.t);
        if (this.hint > 0) AG.drawHint(ctx, x, y - this.h * 0.42 + bob, this.h * 0.45, this.t + i * 0.3);
      }
    }
  };
})(window);
