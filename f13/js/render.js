// 描画: 地面 → 影 → (奥から順に) 茎・葉・花 → 合図の光
(function () {
  'use strict';
  var OJ = window.OJ, D = OJ.DEG, Sc = OJ.Scene, P = OJ.Plant, S = OJ.Sprites;
  var R = OJ.Render = { stats: { leaflets: 0 }, skip: {} };

  var items = [];
  var chunks = [];

  R.prepare = function () {
    // 茎を短いかたまりに分けて、葉と一緒に奥行き順に描く
    chunks = [];
    for (var b = 0; b < P.branches.length; b++) {
      var br = P.branches[b], step = 6;
      for (var i = 0; i < br.n - 1; i += step) {
        var i1 = Math.min(br.n - 1, i + step);
        var ch = { type: 0, b: b, i0: i, i1: i1, depth: 0, pr: [], mk: [] };
        var s0 = br.s[i], s1 = br.s[i1];
        for (var p = 0; p < br.prickles.length; p++) if (br.prickles[p].s >= s0 && br.prickles[p].s < s1) ch.pr.push(br.prickles[p]);
        chunks.push(ch);
      }
    }
    for (var m = 0; m < P.markers.length; m++) {
      var mk = P.markers[m];
      if (mk.kind !== 'stem') continue;
      for (var c = 0; c < chunks.length; c++) {
        var cc = chunks[c], bb = P.branches[cc.b];
        if (cc.b === mk.b && mk.s >= bb.s[cc.i0] && mk.s <= bb.s[cc.i1]) { cc.mk.push(mk); break; }
      }
    }
    R.reproject();
  };
  R.reproject = function () {
    var tmp = [0, 0, 0];
    for (var c = 0; c < chunks.length; c++) {
      var ch = chunks[c], br = P.branches[ch.b], im = (ch.i0 + ch.i1) >> 1;
      ch.depth = br.sz[im];
      for (var p = 0; p < ch.pr.length; p++) {
        var q = ch.pr[p], base = [q.p[0] + q.dir[0] * q.r * 0.9, q.p[1] + q.dir[1] * q.r * 0.9, q.p[2] + q.dir[2] * q.r * 0.9];
        var tip = [base[0] + q.dir[0] * q.len - q.t[0] * q.len * 0.55, base[1] + q.dir[1] * q.len - q.t[1] * q.len * 0.55, base[2] + q.dir[2] * q.len - q.t[2] * q.len * 0.55];
        var b1 = [base[0] + q.t[0] * 0.09, base[1] + q.t[1] * 0.09, base[2] + q.t[2] * 0.09];
        var b2 = [base[0] - q.t[0] * 0.09, base[1] - q.t[1] * 0.09, base[2] - q.t[2] * 0.09];
        Sc.proj(tip[0], tip[1], tip[2], tmp); q.st = [tmp[0], tmp[1]];
        Sc.proj(b1[0], b1[1], b1[2], tmp); q.s1 = [tmp[0], tmp[1]];
        Sc.proj(b2[0], b2[1], b2[2], tmp); q.s2 = [tmp[0], tmp[1]];
      }
    }
  };

  function glowEnv(dt) {
    if (dt < 0) return 0;
    var r = dt < 0.05 ? dt / 0.05 : 1;
    return r * Math.exp(-dt / 0.42);
  }

  // 光の画面上の向き (ハイライトをつける側)
  var LS = [0, 0];
  function lightScreen() {
    var L = Sc.L, r = Sc.r, u = Sc.u;
    var x = L[0] * r[0] + L[1] * r[1] + L[2] * r[2], y = -(L[0] * u[0] + L[1] * u[1] + L[2] * u[2]);
    var l = Math.hypot(x, y) || 1;
    LS[0] = x / l; LS[1] = y / l;
  }

  // 円柱らしい陰影の線 (暗い縁 → 地色 → ハイライト)
  function tube(ctx, xs, ys, i0, i1, w, col, now) {
    var dx = xs[i1] - xs[i0], dy = ys[i1] - ys[i0], l = Math.hypot(dx, dy) || 1;
    var nx = -dy / l, ny = dx / l;
    if (nx * LS[0] + ny * LS[1] < 0) { nx = -nx; ny = -ny; }
    var i;
    ctx.lineWidth = w;
    ctx.strokeStyle = OJ.rgb([col[0] * 0.5, col[1] * 0.5, col[2] * 0.5]);
    ctx.beginPath(); ctx.moveTo(xs[i0], ys[i0]);
    for (i = i0 + 1; i <= i1; i++) ctx.lineTo(xs[i], ys[i]);
    ctx.stroke();
    var o = w * 0.13;
    ctx.lineWidth = w * 0.70;
    ctx.strokeStyle = OJ.rgb(col);
    ctx.beginPath(); ctx.moveTo(xs[i0] + nx * o, ys[i0] + ny * o);
    for (i = i0 + 1; i <= i1; i++) ctx.lineTo(xs[i] + nx * o, ys[i] + ny * o);
    ctx.stroke();
    o = w * 0.25;
    ctx.lineWidth = Math.max(0.6, w * 0.20);
    ctx.strokeStyle = OJ.rgb([col[0] * 1.5 + 30, col[1] * 1.45 + 30, col[2] * 1.3 + 25], 0.55);
    ctx.beginPath(); ctx.moveTo(xs[i0] + nx * o, ys[i0] + ny * o);
    for (i = i0 + 1; i <= i1; i++) ctx.lineTo(xs[i] + nx * o, ys[i] + ny * o);
    ctx.stroke();
  }

  function drawChunk(ctx, ch, now) {
    var br = P.branches[ch.b], im = (ch.i0 + ch.i1) >> 1;
    var k = Sc.f / br.sz[im];
    var t = br.s[im] / br.len;
    var col = OJ.mix3(br.col0, br.col1, Math.pow(t, 1.3));
    var w = Math.max(1.2, br.rad[im] * 2 * k);
    ctx.lineCap = 'butt';
    tube(ctx, br.sx, br.sy, Math.max(0, ch.i0 - 1), ch.i1, w, col, now);
    ctx.lineCap = 'round';
    // とげ
    if (ch.pr.length) {
      ctx.fillStyle = OJ.rgb([col[0] * 1.1 + 20, col[1] * 0.8, col[2] * 0.75]);
      ctx.beginPath();
      for (var p = 0; p < ch.pr.length; p++) {
        var q = ch.pr[p];
        ctx.moveTo(q.s1[0], q.s1[1]); ctx.lineTo(q.st[0], q.st[1]); ctx.lineTo(q.s2[0], q.s2[1]); ctx.closePath();
      }
      ctx.fill();
      ctx.fillStyle = 'rgba(235,220,190,0.8)';
      ctx.beginPath();
      for (var p2 = 0; p2 < ch.pr.length; p2++) {
        var q2 = ch.pr[p2];
        ctx.moveTo(q2.st[0] + 0.8, q2.st[1]); ctx.arc(q2.st[0], q2.st[1], 0.8 * Sc.dpr * 0.7, 0, 6.283);
      }
      ctx.fill();
    }
    // 茎を伝わる合図の光
    if (ch.mk.length) {
      var lit = false;
      for (var m = 0; m < ch.mk.length; m++) {
        var mk = ch.mk[m], e = glowEnv(now - mk.glowT) * mk.glowA;
        if (e < 0.02) continue;
        if (!lit) { ctx.globalCompositeOperation = 'lighter'; lit = true; }
        var gs = (1.3 + 0.6 * e) * k;
        ctx.globalAlpha = Math.min(1, e * 0.8);
        ctx.drawImage(S.glow, mk.sx - gs / 2, mk.sy - gs / 2, gs, gs);
      }
      if (lit) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    }
  }

  // ---- 葉 ----
  var PH0 = 5 * D, PH1 = 84 * D, PS0 = 14 * D, PS1 = 52 * D;
  var pinOrder = [0, 0, 0, 0];

  function drawLeaf(ctx, lf, now) {
    var C = Sc.C, cr = Sc.r, cu = Sc.u, L = Sc.L;
    var ND1 = S.ND - 1, NT1 = S.NT - 1;
    var B = lf.baseS, T = lf.tipS;
    var kb = Sc.f / B[2], kt = Sc.f / T[2];
    // 葉柄 (少し弓なり)
    var mx = (B[0] + T[0]) / 2, my = (B[1] + T[1]) / 2 - 0.25 * kb * lf.scale;
    var pw = Math.max(1, 0.15 * lf.scale * (kb + kt) / 2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgb(58,62,30)';
    ctx.lineWidth = pw * 1.25;
    ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.quadraticCurveTo(mx, my, T[0], T[1]); ctx.stroke();
    ctx.strokeStyle = 'rgb(112,124,62)';
    ctx.lineWidth = pw * 0.8;
    ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.quadraticCurveTo(mx, my, T[0], T[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,215,150,0.45)';
    ctx.lineWidth = Math.max(0.5, pw * 0.25);
    ctx.beginPath(); ctx.moveTo(B[0] - 0.3 * pw, B[1] - 0.3 * pw); ctx.quadraticCurveTo(mx - 0.3 * pw, my - 0.3 * pw, T[0] - 0.3 * pw, T[1] - 0.3 * pw); ctx.stroke();
    // 主葉枕 (付け根のふくらみ)
    var pk = 0.75 / lf.plen, pvx = B[0] + (T[0] - B[0]) * pk, pvy = B[1] + (T[1] - B[1]) * pk;
    ctx.strokeStyle = 'rgb(62,68,32)';
    ctx.lineWidth = pw * 2.0;
    ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(pvx, pvy); ctx.stroke();
    ctx.strokeStyle = 'rgb(122,130,66)';
    ctx.lineWidth = pw * 1.4;
    ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(pvx, pvy); ctx.stroke();
    ctx.strokeStyle = 'rgba(215,220,165,0.35)';
    ctx.lineWidth = pw * 0.45;
    ctx.beginPath(); ctx.moveTo(B[0] - pw * 0.35, B[1] - pw * 0.35); ctx.lineTo(pvx - pw * 0.35, pvy - pw * 0.35); ctx.stroke();

    // 羽片を奥から順に
    var np = lf.pins.length, i, j;
    for (i = 0; i < np; i++) pinOrder[i] = lf.pins[i];
    for (i = 1; i < np; i++) { var x = pinOrder[i]; j = i - 1; while (j >= 0 && pinOrder[j].depth < x.depth) { pinOrder[j + 1] = pinOrder[j]; j--; } pinOrder[j + 1] = x; }

    // 葉からカメラへの向き
    var vx = C[0] - lf.tip[0], vy = C[1] - lf.tip[1], vz = C[2] - lf.tip[2], vl = Math.hypot(vx, vy, vz);
    vx /= vl; vy /= vl; vz /= vl;
    var ao = lf.ao, dpr = Sc.dpr;
    var leafSpr = S.leaf;
    var count = 0;

    for (var q = 0; q < np; q++) {
      var pn = pinOrder[q];
      var r = pn.r, s = pn.s, n = pn.nrm;
      var first = P.pairs[pn.p0], last = P.pairs[pn.p0 + pn.n - 1];
      // 羽片の軸
      var kr = Sc.f / first.sz;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = 'rgb(92,118,52)';
      ctx.lineWidth = Math.max(0.7, 0.06 * lf.scale * kr);
      var cached = pn.maxFold < 0.002 && !R.noCache;
      if (!cached) {
        ctx.beginPath();
        ctx.moveTo(T[0], T[1]);
        ctx.lineTo(last.sx, last.sy);
        ctx.stroke();
      }
      // 副葉枕
      ctx.fillStyle = 'rgb(140,150,80)';
      ctx.beginPath(); ctx.arc(T[0], T[1], Math.max(0.8, 0.09 * lf.scale * kt), 0, 6.283); ctx.fill();

      var rcx = r[0] * cr[0] + r[1] * cr[1] + r[2] * cr[2], rcy = -(r[0] * cu[0] + r[1] * cu[1] + r[2] * cu[2]);
      var scx = s[0] * cr[0] + s[1] * cr[1] + s[2] * cr[2], scy = -(s[0] * cu[0] + s[1] * cu[1] + s[2] * cu[2]);
      var ncx = n[0] * cr[0] + n[1] * cr[1] + n[2] * cr[2], ncy = -(n[0] * cu[0] + n[1] * cu[1] + n[2] * cu[2]);
      // 奥行き方向 (並べ替え用)
      var cw = Sc.w;
      var rw = r[0] * cw[0] + r[1] * cw[1] + r[2] * cw[2], sw = s[0] * cw[0] + s[1] * cw[1] + s[2] * cw[2], nw = n[0] * cw[0] + n[1] * cw[1] + n[2] * cw[2];
      // 光・視線との内積を基底ごとに前計算
      var rL = r[0] * L[0] + r[1] * L[1] + r[2] * L[2], sL = s[0] * L[0] + s[1] * L[1] + s[2] * L[2], nL = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
      var sV = s[0] * vx + s[1] * vy + s[2] * vz, nV = n[0] * vx + n[1] * vy + n[2] * vz;

      if (cached) {
        count += drawPinnaCached(ctx, pn, lf, T, rcx, rcy, scx, scy, sV, nV, sL, nL, ao);
      } else for (var k = 0; k < pn.n; k++) {
        var pr = P.pairs[pn.p0 + k];
        var f = pr.fold.v;
        f += (1 - f) * 0.035 * Math.sin(now * 2.7 + pr.ph + P.wind);
        var phi = PH0 + (PH1 - PH0) * f, psi = PS0 + (PS1 - PS0) * f;
        var cph = Math.cos(phi), sph = Math.sin(phi), cps = Math.cos(psi), sps = Math.sin(psi);
        var kk = Sc.f / pr.sz;
        var len = pr.len * kk, wid = pr.wid * kk;
        // 二枚の小葉 (σ=-1, +1) の奥行き: u2·w = (σ s cph + n sph) cps·w + r sps·w
        var dA = (-sw * cph + nw * sph) * cps + rw * sps;
        var dB = (sw * cph + nw * sph) * cps + rw * sps;
        var s0 = dA > dB ? -1 : 1;
        for (var e = (f > 0.9 ? 1 : 0); e < 2; e++) {
          var sg = e === 0 ? s0 : -s0;
          // u1 = σ s cph + n sph ; n1 = n cph - σ s sph ; u2 = u1 cps + r sps
          // 画面上の u2, v を基底の画面ベクトルの線形結合で求める
          var a1 = sg * cph * cps, a2 = sph * cps, a3 = sps;        // u2 = a1 s + a2 n + a3 r
          var ux = a1 * scx + a2 * ncx + a3 * rcx, uy = a1 * scy + a2 * ncy + a3 * rcy;
          // n1 = cph n - σ sph s
          // v = -σ (n1 × u2)。 n1×u2 を基底 (s, r, n は右手系で s×r = n, r×n = s, n×s = r) で計算
          // n1 = b_s s + b_n n, u2 = a1 s + a2 n + a3 r
          var bs = -sg * sph, bn = cph;
          // (b_s s + b_n n) × (a1 s + a2 n + a3 r) = b_s a2 (s×n) + b_s a3 (s×r) + b_n a1 (n×s) + b_n a3 (n×r)
          //  s×n = -r, s×r = n, n×s = r, n×r = -s
          var cr_r = -bs * a2 + bn * a1, cr_n = bs * a3, cr_s = -bn * a3;
          var vxs = -sg * (cr_s * scx + cr_n * ncx + cr_r * rcx), vys = -sg * (cr_s * scy + cr_n * ncy + cr_r * rcy);
          // 面の向き
          var fv = bs * sV + bn * nV;               // n1·V
          var fl = bs * sL + bn * nL;               // n1·L
          var under = 0;
          if (fv < 0) { under = 1; fl = -fl; }
          var spr, jt = pr.jit;
          if (fl >= 0) spr = leafSpr[pr.var][under][0][Math.round(OJ.clamp(fl * ao * 1.05 + jt, 0, 1) * ND1)];
          else spr = leafSpr[pr.var][under][1][Math.round(OJ.clamp(-fl * ao + jt, 0, 1) * NT1)];
          ctx.setTransform(ux * len, uy * len, vxs * wid, vys * wid, pr.sx + sg * scx * 0.05 * kk, pr.sy + sg * scy * 0.05 * kk);
          if (!R.skip.lf) ctx.drawImage(spr, 0, -0.5, 1, 1);
          count++;
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // 合図の光 (羽片)
      var any = false;
      for (var g = 0; g < pn.n; g++) {
        var pg = P.pairs[pn.p0 + g], ev = glowEnv(now - pg.glowT) * pg.glowA;
        if (ev < 0.02) continue;
        if (!any) { ctx.globalCompositeOperation = 'lighter'; any = true; }
        var kg = Sc.f / pg.sz, gsz = (1.25 + 0.55 * ev) * kg * lf.scale;
        ctx.globalAlpha = Math.min(1, ev * 0.75);
        ctx.drawImage(S.glow, pg.sx - gsz / 2, pg.sy - gsz / 2, gsz, gsz);
      }
      var evp = glowEnv(now - pn.glowT) * pn.glowA;
      if (evp > 0.02) {
        if (!any) { ctx.globalCompositeOperation = 'lighter'; any = true; }
        var gp = 2.0 * kt * lf.scale;
        ctx.globalAlpha = Math.min(1, evp * 0.8);
        ctx.drawImage(S.glow, T[0] - gp / 2, T[1] - gp / 2, gp, gp);
      }
      if (any) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    }
    // 葉柄の光
    var anyp = false;
    for (var m = 0; m < lf.ptMark.length; m++) {
      var mk = lf.ptMark[m], em = glowEnv(now - mk.glowT) * mk.glowA;
      if (em < 0.02) continue;
      if (!anyp) { ctx.globalCompositeOperation = 'lighter'; anyp = true; }
      var gm = (1.4 + 0.6 * em) * (Sc.f / mk.sz) * (m < 2 ? 1.4 : 1);
      ctx.globalAlpha = Math.min(1, em * 0.8);
      ctx.drawImage(S.glow, mk.sx - gm / 2, mk.sy - gm / 2, gm, gm);
    }
    if (anyp) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    R.stats.leaflets += count;
  }

  // ---- 動いていない羽片は、羽片の平面に描いた絵を 1 回で描く ----
  // (開いた小葉は羽片の平面にほぼ並ぶので、平面の絵をアフィン変換すれば同じ見え方になる)
  var cph0 = Math.cos(PH0), sph0 = Math.sin(PH0), cps0 = Math.cos(PS0), sps0 = Math.sin(PS0);
  function toneFor(sg, sV, nV, sL, nL, ao) {
    var bs = -sg * sph0, bn = cph0;
    var fv = bs * sV + bn * nV, fl = bs * sL + bn * nL, under = 0;
    if (fv < 0) { under = 1; fl = -fl; }
    return { under: under, fl: fl };
  }
  function renderPinnaCache(pn, lf, k, ta, tb, ao) {
    var maxL = 0, i;
    for (i = 0; i < pn.n; i++) maxL = Math.max(maxL, P.pairs[pn.p0 + i].len);
    var cs = k;
    var W = Math.ceil((pn.len + 0.9) * cs) + 4, H = Math.ceil((2 * maxL + 0.5) * cs) + 4;
    var c = pn.cache;
    if (!c || c.width < W || c.height < H || c.width > W * 1.5) { c = pn.cache = OJ.mkCanvas(W, H); }
    var g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    var X0 = 2, Y0 = c.height / 2;
    pn.cX0 = X0; pn.cY0 = Y0; pn.cacheK = k;
    // 軸
    g.strokeStyle = 'rgb(92,118,52)';
    g.lineCap = 'round';
    g.lineWidth = Math.max(0.7, 0.06 * lf.scale * k);
    g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X0 + P.pairs[pn.p0 + pn.n - 1].x * cs, Y0); g.stroke();
    var ND1 = S.ND - 1, NT1 = S.NT - 1, spr = S.leaf;
    for (i = 0; i < pn.n; i++) {
      var pr = P.pairs[pn.p0 + i];
      var len = pr.len * cs, wid = pr.wid * cs;
      for (var e = 0; e < 2; e++) {
        var sg = e === 0 ? -1 : 1, t = sg < 0 ? ta : tb;
        var a1 = sg * cph0 * cps0, a2 = sph0 * cps0, a3 = sps0;
        var bs = -sg * sph0, bn = cph0;
        var cr_r = -bs * a2 + bn * a1, cr_s = -bn * a3;
        var fl = t.fl, jt = pr.jit, sp;
        if (fl >= 0) sp = spr[pr.var][t.under][0][Math.round(OJ.clamp(fl * ao * 1.05 + jt, 0, 1) * ND1)];
        else sp = spr[pr.var][t.under][1][Math.round(OJ.clamp(-fl * ao + jt, 0, 1) * NT1)];
        // 局所座標: x = 羽片の軸方向 (r), y = 横方向 (s)
        g.setTransform(a3 * len, a1 * len, -sg * cr_r * wid, -sg * cr_s * wid, X0 + pr.x * cs, Y0 + sg * 0.05 * cs);
        g.drawImage(sp, 0, -0.5, 1, 1);
      }
    }
  }
  function drawPinnaCached(ctx, pn, lf, T, rcx, rcy, scx, scy, sV, nV, sL, nL, ao) {
    var k = Sc.f / pn.depth;
    var ta = toneFor(-1, sV, nV, sL, nL, ao), tb = toneFor(1, sV, nV, sL, nL, ao);
    var ND1 = S.ND - 1;
    var key = ta.under * 4000 + tb.under * 2000 + Math.round(OJ.clamp(ta.fl, -1, 1) * ND1 + 20) * 40 + Math.round(OJ.clamp(tb.fl, -1, 1) * ND1 + 20);
    var ratio = pn.cacheK ? k / pn.cacheK : 0;
    if (!pn.cache || key !== pn.cacheKey || ratio > 1.12 || ratio < 0.8) {
      renderPinnaCache(pn, lf, k, ta, tb, ao);
      pn.cacheKey = key;
    }
    var cs = pn.cacheK;
    // 羽片の軸の画面上の向き (根もと→先端の実際の投影から求めて、端のずれを防ぐ)
    var last = P.pairs[pn.p0 + pn.n - 1];
    var ex = last.sx - T[0], ey = last.sy - T[1], el = Math.hypot(ex, ey) || 1;
    var rl = Math.hypot(rcx, rcy) || 1e-6;
    var kr = el / (last.x * rl) || k;   // 実際の長さに合わせた倍率
    var ax = rcx * kr / cs, ay = rcy * kr / cs, bx = scx * k / cs, by = scy * k / cs;
    ctx.setTransform(ax, ay, bx, by, T[0] - pn.cX0 * ax - pn.cY0 * bx, T[1] - pn.cX0 * ay - pn.cY0 * by);
    ctx.drawImage(pn.cache, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return 1;
  }

  function drawFlower(ctx, fw, now) {
    var bs = [0, 0, 0];
    Sc.proj(fw.base[0], fw.base[1], fw.base[2], bs);
    var hs = fw.hs, k = Sc.f / hs[2];
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgb(96,92,52)';
    ctx.lineWidth = Math.max(0.8, 0.09 * k);
    ctx.beginPath(); ctx.moveTo(bs[0], bs[1]);
    ctx.quadraticCurveTo((bs[0] + hs[0]) / 2 + 0.4 * k, (bs[1] + hs[1]) / 2, hs[0], hs[1]); ctx.stroke();
    var rb = 0.48 * k, rf = 1.4 * k * (1 + 0.02 * Math.sin(now * 1.7 + fw.ph));
    if (fw.state === 0) {
      ctx.drawImage(S.bud, hs[0] - rb, hs[1] - rb, rb * 2, rb * 2);
    } else {
      var t = fw.state === 1 ? OJ.clamp(fw.t / 2.6, 0, 1) : 1;
      var e = OJ.easeOut(t);
      if (t < 1) {
        ctx.globalAlpha = 1 - OJ.smooth(t * 1.6);
        var rb2 = rb * (1 + 0.3 * e);
        ctx.drawImage(S.bud, hs[0] - rb2, hs[1] - rb2, rb2 * 2, rb2 * 2);
      }
      var r = OJ.lerp(rb * 0.8, rf, e);
      ctx.globalAlpha = OJ.smooth(t * 2.2);
      ctx.drawImage(S.flower, hs[0] - r, hs[1] - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
  }

  function drawShadows(ctx, now) {
    var sh = Sc.shadow, g = sh.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sh.width, sh.height);
    g.lineCap = 'round';
    g.strokeStyle = 'rgb(0,0,0)';
    g.fillStyle = 'rgb(0,0,0)';
    var a = [0, 0, 0], b = [0, 0, 0], i, j;
    var ss = Sc.shadowScale;
    for (i = 0; i < P.branches.length; i++) {
      var br = P.branches[i];
      Sc.shadowPt(br.x[0], br.y[0], br.z[0], a);
      g.lineWidth = Math.max(1, br.rad[(br.n >> 1)] * 2 * Sc.f / a[2] * ss);
      g.beginPath(); g.moveTo(a[0], a[1]);
      for (j = 3; j < br.n; j += 3) { Sc.shadowPt(br.x[j], br.y[j], br.z[j], a); g.lineTo(a[0], a[1]); }
      g.stroke();
    }
    g.globalAlpha = 0.85;
    for (i = 0; i < P.leaves.length; i++) {
      var lf = P.leaves[i];
      Sc.shadowPt(lf.base[0], lf.base[1], lf.base[2], a);
      Sc.shadowPt(lf.tip[0], lf.tip[1], lf.tip[2], b);
      var kg = Sc.f / b[2] * ss;
      g.lineWidth = Math.max(0.6, 0.15 * kg);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      for (j = 0; j < lf.pins.length; j++) {
        var pn = lf.pins[j];
        Sc.shadowPt(pn.tipW[0], pn.tipW[1], pn.tipW[2], a);
        var span = 2.1 * lf.scale * (0.12 + 0.88 * pn.open);
        g.lineWidth = Math.max(0.6, span * kg);
        g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(a[0], a[1]); g.stroke();
      }
    }
    g.globalAlpha = 1;
    for (i = 0; i < P.flowers.length; i++) {
      var fw = P.flowers[i];
      Sc.shadowPt(fw.head[0], fw.head[1], fw.head[2], a);
      var rr = (fw.state === 0 ? 0.4 : 1.0) * Sc.f / a[2] * ss;
      g.beginPath(); g.arc(a[0], a[1], rr, 0, 6.283); g.fill();
    }
    if (OJ.Visitors && OJ.Visitors.drawShadows) OJ.Visitors.drawShadows(g, ss);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.40;
    ctx.drawImage(sh, 0, 0, Sc.BW, Sc.BH);
    ctx.globalAlpha = 1;
  }

  R.draw = function (ctx, now) {
    lightScreen();
    R.stats.leaflets = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!R.skip.bg) ctx.drawImage(Sc.bg, 0, 0); else { ctx.fillStyle = '#433'; ctx.fillRect(0, 0, Sc.BW, Sc.BH); }
    if (!R.skip.sh) drawShadows(ctx, now);
    // 地面から出ている所の根もと
    var g0 = P.branches[0], last = g0.n - 1, kk = Sc.f / g0.sz[last];
    var gr = ctx.createRadialGradient(g0.sx[last], g0.sy[last], 0, g0.sx[last], g0.sy[last], 2.2 * kk);
    gr.addColorStop(0, 'rgba(30,20,12,0.55)');
    gr.addColorStop(1, 'rgba(30,20,12,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(g0.sx[last], g0.sy[last] + 0.3 * kk, 2.2 * kk, 1.2 * kk, 0, 0, 6.283); ctx.fill();
    // 奥から順に並べる
    items.length = 0;
    var i;
    for (i = 0; i < chunks.length; i++) items.push(chunks[i]);
    for (i = 0; i < P.leaves.length; i++) { var lf = P.leaves[i]; lf.type = 1; items.push(lf); }
    for (i = 0; i < P.flowers.length; i++) { var fw = P.flowers[i]; fw.type = 2; fw.depth = fw.hs[2] - 0.5; items.push(fw); }
    items.sort(function (a, b) { return b.depth - a.depth; });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var V = OJ.Visitors;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.type === 0) drawChunk(ctx, it, now);
      else if (it.type === 1) {
        drawLeaf(ctx, it, now);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (V && it.hop > 0) V.drawOnLeaf(ctx, it, now);
      } else drawFlower(ctx, it, now);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  };
})();
