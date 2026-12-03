/* main.js (WIP: レイヤー確認用) */
(function () {
  'use strict';
  const G = window.G;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  const q = new URLSearchParams(location.search);
  let view, L, S;
  function computeView() {
    const cw = window.innerWidth, ch = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    let sc = Math.min(dpr, 2);
    const maxPix = 3.3e6;
    if (cw * ch * sc * sc > maxPix) sc = Math.sqrt(maxPix / (cw * ch));
    const W = Math.round(cw * sc), H = Math.round(ch * sc);
    canvas.width = W; canvas.height = H;
    const aspect = W / H;
    const v = { W: W, H: H };
    if (aspect >= 1.3) { v.S = H / 1000; v.oy = 0; v.VW = Math.min(2100, 1000 * aspect); if (1000 * aspect > 2100) v.S = W / 2100; }
    else { v.S = W / 1300; v.VW = 1300; v.oy = (H - 1000 * v.S) / 2; }
    v.ox = W / 2; v.x0 = -v.VW / 2; v.x1 = v.VW / 2;
    return v;
  }
  function build() {
    view = computeView();
    S = G.scene || (G.scene = G.buildScene(20261203));
    const t0 = performance.now();
    L = G.buildLayers(view, S);
    console.log('build ms', Math.round(performance.now() - t0), view.W, view.H);
  }
  build();
  const which = q.get('layer') || 'dark';
  ctx.drawImage(L[which], 0, 0, view.W, view.H);
  window.__ready = true;
})();
