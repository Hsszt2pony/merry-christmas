/* 手写的祝福：笔迹 ⇄ 链接里的一小段字符。
 * 纸是雪地上 4.4 × 4 米的一块，坐标取 1.25 厘米一格；先删掉多余的点，再只记相邻两点的差，十来个字大约一两千个字符。 */
(function (root) {
  'use strict';
  const W = 4.4, H = 4.0, Q = .0125, NX = Math.round(W / Q), NY = Math.round(H / Q), LIMIT = 3000, MAXP = 6000;
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VAL = {}; Array.from(ABC).forEach((c, i) => { VAL[c] = i; });
  const num = (v) => { let s = ''; do { const d = v & 31; v >>>= 5; s += ABC[d | (v ? 32 : 0)]; } while (v); return s; }, zig = (v) => num(v < 0 ? -v * 2 - 1 : v * 2);

  /* 删掉离连线不到 eps 的点 */
  function thin(p, eps) {
    const keep = new Uint8Array(p.length), todo = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1;
    while (todo.length) {
      const [a, b] = todo.pop(), dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], l2 = dx * dx + dy * dy; let far = eps * eps, at = -1;
      for (let i = a + 1; i < b; i++) { const k = l2 ? Math.max(0, Math.min(1, ((p[i][0] - p[a][0]) * dx + (p[i][1] - p[a][1]) * dy) / l2)) : 0, ex = p[i][0] - p[a][0] - dx * k, ey = p[i][1] - p[a][1] - dy * k, d = ex * ex + ey * ey; if (d > far) { far = d; at = i; } }
      if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); }
    }
    return p.filter((_, i) => keep[i]);
  }
  /* strokes: [[[x, y], …], …]，单位米，左上角为原点 */
  function pack(strokes) {
    let s = '';
    for (const eps of [.009, .014, .020, .030]) {
      let lx = 0, ly = 0; s = '';
      for (const k of strokes) {
        const g = thin(k, eps).map(([x, y]) => [Math.max(0, Math.min(NX, Math.round(x / Q))), Math.max(0, Math.min(NY, Math.round(y / Q)))]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
        s += num(g.length); for (const [x, y] of g) { s += zig(x - lx) + zig(y - ly); lx = x; ly = y; }
      }
      if (s.length <= LIMIT * .7) break;
    }
    return s;
  }
  function unpack(s) {
    if (typeof s !== 'string' || !s || s.length > LIMIT * 2 || !/^[\w-]+$/.test(s)) return [];
    let i = 0, x = 0, y = 0, total = 0; const out = [];
    const rd = () => { let v = 0, sh = 0; for (;;) { const c = VAL[s[i++]]; if (c === undefined || sh > 20) throw new Error('ink'); v |= (c & 31) << sh; sh += 5; if (!(c & 32)) return v; } }, un = () => { const v = rd(); return v & 1 ? -((v + 1) >> 1) : v >> 1; };
    try {
      while (i < s.length) { const n = rd(), k = []; if (!n || (total += n) > MAXP) break; for (let j = 0; j < n; j++) { x += un(); y += un(); if (x < 0 || y < 0 || x > NX || y > NY) throw new Error('ink'); k.push([x * Q, y * Q]); } out.push(k); }
    } catch (e) { /* 链接被截断：写到哪儿算哪儿 */ }
    return out;
  }
  /* 折角保持锐利，其余的地方走平滑曲线 */
  function smooth(p, step) {
    if (p.length < 3) return p.length === 2 ? line(p[0], p[1], step) : p.slice();
    const T = p.map((q, i) => { if (!i || i === p.length - 1) return [0, 0]; const a = p[i - 1], b = p[i + 1], ux = q[0] - a[0], uy = q[1] - a[1], vx = b[0] - q[0], vy = b[1] - q[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); if ((ux * vx + uy * vy) / (lu * lv || 1) < .55) return null; const tx = ux / lu + vx / lv, ty = uy / lu + vy / lv, l = Math.hypot(tx, ty) || 1; return [tx / l, ty / l]; });
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / step)), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], ta = T[i] && i ? T[i] : d, tb = T[i + 1] && i + 1 < p.length - 1 ? T[i + 1] : d;
      for (let j = 1; j <= n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = (t3 - 2 * t2 + t) * l, C = 3 * t2 - 2 * t3, D = (t3 - t2) * l; out.push([0, 1].map((c) => A * a[c] + B * ta[c] + C * b[c] + D * tb[c])); }
    }
    return out;
  }
  const line = (a, b, step) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  const box = (S) => { let a = [9, 9, -9, -9]; S.forEach((k) => k.forEach(([x, y]) => { a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; })); return a; };
  /* 画成一张 SVG：卡片上和制作页里都用它 */
  function svg(S) {
    const [x0, y0, x1, y1] = box(S), m = .09, ns = 'http://www.w3.org/2000/svg', el = document.createElementNS(ns, 'svg');
    el.setAttribute('viewBox', [x0 - m, y0 - m, x1 - x0 + m * 2, y1 - y0 + m * 2].map((v) => v.toFixed(3)).join(' ')); el.setAttribute('role', 'img'); el.setAttribute('aria-label', '手写的祝福');
    for (const k of S) { const p = document.createElementNS(ns, 'path'), q = smooth(k, .04); p.setAttribute('d', 'M' + q.map((v) => `${v[0].toFixed(3)} ${v[1].toFixed(3)}`).join('L') + (q.length < 2 ? 'h.001' : '')); el.append(p); }
    return el;
  }
  const api = { W, H, LIMIT, pack, unpack, smooth, box, svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Ink = api;
})(typeof self !== 'undefined' ? self : globalThis);
