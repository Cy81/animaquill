// 着色器里共用的几段：液面长什么样，灯怎么照，油膜是什么颜色。
/** 每个着色器的开头。SIZE 是画面多大。 */
export const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
const vec2 SIZE = vec2(1080., 1920.);
`;
/** 铺满画面的一个三角形。 */
export const TRIANGLE = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.);
}`;

/** 液面在这一刻的样子：正中的包、立起来的字、一拍一拍的鼓点。 */
export const LIVING = `
uniform float uT;
uniform vec4 uMound;        // 正中鼓起来的包：多高、多宽；字面立起来多少；花还剩多少
uniform vec4 uMap;          // 字的高度图盖住液面的哪一块
uniform vec2 uBeats[5];     // 每一拍：砸过去多久、多强
uniform sampler2D uGlyphs;
// 弹簧：从 0 走到 1，f 是每秒晃几下，d 是阻尼
float spring(float t, float f, float d) {
  if (t <= 0.) return 0.;
  float w = 6.2832 * f, k = w * sqrt(1. - d * d);
  return 1. - exp(-d * w * t) * (cos(k * t) + d * w / k * sin(k * t));
}
// 砸一下：很快到顶，再慢慢落
float knock(float t, float fall) { return t <= 0. ? 0. : (1. - exp(-t * 55.)) * exp(-t * fall); }
// 从正中传开的鼓点；第 5 拍是从左边滚到右边的一道浪
float beatAt(vec2 p) {
  float r = length(p), k = 0.;
  for (int i = 0; i < 5; i++) {
    float late = i == 3 ? (p.x + 470.) / 3700. : r / 2300.;
    k += uBeats[i].y * knock(uBeats[i].x - late, 9.);
  }
  return k;
}
// 字在这一点的样子：鼓面高度、往右和往下的坡度、离笔画的边多远（里面是正的）
vec4 glyph(vec2 p) {
  vec2 uv = (vec2(p.x + 540., 860. - p.y) - uMap.xy) / uMap.zw;
  vec2 beyond = max(abs(uv - .5) - .5, 0.) * uMap.zw;
  vec4 g = textureLod(uGlyphs, clamp(uv, 0., 1.), 0.);
  g.a -= length(beyond);
  return g;
}
// 液面：高度、往 x 和往 y 的坡度
vec3 pool(vec2 p) {
  float g = uMound.x * exp(-dot(p, p) / (2. * uMound.y * uMound.y));
  vec3 h = vec3(g, -p * g / (uMound.y * uMound.y));
  if (uMound.z > 0.) { vec4 d = glyph(p); h += uMound.z * vec3(d.r, d.g, -d.b); }
  return h;
}
`;

/** 灯和油膜：液面、字、刺都用同一套，颜色才接得上。 */
export const LAMPS = `
uniform sampler2D uHeights, uOil;
uniform vec4 uWindow;       // 高度图盖住哪一块：正中、半宽半高
uniform vec3 uEye, uRight, uTop, uBack; uniform float uLens;
uniform float uReach, uShift, uCalm;   // uShift：油膜流到哪；uCalm：字立起来以后，周围静成黑镜子
uniform vec4 uWord;         // 字：多亮、有多少颜色（0 是银的）、虹彩从笔画正中往外推到哪、留下多少
uniform vec4 uSweep;        // 扫过去的光：方向（cos、sin）、走到哪、多亮
uniform vec2 uGain;         // 花的亮度、扫光的尾巴有多长
uniform vec2 uDim;          // 虹彩出来以前：没扫到的笔画留多亮的边、扫光的前沿有多宽
uniform vec4 uSheen;        // 字面上慢慢滑过去的一大片柔光：走到哪、多亮、往哪个方向（x、y）
uniform vec2 uTurn;         // 灯绕着转了多少：照字面的、照刺的
out vec4 color;
// 每个点一个随机数
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// 噪声的格点上，随机朝一个方向
vec2 knot(vec2 i) { float a = 6.2832 * hash(i); return vec2(cos(a), sin(a)); }
// 梯度噪声，0 到 1：没有格子的方块印
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.), e = vec2(1., 0.);
  float low = mix(dot(knot(i), f), dot(knot(i + e), f - e), u.x),
      high = mix(dot(knot(i + e.yx), f - e.yx), dot(knot(i + 1.), f - 1.), u.x);
  return .5 + .75 * mix(low, high, u.y);
}
// 膜有多厚（纳米）：大片大片地流
float thickness(vec2 p) {
  return clamp(625. + 620. * (noise(p / 330. + vec2(uShift, -.7 * uShift)) - .5)
      + 260. * (noise(p / 140. - uShift * 1.3 + 4.) - .5), 350., 900.);
}
// 这么厚的膜、从这个角度看，是什么颜色
vec3 film(float thick, float cosine) {
  float path = thick * sqrt(1. - (1. - cosine * cosine) / 2.2);
  return texture(uOil, vec2(clamp(path / uReach, 0., 1.), .5)).rgb;
}
// 只要颜色，不要它自己的明暗
vec3 hue(vec3 c) { c /= max(max(c.r, max(c.g, c.b)), .12); return mix(c, vec3(1.), .12); }
// 扫过去的那道光在这里多亮：前沿利落，后面拖着尾巴
float sweepAt(vec2 p) {
  float past = dot(p, uSweep.xy) - uSweep.z;
  return uSweep.w * (past > 0. ? exp(-past * past / uDim.y) : exp(past / uGain.y));
}
// 液面上的柔光：一长条，边上被液体揉弯
float sheenAt(vec2 p) {
  float x = (dot(p, uSheen.zw) - uSheen.x + 90. * sin(p.y / 150. + uT * 1.3)) / 190.;
  return uSheen.y * exp(-x * x);
}
// 一盏窄长的灯照在圆锥上，就是从尖到根的一条线：按反光的方位角写
float fin(float a, float at, float wide, float soft) {
  float x = abs(mod(a - at + 3.1416, 6.2832) - 3.1416);
  return 1. - smoothstep(wide - soft, wide + soft, x);
}
// 从正上方拍的高度图：这里最高的东西有多高
float heightAt(vec2 p) { return textureLod(uHeights, (p - uWindow.xy) / uWindow.zw * .5 + .5, 0.).r; }
// 虹彩出来以前是银的，以后是彩的
vec3 metal(vec3 tint) { return mix(vec3(.80, .86, .95) * (.88 + .12 * tint), tint, uWord.y); }
// 字面是连成一片的黑液面：一盏长条灯沿着笔画照出一道细亮线，再加一片慢慢滑过去的柔光
vec3 liquid(vec2 p, vec4 g) {
  float a = 2.2 + uTurn.x, slope = length(g.gb),
      turn = dot(-vec2(g.g, -g.b) / max(slope, 1e-3), vec2(cos(a), sin(a))), x = (slope - .62) / .20;
  return metal(hue(film(thickness(p) + 60. * turn, .85)))
      * (.35 * exp(-x * x) * smoothstep(.1, .9, turn) * (.3 + sheenAt(p) + .25 * sweepAt(p))
      + (.002 + .02 * sheenAt(p) + .09 * step(1e-4, uDim.x) * sweepAt(p)) * (.5 + .5 * turn))
      * smoothstep(0., 4., g.a);
}
// 笔画的边是一圈光滑的斜面：朝灯的一侧又粗又亮，绕到背光的一侧越来越细、几乎断开；往里几层颜色挨着变（膜随角度变厚）
vec3 outline(vec2 p, vec4 g, float beat, float soft) {
  float d = g.a, skirt = smoothstep(-.5 - soft, 2., d) * exp(-max(d - 1.5, 0.) / 4.2);
  vec2 way = -vec2(g.g, -g.b); way /= max(length(way), 1e-3);
  float a = 2.2 + uTurn.x, side = dot(way, vec2(cos(a), sin(a))), sweep = sweepAt(p);
  float lit = .012 + 1.6 * pow(max(side + .08, 0.), 1.7) + .07 * pow(max(-side, 0.), 6.),
      wide = mix(.2, 1.9, clamp(lit, 0., 1.));
  float core = smoothstep(-.6 - soft, 1. + soft, d)
      * (1. - smoothstep(.7 + wide - soft, 1.7 + wide + soft, d));
  vec3 tint = hue(film(thickness(p) - 70. + 26. * max(d, 0.) + 60. * side, .92));
  return (mix(metal(tint), vec3(.96, .98, 1.), .06 + .22 * smoothstep(.7, 1.3, lit)) * core
      * (.015 + 1.3 * lit + .28 * min(sweep, 4.) / (1. + .25 * sweep))
      + metal(tint) * skirt * (.02 + .13 * uWord.y) * (.05 + lit))
      * (1. + .5 * beat + sweep + .5 * sheenAt(p))
    + vec3(.92, .96, 1.) * uDim.x * (.55 + .45 * side) * smoothstep(-.8 - soft, .8, d)
        * (1. - smoothstep(2.6, 4.6 + soft, d));
}
// 虹彩从画面正中往外、从笔画正中往边上涌：前沿最亮，过去以后留下薄薄一层
float flood(float d, vec2 p) {
  float x = uWord.z - length(p) / 800. - (1. - clamp(d / 30., 0., 1.));
  float cloud = noise(p / 170. + vec2(-1.6 * uShift, 1.1 * uShift) + 9.),
      stay = uWord.w * (.35 + 1.3 * smoothstep(.3, .75, cloud)) * mix(1.25, .7, clamp(d / 30., 0., 1.));
  return smoothstep(0., .22, x) * (stay + 1.7 * exp(-max(x, 0.) * 5.) * step(0., x));
}
// 笔画里流着的虹彩：朝灯的坡亮，背灯的坡沉进黑里，看得出是鼓起来的液体
vec3 filled(vec2 p, vec4 g, float beat) {
  float a = 2.2 + uTurn.x, face = dot(-vec2(g.g, -g.b), vec2(cos(a), sin(a)));
  return hue(film(680. + 1.35 * (thickness(p) - 620.) + 90. * face, .8)) * flood(g.a, p) * .34
      * (.62 + .75 * clamp(face * 1.4, -.7, 1.)) * (1. + .45 * min(beat, 2.)) * smoothstep(0., 3., g.a);
}
`;
