/* 小人和雪人的身体：建模、骨架、姿态。世界里发生的事在 walker.js。 */
(function () {
  'use strict';
  const M = GLX.M, TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (dt, k) => 1 - Math.exp(-dt * k);
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ---------- 矩阵 ---------- */
  const mat = (...v) => new Float32Array(v);
  const Tr = (x, y, z) => mat(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1);
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return mat(1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1); };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return mat(c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1); };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return mat(c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); };
  const Sc = (s) => mat(s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1);
  const Rq = (q) => { const m = M.qmat3(q); return mat(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1); };
  const mul = (...m) => m.reduce(M.mul);
  const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  const NONE = new Float32Array(16), PARTS = 15; // 全零的矩阵 = 这个部件不画

  /* ---------- 建模工具：旋转面、椭球、棍子 ----------
   * 材质 0 外套 1 皮肤（脸在着色器里画） 2 帽子围巾 3 白绒 4 裤子 5 手套 6 靴子 7 铜 8 灯火 9 木 10 雪 11 胡萝卜 12 煤 13 钢 */
  function sculpt() {
    const P = [], N = [], K = [];
    const grid = (part, m, nu, nv, f) => {
      const q = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) q.push(f(i / nu * TAU, j / nv));
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + nu + 1;
        for (const k of [a, b, a + 1, a + 1, b, b + 1]) { P.push(...q[k][0]); N.push(...M.norm(q[k][1])); K.push(part, m); }
      }
    };
    const ell = (part, m, c, r, fine) => grid(part, m, fine || 16, fine ? fine * .6 | 0 : 10, (a, v) => {
      const b = v * Math.PI, n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
      return [[c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], [n[0] / r[0], n[1] / r[1], n[2] / r[2]]];
    });
    const lathe = (part, m, pr, o = [0, 0, 0]) => { // 轮廓自下而上给出，法线朝外
      const n = pr.length - 1;
      grid(part, m, 18, n, (a, v) => {
        const i = Math.round(v * n), p = pr[i], u = pr[Math.max(0, i - 1)], w = pr[Math.min(n, i + 1)], dr = w[0] - u[0], dy = w[1] - u[1];
        return [[o[0] + Math.cos(a) * p[0], o[1] + p[1], o[2] + Math.sin(a) * p[0]], [Math.cos(a) * dy, -dr, Math.sin(a) * dy]];
      });
    };
    const stick = (part, m, a, b, r0, r1) => { // 从 a 到 b 的一根棍，两头收圆
      const d = M.norm(M.sub(b, a)), u = M.norm(M.cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), w = M.cross(d, u), S = [[0, 0], [.01, .8], [.05, 1], [.5, 1], [.95, 1], [.99, .8], [1, 0]];
      grid(part, m, 9, 6, (t, v) => { const s = S[Math.round(v * 6)], r = mix(r0, r1, s[0]) * s[1], n = M.add(u.map((x) => x * Math.cos(t)), w, Math.sin(t)); return [M.add(M.add(a, M.sub(b, a), s[0]), n, r), M.add(n, d, s[0] < .02 ? -1 : s[0] > .98 ? 1 : 0)]; });
    };
    const box = (part, m, c, h) => { // 中心、半边长
      for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
        const u = (ax + 1) % 3, v = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = s;
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = [0, 0, 0]; p[ax] = c[ax] + s * h[ax]; p[u] = c[u] + a * h[u]; p[v] = c[v] + b * h[v]; return p; });
        for (const i of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { P.push(...q[i]); N.push(...n); K.push(part, m); }
      }
    };
    const done = (G) => { const F = (a) => new Float32Array(a); return G.mesh({ attrs: [{ data: F(P), size: 3 }, { data: F(N), size: 3 }, { data: F(K), size: 2 }], count: P.length / 3 }); };
    return { grid, ell, lathe, stick, box, done };
  }

  /* 小人：0 身体 1 头 2 左臂 3 右臂 4 5 大腿 6 围巾尾 7 灯笼 8 树枝 9 10 小腿 11 12 脚 13 14 冰刀 */
  const LEG = .47, L1 = .22, L2 = .21, ANK = .045;
  function bodyMesh(G) {
    const { ell, lathe, stick, done } = sculpt();
    lathe(0, 0, [[.02, .34], [.165, .33], [.186, .36], [.178, .48], [.160, .62], [.138, .75], [.100, .84], [.02, .87]]);
    lathe(0, 3, [[.16, .318], [.196, .322], [.208, .345], [.200, .376], [.170, .384]]);
    lathe(0, 2, [[.09, .775], [.132, .785], [.148, .822], [.136, .862], [.09, .880]]);
    for (const y of [.47, .57, .67]) ell(0, 3, [0, y, .180 - (y - .47) * .16], [.017, .017, .011]);
    ell(1, 1, [0, .155, 0], [.185, .172, .178]);
    lathe(1, 2, [[.182, .235], [.190, .285], [.172, .345], [.125, .400], [.06, .430], [.005, .436]]);
    lathe(1, 3, [[.165, .196], [.198, .200], [.210, .228], [.200, .258], [.170, .264]]);
    ell(1, 3, [0, .468, 0], [.062, .060, .062]);
    for (const a of [2, 3]) {
      lathe(a, 0, [[.044, -.250], [.060, -.232], [.060, -.140], [.057, -.050], [.046, .010], [.005, .034]]);
      lathe(a, 3, [[.046, -.272], [.068, -.266], [.070, -.240], [.052, -.230]]);
      ell(a, 5, [0, -.305, 0], [.052, .060, .056]);
    }
    for (const i of [0, 1]) {
      lathe(4 + i, 4, [[.054, -L1], [.062, -.12], [.069, .01], [.03, .06]]); ell(4 + i, 4, [0, -L1, 0], [.056, .056, .056]);
      lathe(9 + i, 4, [[.052, -.12], [.055, 0]]);
      lathe(9 + i, 6, [[.050, -.222], [.058, -.18], [.064, -.075]]);
      lathe(9 + i, 3, [[.056, -.100], [.078, -.092], [.078, -.062], [.054, -.054]]);
      ell(11 + i, 6, [0, 0, -.006], [.060, .045, .064]); ell(11 + i, 6, [0, -.006, .052], [.061, .039, .086]);
      stick(13 + i, 13, [0, -.070, -.075], [0, -.066, .150], .010, .009); ell(13 + i, 13, [0, -.050, -.020], [.012, .024, .014]); ell(13 + i, 13, [0, -.050, .078], [.012, .024, .014]);
    }
    ell(6, 2, [0, -.170, 0], [.056, .180, .020]); ell(6, 3, [0, -.335, 0], [.052, .022, .018]);
    lathe(7, 7, [[.005, -.066], [.052, -.064], [.046, -.050], [.012, -.026], [.010, .000]]);
    lathe(7, 8, [[.034, -.150], [.041, -.108], [.034, -.064]]);
    lathe(7, 7, [[.005, -.176], [.050, -.174], [.050, -.156], [.034, -.150]]);
    stick(8, 9, [0, .09, 0], [.02, -.80, .01], .015, .007); stick(8, 9, [.01, -.42, 0], [.11, -.60, .03], .008, .004);
    return done(G);
  }

  /* 雪人：0 身子 1 脑袋 2 眼睛和嘴 3 鼻子 4 5 胳膊 6 帽子 7 围巾 8 扣子。0 4 5 8 以身子半径为 1，其余以脑袋半径为 1 */
  function manMesh(G) {
    const { grid, ell, lathe, stick, done } = sculpt();
    for (const p of [0, 1]) grid(p, 10, 34, 22, (a, v) => { // 手拍出来的球，不太圆
      const f = (a, b) => { const n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)], r = 1 + .022 * Math.sin(n[0] * 5 + n[1] * 3 + p) + .020 * Math.sin(n[1] * 7 - n[2] * 4) + .016 * Math.sin(n[2] * 9 + n[0] * 6 + 2); return n.map((x) => x * r); };
      const b = clamp(v * Math.PI, .001, Math.PI - .001), q = f(a, b), da = M.sub(f(a + .02, b), f(a - .02, b)), db = M.sub(f(a, b + .02), f(a, b - .02)), n = M.cross(da, db);
      return [q, M.dot(n, q) < 0 ? n.map((x) => -x) : n];
    });
    const on = (x, y, k) => [x * k, y * k, Math.sqrt(Math.max(0, 1 - x * x - y * y)) * k];
    for (const s of [1, -1]) ell(2, 12, on(.34 * s, .20, .99), [.105, .115, .085]);
    for (let i = -2; i <= 2; i++) ell(2, 12, on(i * .150, -.43 + .042 * i * i, .99), [.050, .050, .045]);
    stick(3, 11, [0, -.04, .86], [.03, -.10, 1.72], .165, .025);
    for (const i of [0, 1]) { const s = i ? -1 : 1, q = (x, y, z) => [x * s, y, z]; stick(4 + i, 9, q(.80, .30, .10), q(1.78, .86, .22), .052, .030); stick(4 + i, 9, q(1.42, .65, .17), q(1.60, 1.06, .20), .028, .014); stick(4 + i, 9, q(1.50, .70, .18), q(1.90, .70, .34), .026, .013); }
    lathe(6, 2, [[.86, .50], [.90, .66], [.82, .94], [.60, 1.18], [.28, 1.32], [.01, 1.35]]);
    lathe(6, 3, [[.74, .40], [.94, .42], [1.0, .55], [.95, .69], [.78, .72]]); ell(6, 3, [0, 1.46, 0], [.27, .26, .27]);
    lathe(7, 2, [[.60, -.92], [1.00, -.90], [1.12, -.72], [1.03, -.53], [.66, -.46]]);
    stick(7, 2, [.40, -.68, .90], [.50, -1.62, 1.44], .155, .185); stick(7, 3, [.50, -1.60, 1.43], [.515, -1.71, 1.47], .19, .19);
    for (const y of [.52, .20, -.12]) ell(8, 12, on(0, y, 1), [.062, .062, .045]);
    return done(G);
  }

  const COATS = [
    [[.50, .045, .040], [.90, .72, .42]], [[.62, .33, .045], [.10, .22, .34]], [[.055, .22, .13], [.62, .07, .06]],
    [[.060, .120, .32], [.80, .42, .10]], [[.32, .055, .16], [.62, .78, .84]], [[.10, .30, .33], [.85, .36, .26]],
  ];
  const SCARVES = [[.58, .050, .045], [.06, .27, .17], [.70, .36, .06], [.09, .17, .42]];
  const REST = [.16, .085, .045, .80, .86, .95, .92, .27, .04, .016, .016, .020, .50, .58, .68];
  function dress(seed) {
    const c = COATS[seed % COATS.length], skin = [[.86, .56, .42], [.74, .45, .31], [.92, .64, .50]][(seed >>> 4) % 3];
    return [...c[0], ...skin, ...c[1], .82, .84, .88, .055, .060, .085, ...c[1].map((x) => x * .75), .10, .050, .028, .34, .20, .075, 1, .56, .20, ...REST];
  }
  const dressMan = (i) => { const c = dress(0); SCARVES[i % SCARVES.length].forEach((x, k) => { c[6 + k] = x; }); return c; };

  function makeBody(x, z, yaw, seed) {
    return {
      p: [x, 0, z], yaw, head: yaw, v: [0, 0], vy: 0, air: false, phase: 0, sit: 0, lie: 0, throwT: 9, wave: 0, look: 0, nod: 0, scarf: 0, swing: [0, 0], swingV: [0, 0], tilt: [0, 0], ice: 0, amp: 0, t: seed % 7,
      sk: 0, effort: 0, brake: 0, brakeK: 0, edge: 0, side: 1, w: 0, airK: 0, squat: 0, dip: 0, spinA: 0, spinK: 0, push: 0, low: 0, pen: null, penK: 0, point: .9, // 滑冰、推雪球、写字
      feet: [0, 1].map(() => ({ p: [x, 0, z], on: true, yaw })), lantern: [x, 1, z], colors: dress(seed), m: new Float32Array(16 * PARTS),
    };
  }

  /* 一条腿蹬一次冰的轨迹。u 是一个来回里的位置：
   * 0 落冰 → .34 单脚滑行 → .50 换脚、开始向外蹬 → .64 蹬直 → .76 离冰 → 收回到身体下面。[u, 向外, 向前, 离冰, 脚尖外撇] */
  const STRIDE = [[0, .064, .085, 0, .05], [.16, .040, .06, 0, .02], [.34, .048, .02, 0, .10], [.50, .13, -.04, 0, .34], [.64, .265, -.15, 0, .48], [.76, .225, -.245, .075, .32], [.88, .11, -.10, .090, .08]];
  const TAB = 96, table = new Float32Array(TAB * 4);
  { // 周期的三次曲线，速度连续，动作才不会一顿一顿
    const n = STRIDE.length, K = (i) => { const w = Math.floor(i / n), k = STRIDE[((i % n) + n) % n]; return [k[0] + w, ...k.slice(1)]; };
    const tan = (i, c) => (K(i + 1)[c] - K(i - 1)[c]) / (K(i + 1)[0] - K(i - 1)[0]);
    for (let s = 0; s < TAB; s++) { const u = s / TAB; let i = 0; while (i < n - 1 && STRIDE[i + 1][0] <= u) i++; const a = K(i), b = K(i + 1), h = b[0] - a[0], t = (u - a[0]) / h, t2 = t * t, t3 = t2 * t;
      for (let c = 1; c < 5; c++) table[s * 4 + c - 1] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * tan(i, c) + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * tan(i + 1, c); }
  }
  const stride = (u, c) => { u = (u - Math.floor(u)) * TAB; const i = Math.floor(u), f = u - i; return mix(table[(i % TAB) * 4 + c], table[((i + 1) % TAB) * 4 + c], f); };

  /* 两节的腿：给出胯和脚踝，求膝盖。够不着时把脚踝拉回来 */
  function bone(a, b, pole) { // 从 a 指向 b 的骨头，局部 -y 沿骨头，z 朝前
    const y = M.norm(M.sub(a, b)), z = M.norm(M.add(pole, y, -M.dot(pole, y))), x = M.cross(y, z);
    return mat(x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1);
  }
  function leg(hip, foot, pole) {
    const d = M.sub(foot, hip), l = clamp(Math.hypot(...d), .10, L1 + L2 - .003), e = M.norm(d), z = M.norm(M.add(pole, e, -M.dot(pole, e)));
    const c = clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1), s = Math.sqrt(1 - c * c), knee = M.add(M.add(hip, e, L1 * c), z, L1 * s), end = M.add(hip, e, l);
    return [bone(hip, knee, pole), bone(knee, end, pole), end];
  }

  /* 一个人的状态 → 各个部件的矩阵。所有动作都是“站着”加上几份按权重混合的偏移，所以怎么切换都连续 */
  function pose(b, dt, holds) {
    b.t += dt;
    const sp = Math.hypot(b.v[0], b.v[1]);
    b.amp += (clamp(sp / 4.2, 0, 1.15) - b.amp) * ease(dt, 10);
    b.airK += ((b.air ? 1 : 0) - b.airK) * ease(dt, b.air ? 16 : 12); b.squat *= Math.exp(-dt * 6); b.dip += (b.squat * 1.3 - b.dip) * ease(dt, 14); // 落地：很快但连续地沉下去，再站起来
    b.brakeK += (b.brake - b.brakeK) * ease(dt, b.brake ? 9 : 6);
    b.penK += ((b.pen ? 1 : 0) - b.penK) * ease(dt, 7);
    const s = Math.sin(b.phase), A = b.amp * (1 - b.ice), L = b.lie, S = b.sit, air = b.airK, P = b.push, W = b.penK, Z = b.spinK, wv = Math.sin(b.t * 3.2) * L;
    const G = b.ice * smooth(sp / 1.5) * (1 - air), B = b.brakeK * b.ice * (1 - air), E = G * b.effort * (1 - B), K = G * (1 - b.effort) * (1 - B);
    const u = b.sk, cu = (o) => Math.cos((u - o) * TAU), idle = Math.sin(b.t * 1.9) * .010 * (1 - A) * (1 - G);

    const crouch = A * (.012 + .070 * s * s) + E * (.105 + .014 * Math.cos(u * TAU * 2)) + K * .055 + B * .125 + b.dip + P * (.03 + .15 * b.low) + W * .035 + S * .17;
    const hip = LEG - crouch + idle, px = E * .055 * Math.sin(u * TAU), sway = E * .075 * Math.sin(u * TAU - .7);
    const yaw = b.yaw + b.spinA + E * .11 * cu(.10), ca = Math.cos(b.yaw), sa = Math.sin(b.yaw);
    const root = mul(Tr(b.p[0] + ca * sway, b.p[1] + b.ice * .036 + L * .13, b.p[2] - sa * sway), Rx(b.tilt[1]), Rz(-b.tilt[0]), Ry(yaw), Rx(-Math.PI / 2 * L), Rz(-E * .09 * Math.sin(u * TAU)));
    const put = (i, m) => b.m.set(m, i * 16);

    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1, f = b.phase + i * Math.PI, sf = Math.sin(f), v = u + i * .5;
      let x = .078, y = 0, z = A * .26 * sf, pit = A * (.80 * Math.max(0, Math.cos(f + .9)) - .28 * Math.pow(Math.max(0, sf), 4)), turn = .07;
      y += A * .115 * Math.pow(Math.max(0, Math.cos(f)), 1.3);
      x += E * (stride(v, 0) - .078) + K * .012 + B * .05; z += E * stride(v, 1) + K * sg * .05 + B * sg * .06; const lift = Math.max(0, stride(v, 2)); y += E * lift; turn += E * stride(v, 3); pit += E * lift * 5;
      x += Z * (i ? -.085 : -.06); y += air * (.05 + .06 * i) + Z * i * .13; z += air * (i ? .07 : -.12) + S * .29 - Z * i * .05; pit += air * .55 + Z * i * .7; x += L * (.09 + .06 * wv);
      const [th, sh, end] = leg([sg * .078 + px, hip, 0], [sg * x, ANK + y, z], [sg * (.10 + .35 * E), 0, 1]), ft = mul(root, Tr(...end), Ry(sg * turn), Rx(pit));
      put(4 + i, M.mul(root, th)); put(9 + i, M.mul(root, sh)); put(11 + i, ft); put(13 + i, b.ice > .04 && !L ? M.mul(ft, Sc(Math.min(1, b.ice * 1.05))) : NONE);
      const q = at(ft, [0, 0, .03]); b.feet[i] = { p: q, on: y < .012 && !b.air, yaw: yaw + sg * turn };
    }

    const pitch = .15 * A + E * .40 + K * .15 + B * .16 + P * (.16 + .42 * b.low) + W * .13 + b.dip * 1.6;
    const torso = mul(root, Tr(px, hip, 0), Ry(s * .10 * A - E * .14 * cu(.14)), Rx(pitch), Rz(E * .05 * Math.sin(u * TAU)), Tr(0, -.40, 0));
    put(0, torso);
    // 胳膊：fwd 向前抬，out 向外张
    const th = clamp(b.throwT / .42, 0, 1), arc = th < 1 ? (th < .35 ? th / .35 * 2.6 : 2.6 * (1 - (th - .35) / .65) - .5 * Math.sin((th - .35) / .65 * Math.PI)) : 0;
    const free = (1 - P) * (1 - W), out = .24 + .12 * A + .30 * air + .36 * K + .20 * E + .62 * B, bal = Math.sin(b.t * 1.7) * .10 * K, hold = holds ? 1 : 0, lieOut = 1.45 * L + .55 * wv;
    const fwdL = (-s * .88 * A + E * (.42 + .80 * cu(.64)) + K * .22 + bal + B * .55 + S * .95 + air * .5) * free + P * (1.30 + .10 * s * A - .25 * b.low) + W * b.point + arc;
    const fwdR = ((s * .88 * A * (1 - hold) + hold * (.85 - s * .12 * A) * (1 - E * .35) + E * (.10 + (hold ? .42 : .80) * cu(.14)) - bal + S * (hold ? -.70 : .95)) * (1 - L)) * (1 - P) + P * (1.30 - .10 * s * A - .25 * b.low);
    const up = (o) => mix(o, 2.70, Z), outL = up(out * free + .02 * P + .04 * W) + lieOut + b.wave * (2.25 + .35 * Math.sin(b.t * 9)), outR = up(out * .9 * (1 - P) + .02 * P) + lieOut;
    const armL = mul(torso, Tr(.150, .775, 0), Rz(outL), Rx(-fwdL * (1 - Z)));
    put(2, armL);
    const armR = mul(torso, Tr(-.150, .775, 0), Rz(-outR), Rx(-fwdR * (1 - Z))); put(3, armR);
    put(8, W > .03 ? mul(armL, Tr(0, -.30, 0), Sc(W)) : NONE);
    put(1, mul(torso, Tr(0, .862, 0), Ry(b.look), Rx(b.nod - pitch * .72 + W * .30 + P * .18 + .05 * S + idle * 2), Rz(-E * .05 * Math.sin(u * TAU))));
    put(6, mul(torso, Tr(-.055, .840, -.115), Rx(.10 + b.scarf - pitch * .5 + .10 * Math.sin(b.t * 7.3) * Math.min(1, sp * .3)), Rz(.12 + .06 * Math.sin(b.t * 5.1) + clamp(b.w * .16, -.5, .5) * b.ice)));
    // 灯笼是个单摆：跟着手的位置，倒向加速度的反方向。推雪球时挂在腰上
    const hand = M.mix(at(armR, [0, -.335, 0]), at(torso, [-.235, .53, -.04]), smooth(P));
    b.hv = b.hand ? [(hand[0] - b.hand[0]) / Math.max(dt, .004), (hand[2] - b.hand[2]) / Math.max(dt, .004)] : [0, 0]; b.hand = hand;
    const kv = mix(.10, .055, b.ice), want = [clamp((b.hv[0] * sa + b.hv[1] * ca) * kv, -.7, .7), clamp((b.hv[0] * ca - b.hv[1] * sa) * kv, -.7, .7)], h = Math.min(dt, .033);
    for (let i = 0; i < 2; i++) { b.swingV[i] += ((want[i] - b.swing[i]) * 60 - b.swingV[i] * 4) * h; b.swing[i] = clamp(b.swing[i] + b.swingV[i] * h, -1, 1); }
    const lan = holds ? mul(Tr(hand[0], hand[1], hand[2]), Ry(b.yaw), Rx(b.swing[0]), Rz(-b.swing[1])) : NONE;
    put(7, lan); b.lantern = holds ? at(lan, [0, -.11, 0]) : [0, -50, 0];
  }

  /* 装扮按次序出现，每样带一点回弹 */
  const back = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
  function poseMan(m, dt) {
    m.t += dt; m.wob *= Math.exp(-dt * 2.4); m.wave = Math.max(0, m.wave - dt); for (let i = 0; i < m.pop.length; i++) m.pop[i] += dt * 2.6;
    const w = Math.sin(m.t * 15) * m.wob, base = mul(Tr(m.p[0], m.p[1], m.p[2]), Rz(w * .10), Rx(w * .06)), put = (i, x) => m.m.set(x, i * 16), k = (i) => (m.step >= i ? back(m.pop[i]) : 0);
    const bc = Tr(0, m.r0 * .86, 0), y1 = m.r0 * .86 + m.r0 * .80 + m.r1 * .78, body = mul(base, bc, Ry(m.yaw)), sq = m.step >= 1 ? 1 - .10 * Math.exp(-m.pop[1] * 2.2) * Math.sin(m.pop[1] * 9) : 1;
    put(0, mul(base, bc, Rq(m.q0), Sc(m.r0 * sq)));
    m.top = at(base, [0, y1 + m.r1 * 1.7, 0]);
    if (m.step < 1) { for (let i = 1; i < PARTS; i++) put(i, NONE); return; }
    const hc = mul(base, Tr(0, y1, 0), Ry(m.yaw + .10 * Math.sin(m.t * .7) * (m.step > 4 ? 1 : 0)), Rz(w * .12 + .05)), s = (f, i) => { const v = k(i); return v > .01 ? M.mul(f, Sc(v)) : NONE; };
    const H = mul(hc, Sc(m.r1)), D = mul(body, Sc(m.r0));
    put(1, mul(hc, Rq(m.q1), Sc(m.r1))); put(2, s(H, 2)); put(8, s(D, 2)); put(3, s(H, 3));
    const wv = m.wave > 0 ? Math.sin(m.t * 10) * .28 * Math.min(1, m.wave) + .25 * Math.min(1, m.wave) : 0, arm = (a) => mul(Tr(.8, .3, .1), Rz(a), Tr(-.8, -.3, -.1));
    put(4, s(mul(D, arm(wv)), 4)); put(5, s(D, 4)); put(6, s(H, 5)); put(7, s(H, 5));
  }

  window.FIG = { Tr, Rx, Ry, Rz, Sc, Rq, mul, at, PARTS, NONE, sculpt, bodyMesh, manMesh, dressMan, makeBody, pose, poseMan };
})();
