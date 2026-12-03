// f15 ふうせん — ゴム風船の形・ふくらみ・質感（素の Canvas 2D）
'use strict';

// ---- ふうせんの種類 --------------------------------------------------------
// shape: round / long / heart。print: dots / face / confetti
const BTYPES = [
  { id: 'red',    shape: 'round', color: [214, 28, 44],   pmax: 1.12, stroke: 1 / 15 },
  { id: 'face',   shape: 'round', color: [255, 196, 22],  pmax: 1.12, stroke: 1 / 15, print: 'face' },
  { id: 'dots',   shape: 'round', color: [40, 170, 80],   pmax: 1.12, stroke: 1 / 15, print: 'dots' },
  { id: 'long',   shape: 'long',  color: [36, 104, 226],  pmax: 1.09, stroke: 1 / 11 },
  { id: 'heart',  shape: 'heart', color: [255, 92, 150],  pmax: 1.10, stroke: 1 / 14 },
  { id: 'clear',  shape: 'round', color: [236, 242, 248], pmax: 1.12, stroke: 1 / 15, print: 'confetti', clear: true },
];

// 大きさの基準（画面の高さ U に対する比）
const RND = {
  r0: 0.058,       // ゴムがのびていないときの大きさ（同じ体積の球の半径）
  Rfull: 0.300,    // いっぱいのときの半径
  aDef: 0.064, bDef: 0.084, // しぼんでぺたんこのときの幅・長さの半分
};
const LONG = { rL: 0.047, rt: 0.017, L0: 0.30, Lfull: 0.66, stretch: 2.5 };

const NB = 34;  // 体の片側の点の数
const NN = 7;   // 首の片側の点の数
const NPTS = (NB + NN) * 2;

// 窓からの光（左上・少し奥）
const LIGHT = { x: -0.62, y: -0.78 };

// 中の気圧（ゴムが押し返す強さ）: のび λ に対して
// 新フック膜: 1/λ - 1/λ^7（λ≈1.38 で山）＋ のびきると硬くなる
function rubberPressure(lam) {
  if (lam <= 1) return 0;
  const nh = 1 / lam - 1 / Math.pow(lam, 7);
  const st = 1 + 1.7 * Math.pow(lam / 4.8, 6);
  return nh * st;
}

class Balloon {
  constructor(type) {
    this.type = type;
    this.p = 0;         // 中の空気の量（1 = いっぱい）
    this.disp = 0;      // 見た目の大きさ（ばねで追いかける）: 半径の比
    this.dispV = 0;
    this.pre = 1;       // 一度のびたゴムは少しゆるむ（再利用したとき）
    this.ax = 0; this.ay = 0; // 首の口（またはむすび目）の画面位置
    this.k = 1;         // 画面の倍率（U*遠近）
    this.ang = 0;       // 軸の向き（0 = 上向き、時計回り +）
    this.sway = 0; this.swayV = 0;
    this.droop = 1; this.droopV = 0;  // しぼんでいるときのくたっとした曲がり
    this.droopSide = Math.random() < 0.5 ? -1 : 1;
    this.sq = 0; this.sqV = 0;        // 縦横のぷるぷる
    this.bumps = [];                  // 内側から押されたところのふくらみ
    this.spin = Math.random() * TAU;  // 軸まわりの回転（もようが回る）
    this.spinV = 0;
    this.attached = false;            // ノズルにはまっている
    this.tied = false; this.tieT = 0; // むすぶ動き 0..1
    this.openNeck = false;            // 口が開いて空気が出ている
    this.lying = false;               // 箱の中でねている
    this.alpha = 1;
    this.parts = [];                  // 中を動く空気のつぶ
    this.confetti = null;
    if (type.print === 'confetti') this.makeConfetti();
    this.loc = new Float32Array(NPTS * 2);
    this.scr = new Float32Array(NPTS * 2);
    this.bend = new Float32Array(26 * 3);
    this.sh = {};
    this.wr = this.makeWrinkles();
    this.computeShape();
  }

  // ---- 空気の量 → 形のパラメータ ----
  // 体積 p から 同じ体積の球の半径の比 rr を出す
  static radiusOf(type, p) {
    if (type.shape === 'long') return Math.cbrt(Math.max(0, p));
    return Math.cbrt(Math.max(0, p));
  }
  get lam() { return this.sh.lam || 1; }
  // 中の気圧（ふくらませるときの手ごたえ）
  pressure() {
    const t = this.type;
    if (t.shape === 'long') {
      const p = this.p;
      if (p < 0.004) return 0;
      // ふくらみ始めに山、そのあとは一定の圧で先へ先へとのびる
      const init = 0.62 * Math.exp(-Math.pow((p - 0.03) / 0.03, 2));
      const plateau = 0.42 * smoothstep(0.0, 0.05, p);
      const stiff = 0.9 * Math.pow(Math.max(0, p - 0.92) / 0.2, 2);
      return Math.max(init, plateau) + stiff;
    }
    const r = RND.Rfull * Math.cbrt(Math.max(0, this.p));
    return rubberPressure(r / (RND.r0 * this.pre));
  }

  computeShape() {
    const t = this.type, sh = this.sh;
    const rr = Math.max(0, this.disp); // 半径の比（体積 = rr^3）
    const p = rr * rr * rr;
    sh.p = p;
    if (t.shape === 'long') this.shapeLong(p, rr);
    else this.shapeRound(p, rr);
    this.buildLocal();
  }

  shapeRound(p, rr) {
    const sh = this.sh;
    const r0 = RND.r0 * this.pre;
    const p0 = Math.pow(r0 / RND.Rfull, 3);
    let a, b, e, lam, fill;
    if (p < p0) {
      fill = p / p0;
      const f = smooth01(fill);
      a = lerp(RND.aDef * this.pre, r0 * 0.86, f);
      b = lerp(RND.bDef * this.pre, r0 * 1.34, f);
      e = 0.2; lam = 1;
    } else {
      fill = 1;
      const r = RND.Rfull * rr;
      lam = r / r0;
      const over = smoothstep(1.0, 1.12, p);
      const asp = 1.1 + 0.45 * Math.exp(-(lam - 1) / 1.0) + 0.07 * over;
      a = r * Math.pow(asp, -1 / 3);
      b = r * Math.pow(asp, 2 / 3);
      e = 0.06 + 0.12 * Math.exp(-(lam - 1) / 1.4) + 0.03 * over;
    }
    sh.a = a; sh.b = b; sh.e = e; sh.lam = lam; sh.fill = fill;
    sh.pt = 0.20 + 0.06 * (1 - smoothstep(1, 3, lam)); // 根もとのとがり
    const gl = smoothstep(1.0, 2.6, lam);
    sh.gloss = gl;                        // つや
    sh.wrink = 1 - smoothstep(0.0, 1.5, lam - 1 + fill * 0.3);
    sh.nl = 0.046 + 0.012 * gl;           // 首の長さ
    sh.nw = 0.0125 + 0.002 * gl;          // 首の太さ（半分）
    sh.fk = 0.018 + 0.034 * gl;           // 首から体へのつながりのなめらかさ
    sh.yc = sh.nl + b;                    // 体の中心（口からの高さ）
    sh.top = sh.nl + 2 * b;
    sh.droopT = 1 - smoothstep(0.15, 0.95, fill);
  }

  shapeLong(p, rr) {
    const sh = this.sh;
    const pre = this.pre;
    const L = LONG;
    const over = Math.max(0, p - 1);
    const rb = L.rL * (0.25 + 0.75 * Math.pow(smoothstep(0, 0.06, p), 0.6)) * (1 + over * 0.5) * pre;
    const Lin = Math.max(rb * 2 * smoothstep(0, 0.02, p), p * L.Lfull + over * 0.25);
    const Lt = Math.max(0.018, L.L0 * pre - Math.min(p, 1.2) * L.Lfull / L.stretch);
    sh.rb = rb; sh.Lin = Lin; sh.Lt = Lt;
    sh.a = Math.max(rb, L.rt); sh.b = (Lin + Lt) * 0.5;
    sh.lam = 1 + 1.6 * smoothstep(0, 0.05, p);
    sh.fill = smoothstep(0, 0.02, p);
    sh.e = 0;
    const gl = smoothstep(0.0, 0.08, p);
    sh.gloss = gl;
    sh.wrink = 1 - gl;
    sh.nl = 0.042 + 0.008 * gl; sh.nw = 0.011 + 0.002 * gl; sh.fk = 0.012 + 0.012 * gl;
    sh.yc = sh.nl + Math.min(Lin, Lin + Lt) * 0.5;
    sh.top = sh.nl + Lin + Lt;
    sh.droopT = 1 - smoothstep(0.0, 0.5, p);
  }

  // 体の片側（右）の点を上から下へ。x>=0, y=口からの高さ
  buildLocal() {
    const t = this.type, sh = this.sh, loc = this.loc;
    const nwJ = sh.nw + sh.fk * 0.2;
    let k = 0;
    const R = new Float32Array(NB * 2);
    if (t.shape === 'long') {
      const tot = sh.Lin + sh.Lt;
      for (let i = 0; i < NB; i++) {
        const u = i / (NB - 1);
        const s = (1 - Math.cos(u * Math.PI)) * 0.5; // 両端で細かく
        const y = tot * (1 - s);                      // 先 → 根もと
        // ふくらんだ部分（根もとから Lin まで）
        let body;
        const rb = sh.rb;
        if (y < rb) { const q = y / rb; body = rb * Math.sqrt(Math.max(0, q * (2 - q))) ; }
        else if (y <= sh.Lin - rb) body = rb;
        else { const d = y - (sh.Lin - rb); body = Math.sqrt(Math.max(0, rb * rb - d * d)); }
        // しぼんだしっぽ
        let tail = 0;
        if (y < tot) {
          const rt = LONG.rt * this.pre;
          const d = y - (tot - rt);
          tail = d > 0 ? rt * Math.sqrt(Math.max(0, 1 - (d / rt) * (d / rt))) : rt;
        }
        let x = smax(body, tail, 0.018);
        if (y < 0.04) x = smax(x, nwJ, sh.fk);
        R[i * 2] = x; R[i * 2 + 1] = y + sh.nl;
      }
    } else {
      const a = sh.a, b = sh.b, e = sh.e, yc = sh.yc, pt = sh.pt;
      const heart = t.shape === 'heart' ? smoothstep(0.03, 0.42, sh.p) * 0.8 : 0;
      for (let i = 0; i < NB; i++) {
        const ps = (i / (NB - 1)) * Math.PI;
        const ct = Math.cos(ps), st = Math.sin(ps);
        let x = a * st * (1 + e * ct);
        if (ct < 0) x *= 1 - pt * Math.pow(-ct, 1.6);
        let y = yc + b * ct;
        if (heart > 0) {
          // ハート: 上がへこみ、下がとがる
          const hx = 16 * st * st * st;
          const hy = 13 * ct - 5 * Math.cos(2 * ps) - 2 * Math.cos(3 * ps) - Math.cos(4 * ps);
          const X = hx / 16 * a * 1.16;
          const Y = sh.nl + (hy + 17) / 29 * (2 * b * 0.93);
          x = lerp(x, X, heart); y = lerp(y, Y, heart);
        }
        if (y < yc) x = smax(x, nwJ, sh.fk);
        R[i * 2] = x; R[i * 2 + 1] = y;
      }
    }
    // ぷるぷる（縦横）とふくらみ（内側から押されたところ）
    const sq = this.sq;
    const yc = sh.yc;
    const bumps = this.bumps;
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      for (let i = 0; i < NB; i++) {
        const ii = s === 0 ? i : (NB - 1 - i);
        let x = R[ii * 2], y = R[ii * 2 + 1];
        // ぷるぷる: 根もと（y=nl）を固定して、上下にのびると横はちぢむ
        const yy = y - sh.nl;
        x *= 1 - sq * 0.5;
        y = sh.nl + yy * (1 + sq);
        if (bumps.length) {
          const sig = ii / (NB - 1);
          let d = 0;
          for (let j = 0; j < bumps.length; j++) {
            const bp = bumps[j];
            if (bp.side !== 0 && bp.side !== side && sig > 0.08) continue;
            const q = (sig - bp.s) / bp.w;
            d += bp.amp * Math.exp(-q * q);
          }
          if (d !== 0) {
            const dx = x, dy = y - yc;
            const l = Math.sqrt(dx * dx + dy * dy) || 1;
            const w = smoothstep(0, 0.25, sig > 0.5 ? (1 - sig) : 1);
            x += dx / l * d * w; y += dy / l * d * w;
          }
        }
        loc[k++] = x * side; loc[k++] = y;
        if (s === 0 && i === NB - 1) {
          // 首（右側を下へ）
          for (let n = 0; n < NN; n++) {
            const q = (n + 1) / NN;
            const yN = sh.nl * (1 - q);
            loc[k++] = this.neckW(q, nwJ); loc[k++] = yN;
          }
          // 左側の首（下から上へ）
          for (let n = NN - 1; n >= 0; n--) {
            const q = (n + 1) / NN;
            const yN = sh.nl * (1 - q);
            loc[k++] = -this.neckW(q, nwJ); loc[k++] = yN;
          }
        }
      }
    }
  }

  // 首の太さ: q=0 体とのつなぎ目, q=1 口
  neckW(q, nwJ) {
    const sh = this.sh;
    let w = lerp(nwJ, sh.nw * 0.92, smooth01(q * 1.4));
    if (this.attached && !this.tied) {
      // ノズルにかぶせた部分はノズルの太さにひろがる
      const nz = 0.019;
      w = lerp(w, nz, smoothstep(0.35, 0.75, q));
    }
    if (this.tied) {
      w = lerp(w, sh.nw * 0.55, smoothstep(0.2, 0.9, q) * this.tieT);
    }
    return w;
  }

  // しわ（しぼんだゴム）: 体の中の線をあらかじめ決めておく
  makeWrinkles() {
    const g = makeRng((Math.random() * 1e9) | 0);
    const list = [];
    for (let i = 0; i < 9; i++) {
      const u = (g() * 2 - 1) * 0.75;
      const v0 = -0.95 + g() * 0.4, v1 = v0 + 0.5 + g() * 1.0;
      list.push({ u: u, v0: v0, v1: Math.min(0.95, v1), bend: (g() - 0.5) * 0.5, lw: 0.4 + g() * 0.8, light: g() < 0.45 });
    }
    // 横じわ（首の近く）
    for (let i = 0; i < 4; i++) {
      const v = -0.95 + g() * 0.5;
      list.push({ h: true, v: v, u0: -0.6 + g() * 0.3, u1: 0.3 + g() * 0.4, bend: (g() - 0.5) * 0.3, lw: 0.5 + g() * 0.6, light: g() < 0.5 });
    }
    return list;
  }

  makeConfetti() {
    const cols = [[255, 70, 120], [255, 200, 40], [60, 170, 255], [120, 220, 90], [190, 110, 255], [255, 140, 40], [255, 255, 255]];
    this.confetti = [];
    for (let i = 0; i < 46; i++) {
      this.confetti.push({
        u: rr(-0.5, 0.5), v: rr(-0.95, -0.6), w: rr(-0.5, 0.5),
        vu: 0, vv: 0, vw: 0,
        rot: rr(0, TAU), vr: rr(-3, 3), flip: rr(0, TAU), vf: rr(-6, 6),
        c: cols[i % cols.length], round: i % 3 === 0,
        size: rr(0.75, 1.25), stick: Math.random() < 0.28 ? 0 : -1,
      });
    }
  }

  // ---- 曲がり（くたっとしたゴム）を入れて 画面へ ----
  computeBend() {
    const sh = this.sh, bt = this.bend;
    const L = Math.max(0.05, sh.top - sh.nl);
    const n = 25;
    const dr = this.droop * this.droopSide;
    let x = 0, y = sh.nl, a = 0;
    bt[0] = x; bt[1] = y; bt[2] = 0;
    for (let i = 1; i <= n; i++) {
      const s = i / n;
      let aa;
      if (this.type.shape === 'long') {
        // しっぽだけがたれる（ふくらんだ部分はほぼまっすぐ）
        const yIn = sh.Lin / L;
        const tailS = smoothstep(0, 0.3, s - yIn * 0.98);
        aa = dr * (1.9 * tailS + 0.7 * s * (1 - sh.fill * 0.7)) + 0.1 * this.droopSide * s * sh.fill;
      } else {
        aa = dr * (1.45 * smoothstep(0.0, 0.42, s) + 0.3 * s);
      }
      const am = (a + aa) * 0.5;
      x += Math.sin(am) * L / n;
      y += Math.cos(am) * L / n;
      a = aa;
      bt[i * 3] = x; bt[i * 3 + 1] = y; bt[i * 3 + 2] = a;
    }
  }
  // ローカル (x, y) → 曲げたあとのローカル
  bendPt(lx, ly, out) {
    const sh = this.sh;
    if (ly <= sh.nl || this.droop < 0.002) { out[0] = lx; out[1] = ly; out[2] = 0; return out; }
    const L = Math.max(0.05, sh.top - sh.nl);
    const f = clamp((ly - sh.nl) / L, 0, 1.2) * 25;
    let i = Math.floor(f); if (i > 24) i = 24;
    const fr = f - i;
    const bt = this.bend;
    const cx = lerp(bt[i * 3], bt[i * 3 + 3], fr);
    const cy = lerp(bt[i * 3 + 1], bt[i * 3 + 4], fr);
    const a = lerp(bt[i * 3 + 2], bt[i * 3 + 5], fr);
    out[0] = cx + lx * Math.cos(a);
    out[1] = cy - lx * Math.sin(a);
    out[2] = a;
    return out;
  }
  // ローカル → 画面
  toScreen(lx, ly, out) {
    this.bendPt(lx, ly, out);
    const A = this.ang + this.sway;
    const c = Math.cos(A), s = Math.sin(A), k = this.k;
    const x = out[0], y = out[1];
    out[0] = this.ax + k * (x * c + y * s);
    out[1] = this.ay + k * (x * s - y * c);
    out[2] = out[2] + A;
    return out;
  }
  project() {
    this.computeBend();
    const loc = this.loc, scr = this.scr, o = Balloon._tmp;
    for (let i = 0; i < NPTS; i++) {
      this.toScreen(loc[i * 2], loc[i * 2 + 1], o);
      scr[i * 2] = o[0]; scr[i * 2 + 1] = o[1];
    }
    // 光と影のための体のわく
    const sh = this.sh;
    let ycM = sh.yc;
    if (this.type.shape === 'long') ycM = sh.nl + (sh.Lin + sh.Lt * (1 - sh.fill)) * 0.5;
    this.toScreen(0, ycM, o);
    this.fcx = o[0]; this.fcy = o[1]; this.fang = o[2];
    let A = sh.a * (1 - this.sq * 0.5), B = sh.b * (1 + this.sq);
    if (this.type.shape === 'long') { A = sh.rb > LONG.rt ? lerp(LONG.rt, sh.rb, sh.fill) : LONG.rt; B = (sh.Lin + sh.Lt * (1 - sh.fill)) * 0.5 * (1 + this.sq); }
    if (this.type.shape === 'heart') A *= lerp(1, 1.1, smoothstep(0.03, 0.42, sh.p));
    this.fA = A * this.k; this.fB = B * this.k;
    const c = Math.cos(this.fang), s = Math.sin(this.fang);
    this.sA = Math.sqrt(this.fA * this.fA * c * c + this.fB * this.fB * s * s);
    this.sB = Math.sqrt(this.fA * this.fA * s * s + this.fB * this.fB * c * c);
  }
  // 体の中の点（球面の u,v: -1..1）を画面へ
  surf(u, v, out) {
    const sh = this.sh;
    let lx, ly;
    if (this.type.shape === 'long') {
      const rb = Math.max(sh.rb, LONG.rt);
      lx = u * rb; ly = sh.nl + sh.Lin * (v + 1) * 0.5;
    } else {
      lx = sh.a * u * (1 + sh.e * v);
      if (v < 0) lx *= 1 - sh.pt * Math.pow(-v, 1.6) * 0.8;
      lx *= 1 - this.sq * 0.5;
      ly = sh.nl + (sh.b * (v + 1)) * (1 + this.sq);
    }
    return this.toScreen(lx, ly, out);
  }

  hitTest(x, y, pad) {
    // 体のわくのだ円で判定（ゆるめ）
    const c = Math.cos(-this.fang), s = Math.sin(-this.fang);
    const dx = x - this.fcx, dy = y - this.fcy;
    const u = (dx * c - dy * s) / (this.fA + pad), v = (dx * s + dy * c) / (this.fB + pad);
    return u * u + v * v <= 1;
  }
}
Balloon._tmp = new Float32Array(3);

// ---- 色 ---------------------------------------------------------------------
function bodyColors(b) {
  const t = b.type, sh = b.sh;
  const st = smoothstep(1.0, 4.2, sh.lam); // のび具合
  const c = t.color;
  if (t.clear) {
    return {
      base: [232, 238, 246], alpha: lerp(0.62, 0.13, st),
      deep: [170, 185, 205], light: [255, 255, 255], glow: [255, 255, 255], glowA: 0.10,
    };
  }
  const deep = scaleC(absorb(c, 2.4), 0.78);
  const mid = mix(scaleC(absorb(c, 1.7), 0.8), absorb(c, 1.25), st);
  const light = mix(c, [255, 255, 255], 0.25 + 0.15 * st);
  const glow = mix(scaleC(c, 1.3), [255, 236, 200], 0.16);
  return { base: mid, alpha: lerp(1.0, 0.9, st), deep: deep, light: light, glow: glow, glowA: lerp(0.15, 0.78, st) };
}

// ---- 描く -------------------------------------------------------------------
const Latex = (function () {
  let dotSprite = null;
  function airDot() {
    if (dotSprite) return dotSprite;
    const c = makeCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    dotSprite = c; return c;
  }

  const o = new Float32Array(3), o2 = new Float32Array(3);

  function path(ctx, b) {
    ctx.beginPath();
    smoothClosedPath(ctx, b.scr, NPTS);
  }

  // 床の影（と、ゴムを通った色の光）
  function shadow(ctx, b, floorY, heightPx, scale) {
    const A = Math.max(b.fA, b.fB * 0.7);
    const h = Math.max(0, heightPx);
    const spread = 1 + h / (A * 3 + 1);
    const w = A * 1.05 * spread, hh = A * 0.22 * spread * (scale || 1);
    const al = clamp(0.32 / (spread * spread), 0, 0.32) * b.alpha;
    const x = b.fcx + h * 0.08;
    ctx.save();
    ctx.translate(x, floorY);
    ctx.scale(1, hh / w);
    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
    g.addColorStop(0, 'rgba(40,25,15,' + al.toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(40,25,15,' + (al * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(40,25,15,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-w, -w, w * 2, w * 2);
    ctx.restore();
    // 色のついた光（窓の光がゴムを通って床にうつる）
    if (!b.type.clear && b.sh.gloss > 0.3) {
      const col = bodyColors(b).glow;
      const ca = 0.16 * b.sh.gloss * b.alpha / spread;
      const gx = x + A * 0.75, gw = A * 0.75 * spread;
      ctx.save();
      ctx.translate(gx, floorY + hh * 0.2);
      ctx.scale(1, 0.24);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, gw);
      g.addColorStop(0, rgba(col, ca));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-gw, -gw, gw * 2, gw * 2);
      ctx.restore();
    }
  }

  function draw(ctx, b, opt) {
    opt = opt || {};
    const sh = b.sh, t = b.type;
    const col = bodyColors(b);
    const A = b.fA, B = b.fB;
    const cx = b.fcx, cy = b.fcy, fa = b.fang;
    const gloss = sh.gloss;
    const ga = b.alpha;
    if (ga <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = ga;

    // 1) 地の色
    path(ctx, b);
    ctx.fillStyle = rgba(col.base, col.alpha);
    ctx.fill();

    ctx.save();
    ctx.clip();

    // 2) 中身（紙ふぶき・空気のつぶ）— すきとおったふうせんのとき
    if (t.print === 'confetti') drawConfetti(ctx, b, false);

    // 3) もよう
    if (t.print === 'dots') drawDots(ctx, b);
    else if (t.print === 'face') drawFace(ctx, b);

    // 4) 陰影（ふちほど厚く見えて濃い）
    const lx = LIGHT.x, ly = LIGHT.y;
    const isLong = t.shape === 'long';
    path(ctx, b); // もように使ったパスを体の形にもどす
    ctx.save();
    ctx.translate(cx + lx * A * 0.22, cy + ly * B * 0.18);
    ctx.rotate(fa);
    ctx.scale(A, isLong ? B * 1.6 : B);
    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.18);
    if (t.clear) {
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.72, 'rgba(255,255,255,0.02)');
      g.addColorStop(0.92, rgba(col.deep, 0.22));
      g.addColorStop(1, rgba(col.deep, 0.5));
    } else {
      g.addColorStop(0, rgba(col.light, 0.5 * (0.4 + 0.6 * gloss)));
      g.addColorStop(0.36, rgba(col.light, 0.0));
      g.addColorStop(0.55, rgba(col.deep, 0.0));
      g.addColorStop(0.84, rgba(col.deep, 0.5));
      g.addColorStop(1.0, rgba(col.deep, 0.92));
    }
    ctx.fillStyle = g;
    ctx.fill(); // いまのパス（体の形）をこの空間のグラデーションで
    ctx.restore();

    // 5) ゴムを通った光（光と反対側が内からほんのり光る）
    if (col.glowA > 0.02) {
      ctx.save();
      ctx.translate(cx - lx * A * 0.36, cy - ly * B * 0.4);
      ctx.rotate(fa);
      ctx.scale(A * 0.88, (isLong ? B * 1.1 : B) * 0.7);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, rgba(col.glow, col.glowA * gloss));
      g.addColorStop(0.55, rgba(col.glow, col.glowA * 0.45 * gloss));
      g.addColorStop(1, rgba(col.glow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // 6) のびすぎると上の方が白っぽくにごる
    const over = smoothstep(0.97, 1.1, sh.p);
    if (over > 0 && !t.clear) {
      b.surf(0, 0.7, o);
      ctx.save();
      ctx.translate(o[0], o[1]);
      ctx.rotate(fa);
      ctx.scale(A * 0.95, B * 0.6);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(255,245,240,' + (0.32 * over).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,245,240,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // 6b) 首の近くはあまりのびず、ゴムが厚くて色が濃い
    if (!isLong && gloss > 0.1) {
      b.surf(0, -1.0, o); b.surf(0, -0.45, o2);
      const dd = Math.hypot(o2[0] - o[0], o2[1] - o[1]);
      ctx.save();
      ctx.translate(o[0], o[1]);
      ctx.rotate(fa);
      g = ctx.createLinearGradient(0, 0, 0, -dd);
      g.addColorStop(0, rgba(col.deep, (t.clear ? 0.25 : 0.42) * gloss));
      g.addColorStop(1, rgba(col.deep, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-A * 0.8, -dd, A * 1.6, dd + A * 0.05);
      ctx.restore();
      // てっぺんの小さな厚い点（型の先にできるゴムだまり）
      b.surf(0, 0.985, o);
      ctx.save();
      ctx.translate(o[0], o[1]);
      ctx.rotate(fa);
      ctx.scale(A * 0.06, A * 0.035);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, rgba(col.deep, (t.clear ? 0.3 : 0.45) * gloss));
      g.addColorStop(1, rgba(col.deep, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // 7) しわ（しぼんだゴム）
    if (sh.wrink > 0.02) drawWrinkles(ctx, b, col);

    // 8) 空気のつぶ（入ってきた空気がゴムを内から押す）
    if (b.parts.length) drawAir(ctx, b);

    // 9) 床の照り返し（下のふち、あたたかい色）
    if (gloss > 0.2) {
      ctx.save();
      ctx.translate(cx + b.sA * 0.12, cy + b.sB * 0.9);
      ctx.scale(b.sA * 0.7, b.sB * 0.22);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(255,214,160,' + (0.22 * gloss).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,214,160,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // 10) 窓のうつりこみ
    if (gloss > 0.05) drawReflection(ctx, b, gloss);
    else drawCreaseShine(ctx, b);

    ctx.restore(); // clip

    // 11) ふちのつや（ななめから見るほど光を返す）
    path(ctx, b);
    ctx.lineWidth = Math.max(1, A * 0.025);
    ctx.strokeStyle = t.clear ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,' + (0.07 + 0.1 * gloss).toFixed(3) + ')';
    ctx.stroke();
    ctx.lineWidth = Math.max(0.6, A * 0.008);
    ctx.strokeStyle = t.clear ? 'rgba(120,140,170,0.35)' : rgba(col.deep, 0.35);
    ctx.stroke();

    // 12) 首と口
    drawNeck(ctx, b, col);

    ctx.restore();
  }

  function drawDots(ctx, b) {
    // 球面上に点をならべる（フィボナッチ球）
    const n = 64;
    const sp = b.spin;
    const A = b.fA;
    const st = smoothstep(1.0, 4.2, b.sh.lam);
    ctx.fillStyle = 'rgba(255,255,255,' + lerp(0.72, 0.92, st).toFixed(3) + ')';
    for (let i = 0; i < n; i++) {
      const yy = 1 - (i + 0.5) / n * 2;
      const r = Math.sqrt(1 - yy * yy);
      const th = i * 2.39996 + sp;
      const xx = Math.cos(th) * r, zz = Math.sin(th) * r;
      if (zz < 0.08) continue;
      if (yy < -0.86) continue;
      b.surf(xx, yy, o);
      const rad = A * 0.085;
      // 正面からずれるほど、ふちの方向につぶれる
      const ang = Math.atan2(o[1] - b.fcy, o[0] - b.fcx);
      ctx.beginPath();
      ctx.ellipse(o[0], o[1], Math.max(0.5, rad * (0.25 + 0.75 * zz)), rad, ang, 0, TAU);
      ctx.fill();
    }
  }

  function drawFace(ctx, b) {
    const A = b.fA;
    const st = smoothstep(1.0, 4.2, b.sh.lam);
    const sp = Math.sin(b.spin) * 0.18; // 少しだけ回る
    ctx.fillStyle = 'rgba(40,25,20,' + lerp(0.75, 0.9, st).toFixed(3) + ')';
    // 目
    for (let s = -1; s <= 1; s += 2) {
      const u = s * 0.3 + sp, v = 0.2;
      const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
      b.surf(u, v, o);
      ctx.beginPath();
      ctx.ellipse(o[0], o[1], A * 0.06 * (0.4 + 0.6 * z), A * 0.11, b.fang, 0, TAU);
      ctx.fill();
      // ほっぺ
      b.surf(u * 1.55, -0.1, o2);
      ctx.save();
      ctx.fillStyle = 'rgba(255,120,90,0.28)';
      ctx.beginPath();
      ctx.ellipse(o2[0], o2[1], A * 0.1 * (0.3 + 0.7 * z), A * 0.06, b.fang, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // にっこり口
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const q = i / 14;
      const u = (q - 0.5) * 0.9 + sp;
      const v = -0.22 - Math.sin(q * Math.PI) * 0.2;
      b.surf(u, v, o);
      if (i === 0) ctx.moveTo(o[0], o[1]); else ctx.lineTo(o[0], o[1]);
    }
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(1, A * 0.05);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function drawConfetti(ctx, b) {
    const cf = b.confetti;
    if (!cf) return;
    const A = b.fA;
    const sz = Math.max(1.4, A * 0.055);
    for (let i = 0; i < cf.length; i++) {
      const p = cf[i];
      b.surf(p.u, p.v, o);
      const fl = Math.cos(p.flip);
      const sh = 0.75 + 0.25 * Math.sin(p.flip * 1.3 + p.rot);
      ctx.fillStyle = rgba(scaleC(p.c, sh), 0.95);
      ctx.save();
      ctx.translate(o[0], o[1]);
      ctx.rotate(p.rot);
      const s = sz * p.size;
      if (p.round) {
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.55, Math.max(0.4, s * 0.55 * Math.abs(fl)), 0, 0, TAU); ctx.fill();
      } else {
        ctx.fillRect(-s * 0.7, -s * 0.32 * Math.abs(fl), s * 1.4, Math.max(0.5, s * 0.64 * Math.abs(fl)));
      }
      ctx.restore();
    }
  }

  function drawAir(ctx, b) {
    const spr = airDot();
    const A = b.fA;
    for (let i = 0; i < b.parts.length; i++) {
      const p = b.parts[i];
      b.surf(clamp(p.u, -1, 1), clamp(p.v, -1, 1), o);
      const s = A * p.s;
      ctx.globalAlpha = p.a * b.alpha;
      ctx.drawImage(spr, o[0] - s, o[1] - s, s * 2, s * 2);
      // 動いたあと（すじ）
      if (!p.hit) {
        b.surf(clamp(p.u - p.vu * 0.035, -1, 1), clamp(p.v - p.vv * 0.035, -1, 1), o2);
        ctx.globalAlpha = p.a * b.alpha * 0.5;
        ctx.drawImage(spr, o2[0] - s * 0.8, o2[1] - s * 0.8, s * 1.6, s * 1.6);
      }
    }
    ctx.globalAlpha = b.alpha;
  }

  function drawWrinkles(ctx, b, col) {
    const w = b.sh.wrink;
    const A = b.fA;
    ctx.lineCap = 'round';
    const dark = rgba(col.deep, 0.32 * w), lite = 'rgba(255,255,255,' + (0.16 * w).toFixed(3) + ')';
    for (let i = 0; i < b.wr.length; i++) {
      const r = b.wr[i];
      ctx.beginPath();
      if (r.h) {
        for (let j = 0; j <= 5; j++) {
          const q = j / 5;
          const u = lerp(r.u0, r.u1, q), v = r.v + Math.sin(q * Math.PI) * r.bend;
          b.surf(u, v, o);
          if (j === 0) ctx.moveTo(o[0], o[1]); else ctx.lineTo(o[0], o[1]);
        }
      } else {
        for (let j = 0; j <= 6; j++) {
          const q = j / 6;
          const v = lerp(r.v0, r.v1, q), u = r.u + Math.sin(q * Math.PI) * r.bend * 0.4;
          b.surf(u, v, o);
          if (j === 0) ctx.moveTo(o[0], o[1]); else ctx.lineTo(o[0], o[1]);
        }
      }
      ctx.lineWidth = Math.max(0.6, A * (r.light ? 0.11 : 0.05) * r.lw);
      ctx.strokeStyle = r.light ? lite : dark;
      ctx.stroke();
    }
  }

  // しぼんだゴムのつや: しわの山に細い光
  function drawCreaseShine(ctx, b) {
    const A = b.fA;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 3; i++) {
      const u = -0.45 + i * 0.22;
      ctx.beginPath();
      for (let j = 0; j <= 4; j++) {
        const v = lerp(0.6 - i * 0.15, -0.2 - i * 0.2, j / 4);
        b.surf(u + Math.sin(j) * 0.04, v, o);
        if (j === 0) ctx.moveTo(o[0], o[1]); else ctx.lineTo(o[0], o[1]);
      }
      ctx.lineWidth = Math.max(0.6, A * 0.06 * (1 - i * 0.25));
      ctx.stroke();
    }
  }

  // 窓のうつりこみ（4まどの窓が丸い面にゆがんでうつる）
  function drawReflection(ctx, b, gloss) {
    const t = b.type;
    const A = b.fA, B = b.fB;
    const isLong = t.shape === 'long';
    const ga = clamp(gloss, 0, 1);
    ctx.save();
    if (isLong) {
      const rb = Math.max(b.sh.rb, LONG.rt);
      b.toScreen(0, b.sh.nl + b.sh.Lin * 0.55, o);
      // 軸に直角で、光のほうへ
      const nx = Math.cos(o[2]), ny = Math.sin(o[2]);
      const sg = (nx * LIGHT.x + ny * LIGHT.y) >= 0 ? 1 : -1;
      ctx.translate(o[0] + nx * sg * rb * b.k * 0.45, o[1] + ny * sg * rb * b.k * 0.45);
      ctx.rotate(o[2]);
      const w = A * 0.22, h = Math.max(A * 0.4, b.sh.Lin * b.k * 0.5);
      softBlob(ctx, 0, 0, w * 2.0, h * 0.7, 0.24 * ga);
      const gr = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.2, 'rgba(255,255,255,' + (0.85 * ga).toFixed(3) + ')');
      gr.addColorStop(0.47, 'rgba(255,255,255,' + (0.7 * ga).toFixed(3) + ')');
      gr.addColorStop(0.5, 'rgba(255,255,255,' + (0.25 * ga).toFixed(3) + ')');
      gr.addColorStop(0.53, 'rgba(255,255,255,' + (0.7 * ga).toFixed(3) + ')');
      gr.addColorStop(0.85, 'rgba(255,255,255,' + (0.55 * ga).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      roundRect(ctx, -w * 0.5, -h * 0.5, w, h, w * 0.5); ctx.fill();
      ctx.restore();
      return;
    }
    // 丸いふうせん: 左上
    const hx = b.fcx + LIGHT.x * 0.6 * b.sA, hy = b.fcy + LIGHT.y * 0.6 * b.sB;
    const S = Math.min(A, B);
    ctx.translate(hx, hy);
    ctx.rotate(-0.62 + b.sway * 0.3);
    // ぼんやりした大きな光
    softBlob(ctx, S * 0.04, S * 0.03, S * 0.5, S * 0.36, 0.2 * ga);
    // 窓（4まど）: 外がわのまどほど 球のふちで小さくつぶれる
    const pw = S * 0.15, ph = S * 0.12, gap = S * 0.024;
    const sc = [0.74, 0.9, 0.88, 1.0];
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const k = sc[r * 2 + c];
          const w = pw * k, h = ph * k;
          const x0 = c === 0 ? -w - gap * 0.5 : gap * 0.5;
          const y0 = r === 0 ? -h - gap * 0.5 : gap * 0.5;
          if (pass === 0) {
            ctx.fillStyle = 'rgba(255,255,255,' + (0.16 * ga).toFixed(3) + ')';
            roundRect(ctx, x0 - gap * 0.7, y0 - gap * 0.7, w + gap * 1.4, h + gap * 1.4, w * 0.5);
          } else {
            // 上のまどは空（白っぽい青）、下のまどは木々（ほんのり緑で少し暗い）
            const gr = ctx.createLinearGradient(x0, y0, x0 + w * 0.3, y0 + h);
            if (r === 0) {
              gr.addColorStop(0, 'rgba(255,255,255,' + (0.95 * ga).toFixed(3) + ')');
              gr.addColorStop(1, 'rgba(236,246,255,' + (0.72 * ga).toFixed(3) + ')');
            } else {
              gr.addColorStop(0, 'rgba(240,250,245,' + (0.78 * ga).toFixed(3) + ')');
              gr.addColorStop(0.7, 'rgba(214,238,206,' + (0.55 * ga).toFixed(3) + ')');
              gr.addColorStop(1, 'rgba(200,230,190,' + (0.4 * ga).toFixed(3) + ')');
            }
            ctx.fillStyle = gr;
            roundRect(ctx, x0, y0, w, h, w * 0.32);
          }
          ctx.fill();
        }
      }
    }
    ctx.restore();
    // 右のふちにそったうすい光（へやの明るい壁がうつる）
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.06 * ga).toFixed(3) + ')';
    ctx.lineWidth = S * 0.12;
    ctx.beginPath(); ctx.ellipse(b.fcx, b.fcy, b.sA * 0.86, b.sB * 0.88, 0, -0.75, 0.55); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.08 * ga).toFixed(3) + ')';
    ctx.lineWidth = S * 0.045;
    ctx.beginPath(); ctx.ellipse(b.fcx, b.fcy, b.sA * 0.89, b.sB * 0.9, 0, -0.6, 0.4); ctx.stroke();
    ctx.restore();
    // 右下のうすい第二のうつりこみ
    ctx.save();
    ctx.translate(b.fcx + b.sA * 0.5, b.fcy + b.sB * 0.52);
    ctx.rotate(0.7);
    softBlob(ctx, 0, 0, S * 0.14, S * 0.06, 0.14 * ga);
    ctx.restore();
  }

  function softBlob(ctx, x, y, rx, ry, a) {
    if (a <= 0.003) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
    g.addColorStop(0.6, 'rgba(255,255,255,' + (a * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 首: 厚いゴムなので色が濃い。口はくるっと巻いたふち
  function drawNeck(ctx, b, col) {
    const sh = b.sh, k = b.k;
    const neckCol = b.type.clear ? [200, 212, 228] : scaleC(absorb(b.type.color, 1.8), 0.85);
    // 首の部分を厚いゴムの色でぬる
    const scr = b.scr;
    ctx.beginPath();
    const i0 = NB - 2, i1 = NB + 2 * NN + 1;
    ctx.moveTo(scr[i0 * 2], scr[i0 * 2 + 1]);
    for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(scr[i * 2], scr[i * 2 + 1]);
    ctx.closePath();
    b.toScreen(-sh.nw, sh.nl * 0.5, o); b.toScreen(sh.nw, sh.nl * 0.5, o2);
    const ng = ctx.createLinearGradient(o[0], o[1], o2[0], o2[1]);
    const na = b.type.clear ? 0.45 : 0.92;
    ng.addColorStop(0, rgba(mix(neckCol, [255, 255, 255], 0.15), na));
    ng.addColorStop(0.45, rgba(neckCol, na));
    ng.addColorStop(1, rgba(scaleC(neckCol, 0.6), na));
    ctx.fillStyle = ng;
    ctx.fill();
    // 首の中央に縦のつや
    b.toScreen(-sh.nw * 0.35, sh.nl * 0.85, o);
    b.toScreen(-sh.nw * 0.35, sh.nl * 0.15, o2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(0.8, sh.nw * k * 0.35);
    ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(o2[0], o2[1]); ctx.stroke();
    // 首のしわ（横すじ）
    ctx.strokeStyle = rgba(scaleC(neckCol, 0.7), 0.45);
    ctx.lineWidth = Math.max(0.6, k * 0.0025);
    for (let i = 1; i <= 3; i++) {
      const y = sh.nl * (0.18 + i * 0.2);
      const w = b.neckW(1 - y / sh.nl, sh.nw + sh.fk * 0.2);
      b.toScreen(-w * 0.9, y, o); b.toScreen(w * 0.9, y + 0.002, o2);
      ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.quadraticCurveTo((o[0] + o2[0]) / 2, (o[1] + o2[1]) / 2 + k * 0.002, o2[0], o2[1]); ctx.stroke();
    }
    if (b.tied && b.tieT > 0.2) {
      // むすび目
      const tt = smoothstep(0.2, 1, b.tieT);
      b.toScreen(0, -0.004, o);
      const r = k * 0.016 * tt;
      ctx.save();
      ctx.translate(o[0], o[1]);
      ctx.rotate(o[2]);
      let g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.2);
      g.addColorStop(0, rgba(mix(neckCol, [255, 255, 255], 0.35), b.alpha));
      g.addColorStop(1, rgba(scaleC(neckCol, 0.62), b.alpha));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.05, r * 0.9, 0, 0, TAU); ctx.fill();
      // 巻いた口がちょこんと出ている
      ctx.fillStyle = rgba(scaleC(neckCol, 0.9), b.alpha);
      ctx.beginPath(); ctx.ellipse(r * 0.2, r * 1.0, r * 0.75, r * 0.38, 0.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(0.6, r * 0.15);
      ctx.beginPath(); ctx.ellipse(r * 0.2, r * 0.95, r * 0.5, r * 0.2, 0.25, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.restore();
      if (tt > 0.99) return;
    }
    // 口のふち（くるっと巻いたゴム）
    const lipW = b.neckW(1, sh.nw + sh.fk * 0.2) * 1.32;
    b.toScreen(0, 0.002, o);
    ctx.save();
    ctx.translate(o[0], o[1]);
    ctx.rotate(o[2]);
    const lw = lipW * k, lh = k * 0.0085;
    const g = ctx.createLinearGradient(0, -lh, 0, lh);
    g.addColorStop(0, rgba(mix(neckCol, [255, 255, 255], 0.35)));
    g.addColorStop(0.5, rgb(neckCol));
    g.addColorStop(1, rgb(scaleC(neckCol, 0.6)));
    ctx.fillStyle = g;
    roundRect(ctx, -lw, -lh, lw * 2, lh * 2, lh);
    ctx.fill();
    ctx.restore();
  }

  return { draw: draw, shadow: shadow, path: path, roundRect: roundRect, softBlob: softBlob, airDot: airDot };
})();
