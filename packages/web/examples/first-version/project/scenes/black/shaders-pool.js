// 液面的着色器：一个铺满画面的三角形，每个点沿着视线找到液面，再照上灯。字和它脚下的倒影都在这里。
import { HEAD, LAMPS, LIVING } from "./shaders-common.js";

/** 液面在高度图上：只记多高。 */
export const POOL_HEIGHT = `${HEAD}${LIVING}
uniform vec4 uWindow;
uniform vec2 uPixels;
out vec4 color;
void main() {
  color = vec4(pool((gl_FragCoord.xy / uPixels * 2. - 1.) * uWindow.zw + uWindow.xy).x, 0., 0., 1.);
}`;

/** 镜头里看到的液面。 */
export const POOL = `${HEAD}${LIVING}${LAMPS}
uniform float uCeiling, uSplash;  // 液面最高到多高；字砸下来，光泼得多亮
uniform vec2 uClip;               // 镜头看得见的最近、最远
uniform float uFoot;              // 最下面一行字的脚在哪
uniform bool uMoved;              // 字或花有没有被挪过
uniform vec3 uPullX, uPullY;      // 把挪过的画面拉回原处：新的 x、y 各由 x、y、1 乘出来
// 穿过画面上这一点的视线
vec3 rayAt(vec2 at) { return normalize((uRight * (at.x - 540.) + uTop * (at.y - 1060.)) / uLens - uBack); }
void main() {
  vec2 at = gl_FragCoord.xy * .5;
  vec3 ray = normalize((uRight * (at.x - 540.) + uTop * (at.y - 1060.)) / uLens - uBack);
  // 字或花被挪开时，这里画的是挪之前在那一点的东西
  if (uMoved) ray = rayAt(vec2(dot(uPullX, vec3(at, 1.)), dot(uPullY, vec3(at, 1.))));
  if (ray.z > -.01) { color = vec4(0., 0., 0., 1e4); gl_FragDepth = 1.; return; }
  // 从最高的地方往下走，穿进液面就在两步之间细找
  float a = max((uCeiling - uEye.z) / ray.z, 0.), b = (-1. - uEye.z) / ray.z, s = b, before = a,
      gap = uCeiling;
  if (uCeiling > 1.) for (int i = 1; i <= 22; i++) {
    float x = mix(a, b, float(i) / 22.);
    vec3 q = uEye + ray * x;
    float over = q.z - pool(q.xy).x;
    if (over < 0.) {
      for (int k = 0; k < 4; k++) {
        float mid = mix(before, x, clamp(gap / (gap - over), .05, .95));
        q = uEye + ray * mid;
        float o = q.z - pool(q.xy).x;
        if (o < 0.) {
          x = mid;
          over = o;
        } else {
          before = mid;
          gap = o;
        }
      }
      s = x;
      break;
    }
    before = x; gap = over;
  }
  vec3 p = uEye + ray * s, h = pool(p.xy), n = normalize(vec3(-h.yz, 1.)), v = -ray;
  vec4 g = glyph(p.xy);
  float r = length(p.xy), beat = beatAt(p.xy); vec3 light = vec3(0.);
  if (uMound.z > 0.) {
    if (g.a > -1.5) {
      light += outline(p.xy, g, beat, 0.) * 1.35 * uWord.x * uCalm;
      light += liquid(p.xy, g) * uWord.x * uCalm;
      light += filled(p.xy, g, beat) * uWord.x;
    }
    if (g.a < 1.) {
      // 砸下来的那一下，字的光泼在四周的液面上
      light += (exp(g.a / 9.) + .35 * exp(g.a / 46.)) * uSplash * metal(hue(film(thickness(p.xy), .8)))
          * (1. - smoothstep(-1., 1., g.a));
      // 字脚下的倒影：越往下越淡，被液面轻轻揉开
      float low = uFoot - p.y;
      if (low > 0. && low < 125.) {
        float ripple = (2. + low * .07) * sin(p.y / 9. + uT * 5. + 1.5 * sin(p.x / 90.));
        vec2 u = vec2(p.x + ripple, uFoot + low * 1.06);
        vec4 k = glyph(u);
        light += outline(u, k, beatAt(u), 2.5 + low * .05) * exp(-low / 36.) * smoothstep(0., 8., low)
            * smoothstep(120., 40., low) * .13 * uWord.x * uCalm;
      }
    }
  }
  // 花脚下的液面映着灯：两道宽的软光带，跟着低音轻轻荡
  if (uMound.w > .01) {
    float sway = 26. * sin(atan(p.y, p.x) * 5. + uT * 4.) + 40. * knock(uT - .375, 5.),
        one = (r - 520. - sway) / 24., two = (r - 610. - 1.4 * sway) / 14.;
    light += uMound.w * uGain.x * vec3(.92, .96, 1.) * (.075 * exp(-one * one) + .045 * exp(-two * two))
        * smoothstep(.1, -.8, p.y / max(r, 1.)) * (.55 + .45 * sin(p.x / 120. + 1.));
  }
  // 上下两头各留一点极暗的流彩。它们是背景，字挪开了也留在原处
  vec2 back = p.xy;
  if (uMoved) { vec3 still = rayAt(at); back = uEye.xy + still.xy * (-1. - uEye.z) / still.z; }
  float y = at.y, ends = max(smoothstep(420., 60., y), smoothstep(1720., 1900., y)),
      fold = sin(back.y / 70. + 1.6 * sin(back.x / 300. + uShift * 5.) + uShift * 6.);
  light += uCalm * ends * .010 * pow(max(fold, 0.), 6.) * film(thickness(back) + 100., .8);

  color = vec4(min(light, vec3(6.)), dot(uEye - p, uBack));
  float deep = ((uClip.y + uClip.x) - 2. * uClip.y * uClip.x / color.a) / (uClip.y - uClip.x);
  gl_FragDepth = clamp(.5 + .5 * deep, 0., 1.);
}`;
