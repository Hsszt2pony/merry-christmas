/* 走进雪谷：走路和滑冰的物理、脚印、雪球、堆雪人，以及能碰的东西。
 * 身体和动作在 figures.js；按键、摇杆、镜头和文字气泡在 main.js。 */
(function () {
  'use strict';
  const M = GLX.M, TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ease = (dt, k) => 1 - Math.exp(-dt * k);
  const angTo = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  const { mul, at, makeBody, pose, poseMan, bodyMesh, manMesh, dressMan, PARTS } = FIG;

  window.makeWalker = function (G, W, o) {
    const { gl } = G, mesh = bodyMesh(G), snowMesh = manMesh(G), R = Math.random, hit = (n) => o.sound(n);
    const room = makeRoom(G, { from: o.from, leave: () => o.leaveRoom(), peek: (i) => o.peek(i), sparks: (p, n) => { for (let i = 0; i < n; i++) bit(3, [p[0] + (R() - .5) * .4, p[1] + .2, p[2] + .1], [(R() - .5) * .8, .8 + R() * 1.1, R() * .3], .010 + R() * .010, .5 + R() * .7, 0, 0); }, greet: (h, t) => o.say(t, () => [h.p[0], h.p[1] + 1.76, h.p[2]], 4.5) });
    const outside = (x, z) => { const g = W.groundAt(x, z); return W.onLake(x, z) && g < 0 ? { y: 0, ice: true } : { y: g, ice: false }; }, surf = (x, z) => (room.on ? room.surf() : outside(x, z));
    const slope = (x, z) => { if (room.on) return [0, 0]; const e = .3; return [(W.groundAt(x + e, z) - W.groundAt(x - e, z)) / (2 * e), (W.groundAt(x, z + e) - W.groundAt(x, z - e)) / (2 * e)]; };

    const me = makeBody(3.1, .9, -.35, o.seed);
    const pal = o.from ? makeBody(W.fire[0] + 1.35, W.fire[2] + .75, -2.0, Crystal.seedOf(o.from) + (Crystal.seedOf(o.from) % 6 === o.seed % 6 ? 1 : 0)) : null;
    if (pal) pal.p[1] = surf(pal.p[0], pal.p[2]).y;
    me.p[1] = surf(me.p[0], me.p[2]).y;

    /* ---------- 雪上的痕迹：0 脚印 1 冰刀线 2 雪天使 3 雪球印 4 影子 5 滚雪球压出的沟 ----------
     * 前 KEEP 个留给每帧重写的影子 */
    const MEN = 4, KEEP = 3 + MEN, ND = o.tier ? 4200 : 2400, dA = new Float32Array(ND * 4), dB = new Float32Array(ND * 4), dN = new Float32Array(ND * 3); let di = KEEP, dn = KEEP;
    const quad = { data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 };
    const marks = G.mesh({ attrs: [quad, { data: dA, size: 4, div: 1, dyn: true }, { data: dB, size: 4, div: 1, dyn: true }, { data: dN, size: 3, div: 1, dyn: true }], count: 4, inst: ND, mode: gl.TRIANGLE_STRIP });
    const writeMark = (i, x, y, z, rot, type, sx, sy, a) => {
      const g = type === 1 || y <= .001 ? [0, 0] : slope(x, z), n = M.norm([-g[0], 1, -g[1]]);
      dA.set([x, y, z, rot], i * 4); dB.set([type, sx, sy, a], i * 4); dN.set(n, i * 3);
      marks.update(1, dA.subarray(i * 4, i * 4 + 4), i * 4); marks.update(2, dB.subarray(i * 4, i * 4 + 4), i * 4); marks.update(3, dN.subarray(i * 3, i * 3 + 3), i * 3);
    };
    const mark = (...a) => { const i = di; writeMark(i, ...a); di = di + 1 >= ND ? KEEP : di + 1; dn = Math.max(dn, i + 1); return i; };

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

    /* ---------- 雪人 ----------
     * step：0 只有身子 1 有脑袋 2 眼睛 3 鼻子 4 胳膊 5 围巾帽子（完工） */
    const men = []; let ball = null, chat = 0;
    const BODY = { min: .34, max: .48, start: .12, rate: .062 }, HEAD = { min: .20, max: .31, start: .11, rate: .050 };
    const STEPS = [null, '按上眼睛和扣子', '插上胡萝卜鼻子', '插两根树枝当胳膊', '围好围巾，戴上帽子'];
    const MANSAY = ['谢谢你把我堆出来。', '我怕热，就不陪你去烤火了。', '今晚的雪，每一片都不一样。', '你的手冷不冷？', '我会一直站到春天。', '等你明年再来，换顶新帽子吧。'];
    const newMan = (d) => { const m = Object.assign({ p: [0, 0, 0], yaw: 0, r0: .45, r1: .29, q0: [0, 0, 0, 1], q1: [0, 0, 0, 1], step: 0, pop: [0, 0, 0, 0, 0, 0], t: R() * 9, wob: 0, wave: 0, c: 0, m: new Float32Array(16 * PARTS) }, d); m.colors = dressMan(m.c); poseMan(m, 0); return m; };
    const unfinished = () => men.find((m) => m.step < 1 && !m.lift);
    const rollM = new Float32Array(16 * PARTS), rollC = dressMan(0);
    const changed = () => o.changed && o.changed();
    /* 团一个雪球 / 松手。返回要提示的话 */
    function build() {
      if (ball) { drop(); return ''; }
      if (me.goSit || me.goLie || me.air || men.some((m) => m.lift)) return '';
      const m = unfinished(), part = m ? 1 : 0, S = part ? HEAD : BODY, d = S.start + .27, x = me.p[0] + Math.sin(me.yaw) * d, z = me.p[2] + Math.cos(me.yaw) * d;
      if (surf(me.p[0], me.p[2]).ice || surf(x, z).ice) return '冰上团不起雪球，去雪地里吧';
      ball = { part, S, r: S.start, q: [0, 0, 0, 1], p: [x, 0, z], trail: null, snd: 0, full: false }; me.pending = null; me.squat = .12; me.turn = undefined; hit('pat'); puff([x, surf(x, z).y + .08, z], 9, .7, .06);
      return part ? '再滚一个小一点的，推到身子旁边' : '推着雪球走，越滚越大';
    }
    function drop() {
      if (!ball) return; const b = ball;
      if (b.part === 0 && b.r >= b.S.min) { place(); return; }
      ball = null; puff([b.p[0], b.p[1] + b.r, b.p[2]], 22, 1.5, .09); hit('splat');
    }
    function place() { // 放下身子，或者把脑袋举上去
      const b = ball; ball = null; me.squat = .10; hit('pat');
      if (b.part === 0) {
        if (men.length >= MEN) { const g = men.shift(); puff([g.p[0], g.p[1] + .5, g.p[2]], 30, 1.6, .12); }
        const used = men.map((m) => m.c); men.push(newMan({ p: [b.p[0], surf(b.p[0], b.p[2]).y, b.p[2]], r0: b.r, r1: b.r * .62, q0: b.q, yaw: Math.atan2(me.p[0] - b.p[0], me.p[2] - b.p[2]), c: [0, 1, 2, 3].find((c) => !used.includes(c)) || 0 }));
        puff(b.p, 12, 1.0, .09); o.tip('再滚一个小一点的，当脑袋', 5000);
      } else { const m = unfinished(); if (m) { m.lift = { t: 0, from: [b.p[0], b.p[1] + b.r * .9, b.p[2]], r: b.r, q: b.q }; m.yaw = Math.atan2(me.p[0] - m.p[0], me.p[2] - m.p[2]); face(m.p[0], m.p[2]); } }
      changed();
    }
    function adorn(m) {
      m.step++; m.pop[m.step] = 0; m.wob = .35; me.throwT = .1; face(m.p[0], m.p[2]); hit(m.step === 5 ? 'gift' : 'pop'); puff(m.top, 5, .6, .05); changed();
      if (m.step === 5) { m.wave = 3; if (pal && Math.hypot(pal.p[0] - m.p[0], pal.p[2] - m.p[2]) < 16) pal.hello = 3; o.say(`${o.name ? o.name + '，' : ''}你好呀。`, () => m.top, 4.5); o.pulse(m.p[0], m.p[2]); }
    }

    /* ---------- 碰撞 ---------- */
    const inBox = (h, x, z, pad) => { const dx = x - h.x, dz = z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot), a = dx * c - dz * s, b = dx * s + dz * c; return Math.abs(a) < h.hw + pad && Math.abs(b) < h.hd + pad ? [a, b, c, s] : null; };
    const near = W.pineList.filter((p) => Math.hypot(p.x, p.z - 6) < 84);
    let shake = [0, 0, 0];
    function rattle(p, strong) {
      shake = [p.x, p.z, strong ? 1 : .6]; p.cool = 2.5; hit('rustle');
      for (let i = 0; i < (strong ? 46 : 22); i++) { const h = .18 + R() * .62, a = R() * TAU, r = p.r * (1 - h) * 1.1; bit(0, [p.x + Math.cos(a) * r, p.y + p.s * h, p.z + Math.sin(a) * r], [0, -.2 - R(), 0], .05 + R() * .16, 1.0 + R() * .9, 4.2, .25); }
    }
    function collide(b, pad = 0) {
      if (room.on) { room.collide(b); return; }
      const push = (nx, nz, d) => { b.p[0] += nx * d; b.p[2] += nz * d; const vn = b.v[0] * nx + b.v[1] * nz; if (vn < 0) { b.v[0] -= nx * vn; b.v[1] -= nz * vn; } };
      const circle = (x, z, r) => { const dx = b.p[0] - x, dz = b.p[2] - z, l = Math.hypot(dx, dz); r += pad; if (l < r && l > 1e-4) push(dx / l, dz / l, r - l); };
      circle(0, -1, 2.95); circle(W.fire[0], W.fire[2], .72); if (pal) circle(pal.p[0], pal.p[2], .42);
      if (!b.goSit) for (const s of W.seats) circle(s[0], s[2], .42);
      for (const m of men) circle(m.p[0], m.p[2], m.r0 + .16);
      for (const p of near) { const d = Math.hypot(p.x - b.p[0], p.z - b.p[2]); if (d < p.r * .95 && p.cool <= 0 && Math.hypot(...b.v) > 1.2) rattle(p, false); if (d < p.r) circle(p.x, p.z, p.r * .42 + .16); }
      for (const h of W.boxes) {
        const q = inBox(h, b.p[0], b.p[2], .24 + pad); if (!q) continue;
        const ex = h.hw + .24 + pad - Math.abs(q[0]), ez = h.hd + .24 + pad - Math.abs(q[1]);
        if (ex < ez) { const s = Math.sign(q[0]) || 1; push(q[2] * s, -q[3] * s, ex); } else { const s = Math.sign(q[1]) || 1; push(q[3] * s, q[2] * s, ez); }
      }
      const r = Math.hypot(b.p[0], b.p[2] - 6); if (r > 70) push(-b.p[0] / r, -(b.p[2] - 6) / r, r - 70);
    }

    /* ---------- 能碰的东西 ---------- */
    let land = 0;
    const LINES = ['门没锁，炉子还热着。', '给你留了一碗热汤。', '嘘，孩子刚睡着。你也早点睡。', '雪天路滑，慢慢走。', '姜饼刚出炉，小心烫。', '湖边那棵树，今晚是为你亮的。', '明年也来敲门吧。'];
    const GIFTS = ['一双手套，正好是你的大小。', '一小罐星星，拧开就飞走了。', '一张空白的纸，写着：明年由你来写。', '一盒火柴，最后一根留给你。'];
    const words = o.msg.split('\n').map((s) => s.trim()).filter(Boolean); if (o.letter && !o.typed) words.splice(0, words.length, '想说的话，我写在雪地上了。', '就在树的左边，去看看吧。'); let wi = -1, gi = 0, knock = null, welcome = null, action = null, still = 0, angel = -1, breath = 2; const trail = [null, null];
    const knockLight = W.cabins.map(() => 0);

    function pick() {
      if (me.goSit || me.goLie) return { text: '站起来', p: M.add(me.p, [0, 1.1, 0]), go: () => { me.goSit = null; me.goLie = false; } };
      if (me.pen) return null;
      if (ball) {
        const b = ball, p = [b.p[0], b.p[1] + b.r + .35, b.p[2]];
        if (b.part === 0) return b.r >= b.S.min ? { text: '放在这儿，当身子', p, go: place } : null;
        const m = unfinished(); return m && b.r >= m.r0 * .56 && Math.hypot(m.p[0] - b.p[0], m.p[2] - b.p[2]) < m.r0 + b.r + .75 ? { text: '放上去，当脑袋', p: [m.p[0], m.p[1] + m.r0 * 2 + .3, m.p[2]], go: place } : null;
      }
      const c = [], add = (p, r, text, go, w) => { const d = Math.hypot(p[0] - me.p[0], p[2] - me.p[2]); if (d < r) c.push({ d: d / r + (w || 0), p, text, go }); };
      if (room.on) { room.pick(add, me, face, o.say, hit); return c.sort((a, b) => a.d - b.d)[0] || null; }
      if (o.letter) add(M.add(o.letter, [0, .75, 0]), 3.3, '读雪地上的字', () => o.read(), .35);
      if (welcome && welcome.t > 0) add(W.boxes[welcome.i].door, 1.9, '进屋坐坐', () => o.enterRoom(welcome.i), -.5);
      else if (!o.talking()) W.boxes.forEach((h, i) => add(h.door, 1.7, '敲门', () => { if (knock) return; hit('knock'); knock = { i, t: 0 }; face(h.x, h.z); }));
      if (pal) add([pal.p[0], pal.p[1] + 1.75, pal.p[2]], 2.6, wi < 0 ? `和${o.from}说话` : wi < words.length - 1 ? '继续听' : '再听一遍', () => { wi = (wi + 1) % words.length; pal.talk = 6; face(pal.p[0], pal.p[2]); o.say(words[wi], () => [pal.p[0], pal.p[1] + 1.72, pal.p[2]], 7); });
      add([0, 1.7, -1], 4.1, '拆一件礼物', () => { hit('gift'); face(0, -1); const p = me.p.slice(); o.say(GIFTS[gi++ % GIFTS.length], () => [me.p[0], me.p[1] + 1.95, me.p[2]], 5); o.celebrate(p); }, .25);
      for (const m of men) if (m.step > 0 && !m.lift) {
        const top = [m.p[0], m.top[1] + .12, m.p[2]];
        if (m.step < 5) add(top, m.r0 + 1.5, STEPS[m.step], () => adorn(m), -.4);
        else if (!o.talking()) add(top, m.r0 + 1.1, '和雪人说话', () => { face(m.p[0], m.p[2]); m.wave = 1.6; m.wob = .25; hit('pop'); o.say(MANSAY[chat++ % MANSAY.length], () => m.top, 5); }, .1);
      }
      W.seats.forEach((s) => add([s[0], s[1] + .75, s[2]], 1.35, '坐下烤火', () => { me.goSit = s; }, -.2));
      for (const p of near) if (p.cool <= 0) add([p.x, p.y + 1.5, p.z], p.r + 1.0, '摇一摇', () => { face(p.x, p.z); rattle(p, true); me.throwT = .1; }, .3);
      if (!c.length && still > .8 && me.ice > .9 && !me.spin) return { text: '原地转个圈', p: M.add(me.p, [0, 1.8, 0]), go: () => { me.spin = { t: 0, T: 2.7, n: 4, air: false }; hit('skate'); } };
      if (!c.length && still > 1.6 && !surf(me.p[0], me.p[2]).ice) return { text: '躺下，做个雪天使', p: M.add(me.p, [0, 1.75, 0]), go: () => { me.goLie = true; angel = -1; } };
      return c.sort((a, b) => a.d - b.d)[0] || null;
    }
    const face = (x, z) => { me.turn = Math.atan2(x - me.p[0], z - me.p[2]); };

    /* ---------- 滑冰 ----------
     * 冰刀只能顺着刀刃的方向滑：速度分成顺刃和横向两份，横向很快被冰咬住，所以转弯是一道弧，不是漂移。 */
    function glide(dt, inp, mv, go) {
      const sp = Math.hypot(...me.v), f = [Math.sin(me.head), Math.cos(me.head)], r = [f[1], -f[0]]; let vf = me.v[0] * f[0] + me.v[1] * f[1], vl = me.v[0] * r[0] + me.v[1] * r[1], w = 0;
      if (me.air) { me.edge *= Math.exp(-dt * 6); me.yaw = me.head + me.edge * 1.30; return; }
      const vmax = inp.run ? 8.2 : 6.2, d = go ? angTo(me.head, Math.atan2(inp.x, inp.z)) : 0;
      if (go && !me.spin) {
        const stop = me.brake ? sp > .8 && Math.abs(d) > 1.0 : Math.abs(d) > 2.0 && sp > 1.8;
        if (stop && !me.brake) { me.side = d < 0 ? -1 : 1; hit('brake'); } me.brake = stop ? 1 : 0;
        if (stop) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 8.5 * dt);
        else if (sp < 1) me.head += d * ease(dt, 6);
        else { const m = 3.5 - 1.5 * Math.min(1, sp / 8); w = clamp(d * 3.2, -m, m); }
        const kick = .72 + .55 * Math.pow(Math.max(0, Math.sin((me.sk * 2 - .05) * TAU)), 2); // 蹬出去的那一下最有力
        if (!stop) vf += (inp.run ? 5.4 : 4.2) * mv * kick * Math.max(0, Math.cos(d)) * Math.max(-.4, 1 - vf / vmax) * dt;
      } else { me.brake = 0; vf *= Math.exp(-dt * .24); vf -= Math.sign(vf) * Math.min(Math.abs(vf), .16 * dt); if (me.turn !== undefined) { const t = angTo(me.head, me.turn); if (sp < .6) me.head += t * ease(dt, 8); if (sp >= .6 || Math.abs(t) < .03) me.turn = undefined; } }
      me.w += (w - me.w) * ease(dt, 7); me.head += me.w * dt; vl *= Math.exp(-dt * (me.brake ? 3 : 6));
      const s = Math.sin(me.head), c = Math.cos(me.head); me.v = [s * vf + c * vl, c * vf - s * vl];
      me.edge += (me.brake * me.side - me.edge) * ease(dt, me.brake ? 9 : 6); me.yaw = me.head + me.edge * 1.30; // 带正负号一起缓动，连着急停也不会突然翻面
      // 蹬冰的节奏：起步快，滑起来以后一步比一步长；顶到最高速只是保持
      const push = go && !me.brake && !me.spin ? clamp(mv * 1.2, 0, 1) : 0; me.effort += (push - me.effort) * ease(dt, push ? 4.5 : 3);
      const a = Math.floor(me.sk * 2); me.sk += dt * (push ? 1.02 - .40 * Math.min(1, sp / 6.5) + (inp.run ? .12 : 0) : .25 * me.effort); if (Math.floor(me.sk * 2) !== a && push && sp > .6) hit('skate');
      if (!push && me.effort < .02) me.sk = Math.ceil(me.sk * 2 - .5) / 2; // 下次从换脚处开始
    }
    /* 哪只冰刀贴着冰，哪只就划出线来 */
    function blades(sp) {
      for (let i = 0; i < 2; i++) {
        const q = me.feet[i], x = q.p[0], z = q.p[2]; if (me.ice < .7 || !q.on || me.air || (sp < .5 && !me.spin) || !surf(x, z).ice) { trail[i] = null; continue; }
        if (!trail[i]) trail[i] = [x, z]; const dx = x - trail[i][0], dz = z - trail[i][1], l = Math.hypot(dx, dz), wide = me.brakeK > .4;
        if (l > (me.spin ? .05 : .20)) { if (l < 1.2) mark((x + trail[i][0]) / 2, 0, (z + trail[i][1]) / 2, Math.atan2(dx, dz), 1, wide ? .085 : .021, l / 2 + .008, wide ? .55 : 1.15); trail[i] = [x, z]; if (!wide && R() < .22) puff([x, .03, z], 1, .5, .035); }
        if (wide && sp > 1.6 && R() < .75) bit(0, [x, .04, z], [me.v[0] * (.7 + R() * .5) + R() - .5, .7 + R() * 1.7, me.v[1] * (.7 + R() * .5) + R() - .5], .025 + R() * .04, .28 + R() * .35, 5, .25);
      }
    }
    /* 推雪球：球在身前，跟着滚；沾上的雪让它变大 */
    function shove(dt) {
      const b = ball, f = [Math.sin(me.yaw), Math.cos(me.yaw)], d = b.r + .27, ox = b.p[0], oz = b.p[2]; b.p[0] = me.p[0] + f[0] * d; b.p[2] = me.p[2] + f[1] * d;
      const x = b.p[0], z = b.p[2], q = { p: b.p, v: me.v }; collide(q, Math.max(0, b.r - .2)); me.p[0] += b.p[0] - x; me.p[2] += b.p[2] - z;
      const g = surf(b.p[0], b.p[2]), mx = b.p[0] - ox, mz = b.p[2] - oz, l = Math.hypot(mx, mz); b.p[1] = g.y;
      if (l > 1e-5) b.q = M.qnorm(M.qmul(M.qaxis([mz / l, 0, -mx / l], l / b.r), b.q));
      if (!g.ice && l < .5) { const lim = b.part ? Math.min(b.S.max, unfinished() ? unfinished().r0 * .68 : 1) : b.S.max; b.r = Math.min(lim, b.r + l * b.S.rate * Math.max(.12, 1 - Math.pow(b.r / (lim * 1.06), 3))); if (!b.full && b.r >= lim - .002) { b.full = true; hit('pop'); } }
      if ((b.snd += l) > .55) { b.snd = 0; hit('roll'); }
      if (g.ice) b.trail = null; else {
        if (!b.trail) b.trail = [b.p[0], b.p[2]]; const tx = b.p[0] - b.trail[0], tz = b.p[2] - b.trail[1], tl = Math.hypot(tx, tz);
        if (tl > .12) { const cx = (b.p[0] + b.trail[0]) / 2, cz = (b.p[2] + b.trail[1]) / 2; if (tl < 1) mark(cx, surf(cx, cz).y, cz, Math.atan2(tx, tz), 5, b.r * .80 + .05, tl / 2 + .10, 1); b.trail = [b.p[0], b.p[2]]; if (R() < .5) puff([b.p[0], b.p[1] + .05, b.p[2]], 1, .8, .05); }
      }
    }
    /* 把脑袋举到身子上 */
    function lift(dt) {
      for (const m of men) if (m.lift) {
        const q = m.lift; q.t += dt / .85; const t = clamp(q.t, 0, 1), e = t * t * (3 - 2 * t), to = [m.p[0], m.p[1] + m.r0 * 1.66 + q.r * .78, m.p[2]]; q.p = M.mix(q.from, to, e); q.p[1] += Math.sin(e * Math.PI) * .30;
        if (q.t >= 1) { m.r1 = q.r; m.q1 = q.q; m.step = 1; m.pop[1] = 0; m.wob = .3; m.lift = null; hit('pat'); puff([m.p[0], to[1] - q.r, m.p[2]], 10, .8, .07); changed(); }
      }
    }

    /* ---------- 每帧 ---------- */
    function update(dt, inp) {
      dt = Math.min(dt, .05); if (dt <= 0) return;
      const mv = Math.hypot(inp.x, inp.z), S0 = surf(me.p[0], me.p[2]);
      if (mv > .25 || inp.jump) { me.goSit = null; me.goLie = false; if (!me.pen) me.turn = undefined; }
      const busy = me.goSit || me.goLie || me.lie > .25 || me.sit > .35 || me.pen || men.some((m) => m.lift), ice = S0.ice && !ball, go = mv > .1 && !busy, v0 = me.v.slice();
      me.ice += ((S0.ice && !ball ? 1 : 0) - me.ice) * ease(dt, me.air ? 3 : 7);
      if (ice) glide(dt, inp, mv, go);
      else {
        me.brake = me.edge = 0; me.w *= Math.exp(-dt * 6); me.effort *= Math.exp(-dt * 6);
        const g = slope(me.p[0], me.p[2]), uphill = mv ? (g[0] * inp.x + g[1] * inp.z) / mv : 0; let wx = go ? inp.x : 0, wz = go ? inp.z : 0;
        let top = (room.on ? .62 : 1) * (inp.run ? 5.0 : 3.5) * clamp(1.12 - Math.max(0, uphill) * .85, .12, 1.12);
        if (ball) { // 推着雪球：只能往前顶，转弯也慢；雪球越大越沉
          if (go) me.yaw += clamp(angTo(me.yaw, Math.atan2(wx, wz)) * 4, -2.6, 2.6) * dt;
          const f = mv * Math.max(0, Math.cos(go ? angTo(me.yaw, Math.atan2(wx, wz)) : 0)); top *= .74 - .5 * ball.r; wx = go ? Math.sin(me.yaw) * f : 0; wz = go ? Math.cos(me.yaw) * f : 0;
        }
        const k = ease(dt, me.air ? 1.2 : 9); me.v[0] += (wx * top - me.v[0]) * k; me.v[1] += (wz * top - me.v[1]) * k;
      }
      me.p[0] += me.v[0] * dt; me.p[2] += me.v[1] * dt; collide(me); if (ball) shove(dt);
      const S = surf(me.p[0], me.p[2]), sink = S.ice ? 0 : -.035, sp = Math.hypot(me.v[0], me.v[1]);
      if (inp.jump && !me.air && !busy && !ball) { me.vy = 3.7; me.air = true; hit('jump'); if (ice && sp > 2) me.spin = { t: 0, T: .66, n: 1, air: true }; }
      if (me.air) {
        me.vy -= 10.5 * dt; me.p[1] += me.vy * dt;
        if (me.p[1] <= S.y + sink && me.vy < 0) { me.air = false; me.p[1] = S.y + sink; me.squat = .13; hit(S.ice ? 'ice' : 'step'); if (S.ice) puff([me.p[0], .03, me.p[2]], 8, 1.1, .05); else if (!room.on) { puff(me.p, 12, 1.2, .10); land = 2; } }
      } else me.p[1] += (S.y + sink - me.p[1]) * ease(dt, 22);
      // 转体：空中一周，或者原地几圈
      if (me.spin) {
        const q = me.spin; q.t += dt; if (q.t >= q.T || (!q.air && (mv > .3 || !ice))) { me.spin = null; me.spinA = angTo(0, me.spinA); } else { const t = q.t / q.T; me.spinA = TAU * q.n * (q.air ? t : t * t * (3 - 2 * t)); }
        if (me.spin && !q.air && R() < dt * 22) puff([me.p[0], .02, me.p[2]], 1, .7, .035);
      } else me.spinA *= Math.exp(-dt * 9);
      me.spinK += ((me.spin ? (me.spin.air ? .30 : clamp(Math.sin(me.spin.t / me.spin.T * Math.PI) * 1.7 - .25, 0, 1)) : 0) - me.spinK) * ease(dt, 8);
      // 朝向与重心：身体总是倒向加速度的方向，起步前倾、转弯压身、急停后仰是同一条规则
      if (!ice) {
        if (!ball && sp > .3 && go) me.yaw += angTo(me.yaw, Math.atan2(me.v[0], me.v[1])) * ease(dt, 11);
        else if (me.turn !== undefined) { const d = angTo(me.yaw, me.turn); me.yaw += d * ease(dt, 9); if (Math.abs(d) < .03) me.turn = undefined; }
        me.head = me.yaw;
      }
      { const kk = me.air ? 0 : ice ? .036 : .010, lim = ice ? .40 : .13; let ax = (me.v[0] - v0[0]) / dt * kk, az = (me.v[1] - v0[1]) / dt * kk; const l = Math.hypot(ax, az); if (l > lim) { ax *= lim / l; az *= lim / l; } me.tilt[0] += (ax - me.tilt[0]) * ease(dt, 6.5); me.tilt[1] += (az - me.tilt[1]) * ease(dt, 6.5); }
      me.scarf += (clamp(sp * .24, 0, 1.25) - me.scarf) * ease(dt, 5);
      me.push += ((ball || men.some((m) => m.lift) ? 1 : 0) - me.push) * ease(dt, 8); me.low += ((ball ? clamp(1 - (ball.r - .11) / .30, 0, 1) : 0) - me.low) * ease(dt, 5);
      // 脚步：脚伸到最前面、落地的那一刻留下脚印
      const before = Math.floor(me.phase / Math.PI - .5); let print = -1;
      if (!me.air && !ice) me.phase += dt * (sp * 5.0 + (sp > .2 ? 1.6 : 0));
      const now = Math.floor(me.phase / Math.PI - .5);
      if (now !== before && sp > .35 && !me.air && !ice) { print = ((now % 2) + 2) % 2; hit(room.on ? 'wood' : 'step'); if (sp > 3 && !room.on) puff(me.p, 3, .7, .07); }
      // 坐、躺
      me.sit += ((me.goSit && Math.hypot(me.goSit[0] - me.p[0], me.goSit[2] - me.p[2]) < .25 ? 1 : 0) - me.sit) * ease(dt, 6);
      if (me.goSit) { const g = me.goSit; me.p[0] += (g[0] - me.p[0]) * ease(dt, 6); me.p[2] += (g[2] - me.p[2]) * ease(dt, 6); const f = g.face || W.fire; me.turn = Math.atan2(f[0] - me.p[0], f[2] - me.p[2]); }
      me.lie += ((me.goLie ? 1 : 0) - me.lie) * ease(dt, me.goLie ? 4 : 5);
      if (me.goLie && me.lie > .8) {
        const c = Math.cos(me.yaw), s = Math.sin(me.yaw), x = me.p[0] - s * .55, z = me.p[2] - c * .55;
        if (angel < 0) { angel = mark(x, W.groundAt(x, z), z, me.yaw + Math.PI, 2, 1.0, 1.0, 0); hit('step'); puff([x, me.p[1] + .1, z], 14, 1.0, .10); me.grow = 0; }
        me.grow = Math.min(1, me.grow + dt * .45); writeMark(angel, x, W.groundAt(x, z), z, me.yaw + Math.PI, 2, 1.0, 1.0, me.grow);
      } else if (!me.goLie) angel = -1;
      still = sp < .15 && !busy && !me.air && !ball ? still + dt : 0;
      // 写字的时候看着笔尖
      if (me.pen) { const dx = me.pen[0] - me.p[0], dz = me.pen[2] - me.p[2], d = Math.hypot(dx, dz); me.turn = Math.atan2(dx, dz) - .14 / Math.max(.5, d); me.point += (clamp(Math.atan2(d, .95 + me.p[1] - me.pen[1]) - .12, .3, 1.45) - me.point) * ease(dt, 10); }
      me.throwT += dt; if (me.pending && me.throwT > .16) { toss(at(me.m.subarray(32, 48), [0, -.36, 0]), me.pending, 'me'); me.pending = null; hit('throw'); }
      breath -= dt; if (breath < 0 && !room.on) { breath = sp > 3 ? .9 : 2.6; const f = [Math.sin(me.yaw), 0, Math.cos(me.yaw)], q = M.add(M.add(me.p, [0, .98, 0]), f, .22); for (let i = 0; i < 4; i++) bit(2, q, [f[0] * .35 + R() * .1, .16 + R() * .1, f[2] * .35 + R() * .1], .05 + R() * .04, 1.3, -.1, .16); }
      { // 头会先转过去：转弯时看弯心，有人说话时看着对方
        const lookAt = pal && pal.talk > 0 ? pal.p : null, w = lookAt ? clamp(angTo(me.yaw, Math.atan2(lookAt[0] - me.p[0], lookAt[2] - me.p[2])), -.9, .9) : clamp(me.w * .26, -.6, .6) * me.ice - me.edge * me.ice * .8;
        me.look += (w - me.look) * ease(dt, 6);
      }
      pose(me, dt, true); if (room.on) room.update(dt, me, bit);
      if (print >= 0) foot(print); if (land) { foot(0); foot(1); land = 0; }
      blades(sp); lift(dt); for (const m of men) poseMan(m, dt);

      // 寄信的人
      if (pal) {
        const dx = me.p[0] - pal.p[0], dz = me.p[2] - pal.p[2], d = Math.hypot(dx, dz);
        pal.talk = Math.max(0, (pal.talk || 0) - dt); pal.throwT += dt; pal.p[1] = outside(pal.p[0], pal.p[2]).y - .03;
        if (inp.on && d < 9 && !room.on) { const w = angTo(pal.yaw, Math.atan2(dx, dz)); pal.yaw += w * ease(dt, 3); if (d < 7.5 && !pal.met) { pal.met = true; pal.hello = 2.6; } }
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
        if (!boom) for (const m of men) if (Math.hypot(b.p[0] - m.p[0], b.p[2] - m.p[2]) < m.r0 + .05 && b.p[1] < m.top[1] && b.p[1] > m.p[1]) { boom = 'body'; m.wob = 1; break; }
        if (!boom) for (const p of near) { const h = (b.p[1] - p.y) / p.s; if (h > .08 && h < 1 && Math.hypot(p.x - b.p[0], p.z - b.p[2]) < p.r * (1 - h) * .9 + .1) { boom = 'tree'; if (p.cool <= 0) rattle(p, false); break; } }
        if (!boom && Math.hypot(b.p[0], b.p[2] + 1) < 3.0 * (1 - (b.p[1] - 1) / 9.6) && b.p[1] > 1 && b.p[1] < 10.6) { boom = 'tree'; o.treeHit(); }
        if (!boom) for (const h of W.boxes) if (b.p[1] < h.y + 3.3 && inBox(h, b.p[0], b.p[2], .02 + Math.max(0, .3 - Math.max(0, b.p[1] - h.y - 1.9) * 1.2))) { boom = 'wall'; break; }
        if (!boom) { const s = surf(b.p[0], b.p[2]); if (b.p[1] < s.y + .03) { boom = 'ground'; b.p[1] = s.y; if (!s.ice) mark(b.p[0], s.y, b.p[2], R() * 6, 3, .20, .20, .9); } }
        if (boom) { balls.splice(i, 1); if (boom !== 'gone') { puff(b.p, 16, 1.7, .085); hit('splat'); } } else if (R() < .5) bit(0, b.p, [0, 0, 0], .025, .4, 1, 0);
      }
      // 敲门之后：灯亮一点，过一会儿有人应
      if (knock) { knock.t += dt; if (knock.t > .9 && !knock.said) { knock.said = true; knockLight[knock.i] = 1; welcome = { i: knock.i, t: 14 }; const h = W.boxes[knock.i]; o.say(LINES[knock.i % LINES.length], () => h.door, 5); } if (knock.t > 2) knock = null; }
      if (welcome) welcome.t -= dt;
      for (let i = 0; i < knockLight.length; i++) knockLight[i] *= Math.exp(-dt * .28);
      for (const p of near) if (p.cool > 0) p.cool -= dt;
      shake[2] *= Math.exp(-dt * 1.9);
      if (R() < dt * 9) bit(3, [W.fire[0] + (R() - .5) * .4, W.fire[1] + .35, W.fire[2] + (R() - .5) * .4], [(R() - .5) * .5, 1.1 + R() * 1.2, (R() - .5) * .5], .013 + R() * .013, 1.0 + R() * 1.1, -.25, 0);
      if (inp.on && R() < dt * 5 && (room.on || Math.hypot(me.p[0] - W.fire[0], me.p[2] - W.fire[2]) < 6)) hit('crackle');

      let n = 0;
      for (const b of bits) if (b.l > 0) {
        b.l -= dt; b.v[1] -= b.g * dt; const d = Math.exp(-dt * (b.k === 0 ? 1.6 : .8)); b.v[0] *= d; b.v[2] *= d; if (b.k === 0) b.v[1] *= Math.exp(-dt * .9);
        b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt; b.s += b.w * dt * .5; const q = clamp(b.l / b.L, 0, 1);
        bA.set([b.p[0], b.p[1], b.p[2], b.s], n * 4); bB.set([b.k, q * (b.k === 2 ? .20 * Math.min(1, (1 - q) * 5) : b.k === 3 ? 1 : .8), R(), 0], n * 4); n++;
      }
      for (const b of balls) if (n < NB) { bA.set([b.p[0], b.p[1], b.p[2], .062], n * 4); bB.set([1, 1, 0, 0], n * 4); n++; }
      api.bits = n; if (n) { bitMesh.update(1, bA.subarray(0, n * 4), 0); bitMesh.update(2, bB.subarray(0, n * 4), 0); }
      const shadow = (i, b) => { const s = surf(b.p[0], b.p[2]), up = Math.max(0, b.p[1] - s.y); writeMark(i, b.p[0] - MOON[0] * .5, s.y, b.p[2] - MOON[2] * .5, Math.atan2(-MOON[0], -MOON[2]), 4, .27 + .3 * b.lie, .85 - .1 * b.sit, .55 * clamp(1 - up, .2, 1)); };
      if (room.on) { const flat = (i, b) => writeMark(i, b.p[0], room.origin[1] + .026, b.p[2], 0, 4, .30, .30, .60 * clamp(1 - (b.p[1] - room.origin[1]), .2, 1)); flat(0, me); flat(1, room.host); } else shadow(0, me); if (room.on) ; else if (pal) shadow(1, pal); else writeMark(1, 0, -99, 0, 0, 4, .01, .01, 0);
      const blob = (i, x, z, r, len) => writeMark(i, x - MOON[0] * r * .9, outside(x, z).y, z - MOON[2] * r * .9, Math.atan2(-MOON[0], -MOON[2]), 4, r * 1.25, len, .62), none = (i) => writeMark(i, 0, -99, 0, 0, 4, .01, .01, 0);
      for (let i = 0; i < MEN; i++) if (men[i]) blob(2 + i, men[i].p[0], men[i].p[2], men[i].r0, men[i].step ? 1.05 : .72); else none(2 + i);
      if (ball) blob(2 + MEN, ball.p[0], ball.p[2], ball.r, ball.r * 1.7); else none(2 + MEN);
      action = inp.on ? pick() : null;
    }
    const foot = (i) => { if (room.on) return; const f = me.feet[i], x = f.p[0], z = f.p[2], q = surf(x, z); if (!q.ice) mark(x, q.y, z, f.yaw, 0, .115, .20, 1); };

    /* 屏幕上点了一下：沿视线找到落点，把雪球扔过去 */
    function throwAt(ro, rd) {
      if (me.pending || me.goLie || me.goSit || me.pen || ball || me.spin || room.on) return;
      let p = M.add(ro, rd, 40);
      for (let t = 1; t < 46; t += .25) {
        const q = M.add(ro, rd, t); if (Math.hypot(q[0] - me.p[0], q[2] - me.p[2]) < .5) continue;
        if (q[1] < surf(q[0], q[2]).y || W.boxes.some((h) => q[1] < h.y + 2.6 && inBox(h, q[0], q[2], 0)) || near.some((n) => { const h = (q[1] - n.y) / n.s; return h > 0 && h < 1 && Math.hypot(n.x - q[0], n.z - q[2]) < n.r * (1 - h) * .7; }) || men.some((m) => q[1] < m.top[1] && Math.hypot(q[0] - m.p[0], q[2] - m.p[2]) < m.r0) || (pal && Math.hypot(q[0] - pal.p[0], q[2] - pal.p[2]) < .3 && Math.abs(q[1] - pal.p[1] - .7) < .75) || (q[1] > 1 && q[1] < 10.6 && Math.hypot(q[0], q[2] + 1) < 2.6 * (1 - (q[1] - 1) / 9.6))) { p = q; break; }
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
      me, pal, balls, men, W, room, update, throwAt, clearDist, surf, bits: 0, say: null, build, drop, get ball() { return ball; },
      scratch(p) { if (R() < .6) bit(0, [p[0], p[1] + .02, p[2]], [(R() - .5) * .9, .5 + R() * .7, (R() - .5) * .9], .018 + R() * .03, .3 + R() * .35, 4, .15); },
      save: () => men.map((m) => [m.p.map((x) => +x.toFixed(2)), m.yaw, m.r0, m.r1, m.q0, m.q1, m.step, m.c].map((x) => (typeof x === 'number' ? +x.toFixed(3) : x))),
      load(list) { list.slice(-MEN).forEach(([p, yaw, r0, r1, q0, q1, step, c]) => { const m = newMan({ p: [+p[0], surf(+p[0], +p[2]).y, +p[2]], yaw: +yaw, r0: +r0, r1: +r1, q0, q1, step: clamp(step | 0, 0, 5), c: c & 3, pop: [9, 9, 9, 9, 9, 9] }); poseMan(m, 0); men.push(m); }); },
      /* 进出屋子：外面站在哪儿先记下，出来时还站在那家门口 */
      enterRoom(i) { drop(); me.goSit = null; me.turn = undefined; balls.length = 0; me.pending = null; room.enter(i, me); me.p[1] = room.origin[1]; for (const b of bits) b.l = 0; },
      leaveRoom() { const h = W.boxes[room.S.i], f = [Math.sin(h.rot), Math.cos(h.rot)]; room.on = false; me.goSit = null; me.turn = undefined; me.v = [0, 0]; me.p = [h.door[0] + f[0] * .9, 0, h.door[2] + f[1] * .9]; me.p[1] = surf(me.p[0], me.p[2]).y; me.yaw = me.head = Math.atan2(f[0], f[1]); welcome = { i: room.S.i, t: 10 }; for (const b of bits) b.l = 0; return me.yaw; },
      spark(p) { for (let i = 0; i < 2; i++) bit(3, [p[0], p[1] + .04, p[2]], [(R() - .5) * .7, .3 + R() * .8, (R() - .5) * .7], .007 + R() * .009, .4 + R() * .7, .6, 0); },
      act() { if (action) action.go(); }, get action() { return action; }, get shake() { return shake; },
      light: (i) => 1 + knockLight[i] * 1.1,
      halt() { drop(); me.goSit = null; me.goLie = false; me.pen = me.spin = null; me.brake = 0; me.v = [0, 0]; },
      reset() { Object.assign(me, makeBody(3.1, .9, -.35, o.seed)); me.p[1] = surf(me.p[0], me.p[2]).y; wi = -1; if (pal) pal.met = false; },
      drawBodies(P, U, inside) { for (const b of inside ? [me, room.host] : [me, pal]) if (b) { P.use(U, { uB: b.m, uK: b.colors, uBlink: Math.sin(b.t * .9 + 1) > .985 || (b === me && b.goLie && b.lie > .9 && Math.sin(b.t * .5) > .2) ? 1 : 0 }); mesh.draw(); } },
      drawSnowmen(P, U) {
        for (const m of men) { P.use(U, { uB: m.m, uK: m.colors, uBlink: 0 }); snowMesh.draw(); }
        const one = (p, r, q) => { rollM.set(mul(FIG.Tr(p[0], p[1], p[2]), FIG.Rq(q), FIG.Sc(r)), 0); P.use(U, { uB: rollM, uK: rollC, uBlink: 0 }); snowMesh.draw(); };
        if (ball) one([ball.p[0], ball.p[1] + ball.r * .92, ball.p[2]], ball.r, ball.q);
        for (const m of men) if (m.lift && m.lift.p) one(m.lift.p, m.lift.r, m.lift.q);
      },
      drawMarks(P, U) { P.use(U); marks.draw(dn); },
      drawBits(P, U) { if (api.bits) { P.use(U); bitMesh.draw(api.bits); } },
      warm() { for (let i = 0; i < 2; i++) update(.016, { x: 0, z: 0 }); },
    };
    api.warm();
    return api;
  };
})();
