/* 観覧車 — 池（上の景色を上下にうつし、さざ波でゆらす） */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view, cam = KR.cam, w = KR.world;
  const WT = KR.water = {};
  let refl = null, rctx = null, rsc = 0.5, yW = 0, axis = 0, rh = 0;
  const WCOL = [[0, [34, 44, 70]], [0.4, [30, 32, 62]], [0.75, [10, 14, 34]], [1, [4, 7, 18]]];

  WT.resize = function () {
    yW = Math.round(cam.groundY(w.shoreZ - 0.3, -0.6) * 2) / 2;
    /* うつる軸：観覧車の足もと（水面の高さ）あたり */
    axis = cam.groundY(88, -0.6);
    rh = Math.max(1, V.H - yW);
    rsc = V.dpr * 0.5;
    refl = U.canvas(V.W * rsc, rh * rsc);
    rctx = refl.getContext('2d');
    WT.yW = yW;
    makeGlints();
  };

  let glints = [];
  function makeGlints() {
    glints = [];
    const r = U.rng(99);
    for (let i = 0; i < 70; i++) {
      const v = Math.pow(r(), 1.6);
      glints.push({ x: r() * V.W, v: v, l: 6 + v * 40 + r() * 20, ph: r() * 6, sp: 4 + r() * 10 });
    }
  }

  WT.draw = function (ctx, src, S, t, pal) {
    const dpr = V.dpr, W = V.W, H = V.H;
    const srcBot = 2 * axis - yW, srcTop = Math.max(0, 2 * axis - H);
    /* 上下反転して半分の細かさで写す */
    const wc0 = U.keys(WCOL, S);
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.fillStyle = U.rgb(wc0); rctx.fillRect(0, 0, refl.width, refl.height);
    const hh = (srcBot - srcTop);
    if (hh > 1) {
      rctx.setTransform(1, 0, 0, -1, 0, (srcBot - srcTop) * rsc);
      rctx.drawImage(src, 0, Math.round(srcTop * dpr), Math.round(W * dpr), Math.round(hh * dpr), 0, 0, refl.width, Math.round(hh * rsc));
      rctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    /* 水の色（遠くはよくうつり、手前は暗く透ける）：半分の細かさの絵に焼きこむ */
    const wc = U.keys(WCOL, S);
    const gr = rctx.createLinearGradient(0, 0, 0, refl.height);
    gr.addColorStop(0, U.rgb(wc, 0.2)); gr.addColorStop(0.35, U.rgb(wc, 0.36)); gr.addColorStop(1, U.rgb(wc, 0.62));
    rctx.fillStyle = gr; rctx.fillRect(0, 0, refl.width, refl.height);
    /* さざ波：細い帯ごとに横へずらす */
    ctx.globalAlpha = 1;
    let y = yW;
    while (y < H) {
      const k = (y - yW) / rh;
      const hs = 1.5 + k * 3.5;
      const amp = 0.4 + 6 * Math.pow(k, 1.4);
      const dx = amp * (0.6 * Math.sin(y * 0.31 + t * 1.7) + 0.4 * Math.sin(y * 0.093 - t * 0.8 + 1.3));
      const jy = (0.5 + 2.5 * k) * Math.sin(y * 0.21 - t * 1.1);
      let sy = (y - yW + jy) * rsc;
      sy = U.clamp(sy, 0, refl.height - hs * rsc - 1);
      ctx.drawImage(refl, 0, sy, refl.width, hs * rsc, dx - 8, y, W + 16, hs + 0.6);
      y += hs;
    }
    ctx.globalAlpha = 1;
    /* 空の光のきらめき（さざ波の上の細い線） */
    const day = 1 - U.sstep(0.55, 0.85, S);
    if (day > 0.02) {
      const hc = U.mix(pal.horA, pal.zen, 0.3);
      ctx.fillStyle = U.rgb(U.mix(hc, [255, 255, 255], 0.2), 0.22 * day);
      ctx.beginPath();
      for (const gl of glints) {
        const yy = yW + 3 + gl.v * (rh - 6), a = 0.5 + 0.5 * Math.sin(t * 0.9 + gl.ph);
        if (a < 0.35) continue;
        const x = (gl.x + t * gl.sp * (0.3 + gl.v)) % (W + 60) - 30;
        ctx.rect(x, yy, gl.l * (0.4 + gl.v) * a, 0.6 + gl.v * 1.1);
      }
      ctx.fill();
    }
    /* 岸のすぐ下の影 */
    const sg = ctx.createLinearGradient(0, yW, 0, yW + 6);
    sg.addColorStop(0, 'rgba(0,0,0,0.35)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, yW, W, 6);
  };
})(window);
