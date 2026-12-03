/* bgworker.js — 背景レンダラを Worker で回す */
importScripts('util.js', 'scene.js', 'bgrender.js');
let cam = null;
onmessage = function (e) {
  const m = e.data;
  if (m.type !== 'cols') return;
  if (!cam || cam.W !== m.W || cam.H !== m.H || cam.F !== m.F || cam.cx !== m.cx || cam.hy !== m.hy) cam = S.camFrom(m.W, m.H, m.F, m.cx, m.hy);
  const cw = m.x1 - m.x0;
  const out = new Uint8ClampedArray(cw * m.H * 4);
  BG.renderCols(cam, m.x0, m.x1, out, null);
  postMessage({ type: 'cols', gen: m.gen, shot: m.shot, pass: m.pass, x0: m.x0, x1: m.x1, W: m.W, H: m.H, out: out.buffer }, [out.buffer]);
};
