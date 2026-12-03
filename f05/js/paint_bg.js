/* f05 — 遠景: 空の雲、遠い山なみ、杉の山、遠くの集落
   mode: 'autumn'(雪のない晩秋) / 'snow'(雪をかぶった姿) */
(function () {
  'use strict';
  const S = window.S;
  const { clamp, lerp, smooth, sstep } = S;

  const NZ = S.makeNoise(4711);

  // ---- 稜線 ------------------------------------------------------------
  S.ridge1 = function (x) {
    const u = x - S.W * 0.5;
    return (
      232 +
      (NZ.fbm1(u / 430 + 10.3, 5) - 0.5) * 210 +
      (NZ.fbm1(u / 46 + 3.3, 3) - 0.5) * 16 -
      78 * Math.exp(-Math.pow((u - 300) / 190, 2)) -
      40 * Math.exp(-Math.pow((u + 520) / 260, 2))
    );
  };
  S.ridge2 = function (x) {
    const u = x - S.W * 0.5;
    return 318 + (NZ.fbm1(u / 250 + 41.7, 4) - 0.5) * 130 - 30 * Math.exp(-Math.pow((u - 620) / 200, 2));
  };
  S.hill3 = function (x) {
    const u = x - S.W * 0.5;
    return (
      392 -
      168 * Math.exp(-Math.pow((u + 330) / 300, 2)) -
      70 * Math.exp(-Math.pow((u + 760) / 260, 2)) -
      52 * Math.exp(-Math.pow((u - 700) / 240, 2)) +
      (NZ.fbm1(u / 120 + 77.1, 3) - 0.5) * 30
    );
  };
  S.skyline = function (x) {
    return Math.min(S.ridge1(x), S.ridge2(x), S.hill3(x) - 26);
  };

  function silhouette(ctx, fn, baseY) {
    ctx.beginPath();
    ctx.moveTo(-10, baseY);
    for (let x = -10; x <= S.W + 10; x += 4) ctx.lineTo(x, fn(x));
    ctx.lineTo(S.W + 10, baseY);
    ctx.closePath();
  }

  // 尾根と谷の陰影(左上から光)。尾根すじを蛇行させ、右側に影・左側に光をやわらかく置く
  function spur(ctx, x, y, len, lean, wd, rng, lit, shade, depth) {
    const k = 6;
    const pts = [[x, y]];
    let px = x,
      py = y,
      l = lean;
    for (let i = 1; i <= k; i++) {
      l += rng.r(-0.22, 0.22);
      px += (l * len) / k;
      py += (len / k) * rng.r(0.8, 1.2);
      pts.push([px, py]);
    }
    const zero = (c) => c.replace(/[\d.]+\)$/, '0)');
    for (let side = 0; side < 2; side++) {
      const sgn = side === 0 ? 1 : -1;
      const w = side === 0 ? wd : wd * 0.75;
      const g = ctx.createLinearGradient(x + lean * len * 0.5, 0, x + lean * len * 0.5 + sgn * w, 0);
      g.addColorStop(0, side === 0 ? shade : lit);
      g.addColorStop(1, zero(side === 0 ? shade : lit));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i <= k; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      for (let i = k; i >= 0; i--) {
        const t = i / k;
        ctx.lineTo(pts[i][0] + sgn * w * (0.25 + 0.75 * t), pts[i][1] + len * 0.06);
      }
      ctx.closePath();
      ctx.fill();
    }
    if (depth > 0) {
      const n = rng.i(1, 2);
      for (let j = 0; j < n; j++) {
        const i = rng.i(1, k - 2);
        spur(ctx, pts[i][0], pts[i][1], len * rng.r(0.4, 0.6), lean + rng.r(-0.7, 0.7), wd * 0.55, rng, lit, shade, depth - 1);
      }
    }
  }
  function ridgelets(ctx, fn, baseY, rng, count, lit, shade, lenK) {
    for (let i = 0; i < count; i++) {
      const x = -40 + ((S.W + 80) * (i + rng())) / count;
      const top = fn(x);
      const yT = top + rng() * rng() * 14;
      const len = rng.r(70, 170) * lenK;
      spur(ctx, x, yT, len, rng.r(-0.5, 0.5), len * rng.r(0.22, 0.42), rng, lit, shade, 2);
    }
  }

  let stippleTile = null,
    blotchTile = null;
  function tiles() {
    if (stippleTile) return;
    stippleTile = S.noiseTile(256, 72, 2, 901, (t) => {
      const a = sstep(0.52, 0.66, t);
      return [255, 255, 255, a * 255];
    });
    blotchTile = S.noiseTile(256, 6, 4, 902, (t) => {
      const a = sstep(0.42, 0.7, t);
      return [255, 255, 255, a * 255];
    });
  }
  // 白タイルを色つきパターンに
  function tinted(tile, color) {
    const m = S.mk(tile.width, tile.height);
    m.ctx.drawImage(tile, 0, 0);
    m.ctx.globalCompositeOperation = 'source-in';
    m.ctx.fillStyle = color;
    m.ctx.fillRect(0, 0, tile.width, tile.height);
    return m.c;
  }
  function patFill(ctx, tile, color, alpha, sx, sy) {
    const pat = ctx.createPattern(tinted(tile, color), 'repeat');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.scale(sx, sy);
    ctx.fillStyle = pat;
    ctx.fillRect(-10, 0, (S.W + 20) / sx, 520 / sy);
    ctx.restore();
  }

  // ---- 小さな木(遠景用) -------------------------------------------------
  function miniConifer(ctx, x, yb, h, w, snow, tone, rng) {
    const tiers = 4;
    // 本体
    ctx.beginPath();
    ctx.moveTo(x, yb - h);
    for (let i = 1; i <= tiers; i++) {
      const t = i / tiers;
      const ww = w * (0.25 + 0.75 * t);
      ctx.lineTo(x + ww, yb - h + h * t * 0.96);
      if (i < tiers) ctx.lineTo(x + ww * 0.45, yb - h + h * t * 0.9);
    }
    ctx.lineTo(x, yb);
    for (let i = tiers; i >= 1; i--) {
      const t = i / tiers;
      const ww = w * (0.25 + 0.75 * t);
      if (i < tiers) ctx.lineTo(x - ww * 0.45, yb - h + h * t * 0.9);
      ctx.lineTo(x - ww, yb - h + h * t * 0.96);
    }
    ctx.closePath();
    if (!snow) {
      const g = 38 + tone * 34;
      ctx.fillStyle = S.rgb(22 + tone * 26, g + 14, 30 + tone * 18);
      ctx.fill();
      // 左上の光
      ctx.fillStyle = S.rgb(70 + tone * 40, 104 + tone * 30, 62, 0.42);
      ctx.beginPath();
      ctx.moveTo(x, yb - h);
      ctx.lineTo(x - w * 0.9, yb - h * 0.08);
      ctx.lineTo(x - w * 0.15, yb - h * 0.2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = S.rgb(40 + tone * 20, 58 + tone * 22, 56 + tone * 18);
      ctx.fill();
      // 枝の段ごとの雪
      ctx.strokeStyle = 'rgba(244,247,252,0.95)';
      ctx.lineCap = 'round';
      for (let i = 0; i < tiers; i++) {
        const t0 = i / tiers,
          t1 = (i + 0.72) / tiers;
        const w1 = w * (0.25 + 0.75 * t1) * 0.92;
        const y0 = yb - h + h * t0 * 0.92 + (i ? h * 0.03 : 0),
          y1 = yb - h + h * t1 * 0.96;
        ctx.lineWidth = Math.max(1, h * (0.05 + 0.02 * (i === 0)));
        ctx.beginPath();
        ctx.moveTo(x - w1, y1);
        ctx.quadraticCurveTo(x - w1 * 0.3, y0 + (y1 - y0) * 0.3, x, y0);
        ctx.quadraticCurveTo(x + w1 * 0.3, y0 + (y1 - y0) * 0.3, x + w1, y1);
        ctx.stroke();
      }
    }
  }
  function miniDecid(ctx, x, yb, h, w, snow, kind, rng) {
    // 幹
    ctx.strokeStyle = snow ? 'rgba(70,66,70,0.8)' : 'rgba(58,44,36,0.85)';
    ctx.lineWidth = Math.max(0.8, h * 0.05);
    ctx.beginPath();
    ctx.moveTo(x, yb);
    ctx.lineTo(x, yb - h * 0.55);
    ctx.stroke();
    const cols = snow
      ? [
          [176, 184, 196],
          [160, 170, 184],
          [190, 197, 208],
        ]
      : kind === 0
      ? [
          [132, 82, 52],
          [146, 94, 56],
          [116, 72, 48],
        ]
      : kind === 1
      ? [
          [156, 130, 72],
          [144, 118, 64],
          [168, 144, 86],
        ]
      : [
          [104, 92, 84],
          [120, 106, 96],
          [92, 82, 76],
        ];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = rng() * S.TAU,
        rr = rng() * 0.6;
      const px = x + Math.cos(a) * rr * w,
        py = yb - h * 0.68 + Math.sin(a) * rr * h * 0.34;
      const c = cols[i % 3];
      ctx.fillStyle = S.rgb(c[0], c[1], c[2], snow ? 0.6 : kind === 2 ? 0.5 : 0.86);
      ctx.beginPath();
      ctx.arc(px, py, w * rng.r(0.3, 0.52), 0, S.TAU);
      ctx.fill();
    }
    if (snow) {
      ctx.fillStyle = 'rgba(244,247,251,0.85)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + rng.r(-0.6, 0.6) * w, yb - h * rng.r(0.74, 0.98), w * rng.r(0.16, 0.28), 0, S.TAU);
        ctx.fill();
      }
    }
  }
  S.miniConifer = miniConifer;
  S.miniDecid = miniDecid;

  // 山の木のリスト(秋と雪で同じ配置)
  let hillTrees = null;
  function buildHillTrees() {
    const r = S.rng(2025);
    const list = [];
    const W = S.W;
    const n = Math.round(W * 1.15);
    for (let i = 0; i < n; i++) {
      const x = r.r(-20, W + 20);
      const top = S.hill3(x);
      const span = 462 - top;
      const t = Math.pow(r(), 0.8);
      const yb = top + 6 + t * span;
      const near = clamp((yb - 250) / 210, 0, 1);
      const h = lerp(20, 56, near) * r.r(0.7, 1.3);
      const k = r();
      const type = k < 0.84 ? 0 : 1;
      list.push({ x, yb, h, w: type === 0 ? h * r.r(0.2, 0.27) : h * r.r(0.3, 0.42), type, kind: r.i(0, 2), tone: r(), seed: r.i(1, 1e6) });
    }
    list.sort((a, b) => a.yb - b.yb);
    hillTrees = list;
  }

  function miniHouse(ctx, x, yb, w, snow) {
    const h = w * 0.95;
    // 壁
    ctx.fillStyle = snow ? '#4a4442' : '#40352e';
    ctx.fillRect(x - w * 0.36, yb - w * 0.3, w * 0.72, w * 0.3);
    ctx.fillStyle = 'rgba(236,230,214,0.85)';
    ctx.fillRect(x - w * 0.12, yb - w * 0.22, w * 0.24, w * 0.1);
    // 屋根
    ctx.beginPath();
    ctx.moveTo(x, yb - h);
    ctx.lineTo(x + w * 0.52, yb - w * 0.26);
    ctx.lineTo(x - w * 0.52, yb - w * 0.26);
    ctx.closePath();
    ctx.fillStyle = snow ? '#eef2f7' : '#6a5c4e';
    ctx.fill();
    ctx.fillStyle = snow ? '#3f3a38' : '#3a302a';
    ctx.beginPath();
    ctx.moveTo(x, yb - h * 0.78);
    ctx.lineTo(x + w * 0.3, yb - w * 0.26);
    ctx.lineTo(x - w * 0.3, yb - w * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(236,230,214,0.8)';
    ctx.fillRect(x - w * 0.07, yb - h * 0.55, w * 0.14, w * 0.1);
  }

  // ---- 遠景レイヤー本体 --------------------------------------------------
  S.paintFar = function (ctx, mode) {
    tiles();
    if (!hillTrees) buildHillTrees();
    const snow = mode === 'snow';
    const W = S.W;
    let rng;

    // --- いちばん遠い高い山 ---
    ctx.save();
    silhouette(ctx, S.ridge1, 480);
    ctx.clip();
    let g = ctx.createLinearGradient(0, 120, 0, 440);
    if (!snow) {
      g.addColorStop(0, '#7890b2');
      g.addColorStop(0.55, '#93a6bf');
      g.addColorStop(1, '#b7c3d0');
    } else {
      g.addColorStop(0, '#f6f8fc');
      g.addColorStop(0.5, '#e6ecf3');
      g.addColorStop(1, '#d6dee8');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 480);
    rng = S.rng(11);
    if (!snow) {
      ridgelets(ctx, S.ridge1, 430, rng, 34, 'rgba(214,224,238,0.20)', 'rgba(52,70,104,0.22)', 1.15);
      patFill(ctx, blotchTile, 'rgb(92,104,96)', 0.22, 0.9, 0.5);
      patFill(ctx, stippleTile, 'rgb(60,76,90)', 0.12, 0.5, 0.5);
    } else {
      ridgelets(ctx, S.ridge1, 430, rng, 34, 'rgba(255,255,255,0.5)', 'rgba(124,150,192,0.30)', 1.15);
      // 山すその森が雪の下から透ける
      const m = S.mk(W, 480);
      m.ctx.fillStyle = m.ctx.createPattern(tinted(stippleTile, 'rgb(84,98,116)'), 'repeat');
      m.ctx.scale(0.5, 0.5);
      m.ctx.fillRect(0, 0, W * 2, 960);
      m.ctx.setTransform(1, 0, 0, 1, 0, 0);
      m.ctx.globalCompositeOperation = 'destination-in';
      const mg = m.ctx.createLinearGradient(0, 230, 0, 430);
      mg.addColorStop(0, 'rgba(0,0,0,0)');
      mg.addColorStop(1, 'rgba(0,0,0,0.6)');
      m.ctx.fillStyle = mg;
      m.ctx.fillRect(0, 0, W, 480);
      ctx.drawImage(m.c, 0, 0);
    }
    // 谷のもや
    g = ctx.createLinearGradient(0, 250, 0, 440);
    g.addColorStop(0, snow ? 'rgba(226,232,240,0)' : 'rgba(214,222,226,0)');
    g.addColorStop(1, snow ? 'rgba(226,232,240,0.8)' : 'rgba(214,222,226,0.75)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 480);
    ctx.restore();

    // --- 中くらいの山(森) ---
    ctx.save();
    silhouette(ctx, S.ridge2, 480);
    ctx.clip();
    g = ctx.createLinearGradient(0, 230, 0, 450);
    if (!snow) {
      g.addColorStop(0, '#5d6c6c');
      g.addColorStop(0.6, '#77837a');
      g.addColorStop(1, '#99a294');
    } else {
      g.addColorStop(0, '#e3e9f0');
      g.addColorStop(0.6, '#d3dbe5');
      g.addColorStop(1, '#cdd6e0');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 480);
    rng = S.rng(12);
    if (!snow) {
      patFill(ctx, blotchTile, 'rgb(136,92,58)', 0.34, 0.55, 0.3);
      ctx.save();
      ctx.translate(90, 31);
      patFill(ctx, blotchTile, 'rgb(160,134,66)', 0.26, 0.4, 0.24);
      ctx.translate(55, 17);
      patFill(ctx, blotchTile, 'rgb(44,66,56)', 0.5, 0.48, 0.28);
      ctx.restore();
      ridgelets(ctx, S.ridge2, 440, rng, 30, 'rgba(190,196,170,0.14)', 'rgba(30,44,52,0.22)', 0.75);
      patFill(ctx, stippleTile, 'rgb(34,48,44)', 0.3, 0.42, 0.42);
    } else {
      ridgelets(ctx, S.ridge2, 440, rng, 30, 'rgba(255,255,255,0.4)', 'rgba(110,134,170,0.26)', 0.75);
      patFill(ctx, stippleTile, 'rgb(70,84,96)', 0.5, 0.42, 0.42);
      ctx.save();
      ctx.translate(37, 13);
      patFill(ctx, blotchTile, 'rgb(244,247,251)', 0.5, 0.5, 0.26);
      ctx.restore();
    }
    g = ctx.createLinearGradient(0, 330, 0, 450);
    g.addColorStop(0, snow ? 'rgba(224,230,238,0)' : 'rgba(206,214,212,0)');
    g.addColorStop(1, snow ? 'rgba(224,230,238,0.7)' : 'rgba(206,214,212,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 480);
    ctx.restore();

    // --- 手前の杉山(木を1本ずつ) ---
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-10, 480);
    for (let x = -10; x <= W + 10; x += 4) ctx.lineTo(x, S.hill3(x) + 4);
    ctx.lineTo(W + 10, 480);
    ctx.closePath();
    g = ctx.createLinearGradient(0, 220, 0, 460);
    if (!snow) {
      g.addColorStop(0, '#2c4136');
      g.addColorStop(1, '#3b4f3c');
    } else {
      g.addColorStop(0, '#9aa8b4');
      g.addColorStop(1, '#c2ccd6');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < hillTrees.length; i++) {
      const t = hillTrees[i];
      const r = S.rng(t.seed);
      if (t.type === 0) miniConifer(ctx, t.x, t.yb, t.h, t.w, snow, t.tone, r);
      else miniDecid(ctx, t.x, t.yb, t.h * 0.8, t.w, snow, t.kind, r);
      // 奥ほど霞む
      if ((i & 63) === 63) {
        const yy = t.yb;
        const a = 0.05 * (1 - clamp((yy - 240) / 220, 0, 1));
        if (a > 0.004) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = snow ? 'rgba(226,232,240,' + a + ')' : 'rgba(196,208,214,' + a + ')';
          ctx.fillRect(0, 0, W, yy + 4);
          ctx.restore();
        }
      }
    }
    // 遠くの集落
    const cx = W * 0.5;
    const hs = [
      [cx + 250, 455, 30],
      [cx + 318, 452, 24],
      [cx + 468, 456, 34],
      [cx - 620, 456, 30],
      [cx + 600, 453, 26],
    ];
    for (const h of hs) miniHouse(ctx, h[0], h[1], h[2], snow);
    // ふもとの木立
    rng = S.rng(31);
    for (let i = 0; i < 70; i++) {
      const x = rng.r(-10, W + 10);
      const yb = rng.r(452, 462);
      const h = rng.r(20, 40);
      if (rng() < 0.5) miniConifer(ctx, x, yb, h, h * 0.24, snow, rng(), rng);
      else miniDecid(ctx, x, yb, h * 0.85, h * 0.36, snow, rng.i(0, 2), rng);
    }
    // 地面との境のもや
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    g = ctx.createLinearGradient(0, 400, 0, 466);
    g.addColorStop(0, snow ? 'rgba(232,237,243,0)' : 'rgba(210,216,206,0)');
    g.addColorStop(1, snow ? 'rgba(232,237,243,0.55)' : 'rgba(210,216,206,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 380, W, 100);
    ctx.restore();
  };

  // ---- 雲 --------------------------------------------------------------
  S.makeClouds = function () {
    const w = 640,
      h = 256;
    const nz = S.makeNoise(555);
    // 晴れた日のちぎれ雲
    const fair = S.mk(w, h);
    let img = fair.ctx.createImageData(w, h);
    let d = img.data,
      p = 0;
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const n = nz.fbm((x / w) * 6, y / 44, 5, 6);
        const n2 = nz.fbm((x / w) * 6 + 0.05, y / 44 - 0.16, 4, 6);
        const cover = sstep(0.56 - v * 0.08, 0.78, n) * (0.25 + 0.75 * sstep(0.02, 0.3, v)) * (1 - sstep(0.86, 1, v));
        const sh = clamp(0.5 + (n2 - n) * 6, 0, 1);
        d[p++] = lerp(196, 255, sh);
        d[p++] = lerp(204, 253, sh);
        d[p++] = lerp(220, 248, sh);
        d[p++] = cover * 235;
      }
    }
    fair.ctx.putImageData(img, 0, 0);
    // 雪雲(横にタイル)
    const deck = S.mk(w, h);
    img = deck.ctx.createImageData(w, h);
    d = img.data;
    p = 0;
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const n = nz.fbm((x / w) * 6, (y / h) * 5 + 9, 5, 6);
        const n2 = nz.fbm((x / w) * 12 + 3, (y / h) * 7 + 2, 3, 12);
        const t = clamp(n * 1.25 - 0.12 + (n2 - 0.5) * 0.25, 0, 1);
        const lightUp = v * 0.35;
        d[p++] = lerp(120, 206, t) + lightUp * 40;
        d[p++] = lerp(128, 210, t) + lightUp * 38;
        d[p++] = lerp(142, 218, t) + lightUp * 34;
        d[p++] = 255 * (0.97 - 0.3 * sstep(0.6, 1, v));
      }
    }
    deck.ctx.putImageData(img, 0, 0);
    return { fair: fair.c, deck: deck.c };
  };
})();
