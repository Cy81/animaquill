// 尖刺的着色器：一千根，一根一个实例，位置、高矮、歪斜都按时刻算；身子是黑的，只有尖和轮廓上有光。
import { HEAD, LAMPS, LIVING } from "./shaders-common.js";

/** 一根刺：先站在花里，再被吸进字的笔画，最后有几十根伸向画框。 */
const SPIKE = `${LIVING}
layout(location = 0) in vec2 aRing;    // 离轴的平面位置
layout(location = 1) in vec4 aPlace;   // 花里的位置、字里的位置
layout(location = 2) in vec3 aKind;    // 字里的半径、离笔画的边多远、随机数
layout(location = 3) in vec2 aShift;   // 字里的位置加上它，就是按平常那么大的一整块字算（正中 -24、0，半宽 424，半高 428）
uniform float uAway, uLens;
uniform vec2 uAim;           // 镜头对着液面的哪一点
out vec3 vPoint;             // 这个顶点在哪
out vec2 vRing;              // 离轴的平面位置
flat out vec3 vSide, vAxis;  // 刺的侧面朝哪、轴朝哪
flat out vec4 vBody;         // 多高、多粗、走进字里多少、伸向画框多少
flat out vec4 vFrom;         // 站在哪（x、y）、随机数、鼓点有多强
const float ROUND = .05;     // 尖有多圆
// 这一刻，这根刺站在哪、多高、多粗、往哪歪
void place() {
  float rnd = aKind.z;
  vec2 from = aPlace.xy, to = aPlace.zw; float r = length(from), far = length(to);
  // 从花走进字里：外圈的先动，像被吸进去
  float m = pow(clamp((uT - .50 - .02 * rnd) / .23, 0., 1.), 2.7);   // 越走越快，重拍上一头扎进去
  vec2 p = mix(from, to, m);
  // 花：从正中一圈一圈炸开，第二拍再顶一圈
  float late = uT + .035 - r / 1500., open = spring(late, 3.0, .42)
      + .62 * knock(uT - .375 - r / 1500., 6.5);
  float hub = exp(-r * r / 72000.),
      flower = (225. * hub + 80. * exp(-r / 330.)) * (.92 + .16 * rnd) * smoothstep(1050., 700., r);
  // 字：重拍上一起长出来；每一拍从正中荡开一圈
  float grown = spring(uT - .60 - .03 * far / 600., 3.3, .46),
      deep = clamp(.62 + aKind.y / 40., .7, 1.2), hop = beatAt(to), pick = fract(rnd * 7.31),
      size = fract(rnd * 23.7);
  float word = aKind.x * 4.0 * deep * (.6 + .8 * pick) * (1. + hop + .05 * sin(uT * 5. + rnd * 6.28));
  // 一小半是大刺，其余的平时沉在液面下，鼓点经过时才冒出来
  float stay = smoothstep(.83, .87, size) * smoothstep(9., 13., aKind.y),
      rise = max(stay, clamp(hop * .45 - .07, 0., .62) * smoothstep(.45, .5, size));
  word *= mix(1., 1.6, stay) * mix(1., rise, smoothstep(.70, .80, uT));
  // 字立起来以后，笔画面是干净的：里面的刺全沉在液面下，只有字块最外一圈的往外长；1.5 那一拍炸长八成，0.3 秒里缩回来
  vec2 spot = SPOT, block = vec2(spot.x + 24., spot.y) / vec2(424., 428.);
  float around = smoothstep(.86, .93, max(abs(block.x), block.y)) * smoothstep(-.93, -.84, block.y),
      rimmed = max(around, smoothstep(.915, .95, -block.y)), clean = smoothstep(1.56, 1.78, uT),
      burst = smoothstep(1.478, 1.505, uT) * (1. - clean);
  vec2 outward = normalize(sign(block) * pow(abs(block) + 1e-3, vec2(8.)));
  word *= mix(1., rimmed * (mix(1., .6, clean) + .8 * burst), smoothstep(.70, .80, uT));
  float H = mix(flower * open, max(word * grown, 0.), m);
  H = max(H, flower * open * .7 * (1. - smoothstep(.71, .79, uT)) * (1. - m * .5));   // 路上不许缩没
  H = max(H, (120. + 70. * rnd) * sin(3.1416 * sqrt(m)));   // 被吸过去的时候都竖着
  // 最后：字上的刺只再长一点点，最外圈少数几十根慢慢伸向画框，最长的正好碰到
  float w = clamp((uT - 2.52 - .06 * rnd) / (.5 - .06 * rnd), 0., 1.), grow = w * w * (3. - 2. * w);
  // 能伸多长按屏幕算：左右停在离画边 24 像素以内，上面停在气泡底下（y 392）
  vec2 seen = (to - uAim) * uLens / uAway;
  float frame = max(abs(seen.x) / 512., max(seen.y / 462., -seen.y / 560.));
  float edge = smoothstep(.81, .90, max(abs(spot.x) / 430., abs(spot.y + 10.) / 430.)),
      longer = edge * smoothstep(.84, .88, size) * smoothstep(7., 10., aKind.y);
  // 转正以后字面上的刺缩回液面，免得从头顶看成一个个黑点
  float gone = smoothstep(2.3, 2.62, uT); H *= 1. - gone;
  H += uAway * grow * longer * max(1. - frame, 0.) * mix(.5, 1., pick);
  float R = mix(41. * (.55 + .45 * smoothstep(.0, .25, open)) * (1. + .15 * hub),
      aKind.x * mix(1.2, 1.9, stay) * mix(1., .8, w * longer), m * m * m * m) * smoothstep(0., 10., H);
  vec3 base = pool(p);
  // 花瓣往外翻；字里的刺顺着笔画的坡稍微张开
  vec2 lean = mix(from / 900. * (.8 + .3 * open), clamp(-base.yz * .10, -.12, .12), m)
      + .035 * vec2(sin(uT * 3. + rnd * 40.), cos(uT * 2.6 + rnd * 70.)) * (1. - w)
      + outward * mix(vec2(1.5), vec2(.1, spot.y < 0. ? .4 : .1), 1. - (1. - w) * (1. - w)) * rimmed
      * smoothstep(.72, .80, uT) * m;
  vec3 axis = normalize(vec3(lean, 1.)), side = normalize(cross(vec3(0., 1., 0.), axis)),
      fore = cross(axis, side);
  float q = length(aRing), s = sqrt(q * q + ROUND * ROUND), full = sqrt(1. + ROUND * ROUND) - ROUND,
      z = pow(max(1. - (s - ROUND) / full, 0.), 1.5);
  vPoint = vec3(p, base.x) + (side * aRing.x + fore * aRing.y) * R + axis * (z * H - 1.5);
  vRing = aRing; vSide = side; vAxis = axis; vBody = vec4(H, R, m, w); vFrom = vec4(p, rnd, hop);
}`;
/** 从镜头里看。 */
const SEEN = `uniform mat4 uCamera; void main() { place(); gl_Position = uCamera * vec4(vPoint, 1.); }`;
/** 从正上方看，拍高度图用。 */
const ABOVE = `uniform vec4 uWindow;
void main() {
  place();
  gl_Position = vec4((vPoint.xy - uWindow.xy) / uWindow.zw, 0., 1.);
}`;
/**
 * 刺的顶点着色器：镜头里的（seen）、正上方的（above）。
 * usual 是字排成的一整块和平常六个字一样大，刺的位置就不用换算。
 */
export function spikeVertex(usual) {
  const spot = `#define SPOT ${usual ? "to" : "(to + aShift)"}\n`;
  return { seen: HEAD + spot + SPIKE + SEEN, above: HEAD + spot + SPIKE + ABOVE };
}
/** 刺在高度图上：只记多高。 */
export const SPIKE_HEIGHT = `${HEAD}in vec3 vPoint;
out vec4 color;
void main() {
  color = vec4(vPoint.z, 0., 0., 1.);
}`;
/** 刺的颜色：反光沿着高度图走一小段，看有没有被旁边的刺挡住。 */
export const THORN = `${HEAD}${LIVING}${LAMPS}
in vec3 vPoint; in vec2 vRing; flat in vec3 vSide, vAxis; flat in vec4 vBody, vFrom;
const float ROUND = .05;
// 这个像素后面是不是字面：沿着视线从高到低看几层，返回离笔画的边多远（里面是正的）
float faceBehind() {
  vec3 ray = vPoint - uEye; float most = -1e3;
  for (int i = 0; i < 6; i++) {
    float z = 40. - 8. * float(i);
    vec2 q = uEye.xy + ray.xy * (z - uEye.z) / ray.z;
    vec4 g = glyph(q);
    if (g.r * uMound.z >= z - .5) most = max(most, g.a);
  }
  return most;
}
void main() {
  // 炸完那一下以后，刺都长在字的背后：挡着字面的地方从笔画正中往边上让开，只露出轮廓线外面的
  float tidy = smoothstep(1.53, 1.70, uT);
  if (tidy > 0. && faceBehind() > mix(44., -.6, tidy)) discard;
  // 法线按公式算，不靠网格插值：三角形再少也是光滑的
  float q = length(vRing), s = sqrt(q * q + ROUND * ROUND), full = sqrt(1. + ROUND * ROUND) - ROUND,
      k = clamp(1. - (s - ROUND) / full, 0., 1.);
  float slope = 1.5 * sqrt(k) * q / s / full, z = pow(k, 1.5), H = vBody.x, R = max(vBody.y, .01),
      m = vBody.z, w = vBody.w;
  vec2 way = vRing / max(q, 1e-4);
  vec3 outward = vSide * way.x + cross(vAxis, vSide) * way.y, n = normalize(outward * slope * H + vAxis * R);
  // 根上那圈裙边也收掉，轮廓线外不留小疙瘩；长刺不收，和字连上
  if (z < .2 * tidy * (1. - smoothstep(60., 140., H))) discard;
  vec3 v = normalize(uEye - vPoint), d = reflect(-v, n);
  float blur = min(length(fwidth(d)) * .7, .6);
  float a = atan(d.y, d.x) + uTurn.y,
      thick = clamp(thickness(vPoint.xy) + 90. * (vFrom.z - .5) + mix(180., 60., m) * z, 340., 850.);
  // 三条窄长的灯：主灯、贴着它的一条细线、背后的一条
  float body = fin(a, 2.35, .55, .5 + blur), key = fin(a, 2.35, .16, .04 + blur),
      hair = fin(a, 2.86, .035, .02 + blur) * .45, back = fin(a, -.55, .08, .03 + blur) * .5,
      strip = key + hair + back;
  // 轮廓：绕着轴转到侧面的那一窄条，颜色只在这里。离得越近越要细，按屏幕上的宽窄定
  vec3 across = cross(vAxis, v);
  float seen = length(across), facing = abs(dot(outward, across / max(seen, 1e-3))),
      wide = R * q * uLens / max(dot(uEye - vPoint, uBack), 1.);
  float rim = smoothstep(1. - clamp(mix(2.8, 1.6, smoothstep(0., .3, w)) / max(wide, 1.), .006, .30), 1.,
      facing) * smoothstep(.12, .45, seen);
  // 朝灯的一侧亮，背面留一线
  float rimlit = .45 + .75 * smoothstep(-.6, .9,
      dot(outward.xy, vec2(cos(2.35 - uTurn.y), sin(2.35 - uTurn.y))));
  rim *= rimlit;
  // 反光走一小段，碰到旁边的刺就暗下去
  float vis = 1.;
  if (strip > .01) {
    float deepest = 0.;
    for (int i = 0; i < 9; i++) {
      float x = (float(i) + .5) / 9., t = 2. + mix(170., 46., m) * x * x;
      vec3 o = vPoint + n * 1.5 + d * t;
      deepest = max(deepest, (heightAt(o.xy) - o.z) / (4. + .3 * t));
    }
    vis = 1. - .7 * smoothstep(.1, 1.3, deepest);
  }
  // 伸出去的刺带着自己那一片的颜色
  thick = mix(thick, thickness(vFrom.xy) + 220. * (fract(vFrom.z * 13.7) - .5) - 60. * z,
      smoothstep(.1, .6, w));
  vec3 tint = hue(film(thick, .9)), white = vec3(.92, .96, 1.);

  // 花：身子是黑的，只有尖上和朝灯的一侧各一道细光（颜色留到 1.125）
  float tall = smoothstep(14., 60., H), high = smoothstep(.30, .95, z), glint = smoothstep(.80, .98, z);
  vec3 bloom = white * (body * .035 * z + (key + .5 * hair) * mix(.05, 3.1, high * high) * vis
      + rim * mix(.35, 1., smoothstep(.5, 1.0, rimlit)) * (.03 + .8 * high * high)) * tall * uGain.x
      * exp(-max(length(vFrom.xy) - 330., 0.) / 200.);
  // 字：刺是黑的，柔光滑过的地方才看得出液面；鼓点经过时尖上亮一下
  float tip = smoothstep(.25, .95, z), wave = 1. + 1.4 * vFrom.w + sweepAt(vFrom.xy),
      sheen = sheenAt(vPoint.xy);
  vec3 word = mix(white, metal(tint), .8) * (strip * .8 + .3 * glint) * tip * wave * (.35 + 1.1 * sheen)
      + metal(tint) * (rim * .35 * high + body * (.02 + .07 * sheen) * z);
  // 刺根下面的液面
  vec4 under = glyph(vPoint.xy);
  vec3 skin = liquid(vPoint.xy, under) + filled(vPoint.xy, under, vFrom.w);
  // 露在轮廓外面的根接着字面的颜色，不留黑口
  vec3 stem = hue(film(680. + 1.35 * (thickness(vFrom.xy) - 620.), .8)) * uWord.w
      * (.16 + .34 * body + .7 * key + .8 * rim) * tidy;
  skin = max(skin, stem * (1. - smoothstep(-1., 2., under.a)));
  word += white * (strip + rim) * high * 2.6 * (1. - uCalm);   // 还在路上的
  word += tint * flood(glyph(vFrom.xy).a, vFrom.xy) * (.9 * strip + .9 * rim + .10)
      * smoothstep(.05, .7, z);
  word = mix(skin, word, smoothstep(5., 24., H) * smoothstep(.0, .30, z));   // 根部和液面连成一片，沉下去的就是液面
  // 最后：黑的长矛，下面八成什么光都没有，只有尖上一线彩边；杆上留一丝，看得出是刺
  vec3 lance = (tint * (rim * 5. + key * .9 + .16) + white * glint * key * .5) * smoothstep(.55, .95, z)
      + white * (rim * .03 + body * .02) * smoothstep(.1, .8, z);
  lance += .6 * stem * (1. - smoothstep(.2, .8, z));
  lance = mix(skin, lance, smoothstep(.14, .55, z) * smoothstep(20., 90., H));
  vec3 light = mix(bloom, mix(word, lance, smoothstep(0., .35, w)) * uWord.x, m);
  color = vec4(min(light, vec3(6.)), dot(uEye - vPoint, uBack));
}`;
