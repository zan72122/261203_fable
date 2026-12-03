(function () {
  'use strict';
  var OJ = window.OJ, Sc = OJ.Scene, P = OJ.Plant, R = OJ.Render;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d', { alpha: false });
  var Q = /[?&]q=([\d.]+)/.exec(location.search);
  var dprCap = Q ? parseFloat(Q[1]) : 2;
  function resize() {
    var W = window.innerWidth, H = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, dprCap, Math.sqrt(3.4e6 / (W * H)));
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    Sc.setup(W, H, dpr);
    Sc.fit(fitPts, 0.035, 0.04, 0.03);
    Sc.buildBackground();
    P.projectStatic();
    R.reproject();
  }
  OJ.Sprites.build();
  P.build();
  var fitPts = P.fitPoints();
  R.prepare();
  resize();
  window.addEventListener('resize', resize);
  var t0 = performance.now() / 1000, last = t0;
  OJ.now = 0;
  function frame() {
    var t = performance.now() / 1000, dt = Math.min(0.05, t - last); last = t;
    OJ.now += dt;
    P.update(OJ.now, dt);
    R.draw(ctx, OJ.now);
    requestAnimationFrame(frame);
  }
  cv.addEventListener('pointerdown', function (e) {
    var hit = P.pick(e.clientX * Sc.dpr, e.clientY * Sc.dpr, 120 * Sc.dpr);
    if (hit) P.stimulate(hit.src, OJ.now, false);
  });
  OJ.debug = { P: P, Sc: Sc, R: R };
  requestAnimationFrame(frame);
})();
