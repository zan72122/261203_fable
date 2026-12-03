'use strict';
/* 輪っかと石けん膜の装置。
   石けん水から輪っかを引き上げる → 膜が筒になって伸びる（まんなかがくびれる）
   → 上で閉じて、水面にすわったシャボン玉になる → さわると穴が広がって割れる。
   小さい装置も巨大な装置も、このコードの大きさだけを変えたもの。 */
(function (BB) {
  var TAU = BB.TAU, PI = Math.PI;
  var NH = (function () {                 // 太陽がきらっと映る法線
    var s = BB.SUN, x = s[0], y = s[1], z = s[2] + 1;
    var l = Math.sqrt(x * x + y * y + z * z);
    return [x / l, y / l];
  })();
  var glint = null, flatTex = null;

  function Rig(c) {
    this.c = c;
    this.x = c.x; this.ly = c.liquidY; this.R = c.ringR;
    this.state = 'ready';
    this.h = 0; this.v = 0; this.target = 0;
    this.holdT = 99;
    this.cl = 0;                          // 閉じる進み 0..1
    this.age = 0;
    this.aging = true;
    this.wob = 0; this.wobV = 0;          // たてのびのゆれ
    this.sway = 0; this.swayV = 0;        // 横ゆれ
    this.rip = 0;                         // 筒を伝わるさざ波の強さ
    this.turb = 0.3;
    this.time = Math.random() * 50;
    this.popT = 0; this.hole = null; this.holePrev = 0;
    this.flat = 0;                        // 輪っかに残る平らな膜
    this.glow = 0;
    this.filmA = 0;
    this.frame = 0;
    this.on = function () {};
    // 水面にすわるシャボン玉の形（球を水面で切った形）
    this.Rc = c.pinR; this.hd = c.domeH;
    this.Rs = (this.Rc * this.Rc + this.hd * this.hd) / (2 * this.hd);
    this.Rf = c.floatR || 0;              // 飛んでいくシャボン玉の半径（中くらいの輪だけ）
    // テクスチャ
    var U = c.U;
    this.U = U;
    var halfW = Math.max(this.Rs, this.R, this.Rf) + 4 * U;
    var topH = c.float ? c.parkH + 8 : c.closeH;
    this.X0 = this.x - halfW;
    this.Y0 = this.ly - topH - Math.abs(BB.persp(this.ly - topH)) * this.R - 4 * U;
    var botPad = BB.persp(this.ly) * this.Rc + 3 * U;
    this.film = new BB.RevFilm(Math.ceil(halfW * 2 / U), Math.ceil((this.ly + botPad - this.Y0) / U));
    this.geo = { H: 0, rTop: this.R, Rb: this.R, open: true, tube: 1, w: 0, hn: 0, c: 0, pin: 0,
      bag: false, a: 0, b: 0, p: 0, zBot: 0, zcB: 0, zcC: 0, hR: 0 };
    this.visible = true;
    if (!glint) { glint = BB.makeGlint(); flatTex = BB.makeFlatFilm(5); }
  }

  // ---------------- 形 ----------------
  Rig.prototype.calcGeo = function () {
    var g = this.geo, c = this.c;
    var st = this.state;
    g.bag = false;
    if (c.float && st === 'close') {
      /* 中くらいの輪: まず水面の近くがすぼまって切れ（a）、輪からぶら下がる袋が丸くなり（b）、
         最後に輪のすぐ下がくびれて、まんまるの玉が飛び立つ（p） */
      var cl = this.cl, h = this.h, R = this.R, Rf = this.Rf;
      var a = BB.ease(Math.min(1, cl / 0.3));
      var b = BB.ease(BB.clamp((cl - 0.25) / 0.5, 0, 1));
      var p = BB.ease(BB.clamp((cl - 0.68) / 0.32, 0, 1));
      g.bag = true; g.a = a; g.b = b; g.p = p;
      g.hn = 1; g.w = 0.26; g.pin = 0;
      g.tube = 1 - b; g.c = b;
      g.hR = h;
      g.zcB = h - Math.sqrt(Math.max(0, Rf * Rf - R * R));
      g.zcC = h - 3 - Rf;
      var zBotBC = BB.lerp(g.zcB - Rf, g.zcC - Rf, p);
      g.zBot = BB.lerp(0, zBotBC, b);
      g.H = BB.lerp(h, BB.lerp(h, g.zcC + Rf, p), b);
      g.open = p < 0.995;
      g.rTop = R * (1 - p);
      g.Rb = this.R * 0.95 * (1 - a);
    } else if (st === 'ready' || st === 'pull') {
      var hn = this.h / c.closeH;
      g.tube = 1; g.c = 0; g.open = true; g.pin = 0;
      g.H = Math.max(0.01, this.h);
      g.hn = hn;
      g.w = 0.26 * BB.smooth(0.12, 1.0, hn);
      g.Rb = this.R * (1 - 0.05 * hn);
      g.rTop = this.R;
    } else {
      var cc = BB.ease(this.cl);
      g.c = cc; g.tube = 1 - cc; g.hn = 1;
      g.w = 0.26;
      // まず輪っかのすぐ下がすぼまって切れ、そのあと表面張力で丸くなる
      var pin = BB.ease(Math.min(1, this.cl / 0.42));
      g.pin = pin;
      g.open = pin < 0.999;
      g.H = BB.lerp(c.closeH, this.hd * (1 + this.wob), cc);
      g.Rb = BB.lerp(this.R * 0.95, this.Rc, cc);
      g.rTop = this.R * (1 - pin) * (1 - cc);
    }
  };
  // 筒の半径（u: 0=水面 … 1=輪っか）
  Rig.prototype.tubeR = function (u) {
    var g = this.geo;
    var rt = (this.R * (1 - 0.05 * g.hn) * (1 - u) + this.R * u) * (1 - g.w * 4 * u * (1 - u));
    if (this.rip > 0.001) rt *= 1 + this.rip * 0.035 * Math.sin(u * 9 - this.time * 14) * Math.sin(PI * u);
    return rt;
  };
  // 袋の形（v: 0=いちばん下 … 1=いちばん上）
  Rig.prototype.bagR = function (v) {
    var g = this.geo, h = g.hR, Rf = this.Rf, p = g.p;
    var rA = this.tubeR(v) * (1 - g.a + g.a * Math.sqrt(Math.min(1, v / 0.25)));
    var zB = (g.zcB - Rf) + v * (h - (g.zcB - Rf)), dB = zB - g.zcB;
    var rB = Math.sqrt(Math.max(0, Rf * Rf - dB * dB));
    var dC = (2 * v - 1) * Rf;
    var rC = Math.sqrt(Math.max(0, Rf * Rf - dC * dC));
    var w = this.wob * Math.sin(PI * v);
    return BB.lerp(rA, BB.lerp(rB, rC, p), g.b) * (1 + w);
  };
  // u: 0=水面 … 1=てっぺん
  Rig.prototype.rAt = function (u) {
    var g = this.geo, r = 0;
    if (g.bag) {
      var z = u * g.H;
      if (z < g.zBot - 1e-6 || z > g.H + 1e-6) return 0;
      return this.bagR(BB.clamp((z - g.zBot) / Math.max(1e-3, g.H - g.zBot), 0, 1));
    }
    if (u < 0) u = 0; else if (u > 1) u = 1;
    if (g.tube > 0) {
      var rt = this.tubeR(u);
      if (g.pin > 0) rt *= 1 - g.pin * BB.smooth(0.7, 1, u);
      r = rt * g.tube;
    }
    if (g.c > 0) {
      var z = this.hd * u - (this.hd - this.Rs);
      var rd = Math.sqrt(Math.max(0, this.Rs * this.Rs - z * z));
      rd *= 1 - 0.9 * this.wob * Math.sin(PI * Math.pow(u, 0.9));
      r += rd * g.c;
    }
    return r;
  };
  Rig.prototype.cxAt = function (u) {
    var g = this.geo;
    return this.x + this.sway * (g.tube * Math.sin(PI * u) + g.c * Math.pow(u, 1.4));
  };

  Rig.prototype.fillRows = function () {
    var f = this.film, U = this.U, g = this.geo, ly = this.ly;
    var H = g.H, Rb = g.Rb, rTop = g.rTop;
    var kb = BB.persp(ly), yTop = ly - H, kt = Math.abs(BB.persp(yTop));
    var invRef = 1 / this.R;
    var dl = 0.006;
    function slope(self, u) {
      var u0 = Math.max(0, u - dl), u1 = Math.min(1, u + dl);
      return (self.rAt(u1) - self.rAt(u0)) / ((u1 - u0) * H);
    }
    var sb = slope(this, 0.01), st = slope(this, 0.99);
    var lastR = 0, ext = 0, j;
    for (j = f.h - 1; j >= 0; j--) {
      var yw = this.Y0 + (j + 0.5) * U;
      var d = ly - yw, r = 0, cx = this.x, sl = 0, depth = 0;
      if (d < 0) {
        var q = -d / (kb * Rb);
        if (q < 1) { r = Rb * Math.sqrt(1 - q * q); cx = this.cxAt(0); sl = sb; depth = 1; }
      } else if (d <= H) {
        var u = d / H;
        r = this.rAt(u); cx = this.cxAt(u); sl = slope(this, u); depth = 1 - u;
        lastR = r;
      } else if (g.open) {
        var q2 = (d - H) / Math.max(0.01, kt * rTop);
        if (q2 < 1) { r = rTop * Math.sqrt(1 - q2 * q2); cx = this.cxAt(1); sl = st; depth = 0; }
      } else if (ext < 2) {
        // 閉じたてっぺんの外側に2行ぶん縁の色をのばす（輪郭は切り抜きで出す）
        ext++; r = Math.max(U, lastR * 0.7); cx = this.cxAt(1); sl = -1e4; depth = 0;
      }
      if (r <= 0.01) { f.rowR[j] = 0; continue; }
      var n = 1 / Math.sqrt(1 + sl * sl);
      f.rowR[j] = r / U; f.rowRw[j] = r / U;
      f.rowCx[j] = (cx - this.X0) / U;
      f.rowCh[j] = n; f.rowNy[j] = -sl * n;
      f.rowDepth[j] = depth;
      f.rowZc[j] = d * invRef;
    }
  };

  Rig.prototype.outline = function (ctx) {
    var g = this.geo, ly = this.ly, H = g.H, N = 44, i, u;
    var kb = BB.persp(ly), yTop = ly - H, kt = Math.abs(BB.persp(yTop));
    ctx.beginPath();
    if (g.bag) {
      // 下と上が丸く閉じるので、両はしを細かく取る
      var zb = g.zBot, span = H - zb, vv, zz, rr;
      for (i = 0; i <= N; i++) {
        vv = 0.5 - 0.5 * Math.cos(PI * i / N); zz = zb + vv * span; rr = this.bagR(vv);
        if (i === 0) ctx.moveTo(this.cxAt(zz / H) - rr, ly - zz); else ctx.lineTo(this.cxAt(zz / H) - rr, ly - zz);
      }
      if (g.open && g.rTop > 0.5) ctx.ellipse(this.cxAt(1), yTop, g.rTop, Math.max(0.01, kt * g.rTop), 0, PI, TAU, false);
      for (i = N; i >= 0; i--) {
        vv = 0.5 - 0.5 * Math.cos(PI * i / N); zz = zb + vv * span; rr = this.bagR(vv);
        ctx.lineTo(this.cxAt(zz / H) + rr, ly - zz);
      }
      if (g.Rb > 0.5) ctx.ellipse(this.cxAt(0), ly, g.Rb, kb * g.Rb, 0, 0, PI, false);
      ctx.closePath();
      return;
    }
    for (i = 0; i <= N; i++) {
      u = g.open ? i / N : 1 - Math.pow(1 - i / N, 2.2);
      var xx = this.cxAt(u) - this.rAt(u), yy = ly - u * H;
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    if (g.open && g.rTop > 0.5) ctx.ellipse(this.cxAt(1), yTop, g.rTop, Math.max(0.01, kt * g.rTop), 0, PI, TAU, false);
    for (i = N; i >= 0; i--) {
      u = g.open ? i / N : 1 - Math.pow(1 - i / N, 2.2);
      ctx.lineTo(this.cxAt(u) + this.rAt(u), ly - u * H);
    }
    ctx.ellipse(this.cxAt(0), ly, g.Rb, kb * g.Rb, 0, 0, PI, false);
    ctx.closePath();
  };

  // ---------------- 入力と時間 ----------------
  Rig.prototype.canPull = function () { return this.state === 'ready' || this.state === 'pull'; };
  Rig.prototype.hasBubble = function () { return this.state === 'bubble'; };
  /* 目標の高さ（0..1）を足す・決める */
  Rig.prototype.pullTo = function (frac) {
    if (!this.canPull()) return;
    var t = frac * this.c.closeH * 1.04;
    if (t > this.target) this.target = t;
    this.holdT = 0;
  };
  Rig.prototype.setPull = function (frac) {
    if (!this.canPull()) return;
    this.target = BB.clamp(frac, 0, 1.04) * this.c.closeH;
    this.holdT = 0;
  };
  Rig.prototype.frac = function () { return this.h / this.c.closeH; };

  Rig.prototype.bubbleCenter = function () {
    return [this.x + this.sway * 0.4, this.ly - this.hd * 0.5];
  };
  Rig.prototype.hitBubble = function (wx, wy, slack) {
    if (this.state !== 'bubble') return false;
    var top = this.ly - this.hd - slack, bot = this.ly + BB.persp(this.ly) * this.Rc + slack;
    return wy > top && wy < bot && Math.abs(wx - this.x) < this.Rs + slack;
  };
  /* (wx,wy) の位置から割る。省略時はいちばん薄いてっぺんから */
  Rig.prototype.pop = function (wx, wy) {
    if (this.state !== 'bubble') return;
    var g = this.geo, H = g.H, u, s;
    if (wx == null) { u = 0.985; s = 0.05; }
    else {
      u = BB.clamp((this.ly - wy) / H, 0.03, 0.97);
      var r0 = this.rAt(u);
      s = BB.clamp((wx - this.cxAt(u)) / Math.max(1, r0), -0.93, 0.93);
    }
    var r = this.rAt(u);
    this.hole = { x: this.cxAt(u) + s * r, y: this.ly - u * H, z: Math.sqrt(1 - s * s) * r, r: 0 };
    this.holePrev = 0; this.popT = 0;
    this.state = 'pop';
    this.on('pop', this);
  };
  // 風やつつきで ゆらす
  Rig.prototype.poke = function (dirX, amount) {
    this.swayV += dirX * amount * this.c.pokeSway;
    this.wobV += amount * 0.5 * this.c.wobF;
    this.turb = Math.min(0.4, this.turb + 0.08);
  };

  Rig.prototype.update = function (dt, breeze) {
    var c = this.c, st = this.state;
    this.time += dt;
    this.frame++;
    if (st === 'ready' || st === 'pull') {
      this.holdT += dt;
      if (this.holdT > 2.4) this.target = Math.max(0, this.target - c.closeH * 0.35 * dt);
      var a = (this.target - this.h) * c.ks - this.v * c.kd;
      this.v += a * dt; this.h += this.v * dt;
      if (this.h < 0) { this.h = 0; if (this.v < 0) this.v = 0; }
      var ns = this.h > 1.5 ? 'pull' : 'ready';
      if (ns !== st) {
        this.state = ns;
        if (ns === 'pull') { this.on('lift', this); BB.Scene.ripple(this.x, this.ly, this.R * 0.9, this.R * 1.25, 0.9, 1); }
        else { this.on('dip', this); BB.Scene.ripple(this.x, this.ly, this.R * 0.8, this.R * 1.2, 0.9, 0.8); }
      }
      this.rip += (Math.min(1, Math.abs(this.v) / (c.closeH * 1.2)) - this.rip) * (1 - Math.exp(-dt * 6));
      this.filmA = BB.smooth(0, c.closeH * 0.02, this.h);
      // 風で筒がゆっくりしなう
      var ts = (breeze * c.tubeSway * BB.smooth(0.1, 0.8, this.h / c.closeH));
      this.swayV += ((ts - this.sway) * 30 - this.swayV * 5) * dt;
      this.sway += this.swayV * dt;
      this.turb += ((0.16 + 0.2 * this.rip) - this.turb) * (1 - Math.exp(-dt * 3));
      if (this.h >= c.closeH) {
        this.state = 'close'; this.cl = 0; this.age = 0; this.wob = 0; this.wobV = c.float ? 0.6 : 0;
        this.detached = false;
        this.turb = 0.34;
        this.on('close', this);
      }
    } else {
      // 輪っかは上へ（割れたら下へ戻る）
      var tgt = st === 'return' ? 0 : c.parkH;
      if (st === 'return' && this.holdUp > 0) {
        this.holdUp -= dt;                     // 飛び立った玉が はなれるまで 輪は上で待つ
      } else if (st === 'return') {
        this.h -= c.parkH * dt / 1.25;
        if (this.h <= 0) {
          this.h = 0; this.v = 0; this.target = 0; this.state = 'ready'; this.holdT = 99; this.flat = 0;
          this.sway = 0; this.swayV = 0; this.wob = 0; this.wobV = 0;
          BB.Scene.ripple(this.x, this.ly, this.R * 0.7, this.R * 1.3, 1.1, 1);
          BB.Scene.ripple(this.x, this.ly, this.R * 0.5, this.R * 1.1, 1.4, 0.6);
          this.on('dip', this);
        }
      } else {
        var a2 = (tgt - this.h) * c.ks * 0.6 - this.v * c.kd;
        this.v += a2 * dt; this.h += this.v * dt;
      }
      if (st === 'close' && c.float) {
        this.cl += dt / c.closeT;
        this.flat = BB.smooth(0.7, 1, this.cl);
        this.filmA = 1;
        // 袋がぶらさがって ぷるぷるゆれる
        var wf = TAU * c.wobF;
        this.wobV += (-wf * wf * this.wob - 2 * c.wobZ * wf * this.wobV) * dt;
        this.wob = BB.clamp(this.wob + this.wobV * dt, -0.12, 0.12);
        if (this.cl > 0.3 && !this.detached) {
          this.detached = true;
          BB.Scene.ripple(this.x, this.ly, this.R * 0.2, this.R * 0.9, 0.8, 0.9);
          this.on('detach', this);
        }
        if (this.cl >= 1) {
          this.calcGeo();
          var g = this.geo;
          this.release = { x: this.cxAt(0.5), y: this.ly - g.zcC, r: this.Rf, vx: this.swayV * 0.3, vy: -40 };
          this.state = 'return'; this.filmA = 0; this.cl = 0; this.detached = false;
          this.wob = 0; this.wobV = 0; this.holdUp = 1.6;
          this.on('release', this);
        }
      } else if (st === 'close') {
        this.cl += dt / c.closeT;
        this.flat = Math.min(1, this.cl * 2);
        this.filmA = 1;
        if (this.cl >= 1) {
          this.cl = 1; this.state = 'bubble';
          this.wobV = -c.wobKick * c.wobF;       // 閉じたいきおいで ぷるんとゆれる
          this.swayV += (Math.random() - 0.5) * c.pokeSway * 0.6;
          this.on('bubble', this);
        }
      } else if (st === 'bubble' || st === 'pop') {
        // ゆれ: 大きい玉ほど ゆっくり・長く ゆれる（表面張力と空気の重さのつり合い）
        var w = TAU * c.wobF, z = c.wobZ;
        var force = breeze * c.breezeWob * w * w * 0.02;
        this.wobV += (-w * w * this.wob - 2 * z * w * this.wobV + force * Math.sin(this.time * 2.1)) * dt;
        this.wob += this.wobV * dt;
        this.wob = BB.clamp(this.wob, -0.18, 0.18);
        var ws = TAU * c.wobF * 0.62;
        var ts2 = breeze * c.domeSway;
        this.swayV += (ws * ws * (ts2 - this.sway) - 2 * z * ws * this.swayV) * dt;
        this.sway += this.swayV * dt;
        this.turb += (0.07 - this.turb) * (1 - Math.exp(-dt * 0.45));
        if (st === 'bubble') {
          if (this.aging) this.age += dt;
          if (this.age > c.life) this.pop();
        } else {
          this.popT += dt;
          this.holePrev = this.hole.r;
          this.hole.r = c.popSpeed * this.popT;
          this.spray();
          if (this.hole.r > this.Rs * 2.15 + 20) {
            this.state = 'return'; this.hole = null; this.filmA = 0; this.cl = 0;
            this.on('gone', this);
          }
        }
      }
    }
  };

  // 穴のふちに集まった石けん水が細かい粒になって飛ぶ
  Rig.prototype.spray = function () {
    var c = this.c, g = this.geo, hl = this.hole, n = c.popSamples;
    var r0 = this.holePrev, r1 = hl.r, H = g.H;
    var kb = BB.persp(this.ly);
    for (var i = 0; i < n; i++) {
      var u = Math.random(), ps = Math.random() * TAU;
      var r = this.rAt(u);
      var px = this.cxAt(u) + r * Math.cos(ps), py = this.ly - u * H, pz = r * Math.sin(ps);
      var ddx = px - hl.x, ddy = py - hl.y, ddz = pz - hl.z;
      var d = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
      if (d < r0 || d >= r1) continue;
      var sp = c.popSpeed * (0.05 + 0.2 * Math.random());
      var big = Math.random() < 0.12;
      var size = c.dropSize * (big ? 1.5 + Math.random() * 1.3 : 0.5 + Math.random() * 0.8);
      // 大きい粒は水面まで落ちて波紋をつくる
      var land = 0;
      if (big && c.landR > 0) {
        var la = Math.random() * TAU, lr = Math.sqrt(Math.random()) * c.landR;
        land = this.ly + Math.sin(la) * lr * kb;
      }
      BB.FX.drop(px, py, ddx / d * sp + (Math.random() - 0.5) * 60, ddy / d * sp + (Math.random() - 0.5) * 60,
        size, big ? 2.2 : 0.35 + Math.random() * 0.7, big ? 0.32 : 0.06 + Math.random() * 0.12, land);
    }
  };

  // ---------------- 描画 ----------------
  Rig.prototype.ringY = function () { return this.ly - this.h; };

  function ringArc(ctx, x, y, R, k, front) {
    var ry = Math.max(0.3, Math.abs(k) * R);
    ctx.beginPath();
    if ((k >= 0) === front) ctx.ellipse(x, y, R, ry, 0, 0, PI, false);
    else ctx.ellipse(x, y, R, ry, 0, PI, TAU, false);
  }

  Rig.prototype.drawRingPart = function (ctx, front) {
    var c = this.c, y = this.ringY(), k = BB.persp(y), T = c.ringT;
    ctx.lineCap = 'butt';
    ringArc(ctx, this.x, y, this.R, k, front);
    ctx.strokeStyle = '#b89c74'; ctx.lineWidth = T + 1.6; ctx.stroke();
    ctx.strokeStyle = '#fff4dc'; ctx.lineWidth = T; ctx.stroke();
    if (T > 4) {
      ctx.setLineDash([2.2, 7]); ctx.strokeStyle = 'rgba(214,190,150,0.9)'; ctx.lineWidth = T; ctx.stroke();
      ctx.setLineDash([]);
      ringArc(ctx, this.x, y - T * 0.22, this.R, k, front);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = T * 0.28; ctx.stroke();
    }
    if (this.glow > 0.01) {
      ringArc(ctx, this.x, y, this.R, k, front);
      ctx.strokeStyle = 'rgba(255,250,190,' + (0.55 * this.glow) + ')';
      ctx.lineWidth = T + 7; ctx.stroke();
    }
  };

  Rig.prototype.drawRopes = function (ctx, front) {
    var c = this.c, y = this.ringY(), k = BB.persp(y);
    var ky = y - c.knotH;
    ctx.strokeStyle = 'rgba(248,238,214,0.96)'; ctx.lineWidth = c.ropeW; ctx.lineCap = 'round';
    ctx.beginPath();
    if (!front) {
      ctx.moveTo(this.x, y - k * this.R); ctx.lineTo(this.x, ky);
    } else {
      ctx.moveTo(this.x - this.R, y); ctx.lineTo(this.x, ky);
      ctx.moveTo(this.x + this.R, y); ctx.lineTo(this.x, ky);
      if (ky > c.hangY) { ctx.moveTo(this.x, ky); ctx.lineTo(this.x, c.hangY); }
    }
    ctx.stroke();
    if (front && ky > c.hangY) {
      ctx.fillStyle = '#e8d6ae';
      ctx.beginPath(); ctx.arc(this.x, ky, c.ropeW * 1.5, 0, TAU); ctx.fill();
    }
  };

  // 膜より奥にあるもの
  Rig.prototype.drawBack = function (ctx) {
    this.drawRopes(ctx, false);
    this.drawRingPart(ctx, false);
    // 膜が水面にふれる線（奥側）
    if (this.filmA > 0.01 && this.state !== 'return') {
      var g = this.geo;
      ctx.strokeStyle = 'rgba(255,255,255,' + 0.35 * this.filmA + ')'; ctx.lineWidth = this.c.rimW;
      ctx.beginPath(); ctx.ellipse(this.cxAt(0), this.ly, g.Rb, BB.persp(this.ly) * g.Rb, 0, PI, TAU, false); ctx.stroke();
    }
  };

  Rig.prototype.renderFilm = function (calm) {
    var c = this.c, st = this.state;
    if (this.filmA <= 0.01 || st === 'return' || st === 'ready' || !this.visible) return false;
    // 静かなときは1フレームおきに更新して負荷を下げる
    if (calm && (this.frame & 1)) return true;
    this.calcGeo();
    this.fillRows();
    var f = this.film;
    if (st === 'pull') {
      var hn = this.h / c.closeH;
      f.setThickness(BB.lerp(760, 170, Math.pow(hn, 0.7)), 1080, 1.15);
    } else {
      var lf = BB.clamp(this.age / c.life, 0, 1);
      f.setThickness(BB.lerp(200, -60, Math.pow(lf, 1.15)), BB.lerp(1040, 780, lf), BB.lerp(1.2, 1.5, lf));
    }
    var hole = null;
    if (this.hole) {
      var U = this.U;
      hole = { x: (this.hole.x - this.X0) / U, y: (this.hole.y - this.Y0) / U, z: this.hole.z / U, r: this.hole.r / U, rim: Math.max(1.9, c.rimW * 3 / U) };
    }
    f.render({ time: this.time * c.flow, turb: this.turb, rot: this.time * c.spin, gain: c.gain, hole: hole });
    return true;
  };

  // 膜そのもの
  // 画面に入っているか（世界座標の見えている範囲 x0..x1, y0..y1）
  Rig.prototype.checkVisible = function (x0, x1, y0, y1) {
    var hw = Math.max(this.Rs, this.R, this.Rf) + 30;
    this.visible = this.x + hw > x0 && this.x - hw < x1 && this.ly + 60 > y0 && this.ly - this.c.parkH - this.c.knotH < y1;
    return this.visible;
  };
  Rig.prototype.drawFilm = function (ctx) {
    var st = this.state;
    if (this.filmA <= 0.01 || st === 'return' || st === 'ready' || !this.visible) return;
    var c = this.c, f = this.film, U = this.U, g = this.geo;
    ctx.save();
    this.outline(ctx);
    ctx.clip();
    ctx.globalAlpha = this.filmA;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(f.canvas, this.X0, this.Y0, f.w * U, f.h * U);
    ctx.restore();

    var popFade = st === 'pop' ? Math.max(0, 1 - this.popT * c.popSpeed / (this.Rs * 0.9)) : 1;
    var a = this.filmA * popFade;
    if (a > 0.01) {
      // 輪郭のいちばん外は ほぼ鏡。細い線で縁を立てる
      var yTop = this.ly - g.H;
      var lg = ctx.createLinearGradient(0, yTop, 0, this.ly + 40);
      lg.addColorStop(0, 'rgba(235,248,255,' + 0.75 * a + ')');
      lg.addColorStop(0.35, 'rgba(200,255,225,' + 0.4 * a + ')');
      lg.addColorStop(0.7, 'rgba(255,225,245,' + 0.45 * a + ')');
      lg.addColorStop(1, 'rgba(255,255,255,' + 0.75 * a + ')');
      ctx.strokeStyle = lg; ctx.lineWidth = c.rimW; ctx.lineJoin = 'round';
      this.outline(ctx); ctx.stroke();
      // 太陽のきらめき（表の面と、裏の面にさかさまに）
      if (g.c > 0.6) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        this.glintAt(ctx, NH[0], NH[1], this.Rs * 0.30, a * BB.smooth(0.6, 1, g.c));
        this.glintAt(ctx, -NH[0], -NH[1], this.Rs * 0.17, a * 0.75 * BB.smooth(0.6, 1, g.c));
        ctx.restore();
      }
    }
  };

  Rig.prototype.glintAt = function (ctx, nx, ny, size, alpha) {
    // 法線の上向き成分が ny になる高さをさがす
    var g = this.geo, H = g.H, best = -1, bd = 1, u, dl = 0.01;
    for (u = 0.02; u < 0.99; u += 0.02) {
      if (g.bag && this.rAt(u) < 2) continue;
      var sl = (this.rAt(u + dl) - this.rAt(u - dl)) / (2 * dl * H);
      var n = -sl / Math.sqrt(1 + sl * sl);
      var d = Math.abs(n - ny);
      if (d < bd) { bd = d; best = u; }
    }
    if (best < 0 || bd > 0.05) return;
    var ch = Math.sqrt(Math.max(0.01, 1 - ny * ny));
    var s = BB.clamp(nx / ch, -0.95, 0.95);
    var px = this.cxAt(best) + s * this.rAt(best), py = this.ly - best * H;
    var tw = 1 + 0.12 * Math.sin(this.time * 7.3) + 0.08 * Math.sin(this.time * 13.1);
    ctx.globalAlpha = alpha;
    var sz = size * tw;
    ctx.drawImage(glint, px - sz / 2, py - sz / 2, sz, sz);
  };

  // 膜より手前にあるもの
  Rig.prototype.drawFront = function (ctx) {
    var c = this.c, g = this.geo;
    if (this.filmA > 0.01 && this.state !== 'return' && this.state !== 'ready') {
      // 膜が水面にふれる線（手前）
      var a = this.filmA * (this.state === 'pop' ? Math.max(0, 1 - this.popT * 8) : 1);
      ctx.strokeStyle = 'rgba(255,255,255,' + 0.8 * a + ')'; ctx.lineWidth = c.rimW * 1.3;
      ctx.beginPath(); ctx.ellipse(this.cxAt(0), this.ly, g.Rb, BB.persp(this.ly) * g.Rb, 0, 0.05, PI - 0.05, false); ctx.stroke();
    }
    // 輪っかに残った平らな膜（ほぼ真横から見るので、景色を映す鏡に近い）
    if (this.flat > 0.01 && this.state !== 'ready' && this.state !== 'pull') {
      var y = this.ringY(), k = BB.persp(y), ry = Math.max(0.3, Math.abs(k) * this.R);
      var fa = this.flat * (this.state === 'return' ? BB.clamp(this.h / c.parkH * 3 - 0.3, 0, 1) : 1);
      ctx.save();
      ctx.beginPath(); ctx.ellipse(this.x, y, this.R - c.ringT * 0.4, ry * (1 - c.ringT * 0.4 / this.R), 0, 0, TAU); ctx.clip();
      ctx.fillStyle = 'rgba(30,70,45,' + 0.16 * fa + ')';
      ctx.fillRect(this.x - this.R, y - ry, this.R * 2, ry * 2);
      ctx.globalAlpha = 0.30 * fa;
      var off = this.R * 0.25 * Math.sin(this.time * 0.35);
      ctx.drawImage(flatTex, this.x - this.R * 1.25 + off, y - ry * 1.25, this.R * 2.5, ry * 2.5);
      ctx.globalAlpha = fa;
      var fg = ctx.createLinearGradient(this.x - this.R, 0, this.x + this.R, 0);
      fg.addColorStop(0, 'rgba(255,255,255,0.42)'); fg.addColorStop(0.3, 'rgba(255,255,255,0.04)');
      fg.addColorStop(0.75, 'rgba(255,255,255,0.0)'); fg.addColorStop(1, 'rgba(255,255,255,0.16)');
      ctx.fillStyle = fg; ctx.fillRect(this.x - this.R, y - ry, this.R * 2, ry * 2);
      ctx.restore();
    }
    this.drawRingPart(ctx, true);
    this.drawRopes(ctx, true);
  };

  BB.Rig = Rig;
})(window.BB);
