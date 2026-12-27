// 海里海外共用的着色器零件。颜色都按线性的算，最后在 world.js 的 FINISH 里收成屏幕的颜色。

/** 会无缝重复的三维噪声，开场画一次。r 大团，g 小团，b 平滑的起伏，a 细的起伏。 */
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
  o = vec4(worley(p,4.)*.6 + worley(p,8.)*.28 + worley(p,16.)*.12, worley(p,8.)*.55 + worley(p,16.)*.3 + worley(p,24.)*.15,
    .5 + .6*soft(p,3.) + .3*soft(p,6.) + .15*soft(p,12.), .5 + .55*soft(p+.37,8.) + .3*soft(p+.37,16.) + .15*soft(p+.37,24.)); }`;

/** 所有着色器的开头：时刻、镜头、水面在哪、噪声。顶点和片元都能用。 */
export const COMMON = `
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
uniform sampler3D uNoise;
uniform vec3 uEye;            // 镜头在哪
uniform float uT, uSurf;      // 时刻；水面的高度
uniform float uOpen;          // 水面那块光的半径
uniform float uRise;          // 离水面多近，0 在海底，1 到了
uniform vec2 uAxis;           // 龙往上冲的那条线，x 和 z
uniform float uW, uH, uCeil;  // 水面外的慢动作时间；水山多高；云底压下来多少
#define C(r,g,b) pow(vec3(r,g,b)/255., vec3(2.2))
float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n3(vec3 p){ return textureLod(uNoise, p, 0.).b; }

/* ---------- 水里 ---------- */
/** 往这个方向看，远处的水是什么颜色。 */
vec3 water(vec3 dir){
  vec3 c = mix(C(2.,14.,42.), C(5.,70.,104.), smoothstep(-.7, .3, dir.y));
  c = mix(c, C(8.,104.,132.), smoothstep(.1, 1., dir.y) * .75);
  return c * mix(.85, 1.05, uRise); }
/** 隔了 d 远的水，东西剩下什么颜色：红先没，再是绿，最后蓝。 */
vec3 through(vec3 c, float d, vec3 dir){
  return c * exp(-d * vec3(.075, .034, .03)) + water(dir) * (1. - exp(-d * .04)); }
/** 海里的光：从上面来，亮的一面青白，底下深蓝。 */
vec3 seaLight(vec3 n){ return C(120.,225.,222.) * (.5 + 1.3 * max(n.y, 0.)) * .62 + C(14.,60.,110.) * (.6 - .4 * n.y); }
/** 水面投下来的光网。 */
float net(vec2 p){ float s = 1.; vec2 i = p; float t = uT * 1.1 + 23.;
  for (int k = 0; k < 5; k++) { float q = t * (1. - 3.5 / float(k + 1)); i = p + vec2(cos(q - i.x) + sin(q + i.y), sin(q - i.y) + cos(q + i.x)); s += 1. / length(vec2(p.x / (sin(i.x + q) / .005), p.y / (cos(i.y + q) / .005))); }
  s = 1.17 - pow(s / 5., 1.4); return clamp(pow(abs(s), 8.), 0., 1.6); }
float caustic(vec2 p){ return net(mod(p, 6.28318) - 250.); }

/* ---------- 水外：晚霞 ---------- */
const vec3 SUN = vec3(-.28, .13, -1.);
float cover(vec2 p){ return textureLod(uNoise, vec3(p * .035, .1), 0.).r * .56 + textureLod(uNoise, vec3(p * .11, .4), 0.).g * .3 + textureLod(uNoise, vec3(p * .34, .7), 0.).g * .16 + textureLod(uNoise, vec3(p * .9, .2), 0.).g * .07 - .045; }
vec3 sky(vec3 dir){
  vec3 s = normalize(SUN); float e = max(dir.y, -.02), a = atan(dir.x, -dir.z) - atan(s.x, -s.z), near = exp(-a * a * 1.3);
  vec3 c = mix(C(206.,70.,104.), C(255.,176.,74.) * 1.25, near);
  c = mix(c, mix(C(150.,52.,132.), C(246.,92.,84.), near * .85), smoothstep(.02, .2, e));
  c = mix(c, C(78.,38.,132.), smoothstep(.14, .46, e));
  float d = acos(clamp(dot(dir, s), -1., 1.));
  c += C(255.,140.,50.) * (.9 * exp(-max(d - .084, 0.) * 14.) + .3 * exp(-d * 3.5));
  // 天边几条被烧红的长云
  float streak = texture(uNoise, vec3(a * .55, e * 3.4, .7)).b * .7 + texture(uNoise, vec3(a * 1.9, e * 9., .2)).b * .4;
  streak = smoothstep(.5, .72, streak) * smoothstep(.01, .06, e) * smoothstep(.42, .2, e);
  c = mix(c, mix(C(120.,44.,110.), C(255.,128.,92.) * 1.2, near * smoothstep(.72, .5, streak)), streak * .8);
  c = mix(c, C(255.,226.,150.) * 3.2, smoothstep(.088, .083, d));
  // 头顶压着的云底：深紫里翻着被烧红的一团团，越往上越黑。颜色和 sky 那一场的第一帧对着
  if (dir.y > .04) { vec2 p = dir.xz / dir.y * 7. + vec2(3., uW * 3.); float k = cover(p), lit = k - cover(p + vec2(0., -1.5));
    vec3 body = mix(C(58.,24.,96.), C(184.,72.,84.), smoothstep(.43, .76, k + lit * .9)); body = mix(body, C(16.,10.,34.), smoothstep(.3, .9, dir.y) * smoothstep(.62, .4, k) * .95);
    c = mix(c, body, smoothstep(mix(.5, .1, uCeil), mix(.9, .3, uCeil), dir.y + (k - .45) * .5)); }
  return c; }
`;

/** 铺满画面的一张。 */
export const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
/** 从画面上的一点回到世界里。 */
export const BACK = `
uniform mat4 uInvProj, uCam; uniform sampler2D uDepth;
vec3 worldAt(vec2 uv, float z){ vec4 p = uInvProj * vec4(vec3(uv, z) * 2. - 1., 1.); return (uCam * vec4(p.xyz / p.w, 1.)).xyz; }`;
/** 物体着色器的顶点要用的矩阵。 */
export const VERT = `uniform mat4 modelMatrix, viewMatrix, projectionMatrix; in vec3 position;`;
/** 软软地挡在东西后面：离后面的实物近了就淡掉。 */
export const HIDE = `
uniform sampler2D uDepth; uniform mat4 uInvProj; uniform vec2 uFull;
float behind(float viewZ, float soft){ vec2 uv = gl_FragCoord.xy / uFull; vec4 p = uInvProj * vec4(0., 0., texture(uDepth, uv).r * 2. - 1., 1.); return clamp((viewZ + -(p.z / p.w)) / soft, 0., 1.); }`;
