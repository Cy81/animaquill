// 城里的几层：楼（和从正上方看它的三张图）、广告牌的纸和字、脚边扬起的尘、腰上的云。
import { MAP } from "./city.js";
import { COMMON, LIT, PLACE, SUNLIT, TOWN, num } from "./glsl-common.js";

/** 从正上方看下来，每一处最高有多高。 */
export const heightVertex = /* glsl */ `
  ${COMMON} ${PLACE}
  in vec3 position;
  out float vHeight;
  void main() {
    if (rise.w > 1.5) { // 广告牌太薄，影子另外算
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    vec3 n = vec3(0.0);
    vec3 p = place(position, n);
    vHeight = p.y;
    vec2 q = (p.xz - vec2(${num(MAP[0])}, ${num(MAP[1])})) / ${num(MAP[2])} * 2.0 - 1.0;
    gl_Position = vec4(q, 0.9 - p.y / 500.0, 1.0);
  }
`;
/** 把高度写进图里。 */
export const heightFragment = /* glsl */ `
  precision highp float;
  in float vHeight;
  out vec4 o;
  void main() {
    o = vec4(vHeight, 0.0, 0.0, 1.0);
  }
`;

/** 顺着太阳走一遍高度图：这一处多高以上才晒得到（r），挡它的楼有多远（g）。 */
export const castFragment = /* glsl */ `
  ${COMMON} ${TOWN}
  in vec2 vScreen;
  out vec4 o;
  void main() {
    vec2 p = vec2(${num(MAP[0])}, ${num(MAP[1])}) + (vScreen * 0.5 + 0.5) * ${num(MAP[2])},
      way = normalize(uSunWay.xz);
    float climb = uSunWay.y / length(uSunWay.xz), reach = 2.6, top = 0.0, far = 0.0;
    for (int k = 0; k < STEPS; k++) {
      float over = roof(p + way * reach, 1.6 + reach * 0.05) - reach * climb;
      if (over > top) {
        top = over;
        far = reach;
      }
      reach *= STRIDE;
    }
    o = vec4(top, far, 0.0, 1.0);
  }
`;
/** 城从正上方看是什么颜色：拉远以后，楼化进这张图里。 */
export const roofsFragment = /* glsl */ `
  ${COMMON} ${TOWN} ${SUNLIT} ${LIT}
  in vec2 vScreen;
  out vec4 o;
  void main() {
    vec2 q = vScreen * 0.5 + 0.5, p = vec2(${num(MAP[0])}, ${num(MAP[1])}) + q * ${num(MAP[2])};
    vec3 at = vec3(p.x, roof(p, 1.0), p.y), n = vec3(0.0, 1.0, 0.0);
    float sky = skylight(at, n);
    o = vec4(lit(sunlight(at, n), sky * mix(0.82, 1.0, smoothstep(2.0, 20.0, at.y)),
      0.03 + 0.2 * (1.0 - sky)),
      1.0);
  }
`;

/** 楼：每个盒子的角摆到哪。 */
export const cityVertex = /* glsl */ `
  ${COMMON} ${PLACE}
  in vec3 position, normal;
  out vec3 vWorld, vNormal, vLocal;
  flat out vec4 vPlan, vRise;
  void main() {
    vec3 n = normal, p = place(position, n);
    vWorld = p;
    vNormal = n;
    vLocal = vec3(position.x * plan.z, mix(rise.x, rise.y, position.y), position.z * plan.w);
    vPlan = plan;
    vRise = rise;
    gl_Position = uView * vec4(p / uDistance - uCamera, 1.0);
  }
`;
/** 冲击波扫过的地方：前沿一道亮，后面拖一条灰。 */
export const WAVES = /* glsl */ `
  // 一圈冲击波：x 是前沿有多亮，y 是后面有多灰。late 是过了多久，speed 是每秒多少米
  vec2 wave(vec2 p, float late, float speed) {
    if (late <= 0.0) return vec2(0.0);
    vec2 off = p - uFootprint.xy;
    off.x -= clamp(off.x, -0.3 * uFootprint.z, 0.3 * uFootprint.z);
    float d = length(off) - late * speed, fade = exp(-late * 1.5), wide = 16.0 + 26.0 * late * 3.0;
    return vec2(exp(-pow(d / wide, 2.0)), d < 0.0 ? exp(d / 150.0) * (1.0 - exp(d / 22.0)) : 0.0)
      * fade;
  }
  // 城里两圈都扫过以后，地上是什么颜色
  vec3 swept(vec3 c, vec2 p) {
    vec2 w = wave(p, uCityWaves.x, WAVE) + 0.8 * wave(p, uCityWaves.y, WAVE * 1.6);
    return c * (1.0 - 0.62 * w.y) + (PAPER * 1.10 - c) * min(w.x * 1.3, 1.0);
  }
`;
/** 楼的颜色：白纸做的，靠影子和一点点墙上的线看出大小。 */
export const cityFragment = /* glsl */ `
  ${COMMON} ${TOWN} ${SUNLIT} ${LIT} ${WAVES}
  uniform sampler2D uRoofs; // 城从正上方看的样子
  in vec3 vWorld, vNormal, vLocal; // 位置（米）、法线、在盒子自己身上的哪里（米）
  flat in vec4 vPlan, vRise;
  out vec4 o;
  // 每隔 gap 米一道 wide 米宽的细槽，远了自己化开
  float groove(float v, float gap, float wide) {
    float px = fwidth(v) / gap, q = abs(fract(v / gap) - 0.5), w = wide / gap * 0.5;
    float line = 1.0 - smoothstep(w, w + px, q);
    return mix(line, w * 2.0, smoothstep(0.35, 0.9, px));
  }
  void main() {
    vec3 n = normalize(vNormal), here = vWorld / uDistance, rel = here - uCamera;
    float dist = length(rel);
    float sky = skylight(vWorld, n), facing = max(dot(n, uSunWay), 0.0);
    float sun = facing > 0.0 ? sunlight(vWorld, n) : 0.0, feet = footShade(here);
    float byMark = pastMark(here, uSunWay, 0.055),
      openSky = skyPastMark(here, n) * feet * mix(0.80, 1.0, byMark), upward = n.y * 0.5 + 0.5;
    float bounce = (0.10 + 0.19 * (1.0 - sky) * (1.0 - upward) * openSky + 0.05 * (1.0 - upward))
      * feet;
    vec3 c = PAPER
      * lit(sun * byMark * facing / 0.66, sky * mix(0.86, 1.0, upward) * openSky,
        bounce * mix(1.0, 0.3, upward));
    // 墙上的楼层和竖缝：只有一点点深，给出尺度
    if (abs(vNormal.y) < 0.8 && vRise.w < 1.5) {
      float along = abs(vLocal.x) > vPlan.z * 0.4999 ? vLocal.z : vLocal.x; // 顺着墙走
      float lines = vRise.w < 0.45 ? groove(vLocal.y, 3.6, 1.3) : vRise.w < 0.75
        ? groove(along, 3.2, 1.1) : max(groove(vLocal.y, 3.6, 1.4) , 0.6 * groove(along, 5.0, 0.8));
      c *= 1.0 - 0.17 * lines;
    } else if (vRise.w < 1.5) {
      vec2 e = vPlan.zw * 0.5 - abs(vLocal.xz);
      float rim = min(e.x, e.y); // 女儿墙
      c *= 1.0 - 0.10
        * (smoothstep(0.7, 0.9 + fwidth(rim), rim) * (1.0 - smoothstep(1.2, 2.6, rim)));
    }
    c *= 0.955 + 0.06 * fract(vRise.z * 17.0);
    if (vRise.w > 1.5) c = PAPER * mix(0.97, 0.7, smoothstep(0.5, -0.5, n.z)); // 广告牌
    else c = mix(c, swept(c, vWorld.xz), exp(-max(vWorld.y, 0.0) / 45.0)); // 只扫过地面和矮的那一截
    c = mix(c,
      PAPER * texture(uRoofs,
        (vWorld.xz - vec2(${num(MAP[0])}, ${num(MAP[1])})) / ${num(MAP[2])}).rgb,
      smoothstep(FADE0, FADE1, uDistance));
    c = mix(c, haze(), (1.0 - exp(-max(dist - 0.75, 0.0) * mix(0.13, 0.36, uInCity))) * 0.94);
    o = vec4(c, 1.0 / dist);
  }
`;

/** 牌子上的纸：格子线，标浮起来时底下的一点影子。 */
export const paperVertex = /* glsl */ `
  ${COMMON}
  in vec3 position;
  uniform vec4 uBoard; // 中心高度、半宽、半高（米）
  out vec2 vPoster; // 海报的像素
  out vec3 vWorld;
  void main() {
    vec3 p = vec3(position.x * uBoard.y, uBoard.x + position.y * uBoard.z, 0.0);
    vPoster = vec2(540.0 + p.x * 100.0, 960.0 - (p.y - uBoard.x) * 100.0);
    vWorld = p / uDistance;
    gl_Position = uView * vec4(vWorld - uCamera, 1.0);
  }
`;
/** 纸的颜色。 */
export const paperFragment = /* glsl */ `
  ${COMMON}
  uniform float uLift; // 标从纸上浮起来了多少
  in vec2 vPoster;
  in vec3 vWorld;
  out vec4 o;
  // 从 from 起每隔 gap 一条细线
  float rule(float v, float from, float gap) {
    float px = fwidth(v), q = abs(fract((v - from) / gap + 0.5) - 0.5) * gap;
    return clamp((0.5 - q) / max(px, 1.0) + 0.5, 0.0, 1.0) * min(1.0, 1.0 / max(px, 0.001));
  }
  void main() {
    float line = max(rule(vPoster.x, 84.0, 190.0), rule(vPoster.y, 412.0, 200.0));
    vec3 c = mix(PAPER, INK, 0.17 * line);
    vec2 cell = cellOf(vWorld.xy + vec2(-0.012, 0.022) * uSide * uLift * 2.0); // 影子往右下错开一点
    c *= 1.0 - 0.24 * uLift * (1.0 - smoothstep(-0.5, 1.5, field(cell)));
    float dist = length(vWorld - uCamera);
    o = vec4(c * mix(1.0, 0.95, uInCity), 1.0 / dist);
  }
`;
/** 海报上的字，一样东西一张小卡片。 */
export const cardVertex = /* glsl */ `
  ${COMMON}
  in vec3 position;
  in vec4 rect; // 在贴图里的哪一格：中心、宽、高（海报的像素）
  in float title; // 1 是标题的大字
  in mat4 instanceMatrix;
  out vec2 vUv, vOutside;
  uniform vec2 uSheet; // 贴图多大（海报的像素）
  uniform vec4 uBoard; // 牌子的中心高度、半宽、半高（米）
  uniform float uFlying; // 1 是标题已经被撞飞
  void main() {
    vUv = vec2((rect.x + position.x * rect.z) / uSheet.x,
      1.0 - (rect.y - position.y * rect.w) / uSheet.y);
    vec4 p = instanceMatrix
      * vec4(position.x * rect.z * 0.01, position.y * rect.w * 0.01, 0.0, 1.0);
    vOutside = title > 0.5 ? vec2(-1.0) : abs(vec2(p.x, p.y - uBoard.x)) - uBoard.yz;
    gl_Position = uView * vec4(p.xyz / uDistance - uCamera, 1.0);
    // 飞起来的字在最前面
    if (uFlying * title > 0.5) gl_Position.z = -0.99 * gl_Position.w;
  }
`;
/** 字的颜色：贴图里只有墨有多浓。 */
export const cardFragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uPoster;
  in vec2 vUv, vOutside;
  out vec4 o;
  void main() {
    if (max(vOutside.x, vOutside.y) > 0.0) discard; // 拖到牌子外面的小字不画
    float ink = texture(uPoster, vUv).a;
    if (ink < 0.004) discard;
    // 网页是在屏幕的色值上混的，这里在线性的光里混：换算一下，细线和小字才一样重
    ink = (0.9047 - pow((mix(0.957, 0.0902, ink) + 0.055) / 1.055, 2.4)) / 0.8961;
    o = vec4(INK, clamp(ink, 0.0, 1.0));
  }
`;

/**
 * 一团一团的尘和云，永远朝着镜头。own 是每团自己的数：尘是 [绕标的角度, 第几圈（0、1）, 随机数, 随机数]，
 * 腰上的云是 [横着, 2, 前后, 高低]，单位是标的边长。
 */
export const puffVertex = /* glsl */ `
  ${COMMON}
  in vec3 position;
  in vec4 own;
  uniform vec3 uRight, uUp;
  out vec2 vLocal;
  out vec3 vKind;
  out float vAlpha;
  void main() {
    float side = uFootprint.z, size, alpha;
    vec3 at;
    vec2 stretch = vec2(1.0);
    vec2 way = vec2(cos(own.x), sin(own.x)), base = uFootprint.xy;
    if (own.y < 1.5) {
      float late = own.y < 0.5 ? uCityWaves.x : uCityWaves.y,
        speed = own.y < 0.5 ? WAVE : WAVE * 1.6;
      float away = max(late, 0.0) * speed * (0.80 + 0.17 * own.z), age = max(late - 0.02, 0.0);
      // 落在脚的外沿之外：横着是标那么宽，前后很薄
      at = vec3(base.x + way.x * away + clamp(way.x * 2.0, -1.0, 1.0) * 0.3 * side, 0.0,
        base.y + way.y * away + clamp(way.y * 2.0, -1.0, 1.0) * uThick * side);
      size = (46.0 + 70.0 * own.w) * (0.6 + 2.0 * (1.0 - exp(-age * 5.0)));
      at.y = size * (0.14 + 0.24 * own.w);
      stretch = vec2(1.25, 0.75);
      alpha = step(0.0, late) * smoothstep(0.0, 0.03, late)
        * exp(-late * (own.y < 0.5 ? 5.0 : 6.5)) * (own.y < 0.5 ? 0.30 : 0.22)
        * smoothstep(0.35, -0.15, way.y);
    } else {
      at = vec3(base.x + own.x * side + 30.0 * (uTime - 1.0), own.w * side, base.y + own.z * side);
      size = (0.36 + 0.24 * fract(own.x * 7.31)) * side;
      stretch = vec2(1.9, 0.36);
      alpha = 0.5 * smoothstep(0.74, 0.92, uTime) * (1.0 - smoothstep(1500.0, 5000.0, uDistance));
    }
    vLocal = position.xy * 2.0;
    vKind = vec3(own.y, own.y > 1.5 ? vec2(own.x, own.z) * 3.17 : own.zw);
    vAlpha = alpha;
    vec3 p = at / uDistance
      + (uRight * position.x * stretch.x + uUp * position.y * stretch.y) * size / uDistance
      - uCamera;
    vAlpha *= smoothstep(0.10, 0.45, length(at / uDistance - uCamera)); // 太贴镜头的不画
    gl_Position = vAlpha > 0.003 ? uView * vec4(p, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
/** 一团云的颜色：查云的噪声，边上散开，朝上的一面亮。 */
export const puffFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uCloud;
  in vec2 vLocal;
  in vec3 vKind;
  in float vAlpha;
  out vec4 o;
  void main() {
    float away = dot(vLocal, vLocal);
    if (away > 1.0) discard;
    vec2 uv = vLocal * (vKind.x > 1.5 ? vec2(0.20, 0.085) : vec2(0.16)) + vKind.yz * 7.0;
    float thick = texture(uCloud, uv).r, lift = texture(uCloud, uv + vec2(0.012, -0.02)).r;
    float cover = smoothstep(0.0, 0.55, thick - 0.12 - away * 0.62) * smoothstep(1.0, 0.45, away);
    float bright = clamp(0.90 + 0.16 * vLocal.y + 0.55 * (thick - lift), 0.62, 1.02);
    o = vec4(vec3(0.90, 0.905, 0.905) * bright, cover * vAlpha);
  }
`;
