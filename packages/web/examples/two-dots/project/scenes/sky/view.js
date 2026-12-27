// 出画：天 → 龙和人（three.js）→ 云（半幅大小，按深度盖在前后）→ 雨和光 → 亮处漫光 → 收成屏幕的颜色，裁进预览那一块。
//   const view = createView(canvas);  view.scene 放有深度的东西，view.glow 放叠在最上面的光，view.bolts 放闪电（在龙背后）；view.draw({ … }) 每帧一次。
import * as THREE from "three";
import { CLOUDS, NOISE, SKY, TOPS } from "./air.js";
import { createMoon } from "../../code/moon.js";

const ACROSS = new THREE.Vector3(1, 0, 0);
const NEAR = 0.1,
  FAR = 500;
const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`;
const HEAD = `precision highp float; in vec2 vUv; out vec4 o;`;
const MIX = `${HEAD} uniform sampler2D uScene, uVolume, uBolt, uDepth; uniform vec3 uEdge; uniform float uBoltOn;
float away(float z){ return ${(NEAR * FAR).toFixed(1)} / (${FAR.toFixed(1)} - z * ${(FAR - NEAR).toFixed(1)}); }
void main(){ vec2 px = 1. / vec2(textureSize(uVolume, 0)); vec4 v = vec4(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) v += texture(uVolume, vUv + vec2(x, y) * px * .8) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  float z = texture(uDepth, vUv).r; vec3 c = texture(uScene, vUv).rgb, bolt = uBoltOn > 0. ? texture(uBolt, vUv).rgb : vec3(0.);
  // 闪电从背后照出来的一条细边：旁边比自己远得多的地方就是边，朝着闪电的那一侧更亮
  if (uEdge.z > .01 && z < .99999) { float me = away(z), sum = 0.; vec2 out2 = vec2(0.);
    for (int i = 0; i < 16; i++) { float a = float(i) * .7854 + (i > 7 ? .39 : 0.); vec2 d = vec2(cos(a), sin(a)); float k = smoothstep(.22, 1.1, away(texture(uDepth, vUv + d * (i > 7 ? 4.2 : 2.) / vec2(1080., 1920.)).r) - me); sum += k; out2 += d * k; }
    float side = dot(normalize(out2 + 1e-5), normalize((uEdge.xy - vUv) * vec2(1080., 1920.))) * .5 + .5;
    c += mix(vec3(.3, .22, 1.), vec3(.62, .66, 1.), side * side) * uEdge.z * min(sum / 5., 1.) * mix(.3, 1., side); }
  c = c * (1. - v.a) + v.rgb + bolt * (z < .99999 ? 0. : 1. - .35 * v.a) + v.rgb * bolt.b * .5;
  o = vec4(min(c, vec3(40.)), 1.); }`;
const DOWN = `${HEAD} uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 c = vec3(0.); float s = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 a = texture(uFrom, vUv + vec2(x, y) * uStep * 1.2).rgb; if (uFirst > .5) w /= 1. + max(a.r, max(a.g, a.b)) * .3; c += a * w; s += w; }
  o = vec4(c / s, 1.); }`;
const UP = `${HEAD} uniform sampler2D uFrom, uSame; uniform vec2 uStep; uniform float uMix;
void main(){ vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  o = vec4(mix(texture(uSame, vUv).rgb, c, uMix), 1.); }`;
/* 远处虚掉的样子，先在小图上糊好 */
const BLUR = `${HEAD} uniform sampler2D uFrom;
void main(){ vec3 b = vec3(0.); vec2 st = 1.1 / vec2(textureSize(uFrom, 0));
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) if (abs(x * y) < 4) b += texture(uFrom, vUv + vec2(x, y) * st).rgb / 21.;
  o = vec4(b, 1.); }`;
/* 收尾。uSoft 是远处虚多少；uRect 是预览那一块（左、上、右、下），uRound 圆角 */
const FINISH = `${HEAD} uniform sampler2D uFrom, uGlow, uBlur, uDepth; uniform vec4 uRect; uniform float uRound, uSoft, uGlowK, uSeed;
vec3 tone(vec3 c){ return pow(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
void main(){
  vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), uv = vUv;
  vec2 off = (uv - .5) * .0007; vec3 c = texture(uFrom, uv).rgb; c.r = texture(uFrom, uv - off).r; c.b = texture(uFrom, uv + off).b;
  if (uSoft > 0.) c = mix(c, texture(uBlur, uv).rgb, uSoft * step(.99999, texture(uDepth, uv).r));
  c = mix(c, texture(uGlow, uv).rgb, uGlowK);
  vec2 v = (px - (uRect.xy + uRect.zw) * .5) / (uRect.zw - uRect.xy);
  c = tone(c * .95 * pow(1. - .42 * smoothstep(.36, .8, length(v)), 2.));   // 暗角压的是光，亮透了的地方还是白的
  c += (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022;
  vec2 h = (uRect.zw - uRect.xy) * .5, q = abs(px - uRect.xy - h) - h + uRound; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound;
  o = vec4(mix(vec3(.047), c, smoothstep(.7, -.7, d)), 1.); }`;

export function createView(canvas) {
  const density = globalThis.aq?.view?.pixelRatio ?? 1,
    W = Math.round(1080 * density),
    H = Math.round(1920 * density);
  Object.assign(canvas, { width: W, height: H });
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.autoClear = false;
  const target = (w, h, more) =>
    new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      ...more,
    });
  const main = target(W, H, {
      depthBuffer: true,
      samples: 4,
      depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType),
    }),
    volume = target(W / 2, H / 2),
    tops = target(1024, 1024),
    bolt = target(W, H),
    whole = target(W, H),
    down = Array.from({ length: 6 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    soft = target(down[1].width, down[1].height),
    up = down.slice(0, -1).map((t) => target(t.width, t.height));

  const uniforms = {};
  const V = THREE;
  const start = {
    uNoise: null,
    uDepth: main.depthTexture,
    uScene: main.texture,
    uVolume: volume.texture,
    uBolt: bolt.texture,
    uBoltOn: 0,
    uEdge: new V.Vector3(),
    uFrom: null,
    uSame: null,
    uGlow: null,
    uBlur: soft.texture,
    uTops: tops.texture,
    uEye: new V.Vector3(),
    uMoon: new V.Vector3(0, 1, 0),
    uInvProj: new V.Matrix4(),
    uCam: new V.Matrix4(),
    uStarCam: new V.Matrix4(),
    uSunAt: new V.Vector3(0, 0, 1),
    uMoonShow: 0,
    uBehind: 0,
    uStep: new V.Vector2(),
    uFlash: [0, 1, 2].map(() => new V.Vector4()),
    uAxis: new V.Vector4(),
    uShade: Array.from({ length: 14 }, () => new V.Vector4()),
    uKey: new V.Vector3(0, 1, 0),
    uShadeOn: 0,
    uR: 4000,
    uZoom: 0,
    uFlow: 0,
    uDusk: 0,
    uSpace: 0,
    uStars: 0,
    uStorm: 0,
    uRect: new V.Vector4(0, 0, 1080, 1920),
    uRound: 0,
    uSoft: 0,
    uGlowK: 0.1,
    uFirst: 0,
    uMix: 0,
    uSeed: 0,
  };
  for (const [name, value] of Object.entries(start)) uniforms[name] = { value };

  const tri = new THREE.BufferGeometry();
  tri.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const flat = new THREE.Camera(),
    screen = new THREE.Scene(),
    sheet = new THREE.Mesh(tri);
  sheet.frustumCulled = false;
  screen.add(sheet);
  const full = (fragmentShader, own = uniforms) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader,
      uniforms: own,
      depthTest: false,
      depthWrite: false,
    });
  const put = (values) => {
    for (const [name, value] of Object.entries(values)) {
      if (Array.isArray(value) && uniforms[name].value?.set) uniforms[name].value.set(...value);
      else uniforms[name].value = value;
    }
  };
  const paint = (material, to, values) => {
    if (values) put(values);
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };
  // 噪声画一次就够
  const noise = new THREE.WebGL3DRenderTarget(96, 96, 96, { depthBuffer: false });
  Object.assign(noise.texture, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    wrapR: THREE.RepeatWrapping,
  });
  const slice = { z: { value: 0 } },
    maker = full(NOISE, slice);
  sheet.material = maker;
  for (let i = 0; i < 96; i++) {
    slice.z.value = (i + 0.5) / 96;
    renderer.setRenderTarget(noise, i);
    renderer.render(screen, flat);
  }
  maker.dispose();
  uniforms.uNoise.value = noise.texture;

  Object.assign(uniforms, createMoon(renderer).uniforms);
  const passes = {
    sky: full(SKY),
    tops: full(TOPS),
    clouds: full(CLOUDS),
    mix: full(MIX),
    down: full(DOWN),
    blur: full(BLUR),
    up: full(UP),
    finish: full(FINISH),
  };
  const scene = new THREE.Scene(),
    glow = new THREE.Scene(),
    bolts = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  return {
    scene,
    glow,
    bolts,
    camera,
    uniforms,
    /** 镜头：at 在哪，to 看着哪，roll 歪几度；f 焦距（像素），x、y 是看着的那一点落在画面的哪里。 */
    aim({ at, to, roll = 0, f = 1500, x = 540, y = 960 }) {
      camera.position.set(...at);
      camera.up.set(0, 1, 0);
      camera.lookAt(...to);
      camera.rotateZ((roll * Math.PI) / 180);
      const k = NEAR / f;
      camera.projectionMatrix.makePerspective(
        -x * k,
        (1080 - x) * k,
        y * k,
        -(1920 - y) * k,
        NEAR,
        FAR,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
    },
    /** 画面上的一点（像素）是世界里的哪个方向。bow 是看云和星球的那只眼睛低了多少头。 */
    ray: (x, y, bow = 0) =>
      new THREE.Vector3(x / 540 - 1, 1 - y / 960, 0.5)
        .unproject(camera)
        .sub(camera.position)
        .normalize()
        .applyAxisAngle(ACROSS, -bow),
    /** 世界里的一点在画面的哪里（像素）。 */
    project(p) {
      const q = p.clone().project(camera);
      return [(q.x + 1) * 540, (1 - q.y) * 960];
    },
    /** values 是着色器要的量，名字见 start。 */
    draw({ bow = 0, ...values }) {
      put(values);
      put({
        uInvProj: camera.projectionMatrixInverse,
        uStarCam: camera.matrixWorld,
        uCam: new THREE.Matrix4().makeRotationAxis(ACROSS, -bow).multiply(camera.matrixWorld),
      });
      renderer.setRenderTarget(main);
      renderer.clear(true, true, false);
      paint(passes.sky, main);
      renderer.render(scene, camera);
      paint(passes.tops, tops);
      paint(passes.clouds, volume);
      if (values.uBoltOn) {
        renderer.setRenderTarget(bolt);
        renderer.clear(true, false, false);
        renderer.render(bolts, camera);
      }
      paint(passes.mix, whole);
      renderer.render(glow, camera);
      down.forEach((to, i) => {
        const from = i ? down[i - 1] : whole;
        paint(passes.down, to, {
          uFrom: from.texture,
          uStep: [1 / from.width, 1 / from.height],
          uFirst: i ? 0 : 1,
        });
      });
      let last = down.at(-1);
      for (let i = up.length - 1; i >= 0; i--) {
        paint(passes.up, up[i], {
          uFrom: last.texture,
          uSame: down[i].texture,
          uStep: [1 / last.width, 1 / last.height],
          uMix: 0.62,
        });
        last = up[i];
      }
      if (values.uSoft > 0) paint(passes.blur, soft, { uFrom: down[1].texture });
      paint(passes.finish, null, { uFrom: whole.texture, uGlow: last.texture });
    },
  };
}
