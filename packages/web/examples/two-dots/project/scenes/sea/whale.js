// 鲸：大得画面只装得下它的一只眼睛。头朝 -x，鼻尖在 x = 0，眼睛画在皮上（着色器里），会看人、会慢慢眨。
import * as THREE from "three";
import { material } from "./life.js";

const LONG = 58,
  WIDE = 8.6;
/** 眼睛在身上的哪里（从鼻尖往后、从中线往上）。 */
export const EYE = [10.2, 0.4];

export function createWhale(uniforms) {
  const RINGS = 120,
    AROUND = 72,
    at = [],
    index = [];
  const wide = (u) =>
    WIDE *
    Math.pow(Math.sin(Math.min(1, u * 2.3 + 0.055) * Math.PI * 0.5), 0.72) *
    (u < 0.42 ? 1 : Math.pow(Math.cos(((u - 0.42) / 0.58) * Math.PI * 0.49), 0.8) + 0.02);
  for (let i = 0; i <= RINGS; i++) {
    const u = (i / RINGS) ** 1.3,
      r = wide(u);
    for (let j = 0; j <= AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      at.push(
        u * LONG,
        Math.sin(a) * r * (Math.sin(a) < 0 ? 0.92 : 0.8) + 6 * Math.max(0, u - 0.6) ** 2,
        Math.cos(a) * r * 0.86,
      );
      if (i < RINGS && j < AROUND) {
        const n = i * (AROUND + 1) + j;
        index.push(n, n + 1, n + AROUND + 1, n + 1, n + AROUND + 2, n + AROUND + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  Object.assign(uniforms, {
    uWhale: { value: new THREE.Vector3() },
    uLid: { value: 0 },
    uStare: { value: new THREE.Vector2() },
  });
  const body = new THREE.Mesh(
    g,
    material(
      uniforms,
      `uniform vec3 uWhale; in vec3 normal; out vec3 vN, vP, vL; void main(){ vL = position; vN = normal; vP = position + uWhale; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      `uniform float uLid; uniform vec2 uStare; in vec3 vN, vP, vL; out vec4 o;
    float mouth(float x){ return -1.5 - 1.1 * smoothstep(3., 10., x) + .9 * smoothstep(9., 14., x); }
    void main(){ vec3 n = normalize(vN); vec2 e = (vL.xy - vec2(${EYE[0]}, ${EYE[1]})) / 1.45 * step(0., vL.z) + (1. - step(0., vL.z)) * 99.;
      float big = n3(vL * .045), fine = textureLod(uNoise, vL * .32, 0.).a, belly = smoothstep(-1.6, -3.6, vL.y + big * 1.6);
      vec3 c = mix(C(30.,58.,92.), C(66.,104.,138.), smoothstep(.35, .72, big * .75 + fine * .3)); c = mix(c, C(104.,140.,156.), belly);
      // 肚子上一道道的褶
      float fold = sin(vL.y * 11. + sin(vL.x * .16) * 1.6), under = smoothstep(-2.2, -3., vL.y) * smoothstep(33., 22., vL.x); n = normalize(n + vec3(0., cos(vL.y * 11. + sin(vL.x * .16) * 1.6) * .5 * under, 0.)); c *= 1. - .55 * under * smoothstep(-.2, -.95, fold);
      // 嘴缝
      float m = vL.y - mouth(vL.x), lip = smoothstep(14.5, 12.5, vL.x) * smoothstep(-.3, 0., vL.z); c *= 1. - .8 * smoothstep(.13, .02, abs(m)) * lip; c += C(120.,170.,190.) * .5 * smoothstep(.0, .25, m) * smoothstep(.6, .25, m) * lip;
      // 藤壶和白斑
      vec3 w = vec3(vL.xy * .11, .37); float barn = smoothstep(.72, .8, textureLod(uNoise, w * 1.4, 0.).g) * smoothstep(.55, .68, n3(vL * .06 + .3)); c = mix(c, C(214.,220.,206.), barn * .8);
      // 眼睛周围一圈圈的皱
      float r = length(e * vec2(.78, 1.15)); float ring = sin(r * 9. - fine * 2.); n = normalize(n + vec3(normalize(e + 1e-4) * cos(r * 9. - fine * 2.) * .42 * smoothstep(3., 1.2, r), 0.)); c *= 1. - .34 * smoothstep(3., 1.1, r) * smoothstep(.2, -.8, ring); c = mix(c, C(18.,34.,58.), .55 * smoothstep(2.1, 1.05, r));
      vec3 lit = c * seaLight(n) * 2.5;
      // 眼睛本身：上下两片眼皮夹出一只杏仁
      float top = .8 * (1. - e.x * e.x / 1.5) * (1. - uLid * 1.72), low = -.62 * (1. - e.x * e.x / 1.5), in_ = smoothstep(.0, .05, top - e.y) * smoothstep(.0, .05, e.y - low);
      if (abs(e.x) < 1.25 && in_ > 0.) { vec2 q = e - uStare * vec2(.36, .2); float d = length(q), a = atan(q.y, q.x); float fib = texture(uNoise, vec3(a * 1.1, d * .3, .6)).a;
        vec3 ball = mix(C(228.,236.,226.) * .75, C(120.,150.,160.) * .4, smoothstep(.5, 1.2, length(e))); vec3 iris = mix(C(255.,190.,84.) * 1.5, C(120.,60.,24.), smoothstep(.22, .56, d)) * (.65 + .8 * fib);
        ball = mix(ball, iris, smoothstep(.6, .56, d)); ball = mix(ball, vec3(.004,.008,.012), smoothstep(.31, .27, d)); ball *= .35 + .65 * smoothstep(0., .42, top - e.y);
        ball += vec3(2.6) * smoothstep(.13, .09, length(q - vec2(-.2, .24))) + C(140.,230.,225.) * .9 * smoothstep(.1, .05, length(q - vec2(.2, -.2))) + C(120.,220.,220.) * .22 * smoothstep(.35, .6, d) * smoothstep(.62, .56, d);
        lit = mix(lit, ball, in_); }
      else lit += C(130.,190.,205.) * .35 * smoothstep(.16, .0, abs(e.y - top)) * smoothstep(1.2, .9, abs(e.x));
      o = vec4(lit, 1.); }`,
      { side: THREE.DoubleSide },
    ),
  );
  body.frustumCulled = false;
  return body;
}
