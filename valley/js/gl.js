/* 极薄的 WebGL2 工具层：着色器、缓冲、帧缓冲、矩阵 */
(function () {
  'use strict';
  const GLX = {};

  GLX.create = function (canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const cbf = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    if (!cbf) return null;
    gl.getExtension('OES_texture_float_linear');
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    let samples = 0;
    try { samples = Math.min(4, Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [0]))); } catch (e) { samples = 0; }

    const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';
    const compile = (type, src, label) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, HEAD + src);
      gl.compileShader(s);
      return { s, src, label };
    };
    const programs = [];
    function program(label, vs, fs) {
      const v = compile(gl.VERTEX_SHADER, vs, label), f = compile(gl.FRAGMENT_SHADER, fs, label);
      const p = gl.createProgram();
      gl.attachShader(p, v.s); gl.attachShader(p, f.s);
      gl.linkProgram(p);
      const o = { p, label, loc: null };
      o.check = () => {
        if (o.loc) return;
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          const log = [v, f].map((x) => gl.getShaderInfoLog(x.s)).join('\n') + gl.getProgramInfoLog(p);
          throw new Error(`shader ${label}: ${log}`);
        }
        o.loc = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        let unit = 0;
        for (let i = 0; i < n; i++) {
          const a = gl.getActiveUniform(p, i), nm = a.name.replace(/\[0\]$/, '');
          const e = { l: gl.getUniformLocation(p, a.name), t: a.type };
          if (a.type === gl.SAMPLER_2D) e.unit = unit++;
          o.loc[nm] = e;
        }
      };
      o.set = (us) => {
        for (const k in us) {
          const e = o.loc[k], v2 = us[k];
          if (!e || v2 === undefined || v2 === null) continue;
          switch (e.t) {
            case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(gl.TEXTURE_2D, v2); gl.uniform1i(e.l, e.unit); break;
            case gl.FLOAT: v2.length === undefined ? gl.uniform1f(e.l, v2) : gl.uniform1fv(e.l, v2); break;
            case gl.FLOAT_VEC2: gl.uniform2fv(e.l, v2); break;
            case gl.FLOAT_VEC3: gl.uniform3fv(e.l, v2); break;
            case gl.FLOAT_VEC4: gl.uniform4fv(e.l, v2); break;
            case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.l, false, v2); break;
            case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.l, false, v2); break;
            default: gl.uniform1i(e.l, v2);
          }
        }
        return o;
      };
      o.use = (...us) => { o.check(); gl.useProgram(p); for (const u of us) o.set(u); return o; };
      programs.push(o);
      return o;
    }

    /* mesh({attrs:[{data,size,div}], index}) —— 属性位置按顺序 0,1,2… */
    function mesh(d) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bufs = [];
      d.attrs.forEach((a, i) => {
        if (!a) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[i] = gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, a.data, a.dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, a.size, gl.FLOAT, false, 0, 0);
        if (a.div) gl.vertexAttribDivisor(i, a.div);
      });
      let it = 0;
      if (d.index) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.index, gl.STATIC_DRAW);
        it = d.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      }
      gl.bindVertexArray(null);
      const mode = d.mode === undefined ? gl.TRIANGLES : d.mode;
      return {
        count: d.count, inst: d.inst || 0,
        update(i, data, off) { gl.bindBuffer(gl.ARRAY_BUFFER, bufs[i]); gl.bufferSubData(gl.ARRAY_BUFFER, (off || 0) * 4, data); },
        draw(n) {
          gl.bindVertexArray(vao);
          const k = n === undefined ? d.inst : Math.min(n, d.inst || n);
          if (d.inst) d.index ? gl.drawElementsInstanced(mode, d.count, it, 0, k) : gl.drawArraysInstanced(mode, 0, d.count, k);
          else d.index ? gl.drawElements(mode, d.count, it, 0) : gl.drawArrays(mode, 0, d.count);
        },
      };
    }

    function texture(o) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      const f = o.fmt || gl.RGBA8, isF = f === gl.RGBA16F;
      if (o.src) gl.texImage2D(gl.TEXTURE_2D, 0, f, gl.RGBA, gl.UNSIGNED_BYTE, o.src);
      else gl.texImage2D(gl.TEXTURE_2D, 0, f, o.w, o.h, 0, gl.RGBA, o.data instanceof Float32Array ? gl.FLOAT : isF ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, o.data || null);
      const w = o.wrap || gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (o.mip) { gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
      return t;
    }

    /* 渲染目标：HDR 颜色 + 可选深度 + 可选多重采样 */
    function target(w, h, o) {
      o = o || {};
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      const r = { w, h, tex: texture({ fmt: o.fmt || gl.RGBA16F, w, h }), fb: gl.createFramebuffer(), rb: [], ms: null };
      gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.tex, 0);
      const ns = o.msaa ? samples : 0;
      const rbuf = (fmt, att) => {
        const b = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, b);
        if (ns > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ns, fmt, w, h);
        else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, b);
        r.rb.push(b);
      };
      if (ns > 1) {
        r.ms = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.ms);
        rbuf(gl.RGBA16F, gl.COLOR_ATTACHMENT0);
      }
      if (o.depth) rbuf(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
      r.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      r.bind = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, r.ms || r.fb); gl.viewport(0, 0, w, h); };
      r.resolve = () => {
        if (!r.ms) return;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r.ms);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.fb);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      };
      r.free = () => {
        gl.deleteTexture(r.tex); gl.deleteFramebuffer(r.fb);
        if (r.ms) gl.deleteFramebuffer(r.ms);
        r.rb.forEach((b) => gl.deleteRenderbuffer(b));
      };
      return r;
    }

    const tri = mesh({ attrs: [{ data: new Float32Array([-1, -1, 3, -1, -1, 3]), size: 2 }], count: 3 });
    const FSQ = 'layout(location=0) in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }';
    const post = (label, fs) => program(label, FSQ, 'in vec2 uv; out vec4 o;\n' + fs);
    return { gl, program, post, mesh, texture, target, tri, programs, samples };
  };

  /* ---------- 向量 / 矩阵（列主序） ---------- */
  const M = {};
  M.sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  M.add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  M.dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  M.cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  M.norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  M.mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  M.mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  };
  M.persp = (fov, asp, n, f, sx, sy) => {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, sx || 0, sy || 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  };
  M.view = (p, r, u, f) => new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -M.dot(r, p), -M.dot(u, p), M.dot(f, p), 1]);
  M.qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  M.qaxis = (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; };
  M.qnorm = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l); };
  M.qslerp = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return M.qnorm(a.map((x, i) => x + (b[i] * s - x) * t)); };
  M.qmat3 = (q) => {
    const [x, y, z, w] = q;
    return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
  };
  GLX.M = M;
  window.GLX = GLX;
})();
