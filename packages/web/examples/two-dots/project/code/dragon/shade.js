// 龙的着色：三档色阶、两侧亮边、荧光绿勾线、线稿翻成鳞、烧成火。所有部件共用一份 uniforms，一处改处处变。
// 线稿和勾边是同一套线：每一件往外撑一圈、只画背面（HULL），加上网格里带的 line。line 是 1 时别的都不画，就只剩线。
import * as THREE from "three";

export const SPINE = 384; // 中线取多少个点，存成一张图给显卡查

export function createUniforms() {
  const c = (hex) => new THREE.Color(hex);
  const list = {
    uT: 0,
    uMane: 1,
    uGrow: 1,
    uLine: 0,
    uFire: 0,
    uJaw: 0,
    uLong: 14,
    uScale: 1,
    uBreath: 0,
    uBones: [
      new THREE.Matrix4(),
      new THREE.Matrix4(),
      new THREE.Matrix4(),
      new THREE.Matrix4(),
      new THREE.Matrix4(),
    ],
    uSpine: null,
    uKey: new THREE.Vector3(-0.35, 1, 0.75).normalize(),
    uKeyColor: c("#fff"),
    uKeyPower: 1,
    uRim: c("#c8e98c"),
    uRimPower: 1,
    uSky: c("#24304a"),
    uGround: c("#101418"),
    uFog: c("#0c0c0c"),
    uFogFrom: 30,
    uFogTo: 80,
    uNeon: c("#c8e98c"),
    uPx: 3,
    // 眼睛
    uPupil: new THREE.Vector2(1, 1),
    uLook: new THREE.Vector2(),
    uGlow: 0,
    uTop: new THREE.Vector4(),
    uLow: new THREE.Vector4(),
    uIris: new THREE.Vector4(),
    uMood: 0,
    uLid: c("#127562"),
  };
  return Object.fromEntries(Object.entries(list).map(([k, value]) => [k, { value }]));
}

const HEAD = `
precision highp float; precision highp sampler2D;
uniform float uT, uMane, uGrow, uLine, uFire, uJaw, uLong, uScale, uBreath, uPx;
varying vec3 vP, vN, vTint, vO; varying vec4 vMisc; varying vec4 vKind; varying float vLine, vAt, vFill;
float h11(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
`;
const VERTEX = `${HEAD}
uniform mat4 uBones[5]; uniform sampler2D uSpine;
attribute float line; attribute vec4 misc, kind;
#ifndef USE_TINT
attribute vec3 tint;
#endif
#ifdef BENT
attribute vec4 inst;   // u、绕身子的角度、半长、半宽（世界单位）
#endif
vec4 pick(float u, int row){ float x = clamp(u, 0., 1.) * ${SPINE - 1}.; int i = min(int(x), ${SPINE - 2}); return mix(texelFetch(uSpine, ivec2(i, row), 0), texelFetch(uSpine, ivec2(i + 1, row), 0), x - float(i)); }
// 正在画的那一头收成笔尖
float nib(float u){ return uGrow > 1. ? 1. : sqrt(smoothstep(.025, .11, uGrow - .93 * (1. - u))); }
void turn(inout vec2 p, float a){ float c = cos(a), s = sin(a); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main(){
  vec3 p = position, n = normal; vMisc = misc; vKind = kind; vTint = tint; vLine = line; vFill = 1. - step(.999, uLine); vO = position;
#ifdef HEAD_PART
  // 吼：吻往上掀、往两边扯，下巴张得更开更宽，鬃往外炸
  float R = smoothstep(.35, 1., uJaw), up_ = misc.x < .001 && kind.x < .5 ? smoothstep(.1, .5, p.z) * R : 0.;
  p.y += up_ * .045 + R * .012 * sin(uT * 43. + p.x * 9.) * (up_ + misc.x * smoothstep(.0, .4, p.z)); p.x *= 1. + .10 * up_ + .42 * R * misc.x; 
  p += misc.y * R * step(p.z, .05) * vec3(p.x * .22, p.y * .16, -.10);
  // mane 小于 1：没有风，鬃耷拉下来贴着脖子（趴着、睡觉）
  float fold = clamp(1. - uMane, 0., 1.) * misc.y * smoothstep(-.02, -.35, p.z) * step(kind.x, .5) * step(misc.x, .5); p.xy *= 1. - .85 * min(fold, .55); p.y -= fold * .22;
  // 下巴绕着铰链往下转
  float a = misc.x * (uJaw * .92 + R * .40); vec3 q = p - vec3(0., 0., -.1); turn(q.yz, -a * -1.); vec2 m = n.yz; turn(m, a); p = q + vec3(0., 0., -.1); n.yz = m;
  int b = int(kind.x + .5); if (b > 0) { p = (uBones[b] * vec4(p, 1.)).xyz; n = mat3(uBones[b]) * n; }
  float w = misc.y * uMane; float ph = misc.z;
  p += w * (vec3(.10, .07, .05) * sin(uT * 3.1 - misc.y * 3.4 + ph + vec3(0., 1.7, .6)) + vec3(.035, .04, .02) * sin(uT * 6.3 - misc.y * 6. + ph * 2.3 + vec3(1., 0., 2.)));
  vAt = .93 + .07 * smoothstep(-.45, .6, position.z);
#endif
#ifdef LIMB
  float w = misc.y * uMane; p += w * (vec3(.09, .08, .05) * sin(uT * 3.3 - misc.y * 3. + misc.z + vec3(0., 1.7, .6)));
  vAt = LIMB;
#endif
#ifdef TUBE
  { float u = position.x, a = position.y; vec4 c = pick(u, 0); vec3 up = normalize(pick(u, 1).xyz), side = normalize(pick(u, 2).xyz); float r = max(c.w * .97 * nib(u), .02 * uScale); n = up * cos(a) + side * sin(a); p = c.xyz + n * r; vAt = .93 * (1. - u); }
#endif
#ifdef BENT
  float seed = h11(float(gl_InstanceID)), u0 = inst.x; vKind.y = seed; vAt = .93 * (1. - u0); vTint *= mix(.86, 1.12, seed);
  float gone = nib(u0);
 #ifdef SCALE
  // 线稿一片片翻成鳞：沿身子一阵一阵地翻，绕自己的长轴转半圈
  vec2 xh = vec2(p.x * inst.w, p.z * inst.w), nn = vec2(n.x, n.z);
  float turnAt = (1. - uLine) * 1.5 - .3 * seed - .2 * fract(u0 * 3.), f = uLine <= 0. ? 1. : smoothstep(0., 1., clamp(turnAt, 0., 1.)); vFill = f < .5 ? 0. : 1. + (1. - f) * (1. - f) * 1.8; // 比 1 多出来的是刚贴上那一下的闪
  
  #ifndef PLATE
  float th = 3.14159 * f; if (f > 0. && f < 1.) { float k = f > .5 ? th - 3.14159 : th; turn(xh, k); turn(nn, k); xh.y += inst.w * .8 * sin(th); }
  #else
  if (f > .5) xh.y += inst.w * .7 * (1. - f); // 横甲：从外面啪地贴上来
  #endif
  float along = p.y * inst.z, u = u0 + along / uLong; vec4 c = pick(u, 0); vec3 up = normalize(pick(u, 1).xyz), side = normalize(pick(u, 2).xyz), tang = cross(side, up);
  float a = inst.y + xh.x / max(c.w, .01); vec3 out_ = up * cos(a) + side * sin(a), round_ = side * cos(a) - up * sin(a);
  p = c.xyz + out_ * (c.w + xh.y) * gone; vO = mat3(modelMatrix) * out_; n = normalize(round_ * nn.x + tang * n.y + out_ * nn.y);
 #else
  // 背上的鬃：根钉在脊上，跟着身子弯
  float big = inst.z, u = u0 + p.z * big / uLong; vec4 c = pick(u, 0); vec3 up = normalize(pick(u, 1).xyz), side = normalize(pick(u, 2).xyz), tang = cross(side, up); float w = misc.y * uMane;
  big *= 1. + .75 * uFire; w *= 1. + .6 * uFire; float x = p.x * big + inst.y * c.w + w * big * (.42 * sin(uT * 3.2 - u0 * 34. - misc.y * 2.5) + .14 * sin(uT * 6.1 + seed * 6.)), y = p.y * big * (1. + (.12 + .2 * uFire) * sin(uT * 4. - u0 * 40. + seed * 4. * uFire));
  p = c.xyz + (up * (c.w * .93 + y) + side * x) * gone; n = normalize(side * n.x + up * n.y + tang * n.z);
 #endif
#endif
  vec4 world = modelMatrix * vec4(p, 1.); vP = world.xyz; vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
#ifdef HULL
  vec3 vn = mat3(viewMatrix) * vN; float px = min(uPx, .0075 * uScale * projectionMatrix[1][1] * 960. / max(gl_Position.w, .01));
  gl_Position.xy += normalize(vn.xy + 1e-5) * px / 960. * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * gl_Position.w;
#endif
}`;

/** 打光和颜色，眼睛也用。 */
export const LIGHT = `
uniform vec3 uKey, uKeyColor, uRim, uSky, uGround, uFog, uNeon; uniform float uKeyPower, uRimPower, uFogFrom, uFogTo;
float band(float x, float at){ float w = max(fwidth(x) * .8, .018); return smoothstep(at - w, at + w, x); }
float h31(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 ember(float h){ return h < .5 ? mix(vec3(.10,.004,.002), vec3(.95,.07,.008), smoothstep(0., .5, h)) : mix(vec3(.95,.07,.008), vec3(1.7,.72,.09), smoothstep(.5, 1., h)) + vec3(1.,.9,.5) * smoothstep(1., 1.4, h); }
vec3 rimN; // 亮边按哪个朝向算：鳞用身子的，别的用自己的
vec3 shadeIt(vec3 c, vec3 N, vec3 P, float ao, float gloss, float heat, out float lift){
  vec3 V = normalize(cameraPosition - P), vn = mat3(viewMatrix) * N; float l = dot(N, uKey) * .5 + .5; l *= mix(.45, 1., ao);
  float b1 = band(l, .47), b2 = band(l, .76), up = .5 + .5 * N.y;
  vec3 dark = c * (mix(vec3(.10,.17,.25), vec3(.36,.19,.13), clamp((c.r - c.b) * 1.6, 0., 1.)) + uSky * .9 * up + uGround * .5), mid = c * .62 * uKeyColor * uKeyPower, high = c * 1.16 * uKeyColor * uKeyPower;
  vec3 col = mix(dark, mix(mid, high, b2), b1); col *= mix(.78, 1.12, up) * mix(.62, 1., smoothstep(.3, .9, ao));
  float fr = 1. - max(dot(rimN, V), 0.); vn = mat3(viewMatrix) * rimN;
  float sides = max(smoothstep(.05, .5, vn.x * .9 + vn.y * .3), smoothstep(.05, .5, -vn.x * .9 + vn.y * .3));
  float rim = band(fr + .12 * (sides - 1.), .66) * sides * mix(.35, 1., ao); 
  col = mix(col, uRim * mix(vec3(1.), c * 1.4 + .2, .35) * 1.05, rim * .82 * min(uRimPower, 1.)) + uRim * rim * max(uRimPower - 1., 0.);
  vec3 H = normalize(uKey + V); float s = max(dot(N, H), 0.); col += gloss * uKeyColor * uKeyPower * smoothstep(.972, .984, s) * .75;
  lift = .28 + .3 * b1 + .3 * b2 + .55 * rim;
  return col; }
vec3 fogged(vec3 c, vec3 P){ return mix(c, uFog, smoothstep(uFogFrom, uFogTo, distance(P, cameraPosition))); }
`;
const FRAGMENT = `${HEAD}${LIGHT}
void main(){
  if (vAt > uGrow) discard;
#ifdef PRE
  gl_FragColor = vec4(0.);
#else
  float fill = vFill;
 #ifndef SCALE
  if (uLine > 0. && uLine < 1.) { float gone = (1. - uLine) * 1.25 - vKind.y; fill = gone < 0. ? 0. : 1. + .8 * smoothstep(.16, 0., gone); } // 一件一件地贴上去
 #endif
 #ifdef HULL
  float t = .5 + .5 * vN.y; vec3 vn = mat3(viewMatrix) * vN; vec3 c = uNeon * mix(.10, .92, smoothstep(.25, .95, t * .75 + .35 * abs(vn.x))); c = mix(c, uNeon * 1.35, 1. - min(fill, 1.));
  c = mix(c, ember(.95 + .5 * t), uFire);
 #else
  
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.); rimN = N;
 #ifdef SCALE
  rimN = normalize(vO); N = normalize(N + rimN * .5);
 #endif
  float lift;
  vec3 tint = vTint;
  if (vKind.w > 1.9 && vKind.w < 2.1 && vO.z > -.1) { float k = clamp((.42 - vO.z) / .5, 0., 1.), s = -.092 + .13 * k * k + (.075 * min(vO.x * vO.x / .09, 1.) - .016 * exp(-vO.x * vO.x / .0025)) * smoothstep(-.1, .35, vO.z); if (vO.y < s + .006) tint = mix(vec3(.2,.007,.018), vec3(.87,.088,.05), smoothstep(.0, .5, vO.z)); } // 和 head.js 的 seam 是同一条线
  vec3 c = shadeIt(tint, N, vP, vMisc.w, vKind.z, vKind.w, lift);
  float w = max(fwidth(vLine), .0008), th = .0042, ln = smoothstep(th + w, th - w * .2, vLine) * smoothstep(.02, .004, w);
  c = mix(c, uNeon * mix(.30, 1.05, smoothstep(.3, .75, lift)), ln * .9);
  if (uFire > 0.) { float n = noise(vP * vec3(3.2, 2.2, 3.2) / uScale + vec3(0., -uT * 3.2, uT)) * .6 + noise(vP * 8. / uScale + vec3(0., -uT * 6., 0.)) * .4;
    float dim = dot(vTint, vec3(.35, .5, .15)); c = mix(c, ember(lift * .68 - .17 + (n - .5) * 1.45 + min(vKind.w, 1.5) * .20 + dim * .25) + vec3(1.6, .9, .25) * ln, uFire); }
  // 喉咙里透出来的火光
  float roar = smoothstep(.3, 1., uJaw); if (roar > 0. && vTint.r > vTint.g * 2.) c += roar * vec3(1.5,.42,.07) * exp(-length(vO - vec3(0., -.06, .05)) * 9.) * 1.3 * (.88 + .12 * sin(uT * 31.));
  if (vKind.w > 2.5) { // 喉咙深处：一圈比一圈烫
    float d = length(vec2(vO.x / .17, (vO.y + .072) / .072)) + .05 * sin(uT * 29.) * roar; vec3 deep = mix(vec3(.030,.002,.006), vec3(.26,.012,.012), band(-d, -.92));
    deep = mix(deep, vec3(.80,.06,.012), band(-d, -.70)); deep = mix(deep, vec3(1.3,.36,.03), band(-d, -.48)); deep = mix(deep, vec3(2.1,1.35,.42), band(-d, -.25)); c = mix(vec3(.10,.004,.008), deep, roar); }

  c += uNeon * max(fill - 1., 0.);
  // 长到哪里，哪里最亮
 #endif
  float tip = uGrow < 1. ? smoothstep(uGrow - .02, uGrow, vAt) : 0.; c += uNeon * tip * 2.2;
  float alpha = 1.;
 #ifndef HULL
  if (fill < .5) { float l0 = smoothstep(.0042 + max(fwidth(vLine), .0008) * 1.3, .0036, vLine); alpha = max(l0, tip * .5); c = uNeon * (1.15 + tip * 2.); }
 #endif
 #ifdef TUBE
  if (uGrow < 1. && vAt > uGrow - .05) { alpha = 1.; c = uNeon * 1.9; } // 笔尖后面拖着的一根线
 #endif
  gl_FragColor = vec4(fogged(c, vP) * alpha, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#endif
}`;

const EYE_VERTEX = `${HEAD}
uniform vec4 uTop, uLow; uniform vec2 uPupil; uniform float uSide; varying vec3 vE;
// 眼皮的边：上面一条、下面一条，x 朝外眼角
float lidTop(float x){ return uTop.x + uTop.y * x + uTop.z * x * x; }
float lidLow(float x){ return uLow.x + uLow.y * x + uLow.z * x * x; }
void main(){ vec3 e = position; vE = e; float x = e.x * uSide + .28, d = min(lidTop(x) - e.y, e.y - lidLow(x)); if (e.z < .12) d = min(d, (e.z - .0) * 1.); float lid = smoothstep(.20, -.06, d);
  vec3 p = e * (1. + .09 * lid); vAt = .97; vec4 world = modelMatrix * vec4(p, 1.); vP = world.xyz; vN = normalize(mat3(modelMatrix) * e); gl_Position = projectionMatrix * viewMatrix * world;
#ifdef HULL
  vec3 vn = mat3(viewMatrix) * vN; float px = min(uPx, .0075 * uScale * projectionMatrix[1][1] * 960. / max(gl_Position.w, .01)); gl_Position.xy += normalize(vn.xy + 1e-5) * px / 960. * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * gl_Position.w;
#endif
}`;
const EYE_FRAGMENT = `${HEAD}${LIGHT}
uniform vec4 uTop, uLow, uIris; uniform vec2 uPupil, uLook; uniform float uSide, uGlow, uMood, uTilt; uniform vec3 uLid; varying vec3 vE; uniform mat4 modelMatrix;
float lidTop(float x){ return uTop.x + uTop.y * x + uTop.z * x * x; }
float lidLow(float x){ return uLow.x + uLow.y * x + uLow.z * x * x; }
float heart(vec2 p){ p.x = abs(p.x); p.y += .55; p *= .95; if (p.y + p.x > 1.) return sqrt(dot(p - vec2(.25,.75), p - vec2(.25,.75))) - sqrt(2.) / 4.; vec2 a = p - vec2(0., 1.), b = p - .5 * max(p.x + p.y, 0.); return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y); }
void main(){
  if (vAt > uGrow) discard;
#ifdef PRE
  gl_FragColor = vec4(0.);
#else
  vec3 e = normalize(vE), N = normalize(vN); float x = e.x * uSide + .28, d = min(lidTop(x) - e.y, e.y - lidLow(x)); if (e.z < .12) d = min(d, e.z);
  float aa = fwidth(d) + 1e-4, lid = smoothstep(aa, -aa, d), lift; vec3 c;
  float on = uSide < 0. ? uPupil.x : uPupil.y;
 #ifdef HULL
  c = uNeon * .6; float alpha = 1.;
 #else
  // 眼白：空着的时候是一颗发亮的白球，边上泛一点绿
  float l = dot(N, uKey) * .5 + .5; vec3 V = normalize(cameraPosition - vP); float fr = 1. - max(dot(N, V), 0.);
  vec3 white = mix(vec3(.42,.60,.60), vec3(1.,1.,.97), band(l, .40)) * mix(.55, 1., smoothstep(0., .3, lidTop(x) - e.y)) * mix(1., .86, smoothstep(.55, 1., fr)); white *= mix(1., uKeyPower, .5); rimN = N;
  // 眉毛投下来的影子，边是利的
  white *= mix(vec3(1.), vec3(.50,.68,.70), band(e.y + .30 * x * x, .60));
  white += uNeon * smoothstep(.6, 1., fr) * .35;
  // 瞳仁朝哪：先看正前方，再偏一点过去看镜头，侧着时也找得到它
  vec3 ahead = normalize(vec3(-uSide * uTilt * .55 + uLook.x * .62, uLook.y * .55 + .30 * uIris.w, 1.)), cam = normalize(transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz));
  float off = acos(clamp(dot(ahead, cam), -1., 1.)); ahead = normalize(mix(ahead, cam, off < 1.9 ? .30 * smoothstep(.0, .5, off) + .25 * smoothstep(.7, 1.3, off) : 0.));
  vec3 rx = normalize(cross(vec3(0., 1., 0.), ahead)), ry = cross(ahead, rx); vec2 q = vec2(dot(e, rx), dot(e, ry)); float r = dot(e, ahead) > 0. ? length(q) : 9.;
  float k = on <= 0. ? 0. : clamp(on, 0., 1.2), R = uIris.x * k; float w = fwidth(r) + 1e-4;
  vec3 eye = white;
  if (k > 0.) {
    float disc = smoothstep(R + w, R - w, r); float a = atan(q.y, q.x);
    vec3 iris = mix(vec3(.93,.52,.05), vec3(1.,.86,.28), smoothstep(R * .3, -R * .7, q.y)); iris *= mix(.75, 1.1, smoothstep(R * .4, R * .9, r)) * (.93 + .07 * sin(a * 24.));
    vec2 s = q / vec2(uIris.y * k * uIris.z, uIris.y * k); float pr = length(s), pw = fwidth(pr) + 1e-3, black = smoothstep(1. + pw, 1. - pw, pr);
    if (uMood > .5 && uMood < 1.5) { float h = heart(q / (R * 1.05)); float hw = fwidth(h) + 1e-3; iris = vec3(1.,.93,.9); black = 0.; iris = mix(iris, vec3(1.,.10,.16), smoothstep(hw, -hw, h)); }
    if (uMood > 1.5) { float sp = r / (R * .24) - a / 6.2832 - uT * 1.3; float sd = abs(fract(sp) - .5); iris = vec3(1.,.98,.9); black = smoothstep(.27, .22, abs(sd - .25) + .0) * step(r, R); black = step(sd, .24); }
    iris = mix(iris, vec3(.012,.02,.022), black); iris = mix(iris, vec3(.02,.05,.045), smoothstep(R - .055 * k, R - .03 * k, r));
    // 高光两点，永远在左上和右下
    vec3 vx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), vy = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vec3 we = mat3(modelMatrix) * (e - ahead); we /= length(modelMatrix[0].xyz); vec2 g = vec2(dot(we, vx), dot(we, vy)) / clamp(R, .01, .66);
    float g1 = length((g - vec2(-.30, .36)) * vec2(1., .9)) - .27, g2 = length(g - vec2(.34, -.36)) - .12, gw = fwidth(g1) + 1e-3;
    iris = mix(iris, vec3(1.25), max(smoothstep(gw, -gw, g1), .85 * smoothstep(gw, -gw, g2)) * step(uMood, .5));
    iris += uNeon * uGlow * (1. - black * .85) * .55; eye = mix(eye, iris, disc); eye += uNeon * uGlow * .45 * exp(-max(r - R, 0.) * 9.); }
  vec3 skin = shadeIt(e.y - lidLow(x) < lidTop(x) - e.y ? mix(uLid * 1.7, vec3(.16,.72,.42), uIris.w) : uLid, N, vP, 1., .25, .5, lift);
  c = mix(eye, skin, lid); float edge = smoothstep(.035 + aa, .035 - aa, abs(d + .03)); c = mix(c, uNeon * 1.05, edge);
  if (uFire > 0.) { vec3 f = mix(vec3(2.4, 1.7, .7), ember(.35 + lift * .5), lid) ; float disc = smoothstep(R + w, R - w, r); f = mix(f, vec3(.25,.01,.0) + vec3(3.,1.6,.4) * smoothstep(.45, .2, r) , disc * (1. - lid) * .85); f = mix(f, vec3(2.2,1.3,.4), edge); c = mix(c, f, uFire); }
  float alpha = 1.; if (uLine > 0.) { float fill = step(uLine, .35); float o = max(edge, k > 0. ? smoothstep(.02 + w, .02 - w, abs(r - R)) * (1. - lid) : 0.); alpha = mix(o, 1., fill); c = mix(uNeon * 1.25, c, fill); }
 #endif
  gl_FragColor = vec4(fogged(c, vP) * alpha, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#endif
}`;

const blend = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquation: THREE.AddEquation,
};
/** 一种部件的三份材质：上色的、勾边的、线稿时先垫深度的。 */
export function materials(uniforms, defines, eye = 0) {
  const own = eye ? { ...uniforms, uSide: { value: eye }, uTilt: { value: 0.32 } } : uniforms;
  const make = (more, set) =>
    new THREE.ShaderMaterial({
      uniforms: own,
      defines: { ...defines, ...more },
      vertexShader: eye ? EYE_VERTEX : VERTEX,
      fragmentShader: eye ? EYE_FRAGMENT : FRAGMENT,
      side: THREE.DoubleSide,
      ...blend,
      ...set,
    });
  return {
    fill: make({}, {}),
    hull: make({ HULL: 1 }, { side: THREE.BackSide }),
    pre: make({ PRE: 1 }, { colorWrite: false }),
  };
}
