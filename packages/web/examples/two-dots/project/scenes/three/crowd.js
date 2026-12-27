// 人海：每一个都是真的“人”字，一人一个颜色，手边一根荧光棒，跟着拍子跳。站、蹲、跳三个样子揉着变，全在显卡上算。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { air, crouch, REN_TALL, shape, STAND } from "../../code/ren.js";
import { COMMON } from "./glsl.js";
import { DARK } from "./times.js";

export const COATS = [
  "#ff5a5a",
  "#ffa62b",
  "#ffd93d",
  "#2ec4b6",
  "#3fa7ff",
  "#8f6bff",
  "#ff6fb5",
  "#ff8552",
  "#4cc38a",
  "#c65cff",
];

function person() {
  const poses = [STAND, crouch(0.8), air(0.75, 1)].map((pose) => shape(pose)),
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
      c = push(
        points.map((list) => [
          [list.reduce((s, p) => s + p[0], 0) / n, list.reduce((s, p) => s + p[1], 0) / n],
        ]),
        kind,
      ),
      first = push(points, kind);
    for (let i = 0; i < n; i++) index.push(c, first + i, first + ((i + 1) % n));
  };
  // 一条腿：左边一溜点、右边一溜点，横着连起来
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
  for (const s of [-1, 1])
    fan(
      poses.map(({ head }) => {
        const [ux, uy] = head.up;
        return Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * 6.2832,
            x = s * 38 + Math.cos(a) * 23,
            y = 92 - Math.sin(a) * 35;
          return [head.top[0] + uy * x - ux * y, head.top[1] - ux * x - uy * y];
        });
      }),
      1,
    );
  // 荧光棒：一根圆头的棍，在着色器里绕着下头甩
  const stick = Array.from({ length: 12 }, (_, i) => [
    360 + Math.cos((i / 12) * 6.2832) * 27,
    940 + Math.sin((i / 12) * 6.2832) * 27 + (i < 6 ? 170 : -170),
  ]);
  fan([stick, stick, stick], 3);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at[0], 3));
  g.setAttribute("aCrouch", new THREE.Float32BufferAttribute(at[1], 3));
  g.setAttribute("aAir", new THREE.Float32BufferAttribute(at[2], 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}

/** 地：前面是平的，远处一层层高起来。 */
const slope = (z) => Math.max(0, z - 7) * 0.13;

const VERTEX = `${COMMON} in vec3 position, aCrouch, aAir, aCoat; in float aPart; in vec4 aAt, aWho; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uRight; uniform float uHop, uSticks, uFront, uClear;
out vec3 vP, vCoat, vStick; out float vPart, vY; out vec2 vQ;
void main(){ float seed = aWho.x, wait = aWho.y; vPart = aPart; vCoat = aCoat; vQ = position.xy;
  float ph = fract(uT / .4 + seed * .16 - .02 + length(aAt.xz) * .012), go = clamp((ph - .18) / .66, 0., 1.), up = 4. * go * (1. - go) * uHop * aWho.z;
  float squat = (smoothstep(0., .1, ph) * (1. - smoothstep(.1, .24, ph)) + smoothstep(.86, .98, ph) * .7) * uHop;
  vec3 q = mix(mix(position, aCrouch, clamp(squat, 0., 1.)), aAir, smoothstep(0., .4, up));
  float on = smoothstep(0., .12, uSticks - wait), sway = sin(uT * 7.854 + seed * 1.2 + aAt.x * .25);
  if (aPart > 2.5) { vec2 base = vec2(.33, .72), d = q.xy - base; float a = sway * .62 - .1; q.xy = base + mat2(cos(a), sin(a), -sin(a), cos(a)) * d * (.35 + .65 * on); }
  else q.x += q.y * sway * .07;
  float flip = fract(seed * 9.7) > .5 ? 1. : -1.; q.x *= flip; q *= aAt.w * mix(.6, 1., on) * step(.001, on); q.y += up * .34 * aAt.w;
  float side = aPart > 2.5 ? -.012 : aPart > .9 ? .006 : aPart > .2 ? -.004 : 0.;
  vec3 look = normalize(uEye - aAt.xyz); vP = aAt.xyz + uRight * q.x + vec3(0., q.y, 0.) + look * side; vY = q.y / aAt.w; vStick = mix(aCoat, aCoat.gbr, aWho.w) * on;
  // 背对着的不画眼睛；贴着镜头的整个人都不画
  if ((aPart > .9 && aPart < 1.5 && uFront < .5) || distance(aAt.xyz, uEye) < uClear) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const FRAGMENT = `${COMMON} in vec3 vP, vCoat, vStick; in float vPart, vY; in vec2 vQ; out vec4 o; uniform float uFront, uDim;
void main(){ vec3 c;
  if (vPart > 2.5) { float x = abs(vQ.x - .379) / .028; c = vStick * (2.1 + 1.6 * (1. - x)) + vStick * .3 + max(0., .55 - x) * .9; }
  else if (vPart > .9) c = vec3(.012, .008, .03);
  else { float shade = vPart > .2 ? .66 : 1.; vec3 near = vStick * .1;
    vec3 back = vCoat * (uDusk * 1.2 + (uWashA + uWashB) * .1 * uPower) + (uWashA + uWashB) * smoothstep(.55, 1.05, vY) * .11 * uPower;       // 背对镜头：台上的光只勾个边
    vec3 front = vCoat * (uDusk + (uKey * .55 + (vP.x < 0. ? uWashA : uWashB) * .35) * uPower * (.45 + .65 * clamp(vY, 0., 1.)));                // 朝着镜头：被台上的光照亮
    c = mix(back * mix(.3, 1., smoothstep(2., 6., distance(vP, uEye))), front, uFront) * shade + near * vCoat * 2.; }
  o = vec4(fogged(c * uDim, vP), 1.); }`;

export function createCrowd(shared) {
  const roll = random(21),
    at = [],
    who = [],
    coat = [],
    c = new THREE.Color();
  for (let z = 1.75, row = 0; z < 34; z += 0.36 + z * 0.012, row++) {
    const wide = 2.6 + z * 0.52,
      gap = 0.4 + z * 0.012;
    for (let x = -wide + (row % 2) * gap * 0.5; x < wide; x += gap) {
      const X = x + (roll() - 0.5) * 0.2,
        Z = z + (roll() - 0.5) * 0.22;
      if (Math.abs(X) < 1 && Z < 3.0) continue; // 给伸出来的小台让开
      at.push(X, slope(Z), Z, 0.5 + 0.14 * roll());
      who.push(
        roll(),
        Math.hypot(X, 13 - Z) * 0.012 + 0.06 * roll(),
        0.7 + 0.8 * roll() ** 2,
        roll(),
      );
      c.set(COATS[Math.floor(roll() * COATS.length)]);
      coat.push(c.r, c.g, c.b);
    }
  }
  const g = person(),
    own = {
      uRight: { value: new THREE.Vector3(1, 0, 0) },
      uHop: { value: 0 },
      uSticks: { value: 0 },
      uFront: { value: 0 },
      uClear: { value: 1.9 },
      uDim: { value: 1 },
    };
  g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.setAttribute("aWho", new THREE.InstancedBufferAttribute(new Float32Array(who), 4));
  g.setAttribute("aCoat", new THREE.InstancedBufferAttribute(new Float32Array(coat), 3));
  g.instanceCount = at.length / 4;
  const mesh = new THREE.Mesh(
    g,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...shared, ...own },
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  return {
    mesh,
    /** front：镜头在台上，看见的是一张张脸；不是就只看见背影。hop 是跳得多起劲。clear 是离镜头多近的人不画。dim 把人海压暗，让台上的人跳出来。 */
    draw(t, camera, { front = false, hop = 1, clear = 1.9, dim = 1 } = {}) {
      mesh.visible = t >= DARK - 0.02;
      own.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
      own.uHop.value = hop;
      own.uClear.value = clear;
      own.uDim.value = dim;
      own.uFront.value = front ? 1 : 0;
      own.uSticks.value = t - DARK;
    },
  };
}
