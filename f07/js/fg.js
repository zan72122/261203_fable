/* さくら まんかい — 目の前の枝 (大きく見える花)。
   1つの花芽から 3〜5輪が長い花柄で房になって下がる、そめいよしのの付き方を再現する。
   ひらくところは 花1輪ずつ 3D モデルから毎フレーム描き、止まっている房は画像にして使いまわす。 */
(function () {
  'use strict';
  var S = window.SAKURA;
  var clamp = S.clamp, lerp = S.lerp, smooth = S.smooth;
  var L2 = [-0.58, -0.81];
  var MAX_LIVE = 3, FL_DUR = 1.15, FL_GAP = 0.16;

  S.buildFg = function (seed, V) {
    var rng = S.makeRng(seed * 3 + 11), k = V.k;
    var oy = Math.min(Math.max(0, V.gy) * 0.45, 70);
    var FG = { V: V, clusters: [], ang: 0, av: 0, px: -160, py: 60 + oy, live: 0, queue: [], rng: rng, finale: false, events: 0 };

    /* ---- 枝の骨組み ---- */
    var chains = [];
    function bez3(p0, p1, p2, p3, t) {
      var m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
      return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
    }
    var P0 = [-56, 122 + oy], P1 = [140, 44 + oy], P2 = [340, 92 + oy], P3 = [548, 226 + oy];
    var main = [], i, N = 46;
    for (i = 0; i <= N; i++) {
      var t = i / N, p = bez3(P0, P1, P2, P3, t);
      p[0] += Math.sin(t * 17 + seed) * 2.2; p[1] += Math.cos(t * 13 + seed * 2) * 2.2;
      main.push({ x: p[0], y: p[1], r: lerp(9.2, 2.1, Math.pow(t, 0.85)) });
    }
    chains.push(main);
    function tangent(ch, idx) {
      var a = ch[Math.max(0, idx - 1)], b = ch[Math.min(ch.length - 1, idx + 1)];
      var dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
      return [dx / l, dy / l];
    }
    function twig(ch, idx, turn, len, r0, curl) {
      var tg = tangent(ch, idx), a0 = Math.atan2(tg[1], tg[0]) + turn, pts = [], n = Math.max(4, Math.round(len / 12));
      var x = ch[idx].x, y = ch[idx].y, a = a0;
      pts.push({ x: x, y: y, r: r0 });
      for (var q = 1; q <= n; q++) {
        a += curl / n + rng.range(-0.07, 0.07);
        x += Math.cos(a) * len / n; y += Math.sin(a) * len / n;
        pts.push({ x: x, y: y, r: lerp(r0, 1.25, q / n) });
      }
      chains.push(pts);
      return pts;
    }
    var tw = [];
    tw.push(twig(main, Math.round(N * 0.2), 0.95, 128, 3.6, 0.35));
    tw.push(twig(main, Math.round(N * 0.4), -0.85, 96, 3.2, 0.5));
    tw.push(twig(main, Math.round(N * 0.58), 0.9, 112, 3.0, -0.3));
    tw.push(twig(main, Math.round(N * 0.78), -0.8, 66, 2.4, 0.4));

    /* ---- 短枝と房の位置 ---- */
    var sites = [];
    function along(ch, from, step, side0) {
      var acc = step * rng.range(0.3, 0.8), side = side0;
      for (var q = Math.max(1, from); q < ch.length; q++) {
        var dx = ch[q].x - ch[q - 1].x, dy = ch[q].y - ch[q - 1].y;
        acc += Math.sqrt(dx * dx + dy * dy);
        if (acc >= step) {
          acc = 0; side = -side;
          var tg = tangent(ch, q), a = Math.atan2(tg[1], tg[0]) + side * rng.range(0.9, 1.4);
          var sl = rng.range(7, 13);
          sites.push({ bx: ch[q].x, by: ch[q].y, x: ch[q].x + Math.cos(a) * (sl + ch[q].r * 0.6), y: ch[q].y + Math.sin(a) * (sl + ch[q].r * 0.6), a: a, r: ch[q].r });
        }
      }
      var e = ch[ch.length - 1], tg2 = tangent(ch, ch.length - 1);
      sites.push({ bx: e.x, by: e.y, x: e.x + tg2[0] * 5, y: e.y + tg2[1] * 5, a: Math.atan2(tg2[1], tg2[0]), r: e.r, tip: true });
    }
    along(main, Math.round(N * 0.1), 78, 1);
    along(tw[0], 2, 62, -1); along(tw[1], 2, 60, 1); along(tw[2], 2, 60, 1); along(tw[3], 2, 60, -1);
    /* 画面の外に出るものは除く */
    sites = sites.filter(function (s) { return s.x > 26 && s.y > 30; });

    /* ---- 枝を画像に ---- */
    var bx0 = -70, by0 = 0, bw = 700, bh = 400 + oy;
    var bc = S.makeCanvas(bw * k, bh * k), c = bc.getContext('2d');
    c.setTransform(k, 0, 0, k, -bx0 * k, -by0 * k);
    c.lineCap = 'round';
    var ci, q;
    for (ci = chains.length - 1; ci >= 0; ci--) {
      var ch = chains[ci], offs = [];
      for (q = 0; q < ch.length; q++) {
        var tg = tangent(ch, q), nx = -tg[1], ny = tg[0], d = nx * L2[0] + ny * L2[1];
        offs.push([nx * d, ny * d]);
      }
      for (var pass = 0; pass < 4; pass++) {
        for (q = 1; q < ch.length; q++) {
          var r = (ch[q].r + ch[q - 1].r) / 2;
          var of = pass === 0 ? 0 : pass === 1 ? r * 0.2 : pass === 2 ? r * 0.5 : r * 0.82;
          if (pass === 3 && r < 2.2) continue;
          c.strokeStyle = pass === 0 ? '#2b1c1e' : pass === 1 ? '#57403c' : pass === 2 ? '#8d6e62' : 'rgba(236,206,178,0.75)';
          c.lineWidth = pass === 0 ? r * 2 : pass === 1 ? r * 1.5 : pass === 2 ? r * 0.72 : Math.max(0.6, r * 0.16);
          c.beginPath();
          c.moveTo(ch[q - 1].x + offs[q - 1][0] * of, ch[q - 1].y + offs[q - 1][1] * of);
          c.lineTo(ch[q].x + offs[q][0] * of, ch[q].y + offs[q][1] * of);
          c.stroke();
        }
      }
      /* 皮目 (横向きの小さなすじ) */
      for (q = 1; q < ch.length; q++) {
        var rr = ch[q].r; if (rr < 2.6) continue;
        var tg3 = tangent(ch, q), px = -tg3[1], py = tg3[0];
        var nl = 1 + rng.int(3);
        for (var j = 0; j < nl; j++) {
          var f = rng(), x0 = lerp(ch[q - 1].x, ch[q].x, f), y0 = lerp(ch[q - 1].y, ch[q].y, f);
          var a0 = rng.range(-0.75, 0.35), a1 = a0 + rng.range(0.15, 0.4);
          c.strokeStyle = rng() < 0.55 ? 'rgba(206,176,150,0.5)' : 'rgba(20,10,12,0.4)';
          c.lineWidth = rng.range(0.8, 1.5);
          c.beginPath(); c.moveTo(x0 + px * a0 * rr, y0 + py * a0 * rr); c.lineTo(x0 + px * a1 * rr, y0 + py * a1 * rr); c.stroke();
        }
      }
    }
    /* 短枝 (ふしくれだった短い枝) と芽のうろこ */
    for (i = 0; i < sites.length; i++) {
      var s = sites[i];
      c.strokeStyle = '#2e1e20'; c.lineWidth = 4.6; c.beginPath(); c.moveTo(s.bx, s.by); c.lineTo(s.x, s.y); c.stroke();
      c.strokeStyle = '#6a4e46'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(s.bx - 0.5, s.by - 0.7); c.lineTo(s.x - 0.5, s.y - 0.7); c.stroke();
      var dx = s.x - s.bx, dy = s.y - s.by, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      for (q = 1; q <= 3; q++) {
        var fx = s.bx + dx * q / 3.4, fy = s.by + dy * q / 3.4;
        c.strokeStyle = 'rgba(20,10,12,0.55)'; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(fx - dy / dl * 2.2, fy + dx / dl * 2.2); c.lineTo(fx + dy / dl * 2.2, fy - dx / dl * 2.2); c.stroke();
      }
      /* 芽鱗 */
      for (q = 0; q < 4; q++) {
        var ea = s.a + (q - 1.5) * 0.55;
        c.fillStyle = q % 2 ? '#7c5a3e' : '#5d4634';
        c.beginPath(); c.ellipse(s.x + Math.cos(ea) * 1.6, s.y + Math.sin(ea) * 1.6, 3.4, 2.0, ea, 0, 6.2832); c.fill();
      }
      c.fillStyle = 'rgba(214,190,140,0.5)'; c.fillRect(s.x - 1.6, s.y - 1.8, 1.4, 1.4);
    }
    FG.branch = bc; FG.brect = [bx0, by0, bw, bh];

    /* ---- 房 ---- */
    for (i = 0; i < sites.length; i++) {
      var st = sites[i];
      var nf = 3 + (rng() < 0.55 ? 1 : 0) + (rng() < 0.2 ? 1 : 0);
      var L = rng.range(20.5, 23.5);
      /* 重みで下がる: 付け根の向きと真下のあいだ */
      var hang = Math.atan2(Math.sin(st.a) * 0.45 + 1, Math.cos(st.a) * 0.45);
      var cl = { x: st.x, y: st.y, fl: [], state: 0, heat: 0, thr: rng.range(0.25, 0.7), t: 0, ang: 0, av: 0, freq: rng.range(1.1, 1.9), L: L, sprite: null, z: rng() };
      var ord = [];
      for (q = 0; q < nf; q++) ord.push(q);
      for (q = nf - 1; q > 0; q--) { var jj = rng.int(q + 1), tm = ord[q]; ord[q] = ord[jj]; ord[jj] = tm; }
      for (q = 0; q < nf; q++) {
        var th = hang + (q - (nf - 1) / 2) * rng.range(0.42, 0.62) + rng.range(-0.12, 0.12);
        var pz = rng.range(-0.25, 0.75) * (q % 2 ? 1 : 0.6);
        var ped = S.v3norm([Math.cos(th), Math.sin(th), pz]);
        var away = rng() < 0.13;
        var ko = S.v3norm([ped[0] * 0.4 + rng.range(-0.4, 0.4), ped[1] * 0.4 + rng.range(-0.15, 0.4), away ? rng.range(-0.5, 0) : rng.range(0.6, 1.1)]);
        cl.fl.push({ sp: S.makeFlowerSpec(rng), L: L * rng.range(0.94, 1.06), ped: ped, ko: ko, pl: rng.range(1.15, 1.6), spin: rng.range(0, 6.28), o: 0, ord: ord[q], started: false });
      }
      cl.fl.sort(function (a, b) { return (a.ped[2] + a.ko[2] * 0.3) - (b.ped[2] + b.ko[2] * 0.3); });
      cl.R = L * 3.25 + 4;
      cl.cx = cl.x + Math.cos(hang) * L * 1.5; cl.cy = cl.y + Math.sin(hang) * L * 1.5;
      FG.clusters.push(cl);
    }
    FG.clusters.sort(function (a, b) { return a.z - b.z; });

    /* はじめから開いている花: 5〜6輪 (気象庁の「開花」= 標本木で5〜6輪以上 にあわせる) */
    var cand = FG.clusters.filter(function (c2) { return c2.fl.length === 3 && c2.x > 120 && c2.x < 470; });
    if (cand.length < 2) cand = FG.clusters.slice(0, 2);
    cand.sort(function (a, b) { return a.x - b.x; });
    var first = [cand[0], cand[cand.length - 1]];
    for (i = 0; i < first.length; i++) { for (q = 0; q < first[i].fl.length; q++) first[i].fl[q].o = 1; first[i].state = 2; }
    FG.initialOpen = first[0].fl.length + (first[1] !== first[0] ? first[1].fl.length : 0);
    for (i = 0; i < FG.clusters.length; i++) renderSprite(FG, FG.clusters[i]);
    return FG;
  };

  /* 房の中の花1輪を描く (座標は房の付け根を原点に) */
  function drawOne(ctx, f, x, y) {
    var o = f.o, L = f.L;
    var len = L * lerp(0.62, f.pl, smooth(0, 1, o));
    var m = smooth(0.12, 0.85, o);
    var kd = S.v3norm([lerp(f.ped[0], f.ko[0], m), lerp(f.ped[1], f.ko[1], m), lerp(f.ped[2], f.ko[2], m)]);
    var ex = x + f.ped[0] * len, ey = y + f.ped[1] * len;
    var fx = ex + kd[0] * L * 0.5, fy = ey + kd[1] * L * 0.5;
    S.drawFlower(ctx, fx, fy, L, S.basisFromAxis(kd, f.spin), o, f.sp, { detail: 2, base: [x, y] });
    f.fx = fx - x; f.fy = fy - y;
  }
  function renderSprite(FG, cl) {
    var k = FG.V.k, R = cl.R;
    if (!cl.sprite) cl.sprite = S.makeCanvas(R * 2 * k, R * 2 * k);
    var c = cl.sprite.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cl.sprite.width, cl.sprite.height);
    c.setTransform(k, 0, 0, k, R * k, R * k);
    for (var q = 0; q < cl.fl.length; q++) drawOne(c, cl.fl[q], 0, 0);
  }

  function start(FG, cl) {
    if (cl.state !== 0) return;
    cl.state = 1; cl.t = 0; FG.live++;
  }
  function request(FG, cl) {
    if (cl.state !== 0 || cl.queued) return;
    if (FG.live < MAX_LIVE) start(FG, cl); else { cl.queued = true; FG.queue.push(cl); }
  }

  /* あたたまった房からひらく */
  S.fgWarm = function (FG, x, y, R, rate) {
    var C = FG.clusters, R2 = R * R;
    for (var i = 0; i < C.length; i++) {
      var cl = C[i]; if (cl.state !== 0 || cl.queued) continue;
      var dx = cl.cx - x, dy = cl.cy - y, d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      cl.heat += rate * (1 - d2 / R2);
      if (cl.heat >= cl.thr) request(FG, cl);
    }
  };
  S.fgOpenRandom = function (FG, rng) {
    var C = FG.clusters, n = C.length, s = rng.int(n);
    for (var i = 0; i < n; i++) { var cl = C[(s + i) % n]; if (cl.state === 0 && !cl.queued) { request(FG, cl); return; } }
  };
  S.fgOpenAll = function (FG) {
    if (FG.finale) return;
    FG.finale = true;
    for (var i = 0; i < FG.clusters.length; i++) request(FG, FG.clusters[i]);
  };
  S.fgAllOpen = function (FG) {
    for (var i = 0; i < FG.clusters.length; i++) if (FG.clusters[i].state !== 2) return false;
    return true;
  };

  S.fgUpdate = function (FG, dt, G) {
    var C = FG.clusters, i, q;
    /* 枝ぜんたいの ゆれ */
    S.windAt(260, 150);
    var w0 = 6.2832 * 0.55, kS = w0 * w0;
    FG.av += (-kS * FG.ang - 2 * 0.3 * w0 * FG.av + (S.wx * 0.0042 + S.wy * 0.003) * kS) * dt;
    FG.ang += FG.av * dt;
    FG.ang = clamp(FG.ang, -0.035, 0.035);
    for (i = 0; i < C.length; i++) {
      var cl = C[i];
      /* 房は花柄でぶらさがって ゆれる */
      S.windAt(cl.cx, cl.cy);
      var w1 = 6.2832 * cl.freq, k1 = w1 * w1;
      cl.av += (-k1 * cl.ang - 2 * 0.16 * w1 * cl.av + (-S.wx * 0.05 + S.wy * 0.02) * k1 + FG.av * -6) * dt;
      cl.ang += cl.av * dt;
      cl.ang = clamp(cl.ang, -0.5, 0.5);
      if (cl.state !== 1) continue;
      cl.t += dt;
      var done = true;
      for (q = 0; q < cl.fl.length; q++) {
        var f = cl.fl[q], u = (cl.t - f.ord * FL_GAP) / FL_DUR;
        if (u > 0 && !f.started) { f.started = true; FG.events++; if (S.Audio) S.Audio.pop(0.55 + 0.4 * (1 - cl.y / 400), true); }
        f.o = u <= 0 ? 0 : u >= 1 ? 1 : S.easeInOut(u);
        if (u < 1) done = false;
      }
      if (done) {
        cl.state = 2; FG.live--; renderSprite(FG, cl);
        while (FG.queue.length && FG.live < MAX_LIVE) { var nx = FG.queue.shift(); nx.queued = false; start(FG, nx); }
      }
    }
  };

  S.fgDraw = function (ctx, FG) {
    var C = FG.clusters, br = FG.brect, i, q;
    ctx.save();
    ctx.translate(FG.px, FG.py); ctx.rotate(FG.ang); ctx.translate(-FG.px, -FG.py);
    ctx.drawImage(FG.branch, br[0], br[1], br[2], br[3]);
    for (i = 0; i < C.length; i++) {
      var cl = C[i];
      ctx.save(); ctx.translate(cl.x, cl.y); ctx.rotate(cl.ang);
      if (cl.state === 1) { for (q = 0; q < cl.fl.length; q++) drawOne(ctx, cl.fl[q], 0, 0); }
      else ctx.drawImage(cl.sprite, -cl.R, -cl.R, cl.R * 2, cl.R * 2);
      ctx.restore();
    }
    ctx.restore();
  };

  /* 花びらを手ばなす */
  function shedFrom(FG, cl, P, rng, n) {
    for (var j = 0; j < n; j++) {
      var f = cl.fl[rng.int(cl.fl.length)];
      if (f.o < 1 || f.fx === undefined) continue;
      var a = rng.range(0, 6.28), r = f.L * 0.6;
      S.petalsSpawn(P, cl.x + f.fx + Math.cos(a) * r, cl.y + f.fy + Math.sin(a) * r, 2, rng.range(-0.2, 0.2), 0);
    }
  }
  S.fgShed = function (FG, P, rng) {
    var cl = FG.clusters[rng.int(FG.clusters.length)];
    if (cl.state === 2) shedFrom(FG, cl, P, rng, 1);
  };
  S.fgShedNear = function (FG, x, y, P, rng) {
    for (var i = 0; i < FG.clusters.length; i++) {
      var cl = FG.clusters[i]; if (cl.state !== 2) continue;
      var dx = cl.cx - x, dy = cl.cy - y;
      if (dx * dx + dy * dy < 150 * 150 && rng() < 0.5) shedFrom(FG, cl, P, rng, 1);
    }
  };
  S.fgShake = function (FG, x, y, P, rng) {
    for (var i = 0; i < FG.clusters.length; i++) {
      var cl = FG.clusters[i];
      var dx = cl.cx - x, dy = cl.cy - y, d2 = dx * dx + dy * dy;
      if (d2 > 120 * 120) continue;
      cl.av += (dx >= 0 ? 1 : -1) * 2.2 * (1 - Math.sqrt(d2) / 120);
      if (cl.state === 2) shedFrom(FG, cl, P, rng, 2);
    }
  };
  S.fgRestore = function (FG, old) {
    for (var i = 0; i < FG.clusters.length && i < old.clusters.length; i++) {
      if (old.clusters[i].state !== 0 && FG.clusters[i].state === 0) {
        var cl = FG.clusters[i];
        for (var q = 0; q < cl.fl.length; q++) { cl.fl[q].o = 1; cl.fl[q].started = true; }
        cl.state = 2; renderSprite(FG, cl);
      }
    }
  };
})();
