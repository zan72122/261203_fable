'use strict';
/* 膜の内側からの眺め。
   巨大シャボン玉の中（女の子のいる場所）から外を見る。外の景色と、のぞきこむ人たちが
   虹色の膜ごしに見える。座標は「横 vw・縦 1000」の画面座標（V座標）。 */
(function (BB) {
  var TAU = BB.TAU;
  var In = { film: null, vw: 0, active: false, mode: 'first', t: 0, enterT: 0 };
  BB.Inside = In;

  var vort = [], hole = null, holePrev = 0, popT = -1;
  var MAXD = 260, nd = 0;
  var px = new Float32Array(MAXD), py = new Float32Array(MAXD), pvx = new Float32Array(MAXD), pvy = new Float32Array(MAXD);
  var page = new Float32Array(MAXD), plife = new Float32Array(MAXD), psz = new Float32Array(MAXD);
  var glint = null;
  var lastStirX = 0, lastStirY = 0;

  In.resize = function (vw) {
    vw = Math.max(800, Math.min(2400, vw));
    if (In.film && Math.abs(In.vw - vw) < 1) return;
    In.vw = vw;
    var th = 132, tw = Math.round(th * vw / 1000);
    if (In.film) { In.film.canvas.width = 1; In.film.canvas.height = 1; }
    In.film = new BB.InsideFilm(tw, th, vw);
    if (!glint) glint = BB.makeGlint();
  };

  /* mode: 'first'（1回目: 少しのあいだ）/ 'observe'（じっくり観察。自分で割るか、しぜんに割れるまで） */
  In.enter = function (mode) {
    In.active = true; In.mode = mode; In.t = 0; In.enterT = 0;
    vort.length = 0; hole = null; popT = -1; nd = 0;
    In.film.setThickness(300, 1000, 1.2);
  };
  In.leave = function () { In.active = false; hole = null; popT = -1; vort.length = 0; };
  In.popped = function () { return popT >= 0; };
  In.popDone = function () { return popT > 0.62; };
  In.life = function () { return In.mode === 'observe' ? 27 : 6.4; };

  // V座標の点から割る（省略時は いちばん薄い てっぺんから）
  In.pop = function (vx, vy) {
    if (popT >= 0) return false;
    var f = In.film;
    if (vx == null) { vx = In.vw * 0.12; vy = 120; }
    hole = { x: (vx + In.vw / 2) / In.vw * f.w, y: vy / 1000 * f.h, r: 0, rim: 3.2 };
    holePrev = 0; popT = 0;
    return true;
  };

  /* 指でかきまぜる: (vx,vy) を (dx,dy) 動かした。指のすぐ横に うずを作って模様を引きずる */
  In.stir = function (vx, vy, dx, dy) {
    var f = In.film, k = f.w / In.vw;
    var x = (vx + In.vw / 2) * k, y = vy / 1000 * f.h;
    var mx = dx * k, my = dy / 1000 * f.h, m = Math.sqrt(mx * mx + my * my);
    if (m < 0.05) return 0;
    var R = 13, nx = -my / m, ny = mx / m;
    var cx = x + nx * R * 0.8, cy = y + ny * R * 0.8;
    var best = null, bd = 1e9;
    for (var i = 0; i < vort.length; i++) {
      var V = vort[i], d = (V.x - cx) * (V.x - cx) + (V.y - cy) * (V.y - cy);
      if (d < bd) { bd = d; best = V; }
    }
    if (!best || bd > R * R * 0.5) {
      if (vort.length >= 4) vort.shift();
      best = { x: cx, y: cy, r: R, a: 0 };
      vort.push(best);
    } else { best.x += (cx - best.x) * 0.3; best.y += (cy - best.y) * 0.3; }
    best.a = BB.clamp(best.a - m / R * 1.4, -9, 9);
    return m / R;
  };

  In.update = function (dt) {
    if (!In.active) return;
    In.t += dt; In.enterT += dt;
    for (var i = vort.length - 1; i >= 0; i--) {
      vort[i].a *= Math.exp(-dt * 0.28);           // かきまぜた模様は ゆっくりもどる
      if (Math.abs(vort[i].a) < 0.02) vort.splice(i, 1);
    }
    // 観察モードでは 膜がだんだん薄くなる（上から黒い膜が広がる → やがて割れる）
    if (In.mode === 'observe' && popT < 0) {
      var u = BB.clamp(In.t / In.life(), 0, 1);
      In.film.setThickness(BB.lerp(300, -170, Math.pow(u, 1.25)), BB.lerp(1000, 700, u), BB.lerp(1.2, 1.6, u));
    }
    if (popT >= 0) {
      popT += dt;
      holePrev = hole.r;
      hole.r = Math.pow(popT / 0.55, 1.3) * In.film.w * 1.25;
      spray();
    }
    // しぶき
    for (i = 0; i < nd; i++) {
      page[i] += dt;
      if (page[i] >= plife[i]) {
        nd--; px[i] = px[nd]; py[i] = py[nd]; pvx[i] = pvx[nd]; pvy[i] = pvy[nd]; page[i] = page[nd]; plife[i] = plife[nd]; psz[i] = psz[nd]; i--; continue;
      }
      var f = Math.exp(-dt * 3.5);
      pvx[i] *= f; pvy[i] = pvy[i] * f + 1300 * dt;
      px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
    }
  };
  function spray() {
    var f = In.film, s = In.vw / f.w;
    var hx = hole.x * s - In.vw / 2, hy = hole.y * s;
    var r0 = holePrev * s, r1 = hole.r * s, n = Math.min(MAXD - nd, 26);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, r = BB.lerp(r0, r1, Math.random());
      var x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r;
      if (x < -In.vw / 2 || x > In.vw / 2 || y < 0 || y > f.baseY(x)) continue;
      var sp = 400 + Math.random() * 900;
      px[nd] = x; py[nd] = y; pvx[nd] = Math.cos(a) * sp; pvy[nd] = Math.sin(a) * sp;
      page[nd] = 0; plife[nd] = 0.35 + Math.random() * 0.5; psz[nd] = 1.5 + Math.random() * 2.5; nd++;
    }
  }

  In.render = function (time) {
    if (!In.active) return;
    var obs = In.mode === 'observe';
    In.film.render({
      time: time * (obs ? 0.6 : 1.0), turb: obs ? 0.34 : 0.42, rot: time * 0.07,
      gain: obs ? 2.9 : 2.6, hole: hole, vort: vort
    });
  };

  // カメラ（V座標の中心と拡大率）。入ってきた直後は少し寄っていて、すっと引く
  In.view = function () {
    var e = BB.easeOut(Math.min(1, In.enterT / 1.3));
    var z = BB.lerp(1.16, 1.0, e) * (1 + 0.012 * Math.sin(In.t * 0.5));
    return { x: 16 * Math.sin(In.t * 0.33), y: 500 + 6 * Math.sin(In.t * 0.41), z: z };
  };
  // 画面の点 → V座標
  In.toV = function (sx, sy, cssW, cssH) {
    var v = In.view(), k = cssH / 1000 * v.z;
    return [(sx - cssW / 2) / k + v.x, (sy - cssH / 2) / k + v.y];
  };

  /* ctx は V座標の変換がかかった状態で呼ぶ */
  In.draw = function (ctx, crowd, time) {
    var vw = In.vw, f = In.film, hw = vw / 2, v = In.view();
    var popFade = popT < 0 ? 1 : Math.max(0, 1 - popT / 0.5);
    // 1) 外の景色（遠いのでゆっくり動く）
    var zb = 1.35, sw = vw / zb, sh = 1000 / zb;
    BB.Scene.drawBackgroundPart(ctx, v.x * 0.25 - sw / 2, 470 - 520 / zb, sw, sh, -hw - 40, 0, vw + 80, 1000);
    // 2) のぞきこむ人たち
    crowd.drawInside(ctx, vw, -v.x * 0.5);
    // 3) トレーの奥のふちと石けん水（膜の外）、膜の下のふち、内側の水面
    ctx.save();
    var x, N = 24;
    ctx.beginPath();
    for (x = 0; x <= N; x++) { var xx = -hw - 60 + (vw + 120) * x / N; var yy = 858 + 0.0001 * xx * xx; if (x === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
    ctx.lineTo(hw + 60, 1010); ctx.lineTo(-hw - 60, 1010); ctx.closePath();
    var lg = ctx.createLinearGradient(0, 850, 0, 1000);
    lg.addColorStop(0, '#5cc3c6'); lg.addColorStop(0.12, '#2f8d9c'); lg.addColorStop(0.2, '#7fb7c4'); lg.addColorStop(0.5, '#b9dcea'); lg.addColorStop(1, '#e2f2fa');
    ctx.fillStyle = lg; ctx.fill();
    ctx.strokeStyle = '#b9f0ea'; ctx.lineWidth = 7;
    ctx.beginPath();
    for (x = 0; x <= N; x++) { xx = -hw - 60 + (vw + 120) * x / N; yy = 855 + 0.0001 * xx * xx; if (x === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
    ctx.stroke();
    // 内側の水面の虹色の照り
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = 'rgba(255,190,230,1)';
    ctx.beginPath(); ctx.ellipse(-hw * 0.3 + 40 * Math.sin(time * 0.2), 965, 220, 26, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(170,240,220,1)';
    ctx.beginPath(); ctx.ellipse(hw * 0.35, 975, 260, 22, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    // 4) 膜（反射光を足す）
    if (popFade > 0 || popT < 0.62) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(f.canvas, -hw, 0, vw, 1000);
      // 空の映り込みのやわらかい光と、太陽のきらめき（凹面なので下の方に映る）
      if (popFade > 0.01) {
        ctx.globalAlpha = 0.5 * popFade;
        var rg = ctx.createRadialGradient(-hw * 0.42, 170, 10, -hw * 0.42, 170, 330);
        rg.addColorStop(0, 'rgba(255,255,255,0.32)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg; ctx.fillRect(-hw * 0.42 - 330, -160, 660, 660);
        var tw = 1 + 0.1 * Math.sin(time * 6.1);
        ctx.globalAlpha = 0.9 * popFade;
        var gs = 190 * tw;
        ctx.drawImage(glint, hw * 0.52 - gs / 2, 790 - gs / 2, gs, gs);
        gs = 90 * tw; ctx.globalAlpha = 0.6 * popFade;
        ctx.drawImage(glint, -hw * 0.38 - gs / 2, 130 - gs / 2, gs, gs);
      }
      ctx.restore();
      // 膜のふち（水面にふれる線）
      if (popFade > 0.01) {
        ctx.save();
        ctx.beginPath();
        for (x = 0; x <= N; x++) { xx = -hw - 60 + (vw + 120) * x / N; yy = f.baseY(xx); if (x === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
        ctx.strokeStyle = 'rgba(255,255,255,' + 0.25 * popFade + ')'; ctx.lineWidth = 16; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + 0.85 * popFade + ')'; ctx.lineWidth = 3; ctx.stroke();
        ctx.restore();
      }
    }
    // 5) しぶき
    if (nd) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      for (var b = 0; b < 2; b++) {
        ctx.lineWidth = b ? 4 : 2.2;
        ctx.beginPath();
        for (var i = 0; i < nd; i++) {
          if ((psz[i] > 2.6 ? 1 : 0) !== b) continue;
          ctx.moveTo(px[i], py[i]); ctx.lineTo(px[i] - pvx[i] * 0.012, py[i] - pvy[i] * 0.012);
        }
        ctx.stroke();
      }
    }
  };
})(window.BB);
