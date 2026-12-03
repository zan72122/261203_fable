// f15 ふうせん — 小さな道具
'use strict';

const TAU = Math.PI * 2;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function smoothstep(a, b, v) { return smooth01((v - a) / (b - a)); }
function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
// なめらかな最大値（ふくらみの根もとの、くびれへのつながりに使う）
function smax(a, b, k) {
  const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
  return lerp(a, b, h) + k * h * (1 - h);
}

// 決まった種から同じ乱数列（毎回同じ木目・同じしわにするため）
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const rnd = Math.random;
function rr(a, b) { return a + (b - a) * Math.random(); }

// 色: [r,g,b] 0..255
function mix(c1, c2, t) {
  return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];
}
function rgba(c, a) {
  return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a === undefined ? 1 : a.toFixed(3)) + ')';
}
function rgb(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
function scaleC(c, k) { return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)]; }
// 色の濃さ: ゴムが厚いほど光を吸って濃く・暗くなる（ベール則のまね）
function absorb(c, thick) {
  // 白い光がゴムを通るときの色。各成分の吸収率 = 1 - c/255
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const tr = Math.max(0.02, c[i] / 255);
    out[i] = 255 * Math.pow(tr, thick);
  }
  return out;
}

function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

// 点列をなめらかに閉じたパスにする（中点を通る2次曲線）
function smoothClosedPath(ctx, pts, n) {
  n = n || (pts.length >> 1);
  let px = pts[(n - 1) * 2], py = pts[(n - 1) * 2 + 1];
  let qx = pts[0], qy = pts[1];
  ctx.moveTo((px + qx) * 0.5, (py + qy) * 0.5);
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2], y = pts[i * 2 + 1];
    const j = (i + 1) % n;
    const nx = pts[j * 2], ny = pts[j * 2 + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) * 0.5, (y + ny) * 0.5);
  }
  ctx.closePath();
}
function smoothOpenPath(ctx, pts, n) {
  n = n || (pts.length >> 1);
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 1; i < n - 1; i++) {
    const x = pts[i * 2], y = pts[i * 2 + 1];
    const nx = pts[i * 2 + 2], ny = pts[i * 2 + 3];
    ctx.quadraticCurveTo(x, y, (x + nx) * 0.5, (y + ny) * 0.5);
  }
  ctx.lineTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
}
