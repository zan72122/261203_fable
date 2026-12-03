'use strict';
/* カメラ（クレーン）: 池の中心をねらったまま、地上（正面）→ 上空 → 地上（見上げ）を連続的に動く。
   世界座標はメートル: x=右, y=上, z=奥（観客から遠ざかる向き）。水面が y=0、噴水の中心が原点。
   描画は素の Canvas 2D のまま。3 次元なのは「点を画面に映す計算」だけ。 */
(function () {
  var clamp = FS.clamp, lerp = FS.lerp;
  var Cam = FS.cam = {
    e: 0.135, d: 110, ty: 0, tz: 0, yaw: 0, sy0: 600, f: 1900,   // 姿勢（仰角・距離・ねらう点・画面上の位置・焦点距離）
    x: 0, y: 0, z: 0, se: 0, ce: 1, sp: 0, cp: 1, sx0: 0,        // 計算済みの値
    X: 0, Y: 0, pm: 1, rest: null, air: null, look: null, atRest: true
  };

  function poseOf(e, d, ty, sy0, f) { return { e: e, d: d, ty: ty, tz: 0, yaw: 0, sy0: sy0, f: f }; }

  Cam.apply = function () {
    var se = Math.sin(Cam.e), ce = Math.cos(Cam.e), sp = Math.sin(Cam.yaw), cp = Math.cos(Cam.yaw);
    Cam.se = se; Cam.ce = ce; Cam.sp = sp; Cam.cp = cp;
    Cam.x = -Cam.d * ce * sp;
    Cam.z = Cam.tz - Cam.d * ce * cp;
    Cam.y = Cam.ty + Cam.d * se;
    var r = Cam.rest;
    // 地上の絵（池の映り込み）がそのまま使える度合い。上を向くほど早く消える
    Cam.pm = r ? 1 - FS.sstep((Cam.e - r.e - 0.04) / 0.26) : 1;
    Cam.atRest = !!r && Math.abs(Cam.e - r.e) < 1e-4 && Math.abs(Cam.d - r.d) < 1e-3 && Math.abs(Cam.ty) < 1e-3 &&
      Math.abs(Cam.yaw) < 1e-4 && Math.abs(Cam.sy0 - r.sy0) < 0.01 && Math.abs(Cam.f - r.f) < 0.01;
  };

  // 画面へ映す。戻り値は縮尺 (px/m)。カメラの後ろなら -1。結果は Cam.X, Cam.Y
  Cam.proj = function (x, y, z) {
    var rx = x - Cam.x, ry = y - Cam.y, rz = z - Cam.z;
    var hz = rx * Cam.sp + rz * Cam.cp;
    var zc = -ry * Cam.se + hz * Cam.ce;
    if (zc < 0.5) { Cam.X = -1e5; Cam.Y = -1e5; return -1; }
    var s = Cam.f / zc;
    Cam.X = Cam.sx0 + (rx * Cam.cp - rz * Cam.sp) * s;
    Cam.Y = Cam.sy0 - (ry * Cam.ce + hz * Cam.se) * s;
    return s;
  };

  // 画面の点 → 水面 (y=0) の点。水面に当たらなければ null
  Cam.ground = function (X, Y) {
    var v = -(Y - Cam.sy0) / Cam.f, hx = (X - Cam.sx0) / Cam.f;
    // カメラ座標の向き (hx, v, 1) を世界の向きへ
    var se = Cam.se, ce = Cam.ce, sp = Cam.sp, cp = Cam.cp;
    var fh = v * se + ce;                          // 水平前方の成分
    var dx = hx * cp + fh * sp, dy = v * ce - se, dz = -hx * sp + fh * cp;
    if (dy > -1e-4) return null;
    var t = -Cam.y / dy;
    return { x: Cam.x + dx * t, z: Cam.z + dz * t };
  };

  Cam.set = function (p) {
    Cam.e = p.e; Cam.d = p.d; Cam.ty = p.ty; Cam.tz = p.tz; Cam.yaw = p.yaw; Cam.sy0 = p.sy0; Cam.f = p.f;
  };
  Cam.mix = function (a, b, t) {
    Cam.e = lerp(a.e, b.e, t); Cam.d = lerp(a.d, b.d, t); Cam.ty = lerp(a.ty, b.ty, t); Cam.tz = lerp(a.tz, b.tz, t);
    Cam.yaw = lerp(a.yaw, b.yaw, t); Cam.sy0 = lerp(a.sy0, b.sy0, t); Cam.f = lerp(a.f, b.f, t);
  };

  // 画面の大きさから 3 つの姿勢を決める
  //  rest: いつもの正面（従来の見え方: 幅60mの噴水が画面幅の約8割、中央の大噴水 38m が収まる）
  //  air : 池の上空（幅60mの模様が画面に収まる高さ）
  //  look: 地上の低い所から見上げる（クライマックスの最後）
  Cam.layout = function (L) {
    var W = L.W, H = L.H, e0 = 0.16, d0 = 110;
    Cam.sx0 = W / 2;
    // 焦点距離: 横は z=0 で 60m が 0.8W、縦は 39m の水柱が水面から画面上端の少し下まで
    var c0 = Math.cos(e0), s0 = Math.sin(e0);
    var yc = 39 * c0, zc = d0 - 39 * s0;             // 高さ 39m の点（中央の真上）のカメラ座標
    var fW = W * 0.8 / 60 * d0, fH = (L.base - 8) / (yc / zc);
    var f = Math.min(fW, fH);
    Cam.rest = poseOf(e0, d0, 0, L.base, f);
    // 上空: 半径 31m（しぶき込み）の模様が、水柱が少し伸びても画面の短い辺に収まる距離
    var m = Math.min(W, H * 1.08);
    var d1 = 12 + 31.5 * f / (0.45 * m);
    Cam.air = poseOf(1.33, d1, 0, H * 0.5, f);
    Cam.look = poseOf(-0.075, d0 * 0.7, 9.5, H * 0.53, f);
    Cam.set(Cam.rest);
    Cam.apply();
    L.ppm = f / d0;                                  // z=0 の正面での 1m あたりのピクセル（従来の値と同じ意味）
  };
})();
