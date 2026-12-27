// 六种完全不同的画风。每一支都自己画背景，再把龙和人（hero）照自己的办法重画一遍。
import { COMMON } from "./glsl.js";

/** 下雪：清早的雪山和松林。龙背、角、“人”的头顶当场积了一层雪。大片的雪花在 props.js。 */
export const SNOW = `${COMMON}
float ridge(float x, float s){ float a = 0., k = .5; for (int i = 0; i < 5; i++) { a += k * (1. - abs(nz(vec2(x, s + float(i) * .13)).r * 2. - 1.) * 1.7); x *= 2.03; k *= .5; } return a; }
vec3 paint(vec2 p){ p.x -= uShift; float y = p.y / R.y; vec2 sun = vec2(250., 620.);
  vec3 c = mix(c3(0x3f6fb8), c3(0xa9c3ee), smoothstep(0., .36, y)); c = mix(c, c3(0xffd9c4), smoothstep(.24, .5, y)); c = mix(c, c3(0xfff0dc), .8 * exp(-length(p - sun) / 330.)); c += exp(-length(p - sun) / 90.) * 1.2;
  for (int k = 0; k < 4; k++) { float f = float(k) / 3., x = p.x / 1080. * mix(.34, .2, f) + uScroll * mix(.02, .16, f) + float(k) * .31, s = .11 + f * .6;
    float top = mix(1010., 1500., f) - ridge(x, s) * mix(560., 420., f), under = p.y - top; if (under < -2.) continue;
    // 每一处山坡朝左还是朝右：朝太阳的是暖白，背着的是蓝
    float e = .012, bend = nz(vec2(x * 3., under / 900. + f)).b - .5, sl = ridge(x + e + bend * .02 + under * .00003, s) - ridge(x - e + bend * .02 + under * .00003, s);
    float lit = smoothstep(-.05, .06, sl + (nz(vec2(x * 9., under / 260.)).b - .5) * .12);
    vec3 g = mix(mix(c3(0x6d8fd0), c3(0x4f74be), f), mix(c3(0xffe9dc), c3(0xffffff), f), lit);
    float rock = smoothstep(.6, .72, nz(vec2(x * 12., under / 300. + .3)).b) * smoothstep(340., 60., under) * smoothstep(10., 70., under); g = mix(g, mix(c3(0x55659c), c3(0x39466f), f), rock * .7);
    g = mix(g, c3(0xdbe6ff), mix(.62, .04, f)); g = mix(g, c3(0xd6e4ff), smoothstep(120., 620., under) * .75);
    c = mix(c, g, smoothstep(-1.5, 1.5, under)); }
  // 松树两排：一层一层的裙摆，每层上面压着雪
  for (int k = 0; k < 3; k++) { float f = float(k), w = 130. + 80. * f, x = p.x + uScroll * 1080. * (.34 + .24 * f) + f * 77., i = floor(x / w); for (int j = -1; j < 2; j++) { float n = i + float(j), tall = (300. + 190. * f) * (.62 + .6 * h1(n + f * 19.)), foot = 1530. + 190. * f + 40. * h1(n + 3.), u = (foot - p.y) / tall, cx = (n + .5 + .5 * (h1(n + 9. * f) - .5)) * w; if (u < 0. || u > 1.) continue;
      float tier = fract(u * 6. - .001), wide = (1. - u) * tall * .27 * (.62 + .55 * (1. - tier)), d = abs(x - cx) - wide + (nz(vec2(x / 260., p.y / 260.)).b - .5) * 22.; if (d > 0.) continue;
      vec3 g = mix(c3(0x24507a), c3(0x123455), f / 2.) * (.8 + .5 * smoothstep(0., -wide, x - cx)); g = mix(g, mix(c3(0xffffff), c3(0xb8cdf5), smoothstep(-.3, .6, (x - cx) / max(wide, 1.))), smoothstep(.52, .62, tier + (nz(vec2(x / 190., n)).b - .5) * .5)); c = mix(c, g, smoothstep(0., -2.5, d)); } }
  c = mix(c, c3(0xeef4ff), smoothstep(1500., 1720., p.y + 90. * (nz(vec2(p.x / 1500. + uScroll * .9, .3)).r - .5)));
  vec2 g = p + vec2(uShift, 0.); vec4 h = hero(g, 0.); c = mix(c, c3(0x5f7fc0), haze(g - vec2(-20., 34.), 5.).a * .18 * (1. - h.a));
  if (h.a > .003) { vec3 k = plain(h); k = k * mix(vec3(1.), c3(0xdfeaff), .5) + c3(0x2a4a80) * .10; float rim = clamp(h.a - hero(g + vec2(-9., -5.), 1.).a, 0., 1.); k += c3(0xffe2c8) * rim * .7;
    // 头顶上方是空的地方，就积雪
    float thick = 9. + 15. * nz(g / 190.).b, open = 0.; for (int i = 1; i < 5; i++) open += (1. - hero(g - vec2(0., thick * float(i) * .5), 0.).a) * .25; float cap = smoothstep(.12, .45, open);
    k = mix(k, mix(c3(0xc3d6ff), vec3(1.1), smoothstep(.2, .7, open)), cap); c = c * (1. - h.a) + k * h.a; }
  return c; }`;

/** 樱花：满天满地的粉，远山是青的。花瓣在 props.js，绕着龙成了一股风。 */
export const SAKURA = `${COMMON}
vec4 tree(vec2 p, float base, float size, float s, float speed, vec3 lit, vec3 dim){ vec2 q = vec2(p.x + uScroll * 1080. * speed, p.y) / size + s; float up = (base - p.y) / size, tall = nz(vec2(q.x * .17, s)).r;
  #define F(k) (nz((k) * .45).g * .6 + nz((k) * 1.3 + .2).g * .4)
  float d = F(q) + smoothstep(.3, .66, tall) * 1. - .4 - max(up, 0.) * 1.2, a = smoothstep(.5, .525, d); if (a <= 0.) return vec4(0.); float l = clamp(.5 + (F(q) - F(q + vec2(.05, -.08))) * 3.6 + (F(q) - F(q + vec2(.0, -.022))) * 3. + up * .5, 0., 1.);
  vec3 c = mix(dim, lit, smoothstep(.25, .85, l)); c = mix(c, vec3(1.02, .93, .95), smoothstep(.72, .95, l + (nz(q * 3.).b - .5) * .9) * .8); return vec4(c, a); }
vec3 paint(vec2 p){ p.x -= uShift; float y = p.y / R.y; vec2 sun = vec2(300., 470.);
  vec3 c = mix(c3(0xff9fc0), c3(0xffd3d8), smoothstep(0., .3, y)); c = mix(c, c3(0xfff0d8), smoothstep(.2, .52, y));
  float r = length(p - sun); c = mix(c, c3(0xfffbea) * 1.12, smoothstep(232., 229., r)); c += c3(0xffe2c0) * exp(-max(r - 230., 0.) / 160.) * .22;
  for (int k = 0; k < 3; k++) { float f = float(k), x = p.x / 1080. * .4 + uScroll * (.03 + .03 * f) + f * .4, top = 1010. + 90. * f - 420. * pow(nz(vec2(x, .3 + f * .2)).r, 1.4); vec3 g = mix(mix(c3(0x9fb8dd), c3(0x7f9fd0), f / 2.), c3(0xffe3e2), smoothstep(0., 330., p.y - top)); c = mix(c, g, smoothstep(-1.5, 1.5, p.y - top)); }
  vec4 t = tree(p, 1200., 300., .21, .16, c3(0xffc4d8), c3(0xd98ab8)); c = mix(c, t.rgb, t.a); t = tree(p, 1400., 430., .57, .34, c3(0xffb0cc), c3(0xc85f9c)); c = mix(c, t.rgb, t.a);
  // 一条河从树中间穿过去，倒着树和天
  float bank = 1420. + 60. * nz(vec2(p.x / 1800. + uScroll * .5, .7)).r; if (p.y > bank) { float w = nz(vec2(p.x / 700. + uScroll * .8, p.y / 90. + uT * .5)).b; vec3 a = mix(c3(0xf7a6c6), c3(0x9fd0ea), smoothstep(0., 260., p.y - bank)); a = mix(a, vec3(1., .96, .94), smoothstep(.6, .68, w)); c = mix(c, a, .96); }
  t = tree(p, 1760., 620., .83, .7, c3(0xff94bb), c3(0xb04386)); c = mix(c, t.rgb, t.a);
  // 近处一根花枝，从右上角伸进来
  vec2 b = p + vec2(mod(uScroll * 900., 2600.) - 900., 0.); float limb = sd(b, vec2(1200., 60.), vec2(620., 250.)) - 17. * smoothstep(560., 1150., b.x) - 5. + (nz(b / 330.).b - .5) * 14.; limb = min(limb, sd(b, vec2(900., 160.), vec2(730., 60.)) - 6.); c = mix(c, c3(0x4a2338), smoothstep(1.5, -1.5, limb));
  float leaf = 1e3; for (int k = 0; k < 7; k++) { float f = float(k); vec2 at = vec2(620. + 88. * f, 238. - 30. * f - 24. * h1(f)); leaf = min(leaf, length(b - at) - 44. - 26. * h1(f + 5.)); } float fl = leaf + (nz(b / 210.).g - .5) * 90.; c = mix(c, mix(c3(0xd45b96), c3(0xffd0e0), smoothstep(.3, .8, nz(b / 210. + .02).g + .2 * smoothstep(10., -40., fl))), smoothstep(1.5, -1.5, fl));
  vec2 g = p + vec2(uShift, 0.); vec4 h = hero(g, 0.); c = mix(c, c3(0xc9588f), haze(g - vec2(-14., 26.), 5.).a * .2 * (1. - h.a));
  if (h.a > .003) { vec3 k = plain(h); float w = white(k), rim = clamp(h.a - hero(g + normalize(sun - p) * 9., 1.).a, 0., 1.); k = mix(k, k * c3(0xffe6ee) + c3(0xff8fb8) * .07, 1. - w * .5); k += c3(0xffd9c8) * rim * .9; c = c * (1. - h.a) + k * h.a; }
  return c; }`;

/** 水墨：宣纸，远山一层层淡下去，龙是一笔一笔画出来的，边上有飞白，外面有晕开的水。 */
export const INK = `${COMMON}
vec3 lay(vec3 c, float k){ return c * mix(vec3(1.), c3(0x2b2f36), clamp(k, 0., 1.)); }   // 往纸上压一层墨
vec3 paint(vec2 p){ p.x -= uShift; vec2 g = p + vec2(uShift, 0.);
  float fib = nz(p / 620.).a, fine = nz(p / 190.).b; vec3 c = c3(0xf1e8d6) * (.965 + .05 * fib + .03 * fine); c *= 1. - .05 * smoothstep(.56, .8, nz(p / 1500.).r);
  // 太阳：一笔淡朱砂
  float sun = length(p - vec2(250., 430.) + (nz(p / 420.).rb - .5) * 16.); c = mix(c, c * c3(0xe07a55), smoothstep(116., 104., sun) * (.62 + .3 * fine));
  // 山：上沿最浓，往下化进雾里；边上带毛
  for (int k = 0; k < 4; k++) { float f = float(k) / 3., x = p.x / 1080. * mix(.36, .26, f) + uScroll * mix(.02, .2, f) + float(k) * .43, w = (nz(p / 300. + f).b - .5) * mix(8., 22., f), top = mix(840., 1450., f) - 700. * pow(nz(vec2(x, .15 + f * .5)).r, 1.7) * mix(1., .9, f) + 40. * (nz(vec2(x * 7., f)).b - .5) + w, u = p.y - top;
    if (u < -30.) continue; float body = exp(-max(u, 0.) / mix(130., 210., f)), dry = smoothstep(.35, .62, nz(vec2(x * 5. + u / 1900., u / 700. + f)).a + .25 * body);   // 皴：斜着的干笔
    c = lay(c, smoothstep(-3., 5., u) * (body * mix(.34, .86, f) * mix(.62, 1.05, dry) + .10 * f * exp(-u / 520.))); c = lay(c, exp(-u * u / 60.) * .2 * f); }
  c = mix(c, c3(0xf1e8d6), smoothstep(1330., 1560., p.y) * .72);
  // 远处一叶小船、几只鸟
  vec2 b = p - vec2(760. - uScroll * 120. + 60., 1240.); float boat = max(abs(b.y - b.x * b.x * -.0016) - 5. * smoothstep(74., 20., abs(b.x)), abs(b.x) - 72.); c = lay(c, smoothstep(2., -2., boat) * .85); c = lay(c, smoothstep(2.5, 0., sd(b, vec2(-14., -4.), vec2(-10., -44.))) * .8);
  for (int k = 0; k < 6; k++) { float f = float(k); vec2 q = p - vec2(470. + f * 54. + uT * 30. - 230., 330. + abs(f - 2.) * 30.); float fl = .4 + .35 * sin(uT * 9. + f); c = lay(c, smoothstep(3.4, .4, abs(q.y + abs(q.x) * fl - .012 * q.x * q.x)) * smoothstep(23., 15., abs(q.x)) * .8); }
  // 龙：边线抖一点，像毛笔；外面先晕一圈水，再压墨
  vec2 wob = (nz(g / 260. + .1).rb - .5) * 7. + (nz(g / 70.).rb - .5) * 2.5; vec4 h = hero(g + wob, 0.); float a = h.a;
  float wet = haze(g + (nz(g / 330.).rb - .5) * 120., 5.).a, wet2 = haze(g + (nz(g / 200. + .4).rb - .5) * 60., 4.).a; float ring = smoothstep(.02, .16, wet) - smoothstep(.16, .5, wet); c = lay(c, (wet * .30 + ring * .10 + wet2 * .16) * (1. - a));
  if (a > .003) { vec3 k = plain(h); float w = white(k), l = luma(k); vec4 e1 = hero(g + wob + vec2(5., 0.), 0.), e2 = hero(g + wob - vec2(5., 0.), 0.), e3 = hero(g + wob + vec2(0., 5.), 0.), e4 = hero(g + wob - vec2(0., 5.), 0.);
    float edge = length(vec2(luma(e1.rgb) - luma(e2.rgb), luma(e3.rgb) - luma(e4.rgb))) * 2.6, side = 1. - min(min(e1.a, e2.a), min(e3.a, e4.a));
    float along = nz(vec2(g.x * .9 + g.y * .5, g.y * .9 - g.x * .5) / vec2(1300., 210.)).a, dry = smoothstep(.4, .56, along + .4 * (1. - l));                       // 飞白：顺着笔的干丝
    float soft = luma(plain(hero(g + wob, 3.4))), ink = mix(1.02, .12, smoothstep(.02, .36, mix(l, soft, .55))); ink = floor(ink * 4. + .5 + (fine - .5) * 1.4) / 4.; float brk = smoothstep(.36, .62, nz(vec2(g.x * .8 + g.y * .6, g.y * .8 - g.x * .6) / vec2(900., 120.) + .3).a); ink = ink * mix(.12, .95, dry) + edge * .34 * brk + side * mix(.3, .95, brk); ink *= .82 + .4 * (nz(g / 230.).r - .3);
    vec3 paper = c3(0xf7f0e2); vec3 q = lay(paper, ink * (1. - w)); q = mix(q, q * c3(0xbfd8cc), .3 * (1. - w)); q = mix(q, lay(paper, max(side * .95, smoothstep(.5, .1, l) * .95)), w); if (l < .02) q = mix(q, c3(0x16181c), .55);
    c = mix(c, q, smoothstep(.35, .65, a)); }
  // 溅的墨点
  vec2 s = floor(g / 96.), sf = fract(g / 96.) - .5; float r = h2(s + 4.); if (r > .8) c = lay(c, smoothstep(.02, -.02, length(sf - (vec2(h2(s), h2(s + 9.)) - .5) * .7) - .15 * pow(h2(s + 2.), 3.)) * .7 * smoothstep(.02, .12, haze(g, 7.).a));
  // 印章
  vec2 m = (p - vec2(905., 330.)) / 58.; if (max(abs(m.x), abs(m.y)) < 1.) { float box = max(abs(m.x), abs(m.y)), on = step(.12, 1. - box) ; float ren = min(sd(m, vec2(.02, -.6), vec2(-.08, -.05)), min(sd(m, vec2(-.08, -.1), vec2(-.55, .58)), sd(m, vec2(-.06, -.12), vec2(.55, .58)))); float cut = smoothstep(.1, .13, ren); c = mix(c, c3(0xb2362a), on * cut * (.8 + .3 * fine) * step(.2, fib + .1)); }
  return c; }`;

/** 像素：12 个像素一格，只有十几种颜色，过渡用棋盘格。背景照老游戏画。 */
export const PIXEL = `${COMMON}
const float S = 12.;
vec3 pal(int i){ return c3(i == 0 ? 0x1a1c2c : i == 1 ? 0x5d275d : i == 2 ? 0xb13e53 : i == 3 ? 0xef7d57 : i == 4 ? 0xffcd75 : i == 5 ? 0xa7f070 : i == 6 ? 0x38b764 : i == 7 ? 0x257179 : i == 8 ? 0x29366f : i == 9 ? 0x3b5dc9 : i == 10 ? 0x41a6f6 : i == 11 ? 0x73eff7 : i == 12 ? 0xf4f4f4 : i == 13 ? 0x94b0c2 : i == 14 ? 0x566c86 : 0x333c57); }
float dith(vec2 q){ vec2 m = mod(q, 4.); float a = mod(m.x, 2.) * 2. + mod(m.x + m.y, 2.) * 3.; a = mod(m.x, 2.) + 2. * mod(m.y, 2.); a = a == 0. ? 0. : a == 1. ? 2. : a == 2. ? 3. : 1.; vec2 n = floor(m / 2.); float b = n.x == n.y ? (n.x == 0. ? 0. : 1.) : (n.x == 1. ? 2. : 3.); return (a * 4. + b + .5) / 16.; }
float block(float x, float s){ return floor(h1(x + s * 57.) * 5.) ; }
vec3 paint(vec2 p){ p.x -= uShift; vec2 q = floor(p / S), f = fract(p / S), sz = R / S;       // q 是第几格：90 × 160
  float t = q.y / 160., step5 = floor(clamp((t - .05) / .6 * 4. + dith(q) - .5, 0., 3.99)); vec3 c = step5 < 1. ? pal(9) : step5 < 2. ? pal(10) : step5 < 3. ? pal(11) : pal(12);
  float sx = floor(uScroll * 90.);
  // 太阳、方块云
  vec2 s = q - vec2(68., 38.); if (dot(s, s) < 132.) c = pal(4); if (dot(s, s) < 82.) c = pal(12);
  for (int k = 0; k < 2; k++) { float fk = float(k), x = q.x + floor(sx * (.25 + .3 * fk)), n = floor(x / 34.), in_ = mod(x, 34.), cy = 22. + 50. * h1(n + fk * 7.) + 22. * fk, r = max(0., 7. - abs(in_ - 16.) * .45) + block(floor(in_ / 4.), n) * .7; float dy = cy - q.y; if (dy > -3. && dy < r && in_ > 4. && in_ < 29.) c = dy < 0. ? pal(11) : pal(12); }
  // 台阶一样的山，两层，带雪顶和草
  for (int k = 0; k < 3; k++) { float fk = float(k), x = q.x + floor(sx * (.4 + .35 * fk)) + 40. * fk, w = 5. + fk, n = floor(x / w), top = 96. + 15. * fk - floor(nz(vec2(n * .021, .3 * fk + .1)).r * (46. - 8. * fk) / 3.) * 3.; float u = q.y - top; if (u >= 0.) { c = k == 0 ? pal(14) : k == 1 ? pal(7) : pal(6); if (k == 0 && u < 5. + dith(q) * 4.) c = pal(12); if (k == 1 && dith(q) > .55 + .01 * u) c = pal(6); if (k == 2) { c = u < 2. ? pal(5) : u < 4. + 3. * dith(q) ? pal(6) : pal(7); } } }
  // 砖地，会转的金币
  float gy = q.y - 122.; if (gy >= 0.) { float x = q.x + sx; float row = floor(gy / 6.), col = mod(x + row * 5., 10.); c = gy < 2. ? pal(5) : (mod(gy, 6.) < 1. || col < 1.) ? pal(1) : dith(vec2(x, q.y)) > .8 ? pal(3) : pal(2); }
  { float x = q.x + sx, n = floor(x / 15.), cx = mod(x, 15.) - 7., hy = 113. - floor(4. * abs(sin(uT * 5. + n))); float wide = floor(4.5 * abs(cos(uT * 6. + n * .8))) + .5, dy = abs(q.y - hy); if (abs(cx) <= wide && dy < 5. && abs(cx) + dy < wide + 4.) c = abs(cx) < 1. && dy < 3. ? pal(12) : (abs(cx) > wide - 1. || dy > 3.) ? pal(3) : pal(4); }
  // 上面的血条：三颗心和分数格
  for (int k = 0; k < 3; k++) { vec2 d = q - vec2(12. + 11. * float(k), 17.); d.x = abs(d.x); float in_ = d.y < 0. ? step(d.x, 4.) * step(-2., d.y) * step(.5, d.x) + step(-1., d.y) * step(d.x, 4.) : step(d.x + d.y, 4.5); if (in_ > 0.) c = d.x == 2. && d.y == -1. && q.x < 12. + 11. * float(k) ? pal(12) : pal(2); }
  // 龙：一格只取一次，压到这几种颜色，外面一圈黑边
  vec2 at = (q + .5) * S + vec2(uShift, 0.); vec4 h = hero(at, 2.6); float a = step(.5, h.a), around = 0., ren = 0.; for (int k = 0; k < 4; k++) { vec2 d = k == 0 ? vec2(S, 0.) : k == 1 ? vec2(-S, 0.) : k == 2 ? vec2(0., S) : vec2(0., -S); vec4 n = hero(at + d, 2.6); around = max(around, step(.5, n.a)); ren = max(ren, step(.8, min(n.r, min(n.g, n.b)))); }
  if (a > .5) { vec3 k = plain(h); float l = luma(k), w = white(k), warm = k.r - k.b, m = l * 1.35 + (dith(q) - .5) * .05; k = m < .035 ? pal(0) : m < .11 ? pal(7) : m < .3 ? pal(6) : m < .62 ? pal(5) : pal(12); if (warm > .12 && m > .06) k = m < .14 ? pal(2) : m < .38 ? pal(3) : pal(4); if (w > .5) k = pal(12); if (ren > .5 && min(h.r, min(h.g, h.b)) < .8) k = pal(0); c = k; }
  else if (around > .5) c = pal(0);
  // 眼睛：龙的是白圆黑瞳一点高光，人的是两条竖的黑块，都占满整格
  for (int k = 0; k < 2; k++) { vec2 d = q - floor((uEyes[k].xy - vec2(uShift, 0.)) / S); float r = max(2.6, floor(uEyes[k].z * .17 / S) + .6), n = length(d); if (n < r + 1.) c = pal(0); if (n < r) c = pal(12); vec2 e = d - vec2(1., 0.); if (max(abs(e.x), abs(e.y)) < 1.5) c = pal(0); if (e == vec2(-1.)) c = pal(12); }
  { vec2 d = q - floor((uEyes[2].xy + uEyes[3].xy) * .5 / S - vec2(uShift / S, 0.)); if (a > .5 && abs(d.x) < 3. && abs(d.y) < 3.) c = pal(12); if (abs(d.x) == 1. && (d.y == 0. || d.y == 1.)) c = pal(0); }
  c *= 1. - .16 * step(.9, max(f.x, f.y)); c += .03 * step(f.y, .12); return c; }`;

/** 霓虹：全黑，只有线。glow 是发光开了多少：没开是细细的灯管，开了整个亮起来。 */
export const NEON = `${COMMON}
uniform float uGlow;
vec3 hue(float x){ x = fract(x); return x < .33 ? mix(c3(0x21e6ff), c3(0xff2fd0), x * 3.) : x < .66 ? mix(c3(0xff2fd0), c3(0xb8ff3c), x * 3. - 1.) : mix(c3(0xb8ff3c), c3(0x21e6ff), x * 3. - 2.); }
float feel(vec2 p){ vec4 h = hero(p, 0.); return luma(h.rgb) * 1.2 + h.a * .35; }
float lines(vec2 p, float w){ float gx = feel(p + vec2(w, 0.)) - feel(p - vec2(w, 0.)), gy = feel(p + vec2(0., w)) - feel(p - vec2(0., w)); return smoothstep(.2, .5, length(vec2(gx, gy))); }
vec3 paint(vec2 p){ p.x -= uShift; vec2 g = p + vec2(uShift, 0.); float amp = mix(.62, 1.15, uGlow), on = uGlow; vec3 c = mix(c3(0x05050a), c3(0x07041a), p.y / R.y);
  float hor = 1190.; vec2 sun = vec2(560., 960.); float r = length(p - sun);
  // 太阳：一道一道横着切开的圆
  float cut = step(.5 - .42 * smoothstep(sun.y - 200., sun.y + 260., p.y), abs(fract((p.y - uT * 26.) / 46.) - .5) * 1.0); float slats = smoothstep(.1, .14, abs(fract((p.y - uT * 26.) / 44.) - .5) - .3 * smoothstep(sun.y - 150., hor, p.y) + .1);
  if (p.y < hor) { vec3 s = mix(c3(0xffd23c), c3(0xff2f8f), smoothstep(sun.y - 330., sun.y + 200., p.y)); c += s * slats * smoothstep(352., 348., r) * mix(.16, .62, on); c += s * smoothstep(5., 1.5, abs(r - 350.)) * amp * .6; c += s * exp(-max(r - 350., 0.) / 130.) * .2 * on;
    // 楼：只有轮廓和窗
    for (int k = 0; k < 2; k++) { float f = float(k), w = 96. - 18. * f, x = p.x + uScroll * 1080. * (.14 + .16 * f), n = floor(x / w), top = hor - 90. - 340. * pow(h1(n + f * 13.), 2.) + 60. * f, in_ = mod(x, w); vec3 hc = hue(n * .13 + f * .4); if (p.y > top) { c = mix(c, c3(0x080614), .94); vec2 win = vec2(in_ / 16., (p.y - top) / 20.), wi = floor(win), wf = fract(win); c += hc * step(.62, h2(wi + n * 7.)) * step(.3, wf.x) * step(.35, wf.y) * step(12., p.y - top) * step(8., in_) * step(in_, w - 14.) * mix(.18, .75, on); }
      float topR = hor - 90. - 340. * pow(h1(n + 1. + f * 13.), 2.) + 60. * f, e = min(abs(p.y - top), p.y > min(top, topR) && p.y < max(top, topR) ? w - in_ : 1e3); c += hc * smoothstep(3., 1., e) * amp * .55; } }
  else { float d = (p.y - hor) / 730., z = 1. / max(d, .004), x = (p.x - 540.) * z / 300.; float gl = abs(fract(x) - .5), gz = abs(fract(z * 1.1 + uScroll * 5.) - .5); float a = smoothstep(.5 - .006 * z - .006, .5, gl), b = smoothstep(.5 - .012 * z - .008, .5, gz); vec3 gc = mix(c3(0xff2fd0), c3(0x5a3cff), d); c += gc * max(a, b) * amp * .5 * smoothstep(0., .12, d); c += mix(c3(0xff4f9a), c3(0xffb03c), .3) * exp(-abs(p.x - sun.x) / 230.) * exp(-d * 2.6) * .4 * on;
    // 地上倒着龙的光
    vec4 m = haze(vec2(g.x + 14. * sin(p.y * .09 + uT * 6.), 2. * hor - p.y + 60.), 4.); c += hue(p.y / 1600. + uT * .2) * m.a * .35 * on * (1. - d); }
  c += c3(0x4fd8ff) * smoothstep(3., 1., abs(p.y - hor)) * amp;
  // 雨丝
  for (int k = 0; k < 2; k++) { float z = 46. + 30. * float(k), col = floor(p.x / z), off = h1(col + float(k) * 9.); float v = fract(p.y / 1200. - uT * (1.2 + off) + off * 5.); c += hue(off) * smoothstep(1.2, 0., abs(fract(p.x / z) - .5) * z) * smoothstep(.08, 0., v) * step(.4, off) * mix(.2, .8, on); }
  // 龙：身子是黑玻璃，只有线在亮，颜色顺着身子流
  vec4 h = hero(g, 0.); c = mix(c, c3(0x08060f), smoothstep(.3, .7, h.a) * .97); vec3 k = plain(h), hc = hue(g.x / 1500. - g.y / 1900. + uT * .55); float w = white(k) * h.a, ln = lines(g, mix(2.2, 3.2, on));
  c += hc * ln * (1. - w * .7) * amp; c += hc * luma(k) * h.a * (1. - w) * .22 * on; c += vec3(1.) * w * mix(.5, .94, on); float out_ = haze(g, 5.).a * (1. - h.a); out_ = (out_ + haze(g + 24., 5.).a + haze(g - 24., 5.).a + haze(g + vec2(24., -24.), 5.).a + haze(g + vec2(-24., 24.), 5.).a) / 5. * (1. - h.a); c += hc * out_ * .5 * on;
  return c; }`;

/** 糖做的：全都鼓鼓的、软的、透着光。高低是从 hero 的糊边里猜出来的，所以什么东西进来都会变成软糖。 */
export const CANDY = `${COMMON}
vec3 sweet(float x){ x = fract(x) * 5.; vec3 a = c3(0xf0245f), b = c3(0xff8416), d = c3(0xffc31a), e = c3(0x12b886), f = c3(0x7446f0); return x < 1. ? mix(a, b, x) : x < 2. ? mix(b, d, x - 1.) : x < 3. ? mix(d, e, x - 2.) : x < 4. ? mix(e, f, x - 3.) : mix(f, a, x - 4.); }
const vec3 L = vec3(-.45, -.62, .64);
// 一样鼓鼓的东西：n 是朝向，c 是颜色，t 是多厚。透光、两道高光、边上亮
vec3 gummy(vec3 c, vec3 n, float t){ float d = dot(n, normalize(L)); vec3 v = c * (.34 + .46 * smoothstep(-.7, 1., d)); v += c * (1. - t) * .22; v += c * smoothstep(.2, 1., dot(n, -normalize(vec3(L.xy, -.5)))) * .34; float s = max(dot(reflect(-normalize(L), n), vec3(0., 0., 1.)), 0.); v += smoothstep(.93, .97, s) * .75 + pow(s, 12.) * .12; return v; }
vec3 ball(vec3 c, vec2 q, float z){ return gummy(c, normalize(vec3(q, z)), z); }
vec3 paint(vec2 p){ p.x -= uShift; vec2 g = p + vec2(uShift, 0.); vec3 c = mix(c3(0x3fa8f0), c3(0xf79ac8), smoothstep(0., .62, p.y / R.y));
  // 背后转着的大棒棒糖的光
  vec2 o0 = p - vec2(300., 560.); float an = atan(o0.y, o0.x) / 6.2832; c = mix(c, c3(0xffd9ec), .3 * smoothstep(.0, .06, abs(fract(an * 14. - uT * .12) - .5) - .22));
  // 棉花糖云
  for (int k = 0; k < 2; k++) { float f = float(k), x = p.x + uScroll * 1080. * (.1 + .1 * f), w = 520., n = floor(x / w), best = 1e3; vec2 at; float rr = 1.; for (int j = 0; j < 5; j++) { float r = 56. + 34. * h1(n * 7. + float(j)); vec2 q = vec2(n * w + 90. + 72. * float(j), 330. + 440. * h1(n + f * 5.) - 40. * h1(n + float(j) * 3.)) - vec2(x, p.y); float d = length(q) - r; if (d < best) { best = d; at = -q; rr = r; } } if (best < 0.) { vec2 q = at / rr; vec3 m = ball(k == 0 ? c3(0xffb9da) : c3(0xffe2f0), q, sqrt(max(1. - dot(q, q), 0.))); c = mix(c, mix(m, c3(0xffd3e8), .4), smoothstep(0., -3., best)); } }
  // 远近几排：软糖山、棒棒糖、拐杖糖
  for (int k = 0; k < 3; k++) { float f = float(k), x = p.x + uScroll * 1080. * (.22 + .2 * f), w = 430. - 50. * f;
    { float n = floor(x / w + .5); for (int j = 0; j < 2; j++) { float m = n + float(j) - .5, kk = h1(floor(m) + f * 17.), tall = 520. - 90. * f + 170. * kk, foot = 1420. + 150. * f; vec2 at = vec2((floor(m) + .5 + .22 * (kk - .5)) * w, foot - tall), q = vec2(x, p.y) - at; float r = 96. + 34. * kk; float st = abs(q.x) - 11.; if (q.y > 0. && p.y < foot + 200. && st < 0.) { float nx = q.x / 11.; c = mix(c, gummy(mix(vec3(1.), c3(0xff5f8f), step(.5, fract((q.y + q.x * 1.6) / 62.))), normalize(vec3(nx, 0., sqrt(max(1.- nx*nx,.02)))), .6), smoothstep(0., -2., st)); }
        float d = length(q); if (d < r) { vec2 u = q / r; float z = sqrt(max(1. - dot(u, u), 0.)), sw = fract(atan(u.y, u.x) / 6.2832 * 3. + d / r * 1.5 - uT * .5 + kk); vec3 cc = sw < .5 ? sweet(kk * 5. + f * .3) : vec3(1., .97, .95); c = mix(c, gummy(cc, normalize(vec3(u * .8, z + .35)), .5), smoothstep(r, r - 2.5, d)); } } }
    float hx = x / 1080., top = 1330. + 150. * f - 150. * abs(sin(hx * 2.6 + f * 1.7)) - 46. * abs(sin(hx * 6.1 + f)), u = p.y - top; if (u > 0.) { float e = 4.; float t2 = 1330. + 150. * f - 150. * abs(sin((hx + .004) * 2.6 + f * 1.7)) - 46. * abs(sin((hx + .004) * 6.1 + f)); vec3 n = normalize(vec3((t2 - top) * -.12, -1.2 * exp(-u / 70.), .35 + (1. - exp(-u / 70.)))); vec3 cc = sweet(.02 + f * .37 + .1 * floor(u / 74. + .3 * sin(hx * 5.))); cc = mix(cc, vec3(1.), .06); c = mix(c, cc * (.62 + .5 * exp(-u / 60.)) , smoothstep(0., 2.5, u));
      vec2 sp = floor(vec2(x, p.y) / 38.), sf = fract(vec2(x, p.y) / 38.) - .5; float a2 = h2(sp) * 3.14; sf = mat2(cos(a2), -sin(a2), sin(a2), cos(a2)) * sf; if (h2(sp + 5.) > .72 && u > 26.) c = mix(c, sweet(h2(sp + 8.)) * 1.1 + .1, smoothstep(.09, .05, length(vec2(max(abs(sf.x) - .2, 0.), sf.y)))); } }
  // 龙和人变成软糖：几层糊边叠成一个鼓包，斜率就是朝向
  vec4 h = hero(g, 0.); c = mix(c, c3(0xd0508f), haze(g - vec2(-16., 34.), 5.).a * .26 * (1. - h.a));
  if (h.a > .003) { vec3 k = plain(h); float w = white(k), l = luma(k); vec2 sl = vec2(0.); float thick = 0.; for (int i = 2; i < 6; i++) { float lv = float(i), e = exp2(lv) * 1.1, wt = exp2(lv) * .2; sl += vec2(haze(g + vec2(e, 0.), lv).a - haze(g - vec2(e, 0.), lv).a, haze(g + vec2(0., e), lv).a - haze(g - vec2(0., e), lv).a) * wt * .5; thick += haze(g, lv).a * .25; }
    // 自己的明暗也算一点起伏，鳞和鼻子就不会糊成一片
    vec2 own = vec2(luma(hero(g + vec2(4., 0.), 1.).rgb) - luma(hero(g - vec2(4., 0.), 1.).rgb), luma(hero(g + vec2(0., 4.), 1.).rgb) - luma(hero(g - vec2(0., 4.), 1.).rgb));
    vec3 n = normalize(vec3(-sl * .85 + own * 1.4, .75)), cc = sweet(g.x / 1500. + g.y / 1100. - uT * .22); cc = mix(cc, cc * (.25 + l * 1.7), .75); cc = mix(cc, vec3(1., .985, .97), w); if (l < .02) cc = c3(0x5a1238);
    vec3 v = gummy(cc, n, clamp(thick * 1.1, 0., 1.)); float sug = step(.965, h2(floor(g / 5.) + floor(uT * 9.) * 0.)) * (1. - w); v += sug * (.25 + .75 * step(.6, sin(uT * 9. + h2(floor(g / 5.)) * 60.))) * .6; float side = 1. - min(min(hero(g + vec2(5., 0.), 0.).a, hero(g - vec2(5., 0.), 0.).a), min(hero(g + vec2(0., 5.), 0.).a, hero(g - vec2(0., 5.), 0.).a)); v = mix(v, cc * cc * .3, side * .85); c = c * (1. - h.a) + v * h.a; }
  return c; }`;
