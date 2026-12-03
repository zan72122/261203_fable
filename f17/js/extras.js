/* アサガオ — 色水あそび（しぼんだ花をもむと色が出る。レモンで赤く、せっけんで青緑に）と観察カード */
(function (g) {
  'use strict';
  var AG = g.AG, U = AG.U, V = AG.view, cam = AG.cam, TAU = U.TAU, PI = Math.PI;

  /* アントシアニンの色：酸性(-1)〜中性(0)〜アルカリ性(+1) */
  function phColor(base, ph) {
    var acid = [226, 48, 118], neut = U.mix(base, [120, 70, 190], 0.35), alk = [40, 150, 150], alk2 = [120, 170, 60];
    if (ph < 0) return U.mix(neut, acid, Math.min(1, -ph));
    if (ph < 0.6) return U.mix(neut, alk, ph / 0.6);
    return U.mix(alk, alk2, Math.min(1, (ph - 0.6) / 0.4));
  }

  var Cup = AG.cup = {
    show: 0, n: 0, pig: [0, 0, 0], pigW: 0, conc: 0, concT: 0, ph: 0, phT: 0, items: [], fly: [], t: 0, squish: 0, hint: 0,
    pos: function () { return { x: V.W * 0.65, y: V.H * 0.885, h: Math.min(V.H * 0.13, V.W * 0.1) }; },
    reset: function () { this.n = 0; this.pig = [0, 0, 0]; this.pigW = 0; this.conc = 0; this.concT = 0; this.ph = 0; this.phT = 0; this.items.length = 0; this.fly.length = 0; this.show = 0; },
    add: function (f, ci) {
      var C = AG.FLOWER_COLORS[ci];
      this.fly.push({ x0: f.cx, y0: f.cy, t: 0, ci: ci, spr: f.spr, rot: Math.random() * 6 });
    },
    landed: function (ci) {
      var C = AG.FLOWER_COLORS[ci].limb, w = ci === 4 ? 0.05 : 1;
      this.pig = U.add(U.mul(this.pig, this.pigW), C, w); this.pigW += w; this.pig = U.mul(this.pig, 1 / Math.max(0.001, this.pigW));
      this.n++;
      this.items.push({ ci: ci, x: U.rand(-0.3, 0.3), y: U.rand(0.1, 0.4), r: Math.random() * 6, sq: 0 });
      AG.audio.play('drop');
    },
    hit: function (x, y) {
      if (this.show < 0.5) return null;
      var p = this.pos();
      if (Math.abs(x - p.x) < p.h * 0.55 && y > p.y - p.h * 1.1 && y < p.y + p.h * 0.3) return 'cup';
      if (this.conc > 0.15) {
        if (U.dist(x, y, p.x - p.h * 0.88, p.y - p.h * 0.05) < p.h * 0.42) return 'lemon';
        if (U.dist(x, y, p.x + p.h * 0.78, p.y - p.h * 0.05) < p.h * 0.36) return 'soap';
      }
      return null;
    },
    tap: function (what) {
      if (what === 'cup') {
        if (this.n > 0) { this.concT = Math.min(1, this.concT + 0.2 + 0.06 * this.n); this.squish = 1; AG.audio.play('squish'); }
      } else if (what === 'lemon') { this.phT = Math.max(-1, this.phT - 0.5); this.lemonT = 1; AG.audio.play('drip'); AG.audio.play('blip'); }
      else if (what === 'soap') { this.phT = Math.min(1, this.phT + 0.5); this.soapT = 1; AG.audio.play('drip'); AG.audio.play('blip'); }
    },
    update: function (dt) {
      this.t += dt;
      this.show = U.approach(this.show, (this.n > 0 || this.fly.length) ? 1 : 0, 4, dt);
      this.conc = U.approach(this.conc, Math.min(this.concT, 0.25 + this.n * 0.15), 1.5, dt);
      this.ph = U.approach(this.ph, this.phT, 1.2, dt);
      this.squish = Math.max(0, this.squish - dt * 2.5);
      this.lemonT = Math.max(0, (this.lemonT || 0) - dt * 2); this.soapT = Math.max(0, (this.soapT || 0) - dt * 2);
      for (var i = this.fly.length - 1; i >= 0; i--) { var f = this.fly[i]; f.t += dt / 0.9; if (f.t >= 1) { this.fly.splice(i, 1); this.landed(f.ci); } }
      if (this.n > 0 && this.conc < 0.1) this.hint = 1; else this.hint = Math.max(0, this.hint - dt);
    },
    draw: function (ctx) {
      var p = this.pos(), h = p.h, w = h * 0.72, dpr = V.dpr, i;
      if (this.show > 0.02) {
        var off = (1 - U.easeOut(this.show)) * h * 2;
        var x = p.x, y = p.y + off, sq = this.squish;
        /* レモンとせっけん（色が出たら） */
        var showPh = U.sstep(0.1, 0.3, this.conc);
        if (showPh > 0.01) {
          ctx.globalAlpha = showPh;
          this.drawLemon(ctx, x - h * 0.88, y - h * 0.05 - (this.lemonT || 0) * 8, h * 0.3);
          this.drawSoap(ctx, x + h * 0.78, y - h * 0.05 - (this.soapT || 0) * 8, h * 0.26);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = 'rgba(40,26,14,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 2, w * 0.6, h * 0.06, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(x, y); ctx.scale(1 + sq * 0.06, 1 - sq * 0.05);
        /* 水 */
        var wc = phColor(this.pig, this.ph), cc = this.conc;
        var water = U.mix([220, 236, 244], wc, cc);
        var top = -h * 0.62, bw = w * 0.4, tw = w * 0.5;
        ctx.fillStyle = U.rgb(water, 0.35 + cc * 0.55);
        ctx.beginPath(); ctx.moveTo(-tw * 0.95, top); ctx.lineTo(tw * 0.95, top); ctx.lineTo(bw, 0); ctx.lineTo(-bw, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = U.rgb(U.mix(water, [255, 255, 255], 0.3), 0.5 + cc * 0.4);
        ctx.beginPath(); ctx.ellipse(0, top, tw * 0.95, h * 0.05, 0, 0, TAU); ctx.fill();
        /* 中の花 */
        for (i = 0; i < this.items.length; i++) {
          var it = this.items[i], C = AG.FLOWER_COLORS[it.ci].limb;
          var ix = it.x * tw, iy = top + h * it.y + Math.sin(this.t * 1.3 + i) * 2;
          ctx.fillStyle = U.rgb(U.mix(C, [60, 40, 80], 0.2 + cc * 0.4), 0.85 - cc * 0.4);
          ctx.beginPath(); ctx.ellipse(ix, iy, h * 0.09, h * 0.06, it.r, 0, TAU); ctx.fill();
        }
        /* コップ */
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-w * 0.5, -h); ctx.lineTo(-bw, 0); ctx.lineTo(bw, 0); ctx.lineTo(w * 0.5, -h); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, -h, w * 0.5, h * 0.06, 0, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath(); ctx.moveTo(-w * 0.5, -h); ctx.lineTo(-bw, 0); ctx.lineTo(bw, 0); ctx.lineTo(w * 0.5, -h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath(); ctx.moveTo(-w * 0.36, -h * 0.9); ctx.lineTo(-w * 0.3, -h * 0.9); ctx.lineTo(-bw * 0.62, -h * 0.08); ctx.lineTo(-bw * 0.75, -h * 0.08); ctx.closePath(); ctx.fill();
        ctx.restore();
        if (this.hint > 0.5) AG.drawHint(ctx, x, y - h * 0.5, h * 0.6, this.t);
      }
      /* 飛んでいく花 */
      for (i = 0; i < this.fly.length; i++) {
        var f = this.fly[i], t = U.easeInOut(f.t);
        var fx = U.lerp(f.x0, p.x, t), fy = U.lerp(f.y0, p.y - h * 0.5, t) - Math.sin(t * PI) * V.H * 0.12;
        if (f.spr) {
          var sc = Math.max(0.25, 1 - t * 0.6) * (cam.s * dpr / f.spr.k);
          ctx.setTransform(sc * Math.cos(f.rot + t * 4), sc * Math.sin(f.rot + t * 4), -sc * Math.sin(f.rot + t * 4), sc * Math.cos(f.rot + t * 4), fx * dpr, fy * dpr);
          ctx.drawImage(f.spr.c, -f.spr.ox, -f.spr.oy);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
    },
    drawLemon: function (ctx, x, y, r) {
      ctx.fillStyle = 'rgb(250,214,60)'; ctx.beginPath(); ctx.arc(x, y, r, PI, TAU); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgb(255,244,170)'; ctx.beginPath(); ctx.arc(x, y, r * 0.84, PI, TAU); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(250,214,60,0.9)'; ctx.lineWidth = Math.max(1, r * 0.06);
      for (var i = 1; i < 6; i++) { var a = PI + i / 6 * PI; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke(); }
    },
    drawSoap: function (ctx, x, y, r) {
      var gr = ctx.createLinearGradient(x - r, y - r, x + r, y + r * 0.4);
      gr.addColorStop(0, 'rgb(250,250,255)'); gr.addColorStop(1, 'rgb(200,214,230)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.6); ctx.quadraticCurveTo(x - r, y - r * 0.95, x - r * 0.6, y - r * 0.95); ctx.lineTo(x + r * 0.6, y - r * 0.95);
      ctx.quadraticCurveTo(x + r, y - r * 0.95, x + r, y - r * 0.6); ctx.lineTo(x + r, y); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(200,230,255,0.9)'; ctx.lineWidth = 1.2;
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x - r * 0.4 + i * r * 0.5, y - r * 1.25 - (i % 2) * r * 0.25, r * (0.18 + i * 0.05), 0, TAU); ctx.stroke(); }
    }
  };

  /* ---------- 観察カード（育てた鉢の写真を壁にはる） ---------- */
  var Cards = AG.cards = {
    list: [], anim: null, t: 0,
    init: function () {
      try {
        var arr = JSON.parse(g.localStorage.getItem('f17_cards') || '[]');
        for (var i = 0; i < arr.length; i++) this.loadCard(arr[i]);
      } catch (e) {}
    },
    loadCard: function (d) {
      var img = new Image(); img.src = d.u; this.list.push({ img: img, ci: d.ci, u: d.u });
    },
    save: function () {
      try { g.localStorage.setItem('f17_cards', JSON.stringify(this.list.slice(-8).map(function (c) { return { u: c.u, ci: c.ci }; }))); } catch (e) {}
    },
    /* 画面の一部を切り取ってカードにする */
    snap: function (canvas, box, ci) {
      var cw = 300, ch = 380, m = 16, mb = 60, c = U.makeCanvas(cw, ch), x = c.getContext('2d');
      x.fillStyle = 'rgb(252,250,244)'; x.fillRect(0, 0, cw, ch);
      var dpr = V.dpr, bw = box.x1 - box.x0, bh = box.y1 - box.y0, asp = (cw - 2 * m) / (ch - m - mb);
      if (bw / bh > asp) { var nh = bw / asp; box.y0 -= (nh - bh) / 2; bh = nh; } else { var nw = bh * asp; box.x0 -= (nw - bw) / 2; bw = nw; }
      x.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high';
      try { x.drawImage(canvas, box.x0 * dpr, box.y0 * dpr, bw * dpr, bh * dpr, m, m, cw - 2 * m, ch - m - mb); } catch (e) {}
      x.strokeStyle = 'rgba(0,0,0,0.15)'; x.lineWidth = 2; x.strokeRect(m + 0.5, m + 0.5, cw - 2 * m - 1, ch - m - mb - 1);
      /* 花の色のしるし */
      x.fillStyle = U.rgb(AG.FLOWER_COLORS[ci].limb);
      x.beginPath(); x.arc(cw / 2, ch - mb / 2 + 4, 12, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.2)'; x.stroke();
      var u = ''; try { u = c.toDataURL('image/jpeg', 0.8); } catch (e) {}
      return { c: c, u: u };
    },
    add: function (snap, ci) {
      if (!snap) return;
      var card = { img: snap.c, ci: ci, u: snap.u };
      this.list.push(card); if (this.list.length > 8) this.list.shift();
      this.anim = { card: card, t: 0 };
      this.save();
    },
    slot: function (i, n) {
      var W = V.W, H = V.H, cw = Math.min(W, H) * 0.075, chh = cw * 190 / 150;
      var x = W - cw * 0.7 - (n - 1 - i) * cw * 1.05, y = chh * 0.62;
      return { x: x, y: y, w: cw, h: chh, r: ((i * 7) % 5 - 2) * 0.03 };
    },
    update: function (dt) {
      this.t += dt; if (this.anim) { this.anim.t += dt; if (this.anim.t > 2.2) this.anim = null; }
      if (this.view) { this.view.t += dt; if (this.view.closing) { this.view.k -= dt * 4; if (this.view.k <= 0) this.view = null; } else this.view.k = Math.min(1, this.view.k + dt * 4); }
    },
    /* カードをさわると大きく見られる（もう一度さわると戻る） */
    hit: function (x, y) {
      var n = this.list.length;
      for (var i = n - 1; i >= 0; i--) { var s = this.slot(i, n); if (Math.abs(x - s.x) < s.w * 0.62 && Math.abs(y - s.y) < s.h * 0.62) return i; }
      return -1;
    },
    open: function (i) { this.view = { i: i, t: 0, k: 0 }; },
    close: function () { if (this.view) this.view.closing = true; },
    drawView: function (ctx) {
      var v = this.view; if (!v) return;
      var c = this.list[v.i]; if (!c) { this.view = null; return; }
      var k = U.easeOut(Math.max(0, v.k)), n = this.list.length, s = this.slot(v.i, n);
      ctx.fillStyle = 'rgba(10,14,24,' + (0.45 * k).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H);
      var big = Math.min(V.W * 0.5, V.H * 0.62), w = U.lerp(s.w, big, k), h = w * 190 / 150;
      this.drawCard(ctx, c, U.lerp(s.x, V.W / 2, k), U.lerp(s.y, V.H / 2, k), w, h, U.lerp(s.r, Math.sin(v.t * 1.3) * 0.015, k));
    },
    draw: function (ctx) {
      var n = this.list.length;
      for (var i = 0; i < n; i++) {
        var c = this.list[i]; if (this.anim && this.anim.card === c) continue;
        var s = this.slot(i, n);
        this.drawCard(ctx, c, s.x, s.y, s.w, s.h, s.r);
      }
      if (this.anim) {
        var a = this.anim, k = n - 1, s2 = this.slot(k, n), t = a.t;
        var big = Math.min(V.W, V.H) * 0.34, bx = V.W * 0.5, by = V.H * 0.45;
        var m = U.easeInOut(U.sstep(0.9, 2.0, t)), sc = U.lerp(big, s2.w, m);
        var ap = U.sstep(0, 0.25, t);
        ctx.globalAlpha = ap;
        this.drawCard(ctx, a.card, U.lerp(bx, s2.x, m), U.lerp(by, s2.y, m), sc, sc * 190 / 150, U.lerp(-0.05, s2.r, m));
        ctx.globalAlpha = 1;
      }
    },
    drawCard: function (ctx, c, x, y, w, h, r) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(r);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
      if (c.img && (c.img.width || c.img.naturalWidth)) ctx.drawImage(c.img, -w / 2, -h / 2, w, h);
      else { ctx.fillStyle = '#fbf8f0'; ctx.fillRect(-w / 2, -h / 2, w, h); }
      /* 磁石 */
      ctx.fillStyle = U.rgb(AG.FLOWER_COLORS[c.ci].limb); ctx.beginPath(); ctx.arc(0, -h / 2 + 2, Math.max(3, w * 0.07), 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-w * 0.02, -h / 2 + 1, Math.max(1, w * 0.025), 0, TAU); ctx.fill();
      ctx.restore();
    }
  };
})(window);
