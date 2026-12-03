/* はなび — 案5「ほしのこ」と、川・町・ちょうちん
   ・花あかり：打ち上げるたび、その花の色の小さな花の光が川に浮かぶ（最大12・保存）
   ・ほしのこ：花あかりがたまると、ひとつがふくらんで生まれる光の子（最大5・保存）。
     好きな色の花を見せると育ち（4段階）、見せた色が体にまざる。さわるとくすぐったそうに転がる。
     閉じているあいだは眠って育つ。20分ほど遊ぶと、あくびをして眠る（花火は止まらない）
   ・おねがい：ほしのこや対岸の人のふきだしに、文字のない絵。その花火を上げると町が育つ
   ・対岸の町：打ち上げた数・かなえたおねがい・遊んだ日数で、家→屋台→人→やぐら→屋形船→橋→飾り
   ・ちょうちん：見た花火の種類だけ筒の木枠に灯る。ぜんぶ灯ると金の玉
   ・ほたる：土手の花が30本をこえると舞いはじめる */
(function () {
  'use strict';
  var HB = window.HB, C = HB.COL, TAU = HB.TAU, css = HB.css, mix = HB.mix, clamp = HB.clamp, rand = HB.rand;
  var SH = HB.shells, FW = HB.fw, AU = HB.audio, SV = HB.save, CR = HB.craft;
  var TW = HB.town = {};
  var S = SV.S;
  var L = null;

  var STAGE_PTS = [0, 5, 20, 40, 65, 95, 130, 170], STAGE_DAYS = [0, 1, 2, 3, 5, 8, 12, 16];
  var LIGHT_MAX = 12, KIDS_MAX = 5, JOY_NEED = [3, 5, 8];
  var FLC = [[255, 120, 180], [255, 226, 96], [110, 220, 255], [255, 96, 80], [100, 230, 130], [190, 130, 255], [255, 200, 110]];
  TW.FLC = FLC;

  /* ---------------- 町の段階 ---------------- */
  function stageNow() {
    var k = 0;
    for (var i = 1; i < STAGE_PTS.length; i++) if (S.town >= STAGE_PTS[i] && S.days >= STAGE_DAYS[i]) k = i;
    return k;
  }
  TW.stage = stageNow;
  var band = null, bandPrev = null, bandStage = -1, bandY0 = 0, bandH = 0, bandFade = 1, welcome = 0;

  function house(g, x, w, h, rnd, base, lit) {
    g.fillStyle = '#04060f';
    g.fillRect(x, base - h, w, h);
    g.beginPath(); g.moveTo(x - 2 * L.U, base - h); g.lineTo(x + w / 2, base - h - h * 0.45); g.lineTo(x + w + 2 * L.U, base - h); g.closePath(); g.fill();
    var nw = Math.max(1, Math.floor(w / (5 * L.U)));
    for (var i = 0; i < nw; i++) {
      if (rnd() < 0.3) continue;
      var wx = x + (i + 0.5) * w / nw - 1.3 * L.U, wy = base - h * 0.62;
      var gl = g.createRadialGradient(wx + 1.3 * L.U, wy + 1.5 * L.U, 0, wx + 1.3 * L.U, wy + 1.5 * L.U, 6 * L.U);
      gl.addColorStop(0, 'rgba(255,200,120,0.35)'); gl.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = gl; g.fillRect(wx - 6 * L.U, wy - 6 * L.U, 14 * L.U, 14 * L.U);
      g.fillStyle = rnd() < 0.7 ? '#ffd690' : '#ffeeb8';
      g.fillRect(wx, wy, 2.6 * L.U, 3 * L.U);
    }
  }
  function lanternDot(g, x, y, r, col, a) {
    var gl = g.createRadialGradient(x, y, 0, x, y, r * 4);
    gl.addColorStop(0, css(col, 0.45 * a)); gl.addColorStop(1, css(col, 0));
    g.fillStyle = gl; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    g.fillStyle = css(mix(col, C.WHITE, 0.35), a);
    g.beginPath(); g.ellipse(x, y, r, r * 1.25, 0, 0, TAU); g.fill();
  }
  function buildBand(st) {
    var W = L.W, U = L.U, S0 = L.S, hz = L.horizon;
    bandY0 = Math.floor(hz - 64 * U); bandH = Math.ceil(84 * U);
    var c = HB.canvas(W * S0, bandH * S0), g = c.getContext('2d');
    g.scale(S0, S0); g.translate(0, -bandY0);
    var rnd = HB.rng(4401), i, x;
    var base = hz - 1;
    if (st >= 1) {
      /* 家の明かり */
      for (i = 0; i < 16; i++) {
        x = (0.03 + i / 16 * 0.94 + (rnd() - 0.5) * 0.03) * W;
        var w = (10 + rnd() * 12) * U, h = (7 + rnd() * 9) * U;
        if (st >= 4 && Math.abs(x - W * 0.62) < 30 * U) continue;
        house(g, x, w, h, rnd, base, true);
      }
    }
    if (st >= 2) {
      /* 屋台の列（しまもようの屋根と、ちょうちん） */
      var stripes = [[255, 110, 140], [255, 160, 80], [120, 200, 255], [255, 220, 110]];
      for (i = 0; i < 7; i++) {
        x = W * 0.26 + i * 17 * U;
        g.fillStyle = '#05070f'; g.fillRect(x, base - 8 * U, 14 * U, 8 * U);
        var sc = stripes[i % stripes.length];
        for (var k = 0; k < 4; k++) { g.fillStyle = k % 2 ? 'rgb(240,236,226)' : css(sc); g.fillRect(x - U + k * 4 * U, base - 11 * U, 4 * U, 3.2 * U); }
        lanternDot(g, x + 7 * U, base - 6 * U, 1.6 * U, [255, 170, 90], 1);
      }
    }
    if (st >= 4) {
      /* やぐらと、そこから張ったちょうちんのひも */
      var yx = W * 0.62, top = base - 40 * U;
      g.strokeStyle = '#06080f'; g.lineWidth = 2 * U;
      g.beginPath(); g.moveTo(yx - 12 * U, base); g.lineTo(yx - 7 * U, top); g.moveTo(yx + 12 * U, base); g.lineTo(yx + 7 * U, top);
      g.moveTo(yx - 10 * U, base - 14 * U); g.lineTo(yx + 10 * U, base - 14 * U); g.moveTo(yx - 8.5 * U, base - 27 * U); g.lineTo(yx + 8.5 * U, base - 27 * U); g.stroke();
      g.fillStyle = '#06080f'; g.fillRect(yx - 11 * U, top - 3 * U, 22 * U, 4 * U);
      g.beginPath(); g.moveTo(yx - 13 * U, top - 3 * U); g.lineTo(yx, top - 10 * U); g.lineTo(yx + 13 * U, top - 3 * U); g.fill();
      for (var side = -1; side <= 1; side += 2) {
        for (i = 1; i <= 9; i++) {
          var u = i / 10, lx = yx + side * u * 90 * U, ly = top + u * 34 * U - Math.sin(u * Math.PI) * 8 * U;
          lanternDot(g, lx, ly, 1.3 * U, i % 2 ? [255, 120, 110] : [255, 210, 120], 0.95);
        }
      }
    }
    if (st >= 6) {
      /* 橋（アーチに明かりがならぶ） */
      var bx0 = W * 0.75, bx1 = W * 0.97, bh = 16 * U;
      g.strokeStyle = '#05070e'; g.lineWidth = 3 * U;
      g.beginPath();
      for (i = 0; i <= 30; i++) { var q = i / 30, bxx = bx0 + (bx1 - bx0) * q, byy = base - Math.sin(q * Math.PI) * bh; if (i) g.lineTo(bxx, byy); else g.moveTo(bxx, byy); }
      g.stroke();
      for (i = 0; i <= 30; i += 3) { var q2 = i / 30, px = bx0 + (bx1 - bx0) * q2, py = base - Math.sin(q2 * Math.PI) * bh; g.fillRect(px - 0.6 * U, py, 1.2 * U, base - py); lanternDot(g, px, py - 2.5 * U, 1.1 * U, [255, 230, 160], 1); }
      /* 水にうつる橋の明かり */
      for (i = 0; i <= 30; i += 3) {
        var q3 = i / 30, rx = bx0 + (bx1 - bx0) * q3, ry = base + 4 * U + Math.sin(q3 * Math.PI) * bh * 0.6;
        g.fillStyle = 'rgba(255,220,150,0.25)'; g.fillRect(rx - 1.2 * U, ry, 2.4 * U, 6 * U);
      }
    }
    if (st >= 7) {
      /* 町じゅうの飾り（色とりどりのちょうちんのひも） */
      var cols = [[255, 120, 170], [255, 220, 100], [120, 220, 255], [140, 240, 150], [200, 140, 255]];
      for (var s2 = 0; s2 < 4; s2++) {
        var gx0 = W * (0.04 + s2 * 0.18), gx1 = gx0 + W * 0.15;
        for (i = 0; i <= 10; i++) {
          var u2 = i / 10, gx = gx0 + (gx1 - gx0) * u2, gy = base - 22 * U + Math.sin(u2 * Math.PI) * 7 * U;
          lanternDot(g, gx, gy, 1.1 * U, cols[(i + s2) % cols.length], 1);
        }
      }
    }
    return c;
  }
  function refreshBand(animate) {
    var st = stageNow();
    if (st === bandStage && band) return false;
    var up = st > bandStage && bandStage >= 0;
    HB.free(bandPrev);
    bandPrev = animate && band ? band : null;
    if (!animate) HB.free(band);
    band = buildBand(st); bandStage = st; bandFade = animate ? 0 : 1;
    return up;
  }

  /* ---------------- 人かげ・屋形船（動く） ---------------- */
  var crowd = [], boats = [];
  function buildCrowd() {
    crowd = [];
    var rnd = HB.rng(777);
    for (var i = 0; i < 26; i++) crowd.push({ x: (0.05 + rnd() * 0.9) * L.W, s: 0.8 + rnd() * 0.5, ph: rnd() * TAU, fan: rnd() < 0.6, fc: FLC[(rnd() * 6) | 0], kid: rnd() < 0.3 });
    boats = [{ x: L.W * 0.2, v: 5, d: 0.35 }, { x: L.W * 0.7, v: -3.5, d: 0.6 }];
  }
  function drawPerson(ctx, x, base, s, wave, fc, kid) {
    var U = L.U * s * (kid ? 0.7 : 1);
    ctx.fillStyle = '#03040a';
    ctx.beginPath(); ctx.arc(x, base - 9.5 * U, 2.1 * U, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 2.6 * U, base); ctx.lineTo(x - 2 * U, base - 7.5 * U); ctx.lineTo(x + 2 * U, base - 7.5 * U); ctx.lineTo(x + 2.6 * U, base); ctx.fill();
    if (fc) {
      var ax = x + 3.5 * U, ay = base - 8 * U - wave * 3 * U;
      ctx.strokeStyle = '#03040a'; ctx.lineWidth = 1 * U;
      ctx.beginPath(); ctx.moveTo(x + 1.5 * U, base - 6.5 * U); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.fillStyle = css(fc, 0.85);
      ctx.beginPath(); ctx.ellipse(ax + 0.5 * U, ay - 1.6 * U, 1.8 * U, 1.6 * U, wave * 0.6, 0, TAU); ctx.fill();
    }
  }

  /* ---------------- 花あかり ---------------- */
  var lights = [];
  function laneY(d) { var top = L.horizon + (L.bankTop - L.horizon) * 0.3, bot = L.bankTop - 22 * L.U; return top + (bot - top) * d; }
  function syncLights() {
    lights = [];
    var rnd = HB.rng(31);
    for (var i = 0; i < S.lights.length; i++) lights.push({ f: S.lights[i], x: rnd() * L.W, d: rnd(), v: (2 + rnd() * 4) * L.U, ph: rnd() * TAU, born: 1 });
  }
  TW.addLight = function (fam, x) {
    if (fam < 0 || fam > 6) fam = 6;
    S.lights.push(fam);
    if (S.lights.length > LIGHT_MAX) { S.lights.shift(); lights.shift(); }
    /* 筒のうしろに隠れないよう、筒の左どなりから流れはじめる */
    var x0 = L.tubes[0].x - L.tubes[0].w - 40 * L.U - Math.random() * 80 * L.U;
    lights.push({ f: fam, x: x0, d: 0.45 + Math.random() * 0.5, v: (2 + Math.random() * 4) * L.U, ph: Math.random() * TAU, born: 0 });
    S.lightTotal++;
    SV.dirty();
  };
  function lightPos(l, time) { return { x: l.x, y: laneY(l.d) + Math.sin(time * 1.2 + l.ph) * 1.2 * L.U, s: 1.0 + 0.8 * l.d }; }
  function drawFlowerLight(ctx, x, y, s, col, a, time, ph) {
    var U = L.U * s, k;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * 0.7;
    var gr = 14 * U;
    ctx.drawImage(CR.glow(col), x - gr, y - gr * 0.6, gr * 2, gr * 1.2);
    /* 水にうつる光 */
    ctx.globalAlpha = a * 0.35;
    ctx.drawImage(CR.glow(col), x - 4 * U, y + 2 * U, 8 * U, 16 * U);
    ctx.globalAlpha = a;
    ctx.fillStyle = css(mix(col, C.WHITE, 0.35));
    for (k = 0; k < 5; k++) {
      var an = ph + k / 5 * TAU;
      ctx.beginPath(); ctx.ellipse(x + Math.cos(an) * 2.4 * U, y + Math.sin(an) * 1.0 * U, 2.2 * U, 1.1 * U, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,250,220,' + (0.9 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(x, y - 0.3 * U, 1.3 * U, 0.8 * U, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------------- ほしのこ ---------------- */
  var kids = [], hatching = null, hearts = [], sleepy = false, sleepT = 0;
  function kidR(st) { return [5, 8.5, 10.5, 12][st] * L.U * 1.15; }
  function bandY() { return { top: L.bankTop - 64 * L.U, bot: L.bankTop - 34 * L.U }; }
  function syncKids() {
    kids = [];
    for (var i = 0; i < S.kids.length; i++) kids.push(newKidRT(S.kids[i], i));
  }
  function newKidRT(k, i) {
    var b = bandY();
    return { k: k, x: (k.x || (0.15 + 0.17 * i)) * L.W, y: b.top + (b.bot - b.top) * (0.3 + 0.15 * (i % 3)), vx: (Math.random() < 0.5 ? -1 : 1) * 8 * L.U, ph: Math.random() * TAU, hop: 0, roll: 0, look: 0, yawn: 0, sleep: false, wake: 0, grow: 0, blink: rand(1, 4) };
  }
  function kidCol(k) { return [k.c[0] & ~7, k.c[1] & ~7, k.c[2] & ~7]; }
  TW.kidCount = function () { return S.kids.length; };
  function hatchCheck() {
    if (hatching || S.kids.length >= KIDS_MAX || S.lightTotal < S.nextHatch || !lights.length) return;
    var t = SV.today();
    if (S.hatchDay === t) return;
    var best = 0, bd = 1e9;
    for (var i = 0; i < lights.length; i++) { var d = Math.abs(lights[i].x - L.W * 0.35); if (d < bd) { bd = d; best = i; } }
    var l = lights[best];
    lights.splice(best, 1); S.lights.splice(best, 1);
    S.hatchDay = t; S.nextHatch = S.lightTotal + 12;
    hatching = { t: 0, x: l.x, y: laneY(l.d), f: l.f };
    AU.shimmer();
    SV.dirty();
  }
  function finishHatch() {
    var h = hatching, f = h.f < 6 ? h.f : 1;
    var k = { fav: f, c: FLC[f].slice(), st: 0, joy: 0, x: clamp(h.x / L.W, 0.05, 0.95), pg: -1, born: SV.today() };
    S.kids.push(k);
    var rt = newKidRT(k, S.kids.length - 1);
    rt.x = h.x; rt.hop = 1; rt.grow = 1;
    kids.push(rt);
    for (var i = 0; i < 6; i++) hearts.push({ x: h.x, y: h.y - 10 * L.U, vx: rand(-20, 20) * L.U, vy: -rand(30, 60) * L.U, t: 0, c: FLC[f] });
    AU.chirp('happy');
    hatching = null;
    SV.dirty();
    if (TW.onHatch) TW.onHatch(k);
  }
  /* 育つ（遊んで1日1段＋眠って1日1段）。2段目と3段目でおみやげ */
  function growKid(rt, why) {
    var k = rt.k;
    if (k.st >= 3) return;
    k.st++; k.joy = 0; rt.grow = 1; rt.hop = 1;
    if (why === 'play') k.pg = SV.today();
    for (var i = 0; i < 8; i++) hearts.push({ x: rt.x, y: rt.y, vx: rand(-30, 30) * L.U, vy: -rand(30, 70) * L.U, t: 0, c: kidCol(k) });
    AU.chirp('happy');
    if (k.st >= 2 && TW.onGift) TW.onGift(rt.x, rt.y, k);
    SV.dirty();
  }
  TW.newDay = function () {
    for (var i = 0; i < kids.length; i++) if (kids[i].k.st < 3) { growKid(kids[i], 'sleep'); kids[i].hop = 0; }
  };
  /* 花が咲いた：みんな見上げて跳ねる。好きな色ならおおよろこび */
  TW.onBloom = function (sh, info) {
    var x = sh.bx, fams = info.fams;
    for (var i = 0; i < kids.length; i++) {
      var rt = kids[i], k = rt.k;
      rt.look = 3;
      if (rt.sleep) continue;
      rt.hop = Math.max(rt.hop, 0.6);
      /* 見せた花の色が、体に少しずつまざる */
      var near = Math.abs(rt.x - x) < L.W * 0.45;
      var mc = info.mainCol, mk = near ? 0.06 : 0.03;
      k.c = [k.c[0] + (mc[0] - k.c[0]) * mk, k.c[1] + (mc[1] - k.c[1]) * mk, k.c[2] + (mc[2] - k.c[2]) * mk];
      if (fams & (1 << k.fav)) {
        rt.hop = 1;
        for (var j = 0; j < 3; j++) hearts.push({ x: rt.x, y: rt.y - kidR(k.st), vx: rand(-20, 20) * L.U, vy: -rand(30, 60) * L.U, t: 0, c: FLC[k.fav] });
        if (k.st < 3) {
          k.joy += near ? 2 : 1;
          if (k.joy >= JOY_NEED[k.st]) {
            if (k.pg !== SV.today()) growKid(rt, 'play');
            else k.joy = JOY_NEED[k.st];
          }
        }
        AU.chirp('giggle');
      }
    }
    SV.dirty();
  };
  /* さわる → くすぐったそうに転がる */
  TW.hit = function (x, y) {
    for (var i = 0; i < kids.length; i++) {
      var rt = kids[i], r = kidR(rt.k.st);
      if (Math.hypot(x - rt.x, y - rt.y) < Math.max(r * 2.4, 34 * L.U, 26)) {
        rt.roll = 1; rt.hop = 0.8;
        if (rt.sleep) rt.wake = 5;
        for (var j = 0; j < 4; j++) hearts.push({ x: rt.x, y: rt.y - r, vx: rand(-25, 25) * L.U, vy: -rand(30, 60) * L.U, t: 0, c: kidCol(rt.k) });
        AU.chirp('giggle');
        if (TW.onTickle) TW.onTickle(rt);
        return true;
      }
    }
    return false;
  };
  /* ひさしぶりに開いた：起きて跳ねる。町の明かりが灯る */
  TW.greet = function () {
    for (var i = 0; i < kids.length; i++) { kids[i].hop = 1; kids[i].wake = 2; }
    welcome = 2.5;
    if (kids.length) AU.chirp('wake');
  };
  /* 20分ほどで、あくびをして眠る */
  TW.yawn = function () {
    if (sleepy) return;
    sleepy = true; sleepT = 0;
    for (var i = 0; i < kids.length; i++) kids[i].yawnAt = 0.5 + i * 1.6;
  };
  TW.isSleepy = function () { return sleepy; };

  /* ---------------- おねがい ---------------- */
  var req = null, reqWait = 14, lastType = '';
  function avail() {
    var out = [], fams = CR.famsUnlocked();
    out.push({ type: 'col', a: HB.pick(fams) });
    if (fams.length >= 2) { var a = HB.pick(fams), b = a; while (b === a) b = HB.pick(fams); out.push({ type: 'pair', a: a, b: b }); }
    var shapes = ['heart', 'star', 'cat', 'smile', 'butterfly'].concat(S.shapes);
    out.push({ type: 'shape', a: HB.pick(shapes) });
    out.push({ type: 'gold' }, { type: 'big' }, { type: 'twin' }, { type: 'crown' }, { type: 'silver' });
    return out;
  }
  function makeReq() {
    var list = avail(), r = null;
    for (var tries = 0; tries < 8; tries++) { r = HB.pick(list); if (r.type !== lastType) break; }
    lastType = r.type;
    var awake = [];
    for (var i = 0; i < kids.length; i++) if (!kids[i].sleep) awake.push(i);
    if (awake.length && Math.random() < 0.6) { r.src = 'kid'; r.ki = HB.pick(awake); }
    else { r.src = 'town'; r.x = L.W * rand(0.15, 0.85); }
    r.t = 0; r.pop = 0;
    req = r;
    AU.chirp('hop');
  }
  function reqPos() {
    if (!req) return null;
    if (req.src === 'kid' && kids[req.ki]) { var rt = kids[req.ki]; return { x: rt.x, y: rt.y - kidR(rt.k.st) - 26 * L.U, sx: rt.x, sy: rt.y - kidR(rt.k.st) }; }
    return { x: req.x, y: L.horizon - 40 * L.U, sx: req.x, sy: L.horizon - 12 * L.U };
  }
  TW.request = function () { return req; };
  function fulfill() {
    var p = reqPos();
    S.town += 3; S.reqDone++;
    for (var i = 0; i < 10; i++) hearts.push({ x: p.x, y: p.y, vx: rand(-40, 40) * L.U, vy: -rand(30, 80) * L.U, t: 0, c: i % 2 ? [255, 140, 190] : [255, 220, 120] });
    for (i = 0; i < kids.length; i++) kids[i].hop = 1;
    AU.cheer();
    req = null; reqWait = rand(18, 35);
    SV.dirty();
    if (TW.onFulfill) TW.onFulfill();
  }
  /* 花が咲いたときに、おねがいどおりか見る */
  TW.checkBloom = function (sh, info) {
    if (!req || req.pop) return false;
    var rc = sh.def.recipe, ok = false, t = req.type;
    if (t === 'col') ok = !!(info.fams & (1 << req.a));
    else if (t === 'pair') ok = (rc && rc.c[0] === req.a && rc.c[1] === req.b) || ((info.fams & (1 << req.a)) && (info.fams & (1 << req.b)));
    else if (t === 'shape') ok = info.shape === req.a;
    else if (t === 'gold') ok = info.gold;
    else if (t === 'big') ok = info.big;
    else if (t === 'twin') ok = sh.meta.kind === 'split';
    else if (t === 'crown') ok = sh.pit;
    else if (t === 'silver') ok = info.silver;
    if (ok) fulfill();
    return ok;
  };
  TW.onPittari = function () { if (req && req.type === 'crown') fulfill(); };
  TW.onWave = function (fam) { if (req && fam >= 0 && (req.type === 'col' && req.a === fam)) fulfill(); };

  function drawBubble(ctx, time) {
    var p = reqPos();
    if (!p) return;
    var U = L.U, r = 17 * U, bob = Math.sin(time * 2.2) * 2 * U, a = req.pop ? Math.max(0, 1 - req.pop / 0.4) : Math.min(1, req.t / 0.4);
    var x = p.x, y = p.y + bob, sc = req.pop ? 1 + req.pop : 1;
    x = clamp(x, r + 4 * U, L.W - r - 4 * U);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(255,250,236,0.94)';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4 * U, r * 0.8); ctx.lineTo((p.sx - x) * 0.3, r + 10 * U); ctx.lineTo(5 * U, r * 0.8); ctx.fill();
    ctx.strokeStyle = 'rgba(120,100,80,0.35)'; ctx.lineWidth = 1.2 * U;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    drawIcon(ctx, req, 9 * U, time);
    ctx.restore();
  }
  function petals(ctx, s, col, center) {
    ctx.fillStyle = css(col);
    for (var k = 0; k < 5; k++) { var an = -Math.PI / 2 + k / 5 * TAU; ctx.beginPath(); ctx.arc(Math.cos(an) * s * 0.55, Math.sin(an) * s * 0.55, s * 0.42, 0, TAU); ctx.fill(); }
    ctx.fillStyle = css(center || [255, 240, 160]);
    ctx.beginPath(); ctx.arc(0, 0, s * (center ? 0.42 : 0.3), 0, TAU); ctx.fill();
  }
  function drawIcon(ctx, r, s, time) {
    var i, U = L.U;
    if (r.type === 'col') petals(ctx, s, SH.FAMC[r.a]);
    else if (r.type === 'pair') petals(ctx, s, SH.FAMC[r.a], SH.FAMC[r.b]);
    else if (r.type === 'shape') {
      var pts = CR.shapeDots(r.a);
      ctx.fillStyle = '#ff6fa8';
      for (i = 0; i < pts.length; i++) { ctx.beginPath(); ctx.arc(pts[i].x * s, pts[i].y * s, 1.3 * U, 0, TAU); ctx.fill(); }
    } else if (r.type === 'gold') {
      ctx.strokeStyle = '#e8a030'; ctx.lineWidth = 1.8 * U; ctx.lineCap = 'round';
      ctx.beginPath();
      for (i = 0; i < 8; i++) { var an = i / 8 * TAU; ctx.moveTo(Math.cos(an) * s * 0.25, Math.sin(an) * s * 0.25); ctx.quadraticCurveTo(Math.cos(an) * s * 0.8, Math.sin(an) * s * 0.7, Math.cos(an) * s * 0.85, Math.sin(an) * s * 0.85 + s * 0.35); }
      ctx.stroke();
    } else if (r.type === 'big') {
      var pu = 0.85 + 0.15 * Math.sin(time * 4);
      ctx.fillStyle = '#ffb34d'; ctx.beginPath(); ctx.arc(0, 0, s * pu, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.arc(0, 0, s * 0.45 * pu, 0, TAU); ctx.fill();
    } else if (r.type === 'twin') {
      ctx.save(); ctx.translate(-s * 0.55, 0); petals(ctx, s * 0.55, [255, 140, 190]); ctx.restore();
      ctx.save(); ctx.translate(s * 0.55, 0); petals(ctx, s * 0.55, [120, 200, 255]); ctx.restore();
    } else if (r.type === 'crown') {
      ctx.fillStyle = '#f0b030';
      ctx.beginPath(); ctx.moveTo(-s * 0.85, s * 0.5); ctx.lineTo(-s * 0.85, -s * 0.35); ctx.lineTo(-s * 0.42, s * 0.05); ctx.lineTo(0, -s * 0.6);
      ctx.lineTo(s * 0.42, s * 0.05); ctx.lineTo(s * 0.85, -s * 0.35); ctx.lineTo(s * 0.85, s * 0.5); ctx.closePath(); ctx.fill();
    } else if (r.type === 'silver') {
      ctx.fillStyle = '#9fb0d8';
      ctx.beginPath();
      for (i = 0; i < 8; i++) { var a2 = i / 8 * TAU - Math.PI / 2, rr = i % 2 ? s * 0.25 : s * 0.9; ctx.lineTo(Math.cos(a2) * rr, Math.sin(a2) * rr); }
      ctx.closePath(); ctx.fill();
    }
  }

  /* ---------------- ちょうちん（見た種類が灯る） ---------------- */
  var LANT = SH.typeIds.concat(['rainbow', 'moon', 'today', 'master']);
  TW.LANT = LANT;
  var lantFx = {};
  function lantPos(i) {
    var tb = L.tubes, U = L.U;
    var x0 = tb[0].x - tb[0].w * 0.5 - 16 * U + 12 * U, x1 = tb[2].x + tb[2].w * 0.5 + 16 * U - 12 * U;
    return { x: x0 + (x1 - x0) * i / (LANT.length - 1), y: L.bankTop - 30 * U + 13 * U };
  }
  function lantCol(id, time) {
    if (id === 'rainbow') { var rb = [C.RED, C.ORANGE, C.YELLOW, C.GREEN, C.AQUA, C.PURPLE]; return rb[((time * 2) | 0) % 6]; }
    if (id === 'moon') return C.SILVER;
    if (id === 'today') return C.PINK;
    if (id === 'master') return C.GOLD;
    return SH.typeColor(id);
  }
  TW.see = function (id) {
    if (LANT.indexOf(id) < 0 || S.seen.indexOf(id) >= 0) return false;
    S.seen.push(id);
    lantFx[id] = 1;
    AU.chime(S.seen.length % 6);
    if (S.seen.length >= LANT.length && !S.golden) S.golden = 1;
    SV.dirty();
    return true;
  };
  TW.goldenDue = function () { return S.golden === 1 || (S.golden === 2 && S.launches >= S.goldenAt); };
  TW.goldenGiven = function () { S.golden = 2; S.goldenAt = S.launches + 25; SV.dirty(); };
  function drawLanterns(ctx, time, light) {
    var U = L.U;
    for (var i = 0; i < LANT.length; i++) {
      var id = LANT[i], p = lantPos(i), on = S.seen.indexOf(id) >= 0, fx = lantFx[id] || 0;
      var sw = Math.sin(time * 1.4 + i * 0.7) * 0.06, lx = p.x + sw * 10 * U, ly = p.y + 5 * U;
      ctx.strokeStyle = 'rgba(20,18,24,0.9)'; ctx.lineWidth = 0.8 * U;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 5 * U); ctx.lineTo(lx, ly - 4.5 * U); ctx.stroke();
      if (on) {
        var col = lantCol(id, time), gr = (12 + 10 * fx) * U;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 + 0.4 * fx;
        ctx.drawImage(CR.glow(col), lx - gr, ly - gr, gr * 2, gr * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = css(mix(col, [255, 250, 230], 0.45));
      } else ctx.fillStyle = '#17151d';
      ctx.beginPath(); ctx.ellipse(lx, ly, 3.4 * U, 4.6 * U, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1210';
      ctx.fillRect(lx - 2.2 * U, ly - 5.3 * U, 4.4 * U, 1.3 * U); ctx.fillRect(lx - 2.2 * U, ly + 4.1 * U, 4.4 * U, 1.3 * U);
      if (on) { ctx.strokeStyle = 'rgba(120,60,30,0.35)'; ctx.lineWidth = 0.5 * U; ctx.beginPath(); ctx.moveTo(lx - 3.3 * U, ly); ctx.lineTo(lx + 3.3 * U, ly); ctx.stroke(); }
    }
  }

  /* ---------------- ほたる ---------------- */
  var flies = [];
  function syncFlies() {
    var n = S.miles >= 3 ? 22 : (S.miles >= 2 ? 16 : (S.miles >= 1 ? 10 : 0));
    while (flies.length < n) flies.push({ x: Math.random() * L.W, y: rand(L.bankTop - 50 * L.U, L.H - 10 * L.U), ph: Math.random() * TAU, sp: rand(0.6, 1.4), vx: 0, vy: 0 });
    if (flies.length > n) flies.length = n;
  }
  TW.syncFlies = function () { if (L) syncFlies(); };

  /* ---------------- 配置・更新・絵 ---------------- */
  TW.layout = function (layout) {
    var first = !L;
    L = layout;
    HB.free(band); HB.free(bandPrev); band = bandPrev = null; bandStage = -1;
    refreshBand(false);
    buildCrowd();
    syncLights();
    if (first) syncKids();
    else for (var i = 0; i < kids.length; i++) kids[i].x = kids[i].k.x * L.W;
    syncFlies();
  };
  /* 町が育ったか（打ち上げ・おねがい・日付で） */
  TW.refresh = function () { return refreshBand(true); };

  TW.update = function (dt, time, light) {
    var i, b = bandY();
    if (bandFade < 1) { bandFade = Math.min(1, bandFade + dt / 2); if (bandFade >= 1) { HB.free(bandPrev); bandPrev = null; } }
    if (welcome > 0) welcome -= dt;
    for (var id in lantFx) { lantFx[id] -= dt * 0.6; if (lantFx[id] <= 0) delete lantFx[id]; }
    for (i = 0; i < boats.length; i++) { var bt = boats[i]; bt.x += bt.v * L.U * dt; if (bt.x > L.W + 60 * L.U) bt.x = -60 * L.U; if (bt.x < -60 * L.U) bt.x = L.W + 60 * L.U; }
    for (i = 0; i < lights.length; i++) {
      var l = lights[i];
      l.x += l.v * dt;
      if (l.x > L.W + 20 * L.U) l.x = -20 * L.U;
      if (l.born < 1) l.born = Math.min(1, l.born + dt / 1.5);
    }
    hatchCheck();
    if (hatching) { hatching.t += dt; if (hatching.t >= 2.2) finishHatch(); }
    /* ほしのこ */
    var sx = L.stand.x;
    if (sleepy) sleepT += dt;
    for (i = 0; i < kids.length; i++) {
      var rt = kids[i], k = rt.k, r = kidR(k.st);
      if (rt.yawnAt !== undefined && sleepT >= rt.yawnAt && !rt.sleep) {
        if (!rt.yawn) { rt.yawn = 1.6; AU.chirp('yawn'); }
      }
      if (rt.yawn > 0) { rt.yawn -= dt; if (rt.yawn <= 0) { rt.yawn = 0; rt.sleep = true; rt.yawnAt = undefined; } }
      if (rt.wake > 0) rt.wake -= dt;
      var asleep = rt.sleep && rt.wake <= 0;
      var spd = asleep ? 0.15 : 1;
      rt.x += rt.vx * dt * spd;
      if (Math.random() < dt * 0.25) rt.vx = (Math.random() < 0.5 ? -1 : 1) * rand(5, 14) * L.U;
      if (rt.x < r * 2) rt.vx = Math.abs(rt.vx);
      if (rt.x > L.W - r * 2) rt.vx = -Math.abs(rt.vx);
      if (Math.abs(rt.x - sx) < 95 * L.U) rt.vx = (rt.x < sx ? -1 : 1) * Math.abs(rt.vx || 8 * L.U);
      var ty = b.top + (b.bot - b.top) * (0.4 + 0.3 * Math.sin(time * 0.4 + i * 1.3));
      rt.y += (ty - rt.y) * Math.min(1, dt * 1.5);
      rt.hop = Math.max(0, rt.hop - dt * 1.6);
      rt.roll = Math.max(0, rt.roll - dt * 1.25);
      rt.look = Math.max(0, rt.look - dt);
      rt.grow = Math.max(0, rt.grow - dt * 0.8);
      rt.blink -= dt; if (rt.blink < -0.12) rt.blink = rand(2, 5);
      k.x = rt.x / L.W;
    }
    for (i = hearts.length - 1; i >= 0; i--) {
      var h = hearts[i];
      h.t += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vy += 10 * L.U * dt;
      if (h.t > 1.6) hearts.splice(i, 1);
    }
    /* おねがい */
    if (req) {
      req.t += dt;
      if (req.pop) { req.pop += dt; if (req.pop > 0.4) { req = null; reqWait = 10; } }
      else if (req.t > 180 || (req.src === 'kid' && (!kids[req.ki] || kids[req.ki].sleep))) req.pop = 0.001;
    } else if (S.launches >= 6 && !sleepy) {
      reqWait -= dt;
      if (reqWait <= 0) makeReq();
    }
    /* ほたる */
    for (i = 0; i < flies.length; i++) {
      var f = flies[i];
      f.vx += (Math.random() - 0.5) * 40 * L.U * dt; f.vy += (Math.random() - 0.5) * 30 * L.U * dt;
      f.vx *= 0.97; f.vy *= 0.97;
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.y < L.bankTop - 70 * L.U) f.vy += 10 * L.U * dt;
      if (f.y > L.H - 6 * L.U) f.vy -= 10 * L.U * dt;
      if (f.x < 0) f.x += L.W; if (f.x > L.W) f.x -= L.W;
    }
  };

  /* 対岸（町・人かげ・屋形船）。花火より先に描く */
  TW.drawFar = function (ctx, time, light) {
    if (!L || !band) return;
    var st = bandStage, i;
    ctx.globalCompositeOperation = 'source-over';
    var wa = welcome > 0 ? 1 - welcome / 2.5 : 1;
    if (bandPrev) { ctx.globalAlpha = wa; ctx.drawImage(bandPrev, 0, bandY0, L.W, bandH); }
    ctx.globalAlpha = wa * bandFade;
    ctx.drawImage(band, 0, bandY0, L.W, bandH);
    ctx.globalAlpha = 1;
    var lv = light ? light.level : 0;
    if (st >= 3) {
      for (i = 0; i < crowd.length; i++) {
        var c = crowd[i], w = lv > 0.12 ? Math.sin(time * 9 + c.ph) * 0.5 + 0.5 : 0.2 + 0.1 * Math.sin(time * 2 + c.ph);
        drawPerson(ctx, c.x, L.horizon - 1, c.s, w, c.fan ? c.fc : null, c.kid);
      }
    }
    if (req && req.src === 'town' && st < 3) drawPerson(ctx, req.x, L.horizon - 1, 1.2, 0.5 + 0.5 * Math.sin(time * 4), [255, 150, 190], false);
    if (st >= 5) {
      for (i = 0; i < boats.length; i++) {
        var bt = boats[i], by = L.horizon + (L.bankTop - L.horizon) * bt.d * 0.5, s = (0.7 + bt.d * 0.5) * L.U;
        ctx.fillStyle = '#03040a';
        ctx.beginPath(); ctx.moveTo(bt.x - 30 * s, by); ctx.lineTo(bt.x + 30 * s, by); ctx.lineTo(bt.x + 24 * s, by + 5 * s); ctx.lineTo(bt.x - 24 * s, by + 5 * s); ctx.fill();
        ctx.fillRect(bt.x - 20 * s, by - 9 * s, 40 * s, 9 * s);
        ctx.beginPath(); ctx.moveTo(bt.x - 23 * s, by - 9 * s); ctx.lineTo(bt.x, by - 14 * s); ctx.lineTo(bt.x + 23 * s, by - 9 * s); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        for (var k = 0; k < 6; k++) {
          var wx = bt.x - 17 * s + k * 6.8 * s;
          ctx.fillStyle = 'rgba(255,200,120,0.75)'; ctx.fillRect(wx, by - 7 * s, 4 * s, 4 * s);
          ctx.fillStyle = 'rgba(255,190,110,0.16)'; ctx.fillRect(wx, by + 6 * s, 4 * s, 10 * s);
        }
        ctx.drawImage(CR.glow([255, 120, 100]), bt.x + 22 * s, by - 16 * s, 8 * s, 8 * s);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  };
  /* 川（花あかり・生まれるところ） */
  TW.drawWater = function (ctx, time) {
    if (!L) return;
    for (var i = 0; i < lights.length; i++) {
      var l = lights[i], p = lightPos(l, time);
      drawFlowerLight(ctx, p.x, p.y, p.s, FLC[l.f], 0.85 * l.born, time, l.ph);
    }
    if (hatching) {
      var h = hatching, u = h.t / 2.2, sc = 1 + u * 2.5, y = h.y - u * u * 40 * L.U;
      drawFlowerLight(ctx, h.x, y, sc, FLC[h.f], 1, time, h.t * 3);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = u;
      var gr = 30 * L.U * u;
      ctx.drawImage(CR.glow(C.WHITE), h.x - gr, y - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  };
  function drawKid(ctx, rt, time) {
    var k = rt.k, r = kidR(k.st) * (1 + rt.grow * 0.25 * Math.sin(rt.grow * 12)), col = kidCol(k), U = L.U;
    var hopY = -Math.abs(Math.sin(rt.hop * Math.PI * 2)) * 14 * U * rt.hop;
    var x = rt.x, y = rt.y + hopY + Math.sin(time * 2 + rt.ph) * 2 * U, asleep = rt.sleep && rt.wake <= 0;
    var rot = rt.roll > 0 ? (1 - rt.roll) * TAU * (rt.vx > 0 ? 1 : -1) : 0;
    ctx.globalCompositeOperation = 'lighter';
    var gr = r * 3.4;
    ctx.globalAlpha = asleep ? 0.45 : 0.75;
    ctx.drawImage(CR.glow(col), x - gr, y - gr, gr * 2, gr * 2);
    /* しっぽ（3段目〜）と、ひかりの羽（4段目） */
    if (k.st >= 2) {
      for (var t = 1; t <= 4; t++) {
        var tx = x - (rt.vx > 0 ? 1 : -1) * t * r * 0.55, ty = y + Math.sin(time * 4 - t) * 2 * U + t * 1.5 * U, tr = r * (0.5 - t * 0.09);
        ctx.globalAlpha = 0.6 - t * 0.1;
        ctx.drawImage(CR.glow(col), tx - tr * 2, ty - tr * 2, tr * 4, tr * 4);
      }
    }
    if (k.st >= 3) {
      var fl = Math.sin(time * (asleep ? 2 : 8) + rt.ph) * 0.35;
      ctx.fillStyle = css(mix(col, C.WHITE, 0.6), 0.35);
      for (var sd = -1; sd <= 1; sd += 2) { ctx.beginPath(); ctx.ellipse(x + sd * r * 1.05, y - r * 0.35, r * 0.75, r * 0.42, sd * (0.5 + fl), 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    var gd = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    gd.addColorStop(0, css(mix(col, C.WHITE, 0.75))); gd.addColorStop(0.7, css(mix(col, C.WHITE, 0.25))); gd.addColorStop(1, css(col, 0.9));
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    /* 顔：点の目とほっぺ（花火が咲くと見上げる） */
    var ly = rt.look > 0 ? -r * 0.16 : 0, ex = r * 0.32, ey = -r * 0.05 + ly, er = Math.max(0.9 * U, r * 0.1);
    ctx.fillStyle = '#2a2350'; ctx.strokeStyle = '#2a2350'; ctx.lineWidth = Math.max(0.8 * U, r * 0.08); ctx.lineCap = 'round';
    if (asleep || rt.blink < 0 || rt.yawn > 0.3) {
      for (var e = -1; e <= 1; e += 2) { ctx.beginPath(); ctx.arc(e * ex, ey, er * 1.3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    } else {
      ctx.beginPath(); ctx.arc(-ex, ey, er, 0, TAU); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,120,160,0.5)';
    ctx.beginPath(); ctx.ellipse(-r * 0.55, r * 0.2 + ly * 0.5, r * 0.16, r * 0.1, 0, 0, TAU); ctx.ellipse(r * 0.55, r * 0.2 + ly * 0.5, r * 0.16, r * 0.1, 0, 0, TAU); ctx.fill();
    if (rt.yawn > 0) {
      var ya = Math.sin(Math.min(1, (1.6 - rt.yawn) / 1.2) * Math.PI);
      ctx.fillStyle = '#5a3050'; ctx.beginPath(); ctx.ellipse(0, r * 0.3 + ly * 0.5, r * 0.13, r * 0.18 * ya + 0.5, 0, 0, TAU); ctx.fill();
    } else if (!asleep && k.st >= 1) {
      ctx.beginPath(); ctx.arc(0, r * 0.12 + ly * 0.5, r * 0.15, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    }
    ctx.restore();
    /* ねむっているときの、ふわふわの泡（文字の Z は使わない） */
    if (asleep) {
      for (var q = 0; q < 3; q++) {
        var ph = (time * 0.5 + q / 3) % 1;
        ctx.strokeStyle = 'rgba(220,230,255,' + (0.5 * (1 - ph)).toFixed(3) + ')'; ctx.lineWidth = 0.9 * U;
        ctx.beginPath(); ctx.arc(x + r * 0.8 + ph * 10 * U, y - r - ph * 26 * U, (1.5 + ph * 3) * U, 0, TAU); ctx.stroke();
      }
    }
  }
  /* 手前（ちょうちん・ほしのこ・ほたる・ハート・ふきだし） */
  TW.drawFront = function (ctx, time, light) {
    if (!L) return;
    var i;
    drawLanterns(ctx, time, light);
    for (i = 0; i < kids.length; i++) drawKid(ctx, kids[i], time);
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < flies.length; i++) {
      var f = flies[i], bl = Math.sin(time * f.sp * 2 + f.ph);
      if (bl < 0.2) continue;
      ctx.globalAlpha = (bl - 0.2) * 1.1;
      var gr = 6 * L.U;
      ctx.drawImage(CR.glow([200, 255, 120]), f.x - gr, f.y - gr, gr * 2, gr * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < hearts.length; i++) {
      var h = hearts[i], a = 1 - h.t / 1.6;
      ctx.fillStyle = css(mix(h.c, C.WHITE, 0.3), a);
      SH.heartPath(ctx, h.x, h.y, 3.2 * L.U);
      ctx.fill();
    }
  };
  TW.drawBubble = function (ctx, time) { if (L && req) drawBubble(ctx, time); };

  /* 確認用 */
  TW._state = function () { return { stage: bandStage, kids: kids.length, lights: lights.length, req: req ? req.type : null, hatching: !!hatching, sleepy: sleepy }; };
  TW._req = function (type, a, b) { req = { type: type, a: a, b: b, src: kids.length ? 'kid' : 'town', ki: 0, x: L.W * 0.5, t: 0, pop: 0 }; };
})();
