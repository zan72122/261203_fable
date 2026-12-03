/* main.js — 仮：背景だけ表示 */
(function () {
  'use strict';
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  const bg = new BgManager();
  let W = 0, H = 0;
  function resize() {
    const cw = window.innerWidth, ch = window.innerHeight;
    let s = Math.min(window.devicePixelRatio || 1, 2);
    const maxPx = 4.2e6;
    if (cw * ch * s * s > maxPx) s = Math.sqrt(maxPx / (cw * ch));
    W = Math.round(cw * s); H = Math.round(ch * s);
    canvas.width = W; canvas.height = H;
    bg.start(W, H);
  }
  resize();
  const t0 = performance.now();
  bg.onDone = function () { window.__bgTime = performance.now() - t0; };
  function frame() {
    if (bg.ready) ctx.drawImage(bg.canvas, 0, 0);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__bg = bg;
})();
