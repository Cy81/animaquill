// 着色器：楼长多高、窗亮不亮、光墙扫到哪、雾有多厚，全在显卡上按格子和时刻算。
import { GULP, RISE, SLAM, WALL, WORD_Z } from "./camera.js";
import { LANES } from "./city.js";
import { WORD } from "./letters.js";

/** 数写进着色器里：一定带小数点。 */
const f = (v) => Number(v).toFixed(5);

/** 每个着色器都用得到的：这一刻的数、颜色、雾、光圈。 */
const COMMON = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uWall, uWallOn; // 播放头那面光墙：在哪、多亮
  uniform float uFront; // 开场的光冲到离镜头多远
  uniform float uEnd, uHaze; // 街道尽头的光、雾里的光
  uniform float uTop, uAloft, uSky; // 0 在街上，1 在天上：路面、全城的灯、楼身的灯各换各的
  uniform float uGlare, uRiver; // 起飞那一下全城的亮、大街变成的光河
  uniform float uSlam, uDim; // 字砸出来没有、砸之前暗下去多少
  uniform vec3 uCam; // 镜头在哪
  uniform vec3 uRing[2], uWave[2]; // 正在往外推的两圈：震中 z、半径、多强
  const vec3 RED = vec3(1.55, 0.165, 0.045);
  const vec3 GREEN = vec3(0.62, 1.08, 0.235);
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float hit(float t, float down) { return t < 0.0 ? 0.0 : (1.0 - exp(-60.0 * t)) * exp(-down * t); }
  // 字、播放头被挪开时：gl_Position 乘 Move 挪过去，乘 From 找回没挪时的那个点，光照着那个点算。
  // 从来没挪过就没有 MOVED，这些都不编进去，画法和速度都不变。
#ifdef MOVED
  uniform bool uWordMoved, uPlayheadMoved;
  uniform mat4 uWordMove, uWordFrom, uPlayheadMove, uPlayheadFrom;
  vec3 cameFrom(mat4 from, vec3 p) { vec4 q = from * vec4(p, 1.0); return q.xyz / q.w; }
  // 属于字的楼，长起来以后整个挪走；趴着的时候还是城里的楼
  bool carried(float part) { return uWordMoved && part > 0.5 && uTime >= ${f(RISE)}; }
  // 跟着字走的光用这个点算。part 是楼属于谁：属于字的楼，本来就在字的位置上
  vec2 byWord(vec3 p, float part) { return uWordMoved && !carried(part) ? cameFrom(uWordFrom, p).xz : p.xz; }
  // 鼓是从字的中心推出去的；字砸出来以前那一圈是起飞的，不跟着字
  vec2 byDrum(vec3 p, float part) { return uSlam > 0.0 ? byWord(p, part) : p.xz; }
#else
  #define byWord(p, part) (p).xz
  #define byDrum(p, part) (p).xz
#endif
  // 贴着镜头掠过去的收暗：眼睛留在街道深处，也不会一亮一暗地闪
  float calmNear(vec3 p) { return mix(mix(0.18, 1.0, smoothstep(3.0, 20.0, length(p - uCam))), 1.0, smoothstep(0.4, 1.0, uTop)); }
  // 光墙扫过这里以后多久了
  float passed(float z) { return uTime - ${f(WALL.at)} - max(z - (${f(WALL.from)}), 0.0) / ${f(WALL.speed)}; }
  // 光墙一点亮，它还没扫到的城先暗下去；扫到的瞬间最亮，然后一直亮着：明暗的分界跟着墙推过来
  float swept(float z) { float s = passed(z); return s < 0.0 ? mix(0.85, 0.30, smoothstep(0.775, 0.9, uTime)) : 1.25 + 0.95 * exp(-s * 7.0); }
  // 吸气的那一圈：到这里多久了（负的是还没到）
  float gulped(vec2 p) { return uTime - ${f(GULP.from)} - ${f(GULP.long)} * pow(1.0 - min(length(vec2(p.x, p.y - (${f(WORD_Z)}))) / ${f(GULP.reach)}, 1.0), ${f(GULP.bend)}); }
  float calmAt(vec2 p) { return smoothstep(-0.022, 0.012, gulped(p)); }
  float front(vec2 p) { float q = gulped(p) / 0.0052; return exp(-q * q) * smoothstep(1.69, 1.72, uTime) * (1.0 - uSlam); }

  // 天和雾是同一个东西：往这个方向看到底是什么颜色。街道尽头有光。
  vec3 air(vec3 d) {
    float off = 1.0 + d.z; // 0 是正对着街道尽头
    vec3 c = vec3(0.0032, 0.0036, 0.0045);
    if (uHaze > 0.21) c += vec3(0.030, 0.042, 0.040) * (0.55 * exp(-abs(d.y) * 9.0) + 1.2 * exp(-abs(d.y) * 40.0)) * uHaze;
    if (uEnd > 0.001) c += uEnd * (vec3(0.032, 0.044, 0.038) * exp(-24.0 * off) + vec3(0.24, 0.33, 0.23) * exp(-240.0 * off));
    return c;
  }
  // 雾贴着地：沿视线积一遍
  float mist(vec3 from, vec3 to) {
    float dist = length(to - from), dy = to.y - from.y, s = 15.0;
    float a = exp(-max(from.y, 0.0) / s), b = exp(-max(to.y, 0.0) / s);
    float mean = abs(dy) < 0.01 ? a : (a - b) * s / dy;
    return 1.0 - exp(-0.0115 * mean * dist);
  }
  // 光墙照亮的雾：沿视线积一遍离墙的远近
  float side(float z) { float q = z - uWall; return sign(q) * (1.0 - exp(-abs(q) / 11.0)) * 11.0; }
  vec3 wallAir(vec3 from, vec3 to) {
    if (uWallOn < 0.001) return vec3(0.0);
#ifdef MOVED
    if (uPlayheadMoved) to = cameFrom(uPlayheadFrom, to);
#endif
    float dist = length(to - from), dz = (to.z - from.z) / dist;
    float sum = abs(dz) < 0.002 ? exp(-abs(from.z - uWall) / 11.0) * dist : (side(to.z) - side(from.z)) / dz;
    // 远的时候只红街道正中那一线，两边的天留黑；到跟前才铺满
    vec2 lean = (to.xy - from.xy) / max(from.z - to.z, 0.01); float k = to.z < from.z ? smoothstep(3.0, 45.0, from.z - uWall) : 0.0;
    return RED * sum * 0.0052 * uWallOn * (0.3 + 0.7 * smoothstep(3.0, 40.0, uCam.z - uWall)) * mix(1.0, 0.03 + 0.97 * exp(-abs(lean.x) * 9.0) * exp(-max(lean.y, 0.0) * 0.5), k);
  }
  vec3 through(vec3 c, vec3 p) {
    vec3 d = p - uCam; float dist = length(d);
    // 开场：光从尽头冲过来，冲到哪，哪里才亮
    if (uFront > 0.5) c *= smoothstep(uFront - 6.0, uFront + 26.0, dist) * (1.0 + 2.2 * exp(-abs(dist - uFront - 14.0) / 14.0));
    return mix(c, air(d / dist), mist(uCam, p)) + wallAir(uCam, p);
  }
  // 每一拍从震中往外推的一圈
  float circles(vec3 c[2], vec2 p, float wide) {
    float s = 0.0;
    for (int i = 0; i < 2; i++) if (c[i].z > 0.01) { float q = (length(vec2(p.x, p.y - c[i].x)) - c[i].y) / wide; if (abs(q) < 2.6) s += c[i].z * exp(-q * q); }
    return s;
  }
  float ring(vec2 p, float wide) { return circles(uRing, p, wide); }
  // 俯看时，起飞和每一下鼓推出去的一圈。p 用 byDrum 的点
  float wave(vec2 p, float wide) { return circles(uWave, p, wide); }
  // 俯看时的发光大道：竖的 ${LANES.x.length} 条，横的 ${LANES.z.length} 条。tight 越小光散得越开。
  float lanes(vec2 p, float tight) {
    float word = smoothstep(${f(WORD.h / 2 + 3)}, ${f(WORD.h / 2 + 18)}, abs(p.y - (${f(WORD_Z)}))), s = 0.0;
    ${LANES.x.map((x) => `s = max(s, exp(-abs(p.x - (${f(x)})) * tight)${x === 0 ? " * word" : ""});`).join("\n    ")}
    ${LANES.z.map((z) => `s = max(s, exp(-abs(p.y - (${f(WORD_Z + z)})) * tight));`).join("\n    ")}
    return s;
  }
  // 字的光漏到城里：把糊开的字当成一盏大灯
  vec3 spill(sampler2D map, vec2 p) {
    vec2 uv = vec2(p.x / ${f(WORD.w * 1.5)} + 0.5, 0.5 - (p.y - (${f(WORD_Z)})) / ${f(WORD.h * 1.5)});
    return abs(uv.x - 0.5) < 0.5 && abs(uv.y - 0.5) < 0.5 ? GREEN * texture(map, uv).rgb : vec3(0.0);
  }
  // 字跟着鼓点跳：从中心往外晚一点点
  uniform vec2 uPulse; // 最近两下鼓过了多久
  float pulse(vec2 p, float down) { float late = length(vec2(p.x, p.y - (${f(WORD_Z)}))) * 0.0009; return hit(uPulse.x - late, down) + hit(uPulse.y - late, down); }
`;

/** 楼长多高、站在哪。 */
export const cityVertex = /* glsl */ `
  ${COMMON}
  in vec4 a, b, c;
  uniform float uFlip;
  out vec3 vWorld;
  out vec3 vFace; // 楼面上横着走多远、离楼顶多远、离地多高
  flat out vec3 vN;
  flat out vec4 vB, vC;
  flat out vec2 vSize;
  float spring(float t, float freq, float damp) {
    if (t <= 0.0) return 0.0;
    float w = 6.2831853 * freq, d = w * sqrt(1.0 - damp * damp);
    return 1.0 - exp(-damp * w * t) * (cos(d * t) + damp * w / d * sin(d * t));
  }
  void main() {
    vec2 at = a.xy;
    vec3 roof = vec3(at.x, b.y, at.y);
    // 街上：先矮着，到了自己那一拍轰然升起，冲过头再落定；冲击波经过时跟着起伏
    float street = b.x * (0.03 + 0.97 * spring(uTime - c.x, c.x > 0.1 ? 4.6 : 3.3, 0.36)) + step(0.01, b.x) * step(c.x, uTime) * (5.0 * ring(at, 6.0) + 9.0 * uAloft * wave(byDrum(roof, b.z), 9.0));
    // 吸气：那一圈光收过来以前，楼先蹲下去
    float turn = smoothstep(-0.075, 0.0, gulped(byWord(roof, b.z))); turn *= turn;
    float top = b.y + 5.0 * wave(byDrum(roof, b.z), 7.0);
    if (b.z > 0.5) { // 字：先趴着，和旁边的楼一样高；1.875 从中间往外一齐炸起来，以后每一下鼓再顶一下
      float late = 0.00035 * length(at - vec2(0.0, ${f(WORD_Z)})), born = spring(uTime - ${f(SLAM)} + 0.022 - late, 4.4, b.z > 1.5 ? 0.9 : 0.36);
      top = mix(1.2 + 3.0 * b.w * b.w, b.y, born) + (b.z > 1.5 ? 0.0 : (7.0 + 1.0 * b.w) * (hit(uTime - 2.25 - late, 8.0) + hit(uTime - 2.625 - late, 8.0)));
    }
    float h = max(mix(street, top, turn), 0.6 * top * clamp(turn, 0.0, 1.0)); // 往下落的不会冲进地里
    vec3 p = vec3(at.x + position.x * (a.z - (b.z > 0.5 ? 0.05 : 0.13)), position.y * h, at.y + position.z * (a.w - (b.z > 0.5 ? 0.07 : 0.15)));
    vN = normal; vB = b; vC = c; vSize = a.zw;
    float along = abs(normal.x) > 0.5 ? -sign(normal.x) * position.z * a.w : position.x * a.z;
    vFace = abs(normal.y) > 0.5 ? vec3(position.x * a.z, position.z * a.w, h) : vec3(along, h - p.y, p.y);
    vWorld = p;
    if (h < 0.02) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
    p.y *= uFlip;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
#ifdef MOVED
    if (carried(b.z)) {
      gl_Position = uWordMove * gl_Position;
      gl_Position.z = 0.5 * (gl_Position.z - gl_Position.w); // 挪到哪都在别的楼前面
    }
#endif
  }
`;

/** 楼的颜色：窗、名字条、波形、楼顶，拼成字以后发光。 */
export const cityFragment = /* glsl */ `
  ${COMMON}
  uniform float uFlip, uDive, uSink; // uSink：往下扎时，字也跟着暗下去
  uniform sampler2D uNames, uWord;
  uniform float uNameWide[32]; // 每个名字多宽，放不下就不写
  in vec3 vWorld, vFace;
  flat in vec3 vN;
  flat in vec4 vB, vC;
  flat in vec2 vSize;
  out vec4 outColor;
  // 片段的颜色：荧光绿、白、少量冷紫和粉
  vec3 paint(float k) { return k < 0.5 ? GREEN : k < 1.5 ? vec3(0.66, 0.72, 0.76) : k < 2.5 ? vec3(0.42, 0.34, 1.15) : vec3(1.15, 0.36, 0.62); }
  // 一条带子，边按像素大小糊开，远了不闪
  float band(float v, float from, float to, float px) { return clamp((v - from) / px + 0.5, 0.0, 1.0) * clamp((to - v) / px + 0.5, 0.0, 1.0); }

  void main() {
    float seed = vB.w;
    vec2 around = byWord(vWorld, vB.z), waved = byDrum(vWorld, vB.z);
    float power = swept(vWorld.z), calm = calmAt(around), edge = front(around);
    float age = uTime - vC.x; if (age > 0.0) power *= 1.0 + 1.5 * exp(-age * 7.0) * step(0.1, vC.x); // 刚升起来的楼更亮
    bool lettered = vB.z > 0.5 && vB.z < 1.5;
    float beat = lettered ? pulse(around, 7.0) : 0.0, slam = max(uTime - ${f(SLAM)}, 0.0);
    vec3 lamp = uSlam > 0.0 && !lettered ? spill(uWord, around) * uSlam * (1.0 + 0.8 * (hit(uPulse.x, 7.0) + hit(uPulse.y, 7.0))) : vec3(0.0);
    float lit = vC.w; vec3 own = paint(mod(vC.z, 10.0)); // 从天上看是哪一段片段：颜色和亮不亮；离大街越近灯越多
    float pool = (0.30 + 0.95 * exp(-abs(vWorld.x) / 34.0)) * exp(-max(length(vWorld - uCam) - 150.0, 0.0) * 0.007);
    vec3 tint = lettered && calm > 0.5 ? paint(floor(vC.z / 10.0)) : own;
    vec3 c;
    if (vN.y > 0.5) {
      // 楼顶
      vec2 half_ = vSize * 0.5 - 0.07, q = half_ - abs(vFace.xy);
      float rim = min(q.x, q.y), px = max(fwidth(vFace.x), fwidth(vFace.y)) + 1e-4;
      float line = 1.0 - smoothstep(0.05, 0.05 + px + 0.03, rim);
      float mark = band(vFace.x + vSize.x * 0.5, 0.1, 0.24, px), fine = clamp(1.0 - px * 3.0, 0.15, 1.0);
      c = vec3(0.0065, 0.0075, 0.0088) * (0.5 + fract(seed * 3.7)) + mix(tint, vec3(0.7, 0.8, 0.8), 0.6 * calm) * (0.014 * line * fine + 0.07 * mark * step(0.72, fract(seed * 13.1)) * fine * (1.0 - 0.7 * calm));
      if (uAloft * (1.0 - calm) > 0.001) {
        float each = 0.45 + 0.75 * fract(seed * 29.3);
        c += own * uAloft * (1.0 - calm) * uGlare * pool * (lit * each * (0.75 + 0.5 * (vFace.y / vSize.y + 0.5)) + (0.03 + 0.35 * lit) * line * fine * fine);
        c += own * uAloft * (1.0 - calm) * uGlare * pool * 1.3 * step(0.965, fract(seed * 61.7)); // 零星几栋楼顶亮着灯
      }
      if (lettered) {
        // 字的楼顶就是一段段片段：名字条、一道细边、里面淡淡的波形
        float tone = 0.34 + 0.20 * fract(seed * 7.31) + 0.10 * (vFace.y / vSize.y + 0.5);
        float label = band(vFace.y + vSize.y * 0.5, 0.28, 0.46, px), g = (vFace.y + vSize.y * 0.5) / 0.42;
        float amp = half_.x * (0.25 + 0.7 * hash(vec2(floor(g), seed * 97.0))), form = band(abs(vFace.x), -1.0, amp, px) * band(fract(g), 0.2, 0.75, px / 0.42) * step(0.45, fract(seed * 5.3)) * step(1.2, vSize.x);
        vec3 on = tint * (tone * (1.0 - 0.16 * form) + 0.30 * line - 0.16 * label) * (1.0 + 0.45 * beat + 0.7 * exp(-slam * 20.0)) * uSink;
        c = mix(c * uDim + (GREEN + 0.25) * wave(waved, 4.5) * (0.05 + 0.5 * line), on, uSlam);
      } else {
        float away = max(max(abs(around.x) - ${f(WORD.w / 2)}, abs(around.y - (${f(WORD_Z)})) - ${f(WORD.h / 2)}), 0.0);
        c *= mix(1.0, 0.22 + 0.78 * exp(-away / 30.0), calm) * uDim;
        c += lamp * (0.05 + 0.30 * line * fine) + GREEN * lanes(vWorld.xz, 0.55) * 0.018 * uTop * uDim;
        c += (GREEN + 0.25) * wave(waved, 4.5) * (0.05 + 0.5 * line);
        if (vB.z > 1.5) { // 最后扎进去的那栋：黑玻璃的楼顶，一圈细边，一道斜斜的反光；扎到跟前全收成黑
          float sheen = smoothstep(-2.4, 2.4, vFace.x + vFace.y * 0.8);
          c = mix(c, vec3(0.004, 0.0045, 0.005) + vec3(0.010, 0.013, 0.012) * sheen * sheen + GREEN * 0.42 * (1.0 - smoothstep(0.03, 0.03 + px, rim)), uSlam) * (1.0 - uDive);
        }
      }
      c += (GREEN + 0.45) * edge * (0.25 + 0.9 * line);
    } else {
      // 楼面：一栋楼是一摞片段，每一段顶上有自己的名字条
      float wide = abs(vN.x) > 0.5 ? vSize.y : vSize.x, u = vFace.x + wide * 0.5, down = vFace.y, up = vFace.z;
      float pu = fwidth(u) + 1e-4, pv = fwidth(down) + 1e-4;
      down = clamp(down, 0.0, 200.0); up = clamp(up, 0.0, 200.0); // 侧着看的墙只剩一条线，插值会冲到墙外面去，不夹住就算出无穷大，留下黑点
      power = min(power, 2.2); float light = abs(vN.x) > 0.5 ? 1.0 : 0.6, town = mix(mix(1.0, uGlare, uAloft) * mix(1.0, (0.22 + 1.6 * lit) * pool, uSky), lettered ? 0.0 : 0.20, calm) * mix(1.0, uDim, calm);
      float tall = 4.2 + 5.0 * fract(seed * 5.31), id = floor(down / tall), k = down - id * tall, r = hash(vec2(id + 1.0, seed * 613.0));
      if (id > 0.5 && !lettered) tint = fract(r * 57.1) < uSky * (1.0 - calm) ? own : paint(r < 0.38 ? 0.0 : r < 0.78 ? 1.0 : r < 0.92 ? 2.0 : 3.0);
      float kind = id > 0.5 ? fract(r * 17.3) * 3.4 : vC.y;
      c = vec3(0.0085, 0.0098, 0.0118) * light;
      c *= 0.8 + 0.9 * exp(-k * 0.5) + 0.5 * band(fract(k / 0.31), 0.0, 0.1, pv / 0.31); // 楼板
      vec3 shine = vec3(0.0);
      float body = band(k, 1.25, tall - 0.12, pv);
      if (kind < 1.0 || kind > 2.0) {
        // 窗：一层一层，一格一格，少数几格很亮
        float n = max(floor(wide / 0.25), 1.0); vec2 size = vec2(wide / n, 0.31), g = vec2(u, k) / size, cell = floor(g), q = fract(g);
        float h = hash(cell + vec2(id * 31.0, seed * 917.0)), on = step(0.52, h), hot = fract(h * 41.0);
        float room = step(0.30, hash(vec2(cell.y + id * 40.0, seed * 531.0)));
        float pane = band(q.x, 0.2, 0.8, pu / size.x) * band(q.y, 0.26, 0.76, pv / size.y);
        float blur = clamp(max(pu / size.x, pv / size.y) * 1.3 - 0.45, 0.0, 1.0);
        float glow = mix(on * room * pane * (0.10 + 0.5 * hot + 2.6 * pow(hot, 14.0)), 0.085, blur);
        shine += mix(vec3(0.84, 0.90, 0.94), tint, 0.35 + 0.35 * r) * glow * body;
      } else if (kind < 1.5) {
        // 声音片段：波形
        float n = max(floor(wide / 0.19), 1.0), g = u / wide * n, bar = floor(g), mid = 1.25 + (tall - 1.4) * 0.5;
        float amp = (0.08 + 0.92 * pow(hash(vec2(bar + id * 90.0, seed * 311.0)), 1.7)) * (tall - 1.7) * 0.5 * (0.72 + 0.28 * sin(uTime * 19.0 + bar * 1.7 + seed * 40.0));
        float w = pu * n / wide;
        shine += tint * mix(band(fract(g), 0.22, 0.78, w), 0.56, clamp(w * 1.3 - 0.45, 0.0, 1.0)) * band(abs(k - mid), -1.0, amp, pv) * 0.62;
      } else {
        // 画面片段：一格格缩略图，里面是一道道渐变
        float n = max(floor(wide / 2.2), 1.0), g = u / wide * n, cell = floor(g), q = fract(g), h = hash(vec2(cell + id * 7.0, seed * 77.0));
        float slope = fract(q * 0.6 + (k / tall) * (h > 0.5 ? 0.9 : -0.9) + h);
        float disc = length(vec2((q - 0.3 - 0.4 * h) * wide / n, k - 1.2 - (tall - 1.3) * (0.3 + 0.4 * fract(h * 9.0))));
        shine += mix(tint, vec3(0.85, 0.92, 0.95), h * 0.5) * band(q, 0.03, 0.97, pu * n / wide) * body * (0.02 + 0.15 * slope * slope * slope + 0.55 * band(disc, -1.0, 0.25 + 0.4 * h, pu) * step(0.4, h));
      }
      // 名字条：一条实色，上面一行字
      float quiet = 1.0 - 0.94 * calm, bar = band(k, 0.12, 0.92, pv) * band(u, 0.06, wide - 0.06, pu) * quiet;
      float pick = floor(r * 31.99), span = 0.62 * 8.0; // 名字：图上 2 列 16 行，每格宽是高的 8 倍
      vec2 at = vec2((u - 0.24) / span, (k - 0.21) / 0.62);
      float letters = 0.0;
      if (bar > 0.0 && calm < 0.9 && at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0 && uNameWide[int(pick)] * 0.62 < wide - 0.42)
        letters = textureGrad(uNames, vec2((mod(pick, 2.0) + at.x) * 0.5, 1.0 - (floor(pick / 2.0) + at.y) / 16.0), vec2(pu / span * 0.35, 0.0), vec2(0.0, pv / 0.62 / 16.0 * 0.7)).r;
      shine += tint * bar * (0.34 + 0.62 * fract(r * 7.7)) * (1.0 + 0.35 * (1.0 - k)) * (1.0 - 0.96 * letters);
      shine += tint * band(k, 0.12, 0.17, pv) * 0.8 * quiet;
      shine += tint * (1.0 - smoothstep(0.05, 0.05 + pv, down)) * 1.3 * quiet;
      if (calm > 0.0) { // 离字越远，灯越少
        float away = max(max(abs(around.x) - ${f(WORD.w / 2)}, abs(around.y - (${f(WORD_Z)})) - ${f(WORD.h / 2)}), 0.0);
        shine = mix(shine, vec3(dot(shine, vec3(0.3, 0.5, 0.2))) * vec3(0.9, 1.0, 0.92), 0.7 * calm) * mix(1.0, 0.25 + 0.75 * exp(-away / 30.0), calm);
      }
      c += shine * calmNear(vWorld) * power * town * mix(0.75, 1.0, light);
      // 街上的光往楼脚上爬
      c += vec3(0.026, 0.040, 0.026) * exp(-up * 0.5) * light * town;
      c += (GREEN + 0.35) * ring(vWorld.xz, 3.4) * (0.10 + 0.9 * exp(-up * 0.22)) * light * 0.75 * (1.0 - uTop) * smoothstep(8.0, 30.0, length(vWorld - uCam));
      c += lamp * 0.16 * exp(-down * 0.12) + GREEN * lanes(vWorld.xz, 0.8) * 0.08 * exp(-up * 0.35) * uTop * uDim + (GREEN + 0.45) * edge * 0.3 * exp(-down * 0.4);
      // 俯看：字的楼身从楼顶往下暗，看得出有多高
      if (lettered) c += tint * (0.125 * exp(-down * 0.15) + 0.010) * (0.45 + 0.75 * band(fract(down / 0.9), 0.25, 0.8, pv / 0.9)) * uSlam * uSink * (1.0 + 0.8 * beat + 0.9 * exp(-slam * 14.0)) * (abs(vN.x) > 0.5 ? 0.6 : 1.0);
      if (vB.z > 1.5) c *= 1.0 - uDive;
      c *= smoothstep(-0.3, 1.2, up);
      // 光墙：贴着它的一条最亮，附近都被染红
      float q = abs(vWorld.z - uWall);
      c += RED * uWallOn * (exp(-q / 0.14) * 4.0 + exp(-q / 5.0) * 0.16 * light);
    }
    c = through(c, vWorld);
    if (uFlip < 0.0) c *= exp(-vFace.z * 0.07) * 0.8;
    outColor = vec4(clamp(c, 0.0, 40.0), 1.0);
  }
`;

/** 平铺的一张：地。 */
export const groundVertex = /* glsl */ `
  out vec3 vWorld;
  void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }
`;
/** 地：湿的黑路面，压着倒影；上面是时间尺的刻度和一条条跑动的光。 */
export const groundFragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uWord, uMirror, uSoft, uCodes;
  uniform vec2 uPixel;
  in vec3 vWorld;
  out vec4 outColor;
  float band(float v, float from, float to, float px) { return clamp((v - from) / px + 0.5, 0.0, 1.0) * clamp((to - v) / px + 0.5, 0.0, 1.0); }
  void main() {
    vec2 p = vWorld.xz, around = byWord(vWorld, 0.0), waved = byDrum(vWorld, 0.0); float ax = abs(p.x), px = fwidth(p.x) + 1e-4, pz = fwidth(p.y) + 1e-4;
    float road = step(ax, 3.02) * (1.0 - uTop);
    vec3 c = vec3(0.0022, 0.0025, 0.003);
    // 刻度尺：每一格一短划，五格一长划
    float s = p.y / 1.5, near = clamp(0.9 - pz / 1.5, 0.0, 1.0), big = step(abs(fract(s / 5.0 + 0.5) - 0.5) * 5.0, 0.5);
    float tick = band(abs(fract(s + 0.5) - 0.5) * 1.5, -1.0, 0.045, pz) * band(ax, big > 0.5 ? 1.75 : 2.45, 2.86, px);
    c += vec3(0.7, 0.8, 0.8) * tick * near * 0.9 * road;
    // 每五格写一个时间码
    float code = floor(-p.y / 7.5 + 0.5); vec2 spot = vec2(p.x / 1.8 + 0.5, (p.y + code * 7.5) / 1.2 + 0.5);
    if (road > 0.0 && spot.x > 0.0 && spot.x < 1.0 && spot.y > 0.0 && spot.y < 1.0)
      c += RED * 0.9 * smoothstep(0.25, 0.75, textureGrad(uCodes, vec2(spot.x, 1.0 - (mod(code, 32.0) + spot.y) / 32.0), vec2(px / 1.8 * 0.6, 0.0), vec2(0.0, pz / 1.2 / 32.0 * 0.6)).r) * road * smoothstep(7.0, 14.0, length(vWorld - uCam));
    c += GREEN * band(ax, 2.88, 2.95, px) * 0.8 * road;
    // 光带：迎面冲过来的车流一样的光
    for (int i = 0; i < 4; i++) {
      float k = float(i), x = i < 2 ? -2.25 + 0.55 * k : 1.7 + 0.55 * (k - 2.0), go = p.y - uTime * (46.0 + 17.0 * k) * (i == 1 ? -1.0 : 1.0);
      float cell = 26.0 + 5.0 * k, id = floor(go / cell), r = hash(vec2(id, k * 7.0 + 3.0)), at = fract(go / cell) * cell, len = 5.0 + 13.0 * r;
      float run = smoothstep(0.0, len, at) * step(at, len) * step(0.2, r);
      float w = abs(p.x - x), core = band(w, -1.0, 0.035, px), halo = exp(-w * 7.0) * 0.16;
      vec3 tint = i == 2 ? vec3(0.9, 0.95, 1.0) : i == 0 && r > 0.7 ? vec3(0.5, 0.4, 1.2) : GREEN;
      c += tint * run * (core * 3.2 + halo * 1.5) * road;
    }
    // 俯看时大道上的车流：一来一回，一串一串
    if (uTop > 0.0) {
      vec3 cars = vec3(0.0);
      ${[
        ...LANES.x.map((x) => ["p.x", x, "p.y", x === 0 ? 1 : 0]),
        ...LANES.z.map((z) => ["p.y", WORD_Z + z, "p.x", 0]),
      ]
        .map(
          (
            [across, at, along, main],
            i,
          ) => `{ float w = ${across} - (${f(at)}), way = w > 0.0 ? 1.0 : -1.0, go = ${along} + way * uTime * ${f(38 + 7 * i)}, id = floor(go / 6.0), lit = step(0.35, hash(vec2(id, way + ${f(i * 7)}))) * smoothstep(0.0, 1.0, fract(go / 6.0));
        if (abs(w) < 5.0) cars += (w > 0.0 ? vec3(1.0, 1.05, 0.95) : GREEN) * (lit * 1.5 * exp(-pow((abs(w) - 0.6) / 0.28, 2.0)) + 0.10 * exp(-abs(w) * 0.9))${main ? ` * smoothstep(${f(WORD.h / 2 + 3)}, ${f(WORD.h / 2 + 18)}, abs(p.y - (${f(WORD_Z)})))` : ""}; }`,
        )
        .join("\n      ")}
      float away = max(max(abs(around.x) - ${f(WORD.w / 2)}, abs(around.y - (${f(WORD_Z)})) - ${f(WORD.h / 2)}), 0.0);
      c += cars * 0.55 * uTop * uDim * (1.0 - 0.9 * calmAt(around) * (1.0 - uSlam)) * (0.25 + 0.75 * exp(-away / 45.0));
    }
    // 起飞以后回头看，大街是一条通到天边的光河
    if (uRiver > 0.0) {
      float w = ax / (1.0 + uTop * (0.6 + 0.004 * length(vWorld - uCam)));
      c += (GREEN * 0.45 * exp(-w * 0.9) + vec3(1.9, 2.1, 1.7) * exp(-w * 3.0) * (0.6 + 0.4 * sin(p.y * 0.9 + uTime * 60.0))) * uRiver * (1.0 - calmAt(around)) * mix(exp(-max(p.y - uCam.z + 14.0, 0.0) * 0.12), 1.0, uTop);
    }
    c += (GREEN + 0.5) * (ring(p, 0.5) * 4.0 + ring(p, 2.4) * 0.2) * (1.0 - uTop) * smoothstep(5.0, 16.0, length(vWorld - uCam));
    c += (GREEN + 0.25) * wave(waved, 3.0) * 0.5 + (GREEN + 0.45) * front(around) * 1.2;
    float q = abs(p.y - uWall);
    c += RED * uWallOn * (exp(-q / 0.22) * 5.0 + exp(-q / 5.0) * 0.10);
    // 城外一直到天边：密密麻麻的小灯
    if (uRiver > 0.0 && road < 0.5) {
      vec2 g = p / 4.0, id = floor(g), k = abs(fract(g) - 0.5); float r = hash(id), far = clamp(max(px, pz) / 2.4 - 0.4, 0.0, 1.0);
      c += mix(vec3(0.8, 0.9, 0.85), GREEN, step(0.5, fract(r * 7.0))) * mix(step(0.6, r) * exp(-(k.x + k.y) * 9.0) * 1.3, 0.05, far) * uRiver * (1.0 - calmAt(around));
    }
    if (uSlam > 0.0) c += spill(uWord, around) * 0.10 * uSlam;
    c = through(c, vWorld);
    if (road > 0.0) {
      // 倒影：越贴着看越清楚；积水的地方像镜子，没积水的地方散开
      float slant = 1.0 - abs(normalize(vWorld - uCam).y);
      vec2 w = p * vec2(0.9, 0.35), wi = floor(w), wf = fract(w); wf = wf * wf * (3.0 - 2.0 * wf);
      float wet = mix(mix(hash(wi), hash(wi + vec2(1.0, 0.0)), wf.x), mix(hash(wi + vec2(0.0, 1.0)), hash(wi + 1.0), wf.x), wf.y);
      wet = mix(smoothstep(0.25, 0.75, wet), 0.6, clamp(pz * 0.8, 0.0, 1.0));
      vec2 at = gl_FragCoord.xy * uPixel;
      vec3 seen = mix(texture(uSoft, at).rgb, texture(uMirror, at).rgb, wet * 0.5);
      c += seen * road * mix(0.14, 0.95, slant * slant * slant) * (0.4 + 0.75 * wet);
    }
    outColor = vec4(c, 1.0);
  }
`;

/** 天：往每个方向看到底是什么颜色。 */
export const skyFragment = /* glsl */ `
  ${COMMON}
  uniform mat4 uRay;
  in vec2 vUv;
  out vec4 outColor;
  void main() {
    vec4 far = uRay * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 d = normalize(far.xyz / far.w - uCam);
    // 开场只看得见尽头那一点光
    float open = 1.0 - smoothstep(20.0, 200.0, uFront) * (1.0 - pow(max(-d.z, 0.0), 60.0));
    vec3 core = vec3(3.4, 3.9, 3.0) * uEnd * exp(-14000.0 * (1.0 + d.z));
    outColor = vec4((air(d) + core) * open + wallAir(uCam, uCam + d * 600.0) * exp(min(d.y, 0.0) * 4.5), 1.0);
  }
`;

/** 光墙站在哪。 */
export const wallVertex = /* glsl */ `
  uniform mat4 uPlayheadMove;
  out vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
#ifdef MOVED
    gl_Position = uPlayheadMove * gl_Position;
#endif
  }
`;
/** 光墙本身：顶天立地的一幕光，竖着的细丝往上流。 */
export const wallFragment = /* glsl */ `
  ${COMMON}
  in vec3 vWorld;
  out vec4 outColor;
  float n1(float x) { float i = floor(x), k = fract(x); k = k * k * (3.0 - 2.0 * k); return mix(hash(vec2(i, 3.0)), hash(vec2(i + 1.0, 3.0)), k); }
  void main() {
    float x = vWorld.x, y = vWorld.y;
    float silk = 0.25 + 1.1 * n1(x * 1.7) * n1(x * 6.1 + 4.0) + 0.9 * pow(n1(x * 17.0), 4.0);
    float flow = 0.75 + 0.25 * sin(y * 0.5 - uTime * 24.0 + n1(x * 1.3) * 9.0);
    float dist = length(vWorld - uCam);
    vec3 c = RED * (silk * flow * (0.10 + 0.55 * exp(-y * 0.045)) + 0.06) + vec3(1.6, 0.50, 0.18) * (exp(-y * 0.8) * 0.9 + exp(-y * 0.12) * 0.10);
    c += vec3(1.5, 0.95, 0.6) * (exp(-abs(x) / 0.10) * 3.0 + exp(-abs(x) / 0.9) * 0.22);
    c *= uWallOn * exp(-dist * 0.005) * smoothstep(0.0, 9.0, dist) * (0.04 + 0.96 * exp(-abs(x) / 3.0));
#ifdef MOVED
    if (uPlayheadMoved) c *= smoothstep(3.6, 2.4, abs(x)); // 挪开了没有两边的楼挡着，只留大街那么宽
#endif
    outColor = vec4(c, 1.0);
  }
`;

/** 贴着街道飞过去的光丝：速度感。 */
export const threadVertex = /* glsl */ `
  ${COMMON}
  in vec4 a; // x、y、起点、速度
  in vec2 b; // 长、颜色
  out vec3 vWorld;
  flat out float vTint;
  void main() {
    float far = 150.0, z = mod(a.z + uTime * a.w - uCam.z, far) - far + 12.0;
    vec3 p = vec3(a.x + position.x * 0.035, a.y + position.y * 0.035, uCam.z + z + position.z * b.x);
    vWorld = p; vTint = b.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
/** 光丝的颜色。 */
export const threadFragment = /* glsl */ `
  ${COMMON}
  uniform float uThreads;
  in vec3 vWorld;
  flat in float vTint;
  out vec4 outColor;
  void main() {
    vec3 tint = vTint < 0.5 ? GREEN : vTint < 0.85 ? vec3(0.9, 0.95, 1.0) : vec3(0.45, 0.36, 1.2);
    float dist = length(vWorld - uCam);
    outColor = vec4(tint * 1.5 * uThreads * exp(-dist * 0.018) * smoothstep(uFront - 6.0, uFront + 26.0, dist) * smoothstep(1.0, 5.0, dist), 1.0);
  }
`;

/** 播放头的帽子：屏幕上一直那么大，快到跟前才跟着墙一起冲过头顶。 */
export const capVertex = /* glsl */ `
  uniform mat4 uPlayheadMove;
  uniform vec4 uCap; // 屏幕上的 x、y（裁剪坐标），半宽、半高
  out vec2 vAt;
  void main() {
    vAt = position.xy * 2.0;
    gl_Position = vec4(uCap.xy + vAt * uCap.zw * 1.8, 0.0, 1.0);
#ifdef MOVED
    gl_Position = uPlayheadMove * gl_Position;
#endif
  }
`;
/** 帽子的形状和颜色。 */
export const capFragment = /* glsl */ `
  precision highp float;
  uniform float uWallOn;
  in vec2 vAt;
  out vec4 outColor;
  void main() {
    // 上平下尖的牌子，角是圆的（1.8 是给光晕留的边）
    vec2 p = vAt * 1.8; p.x = abs(p.x);
    float d = max(p.y - 0.82, max(p.x - 0.82, dot(vec2(p.x, -p.y - 0.05), normalize(vec2(1.0, 0.95))) - 0.42));
    d = length(max(vec2(d + 0.18, 0.0), 0.0)) - 0.18;
    float px = fwidth(p.x) + 1e-4, body = clamp(0.5 - d / px, 0.0, 1.0);
    vec3 c = mix(vec3(1.55, 0.165, 0.045), vec3(1.9, 0.62, 0.36), smoothstep(-0.2, 0.9, p.y)) * body + vec3(1.55, 0.165, 0.045) * exp(-max(d, 0.0) * 5.0) * 0.35 * smoothstep(1.8, 1.2, length(p));
    outColor = vec4(c * uWallOn, body * uWallOn);
  }
`;

/** 墙上的轨道：一条条长片段首尾相接，到自己那一拍从远处滑过来接上。 */
export const clipVertex = /* glsl */ `
  ${COMMON}
  in vec4 a, b;
  uniform float uFlip;
  out vec3 vWorld;
  out vec2 vAt; // 从左边量、从上边量
  flat out vec3 vN;
  flat out vec4 vA, vB;
  float spring(float t, float freq, float damp) {
    if (t <= 0.0) return 0.0;
    float w = 6.2831853 * freq, d = w * sqrt(1.0 - damp * damp);
    return 1.0 - exp(-damp * w * t) * (cos(d * t) + damp * w / d * sin(d * t));
  }
  void main() {
    float go = spring(uTime - b.w - 0.03, 3.4, 0.62), open = clamp((uTime - b.w - 0.02) / 0.05, 0.0, 1.0) * (1.0 - smoothstep(0.25, 0.75, uTop));
    float jump = 0.35 * ring(vec2(a.x * 3.0, a.z), 4.0);
    vec3 p = vec3(a.x * 2.93 + position.x * 0.2, a.y + jump + (position.y - 0.5) * b.x * open, a.z - 16.0 * (1.0 - go) + position.z * a.w);
    vWorld = p; vN = normal; vA = a; vB = b;
    vAt = vec2((0.5 - position.z * sign(normal.x + 0.001)) * a.w, (1.0 - position.y) * b.x);
    if (open <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
    p.y *= uFlip;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
/** 长片段的样子：名字条、波形或者一格格画面、两头的把手。 */
export const clipFragment = /* glsl */ `
  ${COMMON}
  uniform float uFlip;
  uniform sampler2D uNames;
  uniform float uNameWide[32];
  in vec3 vWorld;
  in vec2 vAt;
  flat in vec3 vN;
  flat in vec4 vA, vB;
  out vec4 outColor;
  vec3 paint(float k) { return k < 0.5 ? GREEN : k < 1.5 ? vec3(0.66, 0.72, 0.76) : k < 2.5 ? vec3(0.42, 0.34, 1.15) : vec3(1.15, 0.36, 0.62); }
  float band(float v, float from, float to, float px) { return clamp((v - from) / px + 0.5, 0.0, 1.0) * clamp((to - v) / px + 0.5, 0.0, 1.0); }
  float box(vec2 p, vec2 half_, float r) { vec2 q = abs(p) - half_ + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec3 tint = paint(vB.y), c;
    float seed = vB.z, span = vA.w, tall = vB.x, age = uTime - vB.w;
    float power = swept(vWorld.z) + 1.2 * exp(-age * 8.0) + 1.6 * ring(vWorld.xz, 3.4);
    power = min(power, 2.0);
    if (abs(vN.x) > 0.5) {
      vec2 px = fwidth(vAt) + 1e-4;
      float edge = box(vAt - vec2(span, tall) * 0.5, vec2(span, tall) * 0.5, 0.24), w = max(px.y, 0.02);
      if (edge > 0.0) discard;
      float head = tall * 0.3, inner = tall - head, k = vAt.y - head, u = vAt.x;
      c = tint * 0.075;
      if (fract(seed * 7.7) < 0.55) { // 波形
        float g = u / 0.16, h = hash(vec2(floor(g), seed * 311.0)), swell = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(u * 0.9 + seed * 40.0), 2.0);
        c += tint * 0.55 * mix(band(fract(g), 0.2, 0.75, px.x / 0.16), 0.5, clamp(px.x / 0.16 - 0.4, 0.0, 1.0)) * band(abs(k - inner * 0.5), -1.0, inner * 0.42 * (0.15 + 0.85 * h) * swell, px.y);
      } else { // 一格格画面
        float g = u / (inner * 1.7), q = fract(g), h = hash(vec2(floor(g), seed * 77.0)), slope = fract(q * 0.6 + (k / inner) * (h > 0.5 ? 0.7 : -0.7) + h);
        c += mix(tint, vec3(0.85, 0.92, 0.95), 0.4) * band(q, 0.02, 0.98, px.x / (inner * 1.7)) * (0.03 + 0.30 * slope * slope * slope);
      }
      float strip = band(k, -9.0, 0.0, px.y), pick = floor(seed * 31.99), size = head * 0.86;
      vec2 at = vec2((u - 0.55) / (size * 8.0), (vAt.y - head * 0.07) / size);
      float letters = 0.0;
      if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0 && uNameWide[int(pick)] * size < span - 1.2)
        letters = textureGrad(uNames, vec2((mod(pick, 2.0) + at.x) * 0.5, 1.0 - (floor(pick / 2.0) + at.y) / 16.0), vec2(px.x / size / 16.0 * 0.6, 0.0), vec2(0.0, px.y / size / 16.0 * 0.7)).r;
      c = mix(c, tint * 0.62 * (1.0 - 0.95 * letters), strip);
      c += tint * 0.8 * (1.0 - smoothstep(0.03, 0.03 + w, -edge));
      float grip = min(box(vec2(u - 0.24, vAt.y - tall * 0.58), vec2(0.07, tall * 0.24), 0.07), box(vec2(span - u - 0.24, vAt.y - tall * 0.58), vec2(0.07, tall * 0.24), 0.07));
      c = mix(c, vec3(1.7, 1.75, 1.7), clamp(0.5 - grip / max(px.x, 0.02), 0.0, 1.0));
    } else {
      if (abs(vN.z) > 0.5 && min(vAt.y, tall - vAt.y) < 0.2) discard; // 圆角的地方，侧边也收进去
      c = tint * (vN.y > 0.5 ? 0.5 : 0.2);
    }
    c *= power * calmNear(vWorld);
    float q = abs(vWorld.z - uWall);
    c += RED * uWallOn * (exp(-q / 0.14) * 4.0 + exp(-q / 5.0) * 0.16);
    c = through(c, vWorld);
    if (uFlip < 0.0) c *= exp(-vWorld.y * 0.07) * 0.8;
    outColor = vec4(c, 1.0);
  }
`;
