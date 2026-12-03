/* はねばし — 時間帯パレット（朝・昼・午後・夕焼け・夜）。すべての色はここから導く */
(function () {
  'use strict';
  const HB = window.HB, hex = HB.hex;

  const K = [
    { // 0 朝
      skyTop: hex('#4c90d4'), skyMid: hex('#8dc2ee'), skyLow: hex('#cfe4f1'), skyHor: hex('#f8e8d6'),
      sun: [1.06, 1.00, 0.93], amb: [0.63, 0.70, 0.83], haze: hex('#dfe8ef'), hazeK: 1.0,
      cloudLit: hex('#fffaf3'), cloudShade: hex('#b7c5d8'),
      sunX: 610, sunY: -360, sunVis: 0, sunCol: hex('#fff6dc'), glowCol: hex('#ffe9c4'), glowK: 0.55,
      moonVis: 0, stars: 0,
      waterFar: hex('#4f8aa0'), waterNear: hex('#16505f'), glint: hex('#ffffff'), glintK: 0.85,
      lights: 0, lightX: 0.6, back: 0
    },
    { // 1 昼
      skyTop: hex('#2470c6'), skyMid: hex('#5aa3e4'), skyLow: hex('#a6d0ef'), skyHor: hex('#dbedf6'),
      sun: [1.05, 1.03, 1.00], amb: [0.58, 0.67, 0.83], haze: hex('#cfe2f0'), hazeK: 0.9,
      cloudLit: hex('#ffffff'), cloudShade: hex('#aabdd6'),
      sunX: -80, sunY: -900, sunVis: 0, sunCol: hex('#ffffff'), glowCol: hex('#ffffff'), glowK: 0.25,
      moonVis: 0, stars: 0,
      waterFar: hex('#2c7694'), waterNear: hex('#0e455e'), glint: hex('#ffffff'), glintK: 1.0,
      lights: 0, lightX: -0.3, back: 0
    },
    { // 2 午後
      skyTop: hex('#3577c2'), skyMid: hex('#7bb0df'), skyLow: hex('#cdddde'), skyHor: hex('#f6e3b9'),
      sun: [1.10, 0.99, 0.83], amb: [0.60, 0.66, 0.80], haze: hex('#e9dfc8'), hazeK: 1.0,
      cloudLit: hex('#fff3db'), cloudShade: hex('#b2b8cc'),
      sunX: -640, sunY: -300, sunVis: 0, sunCol: hex('#fff0c8'), glowCol: hex('#ffe2a8'), glowK: 0.6,
      moonVis: 0, stars: 0,
      waterFar: hex('#427f8f'), waterNear: hex('#134858'), glint: hex('#fff6e0'), glintK: 0.9,
      lights: 0, lightX: -0.7, back: 0.2
    },
    { // 3 夕焼け（関門海峡に日が沈む・逆光）
      skyTop: hex('#2c3c7a'), skyMid: hex('#86689f'), skyLow: hex('#ee8a6a'), skyHor: hex('#ffc66c'),
      sun: [1.16, 0.76, 0.48], amb: [0.47, 0.43, 0.60], haze: hex('#f0a271'), hazeK: 1.15,
      cloudLit: hex('#ffb27c'), cloudShade: hex('#69598c'),
      sunX: -238, sunY: -60, sunVis: 1, sunCol: hex('#fff3c8'), glowCol: hex('#ff9a3c'), glowK: 1.0,
      moonVis: 0, stars: 0.05,
      waterFar: hex('#6f5674'), waterNear: hex('#1a2c4a'), glint: hex('#ffd7a0'), glintK: 0.95,
      lights: 0.45, lightX: -0.9, back: 1
    },
    { // 4 夜
      skyTop: hex('#050a22'), skyMid: hex('#0c1a44'), skyLow: hex('#1b2e63'), skyHor: hex('#2d447e'),
      sun: [0.42, 0.50, 0.72], amb: [0.18, 0.22, 0.37], haze: hex('#1a2a56'), hazeK: 0.8,
      cloudLit: hex('#3b4b7c'), cloudShade: hex('#131b3b'),
      sunX: 330, sunY: -330, sunVis: 0, sunCol: hex('#f4f2e0'), glowCol: hex('#9fb4ee'), glowK: 0.5,
      moonVis: 1, stars: 1,
      waterFar: hex('#11224a'), waterNear: hex('#050d24'), glint: hex('#bcd0ff'), glintK: 0.5,
      lights: 1, lightX: 0.5, back: 0
    }
  ];
  HB.TOD_N = K.length;

  function lerpAny(a, b, t) {
    if (typeof a === 'number') return a + (b - a) * t;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function finish(P) {
    /* k: 0=かげ, 1=日なた */
    P.shade = function (base, k) {
      const m = HB.mix(P.amb, P.sun, k === undefined ? 0.6 : k);
      return [base[0] * m[0], base[1] * m[1], base[2] * m[2]];
    };
    /* 遠くのものを大気の色に寄せる */
    P.far = function (c, d) { return HB.mix(c, P.haze, HB.clamp(d * P.hazeK, 0, 0.96)); };
    return P;
  }
  /* t: 0..5 の連続値（循環） */
  HB.pal = function (t) {
    const n = K.length; t = ((t % n) + n) % n;
    const i = Math.floor(t), j = (i + 1) % n, u = t - i, A = K[i], B = K[j], P = {};
    if (u < 1e-4) { for (const k in A) P[k] = A[k]; P.tod = i; return finish(P); }
    const s = u * u * (3 - 2 * u);
    for (const k in A) P[k] = lerpAny(A[k], B[k], s);
    /* 太陽の位置だけは飛ばないように: 見えていない側は相手の位置を使う */
    if (A.sunVis + A.moonVis < 0.5 || B.sunVis + B.moonVis < 0.5) {
      const src = (A.sunVis + A.moonVis >= 0.5) ? A : B;
      P.sunX = src.sunX; P.sunY = src.sunY;
    }
    P.tod = t;
    return finish(P);
  };

  /* よく使う素材色（照明前の地色） */
  HB.MAT = {
    blue: hex('#2f8fd6'),      // 橋の水色
    blueDeep: hex('#1f6fb4'),
    blueLight: hex('#6bb8ee'),
    steelDark: hex('#3a4654'),
    concrete: hex('#b9b4a8'),
    concreteDark: hex('#8d897f'),
    stone: hex('#a9a294'),
    brick: hex('#a24c38'),
    brickDark: hex('#7c3829'),
    hotel: hex('#b0624a'),
    cream: hex('#e9dec5'),
    slate: hex('#4c5560'),
    leaf: hex('#4f8a46'),
    leafDark: hex('#2f6238'),
    wood: hex('#8a6a48'),
    yellow: hex('#f2b01e'),    // 機械の色（ボタンの箱とシリンダーを同じ色に）
    yellowDark: hex('#b97a10'),
    chrome: hex('#dfe6ec'),
    white: hex('#f4f3ee'),
    rubber: hex('#23262b'),
    red: hex('#d6402f'),
    glass: hex('#5d7e96'),
    warm: hex('#ffd590')       // 灯りの色
  };
})();
