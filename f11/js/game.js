/* はねばし — 仮のメインループ（描画確認用） */
(function () {
  'use strict';
  const HB = window.HB, W = HB.water, cam = HB.cam;
  const canvas = document.getElementById('c'), ctx = canvas.getContext('2d', { alpha: false });
  const qs = new URLSearchParams(location.search);
  let set = null, t = 0, ang = (parseFloat(qs.get('ang')) || 0) * Math.PI / 180;
  const clouds = HB.CLOUD_DEF.map(d => ({ x: d.x }));

  function buildSet(tod) {
    const P = HB.pal(tod);
    return { P: P, far: HB.buildFar(P), town: HB.buildTown(P), br: HB.buildBridgeStatic(P), leaf: [HB.buildLeaf(P, 0), HB.buildLeaf(P, 1)],
      clouds: HB.buildClouds(P), cargo: HB.buildCargo(P), glint: W.buildGlint(P) };
  }
  function drawFar(c) {
    HB.blit(c, set.far);
    for (let i = 0; i < clouds.length; i++) { const d = HB.CLOUD_DEF[i], s = set.clouds[i]; c.drawImage(s.c, clouds[i].x, d.y - d.h, d.w, d.h); }
  }
  function drawBridge(c, P) {
    HB.blit(c, set.br.back);
    HB.drawFlywheel(c, P, -1, t, false); HB.drawFlywheel(c, P, 1, t, false);
    for (let i = 0; i < 2; i++) HB.drawLeaf(c, set.leaf[i], i, ang, 'back');
    for (let i = 0; i < 2; i++) { HB.drawLeaf(c, set.leaf[i], i, ang, 'front'); HB.drawCylinder(c, P, i, ang); }
    HB.blit(c, set.br.front);
    HB.drawGate(c, P, -1, 0, 0); HB.drawGate(c, P, 1, 0, 0);
    HB.drawBeacon(c, P, -1, t, false); HB.drawBeacon(c, P, 1, t, false);
    HB.drawSignal(c, P, -1, ang > 1.0); HB.drawSignal(c, P, 1, ang > 1.0);
  }
  function frame() {
    const P = set.P;
    const r = W.reflBegin();
    W.reflFlip(HB.FAR_WL); drawFar(r);
    W.reflFlip(HB.BACK_WL); HB.blit(r, set.town);
    W.reflFlip(cam.yw); drawBridge(r, P);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    HB.setDesign(ctx);
    drawFar(ctx);
    W.draw(ctx, P, t, [{ tex: set.glint, a: 1 }]);
    HB.drawBankWet(ctx, P);
    HB.blit(ctx, set.town);
    drawBridge(ctx, P);
  }
  function init() {
    HB.layout(canvas); W.init();
    set = buildSet(parseFloat(qs.get('tod')) || 0);
    t = parseFloat(qs.get('t')) || 0;
    frame();
    window.__ready = true;
  }
  init();
  HB.dbg = { frame: frame, setAng: a => { ang = a * Math.PI / 180; frame(); }, setT: v => { t = v; frame(); } };
})();
