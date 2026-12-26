// 风暴用的着色器：卡片、标的光、字、字后面的暗、光晕，和最后合起来的一遍。
/*
 * 卡片：一片薄薄的板子，正反面都是画面，四边有厚度。虚焦直接算在每张卡片上：越虚边越软、画面越糊，不用另外模糊整张图。
 * 位置都在镜头空间里（镜头在原点，朝 -z 看）。拼标的那些不是正放的方片：四个角是“正看那一点的视线”和一张歪着的平面的交点，
 * 所以从旁边看是歪七扭八的碎片，只有从那一点看才是整整齐齐的格子。
 */
export const cardVertex = /* glsl */ `
in vec4 aPlace; // 位置，虚焦的半径
in vec4 aTurn;  // 朝向，四元数
in vec4 aBody;  // 宽，高，第几格画面，裁成标的程度
in vec4 aCell;  // 它在标里是哪一格：中心 xy、宽、高
in vec4 aLook;  // 亮度，还有几成归编辑器，不透明度，边光的颜色（1 是荧光绿）
in vec4 aMore;  // 画面横着只取多少，受光的程度，是不是影子，裁边时让出多少（标的格子）
in vec4 aPlane; // 歪向哪边 xy，沿视线挪到几倍远，按视线摆的程度
uniform float uLens, uEye; // 焦距，正看标的那一点离它多远
uniform mat4 uMark; uniform vec2 uGrid; // 标怎么摆；一格多长，中心在第几格
uniform mat4 uMoved, uDesk; // 人在画面上挪风暴（和标）、挪编辑器的那一下
out vec2 vAt; out vec3 vNormal, vEye, vRay; out vec2 vLogo;
flat out vec4 vBody, vLook, vMore, vCell; flat out vec2 vSoft; flat out float vSide, vExact;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float thick = aMore.z > .5 ? 0. : aBody.x * .055, away = max(-aPlace.z, .05), px = away / uLens;
  float soft = max(aPlace.w, px * .7), side = 1. - step(.5, abs(normal.z));
  vec3 p = position * vec3(aBody.xy, thick);
  if (side < .5) p.xy += sign(position.xy) * soft; // 正反面往外多铺一圈，留给软边
  vAt = p.xy; vSide = side; vSoft = vec2(soft, px);
  vec2 cell = aCell.xy + vec2(p.x, -p.y) / aBody.xy * aCell.zw;
  vLogo = cell;
  vec3 at = turn(aTurn, p) + aPlace.xyz, ray = vec3(0., 0., 1.);
  if (aPlane.w > 0.) {
    vec3 n = normalize(vec3(aPlane.xy, 1.)), eye = vec3(0., 0., uEye);
    vec3 mid = vec3((aCell.x - uGrid.y) * uGrid.x, (uGrid.y - aCell.y) * uGrid.x, 0.), to = vec3((cell.x - uGrid.y) * uGrid.x, (uGrid.y - cell.y) * uGrid.x, 0.) - eye;
    vec3 center = eye + (mid - eye) * aPlane.z, q = eye + to * dot(n, center - eye) / dot(n, to) + n * p.z;
    at = mix(at, (uMark * vec4(q, 1.)).xyz, aPlane.w); ray = q;
  }
  vRay = ray; vExact = aPlane.w > .999 ? 1. : 0.;
  vNormal = turn(aTurn, normal); vEye = -at;
  vBody = aBody; vLook = aLook; vMore = aMore; vCell = aCell;
  vec4 seen = projectionMatrix * vec4(at, 1.);
  gl_Position = mix(uMoved * seen, uDesk * seen, aLook.y);
}`;
/** 卡片的颜色：正面是缩略图，照着光亮起来，拼标时沿标的边裁掉。 */
export const cardFragment = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tFilm; uniform sampler2D tLogo; uniform vec3 uSun; uniform vec4 uField; // 1/span, pad, 扫光的位置, 扫光的强度
uniform float uEye, uFlat; uniform vec2 uGrid; uniform vec3 uTone; // uFlat：拼成标以后前后一样亮；uTone：彩色退掉几成，边上爆亮，整体加亮
in vec2 vAt; in vec3 vNormal, vEye, vRay; in vec2 vLogo;
flat in vec4 vBody, vLook, vMore, vCell; flat in vec2 vSoft; flat in float vSide, vExact;
out vec4 outColor;
const vec3 GREEN = vec3(.578, .815, .262);
void main() {
  vec3 n = normalize(vNormal), e = normalize(vEye); float facing = dot(n, e);
  if (facing < 0.) discard;
  vec2 half_ = vBody.xy * .5, at = vAt, logo = vLogo;
  if (vMore.z > .5) { // 影子
    vec2 k = abs(vAt) - half_; float d = -max(k.x, k.y), a = smoothstep(-vSoft.x, vSoft.x, d) * vLook.z; outColor = vec4(0., 0., 0., a); return;
  }
  if (vExact > .5) { // 这一点在标上是哪里，顺着视线算，歪着的面上也不走样
    vec2 g = vRay.xy * uEye / (uEye - vRay.z); logo = vec2(g.x, -g.y) / uGrid.x + uGrid.y;
    at = (logo - vCell.xy) / vCell.zw * vec2(1., -1.) * vBody.xy;
  } float soft = vSoft.x, blur = clamp((soft - vSoft.y) / vBody.x, 0., 1.);
  float inLogo = texture(tLogo, (logo + uField.y) * uField.x).r + vMore.w + (1. - vBody.w) * 14.; // 没归位时放开裁切
  float cut = smoothstep(-1., 1., inLogo / max(fwidth(inLogo) * .75, 1e-4));
  float ndl = max(dot(n, uSun), 0.);
  vec3 h = normalize(uSun + e); float glint = pow(max(dot(n, h), 0.), 90.);
  vec3 rimColor = mix(vec3(1.), GREEN * 1.25, vLook.w), color; float alpha;
  if (vSide > .5) { // 侧面：一道亮边
    color = rimColor * (.22 + .6 * ndl) * vLook.x; alpha = (1. - smoothstep(.004, .03, blur)) * cut;
  } else {
    float round_ = vBody.x * mix(.06, .035, vBody.w), slit = vBody.w * max(vSoft.y * .8, vCell.z * uGrid.x * .024);
    half_ -= slit;
    vec2 q = abs(at) - half_ + round_; float d = -(length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_); // 正数在里面
    alpha = smoothstep(-soft, soft, d) * cut;
    vec2 uv = clamp(at / vBody.xy + .5, .01, .99);
    if (!gl_FrontFacing) uv.x = 1. - uv.x;
    uv.x = .5 + (uv.x - .5) * vMore.x;
    float lod = log2(max(soft / vBody.x * float(textureSize(tFilm, 0).x) * 1.1, 1e-3)); lod = max(lod, log2(vSoft.y / vBody.x * float(textureSize(tFilm, 0).x)) - .35);
    vec3 film = vec3(0.);
    if (lod < .6) film = textureLod(tFilm, vec3(uv, vBody.z), max(lod, 0.)).rgb * 4.; else { float o = exp2(max(lod, 0.)) * .33;
    for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1) * 2. - 1.; film += textureLod(tFilm, vec3(uv + vec2(k.x * 1. + k.y * .4, k.y - k.x * .4) * o / vec2(textureSize(tFilm, 0).xy), vBody.z), max(lod - .4, 0.)).rgb; } }
    film *= .25;
    if (lod < 0.) film = clamp(film + (film - textureLod(tFilm, vec3(uv, vBody.z), 1.6).rgb) * .45 * min(-lod, 1.), 0., 1.); // 放得比原图还大的，把边提一提
    film = pow(film, vec3(2.2));
    float gray = dot(film, vec3(.2126, .7152, .0722)), leaf = smoothstep(.0, .25, film.g - max(film.r, film.b)); // 荧光绿留着，别的彩色往灰里退
    film = mix(film, vec3(gray), uTone.x * (1. - .75 * leaf));
    vec3 r = reflect(-e, n); float sheen = pow(max(dot(r, uSun), 0.), 5.); // 一大片柔光从卡片上滑过去，才像有光的东西
    float fall = mix(1., .5 + .95 * smoothstep(-.75, .75, dot(at / vBody.y, vec2(-.45, .9)) + (ndl - .7) * 1.4), 1. - vBody.w);
    color = film * vLook.x * mix(1., mix((.62 + .62 * ndl) * fall, 1., uFlat * vBody.w) * (gl_FrontFacing || vBody.w > .5 ? 1. : .6), vMore.y);
    color += vec3(.9, 1., .96) * sheen * .045 * (1. - vBody.w) * min(vLook.x, 1.);
    float line = (1. - smoothstep(vSoft.y * .8, vSoft.y * 2.4 + vBody.x * .012, d)) * (1. - blur * 6.); // 边上的一线光
    color += rimColor * max(line, 0.) * (.10 + .55 * pow(1. - facing, 2.) + .5 * vLook.w) * min(vLook.x, 1.2);
    color += vec3(1.) * glint * .55 * min(vLook.x, 1.);
    // 斜边：朝着光的上沿和左沿亮一线，读得出是一张张有厚度的卡
    vec2 k = abs(at) - half_, side = k.x > k.y ? vec2(sign(at.x), 0.) : vec2(0., sign(at.y));
    float edge = 1. - smoothstep(vSoft.y * .9, vSoft.y * 1.8 + vBody.x * .02, d);
    color += edge * vBody.w * (max(dot(side, vec2(-.55, .83)), 0.) * .8 + uTone.y * 3.) * rimColor;
    color *= 1. + uTone.z;
  }
  float sweep = exp(-pow((logo.x + logo.y * .55 - uField.z) * .42, 2.)) * uField.w * vBody.w;
  color += (color * 1.6 + .12) * sweep;
  alpha *= vLook.z;
  if (alpha < .003) discard;
  outColor = vec4(color * alpha, alpha);
}`;

/** 铺满画面的一张。 */
export const screenVertex = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
/** 标的光，立在标那块平面上，咬合时沿着轮廓往外扩。uHalo：贴着轮廓的一层多亮、散多宽，往外扩的那一圈多亮、扩到哪（都是标的格子）。 */
export const haloVertex = /* glsl */ `uniform mat4 uMark, uMoved; uniform float uSpan; uniform vec2 uGrid; out vec2 vLogo;
void main() { vec2 p = position.xy * uSpan; vLogo = vec2(p.x, -p.y) / uGrid.x + uGrid.y; gl_Position = uMoved * (projectionMatrix * uMark * vec4(p, -.05, 1.)); }`;
export const haloFragment = /* glsl */ `uniform sampler2D tLogo; uniform vec4 uField, uHalo; in vec2 vLogo; out vec4 outColor;
void main() {
  float d = -texture(tLogo, (vLogo + uField.y) * uField.x).r, out_ = max(d, 0.), rim = 1. - smoothstep(6.4, 7.9, d);
  // 往外推的一道光：前沿利，后面拖着渐暗的一片。标中间的洞里不画，不然一圈套一圈
  float ring = smoothstep(uHalo.w + .1 + .06 * uHalo.w, uHalo.w - .05, out_) * exp(-max(uHalo.w - out_, 0.) * 1.15);
  float hole = max(7.5 - vLogo.x, max(dot(vLogo - vec2(7.5, 6.8), vec2(.517, -.856)), dot(vLogo - vec2(17.6, 12.9), vec2(.611, .791))));
  ring *= smoothstep(-.9, .1, hole);
  outColor = vec4(vec3(.95, 1., .93) * (uHalo.x * exp(-out_ / uHalo.y) + uHalo.z * ring) * rim * step(.0, d), 0.);
}`;
/** 一行字：四个角在画面上的位置直接给。 */
export const wordVertex = /* glsl */ `uniform vec4 uCorner[4]; out vec2 vUv; void main() { vUv = uv; gl_Position = mix(mix(uCorner[0], uCorner[1], uv.x), mix(uCorner[2], uCorner[3], uv.x), uv.y); }`;
export const wordFragment = /* glsl */ `uniform sampler2D tWord; uniform float uAlpha; in vec2 vUv; out vec4 outColor;
void main() { vec4 ink = texture(tWord, vUv); outColor = vec4(pow(ink.rgb / max(ink.a, 1e-3), vec3(2.2)) * ink.a, ink.a) * uAlpha; }`;
/** 字后面压一片暗。uBox：中心、半径；uBack：字被挪过时，画面上的一点换算回没挪时的位置。 */
export const veilFragment = /* glsl */ `uniform vec4 uBox; uniform float uDark; uniform mat3 uBack; in vec2 vUv; out vec4 outColor;
void main() { vec2 at = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), q = ((uBack * vec3(at, 1.)).xy - uBox.xy) / uBox.zw; float r = dot(q, q); outColor = vec4(0., 0., 0., uDark * exp(-r * r)); }`;
/** 光晕：缩小一级，头一级只留亮的地方；再从小到大加回来。 */
export const downFragment = /* glsl */ `uniform sampler2D tMap; uniform vec2 uStep; uniform float uFirst; in vec2 vUv; out vec4 outColor;
void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 s = texture(tMap, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uStep).rgb; if (uFirst > .5) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(.95, 2., l) / (1. + l * .2); } c += s; } outColor = vec4(c * .25, 1.); }`;
export const upFragment = /* glsl */ `uniform sampler2D tMap, tMore; uniform vec2 uStep; in vec2 vUv; out vec4 outColor;
void main() { vec3 c = texture(tMap, vUv).rgb * .25; for (int i = 0; i < 4; i++) c += texture(tMap, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uStep * .75).rgb * .1875; outColor = vec4(c * .85 + texture(tMore, vUv).rgb, 1.); }`;
/**
 * 最后合起来：底、卡片、光晕、漩涡中间的光、四角压暗、颗粒，算成屏幕的颜色。
 * uGround：底有多实、中间的光多亮、底有多亮、四角压暗；uCenter：底的光在哪；uPost：光晕、色散、颗粒；
 * uCore：漩涡中间那团光多亮、多大，穿过卡片缝的光束多亮、多长；uCoreAt：它在哪，放大几倍。
 */
export const lastFragment = /* glsl */ `uniform sampler2D tScene, tBloom; uniform vec4 uGround; uniform vec2 uCenter; uniform vec3 uPost, uCoreAt; uniform vec4 uCore; in vec2 vUv; out vec4 outColor;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec2 at = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), c = (at - uCenter) / 1080., k = (at - uCoreAt.xy) / 1080. / uCoreAt.z;
  vec4 s = texture(tScene, vUv);
  if (uPost.y > .0005) { vec2 off = vec2(c.x, -c.y * .5625) * uPost.y; s.r = texture(tScene, vUv - off).r; s.b = texture(tScene, vUv + off).b; }
  vec3 beam = vec3(0.);
  if (uCore.x + uCore.z > .002) { // 从这一点往光芯走，一路上没被卡片挡住的地方才漏得过来：卡片转起来，光束就跟着扫
    float sum = 0., jit = hash(gl_FragCoord.xy * 1.7), far = length(k);
    for (int i = 0; i < 28; i++) { float f = (float(i) + jit) / 28.; vec2 q = k * (1. - f * uCore.w), way = q * 1080. * uCoreAt.z + uCoreAt.xy; sum += exp(-dot(q, q) / (uCore.y * uCore.y * 2.4)) * (1. - texture(tScene, vec2(way.x / 1080., 1. - way.y / 1920.)).a); }
    beam = vec3(.86, 1., .8) * (uCore.z * pow(sum / 28., 1.2) * exp(-far * 3.) * (1. - .6 * s.a) + uCore.x * exp(-far * far / (uCore.y * uCore.y)) * (1. - s.a));
  }
  float r = length(c * vec2(1., .82)); vec3 ground = vec3(uGround.z) + vec3(.92, 1., .95) * uGround.y * exp(-r * r * 5.);
  vec4 o = vec4(s.rgb + ground * (1. - s.a) * uGround.x, s.a + uGround.x * (1. - s.a));
  vec3 bloom = texture(tBloom, vUv).rgb * uPost.x + beam; o.rgb += bloom; o.a = max(o.a, clamp(max(bloom.r, max(bloom.g, bloom.b)), 0., 1.));
  o.rgb *= mix(1., 1. - uGround.w * smoothstep(.35, 1.05, r), uGround.x);
  vec3 v = o.rgb / max(o.a, 1e-4); v = min(v, 8.); v = mix(v, 1. - .3 * exp(-(v - .7) / .3), step(.7, v)); // 高光压住，别的不动
  v = mix(12.92 * v, 1.055 * pow(max(v, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, v));
  v += (hash(gl_FragCoord.xy) - .5) * uPost.z; v = clamp(v, 0., 1.);
  outColor = vec4(v * o.a, o.a);
}`;
