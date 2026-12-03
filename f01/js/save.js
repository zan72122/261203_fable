/* はなび — 遊んだ結果の保存（端末の localStorage）と、本物の時計・日付
   ・保存の名前は f02〜f12 とぶつからないよう hb.f01.save.v1
   ・保存がない／壊れているときは、最初からきれいに始まる
   ・確認用（大人用）の URL パラメータ: ?reset=1 保存を消す／?day=+3 日付を進める／?nosave=1 保存しない */
(function () {
  'use strict';
  var HB = window.HB;
  var SV = HB.save = {};
  var KEY = 'hb.f01.save.v1';
  var params = {};
  location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (m, k, v) { params[k] = decodeURIComponent(v); });
  SV.params = params;
  var dayOff = params.day ? (parseFloat(params.day) || 0) : 0;
  var noSave = params.nosave === '1';
  var store = null;
  try {
    store = window.localStorage;
    store.setItem('__hb_t', '1'); store.removeItem('__hb_t');
  } catch (e) { store = null; }
  if (params.reset === '1' && store) { try { store.removeItem(KEY); } catch (e) { /* 無視 */ } }

  SV.skew = 0;   /* 確認用：時間を進める（ミリ秒） */
  SV.now = function () { return Date.now() + dayOff * 86400000 + SV.skew; };
  /* その土地の暦での「何日目か」 */
  SV.dayOf = function (ms) { var d = new Date(ms); return Math.floor((ms - d.getTimezoneOffset() * 60000) / 86400000); };
  SV.today = function () { return SV.dayOf(SV.now()); };

  function defaults() {
    return {
      v: 1, created: SV.now(), lastSeen: 0, lastDay: -1, days: 0, launches: 0, crafted: 0, seq: 0,
      /* 案1 ほしをつめる */
      dish: { pink: 1, yellow: 1, aqua: 1 }, unlockDay: -1, unlockN: 0,
      sp: { gold: 0, silver: 0, heart: 0 }, shapes: [], zukan: [], shelf: [], mastery: {}, flowers: '', miles: 0,
      /* 案2 そらでへんしん */
      evo: { wave: 0, split: 0, rebloom: 0, W: 0, S: 0, R: 0 },
      cons: 0, cfill: 0, consDay: -1, consN: 0, milky: 0,
      /* 案5 よぞらのおもいで・ほしのこ */
      mem: [], memId: 1, trios: [], cycle: { n: 0, f: [0, 0, 0, 0, 0, 0, 0], sh: {}, t: 0 },
      lights: [], lightTotal: 0, nextHatch: 10, hatchDay: -1, kids: [],
      town: 0, reqDone: 0, seen: [], golden: 0, goldenAt: 0, todayDay: -1, moonDay: -1
    };
  }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function merge(d, s) {
    for (var k in d) {
      if (!d.hasOwnProperty(k) || !s.hasOwnProperty(k)) continue;
      var a = d[k], b = s[k];
      if (isObj(a) && isObj(b)) {
        /* 中身の決まった入れ物は1段だけ合わせる。あとから中身が増える入れ物（dish, mastery, sh）はそのまま */
        if (k === 'mastery' || k === 'sh' || k === 'dish') d[k] = b;
        else merge(a, b);
      } else if (Array.isArray(a) && Array.isArray(b)) d[k] = b;
      else if (typeof a === typeof b) d[k] = b;
    }
    if (isObj(s.cycle) && isObj(s.cycle.sh)) d.cycle.sh = s.cycle.sh;
    return d;
  }

  var S = defaults(), loaded = false;
  if (store && !noSave) {
    try {
      var raw = store.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.v === 1) { S = merge(defaults(), o); loaded = true; }
      }
    } catch (e) { S = defaults(); loaded = false; }
  }
  SV.S = S;
  SV.loaded = loaded;
  SV.canSave = !!store && !noSave;

  /* 開いたときの状態 */
  var today = SV.today();
  SV.firstEver = !loaded;
  SV.away = loaded && S.lastSeen ? Math.max(0, SV.now() - S.lastSeen) : 0;   /* 前に閉じてからのミリ秒 */
  SV.daysAway = loaded && S.lastDay >= 0 ? Math.max(0, today - S.lastDay) : 0;
  SV.newDay = S.lastDay !== today;                                          /* その日はじめて開いた（最初の1回も含む） */
  if (SV.newDay) { S.days++; S.lastDay = today; }

  var dirty = false, acc = 0, beat = 0;
  SV.dirty = function () { dirty = true; };
  SV.flush = function () {
    if (!SV.canSave) return;
    S.lastSeen = SV.now();
    try { store.setItem(KEY, JSON.stringify(S)); dirty = false; } catch (e) { /* いっぱいのときは何もしない */ }
  };
  SV.tick = function (dt) {
    acc += dt; beat += dt;
    if ((dirty && acc > 1.5) || beat > 20) { acc = 0; beat = 0; SV.flush(); }
  };
  /* 日付が変わったか（開いたままの日またぎ・ひさしぶりの再開） */
  SV.checkDay = function () {
    var t = SV.today();
    if (t === S.lastDay) return 0;
    var d = Math.max(1, t - S.lastDay);
    S.lastDay = t; S.days++; dirty = true;
    return d;
  };
  window.addEventListener('pagehide', SV.flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) SV.flush(); });
})();
