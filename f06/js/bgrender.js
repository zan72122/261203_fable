/* bgrender.js — 静的背景の自前ソフトウェアレンダラ（列ごとの高さ場マーチング）
 * 出力は RGBA バッファ。Canvas 2D の putImageData で貼るだけ。
 * メインスレッド / Worker 共用。
 */
(function (g) {
  'use strict';
  const U = g.U, S = g.S;
  const sstep = U.sstep, fbm = U.fbm, vnoise = U.vnoise, hash1 = U.hash1, hash2 = U.hash2;

  const SUN = [1.0, 0.955, 0.87];
  const AMB = [0.36, 0.43, 0.54];
  const HAZE = [0.70, 0.79, 0.90];
  const col = [0, 0, 0];

  /* ---------- 空 ---------- */
  function shadeSky(tx, ty) {
    // ty: 上向きの傾き (hy - y)/F
    const el = ty / Math.sqrt(1 + tx * tx);
    const t = sstep(0.0, 0.42, el);
    let r = 0.74 - 0.44 * t, gg = 0.84 - 0.34 * t, b = 0.95 - 0.10 * t;
    // 雲（高度 2200m の平面に投影）
    if (el > 0.004) {
      const k = 2200 / (el + 0.035);
      const cx = tx * k * 0.00042 + 3.7, cz = k * 0.00042;
      let c = fbm(cx, cz * 0.8, 5);
      c = sstep(0.50, 0.74, c) * sstep(0.0, 0.05, el);
      const lit = 0.86 + 0.14 * fbm(cx * 2.3 + 9, cz * 1.9, 3);
      r += (lit - r) * c; gg += (lit - gg) * c; b += (lit * 1.01 - b) * c;
    }
    col[0] = r; col[1] = gg; col[2] = b;
  }

  /* ---------- コンクリート（ダム下流面） ---------- */
  const CAT = [46, 122, 154];        // キャットウォークの高さ
  function shadeDam(x, y, z) {
    const r = Math.sqrt(x * x + z * z);
    const th = Math.atan2(x, z);
    const u = th * S.UA, v = y;
    const st = x / r, ct = z / r;
    const t = 1 - y / 186;
    const beta = 0.215 * Math.pow(t < 0 ? 0 : t, 0.25);
    const cb = 1 / Math.sqrt(1 + beta * beta), sb = beta * cb;
    let nx = -st * cb, ny = sb, nz = -ct * cb;
    let top = 0;
    if (r > 252.05 && y > 185.9) { nx = 0; ny = 1; nz = 0; top = 1; }

    const BW = S.BW;
    const bi = Math.floor(u / BW + 0.5), bu = u - bi * BW;
    const LH = 2.0, li = Math.floor(v / LH), fv = v / LH - li;

    // 基本色とブロック・リフトごとの色むら
    let a = 1 + (hash2(bi, li) - 0.5) * 0.085 + (hash1(bi * 7 + 3) - 0.5) * 0.07;
    const big = fbm(u / 31 + 2.2, v / 31 + 5.5, 4);
    a *= 0.86 + 0.28 * big;
    a *= 0.955 + 0.06 * vnoise(u * 5.1, v * 5.1) + 0.045 * vnoise(u * 19.3, v * 17.7);

    // 打継ぎ目（水平）と収縮目地（鉛直）、型枠のあと
    a *= 1 - 0.13 * sstep(0.085, 0.0, fv) + 0.03 * sstep(0.2, 0.09, fv);
    const jd = BW * 0.5 - Math.abs(bu);
    a *= 1 - 0.42 * sstep(0.26, 0.04, jd);
    const pu = (u + li * 1.37) / 3.2, pf = pu - Math.floor(pu);
    a *= 1 - 0.035 * sstep(0.035, 0.0, pf);

    // 雨だれ・水あか（鉛直の筋）
    const m1 = fbm(u / 43 + 8.8, v / 110 + 1.1, 2);
    const s1 = fbm(u * 1.15 + 3.0, v * 0.028 + 7.0, 4);
    const s1b = fbm(u * 0.33 + 13.0, v * 0.016 + 2.0, 3);
    let dark = sstep(0.48, 0.78, s1) * (0.36 + 1.0 * m1) * (0.6 + 0.6 * sstep(60, 186, v));
    dark += sstep(0.50, 0.76, s1b) * 0.42 * m1;
    dark += sstep(0.50, 0.70, fbm(u * 0.10 + 20.0, v * 0.006 + 4.0, 3)) * 0.22;
    const s2 = fbm(u * 2.3 + 40.0, v * 0.045 + 3.0, 3);
    let white = sstep(0.62, 0.86, s2) * (0.2 + 0.5 * (1 - m1));

    let rr = 0.605, gg = 0.582, bb = 0.538;
    let recess = 0, bright = 0;

    // 天端の高欄
    if (v > 184.6 && !top) { bright += 0.07; a *= 1 - 0.25 * sstep(0.12, 0.0, Math.abs(v - 184.6) - 0.02); const pp = u / 2.6; a *= 1 - 0.10 * sstep(0.06, 0.0, Math.abs(pp - Math.floor(pp) - 0.5)); }

    // 洪水吐（天端下の切り欠き）
    if (bi >= -5 && bi <= 5) {
      const hw = 5.4;
      if (v > 166.5 && v < 178.5 && Math.abs(bu) < hw + 0.9) {
        if (v > 167.5 && v < 177.5 && Math.abs(bu) < hw) {
          recess = 0.72 - 0.25 * sstep(177.5, 172, v) + 0.15 * sstep(-hw, hw, bu) * 0.4;
          if (v < 168.6) { recess = 0; bright += 0.10; }
        } else { bright += 0.045; }
      }
      if (v <= 167.5 && Math.abs(bu) < hw) {
        const f = Math.exp(-(167.5 - v) / 55);
        dark += f * (0.20 + 0.5 * sstep(0.35, 0.7, fbm(u * 1.9 + 5, v * 0.03, 3)));
        white += f * 0.25 * sstep(0.55, 0.8, s2);
      }
    }

    // キャットウォーク
    for (let k = 0; k < 3; k++) {
      const dv = v - CAT[k];
      if (dv > -3.4 && dv < 1.5) {
        if (dv >= 0) {
          const post = u / 2.2, pfx = post - Math.floor(post);
          bright += dv < 0.28 ? 0.16 : (dv > 1.15 ? 0.13 : (pfx < 0.12 ? 0.10 : -0.03));
          if (dv < 0.28) a *= 1.05;
        } else {
          a *= 1 - 0.50 * sstep(-3.4, -0.2, dv) * (dv > -2.3 ? 1 : sstep(-3.4, -2.3, dv) + 0.0);
        }
        const br = u / 6.5, bf = Math.abs(br - Math.floor(br) - 0.5);
        if (dv < 0 && dv > -1.6 && bf < 0.035) a *= 0.72;
      }
    }

    // 放水口（2門）: 門構え・ひさし・暗い口
    for (let k = 0; k < 2; k++) {
      const du = u - S.OUTLETS[k].th * S.UA;
      const adu = Math.abs(du);
      const hw = S.OUT_HW, y0 = S.OUT_Y0, y1 = S.OUT_Y1;
      if (adu < hw + 3.0 && v > y0 - 3.2 && v < y1 + 5.2) {
        // 門構え（張り出したコンクリート枠）
        a = 0.97 + 0.07 * vnoise(u * 3.1, v * 3.1) + 0.03 * vnoise(u * 17, v * 15);
        dark *= 0.25; white *= 0.2;
        bright += 0.035;
        if (v > y1 + 1.6) { bright += v > y1 + 4.4 ? 0.16 : 0.07; a *= 1 - 0.10 * sstep(0.2, 0.0, Math.abs(v - (y1 + 4.4))); }     // ひさしの前面と上端
        if (v < y0 - 1.4) { bright += 0.05; }
        if (du > hw + 1.6) bright += 0.06;                            // 日の当たる右の側面
        if (du < -hw - 1.6) a *= 0.86;
        a *= 1 - 0.3 * sstep(0.22, 0.0, Math.abs(adu - (hw + 3.0)));
        if (adu < hw && v > y0 && v < y1) {
          // 口の中（ゲートは動的レイヤが描く）
          recess = 0.93;
        } else if (adu < hw + 0.5 && v > y0 - 0.5 && v < y1 + 0.5) {
          a *= 0.7;
        }
      } else if (adu < hw + 6 && v > y0 - 6.5 && v <= y0 - 3.2 && adu < hw + 3.0 + (y0 - 3.2 - v) * 0.4) {
        a *= 1 - 0.35 * sstep(y0 - 6.5, y0 - 3.2, v);                 // 門構えの下の影
      }
      if (v <= y0 - 3.2 && adu < hw + 2.5) {
        const f = Math.exp(-(y0 - v) / 48) * sstep(hw + 2.5, hw - 1, adu);
        dark += f * (0.18 + 0.55 * sstep(0.35, 0.7, fbm(u * 1.7 + 9, v * 0.03 + 1, 3)));
        white += f * 0.45 * sstep(0.5, 0.78, s2);
      }
    }

    // 低い位置の小さな放流管
    if (v > 30 && v < 46) {
      for (let k = -1; k <= 1; k++) {
        const du = u - k * 2 * BW, dv = v - 39.5;
        const d2 = du * du + dv * dv;
        if (d2 < 9.5) {
          if (d2 < 5.3) recess = Math.max(recess, 0.9 - 0.25 * sstep(-2.3, 2.3, dv) * 0.0);
          else bright += 0.10;
        }
      }
    }
    if (v < 37) {
      for (let k = -1; k <= 1; k++) {
        const adu = Math.abs(u - k * 2 * BW);
        if (adu < 2.6) { const f = Math.exp(-(37 - v) / 22) * sstep(2.6, 0.5, adu); dark += f * 0.5; white += f * 0.3 * sstep(0.45, 0.75, s2); }
      }
    }

    // 基部は湿って暗く、うっすら緑
    const damp = sstep(34, 0, v) * (0.5 + 0.5 * big);
    dark += damp * 0.5;

    if (dark > 1) dark = 1;
    if (white > 1) white = 1;
    rr *= a; gg *= a; bb *= a;
    // 暗い筋：黒っぽく少し緑がかる
    rr *= 1 - 0.50 * dark; gg *= 1 - 0.455 * dark; bb *= 1 - 0.47 * dark;
    // 白い筋（エフロレッセンス）
    rr += (0.80 - rr) * white * 0.55; gg += (0.80 - gg) * white * 0.55; bb += (0.78 - bb) * white * 0.55;
    rr += bright; gg += bright; bb += bright * 0.97;
    if (top) { rr = 0.70; gg = 0.69; bb = 0.66; }

    // 岩盤との取り合い（接地の暗がり）
    const gap = y - S.valleyBase(x, z);
    const ao = sstep(26, 0, gap);
    rr *= 1 - 0.34 * ao; gg *= 1 - 0.31 * ao; bb *= 1 - 0.33 * ao;

    // ライティング
    let dif = nx * S.Lx + ny * S.Ly + nz * S.Lz;
    if (dif < 0) dif = 0;
    const lit = S.sunlit(x, z);
    const sun = dif * lit * 1.30;
    const amb = 0.50 + 0.30 * ny;
    const bounce = 0.07 * (1 - ny) * sstep(120, 0, y);
    col[0] = rr * (SUN[0] * sun + AMB[0] * amb + bounce * 0.9);
    col[1] = gg * (SUN[1] * sun + AMB[1] * amb + bounce * 0.85);
    col[2] = bb * (SUN[2] * sun + AMB[2] * amb + bounce * 0.7);
    if (recess > 0) {
      const k = 1 - recess;
      col[0] = col[0] * k + 0.035 * recess; col[1] = col[1] * k + 0.04 * recess; col[2] = col[2] * k + 0.05 * recess;
    }
  }

  /* ---------- 地面・岩・樹木 ---------- */
  let wallK = 0;      // 樹冠の側面らしさ（renderCols が画素ごとに設定）
  function shadeTerrain(x, y, z, nx, ny, nz, tree, tid, rock, cav, zc, bed, wref, ref) {
    let rr, gg, bb;
    let dif = nx * S.Lx + ny * S.Ly + nz * S.Lz;
    let lit = S.sunlit(x, z);
    let amb = 0.40 + 0.45 * ny;
    if (tree > 0.25) {
      // 樹冠：個体ごとに緑を変え、下ほど暗く
      const conifer = tid < 0.5;
      const hv = tid * 7.31 % 1;
      if (conifer) { rr = 0.046 + 0.026 * hv; gg = 0.100 + 0.04 * hv; bb = 0.052 + 0.016 * hv; }
      else { rr = 0.082 + 0.05 * hv; gg = 0.158 + 0.055 * hv; bb = 0.050 + 0.022 * hv; }
      const top = sstep(0, conifer ? 10 : 7.5, tree);
      const tex = 0.45 + 1.1 * fbm(x * 1.7 + y * 0.9, z * 1.7 + y * 1.3, 3);
      let k = (0.30 + 0.80 * top) * tex * (0.78 + 0.44 * fbm(x / 70 + 1.9, z / 70 + 6.1, 2));
      if (wallK > 0) {
        // 側面は枝葉の段（高さ方向のむら）で崩す
        const lay = 0.50 + 1.0 * fbm((x + z) * 0.45 + tid * 40, y * 0.8 + tid * 17, 2);
        k *= 1 + (lay - 1) * wallK;
        // 影の地図は (x,z) の天辺でしか引けず、側面では列ごとに明暗が割れる。高さで決まる穏やかな陰りに置き換える
        lit += (0.9 * sstep(1.5, 7.5, tree) - lit) * wallK;
      }
      rr *= k; gg *= k; bb *= k;
      dif = dif * 0.75 + 0.16;                 // 葉は光を通すので少し柔らかく
      amb *= 0.45 + 0.55 * top;
    } else {
      // 岩
      const n = fbm(x / 13 + 2.1, z / 13 + y / 9, 4);
      const st = vnoise(x * 0.9 + z * 0.3, y * 0.22 + z * 0.1);       // 岩の層理・割れ目
      const fine = vnoise(x * 3.7, z * 3.7 + y * 2.9);
      const gr = 0.27 + 0.20 * n + 0.08 * st + 0.05 * fine;
      rr = gr * 1.04; gg = gr * 0.99; bb = gr * 0.92;
      // さび色・黒い水の筋
      const rust = sstep(0.52, 0.8, fbm(x / 7 + 30, y / 16 + z / 9, 3));
      rr *= 1 - 0.06 * rust; gg *= 1 - 0.17 * rust; bb *= 1 - 0.30 * rust;
      const wst = sstep(0.58, 0.85, fbm(x * 0.5 + z * 0.4, y * 0.035 + 3, 3));
      rr *= 1 - 0.36 * wst; gg *= 1 - 0.34 * wst; bb *= 1 - 0.31 * wst;
      // 岩肌の細かな凹凸（急斜面でも縦に流れないよう y を混ぜる）
      const mr = fbm(x * 0.47 + y * 0.33, z * 0.47 - y * 0.41, 3);
      dif *= 0.50 + 1.0 * mr;
      // くぼみは暗く
      const cv = 0.55 + 0.75 * cav;
      rr *= cv; gg *= cv; bb *= cv;
      // 岩でない所・緩い所は下草と低木
      let veg = (1 - sstep(0.25, 0.7, rock)) + sstep(0.70, 0.90, ny + (n - 0.5) * 0.5) * 0.85;
      if (veg > 1) veg = 1;
      veg *= sstep(5, 14, y - (z < 74 ? ref - 16 * sstep(74, 40, z) : -2 + (S.LAKE + 2) * sstep(236, 280, z)));   // 湖岸の裸地（境目は z でなめらかに）。下流の段丘は草地
      const vk = 0.6 + 0.8 * fine;
      rr += (0.105 * vk - rr) * veg; gg += (0.185 * vk - gg) * veg; bb += (0.055 * vk - bb) * veg;
      // 高い所に残雪
      if (y > 470) {
        const sn = sstep(0.62, 0.74, fbm(x / 60 + 7, z / 60 + 3, 3) + (y - 560) / 900) * sstep(0.5, 0.8, ny);
        rr += (0.93 - rr) * sn; gg += (0.95 - gg) * sn; bb += (0.98 - bb) * sn;
      }
      // 河床：白っぽい丸石（水が来ると上を水が覆う）
      if (bed > 0.01) {
        const st2 = vnoise(x * 1.9 + 3.3, z * 1.9 + 1.1), st3 = vnoise(x * 5.3, z * 5.3);
        const g0 = (0.29 + 0.13 * st2 + 0.07 * st3) * (0.85 + 0.3 * fbm(x / 6 + 4, z / 6 + 2, 2));
        const k = bed;
        rr += (g0 * 1.02 - rr) * k; gg += (g0 * 0.99 - gg) * k; bb += (g0 * 0.92 - bb) * k;
        dif = dif * (1 - bed) + (0.55 + 0.6 * st2) * Math.max(0, dif) * bed;
      }
      // 水際は濡れて暗い
      const wet = sstep(5.5, 0.5, y - wref);
      rr *= 1 - 0.40 * wet; gg *= 1 - 0.36 * wet; bb *= 1 - 0.32 * wet;
    }
    if (dif < 0) dif = 0;
    // 遠景は森のきめと雲の影
    if (zc > 900) {
      lit *= 0.60 + 0.40 * sstep(0.36, 0.56, fbm(x / 520 + 1.5, z / 520 + 4.5, 3));
      const sp = 0.8 + 0.4 * vnoise(x / 9, z / 9);
      rr *= sp; gg *= sp; bb *= sp;
    }
    const sun = dif * lit * 1.55;
    col[0] = rr * (SUN[0] * sun + AMB[0] * amb);
    col[1] = gg * (SUN[1] * sun + AMB[1] * amb);
    col[2] = bb * (SUN[2] * sun + AMB[2] * amb);
  }

  /* ---------- 湖・減勢池 ---------- */
  function shadeWater(x, z, zc, pool, gh, wl) {
    if (pool) {
      const lit = S.sunlit(x, z);
      const depth = wl - gh;
      const sh = Math.exp(-depth / 2.2);                     // 浅い所は川底が透ける
      const n = fbm(x / 9 + 1, z / 9 + 2, 3);
      const rip = fbm(x / 2.6 + 5, z / 1.3 + 9, 3);
      const k = 0.50 + 0.50 * lit;
      let r = 0.045 + 0.04 * n, gg = 0.20 + 0.07 * n, b = 0.185 + 0.06 * n;
      const st = 0.30 + 0.25 * vnoise(x * 0.8, z * 0.8);
      r += (st * 0.95 - r) * sh * 0.8; gg += (st * 1.0 - gg) * sh * 0.8; b += (st * 0.85 - b) * sh * 0.8;
      const sky = sstep(0.52, 0.75, rip) * 0.22;
      r += (0.55 - r) * sky; gg += (0.68 - gg) * sky; b += (0.80 - b) * sky;
      col[0] = r * k; col[1] = gg * k; col[2] = b * k;
      return;
    }
    // 氷河由来の濁りを帯びたエメラルド色。遠いほど空を映して淡い
    const far = sstep(450, 2600, zc);
    const n = fbm(x / 140 + 3, z / 55 + 1, 3);
    const band = sstep(0.50, 0.72, fbm(x / 520 + 9, z / 130 + 4, 3));       // 風の当たる帯
    let r = 0.11 + 0.17 * far, gg = 0.42 + 0.17 * far, b = 0.40 + 0.23 * far;
    r += 0.03 * (n - 0.5); gg += 0.05 * (n - 0.5); b += 0.04 * (n - 0.5);
    r += (0.46 - r) * band * 0.26; gg += (0.68 - gg) * band * 0.26; b += (0.76 - b) * band * 0.26;
    const sh = Math.exp(-(S.LAKE - gh) / 5);
    r += (0.40 - r) * sh * 0.55; gg += (0.62 - gg) * sh * 0.55; b += (0.52 - b) * sh * 0.55;
    col[0] = r; col[1] = gg; col[2] = b;
  }

  /* ---------- 列レンダラ ---------- */
  const Z_NEAR = 30, Z_FAR = 9000;
  S.FG_Z = 285;       // これより手前は前景レイヤにも書き出す

  /* 列 [x0,x1) を描く。out: (x1-x0)*H*4 の RGBA、fg: 同サイズ（前景のみ不透明）
     step: 画素ピッチ（プレビュー用の間引き。1=等倍） */
  function renderCols(cam, x0, x1, out, fg) {
    const H = cam.H, F = cam.F, cw = x1 - x0;
    const stepK = 2.6 / F;      // 歩幅：画素ひとつ分の 2.6 倍（どの切り出しでも同じきめ）
    const py = cam.py, hy = cam.hy;
    S.buildShadow();
    const lakeTop = new Int32Array(1);

    for (let sx = x0; sx < x1; sx++) {
      const tx = (sx + 0.5 - cam.cx) / F;
      const dirx = cam.fx + tx * cam.rx, dirz = cam.fz + tx * cam.rz;
      const latx = cam.rx, latz = cam.rz;           // 横方向（法線の差分用）
      const ci = sx - x0;
      let yTop = H;
      let zc = Z_NEAR;
      let pzc = zc, ph = S.sceneH(cam.px + dirx * zc, cam.pz + dirz * zc, 5, zc);
      let pmat = S.mat;
      let psy = hy - F * (ph - py) / zc;
      // 直前サンプルの属性
      let pnx = 0, pny = 1, pnz = 0, ptree = S.tree, ptid = S.tid, prock = S.rock, pcav = S.cav, pvalid = false, pgh = S.gh;
      let pbed = S.bed, pwref = S.wref, pref = S.ref;
      let lake0 = -1, lake1 = -1;                   // 湖の行範囲 [lake0, lake1)

      while (zc < Z_FAR && yTop > 0) {
        // 歩幅：近くは細かく、ダム付近は特に細かく
        let dz = zc * stepK;
        if (dz < 0.6) dz = 0.6; else if (dz > 30) dz = 30;
        const wxp = cam.px + dirx * zc, wzp = cam.pz + dirz * zc;
        const r2p = wxp * wxp + wzp * wzp;
        if (r2p > 46000 && r2p < 69000 && wzp > -60) dz = dz * 0.35 < 0.3 ? 0.3 : (dz * 0.35 > 0.6 ? 0.6 : dz * 0.35);
        else if (wzp < S.WEIR_Z && wzp > -300 && Math.abs(wxp - S.riverX(wzp)) < 70) { for (let q = 0; q < 3; q++) { if (Math.abs(wzp - S.DROPS[q].z + 1.8) < 9) { dz *= 0.4; break; } } }
        zc += dz;
        const o = zc < 1200 ? 5 : (zc < 3500 ? 4 : 3);
        const wx = cam.px + dirx * zc, wz = cam.pz + dirz * zc;
        const h = S.sceneH(wx, wz, o, zc);
        const mat = S.mat, tree = S.tree, tid = S.tid, rock = S.rock, cav = S.cav, gh = S.gh;
        const bed = S.bed, wref = S.wref, wl = S.wl, ref = S.ref;
        const sy = hy - F * (h - py) / zc;
        if (sy < yTop - 0.5) {
          let j0 = Math.ceil(sy - 0.5);
          if (j0 < 0) j0 = 0;
          const j1 = yTop;
          // 法線（地形のみ）。視線方向の差分は前サンプルから、横方向は 1 回だけ追加評価
          let nx = 0, ny = 1, nz = 0;
          if (mat === 0) {
            const e = zc < 500 ? 0.7 : zc * 0.0016;
            const hl = S.sceneH(wx + latx * e, wz + latz * e, o, zc);
            const hb = S.sceneH(wx - dirx * e, wz - dirz * e, o, zc);
            const dl = (hl - h) / e;
            const dn = Math.sqrt(dirx * dirx + dirz * dirz);
            const df = (h - hb) / (e * dn);
            // 勾配 (dl を lat 方向, df を dir 方向)
            const gx = dl * latx + df * dirx / dn, gz = dl * latz + df * dirz / dn;
            const il = 1 / Math.sqrt(gx * gx + gz * gz + 1);
            nx = -gx * il; ny = il; nz = -gz * il;
          }
          const dzs = zc - pzc, dh = h - ph;
          for (let j = j1 - 1; j >= j0; j--) {
            const yc = j + 0.5;
            const q = hy - yc;
            let u = (F * (ph - py) - q * pzc) / (q * dzs - F * dh);
            if (!(u >= 0)) u = 0; else if (u > 1) u = 1;
            const zi = pzc + u * dzs, hi = ph + u * dh;
            const xi = cam.px + dirx * zi, zw = cam.pz + dirz * zi;
            let m = mat;
            if (mat === 2 || mat === 3) { if (u < 0.999 && pmat !== mat) m = pmat === 1 ? 1 : 0; }
            if (m === 1) {
              shadeDam(xi, hi, zw);
            } else if (m === 2) {
              shadeWater(xi, zw, zi, false, pmat === 2 ? pgh + (gh - pgh) * u : gh);
              if (lake1 < 0) lake1 = j + 1;
              lake0 = j;
            } else if (m === 3) {
              shadeWater(xi, zw, zi, true, pmat === 3 ? pgh + (gh - pgh) * u : gh, wl);
            } else {
              let ax = nx, ay = ny, az = nz, tr = tree;
              wallK = 0;
              if (pmat === 0 && mat === 0) {
                const w = 1 - u;
                if (pvalid) {
                  ax = nx + (pnx - nx) * w; ay = ny + (pny - ny) * w; az = nz + (pnz - nz) * w;
                  const il = 1 / Math.sqrt(ax * ax + ay * ay + az * az);
                  ax *= il; ay *= il; az *= il;
                }
                // 手前のサンプルが隠れていても、高さに沿って属性は補間する（樹冠の側面が一色の柱にならない）
                tr = tree + (ptree - tree) * w;
                // 樹冠の切り立った側面：高さ場の勾配は列ごとに暴れるので、こちら向きの穏やかな法線へ寄せる
                if (tr > 0.25 && dh > 2.2 * dzs) {
                  let wl = (dh / dzs - 2.2) / 3; if (wl > 1) wl = 1;
                  const dn = Math.sqrt(dirx * dirx + dirz * dirz);
                  ax += (-dirx / dn * 0.9 - ax) * wl; ay += (0.44 - ay) * wl; az += (-dirz / dn * 0.9 - az) * wl;
                  const il = 1 / Math.sqrt(ax * ax + ay * ay + az * az);
                  ax *= il; ay *= il; az *= il;
                  wallK = wl;
                }
              } else if (mat !== 0) {
                ax = pnx; ay = pny; az = pnz; tr = ptree;
              }
              shadeTerrain(xi, hi, zw, ax, ay, az, tr, mat === 0 ? tid : ptid, mat === 0 ? rock : prock, mat === 0 ? cav : pcav, zi,
                mat === 0 ? pbed + (bed - pbed) * u : pbed, mat === 0 ? wref : pwref, mat === 0 ? ref : pref);
            }
            // 空気遠近
            const dist = zi * Math.sqrt(1 + tx * tx);
            const fgk = 1 - Math.exp(-dist / 5200);
            let r = col[0] + (HAZE[0] - col[0]) * fgk;
            let gg = col[1] + (HAZE[1] - col[1]) * fgk;
            let b = col[2] + (HAZE[2] - col[2]) * fgk;
            // 簡易トーンカーブ
            r = r / (1 + r * 0.16) * 1.16; gg = gg / (1 + gg * 0.16) * 1.16; b = b / (1 + b * 0.16) * 1.16;
            const k = (j * cw + ci) * 4;
            out[k] = r * 255; out[k + 1] = gg * 255; out[k + 2] = b * 255; out[k + 3] = 255;
            if (fg && zi < S.FG_Z) { fg[k] = out[k]; fg[k + 1] = out[k + 1]; fg[k + 2] = out[k + 2]; fg[k + 3] = 255; }
          }
          yTop = j0;
          pnx = nx; pny = ny; pnz = nz; pvalid = mat === 0;
        } else {
          pvalid = false;
        }
        pzc = zc; ph = h; pmat = mat; psy = sy; ptree = tree; ptid = tid; prock = rock; pcav = cav; pgh = gh;
        pbed = bed; pwref = wref; pref = ref;
      }
      // 空
      for (let j = yTop - 1; j >= 0; j--) {
        shadeSky(tx, (hy - (j + 0.5)) / F);
        const k = (j * cw + ci) * 4;
        out[k] = col[0] * 255; out[k + 1] = col[1] * 255; out[k + 2] = col[2] * 255; out[k + 3] = 255;
      }
      // 湖面の映り込み（対岸の山と空を上下反転してにじませる）
      if (lake0 >= 0) {
        const shore = lake0;                        // 対岸の水際の行
        for (let j = lake0; j < lake1; j++) {
          const dj = j - shore;
          let jm = shore - 1 - Math.floor(dj * (0.9 + 0.5 * hash2(sx >> 1, j)));
          if (jm < 0) jm = 0;
          const k = (j * cw + ci) * 4, km = (jm * cw + ci) * 4;
          const kk = 0.50 * Math.exp(-dj / (F * 0.025)) + 0.06;
          out[k] += (out[km] - out[k]) * kk;
          out[k + 1] += (out[km + 1] - out[k + 1]) * kk;
          out[k + 2] += (out[km + 2] - out[k + 2]) * kk;
        }
      }
    }
  }

  g.BG = { renderCols: renderCols };
})(typeof self !== 'undefined' ? self : this);
