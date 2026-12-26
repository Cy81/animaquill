// 石碑：四行字的距离图挤出来的厚度，光线直接在距离图里走，所以边、影子、倒影都是干净的。夜里它们是城里的楼。
import { TILE } from "./letters.js";
import { num } from "./glsl-num.js";

/** 要接在 SKY 后面。 */
export const STONE = `
  uniform sampler2D uField; // 四行字的距离图（letters.js），从下往上一行接一行
  uniform vec4 uRow[4]; // 每行石碑：脚在哪（z）、一个字多大、立起来多少（弧度）、多厚
  uniform float uLift[4], uLeft[4]; // 每行石碑的脚离地多高、左边在哪
  uniform vec2 uRoll; // 石碑被人转了多少：余弦、正弦。转过的才有 ROLLED，没转的一步都不多算
  uniform vec2 uCol[16]; // 每行底下的四栋楼：[正中, 半宽]
  uniform vec4 uTap[4]; // 每行的灯从哪里点亮（x、y）、哪一刻
  uniform float uWho[4]; // 是谁点的：1 是 AI，0 是你
  uniform vec3 uBase; // 底下的楼哪一刻亮、从哪里（x）亮起
  uniform float uSweep; // 句号落下，亮光扫了多远
  uniform float uCity, uFill; // 灯有多亮；架子长成楼长了多少
  uniform vec3 uLit, uShade; // 地上亮处、影子里
  uniform vec3 uFace, uRim; // 石碑正面、棱上的光
  uniform float uPale; // 字变成米白了多少
  uniform float uFlat; // 1 还是一张平的纸，0 全立体了
  uniform float uFog; // 雾有多浓
  uniform vec3 uSunPos; // 太阳就在跟前时，它在世界里哪里
  uniform float uNear, uCast, uSoft; // 太阳离得多近；影子有多浓、边多软
  uniform float uSunUp; // 夕阳在水上和棱上的金光
  // 距离图里每一行占多大；字从左边、下边空出多少开始
  const vec2 TILE = vec2(${num(TILE.w)}, ${num(TILE.h)}),
    PADS = vec2(${num(TILE.left)}, ${num(TILE.foot)});
  // 从地上这一点往哪边看是太阳：刚拎起来的时候它就在跟前，影子四散开
  vec3 toSun(vec3 p) {
    return normalize(mix(uSun, normalize(uSunPos - p), uNear));
  }
  // 正着的坐标（x 向右，y 向上）换成转过去的字自己的坐标，和反过来
  vec2 toLetter(vec2 p) {
    return vec2(uRoll.x * p.x - uRoll.y * p.y, uRoll.y * p.x + uRoll.x * p.y);
  }
  vec2 toUpright(vec2 p) {
    return vec2(uRoll.x * p.x + uRoll.y * p.y, uRoll.x * p.y - uRoll.y * p.x);
  }
  // 字底下的架子：白天每个字两根细杆子，夜里长满成了楼。转过的石碑，架子还是竖直的
  float posts(int r, vec2 p) {
    float at = p.x, x = 1e3;
    #ifdef ROLLED
      if (uRoll.x < 0.3) return 1e3;
      at = toUpright(p).x;
    #endif
    for (int i = 0; i < 4; i++) {
      vec2 c = uCol[r * 4 + i];
      #ifdef ROLLED
        c *= uRoll.x;
      #endif
      float w = mix(min(0.010, c.y * 0.5), c.y * 0.5, uFill);
      x = min(x, abs(abs(at - c.x) - (c.y - w)) - w);
    }
    float y = p.y - 0.03;
    return x > 0.0 && y > 0.0 ? length(vec2(x, y)) : max(x, y);
  }
  // 第 r 行的一点离笔画的边多远，外面是正的，连着字底下的架子
  float glyph(int r, vec2 p) {
    vec2 q = p + PADS, k = clamp(q, vec2(0.006), TILE - 0.006);
    float d = texture(uField, vec2(k.x / TILE.x, (k.y / TILE.y + float(r)) * 0.25)).r;
    d += length(q - k);
    #ifdef ROLLED
      if (uRow[r].z > 0.5) d = min(d, posts(r, p));
    #else
      if (uLift[r] > 0.001 && uRow[r].z > 0.5 && p.y < 0.2) d = min(d, posts(r, p));
    #endif
    return d;
  }
  // 离边最快变远的方向
  vec2 slope(int r, vec2 p) {
    const float h = 0.010;
    return normalize(vec2(glyph(r, p + vec2(h, 0)) - glyph(r, p - vec2(h, 0)),
      glyph(r, p + vec2(0, h)) - glyph(r, p - vec2(0, h)))
      + 1e-6);
  }
  // 一行字自己的坐标：x 向右，y 顺着字往上，z 是正面朝外；正面在 z = 0，厚度往后
  void enter(int r, vec3 o, vec3 d, out vec3 lo, out vec3 ld) {
    vec4 w = uRow[r];
    float c = cos(w.z), s = sin(w.z);
    vec3 q = o - vec3(uLeft[r], 0.002 + uLift[r], w.x);
    lo = vec3(q.x, q.y * s - q.z * c, q.y * c + q.z * s) / w.y;
    ld = vec3(d.x, d.y * s - d.z * c, d.y * c + d.z * s) / w.y;
    #ifdef ROLLED
      lo.xy = toLetter(lo.xy);
      ld.xy = toLetter(ld.xy);
    #endif
  }
  // 视线从哪里（a）到哪里（b）穿过这一行的石板，grow 是往外放宽多少
  bool slab(int r, vec3 lo, vec3 ld, float grow, out float a, out float b) {
    vec3 lo0 = vec3(-0.06 - grow, -0.05 - grow - uLift[r] / uRow[r].y, -uRow[r].w),
      hi = vec3(5.0 + grow, 1.10 + grow, 0.0);
    #ifdef ROLLED
      float tall = abs(uLift[r] / uRow[r].y) + 1.0, aside = abs(uRoll.y);
      lo0 -= vec3(aside * tall, aside * 5.0 + tall, 0.0);
      hi.x += aside * tall;
    #endif
    vec3 inv = 1.0 / (ld + vec3(1e-7)), p = (lo0 - lo) * inv, q = (hi - lo) * inv, n = min(p, q),
      x = max(p, q);
    a = max(max(n.x, n.y), max(n.z, 0.0));
    b = min(min(x.x, x.y), x.z);
    return b > a;
  }
  // 视线碰到的石碑：多远、第几行、朝哪、在字自己的坐标里哪里、正面离笔画的边多远
  struct Hit {
    float t;
    int row;
    vec3 n, at;
    float edge;
  };
  // 从 o 往 d 看，最先碰到哪块石碑；没碰到，row 是 -1
  Hit trace(vec3 o, vec3 d) {
    Hit best = Hit(1e5, -1, vec3(0), vec3(0), 0.0);
    for (int r = 0; r < 4; r++) {
      vec3 lo, ld;
      float a, b;
      enter(r, o, d, lo, ld);
      if (!slab(r, lo, ld, 0.0, a, b) || a > best.t) continue;
      float t = a, speed = max(length(ld.xy), 1e-4);
      bool hit = false;
      float k = 1.0;
      for (int i = 0; i < 48; i++) {
        k = glyph(r, lo.xy + ld.xy * t);
        if (k < 0.0015) {
          hit = true;
          break;
        }
        t += max(k * 0.96, 0.002) / speed;
        if (t > b) break;
      }
      if (!hit || t > best.t) continue;
      vec3 p = lo + ld * t, n;
      if (t - a < 1e-5 && abs(p.z) < 0.004) n = vec3(0, 0, 1);
      else if (t - a < 1e-5 && abs(p.z + uRow[r].w) < 0.004) n = vec3(0, 0, -1);
      else n = vec3(slope(r, p.xy), 0);
      #ifdef ROLLED
        n.xy = toUpright(n.xy);
      #endif
      float c = cos(uRow[r].z), s = sin(uRow[r].z);
      best = Hit(t, r, normalize(vec3(n.x, n.y * s + n.z * c, -n.y * c + n.z * s)), p, k);
      best.edge = n.z > 0.5 ? glyph(r, p.xy) : 0.0;
    }
    return best;
  }
  // 往太阳看，被挡住多少：1 全亮。离得越远边越软
  float light(vec3 o, vec3 d) {
    float open = 1.0;
    for (int r = 0; r < 4; r++) {
      vec3 lo, ld;
      float a, b;
      enter(r, o, d, lo, ld);
      if (!slab(r, lo, ld, 0.35, a, b)) continue;
      float t = a, speed = max(length(ld.xy), 1e-4), least = 1.0;
      for (int i = 0; i < 28; i++) {
        float k = glyph(r, lo.xy + ld.xy * t) * uRow[r].y;
        least = min(least, k / (uSoft * t + 0.004));
        if (least < -1.0) break;
        t += max(abs(k) * 0.8 / uRow[r].y, 0.012) / speed;
        if (t > b) break;
      }
      open = min(open, smoothstep(-1.0, 1.0, least));
    }
    return open;
  }
  // 挨着石碑脚的地方暗一点
  float close(vec3 p) {
    float open = 1.0;
    for (int r = 0; r < 4; r++) {
      float s = uRow[r].y, dz = max(max(p.z - uRow[r].x, uRow[r].x - uRow[r].w * s - p.z), 0.0);
      if (dz > 1.6) continue;
      for (int i = 0; i < 3; i++) {
        vec2 q = vec2((p.x - uLeft[r]) / s, 0.08 + 0.24 * float(i) - uLift[r] / s);
        #ifdef ROLLED
          q = toLetter(q);
        #endif
        float away = length(vec2(max(glyph(r, q) * s, 0.0), dz));
        open *= 1.0 - 0.30 * exp(-away * (6.5 - 1.4 * float(i)));
      }
    }
    return mix(1.0, open, smoothstep(0.2, 1.4, uRow[3].z));
  }

  // 夜里的窗。一扇窗亮不亮由离它最近的那一下点击定：从点的地方一圈一圈漫开。
  // at、n 是石碑自己的坐标，px 是一个像素多大；lit 是字的正面：颜色，盖住多少
  vec3 windows(int r, vec3 at, vec3 n, float px, out vec4 lit) {
    vec3 sum = vec3(0);
    lit = vec4(0);
    if (uCity < 0.001) return sum;
    bool base = at.y < 0.005;
    vec2 from = base ? vec2(uBase.y, -uLift[r] / uRow[r].y) : uTap[r].xy;
    float start = base ? uBase.x : uTap[r].z, who = base ? 1.0 : uWho[r];
    float age = uTime - start;
    if (age < 0.0) return sum;
    vec2 p = abs(n.z) > 0.5 || abs(n.x) < 0.5 ? at.xy : vec2(at.z, at.y);
    #ifdef ROLLED
      if (base) p = toUpright(p);
    #endif
    vec2 size = vec2(0.0300, 0.0400), g = p / size, id = floor(g), w = fract(g); // 第几扇窗
    float away = length((id + 0.5) * size - from), h = hash(id + float(r) * 31.7),
      h2 = hash(id * 1.7 + 9.1 + float(r));
    float front = age * 19.0 - away, on = smoothstep(0.0, 0.05, front - h * 0.22);
    float blur = px / size.x;
    vec2 open = vec2(0.29, 0.30);
    vec2 box = smoothstep(open + 0.10 + blur, open - blur * 0.5, abs(w - 0.5));
    float shape = mix(box.x * box.y, 0.36, clamp(blur - 0.4, 0.0, 1.0));
    bool facing = abs(n.z) > 0.5;
    vec2 middle = (id + 0.5) * size;
    #ifdef ROLLED
      if (base) middle = toLetter(middle);
    #endif
    float inside = facing ? smoothstep(-0.008, -0.016, glyph(r, middle)) : 0.25;
    // 句号落回来，亮光从它那里扫过整座城
    float ripple = exp(-abs(uSweep - length(vec2(at.x - uBase.y, at.y + 0.92 * float(3 - r))))
      * 3.2)
      * step(0.001, uSweep);
    if (base) inside *= step(0.74, hash(id * 1.3 + 3.0)) * 0.14; // 底下的楼只亮零星几扇，字才跳得出来
    // 刚亮的那一圈是点它的人的颜色，然后变成屋里的灯
    float flash = exp(-max(age - away / 19.0, 0.0) * 6.5);
    vec3 lamp = mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.80, 0.52), h2);
    lamp = mix(lamp, vec3(0.62, 0.80, 1.0), step(0.93, h2));
    vec3 tint = who > 0.5 ? vec3(0.56, 0.95, 0.26) : vec3(1.0, 1.0, 1.0);
    if (facing && !base) { // 字的正面：整块是点它的人的颜色，窗格只留两成
      float full = smoothstep(0.0, 0.16, front);
      lit = vec4(tint * (1.0 - 0.18 * (1.0 - box.x * box.y) * (1.0 - clamp(blur - 0.4, 0.0, 1.0)))
        * (1.08 + 0.4 * flash + 0.35 * ripple),
        full);
      return sum;
    }
    float bright = (0.25 + 1.5 * h * h) * step(0.20, hash(id + 77.0));
    sum = mix(lamp * bright, tint * 2.6, flash) * 1.35 * on * shape * inside;
    // 光前面还有一圈薄薄的亮
    sum += tint * 0.45 * exp(-abs(front) * 9.0) * exp(-age * 3.0) * smoothstep(0.0, 0.03, age);
    return sum * uCity * (1.0 + 1.9 * ripple);
  }

  // 石碑上看见的一点是什么颜色。real 是直接看见的；水里的倒影少算几样
  vec3 stone(Hit h, vec3 p, vec3 d, float dist, bool real) {
    float up = clamp(h.at.y + uLift[h.row] / uRow[h.row].y, 0.0, 1.0),
      s = clamp(sin(uRow[h.row].z), 0.0, 1.0);
    vec3 n = h.n, c = uFace * (0.55 + 0.45 * up);
    c += uLit * 0.035 * exp(-up * 5.0) * s; // 地上反上来的光
    if (real) {
      // 磨过的石头：映一点天
      vec3 m = reflect(d, n);
      m.y = abs(m.y);
      float fres = 0.006 + 0.50 * pow(1.0 - max(dot(-d, n), 0.0), 4.0);
      c += mix(uMid, uHor, 0.5) * fres * s * (1.0 - 0.9 * uNight);
      float sun = max(dot(n, uSun), 0.0);
      if (sun > 0.0) c += uRim * sun * light(p + n * 0.006, uSun) * s * (1.0 - uNear);
      // 正面的棱：朝着太阳的一边擦亮
      if (h.edge < 0.0 && h.edge > -0.05) {
        vec2 g = slope(h.row, h.at.xy);
        #ifdef ROLLED
          g = toUpright(g);
        #endif
        vec3 e = normalize(vec3(g.x, g.y, 0.25));
        float rim = smoothstep(-0.022, -0.002, h.edge);
        float to = pow(max(dot(e, normalize(vec3(uSun.xy, 0.12))), 0.0), 1.4);
        c += uRim * (1.0 - uNight) * rim * (1.5 * to + 0.55 * max(g.y, 0.0) + 0.16) * s;
        c += uNight * vec3(0.34, 0.52, 1.05) * rim * (1.0 - 0.6 * step(uTap[h.row].z, uTime))
          * (0.55 + 0.45 * max(g.y, 0.0));
        // 夕阳里顶边一道金
        c += uSunUp * vec3(1.0, 0.60, 0.20) * smoothstep(-0.032, -0.016, h.edge)
          * (0.10 + 0.75 * smoothstep(0.2, 0.8, g.y));
      }
      c += uSunUp * vec3(-0.020, 0.0, 0.004);
      c += uNight * vec3(0.018, 0.030, 0.075); // 还没点亮的字：一层冷光，看得出写的是什么
    }
    if (h.at.y < 0.0) c = mix(c, mix(uShade, uHor, 0.55),
      smoothstep(-0.05, -0.75, h.at.y) * 0.92 * (1.0 - uFill) * s * (1.0 - uNight)); // 细杆往下化进雾里
    c = mix(c, vec3(0.0086), uFlat);
    vec3 ln = abs(h.edge) > 0.0 ? vec3(0, 0, 1) : (abs(n.x) > 0.5 ? vec3(1, 0, 0) : vec3(0, 1, 0));
    if (real && h.edge < 0.0 && h.at.y > 0.005) c = mix(c,
      mix(vec3(0.84, 0.70, 0.54), vec3(0.35, 0.42, 0.63), uNight) * (0.90 + 0.10 * up),
      uPale * smoothstep(0.0, -0.010, h.edge));
    vec4 lit;
    c += windows(h.row, h.at, ln, dist / uLens.x, lit);
    c = mix(c, lit.rgb, lit.a);
    return c;
  }
  // 离得多远，化进雾里多少
  float mist(float dist) {
    return (1.0 - exp(-max(dist - 3.6, 0.0) * uFog));
  }
`;
