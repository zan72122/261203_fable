/* 砂丘 — 進行（仮） */
(function (g) {
  'use strict';
  var SD = g.SD, U = SD.U;
  var G = SD.game = {
    time: 0, sunE: 13, sunAz: -24 * U.DEG, dust: 0,
    init: function (cfg) {
      this.cfg = cfg;
      if (cfg.e !== undefined) this.sunE = cfg.e;
      if (cfg.saz !== undefined) this.sunAz = cfg.saz * U.DEG;
    },
    update: function (dt) { this.time += dt; }
  };
})(window);
