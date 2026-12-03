/* sprites.js — 水しぶき用のスプライトを画素単位で自作する（外部画像なし） */
(function (g) {
  'use strict';
  const U = g.U;

  /* もこもこした塊。tint: [r,g,b] */
  function makePuff(size, seed, tint, hard) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(size, size), d = img.data;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const dx = (i + 0.5) / size * 2 - 1, dy = (j + 0.5) / size * 2 - 1;
        const rad = Math.sqrt(dx * dx + dy * dy);
        const wob = U.fbm(dx * 1.7 + seed * 13.1, dy * 1.7 + seed * 7.3, 3);
        const edge = 0.58 + 0.42 * wob;
        let a = U.sstep(edge, edge * (hard ? 0.30 : 0.10), rad) * U.sstep(1.0, 0.86, rad);
        a *= 0.70 + 0.30 * U.fbm(dx * 4.6 + seed * 3.0, dy * 4.6 + seed * 5.0, 3);
        const k = (j * size + i) * 4;
        // 中心ほど明るく、縁はわずかに青みがかる
        const c = 0.90 + 0.10 * U.sstep(1.0, 0.2, rad);
        d[k] = tint[0] * c; d[k + 1] = tint[1] * c; d[k + 2] = tint[2] * (c * 0.5 + 0.5);
        d[k + 3] = a * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* ごく柔らかい霧のかたまり */
  function makeMist(size, seed, tint) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(size, size), d = img.data;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const dx = (i + 0.5) / size * 2 - 1, dy = (j + 0.5) / size * 2 - 1;
        const wob = U.fbm(dx * 1.3 + seed * 11.0, dy * 1.3 + seed * 5.0, 3);
        const rad = Math.sqrt(dx * dx + dy * dy) / (0.72 + 0.28 * wob);
        let a = rad >= 1 ? 0 : Math.pow(1 - rad * rad, 2.0);
        a *= 0.75 + 0.25 * U.fbm(dx * 3.1 + seed, dy * 3.1 + 2 * seed, 2);
        const k = (j * size + i) * 4;
        d[k] = tint[0]; d[k + 1] = tint[1]; d[k + 2] = tint[2]; d[k + 3] = a * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* 細長い水の筋（落水の「矢」）。x 方向に長い */
  function makeStreak(w, h, seed, tint) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const dx = (i + 0.5) / w * 2 - 1, dy = (j + 0.5) / h * 2 - 1;
        // 頭（+x 側）が太く、尾が細く薄い
        const head = U.sstep(-1.0, 0.75, dx);
        const wid = 0.25 + 0.75 * head;
        let a = U.sstep(wid, wid * 0.15, Math.abs(dy)) * U.sstep(1.0, 0.7, dx) * (0.25 + 0.75 * head);
        a *= 0.45 + 0.55 * U.fbm(dx * 2.4 + seed * 9.0, dy * 7.0 + seed * 3.0, 3);
        const k = (j * w + i) * 4;
        d[k] = tint[0]; d[k + 1] = tint[1]; d[k + 2] = tint[2]; d[k + 3] = a * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function build() {
    const NV = 6;
    const white = [], shade = [], veil = [], mist = [], foam = [], shadow = [], streak = [];
    for (let i = 0; i < NV; i++) {
      white.push(makePuff(64, i + 1.37, [255, 255, 255], true));
      shade.push(makePuff(64, i + 9.11, [190, 208, 226], true));
      streak.push(makeStreak(96, 24, i + 3.3, [255, 255, 255]));
      veil.push(makePuff(64, i + 4.71, [240, 246, 252], false));
      foam.push(makePuff(48, i + 6.53, [236, 246, 244], true));
    }
    for (let i = 0; i < 4; i++) {
      mist.push(makeMist(64, i + 2.9, [236, 242, 248]));
      shadow.push(makeMist(32, i + 8.3, [10, 16, 22]));
    }
    return { NV: NV, white: white, shade: shade, veil: veil, mist: mist, foam: foam, shadow: shadow, streak: streak };
  }

  g.Sprites = { build: build };
})(window);
