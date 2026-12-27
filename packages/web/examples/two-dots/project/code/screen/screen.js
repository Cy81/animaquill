// 最上面那张透明的画布：先画三维，再让亮的地方漫光，最后贴上箭头和大字。
// 底是透的，漫出来的光也带着透明度，压在网页界面上不会糊出一层灰。
import * as THREE from "three";
import { FOCAL } from "./path.js";

const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

/** 龙还有一截在屏幕里面的时候，只能从预览那个洞里看见它；冲得快的时候往四周拉丝。 */
const COMPOSE = `precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uScene; uniform highp sampler2D uDepth; uniform mat4 uBack, uWindow; uniform vec3 uEye; uniform float uInside, uRush; uniform vec2 uFrom; uniform vec4 uHole; uniform vec3 uShock;
vec4 seen(vec2 uv){
  vec4 c = texture(uScene, uv); c = vec4(clamp(c.rgb, 0., 16.), clamp(c.a, 0., 1.));
  if (uInside > .5 && c.a > .001) {
    float d = texture(uDepth, uv).r;
    vec4 w = uBack * vec4(vec3(uv, d) * 2. - 1., 1.); vec3 p = (uWindow * vec4(w.xyz / w.w, 1.)).xyz, e = (uWindow * vec4(uEye, 1.)).xyz;
    if (p.z < -.04 && e.z > 0.) { vec2 q = mix(e, p, e.z / (e.z - p.z)).xy; if (q.x < uHole.x || q.x > uHole.z || q.y < uHole.y || q.y > uHole.w) return vec4(0.); }
  }
  return c;
}
void main(){
  // 吼声：一圈圈推出去，经过的地方画面往外一鼓，前沿一道亮边
  vec2 base = vUv; float rim = 0.;
  if (uShock.z >= 0.) { vec2 d = (vUv - uShock.xy) * vec2(1080., 1920.); float r = length(d);
    for (int i = 0; i < 4; i++) { float u = uShock.z - float(i) * .1; if (u <= 0.) continue; float far = 180. + u * 2900., w = 46. + 60. * u, k = (r - far) / w, live = exp(-u * 3.2);
      base -= d / max(r, 1.) / vec2(1080., 1920.) * exp(-k * k) * 46. * live; rim += exp(-k * k * 7.) * live; } }
  vec4 edge = vec4(vec3(.72, 1., .42), 1.) * min(rim * .34, .6);
  if (uRush < .002) { vec4 c = seen(base); o = c * (1. - edge.a * .5) + edge * vec4(vec3(1.), .6); return; }
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec4 s = vec4(0.);
  for (int i = 0; i < 12; i++) s += seen(uFrom + (base - uFrom) * (1. - uRush * (float(i) + j) / 12.));
  s /= 12.; o = s * (1. - edge.a * .5) + edge * vec4(vec3(1.), .6); }`;
const DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 c = vec3(0.); float s = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 a = min(texture(uTex, vUv + vec2(x, y) * uStep * 1.2).rgb, vec3(24.));
    if (uFirst > .5) { float l = max(a.r, max(a.g, a.b)); a *= max(l - 1.02, 0.) / max(l, .001); w /= 1. + l * .3; } c += a * w; s += w; }
  o = vec4(c / s, 1.); }`;
const UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uSame; uniform vec2 uStep;
void main(){ vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uTex, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  o = vec4(texture(uSame, vUv).rgb + c * .9, 1.); }`;
const FINISH = `precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uGlow, uHud; uniform float uNight, uHudOn, uPulse; uniform vec2 uAim;
vec3 code(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec4 c = texture(uScene, vUv); vec3 g = texture(uGlow, vUv).rgb * .4;
  // 夜：底下深蓝紫，窗口后面透一点光
  vec2 q = (vUv - .5) * vec2(1., 1.7778) + uAim; float r = length(q * vec2(1., .8));
  vec3 night = mix(vec3(.014,.012,.050), vec3(.0016,.0022,.0085), smoothstep(0., .9, r)) + vec3(.008,.030,.028) * exp(-r * r * 7.) + vec3(.012,.034,.014) * uPulse * exp(-r * r * 6.);
  c = mix(c, vec4(c.rgb + night * (1. - c.a), 1.), uNight);
  float k = clamp(max(g.r, max(g.g, g.b)), 0., 1.), a = 1. - (1. - c.a) * (1. - k);
  vec3 rgb = c.rgb + g;
  rgb /= max(a, .0001);
  rgb = mix(rgb, 1. - .12 * exp(-(rgb - .88) / .12), step(.88, rgb));   // 太亮的慢慢收住，界面的颜色一点不动
  rgb = code(clamp(rgb, 0., 1.)) + (hash(gl_FragCoord.xy) - .5) * .012 * uNight;
  vec4 h = uHudOn > .5 ? texture(uHud, vUv) : vec4(0.);
  o = vec4(rgb * a * (1. - h.a) + h.rgb, a + h.a * (1. - a)); }`;

export function createScreen(canvas) {
  const density = globalThis.aq?.view?.pixelRatio ?? 1,
    W = Math.round(1080 * density),
    H = Math.round(1920 * density);
  Object.assign(canvas, { width: W, height: H });
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const half = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    },
    target = (w, h, more) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), {
        ...half,
        ...more,
      }),
    main = target(W, H, {
      depthBuffer: true,
      samples: 4,
      depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType),
    }),
    whole = target(W, H),
    down = Array.from({ length: 7 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    up = down.slice(0, -1).map((t) => target(t.width, t.height));
  const flat = new THREE.OrthographicCamera(),
    quad = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
    ),
    page = new THREE.Scene();
  quad.frustumCulled = false;
  page.add(quad);
  const pass = (fragmentShader, names) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader,
      uniforms: Object.fromEntries(names.split(" ").map((n) => [n, { value: 0 }])),
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  const compose = pass(
      COMPOSE,
      "uScene uDepth uBack uWindow uEye uInside uRush uFrom uHole uShock",
    ),
    shrink = pass(DOWN, "uTex uStep uFirst"),
    grow = pass(UP, "uTex uSame uStep"),
    finish = pass(FINISH, "uScene uGlow uHud uNight uHudOn uPulse uAim");
  const run = (material, to, values) => {
    for (const [k, v] of Object.entries(values)) material.uniforms[k].value = v;
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(page, flat);
  };
  // 箭头、圈和大字先画在一张平的画布上
  const flatCanvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    ctx = flatCanvas.getContext("2d"),
    hud = new THREE.CanvasTexture(flatCanvas);
  Object.assign(hud, {
    premultiplyAlpha: true,
    colorSpace: THREE.NoColorSpace,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  });
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(50, 1080 / 1920, 0.05, 120),
    step = new THREE.Vector2(),
    back = new THREE.Matrix4();
  return {
    renderer,
    scene,
    camera,
    /** 镜头在哪、看哪、歪多少、焦距多长。 */
    aim(eye, to, { roll = 0, focal = FOCAL, shake = [0, 0] } = {}) {
      camera.fov = (Math.atan(960 / focal) * 360) / Math.PI;
      camera.position.set(...eye);
      camera.up.set(Math.sin(roll), Math.cos(roll), 0);
      camera.lookAt(...to);
      camera.setViewOffset(1080, 1920, shake[0], shake[1], 1080, 1920);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    },
    /** 世界里的一点在屏幕上的哪里，还有那里 1 个单位是多少像素。 */
    pixel(point) {
      const p = point.clone().applyMatrix4(camera.matrixWorldInverse),
        size = 960 / Math.tan((camera.fov * Math.PI) / 360) / Math.max(0.05, -p.z);
      p.applyMatrix4(camera.projectionMatrix);
      return [(p.x * 0.5 + 0.5) * 1080, (0.5 - p.y * 0.5) * 1920, size];
    },
    /** paint(ctx) 画箭头和字，不给就没有；pulse 是夜里亮一下；shock 是吼声：{ since: 吼了几秒, from: 从屏幕哪里 }。 */
    render({
      paint,
      night = 0,
      inside = 0,
      rush = 0,
      from = [0.5, 0.5],
      hole,
      windowBack,
      pulse = 0,
      shock,
      aim = [0, 0],
    }) {
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      back.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      run(compose, whole, {
        uScene: main.texture,
        uDepth: main.depthTexture,
        uBack: back,
        uWindow: windowBack,
        uEye: camera.position,
        uInside: inside,
        uRush: rush,
        uFrom: new THREE.Vector2(...from),
        uHole: new THREE.Vector4(...hole),
        uShock: shock
          ? new THREE.Vector3(shock.from[0] / 1080, 1 - shock.from[1] / 1920, shock.since)
          : new THREE.Vector3(0, 0, -1),
      });
      let last = whole;
      down.forEach((to, i) => {
        run(shrink, to, {
          uTex: last.texture,
          uStep: step.set(1 / last.width, 1 / last.height),
          uFirst: i ? 0 : 1,
        });
        last = to;
      });
      for (let i = up.length - 1; i >= 0; i--) {
        run(grow, up[i], {
          uTex: last.texture,
          uSame: down[i].texture,
          uStep: step.set(1 / last.width, 1 / last.height),
        });
        last = up[i];
      }
      if (paint) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.scale(W / 1080, H / 1920);
        paint(ctx);
        hud.needsUpdate = true;
      }
      run(finish, null, {
        uScene: whole.texture,
        uGlow: last.texture,
        uHud: hud,
        uHudOn: paint ? 1 : 0,
        uNight: night,
        uPulse: pulse,
        uAim: new THREE.Vector2(...aim),
      });
    },
  };
}
