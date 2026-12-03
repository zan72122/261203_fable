(function (g) { 'use strict'; var SB = g.SB; SB.game = { t: 0, S: parseFloat(SB.param('S', '0')) || 0, init: function () {}, update: function (dt) { this.t += dt; } }; })(window);
