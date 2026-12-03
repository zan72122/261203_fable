/* 仮: レイヤー確認用ビューア(あとで本体に置き換える) */
(function () {
  'use strict';
  const S = window.S;
  const q = new URLSearchParams(location.search);
  const cv = document.getElementById('c');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = window.innerWidth, ch = window.innerHeight;
  cv.width = cw * dpr; cv.height = ch * dpr;
  S.W = Math.round((1000 * cw) / ch);
  const s = cv.height / 1000;
  const ctx = cv.getContext('2d');
  const mode = q.get('mode') || 'autumn';
  const t0 = performance.now();
  // 空
  const g = ctx.createLinearGradient(0, 0, 0, cv.height * 0.47);
  if (mode === 'autumn') { g.addColorStop(0, '#6fa3d8'); g.addColorStop(0.6, '#a9c9e6'); g.addColorStop(1, '#e3e6dc'); }
  else { g.addColorStop(0, '#8d98a6'); g.addColorStop(0.6, '#b5bcc6'); g.addColorStop(1, '#d3d7dc'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
  const cl = S.makeClouds();
  ctx.drawImage(mode === 'autumn' ? cl.fair : cl.deck, 0, 0, cv.width, cv.height * 0.46);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  S.paintFar(ctx, mode);
  if (S.paintGround) S.paintGround(ctx, mode === 'autumn' ? 'autumn' : (q.get('g') || 'snowC'));
  if (S.debugScene) S.debugScene(ctx, mode);
  console.log('paint ms', Math.round(performance.now() - t0), 'W', S.W);
  window.__ready = true;
})();
