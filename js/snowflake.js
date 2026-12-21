/* 独一无二的冰晶雪花生成器（支持高清与 16-bit 像素冰晶渲染） */
(function (g) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);

  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (const ch of String(s)) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return h >>> 0;
  }

  function rng(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const seedOf = (name) => hashStr('xmas2026|' + String(name).trim());

  function serialOf(seed) {
    const h = (seed >>> 0).toString(16).toUpperCase().padStart(8, '0');
    return h.slice(0, 4) + '·' + h.slice(4);
  }

  function makeCrystal(seed) {
    const r = rng(seed);
    const c = {};
    c.hue = 194 + r() * 34;
    c.accentHue = c.hue + (r() < 0.5 ? -16 : 22);
    c.armW = 0.02 + r() * 0.018;
    c.style = ['dendrite', 'fern', 'plate', 'starburst'][Math.floor(r() * 4)];

    const coreR = (c.style === 'plate' ? 0.2 : 0.13) + r() * 0.1;
    c.core = {
      r: coreR,
      innerR: coreR * (0.45 + r() * 0.25),
      type: ['hex', 'star', 'doubleHex', 'flower'][Math.floor(r() * 4)],
      ring: r() < 0.55,
      rot: r() < 0.5 ? 0 : Math.PI / 6,
    };

    const count = c.style === 'fern' ? 4 + Math.floor(r() * 2) : 3 + Math.floor(r() * 3);
    c.branches = [];
    let t = coreR + 0.05 + r() * 0.05;
    for (let i = 0; i < count && t < 0.88; i++) {
      const room = 1 - t;
      const envelope = Math.sin(clamp01((t - 0.12) / 0.8) * Math.PI * 0.85 + 0.25);
      const baseLen = (c.style === 'fern' ? 0.24 : 0.19) + r() * 0.21;
      const len = Math.min(room * 0.92, baseLen * (0.65 + 0.55 * envelope));
      const ang = (r() < 0.8 ? 60 : 48 + r() * 22) * Math.PI / 180;
      const b = {
        t,
        len,
        ang,
        w: c.armW * (0.5 + r() * 0.34),
        plate: c.style === 'plate' ? r() < 0.65 : r() < 0.32,
        gem: r() < 0.4,
        subs: [],
      };
      const maxSubs = c.style === 'fern' ? 2 : 2;
      const ns = len > 0.16 && r() < 0.68 ? 1 + Math.floor(r() * maxSubs) : 0;
      for (let j = 0; j < ns; j++) {
        b.subs.push({
          t: 0.3 + ((j + 0.35 + r() * 0.3) / (ns + 0.4)) * 0.54,
          len: len * (0.24 + r() * 0.24),
        });
      }
      c.branches.push(b);
      t += ((0.82 - coreR) / count) * (0.72 + r() * 0.45);
    }

    c.midPlate = c.style === 'plate' || r() < 0.4 ? { t: 0.42 + r() * 0.26, sz: 0.05 + r() * 0.04 } : null;
    c.tip = ['diamond', 'hexplate', 'trident', 'crown'][Math.floor(r() * 4)];
    c.tipSize = 0.065 + r() * 0.055;
    c.sparkles = [];
    for (let i = 0; i < 6; i++) {
      c.sparkles.push({
        arm: i,
        t: 0.38 + r() * 0.56,
        ph: r() * TAU,
        sp: 2.0 + r() * 2.4,
        sz: 0.05 + r() * 0.04,
      });
    }
    return c;
  }

  /* ---------- 像素画原语：Bresenham 直线、像素圆、像素十字星芒 ---------- */
  function pxDot(ctx, x, y, col) {
    if (col) ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }

  function pxLine(ctx, x0, y0, x1, y1, col, thick) {
    if (col) ctx.fillStyle = col;
    x0 = Math.round(x0); y0 = Math.round(y0);
    x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const w = thick ? 2 : 1;
    for (;;) {
      ctx.fillRect(x0, y0, w, w);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function drawPixelSparkle(ctx, x, y, r, col, alpha) {
    if (alpha !== undefined && alpha <= 0.05) return;
    x = Math.round(x); y = Math.round(y);
    r = Math.max(1, Math.round(r));
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    ctx.fillStyle = col || '#ffffff';
    ctx.fillRect(x, y, 1, 1);
    for (let i = 1; i <= r; i++) {
      ctx.globalAlpha = (alpha !== undefined ? alpha : 1) * (1 - i / (r + 1.2));
      ctx.fillRect(x - i, y, 1, 1);
      ctx.fillRect(x + i, y, 1, 1);
      ctx.fillRect(x, y - i, 1, 1);
      ctx.fillRect(x, y + i, 1, 1);
    }
    ctx.restore();
  }

  /* 16-bit 像素冰晶绘制：直接画在低分辨率像素画布的 (cx, cy) 上 */
  function drawPixelCrystal(ctx, c, cx, cy, R, p, opt) {
    opt = opt || {};
    const rot = opt.rot || 0;
    const lr = (p - 0.05) / 0.6;
    const tp = easeOut((lr - 1) / 0.35);
    const cp = easeOut(p / 0.22);

    const colGlow = `hsla(${c.hue},92%,66%,0.36)`;
    const colRim = `hsl(${c.hue},86%,74%)`;
    const colBody = `hsl(${c.hue},72%,88%)`;
    const colCore = '#ffffff';

    const pt = (armIdx, lx, ly) => {
      const a = rot + armIdx * Math.PI / 3;
      const ca = Math.cos(a), sa = Math.sin(a);
      return [cx + lx * ca - ly * sa, cy + lx * sa + ly * ca];
    };

    // 1. 像素柔和冰蓝底晕（多层阶梯方圆）
    if (opt.halo && lr > 0.05) {
      const hr = Math.round(R * clamp01(lr) * 1.05);
      ctx.save();
      ctx.fillStyle = `hsla(${c.hue},95%,70%,0.12)`;
      for (let dy = -hr; dy <= hr; dy++) {
        const span = Math.floor(Math.sqrt(Math.max(0, hr * hr - dy * dy)));
        if (span > 0 && ((dy & 1) === 0 || hr < 18)) {
          ctx.fillRect(Math.round(cx - span), Math.round(cy + dy), span * 2, 1);
        }
      }
      ctx.restore();
    }

    // 2. 两遍绘制：先画冷蓝像素外廓，再画冰白亮芯
    const passes = R >= 14 ? [
      { col: colGlow, thick: true, offset: 0 },
      { col: colRim, thick: false, offset: 0 },
    ] : [
      { col: colRim, thick: false, offset: 0 },
    ];

    if (lr > 0) {
      const L = clamp01(lr) * R;
      for (const pass of passes) {
        for (let k = 0; k < 6; k++) {
          const [x0, y0] = pt(k, 0, 0);
          const [x1, y1] = pt(k, L, 0);
          pxLine(ctx, x0, y0, x1, y1, pass.col, pass.thick && R > 22);

          // 侧枝
          for (const b of c.branches) {
            if (lr <= b.t) continue;
            const gp = easeOut((lr - b.t) / 0.28);
            const bl = b.len * gp * R;
            const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
            const bx0 = b.t * R;
            for (const s of [1, -1]) {
              const [p0x, p0y] = pt(k, bx0, 0);
              const [p1x, p1y] = pt(k, bx0 + ca * bl, s * sa * bl);
              pxLine(ctx, p0x, p0y, p1x, p1y, pass.col, false);

              if (!pass.thick && b.gem && gp > 0.72 && R >= 16) {
                pxDot(ctx, p1x, p1y, colCore);
              }
              if (R >= 22) {
                for (const sb of b.subs) {
                  if (gp <= sb.t) continue;
                  const sg = easeOut((gp - sb.t) / 0.38);
                  const sx0 = bx0 + ca * b.len * sb.t * R;
                  const sy0 = s * sa * b.len * sb.t * R;
                  const [sp0x, sp0y] = pt(k, sx0, sy0);
                  const [sp1x, sp1y] = pt(k, sx0 + sb.len * sg * R, sy0);
                  pxLine(ctx, sp0x, sp0y, sp1x, sp1y, pass.col, false);
                }
              }
            }
          }

          // 末端冰晶装饰
          if (tp > 0) {
            const sz = c.tipSize * R * tp;
            if (c.tip === 'diamond' || c.tip === 'hexplate') {
              const [t1x, t1y] = pt(k, R - sz * 0.3, 0);
              const [t2x, t2y] = pt(k, R + sz * 0.35, -sz * 0.6);
              const [t3x, t3y] = pt(k, R + sz * 1.1, 0);
              const [t4x, t4y] = pt(k, R + sz * 0.35, sz * 0.6);
              pxLine(ctx, t1x, t1y, t2x, t2y, pass.col, false);
              pxLine(ctx, t2x, t2y, t3x, t3y, pass.col, false);
              pxLine(ctx, t3x, t3y, t4x, t4y, pass.col, false);
              pxLine(ctx, t4x, t4y, t1x, t1y, pass.col, false);
            } else {
              for (const s of [1, -1]) {
                const [a0x, a0y] = pt(k, R, 0);
                const [a1x, a1y] = pt(k, R + Math.cos(Math.PI / 3) * sz * 1.25, s * Math.sin(Math.PI / 3) * sz * 1.25);
                pxLine(ctx, a0x, a0y, a1x, a1y, pass.col, false);
              }
            }
          }
        }
      }

      // 亮白主轴高光内核
      for (let k = 0; k < 6; k++) {
        const [x0, y0] = pt(k, 0, 0);
        const [x1, y1] = pt(k, L * 0.96, 0);
        pxLine(ctx, x0, y0, x1, y1, colBody, false);
        const [x2, y2] = pt(k, L * 0.62, 0);
        pxLine(ctx, x0, y0, x2, y2, colCore, false);
      }
    }

    // 3. 中心像素六角冰核
    if (cp > 0) {
      const cr = Math.max(2, c.core.r * R * cp);
      for (let k = 0; k < 6; k++) {
        const a0 = rot + c.core.rot + k * Math.PI / 3;
        const a1 = rot + c.core.rot + (k + 1) * Math.PI / 3;
        pxLine(
          ctx,
          cx + Math.cos(a0) * cr, cy + Math.sin(a0) * cr,
          cx + Math.cos(a1) * cr, cy + Math.sin(a1) * cr,
          colBody, false
        );
      }
      ctx.fillStyle = colCore;
      ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 2);
    }

    // 4. 生长前沿凝结闪烁
    if (opt.spark && lr > 0.06 && lr < 1.05) {
      const tipR = clamp01(lr) * R;
      const sa = Math.sin(clamp01(lr) * Math.PI);
      for (let k = 0; k < 6; k++) {
        const [sx, sy] = pt(k, tipR, 0);
        drawPixelSparkle(ctx, sx, sy, Math.max(2, Math.round(R * 0.09)), '#ffffff', sa);
      }
    }

    // 5. 静态微闪像素星芒
    if (opt.time !== undefined && p > 0.72 && R >= 16) {
      const fade = clamp01((p - 0.72) / 0.28);
      for (const sp of c.sparkles) {
        const tw = Math.pow(0.5 + 0.5 * Math.sin(opt.time * sp.sp + sp.ph), 3);
        if (tw < 0.28) continue;
        const [sx, sy] = pt(sp.arm, sp.t * R, 0);
        drawPixelSparkle(ctx, sx, sy, Math.max(1, Math.round(sp.sz * R * 1.4)), '#ffffff', tw * fade);
      }
    }
  }

  /* 生成小号像素雪花精灵（用于夜空飘雪） */
  function makePixelSprite(c, R) {
    const size = Math.ceil(R * 2.6);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const x = cv.getContext('2d');
    drawPixelCrystal(x, c, size / 2, size / 2, R, 1, { halo: false });
    return cv;
  }

  /* 保留高清 drawCrystal 以兼容旧调用 */
  function drawCrystal(ctx, c, R, p, opt) {
    drawPixelCrystal(ctx, c, 0, 0, R, p, opt);
  }

  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decode(s) {
    if (!s) return null;
    try {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const bytes = Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
      const o = JSON.parse(new TextDecoder().decode(bytes));
      return o && typeof o === 'object' ? o : null;
    } catch (e) {
      return null;
    }
  }

  g.Snow = {
    hashStr, rng, seedOf, serialOf, makeCrystal,
    drawPixelCrystal, drawPixelSparkle, makePixelSprite, drawCrystal, pxLine, pxDot,
    encode, decode,
  };
})(window);
