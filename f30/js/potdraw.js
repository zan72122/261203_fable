/* ろくろ陶芸 — 器（回転体）の描画
   ・外側：下の輪切りから順に、手前の三日月形（上を向く面は輪の形）を横向きグラデーションで塗る
     （正射影の回転体なら、この順番で塗るだけで正しく隠れる）
   ・内側：口の楕円で切り抜き、奥の壁を深い所から順に塗る
   ・粒・どべのすじ・水玉・模様の線は、回転に合わせて表面にのせる */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, PI = Math.PI, TAU = U.TAU;

  function nrm(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }
  /* 光（世界座標：x 右、y 上、z 手前） */
  var L1 = nrm([-0.62, 0.6, 0.5]);    /* 左の窓からの光 */
  var L2 = nrm([0.85, 0.12, 0.5]);    /* 右からの弱い光 */
  var L3 = nrm([0.6, 0.3, -0.74]);    /* うしろからの縁の光 */
  var KEY = [1.0, 0.95, 0.86], FILL = [0.6, 0.68, 0.8];

  var D = RK.potDraw = { bandPx: 2.3, bodyDpr: 9 };   /* 輪切りの間かく（画面px）。重い端末では広げる */
  var Vx = 0, Vy = 0, Vz = 1, Hx = 0, Hy = 0, Hz = 1, lastSinT = -1;
  var TH = [], THs = [], THc = [];      /* 横グラデーションの角度の並び */

  function setupView(cam) {
    if (cam.sinT === lastSinT) return;
    lastSinT = cam.sinT;
    Vx = 0; Vy = cam.sinT; Vz = cam.cosT;
    var h = nrm([L1[0] + Vx, L1[1] + Vy, L1[2] + Vz]); Hx = h[0]; Hy = h[1]; Hz = h[2];
    var ts = Math.atan2(Hx, Hz) * 180 / PI;
    var base = [-89, -77, -64, -50, -36, -22, -9, 4, 17, 31, 45, 59, 73, 86, 89.5];
    var extra = [ts - 13, ts - 7, ts - 3, ts, ts + 3, ts + 7, ts + 13];
    var all = base.concat(extra).sort(function (a, b) { return a - b; });
    TH.length = 0;
    for (var i = 0; i < all.length; i++) if (!TH.length || all[i] - TH[TH.length - 1] > 1.2) TH.push(all[i]);
    THs.length = THc.length = 0;
    for (var j = 0; j < TH.length; j++) { THs.push(Math.sin(TH[j] * PI / 180)); THc.push(Math.cos(TH[j] * PI / 180)); }
  }
  D.setupView = setupView;

  /* 陰影 → 色の文字列 */
  var SC = [0, 0, 0];
  function shade(nx, ny, nz, ar, ag, ab, sp, ao) {
    var d1 = nx * L1[0] + ny * L1[1] + nz * L1[2], w1 = d1 * 0.5 + 0.5;
    d1 = d1 > 0 ? d1 : 0;
    var d2 = nx * L2[0] + ny * L2[1] + nz * L2[2]; d2 = d2 > 0 ? d2 : 0;
    var nv = nx * Vx + ny * Vy + nz * Vz; nv = nv > 0 ? nv : 0;
    var amb = 0.27 + 0.1 * ny;
    var e = ao * (0.74 + 0.26 * nv);
    var lk = (amb + 0.6 * d1 + 0.16 * w1 * w1) * e, lf = 0.22 * d2 * e;
    var nh = nx * Hx + ny * Hy + nz * Hz; nh = nh > 0 ? nh : 0;
    var n2 = nh * nh, n4 = n2 * n2, n8 = n4 * n4, n16 = n8 * n8, n32 = n16 * n16, n64 = n32 * n32;
    var s = sp * (0.8 * n64 + 0.16 * n8) + sp * 0.1 * (ny > 0 ? ny * ny : 0);
    var fr = 1 - nv; fr = fr * fr * fr;
    var r3 = nx * L3[0] + ny * L3[1] + nz * L3[2]; r3 = r3 > 0 ? r3 : 0;
    var rim = fr * r3 * (0.12 + 0.4 * sp) * ao;
    SC[0] = ar * (lk * KEY[0] + lf * FILL[0]) + 255 * s + 230 * rim;
    SC[1] = ag * (lk * KEY[1] + lf * FILL[1]) + 250 * s + 225 * rim;
    SC[2] = ab * (lk * KEY[2] + lf * FILL[2]) + 240 * s + 215 * rim;
    return U.rgb3(SC[0], SC[1], SC[2]);
  }
  D.shade = shade;

  function sampleN(a, n, s) {
    var f = (s < 0 ? 0 : s > 1 ? 1 : s) * (n - 1), i = f | 0;
    if (i >= n - 1) return a[n - 1];
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  }
  D.sampleN = sampleN;

  /* いびつさ（でこぼこ＋たたいたくぼみ） */
  function lumpF(G, uw, s) {
    var v = 0, h = G.harm;
    for (var i = 0; i < h.length; i++) v += h[i][1] * Math.cos(h[i][0] * uw + h[i][2] + h[i][3] * s);
    v *= G.lumpA;
    if (G.dentA > 0.01) {
      var dn = G.dents;
      for (var j = 0; j < dn.length; j++) {
        var du = uw - dn[j].u; du -= Math.round(du / TAU) * TAU;
        var ds = s - dn[j].s, w = 0.32 * dn[j].sz;
        v -= G.dentA * 0.05 * Math.exp(-(du * du) / (w * w) - (ds * ds) / (w * w * 0.25));
      }
    }
    return v;
  }
  D.lumpF = lumpF;
  function offX(G, s) { var e = G.wobE * (0.35 + 0.65 * s); return e * Math.cos(G.wobAng + 0.6 * s); }
  function offZ(G, s) { var e = G.wobE * (0.35 + 0.65 * s); return e * Math.sin(G.wobAng + 0.6 * s); }

  /* 描く輪切りを選ぶ：輪郭の長さ（画面上）で等分する。急に丸まる所も段にならない */
  var MAXR = 240, RN = { n: 0, ys: new Float32Array(MAXR), ro: new Float32Array(MAXR), wet: new Float32Array(MAXR), dry: new Float32Array(MAXR) };
  var CL = new Float32Array(700);
  function prepRender(G, cam) {
    var n = G.n, ys = G.ys, ro = G.ro, kx = cam.k, ky = cam.k * cam.cosT, i;
    CL[0] = 0;
    for (i = 1; i < n; i++) { var dy = (ys[i] - ys[i - 1]) * ky, dr = (ro[i] - ro[i - 1]) * kx; CL[i] = CL[i - 1] + Math.sqrt(dy * dy + dr * dr); }
    var L = CL[n - 1], rn = Math.round(L / D.bandPx);
    rn = rn < 14 ? 14 : rn > MAXR ? MAXR : rn;
    var q = 0;
    for (var j = 0; j < rn; j++) {
      var tl = L * j / (rn - 1);
      while (q < n - 2 && CL[q + 1] < tl) q++;
      var f = (tl - CL[q]) / ((CL[q + 1] - CL[q]) || 1); f = f < 0 ? 0 : f > 1 ? 1 : f;
      RN.ys[j] = ys[q] + (ys[q + 1] - ys[q]) * f; RN.ro[j] = ro[q] + (ro[q + 1] - ro[q]) * f;
      RN.wet[j] = G.wet[q] + (G.wet[q + 1] - G.wet[q]) * f; RN.dry[j] = G.dry[q] + (G.dry[q + 1] - G.dry[q]) * f;
    }
    RN.ys[rn - 1] = ys[n - 1]; RN.ro[rn - 1] = ro[n - 1];
    RN.n = rn;
    return RN;
  }

  /* 輪切り1段の弧（いびつなとき）：θ = -thMax..+thMax（右うしろ → 手前 → 左うしろ の逆順で入れる）。
     grow>0 なら中心から外へ少し広げる（となりの帯と重ねてすき間を消す） */
  var M = 28, AP = new Float32Array((M + 1) * 2), BP = new Float32Array((M + 1) * 2);
  function arcPts(cam, G, j, thMax, out, grow) {
    var s = RN.ys[j] / G.H, r = RN.ro[j], k = cam.k, ox = offX(G, s), oz = offZ(G, s);
    var Y = cam.cy - RN.ys[j] * k * cam.cosT + oz * k * cam.sinT, X = cam.cx + ox * k;
    for (var i = 0; i <= M; i++) {
      var th = thMax - 2 * thMax * i / M, rr = r * (1 + lumpF(G, th - G.rot, s));
      var dx = rr * Math.sin(th) * k, dz = rr * Math.cos(th) * k * cam.sinT;
      if (grow) { var l = Math.sqrt(dx * dx + dz * dz) || 1, f = 1 + grow / l; dx *= f; dz *= f; }
      out[i * 2] = X + dx; out[i * 2 + 1] = Y + dz;
    }
  }

  /* 器を描く。opt.noDetail: 粒や線を描かない */
  D.drawPot = function (ctx, cam, G, opt) {
    opt = opt || {};
    setupView(cam);
    var R = prepRender(G, cam);
    var lumpy = G.lumpA > 0.0015 || G.wobE > 0.008 || G.dentA > 0.02;
    /* まんまるで形が止まっている間は、本体の絵を取っておいて使い回す（回転しても同じ絵） */
    if (!(opt.cache && !lumpy && drawCached(ctx, cam, G, opt, R))) drawBody(ctx, cam, G, opt, R, lumpy);
    if (!opt.noDetail) D.drawDetails(ctx, cam, G, opt);
  };

  /* ---- 本体の絵の取りおき ---- */
  var BC = { c: null, x: null, key: 0, w: 0, h: 0, bx: 0, by: 0, stale: 0 };
  D.cacheRenders = 0;
  function hmix(h, v) { return (Math.imul(h, 31) + (v | 0)) | 0; }
  function bodyKey(cam, G, R, opt, dpr) {
    var h = hmix(hmix(hmix(hmix(R.n, cam.k * 1000), cam.cx * 100), cam.cy * 100), dpr * 1000);
    h = hmix(hmix(hmix(h, (opt.glow || 0) * 10), G.topR * 1000), G.topRi * 1000);
    for (var j = 0; j < R.n; j++) h = hmix(hmix(hmix(hmix(h, R.ro[j] * 1000), R.ys[j] * 1000), R.wet[j] * 40), R.dry[j] * 60);
    for (var i = 0; i < G.ni; i++) h = hmix(hmix(h, G.yi[i] * 1000), G.ri[i] * 1000);
    var pw = (G.wet[0] + G.wet[2]) * 0.5 * (1 - (G.dryAll || 0));
    return hmix(h, pw * 40);
  }
  function drawCached(ctx, cam, G, opt, R) {
    var vd = RK.view.dpr, dpr = Math.min(vd, D.bodyDpr), k = cam.k, sinT = cam.sinT, cosT = cam.cosT, n = R.n;
    var key = bodyKey(cam, G, R, opt, dpr);
    /* 重い端末では、少しずつ変わる形を1フレームおきに描き直す（回る粒や線は毎フレーム） */
    if (key !== BC.key && BC.c && BC.stale < (opt.maxStale || 0)) { BC.stale++; key = BC.key; }
    if (key !== BC.key || !BC.c) {
      BC.stale = 0; D.cacheRenders++;
      /* 囲む四角（画面座標） */
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (var j = 0; j < n; j++) {
        var r = R.ro[j] * k + 3, Y = cam.cy - R.ys[j] * k * cosT;
        if (cam.cx - r < x0) x0 = cam.cx - r; if (cam.cx + r > x1) x1 = cam.cx + r;
        if (Y - r * sinT - 3 < y0) y0 = Y - r * sinT - 3; if (Y + r * sinT + 3 > y1) y1 = Y + r * sinT + 3;
      }
      var bx = Math.floor(x0 * dpr), by = Math.floor(y0 * dpr);
      var w = Math.ceil(x1 * dpr) - bx + 2, h = Math.ceil(y1 * dpr) - by + 2;
      if (w < 2 || h < 2 || w > 4096 || h > 4096) return false;
      if (!BC.c) { BC.c = U.makeCanvas(w, h); BC.x = BC.c.getContext('2d'); }
      if (BC.c.width < w || BC.c.height < h || BC.c.width > w * 1.6 || BC.c.height > h * 1.6) { BC.c.width = w; BC.c.height = h; }
      var x = BC.x;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, BC.c.width, BC.c.height);
      x.setTransform(dpr, 0, 0, dpr, -bx, -by);
      drawBody(x, cam, G, opt, R, false);
      BC.key = key; BC.w = w; BC.h = h; BC.bx = bx; BC.by = by; BC.d = dpr;
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    var sc = vd / BC.d;
    ctx.drawImage(BC.c, 0, 0, BC.w, BC.h, BC.bx * sc, BC.by * sc, BC.w * sc, BC.h * sc);
    ctx.restore();
    return true;
  }
  D.dropCache = function () { BC.key = 0; };

  function drawBody(ctx, cam, G, opt, R, lumpy) {
    var k = cam.k, cx = cam.cx, cy = cam.cy, sinT = cam.sinT, cosT = cam.cosT, tanT = sinT / cosT;
    var n = R.n, ys = R.ys, ro = R.ro, H = G.H, j, t, i;
    var cw = G.col.wet, cd = G.col.dry;
    var ns = TH.length, OV = 1.1;
    var gl = opt.glow || 0;

    for (j = 0; j < n - 1; j++) {
      var y0 = ys[j], y1 = ys[j + 1], r0 = ro[j], r1 = ro[j + 1];
      if (r0 < 0.005 && r1 < 0.005) continue;
      var dy = y1 - y0, dr = r1 - r0, len = Math.sqrt(dy * dy + dr * dr) || 1;
      var nr = dy / len, nyv = -dr / len;
      /* 見える範囲：上を向く面ほど、横のはしを回りこんで奥まで見える（cosθ > -tanφ・tanT） */
      var qv = dy > 1e-6 ? (-dr / dy) * tanT : 9;
      var full = qv >= 1, thMax = full ? PI : qv > 0 ? Math.acos(-qv) : PI / 2;
      var dv = (R.dry[j] + R.dry[j + 1]) * 0.5, wv = (R.wet[j] + R.wet[j + 1]) * 0.5;
      var ar = cw[0] + (cd[0] - cw[0]) * dv + gl, ag = cw[1] + (cd[1] - cw[1]) * dv + gl, ab = cw[2] + (cd[2] - cw[2]) * dv + gl;
      var sp = (0.02 + 0.95 * wv) * (1 - dv) + 0.02;
      var ao = 1 - 0.32 * Math.exp(-y0 / 0.45);
      var s0 = y0 / H, X = cx + (lumpy ? offX(G, s0) * k : 0);
      var rm = Math.max(r0, r1) * (1 + (lumpy ? G.lumpA * 1.6 : 0)) * k + 0.5;
      var gr = ctx.createLinearGradient(X - rm, 0, X + rm, 0);
      for (t = 0; t < ns; t++) gr.addColorStop((THs[t] + 1) * 0.5, shade(nr * THs[t], nyv, nr * THc[t], ar, ag, ab, sp, ao));
      ctx.fillStyle = gr;
      ctx.beginPath();
      var Y0 = cy - y0 * k * cosT, Y1 = cy - y1 * k * cosT;
      if (!lumpy) {
        if (full) {
          ctx.ellipse(cx, Y0, r0 * k + OV, r0 * k * sinT + OV, 0, 0, TAU);
          ctx.moveTo(cx + r1 * k, Y1); ctx.ellipse(cx, Y1, r1 * k, r1 * k * sinT, 0, 0, TAU);
          ctx.fill('evenodd');
        } else {
          /* canvas の角度 α = 90° - θ */
          var a0 = PI / 2 - thMax, a1 = PI / 2 + thMax;
          ctx.ellipse(cx, Y0, r0 * k + OV, r0 * k * sinT + OV, 0, a0, a1, false);
          ctx.ellipse(cx, Y1, r1 * k, r1 * k * sinT, 0, a1, a0, true);
          ctx.closePath(); ctx.fill();
        }
      } else {
        arcPts(cam, G, j, thMax, AP, OV); arcPts(cam, G, j + 1, thMax, BP, 0);
        if (full) {
          ctx.moveTo(AP[0], AP[1]); for (i = 1; i <= M; i++) ctx.lineTo(AP[i * 2], AP[i * 2 + 1]); ctx.closePath();
          ctx.moveTo(BP[0], BP[1]); for (i = 1; i <= M; i++) ctx.lineTo(BP[i * 2], BP[i * 2 + 1]); ctx.closePath();
          ctx.fill('evenodd');
        } else {
          ctx.moveTo(AP[0], AP[1]); for (i = 1; i <= M; i++) ctx.lineTo(AP[i * 2], AP[i * 2 + 1]);
          for (i = M; i >= 0; i--) ctx.lineTo(BP[i * 2], BP[i * 2 + 1]);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    /* 上の面（口のふち、または閉じた天井） */
    var topR = G.topR, topRi = G.topRi, Yt = cy - H * k * cosT;
    var sT = 1, oxT = lumpy ? offX(G, sT) * k : 0, ozT = lumpy ? offZ(G, sT) * k * sinT : 0;
    var dvT = R.dry[n - 1], wvT = R.wet[n - 1];
    var arT = cw[0] + (cd[0] - cw[0]) * dvT + gl, agT = cw[1] + (cd[1] - cw[1]) * dvT + gl, abT = cw[2] + (cd[2] - cw[2]) * dvT + gl;
    var spT = (0.02 + 0.95 * wvT) * (1 - dvT) + 0.02;
    if (topR > 0.02) {
      var grT = ctx.createLinearGradient(cx + oxT - topR * k, 0, cx + oxT + topR * k, 0);
      var cr = topRi > 0.05 ? 0.45 : 0.25;
      for (t = 0; t < ns; t += 2) grT.addColorStop((THs[t] + 1) * 0.5, shade(cr * THs[t], Math.sqrt(1 - cr * cr), cr * THc[t], arT, agT, abT, spT, 1));
      ctx.fillStyle = grT;
      ctx.beginPath();
      if (lumpy) {
        arcPts(cam, G, n - 1, PI, AP, 0);
        ctx.moveTo(AP[0], AP[1]);
        for (var ii = 1; ii <= M; ii++) ctx.lineTo(AP[ii * 2], AP[ii * 2 + 1]);
        ctx.closePath();
      } else ctx.ellipse(cx, Yt, topR * k, topR * k * sinT, 0, 0, TAU);
      if (topRi > 0.03) { ctx.moveTo(cx + oxT + topRi * k, Yt + ozT); ctx.ellipse(cx + oxT, Yt + ozT, topRi * k, topRi * k * sinT, 0, 0, TAU); ctx.fill('evenodd'); }
      else ctx.fill();
    }

    /* 中（口の楕円で切り抜く） */
    if (G.ni > 1 && topRi > 0.05) drawInside(ctx, cam, G, cx + oxT, ozT, arT, agT, abT, spT, opt);

    /* 口のふちの丸み：手前のふちに細い光 */
    if (topRi > 0.05 && topR > 0.05) {
      ctx.lineWidth = Math.max(0.8, (topR - topRi) * k * 0.28);
      ctx.strokeStyle = U.rgb([255, 248, 236], 0.1 + 0.35 * spT);
      ctx.beginPath(); ctx.ellipse(cx + oxT, Yt + ozT, (topR * 0.35 + topRi * 0.65) * k, (topR * 0.35 + topRi * 0.65) * k * sinT, 0, PI * 1.05, PI * 1.6); ctx.stroke();
      ctx.strokeStyle = U.rgb([255, 250, 240], 0.06 + 0.22 * spT);
      ctx.beginPath(); ctx.ellipse(cx + oxT, Yt + ozT, topR * k - 0.6, (topR * k - 0.6) * sinT, 0, PI * 0.15, PI * 0.85); ctx.stroke();
    }
  }

  function drawInside(ctx, cam, G, X, oz, ar, ag, ab, sp, opt) {
    var k = cam.k, sinT = cam.sinT, cosT = cam.cosT, cy = cam.cy, H = G.H;
    var ni = G.ni, yi = G.yi, ri = G.ri, topRi = G.topRi, Yt = cy - H * k * cosT + oz;
    var ns = TH.length, j, t;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(X, Yt, topRi * k, topRi * k * sinT, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = U.rgb([ar * 0.18, ag * 0.16, ab * 0.15]);
    ctx.fillRect(X - topRi * k - 2, Yt - topRi * k * sinT - 2, topRi * k * 2 + 4, topRi * k * sinT * 2 + 4);
    var open = U.sat(topRi / 3.2);
    var depthTot = H - yi[0];
    for (j = 0; j < ni - 1; j++) {
      var y0 = yi[j], y1 = yi[j + 1], r0 = ri[j], r1 = ri[j + 1];
      if (r1 < 0.01) continue;
      var dy = y1 - y0, dr = r1 - r0, len = Math.sqrt(dy * dy + dr * dr) || 1;
      var nR = -dy / len, nY = dr / len;
      var up = dr * sinT > dy * cosT;
      var depth = H - y0;
      var ao = (1 - 0.62 * Math.pow(U.sat(depth / (topRi * 2.4 + 0.6)), 0.8)) * (0.6 + 0.4 * open);
      var Y0 = cy - y0 * k * cosT + oz + 1.1, Y1 = cy - y1 * k * cosT + oz;
      var rm = Math.max(r0, r1) * k + 0.5;
      var gr = ctx.createLinearGradient(X - rm, 0, X + rm, 0);
      for (t = 0; t < ns; t++) {
        /* 奥の壁：sinθ = xn、cosθ = -cz（向こう側） */
        var xn = THs[t], cz = THc[t];
        gr.addColorStop((xn + 1) * 0.5, shade(nR * xn, nY, -nR * cz, ar, ag, ab, sp * 0.7, ao));
      }
      ctx.fillStyle = gr;
      ctx.beginPath();
      if (up) {
        ctx.ellipse(X, Y1, r1 * k, r1 * k * sinT, 0, 0, TAU);
        if (r0 > 0.01) { ctx.moveTo(X + r0 * k, Y0); ctx.ellipse(X, Y0, r0 * k, r0 * k * sinT, 0, 0, TAU); }
        ctx.fill('evenodd');
      } else {
        ctx.ellipse(X, Y0, r0 * k, r0 * k * sinT, 0, PI, TAU, false);
        ctx.ellipse(X, Y1, r1 * k, r1 * k * sinT, 0, TAU, PI, true);
        ctx.closePath(); ctx.fill();
      }
    }
    /* 底にたまった水 */
    var pw = (G.wet[0] + G.wet[2]) * 0.5 * (1 - (G.dryAll || 0));
    if (pw > 0.15 && depthTot > 0.8 && ni > 3) {
      var yb = yi[0] + Math.min(0.35, depthTot * 0.1), rb = Math.max(0.3, sampleInner(G, yb + 0.25) * 0.9);
      var Yb = cy - yb * k * cosT + oz;
      ctx.fillStyle = U.rgb([ar * 0.35, ag * 0.33, ab * 0.3], 0.55 * pw);
      ctx.beginPath(); ctx.ellipse(X, Yb, rb * k, rb * k * sinT, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = U.rgb([255, 246, 228], 0.28 * pw * open);
      ctx.beginPath(); ctx.ellipse(X - rb * k * 0.25, Yb - rb * k * sinT * 0.3, rb * k * 0.35, rb * k * sinT * 0.18, -0.15, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function sampleInner(G, y) {
    var yi = G.yi, ri = G.ri, n = G.ni;
    for (var i = 0; i < n - 1; i++) if (y <= yi[i + 1]) { var f = (y - yi[i]) / ((yi[i + 1] - yi[i]) || 1); return ri[i] + (ri[i + 1] - ri[i]) * U.sat(f); }
    return ri[n - 1];
  }

  /* 表面の点（s: 高さの割合、uw: 粘土の上の角度）→ 画面。P.c は手前を向く度合い */
  D.surf = function (cam, G, s, uw, P) {
    var th = uw + G.rot, c = Math.cos(th), sn = Math.sin(th);
    var r = sampleN(G.ro, G.n, s), ox = 0, oz = 0;
    if (G.lumpA > 0.0015 || G.wobE > 0.008 || G.dentA > 0.02) { r *= 1 + lumpF(G, uw, s); ox = offX(G, s); oz = offZ(G, s); }
    P.x = cam.cx + (ox + r * sn) * cam.k;
    P.y = cam.cy - s * G.H * cam.k * cam.cosT + (oz + r * c) * cam.k * cam.sinT;
    P.c = c; P.r = r; P.sn = sn;
    return P;
  };

  /* 粒・どべのすじ・水玉・模様の線 */
  var PT = { x: 0, y: 0, c: 0, r: 0, sn: 0 }, PT2 = { x: 0, y: 0, c: 0, r: 0, sn: 0 };
  D.drawDetails = function (ctx, cam, G, opt) {
    var clay = opt.clay; if (!clay) return;
    var k = cam.k, col = G.col, dry = G.dryAll || 0, i;
    var alb = U.mix(col.wet, col.dry, dry);
    var blur = Math.min(1.2, (opt.omega || 0) * 0.016 * TAU);   /* 1フレームで回る角度 */
    /* 粒 */
    var sk = col.spk, la = U.mix(alb, [255, 250, 240], 0.35);
    var spA = 0.22 + 0.5 * dry + 0.2 * (G.dentA || 0);
    ctx.lineCap = 'round';
    for (i = 0; i < clay.specks.length; i++) {
      var p = clay.specks[i];
      D.surf(cam, G, p.s, p.u, PT);
      if (PT.c < 0.12) continue;
      var a = spA * Math.min(1, (PT.c - 0.12) * 3);
      var sz = Math.max(0.6, p.sz * k);
      ctx.strokeStyle = p.t < 0 ? U.rgb(sk, a) : U.rgb(la, a * 0.8);
      ctx.lineWidth = sz * 1.2;
      var bl = blur * PT.r * k * PT.c * 0.9;
      if (bl > sz) { a *= sz / bl; if (a < 0.02) continue; ctx.strokeStyle = p.t < 0 ? U.rgb(sk, a) : U.rgb(la, a * 0.8); }
      ctx.beginPath(); ctx.moveTo(PT.x - bl, PT.y); ctx.lineTo(PT.x + 0.01 + sz * 0.3 * PT.c, PT.y); ctx.stroke();
    }
    /* たたいたくぼみ・こねたしわ（はじめの塊だけ）。左上からの光なので、凹みの左上が影、右下のふちが明るい */
    if (G.dentA > 0.05) {
      var dA = G.dentA;
      for (i = 0; i < clay.dents.length; i++) {
        var dn = clay.dents[i];
        D.surf(cam, G, dn.s, dn.u, PT);
        if (PT.c < 0.2) continue;
        var vis = Math.min(1, (PT.c - 0.2) * 2.5) * dA;
        var w = dn.sz * k * 0.75 * PT.c * dn.el, hh = dn.sz * k * 0.5 / Math.sqrt(dn.el);
        ctx.fillStyle = U.rgb(U.mul(alb, 0.5), 0.22 * vis);
        ctx.beginPath(); ctx.ellipse(PT.x - w * 0.12, PT.y - hh * 0.15, Math.max(0.5, w), hh, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = U.rgb(U.mul(alb, 0.85), 0.25 * vis);
        ctx.beginPath(); ctx.ellipse(PT.x + w * 0.1, PT.y + hh * 0.12, Math.max(0.5, w * 0.8), hh * 0.8, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = U.rgb(U.mix(alb, [255, 245, 230], 0.35), 0.35 * vis);
        ctx.lineWidth = Math.max(0.8, 0.07 * k);
        ctx.beginPath(); ctx.ellipse(PT.x, PT.y, Math.max(0.5, w * 1.02), hh * 1.02, 0, 0.1 * PI, 0.75 * PI); ctx.stroke();
      }
      if (clay.folds) for (i = 0; i < clay.folds.length; i++) {
        var fo = clay.folds[i];
        for (var pass2 = 0; pass2 < 2; pass2++) {
          ctx.strokeStyle = pass2 ? U.rgb(U.mix(alb, [255, 245, 230], 0.3), 0.3 * dA) : U.rgb(U.mul(alb, 0.45), 0.45 * dA);
          ctx.lineWidth = Math.max(0.8, (pass2 ? 0.05 : 0.08) * k);
          ctx.beginPath();
          var on2 = false;
          for (var fq = 0; fq <= 8; fq++) {
            var fu = fo.u + fo.du * fq / 8 + 0.06 * Math.sin(fq * 0.9 + fo.s * 9), fs = fo.s + fo.ds * fq / 8;
            D.surf(cam, G, fs, fu, PT);
            if (PT.c > 0.15) { var fy = PT.y + (pass2 ? 0.06 * k : 0); if (on2) ctx.lineTo(PT.x, fy); else { ctx.moveTo(PT.x, fy); on2 = true; } } else on2 = false;
          }
          ctx.stroke();
        }
      }
    }
    /* どべのすじ（回転といっしょに流れる） */
    var slip = U.mix(alb, [236, 226, 210], 0.28);
    for (i = 0; i < clay.smears.length; i++) {
      var sm = clay.smears[i], al = sm.a * (1 - sm.l / sm.life) * (1 - dry);
      if (al < 0.01) continue;
      ctx.strokeStyle = U.rgb(slip, al);
      ctx.lineWidth = Math.max(1, 0.16 * k);
      ctx.beginPath();
      var on = false;
      for (var q = 0; q <= 8; q++) {
        D.surf(cam, G, sm.s, sm.u + sm.len * q / 8, PT);
        if (PT.c > 0.05) { if (on) ctx.lineTo(PT.x, PT.y); else { ctx.moveTo(PT.x, PT.y); on = true; } } else on = false;
      }
      ctx.stroke();
    }
    /* 模様の線（彫った溝：上のふちは影、下のふちは光） */
    var lines = clay.lines;
    if (lines.length) {
      var dk = U.rgb(U.mul(alb, 0.42), 0.9), lt = U.rgb(U.mix(alb, [255, 250, 240], 0.35), 0.75 - 0.3 * dry);
      var lw = Math.max(1.3, 0.16 * k), off = Math.max(0.8, 0.06 * k);
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? dk : lt;
        ctx.lineWidth = pass === 0 ? lw : lw * 0.55;
        ctx.beginPath();
        for (var L = 0; L < lines.length; L++) {
          var pts = lines[L], drawn = false;
          for (var m = 0; m < pts.length; m += 2) {
            D.surf(cam, G, pts[m + 1], pts[m], PT);
            if (PT.c > 0.04) {
              var yy = PT.y + (pass ? off : 0);
              if (drawn) ctx.lineTo(PT.x, yy); else { ctx.moveTo(PT.x, yy); drawn = true; }
            } else drawn = false;
          }
          if (pts.length === 2) { D.surf(cam, G, pts[1], pts[0], PT); if (PT.c > 0.04) { ctx.moveTo(PT.x - 0.5, PT.y); ctx.lineTo(PT.x + 0.5, PT.y); } }
        }
        ctx.stroke();
      }
    }
    /* 水玉（光の向きに来るときらりと光る） */
    if (dry < 0.5) {
      for (i = 0; i < clay.beads.length; i++) {
        var bd = clay.beads[i], ba = Math.min(1, (bd.life - bd.l) / 1.2) * (1 - dry * 2);
        D.surf(cam, G, bd.s, bd.u, PT);
        if (PT.c < 0.1 || ba <= 0) continue;
        var bs = Math.max(1, bd.sz * k);
        var glint = Math.pow(Math.max(0, Math.cos(Math.asin(U.clamp(PT.sn, -1, 1)) + 0.4)), 6);
        ctx.fillStyle = U.rgb(U.mul(alb, 0.6), 0.35 * ba);
        ctx.beginPath(); ctx.ellipse(PT.x, PT.y + bs * 0.2, bs * PT.c, bs * 1.1, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = U.rgb([255, 252, 244], (0.35 + 0.65 * glint) * ba);
        ctx.beginPath(); ctx.arc(PT.x - bs * 0.25 * PT.c, PT.y - bs * 0.35, bs * 0.38, 0, TAU); ctx.fill();
      }
    }
  };

  /* ろくろの上の影（器の足もと） */
  D.drawContactShadow = function (ctx, cam, G, alpha) {
    var r = (G.ro[0] || 4) * cam.k, X = cam.cx, Y = cam.cy;
    ctx.save();
    ctx.translate(X, Y); ctx.scale(1, cam.sinT);
    var gr = ctx.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.6, 0, 0, r * 1.5);
    gr.addColorStop(0, 'rgba(30,22,16,' + (0.5 * alpha).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(30,22,16,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, TAU); ctx.fill();
    ctx.restore();
  };
})(window);
