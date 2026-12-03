'use strict';
// 背景：空・太陽・遠くの山と木立・野原（起動時とリサイズ時に1回だけ描く）＋流れる雲
(function () {
  var V = TP.view;

  var Scene = TP.scene = {
    bg: null, clouds: [], cloudSpr: [], glow: null, vignette: null, sunGlow: null,
    sun: { x: 0, y: 0 },

    build: function () {
      var W = V.W, H = V.H, d = V.dpr;
      this.sun.x = W * 0.83; this.sun.y = H * 0.085;
      var hz = V.horizon;
      var skyH = hz + 4;
      var sky = TP.makeCanvas(W * d, skyH * d), c = sky.getContext('2d');
      c.scale(d, d);
      this.sky = sky;
      var landTop = Math.floor(hz - H * 0.14);
      this.landTop = landTop;
      var cv = TP.makeCanvas(W * d, (H - landTop) * d);
      var r = TP.rng(12345);

      // 空
      var g = c.createLinearGradient(0, 0, 0, hz + 4);
      g.addColorStop(0, '#4f8fcf');
      g.addColorStop(0.45, '#7db3e3');
      g.addColorStop(0.85, '#c3def0');
      g.addColorStop(1, '#e2eef0');
      c.fillStyle = g; c.fillRect(0, 0, W, hz + 4);
      // 太陽のまわりのかすみ
      var sx = this.sun.x, sy = this.sun.y;
      g = c.createRadialGradient(sx, sy, 0, sx, sy, H * 0.75);
      g.addColorStop(0, 'rgba(255,255,252,1)');
      g.addColorStop(0.035, 'rgba(255,255,250,0.95)');
      g.addColorStop(0.06, 'rgba(255,255,248,0.6)');
      g.addColorStop(0.15, 'rgba(250,252,252,0.32)');
      g.addColorStop(0.35, 'rgba(240,248,252,0.12)');
      g.addColorStop(0.7, 'rgba(240,248,252,0.03)');
      g.addColorStop(1, 'rgba(240,248,252,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, hz + 4);
      c = cv.getContext('2d');
      c.scale(d, d);
      c.translate(0, -landTop);

      // 遠くの山（青くかすむ）
      var far = TP.makeCanvas(W * d / 2, (hz + 10) * d / 2), fc = far.getContext('2d');
      fc.scale(d / 2, d / 2);
      var ridge = function (yBase, amp, freq, col, seed) {
        var rr = TP.rng(seed);
        var ph = [rr() * 10, rr() * 10, rr() * 10];
        fc.beginPath(); fc.moveTo(0, hz + 10);
        for (var x = 0; x <= W; x += 6) {
          var y = yBase - amp * (0.55 * Math.sin(x * freq + ph[0]) + 0.3 * Math.sin(x * freq * 2.3 + ph[1]) + 0.15 * Math.sin(x * freq * 5.1 + ph[2]));
          fc.lineTo(x, y);
        }
        fc.lineTo(W, hz + 10); fc.closePath();
        fc.fillStyle = col; fc.fill();
      };
      ridge(hz - H * 0.055, H * 0.035, 0.004, 'rgba(150,182,206,0.85)', 3);
      ridge(hz - H * 0.025, H * 0.022, 0.007, 'rgba(126,164,170,0.9)', 7);
      // 木立：いくつもの葉のかたまりでできた樹冠（右上から光）。奥の列は青くかすむ
      var rows = [
        { n: 1.0, y: hz - H * 0.018, sz: 0.75, col: [118, 152, 136], hl: [196, 214, 196], sh: [92, 122, 120], cone: 0.1 },
        { n: 1.0, y: hz + 1, sz: 1.0, col: [86, 128, 82], hl: [176, 204, 140], sh: [56, 90, 66], cone: 0.12 }
      ];
      for (var ri = 0; ri < rows.length; ri++) {
        var row = rows[ri];
        var trees = [];
        for (var x = -40; x < W + 40;) {
          var big = r() < 0.22;
          var rad = (big ? 20 + r() * 26 : 9 + r() * 14) * V.k * row.sz;
          var cone = !big && r() < row.cone;
          trees.push({ x: x, y: row.y - rad * (0.2 + r() * 0.5), r: rad, c: r(), cone: cone, h: rad * (cone ? 1.6 + r() * 0.5 : 1) });
          x += rad * (0.9 + r() * 0.9);
        }
        for (var i = 0; i < trees.length; i++) {
          var t = trees[i];
          var base = TP.mix(row.col, row.sh, t.c * 0.4);
          if (t.cone) {
            // 針葉樹
            // 針葉樹：枝の段がある細い形
            var steps = 5, tw = t.r * 0.7;
            for (var side = 0; side < 2; side++) {
              fc.fillStyle = side ? TP.rgb(TP.mix(base, row.hl, 0.22)) : TP.rgb(TP.mix(base, row.sh, 0.35));
              fc.beginPath(); fc.moveTo(t.x, row.y - t.h);
              for (var q2 = 1; q2 <= steps; q2++) {
                var yy2 = row.y - t.h + t.h * q2 / steps, ww2 = tw * q2 / steps;
                var sgn = side ? 1 : -1;
                fc.lineTo(t.x + sgn * ww2, yy2 - t.h * 0.04);
                fc.lineTo(t.x + sgn * ww2 * 0.72, yy2 - t.h * 0.02);
              }
              fc.lineTo(t.x, row.y + 2); fc.closePath(); fc.fill();
            }
            continue;
          }
          var nb = 6 + ((r() * 6) | 0), blobs = [];
          for (var j = 0; j < nb; j++) {
            var aa = r() * 6.283, rr = Math.sqrt(r()) * t.r * 0.62;
            blobs.push({ x: t.x + Math.cos(aa) * rr, y: t.y + Math.sin(aa) * rr * 0.8, r: t.r * (0.38 + r() * 0.3) });
          }
          // 陰の層 → 本体 → 光の層
          fc.fillStyle = TP.rgb(TP.mix(base, row.sh, 0.6));
          fc.beginPath();
          for (j = 0; j < nb; j++) { fc.moveTo(blobs[j].x - 2 + blobs[j].r, blobs[j].y + 3); fc.arc(blobs[j].x - 2, blobs[j].y + 3, blobs[j].r, 0, 6.2832); }
          fc.fill();
          fc.fillStyle = TP.rgb(base);
          fc.beginPath();
          for (j = 0; j < nb; j++) { fc.moveTo(blobs[j].x + blobs[j].r * 0.92, blobs[j].y); fc.arc(blobs[j].x, blobs[j].y, blobs[j].r * 0.92, 0, 6.2832); }
          fc.fill();
          fc.fillStyle = TP.rgb(TP.mix(base, row.hl, 0.45), 0.8);
          fc.beginPath();
          for (j = 0; j < nb; j++) {
            if (blobs[j].x < t.x - t.r * 0.2 || blobs[j].y > t.y + t.r * 0.2) continue;
            var hx = blobs[j].x + blobs[j].r * 0.25, hy = blobs[j].y - blobs[j].r * 0.3, hr = blobs[j].r * 0.55;
            fc.moveTo(hx + hr, hy); fc.arc(hx, hy, hr, 0, 6.2832);
          }
          fc.fill();
        }
        // 木の根元の暗がり
        g = fc.createLinearGradient(0, row.y - 6, 0, row.y + 3);
        g.addColorStop(0, 'rgba(40,70,50,0)'); g.addColorStop(1, 'rgba(40,70,50,0.35)');
        fc.fillStyle = g; fc.fillRect(0, row.y - 6, W, 9);
      }
      // かすみ
      g = fc.createLinearGradient(0, hz - H * 0.12, 0, hz + 6);
      g.addColorStop(0, 'rgba(226,238,242,0)');
      g.addColorStop(1, 'rgba(226,238,240,0.55)');
      fc.fillStyle = g; fc.fillRect(0, hz - H * 0.12, W, H * 0.12 + 10);
      c.drawImage(far, 0, 0, W, hz + 10);

      // 野原の地面
      g = c.createLinearGradient(0, hz, 0, H);
      g.addColorStop(0, '#c6d79a');
      g.addColorStop(0.08, '#a9c873');
      g.addColorStop(0.3, '#86b04d');
      g.addColorStop(0.7, '#5f9535');
      g.addColorStop(1, '#4a7d28');
      c.fillStyle = g; c.fillRect(0, hz, W, H - hz);
      // 日なたと日かげのまだら
      for (i = 0; i < 26; i++) {
        var py = hz + (H - hz) * Math.pow(r(), 1.3);
        var zz = V.zFromGroundY(py);
        var rw = (260 + r() * 400) / zz, rh = rw * (0.08 + 0.1 / zz);
        c.fillStyle = r() < 0.55 ? 'rgba(220,236,150,0.07)' : 'rgba(30,70,20,0.06)';
        c.beginPath(); c.ellipse(r() * W, py, rw, rh, 0, 0, 6.2832); c.fill();
      }
      // 草の筋（遠くは細かく、近くは大きく）
      var cols = ['rgba(70,120,40,0.55)', 'rgba(110,160,60,0.5)', 'rgba(150,190,90,0.45)', 'rgba(52,96,30,0.5)', 'rgba(184,206,120,0.4)'];
      var paths = [];
      for (i = 0; i < cols.length; i++) paths.push(new Path2D());
      var N = Math.round(11000 * (W * H) / (1194 * 834));
      for (i = 0; i < N; i++) {
        var y0 = hz + 2 + (H - hz) * r();
        var z = V.zFromGroundY(y0);
        var hh = (10 + r() * 16) / z, ww = Math.max(0.5, 2.6 / z);
        var x0 = r() * W, lean = (r() - 0.5) * hh * 0.5;
        var p = paths[(r() * cols.length) | 0];
        p.moveTo(x0 - ww, y0);
        p.quadraticCurveTo(x0 + lean * 0.3, y0 - hh * 0.6, x0 + lean, y0 - hh);
        p.quadraticCurveTo(x0 + lean * 0.3 + ww * 0.4, y0 - hh * 0.6, x0 + ww, y0);
      }
      for (i = 0; i < cols.length; i++) { c.fillStyle = cols[i]; c.fill(paths[i]); }
      // 小さな草花（シロツメクサ・オオイヌノフグリ・ホトケノザ）
      for (i = 0; i < 200; i++) {
        y0 = hz + 4 + (H - hz) * Math.pow(r(), 0.8);
        z = V.zFromGroundY(y0);
        var rr2 = (3.2 + r() * 2) / z;
        x0 = r() * W;
        var kind = r();
        if (kind < 0.12) {
          // シロツメクサ：白い玉
          var cg = c.createRadialGradient(x0 + rr2 * 0.3, y0 - rr2 * 1.4, 0, x0, y0 - rr2, rr2 * 1.2);
          cg.addColorStop(0, 'rgba(250,250,240,0.8)'); cg.addColorStop(1, 'rgba(206,214,186,0.7)');
          c.fillStyle = cg; c.beginPath(); c.arc(x0, y0 - rr2, rr2, 0, 6.2832); c.fill();
        } else if (kind < 0.7) {
          // オオイヌノフグリ：小さな青
          c.fillStyle = 'rgba(96,130,220,0.9)';
          c.beginPath(); c.arc(x0, y0 - rr2 * 0.3, rr2 * 0.55, 0, 6.2832); c.fill();
          c.fillStyle = 'rgba(240,246,255,0.9)';
          c.beginPath(); c.arc(x0, y0 - rr2 * 0.3, rr2 * 0.18, 0, 6.2832); c.fill();
        } else {
          // ホトケノザ：赤むらさき
          c.fillStyle = 'rgba(190,90,150,0.85)';
          c.beginPath(); c.ellipse(x0, y0 - rr2 * 1.2, rr2 * 0.3, rr2 * 0.75, 0.2, 0, 6.2832); c.fill();
        }
      }
      // 地平線ちかくのかすみ
      g = c.createLinearGradient(0, hz - 2, 0, hz + H * 0.07);
      g.addColorStop(0, 'rgba(232,240,236,0.65)');
      g.addColorStop(1, 'rgba(232,240,236,0)');
      c.fillStyle = g; c.fillRect(0, hz - 2, W, H * 0.07 + 2);
      this.bg = cv;

      // 雲
      this.cloudSpr = [];
      for (i = 0; i < 4; i++) this.cloudSpr.push(this.makeCloud(i));
      this.clouds = [];
      var cr = TP.rng(77);
      for (i = 0; i < 5; i++) {
        this.clouds.push({ x: cr() * W * 1.2 - W * 0.1, y: H * (0.04 + cr() * 0.17), s: 0.55 + cr() * 0.6, k: i % 4, v: 3 + cr() * 4 });
      }

      // ふわっとした光（綿毛のまわり）
      var gs = 64;
      this.glow = TP.makeCanvas(gs, gs);
      var gc = this.glow.getContext('2d');
      g = gc.createRadialGradient(gs / 2, gs / 2, 0, gs / 2, gs / 2, gs / 2);
      g.addColorStop(0, 'rgba(255,255,252,0.55)');
      g.addColorStop(0.45, 'rgba(255,255,250,0.22)');
      g.addColorStop(1, 'rgba(255,255,250,0)');
      gc.fillStyle = g; gc.fillRect(0, 0, gs, gs);

      // 周辺減光と太陽のにじみ（低解像度を引きのばす）
      var vw = 160, vh = Math.round(160 * H / W);
      this.vignette = TP.makeCanvas(vw, vh);
      var vc = this.vignette.getContext('2d');
      g = vc.createRadialGradient(vw * 0.5, vh * 0.48, vh * 0.35, vw * 0.5, vh * 0.5, vw * 0.72);
      g.addColorStop(0, 'rgba(20,30,10,0)');
      g.addColorStop(1, 'rgba(20,30,10,0.30)');
      vc.fillStyle = g; vc.fillRect(0, 0, vw, vh);
      this.sunGlow = TP.makeCanvas(vw, vh);
      var sc2 = this.sunGlow.getContext('2d');
      var ssx = vw * sx / W, ssy = vh * sy / H;
      g = sc2.createRadialGradient(ssx, ssy, 0, ssx, ssy, vw * 0.55);
      g.addColorStop(0, 'rgba(255,250,236,0.26)');
      g.addColorStop(0.35, 'rgba(255,248,232,0.08)');
      g.addColorStop(1, 'rgba(255,248,232,0)');
      sc2.fillStyle = g; sc2.fillRect(0, 0, vw, vh);
    },

    makeCloud: function (seed) {
      var r = TP.rng(seed * 31 + 5);
      var d = Math.min(V.dpr, 1.5);
      var w = 360 * V.k, h = 150 * V.k;
      var cv = TP.makeCanvas(w * d, h * d), c = cv.getContext('2d');
      c.scale(d, d);
      var puffs = [];
      var n = 16 + ((r() * 10) | 0);
      for (var i = 0; i < n; i++) {
        var t = i / (n - 1);
        var x = w * (0.12 + 0.76 * t) + (r() - 0.5) * 30 * V.k;
        var top = Math.sin(t * Math.PI);
        var rad = (22 + 34 * top * (0.6 + 0.6 * r())) * V.k;
        var y = h * 0.72 - rad * 0.55 - top * 18 * V.k * r();
        puffs.push({ x: x, y: y, r: rad });
      }
      // 下側の陰
      for (i = 0; i < puffs.length; i++) {
        var p = puffs[i];
        var g = c.createRadialGradient(p.x, p.y + p.r * 0.25, 0, p.x, p.y + p.r * 0.25, p.r * 1.05);
        g.addColorStop(0, 'rgba(196,212,230,0.75)');
        g.addColorStop(1, 'rgba(196,212,230,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y + p.r * 0.25, p.r * 1.05, 0, 6.2832); c.fill();
      }
      // 光のあたる上側
      for (i = 0; i < puffs.length; i++) {
        p = puffs[i];
        g = c.createRadialGradient(p.x + p.r * 0.25, p.y - p.r * 0.3, 0, p.x, p.y - p.r * 0.1, p.r * 0.95);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.6, 'rgba(250,252,255,0.6)');
        g.addColorStop(1, 'rgba(250,252,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y - p.r * 0.1, p.r * 0.95, 0, 6.2832); c.fill();
      }
      return { cv: cv, w: w, h: h };
    },

    update: function (dt) {
      var W = V.W;
      for (var i = 0; i < this.clouds.length; i++) {
        var cl = this.clouds[i];
        cl.x += cl.v * dt * (1 + TP.wind.gustLevel * 2);
        var sp = this.cloudSpr[cl.k];
        if (cl.x > W + 20) cl.x = -sp.w * cl.s - 20;
      }
    },

    drawBack: function (ctx) {
      var d = V.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.sky, 0, 0);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      for (var i = 0; i < this.clouds.length; i++) {
        var cl = this.clouds[i], sp = this.cloudSpr[cl.k];
        var w = sp.w * cl.s, h = sp.h * cl.s;
        ctx.globalAlpha = 0.92;
        ctx.drawImage(sp.cv, cl.x, cl.y, w, h);
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.bg, 0, Math.round(this.landTop * d));
      ctx.setTransform(d, 0, 0, d, 0, 0);
    },

    drawOverlay: function (ctx) {
      var W = V.W, H = V.H;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.sunGlow, 0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.vignette, 0, 0, W, H);
    }
  };
})();
