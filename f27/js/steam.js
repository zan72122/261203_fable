/* 雪見温泉 — 湯けむり
   作りおきの「もや」の絵（ゆらぎのある半透明）を、浮力・風・うずに乗せて動かし、
   低い解像度のキャンバスに重ねてから、灯籠のあかりの色をのせて画面に重ねる。 */
(function (g) {
  'use strict';
  var YK = g.YK, U = YK.U, V = YK.view, S = YK.scene;
  var St = YK.steam = {
    list: [], max: 300, q: 0.42,
    density: 1,     /* ふだんの湯けむりの量 */
    grow: 0,        /* 0→1：湯けむりが大きく育つ */
    windBase: 0.05, gust: 0, /* 風（m/s 右向き） */
    time: 0
  };
  var tex = [], cv, cx, TS = 128;

  function makePuff(seed, kind) {
    var c = U.makeCanvas(TS, TS), x = c.getContext('2d'), im = x.createImageData(TS, TS), d = im.data;
    var r = U.rng(seed), ox = r() * 50, oy = r() * 50;
    for (var j = 0; j < TS; j++) for (var i = 0; i < TS; i++) {
      var u = (i + 0.5) / TS * 2 - 1, v = (j + 0.5) / TS * 2 - 1;
      var rr = kind === 1 ? Math.sqrt(u * u * 0.8 + v * v * 2.2) : Math.sqrt(u * u + v * v);
      /* ふちもゆらぐ */
      rr *= 0.85 + 0.3 * U.fbm(u * 1.5 + ox * 2, v * 1.5 + oy, 3, seed + 3);
      if (rr >= 1) continue;
      /* 絵のふちでは必ず透明にする（引きのばしたときに直線の切れ目が出ないように） */
      var fall = Math.pow(1 - rr * rr, 1.4) * U.sstep(0, 0.22, 1 - Math.abs(u)) * U.sstep(0, 0.22, 1 - Math.abs(v));
      var nx = kind === 1 ? u * 1.8 : u * 2.6, ny = kind === 1 ? v * 6 : v * 2.6;
      var n = U.fbm(nx + ox, ny + oy, 5, seed);
      /* すじ（うねった細い膜） */
      var n2 = U.fbm(nx * 1.3 + oy, ny * 1.3 + ox, 4, seed + 7), rid = 1 - Math.abs(n2 * 2 - 1);
      rid = rid * rid * rid;
      var body = U.sstep(0.38, 0.75, n);
      var a = fall * (0.12 + 0.5 * body + 0.55 * rid * (0.4 + 0.6 * n));
      if (a > 1) a = 1;
      var k = (j * TS + i) * 4;
      d[k] = 255; d[k + 1] = 255; d[k + 2] = 255; d[k + 3] = Math.round(a * 255);
    }
    x.putImageData(im, 0, 0);
    return c;
  }

  St.build = function () {
    if (!tex.length) {
      for (var i = 0; i < 6; i++) tex.push(makePuff(100 + i * 7, 0));
      for (i = 0; i < 3; i++) tex.push(makePuff(300 + i * 11, 1));
    }
    cv = cv || document.createElement('canvas');
    cv.width = Math.max(8, Math.round(V.W * St.q)); cv.height = Math.max(8, Math.round(V.H * St.q));
    cx = cv.getContext('2d');
  };

  /* うずを作る流れ（流れ関数の微分なので、ぐるぐる回るだけで散らない） */
  function swirl(x, y, z, t, out) {
    var k1 = 1.25, k2 = 2.7, a1 = 0.16, a2 = 0.07;
    var p1 = x * k1 + t * 0.21 + z * 0.7, q1 = y * k1 - t * 0.33;
    var p2 = x * k2 - t * 0.47 + z * 1.3, q2 = y * k2 + t * 0.29 + 1.7;
    /* ψ = a1 sin p1 sin q1 + a2 sin p2 sin q2 → u = dψ/dy, v = -dψ/dx */
    out.x = a1 * k1 * Math.sin(p1) * Math.cos(q1) + a2 * k2 * Math.sin(p2) * Math.cos(q2);
    out.y = -(a1 * k1 * Math.cos(p1) * Math.sin(q1) + a2 * k2 * Math.cos(p2) * Math.sin(q2));
    return out;
  }
  St.windAt = function (y, t) {
    var w = St.windBase + St.gust * (0.55 + 0.45 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1));
    return w * (0.35 + 0.65 * U.sat(y / 1.6));
  };

  /* 1つ出す */
  St.emit = function (x, z, o) {
    o = o || {};
    if (St.list.length >= St.max) {
      if (!o.force) return null;
      St.list.shift();
    }
    var big = o.big || 0, gr = St.grow;
    var p = {
      x: x, y: o.y || 0.02, z: z,
      vx: (o.vx || 0) + U.rand(-0.03, 0.03), vy: (o.vy || U.rand(0.08, 0.2)) * (1 + gr * 0.4), vz: U.rand(-0.02, 0.02),
      lift: (o.lift || U.rand(0.1, 0.22)) * (1 + gr * 0.5),
      age: 0, life: (o.life || U.rand(4.5, 7.5)) * (1 + gr * 0.45),
      s0: o.s0 || U.rand(0.16, 0.3), s1: (o.s1 || U.rand(0.7, 1.3)) * (1 + gr * 0.35 + big * 0.4),
      rot: Math.random() * U.TAU, vr: U.rand(-0.25, 0.25),
      tex: o.tex !== undefined ? o.tex : (Math.random() < 0.75 ? (Math.random() * 6) | 0 : 6 + ((Math.random() * 3) | 0)),
      a: (o.a || U.rand(0.2, 0.34)) * (o.am || 1), big: big,
      flat: o.flat || 0
    };
    St.list.push(p);
    return p;
  };
  /* 大きな湯けむりの柱 */
  St.column = function (x, z, power) {
    var n = Math.round(14 + 10 * power), ps = [];
    for (var i = 0; i < n; i++) {
      var d = i / n;
      ps.push({ x: x + U.rand(-0.12, 0.12), z: z + U.rand(-0.1, 0.1), delay: d * 2.2 });
    }
    St.pending = (St.pending || []).concat(ps.map(function (q) { q.power = power; return q; }));
  };

  var sw = { x: 0, y: 0 };
  St.update = function (dt) {
    var t = (St.time += dt), list = St.list;
    /* 柱の出待ち */
    if (St.pending && St.pending.length) {
      for (var k = St.pending.length - 1; k >= 0; k--) {
        var q = St.pending[k]; q.delay -= dt;
        if (q.delay <= 0) {
          St.emit(q.x, q.z, { force: true, vy: U.rand(0.5, 0.85) * (0.7 + 0.5 * q.power), lift: U.rand(0.35, 0.55), life: U.rand(6, 9), s0: U.rand(0.22, 0.4), s1: U.rand(1.0, 1.7), a: U.rand(0.32, 0.5), big: 1 });
          St.pending.splice(k, 1);
        }
      }
    }
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.age += dt;
      if (p.age >= p.life) { list.splice(i, 1); continue; }
      var u = p.age / p.life;
      /* 浮力（冷えると弱まる）と空気の抵抗 */
      p.vy += (p.lift * Math.exp(-p.age * 0.35) - p.vy * 0.35) * dt;
      var wx = St.windAt(p.y, t);
      p.vx += (wx - p.vx) * Math.min(1, dt * (0.5 + 0.6 * U.sat(p.y))) ;
      swirl(p.x, p.y, p.z, t, sw);
      var tk = 0.6 + St.gust * 2.2 + St.grow * 0.5;
      p.x += (p.vx + sw.x * tk) * dt;
      p.y += (p.vy + sw.y * tk * 0.8) * dt;
      p.z += p.vz * dt;
      p.rot += p.vr * dt * (1 + St.gust * 2);
      void u;
    }
  };

  /* 低い解像度に描いて、色をのせて、画面へ */
  St.draw = function (ctx, lampK) {
    var q = St.q, W = V.W, H = V.H;
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.globalCompositeOperation = 'source-over';
    var list = St.list, f = V.f;
    for (var i = 0; i < list.length; i++) {
      var p = list[i], u = p.age / p.life;
      if (p.z < 0.9) continue;
      var size = p.s0 + (p.s1 - p.s0) * (1 - Math.exp(-p.age * 0.45));
      var sc = f / p.z, sx = V.px(p.x, p.z) * q, sy = V.py(p.y, p.z) * q, sp = size * sc * q;
      if (sx < -sp || sx > cv.width + sp || sy < -sp || sy > cv.height + sp) continue;
      var a = p.a * U.sstep(0, 0.12, u) * (1 - U.sstep(0.45, 1, u));
      /* 上へ行くほど冷えて消えていく（柱は高くまで） */
      var top = p.big ? 3.6 : 1.5 + St.grow * 0.9;
      a *= 1 - U.sstep(top * 0.4, top, p.y);
      /* 手前のけむりはうすく見える */
      if (p.z < 2.2) a *= U.sat((p.z - 0.9) / 1.3);
      if (a < 0.01) continue;
      cx.globalAlpha = a > 1 ? 1 : a;
      var stretch = 1 + Math.min(1.2, Math.abs(p.vx) * 2.2), ang = p.rot;
      var c = Math.cos(ang), s = Math.sin(ang), k = sp / TS;
      /* 風が強いと横に引きのばされる */
      cx.setTransform(c * k * stretch, s * k, -s * k * stretch, c * k * (p.flat ? 0.45 : 1), sx, sy);
      cx.drawImage(tex[p.tex], -TS / 2, -TS / 2);
    }
    cx.globalAlpha = 1;
    cx.setTransform(q, 0, 0, q, 0, 0);
    /* 色：空のうす明かり（青白）＋灯籠（あたたかい） */
    cx.globalCompositeOperation = 'source-atop';
    var gv = cx.createLinearGradient(0, 0, 0, H);
    gv.addColorStop(0, 'rgba(150,164,190,0.85)'); gv.addColorStop(0.5, 'rgba(196,206,222,0.6)'); gv.addColorStop(1, 'rgba(214,220,232,0.4)');
    cx.fillStyle = gv; cx.fillRect(0, 0, W, H);
    var L = S.lamp, lx = V.px(L.x, L.z), ly = V.py(L.y, L.z), R = 3.0 * V.sc(L.z) * (lampK || 1);
    var gl = cx.createRadialGradient(lx, ly, 0, lx, ly, R);
    gl.addColorStop(0, 'rgba(255,196,130,0.9)'); gl.addColorStop(0.4, 'rgba(255,190,135,0.45)'); gl.addColorStop(1, 'rgba(255,190,140,0)');
    cx.fillStyle = gl; cx.fillRect(0, 0, W, H);
    /* 宿の明かり（左うしろ） */
    var gi = cx.createRadialGradient(-W * 0.1, H * 0.9, 0, -W * 0.1, H * 0.9, W * 0.7);
    gi.addColorStop(0, 'rgba(255,214,170,0.35)'); gi.addColorStop(1, 'rgba(255,214,170,0)');
    cx.fillStyle = gi; cx.fillRect(0, 0, W, H);
    cx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cv, 0, 0, W, H);
  };
})(window);
