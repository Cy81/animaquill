// 炸开以前那一段：黑，一束光，水一样黑亮的地，中间一个“人”。整幅一次画完。
// “人”先画在一张小图上（main.js 里的 paintHero）：红是身子，绿是眼睛，蓝是那两点；这里再给它颜色、光、倒影。
import { COMMON } from "./glsl.js";

export const DARK = `${COMMON}
in vec2 vUv; out vec4 o; uniform sampler2D uHero;
uniform vec4 uHeroAt;                      // “人”脚下在画面哪里、字多高（像素）、那张图的边长是字高的几倍
uniform float uBeam, uGold, uKindle, uPull, uFace; // 光束多亮；金色渗了多少；字里的火多旺；往里吸多少
uniform vec4 uDots[2];                     // 两点：中心 x、y（字高的倍数），落下去多久（秒，没落是负的），多亮
uniform vec4 uAi;                          // AI 绿点：在哪（x、y、z，字高的倍数），多亮
vec4 hero(vec2 p, float lod){ vec2 q = p / uHeroAt.w; q = vec2(q.x + .5, q.y + .12); if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) return vec4(0.); return textureLod(uHero, q, lod); }
vec3 molten(float h){ return vec3(1.,.10,.012) * smoothstep(0., .5, h) * .6 + vec3(1.,.36,.06) * smoothstep(.35, .9, h) * 1.2 + vec3(1.,.74,.32) * smoothstep(.8, 1.35, h) * 2.; }
// 身子的颜色：白的，被上面的光照着；金色从两点渗过来
vec3 skin(vec2 p, vec4 h, float base){
  float far = 9.; for (int i = 0; i < 2; i++) if (uDots[i].z >= 0.) far = min(far, length((p - uDots[i].xy) * vec2(1., .82)));
  float n = texture(uNoise, vec3(p * .9, .3)).b - .5, gold = smoothstep(.16, -.10, far + n * .22 - uGold * 1.35), front = exp(-pow((far + n * .22 - uGold * 1.35) * 16., 2.)) * step(.001, uGold) * step(uGold, .98);
  vec3 white = vec3(.86,.88,.96) * (.10 + uBeam * (.42 + .75 * smoothstep(.35, 1., p.y))) ; for (int i = 0; i < 2; i++) if (uDots[i].z >= 0.) { float d = length(p - uDots[i].xy); white += C(255.,170.,80.) * uDots[i].w * .30 / (.12 + d * d * 6.); }
  vec2 a = p - uAi.xy; white += C(200.,233.,140.) * uAi.w * .5 / (.25 + dot(a, a) * 5. + uAi.z * uAi.z * 3.);
  float vein = texture(uNoise, vec3(p * vec2(1.3, .8) - vec2(0., uT * .30), uT * .10)).b, lick = texture(uNoise, vec3(p * vec2(2.4, 1.3) - vec2(0., uT * .9), .4)).g;
  vec3 warm = molten(.72 + .50 * smoothstep(.3, .8, vein) + uKindle * (.30 + .75 * (lick - .35)) - .25 * (1. - uKindle) * smoothstep(.9, .0, p.y));
  float eye = h.g / max(h.r, .001); white = mix(white, vec3(.0005), smoothstep(.1, .9, eye)); warm = mix(warm, C(58.,14.,4.), eye);
  return mix(white, warm, gold) + vec3(1.,.8,.45) * front * 2.; }
void main(){
  vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), p = vec2(px.x - uHeroAt.x, uHeroAt.y - px.y) / uHeroAt.z; vec3 c = vec3(0.);
  float glow = 0., ripple = 0.; for (int i = 0; i < 2; i++) if (uDots[i].z >= 0.) glow += uDots[i].w; float lit_ = max(uGold, 0.);
  /* 光束：从上面一个小口子斜斜张开 */
  float w = .13 + .20 * (2.1 - p.y) * .5, edge = smoothstep(w, w * .45, abs(p.x)), smoke = texture(uNoise, vec3(p.x * .5, p.y * .35 + uT * .015, uT * .02)).r;
  if (p.y > 0.) c += C(196.,206.,255.) * uBeam * edge * (.05 + .10 * smoothstep(-.2, 2.2, p.y)) * (.55 + .9 * smoke);
  /* 地：黑的水面。近大远小，涟漪是一圈圈真的绕着那一点的 */
  const float EYE = .62; float below = max(EYE - p.y, 1e-3), z = 4.2 * EYE / below - 4.2, dist = z + 4.2; vec2 g = vec2(p.x * dist / 4.2, z);
  if (p.y < 0.) {
    vec2 bend = vec2(0.); float shine = 0.;
    for (int i = 0; i < 2; i++) { float u = uDots[i].z; if (u < 0.) continue; vec2 d = g - vec2(uDots[i].x, 0.); float r = length(d), reach = 2.6 * (1. - exp(-u * .95)) * (1. - uPull) + .02, k = r - reach; float a = exp(-k * k * 14.) * sin(k * 24.) * exp(-u * .42) * uDots[i].w; bend += d / max(r, .01) * a; shine += max(a, 0.) * exp(-r * .30); }
    float still = (texture(uNoise, vec3(g * .5, uT * .06)).b - .5) * .03; vec2 m = vec2(p.x + bend.x * .10 + still, -p.y * 1. + bend.y * .16);
    float fade = exp(p.y * 1.5) * .62; for (int i = -1; i <= 1; i++) { vec2 at = m + vec2(0., float(i) * .02); vec4 h = hero(at, 2.4); c += skin(at, h, 0.) * h.r * fade / 3.; c += molten(1.2) * h.b * fade * .5; }
    float pool = smoothstep(.72, .30, length(g * vec2(1., .62))); c += C(190.,200.,250.) * uBeam * pool * (.05 + .05 * smoke + shine * .8 + abs(bend.x) * .1);
    c += C(255.,176.,84.) * shine * .85 * (1. + lit_);
    float l = length(g); c += C(255.,120.,40.) * (glow * .035 + lit_ * .10 + uKindle * .16) / (.35 + l * l * .8);
    vec2 a = g - vec2(uAi.x, uAi.z); c += C(200.,233.,140.) * uAi.w * .10 / (.10 + dot(a, a) * 4.);
    c *= smoothstep(-1.1, -.1, p.y) * .85 + .15;
  }
  /* 金光照亮四周的空气；点落下去，空气里也荡开一圈很淡的 */
  c += C(255.,120.,46.) * (lit_ * .05 + uKindle * .10) * exp(-length(p - vec2(0., .5)) * 1.6) * (.6 + smoke * .8);
  for (int i = 0; i < 2; i++) { float u = uDots[i].z; if (u < 0.) continue; float r = length(p - uDots[i].xy), k = r - 1.9 * (1. - exp(-u * 1.7)) * (1. - uPull); c += C(255.,170.,80.) * exp(-k * k * 4000.) * .12 * exp(-u * 1.5); c += C(255.,150.,60.) * uDots[i].w * .007 / (.02 + r * r); }
  // 点落稳、亮了以后，炸出一圈火星，往下掉
  for (int i = 0; i < 2; i++) { float u = uDots[i].z - .16; if (u < 0. || u > 1.3) continue; for (int k = 0; k < 22; k++) { float n = float(k) + float(i) * 40., a = 6.2832 * (float(k) + hash1(n)) / 22., v = .35 + .75 * hash1(n + 7.);
    vec2 way = vec2(cos(a), sin(a)), at = uDots[i].xy + way * (.05 + v * (1. - exp(-u * 4.)) / 2.6) - vec2(0., .34 * u * u), go = normalize(way * exp(-u * 4.) * v - vec2(0., .26 * u)), d = p - at; float l = clamp(dot(d, go), -.07 * exp(-u * 5.), 0.); d -= go * l;
    c += C(255.,176.,84.) * exp(-dot(d, d) * 60000.) * 3.5 * smoothstep(1.3, .5, u + .5 * hash1(n + 3.)); } }
  /* AI 绿点转到身后时，先画它，再画“人” */
  vec2 a = p - uAi.xy; float r = length(a) / (1. - uAi.z * .22); vec3 ball = C(200.,233.,140.) * uAi.w * (smoothstep(.052, .044, r) * 1.4 + .0022 / (.0022 + r * r)); if (uAi.z > 0.) c += ball;
  /* “人” */
  vec4 h = hero(p, max(0., log2(1024. / (uHeroAt.z * uHeroAt.w)))); c = mix(c, skin(p, h, 1.), h.r);
  vec3 dot_ = molten(1.05 + .35 * smoothstep(.35, .75, texture(uNoise, vec3(p * 2. - vec2(0., uT * .3), .7)).b) + .4 * max(uDots[0].w, uDots[1].w) * exp(-max(min(uDots[0].z, uDots[1].z), 0.) * 3.)); c = mix(c, dot_, h.b);
  // 字里的火苗：从这一点往下找，找到笔画就是着的
  if (uKindle > 0.) { float heat = 0., jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); for (int i = 0; i < 18; i++) { float k = (float(i) + jit) / 18.; vec2 at = p - vec2(0., k * .30 * uKindle); float n = texture(uNoise, vec3(at * vec2(1.5, .8) - vec2(0., uT * 1.1), uT * .2)).b - .5; at.x += n * .16 * k; vec4 s = hero(at, 2. + 2. * k); heat = max(heat, max(s.r, s.b) * (1. - k * (1.25 - n * 3.))); }
    c += molten(heat * 1.05) * smoothstep(.1, .5, heat) * uKindle * .75 * (1. - max(h.r, h.b)); }
  if (uAi.z <= 0.) c += ball;
  o = vec4(c, h.g * uFace); }`; // 透明度里记着眼睛在哪：finish.js 最后才给它上色，四周再亮也不会把它染偏

/** 光束里的灰。最后往上飘，再全被吸进字里。 */
export const DUST_V = `${COMMON}
in vec3 position; in float aSeed; uniform vec4 uHeroAt; uniform float uBeam, uGold, uKindle, uPull, uRise, uPx; out vec4 vC;
void main(){ float s = aSeed; vec3 p = position; p.y += uT * (.012 + .02 * s) + uRise * (.25 + .5 * hash1(s + .4)); p.x += .03 * sin(uT * .5 + s * 40.); p.y = mod(p.y, 2.3) - .15;
  float k = clamp(uPull * 1.5 - .5 * hash1(s + .9), 0., 1.); k = k * k * k; vec2 mid = vec2(0., .5); vec2 q = p.xy - mid; float a = k * 1.4, c = cos(a), n = sin(a); q = mat2(c, n, -n, c) * q * (1. - k); vec2 at = q + mid;
  float w = .13 + .20 * (2.1 - at.y) * .5, in_ = smoothstep(w * 1.05, w * .4, abs(at.x)), near = exp(-dot(q, q) * 1.8), size = 1.5 + 4.5 * pow(hash1(s + .2), 4.);
  vec3 col = C(214.,222.,255.) * uBeam * in_ * .8 + C(255.,176.,90.) * (uGold * .35 + uKindle * 1.4) * near + C(255.,190.,100.) * k * (1. - k) * 7.;
  vec2 px = vec2(uHeroAt.x + at.x * uHeroAt.z * (1. + p.z * .3), uHeroAt.y - at.y * uHeroAt.z); gl_Position = vec4(px.x / 540. - 1., 1. - px.y / 960., 0., 1.); gl_PointSize = size * uPx * 2.2 * (1. + p.z) * (1. + k); vC = vec4(col * (.4 + .6 * hash1(s + .6)) * step(k, .999), 1.); }`;
export const DUST_F = `precision highp float; in vec4 vC; out vec4 o; void main(){ vec2 q = gl_PointCoord * 2. - 1.; o = vec4(vC.rgb * exp(-dot(q, q) * 4.) * smoothstep(1., .6, length(q)), 0.); }`;
