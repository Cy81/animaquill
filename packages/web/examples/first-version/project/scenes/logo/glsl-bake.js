// 载入时烘的那几张图怎么算：云的噪声、星球的地形、坡度和灯、星球上的云。
// 都是从星球正上方看，正中是标脚下；uReach 是图从中间到边多少米。
// SEED 是大陆的种子；WARP、FINE 是噪声叠几层；SIDES、HOP 是找山挡天光时看几个方向、每步远几倍。
import { CHART } from "./glsl-common.js";

/** 噪声：地形、云、灯都从它来。 */
const NOISE = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec2 vScreen;
  out vec4 o;
  // 每一格一个固定的随机方向
  vec3 hash3(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0;
  }
  // 平滑的起伏，-1 到 1
  float noise3(vec3 x) {
    vec3 i = floor(x), w = fract(x), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
    #define CORNER(a) dot(hash3(i + a), w - a)
    return mix(mix(mix(CORNER(vec3(0, 0, 0)), CORNER(vec3(1, 0, 0)), u.x),
      mix(CORNER(vec3(0, 1, 0)), CORNER(vec3(1, 1, 0)), u.x), u.y),
      mix(mix(CORNER(vec3(0, 0, 1)), CORNER(vec3(1, 0, 1)), u.x),
        mix(CORNER(vec3(0, 1, 1)), CORNER(vec3(1, 1, 1)), u.x), u.y),
      u.z);
  }
  // 起伏叠 n 层，一层比一层细
  float fbm(vec3 p, int n) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < n; i++) {
      s += a * noise3(p);
      p = p * 2.03 + 17.17;
      a *= 0.5;
    }
    return s;
  }
`;
/** 图上的一点（米）是星球的哪里：从球心往外的方向。 */
const GROUND = /* glsl */ `
  ${CHART}
  uniform float uReach;
  vec3 place(vec2 q) {
    float d = length(q), a = d / R;
    return d < 1e-3 ? vec3(0.0, 1.0, 0.0) : vec3(q.x / d * sin(a), cos(a), q.y / d * sin(a));
  }
`;
/** 无缝的云噪声：r 是一团一团的云。 */
export const cloudTile = /* glsl */ `
  ${NOISE}
  // 走出右边就从左边回来
  vec3 wrap(vec3 i, float n) {
    return vec3(mod(i.xy, n), i.z);
  }
  // 一层起伏，一张图里有 n 格，左右上下都接得上
  float tile(vec2 p, float n, float z) {
    vec3 x = vec3(p * n, z), i = floor(x), w = fract(x),
      u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
    #define WRAPPED(a) dot(hash3(wrap(i + a, n)), w - a)
    return mix(mix(mix(WRAPPED(vec3(0, 0, 0)), WRAPPED(vec3(1, 0, 0)), u.x),
      mix(WRAPPED(vec3(0, 1, 0)), WRAPPED(vec3(1, 1, 0)), u.x), u.y),
      mix(mix(WRAPPED(vec3(0, 0, 1)), WRAPPED(vec3(1, 0, 1)), u.x),
        mix(WRAPPED(vec3(0, 1, 1)), WRAPPED(vec3(1, 1, 1)), u.x), u.y),
      u.z);
  }
  void main() {
    vec2 p = vScreen * 0.5 + 0.5;
    float s = 0.0, a = 0.5, n = 4.0;
    for (int i = 0; i < 6; i++) {
      s += a * (1.0 - 2.2 * abs(tile(p, n, 0.5 + float(i) * 3.1)));
      n *= 2.0;
      a *= 0.52;
    }
    o = vec4(clamp((s - 0.36) * 1.75, 0.0, 1.0), 0.0, 0.0, 1.0);
  }
`;
/** 地有多高（r；g 是没修过的高低，查海陆用）。0 是海面；海岸有一道小坎，像一层一层的模型。 */
export const height = /* glsl */ `
  ${NOISE} ${GROUND}
  void main() {
    vec3 n = place(vScreen * uReach), p = n * 2.05 + vec3(SEED);
    vec3 w = vec3(fbm(p * 1.4 + 3.1, WARP), fbm(p * 1.4 + 9.7, WARP), fbm(p * 1.4 + 21.3, WARP));
    float low = fbm(p + w * 0.40, FINE) + 0.10 * exp(-pow(length(vScreen * uReach) / 52e3, 2.0))
      + 0.035;
    float ridge = 0.0, a = 0.5, q = 1.0;
    vec3 k = p * 2.9 + w * 0.22;
    for (int i = 0; i < FINE - 2; i++) {
      float r = 1.0 - abs(noise3(k)) * 1.9;
      r *= r;
      ridge += a * r * q;
      q = clamp(r * 1.4, 0.0, 1.0);
      k = k * 2.07 + 5.3;
      a *= 0.5;
    }
    float land = smoothstep(-0.0035, 0.0035, low),
      inland = smoothstep(0.02, 0.20, low) * smoothstep(-0.02, 0.22, fbm(n * 3.1 + 11.0, 3));
    float h = land * (0.016 + 0.16 * low + 0.15 * inland * smoothstep(0.30, 1.05, ridge))
      + (1.0 - land) * max(low * 0.10, -0.02);
    o = vec4(h, low, 0.0, 1.0);
  }
`;
/** 从高低算出两张图。一张是高、两个方向的坡度、敞着多少天光；一张是海陆、城市的灯、有多少人。 */
export const relief = /* glsl */ `
  ${NOISE.replace("out vec4 o;", "layout(location = 0) out vec4 o;")} ${GROUND}
  layout(location = 1) out vec4 life;
  uniform sampler2D uMap;
  uniform float uTexels;
  // 旁边 e 个点那里有多高
  float heightAt(vec2 e) {
    return texture(uMap, vScreen * 0.5 + 0.5 + e / uTexels).r;
  }
  // 每一格里城的位置
  vec2 cell(vec2 p) {
    vec3 k = hash3(vec3(p, 7.7));
    return k.xy * 0.42 + 0.5;
  }
  void main() {
    float texel = 2.0 * uReach / uTexels, h = heightAt(vec2(0.0)),
      low = texture(uMap, vScreen * 0.5 + 0.5).g;
    vec2 slope = vec2(heightAt(vec2(1, 0)) - heightAt(vec2(-1, 0)),
      heightAt(vec2(0, 1)) - heightAt(vec2(0, -1)))
      / (2.0 * texel) * R;
    float shut = 0.0, dither = 6.2831 * fract(sin(dot(vScreen, vec2(127.1, 311.7))) * 43758.5);
    for (int i = 0; i < SIDES; i++) {
      float an = (float(i) + 0.5) * 6.283185 / float(SIDES);
      vec2 d = vec2(cos(an), sin(an));
      float top = 0.0;
      for (float r = 1.5; r < 40.0; r *= HOP) top = max(top,
        (heightAt(d * r) - h) / (r * texel) * R * 0.45);
      shut += top / sqrt(1.0 + top * top);
    }
    // 灯：沿海、平原上才有城；城是一团团的点，城和城之间有路
    vec2 q = vScreen * uReach;
    vec3 n = place(q);
    float land = smoothstep(-0.001, 0.001, low),
      people = smoothstep(0.02, 0.24, fbm(n * 7.0 + 40.0, 3) + 0.16 * exp(-max(low, 0.0) / 0.035))
        * land * (1.0 - smoothstep(0.10, 0.2, h));
    // 大小两种城
    float lights = 0.0;
    for (int big = 0; big < 2; big++) {
      float g = big == 0 ? 1050.0 : 2700.0;
      vec2 p = q / g + float(big) * 31.7, i0 = floor(p);
      float best = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 i = i0 + vec2(x, y);
        float on = hash3(vec3(i, 3.3 + float(big))).x * 0.5 + 0.5;
        float d = length(p - i - cell(i)) * g / (big == 0 ? 170.0 : 300.0);
        best += smoothstep(1.02 - people * (big == 0 ? 0.62 : 0.55),
          1.10 - people * (big == 0 ? 0.62 : 0.55), on)
          * exp(-d * d) * (big == 0 ? 0.5 : 1.0) * (0.25 + 0.75 * on * on);
      }
      lights += best;
    }
    // 路：离最近的两座城一样远的地方；和大城自己的一团光
    {
      vec2 p = q / 15000.0 + 3.7, i0 = floor(p);
      float a = 9.0, b = 9.0;
      vec2 bend = vec2(noise3(n * 34.0), noise3(n * 34.0 + 8.0)) * 0.35;
      p += bend;
      i0 = floor(p);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 i = i0 + vec2(x, y);
        float d = length(p - i - cell(i));
        if (d < a) {
          b = a;
          a = d;
        } else b = min(b, d);
      }
      lights += 0.20 * people * exp(-pow((b - a) * 15000.0 / 190.0, 2.0))
        + people * people
          * (0.55 * exp(-pow(a * 15000.0 / 900.0, 2.0)) + 0.16 * exp(-a * 15000.0 / 2600.0));
    }
    o = vec4(h, slope, 1.0 - shut / float(SIDES));
    life = vec4(land, min(lights, 1.0), people, 1.0);
  }
`;
/** 星球上的云：一条一条的云带，外加两个气旋。 */
export const globeClouds = /* glsl */ `
  ${NOISE} ${GROUND}
  // 把云绕着 c 拧成气旋
  vec3 twist(vec3 n, vec3 c, float size, float turn) {
    float d = length(n - c) / size, a = turn * exp(-d * d);
    return n * cos(a) + cross(c, n) * sin(a) + c * dot(c, n) * (1.0 - cos(a));
  }
  void main() {
    vec3 n = place(vScreen * uReach), c1 = normalize(vec3(0.52, 0.62, 0.60)),
      c2 = normalize(vec3(-0.62, 0.55, 0.42));
    float d1 = length(n - c1);
    vec3 m = twist(twist(n, c1, 0.17, 5.2), c2, 0.2, -3.6);
    vec3 w = vec3(fbm(m * 2.2, WARP), fbm(m * 2.2 + 7.7, WARP), fbm(m * 2.2 + 15.1, WARP));
    float s = fbm(m * vec3(3.2, 3.2, 5.2) + w * 1.5 + 2.7, FINE - 3), big = fbm(m * 1.7 + 30.0, 3);
    float d = smoothstep(0.05, 0.27, s + 0.8 * big + 0.02 + 0.22 * exp(-pow(d1 / 0.13, 2.0)));
    d *= 1.0 - 0.95 * exp(-pow(d1 / 0.012, 2.0));
    o = vec4(d, 0.0, 0.0, 1.0);
  }
`;

/** 画满整张图。 */
export const wholeVertex = /* glsl */ `
  out vec2 vScreen;
  in vec3 position;
  void main() {
    vScreen = position.xy;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
