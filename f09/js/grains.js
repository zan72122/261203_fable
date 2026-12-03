/* f09 まんげきょう — every kind of grain has a key that says what it is made of:
   shape | tints | motif inside | radius | generation | flags
   flags: pal (from the shelf, never runs out), base (was in the wheel from the
   start), sea (sea glass), glow (glow-in-the-dark), fz (made in the kiln),
   tre (a treasure), gold.  Sprites are painted the first time they are needed. */
(function () {
  'use strict';
  var K = window.K;
  var list = [], byKey = {};

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function has(f, tok) { return ('.' + f + '.').indexOf('.' + tok + '.') >= 0; }
  function keyOf(d) { return [d.s, d.t.join(','), d.m || '', (+d.r).toFixed(3), d.g | 0, d.f || ''].join('|'); }
  function parse(key) { var p = key.split('|'); return { s: p[0], t: p[1].split(','), m: p[2] || null, r: +p[3], g: +p[4] || 0, f: p[5] || '' }; }

  function make(key) {
    var d = parse(key);
    if (!K.SHAPE[d.s]) d.s = 'bead';
    var sh = K.SHAPE[d.s];
    return { id: list.length, key: key, d: d, r: d.r, reach: d.r * sh[0], seed: hash(key),
             glow: has(d.f, 'glow'), sea: has(d.f, 'sea'), pal: has(d.f, 'pal'), tre: has(d.f, 'tre'), base: has(d.f, 'base'),
             spr: [null, null, null], k: 0 };
  }

  var Kinds = K.Kinds = {
    list: list, keyOf: keyOf, parse: parse, has: has,
    id: function (key) {
      var i = byKey[key];
      if (i === undefined) { var kd = make(key); i = kd.id; list.push(kd); byKey[key] = i; }
      return i;
    },
    get: function (i) { return list[i]; },
    byKey: function (key) { return list[Kinds.id(key)]; },
    // the picture of one kind at one stage of wear, for the current scale
    sprite: function (kd, stage, k) {
      if (kd.k !== k) { kd.spr = [null, null, null]; kd.k = k; }
      if (kd.sea) stage = 0;                             // sea glass is already as worn as glass gets
      return kd.spr[stage] || (kd.spr[stage] = K.paintKind(kd, stage, k));
    }
  };
  K.wearStage = function (w) { return w < 1 ? 0 : w < 3 ? 1 : 2; };

  /* ---- keys for the things the child can get ---- */
  K.palKey = function (si, ci) {
    var sp = K.PSHAPES[si], c = K.PCOLORS[ci], t = [c];
    if (sp[0] === 'flower') t.push(ci === 2 ? '#ff8a1c' : '#ffe14a');
    return keyOf({ s: sp[0], t: t, r: sp[1], f: 'pal' });
  };
  K.seaKey = function (i) { return keyOf({ s: 'seaglass', t: [K.SEA[i][0]], r: 0.044, f: 'sea' }); };
  K.GLOW_KEY = keyOf({ s: 'glowbead', t: ['#e2f4e6'], r: 0.04, f: 'glow' });
  K.treasureKey = function (i) {
    var g = K.TREASURES[i].grain; if (!g) return null;
    return keyOf({ s: g.s, t: g.t, r: g.r, f: 'tre' + (g.f ? '.' + g.f : '') });
  };
  K.baseKey = function (spec) { return keyOf({ s: spec[0], t: spec[1].split('|'), r: spec[2], f: 'base' }); };

  /* ---- the kiln: two grains melt into one (fire-polished, so never frosted) ---- */
  var MOTIF = { star: 1, heart: 1, flower: 1, moon: 1, tri: 1, drop: 1, diamond: 1 };
  K.fuse = function (ka, kb) {
    var a = parse(ka), b = parse(kb), same = ka === kb, t = a.t.slice(), i;
    if (a.s === 'flower' && a.t.length > 1 && b.s !== 'flower') t = [a.t[0]];
    for (i = 0; i < b.t.length; i++) if (t.indexOf(b.t[i]) < 0) t.push(b.t[i]);
    t = t.slice(0, has(a.f, 'tre') || has(b.f, 'tre') ? 6 : 4);
    var m = a.m;
    if (!same) { if (MOTIF[b.s] && b.s !== a.s) m = b.s; else if (b.m) m = b.m; }
    var r = same ? Math.min(0.064, a.r * 1.22) : Math.min(0.06, Math.max(a.r, b.r) * 1.06);
    var f = ['fz']; if (has(a.f, 'glow') || has(b.f, 'glow')) f.push('glow'); if (has(a.f, 'gold') || has(b.f, 'gold')) f.push('gold');
    var s = a.s === 'pebble' ? 'seaglass' : a.s;
    return keyOf({ s: s, t: t, m: m, r: r, g: Math.min(3, Math.max(a.g, b.g) + 1), f: f.join('.') });
  };

  /* ---- reading what a grain is, for the secrets ---- */
  var PIDX = {}; K.PCOLORS.forEach(function (c, i) { PIDX[c] = i; });
  K.palIndex = function (hex) { return PIDX[hex] === undefined ? -1 : PIDX[hex]; };
  var BLUE = { '#35c8f0': 1, '#2f5cf0': 1, '#9fd6e6': 1, '#2f56c8': 1 };
  K.isBlue = function (kd) { return kd.d.t.every(function (c) { return BLUE[c]; }); };
  K.isShape = function (kd, s) { return kd.d.s === s || kd.d.m === s; };
})();
