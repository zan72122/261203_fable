/* はなび — 案1「ほしを つめる」
   土手の小皿をさわると、台の玉に星がつまる。つめた色の順番・回数・金や銀で、空の花が変わる。
   ・色あわせ図鑑（開く色×変わる色の36マス）は、各色の小皿の上の6つの点で見せる（文字なし）
   ・図鑑が灯るにつれて小皿が増え、ひと列そろうと型が届く。同じ玉を何度も上げると「名人の玉」
   ・上げた玉は棚にミニ玉として並び、さわると同じ中身をもう一度つめられる */
(function () {
  'use strict';
  var HB = window.HB, C = HB.COL, TAU = HB.TAU, css = HB.css, mix = HB.mix, SH = HB.shells, AU = HB.audio, SV = HB.save;
  var CR = HB.craft = {};
  var S = SV.S;

  var KEYS = ['pink', 'yellow', 'aqua', 'red', 'green', 'purple', 'gold', 'silver', 'heart', 'shape'];
  var FAMK = { pink: 0, yellow: 1, aqua: 2, red: 3, green: 4, purple: 5 };
  var LEFT = ['pink', 'yellow', 'aqua', 'red', 'green'], RIGHT = ['purple', 'gold', 'silver', 'heart', 'shape'];
  var ROW_SHAPE = ['heart', 'star', 'butterfly', 'smile', 'cat', 'rabbit'];
  var UNLOCK_AT = [[2, 'red'], [4, 'green'], [6, 'purple'], [9, 'gold'], [14, 'silver'], [20, 'heart']];
  var GIFTS = ['red', 'green', 'purple', 'gold', 'shape:heart', 'silver', 'shape:star', 'heart', 'shape:butterfly', 'shape:smile', 'shape:cat', 'shape:rabbit'];
  var DAY_CAP = 4, SHELF_MAX = 6, SP_MAX = 9;
  CR.KEYS = KEYS; CR.FAMK = FAMK; CR.GIFTS = GIFTS;

  var L = null, slots = {}, shelfPos = [], flights = [], orbs = [], sparkles = [], pulse = {};
  var shapeTok = {};

  /* ---------------- 置き場所 ---------------- */
  CR.layout = function (layout) {
    L = layout;
    var U = L.U, W = L.W, t0 = L.tubes[0];
    var regions = [
      { keys: LEFT, x0: 12 * U, x1: t0.x - t0.w / 2 - 30 * U },
      { keys: RIGHT, x0: L.stand.x + 82 * U, x1: W - 12 * U }
    ];
    slots = {};
    for (var r = 0; r < regions.length; r++) {
      var rg = regions[r], w = Math.max(40 * U, rg.x1 - rg.x0), n = rg.keys.length;
      var cap = Math.max(1, Math.floor(w / (62 * U))), rows = Math.ceil(n / cap), per = Math.ceil(n / rows);
      var sp = Math.min(72 * U, w / per), top = L.bankTop + (rows > 1 ? 30 : 41) * U;
      var rowH = rows > 1 ? Math.min(54 * U, (L.H - 24 * U - top) / (rows - 1)) : 0;
      for (var i = 0; i < n; i++) {
        var row = Math.floor(i / per), col = i % per, inRow = Math.min(per, n - row * per);
        var x = rg.x0 + w / 2 + (col - (inRow - 1) / 2) * sp;
        slots[rg.keys[i]] = { x: x, y: top + row * rowH, r: 22 * U, hr: Math.max(32 * U, 24) };
      }
    }
    /* 棚：右の小皿の上、土手のふち */
    shelfPos = [];
    var sx0 = L.stand.x + 96 * U, sx1 = W - 20 * U, spc = 34 * U;
    for (var k = 0; k < SHELF_MAX; k++) {
      var sx = sx0 + k * spc;
      if (sx > sx1) break;
      shelfPos.push({ x: sx, y: L.bankTop - 13 * U, r: 13 * U });
    }
  };
  CR.slotPos = function (key) { return slots[key] || null; };

  /* ---------------- 持っているもの ---------------- */
  function has(key) {
    if (key === 'shape') return S.shapes.length > 0;
    if (key.indexOf('shape:') === 0) return S.shapes.indexOf(key.slice(6)) >= 0;
    return !!S.dish[key];
  }
  CR.has = has;
  CR.nextLocked = function () {
    for (var i = 0; i < GIFTS.length; i++) if (!has(GIFTS[i])) return GIFTS[i];
    return null;
  };
  function famsUnlocked() {
    var out = [];
    for (var k in FAMK) if (S.dish[k]) out.push(FAMK[k]);
    return out;
  }
  CR.famsUnlocked = famsUnlocked;
  CR.shapesUnlocked = function () { return S.shapes.slice(); };

  /* 日ごとの上限（一度にたくさん開きすぎないように） */
  function capOK() {
    var t = SV.today();
    if (S.unlockDay !== t) { S.unlockDay = t; S.unlockN = 0; }
    return S.unlockN < DAY_CAP;
  }
  /* 新しい小皿・型を手に入れる。from = 光の玉が飛んでくるもと */
  CR.unlock = function (key, from, free) {
    if (has(key)) return false;
    if (!free && !capOK()) return false;
    if (!free) S.unlockN++;
    var slotKey = key;
    if (key.indexOf('shape:') === 0) { S.shapes.push(key.slice(6)); slotKey = 'shape'; }
    else {
      S.dish[key] = 1;
      if (key === 'gold' || key === 'silver' || key === 'heart') S.sp[key] = Math.max(S.sp[key], 3);
    }
    var s = slots[slotKey];
    if (s) {
      var f = from || { x: s.x, y: L.horizon * 0.5 };
      orbs.push({ x0: f.x, y0: f.y, x1: s.x, y1: s.y, t: 0, dur: 1.4, key: key, slot: slotKey, col: keyCol(key) });
    }
    SV.dirty();
    if (CR.onUnlock) CR.onUnlock(key);
    return true;
  };
  /* 夜のあいだに、特別な星（金・銀・ハート）が小皿にたまる */
  CR.newDay = function () {
    var ks = ['gold', 'silver', 'heart'];
    for (var i = 0; i < ks.length; i++) if (S.dish[ks[i]]) S.sp[ks[i]] = Math.min(SP_MAX, S.sp[ks[i]] + 3);
    SV.dirty();
  };
  CR.addSpecial = function (key, n) { if (S.dish[key]) { S.sp[key] = Math.min(SP_MAX, S.sp[key] + n); SV.dirty(); } };

  /* ---------------- 玉の中身（レシピ） ---------------- */
  function clone(rc) { return { c: rc.c.slice(), sz: rc.sz, gold: rc.gold || 0, silver: rc.silver ? 1 : 0, heart: rc.heart ? 1 : 0, shape: rc.shape || 'round' }; }
  function rkey(rc) { return rc.c.join('') + '|' + rc.sz + '|' + (rc.gold || 0) + (rc.silver ? 1 : 0) + (rc.heart ? 1 : 0) + '|' + (rc.shape || 'round'); }
  CR.rkey = rkey;
  function mlv(rc) { return S.mastery[rkey(rc)] || 0; }
  CR.mlv = mlv;
  /* 台に来た玉から、つめはじめのレシピをつくる（形の玉は形と大きさをそのまま） */
  CR.recipeFromBase = function (def) {
    var inf = SH.info(def), sz = def.sizeName === 'XL' ? 2 : (def.sizeName === 'L' ? 1 : 0);
    var shape = inf.shape !== 'round' && SH.SHAPE_LIST.indexOf(inf.shape) >= 0 ? inf.shape : 'round';
    return { c: [], sz: shape === 'round' ? 0 : sz, gold: 0, silver: 0, heart: 0, shape: shape, base: inf.mainFam < 6 ? inf.mainFam : 1 };
  };
  CR.make = function (rc) { var d = SH.fromRecipe(rc, mlv(rc)); return d; };

  function keyCol(key) {
    if (FAMK[key] !== undefined) return SH.FAMC[FAMK[key]];
    if (key === 'gold') return C.GOLD;
    if (key === 'silver') return C.SILVER;
    if (key === 'heart') return C.PINK;
    return [255, 246, 220];
  }
  CR.keyCol = keyCol;
  function shapeCycle() { return ['round'].concat(S.shapes); }
  function nextShape(cur) {
    var cy = shapeCycle(), i = cy.indexOf(cur || 'round');
    return cy[(i + 1) % cy.length];
  }

  /* 小皿をさわった */
  function apply(key) {
    var B = HB.ball, s = slots[key];
    pulse[key] = 1;
    if (!B || !B.canCraft()) { AU.plink(FAMK[key] !== undefined ? FAMK[key] : 6, 0.4); return; }
    var def = B.def(), rc = def.recipe ? clone(def.recipe) : CR.recipeFromBase(def);
    var base = def.recipe && def.recipe.base !== undefined ? def.recipe.base : (rc.base !== undefined ? rc.base : 1);
    var f = FAMK[key], what = 'color', n = 3;
    if (f !== undefined) {
      var c = rc.c, li = c.indexOf(f);
      if (c.length && c[c.length - 1] === f) {
        /* 同じ小皿をつづけて → 星がふえて、玉がひと回り大きく */
        if (rc.sz < 2) { rc.sz++; what = 'size'; } else what = 'same';
        n = 5;
      } else if (li >= 0) { c.splice(li, 1); c.push(f); }
      else { if (c.length >= 3) c.shift(); c.push(f); }
    } else {
      if (!rc.c.length) rc.c = [base];
      if (key === 'gold') {
        if (rc.gold >= 2) what = 'same';
        else if (S.sp.gold > 0) { S.sp.gold--; rc.gold++; what = 'gold'; } else what = 'empty';
      } else if (key === 'silver') {
        if (rc.silver) what = 'same';
        else if (S.sp.silver > 0) { S.sp.silver--; rc.silver = 1; what = 'silver'; } else what = 'empty';
      } else if (key === 'heart') {
        if (rc.heart) what = 'same';
        else if (S.sp.heart > 0) { S.sp.heart--; rc.heart = 1; what = 'heart'; } else what = 'empty';
      } else if (key === 'shape') {
        rc.shape = nextShape(rc.shape);
        if (rc.shape !== 'round' && rc.sz === 0 && (rc.shape === 'cat' || rc.shape === 'butterfly' || rc.shape === 'smile' || rc.shape === 'rabbit')) rc.sz = 1;
        what = 'shape';
      }
    }
    if (what === 'empty') { AU.plink(6, 0.35); return; }
    rc.base = base;
    var nd = CR.make(rc);
    B.set(nd);
    var bp = B.pos(), col = keyCol(key);
    for (var i = 0; i < n; i++) {
      flights.push({ x0: s.x + (Math.random() - 0.5) * 10 * L.U, y0: s.y - 4 * L.U, x1: bp.x + (Math.random() - 0.5) * bp.r * 0.6, y1: bp.y + (Math.random() - 0.5) * bp.r * 0.6, t: -i * 0.05, dur: 0.42, col: col, heart: key === 'heart' });
    }
    AU.plink(f !== undefined ? f : (key === 'gold' ? 7 : (key === 'silver' ? 8 : 9)), 1);
    if (what === 'size') AU.chirp('hop');
    SV.dirty();
    if (CR.onCraft) CR.onCraft(key, rc);
  }

  /* 棚のミニ玉をさわった → 同じ中身をもう一度つめる */
  function fromShelf(i) {
    var B = HB.ball, rc = S.shelf[i];
    if (!rc) return;
    if (!B || !B.canCraft()) { AU.plink(1, 0.4); return; }
    var r2 = clone(rc);
    r2.base = rc.c[0];
    B.set(CR.make(r2));
    var p = shelfPos[i], bp = B.pos();
    for (var k = 0; k < 4; k++) flights.push({ x0: p.x, y0: p.y, x1: bp.x, y1: bp.y, t: -k * 0.06, dur: 0.45, col: SH.FAMC[rc.c[k % rc.c.length]] });
    AU.plink(rc.c[0], 1);
    if (CR.onCraft) CR.onCraft('shelf', r2);
  }

  /* さわった所に小皿か棚があれば、つめる。あれば true */
  CR.hit = function (x, y) {
    if (!L) return false;
    var best = null, bd = 1e9, k, d;
    for (var i = 0; i < KEYS.length; i++) {
      k = KEYS[i];
      var s = slots[k];
      if (!s || !has(k)) continue;
      d = Math.hypot(x - s.x, y - (s.y - 6 * L.U));
      if (d < s.hr && d < bd) { bd = d; best = k; }
    }
    if (best) { apply(best); return true; }
    for (i = 0; i < shelfPos.length && i < S.shelf.length; i++) {
      var p = shelfPos[i];
      d = Math.hypot(x - p.x, y - p.y);
      if (d < Math.max(p.r * 1.5, 20)) { fromShelf(i); return true; }
    }
    return false;
  };

  /* ---------------- 打ち上げたとき：図鑑・棚・名人の玉・小皿が増える ---------------- */
  CR.onLaunch = function (def) {
    var rc = def.recipe, ev = { cell: -1, unlocked: [], master: 0 };
    if (!rc || rc.auto || !rc.c || !rc.c.length) return ev;
    S.crafted++;
    var open = rc.c[0], chg = rc.c.length > 1 ? rc.c[1] : rc.c[0], cell = open * 6 + chg;
    if (S.zukan.indexOf(cell) < 0) {
      S.zukan.push(cell); ev.cell = cell;
      var s = slots[KEYS[open]];
      if (s) sparkles.push({ x: s.x, y: s.y, t: 0, col: SH.FAMC[chg], big: false });
    }
    /* 棚：同じ中身は前へ */
    var key = rkey(rc), sh = S.shelf, cp = clone(rc);
    for (var i = sh.length - 1; i >= 0; i--) if (rkey(sh[i]) === key) sh.splice(i, 1);
    sh.unshift(cp);
    if (sh.length > SHELF_MAX) sh.length = SHELF_MAX;
    /* 名人の玉 */
    var m = (S.mastery[key] || 0) + 1;
    S.mastery[key] = m;
    if (m === 5 || m === 10) ev.master = m;
    /* 図鑑が灯るにつれて、小皿が増える */
    var lit = S.zukan.length;
    for (i = 0; i < UNLOCK_AT.length; i++) {
      if (lit >= UNLOCK_AT[i][0] && !S.dish[UNLOCK_AT[i][1]]) {
        if (CR.unlock(UNLOCK_AT[i][1], { x: L.W * 0.5, y: L.horizon * 0.3 })) ev.unlocked.push(UNLOCK_AT[i][1]);
      }
    }
    /* ひと列そろうと、型が届く */
    for (var f = 0; f < 6; f++) {
      if (has('shape:' + ROW_SHAPE[f])) continue;
      var full = true;
      for (var j = 0; j < 6; j++) if (S.zukan.indexOf(f * 6 + j) < 0) { full = false; break; }
      if (full && CR.unlock('shape:' + ROW_SHAPE[f], slots[KEYS[f]])) ev.unlocked.push('shape:' + ROW_SHAPE[f]);
    }
    SV.dirty();
    return ev;
  };
  /* 日がかわって上限がもどったら、待っていた小皿を出す */
  CR.recheck = function () {
    var lit = S.zukan.length;
    for (var i = 0; i < UNLOCK_AT.length; i++) if (lit >= UNLOCK_AT[i][0] && !S.dish[UNLOCK_AT[i][1]]) CR.unlock(UNLOCK_AT[i][1]);
  };

  /* ---------------- 絵 ---------------- */
  var grainSpr = {};
  function grainSprite(col, kind) {
    var key = col.join(',') + kind;
    if (grainSpr[key]) return grainSpr[key];
    var n = 32, cv = HB.canvas(n, n), g = cv.getContext('2d'), r = n * 0.3;
    if (kind === 'heart') {
      SH.heartPath(g, n / 2, n / 2 + 2, n * 0.2);
      var hg = g.createRadialGradient(n * 0.42, n * 0.4, 1, n / 2, n / 2, n * 0.4);
      hg.addColorStop(0, css(mix(col, C.WHITE, 0.6))); hg.addColorStop(1, css(mix(col, [0, 0, 0], 0.25)));
      g.fillStyle = hg; g.fill();
    } else {
      var gd = g.createRadialGradient(n / 2 - r * 0.3, n / 2 - r * 0.35, r * 0.05, n / 2, n / 2, r);
      gd.addColorStop(0, css(mix(col, C.WHITE, 0.5))); gd.addColorStop(0.6, css(col)); gd.addColorStop(1, css(mix(col, [0, 0, 0], 0.35)));
      g.fillStyle = gd; g.beginPath(); g.arc(n / 2, n / 2, r, 0, TAU); g.fill();
      if (kind === 'silver') {
        g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(n / 2, n / 2 - r * 1.25); g.lineTo(n / 2, n / 2 + r * 1.25); g.moveTo(n / 2 - r * 1.25, n / 2); g.lineTo(n / 2 + r * 1.25, n / 2); g.stroke();
      }
    }
    return (grainSpr[key] = cv);
  }
  var glowSpr = {};
  function glow(col) {
    var key = col.join(',');
    if (glowSpr[key]) return glowSpr[key];
    var n = 48, cv = HB.canvas(n, n), g = cv.getContext('2d');
    var gd = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gd.addColorStop(0, css(col, 0.55)); gd.addColorStop(0.35, css(col, 0.18)); gd.addColorStop(1, css(col, 0));
    g.fillStyle = gd; g.fillRect(0, 0, n, n);
    return (glowSpr[key] = cv);
  }
  CR.glow = glow;
  var shapePts = {};
  function shapeDots(name) {
    if (shapePts[name]) return shapePts[name];
    var pts = SH.points({ kind: 'shape', shape: name }), out = [];
    for (var i = 0; i < pts.length; i += 2) out.push(pts[i]);
    return (shapePts[name] = out);
  }
  CR.shapeDots = shapeDots;

  function dishBody(ctx, x, y, r, col, lit) {
    ctx.fillStyle = '#10121c';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.12, r, r * 0.42, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1c1f2e';
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.86, r * 0.32, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = css(mix(col, C.WHITE, 0.3), 0.25 + 0.4 * lit);
    ctx.lineWidth = 1.6 * L.U;
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.04, r * 0.95, r * 0.38, 0, 0, TAU); ctx.stroke();
  }

  function drawDish(ctx, key, s, time, light) {
    var U = L.U, x = s.x, y = s.y, r = s.r, col = keyCol(key), p = pulse[key] || 0;
    var lift = -p * 5 * U, i;
    var sp = key === 'gold' || key === 'silver' || key === 'heart', cnt = sp ? S.sp[key] : 5;
    var lit = sp ? (cnt > 0 ? 1 : 0.25) : 1;
    /* 下からの光 */
    ctx.globalCompositeOperation = 'lighter';
    var gl = (0.45 + 0.15 * Math.sin(time * 2.2 + x * 0.01) + p * 0.6) * lit, gr = r * 2.3;
    ctx.globalAlpha = Math.min(1, gl);
    ctx.drawImage(glow(col), x - gr, y - 6 * U - gr, gr * 2, gr * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    dishBody(ctx, x, y, r, col, lit);
    /* 皿の中の星 */
    if (key === 'shape') {
      var cur = HB.ball && HB.ball.def() && HB.ball.def().recipe ? HB.ball.def().recipe.shape : 'round';
      var nx = nextShape(cur), ds = r * 0.55;
      if (nx === 'round') {
        for (i = 0; i < 12; i++) { var a = i / 12 * TAU; drawDot(ctx, x + Math.cos(a) * ds, y - 9 * U + lift + Math.sin(a) * ds, 1.6 * U, [255, 246, 220]); }
      } else {
        var pts = shapeDots(nx);
        for (i = 0; i < pts.length; i++) drawDot(ctx, x + pts[i].x * ds, y - 9 * U + lift + pts[i].y * ds, 1.5 * U, [255, 246, 220]);
      }
      return;
    }
    var kind = key === 'heart' ? 'heart' : (key === 'silver' ? 'silver' : 'ball');
    var spr = grainSprite(col, kind), gs = (key === 'heart' ? 9 : 7.5) * U;
    var n = Math.min(cnt, 9);
    for (i = 0; i < n; i++) {
      var row = i < 4 ? 0 : (i < 7 ? 1 : 2), inRow = row === 0 ? Math.min(4, n) : (row === 1 ? Math.min(3, n - 4) : n - 7), ci = row === 0 ? i : (row === 1 ? i - 4 : i - 7);
      var gx = x + (ci - (inRow - 1) / 2) * gs * 0.95, gy = y - 2 * U - row * gs * 0.62 + lift + Math.sin(time * 3 + i) * 0.6 * U;
      ctx.drawImage(spr, gx - gs, gy - gs, gs * 2, gs * 2);
    }
    /* 銀は、ときどききらっ */
    if (key === 'silver' && n) {
      var tw = (time * 1.3) % 1;
      if (tw < 0.2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - tw / 0.2; ctx.drawImage(glow(C.WHITE), x - 14 * U, y - 22 * U, 28 * U, 28 * U); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    }
    /* 色あわせ図鑑：小皿の上の6つの点（この色で開いて、点の色に変わる花を作ると灯る） */
    var f = FAMK[key];
    if (f !== undefined) {
      for (i = 0; i < 6; i++) {
        var an = Math.PI * (1.12 + 0.76 * i / 5), rr = r * 1.32;
        var dx = x + Math.cos(an) * rr, dy = y - 4 * U + Math.sin(an) * rr * 0.92;
        if (S.zukan.indexOf(f * 6 + i) >= 0) drawDot(ctx, dx, dy, 2.6 * U, SH.FAMC[i], i === f);
        else { ctx.fillStyle = 'rgba(150,160,190,0.16)'; ctx.beginPath(); ctx.arc(dx, dy, 1.6 * U, 0, TAU); ctx.fill(); }
      }
    }
  }
  function drawDot(ctx, x, y, r, col, ring) {
    ctx.globalCompositeOperation = 'lighter';
    var g = r * 3.2;
    ctx.globalAlpha = 0.8;
    ctx.drawImage(glow(col), x - g, y - g, g * 2, g * 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = css(mix(col, C.WHITE, 0.45));
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    if (ring) { ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.8 * L.U; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, TAU); ctx.stroke(); }
  }
  function drawLocked(ctx, s) {
    ctx.strokeStyle = 'rgba(120,130,170,0.12)';
    ctx.lineWidth = 1.2 * L.U;
    ctx.setLineDash([3 * L.U, 4 * L.U]);
    ctx.beginPath(); ctx.ellipse(s.x, s.y + s.r * 0.04, s.r * 0.9, s.r * 0.36, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
  /* 棚のミニ玉 */
  function drawMini(ctx, p, rc, time) {
    var r = p.r, x = p.x, y = p.y, U = L.U, i;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.8, r * 0.18, 0, 0, TAU); ctx.fill();
    var gd = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gd.addColorStop(0, '#d8bb8a'); gd.addColorStop(1, '#5c4024');
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    var n = rc.c.length;
    for (i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.9;
      drawDot(ctx, x + Math.cos(a) * r * 0.45, y + r * 0.15 + Math.sin(a) * r * 0.2, r * 0.2, SH.FAMC[rc.c[i]]);
    }
    if (rc.gold) drawDot(ctx, x, y - r * 0.45, r * 0.16, C.GOLD);
    if (rc.shape && rc.shape !== 'round') {
      var pts = shapeDots(rc.shape);
      ctx.fillStyle = 'rgba(255,248,230,0.75)';
      for (i = 0; i < pts.length; i += 2) { ctx.beginPath(); ctx.arc(x + pts[i].x * r * 0.55, y + pts[i].y * r * 0.55, 0.8 * U, 0, TAU); ctx.fill(); }
    }
    var m = mlv(rc);
    ctx.lineWidth = (m >= 5 ? 2.2 : 1) * U;
    ctx.strokeStyle = m >= 5 ? 'rgba(255,214,110,' + (0.75 + 0.2 * Math.sin(time * 3)).toFixed(3) + ')' : 'rgba(30,18,8,0.6)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }

  CR.update = function (dt) {
    var i;
    for (var k in pulse) { pulse[k] -= dt * 3; if (pulse[k] <= 0) delete pulse[k]; }
    for (i = flights.length - 1; i >= 0; i--) { flights[i].t += dt; if (flights[i].t >= flights[i].dur) flights.splice(i, 1); }
    for (i = sparkles.length - 1; i >= 0; i--) { sparkles[i].t += dt; if (sparkles[i].t > 1.2) sparkles.splice(i, 1); }
    for (i = orbs.length - 1; i >= 0; i--) {
      var o = orbs[i];
      o.t += dt;
      if (o.t >= o.dur) {
        orbs.splice(i, 1);
        sparkles.push({ x: o.x1, y: o.y1, t: 0, col: o.col, big: true });
        pulse[o.slot] = 1;
        AU.fanfare();
      }
    }
  };

  CR.draw = function (ctx, time, light) {
    if (!L) return;
    var i, k, s;
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < KEYS.length; i++) {
      k = KEYS[i]; s = slots[k];
      if (!s) continue;
      var arriving = false;
      for (var j = 0; j < orbs.length; j++) if (orbs[j].slot === k) arriving = true;
      if (has(k) && !arriving) drawDish(ctx, k, s, time, light);
      else drawLocked(ctx, s);
    }
    for (i = 0; i < shelfPos.length && i < S.shelf.length; i++) drawMini(ctx, shelfPos[i], S.shelf[i], time);
    /* 皿から玉へ飛ぶ星のつぶ */
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < flights.length; i++) {
      var f = flights[i];
      if (f.t < 0) continue;
      var u = f.t / f.dur, e = u * u * (3 - 2 * u);
      var x = f.x0 + (f.x1 - f.x0) * e, y = f.y0 + (f.y1 - f.y0) * e - Math.sin(u * Math.PI) * 60 * L.U, gr = 10 * L.U;
      ctx.drawImage(glow(f.col), x - gr, y - gr, gr * 2, gr * 2);
      var spr = grainSprite(f.col, f.heart ? 'heart' : 'ball'), gs = 5 * L.U;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(spr, x - gs, y - gs, gs * 2, gs * 2);
      ctx.globalCompositeOperation = 'lighter';
    }
    /* 新しい小皿・型を運んでくる光の玉 */
    for (i = 0; i < orbs.length; i++) {
      var o = orbs[i], q = o.t / o.dur, eq = q * q * (3 - 2 * q);
      var ox = o.x0 + (o.x1 - o.x0) * eq + Math.sin(q * 9) * 14 * L.U * (1 - q), oy = o.y0 + (o.y1 - o.y0) * eq;
      var orr = (16 + 6 * Math.sin(time * 9)) * L.U;
      ctx.drawImage(glow(o.col), ox - orr * 2, oy - orr * 2, orr * 4, orr * 4);
      ctx.drawImage(glow(C.WHITE), ox - orr * 0.7, oy - orr * 0.7, orr * 1.4, orr * 1.4);
    }
    /* 図鑑の点が灯ったとき・小皿が届いたときのきらきら */
    for (i = 0; i < sparkles.length; i++) {
      var sp = sparkles[i], v = sp.t / 1.2, rad = (sp.big ? 60 : 30) * L.U * (0.3 + v);
      ctx.globalAlpha = (1 - v) * (sp.big ? 1 : 0.8);
      ctx.drawImage(glow(sp.col), sp.x - rad, sp.y - 8 * L.U - rad, rad * 2, rad * 2);
      ctx.strokeStyle = css(mix(sp.col, C.WHITE, 0.5), (1 - v) * 0.8);
      ctx.lineWidth = 2 * L.U;
      ctx.beginPath(); ctx.arc(sp.x, sp.y - 8 * L.U, rad * 0.7, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 確認用 */
  CR._state = function () { return { slots: slots, shelf: shelfPos, flights: flights.length, orbs: orbs.length }; };
})();
