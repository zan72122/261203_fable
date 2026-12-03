/* 庭の水：くぼみにたまる水（水たまり）と、あふれた水がつくる小さな流れ。
   地形は固定：くぼみの位置と、あふれ口（どのくぼみへ流れるか）は決まっている。
   あふれ口が2つあるくぼみは、雨が強い周だけ2つめからもあふれる（強い雨のほうが流れが太い）。
   周ごとに、雨の量と、葉っぱのいるくぼみ（その周でいちばん早く水がたまる所）が変わる。 */
'use strict';
(function () {
  var D = G.garden = {};
  var L, Y0, HG;
  // くぼみ：id, x, y（画面比）, 横の半径（画面幅比）, 種類 0=奥 1=まんなか 2=庭の端（浅い）
  var BDEF = [['a', 0.500, 0.738, 0.040, 0], ['b', 0.290, 0.762, 0.046, 0], ['d', 0.680, 0.762, 0.044, 0],
              ['c', 0.420, 0.818, 0.062, 1], ['m', 0.620, 0.812, 0.056, 1],
              ['L', 0.190, 0.783, 0.046, 2], ['R', 0.800, 0.724, 0.044, 2], ['FL', 0.270, 0.898, 0.055, 2], ['F', 0.520, 0.905, 0.070, 2]];
  // 流れ：から, へ, 0=いつも 1=雨が強いときだけ, 曲がり, 蛇行の位相
  var CDEF = [['a', 'c', 0, 0.20, 1.0], ['a', 'm', 1, -0.16, 2.1], ['b', 'c', 0, -0.22, 0.4], ['d', 'm', 0, 0.18, 2.7], ['d', 'R', 1, 0.14, 1.6],
              ['c', 'FL', 0, -0.18, 0.9], ['c', 'L', 1, 0.30, 3.3], ['m', 'F', 0, 0.16, 1.9], ['m', 'R', 1, 0.34, 0.2]];
  var CAP = [1, 4, 2], CATCH = [0.11, 0.12, 0.10];
  var KOUT = 2.5, QREF = 0.6, STEP = 3;
  // 周ごとの予定（出発のくぼみ, 雨の強さ 0=弱い 1=ふつう 2=強い）。そのあとは毎回えらびなおす
  var PLAN = [['a', 1], ['d', 2], ['b', 2], ['d', 0], ['b', 0], ['a', 2]];
  var RAINK = [0.80, 0.92, 1.05], SIZEK = [0.86, 1.0, 1.14];
  D.basins = []; D.channels = []; D.byId = {};
  D.rainLevel = 1; D.rainK = RAINK[1]; D.startId = 'a';

  // 水の量 → 水たまりの大きさ（満ちたとき 1）
  D.gOf = function (f) { return f > 0.012 ? 0.30 + 0.70 * Math.pow(Math.min(1.06, f), 0.7) : 0; };
  D.depth = function (y) { return G.clamp01((y - Y0) / HG); };
  D.scale = function (y) { return 0.55 + 0.75 * D.depth(y); };     // 遠くは小さく
  D.squash = function (y) { return 0.20 + 0.24 * D.depth(y); };    // 地面のつぶれ方（水たまりと同じ）

  D.init = function (Lx) {
    L = Lx; Y0 = L.H * 0.672; HG = L.H - Y0;
    var r = G.rng(1234), i, k, b;
    var old = D.byId;
    D.basins = []; D.byId = {};
    for (i = 0; i < BDEF.length; i++) {
      var d = BDEF[i], y = d[2] * L.H, depth = D.depth(y);
      var hm = [];
      for (k = 2; k <= 5; k++) hm.push([(r() - 0.5) * 0.5 / k, r() * 6.2832]);
      b = { id: d[0], kind: d[4], x: d[1] * L.W, y: y, R0: d[3] * L.W, R: d[3] * L.W, sq: 0.20 + 0.24 * depth, depth: depth, hm: hm,
            path: null, pv: -1, g: 0, rip: [], f: 0, out: 0, cap: CAP[d[4]], c: CATCH[d[4]], outs: [], ins: [], shallow: d[4] === 2 };
      if (old[b.id]) { b.f = old[b.id].f; b.out = old[b.id].out; }   // 作り直しでも水の量はそのまま
      D.basins.push(b); D.byId[b.id] = b;
    }
    var oldC = {}; for (i = 0; i < D.channels.length; i++) oldC[D.channels[i].key] = D.channels[i];
    D.channels = [];
    for (i = 0; i < CDEF.length; i++) {
      var cd = CDEF[i], ch = buildChannel(D.byId[cd[0]], D.byId[cd[1]], cd[3], cd[4]);
      ch.key = cd[0] + '>' + cd[1]; ch.sec = cd[2]; ch.idx = i;
      var oc = oldC[ch.key];
      if (oc && oc.len > 0) { var u = ch.len / oc.len; ch.front = oc.front * u; ch.q = oc.q; ch.qv = oc.qv; }
      D.channels.push(ch);
      ch.from.outs.push(ch); ch.to.ins.push(ch);
    }
    applyPlan();
  };

  // 流れの道すじ：くぼみの中心から中心へ、ゆるく曲がり、少し蛇行する（くぼみの中の部分は水たまりの下にかくれる）
  function buildChannel(A, B, bend, ph) {
    var dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy);
    var nx = -dy / len, ny = dx / len;
    var p1x = A.x + dx * 0.33 + nx * len * bend, p1y = A.y + dy * 0.33 + ny * len * bend * 0.6;
    var p2x = A.x + dx * 0.68 + nx * len * bend * 0.8, p2y = A.y + dy * 0.68 + ny * len * bend * 0.5;
    var raw = [], i, n = 200;
    for (i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      raw.push([u * u * u * A.x + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * B.x,
                u * u * u * A.y + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * B.y]);
    }
    // 蛇行（両はしでは 0）
    var cum = [0];
    for (i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    var tot = cum[n], lam = L.W * 0.055, base = raw.map(function (q) { return [q[0], q[1]]; });
    for (i = 1; i < n; i++) {
      var tx = base[i + 1][0] - base[i - 1][0], ty = base[i + 1][1] - base[i - 1][1], tl = Math.hypot(tx, ty) || 1;
      var sc = D.scale(raw[i][1]), env = Math.sin(Math.PI * cum[i] / tot);
      var m = Math.sin(cum[i] / lam * 6.2832 + ph) * L.W * 0.0045 * sc * env + Math.sin(cum[i] / lam * 2.7 + ph * 3) * L.W * 0.003 * sc * env;
      raw[i][0] += -ty / tl * m; raw[i][1] += tx / tl * m * D.squash(raw[i][1]) * 2.2;
    }
    // 等間隔に並べなおす
    cum = [0];
    for (i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    tot = cum[n];
    var pts = [], j = 0, cnt = Math.max(2, Math.ceil(tot / STEP));
    for (i = 0; i <= cnt; i++) {
      var s = tot * i / cnt;
      while (j < n - 1 && cum[j + 1] < s) j++;
      var f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      pts.push(raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f, raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f);
    }
    var step = tot / cnt;
    var ch = { from: A, to: B, pts: pts, n: cnt + 1, step: step, len: tot, front: 0, q: 0, qv: 0, ph: 0, s0: 0, s1: tot };
    // 水たまりから出る所と入る所
    for (i = 0; i <= cnt; i++) if (ellD(A, pts[i * 2], pts[i * 2 + 1]) > 0.78) { ch.s0 = i * step; break; }
    for (i = cnt; i >= 0; i--) if (ellD(B, pts[i * 2], pts[i * 2 + 1]) > 0.78) { ch.s1 = i * step; break; }
    if (ch.s1 < ch.s0) ch.s1 = ch.s0;
    // 葉っぱが引っかかりやすい小石の位置
    ch.snag = ch.s0 + (ch.s1 - ch.s0) * (0.30 + 0.14 * ((ph * 7.3) % 1));
    return ch;
  }
  function ellD(b, x, y) { var u = (x - b.x) / b.R0, v = (y - b.y) / (b.R0 * b.sq); return Math.sqrt(u * u + v * v); }
  D.ellD = ellD;

  // 流れの上の点（s=道のり）。out=[x, y, 向きx, 向きy]
  D.at = function (ch, s, out) {
    var f = G.clamp(s / ch.step, 0, ch.n - 1.001), i = f | 0, t = f - i, p = ch.pts;
    var x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[i * 2 + 2], y1 = p[i * 2 + 3];
    out[0] = x0 + (x1 - x0) * t; out[1] = y0 + (y1 - y0) * t;
    var l = Math.hypot(x1 - x0, y1 - y0) || 1;
    out[2] = (x1 - x0) / l; out[3] = (y1 - y0) / l;
    return out;
  };

  // ---- 周ごとの予定 ----
  D.cycle = -1;
  D.plan = function (cycle) {
    D.cycle = cycle;
    var p;
    if (cycle < PLAN.length) p = PLAN[cycle];
    else {
      // 前の周と出発点も行き先も変える
      var prevS = D.startId, prevT = D.predictEnd(D.startId, D.rainLevel), cand = [], ids = ['a', 'b', 'd'], i, j;
      for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) if (ids[i] !== prevS && D.predictEnd(ids[i], j) !== prevT) cand.push([ids[i], j]);
      p = cand[(Math.random() * cand.length) | 0] || ['a', 1];
    }
    D.startId = p[0]; D.rainLevel = p[1];
    applyPlan();
    for (var k = 0; k < D.channels.length; k++) { var ch = D.channels[k]; ch.used = false; }
    return D.byId[D.startId];
  };
  // 雨が強い周は、まんなかのくぼみから2つめのあふれ口へ
  D.predictEnd = function (start, lv) {
    var mid = start === 'd' ? 'm' : 'c';
    if (lv === 2) return mid === 'm' ? 'R' : 'L';
    return mid === 'm' ? 'F' : 'FL';
  };
  function applyPlan() {
    D.rainK = RAINK[D.rainLevel];
    var sk = SIZEK[D.rainLevel];
    for (var i = 0; i < D.basins.length; i++) {
      var b = D.basins[i];
      b.c = CATCH[b.kind]; b.cap = CAP[b.kind];
      if (b.id === D.startId) b.c = 0.34;       // 葉っぱのいるくぼみがいちばん早くたまる
      b.R = b.R0 * sk * (b.kind === 2 && D.rainLevel === 2 ? 1.08 : 1);
      b.pv = -1;
    }
  }

  // ---- 水の量 ----
  D.update = function (dt, S) {
    var i, k, b, ch, re = S.rain * (1 + 0.5 * (S.surge || 0)), heavy = D.rainLevel === 2;
    var dry = S.rain < 0.02, sun = 1 - S.gloom;
    for (i = 0; i < D.basins.length; i++) {
      b = D.basins[i];
      var inflow = re * b.c;
      for (k = 0; k < b.ins.length; k++) { ch = b.ins[k]; if (ch.front >= ch.s1) inflow += ch.q; }
      b.f += (inflow - b.out) / b.cap * dt;
      if (dry) b.f -= dt * 0.02 * sun * (b.shallow ? 1.5 : 1) * (S.phase === G.PH.SUNNY ? 1.8 : 1);
      if (b.f < 0) b.f = 0;
      if (b.f > 1.25) b.f = 1.25;
      b.out = b.f > 1 ? KOUT * (b.f - 1) : 0;
      b.gv = D.gOf(b.f);
      // あふれた水を出口へ分ける（強い雨の周は、2つめの口が開くとそちらが太くなる）
      var o0 = null, o1 = null;
      for (k = 0; k < b.outs.length; k++) { if (b.outs[k].sec) o1 = b.outs[k]; else o0 = b.outs[k]; }
      // 奥のくぼみは、2つめの口からは少しだけ（主な流れは1つめ）。まんなかのくぼみは、2つめの口が開くとそちらが主になる
      var open2 = o1 && heavy && b.f > (b.kind === 1 ? 1.02 : 1.06), share = b.kind === 1 ? 0.62 : 0.3;
      if (o0) o0.q = b.out * (open2 ? 1 - share : 1);
      if (o1) o1.q = open2 ? b.out * share : 0;
    }
    for (i = 0; i < D.channels.length; i++) {
      ch = D.channels[i];
      if (ch.hold) ch.q = Math.max(ch.q, 0.05);   // 葉っぱが乗っているあいだは流れを切らさない（雨がやんでも残り水で運ばれる）
      var qn = ch.q / QREF * (1 + 0.6 * (S.surge || 0));
      ch.qn = qn;
      ch.qv = G.approach(ch.qv, Math.min(1.4, qn), qn > ch.qv ? 1.2 : 0.5, dt);
      if (ch.q > 0.0005) {
        if (ch.front < ch.s0) ch.front = ch.s0;
        ch.front = Math.min(ch.len, ch.front + D.speed(ch, ch.front) * 1.15 * dt);
      } else if (ch.qv < 0.012) ch.front = 0;
      ch.ph += D.speed(ch, ch.len * 0.5) * dt;
    }
  };
  // 流れの速さ（画面上の px/秒）。遠くは遅く見える
  D.speed = function (ch, s) {
    var y = ch.pts[Math.min(ch.n - 1, (s / ch.step) | 0) * 2 + 1];
    return D.scale(y) * L.W / 1366 * (4 + 24 * Math.sqrt(Math.max(0, ch.qv)));
  };

  // ---- 描画 ----
  var tmp = [0, 0, 0, 0];
  function ribbon(ctx, ch, sA, sB, wk, add) {
    var p = ch.pts, i0 = Math.max(0, Math.floor(sA / ch.step)), i1 = Math.min(ch.n - 1, Math.ceil(sB / ch.step));
    if (i1 - i0 < 1) return false;
    var stp = i1 - i0 > 40 ? 2 : 1, i, left = [], right = [];
    for (i = i0; i <= i1; i += stp) {
      var j = Math.min(i, ch.n - 2), x = p[i * 2], y = p[i * 2 + 1];
      var tx = p[j * 2 + 2] - p[j * 2], ty = p[j * 2 + 3] - p[j * 2 + 1], tl = Math.hypot(tx, ty) || 1;
      var sc = D.scale(y), sq = D.squash(y);
      var s = i * ch.step, tip = G.smooth(0, 14 * sc, sB - s);
      var w = (sc * wk * tip + add) * 0.5;
      var nx = -ty / tl * w, ny = tx / tl * w * Math.min(1, sq * 2.6);
      left.push(x + nx, y + ny); right.push(x - nx, y - ny);
      if (i + stp > i1 && i !== i1) i = i1 - stp;
    }
    ctx.beginPath(); ctx.moveTo(left[0], left[1]);
    for (i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    for (i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
    return true;
  }

  D.drawStreams = function (ctx, S) {
    var i, ch, gl = S.gloom, fl = S.flash || 0;
    // 水は空を映す（水たまりと同じ色あい）。稲妻が光るとそのぶん明るい
    var wr = Math.round(G.lerp(172, 74, gl) + 80 * fl), wg = Math.round(G.lerp(196, 79, gl) + 84 * fl), wb = Math.round(G.lerp(214, 90, gl) + 90 * fl);
    var water = 'rgba(' + wr + ',' + wg + ',' + wb + ',0.80)';
    var rim = 'rgba(' + Math.min(255, wr + 60) + ',' + Math.min(255, wg + 60) + ',' + Math.min(255, wb + 60) + ',';
    var hl = 'rgba(' + Math.round(G.lerp(250, 196, gl) + 50 * fl) + ',' + Math.round(G.lerp(252, 204, gl) + 50 * fl) + ',255,';
    var k = L.W / 1366;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < D.channels.length; i++) {
      ch = D.channels[i];
      if (ch.qv < 0.012 || ch.front <= ch.s0 + 1) continue;
      var q = Math.min(1.3, ch.qv), wk = k * (1.5 + 15 * Math.pow(q, 0.75));
      var sA = Math.max(0, ch.s0 - 10), sB = Math.min(ch.front, ch.len);
      // ぬれて黒ずんだ岸
      if (ribbon(ctx, ch, sA, sB, wk, 5 * k)) { ctx.fillStyle = 'rgba(22,16,10,' + (0.30 * Math.min(1, q * 3)).toFixed(3) + ')'; ctx.fill(); }
      // 水（空の色を映す）
      if (ribbon(ctx, ch, sA, sB, wk, 0)) { ctx.fillStyle = water; ctx.fill(); }
      // 水面の光るふち（向こう岸）
      ctx.lineWidth = 1; ctx.strokeStyle = rim + (0.30 * Math.min(1, q * 2)).toFixed(3) + ')'; ctx.stroke();
      // 流れていく小さなさざなみ（ちらちら光りながら下流へ）
      ctx.setLineDash([2.5 * k, 19 * k, 1.5 * k, 31 * k, 3 * k, 26 * k]);
      ctx.lineDashOffset = -ch.ph;
      ctx.lineWidth = Math.max(1, wk * 0.20);
      ctx.strokeStyle = hl + (0.20 + 0.22 * Math.min(1, q) + 0.3 * fl).toFixed(3) + ')';
      strokePath(ctx, ch, sA, sB - 4);
      ctx.setLineDash([1.5 * k, 23 * k, 2.5 * k, 17 * k]);
      ctx.lineDashOffset = -ch.ph * 0.83 + 9;
      ctx.lineWidth = Math.max(0.8, wk * 0.12);
      strokePath(ctx, ch, sA, sB - 4, 0.22);
      ctx.setLineDash([]);
      // 小石（葉っぱが引っかかる所）
      if (ch.front > ch.snag) {
        D.at(ch, ch.snag, tmp);
        var sc = D.scale(tmp[1]) * k, ox = -tmp[3] * wk * 0.30 * sc, oy = tmp[2] * wk * 0.12 * sc;
        ctx.fillStyle = G.rgb(G.mixRGB([150, 140, 126], [64, 66, 74], gl));
        ctx.beginPath(); ctx.ellipse(tmp[0] + ox, tmp[1] + oy, 5.5 * sc, 3.2 * sc, 0.3, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.30 - 0.15 * gl + 0.3 * fl).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(tmp[0] + ox - 1.5 * sc, tmp[1] + oy - 1.2 * sc, 2.4 * sc, 1.1 * sc, 0.3, 0, 6.2832); ctx.fill();
      }
    }
  };
  function strokePath(ctx, ch, sA, sB, off) {   // off: 流れの中心から横へずらす（流れの幅に対する割合）
    var p = ch.pts, i0 = Math.max(0, Math.floor(sA / ch.step)), i1 = Math.min(ch.n - 1, Math.floor(sB / ch.step));
    if (i1 - i0 < 1) return;
    var o = off ? off * (1.5 + 15 * Math.pow(Math.min(1.3, ch.qv), 0.75)) * L.W / 1366 : 0;
    ctx.beginPath();
    for (var i = i0; i <= i1; i++) {
      var x = p[i * 2], y = p[i * 2 + 1];
      if (o) { var j = Math.min(i, ch.n - 2), tx = p[j * 2 + 2] - p[j * 2], ty = p[j * 2 + 3] - p[j * 2 + 1], tl = Math.hypot(tx, ty) || 1; x -= ty / tl * o * D.scale(y); y += tx / tl * o * D.scale(y) * 0.4; }
      if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  D.info = function () {
    var o = { start: D.startId, rain: D.rainLevel, f: {}, ch: {} }, i;
    for (i = 0; i < D.basins.length; i++) o.f[D.basins[i].id] = +D.basins[i].f.toFixed(2);
    for (i = 0; i < D.channels.length; i++) { var c = D.channels[i]; if (c.front > 0) o.ch[c.key] = [Math.round(c.front), Math.round(c.len), +c.qv.toFixed(2)]; }
    return o;
  };
})();
