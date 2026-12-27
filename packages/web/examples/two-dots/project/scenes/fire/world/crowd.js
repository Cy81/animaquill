// 人海：海上一片越往后越高的看台，每个都是真的“人”字，一人一个颜色，都朝着“火”、背对镜头，举着荧光棒跳。
import * as THREE from "three";
import { air, crouch, REN_TALL, shape, STAND } from "../../../code/ren.js";
import { random } from "../../../code/motion.js";
import { COMMON } from "./glsl.js";

/** 看台：从哪到哪（离“火”多远），第一排多高，每往后 1 抬高多少，半边多宽。 */
const STAND_AT = { from: 57, to: 93, low: 0.7, slope: 0.085, half: 62 };
const terrace = (z) => STAND_AT.low + Math.floor((z - STAND_AT.from) / 3) * 3 * STAND_AT.slope;

/* 一个“人”的几何体：站、蹲、跳三个姿势点数一样，中间揉过去；最后是一根荧光棒 */
function person() {
  const poses = [STAND, crouch(0.75), air(0.75, 1)].map((pose) => shape(pose)),
    at = [[], [], []],
    part = [],
    index = [];
  const push = (points, kind) => {
    const first = part.length;
    for (let i = 0; i < points[0].length; i++) {
      points.forEach((list, k) => at[k].push(list[i][0] / REN_TALL, list[i][1] / REN_TALL, 0));
      part.push(kind);
    }
    return first;
  };
  const fan = (points, kind) => {
    const n = points[0].length,
      middle = points.map((list) => [
        list.reduce((s, p) => s + p[0], 0) / n,
        list.reduce((s, p) => s + p[1], 0) / n,
      ]),
      c = push(
        middle.map((m) => [m]),
        kind,
      ),
      first = push(points, kind);
    for (let i = 0; i < n; i++) index.push(c, first + i, first + ((i + 1) % n));
  };
  // 一条腿的轮廓是左边一溜点、右边一溜点倒着排：横着两两连起来
  for (const name of ["na", "pie"]) {
    const thin = poses.map((s) => {
      const list = s[name],
        out = [];
      for (let i = 0; i < list.length / 2; i += 2) out.push(list[i], list[list.length - 1 - i]);
      return out;
    });
    const first = push(thin, name === "na" ? 0.5 : 0);
    for (let i = 0; i + 3 < thin[0].length; i += 2)
      index.push(
        first + i,
        first + i + 1,
        first + i + 2,
        first + i + 1,
        first + i + 3,
        first + i + 2,
      );
  }
  fan(
    poses.map((s) => s.joint.filter((_, i) => i % 3 === 0)),
    0,
  );
  const bar = [
    [-30, 0],
    [30, 0],
    [38, 60],
    [38, 500],
    [0, 545],
    [-38, 500],
    [-38, 60],
  ];
  fan([bar, bar, bar], 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at[0], 3));
  g.setAttribute("aCrouch", new THREE.Float32BufferAttribute(at[1], 3));
  g.setAttribute("aAir", new THREE.Float32BufferAttribute(at[2], 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}

const PEOPLE = (() => {
  const roll = random(77),
    list = [],
    { from, to, half } = STAND_AT;
  for (let z = from + 0.8; z < to; z += 1.5)
    for (let x = -half; x < half; x += 1.55) {
      if (Math.abs(x) > 26 && roll() < 0.35) continue;
      list.push([
        x + (roll() - 0.5) * 0.9,
        terrace(z),
        z + (roll() - 0.5) * 0.7,
        1.5 + 0.55 * roll(),
      ]);
    }
  return list.toSorted((a, b) => b[2] - a[2]); // 近的先画，后面的就不用算了
})();

const CROWD_V = `${COMMON}
in vec3 position, aCrouch, aAir; in float aPart; in vec4 aAt; in float aSeed;
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 uRight;
out vec3 vP; out float vPart, vSeed; out vec2 vAt;
void main(){
  float seed = aSeed, since = (uWave - length(aAt.xz)) / 60., on = step(0., since);
  // 一拍一蹦，两拍一大跳；从左到右慢半点，看着像浪
  float ph = fract(uU / .8 + seed * .12 - aAt.x * .006), go = clamp((ph - .2) / .62, 0., 1.), up = 4. * go * (1. - go) * (.45 + .75 * fract(seed * 7.7));
  float squat = smoothstep(0., .16, ph) * (1. - smoothstep(.16, .24, ph)) + smoothstep(.8, .86, ph) * (1. - smoothstep(.9, 1., ph));
  vec3 q = mix(mix(position, aCrouch, clamp(squat, 0., 1.)), aAir, smoothstep(0., .25, up));
  float flip = fract(seed * 3.3) > .5 ? 1. : -1.;
  if (aPart > 1.5) { float a = sin(uU * 7.854 + aAt.x * .05 + seed) * .55 - .12, c = cos(a), s = sin(a); q.xy = vec2(c * position.x - s * position.y, s * position.x + c * position.y) + vec2(.30, .78 - squat * .2); }
  q *= aAt.w; q.x *= flip;
  vP = aAt.xyz + uRight * q.x + vec3(0., q.y + up * .55 * aAt.w * .7, 0.) + normalize(uEye - aAt.xyz) * aPart * .02;
  vP.y -= (1. - on) * 40.; vPart = aPart; vSeed = seed; vAt = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const CROWD_F = `${COMMON}
in vec3 vP; in float vPart, vSeed; in vec2 vAt; out vec4 o;
void main(){
  float w = floor(fract(vSeed * 23.) * 7.), s = floor(fract(vSeed * 41.) * 5.);
  vec3 coat = w < 1. ? C(255.,96.,110.) : w < 2. ? C(255.,176.,60.) : w < 3. ? C(60.,176.,200.) : w < 4. ? C(255.,120.,176.) : w < 5. ? C(140.,108.,245.) : w < 6. ? C(70.,120.,250.) : C(250.,150.,90.);
  vec3 stick = s < 1. ? C(255.,70.,150.) : s < 2. ? C(60.,200.,255.) : s < 3. ? C(255.,206.,70.) : s < 4. ? C(170.,96.,255.) : C(255.,130.,50.), c;
  if (vPart > 1.5) c = mix(stick, vec3(1.), .35 * smoothstep(.55, 0., abs(vAt.x) / .04)) * (2.6 + 2. * uPump);
  else {
    // 火在前面，身子是背光的：边上和头顶亮，当中看得出衣服的颜色
    vec3 n = normalize(vec3(uEye.x - vP.x, 3., uEye.z - vP.z)); c = coat * (.15 * uSky + lit(vec3(.8), n, vP) * .8) * (vPart > .2 ? .7 : 1.);
    c += coat * C(255.,176.,96.) * uFire * smoothstep(.45, 1.05, vAt.y) * 1.1; c += stick * .10 * smoothstep(.4, 1., vAt.y);
  }
  o = vec4(fogged(c, vP), 1.); }`;
const FLOOR_V = `${COMMON}
in vec3 position; in vec3 normal; uniform mat4 projectionMatrix, viewMatrix; out vec3 vP, vN;
void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const FLOOR_F = `${COMMON}
in vec3 vP, vN; out vec4 o;
void main(){ vec3 c = lit(vec3(.10,.09,.15), normalize(vN), vP); o = vec4(fogged(c, vP), 1.); }`;

export function createCrowd(scene, uniforms) {
  const roll = random(3),
    g = person();
  g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(PEOPLE.flat()), 4));
  g.setAttribute(
    "aSeed",
    new THREE.InstancedBufferAttribute(new Float32Array(PEOPLE.map(() => roll())), 1),
  );
  g.instanceCount = PEOPLE.length;
  const make = (geometry, vertexShader, fragmentShader) => {
    const one = new THREE.Mesh(
      geometry,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader,
        fragmentShader,
        uniforms,
        side: THREE.DoubleSide,
      }),
    );
    one.frustumCulled = false;
    scene.add(one);
    return one;
  };
  const crowd = make(g, CROWD_V, CROWD_F);
  // 看台：一级一级的台阶
  const steps = [];
  for (let z = STAND_AT.from; z < STAND_AT.to; z += 3)
    steps.push(
      new THREE.BoxGeometry(STAND_AT.half * 2 + 3, terrace(z) + 1, 3).translate(
        0,
        (terrace(z) - 1) / 2,
        z + 1.5,
      ),
    );
  const floors = steps.map((one) => make(one, FLOOR_V, FLOOR_F));
  return { show: (on) => [crowd, ...floors].forEach((one) => (one.visible = on)) };
}
