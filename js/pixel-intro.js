/* 像素风冬夜窗景开场动画：暖灯、热可可、可撸小猫、可切换彩灯、圣诞袜、擦霜与穿窗转场 */
(function (g) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const clamp01 = (x) => clamp(x, 0, 1);
  const easeInOut = (x) => {
    x = clamp01(x);
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  };

  function create(seed, pal) {
    const rnd = window.Snow ? window.Snow.rng((seed || 2026) ^ 0x51a7f3) : Math.random;
    const auA = (pal && pal.auA) || 'rgba(92,238,195,';
    const auB = (pal && pal.auB) || 'rgba(148,152,255,';

    const buf = document.createElement('canvas');
    const bx = buf.getContext('2d');
    const frostCv = document.createElement('canvas');
    const fx = frostCv.getContext('2d');

    let pw = 240, ph = 135;
    let drawRect = { x: 0, y: 0, w: 1, h: 1, scale: 1 };
    let win = { x: 0, y: 0, w: 0, h: 0 };

    // 状态：'idle' | 'zooming' | 'done'
    let state = 'idle';
    let zoomT = 0;
    const ZOOM_DUR = 1.45;
    let frostTotal = 1, frostCleared = 0;
    let clearedCells = new Uint8Array(0);
    let cellCols = 1, cellRows = 1;

    // 场景元素与互动状态
    let stars = [], snow = [], smokes = [], trees = [];
    let meteor = { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, cd: 3.5 };
    let catBlink = 0, nextBlink = 2.6;

    // 室内互动反馈
    let catHappy = 0;       // 摸猫后的开心倒计时
    let mugBoost = 0;       // 点热可可后的暖气爆发
    let lightMode = 0;      // 0 呼吸, 1 跑马灯, 2 暖金常亮
    let sockSwing = 0;      // 圣诞袜摇晃计时
    let fxParticles = [];   // 爱心 / 糖果 / 小星星 / 音符粒子
    let lampOn = true;      // 台灯 / 蜡烛开关
    let pointer = { x: -999, y: -999 };
    let idleT = 0, hintA = 0;

    // 没人动的时候，一只像素小手在窗上比划“擦一擦”
    const HAND = [
      '..XX.....',
      '.XWWX....',
      '.XWWX....',
      '.XWWXXX..',
      '.XWWXWWXX',
      'XXWWWWWWX',
      'XWWWWWWWX',
      'XWWWWWWWX',
      '.XWWWWWX.',
      '..XXXXX..',
    ];

    function lampRect() {
      const sillY = win.y + win.h;
      if (pw >= 180) {
        const lx = win.x + win.w + 15, ly = sillY - 12;
        return { x0: lx - 3, x1: lx + 11, y0: ly - 5, y1: ly + 13 };
      }
      const lx = win.x + win.w - 11;
      return { x0: lx - 1, x1: lx + 7, y0: sillY - 11, y1: sillY + 2 };
    }

    function pRect(ctx, x, y, w, h, col) {
      if (col) ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }

    function drawMiniHeart(ctx, x, y, col) {
      x = Math.round(x); y = Math.round(y);
      ctx.fillStyle = col;
      ctx.fillRect(x - 2, y - 1, 2, 1);
      ctx.fillRect(x + 1, y - 1, 2, 1);
      ctx.fillRect(x - 2, y, 5, 1);
      ctx.fillRect(x - 1, y + 1, 3, 1);
      ctx.fillRect(x, y + 2, 1, 1);
    }

    function initScene() {
      stars = [];
      for (let i = 0; i < 42; i++) {
        stars.push({
          x: win.x + 2 + Math.floor(rnd() * Math.max(4, win.w - 4)),
          y: win.y + 2 + Math.floor(rnd() * Math.max(4, win.h * 0.52)),
          ph: rnd() * TAU,
          sp: 1.2 + rnd() * 2.5,
          big: rnd() < 0.18,
          col: rnd() < 0.25 ? '#ffe7b3' : '#e4f0ff',
        });
      }

      snow = [];
      for (let i = 0; i < 56; i++) {
        const near = rnd() > 0.45;
        snow.push({
          x: win.x + rnd() * win.w,
          y: win.y + rnd() * win.h,
          vy: near ? 11 + rnd() * 8 : 5 + rnd() * 5,
          vx: -3 - rnd() * 4,
          ph: rnd() * TAU,
          near,
        });
      }

      smokes = [];
      trees = [];
      const treeCount = Math.max(7, Math.floor(win.w / 14));
      const houseX = win.x + Math.floor(win.w * 0.68);
      for (let i = 0; i < treeCount; i++) {
        const tx = win.x + Math.floor((i + 0.2 + rnd() * 0.6) * (win.w / treeCount));
        if (Math.abs(tx - houseX) < 12) continue;
        trees.push({
          x: tx,
          h: 11 + Math.floor(rnd() * 12),
          w: 7 + Math.floor(rnd() * 5),
          back: rnd() < 0.45,
        });
      }
      trees.sort((a, b) => (a.back === b.back ? 0 : a.back ? -1 : 1));
    }

    function resetFrost() {
      frostCv.width = win.w;
      frostCv.height = win.h;
      fx.clearRect(0, 0, win.w, win.h);

      for (let y = 0; y < win.h; y++) {
        for (let x = 0; x < win.w; x++) {
          const nx = (x / Math.max(1, win.w - 1)) * 2 - 1;
          const ny = (y / Math.max(1, win.h - 1)) * 2 - 1;
          const edge = Math.max(Math.abs(nx), Math.abs(ny));
          const corner = Math.sqrt(nx * nx + ny * ny);
          const n = ((x * 37 + y * 17) ^ (x * 13 - y * 29)) & 15;

          let a = 0.2 + edge * edge * 0.28 + (n / 15) * 0.08;
          if (corner > 1.08) a += 0.24;
          if (edge > 0.88 && ((x + y) % 3 === 0)) a += 0.16;
          a = clamp(a, 0.15, 0.78);
          fx.fillStyle = corner > 1.02 ? `rgba(225,240,255,${a.toFixed(2)})` : `rgba(198,222,250,${a.toFixed(2)})`;
          fx.fillRect(x, y, 1, 1);
        }
      }

      fx.fillStyle = 'rgba(240,248,255,0.85)';
      const drawCornerFrost = (ox, oy, sx, sy) => {
        const pts = [
          [1,1],[2,1],[3,1],[4,1],[1,2],[2,2],[5,2],[1,3],[3,3],[1,4],[2,4],[4,4],[6,3],[3,6],[1,5],[5,1],
          [7,2],[2,7],[4,5],[5,4]
        ];
        for (const [dx, dy] of pts) fx.fillRect(ox + dx * sx, oy + dy * sy, 1, 1);
      };
      drawCornerFrost(0, 0, 1, 1);
      drawCornerFrost(win.w - 1, 0, -1, 1);
      drawCornerFrost(0, win.h - 1, 1, -1);
      drawCornerFrost(win.w - 1, win.h - 1, -1, -1);

      cellCols = Math.ceil(win.w / 4);
      cellRows = Math.ceil(win.h / 4);
      clearedCells = new Uint8Array(cellCols * cellRows);
      frostTotal = cellCols * cellRows;
      frostCleared = 0;
    }

    function resize(W, H) {
      const portrait = H > W * 1.05;
      pw = portrait ? 148 : 240;
      ph = portrait ? 248 : 135;
      buf.width = pw;
      buf.height = ph;

      const scale = Math.max(W / pw, H / ph);
      const dw = pw * scale, dh = ph * scale;
      drawRect = { x: (W - dw) / 2, y: (H - dh) / 2, w: dw, h: dh, scale };

      if (portrait) {
        win = {
          x: Math.floor(pw * 0.14),
          y: Math.floor(ph * 0.16),
          w: Math.floor(pw * 0.72),
          h: Math.floor(ph * 0.48),
        };
      } else {
        win = {
          x: Math.floor(pw * 0.22),
          y: Math.floor(ph * 0.1),
          w: Math.floor(pw * 0.56),
          h: Math.floor(ph * 0.64),
        };
      }
      initScene();
      resetFrost();
    }

    function screenToPixel(clientX, clientY) {
      return {
        x: (clientX - drawRect.x) / drawRect.scale,
        y: (clientY - drawRect.y) / drawRect.scale,
      };
    }

    /* 检测点击到了窗内哪个互动物件：'cat' | 'mug' | 'lights' | 'sock' | 'window' | null */
    function hitTestProp(clientX, clientY) {
      const pt = screenToPixel(clientX, clientY);
      const sillY = win.y + win.h;

      // 1. 窗台小猫
      const catX = win.x + Math.floor(win.w * 0.52);
      const catY = sillY - 9;
      if (pt.x >= catX - 4 && pt.x <= catX + 19 && pt.y >= catY - 4 && pt.y <= sillY + 4) {
        return 'cat';
      }
      // 2. 热可可马克杯
      const mugX = win.x + 10;
      const mugY = sillY - 8;
      if (pt.x >= mugX - 3 && pt.x <= mugX + 13 && pt.y >= mugY - 5 && pt.y <= sillY + 4) {
        return 'mug';
      }
      // 3. 墙边圣诞袜
      if (win.x > 16) {
        const sx = win.x - 14, sy = win.y + 14;
        if (pt.x >= sx - 4 && pt.x <= sx + 10 && pt.y >= sy - 3 && pt.y <= sy + 13) {
          return 'sock';
        }
      }
      // 台灯 / 蜡烛
      const lr = lampRect();
      if (pt.x >= lr.x0 && pt.x <= lr.x1 && pt.y >= lr.y0 && pt.y <= lr.y1) {
        return 'lamp';
      }
      // 4. 窗顶彩灯串
      if (pt.x >= win.x && pt.x <= win.x + win.w && pt.y >= win.y - 3 && pt.y <= win.y + 10) {
        return 'lights';
      }
      // 5. 窗户玻璃区域
      if (pt.x >= win.x && pt.x <= win.x + win.w && pt.y >= win.y && pt.y <= win.y + win.h) {
        return 'window';
      }
      return null;
    }

    function interactProp(kind) {
      const sillY = win.y + win.h;
      if (kind === 'cat') {
        catHappy = 2.6;
        const catX = win.x + Math.floor(win.w * 0.52);
        const catY = sillY - 12;
        for (let i = 0; i < 3; i++) {
          fxParticles.push({
            type: 'heart',
            x: catX + 3 + (i - 1) * 4,
            y: catY - i * 2,
            vx: (i - 1) * 3,
            vy: -10 - i * 2,
            life: 0, max: 1.4,
            col: i === 1 ? '#ff7b89' : '#ffb3c1',
          });
        }
        return true;
      }
      if (kind === 'mug') {
        mugBoost = 2.2;
        const mugX = win.x + 14;
        const mugY = sillY - 10;
        for (let i = 0; i < 6; i++) {
          fxParticles.push({
            type: 'steam',
            x: mugX + (Math.random() - 0.5) * 6,
            y: mugY,
            vx: (Math.random() - 0.5) * 4,
            vy: -9 - Math.random() * 6,
            life: 0, max: 1.5,
            col: '#fff4e6',
          });
        }
        return true;
      }
      if (kind === 'lights') {
        lightMode = (lightMode + 1) % 3;
        for (let i = 0; i < 7; i++) {
          fxParticles.push({
            type: 'spark',
            x: win.x + (i + 0.5) * (win.w / 7),
            y: win.y + 6,
            vx: (Math.random() - 0.5) * 14,
            vy: 6 + Math.random() * 10,
            life: 0, max: 0.9,
            col: ['#ffd66b', '#ff7b7b', '#7ff0c2', '#8fd3ff'][i % 4],
          });
        }
        return true;
      }
      if (kind === 'sock') {
        sockSwing = 1.6;
        const sx = win.x - 11, sy = win.y + 14;
        const cols = ['#ff6b78', '#ffe07a', '#7cf0c4', '#ffffff'];
        for (let i = 0; i < 8; i++) {
          fxParticles.push({
            type: 'spark',
            x: sx, y: sy,
            vx: (Math.random() - 0.5) * 26,
            vy: -16 - Math.random() * 16,
            g: 36,
            life: 0, max: 1.1,
            col: cols[i % cols.length],
          });
        }
        return true;
      }
      if (kind === 'lamp') {
        lampOn = !lampOn;
        if (lampOn) {
          const lr = lampRect();
          for (let i = 0; i < 6; i++) {
            fxParticles.push({
              type: 'spark',
              x: (lr.x0 + lr.x1) / 2, y: lr.y0 + 4,
              vx: (Math.random() - 0.5) * 18,
              vy: -6 - Math.random() * 10,
              g: 20,
              life: 0, max: 0.8,
              col: i % 2 ? '#ffe49e' : '#fff6dc',
            });
          }
        }
        return true;
      }
      return false;
    }

    function setPointer(clientX, clientY) {
      pointer = screenToPixel(clientX, clientY);
    }
    function poke() {
      idleT = 0;
    }

    function wipe(clientX, clientY) {
      if (state !== 'idle') return { wiped: false, progress: 1, hitWindow: false };
      const pt = screenToPixel(clientX, clientY);
      const wx = pt.x - win.x, wy = pt.y - win.y;
      if (wx < -6 || wx > win.w + 6 || wy < -6 || wy > win.h + 6) {
        return { wiped: false, progress: frostCleared / frostTotal, hitWindow: false };
      }
      const rad = pw < 180 ? 11 : 13;
      fx.save();
      fx.globalCompositeOperation = 'destination-out';
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 <= rad * rad) {
            const px0 = Math.round(wx + dx), py0 = Math.round(wy + dy);
            if (px0 >= 0 && px0 < win.w && py0 >= 0 && py0 < win.h) {
              if (d2 < (rad - 2) * (rad - 2) || ((px0 + py0) & 1) === 0) {
                fx.fillStyle = 'rgba(0,0,0,0.88)';
                fx.fillRect(px0, py0, 1, 1);
              }
            }
          }
        }
      }
      fx.restore();

      let newly = 0;
      const c0 = clamp(Math.floor((wx - rad) / 4), 0, cellCols - 1);
      const c1 = clamp(Math.floor((wx + rad) / 4), 0, cellCols - 1);
      const r0 = clamp(Math.floor((wy - rad) / 4), 0, cellRows - 1);
      const r1 = clamp(Math.floor((wy + rad) / 4), 0, cellRows - 1);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const idx = r * cellCols + c;
          if (!clearedCells[idx]) {
            const cx = c * 4 + 2 - wx, cy = r * 4 + 2 - wy;
            if (cx * cx + cy * cy <= rad * rad) {
              clearedCells[idx] = 1;
              frostCleared++;
              newly++;
            }
          }
        }
      }
      return { wiped: newly > 0, progress: frostCleared / frostTotal, hitWindow: true };
    }

    function startZoom() {
      if (state === 'idle') {
        state = 'zooming';
        zoomT = 0;
      }
    }

    function reset() {
      state = 'idle';
      zoomT = 0;
      fxParticles = [];
      resetFrost();
    }

    function update(dt) {
      if (state === 'done') return;
      if (state === 'zooming') {
        zoomT += dt;
        if (zoomT >= ZOOM_DUR) {
          zoomT = ZOOM_DUR;
          state = 'done';
        }
      }

      if (state === 'idle') idleT += dt;
      hintA += ((state === 'idle' && idleT > 4.5 ? 1 : 0) - hintA) * Math.min(1, dt * 3);

      if (catHappy > 0) catHappy = Math.max(0, catHappy - dt);
      if (mugBoost > 0) mugBoost = Math.max(0, mugBoost - dt);
      if (sockSwing > 0) sockSwing = Math.max(0, sockSwing - dt);

      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const p = fxParticles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.g) p.vy += p.g * dt;
        if (p.life >= p.max) fxParticles.splice(i, 1);
      }

      for (const f of snow) {
        f.ph += dt * 1.8;
        f.x += (f.vx + Math.sin(f.ph) * 2.2) * dt;
        f.y += f.vy * dt;
        if (f.y > win.y + win.h) {
          f.y = win.y - 1;
          f.x = win.x + rnd() * win.w;
        }
        if (f.x < win.x - 2) f.x = win.x + win.w + 1;
      }

      const houseX = win.x + Math.floor(win.w * 0.68);
      const groundY = win.y + Math.floor(win.h * 0.82);
      if (Math.random() < dt * 1.6) {
        smokes.push({ x: houseX + 7, y: groundY - 12, vy: -4.5 - Math.random() * 2, vx: -1.5, life: 0, max: 3.4 });
      }
      for (let i = smokes.length - 1; i >= 0; i--) {
        const s = smokes[i];
        s.life += dt;
        s.y += s.vy * dt;
        s.x += (s.vx + Math.sin(s.life * 2.5) * 1.2) * dt;
        if (s.life >= s.max) smokes.splice(i, 1);
      }

      if (!meteor.active) {
        meteor.cd -= dt;
        if (meteor.cd <= 0) {
          meteor.active = true;
          meteor.x = win.x + win.w * (0.55 + Math.random() * 0.35);
          meteor.y = win.y + 4 + Math.random() * win.h * 0.16;
          meteor.vx = -44;
          meteor.vy = 18;
          meteor.life = 0;
        }
      } else {
        meteor.life += dt;
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        if (meteor.life > 0.75 || meteor.x < win.x) {
          meteor.active = false;
          meteor.cd = 6 + Math.random() * 6;
        }
      }

      if (catBlink > 0) catBlink = Math.max(0, catBlink - dt);
      else {
        nextBlink -= dt;
        if (nextBlink <= 0) {
          catBlink = 0.22;
          nextBlink = 2.8 + Math.random() * 3.5;
        }
      }
    }

    function drawOutdoor(t) {
      bx.save();
      bx.beginPath();
      bx.rect(win.x, win.y, win.w, win.h);
      bx.clip();

      const bands = ['#0a1126', '#0e1938', '#14254e', '#1c3363', '#274375'];
      const bh = Math.ceil(win.h / bands.length);
      for (let i = 0; i < bands.length; i++) pRect(bx, win.x, win.y + i * bh, win.w, bh + 1, bands[i]);

      for (let x = 0; x < win.w; x++) {
        const nx = x / win.w;
        const y0 = win.y + win.h * 0.22 + Math.sin(nx * 5.2 + t * 0.65) * 5 + Math.cos(nx * 2.7 - t * 0.35) * 3;
        const h1 = 6 + Math.sin(nx * 7 + t * 0.9) * 3;
        pRect(bx, win.x + x, y0, 1, h1, `${auA}0.24)`);
        pRect(bx, win.x + x, y0 - 3, 1, 4, `${auB}0.18)`);
        pRect(bx, win.x + x, y0 + 2, 1, 2, 'rgba(210,255,244,0.22)');
      }

      for (const s of stars) {
        const tw = 0.35 + 0.65 * Math.sin(t * s.sp + s.ph);
        bx.globalAlpha = tw;
        pRect(bx, s.x, s.y, 1, 1, s.col);
        if (s.big && tw > 0.72) {
          bx.globalAlpha = tw * 0.45;
          pRect(bx, s.x - 1, s.y, 3, 1, s.col);
          pRect(bx, s.x, s.y - 1, 1, 3, s.col);
        }
      }
      bx.globalAlpha = 1;

      const mx = win.x + Math.floor(win.w * 0.2), my = win.y + Math.floor(win.h * 0.16);
      pRect(bx, mx - 1, my - 1, 7, 7, 'rgba(255,236,184,0.14)');
      pRect(bx, mx + 1, my, 3, 1, '#fff3cf');
      pRect(bx, mx, my + 1, 2, 3, '#fff3cf');
      pRect(bx, mx + 1, my + 4, 3, 1, '#fff3cf');
      pRect(bx, mx + 2, my + 1, 1, 1, '#ffe49e');
      pRect(bx, mx + 2, my + 3, 1, 1, '#ffe49e');

      if (meteor.active) {
        for (let k = 0; k < 6; k++) {
          bx.globalAlpha = (1 - k / 6) * 0.9;
          pRect(bx, meteor.x + k * 2, meteor.y - k * 0.8, 1, 1, '#ffffff');
        }
        bx.globalAlpha = 1;
      }

      const groundY = win.y + Math.floor(win.h * 0.82);
      for (let x = 0; x < win.w; x++) {
        const m1 = Math.floor(14 + Math.sin(x * 0.055 + 0.6) * 7 + Math.sin(x * 0.12) * 3);
        pRect(bx, win.x + x, groundY - m1, 1, m1 + 10, '#18294c');
        const m2 = Math.floor(8 + Math.sin(x * 0.08 + 2.4) * 4 + Math.cos(x * 0.16) * 2);
        pRect(bx, win.x + x, groundY - m2, 1, m2 + 10, '#223862');
      }

      pRect(bx, win.x, groundY, win.w, win.y + win.h - groundY, '#9eb6db');
      pRect(bx, win.x, groundY, win.w, 2, '#d9e7fb');

      for (const tr of trees) {
        const base = groundY + (tr.back ? -1 : 2);
        const col = tr.back ? '#13243f' : '#0f2036';
        const snowCol = tr.back ? '#a9c1e3' : '#d6e5fa';
        for (let row = 0; row < tr.h; row++) {
          const rw = Math.max(1, Math.floor((row / tr.h) * tr.w));
          pRect(bx, tr.x - Math.floor(rw / 2), base - tr.h + row, rw, 1, col);
          if (row % 3 === 0 && row < tr.h - 2) {
            pRect(bx, tr.x - Math.floor(rw / 2), base - tr.h + row, Math.max(1, Math.floor(rw * 0.6)), 1, snowCol);
          }
        }
      }

      const hx = win.x + Math.floor(win.w * 0.68);
      const hy = groundY - 8;
      pRect(bx, hx + 6, hy - 5, 2, 5, '#4b3332');
      for (const s of smokes) {
        bx.globalAlpha = (1 - s.life / s.max) * 0.65;
        pRect(bx, s.x, s.y, s.life > 1.5 ? 2 : 1, 1, '#dbe8ff');
      }
      bx.globalAlpha = 1;
      pRect(bx, hx, hy, 11, 8, '#4a312c');
      for (let r = 0; r < 5; r++) {
        pRect(bx, hx - 2 + r, hy - r, 15 - r * 2, 1, r < 2 ? '#e4effe' : '#c6dbf7');
      }
      const flicker = 0.85 + 0.15 * Math.sin(t * 7.5);
      pRect(bx, hx + 2, hy + 2, 3, 3, flicker > 0.9 ? '#ffe28a' : '#ffbf59');
      pRect(bx, hx + 7, hy + 2, 2, 3, '#ffbf59');
      pRect(bx, hx + 1, groundY, 9, 2, 'rgba(255,204,112,0.34)');

      for (const f of snow) {
        bx.globalAlpha = f.near ? 0.92 : 0.55;
        pRect(bx, f.x, f.y, 1, 1, '#eef5ff');
      }
      bx.globalAlpha = 1;

      bx.globalAlpha = 0.08;
      for (let i = 0; i < 18; i++) {
        pRect(bx, win.x + 8 + i, win.y + 4 + i, 2, 1, '#ffffff');
        pRect(bx, win.x + 14 + i, win.y + 4 + i, 1, 1, '#ffffff');
      }
      bx.globalAlpha = 1;

      bx.drawImage(frostCv, win.x, win.y);
      bx.restore();
    }

    function drawIndoor(t) {
      const sillY = win.y + win.h;

      const drawWallRect = (x, y, w, h) => {
        if (w <= 0 || h <= 0) return;
        pRect(bx, x, y, w, h, '#24171d');
        bx.fillStyle = '#2d1c22';
        for (let gx = Math.floor(x); gx < x + w; gx += 6) {
          bx.fillRect(gx, Math.floor(y), 1, Math.ceil(h));
        }
      };
      drawWallRect(0, 0, pw, win.y);
      drawWallRect(0, win.y, win.x, win.h);
      drawWallRect(win.x + win.w, win.y, pw - (win.x + win.w), win.h);
      drawWallRect(0, sillY, pw, ph - sillY);

      const fw = 4;
      pRect(bx, win.x - fw, win.y - fw, win.w + fw * 2, fw, '#4c3029');
      pRect(bx, win.x - fw, win.y, fw, win.h, '#4c3029');
      pRect(bx, win.x + win.w, win.y, fw, win.h, '#4c3029');
      pRect(bx, win.x - 1, win.y - 1, win.w + 2, 1, '#6f483b');
      pRect(bx, win.x - 1, win.y, 1, win.h, '#6f483b');
      pRect(bx, win.x + win.w, win.y, 1, win.h, '#37211d');
      const midX = win.x + Math.floor(win.w / 2);
      const barY = win.y + Math.floor(win.h * 0.36);
      pRect(bx, midX - 1, win.y, 2, win.h, '#462b25');
      pRect(bx, midX - 1, win.y, 1, win.h, '#623e33');
      pRect(bx, win.x, barY, win.w, 2, '#462b25');
      pRect(bx, win.x, barY, win.w, 1, '#623e33');

      // 窗顶圣诞彩灯（支持 3 种闪烁模式）
      const bulbCols = ['#ffd66b', '#ff7b7b', '#7ff0c2', '#8fd3ff'];
      const bulbCount = Math.max(7, Math.floor(win.w / 13));
      for (let i = 0; i < bulbCount; i++) {
        const u = (i + 0.5) / bulbCount;
        const bx0 = win.x + Math.floor(u * win.w);
        const sag = Math.floor(Math.sin(u * Math.PI) * 5);
        const by0 = win.y + 1 + sag;
        if (i < bulbCount - 1) {
          const nu = (i + 1.5) / bulbCount;
          const bx1 = win.x + Math.floor(nu * win.w);
          const by1 = win.y + 1 + Math.floor(Math.sin(nu * Math.PI) * 5);
          pRect(bx, (bx0 + bx1) / 2, (by0 + by1) / 2, Math.abs(bx1 - bx0) * 0.6, 1, '#2a1c1a');
        }
        const col = lightMode === 2 ? '#ffe082' : bulbCols[i % bulbCols.length];
        let glowOn = 0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.4);
        if (lightMode === 1) {
          glowOn = ((Math.floor(t * 5) + i) % 3 === 0) ? 1 : 0.22;
        } else if (lightMode === 2) {
          glowOn = 0.85 + 0.15 * Math.sin(t * 3 + i);
        }
        bx.globalAlpha = glowOn * 0.34;
        pRect(bx, bx0 - 2, by0 - 1, 5, 5, col);
        bx.globalAlpha = 0.45 + glowOn * 0.55;
        pRect(bx, bx0, by0 + 1, 1, 2, col);
        pRect(bx, bx0, by0 + 1, 1, 1, '#ffffff');
      }
      bx.globalAlpha = 1;

      // 暖色窗台
      pRect(bx, win.x - 10, sillY, win.w + 20, 4, '#6e4738');
      pRect(bx, win.x - 10, sillY, win.w + 20, 1, '#94624c');
      pRect(bx, win.x - 8, sillY + 4, win.w + 16, 3, '#3c241f');

      const lampX = pw < 180 ? win.x + win.w - 11 : win.x + win.w + 15;
      const lampY = sillY - 12;
      const warmPulse = 0.88 + 0.12 * Math.sin(t * 5.2);
      if (lampOn) {
        const lg = bx.createRadialGradient(lampX + 3, lampY + 2, 1, lampX + 3, lampY + 2, 46);
        lg.addColorStop(0, `rgba(255,198,108,${0.34 * warmPulse})`);
        lg.addColorStop(0.5, `rgba(255,152,78,${0.14 * warmPulse})`);
        lg.addColorStop(1, 'rgba(255,140,60,0)');
        bx.fillStyle = lg;
        bx.fillRect(0, 0, pw, ph);
      }

      if (pw >= 180) {
        pRect(bx, lampX + 1, lampY + 10, 6, 2, '#5a3a2e');
        pRect(bx, lampX + 3, lampY + 4, 2, 6, '#876048');
        pRect(bx, lampX - 1, lampY - 2, 10, 6, lampOn ? '#f4b961' : '#8a6a4a');
        pRect(bx, lampX, lampY - 3, 8, 1, lampOn ? '#ffe49e' : '#a5845e');
        pRect(bx, lampX + 1, lampY + 3, 6, 2, lampOn ? '#fff2c4' : '#6e5440');
      } else {
        pRect(bx, lampX + 1, sillY - 5, 4, 5, '#f2e6d8');
        if (lampOn) {
          pRect(bx, lampX + 2, sillY - 7, 2, 2, '#ffd56b');
          pRect(bx, lampX + 2, sillY - 8 - (Math.sin(t * 9) > 0 ? 1 : 0), 1, 2, '#fff7cc');
        } else {
          pRect(bx, lampX + 2, sillY - 6, 1, 1, '#3a2a22');
          // 熄灭后的一缕青烟
          const k = (t * 0.6) % 1;
          bx.globalAlpha = 0.5 * (1 - k);
          pRect(bx, lampX + 2 + Math.round(Math.sin(k * 9)), sillY - 8 - Math.floor(k * 8), 1, 1, '#c9d4e6');
          bx.globalAlpha = 1;
        }
      }

      // 热可可马克杯
      const mugX = win.x + 10;
      const mugY = sillY - 8;
      pRect(bx, mugX, mugY, 8, 8, '#c94c4c');
      pRect(bx, mugX + 1, mugY + 2, 6, 2, '#f4e8dc');
      pRect(bx, mugX + 2, mugY + 3, 1, 1, '#c94c4c');
      pRect(bx, mugX + 5, mugY + 3, 1, 1, '#c94c4c');
      pRect(bx, mugX + 8, mugY + 2, 2, 4, '#a63838');
      pRect(bx, mugX + 8, mugY + 3, 1, 2, '#24171d');
      pRect(bx, mugX + 1, mugY, 6, 1, '#543026');
      const steamSpeed = mugBoost > 0 ? 1.4 : 0.7;
      for (let s = 0; s < 3; s++) {
        const phase = (t * steamSpeed + s * 0.33) % 1;
        const sy = mugY - 2 - Math.floor(phase * (mugBoost > 0 ? 15 : 11));
        const sx = mugX + 2 + s * 2 + Math.round(Math.sin(phase * 6 + s) * 1.2);
        bx.globalAlpha = Math.sin(phase * Math.PI) * (mugBoost > 0 ? 0.9 : 0.65);
        pRect(bx, sx, sy, 1, 2, '#f5efe6');
      }
      bx.globalAlpha = 1;

      // 窗台小猫（被摸时会开心眯眼+快速摇尾巴）
      const catX = win.x + Math.floor(win.w * 0.52);
      const catY = sillY - 9;
      const breath = Math.sin(t * (catHappy > 0 ? 5.2 : 2.1)) > 0.35 ? -1 : 0;
      const tailWag = Math.round(Math.sin(t * (catHappy > 0 ? 7.5 : 1.9)) * 2);
      pRect(bx, catX + 13, catY + 6, 3, 2, '#e28f48');
      pRect(bx, catX + 15, catY + 4 + tailWag, 2, 3, '#e28f48');
      pRect(bx, catX + 16, catY + 3 + tailWag, 1, 1, '#fff3e2');
      pRect(bx, catX + 2, catY + 3 + breath, 12, 6 - breath, '#e8964f');
      pRect(bx, catX + 4, catY + 2 + breath, 8, 2, '#f0a660');
      pRect(bx, catX + 6, catY + 3 + breath, 2, 2, '#c56e32');
      pRect(bx, catX + 10, catY + 3 + breath, 2, 2, '#c56e32');
      pRect(bx, catX + 1, catY + 7, 3, 2, '#fff4e6');
      pRect(bx, catX - 1, catY + 1, 6, 5, '#eea058');
      pRect(bx, catX - 1, catY - 1, 2, 2, '#d9813b');
      pRect(bx, catX + 3, catY - 1, 2, 2, '#d9813b');
      pRect(bx, catX, catY, 1, 1, '#f7b5b5');
      pRect(bx, catX + 3, catY, 1, 1, '#f7b5b5');
      pRect(bx, catX, catY + 4, 4, 2, '#fff4e6');
      if (catHappy > 0 || catBlink > 0) {
        // 开心眯眯眼 ^ ^
        pRect(bx, catX, catY + 3, 2, 1, '#3b241c');
        pRect(bx, catX + 3, catY + 3, 1, 1, '#3b241c');
        if (catHappy > 0) {
          pRect(bx, catX - 1, catY + 4, 1, 1, '#ff9aa8');
          pRect(bx, catX + 4, catY + 4, 1, 1, '#ff9aa8');
        }
      } else {
        // 眼珠跟着指针转
        const lookX = pointer.x < catX - 8 ? -1 : pointer.x > catX + 12 ? 1 : 0;
        const lookY = pointer.y > -900 && pointer.y < catY - 10 ? -1 : 0;
        if (lampOn) {
          pRect(bx, catX + lookX, catY + 2 + lookY, 1, 2, '#2d1c16');
          pRect(bx, catX + 3 + lookX, catY + 2 + lookY, 1, 2, '#2d1c16');
          pRect(bx, catX + lookX, catY + 2 + lookY, 1, 1, '#ffe9b8');
        } else {
          // 关灯后，猫眼在暗处发光
          bx.globalAlpha = 0.28 + 0.12 * Math.sin(t * 3);
          for (const ex of [catX + lookX, catX + 3 + lookX]) {
            pRect(bx, ex - 1, catY + 2 + lookY, 1, 2, '#d4ff6a');
            pRect(bx, ex + 1, catY + 2 + lookY, 1, 2, '#d4ff6a');
            pRect(bx, ex, catY + 1 + lookY, 1, 1, '#d4ff6a');
          }
          bx.globalAlpha = 1;
          pRect(bx, catX + lookX, catY + 2 + lookY, 1, 2, '#e8ff9a');
          pRect(bx, catX + 3 + lookX, catY + 2 + lookY, 1, 2, '#e8ff9a');
        }
      }

      // 墙边小圣诞袜（点击会轻轻左右晃动）
      if (win.x > 16) {
        const swing = sockSwing > 0 ? Math.round(Math.sin(sockSwing * 18) * 1.6) : 0;
        const sx = win.x - 14 + swing, sy = win.y + 14;
        pRect(bx, sx, sy, 6, 2, '#f4efe6');
        pRect(bx, sx + 1, sy + 2, 4, 6, '#c83e46');
        pRect(bx, sx - 1, sy + 6, 6, 3, '#c83e46');
        pRect(bx, sx - 1, sy + 7, 2, 2, '#f4efe6');
      }

      // 室内互动粒子（爱心、热气、糖果火花）
      for (const p of fxParticles) {
        const a = Math.sin(clamp01(p.life / p.max) * Math.PI);
        bx.globalAlpha = a;
        if (p.type === 'heart') {
          drawMiniHeart(bx, p.x, p.y, p.col);
        } else if (p.type === 'steam') {
          pRect(bx, p.x, p.y, 2, 2, p.col);
        } else {
          pRect(bx, p.x, p.y, 1, 1, p.col);
        }
      }
      bx.globalAlpha = 1;

      // 关灯：屋里暗下来，只剩窗外的雪光
      if (!lampOn) {
        const dark = 'rgba(4,6,18,0.62)';
        pRect(bx, 0, 0, pw, win.y, dark);
        pRect(bx, 0, win.y, win.x, win.h, dark);
        pRect(bx, win.x + win.w, win.y, pw - win.x - win.w, win.h, dark);
        pRect(bx, 0, sillY, pw, ph - sillY, dark);
        pRect(bx, win.x - 6, sillY, win.w + 12, 3, 'rgba(150,190,255,0.16)');
        // 地板上一道淡淡的窗光，越远越淡、越宽
        const beamH = Math.min(34, ph - sillY - 7);
        for (let r = 0; r < beamH; r++) {
          const k = r / beamH;
          bx.globalAlpha = 0.09 * (1 - k);
          const spread = Math.floor(r * 0.5);
          for (let xx = win.x + 6 - spread; xx < win.x + win.w - 6 + spread; xx++) {
            if (((xx + r) & 1) === 0 || k < 0.3) pRect(bx, xx, sillY + 7 + r, 1, 1, '#a9c8ff');
          }
        }
        bx.globalAlpha = 1;
      }
    }

    function drawHand(t) {
      if (hintA < 0.02 || state !== 'idle') return;
      const cyc = (t * 0.5) % 1;
      const fx = (c) => win.x + win.w * (0.5 + Math.sin(c * TAU) * 0.2);
      const fy = (c) => win.y + win.h * 0.6 + Math.cos(c * TAU * 2) * 2;
      // 指尖后面拖一小串亮点
      for (let k = 1; k <= 5; k++) {
        bx.globalAlpha = hintA * (0.5 - k * 0.08);
        pRect(bx, fx(cyc - k * 0.018), fy(cyc - k * 0.018), 1, 1, '#ffffff');
      }
      const ox = Math.round(fx(cyc)) - 2, oy = Math.round(fy(cyc));
      bx.globalAlpha = hintA * 0.92;
      for (let r = 0; r < HAND.length; r++) {
        for (let c = 0; c < HAND[r].length; c++) {
          const ch = HAND[r][c];
          if (ch === '.') continue;
          pRect(bx, ox + c, oy + r, 1, 1, ch === 'X' ? '#2a1c1a' : '#fff6e6');
        }
      }
      bx.globalAlpha = 1;
    }

    function render(mainCtx, W, H, t) {
      if (state === 'done') return;
      bx.clearRect(0, 0, pw, ph);
      drawOutdoor(t);
      drawIndoor(t);
      drawHand(t);

      const zp = state === 'zooming' ? easeInOut(zoomT / ZOOM_DUR) : 0;
      const scaleMul = 1 + zp * 2.75;
      const alpha = state === 'zooming' ? 1 - easeInOut(clamp01((zoomT / ZOOM_DUR - 0.15) / 0.85)) : 1;

      const focusX = drawRect.x + (win.x + win.w / 2) * drawRect.scale;
      const focusY = drawRect.y + (win.y + win.h / 2) * drawRect.scale;

      mainCtx.save();
      mainCtx.globalAlpha = clamp01(alpha);
      mainCtx.imageSmoothingEnabled = false;
      mainCtx.translate(focusX, focusY);
      mainCtx.scale(scaleMul, scaleMul);
      mainCtx.translate(-focusX, -focusY);
      mainCtx.drawImage(buf, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
      mainCtx.restore();
    }

    return {
      resize, update, render, wipe, hitTestProp, interactProp,
      startZoom, reset, setPointer, poke,
      isActive: () => state !== 'done',
      isIdle: () => state === 'idle',
      getZoomProgress: () => (state === 'zooming' ? clamp01(zoomT / ZOOM_DUR) : state === 'done' ? 1 : 0),
      getWindowCenterScreen: () => ({
        x: drawRect.x + (win.x + win.w / 2) * drawRect.scale,
        y: drawRect.y + (win.y + win.h / 2) * drawRect.scale,
      }),
      getMetrics: () => ({ pw, ph, drawRect }),
    };
  }

  g.PixelIntro = { create };
})(window);
