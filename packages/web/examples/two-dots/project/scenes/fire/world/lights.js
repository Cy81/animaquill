// 发光的小东西，全是一颗颗点：火星、烟花、孔明灯、桥上的车灯、花瓣和雪。位置都在着色器里按时刻算，不记上一帧。
import * as THREE from "three";
import { random } from "../../../code/motion.js";
import { COMMON } from "./glsl.js";
import { BRIDGE } from "./city.js";

const HEAD = `${COMMON}
in vec3 position; in vec4 aInfo; uniform mat4 projectionMatrix, viewMatrix; uniform float uPx, uFocus, uLamps; uniform vec4 uBursts[24]; uniform vec4 uTints[24];
out vec4 vC; out float vFar, vTurn; out vec2 vShape;
// 摆好一颗：p 在哪，size 多大（世界的单位），c 颜色和浓淡
void put(vec3 p, float size, vec4 c, float least){
  vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; vFar = -v.z; float px = size * uFocus / max(-v.z, .1), fade = min(1., px / least); px = clamp(px, least, 260.);
  vC = vec4(c.rgb * exp(-length(p - uEye) * .0012), c.a * fade * fade); gl_PointSize = px * uPx; if (c.a <= .002 || v.z > -.4) gl_Position = vec4(9., 9., 9., 1.); }
`;
const FRAGMENT = (
  shape,
) => `precision highp float; in vec4 vC; in float vFar, vTurn; in vec2 vShape; out vec4 o; uniform sampler2D uDepth; uniform vec2 uFull, uClip;
void main(){ float z = uClip.x * uClip.y / (uClip.y - texture(uDepth, gl_FragCoord.xy / uFull).r * (uClip.y - uClip.x)); if (z < vFar) discard;
  vec2 q = gl_PointCoord * 2. - 1.; float d; ${shape} }`;
const GLOW = `d = exp(-dot(q, q) * 7.) + .8 * smoothstep(.42, .1, length(q)); d *= smoothstep(1., .7, length(q)); o = vec4(vC.rgb * d * vC.a, 0.);`;

/* 火星：从“火”里喷出来，跟着热气打转往上飘 */
const SPARK = `${HEAD}
void main(){ float seed = aInfo.x, life = 1.4 + 2.2 * hash1(seed + .1), start = hash1(seed + .7) * life, u = uU - start * .7, n = floor(max(u, 0.) / life); u -= n * life; float a = hash1(seed * 3. + n * .37) * 6.2832, s = hash1(seed * 5. + n * .71), first = step(n, .5) * step(start, .5);
  float out_ = (.5 + 1.1 * s * s) * mix(1., 2.6, first), rise = .5 + 1.2 * hash1(seed * 7. + n * .13), e = (1. - exp(-u * 1.6)) / 1.6; vec3 p = vec3(cos(a) * (.22 + out_ * e), .15 + .6 * hash1(seed * 9. + n) + rise * e + .12 * u, sin(a) * (.05 + out_ * e)) * uSize;
  p += (texture(uNoise, vec3(p.xz * .012 + seed, p.y * .01 - uT * .15)).rab - .5) * uSize * .5 * smoothstep(0., 1.4, u); float left = 1. - u / life;
  vTurn = 0.; put(p, aInfo.y * uSize * .02, vec4(mix(C(255.,70.,16.), C(255.,210.,120.), left) * (1.2 + 6. * left * left) * (.6 + .4 * sin(uT * 40. * fract(seed * 3.) + seed * 90.)), step(0., uU - start * .7) * smoothstep(0., .25, left) * step(.001, uU)), 2.4); }`;
/* 烟花：第几朵写在 aInfo.x，uBursts 是每一朵的位置和炸了多久。炸开、被空气拖住、往下掉，后面拖三个影子 */
const BURST = `${HEAD}
void main(){ int k = int(aInfo.x); vec4 b = uBursts[k], tint = uTints[k]; float seed = aInfo.y, lag = aInfo.z, u = b.w - lag * .055; float life = tint.w > 1.5 ? 2.6 : 1.5;
  float z = hash1(seed) * 2. - 1., a = hash1(seed + 3.3) * 6.2832; vec3 way = vec3(sqrt(1. - z * z) * vec2(cos(a), sin(a)), z).xzy; float speed = tint.w > .5 && tint.w < 1.5 ? 1. : .62 + .46 * hash1(seed + 8.1); if (tint.w > .5 && tint.w < 1.5) way = normalize(vec3(cos(a), .35 * sin(a), sin(a)));
  float e = (1. - exp(-u * 2.6)) / 2.6; vec3 p = b.xyz + way * speed * 128. * e - vec3(0., (tint.w > 1.5 ? 11. : 6.) * u * u, 0.); float left = 1. - u / life;
  vec3 c = mix(tint.rgb, vec3(1.,.95,.85), exp(-u * 7.)) * (1. + 7. * exp(-u * 5.)); c *= mix(1., .55 + .45 * sin(uT * 50. + seed * 400.), smoothstep(.5, .2, left));
  vTurn = 0.; put(p, 1.5 * (1. - .2 * lag), vec4(c * 3.4, step(0., u) * smoothstep(0., .4, left) * exp(-lag * .7)), 3.6); }`;
/* 孔明灯：从云底下、海上升起来，一盏灯是一句话 */
const LAMP = `${HEAD}
void main(){ float seed = aInfo.x, k = uLamps - aInfo.y * .9; float up = max(k, 0.) * (9. + 9. * fract(seed * 5.3)); up = up * (1. + 1.6 * exp(-max(k, 0.) * 2.5));
  vec3 p = position + vec3(sin(uT * .8 + seed * 30.) * 1.6, up, cos(uT * .7 + seed * 17.) * 1.4); float s = aInfo.z; vTurn = 1.;
  put(p, s, vec4(mix(C(255.,130.,46.), C(255.,190.,96.), fract(seed * 3.7)) * (1.3 + .25 * sin(uT * 8. + seed * 40.) + uPump) * (.25 + .75 * uSky), smoothstep(0., .25, k)), 3.); }`;
const LAMP_SHAPE = `vec2 b = q * 2.; float w = .62 - .16 * b.y; w += .06 * sqrt(max(0., 1. - b.y * b.y)); d = smoothstep(w + .06, w - .06, abs(b.x)) * smoothstep(1., .86, abs(b.y)) * (.34 + 1.5 * pow(clamp(.5 + .5 * b.y, 0., 1.), 2.2)) * (1. - .35 * b.x * b.x); d += .13 * exp(-dot(q, q) * 4.); d *= smoothstep(1., .7, length(q)); o = vec4(vC.rgb * d * vC.a, 0.);`;
/* 远处：金色的光点，绕着“火”转成一个漩涡 */
const MOTE = `${HEAD}
void main(){ float r = aInfo.y, a = aInfo.x - log(r) * 2.6 + uU * 2.4 / sqrt(r); r *= 1. + 4. * exp(-max(uU - 1.4, 0.) * 1.1); vTurn = 0.;
  vec3 p = vec3(cos(a) * r, 26. + r * .22 + aInfo.z * 22. + 3. * sin(uU * 1.3 + aInfo.w * 40.), sin(a) * r);
  put(p, .55 + .9 * pow(aInfo.w, 5.), vec4(mix(C(255.,150.,52.), C(255.,214.,130.), aInfo.w) * (1.5 + 1.1 * sin(uT * 5. + aInfo.w * 90.)) * (.2 + .8 * uSky), smoothstep(1.6, 2.6, uU)), 2.4); }`;
/* 车灯：一来一去两道 */
const CAR = `${HEAD}
void main(){ float seed = aInfo.x, way = aInfo.y, long_ = ${(BRIDGE.to - BRIDGE.from).toFixed(1)}; float z = ${BRIDGE.from.toFixed(1)} + mod(hash1(seed) * long_ + way * uT * (34. + 14. * hash1(seed + 2.)), long_);
  vec3 p = vec3(way * (2.2 + 2.6 * step(.5, hash1(seed + 5.))) + aInfo.z, ${(BRIDGE.deck + 0.65).toFixed(2)}, z); vTurn = 0.; put(p, .95, vec4(way > 0. ? C(255.,226.,180.) * 2.4 : C(255.,52.,60.) * 2.4, waved(p)), 2.4); }`;
/* 花瓣和雪：永远在镜头四周，走出去就从另一边回来 */
const PETAL = `${HEAD}
void main(){ float seed = aInfo.x, snow = aInfo.y; vec3 box = vec3(70., 60., 90.); vec3 p = position * box + vec3(uT * 5. + 3. * sin(uT * .9 + seed * 20.), -uT * mix(3.4, 5., snow) + 1.6 * sin(uT * 1.3 + seed * 40.), 2.5 * sin(uT * .8 + seed * 11.));
  p = uEye + mod(p - uEye + box * .5, box) - box * .5; vec3 c = mix(mix(C(255.,150.,190.), C(255.,196.,214.), fract(seed * 9.)), C(214.,226.,255.), snow);
  vec3 L = uFireAt - p; float d = length(p - uEye); vec3 light = C(150.,150.,230.) * .45 * uSky + C(255.,150.,80.) * uFire * 2.2 / (1. + dot(L, L) / (uSize * uSize * 2.)); vTurn = seed * 6.28 + uT * (2. + 3. * fract(seed * 7.)); vShape = vec2(snow, .35 + .65 * abs(sin(uT * 2.6 + seed * 50.)));
  put(p, mix(.52, .26, snow), vec4(c * light, waved(p) * smoothstep(45., 25., d) * smoothstep(1.5, 5., d) * smoothstep(.3, 1.2, uU)), 2.); }`;
const PETAL_SHAPE = `float c = cos(vTurn), s = sin(vTurn); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); if (vShape.x > .5) d = smoothstep(.9, .2, length(q)) * .9; else { q.y /= vShape.y; q.y += .1; float w = .52 * sqrt(max(0., 1. - q.y * q.y)) * (1. + .25 * q.y); d = smoothstep(w + .08, w - .08, abs(q.x)) * step(abs(q.y), 1.) * (.75 + .25 * q.y); d *= 1. - smoothstep(.12, .0, abs(q.x)) * smoothstep(.55, 1., q.y); }
  o = vec4(vC.rgb * d * vC.a, d * vC.a * .85);`;

const points = (rows, vertexShader, shape, uniforms) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      rows.flatMap((r) => r.slice(0, 3)),
      3,
    ),
  );
  g.setAttribute(
    "aInfo",
    new THREE.Float32BufferAttribute(
      rows.flatMap((r) => r.slice(3)),
      4,
    ),
  );
  const one = new THREE.Points(
    g,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader: FRAGMENT(shape),
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  one.frustumCulled = false;
  return one;
};
/** 一共几朵烟花同时在天上。 */
export const BURSTS = 24;
export function createLights(scene, uniforms) {
  const roll = random(3),
    many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
  const parts = {
    sparks: points(
      many(1800, () => [0, 0, 0, roll(), 0.35 + 1.5 * roll() ** 4, 0, 0]),
      SPARK,
      GLOW,
      uniforms,
    ),
    bursts: points(
      Array.from({ length: BURSTS }, (_, k) =>
        many(170, () => [0, 0, 0, k, roll()]).flatMap((r) =>
          [0, 1, 2, 3].map((lag) => [...r, lag, 0]),
        ),
      ).flat(),
      BURST,
      GLOW,
      uniforms,
    ),
    lamps: points(
      many(1500, () => {
        const a = roll() * 6.2832,
          far = 34 + 210 * roll() ** 0.9;
        return [
          Math.sin(a) * far,
          2 + 10 * roll(),
          Math.cos(a) * far,
          roll(),
          roll() * 0.8 + far * 0.0012,
          1.9 + 1.5 * roll(),
          0,
        ];
      }),
      LAMP,
      LAMP_SHAPE,
      uniforms,
    ),
    motes: points(
      many(900, (i) => [
        0,
        0,
        0,
        (i % 3) * 2.0944 + (roll() - 0.5) * 1.1,
        60 + 200 * roll() ** 1.3,
        roll() - 0.5,
        roll(),
      ]),
      MOTE,
      GLOW,
      uniforms,
    ),
    cars: points(
      many(170, (i) => [0, 0, 0, i >> 1, (i >> 1) % 2 ? 1 : -1, i % 2 ? 0.45 : -0.45, 0]),
      CAR,
      GLOW,
      uniforms,
    ),
    petals: points(
      many(1300, (i) => [roll(), roll(), roll(), roll(), i % 5 < 2 ? 1 : 0, 0, 0]),
      PETAL,
      PETAL_SHAPE,
      uniforms,
    ),
  };
  scene.add(...Object.values(parts));
  return parts;
}
