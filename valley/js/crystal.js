/* 冰晶：把一个名字当作一段天气，让雪花在里面真的长出来。
 *
 * 模型：Gravner & Griffeath, "Modeling snow crystal growth II" (Physica D, 2008)
 *   六角格点上反复做四件事：水汽扩散 → 表面凝华 → 达到阈值就附着 → 边缘少量融化。
 *   雪花的十二重对称让我们只算 1/12 扇形，其余靠镜像，所以手机上也只要一两秒。
 * 只用加减乘除，不用随机数，不用 GPU：同一个名字在任何设备上都长成同一片雪。
 * 浏览器主线程、Worker、Node 都能直接加载。 */
(function (root) {
  'use strict';

  /* ---------- 名字 → 种子 / 编号（与旧版一致，老链接的编号不变） ---------- */
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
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

  /* ---------- 五种天气，对应中谷图上的五种长法 ---------- */
  const KIND = {
    plate:  { zh: '六角板', T: [-10, -12], H: [6, 11],  rho: .80, beta: 2.50, alpha: .10, theta: .012, kappa: .060, mu: .015, gamma: 1e-5 },
    sector: { zh: '扇形板', T: [-12, -14], H: [11, 17], rho: .80, beta: 2.60, alpha: .02, theta: .005, kappa: .050, mu: .015, gamma: 1e-5 },
    broad:  { zh: '宽枝',   T: [-17, -20], H: [14, 20], rho: .70, beta: 1.90, alpha: .05, theta: .020, kappa: .020, mu: .030, gamma: 1e-5 },
    star:   { zh: '星枝',   T: [-13, -15], H: [18, 25], rho: .62, beta: 1.70, alpha: .20, theta: .026, kappa: .120, mu: .015, gamma: 1e-5 },
    fern:   { zh: '蕨枝',   T: [-14, -16], H: [24, 32], rho: .50, beta: 1.40, alpha: .10, theta: .005, kappa: .001, mu: .050, gamma: 1e-4 },
  };
  const PKEYS = ['rho', 'beta', 'alpha', 'theta', 'kappa', 'mu', 'gamma'];
  const ORDER = ['sector', 'star', 'fern', 'broad', 'plate'];

  /* 一个字一层云：[{ch, kind, zh, T, H, r0, r1, p}]，半径 r0→r1 归这个字管 */
  function weather(name, seed) {
    const chars = Array.from(String(name || '').trim());
    const list = chars.length ? chars : ['', '', ''];
    const n = list.length, R0 = 0.13;
    const out = [];
    let prev = 'plate';
    for (let i = 0; i < n; i++) {
      const r = rng(hashStr(`${list[i]}|${i}|${seed}`));
      let kind = ORDER[Math.floor(r() * (i === n - 1 ? 4 : 5))];
      if (kind === prev) kind = ORDER[(ORDER.indexOf(kind) + 1 + Math.floor(r() * 3)) % 4];
      const k = KIND[kind];
      const a = r(), b = r();
      const p = {};
      for (const key of PKEYS) p[key] = k[key];
      p.rho *= 0.96 + 0.09 * b;
      p.beta *= 0.96 + 0.09 * a;
      out.push({
        ch: list[i], kind, zh: k.zh,
        T: k.T[0] + (k.T[1] - k.T[0]) * a,
        H: k.H[0] + (k.H[1] - k.H[0]) * b,
        r0: R0 + (1 - R0) * i / n, r1: R0 + (1 - R0) * (i + 1) / n, p,
      });
      prev = kind;
    }
    return out;
  }

  /* ---------- 1/12 扇形格点：0 ≤ r ≤ q，q + r ≤ N，按到中心的距离排序 ---------- */
  function canon(q, r) {
    for (let k = 0; k < 6 && !(q >= 0 && r >= 0); k++) { const nr = q + r; q = -r; r = nr; }
    return q >= r ? [q, r] : [r, q];
  }
  const grids = new Map();
  function grid(N) {
    if (grids.has(N)) return grids.get(N);
    const W = N + 2, id = new Int32Array(W * W).fill(-1);
    const Q = [], R = [], ring = new Int32Array(N + 2);
    for (let h = 0; h <= N; h++) {
      ring[h] = Q.length;
      for (let r = 0; 2 * r <= h; r++) { id[(h - r) * W + r] = Q.length; Q.push(h - r); R.push(r); }
    }
    ring[N + 1] = Q.length;
    const n = Q.length, nb = new Int32Array(n * 6).fill(n);
    const D = [1, 0, 0, 1, -1, 1, -1, 0, 0, -1, 1, -1];
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) {
      const c = canon(Q[i] + D[k * 2], R[i] + D[k * 2 + 1]);
      if (c[0] + c[1] <= N) nb[i * 6 + k] = id[c[0] * W + c[1]];
    }
    const g = { N, W, n, id, nb, ring, Q: Int32Array.from(Q), R: Int32Array.from(R) };
    grids.set(N, g);
    return g;
  }

  /* 长出一片雪。返回每个格点的附着时刻 u（0→1，按枝尖走过的半径计）与冰的厚度 c */
  function grow(layers, Rmax, maxSteps) {
    const g = grid(Math.ceil(Rmax * 1.4) + 6), { n, nb, Q, R, ring } = g;
    let d = new Float64Array(n + 1), e = new Float64Array(n + 1);
    const b = new Float64Array(n + 1), c = new Float64Array(n + 1);
    const a = new Uint8Array(n + 1), front = new Uint8Array(n + 1);
    const step = new Int32Array(n + 1).fill(-1);
    const seedP = Object.assign({}, KIND.plate);
    const pAt = (f) => {
      for (const l of layers) if (f >= l.r0 && f < l.r1) return l.p;
      return f < layers[0].r0 ? seedP : layers[layers.length - 1].p;
    };
    let p = pAt(0), tip = 0, s = 0, far = p.rho;
    d.fill(far); e.fill(far);
    const tipAt = [0], fl = [];
    const attach = (i) => {
      a[i] = 1; front[i] = 0; c[i] += b[i]; b[i] = 0; d[i] = 0; e[i] = 0; step[i] = s;
      for (let k = 0; k < 6; k++) { const j = nb[i * 6 + k]; if (j < n && !a[j]) front[j] = 1; }
      const h = Q[i] + R[i];
      while (h > tip) { tip++; tipAt[tip] = s; }
    };
    c[0] = 1; attach(0);
    maxSteps = maxSteps || 40000;
    const todo = [];
    while (tip < Rmax && s < maxSteps) {
      s++;
      p = pAt(tip / Rmax);
      far += (p.rho - far) * 0.01;                 // 换云层时，周围的水汽是慢慢变的
      const H = Math.min(g.N, Math.ceil(tip * 1.35) + 14), m = ring[H + 1];
      for (let i = m; i < Math.min(n, ring[Math.min(g.N, H + 1) + 1]); i++) d[i] = far;
      d[n] = far;
      for (let i = 0, o = 0; i < m; i++, o += 6) {
        if (a[i]) continue;
        const x = d[i];
        let j, q = x;
        j = nb[o]; q += a[j] ? x : d[j];
        j = nb[o + 1]; q += a[j] ? x : d[j];
        j = nb[o + 2]; q += a[j] ? x : d[j];
        j = nb[o + 3]; q += a[j] ? x : d[j];
        j = nb[o + 4]; q += a[j] ? x : d[j];
        j = nb[o + 5]; q += a[j] ? x : d[j];
        e[i] = q / 7;
      }
      const sw = d; d = e; e = sw;
      todo.length = 0; fl.length = 0;
      const mf = ring[Math.min(g.N, tip + 1) + 1];
      for (let i = 0; i < mf; i++) if (front[i]) {
        fl.push(i);
        const v = d[i], o = i * 6;
        b[i] += (1 - p.kappa) * v; c[i] += p.kappa * v; d[i] = 0;
        let near = 0, sum = 0;
        for (let k = 0; k < 6; k++) { const j = nb[o + k]; if (a[j]) near++; else sum += d[j]; }
        if (near >= 4 || (near <= 2 ? b[i] >= p.beta : (b[i] >= 1 || (sum < p.theta && b[i] >= p.alpha)))) todo.push(i);
      }
      for (const i of todo) attach(i);
      for (const i of fl) if (!a[i]) {
        d[i] += p.mu * b[i] + p.gamma * c[i];
        b[i] *= 1 - p.mu; c[i] *= 1 - p.gamma;
      }
    }
    // 步数 → 枝尖半径（播放时枝尖匀速向外，和“哪个字管哪一圈”对得上）
    const u = new Float32Array(n).fill(2);
    const order = [];
    for (let i = 0; i < n; i++) if (step[i] >= 0) order.push(i);
    order.sort((x, y) => step[x] - step[y]);
    let k = 0;
    for (const i of order) {
      while (k < tip && tipAt[k + 1] <= step[i]) k++;
      const s0 = tipAt[k], s1 = k < tip ? tipAt[k + 1] : s0 + 1;
      u[i] = Math.min(1, (k + (s1 > s0 ? (step[i] - s0) / (s1 - s0) : 0)) / Rmax);
    }
    return { g, u, c, a, Rmax, steps: s, tip };
  }

  /* ---------- 六角格点 → 方形贴图 ----------
   * 每像素 4 个浮点：[附着时刻 u, 厚度 h, 覆盖率 mask, 预留]。先平滑再采样，边缘不留锯齿。 */
  function raster(res, size, margin) {
    const { g, Rmax } = res, { n, nb, W, id, N } = g;
    const mask = new Float32Array(n + 1), h = new Float32Array(n + 1), u = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      mask[i] = res.a[i];
      h[i] = res.a[i] ? Math.min(3.2, res.c[i]) : 0;
      u[i] = res.a[i] ? res.u[i] : -1;
    }
    // 把附着时刻往外延伸几圈，插值时边缘不会被“未附着”拖脏
    for (let pass = 0; pass < 4; pass++) {
      const nu = u.slice();
      for (let i = 0; i < n; i++) if (u[i] < 0) {
        let s = 0, w = 0;
        for (let k = 0; k < 6; k++) { const j = nb[i * 6 + k]; if (j < n && u[j] >= 0) { s += u[j]; w++; } }
        if (w) nu[i] = s / w;
      }
      u.set(nu);
    }
    for (let i = 0; i < n; i++) if (u[i] < 0) u[i] = 1.5;
    const blur = (f, w) => {
      const o = f.slice();
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = 0; k < 6; k++) s += f[nb[i * 6 + k]];
        o[i] = f[i] * (1 - w) + s / 6 * w;
      }
      return o;
    };
    const m1 = blur(mask, 0.45), h1 = blur(blur(h, 0.5), 0.4), u1 = blur(u, 0.5);

    const out = new Float32Array(size * size * 4);
    const scale = Rmax * (margin || 1.08) / (size / 2), S3 = Math.sqrt(3) / 2, half = size >> 1;
    const at = (q, r) => { const c = canon(q, r); return c[0] + c[1] > N ? n : id[c[0] * W + c[1]]; };
    // 只算一个象限，再镜像到另外三个
    for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
      const px = (x + 0.5) * scale, py = (y + 0.5) * scale;
      const fr = py / S3, fq = px - fr / 2, q0 = Math.floor(fq), r0 = Math.floor(fr), a = fq - q0, b = fr - r0;
      let i0, i1, i2, w0, w1, w2;
      if (a + b < 1) { i0 = at(q0, r0); i1 = at(q0 + 1, r0); i2 = at(q0, r0 + 1); w0 = 1 - a - b; w1 = a; w2 = b; }
      else { i0 = at(q0 + 1, r0 + 1); i1 = at(q0, r0 + 1); i2 = at(q0 + 1, r0); w0 = a + b - 1; w1 = 1 - a; w2 = 1 - b; }
      const M = m1[i0] * w0 + m1[i1] * w1 + m1[i2] * w2;
      const Hh = h1[i0] * w0 + h1[i1] * w1 + h1[i2] * w2;
      const U = (i0 < n ? u1[i0] : 1.5) * w0 + (i1 < n ? u1[i1] : 1.5) * w1 + (i2 < n ? u1[i2] : 1.5) * w2;
      for (let k = 0; k < 4; k++) {
        const X = k & 1 ? half - 1 - x : half + x, Y = k & 2 ? half - 1 - y : half + y, o = (Y * size + X) * 4;
        out[o] = U; out[o + 1] = Hh; out[o + 2] = M; out[o + 3] = 1;
      }
    }
    return out;
  }

  /* ---------- 链接编码 ---------- */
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
      const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0))));
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }

  /* 在 Worker 里依次长出一批雪：jobs = [{layers, size}]，每长好一片回调一次 done(i, 贴图)。
   * 直接双击打开本地文件时浏览器不允许读脚本，就退回主线程。返回取消函数。 */
  const R = 170; // 所有设备同一个半径：换台手机打开，还是同一片雪
  const SRC = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const make = (j) => raster(grow(j.layers, j.R || R), j.size);
  function spawn(jobs, done) {
    let dead = false, w = null, n = 0;
    const here = () => { let i = n; const next = () => { if (dead || i >= jobs.length) return; done(i, make(jobs[i])); i++; setTimeout(next, 30); }; setTimeout(next, 30); };
    fetch(SRC).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((src) => {
      if (dead) return;
      const url = URL.createObjectURL(new Blob([src + ';onmessage=(e)=>{e.data.forEach((j,i)=>{const a=Crystal.make(j);postMessage([i,a],[a.buffer]);});};'], { type: 'text/javascript' }));
      w = new Worker(url);
      w.onmessage = (e) => { if (dead) return; n = e.data[0] + 1; done(e.data[0], e.data[1]); if (n >= jobs.length) { w.terminate(); URL.revokeObjectURL(url); } };
      w.onerror = () => { w.terminate(); if (!dead) here(); };
      w.postMessage(jobs);
    }).catch(() => { if (!dead) here(); });
    return () => { dead = true; if (w) w.terminate(); };
  }

  const api = { make, spawn, R, hashStr, rng, seedOf, serialOf, KIND, weather, grow, raster, encode, decode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Crystal = api;
})(typeof self !== 'undefined' ? self : globalThis);
