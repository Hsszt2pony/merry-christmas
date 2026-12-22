/* 全篇统一 16-bit 像素风雪夜贺卡：窗边 → 擦霜穿窗 → 专属像素冰晶 → 覆雪圣诞树与可以自己摸索的冬夜 */
(() => {
  'use strict';
  const S = window.Snow;
  const $ = (id) => document.getElementById(id);
  const cv = $('sky');
  const ctx = cv.getContext('2d');
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const clamp01 = (x) => clamp(x, 0, 1);
  const ease = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];

  /* ---------- 链接数据 ---------- */
  const q = new URLSearchParams(location.search);
  const data = S.decode(location.hash.slice(1)) || {};
  const name = String(data.n || q.get('to') || '').trim().slice(0, 16);
  const DEFAULT_MSG = '愿你新的一年，\n被温柔的事情接住，\n就像今晚，你推开窗接住了这片雪。';
  const msg = String(data.m || q.get('msg') || DEFAULT_MSG).slice(0, 200);
  const from = String(data.f || q.get('from') || '').trim().slice(0, 16);
  const seed = name ? S.seedOf(name) : (Math.random() * 4294967296) >>> 0;
  const crystal = S.makeCrystal(seed);
  const serial = S.serialOf(seed);
  const rnd = S.rng(seed ^ 0x9e3779b9);

  const PALETTES = [
    { name: '流金暖冬', a: '#ffd778', b: '#ff9b54', orn: ['#ffe49e', '#ff6e5c', '#fff6dc'], auA: 'rgba(104,236,198,', auB: 'rgba(154,148,255,' },
    { name: '极光冰蓝', a: '#9ee0ff', b: '#e8f7ff', orn: ['#c8ecff', '#74b8ff', '#ffeaa8'], auA: 'rgba(88,232,220,', auB: 'rgba(128,162,255,' },
    { name: '古典红金', a: '#ffd578', b: '#ff5e64', orn: ['#ff5e64', '#6ef0b4', '#ffe29c'], auA: 'rgba(102,226,188,', auB: 'rgba(218,136,176,' },
    { name: '玫瑰香槟', a: '#ffc0d4', b: '#ffedc0', orn: ['#ff94b8', '#ffe0a3', '#ffffff'], auA: 'rgba(182,155,255,', auB: 'rgba(255,168,196,' },
    { name: '星河薄荷', a: '#84ffe0', b: '#c4a8ff', orn: ['#84ffe0', '#c4a8ff', '#fff3cc'], auA: 'rgba(96,242,202,', auB: 'rgba(164,132,255,' },
  ];
  let palIdx = Math.floor(rnd() * PALETTES.length);
  let pal = PALETTES[palIdx];

  /* ---------- 文案与 DOM ---------- */
  const who = name || '你';
  document.title = name ? `${name}，圣诞快乐 ❄` : '圣诞快乐 ❄ 一片只属于你的雪';
  $('introL1').textContent = `今夜的雪里，有一片只属于${who}`;
  $('capL1').textContent = name ? `这片雪花，是用「${name}」这个名字凝结而成的` : '这片雪花，是此刻为你凝结而成的';
  $('capL2').textContent = `No.${serial}  ·  世界上只有这一片`;
  $('cardTo').textContent = `致 ${who}`;
  $('cardFrom').textContent = from ? `—— ${from}` : '';
  const intro = $('intro'), caption = $('caption'), card = $('card'), actions = $('actions');
  const msgEl = $('cardMsg'), btnMusic = $('btnMusic');
  const noteEl = $('toast'), starsEl = $('stars');

  /* 礼盒里的小签：唯一保留的文字气泡 */
  let noteTimer = null;
  function showNote(text, ms) {
    noteEl.textContent = text;
    noteEl.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => noteEl.classList.remove('show'), ms || 3600);
  }

  /* ---------- 藏起来的 8 件小事：左上角一排星，不写是什么 ---------- */
  const SECRETS = ['cat', 'gift', 'sleigh', 'cabin', 'firework', 'meteor', 'snowman', 'bunny'];
  const found = new Set();
  let finaleDone = false, pendingFinale = false;
  const starDots = SECRETS.map(() => {
    const i = document.createElement('i');
    i.appendChild(document.createElement('b'));
    starsEl.appendChild(i);
    return i;
  });

  function unlock(key) {
    if (found.has(key)) return;
    found.add(key);
    starsEl.classList.add('show');
    const dot = starDots[found.size - 1];
    if (dot) dot.classList.add('on');
    Music.secret();
    if (found.size === SECRETS.length && !finaleDone) {
      finaleDone = true;
      starsEl.classList.add('all');
      setTimeout(finale, 1700);
    }
  }
  starsEl.addEventListener('click', () => {
    if (found.size === SECRETS.length && !constel.on) finale();
  });

  /* ---------- 像素窗景开场 + 统一像素主画布 ---------- */
  const pixelIntro = window.PixelIntro ? window.PixelIntro.create(seed, pal) : null;
  const pxCv = document.createElement('canvas');
  const px = pxCv.getContext('2d');

  let W = 0, H = 0, dpr = 1, wide = false;
  let pw = 240, ph = 135;
  let drawRect = { x: 0, y: 0, w: 1, h: 1, scale: 1 };
  let groundY0 = 118;

  const pRect = (x, y, w, h, col) => {
    if (col) px.fillStyle = col;
    px.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  function drawMiniHeart(x, y, col) {
    x = Math.round(x); y = Math.round(y);
    px.fillStyle = col;
    px.fillRect(x - 2, y - 1, 2, 1);
    px.fillRect(x + 1, y - 1, 2, 1);
    px.fillRect(x - 2, y, 5, 1);
    px.fillRect(x - 1, y + 1, 3, 1);
    px.fillRect(x, y + 2, 1, 1);
  }

  function screenToPixel(clientX, clientY) {
    return {
      x: (clientX - drawRect.x) / drawRect.scale,
      y: (clientY - drawRect.y) / drawRect.scale,
    };
  }

  const miniFlakes = [];
  for (let i = 0; i < 6; i++) {
    miniFlakes.push(S.makePixelSprite(S.makeCrystal((Math.random() * 4294967296) >>> 0), 3.2));
  }

  /* ---------- 像素雪夜场景元素 ---------- */
  let stars = [], pines = [], smokes = [], wishStars = [];
  let gBase = [], gAcc = new Float32Array(0), gDent = new Float32Array(0);

  const sleigh = { on: false, x: 0, y: 0, vx: 0, t: 0 };
  let moonGlow = 0;
  let cabinGlow = 0;

  const rockets = [];
  const fwParticles = [];
  const holdCharge = { active: false, x: 0, y: 0, t: 0 };
  const hearts = [];   // 飘起来的小爱心
  const flashes = [];  // 接住流星时的一闪
  const glints = [];   // 可以碰的东西偶尔闪一下

  const GIFT_NOTES = [
    `愿${who}这个冬天，手心总有暖意，口袋总有好运。`,
    `编号 No.${serial} 的雪花，已经替你记住了今晚的心意。`,
    `新的一年，所有未完的小愿望都会悄悄发芽。`,
  ];

  const tree = {
    cx: 0, base: 0, h: 0, top: 0, rb: 0,
    rot: 0, ripples: [], giftHop: 0,
    lights: [], ornaments: [],
    gifts: [
      { id: 0, box: '#c9464d', rib: '#ffe082', w: 7, h: 6, opened: false },
      { id: 1, box: '#4d82c8', rib: '#fff0c2', w: 6, h: 5, opened: false },
      { id: 2, box: '#4da888', rib: '#ffd670', w: 6, h: 5, opened: false },
    ],
  };

  function buildTreeData() {
    tree.lights = [];
    tree.ornaments = [];
    const rT = S.rng(seed ^ 0x77aa33);
    const turns = 4.6;
    for (let strand = 0; strand < 2; strand++) {
      for (let i = 0; i < 44; i++) {
        const s = 0.05 + (i / 44) * 0.9;
        tree.lights.push({ s, th: s * turns * TAU + strand * Math.PI, strand, ph: rT() * TAU, sp: 2.2 + rT() * 2.8 });
      }
    }
    for (let i = 0; i < 18; i++) {
      tree.ornaments.push({ s: 0.08 + rT() * 0.78, th: rT() * TAU, colIdx: Math.floor(rT() * 3), ph: rT() * TAU, sp: 1.5 + rT() * 2 });
    }
  }
  buildTreeData();

  function rippleBoost(s) {
    let b = 0;
    for (const r of tree.ripples) {
      const d = Math.abs(Math.abs(s - r.s0) - r.age * 1.1);
      const v = (1 - d * 6.5) * (1 - r.age / 1.3);
      if (v > b) b = v;
    }
    return b;
  }

  function getMoonPos() {
    return { x: Math.floor(pw * (wide ? 0.14 : 0.18)), y: Math.floor(ph * 0.12) };
  }
  function getHousePos() {
    return { x: wide ? Math.floor(pw * 0.84) : Math.floor(pw * 0.8), y: groundY0 - 7 };
  }
  function getGiftRects() {
    const offsets = [-Math.floor(tree.rb * 0.65), Math.floor(tree.rb * 0.34), -Math.floor(tree.rb * 0.18)];
    return tree.gifts.map((g, i) => ({ g, x: tree.cx + offsets[i], y: tree.base - g.h + 1, w: g.w, h: g.h }));
  }

  /* 点树顶那片雪花：换一套光色 */
  function cyclePalette() {
    palIdx = (palIdx + 1) % PALETTES.length;
    pal = PALETTES[palIdx];
    tree.ripples.push({ s0: 1, age: 0 });
    hero.spin = 1.6;
    Music.harpRipple();
    const sp = starPos();
    burstPixel(sp.x, sp.y, 8);
  }

  /* 点树身：从低到高是一架五声音阶的琴 */
  function playTree(pt) {
    const s = clamp01((tree.base - pt.y) / Math.max(1, tree.h));
    const idx = Math.min(PENTA.length - 1, Math.floor(s * PENTA.length));
    Music.pluck(PENTA[idx]);
    tree.ripples.push({ s0: s, age: 0 });
    if (tree.ripples.length > 7) tree.ripples.shift();
    tree.giftHop = Math.max(tree.giftHop, 0.5);
    burstPixel(pt.x, pt.y, 5);
  }

  function launchFirework(targetX, targetY, silent) {
    const tx = clamp(targetX, 16, pw - 16);
    const ty = clamp(targetY, 16, Math.floor(ph * 0.56));
    rockets.push({ x: tx + rand(-8, 8), y: groundY0, tx, ty, vy: -88, col: pal.orn[Math.floor(Math.random() * pal.orn.length)] });
    if (!silent) Music.chime(580, 0.14);
  }

  function explodeFirework(x, y, col) {
    Music.fireworkBoom();
    const cols = [col, pal.a, pal.b, '#ffffff'];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      for (const sp of [16, 28]) {
        fwParticles.push({
          x, y,
          vx: Math.cos(a) * sp + rand(-2, 2),
          vy: Math.sin(a) * sp + rand(-2, 2),
          life: 0, max: rand(0.9, 1.45),
          col: cols[(k + (sp > 20 ? 1 : 0)) % cols.length],
        });
      }
    }
    wishStars.push({ x: Math.round(x), y: Math.round(y), ph: rand(0, TAU), col: pal.a });
    if (wishStars.length > 14) wishStars.shift();
  }

  function launchFireworkShow() {
    const spots = [[0.25, 0.24], [0.72, 0.2], [0.52, 0.16], [0.36, 0.3], [0.82, 0.32]];
    spots.forEach(([x, y], idx) => {
      later(() => launchFirework(pw * x, ph * y, false), idx * 420);
    });
  }

  function summonSleigh() {
    moonGlow = 1.6;
    if (!sleigh.on) {
      sleigh.on = true;
      sleigh.x = -36;
      sleigh.y = Math.floor(ph * (wide ? 0.2 : 0.17));
      sleigh.vx = 28;
      sleigh.t = 0;
    }
    Music.jingleMotif();
    unlock('sleigh');
  }

  function buildBackdrop() {
    stars = [];
    const rB = S.rng(seed ^ 0x13579b);
    const nStars = Math.floor((pw * ph) / 480);
    for (let i = 0; i < nStars; i++) {
      stars.push({
        x: Math.floor(rB() * pw),
        y: Math.floor(rB() * ph * 0.62),
        ph: rB() * TAU,
        sp: 1.0 + rB() * 2.4,
        big: rB() < 0.14,
        col: rB() < 0.25 ? '#ffe7b3' : '#e6f2ff',
      });
    }

    pines = [];
    const houseX = wide ? Math.floor(pw * 0.84) : Math.floor(pw * 0.8);
    const count = Math.max(10, Math.floor(pw / 14));
    for (let i = 0; i < count; i++) {
      const tx = Math.floor((i + 0.15 + rB() * 0.65) * (pw / count));
      if (Math.abs(tx - houseX) < 13) continue;
      pines.push({ x: tx, h: 10 + Math.floor(rB() * 14), w: 7 + Math.floor(rB() * 6), back: rB() < 0.45 });
    }
    pines.sort((a, b) => (a.back === b.back ? 0 : a.back ? -1 : 1));

    gBase = new Array(pw + 2);
    gAcc = new Float32Array(pw + 2);
    gDent = new Float32Array(pw + 2);
    const ph0 = 1.1 + (seed % 100) / 17;
    const baseH = Math.max(12, Math.floor(ph * 0.095));
    for (let x = 0; x < gBase.length; x++) {
      gBase[x] = baseH * (0.76 + 0.16 * Math.sin((x / pw) * TAU * 0.8 + ph0) + 0.08 * Math.sin((x / pw) * TAU * 2.1 + ph0 * 2));
    }
    groundY0 = ph - baseH;
  }

  function groundY(x) {
    const i = clamp(Math.round(x), 0, gBase.length - 1);
    return ph - gBase[i] - gAcc[i] + gDent[i];
  }

  function addSnow(x) {
    const i = clamp(Math.round(x), 0, gAcc.length - 1);
    const cap = Math.max(5, ph * 0.045);
    for (let k = -1; k <= 1; k++) {
      const j = i + k;
      if (j < 0 || j >= gAcc.length) continue;
      const amt = k === 0 ? 0.18 : 0.08;
      if (gDent[j] > 0) gDent[j] = Math.max(0, gDent[j] - amt);
      else gAcc[j] = Math.min(cap, gAcc[j] + amt);
    }
  }

  function layout() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wide = W > H * 1.1;

    if (pixelIntro) {
      pixelIntro.resize(W, H);
      const m = pixelIntro.getMetrics();
      pw = m.pw;
      ph = m.ph;
      drawRect = m.drawRect;
    } else {
      const portrait = H > W * 1.05;
      pw = portrait ? 148 : 240;
      ph = portrait ? 248 : 135;
      const scale = Math.max(W / pw, H / ph);
      drawRect = { x: (W - pw * scale) / 2, y: (H - ph * scale) / 2, w: pw * scale, h: ph * scale, scale };
    }

    pxCv.width = pw;
    pxCv.height = ph;
    buildBackdrop();

    tree.base = Math.floor(ph - Math.max(12, ph * 0.095) * 0.85);
    if (wide) {
      tree.cx = Math.floor(pw * 0.31);
      tree.h = Math.floor(ph * 0.58);
      tree.rb = Math.floor(tree.h * 0.38);
    } else {
      tree.cx = Math.floor(pw * 0.5);
      tree.h = Math.floor(ph * 0.38);
      tree.rb = Math.floor(tree.h * 0.4);
    }
    tree.top = tree.base - tree.h;
    for (const b of balls) if (!b.on) b.x = clampVis(b.x, b.r);
    prints.length = 0;
    constel.on = false;
    ensureFlakes();
  }

  /* ---------- 像素雪花粒子与星尘 ---------- */
  const flakes = [];
  const sparkles = [];
  let wind = 0, windTarget = 0, windBias = 0;

  function spawn(f, top) {
    f.d = Math.random();
    f.near = f.d > 0.52;
    f.sprite = f.d > 0.86 ? miniFlakes[Math.floor(Math.random() * miniFlakes.length)] : null;
    f.x = Math.random() * pw;
    f.y = top ? -4 - Math.random() * 14 : Math.random() * ph;
    f.vy = 6 + f.d * 14 + Math.random() * 4;
    f.vx = 0;
    f.g = 0;
    f.ph = Math.random() * TAU;
    f.sw = 3 + Math.random() * 5;
    f.alpha = 0.35 + f.d * 0.6;
    f.temp = false;
    return f;
  }

  function ensureFlakes() {
    const target = Math.floor((pw * ph) / 360);
    let n = flakes.filter((f) => !f.temp).length;
    while (n < target) { flakes.push(spawn({}, false)); n++; }
  }

  function tempFlake(x, y, vx, vy, g, sprite) {
    const f = spawn({}, false);
    f.d = rand(0.6, 0.95);
    f.near = true;
    f.sprite = sprite ? miniFlakes[Math.floor(Math.random() * miniFlakes.length)] : null;
    f.x = x; f.y = y; f.vx = vx; f.vy = vy; f.g = g || 0;
    f.alpha = 1;
    f.temp = true;
    flakes.push(f);
    return f;
  }

  function burstPixel(x, y, count) {
    const n = count || 12;
    if (flakes.length < 260) {
      for (let i = 0; i < n; i++) tempFlake(x + rand(-2, 2), y + rand(-2, 2), rand(-34, 34), rand(-14, 18), 0, i < 4);
    }
    for (let i = 0; i < 10; i++) {
      const a = rand(0, TAU), sp = rand(10, 32);
      sparkles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rand(0.45, 0.95), col: i % 2 ? pal.a : '#ffffff' });
    }
  }

  /* ---------- 流星：快，但能接住 ---------- */
  const meteors = [];
  let meteorCd = 4.5, showerT = 0;
  function spawnMeteor() {
    meteors.push({
      x: pw * rand(0.35, 1.02),
      y: ph * rand(0.03, wide ? 0.3 : 0.22),
      vx: -rand(54, 72), vy: rand(18, 28),
      life: 0, max: rand(0.85, 1.15),
    });
  }
  function hitMeteor(m, pt) {
    const sp = Math.hypot(m.vx, m.vy), ux = m.vx / sp, uy = m.vy / sp;
    const ax = pt.x - m.x, ay = pt.y - m.y;
    const along = clamp(-(ax * ux + ay * uy), 0, 16);
    const cx = m.x - ux * along, cy = m.y - uy * along;
    return Math.hypot(pt.x - cx, pt.y - cy) <= 8;
  }
  function catchMeteor(i) {
    const m = meteors[i];
    meteors.splice(i, 1);
    flashes.push({ x: m.x, y: m.y, t: 0 });
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU, sp = rand(12, 30);
      sparkles.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rand(0.6, 1.2), col: k % 3 ? '#ffe29e' : '#ffffff' });
    }
    wishStars.push({ x: Math.round(m.x), y: Math.round(m.y), ph: rand(0, TAU), col: '#ffe29e' });
    if (wishStars.length > 14) wishStars.shift();
    Music.wish();
    unlock('meteor');
    if (showerT <= 0) later(() => { showerT = 6.5; }, 700);
  }

  /* ---------- 雪球、雪人 ---------- */
  const balls = [];
  let dragBall = null, rollAcc = 0;
  const rMax = () => (wide ? 8.5 : 10.5);
  // 手机竖屏时画布左右会被裁掉一截：雪球只在看得见的范围里滚
  const visX0 = () => Math.max(0, -drawRect.x / drawRect.scale);
  const visX1 = () => Math.min(pw, (W - drawRect.x) / drawRect.scale);
  const clampVis = (x, r) => clamp(x, visX0() + r, visX1() - r);
  const ballTop = (b) => balls.find((o) => o.on === b) || null;
  function stackBase(b) { while (b.on) b = b.on; return b; }
  function stackChain(base) {
    const out = [base];
    for (let c = ballTop(base); c; c = ballTop(c)) out.push(c);
    return out;
  }
  const level = (b) => { let n = 0; while (b.on) { b = b.on; n++; } return n; };

  function placeBall(b) {
    if (b.on) {
      placeBall(b.on);
      b.x = b.on.x;
      b.y = b.on.y - (b.on.r + b.r) * 0.8;
    } else {
      b.y = groundY(b.x) - b.r + 1;
    }
  }

  function perchTarget(b, x) {
    let best = null;
    for (const o of balls) {
      if (o === b || o.state !== 'rest' || ballTop(o)) continue;
      if (stackChain(stackBase(o)).length >= 3) continue;
      if (Math.abs(x - o.x) <= o.r + Math.max(2, b.r * 0.5)) {
        if (!best || o.y < best.y) best = o;
      }
    }
    return best;
  }

  function hitBall(pt) {
    let best = null;
    for (const b of balls) {
      if (Math.hypot(pt.x - b.x, pt.y - b.y) <= b.r + 4 && (!best || b.y < best.y)) best = b;
    }
    return best;
  }

  function newBall(x) {
    if (balls.length >= 14) {
      const idx = balls.findIndex((o) => !o.on && !ballTop(o));
      if (idx < 0) return;
      balls.splice(idx, 1);
    }
    const b = { x: clampVis(x, 2), y: 0, r: 2, rot: 0, state: 'drag', mode: 'roll', on: null, perch: null, fresh: true, rolled: 0, wob: 0, vy: 0 };
    b.y = groundY(b.x) - b.r + 1;
    balls.push(b);
    dragBall = b;
    Music.crunch();
  }

  function grabBall(b) {
    const chain = stackChain(stackBase(b));
    if (chain.length >= 3) {
      const base = chain[0];
      base.wave = 1.8;
      base.hatHop = 1;
      Music.hello();
      const head = chain[chain.length - 1];
      hearts.push({ x: head.x, y: head.y - head.r - 3, vx: rand(-3, 3), vy: -12, life: 0, max: 1.4, col: '#ff8fa6' });
      return;
    }
    if (ballTop(b)) {
      for (const c of chain) c.wob = 1;
      Music.crunch();
      return;
    }
    b.on = null;
    b.state = 'drag';
    b.mode = 'pick';
    b.fresh = false;
    dragBall = b;
    Music.crunch();
  }

  function moveBall(pt) {
    const b = dragBall;
    const gx = clamp(pt.x, 0, pw);
    const gy = groundY(gx);
    const lifted = pt.y < gy - b.r * 2 - 6;
    const tgt = perchTarget(b, pt.x);
    if (tgt && (pt.y < tgt.y + tgt.r * 0.4 || (!tgt.on && !lifted))) {
      b.mode = 'perch';
      b.perch = tgt;
      b.x = tgt.x;
      b.y = tgt.y - (tgt.r + b.r) * 0.8;
      return;
    }
    b.perch = null;
    if (lifted) {
      b.mode = 'carry';
      b.x = clampVis(pt.x, b.r);
      b.y = Math.min(pt.y, gy - b.r);
      return;
    }
    const nx = clampVis(pt.x, b.r);
    if (b.mode !== 'roll') {
      b.mode = 'roll';
      b.x = nx;
      b.y = groundY(nx) - b.r + 1;
      return;
    }
    const x0 = b.x, dx = nx - x0, ax = Math.abs(dx);
    if (ax > 0.01) {
      const steps = Math.ceil(ax);
      let snow = 0;
      for (let s = 1; s <= steps; s++) {
        const j = clamp(Math.round(x0 + (dx * s) / steps), 0, gAcc.length - 1);
        for (const k of [j - 1, j, j + 1]) {
          if (k < 0 || k >= gAcc.length) continue;
          snow += gAcc[k];
          gAcc[k] *= 0.55;
          gDent[k] = Math.min(1.6, gDent[k] + 0.22);
        }
      }
      b.r = Math.min(rMax(), b.r + ax * (0.05 + Math.min(0.03, snow * 0.004)) * (wide ? 1 : 1.35));
      b.rot += dx / Math.max(1.5, b.r);
      b.rolled += ax;
      rollAcc += ax;
      if (rollAcc > 4) { rollAcc = 0; Music.crunch(); }
      if (Math.random() < ax * 0.25) {
        sparkles.push({ x: b.x - Math.sign(dx) * b.r, y: b.y + b.r - 1, vx: -dx * 4 + rand(-4, 4), vy: rand(-12, -4), life: 0, max: 0.5, col: '#eef5ff' });
      }
    }
    b.x = nx;
    b.y = groundY(nx) - b.r + 1;
  }

  function onStacked(b) {
    const chain = stackChain(stackBase(b));
    // 不管先放哪个：大的自动沉到下面
    const rs = chain.map((c) => c.r).sort((p, q) => q - p);
    chain.forEach((c, i) => { c.r = i ? Math.max(2.5, Math.min(rs[i], chain[i - 1].r * 0.78)) : rs[i]; });
    placeBall(chain[chain.length - 1]);
    const head = chain[chain.length - 1];
    for (let i = 0; i < 8; i++) {
      const a = rand(0, TAU);
      sparkles.push({ x: head.x + Math.cos(a) * head.r, y: head.y + Math.sin(a) * head.r, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, life: 0, max: 0.6, col: '#ffffff' });
    }
    const base = chain[0];
    if (chain.length >= 3 && !base.complete) {
      base.complete = true;
      base.dir = Math.sign(tree.cx - base.x) || 1;
      base.wave = 2.2;
      base.hatHop = 1;
      Music.fanfare();
      burstPixel(head.x, head.y - head.r - 4, 10);
      unlock('snowman');
    }
  }

  function releaseBall() {
    const b = dragBall;
    dragBall = null;
    if (b.fresh && b.rolled < 2) {
      balls.splice(balls.indexOf(b), 1);
      Music.chime(rand(780, 1280), 0.1);
      burstPixel(b.x, b.y, 6);
      return;
    }
    b.fresh = false;
    if (b.mode === 'perch' && b.perch && b.perch.state === 'rest' && !ballTop(b.perch)) {
      b.on = b.perch;
      b.perch = null;
      b.state = 'rest';
      Music.pat();
      onStacked(b);
      return;
    }
    b.perch = null;
    if (b.mode === 'carry') { b.state = 'fall'; b.vy = 0; return; }
    const near = perchTarget(b, b.x);
    if (near) {
      b.on = near;
      b.state = 'rest';
      Music.pat();
      onStacked(b);
      return;
    }
    b.state = 'rest';
  }

  /* 树亮起来时，雪地上先放好三个大小不一的雪球 */
  let ballsSeeded = false;
  function seedBalls() {
    if (ballsSeeded) return;
    ballsSeeded = true;
    const x0 = visX0(), x1 = visX1();
    const spots = wide
      ? [[tree.cx + tree.rb + 24, 7.5], [tree.cx + tree.rb + 62, 5.5], [Math.max(x0 + 10, tree.cx - tree.rb - 14), 3.8]]
      : [[x0 + 12, 9], [tree.cx + tree.rb * 0.8, 6.5], [x0 + 27, 4.5]];
    for (const [x, r] of spots) {
      const b = { x: clamp(x, x0 + r, x1 - r), y: 0, r, rot: rand(0, TAU), state: 'rest', mode: 'roll', on: null, perch: null, fresh: false, rolled: 0, wob: 0, vy: 0 };
      placeBall(b);
      balls.push(b);
    }
  }

  function updateBalls(dt) {
    for (const b of balls) {
      if (b.wob > 0) b.wob = Math.max(0, b.wob - dt * 1.6);
      if (b.hatHop > 0) b.hatHop = Math.max(0, b.hatHop - dt * 2.2);
      if (b.wave > 0) b.wave = Math.max(0, b.wave - dt);
      if (b.complete) {
        b.blink = Math.max(0, (b.blink || 0) - dt);
        b.cd = (b.cd === undefined ? rand(3, 6) : b.cd) - dt;
        if (b.cd <= 0) {
          if (Math.random() < 0.6) b.blink = 0.16; else b.wave = 1.4;
          b.cd = rand(3, 8);
        }
      }
      if (b.state === 'fall') {
        b.vy += 220 * dt;
        b.y += b.vy * dt;
        let landed = null;
        for (const o of balls) {
          if (o === b || o.state !== 'rest' || ballTop(o)) continue;
          if (stackChain(stackBase(o)).length >= 3) continue;
          if (Math.abs(b.x - o.x) <= o.r + Math.max(2, b.r * 0.5) && b.y < o.y && b.y + b.r >= o.y - o.r * 0.6) { landed = o; break; }
        }
        if (landed) {
          b.on = landed; b.state = 'rest'; b.vy = 0;
          Music.pat();
          onStacked(b);
          continue;
        }
        const gy = groundY(b.x) - b.r + 1;
        if (b.y >= gy) {
          b.y = gy;
          b.state = 'rest';
          if (b.vy > 50) { Music.pat(); b.wob = 0.6; }
          b.vy = 0;
        }
      }
    }
    for (const b of balls) if (b.state === 'rest') placeBall(b);
  }

  const ballCache = new Map();
  function ballSprite(r) {
    const key = Math.round(r * 2);
    let c = ballCache.get(key);
    if (c) return c;
    const rr = key / 2, R = Math.ceil(rr) + 1, size = R * 2 + 1;
    c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > rr + 0.3) continue;
        const l = (-dx * 0.55 - dy * 0.8) / Math.max(1, rr);
        let col = '#e6effc';
        if (d > rr - 0.7) col = '#9fb4d8';
        else if (l < -0.42) col = '#bccde9';
        else if (l > 0.5) col = '#ffffff';
        x.fillStyle = col;
        x.fillRect(dx + R, dy + R, 1, 1);
      }
    }
    c.R = R;
    ballCache.set(key, c);
    return c;
  }

  function drawSnowman(base, t) {
    const chain = stackChain(base);
    if (chain.length < 2) return;
    const head = chain[chain.length - 1];
    const dir = base.dir || Math.sign(tree.cx - base.x) || 1;
    const hx = Math.round(head.x), hy = Math.round(head.y), hr = head.r;
    if (chain.length >= 3) {
      const mid = chain[1];
      const mx = Math.round(mid.x), my = Math.round(mid.y), mr = mid.r;
      const L = Math.max(4, Math.round(mr * 1.3));
      for (const s of [-1, 1]) {
        let ang = 0.45;
        if (s === dir && base.wave > 0) ang = 0.75 + Math.sin(t * 16) * 0.5;
        const x0 = mx + s * Math.round(mr * 0.8), y0 = my - Math.round(mr * 0.25);
        const x1 = x0 + s * Math.cos(ang) * L, y1 = y0 - Math.sin(ang) * L;
        S.pxLine(px, x0, y0, x1, y1, '#6b4435');
        pRect(Math.round(x1) - s, Math.round(y1) - 1, 1, 1, '#6b4435');
      }
      pRect(mx, my - Math.round(mr * 0.35), 1, 1, '#3a3346');
      pRect(mx, my + Math.round(mr * 0.15), 1, 1, '#3a3346');
      const sy = Math.round(hy + hr * 0.75);
      const sw = Math.max(3, Math.round(hr * 1.8));
      pRect(hx - Math.floor(sw / 2), sy, sw, 2, pal.b);
      pRect(hx - dir * Math.max(1, Math.round(hr * 0.5)), sy + 2, 1, 3, pal.b);
      const hop = base.hatHop > 0 ? Math.round(Math.sin(base.hatHop * Math.PI) * 3) : 0;
      const bw = Math.max(5, Math.round(hr * 1.8)), cw = Math.max(3, Math.round(hr * 1.1)), ch = Math.max(2, Math.round(hr * 0.9));
      const hatY = Math.round(hy - hr * 0.65) - hop;
      pRect(hx - Math.floor(cw / 2), hatY - ch, cw, ch, '#2a2840');
      pRect(hx - Math.floor(cw / 2), hatY - 1, cw, 1, pal.a);
      pRect(hx - Math.floor(bw / 2), hatY, bw, 1, '#1d1b29');
    }
    const eo = Math.max(1, Math.round(hr * 0.38));
    const ey = Math.round(hy - hr * 0.22);
    if (base.blink > 0) {
      pRect(hx - eo - 1, ey, 2, 1, '#24202e');
      pRect(hx + eo, ey, 2, 1, '#24202e');
    } else {
      pRect(hx - eo, ey, 1, 1, '#24202e');
      pRect(hx + eo, ey, 1, 1, '#24202e');
    }
    const ny = ey + Math.max(1, Math.round(hr * 0.3));
    const nl = Math.max(2, Math.round(hr * 0.6));
    pRect(dir > 0 ? hx : hx - nl + 1, ny, nl, 1, '#ff8a3d');
    if (hr >= 4.5) {
      pRect(hx - dir * 2, ny + 2, 1, 1, '#3a3346');
      pRect(hx - dir, ny + 3, 1, 1, '#3a3346');
      pRect(hx, ny + 3, 1, 1, '#3a3346');
    }
  }

  function drawBalls(t) {
    if (!balls.length) return;
    const order = balls.slice().sort((a, b) => level(a) - level(b) || (a === dragBall) - (b === dragBall));
    for (const b of order) {
      const sp = ballSprite(b.r);
      const wob = b.wob > 0 ? Math.round(Math.sin(b.wob * 30) * b.wob * 1.5) : 0;
      const bx = Math.round(b.x) + wob, by = Math.round(b.y);
      px.drawImage(sp, bx - sp.R, by - sp.R);
      if (b.r >= 3 && !b.on && !ballTop(b)) {
        for (let k = 0; k < 3; k++) {
          const a = b.rot + k * 2.09;
          if (Math.sin(a) < 0) continue;
          pRect(bx + Math.cos(a) * b.r * 0.6, by + (k - 1) * b.r * 0.35, 1, 1, '#c3d3ec');
        }
      }
    }
    for (const b of balls) {
      if (!b.on && b.state === 'rest' && ballTop(b)) drawSnowman(b, t);
    }
  }

  /* ---------- 雪地小兔：路过，留脚印 ---------- */
  const BUNNY_SIT = ['....W.W.', '....W.W.', '...WWWW.', '.WWWWWEW', 'WWWWWWWP', '.SWWWWS.', '..S..S..'];
  const BUNNY_EAR = ['........', '....WWW.', '...WWWW.', '.WWWWWEW', 'WWWWWWWP', '.SWWWWS.', '..S..S..'];
  const BUNNY_HOP = ['.....W.W', '....W.W.', '...WWWW.', '.WWWWWEW', 'WWWWWWWP', '.SWWWWW.', 'S.....S.'];
  const BCOL = { W: '#f2f6ff', S: '#b9c8e2', E: '#2b2136', P: '#ff9fb2' };
  const bunny = { on: false, x: 0, dir: 1, mode: 'pause', t: 0, hopDur: 0.42, hopFrom: 0, hopTo: 0, hopH: 0, pause: 0, jumpY: 0, jumpVy: 0, flee: false, ear: 0, cd: 10, visited: new Set() };
  const prints = [];

  function spawnBunny() {
    bunny.on = true;
    bunny.dir = Math.random() < 0.5 ? 1 : -1;
    bunny.x = bunny.dir > 0 ? -8 : pw + 8;
    bunny.mode = 'pause';
    bunny.pause = 0.2;
    bunny.flee = false;
    bunny.jumpY = 0; bunny.jumpVy = 0; bunny.hopH = 0;
    bunny.visited = new Set();
  }
  function addPrint(x) {
    prints.push({ x: Math.round(x), t: 0 });
    if (prints.length > 48) prints.shift();
  }
  function bunnyScreenY() {
    return groundY(bunny.x) - 6 - bunny.hopH + bunny.jumpY;
  }
  function hitBunny(pt) {
    if (!bunny.on) return false;
    const by = bunnyScreenY();
    return Math.abs(pt.x - bunny.x) <= 7 && pt.y >= by - 5 && pt.y <= by + 10;
  }
  function tapBunny() {
    if (bunny.jumpY < 0) return;
    bunny.jumpVy = -78;
    bunny.jumpY = -0.01;
    bunny.flee = true;
    if (bunny.mode !== 'hop') { bunny.mode = 'pause'; bunny.pause = 0.35; }
    hearts.push({ x: bunny.x, y: bunnyScreenY() - 4, vx: rand(-3, 3), vy: -14, life: 0, max: 1.5, col: '#ff8fa6' });
    Music.boing();
    unlock('bunny');
  }
  function updateBunny(dt) {
    if (!bunny.on) {
      if (stage === 'done') {
        bunny.cd -= dt;
        if (bunny.cd <= 0) spawnBunny();
      }
      return;
    }
    if (bunny.jumpY < 0) {
      bunny.jumpVy += 260 * dt;
      bunny.jumpY += bunny.jumpVy * dt;
      if (bunny.jumpY >= 0) { bunny.jumpY = 0; bunny.jumpVy = 0; addPrint(bunny.x); }
    }
    if (bunny.ear > 0) bunny.ear -= dt;
    if (bunny.mode === 'hop') {
      bunny.t += dt;
      const k = clamp01(bunny.t / bunny.hopDur);
      bunny.x = lerp(bunny.hopFrom, bunny.hopTo, k);
      bunny.hopH = Math.sin(k * Math.PI) * (bunny.flee ? 4 : 3);
      if (k >= 1) {
        bunny.hopH = 0;
        addPrint(bunny.x);
        bunny.mode = 'pause';
        bunny.pause = bunny.flee ? 0.04 : rand(0.08, 0.5);
        if (!bunny.flee) {
          const sm = balls.find((b) => b.complete && !b.on && Math.abs(b.x - bunny.x) < b.r + 9 && !bunny.visited.has(b));
          if (sm) {
            bunny.visited.add(sm);
            bunny.mode = 'sit';
            bunny.pause = 3;
            bunny.lookDir = Math.sign(sm.x - bunny.x) || bunny.dir;
            hearts.push({ x: bunny.x, y: bunnyScreenY() - 4, vx: 2, vy: -10, life: 0, max: 1.6, col: '#ffb3c1' });
          } else if (Math.random() < 0.14) {
            bunny.mode = 'sit';
            bunny.pause = rand(1.2, 2.6);
            bunny.lookDir = bunny.dir;
          }
        }
      }
    } else {
      bunny.pause -= dt;
      if (Math.random() < dt * 0.9) bunny.ear = 0.2;
      if (bunny.pause <= 0) {
        bunny.mode = 'hop';
        bunny.t = 0;
        bunny.hopFrom = bunny.x;
        bunny.hopTo = bunny.x + bunny.dir * (bunny.flee ? 10 : 6);
        bunny.hopDur = bunny.flee ? 0.28 : 0.42;
      }
    }
    if ((bunny.dir > 0 && bunny.x > pw + 10) || (bunny.dir < 0 && bunny.x < -10)) {
      bunny.on = false;
      bunny.cd = rand(16, 30);
    }
  }
  function drawBunny() {
    if (!bunny.on) return;
    let spr = BUNNY_SIT;
    if (bunny.mode === 'hop' && bunny.hopH > 0.8) spr = BUNNY_HOP;
    else if (bunny.jumpY < -1) spr = BUNNY_HOP;
    else if (bunny.ear > 0) spr = BUNNY_EAR;
    const face = bunny.mode === 'sit' ? (bunny.lookDir || bunny.dir) : bunny.dir;
    const bx = Math.round(bunny.x) - 4, by = Math.round(bunnyScreenY());
    for (let r = 0; r < spr.length; r++) {
      for (let c = 0; c < 8; c++) {
        const ch = spr[r][face > 0 ? c : 7 - c];
        if (ch !== '.') pRect(bx + c, by + r, 1, 1, BCOL[ch]);
      }
    }
  }
  function drawPrints() {
    for (const p of prints) {
      px.globalAlpha = (1 - p.t / 22) * 0.85;
      const y = Math.round(groundY(p.x));
      pRect(p.x - 2, y, 1, 1, '#93a9d0');
      pRect(p.x + 1, y, 1, 1, '#93a9d0');
    }
    px.globalAlpha = 1;
  }

  /* ---------- 摇一摇：雪花水晶球 ---------- */
  let globeT = 0, lastGlobe = -10, shakeAmp = 0;
  function snowGlobe() {
    if (T - lastGlobe < 3.5) return;
    lastGlobe = T;
    globeT = 3.4;
    shakeAmp = 1;
    Music.bells();
    for (let x = 0; x < pw; x += 2) {
      const lift = gAcc[x] || 0;
      gAcc[x] *= 0.25;
      if (x + 1 < gAcc.length) gAcc[x + 1] *= 0.25;
      const n = Math.min(3, 1 + Math.floor(lift));
      for (let k = 0; k < n && flakes.length < 460; k++) {
        tempFlake(x + rand(-1, 1), groundY(x) - 2, rand(-22, 22), -rand(32, 76), 40, Math.random() < 0.15);
      }
    }
    tree.ripples.push({ s0: 0, age: 0 });
    tree.giftHop = 1;
    for (const b of balls) { b.wob = 1; if (b.complete) b.hatHop = 1; }
    if (bunny.on && bunny.jumpY >= 0) { bunny.jumpVy = -60; bunny.jumpY = -0.01; }
  }
  const shk = { sign: 0, flips: [] };
  function detectShake(vx, now) {
    if (!(stage === 'build' || stage === 'done') || dragBall) return;
    if (Math.abs(vx) < 1.2) return;
    const sg = Math.sign(vx);
    if (sg !== shk.sign) {
      if (shk.sign !== 0) shk.flips.push(now);
      shk.sign = sg;
    }
    shk.flips = shk.flips.filter((f) => now - f < 1000);
    if (shk.flips.length >= 5) { shk.flips = []; snowGlobe(); }
  }
  let lastMotion = 0;
  window.addEventListener('devicemotion', (e) => {
    const a = e.acceleration;
    if (!a || a.x === null) return;
    if (Math.hypot(a.x || 0, a.y || 0, a.z || 0) > 16) {
      const now = performance.now();
      if (now - lastMotion < 600 && (stage === 'build' || stage === 'done')) snowGlobe();
      lastMotion = now;
    }
  });
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma === null) return;
    windBias = clamp(e.gamma / 40, -1, 1) * 16;
  });

  /* ---------- 终章：星星拼出名字 ---------- */
  const constel = { on: false, t: 0, pts: [] };
  function textPoints() {
    const cands = [];
    if (name && Array.from(name).length <= 8) cands.push(name);
    cands.push('MERRY XMAS', 'NOEL');
    const maxW = Math.floor(pw * 0.86);
    const fsMax = Math.min(32, Math.floor(ph * 0.21));
    const CH = 48;
    const c = document.createElement('canvas');
    c.width = pw; c.height = CH;
    const x = c.getContext('2d', { willReadFrequently: true });
    for (const text of cands) {
      for (let fs = fsMax; fs >= 11; fs--) {
        x.font = `900 ${fs}px "Microsoft YaHei","PingFang SC","Noto Sans SC","Hiragino Sans GB",sans-serif`;
        if (x.measureText(text).width > maxW) continue;
        x.clearRect(0, 0, pw, CH);
        x.fillStyle = '#fff';
        x.strokeStyle = '#fff';
        x.lineWidth = fs > 20 ? 1.2 : 0.6;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(text, pw / 2, CH / 2);
        x.strokeText(text, pw / 2, CH / 2);
        const img = x.getImageData(0, 0, pw, CH).data;
        const pts = [];
        for (let yy = 0; yy < CH; yy++) {
          for (let xx = 0; xx < pw; xx++) {
            if (img[(yy * pw + xx) * 4 + 3] > 110) pts.push([xx, yy - CH / 2]);
          }
        }
        if (pts.length > 12) return pts;
      }
    }
    return [];
  }
  function finale() {
    if (stage !== 'done') { pendingFinale = true; return; }
    pendingFinale = false;
    const pts = textPoints();
    const cy = Math.round(ph * (wide ? 0.21 : 0.22));
    constel.pts = pts.map(([x, y]) => {
      const s = stars.length ? stars[Math.floor(Math.random() * stars.length)] : { x: rand(0, pw), y: rand(0, ph * 0.5) };
      return { fx: s.x + rand(-6, 6), fy: s.y + rand(-6, 6), tx: x, ty: cy + y, delay: rand(0, 1.1), ph: rand(0, TAU), gold: Math.random() < 0.55 };
    });
    constel.t = 0;
    constel.on = true;
    card.classList.add('dim');
    Music.finale();
    later(launchFireworkShow, 2600);
  }
  function updateConstel(dt) {
    if (!constel.on) return;
    constel.t += dt;
    if (constel.t >= 8.2) {
      for (const p of constel.pts) {
        if (flakes.length < 520) tempFlake(p.tx, p.ty, rand(-6, 6), rand(4, 12), 0, false);
      }
      constel.on = false;
      card.classList.remove('dim');
    }
  }
  function drawConstel(t) {
    if (!constel.on) return;
    for (const p of constel.pts) {
      const k = ease((constel.t - p.delay) / 1.6);
      if (k <= 0) continue;
      const x = lerp(p.fx, p.tx, k) + Math.sin(k * Math.PI) * 6 * Math.sin(p.ph);
      const y = lerp(p.fy, p.ty, k) - Math.sin(k * Math.PI) * 8;
      const tw = 0.78 + 0.22 * Math.sin(t * 5 + p.ph);
      px.globalAlpha = k < 1 ? 0.5 + 0.5 * k : tw;
      pRect(x, y, 1, 1, p.gold ? pal.a : '#ffffff');
      if (k >= 1 && Math.sin(t * 2.3 + p.ph * 7) > 0.985) S.drawPixelSparkle(px, x, y, 2, '#ffffff', 0.9);
    }
    px.globalAlpha = 1;
  }

  /* ---------- 世界更新 ---------- */
  function updateWorld(dt) {
    if (globeT > 0) {
      globeT -= dt;
      windTarget = Math.sin(globeT * 5.5) * 42 * clamp01(globeT / 1.2);
    }
    if (shakeAmp > 0) shakeAmp = Math.max(0, shakeAmp - dt * 2.2);
    wind += (windTarget - wind) * Math.min(1, dt * 1.8);
    windTarget *= Math.exp(-dt * 0.9);
    const w0 = wind + windBias;
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.ph += dt * (1.2 + f.d);
      f.vx += (w0 * (0.35 + f.d) - f.vx) * Math.min(1, dt * (f.g ? 0.6 : 2.2));
      if (f.g) {
        f.vy += f.g * dt;
        if (f.vy > 14) { f.vy = 14; f.g = 0; }
      }
      f.x += (f.vx + Math.sin(f.ph) * f.sw) * dt;
      f.y += f.vy * dt;
      if (f.x < -8) f.x += pw + 16; else if (f.x > pw + 8) f.x -= pw + 16;
      if (f.near) {
        if (f.vy > 0 && f.y >= groundY(f.x)) {
          addSnow(f.x);
          if (f.temp) flakes.splice(i, 1); else spawn(f, true);
        }
      } else if (f.y > ph + 4) spawn(f, true);
    }

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-dt * 2.4);
      s.vy = s.vy * Math.exp(-dt * 2.4) + 5 * dt;
      if (s.life >= s.max) sparkles.splice(i, 1);
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.x += (r.tx - r.x) * Math.min(1, dt * 4);
      r.y += r.vy * dt;
      if (Math.random() < dt * 32) {
        sparkles.push({ x: r.x, y: r.y + 1, vx: rand(-4, 4), vy: rand(4, 12), life: 0, max: 0.4, col: '#ffe29e' });
      }
      if (r.y <= r.ty) {
        explodeFirework(r.x, r.y, r.col);
        rockets.splice(i, 1);
      }
    }
    for (let i = fwParticles.length - 1; i >= 0; i--) {
      const p = fwParticles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-dt * 1.8);
      p.vy = p.vy * Math.exp(-dt * 1.8) + 14 * dt;
      if (p.life >= p.max) fwParticles.splice(i, 1);
    }

    if (holdCharge.active && (stage === 'build' || stage === 'done')) {
      holdCharge.t += dt;
      if (holdCharge.t >= 0.42) {
        holdCharge.active = false;
        skyDrag = null;
        launchFirework(holdCharge.x, holdCharge.y, false);
        unlock('firework');
      }
    }

    if (sleigh.on) {
      sleigh.t += dt;
      sleigh.x += sleigh.vx * dt;
      sleigh.y += Math.sin(sleigh.t * 3.2) * 3.5 * dt;
      if (Math.random() < dt * 22) {
        sparkles.push({ x: sleigh.x - 2, y: sleigh.y + 3, vx: rand(-8, -2), vy: rand(2, 8), life: 0, max: 0.9, col: '#ffe29e' });
      }
      if (sleigh.x > pw + 40) sleigh.on = false;
    }

    if (moonGlow > 0) moonGlow = Math.max(0, moonGlow - dt);
    if (cabinGlow > 0) cabinGlow = Math.max(0, cabinGlow - dt);

    const hp = getHousePos();
    if (Math.random() < dt * 1.5) {
      smokes.push({ x: hp.x + 7, y: hp.y - 5, vy: -4.2 - Math.random() * 1.8, vx: -1.4, life: 0, max: 3.4, heart: false });
    }
    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i];
      s.life += dt;
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(s.life * 2.4) * 1.1) * dt;
      if (s.life >= s.max) smokes.splice(i, 1);
    }

    // 流星与流星雨
    if (showerT > 0) {
      showerT -= dt;
      if (Math.random() < dt * 4.2) spawnMeteor();
    } else {
      meteorCd -= dt;
      if (meteorCd <= 0) { spawnMeteor(); meteorCd = rand(5, 10); }
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.life += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life > m.max || m.x < -14) meteors.splice(i, 1);
    }

    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.life += dt;
      h.x += (h.vx + Math.sin(h.life * 5) * 3) * dt;
      h.y += h.vy * dt;
      if (h.life >= h.max) hearts.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].t += dt;
      if (flashes[i].t > 0.9) flashes.splice(i, 1);
    }
    for (let i = glints.length - 1; i >= 0; i--) {
      glints[i].t += dt;
      if (glints[i].t > 0.8) glints.splice(i, 1);
    }
    for (let i = prints.length - 1; i >= 0; i--) {
      prints[i].t += dt;
      if (prints[i].t > 22) prints.splice(i, 1);
    }
    for (let i = tree.ripples.length - 1; i >= 0; i--) {
      tree.ripples[i].age += dt;
      if (tree.ripples[i].age > 1.3) tree.ripples.splice(i, 1);
    }

    updateBalls(dt);
    updateBunny(dt);
    updateConstel(dt);
    updateGlints(dt);
  }

  /* 可以碰的东西，偶尔自己闪一下（代替文字提示） */
  let glintCd = 4;
  function updateGlints(dt) {
    if (stage !== 'done') return;
    glintCd -= dt;
    if (glintCd > 0) return;
    glintCd = rand(3.5, 6.5);
    const c = [];
    const mp = getMoonPos();
    if (!found.has('sleigh')) c.push({ x: mp.x + 3, y: mp.y + 1 });
    const hp = getHousePos();
    if (!found.has('cabin')) c.push({ x: hp.x + 3, y: hp.y + 2 });
    for (const it of getGiftRects()) if (!it.g.opened) c.push({ x: it.x + Math.floor(it.w / 2), y: it.y - 1 });
    if (bunny.on && !found.has('bunny')) c.push({ x: bunny.x, y: bunnyScreenY() });
    if (!found.has('snowman')) {
      for (const b of balls) if (!ballTop(b)) c.push({ x: b.x - b.r * 0.4, y: b.y - b.r * 0.5 });
    }
    if (!found.has('snowman') && balls.length === 0) {
      const gx = Math.round(rand(visX0() + 8, visX1() - 8));
      if (Math.abs(gx - tree.cx) > tree.rb) c.push({ x: gx, y: groundY(gx) + 1 });
    }
    if (c.length === 0) { const sp = starPos(); c.push({ x: sp.x, y: sp.y }); }
    glints.push({ ...c[Math.floor(Math.random() * c.length)], t: 0 });
  }

  /* ---------- 绘制像素雪夜背景 ---------- */
  function drawMoon(t) {
    const mp = getMoonPos();
    const cx = mp.x + 3, cy = mp.y + 3;
    const g = moonGlow > 0 ? 1 + moonGlow * 0.6 : 1;
    // 圆形抖动光晕
    for (let dy = -9; dy <= 9; dy++) {
      for (let dx = -9; dx <= 9; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > 9 || d < 4.5) continue;
        if (((dx + dy) & 1) && d > 6.5) continue;
        px.globalAlpha = Math.min(0.5, (1 - d / 9) * 0.32 * g);
        pRect(cx + dx, cy + dy, 1, 1, '#ffeebc');
      }
    }
    px.globalAlpha = 1;
    // 圆月减去偏移的圆 → 弯月
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (dx * dx + dy * dy > 18) continue;
        if ((dx - 2) * (dx - 2) + (dy + 1) * (dy + 1) <= 12) continue;
        const edge = dx * dx + dy * dy > 11;
        pRect(cx + dx, cy + dy, 1, 1, edge ? '#ffe49c' : '#fff5d4');
      }
    }
    pRect(cx - 2, cy + 1, 1, 1, '#f1dca4');
  }

  function drawPixelBackdrop(t) {
    const bands = ['#070d1f', '#0b1532', '#102046', '#162b58', '#1e386b', '#27457a'];
    const bh = Math.ceil(ph / bands.length);
    for (let i = 0; i < bands.length; i++) {
      const y0 = i * bh;
      pRect(0, y0, pw, bh + 1, bands[i]);
      if (i > 0) {
        px.fillStyle = bands[i - 1];
        for (let x = 0; x < pw; x += 2) {
          px.fillRect(x, y0, 1, 1);
          px.fillRect(x + 1, y0 - 1, 1, 1);
        }
      }
    }

    // 像素极光：跟着音乐的起伏呼吸
    const lv = Music.level();
    const amp = 1 + lv * 0.9;
    for (let x = 0; x < pw; x++) {
      const nx = x / pw;
      const y0 = ph * 0.2 + (Math.sin(nx * 5.0 + t * 0.55) * 7 + Math.cos(nx * 2.5 - t * 0.3) * 4) * amp;
      const h1 = (9 + Math.sin(nx * 6.5 + t * 0.8) * 4) * (1 + lv * 0.5);
      pRect(x, y0, 1, h1, `${pal.auA}${(0.2 + lv * 0.12).toFixed(3)})`);
      pRect(x, y0 - 4, 1, 5, `${pal.auB}${(0.15 + lv * 0.1).toFixed(3)})`);
      pRect(x, y0 + 2, 1, 3, 'rgba(218,255,244,0.16)');
    }

    for (const s of stars) {
      const tw = 0.35 + 0.65 * Math.sin(t * s.sp + s.ph);
      px.globalAlpha = tw;
      pRect(s.x, s.y, 1, 1, s.col);
      if (s.big && tw > 0.68) S.drawPixelSparkle(px, s.x, s.y, 2, s.col, tw * 0.75);
    }
    for (const ws of wishStars) {
      const tw = 0.55 + 0.45 * Math.sin(t * 3.5 + ws.ph);
      S.drawPixelSparkle(px, ws.x, ws.y, 2, ws.col, tw);
    }
    px.globalAlpha = 1;

    drawMoon(t);

    if (sleigh.on) {
      const sx = Math.round(sleigh.x), sy = Math.round(sleigh.y);
      const bob = Math.sin(sleigh.t * 10) > 0 ? 0 : 1;
      pRect(sx, sy + 2, 9, 3, '#c83e46');
      pRect(sx - 1, sy + 1, 2, 2, '#c83e46');
      pRect(sx - 1, sy + 5, 11, 1, '#ffe082');
      pRect(sx + 1, sy, 3, 2, '#7d4d34');
      pRect(sx + 5, sy - 1, 2, 3, '#d94848');
      pRect(sx + 5, sy - 2, 2, 1, '#ffffff');
      pRect(sx + 9, sy + 2, 9, 1, 'rgba(255,228,162,0.7)');
      for (let d = 0; d < 2; d++) {
        const dx = sx + 14 + d * 9;
        const dy = sy + (d === 0 ? bob : 1 - bob);
        pRect(dx, dy + 1, 5, 3, '#a46c44');
        pRect(dx + 4, dy, 2, 2, '#b87d52');
        pRect(dx + 4, dy - 1, 1, 1, '#ffe6b8');
        pRect(dx, dy + 4, 1, 2, '#784c2e');
        pRect(dx + 3, dy + 4, 1, 2, '#784c2e');
        if (d === 1) pRect(dx + 6, dy + 1, 1, 1, '#ff4d5a');
      }
    }

    // 流星
    for (const m of meteors) {
      const sp = Math.hypot(m.vx, m.vy), ux = m.vx / sp, uy = m.vy / sp;
      const fade = clamp01(Math.min((m.max - m.life) / 0.25, m.life / 0.08));
      for (let k = 0; k < 11; k++) {
        px.globalAlpha = (1 - k / 11) * 0.95 * fade;
        pRect(m.x - ux * k * 1.4, m.y - uy * k * 1.4, k === 0 ? 2 : 1, 1, k < 2 ? '#ffffff' : k < 6 ? '#dff1ff' : '#9fcfff');
      }
    }
    px.globalAlpha = 1;

    for (let x = 0; x < pw; x++) {
      const m1 = Math.floor(16 + Math.sin(x * 0.045 + 0.5) * 8 + Math.sin(x * 0.11) * 3);
      pRect(x, groundY0 - m1, 1, m1 + 8, '#142446');
      const m2 = Math.floor(9 + Math.sin(x * 0.075 + 2.3) * 5 + Math.cos(x * 0.15) * 2);
      pRect(x, groundY0 - m2, 1, m2 + 8, '#1d325b');
    }

    for (const tr of pines) {
      const base = groundY0 + (tr.back ? -1 : 2);
      const col = tr.back ? '#10203a' : '#0b1930';
      const sCol = tr.back ? '#9cb6db' : '#cfe2fa';
      for (let row = 0; row < tr.h; row++) {
        const rw = Math.max(1, Math.floor((row / tr.h) * tr.w));
        pRect(tr.x - Math.floor(rw / 2), base - tr.h + row, rw, 1, col);
        if (row % 3 === 0 && row < tr.h - 2) {
          pRect(tr.x - Math.floor(rw / 2), base - tr.h + row, Math.max(1, Math.floor(rw * 0.55)), 1, sCol);
        }
      }
    }

    const hp = getHousePos();
    pRect(hp.x + 6, hp.y - 5, 2, 5, '#4b3332');
    for (const s of smokes) {
      px.globalAlpha = (1 - s.life / s.max) * (s.heart ? 0.95 : 0.65);
      if (s.heart) drawMiniHeart(s.x, s.y, '#ff90a6');
      else pRect(s.x, s.y, s.life > 1.6 ? 2 : 1, 1, '#dbe8ff');
    }
    px.globalAlpha = 1;
    pRect(hp.x, hp.y, 11, 8, '#4a312c');
    for (let r = 0; r < 5; r++) {
      pRect(hp.x - 2 + r, hp.y - r, 15 - r * 2, 1, r < 2 ? '#e4effe' : '#bfd6f5');
    }
    const fl = 0.85 + 0.15 * Math.sin(t * 7.2);
    const winCol = cabinGlow > 0 ? '#fff6bd' : (fl > 0.9 ? '#ffe594' : '#ffc15e');
    pRect(hp.x + 2, hp.y + 2, 3, 3, winCol);
    pRect(hp.x + 7, hp.y + 2, 2, 3, winCol);
    pRect(hp.x - 1, groundY0, 13, 2, cabinGlow > 0 ? 'rgba(255,224,132,0.55)' : 'rgba(255,204,112,0.3)');
  }

  /* ---------- 像素雪地 ---------- */
  function drawPixelGround() {
    for (let x = 0; x < pw; x++) {
      const y = Math.round(groundY(x));
      const dent = gDent[x] > 0.6;
      pRect(x, y, 1, 2, dent ? '#c4d5ee' : '#e2eefc');
      pRect(x, y + 2, 1, 4, '#b3c7e6');
      pRect(x, y + 6, 1, ph - y - 6, '#586d99');
    }
    if (treeProg > 0) {
      const r = Math.round(tree.rb * 1.45 * treeProg);
      px.save();
      px.globalAlpha = 0.24 * treeProg;
      for (let dx = -r; dx <= r; dx++) {
        const k = 1 - Math.abs(dx) / Math.max(1, r);
        pRect(tree.cx + dx, tree.base - 1, 1, Math.max(1, Math.round(k * 4)), pal.a);
      }
      px.restore();
    }
  }

  /* ---------- 覆雪像素圣诞树 + 可拆小礼物盒 ---------- */
  let treeProg = 0;
  function drawPixelTree(t) {
    if (treeProg <= 0) return;
    const lit = clamp01(treeProg);

    const glowR = Math.floor(tree.h * 0.56 * lit);
    const midY = tree.base - Math.floor(tree.h * 0.44);
    px.save();
    px.globalAlpha = 0.12 * lit;
    px.fillStyle = pal.a;
    for (let dy = -glowR; dy <= glowR; dy += 2) {
      const span = Math.floor(Math.sqrt(Math.max(0, glowR * glowR - dy * dy)));
      px.fillRect(tree.cx - span, midY + dy, span * 2, 1);
    }
    px.restore();

    const trunkW = Math.max(5, Math.floor(tree.rb * 0.24));
    const trunkH = Math.max(6, Math.floor(tree.h * 0.11));
    pRect(tree.cx - Math.floor(trunkW / 2), tree.base - trunkH, trunkW, trunkH + 1, '#4f3126');
    pRect(tree.cx - Math.floor(trunkW / 2), tree.base - trunkH, 2, trunkH + 1, '#6b4435');

    const tiers = 5;
    const crownBase = tree.base - trunkH + 2;
    const crownH = tree.h - trunkH + 2;
    for (let ti = 0; ti < tiers; ti++) {
      const t0 = ti / tiers, t1 = (ti + 1.22) / tiers;
      const yBot = crownBase - Math.floor(t0 * crownH * 0.88);
      const yTop = Math.max(tree.top, crownBase - Math.floor(Math.min(1, t1) * crownH));
      const maxHalf = Math.max(2, Math.floor(tree.rb * (1 - t0 * 0.78)));

      for (let y = yBot; y >= yTop; y--) {
        const sFromBottom = (tree.base - y) / Math.max(1, tree.h);
        if (sFromBottom > lit) continue;
        const u = (yBot - y) / Math.max(1, yBot - yTop);
        const hw = Math.max(1, Math.round(maxHalf * (1 - u * 0.82)));
        const ripBoost = rippleBoost(sFromBottom);

        pRect(tree.cx - hw, y, hw * 2 + 1, 1, ripBoost > 0.35 ? '#2d6d68' : '#102e38');
        if (hw > 2) pRect(tree.cx - hw + 1, y, Math.max(1, Math.floor(hw * 1.45)), 1, ripBoost > 0.35 ? '#438c7f' : '#19484d');
        if (hw > 4) pRect(tree.cx - hw + 2, y, Math.max(1, Math.floor(hw * 0.7)), 1, '#26635c');
        if (y === yBot || y === yBot - 1) {
          for (let sx = -hw; sx <= hw; sx++) {
            if (((sx + ti * 3) & 3) !== 1) pRect(tree.cx + sx, y, 1, 1, y === yBot - 1 ? '#dceaff' : '#9eb8de');
          }
        } else if (u < 0.28) {
          pRect(tree.cx - hw, y, 1, 1, '#cde2fc');
          pRect(tree.cx + hw, y, 1, 1, '#a9c3e6');
        }
      }
    }

    for (const l of tree.lights) {
      if (l.s > lit) continue;
      const a = l.th + tree.rot;
      const ca = Math.cos(a), sa = Math.sin(a);
      if (sa < -0.15) continue;
      const r = tree.rb * (1 - l.s * 0.94);
      const x = Math.round(tree.cx + r * ca);
      const y = Math.round(tree.base - trunkH * 0.5 - l.s * (tree.h - trunkH * 0.5) + r * sa * 0.14);
      const ripBoost = rippleBoost(l.s);
      const tw = 0.55 + 0.45 * Math.sin(t * l.sp + l.ph);
      const col = l.strand === 0 ? pal.a : pal.b;
      px.globalAlpha = clamp01(0.4 + 0.6 * tw + ripBoost * 0.5);
      pRect(x, y, 1, 1, ripBoost > 0.35 ? '#ffffff' : col);
      if (tw > 0.82 || ripBoost > 0.4) S.drawPixelSparkle(px, x, y, ripBoost > 0.4 ? 2 : 1, col, 0.75);
    }
    px.globalAlpha = 1;

    for (const o of tree.ornaments) {
      if (o.s > lit) continue;
      const a = o.th + tree.rot * 0.7;
      const ca = Math.cos(a), sa = Math.sin(a);
      if (sa < 0) continue;
      const r = tree.rb * (1 - o.s * 0.92) * 0.88;
      const x = Math.round(tree.cx + r * ca);
      const y = Math.round(tree.base - trunkH * 0.6 - o.s * (tree.h - trunkH * 0.6));
      const tw = 0.65 + 0.35 * Math.sin(t * o.sp + o.ph);
      pRect(x, y, 2, 2, pal.orn[o.colIdx % pal.orn.length]);
      if (tw > 0.72) pRect(x, y, 1, 1, '#ffffff');
    }

    if (lit > 0.25) {
      const hop = tree.giftHop > 0 ? Math.round(Math.sin(tree.giftHop * Math.PI) * 2.5) : 0;
      for (const item of getGiftRects()) {
        const g = item.g;
        const gy = item.y - (g.id % 2 === 0 ? hop : Math.floor(hop * 0.6));
        pRect(item.x, gy + (g.opened ? 1 : 0), item.w, item.h - (g.opened ? 1 : 0), g.box);
        pRect(item.x + Math.floor(item.w / 2), gy + (g.opened ? 1 : 0), 1, item.h - (g.opened ? 1 : 0), g.rib);
        if (!g.opened) {
          pRect(item.x, gy + Math.floor(item.h / 2), item.w, 1, g.rib);
          pRect(item.x + Math.floor(item.w / 2) - 1, gy - 1, 1, 1, g.rib);
          pRect(item.x + Math.floor(item.w / 2) + 1, gy - 1, 1, 1, g.rib);
        } else {
          pRect(item.x - 2, gy - 1, item.w, 1, g.box);
          pRect(item.x + Math.floor(item.w / 2) - 1, gy - 1, 1, 1, g.rib);
          if (Math.sin(t * 4 + g.id) > 0.2) pRect(item.x + Math.floor(item.w / 2), gy - 1, 1, 1, '#fff6c4');
        }
      }
    }
  }

  /* ---------- 主角雪花、雪花层、烟花与长按蓄力圈 ---------- */
  const hero = { on: false, x: 0, y: 0, R: 0, p: 0, rot: 0, dot: 0, spin: 0 };
  const heroCenter = () => ({ x: pw / 2, y: wide ? ph * 0.45 : ph * 0.43, R: Math.min(pw, ph) * (wide ? 0.31 : 0.34) });
  const starPos = () => ({ x: tree.cx, y: tree.top - 4, R: Math.max(9, Math.floor(tree.h * 0.14)) });

  function drawPixelHero(t) {
    if (!hero.on) return;
    if (hero.dot > 0.05) {
      S.drawPixelSparkle(px, hero.x, hero.y, 4, '#ffffff', hero.dot);
      pRect(hero.x - 1, hero.y - 1, 2, 2, '#ffffff');
    }
    if (hero.R > 2 && hero.p > 0) {
      S.drawPixelCrystal(px, crystal, hero.x, hero.y, hero.R, hero.p, { rot: hero.rot, halo: true, spark: stage === 'grow', time: t });
    }
  }

  function drawPixelFlakes(nearLayer) {
    for (const f of flakes) {
      if (f.near !== nearLayer) continue;
      px.globalAlpha = f.alpha;
      if (f.sprite) px.drawImage(f.sprite, Math.round(f.x - f.sprite.width / 2), Math.round(f.y - f.sprite.height / 2));
      else pRect(f.x, f.y, f.near ? 2 : 1, f.near ? 2 : 1, '#eef5ff');
    }
    px.globalAlpha = 1;
  }

  function drawEffects(t) {
    drawConstel(t);
    for (const s of sparkles) {
      const a = Math.sin((s.life / s.max) * Math.PI);
      S.drawPixelSparkle(px, s.x, s.y, 1, s.col, a);
    }
    for (const r of rockets) {
      pRect(r.x, r.y, 1, 3, '#fff5cc');
      pRect(r.x, r.y - 1, 1, 1, r.col);
    }
    for (const p of fwParticles) {
      const a = Math.sin((p.life / p.max) * Math.PI);
      px.globalAlpha = a;
      pRect(p.x, p.y, p.life < 0.4 ? 2 : 1, p.life < 0.4 ? 2 : 1, p.col);
    }
    px.globalAlpha = 1;

    if (holdCharge.active && holdCharge.t > 0.08) {
      const k = clamp01(holdCharge.t / 0.42);
      const rad = Math.max(2, Math.round((1 - k) * 9 + 2));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + k * 2.5;
        pRect(holdCharge.x + Math.cos(a) * rad, holdCharge.y + Math.sin(a) * rad, 1, 1, '#ffe49e');
      }
    }
  }

  function drawTopEffects() {
    for (const h of hearts) {
      px.globalAlpha = Math.sin(clamp01(h.life / h.max) * Math.PI);
      drawMiniHeart(h.x, h.y, h.col);
    }
    px.globalAlpha = 1;
    for (const f of flashes) {
      const k = f.t / 0.9;
      S.drawPixelSparkle(px, f.x, f.y, Math.round(2 + k * 6), '#fff6c4', 1 - k);
    }
    for (const g of glints) {
      S.drawPixelSparkle(px, g.x, g.y, 2, '#ffffff', Math.sin((g.t / 0.8) * Math.PI));
    }
  }

  /* ---------- 状态机 ---------- */
  let stage = pixelIntro ? 'window' : 'fall';
  let st = 0, cardShown = false, typer = null;
  let timers = [];
  let fallFrom = { x: 0, y: 0 };
  const go = (s) => { stage = s; st = 0; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function openWindow(clientX) {
    if (stage !== 'window') return;
    intro.classList.remove('show');
    Music.start();
    Music.switchToNight();
    Music.chime(660, 0.22);
    btnMusic.classList.add('show');
    const pt = clientX !== undefined ? screenToPixel(clientX, 0) : { x: pw / 2 };
    if (pixelIntro) {
      pixelIntro.startZoom();
      fallFrom = { x: lerp(pw / 2, pt.x, 0.35), y: -6 };
      go('zoom');
    } else {
      fallFrom = { x: pw / 2, y: -6 };
      hero.on = true;
      go('fall');
    }
  }

  function update(dt, t) {
    st += dt;
    if (pixelIntro && pixelIntro.isActive()) pixelIntro.update(dt, t);

    if (hero.spin > 0) hero.spin = Math.max(0, hero.spin - dt * 0.9);
    hero.rot += dt * (stage === 'grow' || stage === 'hold' ? 0.08 : 0.25) + dt * hero.spin * 7;
    tree.rot += dt * 0.42;
    if (tree.giftHop > 0) tree.giftHop = Math.max(0, tree.giftHop - dt * 2.2);

    const c = heroCenter(), sp = starPos();
    switch (stage) {
      case 'window': break;
      case 'zoom':
        if (!pixelIntro || !pixelIntro.isActive()) { hero.on = true; go('fall'); }
        break;
      case 'fall': {
        const k = ease(st / 1.9);
        hero.x = lerp(fallFrom.x, c.x, k) + Math.sin(st * 2.4) * 7 * (1 - k);
        hero.y = lerp(fallFrom.y, c.y, k);
        hero.dot = 1; hero.p = 0; hero.R = c.R;
        if (Math.random() < dt * 14) {
          sparkles.push({ x: hero.x + rand(-2, 2), y: hero.y + rand(-2, 2), vx: rand(-6, 6), vy: rand(-4, 6), life: 0, max: 0.65, col: '#ffffff' });
        }
        if (st >= 1.9) { Music.chime(880, 0.2); go('grow'); }
        break;
      }
      case 'grow': {
        hero.x = c.x; hero.y = c.y; hero.R = c.R;
        const k = clamp01(st / 4.2);
        hero.p = k * k * (3 - 2 * k);
        hero.dot = 1 - clamp01(st / 1.1);
        if (k < 0.85 && Math.random() < dt * 18) {
          const a = rand(0, TAU), dist = c.R * rand(0.95, 1.35);
          sparkles.push({ x: c.x + Math.cos(a) * dist, y: c.y + Math.sin(a) * dist, vx: -Math.cos(a) * dist * 0.9, vy: -Math.sin(a) * dist * 0.9, life: 0, max: 0.7, col: '#d6f2ff' });
        }
        if (st > 1.7 && !caption.classList.contains('show')) caption.classList.add('show');
        if (st >= 4.2) go('hold');
        break;
      }
      case 'hold':
        hero.x = c.x; hero.y = c.y; hero.R = c.R; hero.p = 1;
        if (st >= 3.0) go('fly');
        break;
      case 'fly': {
        if (caption.classList.contains('show')) caption.classList.remove('show');
        const k = ease(st / 2.0);
        hero.x = lerp(c.x, sp.x, k);
        hero.y = lerp(c.y, sp.y, k) - Math.sin(k * Math.PI) * ph * 0.08;
        hero.R = lerp(c.R, sp.R, k);
        hero.p = 1;
        if (Math.random() < dt * 28) {
          sparkles.push({ x: hero.x + rand(-2, 2), y: hero.y + rand(-2, 2), vx: rand(-8, 8), vy: rand(-6, 10), life: 0, max: 0.8, col: Math.random() < 0.5 ? pal.a : '#ffffff' });
        }
        if (st >= 2.0) { Music.harpRipple(); go('build'); }
        break;
      }
      case 'build':
      case 'done':
        hero.x = sp.x; hero.y = sp.y; hero.R = sp.R; hero.p = 1;
        if (stage === 'build') {
          treeProg = clamp01(st / 3.4);
          if (st > 1.2) seedBalls();
          if (st > 2.2 && !cardShown) showCard();
          if (st >= 3.4) {
            go('done');
            if (found.size) starsEl.classList.add('show');
            else later(() => starsEl.classList.add('show'), 6000);
            if (pendingFinale) later(finale, 1500);
          }
        }
        break;
    }
  }

  function showCard() {
    cardShown = true;
    card.classList.add('show');
    const chars = Array.from(msg);
    later(() => typeMsg(chars), 1100);
    later(() => actions.classList.add('show'), 1100 + chars.length * 76 + 500);
  }
  function typeMsg(chars) {
    msgEl.textContent = '';
    const caret = document.createElement('span');
    caret.className = 'caret';
    msgEl.appendChild(caret);
    let i = 0;
    typer = setInterval(() => {
      if (i >= chars.length) { clearInterval(typer); later(() => caret.remove(), 2200); return; }
      const ch = chars[i++];
      msgEl.insertBefore(ch === '\n' ? document.createElement('br') : document.createTextNode(ch), caret);
    }, 76);
  }

  function reset() {
    clearInterval(typer);
    timers.forEach(clearTimeout);
    timers = [];
    card.classList.remove('show', 'dim');
    actions.classList.remove('show');
    caption.classList.remove('show');
    msgEl.textContent = '';
    treeProg = 0; tree.ripples = []; tree.giftHop = 0;
    hero.on = false; hero.p = 0; hero.dot = 0;
    cardShown = false;
    constel.on = false;
    bunny.on = false; bunny.cd = 10;
    showerT = 0;
    if (dragBall) releaseBall();
    gAcc.fill(0);
    gDent.fill(0);
    if (pixelIntro) {
      pixelIntro.reset();
      go('window');
      Music.switchToPixel();
    } else go('fall');
    later(() => { if (stage === 'window') intro.classList.add('show'); }, 600);
  }

  /* ---------- 交互：不写说明，碰到什么就是什么 ---------- */
  let lastPX = null, lastPT = 0, isDown = false, downPos = null, downProp = null, lastFrostSfx = 0;
  let skyDrag = null, lastPetT = 0;
  const INDOOR = ['cat', 'mug', 'lights', 'sock', 'lamp'];

  intro.addEventListener('pointerdown', (e) => {
    if (stage === 'window') {
      e.stopPropagation();
      openWindow(W / 2);
    }
  });

  function pokeProp(hit) {
    pixelIntro.interactProp(hit);
    if (hit === 'cat') { Music.meow(); unlock('cat'); lastPetT = performance.now(); }
    else if (hit === 'mug') Music.chime(520, 0.16);
    else if (hit === 'lights') Music.harpRipple();
    else if (hit === 'sock') Music.chime(980, 0.18);
    else if (hit === 'lamp') Music.click();
  }

  function nightDown(pt) {
    // 0. 流星（最难，优先判）
    for (let i = meteors.length - 1; i >= 0; i--) {
      if (hitMeteor(meteors[i], pt)) { catchMeteor(i); return; }
    }
    // 1. 树下礼盒
    for (const item of getGiftRects()) {
      if (treeProg > 0.25 && pt.x >= item.x - 3 && pt.x <= item.x + item.w + 3 && pt.y >= item.y - 3 && pt.y <= item.y + item.h + 3) {
        const wasOpened = item.g.opened;
        item.g.opened = true;
        tree.giftHop = 1;
        Music.giftOpen();
        burstPixel(item.x + item.w / 2, item.y, 14);
        showNote(GIFT_NOTES[item.g.id]);
        unlock('gift');
        if (!wasOpened && tree.gifts.every((g) => g.opened)) {
          later(() => launchFirework(tree.cx, Math.max(22, tree.top - 12), false), 450);
        }
        return;
      }
    }
    // 2. 树顶那片雪花 → 换光色
    const sp = starPos();
    if (treeProg >= 1 && Math.hypot(pt.x - sp.x, pt.y - sp.y) <= sp.R * 0.75 + 3) { cyclePalette(); return; }
    // 6. 雪球 / 雪人
    const b = hitBall(pt);
    if (b) { grabBall(b); return; }
    // 3. 弯月 → 雪橇
    const mp = getMoonPos();
    if (Math.hypot(pt.x - (mp.x + 3), pt.y - (mp.y + 3)) <= 10) { summonSleigh(); return; }
    // 4. 小木屋 → 爱心烟
    const hp = getHousePos();
    if (pt.x >= hp.x - 4 && pt.x <= hp.x + 15 && pt.y >= hp.y - 6 && pt.y <= hp.y + 11) {
      cabinGlow = 2.6;
      Music.chime(740, 0.16);
      for (let i = 0; i < 3; i++) {
        later(() => smokes.push({ x: hp.x + 7, y: hp.y - 5, vy: -5.5, vx: rand(-2, 1), life: 0, max: 2.8, heart: true }), i * 260);
      }
      unlock('cabin');
      return;
    }
    // 5. 小兔
    if (hitBunny(pt)) { tapBunny(); return; }
    // 7. 树身 → 琴
    const crownBottom = tree.base - Math.max(6, Math.floor(tree.h * 0.11)) + 3;
    const inTreeY = pt.y >= tree.top - 4 && (pt.y <= crownBottom || (pt.y <= tree.base && Math.abs(pt.x - tree.cx) <= 3));
    const s = clamp01((tree.base - pt.y) / Math.max(1, tree.h));
    if (treeProg > 0.3 && inTreeY && Math.abs(pt.x - tree.cx) <= tree.rb * (1 - s * 0.78) + 3) { playTree(pt); return; }
    // 8. 雪地 → 滚雪球
    if (pt.y >= groundY(pt.x) - 6) { newBall(pt.x); return; }
    // 9. 夜空：短按撒雪，长按放烟花，拖动画星尘
    holdCharge.active = true;
    holdCharge.x = pt.x;
    holdCharge.y = pt.y;
    holdCharge.t = 0;
    skyDrag = { x: pt.x, y: pt.y, acc: 0, moved: false };
  }

  function drawTrail(pt) {
    const dx = pt.x - skyDrag.x, dy = pt.y - skyDrag.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.8) return;
    const n = Math.ceil(d / 1.4);
    for (let i = 1; i <= n && sparkles.length < 700; i++) {
      const k = i / n;
      sparkles.push({
        x: skyDrag.x + dx * k + rand(-0.6, 0.6), y: skyDrag.y + dy * k + rand(-0.6, 0.6),
        vx: rand(-3, 3), vy: rand(-2, 3), life: 0, max: rand(1.0, 1.7),
        col: [pal.a, pal.b, '#ffffff'][(i + Math.floor(skyDrag.acc)) % 3],
      });
    }
    skyDrag.acc += d;
    if (skyDrag.acc > 14) {
      skyDrag.acc = 0;
      const k = 1 - clamp01(pt.y / (groundY0 || ph));
      Music.pluck(PENTA[Math.min(PENTA.length - 1, Math.floor(k * PENTA.length))], 0.07);
    }
    skyDrag.x = pt.x; skyDrag.y = pt.y;
  }

  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, #shot, #stars')) return;
    isDown = true;
    downPos = { x: e.clientX, y: e.clientY };
    downProp = null;
    skyDrag = null;

    if (stage === 'window') {
      Music.start();
      btnMusic.classList.add('show');
      if (pixelIntro) {
        pixelIntro.poke();
        pixelIntro.setPointer(e.clientX, e.clientY);
        const hit = pixelIntro.hitTestProp(e.clientX, e.clientY);
        downProp = hit;
        if (hit && INDOOR.includes(hit)) { pokeProp(hit); return; }
        const res = pixelIntro.wipe(e.clientX, e.clientY);
        if (res.wiped && res.progress >= 0.28) openWindow(e.clientX);
      }
      return;
    }
    if (stage === 'hold') { go('fly'); return; }
    if (stage !== 'build' && stage !== 'done') return;
    nightDown(screenToPixel(e.clientX, e.clientY));
  });

  window.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (lastPX !== null) {
      const dtm = Math.max(8, now - lastPT);
      const vx = (e.clientX - lastPX) / dtm;
      windTarget = clamp(windTarget + vx * 20.8, -34, 34);
      detectShake(vx, now);
    }
    lastPX = e.clientX; lastPT = now;

    if (stage === 'window') {
      if (!pixelIntro) return;
      pixelIntro.setPointer(e.clientX, e.clientY);
      if (!isDown) return;
      pixelIntro.poke();
      if (downProp === 'cat') {
        if (pixelIntro.hitTestProp(e.clientX, e.clientY) === 'cat' && now - lastPetT > 380) {
          lastPetT = now;
          pixelIntro.interactProp('cat');
          Music.purr();
        }
        return;
      }
      if (INDOOR.includes(downProp)) return;
      const res = pixelIntro.wipe(e.clientX, e.clientY);
      if (res.wiped) {
        if (now - lastFrostSfx > 140) {
          lastFrostSfx = now;
          Music.chime(rand(920, 1480), 0.07);
        }
        if (res.progress >= 0.28) {
          isDown = false;
          openWindow(e.clientX);
        }
      }
      return;
    }

    if (!isDown) return;
    const pt = screenToPixel(e.clientX, e.clientY);
    if (dragBall) { moveBall(pt); return; }
    if (holdCharge.active && downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 16) holdCharge.active = false;
    if (skyDrag && !holdCharge.active) { skyDrag.moved = true; drawTrail(pt); }
  });

  function pointerEnd(e, cancelled) {
    if (!isDown) return;
    isDown = false;
    if (stage === 'window' && downPos) {
      if (cancelled || INDOOR.includes(downProp)) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist < 14 && downProp === 'window') openWindow(e.clientX);
      return;
    }
    if (dragBall) { releaseBall(); return; }
    if (holdCharge.active) {
      holdCharge.active = false;
      if (!cancelled) {
        const pt = screenToPixel(e.clientX, e.clientY);
        Music.chime(rand(780, 1280), 0.12);
        burstPixel(pt.x, pt.y, 12);
      }
    }
    skyDrag = null;
  }
  window.addEventListener('pointerup', (e) => pointerEnd(e, false));
  window.addEventListener('pointercancel', (e) => pointerEnd(e, true));

  btnMusic.addEventListener('click', () => {
    const on = Music.toggle();
    btnMusic.classList.toggle('off', !on);
    btnMusic.setAttribute('aria-label', on ? '关闭音乐' : '打开音乐');
  });
  $('btnAgain').addEventListener('click', reset);
  $('btnSave').addEventListener('click', () => {
    const url = snapshot();
    $('shotImg').src = url;
    const dl = $('shotDl');
    dl.href = url;
    dl.download = `pixel-christmas-${serial.replace('·', '')}.png`;
    $('shot').hidden = false;
  });
  $('shotClose').addEventListener('click', () => { $('shot').hidden = true; });
  $('shot').addEventListener('click', (e) => { if (e.target === $('shot')) $('shot').hidden = true; });

  /* ---------- 16-bit 像素圣诞明信片（1080×1440） ---------- */
  function wrapLines(c2, text, maxW, maxLines) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const ch of Array.from(para)) {
        if (c2.measureText(line + ch).width > maxW && line) {
          out.push(line); line = ch;
          if (out.length >= maxLines) return out;
        } else line += ch;
      }
      if (line) out.push(line);
      if (out.length >= maxLines) return out.slice(0, maxLines);
    }
    return out;
  }

  function snapshot() {
    const sw = 180, sh = 240;
    const sc = document.createElement('canvas');
    sc.width = sw; sc.height = sh;
    const sx = sc.getContext('2d');
    const sr = (x, y, w, h, col) => { sx.fillStyle = col; sx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const circ = (cx, cy, r, col) => {
      for (let dy = -r; dy <= r; dy++) {
        const s = Math.floor(Math.sqrt(r * r - dy * dy));
        sr(cx - s, cy + dy, s * 2 + 1, 1, col);
      }
    };

    const bands = ['#070d1f', '#0b1532', '#102046', '#162b58', '#1d3464', '#0c152e'];
    const bh = Math.ceil(sh / bands.length);
    for (let i = 0; i < bands.length; i++) sr(0, i * bh, sw, bh + 1, bands[i]);

    for (let x = 0; x < sw; x++) {
      const nx = x / sw;
      const y0 = 36 + Math.sin(nx * 5.2 + 0.8) * 8;
      sr(x, y0, 1, 14, `${pal.auA}0.24)`);
      sr(x, y0 - 5, 1, 6, `${pal.auB}0.18)`);
    }

    const r2 = S.rng(seed);
    for (let i = 0; i < 65; i++) {
      sr(Math.floor(r2() * sw), Math.floor(r2() * (sh * 0.62)), 1, 1, r2() < 0.25 ? '#ffe7b3' : '#e6f2ff');
    }

    for (let x = 0; x < sw; x++) {
      const m = Math.floor(8 + Math.sin(x * 0.08 + 1.2) * 4);
      sr(x, sh - 22 - m, 1, m + 22, '#132242');
    }
    sr(0, sh - 16, sw, 2, '#d9e8fc');
    sr(0, sh - 14, sw, 14, '#5a6f9c');

    // 堆过雪人的话，明信片角落也站一个
    if (balls.some((b) => b.complete)) {
      const x0 = 24, gy = sh - 16;
      circ(x0, gy - 5, 6, '#e6effc');
      circ(x0, gy - 15, 4, '#e6effc');
      circ(x0, gy - 22, 3, '#e6effc');
      sr(x0 - 3, gy - 20, 7, 1, pal.b);
      sr(x0 - 1, gy - 23, 1, 1, '#24202e');
      sr(x0 + 1, gy - 23, 1, 1, '#24202e');
      sr(x0 + 1, gy - 22, 3, 1, '#ff8a3d');
      sr(x0 - 4, gy - 26, 9, 1, '#1d1b29');
      sr(x0 - 2, gy - 29, 5, 3, '#2a2840');
      sr(x0 - 9, gy - 17, 5, 1, '#6b4435');
      sr(x0 + 5, gy - 17, 5, 1, '#6b4435');
    }

    S.drawPixelCrystal(sx, crystal, sw / 2, 84, 50, 1, { halo: true, time: 1.4 });

    sr(6, 6, sw - 12, 1, 'rgba(244,198,116,0.55)');
    sr(6, sh - 7, sw - 12, 1, 'rgba(244,198,116,0.55)');
    sr(6, 6, 1, sh - 12, 'rgba(244,198,116,0.55)');
    sr(sw - 7, 6, 1, sh - 12, 'rgba(244,198,116,0.55)');
    sr(9, 9, sw - 18, 1, 'rgba(244,198,116,0.24)');
    sr(9, sh - 10, sw - 18, 1, 'rgba(244,198,116,0.24)');
    sr(9, 9, 1, sh - 18, 'rgba(244,198,116,0.24)');
    sr(sw - 10, 9, 1, sh - 18, 'rgba(244,198,116,0.24)');
    for (const [cx0, cy0] of [[12, 12], [sw - 13, 12], [12, sh - 13], [sw - 13, sh - 13]]) {
      S.drawPixelSparkle(sx, cx0, cy0, 2, '#ffe3a8', 0.9);
    }

    const w = 1080, h = 1440;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(sc, 0, 0, w, h);

    x.fillStyle = 'rgba(7, 13, 30, 0.62)';
    x.fillRect(108, 860, w - 216, 444);
    x.strokeStyle = 'rgba(244, 198, 116, 0.35)';
    x.lineWidth = 3;
    x.strokeRect(108, 860, w - 216, 444);

    x.save();
    x.translate(w - 156, 156);
    x.rotate(-0.12);
    x.strokeStyle = 'rgba(255, 224, 162, 0.55)';
    x.lineWidth = 3;
    x.strokeRect(-54, -40, 108, 80);
    x.fillStyle = 'rgba(255, 232, 178, 0.85)';
    x.textAlign = 'center';
    x.font = 'bold 22px ui-monospace, Consolas, monospace';
    x.fillText('DEC 25', 0, -4);
    x.font = '18px ui-monospace, Consolas, monospace';
    x.fillText('2026', 0, 22);
    x.restore();

    const mono = 'ui-monospace, Consolas, "Courier New", monospace';
    const serif = '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong",serif';
    x.textAlign = 'center';
    x.fillStyle = '#ffe2a2';
    x.font = `bold 54px ${mono}`;
    x.fillText('MERRY CHRISTMAS', w / 2, 938);

    x.fillStyle = '#eef4ff';
    x.font = `38px ${serif}`;
    x.fillText(`致 ${who}`, w / 2, 1006);

    x.fillStyle = 'rgba(235, 242, 255, 0.9)';
    x.font = `29px ${serif}`;
    const lines = wrapLines(x, msg, 760, 4);
    lines.forEach((ln, i) => x.fillText(ln, w / 2, 1068 + i * 48));

    if (from) {
      x.fillStyle = '#ffe3ae';
      x.font = `27px ${serif}`;
      x.fillText(`—— ${from}`, w / 2, 1068 + lines.length * 48 + 18);
    }

    // 今晚点亮了几颗星
    SECRETS.forEach((_, i) => {
      const cx0 = w / 2 + (i - (SECRETS.length - 1) / 2) * 40, cy0 = 1336;
      x.fillStyle = i < found.size ? '#ffe29e' : 'rgba(255, 226, 158, 0.2)';
      x.fillRect(cx0 - 3, cy0 - 9, 6, 18);
      x.fillRect(cx0 - 9, cy0 - 3, 18, 6);
    });

    x.fillStyle = 'rgba(255, 226, 162, 0.8)';
    x.font = `22px ${mono}`;
    x.fillText(`No.${serial}  ·  ${pal.name}  ·  16-BIT WINTER`, w / 2, 1384);

    return c.toDataURL('image/png');
  }

  /* ---------- 16-bit 温暖芯片八音盒 + 音效 ---------- */
  const Music = (() => {
    let ac = null, master = null, bus = null, on = true, started = false;
    let analyser = null, aData = null, lvl = 0, noiseBuf = null;
    let mode = pixelIntro ? 'pixel' : 'night';
    let idx = 0, loopStart = 0, pxIdx = 0, pxNext = 0;

    const VOL = 0.34, EIGHTH = 0.34, LOOP = 150;
    const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const midi = (s) => { const m = /^([A-G])(\d)$/.exec(s); return 12 * (+m[2] + 1) + NOTE[m[1]]; };
    const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

    const PX_NOTES = ['C5', 'E5', 'G5', 'B5', 'G5', 'E5', 'A4', 'C5', 'E5', 'G5', 'E5', 'C5', 'F4', 'A4', 'C5', 'E5', 'G4', 'B4', 'D5', 'G5'].map(midi);
    const MEL = ('G4:3 A4:1 G4:2 E4:6 G4:3 A4:1 G4:2 E4:6 D5:4 D5:2 B4:6 C5:4 C5:2 G4:6 ' +
      'A4:4 A4:2 C5:3 B4:1 A4:2 G4:3 A4:1 G4:2 E4:6 A4:4 A4:2 C5:3 B4:1 A4:2 G4:3 A4:1 G4:2 E4:6 ' +
      'D5:4 D5:2 F5:3 D5:1 B4:2 C5:6 E5:6 C5:3 G4:1 E4:2 G4:3 F4:1 D4:2 C4:12').split(' ');
    const BASS = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ');
    const CHORDS = { C: [60, 64, 67], F: [60, 65, 69], G: [59, 62, 67] };
    const BM = { C: 48, F: 53, G: 55 };

    const events = [];
    let pos = 0;
    for (const n of MEL) {
      const [nn, d] = n.split(':');
      events.push({ t: pos, m: midi(nn) + 12, g: 0.34, dec: 1.5, kind: 'mel' });
      pos += +d;
    }
    BASS.forEach((b, i) => {
      events.push({ t: i * 6, m: BM[b], g: 0.22, dec: 2.4, kind: 'bass' });
      const ch = CHORDS[b];
      events.push({ t: i * 6 + 2, m: ch[0], g: 0.1, dec: 1.1, kind: 'arp' });
      events.push({ t: i * 6 + 4, m: ch[2], g: 0.09, dec: 1.1, kind: 'arp' });
    });
    events.sort((a, b) => a.t - b.t);

    const ok = () => ac && on && ac.state === 'running';

    function chipTone(m, t, g, dec, kind) {
      const f = freq(m);
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(g, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      env.connect(bus);
      const o1 = ac.createOscillator();
      o1.type = 'triangle';
      o1.frequency.value = f;
      o1.connect(env);
      o1.start(t);
      o1.stop(t + dec + 0.04);
      if (kind === 'mel') {
        const o2 = ac.createOscillator();
        o2.type = 'square';
        o2.frequency.value = f * 2;
        const g2 = ac.createGain();
        g2.gain.value = 0.07;
        o2.connect(g2).connect(env);
        o2.start(t);
        o2.stop(t + dec + 0.04);
      }
    }

    function noise(t, dur, gain, type, hz, qv, dest) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      if (qv) f.Q.value = qv;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(dest || bus);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
    }

    function pump() {
      if (!ac || ac.state !== 'running') return;
      const ahead = ac.currentTime + 0.55;
      if (mode === 'pixel') {
        while (pxNext < ahead) {
          if (pxNext > ac.currentTime - 0.05) chipTone(PX_NOTES[pxIdx % PX_NOTES.length], Math.max(pxNext, ac.currentTime), 0.16, 0.8, 'arp');
          pxIdx++; pxNext += 0.36;
        }
        return;
      }
      for (;;) {
        const e = events[idx];
        const t = loopStart + e.t * EIGHTH;
        if (t > ahead) break;
        if (t > ac.currentTime - 0.05) chipTone(e.m, Math.max(t, ac.currentTime), e.g, e.dec, e.kind);
        idx++;
        if (idx >= events.length) { idx = 0; loopStart += LOOP * EIGHTH; }
      }
    }

    function chime(hz, vol) {
      if (!ok()) return;
      const t = ac.currentTime;
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(vol || 0.14, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      env.connect(bus);
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz, t);
      o.connect(env);
      o.start(t);
      o.stop(t + 0.6);
    }

    function meow() {
      if (!ok()) return;
      const t = ac.currentTime;
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      env.connect(bus);
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(780, t + 0.11);
      o.frequency.exponentialRampToValueAtTime(610, t + 0.32);
      o.connect(env);
      o.start(t);
      o.stop(t + 0.36);
    }

    // 呼噜：低通噪声 + 25Hz 起伏
    function purr() {
      if (!ok()) return;
      const t = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 220;
      const am = ac.createGain();
      am.gain.value = 0.5;
      const lfo = ac.createOscillator();
      lfo.frequency.value = 24;
      const lfoG = ac.createGain();
      lfoG.gain.value = 0.5;
      lfo.connect(lfoG).connect(am.gain);
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      src.connect(f).connect(am).connect(env).connect(bus);
      src.start(t, Math.random() * 0.4);
      lfo.start(t);
      src.stop(t + 0.65);
      lfo.stop(t + 0.65);
    }

    function click() {
      if (!ok()) return;
      const t = ac.currentTime;
      noise(t, 0.03, 0.25, 'highpass', 1800);
      chipTone(55, t, 0.08, 0.12, 'arp');
    }

    function giftOpen() {
      if (!ok()) return;
      const t = ac.currentTime;
      [72, 76, 79, 84].forEach((m, i) => chipTone(m, t + i * 0.06, 0.18, 0.7, 'mel'));
    }

    function jingleMotif() {
      if (!ok()) return;
      const t = ac.currentTime;
      const seq = [[76, 0], [76, 0.14], [76, 0.28], [76, 0.5], [76, 0.64], [76, 0.78], [76, 1.0], [79, 1.14], [72, 1.28], [74, 1.42], [76, 1.56]];
      seq.forEach(([m, dt0]) => chipTone(m, t + dt0, 0.15, 0.35, 'mel'));
    }

    function fireworkBoom() {
      if (!ok()) return;
      const t = ac.currentTime;
      noise(t, 0.35, 0.12, 'lowpass', 600);
      [84, 88, 91, 96].forEach((m, i) => chipTone(m, t + i * 0.035, 0.12, 0.65, 'arp'));
    }

    function harpRipple() {
      if (!ok()) return;
      const t0 = ac.currentTime;
      [72, 76, 79, 83, 84, 88].forEach((m, i) => chipTone(m, t0 + i * 0.068, 0.15, 0.9, 'mel'));
    }

    function pluck(m, g) {
      if (!ok()) return;
      chipTone(m, ac.currentTime, g || 0.2, 1.2, 'mel');
    }

    function crunch() {
      if (!ok()) return;
      noise(ac.currentTime, 0.07, 0.16, 'lowpass', 900 + Math.random() * 600);
    }

    function pat() {
      if (!ok()) return;
      const t = ac.currentTime;
      noise(t, 0.14, 0.24, 'lowpass', 520);
      chipTone(43, t, 0.12, 0.25, 'bass');
    }

    function boing() {
      if (!ok()) return;
      const t = ac.currentTime;
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      env.connect(bus);
      const o = ac.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(260, t);
      o.frequency.exponentialRampToValueAtTime(880, t + 0.14);
      o.frequency.exponentialRampToValueAtTime(620, t + 0.28);
      o.connect(env);
      o.start(t);
      o.stop(t + 0.32);
    }

    // 雪橇铃：高频直接进总线，不过暖色低通
    function bells() {
      if (!ok()) return;
      const t = ac.currentTime;
      for (let i = 0; i < 12; i++) {
        const tt = t + i * 0.085 + Math.random() * 0.03;
        noise(tt, 0.1, 0.07, 'bandpass', 6800, 5, master);
        for (const hz of [2637, 3520 + Math.random() * 300]) {
          const env = ac.createGain();
          env.gain.setValueAtTime(0.0001, tt);
          env.gain.exponentialRampToValueAtTime(0.025, tt + 0.004);
          env.gain.exponentialRampToValueAtTime(0.0001, tt + 0.22);
          env.connect(master);
          const o = ac.createOscillator();
          o.type = 'sine';
          o.frequency.value = hz;
          o.connect(env);
          o.start(tt);
          o.stop(tt + 0.25);
        }
      }
    }

    function wish() {
      if (!ok()) return;
      const t = ac.currentTime;
      [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => chipTone(m, t + i * 0.045, 0.13, 0.9, 'mel'));
    }

    function fanfare() {
      if (!ok()) return;
      const t = ac.currentTime;
      [[67, 0], [72, 0.12], [76, 0.24], [79, 0.36], [84, 0.6]].forEach(([m, d]) => chipTone(m, t + d, 0.17, 0.8, 'mel'));
    }

    function hello() {
      if (!ok()) return;
      const t = ac.currentTime;
      chipTone(79, t, 0.15, 0.4, 'mel');
      chipTone(84, t + 0.12, 0.15, 0.6, 'mel');
    }

    function secret() {
      if (!ok()) return;
      const t = ac.currentTime + 0.12;
      chipTone(88, t, 0.12, 0.5, 'mel');
      chipTone(95, t + 0.09, 0.12, 0.9, 'mel');
    }

    function finale() {
      if (!ok()) return;
      const t = ac.currentTime;
      [60, 64, 67, 72, 76, 79, 84, 88, 91, 96].forEach((m, i) => chipTone(m, t + i * 0.09, 0.13, 1.6, 'mel'));
      [[72, 1.2], [76, 1.2], [79, 1.2]].forEach(([m, d]) => chipTone(m, t + d, 0.1, 2.4, 'arp'));
    }

    function level() {
      if (!analyser || !ac || ac.state !== 'running') return 0;
      analyser.getByteTimeDomainData(aData);
      let s = 0;
      for (let i = 0; i < aData.length; i += 2) {
        const v = (aData[i] - 128) / 128;
        s += v * v;
      }
      const rms = Math.sqrt(s / (aData.length / 2));
      lvl += (rms - lvl) * 0.12;
      return Math.min(1, lvl * 7);
    }

    function start() {
      if (started) { if (ac && ac.state === 'suspended' && on) ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      started = true;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.0001;
      master.gain.exponentialRampToValueAtTime(VOL, ac.currentTime + 1.2);
      master.connect(ac.destination);
      analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      aData = new Uint8Array(analyser.fftSize);
      master.connect(analyser);

      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

      const warmLP = ac.createBiquadFilter();
      warmLP.type = 'lowpass';
      warmLP.frequency.value = 2400;
      bus = ac.createGain();
      bus.connect(warmLP);
      warmLP.connect(master);

      const delay = ac.createDelay(1);
      delay.delayTime.value = 0.26;
      const fb = ac.createGain(); fb.gain.value = 0.34;
      const wet = ac.createGain(); wet.gain.value = 0.32;
      warmLP.connect(delay);
      delay.connect(fb).connect(delay);
      delay.connect(wet).connect(master);

      ac.resume();
      pxNext = ac.currentTime + 0.15;
      loopStart = ac.currentTime + 0.45;
      setInterval(pump, 110);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) ac.suspend();
        else if (on) ac.resume();
      });
    }

    function switchToNight() { mode = 'night'; if (ac) { idx = 0; loopStart = ac.currentTime + 0.4; } }
    function switchToPixel() { mode = 'pixel'; if (ac) pxNext = ac.currentTime + 0.25; }
    function toggle() {
      if (!started) { start(); return (on = true); }
      on = !on;
      if (on) ac.resume();
      master.gain.setTargetAtTime(on ? VOL : 0.0001, ac.currentTime, 0.25);
      return on;
    }

    return {
      start, toggle, chime, meow, purr, click, giftOpen, jingleMotif, fireworkBoom, harpRipple,
      pluck, crunch, pat, boing, bells, wish, fanfare, hello, secret, finale, level,
      switchToNight, switchToPixel,
    };
  })();

  /* ---------- 主循环 ---------- */
  let last = performance.now(), T = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    T += dt;
    update(dt, T);

    const needNight = !pixelIntro || !pixelIntro.isIdle();
    ctx.clearRect(0, 0, W, H);

    if (needNight) {
      updateWorld(dt);
      px.clearRect(0, 0, pw, ph);
      drawPixelBackdrop(T);
      drawPixelFlakes(false);
      drawPixelTree(T);
      drawPixelHero(T);
      drawEffects(T);
      drawPixelGround();
      drawPrints();
      drawBalls(T);
      drawBunny();
      drawTopEffects();
      drawPixelFlakes(true);

      const sx = shakeAmp > 0 ? Math.round(rand(-1, 1) * shakeAmp * 4) : 0;
      const sy = shakeAmp > 0 ? Math.round(rand(-1, 1) * shakeAmp * 3) : 0;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (sx || sy) {
        ctx.fillStyle = '#070d1f';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.drawImage(pxCv, drawRect.x + sx, drawRect.y + sy, drawRect.w, drawRect.h);
      ctx.restore();
    }

    if (pixelIntro && pixelIntro.isActive()) {
      pixelIntro.render(ctx, W, H, T);
    }

    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', layout);
  layout();
  later(() => { if (stage === 'window') intro.classList.add('show'); }, 600);
  requestAnimationFrame(frame);

  /* 调试用：?auto=秒 直接跳到雪夜 */
  const autoParam = q.get('auto');
  if (autoParam !== null) {
    const auto = parseFloat(autoParam);
    if (auto > 0) {
      intro.classList.remove('show');
      if (pixelIntro) { pixelIntro.startZoom(); pixelIntro.update(2, 2); }
      hero.on = true;
      fallFrom = { x: pw / 2, y: -6 };
      go('fall');
      let left = auto;
      while (left > 0) { update(0.05, T); updateWorld(0.05); T += 0.05; left -= 0.05; }
    }
    window.__xmas = {
      spawnBunny, spawnMeteor, snowGlobe, finale, unlock, balls, bunny, meteors, found,
      info: () => ({ pw, ph, drawRect, stage, tree: { cx: tree.cx, base: tree.base, top: tree.top, h: tree.h, rb: tree.rb }, g: (x) => groundY(x) }),
    };
  }
})();
