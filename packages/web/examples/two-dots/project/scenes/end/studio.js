// 摄影棚：背景（一整块着色器）加三维的东西，亮的地方漫一层光，收成屏幕的颜色，压一点暗角和颗粒。
import * as THREE from "three";

export const FULL = `out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`;
const DOWN = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 c = vec3(0.); float s = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.);
  vec3 a = texture(uFrom, vUv + vec2(x, y) * uStep * 1.2).rgb; if (uFirst > .5) a = max(a - .82, 0.); c += a * w; s += w; } o = vec4(c / s, 1.); }`;
const UP = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uSame; uniform vec2 uStep;
void main(){ vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  o = vec4(texture(uSame, vUv).rgb + c * .9, 1.); }`;
// uSpark：屏幕上一粒光（x、y 像素、多大、多亮）；uVig 暗角；uDim 整个暗下来
const FINISH = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uGlow; uniform float uBloom, uVig, uDim, uSeed; uniform vec4 uSpark;
void main(){ vec3 c = texture(uFrom, vUv).rgb + texture(uGlow, vUv).rgb * uBloom;
  vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), q = (vUv - vec2(.5, .44)) * vec2(1., 1.12); c *= 1. - uVig * smoothstep(.28, .82, length(q)); c *= uDim;
  float d = distance(px, uSpark.xy) / max(uSpark.z, .001); c += uSpark.w * (vec3(1., .86, .6) * exp(-d * d) * 3. + vec3(1., .5, .16) * .22 / (1. + d * d * .16));
  vec3 k = max(c - .8, 0.); c = min(c, .8) + .2 * (1. - exp(-k * 2.2)); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022; o = vec4(c, 1.); }`;

export function createStudio(canvas) {
  const k = globalThis.aq?.view?.pixelRatio ?? 1,
    W = Math.round(1080 * k),
    H = Math.round(1920 * k);
  Object.assign(canvas, { width: W, height: H });
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const target = (w, h, more) =>
    new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      ...more,
    });
  const main = target(W, H, { depthBuffer: true, samples: 4 }),
    down = Array.from({ length: 6 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    up = down.slice(0, -1).map((t) => target(t.width, t.height));
  const tri = new THREE.BufferGeometry();
  tri.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const u = Object.fromEntries(["uFrom", "uSame", "uGlow"].map((n) => [n, { value: null }]));
  Object.assign(u, {
    uStep: { value: new THREE.Vector2() },
    uFirst: { value: 0 },
    uBloom: { value: 0.14 },
    uVig: { value: 0 },
    uDim: { value: 1 },
    uSeed: { value: 0 },
    uSpark: { value: new THREE.Vector4(0, 0, 1, 0) },
  });
  const pass = (fragmentShader) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader,
      uniforms: u,
      depthTest: false,
      depthWrite: false,
    });
  const P = { down: pass(DOWN), up: pass(UP), finish: pass(FINISH) },
    sheet = new THREE.Mesh(tri),
    screen = new THREE.Scene(),
    flat = new THREE.Camera();
  sheet.frustumCulled = false;
  screen.add(sheet);
  const paint = (m, to, from, same) => {
    u.uFrom.value = from.texture;
    u.uSame.value = same?.texture ?? null;
    u.uStep.value.set(1 / from.width, 1 / from.height);
    sheet.material = m;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };
  return {
    renderer,
    tri,
    draw(
      scene,
      camera,
      { bloom = 0.14, vignette = 0, dim = 1, spark = [0, 0, 1, 0], seed = 0 } = {},
    ) {
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      down.forEach((to, i) => {
        u.uFirst.value = i ? 0 : 1;
        paint(P.down, to, i ? down[i - 1] : main);
      });
      let last = down.at(-1);
      for (let i = up.length - 1; i >= 0; i--) {
        paint(P.up, up[i], last, down[i]);
        last = up[i];
      }
      u.uGlow.value = last.texture;
      u.uBloom.value = bloom;
      u.uVig.value = vignette;
      u.uDim.value = dim;
      u.uSeed.value = seed;
      u.uSpark.value.set(...spark);
      paint(P.finish, null, main);
    },
  };
}
