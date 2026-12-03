/* ビル建設 — 空・太陽・雲・遠くの街並み・星（時刻 tod: 0=朝 … 0.86=日の入り … 1=夜） */
(function (g) {
  'use strict';
  const BL = g.BL, U = BL.U, cam = BL.cam, light = BL.light, D = U.DEG;

  /* パノラマの中心の方位（定点カメラが向く方角）と広さ */
  const PAN_AZ = 322 * D, PAN_W = 150 * D, PAN_PX_DEG = 15, PAN_EL0 = -5.5, PAN_EL1 = 7.5;

  /* ---- 時刻ごとの色 ---- */
  const K = {
    zen: [[0, [62, 122, 205]], [0.45, [50, 113, 210]], [0.7, [64, 116, 196]], [0.8, [74, 102, 168]], [0.87, [52, 66, 128]], [0.93, [30, 38, 88]], [1, [13, 18, 48]]],
    hor: [[0, [186, 212, 236]], [0.45, [178, 208, 238]], [0.7, [204, 212, 222]], [0.8, [242, 196, 146]], [0.87, [250, 146, 84]], [0.93, [190, 104, 110]], [1, [62, 56, 96]]],
    sun: [[0, [1.0, 0.95, 0.86]], [0.45, [1.04, 1.0, 0.94]], [0.7, [1.0, 0.9, 0.76]], [0.8, [0.98, 0.72, 0.46]], [0.86, [0.62, 0.36, 0.22]], [0.9, [0, 0, 0]], [1, [0, 0, 0]]],
    amb: [[0, [0.44, 0.49, 0.6]], [0.45, [0.46, 0.5, 0.6]], [0.7, [0.44, 0.45, 0.52]], [0.8, [0.4, 0.37, 0.44]], [0.87, [0.31, 0.29, 0.4]], [0.93, [0.19, 0.2, 0.32]], [1, [0.1, 0.11, 0.2]]],
    az: [[0, 112], [0.45, 172], [0.7, 232], [0.8, 262], [0.87, 288], [1, 300]],
    el: [[0, 31], [0.45, 56], [0.7, 33], [0.8, 14], [0.87, 0.5], [0.93, -5], [1, -12]]
  };
  const sky = BL.sky = { tod: 0, zen: [0, 0, 0], hor: [0, 0, 0], sunAz: 0, sunEl: 0, night: 0, dusk: 0, dark: 0 };

  sky.setTod = function (t) {
    sky.tod = t;
    sky.zen = U.keys(K.zen, t); sky.hor = U.keys(K.hor, t);
    const az = U.keys(K.az, t) * D, el = U.keys(K.el, t) * D;
    sky.sunAz = az; sky.sunEl = el;
    const ce = Math.cos(el);
    light.L = [Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce];
    light.sun = U.keys(K.sun, t);
    light.amb = U.keys(K.amb, t);
    const gb = U.mix([0.13, 0.12, 0.1], [0.05, 0.05, 0.08], U.sstep(0.75, 0.95, t));
    light.bounce = gb;
    light.haze = U.mix(sky.hor, sky.zen, 0.25);
    sky.night = U.sstep(0.86, 0.99, t);
    sky.dusk = U.sstep(0.72, 0.86, t) * (1 - U.sstep(0.93, 1.0, t));
    light.night = sky.night;
    /* 絵（木など）を暗くする量：日が沈むにつれて */
    sky.dark = Math.max(sky.night, U.sstep(0.79, 0.93, t));
    /* 影の濃さ：太陽が低いと薄く */
    light.shadowA = 0.36 * U.sstep(1 * D, 12 * D, el);
    light.updateMats();
  };

  /* ---------- 雲 ---------- */
  const TINTS = [
    { top: [255, 255, 255], bot: [176, 186, 204], hi: [255, 255, 255] },  /* 昼 */
    { top: [255, 226, 184], bot: [150, 140, 162], hi: [255, 244, 214] },  /* 夕方の始まり */
    { top: [255, 170, 120], bot: [120, 92, 128], hi: [255, 206, 150] },   /* 夕焼け */
    { top: [112, 92, 132], bot: [42, 42, 76], hi: [150, 110, 150] }       /* 宵 */
  ];
  let cloudSpr = null;
  function makeCloud(seed, tint) {
    const r = U.rng(seed), w = 420, h = 200, c = U.canvas(w, h), x = c.getContext('2d');
    const puffs = [], n = 9 + r.int(0, 5), base = h * 0.78;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, px = w * (0.12 + 0.76 * u) + r.range(-12, 12);
      const hump = Math.sin(u * Math.PI);
      const pr = (26 + 46 * hump) * r.range(0.75, 1.15);
      puffs.push([px, base - pr * 0.55 - hump * r.range(10, 38), pr]);
    }
    for (let i = 0; i < 6; i++) puffs.push([w * r.range(0.25, 0.75), base - r.range(50, 90), r.range(24, 40)]);
    for (const p of puffs) {
      const gr = x.createRadialGradient(p[0], p[1], p[2] * 0.2, p[0], p[1], p[2]);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.92)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(p[0], p[1], p[2], 0, U.TAU); x.fill();
    }
    /* 底を平らに */
    x.globalCompositeOperation = 'destination-out';
    const cut = x.createLinearGradient(0, base - 6, 0, base + 14);
    cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = cut; x.fillRect(0, base - 6, w, h - base + 6);
    /* 上は明るく下は陰に */
    x.globalCompositeOperation = 'source-atop';
    const sh = x.createLinearGradient(0, h * 0.15, 0, base);
    sh.addColorStop(0, U.css(tint.top)); sh.addColorStop(0.55, U.css(U.mix(tint.top, tint.bot, 0.35))); sh.addColorStop(1, U.css(tint.bot));
    x.fillStyle = sh; x.fillRect(0, 0, w, h);
    for (const p of puffs) {
      const gr = x.createRadialGradient(p[0] - p[2] * 0.25, p[1] - p[2] * 0.35, 0, p[0] - p[2] * 0.25, p[1] - p[2] * 0.35, p[2] * 0.8);
      gr.addColorStop(0, U.css(tint.hi, 0.55)); gr.addColorStop(1, U.css(tint.hi, 0));
      x.fillStyle = gr; x.fillRect(p[0] - p[2] * 1.1, p[1] - p[2] * 1.2, p[2] * 2, p[2] * 2);
    }
    x.globalCompositeOperation = 'source-over';
    return c;
  }
  /* 雲の置き場所（方位・高さ・大きさ） */
  const clouds = [];
  (function () {
    const r = U.rng(77);
    for (let i = 0; i < 9; i++) {
      clouds.push({ az: PAN_AZ + (i / 9 - 0.5) * 150 * D + r.range(-6, 6) * D, el: r.range(4, 22) * D, w: r.range(18, 34) * D, sh: i % 4, flip: r() < 0.5, sp: r.range(0.7, 1.3) });
    }
  })();

  /* ---------- 遠くの街並み（パノラマ） ---------- */
  let pano = null, panoN = null;
  function makePano(night) {
    const wDeg = PAN_W / D, W = Math.round(wDeg * PAN_PX_DEG), H = Math.round((PAN_EL1 - PAN_EL0) * PAN_PX_DEG);
    const c = U.canvas(W, H), x = c.getContext('2d'), r = U.rng(4242);
    const yEl = (el) => (PAN_EL1 - el) * PAN_PX_DEG;
    /* 山なみ */
    x.fillStyle = night ? 'rgb(34,40,66)' : 'rgb(150,170,196)';
    x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i <= W; i += 6) {
      const u = i / W;
      const e = 1.1 + 1.5 * U.noise1(u * 9, 3) + 0.9 * U.noise1(u * 23, 5) - 0.4 * Math.abs(u - 0.4);
      x.lineTo(i, yEl(e));
    }
    x.lineTo(W, H); x.closePath(); x.fill();
    /* 街：遠い層から順に */
    const layers = night
      ? [[40, 48, 76], [30, 36, 62], [22, 26, 48]]
      : [[164, 180, 204], [140, 156, 182], [116, 130, 156]];
    for (let L = 0; L < 3; L++) {
      const col = layers[L];
      let px = -r.range(0, 20);
      while (px < W) {
        const bw = r.range(6, 22) * (1 + L * 0.5);
        let bh = r.range(0.2, 1.1) * (1 + L * 0.5);
        if (r() < 0.06) bh += r.range(1.5, 3.5);
        const top = yEl(PAN_EL0 + 1.6 + bh), bot = H;
        const shade = r.range(-10, 10);
        x.fillStyle = U.css([col[0] + shade, col[1] + shade, col[2] + shade]);
        x.fillRect(px, top, bw, bot - top);
        if (night) {
          /* 窓の明かり */
          for (let wy = top + 3; wy < bot - 2; wy += 3) {
            for (let wx = px + 1.5; wx < px + bw - 1.5; wx += 3) {
              if (r() < 0.22) {
                x.fillStyle = r() < 0.7 ? 'rgba(255,214,140,0.85)' : 'rgba(220,236,255,0.8)';
                x.fillRect(wx, wy, 1.4, 1.2);
              }
            }
          }
          if (bh > 1.6) { x.fillStyle = 'rgba(255,60,50,0.95)'; x.fillRect(px + bw / 2 - 1, top - 1, 2, 2); }
        } else if (L === 2) {
          /* 昼の窓（細い横線） */
          x.fillStyle = 'rgba(90,104,130,0.35)';
          for (let wy = top + 3; wy < bot - 2; wy += 3) x.fillRect(px + 1, wy, bw - 2, 1);
        }
        px += bw + r.range(0, 3);
      }
    }
    /* 手前の屋根の海（見下ろしたときに見える低い街） */
    for (let el = -1.0; el > PAN_EL0 - 0.5; ) {
      const rowH = (0.35 + (-el) * 0.22) * PAN_PX_DEG;
      const y0 = yEl(el);
      let px = -r.range(0, 30);
      while (px < W) {
        const bw = r.range(10, 34) * (1 + (-el) * 0.25);
        const v = r.range(-14, 14);
        const top = night ? [34 + v * 0.4, 36 + v * 0.4, 52 + v * 0.4] : [150 + v, 156 + v, 164 + v];
        const side = night ? [22, 24, 38] : [118 + v, 124 + v, 134 + v];
        x.fillStyle = U.css(side); x.fillRect(px, y0 - rowH * 0.2, bw, rowH * 1.2);
        x.fillStyle = U.css(top); x.fillRect(px, y0 - rowH * 0.2, bw, rowH * 0.45);
        if (night && r() < 0.6) { x.fillStyle = 'rgba(255,214,150,0.8)'; x.fillRect(px + r() * bw, y0 + rowH * 0.4, 1.6, 1.3); }
        px += bw + r.range(1, 6);
      }
      el -= rowH / PAN_PX_DEG * 0.8;
    }
    /* 霞 */
    const hz = x.createLinearGradient(0, yEl(PAN_EL0 + 6), 0, yEl(-1.5));
    if (night) { hz.addColorStop(0, 'rgba(60,56,96,0)'); hz.addColorStop(1, 'rgba(60,56,96,0.55)'); }
    else { hz.addColorStop(0, 'rgba(196,214,234,0)'); hz.addColorStop(1, 'rgba(196,214,234,0.6)'); }
    x.fillStyle = hz; x.fillRect(0, 0, W, H);
    return c;
  }
  /* 星 */
  const stars = [];
  (function () {
    const r = U.rng(99);
    for (let i = 0; i < 70; i++) stars.push([PAN_AZ + r.range(-80, 80) * D, r.range(8, 75) * D, r.range(0.6, 1.6), r() * 10]);
  })();

  sky.init = function () {
    cloudSpr = [];
    for (let s = 0; s < 4; s++) { const row = []; for (let t = 0; t < TINTS.length; t++) row.push(makeCloud(1000 + s * 17, TINTS[t])); cloudSpr.push(row); }
    pano = makePano(false); panoN = makePano(true);
  };

  /* 方位・高さ → 画面 */
  function pAzEl(az, el) {
    const ce = Math.cos(el);
    return cam.pdir(Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce);
  }

  /* 雲の色の段階 */
  function cloudTint(t) {
    if (t < 0.7) return [0, 0];
    if (t < 0.8) return [0, (t - 0.7) / 0.1];
    if (t < 0.87) return [1, (t - 0.8) / 0.07];
    if (t < 0.95) return [2, (t - 0.87) / 0.08];
    return [3, 0];
  }

  /* 背景をまとめて描く（world: tod, cloudT, t） */
  let skyC = null;
  const SKY_S = 0.6;
  sky.draw = function (ctx0, w) {
    const W = cam.W, H = cam.H, f = cam.f;
    const hy = cam.horizonY();
    /* 空・夕焼けの広がり・雲は、小さなキャンバスに描いて引きのばす（なめらかなので粗くてよい） */
    const cw = Math.ceil(W * SKY_S), ch = Math.ceil(H * SKY_S);
    if (!skyC || skyC.width !== cw || skyC.height !== ch) skyC = U.canvas(cw, ch);
    const ctx = skyC.getContext('2d');
    ctx.setTransform(SKY_S, 0, 0, SKY_S, 0, 0);
    /* 空のグラデーション */
    const zen = sky.zen, hor = sky.hor;
    const y0 = hy - f * Math.tan(60 * D), g1 = ctx.createLinearGradient(0, y0, 0, hy);
    g1.addColorStop(0, U.css(zen));
    g1.addColorStop(0.55, U.css(U.mix(zen, hor, 0.35)));
    g1.addColorStop(0.85, U.css(U.mix(zen, hor, 0.75)));
    g1.addColorStop(1, U.css(hor));
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, Math.min(H, hy + 2));

    /* 太陽の方向の明るさ（夕方は大きく広がる） */
    const sunOn = pAzEl(sky.sunAz, Math.max(sky.sunEl, -2 * D));
    const ssx = cam.sx, ssy = cam.sy;
    const glowA = 0.25 + sky.dusk * 0.6;
    if (cam.sz > 0 && glowA > 0.01) {
      const R = H * (0.35 + sky.dusk * 0.9);
      const gc = U.mix([255, 246, 220], [255, 150, 70], sky.dusk);
      const gr = ctx.createRadialGradient(ssx, ssy, 0, ssx, ssy, R);
      gr.addColorStop(0, U.css(gc, glowA * (1 - sky.night * 0.8)));
      gr.addColorStop(0.4, U.css(gc, glowA * 0.35 * (1 - sky.night * 0.8)));
      gr.addColorStop(1, U.css(gc, 0));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.min(H, hy + 2));
    }

    /* 雲 */
    if (cloudSpr) {
      const ti = cloudTint(sky.tod);
      for (const c of clouds) {
        const az = c.az + w.cloudT * 0.6 * D * c.sp;
        if (!pAzEl(az, c.el)) continue;
        const cw = c.w * f, ch = cw * 200 / 420;
        const x = cam.sx - cw / 2, y = cam.sy - ch * 0.75;
        if (x > W || x + cw < 0 || y > hy || y + ch < 0) continue;
        const row = cloudSpr[c.sh];
        const a = 0.92 * (1 - sky.night * 0.35);
        ctx.save();
        if (c.flip) { ctx.translate(cam.sx * 2, 0); ctx.scale(-1, 1); }
        ctx.globalAlpha = a;
        ctx.drawImage(row[ti[0]], x, y, cw, ch);
        if (ti[1] > 0 && ti[0] + 1 < row.length) { ctx.globalAlpha = a * ti[1]; ctx.drawImage(row[ti[0] + 1], x, y, cw, ch); }
        ctx.restore();
      }
    }
    const hb = Math.min(H, hy + 2);
    if (hb > 0) ctx0.drawImage(skyC, 0, 0, cw, Math.min(ch, hb * SKY_S), 0, 0, W, Math.min(H, hb));
    {
      const ctx = ctx0;
    /* 星 */
    if (sky.night > 0.05) {
      /* またたきは4段階にまとめて、段階ごとに1回で塗る */
      ctx.fillStyle = '#fff';
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        let any = false;
        for (const s of stars) {
          if (!pAzEl(s[0], s[1])) continue;
          if (cam.sx < -4 || cam.sx > W + 4 || cam.sy < -4 || cam.sy > hy) continue;
          const tw = 0.5 + 0.5 * Math.sin(w.t * 1.7 + s[3]);
          const lv = Math.min(3, (tw * 4) | 0);
          if (lv !== b) continue;
          const lo = U.sstep(0, 0.4 * H, hy - cam.sy);
          if (lo < 0.05) continue;
          const sz = s[2] * (0.6 + 0.4 * lo);
          ctx.rect(cam.sx - sz * 0.5, cam.sy - sz * 0.5, sz, sz);
          any = true;
        }
        if (!any) continue;
        ctx.globalAlpha = sky.night * (0.55 + 0.45 * ((b + 0.5) / 4 * 2 - 1));
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    /* 月（宵） */
    if (sky.night > 0.02 && pAzEl(338 * D, 24 * D)) {
      const mx = cam.sx, my = cam.sy, mr = f * 0.0045 + 3;
      ctx.globalAlpha = sky.night;
      const mg = ctx.createRadialGradient(mx, my, mr, mx, my, mr * 6);
      mg.addColorStop(0, 'rgba(230,230,255,0.25)'); mg.addColorStop(1, 'rgba(230,230,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - mr * 6, my - mr * 6, mr * 12, mr * 12);
      ctx.fillStyle = 'rgb(250,246,226)';
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, U.TAU); ctx.fill();
      ctx.fillStyle = U.css(U.mix(sky.zen, sky.hor, 0.2));
      ctx.beginPath(); ctx.arc(mx + mr * 0.45, my - mr * 0.2, mr * 0.92, 0, U.TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 太陽 */
    if (sky.sunEl > -1.5 * D && sunOn) {
      const r = f * 0.0085 + 2;
      const sc = U.mix([255, 252, 236], [255, 168, 90], sky.dusk);
      const gr = ctx.createRadialGradient(ssx, ssy, 0, ssx, ssy, r * 5);
      gr.addColorStop(0, U.css(sc, 1)); gr.addColorStop(0.2, U.css(sc, 0.95)); gr.addColorStop(0.3, U.css(sc, 0.35)); gr.addColorStop(1, U.css(sc, 0));
      ctx.fillStyle = gr; ctx.fillRect(ssx - r * 5, ssy - r * 5, r * 10, r * 10);
    }

    }
    {
    const ctx = ctx0;
    /* 遠くの街並み：方位に沿って短冊で貼る（端のゆがみを抑える） */
    if (pano) {
      const strips = 10, camAz = cam.yaw, halfH = Math.atan((W * 0.5) / f) + 4 * D;
      const pxDeg = PAN_PX_DEG, pw = pano.width, ph = pano.height;
      const ny = Math.max(sky.night, sky.dusk * 0.55);
      for (let i = 0; i < strips; i++) {
        const a0 = camAz - halfH + (2 * halfH) * i / strips, a1 = a0 + (2 * halfH) / strips;
        const u0 = (U.wrapAngle(a0 - PAN_AZ) + PAN_W / 2) / D * pxDeg, u1 = (U.wrapAngle(a1 - PAN_AZ) + PAN_W / 2) / D * pxDeg;
        if (u1 <= 0 || u0 >= pw || u1 <= u0) continue;
        const da0 = a0 - camAz, da1 = a1 - camAz;
        const sx0 = cam.cx + f * Math.tan(da0) / Math.cos(cam.pitch), sx1 = cam.cx + f * Math.tan(da1) / Math.cos(cam.pitch);
        /* 高さ：pdir で上端と下端を求める（帯の中央で） */
        const am = (a0 + a1) * 0.5;
        pAzEl(am, PAN_EL1 * D); const yt = cam.sy;
        pAzEl(am, PAN_EL0 * D); const yb = cam.sy;
        const cu0 = Math.max(0, u0), cu1 = Math.min(pw, u1);
        const k = (sx1 - sx0) / (u1 - u0);
        const dx0 = sx0 + (cu0 - u0) * k, dw = (cu1 - cu0) * k + 0.6;
        if (ny < 0.999) { ctx.globalAlpha = 1; ctx.drawImage(pano, cu0, 0, cu1 - cu0, ph, dx0, yt, dw, yb - yt); }
        if (ny > 0.001) { ctx.globalAlpha = ny; ctx.drawImage(panoN, cu0, 0, cu1 - cu0, ph, dx0, yt, dw, yb - yt); }
      }
      ctx.globalAlpha = 1;
      /* 遠くの地面 */
      pAzEl(camAz, PAN_EL0 * D);
      const yb = cam.sy;
      if (yb < H) {
        const gc = U.mix(U.mix([128, 136, 140], [36, 38, 58], sky.night), sky.hor, 0.25);
        ctx.fillStyle = U.css(gc);
        ctx.fillRect(0, yb - 0.5, W, H - yb + 1);
      }
    }
    }
  };

  /* 雲の影がなくても、太陽の向き（画面上）を返す */
  sky.sunScreen = function () { if (!pAzEl(sky.sunAz, sky.sunEl)) return null; return { x: cam.sx, y: cam.sy }; };
})(window);
