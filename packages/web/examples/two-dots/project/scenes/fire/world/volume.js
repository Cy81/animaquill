// 有厚度的东西：“火”字的火和云海。视线一步一步走进噪声里，走到实的东西就停；画半幅大小，叠的时候再放大。
import { COMMON, GLYPH, RAY } from "./glsl.js";

export const VOLUME = `${COMMON}${GLYPH}${RAY}
in vec2 vUv; out vec4 o; uniform float uCloud, uTop, uSurge, uFace; uniform mat4 uHand;   // uFace：眼睛还在不在；uHand：“火”被人在预览里拖到了哪（不动就是单位矩阵）
/* ---------- 火：以字的笔画为芯，芯是熔金，外面一层火舌顺着 glyph.js 算好的“往上够得到多少”往上卷 ---------- */
// q 是字的坐标。body 是不是在笔画里，heat 多热，给回有多浓
float flame(vec3 q, out float body, out float heat){
  float t = uU;
  vec3 slow = texture(uNoise, vec3(q.x * .62, q.y * .40 - t * .30, q.z * .62 + t * .05)).bar - .5, quick = texture(uNoise, vec3(q.x * 1.9, q.y * 1.15 - t * .85, q.z * 1.9 + .3)).bga - .5;
  float near = textureLod(uGlyph, onGlyph(q.xy), 0.).g, loose = mix(.20, .012, smoothstep(.55, 1., near));                // 离笔画越远，被热气扯得越厉害
  vec2 at = q.xy + (slow.xy * 1.1 + quick.xy * .5) * loose; vec4 g = textureLod(uGlyph, onGlyph(at), 0.);
  float lick = texture(uNoise, vec3(at.x * 1.7, at.y * .42 - t * .52, q.z + .35)).a - .5, up = .03 + .16 * max(lick + .12, 0.);
  float signed_ = max((g.r - .5) * .2, (textureLod(uGlyph, onGlyph(at - vec2(0., up)), 0.).r - .5) * .2 - .012);          // 笔画的上头也往上蹿，不是平的
  body = smoothstep(-.003, .010, signed_) * smoothstep(.085, .060, abs(q.z));
  float thick = .055 + .10 * (1. - g.g), side = q.z / thick, tongue = g.g * (1.10 + .35 * uSurge) - .16 - side * side * .22 + slow.z * .55 + quick.y * .60 * (1.15 - g.g);
  tongue += lick * 1.3 * smoothstep(1., .45, g.g); tongue *= smoothstep(-.06, .02, q.y); heat = tongue * .70 + quick.z * .2;                     // 火舌是深橙红，衬出当中的字
  if (body > .01) {                                                                    // 笔画里：当中最亮，往边上转成橙，一丝丝往上流
    vec2 w = q.xy + slow.xy * .10; float flow = texture(uNoise, vec3(w.x * 1.5, w.y * .34 - t * .34, .2 + q.z)).a, fine = texture(uNoise, vec3(w.x * 2.6, w.y * .62 - t * .62, .7 + t * .05)).b;
    heat = mix(heat, mix(.72, 1.50, smoothstep(.0, .055, signed_)) + (flow - .5) * 1.3 + (fine - .5) * .9, body); }
  return max(body * 4., tongue * 1.05); }
// 它变成了“火”，眼睛还在：两道弯弯的“^^”，和 act.js 里最后那一刻在同一个地方
float face(vec2 q){ vec2 p = vec2(abs(q.x + .002) - .040, q.y - .884); float y = .024 - 26. * p.x * p.x, far = abs(p.y - y) / sqrt(1. + 2704. * p.x * p.x);
  return smoothstep(.0135, .0085, far) * smoothstep(.037, .032, abs(p.x)); }
vec3 burn(float h){ h = clamp(h, 0., 1.7);
  return vec3(1.,.035,.012) * smoothstep(0., .30, h) * .34 + vec3(1.,.13,.010) * smoothstep(.2, .70, h) * .62 + vec3(1.,.40,.05) * smoothstep(.65, 1.15, h) * 1.05 + vec3(1.,.80,.40) * smoothstep(1.1, 1.65, h) * 1.7; }
vec4 fire(vec3 dir, float far, float jitter, out float depth){
  depth = 1e6; if (uFire <= 0.) return vec4(0.);
  vec3 e = turned(uEye) / uSize, d = turned(dir), lo = vec3(-.72, -.03, -.17), hi = vec3(.72, 1.72, .17), a3 = (lo - e) / d, b3 = (hi - e) / d, n3 = min(a3, b3), f3 = max(a3, b3);
  float a = max(max(n3.x, max(n3.y, n3.z)), .02), b = min(min(f3.x, min(f3.y, f3.z)), far / uSize); if (a >= b) return vec4(0.);
  vec4 sum = vec4(0.); const int N = 26; float dz = (b - a) / float(N), z = a + dz * jitter; depth = a * uSize;
  for (int i = 0; i < N; i++) { if (sum.a > .985) break; vec3 q = e + d * z; float body, heat, k = flame(q, body, heat);
    if (k > 0.) { float w = 1. - exp(-k * dz * mix(13., 60., body)); sum += vec4(mix(burn(heat) * mix(1., 1.2, body), C(58.,14.,4.), uFace * face(q.xy)), 1.) * w * (1. - sum.a); }
    z += dz; }
  return sum * min(uFire, 1.4); }
/* ---------- 云海 ---------- */
float cloudTop(vec2 q){
  float l = length(q), h = uTop + (texture(uNoise, vec3(q * .0034 + .13, .37 + uT * .004)).b - .5) * 26.;
  h -= 40. * (1. - smoothstep(0., 1., clamp(uCloud * 2.2 - 1.2 * (1. - smoothstep(30., 260., l)), 0., 1.)));                 // 从天边涌过来
  float hole = uSize * .86; h -= 34. * smoothstep(hole + 26., hole - 8., l) - 5. * exp(-pow((l - hole - 30.) / 14., 2.));      // “火”把四周的云烫开一个洞，洞边堆起来
  vec2 f = normalize(uEye.xz + 1e-4); float ahead = dot(q, f), side = abs(q.x * f.y - q.y * f.x);                       // 朝镜头这边让出一条水道，看得见脚下和倒影
  return mix(h, min(h, ahead * .20 - 9.), smoothstep(uSize * 1.05, uSize * .55, side + ahead * .06) * smoothstep(0., 20., ahead) * smoothstep(190., 120., ahead)); }
float cloud(vec3 p, float t, bool fine){
  vec3 q = p + vec3(uT * 2.2, 0., uT * 1.2); float a = .30 * exp(-length(p.xz) * .006), c = cos(a), s = sin(a); q.xz = mat2(c, -s, s, c) * q.xz;
  float d = (t - p.y) * .16 + (texture(uNoise, q * vec3(.0125, .02, .0125)).r - .5) * 3.8; if (fine) d += (texture(uNoise, q * .038 + .2).g - .5) * 1.7 + (texture(uNoise, q * .11 + .6).g - .5) * .6; return d; }
vec4 clouds(vec3 dir, float far, float jitter, vec4 blaze, float at){
  if (uCloud <= 0.) return blaze;
  float hi = uTop + 15., lo = 5., a, b; if (abs(dir.y) < 1e-4) dir.y = 1e-4; a = (hi - uEye.y) / dir.y; b = (lo - uEye.y) / dir.y; if (a > b) { float k = a; a = b; b = k; } a = max(a, .5); b = min(min(b, far), 900.); if (a >= b) return blaze;
  vec4 sum = vec4(0.); bool put = false; float z = a + jitter * max(1.2, a * .03); vec3 h = haze(dir), m = normalize(vec3(sin(uMoon.x), .55, -cos(uMoon.x)));
  for (int i = 0; i < 32; i++) {
    if (z > b || sum.a > .98) break; if (!put && z > at) { sum += blaze * (1. - sum.a); put = true; }
    vec3 p = uEye + dir * z; float t = cloudTop(p.xz), d = cloud(p, t, true), dz = max(1.6, z * .040);
    if (d > 0.) {
      float up = max(cloud(p + m * 6., t, false), 0.), open = exp(-up * .75); vec3 c = C(150.,152.,236.) * uMoon.w * uSky * (.006 + .42 * open * open * open) + C(34.,32.,104.) * .14 * uSky;
      vec3 L = uFireAt - p; float g = length(L), warm = max(cloud(p + L / g * 7., t, false), 0.); c += mix(C(255.,112.,48.), C(255.,184.,96.), uCalm) * uFire * (.25 + .75 * exp(-warm * .8)) * 2.6 / (1. + pow(g / (uSize * mix(.62, .40, uCalm)), 2.6 + 1.6 * uCalm));
      c = mix(c, h, 1. - exp(-max(z - 60., 0.) * .0026)); float k = (1. - exp(-min(d * 1.2, 1.2) * dz * .32)) * smoothstep(1., 9., z) * clamp(uCloud * 3., 0., 1.);
      sum += vec4(c, 1.) * k * (1. - sum.a); }
    z += dz * (d > -1.2 ? 1. : 1.7); }
  if (!put) sum += blaze * (1. - sum.a);
  return sum; }
void main(){
  vec3 dir = rayAt(vUv); float far = depthAt(vUv, dir), j = grain(gl_FragCoord.xy), at; vec2 uv = vUv; if (uHand != mat4(1.)) uv = (uHand * vec4(vUv * 2. - 1., 0., 1.)).xy * .5 + .5; vec4 f = fire(rayAt(uv), far, j, at); o = clouds(dir, far, j, f, at); }`;
