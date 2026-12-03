/* bgworker.js — 背景レンダラを Worker で回す */
importScripts('util.js', 'scene.js', 'bgrender.js');
let cam = null;
onmessage = function (e) {
  const m = e.data;
  if (m.type !== 'cols') return;
  if (!cam || cam.W !== m.W || cam.H !== m.H) cam = S.makeCamera(m.W, m.H);
  const cw = m.x1 - m.x0;
  const out = new Uint8ClampedArray(cw * m.H * 4);
  const fg = m.fg ? new Uint8ClampedArray(cw * m.H * 4) : null;
  BG.renderCols(cam, m.x0, m.x1, out, fg);
  const tr = [out.buffer];
  if (fg) tr.push(fg.buffer);
  postMessage({ type: 'cols', gen: m.gen, pass: m.pass, x0: m.x0, x1: m.x1, W: m.W, H: m.H, out: out.buffer, fg: fg ? fg.buffer : null }, tr);
};
