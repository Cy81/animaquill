// 最底下的工具：随机数、滤波器、不混叠的波表、包络、饱和。立体声一律是 [左, 右]。
export let sr = 48000;
export const setRate = (rate) => {
  sr = rate;
};
const { PI, min, max, exp, abs, tan, floor, round, sqrt } = Math;
export const TAU = 2 * PI;

/** 带种子的随机数，-1 到 1。 */
export const rng = (seed) => {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
};
export const hz = (note) => 440 * 2 ** ((note - 69) / 12);
export const db = (d) => 10 ** (d / 20);
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mixr = (a, b, k) => a + (b - a) * k;
/** t 从 a 走到 b：0 → 1，pow 大于 1 时先慢后快。 */
export const ramp = (t, a, b, pow = 1) => clamp((t - a) / (b - a)) ** pow;
export const smooth = (x) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};
export const pair = (seconds) => {
  const n = max(1, round(seconds * sr));
  return [new Float32Array(n), new Float32Array(n)];
};

/** 状态变量滤波器（梯形积分），截止频率怎么扫都稳。 */
export class Svf {
  s1 = 0;
  s2 = 0;
  lp = 0;
  bp = 0;
  hp = 0;
  k = 0;
  a1 = 0;
  a2 = 0;
  a3 = 0;
  set(f, q = 0.707) {
    const g = tan((PI * min(max(f, 5), sr * 0.45)) / sr);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
    return this;
  }
  run(x) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.lp = v2;
    this.bp = v1 * this.k;
    this.hp = x - this.k * v1 - v2;
  }
}
/** 给一条立体声滤波。f 是数字或者 (t) => Hz；passes 2 是每倍频程 24 dB。 */
export const filt = (p, type, f, q = 0.707, passes = 1) => {
  const moving = typeof f === "function",
    kind = type === "lp" ? 0 : type === "bp" ? 1 : 2;
  for (const buf of p)
    for (let pass = 0; pass < passes; pass += 1) {
      const s = new Svf(),
        res = pass ? 0.6 : q,
        n = buf.length;
      let s1 = 0,
        s2 = 0;
      const block = moving ? 16 : 2048;
      for (let from = 0; from < n; from += block) {
        if (moving || !from) s.set(moving ? f(from / sr) : f, res);
        if (abs(s1) + abs(s2) < 1e-15) {
          s1 = 0;
          s2 = 0;
        } // 静下来就清零：小到极限的数算起来慢几十倍
        const { k, a1, a2, a3 } = s,
          to = min(n, from + block);
        for (let i = from; i < to; i += 1) {
          const x = buf[i],
            v3 = x - s2,
            v1 = a1 * s1 + a2 * v3,
            v2 = s2 + a2 * s1 + a3 * v3;
          s1 = 2 * v1 - s1;
          s2 = 2 * v2 - s2;
          buf[i] = kind === 0 ? v2 : kind === 1 ? v1 * k : x - k * v1 - v2;
        }
      }
    }
  return p;
};
/** 钟形均衡。 */
export const bell = (p, f, gain, q = 1) => {
  const g = db(gain) - 1,
    { k, a1, a2, a3 } = new Svf().set(f, q),
    gk = g * k;
  for (const buf of p) {
    let s1 = 0,
      s2 = 0;
    for (let i = 0; i < buf.length; i += 1) {
      if ((i & 2047) === 0 && abs(s1) + abs(s2) < 1e-15) {
        s1 = 0;
        s2 = 0;
      }
      const x = buf[i],
        v3 = x - s2,
        v1 = a1 * s1 + a2 * v3,
        v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      buf[i] = x + gk * v1;
    }
  }
  return p;
};
/** 高架：f 以上加多少分贝，gain(t) 随时间走。 */
export const shelf = (p, f, gain) => {
  const { k, a1, a2, a3 } = new Svf().set(f, 0.6);
  for (const buf of p) {
    let s1 = 0,
      s2 = 0,
      g = 0;
    for (let i = 0; i < buf.length; i += 1) {
      if ((i & 63) === 0) g = db(gain(i / sr)) - 1;
      const x = buf[i],
        v3 = x - s2,
        v1 = a1 * s1 + a2 * v3,
        v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      buf[i] = x + g * (x - k * v1 - v2);
    }
  }
  return p;
};
/** 乘上一条随时间走的音量，(t) => 倍数。 */
export const shape = (p, fn, step = 16) => {
  const n = p[0].length;
  let a = fn(0);
  for (let i = 0; i < n; i += step) {
    const b = fn((i + step) / sr);
    const end = min(n, i + step);
    for (let j = i; j < end; j += 1) {
      const g = a + ((b - a) * (j - i)) / step;
      p[0][j] *= g;
      p[1][j] *= g;
    }
    a = b;
  }
  return p;
};
/** 起音、衰减到 sus、在 hold 秒松开、尾巴 rel。 */
export const adsr = (a, d, sus, hold, rel) => (t) => {
  const on = (x) => (x < a ? x / a : sus + (1 - sus) * exp(-(x - a) / d));
  return t < hold ? on(t) : on(hold) * exp(-(t - hold) / (rel / 4));
};
/**
 * 软饱和，乐器自己用。曲线是 x/√(1+x²)，它的反导数正好能约掉除法，去混叠几乎不要钱；
 * 反导数那一步等于两点平均，会吃掉高频（16 kHz 少 6 dB），最后一个一阶滤波把它补平。bias 加一点偶次谐波。
 */
export const drive = (p, amount, bias = 0) => {
  const k = amount * 1.12,
    norm = sqrt(1 + k * k) / k,
    rest = bias / sqrt(1 + bias * bias);
  for (const buf of p) {
    let x0 = bias,
      r0 = sqrt(1 + bias * bias),
      y = 0;
    for (let i = 0; i < buf.length; i += 1) {
      const x = buf[i] * k + bias,
        r = sqrt(1 + x * x);
      y = 1.6 * (((x + x0) / (r + r0) - rest) * norm) - 0.6 * y;
      buf[i] = y;
      x0 = x;
      r0 = r;
    }
  }
  return p;
};
/** 同一条曲线，推多少随时间走：越响泛音越多，像吹得更用力。 */
export const push = (p, amount) => {
  for (const buf of p) {
    let x0 = 0,
      r0 = 1,
      y = 0,
      k = 1,
      norm = 1;
    for (let i = 0; i < buf.length; i += 1) {
      if ((i & 31) === 0) {
        k = amount(i / sr) * 1.12;
        norm = sqrt(1 + k * k) / k;
      }
      const x = buf[i] * k,
        r = sqrt(1 + x * x);
      y = 1.6 * (((x + x0) / (r + r0)) * norm) - 0.6 * y;
      buf[i] = y;
      x0 = x;
      r0 = r;
    }
  }
  return p;
};
// 半带滤波器：47 阶，只有奇数格不是零，左右对称。过采样、降采样都用它，没有延迟。
const HALF = Float64Array.from({ length: 12 }, (_, k) => {
  const m = 2 * k + 1,
    w = m / 24;
  return (
    ((Math.sin((PI * m) / 2) * 2) / (PI * m)) *
    (0.42 + 0.5 * Math.cos(PI * w) + 0.08 * Math.cos(2 * PI * w))
  );
});
{
  let sum = 0;
  for (const x of HALF) sum += 2 * x;
  for (let k = 0; k < 12; k += 1) HALF[k] /= sum;
}
const [H0, H1, H2, H3, H4, H5, H6, H7, H8, H9, HA, HB] = HALF;
/** x 前后各垫 16 个零，边上就不用判断了。 */
const padded = (x) => {
  const y = new Float32Array(x.length + 32);
  y.set(x, 16);
  return y;
};
/** 以 a、b 为中间两个样本，跨 step 往两边数的加权和。 */
const across = (x, a, b, s) =>
  H0 * (x[a] + x[b]) +
  H1 * (x[a - s] + x[b + s]) +
  H2 * (x[a - 2 * s] + x[b + 2 * s]) +
  H3 * (x[a - 3 * s] + x[b + 3 * s]) +
  H4 * (x[a - 4 * s] + x[b + 4 * s]) +
  H5 * (x[a - 5 * s] + x[b + 5 * s]) +
  H6 * (x[a - 6 * s] + x[b + 6 * s]) +
  H7 * (x[a - 7 * s] + x[b + 7 * s]) +
  H8 * (x[a - 8 * s] + x[b + 8 * s]) +
  H9 * (x[a - 9 * s] + x[b + 9 * s]) +
  HA * (x[a - 10 * s] + x[b + 10 * s]) +
  HB * (x[a - 11 * s] + x[b + 11 * s]);
/** 两倍过采样的软削波，给总线和母带用。knee 以下完全不动，上面用 tanh 的有理近似弯过去，最高到 1。 */
export const clip = (p, amount, knee = 0) => {
  const span = 1 - knee;
  const bend = (v) => {
    const x = v * amount,
      m = abs(x);
    if (m <= knee) return x;
    const u = min(3, (m - knee) / span),
      y = knee + (span * u * (27 + u * u)) / (27 + 9 * u * u);
    return x < 0 ? -y : y;
  };
  for (const x of p) {
    const n = x.length,
      src = padded(x),
      odd = new Float32Array(n + 32);
    // 一段一段来：前后都静着的那一段不用算（重音轨、鼓轨大半是空的）
    const B = 1024,
      loud = Array.from({ length: Math.ceil(n / B) + 2 }, () => false);
    for (let i = 0; i < n; i += 1)
      if (x[i] > 1e-7 || x[i] < -1e-7) {
        const b = floor(i / B);
        loud[b + 1] = true;
        i = (b + 1) * B - 1;
      }
    const busy = (b) => loud[b] || loud[b + 1] || loud[b + 2];
    for (let b = 0; b * B < n; b += 1)
      if (busy(b))
        for (let i = b * B, end = min(n, i + B); i < end; i += 1) {
          odd[i + 16] = bend(across(src, i + 16, i + 17, 1));
          x[i] = bend(x[i]);
        }
    for (let b = 0; b * B < n; b += 1)
      if (busy(b))
        for (let i = b * B, end = min(n, i + B); i < end; i += 1)
          x[i] = 0.5 * (x[i] + across(odd, i + 15, i + 16, 1));
  }
  return p;
};
/** 降到一半的采样率，和升回来。混响里没有 10 kHz 以上的东西，用一半的样本算就够。 */
export const halve = (x) => {
  const n = x.length >> 1,
    y = new Float32Array(n),
    src = new Float32Array(x.length + 64);
  src.set(x, 32);
  for (let i = 0; i < n; i += 1) {
    const c = 2 * i + 32;
    y[i] = 0.5 * (src[c] + across(src, c - 1, c + 1, 2));
  }
  return y;
};
export const twice = (x, n) => {
  const y = new Float32Array(n),
    src = padded(x);
  for (let i = 0; i < x.length; i += 1) {
    y[2 * i] = x[i];
    y[2 * i + 1] = across(src, i + 16, i + 17, 1);
  }
  return y;
};
/** 收尾：最后 ms 毫秒淡出，免得有咔嗒声。 */
export const tail = (p, ms = 8) => {
  const n = p[0].length,
    m = min(n, round((ms / 1000) * sr));
  for (const b of p) for (let i = 0; i < m; i += 1) b[n - 1 - i] *= i / m;
  return p;
};
export const add = (to, from, gain = 1, at = 0) => {
  const start = round(at * sr);
  for (let c = 0; c < 2; c += 1) {
    const b = from[c],
      first = max(0, -start),
      n = min(b.length, to[c].length - start),
      a = to[c].subarray(max(0, start));
    for (let i = first, j = 0; i < n; i += 1, j += 1) a[j] += b[i] * gain;
  }
  return to;
};
export const peak = (p) => {
  let m = 1e-9;
  for (const b of p)
    for (let i = 0; i < b.length; i += 1) {
      const v = b[i];
      if (v > m) m = v;
      else if (-v > m) m = -v;
    }
  return m;
};
export const norm = (p) => {
  const g = 1 / peak(p);
  for (const b of p) for (let i = 0; i < b.length; i += 1) b[i] *= g;
  return p;
};
export const noise = (seconds, rand, wide = 1) => {
  const p = pair(seconds);
  for (let i = 0; i < p[0].length; i += 1) {
    const m = rand(),
      s = rand() * wide;
    p[0][i] = m * (1 - wide / 2) + s / 2;
    p[1][i] = m * (1 - wide / 2) - s / 2;
  }
  return p;
};

// 波表：按泛音数分档，每档只留 21 kHz 以下的泛音。
export const SIZE = 4096;
const bank = (amp) => {
  const levels = [];
  const sum = new Float64Array(SIZE);
  let next = 1;
  for (let h = 1; h <= 900; h += 1) {
    const a = amp(h);
    if (a) for (let i = 0; i < SIZE; i += 1) sum[i] += a * SINE[(i * h) % SIZE];
    if (h >= next || h === 900) {
      const t = new Float32Array(SIZE + 1);
      for (let i = 0; i <= SIZE; i += 1) t[i] = sum[i % SIZE];
      levels.push({ top: h, table: t });
      next = max(h + 1, floor(h * 1.3));
    }
  }
  return levels;
};
const SINE = Float64Array.from({ length: SIZE }, (_, i) => Math.sin((TAU * i) / SIZE));
export const SAW = bank((h) => 0.55 / h);
export const SQUARE = bank((h) => (h % 2 ? 0.7 / h : 0));
export const PULSE = bank((h) => (0.5 * Math.sin(PI * h * 0.22)) / h);
export const SOFT = bank((h) => (h > 12 ? 0 : 0.8 / h ** 2));
export const pick = (levels, f) => {
  const room = 20500 / f;
  let at = 0;
  while (at + 1 < levels.length && levels[at + 1].top <= room) at += 1;
  return levels[at].table;
};
