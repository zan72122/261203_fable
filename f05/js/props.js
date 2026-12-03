/* f05 — 小物(毎フレーム、ベクタで描く): 積雪ポール(赤白のしま)と木の柵。
   雪の深さ d(m) の分だけ下から埋まり、上には雪の帽子がのる */
(function () {
  'use strict';
  const S = window.S,
    L = S.L;
  const { clamp, lerp, sstep } = S;
  const Props = (S.Props = {});

  function cap(ctx, x, yTop, halfW, hgt, lit) {
    if (hgt < 0.6) return;
    ctx.beginPath();
    ctx.moveTo(x - halfW, yTop + 1);
    ctx.bezierCurveTo(x - halfW * 1.08, yTop - hgt * 0.9, x - halfW * 0.5, yTop - hgt * 1.08, x, yTop - hgt);
    ctx.bezierCurveTo(x + halfW * 0.5, yTop - hgt * 1.08, x + halfW * 1.08, yTop - hgt * 0.9, x + halfW, yTop + 1);
    ctx.quadraticCurveTo(x, yTop + halfW * 0.22 + 1, x - halfW, yTop + 1);
    ctx.closePath();
    const g = ctx.createLinearGradient(x - halfW, 0, x + halfW, 0);
    g.addColorStop(0, lit > 0.5 ? '#fffefa' : '#f6f8fb');
    g.addColorStop(0.55, '#f1f4f9');
    g.addColorStop(1, lit > 0.5 ? '#c6d3e8' : '#d3dbe7');
    ctx.fillStyle = g;
    ctx.fill();
  }

  // 根もとの雪(埋まった境目をなだらかに)
  function mound(ctx, x, y, rx, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(x, y, rx * 0.1, x, y, rx);
    g.addColorStop(0, 'rgba(244,247,251,1)');
    g.addColorStop(0.6, 'rgba(240,244,249,0.85)');
    g.addColorStop(1, 'rgba(236,241,247,0)');
    ctx.translate(x, y);
    ctx.scale(1, 0.3);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, S.TAU);
    ctx.fill();
    ctx.restore();
  }
  Props.mound = mound;

  // ---- 積雪ポール -------------------------------------------------------
  // st: {d: 雪の深さ(m), cap: 0..1, cover: 0..1(地面の白さ), lit}
  Props.stake = function (ctx, st) {
    const def = L.stake;
    const ppm = S.F / def.z;
    const b = S.P(def.x, 0, def.z);
    const x = b[0],
      y0 = b[1];
    const hw = Math.max(3, 0.05 * ppm);
    const band = 0.25;
    const n = Math.round(def.h / band);
    const d = st.d;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 80, y0 - def.h * ppm - 80, 160, def.h * ppm + 80);
    ctx.clip();
    for (let k = 0; k < n; k++) {
      const ya = y0 - (k * band - d) * ppm,
        yb = y0 - ((k + 1) * band - d) * ppm;
      if (yb > y0) continue;
      const red = (n - 1 - k) % 2 === 0;
      const g = ctx.createLinearGradient(x - hw, 0, x + hw, 0);
      if (red) {
        g.addColorStop(0, '#e2544a');
        g.addColorStop(0.45, '#cf3a32');
        g.addColorStop(1, '#8e2420');
      } else {
        g.addColorStop(0, '#fbfaf6');
        g.addColorStop(0.45, '#ecebe6');
        g.addColorStop(1, '#a9aaa8');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x - hw, yb, hw * 2, ya - yb + 0.5);
    }
    ctx.restore();
    const yTop = y0 - (def.h - d) * ppm;
    // てっぺんのまるみ
    ctx.fillStyle = '#b8322c';
    ctx.beginPath();
    ctx.ellipse(x, yTop, hw, hw * 0.34, 0, 0, S.TAU);
    ctx.fill();
    cap(ctx, x, yTop, hw * (1.25 + 0.9 * st.cap), (0.04 + 0.26 * st.cap) * ppm * sstep(0, 0.12, st.cap), st.lit);
    mound(ctx, x, y0 + 2, hw * (3 + 3 * clamp(d, 0, 1)), st.cover);
  };

  // ---- 柵 --------------------------------------------------------------
  // st.d[i], st.cap[i], st.cover[i] : くいごと
  Props.fenceBay = function (ctx, i, st) {
    // くい i と i+1 の間の横木(奥側から描く)
    const a = L.fence[i],
      b = L.fence[i + 1];
    if (!b) return;
    const pa = S.P(a.x, 0, a.z),
      pb = S.P(b.x, 0, b.z);
    const ka = S.F / a.z,
      kb = S.F / b.z;
    const da = st.d[i],
      db = st.d[i + 1];
    ctx.save();
    // 地面より上だけ
    ctx.beginPath();
    ctx.moveTo(pa[0], pa[1] + 1);
    ctx.lineTo(pb[0], pb[1] + 1);
    ctx.lineTo(pb[0], pb[1] - 400);
    ctx.lineTo(pa[0], pa[1] - 400);
    ctx.closePath();
    ctx.clip();
    for (const hy of [0.42, 0.92]) {
      const t = 0.11;
      const y0a = pa[1] - (hy - da) * ka,
        y1a = pa[1] - (hy + t - da) * ka,
        y0b = pb[1] - (hy - db) * kb,
        y1b = pb[1] - (hy + t - db) * kb;
      ctx.beginPath();
      ctx.moveTo(pa[0], y0a);
      ctx.lineTo(pb[0], y0b);
      ctx.lineTo(pb[0], y1b);
      ctx.lineTo(pa[0], y1a);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, y1a, 0, y0a);
      g.addColorStop(0, '#9c8a76');
      g.addColorStop(0.3, '#7d6a58');
      g.addColorStop(1, '#4e4136');
      ctx.fillStyle = g;
      ctx.fill();
      // 横木の上の雪
      const c = (st.cap[i] + st.cap[i + 1]) * 0.5;
      if (c > 0.02) {
        const sa = (0.02 + 0.2 * st.cap[i]) * ka,
          sb = (0.02 + 0.2 * st.cap[i + 1]) * kb;
        ctx.beginPath();
        ctx.moveTo(pa[0], y1a + 1);
        ctx.lineTo(pb[0], y1b + 1);
        ctx.lineTo(pb[0], y1b - sb);
        ctx.quadraticCurveTo((pa[0] + pb[0]) / 2, (y1a - sa + y1b - sb) / 2 - (sa + sb) * 0.12, pa[0], y1a - sa);
        ctx.closePath();
        ctx.fillStyle = st.lit > 0.5 ? '#fbfcfe' : '#f1f4f9';
        ctx.globalAlpha = sstep(0.02, 0.1, c);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  };
  Props.fencePost = function (ctx, i, st) {
    const f = L.fence[i];
    const p = S.P(f.x, 0, f.z);
    const ppm = S.F / f.z;
    const d = st.d[i];
    const hw = 0.075 * ppm;
    const yTop = p[1] - (f.h - d) * ppm;
    if (yTop < p[1]) {
      const g = ctx.createLinearGradient(p[0] - hw, 0, p[0] + hw, 0);
      g.addColorStop(0, '#a8957f');
      g.addColorStop(0.4, '#806c59');
      g.addColorStop(1, '#4a3d33');
      ctx.fillStyle = g;
      ctx.fillRect(p[0] - hw, yTop, hw * 2, p[1] - yTop + 1);
      // 木目
      ctx.strokeStyle = 'rgba(50,38,30,0.35)';
      ctx.lineWidth = Math.max(0.8, hw * 0.1);
      for (const o of [-0.4, 0.15, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(p[0] + o * hw, yTop + 2);
        ctx.lineTo(p[0] + o * hw + hw * 0.08, p[1]);
        ctx.stroke();
      }
      // 切り口
      ctx.fillStyle = '#b3a089';
      ctx.beginPath();
      ctx.ellipse(p[0], yTop, hw, hw * 0.3, 0, 0, S.TAU);
      ctx.fill();
    }
    const c = st.cap[i];
    cap(ctx, p[0], Math.min(yTop, p[1] + 2), hw * (1.3 + 0.75 * c), (0.03 + 0.3 * c) * ppm * sstep(0, 0.12, c), st.lit);
    mound(ctx, p[0], p[1] + 2, hw * (3.4 + 2.6 * clamp(d, 0, 1)), st.cover[i]);
  };
})();
