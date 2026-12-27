// 着色器的公用零件。颜色全是线性的，最后在 FINISH 里换成屏幕的颜色。坐标 p 用画面的像素，左上角是 0, 0，y 向下。

export const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

/** 开场画一次的噪声，能无缝重复：r 柔和的起伏，g 一团一团（云、树冠），b 细的起伏，a 纸的纤维。 */
export const NOISE = `precision highp float; in vec2 vUv; out vec4 o;
vec2 hash(vec2 p, float n){ p = mod(p, n); p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return fract(sin(p) * 43758.5453); }
float soft(vec2 p, float n){ p *= n; vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(a) dot(hash(i+a,n)*2.-1., f-a)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x), mix(G(vec2(0,1)),G(vec2(1,1)),u.x), u.y); }
float cell(vec2 p, float n){ p *= n; vec2 i = floor(p), f = fract(p); float d = 1.; for (int a=-1;a<2;a++) for (int b=-1;b<2;b++){ vec2 g = vec2(a,b), r = g + hash(i+g,n) - f; d = min(d, dot(r,r)); } return 1. - sqrt(d); }
void main(){ vec2 p = vUv;
  float r = .5 + .75*soft(p,4.) + .4*soft(p+.31,8.) + .2*soft(p+.17,16.);
  float g = cell(p,5.)*.5 + cell(p+.13,11.)*.29 + cell(p+.41,23.)*.14 + cell(p+.7,47.)*.07;
  float b = .5 + .7*soft(p,24.) + .35*soft(p+.2,48.) + .2*soft(p+.6,96.);
  float a = .5 + .7*soft(p*vec2(1.,6.),20.) + .5*soft(p*vec2(7.,1.)+.4,14.) + .3*(hash(floor(p*512.),512.).x-.5);
  o = vec4(r,g,b,a); }`;

export const COMMON = `precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uHero, uDepth, uNoise; uniform float uT, uScroll, uShift; uniform vec4 uWipe; uniform vec3 uEyes[4];
const vec2 R = vec2(1080., 1920.);
vec3 c3(int h){ return pow(vec3(float((h >> 16) & 255), float((h >> 8) & 255), float(h & 255)) / 255., vec3(2.2)); }
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec4 nz(vec2 p){ return texture(uNoise, p); }
float luma(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
// 龙和人那张图：颜色已经乘过透明度。l 大一级就糊一倍
vec4 hero(vec2 p, float l){ return textureLod(uHero, vec2(p.x, R.y - p.y) / R, l); }
// 糊的时候多取几个点，免得露出方格
vec4 haze(vec2 p, float l){ float s = exp2(l) * .7; return (hero(p, l) * 2. + hero(p + vec2(s, s), l) + hero(p + vec2(-s, s), l) + hero(p + vec2(s, -s), l) + hero(p - s, l)) / 6.; }
vec3 plain(vec4 h){ return h.rgb / max(h.a, .001); }
// 眼白、牙、“人”：哪种画风里都留白
float white(vec3 c){ return smoothstep(.5, .72, min(c.r, min(c.g, c.b))); }
float sd(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
vec3 paint(vec2 p);
void main(){ vec2 p = vec2(vUv.x, 1. - vUv.y) * R;
  if (uWipe.w > .5) { vec2 d = p - uWipe.xy; float a = atan(d.y, d.x), r = length(d) * (1. + .1 * (nz(vec2(a * .32 + .5, uT * .4)).r - .5)); if ((r < uWipe.z) == (uWipe.w < 1.5)) discard; }
  o = vec4(clamp(paint(p), 0., 30.), 1.); }
`;

/** 漫光：亮的地方一层比一层糊，叠起来。 */
export const BLOOM = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uOut;
vec3 blur(vec2 u, float l){ vec2 s = exp2(l) * vec2(1. / 1080., 1. / 1920.); vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += textureLod(uOut, u + vec2(x, y) * s, l).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.; return c; }
void main(){ vec3 g = vec3(0.); for (int i = 2; i < 8; i++) { vec3 b = blur(vUv, float(i)); g += b * smoothstep(.35, 1.4, max(b.r, max(b.g, b.b))); } o = vec4(g / 6., 1.); }`;

export const FINISH = `precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uOut, uGlow, uNoise, uLeft; uniform float uSplit, uSlide, uWall, uBloom, uT, uSharp; uniform vec4 uRing;
void main(){ vec2 p = vec2(vUv.x, 1. - vUv.y) * vec2(1080., 1920.);
  vec3 c = textureLod(uOut, vUv, 0.).rgb;
  if (uBloom > 0.) c += texture(uGlow, vUv).rgb * uBloom;
  // 世界换过去时那一圈：荧光绿的边
  if (uRing.w > 0.) { vec2 d = p - uRing.xy; float a = atan(d.y, d.x), r = length(d) * (1. + .1 * (texture(uNoise, vec2(a * .32 + .5, uT * .4)).r - .5)) - uRing.z;
    c += vec3(.58, .82, .26) * (exp(-r * r / 420.) * 2.2 + exp(-abs(r) / 90.) * .5) * uRing.w; }
  vec2 v = (vUv - .5) * vec2(.9, 1.); c *= 1. - .34 * smoothstep(.35, .8, length(v)) * (1. - uSharp);
  c += max(max(c.r, max(c.g, c.b)) - 1., 0.) * .22;                       // 太亮的往白里走
  c = mix(c, 1. - exp(-(c - .8) * 3.) * .2, step(.8, c));
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  // 左半边的老窗口。墙的边上有一道影子
  if (p.x < uSplit) { c = texture(uLeft, vec2((p.x - uSlide) / max(uSplit - uSlide, 1.), 1. - p.y / 1920.)).rgb; c *= 1. - .35 * smoothstep(60., 0., uSplit - p.x) * uWall; }
  else if (uWall > 0.) { float d = p.x - uSplit; c = mix(c, vec3(.969), smoothstep(9., 7., d) * uWall); c *= 1. - .3 * smoothstep(70., 8., d) * step(8., d) * uWall; }
  c += (fract(sin(dot(p, vec2(12.9898, 78.233)) + fract(uT) * 91.) * 43758.5453) - .5) * .018 * (1. - uSharp);
  o = vec4(c, 1.); }`;
