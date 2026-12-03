/* paint.js — 静的レイヤーの描画（消灯の広場 / 点灯の広場 / 電球 / にじみ） */
(function () {
  'use strict';
  const G = window.G;
  const HZ = G.HZ, TAU = G.TAU;
  const rgb = G.rgb, mixc = G.mixc;

  function setT(ctx, v) { ctx.setTransform(v.S, 0, 0, v.S, v.ox, v.oy); }
  G.setT = setT;

  // ---------------- 空 ----------------
  let starCache = null;
  G.starList = function () {
    if (starCache) return starCache;
    const r = G.rng(4242);
    starCache = [];
    for (let i = 0; i < 620; i++) {
      const x = (r() - 0.5) * 2300, y = -60 + r() * 600, m = Math.pow(r(), 4), q = r();
      starCache.push({ x: x, y: y, m: m, q: q, fade: G.smooth(585, 430, y) });
    }
    return starCache;
  };
  function paintSky(ctx, v, lit, cam) {
    const yaw = (cam && cam.yaw) || 0, back = Math.abs(yaw) > 1.2, sh = back ? 1150 : 0;
    const g = ctx.createLinearGradient(0, -60, 0, 610);
    if (lit) {
      g.addColorStop(0, '#04060f'); g.addColorStop(0.45, '#0a0f27');
      g.addColorStop(0.8, '#161a3c'); g.addColorStop(1, '#262244');
    } else {
      g.addColorStop(0, '#02040b'); g.addColorStop(0.45, '#050a1c');
      g.addColorStop(0.8, '#0a1430'); g.addColorStop(1, '#101d40');
    }
    ctx.fillStyle = g;
    ctx.fillRect(v.x0 - 4, -400, v.VW + 8, 1030);
    // 星
    const stars = G.starList();
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i], y = st.y, m = st.m;
      let x = st.x + sh;
      if (x > 1150) x -= 2300;
      if (x < v.x0 - 5 || x > v.x1 + 5) continue;
      const a = (0.2 + 0.8 * m) * st.fade * (lit ? 0.42 : 1);
      const col = st.q < 0.12 ? [255, 214, 170] : st.q < 0.3 ? [170, 200, 255] : [232, 238, 255];
      const sz = 0.55 + m * 1.25;
      ctx.fillStyle = rgb(col, a.toFixed(3));
      ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill();
      if (m > 0.55) {
        ctx.globalAlpha = a * 0.5;
        ctx.drawImage(G.soft('ice'), x - sz * 5, y - sz * 5, sz * 10, sz * 10);
        ctx.globalAlpha = 1;
      }
    }
    if (back) return;
    // 月（三日月）
    const mx = -452, my = 112, mr = 27;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = lit ? 0.1 : 0.2;
    ctx.drawImage(G.soft('ice'), mx - 190, my - 190, 380, 380);
    ctx.globalAlpha = lit ? 0.22 : 0.4;
    ctx.drawImage(G.soft('ice'), mx - 62, my - 62, 124, 124);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(mx, my); ctx.rotate(-0.62);
    ctx.fillStyle = 'rgba(120,140,190,0.10)';
    ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.fill();
    const mg = ctx.createLinearGradient(-mr, 0, 0, 0);
    mg.addColorStop(0, '#fffdf0'); mg.addColorStop(1, '#e6ecff');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, mr, Math.PI / 2, Math.PI * 1.5);
    ctx.ellipse(0, 0, mr * 0.42, mr, 0, Math.PI * 1.5, Math.PI / 2, true);
    ctx.fill();
    ctx.restore();
  }

  // ---------------- 遠くの山と森 ----------------
  // 山は無限遠（向きだけで決まる）、森のふちは広場を囲む半径 300m ほどの輪
  let ridgeCache = null;
  function ridgeTrees() {
    if (ridgeCache) return ridgeCache;
    const r = G.rng(808);
    ridgeCache = [];
    for (let a = -Math.PI; a < Math.PI; ) {
      const R = 300 + (G.fbm(a * 3 + 7, 1.5, 4, 3) - 0.5) * 60;
      const hh = 7 + r() * 9 + (G.fbm(a * 9 + 3, 2.5, 4, 3) - 0.3) * 12;
      ridgeCache.push({ X: Math.sin(a) * R, Z: 40 + Math.cos(a) * R, h: Math.max(3, hh) });
      a += (2 + r() * 3) / R;
    }
    return ridgeCache;
  }
  function paintMountains(ctx, v, lit, cam) {
    cam = cam || G.camA;
    const yaw = cam.yaw || 0, f = cam.f || G.F;
    const back = Math.abs(yaw) > 1.2;
    const off = back ? 4000 : 0, sh = (yaw * f) % 4000;
    ctx.fillStyle = lit ? '#0e1230' : '#070c1e';
    ctx.beginPath();
    ctx.moveTo(v.x0 - 10, 640);
    for (let x = v.x0 - 10; x <= v.x1 + 10; x += 5) {
      const xx = x + sh + off;
      const y = 472 + (G.fbm(xx * 0.0021 + 3.1, 0.5, 9, 4) - 0.5) * 120 + (G.vnoise(xx * 0.16, 2.2, 5) - 0.5) * 7;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(v.x1 + 10, 640); ctx.fill();
    if (lit && !back) {
      const g = ctx.createLinearGradient(0, 470, 0, 606);
      g.addColorStop(0, 'rgba(255,170,110,0)'); g.addColorStop(1, 'rgba(255,170,120,0.10)');
      ctx.fillStyle = g; ctx.fillRect(v.x0 - 10, 470, v.VW + 20, 140);
    }
  }
  // 森のふち（広場を囲む輪）
  function paintRidge(ctx, v, lit, cam) {
    const yaw = cam.yaw || 0, f = cam.f || G.F;
    ctx.fillStyle = lit ? '#0a0c1d' : '#04070f';
    ctx.beginPath();
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    for (const t of ridgeTrees()) {
      const dx = t.X - cam.x, dz = t.Z - cam.z;
      const d = dx * sn + dz * cs;
      if (d < 60) continue;
      const x = (f * (dx * cs - dz * sn)) / d;
      if (x < v.x0 - 40 || x > v.x1 + 40) continue;
      const yb = HZ + (f * cam.h) / d, k = f / d;
      const hh = t.h * k, w = Math.max(3, hh * 0.21);
      ctx.moveTo(x - w, yb + 6); ctx.lineTo(x, yb - hh); ctx.lineTo(x + w, yb + 6);
    }
    ctx.fill();
  }
  function paintHills(ctx, v, lit, cam) {
    cam = cam || G.camA;
    paintMountains(ctx, v, lit, cam);
    paintRidge(ctx, v, lit, cam);
  }
  G.paintMountains = paintMountains; G.paintRidge = paintRidge;
  G.paintHills = paintHills;

  // ---------------- 雪の地面（低解像度で陰影計算） ----------------
  const hf = (X, Z) => 0.5 * G.fbm(X * 0.11, Z * 0.11, 21, 3) + 0.1 * G.fbm(X * 0.47, Z * 0.47, 22, 2);
  function pathMaskW(S) {
    const P = S.paths;
    return function (X, Z) {
      let best = 9;
      for (let i = 0; i < P.length; i++) {
        const q = P[i], ax = q.a[0], az = q.a[1], dx = q.b[0] - ax, dz = q.b[1] - az;
        let t = ((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = X - ax - dx * t, ez = Z - az - dz * t;
        const dd = Math.sqrt(ex * ex + ez * ez) / q.w;
        if (dd < best) best = dd;
      }
      return 1 - G.smooth(0.55, 1.15, best);
    };
  }
  function lightAt(S, X, Y, Z, nx, ny, nz, out) {
    let r = 0, g = 0, b = 0;
    const L = S.lights;
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      const vx = l.X - X, vy = l.Y - Y, vz = l.Z - Z;
      const d2 = vx * vx + vy * vy + vz * vz;
      if (d2 > l.I * 260) continue;
      const nd = (nx * vx + ny * vy + nz * vz) / Math.sqrt(d2);
      if (nd <= 0) continue;
      const E = (l.I * nd) / (d2 + 1.5);
      r += l.c[0] * E; g += l.c[1] * E; b += l.c[2] * E;
    }
    out[0] = r; out[1] = g; out[2] = b;
  }
  G.lightAt = lightAt;

  // カメラから見た雪面を低解像度のキャンバスに計算する。戻り値 {c, gx0, gy0, step, cam}
  function groundCanvas(v, S, cam, lit, x0, x1, stp) {
    const step = stp || 3, f = cam.f || G.F, h = cam.h;
    const gx0 = x0 - 6, gy0 = 572;
    const gw = Math.ceil((x1 - x0 + 12) / step), gh = Math.ceil((1006 - gy0) / step);
    const c = G.mk(gw, gh), x = c.getContext('2d');
    const im = x.createImageData(gw, gh), d = im.data;
    const pm = pathMaskW(S);
    const sn = Math.sin(cam.yaw || 0), cs = Math.cos(cam.yaw || 0);
    const Lx = -0.42, Ly = 0.38, Lz = 0.82; // 月の方向
    const acc = [0, 0, 0];
    const fogD = [15, 25, 52], fogL = [40, 34, 62];
    for (let j = 0; j < gh; j++) {
      const sy = gy0 + (j + 0.5) * step;
      const dd = (f * h) / Math.max(1.2, sy - HZ);
      const relief = 1 / (1 + (dd / 55) * (dd / 55));
      const fog = 1 - Math.exp(-dd / 150);
      for (let i = 0; i < gw; i++) {
        const sx = gx0 + (i + 0.5) * step, l = (sx * dd) / f;
        const X = cam.x + l * cs + dd * sn, Z = cam.z - l * sn + dd * cs;
        const e = 0.4;
        const h0 = hf(X, Z);
        const pmk = pm(X, Z);
        const rl = relief * (1 - pmk * 0.75);
        let nx = (-(hf(X + e, Z) - h0) / e) * rl, nz = (-(hf(X, Z + e) - h0) / e) * rl, ny = 1;
        const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= il; ny *= il; nz *= il;
        const ndl = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
        const vx = cam.x - X, vz = cam.z - Z, vl = 1 / Math.sqrt(vx * vx + h * h + vz * vz);
        let hx = Lx + vx * vl, hy = Ly + h * vl, hz = Lz + vz * vl;
        const hl = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz);
        const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) * hl);
        const spec = 0.16 * Math.pow(ndh, 48);
        const alb = 1 - pmk * 0.16;
        const m = 0.07 + 0.3 * ndl;
        let R = (0.04 + 0.5 * m + spec) * alb, Gc = (0.056 + 0.62 * m + spec) * alb, B = (0.105 + 0.95 * m + spec * 1.1) * alb;
        if (lit) {
          lightAt(S, X, h0 * 0.2, Z, nx, ny, nz, acc);
          // 電飾が点くと、月あかりは相対的に沈む（露出が電飾に合う）
          R = R * 0.34 + (1 - Math.exp(-acc[0] * 1.5)) * alb * 0.95;
          Gc = Gc * 0.34 + (1 - Math.exp(-acc[1] * 1.5)) * alb * 0.95;
          B = B * 0.34 + (1 - Math.exp(-acc[2] * 1.5)) * alb * 0.95;
        }
        const fc = lit ? fogL : fogD;
        const o = (j * gw + i) * 4;
        d[o] = Math.min(255, R * 255 * (1 - fog) + fc[0] * fog);
        d[o + 1] = Math.min(255, Gc * 255 * (1 - fog) + fc[1] * fog);
        d[o + 2] = Math.min(255, B * 255 * (1 - fog) + fc[2] * fog);
        d[o + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
    // 木の影（低解像度に描いて自然にぼかす）
    x.setTransform(1 / step, 0, 0, 1 / step, -gx0 / step, -gy0 / step);
    for (const s of S.shadows) {
      const dx = s.X - cam.x, dz = s.Z - cam.z;
      const dep = dx * sn + dz * cs;
      if (dep < 2) continue;
      const k = f / dep, px = (f * (dx * cs - dz * sn)) / dep, py = HZ + (f * h) / dep;
      // 根元の接地影
      const rx = s.w * k * (lit ? 0.62 : 0.95), ry = rx * 0.27 * G.clamp((27 / dep) * (h / 4.5), 0.35, 2.2);
      if (px + rx < x0 - 20 || px - rx > x1 + 20) continue;
      const g = x.createRadialGradient(px, py, 0, px, py, rx);
      g.addColorStop(0, 'rgba(0,2,8,' + (lit ? 0.42 : 0.6) + ')'); g.addColorStop(1, 'rgba(0,2,8,0)');
      x.save(); x.translate(px, py); x.scale(1, ry / rx); x.translate(-px, -py);
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rx, 0, TAU); x.fill(); x.restore();
      if (!lit && !cam.yaw && !s.prop) {
        // 月明かりの長い影（手前右へ）
        const Z = s.Z, X = s.X, Hm = s.h;
        const Zt = Math.max(6.5, Z - Hm * 1.55), Xt = X + (Z - Zt) * 0.46;
        const tp = G.proj(Xt, 0, Zt), ks = tp.s / (G.F / Z), sw = s.w * k;
        const lg = x.createLinearGradient(px, py, tp.x, tp.y);
        lg.addColorStop(0, 'rgba(0,3,10,0.42)'); lg.addColorStop(0.5, 'rgba(0,3,10,0.2)'); lg.addColorStop(1, 'rgba(0,3,10,0)');
        x.fillStyle = lg;
        x.beginPath();
        x.moveTo(px - sw * 0.6, py); x.lineTo(px + sw * 0.6, py);
        x.lineTo(tp.x + sw * 0.16 * ks, tp.y); x.lineTo(tp.x - sw * 0.16 * ks, tp.y);
        x.fill();
      }
    }
    return { c: c, gx0: gx0, gy0: gy0, step: step, cam: cam };
  }
  G.groundCanvas = groundCanvas;
  function drawGround(ctx, g) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(g.c, g.gx0, g.gy0, g.c.width * g.step, g.c.height * g.step);
  }

  // 凍った雪面の照り返し（縦にのびる光の筋）。局所座標で描く
  function streaksObj(ctx, o) {
    const ds = o.prop ? 0.02727 * o.u : G.clamp((o.y - HZ) / 165, 0.7, 2.4);
    const bl = o.lb, stepN = bl.length > 900 ? 3 : 2;
    for (let i = 0; i < bl.length; i += stepN) {
      const b = bl[i];
      if (b.k === 3) continue;
      const gy = b.gy !== undefined ? b.y + b.gy : o.ay;
      const hgt = gy - b.y;
      if (hgt < 0 || hgt > 170 * ds) continue;
      const a = 0.2 * b.b * Math.exp(-hgt / (70 * ds));
      if (a < 0.012) continue;
      const w = Math.max(5 * (o.prop ? ds : 1), b.d * 0.62) * (b.k === 2 ? 0.7 : 1), h = w * (2.6 + (hgt / ds) * 0.035);
      ctx.globalAlpha = a;
      ctx.drawImage(G.soft(b.c), b.x - w / 2, gy + hgt * 0.5 + 2 * ds - h * 0.25, w, h);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- ケーブル ----------------
  function strokeTaper(ctx, path, wFn, style, dy) {
    ctx.strokeStyle = style; ctx.lineCap = 'round';
    const p = path.pts;
    for (let i = 0; i < p.length - 1; i++) {
      ctx.lineWidth = wFn((p[i][1] + p[i + 1][1]) / 2);
      ctx.beginPath(); ctx.moveTo(p[i][0], p[i][1] + dy); ctx.lineTo(p[i + 1][0], p[i + 1][1] + dy); ctx.stroke();
    }
  }
  function paintCables(ctx, S, lit) {
    const wMain = (y) => 0.02 * (y - HZ) + 1.3, wBr = (y) => 0.0045 * (y - HZ) + 0.5;
    ctx.globalAlpha = lit ? 0.5 : 0.62;
    for (const b of S.branches) {
      strokeTaper(ctx, b, wBr, lit ? '#1a110c' : '#04050a', 0);
    }
    ctx.globalAlpha = 1;
    strokeTaper(ctx, S.cable, (y) => wMain(y) * 1.5, 'rgba(0,0,8,0.34)', 3);
    strokeTaper(ctx, S.cable, wMain, lit ? '#1b130e' : '#030408', 0);
    // ゴム被覆のつや
    ctx.strokeStyle = lit ? 'rgba(255,214,160,0.3)' : 'rgba(150,175,230,0.26)';
    ctx.lineWidth = 1.1; ctx.lineJoin = 'round';
    ctx.beginPath();
    S.cable.pts.forEach((p, i) => { const yy = p[1] - wMain(p[1]) * 0.26; if (i) ctx.lineTo(p[0], yy); else ctx.moveTo(p[0], yy); });
    ctx.stroke();
    // 分電ボックス
    const J = S.jbox;
    ctx.fillStyle = 'rgba(0,0,8,0.4)';
    ctx.beginPath(); ctx.ellipse(J.x, J.y + 9, 17, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = lit ? '#5d6066' : '#11141c';
    ctx.fillRect(J.x - 11, J.y - 13, 22, 21);
    ctx.fillStyle = lit ? '#84878c' : '#1a1e2a';
    ctx.fillRect(J.x - 11, J.y - 13, 22, 4);
    ctx.fillStyle = lit ? '#dfe3ee' : '#48587f';
    ctx.beginPath(); ctx.ellipse(J.x, J.y - 14, 13, 4.5, 0, 0, TAU); ctx.fill();
    // 稲妻マーク
    ctx.fillStyle = lit ? '#ffd24a' : '#3c3a2a';
    bolt(ctx, J.x, J.y - 2, 6);
  }
  function bolt(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x + 0.25 * s, y - s); ctx.lineTo(x - 0.55 * s, y + 0.12 * s); ctx.lineTo(x - 0.05 * s, y + 0.12 * s);
    ctx.lineTo(x - 0.3 * s, y + s); ctx.lineTo(x + 0.55 * s, y - 0.2 * s); ctx.lineTo(x + 0.05 * s, y - 0.2 * s);
    ctx.closePath(); ctx.fill();
  }
  G.bolt = bolt;

  // ---------------- 針葉樹 ----------------
  function paintConifer(ctx, o, lit) {
    const T = o.tint;
    ctx.fillStyle = lit ? rgb(mixc([34, 22, 14], T, 0.2)) : '#04060a';
    ctx.fillRect(o.x - o.W * 0.04, o.y - o.H * 0.09, o.W * 0.08, o.H * 0.09 + 2);
    // 頂の芯
    ctx.fillStyle = lit ? rgb([10 + T[0] * 0.1, 24 + T[1] * 0.1, 16 + T[2] * 0.1]) : '#060b10';
    ctx.beginPath();
    ctx.moveTo(o.x, o.y - o.H); ctx.lineTo(o.x - o.W * 0.05, o.y - o.H * 0.9); ctx.lineTo(o.x + o.W * 0.05, o.y - o.H * 0.9); ctx.fill();
    const tf = o.tufts;
    const TIPS = [[1, 0.2], [0.84, 0.5], [0.38, 0.68], [-0.12, 0.74], [-0.64, 0.62], [-1, 0.2]];
    ctx.lineCap = 'round';
    for (let i = 0; i < tf.length; i++) {
      const t = tf[i];
      const c = Math.cos(t.tilt), s = Math.sin(t.tilt), a = t.a, h = t.h;
      const X = (u, w) => t.x + u * a * c - w * h * s, Y = (u, w) => t.y + u * a * s + w * h * c;
      let fc, nc, sc, sh2;
      if (lit) {
        // 電球の近くだけが照らされ、枝そのものは暗い
        const k = 0.6 + 0.5 * t.sh, q = 0.05 * (0.4 + t.sh);
        fc = [5 * k + T[0] * q, 15 * k + T[1] * q, 11 * k + T[2] * q];
        nc = [9 * k + T[0] * q * 2.1, 26 * k + T[1] * q * 2.1, 18 * k + T[2] * q * 2.1];
        const sq = 0.25 * (0.5 + 0.55 * t.sh);
        sc = [30 + T[0] * sq, 34 + T[1] * sq, 44 + T[2] * sq];
        sh2 = [44 + T[0] * sq * 1.5, 48 + T[1] * sq * 1.5, 58 + T[2] * sq * 1.5];
      } else {
        fc = [4 + 3 * t.sh, 8 + 5 * t.sh, 12 + 7 * t.sh];
        nc = [8 + 4 * t.sh, 15 + 6 * t.sh, 24 + 8 * t.sh];
        const k = (0.56 + 0.46 * t.sh) * (1 - 0.3 * t.fx);
        sc = [34 * k, 46 * k, 76 * k];
        sh2 = [50 * k, 66 * k, 104 * k];
      }
      ctx.fillStyle = rgb(fc);
      ctx.beginPath();
      ctx.moveTo(X(-1, 0.2), Y(-1, 0.2));
      ctx.quadraticCurveTo(X(0, -1.5), Y(0, -1.5), X(1, 0.2), Y(1, 0.2));
      ctx.lineTo(X(0.84, 0.5), Y(0.84, 0.5)); ctx.lineTo(X(0.62, 0.2), Y(0.62, 0.2));
      ctx.lineTo(X(0.38, 0.68), Y(0.38, 0.68)); ctx.lineTo(X(0.12, 0.24), Y(0.12, 0.24));
      ctx.lineTo(X(-0.12, 0.74), Y(-0.12, 0.74)); ctx.lineTo(X(-0.4, 0.22), Y(-0.4, 0.22));
      ctx.lineTo(X(-0.64, 0.62), Y(-0.64, 0.62)); ctx.lineTo(X(-0.86, 0.24), Y(-0.86, 0.24));
      ctx.fill();
      // 針葉のけば立ち
      ctx.strokeStyle = rgb(nc);
      ctx.lineWidth = Math.max(0.6, a * 0.05);
      ctx.beginPath();
      for (let j = 0; j < TIPS.length; j++) {
        const u = TIPS[j][0], w = TIPS[j][1], sp = u * 0.22;
        for (let d = -1; d <= 1; d++) {
          const jit = ((i * 7 + j * 3 + d * 5) % 5) * 0.03;
          ctx.moveTo(X(u - sp * 0.4 + d * 0.05, w - 0.34), Y(u - sp * 0.4 + d * 0.05, w - 0.34));
          ctx.lineTo(X(u + sp * 0.5 + d * 0.17, w + 0.2 + jit), Y(u + sp * 0.5 + d * 0.17, w + 0.2 + jit));
        }
      }
      ctx.stroke();
      t._sc = sc; t._sh2 = sh2;
    }
    // 枝に積もった雪（影側と光側の2階調）。下の段ほど後ろなので、上から順に重ねる
    for (let i = 0; i < tf.length; i++) {
      const t = tf[i];
      if (t.sh < 0.3 && Math.abs(t.fx) < 0.75) continue;
      const c = Math.cos(t.tilt), s = Math.sin(t.tilt), a = t.a, h = t.h;
      const X = (u, w) => t.x + u * a * c - w * h * s, Y = (u, w) => t.y + u * a * s + w * h * c;
      const sc = t._sc, sh2 = t._sh2;
      const sn = 0.35 + 0.75 * t.sh;
      ctx.fillStyle = rgb(sc);
      ctx.beginPath();
      ctx.moveTo(X(-0.8, -0.06), Y(-0.8, -0.06));
      ctx.quadraticCurveTo(X(-0.1, -1.25 - 0.45 * sn), Y(-0.1, -1.25 - 0.45 * sn), X(0.8, -0.06), Y(0.8, -0.06));
      ctx.quadraticCurveTo(X(0.1, -0.8), Y(0.1, -0.8), X(-0.8, -0.06), Y(-0.8, -0.06));
      ctx.fill();
      ctx.fillStyle = rgb(sh2);
      ctx.beginPath();
      ctx.moveTo(X(-0.62, -0.2), Y(-0.62, -0.2));
      ctx.quadraticCurveTo(X(-0.16, -1.22 - 0.45 * sn), Y(-0.16, -1.22 - 0.45 * sn), X(0.5, -0.28), Y(0.5, -0.28));
      ctx.quadraticCurveTo(X(-0.1, -1.0 - 0.2 * sn), Y(-0.1, -1.0 - 0.2 * sn), X(-0.62, -0.2), Y(-0.62, -0.2));
      ctx.fill();
    }
  }

  // ---------------- 白樺 ----------------
  function paintBirch(ctx, o, lit) {
    const T = o.tint;
    ctx.lineCap = 'round';
    for (let pass = 3; pass >= 0; pass--) {
      for (const s of o.segs) {
        if (s.lvl !== pass) continue;
        let c;
        if (lit) c = pass === 0 ? mixc([120, 112, 108], T, 0.42) : pass === 1 ? mixc([84, 74, 66], T, 0.36) : mixc([40, 32, 28], T, 0.2);
        else c = pass === 0 ? [64, 75, 104] : pass === 1 ? [44, 53, 78] : [20, 25, 38];
        ctx.strokeStyle = rgb(c);
        ctx.lineWidth = Math.max(0.7, (s.w0 + s.w1) / 2);
        ctx.beginPath(); ctx.moveTo(s.x0, s.y0); ctx.lineTo(s.x1, s.y1); ctx.stroke();
      }
    }
    // 樹皮の模様
    const trunk = o.segs.filter((s) => s.lvl === 0);
    ctx.strokeStyle = lit ? 'rgba(30,18,10,0.6)' : 'rgba(6,8,14,0.75)';
    for (const m of o.marks) {
      const s = trunk[Math.min(trunk.length - 1, (m.t * trunk.length) | 0)];
      const w = (s.w0 + s.w1) / 2;
      ctx.lineWidth = Math.max(0.6, w * 0.16);
      const xx = s.x0 + (m.s - 0.5) * w * 0.5, yy = s.y0 - m.s * 4;
      ctx.beginPath(); ctx.moveTo(xx - w * 0.3, yy); ctx.lineTo(xx + w * 0.22, yy + 0.6); ctx.stroke();
    }
  }

  // ---------------- 低木 ----------------
  function paintShrub(ctx, o, lit) {
    const T = o.tint;
    ctx.fillStyle = lit ? rgb([10 + T[0] * 0.07, 22 + T[1] * 0.07, 16 + T[2] * 0.07]) : '#050a0f';
    ctx.beginPath();
    for (const l of o.lumps) { ctx.moveTo(l.x + l.r, l.y); ctx.arc(l.x, l.y, l.r, 0, TAU); }
    ctx.rect(o.x - o.W * 0.92, o.y - o.H * 0.45, o.W * 1.84, o.H * 0.5);
    ctx.fill();
    for (const l of o.lumps) {
      const k = lit ? 1 : 0.75 + 0.3 * (1 - (l.x - o.x + o.W) / (2 * o.W));
      ctx.fillStyle = lit ? rgb([50 + T[0] * 0.36, 54 + T[1] * 0.36, 64 + T[2] * 0.36]) : rgb([40 * k, 53 * k, 86 * k]);
      ctx.beginPath(); ctx.ellipse(l.x, l.y - l.r * 0.5, l.r * 0.8, l.r * 0.5, 0, 0, TAU); ctx.fill();
    }
  }

  // ---------------- サンタの家 ----------------
  function paintHouse(ctx, o, lit) {
    const g = o.g, cx = o.x, by = o.y, W2 = 118;
    // 煙突
    const chx = cx + 48, chTop = g.peakY + 6;
    ctx.fillStyle = lit ? '#5a3524' : '#0b0b10';
    ctx.fillRect(chx, chTop, 26, 70);
    ctx.fillStyle = lit ? '#3d2418' : '#07070b';
    ctx.fillRect(chx + 17, chTop, 9, 70);
    ctx.fillStyle = lit ? '#c9cee0' : '#465a88';
    ctx.beginPath(); ctx.ellipse(chx + 13, chTop, 16.5, 6, 0, 0, TAU); ctx.fill();
    // 壁
    let wg = ctx.createLinearGradient(0, g.peakY, 0, by);
    if (lit) { wg.addColorStop(0, '#6e4627'); wg.addColorStop(0.55, '#70431f'); wg.addColorStop(1, '#3c2413'); }
    else { wg.addColorStop(0, '#0e0d13'); wg.addColorStop(1, '#09090d'); }
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(g.x0, by); ctx.lineTo(g.x0, g.wallTop); ctx.lineTo(cx, g.peakY + 12); ctx.lineTo(g.x1, g.wallTop); ctx.lineTo(g.x1, by);
    ctx.fill();
    // 丸太の継ぎ目
    for (let y = g.wallTop + 6; y < by; y += 9.6) {
      ctx.fillStyle = lit ? 'rgba(24,10,2,0.5)' : 'rgba(0,0,0,0.55)';
      ctx.fillRect(g.x0, y, W2 * 2, 1.7);
      ctx.fillStyle = lit ? 'rgba(255,200,140,0.12)' : 'rgba(130,150,210,0.05)';
      ctx.fillRect(g.x0, y + 1.7, W2 * 2, 1.4);
    }
    // 妻壁の板目
    ctx.strokeStyle = lit ? 'rgba(24,10,2,0.4)' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.2;
    for (let x = g.x0 + 12; x < g.x1; x += 11.5) {
      const yt = g.peakY + 14 + (Math.abs(x - cx) / W2) * (g.wallTop - g.peakY - 12);
      if (yt >= g.wallTop - 2) continue;
      ctx.beginPath(); ctx.moveTo(x, yt); ctx.lineTo(x, g.wallTop); ctx.stroke();
    }
    ctx.fillStyle = lit ? '#2f1c10' : '#050508';
    ctx.fillRect(g.x0, g.wallTop - 2, W2 * 2, 4.5);
    // 窓
    function glass(x, y, w, h) {
      if (lit) {
        const q = ctx.createRadialGradient(x + w / 2, y + h * 0.55, 1, x + w / 2, y + h * 0.55, w * 0.85);
        q.addColorStop(0, '#fff6d2'); q.addColorStop(0.55, '#ffcf78'); q.addColorStop(1, '#ee9638');
        ctx.fillStyle = q;
      } else {
        const q = ctx.createLinearGradient(x, y, x + w, y + h);
        q.addColorStop(0, '#182342'); q.addColorStop(0.5, '#0a1022'); q.addColorStop(1, '#070a14');
        ctx.fillStyle = q;
      }
    }
    for (const w of g.win) {
      ctx.fillStyle = lit ? '#2a180c' : '#040406';
      ctx.fillRect(w.x - 3.5, w.y - 3.5, w.w + 7, w.h + 7);
      glass(w.x, w.y, w.w, w.h);
      ctx.fillRect(w.x, w.y, w.w, w.h);
      if (lit) { // カーテン
        ctx.fillStyle = 'rgba(170,60,30,0.42)';
        ctx.beginPath(); ctx.moveTo(w.x, w.y); ctx.lineTo(w.x + w.w * 0.42, w.y); ctx.quadraticCurveTo(w.x + w.w * 0.3, w.y + w.h * 0.5, w.x, w.y + w.h * 0.72); ctx.fill();
        ctx.beginPath(); ctx.moveTo(w.x + w.w, w.y); ctx.lineTo(w.x + w.w * 0.58, w.y); ctx.quadraticCurveTo(w.x + w.w * 0.7, w.y + w.h * 0.5, w.x + w.w, w.y + w.h * 0.72); ctx.fill();
      }
      ctx.fillStyle = lit ? '#4a2a12' : '#040406';
      ctx.fillRect(w.x + w.w / 2 - 1.2, w.y, 2.4, w.h);
      ctx.fillRect(w.x, w.y + w.h / 2 - 1.2, w.w, 2.4);
      // 窓台の雪
      ctx.fillStyle = lit ? '#d9d2d2' : '#44578a';
      ctx.beginPath(); ctx.ellipse(w.x + w.w / 2, w.y + w.h + 3.5, w.w / 2 + 5, 3.6, 0, 0, TAU); ctx.fill();
    }
    // 屋根裏の丸窓
    const at = g.attic;
    ctx.fillStyle = lit ? '#2a180c' : '#040406';
    ctx.beginPath(); ctx.arc(at.x, at.y, at.r + 3, 0, TAU); ctx.fill();
    glass(at.x - at.r, at.y - at.r, at.r * 2, at.r * 2);
    ctx.beginPath(); ctx.arc(at.x, at.y, at.r, 0, TAU); ctx.fill();
    // ドア
    const d = g.door;
    ctx.fillStyle = lit ? '#2a180c' : '#040406';
    ctx.beginPath();
    ctx.moveTo(d.x - 3, by); ctx.lineTo(d.x - 3, by - d.h + 12); ctx.arc(d.x + d.w / 2, by - d.h + 12, d.w / 2 + 3, Math.PI, 0); ctx.lineTo(d.x + d.w + 3, by); ctx.fill();
    ctx.fillStyle = lit ? '#8e2f22' : '#0c0a0e';
    ctx.beginPath();
    ctx.moveTo(d.x, by); ctx.lineTo(d.x, by - d.h + 12); ctx.arc(d.x + d.w / 2, by - d.h + 12, d.w / 2, Math.PI, 0); ctx.lineTo(d.x + d.w, by); ctx.fill();
    ctx.fillStyle = lit ? '#1f5a2c' : '#070c0a';
    ctx.beginPath(); ctx.arc(d.x + d.w / 2, by - d.h * 0.62, 8.5, 0, TAU); ctx.arc(d.x + d.w / 2, by - d.h * 0.62, 4.5, 0, TAU, true); ctx.fill();
    ctx.fillStyle = lit ? '#ffd27a' : '#16161c';
    ctx.beginPath(); ctx.arc(d.x + d.w - 6, by - d.h * 0.4, 1.8, 0, TAU); ctx.fill();
    // 屋根の雪
    const eL = g.eaveL, eR = g.eaveR, pk = [cx, g.peakY];
    ctx.fillStyle = lit ? '#2a180c' : '#040406';
    ctx.beginPath();
    ctx.moveTo(eL[0] - 2, eL[1] + 6); ctx.lineTo(pk[0], pk[1] + 14); ctx.lineTo(eR[0] + 2, eR[1] + 6); ctx.lineTo(eR[0] + 2, eR[1] - 2); ctx.lineTo(pk[0], pk[1] + 2); ctx.lineTo(eL[0] - 2, eL[1] - 2);
    ctx.fill();
    function slope(e, colTop, colEdge, sgn) {
      const q = ctx.createLinearGradient(pk[0], pk[1], e[0], e[1]);
      q.addColorStop(0, colTop); q.addColorStop(1, colEdge);
      ctx.fillStyle = q;
      ctx.beginPath();
      ctx.moveTo(pk[0], pk[1] + 4);
      ctx.lineTo(pk[0], pk[1] - 15);
      ctx.quadraticCurveTo(pk[0] + sgn * 20, pk[1] - 10, pk[0] + sgn * 40, pk[1] + 22);
      const mx = (pk[0] + e[0]) / 2, my = (pk[1] + e[1]) / 2;
      ctx.quadraticCurveTo(mx + sgn * 6, my - 22, e[0] + sgn * 5, e[1] - 16);
      ctx.quadraticCurveTo(e[0] + sgn * 16, e[1] - 8, e[0] + sgn * 8, e[1] + 4);
      ctx.quadraticCurveTo(e[0] - sgn * 2, e[1] + 6, e[0] - sgn * 6, e[1] + 1);
      ctx.fill();
    }
    if (lit) { slope(eL, '#b7bcd2', '#d8cfd2', -1); slope(eR, '#a9aecb', '#d2c8cf', 1); }
    else { slope(eL, '#5d79b6', '#48609a', -1); slope(eR, '#3a4b7c', '#2c3a62', 1); }
  }

  // ---------------- ウッドランタンのトンネル ----------------
  function paintLantern(ctx, l, lit) {
    const w = 0.37 * l.s, h = 0.47 * l.s, x = l.x - w / 2, y = l.y - h / 2;
    ctx.strokeStyle = lit ? 'rgba(60,34,14,0.9)' : 'rgba(5,5,9,0.9)';
    ctx.lineWidth = Math.max(0.6, 0.012 * l.s);
    ctx.beginPath(); ctx.moveTo(l.x, y); ctx.lineTo(l.x, y - 0.1 * l.s); ctx.stroke();
    if (lit) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#b0480c'); g.addColorStop(0.22, '#f98f26'); g.addColorStop(0.5, '#ffe8ae'); g.addColorStop(0.78, '#f98f26'); g.addColorStop(1, '#b0480c');
      ctx.fillStyle = g;
    } else {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#4a5674'); g.addColorStop(0.5, '#323b54'); g.addColorStop(1, '#1e2436');
      ctx.fillStyle = g;
    }
    const rr = w * 0.2;
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr); ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.fill();
    if (lit) {
      const g2 = ctx.createLinearGradient(0, y, 0, y + h);
      g2.addColorStop(0, 'rgba(120,40,0,0.5)'); g2.addColorStop(0.3, 'rgba(120,40,0,0)'); g2.addColorStop(0.7, 'rgba(120,40,0,0)'); g2.addColorStop(1, 'rgba(120,40,0,0.55)');
      ctx.fillStyle = g2; ctx.fillRect(x, y, w, h);
    }
    // 経木のすじ
    ctx.fillStyle = lit ? 'rgba(120,44,0,0.36)' : 'rgba(0,0,0,0.3)';
    for (let i = 1; i < 5; i++) ctx.fillRect(x + (w * i) / 5 - 0.4, y + h * 0.06, Math.max(0.6, w * 0.035), h * 0.88);
    ctx.fillStyle = lit ? '#43220c' : '#090a10';
    ctx.fillRect(x - w * 0.03, y - h * 0.02, w * 1.06, h * 0.1);
    ctx.fillRect(x - w * 0.03, y + h * 0.92, w * 1.06, h * 0.1);
    if (!lit) { // 上に積もった雪
      ctx.fillStyle = '#42558a';
      ctx.beginPath(); ctx.ellipse(l.x, y - h * 0.02, w * 0.5, h * 0.09, 0, Math.PI, TAU); ctx.fill();
    } else {
      ctx.fillStyle = '#e6d4c4';
      ctx.beginPath(); ctx.ellipse(l.x, y - h * 0.02, w * 0.5, h * 0.09, 0, Math.PI, TAU); ctx.fill();
    }
  }
  function paintTunnel(ctx, o, lit) {
    const items = [];
    o.arches.forEach((a, i) => items.push({ s: a.s, t: 0, a: a, i: i }));
    o.beams.forEach((b) => items.push({ s: b.s - 0.01, t: 1, b: b }));
    o.lanterns.forEach((l) => items.push({ s: l.s + 0.02, t: 2, l: l }));
    items.sort((p, q) => p.s - q.s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const it of items) {
      if (it.t === 0) {
        const a = it.a, p = a.pts;
        ctx.strokeStyle = lit ? '#7b4a1f' : '#0c0b10';
        ctx.lineWidth = Math.max(1.6, 0.16 * a.s);
        ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
        for (let k = 1; k < p.length; k++) ctx.lineTo(p[k][0], p[k][1]);
        ctx.stroke();
        if (lit) { // 内側の明るい面
          ctx.strokeStyle = 'rgba(255,190,110,0.5)';
          ctx.lineWidth = Math.max(0.8, 0.05 * a.s);
          ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
          for (let k = 1; k < p.length; k++) ctx.lineTo(p[k][0], p[k][1]);
          ctx.stroke();
        }
        // アーチ上の雪
        ctx.strokeStyle = lit ? '#e2d6d2' : '#44578a';
        ctx.lineWidth = Math.max(1, 0.085 * a.s);
        const off = 0.1 * a.s;
        ctx.beginPath();
        for (let k = 4; k <= 14; k++) { if (k === 4) ctx.moveTo(p[k][0], p[k][1] - off); else ctx.lineTo(p[k][0], p[k][1] - off); }
        ctx.stroke();
      } else if (it.t === 1) {
        const b = it.b;
        ctx.strokeStyle = lit ? '#6a3f1a' : '#0b0a0f';
        ctx.lineWidth = Math.max(1.2, 0.1 * b.s);
        ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
      } else paintLantern(ctx, it.l, lit);
    }
  }

  // ---------------- トナカイ ----------------
  function paintDeer(ctx, o, lit) {
    ctx.strokeStyle = lit ? rgb(mixc([70, 60, 50], o.tint, 0.4)) : 'rgba(58,66,90,0.95)';
    ctx.lineWidth = Math.max(1.1, o.H * 0.011); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const ln of o.lines) {
      ctx.beginPath(); ctx.moveTo(ln[0][0], ln[0][1]);
      for (let i = 1; i < ln.length; i++) ctx.lineTo(ln[i][0], ln[i][1]);
      ctx.stroke();
    }
    ctx.fillStyle = lit ? '#ff6a5a' : '#2a2030';
    ctx.beginPath(); ctx.arc(o.nose.x, o.nose.y, o.nose.d * 0.11, 0, TAU); ctx.fill();
  }

  // ---------------- 星と頭上のストリング ----------------
  function starPath(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.44 : r;
      if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  G.starPath = starPath;
  G.paintSkyL = function (ctx, v, lit, cam) { paintSky(ctx, v, lit, cam); };
  function paintStar(ctx, S, lit) {
    const s = S.star;
    ctx.fillStyle = lit ? '#fff3c4' : '#3e4762';
    starPath(ctx, s.x, s.y, s.r); ctx.fill();
    ctx.fillStyle = lit ? '#ffffff' : '#56628a';
    starPath(ctx, s.x - 1, s.y - 1, s.r * 0.55); ctx.fill();
  }
  function paintCanopy(ctx, S, lit) {
    ctx.lineCap = 'round';
    for (const line of S.canopy.strings) {
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i], b = line[i + 1];
        if (a[1] < -200 && b[1] < -200) continue;
        ctx.strokeStyle = lit ? 'rgba(70,52,34,0.75)' : 'rgba(3,4,10,0.8)';
        ctx.lineWidth = Math.max(0.5, 0.012 * a[2]);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }
  }

  // ---------------- 電球 ----------------
  function stampObj(ctx, o) { // 局所座標。加算合成で呼ぶ
    const bl = o.lb;
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      const spr = b.k === 1 ? G.bokeh(b.c) : b.k === 2 ? G.soft(b.c) : G.glow(b.c);
      ctx.globalAlpha = b.b;
      ctx.drawImage(spr, b.x - b.d / 2, b.y - b.d / 2, b.d, b.d);
      if (b.k === 3) {
        const D = o.prop ? b.d * 2.6 : 200;
        ctx.globalAlpha = 0.95;
        ctx.drawImage(G.spike('warm'), b.x - D / 2, b.y - D / 2, D, D);
      }
    }
    if (o.kind === 'house') { // 家の窓あかり
      ctx.globalAlpha = 0.55;
      for (const w of o.g.win) ctx.drawImage(G.soft('amber'), w.x + w.w / 2 - 50, w.y + w.h / 2 - 46, 100, 92);
    }
    if (o.kind === 'castle') { // 城の窓と門のあかり
      const m = o.u;
      ctx.globalAlpha = 0.5;
      for (const w of o.g.wins) ctx.drawImage(G.soft('amber'), (w.x - 1.2) * m, -(w.y + w.h * 0.5 + 1.2) * m, 2.4 * m, 2.4 * m);
      ctx.globalAlpha = 0.7;
      ctx.drawImage(G.soft('warm'), -5 * m, -6.5 * m, 10 * m, 8 * m);
    }
    ctx.globalAlpha = 1;
  }
  G.stampObj = stampObj;
  function dotsObj(ctx, o) { // 消えている電球
    const bl = o.lb;
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      if (b.k !== 0) continue;
      const s = Math.max(1, b.d * 0.085);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(170,190,235,0.36)' : 'rgba(110,125,165,0.24)';
      ctx.fillRect(b.x - s / 2, b.y - s / 2, s, s);
    }
  }

  // にじみ（多段階の縮小→拡大でぼかす）
  function buildBloom(src) {
    const w0 = src.width, h0 = src.height;
    const lv = [];
    let prev = src, w = w0, h = h0;
    for (let i = 0; i < 6; i++) {
      w = Math.max(2, Math.round(w / 2)); h = Math.max(2, Math.round(h / 2));
      const c = G.mk(w, h), x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(prev, 0, 0, w, h);
      lv.push(c); prev = c;
    }
    // 小さい方から順に重ねて拡大していく
    const out = G.mk(lv[1].width, lv[1].height), ox = out.getContext('2d');
    const wts = [0, 0.0, 0.42, 0.5, 0.6, 0.75];
    let cur = lv[5];
    for (let i = 4; i >= 1; i--) {
      const c = G.mk(lv[i].width, lv[i].height), x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.globalCompositeOperation = 'lighter';
      x.globalAlpha = wts[i + 1] > 0 ? 1 : 1;
      x.drawImage(cur, 0, 0, c.width, c.height);
      x.globalAlpha = wts[i];
      if (wts[i] > 0) x.drawImage(lv[i], 0, 0);
      cur = c;
    }
    ox.drawImage(cur, 0, 0);
    return out;
  }

  function vignette(ctx, v, k) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cx = v.W / 2, cy = v.H * 0.52, R = Math.hypot(v.W, v.H) / 2;
    const g = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.02);
    g.addColorStop(0, 'rgba(0,0,6,0)'); g.addColorStop(1, 'rgba(0,0,6,' + k + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, v.W, v.H);
  }
  function grain(ctx, v, a, groundOnly) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = a;
    ctx.fillStyle = ctx.createPattern(G.noiseTile(11, 0, 26), 'repeat');
    const y0 = groundOnly ? v.oy + 600 * v.S : 0;
    ctx.fillRect(0, y0, v.W, v.H - y0);
    ctx.globalAlpha = 1;
  }
  function letterbox(ctx, v) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#020309';
    if (v.oy > 0) { ctx.fillRect(0, 0, v.W, v.oy); ctx.fillRect(0, v.oy + 1000 * v.S, v.W, v.H); }
  }

  // ---------------- 看板の座標変換 ----------------
  // カメラ cam から見た o の根もとの画面位置 (x, y) と、局所座標→画面の倍率 k
  G.objT = function (o, cam) {
    const yaw = cam.yaw || 0, f = cam.f || G.F;
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    const dx = o.X - cam.x, dz = o.Z - cam.z;
    const d = dx * sn + dz * cs;
    if (d < 0.25) return null;
    return { x: (f * (dx * cs - dz * sn)) / d, y: HZ + (f * cam.h) / d, k: f / d / o.u, d: d };
  };
  function applyT(ctx, v, o, T) {
    const sc = v.S * T.k;
    ctx.setTransform(sc, 0, 0, sc, v.ox + v.S * (T.x - T.k * o.ax), v.oy + v.S * (T.y - T.k * o.ay));
  }
  G.applyT = applyT;
  // 局所座標で本体を描く（種類ごとの振り分け）
  function paintLocal(ctx, o, lit, S) {
    if (o.prop) G.paintProp(ctx, o, lit);
    else if (o.kind === 'conifer') { paintConifer(ctx, o, lit); if (o.main) paintStar(ctx, S, lit); }
    else if (o.kind === 'birch') paintBirch(ctx, o, lit);
    else if (o.kind === 'shrub') paintShrub(ctx, o, lit);
    else if (o.kind === 'house') paintHouse(ctx, o, lit);
    else if (o.kind === 'tunnel') paintTunnel(ctx, o, lit);
    else if (o.kind === 'deer') paintDeer(ctx, o, lit);
  }
  G.paintLocal = paintLocal;
  // カメラから見えるものを奥→手前の順に
  function visible(v, S, cam) {
    const out = [];
    for (const o of S.objs) {
      if (o.kind === 'canopy' || o.kind === 'rope') continue;
      const T = G.objT(o, cam);
      if (!T || T.k > 30) continue;
      const bb = o.bb;
      const sx0 = T.x + T.k * (bb[0] - o.ax), sx1 = T.x + T.k * (bb[2] - o.ax);
      const sy0 = T.y + T.k * (bb[1] - o.ay), sy1 = T.y + T.k * (bb[3] - o.ay);
      if (sx1 < v.x0 - 20 || sx0 > v.x1 + 20 || sy1 < -40 || sy0 > 1040) continue;
      out.push({ o: o, T: T });
    }
    out.sort((p, q) => q.T.d - p.T.d);
    return out;
  }
  G.visibleObjs = visible;

  // 空中のストリングライト（世界座標の線を投影）
  function paintCanopyCam(ctx, S, cam, lit) {
    const yaw = cam.yaw || 0, f = cam.f || G.F, sn = Math.sin(yaw), cs = Math.cos(yaw);
    ctx.lineCap = 'round';
    ctx.strokeStyle = lit ? 'rgba(70,52,34,0.75)' : 'rgba(3,4,10,0.8)';
    for (const line of S.canopy.wstrings) {
      let prev = null;
      for (const q of line) {
        const dx = q[0] - cam.x, dz = q[2] - cam.z, d = dx * sn + dz * cs;
        const p = d > 0.5 ? [(f * (dx * cs - dz * sn)) / d, HZ + (f * (cam.h - q[1])) / d, f / d] : null;
        if (p && prev) { ctx.lineWidth = Math.max(0.4, 0.012 * p[2]); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); }
        prev = p;
      }
    }
  }
  function stampCanopyCam(ctx, S, cam, step) {
    const yaw = cam.yaw || 0, f = cam.f || G.F, sn = Math.sin(yaw), cs = Math.cos(yaw);
    const wb = S.canopy.wb;
    for (let i = 0; i < wb.length; i += step || 1) {
      const q = wb[i], dx = q.X - cam.x, dz = q.Z - cam.z, d = dx * sn + dz * cs;
      if (d < 0.6) continue;
      const x = (f * (dx * cs - dz * sn)) / d, y = HZ + (f * (cam.h - q.Y)) / d, D = Math.max(1.6, (q.dm * f) / d);
      ctx.globalAlpha = q.b;
      ctx.drawImage(G.glow(q.c), x - D / 2, y - D / 2, D, D);
    }
    ctx.globalAlpha = 1;
  }
  function stampRopesCam(ctx, S, cam, step, alpha) {
    const yaw = cam.yaw || 0, f = cam.f || G.F, sn = Math.sin(yaw), cs = Math.cos(yaw);
    for (const line of S.ropes) {
      for (let i = 0; i < line.length; i += step || 1) {
        const q = line[i], dx = q.X - cam.x, dz = q.Z - cam.z, d = dx * sn + dz * cs;
        if (d < 1) continue;
        const x = (f * (dx * cs - dz * sn)) / d, y = HZ + (f * (cam.h - q.Y)) / d, D = Math.max(2, (0.26 * f) / d);
        ctx.globalAlpha = q.b * (alpha === undefined ? 1 : alpha);
        ctx.drawImage(G.glow(i % 4 === 0 ? 'warm' : 'gold'), x - D / 2, y - D / 2, D, D);
      }
    }
    ctx.globalAlpha = 1;
  }
  G.paintCanopyCam = paintCanopyCam; G.stampCanopyCam = stampCanopyCam; G.stampRopesCam = stampRopesCam;

  // 電球だけの層: 奥から順に、手前のものの本体で後ろの電球を隠しながら重ねる
  // slice > 0 のときは、およそ slice ミリ秒ごとに yield する（描く順番と結果は同じ）
  function* bulbSteps(v, S, list, cam, ropes, canopy, slice) {
    const c = G.mk(v.W, v.H), x = c.getContext('2d');
    if (ropes) { setT(x, v); x.globalCompositeOperation = 'lighter'; stampRopesCam(x, S, cam, 1); }
    let t0 = performance.now();
    for (const it of list) {
      applyT(x, v, it.o, it.T);
      x.globalCompositeOperation = 'destination-out';
      paintLocal(x, it.o, true, S);
      x.globalCompositeOperation = 'lighter';
      stampObj(x, it.o);
      if (slice > 0 && performance.now() - t0 > slice) { yield; t0 = performance.now(); }
    }
    if (canopy) { setT(x, v); x.globalCompositeOperation = 'lighter'; stampCanopyCam(x, S, cam, 1); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    return c;
  }
  function bulbLayer(v, S, list, cam, ropes, canopy) {
    const it = bulbSteps(v, S, list, cam, ropes, canopy, 0);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }

  function glintsFor(v, S, cam) {
    const r = G.rng(31337), out = [0, 0, 0], list = [];
    const yaw = cam.yaw || 0, f = cam.f || G.F, sn = Math.sin(yaw), cs = Math.cos(yaw);
    for (let i = 0; i < 2600 && list.length < 520; i++) {
      const x = v.x0 + r() * v.VW, y = 640 + Math.pow(r(), 0.7) * 360;
      const d = (f * cam.h) / (y - HZ), l = (x * d) / f;
      const X = cam.x + l * cs + d * sn, Z = cam.z - l * sn + d * cs;
      lightAt(S, X, 0, Z, 0, 1, 0, out);
      const e = out[0] + out[1] + out[2];
      if (e < 0.22) continue;
      const m = Math.max(out[0], out[1], out[2]);
      list.push({ x: x, y: y, c: [140 + (115 * out[0]) / m, 140 + (115 * out[1]) / m, 140 + (115 * out[2]) / m], e: Math.min(1, e), s: (y - HZ) / 300 });
    }
    return list;
  }

  // 広場（カメラ A）の画面で、手前の木や家に隠れているか
  function occludedA(S, x, y, Z, k) {
    for (const o of S.touch) {
      if (o.Z >= Z - 0.6) continue;
      if (o.kind === 'conifer') {
        const vv = (o.y - y) / o.H;
        if (vv < -0.02 || vv > 1) continue;
        if (Math.abs(x - o.x) < o.W * Math.pow(1 - G.clamp(vv, 0, 1), 0.86) * (k || 1)) return true;
      } else if (o.kind === 'house') {
        if (y > o.g.peakY && y < o.y + 4 && Math.abs(x - o.x) < o.W) return true;
      }
    }
    return false;
  }
  G.occludedA = occludedA;

  // ---------------- 最初の広場（カメラ A）のレイヤー ----------------
  G.buildLayers = function (v, S) {
    const W = v.W, H = v.H;
    const L = {};
    const cam = G.camA;
    const list = visible(v, S, cam);
    // 奥の舞台（城・並木の奥など）の電球のうち、メインツリーなどの陰に完全に隠れるものは
    // 広場の絵には押さない（どうせ手前の木で消されるので、作る時間だけの節約）
    const swaps = [];
    for (const it of list) {
      const o = it.o;
      if (!o.deep || !o.bulbs.length) continue;
      const keep = [];
      for (let i = 0; i < o.bulbs.length; i++) {
        const b = o.bulbs[i], r = b.d * 0.6;
        if (!(occludedA(S, b.x - r, b.y - r, o.Z, 0.8) && occludedA(S, b.x + r, b.y - r, o.Z, 0.8) && occludedA(S, b.x - r, b.y + r, o.Z, 0.8) && occludedA(S, b.x + r, b.y + r, o.Z, 0.8))) keep.push(o.lb[i]);
      }
      swaps.push([o, o.lb]); o.lb = keep;
    }
    L.list = list;
    const gDark = groundCanvas(v, S, cam, false, v.x0, v.x1);
    const gLit = groundCanvas(v, S, cam, true, v.x0, v.x1);
    // 消灯
    L.dark = G.mk(W, H);
    let c = L.dark.getContext('2d', { alpha: false });
    setT(c, v);
    paintSky(c, v, false); paintHills(c, v, false); drawGround(c, gDark);
    grain(c, v, 0.5, true); setT(c, v);
    paintCables(c, S, false);
    for (const it of list) { applyT(c, v, it.o, it.T); paintLocal(c, it.o, false, S); dotsObj(c, it.o); }
    setT(c, v); paintCanopy(c, S, false); dotsObj(c, S.canopy);
    grain(c, v, 0.22, false); vignette(c, v, 0.5); letterbox(c, v);

    // 電球だけ
    L.bulbs = bulbLayer(v, S, list, cam, true, false);
    c = L.bulbs.getContext('2d');
    setT(c, v); c.globalCompositeOperation = 'lighter'; stampObj(c, S.canopy); c.globalCompositeOperation = 'source-over';
    letterbox2(c, v);
    L.bloom = buildBloom(L.bulbs);

    // 点灯した前景（空を除く）
    L.fg = G.mk(W, H);
    c = L.fg.getContext('2d');
    setT(c, v);
    paintHills(c, v, true); drawGround(c, gLit);
    grain(c, v, 0.6, true); setT(c, v);
    c.globalCompositeOperation = 'lighter';
    for (const it of list) { applyT(c, v, it.o, it.T); streaksObj(c, it.o); }
    c.globalCompositeOperation = 'source-over';
    setT(c, v); paintCables(c, S, true);
    for (const it of list) { applyT(c, v, it.o, it.T); paintLocal(c, it.o, true, S); }

    // 点灯
    L.lit = G.mk(W, H);
    c = L.lit.getContext('2d', { alpha: false });
    setT(c, v);
    paintSky(c, v, true);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(L.fg, 0, 0);
    setT(c, v); paintCanopy(c, S, true);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.globalAlpha = 0.9; c.drawImage(L.bloom, 0, 0, W, H);
    c.globalAlpha = 1; c.drawImage(L.bulbs, 0, 0);
    c.globalCompositeOperation = 'source-over';
    grain(c, v, 0.2, false); vignette(c, v, 0.42); letterbox(c, v);

    // 前景マスクに点灯後の絵を写す（花火を木々の後ろに描くため）
    c = L.fg.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.drawImage(L.lit, 0, 0);
    c.globalCompositeOperation = 'source-over';

    // 視点が動くとき用: 左右に広く、粗めに計算してケーブルを焼き込んだ地面
    const gw = groundCanvas(v, S, cam, true, v.x0 - v.VW * 0.6, v.x1 + v.VW * 0.6, 5);
    const gx = gw.c.getContext('2d');
    gx.setTransform(1 / gw.step, 0, 0, 1 / gw.step, -gw.gx0 / gw.step, -gw.gy0 / gw.step);
    paintCables(gx, S, true);
    gx.setTransform(1, 0, 0, 1, 0, 0);
    L.gMove = gw;

    for (const sw of swaps) sw[0].lb = sw[1];
    // 雪面のきらめき候補
    L.glints = glintsFor(v, S, cam);
    return L;
  };

  // ---------------- ほかの視点の点灯レイヤー（城の前・虹のトンネル・反対側の全景） ----------------
  // 行き先の静止画を数段に分けて作る（1段ごとに yield。広場が止まって見えないよう 1フレームに1段ずつ進められる）
  G.buildViewSteps = function* (v, S, cam) {
    const W = v.W, H = v.H;
    const list = visible(v, S, cam);
    const g = groundCanvas(v, S, cam, true, v.x0, v.x1);
    const V = { cam: cam, list: list };
    yield;
    // 前景
    const fg = G.mk(W, H);
    let c = fg.getContext('2d');
    setT(c, v);
    paintHills(c, v, true, cam); drawGround(c, g);
    grain(c, v, 0.6, true); setT(c, v);
    c.globalCompositeOperation = 'lighter';
    for (const it of list) { applyT(c, v, it.o, it.T); streaksObj(c, it.o); }
    c.globalCompositeOperation = 'source-over';
    for (const it of list) { applyT(c, v, it.o, it.T); paintLocal(c, it.o, true, S); }
    yield;
    // 電球
    const bulbs = yield* bulbSteps(v, S, list, cam, true, true, 35);
    letterbox2(bulbs.getContext('2d'), v);
    yield;
    const bloom = buildBloom(bulbs);
    // まとめる
    V.lit = G.mk(W, H);
    c = V.lit.getContext('2d', { alpha: false });
    setT(c, v);
    paintSky(c, v, true, cam);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fg, 0, 0);
    setT(c, v); paintCanopyCam(c, S, cam, true);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.globalAlpha = 0.9; c.drawImage(bloom, 0, 0, W, H);
    c.globalAlpha = 1; c.drawImage(bulbs, 0, 0);
    c.globalCompositeOperation = 'source-over';
    grain(c, v, 0.2, false); vignette(c, v, 0.42); letterbox(c, v);
    V.bloom = bloom;
    // 地面（視点移動の行き先側として使う）
    V.ground = g;
    // 作業用キャンバスはすぐ手放す（iPad のキャンバスメモリ節約）
    fg.width = fg.height = 1; bulbs.width = bulbs.height = 1;
    yield;
    // この視点でさわれるもの（画面座標の電球を持たせる）
    V.objs = [];
    V.twinklers = [];
    const tr = G.rng(4321);
    for (const it of list) {
      const o = it.o, T = it.T;
      if (!o.lb.length || o.kind === 'lamp') continue;
      const k = T.k;
      const bulbs2 = o.lb.map((b) => ({ x: T.x + k * (b.x - o.ax), y: T.y + k * (b.y - o.ay), d: b.d * k, c: b.c, b: b.b, k: b.k }));
      const bb = o.bb;
      const vo = { kind: o.kind, ref: o, x: T.x, y: T.y, k: k, d: T.d, W: o.Wl * k, H: o.Hl * k, bulbs: bulbs2, note: o.note,
        box: [T.x + k * (bb[0] - o.ax), T.y + k * (bb[1] - o.ay), T.x + k * (bb[2] - o.ax), T.y + k * (bb[3] - o.ay)] };
      if (vo.box[2] - vo.box[0] < 6) continue;
      V.objs.push(vo);
      for (const b of bulbs2) if (b.k === 0 && b.x > v.x0 && b.x < v.x1 && tr() < 0.3) V.twinklers.push(b);
    }
    V.glints = glintsFor(v, S, cam);
    return V;
  };
  G.buildView = function (v, S, cam) {
    const it = G.buildViewSteps(v, S, cam);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  };
  function letterbox2(ctx, v) {
    if (v.oy <= 0) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, v.W, v.oy); ctx.clearRect(0, v.oy + 1000 * v.S, v.W, v.H);
  }
})();
