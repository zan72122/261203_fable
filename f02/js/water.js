'use strict';
/* 水の物理: ノズルから打ち出した水の粒が重力・空気抵抗・風で放物線を描き、
   頂点でほどけて落ち、水面で小さく跳ねて波紋と霧になる。
   高さ h[m] は初速 v0 = sqrt(2 g h) で決まる（= ポンプの圧力に比例）。 */
(function () {
  var G = 9.81, STREAK = 0.066, FALLS = 0.04;
  var Wt = FS.water = {};
  var jets = [], row = [], fans = [], arches = [], center = null;
  Wt.jets = jets; Wt.row = row; Wt.fans = fans; Wt.arches = arches;

  function Jet(kind, cap, rate, w) {
    this.kind = kind; this.cap = cap; this.rate = rate; this.w = w;
    this.x = 0; this.y = 0;
    this.h = 0; this.hs = 0;        // 目標の高さ[m] / 実際にノズルが出している高さ
    this.ang = 0; this.angS = 0;    // 鉛直からの傾き[rad]
    this.pal = FS.WHITE; this.bright = 1;
    this.n = 0; this.acc = 0; this.froth = 0; this.topY = 0; this.seed = Math.random();
    this.sa = 0.014; this.sv = 0.035; this.sw = 0; this.kick = 10; this.turb = 26; this.u = 0;
    this.streams = 1; this.sidx = 0; this.v0 = 0; this.baseGlow = 1; this.fallS = FALLS; this.fallW = 0.5;
    this.px = new Float32Array(cap); this.py = new Float32Array(cap);
    this.vx = new Float32Array(cap); this.vy = new Float32Array(cap);
    this.k = new Float32Array(cap);
  }

  Wt.build = function () {
    var i, j;
    jets.length = 0; row.length = 0; fans.length = 0; arches.length = 0;
    for (i = 0; i < 40; i++) {
      j = new Jet('row', 130, 20, 2.6);
      j.u = (i - 19.5) / 19.5; j.xm = (i - 19.5) * 1.5;
      row.push(j); jets.push(j);
    }
    center = new Jet('center', 1500, 190, 4.4);
    center.sa = 0.02; center.sv = 0.06; center.sw = 15; center.kick = 30; center.turb = 60; center.xm = 0;
    center.streams = 9;
    Wt.center = center; jets.push(center);
    for (var s = -1; s <= 1; s += 2) {
      for (i = 0; i < 9; i++) {
        j = new Jet('fan', 100, 18, 2.1);
        j.side = s; j.fa = (i - 4) / 4; j.xm = s * 15; j.u = s * 0.5;
        j.sa = 0.012; j.sv = 0.03; j.kick = 5; j.turb = 12; j.baseGlow = 0.22; j.fallS = STREAK; j.fallW = 0.75;
        fans.push(j); jets.push(j);
      }
    }
    var ax = [-29, -19, -9, 9, 19, 29], ad = [1, -1, 1, -1, 1, -1];
    for (i = 0; i < 6; i++) {
      j = new Jet('arch', 100, 19, 2.3);
      j.xm = ax[i]; j.dir = ad[i]; j.u = ax[i] / 30;
      j.sa = 0.008; j.sv = 0.02; j.kick = 3; j.turb = 6; j.fallS = STREAK; j.fallW = 0.8;
      arches.push(j); jets.push(j);
    }
    for (i = 0; i < FS.PAL.length; i++) {
      var p = FS.PAL[i];
      p.rgb = FS.hslToRgb(p.h / 360, p.s / 100, p.l / 100);
    }
  };

  Wt.layout = function (L, keep) {
    for (var i = 0; i < jets.length; i++) {
      var j = jets[i];
      j.x = L.cx + j.xm * L.ppm;
      j.y = j.kind === 'row' ? L.base : j.kind === 'center' ? L.base - 2 : j.kind === 'fan' ? L.base + 9 : L.base + 13;
      if (!keep) { j.n = 0; j.topY = j.y; }
    }
    if (!keep) { mN = 0; rN = 0; }
  };

  // ---- 霧 ----
  var MMAX = 150, mN = 0;
  var mX = new Float32Array(MMAX), mY = new Float32Array(MMAX), mVX = new Float32Array(MMAX),
    mVY = new Float32Array(MMAX), mR = new Float32Array(MMAX), mAge = new Float32Array(MMAX),
    mLife = new Float32Array(MMAX), mA = new Float32Array(MMAX), mPal = new Uint8Array(MMAX);
  function mist(x, y, vx, vy, r, life, a, pal) {
    if (mN >= MMAX) return;
    var i = mN++;
    mX[i] = x; mY[i] = y; mVX[i] = vx; mVY[i] = vy; mR[i] = r; mAge[i] = 0; mLife[i] = life; mA[i] = a; mPal[i] = pal;
  }

  // ---- 波紋 ----
  var RMAX = 48, rN = 0;
  var rX = new Float32Array(RMAX), rY = new Float32Array(RMAX), rAge = new Float32Array(RMAX),
    rLife = new Float32Array(RMAX), rS = new Float32Array(RMAX);
  Wt.ring = function (x, y, s, life) {
    var i;
    if (rN >= RMAX) { i = (Math.random() * RMAX) | 0; } else i = rN++;
    rX[i] = x; rY[i] = y; rAge[i] = 0; rLife[i] = life; rS[i] = s;
  };

  Wt.wind = 0; Wt.flow = 0; Wt.lum = 0; Wt.rgb = [120, 180, 255]; Wt.land = 0; Wt.count = 0;
  var landAcc = 0;

  Wt.update = function (dt, L, t) {
    var ppm = L.ppm, g = G * ppm, sc = ppm / 18, Q = FS.Q;
    var wind = (13 * Math.sin(t * 0.13) + 7 * Math.sin(t * 0.31 + 1.3) + 4 * Math.sin(t * 0.9)) * sc;
    Wt.wind = wind;
    var flow = 0, lr = 0, lg = 0, lb = 0, lw = 0, total = 0;
    var kh = 1 - Math.exp(-dt / 0.11), ka = 1 - Math.exp(-dt / 0.16), sqdt = Math.sqrt(dt);
    landAcc = 0;

    for (var ji = 0; ji < jets.length; ji++) {
      var J = jets[ji];
      J.hs += (J.h - J.hs) * kh;
      J.angS += (J.ang - J.angS) * ka;
      var hs = J.hs, px = J.px, py = J.py, vx = J.vx, vy = J.vy, kk = J.k, n = J.n, i;
      var isC = J.kind === 'center';

      // --- 打ち出し ---
      if (hs > 0.1) {
        var flut = 1 + 0.025 * Math.sin(t * (2.3 + J.seed * 2.1) + J.seed * 40) + 0.012 * Math.sin(t * 9.1 + J.seed * 7);
        var v0 = Math.sqrt(2 * G * hs) * ppm * 1.03 * flut;
        J.v0 = v0;
        var rate = J.rate * Q.rate * (hs < 1.2 ? 0.55 + 0.375 * hs : 1);
        J.acc += rate * dt;
        var ne = J.acc | 0;
        for (i = 0; i < ne && n < J.cap; i++) {
          var a = (J.acc - (i + 1)) / rate;         // この粒がノズルを出てからの時間（等間隔になる）
          var sp = v0 * (1 + (Math.random() - 0.5) * J.sv);
          var an = J.angS + (Math.random() - 0.5) * J.sa;
          var pvx = Math.sin(an) * sp, pvy = -Math.cos(an) * sp;
          var x0 = J.x;
          if (J.streams > 1) {
            var si = J.sidx; J.sidx = (si + 3) % J.streams;
            x0 += ((si / (J.streams - 1)) - 0.5) * J.sw * sc + (Math.random() - 0.5) * 1.5;
            pvx += (si / (J.streams - 1) - 0.5) * 0.022 * sp;
          }
          var r = Math.random();
          px[n] = x0 + pvx * a; py[n] = J.y + pvy * a + 0.5 * g * a * a;
          vx[n] = pvx; vy[n] = pvy + g * a; kk[n] = 0.03 + r * r * 0.2;
          n++;
        }
        J.acc -= ne;
        flow += hs * (isC ? 3 : 1);
        var c = FS.PAL[J.pal].rgb, wgt = hs * (isC ? 3 : 1) * J.bright;
        lr += c[0] * wgt; lg += c[1] * wgt; lb += c[2] * wgt; lw += wgt;
      } else J.acc = 0;

      // --- 運動 ---
      var top = J.y, baseY = J.y, kick = J.kick * sc, turb = J.turb * sc * sqdt, vth = -0.55 * J.v0;
      for (i = 0; i < n;) {
        var k = kk[i], dk = k < 0 ? 0.6 : k;
        var ovy = vy[i];
        var f = 1 - dk * dt;
        var nvy = (ovy + g * dt) * f;
        var nvx = wind + (vx[i] - wind) * f;
        if (k >= 0 && ovy < 0) {
          if (ovy > vth) nvx += (Math.random() - 0.5) * turb;                 // 上のほうで水柱が乱れる
          if (nvy >= 0) nvx += (Math.random() - 0.5) * 2 * kick;              // 頂点でほどける
        }
        var x = px[i] + nvx * dt, y = py[i] + nvy * dt;
        if (nvy > 0 && y > baseY + (k < 0 ? 3 : ((k * 1000) % 1) * 9 - 3)) {
          // 着水
          landAcc++;
          if (k >= 0 && Math.random() < 0.5) {
            // 小さく跳ねる飛沫になる
            py[i] = baseY + 1; px[i] = x;
            vy[i] = -(0.1 + Math.random() * 0.2) * nvy - 8 * sc;
            vx[i] = (Math.random() - 0.5) * (50 * sc + 0.22 * nvy);
            kk[i] = -1;
            if (Math.random() < (isC ? 0.012 : 0.05)) Wt.ring(x, baseY + 4 + Math.random() * 10, 0.6 + Math.random() * 0.8, 1.6 + Math.random());
            i++;
          } else {
            n--; px[i] = px[n]; py[i] = py[n]; vx[i] = vx[n]; vy[i] = vy[n]; kk[i] = kk[n];
          }
          continue;
        }
        if (y < top) top = y;
        px[i] = x; py[i] = y; vx[i] = nvx; vy[i] = nvy;
        i++;
      }
      J.n = n; total += n;
      J.topY += (top - J.topY) * (1 - Math.exp(-dt / 0.08));
      J.froth += ((hs > 0.3 ? Math.min(1, hs / 8) : 0) - J.froth) * (1 - Math.exp(-dt / 0.8));

      // --- 霧 ---
      if (hs > 2.5 && n > 4) {
        var pr = dt * Q.mist * Math.min(1, hs / 12) * (isC ? 9 : J.kind === 'row' ? 0.5 : 0.3);
        if (Math.random() < pr) {
          var sa = Math.sin(J.angS), ca = Math.cos(J.angS);
          var ax = J.x + 2 * hs * sa * ca * ppm + (Math.random() - 0.5) * (isC ? 40 : 12) * sc;
          var ay = J.y - hs * ca * ca * ppm * (0.55 + Math.random() * 0.45);
          var rr = (isC ? 34 + Math.random() * 40 : 14 + Math.random() * 16) * sc;
          mist(ax, ay, wind * 1.2, (6 + Math.random() * 10) * sc, rr, 2.6 + Math.random() * 2.2, isC ? 0.2 : 0.16, J.pal);
        }
        if (isC && Math.random() < dt * 5 * Q.mist * Math.min(1, hs / 20)) {
          mist(J.x + (Math.random() - 0.5) * 90 * sc, J.y - (8 + Math.random() * 50) * sc, wind + (Math.random() - 0.5) * 30 * sc, -6 * sc,
            (36 + Math.random() * 30) * sc, 2 + Math.random() * 1.5, 0.17, J.pal);
        }
      }
    }

    // 霧の運動
    for (var m = 0; m < mN;) {
      mAge[m] += dt;
      if (mAge[m] >= mLife[m]) {
        mN--; mX[m] = mX[mN]; mY[m] = mY[mN]; mVX[m] = mVX[mN]; mVY[m] = mVY[mN]; mR[m] = mR[mN];
        mAge[m] = mAge[mN]; mLife[m] = mLife[mN]; mA[m] = mA[mN]; mPal[m] = mPal[mN];
        continue;
      }
      mVX[m] += (wind * 1.4 - mVX[m]) * dt * 0.8;
      mX[m] += mVX[m] * dt; mY[m] += mVY[m] * dt; mR[m] += dt * 9 * sc;
      m++;
    }
    for (var q = 0; q < rN;) {
      rAge[q] += dt;
      if (rAge[q] >= rLife[q]) { rN--; rX[q] = rX[rN]; rY[q] = rY[rN]; rAge[q] = rAge[rN]; rLife[q] = rLife[rN]; rS[q] = rS[rN]; continue; }
      q++;
    }

    Wt.flow += (flow - Wt.flow) * (1 - Math.exp(-dt / 0.2));
    Wt.land += (landAcc / Math.max(dt, 0.001) - Wt.land) * (1 - Math.exp(-dt / 0.3));
    Wt.count = total;
    var lumT = Math.min(1, lw / 420);
    Wt.lum += (lumT - Wt.lum) * (1 - Math.exp(-dt / 0.35));
    if (lw > 0.01) {
      var kc = 1 - Math.exp(-dt / 0.3);
      Wt.rgb[0] += (lr / lw - Wt.rgb[0]) * kc; Wt.rgb[1] += (lg / lw - Wt.rgb[1]) * kc; Wt.rgb[2] += (lb / lw - Wt.rgb[2]) * kc;
    }
  };

  // ---- 光と水（加算合成のレイヤーに描く） ----
  Wt.drawFx = function (c, L) {
    var sc = L.ppm / 18, i, ji, J, P;
    c.globalCompositeOperation = 'lighter';

    // 霧
    for (i = 0; i < mN; i++) {
      var lf = mAge[i] / mLife[i];
      var al = mA[i] * Math.min(1, lf * 5) * (1 - lf) * 1.3;
      if (al < 0.004) continue;
      c.globalAlpha = al;
      var r = mR[i];
      c.drawImage(FS.PAL[mPal[i]].glow, mX[i] - r, mY[i] - r, r * 2, r * 2);
    }

    // 水柱のにじみ（下からのライトが水と霧を照らす）
    for (ji = 0; ji < jets.length; ji++) {
      J = jets[ji];
      if (J.n < 3) continue;
      P = FS.PAL[J.pal];
      var hp = J.y - J.topY;
      if (hp < 3) continue;
      var isC = J.kind === 'center';
      if (Math.abs(J.angS) < 0.2) {
        var gw = (isC ? 70 + hp * 0.2 : 20 + hp * 0.07) * (0.6 + 0.4 * sc);
        var lean = Math.tan(J.angS) * hp * 0.5;
        c.globalAlpha = Math.min(1, hp / 50) * (isC ? 0.8 : 0.55) * J.bright;
        c.drawImage(P.col, J.x - gw / 2 + lean, J.y - hp * 1.06, gw, hp * 1.1);
      }
      // 頂上でほどける水の、白っぽい冠
      var cr = (isC ? 34 + hp * 0.07 : 9 + hp * 0.035) * (0.6 + 0.4 * sc);
      var tx = J.x + Math.tan(J.angS) * hp * (Math.abs(J.angS) < 0.2 ? 1 : 0.5);
      c.globalAlpha = Math.min(1, hp / 40) * (isC ? 0.5 : 0.42) * J.bright * J.baseGlow;
      c.drawImage(P.glow, tx - cr, J.topY - cr * 0.7, cr * 2, cr * 2.2);
      // ノズルの根元の強い光
      c.globalAlpha = Math.min(1, hp / 20) * 0.8 * J.bright * J.baseGlow;
      var bw = (isC ? 46 : 20) * sc;
      c.drawImage(P.glow, J.x - bw, J.y - bw * 0.9, bw * 2, bw * 1.3);
    }

    // 水の粒（残像つきの線分。上昇=芯のある柱 / 下降=ほどけた飛沫）
    c.lineCap = 'butt';
    for (ji = 0; ji < jets.length; ji++) {
      J = jets[ji];
      var n = J.n;
      if (!n) continue;
      P = FS.PAL[J.pal];
      var px = J.px, py = J.py, vx = J.vx, vy = J.vy, kk = J.k, w = J.w * (0.55 + 0.45 * sc);
      c.globalAlpha = J.bright;
      var split = J.kind === 'center', vsp = -0.45 * J.v0, fS = J.fallS;
      c.beginPath();
      for (i = 0; i < n; i++) {
        if (vy[i] < 0 && kk[i] >= 0 && !(split && vy[i] > vsp)) {
          c.moveTo(px[i], py[i] - 0.8);
          c.lineTo(px[i] - vx[i] * STREAK, py[i] - vy[i] * STREAK + 0.8);
        }
      }
      c.strokeStyle = P.rise; c.lineWidth = w; c.stroke();
      if (FS.Q.level >= 2 || split) { c.strokeStyle = P.core; c.lineWidth = w * 0.42; c.stroke(); }
      if (split) {
        // 大噴水の上のほう: 水柱がほどけて細かい飛沫になる
        c.beginPath();
        for (i = 0; i < n; i++) {
          if (vy[i] < 0 && kk[i] >= 0 && vy[i] > vsp) {
            c.moveTo(px[i], py[i] - 0.8);
            c.lineTo(px[i] - vx[i] * STREAK, py[i] - vy[i] * STREAK + 1.6);
          }
        }
        c.strokeStyle = P.rise; c.lineWidth = w * 0.5; c.stroke();
        c.strokeStyle = P.core; c.lineWidth = w * 0.22; c.stroke();
      }
      c.beginPath();
      for (i = 0; i < n; i++) {
        if (!(vy[i] < 0 && kk[i] >= 0)) {
          c.moveTo(px[i], py[i] + 0.9);
          c.lineTo(px[i] - vx[i] * fS, py[i] - vy[i] * fS - 0.9);
        }
      }
      c.strokeStyle = P.fall; c.lineWidth = w * J.fallW; c.stroke();
    }
    c.globalAlpha = 1;
  };

  // ---- 水面（メインのキャンバスに描く）: 水中ライト・泡・波紋 ----
  Wt.drawPond = function (c, L) {
    var sc = L.ppm / 18, i, J, P;
    c.globalCompositeOperation = 'lighter';
    for (i = 0; i < jets.length; i++) {
      J = jets[i];
      if (J.froth < 0.02) continue;
      P = FS.PAL[J.pal];
      var isC = J.kind === 'center';
      var w = (isC ? 120 : 34) * sc * (0.5 + J.froth * 0.7), h = w * 0.24;
      c.globalAlpha = Math.min(1, J.froth * 1.1) * 0.75 * J.bright;
      c.drawImage(P.glow, J.x - w, J.y - h + 3, w * 2, h * 2);
      c.globalAlpha = Math.min(1, J.froth) * 0.5;
      c.drawImage(FS.softWhite, J.x - w * 0.55, J.y - h * 0.5 + 3, w * 1.1, h);
    }
    // 波紋
    c.lineWidth = 1.1;
    for (var pass = 0; pass < 3; pass++) {
      c.beginPath();
      var any = false;
      for (i = 0; i < rN; i++) {
        var lf = rAge[i] / rLife[i];
        var b = lf < 0.33 ? 0 : lf < 0.66 ? 1 : 2;
        if (b !== pass) continue;
        var rr = (5 + rAge[i] * 30) * rS[i] * sc;
        c.moveTo(rX[i] + rr, rY[i]);
        c.ellipse(rX[i], rY[i], rr, rr * 0.2, 0, 0, 6.2832);
        any = true;
      }
      if (any) {
        c.strokeStyle = 'rgba(210,230,255,' + (0.34 - pass * 0.11) + ')';
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  };
})();
