// 标的立体：一块缎面的黑，从头到尾是画面里最黑的东西；日食时光从背后绕过它的边。
import { COMMON } from "./glsl-common.js";

/** 把 mark.js 挤出来的立体摆到世界里：xy 按格子放大、转过，z 是厚度。 */
export const markVertex = /* glsl */ `
  ${COMMON}
  in vec3 position;
  in vec4 own; // 轮廓往外的方向、朝正面还是朝侧面（0 到 π/2）、比正面低多少格
  out vec3 vWorld, vNormal;
  out vec2 vCell; // 在标的哪一格
  out float vTurn, vDeep; // 朝正面还是朝侧面；从正面（0）到背面（1）
  // 跟着标一起转
  vec2 turned(vec2 p) {
    return vec2(p.x * uTurn.x + p.y * uTurn.y, p.y * uTurn.x - p.x * uTurn.y);
  }
  void main() {
    // 一格多大、半个厚度、圆角在薄的时候收小多少
    float unit = uSide / 24.0, half_ = uThick * uSide, soft = min(1.0, half_ / unit / 0.34 * 0.8);
    vec3 p = uMark + vec3(turned(position.xy) * unit, position.z * (half_ - own.w * unit * soft));
    vNormal = vec3(turned(own.xy) * sin(own.z), position.z * cos(own.z));
    vDeep = 0.5 - 0.5 * position.z;
    vCell = position.xy;
    vTurn = own.z;
    vWorld = p;
    gl_Position = uView * vec4(p - uCamera, 1.0);
  }
`;
/** 标的颜色。 */
export const markFragment = /* glsl */ `
  ${COMMON}
  uniform float uRimLight; // 日食时边上那圈光有多亮
  uniform vec2 uSunOnMark; // 太阳在标的哪一格后面
  in vec3 vWorld, vNormal;
  in vec2 vCell;
  in float vTurn, vDeep;
  out vec4 o;
  void main() {
    vec3 look = vWorld - uCamera;
    float dist = length(look);
    vec3 ray = look / dist;
    // 埋在地里的、被星球挡住的不画：视线先碰到星球就算挡住（解一元二次方程）
    float B = dot(uCamera, ray) + uRadius * ray.y,
      C = dot(uCamera, uCamera) + 2.0 * uRadius * uCamera.y, inside = B * B - C;
    if (uInCity > 0.6 && B < 0.0 && inside > 0.0 && C / (-B + sqrt(inside)) < dist) discard;
    vec3 normal = normalize(vNormal), mirror = reflect(ray, normal);
    // edge 是圆角和侧面；day 是天还亮；model 是已经到了城里
    float edge = sin(vTurn), day = (1.0 - uDark) * (1.0 - uSwallow),
      model = smoothstep(0.5, 1.0, uInCity);
    float grazing = pow(1.0 - max(dot(-ray, normal), 0.0), 4.0);
    // 缎面的黑：正面下半截映着白的地，上沿有一道天光；圆角和侧面映着天
    vec3 around = mix(vec3(0.30, 0.31, 0.33), vec3(0.95), smoothstep(-0.25, 0.6, mirror.y));
    float gloss = edge * (0.035 + 0.35 * grazing)
      + pow(max(dot(mirror, uSunWay), 0.0), 24.0) * 0.5 * edge;
    float low = smoothstep(9.5, -9.0, vCell.y), front = (1.0 - edge) * step(vDeep, 0.5);
    float sheen = exp(-pow((vCell.y + 0.55 * vCell.x - 15.0 + 30.0 * smoothstep(0.74, 1.62, uTime))
      / 2.3,
      2.0)); // 一道天光慢慢扫下来
    vec3 c = INK + around * gloss * uInCity * day;
    c += front * model * day
      * (vec3(0.92, 0.96, 1.0) * (0.0015 + 0.0265 * low + 0.036 * sheen) * (1.0 - 0.72 * uInSpace));
    // 贴着地的那一截沉下去
    c *= mix(1.0, 0.45 + 0.55 * smoothstep(-9.3, -8.2, vCell.y), model * day * (1.0 - uInSpace));
    c = mix(c, haze(),
      (1.0 - exp(-max(dist - 0.75, 0.0) * mix(0.13, 0.36, uInCity))) * 0.10 * (1.0 - uInSpace)
        * step(0.5, uInCity));
    // 日食：光从背后绕过圆角，离太阳近的地方最亮
    float side = 0.16 + 1.5 * exp(-length(vCell - uSunOnMark) / 7.0);
    c += vec3(1.0, 0.86, 0.66) * uDark * uRimLight * side * smoothstep(0.6, 1.0, edge)
      * (0.012 + 1.5 * pow(vDeep, 5.0)) * (0.3 + grazing) * (1.0 - uSwallow);
    o = vec4(c, 1.0 / dist);
  }
`;
