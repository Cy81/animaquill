// 动起来要用的数学：全是时刻的函数，同一时刻总是同一个值，所以播放头跳到哪都对，慢放也不会一格一格。
export const clamp = (v, lo = 0, hi = 1) => Math.min(Math.max(v, lo), hi);
export const lerp = (a, b, p) => a + (b - a) * p;
export const smooth = (p) => {
  const x = clamp(p);
  return x * x * (3 - 2 * x);
};
export const smoother = (p) => {
  const x = clamp(p);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export const ease = {
  linear: (p) => p,
  inQuad: (p) => p * p,
  outQuad: (p) => 1 - (1 - p) ** 2,
  inOutQuad: (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2),
  inCubic: (p) => p ** 3,
  outCubic: (p) => 1 - (1 - p) ** 3,
  inOutCubic: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  inQuart: (p) => p ** 4,
  outQuart: (p) => 1 - (1 - p) ** 4,
  inOutQuart: (p) => (p < 0.5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2),
  inQuint: (p) => p ** 5,
  outQuint: (p) => 1 - (1 - p) ** 5,
  inOutQuint: (p) => (p < 0.5 ? 16 * p ** 5 : 1 - (-2 * p + 2) ** 5 / 2),
  inExpo: (p) => (p <= 0 ? 0 : 2 ** (10 * p - 10)),
  outExpo: (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p)),
  inOutExpo: (p) =>
    p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? 2 ** (20 * p - 10) / 2 : (2 - 2 ** (-20 * p + 10)) / 2,
  inBack: (p, s = 1.70158) => (s + 1) * p ** 3 - s * p * p,
  outBack: (p, s = 1.70158) => 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2,
};
/** t 从 a 走到 b 时，0 到 1 的进度，过了缓动。 */
export const seg = (t, a, b, curve = ease.linear) => curve(clamp((t - a) / (b - a || 1e-9)));

/**
 * 弹簧，从 0 走到 1，停在 1。freq 是每秒晃几下，damping 是阻尼（1 正好不过头，0.5 过头一点，0.3 很弹）。
 * 是解出来的公式，不用一帧一帧算。
 */
export function spring(t, { freq = 3, damping = 0.6 } = {}) {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * freq;
  if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(d * t) + ((damping * w) / d) * Math.sin(d * t));
}
/** 几个目标接着走的弹簧：[[时刻, 目标值], …]，每次从当时的位置接着去下一个，速度大体连着。 */
export function chase(t, stops, options) {
  let value = stops[0][1];
  for (let i = 1; i < stops.length; i++)
    value += (stops[i][1] - stops[i - 1][1]) * spring(t - stops[i][0], options);
  return value;
}
/** 关键帧：[[时刻, 值, 到这里用的缓动], …]。值可以是数，也可以是一样长的数组。 */
export function keys(t, list) {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    const [at, value, curve = ease.inOutCubic] = list[i];
    if (t < at) {
      const [from, before] = list[i - 1];
      const p = curve((t - from) / (at - from));
      return Array.isArray(value)
        ? value.map((v, k) => lerp(before[k], v, p))
        : lerp(before, value, p);
    }
  }
  return list.at(-1)[1];
}

/** 每次都一样的随机数。 */
export function random(seed = 1) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dot = (k, seed) => {
  let h = Math.imul(k, 0x9e3779b1) ^ seed;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2147483648 - 1;
};
/** 一条平滑的抖动，-1 到 1，处处连续：手持镜头、漂浮。 */
export function noise(x, seed = 1) {
  const i = Math.floor(x),
    f = x - i,
    a = dot(i, seed) * f,
    b = dot(i + 1, seed) * (f - 1);
  return 2 * (a + (b - a) * (f * f * f * (f * (f * 6 - 15) + 10)));
}
/** 砸一下以后镜头的震：在 at 起，很快停。给回 [x, y, 旋转度数]。 */
export function quake(t, at, { amount = 24, freq = 22, decay = 9, seed = 3 } = {}) {
  if (t < at) return [0, 0, 0];
  const k = amount * Math.exp(-(t - at) * decay),
    x = (t - at) * freq + 0.37;
  return [k * noise(x, seed), k * noise(x, seed + 7), k * 0.04 * noise(x, seed + 13)];
}
/** 一个量在这一刻走多快，每秒。拿来定方向模糊、拉伸：speedOf((t) => x(t), t)。 */
export const speedOf = (value, t, h = 1 / 480) => (value(t + h) - value(t - h)) / (2 * h);

/** 打字：到这一刻打出来的那一截。 */
export const typed = (text, t, at, step) => {
  const all = [...text];
  return all
    .slice(0, clamp(Math.floor((t - at) / step + 1e-6) + (t >= at ? 1 : 0), 0, all.length))
    .join("");
};
