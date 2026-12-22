/* 走进雪谷的小人：建模、步态、滑冰、雪球、脚印，以及能碰的东西。
 * 只管世界里发生的事；按键、摇杆、镜头和文字气泡在 main.js。 */
(function () {
  'use strict';
  const M = GLX.M, TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ease = (dt, k) => 1 - Math.exp(-dt * k);
  const angTo = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  /* ---------- 矩阵 ---------- */
  const mat = (...v) => new Float32Array(v);
  const Tr = (x, y, z) => mat(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1);
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return mat(1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1); };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return mat(c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1); };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return mat(c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); };
  const mul = (...m) => m.reduce(M.mul);
  const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

  /* ---------- 建模：八个刚性部件，全部由旋转面和椭球拼成 ----------
   * 部件 0 身体 1 头 2 左臂 3 右臂 4 左腿 5 右腿 6 围巾尾 7 灯笼
   * 材质 0 外套 1 皮肤（脸在着色器里画） 2 帽子围巾 3 白绒 4 裤子 5 手套 6 靴子 7 铜 8 灯火 */
  function bodyMesh(G) {
    const P = [], N = [], K = [];
    const grid = (part, m, nu, nv, f) => {
      const q = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) q.push(f(i / nu * TAU, j / nv));
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + nu + 1;
        for (const k of [a, b, a + 1, a + 1, b, b + 1]) { P.push(...q[k][0]); N.push(...M.norm(q[k][1])); K.push(part, m); }
      }
    };
    const ell = (part, m, c, r) => grid(part, m, 16, 10, (a, v) => {
      const b = v * Math.PI, n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
      return [[c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], [n[0] / r[0], n[1] / r[1], n[2] / r[2]]];
    });
    const lathe = (part, m, pr) => { // 轮廓自下而上给出，法线朝外
      const n = pr.length - 1;
      grid(part, m, 18, n, (a, v) => {
        const i = Math.round(v * n), p = pr[i], u = pr[Math.max(0, i - 1)], w = pr[Math.min(n, i + 1)], dr = w[0] - u[0], dy = w[1] - u[1];
        return [[Math.cos(a) * p[0], p[1], Math.sin(a) * p[0]], [Math.cos(a) * dy, -dr, Math.sin(a) * dy]];
      });
    };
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
    for (const l of [4, 5]) {
      lathe(l, 4, [[.060, -.250], [.062, -.140], [.066, .010]]);
      lathe(l, 6, [[.01, -.400], [.068, -.398], [.070, -.360], [.066, -.225]]);
      lathe(l, 3, [[.060, -.252], [.080, -.244], [.080, -.214], [.060, -.206]]);
      ell(l, 6, [0, -.364, .050], [.062, .038, .088]);
    }
    ell(6, 2, [0, -.170, 0], [.056, .180, .020]); ell(6, 3, [0, -.335, 0], [.052, .022, .018]);
    lathe(7, 7, [[.005, -.066], [.052, -.064], [.046, -.050], [.012, -.026], [.010, .000]]);
    lathe(7, 8, [[.034, -.150], [.041, -.108], [.034, -.064]]);
    lathe(7, 7, [[.005, -.176], [.050, -.174], [.050, -.156], [.034, -.150]]);
    const F = (a) => new Float32Array(a);
    return G.mesh({ attrs: [{ data: F(P), size: 3 }, { data: F(N), size: 3 }, { data: F(K), size: 2 }], count: P.length / 3 });
  }

  const COATS = [
    [[.50, .045, .040], [.90, .72, .42]], [[.62, .33, .045], [.10, .22, .34]], [[.055, .22, .13], [.62, .07, .06]],
    [[.060, .120, .32], [.80, .42, .10]], [[.32, .055, .16], [.62, .78, .84]], [[.10, .30, .33], [.85, .36, .26]],
  ];
  function dress(seed) {
    const c = COATS[seed % COATS.length], skin = [[.86, .56, .42], [.74, .45, .31], [.92, .64, .50]][(seed >>> 4) % 3];
    return [...c[0], ...skin, ...c[1], .82, .84, .88, .055, .060, .085, ...c[1].map((x) => x * .75), .10, .050, .028, .34, .20, .075, 1, .56, .20];
  }

  /* 一个人的姿势 → 八个部件矩阵 */
  function makeBody(x, z, yaw, seed) {
    return { p: [x, 0, z], yaw, v: [0, 0], vy: 0, air: false, phase: 0, sit: 0, lie: 0, throwT: 9, wave: 0, look: 0, nod: 0, scarf: 0, swing: [0, 0], swingV: [0, 0], lean: 0, roll: 0, ice: 0, amp: 0, t: seed % 7, lantern: [x, 1, z], colors: dress(seed), m: new Float32Array(128) };
  }
  function pose(b, dt, holds) {
    b.t += dt;
    const sp = Math.hypot(b.v[0], b.v[1]), run = clamp(sp / 4.2, 0, 1.15);
    b.amp += (run - b.amp) * ease(dt, 10);
    const s = Math.sin(b.phase), c = Math.cos(b.phase), A = b.amp * (1 - b.ice), I = b.ice * Math.min(1, b.amp * 1.4), L = b.lie, S = b.sit;
    const idle = Math.sin(b.t * 1.9) * .010, bob = Math.abs(c) * .050 * A + idle * (1 - A);
    const air = b.air ? 1 : 0, wv = Math.sin(b.t * 3.2) * L;
    const root = mul(Tr(b.p[0], b.p[1] + bob - S * .10 + L * .13, b.p[2]), Ry(b.yaw), Rx(-Math.PI / 2 * L + b.lean * (1 - L)), Rz(b.roll));
    const put = (i, m) => b.m.set(m, i * 16);
    put(0, mul(root, Tr(0, 0, 0), Ry(s * .10 * A), Rx(.05 * A)));
    const legs = (sg) => { const w = s * sg; return Rx(-w * .85 * A - S * 1.42 - air * (.35 + .5 * sg) - I * (.25 + .55 * Math.max(0, w))); };
    put(4, mul(root, Tr(.078, .40, 0), Rz(.02 + .22 * L + .14 * wv + I * .22 * Math.max(0, s)), legs(1)));
    put(5, mul(root, Tr(-.078, .40, 0), Rz(-.02 - .22 * L - .14 * wv - I * .22 * Math.max(0, -s)), legs(-1)));
    const th = clamp(b.throwT / .42, 0, 1), arc = th < 1 ? (th < .35 ? th / .35 * 2.6 : 2.6 * (1 - (th - .35) / .65) - .5 * Math.sin((th - .35) / .65 * Math.PI)) : 0;
    const out = .24 + .12 * A + .30 * air + .45 * I, lieOut = 1.45 * L + .55 * wv;
    put(2, mul(root, Tr(.150, .775, 0), Rz(out + lieOut + b.wave * (2.25 + .35 * Math.sin(b.t * 9)) ), Rx(s * .85 * A * 1.05 - arc - S * .95 - air * .5)));
    const armB = mul(root, Tr(-.150, .775, 0), Rz(-out * .9 - lieOut), Rx((holds ? -.85 + s * .12 * A : -s * .85 * A) * (1 - L) - S * (holds ? .15 : .95)));
    put(3, armB);
    put(1, mul(root, Tr(0, .862, 0), Ry(b.look), Rx(b.nod - .06 * A + .05 * S + idle * 2)));
    put(6, mul(root, Tr(-.055, .840, -.115), Rx(.10 + b.scarf + .10 * Math.sin(b.t * 7.3) * Math.min(1, sp * .3)), Rz(.12 + .06 * Math.sin(b.t * 5.1))));
    // 灯笼是个单摆：跟着手的位置，倒向加速度的反方向
    const hand = at(armB, [0, -.335, 0]), ca = Math.cos(b.yaw), sa = Math.sin(b.yaw);
    b.hv = b.hand ? [(hand[0] - b.hand[0]) / Math.max(dt, .004), (hand[2] - b.hand[2]) / Math.max(dt, .004)] : [0, 0]; b.hand = hand;
    const want = [clamp((b.hv[0] * sa + b.hv[1] * ca) * .10, -.7, .7), clamp((b.hv[0] * ca - b.hv[1] * sa) * .10, -.7, .7)], h = Math.min(dt, .033);
    for (let i = 0; i < 2; i++) { b.swingV[i] += ((want[i] - b.swing[i]) * 60 - b.swingV[i] * 4) * h; b.swing[i] = clamp(b.swing[i] + b.swingV[i] * h, -1, 1); }
    const lan = holds ? mul(Tr(hand[0], hand[1], hand[2]), Ry(b.yaw), Rx(b.swing[0]), Rz(-b.swing[1])) : new Float32Array(16);
    put(7, lan); b.lantern = holds ? at(lan, [0, -.11, 0]) : [0, -50, 0];
  }

  window.makeWalker = function (G, W, o) {
    const { gl } = G, mesh = bodyMesh(G), R = Math.random, hit = (n) => o.sound(n);
    const surf = (x, z) => { const g = W.groundAt(x, z); return W.onLake(x, z) && g < 0 ? { y: 0, ice: true } : { y: g, ice: false }; };
    const slope = (x, z) => { const e = .3; return [(W.groundAt(x + e, z) - W.groundAt(x - e, z)) / (2 * e), (W.groundAt(x, z + e) - W.groundAt(x, z - e)) / (2 * e)]; };

    const me = makeBody(3.1, .9, -.35, o.seed);
    const pal = o.from ? makeBody(W.fire[0] + 1.35, W.fire[2] + .75, -2.0, Crystal.seedOf(o.from) + (Crystal.seedOf(o.from) % 6 === o.seed % 6 ? 1 : 0)) : null;
    if (pal) pal.p[1] = surf(pal.p[0], pal.p[2]).y;
    me.p[1] = surf(me.p[0], me.p[2]).y;

    /* ---------- 雪上的痕迹：0 脚印 1 冰刀线 2 雪天使 3 雪球印 4 影子 ---------- */
    const ND = 1600, dA = new Float32Array(ND * 4), dB = new Float32Array(ND * 4), dN = new Float32Array(ND * 3); let di = 2, dn = 2;
    const quad = { data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 };
    const marks = G.mesh({ attrs: [quad, { data: dA, size: 4, div: 1, dyn: true }, { data: dB, size: 4, div: 1, dyn: true }, { data: dN, size: 3, div: 1, dyn: true }], count: 4, inst: ND, mode: gl.TRIANGLE_STRIP });
    const writeMark = (i, x, y, z, rot, type, sx, sy, a) => {
      const g = type === 1 || y <= .001 ? [0, 0] : slope(x, z), n = M.norm([-g[0], 1, -g[1]]);
      dA.set([x, y, z, rot], i * 4); dB.set([type, sx, sy, a], i * 4); dN.set(n, i * 3);
      marks.update(1, dA.subarray(i * 4, i * 4 + 4), i * 4); marks.update(2, dB.subarray(i * 4, i * 4 + 4), i * 4); marks.update(3, dN.subarray(i * 3, i * 3 + 3), i * 3);
    };
    const mark = (...a) => { const i = di; writeMark(i, ...a); di = di + 1 >= ND ? 2 : di + 1; dn = Math.max(dn, i + 1); return i; };

    /* ---------- 碎雪、雪球、火星、呵气 ---------- */
    const NB = 520, bits = Array.from({ length: NB }, () => ({ l: 0 })), bA = new Float32Array(NB * 4), bB = new Float32Array(NB * 4); let bi = 0;
    const bitMesh = G.mesh({ attrs: [quad, { data: bA, size: 4, div: 1, dyn: true }, { data: bB, size: 4, div: 1, dyn: true }], count: 4, inst: NB, mode: gl.TRIANGLE_STRIP });
    const bit = (k, p, v, size, life, g, grow) => { const b = bits[bi]; bi = (bi + 1) % NB; Object.assign(b, { k, p: p.slice(), v: v.slice(), s: size, l: life, L: life, g: g === undefined ? 5 : g, w: grow || 0 }); };
    const puff = (p, n, sp, size) => { for (let i = 0; i < n; i++) { const a = R() * TAU, r = R() * sp; bit(0, p, [Math.cos(a) * r, R() * sp * .9 + .3, Math.sin(a) * r], size * (.5 + R()), .5 + R() * .6, 3.2, .35); } };
    const balls = [];
    function toss(from, aim, who) {
      const d = M.sub(aim, from), t = clamp(Math.hypot(...d) / 13, .22, 2.4), g = 9;
      balls.push({ p: from.slice(), v: [d[0] / t, d[1] / t + .5 * g * t, d[2] / t], t: 0, who }); if (balls.length > 14) balls.shift();
    }

    /* ---------- 碰撞 ---------- */
    const inBox = (h, x, z, pad) => { const dx = x - h.x, dz = z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot), a = dx * c - dz * s, b = dx * s + dz * c; return Math.abs(a) < h.hw + pad && Math.abs(b) < h.hd + pad ? [a, b, c, s] : null; };
    const near = W.pineList.filter((p) => Math.hypot(p.x, p.z - 6) < 84);
    let shake = [0, 0, 0];
    function rattle(p, strong) {
      shake = [p.x, p.z, strong ? 1 : .6]; p.cool = 2.5; hit('rustle');
      for (let i = 0; i < (strong ? 46 : 22); i++) { const h = .18 + R() * .62, a = R() * TAU, r = p.r * (1 - h) * 1.1; bit(0, [p.x + Math.cos(a) * r, p.y + p.s * h, p.z + Math.sin(a) * r], [0, -.2 - R(), 0], .05 + R() * .16, 1.0 + R() * .9, 4.2, .25); }
    }
    function collide(b) {
      const push = (nx, nz, d) => { b.p[0] += nx * d; b.p[2] += nz * d; const vn = b.v[0] * nx + b.v[1] * nz; if (vn < 0) { b.v[0] -= nx * vn; b.v[1] -= nz * vn; } };
      const circle = (x, z, r) => { const dx = b.p[0] - x, dz = b.p[2] - z, l = Math.hypot(dx, dz); if (l < r && l > 1e-4) push(dx / l, dz / l, r - l); };
      circle(0, -1, 2.95); circle(W.fire[0], W.fire[2], .72); if (pal) circle(pal.p[0], pal.p[2], .42);
      if (!b.goSit) for (const s of W.seats) circle(s[0], s[2], .42);
      for (const p of near) { const d = Math.hypot(p.x - b.p[0], p.z - b.p[2]); if (d < p.r * .95 && p.cool <= 0 && Math.hypot(...b.v) > 1.2) rattle(p, false); if (d < p.r) circle(p.x, p.z, p.r * .42 + .16); }
      for (const h of W.boxes) {
        const q = inBox(h, b.p[0], b.p[2], .24); if (!q) continue;
        const ex = h.hw + .24 - Math.abs(q[0]), ez = h.hd + .24 - Math.abs(q[1]);
        if (ex < ez) { const s = Math.sign(q[0]) || 1; push(q[2] * s, -q[3] * s, ex); } else { const s = Math.sign(q[1]) || 1; push(q[3] * s, q[2] * s, ez); }
      }
      const r = Math.hypot(b.p[0], b.p[2] - 6); if (r > 70) push(-b.p[0] / r, -(b.p[2] - 6) / r, r - 70);
    }

    /* ---------- 能碰的东西 ---------- */
    const LINES = ['门没锁，炉子还热着。', '给你留了一碗热汤。', '嘘，孩子刚睡着。你也早点睡。', '雪天路滑，慢慢走。', '姜饼刚出炉，小心烫。', '湖边那棵树，今晚是为你亮的。', '明年也来敲门吧。'];
    const GIFTS = ['一双手套，正好是你的大小。', '一小罐星星，拧开就飞走了。', '一张空白的纸，写着：明年由你来写。', '一盒火柴，最后一根留给你。'];
    const words = o.msg.split('\n').map((s) => s.trim()).filter(Boolean); let wi = -1, gi = 0, knock = null, action = null, still = 0, angel = -1, breath = 2, stepSide = 1, trail = null;
    const knockLight = W.cabins.map(() => 0);

    function pick() {
      if (me.goSit || me.goLie) return { text: '站起来', p: M.add(me.p, [0, 1.1, 0]), go: () => { me.goSit = null; me.goLie = false; } };
      const c = [], add = (p, r, text, go, w) => { const d = Math.hypot(p[0] - me.p[0], p[2] - me.p[2]); if (d < r) c.push({ d: d / r + (w || 0), p, text, go }); };
      if (!o.talking()) W.boxes.forEach((h, i) => add(h.door, 1.7, '敲门', () => { if (knock) return; hit('knock'); knock = { i, t: 0 }; face(h.x, h.z); }));
      if (pal) add([pal.p[0], pal.p[1] + 1.75, pal.p[2]], 2.6, wi < 0 ? `和${o.from}说话` : wi < words.length - 1 ? '继续听' : '再听一遍', () => { wi = (wi + 1) % words.length; pal.talk = 6; face(pal.p[0], pal.p[2]); o.say(words[wi], () => [pal.p[0], pal.p[1] + 1.72, pal.p[2]], 7); });
      add([0, 1.7, -1], 4.1, '拆一件礼物', () => { hit('gift'); face(0, -1); const p = me.p.slice(); o.say(GIFTS[gi++ % GIFTS.length], () => [me.p[0], me.p[1] + 1.95, me.p[2]], 5); o.celebrate(p); }, .25);
      W.seats.forEach((s) => add([s[0], s[1] + .75, s[2]], 1.35, '坐下烤火', () => { me.goSit = s; }, -.2));
      for (const p of near) if (p.cool <= 0) add([p.x, p.y + 1.5, p.z], p.r + 1.0, '摇一摇', () => { face(p.x, p.z); rattle(p, true); me.throwT = .1; }, .3);
      if (!c.length && still > 1.6 && !surf(me.p[0], me.p[2]).ice) return { text: '躺下，做个雪天使', p: M.add(me.p, [0, 1.75, 0]), go: () => { me.goLie = true; angel = -1; } };
      return c.sort((a, b) => a.d - b.d)[0] || null;
    }
    const face = (x, z) => { me.turn = Math.atan2(x - me.p[0], z - me.p[2]); };

    /* ---------- 每帧 ---------- */
    function update(dt, inp) {
      dt = Math.min(dt, .05); if (dt <= 0) return;
      const mv = Math.hypot(inp.x, inp.z), S0 = surf(me.p[0], me.p[2]);
      if (mv > .25 || inp.jump) { me.goSit = null; me.goLie = false; me.turn = undefined; }
      const busy = me.goSit || me.goLie || me.lie > .25 || me.sit > .35, ice = S0.ice;
      me.ice += ((ice && !me.air ? 1 : 0) - me.ice) * ease(dt, 6);
      let wx = busy ? 0 : inp.x * (ice ? 6.4 : 1), wz = busy ? 0 : inp.z * (ice ? 6.4 : 1);
      if (!ice) { const g = slope(me.p[0], me.p[2]), up = mv ? (g[0] * inp.x + g[1] * inp.z) / mv : 0, k = (inp.run ? 5.0 : 3.5) * clamp(1.12 - Math.max(0, up) * .85, .12, 1.12); wx *= k; wz *= k; }
      const k = ease(dt, me.air ? 1.2 : ice ? (mv > .1 ? 1.15 : .32) : 9);
      me.v[0] += (wx - me.v[0]) * k; me.v[1] += (wz - me.v[1]) * k;
      me.p[0] += me.v[0] * dt; me.p[2] += me.v[1] * dt; collide(me);
      const S = surf(me.p[0], me.p[2]), sink = S.ice ? 0 : -.035, sp = Math.hypot(me.v[0], me.v[1]);
      if (inp.jump && !me.air && !busy) { me.vy = 3.7; me.air = true; hit('jump'); }
      if (me.air) {
        me.vy -= 10.5 * dt; me.p[1] += me.vy * dt;
        if (me.p[1] <= S.y + sink && me.vy < 0) { me.air = false; me.p[1] = S.y + sink; hit(S.ice ? 'ice' : 'step'); if (!S.ice) { puff(me.p, 12, 1.2, .10); for (const s of [1, -1]) foot(s); } }
      } else me.p[1] += (S.y + sink - me.p[1]) * ease(dt, 22);
      // 朝向与重心
      if (sp > .3 && mv > .1) { const w = Math.atan2(me.v[0], me.v[1]), d = angTo(me.yaw, w), st = d * ease(dt, ice ? 5 : 11); me.yaw += st; me.roll += (clamp(-st / dt * .05 * sp * .25, -.30, .30) - me.roll) * ease(dt, 6); }
      else { me.roll += -me.roll * ease(dt, 6); if (me.turn !== undefined) { const d = angTo(me.yaw, me.turn); me.yaw += d * ease(dt, 9); if (Math.abs(d) < .03) me.turn = undefined; } }
      me.lean += ((ice ? .20 : .10) * Math.min(1, sp / 4) - me.lean) * ease(dt, 7);
      me.scarf += (clamp(sp * .24, 0, 1.25) - me.scarf) * ease(dt, 5);
      // 脚步
      const before = Math.floor(me.phase / Math.PI);
      if (!me.air) me.phase += dt * (ice ? (mv > .1 ? 4.2 : 0) : sp * 5.0 + (sp > .2 ? 1.6 : 0));
      if (Math.floor(me.phase / Math.PI) !== before && sp > .35 && !me.air) {
        stepSide = -stepSide;
        if (S.ice) hit('skate'); else { foot(stepSide); hit('step'); if (sp > 3) puff(me.p, 3, .7, .07); }
      }
      if (S.ice && sp > .8 && !me.air) { // 冰刀划出的细线
        const c = Math.cos(me.yaw), s = Math.sin(me.yaw), x = me.p[0] + c * .07 * stepSide, z = me.p[2] - s * .07 * stepSide;
        if (!trail || trail[2] !== stepSide) trail = [x, z, stepSide];
        const dx = x - trail[0], dz = z - trail[1], l = Math.hypot(dx, dz);
        if (l > .30) { if (l < 1.2) mark((x + trail[0]) / 2, 0, (z + trail[1]) / 2, Math.atan2(dx, dz), 1, .016, l / 2 + .01, .8); trail = [x, z, stepSide]; if (R() < .3) puff([x, .03, z], 1, .5, .04); }
      } else trail = null;
      // 坐、躺
      me.sit += ((me.goSit && Math.hypot(me.goSit[0] - me.p[0], me.goSit[2] - me.p[2]) < .25 ? 1 : 0) - me.sit) * ease(dt, 6);
      if (me.goSit) { const g = me.goSit; me.p[0] += (g[0] - me.p[0]) * ease(dt, 6); me.p[2] += (g[2] - me.p[2]) * ease(dt, 6); me.turn = Math.atan2(W.fire[0] - me.p[0], W.fire[2] - me.p[2]); }
      me.lie += ((me.goLie ? 1 : 0) - me.lie) * ease(dt, me.goLie ? 4 : 5);
      if (me.goLie && me.lie > .8) {
        const c = Math.cos(me.yaw), s = Math.sin(me.yaw), x = me.p[0] - s * .55, z = me.p[2] - c * .55;
        if (angel < 0) { angel = mark(x, W.groundAt(x, z), z, me.yaw + Math.PI, 2, 1.0, 1.0, 0); hit('step'); puff([x, me.p[1] + .1, z], 14, 1.0, .10); me.grow = 0; }
        me.grow = Math.min(1, me.grow + dt * .45); writeMark(angel, x, W.groundAt(x, z), z, me.yaw + Math.PI, 2, 1.0, 1.0, me.grow);
      } else if (!me.goLie) angel = -1;
      still = sp < .15 && !busy && !me.air ? still + dt : 0;
      me.throwT += dt; if (me.pending && me.throwT > .16) { toss(at(me.m.subarray(32, 48), [0, -.36, 0]), me.pending, 'me'); me.pending = null; hit('throw'); }
      breath -= dt; if (breath < 0) { breath = sp > 3 ? .9 : 2.6; const f = [Math.sin(me.yaw), 0, Math.cos(me.yaw)], q = M.add(M.add(me.p, [0, .98, 0]), f, .22); for (let i = 0; i < 4; i++) bit(2, q, [f[0] * .35 + R() * .1, .16 + R() * .1, f[2] * .35 + R() * .1], .05 + R() * .04, 1.3, -.1, .16); }
      pose(me, dt, true);

      // 寄信的人
      if (pal) {
        const dx = me.p[0] - pal.p[0], dz = me.p[2] - pal.p[2], d = Math.hypot(dx, dz);
        pal.talk = Math.max(0, (pal.talk || 0) - dt); pal.throwT += dt; pal.p[1] = surf(pal.p[0], pal.p[2]).y - .03;
        if (inp.on && d < 9) { const w = angTo(pal.yaw, Math.atan2(dx, dz)); pal.yaw += w * ease(dt, 3); if (d < 7.5 && !pal.met) { pal.met = true; pal.hello = 2.6; } }
        pal.hello = Math.max(0, (pal.hello || 0) - dt); pal.wave += ((pal.hello > 0 ? 1 : 0) - pal.wave) * ease(dt, 7);
        pal.nod += ((pal.talk > 0 ? .07 * Math.sin(pal.t * 4) : 0) - pal.nod) * ease(dt, 8);
        if (pal.back !== undefined && (pal.back -= dt) < 0) { pal.back = undefined; pal.throwT = 0; pal.pending = M.add(me.p, [me.v[0] * .4, .75, me.v[1] * .4]); }
        if (pal.pending && pal.throwT > .16) { toss(at(pal.m.subarray(32, 48), [0, -.36, 0]), pal.pending, 'pal'); pal.pending = null; hit('throw'); }
        pose(pal, dt, false);
      }

      // 雪球
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]; b.t += dt; b.v[1] -= 9 * dt; b.p = M.add(b.p, b.v, dt); let boom = b.t > 5 ? 'gone' : null;
        const body = (q) => Math.hypot(b.p[0] - q.p[0], b.p[2] - q.p[2]) < .30 && Math.abs(b.p[1] - q.p[1] - .7) < .75;
        if (pal && b.who === 'me' && body(pal)) { boom = 'body'; pal.back = .8; pal.hello = 0; } else if (b.who === 'pal' && body(me)) boom = 'body';
        if (!boom) for (const p of near) { const h = (b.p[1] - p.y) / p.s; if (h > .08 && h < 1 && Math.hypot(p.x - b.p[0], p.z - b.p[2]) < p.r * (1 - h) * .9 + .1) { boom = 'tree'; if (p.cool <= 0) rattle(p, false); break; } }
        if (!boom && Math.hypot(b.p[0], b.p[2] + 1) < 3.0 * (1 - (b.p[1] - 1) / 9.6) && b.p[1] > 1 && b.p[1] < 10.6) { boom = 'tree'; o.treeHit(); }
        if (!boom) for (const h of W.boxes) if (b.p[1] < h.y + 3.3 && inBox(h, b.p[0], b.p[2], .02 + Math.max(0, .3 - Math.max(0, b.p[1] - h.y - 1.9) * 1.2))) { boom = 'wall'; break; }
        if (!boom) { const s = surf(b.p[0], b.p[2]); if (b.p[1] < s.y + .03) { boom = 'ground'; b.p[1] = s.y; if (!s.ice) mark(b.p[0], s.y, b.p[2], R() * 6, 3, .20, .20, .9); } }
        if (boom) { balls.splice(i, 1); if (boom !== 'gone') { puff(b.p, 16, 1.7, .085); hit('splat'); } } else if (R() < .5) bit(0, b.p, [0, 0, 0], .025, .4, 1, 0);
      }
      // 敲门之后：灯亮一点，过一会儿有人应
      if (knock) { knock.t += dt; if (knock.t > .9 && !knock.said) { knock.said = true; knockLight[knock.i] = 1; const h = W.boxes[knock.i]; o.say(LINES[knock.i % LINES.length], () => h.door, 5); } if (knock.t > 2) knock = null; }
      for (let i = 0; i < knockLight.length; i++) knockLight[i] *= Math.exp(-dt * .28);
      for (const p of near) if (p.cool > 0) p.cool -= dt;
      shake[2] *= Math.exp(-dt * 1.9);
      if (R() < dt * 9) bit(3, [W.fire[0] + (R() - .5) * .4, W.fire[1] + .35, W.fire[2] + (R() - .5) * .4], [(R() - .5) * .5, 1.1 + R() * 1.2, (R() - .5) * .5], .013 + R() * .013, 1.0 + R() * 1.1, -.25, 0);
      if (inp.on && R() < dt * 5 && Math.hypot(me.p[0] - W.fire[0], me.p[2] - W.fire[2]) < 6) hit('crackle');

      let n = 0;
      for (const b of bits) if (b.l > 0) {
        b.l -= dt; b.v[1] -= b.g * dt; const d = Math.exp(-dt * (b.k === 0 ? 1.6 : .8)); b.v[0] *= d; b.v[2] *= d; if (b.k === 0) b.v[1] *= Math.exp(-dt * .9);
        b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt; b.s += b.w * dt * .5; const q = clamp(b.l / b.L, 0, 1);
        bA.set([b.p[0], b.p[1], b.p[2], b.s], n * 4); bB.set([b.k, q * (b.k === 2 ? .20 * Math.min(1, (1 - q) * 5) : b.k === 3 ? 1 : .8), R(), 0], n * 4); n++;
      }
      for (const b of balls) if (n < NB) { bA.set([b.p[0], b.p[1], b.p[2], .062], n * 4); bB.set([1, 1, 0, 0], n * 4); n++; }
      api.bits = n; if (n) { bitMesh.update(1, bA.subarray(0, n * 4), 0); bitMesh.update(2, bB.subarray(0, n * 4), 0); }
      const shadow = (i, b) => { const s = surf(b.p[0], b.p[2]), up = Math.max(0, b.p[1] - s.y); writeMark(i, b.p[0] - MOON[0] * .5, s.y, b.p[2] - MOON[2] * .5, Math.atan2(-MOON[0], -MOON[2]), 4, .27 + .3 * b.lie, .85 - .1 * b.sit, .55 * clamp(1 - up, .2, 1)); };
      shadow(0, me); if (pal) shadow(1, pal); else writeMark(1, 0, -99, 0, 0, 4, .01, .01, 0);
      action = inp.on ? pick() : null;
    }
    const foot = (s) => { const c = Math.cos(me.yaw), n = Math.sin(me.yaw), x = me.p[0] + c * .085 * s + n * .06, z = me.p[2] - n * .085 * s + c * .06, q = surf(x, z); if (!q.ice) mark(x, q.y, z, me.yaw, 0, .115, .20, 1); };

    /* 屏幕上点了一下：沿视线找到落点，把雪球扔过去 */
    function throwAt(ro, rd) {
      if (me.pending || me.goLie || me.goSit) return;
      let p = M.add(ro, rd, 40);
      for (let t = 1; t < 46; t += .25) {
        const q = M.add(ro, rd, t); if (Math.hypot(q[0] - me.p[0], q[2] - me.p[2]) < .5) continue;
        if (q[1] < surf(q[0], q[2]).y || W.boxes.some((h) => q[1] < h.y + 2.6 && inBox(h, q[0], q[2], 0)) || near.some((n) => { const h = (q[1] - n.y) / n.s; return h > 0 && h < 1 && Math.hypot(n.x - q[0], n.z - q[2]) < n.r * (1 - h) * .7; }) || (pal && Math.hypot(q[0] - pal.p[0], q[2] - pal.p[2]) < .3 && Math.abs(q[1] - pal.p[1] - .7) < .75) || (q[1] > 1 && q[1] < 10.6 && Math.hypot(q[0], q[2] + 1) < 2.6 * (1 - (q[1] - 1) / 9.6))) { p = q; break; }
      }
      const d = M.sub(p, me.p), l = Math.hypot(d[0], d[2]); if (l > 26) p = M.add(me.p, d, 26 / l);
      face(p[0], p[2]); if (Math.hypot(...me.v) < .3) me.yaw += angTo(me.yaw, me.turn) * .6;
      me.throwT = 0; me.pending = p;
    }
    /* 镜头往后退时，别钻进房子和地里 */
    function clearDist(from, dir, dist) {
      for (let t = .6; t <= dist; t += .15) { const q = M.add(from, dir, t); if (W.boxes.some((h) => q[1] < h.y + 3.7 && inBox(h, q[0], q[2], .45))) return Math.max(.7, t - .25); }
      return dist;
    }
    const api = {
      me, pal, balls, W, update, throwAt, clearDist, bits: 0, say: null,
      act() { if (action) action.go(); }, get action() { return action; }, get shake() { return shake; },
      light: (i) => 1 + knockLight[i] * 1.1,
      halt() { me.goSit = null; me.goLie = false; me.v = [0, 0]; },
      reset() { Object.assign(me, makeBody(3.1, .9, -.35, o.seed)); me.p[1] = surf(me.p[0], me.p[2]).y; wi = -1; if (pal) pal.met = false; },
      drawBodies(P, U) { for (const b of [me, pal]) if (b) { P.use(U, { uB: b.m, uK: b.colors, uBlink: Math.sin(b.t * .9 + 1) > .985 || (b === me && b.goLie && b.lie > .9 && Math.sin(b.t * .5) > .2) ? 1 : 0 }); mesh.draw(); } },
      drawMarks(P, U) { P.use(U); marks.draw(dn); },
      drawBits(P, U) { if (api.bits) { P.use(U); bitMesh.draw(api.bits); } },
      warm() { for (let i = 0; i < 2; i++) update(.016, { x: 0, z: 0 }); },
    };
    api.warm();
    return api;
  };
})();
