// 天空：正午、黄昏、夜里，还有最后满天龙的那片天，都是这一支着色器，只换颜色。
// 云是一层一层往后退的积云；右半边“一拍改一样”用到的彩虹、烟花、极光、雨、气球也在这里。
import { MOON_GLSL } from "../../code/moon.js";
import { COMMON } from "./glsl.js";

export const SKY = `${COMMON}
${MOON_GLSL}
uniform vec3 uTop, uMid, uLow, uLit, uDim, uGlowC, uLand; uniform vec4 uSun; uniform float uStars, uMoon, uCloud, uHills, uRim, uTint, uLift, uFar;
uniform vec4 uToyA, uToyB; uniform float uFlash;   // A 彩虹 烟花（过了几秒） 气球 极光；B 雨 撒花 金 红
// 一层云：base 是云底在哪一行，size 是一团多大，deep 是多远（0 近 1 远）
vec4 bank(vec2 p, float base, float size, float seed, float deep){
  vec2 q = vec2(p.x + uScroll * 1080. * mix(.9, .05, deep), p.y) / size + vec2(seed, seed * .37);
  float up = (base - p.y) / size, tall = nz(vec2(q.x * .13, seed * .61)).r;
  float room = smoothstep(.3, .6, tall);                                            // 有的地方堆得高，有的地方空着
  #define D(k) (nz((k) * .31).g * .68 + nz((k) * .83 + .37).g * .32)
  float d = D(q) + room * 1.15 - .42 - max(up, 0.) * 1.05 + min(up, 0.) * -.2, a = smoothstep(.0, .035, d - .5);
  if (a <= 0.) return vec4(0.);
  vec2 l = normalize(uSun.xy - p); float s1 = D(q + l * .05), s2 = D(q + l * .16), here = D(q);
  float lit = clamp(.5 + (here - s1) * 3.4 + (here - s2) * 1.7 + up * .3 - .1, 0., 1.);
  vec3 c = mix(uDim, uLit, smoothstep(.12, .82, lit));
  float edge = (1. - smoothstep(0., .13, d - .5)); c += uGlowC * edge * uRim * (.3 + exp(-length(uSun.xy - p) / 420.) * 1.6);
  c = mix(c, uLow, deep * .55 + .25 * smoothstep(0., -1.2, up));
  return vec4(c, a); }
float hill(float x, float seed){ return nz(vec2(x, seed)).r * .7 + nz(vec2(x * 3.1, seed + .3)).r * .22; }
vec3 stars(vec2 p){ vec3 c = vec3(0.); for (int k = 0; k < 3; k++) { float n = 46. + float(k) * 34.; vec2 g = (p + vec2(uScroll * 30., 0.)) / n, i = floor(g), f = fract(g); float r = h2(i + float(k) * 9.); if (r < .68) continue;
    vec2 q = vec2(h2(i + 3.), h2(i + 7.)) * .7 + .15; float m = pow(h2(i + 11.), 4.), d = length(f - q) * n; c += mix(vec3(.55,.68,1.), vec3(1.,.86,.66), h2(i + 5.)) * smoothstep(1.6 + 2.2 * m, .4, d) * (.35 + 2.6 * m) * (.7 + .3 * sin(uT * 4. + r * 90.)); } return c; }
vec3 paint(vec2 p){
  p.x -= uShift; vec2 q = p; float y = p.y / R.y;
  vec3 c = mix(uTop, uMid, smoothstep(.0, .42, y)); c = mix(c, uLow, smoothstep(.36, .74, y));
  float ds = length(p - uSun.xy);
  c += stars(p) * uStars * smoothstep(1300., 300., p.y);
  c += uGlowC * (exp(-ds / (uSun.z * 1.6)) * .5 + exp(-ds / (uSun.z * 5.)) * .2) * uSun.w;
  vec2 dir = p - uSun.xy; float an = atan(dir.y, dir.x);
  c += uGlowC * uFar * pow(nz(vec2(an * .9, uT * .02)).r, 3.) * exp(-ds / 900.) * .9;                  // 光柱
  // 夜里：上一场刚拖大的那轮月亮，压在云海后面。比原来暗，白色的人飞在前面才分得开
  float disc = 0.;
  if (uMoon > 0.) { vec4 m = moon(p); disc = m.a; vec3 mc = m.rgb * c3(0xccd6fa) * .80; mc = mc / (1. + mc * .55) + vec3(.010, .014, .045); c = mix(c, mc, m.a) + moonHalo(p) * 1.5 * (1. - m.a); }
  else c = mix(c, uGlowC * 1.1 + .25, smoothstep(uSun.z * .42, uSun.z * .4, ds) * min(uSun.w, 1.));
  // 极光
  if (uToyA.w > 0.) for (int k = 0; k < 3; k++) { float f = float(k), x = p.x / 900., w = 420. + f * 150. + 200. * (nz(vec2(x * .35 + f * .3, uT * .06 + f * .2)).r - .5) * 2.4, u = (w - p.y) / (330. + 90. * f); float curtain = smoothstep(-.06, .02, u) * exp(-max(u, 0.) * 2.3) * (.45 + .9 * nz(vec2(x * 1.6 + f, uT * .05)).b); c += mix(c3(0x2dffb0), c3(0xb55cff), clamp(u * 1.3 + f * .15, 0., 1.)) * curtain * .8 * uToyA.w * (1. - .6 * disc); }
  // 彩虹：从左下跨到右上
  if (uToyA.x > 0.) { float r = length(p - vec2(300., 1250.)) - 760., k = r / 170.; if (k > 0. && k < 1. && atan(-(p.y - 1250.), p.x - 300.) > 3.15 - uToyA.x * 3.3) { float n = floor((1. - k) * 6.); vec3 b = n < 1. ? c3(0xff5a5a) : n < 2. ? c3(0xffa03a) : n < 3. ? c3(0xffe14d) : n < 4. ? c3(0x5fe08a) : n < 5. ? c3(0x4fb8ff) : c3(0xa77bff); b = n < 0. ? c : b; c = mix(c, b, .86 * smoothstep(0., .02, k) * smoothstep(1., .98, k)); } }
  // 烟花
  if (uToyA.y >= 0.) for (int k = 0; k < 5; k++) { float f = float(k), t = uToyA.y - f * .27; if (t < 0.) continue; t = mod(t, 1.35); vec2 at = vec2(140. + 800. * h1(f + 2.), 300. + 420. * h1(f + 8.)), d = p - at; d.y -= 130. * t * t; float r = length(d), a = atan(d.y, d.x) + f, n = 22., cell = floor(a / 6.2832 * n), da = abs(fract(a / 6.2832 * n) - .5) / n * 6.2832 * r, reach = 330. * (1. - exp(-t * 4.5)) * (.8 + .3 * h1(cell + f * 7.));
    float line = smoothstep(7. * (1. - t * .5), 0., da) * smoothstep(reach, reach - 12., r) * smoothstep(reach * .35 + 170. * t, reach, r); vec3 col = k % 3 == 0 ? c3(0xffd35c) : k % 3 == 1 ? c3(0xff6fa8) : c3(0x7fe3ff); c += col * (line * 4. * exp(-t * 1.6) + exp(-r / 60.) * exp(-t * 16.) * 6.); }
  // 远山、云、近处的草地
  if (uCloud > 0.) { vec4 b = bank(p, 1010. + uLift + 190. * uMoon, 520., .13, .92); c = mix(c, b.rgb, b.a * uCloud); b = bank(p, 1130. + uLift + 170. * uMoon, 640., .47, .72); c = mix(c, b.rgb, b.a * uCloud); }
  if (uHills > 0.) {
    for (int k = 0; k < 4; k++) { float f = float(k) / 3., x = p.x / 1080. * mix(.55, .22, f) + uScroll * mix(.08, .42, f * f) + float(k) * .37, top = mix(1150., 1560., f) - hill(x, .2 + f * .5) * mix(260., 330., f); if (p.y < top - 6.) continue;
      float slope = hill(x + .01, .2 + f * .5) - hill(x - .01, .2 + f * .5), under = (p.y - top) / 420.;
      vec3 g = mix(mix(uLow, uLand, .38 + f * .6), uLit * uLand * 1.6, clamp(.45 + slope * 9., 0., 1.) * .55 * (1. - under));
      vec2 w = vec2(x * mix(5., 3.2, f), under * mix(4., 1.6, f)); float blade = mix(.5, nz(w * vec2(.9, .3)).b, f), wind = nz(vec2(x * 1.6 - uT * .22, under * .4)).r;
      g *= .84 + .34 * blade; g += uLand * uLit * smoothstep(.55, .8, wind) * .5 * f; g *= 1. - .35 * smoothstep(0., .9, under);
      float tree = nz(vec2(x * 7., f + .1)).g - .52 - (top - p.y) * -.0; // 山脊上的树
      vec2 fl = vec2(x * 1080. / mix(.55, .22, f), p.y) / 34., fi = floor(fl); float bloom = step(.8, h2(fi)) * step(.9, f) * smoothstep(.17, .11, length(fract(fl) - .5 - (vec2(h2(fi + 2.), h2(fi + 6.)) - .5) * .6)); g = mix(g, h2(fi + 3.) > .5 ? vec3(1.) : c3(0xffd23d), bloom * step(.05, under));
      c = mix(c, g, smoothstep(top - 1.5, top + 1.5, p.y + tree * 9. * step(k == 3 ? 9. : 0., 1.)) * uHills); }
  }
  if (uCloud > 0.) { vec4 b = bank(p, 1390. + uLift, 760., .81, .42); c = mix(c, b.rgb, b.a * uCloud * (1. - uHills)); b = bank(p, 1640. + uLift, 940., .29, .15); c = mix(c, b.rgb, b.a * uCloud * (1. - uHills)); }
  // 气球
  if (uToyA.z > 0.) for (int k = 0; k < 9; k++) { float f = float(k), up = uToyA.z * (300. + 160. * h1(f)) ; vec2 at = vec2(60. + 960. * h1(f + 4.) + sin(uT * 1.7 + f) * 24., 1950. - up * 1.9 + 420. * h1(f + 1.)); vec2 d = (p - at) / (46. + 34. * h1(f + 6.)); d.y *= .86; float r = length(d); if (r < 1.) { vec3 b = k % 4 == 0 ? c3(0xff4d5e) : k % 4 == 1 ? c3(0xffc52e) : k % 4 == 2 ? c3(0x38b6ff) : c3(0xff8ad0); b *= .72 + .4 * smoothstep(.9, -.9, d.y + d.x * .5); b += smoothstep(.24, .1, length(d - vec2(-.35, -.42))) * .8; c = mix(c, b, smoothstep(1., .97, r)); } else if (abs(d.x + .08 * sin(d.y * 4. + uT * 3.)) < .025 && d.y > .9 && d.y < 3.4) c = mix(c, vec3(.8), .6); }
  // 龙和人：朝光的一边镶一道亮边，轮廓外面透一点光
  vec2 g = q + vec2(uShift, 0.); vec4 h = hero(g, 0.); vec2 to = normalize(uSun.xy - q + .01) * 9.;
  c += uGlowC * haze(g, 5.).a * .10 * uRim * (1. - h.a);
  if (h.a > .003) { vec3 k = plain(h); float w = white(k);
    if (uToyB.z + uToyB.w > 0.) { float l = luma(k); vec3 gold = mix(c3(0x7a3d00), c3(0xffdf70), smoothstep(.0, .55, l)) + smoothstep(.5, .9, l) * .5, red = mix(c3(0x5c0518), c3(0xff5a3c), smoothstep(.0, .45, l)) + c3(0xffc24d) * smoothstep(.45, .9, l) * .6; k = mix(k, mix(gold, red, uToyB.w), (1. - w) * max(uToyB.z, uToyB.w)); }
    k *= mix(vec3(1.), uLit, uTint * (1. - w * .55)); float dz = texture(uDepth, vec2(g.x, R.y - g.y) / R).r, far = 240. / (400.3 - (2. * dz - 1.) * 399.7), rim = clamp(h.a - hero(g + to, 1.).a, 0., 1.) * mix(.12, 1., smoothstep(30., 20., far)); k += uGlowC * rim * uRim * 1.5;
    c = c * (1. - h.a) + k * h.a; }
  // 雨、撒花：在最前面
  if (uToyB.x > 0.) { float s = 0.; for (int k = 0; k < 3; k++) { float f = float(k), z = 34. + f * 26.; vec2 r = p + vec2(p.y * .16, 0.); float col = floor(r.x / z), off = h1(col + f * 31.); float v = fract(r.y / 900. - uT * (2.1 + off + f * .4) + off * 7.); s += smoothstep(1.4 + f, 0., abs(fract(r.x / z) - .5) * z) * smoothstep(.1 + .04 * f, 0., v) * (.35 + .2 * f); } c = mix(c, c3(0xcfe6ff), clamp(s, 0., .8) * uToyB.x); }
  c += uFlash * uGlowC;
  return c; }`;

/** 几套颜色。sun 是 [x, y, 半径, 多亮]。 */
export const MOODS = {
  night: {
    top: "#0b0f2a",
    mid: "#241c52",
    low: "#4a3a78",
    lit: "#c3b7f2",
    dim: "#3b2f6e",
    glow: "#8e9cff",
    land: "#1b2350",
    sun: [620, 640, 66, 0.55],
    stars: 1,
    moon: 1,
    cloud: 1,
    hills: 0,
    rim: 0.7,
    tint: 0.35,
    far: 0,
  },
  day: {
    top: "#0a5fd0",
    mid: "#3fa4f0",
    low: "#c3ecff",
    lit: "#ffffff",
    dim: "#8dbbe6",
    glow: "#fff3c8",
    land: "#6cc23c",
    sun: [890, 250, 120, 1],
    stars: 0,
    moon: 0,
    cloud: 1,
    hills: 1,
    rim: 0.5,
    tint: 0.1,
    far: 0,
  },
  dusk: {
    top: "#3a2a7c",
    mid: "#e8567a",
    low: "#ffc27a",
    lit: "#ffd9a0",
    dim: "#a04a86",
    glow: "#ffb04a",
    land: "#c87a3a",
    sun: [890, 760, 170, 1.1],
    stars: 0.2,
    moon: 0,
    cloud: 1,
    hills: 1,
    rim: 1.1,
    tint: 0.6,
    far: 0.4,
  },
  many: {
    top: "#1b1450",
    mid: "#b8428c",
    low: "#ffb469",
    lit: "#ffd7b0",
    dim: "#7a3a86",
    glow: "#ffc463",
    land: "#c87a3a",
    sun: [540, 640, 170, 0.8],
    stars: 0.4,
    moon: 0,
    cloud: 1,
    hills: 0,
    rim: 1.2,
    tint: 0.35,
    far: 0.7,
  },
  swarm: {
    top: "#0b0934",
    mid: "#22145f",
    low: "#4c1f74",
    lit: "#ff9f78",
    dim: "#2c1f70",
    glow: "#ffae42",
    land: "#c87a3a",
    sun: [540, 860, 150, 1.3],
    stars: 0.8,
    moon: 0,
    cloud: 1,
    hills: 0,
    rim: 1.5,
    tint: 0.1,
    far: 0.55,
  },
  peak: {
    top: "#4a3590",
    mid: "#d9708c",
    low: "#ffcf8a",
    lit: "#ffe6c0",
    dim: "#b0628e",
    glow: "#ffd07a",
    land: "#c87a3a",
    sun: [540, 700, 190, 0.7],
    stars: 0.2,
    moon: 0,
    cloud: 1,
    hills: 0,
    rim: 0.7,
    tint: 0,
    far: 0.5,
  },
};
