// WebGL2 的几个小工具：编着色器、建贴图和离屏的画布、铺满画面画一遍。

/** 在画布上打开 WebGL2，给回下面这些工具。 */
export function createGL(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
  });
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");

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
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const u = gl.getActiveUniform(p, i);
      at[u.name] = [gl.getUniformLocation(p, u.name), u.type];
    }
    return { p, at };
  }

  /** 一张贴图，放大缩小都是平滑的。 */
  function texture(w, h, data = null, inner = gl.RGBA16F, type = gl.HALF_FLOAT) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, data);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /** 一块离屏的画布。 */
  function target(w, h) {
    const map = texture(w, h),
      frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
    return { map, frame, w, h };
  }

  /** 每种 uniform 怎么传。 */
  const SEND = {
    [gl.BOOL]: (where, value) => gl.uniform1i(where, value),
    [gl.FLOAT]: (where, value) => gl.uniform1f(where, value),
    [gl.FLOAT_VEC2]: (where, value) => gl.uniform2fv(where, value),
    [gl.FLOAT_VEC3]: (where, value) => gl.uniform3fv(where, value),
    [gl.FLOAT_VEC4]: (where, value) => gl.uniform4fv(where, value),
  };
  /** 铺满画一遍，画到 to 上，空的就是画面。 */
  function draw({ p, at }, to, uniforms) {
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
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { gl, program, texture, target, draw };
}
