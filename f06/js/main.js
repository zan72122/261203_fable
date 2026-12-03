/* main.js — 進行・入力・合成
 *
 * 画面のどこを触ってもゲートが開く（もう一度触ると閉じる）。正確な操作は要らない。
 * 触らなくても開始 AUTO_OPEN 秒でゲートが自動で開き、必ず 60 秒以内に放水が始まる。
 */
(function () {
  'use strict';
  const S = window.S, U = window.U;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  const params = new URLSearchParams(location.search);

  const AUTO_OPEN = 38;        // 秒。触らなくてもここで放水開始
  const HINT_AT = 4;           // 秒。ここから「さわってね」の合図
  const OPEN_SEC = 2.8, CLOSE_SEC = 2.4;
  const HOLD_OPEN = 6.0;       // 開ききってからこの秒数は閉じない（水が谷底に届くのを必ず見られる）
  const HOLD_CLOSED = 1.2;

  const bg = new window.BgManager();
  const water = new window.Water();
  const river = new window.River();
  const SPR = window.Sprites.build();
  const Snd = window.Snd || null;

  let W = 0, H = 0, cam = null;
  /* ---------------- 切り出し（ショット） ----------------
   * dam: はじまりの構図（ダムと減勢池、水路の入口） / d1〜d3: 各段差 / wide: 全体を引いて見る */
  const SHOT_PTS = {
    dam: [[-206, 186, 150], [206, 186, 150], [0, 236, 262], [-4, 1, 50], [-60, 2, 110], [60, 2, 110]],
    wide: [[-212, 186, 150], [212, 186, 150], [0, 262, 300], [-70, -104, -370], [80, -104, -370]],
  };
  /* 段差のショット：見たい所を中心に、全体（wide）の何倍に寄るか */
  const SHOT_C = {
    d1: { p: [-9, -12, -36], k: 2.3 },
    d2: { p: [-6, -44, -158], k: 2.3 },
    d3: { p: [14, -84, -282], k: 2.15 }
  };
  const SHOT_ORDER = ['dam', 'wide', 'd1', 'd2', 'd3'];
  const views = {};
  const PP = [0, 0, 0];
  function planeRect(pts, pad) {
    const r = [1e9, 1e9, -1e9, -1e9];
    for (const p of pts) {
      S.toPlane(p[0], p[1], p[2], PP);
      if (PP[0] < r[0]) r[0] = PP[0]; if (PP[0] > r[2]) r[2] = PP[0];
      if (PP[1] < r[1]) r[1] = PP[1]; if (PP[1] > r[3]) r[3] = PP[1];
    }
    const px = (r[2] - r[0]) * pad, py = (r[3] - r[1]) * pad;
    r[0] -= px; r[2] += px; r[1] -= py; r[3] += py;
    return r;
  }
  let view = { ux: 0, uy: 0, F: 1 };
  let fxC = document.createElement('canvas'), fxX = fxC.getContext('2d'), fs = 0.5;
  let miC = document.createElement('canvas'), miX = miC.getContext('2d'), ms = 0.25;
  let mkC = document.createElement('canvas'), mkX = mkC.getContext('2d');
  let rbC = document.createElement('canvas'), rbX = rbC.getContext('2d'), rbImg = null;
  let wetC = null;
  const P3 = [0, 0, 0];

  const st = {
    pos: 0,              // ゲートの進み 0..1（線形）
    gate: 0,             // 開度 0..1（イージング後）
    target: 0,
    moving: false,
    opened: false,       // 一度でも開いたか
    t0: performance.now(),
    lastAct: 0,
    lastStop: -1e9,
    wet: 0,
    hint: 0,
    q: 1,                // 描画品質 0.4..1
    rainbow: 0,
    taps: [],
    clock: 0,            // シミュレーション時刻（秒）
    thint: 0, thintT: 0, releaseAt: -1e9, climaxAt: -1e9
  };

  /* ---------------- 画面サイズ ---------------- */
  function resize() {
    const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    let s = Math.min(window.devicePixelRatio || 1, 2);
    const maxPx = 4.2e6;
    if (cw * ch * s * s > maxPx) s = Math.sqrt(maxPx / (cw * ch));
    const nw = Math.round(cw * s), nh = Math.round(ch * s);
    if (nw === W && nh === H) return;
    W = nw; H = nh;
    canvas.width = W; canvas.height = H;
    views.dam = S.fitView(W, H, planeRect(SHOT_PTS.dam, 0.05));
    views.wide = S.fitView(W, H, planeRect(SHOT_PTS.wide, 0.05));
    for (const k in SHOT_C) {
      const c = SHOT_C[k];
      S.toPlane(c.p[0], c.p[1], c.p[2], PP);
      views[k] = { ux: PP[0], uy: PP[1], F: views.wide.F * c.k };
    }
    window.__views = views;
    setupStations();
    const fv = params.get('view');
    if (fv === 'wide') { cv.b = cv.bT = 1; }
    else if (fv && SIG[fv] !== undefined) { cv.sig = cv.sigT = SIG[fv]; }
    view = viewAt(cv.sig, cv.b, {});
    cam = S.makeCamera(W, H, view);
    setupBuffers();
    wetC = null; fxBox[2] = 0; miBox[2] = 0;
    const defs = SHOT_ORDER.map(function (k) { return { name: k, view: views[k], scale: 1, pad: k === 'wide' ? 0.02 : 0.05, fade: k !== 'wide' && k !== 'dam' }; });
    if (fv && views[fv]) { const i = SHOT_ORDER.indexOf(fv); const d = defs.splice(i, 1)[0]; defs.unshift(d); }
    bg.start(W, H, defs);
  }
  function setupBuffers() {
    fxC.width = Math.ceil(W * fs); fxC.height = Math.ceil(H * fs);
    miC.width = mkC.width = rbC.width = Math.ceil(W * ms);
    miC.height = mkC.height = rbC.height = Math.ceil(H * ms);
    // 虹は像面の上で一度だけ計算しておき、切り出しに合わせて拡大して使う
    const r = planeRect(SHOT_PTS.wide, 0.25);
    rbImg = window.Rainbow.buildPlane(r, 420, 1.5);
  }
  bg.onShotDone = function (k) {
    const sh = bg.shots[k];
    window.__bgTimes = window.__bgTimes || {};
    window.__bgTimes[sh.name] = performance.now() - st.t0;
    if (sh.name === 'dam') { window.__bgTime = performance.now() - st.t0; buildWet(sh); }
  };

  /* ---------------- 濡れた壁（放水中、霧で壁が濡れて色が沈む） ---------------- */
  let wetCam = null;
  function buildWet(sh) {
    const cam = S.camFrom(sh.W, sh.H, sh.F, sh.cx, sh.hy);
    const w = Math.ceil(sh.W * ms), h = Math.ceil(sh.H * ms);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c2 = cv.getContext('2d');
    const img = c2.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) {
      const ty = (cam.hy - (j + 0.5) / ms) / cam.F;
      for (let i = 0; i < w; i++) {
        const tx = ((i + 0.5) / ms - cam.cx) / cam.F;
        const dx = cam.fx + tx * cam.rx, dz = cam.fz + tx * cam.rz;
        // 視線とダム下流面（半径 faceR(y) の曲面）の交点を反復で求める
        const a = dx * dx + dz * dz, b = 2 * (cam.px * dx + cam.pz * dz), c0 = cam.px * cam.px + cam.pz * cam.pz;
        let r = 236, t = 0, y = 0;
        for (let it = 0; it < 4; it++) {
          const disc = b * b - 4 * a * (c0 - r * r);
          if (disc < 0) { t = -1; break; }
          t = (-b + Math.sqrt(disc)) / (2 * a);
          y = cam.py + ty * t;
          r = S.faceR(y < 0 ? 0 : (y > 186 ? 186 : y));
        }
        if (t <= 0 || y < 0 || y > 132) continue;
        const x = cam.px + dx * t, z = cam.pz + dz * t;
        if (y < S.valleyBase(x, z) - 4) continue;
        const u = Math.atan2(x, z) * S.UA, v = y;
        let wv = 0;
        for (let k = 0; k < 2; k++) {
          const du = Math.abs(u - S.OUTLETS[k].th * S.UA);
          const sv = U.sstep(13, 4, du) * U.sstep(S.OUT_Y0 - 2, S.OUT_Y0 - 9, v) * (0.55 + 0.45 * U.fbm(u * 0.9, v * 0.04, 3));
          if (sv > wv) wv = sv;
        }
        const base = U.sstep(130, 30, v) * U.sstep(95, 30, Math.abs(u + 6)) * (0.45 + 0.55 * U.fbm(u / 8 + 3, v / 13, 3));
        if (base * 0.9 > wv) wv = base * 0.9;
        const k4 = (j * w + i) * 4;
        d[k4] = 22; d[k4 + 1] = 28; d[k4 + 2] = 30; d[k4 + 3] = 255 * 0.46 * wv;
      }
    }
    c2.putImageData(img, 0, 0);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (d[(j * w + i) * 4 + 3] > 0) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    }
    if (x1 < 0) return;
    wetBox = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    wetC = cv;
    wetCam = { F: sh.F * ms, cx: sh.cx * ms, hy: sh.hy * ms };
  }

  /* ---------------- ゲート ---------------- */
  function facePt(th, v, depth, o) {
    const r = S.faceR(v) + depth;
    S.project(cam, r * Math.sin(th), v, r * Math.cos(th), P3);
    o[0] = P3[0]; o[1] = P3[1];
    return o;
  }
  const qa = [0, 0], qb = [0, 0], qc = [0, 0], qd = [0, 0];
  function quad(th0, th1, v0, v1, depth) {
    facePt(th0, v0, depth, qa); facePt(th1, v0, depth, qb); facePt(th1, v1, depth, qc); facePt(th0, v1, depth, qd);
    ctx.beginPath();
    ctx.moveTo(qa[0], qa[1]); ctx.lineTo(qb[0], qb[1]); ctx.lineTo(qc[0], qc[1]); ctx.lineTo(qd[0], qd[1]);
    ctx.closePath();
  }
  function drawGates(t) {
    const Y0 = S.OUT_Y0, Y1 = S.OUT_Y1, hw = S.OUT_HW / S.UA;
    const lift = st.gate * (Y1 - Y0);
    for (let k = 0; k < 2; k++) {
      const th = S.OUTLETS[k].th, t0 = th - hw, t1 = th + hw;
      // 口からあふれる水の面
      if (water.flow > 0.02 && st.gate > 0.01) {
        const top = Math.min(Y0 + lift, Y0 + 1.6 + 9.2 * st.gate);
        quad(t0, t1, Y0, top, 0.6);
        const fl = 0.9 + 0.1 * Math.sin(t * 37 + k * 2);
        ctx.fillStyle = 'rgba(244,250,255,' + (0.96 * Math.min(1, water.flow * 3) * fl).toFixed(3) + ')';
        ctx.fill();
      }
      // 扉体（赤さび色の鋼製ゲート）。上へ引き上げられて、ひさしの奥へ隠れる
      if (st.gate < 0.995) {
        const vb = Y0 + lift;
        quad(t0, t1, vb, Y1, 1.2);
        const gy0 = qa[1], gy1 = qd[1];
        const gr = ctx.createLinearGradient(0, gy1, 0, gy0);
        gr.addColorStop(0, '#b9452e'); gr.addColorStop(1, '#a63a27');
        ctx.fillStyle = gr; ctx.fill();
        // 横桁と縦桁
        ctx.lineWidth = Math.max(1, cam.F / 460 * 0.32);
        for (let v = vb + 0.4; v < Y1 - 0.2; v += 2.5) {
          facePt(t0, v, 1.2, qa); facePt(t1, v, 1.2, qb);
          ctx.strokeStyle = 'rgba(96,28,20,0.85)';
          ctx.beginPath(); ctx.moveTo(qa[0], qa[1]); ctx.lineTo(qb[0], qb[1]); ctx.stroke();
          ctx.strokeStyle = 'rgba(232,128,96,0.55)';
          ctx.beginPath(); ctx.moveTo(qa[0], qa[1] - ctx.lineWidth); ctx.lineTo(qb[0], qb[1] - ctx.lineWidth); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(96,28,20,0.5)';
        for (let f = 1; f < 3; f++) {
          const tt = t0 + (t1 - t0) * f / 3;
          facePt(tt, vb, 1.2, qa); facePt(tt, Y1, 1.2, qb);
          ctx.beginPath(); ctx.moveTo(qa[0], qa[1]); ctx.lineTo(qb[0], qb[1]); ctx.stroke();
        }
      }
      // ひさしと右の柱が落とす影
      quad(t0, t1, Y1 - 6.6, Y1, 1.0);
      ctx.fillStyle = 'rgba(8,10,14,0.46)'; ctx.fill();
      quad(t1 - 0.85 / S.UA, t1, Y0, Y1 - 6.6, 1.0);
      ctx.fillStyle = 'rgba(8,10,14,0.34)'; ctx.fill();
    }
  }

  /* ---------------- 天端の見物客とトビ（大きさの手がかり） ---------------- */
  const people = [];
  (function () {
    const r = U.mulberry32(77);
    const cols = ['#d94f4f', '#f2c94c', '#3f7fd9', '#f4f1ea', '#e58fb0', '#58b889', '#f08a3c', '#7d6fd0', '#2f3a48'];
    for (let i = 0; i < 34; i++) {
      // 中央（放水の真上）に多く、ところどころに家族連れ
      const u = (r() + r() + r() - 1.5) * 190 + (i % 3 === 0 ? 0 : (r() - 0.5) * 6);
      people.push({ u: u, v: r() < 0.3 ? (r() < 0.5 ? 0.55 : -0.55) * (0.6 + 0.6 * r()) : 0, ph: r() * 6.28, c: cols[(r() * cols.length) | 0], h: 0.9 + 0.75 * (r() < 0.3 ? 0.35 : 1) * (0.85 + 0.3 * r()), rr: 253.2 + r() * 4.2 });
    }
  })();
  function drawPeople(t) {
    const k = cam.F / 470;       // 1m あたりの画素（天端中央）
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      let u = p.u + p.v * t;
      u = ((u + 230) % 460 + 460) % 460 - 230;
      const th = u / S.UA;
      S.project(cam, p.rr * Math.sin(th), S.CREST, p.rr * Math.cos(th), P3);
      const m = cam.F / P3[2];
      const hgt = p.h * m, w = Math.max(1.2, 0.46 * m);
      const bob = p.v ? Math.abs(Math.sin(t * 5 + p.ph)) * 0.05 * m : 0;
      const x = P3[0], y = P3[1] - bob;
      ctx.fillStyle = '#2b3038';
      ctx.fillRect(x - w * 0.36, y - hgt * 0.46, w * 0.72, hgt * 0.46);            // 脚
      ctx.fillStyle = p.c;
      ctx.fillRect(x - w * 0.5, y - hgt * 0.86, w, hgt * 0.44);                     // 服
      ctx.fillStyle = '#e9c9a8';
      ctx.fillRect(x - w * 0.3, y - hgt * 1.02, w * 0.6, hgt * 0.19);               // 頭
      ctx.fillStyle = '#3a2c22';
      ctx.fillRect(x - w * 0.3, y - hgt * 1.06, w * 0.6, hgt * 0.07);               // 髪
    }
    void k;
  }
  /* 湖の遊覧船（放水前の静かな時間にも動きがあるように。湖の広さの手がかりにもなる） */
  const B0 = [0, 0, 0], B1 = [0, 0, 0];
  function drawBoat(t) {
    const ph = t * 0.022 + 0.6;
    const pos = function (p, o) {
      const z = 1010 + 250 * Math.cos(p);
      return S.project(cam, S.axisX(z) + 105 * Math.sin(p), S.LAKE, z, o);
    };
    pos(ph, B0); pos(ph + 0.022, B1);                   // 船尾・船首（全長およそ 24m）
    const m = cam.F / B0[2];
    let dx = B1[0] - B0[0], dy = B1[1] - B0[1];
    const len = Math.hypot(dx, dy) || 1;
    // 真後ろ・真正面から見る時も点にならないよう、最低限の幅を持たせる
    const L = Math.max(len, 5.5 * m);
    dx /= len; dy /= len;
    const sx = B0[0], sy = B0[1], bx = sx + dx * L, by = sy + dy * L;
    ctx.lineCap = 'round';
    // 航跡
    ctx.strokeStyle = 'rgba(232,246,244,0.42)';
    ctx.lineWidth = Math.max(1, 0.5 * m);
    for (let k = -1; k <= 1; k += 2) {
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx - dx * 46 * m - dy * k * 5 * m, sy - dy * 46 * m * 0.4 + k * 0.6 * m + 0.4 * m);
      ctx.stroke();
    }
    // 船体・客室・屋根
    ctx.strokeStyle = '#f4f3ee'; ctx.lineWidth = Math.max(1.5, 2.3 * m);
    ctx.beginPath(); ctx.moveTo(sx, sy - 0.9 * m); ctx.lineTo(bx, by - 0.9 * m); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#dfe6ea'; ctx.lineWidth = Math.max(1.2, 1.9 * m);
    ctx.beginPath(); ctx.moveTo(sx + dx * L * 0.18, sy + dy * L * 0.18 - 2.9 * m); ctx.lineTo(sx + dx * L * 0.74, sy + dy * L * 0.74 - 2.9 * m); ctx.stroke();
    ctx.strokeStyle = '#3d5f7a'; ctx.lineWidth = Math.max(1, 0.7 * m);
    ctx.beginPath(); ctx.moveTo(sx + dx * L * 0.2, sy + dy * L * 0.2 - 2.9 * m); ctx.lineTo(sx + dx * L * 0.72, sy + dy * L * 0.72 - 2.9 * m); ctx.stroke();
    ctx.strokeStyle = '#e8743b'; ctx.lineWidth = Math.max(1, 0.55 * m);
    ctx.beginPath(); ctx.moveTo(sx + dx * L * 0.15, sy + dy * L * 0.15 - 4.0 * m); ctx.lineTo(sx + dx * L * 0.77, sy + dy * L * 0.77 - 4.0 * m); ctx.stroke();
  }
  const birds = [
    { cx: -40, cy: 150, cz: 120, rx: 95, rz: 60, ry: 22, sp: 0.115, ph: 0.0 },
    { cx: 30, cy: 128, cz: 100, rx: 70, rz: 75, ry: 16, sp: -0.14, ph: 2.1 },
    { cx: -10, cy: 172, cz: 150, rx: 120, rz: 50, ry: 12, sp: 0.09, ph: 4.0 }
  ];
  function drawBirds(t) {
    ctx.strokeStyle = 'rgba(38,30,26,0.9)';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const a = t * b.sp + b.ph;
      const x = b.cx + Math.cos(a) * b.rx, z = b.cz + Math.sin(a) * b.rz;
      const y = b.cy + Math.sin(a * 2.3 + b.ph) * b.ry;
      S.project(cam, x, y, z, P3);
      const m = cam.F / P3[2];
      const span = 1.25 * m;                               // 片翼
      // 進行方向（画面上）
      const dxw = -Math.sin(a) * b.rx * b.sp, dzw = Math.cos(a) * b.rz * b.sp;
      const hx = (dxw * cam.rx + dzw * cam.rz) >= 0 ? 1 : -1;
      const flap = Math.sin(t * 2.2 + b.ph * 3) > 0.72 ? Math.sin(t * 13) * 0.5 : 0.12 * Math.sin(t * 1.3 + b.ph);   // たまに羽ばたき、あとは滑空
      const bank = Math.cos(a) * 0.25 * hx;
      ctx.lineWidth = Math.max(1, 0.22 * m);
      ctx.beginPath();
      ctx.moveTo(P3[0] - span, P3[1] - span * (flap + bank) * 0.9);
      ctx.quadraticCurveTo(P3[0] - span * 0.4, P3[1] - span * 0.25, P3[0], P3[1]);
      ctx.quadraticCurveTo(P3[0] + span * 0.4, P3[1] - span * 0.25, P3[0] + span, P3[1] - span * (flap - bank) * 0.9);
      ctx.stroke();
    }
  }

  /* ---------------- 合図（さわってね） ---------------- */
  function drawHand(x, y, s, press) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.42);
    ctx.scale(s, s);
    ctx.translate(0, -press * 0.12);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const path = function () {
      ctx.beginPath();
      // 人さし指
      ctx.moveTo(-0.11, 0.30); ctx.lineTo(-0.11, -0.38);
      ctx.arc(0, -0.38, 0.11, Math.PI, 0);
      ctx.lineTo(0.11, 0.02);
      // にぎった 3 本の指
      ctx.arc(0.21, 0.04, 0.10, Math.PI, 0);
      ctx.arc(0.40, 0.09, 0.09, Math.PI, 0);
      ctx.arc(0.56, 0.16, 0.08, Math.PI, 0);
      // 手のひら〜手首
      ctx.lineTo(0.64, 0.46);
      ctx.quadraticCurveTo(0.60, 0.80, 0.34, 0.86);
      ctx.lineTo(0.02, 0.86);
      ctx.quadraticCurveTo(-0.16, 0.80, -0.30, 0.56);
      // 親指
      ctx.quadraticCurveTo(-0.44, 0.34, -0.34, 0.26);
      ctx.quadraticCurveTo(-0.22, 0.20, -0.11, 0.38);
      ctx.closePath();
    };
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 0.12 * s; ctx.shadowOffsetY = 0.04 * s;
    path(); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 0.045; ctx.strokeStyle = 'rgba(40,54,66,0.8)'; path(); ctx.stroke();
    ctx.restore();
  }
  /* 合図の大きさは画面に対して決める（寄っても引いても同じ大きさ） */
  function hintR() { return Math.min(W, H) * 0.085; }
  function gatePt(o) {
    const v = (S.OUT_Y0 + S.OUT_Y1) / 2, r = S.faceR(v);
    return S.project(cam, 0, v, r, o);
  }
  function drawHint(t) {
    if (st.hint < 0.01) return;
    gatePt(P3);
    const gx = P3[0], gy = P3[1], R = hintR() * (0.75 + 0.25 * Math.min(1, cam.F / views.dam.F));
    if (gx < -R || gy < -R || gx > W + R || gy > H + R) return;
    const ph = (t / 1.7) % 1;
    ctx.save();
    for (let k = 0; k < 2; k++) {
      const p = (ph + k * 0.5) % 1;
      ctx.globalAlpha = st.hint * (1 - p) * 0.85;
      ctx.lineWidth = R * 0.085;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(gx, gy, R * (0.72 + 0.55 * p), 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = st.hint;
    const press = Math.max(0, Math.sin(ph * 6.2832));
    drawHand(gx + R * 0.95, gy + R * 1.05, R * 1.25, press);
    ctx.restore();
  }
  /* 「水をなぞってね」：指が水の流れに沿って下流へすべる */
  function drawTraceHint(t) {
    if (st.thint < 0.01) return;
    const R = hintR();
    const s0 = Math.max(-6, Math.min(cv.sig - 30, river.reach() - 60)), s1 = Math.min(river.reach(), s0 + 110);
    if (!(s1 > s0 + 20)) return;
    const ph = (t / 2.4) % 1;
    const e = U.sstep(0, 0.75, ph);
    const s = s0 + (s1 - s0) * e;
    const z = S.zOfS(s), lv = S.riverLv(z);
    S.project(cam, S.riverX(z), (lv === lv ? lv : S.riverBed(z)) + 1, z, P3);
    const x = P3[0], y = P3[1];
    if (x < -R || y < -R || x > W + R || y > H + R) return;
    ctx.save();
    // 通ったあとの光の筋
    ctx.globalAlpha = st.thint * 0.55 * (1 - U.sstep(0.75, 1, ph));
    ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.lineWidth = R * 0.16;
    ctx.beginPath();
    for (let k = 0; k <= 12; k++) {
      const sk = s0 + (s - s0) * k / 12, zk = S.zOfS(sk), lk = S.riverLv(zk);
      S.project(cam, S.riverX(zk), (lk === lk ? lk : S.riverBed(zk)) + 1, zk, P3);
      if (k === 0) ctx.moveTo(P3[0], P3[1]); else ctx.lineTo(P3[0], P3[1]);
    }
    ctx.stroke();
    ctx.globalAlpha = st.thint * (1 - U.sstep(0.8, 1, ph)) * U.sstep(0, 0.08, ph);
    drawHand(x + R * 0.35, y + R * 0.45, R * 1.25, 0.6);
    ctx.restore();
  }

  /* ---------------- 視点（川に沿った注目位置 sig と、全体への引き b） ---------------- */
  const SIG = { dam: -70, d1: 0, d2: 0, d3: 0 };
  let SIG_LIST = null;
  function setupStations() {
    for (const k of ['d1', 'd2', 'd3']) SIG[k] = S.riverS(SHOT_C[k].p[2]);
    SIG_LIST = [['dam', SIG.dam], ['d1', SIG.d1], ['d2', SIG.d2], ['d3', SIG.d3]];
  }
  const cv = {
    sig: -70, sigT: -70, sigV: 0,
    b: 0, bT: 0,
    touch: null,           // 指の状態
    steered: -1e9,         // 最後になぞった時刻（シミュレーション時刻）
    climax: false,         // この放水で引きの絵を見せたか
    follow: -1e9           // 自動で下流へ進めた時刻
  };
  /* sig → 川沿いの切り出し */
  const VA = { ux: 0, uy: 0, F: 1 };
  function pathView(sig, o) {
    const L = SIG_LIST;
    let k = 0;
    while (k < L.length - 2 && sig > L[k + 1][1]) k++;
    let t = (sig - L[k][1]) / (L[k + 1][1] - L[k][1]);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    t = t * t * (3 - 2 * t);
    const a = views[L[k][0]], b = views[L[k + 1][0]];
    o.ux = a.ux + (b.ux - a.ux) * t; o.uy = a.uy + (b.uy - a.uy) * t;
    o.F = Math.exp(Math.log(a.F) + (Math.log(b.F) - Math.log(a.F)) * t);
    return o;
  }
  function viewAt(sig, b, o) {
    pathView(sig, o);
    if (b > 0) {
      const w = views.wide, e = b * b * (3 - 2 * b);
      o.ux += (w.ux - o.ux) * e; o.uy += (w.uy - o.uy) * e;
      o.F = Math.exp(Math.log(o.F) + (Math.log(w.F) - Math.log(o.F)) * e);
    }
    return o;
  }
  function nearestStation(sig, cap) {
    let best = SIG_LIST[0][1], bd = 1e9;
    for (const it of SIG_LIST) {
      if (cap !== undefined && it[1] > cap && it[1] !== SIG_LIST[0][1]) continue;
      const d = Math.abs(it[1] - sig); if (d < bd) { bd = d; best = it[1]; }
    }
    return best;
  }
  function nextStation(sig) {
    for (const it of SIG_LIST) if (it[1] > sig + 8) return it[1];
    return SIG_LIST[SIG_LIST.length - 1][1];
  }
  function prevStation(sig) {
    for (let i = SIG_LIST.length - 1; i >= 0; i--) if (SIG_LIST[i][1] < sig - 8) return SIG_LIST[i][1];
    return SIG_LIST[0][1];
  }
  function canMove() { return bg.shots.length > 1 && bg.shots[1].done; }   // 全体のショットが出来るまでは動かない

  function updateCamera(dt) {
    const now = st.clock;
    const flowing = st.gate > 0.02 || river.activity() > 0.03;
    const reach = river.reach();
    const userRecent = now - cv.steered < 10;
    if (cv.touch && cv.touch.steer) cv.steered = now;
    if (!canMove()) { cv.sigT = SIG.dam; cv.bT = 0; }
    else if (!cv.touch || !cv.touch.steer) {
      // 自動：なぞられないまま水が先へ進んだら、少し待ってから水の先頭を追う
      if (!userRecent && cv.b < 0.5 && st.thintT > 6 && reach > cv.sigT + 40 && now - cv.follow > 7) {
        const nx = nextStation(cv.sigT);
        if (reach > nx - 25 || nx === SIG.d1) { cv.sigT = nx; cv.follow = now; }
      }
      // クライマックス：いちばん下の滝が生まれたら、引いて全体を見せる
      if (!cv.climax && river.alive[2] && river.fall[2] > 0.25 && (!userRecent || cv.sig > SIG.d3 - 30)) {
        cv.climax = true; cv.bT = 1; st.climaxAt = now;
      }
      // 途中で閉じた時も、出た水が下流へ進むのを引いて見せる
      if (!cv.climax && st.target < 0.5 && st.opened && reach > SIG.d1 - 40 && !userRecent && now - st.lastStop > 2.5 && river.activity() > 0.05) {
        cv.climax = true; cv.bT = 1; st.climaxAt = now;
      }
      // すっかり静かになって長く触られなければ、はじめの構図へ戻る
      if (!flowing && now - st.lastAct > 45 && (cv.bT > 0 || cv.sigT !== SIG.dam)) { cv.bT = 0; cv.sigT = SIG.dam; }
    }
    // 追従（速すぎないように）
    const d = cv.sigT - cv.sig;
    let v = d * 1.6;
    const vmax = 70;
    if (v > vmax) v = vmax; else if (v < -vmax) v = -vmax;
    cv.sigV += (v - cv.sigV) * Math.min(1, dt * 4);
    cv.sig += cv.sigV * dt;
    if (Math.abs(cv.sigT - cv.sig) < 0.05 && Math.abs(cv.sigV) < 0.5) { cv.sig = cv.sigT; cv.sigV = 0; }
    const db = cv.bT - cv.b;
    cv.b += Math.sign(db) * Math.min(Math.abs(db), dt / (cv.bT > cv.b ? 3.6 : 1.6));
    viewAt(cv.sig, cv.b, view);
    cam = S.makeCamera(W, H, view);
  }

  /* ---------------- 進行 ---------------- */
  function toggle(auto) {
    if (st.moving) return false;
    if (!auto && st.opened && st.clock - st.lastStop < (st.target > 0.5 ? HOLD_OPEN : HOLD_CLOSED)) return false;
    st.target = st.target > 0.5 ? 0 : 1;
    st.moving = true;
    st.opened = true;
    st.lastAct = st.clock;
    if (st.target > 0.5) { cv.climax = false; st.releaseAt = st.clock; st.thintT = 0; }
    if (Snd) Snd.gate(st.target > 0.5, auto);
    return true;
  }
  /* ダムのあたりを触ったか（画面上で、ダムの外形を広めに取った範囲） */
  const DAM_PTS = [[-190, 186, 160], [190, 186, 160], [-60, 20, 226], [60, 20, 226], [0, 0, 150]];
  function onDam(px, py) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of DAM_PTS) {
      S.project(cam, p[0], p[1], p[2], P3);
      x0 = Math.min(x0, P3[0]); x1 = Math.max(x1, P3[0]); y0 = Math.min(y0, P3[1]); y1 = Math.max(y1, P3[1]);
    }
    const m = Math.min(W, H) * 0.08;
    return px > x0 - m && px < x1 + m && py > y0 - m && py < y1 + m;
  }
  function atDamView() { return cv.b < 0.35 && cv.sig < SIG.dam + 25; }
  function onTap(px, py) {
    if (Snd) Snd.unlock();
    st.lastAct = st.clock;
    // はじまりの構図ではどこを触ってもよい。引いた絵や下流ではダムのあたりを触る
    if (atDamView() || onDam(px, py)) {
      const ok = toggle(false);
      st.taps.push({ x: px, y: py, t: 0, ok: ok });
      if (Snd && !ok) Snd.tick();
      return;
    }
    st.taps.push({ x: px, y: py, t: 0, ok: false });
    // 水を触ったら、そこへ寄る
    if (canMove() && river.reach() > -5) {
      const sN = river.nearestS(cam, px, py, Math.min(W, H) * 0.12, -40, Math.max(-40, river.reach() + 20));
      if (sN === sN) { cv.sigT = nearestStation(sN, sigCap()); cv.bT = 0; cv.steered = st.clock; return; }
    }
    if (Snd) Snd.tick();
  }
  function ptr(e) { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (Snd) Snd.unlock();
    const p = ptr(e);
    if (cv.touch) return;               // 2 本目の指は無視
    cv.touch = { id: e.pointerId, x0: p[0], y0: p[1], x: p[0], y: p[1], sx: p[0], sy: p[1], t0: st.clock, drag: false, steer: false, sig0: cv.sig, done: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    // ゲートが閉じている時にダムを触ったら、触れた瞬間に開く（長押しでも、指がずれても開く）
    if (st.target < 0.5 && !st.moving && (atDamView() || onDam(p[0], p[1]))) { cv.touch.done = true; onTap(p[0], p[1]); }
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    const T = cv.touch;
    if (!T || e.pointerId !== T.id) return;
    const p = ptr(e);
    T.x = p[0]; T.y = p[1];
    if (!T.drag && Math.hypot(T.x - T.x0, T.y - T.y0) > Math.min(W, H) * 0.035) T.drag = true;
  });
  function endTouch(e) {
    const T = cv.touch;
    if (!T || e.pointerId !== T.id) return;
    cv.touch = null;
    if (T.done) return;
    // 短く触った時、またはなぞりにならなかった時（長押しなど）はタップとして扱う
    if (!T.steer && (!T.drag || atDamView() || onDam(T.x0, T.y0))) onTap(T.x0, T.y0);
    else if (T.steer) {
      // 離したら、なぞって向かっていた先にいちばん近い停留所へ。少しでも下流へなぞったら一つは進む
      const cap = sigCap();
      let tg = nearestStation(cv.sigT, cap);
      if (cv.sigT > T.sig0 + 15 && tg <= T.sig0 + 1) { const nx = nextStation(T.sig0); if (nx <= cap) tg = nx; }
      else if (cv.sigT < T.sig0 - 15 && tg >= T.sig0 - 1) tg = prevStation(T.sig0);
      cv.sigT = tg;
      cv.steered = st.clock;
    }
  }
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);
  /* 視点は水の先端より先へは行かない（乾いた川を先に見せない）。いま居る所からは戻れる */
  function sigCap() {
    return Math.max(SIG.dam, Math.min(SIG.d3, Math.max(river.reach() + 45, cv.sig)));
  }
  /* 指でなぞっている間：
     ・なぞった向きを、いま見えている川の流れの向き（画面上）に重ねて、その分だけ下流（逆向きなら上流）へ進む。
       指が水の上を正確に通らなくてもよい
     ・動かさずに水の上を押し続けたら、その場所へ寄る */
  const STEER_K = 380;
  const EAR = [1, 0.3, 0.3, 0.3];        // 画面の短い辺ぶんなぞると進む距離 (m)
  function steer() {
    const T = cv.touch;
    if (!T || !canMove()) return;
    if (T.drag) {
      const s0 = Math.max(0, Math.min(SIG.d3, cv.sig));
      const z0 = S.zOfS(s0), z1 = S.zOfS(s0 + 20);
      S.project(cam, S.riverX(z0), S.riverBed(z0), z0, P3); const ax = P3[0], ay = P3[1];
      S.project(cam, S.riverX(z1), S.riverBed(z1), z1, P3);
      const dx = P3[0] - ax, dy = P3[1] - ay, l = Math.hypot(dx, dy) + 1e-3;
      const m = ((T.x - T.sx) * dx + (T.y - T.sy) * dy) / l;     // 流れの向きの成分 (px)
      T.sx = T.x; T.sy = T.y;
      if (Math.abs(m) > 0.3 || T.steer) {
        if (!T.steer) cv.sigT = cv.sig;
        T.steer = true; st.lastAct = st.clock;
        cv.sigT = Math.max(SIG.dam, Math.min(sigCap(), cv.sigT + m / Math.min(W, H) * STEER_K));
        if (cv.b > 0) cv.bT = 0;
      }
    } else if (st.clock - T.t0 > 0.35 && river.reach() > -5) {
      const sN = river.nearestS(cam, T.x, T.y, Math.min(W, H) * 0.12, SIG.dam + 20, SIG.d3 + 60);
      if (sN === sN) {
        T.steer = true; st.lastAct = st.clock;
        cv.sigT = Math.max(SIG.dam, Math.min(sigCap(), sN));
        if (cv.b > 0) cv.bT = 0;
      }
    }
  }
  // iOS は指を離した時点でないと音を出せない版があるので、そこでも解錠する
  ['pointerup', 'touchend', 'click'].forEach(function (n) {
    window.addEventListener(n, function () { if (Snd) Snd.unlock(); }, { passive: true });
  });
  ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick'].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });
  window.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') onTap(W / 2, H / 2); });
  window.addEventListener('resize', function () { setTimeout(resize, 60); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 250); });

  function step(dt) {
    st.clock += dt;
    const now = st.clock;
    // 開始から AUTO_OPEN 秒で自動放水
    if (!st.opened && now > AUTO_OPEN) toggle(true);
    if (st.moving) {
      const d = st.target > 0.5 ? dt / OPEN_SEC : -dt / CLOSE_SEC;
      st.pos = U.clamp(st.pos + d, 0, 1);
      if (st.pos === st.target) { st.moving = false; st.lastAct = now; st.lastStop = now; if (Snd) Snd.gateStop(st.target > 0.5); }
    }
    const p = st.pos;
    st.gate = p * p * (3 - 2 * p);
    water.update(dt, st.gate, st.q);
    river.update(dt, st.gate, st.q, water);
    // 壁の濡れ：着水が続くと濡れ、止まるとゆっくり乾く
    const wt = water.impact > 0.2 ? 1 : 0;
    st.wet += (wt - st.wet) * Math.min(1, dt * (wt ? 0.09 : 0.02));
    // 合図（ゲート）：はじめ／開いたまま長く触られない時／静かになったあと
    // 合図（なぞる）：水が水路を進んでいるのに、まだなぞっていない時
    const reach = river.reach();
    const tw = st.opened && reach > 12 && reach > cv.sig + 25 && cv.b < 0.5 && now - cv.steered > 8 && !cv.touch && cv.sig < SIG.d3 - 10 ? 1 : 0;
    const idle = now - st.lastAct;
    // 手の合図は一度に一つだけ（なぞる合図が出ている間はゲートの合図を待つ）。引きの絵になってしばらくは眺める時間
    const want = (!st.opened && now > HINT_AT) || (st.opened && !st.moving && idle > (st.target > 0.5 ? 26 : 14) && !cv.touch && !tw && st.thint < 0.05 && now - st.climaxAt > 15) ? 1 : 0;
    st.hint += (want - st.hint) * Math.min(1, dt * (want ? 1.5 : 6));
    if (tw) st.thintT += dt;
    st.thint += (tw - st.thint) * Math.min(1, dt * (tw ? 1.2 : 5));
    steer();
    updateCamera(dt);
    if (Snd) {
      // 視点の近さで、ダムと各滝の音の聞こえ方を決める（引きの絵ではどれも中くらい）
      for (let k = 0; k < 4; k++) {
        const s0 = k === 0 ? SIG.dam : S.riverS(S.DROPS[k - 1].z);
        EAR[k] = cv.b * 0.7 + (1 - cv.b) * (0.3 + 0.7 * Math.exp(-Math.abs(cv.sig - s0) / 110));
      }
      Snd.update(dt, water.flow, water.impact, water.mistAmount(), st.gate, river, EAR);
    }
  }

  /* ---------------- 合成 ---------------- */
  const fxBox = [0, 0, 0, 0], miBox = [0, 0, 0, 0];
  let wetBox = null;
  /* 粒子の外接範囲 bb → バッファ内の整数矩形 box。空なら false */
  function boxOf(bb, cv, box) {
    let x0 = Math.floor(bb[0]) - 2, y0 = Math.floor(bb[1]) - 2, x1 = Math.ceil(bb[2]) + 2, y1 = Math.ceil(bb[3]) + 2;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > cv.width) x1 = cv.width; if (y1 > cv.height) y1 = cv.height;
    if (x1 <= x0 || y1 <= y0) { box[2] = 0; return false; }
    box[0] = x0; box[1] = y0; box[2] = x1 - x0; box[3] = y1 - y0;
    return true;
  }
  /* 低解像度バッファの矩形を本画面の同じ場所へ拡大して重ねる */
  function blit(cv, box) {
    const kx = W / cv.width, ky = H / cv.height;
    ctx.drawImage(cv, box[0], box[1], box[2], box[3], box[0] * kx, box[1] * ky, box[2] * kx, box[3] * ky);
  }
  const NO = params.get('no') || '';
  const prof = params.get('prof') ? new Float64Array(8) : null;
  let tmLast = 0;
  function tm(i) { if (!prof) return; const n = performance.now(); prof[i] += (n - tmLast - prof[i]) * 0.05; tmLast = n; }
  if (prof) window.__prof = prof;
  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!bg.ready) {
      const gsk = ctx.createLinearGradient(0, 0, 0, H);
      gsk.addColorStop(0, '#9fc3e6'); gsk.addColorStop(1, '#6f8f86');
      ctx.fillStyle = gsk; ctx.fillRect(0, 0, W, H);
      return;
    }
    tmLast = performance.now();
    bg.draw(ctx, cam);
    tm(0);
    if (wetC && st.wet > 0.01) {
      ctx.globalAlpha = st.wet;
      const s = cam.F / wetCam.F, ox = cam.cx - s * wetCam.cx, oy = cam.hy - s * wetCam.hy;
      ctx.drawImage(wetC, wetBox[0], wetBox[1], wetBox[2], wetBox[3], ox + wetBox[0] * s, oy + wetBox[1] * s, wetBox[2] * s, wetBox[3] * s);
      ctx.globalAlpha = 1;
    }
    if (NO.indexOf('c') < 0) river.drawChannels(ctx, cam, t);
    tm(1);
    drawBoat(t);
    drawPeople(t);
    if (water.jet.n > 0 && NO.indexOf('s') < 0) water.drawShadows(ctx, cam, SPR);
    drawGates(t);
    drawBirds(t);
    tm(2);

    if (water.active() || river.cf.n > 0) {
      // 本流・しぶき・水路の泡（半分の解像度のバッファに描き、触った範囲だけ拡大して重ねる）
      fxX.setTransform(1, 0, 0, 1, 0, 0);
      if (fxBox[2] > 0) fxX.clearRect(fxBox[0], fxBox[1], fxBox[2], fxBox[3]);
      if (NO.indexOf('f') < 0) {
        river.drawFoam(fxX, cam, fs, SPR);
        water.drawFx(fxX, cam, fs, SPR);
        const a = water.bb, b = river.bb;
        if (b[2] > b[0]) { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); }
        if (boxOf(a, fxC, fxBox)) blit(fxC, fxBox);
      }
      tm(3);
      // 水煙（1/4 解像度）
      miX.setTransform(1, 0, 0, 1, 0, 0);
      if (miBox[2] > 0) miX.clearRect(miBox[0], miBox[1], miBox[2], miBox[3]);
      if (water.mist.n > 0 && NO.indexOf('m') < 0) {
        water.drawMist(miX, cam, ms, SPR);
        if (boxOf(water.bbM, miC, miBox)) {
          blit(miC, miBox);
          // 虹：水煙のある所にだけ、対日点から 42°（主虹）と 51°（副虹）の輪が浮かぶ
          const x = miBox[0], y = miBox[1], w = miBox[2], h = miBox[3];
          if (NO.indexOf('r') < 0) {
          mkX.clearRect(x, y, w, h);
          for (let k = 0; k < 4; k++) mkX.drawImage(miC, x, y, w, h, x, y, w, h);
          rbX.globalCompositeOperation = 'source-over';
          rbX.clearRect(x, y, w, h);
          rbX.save();
          rbX.beginPath(); rbX.rect(x, y, w, h); rbX.clip();
          const a = ms * cam.F / rbImg.kp;
          rbX.setTransform(a, 0, 0, a, ms * (cam.cx + cam.F * rbImg.tx0), ms * (cam.hy - cam.F * rbImg.ty1));
          rbX.drawImage(rbImg, 0, 0);
          rbX.restore();
          rbX.globalCompositeOperation = 'destination-in';
          rbX.drawImage(mkC, x, y, w, h, x, y, w, h);
          ctx.globalCompositeOperation = 'screen';
          blit(rbC, miBox);
          ctx.globalCompositeOperation = 'source-over';
          }
        }
      } else miBox[2] = 0;
      tm(4);
      if (NO.indexOf('d') < 0) water.drawDrops(ctx, cam);
      tm(5);
    }

    // 触った所の小さな波紋
    for (let i = st.taps.length - 1; i >= 0; i--) {
      const tp = st.taps[i];
      const u = tp.t / 0.5;
      if (u >= 1) { st.taps.splice(i, 1); continue; }
      ctx.globalAlpha = (1 - u) * 0.6;
      const m = Math.min(W, H);
      ctx.lineWidth = m * 0.007;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(tp.x, tp.y, m * (0.024 + 0.06 * u), 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawHint(t);
    drawTraceHint(t);
    if (params.get('rb')) { ctx.globalCompositeOperation = 'screen'; const a = cam.F / rbImg.kp; ctx.drawImage(rbImg, cam.cx + cam.F * rbImg.tx0, cam.hy - cam.F * rbImg.ty1, rbImg.width * a, rbImg.height * a); ctx.globalCompositeOperation = 'source-over'; }
  }

  /* ---------------- ループと品質の自動調整 ---------------- */
  let last = performance.now(), ema = 16, slow = 0, fast = 0;
  const perf = { step: 0, draw: 0, frame: 16, n: 0 };
  const qLock = !!params.get('q');
  if (qLock) st.q = parseFloat(params.get('q')) || 1;
  window.__perf = perf;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.016;            // 復帰直後などは飛ばす
    if (dt > 0.05) dt = 0.05;
    ema += (dt * 1000 - ema) * 0.05;
    if ((water.active() || river.cf.n > 0) && !qLock) {
      if (ema > 21) { slow += dt; fast = 0; } else if (ema < 17.5) { fast += dt; slow = 0; }
      if (slow > 1.2 && st.q > 0.4) { st.q = Math.max(0.4, st.q - 0.15); slow = 0; }
      if (fast > 8 && st.q < 1) { st.q = Math.min(1, st.q + 0.05); fast = 0; }
    }
    for (const tp of st.taps) tp.t += dt;
    const c0 = performance.now();
    step(dt, now);
    const c1 = performance.now();
    render(now / 1000);
    const c2 = performance.now();
    perf.step += (c1 - c0 - perf.step) * 0.05; perf.draw += (c2 - c1 - perf.draw) * 0.05; perf.frame = ema; perf.n++;
    requestAnimationFrame(frame);
  }

  resize();
  // 確認用: ?auto=1 ですぐ開く / ?ff=秒 で早送り
  if (params.get('auto')) { st.opened = true; st.target = 1; st.moving = true; }
  const ff = parseFloat(params.get('ff') || '0');
  if (ff > 0) { for (let i = 0; i < ff * 30; i++) step(1 / 30); }
  const ff2 = parseFloat(params.get('ff2') || '0');
  if (ff2 > 0) { st.moving = false; toggle(true); for (let i = 0; i < ff2 * 30; i++) step(1 / 30); }
  requestAnimationFrame(frame);
  window.__bg = bg; window.__st = st; window.__water = water; window.__river = river; window.__cv = cv;
  // 確認用：早送り・ゲート操作・視点
  window.__ff = function (sec) { for (let i = 0; i < sec * 30; i++) step(1 / 30); };
  window.__toggle = function () { return toggle(true); };
  window.__view = function (k) { if (k === 'wide') cv.bT = 1; else { cv.bT = 0; cv.sigT = SIG[k]; } };
})();
