/* ろくろ陶芸 — 背景（しっくいの壁・腰板・棚・ドロ受け・ろくろの台・水おけ）
   動かない部分は画面サイズが変わったときだけ1枚の絵にまとめる。 */
(function (g) {
  'use strict';
  var RK = g.RK, U = RK.U, V = RK.view, PI = Math.PI, TAU = U.TAU;
  var S = RK.scene = { bg: null, slots: [], planks: [], ks: 10, shelfT: 6 * PI / 180 };

  var R_HEAD = 15, R_PAN = 24, R_PANIN = 22.4, Y_RIM = 2.6, Y_BASIN = -5.2, R_BASIN = 19.5;
  S.R_HEAD = R_HEAD;

  /* しっくいのざらざら */
  var noiseTile = null;
  function getNoise() {
    if (noiseTile) return noiseTile;
    var c = U.makeCanvas(160, 160), x = c.getContext('2d'), id = x.createImageData(160, 160), d = id.data;
    var r = U.rng(77);
    for (var i = 0; i < d.length; i += 4) {
      var v = r() * 255, a = 18 + r() * 26;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = a;
    }
    x.putImageData(id, 0, 0);
    noiseTile = c;
    return c;
  }

  S.layout = function () {
    var W = V.W, H = V.H, cam = V.cam, k = cam.k;
    var por = V.portrait;
    var ys = por ? [0.1, 0.235, 0.37] : [0.15, 0.335];
    S.planks = [];
    for (var i = 0; i < ys.length; i++) S.planks.push({ y: ys[i] * H, th: Math.max(7, H * 0.016) });
    S.ks = k * (por ? 0.36 : 0.27);
    var nsl = por ? 4 : 6;
    S.slots = [];
    for (var p = 0; p < S.planks.length; p++)
      for (var q = 0; q < nsl; q++) {
        var fx = 0.08 + 0.84 * (q + 0.5) / nsl;
        /* 横長の画面の下の段は、ろくろの器にかくれる真ん中をあける */
        if (!por && p === 1 && fx > 0.3 && fx < 0.7) continue;
        S.slots.push({ x: W * fx, y: S.planks[p].y, p: p });
      }
    /* 水おけ */
    var bR = Math.max(56, Math.min(W, H) * 0.12);
    S.bucket = por ? { x: W * 0.16, y: H - bR * 0.75, r: bR } : { x: Math.max(bR * 0.95, W * 0.09), y: H - bR * 0.55, r: bR };
    /* 竹べらの置き場所（ドロ受けのふち右） */
    S.toolRest = { x: Math.min(cam.cx + R_HEAD * 0.82 * k, W - 200 * Math.max(0.75, Math.min(W, H) / 800)), y: Math.min(H - 30, cam.cy + R_HEAD * 0.75 * k * cam.sinT) };
  };

  /* ---------- 背景を作る ---------- */
  S.build = function (shelfPots) {
    S.layout();
    var W = V.W, H = V.H, dpr = V.dpr;
    var c = S.bg = S.bg && S.bg.width === Math.round(W * dpr) && S.bg.height === Math.round(H * dpr) ? S.bg : U.makeCanvas(W * dpr, H * dpr);
    var x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWall(x, W, H);
    drawShelf(x, W, H, shelfPots || []);
    drawWheel(x);
    drawBucket(x);
  };
  S.draw = function (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(S.bg, 0, 0); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); };

  function drawWall(x, W, H) {
    var cam = V.cam, k = cam.k;
    /* 腰板はドロ受けのうしろ（両わきだけ少し見える） */
    var wainY = cam.cy - Y_RIM * k * cam.cosT - R_PAN * k * cam.sinT + H * 0.07;
    S.wainY = wainY;
    var gr = x.createLinearGradient(0, 0, 0, wainY);
    gr.addColorStop(0, '#d9cdb9'); gr.addColorStop(0.6, '#cfc1aa'); gr.addColorStop(1, '#bfae95');
    x.fillStyle = gr; x.fillRect(0, 0, W, wainY + 1);
    /* 左（窓）は明るく、右は少し暗く */
    var gh = x.createLinearGradient(0, 0, W, 0);
    gh.addColorStop(0, 'rgba(255,244,222,0.28)'); gh.addColorStop(0.45, 'rgba(255,244,222,0)');
    gh.addColorStop(1, 'rgba(60,44,30,0.18)');
    x.fillStyle = gh; x.fillRect(0, 0, W, wainY + 1);
    /* むら */
    var r = U.rng(5);
    for (var i = 0; i < 26; i++) {
      var mx = r() * W, my = r() * wainY, mr = (0.08 + r() * 0.2) * W;
      var mg = x.createRadialGradient(mx, my, 0, mx, my, mr);
      var dark = r() < 0.5;
      mg.addColorStop(0, dark ? 'rgba(120,100,76,0.06)' : 'rgba(255,250,236,0.07)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = mg; x.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    var pat = x.createPattern(getNoise(), 'repeat');
    x.save(); x.globalAlpha = 0.5; x.globalCompositeOperation = 'multiply';
    x.fillStyle = pat; x.fillRect(0, 0, W, wainY + 1); x.restore();
    /* 腰板（たての板） */
    var gw = x.createLinearGradient(0, wainY, 0, H);
    gw.addColorStop(0, '#7a5a3e'); gw.addColorStop(1, '#4e3826');
    x.fillStyle = gw; x.fillRect(0, wainY, W, H - wainY);
    var bw = Math.max(36, W * 0.06);
    for (var b = 0; b * bw < W + bw; b++) {
      var bx = b * bw + (r() - 0.5) * 3;
      x.fillStyle = 'rgba(30,18,10,0.35)'; x.fillRect(bx, wainY, 1.5, H - wainY);
      x.fillStyle = 'rgba(255,220,180,0.06)'; x.fillRect(bx + 1.5, wainY, 1, H - wainY);
      for (var gl = 0; gl < 4; gl++) {
        x.strokeStyle = 'rgba(40,24,12,' + (0.06 + r() * 0.08).toFixed(3) + ')'; x.lineWidth = 0.8;
        var gx = bx + 5 + r() * (bw - 10);
        x.beginPath(); x.moveTo(gx, wainY); x.bezierCurveTo(gx + (r() - 0.5) * 8, wainY + (H - wainY) * 0.3, gx + (r() - 0.5) * 8, wainY + (H - wainY) * 0.7, gx + (r() - 0.5) * 6, H); x.stroke();
      }
    }
    /* 腰板の上の見切り */
    x.fillStyle = '#8c6a4a'; x.fillRect(0, wainY - 5, W, 7);
    x.fillStyle = 'rgba(255,230,200,0.25)'; x.fillRect(0, wainY - 5, W, 1.5);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, wainY + 2, W, 2);
  }

  /* ---------- 棚 ---------- */
  function drawShelf(x, W, H, pots) {
    var i;
    for (i = 0; i < S.planks.length; i++) {
      var p = S.planks[i], y = p.y, th = p.th;
      /* 壁に落ちる影 */
      var sg = x.createLinearGradient(0, y + th, 0, y + th + th * 2.2);
      sg.addColorStop(0, 'rgba(60,40,24,0.28)'); sg.addColorStop(1, 'rgba(60,40,24,0)');
      x.fillStyle = sg; x.fillRect(W * 0.02, y + th, W * 0.96, th * 2.2);
      /* 受け金具 */
      for (var b = 0; b < 3; b++) {
        var bx = W * (0.08 + 0.42 * b);
        x.fillStyle = '#3d3a37';
        x.beginPath(); x.moveTo(bx - 2, y + th); x.lineTo(bx + 2, y + th); x.lineTo(bx + 2, y + th + th * 2.6); x.lineTo(bx - 2, y + th + th * 2.6); x.fill();
        x.beginPath(); x.moveTo(bx + 2, y + th); x.lineTo(bx + th * 1.8, y + th); x.lineTo(bx + 2, y + th + th * 1.8); x.fill();
      }
      /* 板 */
      var pg = x.createLinearGradient(0, y - 2, 0, y + th);
      pg.addColorStop(0, '#d6b68e'); pg.addColorStop(0.18, '#b48a5e'); pg.addColorStop(1, '#8a6440');
      x.fillStyle = pg; x.fillRect(W * 0.02, y - 2, W * 0.96, th + 2);
      var r = U.rng(31 + i);
      for (var gl = 0; gl < 7; gl++) {
        x.strokeStyle = 'rgba(70,40,20,' + (0.1 + r() * 0.12).toFixed(3) + ')'; x.lineWidth = 0.7;
        var gy = y + 1 + r() * (th - 2);
        x.beginPath(); x.moveTo(W * 0.02, gy);
        for (var s = 1; s <= 8; s++) x.lineTo(W * (0.02 + 0.96 * s / 8), gy + (r() - 0.5) * 1.6);
        x.stroke();
      }
      x.fillStyle = 'rgba(40,24,12,0.5)'; x.fillRect(W * 0.02, y + th - 1, W * 0.96, 1);
      x.fillStyle = 'rgba(40,24,12,0.35)'; x.fillRect(W * 0.02, y - 2, 1.5, th + 2); x.fillRect(W * 0.98 - 1.5, y - 2, 1.5, th + 2);
    }
    var off = Math.max(0, pots.length - S.slots.length);
    for (i = off; i < pots.length; i++) drawShelfPot(x, pots[i], S.slots[i - off]);
  }

  /* 棚の器（乾いた色）。sprite は一度だけ作る */
  function drawShelfPot(x, pd, slot) {
    if (!pd) return;
    var sp = S.potSprite(pd);
    if (!sp) return;
    var w = sp.w, h = sp.h;
    /* 壁に落ちる影（左の窓の光 → 右うしろへ） */
    x.save();
    x.globalAlpha = 0.18;
    x.drawImage(sp.shadow, slot.x - sp.ax + w * 0.06, slot.y - sp.ay - 1, w, h);
    x.restore();
    x.drawImage(sp.c, slot.x - sp.ax, slot.y - sp.ay, w, h);
  }

  /* 器のデータ → 小さな絵 */
  S.potSprite = function (pd) {
    var ks = S.ks, dpr = V.dpr;
    if (pd._sp && pd._sp.ks === ks && pd._sp.dpr === dpr) return pd._sp;
    var G = RK.potData.toGeo(pd);
    var maxR = 0; for (var i = 0; i < G.n; i++) maxR = Math.max(maxR, G.ro[i]);
    var T = S.shelfT, sinT = Math.sin(T), cosT = Math.cos(T);
    var w = (maxR * 2 + 0.8) * ks, h = (G.H * cosT + maxR * sinT * 2 + 0.8) * ks;
    var c = U.makeCanvas(w * dpr, h * dpr), x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cam = { cx: w / 2, cy: h - (maxR * sinT + 0.4) * ks, k: ks, sinT: sinT, cosT: cosT };
    RK.potDraw.drawPot(x, cam, G, { clay: RK.potData.detailsOf(pd), omega: 0 });
    /* 影の形（同じ形を暗く） */
    var sh = U.makeCanvas(w * dpr, h * dpr), sx = sh.getContext('2d');
    sx.drawImage(c, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = 'rgb(50,34,22)'; sx.fillRect(0, 0, sh.width, sh.height);
    pd._sp = { c: c, shadow: sh, w: w, h: h, ax: w / 2, ay: cam.cy, ks: ks, dpr: dpr };
    return pd._sp;
  };

  /* ---------- ろくろ（ドロ受けと回る台） ---------- */
  function ell(x, cam, y, r) { x.ellipse(cam.cx, cam.cy - y * cam.k * cam.cosT, Math.max(0, r * cam.k), Math.max(0, r * cam.k * cam.sinT), 0, 0, TAU); }
  function drawWheel(x) {
    var cam = V.cam, k = cam.k, cx = cam.cx, cy = cam.cy, sinT = cam.sinT, cosT = cam.cosT;
    var W = V.W, H = V.H;
    function Y(y) { return cy - y * k * cosT; }
    /* 床に落ちる影 */
    x.save(); x.translate(cx, Y(Y_RIM) + R_PAN * k * sinT * 0.3); x.scale(1, sinT * 1.4);
    var sg = x.createRadialGradient(0, 0, R_PAN * k * 0.7, 0, 0, R_PAN * k * 1.25);
    sg.addColorStop(0, 'rgba(20,12,6,0.45)'); sg.addColorStop(1, 'rgba(20,12,6,0)');
    x.fillStyle = sg; x.beginPath(); x.arc(0, 0, R_PAN * k * 1.25, 0, TAU); x.fill(); x.restore();
    /* ドロ受けの外側（手前の壁） */
    var rimY = Y(Y_RIM), botY = Y(-14);
    var gw = x.createLinearGradient(cx - R_PAN * k, 0, cx + R_PAN * k, 0);
    gw.addColorStop(0, '#9c958a'); gw.addColorStop(0.22, '#d9d3c6'); gw.addColorStop(0.45, '#e6e0d3');
    gw.addColorStop(0.8, '#b9b2a5'); gw.addColorStop(1, '#8a8378');
    x.fillStyle = gw;
    x.beginPath();
    x.ellipse(cx, rimY, R_PAN * k, R_PAN * k * sinT, 0, 0, PI, false);
    x.ellipse(cx, botY, R_PAN * 0.93 * k, R_PAN * 0.93 * k * sinT, 0, PI, 0, true);
    x.closePath(); x.fill();
    /* 下にいくほど暗く（台の影） */
    var gd = x.createLinearGradient(0, rimY, 0, Math.min(H, botY + R_PAN * k * sinT));
    gd.addColorStop(0, 'rgba(40,30,20,0)'); gd.addColorStop(1, 'rgba(40,30,20,0.45)');
    x.fillStyle = gd;
    x.beginPath();
    x.ellipse(cx, rimY, R_PAN * k, R_PAN * k * sinT, 0, 0, PI, false);
    x.ellipse(cx, botY, R_PAN * 0.93 * k, R_PAN * 0.93 * k * sinT, 0, PI, 0, true);
    x.closePath(); x.fill();
    /* はねた泥のあと（外側） */
    var r = U.rng(91);
    for (var i = 0; i < 40; i++) {
      var a = PI * (0.08 + r() * 0.84), rr = R_PAN * k, px = cx + Math.cos(a) * rr, py = rimY + Math.sin(a) * rr * sinT + 4 + r() * r() * (botY - rimY) * 0.6;
      x.fillStyle = 'rgba(120,86,60,' + (0.12 + r() * 0.2).toFixed(3) + ')';
      x.beginPath(); x.ellipse(px, py, 1 + r() * 2.5, 1 + r() * 4, 0, 0, TAU); x.fill();
    }
    /* ドロ受けの内側 */
    x.save();
    x.beginPath(); ell(x, cam, Y_RIM, R_PANIN); x.clip();
    var gi = x.createLinearGradient(0, Y(Y_RIM) - R_PANIN * k * sinT, 0, Y(Y_RIM) + R_PANIN * k * sinT);
    gi.addColorStop(0, '#b6ad9e'); gi.addColorStop(0.5, '#9a8f7f'); gi.addColorStop(1, '#6f6558');
    x.fillStyle = gi; x.fillRect(cx - R_PANIN * k, Y(Y_RIM) - R_PANIN * k * sinT, R_PANIN * k * 2, R_PANIN * k * sinT * 2);
    /* 底（どべがたまっている） */
    var gb = x.createRadialGradient(cx, Y(Y_BASIN), R_BASIN * k * 0.5, cx, Y(Y_BASIN), R_BASIN * k);
    gb.addColorStop(0, '#6f5a48'); gb.addColorStop(1, '#85715f');
    x.fillStyle = gb; x.save(); x.translate(cx, Y(Y_BASIN)); x.scale(1, sinT); x.beginPath(); x.arc(0, 0, R_BASIN * k, 0, TAU); x.restore(); x.fill();
    /* 奥の壁にとびちったどべ */
    for (i = 0; i < 70; i++) {
      var aa = PI * (1.05 + r() * 0.9), rad = R_PANIN * (0.86 + r() * 0.13), yy = Y_BASIN + r() * (Y_RIM - Y_BASIN);
      var ex = cx + Math.cos(aa) * rad * k, ey = Y(yy) + Math.sin(aa) * rad * k * sinT;
      x.fillStyle = 'rgba(96,70,50,' + (0.15 + r() * 0.3).toFixed(3) + ')';
      x.beginPath(); x.ellipse(ex, ey, 1 + r() * 3, 0.8 + r() * 2, aa + PI / 2, 0, TAU); x.fill();
    }
    x.restore();
    /* ふち（まるいへり） */
    x.beginPath(); ell(x, cam, Y_RIM, R_PAN); x.moveTo(cx + R_PANIN * k, Y(Y_RIM)); ell(x, cam, Y_RIM, R_PANIN);
    var gr2 = x.createLinearGradient(0, Y(Y_RIM) - R_PAN * k * sinT, 0, Y(Y_RIM) + R_PAN * k * sinT);
    gr2.addColorStop(0, '#cfc8ba'); gr2.addColorStop(0.5, '#ebe6da'); gr2.addColorStop(1, '#f4f0e6');
    x.fillStyle = gr2; x.fill('evenodd');
    x.strokeStyle = 'rgba(255,255,250,0.55)'; x.lineWidth = 1.2;
    x.beginPath(); x.ellipse(cx, Y(Y_RIM), (R_PAN - 0.5) * k, (R_PAN - 0.5) * k * sinT, 0, PI * 0.1, PI * 0.9); x.stroke();
    /* 台の軸の影 */
    x.save(); x.translate(cx, Y(Y_BASIN)); x.scale(1, sinT);
    var sh = x.createRadialGradient(0, 0, R_HEAD * k * 0.6, 0, 0, R_HEAD * k * 1.2);
    sh.addColorStop(0, 'rgba(30,20,12,0.5)'); sh.addColorStop(1, 'rgba(30,20,12,0)');
    x.fillStyle = sh; x.beginPath(); x.arc(0, 0, R_HEAD * k * 1.2, 0, TAU); x.fill(); x.restore();
    /* 回る台（アルミ）：手前の側面 */
    var hy0 = Y(0), hy1 = Y(-1.7);
    var gs = x.createLinearGradient(cx - R_HEAD * k, 0, cx + R_HEAD * k, 0);
    gs.addColorStop(0, '#55585c'); gs.addColorStop(0.25, '#a9adb1'); gs.addColorStop(0.42, '#d5d8da'); gs.addColorStop(0.7, '#8e9296'); gs.addColorStop(1, '#4a4d50');
    x.fillStyle = gs;
    x.beginPath(); x.ellipse(cx, hy0, R_HEAD * k, R_HEAD * k * sinT, 0, 0, PI, false); x.ellipse(cx, hy1, R_HEAD * k, R_HEAD * k * sinT, 0, PI, 0, true); x.closePath(); x.fill();
    /* 上の面 */
    x.save(); x.translate(cx, hy0); x.scale(1, sinT);
    var gt = x.createRadialGradient(-R_HEAD * k * 0.3, -R_HEAD * k * 0.4, 0, 0, 0, R_HEAD * k);
    gt.addColorStop(0, '#c9ccce'); gt.addColorStop(0.7, '#a6aaae'); gt.addColorStop(1, '#8d9195');
    x.fillStyle = gt; x.beginPath(); x.arc(0, 0, R_HEAD * k, 0, TAU); x.fill();
    /* 同心円のけずり目 */
    for (i = 1; i < 60; i++) {
      var rr2 = R_HEAD * k * i / 60;
      x.strokeStyle = (i % 2 ? 'rgba(255,255,255,' : 'rgba(40,44,48,') + (0.04 + 0.05 * r()).toFixed(3) + ')';
      x.lineWidth = 0.7 / sinT * 0.5;
      x.beginPath(); x.arc(0, 0, rr2, 0, TAU); x.stroke();
    }
    /* 削り目に光が筋になって映る（窓のほう） */
    var ang = Math.atan2(-0.6, -0.8);
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var a0 = ang + (sgn < 0 ? 0 : PI);
      var gw2 = x.createRadialGradient(0, 0, 0, 0, 0, R_HEAD * k);
      gw2.addColorStop(0, 'rgba(255,255,255,0)'); gw2.addColorStop(0.5, 'rgba(255,255,255,' + (sgn < 0 ? 0.28 : 0.12) + ')'); gw2.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gw2;
      x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R_HEAD * k, a0 - 0.1, a0 + 0.1); x.closePath(); x.fill();
    }
    /* しみついたどべの輪 */
    for (i = 0; i < 5; i++) {
      var rr3 = R_HEAD * k * (0.45 + r() * 0.5);
      x.strokeStyle = 'rgba(110,84,62,' + (0.05 + r() * 0.08).toFixed(3) + ')'; x.lineWidth = 2 + r() * 6;
      x.beginPath(); x.arc(0, 0, rr3, 0, TAU); x.stroke();
    }
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1;
    x.beginPath(); x.ellipse(cx, hy0, R_HEAD * k - 0.5, (R_HEAD * k - 0.5) * sinT, 0, PI * 0.05, PI * 0.95); x.stroke();
    S.headY = hy0;
  }

  /* ---------- 水おけ ---------- */
  function drawBucket(x) {
    var b = S.bucket, r = b.r, ry = r * 0.42;
    var top = b.y - r * 0.55, bot = b.y + r * 0.75;
    /* 影 */
    x.save(); x.translate(b.x + r * 0.2, bot + 2); x.scale(1, 0.35);
    var sg = x.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.4);
    sg.addColorStop(0, 'rgba(10,6,2,0.55)'); sg.addColorStop(1, 'rgba(10,6,2,0)');
    x.fillStyle = sg; x.beginPath(); x.arc(0, 0, r * 1.4, 0, TAU); x.fill(); x.restore();
    /* 胴（ブリキ） */
    var gs = x.createLinearGradient(b.x - r, 0, b.x + r, 0);
    gs.addColorStop(0, '#7d858a'); gs.addColorStop(0.25, '#cfd5d8'); gs.addColorStop(0.4, '#eef2f3'); gs.addColorStop(0.7, '#9aa2a7'); gs.addColorStop(1, '#5c6468');
    x.fillStyle = gs;
    x.beginPath(); x.ellipse(b.x, top, r, ry, 0, 0, PI, false); x.lineTo(b.x - r * 0.88, bot);
    x.ellipse(b.x, bot, r * 0.88, ry * 0.88, 0, PI, 0, true); x.closePath(); x.fill();
    /* 胴のたが */
    for (var i = 0; i < 2; i++) {
      var yy = top + (bot - top) * (0.3 + i * 0.4), rr = r * (1 - 0.12 * (0.3 + i * 0.4));
      x.strokeStyle = 'rgba(60,66,70,0.45)'; x.lineWidth = 2;
      x.beginPath(); x.ellipse(b.x, yy, rr, ry * rr / r, 0, 0.1, PI - 0.1); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1;
      x.beginPath(); x.ellipse(b.x, yy - 2, rr, ry * rr / r, 0, 0.3, PI * 0.6); x.stroke();
    }
    /* 中の水（どべで少しにごる） */
    x.fillStyle = '#4a4036';
    x.beginPath(); x.ellipse(b.x, top, r * 0.94, ry * 0.94, 0, 0, TAU); x.fill();
    var gw = x.createLinearGradient(0, top - ry, 0, top + ry);
    gw.addColorStop(0, 'rgba(150,132,112,0.85)'); gw.addColorStop(1, 'rgba(100,84,68,0.85)');
    x.fillStyle = gw;
    x.beginPath(); x.ellipse(b.x, top + ry * 0.12, r * 0.9, ry * 0.8, 0, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,250,236,0.3)';
    x.beginPath(); x.ellipse(b.x - r * 0.3, top - ry * 0.1, r * 0.35, ry * 0.16, -0.1, 0, TAU); x.fill();
    /* ふち */
    x.strokeStyle = '#d9dee0'; x.lineWidth = Math.max(2.5, r * 0.05);
    x.beginPath(); x.ellipse(b.x, top, r, ry, 0, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(70,76,80,0.6)'; x.lineWidth = 1;
    x.beginPath(); x.ellipse(b.x, top + 1.5, r * 0.97, ry * 0.97, 0, PI, TAU); x.stroke();
    b.top = top; b.ry = ry;
  }

  /* ---------- 窓の光（時間がたつと動く） ---------- */
  var motes = [];
  S.drawLight = function (ctx, t, shift, warm) {
    var W = V.W, H = V.H, wy = S.wainY || H * 0.4;
    var x0 = W * (0.02 + shift * 0.55), w = W * 0.26, sk = W * 0.1;
    var a = 0.16 + 0.06 * warm;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var gr = ctx.createLinearGradient(x0, 0, x0 + w + sk, 0);
    var col = warm > 0.5 ? '255,214,160' : '255,236,200';
    gr.addColorStop(0, 'rgba(' + col + ',0)'); gr.addColorStop(0.2, 'rgba(' + col + ',' + a.toFixed(3) + ')');
    gr.addColorStop(0.75, 'rgba(' + col + ',' + (a * 0.8).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + w, 0); ctx.lineTo(x0 + w + sk, wy); ctx.lineTo(x0 + sk, wy); ctx.closePath(); ctx.fill();
    /* ほこりがきらきら */
    if (!motes.length) for (var i = 0; i < 26; i++) motes.push({ x: Math.random(), y: Math.random(), p: Math.random() * TAU, s: 0.4 + Math.random() });
    for (var j = 0; j < motes.length; j++) {
      var m = motes[j];
      var my = ((m.y + t * 0.006 * m.s) % 1) * wy, mxr = (m.x + 0.05 * Math.sin(t * 0.2 + m.p));
      var mx = x0 + sk * (my / wy) + w * U.sat(mxr);
      var al = (0.25 + 0.25 * Math.sin(t * 1.3 + m.p)) * a * 3;
      ctx.fillStyle = 'rgba(255,246,220,' + U.clamp(al, 0, 0.6).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(mx, my, 0.8 + m.s * 0.7, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };

  S.Y_RIM = Y_RIM; S.R_PAN = R_PAN; S.Y_BASIN = Y_BASIN;
})(window);
