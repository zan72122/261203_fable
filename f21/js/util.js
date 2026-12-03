/* 湖の結氷 — 共通の小道具（数値・色・乱数） */
(function (g) {
  'use strict';
  var KO = g.KO = g.KO || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = KO.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeIn: function (t) { t = U.sat(t); return t * t * t; },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    easeOutBack: function (t) { t = U.sat(t); var c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    /* 減衰しながら目標値へ（フレーム時間に依存しない） */
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    dist: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); },
    wrapAngle: function (a) { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; },

    /* 再現性のある乱数 */
    rng: function (seed) {
      var s = seed >>> 0;
      var f = function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      f.range = function (a, b) { return a + (b - a) * f(); };
      f.int = function (a, b) { return a + Math.floor(f() * (b - a + 1)); };
      return f;
    },
    rand: function (a, b) { return a + (b - a) * Math.random(); },

    /* 1次元のなめらかなノイズ */
    noise1: function (x, seed) {
      var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      var a = U.hash(i + (seed || 0) * 131), b = U.hash(i + 1 + (seed || 0) * 131);
      return a + (b - a) * u;
    },
    hash: function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    noise2: function (x, y) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var h = function (a, b) { var v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
      var a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    },

    /* 色 [r,g,b] */
    rgb: function (c, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (c1, c2, t) { return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]; },
    mul: function (c, k) { return [c[0] * k, c[1] * k, c[2] * k]; },
    add: function (c1, c2, k) { return [c1[0] + c2[0] * k, c1[1] + c2[1] * k, c1[2] + c2[2] * k]; },
    clampc: function (c) { return [c[0] < 0 ? 0 : c[0] > 255 ? 255 : c[0], c[1] < 0 ? 0 : c[1] > 255 ? 255 : c[1], c[2] < 0 ? 0 : c[2] > 255 ? 255 : c[2]]; },
    hsl2rgb: function (h, s, l) {
      h = ((h % 360) + 360) % 360 / 360;
      var r, gg, b;
      if (s === 0) { r = gg = b = l; } else {
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        var f = function (t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
        r = f(h + 1 / 3); gg = f(h); b = f(h - 1 / 3);
      }
      return [r * 255, gg * 255, b * 255];
    },

    /* 3次元ベクトル（小さな配列） */
    v3: function (x, y, z) { return { x: x, y: y, z: z }; },
    norm3: function (v) { var l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1; v.x /= l; v.y /= l; v.z /= l; return v; },
    dot3: function (a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; },
    cross3: function (a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },
    /* 3枚の絵（夜明け前・朝焼け・朝）を時刻 tod（0〜2）でまぜて now に用意する */
    KF: function (list) {
      var now = U.makeCanvas(list[0].width, list[0].height);
      return {
        K: list, now: now, tod: -1,
        blend: function (tod, force) {
          if (!force && this.tod >= 0 && Math.abs(tod - this.tod) < 0.004) return false;
          this.tod = tod;
          var a = Math.min(1, Math.floor(tod)), b = a + 1, t = U.clamp(tod - a, 0, 1);
          if (tod >= 2) { a = 2; b = 2; t = 0; }
          var x = this.now.getContext('2d');
          x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
          x.globalCompositeOperation = 'copy'; x.drawImage(this.K[a], 0, 0);
          x.globalCompositeOperation = 'source-over';
          if (t > 0.001 && b !== a) { x.globalAlpha = t; x.drawImage(this.K[b], 0, 0); x.globalAlpha = 1; }
          return true;
        }
      };
    }
  };
})(window);
