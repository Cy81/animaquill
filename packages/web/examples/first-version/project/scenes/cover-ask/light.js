// 光：从输入框上沿往上射的一束束光，被预览挡住的地方留下影子；再加辉光，和 3D 的画面合成一张。
// 画面是静止的，所以只在打开时算一遍，挪了东西才重算。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { WIDTH, HEIGHT } from "../../code/things.js";

/** 一共几束光。 */
const BEAMS = 12;
/** 预览的正中，光在它背后炸开。 */
const BURST = [527, 440];
/** 每一遍都铺满画面。 */
const VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/** 一束束光：给回亮度、有没有被挡住、离上沿多高、在上沿的左右哪里。 */
const RAYS = `
varying vec2 vUv;
uniform sampler2D uBlock;            // 挡光的东西
uniform vec2 uFrom, uTo, uHeart;     // 上沿的两头；光都从框里面的这一点散开（屏幕坐标，y 往下）
uniform vec4 uBeam[${BEAMS}];        // 方向、半宽、亮度、多远
void main() {
  vec2 p = vec2(vUv.x * ${WIDTH}., (1. - vUv.y) * ${HEIGHT}.);
  vec2 along = normalize(uTo - uFrom), up = vec2(along.y, -along.x), d = p - uHeart;
  float high = dot(p - uFrom, up), deep = dot(uFrom - uHeart, up);
  float turn = atan(dot(d, along), dot(d, up)), side = dot(p - uFrom, along) / distance(uFrom, uTo) - .5;
  float beams = 0.;
  for (int i = 0; i < ${BEAMS}; i++) {
    vec4 b = uBeam[i];
    float off = abs(turn - b.x) / b.y, soft = .5 + .4 * clamp(high / b.w, 0., 1.);
    beams += b.z * (1. - smoothstep(1. - soft, 1., off)) * exp(-high / b.w * 2.2) * smoothstep(1.35, .2, high / b.w);
  }
  // 往光源走一趟，看路上被挡了多少
  vec2 root = p - d * max(high, 0.) / max(high + deep, 1.);
  float open = 0.;
  for (int i = 0; i < 20; i++) { vec2 q = mix(p, root, (float(i) + .5) / 20.); open += texture2D(uBlock, vec2(q.x / ${WIDTH}., 1. - q.y / ${HEIGHT}.)).a; }
  float lit = mix(.3, 1., exp(-open * .8));
  float past = max(abs(side) - .5, 0.) * distance(uFrom, uTo); // 出了框的两头，光慢慢收住，不切一刀
  float mask = smoothstep(-2., 2. + min(past, 60.) * 1.5, high);
  gl_FragColor = vec4(beams * mask, lit, length(vec2(past, high)), side);
}`;

/** 合成最后一张：3D 的画面、光、辉光，再收一收亮部。 */
const FINISH = `
varying vec2 vUv;
uniform sampler2D uScene, uBlock, uRays, uNear, uFar;
uniform mat3 uUnmove; // 预览被挪开以后，把画面上的点挪回它原来的地方
const vec3 HOT = vec3(.92, 1., .56), GREEN = vec3(.34, .80, .09);
vec3 curve(vec3 x) { return mix(x, .72 + .28 * (1. - exp(-(x - .72) / .28)), step(.72, x)); } // 只收最亮的那一截，荧光绿不变色
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }
void main() {
  vec4 s = texture2D(uScene, vUv), r = texture2D(uRays, vUv);
  float solid = texture2D(uBlock, vUv).a, high = r.z, side = r.w * 2.;
  float ends = exp(-side * side * 1.6);
  float veil = (1. - s.a) * (1. - solid);     // 东西在前面，光在后面；只有薄薄一层飘在前面
  float beam = r.x * (.35 + 4.2 * exp(-high / 170.)) * smoothstep(660., 240., high);    // 根上最烫，往外很快暗掉
  vec3 light = mix(GREEN, HOT, clamp(beam * .75 - .2, 0., 1.)) * beam * r.y * veil;
  // 爆点在预览正背后：机身挡住最亮的芯，四周透出一圈白热的光，也把旁边的片段照亮
  vec2 away = (uUnmove * vec3(vUv.x * 1080., (1. - vUv.y) * 1920., 1.)).xy - vec2(${BURST[0]}., ${BURST[1]}.), box = max(abs(away * mat2(.9945, .1045, -.1045, .9945)) - vec2(118., 150.), 0.);
  float back = exp(-length(box) / 36.) * (.7 + 1.9 * r.x * (1. - s.a)) + exp(-length(box) / 100.) * .05, seen = 1. - solid;
  light += mix(GREEN, HOT, clamp(back * .9, 0., 1.)) * back * seen * mix(1., .1, s.a) * step(0., high);
  light += (HOT * exp(-high / 13.) * 2.6 + mix(GREEN, HOT, .3) * exp(-high / 40.) * .85 * mix(1., .55, s.a)) * ends * mix(1., .4, solid);
  light += GREEN * exp(-high / 120.) * exp(-side * side * 5.) * .55 * (1. - s.a * .9) * (1. - solid);
  light += HOT * exp(-abs(high) / 2.2) * exp(-side * side * 1.1) * smoothstep(1., 1.02, abs(side)) * 1.2; // 出了框的两头，还拖着一道细细的光
  vec3 c = s.rgb * (1. + back * seen * .8) + light + vec3(.6, 1., 1.) * (texture2D(uNear, vUv).rgb * .16 + texture2D(uFar, vUv).rgb * .24) * mix(1., .33, s.a) * mix(1., .04, solid);
  c = curve(max(c, 0.));
  c = mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(max(c, vec3(.0196, .0235, .0157)) + grain(gl_FragCoord.xy) / 90., 1.);
}`;
/** 辉光：只把亮过 uFloor 的地方往两边糊开。 */
const BLUR = `
varying vec2 vUv;
uniform sampler2D uImage; uniform vec2 uAxis; uniform float uFloor;
void main() {
  vec3 c = vec3(0.); float n = 0.;
  for (int i = -12; i <= 12; i++) { float k = exp(-float(i * i) / 32.); c += k * max(texture2D(uImage, vUv + uAxis * float(i)).rgb - uFloor, 0.); n += k; }
  gl_FragColor = vec4(c / n, 1.);
}`;

/** 十二束光各往哪、多宽、多亮、多远。攒在预览背后，越往两边越稀越暗：预览逆着光站着，两头的时间轴落在黑里。 */
function beamsOf() {
  const roll = random(23);
  return Array.from({ length: BEAMS }, (_, i) => {
    const big = i % 3 === 1;
    const side = ((i + 0.15 + 0.7 * roll()) / BEAMS - 0.5) * 2;
    const turn = Math.sign(side) * Math.abs(side) ** 1.25 * 0.95;
    return new THREE.Vector4(
      turn,
      big ? 0.03 + 0.016 * roll() : 0.003 + 0.008 * roll(),
      (big ? 0.85 : 0.6 + 0.9 * roll()) * Math.exp(-turn * turn * 3.4),
      big ? 760 + 200 * roll() : 420 + 520 * roll(),
    );
  });
}

/** 开一个 WebGL，把整张画算好画到 canvas 上。后面四样是 desk.js 搭好的世界。 */
export function createLight(canvas, { scene, camera, others }) {
  const page = canvas.getContext("2d", { willReadFrequently: true });
  const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  gl.setPixelRatio(1);
  gl.setSize(WIDTH, HEIGHT, false);
  gl.setClearColor(0, 0);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const target = (w, h, samples = 0) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: samples > 0,
    });
  const eye = new THREE.OrthographicCamera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  /** 一遍铺满画面的着色器。 */
  const pass = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: Object.fromEntries(
        Object.entries(uniforms).map(([key, value]) => [key, { value }]),
      ),
    });
  const draw = (material, to) => {
    quad.material = material;
    gl.setRenderTarget(to);
    gl.render(quad, eye);
  };
  /** 辉光：横着糊一遍，竖着糊一遍。给回糊好的图，和重画它的函数。 */
  const createGlow = (from, w, h, step, floor) => {
    const [half, whole] = [target(w, h), target(w, h)];
    const across = pass(BLUR, {
      uImage: from,
      uAxis: new THREE.Vector2(step / w, 0),
      uFloor: floor,
    });
    const down = pass(BLUR, {
      uImage: half.texture,
      uAxis: new THREE.Vector2(0, step / h),
      uFloor: 0,
    });
    const redraw = () => {
      draw(across, half);
      draw(down, whole);
    };
    return { map: whole.texture, redraw };
  };

  const image = target(WIDTH, HEIGHT, 4); // 3D 的画面
  const block = target(WIDTH / 2, HEIGHT / 2, 4); // 只有挡光的机身
  const beams = target(WIDTH, HEIGHT);
  const near = createGlow(image.texture, WIDTH / 4, HEIGHT / 4, 0.8, 0.12);
  const far = createGlow(near.map, WIDTH / 12, HEIGHT / 12, 1, 0);
  const plain = new THREE.MeshBasicMaterial();
  const rays = pass(RAYS, {
    uBlock: block.texture,
    uFrom: new THREE.Vector2(),
    uTo: new THREE.Vector2(),
    uHeart: new THREE.Vector2(),
    uBeam: beamsOf(),
  });
  const finish = pass(FINISH, {
    uScene: image.texture,
    uBlock: block.texture,
    uRays: beams.texture,
    uNear: near.map,
    uFar: far.map,
    uUnmove: new THREE.Matrix3(),
  });

  return {
    /** 算一张。edge 是输入框上沿的两头，heart 是光从框里的哪一点散开，preview 是预览挪动的六个数。 */
    draw({ edge, heart, preview: [a, b, c, d, e, f] }) {
      gl.setRenderTarget(image);
      gl.render(scene, camera);
      for (const each of others) each.visible = false;
      scene.overrideMaterial = plain;
      gl.setRenderTarget(block);
      gl.render(scene, camera);
      scene.overrideMaterial = null;
      for (const each of others) each.visible = true;

      rays.uniforms.uFrom.value.set(...edge[0]);
      rays.uniforms.uTo.value.set(...edge[1]);
      rays.uniforms.uHeart.value.set(...heart);
      draw(rays, beams);
      near.redraw();
      far.redraw();
      finish.uniforms.uUnmove.value.set(a, c, e, b, d, f, 0, 0, 1).invert();
      draw(finish, null);
      page.drawImage(gl.domElement, 0, 0); // 画好就定在普通的画布上：之后每一帧都不用再算
    },
    /** 关掉这个 WebGL。 */
    dispose() {
      gl.dispose();
      gl.forceContextLoss();
    },
  };
}
