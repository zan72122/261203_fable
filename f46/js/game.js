/* 大型フェリーの出港 — 進み方とカメラ（仮） */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG, HB = FE.harbor, SH = FE.ship;
  var G = FE.game = { phase: 'moored', t: 0, fade: 0 };
  var tgt = { yaw: 0, pitch: 0, F: 1200 };
  function frameShip() {
    var bx = SH.x + Math.sin(SH.psi) * 96, bz = SH.z + Math.cos(SH.psi) * 96;
    var sx = SH.x - Math.sin(SH.psi) * 96, sz = SH.z - Math.cos(SH.psi) * 96;
    var a1 = Math.atan2(bx, bz), a2 = Math.atan2(sx, sz), span = Math.abs(U.adiff(a1, a2));
    var F = 0.8 * V.W / (2 * Math.tan(span / 2));
    F = Math.min(F, V.H * 2.2);
    var mid = a2 + U.adiff(a1, a2) * 0.5, d = Math.hypot(SH.x, SH.z);
    cam.aim(Math.sin(mid) * d, 14, Math.cos(mid) * d, 0.5, V.portrait ? 0.5 : 0.47, F, tgt);
  }
  G.init = function () {
    SH.x = HB.C0[0]; SH.z = HB.C0[1]; SH.psi = HB.PSI0;
    frameShip(); cam.yaw = tgt.yaw; cam.pitch = tgt.pitch; cam.F = tgt.F;
  };
  G.update = function (dt) {
    G.t += dt;
    SH.radar += dt * 2.2;
    SH.roll = 0.002 * Math.sin(G.t * 0.5);
    frameShip();
    cam.yaw = U.damp(cam.yaw, tgt.yaw, 2, dt); cam.pitch = U.damp(cam.pitch, tgt.pitch, 2, dt); cam.F = U.damp(cam.F, tgt.F, 2, dt);
    FE.water.update(dt); FE.sky.update(dt);
  };
  G.tap = function () {};
  G.drawHint = function () {};
})(window);
