/* さくら まんかい — 背景 (春の空・かすむ山・草地)。すべて起動時に一度だけ描いて焼きこむ */
(function () {
  'use strict';
  var S = window.SAKURA;
  var clamp = S.clamp, smooth = S.smooth;

  S.buildScene = function (V, seed, treeX, treeY) {
    var W = V.VW, H = V.VH, gy = V.gy, k = V.k, hz = gy + 600;
    var rng = S.makeRng(seed * 7 + 5), noise = S.makeNoise(seed + 3);
    var out = {};

    /* ---- 遠景は等倍より粗く描いて、やわらかく拡大(被写界深度のぼけ) ---- */
    var far = S.makeCanvas(W, H), c = far.getContext('2d');
    var g = c.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#4687c9'); g.addColorStop(0.4, '#74abdc'); g.addColorStop(0.78, '#b4d3ea'); g.addColorStop(1, '#e6eff2');
    c.fillStyle = g; c.fillRect(0, 0, W, hz + 2);

    /* うす雲 (春がすみ) */
    var cw = Math.ceil(W / 5), ch = Math.ceil(hz / 5);
    var cc = S.makeCanvas(cw, ch), cx2 = cc.getContext('2d'), id = cx2.createImageData(cw, ch), d = id.data;
    for (var y = 0; y < ch; y++) {
      for (var x = 0; x < cw; x++) {
        var n = noise.fbm(x / 46 + 3.1, y / 15 + 1.7, 5);
        var n2 = noise.fbm(x / 110 + 9.3, y / 50 + 4.2, 3);
        var a = smooth(0.56, 0.86, n * 0.75 + n2 * 0.4) * (0.3 + 0.7 * smooth(0, 0.7, y / ch)) * 0.62;
        var o = (y * cw + x) * 4;
        d[o] = 255; d[o + 1] = 253; d[o + 2] = 250; d[o + 3] = a * 255;
      }
    }
    cx2.putImageData(id, 0, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(cc, 0, 0, cw, ch, 0, 0, W, hz);

    /* 日差し (左上) とかすみ */
    var sx = W * 0.05, sy = gy - 10;
    g = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.72);
    g.addColorStop(0, 'rgba(255,252,236,0.9)'); g.addColorStop(0.12, 'rgba(255,250,228,0.55)'); g.addColorStop(0.4, 'rgba(255,246,222,0.2)'); g.addColorStop(1, 'rgba(255,246,222,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, hz);
    g = c.createLinearGradient(0, hz - 150, 0, hz);
    g.addColorStop(0, 'rgba(250,244,230,0)'); g.addColorStop(1, 'rgba(250,244,230,0.5)');
    c.fillStyle = g; c.fillRect(0, hz - 150, W, 150);

    /* 山なみ (遠いほど青くかすむ) */
    function ridge(base, amp, sc, off, top, bot) {
      c.beginPath(); c.moveTo(0, hz + 2);
      for (var x = 0; x <= W; x += 6) {
        var yy = base - amp * noise.fbm(x / sc + off, off * 1.7, 4) - amp * 0.35 * noise.fbm(x / (sc * 0.23) + off, 2.2, 2);
        c.lineTo(x, yy);
      }
      c.lineTo(W, hz + 2); c.closePath();
      var gg = c.createLinearGradient(0, base - amp * 1.2, 0, hz);
      gg.addColorStop(0, top); gg.addColorStop(1, bot);
      c.fillStyle = gg; c.fill();
    }
    ridge(hz - 46, 92, 330, 1.3, '#93b1d0', '#cfdde6');
    ridge(hz - 22, 62, 210, 5.1, '#7fa2b6', '#bfd3d6');
    ridge(hz - 6, 34, 150, 8.4, '#77987c', '#aec6a2');

    /* 遠くの木立 (かすんで ひとつづきの帯に見える) */
    for (var i = 0; i < 300; i++) {
      var tx = rng.range(-10, W + 10), th = rng.range(4, 13), tw = th * rng.range(0.8, 1.5);
      var gr = rng();
      c.fillStyle = gr < 0.7 ? S.rgb([100 + rng.int(18), 132 + rng.int(18), 112 + rng.int(14)]) : gr < 0.9 ? S.rgb([142 + rng.int(16), 140 + rng.int(12), 124]) : S.rgb([160, 172, 132]);
      c.beginPath(); c.ellipse(tx, hz - th * 0.5 + 3, tw * 0.6, th * 0.6, 0, 0, 6.2832); c.fill();
    }
    /* 草地 */
    g = c.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, '#bcd093'); g.addColorStop(0.1, '#a6c479'); g.addColorStop(0.42, '#84b058'); g.addColorStop(1, '#5a8f3c');
    c.fillStyle = g; c.fillRect(0, hz, W, H - hz);
    /* 草地のむら (日なた・枯れ草) を粗い画像で */
    var mw = Math.ceil(W / 4), mh = Math.ceil((H - hz) / 4);
    var mc = S.makeCanvas(mw, mh), mx = mc.getContext('2d'), mid = mx.createImageData(mw, mh), md = mid.data;
    for (y = 0; y < mh; y++) {
      var dep = y / mh, sc2 = 0.35 + dep * 1.3;
      for (x = 0; x < mw; x++) {
        var u = (x - mw / 2) / sc2;
        var n3 = noise.fbm(u / 40 + 20, y / (4 + dep * 9) + 7, 4);
        var n4 = noise.fbm(u / 16 + 3, y / 5 + 31, 3);
        var o2 = (y * mw + x) * 4;
        if (n3 > 0.5) { md[o2] = 236; md[o2 + 1] = 240; md[o2 + 2] = 150; md[o2 + 3] = (n3 - 0.5) * 2 * 120; }
        else { md[o2] = 40; md[o2 + 1] = 84; md[o2 + 2] = 44; md[o2 + 3] = (0.5 - n3) * 2 * 100; }
        if (n4 > 0.62) { md[o2] = 206; md[o2 + 1] = 196; md[o2 + 2] = 132; md[o2 + 3] = Math.max(md[o2 + 3], (n4 - 0.62) * 2.6 * 150 * (1 - dep * 0.5)); }
      }
    }
    mx.putImageData(mid, 0, 0);
    c.drawImage(mc, 0, 0, mw, mh, 0, hz, W, H - hz);
    /* 地平のかすみ */
    g = c.createLinearGradient(0, hz - 46, 0, hz + 64);
    g.addColorStop(0, 'rgba(234,240,226,0)'); g.addColorStop(0.42, 'rgba(234,240,226,0.5)'); g.addColorStop(1, 'rgba(234,240,226,0)');
    c.fillStyle = g; c.fillRect(0, hz - 46, W, 110);

    /* ---- 実解像度へ。遠景は拡大でぼかし、近い草だけくっきり描きたす ---- */
    var soft = S.softBlur(far, 2);
    var bg = S.makeCanvas(W * k, H * k), b = bg.getContext('2d');
    b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'high';
    b.drawImage(soft, 0, 0, far.width, far.height, 0, 0, bg.width, bg.height);
    b.setTransform(k, 0, 0, k, 0, 0);
    drawGrass(b, 0, W, hz + 10, H, 5200, null);
    /* 小さな野の花 (たんぽぽ・なずな) */
    for (i = 0; i < 90; i++) {
      var fy = hz + 30 + Math.pow(rng(), 0.7) * (H - hz - 30), dp = (fy - hz) / (H - hz), fx = rng.range(0, W);
      var r = 0.8 + dp * 2.4, yel = rng() < 0.45;
      b.fillStyle = yel ? 'rgba(250,214,60,0.95)' : 'rgba(250,250,244,0.92)';
      b.beginPath(); b.arc(fx, fy, r, 0, 6.2832); b.fill();
      if (yel && r > 1.6) { b.fillStyle = 'rgba(232,170,30,0.9)'; b.beginPath(); b.arc(fx, fy, r * 0.45, 0, 6.2832); b.fill(); }
    }
    b.setTransform(1, 0, 0, 1, 0, 0);
    out.bg = bg; out.hz = hz;

    function drawGrass(cx3, x0, x1, y0, y1, count, maskFn) {
      cx3.lineCap = 'round';
      for (var q = 0; q < count; q++) {
        var dpt = Math.pow(rng(), 0.62), gy2 = y0 + dpt * (y1 - y0 + 14), gx = rng.range(x0, x1);
        if (maskFn && !maskFn(gx, gy2)) continue;
        var hh = 2.5 + dpt * 15 * rng.range(0.6, 1.25), bend = rng.range(-0.5, 0.5) * hh;
        var t = rng(), col;
        if (t < 0.42) col = [86 + rng.int(30), 140 + rng.int(34), 58 + rng.int(20)];
        else if (t < 0.78) col = [62 + rng.int(20), 112 + rng.int(26), 48 + rng.int(14)];
        else if (t < 0.93) col = [150 + rng.int(40), 182 + rng.int(30), 86 + rng.int(20)];
        else col = [196, 186, 122];
        cx3.strokeStyle = S.rgb(col, 0.5 + dpt * 0.45);
        cx3.lineWidth = 0.6 + dpt * 1.1;
        cx3.beginPath(); cx3.moveTo(gx, gy2); cx3.quadraticCurveTo(gx + bend * 0.2, gy2 - hh * 0.6, gx + bend, gy2 - hh); cx3.stroke();
      }
    }

    /* ---- 木のかげ (草の上、日差しの反対がわへ)。花がふえるほど濃くなる ---- */
    var sw = 980, sh = 150, sc = S.makeCanvas(sw / 4, sh / 4), s2 = sc.getContext('2d');
    var sid = s2.createImageData(sc.width, sc.height), sd = sid.data;
    for (y = 0; y < sc.height; y++) {
      for (x = 0; x < sc.width; x++) {
        var ux = (x / sc.width - 0.5) * 2, uy = (y / sc.height - 0.42) * 2;
        var rr = ux * ux + uy * uy * 1.25;
        var dn = noise.fbm(x / 7 + 40, y / 3.2 + 11, 3);
        var al = smooth(1.0, 0.25, rr) * (0.55 + 0.75 * smooth(0.3, 0.7, dn));
        var o3 = (y * sc.width + x) * 4;
        sd[o3] = 22; sd[o3 + 1] = 52; sd[o3 + 2] = 40; sd[o3 + 3] = clamp(al, 0, 1) * 255;
      }
    }
    s2.putImageData(sid, 0, 0);
    out.shadow = sc; out.shadowRect = [treeX - sw * 0.44, treeY - 34, sw, sh];

    /* ---- 幹の根元にかぶる草 ---- */
    var kw = 220, kh = 64, kc = S.makeCanvas(kw * k, kh * k), k2 = kc.getContext('2d');
    k2.setTransform(k, 0, 0, k, 0, 0);
    var kx0 = treeX - kw / 2, ky0 = treeY - 38;
    k2.translate(-kx0, -ky0);
    /* 根元の土と かげ */
    var eg = k2.createRadialGradient(treeX + 6, treeY + 4, 4, treeX + 6, treeY + 4, 80);
    eg.addColorStop(0, 'rgba(40,58,36,0.6)'); eg.addColorStop(1, 'rgba(40,58,36,0)');
    k2.fillStyle = eg; k2.save(); k2.translate(treeX + 6, treeY + 4); k2.scale(1, 0.2); k2.translate(-treeX - 6, -treeY - 4);
    k2.beginPath(); k2.arc(treeX + 6, treeY + 4, 80, 0, 6.2832); k2.fill(); k2.restore();
    var dpBase = (treeY - hz) / (H - hz);
    k2.lineCap = 'round';
    for (i = 0; i < 520; i++) {
      var bx = i < 200 ? treeX - 46 + i * 0.46 + rng.range(-2, 2) : treeX + rng.gauss() * 40, by = treeY + (i < 200 ? rng.range(5, 13) : rng.range(-2, 16)) - Math.abs(bx - treeX) * 0.03;
      var bh = (8 + dpBase * 15) * rng.range(0.6, 1.4), bb = rng.range(-0.5, 0.5) * bh, t2 = rng();
      var cl = t2 < 0.45 ? [84 + rng.int(30), 138 + rng.int(34), 56 + rng.int(20)] : t2 < 0.8 ? [58 + rng.int(20), 106 + rng.int(26), 46 + rng.int(14)] : [148 + rng.int(40), 180 + rng.int(30), 86];
      k2.strokeStyle = S.rgb(cl, 0.95); k2.lineWidth = 0.9 + dpBase * 0.9;
      k2.beginPath(); k2.moveTo(bx, by); k2.quadraticCurveTo(bx + bb * 0.2, by - bh * 0.6, bx + bb, by - bh); k2.stroke();
    }
    out.skirt = kc; out.skirtRect = [kx0, ky0, kw, kh];
    return out;
  };
})();
