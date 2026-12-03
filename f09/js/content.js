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
})(typeof window !== 'undefined' ? window : globalThis);
