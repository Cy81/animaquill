// 这一场的世界共用的着色器零件：噪声、天、月光、雾。颜色都是线性的，最后在 finish.js 里收成屏幕的颜色。
// 单位：地面是 y=0，矮楼高 4 到 9，远处的高楼 50 上下；镜头朝 -z 看。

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

/** 预览露在外面的是画面的第几行到第几行。只算这一块和它旁边一圈（漫光要用），被面板盖住的不算。 */
export const SEEN = `
uniform vec2 uSeen;
bool unseen(vec2 uv){ float y = (1. - uv.y) * 1920.; return y < uSeen.x - 150. || y > uSeen.y + 150.; }`;

export const COMMON = `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uEye;
uniform float uFlow;                         // 一直往前飞的时间：云、水、车流
uniform vec3 uMoonDir; uniform float uMoonR, uMoonPow;   // 月亮在哪个方向、多大（弧度）、多亮
uniform float uWave, uLit; uniform vec3 uFrom;           // 灯亮到多远了、全城多亮、从哪扇窗开始亮
uniform vec3 uFlash;                         // 烟花映过来的光
uniform float uHop;                          // 那一脚下去多久了（秒），没踩是负的
#define C(r,g,b) vec3(pow(vec3(r,g,b)/255., vec3(2.2)))
float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.31); }
const vec3 SILVER = vec3(.80, .87, 1.);
// 河：给深度 z，还它中心的 x 和半宽
float riverX(float z){ return 22. * sin((z + 50.) * .0112) * smoothstep(-90., -230., z) + 5. * sin((z + 50.) * .018); }
float riverW(float z){ return 9. + 1.6 * sin(z * .021); }
// 灯亮到这里没有：seed 让每一家早晚差一点。0 没亮，1 亮了
float reach(vec2 p, float seed){ float d = length(p - uFrom.xz); return smoothstep(0., 5., uWave - d * (1. + .22 * seed) - 9. * seed); }
// 光跑到的那一圈最亮
float front(vec2 p){ float d = uWave - length(p - uFrom.xz); return d < 0. || uWave <= 0. ? 0. : exp(-d * .055); }
// 天和地相接的那一圈，也是雾的颜色。天一直是深蓝紫，月亮变大、灯亮了都不跟着亮，亮的只有它们自己
vec3 haze(vec3 dir){
  float a = acos(clamp(dot(normalize(vec3(dir.x, 0., dir.z)), normalize(vec3(uMoonDir.x, 0., uMoonDir.z))), -1., 1.));
  vec3 c = mix(C(36.,25.,72.), C(56.,46.,108.), exp(-a * a * 5.) * smoothstep(.05, .3, uMoonR));
  return c + (C(255.,120.,130.) * .022 + C(80.,110.,255.) * .012) * uLit + uFlash * .05; }
vec3 sky(vec3 dir){
  float e = max(dir.y, 0.); vec3 c = haze(dir);
  c = mix(c, C(25.,24.,68.), smoothstep(0., .22, e));
  return mix(c, C(10.,14.,42.), smoothstep(.12, .6, e)); }
vec3 fogged(vec3 c, vec3 p){
  vec3 d = p - uEye; float far = length(d);
  float k = 1. - exp(-max(far - 90., 0.) * .0027 * mix(.30, 1., uLit));      // 没亮灯的时候楼是黑的剪影，雾别把它冲淡
  return mix(c, haze(d / far), k * .80); }
`;
