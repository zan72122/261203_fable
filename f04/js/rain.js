/* 雨：遠・中・近の雨すじ、降りはじめの地面のしみ、水たまり（空の映り込みと波紋）、はね。 */
'use strict';
(function () {
  var R = G.rain = {};
  var L, rs, rnd = G.rng(909);
  R.puddles = [];
  // 水たまりは庭のくぼみ（G.garden.basins）そのもの。くぼみごとに水の量（f）がちがう
  R.initPuddles = function (Lx) {
    L = Lx;
    G.garden.init(L);
    R.puddles = G.garden.basins; rimDirty = true;
  };

  function prad(p, th) {
    var v = 1;
    for (var k = 0; k < 4; k++) v += p.hm[k][0] * Math.cos((k + 2) * th + p.hm[k][1]);
    return v;
  }
  function rebuildPath(p, v) {
    var g = G.garden.gOf(v), n = 30, pts = [], i;
    p.g = g; p.pv = v;
    for (i = 0; i < n; i++) {
      var th = i / n * 6.2832, rr = p.R * g * prad(p, th) * (1 + 0.05 * Math.sin(th * 7 + v * 5));
      pts.push([p.x + Math.cos(th) * rr, p.y + Math.sin(th) * rr * p.sq]);
    }
    var ex = 0, ey = 0;
    for (i = 0; i < n; i++) { ex = Math.max(ex, Math.abs(pts[i][0] - p.x)); ey = Math.max(ey, Math.abs(pts[i][1] - p.y)); }
    p.ex = ex + 3; p.ey = ey + 3;   // 水たまりの外形の広がり（映り込みはこの範囲だけ描く）
    var path = new Path2D();
    path.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    path.closePath();
    p.path = path; p.tg = null; rimDirty = true;
  }

  // ---- 雨すじ ----
  var LAY = [{ n: 250, l0: 13, l1: 22, w: 1.0, a: 0.20, v: 900 },
             { n: 130, l0: 32, l1: 52, w: 1.6, a: 0.24, v: 1500 },
             { n: 46, l0: 78, l1: 128, w: 2.6, a: 0.27, v: 2300 }];
  var drops = [];
  var splash = [], sillSplash = [];
  var spotCv, spotCtx, spotScale = 0.5, spotsDirty = false;
  var groundY = 0;

  R.init = function (Lx, rsx) {
    L = Lx; rs = rsx;
    groundY = L.H * 0.672;
    drops = [];
    for (var k = 0; k < LAY.length; k++) {
      var arr = new Float32Array(LAY[k].n * 3);
      for (var i = 0; i < LAY[k].n; i++) {
        arr[i * 3] = rnd() * (L.W * 1.3) - L.W * 0.3;
        arr[i * 3 + 1] = rnd() * (L.H * 1.25) - L.H * 0.25;
        arr[i * 3 + 2] = LAY[k].l0 + rnd() * (LAY[k].l1 - LAY[k].l0);
      }
      drops.push(arr);
    }
    splash = []; sillSplash = [];
    spotCv = G.makeCanvas(L.W * spotScale, (L.H - groundY) * spotScale);
    spotCtx = spotCv.getContext('2d');
    spotsDirty = false;
    for (var p = 0; p < R.puddles.length; p++) { R.puddles[p].pv = -1; R.puddles[p].rip = []; }
  };

  var ang = 0.1, active = [0, 0, 0];
  var ripAcc = 0, splAcc = 0, spotAcc = 0, sillAcc = 0;
  var rimAll = null, rimDirty = true;   // 見えている水たまりのふちをまとめた形（ふちは1回で描く）

  // st: {rain, wet, puddle, wind, time}
  R.update = function (dt, st) {
    var k, i, rain = st.rain;
    var gust = st.wind * (0.6 + 0.4 * G.noise1(st.time * 0.7));
    ang = G.approach(ang, 0.07 + 0.24 * gust, 2, dt);
    var sn = Math.sin(ang), cn = Math.cos(ang);
    // 降りはじめは近くの大粒だけ。強くなると遠くまで白くけむる
    active[0] = Math.round(LAY[0].n * G.smooth(0.15, 0.9, rain));
    active[1] = Math.round(LAY[1].n * G.smooth(0.06, 0.8, rain));
    active[2] = rain > 0.004 ? Math.max(3, Math.round(LAY[2].n * G.smooth(0.0, 0.7, rain))) : 0;
    for (k = 0; k < 3; k++) {
      var arr = drops[k], v = LAY[k].v * dt, n = LAY[k].n;
      for (i = 0; i < n; i++) {
        var o = i * 3;
        arr[o] += sn * v; arr[o + 1] += cn * v;
        if (arr[o + 1] - arr[o + 2] > L.H) {
          arr[o + 1] = -rnd() * L.H * 0.25;
          arr[o] = rnd() * (L.W * 1.3) - L.W * 0.3;
        }
      }
    }
    // しみ（乾いた地面に落ちた最初の雨つぶ）
    if (rain > 0.004 && st.wet < 0.98) {
      spotAcc += dt * (18 + 900 * rain * rain + 260 * rain);
      spotCtx.fillStyle = 'rgba(26,22,22,0.46)';
      spotCtx.beginPath();
      var cnt = 0;
      while (spotAcc >= 1 && cnt < 80) {
        spotAcc -= 1; cnt++;
        var t = rnd(); t = t * 0.55 + t * t * 0.45;
        var sy = (L.H - groundY) * t, sx = rnd() * L.W, s = (2.2 + 6.5 * t) * (0.6 + rnd() * 0.8);
        spotCtx.moveTo((sx + s) * spotScale, sy * spotScale);
        spotCtx.ellipse(sx * spotScale, sy * spotScale, s * spotScale, s * (0.3 + 0.22 * t) * spotScale, 0, 0, 6.2832);
      }
      spotCtx.fill(); spotsDirty = true;
    } else if (st.wet >= 0.98 && spotsDirty) {
      spotCtx.clearRect(0, 0, spotCv.width, spotCv.height); spotsDirty = false;
    } else if (st.wet < 0.02 && spotsDirty && rain <= 0.004) {
      spotCtx.clearRect(0, 0, spotCv.width, spotCv.height); spotsDirty = false;
    }
    // 水たまりの波紋
    var P = R.puddles, p, q;
    if (st.puddle > 0.02 && rain > 0.004) {
      ripAcc += dt * (2 + 46 * rain);
      var tot = 0; for (i = 0; i < P.length; i++) tot += (P[i].gv || 0) * (P[i].gv || 0) * P[i].R * P[i].R * P[i].sq;
      if (tot <= 0) ripAcc = 0;   // まだ水たまりがない：波紋をためこまない
      while (ripAcc >= 1) {
        ripAcc -= 1;
        var pick = rnd() * tot;
        for (i = 0; i < P.length; i++) { pick -= (P[i].gv || 0) * (P[i].gv || 0) * P[i].R * P[i].R * P[i].sq; if (pick <= 0) break; }
        p = P[Math.min(i, P.length - 1)];
        if (p.rip.length < 14 && p.gv > 0) {
          var th = rnd() * 6.2832, rho = Math.sqrt(rnd()) * 0.9 * p.R * p.gv * prad(p, th);
          p.rip.push({ x: p.x + Math.cos(th) * rho, y: p.y + Math.sin(th) * rho * p.sq, t: 0, life: 0.75 + rnd() * 0.5, m: 0.7 + rnd() * 0.6 });
        }
      }
    }
    for (i = 0; i < P.length; i++) {
      p = P[i];
      for (q = p.rip.length - 1; q >= 0; q--) { p.rip[q].t += dt; if (p.rip[q].t > p.rip[q].life) p.rip.splice(q, 1); }
    }
    // 地面のはね
    if (rain > 0.004) {
      splAcc += dt * (4 + 150 * rain);
      while (splAcc >= 1) {
        splAcc -= 1;
        if (splash.length < 90) {
          var t2 = rnd(); t2 = t2 * 0.5 + t2 * t2 * 0.5;
          splash.push({ x: rnd() * L.W, y: groundY + 10 + (L.viewB - groundY - 10) * t2, t: 0, s: 0.5 + 1.3 * t2 });
        }
      }
      sillAcc += dt * (1 + 26 * rain);
      while (sillAcc >= 1) {
        sillAcc -= 1;
        if (sillSplash.length < 24) sillSplash.push({ x: L.fl + rnd() * (L.W - L.fl * 2), t: 0, s: 1.5 + rnd() * 1.2, sd: rnd() });
      }
    }
    for (i = splash.length - 1; i >= 0; i--) { splash[i].t += dt; if (splash[i].t > 0.2) splash.splice(i, 1); }
    for (i = sillSplash.length - 1; i >= 0; i--) { sillSplash[i].t += dt; if (sillSplash[i].t > 0.26) sillSplash.splice(i, 1); }
  };

  // ぬれた地面・しみ
  R.drawWet = function (ctx, st) {
    var w = st.wet;
    if (spotsDirty) {
      var a = 1 - G.smooth(0.6, 1, w);
      if (a > 0.01) { ctx.globalAlpha = a; ctx.drawImage(spotCv, 0, groundY, L.W, L.H - groundY); ctx.globalAlpha = 1; }
    }
    var u = G.smooth(0.2, 1, w) * 0.46, gl = st.gloom;
    if (u > 0.004) {
      ctx.fillStyle = 'rgba(' + Math.round(58 - 34 * gl) + ',' + Math.round(40 - 20 * gl) + ',' + Math.round(24 - 2 * gl) + ',' + u.toFixed(3) + ')';
      ctx.fillRect(0, groundY + 2, L.W, L.H - groundY);
    }
  };

  // 水たまり：空と雲と稲妻が映る。env: {cloudCanvas（空こみ）, reflect(ctx)}
  R.drawPuddles = function (ctx, st, env) {
    var P = R.puddles, i, q, p;
    var k = 0.74, yh = L.yh;
    for (i = 0; i < P.length; i++) {
      p = P[i];
      var pv = Math.min(1.06, p.f), vis = pv > 0.012;
      if (vis !== !!p.vis) { p.vis = vis; rimDirty = true; }
      if (!vis) { p.g = 0; p.pv = pv; continue; }
      if (Math.abs(pv - p.pv) > 0.004 || !p.path) rebuildPath(p, pv);
    }
    if (rimDirty) {
      rimAll = new Path2D(); rimDirty = false;
      for (i = 0; i < P.length; i++) if (P[i].vis) rimAll.addPath(P[i].path);
    }
    // ぬれたふち（全部まとめて）
    ctx.strokeStyle = 'rgba(40,28,18,0.30)'; ctx.lineWidth = 5; ctx.stroke(rimAll);
    for (i = 0; i < P.length; i++) {
      p = P[i];
      if (!p.vis) continue;
      ctx.save();
      ctx.clip(p.path);
      var bx = p.x - p.ex, bw = p.ex * 2, by = p.y - p.ey, bh = p.ey * 2;   // いまの水たまりの大きさだけ
      // 上下をひっくり返して空を描く（地平線を軸にした鏡）
      ctx.setTransform(rs, 0, 0, -k * rs, 0, yh * (1 + k) * rs);
      var sy0 = yh - (by + bh - yh) / k, sy1 = yh - (by - yh) / k;
      var cc = env.cloudCanvas, sc = cc.width / L.W;
      ctx.drawImage(cc, bx * sc, sy0 * sc, bw * sc, (sy1 - sy0) * sc, bx, sy0, bw, sy1 - sy0);
      if (env.reflect) env.reflect(ctx, bx, sy0, bw, sy1 - sy0);
      ctx.setTransform(rs, 0, 0, rs, 0, 0);
      // 水のにごりと、手前ほど底が見えて暗い（形が変わるまで使い回す）
      var tg = p.tg;
      if (!tg) {
        tg = p.tg = ctx.createLinearGradient(0, by, 0, by + bh);
        if (p.shallow) { tg.addColorStop(0, 'rgba(96,76,54,0.26)'); tg.addColorStop(1, 'rgba(84,64,44,0.44)'); }   // 浅い：底の土が少し見える
        else { tg.addColorStop(0, 'rgba(84,66,46,0.20)'); tg.addColorStop(1, 'rgba(60,46,32,0.50)'); }
      }
      ctx.fillStyle = tg; ctx.fillRect(bx, by, bw, bh);
      // 波紋（ほとんど見えない薄い輪は描かない）
      var ds = 0.55 + 0.9 * p.depth;
      for (q = 0; q < p.rip.length; q++) {
        var rp = p.rip[q], u = rp.t / rp.life, rr = (5 + 44 * u) * ds * rp.m;
        var al = (1 - u) * (1 - u) * 0.55;
        if (al < 0.012) continue;
        ctx.lineWidth = 1.2 + 1.2 * (1 - u);
        ctx.strokeStyle = 'rgba(226,234,244,' + al.toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rr, rr * p.sq, 0, 0, 6.2832); ctx.stroke();
        if (al > 0.05) {
          ctx.strokeStyle = 'rgba(20,24,34,' + (al * 0.6).toFixed(3) + ')';
          ctx.beginPath(); ctx.ellipse(rp.x, rp.y + 1.6, rr, rr * p.sq, 0, 0, 6.2832); ctx.stroke();
          if (u > 0.3) {
            ctx.strokeStyle = 'rgba(226,234,244,' + (al * 0.6).toFixed(3) + ')';
            ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rr * 0.5, rr * 0.5 * p.sq, 0, 0, 6.2832); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
    // 奥のふちの光（全部まとめて）
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.10 + 0.10 * (1 - st.dark)).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.stroke(rimAll);
  };

  R.drawSplashes = function (ctx, st) {
    var i, s, u;
    if (splash.length) {
      ctx.strokeStyle = 'rgba(214,224,238,' + (0.34 + 0.3 * st.flash).toFixed(3) + ')'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      ctx.beginPath();
      for (i = 0; i < splash.length; i++) {
        s = splash[i]; u = s.t / 0.2;
        var h = (3 + 5 * Math.sin(u * 3.14)) * s.s, w = (2 + 7 * u) * s.s;
        ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, s.y - h);
        ctx.moveTo(s.x - w * 0.5, s.y - h * 0.3); ctx.lineTo(s.x - w, s.y - h * 0.9);
        ctx.moveTo(s.x + w * 0.5, s.y - h * 0.3); ctx.lineTo(s.x + w, s.y - h * 0.9);
        ctx.moveTo(s.x + w, s.y); ctx.ellipse(s.x, s.y, w, w * 0.3, 0, 0, 6.2832);
      }
      ctx.stroke();
    }
  };
  // 窓の外のへりではねる大粒
  R.drawSillSplashes = function (ctx, st) {
    if (!sillSplash.length) return;
    var y = L.viewB, i, s, u;
    ctx.strokeStyle = 'rgba(224,232,244,' + (0.5 + 0.3 * st.flash).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath();
    for (i = 0; i < sillSplash.length; i++) {
      s = sillSplash[i]; u = s.t / 0.26;
      var h = (6 + 12 * Math.sin(u * 3.14)) * s.s * 0.6, w = (4 + 16 * u) * s.s * 0.6, g = 26 * u * u;
      ctx.moveTo(s.x, y); ctx.lineTo(s.x, y - h * 0.8);
      for (var j = -2; j <= 2; j++) {
        if (j === 0) continue;
        var dx = j * w * 0.5, dy = -h * (1.2 - Math.abs(j) * 0.25) + g;
        ctx.moveTo(s.x + dx + 1.4, y + dy); ctx.arc(s.x + dx, y + dy, 1.4, 0, 6.2832);
      }
    }
    ctx.stroke();
  };

  // k: 0=遠 1=中 2=近
  R.drawStreaks = function (ctx, k, st) {
    var n = active[k]; if (!n) return;
    var arr = drops[k], sn = Math.sin(ang), cn = Math.cos(ang), i;
    var a = LAY[k].a * (0.75 + 0.25 * st.dark) * (1 + 0.6 * st.flash);
    ctx.strokeStyle = 'rgba(206,216,232,' + a.toFixed(3) + ')';
    ctx.lineWidth = LAY[k].w; ctx.lineCap = 'round';
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      var o = i * 3, x = arr[o], y = arr[o + 1], l = arr[o + 2];
      ctx.moveTo(x, y); ctx.lineTo(x - sn * l, y - cn * l);
    }
    ctx.stroke();
  };

  // 強い雨で遠くが白くけむる
  R.drawVeil = function (ctx, st) {
    var a = G.smooth(0.1, 1, st.rain) * 0.62;
    if (a < 0.01) return;
    var y0 = L.H * 0.30, y1 = L.H * 0.72;
    var c = st.veilCol || [122, 132, 146];
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, G.rgb(c, 0)); g.addColorStop(0.68, G.rgb(c, a)); g.addColorStop(0.80, G.rgb(c, a * 0.9)); g.addColorStop(1, G.rgb(c, a * 0.25));
    ctx.fillStyle = g; ctx.fillRect(0, y0, L.W, y1 - y0);
  };
})();
