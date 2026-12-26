// 铺满画面的一张：每个像素四条视线，碰到石碑画石碑，碰到地画地，都没碰到画天；最后叠上太阳和它的光尾。
import { LENS, SKY } from "./glsl-sky.js";
import { STONE } from "./glsl-stone.js";
import { GROUND } from "./glsl-ground.js";

/** 铺满画面的一个三角形。 */
export const vertex = `
  in vec3 position;
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
/** 颜色；透明度那一格写的是这里看得见多少天，后期的光束要用。 */
export const fragment = `
  precision highp float;
  precision highp int;
  ${LENS} ${SKY} ${STONE} ${GROUND}
  uniform float uDim; // 太阳刚离开纸的时候，别的都暗下来多少
  uniform vec4 uRing; // 句号：里圈半径（外圈的几分之几）、热到几成、多不透明、是不是在最前面
  uniform float uCalm; // 落回来的句号收成金圈，收了多少
  uniform vec3 uTail[8]; // 光尾上的几个点：在屏幕哪里、多粗
  uniform float uTailK; // 光尾有多亮
  out vec4 o;
  // 屏幕上的一点往哪边看
  vec3 look(vec2 at) {
    return normalize(uFwd * uLens.x + uRight * (at.x - uLens.y) - uUp * (at.y - uLens.z));
  }
  // 这条视线从字的旁边多近的地方过去：给字背后垫一圈深色的柔影
  float shade(vec3 d) {
    float k = 0.0;
    for (int r = 0; r < 4; r++) {
      vec3 lo, ld;
      enter(r, uCam, d, lo, ld);
      if (ld.z > -1e-4) continue;
      vec2 p = (lo + ld * (-lo.z / ld.z)).xy + vec2(-0.02, 0.03);
      if (p.y < -0.25 || p.y > 1.3) continue;
      p.y = max(p.y, 0.0);
      k = max(k,
        exp(-max(glyph(r, p), 0.0) * 11.0) * smoothstep(-0.25, 0.0, lo.y + ld.y * (-lo.z / ld.z)));
    }
    return 0.50 * k;
  }
  void main() {
    vec2 screen = vec2(gl_FragCoord.x, 1920.0 - gl_FragCoord.y);
    vec3 sum = vec3(0);
    float clear = 0.0, z = FAR * 0.98;
    // 四条视线在一个像素里各偏多少
    const vec2 OFFSETS[4] = vec2[4](vec2(-0.125, -0.375), vec2(0.375, -0.125), vec2(-0.375, 0.125),
      vec2(0.125, 0.375));
    for (int i = 0; i < 4; i++) {
      turn = i;
      vec2 at = screen + OFFSETS[i];
      vec3 d = look(at), c;
      float seen = 0.0, dist = 1e5;
      Hit h = trace(uCam, d);
      float g = d.y < -1e-4 ? -uCam.y / d.y : 1e5;
      if (g > 320.0) g = 1e5;
      if (h.row >= 0 && h.t < g) {
        dist = h.t;
        c = stone(h, uCam + d * h.t, d, h.t, true);
      } else if (g < 1e4) {
        vec3 p = uCam + d * g;
        dist = g;
        c = ground(p, d, g);
      } else {
        c = skyAt(vec3(d.x, max(d.y, 0.0), d.z));
        seen = 1.0;
      }
      // 太阳刚离开纸：别的都暗下来，只有它照着的一圈是亮的
      if (uDim > 0.001 && dist < 1e4) {
        float k = length(uCam + d * dist - uSunPos);
        c *= mix(vec3(1),
          mix(vec3(0.60, 0.47, 0.34), vec3(1.50, 1.16, 0.80), 1.0 / (1.0 + k * k * 0.95)), uDim);
      }
      if (uPale > 0.001 && h.row < 0 && dist > 3.0) c *= 1.0 - uPale * shade(d); // 字背后一圈深色柔影
      if (dist < 1e4) {
        vec3 far = skyAt(normalize(vec3(d.x, 0.0005, d.z)));
        c = mix(c, far, mist(dist) * (1.0 - uFlat) * (h.row >= 0 && h.t < g ? 0.09 : 1.0));
      }
      // 太阳：在天上时被石碑和地平线挡着，刚拎起来时在最前面
      float r = length(at - uSunAt.xy) / uSunAt.z, soft = 0.9 / uSunAt.z,
        on = smoothstep(1.0 + soft, 1.0 - soft, r)
          * smoothstep(uRing.x - soft, uRing.x + soft, r + (uRing.x < 0.01 ? 1.0 : 0.0));
      if (uRing.w > 0.001) { // 两层光晕
        float away = max(r - 1.0, 0.0),
          hot = uRing.w * uRing.z * smoothstep(0.1, 0.6, uRing.y) * (1.0 - 0.93 * uCalm);
        c += hot * (vec3(1.6, 1.05, 0.42) * exp(-away * 5.0)
          + vec3(0.55, 0.26, 0.07) * exp(-away * 1.3));
      }
      float front = max(seen, uRing.w); // 墨 → 烧红 → 发白
      vec3 ember = vec3(1.25, 0.20, 0.015),
        disc = mix(mix(mix(vec3(0.0086), ember, smoothstep(0.0, 0.25, uRing.y)),
          vec3(3.4, 1.05, 0.10), smoothstep(0.2, 0.6, uRing.y)),
          uDisc * uSunAt.w * (1.0 + 0.25 * (1.0 - r * r)), smoothstep(0.6, 1.0, uRing.y));
      disc += vec3(3.0, 2.8, 2.3) * smoothstep(0.95, 0.35, r) * smoothstep(0.15, 0.5, uRing.y)
        * uRing.w; // 芯是白的
      disc = mix(disc, vec3(1.0, 0.66, 0.12), uCalm);
      c = mix(c, disc, on * front * uRing.z);
      float halo = uRing.w * uRing.z * smoothstep(0.05, 0.5, uRing.y)
        * exp(-max(r - 1.0, 0.0) * 0.75) * (1.0 - 0.9 * uCalm);
      c = mix(c,
        c * mix(vec3(1.0, 0.52, 0.26), uDisc, uRing.y) + mix(ember, uDisc, uRing.y) * 0.10,
        halo * 0.8); // 近处的光把纸烤热
      if (uTailK > 0.001) { // 拖在后面的光尾
        float g = 0.0;
        for (int j = 0; j < 7; j++) {
          vec2 a = uTail[j].xy, b = uTail[j + 1].xy - a, q = at - a;
          float u = clamp(dot(q, b) / max(dot(b, b), 1e-3), 0.0, 1.0),
            w = mix(uTail[j].z, uTail[j + 1].z, u), l = length(q - b * u) / w;
          g = max(g, exp(-l * l * 1.6) * pow(1.0 - (float(j) + u) / 7.0, 1.6));
        }
        c = mix(c, vec3(1.9, 1.05, 0.42), g * uTailK * (1.0 - on * front));
      }
      sum += c;
      clear += seen;
      if (i == 0 && dist < 1e4) z = dist * dot(d, uFwd);
    }
    o = vec4(sum * 0.25, clear * 0.25);
    gl_FragDepth = depthOf(z);
  }
`;
