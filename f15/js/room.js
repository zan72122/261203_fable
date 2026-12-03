// f15 ふうせん — へや（遠近・背景は一度だけ描いておく）
'use strict';

const View = {
  W: 0, H: 0, U: 0, cx: 0, yh: 0, dpr: 1,
  Hc: 0.56,     // 目の高さ
  Zb: 2.545,    // 奥の壁までの距離
  setup(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.U = Math.min(H, W / 1.34);
    this.cx = W / 2;
    this.yh = H - 0.62 * this.U;
  },
  // 世界 (X 右, Y 上, Z 奥) → 画面
  px(X, Z) { return this.cx + X / Z * this.U; },
  py(Y, Z) { return this.yh + (this.Hc - Y) / Z * this.U; },
  sc(Z) { return this.U / Z; },
  floorY(Z) { return this.yh + this.Hc / Z * this.U; },
  // 画面の y（床の上）→ Z
  zOfFloorY(y) { return this.Hc * this.U / Math.max(1, y - this.yh); },
  get floorLine() { return this.floorY(this.Zb); },
  // ノズルの先（ふうせんの口）
  get nozzleX() { return this.cx; },
  get nozzleY() { return this.H - 0.215 * this.U; },
  get standFloorY() { return this.floorY(1.0); },
};

const Room = (function () {
  let bg = null;
  const motes = [];

  function build() {
    const V = View, dpr = V.dpr;
    bg = makeCanvas(V.W * dpr, V.H * dpr);
    const g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rng = makeRng(20201203);
    const W = V.W, H = V.H, U = V.U;
    const fl = V.floorLine;
    const sB = V.sc(V.Zb);

    // ---- 壁 ----
    let gr = g.createLinearGradient(0, 0, 0, fl);
    gr.addColorStop(0, '#e9dcc8');
    gr.addColorStop(0.6, '#f3e9d9');
    gr.addColorStop(1, '#efe3d0');
    g.fillStyle = gr; g.fillRect(0, 0, W, fl + 1);
    // かべ紙のたてじま（ごくうすく）
    const stripe = 0.085 * sB;
    for (let x = V.cx - Math.ceil(V.cx / stripe) * stripe, i = 0; x < W; x += stripe, i++) {
      if (i % 2) continue;
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(x, 0, stripe, fl);
    }
    // 小さな花もよう
    for (let y = 0.05 * sB, r = 0; y < fl - 0.1 * sB; y += 0.17 * sB, r++) {
      for (let x = V.cx - 3 * U + (r % 2) * 0.085 * sB; x < W; x += 0.17 * sB) {
        if (x < -10) continue;
        g.fillStyle = 'rgba(214,170,150,0.16)';
        for (let p = 0; p < 4; p++) {
          const a = p * Math.PI / 2;
          g.beginPath(); g.arc(x + Math.cos(a) * 0.009 * sB, y + Math.sin(a) * 0.009 * sB, 0.006 * sB, 0, TAU); g.fill();
        }
      }
    }
    // 窓の光が壁にあたる（左が明るく）
    const wx = V.px(-1.05, V.Zb), wy = V.py(1.1, V.Zb);
    gr = g.createRadialGradient(wx, wy, 0, wx, wy, U * 1.1);
    gr.addColorStop(0, 'rgba(255,250,235,0.55)');
    gr.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, fl);
    // すみが少し暗い
    gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(120,90,60,0.10)');
    gr.addColorStop(0.25, 'rgba(120,90,60,0)');
    gr.addColorStop(0.75, 'rgba(120,90,60,0)');
    gr.addColorStop(1, 'rgba(120,90,60,0.16)');
    g.fillStyle = gr; g.fillRect(0, 0, W, fl);

    drawWindow(g, rng);
    drawPicture(g);

    // ---- はば木 ----
    const bh = 0.07 * sB;
    gr = g.createLinearGradient(0, fl - bh, 0, fl);
    gr.addColorStop(0, '#fbf7f0'); gr.addColorStop(0.15, '#f1ebe1'); gr.addColorStop(1, '#ddd2c2');
    g.fillStyle = gr; g.fillRect(0, fl - bh, W, bh);
    g.fillStyle = 'rgba(90,60,40,0.18)'; g.fillRect(0, fl - bh - 1, W, 1.2);

    // ---- 床（板の遠近） ----
    drawFloor(g, rng);
    drawRug(g);
    drawPlant(g);

    // 画面の上下左右を少し暗く（目が真ん中へいく）
    gr = g.createRadialGradient(V.cx, H * 0.55, U * 0.35, V.cx, H * 0.55, Math.max(W, H) * 0.85);
    gr.addColorStop(0, 'rgba(60,40,30,0)');
    gr.addColorStop(1, 'rgba(60,40,30,0.22)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);

    // ほこりの粒（光の中でただよう）
    motes.length = 0;
    for (let i = 0; i < 26; i++) motes.push({ x: rr(0, 1), y: rr(0, 1), ph: rr(0, TAU), s: rr(0.6, 1.6) });
  }

  function drawWindow(g, rng) {
    const V = View, Z = V.Zb, U = V.U;
    const x0 = V.px(-1.6, Z), x1 = V.px(-0.5, Z);
    const y0 = V.py(1.62, Z), y1 = V.py(0.66, Z);
    const w = x1 - x0, h = y1 - y0;
    const s = V.sc(Z);
    const fr = 0.045 * s;
    // 外の景色
    let gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, '#7fb8ec'); gr.addColorStop(0.65, '#b9dcf5'); gr.addColorStop(1, '#e3f1f7');
    g.fillStyle = gr; g.fillRect(x0, y0, w, h);
    // 雲
    for (let i = 0; i < 5; i++) {
      const cx = x0 + w * rng(), cy = y0 + h * (0.15 + 0.35 * rng());
      for (let j = 0; j < 5; j++) {
        const r = h * (0.05 + 0.05 * rng());
        const gg = g.createRadialGradient(cx + (j - 2) * r * 0.9, cy + rng() * r * 0.3, 0, cx + (j - 2) * r * 0.9, cy, r * 1.4);
        gg.addColorStop(0, 'rgba(255,255,255,0.85)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gg; g.fillRect(x0, y0, w, h);
      }
    }
    // 遠くの木々
    for (let i = 0; i < 14; i++) {
      const cx = x0 + w * (i / 13), cy = y1 - h * (0.1 + 0.18 * rng());
      const r = h * (0.12 + 0.1 * rng());
      const gg = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
      const gc = 120 + rng() * 40;
      gg.addColorStop(0, 'rgba(' + (gc * 0.7 | 0) + ',' + (gc + 50 | 0) + ',' + (gc * 0.55 | 0) + ',0.95)');
      gg.addColorStop(1, 'rgba(70,130,70,0.0)');
      g.fillStyle = gg;
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(110,160,90,0.9)';
    g.fillRect(x0, y1 - h * 0.08, w, h * 0.08);
    // ガラスのつや
    gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.1)');
    g.fillStyle = gr; g.fillRect(x0, y0, w, h);
    // わく（十字で4まど）
    g.fillStyle = '#fbf8f2';
    g.fillRect(x0 - fr, y0 - fr, w + fr * 2, fr);
    g.fillRect(x0 - fr, y1, w + fr * 2, fr);
    g.fillRect(x0 - fr, y0 - fr, fr, h + fr * 2);
    g.fillRect(x1, y0 - fr, fr, h + fr * 2);
    g.fillRect(x0 + w / 2 - fr * 0.4, y0, fr * 0.8, h);
    g.fillRect(x0, y0 + h / 2 - fr * 0.4, w, fr * 0.8);
    g.strokeStyle = 'rgba(120,100,80,0.25)'; g.lineWidth = 1;
    g.strokeRect(x0 - fr, y0 - fr, w + fr * 2, h + fr * 2);
    // まど台
    gr = g.createLinearGradient(0, y1 + fr, 0, y1 + fr * 2.6);
    gr.addColorStop(0, '#fffdf8'); gr.addColorStop(1, '#ddd3c3');
    g.fillStyle = gr; g.fillRect(x0 - fr * 2.2, y1 + fr, w + fr * 4.4, fr * 1.6);
    // カーテン
    curtain(g, x0 - fr * 3.6, y0 - fr * 2.5, fr * 4.2, h + fr * 7, rng, -1);
    curtain(g, x1 - fr * 0.6, y0 - fr * 2.5, fr * 4.2, h + fr * 7, rng, 1);
    // カーテンレール
    g.fillStyle = '#c8b9a4';
    g.fillRect(x0 - fr * 4.2, y0 - fr * 2.9, w + fr * 8.4, fr * 0.6);
  }

  function curtain(g, x, y, w, h, rng, side) {
    const folds = 5;
    for (let i = 0; i < folds; i++) {
      const fx = x + w * i / folds, fw = w / folds;
      const gr = g.createLinearGradient(fx, 0, fx + fw, 0);
      gr.addColorStop(0, '#f6dcc6'); gr.addColorStop(0.5, '#fff3e6'); gr.addColorStop(1, '#ebc9ae');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(fx, y);
      g.lineTo(fx + fw, y);
      g.quadraticCurveTo(fx + fw + side * fw * 0.2, y + h * 0.6, fx + fw + side * fw * 0.35, y + h);
      g.lineTo(fx + side * fw * 0.35, y + h);
      g.quadraticCurveTo(fx + side * fw * 0.2, y + h * 0.6, fx, y);
      g.fill();
    }
  }

  // 子どもの絵（太陽と花）を額に
  function drawPicture(g) {
    const V = View, Z = V.Zb, s = V.sc(Z);
    const x = V.px(1.05, Z), y = V.py(1.25, Z);
    const w = 0.52 * s, h = 0.4 * s;
    g.fillStyle = 'rgba(80,50,30,0.15)'; g.fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h);
    g.fillStyle = '#b98a5a'; g.fillRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle = '#fffaf0'; g.fillRect(x - w / 2 + w * 0.07, y - h / 2 + h * 0.09, w * 0.86, h * 0.82);
    const ix = x - w / 2 + w * 0.07, iy = y - h / 2 + h * 0.09, iw = w * 0.86, ih = h * 0.82;
    g.lineCap = 'round';
    // 太陽
    g.fillStyle = '#ffb52e';
    g.beginPath(); g.arc(ix + iw * 0.78, iy + ih * 0.25, ih * 0.12, 0, TAU); g.fill();
    g.strokeStyle = '#ffb52e'; g.lineWidth = Math.max(1, ih * 0.025);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      g.beginPath();
      g.moveTo(ix + iw * 0.78 + Math.cos(a) * ih * 0.16, iy + ih * 0.25 + Math.sin(a) * ih * 0.16);
      g.lineTo(ix + iw * 0.78 + Math.cos(a) * ih * 0.22, iy + ih * 0.25 + Math.sin(a) * ih * 0.22);
      g.stroke();
    }
    // 地面と花
    g.strokeStyle = '#6cbf5a'; g.lineWidth = Math.max(1, ih * 0.03);
    g.beginPath(); g.moveTo(ix + iw * 0.05, iy + ih * 0.85); g.lineTo(ix + iw * 0.95, iy + ih * 0.82); g.stroke();
    const fc = ['#ff6f91', '#7a8cff', '#ff9a3c'];
    for (let i = 0; i < 3; i++) {
      const fx = ix + iw * (0.18 + i * 0.2), fy = iy + ih * (0.5 + (i % 2) * 0.08);
      g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, iy + ih * 0.84); g.stroke();
      g.fillStyle = fc[i];
      for (let p = 0; p < 5; p++) {
        const a = p * TAU / 5;
        g.beginPath(); g.arc(fx + Math.cos(a) * ih * 0.06, fy + Math.sin(a) * ih * 0.06, ih * 0.05, 0, TAU); g.fill();
      }
      g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(fx, fy, ih * 0.04, 0, TAU); g.fill();
    }
  }

  function drawFloor(g, rng) {
    const V = View, W = V.W, H = V.H, U = V.U;
    const fl = V.floorLine;
    // 板（Z 方向にのびる）。X のはば 0.2 ごと
    const pw = 0.2;
    const zN = 0.6, zF = V.Zb;
    const xMin = -(V.cx / U) * zF - 1, xMax = (V.cx / U) * zF + 1;
    for (let X = Math.floor(xMin / pw) * pw, i = 0; X < xMax; X += pw, i++) {
      const tone = 0.9 + rng() * 0.18;
      const base = [196 * tone, 150 * tone, 104 * tone];
      // 板の4すみ
      const ax = V.px(X, zF), bx = V.px(X + pw, zF);
      const cx = V.px(X + pw, zN), dx = V.px(X, zN);
      const yF = V.floorY(zF), yN = V.floorY(zN);
      const gr = g.createLinearGradient(0, yF, 0, H);
      gr.addColorStop(0, rgb(scaleC(base, 0.86)));
      gr.addColorStop(1, rgb(scaleC(base, 1.05)));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(ax, yF); g.lineTo(bx, yF); g.lineTo(cx, yN); g.lineTo(dx, yN); g.closePath(); g.fill();
      // 木目
      g.lineWidth = 0.8;
      for (let k = 0; k < 4; k++) {
        const fx = X + pw * (0.15 + rng() * 0.7);
        g.strokeStyle = 'rgba(110,70,40,' + (0.06 + rng() * 0.08).toFixed(3) + ')';
        g.beginPath();
        let first = true;
        for (let z = zF; z >= zN; z -= 0.1) {
          const wob = Math.sin(z * 9 + k * 3 + i) * 0.012;
          const x = V.px(fx + wob, z), y = V.floorY(z);
          if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y);
        }
        g.stroke();
      }
      // 板のつなぎ目（横の線）
      const zj = 0.9 + rng() * 1.5;
      g.strokeStyle = 'rgba(80,50,30,0.25)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(V.px(X, zj), V.floorY(zj)); g.lineTo(V.px(X + pw, zj), V.floorY(zj)); g.stroke();
      // 板と板のすきま
      g.strokeStyle = 'rgba(70,40,20,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(ax, yF); g.lineTo(dx, yN); g.stroke();
    }
    // 窓からの日だまり
    g.save();
    const pts = [[-1.55, 2.4], [-0.55, 2.4], [-0.05, 1.45], [-1.05, 1.45]];
    g.beginPath();
    pts.forEach((p, i) => { const x = V.px(p[0], p[1]), y = V.floorY(p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.closePath();
    g.fillStyle = 'rgba(255,240,200,0.22)';
    g.fill();
    g.restore();
    // ゆかのつや（窓がぼんやりうつる）
    const rx = V.px(-1.05, 2.0), ry = V.floorY(2.0);
    const gr2 = g.createRadialGradient(rx, ry, 0, rx, ry, U * 0.45);
    gr2.addColorStop(0, 'rgba(255,250,235,0.28)'); gr2.addColorStop(1, 'rgba(255,250,235,0)');
    g.save(); g.translate(rx, ry); g.scale(1, 0.35); g.translate(-rx, -ry);
    g.fillStyle = gr2; g.fillRect(rx - U, ry - U, U * 2, U * 2);
    g.restore();
    // 壁ぎわのかげ
    const gr3 = g.createLinearGradient(0, fl, 0, fl + U * 0.05);
    gr3.addColorStop(0, 'rgba(60,35,20,0.35)'); gr3.addColorStop(1, 'rgba(60,35,20,0)');
    g.fillStyle = gr3; g.fillRect(0, fl, W, U * 0.05);
  }

  // 台の下の丸いラグ
  function drawRug(g) {
    const V = View, U = V.U;
    const cz = 1.08, r = 0.62;
    const cx = V.px(0, cz), cy = V.floorY(cz);
    const rx = r * V.sc(cz), ry = (V.floorY(cz - r * 0.55) - V.floorY(cz + r * 0.55)) * 0.5;
    g.save();
    g.translate(cx, cy);
    g.scale(1, ry / rx);
    const rings = [['#e8eef7', 1], ['#9fbbe0', 0.93], ['#eef3fa', 0.86], ['#c9d9ef', 0.6], ['#eef3fa', 0.52]];
    rings.forEach(function (rc) {
      g.fillStyle = rc[0];
      g.beginPath(); g.arc(0, 0, rx * rc[1], 0, TAU); g.fill();
    });
    // 毛足
    const gr = g.createRadialGradient(-rx * 0.3, -rx * 0.3, 0, 0, 0, rx);
    gr.addColorStop(0, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(80,90,120,0.18)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  }

  // 奥の右すみの鉢植え
  function drawPlant(g) {
    const V = View;
    const Z = 2.35, X = 1.55;
    const s = V.sc(Z);
    const x = V.px(X, Z), y = V.floorY(Z);
    const pw = 0.24 * s, ph = 0.26 * s;
    // 葉
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i - 5) * 0.24;
      const len = (0.35 + (i % 3) * 0.08) * s;
      const ex = x + Math.cos(a) * len, ey = y - ph + Math.sin(a) * len;
      const gr = g.createLinearGradient(x, y - ph, ex, ey);
      gr.addColorStop(0, '#3d8a4a'); gr.addColorStop(1, '#79c26a');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x, y - ph);
      g.quadraticCurveTo(x + Math.cos(a + 0.5) * len * 0.6, y - ph + Math.sin(a + 0.5) * len * 0.6, ex, ey);
      g.quadraticCurveTo(x + Math.cos(a - 0.5) * len * 0.6, y - ph + Math.sin(a - 0.5) * len * 0.6, x, y - ph);
      g.fill();
    }
    // 鉢
    const gr = g.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0);
    gr.addColorStop(0, '#e9a27a'); gr.addColorStop(0.4, '#f5c29e'); gr.addColorStop(1, '#c2734d');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - pw / 2, y - ph); g.lineTo(x + pw / 2, y - ph);
    g.lineTo(x + pw * 0.38, y); g.lineTo(x - pw * 0.38, y); g.closePath(); g.fill();
    g.fillStyle = '#d98d65'; g.fillRect(x - pw * 0.54, y - ph - pw * 0.08, pw * 1.08, pw * 0.14);
    const sg = g.createRadialGradient(x, y, 0, x, y, pw);
    sg.addColorStop(0, 'rgba(50,30,20,0.3)'); sg.addColorStop(1, 'rgba(50,30,20,0)');
    g.save(); g.translate(x, y); g.scale(1, 0.25); g.translate(-x, -y);
    g.fillStyle = sg; g.fillRect(x - pw, y - pw, pw * 2, pw * 2);
    g.restore();
  }

  function draw(ctx, time) {
    if (!bg) return;
    ctx.drawImage(bg, 0, 0, View.W, View.H);
  }

  // 光の中のほこり
  function drawMotes(ctx, time) {
    const V = View, U = V.U;
    const x0 = V.px(-1.6, V.Zb), x1 = V.cx + U * 0.1;
    const y0 = V.py(1.6, V.Zb), y1 = V.H - U * 0.15;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const t = time * 0.02 * m.s + m.ph;
      const fx = (m.x + Math.sin(t * 1.3) * 0.05 + t * 0.03) % 1;
      const fy = (m.y + Math.sin(t * 0.9 + 1) * 0.06 + t * 0.012) % 1;
      // 光の帯の中だけ（左上から右下へ）
      const x = lerp(x0, x1, fx), y = lerp(y0, y1, fy);
      const band = Math.abs((x - x0) / (x1 - x0) - (y - y0) / (y1 - y0));
      const a = clamp(0.5 - band * 1.4, 0, 0.5) * (0.5 + 0.5 * Math.sin(t * 7 + i));
      if (a < 0.03) continue;
      ctx.fillStyle = 'rgba(255,250,230,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, U * 0.0018 * m.s + 0.6, 0, TAU); ctx.fill();
    }
  }

  return { build: build, draw: draw, drawMotes: drawMotes };
})();
