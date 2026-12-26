// 封面的着色器。一张静止的画，所以按光线一条一条算：先找到表面，再沿反射方向走，碰到别的笔画就照出它，碰不到就照到棚里的灯。
/** 每个着色器的开头。SIZE 是画面多大。 */
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
const vec2 SIZE = vec2(1080., 1920.);
`;
/** 铺满画面的一个三角形。 */
export const TRIANGLE = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.);
}`;

/** 金属字和它四周的液面，画一份；几份抖开的加起来就没有锯齿。 */
export const TRACE = `${HEAD}
uniform sampler2D uGlyph, uOil;
uniform vec4 uMap;            // 高度图盖住的那一块
uniform float uTop, uReach, uLight;   // 字面最高多高、颜色表有多长、灯多亮
uniform bool uMoved;          // 字有没有被挪过
uniform vec3 uPullX, uPullY;  // 把挪过的画面拉回原处：新的 x、y 各由 x、y、1 乘出来
uniform vec2 uJitter;         // 这一份抖到像素里的哪
out vec4 color;               // 颜色，和这里是不是金属字
const vec3 EYE = vec3(540., 980., 2600.);   // 眼睛在哪。x 向右，y 向下，z 朝着看的人
const vec2 MID = vec2(540., 1010.);         // 字的正中
const float PUFF = 1.3;                     // 字面鼓起来的高度再放大几倍

// 很缓的大波：液面照着它起伏，金属的面也被它带歪一点，倒影才像水银那样拉长、不对称
float swell(vec2 p) {
  vec2 u = p / 520. + vec2(3.1, 1.7); float h = 0., a = 1.;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    u += .5 * vec2(sin(u.y * 1.3 + k * 1.9 + .6), cos(u.x * 1.1 + k * 2.4));
    h += a * sin(u.x * 1.15 + u.y * .7 + k);
    u = mat2(1.2, .8, -.8, 1.2) * u;
    a *= .42;
  }
  return h;
}
// 大波在这一点往哪边斜
vec2 swellSlope(vec2 p) {
  const float e = 3.;
  float across = swell(p + vec2(e, 0.)) - swell(p - vec2(e, 0.)),
      down = swell(p + vec2(0., e)) - swell(p - vec2(0., e));
  return vec2(across, down) / (2. * e);
}
// 字在这一点：高度、往右和往下的坡度、周围很宽的模糊
vec4 glyph(vec2 p) {
  vec2 at = (p - uMap.xy) / uMap.zw;
  return all(greaterThan(at, vec2(0.))) && all(lessThan(at, vec2(1.))) ? texture(uGlyph, at) : vec4(0.);
}
// 表面有多高
float height(vec2 p) { return PUFF * glyph(p).r; }
// 表面朝哪，和这里是不是字（0 是液面，1 是字）
void surface(vec2 p, out vec3 n, out float letter) {
  vec4 g = glyph(p); letter = smoothstep(2., 11., g.r);
  n = normalize(vec3(-mix(6. * swellSlope(p), PUFF * g.gb + 26. * swellSlope(p * 1.7 + 90.), letter),
      1.));
}

// 柔光箱：四条边各有自己的虚实。坐标 q 是“平放的镜子要歪多少才照得到”，0 是正前方，1 是地平线
float box(vec2 q, vec2 c, vec2 reach, float turn, vec2 soft) {
  float s = sin(turn), k = cos(turn); vec2 d = abs(mat2(k, -s, s, k) * (q - c)) - reach;
  return smoothstep(soft.x, -soft.x, d.x) * smoothstep(soft.y, -soft.y, d.y);
}
// 灯棚离得不远，所以同一盏灯在字的不同地方照在不同的坡上：一道光斜着穿过整个字，大片的面照不到灯，就是黑的
float beam(float x, float edge, float wide, float tail) {
  return smoothstep(edge, edge - .03, x)
      * (smoothstep(edge - wide, edge - wide * .55, x) + .34 * exp(min(x - edge + wide, 0.) / tail));
}
// 棚里所有的灯：q 是照到哪个方向，p 是字的哪里
float lamps(vec2 q, vec2 p) {
  vec2 lane = q + (p - MID) / 640.;
  float r = length(q), ends = mix(1., .3, smoothstep(330., 420., abs(p.x - 540.)));
  // 斜穿全字的灯：一道宽的主光，右下再来一道窄的，中间留大片的黑
  vec2 across = vec2(.6594, .7518);
  float x = dot(lane, across);
  float slash = 2.1 * beam(x, .04, .19, .065) + 1.35 * beam(x, .82, .17, .08)
      + 1.2 * beam(x, 1.50, .46, .06) + 1.0 * beam(x, -.70, .14, .04);
  // 顶上的灯只照到朝上的斜边：一条利落的亮边，把笔画的轮廓交代清楚
  float key = box(q, vec2(-.1, -1.02), vec2(1.3, .42), -.10, vec2(.3, .05))
      * mix(1., .4, smoothstep(900., 1150., p.y));
  float side = box(q, vec2(1.04, .1), vec2(.34, .9), .12, vec2(.2, .3)) * ends;
  float left = box(q, vec2(-1.05, .25), vec2(.16, .6), -.1, vec2(.2, .3)) * ends;
  return (key * 1.6 + slash + side * .7 + left * .5 + .05 * smoothstep(1.1, 2.4, r)) * uLight;
}
// 三种颜色的光折开一点点：亮边一侧偏暖、一侧偏冷，像棱镜
vec3 studio(vec3 p, vec3 d) {
  vec2 q = d.xy / (max(d.z, -.98) + 1.), apart = vec2(.003, .004);
  return vec3(lamps(q - apart, p.xy), lamps(q, p.xy), lamps(q + apart, p.xy));
}
// 油膜的厚薄（光程，纳米）：顺着那道光从右上的金，过品红、紫、蓝到青，左下再沉回紫，右下回到金。620 上下是蓝，560 是紫，450 是金
float film(vec2 p) {
  vec2 u = p / 620. + vec2(.4, 2.2);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    u += .45 * vec2(sin(u.y * 1.7 + k * 2.1), sin(u.x * 1.5 + k * 1.3));
    u = mat2(.8, .6, -.6, .8) * u * 1.15;
  }
  float path = 640. + 58. * sin(u.x * 1.6 + u.y * .8);
  vec2 g = (p - vec2(815., 660.)) / vec2(260., 230.), h = (p - vec2(880., 1420.)) / vec2(240., 200.),
      v = (p - vec2(90., 1330.)) / vec2(330., 230.);
  return path - 190. * exp(-dot(g, g)) - 170. * exp(-dot(h, h)) - 95. * exp(-dot(v, v));
}
// 金属面反出来的颜色：油膜的颜色，越斜着看越白
vec3 mirror(vec2 p, vec3 n, float cosine) {
  float path = (film(p) - 130. * dot(n.xy, vec2(.6594, .7518)))
      * sqrt(1. - (1. - cosine * cosine) / 2.1);
  path = 700. - log(1. + exp((700. - path) / 14.)) * 14.;   // 再厚就转绿了，绿只留给发送键
  path = max(path, 418.);
  return mix(texture(uOil, vec2(clamp(path / uReach, 0., 1.), .5)).rgb, vec3(1.),
      .55 * pow(1. - cosine, 5.));
}
// 液面：近乎全黑，像一块黑绸，只看得出一点起伏
float lake(vec2 p, vec3 n) {
  float fold = dot(swellSlope(p * vec2(.8, 1.1) + 140.), normalize(vec2(-.45, -.9))) * 170.;
  return .034 * pow(smoothstep(-.2, 1.2, fold), 1.6) * uLight;
}

// 没有字的地方看到的液面
vec3 around(vec2 p, vec3 ray) {
  vec3 n = normalize(vec3(-6. * swellSlope(p), 1.));
  return lake(p, n) * mirror(p, n, max(dot(n, -ray), 0.));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, SIZE.y - gl_FragCoord.y) + uJitter, still = px;
  // 字被挪开时，这里画的是挪之前在那一点的字
  if (uMoved) px = vec2(dot(uPullX, vec3(px, 1.)), dot(uPullY, vec3(px, 1.)));
  vec3 ray = normalize(vec3(px, 0.) - EYE);
  // 从最高处往下走，找到表面
  float peak = uTop * PUFF + 4.;
  vec3 at = vec3(px, 0.) + ray * (peak / ray.z), stepDown = -ray * (peak / ray.z / 18.);
  vec3 before = at;
  for (int i = 0; i < 18; i++) { if (at.z <= height(at.xy)) break; before = at; at += stepDown; }
  for (int i = 0; i < 6; i++) {
    vec3 m = (before + at) * .5;
    if (m.z <= height(m.xy)) at = m;
    else before = m;
  }

  vec3 n;
  float letter;
  surface(at.xy, n, letter);
  float cosine = max(dot(n, -ray), 0.);
  vec3 bounce = reflect(ray, n), light;
  // 沿反射方向走，看会不会撞上别的笔画、输入框或液面
  vec3 p = at + n * 2.; float stride = 5.; bool hit = false;
  if (letter > 0. && bounce.z < .95) for (int i = 0; i < 30; i++) {
    before = p; p += bounce * stride; stride *= 1.1;
    if (p.z > peak) break;
    if (p.z < height(p.xy)) { hit = true; break; }
  }
  if (hit) {
    for (int i = 0; i < 5; i++) {
      vec3 m = (before + p) * .5;
      if (m.z < height(m.xy)) p = m;
      else before = m;
    }
    vec3 m;
    float other;
    surface(p.xy, m, other);
    vec3 on = reflect(bounce, m);
    on.z = abs(on.z);
    light = mix(vec3(lake(p.xy, m)), studio(p, on), other)
        * mirror(p.xy, m, abs(dot(m, bounce))) * mix(.5, .8, other);
  } else light = studio(at, bounce);
  // 陡的侧面朝着地，本来什么也照不到；给一点掠过来的边光，墙才是金属，不是一圈黑边
  float steep = length(n.xy), graze = .9 + .7 * max(dot(n.xy, vec2(.55, -.83)), 0.)
      + 1.3 * max(dot(n.xy, vec2(-.95, .3)), 0.) + .9 * max(dot(n.xy, vec2(.8, .6)), 0.);
  light += vec3(.22, .24, .34) * uLight * graze * smoothstep(.42, .88, steep);
  // 黑的面上也有一层极暗的油光，才分得出哪里是字、哪里是空的
  light += vec3(.031, .030, .036) * uLight * (.55 + .45 * smoothstep(.3, 1., n.z))
      * (1. + .5 * swell(at.xy * 1.3));

  vec3 tint = mirror(at.xy, n, cosine), c = mix(vec3(lake(at.xy, n)), light, letter) * tint + .001;
  // 液面是背景，字挪开了也留在原处
  if (uMoved) c = mix(around(still, normalize(vec3(still, 0.) - EYE)), light * tint, letter) + .001;
  // 先压住再平均：很亮的灯边上才没有锯齿
  color = vec4(c / (1. + max(c.r, max(c.g, c.b))), letter);
}`;

/** 缩小：四个点平均。 */
export const SHRINK = `${HEAD}
uniform sampler2D uImage; uniform vec2 uStep; out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy * uStep, e = uStep * .25;
  color = .25 * (texture(uImage, uv + e) + texture(uImage, uv - e)
      + texture(uImage, uv + vec2(e.x, -e.y)) + texture(uImage, uv + vec2(-e.x, e.y)));
}`;

/** 沿一个方向模糊。 */
export const BLUR = `${HEAD}
uniform sampler2D uImage; uniform vec2 uStep, uAxis; out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy * uStep, d = uStep * uAxis;
  vec4 c = texture(uImage, uv) * .1964;
  c += (texture(uImage, uv + d * 1.41) + texture(uImage, uv - d * 1.41)) * .2969
      + (texture(uImage, uv + d * 3.29) + texture(uImage, uv - d * 3.29)) * .0945
      + (texture(uImage, uv + d * 5.18) + texture(uImage, uv - d * 5.18)) * .0104;
  color = c;
}`;

/** 最后一步：金属字盖在输入框和品牌上面，叠上光晕，调色，加一点颗粒。 */
export const FINISH = `${HEAD}
uniform sampler2D uImage, uNear, uFar, uFlat, uGlyph;
uniform vec4 uMap;            // 高度图盖住的那一块
uniform float uShare;         // 一份占几分之一
uniform bool uMoved;          // 字有没有被挪过
uniform vec3 uPullX, uPullY;  // 把挪过的画面拉回原处：新的 x、y 各由 x、y、1 乘出来
out vec4 color;
// 每个点一个随机数
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// 胶片一样的肩和趾：黑压得住，亮的地方慢慢到顶
vec3 grade(vec3 c) {
  // 暗处收成真的黑，颜色只留在光里
  float dim = dot(c, vec3(.25, .6, .15));
  c = mix(vec3(dim), c, .45 + .55 * smoothstep(.0, .16, dim)) * (.5 + .5 * smoothstep(-.02, .14, dim));
  // 太亮的地方往白里走
  float over = max(dot(c, vec3(.25, .6, .15)) - .4, 0.);
  c = mix(c, vec3(dot(c, vec3(.3, .5, .2))), 1. - exp(-over * .55));
  c = max(c, 0.); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  return mix(vec3(5., 5., 7.) / 255., vec3(1.), pow(clamp(c, 0., 1.), vec3(1. / 2.2)));
}
void main() {
  vec2 uv = gl_FragCoord.xy / SIZE, px = vec2(gl_FragCoord.x, SIZE.y - gl_FragCoord.y);
  vec4 here = texelFetch(uImage, ivec2(gl_FragCoord.xy), 0) * uShare;
  vec3 c = here.rgb / max(1. - max(here.r, max(here.g, here.b)), .02);
  vec3 near = texture(uNear, uv).rgb * uShare, far = texture(uFar, uv).rgb * uShare,
      glow = near * near * .18 + far * far * .55;
  vec3 metal = grade(c + glow);
  // 输入框和品牌在字的后面：字在框上落影，也把自己的颜色映上去
  vec4 card = texelFetch(uFlat, ivec2(px), 0);
  vec2 under = px;
  if (uMoved) under = vec2(dot(uPullX, vec3(px, 1.)), dot(uPullY, vec3(px, 1.)));
  float shadow = texture(uGlyph, (under - vec2(0., -14.) - uMap.xy) / uMap.zw).a;
  vec3 back = mix(metal, card.rgb * (1. - .8 * smoothstep(.16, .7, shadow)) + sqrt(glow) * .5,
      card.a);
  c = mix(back, metal, here.a);
  color = vec4(c + (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.7) - 1.) / 255. * 1.5, 1.);
}`;
