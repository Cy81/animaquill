// 上一场（sky）最后一刻的天和云，只在头一秒用：画法照 scenes/sky/air.js，去掉了它前面几段的雷暴、晚霞和太空。
import { MOON_GLSL } from "../../../code/moon.js";
import { SEEN } from "./glsl.js";

const COMMON = `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise; uniform float uOldNow;   // 它的第几秒
in vec2 vUv; out vec4 o;
${SEEN}
#define C(r,g,b) pow(vec3(r,g,b)/255., vec3(2.2))
#define EYE vec3(5.5 * (uOldNow - 1.5) + .35, 5.24, 6.8)
const float R = 4000., DIP = .0512, BOW = .0439;   // 星球多大；天边比水平低多少；镜头低了多少头
const vec3 MOON = vec3(.0466, .1700, -.9843);      // 月亮在哪个方向
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 rimColor(vec3 dir){ float m = max(dot(normalize(dir.xz), normalize(MOON.xz)), 0.); return mix(C(46.,30.,88.), C(86.,98.,170.), m * m * .55); }
/* 画面上这一点朝哪看：它的镜头正中在 728,660 */
vec3 farAt(vec2 px){ return normalize(vec3((px.x - 728.) / 1500., (660. - px.y) / 1500. - .003, -1.)); }
vec3 bowed(vec3 d){ return vec3(d.x, d.y * cos(BOW) + d.z * sin(BOW), d.z * cos(BOW) - d.y * sin(BOW)); }
`;

export const OLD_SKY = `${COMMON}${MOON_GLSL}
uniform sampler2D uMist; uniform float uOld;
vec3 starLayer(vec3 d, float n, float k){
  vec3 a = abs(d); vec2 g; float face;
  if (a.x > a.y && a.x > a.z) { g = d.yz / a.x; face = d.x > 0. ? 1. : 2.; } else if (a.y > a.z) { g = d.xz / a.y; face = d.y > 0. ? 3. : 4.; } else { g = d.xy / a.z; face = d.z > 0. ? 5. : 6.; }
  g *= n; vec2 i = floor(g), f = fract(g); float r = hash2(i + face * 31. + k * 17.); if (r < .45) return vec3(0.);
  vec2 q = vec2(hash2(i + 3.1 + face), hash2(i + 7.7 + face)) * .7 + .15; float px = length(f - q) / n * 1500.;
  float m = pow(hash2(i + 11.3 + face), 11.), size = .35 + 2.2 * m;
  vec3 c = mix(C(160.,190.,255.), C(255.,222.,190.), hash2(i + 5.));
  return c * smoothstep(size + 1.1, size - .3, px) * (.22 + 6. * m) * (.78 + .22 * sin(uOldNow * (3. + 5. * r) + r * 90.)); }
void main(){
  if (unseen(vUv)) { o = vec4(0., 0., 0., uOld); return; }
  vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.); vec3 far = farAt(px), dir = bowed(far);
  float el = asin(clamp(dir.y, -1., 1.)) + DIP;
  vec3 c = mix(C(25.,24.,74.), C(12.,17.,50.), smoothstep(.05, .75, el)); c = mix(c, rimColor(dir), exp(-max(el, 0.) / .17) * .95);
  vec3 pole = normalize(vec3(.62, .74, .26)); float b = dot(far, pole) + .02;
  float n1 = texture(uNoise, far * .42 + .2).b, n2 = texture(uNoise, far * 1.15 + .5).a, n3 = texture(uNoise, far * 2.7).a;
  float band = exp(-pow(b / (.16 + .1 * (n1 - .5)), 2.)), core = exp(-pow(b / .07, 2.)), dust = smoothstep(.42, .7, n2 * .65 + n3 * .35 + .12 * (1. - abs(b) * 9.));
  vec3 milk = mix(C(62.,84.,168.), mix(C(176.,160.,214.), C(236.,190.,170.), n1), core * .8) * (band * .2 + core * .42) * (.3 + 1.2 * n1) * (1. - .92 * dust * smoothstep(.0, .5, band)) * (.3 + 1.4 * n3);
  c += (milk * .8 + starLayer(far, 11., 0.) * 1.6 + starLayer(far, 30., 1.) + starLayer(far, 84., 2.) * (.4 + 1.8 * band)) * .8 * smoothstep(.0, .3, el);
  vec4 m = moon(px); c = mix(c, m.rgb, m.a) + moonHalo(px);
  vec2 e = .8 / vec2(textureSize(uMist, 0)); vec4 v = vec4(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) v += texture(uMist, vUv + vec2(x, y) * e) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  o = vec4(c * (1. - v.a) + v.rgb, uOld); }`;

export const OLD_CLOUDS = `${COMMON}
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float high(vec3 p){ float a = dot(p.xz, p.xz), r = p.y + R; return (a + p.y * p.y + 2. * p.y * R) / (sqrt(a + r * r) + R); }   // 离云顶的平均面多高
float topAt(vec2 q){ return (texture(uNoise, vec3(q * .011 + .13, .37 + uOldNow * .003)).b - .5) * 7. + 7. * smoothstep(.52, .8, texture(uNoise, vec3(q * .0065 + .7, .62)).b) * smoothstep(26., 80., length(q - EYE.xz)); }
/* 花纹最多加减 room：光看云顶的高度就知道结果的时候，后面的不用查；比 most 还浓也一样 */
float dens(float y, vec2 q, bool fine, float most){
  vec3 w = vec3(q.x + uOldNow * .5, y, q.y + uOldNow * .25); float d = (topAt(q) - y) * .55, room = fine ? 2.9 : 1.8;
  if (d + room < -4.6) return d + room; if (d - room > most) return most;
  d += (texture(uNoise, w * vec3(.045, .07, .045)).r - .5) * 3.6;
  if (fine) d += (texture(uNoise, w * .13 + .2).g - .5) * 1.5 + (texture(uNoise, w * .37 + .6).g - .5) * .6; return d; }
void main(){
  o = vec4(0.); if (unseen(vUv)) return; vec3 dir = bowed(farAt(vec2(vUv.x * 1080., (1. - vUv.y) * 1920.)));
  const float CAP = 10., GROUND = -9.; float B = dir.y * (EYE.y + R), D1 = B * B - (EYE.y - CAP) * (EYE.y + 2. * R + CAP), D2 = B * B - (EYE.y - GROUND) * (EYE.y + 2. * R + GROUND), b = 260.;
  if (B < 0. && D2 > 0.) b = min(b, -B - sqrt(D2));
  vec4 sum = vec4(0.); float t = grain(gl_FragCoord.xy) * .35, toward = pow(max(dot(dir, normalize(MOON * vec3(1., .25, 1.))), 0.), 7.); vec3 rim = rimColor(dir), s = normalize(MOON + vec3(0., .5, 0.)) * 1.7;
  for (int i = 0; i < 72; i++) {
    if (t > b || sum.a > .985) break;
    vec3 p = vec3(0., EYE.y, 0.) + dir * t; float y = high(p), dt = max(.42, t * .028); vec2 q = p.xz + EYE.xz; float d = dens(y, q, t < 90., 1e3);
    if (d > 0.) {
      float k = 1. - exp(-min(d, 2.2) * dt * 1.15), lit = clamp((d - dens(y + s.y, q + s.xz, false, d + 1.5)) * .3 + .42, 0., 1.);
      vec3 col = mix(C(36.,42.,98.) * .8, C(204.,220.,255.) * (.8 + 1.3 * toward), lit * lit) + C(86.,98.,176.) * .16 * smoothstep(-5., 3., y);
      col = mix(col, rim * .9, 1. - exp(-max(t - 12., 0.) * .0075)); sum += vec4(col, 1.) * k * (1. - sum.a); }
    t += dt * (d > -1.2 ? 1. : min(1. - d * .35, 2.6)); }
  o = sum; }`;
