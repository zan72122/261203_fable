/* ビル建設 — 進行：更地 → 吊り上げ → タイムラプス（何階も・クレーンがのぼる・壁と窓）→ 上棟 → 夕方の明かり → 更地の写真と見比べ */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, sky = BL.sky, B = BL.B, D = U.DEG, A = BL.audio;
  const SH = B.SH, NS = B.NS, NP = B.NP;

  /* ---------- カメラの構図 ---------- */
  const SHOT = {
    wide: { tx: 0, ty: 41, tz: 2, yaw: -33 * D, pitch: 1.2 * D, dist: 142 },
    play: { tx: -4, ty: 17, tz: -8, yaw: -29 * D, pitch: -9 * D, dist: 86 }
  };
  const FOV = 48 * D;

  function makeWorld() {
    return { t: 0, tod: 0.04, cloudT: 0, bld: new B.Building(), crane: new BL.Crane(), site: new BL.Site(), load: null };
  }

  const G = BL.game = {};
  G.init = function () { G.reset(); };
  G.reset = function () {
    G.w = makeWorld();
    G.w0 = null;
    G.time = 0;
    G.phase = 'intro';
    G.rig = Object.assign({}, SHOT.wide);
    G.rigT = Object.assign({}, SHOT.wide);
    G.lift = null; G.plan = makePlan(); G.pi = 0;
    G.wait = 0; G.waitTap = true; G.boost = 0; G.lapse = 0; G.idle = 0; G.queued = false;
    G.pops = []; G.tickT = 0;
    G.flash = 0; G.photo = { cv: null, taken: false, k: 0, peek: 0 };
    G.cmp = { on: 0, a: 0, x: 0.5, drag: false, auto: false, shown: false, t: 0 };
    G.replay = { a: 0, t: 0 };
    G.hint = null; G.fade = 1;
    G.eveT = 0; G.topOutT = -1; G.litN = 0; G.lightT = 0;
    G.progress = 0;
    const cr = G.w.crane;
    /* はじめのクレーンの向き：置き場のほうへジブを下ろして待っている */
    cr.th = 222 * D; cr.R = 19; cr.hy = 16; cr.solve();
    G.w.bld.deck[0] = 0;
    sky.setTod(G.w.tod);
  };

  /* ---------- 段取り（建て方の順番） ---------- */
  function makePlan() {
    const P = [];
    const cols0 = B.secCols[0];
    const colA = cols0[2 * 4 + 0], colB = cols0[3 * 4 + 0];
    const beamAB = B.lvlBeams[0][2];
    P.push({ k: 'lift', lead: colA.id, batch: [], src: 'c1', dur: 8.5, manual: 1 });
    P.push({ k: 'lift', lead: colB.id, batch: [], src: 'c2', dur: 6.0, manual: 1 });
    P.push({ k: 'lift', lead: beamAB.id, batch: [], src: 'b1', dur: 5.5, manual: 1 });
    let n = 0;
    const durOf = () => Math.max(1.7, 3.2 - n++ * 0.13);
    for (let k = 0; k < B.NSEC; k++) {
      const cols = B.secCols[k].map((m) => m.id).filter((id) => id !== colA.id && id !== colB.id);
      /* 手前の柱を先頭に */
      cols.sort((a, b) => dFront(B.members[a]) - dFront(B.members[b]));
      P.push({ k: 'lift', lead: cols[0], batch: cols.slice(1), src: 'col', dur: durOf(), sec: k, truck: 1 });
      for (let L = k * 3 + 1; L <= k * 3 + 3; L++) {
        const ids = B.lvlBeams[L - 1].map((m) => m.id).filter((id) => id !== beamAB.id);
        ids.sort((a, b) => dFront(B.members[a]) - dFront(B.members[b]));
        if (L === NS) {
          /* 上棟：最後の梁は飾りをつけてゆっくり */
          const last = ids.shift();
          P.push({ k: 'lift', lead: ids[0], batch: ids.slice(1), src: 'beam', dur: durOf(), lvl: L });
          P.push({ k: 'lift', lead: last, batch: [], src: 'beam', dur: 6.5, lvl: L, final: 1 });
        } else P.push({ k: 'lift', lead: ids[0], batch: ids.slice(1), src: 'beam', dur: durOf(), lvl: L });
      }
      if (k < B.NSEC - 1) P.push({ k: 'climb', to: (k + 1) * 12 });
    }
    return P;
  }
  function dFront(m) { return Math.hypot(m.cx + 2, m.cz + 14) + m.cy * 0.01; }

  /* ---------- 吊り上げ ---------- */
  const SLING_C = 1.2, SLING_B = 1.7;
  function srcPose(st) {
    const w = G.w, site = w.site;
    if (st.src === 'col' || st.src === 'beam') {
      /* 置き場に新しく届いた鉄骨 */
      const m = B.members[st.lead];
      const key = st.src === 'col' ? 'c1' : 'b1';
      let s = site.find(key);
      if (!s) {
        s = st.src === 'col'
          ? { key: 'c1', t: 'C', x1: -14.5, y1: 0.55, z1: -15.6, x2: -2.5, y2: 0.55, z2: -15.6, w: 0.55, d: 0.55, vis: 1 }
          : { key: 'b1', t: m.t, x1: -13, y1: 0.63, z1: -17.4, x2: -13 + m.len, y2: 0.63, z2: -17.4, w: m.w, d: m.d, vis: 1 };
        site.stock.push(s);
      }
      s.vis = 1; s.t = m.t; s.w = m.w; s.d = m.d;
      if (m.t !== 'C') { s.x2 = s.x1 + m.len; s.y1 = s.y2 = 0.28 + m.d / 2; }
      return s;
    }
    return site.find(st.src);
  }
  function startLift(st) {
    const w = G.w, cr = w.crane, bld = w.bld, m = B.members[st.lead];
    const s = srcPose(st);
    const L = { st, m, s, dur: st.dur, ph: 'reach', pt: 0, attached: false, col: m.t === 'C', yaw0: 0, yaw1: 0 };
    G.lift = L;
    w.load = null;
    const ts = 1;
    /* つかむ点（柱は建物に近いほうの端、梁は真ん中） */
    let px, py, pz;
    if (L.col) {
      const e2near = Math.hypot(s.x2 - m.x1, s.z2 - m.z1) < Math.hypot(s.x1 - m.x1, s.z1 - m.z1);
      L.topEnd = e2near ? [s.x2, s.y2, s.z2] : [s.x1, s.y1, s.z1];
      L.botEnd = e2near ? [s.x1, s.y1, s.z1] : [s.x2, s.y2, s.z2];
      px = L.topEnd[0]; py = L.topEnd[1] + SLING_C; pz = L.topEnd[2];
    } else {
      px = (s.x1 + s.x2) / 2; py = s.y1 + s.d / 2 + SLING_B; pz = (s.z1 + s.z2) / 2;
      L.yaw0 = Math.atan2(s.z2 - s.z1, s.x2 - s.x1);
      L.yaw1 = Math.atan2(m.z2 - m.z1, m.x2 - m.x1);
      /* 半回転は向きが同じ */
      let dy = U.wrapAngle(L.yaw1 - L.yaw0);
      if (dy > Math.PI / 2) dy -= Math.PI; if (dy < -Math.PI / 2) dy += Math.PI;
      L.yaw1 = L.yaw0 + dy;
    }
    /* 取り付けるときのフックの高さ */
    const instY = L.col ? m.y2 + SLING_C : m.y1 + m.d / 2 + SLING_B;
    const hang = L.col ? m.len + SLING_C : SLING_B + 0.5;
    const travelY = Math.max(bld.topY, m.y2) + hang + (L.col ? 2.5 : 3.5);
    const safe = Math.max(cr.hy, bld.topY + 3, 6);
    const tx = L.col ? m.x1 : m.cx, tz = L.col ? m.z1 : m.cz;
    const d = L.dur * ts;
    L.instY = instY;
    const phase = (name, dur) => () => { L.ph = name; L.pt = 0; L.pd = dur; };
    cr.calm = 0;
    L.pd = d * 0.13;
    cr.goXYZ(px, safe, pz, d * 0.13, phase('down', d * 0.1));
    cr.goXYZ(px, py, pz, d * 0.1, () => { phase('attach', d * 0.08)(); w.site.workers[0].act = 2; });
    cr.goXYZ(px, py, pz, d * 0.08, () => {
      L.attached = true; s.vis = 0; phase('hoist', d * (L.col ? 0.2 : 0.16))(); w.site.workers[0].act = 0;
      if (st.manual) A.clank(0.4);
    });
    if (L.col && st.manual) {
      /* 建て起こし：ゆっくり立ててから持ち上げる */
      const upY = m.len + SLING_C + 0.6;
      L.ph2 = true;
      cr.goXYZ(px, upY, pz, d * 0.2, phase('hoist2', d * 0.08));
      cr.goXYZ(px, travelY, pz, d * 0.08, phase('travel', d * 0.17));
    } else cr.goXYZ(px, travelY, pz, d * (L.col ? 0.2 : 0.16), phase('travel', d * 0.19));
    cr.goXYZ(tx, travelY, tz, d * (L.ph2 ? 0.17 : 0.19), () => { phase('lower', d * 0.14)(); cr.calm = 3.5; });
    cr.goXYZ(tx, instY, tz, d * 0.14, () => land(L));
    cr.goXYZ(tx, instY, tz, d * 0.05, () => { L.attached = false; cr.calm = 0; phase('up', d * 0.06)(); });
    cr.goXYZ(tx, instY + 2.5, tz, d * 0.06, () => { L.ph = 'done'; });
    /* 作業員 */
    const wk = w.site.workers;
    wk[0].tx = px + 0.8; wk[0].tz = pz - 0.6; wk[0].ty = 0;
    wk[1].act = 1;
    const ly = L.col ? m.y1 : m.y1 - 0.35 + 0.35;
    const baseY = L.col ? m.y1 : Math.max(0, (st.lvl ? (st.lvl) * SH : m.y1));
    const onFloor = !st.manual;
    wk[2].fast = wk[3].fast = onFloor;
    wk[2].tx = tx - 1.6; wk[2].tz = tz - 1.2; wk[2].ty = onFloor ? baseY + 0.15 : 0;
    wk[3].tx = tx + 1.7; wk[3].tz = tz - 0.9; wk[3].ty = onFloor ? baseY + 0.15 : 0;
    if (L.col && st.manual) { wk[2].ty = 0; wk[3].ty = 0; }
    if (!L.col && st.manual) { wk[2].tx = m.x1 - 0.6; wk[2].tz = m.z1 - 0.8; wk[3].tx = m.x2 + 0.6; wk[3].tz = m.z2 - 0.8; }
    void ly;
    /* トレーラー */
    if (st.truck) w.site.truckIn();
  }
  function land(L) {
    const w = G.w, bld = w.bld, m = L.m, st = L.st;
    bld.set(m.id);
    L.landed = true;
    w.load = null;
    A.clank(st.manual ? 1 : 0.5);
    if (st.manual || st.final) A.bolt();
    const sp = st.manual ? 26 : 10;
    if (L.col) w.site.burst(m.x1, m.y1 + 0.2, m.z1, sp, st.manual);
    else { w.site.burst(m.x1, m.y1, m.z1, sp / 2, st.manual); w.site.burst(m.x2, m.y2, m.z2, sp / 2, st.manual); }
    /* ほかの部材がつぎつぎに入る（早回し） */
    const n = st.batch.length;
    if (n) {
      const span = L.dur * 0.85;
      for (let i = 0; i < n; i++) G.pops.push({ id: st.batch[i], at: G.time + (i + 1) * span / n });
    }
    if (st.final) { G.topOutT = G.time; bld.flag = 1; A.topOut(); for (let i = 0; i < 5; i++) w.site.burst(m.cx + (i - 2) * 1.2, m.cy + 0.5, m.cz, 14, true); }
    if (st.truck) G.truckOutAt = G.time + 1.5;
  }

  /* 吊り荷の形（毎フレーム） */
  function loadPose(L) {
    const cr = G.w.crane, m = L.m, s = L.s;
    const hx = cr.hookX, hy = cr.hookY, hz = cr.hookZ;
    let e1, e2;
    if (L.col) {
      const top = [hx, hy - SLING_C, hz], len = m.len;
      const rise = top[1] - 0.28;
      if (rise < len - 0.02) {
        /* 建て起こし：下の端は地面をすべって近づく */
        const dh = Math.sqrt(Math.max(0, len * len - rise * rise));
        const bx = L.botEnd[0] - L.topEnd[0], bz = L.botEnd[2] - L.topEnd[2], bl = Math.hypot(bx, bz) || 1;
        e1 = [top[0] + bx / bl * dh, 0.28, top[2] + bz / bl * dh];
      } else e1 = [top[0], top[1] - len, top[2]];
      e2 = top;
      if (L.ph === 'lower') {
        const u = U.smooth(L.pt / L.pd);
        e1 = [U.lerp(e1[0], m.x1, u), e1[1], U.lerp(e1[2], m.z1, u)];
        e2 = [U.lerp(e2[0], m.x2, u), e2[1], U.lerp(e2[2], m.z2, u)];
      }
    } else {
      const cy = hy - SLING_B - m.d / 2 + 0.35;
      let yaw = L.yaw1;
      if (L.ph === 'travel') yaw = U.lerp(L.yaw0, L.yaw1, U.smooth(L.pt / L.pd));
      else if (L.ph === 'reach' || L.ph === 'down' || L.ph === 'attach' || L.ph === 'hoist' || L.ph === 'hoist2') yaw = L.yaw0;
      const hl = m.len / 2, cx = Math.cos(yaw) * hl, cz = Math.sin(yaw) * hl;
      let mx = hx, mz = hz;
      if (L.ph === 'lower') { const u = U.smooth(L.pt / L.pd); mx = U.lerp(hx, m.cx, u); mz = U.lerp(hz, m.cz, u); }
      e1 = [mx - cx, cy, mz - cz]; e2 = [mx + cx, cy, mz + cz];
    }
    return { e1, e2, t: s.t === 'C' ? 'C' : m.t, w: m.w, d: m.d, hx, hy, hz };
  }
  function makeLoadDrawer(L) {
    const p = loadPose(L);
    const final = L.st.final;
    return {
      d: cam.depth((p.e1[0] + p.e2[0]) / 2, (p.e1[1] + p.e2[1]) / 2, (p.e1[2] + p.e2[2]) / 2),
      p,
      draw(ctx) {
        const e1 = p.e1, e2 = p.e2;
        /* 玉掛けワイヤー */
        ctx.strokeStyle = 'rgba(40,40,44,0.85)';
        ctx.lineWidth = Math.max(0.7, cam.k(cam.depth(p.hx, p.hy, p.hz)) * 0.04);
        ctx.beginPath();
        if (L.col) BL.line(ctx, p.hx, p.hy, p.hz, e2[0], e2[1], e2[2]);
        else {
          for (const u of [0.22, 0.78]) BL.line(ctx, p.hx, p.hy, p.hz, U.lerp(e1[0], e2[0], u), e1[1] + p.d / 2, U.lerp(e1[2], e2[2], u));
        }
        ctx.stroke();
        BL.drawFreeMember(ctx, p.t, e1[0], e1[1], e1[2], e2[0], e2[1], e2[2], p.w, p.d);
        if (final) drawFlags(ctx, e1, e2, p.d);
      }
    };
  }
  /* 上棟の飾り（紅白の旗） */
  function drawFlags(ctx, e1, e2, d) {
    const cols = ['#e8463c', '#ffffff', '#e8463c', '#ffffff', '#3c7ae8'];
    for (let i = 0; i < 5; i++) {
      const u = 0.15 + i * 0.175;
      const x = U.lerp(e1[0], e2[0], u), y = U.lerp(e1[1], e2[1], u) + d / 2, z = U.lerp(e1[2], e2[2], u);
      if (!cam.p(x, y, z)) continue;
      const bx = cam.sx, by = cam.sy;
      if (!cam.p(x, y + 1.3, z)) continue;
      const k = cam.k(cam.sz), tx = cam.sx, ty = cam.sy;
      ctx.strokeStyle = '#555'; ctx.lineWidth = Math.max(1, 0.05 * k);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      const wv = Math.sin(G.time * 6 + i) * 0.08 * k;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + 0.7 * k, ty + 0.2 * k + wv); ctx.lineTo(tx, ty + 0.45 * k); ctx.closePath(); ctx.fill();
    }
  }
  G.flagsOnBeam = drawFlags;

  /* ---------- 進行 ---------- */
  function nextStep() {
    const w = G.w;
    if (G.pi >= G.plan.length) return;
    const st = G.plan[G.pi];
    if (st.k === 'climb') {
      if (G.pops.length) return;
      G.pi++;
      G.phase = 'climb';
      A.climb();
      w.crane.startClimb(st.to, 2.8, () => { G.phase = 'build'; A.climb(); });
      return;
    }
    G.pi++;
    startLift(st);
  }

  G.tap = function (x, y) {
    G.idle = 0;
    /* 写真を撮ったあとにさわったら、すぐ最初の吊り上げへ */
    if (G.phase === 'intro') { if (G.photo.taken) { G.queued = true; A.tap(); } return; }
    if (G.phase === 'evening' || G.phase === 'finish') { lightNear(x, y); return; }
    if (G.lift === null && G.phase === 'manual') { G.waitTap = false; G.wait = 99; A.tap(); return; }
    /* 動いているあいだにさわると、少し早くなる */
    G.boost = Math.min(1.4, G.boost + 0.35);
  };

  /* 夜の窓：さわったあたりをつける */
  function cellScreen(s, k) {
    const pe = B.PER[k], f = pe.f, p = [0, 0, 0];
    B.fpt(f, (pe.a0 + pe.a1) / 2, s * SH + 2.2, p);
    if (!cam.p(p[0], p[1], p[2])) return null;
    return [cam.sx, cam.sy];
  }
  function lightNear(x, y) {
    const bld = G.w.bld;
    let n = 0;
    const R = Math.min(cam.W, cam.H) * 0.13;
    for (let s = 0; s < NS; s++) for (let k = 0; k < NP; k++) {
      if (!B.faceVisible(B.PER[k].f)) continue;
      const c = cellScreen(s, k); if (!c) continue;
      if (Math.hypot(c[0] - x, c[1] - y) < R && bld.litT[s * NP + k] < 0.5) { bld.litT[s * NP + k] = 1; n++; }
    }
    if (n) { A.light(G.litN++); G.idle = 0; }
    else { A.tap(); }
  }

  /* 写真 */
  G.takePhoto = function () {
    G.w0 = { t: G.w.t, tod: G.w.tod, cloudT: G.w.cloudT, bld: new B.Building(), crane: new BL.Crane(), site: G.w.site.snapshot(), load: null };
    G.w0.bld.copyFrom(G.w.bld); G.w0.crane.copyFrom(G.w.crane);
    G.photo.taken = true; G.photo.k = 0; G.photo.dirty = true;
    G.flash = 1;
    A.shutter();
  };

  G.update = function (dt) {
    const w = G.w, cr = w.crane, bld = w.bld, site = w.site;
    G.time += dt;
    G.idle += dt;
    G.boost = Math.max(0, G.boost - dt * 0.45);
    const ts = 1 + G.boost;
    const gdt = dt * ts;

    /* --- 段階 --- */
    if (G.phase === 'intro') {
      if (G.time > 1.4 && !G.photo.taken) G.takePhoto();
      if (G.time > 2.6) { G.phase = 'manual'; G.wait = G.queued ? 99 : 0; G.queued = false; G.waitTap = true; Object.assign(G.rigT, SHOT.play); }
    }
    if (G.phase === 'manual') {
      if (!G.lift) {
        G.wait += dt;
        const first = G.pi === 0;
        const autoAt = first ? 3.8 : 2.2;
        G.hint = G.wait > (first ? 1.8 : 0.7) ? G.plan[G.pi] : null;
        if (G.wait >= autoAt) { G.hint = null; nextStep(); }
      } else G.hint = null;
    }
    if (G.lift && G.lift.ph === 'done') {
      G.lift = null;
      if (G.phase === 'manual') {
        G.wait = 0;
        const nx = G.plan[G.pi];
        if (nx && !nx.manual) { G.phase = 'build'; G.lapse = 1; }
      }
    }
    if (G.phase === 'build' && !G.lift && !cr.climb) {
      if (G.pi < G.plan.length) nextStep();
      else if (G.topOutT >= 0 && !G.pops.length) { G.phase = 'finish'; G.finishT = 0; }
    }
    if (G.truckOutAt && G.time > G.truckOutAt) { site.truckOut(); G.truckOutAt = 0; }

    /* --- 早回しの部材 --- */
    let ticks = 0;
    for (let i = G.pops.length - 1; i >= 0; i--) {
      const p = G.pops[i];
      if (G.time >= p.at) {
        bld.start(p.id, 0);
        const m = B.members[p.id];
        if (Math.random() < 0.25) site.burst(m.cx, m.cy, m.cz, 4, false);
        ticks++;
        G.pops.splice(i, 1);
      } else if (ts > 1) p.at -= dt * (ts - 1);
    }
    G.tickT -= dt;
    if (ticks && G.tickT <= 0) { A.tick(); G.tickT = 0.07; }

    /* --- 床・コンクリート・外壁・ネット（下から順に） --- */
    if (G.lapse > 0) {
      const rate = gdt;
      let allCols0 = true;
      for (const m of B.secCols[0]) if (bld.mp[m.id] < 1) { allCols0 = false; break; }
      if (allCols0) bld.conc[0] = Math.min(1, bld.conc[0] + rate / 2.0);
      for (let L = 1; L <= NS; L++) {
        let all = true;
        for (const m of B.lvlBeams[L - 1]) if (bld.mp[m.id] < 1) { all = false; break; }
        if (all) bld.deck[L] = Math.min(1, bld.deck[L] + rate / 1.1);
        if (bld.deck[L] >= 1) bld.conc[L] = Math.min(1, bld.conc[L] + rate / 1.5);
      }
      /* 外壁：骨組みが2階ぶん以上先に進んだ階から、下から順に */
      const frameTop = Math.floor(bld.topY / SH + 0.01);
      for (let s = 0; s < NS; s++) {
        if (bld.wall[s] >= NP) continue;
        const ok = bld.conc[s + 1] >= 1 && (frameTop - s >= 3 || G.topOutT >= 0) && (s === 0 || bld.wall[s - 1] >= NP * 0.6);
        if (ok) bld.wall[s] = Math.min(NP, bld.wall[s] + rate * NP / (G.phase === 'finish' ? 0.7 : 1.5));
        break;
      }
      for (let s = 0; s < NS; s++) {
        const k = Math.floor(s / 3);
        let colsUp = true;
        for (const m of B.secCols[k]) if (bld.mp[m.id] < 1) { colsUp = false; break; }
        const want = colsUp && bld.wall[s] < NP ? 1 : 0;
        bld.net[s] = U.approach(bld.net[s], want, 3, dt);
      }
      if (G.topOutT >= 0) bld.roof = Math.min(1, bld.roof + gdt / 3.5);
    }

    /* --- 終わり → 夕方 --- */
    if (G.phase === 'finish') {
      G.finishT += dt;
      let done = true;
      for (let s = 0; s < NS; s++) if (bld.wall[s] < NP) { done = false; break; }
      if (!cr.busy()) {
        /* クレーンはジブを起こして休む */
        if (!G.parked) { G.parked = true; cr.go(-35 * D, 15, cr.topY() - 4, 3.0); }
      }
      if (done && bld.roof >= 1 && G.finishT > 2) { G.phase = 'evening'; G.eveT = 0; Object.assign(G.rigT, SHOT.wide); A.evening(); }
    }
    if (G.phase === 'evening') {
      G.eveT += dt;
      /* 窓の明かりが少しずつ */
      if (w.tod > 0.83) {
        G.lightT -= dt;
        if (G.lightT <= 0) {
          G.lightT = 0.09;
          for (let tries = 0; tries < 20; tries++) {
            const s = Math.floor(Math.random() * NS), k = Math.floor(Math.random() * NP);
            const i = s * NP + k;
            if (bld.litT[i] < 0.5 && U.hash(i * 3.7) < 0.86) { bld.litT[i] = 0.75 + U.hash(i) * 0.25; if (B.faceVisible(B.PER[k].f) && Math.random() < 0.15) A.light(G.litN++); break; }
          }
        }
      }
      /* 見比べ（自動で一度） */
      if (!G.cmp.shown && G.eveT > 21) { G.cmp.shown = true; G.cmp.on = 1; G.cmp.auto = true; G.cmp.t = 0; }
      if (G.cmp.shown && G.eveT > 25) G.replay.a = Math.min(1, G.replay.a + dt * 1.5);
    }

    /* --- 時刻と雲 --- */
    if (G.phase === 'manual' || G.phase === 'intro') w.tod = Math.min(0.12, w.tod + dt * 0.0015);
    else if (G.phase === 'build' || G.phase === 'climb') {
      /* 組み上がった量で昼をすすめる */
      let placed = 0;
      for (let i = 0; i < bld.mp.length; i++) if (bld.mp[i] >= 1) placed++;
      G.progress = placed / bld.mp.length;
      w.tod = U.approach(w.tod, 0.12 + 0.55 * G.progress, 1.5, dt);
    } else if (G.phase === 'finish') w.tod = U.approach(w.tod, 0.74, 0.6, dt);
    else if (G.phase === 'evening') {
      /* 夕焼けはゆっくり、最後は宵の口で止まる */
      const t0 = Math.max(w.tod, 0.74), rate = t0 < 0.84 ? 1 / 70 : t0 < 0.9 ? 1 / 90 : 1 / 160;
      w.tod = Math.min(0.955, t0 + dt * rate);
    }
    const lapse = (G.phase === 'build' || G.phase === 'climb') ? 1 : 0;
    w.cloudT += dt * (lapse ? 14 : (G.phase === 'finish' ? 5 : 1)) * (0.6 + 0.4 * ts);
    w.t += dt * (lapse ? 2.2 : 1);
    sky.setTod(w.tod);

    /* --- クレーン・現場・ビル --- */
    cr.update(gdt);
    site.update(gdt * (lapse ? 1.5 : 1), w.t);
    bld.update(gdt);
    if (G.lift) { G.lift.pt += gdt; w.load = G.lift.attached ? makeLoadDrawer(G.lift) : null; }
    else w.load = null;

    /* 作業員：早回しでは最上階をあちこち */
    if (lapse) {
      const wk = site.workers;
      if (Math.random() < dt * 3) {
        const i = 2 + (Math.random() < 0.5 ? 1 : 0), top = Math.max(0, Math.floor(bld.topY / SH) - 1) * SH;
        const lvl = Math.min(top, (Math.floor(Math.max(0, bld.topY - 0.5) / SH)) * SH);
        wk[i].tx = U.lerp(-13, 13, Math.random()); wk[i].tz = U.lerp(-8, -6, Math.random()); wk[i].ty = lvl > 0 ? lvl + 0.15 : 0; wk[i].fast = true;
      }
    }

    /* --- カメラ --- */
    if (G.phase === 'build' || G.phase === 'climb') {
      const top = Math.max(bld.topY, 12), ct = cr.topY();
      const u = U.sat((top - 12) / 36);
      G.rigT.tx = -3 + 2 * u; G.rigT.tz = -8 + 8 * u;
      G.rigT.ty = Math.max(14, top * 0.45 + ct * 0.3);
      G.rigT.dist = 70 + ct * 0.75;
      G.rigT.pitch = (-10 + 9 * u) * D;
      G.rigT.yaw = (-29 - 10 * Math.sin(u * Math.PI)) * D;
    }
    if (G.phase === 'manual') {
      /* フックの高さに合わせて、少し引いたり寄ったり */
      const hy = U.clamp(cr.hookY, 0, 30);
      G.rigT.ty = 6 + hy * 0.45; G.rigT.dist = 50 + hy * 0.85;
      G.rigT.tx = U.lerp(-5, -1, U.sat(hy / 20)); G.rigT.tz = -10 + hy * 0.08;
      G.rigT.pitch = (-11 + hy * 0.12) * D;
    }
    if (G.phase === 'finish') Object.assign(G.rigT, SHOT.wide);
    const rate = G.phase === 'intro' ? 0 : (G.phase === 'manual' ? 0.9 : 0.8);
    for (const k of ['tx', 'ty', 'tz', 'dist', 'pitch', 'yaw']) G.rig[k] = U.approach(G.rig[k], G.rigT[k], rate, dt);

    /* --- 写真・見比べ・合図 --- */
    G.flash = Math.max(0, G.flash - dt * 2.2);
    if (G.photo.taken) G.photo.k = Math.min(1, G.photo.k + dt * 1.2);
    G.photo.peek = Math.max(0, G.photo.peek - dt);
    const c = G.cmp;
    c.a = U.approach(c.a, c.on ? 1 : 0, 5, dt);
    if (c.on) {
      c.t += dt;
      if (!c.drag && !c.held) c.x = 0.5 + 0.36 * Math.cos(c.t * 0.9);
      if (c.auto && c.t > 11) { c.on = 0; c.auto = false; }
    }
    if (G.fadeOut) { G.fade -= dt * 1.6; if (G.fade <= 0) { G.fadeOut = false; G.reset(); G.fade = 0; } }
    else G.fade = Math.min(1, G.fade + dt * 1.5);

    A.update(dt, { motor: cr.motor, climb: !!cr.climb, night: sky.night, fast: lapse });
  };

  /* カメラを世界の構図に合わせる */
  G.applyCam = function (rig) {
    const r = rig || G.rig;
    const cp = Math.cos(r.pitch), sp = Math.sin(r.pitch);
    const fx = Math.sin(r.yaw) * cp, fy = sp, fz = Math.cos(r.yaw) * cp;
    /* 縦長の画面では少し引く */
    const asp = cam.W / cam.H, extra = asp < 1 ? 1 + (1 - asp) * 0.55 : 1;
    const d = r.dist * extra;
    cam.set(r.tx - fx * d, r.ty - fy * d, r.tz - fz * d, r.yaw, r.pitch, FOV);
  };
  G.SHOT = SHOT;
})(window);
