/* 一镜到底：微距里的冰晶 → 焦点拉远 → 雪谷 → 落上树顶 → 灯亮 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const M = GLX.M, TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const smoother = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  const rgb = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

  /* ---------- 没有 WebGL2 的老设备：带着同一条祝福去像素版 ---------- */
  const canvas = $('gl');
  const G = GLX.create(canvas);
  const toPixel = () => location.replace('../index.html' + location.search + location.hash);
  if (!G) { toPixel(); return; }
  const { gl } = G;

  /* ---------- 链接里的数据（与旧版格式一致） ---------- */
  const q = new URLSearchParams(location.search);
  const data = Crystal.decode(location.hash.slice(1)) || {};
  const name = String(data.n || q.get('to') || '').trim().slice(0, 16);
  const msg = String(data.m || q.get('msg') || '愿你新的一年，\n被温柔的事情接住，\n就像今晚，这棵树接住了你的雪。').slice(0, 200);
  const from = String(data.f || q.get('from') || '').trim().slice(0, 16);
  const seed = name ? Crystal.seedOf(name) : (Math.random() * 4294967296) >>> 0;
  const serial = Crystal.serialOf(seed);
  const layers = Crystal.weather(name, seed);
  const who = name || '你';

  const PALETTES = [
    { a: '#ffc46a', b: '#ff7a3c', orn: ['#ffcf6e', '#d8303a', '#fff2d8'], au: ['#38ffb4', '#7a6cff'] },
    { a: '#8fd4ff', b: '#fff0d0', orn: ['#a8dcff', '#4c86ff', '#ffe49a'], au: ['#2effd2', '#4a86ff'] },
    { a: '#ffc860', b: '#ff3f48', orn: ['#e0262f', '#2fae74', '#ffd884'], au: ['#3cffac', '#d05a9c'] },
    { a: '#ff9fc0', b: '#ffdf9a', orn: ['#ff7ea8', '#ffd68a', '#ffffff'], au: ['#7c8cff', '#ff7ab0'] },
    { a: '#6cffd6', b: '#b48cff', orn: ['#6cf0cc', '#a884ff', '#fff0c0'], au: ['#30ffb0', '#8a5cff'] },
  ].map((p) => ({ a: rgb(p.a), b: rgb(p.b), orn: p.orn.flatMap(rgb), au: p.au.map(rgb) }));
  let palIdx = Math.floor(Crystal.rng(seed ^ 0x9e3779b9)() * PALETTES.length), pal = PALETTES[palIdx];
  const homePal = palIdx;

  /* ---------- 文案 ---------- */
  { const lines = msg.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 16)), 0); $('card').classList.toggle('long', lines > 6); $('card').classList.toggle('vlong', lines > 11); }
  document.title = name ? `${name}，圣诞快乐 ❄` : '圣诞快乐 ❄ 天空寄来的一封信';
  const addr = $('addr'); addr.append('这一封，写给 '); { const b = document.createElement('b'); b.textContent = who; addr.append(b); }
  const charEls = (name ? Array.from(name) : []).map((c) => { const s = document.createElement('span'); s.textContent = c; $('chars').append(s); return s; });
  $('chars').classList.toggle('long', charEls.length > 7);
  $('doneL1').textContent = name ? `「${name}」落成雪，就是这个样子` : '此刻落成雪，就是这个样子';
  $('doneL2').textContent = `No.${serial}`;
  $('nameMe').textContent = who; $('nameFrom').textContent = from;
  $('cardTo').textContent = `${who}，圣诞快乐`;
  $('cardFrom').textContent = from ? `—— ${from}` : '';
  const show = (id, v) => $(id).classList.toggle('show', v);

  /* ---------- 着色器与世界 ---------- */
  window.MOON = M.norm([-0.150, 0.280, -0.948]);
  const SH = window.SHADERS, P = {};
  const add = (k, v, f) => { P[k] = G.program(k, v, f); };
  P.aurora = G.post('aurora', SH.aurora);
  add('sky', SH.skyV, SH.skyF); add('ground', SH.groundV, SH.groundF); add('lake', SH.lakeV, SH.lakeF); add('pine', SH.pineV, SH.flatF);
  add('house', SH.houseV, SH.houseF); add('needle', SH.needleV, SH.flatF); add('bulb', SH.bulbV, SH.bulbF); add('orn', SH.ornV, SH.ornF);
  add('snow', SH.snowV, SH.snowF); add('text', SH.textV, SH.textF); add('fire', SH.fireV, SH.fireF); add('smoke', SH.smokeV, SH.smokeF);
  add('char', SH.charV, SH.charF); add('mark', SH.markV, SH.markF); add('bit', SH.bitV, SH.bitF); add('flame', SH.flameV, SH.flameF);
  add('ice', SH.iceV, SH.iceF); add('vapor', SH.vaporV, SH.vaporF);
  for (const k of ['copy', 'pre', 'bokeh', 'tent', 'mix', 'down', 'final']) P[k] = G.post(k, SH[k + 'F']);

  const coarse = matchMedia('(pointer: coarse)').matches, tier = coarse ? 0 : 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, walker, pads;
  try {
    W = buildWorld(G, tier); pads = makePads(G); P.stamp = pads.program;
    walker = makeWalker(G, W, {
      from, msg, seed, tier, name, tip: (t, ms) => { if (stage === 'walk') tip(t, ms); }, pulse: (x, z) => addPulse(x, z, pal.a, .9), changed: () => keepsake(), sound: (n) => { if (stage === 'walk') Sound.fx(n); },
      say: (text, at, sec) => speak(text, at, sec), talking: () => !!speech,
      celebrate: () => { for (let i = 0; i < 3; i++) later(() => firework([-9 + i * 9 + Math.random() * 3, 17 + Math.random() * 5, -16 - Math.random() * 8], i !== 1), 300 + i * 420); },
      treeHit: () => { addPulse(0, -1, pal.a, .8); Sound.chime(5); },
    }); for (const k in P) P[k].check();
  } catch (e) { console.error(e); window.__err = String(e); toPixel(); return; }
  const fireVAO = gl.createVertexArray();

  /* ---------- 写过的字、堆过的雪人留在这台设备上，下次打开这封信还在 ---------- */
  const KEEP = name && `valley:${serial}`; let keepT = 0;
  function keepsake() { if (!KEEP) return; clearTimeout(keepT); keepT = setTimeout(() => { try { localStorage.setItem(KEEP, JSON.stringify({ v: 1, men: walker.save(), pads: pads.save() })); } catch (e) { /* 隐私模式或存满了：这次看得到就好 */ } }, 600); }
  if (KEEP) try { const k = JSON.parse(localStorage.getItem(KEEP)); if (k && k.v === 1) { pads.load(k.pads); walker.load(k.men); } } catch (e) { console.warn('雪地存档读不出来', e); }

  /* ---------- 在后台把雪长出来 ---------- */
  let iceTex = null, atlas = null;
  const ICE = tier ? 1024 : 768; let atlasReady = false;
  function atlasFrom(list) { // 八片陌生的小雪花：法线放在 rg，覆盖率放在 b
    const S = 256, c = new Uint8Array(S * 4 * S * 2 * 4);
    list.forEach((r, i) => {
      const ox = (i % 4) * S, oy = (i >> 2) * S, h = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : Math.min(r[(y * S + x) * 4 + 1], 2) * r[(y * S + x) * 4 + 2]);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const o = ((oy + y) * S * 4 + ox + x) * 4, s = (y * S + x) * 4;
        c[o] = clamp(128 + (h(x - 1, y) - h(x + 1, y)) * 110, 0, 255); c[o + 1] = clamp(128 + (h(x, y - 1) - h(x, y + 1)) * 110, 0, 255);
        c[o + 2] = clamp(r[s + 2] * 1.6 - .3, 0, 1) * 255; c[o + 3] = 255;
      }
    });
    return G.texture({ data: c, w: S * 4, h: S * 2, mip: true });
  }
  atlas = G.texture({ data: new Uint8Array([128, 128, 255, 255]), w: 1, h: 1 });
  const FRIENDS = ['雪', '松', '灯', '夜', '风', '月', '湖', '年'];
  const small = [];
  Crystal.spawn([{ layers, size: ICE }, ...FRIENDS.map((n) => ({ layers: Crystal.weather(n + n, Crystal.seedOf(n)), R: 60, size: 256 }))], (i, d) => {
    if (!i) iceTex = G.texture({ data: d, w: ICE, h: ICE, fmt: gl.RGBA16F, mip: true });
    else { small.push(d); if (small.length === 8) { atlas = atlasFrom(small); atlasReady = true; } }
  });

  /* ---------- 状态 ---------- */
  let stage = 'load', T = 0, time = 0, snowT = 40, lastNow = 0;
  let grow = 0.018, wave = 0, waveTo = 0, star = 0, freeze = 0, freezeTo = 0, dim = 1, exposure = 1, veil = 1;
  let spinQ = M.qaxis(M.norm([1, 0.25, 0]), -0.42), spinV = [0, 0, 0.10];
  let yaw = 0, pitch = 0, yawV = 0, pitchV = 0, zoom = 1, zoomTo = 1, closeup = 0, closeTo = 0;
  let wind = [0, 0], windOff = [0, 0, 0], curLayer = -1;
  let walkTo = 0, walkK = 0, look = { y: Math.PI, p: .24, d: 1, idle: 9 }, wcam = 5, pen = null, penK = 0, penC = [0, 0, 0]; // 走进雪谷：0 湖边的镜头 → 1 跟在身后的镜头
  const form = [0, 0, 1], flash = [0, 0, 0];
  const pulse = { x: 0, z: 0, r: 0, a: 0, col: [1, 1, 1] };
  const fw = Array.from({ length: 8 }, () => ({ p: [0, 0, 0], t: 99, c: [1, 1, 1], k: 0, boomed: true })); let fwI = 0;
  const FONT = getComputedStyle(document.documentElement).getPropertyValue('--serif').trim();
  let greet = null;
  const mkGreet = () => {
    const long = Array.from(who).length;
    greet = textPoints(G, W, [{ text: who, size: long > 4 ? 190 : 250, gap: 310 }, { text: '圣诞快乐', size: 270 }], tier ? 15000 : 8000, FONT);
  };
  mkGreet();

  function go(s) {
    stage = s; T = 0; document.body.dataset.stage = s;
    show('title', s === 'title'); show('grow', s === 'grow'); show('done', s === 'done'); show('card', s === 'free'); show('enter', false);
    if (s === 'grow') { Sound.ambience(.10); curLayer = -1; }
    if (s === 'done') Sound.chime(3);
    if (s === 'fall') { Sound.ambience(.34); Sound.whoosh(); }
    if (s === 'light') { waveTo = 1.4; Sound.lightUp(); Sound.song(); Sound.ambience(.12); addPulse(0, -1, pal.a, 1.5); }
    if (s === 'greet') { form[0] = 0; form[1] = 0; }
    if (s === 'free') { typeMsg(); $('btnSave').classList.add('show'); $('btnAgain').classList.add('show'); tips(); later(() => { if (stage === 'free') show('enter', true); }, 2600); }
  }
  function restart() {
    if (stage === 'walk') leaveValley(true);
    show('enter', false); show('card', false);
    timers.forEach(clearTimeout); timers.length = 0; form[0] = form[1] = 0;
    $('veil').classList.remove('off');
    $('tip').classList.remove('show');
    later(() => {
      grow = 0.018; wave = waveTo = star = 0; pal = PALETTES[palIdx = homePal]; yaw = pitch = 0; zoom = zoomTo = 1; closeup = closeTo = 0; walkK = walkTo = 0; walker.reset();
      charEls.forEach((e) => { e.className = ''; e.style.removeProperty('--k'); });
      $('cardMsg').textContent = ''; $('cardFrom').classList.remove('in'); $('btnSave').classList.remove('show'); $('btnAgain').classList.remove('show');
      $('veil').classList.add('off'); go('title');
    }, 1500);
  }
  const timers = [], later = (f, ms) => { timers.push(setTimeout(f, ms)); };
  function typeMsg() {
    const el = $('cardMsg'); el.textContent = ''; let k = 0;
    msg.split('\n').forEach((line, i) => {
      if (i) { el.append(document.createElement('br')); k += 2; }
      for (const ch of line) { const s = document.createElement('span'); s.textContent = ch; el.append(s); later(() => s.classList.add('in'), 700 + k++ * 95); }
    });
    later(() => $('cardFrom').classList.add('in'), 1300 + k * 95);
    return k;
  }
  function tip(text, ms) { if (freezeTo || closeTo || (stage !== 'free' && stage !== 'walk')) return; $('tip').textContent = text; show('tip', true); later(() => { if ($('tip').textContent === text) show('tip', false); }, ms || 4200); }
  let knows = 0; // 已经自己发现的操作不再提示：1 按住 2 点天空 4 拖动
  function tips() {
    later(() => { if (!(knows & 1) && stage === 'free') tip('按住不放，时间会停下来'); }, 9000);
    later(() => { if (!(knows & 2) && stage === 'free') tip('点一点夜空'); }, 17000);
    later(() => { if (!(knows & 4) && stage === 'free') tip('拖动，换个角度看看'); }, 25000);
  }
  function addPulse(x, z, col, a) { pulse.x = x; pulse.z = z; pulse.r = 0; pulse.a = a || 1; pulse.col = col; }
  function firework(p, k) {
    const f = fw[fwI++ % 8], cs = [pal.a, pal.b, pal.au[0], pal.au[1], [1, .8, .5]];
    f.p = p; f.t = 0; f.c = cs[Math.floor(Math.random() * cs.length)]; f.k = (k ? 1 : 0) + Math.random() * .4; f.boomed = false;
  }

  /* ---------- 画布与渲染目标 ---------- */
  const R = {}; let scale = 1, vw = 0, vh = 0, asp = 1, wantResize = true;
  function targets(w, h) {
    for (const k in R) { if (Array.isArray(R[k])) R[k].forEach((t) => t.free()); else R[k].free(); delete R[k]; }
    canvas.width = w; canvas.height = h; asp = w / h;
    R.scene = G.target(w, h, { depth: true, msaa: true });
    if (!R.scene.ok) { R.scene.free(); R.scene = G.target(w, h, { depth: true }); }
    R.refl = G.target(w * .5, h * .5, { depth: true });
    R.hdr = G.target(w, h);
    R.quart = G.target(w / 4, h / 4); R.blur = G.target(w / 4, h / 4); R.back = G.target(w / 4, h / 4);
    R.bloom = []; let bw = w / 2, bh = h / 2;
    for (let i = 0; i < 6 && Math.min(bw, bh) > 6; i++) { R.bloom.push(G.target(bw, bh)); bw /= 2; bh /= 2; }
  }
  const auroraT = G.target(tier ? 640 : 384, tier ? 224 : 144);
  function resize() {
    vw = innerWidth; vh = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2), cap = tier ? 2.3e6 : 1.25e6;
    const s = Math.min(dpr, Math.sqrt(cap / (vw * vh))) * scale;
    targets(Math.max(2, Math.round(vw * s)), Math.max(2, Math.round(vh * s)));
    wantResize = false;
  }
  addEventListener('resize', () => { wantResize = true; });

  /* ---------- 镜头 ---------- */
  const cam = { p: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1], fov: .6, sx: 0, sy: 0, vp: null };
  const PATH = [[8, 104, 122], [-46, 60, 104], [-20, 13, 68], [0, 2.7, 32]];
  const bez = (t) => { const a = 1 - t; return [0, 1, 2].map((i) => a * a * a * PATH[0][i] + 3 * a * a * t * PATH[1][i] + 3 * a * t * t * PATH[2][i] + t * t * t * PATH[3][i]); };
  let prevCam = null;
  function camera(dt) {
    const land = asp > 1, d = land ? smooth((asp - 1) / .5) : 0;
    const flight = stage === 'fall' ? smoother(T / fallDur) : ['light', 'greet', 'free', 'walk'].includes(stage) ? 1 : 0, wk = smoother(walkK);
    let p = bez(flight), tgt = M.mix([0, 84, 0], [0, land ? 4.7 : 6.6, -1], smooth(flight * 1.12));
    if (flight === 0) { p[0] += Math.sin(time * .05) * 5; p[1] -= Math.min(time * .12, 6) - 3; }
    if (flight === 1) {
      const off = M.sub(p, [0, 0, -1]), sway = calm ? 0 : Math.sin(time * .11) * .035, y = yaw + sway, r = Math.hypot(off[0], off[2]) * zoom, c = Math.cos(y), s = Math.sin(y);
      p = [s * r, clamp(2.7 + pitch * 13, 1.1, 16), -1 + c * r];
      tgt = M.mix(tgt, [0, 5.6, -1], clamp((1 - zoom) * 2.2, 0, 1));
      if (closeup > 0) { const k = smoother(closeup); const near = M.add(W.top, M.norm([s * .9 + .32, .02, c]), .72 * 1.32 / Math.min(cam.th, cam.tw)); p = M.mix(p, near, k); tgt = M.mix(tgt, W.top, k); }
      if (wk > 0) { // 跟在小人身后
        const m = walker.me, head = [m.p[0], m.p[1] + lerp(1.12, .35, m.lie), m.p[2]], cp = Math.cos(look.p), back = [-Math.sin(look.y) * cp, Math.sin(look.p), -Math.cos(look.y) * cp];
        const want = walker.clearDist(head, back, (land ? 4.7 : 5.6) * look.d); wcam += (want - wcam) * (want < wcam ? 1 : 1 - Math.exp(-dt * 3));
        const wp = M.add(head, back, wcam); wp[1] = Math.max(wp[1], Math.max(W.groundAt(wp[0], wp[2]), 0) + .28);
        const arc = Math.sin(wk * Math.PI) * 1.6; p = M.mix(p, wp, wk); p[1] += arc; tgt = M.mix(tgt, M.add(head, [0, .22, 0]), wk);
        if (penK > 0) { // 写字：镜头升到纸面上方
          const k = smoother(penK), d = land ? 4.7 : 6.5, a = 1.0; p = M.mix(p, M.add(penC, [-Math.sin(look.y) * Math.cos(a) * d, Math.sin(a) * d, -Math.cos(look.y) * Math.cos(a) * d]), k); tgt = M.mix(tgt, penC, k);
        }
      }
    }
    const f = M.norm(M.sub(tgt, p)), r = M.norm(M.cross(f, [0, 1, 0])), u = M.cross(r, f);
    cam.p = p; cam.f = f; cam.r = r; cam.u = u;
    cam.fov = lerp(lerp(.90, .60, clamp((asp - .5) / .6, 0, 1)), land ? .92 : 1.10, wk);
    const lens = land ? .40 * d * smooth((flight - .45) / .5) * (['fall', 'light', 'greet', 'free', 'walk'].includes(stage) ? 1 : 0) * (1 - smooth(closeup)) * (1 - wk) : 0;
    cam.sx = lens; cam.sy = 0;
    cam.th = Math.tan(cam.fov / 2); cam.tw = cam.th * asp;
    cam.vp = M.mul(M.persp(cam.fov, asp, .1, 900, cam.sx, cam.sy), M.view(p, r, u, f));
    const D = M.sub(p, prevCam || p); prevCam = p;
    if (stage === 'fall') windOff = M.add(windOff, D, .86); // 下落时，身边的雪和镜头一起落
    return flight;
  }
  const project = (p) => { const v = cam.vp, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return [(v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w, (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w, w]; };
  const rayAt = (x, y) => { const nx = (x / vw * 2 - 1 + cam.sx) * cam.tw, ny = (1 - y / vh * 2) * cam.th; return M.norm(M.add(M.add(cam.f, cam.r, nx), cam.u, ny)); };

  /* ---------- 冰晶在哪里、多大 ---------- */
  const hero = { p: [0, 0, 0], rad: .3, q: [0, 0, 0, 1] };
  function placeHero(flight, poster) {
    const D = 1.5, half = Math.min(cam.tw, cam.th) * D, up = stage === 'done' || stage === 'grow' ? .10 : 0;
    const locked = M.add(M.add(M.add(cam.p, cam.f, D), cam.u, cam.th * D * (poster ? .52 : up)), cam.r, cam.sx * cam.tw * D);
    const away = stage === 'fall' ? smoother((T / fallDur - .52) / .48) : flight;
    const k = poster ? 0 : away;
    hero.p = M.mix(locked, W.top, k * k);
    hero.rad = lerp(half * (poster ? .56 : .74), .72, Math.pow(k, 1.6));
    const face = facing();
    hero.q = k > 0 ? M.qslerp(spinQ, [0, 0, 0, 1], smooth(k) * .75) : spinQ;
    const m = M.qmat3(hero.q), o = new Float32Array(9);
    for (let c = 0; c < 3; c++) for (let i = 0; i < 3; i++) o[c * 3 + i] = face[i] * m[c * 3] + face[3 + i] * m[c * 3 + 1] + face[6 + i] * m[c * 3 + 2];
    hero.m = o; hero.k = k;
  }
  const facing = () => [...cam.r, ...cam.u, -cam.f[0], -cam.f[1], -cam.f[2]];

  /* ---------- 一帧 ---------- */
  const blur = { bg: 0, focus: 28 };
  function common(refl) {
    const on = (a, b) => smooth((wave - a) / (b - a)) * dim, au = M.mix(pal.au[0], pal.au[1], .35);
    const mixc = M.mix(pal.a, pal.b, .32), k = .95 + .05 * Math.sin(time * 1.3);
    const cp = refl ? [cam.p[0], -cam.p[1], cam.p[2]] : cam.p, fl = (v) => (refl ? [v[0], -v[1], v[2]] : v);
    return {
      uCam: cp, uTime: time, uMoon: MOON, uTreeCol: mixc.map((x) => x * .62 * k), uAurCol: au, uFlash: flash,
      uTreeL: [on(.65, .95), on(.35, .7), on(.05, .4), star * (.9 + .1 * Math.sin(time * 2))],
      uCab: [...W.cabins.flatMap((c, i) => [c[0], c[1], c[2], walker.light(i)]), W.fire[0], W.fire[1] + .6, W.fire[2], .95 + .10 * Math.sin(time * 11) * Math.sin(time * 7.3), ...walker.me.lantern, .40 + .02 * Math.sin(time * 8)],
      uShake: walker.shake, uFire: W.fire, uSee: [...M.mix([walker.me.p[0], walker.me.p[1] + .85, walker.me.p[2]], penC, penK), refl ? 0 : smooth(walkK * 2 - 1)], uPadT: pads.tex, uPad: pads.uni, uPulse: [pulse.x, pulse.z, pulse.r, pulse.a], uPulseCol: pulse.col, uAur: auroraT.tex,
      uVP: refl ? M.mul(cam.vp, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])) : cam.vp,
      uR: cam.r, uU: cam.u, uF: cam.f, sR: fl(cam.r), sU: fl(cam.u), sF: fl(cam.f), uClip: refl ? 1 : 0, uLens: [cam.tw, cam.th, cam.sx, cam.sy],
      uColA: pal.a, uColB: pal.b, uWave: wave, uDim: dim, uVil: lerp(1.6, 34, clamp((cam.p[1] - 8) / 60, 0, 1)), uPx: 2 * cam.th / canvas.height, uShadow: W.shadow, uShadowR: W.shadowR,
    };
  }
  const BLEND = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); };
  const OPAQUE = () => { gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); };
  function snow(U, z0, z1, h) { P.snow.use(U, { uOff: windOff, uSplit: [z0, z1, 2 * cam.th / h, 0], uFocus: blur.focus, uCoc: blur.snow, uSnowT: snowT, uGlow: 1, uAtlas: atlas, uBox: [44, 26, 44], uNear: [14, 1, 1, 0] }); W.snow.draw(); }
  function nearSnow(U, h) { P.snow.use(U, { uOff: windOff, uSplit: [.9, 10, 2 * cam.th / h, 0], uFocus: blur.focus, uCoc: .05, uSnowT: snowT, uGlow: 11, uAtlas: atlas, uBox: [10, 6.5, 7.5], uNear: [4.4, 2.1, smooth(freeze * 1.3) * 1.25, 0] }); W.snow.draw(tier ? 420 : 300); }
  function world(refl) {
    const U = common(refl), t = refl ? R.refl : R.scene;
    t.bind(); OPAQUE(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const nearTree = cam.p[1] < 60;
    P.ground.use(U); W.ground.draw();
    if (!refl) { P.lake.use(U, { uRefl: R.refl.tex, uRes: [t.w, t.h] }); W.lake.draw(); }
    P.house.use(U, { uGift: [pal.orn.slice(0, 3), pal.orn.slice(3, 6), pal.orn.slice(6)].flat() }); W.houses.draw(); W.core.draw();
    if (nearTree) { walker.drawBodies(P.char, U); walker.drawSnowmen(P.char, U); }
    P.needle.use(U); W.needles.draw(refl ? undefined : undefined);
    P.pine.use(U); W.pines.draw(refl ? Math.round(W.pineCount * .4) : W.pineCount);
    if (nearTree) { P.orn.use(U, { uOrn: pal.orn }); W.orns.draw(); }
    P.sky.use(U, { uR: U.sR, uU: U.sU, uF: U.sF, uStars: 1 }); G.tri.draw();
    BLEND();
    if (!refl && nearTree) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -8); walker.drawMarks(P.mark, U); gl.disable(gl.POLYGON_OFFSET_FILL); }
    P.smoke.use(U); W.smoke.draw();
    if (nearTree) { P.flame.use(U); G.quad.draw(); }
    if (!refl && nearTree) walker.drawBits(P.bit, U);
    P.bulb.use(U); W.bulbs.draw();
    if (form[0] > 0 && form[1] < 1) {
      const land = asp > 1, wd = land ? 5.0 : Math.min(5.6, cam.tw * 33 * .86), o = land ? [10.2, 8.4, -1] : [0, 16.4, -1];
      P.text.use(U, { uTO: o, uTX: [wd, 0, 0], uTY: [0, wd, 0], uForm: form, uTintA: [.36, .44, .60], uTintB: pal.a.map((x) => x * 1.1) }); greet.draw();
    }
    if (fw.some((f) => f.t < 4.2)) {
      P.fire.use(U, { uFw: fw.flatMap((f) => [...f.p, f.t]), uFc: fw.flatMap((f) => [...f.c, f.k]), uH: Math.floor(time * 20) * .37 });
      gl.bindVertexArray(fireVAO); gl.drawArrays(gl.POINTS, 0, 8 * 9 * 190);
    }
    if (!refl) snow(U, 10, 60, t.h);
    gl.depthMask(true);
    if (!refl) t.resolve();
    return U;
  }
  const pass = (t, p, u) => { if (t) t.bind(); else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); } p.use(u); G.tri.draw(); };

  function render(poster) {
    pads.flush();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const fresh = !render.warm || poster; render.warm = true; // 极光是噪声采样，和前几帧混在一起就干净了
    if (!fresh) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, .10); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
    if (!poster) pass(auroraT, P.aurora, { uTime: time, uA: pal.au[0], uB: pal.au[1], uGain: 1, uN: tier ? 26 : 16 });
    gl.disable(gl.BLEND);
    if (cam.p[1] < 70) world(true);
    const U = world(false);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    // 背景散焦
    const k = smooth(blur.bg / .006);
    pass(R.quart, P.pre, { uT: R.scene.tex, uPxl: [1 / R.scene.w, 1 / R.scene.h] });
    if (k > 0) { pass(R.blur, P.bokeh, { uT: R.quart.tex, uR: [blur.bg / asp, blur.bg] }); pass(R.back, P.tent, { uT: R.blur.tex, uPxl: [1 / R.blur.w, 1 / R.blur.h] }); }
    pass(R.hdr, P.mix, { uT: R.scene.tex, uB: R.back.tex, uK: k, uDk: poster ? 1 : blur.dark });
    BLEND();
    if (iceTex && !(hero.k >= 1 && closeup < .02 && star > .99 && false)) {
      const amt = stage === 'grow' ? 1 : stage === 'title' ? .55 : 0, I = { uPos: hero.p, uRad: hero.rad };
      if (amt) { P.vapor.use(U, I, { uCol: M.mix([.55, .75, 1], pal.a, .25), uAmt: amt, uTip: grow }); W.vapor.draw(); }
      if (!(hero.k >= 1 && cam.f[2] > 0)) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        P.ice.use(U, I, { uRot: hero.m, uIce: iceTex, uBack: k > 0 ? R.back.tex : R.quart.tex, uRes: [R.hdr.w, R.hdr.h], uGrow: Math.max(grow, .018), uEmit: star * .95 * (1 - .96 * smooth(closeup)), uKey: lerp(1, .55, hero.k), uLod: hero.k > .5 ? 0 : -.35 });
        G.quad.draw(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
    }
    snow(U, stage === 'title' || stage === 'grow' || stage === 'done' || poster ? 2.2 : 1.1, 10, R.hdr.h);
    if (freeze > .01 && !poster && atlasReady) nearSnow(U, R.hdr.h);
    gl.disable(gl.BLEND); gl.depthMask(true);
    // 泛光
    let src = R.hdr; R.bloom.forEach((b, i) => { pass(b, P.down, { uT: src.tex, uPxl: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); src = b; });
    gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, .62); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    for (let i = R.bloom.length - 1; i > 0; i--) pass(R.bloom[i - 1], P.tent, { uT: R.bloom[i].tex, uPxl: [1 / R.bloom[i].w, 1 / R.bloom[i].h] });
    gl.disable(gl.BLEND);
    pass(null, P.final, { uT: R.hdr.tex, uB: R.bloom[0].tex, uTime: time, uBloom: .15, uFade: 1, uExp: exposure * lerp(1, .86, smooth(walkK)), uVig: .62, uRes: [canvas.width, canvas.height] });
  }
  G.quad = G.mesh({ attrs: [{ data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 }], count: 4, mode: gl.TRIANGLE_STRIP });

  /* ---------- 时间推进 ---------- */
  const growDur = clamp(5 + layers.length * 2.4, 9, 22), fallDur = calm ? 3 : 12.5;
  let pingAt = 0;
  function update(dt) {
    T += dt; time += dt * (1 - freeze * .97); snowT += dt * (1 - freeze);
    freeze += (freezeTo - freeze) * (1 - Math.exp(-dt * 5)); if (Math.abs(freezeTo - freeze) < .001) freeze = freezeTo;
    closeup = clamp(closeup + Math.sign(closeTo - closeup) * dt / 2.6, 0, 1); if (Math.abs(closeTo - closeup) < .01) closeup = closeTo;
    Sound.freeze(freeze);
    // 冰晶的转动
    const sp = Math.hypot(...spinV); if (sp > 1e-4) spinQ = M.qnorm(M.qmul(M.qaxis(M.norm(spinV), sp * dt), spinQ));
    if (!drag) { const d = Math.exp(-dt * 1.6); spinV = [spinV[0] * d, spinV[1] * d, lerp(.10, spinV[2], d)];
      if (['title', 'grow', 'done'].includes(stage)) { // 慢慢回到带一点倾斜的正面，好让光穿过去
        const n = M.qmat3(spinQ), nz = [n[6], n[7], n[8]], s = nz[2] < 0 ? -1 : 1, want = M.norm([.30 * Math.sin(time * .43), .34 * Math.cos(time * .31), 1]);
        const ax = M.cross(nz.map((x) => x * s), want); spinV = M.add(spinV, ax, dt * .9);
      } }
    if (stage === 'title') grow = .055 + .008 * Math.sin(time * 1.4);
    if (stage === 'grow') {
      grow = Math.max(grow, lerp(.055, 1, clamp(T / growDur, 0, 1)));
      let li = layers.findIndex((l) => grow < l.r1); if (li < 0) li = layers.length - 1;
      if (grow >= layers[0].r0 && li !== curLayer) {
        curLayer = li; const l = layers[li]; Sound.layer(li, seed % 5);
        charEls.forEach((e, i) => { e.classList.toggle('on', i === li); e.classList.toggle('past', i < li); });
        const a = $('air'); a.textContent = `${l.T.toFixed(1).replace('-', '−')} °C　过饱和 ${Math.round(l.H)}%　`; const b = document.createElement('b'); b.textContent = `长出${l.zh}`; a.append(b);
      }
      if (li >= 0 && charEls[li]) charEls[li].style.setProperty('--k', clamp((grow - layers[li].r0) / (layers[li].r1 - layers[li].r0), 0, 1));
      if (T > pingAt) { pingAt = T + .10 + Math.random() * .34; Sound.ping(.016 + Math.random() * .02); }
      if (T < pingAt - 1) pingAt = 0;
      if (T > growDur + .9) { charEls.forEach((e) => { e.classList.remove('on'); e.classList.add('past'); }); go('done'); }
    }
    if (stage === 'done' && T > 16) go('fall');
    if (stage === 'fall' && T >= fallDur) go('light');
    if (stage === 'light' && T > 4.6) go('greet');
    if (stage === 'greet') { form[0] = clamp(T / 4.2, 0, 1); form[1] = clamp((T - 9.2) / 3.4, 0, 1); form[2] = 1; if (T > 10.4) go('free'); }
    else if ((stage === 'free' || stage === 'walk') && form[1] < 1) form[1] = clamp(form[1] + dt / 3.4, 0, 1);
    wave = waveTo > wave ? Math.min(waveTo, wave + dt * .42) : waveTo;
    star += ((['light', 'greet', 'free', 'walk'].includes(stage) ? 1 : 0) - star) * (1 - Math.exp(-dt * 2.4));
    // 轨道镜头
    if (freeze > .5 && !dragging) yawV += (.16 - yawV) * dt * 1.5;
    yaw = clamp(yaw + yawV * dt, -1.02, 1.02); pitch = clamp(pitch + pitchV * dt, -.1, 1); const fr = Math.exp(-dt * 2.2); if (!dragging) { yawV *= fr; pitchV *= fr; }
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 4));
    wind[0] *= Math.exp(-dt * 1.1); wind[1] *= Math.exp(-dt * 1.1);
    const wk = 1 - freeze; windOff = [windOff[0] + (wind[0] + .28) * dt * wk, windOff[1] + wind[1] * dt * wk, windOff[2]];
    pulse.r += dt * 15; pulse.a *= Math.exp(-dt * .75);
    flash[0] *= Math.exp(-dt * 3.4); flash[1] *= Math.exp(-dt * 3.4); flash[2] *= Math.exp(-dt * 3.4);
    for (const f of fw) { f.t += dt * (1 - freeze * .985); if (!f.boomed && f.t > .95) { f.boomed = true; for (let i = 0; i < 3; i++) flash[i] += f.c[i] * .16 + .02; Sound.boom(clamp(f.p[0] / 25, -.8, .8), .12); } }
    walkK = clamp(walkK + Math.sign(walkTo - walkK) * dt / 2.6, 0, 1); if (Math.abs(walkTo - walkK) < .01) walkK = walkTo;
    penK = clamp(penK + Math.sign((pen ? 1 : 0) - penK) * dt / 1.1, 0, 1); if (Math.abs((pen ? 1 : 0) - penK) < .01) penK = pen ? 1 : 0;
    valley(dt);
    // 焦点
    const macro = ['title', 'grow', 'done'].includes(stage) ? 1 : stage === 'fall' ? 1 - smooth(T / fallDur / .42) : 0;
    blur.bg = Math.max(.040 * macro, .0115 * smooth(freeze), .016 * smooth(closeup)); blur.focus = Math.exp(lerp(Math.log(lerp(28, 3.4, smooth(freeze))), Math.log(3.2), smooth(closeup)));
    if (walkK > 0) blur.focus = lerp(blur.focus, 7, smooth(walkK));
    blur.snow = lerp(lerp(.075, .10, macro), .05, smooth(walkK)); blur.dark = lerp(1, .34, macro) * lerp(1, .42, smooth(closeup));
  }

  /* ---------- 手 ---------- */
  let drag = false, dragging = false, down = null, holdTimer = 0; const ptrs = new Map(); let pinch = 0;
  const isMacro = () => ['title', 'grow', 'done'].includes(stage) || closeup > .5;
  canvas.addEventListener('pointerdown', (e) => {
    Sound.start(); if (stage === 'walk') { walkDown(e); return; } ptrs.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* 合成事件没有指针 */ }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); down = null; clearTimeout(holdTimer); freezeTo = 0; return; }
    down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; drag = isMacro();
    if (stage === 'free' || stage === 'greet') holdTimer = setTimeout(() => { if (down && down.moved < 12 && !isMacro()) { freezeTo = 1; knows |= 1; $('card').classList.add('dim'); show('tip', false); } }, 260);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (stage === 'walk') { walkMove(e); return; }
    const o = ptrs.get(e.pointerId); if (!o) return;
    const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomTo = clamp(zoomTo * pinch / d, .42, 1.1); pinch = d; return; }
    if (!down) return; down.moved += Math.hypot(dx, dy);
    if (isMacro()) { spinV = [spinV[0] * .6 + dy * .10, spinV[1] * .6 + dx * .10, spinV[2]]; return; }
    if (stage !== 'free' && stage !== 'greet') return;
    if (down.moved > 12) { dragging = true; knows |= 4; }
    if (dragging) { const k = 2.6 / Math.min(vw, vh); yaw = clamp(yaw - dx * k * .55, -1.02, 1.02); pitch = clamp(pitch + dy * k * .5, -.1, 1); yawV = -dx * k * 5; pitchV = dy * k * 4; wind[0] = clamp(wind[0] + dx * .035, -7, 7); wind[1] = clamp(wind[1] - dy * .02, -3, 3); }
  });
  const up = (e) => {
    if (stick || gaze || (pen && pen.id !== null)) { walkUp(e); ptrs.delete(e.pointerId); return; }
    ptrs.delete(e.pointerId); clearTimeout(holdTimer); if (ptrs.size < 2) pinch = 0;
    const d = down; down = null; drag = dragging = false; if (freezeTo) { freezeTo = 0; $('card').classList.remove('dim'); return; }
    if (d && e.type === 'pointerup' && d.moved < 12 && performance.now() - d.t < 500) tap(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (stage === 'walk') { if (!pen) look.d = clamp(look.d * Math.exp(e.deltaY * .0009), .55, 2.2); return; } if (stage === 'free' && !closeTo) zoomTo = clamp(zoomTo * Math.exp(e.deltaY * .0009), .42, 1.1); }, { passive: false });
  function tap(x, y) {
    if (stage === 'title') { begin(); return; }
    if (stage === 'grow') { T = Math.min(growDur, T + growDur * .12); return; }
    if (stage !== 'free' && stage !== 'greet') return;
    if (closeTo) { setClose(0); return; }
    { const m = walker.me.p, a = project([m[0], m[1] + .8, m[2]]); if (stage === 'free' && a[2] > 0 && Math.hypot((a[0] * .5 + .5) * vw - x, (.5 - a[1] * .5) * vh - y) < 40) { enterValley(); return; } }
    const s = project(W.top), px = (s[0] * .5 + .5) * vw, py = (.5 - s[1] * .5) * vh;
    if (s[2] > 0 && Math.hypot(px - x, py - y) < 46) { setClose(1); return; }
    const d = rayAt(x, y), tp = project([0, 5, -1]), tx = (tp[0] * .5 + .5) * vw, bt = (.5 - project([0, 1, -1])[1] * .5) * vh;
    if (y > py && y < bt && Math.abs(x - tx) < (y - py) / (bt - py) * (bt - py) * .40 + 10) { nextPalette(); return; }
    if (d[1] > .02) {
      knows |= 2; const k = (-22 - cam.p[2]) / Math.min(d[2], -.25), p = M.add(cam.p, d, Math.min(k, 75)); p[1] = Math.max(p[1], 7); firework(p, Math.random() < .5);
    } else { const k = -(cam.p[1] - .1) / Math.min(d[1], -.01), p = M.add(cam.p, d, Math.min(k, 60)); addPulse(p[0], p[2], M.mix(pal.a, [1, 1, 1], .25), 1.3); Sound.chime(Math.floor(clamp((x / vw) * 7, 0, 6))); }
  }
  /* ---------- 走进雪谷 ---------- */
  const keys = new Set(); let stick = null, gaze = null, wantJump = false, speech = null;
  const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  function enterValley() {
    if (stage !== 'free' || closeTo || walkK > 0) return;
    Sound.start(); stage = 'walk'; document.body.dataset.stage = 'walk'; walkTo = 1; freezeTo = 0; zoomTo = 1; look = { y: Math.PI + .12, p: .20, d: 1, idle: 9 }; wcam = 5;
    show('card', false); show('enter', false); show('tip', false); $('btnBack').classList.add('show'); saveLabel('拍下来'); document.body.classList.toggle('touch', coarse);
    later(() => stage === 'walk' && tip(coarse ? '左手走路，右手看四周，点一下扔雪球' : 'W A S D 走路，拖动看四周，点一下扔雪球，空格跳', 7500), 2200);
  }
  function saveLabel(t) { const b = $('btnSave'); b.title = t; b.setAttribute('aria-label', t); }
  function leaveValley(quiet) {
    if (stage !== 'walk') return;
    endPen(); saveLabel('保存明信片');
    walker.halt(); keys.clear(); stick = gaze = null; $('stick').hidden = true; walkTo = 0; speech = null; stage = 'free'; document.body.dataset.stage = 'free';
    $('btnBack').classList.remove('show'); show('tip', false); if (quiet) return;
    $('btnSave').classList.add('show'); show('card', true); later(() => { if (stage === 'free') show('enter', true); }, 2600);
  }
  function speak(text, at, sec) { speech = { text, at, t: sec }; $('say').textContent = text; }
  /* ---------- 在雪上写字 ---------- */
  function startPen() {
    if (stage !== 'walk' || walkK < .8 || pen) return;
    const m = walker.me; if (m.air) return;
    if (walker.surf(m.p[0], m.p[2]).ice) { tip('冰上写不住字，去雪地里写吧'); return; }
    // 朝哪边写：从现在看的方向找起，挑一块又平又空的雪
    let best = null;
    for (const a of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) {
      const y = look.y + a, f = [Math.sin(y), Math.cos(y)], c = [m.p[0] + f[0] * 1.75 - f[1] * .5, m.p[2] + f[1] * 1.75 + f[0] * .5]; let bad = Math.abs(a) * .5;
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const x = c[0] - f[1] * i * 1.1 + f[0] * j * 1.3, z = c[1] + f[0] * i * 1.1 + f[1] * j * 1.3, s = walker.surf(x, z); if (s.ice) bad += 2.5; bad += Math.abs(s.y - m.p[1]) * .5; if (Math.hypot(x, z + 1) < 4.0 || Math.hypot(x - W.fire[0], z - W.fire[2]) < 1.2 || W.boxes.some((h) => Math.hypot(x - h.x, z - h.z) < 2.6) || walker.men.some((q) => Math.hypot(x - q.p[0], z - q.p[2]) < .9)) bad += 3; }
      for (const t of W.pineList) if (Math.hypot(t.x - c[0], t.z - c[1]) < t.r + 1.6) bad += 4;
      if (!best || bad < best.bad) best = { bad, y, c };
    }
    if (best.bad > 26) { tip('这里太挤了，换一块空的雪地吧'); return; }
    walker.halt(); keys.clear(); stick = gaze = null; $('stick').hidden = true; look.y = best.y;
    penC = [best.c[0], walker.surf(best.c[0], best.c[1]).y, best.c[1]]; pads.open(penC[0], penC[2]); pen = { id: null, r: .045, d: 0 };
    m.pen = penC.slice(); document.body.dataset.pen = '1'; penState(); tip(coarse ? '用手指在雪上写' : '按住鼠标，在雪上写', 4500);
  }
  function endPen() { if (!pen) return; penLift(); pen = null; walker.me.pen = null; walker.me.turn = undefined; pads.close(); delete document.body.dataset.pen; look.p = .62; look.idle = -2.5; show('tip', false); keepsake(); }
  const penState = () => { $('penUndo').disabled = $('penClear').disabled = !pads.count; };
  function penPoint(x, y) { // 视线和雪面的交点
    const d = rayAt(x, y); let h = penC[1], p = penC; if (d[1] > -.05) return null;
    for (let i = 0; i < 7; i++) { p = M.add(cam.p, d, (h - cam.p[1]) / d[1]); h = walker.surf(p[0], p[2]).y; }
    if (Math.max(Math.abs(p[0] - penC[0]), Math.abs(p[2] - penC[2])) > pads.half * .93 || walker.surf(p[0], p[2]).ice) return null; return [p[0], h, p[2]];
  }
  function penDown(e) {
    if (pen.id !== null || penK < .85) return; const p = penPoint(e.clientX, e.clientY); if (!p) return;
    pen.id = e.pointerId; pen.a = pen.b = p; pen.t = e.timeStamp; pen.r = .054; walker.me.pen = p; pads.begin(p[0], p[2], .056); walker.scratch(p); Sound.fx('write'); penState(); show('tip', false);
  }
  function penMove(e) {
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of list.length ? list : [e]) {
      const p = penPoint(q.clientX, q.clientY); if (!p) continue; const l = Math.hypot(p[0] - pen.b[0], p[2] - pen.b[2]); if (l < .014) continue;
      const v = l / Math.max(.004, (q.timeStamp - pen.t) / 1000); pen.t = q.timeStamp; const r0 = pen.r; pen.r += (lerp(.055, .036, clamp(v / 9, 0, 1)) - pen.r) * .3; // 写得快，笔画就细一点
      // 相邻两个中点之间走一段二次曲线，折线就圆顺了
      const A = M.mix(pen.a, pen.b, .5), B = M.mix(pen.b, p, .5), n = clamp(Math.ceil(l / .035), 1, 10);
      for (let i = 1; i <= n; i++) { const t = i / n, w = M.mix(M.mix(A, pen.b, t), M.mix(pen.b, B, t), t); pads.to(w[0], w[2], lerp(r0, pen.r, t)); }
      pen.a = pen.b; pen.b = p; walker.me.pen = p; walker.scratch(p); if ((pen.d += l) > .16) { pen.d = 0; Sound.fx('write'); }
    }
  }
  function penLift() { if (!pen || pen.id === null) return; pads.to(pen.b[0], pen.b[2], pen.r * .9); pads.end(); pen.id = null; penState(); keepsake(); }
  const onClick = (id, f) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); f(); });
  const penUndo = () => { if (pen && pen.id === null && pads.undo()) { Sound.fx('write'); penState(); keepsake(); } };
  onClick('penUndo', penUndo); onClick('penClear', () => { if (pads.clear()) { Sound.fx('roll'); penState(); keepsake(); } }); onClick('penDone', endPen);
  function makeSnowman() { if (stage !== 'walk' || walkK < .8) return; endPen(); const t = walker.build(); if (t) tip(t, 5000); }
  onClick('btnWrite', startPen); onClick('btnMan', makeSnowman);

  function walkDown(e) {
    if (pen) { penDown(e); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* 合成事件没有指针 */ } return; }
    const touch = e.pointerType === 'touch';
    if (touch && !stick && e.clientX < vw * .45 && e.clientY > vh * .35) { stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now(), moved: 0 }; const s = $('stick'); s.hidden = false; s.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; s.firstElementChild.style.transform = ''; }
    else if (!gaze) gaze = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* 合成事件没有指针 */ }
  }
  function walkMove(e) {
    if (pen) { if (e.pointerId === pen.id) penMove(e); return; }
    if (stick && e.pointerId === stick.id) {
      let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy); stick.moved = Math.max(stick.moved, l); if (l > 52) { dx *= 52 / l; dy *= 52 / l; }
      stick.dx = dx / 52; stick.dy = dy / 52; $('stick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (gaze && e.pointerId === gaze.id) {
      const dx = e.clientX - gaze.x, dy = e.clientY - gaze.y; gaze.x = e.clientX; gaze.y = e.clientY; gaze.moved += Math.hypot(dx, dy);
      if (gaze.moved > 8) { const k = 3.0 / Math.min(vw, vh); look.y += dx * k; look.p = clamp(look.p + dy * k * .8, -.42, 1.35); look.idle = 0; }
    }
  }
  function walkUp(e) {
    if (pen) { if (e.pointerId === pen.id) penLift(); return; }
    const g = stick && e.pointerId === stick.id ? stick : gaze && e.pointerId === gaze.id ? gaze : null; if (!g) return;
    if (g === stick) { stick = null; $('stick').hidden = true; } else gaze = null;
    if (e.type === 'pointerup' && stage === 'walk' && g.moved < 9 && performance.now() - g.t < 350) walker.throwAt(cam.p, rayAt(e.clientX, e.clientY));
  }
  function valley(dt) {
    const on = stage === 'walk' && walkK > .55; let x = 0, y = 0;
    if (on && !(knows & 8) && walker.me.ice > .9) { knows |= 8; tip(coarse ? '松手会一直滑，往回推是急停，跳起来会转身' : '松开按键会一直滑，反方向是急停，空格是转身跳', 6500); }
    if (on && !pen) { if (keys.has('f')) y++; if (keys.has('b')) y--; if (keys.has('r')) x++; if (keys.has('l')) x--; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (stick) { x = stick.dx; y = -stick.dy; } }
    const s = Math.sin(look.y), c = Math.cos(look.y), m = walker.me;
    walker.update(dt, { x: s * y - c * x, z: c * y + s * x, run: keys.has('run') || (stick && Math.hypot(x, y) > .92), jump: on && wantJump, on }); wantJump = false;
    look.idle += dt; const sp = Math.hypot(...m.v); if (pen) { if (speech && (speech.t -= dt) < 0) speech = null; return; }
    if (on && look.idle > 1.2 && sp > .8 && !gaze) { let d = (m.yaw - look.y) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; if (Math.abs(d) < 2.5) look.y += d * (1 - Math.exp(-dt * .9)); }
    if (m.goLie && look.idle > .4) look.p += (1.12 - look.p) * (1 - Math.exp(-dt * 1.6)); else if (on && sp > 1 && look.idle > 1.2) look.p += (.20 - look.p) * (1 - Math.exp(-dt * .7));
    if (speech && (speech.t -= dt) < 0) speech = null;
  }
  /* 名字、话和动作提示：DOM 文字跟着三维里的位置走 */
  const pin = (id, p, on) => {
    const el = $(id); let v = 0;
    if (on && p) { const a = project(p); if (a[2] > .3 && Math.abs(a[0]) < 1.1 && Math.abs(a[1]) < 1.1) { v = 1; const w = el.offsetWidth / 2 + 10, X = clamp((a[0] * .5 + .5) * vw, w, Math.max(w, vw - w)); el.style.transform = `translate(${X.toFixed(1)}px,${((.5 - a[1] * .5) * vh).toFixed(1)}px) translate(-50%,-100%)`; } }
    el.classList.toggle('on', !!v);
  };
  function labels() {
    const w = stage === 'walk' && walkK > .6, calmStage = stage === 'free' && !freezeTo && !closeTo && closeup < .1, m = walker.me, f = walker.pal, a = w && walker.action, up = (b) => [b.p[0], b.p[1] + lerp(1.60, .75, b.lie), b.p[2]];
    const mine = speech && w, near = f && Math.hypot(f.p[0] - cam.p[0], f.p[2] - cam.p[2]) < 24;
    pin('nameMe', up(m), (w && !pen && !(mine && speech.at()[0] === m.p[0])) || (calmStage && walkK === 0)); pin('nameFrom', f && up(f), f && w && near && !(mine && Math.abs(speech.at()[0] - f.p[0]) < .01));
    pin('say', speech && speech.at(), mine);
    const act = $('act'); if (a && act.dataset.t !== a.text) { act.dataset.t = a.text; act.lastElementChild.textContent = a.text; }
    if (document.body.classList.contains('touch')) act.classList.toggle('on', !!a); else pin('act', a && M.add(a.p, [0, mine ? .62 : a.p[1] > m.p[1] + 1.6 ? .32 : .1, 0]), !!a);
  }
  $('enter').addEventListener('click', enterValley);
  $('btnBack').addEventListener('click', () => leaveValley());
  $('act').addEventListener('click', () => walker.act());
  $('jump').addEventListener('pointerdown', (e) => { e.preventDefault(); wantJump = true; });
  addEventListener('blur', () => keys.clear());
  addEventListener('keyup', (e) => { if (KEY[e.code]) keys.delete(KEY[e.code]); });

  function setClose(v) { closeTo = v; $('card').classList.toggle('dim', !!v); if (v) { spinQ = [0, 0, 0, 1]; Sound.chime(4); } }
  function nextPalette() { palIdx = (palIdx + 1) % PALETTES.length; pal = PALETTES[palIdx]; wave = 0; waveTo = 1.4; addPulse(0, -1, pal.a, 1.2); Sound.chime(palIdx + 2); }
  function begin() { if (stage !== 'title') return; Sound.start(); if (!iceTex) { $('open').textContent = '云正在成形'; later(begin, 200); return; } $('open').textContent = '轻触，拆开'; $('btnMusic').classList.add('show'); go('grow'); }
  $('open').addEventListener('click', begin);
  $('drop').addEventListener('click', () => { Sound.start(); if (stage === 'done') go('fall'); });
  $('btnMusic').addEventListener('click', () => { const v = Sound.toggle(); $('btnMusic').classList.toggle('off', !v); $('btnMusic').setAttribute('aria-label', v ? '关闭声音' : '打开声音'); });
  $('btnAgain').addEventListener('click', restart);
  onClick('btnSave', () => (stage === 'walk' ? snap() : poster()));
  $('shotClose').addEventListener('click', () => { $('shot').hidden = true; });
  $('shot').addEventListener('click', (e) => { if (e.target === $('shot')) $('shot').hidden = true; });
  addEventListener('keydown', (e) => {
    if (pen && $('shot').hidden) {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); penUndo(); return; }
      if (['Escape', 'KeyQ', 'Enter'].includes(e.code) && !e.repeat && !e.ctrlKey && !e.metaKey) { e.preventDefault(); endPen(); return; }
      if (KEY[e.code] && KEY[e.code] !== 'run' && pen.id === null) endPen(); // 抬脚就走
    }
    if ($('shot').hidden && (stage === 'walk' || stage === 'free') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (KEY[e.code]) { e.preventDefault(); keys.add(KEY[e.code]); if (stage === 'free' && KEY[e.code] !== 'run') enterValley(); return; }
      if (stage === 'walk') {
        if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) wantJump = true; return; }
        if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); walker.act(); return; }
        if (e.code === 'KeyQ' && !e.repeat) { startPen(); return; }
        if (e.code === 'KeyR' && !e.repeat) { makeSnowman(); return; }
        if (e.code === 'KeyF' && !e.repeat) { const m = walker.me; walker.throwAt(M.add(m.p, [0, 1.3, 0]), M.norm([Math.sin(look.y), -.06, Math.cos(look.y)])); return; }
        if (e.code === 'Escape') { leaveValley(); return; }
      }
    }
    if (e.key === 'Escape') { $('shot').hidden = true; if (closeTo) setClose(0); }
    if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body) { if (stage === 'title') begin(); else if (stage === 'done') go('fall'); }
  });
  document.addEventListener('visibilitychange', () => { Sound.hidden(document.hidden); lastNow = 0; });

  /* ---------- 明信片：用同一套渲染器重新拍一张 ---------- */
  function poster() {
    const wkeep = walkK; walkK = 0;
    const keep = { yaw, pitch, zoom, closeup, freeze, stage, form: form.slice(), bg: blur.bg, focus: blur.focus, spinQ, prevCam, windOff, wave, star };
    yaw = pitch = 0; zoom = 1; closeup = 0; form[1] = 1; blur.bg = 0; blur.focus = 28; wave = 1.4; star = .10; spinQ = M.qaxis(M.norm([1, .5, 0]), -.30);
    targets(1080, 1440); camera(0);
    cam.fov = .86; cam.th = Math.tan(.43); cam.tw = cam.th * asp; const tgt = [0, 8.8, -1], f = M.norm(M.sub(tgt, cam.p)), r = M.norm(M.cross(f, [0, 1, 0])), u = M.cross(r, f);
    cam.f = f; cam.r = r; cam.u = u; cam.sx = 0; cam.vp = M.mul(M.persp(cam.fov, asp, .1, 900, 0, 0), M.view(cam.p, r, u, f));
    placeHero(1, true); render(true);
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1440; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0);
    ({ yaw, pitch, zoom, closeup, freeze, spinQ, prevCam, windOff, wave, star } = keep); keep.form.forEach((v, i) => { form[i] = v; }); blur.bg = keep.bg; blur.focus = keep.focus; walkK = wkeep;
    wantResize = true;
    const g = x.createLinearGradient(0, 1000, 0, 1440); g.addColorStop(0, 'rgba(4,8,20,0)'); g.addColorStop(.42, 'rgba(4,8,20,.74)'); g.addColorStop(1, 'rgba(4,8,20,.94)'); x.fillStyle = g; x.fillRect(0, 1000, 1080, 440);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.shadowColor = 'rgba(3,7,18,.9)'; x.shadowBlur = 16;
    const line = (t, s, y, col, w) => { x.font = `${w || 400} ${s}px ${FONT}`; x.fillStyle = col; x.fillText(t, 540, y); };
    line(`${who}，圣诞快乐`, 54, 1156, '#ffdca6', 600);
    x.font = `400 31px ${FONT}`; const rows = []; for (const para of msg.split('\n')) { let l = ''; for (const ch of para) { if (x.measureText(l + ch).width > 860) { rows.push(l); l = ch; } else l += ch; } if (l) rows.push(l); }
    const show4 = rows.slice(0, 4); if (rows.length > 4) show4[3] = show4[3].slice(0, -1) + '…';
    show4.forEach((l, i) => line(l, 31, 1216 + i * 48, '#eef4ff'));
    line([from && `—— ${from}`, `No.${serial}`, '2026 冬'].filter(Boolean).join('　'), 25, 1408, 'rgba(255,220,166,.9)');
    const url = c.toDataURL('image/jpeg', .93); $('shotImg').src = url; $('shotDl').href = url; $('shotDl').download = `${who}的雪.jpg`; $('shot').hidden = false;
  }

  /* 在雪谷里拍一张：就是眼前这一幕 */
  function snap() {
    render(); const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0);
    const s = Math.max(15, Math.min(c.width, c.height) * .026); x.font = `400 ${s}px ${FONT}`; x.textAlign = 'right'; x.shadowColor = 'rgba(3,7,18,.9)'; x.shadowBlur = s * .5; x.fillStyle = 'rgba(255,228,184,.92)';
    x.fillText([name && `${name}的雪谷`, '2026 冬'].filter(Boolean).join('　'), c.width - s * 1.3, c.height - s * 1.3);
    keys.clear(); Sound.fx('pop'); const url = c.toDataURL('image/jpeg', .93); $('shotImg').src = url; $('shotDl').href = url; $('shotDl').download = `${who}的雪谷.jpg`; $('shot').hidden = false;
  }

  /* ---------- 主循环 ---------- */
  let acc = 0, cnt = 0, lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  function step(dt) { if (wantResize) resize(); update(dt); const f = camera(dt); placeHero(f); render(); labels(); }
  function frame(now) {
    if (lost) return; requestAnimationFrame(frame);
    if (window.__hold) return;
    const raw = lastNow ? now - lastNow : 16; lastNow = now;
    step(Math.min(raw, 50) / 1000);
    if (raw < 200 && !document.hidden) { acc += raw; if (++cnt === 45) { const ms = acc / cnt; if (ms > 25 && scale > .5) { scale *= clamp(19 / ms, .7, .92); wantResize = true; } acc = cnt = 0; } }
  }
  requestAnimationFrame((n) => { frame(n); go('title'); $('veil').classList.add('off'); });

  /* 调试 / 截图用：停住主循环，跳到任意时刻 */
  window.__card = {
    fast(dt) { update(dt); placeHero(camera(dt)); }, walker, pads, keys, startPen, endPen, makeSnowman, snap, pen: () => pen, penAt: () => penC, look: (v) => Object.assign(look, v), enter: enterValley, leave: leaveValley, project,
    ready: () => !!iceTex && atlasReady, G, step, go, poster, tap, setClose, firework,
    seek(s, t, o) { window.__hold = true; ({ freezeTo: freezeTo = freezeTo, yaw = yaw, zoom = zoom } = o || {}); zoomTo = zoom; if (!['title', 'grow'].includes(s)) grow = 1; else grow = .018; if (['greet', 'free'].includes(s)) { wave = waveTo = 1.4; star = 1; } go(s); const n = Math.max(1, Math.round(t * 30)); for (let i = 0; i < n; i++) { if (wantResize) resize(); update(1 / 30); placeHero(camera(1 / 30)); } for (let i = 0; i < 24; i++) render(); gl.finish(); },
    bench(n) { const a = performance.now(); for (let i = 0; i < n; i++) { step(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } return (performance.now() - a) / n; },
    info: () => ({ stage, T: +T.toFixed(1), freeze: +freeze.toFixed(2), closeTo, yaw: +yaw.toFixed(2), palIdx, rockets: fw.filter((f) => f.t < 4).length, scale: +scale.toFixed(2), star: project(W.top).slice(0, 2).map((v, i) => Math.round((i ? .5 - v * .5 : v * .5 + .5) * (i ? vh : vw))), w: canvas.width, h: canvas.height, needles: W.needleCount, pines: W.pineCount, samples: G.samples, tier }),
  };
})();
