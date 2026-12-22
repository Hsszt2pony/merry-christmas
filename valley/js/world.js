/* 雪谷的几何：地形、松林、小屋、一根一根的松针、灯。全部由种子推出来。 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const F = (a) => new Float32Array(a);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  function makeNoise(rnd) {
    const P = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) P[i] = rnd();
    const n = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j;
      f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
      const h = (a, b) => P[((a & 255) << 8) | (b & 255)];
      const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
      return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
    };
    const fbm = (x, y, o) => { let s = 0, a = 0.5; for (let k = 0; k < (o || 4); k++) { s += a * n(x, y); const t = 1.6 * x + 1.2 * y; y = -1.2 * x + 1.6 * y; x = t; a *= 0.5; } return s; };
    const ridge = (x, y) => { let s = 0, a = 0.5, w = 1; for (let k = 0; k < 6; k++) { let v = 1 - Math.abs(2 * n(x, y) - 1); v *= v; s += a * v * w; w = clamp(v * 1.6, 0, 1); const t = 1.6 * x + 1.25 * y; y = -1.25 * x + 1.6 * y; x = t; a *= 0.5; } return s; };
    return { n, fbm, ridge };
  }

  const TREE = [0, 0, -1];
  const LAKE = { x: 0, z: 24, a: 38, b: 21.5 };

  window.buildWorld = function (G, tier) {
    const { gl } = G;
    const rnd = Crystal.rng(20261225), NZ = makeNoise(Crystal.rng(77));
    const W = {};

    /* ---------- 地形 ---------- */
    const lakeD = (x, z) => Math.hypot((x - LAKE.x) / LAKE.a, (z - LAKE.z) / LAKE.b) + 0.10 * (NZ.fbm(x * 0.07 + 40, z * 0.07 + 40) - 0.45);
    function height(x, z) {
      const l = lakeD(x, z), r = Math.hypot(x, z);
      const shore = sm(0.985, 1.16, l);
      let h = -0.9 + 1.55 * shore;
      const out = clamp(l - 1.05, 0, 9);
      h += shore * (NZ.fbm(x * 0.045, z * 0.045) - 0.42) * 7.5 * sm(0.1, 1.3, out);
      h += out * out * 0.30 + out * 0.9;
      h += shore * (NZ.fbm(x * 0.35, z * 0.35, 3) - 0.44) * 0.55;
      const flat = Math.exp(-((x - TREE[0]) ** 2 + (z - TREE[2]) ** 2) / 34);
      h = h + (0.95 - h) * flat * shore;
      const m = sm(105, 235, r);
      if (m > 0) h += m * (NZ.ridge(x * 0.0095 + 3, z * 0.0095 + 1) * 74 + NZ.fbm(x * 0.05, z * 0.05) * 9 - 12);
      return h;
    }
    W.height = height;
    const seg = tier ? 230 : 170, ext = 330, pos = [], nor = [], idx = [];
    const warp = (u) => { const s = Math.sign(u), a = Math.abs(u); return s * (a * 0.16 + Math.pow(a, 2.3) * 0.84) * ext; };
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const x = warp(i / seg * 2 - 1), z = warp(j / seg * 2 - 1) + 4;
      const e = 0.25 + Math.hypot(x, z) * 0.008;
      const h = height(x, z);
      const nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz);
      pos.push(x, h, z); nor.push(nx / l, 2 * e / l, nz / l);
      if (i < seg && j < seg) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    W.ground = G.mesh({ attrs: [{ data: F(pos), size: 3 }, { data: F(nor), size: 3 }], index: new Uint32Array(idx), count: idx.length });
    /* 小人踩的是真正画出来的那张网格，不是连续的高度函数，否则脚会悬空 */
    const gx = [], gz = [];
    for (let i = 0; i <= seg; i++) { const w = warp(i / seg * 2 - 1); gx.push(w); gz.push(w + 4); }
    const cell = (a, v) => { let lo = 0, hi = seg; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= v) lo = m; else hi = m; } return lo; };
    W.groundAt = (x, z) => {
      const i = cell(gx, x), j = cell(gz, z), u = (x - gx[i]) / (gx[i + 1] - gx[i]), v = (z - gz[j]) / (gz[j + 1] - gz[j]), h = (a, b) => pos[(b * (seg + 1) + a) * 3 + 1];
      const a = h(i, j), b = h(i, j + 1), c = h(i + 1, j), d = h(i + 1, j + 1);
      return u + v < 1 ? a + (c - a) * u + (b - a) * v : d + (b - d) * (1 - u) + (c - d) * (1 - v);
    };
    W.onLake = (x, z) => Math.hypot((x - LAKE.x) / LAKE.a, (z - LAKE.z) / LAKE.b) < 1.2;
    const lk = [], K = 64;
    for (let i = 0; i < K; i++) for (const t of [i, i + 1]) { const a = -t / K * TAU; if (t === i) lk.push(LAKE.x, LAKE.z); lk.push(LAKE.x + Math.cos(a) * LAKE.a * 1.22, LAKE.z + Math.sin(a) * LAKE.b * 1.22); }
    W.lake = G.mesh({ attrs: [{ data: F(lk), size: 2 }], count: K * 3 });

    /* ---------- 小屋：散在湖岸与坡上 ---------- */
    const hs = [[-13.5, -7.5, 0.55, 1.0], [-20.5, -2.5, 0.95, 0.9], [11.8, -9.5, -0.5, 1.05], [19.5, -5.0, -0.85, 0.92], [27.5, -13.5, -0.6, 1.0], [-29.5, -13.0, 0.7, 1.05], [4.5, -23, -0.1, 1.05]];
    const hp = [], hn = [], hm = [];
    const smoke = [];
    W.cabins = []; W.boxes = []; W.seats = [];
    let base = [0, 0, 0], rot = 0, scl = 1;
    const put = (p, n, m) => {
      const c = Math.cos(rot), s = Math.sin(rot);
      hp.push(base[0] + (p[0] * c + p[2] * s) * scl, base[1] + p[1] * scl, base[2] + (-p[0] * s + p[2] * c) * scl);
      hn.push(n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c); hm.push(...m);
    };
    const quad = (a, b, c, d, mat, seed, uv) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const n = GLX.M.norm(GLX.M.cross(u, v)), P = [a, b, c, d];
      const U = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (const k of [0, 1, 2, 0, 2, 3]) put(P[k], n, [mat, U[k][0], U[k][1], seed || 0]);
    };
    const box = (x0, y0, z0, x1, y1, z1, mat, sd) => {
      const uvw = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]], X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], mat, sd, uvw(X, Y));
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], mat, sd, uvw(X, Y));
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], mat, sd, uvw(Z, Y));
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], mat, sd, uvw(Z, Y));
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], mat, sd, uvw(X, Z));
    };
    hs.forEach((h, i) => {
      base = [h[0], height(h[0], h[1]) - 0.12, h[1]]; rot = h[2]; scl = h[3] * 1.12;
      const w = 1.75, d = 1.35, e = 1.75, r = 3.15, ov = 0.34, sd = i * 0.137 + 0.05;
      box(-w, -0.8, -d, w, e, d, 0, sd);
      for (const s of [1, -1]) { // 山墙
        const x = w * s, a = [x, e, d * s], b = [x, e, -d * s], c = [x, r - 0.1, 0];
        quad(a, b, c, c, 0, sd, [[0, 1], [2, 1], [1, 2.2], [1, 2.2]]);
      }
      for (const s of [1, -1]) { // 屋顶上的厚雪
        const zo = (d + ov) * s, ye = e - 0.22, x = w + ov, T = 0.27;
        const A = [-x * s, ye, zo], B = [x * s, ye, zo], C = [x * s, r, 0], D = [-x * s, r, 0];
        const up = (p) => [p[0], p[1] + T, p[2]];
        quad(up(A), up(B), up(C), up(D), 1, sd); quad(A, B, up(B), up(A), 1, sd);
        quad(B, C, up(C), up(B), 1, sd); quad(D, A, up(A), up(D), 1, sd); quad(B, A, D, C, 0, sd);
      }
      const win = (x, y, z, ww, hh, side) => {
        const o = 0.02;
        if (side === 'z') quad([x - ww, y - hh, z + o], [x + ww, y - hh, z + o], [x + ww, y + hh, z + o], [x - ww, y + hh, z + o], 2, sd + x);
        else quad([z + o * side, y - hh, x + ww * side], [z + o * side, y - hh, x - ww * side], [z + o * side, y + hh, x - ww * side], [z + o * side, y + hh, x + ww * side], 2, sd + side);
      };
      win(-1.0, 0.95, d, 0.36, 0.40, 'z'); win(1.0, 0.95, d, 0.36, 0.40, 'z');
      win(0, 0.95, w, 0.40, 0.40, 1); win(0, 0.95, -w, 0.40, 0.40, -1);
      quad([-0.34, -0.1, d + 0.03], [0.34, -0.1, d + 0.03], [0.34, 1.25, d + 0.03], [-0.34, 1.25, d + 0.03], 4, sd);
      box(0.65, 2.0, -0.72, 1.12, 3.65, -0.25, 3, sd); box(0.60, 3.65, -0.77, 1.17, 3.78, -0.20, 1, sd);
      const c = Math.cos(rot), s = Math.sin(rot), at = (x, y, z) => [base[0] + (x * c + z * s) * scl, base[1] + y * scl, base[2] + (-x * s + z * c) * scl];
      W.cabins.push([...at(0, 0.9, d + 0.9), 1]);
      W.boxes.push({ x: base[0], y: base[1], z: base[2], rot, hw: w * scl, hd: d * scl, door: at(0, 1.62, d + 0.55) });
      const ch = at(0.88, 3.8, -0.48);
      for (let k = 0; k < 7; k++) smoke.push(...ch, k / 7 + i * 0.31);
    });
    /* 树下的礼物 */
    for (let i = 0; i < 9; i++) {
      const a = -0.35 + i / 8 * (Math.PI + 0.7), r = 1.75 + rnd() * 0.75, x = Math.cos(a) * r, z = TREE[2] + Math.sin(a) * r;
      base = [x, height(x, z) - 0.05, z]; rot = rnd() * 3; scl = 0.75 + rnd() * 0.5;
      const w = 0.26 + rnd() * 0.16, h = 0.24 + rnd() * 0.30, d = 0.24 + rnd() * 0.12;
      box(-w, 0, -d, w, h, d, 5, i % 3); box(-w - 0.01, 0, -0.045, w + 0.01, h + 0.012, 0.045, 6, 0); box(-0.045, 0, -d - 0.01, 0.045, h + 0.012, d + 0.01, 6, 0);
      box(-0.10, h, -0.03, -0.01, h + 0.09, 0.03, 6, 0); box(0.01, h, -0.03, 0.10, h + 0.09, 0.03, 6, 0);
    }
    /* 篝火：一圈石头、几根柴、两条长凳 */
    const fx = 6.0, fz = -3.4; W.fire = [fx, height(fx, fz), fz]; scl = 1;
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; base = [fx + Math.cos(a) * 0.46, W.fire[1] - 0.04, fz + Math.sin(a) * 0.46]; rot = -a + i; const s = 0.085 + 0.03 * Math.sin(i * 5.1); box(-s, 0, -s * 0.8, s, s * 1.5, s * 0.8, 3, 0); }
    for (let i = 0; i < 4; i++) { base = [fx, W.fire[1] + 0.02 + i * 0.045, fz]; rot = i * 0.8 + 0.3; box(-0.34, 0, -0.045, 0.34, 0.085, 0.045, 0, 0.3); }
    for (const [dx, dz, r] of [[-0.35, -1.45, 0.24], [-1.55, 0.25, 1.75]]) {
      base = [fx + dx, height(fx + dx, fz + dz) - 0.06, fz + dz]; rot = r;
      box(-0.62, 0.16, -0.17, 0.62, 0.30, 0.17, 0, 0.7); box(-0.46, 0, -0.12, -0.34, 0.16, 0.12, 0, 0.2); box(0.34, 0, -0.12, 0.46, 0.16, 0.12, 0, 0.2);
      box(0.28, 0.30, -0.15, 0.60, 0.335, 0.15, 1, 0);
      W.seats.push([fx + dx - Math.cos(r) * 0.12, base[1] + 0.3, fz + dz + Math.sin(r) * 0.12]);
    }
    W.houses = G.mesh({ attrs: [{ data: F(hp), size: 3 }, { data: F(hn), size: 3 }, { data: F(hm), size: 4 }], count: hp.length / 3 });

    /* ---------- 松树网格与分布 ---------- */
    const pp = [], pn = [], TI = tier ? 10 : 7, SE = tier ? 13 : 9;
    for (let t = 0; t < TI; t++) {
      const f = t / TI, y0 = 0.09 + f * 0.80, y1 = y0 + (tier ? 0.24 : 0.30) * (1 - f * 0.45), r0 = 0.235 * Math.pow(1 - f, 0.85) + 0.022;
      for (let s = 0; s < SE; s++) {
        const a0 = (s + t * 0.37) / SE * TAU, a1 = (s + 1 + t * 0.37) / SE * TAU, am = (a0 + a1) / 2;
        const j = (a) => r0 * (0.86 + 0.28 * Crystal.rng(Math.round(a * 997) + t * 31)());
        const top = [0, Math.min(1, y1), 0], v = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
        const A = v(a0, j(a0) * 0.80, y0 + 0.022), B = v(a1, j(a1) * 0.80, y0 + 0.022), C = v(am, j(am) * 1.16, y0 - 0.020);
        for (const T of [[top, C, A], [top, B, C]]) {
          const n = GLX.M.norm(GLX.M.cross(GLX.M.sub(T[1], T[0]), GLX.M.sub(T[2], T[0])));
          for (const q of T) { pp.push(...q); pn.push(...GLX.M.norm([n[0] * 0.7 + q[0] * 1.2, n[1] * 0.7 + 0.12, n[2] * 0.7 + q[2] * 1.2])); }
        }
      }
    }
    const pines = [], want = tier ? 2700 : 1300;
    for (let k = 0; k < want * 14 && pines.length < want; k++) {
      const a = rnd() * TAU, r = 9 + Math.pow(rnd(), 0.72) * 165, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const l = lakeD(x, z); if (l < 1.14) continue;
      const den = NZ.fbm(x * 0.03 + 9, z * 0.03 + 9);
      if (den < 0.40 + 0.10 * sm(40, 10, r) && rnd() > 0.10) continue;
      if (r < 13.5 && z > -9) continue;
      if (z > -4 && Math.abs(x) < 34) continue;
      if (Math.abs(x) < 6 && z > -20 && z < 3) continue;
      if (hs.some((h) => Math.hypot(h[0] - x, h[1] - z) < 4.0 || (z > h[1] && z < h[1] + 11 && Math.abs(x - h[0] * (1 - (z - h[1]) * 0.015)) < 2.6))) continue;
      const near = sm(60, 18, r), s = (3.4 + rnd() * 4.4) * (1 - 0.18 * near);
      pines.push([x, height(x, z) - 0.15, z, s, rnd() * TAU, 0.85 + rnd() * 0.5, r]);
    }
    { // 湖的南岸：飞进来的镜头会从上面掠过，树矮一些
      const r2 = Crystal.rng(4242);
      for (let k = 0; k < 900; k++) {
        const x = (r2() - 0.5) * 96, z = 47 + r2() * 42; if (lakeD(x, z) < 1.16 || (Math.abs(x) >= 34 && z < 56) || NZ.fbm(x * 0.05 + 30, z * 0.05) < 0.45) continue;
        if (pines.some((p) => Math.hypot(p[0] - x, p[2] - z) < 1.7)) continue;
        pines.push([x, height(x, z) - 0.15, z, 2.6 + r2() * 2.4, r2() * TAU, 0.85 + r2() * 0.5, Math.hypot(x, z)]); if (pines.length > want + (tier ? 260 : 130)) break;
      }
    }
    pines.sort((a, b) => a[6] - b[6]);
    W.pineList = pines.map((p) => ({ x: p[0], y: p[1], z: p[2], s: p[3], r: 0.25 * p[3] * p[5], cool: 0 }));
    const I = [], J = [];
    for (const p of pines) { I.push(p[0], p[1], p[2], p[3]); J.push(p[4], p[5]); }
    const pine = (n) => G.mesh({ attrs: [{ data: F(pp), size: 3 }, { data: F(pn), size: 3 }, { data: F(I), size: 4, div: 1 }, { data: F(J), size: 2, div: 1 }], count: pp.length / 3, inst: n });
    W.pines = pine(pines.length); W.pineCount = pines.length;

    /* ---------- 地面影子：R = 月影，G = 树根附近的暗 ---------- */
    const SR = 78, SZ = tier ? 2048 : 1024, cv = document.createElement('canvas');
    cv.width = cv.height = SZ;
    const x = cv.getContext('2d'), k = SZ / 2 / SR, m = window.MOON, dx = -m[0] / m[1], dz = -m[2] / m[1];
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, SZ, SZ);
    x.globalCompositeOperation = 'multiply';
    const P2 = (a, b) => [(a + SR) * k, (b + SR) * k];
    const shadow = (px, pz, hh, r) => {
      const [ax, ay] = P2(px, pz), [bx, by] = P2(px + dx * hh, pz + dz * hh), l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * r * k, ny = (bx - ax) / l * r * k;
      x.fillStyle = 'rgb(60,255,255)'; x.beginPath(); x.moveTo(ax + nx, ay + ny); x.lineTo(bx, by); x.lineTo(ax - nx, ay - ny); x.arc(ax, ay, r * k, 0, TAU); x.fill();
      const g = x.createRadialGradient(ax, ay, 0, ax, ay, r * k * 1.7); g.addColorStop(0, 'rgb(255,120,255)'); g.addColorStop(1, 'rgb(255,255,255)');
      x.fillStyle = g; x.beginPath(); x.arc(ax, ay, r * k * 1.7, 0, TAU); x.fill();
    };
    for (const p of pines) if (p[6] < SR + 10) shadow(p[0], p[2], p[3] * 0.95, p[3] * 0.2);
    for (const h of hs) shadow(h[0], h[1], 3.0, 1.9);
    shadow(TREE[0], TREE[2], 9.5, 2.6);
    const soft = document.createElement('canvas'); soft.width = soft.height = SZ;
    const sx2 = soft.getContext('2d'); sx2.filter = `blur(${SZ / 1024 * 1.8}px)`; sx2.drawImage(cv, 0, 0);
    W.shadow = G.texture({ src: soft, mip: true }); W.shadowR = SR;

    /* ---------- 圣诞树：枝 → 小枝 → 针 ---------- */
    const Y0 = 1.0, HT = 9.2, nb = [], nd = [], nk = [], bulbs = [], bk = [], orn = [], ok = [];
    const GA = 2.39996323, BR = tier ? 230 : 170, tips = [], twigs = [];
    for (let i = 0; i < BR; i++) {
      const f = Math.pow(i / BR, 0.80), y = Y0 + 0.35 + f * (HT - 0.55), a = i * GA + rnd() * 0.3;
      const L = (3.25 * Math.pow(1 - f, 0.88) + 0.16) * (0.88 + rnd() * 0.24);
      const at = (s) => { const r = L * s; return [Math.cos(a) * r, y + r * 0.20 - L * 0.36 * s * s + 0.10 * L * s * s * s * s, TREE[2] + Math.sin(a) * r]; };
      const nt = Math.max(3, Math.round(L / (tier ? 0.105 : 0.14)));
      for (let t = 0; t < nt; t++) {
        const s = 0.14 + 0.86 * (t + rnd() * 0.5) / nt, p = at(s), q = at(s - 0.03), dir = GLX.M.norm(GLX.M.sub(p, q));
        const side = t % 2 ? 1 : -1, lt = (0.16 + 0.62 * Math.min(1, L * 0.45) * (1 - s * 0.72)) * (0.8 + rnd() * 0.4);
        const px = -Math.sin(a) * side, pz = Math.cos(a) * side;
        const td = GLX.M.norm([dir[0] * 0.75 + px * 0.8, dir[1] * 0.6 - 0.10 + rnd() * 0.12, dir[2] * 0.75 + pz * 0.8]);
        twigs.push({ p, d: t >= nt - 2 ? dir : td, l: lt, s, f });
      }
      tips.push({ a, L, y, at, f });
    }
    // 灯：一部分缠着树螺旋上升，一部分散在枝头
    const spiral = tier ? 520 : 380, scatter = tier ? 300 : 200;
    const radAt = (f) => 3.25 * Math.pow(1 - f, 0.88) + 0.16;
    for (let i = 0; i < spiral; i++) {
      const f = Math.pow(i / spiral, 0.82) * 0.965, a = f * TAU * 7.5, r = radAt(f) * (0.90 + 0.06 * Math.sin(i * 1.7));
      bulbs.push([Math.cos(a) * r, Y0 + 0.42 + f * (HT - 0.6) - r * 0.10 + 0.07 * Math.sin(i * 0.9), TREE[2] + Math.sin(a) * r, 0.050 + rnd() * 0.016]);
      bk.push([i % 5 === 0 ? 2 : 0, rnd(), f, 0]);
    }
    for (let i = 0; i < scatter; i++) {
      const b = tips[Math.floor(Math.pow(rnd(), 1.6) * tips.length)], p = b.at(0.62 + rnd() * 0.40);
      bulbs.push([p[0], p[1] + 0.05, p[2], 0.044 + rnd() * 0.022]); bk.push([1, rnd(), b.f, 0]);
    }
    // 每根小枝预先算好周围灯泡给它的光（A、B 两种颜色分开存）
    for (const w of twigs) {
      const c = GLX.M.add(w.p, w.d, w.l * 0.6); let A = 0, B = 0;
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i], dy = b[1] - c[1]; if (dy > 1 || dy < -1) continue;
        const r2 = (b[0] - c[0]) ** 2 + dy * dy + (b[2] - c[2]) ** 2; if (r2 > 1) continue;
        const v = 0.030 / (0.016 + r2) * (1 - r2); if (bk[i][0] === 1) B += v; else A += v;
      }
      w.A = Math.min(3.2, A * 0.62); w.B = Math.min(3.2, B * 0.75);
    }
    for (const w of twigs) {
      const n = Math.max(4, Math.round(w.l / (tier ? 0.026 : 0.042))), d = w.d, u = GLX.M.norm(GLX.M.cross(d, [0, 1, 0.01])), v = GLX.M.cross(u, d);
      const snowy = NZ.fbm(w.p[0] * 1.6 + 20, w.p[2] * 1.6 + w.p[1]) > 0.47 - w.s * 0.05;
      for (let i = 0; i < n; i++) {
        const s = i / n, o = GLX.M.add(w.p, d, s * w.l), a = i * GA + w.s * 9, len = (0.115 + rnd() * 0.055) * (1 - 0.45 * s), ca = Math.cos(a), sa = Math.sin(a);
        const up = v[1] * sa > 0.25;
        nb.push(...o);
        nd.push((d[0] * 0.75 + u[0] * ca + v[0] * sa) * len, (d[1] * 0.75 + u[1] * ca + v[1] * sa) * len - 0.012, (d[2] * 0.75 + u[2] * ca + v[2] * sa) * len);
        nk.push(snowy && up && rnd() < 0.86 ? 0.72 + rnd() * 0.28 : 0, w.A, w.B, rnd());
      }
    }
    W.needles = G.mesh({ attrs: [{ data: F([0, 1, 2]), size: 1 }, { data: F(nb), size: 3, div: 1 }, { data: F(nd), size: 3, div: 1 }, { data: F(nk), size: 4, div: 1 }], count: 3, inst: nb.length / 3 });
    W.needleCount = nb.length / 3;
    // 树心：挡住背后的光
    const co = [], cn = [];
    for (let i = 0; i < 14; i++) for (const [y0, y1, r0, r1] of [[0.4, 1.3, 0.20, 0.17], [1.35, 9.6, 1.15, 0.02]]) {
      const a = i / 14 * TAU, b = (i + 1) / 14 * TAU, v = (t, r, y) => [Math.cos(t) * r, y, TREE[2] + Math.sin(t) * r];
      const A = v(a, r0, y0), B = v(b, r0, y0), C = v(b, r1, y1), D = v(a, r1, y1);
      for (const q of [A, C, B, A, D, C]) { co.push(...q); cn.push(Math.cos(a) * 0.4, -0.9, Math.sin(a) * 0.4); }
    }
    W.core = G.mesh({ attrs: [{ data: F(co), size: 3 }, { data: F(cn), size: 3 }, { data: F(new Array(co.length / 3 * 4).fill(0).map((_, i) => (i % 4 === 0 ? (Math.floor(i / 4) % 12 < 6 ? 3 : 7) : 0))), size: 4 }], count: co.length / 3 });

    const quadC = { data: F([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 };
    const sprite = (attrs, n) => G.mesh({ attrs: [quadC, ...attrs], count: 4, inst: n, mode: gl.TRIANGLE_STRIP });
    W.sprite = sprite;
    bulbs.push([0, 10.75, TREE[2], 0.42]); bk.push([2, 0, 1, 1]);
    // 山谷里的人家：林子间一点一点的暖灯
    for (let i = 0, n = 0; i < 900 && n < 95; i++) {
      const a = rnd() * TAU, r = 26 + Math.pow(rnd(), 0.8) * 125, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (lakeD(x, z) < 1.2 || (z > -14 && r < 40)) continue;
      const y = height(x, z) + 1.0; if (y > 26) continue;
      const g = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < g; k++) { bulbs.push([x + k * 0.9, y + rnd() * 0.3, z + rnd(), 0.13 + rnd() * 0.05]); bk.push([2, rnd(), 0, 2]); n++; }
    }
    W.bulbs = sprite([{ data: F(bulbs.flat()), size: 4, div: 1 }, { data: F(bk.flat()), size: 4, div: 1 }], bulbs.length);

    // 彩球
    const no = tier ? 120 : 90;
    for (let i = 0; i < no; i++) {
      const b = tips[Math.floor(Math.pow((i + rnd()) / no, 1.05) * (tips.length - 8))], s = 0.74 + rnd() * 0.24, p = b.at(s), r = (0.085 + rnd() * 0.075) * (1 - b.f * 0.35);
      orn.push(p[0], p[1] - r - 0.05, p[2], r); ok.push(i % 3, rnd(), 0);
    }
    const sp = [], sx = [], SU = 18, SV = 12;
    for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) { const a = i / SU * TAU, b = j / SV * Math.PI; sp.push(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)); if (i < SU && j < SV) { const q = j * (SU + 1) + i; sx.push(q, q + 1, q + SU + 1, q + 1, q + SU + 2, q + SU + 1); } }
    W.orns = G.mesh({ attrs: [{ data: F(sp), size: 3 }, { data: F(orn), size: 4, div: 1 }, { data: F(ok), size: 3, div: 1 }], index: new Uint16Array(sx), count: sx.length, inst: no });

    W.smoke = sprite([{ data: F(smoke), size: 4, div: 1 }], smoke.length / 4);

    /* ---------- 雪与水汽的种子 ---------- */
    const seeds = (n, w) => { const o = new Float32Array(n * w); for (let i = 0; i < o.length; i++) o[i] = rnd(); return o; };
    const NS = tier ? 15000 : 7000;
    W.snow = sprite([{ data: seeds(NS, 4), size: 4, div: 1 }, { data: seeds(NS, 4), size: 4, div: 1 }], NS);
    W.vapor = sprite([{ data: seeds(900, 4), size: 4, div: 1 }], 900);
    W.top = [0, 10.75, TREE[2]];
    return W;
  };

  /* 把一段字采样成雪粒的落点 */
  window.textPoints = function (G, W, lines, count, font) {
    const cv = document.createElement('canvas'), wd = 1400, ht = 760; cv.width = wd; cv.height = ht;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let y = lines.length > 1 ? 210 : ht / 2;
    for (const l of lines) {
      let s = l.size; x.font = `${l.weight || 600} ${s}px ${font}`;
      const w = x.measureText(l.text).width; if (w > wd * 0.96) { s *= wd * 0.96 / w; x.font = `${l.weight || 600} ${s}px ${font}`; }
      x.fillText(l.text, wd / 2, y); y += l.gap || 300;
    }
    const d = x.getImageData(0, 0, wd, ht).data, pts = [];
    for (let j = 0; j < ht; j += 2) for (let i = 0; i < wd; i += 2) if (d[(j * wd + i) * 4 + 3] > 120) pts.push(i, j);
    const n = pts.length / 2, a = new Float32Array(count * 4), h = new Float32Array(count * 4), r = Crystal.rng(5);
    for (let k = 0; k < count; k++) {
      const p = Math.floor((k + r()) / count * n) % Math.max(1, n);
      a[k * 4] = ((pts[p * 2] || 0) + r() * 2 - wd / 2) / (wd / 2); a[k * 4 + 1] = -((pts[p * 2 + 1] || 0) + r() * 2 - ht / 2) / (wd / 2);
      a[k * 4 + 2] = a[k * 4] * 0.5 + 0.5; a[k * 4 + 3] = 0;
      for (let q = 0; q < 4; q++) h[k * 4 + q] = r();
    }
    return W.sprite([{ data: a, size: 4, div: 1 }, { data: h, size: 4, div: 1 }], count);
  };
})();
