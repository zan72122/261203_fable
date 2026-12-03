/* ビル建設 — 地面・道路・仮囲い・まわりの建物・街路樹・街灯・車・現場事務所 */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, light = BL.light, sky = BL.sky;

  /* 敷地と道路の配置（メートル） */
  const SITE = BL.SITE = { x0: -25, x1: 25, z0: -20, z1: 17, gate0: -17, gate1: -3, fenceH: 3 };
  const ROAD = { z0: -34, z1: -23.5 }, WALK = { z0: -23.5, z1: SITE.z0 }, WALK2 = { z0: -37.5, z1: -34 };
  const SIDE = { x0: 25, x1: 32 }; /* 右の細い道 */

  const M = {
    city: BL.mat([150, 150, 146]),
    walk: BL.mat([188, 182, 170]),
    curb: BL.mat([206, 204, 198]),
    road: BL.mat([86, 88, 92]),
    lawn: BL.mat([104, 142, 78]),
    fence: BL.mat([236, 238, 236]),
    fenceBand: BL.mat([58, 120, 170]),
    office: BL.mat([226, 228, 224]),
    officeRoof: BL.mat([120, 130, 140]),
    stair: BL.mat([70, 120, 180]),
    pole: BL.mat([110, 114, 120]),
    toilet: BL.mat([90, 150, 200])
  };

  /* ---------- まわりの建物 ---------- */
  const NB = [
    { x0: -54, x1: -29, z0: -15, z1: 5, h: 21, type: 'apt', col: [214, 196, 168] },
    { x0: -52, x1: -30, z0: 12, z1: 34, h: 37, type: 'glass', col: [150, 166, 182] },
    { x0: -20, x1: 6, z0: 26, z1: 46, h: 28, type: 'white', col: [222, 222, 218] },
    { x0: 12, x1: 40, z0: 27, z1: 47, h: 17, type: 'brick', col: [170, 118, 92] },
    { x0: 36, x1: 56, z0: 4, z1: 22, h: 12, type: 'white', col: [208, 204, 194] },
    { x0: 50, x1: 70, z0: 30, z1: 50, h: 26, type: 'glass', col: [136, 150, 168] },
    { x0: -88, x1: -60, z0: -10, z1: 22, h: 30, type: 'white', col: [200, 200, 204] },
    { x0: -30, x1: -8, z0: 56, z1: 76, h: 44, type: 'glass', col: [144, 160, 178] },
    { x0: 80, x1: 100, z0: 40, z1: 64, h: 22, type: 'apt', col: [200, 186, 168] }
  ];
  function facadeTex(b, widthM, night, seed) {
    const ppm = 7, w = Math.round(widthM * ppm), h = Math.round(b.h * ppm);
    const c = U.canvas(w, h), x = c.getContext('2d'), r = U.rng(seed);
    const fh = b.type === 'apt' ? 3.0 : 3.6, nf = Math.floor(b.h / fh);
    const lit = (p) => r() < p;
    for (let f = 0; f < nf; f++) {
      const y1 = h - f * fh * ppm, y0 = y1 - fh * ppm;
      if (b.type === 'apt') {
        /* ベランダ：白い手すり壁と奥の暗いガラス */
        const n = Math.max(2, Math.round(widthM / 5));
        for (let i = 0; i < n; i++) {
          const x0 = i * w / n + 3, x1 = (i + 1) * w / n - 3;
          if (f > 0) {
            x.fillStyle = night ? (lit(0.45) ? 'rgba(255,200,120,0.95)' : 'rgba(20,24,40,0.9)') : 'rgba(60,70,84,0.75)';
            x.fillRect(x0 + 2, y0 + 3, x1 - x0 - 4, fh * ppm * 0.55);
          }
          x.fillStyle = night ? 'rgba(70,72,86,0.9)' : 'rgba(246,244,238,0.95)';
          x.fillRect(x0 - 2, y1 - fh * ppm * 0.42, x1 - x0 + 4, fh * ppm * 0.42 - 1);
          x.fillStyle = 'rgba(0,0,0,0.18)';
          x.fillRect(x0 - 2, y1 - fh * ppm * 0.42, x1 - x0 + 4, 1.5);
        }
      } else if (b.type === 'glass') {
        x.fillStyle = night ? 'rgba(18,24,40,0.92)' : 'rgba(70,96,124,0.8)';
        x.fillRect(0, y0 + 2, w, fh * ppm * 0.66);
        if (night) {
          for (let i = 0; i < w; i += 10) if (lit(0.5)) { x.fillStyle = lit(0.6) ? 'rgba(236,244,255,0.9)' : 'rgba(255,224,160,0.9)'; x.fillRect(i, y0 + 3, 10, fh * ppm * 0.6); }
        } else {
          x.fillStyle = 'rgba(190,210,230,0.25)'; x.fillRect(0, y0 + 2, w, fh * ppm * 0.2);
        }
        x.fillStyle = 'rgba(40,50,60,0.4)';
        for (let i = 0; i < w; i += 10) x.fillRect(i, y0 + 2, 1, fh * ppm * 0.66);
      } else {
        const n = Math.max(2, Math.round(widthM / 3.2));
        for (let i = 0; i < n; i++) {
          const x0 = i * w / n + 3, x1 = (i + 1) * w / n - 3;
          x.fillStyle = night ? (lit(0.35) ? 'rgba(255,226,170,0.95)' : 'rgba(22,26,40,0.9)') : (b.type === 'brick' ? 'rgba(50,58,70,0.8)' : 'rgba(64,80,100,0.78)');
          x.fillRect(x0, y0 + fh * ppm * 0.28, x1 - x0, fh * ppm * 0.48);
        }
      }
    }
    if (b.type === 'brick' && !night) { x.fillStyle = 'rgba(80,40,30,0.12)'; for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1); }
    /* 屋上の手すり */
    x.fillStyle = night ? 'rgba(30,30,40,0.6)' : 'rgba(255,255,255,0.35)'; x.fillRect(0, 0, w, 3);
    return c;
  }

  /* ---------- 遠めの街（屋根の海） ---------- */
  const FILL = [];
  (function () {
    const r = U.rng(808);
    for (let i = 0; i < 190; i++) {
      const a = r.range(-1.3, 1.7), d = r.range(80, 300);
      const x = Math.sin(a) * d, z = Math.cos(a) * d + 10;
      if (z < 60 && Math.abs(x) < 95) continue;
      const w = r.range(12, 30), dd = r.range(12, 30), h = r.range(6, 22) + (r() < 0.12 ? r.range(15, 40) : 0);
      const v = r.range(-18, 18), base = r.pick([[190, 188, 182], [168, 172, 178], [200, 192, 176], [150, 156, 166], [182, 170, 160]]);
      FILL.push({ x0: x - w / 2, x1: x + w / 2, z0: z - dd / 2, z1: z + dd / 2, h, m: BL.mat([base[0] + v, base[1] + v, base[2] + v]) });
    }
  })();

  /* ---------- 街路樹 ---------- */
  function treeSpr(seed, dark) {
    const w = 120, h = 160, c = U.canvas(w, h), x = c.getContext('2d'), r = U.rng(seed);
    x.fillStyle = dark ? '#2a2420' : '#6b5440';
    x.beginPath(); x.moveTo(w / 2 - 4, h); x.lineTo(w / 2 - 2.5, h * 0.45); x.lineTo(w / 2 + 2.5, h * 0.45); x.lineTo(w / 2 + 4, h); x.fill();
    const base = dark ? [26, 40, 34] : [62, 104, 52], hi = dark ? [40, 58, 50] : [120, 162, 84];
    for (let i = 0; i < 46; i++) {
      const a = r() * U.TAU, d = Math.sqrt(r()) * 38;
      const px = w / 2 + Math.cos(a) * d * 1.05, py = 62 + Math.sin(a) * d * 0.95, pr = r.range(11, 20);
      const up = U.sat(0.5 - (py - 62) / 80 + (px - w / 2) / 160);
      x.fillStyle = U.css(U.mix(base, hi, up * r.range(0.6, 1)));
      x.beginPath(); x.arc(px, py, pr, 0, U.TAU); x.fill();
    }
    return c;
  }
  const TREES = [];
  for (let x = -46; x <= 50; x += 9.5) if (x < SITE.gate0 - 2 || x > 7) TREES.push([x, -22.2, 7 + U.hash(x) * 1.5, (x * 7) & 3]);
  for (let i = 0; i < 16; i++) TREES.push([-60 + i * 9 + U.hash(i) * 4, -44 - U.hash(i + 9) * 18, 8 + U.hash(i + 3) * 3, i & 3]);
  for (let z = -14; z <= 20; z += 9) TREES.push([33, z, 6.5, (z & 3)]);
  const LAMPS = [];
  for (let x = -40; x <= 46; x += 21) LAMPS.push([x + 4.5, -23.0]);
  LAMPS.push([32.5, 2]);

  /* ---------- 車 ---------- */
  const CARS = [];
  (function () {
    const r = U.rng(5), cols = [[236, 236, 232], [200, 204, 210], [36, 38, 44], [176, 40, 40], [50, 80, 140], [230, 230, 226], [120, 124, 130]];
    for (let i = 0; i < 9; i++) {
      const lane = i % 2;
      CARS.push({ lane, z: lane ? -31.6 : -28.2, v: (lane ? -1 : 1) * r.range(9, 13), x0: r.range(-160, 160), col: r.pick(cols), mat: null, kind: r() < 0.2 ? 1 : 0 });
    }
    for (const c of CARS) c.mat = BL.mat(c.col);
  })();
  const glassMat = BL.mat([40, 52, 66]);
  const tireMat = BL.mat([28, 28, 30]);
  const vanMat = BL.mat([240, 240, 236]);

  const city = BL.city = { M };
  let dirtPat = null, dirtCanvas = null, walkPat = null, texs = [], trees = null, treesN = null;

  city.init = function (ctx) {
    /* 土の地面（砂利・わだち・しみ） */
    const S = 256, c = U.canvas(S, S), x = c.getContext('2d'), r = U.rng(31);
    x.fillStyle = '#9b8c75'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) {
      const px = r() * S, py = r() * S, v = r.range(-30, 30);
      x.fillStyle = U.css([155 + v, 140 + v, 118 + v], 0.6);
      x.fillRect(px, py, r.range(1, 3), r.range(1, 2.4));
    }
    for (let i = 0; i < 18; i++) {
      const px = r() * S, py = r() * S, rr = r.range(12, 40);
      const gr = x.createRadialGradient(px, py, 0, px, py, rr);
      const dk = r() < 0.5;
      gr.addColorStop(0, dk ? 'rgba(90,78,62,0.22)' : 'rgba(190,176,150,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) x.fillRect(px - rr + ox, py - rr + oy, rr * 2, rr * 2);
    }
    dirtCanvas = c;
    try { dirtPat = ctx.createPattern(c, 'repeat'); if (!dirtPat.setTransform) dirtPat = null; } catch (e) { dirtPat = null; }
    for (const b of NB) {
      const wf = b.x1 - b.x0, ws = b.z1 - b.z0, sd = (b.x0 * 13 + b.z0 * 7) | 0;
      b.tex = { f: facadeTex(b, wf, false, sd), fN: facadeTex(b, wf, true, sd), s: facadeTex(b, ws, false, sd + 1), sN: facadeTex(b, ws, true, sd + 1) };
      b.mat = BL.mat(b.col);
    }
    trees = [0, 1, 2, 3].map((i) => treeSpr(40 + i, false));
    treesN = [0, 1, 2, 3].map((i) => treeSpr(40 + i, true));
  };

  /* 地面の平らなもの（影より先に描く） */
  function gquad(ctx, x0, z0, x1, z1, y, fill) {
    ctx.fillStyle = fill; ctx.beginPath(); BL.quad(ctx, x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1); ctx.fill();
  }
  city.drawGround = function (ctx, w) {
    const up = M.city.c[2];
    gquad(ctx, -230, -200, 230, 300, 0, up);
    /* 手前の公園の芝生 */
    gquad(ctx, -120, -110, 110, WALK2.z0, 0.01, M.lawn.c[2]);
    gquad(ctx, -120, WALK2.z0, 120, WALK2.z1, 0.02, M.walk.c[2]);
    /* 道路 */
    gquad(ctx, -220, ROAD.z0, 220, ROAD.z1, 0.02, M.road.c[2]);
    gquad(ctx, SIDE.x0, ROAD.z1, SIDE.x1, 60, 0.02, M.road.c[2]);
    /* 歩道（現場の前・右） */
    gquad(ctx, -220, WALK.z0, SIDE.x0, WALK.z1, 0.05, M.walk.c[2]);
    gquad(ctx, SIDE.x1, WALK.z0, 220, WALK.z1, 0.05, M.walk.c[2]);
    gquad(ctx, SITE.x1, WALK.z1, SIDE.x0, 60, 0.05, M.walk.c[2]);
    /* 縁石 */
    ctx.strokeStyle = M.curb.c[2]; ctx.lineWidth = Math.max(1, cam.k(cam.depth(0, 0, ROAD.z1)) * 0.2);
    ctx.beginPath(); BL.line(ctx, -220, 0.08, ROAD.z1, SIDE.x0, 0.08, ROAD.z1); BL.line(ctx, SIDE.x1, 0.08, ROAD.z1, 220, 0.08, ROAD.z1);
    BL.line(ctx, -220, 0.08, ROAD.z0, 220, 0.08, ROAD.z0); ctx.stroke();
    /* 白線 */
    const lineCol = U.css(U.mul(light.shade([235, 235, 230], 0, 1, 0, [0, 0, 0]), 1));
    ctx.fillStyle = lineCol;
    ctx.beginPath();
    const zc = (ROAD.z0 + ROAD.z1) / 2;
    for (let x = -200; x < 200; x += 10) BL.quad(ctx, x, 0.03, zc - 0.08, x + 5, 0.03, zc - 0.08, x + 5, 0.03, zc + 0.08, x, 0.03, zc + 0.08);
    BL.quad(ctx, -220, 0.03, ROAD.z1 - 0.55, 220, 0.03, ROAD.z1 - 0.55, 220, 0.03, ROAD.z1 - 0.4, -220, 0.03, ROAD.z1 - 0.4);
    BL.quad(ctx, -220, 0.03, ROAD.z0 + 0.4, 220, 0.03, ROAD.z0 + 0.4, 220, 0.03, ROAD.z0 + 0.55, -220, 0.03, ROAD.z0 + 0.55);
    /* 横断歩道 */
    for (let i = 0; i < 7; i++) { const x = 34 + i * 1.0; BL.quad(ctx, x, 0.03, ROAD.z0 + 1, x + 0.5, 0.03, ROAD.z0 + 1, x + 0.5, 0.03, ROAD.z1 - 1, x, 0.03, ROAD.z1 - 1); }
    ctx.fill();

    /* 現場の土 */
    ctx.beginPath(); BL.quad(ctx, SITE.x0, 0.06, SITE.z0, SITE.x1, 0.06, SITE.z0, SITE.x1, 0.06, SITE.z1, SITE.x0, 0.06, SITE.z1);
    let used = false;
    if (dirtPat && cam.p(0, 0, -2)) {
      const ox = cam.sx, oy = cam.sy;
      if (cam.p(8, 0, -2)) {
        const ax = cam.sx - ox, ay = cam.sy - oy;
        if (cam.p(0, 0, 6)) {
          const bx = cam.sx - ox, by = cam.sy - oy;
          try {
            dirtPat.setTransform(new DOMMatrix([ax / 256, ay / 256, bx / 256, by / 256, ox, oy]));
            ctx.fillStyle = dirtPat; ctx.fill(); used = true;
          } catch (e) { dirtPat = null; }
        }
      }
    }
    if (!used) { ctx.fillStyle = '#9b8c75'; ctx.fill(); }
    /* 土にも光の色（夕方・夜） */
    const dk = light.shade([255, 255, 255], 0, 1, 0, [0, 0, 0]);
    const lum = (dk[0] + dk[1] + dk[2]) / 3;
    ctx.fillStyle = U.css([dk[0] * 0.5, dk[1] * 0.5, dk[2] * 0.6], U.sat(1 - lum / 235) * 0.9);
    ctx.fill();
  };

  /* 凸包（xz 平面の点） */
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    hi.pop(); lo.pop();
    return lo.concat(hi);
  }
  BL.hull = hull;
  const HP = new Float64Array(64);
  /* 箱の影（地面 y=0） */
  BL.boxShadow = function (ctx, x0, z0, x1, z1, y0, y1) {
    const L = light.L; if (L[1] < 0.03) return;
    const kx = -L[0] / L[1], kz = -L[2] / L[1];
    const pts = [];
    for (const y of [y0, y1]) for (const x of [x0, x1]) for (const z of [z0, z1]) pts.push([x + kx * y, z + kz * y]);
    const hp = hull(pts);
    for (let i = 0; i < hp.length; i++) { HP[i * 3] = hp[i][0]; HP[i * 3 + 1] = 0.1; HP[i * 3 + 2] = hp[i][1]; }
    BL.poly(ctx, HP, hp.length);
  };
  const OCT = new Float64Array(24);
  city.shadows = function (ctx) {
    for (const b of NB) BL.boxShadow(ctx, b.x0, b.z0, b.x1, b.z1, 0, b.h);
    BL.boxShadow(ctx, OFFICE.x0, OFFICE.z0, OFFICE.x1, OFFICE.z1, 0, OFFICE.h);
    /* 仮囲い */
    BL.boxShadow(ctx, SITE.x0, SITE.z1 - 0.1, SITE.x1, SITE.z1, 0, SITE.fenceH);
    BL.boxShadow(ctx, SITE.x0, SITE.z0, SITE.x0 + 0.1, SITE.z1, 0, SITE.fenceH);
    BL.boxShadow(ctx, SITE.x1 - 0.1, SITE.z0, SITE.x1, SITE.z1, 0, SITE.fenceH);
    BL.boxShadow(ctx, SITE.x0, SITE.z0, SITE.gate0, SITE.z0 + 0.1, 0, SITE.fenceH);
    BL.boxShadow(ctx, SITE.gate1, SITE.z0, SITE.x1, SITE.z0 + 0.1, 0, SITE.fenceH);
    const L = light.L;
    if (L[1] > 0.03) {
      const kx = -L[0] / L[1], kz = -L[2] / L[1];
      for (const t of TREES) {
        const cy = t[2] * 0.62, cx = t[0] + kx * cy, cz = t[1] + kz * cy, r = t[2] * 0.3;
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; OCT[i * 3] = cx + Math.cos(a) * r; OCT[i * 3 + 1] = 0.1; OCT[i * 3 + 2] = cz + Math.sin(a) * r; }
        BL.poly(ctx, OCT, 8);
      }
    }
  };

  /* ---------- 立っているもの ---------- */
  function drawNB(ctx, b) {
    const m = b.mat, ny = sky.night;
    BL.aabb(ctx, b.x0, 0, b.z0, b.x1, b.h, b.z1, m);
    /* 見えている面に窓の絵を貼る */
    const faces = [];
    if (cam.z < b.z0) faces.push([b.x0, b.z0, b.x1, b.z0, b.tex.f, b.tex.fN]);
    if (cam.x > b.x1) faces.push([b.x1, b.z0, b.x1, b.z1, b.tex.s, b.tex.sN]);
    if (cam.x < b.x0) faces.push([b.x0, b.z1, b.x0, b.z0, b.tex.s, b.tex.sN]);
    for (const fc of faces) {
      const mx = (fc[0] + fc[2]) / 2, mz = (fc[1] + fc[3]) / 2;
      if (!cam.p(mx, b.h / 2, mz)) continue;
      const cx = cam.sx, cy = cam.sy;
      if (!cam.p(fc[2], b.h / 2, fc[3])) continue;
      const ax = cam.sx - cx, ay = cam.sy - cy;
      if (!cam.p(mx, b.h, mz)) continue;
      /* 下向きの半分の高さ（上端の中点 → 中心） */
      const vx = cx - cam.sx, vy = cy - cam.sy;
      const tex = fc[4], tw = tex.width, th = tex.height;
      ctx.save();
      ctx.beginPath(); BL.quad(ctx, fc[0], 0, fc[1], fc[2], 0, fc[3], fc[2], b.h, fc[3], fc[0], b.h, fc[1]); ctx.clip();
      /* 面の中心から右・下への向きで貼る（ゆがみを端に分ける） */
      ctx.transform(2 * ax / tw, 2 * ay / tw, 2 * vx / th, 2 * vy / th, cx - ax - vx, cy - ay - vy);
      if (ny < 0.98) { ctx.globalAlpha = 1 - light.hazeK; ctx.drawImage(tex, 0, 0); }
      if (ny > 0.02) { ctx.globalAlpha = ny; ctx.drawImage(fc[5], 0, 0); }
      ctx.restore();
    }
  }
  const OFFICE = { x0: 15, x1: 23.5, z0: 10, z1: 15.8, h: 5.8 };
  function drawOffice(ctx) {
    const o = OFFICE;
    BL.aabb(ctx, o.x0, 0, o.z0, o.x1, o.h, o.z1, M.office);
    /* 窓（南面・東面） */
    const win = U.css(U.mix(glassMat.r[5], [255, 220, 150], sky.night * 0.9));
    ctx.fillStyle = win; ctx.beginPath();
    for (let fl = 0; fl < 2; fl++) {
      const y0 = 0.9 + fl * 2.9, y1 = y0 + 1.1;
      for (let i = 0; i < 4; i++) { const x = o.x0 + 0.6 + i * 2.1; BL.quad(ctx, x, y0, o.z0 - 0.02, x + 1.5, y0, o.z0 - 0.02, x + 1.5, y1, o.z0 - 0.02, x, y1, o.z0 - 0.02); }
    }
    ctx.fill();
    /* 外階段と屋根のふち */
    ctx.fillStyle = M.stair.c[5]; ctx.beginPath();
    BL.quad(ctx, o.x0 - 1.4, 0, o.z0 - 0.05, o.x0, 2.9, o.z0 - 0.05, o.x0, 3.2, o.z0 - 0.05, o.x0 - 1.4, 0.3, o.z0 - 0.05); ctx.fill();
    BL.aabb(ctx, o.x0 - 0.1, o.h, o.z0 - 0.1, o.x1 + 0.1, o.h + 0.35, o.z1 + 0.1, M.stair);
  }
  function drawToilet(ctx) { BL.aabb(ctx, -21, 0, 12, -19.6, 2.3, 13.4, M.toilet); }
  function drawFence(ctx, seg) {
    const [x0, z0, x1, z1] = seg, H = SITE.fenceH;
    const nx = z1 === z0 ? 0 : 1, nz = z1 === z0 ? 1 : 0;
    /* 道路側に向いた面 */
    const sgn = (nx ? (cam.x - x0) : (cam.z - z0)) > 0 ? 1 : -1;
    const ni = nx ? (sgn > 0 ? 0 : 1) : (sgn > 0 ? 4 : 5);
    ctx.fillStyle = M.fence.c[ni];
    ctx.beginPath(); BL.quad(ctx, x0, 0, z0, x1, 0, z1, x1, H, z1, x0, H, z0); ctx.fill();
    ctx.fillStyle = M.fenceBand.c[ni];
    ctx.beginPath(); BL.quad(ctx, x0, H - 0.45, z0, x1, H - 0.45, z1, x1, H - 0.15, z1, x0, H - 0.15, z0); ctx.fill();
    /* パネルの継ぎ目 */
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 1.8);
    const d = cam.depth((x0 + x1) / 2, 1.5, (z0 + z1) / 2);
    if (cam.k(d) * 1.8 > 5) {
      ctx.strokeStyle = 'rgba(0,0,0,0.09)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 1; i < n; i++) { const t = i / n; BL.line(ctx, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, x0 + (x1 - x0) * t, H, z0 + (z1 - z0) * t); }
      ctx.stroke();
    }
  }
  const FENCE = [
    [SITE.x0, SITE.z1, SITE.x1, SITE.z1], [SITE.x0, SITE.z0, SITE.x0, SITE.z1], [SITE.x1, SITE.z0, SITE.x1, SITE.z1],
    [SITE.x0, SITE.z0, SITE.gate0, SITE.z0], [SITE.gate1, SITE.z0, SITE.x1, SITE.z0]
  ];
  function drawTree(ctx, t, ny) {
    if (!cam.p(t[0], 0, t[1])) return;
    const bx = cam.sx, by = cam.sy, k = cam.k(cam.sz), h = t[2] * k, w = h * 0.75;
    if (bx + w < 0 || bx - w > cam.W || by < 0) return;
    if (ny < 0.98) ctx.drawImage(trees[t[3]], bx - w / 2, by - h, w, h);
    if (ny > 0.02) { ctx.globalAlpha = ny; ctx.drawImage(treesN[t[3]], bx - w / 2, by - h, w, h); ctx.globalAlpha = 1; }
  }
  function drawLamp(ctx, l) {
    const x = l[0], z = l[1];
    ctx.strokeStyle = M.pole.c[0]; ctx.lineWidth = Math.max(1, cam.k(cam.depth(x, 4, z)) * 0.16);
    ctx.beginPath(); BL.line(ctx, x, 0, z, x, 7.5, z); BL.line(ctx, x, 7.5, z, x, 7.5, z + 1.4); ctx.stroke();
  }
  function carX(c, t) { let x = c.x0 + c.v * t; x = ((x + 160) % 320 + 320) % 320 - 160; return x; }
  function drawCar(ctx, c, x) {
    const z = c.z, dir = Math.sign(c.v), L = c.kind ? 4.8 : 4.4, Wd = 1.75;
    const m = c.kind ? vanMat : c.mat;
    BL.aabb(ctx, x - L / 2, 0.25, z - Wd / 2, x + L / 2, 1.05, z + Wd / 2, m);
    if (c.kind) BL.aabb(ctx, x - L / 2 + 0.2 * dir, 1.05, z - Wd / 2 + 0.05, x + L / 2 - 1.0 * dir, 2.0, z + Wd / 2 - 0.05, m);
    else BL.aabb(ctx, x - 1.3 - dir * 0.2, 1.05, z - Wd / 2 + 0.1, x + 1.0 - dir * 0.2, 1.55, z + Wd / 2 - 0.1, glassMat);
    BL.aabb(ctx, x - L / 2 + 0.3, 0, z - Wd / 2 + 0.05, x + L / 2 - 0.3, 0.3, z + Wd / 2 - 0.05, tireMat);
  }

  /* 立体物を並べる（あとで奥から順に描く） */
  /* 遠めの街：奥から（地面のすぐあと） */
  const fillOrder = [];
  city.drawFar = function (ctx) {
    fillOrder.length = 0;
    for (const b of FILL) { b.d = cam.depth((b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2); if (b.d > 1) fillOrder.push(b); }
    fillOrder.sort((a, b) => b.d - a.d);
    const ny = sky.night;
    for (const b of fillOrder) {
      BL.aabb(ctx, b.x0, 0, b.z0, b.x1, b.h, b.z1, b.m);
      if (ny > 0.3 && cam.p((b.x0 + b.x1) / 2, b.h * 0.5, b.z0)) {
        /* 夜の窓（点） */
        const k = cam.k(cam.sz), n = Math.min(6, Math.floor(b.h / 4));
        ctx.fillStyle = 'rgba(255,220,150,' + (0.7 * ny).toFixed(3) + ')';
        for (let i = 0; i < n; i++) if (U.hash(b.x0 + i * 7) < 0.5) ctx.fillRect(cam.sx + (U.hash(b.z0 + i) - 0.5) * (b.x1 - b.x0) * k * 0.8, cam.sy + (i - n / 2) * 3.6 * k, Math.max(1, 1.5 * k), Math.max(1, 1.2 * k));
      }
    }
  };

  city.items = function (list, w) {
    const ny = sky.night;
    for (const b of NB) list.push({ d: cam.depth((b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2), f: drawNB, o: b, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
    list.push({ d: cam.depth(19, 3, 13), f: drawOffice, o: null, x: 19, z: 13 });
    list.push({ d: cam.depth(-20.3, 1, 12.7), f: drawToilet, o: null, x: -20.3, z: 12.7 });
    for (const s of FENCE) list.push({ d: cam.depth((s[0] + s[2]) / 2, 1.5, (s[1] + s[3]) / 2), f: drawFence, o: s, x: (s[0] + s[2]) / 2, z: (s[1] + s[3]) / 2 });
    for (const t of TREES) list.push({ d: cam.depth(t[0], 3, t[1]), f: (c, o) => drawTree(c, o, ny), o: t, x: t[0], z: t[1] });
    for (const l of LAMPS) list.push({ d: cam.depth(l[0], 3, l[1]), f: drawLamp, o: l, x: l[0], z: l[1] });
    for (const c of CARS) {
      const x = carX(c, w.t);
      if (Math.abs(x) > 140) continue;
      list.push({ d: cam.depth(x, 1, c.z), f: (cx, o) => drawCar(cx, o, x), o: c, x, z: c.z });
    }
  };

  /* 夜の明かり（加算で重ねる） */
  city.drawLights = function (ctx, w) {
    const n = sky.night;
    if (n < 0.02) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const l of LAMPS) {
      if (!cam.p(l[0], 7.3, l[1] + 1.3)) continue;
      const k = cam.k(cam.sz), r = 9 * k;
      const gr = ctx.createRadialGradient(cam.sx, cam.sy, 0, cam.sx, cam.sy, r);
      gr.addColorStop(0, 'rgba(255,236,200,' + (0.9 * n).toFixed(3) + ')'); gr.addColorStop(0.08, 'rgba(255,220,170,' + (0.35 * n).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.fillStyle = gr; ctx.fillRect(cam.sx - r, cam.sy - r, r * 2, r * 2);
      /* 足もとの明るみ */
      ctx.fillStyle = 'rgba(255,210,150,' + (0.12 * n).toFixed(3) + ')';
      ctx.beginPath(); BL.quad(ctx, l[0] - 4, 0.1, l[1] - 3, l[0] + 4, 0.1, l[1] - 3, l[0] + 4, 0.1, l[1] + 4, l[0] - 4, 0.1, l[1] + 4); ctx.fill();
    }
    for (const c of CARS) {
      const x = carX(c, w.t);
      if (Math.abs(x) > 140) continue;
      const dir = Math.sign(c.v), L = c.kind ? 4.8 : 4.4;
      for (const s of [-0.6, 0.6]) {
        if (cam.p(x + dir * L / 2, 0.75, c.z + s)) {
          const r = Math.max(2, cam.k(cam.sz) * 1.2);
          const gr = ctx.createRadialGradient(cam.sx, cam.sy, 0, cam.sx, cam.sy, r);
          gr.addColorStop(0, 'rgba(255,250,230,' + (0.95 * n) + ')'); gr.addColorStop(1, 'rgba(255,240,200,0)');
          ctx.fillStyle = gr; ctx.fillRect(cam.sx - r, cam.sy - r, r * 2, r * 2);
        }
        if (cam.p(x - dir * L / 2, 0.85, c.z + s)) {
          const r = Math.max(1.5, cam.k(cam.sz) * 0.6);
          ctx.fillStyle = 'rgba(255,40,30,' + (0.85 * n) + ')';
          ctx.fillRect(cam.sx - r / 2, cam.sy - r / 2, r, r);
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };
})(window);
