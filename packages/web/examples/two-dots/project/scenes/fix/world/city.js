// 地上的东西：一整座城（几千栋楼）、两岸的车流、倒映着灯的河、第一扇亮起来的窗。都是真的几何体，亮不亮由 uWave（光跑到多远）定。
import * as THREE from "three";
import { random } from "../../../code/motion.js";
import { COMMON } from "./glsl.js";

/** 巨人最后站的地方，也是那一脚踩下去的地方。 */
export const FEET = [0, 0, -50];
/** 第一扇窗：楼在哪、窗的正中在哪。 */
const FIRST = { x: 29, z: -64, tall: 19, half: 4.2 };
export const WINDOW = [FIRST.x + 0.2, 13.1, FIRST.z + 4.25];
const riverX = (z) => {
  const k = Math.min(Math.max((-90 - z) / 140, 0), 1);
  return 22 * Math.sin((z + 50) * 0.0112) * k * k * (3 - 2 * k) + 5 * Math.sin((z + 50) * 0.018);
};
const riverW = (z) => 9 + 1.6 * Math.sin(z * 0.021);

const GROUND_V = `${COMMON}
in vec3 position; uniform mat4 projectionMatrix, viewMatrix; out vec3 vP;
void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const GROUND_F = `${COMMON}
in vec3 vP; out vec4 o; uniform float uDrop;   // “太”的那一点落下来多久了
uniform vec3 uSkim;   // 它贴着河面飞：[x, z, 照得多亮]
// 一条车道：across 是离车道中线多远，along 是顺着路走多远，speed 是车多快。底下一条淡淡的光，上面一辆辆车
float lane(float across, float along, float speed, float seed, float w, float wl){
  float line = exp(-across * across / (.10 + w * w * 1.4)) * min(1., .42 / w + .2);
  float x = along / 5.5 - uFlow * speed, i = floor(x), f = fract(x) - .5, on = step(.38, hash1(i + seed * 57.));
  float blur = max(wl / 5.5, .001), car = on * exp(-f * f / (.012 + blur * blur)) * min(1., .16 / blur);
  return line * (.20 + 3.4 * car); }
void main(){
  float dx = vP.x - riverX(vP.z), w = riverW(vP.z), shore = abs(dx) - w, far = length(vP - uEye);
  float wx = max(fwidth(vP.x), .001), wz = max(fwidth(vP.z), .001);      // 一个像素盖住多宽：远处按它把灯晕开，不闪
  float lit = reach(vP.xz, 0.), edge = front(vP.xz);
  vec3 c = C(12.,13.,32.) * .5;
  vec3 gold = C(255.,178.,84.), red = C(255.,70.,70.), cold = C(210.,230.,255.);
  // 街：楼和楼中间一格一格的路
  vec2 g = vec2(vP.x / 12., vP.z / 13.), near = abs(fract(g + .5) - .5) * vec2(12., 13.);
  float jolt = uHop < 0. ? 0. : exp(-uHop * 3.) * sin(uHop * 40. + vP.z * .4) * .8;
  if (shore > 9.) {
    c += gold * lit * .16 * (exp(-near.x * .7) + exp(-near.y * .7));
    c += (gold * lane(near.x - .7 + jolt, vP.z, 1.1, floor(g.x + .5), wx, wz) + red * lane(near.y - .7 + jolt, vP.x, .9, floor(g.y + .5) + 9., wz, wx)) * lit * .9;
  }
  // 两岸的大道：去的是红灯，来的是金灯，像两条金线
  if (shore > 0. && shore < 10.) {
    float side = sign(dx);
    c += gold * lit * .22 * smoothstep(9., 4., shore) * smoothstep(0., 1., shore);
    c += (gold * (lane(shore - 2. + jolt, vP.z, -1.9 * side, 1., wx, wz) + lane(shore - 3.2 + jolt, vP.z, -2.3 * side, 2., wx, wz)) + mix(cold, red, .75) * (lane(shore - 5.4 + jolt, vP.z, 2.1 * side, 3., wx, wz) + lane(shore - 6.6 + jolt, vP.z, 1.7 * side, 4., wx, wz))) * lit * 1.5;
  }
  c += gold * edge * .5;
  // 河
  float water = smoothstep(.25, -.25, shore);
  if (water > 0.) {
    vec3 v = (vP - uEye) / far; vec2 q = vec2(vP.x, vP.z * .42 - uFlow * 1.4);
    float calm = 1. / (1. + far * .012);
    vec3 n = normalize(vec3((texture(uNoise, vec3(q * .06, uFlow * .05)).b - .5) * .30 + (texture(uNoise, vec3(q * .19, uFlow * .08)).a - .5) * .22 * calm, 1., (texture(uNoise, vec3(q * .06 + .5, uFlow * .05)).b - .5) * .40));
    vec3 r = reflect(v, n); r.y = abs(r.y); r = normalize(r);
    float fres = .10 + .90 * pow(1. - max(-v.y, 0.), 4.), d = acos(clamp(dot(r, uMoonDir), -1., 1.));
    vec3 m = sky(r) * fres * .8 + SILVER * uMoonPow * smoothstep(uMoonR + .45, uMoonR * .2, d) * vec3(.16, .22, .42) * fres;
    // 岸上的灯倒在水里，一条一条拉长的
    float x = vP.x + n.x * 5., i = floor(x / 1.7), h = hash1(i + 3.), stripe = smoothstep(.0, .5, .5 - abs(fract(x / 1.7) - .5)), broken = smoothstep(.35, .7, texture(uNoise, vec3(vP.x * .05, vP.z * .055 - uFlow * .1, .3)).a);
    vec3 paint = h < .56 ? gold : h < .76 ? C(70.,210.,255.) : h < .90 ? C(255.,90.,170.) : cold;
    m += paint * stripe * (.25 + .95 * broken) * smoothstep(.05, .95, abs(dx) / w) * step(.25, fract(h * 7.7)) * lit * .62;
    m += uFlash * .8 * fres + gold * edge * .5;
    c = mix(c, m, water);
  }
  // 河上的桥：一道道金线
  float b = abs(fract(vP.z / 78. + .32) - .5) * 78.;
  if (shore < 1. && vP.z < -70.) c = mix(c, C(20.,20.,40.), smoothstep(1.7, 1.3, b)) + gold * lit * (lane(b - .9, vP.x, 1.6, 5., wz, wx) * 1.6 + .5 * smoothstep(1.7, 1.2, b));
  // 那一点贴着河面飞过来：底下的水跟着亮，后面拖一道
  if (uSkim.z > 0.) {
    vec2 q = vP.xz - uSkim.xy;
    c += vec3(.36, .80, .14) * uSkim.z * (exp(-length(q) * .22) * .8 + smoothstep(2.6, .6, abs(q.x - q.y * .33)) * smoothstep(0., 2., q.y) * exp(-q.y * .07) * .5);
  }
  // 它落下来：一圈圈灯光的涟漪，水里还有它的倒影
  if (uDrop >= 0.) {
    vec2 q = vP.xz - vec2(-.6, -47.); float d = length(q * vec2(1., .55)), k = 0.;
    for (int i = 0; i < 3; i++) { float u = uDrop - float(i) * .07; if (u > 0.) k += exp(-pow((d - 5. - 46. * (1. - exp(-u * 3.2))) / (.5 + u * 1.6), 2.)) * exp(-u * 2.4) / (1. + float(i)); }
    c += mix(vec3(.55, 1., .30), gold * 1.6, smoothstep(10., 34., d)) * k * 1.9;
    c += vec3(.36, .80, .14) * water * smoothstep(3.6, 1.5, abs(q.x + sin(vP.z * 1.7 + uFlow * 6.) * .5)) * smoothstep(-.5, 1., q.y) * smoothstep(17., 3., q.y) * .8 * min(1., uDrop * 12.);
    c += vec3(.36, .80, .14) * exp(-d * .16) * (.22 + .6 * exp(-uDrop * 5.));
  }
  c = fogged(c, vP);
  // 城外面更远的地方，一片零零碎碎的灯
  c += gold * lit * smoothstep(480., 800., far) * smoothstep(2300., 1500., far) * smoothstep(.48, .75, texture(uNoise, vec3(vP.x * .021, vP.z * .006, .4)).a) * (1. - water) * .9;
  o = vec4(c, 1.); }`;

const CITY = (() => {
  const roll = random(7),
    list = [[FIRST.x, FIRST.z, FIRST.tall, FIRST.half, 4.2, 0.31, 1]];
  // 两团高楼，中间夹着河，后面正好是月亮
  const cores = [
    [-62, -205, 40, 1500],
    [66, -190, 46, 1500],
    [-30, -330, 34, 2600],
    [40, -360, 40, 3000],
  ];
  for (let gz = 9; gz > -62; gz--)
    for (let gx = -42; gx <= 42; gx++) {
      const x = gx * 12 + 6,
        z = gz * 13 + 6.5;
      if (Math.abs(x) > 60 - z * 0.72) continue;
      if (Math.abs(x - riverX(z)) < riverW(z) + 14) continue;
      if (Math.hypot(x - FIRST.x, z - FIRST.z) < 9) continue;
      if (Math.abs(x) < 36 && z > -62 && z < -34) continue; // 巨人的脚要踩在这儿，空出来
      const split = roll() < 0.42 ? 2 : 1; // 一格里一栋，或者两栋小的
      for (let n = 0; n < split; n++) {
        const core = Math.max(
          ...cores.map(
            ([a, b, tall, wide]) => tall * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / wide),
          ),
        );
        // 镜头跟前的压低，别挡着
        const low = z > -44 ? 0.62 : 1,
          tall =
            low * (4.5 + 8 * roll() ** 1.7) +
            (z < -80 ? core * (0.35 + 0.9 * roll()) : 0) +
            (z < -80 && roll() < 0.05 ? 12 * roll() : 0);
        const half = split === 2 ? 1.9 : 3 + 1.4 * roll();
        list.push([
          x + (split === 2 ? (n ? 2.4 : -2.4) : 0),
          z,
          tall,
          half,
          3 + 1.6 * roll(),
          roll(),
          0,
        ]);
      }
    }
  return list;
})();

const HOP = `
float hopAt(vec2 p){ if (uHop < 0.) return 0.; float d = length(p - vec2(${FEET[0].toFixed(1)}, ${FEET[2].toFixed(1)})), u = uHop - d / 620.; return u <= 0. ? 0. : abs(sin(u * 7.)) * exp(-u * 3.2) * 15. / (1. + d * .003); }`;
const CITY_V = `${COMMON}${HOP}
in vec3 position, normal; in vec4 aBox; in vec3 aSome;   // x、z、高、半宽；半深、种子、是不是第一栋
uniform mat4 projectionMatrix, viewMatrix; out vec3 vP, vN, vQ; flat out vec4 vBox; flat out vec2 vSome;
void main(){
  vec3 p = position; float h = aBox.z, slim = 1.;
  if (h > 16.) slim = mix(1., mix(.62, .82, aSome.y), step(.58, p.y)); if (h > 27.) slim *= mix(1., .55, step(.80, p.y)); if (h > 34.) slim *= mix(1., .10, step(.905, p.y));
  vP = vec3(aBox.x + p.x * aBox.w * slim, p.y * h + hopAt(aBox.xy), aBox.y + p.z * aSome.x * slim);
  vN = normal; vQ = vec3(p.x * aBox.w * slim, p.y * h, p.z * aSome.x * slim); vBox = aBox; vSome = aSome.yz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const CITY_F = `${COMMON}
in vec3 vP, vN, vQ; flat in vec4 vBox; flat in vec2 vSome; out vec4 o;
void main(){
  float seed = vSome.x, y = vQ.y / vBox.z, lit = reach(vBox.xy, 0.), edge = front(vBox.xy); vec3 n = vN;
  vec3 c = mix(C(20.,22.,48.), C(38.,36.,74.), seed) * mix(.05, .5, lit);
  // 月光：楼顶和朝着月亮的那一面
  c += SILVER * uMoonPow * (max(n.y, 0.) * .022 * (.4 + seed) + max(dot(n, uMoonDir), 0.) * .06 + smoothstep(.975, 1., y) * .10 * (1. - max(n.y, 0.)));
  c += C(255.,150.,70.) * lit * .22 * exp(-vQ.y * .32) + C(255.,170.,90.) * edge * .16 * exp(-vQ.y * .06) + uFlash * (.10 + .25 * max(n.y, 0.));
  vec3 neon = fract(seed * 13.7) < .5 ? C(60.,215.,255.) : C(255.,80.,170.);
  if (abs(n.y) < .5) {
    float kind = fract(seed * 7.13); vec2 cell = kind < .55 ? vec2(1.18, 1.55) : kind < .8 ? vec2(2.4, 1.35) : vec2(.78, 1.9);
    vec2 q = vec2(abs(n.x) > .5 ? vQ.z : vQ.x, vQ.y - .5) / cell, i = floor(q), f = fract(q), fw = fwidth(q);
    float r = hash2(i + 60. + floor(seed * 91.) + n.xz * 13.), r2 = fract(r * 31.7), soft = clamp(max(fw.x, fw.y) * 1.1, 0., 1.);
    // 每一扇早晚差一点，先亮一下再稳住
    float mine = reach(vP.xz, r2 * .9), on = step(.30, r) * mine * step(0., vQ.y - .5);
    float pane = smoothstep(.10, .18, f.x) * smoothstep(.90, .82, f.x) * smoothstep(.14, .22, f.y) * smoothstep(.84, .76, f.y);
    pane = mix(pane, .46, smoothstep(.35, 1., soft));
    vec3 warm = mix(C(255.,146.,52.), C(255.,214.,140.), r2); warm = mix(warm, kind > .8 ? C(120.,210.,255.) : C(200.,228.,255.), step(kind < .55 ? .92 : .62, fract(r * 9.1)));
    // 那一脚的震动传到的时候，灯跟着闪一下
    if (uHop >= 0.) { float u = uHop - length(vBox.xy - vec2(0., -50.)) / 620.; on *= 1. - .85 * step(.45, fract(r2 * 7. + floor(u * 24.) * .37)) * smoothstep(0., .02, u) * smoothstep(.42, .1, u); }
    if (vSome.y > .5) on *= smoothstep(4., 22., uWave);
    float inside = mix(1., .55 + .7 * f.y, 1. - soft);                                    // 屋里上边亮一点
    c += warm * on * pane * inside * (1.5 + 1.5 * edge) * (r2 > .93 ? 2. : 1.);
    // 霓虹：有的楼四个角上一条竖的，有的楼一圈圈横的
    float corner = min(vBox.w - abs(vQ.x), 9.), tube = fract(seed * 3.3) > .74 ? smoothstep(.34 + fw.x * .6, .06, abs(abs(n.x) > .5 ? 9. : corner - .1)) : 0.;
    c += neon * tube * lit * step(8., vBox.z) * 2.3;
    c += neon * lit * smoothstep(.30, .05, abs(vQ.y - vBox.z + .35)) * step(.55, fract(seed * 5.1)) * 2.2;
  } else c += neon * lit * .05;
  c += C(255.,60.,60.) * lit * step(26., vBox.z) * smoothstep(.99, 1., y) * 5. * (.5 + .5 * sin(uFlow * 7. + seed * 40.));
  o = vec4(fogged(c, vP), 1.); }`;

/* ---------- 第一扇窗 ---------- */
const PANE_V = `${COMMON}${HOP}
in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 uAt; uniform vec2 uSize; out vec2 vQ;
void main(){ vQ = position.xy; vec3 p = uAt + vec3(position.xy * uSize, 0.); p.y += hopAt(uAt.xz); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const PANE_F = `${COMMON}
in vec2 vQ; out vec4 o; uniform float uOn, uHalo;
void main(){
  if (uHalo > .5) { float d = length(vQ * vec2(1., .9)); o = vec4(C(255.,150.,60.) * uOn * (.55 * exp(-d * d * 9.) + .10 * exp(-d * 2.6)) * smoothstep(1., .6, d), 0.); return; }
  vec2 a = abs(vQ); float bar = max(smoothstep(.045, .03, a.x), smoothstep(.04, .025, abs(vQ.y - .15)));
  float sill = step(vQ.y, -.88);
  vec3 c = mix(C(255.,170.,70.), C(255.,226.,160.), .5 + .5 * vQ.y) * (1.8 + .5 * vQ.y) * uOn; 
  // 窗台上一盆小花
  float pot = step(abs(vQ.x - .45), .16 - .05 * (vQ.y + .8)) * step(vQ.y, -.55), leaf = smoothstep(.27, .22, length((vQ - vec2(.45, -.35)) * vec2(1., .9)));
  c *= 1. - .93 * max(max(bar, sill), max(pot, leaf)); o = vec4(c + C(20.,22.,48.) * .5, 1.); }`;

/* ---------- 烟花 ---------- */
/** 每一朵：几秒炸、在哪、多大、颜色。 */
export const BURSTS = [
  [10.4, [-46, 58, -150], 19, "#ffb52e"],
  [10.62, [52, 50, -170], 22, "#ff3f9a"],
  [10.8, [-20, 47, -140], 15, "#2fc8ff"],
  [11.0, [-66, 60, -190], 25, "#a86bff"],
  [11.2, [34, 46, -140], 16, "#ffc23a"],
  [11.42, [-34, 57, -180], 24, "#ff5a3c"],
  [11.62, [66, 54, -170], 20, "#3fa8ff"],
  [11.85, [-52, 50, -150], 18, "#ff5fb4"],
];
const FIRE_V = `precision highp float;
in vec3 position; in vec4 aWay; in vec2 aBurst; uniform mat4 projectionMatrix, viewMatrix; uniform float uNow; uniform vec4 uBurst[${BURSTS.length}]; uniform vec3 uInk[${BURSTS.length}]; uniform vec2 uLens;
out vec3 vC; out vec2 vQ;
void main(){
  int k = int(aBurst.x); float u = uNow - uBurst[k].w, r = aBurst.y, life = 1.05 + .5 * r;
  if (u < 0. || u > life) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float tail = .05 + .10 * smoothstep(0., .3, u), a = max(0., u - tail * (1. - position.y));
  float far = (1. - exp(-a * 5.2)) * aWay.w; vec3 p = uBurst[k].xyz + aWay.xyz * far - vec3(0., 5. * a * a, 0.);
  float farB = (1. - exp(-(a + .01) * 5.2)) * aWay.w; vec3 pB = uBurst[k].xyz + aWay.xyz * farB - vec3(0., 5. * (a + .01) * (a + .01), 0.);
  vec4 A = projectionMatrix * viewMatrix * vec4(p, 1.), B = projectionMatrix * viewMatrix * vec4(pB, 1.);
  vec2 d = (B.xy / B.w - A.xy / A.w) * uLens; d = length(d) < 1e-6 ? vec2(0., 1.) : normalize(d); vec2 n = vec2(-d.y, d.x);
  A.xy += n * position.x * .0012 * (.6 + r) / uLens * A.w * mix(.3, 1., position.y);
  float glitter = u > .5 ? step(.35, fract(r * 91. + u * 23.)) * 1.5 : 1.;
  vC = mix(vec3(1., .97, .9), pow(uInk[k], vec3(1.5)), smoothstep(.0, .10, u)) * pow(1. - u / life, 1.2) * mix(3.4, 1.9, smoothstep(0., .12, u)) * glitter; vQ = position.xy; gl_Position = A; }`;
const FIRE_F = `precision highp float; in vec3 vC; in vec2 vQ; out vec4 o; void main(){ float k = max(1. - vQ.x * vQ.x, 0.) * vQ.y * vQ.y * smoothstep(1., .93, vQ.y); o = vec4(vC * k, min(1., k * 1.1 * max(vC.r, max(vC.g, vC.b)))); }`;

const raw = (vertexShader, fragmentShader, uniforms, more) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    side: THREE.DoubleSide,
    ...more,
  });
const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
};

/** 都放进 scene。uniforms 是全世界共用的那一份。给回 { fire, pane }：不用的时候可以藏起来。 */
export function createCity(scene, uniforms) {
  const add = (geometry, material) => {
    const one = new THREE.Mesh(geometry, material);
    one.frustumCulled = false;
    scene.add(one);
    return one;
  };
  const ground = new THREE.BufferGeometry();
  const Z = [200, -40, -300, -1000, -2300],
    at = Z.flatMap((z) => [-1600, 0, z, 1600, 0, z]);
  ground.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  ground.setIndex(
    Z.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]),
  );
  add(ground, raw(GROUND_V, GROUND_F, uniforms));

  // 楼：竖着分几截，高的楼一截比一截细
  const cuts = [0, 0.58, 0.5801, 0.8, 0.8001, 0.905, 0.9051, 1],
    p = [],
    n = [],
    index = [];
  const quad = (a, b, c, d, normal) => {
    const k = p.length / 3;
    p.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) n.push(...normal);
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    if (b - a < 0.001) quad([-1, a, -1], [1, a, -1], [1, a, 1], [-1, a, 1], [0, 1, 0]);
    else {
      quad([-1, a, 1], [1, a, 1], [1, b, 1], [-1, b, 1], [0, 0, 1]);
      quad([1, a, -1], [-1, a, -1], [-1, b, -1], [1, b, -1], [0, 0, -1]);
      quad([1, a, 1], [1, a, -1], [1, b, -1], [1, b, 1], [1, 0, 0]);
      quad([-1, a, -1], [-1, a, 1], [-1, b, 1], [-1, b, -1], [-1, 0, 0]);
    }
  }
  quad([-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, 1, 0]);
  const city = new THREE.InstancedBufferGeometry();
  city.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  city.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  city.setIndex(index);
  city.setAttribute(
    "aBox",
    new THREE.InstancedBufferAttribute(new Float32Array(CITY.flatMap((b) => b.slice(0, 4))), 4),
  );
  city.setAttribute(
    "aSome",
    new THREE.InstancedBufferAttribute(new Float32Array(CITY.flatMap((b) => b.slice(4))), 3),
  );
  city.instanceCount = CITY.length;
  add(city, raw(CITY_V, CITY_F, uniforms));

  const flat = new THREE.PlaneGeometry(2, 2),
    own = (more) => ({ ...uniforms, uAt: { value: new THREE.Vector3(...WINDOW) }, ...more });
  const pane = add(
    flat,
    raw(
      PANE_V,
      PANE_F,
      own({ uSize: { value: new THREE.Vector2(0.78, 1.02) }, uHalo: { value: 0 } }),
    ),
  );
  const halo = add(
    flat,
    raw(
      PANE_V,
      PANE_F,
      own({
        uAt: { value: new THREE.Vector3(WINDOW[0], WINDOW[1], WINDOW[2] + 0.3) },
        uSize: { value: new THREE.Vector2(7, 7) },
        uHalo: { value: 1 },
      }),
      ADD,
    ),
  );

  const EACH = 200,
    roll = random(23),
    way = [],
    which = [];
  BURSTS.forEach(([, , size], k) => {
    for (let i = 0; i < EACH; i++) {
      const y = roll() * 2 - 1,
        a = roll() * 6.2832,
        c = Math.sqrt(1 - y * y);
      way.push(
        Math.cos(a) * c,
        y,
        Math.sin(a) * c,
        size * (i % 3 ? 0.9 + 0.1 * roll() : 0.35 + 0.3 * roll()),
      );
      which.push(k, roll());
    }
  });
  const spark = new THREE.InstancedBufferGeometry();
  spark.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  spark.setIndex([0, 1, 2, 0, 2, 3]);
  spark.setAttribute("aWay", new THREE.InstancedBufferAttribute(new Float32Array(way), 4));
  spark.setAttribute("aBurst", new THREE.InstancedBufferAttribute(new Float32Array(which), 2));
  spark.instanceCount = which.length / 2;
  const fire = add(
    spark,
    raw(
      FIRE_V,
      FIRE_F,
      {
        uNow: uniforms.uNow,
        uLens: uniforms.uLens,
        uBurst: { value: BURSTS.map(([when, from]) => new THREE.Vector4(...from, when)) },
        uInk: { value: BURSTS.map(([, , , ink]) => new THREE.Color(ink)) },
      },
      { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor },
    ),
  );
  return { fire, pane, halo };
}
