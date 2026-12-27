// 着色器的公用零件：颜色、噪声、舞台上的光、收尾。颜色全是线性的，最后在 FINISH 里换成屏幕的颜色。

/** 开场画一次的噪声图，能无缝重复：r 一大团一大团，g 细一点，b 更细。 */
export const NOISE = `precision highp float; in vec2 vUv; out vec4 o;
vec2 hash(vec2 p, float n){ p = mod(p, n); p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return fract(sin(p) * 43758.5453); }
float soft(vec2 p, float n){ p *= n; vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(a) dot(hash(i+a,n)*2.-1., f-a)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x), mix(G(vec2(0,1)),G(vec2(1,1)),u.x), u.y); }
float cell(vec2 p, float n){ p *= n; vec2 i = floor(p), f = fract(p); float d = 1.; for (int a=-1;a<2;a++) for (int b=-1;b<2;b++){ vec2 g = vec2(a,b), r = g + hash(i+g,n) - f; d = min(d, dot(r,r)); } return 1. - sqrt(d); }
void main(){ vec2 p = vUv; o = vec4(.5+.75*soft(p,4.)+.4*soft(p+.31,8.)+.2*soft(p+.17,16.), .5+.7*soft(p,12.)+.35*soft(p+.2,24.), .5+.7*soft(p,32.)+.35*soft(p+.6,64.), cell(p,5.)*.5+cell(p+.13,11.)*.29+cell(p+.41,23.)*.14+cell(p+.7,47.)*.07); }`;

export const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

/** 每一种材质都带着的：时刻、镜头在哪、三盏染色的灯、雾。 */
export const COMMON = `precision highp float;
uniform float uT, uBeat, uPower, uHazeK; uniform vec3 uEye, uWashA, uWashB, uKey, uHaze, uDusk; uniform sampler2D uNoise;
vec3 c3(int h){ return pow(vec3(float((h >> 16) & 255), float((h >> 8) & 255), float(h & 255)) / 255., vec3(2.2)); }
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
// 舞台的光：左上一盏、右上一盏（两种颜色），正上方一盏主灯，后面一圈余光
vec3 lamps(vec3 p, vec3 n){
  vec3 a = vec3(-3.2, 4.6, 1.6) - p, b = vec3(3.2, 4.6, 1.6) - p, k = vec3(0., 5.2, 2.2) - p;
  float da = dot(a, a), db = dot(b, b), dk = dot(k, k);
  vec3 c = uWashA * max(dot(n, a) / sqrt(da) * .8 + .2, 0.) * 9. / (3. + da) + uWashB * max(dot(n, b) / sqrt(db) * .8 + .2, 0.) * 9. / (3. + db);
  c += uKey * max(dot(n, k) / sqrt(dk), 0.) * 8. / (3. + dk);
  return c * uPower + uDusk * (.6 + .4 * n.y); }
vec3 fogged(vec3 c, vec3 p){ float d = distance(p, uEye); return mix(c, uHaze, 1. - exp(-d * uHazeK)); }
`;

/** 台子、塔、鼓这些硬东西。aGlow：0 普通，1 灯条（自己亮），2 鼓面和木头这种反光的。uNew 是刚落地那一下的绿光。 */
export const SOLID_V = `${COMMON}
in vec3 position, normal, color; in float aGlow; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN, vC; out float vG;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix) * normal; vC = color; vG = aGlow; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const SOLID_F = `${COMMON}
in vec3 vP, vN, vC; in float vG; out vec4 o; uniform float uNew, uStrip; uniform vec4 uSpot, uSpotB; uniform vec3 uStripC;
void main(){ vec3 n = normalize(vN), v = normalize(uEye - vP), c;
  if (vG > .5 && vG < 1.5) { float run = .55 + .45 * sin(vP.x * 5. + vP.y * 5. + vP.z * 3. - uT * 15.7); c = mix(uStripC, vC, .35) * (.05 + uStrip * (.5 + 1.6 * run)); }
  else { c = vC * lamps(vP, n);
    if (n.y > .7) { // 台面：亮的漆面，映着后面的灯
      vec2 q = vP.xz; float s = exp(-dot((q - uSpot.xy) / uSpot.z, (q - uSpot.xy) / uSpot.z) * 1.6) * uSpot.w; c += vC * uKey * s * 2.4 + uKey * s * .02;
      vec3 r = reflect(-v, n); float wall = smoothstep(2.4, .4, abs(vP.x + r.x / max(-r.z, .15) * (vP.z + 3.))) * step(r.z, 0.) * smoothstep(3.4, .2, vP.y + r.y / max(-r.z, .15) * (vP.z + 3.) - .4); float rough = .55 + .9 * (texture(uNoise, q * vec2(1.3, .5)).g - .5);
      c += (uWashA * .5 + uWashB * .5) * wall * rough * pow(1. - max(dot(n, v), 0.), 2.) * .7 * uPower; }
    float f = pow(1. - max(dot(n, v), 0.), 3.); c += mix(uWashA, uWashB, smoothstep(-1.4, 1.4, vP.x)) * f * .35 * uPower * (vG > 1.5 ? 2. : 1.);
    vec3 h = normalize(normalize(vec3(clamp(vP.x, -1., 1.) * 2., 4., 3.) - vP) + v); c += (vG > 1.5 ? 1.1 : .16) * pow(max(dot(n, h), 0.), 40.) * uKey * uPower; }
  c += vec3(.35,.9,.18) * uNew * (.35 + 1.1 * pow(1. - abs(dot(n, v)), 1.5));
  o = vec4(fogged(c, vP), 1.); }`;

/** 收尾：漫光、镜头光斑、颜色收进屏幕、暗角、颗粒。 */
export const DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 c = vec3(0.); float s = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 a = texture(uFrom, vUv + vec2(x, y) * uStep * 1.2).rgb;
    if (uFirst > .5) { a = min(a, vec3(14.)); float m = max(a.r, max(a.g, a.b)); a *= smoothstep(.95, 1.9, m); w /= 1. + m * .35; } c += a * w; s += w; }
  o = vec4(c / s, 1.); }`;
export const UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uSame; uniform vec2 uStep; uniform float uMix;
void main(){ vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  o = vec4(texture(uSame, vUv).rgb + c * uMix, 1.); }`;
export const FINISH = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uGlow, uNoise; uniform float uT, uBloom, uDark, uSoft; uniform vec4 uSunA, uSunB; uniform vec3 uSunCA, uSunCB; uniform vec2 uMid;
vec3 ghosts(vec2 p, vec4 sun, vec3 tint){ if (sun.w <= .001) return vec3(0.); vec2 d = uMid - sun.xy; vec3 c = vec3(0.);
  for (int i = 0; i < 6; i++) { float f = float(i), k = .45 + f * .33; vec2 at = sun.xy + d * k; float r = (26. + 34. * fract(f * .618 + .2) * (1. + f * .4)) * 1.5, q = length(p - at) / r;
    c += mix(tint, tint.gbr, fract(f * .37)) * (smoothstep(1., .92, q) * (.35 + .65 * q * q)) * .055; }
  return c * sun.w; }
void main(){ vec2 px = vec2(vUv.x, 1. - vUv.y) * vec2(1080., 1920.), q = vUv - .5; float edge = dot(q, q);
  vec2 off = q * edge * .006; vec3 c = vec3(texture(uFrom, vUv + off).r, texture(uFrom, vUv).g, texture(uFrom, vUv - off).b);
  c += texture(uGlow, vUv).rgb * uBloom; c += ghosts(px, uSunA, uSunCA) + ghosts(px, uSunB, uSunCB);
  c *= 1. + .3 * uSoft; // 开头接上一场：亮一点，四角没那么暗
  float m = max(c.r, max(c.g, c.b)); c = mix(c, c / max(m, .001) * (1. - .28 * exp(-(m - .72) * 1.4)), step(.72, m)); c = mix(c, vec3(1.), smoothstep(1.6, 7., m) * .8);
  c *= 1. - .42 * (1. - .6 * uSoft) * smoothstep(.12, .52, dot(q * vec2(1.1, .92), q * vec2(1.1, .92)) * 1.6); c *= 1. - uDark;
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + fract(uT * 7.) * 91.) * 43758.5453) - .5) * .022;
  o = vec4(c, 1.); }`;
