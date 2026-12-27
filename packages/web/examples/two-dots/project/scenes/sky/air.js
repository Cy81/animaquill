// 天和云：一个星球，外面裹着一层有厚度的云。镜头在云底下、在云里、在云上、在太空，画的都是同一层云，所以能一镜到底。
import { MOON_GLSL } from "../../code/moon.js";

// 坐标：y=0 是云顶的平均高度，镜头头顶的方向是 +y。往上飞得再高，都先把世界按倍数缩小（uZoom 是缩到两倍之间的哪里），
// 云的花纹在两倍大小之间慢慢换着叠，所以看着一直在远去，近处却总有细节。颜色是线性的，最后在 view.js 里收成屏幕的颜色。

const COMMON = `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uEye, uMoon;          // 镜头在哪（缩过的）；月亮在哪个方向
uniform float uR, uZoom, uFlow;    // 星球多大（缩过的）；缩到哪；云流动的时间
uniform float uDusk, uSpace, uStars, uStorm;   // 晚霞、太空、星星、雷暴，各 0 到 1
#define C(r,g,b) pow(vec3(r,g,b)/255., vec3(2.2))
float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/* 天边比水平低多少（弧度）：越高越低，弧线就是这么来的 */
float dip(){ return uEye.y > 0. ? acos(clamp(uR / (uR + uEye.y), 0., 1.)) : 0.; }
/* 贴着天边的颜色，也是远处云的雾色 */
vec3 rimColor(vec3 dir){
  float m = max(dot(normalize(dir.xz), normalize(uMoon.xz)), 0.);
  vec3 night = mix(C(46.,30.,88.), C(86.,98.,170.), m * m * .55);
  vec3 space = C(52.,120.,235.) * 1.1;
  vec3 dusk = mix(C(226.,86.,96.), C(255.,150.,82.), m) * 1.15;
  return mix(mix(night, space, uSpace), dusk, uDusk); }
`;

/** 只算预览那一块和它旁边一圈（漫光要用），外面的反正看不见。 */
const SEEN = `
uniform vec4 uRect;
bool unseen(vec2 uv){ vec2 p = vec2(uv.x * 1080., (1. - uv.y) * 1920.); return any(lessThan(p, uRect.xy - 150.)) || any(greaterThan(p, uRect.zw + 150.)); }`;

export const SKY = `${COMMON}${SEEN}
uniform mat4 uInvProj, uCam, uStarCam; uniform vec3 uSunAt; uniform float uMoonShow;   // 星星用没往下低头的镜头（uStarCam），进太空时它们不跟着天边跑
in vec2 vUv; out vec4 o;
${MOON_GLSL}
/* 星星：方向投到方盒子的六个面上，每一格一颗，转到哪都不拉长 */
vec3 starLayer(vec3 d, float n, float k){
  vec3 a = abs(d); vec2 g; float face;
  if (a.x > a.y && a.x > a.z) { g = d.yz / a.x; face = d.x > 0. ? 1. : 2.; } else if (a.y > a.z) { g = d.xz / a.y; face = d.y > 0. ? 3. : 4.; } else { g = d.xy / a.z; face = d.z > 0. ? 5. : 6.; }
  g *= n; vec2 i = floor(g), f = fract(g); float r = hash2(i + face * 31. + k * 17.); if (r < .45) return vec3(0.);
  vec2 q = vec2(hash2(i + 3.1 + face), hash2(i + 7.7 + face)) * .7 + .15; float px = length(f - q) / n * 1500.;
  float m = pow(hash2(i + 11.3 + face), 11.), size = .35 + 2.2 * m;
  vec3 c = mix(C(160.,190.,255.), C(255.,222.,190.), hash2(i + 5.));
  float tw = .78 + .22 * sin(uFlow * (3. + 5. * r) + r * 90.);
  return c * smoothstep(size + 1.1, size - .3, px) * (.22 + 6. * m) * tw; }
void main(){
  if (unseen(vUv)) { o = vec4(0., 0., 0., 1.); return; }
  vec4 v = uInvProj * vec4(vUv * 2. - 1., 0., 1.); vec3 dir = normalize(mat3(uCam) * (v.xyz / v.w)), far = normalize(mat3(uStarCam) * (v.xyz / v.w));
  float el = asin(clamp(dir.y, -1., 1.)) + dip();
  vec3 rim = rimColor(dir), top = mix(C(12.,17.,50.), C(3.,4.,17.), uSpace);
  vec3 mid = mix(C(25.,24.,74.), C(5.,9.,40.), uSpace);
  vec3 c = mix(mid, top, smoothstep(.05, .75, el));
  c = mix(c, rim, exp(-max(el, 0.) / mix(.17, .028, uSpace)) * mix(.95, .8, uSpace));
  c += uSpace * (C(120.,210.,255.) * 1.5 * exp(-abs(el - .004) / .0055) + C(80.,190.,150.) * .1 * exp(-pow((el - .062) / .012, 2.)));   // 大气最亮的那一线，外面一层淡淡的气辉
  // 银河：斜着一道，中间有暗的尘带
  vec3 pole = normalize(vec3(.62, .74, .26)); float b = dot(far, pole) + .02;
  float n1 = texture(uNoise, far * .42 + .2).b, n2 = texture(uNoise, far * 1.15 + .5).a, n3 = texture(uNoise, far * 2.7).a;
  float band = exp(-pow(b / (.16 + .1 * (n1 - .5)), 2.)), core = exp(-pow(b / .07, 2.));
  float dust = smoothstep(.42, .7, n2 * .65 + n3 * .35 + .12 * (1. - abs(b) * 9.));
  vec3 milk = mix(C(62.,84.,168.), mix(C(176.,160.,214.), C(236.,190.,170.), n1), core * .8) * (band * .2 + core * .42) * (.3 + 1.2 * n1) * (1. - .92 * dust * smoothstep(.0, .5, band)) * (.3 + 1.4 * n3);
  float up = smoothstep(.0, mix(.3, .06, uSpace), el);
  vec3 s = starLayer(far, 11., 0.) * 1.6 + starLayer(far, 30., 1.) + starLayer(far, 84., 2.) * (.4 + 1.8 * band);
  c += (milk * mix(.8, 1., uSpace) + s) * uStars * up;
  // 月亮，和接着上一场的落日，都按画面的像素量，在哪都是圆的
  vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.);
  vec4 m = moon(px); c = mix(c, m.rgb, m.a * uMoonShow); c += moonHalo(px) * uMoonShow;
  if (uDusk > 0.) { float d = length(px - uSunAt.xy) / uSunAt.z; c = mix(c, C(255.,244.,196.) * 1.7, smoothstep(1.02, .98, d) * uDusk) + C(255.,190.,90.) * .7 * exp(-max(d - 1., 0.) * 1.4) * uDusk; }
  // 云底下、天边以下是海：映着晚霞
  if (uStorm > 0. && el < 0.) { float w = texture(uNoise, vec3(dir.xz / -dir.y * vec2(.25, 1.1), uFlow * .2)).a; vec3 sea = mix(rim, C(44.,30.,84.) * mix(.4, 1., uDusk), smoothstep(0., -.22, el)) + rim * .8 * uDusk * smoothstep(.56, .75, w); c = mix(c, sea, uStorm); }
  o = vec4(c, 1.); }`;

/** 离镜头不同远近的云顶高度，和装它的那张方图怎么铺：越近越细，最远到 TOP_FAR。 */
const SHAPE = `
uniform vec4 uAxis;   // 龙飞出来的那条道（x、z，粗细，花开了多久）
const float TOP_FAR = 900.;
/* 两种大小的花纹换着叠 */
float two(vec3 p, int ch){ vec4 a = texture(uNoise, p * exp2(uZoom)); float x = a[ch]; if (uZoom <= .001) return x;
  float y = texture(uNoise, p * exp2(uZoom - 1.))[ch]; return .5 + (mix(x, y, uZoom) - .5) * (1. + uZoom * (1. - uZoom)); }
/* 哪里有云，哪里是空的：太空里才空出来 */
float cover(vec2 q){ return two(vec3(q * .0125, .21), 2) * .62 + two(vec3(q * .031, .57), 2) * .38; }
float topRaw(vec2 q){
  float h = (two(vec3(q * .011 + .13, .37 + uFlow * .003), 2) - .5) * 7.;
  h += 7. * smoothstep(.52, .8, two(vec3(q * .0065 + .7, .62), 2)) * smoothstep(26., 80., length(q - uEye.xz)) * (1. - uSpace);   // 远处几座高高的云
  if (uSpace > 0.) h = mix(h, -4.6 + 6. * smoothstep(.40, .60, cover(q)) + h * .22, uSpace);
  if (uAxis.w > 0.) { float r = length(q - uAxis.xy), u = uAxis.w, ring = 1.2 + 9. * (1. - exp(-u * 1.7)); h += exp(-u * 1.1) * (4. * min(u * 9., 1.) * exp(-pow((r - ring) / (.9 + u * 1.6), 2.)) - 5. * exp(-r * r / 5.)); }   // 冲出来时带起的一圈云花
  return h; }
`;
/** 每帧先把云顶有多高画进一张方图：云里一步一步走的时候只查它一次。 */
export const TOPS = `${COMMON}${SHAPE}
in vec2 vUv; out vec4 o;
void main(){ vec2 s = vUv * 2. - 1.; o = vec4(topRaw(uEye.xz + s * length(s) * TOP_FAR)); }`;

export const CLOUDS = `${COMMON}${SEEN}
uniform mat4 uInvProj, uCam; uniform sampler2D uDepth; uniform float uBehind;   // uBehind：世界缩小以后，云都在龙的后面
uniform vec4 uFlash[3]; uniform sampler2D uTops;   // 每一下闪电在哪、多亮；云顶有多高的那张图
uniform vec4 uShade[14]; uniform vec3 uKey; uniform float uShadeOn;   // 龙的身子，投影子用；影子的光从哪来
in vec2 vUv; out vec4 o;
const float LOW = -44.;    // 云底
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
/* 离云顶的平均面多高 */
float high(vec3 p){ float a = dot(p.xz, p.xz), r = p.y + uR; return (a + p.y * p.y + 2. * p.y * uR) / (sqrt(a + r * r) + uR); }
${SHAPE}float gClear = 0.;   // 这条视线正对着龙多少，雷暴里给它让开
float topAt(vec2 q){ vec2 d = q - uEye.xz; float r = max(length(d), 1e-4); return texture(uTops, d / r * sqrt(min(r / TOP_FAR, 1.)) * .5 + .5).r; }
/* 这一点的云有多浓，不到 0 就是没有。花纹最多加减 room，所以光看云顶的高度就知道结果的时候，后面的都不用查；比 most 还浓也一样 */
float dens(vec3 p, float y, vec2 q, float t, bool fine, float most){
  vec3 w = vec3(q.x + uFlow * .5, y, q.y + uFlow * .25);
  float d = (topAt(q) - y) * .55, room = fine ? 3.6 : 2.3, in_ = 0.;
  if (uStorm > 0.) {   // 云里面：一团一团，有空的地方，中间给龙让开一条道
    in_ = (texture(uNoise, w * vec3(.021, .017, .021)).r - .455) * 14. + (texture(uNoise, w * .06 + .3).g - .5) * 5.;
    if (fine) in_ += (texture(uNoise, w * .19).g - .5) * 2.4;
    in_ -= 5.5 * gClear * smoothstep(uAxis.z + 2.5, uAxis.z - 1., t) + 4. * smoothstep(1.6, .3, t);
    in_ = min(in_, (y - LOW) * .4 + in_ * .5);
    if (d - room > in_) return in_; }
  else if (d + room < -4.6) return d + room;
  else if (d - room > most) return most;
  d += (two(w * vec3(.045, .07, .045), 0) - .5) * 3.6;
  if (fine) d += (two(w * .13 + .2, 1) - .5) * 1.5 + (two(w * .37 + .6, 1) - .5) * .6;
  return uStorm > 0. ? min(d, in_) : d; }
vec3 city(vec2 q, float fade){
  float big = smoothstep(.46, .74, two(vec3(q * .03 + .4, .8), 2)), web = pow(1. - abs(two(vec3(q * .07, .1), 3) - .5) * 2., 9.); vec3 sum = vec3(0.);   // 城市一团一团，中间一条条路连着
  for (int k = 0; k < 2; k++) { float z = exp2(uZoom - float(k)), w = k == 0 ? 1. - uZoom : uZoom; vec2 g = q * z * 7.; vec2 i = floor(g), f = fract(g) - .5;
    float r = hash2(i), fill = big * (.1 + .8 * web) + .28 * web * smoothstep(.3, .55, two(vec3(q * .03 + .4, .8), 2));
    sum += w * mix(C(255.,164.,70.), C(255.,226.,170.), hash2(i + 2.)) * smoothstep(.34, .06, length(f + .5 * vec2(r - .5, hash2(i + 9.) - .5))) * step(1. - fill, r) * (.7 + 7. * pow(hash2(i + 4.), 9.)); }
  return (sum * 2.6 + C(255.,150.,60.) * big * web * .12) * fade; }
void main(){
  if (unseen(vUv)) { o = vec4(0.); return; }
  vec4 v = uInvProj * vec4(vUv * 2. - 1., 0., 1.); v.xyz /= v.w; vec3 dir = normalize(mat3(uCam) * v.xyz);
  float z = texture(uDepth, vUv).r, far = 1e5;
  if (z < .99999 && uBehind > .5) { o = vec4(0.); return; }
  if (z < .99999) { vec4 e = uInvProj * vec4(vUv * 2. - 1., z * 2. - 1., 1.); far = length(e.xyz / e.w); }
  float j = grain(gl_FragCoord.xy), CAP = mix(10., 4.5, uSpace) + (uAxis.w > 0. ? 5. * exp(-uAxis.w * 1.1) : 0.);
  // 走进云层、走出云层的两个距离
  float R0 = uEye.y + uR, B = dir.y * R0, c1 = (uEye.y - CAP) * (uEye.y + 2. * uR + CAP), D1 = B * B - c1, a = 0., b = 260.;
  if (uEye.y > CAP) { if (D1 <= 0. || B > 0.) { o = vec4(0.); return; } a = -B - sqrt(D1); b = -B + sqrt(D1); }
  float GROUND = mix(-9., -4., uSpace), c2 = (uEye.y - GROUND) * (uEye.y + 2. * uR + GROUND), D2 = B * B - c2, hitAt = -1.;
  if (uStorm <= 0. && B < 0. && D2 > 0.) { hitAt = -B - sqrt(D2); b = min(b, hitAt); }
  if (uStorm > 0. && uEye.y < LOW) { if (dir.y <= .002) { o = vec4(0.); return; } a = max(a, (LOW - 2. - uEye.y) / dir.y); if (a > 95.) { o = vec4(0.); return; } }
  b = min(b, min(far, uStorm > 0. ? a + 85. : a + 420.));
  { vec2 g = (vUv - vec2(.5, .52)) / vec2(.36, .75); g.x += (texture(uNoise, vec3(vUv.y * .8 - uFlow * 1.3, vUv.x * .5, .4)).a - .5) * .9; gClear = exp(-dot(g, g)); }
  vec4 sum = vec4(0.); float t = a + j * max(.35, a * .02), mean = 0.;
  vec3 rim = rimColor(dir); float toward = pow(max(dot(dir, normalize(uMoon * vec3(1., .25, 1.))), 0.), 7.);
  for (int i = 0; i < 72; i++) {
    if (t > b || sum.a > .985) break;
    vec3 p = vec3(0., uEye.y, 0.) + dir * t; float y = high(p); vec2 q = p.xz + uEye.xz;
    float dt = max(.42, t * .028), d = dens(p, y, q, t, t < 90., 1e3);
    if (d > 0.) {
      vec3 col; float k = 1. - exp(-min(d, 2.2) * dt * (uStorm > 0. ? .34 : 1.15));
      vec3 s = normalize(uMoon + vec3(0., .5, 0.)) * 1.7; float lit = clamp((d - dens(p + s, y + s.y, q + s.xz, t, false, d + 1.5)) * .3 + .42, 0., 1.);
      col = mix(C(36.,42.,98.) * .8, C(204.,220.,255.) * (.8 + 1.3 * toward), lit * lit);
      col += C(86.,98.,176.) * .16 * smoothstep(-5., 3., y);
      col = mix(col, rim * .9, 1. - exp(-max(t - 12., 0.) * mix(.0075, .0035, uSpace)));
      if (uStorm > 0.) {
        vec3 dark = mix(C(12.,12.,34.), C(44.,38.,84.), lit * lit) * mix(.55, 1., smoothstep(-30., 0., y));
        dark = mix(dark, mix(C(70.,34.,92.), C(255.,120.,96.), lit * lit), uDusk * smoothstep(-26., -44., y));
        for (int f = 0; f < 3; f++) { if (uFlash[f].w <= .002) continue; vec3 to = uFlash[f].xyz - vec3(q.x, y, q.y); float l = length(to); to /= l;
          float edge = clamp((d - dens(p + to * 2., y + to.y * 2., q + to.xz * 2., t, false, d + 1.5)) * .4 + .2, 0., 1.);
          dark += mix(C(120.,96.,235.), C(214.,226.,255.), exp(-l * .05)) * uFlash[f].w * edge * edge * 120. / (14. + l * l * 1.1); }
        col = mix(col, dark, uStorm); }
      k *= 1. - sum.a; sum += vec4(col, 1.) * k; mean += t * k;
    }
    t += dt * (d > -1.2 ? 1. : min(1. - d * .35, 2.6)); }
  // 龙的影子：把它的身子顺着月光推到这一点的云面上
  if (uShadeOn > 0. && sum.a > .3) { vec3 p = dir * (mean / max(sum.a, .01)); vec2 q = p.xz + uEye.xz; float y = uEye.y + p.y, near = 1e3;
    for (int i = 0; i < 13; i++) { vec2 m = uKey.xz / uKey.y; vec2 A = uShade[i].xz - m * (uShade[i].y - y), E = uShade[i + 1].xz - m * (uShade[i + 1].y - y) - A, h = q - A; near = min(near, length(h - E * clamp(dot(h, E) / dot(E, E), 0., 1.)) - uShade[i].w); }
    sum.rgb *= 1. - uShadeOn * .78 * smoothstep(.55, -.25, near); }
  if (uSpace > 0. && hitAt > 0. && hitAt < far && sum.a < .99) { vec3 p = vec3(0., uEye.y, 0.) + dir * hitAt; vec2 q = p.xz + uEye.xz;
    float land = smoothstep(.47, .53, two(vec3(q * .016 + .6, .33), 2)); vec3 g = mix(C(8.,16.,58.), C(17.,18.,44.), land);
    g += C(90.,130.,230.) * .25 * toward * (1. - land); g += city(q, land);
    sum += vec4(g, 1.) * uSpace * (1. - sum.a); }
  // 太空里：越靠近天边，罩的蓝气越厚
  if (uSpace > 0. && sum.a > 0.) { float el = asin(dir.y) + dip(); el = min(el, 0.); float k = exp(el / .09) * uSpace; sum.rgb = mix(sum.rgb, rim * .8 * sum.a, clamp(k, 0., 1.) * .8) + C(90.,170.,255.) * exp(el / .016) * .5 * uSpace * sum.a; }
  if (uStorm > 0. && uEye.y < LOW) sum *= smoothstep(95., 40., a);   // 天边留一条没有云的晚霞
  o = sum; }`;

/** 会无缝重复的三维噪声，开场时画一次。r 大团的云，g 小团的云，b 平滑的起伏，a 细的起伏。 */
export const NOISE = `
precision highp float;
uniform float z; out vec4 o;
vec3 hash(vec3 p, float n){ p = mod(p, n); p = vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6))); return fract(sin(p) * 43758.5453); }
float worley(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p); float d = 1.;
  for (int a=-1;a<2;a++) for (int b=-1;b<2;b++) for (int c=-1;c<2;c++){ vec3 g = vec3(a,b,c), r = g + hash(i+g, n) - f; d = min(d, dot(r,r)); }
  return 1. - sqrt(d); }
float soft(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(a) dot(hash(i+a,n)*2.-1., f-a)
  return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z); }
void main(){ vec3 p = vec3(gl_FragCoord.xy / 96., z);
  float big = worley(p,4.)*.6 + worley(p,8.)*.28 + worley(p,16.)*.12;
  float small = worley(p,8.)*.55 + worley(p,16.)*.3 + worley(p,24.)*.15;
  float a = .5 + .6*soft(p,3.) + .3*soft(p,6.) + .15*soft(p,12.);
  float b = .5 + .55*soft(p+.37,8.) + .3*soft(p+.37,16.) + .15*soft(p+.37,24.);
  o = vec4(big, small, a, b); }`;
