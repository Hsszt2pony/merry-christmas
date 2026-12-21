/* 雪夜贺卡：接住一片雪 → 雪花生长 → 飞上树顶 → 点亮灯光树 → 写下祝福 */
(() => {
  'use strict';
  const S = window.Snow;
  const $ = (id) => document.getElementById(id);
  const cv = $('sky');
  const ctx = cv.getContext('2d');
  const TAU = Math.PI * 2;
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const ease = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ---------- 数据：#后面的编码 或 ?to=名字&msg=祝福&from=署名 ---------- */
  const q = new URLSearchParams(location.search);
  const data = S.decode(location.hash.slice(1)) || {};
  const name = String(data.n || q.get('to') || '').trim().slice(0, 16);
  const DEFAULT_MSG = '愿你新的一年，\n被温柔的事情接住，\n就像今晚，你接住了这片雪。';
  const msg = String(data.m || q.get('msg') || DEFAULT_MSG).slice(0, 200);
  const from = String(data.f || q.get('from') || '').trim().slice(0, 16);
  const seed = name ? S.seedOf(name) : (Math.random() * 4294967296) >>> 0;
  const crystal = S.makeCrystal(seed);
  const serial = S.serialOf(seed);
  const rnd = S.rng(seed ^ 0x9e3779b9);

  const PALETTES = [
    { a: '#ffd27a', b: '#ff9f4a', orn: ['#ffd27a', '#ff8a5c', '#fff1c9'] },
    { a: '#9fdcff', b: '#ffffff', orn: ['#bfe8ff', '#7fb8ff', '#e9f6ff'] },
    { a: '#ffd27a', b: '#ff5a5a', orn: ['#ff5a5a', '#6bffb0', '#ffd27a'] },
    { a: '#ffb3c8', b: '#fff0c0', orn: ['#ff8fb1', '#ffe0a3', '#ffffff'] },
    { a: '#7dffd8', b: '#b89bff', orn: ['#7dffd8', '#b89bff', '#e8fffa'] },
  ];
  const pal = PALETTES[Math.floor(rnd() * PALETTES.length)];

  /* ---------- 文案 ---------- */
  const who = name || '你';
  document.title = name ? `${name}，圣诞快乐 ❄` : '圣诞快乐 ❄ 一片只属于你的雪';
  $('introL1').textContent = `今夜的雪里，有一片只属于${who}`;
  $('capL1').textContent = name ? `这片雪花，是用「${name}」这个名字长出来的` : '这片雪花，是此刻为你随机长出来的';
  $('capL2').textContent = `No.${serial}　世界上只有这一片`;
  $('cardTo').textContent = `致 ${who}`;
  $('cardFrom').textContent = from ? `—— ${from}` : '';
  const intro = $('intro'), caption = $('caption'), card = $('card'), actions = $('actions');
  const msgEl = $('cardMsg'), btnMusic = $('btnMusic');

  /* ---------- 工具：发光贴图 ---------- */
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const glowCache = {};
  function glow(color) {
    if (glowCache[color]) return glowCache[color];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, color);
    gr.addColorStop(0.42, hexA(color, 0.3));
    gr.addColorStop(1, hexA(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return (glowCache[color] = c);
  }
  const SPRITE_R = 16;
  const flakeSprites = [];
  for (let i = 0; i < 14; i++) flakeSprites.push(S.makeSprite(S.makeCrystal((Math.random() * 4294967296) >>> 0), SPRITE_R, 2.5));
  const dotSprite = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(225,238,255,0.6)');
    gr.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return c;
  })();

  /* ---------- 布局 ---------- */
  let W = 0, H = 0, dpr = 1, wide = false, groundH0 = 40;
  const tree = { cx: 0, base: 0, h: 0, top: 0, rb: 0, sc: 1, rot: 0, pts: [] };
  (function buildTree() {
    const turns = 6.5 + rnd() * 1.5;
    const N = 230;
    for (let gi = 0; gi < 2; gi++) {
      for (let i = 0; i < N; i++) {
        const s = i / N;
        tree.pts.push({ s, th: s * turns * TAU + gi * Math.PI, rr: 1, size: 2.2 + (1 - s) * 1.2, col: gi ? pal.b : pal.a, tw: 2 + Math.random() * 3, ph: Math.random() * TAU });
      }
    }
    for (let i = 0; i < 48; i++) {
      tree.pts.push({ s: Math.pow(rnd(), 0.85) * 0.9, th: rnd() * TAU, rr: 0.6 + rnd() * 0.4, size: 4 + rnd() * 3.5, col: pal.orn[Math.floor(rnd() * pal.orn.length)], tw: 1 + rnd() * 2, ph: rnd() * TAU });
    }
    for (let i = 0; i < 120; i++) {
      tree.pts.push({ s: Math.random(), th: Math.random() * TAU, rr: Math.random() * 0.9, size: 1.2, col: '#ffffff', tw: 4 + Math.random() * 4, ph: Math.random() * TAU });
    }
  })();

  let stars = [];
  function buildStars() {
    stars = [];
    const n = Math.round(Math.min(220, (W * H) / 7000));
    for (let i = 0; i < n; i++) {
      stars.push({ x: Math.random() * W, y: Math.random() * H * 0.7, r: rand(0.6, 1.8), a: rand(0.25, 0.85), sp: rand(0.5, 2.2), ph: rand(0, TAU) });
    }
  }

  const COL = 6;
  let gBase = [], gAcc = new Float32Array(0);
  function buildGround() {
    const n = Math.ceil(W / COL) + 2;
    gBase = new Array(n);
    gAcc = new Float32Array(n);
    const ph = 1.3 + (seed % 100) / 16;
    for (let i = 0; i < n; i++) {
      const x = i * COL;
      gBase[i] = groundH0 * (0.72 + 0.18 * Math.sin((x / W) * TAU * 0.8 + ph) + 0.1 * Math.sin((x / W) * TAU * 2.3 + ph * 2));
    }
  }
  function groundY(x) {
    const i = Math.max(0, Math.min(gBase.length - 1, Math.round(x / COL)));
    return H - gBase[i] - gAcc[i];
  }
  function addSnow(x, s) {
    const i = Math.round(x / COL), cap = H * 0.07;
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j < 0 || j >= gAcc.length) continue;
      gAcc[j] = Math.min(cap, gAcc[j] + s * 0.05 * (1 - Math.abs(k) * 0.3));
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
    groundH0 = Math.max(28, H * 0.075);
    tree.base = H - groundH0 * 0.8;
    if (wide) { tree.cx = W * 0.3; tree.h = Math.min(H * 0.68, W * 0.42); }
    else { tree.cx = W / 2; tree.h = Math.min(H * 0.44, W * 0.95); }
    tree.top = tree.base - tree.h;
    tree.rb = tree.h * 0.34;
    tree.sc = Math.max(0.6, Math.min(1.4, tree.h / 480));
    buildGround();
    buildStars();
    ensureFlakes();
  }

  /* ---------- 雪 ---------- */
  const flakes = [];
  let wind = 0, windTarget = 0;
  const pointer = { x: -999, y: -999, t: 0 };

  function spawn(f, top) {
    f.d = Math.random();
    const near = f.d >= 0.45;
    f.size = near ? 3 + f.d * 8 : 1 + f.d * 3.5;
    f.sprite = near ? flakeSprites[Math.floor(Math.random() * flakeSprites.length)] : null;
    f.x = Math.random() * W;
    f.y = top ? -20 - Math.random() * 40 : Math.random() * H;
    f.vy = 16 + f.d * 46 + Math.random() * 10;
    f.vx = 0;
    f.ph = Math.random() * TAU;
    f.sw = 8 + Math.random() * 18;
    f.rot = Math.random() * TAU;
    f.vr = (Math.random() - 0.5) * 0.8;
    f.alpha = 0.22 + f.d * 0.55;
    f.temp = false;
    return f;
  }
  function ensureFlakes() {
    const target = Math.round(Math.max(80, Math.min(200, (W * H) / 9000)));
    let n = flakes.filter((f) => !f.temp).length;
    while (n < target) { flakes.push(spawn({}, false)); n++; }
  }
  function burst(x, y) {
    if (flakes.length > 520) return;
    for (let i = 0; i < 22; i++) {
      const f = spawn({}, false);
      f.d = rand(0.55, 1);
      f.size = rand(5, 13);
      f.sprite = flakeSprites[Math.floor(Math.random() * flakeSprites.length)];
      f.x = x + rand(-6, 6);
      f.y = y + rand(-6, 6);
      f.vx = rand(-170, 170);
      f.vy = rand(22, 60);
      f.alpha = 1;
      f.temp = true;
      flakes.push(f);
    }
  }

  function updateFlakes(dt) {
    wind += (windTarget - wind) * Math.min(1, dt * 1.5);
    windTarget *= Math.exp(-dt * 0.8);
    const pActive = performance.now() - pointer.t < 300;
    const RR = 110;
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.ph += dt * (0.8 + f.d);
      f.vx += (wind * (0.3 + f.d) - f.vx) * Math.min(1, dt * 2);
      if (pActive && f.d > 0.4) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < RR * RR && d2 > 1) {
          const d = Math.sqrt(d2), k = 1 - d / RR;
          f.vx += (dx / d) * k * 900 * dt;
          f.y += (dy / d) * k * 60 * dt;
        }
      }
      f.x += (f.vx + Math.sin(f.ph) * f.sw) * dt;
      f.y += f.vy * dt;
      f.rot += f.vr * dt;
      if (f.x < -30) f.x += W + 60; else if (f.x > W + 30) f.x -= W + 60;
      if (f.d >= 0.45) {
        if (f.y > groundY(f.x) - 1) {
          addSnow(f.x, f.size);
          if (f.temp) flakes.splice(i, 1); else spawn(f, true);
        }
      } else if (f.y > H + 10) spawn(f, true);
    }
  }

  function drawFlakes(nearLayer) {
    for (const f of flakes) {
      const near = f.d >= 0.45;
      if (near !== nearLayer) continue;
      ctx.globalAlpha = f.alpha;
      if (f.sprite) {
        const s = f.size / SPRITE_R, w = f.sprite.width * s;
        const c = Math.cos(f.rot) * dpr, si = Math.sin(f.rot) * dpr;
        ctx.setTransform(c, si, -si, c, f.x * dpr, f.y * dpr);
        ctx.drawImage(f.sprite, -w / 2, -w / 2, w, w);
      } else {
        const w = f.size * 2;
        ctx.drawImage(dotSprite, f.x - w / 2, f.y - w / 2, w, w);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  function drawStars(t) {
    ctx.fillStyle = '#fff';
    for (const s of stars) {
      ctx.globalAlpha = s.a * (0.55 + 0.45 * Math.sin(t * s.sp + s.ph));
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawGround() {
    ctx.beginPath();
    ctx.moveTo(-COL, H);
    let px = 0, py = H - gBase[0] - gAcc[0];
    ctx.lineTo(px, py);
    for (let i = 1; i < gBase.length; i++) {
      const x = i * COL, y = H - gBase[i] - gAcc[i];
      ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      px = x; py = y;
    }
    ctx.lineTo(px, py);
    ctx.lineTo(W + COL, H);
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, H - groundH0 * 1.8, 0, H);
    gr.addColorStop(0, '#e4ecfb');
    gr.addColorStop(0.4, '#a9bbdf');
    gr.addColorStop(1, '#4f5f8a');
    ctx.fillStyle = gr;
    ctx.fill();
    if (treeProg > 0) {
      const g = ctx.createRadialGradient(tree.cx, tree.base, 0, tree.cx, tree.base, tree.rb * 2.4);
      g.addColorStop(0, hexA(pal.a, 0.4 * treeProg));
      g.addColorStop(1, hexA(pal.a, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- 灯光树 ---------- */
  let treeProg = 0;
  function drawTree(t) {
    if (treeProg <= 0) return;
    const lit = treeProg * 1.12;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const midY = tree.base - tree.h * 0.4;
    const hg = ctx.createRadialGradient(tree.cx, midY, 0, tree.cx, midY, tree.h * 0.7);
    hg.addColorStop(0, hexA(pal.a, 0.1 * treeProg));
    hg.addColorStop(1, hexA(pal.a, 0));
    ctx.fillStyle = hg;
    ctx.fillRect(tree.cx - tree.h, midY - tree.h, tree.h * 2, tree.h * 2);
    for (const p of tree.pts) {
      if (p.s > lit) continue;
      const fresh = clamp01((lit - p.s) / 0.06);
      const a = p.th + tree.rot;
      const r = tree.rb * (1 - p.s) * p.rr;
      const ca = Math.cos(a), sa = Math.sin(a);
      const x = tree.cx + r * ca, y = tree.base - p.s * tree.h + r * sa * 0.18;
      const depth = (sa + 1) / 2;
      const tw = 0.65 + 0.35 * Math.sin(t * p.tw + p.ph);
      ctx.globalAlpha = Math.min(1, (0.16 + 0.84 * depth) * tw);
      const sz = p.size * (0.55 + 0.7 * depth) * (1 + (1 - fresh) * 2) * tree.sc;
      ctx.drawImage(glow(p.col), x - sz * 2, y - sz * 2, sz * 4, sz * 4);
    }
    ctx.restore();
  }

  /* ---------- 主角雪花 ---------- */
  const hero = { on: false, x: 0, y: 0, R: 0, p: 0, rot: 0, halo: 0, dot: 0 };
  const heroCenter = () => ({ x: W / 2, y: wide ? H * 0.45 : H * 0.42, R: Math.min(W, H) * (wide ? 0.3 : 0.34) });
  const starPos = () => ({ x: tree.cx, y: tree.top, R: tree.h * 0.085 });

  function drawHero(t) {
    if (!hero.on) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = stage === 'build' || stage === 'done' ? 0.85 + 0.15 * Math.sin(t * 2.4) : 1;
    const hr = (hero.R * 1.9 + 24) * pulse;
    const g = ctx.createRadialGradient(hero.x, hero.y, 0, hero.x, hero.y, hr);
    g.addColorStop(0, `hsla(${crystal.hue},100%,85%,${0.32 * hero.halo})`);
    g.addColorStop(1, 'hsla(0,0%,100%,0)');
    ctx.fillStyle = g;
    ctx.fillRect(hero.x - hr, hero.y - hr, hr * 2, hr * 2);
    if (hero.dot > 0) {
      ctx.globalAlpha = hero.dot;
      const s = 16;
      ctx.drawImage(glow('#ffffff'), hero.x - s, hero.y - s, s * 2, s * 2);
    }
    ctx.restore();
    if (hero.R > 2 && hero.p > 0) {
      ctx.save();
      ctx.translate(hero.x, hero.y);
      ctx.rotate(hero.rot);
      S.drawCrystal(ctx, crystal, hero.R, hero.p, { glow: Math.max(6, hero.R * 0.08), body: true });
      ctx.restore();
    }
  }

  /* ---------- 流程 ---------- */
  let stage = 'intro', st = 0, cardShown = false, typer = null;
  let timers = [];
  let fallFrom = { x: 0, y: 0 };
  const go = (s) => { stage = s; st = 0; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function update(dt) {
    st += dt;
    hero.rot += dt * (stage === 'grow' || stage === 'hold' ? 0.08 : 0.3);
    tree.rot += dt * 0.35;
    const c = heroCenter(), sp = starPos();
    switch (stage) {
      case 'fall': {
        const k = ease(st / 2.6);
        hero.x = lerp(fallFrom.x, c.x, k) + Math.sin(st * 2.2) * 30 * (1 - k);
        hero.y = lerp(fallFrom.y, c.y, k);
        hero.dot = 1; hero.halo = 0.5 + 0.5 * k; hero.p = 0; hero.R = c.R;
        if (st >= 2.6) go('grow');
        break;
      }
      case 'grow': {
        hero.x = c.x; hero.y = c.y; hero.R = c.R; hero.halo = 1;
        const k = clamp01(st / 5.5);
        hero.p = k * k * (3 - 2 * k);
        hero.dot = 1 - clamp01(st / 1.4);
        if (st > 2.2 && !caption.classList.contains('show')) caption.classList.add('show');
        if (st >= 5.5) go('hold');
        break;
      }
      case 'hold':
        hero.x = c.x; hero.y = c.y; hero.R = c.R; hero.p = 1;
        if (st >= 3.8) go('fly');
        break;
      case 'fly': {
        if (caption.classList.contains('show')) caption.classList.remove('show');
        const k = ease(st / 2.4);
        hero.x = lerp(c.x, sp.x, k);
        hero.y = lerp(c.y, sp.y, k) - Math.sin(k * Math.PI) * H * 0.06;
        hero.R = lerp(c.R, sp.R, k);
        hero.p = 1;
        if (st >= 2.4) go('build');
        break;
      }
      case 'build':
      case 'done':
        hero.x = sp.x; hero.y = sp.y; hero.R = sp.R; hero.p = 1;
        if (stage === 'build') {
          treeProg = clamp01(st / 4);
          if (st > 2.8 && !cardShown) showCard();
          if (st >= 4) go('done');
        }
        break;
    }
  }

  function showCard() {
    cardShown = true;
    card.classList.add('show');
    const chars = Array.from(msg);
    later(() => typeMsg(chars), 1500);
    later(() => actions.classList.add('show'), 1500 + chars.length * 85 + 700);
  }
  function typeMsg(chars) {
    msgEl.textContent = '';
    const caret = document.createElement('span');
    caret.className = 'caret';
    msgEl.appendChild(caret);
    let i = 0;
    typer = setInterval(() => {
      if (i >= chars.length) {
        clearInterval(typer);
        later(() => caret.remove(), 2400);
        return;
      }
      const ch = chars[i++];
      msgEl.insertBefore(ch === '\n' ? document.createElement('br') : document.createTextNode(ch), caret);
    }, 85);
  }

  function reset() {
    clearInterval(typer);
    timers.forEach(clearTimeout);
    timers = [];
    card.classList.remove('show');
    actions.classList.remove('show');
    caption.classList.remove('show');
    msgEl.textContent = '';
    treeProg = 0;
    hero.on = false; hero.p = 0; hero.dot = 0;
    cardShown = false;
    gAcc.fill(0);
    go('intro');
    later(() => { if (stage === 'intro') intro.classList.add('show'); }, 700);
  }

  /* ---------- 交互 ---------- */
  let lastPX = null, lastPT = 0;
  window.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (lastPX !== null) {
      const dtm = Math.max(8, now - lastPT);
      windTarget += ((e.clientX - lastPX) / dtm) * 1000 * 0.08;
      windTarget = Math.max(-160, Math.min(160, windTarget));
    }
    lastPX = e.clientX; lastPT = now;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
  });

  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, #shot')) return;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = performance.now();
    if (stage === 'intro') {
      intro.classList.remove('show');
      fallFrom = { x: lerp(W / 2, e.clientX, 0.5), y: -20 };
      hero.on = true;
      Music.start();
      btnMusic.classList.add('show');
      go('fall');
    } else if (stage === 'hold') {
      go('fly');
    } else if (stage === 'build' || stage === 'done') {
      burst(e.clientX, e.clientY);
    }
  });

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
    dl.download = `snowflake-${serial.replace('·', '')}.png`;
    $('shot').hidden = false;
  });
  $('shotClose').addEventListener('click', () => { $('shot').hidden = true; });

  /* ---------- 保存图片 ---------- */
  function snapshot() {
    const w = 1080, h = 1440;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    const bg = x.createRadialGradient(w / 2, 0, 0, w / 2, 0, h * 1.1);
    bg.addColorStop(0, '#1d2f5a');
    bg.addColorStop(0.5, '#0d1631');
    bg.addColorStop(1, '#060a16');
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    const r2 = S.rng(seed);
    x.fillStyle = '#fff';
    for (let i = 0; i < 170; i++) {
      x.globalAlpha = 0.2 + r2() * 0.6;
      const s = r2() * 2.4 + 0.6;
      x.fillRect(r2() * w, r2() * h * 0.92, s, s);
    }
    x.globalAlpha = 1;
    const cy = 560;
    const hg = x.createRadialGradient(w / 2, cy, 0, w / 2, cy, 520);
    hg.addColorStop(0, `hsla(${crystal.hue},100%,80%,0.28)`);
    hg.addColorStop(1, 'hsla(0,0%,100%,0)');
    x.fillStyle = hg;
    x.fillRect(0, 0, w, h);
    x.save();
    x.translate(w / 2, cy);
    S.drawCrystal(x, crystal, 330, 1, { glow: 26, body: true });
    x.restore();
    x.textAlign = 'center';
    x.fillStyle = '#ffe2a2';
    x.shadowColor = 'rgba(255,200,120,0.5)';
    x.shadowBlur = 24;
    x.font = '100px "Snell Roundhand","Apple Chancery","Segoe Script","Brush Script MT",cursive';
    x.fillText('Merry Christmas', w / 2, 1060);
    x.shadowBlur = 0;
    const serif = '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong",serif';
    x.fillStyle = '#eef3ff';
    x.font = `46px ${serif}`;
    x.fillText(`致 ${who}`, w / 2, 1160);
    x.globalAlpha = 0.7;
    x.font = `28px ${serif}`;
    x.fillText(name ? `这片雪花由「${name}」长成 · 世界上只有这一片` : '世界上只有这一片', w / 2, 1245);
    x.fillText(`No.${serial}　·　2026 冬`, w / 2, 1295);
    x.globalAlpha = 1;
    return c.toDataURL('image/png');
  }

  /* ---------- 音乐盒：《平安夜》（1818，公有领域），用 Web Audio 现场合成 ---------- */
  const Music = (() => {
    let ac = null, master = null, bus = null, on = true, started = false, idx = 0, loopStart = 0;
    const VOL = 0.32, EIGHTH = 0.34, LOOP = 150;
    const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const midi = (s) => { const m = /^([A-G])(\d)$/.exec(s); return 12 * (+m[2] + 1) + NOTE[m[1]]; };
    const MEL = ('G4:3 A4:1 G4:2 E4:6 G4:3 A4:1 G4:2 E4:6 D5:4 D5:2 B4:6 C5:4 C5:2 G4:6 ' +
      'A4:4 A4:2 C5:3 B4:1 A4:2 G4:3 A4:1 G4:2 E4:6 A4:4 A4:2 C5:3 B4:1 A4:2 G4:3 A4:1 G4:2 E4:6 ' +
      'D5:4 D5:2 F5:3 D5:1 B4:2 C5:6 E5:6 C5:3 G4:1 E4:2 G4:3 F4:1 D4:2 C4:12').split(' ');
    const BASS = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ');
    const BM = { C: 48, F: 53, G: 55 };
    const events = [];
    let pos = 0;
    for (const n of MEL) {
      const [nn, d] = n.split(':');
      events.push({ t: pos, m: midi(nn) + 12, g: 0.5, dec: 1.8 });
      pos += +d;
    }
    BASS.forEach((b, i) => events.push({ t: i * 6, m: BM[b], g: 0.22, dec: 2.8 }));
    events.sort((a, b) => a.t - b.t);

    function tone(m, t, g, dec) {
      const f = 440 * Math.pow(2, (m - 69) / 12);
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(g, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      env.connect(bus);
      for (const [mul, amp] of [[1, 1], [2, 0.18], [3.01, 0.07]]) {
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * mul;
        const gg = ac.createGain();
        gg.gain.value = amp;
        o.connect(gg).connect(env);
        o.start(t);
        o.stop(t + dec + 0.05);
      }
    }
    function pump() {
      if (!ac || ac.state !== 'running') return;
      const ahead = ac.currentTime + 0.6;
      for (;;) {
        const e = events[idx];
        const t = loopStart + e.t * EIGHTH;
        if (t > ahead) break;
        if (t > ac.currentTime - 0.05) tone(e.m, Math.max(t, ac.currentTime), e.g, e.dec);
        idx++;
        if (idx >= events.length) { idx = 0; loopStart += LOOP * EIGHTH; }
      }
    }
    function start() {
      if (started) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      started = true;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.0001;
      master.gain.exponentialRampToValueAtTime(VOL, ac.currentTime + 2);
      master.connect(ac.destination);
      bus = ac.createGain();
      bus.connect(master);
      const delay = ac.createDelay(1);
      delay.delayTime.value = 0.27;
      const fb = ac.createGain();
      fb.gain.value = 0.38;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      const wet = ac.createGain();
      wet.gain.value = 0.35;
      bus.connect(delay);
      delay.connect(lp).connect(fb).connect(delay);
      delay.connect(wet).connect(master);
      ac.resume();
      loopStart = ac.currentTime + 0.4;
      setInterval(pump, 120);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) ac.suspend();
        else if (on) ac.resume();
      });
    }
    function toggle() {
      if (!started) { start(); return (on = true); }
      on = !on;
      if (on) ac.resume();
      master.gain.setTargetAtTime(on ? VOL : 0.0001, ac.currentTime, 0.25);
      return on;
    }
    return { start, toggle };
  })();

  /* ---------- 主循环 ---------- */
  let last = performance.now(), T = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    T += dt;
    update(dt);
    updateFlakes(dt);
    ctx.clearRect(0, 0, W, H);
    drawStars(T);
    drawFlakes(false);
    drawTree(T);
    drawHero(T);
    drawGround();
    drawFlakes(true);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', layout);
  layout();
  later(() => { if (stage === 'intro') intro.classList.add('show'); }, 900);
  requestAnimationFrame(frame);

  /* 调试/截图用：?auto=秒 跳到某个时间点 */
  const auto = parseFloat(q.get('auto'));
  if (auto > 0) {
    hero.on = true;
    intro.classList.remove('show');
    fallFrom = { x: W / 2, y: -20 };
    go('fall');
    let left = auto;
    while (left > 0) { update(0.05); left -= 0.05; }
  }
})();
