/* 雪花生成器：同一个名字 → 同一片雪花；不同名字 → 不同雪花 */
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
    c.armW = 0.016 + r() * 0.02;
    const ct = r();
    c.core = ct < 0.55
      ? { type: 'hex', r: 0.1 + r() * 0.16, inner: r() < 0.6 }
      : { type: ct < 0.8 ? 'ring' : 'star', r: 0.07 + r() * 0.1 };
    const n = 2 + Math.floor(r() * 4);
    c.branches = [];
    let t = c.core.r + 0.05 + r() * 0.08;
    for (let i = 0; i < n && t < 0.9; i++) {
      const room = 1 - t;
      const len = Math.min(room * 0.95, (0.12 + r() * 0.36) * (1 - t * 0.5));
      const ang = (r() < 0.75 ? 60 : 42 + r() * 30) * Math.PI / 180;
      const b = { t, len, ang, w: c.armW * (0.45 + r() * 0.4), subs: [], plate: r() < 0.22 };
      const ns = len > 0.15 && r() < 0.6 ? 1 + Math.floor(r() * 3) : 0;
      for (let j = 0; j < ns; j++) {
        b.subs.push({ t: 0.3 + ((j + r() * 0.6) / (ns + 0.5)) * 0.6, len: len * (0.2 + r() * 0.25) });
      }
      c.branches.push(b);
      t += ((0.78 - c.core.r) / n) * (0.6 + r() * 0.8);
    }
    c.tip = ['plate', 'fork', 'dot', 'arrow'][Math.floor(r() * 4)];
    c.tipSize = 0.05 + r() * 0.06;
    c.hue = 192 + r() * 34;
    return c;
  }

  function hexPath(ctx, x, y, rad, rot) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + i * Math.PI / 3;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }

  function line(ctx, x0, y0, x1, y1) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }

  function drawArm(ctx, c, R, lr) {
    const L = clamp01(lr);
    ctx.lineWidth = Math.max(0.6, c.armW * R);
    line(ctx, 0, 0, L * R, 0);
    for (const b of c.branches) {
      if (lr <= b.t) continue;
      const gp = easeOut((lr - b.t) / 0.3);
      const bl = b.len * gp, ca = Math.cos(b.ang), sa = Math.sin(b.ang);
      const x0 = b.t * R;
      for (const s of [1, -1]) {
        if (b.plate && gp > 0.2) {
          ctx.save();
          ctx.globalAlpha *= 0.2 * gp;
          ctx.beginPath();
          ctx.moveTo(x0, 0);
          ctx.lineTo(x0 + ca * bl * R, s * sa * bl * R);
          ctx.lineTo(x0 + bl * R * 1.05, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.lineWidth = Math.max(0.5, b.w * R);
        line(ctx, x0, 0, x0 + ca * bl * R, s * sa * bl * R);
        for (const sb of b.subs) {
          if (gp <= sb.t) continue;
          const sg = easeOut((gp - sb.t) / 0.4);
          const px = x0 + ca * b.len * sb.t * R, py = s * sa * b.len * sb.t * R;
          ctx.lineWidth = Math.max(0.4, b.w * R * 0.7);
          line(ctx, px, py, px + sb.len * sg * R, py);
        }
      }
    }
  }

  function drawTip(ctx, c, R, tp) {
    const sz = c.tipSize * R * tp;
    ctx.lineWidth = Math.max(0.5, c.armW * R * 0.8);
    if (c.tip === 'plate') {
      hexPath(ctx, R, 0, sz, 0);
      ctx.save(); ctx.globalAlpha *= 0.25; ctx.fill(); ctx.restore();
      ctx.stroke();
    } else if (c.tip === 'fork') {
      for (const s of [1, -1]) line(ctx, R, 0, R + Math.cos(Math.PI / 3) * sz * 1.6, s * Math.sin(Math.PI / 3) * sz * 1.6);
    } else if (c.tip === 'dot') {
      ctx.beginPath(); ctx.arc(R, 0, sz * 0.45, 0, TAU); ctx.fill();
    } else {
      for (const s of [1, -1]) line(ctx, R, 0, R - Math.cos(Math.PI / 6) * sz * 1.4, s * Math.sin(Math.PI / 6) * sz * 1.4);
    }
  }

  /* p: 生长进度 0→1；opt.glow：发光半径；opt.body：是否画淡淡的冰体 */
  function drawCrystal(ctx, c, R, p, opt) {
    opt = opt || {};
    const lr = (p - 0.08) / 0.55;
    const tp = easeOut((lr - 1) / 0.4);
    const cp = easeOut(p / 0.18);
    const col = `hsla(${c.hue},70%,95%,1)`;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    if (opt.body && lr > 0) {
      ctx.save();
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      gr.addColorStop(0, `hsla(${c.hue},90%,85%,0.10)`);
      gr.addColorStop(1, `hsla(${c.hue},90%,85%,0.02)`);
      ctx.fillStyle = gr;
      hexPath(ctx, 0, 0, R * clamp01(lr) * 0.96, 0);
      ctx.fill();
      ctx.restore();
    }
    if (opt.glow) {
      ctx.shadowBlur = opt.glow;
      ctx.shadowColor = `hsla(${c.hue},100%,72%,0.9)`;
    }
    if (lr > 0) {
      for (let k = 0; k < 6; k++) {
        ctx.save();
        ctx.rotate(k * Math.PI / 3);
        drawArm(ctx, c, R, lr);
        if (tp > 0) drawTip(ctx, c, R, tp);
        ctx.restore();
      }
    }
    if (cp > 0) {
      const cr = c.core.r * R * cp;
      ctx.lineWidth = Math.max(0.6, c.armW * R * 0.9);
      if (c.core.type === 'hex') {
        hexPath(ctx, 0, 0, cr, 0); ctx.stroke();
        if (c.core.inner) {
          hexPath(ctx, 0, 0, cr * 0.55, Math.PI / 6);
          ctx.save(); ctx.globalAlpha *= 0.3; ctx.fill(); ctx.restore();
        }
      } else if (c.core.type === 'ring') {
        ctx.beginPath(); ctx.arc(0, 0, cr, 0, TAU); ctx.stroke();
      } else {
        hexPath(ctx, 0, 0, cr, 0);
        ctx.save(); ctx.globalAlpha *= 0.4; ctx.fill(); ctx.restore();
      }
    }
    ctx.restore();
  }

  function makeSprite(c, R, glow) {
    const size = Math.ceil(R * 2.6);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const x = cv.getContext('2d');
    x.translate(size / 2, size / 2);
    drawCrystal(x, c, R, 1, { glow });
    return cv;
  }

  /* 链接里的数据：JSON → UTF-8 → base64url，放在 # 后面 */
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

  g.Snow = { hashStr, rng, seedOf, serialOf, makeCrystal, drawCrystal, makeSprite, encode, decode };
})(window);
