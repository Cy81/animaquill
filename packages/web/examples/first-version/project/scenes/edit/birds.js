// 鸟：一只一个实例，位置全是时刻的公式，直接按画面来摆。每多十倍，从石碑背后喷出一股，汇进一条扭着的 S 形带子；带子绕开太阳。
// 太阳落下以前全部散开，一小部分飞上去成了星星。
import * as THREE from "three";
import { keys, random, spring } from "../../code/motion.js";
import { LENS } from "./glsl-sky.js";
import { TENFOLD } from "./plan.js";

/** 一共画多少只。数上写三万，画两万二就够密：远处叠在一起的数不出来。 */
const COUNT = 22000;
/** 前三批数得清，各到第几只为止。 */
const BATCHES = [30, 300, 3000];
/** 第一批什么时候飞进来。 */
const FIRST = 2.72;
/** 鸟群的中心：缩放和转动绕着它，屏幕的像素。 */
const CENTER = [790, 800];
/** 鸟群大概占多大一块：[时刻, [左, 上, 右, 下]]。 */
const SPAN = [
  [2.76, [240, 640, 700, 880]],
  [3.0, [330, 650, 960, 880]],
  [3.4, [390, 640, 990, 880]],
  [3.8, [520, 700, 1056, 960]],
  [4.1, [490, 690, 1056, 960]],
  [4.35, [470, 330, 1056, 960]],
  [4.6, [440, 120, 1056, 900]],
];

/** 每只鸟的每个角落在哪、什么颜色。 */
const vertex = `
  precision highp float;
  precision highp int;
  in vec3 position; // 一只鸟身上的点
  in vec4 seed; // 随机数：在带子横着的哪里（x、y）、别处的偏差（z）、在带子竖着的哪里（w）
  in vec4 more; // 第几批（0 到 3），再三个 0 到 1 的随机数
  in vec4 star; // 哪一种（-1 会成星星，2 会掠过镜头）、成了星星在天上哪里（y、z）、随机数
  ${LENS}
  uniform float uTime, uFlow, uFlow2; // 这一刻；鸟群自己的时间，这一刻的和稍后一点的
  uniform float uHigh; // 最后一批来了，尾梢往天顶卷了多少
  uniform vec4 uBorn; // 四批各自什么时候来
  uniform vec3 uBird, uHaze; // 近处、远处的鸟的颜色
  uniform vec4 uSunBall; // 太阳在屏幕上的位置和半径，鸟群自己的坐标
  uniform mat3 uFlock; // 人把鸟群挪到哪；挪过的才有 MOVED，没挪的一步都不多算
  out vec3 tone;
  const float PI = 3.14159265;
  // 几层错开的正弦，一层推着一层：带子就有了褶、密的脊和丝缕
  vec2 fold(vec2 p, float T) {
    p += 34.0 * vec2(sin(p.y * 0.013 + T * 0.9 + seed.z * 0.5), sin(p.x * 0.011 + T * 0.8 + 1.3));
    p += 17.0 * vec2(sin(p.y * 0.031 - T * 1.4 + 4.0 + seed.z), sin(p.x * 0.026 + T * 1.2));
    p += 7.0 * vec2(sin(p.y * 0.071 + T * 2.1), sin(p.x * 0.062 - T * 1.8 + 2.0));
    return p;
  }
  // 带子的中线（最多的时候，尾梢从右边一直卷到天顶），u 从 0（石碑背后的口子）到 1（甩出去的尾梢）
  vec2 spine(float u, float T) {
    float a = u * PI * 1.18 - 0.10;
    return vec2(800.0 - 330.0 * cos(a) + 40.0 * sin(T * 0.8 + u * 3.6),
      846.0 - (78.0 - 14.0 * u) * sin(u * PI * 1.9 + 0.45 * sin(T * 0.55)) - uHigh * u * u * 460.0
        + 24.0 * sin(T * 1.1 + u * 5.0));
  }
  // 绕开太阳：靠近的都被推到它外圈，多半从上面绕过去
  vec2 clear(vec2 p) {
    vec2 d = p - uSunBall.xy - vec2(0.0, 0.30 * uSunBall.z);
    float r = max(length(d), 1.0), R = uSunBall.z * (1.35 + 0.75 * more.z * more.z);
    float far = sqrt(sqrt(r * r * r * r + R * R * R * R));
    return uSunBall.xy + vec2(0.0, 0.30 * uSunBall.z) + d / r * far;
  }
  // 群里的一只：x、y 在屏幕上，z 是往里多深。e：从口子里出来了多少
  vec3 flock(float T, float e) {
    float stray = step(more.w, 0.24), u = clamp(0.5 + 0.5 * seed.w, 0.0, 1.0);
    u = u * mix(0.02, 1.0, e) * (1.0 + 0.10 * stray * e);
    vec2 c = spine(u, T), n = spine(u + 0.01, T) - c;
    n = normalize(vec2(-n.y, n.x));
    // 像一条拧着的绸带：侧过来的地方密成一道黑，摊开的地方疏
    float roll = u * 7.2 - T * 1.15 + 0.7 * sin(T * 0.6),
      taper = pow(sin(PI * clamp(u * 0.93 + 0.035, 0.0, 1.0)), 0.55),
      wide = (132.0 + 70.0 * uHigh * u) * taper * mix(0.25, 1.0, e);
    float b = seed.x + stray * seed.y * 1.3, k = b * cos(roll) + 0.16 * seed.y;
    float edge = 0.22 * sin(b * 4.0 + u * 21.0 + T * 1.7);
    vec2 p = c + n * wide * (k + edge * abs(cos(roll)))
      + vec2(seed.z, seed.y) * (6.0 + 40.0 * stray);
    p = fold(p, T);
    float low = 985.0 - 46.0 * more.z * more.z - 14.0 * abs(seed.y), y = low - p.y;
    p.y = low - 0.5 * (y + sqrt(y * y + 1600.0)); // 不碰地平线，下沿是散的
    float wall = mix(470.0, 715.0, smoothstep(800.0, 890.0, p.y)) + 24.0 * more.z * more.z,
      deep = p.x - wall;
    p.x = wall + 0.5 * (deep + sqrt(deep * deep + 9000.0)); // 不飞到石碑的字跟前
    p = clear(p);
    return vec3(p, 15.0 + 4.0 * b * sin(roll));
  }
  // 这一只在 t 时在哪：第一批先排队形，别的都在群里
  vec3 place(float t, float flow) {
    float k = more.x, late = more.y;
    if (star.x > 1.5) { // 从右上角掠出去的十几只，越近越大
      float u = (t - 4.33 - 0.07 * late) / 0.17;
      vec2 a = vec2(860.0 + 160.0 * more.z, 800.0 - 90.0 * more.w),
        b = vec2(1010.0 + 420.0 * more.z, -330.0 - 160.0 * more.w);
      vec2 p = mix(a, b, u * (0.45 + 0.55 * u));
      return vec3(p, 1.6 + star.w);
    }
    float born = k < 0.5 ? uBorn.x : k < 1.5 ? uBorn.y : k < 2.5 ? uBorn.z : uBorn.w,
      age = max(t - born - late * (k < 1.5 ? 0.02 : 0.035), 0.0);
    float e = 1.0 - exp(-age * 24.0) * (1.0 + age * 24.0 * 0.30);
    vec3 p = flock(flow, e);
    // 头三十只：排成两个人字，数得清
    if (k < 0.5) {
      float go = t - 3.0;
      float two = seed.z;
      vec3 v = vec3(560.0 + 420.0 * (1.0 - exp(-max(go + 0.26, 0.0) * 7.0)) + 60.0 * go
        - 235.0 * two - seed.x * mix(43.0, 33.0, two),
        812.0 - 60.0 * two - 40.0 * go + seed.y * seed.x * mix(19.0, 14.0, two)
          + 7.0 * sin(t * 7.0 + seed.x * 1.3),
        12.0);
      p = mix(v, p, smoothstep(3.40, 3.80, t));
    }
    return p;
  }
  void main() {
    float t = uTime, k = more.x, h = 0.008;
    bool near = star.x > 1.5;
    float born = k < 0.5 ? uBorn.x : k < 1.5 ? uBorn.y : k < 2.5 ? uBorn.z : uBorn.w;
    vec3 p = place(t, uFlow), q = place(t + h, uFlow2);
    // 翼展多少像素：头一批看得清是鸟，后来的越来越细，近处总夹着几只大的
    float px = k < 0.5 ? mix(62.0, 46.0, smoothstep(3.4, 4.0, t)) : k < 1.5 ? 31.0 : k < 2.5
      ? 20.0 : 12.0;
    px *= 0.8 + 0.4 * star.w;
    if (k > 1.5 && more.w > 0.975) px = 30.0 + 14.0 * star.w;
    if (near) px = (170.0 + 150.0 * star.w) * smoothstep(4.33, 4.47, t);
    float leave = near ? 0.0 : smoothstep(4.44 + 0.05 * more.z, 4.63 + 0.05 * more.z, t); // 散开往上走
    p.xy += leave * leave * vec2((p.x - 540.0) * 0.9, -260.0 - 300.0 * more.w);
    q.xy += leave * leave * vec2((q.x - 540.0) * 0.9, -260.0 - 300.0 * more.w);
    float alive = near ? 1.0 - smoothstep(4.56, 4.62, t)
      : smoothstep(born, born + 0.03, t) * (1.0 - leave);
    vec2 go = q.xy - p.xy;
    float speed = length(go);
    go = speed > 1e-3 ? go / speed : vec2(1, 0);
    if (k < 0.5) go = normalize(mix(vec2(1.0, -0.12), go, smoothstep(3.42, 3.7, t)));
    // 稍微从下面看上去：翅膀张着，扇起来有起有落
    vec3 fwd = normalize(vec3(go, 0.25)), top = normalize(vec3(0.0, -0.80, -0.62));
    vec3 side = normalize(cross(top, fwd));
    top = cross(fwd, side);
    float beat = sin(t * (24.0 + 8.0 * more.w) + more.z * 40.0), wing = abs(position.x),
      bank = 0.5 * sin(uFlow * 1.3 + seed.w * 3.0);
    vec3 l = vec3(position.x * (1.0 - 0.16 * abs(beat)),
      wing * (0.22 + 0.62 * beat) - wing * wing * 0.18 * beat, position.z);
    l.xy = mat2(cos(bank), -sin(bank), sin(bank), cos(bank)) * l.xy;
    vec2 at = p.xy + (side * l.x + top * l.y + fwd * l.z).xy * px * 0.5 * alive;
    float far = clamp((p.z - 11.0) / 9.0, 0.0, 1.0);
    tone = mix(uBird, uHaze, far * far);
    vec2 here = p.xy;
    #ifdef MOVED
      here = (uFlock * vec3(here, 1.0)).xy;
      at = (uFlock * vec3(at, 1.0)).xy;
    #endif
    float z = p.z;
    if (near) tone = uBird * 0.5;
    if (star.x < -0.5) { // 飞上去，成了星星
      float s = clamp((t - 4.50 - 0.16 * more.z) / 0.34, 0.0, 1.0);
      s = s * s * (3.0 - 2.0 * s);
      if (s > 0.0) {
        vec3 d = vec3(sin(star.y) * cos(star.z * 0.9), sin(star.z * 0.9),
          -cos(star.y) * cos(star.z * 0.9))
          * 120.0,
          se = vec3(dot(d, uRight), dot(d, uUp), dot(d, uFwd));
        vec2 b = uLens.yz + vec2(se.x, -se.y) / se.z * uLens.x;
        float m = pow(star.w, 7.0),
          r = mix(1.1, 2.1, m) * (0.92 + 0.12 * sin(t * 9.0 + more.w * 40.0));
        // 鸟的头几个点拼成一个小方块，别的缩没
        int n = gl_VertexID;
        float turn = n < 3 ? float(n) * 1.5708 : float(n - 3 == 0 ? 0 : n - 2) * 1.5708;
        vec2 tip = n < 6 ? vec2(cos(turn), sin(turn)) : vec2(0.0);
        at = mix(here, b, s) + mix(at - here, tip * r * 1.25, smoothstep(0.0, 0.5, s));
        z = mix(p.z, 120.0, s);
        alive = 1.0;
        tone = mix(tone,
          mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.86, 0.70), more.w * more.w) * (0.30 + 1.9 * m), s);
      }
    }
    gl_Position = alive <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0)
      : vec4((at.x / 540.0 - 1.0) * z, (1.0 - at.y / 960.0) * z, (depthOf(z) * 2.0 - 1.0) * z, z);
  }
`;
const fragment = `
  precision highp float;
  in vec3 tone;
  out vec4 o;
  void main() {
    o = vec4(tone, 0.0);
  }
`;

/** 每只鸟的随机数（着色器里的 seed、more、star）。 */
function scatter() {
  const next = random(77),
    normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const seed = new Float32Array(COUNT * 4),
    more = new Float32Array(COUNT * 4),
    star = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    seed.set([normal() * 0.62, normal() * 0.62, normal() * 0.62, next() + next() - 1], i * 4);
    if (i < BATCHES[0]) {
      // 排成两个人字：离领头的第几排、哪一边、哪个人字
      const n = i % 15;
      seed.set([Math.ceil(n / 2), n % 2 ? 1 : -1, i < 15 ? 0 : 1, next() - 0.4], i * 4);
    }
    const batch = BATCHES.filter((until) => i >= until).length;
    more.set([batch, next(), next(), next()], i * 4);
    // 星星在天上哪里：一半撒匀，一半挤成一条银河
    let side = (next() - 0.5) * 1.3,
      height = 0.02 + 0.95 * next();
    if (next() < 0.5) {
      const u = (next() - 0.5) * 2.1;
      side = u * 0.75;
      height = 0.62 + u * 0.55 + normal() * 0.085;
      if (height < 0.02) height = 0.02 + next() * 0.9;
    }
    const kind = batch < 3 ? 0 : i % 1800 === 7 ? 2 : i % 9 === 1 ? -1 : 0;
    star.set([kind, side, height / 0.9, next()], i * 4);
  }
  return { seed, more, star };
}

/** 一只鸟：两片往后掠的翅膀，一个小身子，尾巴分叉。先写半边的点和三角形，照过去就是另外半边。 */
const POINTS = {
  nose: [0, 0, 0.52],
  neck: [0.09, 0, 0.36],
  shoulder: [0.13, 0, 0.27],
  armpit: [0.13, 0, -0.15],
  elbow: [0.44, 0, 0.3],
  inner: [0.42, 0, -0.08],
  wrist: [0.74, 0, 0.06],
  outer: [0.68, 0, -0.17],
  tip: [1, 0, -0.36],
  rump: [0.08, 0, -0.34],
  fork: [0.13, 0, -0.64],
  tail: [0, 0, -0.58],
};
const TRIANGLES = [
  "nose neck rump",
  "nose rump tail",
  "neck shoulder armpit",
  "neck armpit rump",
  "rump fork tail",
  "shoulder elbow inner",
  "shoulder inner armpit",
  "elbow wrist outer",
  "elbow outer inner",
  "wrist tip outer",
].map((corners) => corners.split(" ").map((name) => POINTS[name]));

/** 往着色器的参数 uniforms 里加上鸟群的几样；flock 是「鸟群」，moved 是跟着它走的（见 move.js）。 */
export function createBirds(uniforms, flock, moved) {
  const shape = new THREE.InstancedBufferGeometry(),
    mirrored = TRIANGLES.map((corners) => corners.map(([x, y, z]) => [-x, y, z]));
  shape.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...TRIANGLES, ...mirrored].flat(2), 3),
  );
  for (const [name, values] of Object.entries(scatter()))
    shape.setAttribute(name, new THREE.InstancedBufferAttribute(values, 4));
  shape.instanceCount = COUNT;
  Object.assign(uniforms, {
    uHigh: { value: 0 },
    uBorn: { value: new THREE.Vector4(FIRST, ...TENFOLD.map((at) => at - 0.045)) },
    uSunBall: { value: new THREE.Vector4() },
    uFlock: { value: new THREE.Matrix3() },
  });
  const mesh = new THREE.Mesh(
    shape,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    /** 飞到 t 这一刻：绕开 sun 处、半径 radius 的太阳。 */
    fly(t, sun, radius) {
      mesh.visible = t > 2.7;
      if (t > SPAN[0][0] && t < SPAN.at(-1)[0]) flock.at(keys(t, SPAN), CENTER);
      if ("MOVED" in mesh.material.defines !== moved.moved) {
        mesh.material.defines = moved.moved ? { MOVED: "" } : {};
        mesh.material.needsUpdate = true;
      }
      uniforms.uHigh.value = spring(t - TENFOLD[2] + 0.045, { freq: 2.2, damping: 0.8 });
      uniforms.uSunBall.value.set(...moved.back(sun, CENTER), radius / moved.scale, 0);
      const [x0, y0] = moved.to([0, 0], CENTER),
        [x1, y1] = moved.to([1, 0], CENTER),
        [x2, y2] = moved.to([0, 1], CENTER);
      uniforms.uFlock.value.set(x1 - x0, x2 - x0, x0, y1 - y0, y2 - y0, y0, 0, 0, 1);
    },
  };
}
