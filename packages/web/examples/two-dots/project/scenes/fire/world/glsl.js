// 世界里几样东西共用的着色器零件：噪声、夜空、月亮、打光、雾。颜色都是线性的，最后在 finish.js 里收成屏幕的颜色。
// 单位：1 大约是 10 米。原点是“火”字的脚下，y 往上，海面是 0，镜头从 +z 那边看过来。
/** 会无缝重复的三维噪声，开场时画一次。r 大团的云，g 小团的云，b 平滑的起伏，a 细的起伏。 */
export const NOISE = `
precision highp float;
uniform float z; out vec4 o;
vec3 hash(vec3 p, float n){ p = mod(p, n); p = vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6))); return fract(sin(p) * 43758.5453); }
float worley(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p); float d = 1.;
  for (int a=-1;a<2;a++) for (int b=-1;b<2;b++) for (int c=-1;c<2;c++){ vec3 g = vec3(a,b,c), r = g + hash(i+g, n) - f; d = min(d, dot(r,r)); }
  return 1. - sqrt(d); }
float soft(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(a) dot(hash(i+a,n)*2.-1., f-a)
  return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z); }
void main(){ vec3 p = vec3(gl_FragCoord.xy / 96., z);
  float big = worley(p,4.)*.6 + worley(p,8.)*.28 + worley(p,16.)*.12;
  float small = worley(p,8.)*.55 + worley(p,16.)*.3 + worley(p,24.)*.15;
  float a = .5 + .6*soft(p,3.) + .3*soft(p,6.) + .15*soft(p,12.);
  float b = .5 + .55*soft(p+.37,8.) + .3*soft(p+.37,16.) + .15*soft(p+.37,24.);
  o = vec4(big, small, a, b); }`;

export const COMMON = `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uEye, uFireAt;   // 镜头；火的中心
uniform vec4 uMoon;           // 月亮的方位、高低、半径（弧度），有多亮
uniform float uCalm;          // “它画”到“你点”：夜静下来，深蓝紫；火的光只照到近处，偏金
uniform float uT, uU, uSky, uFire, uWave, uSize, uYaw, uPump;  // 时刻；炸了多久；夜空亮出来多少；火多旺；冲击波跑到多远；字多高；字转了多少；跟着鼓点亮一下
#define C(r,g,b) vec3(pow(vec3(r,g,b)/255., vec3(2.2)))
float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
// 冲击波扫到了没有：0 没到，1 过去了；crest 是正扫过的那一下
float waved(vec3 p){ return smoothstep(uWave, uWave - 7., length(p.xz)); }
float crest(vec3 p){ float k = uWave - length(p.xz); return step(0., k) * exp(-k * .09) * exp(-uU * .9); }
float bearing(vec3 d){ return atan(d.x, -d.z); }
float turn(float a){ return mod(a + 3.14159, 6.28318) - 3.14159; }
// 天和海相接的那一圈是什么颜色，也是雾的颜色：蓝紫的，只有火那一边贴着海有一点暖
vec3 haze(vec3 dir){
  float a = turn(bearing(dir) - uMoon.x), near = exp(-a * a * 1.6);
  vec3 c = mix(C(20.,18.,58.), C(46.,38.,112.), near * .85) * uSky;
  vec3 f = normalize(vec3(-uEye.x, 0., -uEye.z) + 1e-4); float w = pow(max(dot(normalize(vec3(dir.x, 0., dir.z) + 1e-5), f), 0.), 26.);
  return c + C(255.,112.,52.) * uFire * .075 * (1. - .92 * uCalm) * w; }
vec3 sky(vec3 dir){
  float e = max(dir.y, 0.); vec3 c = haze(dir);
  c = mix(c, C(18.,18.,66.) * uSky, smoothstep(.0, .24, e));
  c = mix(c, C(8.,11.,34.) * uSky, smoothstep(.16, .60, e));
  return c; }
/** 打光：到处一点蓝紫，月亮从背后勾一道冷边，火从当中照过来。 */
vec3 lit(vec3 alb, vec3 n, vec3 p){
  vec3 v = normalize(uEye - p), L = uFireAt - p; float d = length(L); L /= d;
  vec3 c = C(64.,66.,150.) * .16 * uSky * (.65 + .35 * n.y);
  c += C(170.,180.,255.) * pow(1. - abs(dot(n, v)), 3.) * .55 * uMoon.w * uSky;
  c += mix(C(255.,138.,62.), C(255.,190.,104.), uCalm) * uFire * waved(p) * (max(dot(n, L), 0.) * .85 + .15) * 7. / (1. + pow(d / (uSize * mix(.75, .40, uCalm)), 2. + 2. * uCalm));
  return alb * c; }
vec3 fogged(vec3 c, vec3 p){
  vec3 d = p - uEye; float far = length(d); vec3 dir = d / far;
  float k = 1. - exp(-max(far - 20., 0.) * .0021); k = max(k, .55 * (1. - exp(-max(far - 60., 0.) * .009)) * exp(-max(p.y, 0.) * .05));
  return mix(c, haze(dir), clamp(k, 0., 1.)) * waved(p) + C(255.,190.,110.) * crest(p) * .10; }
`;
/** 从画面上的一点往世界里看出去；depthAt 是那里的东西有多远。 */
export const RAY = `
uniform mat4 uInvProj, uCam; uniform sampler2D uDepth; uniform vec2 uClip;
vec3 rayAt(vec2 uv){ vec4 v = uInvProj * vec4(uv * 2. - 1., 0., 1.); return normalize(mat3(uCam) * (v.xyz / v.w)); }
float zOf(float d){ return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }
float depthAt(vec2 uv, vec3 dir){ float z = texture(uDepth, uv).r; if (z >= .999999) return 1e5; return zOf(z) / max(dot(dir, -uCam[2].xyz), .05); }
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;
/** “火”字：世界里的一点换到字的坐标（字高是 1），再查 glyph.js 烤的那张图。 */
export const GLYPH = `
uniform sampler2D uGlyph;
vec3 turned(vec3 p){ float c = cos(uYaw), s = sin(uYaw); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }
vec2 onGlyph(vec2 q){ return vec2(q.x / 1.5 + .5, (q.y + .1) / 2.); }
`;
