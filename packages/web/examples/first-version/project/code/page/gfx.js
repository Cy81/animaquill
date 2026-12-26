// 输入框那几个镜头（open、stuck、first、rewind）共用的画法：带光照的平板、有厚度的字、影子、光团、火星、微尘。
// 全画在一张 WebGL 上，先后由 renderOrder 定，不用深度。颜色直接按 sRGB 算，混合一律用预乘的透明度（alpha 写 0 就是加光）。
// 每样东西是一个 Mesh，它的 u 就是着色器的参数（uniforms），每一帧改 u.uXxx.value 来动它。
import * as THREE from "three";
import { random } from "../motion.js";

/** "#c8e98c" 这样的颜色写成着色器用的三个数，0 到 1。 */
export const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** 没有显卡、用处理器画的机器：影子少走几步、侧壁少叠几层、不开多重采样，一帧还是几秒以内。 */
export const SOFT = (() => {
  const gl = document.createElement("canvas").getContext("webgl2"),
    info = gl?.getExtension("WEBGL_debug_renderer_info"),
    name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return /swiftshader|llvmpipe|software/i.test(name);
})();
/** 算影子时，从一点往灯那边走几步。 */
const SHADOW_STEPS = SOFT ? 10 : 40;
/** 光标是一竖，当成几盏灯来算影子。 */
const LAMPS_ON_CARET = SOFT ? 2 : 4;
/** 挡光的字比光标的灯低多少：光标的光被字挡住，拖出长影子。 */
const SHADOW_HEIGHT = 0.92;

/** 同时算几个落字的涟漪。 */
export const HITS = 4;
/** 所有材质共用的光：改一处，画面上每样东西一起变。位置和大小都是世界单位。 */
export const light = {
  uAi: { value: rgb("#c8e98c") }, // 荧光绿，全片都是它
  uCaret: { value: new THREE.Vector4() }, // 光标那一竖的两头：xy、zw
  uCaretI: { value: 0 }, // 光标多亮
  uReach: { value: 3200 }, // 光标的光照多远
  uHits: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, 9, 0)) }, // 刚落下的几个字：中心 xy、过了多久、多重
  uBtn: { value: new THREE.Vector4(0, 0, 0, 60) }, // 发送键：中心 xy、亮度、半径
  uPop: { value: new THREE.Vector4(0, 0, -1, 0) }, // 倒数时从画面里打出来的光：中心 xy、半径、亮度
  uMask: { value: null }, // 字在底板上的剪影，silhouettes 画的
  uLamps: { value: null }, // 算好的光，lamps 画的
  uArea: { value: new THREE.Vector4(-540, -960, 1080, 1920) }, // 上面两张图盖住世界里的哪一块：左、下、宽、高
};

// 光先在一张小图上算好（只算一遍，盖住镜头看得见的那一块），每块平板再去取。没有显卡时快好几倍。
// 三个通道：直接加的白、直接加的荧光绿、跟着物体亮度走的白。
const LAMPS = /* glsl */ `
  uniform vec4 uCaret;
  uniform float uCaretI;
  uniform vec4 uHits[${HITS}];
  uniform vec4 uBtn, uPop, uArea;
  uniform sampler2D uMask;
  uniform float uReach;
  varying vec2 vW;
  // 一点到一条线段有多远
  float seg(vec2 p, vec2 a, vec2 b) {
    vec2 v = b - a;
    return length(p - a - v * clamp(dot(p - a, v) / max(dot(v, v), 1e-4), 0., 1.));
  }
  // 一圈波的前沿：前面收得快，后面拖一条尾巴
  float front(float x, float lead, float tail) { return x < 0. ? exp(-x * x / (lead * lead)) : exp(-x / tail); }
  // 从这一点往灯那边走，看被字挡住多少；离字越远影子越软
  float blocked(vec2 p, vec2 lamp, float slip) {
    vec2 a = (p - uArea.xy) / uArea.zw, b = (lamp - uArea.xy) / uArea.zw; float s = 0.;
    for (int i = 1; i <= ${SHADOW_STEPS}; i++) {
      float k = (float(i) - slip) / ${SHADOW_STEPS}.;
      k *= k;
      s = max(s, texture2D(uMask, mix(a, b, k * ${SHADOW_HEIGHT}), k * 4.).a * (1. - .55 * k));
    }
    return s;
  }
  void main() {
    vec2 w = vW; vec4 o = vec4(0.);
    float d = seg(w, uCaret.xy, uCaret.zw), open = 1.;
    // 光标
    if (uCaretI > .01) {
      open = 0.;
      for (int i = 0; i < ${LAMPS_ON_CARET}; i++) {
        float k = (float(i) + .5) / ${LAMPS_ON_CARET}.;
        open += (1. - blocked(w, mix(uCaret.xy, uCaret.zw, k), k)) / ${LAMPS_ON_CARET}.;
      }
    }
    o.x += uCaretI * (.36 * open / (1. + d * d / uReach) + .20 * exp(-d / 16.));
    // 刚落下的字，各荡开一圈
    for (int i = 0; i < ${HITS}; i++) {
      vec4 h = uHits[i];
      float r = length(w - h.xy);
      o.x += h.w * .22 * front(h.z * 900. - r, 22., 60.) * exp(-h.z * 7. - r / 260.);
    }
    // 发送键
    float b = length(w - uBtn.xy);
    o.y += uBtn.z * (.20 / (1. + b * b / (uBtn.w * uBtn.w * 5.)) + .42 * exp(-b / (uBtn.w * .7)));
    // 数字砸下来荡开的一圈
    float q = uPop.w * front(uPop.z - length((w - uPop.xy) * vec2(1., .8)), 30., 150.);
    o.x += .05 * q;
    o.z += .8 * q;
    gl_FragColor = o;
  }
`;
/** 受光的材质都带上这一段：lit(原来的颜色, 世界里的位置) 给回照亮以后的颜色，dither 加一点噪点，免得暗处有色带。 */
const LIGHT = /* glsl */ `
  uniform vec3 uAi; uniform sampler2D uLamps; uniform vec4 uArea;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  vec3 lit(vec3 base, vec2 w) {
    vec4 l = texture2D(uLamps, (w - uArea.xy) / uArea.zw); float lum = dot(base, vec3(.3, .6, .1));
    // 滤色：越亮加得越少，不会曝成死白
    return base + min(vec3(l.x + l.z * lum) + uAi * l.y, vec3(1.)) * (1. - base);
  }
  vec3 dither(vec3 c) { return c + (hash(gl_FragCoord.xy) - .5) / 160.; }
`;

/** 普通的叠法：预乘的透明度，不看深度。 */
export const blend = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
/** 光的叠法：滤色，越叠越亮，不会曝成死白。 */
const screen = { ...blend, blendDst: THREE.OneMinusSrcColorFactor };
/** 一块 1 × 1 的平面，正中是原点。 */
export const plane = new THREE.PlaneGeometry(1, 1);

/** 中间挖掉一块的方框：被上面完全盖住的地方不画，省一大片像素。z 是 1 的四个点是洞的角。 */
const frame = new THREE.BufferGeometry();
frame.setAttribute(
  "position",
  new THREE.BufferAttribute(
    new Float32Array([
      -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 1, 0.5, -0.5, 1, 0.5, 0.5,
      1, -0.5, 0.5, 1,
    ]),
    3,
  ),
);
frame.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);

/** 平板的顶点：vP 是平板自己的坐标，正中是原点；vW 是世界里的位置，取光用。 */
const SLAB_VERTEX = /* glsl */ `
  uniform vec2 uSize; uniform vec4 uHole; varying vec2 vP; varying vec2 vW;
  // 每边多画 1.5，边上才有地方抗锯齿
  void main() {
    vP = position.z > .5 ? mix(uHole.xy, uHole.zw, position.xy + .5) : position.xy * (uSize + 3.);
    vec4 w = modelMatrix * vec4(vP, 0., 1.);
    vW = w.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const SLAB_FRAGMENT = /* glsl */ `
  uniform vec2 uSize;
  uniform float uRadius, uTail, uAlpha, uGlow, uTop, uEdge, uLit;
  uniform vec4 uFill;
  uniform vec3 uEdgeColor, uTopColor;
  uniform sampler2D uMap;
  uniform vec4 uUV;
  uniform vec2 uShow;
  varying vec2 vP; varying vec2 vW;
  ${LIGHT}
  void main() {
    // 右下角可以另给：气泡的尾巴
    float r = uTail >= 0. && vP.x > 0. && vP.y < 0. ? uTail : uRadius;
    vec2 q = abs(vP) - uSize * .5 + r;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
    float w = max(fwidth(d), 1e-4);
    float cover = clamp(.5 - d / w, 0., 1.);
    vec2 s = vP / uSize + .5;
    cover *= step(uShow.x, s.x) * step(s.x, uShow.y);
    if (cover <= 0.) discard;
    vec4 c = vec4(uFill.rgb * uFill.a, uFill.a);
    #ifdef MAP
    vec4 m = texture2D(uMap, uUV.xy + s * uUV.zw); c = m + c * (1. - m.a);
    #endif
    float rim = clamp(.5 + (d + uEdge) / w, 0., 1.);
    if (uEdge > 0.) c = mix(c, vec4(uEdgeColor, 1.), rim * max(c.a, .001));
    float top = uTop > 0. ? clamp(.5 + (vP.y - uSize.y * .5 + uTop) / max(fwidth(vP.y), 1e-4), 0., 1.) : 0.;
    c = mix(c, vec4(uTopColor, 1.), top);
    vec3 rgb = c.a > 0. ? c.rgb / c.a : vec3(0.);
    rgb = mix(rgb, lit(rgb, vW), uLit) + uGlow * mix(uAi, vec3(1.), .35);
    gl_FragColor = vec4(dither(rgb) * c.a, c.a) * cover * uAlpha;
  }
`;
/**
 * 一块平板。w、h 是大小，按它自己的单位；radius 圆角；fill、alpha 底色；edge、edgeColor 描边；
 * top、topColor 上沿的一条线；map、uv 贴图和用哪一块（左、下、宽、高，0 到 1）；lit 受不受光；
 * order 画的先后；hole 是中间可以挖洞（u.uHole：左、下、右、上）。
 */
export function slab({
  w = 1,
  h = 1,
  radius = 0,
  fill = "#000000",
  alpha = 1,
  edge = 0,
  edgeColor = "#383838",
  top = 0,
  topColor = "#c8e98c",
  map = null,
  uv = [0, 0, 1, 1],
  lit = 1,
  order = 0,
  hole = false,
} = {}) {
  const base = rgb(fill);
  const m = new THREE.Mesh(
    hole ? frame : plane,
    new THREE.ShaderMaterial({
      ...blend,
      vertexShader: SLAB_VERTEX,
      fragmentShader: SLAB_FRAGMENT,
      defines: map ? { MAP: 1 } : {},
      uniforms: {
        ...light,
        uSize: { value: new THREE.Vector2(w, h) },
        uRadius: { value: radius },
        uTail: { value: -1 }, // 右下角另给的圆角，负的就是和别的一样
        uFill: { value: new THREE.Vector4(base.x, base.y, base.z, alpha) },
        uAlpha: { value: 1 },
        uGlow: { value: 0 }, // 自己发多亮的光
        uEdge: { value: edge },
        uEdgeColor: { value: rgb(edgeColor) },
        uTop: { value: top },
        uTopColor: { value: rgb(topColor) },
        uMap: { value: map },
        uUV: { value: new THREE.Vector4(...uv) },
        uLit: { value: lit },
        uShow: { value: new THREE.Vector2(-1, 2) }, // 从左到右只露出哪一截，0 到 1
        uHole: { value: new THREE.Vector4() },
      },
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/** 给回一个函数，每一帧叫一次：把这一刻的光算到一张小图上，盖住 light.uArea 那一块。width、height 是小图有多大。 */
export function lamps(renderer, width = 400, height = 712) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const scene = new THREE.Scene(),
    eye = new THREE.Camera(),
    mesh = new THREE.Mesh(
      plane,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        uniforms: { ...light, uLamps: { value: null } }, // 正在画的图不能同时拿来读
        fragmentShader: LAMPS,
        vertexShader: /* glsl */ `
          uniform vec4 uArea;
          varying vec2 vW;
          void main() {
            vW = uArea.xy + uv * uArea.zw;
            gl_Position = vec4(position.xy * 2., 0., 1.);
          }
        `,
      }),
    );
  mesh.frustumCulled = false;
  scene.add(mesh);
  light.uLamps.value = target.texture;
  return () => {
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
  };
}

/** 字在底板上的剪影，给光标的影子用。put(第几个, x, y, 字号, 多实) 摆好每个字，draw() 画到图上。 */
export function silhouettes(renderer, map, cells) {
  const target = new THREE.WebGLRenderTarget(512, 912, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const scene = new THREE.Scene(),
    eye = new THREE.Camera();
  light.uMask.value = target.texture;
  const all = cells.map((cell) => {
    const m = new THREE.Mesh(
      plane,
      new THREE.ShaderMaterial({
        ...blend,
        uniforms: {
          uArea: light.uArea,
          uMap: { value: map },
          uUV: { value: new THREE.Vector4(...cell.uv) },
          uAt: { value: new THREE.Vector4() },
        },
        vertexShader: /* glsl */ `
          uniform vec4 uArea, uAt, uUV;
          varying vec2 vUv;
          void main() {
            vUv = uUV.xy + uv * uUV.zw;
            vec2 w = uAt.xy + position.xy * uAt.z;
            gl_Position = vec4((w - uArea.xy) / uArea.zw * 2. - 1., 0., 1.);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform vec4 uAt;
          varying vec2 vUv;
          void main() {
            gl_FragColor = vec4(texture2D(uMap, vUv).a * uAt.w);
          }
        `,
      }),
    );
    m.frustumCulled = false;
    scene.add(m);
    return { m, box: cell.box };
  });
  return {
    put: (i, x, y, em, solid) => {
      all[i].m.visible = solid > 0;
      all[i].m.material.uniforms.uAt.value.set(x, y, em * all[i].box, solid);
    },
    draw() {
      const old = light.uMask.value,
        clear = renderer.getClearAlpha();
      light.uMask.value = null;
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setClearAlpha(clear);
      renderer.setRenderTarget(null);
      light.uMask.value = old;
    },
  };
}

/** 影子：一块平板投在下面的软影。u.uSize 是平板多大，u.uSoft 是边有多软，u.uAlpha 是多深。 */
export function shadow({ order = 0 } = {}) {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: {
        uSize: { value: new THREE.Vector2(1, 1) },
        uSoft: { value: 10 },
        uAlpha: { value: 0.5 },
      },
      vertexShader: /* glsl */ `
        uniform vec2 uSize;
        uniform float uSoft;
        varying vec2 vP;
        void main() {
          vP = position.xy * (uSize + 4. * uSoft);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0., 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec2 uSize;
        uniform float uSoft, uAlpha;
        varying vec2 vP;
        float s(float x) {
          return smoothstep(-1., 1., x);
        }
        void main() {
          vec2 h = uSize * .5;
          float a = s((vP.x + h.x) / uSoft) * s((h.x - vP.x) / uSoft) * s((vP.y + h.y) / uSoft) * s((h.y - vP.y) / uSoft);
          gl_FragColor = vec4(0., 0., 0., a * uAlpha);
        }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/** 一个有厚度的字叠几层：最上面一层是正面，下面的是侧壁。 */
export const LAYERS = SOFT ? 14 : 48;
/**
 * 一个有厚度的字：同一个字叠 u.uN 层（mesh.count 要一样多）。单位：字号 = 1。map、cell 是字模（ui.js 的 letters）和这个字在哪一格。
 * u.uFace、u.uWall 是正面和侧壁的颜色，u.uDepth 多厚，u.uDim 整体明暗。both 是翻过去以后背面也看得见。
 */
export function glyph(map, cell, order, { both = false } = {}) {
  const g = new THREE.InstancedMesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: {
        ...light,
        uMap: { value: map },
        uUV: { value: new THREE.Vector4(...cell.uv) },
        uBox: { value: cell.box },
        uInk: { value: new THREE.Vector4(...cell.ink) },
        uN: { value: 6 },
        uDepth: { value: 0.1 },
        uAlpha: { value: 1 },
        uFace: { value: rgb("#f7f7f7") },
        uWall: { value: new THREE.Vector3() },
        uGlow: { value: 0 },
        uDim: { value: 1 },
        uAiInk: { value: 0 }, // 1 是荧光绿的字：自己亮，不受光标照
      },
      vertexShader: /* glsl */ `
      uniform float uBox, uDepth, uN, uGlow, uDim, uCaretI, uAiInk;
      uniform vec4 uUV, uInk, uCaret, uBtn;
      uniform vec3 uFace, uWall, uAi;
      varying vec2 vUv, vW;
      varying float vTop;
      varying vec3 vC;
      void main() {
        float l = float(gl_InstanceID) / (uN - 1.); vec2 q = mix(uInk.xy, uInk.zw, uv);
        vUv = uUV.xy + q * uUV.zw;
        vec4 w = modelMatrix * vec4((q - .5) * uBox, l * uDepth, 1.);
        gl_Position = projectionMatrix * viewMatrix * w;
        vW = w.xy;
        vTop = step(.99, l);
        // 正面是白的，侧壁靠光标和发送键照亮
        float d = length(w.xy - (uCaret.xy + uCaret.zw) * .5), b = length(w.xy - uBtn.xy);
        vec3 side = (uWall.y > 0. ? uWall * (.62 + .38 * l) : vec3(.05 + .16 * l * l)) + uCaretI * .62 / (1. + d * d / 5200.) * l * l + uAi * uBtn.z * .5 / (1. + b * b / 9000.);
        vC = l > .99 ? uFace * uDim + uGlow * .4 : side * uDim;
        if (uAiInk > 0.) vC = l > .99 ? uAi * uDim + uGlow * .4 : uAi * uDim * (.10 + .20 * l * l);
      }
      `,
      fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlpha, uCaretI, uAiInk;
      uniform vec4 uCaret;
      uniform vec3 uAi;
      varying vec2 vUv, vW;
      varying float vTop;
      varying vec3 vC;
      void main() {
        float s = texture2D(uMap, vUv).a;
        // 放大时把软边收紧，字再大也是利的
        float w = max(fwidth(s), .02);
        float a = mix(s, clamp((s - .5) / w + .5, 0., 1.), smoothstep(.5, .12, w));
        vec3 c = vC;
        if (vTop > .5) {
          // 正面：朝着光标的那边亮，背着的暗一点；棱上有一道倒角，接住光
          vec2 e = vec2(2.6) / vec2(textureSize(uMap, 0)), to = (uCaret.xy + uCaret.zw) * .5 - vW;
          float far = length(to), I = uAiInk > 0. ? 0. : min(uCaretI, 1.);
          vec2 n = vec2(texture2D(uMap, vUv - vec2(e.x, 0.), 2.).a - texture2D(uMap, vUv + vec2(e.x, 0.), 2.).a, texture2D(uMap, vUv - vec2(0., e.y), 2.).a - texture2D(uMap, vUv + vec2(0., e.y), 2.).a);
          c *= uAiInk > 0. ? .86 : mix(1., .925 + .10 / (1. + far * far / 9000.), I);
          c += (uAiInk > 0. ? uAi : vec3(1.)) * (dot(n, normalize(to + .001)) * .5 * I - length(n) * .10) * smoothstep(.5, .2, w);
        }
        gl_FragColor = vec4(clamp(c, 0., 1.) * a, a) * uAlpha;
      }
      `,
      side: both ? THREE.DoubleSide : THREE.FrontSide,
    }),
    LAYERS,
  );
  const still = new THREE.Matrix4();
  for (let i = 0; i < LAYERS; i++) g.setMatrixAt(i, still);
  g.renderOrder = order;
  g.frustumCulled = false;
  g.u = g.material.uniforms;
  return g;
}

/** 字还在半空时投在底上的影子。u.uSoft 是多软，u.uAlpha 是多深。 */
export function glyphShadow(map, cell, order) {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: {
        uMap: { value: map },
        uUV: { value: new THREE.Vector4(...cell.uv) },
        uBox: { value: cell.box },
        uSoft: { value: 0 },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform float uBox;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uBox, 0., 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec4 uUV;
        uniform float uSoft, uAlpha;
        varying vec2 vUv;
      void main() {
        float a = 0.;
        for (int i = 0; i < 12; i++) {
          float k = float(i) * 2.399, r = sqrt(float(i) / 12.) * uSoft;
          vec2 p = clamp(vUv + r * vec2(cos(k), sin(k)), .01, .99);
          a += texture2D(uMap, uUV.xy + p * uUV.zw, 2. + uSoft * 30.).a;
        }
        gl_FragColor = vec4(0., 0., 0., a / 12. * uAlpha);
      }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/** 一团圆的光，永远面对镜头。不写 color 就是荧光绿。u.uSize 多大，u.uI 多亮，u.uHot 是正中烧白多少。 */
export function glow({ order = 90, color = null } = {}) {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...screen,
      uniforms: {
        uC: color ? { value: rgb(color) } : light.uAi,
        uSize: { value: 100 },
        uI: { value: 0 },
        uHot: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform float uSize;
        varying vec2 vP;
        void main() {
          vP = position.xy * 2.;
          vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
          c.xy += vP * uSize;
          gl_Position = projectionMatrix * c;
        }
      `,
      fragmentShader: /* glsl */ `uniform vec3 uC; uniform float uI, uHot; varying vec2 vP;
        void main() {
          float r = length(vP);
          float v = (exp(-r * r * 9.) * .6 + exp(-r * 3.5) * .4) * smoothstep(1., .6, r);
          gl_FragColor = vec4(mix(uC, vec3(1.), clamp(uHot * exp(-r * 11.), 0., 1.)) * clamp(v * uI, 0., 1.), 0.);
        }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/**
 * 炸开时四散的火星，count 颗：每一颗是一道顺着速度拉长的光，位置全按公式算。color 是颜色，far 飞多远，life 亮多久（秒），
 * size 多粗，fall 往下掉多快。u.uFrom 是从哪里炸开，u.uT 是炸了多久。
 */
export function sparks(count, order, { color, far, life, size, fall }) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.attributes.position = plane.attributes.position;
  geo.instanceCount = count;
  const seeds = new Float32Array(count * 4);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count * 4; i++) seeds[i] = rnd();
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  const m = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: {
        uC: { value: rgb(color) },
        uT: { value: -1 },
        uFrom: { value: new THREE.Vector3() },
        uI: { value: 1 },
      },
      vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uT;
      uniform vec3 uFrom;
      varying float vA;
      varying vec2 vQ;
      varying float vHot;
      vec3 at(float t) {
        float a = aSeed.x * 6.2832, e = aSeed.y * 1.5;
        vec3 dir = normalize(vec3(cos(a) * cos(e), sin(a) * cos(e) * 1.3 + .25, sin(e) * .9));
        float far = mix(${far[0].toFixed(1)}, ${far[1].toFixed(1)}, aSeed.z * aSeed.z);
        return uFrom + dir * far * (1. - exp(-max(t, 0.) * mix(3., 7., aSeed.w))) + vec3(0., -${fall.toFixed(1)} * t * t, 0.);
      }
      void main() {
        float life = mix(${life[0].toFixed(2)}, ${life[1].toFixed(2)}, aSeed.w);
        vec4 a = projectionMatrix * viewMatrix * vec4(at(uT), 1.), b = projectionMatrix * viewMatrix * vec4(at(uT - .022), 1.);
        vec2 A = a.xy / a.w * vec2(540., 960.), B = b.xy / b.w * vec2(540., 960.), v = A - B;
        float l = length(v);
        vec2 d = l > .01 ? v / l : vec2(1., 0.), nn = vec2(-d.y, d.x);
        float thick = clamp(mix(1.2, 4.6, aSeed.x) * ${(1300 * size).toFixed(1)} / a.w, .8, 9.);
        vec2 p = mix(B, A, position.x + .5) + d * position.x * thick * 2. + nn * position.y * thick * 2.;
        vQ = position.xy * 2.;
        vHot = aSeed.y;
        vA = uT < 0. || uT > life || a.w < 40. || b.w < 40. ? 0. : (1. - uT / life) * min(1., 60. / (l + 20.) + .35);
        gl_Position = vA > 0. ? vec4(p / vec2(540., 960.), 0., 1.) : vec4(2., 2., 2., 1.);
      }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uC;
        uniform float uI;
        varying float vA, vHot;
        varying vec2 vQ;
        void main() {
          float e = exp(-vQ.y * vQ.y * 5.) * smoothstep(1., .7, abs(vQ.x)) * mix(.25, 1., vQ.x * .5 + .5);
          gl_FragColor = vec4(mix(uC, vec3(1.), vHot * .6) * e * vA * uI, 0.);
        }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/**
 * 预览里的成片：倒数。底一直是深的，扫过去的那一扇只把圆环和数字染成荧光绿。digits 是数字的字模。
 * u.uStage 是第几个数字（0 是还没有，3 是最后的 1），u.uCell 是哪一格，u.uEm 多大，u.uSweep 扫了多少，
 * u.uRing 圆环画出来多少，u.uHit 是砸下来那一下的光，u.uPulse 是 1 的背后亮起来多少。
 */
export function countdown(w, h, digits, order) {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      vertexShader: SLAB_VERTEX,
      uniforms: {
        ...light,
        uSize: { value: new THREE.Vector2(w, h) },
        uDigits: { value: digits.map },
        uCell: { value: new THREE.Vector4() },
        uEm: { value: 1 },
        uSweep: { value: 0 },
        uStage: { value: 0 },
        uRing: { value: 1 },
        uPulse: { value: 0 },
        uHit: { value: 0 },
      },
      fragmentShader: /* glsl */ `
      uniform vec2 uSize;
      uniform sampler2D uDigits;
      uniform vec4 uCell;
      uniform float uEm, uSweep, uStage, uRing, uPulse, uHit;
      varying vec2 vP, vW;
      ${LIGHT}
      float line(float d, float w) {
        float f = max(fwidth(d), 1e-4);
        return clamp((w * .5 - abs(d)) / f + .5, 0., 1.);
      }
      void main() {
        vec2 p = vP; float r = length(p);
        vec3 ink = vec3(.051), paper = vec3(.969);
        float a = atan(p.x, p.y); a = a < 0. ? a + 6.28318 : a; // 从正上方顺时针
        bool sweeping = uSweep > 0. && uSweep < 1.;
        float cut = uSweep * 6.28318, pw = length(fwidth(p)) * .7;
        float swept = uSweep <= 0. ? 0. : uSweep >= 1. ? 1. : clamp((cut - a) / (pw / max(r, 1.)) + .5, 0., 1.);
        if (sweeping && p.y > 0. && abs(p.x) < pw) swept = clamp(p.x / pw + .5, 0., 1.); // 十二点那条边
        vec2 q = p / uEm + .5; float s = texture2D(uDigits, uCell.xy + clamp(q, .004, .996) * uCell.zw).a;
        float sw = max(fwidth(s), .02);
        float g = mix(s, clamp((s - .5) / sw + .5, 0., 1.), smoothstep(.5, .12, sw));
        vec3 fg = mix(paper, uAi, swept);
        if (uStage < .5) g = 0.;
        if (uStage > 2.5) fg = uAi;
        float R = uSize.x * .455;
        vec3 c = ink;
        // 圆环：细的一圈一直在，扫过的那一截变成粗的荧光绿；一圈刻度
        float drawn = step(a, uRing * 6.2832), tick = line(mod(a + .02618, .05236) * r - .02618 * r, 1.6) * step(R - 17., r) * step(r, R - 9.);
        c = mix(c, vec3(.36), (line(r - R, 2.) * .8 + tick * .7) * drawn);
        c = mix(c, vec3(.30), max(line(p.x, 1.2), line(p.y, 1.2)) * .5);
        if (uStage > .5 && uStage < 2.5) {
          c = mix(c, uAi, line(r - R, 9.) * swept);
          // 指针：一条亮边，后面拖一扇很暗的光
          float late = cut - a;
          if (sweeping) c += uAi * (late > 0. ? exp(-late * 2.6) * .13 * smoothstep(R + 2., R - 2., r) : 0.) + uAi * line((a - cut) * r, 3.) * step(r, R + 5.) * .9;
        }
        // 数字砸下来的那一下，从背后亮一圈
        c += uAi * uHit * .28 * exp(-r / 190.);
        if (uStage > 2.5) c = mix(c, uAi, clamp(uPulse * (.30 + .9 * exp(-r / 260.)), 0., 1.));
        c = mix(c, fg, g);
        // 上下两条边收得暗一点
        c = mix(vec3(.02), c, clamp((uSize.y * .5 - abs(p.y)) / max(fwidth(p.y), 1e-4) + .5, 0., 1.));
        vec2 e = uSize * .5 - abs(vP);
        float rim = clamp(min(e.x / max(fwidth(vP.x), 1e-4), e.y / max(fwidth(vP.y), 1e-4)) + .5, 0., 1.);
        gl_FragColor = vec4(c, 1.) * rim;
      }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/** 飞着的字身后拖的光带，count 条，每条 length 个点。宽度在屏幕上算，永远面对镜头。lay 摆一条，u.uI 是多亮。 */
export function ribbons(count, length, order) {
  const at = new Float32Array(count * length * 2 * 3),
    side = new Float32Array(count * length * 2 * 2),
    index = [];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < length; k++) {
      const n = (i * length + k) * 2;
      side.set([-1, k / (length - 1), 1, k / (length - 1)], n * 2);
      if (k) index.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geo.setAttribute("aSide", new THREE.BufferAttribute(side, 2));
  geo.setIndex(index);
  const m = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      ...screen,
      side: THREE.DoubleSide,
      uniforms: { uAi: light.uAi, uI: { value: 0 } },
      vertexShader: /* glsl */ `attribute vec2 aSide; varying vec2 vS; void main() { vS = aSide; gl_Position = vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAi;
        uniform float uI;
        varying vec2 vS;
        void main() {
          float k = 1. - vS.y;
          gl_FragColor = vec4(uAi * uI * k * k * (.35 + .65 * exp(-vS.x * vS.x * 5.)) * smoothstep(1., .8, abs(vS.x)), 0.);
        }
      `,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = order;
  m.u = m.material.uniforms;
  const a = new THREE.Vector3(),
    pts = [];
  /** 摆第 i 条：points 是从头到尾的世界坐标，wide 是头上多宽（世界单位）。 */
  m.lay = (i, camera, points, wide) => {
    points.forEach((p, k) => {
      a.copy(p).applyMatrix4(camera.matrixWorldInverse);
      const far = Math.max(-a.z, 1);
      a.applyMatrix4(camera.projectionMatrix);
      pts[k] = [
        a.x * 540,
        a.y * 960,
        (wide * 960 * camera.projectionMatrix.elements[5]) / far,
        far < 5,
      ];
    });
    for (let k = 0; k < length; k++) {
      const [x, y, w, bad] = pts[k],
        p = pts[Math.max(k - 1, 0)],
        q = pts[Math.min(k + 1, length - 1)];
      let dx = q[0] - p[0],
        dy = q[1] - p[1];
      const l = Math.hypot(dx, dy) || 1,
        half = bad ? 0 : w * 0.5 * (1 - (0.85 * k) / (length - 1)) * Math.min(1, l / 6);
      dx /= l;
      dy /= l;
      const n = (i * length + k) * 6;
      at.set(
        [
          (x - dy * half) / 540,
          (y + dx * half) / 960,
          0,
          (x + dy * half) / 540,
          (y - dx * half) / 960,
          0,
        ],
        n,
      );
    }
    geo.attributes.position.needsUpdate = true;
  };
  return m;
}

/** 整个屏幕上盖一层：kind 是 "vignette" 就是暗角，不然是一整片荧光绿。u.uI 是多浓。 */
export function cover(kind, order) {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: { uC: light.uAi, uI: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy * 2.; gl_Position = vec4(vP, 0., 1.); }`,
      fragmentShader:
        kind === "vignette"
          ? /* glsl */ `
            uniform float uI;
            varying vec2 vP;
            void main() {
              float r = length(vP * vec2(.75, .92));
              gl_FragColor = vec4(0., 0., 0., smoothstep(.45, 1.35, r) * uI);
            }
          `
          : /* glsl */ `uniform vec3 uC; uniform float uI; void main() { gl_FragColor = vec4(uC, 1.) * uI; }`,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/** 一整片荧光绿从一个点荡开，盖住底下的一切：前沿亮一圈，点上留一团热（u.uHot）。u.uAt 是从哪里（屏幕上的像素，左上是原点），u.uR 是荡开多远。 */
export function burst(order) {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: {
        uC: light.uAi,
        uAt: { value: new THREE.Vector2() },
        uR: { value: 0 },
        uHot: { value: 0 },
        uI: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() {
          vP = vec2(position.x + .5, .5 - position.y) * vec2(1080., 1920.);
          gl_Position = vec4(position.xy * 2., 0., 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uC;
        uniform vec2 uAt;
        uniform float uR, uHot, uI;
        varying vec2 vP;
      void main() {
        float r = length(vP - uAt), d = r - uR, a = clamp(.5 - d / 3., 0., 1.);
        float hot = clamp(.75 * exp(-d * d / 9000.) + uHot * exp(-r / 420.), 0., 1.);
        gl_FragColor = vec4(mix(uC, vec3(1.), hot), 1.) * a * uI;
      }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}

/** 最后一步：整张画先画大 scale 倍，亮的地方晕开，再合到屏幕上。底可以是透明的。给回一个函数，每一帧叫一次：(场景, 镜头, 晕多少)。 */
export function finish(renderer, { scale = 1.5 } = {}) {
  const opts = {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    },
    W = 1080,
    H = 1920;
  const page = new THREE.WebGLRenderTarget(W * scale, H * scale, {
      ...opts,
      type: THREE.HalfFloatType,
      samples: 4,
    }),
    small = [0, 1].map(
      () => new THREE.WebGLRenderTarget(270, 480, { ...opts, type: THREE.HalfFloatType }),
    );
  const eye = new THREE.Camera(),
    scene = new THREE.Scene(),
    vertexShader = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }`;
  const flat = (fragmentShader, uniforms) => {
    const m = new THREE.Mesh(
      plane,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        vertexShader,
        fragmentShader,
        uniforms,
      }),
    );
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const blur = flat(
    /* glsl */ `
      uniform sampler2D uFrom;
      uniform vec2 uStep;
      uniform float uCut;
      varying vec2 vUv;
      void main() {
        vec3 s = vec3(0.);
        float n = 0.;
        for (int i = -12; i <= 12; i++) {
          float x = float(i), k = exp(-x * x / 60.);
          vec3 c = texture2D(uFrom, vUv + uStep * x).rgb;
          s += k * (uCut > 0. ? max(c - uCut, 0.) / (1. - uCut) : c);
          n += k;
        }
        gl_FragColor = vec4(s / n, 1.);
      }
    `,
    { uFrom: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } },
  );
  const last = flat(
    /* glsl */ `
      uniform sampler2D uMap, uSoft;
      uniform float uBloom;
      varying vec2 vUv;
    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * .1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    void main() {
      vec4 c = texture2D(uMap, vUv);
      vec3 b = texture2D(uSoft, vUv).rgb * uBloom;
      vec3 o = c.rgb + b * (1. - c.rgb);
      o += (hash(gl_FragCoord.xy) - .5) / 200. * c.a;
      gl_FragColor = vec4(clamp(o, 0., 1.), clamp(max(c.a, max(o.r, max(o.g, o.b))), 0., 1.));
    }
    `,
    { uMap: { value: page.texture }, uSoft: { value: small[1].texture }, uBloom: { value: 0 } },
  );
  const show = (m, to) => {
    blur.visible = last.visible = false;
    m.visible = true;
    renderer.setRenderTarget(to);
    renderer.render(scene, eye);
  };
  const pass = (from, to, x, y, cut) => {
    blur.material.uniforms.uFrom.value = from;
    blur.material.uniforms.uStep.value.set(x, y);
    blur.material.uniforms.uCut.value = cut;
    show(blur, to);
  };
  return (world, camera, bloom) => {
    renderer.setRenderTarget(page);
    renderer.clear();
    renderer.render(world, camera);
    pass(page.texture, small[0], 1 / 270, 0, 0.55);
    pass(small[0].texture, small[1], 0, 1 / 480, 0);
    last.material.uniforms.uBloom.value = bloom;
    show(last, null);
  };
}

/** 浮在字前面的微尘，count 粒：离镜头近的虚成大圆斑，远的是一个小亮点；光标照白，发送键照绿；字一落地，附近的就被震开。box 是它们待的那一块空间：[左, 下, 近处的 z 从多少起, 宽, 高, 深]。 */
export function dust(count, order, box) {
  const roll = random(77),
    seeds = new Float32Array(count * 4),
    geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.attributes.position = plane.attributes.position;
  geo.instanceCount = count;
  for (let i = 0; i < seeds.length; i++) seeds[i] = roll();
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  const m = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      ...screen,
      uniforms: {
        ...light,
        uT: { value: 0 },
        uI: { value: 1 },
        uFar: { value: 400 },
        uLow: { value: new THREE.Vector3(...box.slice(0, 3)) },
        uBox: { value: new THREE.Vector3(...box.slice(3)) },
      },
      vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uT, uI, uFar, uCaretI;
      uniform vec3 uLow, uBox, uAi;
      uniform vec4 uCaret, uBtn, uHits[4];
      varying vec2 vP;
      varying vec3 vC;
      varying float vSoft;
      void main() {
        vec3 p = uLow + uBox * vec3(aSeed.x, aSeed.y, aSeed.z * aSeed.z);
        p += 9. * vec3(sin(uT * (1. + aSeed.w) + aSeed.x * 40.), sin(uT * (.8 + aSeed.z) + aSeed.y * 40.) + uT * 1.2, sin(uT * 1.3 + aSeed.w * 40.));
        for (int i = 0; i < 4; i++) {
          vec4 h = uHits[i];
          vec2 d = p.xy - h.xy;
          float r = length(d);
          p += vec3(d / max(r, 1.), .7) * h.w * 26. * exp(-r / 90.) * (1. - exp(-h.z * 16.)) * exp(-h.z * 1.6);
        }
        vec4 v = viewMatrix * vec4(p, 1.); float far = -v.z, blur = abs(uFar / max(far, 1.) - 1.);
        float size = .5 + 1.1 * aSeed.w * aSeed.w, wide = size + blur * 15.;
        vP = position.xy * 2.;
        vSoft = clamp(blur * 2.2, 0., 1.);
        float a = length(p.xy - (uCaret.xy + uCaret.zw) * .5), b = length(p.xy - uBtn.xy);
        vC = (vec3(1.) * uCaretI / (1. + a * a / 9000.) + uAi * uBtn.z * .9 / (1. + b * b / 5000.) + .03) * uI * mix(1., .16, vSoft) * smoothstep(20., 90., far);
        v.xy += vP * wide; gl_Position = projectionMatrix * v;
      }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vP;
        varying vec3 vC;
        varying float vSoft;
        void main() {
          float r = length(vP);
          float disc = smoothstep(1., .86, r) * (.72 + .28 * smoothstep(.5, .95, r)), dot = exp(-r * r * 5.) * smoothstep(1., .7, r);
          gl_FragColor = vec4(vC * mix(dot, disc, vSoft), 0.);
        }
      `,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
}
export { THREE };
