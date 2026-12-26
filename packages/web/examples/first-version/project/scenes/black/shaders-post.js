// 画完以后的几步：缩小、景深、光晕、调色。
import { HEAD } from "./shaders-common.js";

/** 缩小：四个点平均。 */
export const SHRINK = `${HEAD}
uniform sampler2D uImage; uniform vec2 uStep; out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy * uStep, e = uStep * .25;
  color = .25 * (texture(uImage, uv + e) + texture(uImage, uv - e)
      + texture(uImage, uv + vec2(e.x, -e.y)) + texture(uImage, uv + vec2(-e.x, e.y)));
}`;

/** 两倍大的图缩成一倍：太亮的一点压一压再平均，尖上就不闪。 */
export const SETTLE = `${HEAD}
uniform sampler2D uImage; out vec4 color;
void main() {
  ivec2 o = ivec2(gl_FragCoord.xy) * 2;
  vec4 sum = vec4(0.); float all = 0., depth = 1e9;
  for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) {
    vec4 c = texelFetch(uImage, clamp(o + ivec2(x, y), ivec2(0), textureSize(uImage, 0) - 1), 0);
    vec2 f = abs(vec2(x, y) - .5);
    float w = exp(-dot(f, f) * .9) / (1. + 1.1 * max(c.r, max(c.g, c.b)));
    sum += c * w;
    all += w;
    if (f.x < 1. && f.y < 1.) depth = min(depth, c.a);
  }
  color = vec4(sum.rgb / all, depth);
}`;

/** 景深：每个点看周围一圈，谁的光斑大到能盖过来就算谁的。 */
export const DEPTH = `${HEAD}
uniform sampler2D uImage;
uniform vec4 uLens;   // 对焦在多远、光斑多大、最大多大、取多少点
out vec4 color;
// 这么远的一点，糊开的光斑有多大
float spot(float z) { return clamp(abs(1. - uLens.x / z) * uLens.y, 0., uLens.z); }
void main() {
  vec2 uv = gl_FragCoord.xy / SIZE;
  vec4 here = texture(uImage, uv);
  float own = spot(here.a), all = 1.;
  vec3 sum = here.rgb;
  for (float i = .5; i < uLens.w; i++) {
    float r = i / uLens.w * uLens.z; vec2 o = vec2(cos(i * 2.39996), sin(i * 2.39996)) * r;
    vec4 c = texture(uImage, uv + o / SIZE);
    float s = spot(c.a);
    if (c.a > here.a) s = min(s, own * 2.);
    float m = smoothstep(r - 1., r + 1., s) / max(s * s, 1.) * r * uLens.z / uLens.w * 2.4;
    sum += c.rgb * m;
    all += m;
  }
  color = vec4(sum / all, here.a);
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

/** 最后一步：叠上光晕，压暗四角，调色，加一点颗粒。 */
export const FINISH = `${HEAD}
uniform sampler2D uImage, uNear, uFar;
uniform float uGlow, uSeed, uShade;   // 光晕多亮、颗粒的随机数、四角压多暗
out vec4 color;
// 每个点一个随机数，每一帧都换
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031 + uSeed);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 uv = gl_FragCoord.xy / SIZE; vec3 c = texelFetch(uImage, ivec2(gl_FragCoord.xy), 0).rgb;
  c += (texture(uNear, uv).rgb * .07 + texture(uFar, uv).rgb * .09) * uGlow;
  vec2 v = (uv - vec2(.5, .55)) * vec2(.9, 1.); c *= 1. - uShade * smoothstep(.28, .78, length(v));
  // 胶片一样的肩和趾：黑压得住，亮的地方慢慢到顶
  c = max(c, 0.); c *= c / (c + .03); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c = mix(vec3(5. / 255.), vec3(1.), c);
  color = vec4(c + (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.7) - 1.) / 255. * 1.3, 1.);
}`;
