/* 渦潮 — 浮かぶもの（葉っぱ・小さい浮き輪）
   水の流れに少し遅れてついていき、渦度の半分の速さで自分も回る。
   大きな渦潮のまわりでは、中心へ吸いこまれすぎないように輪を描いて回る */
(function (g) {
  'use strict';
  var UZ = g.UZ, U = UZ.U, cam = UZ.cam, V = UZ.view, F = UZ.flow, TAU = U.TAU;
  var FL = UZ.floaters = { list: [] };
  var spr = {};

  /* ---------- 絵（真上から見た形） ---------- */
  function leafSprite(key, c1, c2, vein, shape) {
    var S = 128, cv = U.makeCanvas(S, S), x = cv.getContext('2d');
    x.translate(S / 2, S / 2);
    var L = S * 0.44, Wd = S * (shape === 'round' ? 0.24 : 0.19);
    function outline() {
      x.beginPath();
      x.moveTo(-L, 0);
      x.bezierCurveTo(-L * 0.55, -Wd * 1.25, L * 0.35, -Wd * 1.15, L, 0);
      x.bezierCurveTo(L * 0.35, Wd * 1.15, -L * 0.55, Wd * 1.25, -L, 0);
      x.closePath();
    }
    /* 葉の柄 */
    x.strokeStyle = U.rgb(U.mul(c2, 0.8)); x.lineWidth = 3; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-L, 0); x.lineTo(-L - S * 0.07, S * 0.015); x.stroke();
    outline();
    var gr = x.createLinearGradient(-L, -Wd, L * 0.6, Wd);
    gr.addColorStop(0, U.rgb(c1)); gr.addColorStop(1, U.rgb(c2));
    x.fillStyle = gr; x.fill();
    /* ふちの細い線 */
    x.strokeStyle = U.rgb(U.mul(c2, 0.75), 0.6); x.lineWidth = 1.2; x.stroke();
    /* 葉脈 */
    x.save(); outline(); x.clip();
    x.strokeStyle = U.rgb(vein, 0.75); x.lineWidth = 2;
    x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -2, L * 0.98, 0); x.stroke();
    x.lineWidth = 1.1; x.strokeStyle = U.rgb(vein, 0.45);
    for (var i = 0; i < 6; i++) {
      var u = -0.7 + i * 0.27, px = u * L;
      x.beginPath(); x.moveTo(px, 0); x.quadraticCurveTo(px + L * 0.15, -Wd * 0.5, px + L * 0.3, -Wd * 0.95); x.stroke();
      x.beginPath(); x.moveTo(px, 0); x.quadraticCurveTo(px + L * 0.15, Wd * 0.5, px + L * 0.3, Wd * 0.95); x.stroke();
    }
    /* ぬれたつや */
    var hg = x.createRadialGradient(-L * 0.2, -Wd * 0.4, 0, -L * 0.2, -Wd * 0.4, L * 0.7);
    hg.addColorStop(0, 'rgba(255,255,255,0.35)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hg; x.fillRect(-S / 2, -S / 2, S, S);
    x.restore();
    spr[key] = cv;
  }
  function ringSprite(key, cA, cB, seg) {
    var S = 128, cv = U.makeCanvas(S, S), x = cv.getContext('2d'), R = S * 0.46, r = S * 0.25, m = (R + r) / 2, tw = (R - r);
    x.translate(S / 2, S / 2);
    /* 色の区切り */
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * TAU - 0.3, a1 = (i + 1) / seg * TAU - 0.3;
      x.beginPath(); x.arc(0, 0, R, a0, a1); x.arc(0, 0, r, a1, a0, true); x.closePath();
      x.fillStyle = U.rgb(i % 2 ? cB : cA); x.fill();
    }
    /* 管のまるみ（中心線が明るく、内と外のふちが暗い） */
    var gr = x.createRadialGradient(0, 0, r, 0, 0, R);
    gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
    x.beginPath(); x.arc(0, 0, R, 0, TAU); x.arc(0, 0, r, TAU, 0, true); x.fillStyle = gr; x.fill();
    /* 光（左上） */
    x.save(); x.beginPath(); x.arc(0, 0, R, 0, TAU); x.arc(0, 0, r, TAU, 0, true); x.clip();
    var hg = x.createRadialGradient(-m * 0.7, -m * 0.7, 0, -m * 0.7, -m * 0.7, tw * 1.4);
    hg.addColorStop(0, 'rgba(255,255,255,0.75)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hg; x.fillRect(-S / 2, -S / 2, S, S);
    x.restore();
    x.strokeStyle = 'rgba(40,30,30,0.35)'; x.lineWidth = 1.2;
    x.beginPath(); x.arc(0, 0, R - 0.6, 0, TAU); x.stroke(); x.beginPath(); x.arc(0, 0, r + 0.6, 0, TAU); x.stroke();
    spr[key] = cv;
  }
  function buildSprites() {
    leafSprite('leafG', [96, 150, 62], [44, 92, 36], [210, 230, 160], 'long');      /* 緑の葉 */
    leafSprite('leafD', [70, 118, 64], [28, 66, 34], [170, 200, 140], 'round');     /* つやのある濃い緑（ツバキ） */
    leafSprite('leafY', [236, 196, 70], [196, 140, 36], [250, 232, 160], 'round');  /* 黄色い葉 */
    leafSprite('leafR', [226, 110, 50], [168, 60, 30], [250, 200, 150], 'long');    /* 赤い葉 */
    ringSprite('ringR', [226, 52, 44], [248, 246, 240], 4);                          /* 赤白の浮き輪 */
    ringSprite('ringY', [250, 196, 40], [250, 140, 40], 2);                          /* 黄色の浮き輪 */
    ringSprite('ringB', [70, 168, 230], [250, 250, 250], 6);                         /* 水色の浮き輪 */
    for (var k in spr) if (k.indexOf('_s') < 0) shadeOf(k);
  }
  /* 影用のシルエット */
  function shadeOf(key) {
    var a = spr[key], cv = U.makeCanvas(a.width, a.height), x = cv.getContext('2d');
    x.drawImage(a, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#062830'; x.fillRect(0, 0, a.width, a.height);
    spr[key + '_s'] = cv;
  }
  var LEAVES = ['leafG', 'leafD', 'leafY', 'leafR', 'leafG'], RINGS = ['ringR', 'ringY', 'ringB'];

  /* ---------- 置く ---------- */
  function mk(kind, x, z) {
    var ring = kind === 'ring';
    return { ring: ring, key: ring ? RINGS[(FL.ri++) % RINGS.length] : LEAVES[(FL.li++) % LEAVES.length],
      size: ring ? U.rand(1.7, 2.0) : U.rand(1.2, 1.5), x: x, z: z, vx: 0, vz: 0, a: Math.random() * TAU, w: U.rand(-0.5, 0.5),
      bob: Math.random() * TAU, hop: 0, hv: 0, y: 0, orbit: U.rand(0.75, 1.35), tilt: 0, capt: 0 };
  }
  /* 画面の上手（流れてくる側）の端に */
  function edgeX(z) { var zc = cam.Hc * cam.sinT + z * cam.cosT, half = (V.W / 2) / cam.f * zc; return -F.dir * (half + 2); }
  function respawn(o, near) {
    o.z = near ? U.rand(16, 36) : U.rand(16, 60);
    o.x = edgeX(o.z) - F.dir * U.rand(0, 6);
    o.vx = 0; o.vz = 0; o.hop = 0; o.capt = 0;
  }
  FL.init = function () {
    buildSprites();
    FL.li = 0; FL.ri = 0; FL.list.length = 0;
    var r = U.rng(5);
    for (var i = 0; i < 8; i++) {
      var o = mk(i % 3 === 2 ? 'ring' : 'leaf', 0, 0);
      o.z = r.range(16, 48); var half = (V.W / 2) / cam.f * (cam.Hc * cam.sinT + o.z * cam.cosT);
      o.x = r.range(-half * 0.9, half * 0.9);
      FL.list.push(o);
    }
  };
  FL.layout = function () {};
  /* 大きな渦潮ができはじめたら、上手から流れこむように */
  FL.feed = function (big) {
    var L = FL.list, n = 0;
    for (var i = 0; i < L.length; i++) {
      var o = L[i], d = U.dist(o.x, o.z, big.x, big.z);
      if (d > 40 && n < 5) { o.z = big.z + U.rand(-9, 9); o.x = edgeX(o.z) - F.dir * U.rand(0, 10); o.vx = 0; o.vz = 0; n++; }
    }
  };

  var tv = {}, th = {};
  FL.update = function (dt) {
    var L = FL.list, b = F.big, bigOn = b && (UZ.game.phase === 'grow' || UZ.game.phase === 'climax');
    for (var i = 0; i < L.length; i++) {
      var o = L[i];
      F.vel(o.x, o.z, tv);
      var tx = tv.x, tz = tv.z;
      if (bigOn) {
        /* 渦潮のまわりの輪へ寄せる（中心まで吸いこまれない） */
        var dx = o.x - b.x, dz = o.z - b.z, d = Math.sqrt(dx * dx + dz * dz) || 1, R = b.rc * o.orbit;
        if (d < b.rc * 7) {
          o.capt = Math.min(1, o.capt + dt * 0.5);
          var k = (R - d) * 0.45 * o.capt;
          tx += dx / d * k; tz += dz / d * k;
          if (d < b.rc * 0.5) { tx += dx / d * 2; tz += dz / d * 2; }
        }
      } else o.capt = Math.max(0, o.capt - dt * 0.3);
      o.vx = U.approach(o.vx, tx, o.ring ? 1.6 : 2.4, dt); o.vz = U.approach(o.vz, tz, o.ring ? 1.6 : 2.4, dt);
      o.x += o.vx * dt; o.z += o.vz * dt;
      /* 自分も回る（渦度の半分）＋ゆらぎ */
      o.w = U.approach(o.w, 0.5 * (tv.w || 0) + Math.sin(F.t * 0.7 + i) * 0.15, 1.5, dt);
      o.a += o.w * dt;
      o.bob += dt * (1.6 + i * 0.07);
      /* ぴょんと跳ねる（さわったとき） */
      if (o.hop > 0 || o.hv !== 0) { o.hv -= 9.8 * dt; o.hop += o.hv * dt; if (o.hop <= 0) { o.hop = 0; o.hv = 0; if (UZ.game) UZ.game.splash(o.x, o.z); } }
      /* 画面の外へ出たら、上手からまた流れてくる */
      var zc = cam.Hc * cam.sinT + o.z * cam.cosT, half = (V.W / 2) / cam.f * zc + 3;
      if (o.z < 11 || o.z > 90 || o.x * F.dir > half) respawn(o, bigOn);
      else if (o.x * F.dir < -half - 25) respawn(o, bigOn);
    }
  };

  /* さわったら跳ねる */
  FL.poke = function (sx, sy) {
    var L = FL.list, best = null, bd = 1e9, p = {};
    for (var i = 0; i < L.length; i++) {
      var o = L[i]; F.height(o.x, o.z, th);
      cam.P(o.x, th.h, o.z, p);
      var r = Math.max(28, o.size * cam.scaleAt(o.x, o.z) * 0.9), d = U.dist(sx, sy, p.x, p.y);
      if (d < r && d < bd) { bd = d; best = o; }
    }
    if (!best) return false;
    best.hv = 2.6; best.hop = 0.001; best.w += (Math.random() < 0.5 ? -1 : 1) * 4;
    if (UZ.audio) UZ.audio.play('boing', { ring: best.ring });
    return true;
  };

  /* ---------- 描く ---------- */
  var order = [], pp = {};
  FL.draw = function (ctx) {
    var L = FL.list, i;
    order.length = 0;
    for (i = 0; i < L.length; i++) order.push(L[i]);
    order.sort(function (a, b) { return b.z - a.z; });
    for (i = 0; i < order.length; i++) {
      var o = order[i], s0 = spr[o.key];
      F.height(o.x, o.z, th);
      var wave = Math.sin(o.bob) * 0.06 * (0.3 + F.S);
      var y = th.h + wave + o.hop;
      cam.P(o.x, y, o.z, pp);
      var sc = cam.scaleAt(o.x, o.z), sq = cam.squashAt(o.x, o.z);
      /* くぼみの奥の壁（こちらを向いた面）では、つぶれ方が小さくなる */
      sq = U.clamp(sq + th.gz * 0.9, 0.12, 1);
      var size = o.size * sc;
      if (pp.x < -size || pp.x > V.W + size || pp.y > V.H + size) continue;
      /* くぼみの奥は少し暗く */
      var dark = U.sat(-th.h * 0.22);
      /* 水面の影・水のふち */
      cam.P(o.x, th.h + wave, o.z, tv);
      ctx.save();
      ctx.translate(tv.x, tv.y);
      ctx.scale(1, sq);
      ctx.fillStyle = 'rgba(4,30,40,' + (0.22 * (1 - o.hop * 0.8)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(size * 0.05, size * 0.08, size * 0.52, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.scale(1, sq);
      ctx.rotate(o.a);
      if (o.ring) {
        /* 浮き輪の厚み：少し下にずらして暗く重ねる */
        var thick = size * 0.13 * Math.sqrt(Math.max(0, 1 - sq * sq));
        ctx.save(); ctx.translate(0, thick / sq); ctx.rotate(o.a);
        ctx.drawImage(s0, -size / 2, -size / 2, size, size);
        ctx.globalAlpha = 0.5; ctx.drawImage(spr[o.key + '_s'], -size / 2, -size / 2, size, size); ctx.globalAlpha = 1;
        ctx.restore();
      }
      ctx.rotate(o.a);
      ctx.drawImage(s0, -size / 2, -size / 2, size, size);
      if (dark > 0.02) { ctx.globalAlpha = dark; ctx.drawImage(spr[o.key + '_s'], -size / 2, -size / 2, size, size); ctx.globalAlpha = 1; }
      ctx.restore();
      /* 水ぎわの白いふち */
      ctx.save(); ctx.translate(tv.x, tv.y); ctx.scale(1, sq);
      ctx.strokeStyle = 'rgba(230,245,245,' + (0.16 * (1 - Math.min(1, o.hop * 3))).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.beginPath(); ctx.arc(0, 0, size * (o.ring ? 0.5 : 0.4), 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.restore();
    }
  };
})(window);
