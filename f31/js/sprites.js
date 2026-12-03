/* ロケット打ち上げ — 煙・蒸気・光の絵（起動時に作っておく） */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, TAU = U.TAU;
  var S = RK.spr = { puffs: [], warms: [], steams: [], glows: {} };

  /* もこもこの煙：小さな丸をたくさん重ね、上を明るく下を影に */
  function puff(seed, size, o) {
    var c = U.canvas(size, size), x = c.getContext('2d'), r = U.rng(seed), h = size / 2;
    var n = o.n;
    for (var i = 0; i < n; i++) {
      var a = r() * TAU, d = Math.pow(r(), o.spread) * size * o.rad;
      var bx = h + Math.cos(a) * d, by = h + Math.sin(a) * d * 0.85;
      var br = size * (o.b0 + r() * o.b1);
      if (Math.hypot(bx - h, by - h) + br > h * 0.98) br = Math.max(size * 0.05, h * 0.98 - Math.hypot(bx - h, by - h));
      var gr = x.createRadialGradient(bx, by, 0, bx, by, br), al = o.alpha * (0.6 + r() * 0.4);
      gr.addColorStop(0, 'rgba(255,255,255,' + al.toFixed(3) + ')');
      gr.addColorStop(o.core, 'rgba(255,255,255,' + (al * 0.75).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill();
    }
    x.globalCompositeOperation = 'source-atop';
    /* 炎に照らされた色 */
    if (o.tint) {
      var tg = x.createLinearGradient(0, 0, 0, size);
      tg.addColorStop(0, U.rgb(o.tint[0])); tg.addColorStop(1, U.rgb(o.tint[1]));
      x.fillStyle = tg; x.fillRect(0, 0, size, size);
    }
    /* 陰：右下ほど暗い（太陽は左上） */
    var lg = x.createLinearGradient(size * 0.25, size * 0.15, size * 0.72, size * 0.95);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.45, U.rgb(o.shade, o.shadeA * 0.35));
    lg.addColorStop(1, U.rgb(o.shade, o.shadeA));
    x.fillStyle = lg; x.fillRect(0, 0, size, size);
    /* ふちの小さなでこぼこを少し明るく */
    if (o.rim) {
      var rg = x.createRadialGradient(h * 0.8, h * 0.7, 0, h * 0.8, h * 0.7, h);
      rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(0.75, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(255,255,255,0.25)');
      x.fillStyle = rg; x.fillRect(0, 0, size, size);
    }
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  /* まるい光（色ごとに作る） */
  function glow(rgb, size) {
    var c = U.canvas(size, size), x = c.getContext('2d'), h = size / 2;
    var gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.035, 'rgba(' + Math.min(255, rgb[0] + 70) + ',' + Math.min(255, rgb[1] + 70) + ',' + Math.min(255, rgb[2] + 70) + ',1)');
    gr.addColorStop(0.1, U.rgb(rgb, 0.85));
    gr.addColorStop(0.3, U.rgb(rgb, 0.32));
    gr.addColorStop(0.62, U.rgb(rgb, 0.08));
    gr.addColorStop(1, U.rgb(rgb, 0));
    x.fillStyle = gr; x.fillRect(0, 0, size, size);
    return c;
  }

  S.COL = {
    white: [255, 246, 228], green: [60, 255, 110], yellow: [255, 226, 60], orange: [255, 140, 30],
    red: [255, 50, 40], fire: [255, 170, 70], blue: [150, 190, 255]
  };

  S.init = function () {
    var i;
    for (i = 0; i < 5; i++) {
      S.puffs.push(puff(101 + i * 7, 160, { n: 26, spread: 0.7, rad: 0.24, b0: 0.12, b1: 0.15, core: 0.55, alpha: 0.9, shade: [98, 96, 96], shadeA: 0.66, rim: true }));
      S.warms.push(puff(101 + i * 7, 160, { n: 26, spread: 0.7, rad: 0.24, b0: 0.12, b1: 0.15, core: 0.55, alpha: 0.9, shade: [120, 60, 30], shadeA: 0.5, rim: true, tint: [[255, 226, 170], [255, 150, 70]] }));
    }
    for (i = 0; i < 4; i++) {
      S.steams.push(puff(301 + i * 11, 128, { n: 16, spread: 0.6, rad: 0.24, b0: 0.11, b1: 0.16, core: 0.4, alpha: 0.7, shade: [140, 156, 178], shadeA: 0.42, rim: false }));
    }
    for (var k in S.COL) S.glows[k] = glow(S.COL[k], 64);
    /* 火花 */
    S.spark = glow([255, 200, 120], 24);
  };
})(window);
