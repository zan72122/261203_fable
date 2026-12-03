/* 入道雲 — 画面とカメラ（地面に立って空を見上げる） */
(function (g) {
  'use strict';
  var NY = g.NY, U = NY.U;
  var V = NY.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    /* 画素数の上限（重くなりすぎないように） */
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.fit();
  };

  /* カメラ：目の高さ 1.5m、上向きの角度 pitch、焦点距離 f（画面の px） */
  var cam = NY.cam = {
    W: 1, H: 1, f: 1000, f0: 1000, pitch: 0.17, eyeH: 0.0015, zoom: 1, hyFrac: 0.66, ox: 0,
    fit: function () {
      cam.W = V.W; cam.H = V.H;
      /* 横長でも縦長でも雲が入るように */
      cam.f0 = Math.min(V.H * 1.95, V.W * 1.55);
      cam.set(cam.hyFrac, cam.zoom);
    },
    /* 地平線を画面の hyFrac の高さに置く */
    set: function (hyFrac, zoom) {
      cam.hyFrac = hyFrac; cam.zoom = zoom;
      cam.f = cam.f0 * zoom;
      cam.pitch = Math.atan((hyFrac * cam.H - cam.H * 0.5) / cam.f);
      cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
    },
    /* ox：少しだけ横を向く（縦長の画面で雲をまんなかに置く） */
    proj: function (x, y, z, out) {
      var yy = y - cam.eyeH, y2 = yy * cam.cp - z * cam.sp, z2 = yy * cam.sp + z * cam.cp;
      out.sd = z2; out.ss = cam.f / z2;
      out.sx = cam.W * 0.5 + cam.ox + cam.f * x / z2;
      out.sy = cam.H * 0.5 - cam.f * y2 / z2;
      return out;
    },
    /* 見上げる角度の sin（かなとこの下面がどれだけ見えるか） */
    elev: function (p) { return p.y / Math.sqrt(p.y * p.y + p.z * p.z); },
    horizonY: function () { return cam.H * 0.5 + cam.f * Math.tan(cam.pitch); },
    /* 仰角 e（ラジアン）の画面の高さ */
    elevY: function (e) { return cam.H * 0.5 - cam.f * Math.tan(e - cam.pitch); },
    /* 画面の点を、奥行き z の面の上の x に戻す */
    unprojX: function (sx, z) { return (sx - cam.W * 0.5 - cam.ox) * z / cam.f; },
    unprojY: function (sy, z) {
      /* 奥行き z（水平距離）での高さ */
      var e = Math.atan((cam.H * 0.5 - sy) / cam.f) + cam.pitch;
      return Math.tan(e) * z + cam.eyeH;
    }
  };
})(window);
