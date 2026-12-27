// 拼字用的着色器。颜色都按屏幕上的颜色算，不另外换算；亮过 1 的地方会漫出光来。
/** 一块界面：一个薄薄的盒子，正面贴图，圆角；侧面是亮边。 */
export const TILE_V = `
in vec3 position, normal; in mat4 instanceMatrix; in vec4 aCut; in vec2 aSize, aLive; in vec3 aGlow;
uniform mat4 projectionMatrix, viewMatrix, uMove; uniform float uT;
out vec2 vUv, vAt; out vec3 vNormal, vWorld; flat out vec4 vCut; flat out vec2 vSize; flat out vec3 vGlow; flat out float vFront;
void main(){
  vUv = position.xy + .5; vAt = position.xy * aSize; vCut = aCut; vSize = aSize; vGlow = aGlow; vFront = step(.5, abs(normal.z)); if (normal.z < -.5) vUv.x = 1. - vUv.x;
  vec4 w = instanceMatrix * vec4(position, 1.); vWorld = w.xyz; vNormal = normalize(mat3(instanceMatrix) * (normal / max(vec3(aSize, 5.), 1.)));
  // 会动的块：aLive 是从第几格开始、错开几格，一秒放 12 格
  if (aLive.x >= 0.) { float n = aLive.x + mod(floor(uT * 12.) + aLive.y, 8.), page = floor(n / 55.); n -= page * 55.; vec2 at = vec2((3. + page) * 1080. + mod(n, 5.) * 216., floor(n / 5.) * 162.); vCut = (aCut + at.xyxy) / vec4(5400., 1920., 5400., 1920.); }
  else if (aLive.y > 0.) vCut.yw += sin(uT * 5. + aLive.y) * 9. / 1920.;
  gl_Position = uMove * projectionMatrix * viewMatrix * w; }`;
export const TILE_F = `precision highp float;
in vec2 vUv, vAt; in vec3 vNormal, vWorld; flat in vec4 vCut; flat in vec2 vSize; flat in vec3 vGlow; flat in float vFront; out vec4 o;
uniform sampler2D uAtlas; uniform vec3 uEye; uniform float uLit, uT; uniform vec2 uFrom;
void main(){
  vec2 q = abs(vAt) - vSize * .5 + 5.; float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 5.;
  vec3 n = normalize(vNormal), eye = normalize(uEye - vWorld), sun = normalize(vec3(-.45, .75, .6));
  float key = max(dot(n, sun), 0.), shine = pow(max(dot(n, normalize(sun + eye)), 0.), 40.);
  // 亮光从最后一块那里往外跑一圈；跑过的地方就一直亮着
  float run = uLit * 1500. - distance(vWorld.xy, uFrom), lit = smoothstep(0., 160., run), wave = lit * exp(-max(run, 0.) / 260.);
  vec3 c;
  if (vFront > .5) {
    float soft = fwidth(edge); if (edge > soft) discard;
    vec3 t = texture(uAtlas, vec2(mix(vCut.x, vCut.z, vUv.x), mix(vCut.w, vCut.y, vUv.y))).rgb;
    float rim = smoothstep(-3.4 - soft, -2.2, edge);
    float seed = fract(sin(dot(vCut.xy + vSize, vec2(127.1, 311.7))) * 4375.85), beat = uT / .4 + seed, pulse = exp(-fract(beat) * 4.) * step(.62, fract(sin(floor(beat) * 12.9 + seed * 78.2) * 4375.5)); // 每一拍有几块闪一下
    vec3 edge = vGlow.z > 1.5 ? vec3(1., .42, .27) : vGlow.z > .5 ? vec3(.78, .91, .55) : vec3(.60, .70, .92);
    c = t * (.62 + .75 * key) + shine * .5;
    c = mix(c, t * (1.18 + .7 * pulse + .9 * exp(-max(run, 0.) / 420.)) + vec3(.045, .055, .085), lit);
    c += edge * rim * (.3 + (.4 + .7 * step(.5, vGlow.z) + .7 * pulse) * lit) + vec3(.78, .91, .55) * (rim * 2. * vGlow.x + vGlow.x * .28 + wave * .55);
  } else c = mix(vec3(.30, .33, .46), vec3(.60, .70, .92), lit * .5) * (.5 + .9 * key) + vec3(.78, .91, .55) * (vGlow.x + wave * .5);
  o = vec4(c * vGlow.y, 1.); }`;

/** 天：中间一团亮，往外从青到蓝到紫，几道宽宽的光慢慢转。 */
const BACK = `
uniform float uT, uGlowUp; uniform vec2 uHeart;
vec3 back(vec2 p){
  vec2 d = p - uHeart; float r = length(d) / 1000., a = atan(d.y, d.x);
  vec3 c = mix(vec3(.80, 1., .93), vec3(.10, .62, .95), smoothstep(.0, .42, r)); c = mix(c, vec3(.16, .20, .86), smoothstep(.28, .78, r)); c = mix(c, vec3(.13, .06, .42), smoothstep(.62, 1.35, r));
  float beam = .5 + .5 * sin(a * 9. + uT * .7) * sin(a * 5. - uT * .45); c *= .84 + .3 * beam * smoothstep(.12, .6, r);
  return c * uGlowUp; }`;
export const RAYS = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTiles; ${BACK}
void main(){ vec2 p = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), to = (uHeart - p) / 30.; vec3 c = vec3(0.); float w = 1.;
  p += to * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
  for (int i = 0; i < 30; i++) { vec2 u = vec2(p.x / 1080., 1. - p.y / 1920.); float open = 1. - texture(uTiles, u).a, near = exp(-pow(length(p - uHeart) / 330., 2.)); c += vec3(.55, 1., .85) * open * near * w; w *= .965; p += to; }
  o = vec4(c / 30., 1.); }`;
export const BRIGHT = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTiles;
void main(){ vec3 c = vec3(0.); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) c += max(texture(uTiles, vUv + (vec2(x, y) - .5) * vec2(2. / 1080., 2. / 1920.)).rgb - .72, 0.); o = vec4(c / 4., 1.); }`;
export const BLUR = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uStep;
void main(){ vec3 c = vec3(0.); float s = 0.; for (int i = -8; i <= 8; i++) { float w = exp(-float(i * i) / 26.); c += texture(uFrom, vUv + uStep * float(i)).rgb * w; s += w; } o = vec4(c / s, 1.); }`;
export const FINISH = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTiles, uRays, uBloom; uniform float uFlash, uRing; uniform vec2 uHit; ${BACK}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), d = p - uHit; float r = length(d), k = (r - uRing * 1900.) / (50. + 200. * uRing), ring = uRing > 0. ? exp(-k * k) * max(0., 1. - uRing) : 0.;
  vec2 u = vUv - vec2(d.x / 1080., -d.y / 1920.) / max(r, 1.) * ring * 34.;
  vec4 t = texture(uTiles, u); vec3 c = mix(back(p), t.rgb, t.a);
  c += texture(uRays, u).rgb * 1.15 * uGlowUp + texture(uBloom, u).rgb * .75 + vec3(.78, .91, .55) * ring * .35 + uFlash;
  float v = length((vUv - .5) * vec2(1., 1.1)); c *= 1. - .5 * smoothstep(.36, .82, v);
  c = c / (1. + max(max(c.r, max(c.g, c.b)) - 1., 0.) * .8);
  o = vec4(c + (hash(p + fract(uT) * 97.) - .5) * .035, 1.); }`;
export const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const DUST_V = `in vec3 position; in float aBig; uniform mat4 projectionMatrix, viewMatrix; uniform float uT; out float vA;
void main(){ vec3 p = position; p.y += mod(uT * 60. * aBig + position.x, 400.); p.x += sin(uT + position.z) * 40.; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(aBig * 9000. / -v.z, 1., 26.); vA = smoothstep(-60., -400., v.z); }`;
export const DUST_F = `precision highp float; in float vA; out vec4 o; void main(){ float a = smoothstep(.5, .1, length(gl_PointCoord - .5)) * .75 * vA; if (a < .01) discard; o = vec4(vec3(.85, 1., .95), a); }`;
