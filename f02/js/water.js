'use strict';
/* 水の物理（3 次元・メートル単位）: ノズルから打ち出した水の粒が重力・空気抵抗・風で放物線を描き、
   頂点でほどけて落ち、水面で小さく跳ねて波紋と霧になる。
   高さ h[m] は初速 v0 = sqrt(2 g h) で決まる（= ポンプの圧力に比例）。
   粒は世界座標で動き、描くときだけカメラ (FS.cam) で画面へ映す。
   だから正面から見た「列」と、上空から見た「模様」は、同じ水の別の見え方になる。 */
(function () {
  var G = 9.81, STREAK = 0.066, FALLS = 0.04, TAU = FS.TAU;
  var Wt = FS.water = {};
  var jets = [], pj = [], center = null;
  var Cam = FS.cam;
  Wt.jets = jets; Wt.pj = pj;

  function Jet(kind, cap, rate, w) {
    this.kind = kind; this.cap = cap; this.rate = rate; this.w = w;
    this.x = 0; this.z = 0; this.gx = 0; this.gz = 0;    // ノズルの位置 / 向かう位置（模様の切り替えで水中ライトが泳ぐ）
    this.y0 = 0;
    this.h = 0; this.hs = 0;                             // 目標の高さ[m] / 実際にノズルが出している高さ
    this.tx = 0; this.tz = 0; this.txs = 0; this.tzs = 0; // 打ち出す向きの水平成分（= sin(傾き)）
    this.pal = FS.WHITE; this.bright = 1; this.lamp = 0; this.lpal = FS.WHITE;
    this.n = 0; this.acc = 0; this.froth = 0; this.top = 0; this.seed = Math.random();
    this.sa = 0.014; this.sv = 0.035; this.sw = 0; this.kick = 0.55; this.turb = 1.45;
    this.streams = 1; this.sidx = 0; this.v0 = 0; this.tm = 0;
    this.sx = 0; this.sy = 0; this.ss = 1;               // 根元の画面位置と縮尺 (px/m)
    this.px = new Float32Array(cap); this.py = new Float32Array(cap); this.pz = new Float32Array(cap);
    this.vx = new Float32Array(cap); this.vy = new Float32Array(cap); this.vz = new Float32Array(cap);
    this.k = new Float32Array(cap);
  }

  Wt.build = function () {
    jets.length = 0; pj.length = 0;
    for (var i = 0; i < FS.NJ; i++) {
      var j = new Jet('pat', 120, 19, 2.5);
      pj.push(j); jets.push(j);
    }
    center = new Jet('center', 1500, 190, 4.4);
    center.sa = 0.02; center.sv = 0.06; center.sw = 0.42; center.kick = 1.67; center.turb = 3.33; center.y0 = 0.1;
    center.streams = 9;
    Wt.center = center; jets.push(center);
    for (i = 0; i < FS.PAL.length; i++) {
      var p = FS.PAL[i];
      p.rgb = FS.hslToRgb(p.h / 360, p.s / 100, p.l / 100);
    }
  };

  // 模様の位置へ（instant なら瞬時に、そうでなければ泳いでいく）
  Wt.place = function (P, instant) {
    for (var i = 0; i < pj.length; i++) {
      var D = P.js[i], J = pj[i];
      J.gx = D.x; J.gz = D.z;
      if (instant) { J.x = D.x; J.z = D.z; }
    }
  };

  Wt.ssRef = 20;
  Wt.layout = function (L) {
    var sc = L.ppm / 18;
    Wt.ssRef = L.ppm * 0.95;
    Wt.kz = (0.6 + 0.4 * sc) / sc;      // 小さい画面では光を少し大きめに（従来と同じ考え方）
  };

  // ---- 霧（世界座標） ----
  var MMAX = 150, mN = 0;
  var mX = new Float32Array(MMAX), mY = new Float32Array(MMAX), mZ = new Float32Array(MMAX), mVX = new Float32Array(MMAX),
    mVY = new Float32Array(MMAX), mR = new Float32Array(MMAX), mAge = new Float32Array(MMAX),
    mLife = new Float32Array(MMAX), mA = new Float32Array(MMAX), mPal = new Uint8Array(MMAX);
  function mist(x, y, z, vx, vy, r, life, a, pal) {
    if (mN >= MMAX) return;
    var i = mN++;
    mX[i] = x; mY[i] = y; mZ[i] = z; mVX[i] = vx; mVY[i] = vy; mR[i] = r; mAge[i] = 0; mLife[i] = life; mA[i] = a; mPal[i] = pal;
  }

  // ---- 波紋（水面の世界座標 x,z） ----
  var RMAX = 64, rN = 0;
  var rX = new Float32Array(RMAX), rZ = new Float32Array(RMAX), rAge = new Float32Array(RMAX),
    rLife = new Float32Array(RMAX), rS = new Float32Array(RMAX);
  Wt.ring = function (x, z, s, life) {
    var i;
    if (rN >= RMAX) { i = (Math.random() * RMAX) | 0; } else i = rN++;
    rX[i] = x; rZ[i] = z; rAge[i] = 0; rLife[i] = life; rS[i] = s;
  };

  var DBG = Wt.dbg = { mist: true, glow: true, parts: true };
  Wt.wind = 0; Wt.flow = 0; Wt.lum = 0; Wt.rgb = [120, 180, 255]; Wt.land = 0; Wt.count = 0; Wt.kz = 1;
  var landAcc = 0;

  Wt.update = function (dt, L, t) {
    var Q = FS.Q, R = Math.random;
    var wind = (13 * Math.sin(t * 0.13) + 7 * Math.sin(t * 0.31 + 1.3) + 4 * Math.sin(t * 0.9)) / 18;
    Wt.wind = wind;
    var flow = 0, lr = 0, lg = 0, lb = 0, lw = 0, total = 0;
    var kh = 1 - Math.exp(-dt / 0.11), ka = 1 - Math.exp(-dt / 0.16), kg = 1 - Math.exp(-dt / 0.45), sqdt = Math.sqrt(dt);
    landAcc = 0;

    for (var ji = 0; ji < jets.length; ji++) {
      var J = jets[ji];
      J.x += (J.gx - J.x) * kg; J.z += (J.gz - J.z) * kg;
      J.hs += (J.h - J.hs) * kh;
      J.txs += (J.tx - J.txs) * ka; J.tzs += (J.tz - J.tzs) * ka;
      var hs = J.hs, px = J.px, py = J.py, pz = J.pz, vx = J.vx, vy = J.vy, vz = J.vz, kk = J.k, n = J.n, i;
      var isC = J.kind === 'center';
      var tx = J.txs, tz = J.tzs, tm = Math.sqrt(tx * tx + tz * tz);
      if (tm > 0.86) { tx *= 0.86 / tm; tz *= 0.86 / tm; tm = 0.86; }
      J.tm = tm;
      var straight = Math.min(1, tm * 2.6);                 // 傾いた水（アーチ）ほど乱れが少なく、すじがきれい

      // --- 打ち出し ---
      if (hs > 0.1) {
        var flut = 1 + 0.025 * Math.sin(t * (2.3 + J.seed * 2.1) + J.seed * 40) + 0.012 * Math.sin(t * 9.1 + J.seed * 7);
        var v0 = Math.sqrt(2 * G * hs) * 1.03 * flut;
        J.v0 = v0;
        var rate = J.rate * Q.rate * (hs < 1.2 ? 0.55 + 0.375 * hs : 1);
        // カメラに近い噴水は 1 粒が大きく長く映るので、粒を減らして画面上の密度（と描く量）を保つ
        if (J.ss > Wt.ssRef) rate *= Math.max(0.45, Wt.ssRef / J.ss);
        J.acc += rate * dt;
        var ne = J.acc | 0, sa = J.sa * (1 - 0.4 * straight);
        for (i = 0; i < ne && n < J.cap; i++) {
          var a = (J.acc - (i + 1)) / rate;         // この粒がノズルを出てからの時間（等間隔になる）
          var sp = v0 * (1 + (R() - 0.5) * J.sv);
          var dxh = tx + (R() - 0.5) * sa, dzh = tz + (R() - 0.5) * sa;
          var dyv = Math.sqrt(Math.max(0.05, 1 - dxh * dxh - dzh * dzh));
          var pvx = dxh * sp, pvy = dyv * sp, pvz = dzh * sp;
          var x0 = J.x, z0 = J.z;
          if (J.streams > 1) {
            var si = J.sidx; J.sidx = (si + 4) % J.streams;
            var an = si / J.streams * TAU, ca = Math.cos(an), sn = Math.sin(an);
            x0 += ca * J.sw + (R() - 0.5) * 0.08; z0 += sn * J.sw;
            pvx += ca * 0.011 * sp; pvz += sn * 0.011 * sp;
          }
          var r = R();
          px[n] = x0 + pvx * a; py[n] = J.y0 + pvy * a - 0.5 * G * a * a; pz[n] = z0 + pvz * a;
          vx[n] = pvx; vy[n] = pvy - G * a; vz[n] = pvz; kk[n] = 0.03 + r * r * 0.2;
          n++;
        }
        J.acc -= ne;
        flow += hs * (isC ? 3 : 1);
        var c = FS.PAL[J.pal].rgb, wgt = hs * (isC ? 3 : 1) * J.bright;
        lr += c[0] * wgt; lg += c[1] * wgt; lb += c[2] * wgt; lw += wgt;
      } else J.acc = 0;

      // --- 運動 ---
      var top = 0, kick = J.kick * (1 - 0.75 * straight), turb = J.turb * (1 - 0.75 * straight) * sqdt, vth = 0.55 * J.v0;
      for (i = 0; i < n;) {
        var k = kk[i], dk = k < 0 ? 0.6 : k;
        var ovy = vy[i];
        var f = 1 - dk * dt;
        var nvy = (ovy - G * dt) * f;
        var nvx = wind + (vx[i] - wind) * f, nvz = vz[i] * f;
        if (k >= 0 && ovy > 0) {
          if (ovy < vth) { nvx += (R() - 0.5) * turb; nvz += (R() - 0.5) * turb; }   // 上のほうで水柱が乱れる
          if (nvy <= 0) { nvx += (R() - 0.5) * 2 * kick; nvz += (R() - 0.5) * 2 * kick; } // 頂点でほどける
        }
        var x = px[i] + nvx * dt, y = py[i] + nvy * dt, z = pz[i] + nvz * dt;
        if (nvy < 0 && y < (k < 0 ? -0.17 : 0.17 - ((k * 1000) % 1) * 0.5)) {
          // 着水
          landAcc++;
          if (k >= 0 && R() < 0.5) {
            // 小さく跳ねる飛沫になる
            py[i] = 0.05; px[i] = x; pz[i] = z;
            vy[i] = (0.1 + R() * 0.2) * -nvy + 0.45;
            var ha = R() * TAU, hm = (R() - 0.5) * (2.8 + 0.22 * -nvy);
            vx[i] = Math.cos(ha) * hm; vz[i] = Math.sin(ha) * hm;
            kk[i] = -1;
            if (R() < (isC ? 0.012 : 0.05)) Wt.ring(x, z - 0.2 - R() * 0.6, 0.6 + R() * 0.8, 1.6 + R());
            i++;
          } else {
            n--; px[i] = px[n]; py[i] = py[n]; pz[i] = pz[n]; vx[i] = vx[n]; vy[i] = vy[n]; vz[i] = vz[n]; kk[i] = kk[n];
          }
          continue;
        }
        if (y > top) top = y;
        px[i] = x; py[i] = y; pz[i] = z; vx[i] = nvx; vy[i] = nvy; vz[i] = nvz;
        i++;
      }
      J.n = n; total += n;
      J.top += (top - J.top) * (1 - Math.exp(-dt / 0.08));
      J.froth += ((hs > 0.3 ? Math.min(1, hs / 8) : 0) - J.froth) * (1 - Math.exp(-dt / 0.8));

      // --- 霧 ---
      if (hs > 2.5 && n > 4) {
        var pr = dt * Q.mist * Math.min(1, hs / 12) * (isC ? 9 : 0.4);
        if (R() < pr) {
          var cv = Math.sqrt(1 - tm * tm), hor = 2 * hs * tm * cv, dirx = tm > 0.01 ? tx / tm : 0, dirz = tm > 0.01 ? tz / tm : 0;
          var spr = isC ? 2.2 : 0.67;
          var rr = isC ? 1.9 + R() * 2.2 : 0.8 + R() * 0.9;
          mist(J.x + dirx * hor + (R() - 0.5) * spr, hs * cv * cv * (0.55 + R() * 0.45), J.z + dirz * hor + (R() - 0.5) * spr,
            wind * 1.2, -(0.33 + R() * 0.55), rr, 2.6 + R() * 2.2, isC ? 0.2 : 0.16, J.pal);
        }
        if (isC && R() < dt * 5 * Q.mist * Math.min(1, hs / 20)) {
          mist(J.x + (R() - 0.5) * 5, 0.45 + R() * 2.8, J.z + (R() - 0.5) * 3, wind + (R() - 0.5) * 1.6, 0.33,
            2 + R() * 1.7, 2 + R() * 1.5, 0.17, J.pal);
        }
      }
    }

    // 霧の運動
    for (var m = 0; m < mN;) {
      mAge[m] += dt;
      if (mAge[m] >= mLife[m]) {
        mN--; mX[m] = mX[mN]; mY[m] = mY[mN]; mZ[m] = mZ[mN]; mVX[m] = mVX[mN]; mVY[m] = mVY[mN]; mR[m] = mR[mN];
        mAge[m] = mAge[mN]; mLife[m] = mLife[mN]; mA[m] = mA[mN]; mPal[m] = mPal[mN];
        continue;
      }
      mVX[m] += (wind * 1.4 - mVX[m]) * dt * 0.8;
      mX[m] += mVX[m] * dt; mY[m] += mVY[m] * dt; mR[m] += dt * 0.5;
      m++;
    }
    for (var q = 0; q < rN;) {
      rAge[q] += dt;
      if (rAge[q] >= rLife[q]) { rN--; rX[q] = rX[rN]; rZ[q] = rZ[rN]; rAge[q] = rAge[rN]; rLife[q] = rLife[rN]; rS[q] = rS[rN]; continue; }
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
    Wt.project();
  };

  // 各ノズルの根元を画面へ（入力・描画で使う）
  Wt.project = function () {
    for (var i = 0; i < jets.length; i++) {
      var J = jets[i];
      J.ss = Cam.proj(J.x, 0, J.z); J.sx = Cam.X; J.sy = Cam.Y;
    }
  };

  // ---- 光と水（加算合成のレイヤーに描く） ----
  Wt.drawFx = function (c, L) {
    var i, ji, J, P, kz = Wt.kz, fs = L.fs, sc = L.ppm / 18, smax = L.ppm * 1.3;   // 近くの光は大きくしすぎない（描く面積＝負荷）
    var CX = Cam.x, CY = Cam.y, CZ = Cam.z, se = Cam.se, ce = Cam.ce, sp = Cam.sp, cp = Cam.cp, F = Cam.f, X0 = Cam.sx0, Y0 = Cam.sy0;
    var rx, ry, rz, hz, zc, s;
    c.globalCompositeOperation = 'lighter';

    // 霧
    for (i = 0; i < (DBG.mist ? mN : 0); i++) {
      var lf = mAge[i] / mLife[i];
      var al = mA[i] * Math.min(1, lf * 5) * (1 - lf) * 1.3;
      if (al < 0.004) continue;
      rx = mX[i] - CX; ry = mY[i] - CY; rz = mZ[i] - CZ;
      hz = rx * sp + rz * cp; zc = -ry * se + hz * ce;
      if (zc < 2) continue;
      s = F / zc;
      var r = mR[i] * Math.min(s, L.ppm) * kz;          // 霧は正面のときの大きさまで
      c.globalAlpha = al;
      c.drawImage(FS.PAL[mPal[i]].glow, X0 + (rx * cp - rz * sp) * s - r, Y0 - (ry * ce + hz * se) * s - r, r * 2, r * 2);
    }

    // 水柱のにじみ（下からのライトが水と霧を照らす）
    for (ji = 0; ji < (DBG.glow ? jets.length : 0); ji++) {
      J = jets[ji];
      if (J.n < 3 || J.ss <= 0) continue;
      P = FS.PAL[J.pal];
      var hp = J.top;
      if (hp < 0.17) continue;
      var isC = J.kind === 'center', tm = J.tm;
      var hor = 2 * J.hs * tm * Math.sqrt(1 - tm * tm) * 0.85;
      var ax = J.x + (tm > 0.01 ? J.txs / tm : 0) * hor, az = J.z + (tm > 0.01 ? J.tzs / tm : 0) * hor;
      var As = Cam.proj(ax, hp, az);
      if (As <= 0) continue;
      var AX = Cam.X, AY = Cam.Y, BX = J.sx, BY = J.sy;
      if (tm < 0.2) {
        var dx = AX - BX, dy = AY - BY, len = Math.sqrt(dx * dx + dy * dy);
        if (len > 2) {
          var ux = dx / len, uy = dy / len;
          var gw = (isC ? 3.9 + hp * 0.2 : 1.1 + hp * 0.07) * Math.min(smax, (J.ss + As) * 0.5) * kz;
          c.globalAlpha = Math.min(1, hp / 2.8) * (isC ? 0.8 : 0.55) * J.bright * (1 - tm * 4);
          c.setTransform(-uy * fs, ux * fs, -ux * fs, -uy * fs, BX * fs, BY * fs);
          c.drawImage(P.col, -gw / 2, -len * 1.06, gw, len * 1.1);
          c.setTransform(fs, 0, 0, fs, 0, 0);
        }
      }
      // 頂上でほどける水の、白っぽい冠
      var cr = (isC ? 1.9 + hp * 0.07 : 0.5 + hp * 0.035) * Math.min(As, smax) * kz;
      c.globalAlpha = Math.min(1, hp / 2.2) * (isC ? 0.5 : 0.42) * J.bright;
      c.drawImage(P.glow, AX - cr, AY - cr * 0.7, cr * 2, cr * 2.2);
      // ノズルの根元の強い光
      c.globalAlpha = Math.min(1, hp / 1.1) * 0.8 * J.bright;
      var bw = (isC ? 2.55 : 1.1) * Math.min(J.ss, smax) * kz;
      c.drawImage(P.glow, BX - bw, BY - bw * 0.9, bw * 2, bw * 1.3);
    }

    // 水の粒（残像つきの線分。上昇=芯のある柱 / 下降=ほどけた飛沫）
    c.lineCap = 'butt';
    var x1, y1, x2, y2;
    for (ji = 0; ji < (DBG.parts ? jets.length : 0); ji++) {
      J = jets[ji];
      var n = J.n;
      if (!n || J.ss <= 0) continue;
      P = FS.PAL[J.pal];
      var px = J.px, py = J.py, pz = J.pz, vx = J.vx, vy = J.vy, vz = J.vz, kk = J.k;
      var w = J.w * (0.55 + 0.45 * sc) * Math.min(1.25, Math.max(0.45, J.ss / L.ppm));
      c.globalAlpha = J.bright;
      var split = J.kind === 'center', vsp = 0.45 * J.v0;
      var st = Math.min(1, J.tm * 3), fS = FALLS + (STREAK - FALLS) * st, fW = 0.5 + 0.3 * st;
      var kS = J.ss > Wt.ssRef ? Math.max(0.6, Math.sqrt(Wt.ssRef / J.ss)) : 1;   // 近い噴水は残像を短く（描く量を抑える）
      for (var pass = 0; pass < (split ? 3 : 2); pass++) {
        // pass 0: 上昇する柱 / 1: 落ちる飛沫 / 2: 大噴水の上のほう（ほどけていく）
        var sl = (pass === 1 ? fS : STREAK) * kS, ey = pass === 1 ? -0.9 : pass === 2 ? 1.6 : 0.8;
        c.beginPath();
        for (i = 0; i < n; i++) {
          var rising = vy[i] > 0 && kk[i] >= 0;
          if (pass === 0 ? !(rising && !(split && vy[i] < vsp)) : pass === 1 ? rising : !(rising && vy[i] < vsp)) continue;
          rx = px[i] - CX; ry = py[i] - CY; rz = pz[i] - CZ;
          hz = rx * sp + rz * cp; zc = -ry * se + hz * ce;
          if (zc < 1) continue;
          s = F / zc;
          x1 = X0 + (rx * cp - rz * sp) * s; y1 = Y0 - (ry * ce + hz * se) * s;
          rx -= vx[i] * sl; ry -= vy[i] * sl; rz -= vz[i] * sl;
          hz = rx * sp + rz * cp; zc = -ry * se + hz * ce;
          if (zc < 1) continue;
          s = F / zc;
          x2 = X0 + (rx * cp - rz * sp) * s; y2 = Y0 - (ry * ce + hz * se) * s;
          c.moveTo(x1, y1 - ey); c.lineTo(x2, y2 + ey);
        }
        if (pass === 0) {
          c.strokeStyle = P.rise; c.lineWidth = w; c.stroke();
          if (FS.Q.level >= 2 || split) { c.strokeStyle = P.core; c.lineWidth = w * 0.42; c.stroke(); }
        } else if (pass === 1) {
          c.strokeStyle = P.fall; c.lineWidth = w * fW; c.stroke();
        } else {
          c.strokeStyle = P.rise; c.lineWidth = w * 0.5; c.stroke();
          c.strokeStyle = P.core; c.lineWidth = w * 0.22; c.stroke();
        }
      }
    }
    c.globalAlpha = 1;
  };

  // ---- 水面（メインのキャンバスに描く）: 水中ライト・泡・波紋 ----
  Wt.drawPond = function (c, L) {
    var i, J, P, kz = Wt.kz, cy = Cam.y, F = Cam.f, smax = L.ppm * 1.3;
    c.globalCompositeOperation = 'lighter';
    for (i = 0; i < jets.length; i++) {
      J = jets[i];
      if (J.ss <= 0) continue;
      var flat = Math.max(0.24, Math.min(1, cy * J.ss / F));
      // 水中ライト（噴水が止まっていても、ノズルの並びが見える）
      if (J.lamp > 0.02) {
        P = FS.PAL[J.lpal];
        var lr = 1.3 * Math.min(J.ss, smax) * kz * (0.8 + 0.5 * J.lamp), lf = Math.max(0.4, flat);
        c.globalAlpha = Math.min(1, 0.3 + 0.8 * J.lamp);
        c.drawImage(P.glow, J.sx - lr, J.sy - lr * lf, lr * 2, lr * 2 * lf);
        c.globalAlpha = Math.min(1, 0.25 + 0.9 * J.lamp);           // 白い芯（映り込みの光とまぎれないように）
        c.drawImage(FS.softWhite, J.sx - lr * 0.32, J.sy - lr * 0.32 * lf, lr * 0.64, lr * 0.64 * lf);
      }
      if (J.froth < 0.02) continue;
      P = FS.PAL[J.pal];
      var isC = J.kind === 'center';
      var w = (isC ? 6.7 : 1.9) * Math.min(J.ss, smax) * kz * (0.5 + J.froth * 0.7), h = w * flat;
      c.globalAlpha = Math.min(1, J.froth * 1.1) * 0.75 * J.bright;
      c.drawImage(P.glow, J.sx - w, J.sy - h + 3, w * 2, h * 2);
      c.globalAlpha = Math.min(1, J.froth) * 0.5;
      c.drawImage(FS.softWhite, J.sx - w * 0.55, J.sy - h * 0.5 + 3, w * 1.1, h);
    }
    // 波紋
    c.globalAlpha = 1;
    c.lineWidth = 1.1;
    for (var pass = 0; pass < 3; pass++) {
      c.beginPath();
      var any = false;
      for (i = 0; i < rN; i++) {
        var lf2 = rAge[i] / rLife[i];
        var b = lf2 < 0.33 ? 0 : lf2 < 0.66 ? 1 : 2;
        if (b !== pass) continue;
        var s = Cam.proj(rX[i], 0, rZ[i]);
        if (s <= 0) continue;
        var rr = (0.28 + rAge[i] * 1.67) * rS[i] * s, fl = Math.max(0.12, Math.min(1, cy * s / F));
        if (rr < 0.5) continue;
        c.moveTo(Cam.X + rr, Cam.Y);
        c.ellipse(Cam.X, Cam.Y, rr, rr * fl, 0, 0, 6.2832);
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
