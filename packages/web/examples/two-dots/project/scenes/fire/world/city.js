// 城和桥：都是一块块长方体，一次画完。楼从海里直接站起来，窗跟着冲击波从近亮到远；桥顺着镜头退的方向架着，两座桥塔是两道门。
import * as THREE from "three";
import { random } from "../../../code/motion.js";
import { COMMON } from "./glsl.js";

/** 桥面多高，两座桥塔在哪（离“火”多远），门有多宽（一半）、多高。 */
export const BRIDGE = { deck: 8, from: 96, to: 330, towers: [118, 172], half: 7.4, top: 46 };

/* ---------- 城 ---------- */
const CITY = (() => {
  const roll = random(8),
    list = [],
    taken = new Set();
  const put = (x, z, tall, wide = 1) => {
    const gx = Math.round(x / 7) * 7,
      gz = Math.round(z / 8) * 8,
      key = `${gx},${gz}`;
    if (taken.has(key)) return;
    taken.add(key);
    list.push([gx, gz, tall, (1.9 + 1.1 * roll()) * wide, (2 + 1.2 * roll()) * wide, roll(), 0]);
  };
  // 两边：越靠桥越矮，中间一条峡谷，“火”从里面看出去
  for (let i = 0; i < 1500; i++) {
    const side = roll() < 0.5 ? -1 : 1,
      z = 64 + 210 * roll(),
      out = 25 + 120 * roll() ** 1.4,
      core = Math.exp(-((out - 46) ** 2) / 700) * Math.exp(-((z - 170) ** 2) / 9000);
    put(side * out, z, 6 + 13 * roll() + 44 * core * roll() ** 1.4);
  }
  // 对岸：绕着海湾一圈
  for (let i = 0; i < 1500; i++) {
    const a = (roll() * 2 - 1) * 2.0,
      far = 150 + 130 * roll() ** 1.2,
      core = Math.exp(-((Math.abs(a) - 0.42) ** 2) / 0.05);
    put(Math.sin(a) * far, -Math.cos(a) * far, 5 + 12 * roll() + 40 * core * roll() ** 1.8, 1.1);
  }
  return list;
})();
const CITY_V = `${COMMON}
in vec3 position; in vec3 normal; in vec4 aBox; in vec3 aSome;   // x、z、高、半宽；半深、种子
uniform mat4 projectionMatrix, viewMatrix; out vec3 vP, vN, vQ; out float vSeed, vTall;
void main(){
  float since = (uWave - length(aBox.xy)) / 60., up = since <= 0. ? 0. : 1. - exp(-5. * since) * cos(9. * since);
  vec3 p = position; float slim = mix(1., .66, step(.62, p.y) * step(20., aBox.z)); if (aBox.z > 34.) slim *= mix(1., .12, step(.93, p.y));
  vP = vec3(aBox.x + p.x * aBox.w * slim, p.y * aBox.z * up - (1. - step(.0001, up)) * 50., aBox.y + p.z * aSome.x * slim);
  vN = normal; vQ = vec3(p.x * aBox.w, p.y * aBox.z, p.z * aSome.x); vSeed = aSome.y; vTall = aBox.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const CITY_F = `${COMMON}
in vec3 vP, vN, vQ; in float vSeed, vTall; out vec4 o;
void main(){
  vec3 n = normalize(vN), c = lit(mix(vec3(.10,.10,.16), vec3(.24,.22,.32), vSeed), n, vP);
  if (abs(n.y) < .5) {
    vec2 q = vec2(abs(n.x) > .5 ? vQ.z : vQ.x, vQ.y) / vec2(.46, .60), i = floor(q), f = fract(q);
    float r = hash2(i + vSeed * 91. + n.xz * 13.), late = (uWave - length(vP.xz)) / 70. - r * .5, on = step(.52, r) * step(0., late);
    float blur = clamp(length(fwidth(q)) * .9, 0., 1.), pane = smoothstep(.12, .2, f.x) * smoothstep(.88, .8, f.x) * smoothstep(.16, .26, f.y) * smoothstep(.86, .76, f.y);
    pane = mix(pane, .42, smoothstep(.3, 1., blur));
    float hue = fract(r * 17.3); vec3 warm = mix(C(255.,164.,74.), hue > .86 ? C(120.,190.,255.) : hue > .76 ? C(255.,120.,190.) : C(255.,220.,160.), fract(r * 31.7));
    warm = mix(warm, C(255.,196.,96.), uCalm);
    c += warm * on * pane * (.75 + 2.2 * exp(-max(late, 0.) * 3.) + .5 * uPump) * max(uSky, .95 * uCalm);
  }
  // 楼顶一圈霓虹，最高的几座尖上一点红
  float edge = smoothstep(.985, 1., vQ.y / vTall) * step(.55, vSeed) * step(abs(n.y), .5); c += mix(C(255.,90.,170.), C(90.,170.,255.), step(.78, vSeed)) * edge * step(vTall, 34.) * 1.6 * uSky;
  c += mix(C(255.,60.,50.), C(255.,196.,96.), uCalm) * step(34., vTall) * smoothstep(.985, 1., vQ.y / vTall) * 6.;
  o = vec4(fogged(c, vP), 1.); }`;

/* ---------- 桥 ---------- */
const PARTS = (() => {
  const { deck, from, to, towers, half, top } = BRIDGE,
    list = [];
  const add = (x, y, z, sx, sy, sz, lamp = 0) => list.push([x, y, z, sx, sy, sz, lamp]);
  for (let z = from; z < to; z += 4) {
    add(0, deck - 0.5, z + 2, half - 0.2, 0.42, 2);
    for (const s of [-1, 1]) {
      add(s * (half - 0.3), deck + 0.5, z + 2, 0.12, 0.5, 2);
      add(s * (half - 0.3), deck + 1.1, z + 2, 0.1, 0.07, 2, 0.35);
    }
  }
  for (const z of towers) {
    for (const s of [-1, 1]) {
      add(s * half, top / 2, z, 0.95, top / 2, 1.3);
      add(s * half, top + 0.6, z, 1.2, 0.5, 1.6);
      add(s * half, top + 1.9, z, 0.32, 0.5, 0.32, 1);
      add(s * (half - 0.98), deck + 11, z, 0.06, 10, 0.12, 0.9);
    }
    {
      add(0, top - 0.6, z, half, 0.4, 0.6);
      add(0, top - 1.1, z, half, 0.08, 0.5, 0.9);
    } // 只在最顶上一根细的，镜头穿过去时中间是空的
  }
  // 主缆从塔顶垂到桥面，再升到下一座塔
  const cable = (z) => {
    const [a, b] = towers;
    if (z < a) return top - (top - deck - 2) * (1 - (z - from) / (a - from)) ** 0.8;
    if (z <= b)
      return deck + 6 + (top - deck - 6) * (Math.abs(z - (a + b) / 2) / ((b - a) / 2)) ** 2;
    return Math.max(deck + 1, top - (z - b) * 0.55);
  };
  for (let z = from; z < 236; z += 0.75)
    for (const s of [-1, 1])
      add(
        s * half,
        (cable(z) + cable(z + 0.75)) / 2,
        z + 0.375,
        0.2,
        Math.abs(cable(z + 0.75) - cable(z)) / 2 + 0.16,
        0.4,
      );
  for (let z = from + 3; z < 236; z += 3)
    for (const s of [-1, 1]) {
      const high = cable(z);
      if (towers.some((at) => Math.abs(at - z) < 1.6)) continue;
      add(s * half, (high + deck) / 2, z, 0.045, (high - deck) / 2, 0.045);
      add(s * half, high + 0.3, z, 0.16, 0.16, 0.16, 1);
    }
  return list;
})();
const BRIDGE_V = `${COMMON}
in vec3 position; in vec3 normal; in vec3 aAt, aSize; in float aLamp; uniform mat4 projectionMatrix, viewMatrix; out vec3 vP, vN; out float vLamp;
void main(){ vP = aAt + position * aSize; vN = normal; vLamp = aLamp; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const BRIDGE_F = `${COMMON}
in vec3 vP, vN; in float vLamp; out vec4 o;
void main(){ vec3 n = normalize(vN), c = lit(vec3(.62,.24,.20), n, vP) * 1.1 + C(110.,40.,60.) * .03 * uSky;
  c += C(150.,160.,255.) * .10 * max(n.z, 0.) * uSky;
  if (n.y > .5 && abs(vP.x) < 6.6) { c *= .45; float dash = smoothstep(.10, .06, abs(abs(vP.x) - 3.2)) * step(.5, fract(vP.z * .16)) + smoothstep(.12, .07, abs(vP.x)); c += vec3(.5,.42,.36) * dash * .5; c += C(255.,120.,50.) * uFire * .10 * exp(-abs(vP.x) * .25); }
  c = mix(c, C(255.,196.,120.) * (3. + uPump * 2.), vLamp); o = vec4(fogged(c, vP), 1.); }`;

const buffer = (g, name, rows, size) =>
  g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(rows.flat()), size));
const mesh = (geometry, vertexShader, fragmentShader, uniforms) => {
  const one = new THREE.Mesh(
    geometry,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader,
      uniforms,
    }),
  );
  one.frustumCulled = false;
  return one;
};
export function createCity(scene, uniforms) {
  const city = new THREE.InstancedBufferGeometry().copy(
    new THREE.BoxGeometry(2, 1, 2, 1, 15, 1).translate(0, 0.5, 0),
  );
  buffer(
    city,
    "aBox",
    CITY.map((b) => b.slice(0, 4)),
    4,
  );
  buffer(
    city,
    "aSome",
    CITY.map((b) => b.slice(4)),
    3,
  );
  city.instanceCount = CITY.length;
  scene.add(mesh(city, CITY_V, CITY_F, uniforms));
  const bridge = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2, 2, 2));
  buffer(
    bridge,
    "aAt",
    PARTS.map((b) => b.slice(0, 3)),
    3,
  );
  buffer(
    bridge,
    "aSize",
    PARTS.map((b) => b.slice(3, 6)),
    3,
  );
  buffer(
    bridge,
    "aLamp",
    PARTS.map((b) => [b[6]]),
    1,
  );
  bridge.instanceCount = PARTS.length;
  scene.add(mesh(bridge, BRIDGE_V, BRIDGE_F, uniforms));
}
