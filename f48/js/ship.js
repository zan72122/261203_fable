/* 閘門 — 大きな船（仮の箱） */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam, D = LK.D;
  var S = LK.ship = { x: -110, y: 0, z: 12, L: 100, B: 15 };

  S.draw = function (ctx) {
    var x = S.x, y = S.y, z0 = S.z - S.B / 2, z1 = S.z + S.B / 2, L = S.L, Hh = 7;
    var hull = U.hex('#2a4f8a'), red = U.hex('#b23a2e'), white = U.hex('#f2f0ea');
    /* 右舷（手前） */
    R.fillS(ctx, [x, y - 3, z0, x + L - 12, y - 3, z0, x + L - 12, y + Hh, z0, x, y + Hh, z0], 4, R.shade(hull, R.lit(0, 0, -1)), y);
    R.fillS(ctx, [x + L - 12, y - 3, z0, x + L, y - 3, S.z, x + L, y + Hh + 1, S.z, x + L - 12, y + Hh, z0], 4, R.shade(hull, R.lit(0.5, 0, -0.85)), y);
    /* 船尾 */
    R.fillS(ctx, [x, y - 3, z1, x, y - 3, z0, x, y + Hh, z0, x, y + Hh, z1], 4, R.shade(hull, R.lit(-1, 0, 0)), y);
    /* 甲板 */
    R.fillS(ctx, [x, y + Hh, z0, x + L - 12, y + Hh, z0, x + L, y + Hh + 1, S.z, x + L - 12, y + Hh, z1, x, y + Hh, z1], 5, R.shade(red, R.lit(0, 1, 0)));
    /* 船橋（白い箱） */
    box(ctx, x + 4, y + Hh, z0 + 1, x + 18, y + Hh + 12, z1 - 1, white);
  };

  function box(ctx, xa, ya, za, xb, yb, zb, col) {
    if (R.facing(-1, 0, 0, xa, ya, za)) R.fillS(ctx, [xa, ya, za, xa, ya, zb, xa, yb, zb, xa, yb, za], 4, R.shade(col, R.lit(-1, 0, 0)));
    if (R.facing(1, 0, 0, xb, ya, za)) R.fillS(ctx, [xb, ya, za, xb, yb, za, xb, yb, zb, xb, ya, zb], 4, R.shade(col, R.lit(1, 0, 0)));
    if (R.facing(0, 0, -1, xa, ya, za)) R.fillS(ctx, [xa, ya, za, xa, yb, za, xb, yb, za, xb, ya, za], 4, R.shade(col, R.lit(0, 0, -1)));
    if (R.facing(0, 0, 1, xa, ya, zb)) R.fillS(ctx, [xa, ya, zb, xb, ya, zb, xb, yb, zb, xa, yb, zb], 4, R.shade(col, R.lit(0, 0, 1)));
    R.fillS(ctx, [xa, yb, za, xa, yb, zb, xb, yb, zb, xb, yb, za], 4, R.shade(col, R.lit(0, 1, 0)));
  }
  S.box = box;
})(window);
