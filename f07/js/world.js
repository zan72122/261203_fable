/* さくら まんかい — さくらの おか (端末に残る世界)
   保存 (localStorage)・日づけ・育つきまり・色の発見・花かご・アルバムの写真。絵は描かない。
   位置はすべて「木の根元からの横のずれ / 画面下の基準(gy)からの高さ」で持つ (画面の大きさが変わってもずれない)。 */
(function () {
  'use strict';
  var S = window.SAKURA;
  var Q = S.Q = S.Q || (function () { var o = {}; location.search.replace(/[?&]([^=&]+)=?([^&]*)/g, function (m, a, b) { o[a] = decodeURIComponent(b); }); return o; })();
  var KEY = 'f07.sakura.world.v1', PKEY = 'f07.sakura.photo.';
  var MAX_PHOTOS = 18, MAX_MARKS = 4, MAX_BEDS = 12, MAX_SAPS = 8;
  var CRAFT_AT = [2, 5, 9, 14];        /* 花かごの量: 花かんむり / くびかざり / ガーランド / しきもの */
  var PHOTO_W = 224;

  /* 苗木を植える場所 (木の根元からのずれ, gy からの高さ)。植える順 */
  S.SLOTS = [[-262, 664], [272, 658], [-420, 642], [432, 646], [-156, 702], [166, 706], [-548, 630], [552, 634]];

  /* ---------- 保存できるか ---------- */
  var store = null;
  try { var tk = '__f07t'; window.localStorage.setItem(tk, '1'); window.localStorage.removeItem(tk); store = window.localStorage; } catch (e) { store = null; }
  if (Q.nosave) store = null;
  function sget(k) { if (!store) return null; try { return store.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { if (!store) return false; try { store.setItem(k, v); return true; } catch (e) { return false; } }
  function sdel(k) { if (!store) return; try { store.removeItem(k); } catch (e) {} }

  /* ---------- 日づけ (端末の時計の「その土地の日」) ---------- */
  function today() {
    var d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) + (+(Q.day || 0));
  }

  function fresh(seed, day) {
    return {
      v: 1, seed: seed, born: day, last: day, days: 1, rounds: 0,
      prev: [-1, -1, -1], found: [], saplings: [], marks: [], beds: [], meadow: '',
      basket: 0, crafts: 0, album: [], nextId: 1
    };
  }

  var W = S.World = {
    stored: !!store, today: today(), data: null, dirty: false, saveT: 0, reveal: [], photos: {},
    SLOTS: S.SLOTS, CRAFT_AT: CRAFT_AT, MAX_MARKS: MAX_MARKS, MAX_PHOTOS: MAX_PHOTOS
  };

  W.load = function (defSeed) {
    var raw = Q.fresh ? null : sget(KEY), d = null;
    if (raw) { try { d = JSON.parse(raw); } catch (e) { d = null; } }
    if (!d || d.v !== 1) d = fresh(defSeed, W.today);
    W.data = d;
    W.shownCrafts = d.crafts;
    if (Q.fresh) { clearPhotos(); W.save(true); }
    return d;
  };
  W.save = function (now) {
    W.dirty = true;
    if (now) W.flush();
  };
  W.flush = function () {
    if (!W.dirty || !W.data) return;
    W.dirty = false;
    sset(KEY, JSON.stringify(W.data));
  };
  W.tick = function (dt) {
    W.saveT += dt;
    if (W.dirty && W.saveT > 0.8) { W.saveT = 0; W.flush(); }
  };
  W.reset = function (newSeed) {
    clearPhotos();
    W.data = fresh(newSeed, W.today);
    W.shownCrafts = 0;
    W.save(true);
  };
  function clearPhotos() {
    var d = W.data;
    if (d && d.album) for (var i = 0; i < d.album.length; i++) sdel(PKEY + d.album[i].id);
    if (store) {
      try { for (var k = store.length - 1; k >= 0; k--) { var key = store.key(k); if (key && key.indexOf(PKEY) === 0) store.removeItem(key); } } catch (e) {}
    }
    W.photos = {};
  }

  /* ---------- 段階 ---------- */
  /* 苗木: -1 たね / 0 芽 / 1 ふたば / 2 若木 / 3 花の木。1日に1段。その日のお世話で、その日の分がすぐ進む */
  W.sapStage = function (s, day) {
    day = day === undefined ? W.today : day;
    var st = day - s.planted + (s.cared === day ? 1 : 0);
    return st < 0 ? -1 : st > 3 ? 3 : st;
  };
  /* 花だん: 描いた次の日に 0 芽 / 1 つぼみ / 2 咲く */
  W.bedStage = function (b, day) {
    day = day === undefined ? W.today : day;
    var st = day - b.day - 1 + (b.cared === day ? 1 : 0);
    return st < 0 ? -1 : st > 2 ? 2 : st;
  };
  W.canCare = function (s) { return s.cared !== W.today && W.sapStage(s) < 3; };
  W.care = function (s) {
    if (!W.canCare(s)) return false;
    var before = W.sapStage(s);
    s.cared = W.today;
    var after = W.sapStage(s);
    s.seen = after;
    W.lastFound = after === 3 ? discoverFrom(s) : [];
    W.save();
    return after > before;
  };
  W.canCareBed = function (b) { return b.cared !== W.today && W.bedStage(b) >= 0 && W.bedStage(b) < 2; };
  W.careBed = function (b) {
    if (!W.canCareBed(b)) return false;
    b.cared = W.today; b.seen = W.bedStage(b); W.save();
    return true;
  };
  function discoverFrom(s) {
    var nw = [];
    for (var i = 0; i < s.cols.length; i++) if (W.data.found.indexOf(s.cols[i]) < 0) { W.data.found.push(s.cols[i]); nw.push(s.cols[i]); }
    return nw;
  }

  /* ---------- ひと晩 (日づけが進んだとき) ---------- */
  function rngOf(n) { return S.makeRng((n * 2654435761) >>> 0); }
  W.advance = function () {
    var d = W.data, t = W.today, i, rev = [];
    if (t > d.last) {
      /* 前の日の地面の形 → 花だん */
      for (i = d.marks.length - 1; i >= 0; i--) {
        var m = d.marks[i];
        if (m.day < t) {
          d.marks.splice(i, 1);
          if (!m.gone) d.beds.push({ type: m.type, x: m.x, y: m.y, s: m.s, rot: m.rot || 0, pts: m.pts, day: m.day, sd: m.sd || m.id, cared: -1, seen: -9 });
        }
      }
      /* 咲いた花だんから、種が丘のあちこちへ (日の数だけ。長く開かなくても最大40日ぶん) */
      var from = Math.max(d.last + 1, t - 40);
      for (var day = from; day <= t; day++) {
        for (i = 0; i < d.beds.length; i++) {
          var b = d.beds[i];
          if (W.bedStage(b, day) < 2) continue;
          var r = rngOf(day * 131 + b.sd);
          var n = 1 + r.int(2);
          for (var q = 0; q < n; q++) meadowAdd(b.x + r.range(-160, 160), b.y + r.range(-60, 50), TYPE_SPECIES[b.type], 1);
        }
      }
      /* 花だんが多すぎたら、古いものは花畑にとけこむ */
      while (d.beds.length > MAX_BEDS) {
        var ob = d.beds.shift();
        for (var a = -1; a <= 1; a++) for (var c = -1; c <= 1; c++) meadowAdd(ob.x + a * 40, ob.y + c * 18, TYPE_SPECIES[ob.type], 2);
      }
      d.days++;
      d.last = t;
    }
    /* 変わったもの (「おはよう」で光らせる) */
    for (i = 0; i < d.saplings.length; i++) {
      var s = d.saplings[i], st = W.sapStage(s);
      if (st !== s.seen) {
        if (s.seen !== -9 || st >= 0) rev.push({ kind: 'sap', ref: s, from: s.seen, to: st });
        if (st === 3) { var nw = discoverFrom(s); if (nw.length) rev.push({ kind: 'found', ref: s, cols: nw }); }
        s.seen = st;
      }
    }
    for (i = 0; i < d.beds.length; i++) {
      var bd = d.beds[i], bs = W.bedStage(bd);
      if (bs !== bd.seen) { rev.push({ kind: 'bed', ref: bd, from: bd.seen, to: bs }); bd.seen = bs; }
    }
    W.reveal = rev;
    W.save(true);
    return rev;
  };

  /* ---------- 花畑のこまかな野の花 (28x8 のます目、1ます = 種類*4 + こさ) ---------- */
  var MC = 28, MR = 8;
  var TYPE_SPECIES = S.TYPE_SPECIES = { ring: 0, heart: 1, line: 2, mound: 3, sakura: 4 };   /* 0 たんぽぽ 1 れんげ 2 すみれ 3 なのはな 4 しろつめくさ */
  W.MC = MC; W.MR = MR;
  function mcell(rx, ry) {
    var cx = Math.floor((rx + 700) / 50), cy = Math.floor((ry - 612) / 28);
    if (cx < 0 || cx >= MC || cy < 0 || cy >= MR) return -1;
    return cy * MC + cx;
  }
  function meadowArr() {
    var m = W.data.meadow || '', a = [];
    for (var i = 0; i < MC * MR; i++) a.push(i < m.length ? m.charCodeAt(i) - 48 : 0);
    return a;
  }
  function meadowAdd(rx, ry, sp, n) {
    var c = mcell(rx, ry); if (c < 0) return;
    var a = meadowArr(), v = a[c], spc = v >> 2, den = v & 3;
    if (den === 0) spc = sp;
    den = Math.min(3, den + n);
    a[c] = spc * 4 + den;
    var s = '';
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(48 + a[i]);
    W.data.meadow = s;
  }
  W.meadow = function () { return meadowArr(); };

  /* ---------- 色の発見と苗木 (案1) ---------- */
  /* colors: 区分ごとのこの回の色 (0〜3)。新しく見つかった色 (最大3つ) と、植わった苗木を返す */
  W.endRound = function (colors) {
    var d = W.data, cand = [], a;
    var allDiff = colors[0] !== colors[1] && colors[1] !== colors[2] && colors[0] !== colors[2];
    if (allDiff) cand.push({ c: 10, area: 1 });
    for (a = 0; a < 3; a++) if (d.prev[a] >= 0 && d.prev[a] !== colors[a]) cand.push({ c: S.mixColor(d.prev[a], colors[a]), area: a });
    for (a = 0; a < 3; a++) cand.push({ c: colors[a], area: a });
    var out = [], seen = {};
    for (var i = 0; i < cand.length && out.length < 3; i++) {
      var c = cand[i].c;
      if (seen[c] || d.found.indexOf(c) >= 0) continue;
      seen[c] = 1; out.push(cand[i]);
    }
    d.prev = colors.slice();
    d.rounds++;
    for (i = 0; i < out.length; i++) { d.found.push(out[i].c); out[i].sap = W.plant(out[i].c, W.today); }
    W.save(true);
    return out;
  };
  W.freeSlot = function () {
    var used = {}, d = W.data;
    for (var i = 0; i < d.saplings.length; i++) used[d.saplings[i].slot] = 1;
    for (i = 0; i < S.SLOTS.length; i++) if (!used[i]) return i;
    return -1;
  };
  /* 苗木を植える。場所がなければ、育った苗木に花の色をふやす */
  W.plant = function (col, day) {
    var d = W.data, sl = W.freeSlot();
    if (sl >= 0) {
      var s = { slot: sl, cols: [col], planted: day, cared: -1, seen: -9, sd: d.nextId++ };
      s.seen = W.sapStage(s);
      d.saplings.push(s); W.save();
      return s;
    }
    var best = null;
    for (var i = 0; i < d.saplings.length; i++) {
      var t = d.saplings[i];
      if (t.cols.length < 3 && t.cols.indexOf(col) < 0 && (!best || W.sapStage(t) > W.sapStage(best) || (W.sapStage(t) === W.sapStage(best) && t.cols.length < best.cols.length))) best = t;
    }
    if (best) { best.cols.push(col); W.save(); }
    return best;
  };
  /* 丘の品種 (咲いている木の色の数。大きな木のいつもの色もかぞえる) */
  W.varieties = function () {
    var set = { 0: 1 }, n = 1, d = W.data;
    for (var i = 0; i < d.saplings.length; i++) {
      var s = d.saplings[i]; if (W.sapStage(s) < 3) continue;
      for (var j = 0; j < s.cols.length; j++) if (!set[s.cols[j]]) { set[s.cols[j]] = 1; n++; }
    }
    return n;
  };
  /* さくらんぼの種 → あした芽が出る。色は花が咲くまでのおたのしみ (まだ見つけていない色が出やすい) */
  W.plantSeed = function (rng) {
    if (W.freeSlot() < 0) return null;
    var d = W.data, pool = [];
    for (var c = 0; c < 11; c++) { pool.push(c); if (d.found.indexOf(c) < 0) { pool.push(c); pool.push(c); } }
    var s = W.plant(pool[rng.int(pool.length)], W.today + 1);
    return s;
  };

  /* ---------- 地面の形 (案4) ---------- */
  W.addMark = function (m) {
    var d = W.data, removed = null;
    m.id = d.nextId++; m.day = W.today; m.sd = m.id;
    var live = d.marks.filter(function (x) { return !x.gone; });
    if (live.length >= MAX_MARKS) { removed = live[0]; d.marks.splice(d.marks.indexOf(removed), 1); }
    d.marks.push(m);
    W.save();
    return removed;
  };
  W.removeMark = function (m) {
    var d = W.data, i = d.marks.indexOf(m);
    if (i >= 0) d.marks.splice(i, 1);
    W.save();
  };
  /* 花かご。新しくできたかざりの番号 (0〜3) を返す。なければ -1 */
  W.addBasket = function (n) {
    var d = W.data, made = -1;
    d.basket += n;
    while (d.crafts < CRAFT_AT.length && d.basket >= CRAFT_AT[d.crafts]) { made = d.crafts; d.crafts++; }
    W.save(true);
    return made;
  };

  /* ---------- アルバムの写真 (自分で描いた画面を縮めて、1画素=1文字で保存) ---------- */
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function encode(src) {
    var w = PHOTO_W, h = Math.max(60, Math.round(w * src.height / src.width));
    var c = S.makeCanvas(w, h), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, src.width, src.height, 0, 0, w, h);
    var dd = x.getImageData(0, 0, w, h).data, codes = [], parts = [];
    for (var yy = 0, p = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++, p += 4) {
        var o = (BAYER[(xx & 3) + (yy & 3) * 4] - 7.5) * 0.55;
        var r = Math.round((dd[p] + o) * 31 / 255), g = Math.round((dd[p + 1] + o) * 31 / 255), b = Math.round((dd[p + 2] + o) * 31 / 255);
        r = r < 0 ? 0 : r > 31 ? 31 : r; g = g < 0 ? 0 : g > 31 ? 31 : g; b = b < 0 ? 0 : b > 31 ? 31 : b;
        codes.push(0x800 + (r << 10 | g << 5 | b));
        if (codes.length >= 4096) { parts.push(String.fromCharCode.apply(null, codes)); codes = []; }
      }
    }
    if (codes.length) parts.push(String.fromCharCode.apply(null, codes));
    return { w: w, h: h, str: parts.join(''), canvas: c };
  }
  function decode(str, w, h) {
    var c = S.makeCanvas(w, h), x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
    for (var i = 0, p = 0; i < w * h; i++, p += 4) {
      var v = (i < str.length ? str.charCodeAt(i) : 0x800) - 0x800;
      d[p] = ((v >> 10) & 31) * 8.226; d[p + 1] = ((v >> 5) & 31) * 8.226; d[p + 2] = (v & 31) * 8.226; d[p + 3] = 255;
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  W.addPhoto = function (src) {
    var d = W.data, e = encode(src), id = d.nextId++;
    var item = { id: id, day: W.today, w: e.w, h: e.h };
    d.album.push(item);
    W.photos[id] = e.canvas;
    while (d.album.length > MAX_PHOTOS) dropPhoto(1);
    /* 入りきらないときは古い写真から手ばなす (はじめの1枚は残す) */
    var ok = sset(PKEY + id, e.str);
    while (!ok && d.album.length > 2) { dropPhoto(1); ok = sset(PKEY + id, e.str); }
    W.save(true);
    return item;
  };
  W.dropPhotoById = function (id) { for (var i = 0; i < W.data.album.length; i++) if (W.data.album[i].id === id) { dropPhoto(i); W.save(true); return; } };
  W.refreshDay = function () { W.today = today(); };
  function dropPhoto(i) { var it = W.data.album.splice(i, 1)[0]; if (it) { sdel(PKEY + it.id); delete W.photos[it.id]; } }
  W.photo = function (item) {
    if (W.photos[item.id]) return W.photos[item.id];
    var str = sget(PKEY + item.id);
    if (!str) return null;
    W.photos[item.id] = decode(str, item.w, item.h);
    return W.photos[item.id];
  };

  /* 画面座標 ⇄ おかの座標 */
  W.anchor = { tx: 0, gy: 0, VW: 1112, VH: 834 };
  W.toScreen = function (rx, ry) { return [rx + W.anchor.tx, ry + W.anchor.gy]; };
  W.toRel = function (x, y) { return [x - W.anchor.tx, y - W.anchor.gy]; };
  W.slotPos = function (slot) {
    var A = W.anchor, s = S.SLOTS[slot];
    return [S.clamp(A.tx + s[0], 44, A.VW - 44), A.gy + s[1]];
  };

  document.addEventListener('visibilitychange', function () { if (document.hidden) W.flush(); });
  window.addEventListener('pagehide', function () { W.flush(); });
})();
