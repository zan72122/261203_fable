/* アサガオ — 空・太陽・雲・遠景（画面に固定。ピントの外なのでぼかす） */
(function (g) {
  'use strict';
  /* 縮めては広げる をくり返すぼかし（ctx.filter を使わない） */
  function blurCanvas(src, steps) {
    var w = src.width, h = src.height, cur = src, list = [], i;
    for (i = 0; i < steps; i++) {
      w = Math.max(2, Math.round(w / 2)); h = Math.max(2, Math.round(h / 2));
      var d = AG.U.makeCanvas(w, h), dx = d.getContext('2d');
      dx.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in dx) dx.imageSmoothingQuality = 'high';
      dx.drawImage(cur, 0, 0, w, h); list.push(d); cur = d;
    }
    for (i = list.length - 2; i >= -1; i--) {
      var tw = i >= 0 ? list[i].width : src.width, th = i >= 0 ? list[i].height : src.height;
      var e = AG.U.makeCanvas(tw, th), ex = e.getContext('2d');
      ex.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in ex) ex.imageSmoothingQuality = 'high';
      ex.drawImage(cur, 0, 0, tw, th); cur = e;
    }
    return cur;
  }
  var AG = g.AG, U = AG.U, V = AG.view;

  /* 一日の時刻 dayT: 0 夜明け / 0.12 朝 / 0.45 昼 / 0.78 夕方 / 0.86〜0.98 夜 */
  var KEYS = [
    { t: 0.00, top: [70, 86, 150], hor: [250, 186, 150], amb: 0.55, warm: 0.6 },
    { t: 0.07, top: [72, 128, 214], hor: [244, 214, 190], amb: 0.85, warm: 0.3 },
    { t: 0.16, top: [60, 132, 226], hor: [190, 224, 248], amb: 1.0, warm: 0.05 },
    { t: 0.45, top: [46, 118, 222], hor: [172, 212, 246], amb: 1.0, warm: 0.0 },
    { t: 0.70, top: [58, 118, 206], hor: [214, 212, 220], amb: 0.95, warm: 0.15 },
    { t: 0.79, top: [72, 84, 150], hor: [255, 168, 110], amb: 0.7, warm: 0.7 },
    { t: 0.86, top: [16, 24, 62], hor: [46, 52, 96], amb: 0.32, warm: 0.1 },
    { t: 0.97, top: [12, 18, 48], hor: [34, 42, 84], amb: 0.28, warm: 0.0 },
    { t: 1.00, top: [70, 86, 150], hor: [250, 186, 150], amb: 0.55, warm: 0.6 }
  ];

  function sample(t) {
    t = ((t % 1) + 1) % 1;
    for (var i = 0; i < KEYS.length - 1; i++) {
      var a = KEYS[i], b = KEYS[i + 1];
      if (t >= a.t && t <= b.t) {
        var k = U.smooth((t - a.t) / (b.t - a.t));
        return { top: U.mix(a.top, b.top, k), hor: U.mix(a.hor, b.hor, k), amb: U.lerp(a.amb, b.amb, k), warm: U.lerp(a.warm, b.warm, k) };
      }
    }
    return KEYS[0];
  }

  var S = AG.sky = {
    dayT: 0.14, land: null, stars: null, cloudSpr: [], clouds: [], sun: { x: 0, y: 0, r: 40 },
    moon: { x: 0, y: 0 }, cover: 0, beam: 0, beamT: 0, nightK: 0, amb: 1, warm: 0, col: null,
    blockerT: 22, blocker: null,

    init: function () {
      this.buildLand();
      this.buildStars();
      if (!this.cloudSpr.length) for (var i = 0; i < 4; i++) this.cloudSpr.push(this.buildCloud(i));
      if (!this.clouds.length) {
        this.clouds.push(this.newCloud(0.42, 0.10, 0, 1.0));
        this.clouds.push(this.newCloud(0.78, 0.2, 1, 0.8));
        this.clouds.push(this.newCloud(1.05, 0.07, 2, 0.9));
      }
    },

    newCloud: function (fx, fy, k, sc) {
      return { x: fx * V.W, y: fy * V.H, k: k % 4, sc: sc, vx: U.rand(4, 9) * (Math.random() < 0.5 ? -1 : 1), push: 0, blocker: false, a: 1 };
    },

    /* 遠景：半分の解像度で描き、縮小と拡大をくり返してやわらかくぼかす（レンズの被写界深度） */
    buildLand: function () {
      var W = V.W, H = V.H, q = 0.5;
      var c = U.makeCanvas(W * q, H * q), x = c.getContext('2d');
      x.scale(q, q);
      var rnd = U.rng(7);
      var hor = H * 0.6, i, j, k;
      /* 木々：小さな葉のかたまりを重ねて樹冠をつくる（上が明るく、下が暗い） */
      function crown(tx, ty, r, far) {
        var n = far ? 16 : 26;
        var dark = far ? [96, 128, 132] : [34, 70, 44], mid = far ? [122, 154, 152] : [62, 108, 64], lit = far ? [156, 184, 176] : [122, 166, 96];
        x.fillStyle = U.rgb(dark);
        x.beginPath(); x.ellipse(tx, ty + r * 0.1, r * 1.05, r * 0.92, 0, 0, U.TAU); x.fill();
        x.fillRect(tx - r * 1.05, ty + r * 0.1, r * 2.1, hor - ty + 8);
        for (k = 0; k < n; k++) {
          var a = rnd() * U.TAU, d = Math.sqrt(rnd()) * r * 0.8;
          var bx = tx + Math.cos(a) * d * 1.1, by = ty + Math.sin(a) * d * 0.9 - r * 0.08;
          var br = r * (0.22 + rnd() * 0.22);
          var up = U.clamp(0.5 - (by - ty) / (r * 1.6) + (tx - bx) / (r * 4), 0, 1);
          var col = up > 0.5 ? U.mix(mid, lit, (up - 0.5) * 2) : U.mix(dark, mid, up * 2);
          col = U.mul(col, 0.92 + rnd() * 0.16);
          x.fillStyle = U.rgb(col);
          x.beginPath(); x.arc(bx, by, br, 0, U.TAU); x.fill();
        }
      }
      var top = hor;
      for (j = 0; j < 2; j++) {
        var far = j === 0;
        for (i = 0; i < (far ? 14 : 12); i++) {
          var tx = (i + rnd() * 0.8) / (far ? 14 : 12) * W * 1.1 - W * 0.05;
          var ty = hor - (far ? rnd() * H * 0.14 + H * 0.12 : rnd() * H * 0.1 + H * 0.07);
          var r = (far ? 50 : 70) + rnd() * (far ? 50 : 60);
          crown(tx, ty, r, far); top = Math.min(top, ty - r * 1.2);
        }
      }
      /* 生け垣と庭 */
      var gl = x.createLinearGradient(0, hor - 30, 0, H);
      gl.addColorStop(0, 'rgb(70,120,66)'); gl.addColorStop(0.25, 'rgb(98,150,80)'); gl.addColorStop(1, 'rgb(120,160,92)');
      x.fillStyle = gl; x.fillRect(0, hor - 6, W, H - hor + 6);
      for (i = 0; i < 60; i++) {
        var hx = rnd() * W, hy = hor - 6 + rnd() * 16, hr = 16 + rnd() * 26;
        var up2 = rnd();
        x.fillStyle = U.rgb(U.mix([52, 98, 56], [118, 164, 92], up2 * 0.8));
        x.beginPath(); x.arc(hx, hy - hr * 0.3, hr, 0, U.TAU); x.fill();
      }
      /* 芝のむら */
      for (i = 0; i < 50; i++) {
        var lx = rnd() * W, ly = hor + 20 + rnd() * (H - hor), lr = 30 + rnd() * 70;
        x.fillStyle = rnd() < 0.5 ? 'rgba(140,180,100,0.18)' : 'rgba(60,100,50,0.15)';
        x.beginPath(); x.ellipse(lx, ly, lr * 2, lr * 0.5, 0, 0, U.TAU); x.fill();
      }
      /* 遠くの花（ぼけた色の点） */
      var fl = [[240, 120, 140], [250, 220, 120], [255, 255, 255], [200, 120, 220]];
      for (i = 0; i < 30; i++) {
        var fx = rnd() * W, fy = hor + 10 + rnd() * H * 0.2, fc = fl[i % 4];
        x.fillStyle = U.rgb(fc, 0.5); x.beginPath(); x.arc(fx, fy, 6 + rnd() * 8, 0, U.TAU); x.fill();
      }
      this.land = blurCanvas(c, 4);
      /* 木もれ日の玉ぼけ（ごく控えめに、木の上だけ） */
      var b = U.makeCanvas(W * 0.5, H * 0.5), bx = b.getContext('2d');
      bx.scale(0.5, 0.5);
      for (i = 0; i < 16; i++) {
        var px = rnd() * W, py = hor - H * 0.2 + rnd() * H * 0.16, pr = 8 + rnd() * 16;
        var bg = bx.createRadialGradient(px, py, 0, px, py, pr);
        bg.addColorStop(0, 'rgba(255,250,220,0.10)'); bg.addColorStop(0.8, 'rgba(255,250,220,0.12)'); bg.addColorStop(1, 'rgba(255,250,220,0)');
        bx.fillStyle = bg; bx.beginPath(); bx.arc(px, py, pr, 0, U.TAU); bx.fill();
      }
      /* 遠景と玉ぼけは一枚にまとめておく（毎フレームの重ね塗りを減らす） */
      var lx = this.land.getContext('2d');
      lx.globalCompositeOperation = 'lighter'; lx.globalAlpha = 0.7;
      lx.drawImage(b, 0, 0, this.land.width, this.land.height);
      lx.globalCompositeOperation = 'source-over'; lx.globalAlpha = 1;
      this.bokeh = null;
      /* 木の上の空っぽの部分は描かない（毎フレームの塗りを減らす） */
      this.landTop = U.clamp(top - 40, 0, H * 0.5) / H;
    },

    buildStars: function () {
      var W = V.W, H = V.H, c = U.makeCanvas(W, H * 0.62), x = c.getContext('2d'), rnd = U.rng(31);
      for (var i = 0; i < 140; i++) {
        var sx = rnd() * W, sy = Math.pow(rnd(), 1.4) * H * 0.58, r = rnd() < 0.08 ? 1.6 : 0.6 + rnd() * 0.8;
        x.fillStyle = 'rgba(255,255,240,' + (0.4 + rnd() * 0.6).toFixed(2) + ')';
        x.beginPath(); x.arc(sx, sy, r, 0, U.TAU); x.fill();
      }
      this.stars = c;
    },

    /* 積雲：上は白く光り、底は青灰色 */
    buildCloud: function (k) {
      var w = 360, h = 190, c = U.makeCanvas(w, h), x = c.getContext('2d'), rnd = U.rng(100 + k * 17);
      x.translate(0, 18); x.scale(1, 0.9);
      var n = 16 + k * 2, i, blobs = [];
      for (i = 0; i < n; i++) {
        var t = i / (n - 1), bx = 50 + t * 260 + rnd() * 20 - 10;
        var hump = Math.sin(t * Math.PI);
        var by = 128 - hump * (30 + rnd() * 40) - rnd() * 12;
        var br = 26 + hump * 36 + rnd() * 16;
        blobs.push([bx, by, br]);
      }
      /* 影の層 */
      for (i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        var g1 = x.createRadialGradient(b[0], b[1] + b[2] * 0.3, b[2] * 0.2, b[0], b[1], b[2]);
        g1.addColorStop(0, 'rgba(176,192,214,1)'); g1.addColorStop(0.8, 'rgba(188,202,222,0.9)'); g1.addColorStop(1, 'rgba(196,208,226,0)');
        x.fillStyle = g1; x.beginPath(); x.arc(b[0], b[1], b[2], 0, U.TAU); x.fill();
      }
      /* 光の当たる上側 */
      for (i = 0; i < blobs.length; i++) {
        var b2 = blobs[i];
        var g2 = x.createRadialGradient(b2[0] - b2[2] * 0.25, b2[1] - b2[2] * 0.45, b2[2] * 0.05, b2[0], b2[1] - b2[2] * 0.15, b2[2] * 0.9);
        g2.addColorStop(0, 'rgba(255,255,255,1)'); g2.addColorStop(0.6, 'rgba(250,252,255,0.85)'); g2.addColorStop(1, 'rgba(240,246,255,0)');
        x.fillStyle = g2; x.beginPath(); x.arc(b2[0], b2[1] - b2[2] * 0.1, b2[2] * 0.9, 0, U.TAU); x.fill();
      }
      /* 平らな底 */
      x.globalCompositeOperation = 'destination-out';
      var g3 = x.createLinearGradient(0, 140, 0, 175);
      g3.addColorStop(0, 'rgba(0,0,0,0)'); g3.addColorStop(1, 'rgba(0,0,0,1)');
      x.fillStyle = g3; x.fillRect(0, 140, w, h - 140);
      x.globalCompositeOperation = 'source-over';
      return c;
    },

    sunPos: function () {
      /* 朝は左下から昇り、日中は左上、夕方は右へ沈む */
      var t = this.dayT, W = V.W, H = V.H, x, y;
      if (t < 0.16) { var k = U.easeOut(t / 0.16); x = U.lerp(0.05, 0.15, k); y = U.lerp(0.5, 0.15, k); }
      else if (t < 0.62) { var k2 = U.smooth((t - 0.16) / 0.46); x = U.lerp(0.15, 0.27, k2); y = U.lerp(0.15, 0.08, Math.sin(k2 * Math.PI) * 0.7 + k2 * 0.3); }
      else if (t < 0.84) { var k3 = U.easeIn((t - 0.62) / 0.22); x = U.lerp(0.27, 0.06, k3); y = U.lerp(0.1, 0.62, k3); }
      else { x = 0.03; y = 0.7; }
      return { x: x * W, y: y * H };
    },

    update: function (dt) {
      var s = sample(this.dayT);
      this.col = s; this.amb = s.amb; this.warm = s.warm;
      this.nightK = U.sstep(0.8, 0.88, this.dayT) * (1 - U.sstep(0.975, 1.0, this.dayT));
      var sp = this.sunPos(); this.sun.x = sp.x; this.sun.y = sp.y; this.sun.r = Math.min(V.W, V.H) * 0.045;
      this.moon.x = V.W * 0.83; this.moon.y = V.H * U.lerp(0.4, 0.13, this.nightK);
      if (this.beamT > 0) this.beamT -= dt;
      this.beam = U.approach(this.beam, this.beamT > 0 ? 1 : 0, 3, dt);
      /* 雲の移動 */
      var W = V.W, cover = 0, i;
      for (i = 0; i < this.clouds.length; i++) {
        var c = this.clouds[i];
        var w = 360 * c.sc * V.H / 1024;
        if (c.blocker && c.push === 0) {
          /* 太陽の前で止まる雲 */
          var tx = this.sun.x - w * 0.5 + w * 0.06;
          c.x = U.approach(c.x, tx, 0.6, dt);
          c.y = U.approach(c.y, this.sun.y - w * 0.3, 0.6, dt);
        } else {
          c.x += (c.vx + c.push) * dt;
          if (c.push !== 0) c.push *= Math.exp(-0.25 * dt);
          if (c.x > W + 40) { c.x = -w - 20; c.push = 0; c.blocker = false; c.y = U.rand(0.04, 0.24) * V.H; }
          if (c.x < -w - 60) { c.x = W + 20; c.push = 0; c.blocker = false; c.y = U.rand(0.04, 0.24) * V.H; }
        }
        /* 太陽との重なり */
        var cx = c.x + w * 0.5, cy = c.y + w * 0.3;
        var d = U.dist(cx, cy, this.sun.x, this.sun.y);
        var ov = 1 - U.sstep(w * 0.18, w * 0.5, d);
        cover = Math.max(cover, ov * (c.push === 0 ? 1 : U.clamp(1 - Math.abs(c.push) / 300, 0, 1)));
      }
      this.cover = U.approach(this.cover, cover, 4, dt);
      var lit = (1 - this.nightK) * U.sstep(0.0, 0.08, this.dayT < 0.9 ? this.dayT : 0) ;
      AG.light.amount = Math.max(0, Math.min(1, s.amb)) * (1 - this.cover * 0.65) * (this.dayT > 0.9 ? 0.2 : 1);
      AG.light.sunny = (1 - this.cover) * (1 - this.nightK) * (this.dayT < 0.82 ? 1 : 0);
      AG.light.warm = s.warm;
      /* 光の向き：太陽の画面位置から */
      var lx = (this.sun.x / V.W - 0.47) * 1.6, ly = 0.35 + (1 - this.sun.y / V.H) * 0.7;
      var L = AG.light.L; L.x = lx; L.y = ly; L.z = 0.55; U.norm3(L);
      return lit;
    },

    /* 雲を太陽の前へよこす */
    sendBlocker: function () {
      var best = null, bd = 1e9, i;
      for (i = 0; i < this.clouds.length; i++) {
        var c = this.clouds[i]; if (c.push !== 0) continue;
        var d = Math.abs(c.x - this.sun.x); if (d < bd) { bd = d; best = c; }
      }
      if (best) best.blocker = true;
      return best;
    },
    blockerActive: function () {
      for (var i = 0; i < this.clouds.length; i++) if (this.clouds[i].blocker && this.clouds[i].push === 0) return this.clouds[i];
      return null;
    },

    /* 空をさわる：雲なら押しのけ、太陽なら光を強める */
    tap: function (x, y) {
      var i, hitCloud = null, W = V.W;
      for (i = 0; i < this.clouds.length; i++) {
        var c = this.clouds[i], w = 360 * c.sc * V.H / 1024;
        if (x > c.x - 30 && x < c.x + w + 30 && y > c.y - 30 && y < c.y + w * 0.5 + 30) { hitCloud = c; }
      }
      var ds = U.dist(x, y, this.sun.x, this.sun.y);
      var block = this.blockerActive();
      if (block && (hitCloud === block || ds < this.sun.r * 3.2)) {
        this.blowCloud(block, x);
        return 'cloud';
      }
      if (hitCloud && ds > this.sun.r * 2.2) { this.blowCloud(hitCloud, x); return 'cloud2'; }
      if (ds < this.sun.r * 3.4 || (y < V.H * 0.3 && x < V.W * 0.4)) { this.beamT = 4.5; return 'sun'; }
      return null;
    },
    blowCloud: function (c, x) {
      c.blocker = false;
      var w = 360 * c.sc * V.H / 1024;
      var dir = (x < c.x + w * 0.5) ? 1 : -1;
      if (c.x + w * 0.5 < V.W * 0.12) dir = -1;
      c.push = dir * 520;
    },

    drawBack: function (ctx) {
      var W = V.W, H = V.H, s = this.col || sample(this.dayT);
      var gr = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      gr.addColorStop(0, U.rgb(s.top)); gr.addColorStop(1, U.rgb(s.hor));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H * 0.64);
      /* 星と月 */
      if (this.nightK > 0.02) {
        ctx.globalAlpha = this.nightK; ctx.drawImage(this.stars, 0, 0, W, H * 0.62); ctx.globalAlpha = 1;
        this.drawMoon(ctx);
      }
      this.drawSun(ctx);
      /* 雲 */
      var tint = U.mix([255, 255, 255], [255, 200, 160], s.warm * 0.8);
      for (var i = 0; i < this.clouds.length; i++) {
        var c = this.clouds[i], w = 360 * c.sc * H / 1024, h = 190 * c.sc * H / 1024;
        ctx.globalAlpha = 0.95 * (1 - this.nightK * 0.75);
        ctx.drawImage(this.cloudSpr[c.k], c.x, c.y, w, h);
      }
      ctx.globalAlpha = 1;
      if (s.warm > 0.05 || this.nightK > 0.05) {
        ctx.fillStyle = this.nightK > 0.3 ? 'rgba(20,30,70,' + (this.nightK * 0.45).toFixed(3) + ')' : U.rgb(tint, s.warm * 0.25);
        ctx.fillRect(0, 0, W, H * 0.64);
      }
      /* 遠景 */
      var lt = this.landTop || 0, lh = this.land.height, sy = Math.floor(lh * lt);
      ctx.drawImage(this.land, 0, sy, this.land.width, lh - sy, 0, H * sy / lh, W, H * (lh - sy) / lh);
      /* 遠景の明るさ */
      var dark = 1 - this.amb;
      if (dark > 0.01) {
        var dg = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.46);
        dg.addColorStop(0, 'rgba(14,22,56,0)'); dg.addColorStop(1, 'rgba(14,22,56,' + (dark * 0.85).toFixed(3) + ')');
        ctx.fillStyle = dg; ctx.fillRect(0, H * 0.3, W, H * 0.7);
      }
      if (s.warm > 0.05) {
        var wg = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.46);
        wg.addColorStop(0, 'rgba(255,150,90,0)'); wg.addColorStop(1, 'rgba(255,150,90,' + (s.warm * 0.12).toFixed(3) + ')');
        ctx.fillStyle = wg; ctx.fillRect(0, H * 0.3, W, H * 0.7);
      }
    },

    drawSun: function (ctx) {
      var x = this.sun.x, y = this.sun.y, r = this.sun.r;
      if (this.dayT > 0.86 && this.dayT < 0.985) return;
      var vis = 1 - this.cover * 0.85;
      var warm = this.warm;
      var core = U.mix([255, 253, 236], [255, 196, 120], warm);
      ctx.globalCompositeOperation = 'lighter';
      var R = r * (5 + this.beam * 3);
      var g1 = ctx.createRadialGradient(x, y, r * 0.5, x, y, R);
      g1.addColorStop(0, U.rgb(core, 0.55 * vis)); g1.addColorStop(0.25, U.rgb(U.mix(core, [255, 220, 160], 0.4), 0.18 * vis)); g1.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = g1; ctx.beginPath(); ctx.arc(x, y, R, 0, U.TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = U.rgb(core, 0.6 + 0.4 * vis);
      ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
      if (this.beam > 0.01) this.drawBeams(ctx, x, y, r);
    },

    /* 太陽をさわったときの光のすじ */
    drawBeams: function (ctx, x, y, r) {
      var t = (g.performance ? performance.now() : Date.now()) / 1000, n = 9, a = this.beam * (1 - this.cover * 0.8);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var len = Math.max(V.W, V.H) * 1.1;
      var tgt = Math.atan2(V.H * 0.55 - y, V.W * 0.45 - x);
      for (var i = 0; i < n; i++) {
        var ang = tgt + (i - (n - 1) / 2) * 0.09 + Math.sin(t * 0.4 + i) * 0.02;
        var wv = 0.025 + 0.012 * Math.sin(i * 2.3 + t * 0.7);
        var gr = ctx.createLinearGradient(x, y, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        gr.addColorStop(0, 'rgba(255,248,210,' + (0.26 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,248,210,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang - wv) * len, y + Math.sin(ang - wv) * len);
        ctx.lineTo(x + Math.cos(ang + wv) * len, y + Math.sin(ang + wv) * len); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    },

    drawMoon: function (ctx) {
      var x = this.moon.x, y = this.moon.y, r = Math.min(V.W, V.H) * 0.035, a = this.nightK;
      ctx.globalCompositeOperation = 'lighter';
      var gr = ctx.createRadialGradient(x, y, r, x, y, r * 4);
      gr.addColorStop(0, 'rgba(200,210,255,' + (0.25 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(200,210,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, U.TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgb(250,246,220)'; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(200,196,170,0.35)';
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.22, 0, U.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.3, r * 0.15, 0, U.TAU); ctx.fill();
      ctx.restore();
    },

    /* 全体にかける夜・夕方の色（植物の上から） */
    drawTint: function (ctx) {
      var W = V.W, H = V.H, dark = 1 - this.amb * (1 - this.cover * 0.3);
      if (dark > 0.01) { ctx.fillStyle = 'rgba(16,24,62,' + (dark * 0.78).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
      if (this.warm > 0.03) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = 'rgba(255,140,60,' + (this.warm * 0.35).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  };
})(window);
