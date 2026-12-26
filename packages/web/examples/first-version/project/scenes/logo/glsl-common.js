// 着色器公用的部分：每一帧的数、标怎么挡光、盒子怎么摆、城里的光。
// 长度除以镜头到标的距离 uDistance 以后再算，从 17 米到几百公里都在同一个量级里。
// “格”是标自己的坐标：边长 24 格，原点在正中，y 朝上。
import { MAP } from "./city.js";
import { BOARD, FADE, RADIUS } from "./rig.js";

/** 把一个数写成着色器里的小数。 */
export const num = (v) => Number(v).toFixed(5);

/** 每个着色器都要的：这一帧的数、几种颜色、标的影子。 */
export const COMMON = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  uniform mat4 uView; // 镜头的朝向和投影，不含位置：镜头永远在原点
  uniform vec3 uCamera, uMark; // 镜头、标的正中（除以 uDistance）
  uniform vec2 uTurn; // 标在画面上转了多少：余弦、正弦
  uniform vec3 uSunWay; // 往太阳去的方向
  uniform vec3 uFootprint; // 推开楼群的标：正中的 x、z 和边长，米。拉出大气层以后不再长
  uniform float uDistance; // 镜头到标多远，米
  uniform float uSide, uThick; // 标的边长（除以 uDistance）；半个厚度，相对边长
  uniform float uPixels; // 标的边长在画面上多少像素
  uniform float uFeet; // 标的脚压在地上的暗影有多重，离了地是 0
  uniform float uRadius; // 星球的半径（除以 uDistance），球心在原点正下方
  uniform float uTime; // 这个镜头的第几秒
  uniform float uInCity, uInSpace, uDark, uSwallow; // 进了城、到了太空、天黑、满屏的黑，各走了多少，0 到 1
  uniform vec2 uCityWaves; // 城里两圈冲击波各过了多久，秒
  uniform sampler2D uField; // 标的距离场：离轮廓多少格，里面是负的

  const float FADE0 = ${num(FADE[0])}, FADE1 = ${num(FADE[1])}; // 楼从多远开始化进地面，到多远化完（米）
  const vec3 PAPER = vec3(0.9047, 0.9047, 0.8879); // 纸白 #f4f4f2，线性的光
  const vec3 INK = vec3(0.00857); // 墨黑 #171717
  const vec3 WARM = vec3(1.0, 0.985, 0.955); // 太阳光
  const vec3 COOL = vec3(0.905, 0.95, 1.0); // 天光
  const vec3 GOLD = vec3(1.0, 0.80, 0.55); // 星球边上的金光

  // 这一格离标的轮廓多远，里面是负的；图外面接着往外加
  float field(vec2 g) {
    vec2 q = clamp(g, -23.8, 23.8);
    return texture(uField, (q + 24.0) / 48.0).r + length(g - q);
  }

  // 标所在的平面上的一点是标的第几格：标转过，就倒着转回去
  vec2 cellOf(vec2 p) {
    vec2 g = (p - uMark.xy) / uSide * 24.0;
    return vec2(g.x * uTurn.x - g.y * uTurn.y, g.x * uTurn.y + g.y * uTurn.x);
  }

  // 从 p 往 way 看，标挡剩多少光：1 是没挡。把标按厚度切成几片，一片一片查。soft 是光源有多大
  float pastMark(vec3 p, vec3 way, float soft) {
    float seen = 1.0, half_ = uThick * uSide,
      skip = length(way.xy) / max(abs(way.z), 0.05) * uThick * 24.0 * 0.5 / float(SLICES - 1);
    for (int i = 0; i < SLICES; i++) {
      float slice = uMark.z + half_ * (float(i) * 2.0 / float(SLICES - 1) - 1.0),
        reach = (slice - p.z) / way.z;
      if (reach < 0.0) continue;
      vec3 q = p + way * reach;
      float blur = max(reach / uSide * 24.0 * soft, 0.03 + skip);
      seen = min(seen, smoothstep(-1.0, 1.0, field(cellOf(q.xy)) / blur));
    }
    return seen;
  }

  // 标挡剩多少天光：往标那边看几个很宽的方向
  float skyPastMark(vec3 p, vec3 n) {
    float side = p.z > uMark.z ? -1.0 : 1.0, sum = 0.0;
    vec3 ways[WIDE];
    ways[0] = vec3(0.0, 0.35, 0.94 * side);
    ways[1] = vec3(0.0, 0.85, 0.53 * side);
    #if WIDE > 2
    ways[2] = vec3(0.55, 0.5, 0.67 * side);
    ways[3] = vec3(-0.55, 0.5, 0.67 * side);
    #endif
    for (int i = 0; i < WIDE; i++) {
      float reach = max((uMark.z - p.z) / ways[i].z, 0.0);
      vec3 q = p + ways[i] * reach;
      sum += smoothstep(-1.0, 1.0,
        field(cellOf(q.xy)) / max(reach / uSide * 13.0, 0.4 + uThick * 12.0));
    }
    return mix(1.0, sum / float(WIDE), 0.62);
  }

  // 两只脚踩着的地方：离脚越近越暗，落地全靠它
  float footShade(vec3 p) {
    vec2 cell = cellOf(p.xy);
    float dz = max(abs((p.z - uMark.z) / uSide * 24.0) - uThick * 24.0, 0.0);
    float left = length(vec2(max(abs(cell.x + 6.9) - 2.3, 0.0), dz)),
      right = length(vec2(max(abs(cell.x + 1.0) - 1.7, 0.0), dz)), near = min(left, right);
    return 1.0
      - uFeet * (0.74 * exp(-near / 0.30) + 0.30 * exp(-near / 1.6))
        * exp(-max(cell.y + 9.0, 0.0) / 1.6);
  }

  // 地平线那里的天，也是雾的颜色
  vec3 haze() {
    return mix(vec3(0.880, 0.885, 0.880), vec3(0.56, 0.60, 0.65), uInSpace);
  }
`;

/** 城里的盒子怎么摆：被标推开、推歪，冲击波过来时跳一下。place 给回世界里的位置（米），法线跟着歪。 */
export const PLACE = /* glsl */ `
  in vec4 plan, rise; // 中心的 x、z、宽、深；底、顶、随机数、种类（见 city.js）
  // 弹簧：从 0 弹到 1，freq 是每秒晃几下，damp 越小越弹
  float bounce(float t, float freq, float damp) {
    if (t <= 0.0) return 0.0;
    float w = 6.2831853 * freq, d = w * sqrt(1.0 - damp * damp);
    return 1.0 - exp(-damp * w * t) * (cos(d * t) + damp * w / d * sin(d * t));
  }
  // 冲击波到了跳一下，离标越远跳得越低
  float hop(float t, float away) {
    return t <= 0.0 ? 0.0 : pow(sin(min(t / 0.19, 1.0) * 3.14159), 2.0) * exp(-away / 1500.0);
  }
  // corner 是盒子的角（底在 0，顶在 1）
  vec3 place(vec3 corner, inout vec3 n) {
    vec2 at = plan.xy;
    vec3 p = vec3(corner.x * plan.z, mix(rise.x, rise.y, corner.y), corner.z * plan.w);
    if (rise.w < 1.5) {
      float side = uFootprint.z, seed = rise.z;
      vec2 off = at - uFootprint.xy;
      // 离标的脚多远：横着是标那么宽的一条，近了才算
      off.x -= clamp(off.x, -0.38 * side, 0.36 * side);
      float gap = length(off), away = max(gap - uThick * side, 0.0);
      vec2 way = gap > 0.01 ? off / gap : vec2(0.0, 1.0);
      float late = uCityWaves.x - away / WAVE, go = bounce(late, 2.8, 0.42),
        again = uCityWaves.y - away / (WAVE * 1.6);
      float shove = exp(-away / (0.24 * side));
      // 太近的压塌，成了脚边的一堆碎块
      float crush = go * exp(-pow(away / (0.085 * side), 2.0));
      p.y *= mix(1.0, 0.10 + 0.22 * seed, crush);
      float lean = go * (0.75 * exp(-away / (0.10 * side)) + 0.12 * exp(-away / (0.35 * side)))
        * (0.55 + 0.9 * fract(seed * 7.3))
        + 0.34 * hop(late, away) + 0.16 * hop(again, away);
      float c = cos(lean), s = sin(lean), along = dot(p.xz, way), facing = dot(n.xz, way);
      p.xz += way * (along * c + p.y * s - along);
      p.y = p.y * c - along * s;
      n.xz += way * (facing * c + n.y * s - facing);
      n.y = n.y * c - facing * s;
      p.y = max(p.y, 0.0)
        + step(0.001, rise.y) * (54.0 * hop(late, away) + 40.0 * hop(again, away));
      at += way * go * shove * 0.17 * side * (0.8 + 0.4 * fract(seed * 3.1));
    }
    p.xz += at;
    p.y *= 1.0 - smoothstep(FADE0, FADE1, uDistance); // 小到看不清时压平，落进地面的贴图里
    // 星球是圆的，越远越往下沉
    p.y -= dot(p.xz, p.xz) / (2.0 * uRadius * uDistance);
    return p;
  }
`;

/** 地上的一点 p（米）在城的那几张图里是哪里，0 到 1。 */
const ON_MAP = `(p - vec2(${num(MAP[0])}, ${num(MAP[1])})) / ${num(MAP[2])}`;
/** 城里的天光，长度都是米。楼从正上方看是一张高度图，四周的楼越高，这里越暗。 */
export const TOWN = /* glsl */ `
  uniform sampler2D uHeights; // 从正上方看，每一处最高有多高（米）
  // 图上一个点是多少米
  const float TEXEL = ${num(MAP[2])} / TOWN_SIZE;
  // 在不在图里，边上慢慢淡掉
  float onMap(vec2 q) {
    vec2 e = smoothstep(vec2(0.0), vec2(0.02), q) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - q);
    return e.x * e.y;
  }
  // p 那一带的楼有多高，wide 是看多大一片（米）
  float roof(vec2 p, float wide) {
    vec2 q = ${ON_MAP};
    return textureLod(uHeights, q, log2(max(wide / TEXEL, 1.0))).r * onMap(q);
  }
  // 楼挡剩多少天光，1 是全敞着
  float skylight(vec3 p, vec3 n) {
    float level = smoothstep(0.3, 0.9, n.y);
    #ifdef LIGHT
    // 省着算：墙只往外看，平的看四周的平均高度
    float shut = 0.0, r = 9.0;
    for (int k = 0; k < 3; k++) {
      float up = max(roof(p.xz + n.xz * r * (1.0 - level), r) - p.y, 0.0) / r;
      shut = max(shut, up);
      r *= 2.6;
    }
    return 1.0 - shut / sqrt(1.0 + shut * shut);
    #else
    float sum = 0.0, weight = 0.0;
    vec2 from = p.xz + n.xz * TEXEL * 1.6;
    for (int i = 0; i < 8; i++) {
      float angle = (float(i) + 0.35) * 0.7853982;
      vec2 way = vec2(cos(angle), sin(angle));
      float share = mix(max(dot(n.xz, way), 0.0), 1.0, level);
      if (share < 0.02) continue;
      float top = 0.0, r = 4.0;
      for (int k = 0; k < 5; k++) {
        top = max(top, (roof(from + way * r, r * 0.5) - p.y) / r);
        r *= 2.15;
      }
      sum += share * (1.0 - top / sqrt(1.0 + top * top));
      weight += share;
    }
    return sum / max(weight, 0.01);
    #endif
  }
`;
/** 城里的太阳光：影子先算成“这一处多高以上才晒得到”，用的时候查一次就够。 */
export const SUNLIT = /* glsl */ `
  uniform sampler2D uSunlitAbove; // r 是多高以上晒得到，g 是挡它的楼有多远（米）
  // 广告牌的影子：牌子太薄，单独算。中心在 at、半宽半高是 reach 的一块板，挡不挡得住 q
  float plate(vec3 q, vec2 at, vec2 reach, float soft) {
    vec2 e = abs(q.xy - at) - reach;
    return smoothstep(-soft, soft, max(e.x, e.y));
  }
  // 晒不晒得到太阳，0 到 1：广告牌和它的两条腿，再加上楼
  float sunlight(vec3 at, vec3 n) {
    float reach = (-0.6 - at.z) / uSunWay.z, seen = 1.0;
    if (reach > 0.0 && reach < 90.0) {
      vec3 q = at + uSunWay * reach;
      float w = 0.05 + reach * 0.03;
      seen = min(plate(q, vec2(0.0, ${num(BOARD.y)}), vec2(6.3, 10.85), w),
        min(plate(q, vec2(-3.6, 5.0), vec2(0.35, 6.0), w),
          plate(q, vec2(3.6, 5.0), vec2(0.35, 6.0), w)));
    }
    vec2 p = at.xz + n.xz * TEXEL * 1.5, q = ${ON_MAP};
    vec2 blocked = vec2(0.0);
    #ifdef LIGHT
    blocked = texture(uSunlitAbove, q).rg;
    #else
    vec2 e = vec2(0.6, 0.25) / TOWN_SIZE;
    blocked = 0.25
      * (texture(uSunlitAbove, q + e).rg + texture(uSunlitAbove, q - e).rg
        + texture(uSunlitAbove, q + vec2(-e.y, e.x)).rg
        + texture(uSunlitAbove, q + vec2(e.y, -e.x)).rg);
    #endif
    float w = 1.1 + blocked.y * 0.05;
    return min(seen, mix(1.0, smoothstep(-w, w, at.y + 1.0 - blocked.x), onMap(q)));
  }
`;
/** 光：太阳、天、白楼之间来回弹的光。朝上又没被挡的面正好是纸白。 */
export const LIT = /* glsl */ `
  vec3 lit(float sun, float sky, float bounce) {
    return WARM * sun * 0.60 + COOL * (0.44 * sky + bounce);
  }
`;

/** 查星球的图用的坐标（米）：离北极（标脚下）沿地面多远，就在图上多远。 */
export const CHART = /* glsl */ `
  const float R = ${num(RADIUS)}; // 星球半径，米
  vec2 chart(vec3 n) {
    float s = length(n.xz);
    return s > 1e-5 ? n.xz / s * atan(s, n.y) * R : n.xz * R;
  }
`;
