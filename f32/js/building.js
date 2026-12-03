/* ビル建設 — ビル本体：柱（3階分の節）・梁・小梁・デッキプレート・コンクリート床・カーテンウォール・養生ネット・屋上 */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, light = BL.light, sky = BL.sky;

  const XN = [-15, -9, -3, 3, 9, 15], ZN = [-9, -3, 3, 9], NS = 12, SH = 4, SEC = 3;
  const X0 = -15, X1 = 15, Z0 = -9, Z1 = 9, HOLE = 1.75, WOFF = 0.35;
  const B = BL.B = { XN, ZN, NS, SH, SEC, X0, X1, Z0, Z1, HOLE, NSEC: NS / SEC };

  const MAT = BL.B.MAT = {
    col: BL.mat([112, 60, 48]),
    gir: BL.mat([136, 70, 52]),
    sb: BL.mat([142, 80, 60]),
    deck: BL.mat([176, 180, 184]),
    conc: BL.mat([172, 170, 164]),
    edge: BL.mat([150, 148, 142]),
    span: BL.mat([188, 194, 202]),
    mull: BL.mat([214, 218, 224]),
    para: BL.mat([200, 200, 196]),
    pent: BL.mat([210, 210, 204]),
    unit: BL.mat([150, 156, 160]),
    pad: BL.mat([150, 150, 146]),
    found: BL.mat([160, 158, 152])
  };

  /* ---------- 部材の一覧 ---------- */
  const members = [];
  function add(t, x1, y1, z1, x2, y2, z2, w, d, extra) {
    const m = Object.assign({ t, x1, y1, z1, x2, y2, z2, w, d, id: members.length }, extra);
    m.cx = (x1 + x2) / 2; m.cy = (y1 + y2) / 2; m.cz = (z1 + z2) / 2;
    m.len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    members.push(m);
    return m;
  }
  const secCols = [], lvlBeams = [];
  for (let k = 0; k < NS / SEC; k++) {
    const list = [];
    for (let i = 0; i < XN.length; i++) for (let j = 0; j < ZN.length; j++) {
      list.push(add('C', XN[i], k * SEC * SH, ZN[j], XN[i], (k + 1) * SEC * SH, ZN[j], 0.55, 0.55, { sec: k, s0: k * SEC, s1: k * SEC + SEC - 1, i, j }));
    }
    secCols.push(list);
  }
  for (let L = 1; L <= NS; L++) {
    const list = [], y = L * SH - 0.35, s = L - 1;
    for (let j = 0; j < ZN.length; j++) for (let i = 0; i < XN.length - 1; i++) list.push(add('G', XN[i], y, ZN[j], XN[i + 1], y, ZN[j], 0.3, 0.7, { s0: s, s1: s, lvl: L }));
    for (let i = 0; i < XN.length; i++) for (let j = 0; j < ZN.length - 1; j++) list.push(add('G', XN[i], y, ZN[j], XN[i], y, ZN[j + 1], 0.3, 0.7, { s0: s, s1: s, lvl: L }));
    for (let i = 0; i < XN.length - 1; i++) for (let j = 0; j < ZN.length - 1; j++) {
      if (i === 2 && j === 1) continue;
      const zm = (ZN[j] + ZN[j + 1]) / 2;
      list.push(add('S', XN[i] + 0.15, y + 0.12, zm, XN[i + 1] - 0.15, y + 0.12, zm, 0.2, 0.45, { s0: s, s1: s, lvl: L }));
    }
    lvlBeams.push(list);
  }
  B.members = members; B.secCols = secCols; B.lvlBeams = lvlBeams;
  /* 階ごとの部材（柱は階ごとの切れはし） */
  const storyM = [];
  for (let s = 0; s < NS; s++) storyM.push([]);
  for (const m of members) for (let s = m.s0; s <= m.s1; s++) storyM[s].push(m);

  /* 床のベイ（クレーンから近い順） */
  const BAYS = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) BAYS.push({ i, j, x0: XN[i], x1: XN[i + 1], z0: ZN[j], z1: ZN[j + 1], hole: i === 2 && j === 1 });
  BAYS.sort((a, b) => Math.hypot((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2) - Math.hypot((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2));

  /* 外周のパネル（正面 → 東 → 裏 → 西） */
  const PER = [];
  for (let i = 0; i < 5; i++) PER.push({ f: 0, a0: XN[i], a1: XN[i + 1] });          /* 南 z=Z0 */
  for (let j = 0; j < 3; j++) PER.push({ f: 1, a0: ZN[j], a1: ZN[j + 1] });          /* 東 x=X1 */
  for (let i = 4; i >= 0; i--) PER.push({ f: 2, a0: XN[i + 1], a1: XN[i] });        /* 北 z=Z1 */
  for (let j = 2; j >= 0; j--) PER.push({ f: 3, a0: ZN[j + 1], a1: ZN[j] });        /* 西 x=X0 */
  const NP = PER.length;
  /* 面の上の点 (a: 面に沿った座標, y) → 世界 */
  function fpt(f, a, y, out) {
    if (f === 0) { out[0] = a; out[1] = y; out[2] = Z0 - WOFF; }
    else if (f === 1) { out[0] = X1 + WOFF; out[1] = y; out[2] = a; }
    else if (f === 2) { out[0] = a; out[1] = y; out[2] = Z1 + WOFF; }
    else { out[0] = X0 - WOFF; out[1] = y; out[2] = a; }
    return out;
  }
  const FN = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
  function faceVisible(f) {
    if (f === 0) return cam.z < Z0 - WOFF;
    if (f === 1) return cam.x > X1 + WOFF;
    if (f === 2) return cam.z > Z1 + WOFF;
    return cam.x < X0 - WOFF;
  }

  /* ---------- 状態 ---------- */
  function Building() { this.reset(); }
  B.Building = Building;
  Building.prototype.reset = function () {
    this.mp = new Float32Array(members.length);       /* 0=まだ, 0〜1=入るところ, 1=取り付け済み */
    this.mGo = new Uint8Array(members.length);         /* 1=入りはじめた */
    this.deck = new Float32Array(NS + 1);              /* 床ごとのデッキの進み 0〜1 */
    this.conc = new Float32Array(NS + 1);              /* コンクリート 0〜1（0番は地上の床） */
    this.wall = new Float32Array(NS);                  /* 階ごとの外壁パネルの数 0〜NP */
    this.net = new Float32Array(NS);                   /* 養生ネット 0〜1 */
    this.lit = new Float32Array(NS * NP);              /* 窓の明かり */
    this.litT = new Float32Array(NS * NP);
    this.roof = 0;                                     /* 屋上の仕上げ 0〜1 */
    this.flag = 0;                                     /* 最後の梁の飾り（上棟） */
    this.hidden = -1;                                  /* クレーンが運んでいる部材（まだ描かない） */
    this.topY = 0;
  };
  Building.prototype.copyFrom = function (o) {
    this.mp.set(o.mp); this.deck.set(o.deck); this.conc.set(o.conc); this.wall.set(o.wall); this.net.set(o.net);
    this.lit.set(o.lit); this.roof = o.roof; this.flag = o.flag; this.hidden = o.hidden;
  };
  /* 部材を入れはじめる（delay 秒後に上から入る） */
  Building.prototype.start = function (i, delay) { if (!this.mGo[i]) { this.mGo[i] = 1; this.mp[i] = -(delay || 0) * 3; } };
  Building.prototype.set = function (i) { this.mGo[i] = 1; this.mp[i] = 1; };
  Building.prototype.update = function (dt) {
    const mp = this.mp;
    for (let i = 0; i < mp.length; i++) if (this.mGo[i] && mp[i] < 1) { mp[i] += dt * 3; if (mp[i] > 1) mp[i] = 1; }
    for (let i = 0; i < this.lit.length; i++) this.lit[i] = U.approach(this.lit[i], this.litT[i], 3.2, dt);
    /* いちばん上の高さ */
    let top = 0;
    for (const m of members) if (mp[m.id] > 0 && m.y2 > top) top = m.y2;
    this.topY = top;
  };
  Building.prototype.storyFull = function (s) {
    /* 外壁が全部つき、上の床もできた階は中を描かない */
    return this.wall[s] >= NP && this.conc[s + 1] >= 1;
  };

  /* ---------- 部材の描画 ---------- */
  const lineRun = { on: false, col: '', w: 0 };
  function flushLines(ctx) { if (lineRun.on) { ctx.stroke(); lineRun.on = false; } }
  function memberMat(m) { return m.t === 'C' ? MAT.col : m.t === 'G' ? MAT.gir : MAT.sb; }
  /* 取り付けた部材（軸にそろった箱）。p: 入るところの進み */
  function drawMemberPiece(ctx, m, y0, y1, p) {
    const drop = p < 1 ? (1 - p) * (1 - p) * 2.2 : 0;
    const a = p < 1 ? U.sat(p * 2.5) : 1;
    const d = cam.depth(m.cx, (y0 + y1) / 2 + drop, m.cz);
    if (d < cam.near) return;
    const px = Math.max(m.w, m.t === 'C' ? m.w : m.d * 0.7) * cam.f / d;
    const mat = memberMat(m);
    if (px < 3.2 && a >= 1) {
      /* 遠いときは線でまとめて描く */
      const col = mat.c[m.t === 'C' ? 4 : 2], w = Math.max(0.8, px);
      if (!lineRun.on || lineRun.col !== col || Math.abs(lineRun.w - w) > 0.6) {
        flushLines(ctx);
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.beginPath();
        lineRun.on = true; lineRun.col = col; lineRun.w = w;
      }
      if (m.t === 'C') BL.line(ctx, m.x1, y0, m.z1, m.x1, y1, m.z1);
      else BL.line(ctx, m.x1, m.y1 + drop, m.z1, m.x2, m.y2 + drop, m.z2);
      return;
    }
    flushLines(ctx);
    if (a < 1) ctx.globalAlpha = a;
    const hw = m.w / 2, hd = m.d / 2;
    if (m.t === 'C') BL.aabb(ctx, m.x1 - hw, y0 + drop, m.z1 - hw, m.x1 + hw, y1 + drop, m.z1 + hw, mat);
    else if (m.x1 !== m.x2) BL.aabb(ctx, m.x1, m.y1 - hd + drop, m.z1 - hw, m.x2, m.y1 + hd + drop, m.z1 + hw, mat);
    else BL.aabb(ctx, m.x1 - hw, m.y1 - hd + drop, m.z1, m.x1 + hw, m.y1 + hd + drop, m.z2, mat);
    /* H形鋼のウェブの影（近いとき） */
    if (m.t !== 'C' && px > 7) {
      ctx.fillStyle = 'rgba(30,14,10,0.35)'; ctx.beginPath();
      const yy0 = m.y1 - hd * 0.72 + drop, yy1 = m.y1 + hd * 0.72 + drop;
      if (m.x1 !== m.x2) {
        const zf = cam.z < m.z1 ? m.z1 - hw - 0.01 : m.z1 + hw + 0.01;
        BL.quad(ctx, m.x1, yy0, zf, m.x2, yy0, zf, m.x2, yy1, zf, m.x1, yy1, zf);
      } else {
        const xf = cam.x > m.x1 ? m.x1 + hw + 0.01 : m.x1 - hw - 0.01;
        BL.quad(ctx, xf, yy0, m.z1, xf, yy0, m.z2, xf, yy1, m.z2, xf, yy1, m.z1);
      }
      ctx.fill();
    }
    if (a < 1) ctx.globalAlpha = 1;
  }
  /* 吊っている部材など、向きが自由な部材（端点から） */
  const A3 = [0, 0, 0], B3 = [0, 0, 0], E3 = [0, 0, 0];
  BL.drawFreeMember = function (ctx, t, x1, y1, z1, x2, y2, z2, w, d, alpha) {
    const hx = (x2 - x1) / 2, hy = (y2 - y1) / 2, hz = (z2 - z1) / 2;
    A3[0] = hx; A3[1] = hy; A3[2] = hz;
    let bx = -hz, bz = hx, bl = Math.hypot(bx, bz);
    if (bl < 1e-4) { bx = 1; bz = 0; bl = 1; }
    B3[0] = bx / bl * w / 2; B3[1] = 0; B3[2] = bz / bl * w / 2;
    /* e = a × b（長さ d/2） */
    let ex = hy * B3[2] - hz * B3[1], ey = hz * B3[0] - hx * B3[2], ez = hx * B3[1] - hy * B3[0];
    const el = Math.hypot(ex, ey, ez) || 1;
    if (ey < 0) { ex = -ex; ey = -ey; ez = -ez; }
    E3[0] = ex / el * d / 2; E3[1] = ey / el * d / 2; E3[2] = ez / el * d / 2;
    const mat = t === 'C' ? MAT.col : t === 'G' ? MAT.gir : MAT.sb;
    BL.obox(ctx, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, A3, B3, E3, mat.base, alpha);
  };
  B.memberMat = memberMat;

  /* ---------- 床 ---------- */
  const P = new Float64Array(30);
  function slabBay(ctx, b, y) {
    if (!b.hole) { BL.quad(ctx, b.x0, y, b.z0, b.x1, y, b.z0, b.x1, y, b.z1, b.x0, y, b.z1); return; }
    const h = HOLE;
    BL.quad(ctx, b.x0, y, b.z0, b.x1, y, b.z0, b.x1, y, -h, b.x0, y, -h);
    BL.quad(ctx, b.x0, y, h, b.x1, y, h, b.x1, y, b.z1, b.x0, y, b.z1);
    BL.quad(ctx, b.x0, y, -h, -h, y, -h, -h, y, h, b.x0, y, h);
    BL.quad(ctx, h, y, -h, b.x1, y, -h, b.x1, y, h, h, y, h);
  }
  Building.prototype.drawSlab = function (ctx, L) {
    const dp = this.deck[L], cp = this.conc[L];
    if (dp <= 0) return;
    const y = L * SH, top = cam.y > y + 0.15, yy = top ? y + 0.15 : y - 0.02;
    const nd = Math.min(15, Math.ceil(dp * 15 - 1e-6)), nc = Math.min(15, Math.ceil(cp * 15 - 1e-6));
    const deckC = top ? MAT.deck.c[2] : MAT.deck.c[3], concC = top ? MAT.conc.c[2] : MAT.deck.c[3];
    /* デッキ */
    if (nd > nc || !top) {
      ctx.fillStyle = deckC; ctx.beginPath();
      for (let i = top ? nc : 0; i < nd; i++) slabBay(ctx, BAYS[i], yy);
      ctx.fill();
      /* デッキの波（近いとき） */
      if (top && cam.k(cam.depth(0, y, 0)) > 9) {
        ctx.strokeStyle = 'rgba(80,90,100,0.18)'; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = nc; i < nd; i++) { const b = BAYS[i]; for (let z = b.z0 + 0.6; z < b.z1; z += 0.6) BL.line(ctx, b.x0, yy + 0.01, z, b.x1, yy + 0.01, z); }
        ctx.stroke();
      }
    }
    if (top && nc > 0) {
      ctx.fillStyle = concC; ctx.beginPath();
      for (let i = 0; i < nc; i++) slabBay(ctx, BAYS[i], yy);
      ctx.fill();
    }
    /* 床の厚み（外周の見える面） */
    if (dp >= 1) {
      const ec = cp > 0.99 ? MAT.edge : MAT.deck;
      if (cam.z < Z0) { ctx.fillStyle = ec.c[5]; ctx.beginPath(); BL.quad(ctx, X0, y - 0.05, Z0, X1, y - 0.05, Z0, X1, y + 0.15, Z0, X0, y + 0.15, Z0); ctx.fill(); }
      if (cam.x > X1) { ctx.fillStyle = ec.c[0]; ctx.beginPath(); BL.quad(ctx, X1, y - 0.05, Z0, X1, y - 0.05, Z1, X1, y + 0.15, Z1, X1, y + 0.15, Z0); ctx.fill(); }
      if (cam.x < X0) { ctx.fillStyle = ec.c[1]; ctx.beginPath(); BL.quad(ctx, X0, y - 0.05, Z0, X0, y - 0.05, Z1, X0, y + 0.15, Z1, X0, y + 0.15, Z0); ctx.fill(); }
    }
  };
  /* 地上の床・基礎 */
  Building.prototype.drawGroundFloor = function (ctx) {
    const cp = this.conc[0];
    /* 柱の足もと（アンカーの台） */
    if (cp < 1) {
      for (let i = 0; i < XN.length; i++) for (let j = 0; j < ZN.length; j++) {
        const x = XN[i], z = ZN[j];
        BL.aabb(ctx, x - 0.7, 0, z - 0.7, x + 0.7, 0.12, z + 0.7, MAT.pad);
      }
    }
    if (cp > 0) {
      const n = Math.min(15, Math.ceil(cp * 15 - 1e-6));
      ctx.fillStyle = MAT.found.c[2]; ctx.beginPath();
      for (let i = 0; i < n; i++) slabBay(ctx, BAYS[i], 0.14);
      ctx.fill();
    }
  };

  /* ---------- 外壁（カーテンウォール） ---------- */
  const fp = [0, 0, 0], fq = [0, 0, 0], fp1 = [0, 0, 0], fp2 = [0, 0, 0];
  let glassGrad = [null, null, null, null];
  function makeGlassGrad(ctx, f, topY) {
    /* 面の上下で空の映りこみを変える */
    const a = f === 0 || f === 2 ? 0 : 0;
    fpt(f, a, 0, fp); if (!cam.p(fp[0], fp[1], fp[2])) return null;
    const y0 = cam.sy;
    fpt(f, a, Math.max(topY, 8), fp); if (!cam.p(fp[0], fp[1], fp[2])) return null;
    const y1 = cam.sy;
    const n = FN[f];
    /* 斜めから見るほど空がよく映る */
    const vx = cam.x - fp[0], vz = cam.z - fp[2], vl = Math.hypot(vx, vz) || 1;
    const graze = 1 - Math.abs((vx * n[0] + vz * n[2]) / vl);
    const refl = 0.35 + 0.4 * graze;
    const base = [40, 62, 78];
    const skyTop = U.mix(sky.zen, sky.hor, 0.4), skyLow = U.mix(sky.hor, [90, 96, 100], 0.55);
    const sh = light.shade([255, 255, 255], n[0], 0, n[2], [0, 0, 0]);
    const amb = U.sat((sh[0] + sh[1] + sh[2]) / 3 / 255);
    const cTop = U.mix(base, skyTop, refl), cBot = U.mix(U.mul(base, 0.8), skyLow, refl * 0.8);
    const gr = ctx.createLinearGradient(0, y1, 0, y0);
    gr.addColorStop(0, U.css(U.mul(cTop, 0.75 + 0.25 * amb)));
    gr.addColorStop(1, U.css(U.mul(cBot, 0.7 + 0.3 * amb)));
    return gr;
  }
  /* 1枚のパネル（階 s、外周の番号 k） */
  Building.prototype.panel = function (ctx, s, k, alpha) {
    const pe = PER[k], f = pe.f, y = s * SH;
    const ys0 = y - 0.25, ys1 = y + 0.75, yv1 = y + SH - 0.25;
    const lit = this.lit[s * NP + k];
    /* 腰の帯（スパンドレル） */
    const n = FN[f], ni = f === 0 ? 5 : f === 1 ? 0 : f === 2 ? 4 : 1;
    ctx.fillStyle = MAT.span.c[ni];
    ctx.beginPath();
    const p1 = fp1, p2 = fp2;
    fpt(f, pe.a0, ys0, p1); fpt(f, pe.a1, ys0, p2);
    fpt(f, pe.a1, ys1, fp); fpt(f, pe.a0, ys1, fq);
    BL.quad(ctx, p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], fp[0], fp[1], fp[2], fq[0], fq[1], fq[2]);
    ctx.fill();
    /* ガラス */
    fpt(f, pe.a0, ys1, p1); fpt(f, pe.a1, ys1, p2);
    fpt(f, pe.a1, yv1, fp); fpt(f, pe.a0, yv1, fq);
    ctx.beginPath();
    BL.quad(ctx, p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], fp[0], fp[1], fp[2], fq[0], fq[1], fq[2]);
    ctx.fillStyle = glassGrad[f] || 'rgb(60,80,96)';
    ctx.fill();
    if (lit > 0.01) {
      const warm = U.hash(s * 31 + k * 7) < 0.35;
      ctx.fillStyle = warm ? 'rgba(255,222,164,' + (lit * 0.95).toFixed(3) + ')' : 'rgba(236,242,255,' + (lit * 0.95).toFixed(3) + ')';
      ctx.fill();
    }
    void n; void alpha;
  };
  /* 1つの面をまるごと（腰の帯とガラス）、明かりは区画ごと */
  const FACE_A = [[X0, X1], [Z0, Z1], [X1, X0], [Z1, Z0]];
  Building.prototype.faceStrip = function (ctx, s, f) {
    const y = s * SH, ys0 = y - 0.25, ys1 = y + 0.75, yv1 = y + SH - 0.25;
    const a0 = FACE_A[f][0], a1 = FACE_A[f][1];
    const ni = f === 0 ? 5 : f === 1 ? 0 : f === 2 ? 4 : 1;
    ctx.fillStyle = MAT.span.c[ni];
    ctx.beginPath();
    fpt(f, a0, ys0, fp1); fpt(f, a1, ys0, fp2); fpt(f, a1, ys1, fp); fpt(f, a0, ys1, fq);
    BL.quad(ctx, fp1[0], fp1[1], fp1[2], fp2[0], fp2[1], fp2[2], fp[0], fp[1], fp[2], fq[0], fq[1], fq[2]);
    ctx.fill();
    ctx.fillStyle = glassGrad[f] || 'rgb(60,80,96)';
    ctx.beginPath();
    fpt(f, a0, ys1, fp1); fpt(f, a1, ys1, fp2); fpt(f, a1, yv1, fp); fpt(f, a0, yv1, fq);
    BL.quad(ctx, fp1[0], fp1[1], fp1[2], fp2[0], fp2[1], fp2[2], fp[0], fp[1], fp[2], fq[0], fq[1], fq[2]);
    ctx.fill();
    for (let k = 0; k < NP; k++) {
      const pe = PER[k];
      if (pe.f !== f) continue;
      const lit = this.lit[s * NP + k];
      if (lit <= 0.01) continue;
      const warm = U.hash(s * 31 + k * 7) < 0.35;
      ctx.fillStyle = warm ? 'rgba(255,222,164,' + (lit * 0.95).toFixed(3) + ')' : 'rgba(236,242,255,' + (lit * 0.95).toFixed(3) + ')';
      ctx.beginPath();
      fpt(f, pe.a0, ys1, fp1); fpt(f, pe.a1, ys1, fp2); fpt(f, pe.a1, yv1, fp); fpt(f, pe.a0, yv1, fq);
      BL.quad(ctx, fp1[0], fp1[1], fp1[2], fp2[0], fp2[1], fp2[2], fp[0], fp[1], fp[2], fq[0], fq[1], fq[2]);
      ctx.fill();
    }
  };
  /* 縦の方立て（近いとき） */
  Building.prototype.mullions = function (ctx, s, f, k0, k1) {
    const y = s * SH;
    for (let k = k0; k < k1; k++) {
      const pe = PER[k];
      if (pe.f !== f) continue;
      const n = 4;
      for (let i = 0; i <= n; i++) {
        const a = pe.a0 + (pe.a1 - pe.a0) * i / n;
        fpt(f, a, y + 0.75, fp); fpt(f, a, y + SH - 0.25, fq);
        BL.line(ctx, fp[0], fp[1], fp[2], fq[0], fq[1], fq[2]);
      }
    }
  };

  /* ---------- 階ごとの描画 ---------- */
  const pool = [];
  let np = 0;
  function item(d, k, a, b, o) {
    let it = pool[np];
    if (!it) { it = { d: 0, k: 0, a: 0, b: 0, o: null }; pool[np] = it; }
    np++;
    it.d = d; it.k = k; it.a = a; it.b = b; it.o = o;
    return it;
  }
  const sortBuf = [];
  const byDepth = (p, q) => q.d - p.d;

  /* extras: [{s, d, draw(ctx)}]（クレーンのマストなど、階に入るもの） */
  Building.prototype.drawStory = function (ctx, s, extras) {
    np = 0; sortBuf.length = 0;
    const full = this.storyFull(s);
    if (!full) {
      for (const m of storyM[s]) {
        const p = this.mp[m.id];
        if (p <= 0 || m.id === this.hidden) continue;
        const y0 = m.t === 'C' ? Math.max(m.y1, s * SH) : m.y1, y1 = m.t === 'C' ? Math.min(m.y2, (s + 1) * SH) : m.y2;
        sortBuf.push(item(cam.depth(m.cx, (y0 + y1) / 2, m.cz), 1, m.id, s, null));
      }
      for (const e of extras) if (e.s === s) sortBuf.push(item(e.d, 2, 0, 0, e));
    }
    sortBuf.sort(byDepth);
    for (const it of sortBuf) {
      if (it.k === 1) {
        const m = members[it.a];
        const y0 = m.t === 'C' ? Math.max(m.y1, s * SH) : m.y1, y1 = m.t === 'C' ? Math.min(m.y2, (s + 1) * SH) : m.y2;
        drawMemberPiece(ctx, m, y0, y1, this.mp[it.a]);
      } else { flushLines(ctx); it.o.draw(ctx); }
    }
    flushLines(ctx);
    /* 外壁 */
    const nw = this.wall[s];
    if (nw >= NP) {
      /* 全部ついた階は面ごとに1枚で描き、明かりのついた区画だけ重ねる */
      for (let f = 0; f < 4; f++) if (faceVisible(f)) this.faceStrip(ctx, s, f);
    } else if (nw > 0) {
      const kmax = Math.floor(nw);
      for (let k = 0; k < Math.min(NP, kmax); k++) if (faceVisible(PER[k].f)) this.panel(ctx, s, k, 1);
    }
    if (nw > 0) {
      const kmax = Math.floor(nw);
      if (cam.k(cam.depth(X1, s * SH, Z0)) * 1.5 > 7) {
        ctx.strokeStyle = MAT.mull.c[2]; ctx.lineWidth = 1; ctx.beginPath();
        for (let f = 0; f < 4; f++) if (faceVisible(f)) this.mullions(ctx, s, f, 0, Math.min(NP, kmax));
        ctx.stroke();
      }
    }
    /* 養生ネット */
    const nt = this.net[s];
    if (nt > 0.01) {
      ctx.fillStyle = 'rgba(54,84,76,' + (0.32 * nt).toFixed(3) + ')';
      ctx.beginPath();
      const y0 = s * SH + 0.2, y1 = (s + 1) * SH + 0.3;
      for (let f = 0; f < 4; f++) {
        if (!faceVisible(f)) continue;
        /* 外壁がついたパネルにはかけない */
        for (let k = Math.floor(nw); k < NP; k++) {
          const pe = PER[k]; if (pe.f !== f) continue;
          fpt(f, pe.a0, y0, fp); fpt(f, pe.a1, y1, fq);
          if (f === 0 || f === 2) BL.quad(ctx, fp[0], y0, fp[2] - (f === 0 ? 0.25 : -0.25), fq[0], y0, fp[2] - (f === 0 ? 0.25 : -0.25), fq[0], y1, fp[2] - (f === 0 ? 0.25 : -0.25), fp[0], y1, fp[2] - (f === 0 ? 0.25 : -0.25));
          else BL.quad(ctx, fp[0] + (f === 1 ? 0.25 : -0.25), y0, fp[2], fp[0] + (f === 1 ? 0.25 : -0.25), y0, fq[2], fp[0] + (f === 1 ? 0.25 : -0.25), y1, fq[2], fp[0] + (f === 1 ? 0.25 : -0.25), y1, fp[2]);
        }
      }
      ctx.fill();
    }
  };

  /* 屋上 */
  Building.prototype.drawRoof = function (ctx) {
    const r = this.roof;
    if (r <= 0) return;
    const y = NS * SH + 0.15, ph = 1.1 * U.sat(r * 3);
    if (ph > 0.02) {
      /* パラペット（手前と東の面だけ見える） */
      BL.aabb(ctx, X0 - WOFF, y, Z0 - WOFF, X1 + WOFF, y + ph, Z0 - WOFF + 0.3, MAT.para);
      BL.aabb(ctx, X1 + WOFF - 0.3, y, Z0 - WOFF, X1 + WOFF, y + ph, Z1 + WOFF, MAT.para);
      BL.aabb(ctx, X0 - WOFF, y, Z1 + WOFF - 0.3, X1 + WOFF, y + ph, Z1 + WOFF, MAT.para);
      BL.aabb(ctx, X0 - WOFF, y, Z0 - WOFF, X0 - WOFF + 0.3, y + ph, Z1 + WOFF, MAT.para);
    }
    const pr = U.sat(r * 2 - 0.5);
    if (pr > 0.01) {
      const hh = 4.5 * pr;
      BL.aabb(ctx, -12, y, 2, -5, y + hh, 8, MAT.pent);
      BL.aabb(ctx, 6, y, 3, 9, y + 2.2 * pr, 7, MAT.unit);
      BL.aabb(ctx, 10, y, 3, 13, y + 2.2 * pr, 7, MAT.unit);
    }
  };

  /* ビル全体（下から・上から、カメラの高さで並べかえる） */
  Building.prototype.draw = function (ctx, extras) {
    for (let f = 0; f < 4; f++) glassGrad[f] = faceVisible(f) ? makeGlassGrad(ctx, f, NS * SH) : null;
    this.drawGroundFloor(ctx);
    let topS = -1;
    for (let s = NS - 1; s >= 0; s--) {
      if (this.wall[s] > 0 || this.deck[s + 1] > 0 || this.net[s] > 0) { topS = s; break; }
      let any = false;
      for (const m of storyM[s]) if (this.mp[m.id] > 0) { any = true; break; }
      if (any) { topS = s; break; }
    }
    for (const e of extras) if (e.s > topS && e.s < NS) topS = Math.max(topS, e.s);
    const E = cam.y;
    const kE = Math.floor(E / SH);
    const hiBelow = Math.min(kE - 1, topS);
    for (let s = 0; s <= hiBelow; s++) { if (s > 0) this.drawSlab(ctx, s); this.drawStory(ctx, s, extras); }
    for (let s = topS; s > Math.max(kE, -1); s--) { this.drawSlab(ctx, s + 1); this.drawStory(ctx, s, extras); }
    if (kE >= 0 && kE <= topS) {
      if (kE > 0) this.drawSlab(ctx, kE);
      this.drawSlab(ctx, kE + 1);
      this.drawStory(ctx, kE, extras);
    }
    if (kE > topS) this.drawSlab(ctx, topS + 1);
    if (topS === NS - 1) this.drawRoof(ctx);
  };

  /* 影（地面）：外壁のある部分は箱、ほかは床板と柱の線 */
  Building.prototype.shadows = function (ctx) {
    const L = light.L; if (L[1] < 0.03) return;
    let wTop = 0;
    for (let s = 0; s < NS; s++) if (this.wall[s] >= NP) wTop = (s + 1) * SH; else break;
    if (wTop > 0) BL.boxShadow(ctx, X0 - WOFF, Z0 - WOFF, X1 + WOFF, Z1 + WOFF, 0, wTop + (wTop >= NS * SH ? 1.2 * U.sat(this.roof * 3) : 0));
    const kx = -L[0] / L[1], kz = -L[2] / L[1];
    for (let Lv = 1; Lv <= NS; Lv++) {
      if (this.deck[Lv] < 1) continue;
      const y = Lv * SH;
      if (y <= wTop) continue;
      const ox = kx * y, oz = kz * y;
      BL.quad(ctx, X0 + ox, 0.1, Z0 + oz, X1 + ox, 0.1, Z0 + oz, X1 + ox, 0.1, Z1 + oz, X0 + ox, 0.1, Z1 + oz);
    }
  };
  Building.prototype.shadowLines = function (ctx) {
    const L = light.L; if (L[1] < 0.03) return;
    const kx = -L[0] / L[1], kz = -L[2] / L[1];
    for (const m of members) {
      if (this.mp[m.id] < 1 || m.id === this.hidden) continue;
      if (m.t === 'S') continue;
      BL.line(ctx, m.x1 + kx * m.y1, 0.1, m.z1 + kz * m.y1, m.x2 + kx * m.y2, 0.1, m.z2 + kz * m.y2);
    }
  };

  /* 夜：明かりのにじみ（加算） */
  Building.prototype.drawGlow = function (ctx) {
    if (sky.night < 0.05) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    let any = false;
    for (let s = 0; s < NS; s++) {
      for (let k = 0; k < NP; k++) {
        const l = this.lit[s * NP + k];
        if (l < 0.3 || this.wall[s] <= k || !faceVisible(PER[k].f)) continue;
        const pe = PER[k], y = s * SH;
        fpt(pe.f, pe.a0, y + 0.75, fp); fpt(pe.f, pe.a1, y + SH - 0.25, fq);
        if (pe.f === 0 || pe.f === 2) BL.quad(ctx, fp[0], fp[1], fp[2], fq[0], fp[1], fp[2], fq[0], fq[1], fp[2], fp[0], fq[1], fp[2]);
        else BL.quad(ctx, fp[0], fp[1], fp[2], fp[0], fp[1], fq[2], fp[0], fq[1], fq[2], fp[0], fq[1], fp[2]);
        any = true;
      }
    }
    if (any) { ctx.fillStyle = 'rgba(255,226,170,' + (0.22 * sky.night).toFixed(3) + ')'; ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  };

  B.PER = PER; B.NP = NP; B.BAYS = BAYS; B.fpt = fpt; B.faceVisible = faceVisible;
})(window);
