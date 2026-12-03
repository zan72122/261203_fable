/* 流星群 — 流れ星・火球・流星痕・かけら
   どの流れ星も放射点から遠ざかる向きに飛ぶ。放射点に近いものほど短くゆっくり見える。 */
(function (g) {
  'use strict';
  var RS = g.RS, U = RS.U, V = RS.view;

  var M = RS.meteors = {
    list: [], trains: [], sparks: [], light: 0, lightCol: [200, 255, 220],
    onEnd: null, made: 0
  };

  /* 流れ星の色（ペルセウス座流星群はおもに白〜黄白、明るいものは頭が緑がかる） */
  var TINTS = [[255, 246, 226], [226, 240, 255], [214, 255, 226], [255, 232, 186], [236, 246, 255]];
  var headSpr = {}, sparkSpr = null, fbHalo = null;
  function tintKey(c) { return c.join(','); }
  function headSprite(c) {
    var k = tintKey(c);
    if (!headSpr[k]) headSpr[k] = U.glowSprite(64, c, 0.08, 2.4);
    return headSpr[k];
  }
  function initSprites() {
    sparkSpr = U.glowSprite(32, [255, 170, 90], 0.15, 1.8);
    fbHalo = U.glowSprite(128, [170, 255, 205], 0.04, 1.6);
  }

  /* (x, y) から放射点と反対向きに、見える空の中でどこまで流れられるか */
  M.room = function (x, y) {
    var R = RS.sky.radiant, dx = x - R.x, dy = y - R.y, D = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / D, uy = dy / D;
    var lx = ux < -1e-3 ? (V.W * 0.03 - x) / ux : ux > 1e-3 ? (V.W * 0.97 - x) / ux : 1e9;
    var ly = uy > 1e-3 ? (V.hy - V.H * 0.05 - y) / uy : uy < -1e-3 ? (V.H * 0.03 - y) / uy : 1e9;
    return Math.max(0, Math.min(lx, ly));
  };

  /* ---------- 生まれる ---------- */
  /* o: { x, y（はじまりの位置）, kind: 'm'|'fb', B（明るさ）, slow（ゆっくりめ）, r（乱数） } */
  M.spawn = function (o) {
    if (!sparkSpr) initSprites();
    var r = o.r || U.R, S = V.S, R = RS.sky.radiant;
    var x = o.x, y = o.y;
    var dx = x - R.x, dy = y - R.y, D = Math.sqrt(dx * dx + dy * dy) || 1;
    /* 放射点のすぐそばからは出さない（短すぎて見えない） */
    var Dmin = S * (o.kind === 'fb' ? 0.3 : 0.12);
    if (D < Dmin) { x = R.x + dx / D * Dmin; y = R.y + dy / D * Dmin; D = Dmin; }
    var ux = dx / D, uy = dy / D;
    /* 放射点からの離れ具合（見かけの速さと長さが変わる） */
    var fa = U.clamp(D / (S * 0.55), 0.3, 1.1);
    if (o.sporadic) {
      /* 流星群とは関係のない流れ星：向きはばらばら */
      var an = (0.12 + 0.76 * r()) * Math.PI;
      ux = Math.cos(an); uy = Math.sin(an); fa = 0.8 + 0.3 * r();
    }
    var m = { kind: o.kind || 'm', x0: x, y0: y, ux: ux, uy: uy, t: 0, id: ++M.made, fromTap: !!o.fromTap };
    if (m.kind === 'fb') {
      m.L = S * (0.5 + 0.14 * r()) * Math.min(1, fa + 0.3);
      /* 長い道すじが画面の中におさまるように */
      m.L = Math.max(S * 0.28, Math.min(m.L, M.room(x, y)));
      m.dur = 2.2 + 0.6 * r();
      m.hist = [];                        /* 頭が通った位置と、そのときの明るさ（尾に残る光） */
      m.B = 5 + 2 * r();
      m.w = 3.6;
      m.tail = 0.44;                      /* 尾の長さ（道のりに対する割合） */
      m.col = [196, 255, 214];
      m.dcl = 0.2;
      m.pk = 0.55 + 0.15 * r();
      m.flareAt = 0.84 + 0.06 * r();
      m.flared = false;
      m.shed = 0;
      m.train = 1;
    } else {
      var slow = o.slow ? 1 : 0;
      m.L = S * (slow ? 0.15 + 0.1 * r() : 0.07 + 0.17 * r()) * Math.pow(fa, 0.8);
      var sp = S * (slow ? 0.36 + 0.14 * r() : 0.5 + 0.35 * r()) * fa;
      m.dur = U.clamp(m.L / sp, 0.28, slow ? 0.95 : 0.85);
      m.B = o.B || (0.55 + 0.6 * Math.pow(r(), 1.6));
      m.w = 1.2 + 0.7 * Math.min(1.6, m.B);
      m.tail = 0.22 + 0.12 * r();
      m.col = TINTS[(r() * TINTS.length) | 0];
      if (m.B > 1.3) m.col = r() < 0.6 ? [210, 255, 222] : m.col;
      m.dcl = 0.08;
      m.pk = 0.5 + 0.25 * r();
      m.flareAt = m.B > 1.2 && r() < 0.5 ? 0.7 + 0.2 * r() : -1;
      m.train = m.B > 1.35 && r() < 0.7 ? 0.35 : 0;
    }
    m.fl = r() * 100;
    M.list.push(m);
    if (RS.audio) RS.audio.meteor(m);
    return m;
  };

  /* 道のりの割合（少しずつ減速する） */
  function along(m, s) { return s * (1 + m.dcl) - m.dcl * s * s; }
  function bright(m, s) {
    var b = U.sstep(0, m.kind === 'fb' ? 0.08 : 0.16, s);
    var f = (s - m.pk) / (1 - m.pk);
    if (f > 0) b *= 1 - Math.pow(U.sat(f), 1.4);
    /* ちらつき（燃えながら欠ける） */
    b *= 1 + (m.kind === 'fb' ? 0.35 : 0.18) * (U.noise1(m.t * 28 + m.fl, 1) - 0.5);
    if (m.flareAt > 0) { var q = (s - m.flareAt) / (m.kind === 'fb' ? 0.035 : 0.05); b += (m.kind === 'fb' ? 1.3 : 0.8) * Math.exp(-q * q); }
    return b * m.B;
  }

  /* ---------- 動く ---------- */
  M.update = function (dt) {
    var i, light = 0;
    for (i = M.list.length - 1; i >= 0; i--) {
      var m = M.list[i];
      m.t += dt;
      var s = m.t / m.dur;
      if (m.kind === 'fb' && s < 1) {
        var hb = bright(m, s), hp = along(m, s) * m.L;
        var hx = m.x0 + m.ux * hp, hy = m.y0 + m.uy * hp;
        var vel = m.L / m.dur * (1 + m.dcl - 2 * m.dcl * s);
        var lr = hb / m.B; light = Math.max(light, lr * lr * 0.55);
        m.hist.push(along(m, s), hb, m.t);
        if (m.hist.length > 600) m.hist.splice(0, 3);
        /* かけらが飛びちる */
        m.shed += dt * (30 + 40 * hb / m.B);
        while (m.shed > 1) {
          m.shed -= 1;
          if (M.sparks.length < 90) M.sparks.push(spark(hx, hy, m.ux, m.uy, vel * (0.45 + 0.4 * U.R()), 0.25 + 0.6 * U.R(), 0.8 + U.R() * 1.4));
        }
        /* 最後に光ってくだける */
        if (!m.flared && s > m.flareAt) {
          m.flared = true;
          for (var k = 0; k < 9; k++) {
            var a = (U.R() - 0.5) * 0.35, ca = Math.cos(a), sa = Math.sin(a);
            M.sparks.push(spark(hx, hy, m.ux * ca - m.uy * sa, m.ux * sa + m.uy * ca, vel * (0.5 + 0.45 * U.R()), 0.7 + 0.6 * U.R(), 1.6 + U.R() * 1.6, true));
          }
          if (RS.audio) RS.audio.play('flare', hx);
        }
      }
      if (s >= 1) {
        M.list.splice(i, 1);
        endMeteor(m);
      }
    }
    for (i = M.trains.length - 1; i >= 0; i--) {
      var tr = M.trains[i];
      tr.age += dt;
      if (tr.age > tr.life) M.trains.splice(i, 1);
    }
    for (i = M.sparks.length - 1; i >= 0; i--) {
      var p = M.sparks[i];
      p.age += dt;
      var dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr; p.vy += 6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.age > p.life) M.sparks.splice(i, 1);
    }
    /* 火球のあかりで空と地面がうっすら明るくなる */
    M.light = U.approach(M.light, light, light > M.light ? 30 : 6, dt);
  };
  function spark(x, y, ux, uy, v, life, size, big) {
    return { x: x, y: y, vx: ux * v + (U.R() - 0.5) * 30, vy: uy * v + (U.R() - 0.5) * 30, age: 0, life: life, size: size, drag: big ? 1.4 : 2.4, big: !!big };
  }

  function endMeteor(m) {
    var ex = m.x0 + m.ux * m.L, ey = m.y0 + m.uy * m.L;
    /* 光の通ったあとがすこし残る（明るいものほど長く、ねじれながら流される） */
    var life = m.kind === 'fb' ? 7 + 3 * U.R() : m.train ? 1.4 + 1.6 * U.R() : 0.35 + 0.3 * m.B;
    var tr = { x0: m.x0, y0: m.y0, x1: ex, y1: ey, age: 0, life: life, B: m.B, kind: m.kind, persist: m.kind === 'fb' || m.train > 0, pk: m.pk, col: m.col, ph: U.R() * 6.28, dur: m.dur };
    if (tr.persist) {
      /* 高さによって風の向きがちがう → 痕がくねる */
      tr.wa = (0.6 + 0.6 * U.R()) * (U.R() < 0.5 ? -1 : 1);
      tr.wk = 0.012 + 0.01 * U.R();
    }
    M.trains.push(tr);
    if (M.onEnd) M.onEnd(m, ex, ey);
  }

  /* ---------- 描く ---------- */
  M.draw = function (c, quality) {
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    c.globalCompositeOperation = 'lighter';
    var i;
    for (i = 0; i < M.trains.length; i++) drawTrain(c, M.trains[i]);
    for (i = 0; i < M.list.length; i++) drawMeteor(c, M.list[i]);
    for (i = 0; i < M.sparks.length; i++) {
      var p = M.sparks[i], a = 1 - p.age / p.life;
      a = a * a * (p.big ? 1 : 0.8);
      var sz = p.size * (p.big ? 6 : 4.5) * (0.6 + 0.4 * a);
      c.globalAlpha = a;
      c.drawImage(sparkSpr, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  };

  function drawMeteor(c, m) {
    var s = m.t / m.dur, b = bright(m, s);
    if (b <= 0.01) return;
    var fh = along(m, s), ft = Math.max(0, fh - m.tail * (0.4 + 0.6 * U.sat(s * 2.5)));
    var hx = m.x0 + m.ux * fh * m.L, hy = m.y0 + m.uy * fh * m.L;
    var tx = m.x0 + m.ux * ft * m.L, ty = m.y0 + m.uy * ft * m.L;
    var nx = -m.uy, ny = m.ux, col = m.col, fb = m.kind === 'fb';
    var bb = Math.min(b, fb ? 9 : 2.4), a = Math.min(1, 0.25 + 0.6 * bb);
    /* 通りすぎた道すじのかすかな光（尾の中まで続けて、つなぎめを見せない） */
    if (ft > 0.02) {
      var f0 = Math.max(0, ft - 0.6), sx = m.x0 + m.ux * f0 * m.L, sy = m.y0 + m.uy * f0 * m.L;
      var g0 = c.createLinearGradient(sx, sy, hx, hy), tp = U.clamp((ft - f0) / Math.max(1e-3, fh - f0), 0.05, 0.95);
      var pa = (fb ? 0.16 : 0.08) * Math.min(1, bb);
      g0.addColorStop(0, U.rgb(col, 0)); g0.addColorStop(tp, U.rgb(col, pa)); g0.addColorStop(1, U.rgb(col, 0));
      c.strokeStyle = g0; c.lineWidth = fb ? 1.6 : 0.9; c.lineCap = 'butt';
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(hx, hy); c.stroke();
    }
    if (fb) {
      drawFbTail(c, m, fh, hx, hy, nx, ny, a);
    } else {
      /* 尾のにじみ（太く・うすく） */
      var wg = m.w * 4 * Math.sqrt(Math.min(bb, 4));
      var gg = c.createLinearGradient(tx, ty, hx, hy);
      gg.addColorStop(0, U.rgb(col, 0)); gg.addColorStop(1, U.rgb(col, 0.12 * a));
      taper(c, tx, ty, hx, hy, nx, ny, wg, gg, 0.6);
      /* 尾のしん（細く明るい） */
      var wc = m.w * (0.7 + 0.35 * Math.min(bb, 3));
      var gc = c.createLinearGradient(tx, ty, hx, hy);
      gc.addColorStop(0, U.rgb(col, 0));
      gc.addColorStop(0.6, U.rgb(col, 0.35 * a));
      gc.addColorStop(1, U.rgb(U.mix(col, [255, 255, 255], 0.6), a));
      taper(c, tx, ty, hx, hy, nx, ny, wc, gc, 0);
    }
    /* 頭 */
    var hs = m.w * (fb ? 7 : 6) * (0.5 + 0.5 * Math.min(bb, 2.5));
    c.globalAlpha = Math.min(1, 0.4 + 0.5 * bb);
    c.drawImage(headSprite(col), hx - hs / 2, hy - hs / 2, hs, hs);
    if (fb) {
      var hl = 34 + 30 * Math.min(b / m.B, 2.2);
      c.globalAlpha = Math.min(0.8, 0.42 * b / m.B);
      c.drawImage(fbHalo, hx - hl, hy - hl, hl * 2, hl * 2);
      c.globalAlpha = Math.min(1, 0.5 * b / m.B + 0.3);
      c.drawImage(headSprite([255, 255, 255]), hx - 9, hy - 9, 18, 18);
    } else if (bb > 1.2) {
      var hl2 = hs * 1.8;
      c.globalAlpha = Math.min(0.4, (bb - 1.2) * 0.3);
      c.drawImage(headSprite(col), hx - hl2 / 2, hy - hl2 / 2, hl2, hl2);
    }
    c.globalAlpha = 1;
  }
  /* 火球の尾：頭が通ったときの明るさが少しのあいだ残り、時間とともに白緑 → 黄 → だいだい → 赤くうすれる。
     道すじはまっすぐなので、記録した明るさを線形グラデーションの色の点として並べれば、そのまま尾になる。 */
  var FB_AGE = 1.1;
  var AGE_COL = [[0, [236, 255, 236]], [0.12, [255, 240, 170]], [0.35, [255, 175, 90]], [0.7, [235, 100, 60]], [1.1, [180, 60, 50]]];
  function ageCol(age) {
    for (var i = 1; i < AGE_COL.length; i++) {
      if (age <= AGE_COL[i][0]) { var a = AGE_COL[i - 1], b = AGE_COL[i]; return U.mix(a[1], b[1], (age - a[0]) / (b[0] - a[0])); }
    }
    return AGE_COL[AGE_COL.length - 1][1];
  }
  function drawFbTail(c, m, fh, hx, hy, nx, ny, a) {
    var h = m.hist, n = h.length / 3;
    if (n < 3) return;
    /* 尾のはじまり（FB_AGE 秒前に頭がいた所） */
    var k0 = 0;
    for (var i = n - 1; i >= 0; i--) if (m.t - h[i * 3 + 2] > FB_AGE) { k0 = i; break; }
    var f0 = h[k0 * 3], span = fh - f0;
    if (span <= 1e-4) return;
    var tx = m.x0 + m.ux * f0 * m.L, ty = m.y0 + m.uy * f0 * m.L;
    var gc = c.createLinearGradient(tx, ty, hx, hy), gg = c.createLinearGradient(tx, ty, hx, hy);
    var steps = 14, last = -1;
    for (var k = 0; k <= steps; k++) {
      var idx = Math.round(k0 + (n - 1 - k0) * k / steps), f = h[idx * 3], b = h[idx * 3 + 1], age = m.t - h[idx * 3 + 2];
      var off = U.clamp((f - f0) / span, 0, 1);
      if (off <= last) continue;
      last = off;
      var fade = Math.exp(-age / 0.45) * U.sat(1 - age / FB_AGE), lb = Math.min(1.4, b / m.B);
      var cc = ageCol(age);
      gc.addColorStop(off, U.rgb(cc, Math.min(1, 0.85 * lb * fade + (k === steps ? 0.3 : 0)) * a));
      gg.addColorStop(off, U.rgb(cc, 0.22 * lb * fade * a));
    }
    var wg = m.w * 2.6 * Math.sqrt(Math.min(m.B, 4)), wc = m.w * 1.7;
    taper(c, tx, ty, hx, hy, nx, ny, wg, gg, 0.45);
    taper(c, tx, ty, hx, hy, nx, ny, wc, gc, 0.2);
  }

  /* 頭が太く、尾にむかって細くなる形（頭のそばで急に細くなり、そのあと長く細い） */
  function taper(c, tx, ty, hx, hy, nx, ny, w, style, neck) {
    var h = w * 0.5, fx = (hx - tx), fy = (hy - ty), fl = Math.sqrt(fx * fx + fy * fy) || 1;
    var ux = fx / fl, uy = fy / fl;
    var ex = hx + ux * h * 0.8, ey = hy + uy * h * 0.8;
    var k = neck || 0, mx = hx - ux * Math.min(fl * 0.5, h * 4), my = hy - uy * Math.min(fl * 0.5, h * 4), mh = h * (1 - k * 0.7);
    c.fillStyle = style;
    c.beginPath();
    c.moveTo(tx, ty);
    if (k) c.lineTo(mx + nx * mh * 0.6, my + ny * mh * 0.6);
    c.lineTo(hx + nx * h, hy + ny * h);
    c.quadraticCurveTo(ex + nx * h * 0.3, ey + ny * h * 0.3, ex, ey);
    c.quadraticCurveTo(ex - nx * h * 0.3, ey - ny * h * 0.3, hx - nx * h, hy - ny * h);
    if (k) c.lineTo(mx - nx * mh * 0.6, my - ny * mh * 0.6);
    c.closePath();
    c.fill();
  }

  function drawTrain(c, tr) {
    var k = tr.age / tr.life;
    if (!tr.persist) {
      /* ふつうの流れ星：一瞬だけ道すじが光って消える */
      var a = Math.min(0.3, 0.08 + 0.1 * tr.B) * Math.pow(1 - k, 2);
      if (a < 0.004) return;
      var gr = c.createLinearGradient(tr.x0, tr.y0, tr.x1, tr.y1);
      gr.addColorStop(0, U.rgb(tr.col, 0)); gr.addColorStop(tr.pk, U.rgb(tr.col, a)); gr.addColorStop(1, U.rgb(tr.col, 0));
      c.strokeStyle = gr; c.lineWidth = 1.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(tr.x0, tr.y0); c.lineTo(tr.x1, tr.y1); c.stroke();
      return;
    }
    /* 流星痕：緑がかった光の筋が、風でゆっくりくねって広がり、うすれていく */
    var fb = tr.kind === 'fb', n = fb ? 30 : 14, age = tr.age;
    var spread = age * (fb ? 1.1 : 0.8);
    var aAll = (fb ? 0.42 : 0.2) * (k < 0.04 ? k / 0.04 : 1) * Math.pow(1 - k, 1.5);
    if (aAll < 0.004) return;
    var col = k < 0.5 ? U.mix([140, 255, 180], [150, 220, 210], k * 2) : U.mix([150, 220, 210], [220, 150, 150], (k - 0.5) * 2);
    /* 形：高さごとにちがう風で流される */
    c.beginPath();
    var drift = age * age * 0.6 + age * 3;
    for (var i = 0; i <= n; i++) {
      var f = i / n;
      var bx = tr.x0 + (tr.x1 - tr.x0) * f, by = tr.y0 + (tr.y1 - tr.y0) * f;
      var wv = Math.sin(by * tr.wk + tr.ph) + 0.5 * Math.sin(by * tr.wk * 2.7 + tr.ph * 2) + 0.35 * Math.sin(by * tr.wk * 7.3 + bx * 0.004 + tr.ph * 3);
      var qx = bx + wv * tr.wa * drift, qy = by + Math.cos(bx * 0.01 + tr.ph) * age * 1.2;
      if (i === 0) c.moveTo(qx, qy); else c.lineTo(qx, qy);
    }
    /* 明るさの分布は道すじにそったグラデーションで（継ぎ目で光が重ならないように 1 本で描く） */
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      var gr2 = c.createLinearGradient(tr.x0, tr.y0, tr.x1, tr.y1);
      var pa = pass ? 1 : 0.3;
      for (var j = 0; j <= 8; j++) {
        var fj = j / 8;
        var prof = Math.exp(-Math.pow((fj - tr.pk) / 0.38, 2)) * U.sstep(0, 0.1, fj) * (1 - U.sstep(0.88, 1, fj));
        prof *= 0.7 + 0.3 * U.noise1(fj * 7 + tr.ph, 2);
        gr2.addColorStop(fj, U.rgb(col, aAll * prof * pa));
      }
      c.strokeStyle = gr2;
      c.lineWidth = (pass ? 1 : 3.2) + spread * (pass ? 0.5 : 1.8);
      c.stroke();
    }
  }
})(window);
