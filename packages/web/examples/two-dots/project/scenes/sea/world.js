// 三维世界的台子：黑的空处、海里、水面外，三种天地，同一条龙同一个人。
//   const world = createWorld(canvas, { things: [dragon.group, actor.group], life, whale, splash });
//   world.look({ eye, to, up, focus });      摆镜头；focus 是焦距（像素），离 d 远的东西 1 个单位是 focus / d 像素
//   world.draw({ mode, flood, … });          mode：void 黑、flood 海水正在灌进来、sea 海里、air 水面外
import * as THREE from "three";
import { BACK, COMMON, FULL, NOISE } from "./glsl.js";
import { createLife } from "./life.js";
import { createWhale } from "./whale.js";
import { createSplash } from "./splash.js";
import { pathMap } from "./path.js";

/** 黑的空处：和上一场（eyes/screen.js）同一片夜，深蓝紫，几粒灰。 */
const VOID = `${BACK} in vec2 vUv; out vec4 o; uniform sampler2D uScene; uniform vec3 uHalo;
void main(){ vec3 c = texture(uScene, vUv).rgb; float z = texture(uDepth, vUv).r; if (z > .99999) { vec2 q = (vUv - .5) * vec2(1., 1.7778) + uHalo.xy; float r = length(q * vec2(1., .8));
    c += mix(vec3(.014,.012,.050), vec3(.0016,.0022,.0085), smoothstep(0., .9, r)) + vec3(.008,.030,.028) * exp(-r * r * 7.); vec2 g = vUv * vec2(26., 46.) + vec2(0., uT * .5), i = floor(g); float k = hash2(i);
    c += C(184.,242.,158.) * .6 * uHalo.z * step(.86, k) * smoothstep(.09, .02, length(fract(g) - .5 - .3 * (vec2(hash2(i + 3.), hash2(i + 7.)) - .5))) * (k - .8) * 4.; }
  o = vec4(c, 1.); }`;

/** 光柱：半张大小画，从镜头往前走二十步，看每一步头顶有没有光漏下来。 */
const SHAFT = `${BACK} in vec2 vUv; out vec4 o; uniform float;
void main(){ vec3 dir = normalize(worldAt(vUv, .5) - uEye); float z = texture(uDepth, vUv).r, end = z > .99999 ? 34. : min(length(worldAt(vUv, z) - uEye), 34.), go = end / 22., d = go * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0.;
  for (int i = 0; i < 22; i++) { vec3 p = uEye + dir * d; vec2 q = p.xz + p.y * vec2(.28, .1); float a = textureLod(uNoise, vec3(q * .055, uT * .035), 0.).b, b = textureLod(uNoise, vec3(q * .17, uT * .06 + .5), 0.).b;
    sum += smoothstep(.56, .8, a * .62 + b * .46) * exp(-d * .055) * go; d += go; }
  o = vec4(vec3(sum), 1.); }`;

const SEA = `${BACK} in vec2 vUv; out vec4 o; uniform sampler2D uScene, uShaft; uniform float;
/** 从底下看水面：正上方一块亮的天，边上晃，外面是深的。 */
vec3 under(vec3 dir){ float d = (uSurf - uEye.y) / max(dir.y, .001); if (dir.y < .02 || d > 400. || d < 0.) return water(dir);
  vec3 p = uEye + dir * d; vec2 q = p.xz - uAxis; float near = smoothstep(60., 6., d); vec2 w = vec2(n3(vec3(p.xz * .06, uT * .16)), n3(vec3(p.zx * .06 + 4., uT * .16))) - .5, w2 = vec2(textureLod(uNoise, vec3(p.xz * .22, uT * .3), 0.).a, textureLod(uNoise, vec3(p.zx * .22 + 7., uT * .3), 0.).a) - .5;
  float r = length(q + (w * 1.1 + w2 * .7) * uOpen); float open = smoothstep(uOpen * 1.18, uOpen * .86, r), web = caustic(p.xz * .55 + w * 3.);
  // 光斑是晃动的青绿，太阳的金光碎在里头，只有最中间一小块最亮
  float spark = pow(web, 1.5) * smoothstep(1.1, .1, r / uOpen); vec3 day = mix(C(70.,206.,190.), C(18.,128.,142.), smoothstep(0., 1., r / uOpen)) * (.55 + .5 * web) + C(255.,214.,130.) * (.9 * exp(-pow(r / uOpen, 2.) * 14.) + .75 * spark); vec3 dark = water(dir) + C(60.,206.,196.) * (.08 + .45 * web) * smoothstep(3.4, 1., r / uOpen);
  vec3 c = mix(dark, day, open); c += C(170.,250.,226.) * .7 * smoothstep(.14, .0, abs(r / uOpen - 1.02)) * (.3 + web);
  return mix(water(dir) + C(110.,226.,206.) * .3 * exp(-r * r / (uOpen * uOpen * 2.6)), c, exp(-d * .018)); }
void main(){ float z = texture(uDepth, vUv).r; vec3 at = worldAt(vUv, min(z, .9999)), d3 = at - uEye; float d = length(d3); vec3 dir = d3 / d, c;
  if (z > .99999) c = under(dir);
  else { c = texture(uScene, vUv).rgb; vec3 n = normalize(cross(dFdx(at), dFdy(at))); c *= 1. + 1.5 * caustic((at.xz + at.y * vec2(.28, .1)) * .72) * max(n.y, 0.) * exp(-d * .05); c = through(c, d, dir); }
  vec2 px = 1. / vec2(textureSize(uShaft, 0)); float s = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uShaft, vUv + vec2(x, y) * px * 1.3).r / 9.;
  c += mix(C(110.,232.,214.), C(255.,230.,180.), uRise * .7) * s * .08 * (1. - .5 * uRise);
  o = vec4(max(c, 0.), 1.); }`;

const AIR = `${BACK} in vec2 vUv; out vec4 o; uniform sampler2D uScene;
void main(){ float z = texture(uDepth, vUv).r; if (z > .99999) o = vec4(sky(normalize(worldAt(vUv, .5) - uEye)), 1.); else { vec3 c = texture(uScene, vUv).rgb; float d = length(worldAt(vUv, z) - uEye); o = vec4(c, 1.); } }`;

/** 海水从四边灌进来：a 是还没淹到的，b 是海里。边上一道白沫，沫后面的画面被水推弯。 */
const FLOOD = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uSame; uniform float uFlood;
void main(){ vec2 p = vUv * vec2(1080., 1920.), m = min(p, vec2(1080., 1920.) - p); float edge = min(m.x, m.y * .62); vec2 way = vec2(m.x < m.y * .62 ? sign(vUv.x - .5) : 0., m.x < m.y * .62 ? 0. : sign(vUv.y - .5));
  float n = textureLod(uNoise, vec3(p / 1500., uT * .9), 0.).b - .5, f = textureLod(uNoise, vec3(p / 420., uT * 1.6), 0.).a - .5, front = uFlood * 760. - 90. + n * 420. + f * 110., k = front - edge;
  vec2 bend = way * -.05 * exp(-max(k, 0.) / 70.) * step(0., k) + vec2(n, f) * .02; vec3 wet = texture(uSame, clamp(vUv + bend, .002, .998)).rgb, dry = texture(uFrom, vUv).rgb; vec3 c = mix(dry, wet, smoothstep(-2., 3., k));
  float foam = smoothstep(46., 0., k) * step(0., k) * smoothstep(.2, .75, textureLod(uNoise, vec3(p / 260., uT), 0.).g + .35 * smoothstep(20., 0., k)); c = mix(c, C(190.,240.,234.) * .7, foam); c += C(90.,220.,206.) * .25 * exp(-abs(k) / 60.); o = vec4(c, 1.); }`;

/** 往前冲的时候四周拉丝。 */
const RUSH = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec3 uRush;
void main(){ vec2 d = vUv - uRush.xy; float l = length(d * vec2(.5625, 1.)), k = uRush.z * smoothstep(.12, .75, l); vec3 c = vec3(0.); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  for (int i = 0; i < 12; i++) c += texture(uFrom, vUv - d * k * (float(i) + j) / 12.).rgb / 12.; o = vec4(c, 1.); }`;
const COPY = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom; void main(){ o = vec4(texture(uFrom, vUv).rgb, 1.); }`;
const DOWN = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 c = vec3(0.); float s = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 a = min(texture(uFrom, vUv + vec2(x, y) * uStep * 1.2).rgb, vec3(12.)); if (uFirst > .5) { a = max(a - .62, 0.); w /= 1. + max(a.r, max(a.g, a.b)) * .5; } c += a * w; s += w; } o = vec4(c / s, 1.); }`;
const UP = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uSame; uniform vec2 uStep;
void main(){ vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.; o = vec4(texture(uSame, vUv).rgb + c * .95, 1.); }`;
const FINISH = `in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uGlow; uniform vec4 uFlash; uniform float uPlain;
vec3 tone(vec3 c){ c *= .92; return pow(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
void main(){ vec3 a = texture(uFrom, vUv).rgb, g = texture(uGlow, vUv).rgb, c = a + g * .15, p = a + g * .1; c = mix(c, uFlash.rgb * 1.6, uFlash.a); c = tone(c);
  // 黑里那一段不调色，和上一场一样，窗口的灰才接得上
  if (uPlain > 0.) { p = mix(p, 1. - .12 * exp(-(p - .88) / .12), step(.88, p)); p = mix(p * 12.92, 1.055 * pow(max(p, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, p)); c = mix(c, p, uPlain); } float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, mix(1.1, 1., uPlain));
  vec2 v = (vUv - .5) * vec2(1.02, 1.); c *= 1. - .42 * (1. - uPlain) * smoothstep(.34, .8, length(v)); c += (fract(sin(dot(gl_FragCoord.xy + fract(uT) * 91., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .02; o = vec4(c, 1.); }`;

export function createWorld(canvas, things) {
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
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 1);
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
    shaft = target(W / 2, H / 2),
    [one, two, three] = [target(W, H), target(W, H), target(W, H)],
    down = Array.from({ length: 7 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    up = down.slice(0, -1).map((t) => target(t.width, t.height));

  const value = (v) => ({ value: v }),
    uniforms = {
      uNoise: value(null),
      uPath: value(pathMap()),
      uDepth: value(main.depthTexture),
      uScene: value(main.texture),
      uShaft: value(shaft.texture),
      uFrom: value(null),
      uSame: value(null),
      uGlow: value(null),
      uEye: value(new THREE.Vector3()),
      uAxis: value(new THREE.Vector2()),
      uHalo: value(new THREE.Vector3(0.5, 0.5, 0)),
      uRush: value(new THREE.Vector3(0.5, 0.5, 0)),
      uFlash: value(new THREE.Vector4()),
      uStep: value(new THREE.Vector2()),
      uFull: value(new THREE.Vector2(W, H)),
      uInvProj: value(new THREE.Matrix4()),
      uCam: value(new THREE.Matrix4()),
    };
  for (const name of "uT uSurf uOpen uRise uW uH uCeil uFlood uFirst uPlain".split(" "))
    uniforms[name] = value(0);

  // 一张铺满画面的三角形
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
  const full = (fragmentShader, own = uniforms, head = COMMON) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader: head + fragmentShader,
      uniforms: own,
      depthTest: false,
      depthWrite: false,
    });
  const paint = (material, to, set = {}) => {
    for (const [name, v] of Object.entries(set))
      if (Array.isArray(v)) uniforms[name].value.set(...v);
      else uniforms[name].value = v;
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };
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
  const slice = { z: value(0) },
    maker = full(NOISE, slice, "");
  for (let i = 0; i < 96; i++) {
    slice.z.value = (i + 0.5) / 96;
    sheet.material = maker;
    renderer.setRenderTarget(noise, i);
    renderer.render(screen, flat);
  }
  maker.dispose();
  uniforms.uNoise.value = noise.texture;

  const solid = new THREE.Scene(),
    [inSea, inAir] = [new THREE.Group(), new THREE.Group()],
    [overSea, overAir] = [new THREE.Scene(), new THREE.Scene()],
    camera = new THREE.PerspectiveCamera(50, 1080 / 1920, 0.08, 600);
  solid.add(...things, inSea, inAir);
  const { mouth } = createLife(inSea, overSea, uniforms),
    whale = createWhale(uniforms);
  inSea.add(whale);
  createSplash(inAir, overAir, uniforms);
  const pass = Object.fromEntries(
    Object.entries({ VOID, SHAFT, SEA, AIR, FLOOD, RUSH, COPY, DOWN, UP, FINISH }).map(([k, f]) => [
      k,
      full(f),
    ]),
  );

  const project = (p) => {
    const q = p.clone().project(camera);
    return [((q.x + 1) * 1080) / 2, ((1 - q.y) * 1920) / 2];
  };
  return {
    camera,
    mouth,
    project,
    /** 画面上的一点，离镜头 depth 远，在世界里的哪里。 */
    unproject([x, y], depth) {
      const f = camera.userData.focus;
      return new THREE.Vector3(
        ((x - 540) / f) * depth,
        ((960 - y) / f) * depth,
        -depth,
      ).applyMatrix4(camera.matrixWorld);
    },
    /** 离镜头多深。 */
    depthOf: (p) => -p.clone().applyMatrix4(camera.matrixWorldInverse).z,
    look({ eye, to, up: top = [0, 1, 0], focus = 2059, roll = 0, place }) {
      camera.fov = (2 * Math.atan(960 / focus) * 180) / Math.PI;
      camera.userData.focus = focus;
      camera.up.set(...top);
      camera.position.set(...eye);
      camera.lookAt(...to);
      camera.rotateZ((roll * Math.PI) / 180);
      // place：看着的那一点放在画面的哪里（像素），不写就是正中
      if (place) camera.setViewOffset(1080, 1920, 540 - place[0], 960 - place[1], 1080, 1920);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      uniforms.uEye.value.copy(camera.position);
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      uniforms.uCam.value.copy(camera.matrixWorld);
    },
    /** 着色器里的一个量，name 不带前面的 u。 */
    set(name, v) {
      const slot = uniforms[`u${name[0].toUpperCase()}${name.slice(1)}`];
      if (Array.isArray(v)) slot.value.set(...v);
      else slot.value = v;
    },
    draw({ mode, ...more }) {
      for (const [name, v] of Object.entries(more)) this.set(name, v);
      const world = (sea, air) => {
        inSea.visible = sea;
        inAir.visible = air;
        renderer.setRenderTarget(main);
        renderer.clear(true, true, false);
        renderer.render(solid, camera);
      };
      const over = (scene, to) => {
        renderer.setRenderTarget(to);
        renderer.render(scene, camera);
      };
      let now = one;
      if (mode === "void" || mode === "flood") {
        world(false, false);
        paint(pass.VOID, one);
      }
      if (mode === "sea" || mode === "flood") {
        world(true, false);
        paint(pass.SHAFT, shaft);
        paint(pass.SEA, two);
        over(overSea, two);
        now = two;
      }
      if (mode === "flood") {
        paint(pass.FLOOD, three, { uFrom: one.texture, uSame: two.texture });
        now = three;
      }
      if (mode === "air") {
        world(false, true);
        paint(pass.AIR, one);
        paint(pass.COPY, two, { uFrom: one.texture });
        uniforms.uWhole.value = one.texture;
        over(overAir, two);
        now = two;
      }
      if (uniforms.uRush.value.z > 0.002) {
        const to = now === one ? two : one;
        paint(pass.RUSH, to, { uFrom: now.texture });
        now = to;
      }
      down.forEach((to, i) => {
        const from = i ? down[i - 1] : now;
        paint(pass.DOWN, to, {
          uFrom: from.texture,
          uStep: [1 / from.width, 1 / from.height],
          uFirst: i ? 0 : 1,
        });
      });
      let last = down.at(-1);
      for (let i = up.length - 1; i >= 0; i--) {
        paint(pass.UP, up[i], {
          uFrom: last.texture,
          uSame: down[i].texture,
          uStep: [1 / last.width, 1 / last.height],
        });
        last = up[i];
      }
      paint(pass.FINISH, null, { uFrom: now.texture, uGlow: last.texture });
    },
  };
}
