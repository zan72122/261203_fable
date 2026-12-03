/* rainbow.js — 虹を光学から計算して描く
 *
 * 水滴の中で 1 回（主虹）/ 2 回（副虹）反射した光の最小偏角を、水の屈折率の分散 n(λ) から
 * 波長ごとに求める（主虹: 赤 42.4°〜紫 40.5°, 副虹: 赤 50.3°〜紫 53.6°）。
 * 画素ごとに「視線と対日点のなす角」を計算し、スペクトルを CIE 等色関数で sRGB に直す。
 * 虹の内側が白っぽく明るく、主虹と副虹の間（アレキサンダーの暗帯）が暗いのも同じ式から出る。
 */
(function (g) {
  'use strict';
  const S = g.S;
  const DEG = 180 / Math.PI;

  function nWater(l) { return 1.32455 + 3159.7 / (l * l); }
  function bow1(n) {
    const ci = Math.sqrt((n * n - 1) / 3), ti = Math.acos(ci), tr = Math.asin(Math.sin(ti) / n);
    return (4 * tr - 2 * ti) * DEG;
  }
  function bow2(n) {
    const ci = Math.sqrt((n * n - 1) / 8), ti = Math.acos(ci), tr = Math.asin(Math.sin(ti) / n);
    return 180 + (2 * ti - 6 * tr) * DEG;
  }
  function gs(l, mu, s1, s2) { const t = (l - mu) / (l < mu ? s1 : s2); return Math.exp(-0.5 * t * t); }
  function cmf(l, o) {      // Wyman ら (2013) の等色関数近似
    o[0] = 1.056 * gs(l, 599.8, 37.9, 31.0) + 0.362 * gs(l, 442.0, 16.0, 26.7) - 0.065 * gs(l, 501.1, 20.4, 26.2);
    o[1] = 0.821 * gs(l, 568.8, 46.9, 40.5) + 0.286 * gs(l, 530.9, 16.3, 31.1);
    o[2] = 1.217 * gs(l, 437.0, 11.8, 36.0) + 0.681 * gs(l, 459.0, 26.0, 13.8);
  }
  /* 太陽の視直径（0.5°）と水滴の大きさのばらつきでぼけた強度分布。d: 虹角より内側へ何度か */
  function prof(d, soft) {
    if (d < -soft) return 0;
    let t = (d + soft) / (soft * 1.6);
    if (t > 1) t = 1;
    t = t * t * (3 - 2 * t);
    return t * (0.085 + 1 / Math.sqrt(1 + 9 * (d > 0 ? d : 0)));
  }

  const G0 = 34, G1 = 60, GSTEP = 0.02;
  let LUT = null;
  function buildLUT() {
    const n = Math.round((G1 - G0) / GSTEP) + 1;
    const lut = new Float32Array(n * 3);
    const xyz = [0, 0, 0];
    const L0 = 390, L1 = 710, LS = 10;
    const lam = [], a1 = [], a2 = [], cm = [];
    let wr = 0, wg = 0, wb = 0;
    for (let l = L0; l <= L1; l += LS) {
      cmf(l, xyz);
      const r = 3.2406 * xyz[0] - 1.5372 * xyz[1] - 0.4986 * xyz[2];
      const gg = -0.9689 * xyz[0] + 1.8758 * xyz[1] + 0.0415 * xyz[2];
      const b = 0.0557 * xyz[0] - 0.2040 * xyz[1] + 1.0570 * xyz[2];
      lam.push(l); a1.push(bow1(nWater(l))); a2.push(bow2(nWater(l))); cm.push([r, gg, b]);
      wr += r; wg += gg; wb += b;
    }
    for (let i = 0; i < n; i++) {
      const gam = G0 + i * GSTEP;
      let r = 0, gg = 0, b = 0;
      for (let k = 0; k < lam.length; k++) {
        const I = prof(a1[k] - gam, 0.42) + 0.36 * prof(gam - a2[k], 0.6);
        r += I * cm[k][0]; gg += I * cm[k][1]; b += I * cm[k][2];
      }
      r /= wr; gg /= wg; b /= wb;
      // 色域外（負の値）は白を少し足してから切る
      const mn = Math.min(r, gg, b);
      if (mn < 0) { r -= mn * 0.6; gg -= mn * 0.6; b -= mn * 0.6; }
      lut[i * 3] = Math.max(0, r); lut[i * 3 + 1] = Math.max(0, gg); lut[i * 3 + 2] = Math.max(0, b);
    }
    return lut;
  }

  /* カメラの画素ごとに虹の色を置いたキャンバス（scale 倍の低解像度）を返す */
  function build(cam, scale, gain) {
    if (!LUT) LUT = buildLUT();
    const w = Math.max(2, Math.ceil(cam.W * scale)), h = Math.max(2, Math.ceil(cam.H * scale));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h), d = img.data;
    const Ax = -S.Lx, Ay = -S.Ly, Az = -S.Lz;
    const nL = LUT.length / 3;
    for (let j = 0; j < h; j++) {
      const ty = (cam.hy - (j + 0.5) / scale) / cam.F;
      for (let i = 0; i < w; i++) {
        const tx = ((i + 0.5) / scale - cam.cx) / cam.F;
        const dx = cam.fx + tx * cam.rx, dz = cam.fz + tx * cam.rz;
        const cg = (dx * Ax + ty * Ay + dz * Az) / Math.sqrt(dx * dx + ty * ty + dz * dz);
        const gam = Math.acos(cg > 1 ? 1 : (cg < -1 ? -1 : cg)) * DEG;
        const k = (j * w + i) * 4;
        let r = 0, gg = 0, b = 0;
        const fi = (gam - G0) / GSTEP;
        if (fi >= 0 && fi < nL - 1) {
          const i0 = fi | 0, f = fi - i0, q = i0 * 3;
          r = LUT[q] + (LUT[q + 3] - LUT[q]) * f;
          gg = LUT[q + 1] + (LUT[q + 4] - LUT[q + 1]) * f;
          b = LUT[q + 2] + (LUT[q + 5] - LUT[q + 2]) * f;
        } else if (fi < 0) {
          r = LUT[0]; gg = LUT[1]; b = LUT[2];       // 虹の内側の白い明るみ
        }
        // 表示用のガンマ
        d[k] = 255 * Math.pow(Math.min(1, r * gain), 0.75);
        d[k + 1] = 255 * Math.pow(Math.min(1, gg * gain), 0.75);
        d[k + 2] = 255 * Math.pow(Math.min(1, b * gain), 0.75);
        d[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* 像面の矩形 r=[x0,y0,x1,y1] を kp 画素/単位で描いたキャンバス。tx0, ty1, kp を持たせて返す */
  function buildPlane(r, kp, gain) {
    if (!LUT) LUT = buildLUT();
    const w = Math.max(2, Math.ceil((r[2] - r[0]) * kp)), h = Math.max(2, Math.ceil((r[3] - r[1]) * kp));
    const C = S.CAM;
    const cam = { W: w, H: h, F: kp, cx: -r[0] * kp, hy: r[3] * kp, fx: C.fx, fz: C.fz, rx: C.rx, rz: C.rz };
    const cv = build(cam, 1, gain);
    cv.tx0 = r[0]; cv.ty1 = r[3]; cv.kp = kp;
    return cv;
  }

  g.Rainbow = { build: build, buildPlane: buildPlane };
})(window);
