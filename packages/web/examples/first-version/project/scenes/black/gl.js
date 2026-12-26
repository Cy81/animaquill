// WebGL2 的几个小工具：编着色器、建贴图和离屏的画布、摆顶点、画一遍。

/** 在画布上打开 WebGL2，给回下面这些工具。 */
export function createGL(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
  });
  gl.getExtension("EXT_color_buffer_float");
  // 没有它的显卡退一步，用半精度的贴图
  const fine = gl.getExtension("OES_texture_float_linear") ? gl.RGBA32F : gl.RGBA16F;

  /** 一对着色器。at 记着每个 uniform 在哪、是什么类型。 */
  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const u = gl.getActiveUniform(p, i);
      at[u.name.replace("[0]", "")] = [gl.getUniformLocation(p, u.name), u.type];
    }
    return { p, at };
  }

  /** 一张贴图，放大缩小都是平滑的。 */
  function texture(w, h, inner, format, type) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, null);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /** 放一张算好的数（每个点四个小数）的贴图，fill 换里面的数。 */
  function table(w, h) {
    const map = texture(w, h, fine, gl.RGBA, gl.FLOAT);
    const fill = (data) => {
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data);
    };
    return { map, fill };
  }

  /** 一块离屏的画布。deep 是要不要记远近。 */
  function target(w, h, { deep = false, inner = gl.RGBA16F, format = gl.RGBA } = {}) {
    const map = texture(w, h, inner, format, gl.HALF_FLOAT),
      frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
    if (deep) {
      const d = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    }
    return { map, frame, w, h };
  }

  /** 一段顶点的数。 */
  function buffer(data) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }

  /** 顶点数组：[一段数, 每个属性几个数, 是不是一个实例一份]。 */
  function shape(parts, faces) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    let slot = 0;
    for (const [data, sizes, each] of parts) {
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      const stride = sizes.reduce((a, b) => a + b) * 4;
      let offset = 0;
      for (const size of sizes) {
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, stride, offset);
        gl.vertexAttribDivisor(slot++, each ? 1 : 0);
        offset += size * 4;
      }
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: faces.length };
  }

  /** 每种 uniform 怎么传。 */
  const SEND = {
    [gl.BOOL]: (where, value) => gl.uniform1i(where, value),
    [gl.FLOAT]: (where, value) => gl.uniform1f(where, value),
    [gl.FLOAT_VEC2]: (where, value) => gl.uniform2fv(where, value),
    [gl.FLOAT_VEC3]: (where, value) => gl.uniform3fv(where, value),
    [gl.FLOAT_VEC4]: (where, value) => gl.uniform4fv(where, value),
    [gl.FLOAT_MAT4]: (where, value) => gl.uniformMatrix4fv(where, false, value),
  };
  /** 画一遍，画到 to 上（空的就是画面）。不写 mesh 是铺满的一个三角形，写了就画 copies 份。 */
  function draw({ p, at }, to, uniforms, mesh = null, copies = 1) {
    gl.useProgram(p);
    let unit = 0;
    for (const [name, value] of Object.entries(uniforms)) {
      if (!at[name]) continue;
      const [where, type] = at[name];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(where, unit++);
      } else SEND[type](where, value);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(0, 0, to?.w ?? gl.canvas.width, to?.h ?? gl.canvas.height);
    if (!mesh) {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    gl.bindVertexArray(mesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, copies);
    gl.bindVertexArray(null);
  }

  return { gl, program, table, target, buffer, shape, draw };
}
