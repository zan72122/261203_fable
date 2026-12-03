/* switchbox.js — 手前の大きなレバースイッチと、ミトンのヒント */
(function () {
  'use strict';
  const G = window.G;
  const TAU = G.TAU, mixc = G.mixc, rgb = G.rgb;

  const SW = (G.sw = {
    bx: -440, py: 908, arm: 116, kr: 41, off: -0.66, on: 0.66,
    a: -0.66, v: 0, target: -0.66, isOn: false, pressT: 99, K: 1.45,
  });
  // 箱の底(画面下端)を基準に拡大して描く。knob() は画面上の位置を返す
  function local() {
    return { x: SW.bx + Math.sin(SW.a) * SW.arm, y: SW.py - Math.cos(SW.a) * SW.arm };
  }
  SW.knob = function () {
    const l = local();
    return { x: SW.bx + (l.x - SW.bx) * SW.K, y: 1000 + (l.y - 1000) * SW.K, r: SW.kr * SW.K };
  };
  // 消灯中は「だいたいこのへん」で反応。点灯中はレバーそのものだけ（木をさわる邪魔をしない）
  SW.hit = function (x, y, generous) {
    const k = SW.knob();
    if (Math.hypot(x - k.x, y - k.y) < k.r + (generous ? 70 : 34)) return true;
    if (x > SW.bx - 200 && x < SW.bx + 200 && y > 848) return true;
    // 軸のまわり
    const px = SW.bx, py = 1000 + (SW.py - 1000) * SW.K;
    const dx = k.x - px, dy = k.y - py;
    let t = ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (Math.hypot(x - px - dx * t, y - py - dy * t) < (generous ? 80 : 40)) return true;
    return generous && Math.hypot(x - SW.bx, y - 800) < 236;
  };
  SW.set = function (on) { SW.isOn = on; SW.target = on ? SW.on : SW.off; SW.pressT = 0; };
  SW.update = function (dt) {
    // ばね: カチッと倒れて少しはね返る
    const steps = 3, h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const acc = -330 * (SW.a - SW.target) - 21 * SW.v;
      SW.v += acc * h; SW.a += SW.v * h;
    }
    SW.pressT += dt;
  };

  const C = (d, l, L) => rgb(mixc(d, l, L));

  SW.draw = function (ctx, L, t, invite) {
    const bx = SW.bx, k = local();
    ctx.save();
    ctx.translate(bx, 1000); ctx.scale(SW.K, SW.K); ctx.translate(-bx, -1000);
    // 箱の影
    ctx.fillStyle = 'rgba(0,0,8,0.35)';
    ctx.beginPath(); ctx.ellipse(bx + 30, 1000, 190, 26, 0, 0, TAU); ctx.fill();
    // 前面
    let g = ctx.createLinearGradient(0, 922, 0, 1005);
    g.addColorStop(0, C([44, 14, 22], [196, 40, 48], L)); g.addColorStop(1, C([26, 8, 14], [128, 22, 34], L));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(bx - 126, 922); ctx.lineTo(bx + 126, 922); ctx.lineTo(bx + 131, 1012); ctx.lineTo(bx - 131, 1012); ctx.fill();
    // 金のふち
    ctx.fillStyle = C([70, 58, 36], [255, 208, 100], L);
    ctx.fillRect(bx - 126, 922, 252, 6);
    ctx.fillRect(bx - 112, 928, 7, 90); ctx.fillRect(bx + 105, 928, 7, 90);
    // 稲妻マーク
    ctx.fillStyle = C([14, 16, 26], [40, 30, 34], L);
    ctx.beginPath(); ctx.arc(bx, 968, 31, 0, TAU); ctx.fill();
    ctx.strokeStyle = C([70, 58, 36], [255, 208, 100], L); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(bx, 968, 31, 0, TAU); ctx.stroke();
    const onGlow = G.clamp((SW.a - SW.off) / (SW.on - SW.off), 0, 1);
    ctx.fillStyle = C(mixc([120, 100, 44], [255, 226, 110], onGlow), [255, 222, 84], L);
    G.bolt(ctx, bx, 968, 22);
    if (onGlow > 0.5) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (onGlow - 0.5) * 0.9 * (0.75 + 0.25 * Math.sin(t * 9));
      ctx.drawImage(G.soft('spark'), bx - 60, 908, 120, 120);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    // 天面
    g = ctx.createLinearGradient(0, 898, 0, 922);
    g.addColorStop(0, C([40, 16, 26], [214, 70, 72], L)); g.addColorStop(1, C([56, 20, 30], [236, 86, 84], L));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(bx - 112, 897); ctx.lineTo(bx + 112, 897); ctx.lineTo(bx + 126, 922); ctx.lineTo(bx - 126, 922); ctx.fill();
    // 天面の雪
    ctx.fillStyle = C([62, 80, 126], [238, 236, 248], L);
    ctx.beginPath(); ctx.ellipse(bx - 88, 903, 34, 9, -0.05, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx + 92, 902, 28, 8, 0.06, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx - 104, 912, 20, 7, 0, 0, TAU); ctx.fill();
    // ケーブルの差し込み口
    ctx.fillStyle = C([8, 9, 14], [36, 28, 26], L);
    ctx.beginPath(); ctx.ellipse(bx + 128, 962, 9, 12, 0, 0, TAU); ctx.fill();
    // レバーの溝
    ctx.fillStyle = C([4, 4, 8], [50, 16, 20], L);
    ctx.beginPath(); ctx.ellipse(bx, SW.py, 50, 9.5, 0, 0, TAU); ctx.fill();
    // 誘いの光（消灯中）: ここをさわると何かが起きそう、と目を引く
    if (invite > 0) {
      const br = 0.5 + 0.5 * Math.sin(t * 2.4);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = invite * (0.3 + 0.3 * br);
      const D = 250 + 50 * br;
      ctx.drawImage(G.soft('spark'), k.x - D / 2, k.y - D / 2, D, D);
      for (let i = 0; i < 4; i++) {
        const e = Math.pow(Math.max(0, Math.sin(t * 1.7 + i * 1.9)), 8);
        if (e < 0.02) continue;
        const a = i * 1.7 + Math.floor((t * 1.7 + i * 1.9) / Math.PI) * 2.3;
        const sx = k.x + Math.cos(a) * 64, sy = k.y + Math.sin(a) * 58, d2 = 46 * (0.5 + e);
        ctx.globalAlpha = invite * e;
        ctx.drawImage(G.spike('spark'), sx - d2 / 2, sy - d2 / 2, d2, d2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    // レバーの軸（金属）
    const dx = k.x - bx, dy = k.y - SW.py, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
    ctx.lineCap = 'round';
    ctx.strokeStyle = C([20, 24, 36], [96, 100, 112], L); ctx.lineWidth = 17;
    ctx.beginPath(); ctx.moveTo(bx, SW.py); ctx.lineTo(k.x, k.y); ctx.stroke();
    ctx.strokeStyle = C([58, 70, 100], [226, 230, 240], L); ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(bx + nx * -3.5, SW.py + ny * -3.5); ctx.lineTo(k.x + nx * -3.5, k.y + ny * -3.5); ctx.stroke();
    // 根元の金具
    ctx.fillStyle = C([30, 36, 52], [170, 174, 186], L);
    ctx.beginPath(); ctx.ellipse(bx, SW.py + 1, 24, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = C([50, 60, 86], [228, 232, 240], L);
    ctx.beginPath(); ctx.ellipse(bx, SW.py - 1.5, 20, 5.5, 0, 0, TAU); ctx.fill();
    // 握り玉
    const r = SW.kr;
    g = ctx.createRadialGradient(k.x - r * 0.35, k.y - r * 0.4, r * 0.08, k.x, k.y, r);
    const glowIn = invite * (0.72 + 0.28 * Math.sin(t * 2.4));
    g.addColorStop(0, C(mixc([150, 80, 90], [255, 190, 150], glowIn), [255, 214, 204], L));
    g.addColorStop(0.42, C(mixc([108, 22, 34], [230, 70, 50], glowIn), [240, 48, 60], L));
    g.addColorStop(1, C(mixc([40, 6, 14], [110, 20, 20], glowIn), [132, 12, 30], L));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, TAU); ctx.fill();
    // 月あかりの縁取りと、つや
    ctx.strokeStyle = 'rgba(160,190,255,' + (0.3 * (1 - L)).toFixed(3) + ')'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(k.x, k.y, r - 1.2, Math.PI * 0.95, Math.PI * 1.6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.22 + 0.5 * L).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(k.x - r * 0.36, k.y - r * 0.42, r * 0.24, r * 0.15, -0.6, 0, TAU); ctx.fill();
    // 握り玉に映る電飾
    if (L > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * L;
      ctx.drawImage(G.glow('gold'), k.x + r * 0.12, k.y - r * 0.2, r * 0.6, r * 0.6);
      ctx.drawImage(G.glow('cyan'), k.x + r * 0.34, k.y + r * 0.14, r * 0.4, r * 0.4);
      ctx.drawImage(G.glow('pink'), k.x - r * 0.1, k.y + r * 0.3, r * 0.4, r * 0.4);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  };

  // ミトン（「ここをさわってね」の合図。文字は使わない）
  SW.drawMitten = function (ctx, x, y, sc, rot, alpha) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.3;
    ctx.drawImage(G.soft('pink'), -62, -66, 124, 124);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(60,10,40,0.45)'; ctx.lineWidth = 3;
    function body() {
      ctx.beginPath();
      ctx.moveTo(-15, 16);
      ctx.bezierCurveTo(-19, -4, -20, -22, -11, -33);
      ctx.bezierCurveTo(-4, -41, 8, -41, 14, -32);
      ctx.bezierCurveTo(21, -20, 19, -2, 15, 16);
      ctx.closePath();
    }
    // 親指
    ctx.save(); ctx.translate(-19, 0); ctx.rotate(-0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 14, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#f0628f'; ctx.fill(); ctx.restore();
    body(); ctx.stroke();
    const g = ctx.createLinearGradient(-18, -30, 18, 14);
    g.addColorStop(0, '#ff9dbb'); g.addColorStop(1, '#f25f8e');
    ctx.fillStyle = g; body(); ctx.fill();
    // 雪の結晶もよう
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath(); ctx.moveTo(-1 + Math.cos(a) * 8, -12 + Math.sin(a) * 8); ctx.lineTo(-1 - Math.cos(a) * 8, -12 - Math.sin(a) * 8); ctx.stroke();
    }
    // 手首のふわふわ
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(60,10,40,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) { ctx.moveTo(-16 + i * 8 + 6.5, 22); ctx.arc(-16 + i * 8, 22, 6.5, 0, TAU); }
    ctx.stroke(); ctx.fill();
    ctx.restore();
  };
})();
