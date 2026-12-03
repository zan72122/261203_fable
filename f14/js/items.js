// items.js — 土の中の宝物 (現場ごとに 4 種)。掘り当てると棚に集まる。
(function () {
  'use strict';
  var G = window.G, V = G.view, T = G.T;
  var I = G.Items = { list: [], fly: [], sprites: {}, sils: {} };
  var TAU = Math.PI * 2;

  function rg(c, x0, y0, r0, x1, y1, r1, st) {
    var g = c.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (var i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]);
    return g;
  }
  function lgr(c, x0, y0, x1, y1, st) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]);
    return g;
  }
  function hl(c, x, y, rx, ry, a) {
    c.fillStyle = 'rgba(255,255,255,' + a + ')';
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.5, 0, TAU); c.fill();
  }

  // 各宝物の描きかた (中心 0,0 / 半径 R)
  var DEF = {
    stone: function (c, R) {   // しまもようの川原の石
      c.beginPath(); c.ellipse(0, 0, R * 0.95, R * 0.68, -0.2, 0, TAU);
      c.fillStyle = rg(c, -R * 0.35, -R * 0.35, R * 0.1, 0, 0, R, [0, '#b9c3cc', 0.6, '#7d8892', 1, '#4e5660']); c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(250,250,245,0.92)'; c.lineWidth = R * 0.16;
      c.beginPath(); c.moveTo(-R, R * 0.45); c.quadraticCurveTo(0, -R * 0.1, R, -R * 0.55); c.stroke();
      c.strokeStyle = 'rgba(250,250,245,0.5)'; c.lineWidth = R * 0.05;
      c.beginPath(); c.moveTo(-R, R * 0.7); c.quadraticCurveTo(0, R * 0.18, R, -R * 0.28); c.stroke();
      c.restore();
      hl(c, -R * 0.35, -R * 0.32, R * 0.3, R * 0.12, 0.45);
    },
    crystal: function (c, R) { // 水晶
      var cols = [['#ffffff', '#dfe8f7', '#a9b8d6'], ['#f7f2ff', '#d9cdf3', '#a596c9'], ['#ffffff', '#e8f1fb', '#b4c3dc']];
      [[-0.42, 0.25, -0.35, 0.55], [0.38, 0.3, 0.3, 0.6], [0, 0.4, 0.02, 0.95]].forEach(function (q, k) {
        var bx = q[0] * R, by = q[1] * R, ang = q[2], h = q[3] * R, w = R * 0.24;
        c.save(); c.translate(bx, by); c.rotate(ang);
        var cc = cols[k];
        c.fillStyle = cc[1]; c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h); c.lineTo(0, -h - w * 1.1); c.lineTo(0, 0); c.fill();
        c.fillStyle = cc[2]; c.beginPath(); c.moveTo(w, 0); c.lineTo(w, -h); c.lineTo(0, -h - w * 1.1); c.lineTo(0, 0); c.fill();
        c.fillStyle = cc[0]; c.beginPath(); c.moveTo(-w * 0.55, -h * 0.1); c.lineTo(-w * 0.55, -h * 0.95); c.lineTo(-w * 0.2, -h * 0.98); c.lineTo(-w * 0.2, -h * 0.1); c.fill();
        c.strokeStyle = 'rgba(120,130,170,0.6)'; c.lineWidth = R * 0.025;
        c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h); c.lineTo(0, -h - w * 1.1); c.lineTo(w, -h); c.lineTo(w, 0); c.stroke();
        c.restore();
      });
      c.fillStyle = '#8d7c6a'; c.beginPath(); c.ellipse(0, R * 0.42, R * 0.75, R * 0.2, 0, 0, TAU); c.fill();
    },
    pot: function (c, R) {     // 縄文のつぼ
      c.beginPath();
      c.moveTo(-R * 0.42, -R * 0.82); c.quadraticCurveTo(-R * 0.3, -R * 0.6, -R * 0.32, -R * 0.5);
      c.bezierCurveTo(-R * 0.95, -R * 0.25, -R * 0.85, R * 0.65, -R * 0.3, R * 0.85);
      c.lineTo(R * 0.3, R * 0.85);
      c.bezierCurveTo(R * 0.85, R * 0.65, R * 0.95, -R * 0.25, R * 0.32, -R * 0.5);
      c.quadraticCurveTo(R * 0.3, -R * 0.6, R * 0.42, -R * 0.82); c.closePath();
      c.fillStyle = lgr(c, -R, 0, R, 0, [0, '#c98a58', 0.45, '#a8683e', 1, '#6a3e22']); c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(70,36,16,0.55)'; c.lineWidth = R * 0.04;
      for (var b = 0; b < 3; b++) {
        var y0 = -R * 0.35 + b * R * 0.36;
        for (var k = -8; k < 8; k++) { c.beginPath(); c.moveTo(k * R * 0.14, y0); c.lineTo(k * R * 0.14 + R * 0.1, y0 + R * 0.16); c.stroke(); }
        c.beginPath(); c.moveTo(-R, y0 + R * 0.2); c.lineTo(R, y0 + R * 0.2); c.stroke();
      }
      c.restore();
      c.fillStyle = '#5a321a'; c.beginPath(); c.ellipse(0, -R * 0.82, R * 0.42, R * 0.08, 0, 0, TAU); c.fill();
      hl(c, -R * 0.4, -R * 0.1, R * 0.12, R * 0.3, 0.25);
    },
    marble: function (c, R) {  // ビー玉
      var r = R * 0.8;
      c.beginPath(); c.arc(0, 0, r, 0, TAU);
      c.fillStyle = rg(c, -r * 0.3, -r * 0.3, r * 0.1, 0, 0, r, [0, 'rgba(235,248,255,0.95)', 0.7, 'rgba(160,210,235,0.9)', 1, 'rgba(70,130,170,0.95)']); c.fill();
      c.save(); c.clip();
      c.lineWidth = r * 0.22; c.strokeStyle = '#ff5a7a';
      c.beginPath(); c.moveTo(-r, r * 0.3); c.bezierCurveTo(-r * 0.3, -r * 0.6, r * 0.3, r * 0.6, r, -r * 0.3); c.stroke();
      c.strokeStyle = '#ffd23a'; c.lineWidth = r * 0.14;
      c.beginPath(); c.moveTo(-r, r * 0.55); c.bezierCurveTo(-r * 0.3, -r * 0.3, r * 0.3, r * 0.85, r, 0); c.stroke();
      c.restore();
      hl(c, -r * 0.35, -r * 0.4, r * 0.32, r * 0.18, 0.85);
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(r * 0.4, r * 0.45, r * 0.08, 0, TAU); c.fill();
    },
    conch: function (c, R) {   // 巻き貝
      c.save(); c.rotate(-0.5);
      c.beginPath(); c.moveTo(0, -R * 0.95);
      c.bezierCurveTo(R * 0.55, -R * 0.4, R * 0.65, R * 0.4, R * 0.15, R * 0.9);
      c.quadraticCurveTo(-R * 0.2, R * 0.75, -R * 0.45, R * 0.4);
      c.bezierCurveTo(-R * 0.6, 0, -R * 0.35, -R * 0.5, 0, -R * 0.95); c.closePath();
      c.fillStyle = lgr(c, -R * 0.6, 0, R * 0.6, 0, [0, '#fff2dc', 0.5, '#f3c58e', 1, '#c98648']); c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(170,90,40,0.6)'; c.lineWidth = R * 0.07;
      for (var k = 0; k < 6; k++) { c.beginPath(); var y = -R * 0.75 + k * R * 0.3; c.moveTo(-R, y + R * 0.2); c.quadraticCurveTo(0, y - R * 0.12, R, y + R * 0.12); c.stroke(); }
      c.restore();
      c.fillStyle = '#f7b6b0';
      c.beginPath(); c.ellipse(-R * 0.12, R * 0.38, R * 0.2, R * 0.4, 0.3, 0, TAU); c.fill();
      c.fillStyle = '#e88f8a'; c.beginPath(); c.ellipse(-R * 0.1, R * 0.42, R * 0.1, R * 0.28, 0.3, 0, TAU); c.fill();
      hl(c, R * 0.15, -R * 0.3, R * 0.1, R * 0.28, 0.5);
      c.restore();
    },
    scallop: function (c, R) { // ほたて
      c.beginPath(); c.moveTo(0, R * 0.7);
      c.arc(0, R * 0.7, R * 1.4, -Math.PI * 0.5 - 0.62, -Math.PI * 0.5 + 0.62); c.closePath();
      c.fillStyle = rg(c, 0, R * 0.7, R * 0.2, 0, R * 0.7, R * 1.4, [0, '#ffe7d6', 0.6, '#f8a9a0', 1, '#e46f6a']); c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(180,70,70,0.45)'; c.lineWidth = R * 0.07;
      for (var k = -5; k <= 5; k++) { var a = -Math.PI / 2 + k * 0.115; c.beginPath(); c.moveTo(0, R * 0.7); c.lineTo(Math.cos(a) * R * 1.5, R * 0.7 + Math.sin(a) * R * 1.5); c.stroke(); }
      c.restore();
      c.fillStyle = '#f19a8e';
      c.beginPath(); c.moveTo(-R * 0.42, R * 0.62); c.lineTo(R * 0.42, R * 0.62); c.lineTo(R * 0.25, R * 0.86); c.lineTo(-R * 0.25, R * 0.86); c.closePath(); c.fill();
      hl(c, -R * 0.25, -R * 0.35, R * 0.18, R * 0.08, 0.45);
    },
    seaglass: function (c, R) { // シーグラス
      [[-0.38, 0.2, 0.42, '#7fd3b0', '#3f9c7d'], [0.38, 0.25, 0.36, '#86c9ee', '#3f86b8'], [0.0, -0.32, 0.4, '#bfe9d9', '#79b9a3']].forEach(function (q) {
        var x = q[0] * R, y = q[1] * R, r = q[2] * R;
        c.beginPath(); c.moveTo(x - r, y); c.quadraticCurveTo(x - r * 0.8, y - r * 0.9, x + r * 0.1, y - r * 0.85);
        c.quadraticCurveTo(x + r * 1.05, y - r * 0.6, x + r * 0.9, y + r * 0.2); c.quadraticCurveTo(x + r * 0.5, y + r * 0.85, x - r * 0.2, y + r * 0.75);
        c.quadraticCurveTo(x - r * 0.95, y + r * 0.6, x - r, y); c.closePath();
        c.fillStyle = rg(c, x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r, [0, q[3], 1, q[4]]); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.16, -0.4, 0, TAU); c.fill();
      });
    },
    chest: function (c, R) {   // 小さな宝箱
      var w = R * 0.85, h = R * 0.55;
      c.fillStyle = lgr(c, 0, -h * 0.2, 0, h, [0, '#9b6233', 1, '#5e3518']); c.fillRect(-w, -h * 0.2, w * 2, h * 1.2);
      // ふた (少しあいて金貨が見える)
      c.fillStyle = '#ffd34a'; c.beginPath(); c.ellipse(0, -h * 0.22, w * 0.85, h * 0.25, 0, Math.PI, TAU); c.fill();
      for (var k = 0; k < 5; k++) { c.fillStyle = k % 2 ? '#ffe783' : '#f0b52c'; c.beginPath(); c.ellipse(-w * 0.6 + k * w * 0.3, -h * 0.3 - (k % 2) * h * 0.08, w * 0.15, h * 0.1, 0, 0, TAU); c.fill(); }
      c.save(); c.translate(0, -h * 0.25); c.rotate(-0.28);
      c.fillStyle = lgr(c, 0, -h * 0.9, 0, 0, [0, '#b8773f', 1, '#7a4722']);
      c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w, -h * 0.85, 0, -h * 0.9); c.quadraticCurveTo(w, -h * 0.85, w, 0); c.closePath(); c.fill();
      c.fillStyle = '#c9a24a'; c.fillRect(-w * 0.62, -h * 0.88, w * 0.14, h * 0.88); c.fillRect(w * 0.48, -h * 0.88, w * 0.14, h * 0.88);
      c.restore();
      c.fillStyle = '#c9a24a'; c.fillRect(-w * 0.62, -h * 0.2, w * 0.14, h * 1.2); c.fillRect(w * 0.48, -h * 0.2, w * 0.14, h * 1.2);
      c.fillStyle = '#e5c25a'; c.fillRect(-w * 0.12, h * 0.05, w * 0.24, h * 0.3);
      c.fillStyle = '#5a3a10'; c.fillRect(-w * 0.03, h * 0.14, w * 0.06, h * 0.12);
    },
    ammonite: function (c, R) { // アンモナイト
      c.beginPath(); c.arc(0, 0, R * 0.9, 0, TAU);
      c.fillStyle = rg(c, -R * 0.3, -R * 0.3, R * 0.1, 0, 0, R * 0.9, [0, '#e2cdb0', 0.6, '#b29474', 1, '#75604a']); c.fill();
      c.strokeStyle = 'rgba(80,58,38,0.75)'; c.lineWidth = R * 0.05;
      c.beginPath();
      for (var a = 0; a < 5.2 * Math.PI; a += 0.08) { var r = R * 0.88 * Math.exp(-0.16 * a); var px = Math.cos(a) * r, py = Math.sin(a) * r; if (a === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.stroke();
      c.lineWidth = R * 0.03; c.strokeStyle = 'rgba(80,58,38,0.5)';
      for (a = 0; a < 3.2 * Math.PI; a += 0.32) {
        var r0 = R * 0.88 * Math.exp(-0.16 * a), r1 = R * 0.88 * Math.exp(-0.16 * (a + 2 * Math.PI));
        c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1 * 1.02, Math.sin(a) * r1 * 1.02); c.stroke();
      }
      hl(c, -R * 0.35, -R * 0.4, R * 0.25, R * 0.1, 0.35);
    },
    geode: function (c, R) {   // アメジストの晶洞 (半分に割ったところ)
      c.beginPath(); c.ellipse(0, 0, R * 0.92, R * 0.78, 0, 0, TAU);
      c.fillStyle = '#8c7a68'; c.fill();
      c.beginPath(); c.ellipse(0, 0, R * 0.78, R * 0.64, 0, 0, TAU); c.fillStyle = '#e9e4ec'; c.fill();
      c.beginPath(); c.ellipse(0, 0, R * 0.68, R * 0.54, 0, 0, TAU);
      c.fillStyle = rg(c, 0, 0, R * 0.05, 0, 0, R * 0.7, [0, '#3a1859', 0.5, '#6e3aa0', 1, '#b58ee0']); c.fill();
      c.save(); c.clip();
      for (var k = 0; k < 26; k++) {
        var a = k / 26 * TAU, rx = Math.cos(a) * R * 0.68, ry = Math.sin(a) * R * 0.54;
        c.fillStyle = k % 3 === 0 ? '#e3cdfa' : (k % 3 === 1 ? '#a879d8' : '#c7a4f0');
        c.beginPath(); c.moveTo(rx + Math.sin(a) * R * 0.09, ry - Math.cos(a) * R * 0.07); c.lineTo(rx * 0.45, ry * 0.45); c.lineTo(rx - Math.sin(a) * R * 0.09, ry + Math.cos(a) * R * 0.07); c.fill();
      }
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(-R * 0.2, -R * 0.15, R * 0.05, 0, TAU); c.fill();
    },
    gold: function (c, R) {    // 金のつぶ
      c.beginPath(); c.moveTo(-R * 0.75, R * 0.1);
      c.bezierCurveTo(-R * 0.85, -R * 0.45, -R * 0.2, -R * 0.75, R * 0.2, -R * 0.55);
      c.bezierCurveTo(R * 0.7, -R * 0.62, R * 0.92, -R * 0.1, R * 0.72, R * 0.3);
      c.bezierCurveTo(R * 0.55, R * 0.72, -R * 0.1, R * 0.62, -R * 0.35, R * 0.55);
      c.bezierCurveTo(-R * 0.7, R * 0.55, -R * 0.72, R * 0.35, -R * 0.75, R * 0.1); c.closePath();
      c.fillStyle = rg(c, -R * 0.25, -R * 0.3, R * 0.05, 0, 0, R * 0.9, [0, '#fff6c4', 0.3, '#ffd54a', 0.75, '#d99a14', 1, '#8a5a06']); c.fill();
      c.fillStyle = 'rgba(140,90,10,0.35)';
      [[0.25, 0.1, 0.14], [-0.3, 0.25, 0.1], [0.45, -0.2, 0.08]].forEach(function (q) { c.beginPath(); c.arc(q[0] * R, q[1] * R, q[2] * R, 0, TAU); c.fill(); });
      hl(c, -R * 0.25, -R * 0.32, R * 0.22, R * 0.1, 0.85);
    },
    leaf: function (c, R) {    // 葉っぱの化石
      c.fillStyle = lgr(c, 0, -R, 0, R, [0, '#d8d0c2', 1, '#a39a8a']);
      c.beginPath(); c.moveTo(-R * 0.9, -R * 0.5); c.quadraticCurveTo(-R * 0.95, -R * 0.75, -R * 0.6, -R * 0.75); c.lineTo(R * 0.7, -R * 0.7);
      c.quadraticCurveTo(R * 0.95, -R * 0.68, R * 0.92, -R * 0.4); c.lineTo(R * 0.85, R * 0.55); c.quadraticCurveTo(R * 0.8, R * 0.78, R * 0.5, R * 0.75);
      c.lineTo(-R * 0.7, R * 0.72); c.quadraticCurveTo(-R * 0.95, R * 0.7, -R * 0.92, R * 0.4); c.closePath(); c.fill();
      c.save(); c.rotate(-0.6);
      c.fillStyle = 'rgba(110,84,52,0.75)';
      c.beginPath(); c.moveTo(-R * 0.7, 0); c.quadraticCurveTo(0, -R * 0.55, R * 0.7, 0); c.quadraticCurveTo(0, R * 0.55, -R * 0.7, 0); c.fill();
      c.strokeStyle = 'rgba(232,222,204,0.75)'; c.lineWidth = R * 0.03;
      c.beginPath(); c.moveTo(-R * 0.85, 0); c.lineTo(R * 0.68, 0);
      for (var k = -3; k <= 3; k++) { var x = k * R * 0.17; c.moveTo(x, 0); c.lineTo(x + R * 0.14, -R * 0.24 * (1 - Math.abs(k) / 4.5)); c.moveTo(x, 0); c.lineTo(x + R * 0.14, R * 0.24 * (1 - Math.abs(k) / 4.5)); }
      c.stroke();
      c.restore();
    }
  };
  I.DEF = DEF;
  I.GLOW = { stone: '#ffffff', crystal: '#e8f0ff', pot: '#ffd9a8', marble: '#ff9ab0', conch: '#ffe0b0', scallop: '#ffc0c0', seaglass: '#b8fff0', chest: '#ffe066', ammonite: '#ffe8c8', geode: '#e6c8ff', gold: '#ffe066', leaf: '#e8ffd0' };

  var R_M = 0.32;  // 世界での半径 [m]
  I.R = R_M;
  I.sprite = function (id) {
    var key = id + '@' + Math.round(V.P);
    if (!I.sprites[key]) {
      var R = R_M * V.P, c = G.mkCanvas(R * 2.4, R * 2.4), x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2);
      DEF[id](x, R);
      I.sprites[key] = c;
    }
    return I.sprites[key];
  };
  // まだ見つけていない物の影 (形だけ)
  I.sil = function (id) {
    var key = id + '@' + Math.round(V.P);
    if (!I.sils[key]) {
      var s = I.sprite(id), c = G.mkCanvas(s.width, s.height), x = c.getContext('2d');
      x.drawImage(s, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = 'rgba(70,48,30,0.55)'; x.fillRect(0, 0, c.width, c.height);
      I.sils[key] = c;
    }
    return I.sils[key];
  };

  // 今回の現場に 3 つ埋める (まだ見つけていない物を優先)。深さはばらばら。
  I.setup = function (site, seed, found) {
    var r = G.rng(seed + 555), ids = site.items.slice();
    ids.sort(function (a, b) { return ((found[a] ? 1 : 0) - (found[b] ? 1 : 0)) || (r() - 0.5); });
    var pick = ids.slice(0, 3);
    for (var k = pick.length - 1; k > 0; k--) { var j = Math.floor(r() * (k + 1)), tmp = pick[k]; pick[k] = pick[j]; pick[j] = tmp; }
    var depths = [[0.55, 0.9], [1.25, 1.8], [2.05, 2.6]];
    var xs = [], tries = 0;
    I.list = [];
    for (k = 0; k < 3; k++) {
      var x;
      do { x = 3.3 + r() * 5.0; tries++; } while (tries < 200 && xs.some(function (q) { return Math.abs(q - x) < 1.25; }));
      xs.push(x);
      var dr = depths[k], y = dr[0] + r() * (dr[1] - dr[0]);
      I.list.push({ id: pick[k], x: x, y: y, r: R_M, state: 'buried', tw: r() * 5 });
    }
    I.fly = [];
  };

  function markCols(it) { T.markDirty(Math.max(0, T.colOf(it.x - 0.5)), Math.min(T.N - 1, T.colOf(it.x + 0.5))); }
  I.update = function (dt) {
    for (var k = 0; k < I.list.length; k++) {
      var it = I.list[k];
      if (it.state === 'buried') {
        var s = T.surfAt(it.x);
        if (s > it.y + it.r * 0.1) { it.state = 'surface'; markCols(it); }
      } else if (it.state === 'surface') {
        var s2 = T.surfAt(it.x), ty = s2 - it.r * 0.55;
        it.y += (ty - it.y) * Math.min(1, dt * 8);
        if (s2 < it.y - it.r * 1.1) { it.state = 'buried'; markCols(it); }
      }
    }
    for (k = I.fly.length - 1; k >= 0; k--) {
      var f = I.fly[k];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        I.fly.splice(k, 1);
        if (I.onArrive) I.onArrive(f.it, f.x1, f.y1);
      }
    }
  };
  I.busy = function () { return I.fly.length > 0; };

  // 背景キャッシュに描く (土にうまっている物)
  I.drawBuried = function (ctx, xa, xb) {
    var P = V.P;
    for (var k = 0; k < I.list.length; k++) {
      var it = I.list[k];
      if (it.state !== 'buried') continue;
      var X = V.cxD + it.x * P, Y = V.gyD + it.y * P, sp = I.sprite(it.id), w = sp.width;
      if (X + w < xa || X - w > xb) continue;
      ctx.fillStyle = 'rgba(25,14,6,0.35)';
      ctx.beginPath(); ctx.ellipse(X, Y + it.r * P * 0.08, it.r * P * 1.12, it.r * P * 0.95, 0, 0, G.TAU); ctx.fill();
      ctx.drawImage(sp, X - w / 2, Y - sp.height / 2);
      ctx.fillStyle = 'rgba(60,40,20,0.12)';
      ctx.beginPath(); ctx.ellipse(X, Y, it.r * P, it.r * P * 0.85, 0, 0, G.TAU); ctx.fill();
    }
  };
  // 毎フレーム: 地表に出ている物と、うまっている物のきらり
  I.drawLive = function (ctx, t) {
    var P = V.P;
    for (var k = 0; k < I.list.length; k++) {
      var it = I.list[k], X = V.cxD + it.x * P, Y = V.gyD + it.y * P;
      if (it.state === 'surface') {
        var sp = I.sprite(it.id);
        ctx.drawImage(sp, X - sp.width / 2, Y - sp.height / 2);
      }
      if (it.state === 'buried' || it.state === 'surface') {
        var ph = (t * 0.55 + it.tw) % 3;
        if (ph < 0.6) {
          var a = Math.sin(ph / 0.6 * Math.PI);
          ctx.globalAlpha = a * 0.95; ctx.fillStyle = '#fffbe0';
          G.FX.star(ctx, X + it.r * P * 0.45, Y - it.r * P * 0.4, it.r * P * 0.55 * a, ph);
          ctx.globalAlpha = 1;
        }
      }
    }
  };
  I.drawLocal = function (ctx, it, r) {
    var sp = I.sprite(it.id), k = r * 2.4 / (2.4 * R_M) * (R_M * 2.4);
    ctx.drawImage(sp, -k / 2, -k / 2, k, k);
  };
  I.drawFly = function (ctx) {
    for (var k = 0; k < I.fly.length; k++) {
      var f = I.fly[k], t = G.smooth(f.t), sp = I.sprite(f.it.id);
      var x = f.x0 + (f.x1 - f.x0) * t, y = f.y0 + (f.y1 - f.y0) * t - Math.sin(t * Math.PI) * f.arc;
      var sc = (1 + Math.sin(t * Math.PI) * 0.9) * (1 - t * (1 - f.s1));
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 9) * 0.15 * (1 - t));
      ctx.globalAlpha = 0.5 * Math.sin(t * Math.PI);
      ctx.fillStyle = I.GLOW[f.it.id] || '#fff';
      ctx.beginPath(); ctx.arc(0, 0, sp.width * 0.55 * sc, 0, G.TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.drawImage(sp, -sp.width / 2 * sc, -sp.height / 2 * sc, sp.width * sc, sp.height * sc);
      ctx.restore();
    }
  };
  // 宝物が棚へ飛んでいく (x0,y0,x1,y1 はデバイス px)
  I.launch = function (it, x0, y0, x1, y1, s1) {
    it.state = 'fly';
    I.fly.push({ it: it, x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: 1.5, arc: V.P * 2.2, s1: s1 || 0.6 });
  };
})();
