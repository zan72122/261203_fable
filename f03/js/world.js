/* world.js — 視点が動くあいだの描画
   木・家・城などを「看板（カード）」として奥行きの位置に立て、カメラの位置に合わせて
   拡大・平行移動して重ねる（奥のものはゆっくり、手前のものは速く動く＝視差）。
   地面は、視点ごとに計算した雪面の絵を横帯に切って奥行きに合わせて引き伸ばす。
   止まっているあいだは、着いた視点で一度だけ描いた 1 枚絵を貼るだけ（従来と同じ負荷）。 */
(function () {
  'use strict';
  const G = window.G;
  const HZ = G.HZ;
  const WD = (G.world = {});

  function cardKey(o) {
    if (!o.prop) return 'o' + o.id;
    if (o.kind === 'keyaki') return 'k' + o.shape;
    if (o.kind === 'arch') return o.style === 'white' ? 'aw' : 'ar' + o.idx % 8;
    return o.kind;
  }
  function shrink(src, n) {
    let c = src;
    for (let i = 0; i < n; i++) {
      const w = Math.max(2, Math.round(c.width / 2)), h = Math.max(2, Math.round(c.height / 2));
      const d = G.mk(w, h), x = d.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, w, h);
      c = d;
    }
    return c;
  }
  function renderCard(o, p, S) {
    const bb = o.bb, pad = 10 / p;
    const x0 = bb[0] - pad, y0 = bb[1] - pad, w = bb[2] - bb[0] + pad * 2, h = bb[3] - bb[1] + pad * 2;
    const cap = 1300;
    if (w * p > cap || h * p > cap) p = cap / Math.max(w, h);
    const cw = Math.max(2, Math.ceil(w * p)), ch = Math.max(2, Math.ceil(h * p));
    let src = o;
    if (o.kind === 'keyaki') src = Object.assign({}, o, { f: 1, lb: o.lb0 });
    // 細い骨組みだけのもの（アーチ・雪の結晶）は本体の絵を持たない（光だけで十分）
    let body = null;
    if (o.kind !== 'arch' && o.kind !== 'flake') {
      body = G.mk(cw, ch);
      const bx = body.getContext('2d');
      bx.setTransform(p, 0, 0, p, -x0 * p, -y0 * p);
      G.paintLocal(bx, src, true, S);
    }
    const light = G.mk(cw, ch), lx = light.getContext('2d');
    lx.setTransform(p, 0, 0, p, -x0 * p, -y0 * p);
    lx.globalCompositeOperation = 'lighter';
    G.stampObj(lx, src);
    // にじみ（1/8 に縮めてから引き伸ばす）を光の絵に焼き込む: 1 枚あたりの描画回数を減らす
    const halo = shrink(light, 3);
    lx.setTransform(1, 0, 0, 1, 0, 0);
    lx.globalCompositeOperation = 'lighter'; lx.globalAlpha = 0.6;
    lx.imageSmoothingEnabled = true; lx.imageSmoothingQuality = 'high';
    lx.drawImage(halo, 0, 0, cw, ch);
    lx.globalAlpha = 1;
    halo.width = halo.height = 1;
    return { body: body, light: light, x0: x0, y0: y0, w: w, h: h, px: cw * ch * (body ? 2 : 1) };
  }

  // 看板を全部つくる（起動時）。メモリを抑えるため、広場のものは少し粗く、奥の舞台は細かく
  WD.buildCards = function (v, S) {
    const map = {};
    let px = 0;
    for (const o of S.objs) {
      if (o.kind === 'canopy' || o.kind === 'rope') continue;
      const key = cardKey(o);
      if (!map[key]) {
        const res = o.prop ? (o.kind === 'castle' ? 0.95 : o.kind === 'keyaki' ? 0.8 : 0.85) : 0.6;
        map[key] = renderCard(o, v.S * res, S);
        px += map[key].px;
      }
      o.card = map[key];
    }
    return { px: px };
  };

  // 看板を描く
  function drawCard(ctx, cv, o, c, T) {
    const k = T.k;
    const dx = T.x + k * (c.x0 - o.ax), dy = T.y + k * (c.y0 - o.ay);
    if (o.f === -1) {
      ctx.save(); ctx.translate(T.x, 0); ctx.scale(-1, 1); ctx.translate(-T.x, 0);
      ctx.drawImage(cv, dx, dy, c.w * k, c.h * k);
      ctx.restore();
    } else ctx.drawImage(cv, dx, dy, c.w * k, c.h * k);
  }
  WD.drawCard = drawCard;

  // ---------- 動くあいだに使う絵（空・地面） ----------
  WD.buildMove = function (v, S, L) {
    const M = {};
    // 空と遠くの山（無限遠なので前後に動いても変わらない）。半分の解像度
    const sw = Math.max(2, Math.round(v.W / 2)), sh = Math.max(2, Math.round(v.H / 2));
    M.sky = G.mk(sw, sh);
    const c = M.sky.getContext('2d', { alpha: false });
    const half = { S: v.S / 2, ox: v.ox / 2, oy: v.oy / 2, x0: v.x0, x1: v.x1, VW: v.VW, W: sw, H: sh };
    c.setTransform(half.S, 0, 0, half.S, half.ox, half.oy);
    G.paintSkyL(c, half, true);
    G.paintMountains(c, half, true);
    c.fillStyle = '#1c1a30'; c.fillRect(v.x0 - 10, 600, v.VW + 20, 500);
    // 周辺減光
    M.vig = G.mk(64, 48);
    const x = M.vig.getContext('2d');
    const g = x.createRadialGradient(32, 25, 16, 32, 25, 41);
    g.addColorStop(0, 'rgba(0,0,6,0)'); g.addColorStop(1, 'rgba(0,0,6,0.45)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 48);
    M.gA = L.gMove;
    // 見上げた夜空（星の旅で、空へ視線を上げたときに見える）。半分の解像度
    M.high = G.mk(sw, sh);
    const hx = M.high.getContext('2d', { alpha: false });
    const hg = hx.createLinearGradient(0, 0, 0, sh);
    hg.addColorStop(0, 'rgb(1,2,8)'); hg.addColorStop(0.7, 'rgb(3,5,14)'); hg.addColorStop(1, 'rgb(5,7,18)');
    hx.fillStyle = hg; hx.fillRect(0, 0, sw, sh);
    const r = G.rng(77);
    // うっすらとした天の川
    hx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const t = i / 25, x = sw * (0.05 + 0.9 * t), y = sh * (0.75 - 0.5 * t) + (r() - 0.5) * sh * 0.12, d = sh * (0.25 + r() * 0.2);
      hx.globalAlpha = 0.05 + r() * 0.04;
      hx.drawImage(G.soft([90, 100, 170]), x - d / 2, y - d / 2, d, d);
    }
    hx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 340; i++) {
      const x = r() * sw, y = r() * sh, m = Math.pow(r(), 3), sz = 0.35 + m * 1.1;
      hx.globalAlpha = 0.25 + 0.7 * m;
      hx.fillStyle = r() < 0.15 ? 'rgb(255,220,180)' : r() < 0.3 ? 'rgb(180,205,255)' : 'rgb(236,240,255)';
      hx.beginPath(); hx.arc(x, y, sz, 0, G.TAU); hx.fill();
      if (m > 0.5) { hx.globalAlpha = 0.4 * m; hx.drawImage(G.soft('ice'), x - sz * 5, y - sz * 5, sz * 10, sz * 10); }
    }
    hx.globalAlpha = 1;
    return M;
  };

  // 地面: 視点 src で計算した雪面の絵 g を、いまのカメラ cam から見た形に横帯で引き伸ばす
  const NB = 46, bandY = [];
  for (let i = 0; i <= NB; i++) bandY.push(HZ + 1.2 + (1006 - HZ - 1.2) * Math.pow(i / NB, 1.75));
  function warp(ctx, cam, g, alphaFn) {
    const f = cam.f || G.F, src = g.cam, fs = src.f || G.F;
    const gw = g.c.width, gh = g.c.height, step = g.step;
    for (let i = 0; i < NB; i++) {
      let y0 = bandY[i], y1 = bandY[i + 1];
      const Za = cam.z + (f * cam.h) / (y0 - HZ), Zb = cam.z + (f * cam.h) / (y1 - HZ);
      const da = Za - src.z, db = Zb - src.z;
      if (db <= 0.6) continue;
      let ra = (HZ + (fs * src.h) / da - g.gy0) / step, rb = (HZ + (fs * src.h) / db - g.gy0) / step;
      if (rb <= 0 || ra >= gh) continue;
      if (ra < 0) { const Zr = src.z + (fs * src.h) / (g.gy0 - HZ); y0 = HZ + (f * cam.h) / (Zr - cam.z); ra = 0; }
      if (rb > gh) { const Zr = src.z + (fs * src.h) / (g.gy0 + gh * step - HZ); y1 = HZ + (f * cam.h) / (Zr - cam.z); rb = gh; }
      if (y1 - y0 < 0.05 || rb - ra < 0.002) continue;
      const Zm = cam.z + (f * cam.h) / ((y0 + y1) / 2 - HZ);
      const al = alphaFn ? alphaFn(Zm) : 1;
      if (al <= 0.004) continue;
      const b = (f * (Zm - src.z)) / (fs * (Zm - cam.z)), a = (f * (src.x - cam.x)) / (Zm - cam.z);
      ctx.globalAlpha = al;
      ctx.drawImage(g.c, 0, ra, gw, rb - ra, a + b * g.gx0, y0, b * gw * step, y1 - y0 + 0.5);
    }
    ctx.globalAlpha = 1;
  }
  WD.warp = warp;

  const proxy = {};
  // ---------- 動いているあいだの 1 コマ ----------
  // R: { M, gB（行き先の地面）, canopy（空中の電球の濃さ）, boost(o)→加算の濃さ, objA（看板全体の濃さ） }
  WD.render = function (ctx, v, S, cam, R) {
    const M = R.M;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(M.sky, 0, 0, v.W, v.H);
    G.setT(ctx, v);
    G.paintRidge(ctx, v, true, cam);
    // 地面（手前は広場の絵、奥は行き先の絵）
    const g0 = ctx.createLinearGradient(0, HZ, 0, 1000);
    g0.addColorStop(0, 'rgb(40,34,62)'); g0.addColorStop(1, 'rgb(26,26,40)');
    ctx.fillStyle = g0; ctx.fillRect(v.x0 - 10, HZ, v.VW + 20, 1010 - HZ);
    warp(ctx, cam, M.gA, null);
    if (R.gB) {
      const zb = R.gB.cam.z + 10.6;
      warp(ctx, cam, R.gB, (Z) => G.smooth(zb, zb + 7, Z));
    }
    // 足もとの光のライン
    ctx.globalCompositeOperation = 'lighter';
    G.stampRopesCam(ctx, S, cam, 2, 1);
    // 看板（奥→手前）
    const list = [];
    for (const o of S.objs) {
      if (!o.card) continue;
      const T = G.objT(o, cam);
      if (!T || T.d < 1.2) continue;
      const c = o.card, k = T.k;
      const x0 = T.x + k * (o.f === -1 ? -(c.x0 + c.w - o.ax) : c.x0 - o.ax), x1 = x0 + c.w * k;
      if (x1 < v.x0 - 10 || x0 > v.x1 + 10) continue;
      const y0 = T.y + k * (c.y0 - o.ay);
      if (y0 > 1010 || y0 + c.h * k < -20) continue;
      list.push({ o: o, T: T });
    }
    list.sort((p, q) => q.T.d - p.T.d);
    const objA = R.objA === undefined ? 1 : R.objA;
    for (const it of list) {
      const o = it.o, T = it.T, c = o.card;
      // 目の前に来すぎたものは、すっと透けて道をあける
      const a = objA * G.clamp((T.d - 1.2) / 2.2, 0, 1) * G.clamp((9 - T.k * (o.prop ? 1 : 1)) / 4, 0, 1);
      if (a <= 0.01) continue;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
      if (c.body) drawCard(ctx, c.body, o, c, T);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      drawCard(ctx, c.light, o, c, T);
      const bst = R.boost ? R.boost(o) : 0;
      if (bst > 0.04) { ctx.globalAlpha = Math.min(1, bst) * a; drawCard(ctx, c.light, o, c, T); }
    }
    ctx.globalAlpha = 1;
    // 頭上のストリングライト
    if (R.canopy > 0.01) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = R.canopy * 0.8;
      G.paintCanopyCam(ctx, S, cam, true);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = R.canopy;
      stampCanopy(ctx, S, cam, R.canopy);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(M.vig, 0, 0, v.W, v.H);
    G.setT(ctx, v);
  };
  function stampCanopy(ctx, S, cam, al) {
    const f = cam.f || G.F, wb = S.canopy.wb;
    for (let i = 0; i < wb.length; i += 2) {
      const q = wb[i], d = q.Z - cam.z;
      if (d < 0.8) continue;
      const x = (f * (q.X - cam.x)) / d, y = HZ + (f * (cam.h - q.Y)) / d, D = Math.max(1.6, (q.dm * f * 1.3) / d);
      if (x < -1300 || x > 1300 || y < -200) continue;
      ctx.globalAlpha = q.b * al;
      ctx.drawImage(G.glow(q.c), x - D / 2, y - D / 2, D, D);
    }
  }

  // 静止した視点で、看板の光を足す（光の波が通るときの強調）
  WD.boostStatic = function (ctx, v, S, cam, fn, skipDeep) {
    ctx.globalCompositeOperation = 'lighter';
    for (const o of S.objs) {
      if (!o.card || (skipDeep && o.deep)) continue;
      const a = fn(o);
      if (a <= 0.04) continue;
      const T = G.objT(o, cam);
      if (!T) continue;
      ctx.globalAlpha = Math.min(1, a);
      drawCard(ctx, o.card.light, o, o.card, T);
    }
    ctx.globalAlpha = 1;
  };

  // ---------- カメラの道すじ ----------
  // 点列（x, z）をなめらかにつなぎ、弧長でたどれるようにする
  WD.makeRoute = function (pts, hBob) {
    const sp = G.spline(pts.map((p) => [p[0], p[1]]), 16);
    const path = G.makePath(sp);
    return {
      len: path.len,
      at: function (t) { // t: 0..1（弧長の割合）
        const q = path.at(path.len * G.clamp(t, 0, 1));
        return { x: q[0], z: q[1], h: G.EYE + (hBob || 0) * Math.sin(Math.PI * G.clamp(t, 0, 1)), yaw: 0 };
      },
    };
  };
  // ゆっくり出て、すべるように進み、そっと止まる
  WD.ease = function (t) {
    t = G.clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  WD.proxy = proxy;
})();
