/* f05 — 配置: ワールド座標(m)での、家・木・道・畑・柵などの位置。描画側が共有する */
(function () {
  'use strict';
  const S = window.S;

  const L = (S.L = {});

  // 光(晩秋の低い日。左手前の上から)。影は右奥へ: 高さ1mにつき (kx, kz) m
  L.shadow = { kx: 1.05, kz: 0.42 };

  // 合掌造りの家
  L.house = {
    xc: -7.0,
    zc: 33.0,
    th: (38 * Math.PI) / 180,
    a: 5.0, // 妻壁の半幅
    eu: 6.0, // 軒先の u
    ey: 1.9, // 軒先の高さ
    hr: 10.8, // 棟の高さ
    wl: 8.0, // 壁の半長
    rl: 8.6, // 屋根の半長
    hw: 2.6, // 壁の高さ
    T: 0.75, // 茅の厚み
  };
  // 家ローカル(u:妻の幅方向, y:上, w:棟方向) → ワールド
  L.houseW = function (u, y, w) {
    const h = L.house,
      c = Math.cos(h.th),
      s = Math.sin(h.th);
    return [h.xc + u * c + w * s, y, h.zc - u * s + w * c];
  };
  L.houseP = function (u, y, w) {
    const p = L.houseW(u, y, w);
    return S.P(p[0], p[1], p[2]);
  };

  // 道(中心線 X(Z))
  const pathPts = [
    [2.0, 1.05],
    [3.0, 0.85],
    [6, 0.4],
    [10, -1.0],
    [14, -3.2],
    [18, -5.8],
    [22, -8.5],
    [25.2, -10.3],
  ];
  L.pathX = function (z) {
    const p = pathPts;
    if (z <= p[0][0]) return p[0][1];
    for (let i = 0; i < p.length - 1; i++) {
      if (z <= p[i + 1][0]) {
        const t = (z - p[i][0]) / (p[i + 1][0] - p[i][0]);
        const m0 = i > 0 ? (p[i + 1][1] - p[i - 1][1]) / (p[i + 1][0] - p[i - 1][0]) : (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]);
        const m1 =
          i < p.length - 2
            ? (p[i + 2][1] - p[i][1]) / (p[i + 2][0] - p[i][0])
            : (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
        const dz = p[i + 1][0] - p[i][0];
        const t2 = t * t,
          t3 = t2 * t;
        return (
          (2 * t3 - 3 * t2 + 1) * p[i][1] +
          (t3 - 2 * t2 + t) * m0 * dz +
          (-2 * t3 + 3 * t2) * p[i + 1][1] +
          (t3 - t2) * m1 * dz
        );
      }
    }
    return p[p.length - 1][1];
  };
  L.pathZ0 = 2.0;
  L.pathZ1 = 25.2;
  L.pathHalf = function (z) {
    return 1.05 + 0.25 * S.sstep(20, 25, z);
  };

  // 畑(右手)。うねは奥へ向かう
  L.field = { x0: 3.9, x1: 40, z0: 8.6, z1: 40, row: 0.78 };
  L.fieldLeft = function (z) {
    return L.field.x0 + 0.02 * (z - 8.6) + 0.25 * Math.sin(z * 0.35);
  };

  // 柿の木・針葉樹
  L.persimmon = { x: 3.15, z: 13.2, h: 5.6 };
  L.conifers = [
    { x: -30.5, z: 50, h: 18, w: 3.5, seed: 71 },
    { x: -3.2, z: 49, h: 17.5, w: 3.4, seed: 72 },
    { x: 5.5, z: 51, h: 15, w: 3.1, seed: 73 },
    { x: 22, z: 44, h: 13, w: 2.9, seed: 74 },
    { x: 27.6, z: 48, h: 16.5, w: 3.3, seed: 75 },
  ];
  // 積雪ポール(赤白のしま)
  L.stake = { x: 1.42, z: 7.6, h: 2.5 };
  // 柵(道の左)
  L.fence = [];
  for (let i = 0; i < 6; i++) {
    const z = 5.4 + i * 1.75;
    L.fence.push({ z: z, x: L.pathX(z) - 1.75 - 0.03 * i, h: 1.28 });
  }
  // 石
  L.stones = [
    { x: -0.9, z: 6.4, r: 0.3 },
    { x: 1.75, z: 10.8, r: 0.24 },
    { x: -4.6, z: 11.5, r: 0.36 },
    { x: 0.2, z: 16.5, r: 0.3 },
    { x: -2.2, z: 4.9, r: 0.2 },
  ];
  // すすき(手前の草むら)
  L.susuki = [
    { x: -3.05, z: 5.1, h: 1.55, seed: 5 },
    { x: 3.3, z: 5.3, h: 1.5, seed: 6 },
    { x: -6.4, z: 8.4, h: 1.5, seed: 7 },
  ];

  L.inPath = function (X, Z) {
    if (Z < L.pathZ0 - 0.5 || Z > L.pathZ1 + 0.3) return false;
    return Math.abs(X - L.pathX(Z)) < L.pathHalf(Z);
  };
  L.inField = function (X, Z) {
    const f = L.field;
    return Z > f.z0 && Z < f.z1 && X > L.fieldLeft(Z) && X < f.x1;
  };
  // 家の前の庭(土)
  L.inYard = function (X, Z) {
    const h = L.house,
      c = Math.cos(h.th),
      s = Math.sin(h.th);
    const dx = X - h.xc,
      dz = Z - h.zc;
    const u = dx * c - dz * s,
      w = dx * s + dz * c;
    return (u > -6.2 && u < 7.4 && w < -7.2 && w > -11.6) || (u > 4.2 && u < 7.4 && w >= -11.6 && w < 9.5);
  };
})();
