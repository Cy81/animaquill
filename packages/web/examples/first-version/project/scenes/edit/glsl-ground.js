// 脚下的平原：先是纸，后来是盐湖，薄薄一层水照出天和石碑；夜里参考线成了街道。
import { POSTER } from "../../code/poster.js";
import { CELL, footOf, toX } from "./plan.js";
import { num } from "./glsl-num.js";

/** 要接在 STONE 后面。 */
export const GROUND = `
  uniform sampler2D uMarks; // 纸上留着的小字、细线、标
  uniform mat3 uMarksFrom; // 海报被人挪开以后，纸上的一点原来在哪
  uniform float uInk, uStretch; // 小字还剩多少墨；纸往远处拉长了多少
  uniform float uWet, uShell, uGrid; // 水有多薄多亮；晒裂的壳、参考线有多明显
  uniform vec3 uStreet; // 街灯的颜色
  uniform float uWave; // 水上的灯漫开了多远
  uniform vec3 uWaveAt; // 从哪里（x、z）漫开；句号落下那一圈走了多远
  uniform vec4 uLamp; // 落回来的句号在哪、多亮
  // 字的左边，参考线从这里数
  const float LEFT = ${num(toX(POSTER.left))};
  // 第 i 格的正中，歪一点
  vec2 cell(vec2 i) {
    return i + 0.5 + 0.36 * sin(vec2(hash(i), hash(i + 19.7)) * 6.2832);
  }
  // 盐湖晒裂的壳：一格一格的，边上微微拱起来
  float crust(vec2 p, float w) {
    vec2 i = floor(p), best = vec2(0);
    float near = 1e3;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = cell(i + vec2(x, y));
      float k = dot(c - p, c - p);
      if (k < near) {
        near = k;
        best = c;
      }
    }
    float edge = 1e3;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec2 c = cell(floor(best) + vec2(x, y)), d = c - best;
      if (dot(d, d) > 1e-4) edge = min(edge, dot(0.5 * (best + c) - p, normalize(d)));
    }
    return smoothstep(0.024 + w, 0.0, edge) * 0.024 / (0.024 + w);
  }
  // 一个像素分四份画，这是第几份
  int turn = 0;
  // 白的平原：先是纸，后来是盐湖，薄薄一层水照出天
  vec3 ground(vec3 p, vec3 d, float dist) {
    float px = dist / uLens.x / max(-d.y, 0.02);
    vec2 poster = vec2(p.x * ${num(CELL)} + 500.0,
      p.z / uStretch * ${num(CELL)} + ${num(footOf(3) + 0.018)});
    // 参考线：g 是第几格，w 是一个像素多宽，near 是离线多远
    vec2 g = vec2(p.x - LEFT,
      (poster.y - ${num(POSTER.top % POSTER.pitch)}) / ${num(POSTER.pitch)}),
      w = vec2(dist / uLens.x, px / uStretch * 0.95);
    vec2 near = abs(g - floor(g + 0.5));
    vec2 line = clamp((0.0020 + w * 0.6 - near) / (w * 1.2), 0.0, 1.0)
      * min(vec2(1.0), 0.0034 / max(w, 0.0034));
    vec2 from = (uMarksFrom * vec3(poster, 1.0)).xy;
    float grid = max(line.x, line.y) * smoothstep(0.0, 0.05, uGrid), ink = 0.0;
    if (all(greaterThan(from, vec2(0))) && all(lessThan(from, vec2(1080, 1920))))
      ink = texture(uMarks, from / vec2(1080, 1920)).r;
    vec3 plain = mix(vec3(0.9047, 0.9047, 0.8880), vec3(0.0086), max(ink * uInk, grid * 0.055));
    if (uFlat > 0.999) return plain;
    float sun = mix(1.0, light(p + vec3(0, 0.003, 0), toSun(p)), uCast), open = close(p);
    vec3 c = mix(uShade, uLit, sun) * open, sparks = vec3(0);
    c *= 1.0 - 0.80 * ink * uInk;
    // 晒裂的壳
    float shell = dist < 14.0 ? crust(p.xz * 3.3, px * 2.4) * smoothstep(14.0, 4.0, dist) : 0.0;
    c *= 1.0 - shell * uShell * (0.35 + 0.65 * sun);
    c += uLit * shell * uShell * 0.12 * sun;
    c *= 1.0 - grid * uGrid;
    // 水面
    if (uWet > 0.001) {
      vec2 q = p.xz * vec2(1.0, 0.55);
      float calm = 1.0 / (1.0 + px * 28.0);
      vec2 wave = (vec2(vnoise(q * 6.0 + uTime * 0.35), vnoise(q * 6.0 + 40.0 - uTime * 0.3)) - 0.5)
        * 0.050 * calm
        + (vec2(vnoise(q * 21.0), vnoise(q * 21.0 + 11.0)) - 0.5) * 0.022 * calm;
      vec3 n = normalize(vec3(wave.x * 0.3, 1.0, wave.y * 0.45)), seen = vec3(0);
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-d, n), 0.0), 4.0),
        wet = uWet * mix(0.55, 1.0, smoothstep(0.3, 0.62, vnoise(q * 0.9 + 5.0))),
        jig = fract(hash(gl_FragCoord.xy) + 0.25 * float(turn));
      for (int i = 0; i < 4; i++) {
        float k = (float(i) + jig) / 4.0 - 0.5;
        vec3 m = reflect(d,
          normalize(n + vec3(0.012 * (fract(jig * 7.0 + float(i) * 0.38) - 0.5), 0.0, 0.085 * k)));
        m.y = abs(m.y) + 0.001;
        if (uNight < 0.99) { // 夜里水上不映字，免得读成乱码
          Hit h = trace(p + vec3(0, 0.004, 0), m);
          if (h.row >= 0) {
            seen += mix(stone(h, p, m, dist + h.t, false), skyAt(normalize(m)), uNight);
            continue;
          }
        }
        m = normalize(m);
        seen += skyAt(m);
        // 太阳落在水上的一条金光，被水纹打碎
        float side = atan(m.x, -m.z) - atan(uSunSee.x, -uSunSee.z),
          high = m.y - max(uSunSee.y, 0.0);
        seen += uDisc * vec3(2.6, 1.7, 1.0) * exp(-side * side * 240.0 - high * high * 26.0)
          * uSunUp;
      }
      seen /= 4.0;
      float broken = smoothstep(0.30, 0.62,
        vnoise(vec2(p.x * 1.6 + uTime * 0.2, p.z * 11.0 - uTime * 0.8)) * 0.6
          + vnoise(vec2(p.x * 4.0, p.z * 27.0 + uTime)) * 0.4);
      c = mix(c, seen,
        clamp(fres * wet + 0.26 * wet * uNight, 0.0, 0.95)
          * mix(1.0, 0.12 + 0.48 * broken, uNight));
    }
    // 夜里参考线是街道，灯在上面走
    if (uCity > 0.001) {
      vec2 lane = clamp((0.0035 + w * 0.7 - near) / (w * 1.6), 0.0, 1.0)
        * min(vec2(1.0), 0.008 / max(w, 0.008));
      float far = exp(-dist * 0.05);
      float carx = pow(vnoise(vec2(floor(g.x + 0.5) * 13.0,
        p.z * 5.0 + uTime * (mod(floor(g.x + 0.5), 2.0) * 2.0 - 1.0) * 5.0)),
        5.0),
        cary = pow(vnoise(vec2(floor(g.y + 0.5) * 17.0 + 5.0,
          p.x * 5.0 + uTime * 5.0 * (mod(floor(g.y + 0.5), 2.0) * 2.0 - 1.0))),
          5.0);
      c += uStreet * uCity * uNight * far
        * (lane.x * (0.03 + 1.6 * carx) + lane.y * (0.03 + 1.6 * cary));
    }
    if (uWave > 0.0) {
      // 水上的灯：一格一盏，从句号那儿一圈圈亮起来，刚亮的一圈是 AI 的绿
      vec2 k = p.xz * 3.2, i = floor(k);
      float h = hash(i + 3.0), h2 = hash(i + 41.0), away = length(p.xz - uWaveAt.xy),
        front = uWave - away, on = smoothstep(0.0, 0.5, front - h * 0.8);
      vec2 bulb = i + 0.5 + 0.34 * sin(vec2(h, h2) * 6.283);
      float glow = 0.045 + 0.5 * dist / uLens.x * 3.2,
        shine = smoothstep(1.0, 0.2, length((k - bulb) * vec2(1.0, (dist / uLens.x) / px)) / glow);
      vec3 lamp = mix(vec3(1.0, 0.58, 0.24), vec3(1.0, 0.84, 0.60), h2);
      vec3 spark = lamp * shine * step(0.45, h) * (0.35 + 2.4 * h2 * h2) * on
        * smoothstep(80.0, 10.0, dist);
      vec3 fresh = vec3(0.56, 0.95, 0.26);
      float again = exp(-abs(uWaveAt.z - length(p.xz - uLamp.xz)) * 1.6) * step(0.0, uWaveAt.z);
      sparks = mix(spark, fresh * spark.r * 1.6, exp(-max(front, 0.0) * 0.35)) * (1.0 + 3.0 * again)
        + (fresh * exp(-abs(front) * 2.6) * 0.34 * exp(-away * 0.16)
          + lamp * again * 0.16 * exp(-length(p.xz - uLamp.xz) * 0.10))
          * smoothstep(0.0, 1.0, uWave);
    }
    c += sparks;
    // 句号回来，照亮它脚下的一圈
    float r = length(p - uLamp.xyz);
    c += vec3(1.0, 0.86, 0.62) * uLamp.w * (0.050 / (r * r + 0.06)) * 0.5;
    c = mix(c, plain, uFlat);
    return c;
  }
`;
