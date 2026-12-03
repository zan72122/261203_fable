/* f09 まんげきょう — what is inside each chamber of the object wheel.
   [shape, glass tint(s), radius (wheel units), count]
   A = front layer of grains, B = pale sea-glass pebbles lying behind them.   */
(function (root) {
  'use strict';
  var K = root.K = root.K || {};
  K.CHAMBERS = [
    { // 0 — water: only blues, only round things
      scale: [72, 74, 76, 79, 81, 84, 86, 88],
      A: [['bead', '#2a62f5', 0.047, 7], ['bead', '#1bcce8', 0.039, 9], ['ring', '#60b8ff', 0.034, 9],
          ['bead', '#c4eaff', 0.050, 4], ['ring', '#5650ea', 0.028, 9], ['ohajiki', '#0fb89f', 0.054, 5],
          ['ring', '#19d3c5', 0.030, 6]],
      B: [['pebble', '#bfe4ff', 0.062, 7], ['pebble', '#cfd4ff', 0.058, 6], ['pebble', '#bdf3ea', 0.066, 6]]
    },
    { // 1 — rainbow shards: hot colours, sharp corners
      scale: [74, 76, 78, 81, 83, 86, 88, 90],
      A: [['tri', '#f52a30', 0.046, 8], ['diamond', '#ff8514', 0.044, 7], ['square', '#ffd91a', 0.040, 8],
          ['tri', '#f230a8', 0.038, 8], ['hexgem', '#86db1f', 0.044, 6], ['rod', '#ff5a1f', 0.046, 5],
          ['diamond', '#18c8e0', 0.034, 6], ['square', '#ff3d7a', 0.030, 6]],
      B: [['pebble', '#ffe9b0', 0.062, 7], ['pebble', '#ffd0d8', 0.058, 6], ['pebble', '#fff3a8', 0.066, 6]]
    },
    { // 2 — stars, hearts, flowers
      scale: [77, 79, 81, 84, 86, 89, 91, 93],
      A: [['star', '#ffc414', 0.048, 8], ['heart', '#ff3d86', 0.048, 8], ['flower', '#a055ff|#ffd21f', 0.050, 6],
          ['star', '#19d0c0', 0.036, 7], ['heart', '#ff7ab8', 0.034, 7], ['moon', '#ffe04a', 0.044, 5],
          ['bead', '#ffd0e8', 0.026, 10]],
      B: [['pebble', '#ffd6ec', 0.062, 7], ['pebble', '#e2d4ff', 0.058, 6], ['pebble', '#fff0b8', 0.066, 6]]
    },
    { // 3 — forest and citrus: leaves, rods, hexagons
      scale: [67, 69, 71, 74, 76, 79, 81, 83],
      A: [['drop', '#1fb84a', 0.048, 8], ['hexgem', '#06a57e', 0.046, 6], ['rod', '#a6dc18', 0.046, 6],
          ['bead', '#ffe234', 0.040, 7], ['ring', '#ff9a1c', 0.036, 8], ['drop', '#7ed62a', 0.036, 8],
          ['ohajiki', '#f59a1c', 0.052, 4], ['ring', '#c97a16', 0.028, 6]],
      B: [['pebble', '#d4f5b8', 0.062, 7], ['pebble', '#f6f3a6', 0.058, 6], ['pebble', '#bdf0d2', 0.066, 6]]
    },
    { // 4 — candy: millefiori slices, striped canes, every colour
      scale: [69, 71, 73, 76, 78, 81, 83, 85],
      A: [['mille', '#ff4d9a|#ffd21f|#3fb6ff', 0.054, 6], ['mille', '#8a5cff|#7cf0c0|#ff5a5a', 0.046, 6],
          ['candy', '#ff3d5e', 0.046, 6], ['ring', '#ff58c8', 0.034, 8], ['ring', '#35d0ff', 0.030, 8],
          ['bead', '#b469ff', 0.040, 6], ['star', '#ff9d1c', 0.034, 6], ['bead', '#57e06a', 0.030, 6]],
      B: [['pebble', '#ffd9f0', 0.062, 7], ['pebble', '#cdeeff', 0.058, 6], ['pebble', '#e4ffc8', 0.066, 6]]
    }
  ];

  /* ---- what the child can choose (案1) ---- */
  // the glass colours on the shelf, in rainbow order (+ pink last), as transmittances
  K.PCOLORS = ['#f0303a', '#ff8a1c', '#ffd21a', '#3cc84a', '#35c8f0', '#2f5cf0', '#9a4cf0', '#ff5aa8'];
  // the shapes in the jars: [shape, radius in wheel units]
  K.PSHAPES = [['bead', 0.042], ['ring', 0.036], ['star', 0.046], ['heart', 0.046], ['flower', 0.048], ['tri', 0.044],
               ['drop', 0.044], ['diamond', 0.042]];
  K.START = { colors: [0, 2, 5], shapes: [0, 2, 3] };                  // three of each at first
  K.UNLOCK = { colors: [3, 7, 1, 4, 6], shapes: [4, 6, 5, 1, 7], every: 4 }; // one more every 4 grains put in

  // sea glass washed up by the tide: [tint, how often it turns up]. The order of
  // rarity follows real beaches: clear, brown and green are common, blues are
  // occasional, purple and yellow are rare, red and orange are very rare.
  K.SEA = [['#e6efe9', 22], ['#a9662e', 18], ['#3f9a52', 18], ['#9fd04e', 8], ['#9fd6e6', 8], ['#2f56c8', 6],
           ['#a585d6', 4], ['#ecd062', 4], ['#d63848', 1.5], ['#f08236', 1.5]];
  K.GLOW_WEIGHT = 3;                                                     // glow-in-the-dark glass, occasional

  /* ---- the secrets (案4): four paths of three ----
     reward: a grain (descriptor) or a light. */
  K.TREASURES = [
    { path: 0, grain: { s: 'prism', t: ['#f6f9ff'], r: 0.05 } },                                         // にじ 1
    { path: 0, light: 'rainbow' },                                                                      // にじ 2
    { path: 0, grain: { s: 'drop', t: ['#ff4a4a', '#ff9a2a', '#ffe22a', '#4ad04a', '#3ab8ff', '#9a5aff'], r: 0.05 } }, // にじ 3
    { path: 1, grain: { s: 'star', t: ['#fff2b0'], r: 0.046, f: 'glow' } },                             // よる 1
    { path: 1, grain: { s: 'star', t: ['#ffc824'], r: 0.052, f: 'gold' } },                             // よる 2
    { path: 1, light: 'lantern' },                                                                      // よる 3
    { path: 2, grain: { s: 'pearl', t: ['#f3ede4'], r: 0.044 } },                                       // うみ 1
    { path: 2, grain: { s: 'seaglass', t: ['#6fd8e0', '#e8fbff'], r: 0.05 } },                          // うみ 2
    { path: 2, grain: { s: 'opal', t: ['#eef2f6'], r: 0.048 } },                                        // うみ 3
    { path: 3, grain: { s: 'flower', t: ['#ff8ac8', '#ffd84a'], r: 0.05 } },                            // はな 1
    { path: 3, grain: { s: 'flower', t: ['#ffc030', '#ff7a1c'], r: 0.056, f: 'gold' } },                // はな 2
    { path: 3, grain: { s: 'tiara', t: ['#ffd86a', '#ff6ab0', '#5ad0ff'], r: 0.056 } }                  // はな 3
  ];

  /* ---- lights behind the far end of the tube (案2) ----
     dark: how dark it is there (0 day .. 1 night) — glow glass shows in the dark. */
  K.LIGHTS = {
    auto: {},                                                            // follows the real clock
    candle: { top: '#3a2414', bot: '#20120a', dark: 0.62, spots: [[0.5, 0.55, 0.62, '#ffcf8a', 1]], anim: 'candle' },
    water: { top: '#bff4f0', bot: '#5fc8d8', dark: 0.3, anim: 'water' },
    rainbow: { rainbow: true, dark: 0.04 },
    lantern: { top: '#151a30', bot: '#0d1020', dark: 0.78,
               spots: [[0.2, 0.3, 0.32, '#ffc878', 1], [0.75, 0.22, 0.28, '#ff9a6a', 1], [0.5, 0.7, 0.36, '#ffe0a0', 1],
                       [0.12, 0.82, 0.26, '#ffb070', 0.9], [0.88, 0.75, 0.3, '#ffd890', 0.9]] }
  };
  K.TUBES = ['tri60', 'tri45', 'tri30', 'sq', 'w2'];
})(typeof window !== 'undefined' ? window : globalThis);
