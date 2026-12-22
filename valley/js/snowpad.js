/* 在雪上写字：把笔画压进一张凹痕图，地面着色器按它重新受光。
 * 图分四格，每格是雪谷里的一小块地；写到第五块时，最早那块被风吹平。 */
(function () {
  'use strict';
  window.makePads = function (G) {
    const { gl } = G, SZ = 2048, HALF = 4.6, N = 4, MAX = 512, CAP = 9000;
    const T = G.target(SZ, SZ, { fmt: gl.RGBA8 });
    T.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const P = G.program('stamp', SHADERS.stampV, SHADERS.stampF), A = new Float32Array(MAX * 4), B = new Float32Array(MAX * 2);
    const mesh = G.mesh({ attrs: [{ data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 }, { data: A, size: 4, div: 1, dyn: true }, { data: B, size: 2, div: 1, dyn: true }], count: 4, inst: MAX, mode: gl.TRIANGLE_STRIP });
    const pads = Array.from({ length: N }, () => ({ x: 0, z: 0, age: 0, on: false, strokes: [], wipe: false, todo: [] }));
    const uni = new Float32Array(N * 4); let cur = null, clock = 0, mips = false, fixed = null; // fixed：寄信人手写的那一块，不会被盖掉，也不存进本机
    const sync = () => pads.forEach((p, i) => uni.set([p.x, p.z, HALF, p.on ? 1 : 0], i * 4));
    /* 笔画存成 [x, z, 半径, x, z, 半径, …] */
    const segs = (p, s, from) => { for (let i = Math.max(0, from || 0); i + 5 < s.length; i += 3) p.todo.push(s[i], s[i + 1], s[i + 3], s[i + 4], s[i + 2], s[i + 5]); };
    const redo = (p) => { p.wipe = true; p.todo.length = 0; p.strokes.forEach((s) => segs(p, s)); mips = true; };

    const api = {
      tex: T.tex, uni, half: HALF, program: P,
      open(x, z) { // 离旧的那块很近就接着写，否则换一块新雪
        cur = pads.filter((p) => p !== fixed && p.on && Math.hypot(p.x - x, p.z - z) < 1.6)[0];
        if (!cur) { cur = pads.filter((p) => p !== fixed).sort((a, b) => (a.on - b.on) || a.age - b.age)[0]; cur.x = x; cur.z = z; cur.on = true; cur.strokes = []; redo(cur); }
        cur.age = ++clock; sync(); return cur;
      },
      /* 手写祝福：fix 占住一格；edit 接着在这格上写（制作时）；ink 把一段笔迹压进去（播放时） */
      fix(x, z) { fixed = pads[0]; Object.assign(fixed, { x, z, on: true, strokes: [] }); redo(fixed); sync(); },
      edit() { cur = fixed; }, get strokes() { return cur ? cur.strokes : []; },
      ink(list) { for (let i = 0; i < list.length; i++) fixed.todo.push(list[i]); mips = true; }, blank() { fixed.strokes = []; redo(fixed); }, settle() { mips = true; },
      begin(x, z, r) { if (!cur) return; if (cur !== fixed && cur.strokes.reduce((n, s) => n + s.length, 0) > CAP) cur.strokes.shift(); const s = [x, z, r, x + .001, z, r]; cur.strokes.push(s); segs(cur, s); },
      to(x, z, r) { if (!cur || !cur.strokes.length) return; const s = cur.strokes[cur.strokes.length - 1]; s.push(+x.toFixed(3), +z.toFixed(3), +r.toFixed(3)); segs(cur, s, s.length - 6); },
      end() { mips = true; },
      undo() { if (!cur || !cur.strokes.length) return false; cur.strokes.pop(); redo(cur); return true; },
      clear() { if (!cur || !cur.strokes.length) return false; cur.strokes = []; redo(cur); return true; },
      close() { if (cur && cur !== fixed && !cur.strokes.length) cur.on = false; cur = null; mips = true; sync(); },
      get count() { return cur ? cur.strokes.length : 0; },
      save: () => pads.filter((p) => p !== fixed && p.on && p.strokes.length).map((p) => [+p.x.toFixed(3), +p.z.toFixed(3), p.strokes]),
      load(list) { const free = pads.filter((p) => p !== fixed); list.slice(-free.length).forEach(([x, z, strokes], i) => { const p = free[i]; Object.assign(p, { x: +x, z: +z, on: true, age: ++clock, strokes: strokes.map((s) => s.map(Number)) }); redo(p); }); sync(); },
      /* 每帧画之前调用：把新添的笔画压进图里 */
      flush() {
        pads.forEach((p, i) => {
          if (!p.wipe && !p.todo.length) return;
          const h = SZ / 2, x = (i & 1) * h, y = (i >> 1) * h; T.bind(); gl.viewport(x, y, h, h);
          if (p.wipe) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, h, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); p.wipe = false; }
          if (!p.todo.length) return;
          gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); P.use({ uPadC: [p.x, p.z, HALF] });
          for (let k = 0; k < p.todo.length; k += MAX * 6) {
            const n = Math.min(MAX, (p.todo.length - k) / 6); for (let j = 0; j < n; j++) { for (let c = 0; c < 4; c++) A[j * 4 + c] = p.todo[k + j * 6 + c]; B[j * 2] = p.todo[k + j * 6 + 4]; B[j * 2 + 1] = p.todo[k + j * 6 + 5]; }
            mesh.update(1, A.subarray(0, n * 4), 0); mesh.update(2, B.subarray(0, n * 2), 0); mesh.draw(n);
          }
          p.todo.length = 0; gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
        });
        if (mips) { mips = false; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.generateMipmap(gl.TEXTURE_2D); }
      },
    };
    sync(); return api;
  };
})();
