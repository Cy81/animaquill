// 天、云海、叠起来、漫光、收成屏幕的颜色。
import { COMMON, SEEN } from "./glsl.js";
import { MOON_GLSL } from "../../../code/moon.js";

export const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
/** 镜头的近和远，world.js 里的投影也用它。 */
export const NEAR = 0.3,
  FAR = 2400;
const RAY = `
uniform vec3 uRight, uUp, uAhead; uniform vec2 uLens, uShift; uniform sampler2D uDepth;   // uLens：半幅画面的宽、高除以焦距
vec3 rayAt(vec2 uv){ vec2 q = (uv * 2. - 1.) * uLens - uShift; return normalize(uAhead + uRight * q.x + uUp * q.y); }
float depthAt(vec2 uv, vec3 dir){ float z = texture(uDepth, uv).r; if (z >= .999999) return 1e5; return ${NEAR} * ${FAR}. / (${FAR}. - z * ${FAR - NEAR}) / max(dot(dir, uAhead), .05); }
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

/** 天：一颗颗星、银河、月亮。画在最远处。 */
export const SKY = `${COMMON}${SEEN}${RAY}${MOON_GLSL}
in vec2 vUv; out vec4 o;
void main(){
  if (unseen(vUv)) { o = vec4(0., 0., 0., 1.); return; }
  vec3 dir = rayAt(vUv), c = sky(dir); vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.);
  if (dir.y > -.02) {
    float el = asin(dir.y), az = atan(dir.x, -dir.z), band = el - .5 + az * .7; band = exp(-band * band * 11.);
    float dust = texture(uNoise, vec3(az * .5, el * .5, .3)).b, fine = texture(uNoise, vec3(az * 1.9, el * 1.9, .7)).a; vec3 sum = mix(C(80.,90.,190.), C(210.,130.,200.), dust) * band * smoothstep(.38, .75, dust * .8 + fine * .2) * .30;
    for (int k = 0; k < 3; k++) { float n = 30. + float(k) * 26.; vec2 g = vec2(az, el) * n, i = floor(g) + 200., f = fract(g);
      float r = hash2(i + float(k) * 17.); if (r < .60 - band * .35) continue;
      vec2 q = vec2(hash2(i + 3.1), hash2(i + 7.7)) * .7 + .15; float d = length(f - q) / n * 1500., m = pow(hash2(i + 11.3), 6.), size = .9 + 2. * m;
      sum += mix(C(170.,196.,255.), C(255.,224.,186.), hash2(i + 5.)) * smoothstep(size + 1., size - .5, d) * (.35 + 3.6 * m) * (.7 + .3 * sin(uFlow * 5. + r * 80.)); }
    c += sum * smoothstep(-.02, .16, dir.y) * (1. - .3 * uLit) * (1. - .35 * smoothstep(.1, .34, uMoonR));
  }
  vec4 m = moon(px); c = mix(c + moonHalo(px), m.rgb, m.a);
  o = vec4(c, 1.); }`;

/** 云海：视线一步一步走进噪声里，走到楼就停。uPart 云散开多少；uWisp 留几缕薄的在半空。 */
export const VOLUME = `${COMMON}${SEEN}${RAY}
in vec2 vUv; out vec4 o; uniform float uPart, uWisp;
const float LOW = 17., HIGH = 43.;
/* 花纹最多加减多少是知道的：比 least 还稀就不用细算了 */
float cloud(vec3 p, bool fine, float least){
  vec3 q = p + vec3(uFlow * 7., 0., uFlow * 1.2); float a = -99., w = -99., most = -99.;
  if (uPart < 1.) { float d = length(p.xz - vec2(0., 20.)), open = smoothstep(0., .30, uPart * 1.35 - d / 420.);
    a = 36. + (texture(uNoise, vec3(q.xz * .0075 + .13, .37)).b - .5) * 15. - 16. * open; a = (a - p.y) * .34; most = a + 4.1; }
  if (uWisp > 0.) { w = -abs(p.y - 24.) * .30 - (1. - uWisp) * 4.; most = max(most, w + 1.7); }
  if (most < least) return most;
  float big = texture(uNoise, q * vec3(.021, .040, .021)).r - .5, small = texture(uNoise, q * .062 + .2).g - .5, tiny = fine ? texture(uNoise, q * .17 + .6).g - .5 : 0.;
  return max(a + big * 5.2 + small * 2. + tiny * .8, w + (big - .02 + small * .4) * 2.4); }
void main(){
  o = vec4(0.); if (unseen(vUv) || (uPart >= 1. && uWisp <= 0.)) return;
  vec3 dir = rayAt(vUv); float far = min(depthAt(vUv, dir), 900.), t0 = (LOW - uEye.y) / dir.y, t1 = (HIGH - uEye.y) / dir.y;
  float a = max(min(t0, t1), .5), b = min(max(t0, t1), far); if (a >= b) return;
  vec4 sum = vec4(0.); float z = a + grain(gl_FragCoord.xy) * max(.5, a * .035);
  float ahead = pow(max(dot(dir, uMoonDir), 0.), 8.), big = smoothstep(.03, .34, uMoonR); vec3 h = haze(dir), s = normalize(uMoonDir + vec3(0., .25, 0.));
  for (int i = 0; i < 46; i++) {
    if (z > b || sum.a > .985) break;
    vec3 p = uEye + dir * z; float d = cloud(p, z < 160., -1.4), dz = max(.55, z * .036);
    if (d > 0.) {
      float up = max(cloud(p + vec3(0., 2.2, 0.), false, 0.), 0.), side = max(cloud(p + s * 3.6, false, 0.), 0.), open = exp(-up * .75), lit = exp(-side * .8);
      vec3 c = mix(C(60.,52.,140.), C(170.,150.,235.), open) * .055 * mix(1., .45, uWisp);                // 暗的一面，带粉的灰紫
      c += vec3(.52, .64, 1.) * uMoonPow * lit * (.010 + .95 * ahead * (.25 + .75 * big)) * open * mix(1., .22, uWisp);     // 月光从后面透过来，边是银的
      c += (C(255.,150.,90.) + C(255.,80.,160.)) * uLit * .07 * exp(-max(p.y - 25., 0.) * .22) + uFlash * .25;    // 城里的灯从底下照上来
      c = mix(c, h, 1. - exp(-max(z - 60., 0.) * .0042));
      float k = 1. - exp(-min(d * .9, 1.4) * dz * mix(.42, .12, uWisp)); k *= smoothstep(3., 12., z);
      sum += vec4(c, 1.) * k * (1. - sum.a);
    }
    z += dz * (d > -1.4 ? 1. : 1.8);
  }
  o = sum; }`;

export const COMPOSE = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uScene, uVolume; uniform float uOld;
void main(){ vec4 v = vec4(0.); vec2 e = .75 / vec2(textureSize(uVolume, 0)); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) v += texture(uVolume, vUv + vec2(x, y) * e) / 9.;
  v *= 1. - uOld;
  o = vec4(min(texture(uScene, vUv).rgb * (1. - v.a) + v.rgb, vec3(40.)), 1.); }`;
export const DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFromMap; uniform vec2 uStep; uniform float uFirst, uOld;
void main(){ vec3 c = vec3(0.); float s = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 a = texture(uFromMap, vUv + vec2(x, y) * uStep * 1.2).rgb; if (uFirst > .5) { a = max(a - .8 * (1. - uOld), 0.); w /= 1. + max(a.r, max(a.g, a.b)) * .5; } c += a * w; s += w; }
  o = vec4(c / s, 1.); }`;
export const UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFromMap, uSame; uniform vec2 uStep; uniform float uMix, uOld;
void main(){ vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uFromMap, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  vec3 same = texture(uSame, vUv).rgb; o = vec4(mix(same + c * uMix, mix(same, c, .62), uOld), 1.); }`;
export const FINISH = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFromMap, uGlow; uniform float uScrim, uOld;   // uOld：还有多少是上一场的收法
vec3 tone(vec3 c){ c *= .92; return pow(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
void main(){
  vec3 c = texture(uFromMap, vUv).rgb, glow = texture(uGlow, vUv).rgb; c = tone(mix(c + glow * .15, mix(c, glow, .16) * 1.03, uOld));
  float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, mix(1.12, 1., uOld)); c += vec3(-.006, -.002, .016) * (1. - l) * (1. - uOld);             // 暗处偏一点蓝
  vec2 v = vUv - .5, w = vec2(v.x, ((1. - vUv.y) * 1920. - 620.) / 1020.); c *= 1. - .42 * mix(smoothstep(.34, .82, length(v * vec2(1., .95))), smoothstep(.36, .8, length(w)), uOld);
  c *= mix(vec3(1.), vec3(.20, .24, .52), uScrim * smoothstep(.68, .90, vUv.y) * smoothstep(.70, .46, vUv.x));                                                                      // 有大字的时候，上边压暗一点
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .018;
  o = vec4(c, 1.); }`;
