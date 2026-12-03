/* パラバルーン — 布のまわりの子どもたち
 * 手はいつも布の縁をにぎっている。手の高さでしゃがむ／立つ／ばんざいが決まる。 */
(function (g) {
  'use strict';
  var PB = g.PB, cam = PB.cam, W = PB.W;
  /* ぼうしは、持っている布の色と同じ（赤い所の4人は赤いぼうし）。次に動く色を見つけやすく */
  var CAPS = PB.PAL.map(function (c) {
    return [PB.rgb(c[0] + (255 - c[0]) * 0.12, c[1] + (255 - c[1]) * 0.12, c[2] + (255 - c[2]) * 0.12),
            PB.rgb(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8)];
  });
  var SKIN = ['#f7d6b8', '#f2c9a8', '#f9dcc2', '#efc39d'];
  var HAIR = ['#2a2220', '#3a2a22', '#4b3525', '#231d1d'];
  var SHORTS = ['#34416b', '#34416b', '#2f3a60', '#c8414f'];
  var SHOES = ['#ffffff', '#ffffff', '#ffd0dd', '#cfe6fa'];
  var OUT = 'rgba(92,58,48,0.62)';
  var o = [0, 0, 0];

  function Kids(n, ren) {
    this.n = n; this.ren = ren; this.list = [];
    var rnd = PB.rng(4242), i;
    for (i = 0; i < n; i++) {
      var th = PB.TAU * i / n;
      this.list.push({
        i: i, th: th, c: Math.cos(th), s: Math.sin(th),
        hz: W.zDown, vz: 0, zT: W.zDown, zGoal: W.zDown, wait: 0,
        rr: W.Rc * W.rFlat, vr: 0, rOff: (rnd() - 0.5) * 0.10, step: rnd() * 6,
        sc: 0.93 + rnd() * 0.13, ph: rnd() * 6.283, lag: 0.03 + rnd() * 0.16,
        g: (i * 8 / n) | 0, cap: CAPS[PB.colorOf((i * 8 / n) | 0)], skin: SKIN[(rnd() * 4) | 0], hair: HAIR[(rnd() * 4) | 0],
        shorts: SHORTS[(rnd() * 4) | 0], shoes: SHOES[(rnd() * 4) | 0],
        style: (rnd() * 4) | 0, depth: 0, J: new Float32Array(60), sx: 0, cz: 0, k: 1, far: false,
        /* ふりつけ：手の高さの目標 zC、腰の落とし具合 cq（予兆）、ジャンプ、うれしさ、見る向き */
        zC: W.zHold, cq: 0, cqS: 0, hop: 0, hopV: 0, joy: 0, gaze: 0, gazeT: 0
      });
    }
    this.meanZ = W.zHold; this.meanR = W.Rc * W.rFlat; this.origin = 0; this.spread = 0.34;
    for (i = 0; i < n; i++) { this.list[i].hz = this.list[i].zT = this.list[i].zGoal = W.zHold; }
    this.order = this.list.slice();
    this.cheer = 0;
  }

  /* 合図がどこから広がるか（さわった場所にいちばん近い子から） */
  Kids.prototype.setOrigin = function (px, py) {
    var best = 0, bd = 1e12, i, L = this.list;
    for (i = 0; i < L.length; i++) {
      cam.project(L[i].c * L[i].rr, L[i].s * L[i].rr, 0.5, o);
      var d = (o[0] - px) * (o[0] - px) + (o[1] - py) * (o[1] - py);
      if (d < bd) { bd = d; best = i; }
    }
    this.origin = best;
  };

  /* chore=true のときは、ひとりずつの目標（ふりつけ）に従う */
  Kids.prototype.setOriginAngle = function (th) {
    var n = this.n; this.origin = ((Math.round(th / PB.TAU * n) % n) + n) % n;
  };

  Kids.prototype.update = function (dt, zT, rT, time, chore) {
    var L = this.list, n = this.n, i, k, mz = 0, mr = 0, eq = 1 - Math.exp(-dt * 9);
    for (i = 0; i < n; i++) {
      k = L[i];
      var goal = chore ? k.zC : zT;
      if (goal !== k.zGoal) {
        k.zGoal = goal;
        if (chore) k.wait = k.lag * 0.5;
        else {
          var da = Math.abs(i - this.origin); if (da > n / 2) da = n - da;
          k.wait = k.lag + da / (n / 2) * this.spread;
        }
      }
      if (!chore) { k.cq = 0; k.gazeT = 0; }
      k.cqS += (k.cq - k.cqS) * eq;
      if (k.hop > 0 || k.hopV > 0) { k.hopV -= 9.8 * dt; k.hop += k.hopV * dt; if (k.hop <= 0) { k.hop = 0; k.hopV = 0; } }
      if (k.joy > 0) k.joy = Math.max(0, k.joy - dt * 0.45);
      k.gaze += (k.gazeT - k.gaze) * (1 - Math.exp(-dt * 4));
      if (k.wait > 0) k.wait -= dt; else k.zT = k.zGoal;
      var up = k.zT > k.hz;
      var kk = up ? (chore ? 62 : 34) : 62, cc = up ? (chore ? 14.5 : 10.5) : 14;
      k.vz += (kk * (k.zT - k.hz) - cc * k.vz) * dt; k.hz += k.vz * dt;
      if (k.hz < W.zDown) { k.hz = W.zDown; k.vz = 0; }
      var rt = rT + k.rOff * PB.smooth(0.2, 0.9, k.hz);
      var pr = k.rr;
      k.vr += (40 * (rt - k.rr) - 12 * k.vr) * dt; k.rr += k.vr * dt;
      k.step += Math.abs(k.rr - pr) / 0.19;
      mz += k.hz; mr += k.rr;
    }
    this.meanZ = mz / n; this.meanR = mr / n;
    /* 布の縁へ：子どもの持つ帯は手の高さ、あいだは少したるむ */
    var ren = this.ren, NT = ren.NT, per = NT / n, j;
    /* 予兆の子は、布の縁を小さくぱたぱたゆらす（遠くからでも布のふちのふるえで気づける） */
    for (i = 0; i < n; i++) { k = L[i]; k.hzE = k.hz + (k.cqS > 0.05 ? k.cqS * 0.07 * Math.sin(time * 9.5 + k.g * 1.3 + (i & 3) * 0.5) : 0); }
    for (i = 0; i < n; i++) {
      var a = L[i], b = L[(i + 1) % n];
      for (j = 0; j < per; j++) {
        var t = j / per, col = i * per + j;
        var z = a.hzE + (b.hzE - a.hzE) * t, r = a.rr + (b.rr - a.rr) * t;
        if (j) { var lf = PB.smooth(0.1, 0.8, z); z -= 0.085 * lf; r -= 0.05 * lf; }
        ren.rimZ[col] = z; ren.rimR[col] = r;
      }
    }
  };

  /* 関節の位置（世界座標）を求めて投影する */
  var NJ = 20;
  function pose(k, ren, time, G) {
    var N = ren.N, NT = ren.NT, col = k.i * (NT / ren_n), vi = N * NT + col;
    var rx = ren.X[vi], ry = ren.Y[vi], rz = ren.Z[vi];
    var c = k.c, s = k.s, sc = k.sc;
    var fx = -c, fy = -s, tx = -s, ty = c;                  // 前（中心むき）と横
    var hz = rz;
    var q = PB.smooth(0.56, 0.08, hz);                      // しゃがみ具合（手が低いほど）
    if (k.cqS > q) q = k.cqS;                               // 予兆：自分から腰を落とす
    var upA = PB.smooth(0.95, 1.38, hz);                    // ばんざい具合
    var off = (0.30 - 0.17 * upA) * sc;
    var ox = rx + c * off, oy = ry + s * off;
    var exc = G.excite;
    var bob = Math.sin(time * 2.1 + k.ph) * 0.008 + exc * Math.abs(Math.sin(time * 6.2 + k.ph)) * 0.035 * (1 - q * 0.5);
    var walking = Math.min(1, Math.abs(k.vr) * 2.2) * (1 - q);
    var stp = k.step;
    bob += walking * Math.abs(Math.sin(stp)) * 0.025;
    bob -= k.cqS * (0.5 + 0.5 * Math.sin(time * 8.6 + k.g * 1.3)) * 0.04;   // うずうず（ひざで小さくはずむ）
    var hop = k.hop;
    var tip = 0.05 * upA;
    var hipH = (PB.lerp(0.52, 0.25, q) + tip) * sc + bob + hop;
    var hipB = 0.11 * q * sc;                               // おしりを後ろへ
    var lean = 0.08 + 0.52 * q - 0.10 * upA;
    var hx = ox - fx * hipB, hy = oy - fy * hipB;
    var tl = 0.33 * sc, sl = Math.sin(lean) * tl, cl = Math.cos(lean) * tl;
    var shx = hx + fx * sl, shy = hy + fy * sl, shz = hipH + cl;
    var hr = 0.128 * sc;
    var hdx = shx + fx * (0.02 + 0.05 * q) * sc, hdy = shy + fy * (0.02 + 0.05 * q) * sc, hdz = shz + 0.045 * sc + hr;
    var J = k.J, n = 0;
    function put(x, y, z) { cam.project(x, y, z, o); J[n++] = o[0]; J[n++] = o[1]; J[n++] = o[2]; }
    var sgn, wS = 0.115 * sc, wH = 0.068 * sc, wF = 0.085 * sc, AL = 0.205 * sc, LL = 0.245 * sc;
    put(hx, hy, hipH);                 // 0 腰
    put(shx, shy, shz);                // 1 肩の中心
    put(hdx, hdy, hdz);                // 2 頭
    for (sgn = -1; sgn <= 1; sgn += 2) {
      /* 腕：肩 → ひじ → 手（布の縁） */
      var sx = shx + tx * wS * sgn, sy = shy + ty * wS * sgn, sz = shz - 0.01;
      var gx = rx + tx * 0.13 * sgn * sc, gy = ry + ty * 0.13 * sgn * sc, gz = rz + 0.01;
      if (sgn > 0 && (k.i & 1) && G.cheer > 0.02) {            // 「やったー」と片手をふる
        var wv = Math.sin(time * 7.5 + k.ph) * 0.10, ck = PB.ease(G.cheer);
        var wx = sx + tx * (0.10 + wv) * sc + fx * 0.05, wy = sy + ty * (0.10 + wv) * sc + fy * 0.05, wz = sz + 0.37 * sc;
        gx += (wx - gx) * ck; gy += (wy - gy) * ck; gz += (wz - gz) * ck;
      }
      var dx = gx - sx, dy = gy - sy, dz = gz - sz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var mx = (sx + gx) / 2, my = (sy + gy) / 2, mz = (sz + gz) / 2;
      var hh = AL * AL - d * d / 4; hh = hh > 0 ? Math.sqrt(hh) : 0;
      /* ひじは外・下へ */
      var bx = tx * sgn * 0.8 - fx * 0.2, by = ty * sgn * 0.8 - fy * 0.2, bz = -0.6 + upA * 0.5;
      var dn = (bx * dx + by * dy + bz * dz) / (d * d || 1); bx -= dx * dn; by -= dy * dn; bz -= dz * dn;
      var bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
      put(sx, sy, sz);
      put(mx + bx / bl * hh, my + by / bl * hh, mz + bz / bl * hh);
      put(gx, gy, gz);
      /* 足：こし → ひざ → 足首 */
      var st = walking * Math.sin(stp + (sgn > 0 ? 0 : Math.PI));
      var ax = ox + tx * wF * sgn + c * st * 0.07, ay = oy + ty * wF * sgn + s * st * 0.07;
      var az = 0.05 * sc + tip + hop + walking * Math.max(0, Math.cos(stp + (sgn > 0 ? 0 : Math.PI))) * 0.05;
      var px = hx + tx * wH * sgn, py = hy + ty * wH * sgn, pz = hipH - 0.02;
      dx = ax - px; dy = ay - py; dz = az - pz; d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      hh = LL * LL - d * d / 4; hh = hh > 0 ? Math.sqrt(hh) : 0;
      bx = fx + tx * sgn * 0.45; by = fy + ty * sgn * 0.45; bz = 0.15;
      dn = (bx * dx + by * dy + bz * dz) / (d * d || 1); bx -= dx * dn; by -= dy * dn; bz -= dz * dn;
      bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
      put(px, py, pz);
      put((px + ax) / 2 + bx / bl * hh, (py + ay) / 2 + by / bl * hh, (pz + az) / 2 + bz / bl * hh);
      put(ax, ay, az);
      put(ax + fx * 0.085 * sc, ay + fy * 0.085 * sc, az - 0.025 * sc);   // つま先
    }
    /* 髪の房（後ろ・左右） */
    put(hdx - fx * hr * 0.95, hdy - fy * hr * 0.95, hdz - hr * 0.25);
    put(hdx - fx * hr * 0.25 + tx * hr * 1.0, hdy - fy * hr * 0.25 + ty * hr * 1.0, hdz - hr * 0.55);
    put(hdx - fx * hr * 0.25 - tx * hr * 1.0, hdy - fy * hr * 0.25 - ty * hr * 1.0, hdz - hr * 0.55);
    /* 画面に対する向き */
    var cxv = -hdx, cyv = -cam.D - hdy, cl2 = Math.sqrt(cxv * cxv + cyv * cyv);
    cxv /= cl2; cyv /= cl2;
    var look = Math.sin(time * 0.37 + k.ph * 3) * 0.35 * (1 - upA) * (1 - Math.min(1, Math.abs(k.gaze) * 3)) + k.gaze;
    var cs = Math.cos(look), sn = Math.sin(look);
    var lfx = fx * cs - fy * sn, lfy = fx * sn + fy * cs;
    k.cz = lfx * cxv + lfy * cyv;
    k.sx = lfx * (-cyv) + lfy * cxv;
    k.k = cam.f / J[8];
    k.depth = J[2];
    k.hr = hr; k.q = q; k.upA = upA; k.ox = ox; k.oy = oy; k.sc2 = sc;
    k.far = (oy > 0);
  }
  var ren_n = 32;

  function line2(ctx, J, a, b) { ctx.beginPath(); ctx.moveTo(J[a * 3], J[a * 3 + 1]); ctx.lineTo(J[b * 3], J[b * 3 + 1]); ctx.stroke(); }
  function line3(ctx, J, a, b, c) { ctx.beginPath(); ctx.moveTo(J[a * 3], J[a * 3 + 1]); ctx.lineTo(J[b * 3], J[b * 3 + 1]); ctx.lineTo(J[c * 3], J[c * 3 + 1]); ctx.stroke(); }

  function drawArm(ctx, k, a, K, lod) {
    var J = k.J;
    ctx.lineWidth = 0.064 * K; ctx.strokeStyle = k.skin; line3(ctx, J, a, a + 1, a + 2);
    if (lod) {
      ctx.lineWidth = 0.085 * K; ctx.strokeStyle = '#fbfbfb';
      ctx.beginPath(); ctx.moveTo(J[a * 3], J[a * 3 + 1]);
      ctx.lineTo(J[a * 3] + (J[a * 3 + 3] - J[a * 3]) * 0.55, J[a * 3 + 1] + (J[a * 3 + 4] - J[a * 3 + 1]) * 0.55); ctx.stroke();
      ctx.fillStyle = k.skin; ctx.beginPath(); ctx.arc(J[a * 3 + 6], J[a * 3 + 7], 0.043 * K, 0, 6.2832); ctx.fill();
    }
  }

  function drawKid(ctx, k, G) {
    var J = k.J, K = k.k, hr = k.hr * K, lod = hr > 6.5;
    var hx = J[6], hy = J[7], sx = k.sx, cz = k.cz, sg = sx >= 0 ? 1 : -1;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var armL = 3, armR = 10, legL = 6, legR = 13;
    var behindL = J[armL * 3 + 8] > J[2], behindR = J[armR * 3 + 8] > J[2];

    /* りんかく（まとめて一度） */
    if (lod) {
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 0.085 * K + 2.2; line3(ctx, J, legL, legL + 1, legL + 2); line3(ctx, J, legR, legR + 1, legR + 2);
      ctx.lineWidth = 0.235 * K * k.sc2 + 2.4; line2(ctx, J, 0, 1);
    }
    if (behindL) drawArm(ctx, k, armL, K, lod);
    if (behindR) drawArm(ctx, k, armR, K, lod);
    /* 足・くつ */
    ctx.strokeStyle = k.skin; ctx.lineWidth = 0.085 * K;
    line3(ctx, J, legL, legL + 1, legL + 2); line3(ctx, J, legR, legR + 1, legR + 2);
    ctx.strokeStyle = k.shoes; ctx.lineWidth = 0.082 * K;
    line2(ctx, J, legL + 2, legL + 3); line2(ctx, J, legR + 2, legR + 3);
    /* 半ズボンと体操服 */
    var tx = J[3] - J[0], ty = J[4] - J[1];
    ctx.strokeStyle = k.shorts; ctx.lineWidth = 0.235 * K * k.sc2;
    ctx.beginPath(); ctx.moveTo(J[0] - tx * 0.06, J[1] - ty * 0.06); ctx.lineTo(J[0] + tx * 0.2, J[1] + ty * 0.2); ctx.stroke();
    if (lod) {
      ctx.lineWidth = 0.1 * K;
      ctx.beginPath(); ctx.moveTo(J[legL * 3], J[legL * 3 + 1]); ctx.lineTo(J[legL * 3] + (J[legL * 3 + 3] - J[legL * 3]) * 0.5, J[legL * 3 + 1] + (J[legL * 3 + 4] - J[legL * 3 + 1]) * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(J[legR * 3], J[legR * 3 + 1]); ctx.lineTo(J[legR * 3] + (J[legR * 3 + 3] - J[legR * 3]) * 0.5, J[legR * 3 + 1] + (J[legR * 3 + 4] - J[legR * 3 + 1]) * 0.5); ctx.stroke();
    }
    ctx.strokeStyle = '#fbfbfb'; ctx.lineWidth = 0.225 * K * k.sc2;
    ctx.beginPath(); ctx.moveTo(J[0] + tx * 0.34, J[1] + ty * 0.34); ctx.lineTo(J[3] - tx * 0.08, J[4] - ty * 0.08); ctx.stroke();
    /* 首 */
    ctx.strokeStyle = k.skin; ctx.lineWidth = 0.07 * K; line2(ctx, J, 1, 2);

    /* 髪の房（うしろ向きなら頭より後に描く） */
    var tail = function () {
      ctx.fillStyle = k.hair;
      if (k.style === 1) { ctx.beginPath(); ctx.ellipse(J[51], J[52] + hr * 0.35, hr * 0.40, hr * 0.62, sx * 0.3, 0, 6.2832); ctx.fill(); }
      else if (k.style === 2) {
        ctx.beginPath(); ctx.ellipse(J[54], J[55] + hr * 0.3, hr * 0.30, hr * 0.52, 0, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.ellipse(J[57], J[58] + hr * 0.3, hr * 0.30, hr * 0.52, 0, 0, 6.2832); ctx.fill();
      } else if (k.style === 3) { ctx.beginPath(); ctx.ellipse(hx - sx * hr * 0.12, hy + hr * 0.30, hr * 1.10, hr * 0.92, 0, 0, 6.2832); ctx.fill(); }
    };
    if (cz > 0) tail();
    /* 頭：髪の色の円 → 顔 */
    if (lod) { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(hx, hy, hr + 1.1, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = k.hair; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 6.2832); ctx.fill();
    if (cz <= 0) tail();
    var rho = hr * 0.975, xc = hx + 0.21 * hr * sx, xe = -sg * rho * cz;
    if (cz > -0.955) {
      ctx.fillStyle = k.skin;
      ctx.beginPath();
      ctx.moveTo(xc, hy + rho);
      ctx.bezierCurveTo(xc + xe * 1.333, hy + rho, xc + xe * 1.333, hy - rho, xc, hy - rho);
      var a0 = Math.atan2(-rho, xc - hx), a1 = Math.atan2(rho, xc - hx);
      ctx.arc(hx, hy, hr * 0.985, a0, a1, sg < 0);
      ctx.closePath(); ctx.fill();
      /* 顔 */
      var happy = G.excite > 0.5 || G.cheer > 0.3 || k.joy > 0.25;
      var e, ang, ex, vis;
      for (e = -1; e <= 1; e += 2) {
        ang = Math.atan2(sx, cz) + e * 0.40;
        vis = Math.cos(ang);
        if (vis > 0.12) {
          ex = hx + Math.sin(ang) * hr * 0.92;
          if (lod) {
            ctx.fillStyle = 'rgba(246,128,140,0.42)';
            ctx.beginPath(); ctx.ellipse(hx + Math.sin(ang + e * 0.26) * hr * 0.9, hy + hr * 0.36, hr * 0.17 * Math.max(0.3, Math.cos(ang + e * 0.26)), hr * 0.13, 0, 0, 6.2832); ctx.fill();
          }
          if (happy && lod) {
            ctx.strokeStyle = '#3a2a26'; ctx.lineWidth = Math.max(1, hr * 0.085);
            ctx.beginPath(); ctx.arc(ex, hy + hr * 0.16, hr * 0.12 * Math.max(0.4, vis), Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
          } else {
            ctx.fillStyle = '#3a2a26';
            ctx.beginPath(); ctx.ellipse(ex, hy + hr * 0.10, hr * 0.085 * Math.max(0.45, vis), hr * 0.115, 0, 0, 6.2832); ctx.fill();
          }
        }
      }
      if (cz > 0.15) {
        var mx = hx + sx * hr * 0.92, my = hy + hr * 0.46, mw = hr * 0.2 * cz;
        if (happy) {
          ctx.fillStyle = '#b8454c'; ctx.beginPath(); ctx.arc(mx, my - hr * 0.04, mw * 1.05, 0, Math.PI); ctx.closePath(); ctx.fill();
        } else if (lod) {
          ctx.strokeStyle = '#a8524e'; ctx.lineWidth = Math.max(1, hr * 0.075);
          ctx.beginPath(); ctx.arc(mx, my - hr * 0.12, mw, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
        }
      }
    }
    /* ぼうし */
    var cr = hr * 1.10;
    ctx.fillStyle = k.cap[0];
    ctx.beginPath(); ctx.arc(hx, hy - hr * 0.02, cr, Math.PI * 1.03, Math.PI * 1.97);
    ctx.quadraticCurveTo(hx, hy - hr * 0.42 + hr * 0.28 * Math.max(-1, Math.min(1, cz * 1.2)), hx - cr * Math.cos(Math.PI * 0.03), hy - hr * 0.02 - cr * Math.sin(Math.PI * 0.03));
    ctx.fill();
    if (cz > -0.35) {
      var fr = Math.max(0, cz) * (1 - Math.abs(sx));
      ctx.fillStyle = k.cap[1];
      ctx.beginPath();
      ctx.ellipse(hx + sx * hr * 1.08, hy - hr * (0.16 - 0.10 * fr), hr * (0.50 * Math.abs(sx) + 0.86 * fr + 0.08), hr * (0.12 + 0.07 * fr), sx * -0.12, 0, 6.2832);
      ctx.fill();
    }
    if (!behindL) drawArm(ctx, k, armL, K, lod);
    if (!behindR) drawArm(ctx, k, armR, K, lod);
  }

  /* 影は地面に、太陽の反対へ */
  Kids.prototype.drawShadows = function (ctx) {
    var L = this.list, i, k, S = PB.SUN, kx = -S.x / S.z, ky = -S.y / S.z;
    ctx.strokeStyle = 'rgba(64,48,84,0.26)'; ctx.lineCap = 'round';
    for (i = 0; i < L.length; i++) {
      k = L[i];
      var h = (1.14 - 0.50 * k.q + 0.25 * k.upA) * k.sc2;
      cam.project(k.ox, k.oy, 0, o); var x0 = o[0], y0 = o[1], sc = cam.f / o[2];
      cam.project(k.ox + kx * h, k.oy + ky * h, 0, o);
      ctx.lineWidth = Math.max(2, sc * 0.11);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(o[0], o[1]); ctx.stroke();
    }
  };

  Kids.prototype.pose = function (time, G) {
    var L = this.list, i;
    ren_n = this.n;
    for (i = 0; i < L.length; i++) pose(L[i], this.ren, time, G);
    this.order.sort(function (a, b) { return b.depth - a.depth; });
  };

  Kids.prototype.draw = function (ctx, far, G) {
    var O = this.order, i;
    for (i = 0; i < O.length; i++) if (O[i].far === far) drawKid(ctx, O[i], G);
  };

  PB.Kids = Kids;
})(window);
