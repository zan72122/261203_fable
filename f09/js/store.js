/* f09 まんげきょう — what stays on the device, and what time it really is.
   Every game in this repository is served from the same origin, so all keys
   live under "f09:" and stay small. Debug: ?fresh clears, ?fast=N makes the kiln
   and the tides N times quicker, ?hour=H pretends the clock reads H o'clock.  */
(function () {
  'use strict';
  var K = window.K = window.K || {};
  var NS = 'f09:', TAU = Math.PI * 2, DEG = Math.PI / 180;
  var q = {}; location.search.slice(1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[decodeURIComponent(p[0])] = p[1] === undefined ? '1' : decodeURIComponent(p[1]); });
  K.Q = q;

  var ls = null;
  try { ls = window.localStorage; ls.setItem(NS + '_', '1'); ls.removeItem(NS + '_'); } catch (e) { ls = null; }
  function keys() { var out = []; if (!ls) return out; for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && k.indexOf(NS) === 0) out.push(k); } return out; }
  if (q.fresh && ls) keys().forEach(function (k) { ls.removeItem(k); });

  K.Store = {
    ok: !!ls,
    get: function (k) { try { var s = ls && ls.getItem(NS + k); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
    set: function (k, v) { try { if (ls) ls.setItem(NS + k, JSON.stringify(v)); return !!ls; } catch (e) { return false; } },
    del: function (k) { try { if (ls) ls.removeItem(NS + k); } catch (e) { /* nothing to do */ } },
    bytes: function () { var n = 0; keys().forEach(function (k) { n += k.length + (ls.getItem(k) || '').length; }); return n * 2; }
  };

  var FAST = q.fast ? Math.max(1, +q.fast || 60) : 1;
  var offset = 0;                                       // tests can move the clock forward

  function local() {
    var d = new Date(Date.now() + offset);
    if (q.hour !== undefined) { var h = +q.hour; d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); }
    return d;
  }
  // the sun over Japan (35.7°N, solar noon about 11:45 JST): good enough to know
  // morning from evening and how high the sun stands in any season
  function sun(d) {
    d = d || local();
    var start = new Date(d.getFullYear(), 0, 0), N = Math.floor((d - start) / 864e5);
    var decl = 23.44 * Math.sin(TAU * (284 + N) / 365) * DEG, lat = 35.7 * DEG;
    var h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600, H = (h - 11.75) * 15 * DEG;
    var alt = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H)) / DEG;
    return { alt: alt, am: h < 11.75, h: h, az: (h - 11.75) / 12 };   // az: -0.5 morning .. +0.5 evening
  }

  K.Time = {
    fast: FAST,
    KILN_MS: 600000 / FAST,            // the kiln: about ten minutes to fire and cool
    TIDE_MS: 44712000 / FAST,          // tides: 12 h 25 min
    GLOW_FILL: 180,                    // seconds of bright light to fill glow glass
    GLOW_TAU: 7200000 / FAST,          // afterglow fades with a two-hour time constant
    now: function () { return Date.now() + offset; },
    local: local,
    sun: sun,
    skip: function (ms) { offset += ms; }
  };
})();
