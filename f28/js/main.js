/* 砂丘 — 起動・描画の順番・入力・メインループ */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U, R = SD.render, S = SD.sky, T = SD.terrain;
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var qs = (g.location && g.location.search) || '';
  function qp(name, def) { var m = new RegExp('[?&]' + name + '=(-?[\\d.]+)').exec(qs); return m ? parseFloat(m[1]) : def; }
  var cfg = {
    alpha: qp('alpha', undefined), camd: qp('camd', undefined), h0: qp('h0', undefined), h1: qp('h1', undefined),
    e: qp('e', undefined), saz: qp('saz', undefined), yaw: qp('yaw', 6), hor: qp('hor', 0.40), fov: qp('fov', 34),
    q: qp('q', 0.5), camH: qp('camh', 1.6), seed: qp('seed', 3)
  };
  var V = SD.view = { W: 0, H: 0, dpr: 1, q: cfg.q };
  T.init(cfg.seed, cfg);
  var G = SD.game; G.init(cfg);

  function resize() {
    var w = g.innerWidth || 1194, h = g.innerHeight || 834;
    var dpr = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(3.4e6 / (w * h)); dpr = Math.max(0.75, Math.min(dpr, lim));
    V.W = w; V.H = h; V.dpr = dpr;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var Wi = Math.round(w * V.q), Hi = Math.round(h * V.q);
    R.setup(Wi, Hi, { halfFov: cfg.fov * U.DEG, horizon: cfg.hor, yaw: cfg.yaw * U.DEG });
    R.setCam(cfg.camH);
    lightUp();
    var t0 = performance.now();
    R.sgAll();
    var t1 = performance.now();
    R.geomAll();
    var t2 = performance.now();
    SD.stats = { sg: t1 - t0, geom: t2 - t1, Wi: Wi, Hi: Hi };
    R.geomAll();
    S.build(V);
  }
  function lightUp() {
    S.dust = G.dust;
    S.setSun(G.sunE, G.sunAz);
    R.setLight(S, 1 / 2600);
  }

  function render() {
    var W = V.W, H = V.H, dpr = V.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(S.canvas, 0, 0, W, H);
    /* 太陽 */
    var p = sunScreen();
    if (p) {
      var k = W / R.Wi, r = Math.max(5, R.F * k * 0.0092 * 0.9);
      ctx.globalCompositeOperation = 'lighter';
      var gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 6);
      gr.addColorStop(0, 'rgba(255,240,210,0.9)'); gr.addColorStop(0.2, 'rgba(255,200,140,0.25)'); gr.addColorStop(1, 'rgba(255,170,100,0)');
      ctx.fillStyle = gr; ctx.fillRect(p.x - r * 6, p.y - r * 6, r * 12, r * 12);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgb(255,246,225)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r, 0, 0, U.TAU); ctx.fill();
    }
    R.flush();
    ctx.drawImage(R.canvas, 0, 0, W, H);
  }
  function sunScreen() {
    var th = U.wrap(S.az - R.yaw);
    if (Math.abs(th) > 1.4) return null;
    var k = V.W / R.Wi;
    return { x: (R.Wi * 0.5 + R.F * Math.tan(th)) * k, y: (R.hy - R.F * Math.tan(S.e * U.DEG) / Math.cos(th)) * k };
  }

  g.addEventListener('resize', function () { resize(); });
  resize();
  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    G.update(dt);
    render();
  }
  g.requestAnimationFrame(frame);
  SD.renderNow = render;
})(window);
