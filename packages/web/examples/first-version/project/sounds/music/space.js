// 空间和母带：混响、回声、让位、压缩、限幅。
import { sr, TAU, db, clamp, filt, halve, twice } from "./dsp.js";
const { sin, exp, min, max, abs, round, sqrt, log10 } = Math;

/**
 * 混响：四级扩散之后进 count 条互相反馈的延迟线（哈达玛矩阵），每一条都各走各的慢晃，高频先衰减。
 * half 用一半的采样率算：长的混响里 10 kHz 以上本来就没有东西，省下一半时间。
 */
export const reverb = (
  input,
  {
    time = 2.4,
    size = 1,
    damp = 5500,
    low = 180,
    pre = 0.018,
    wobble = 9,
    count = 16,
    half = false,
  },
) => {
  const rate = half ? sr / 2 : sr,
    src = half ? input.map(halve) : input;
  const n = src[0].length,
    out = [new Float32Array(n), new Float32Array(n)];
  const lens = [
    1129, 1277, 1433, 1601, 1777, 1949, 2143, 2341, 2549, 2767, 2999, 3209, 3433, 3671, 3907, 4159,
  ]
    .filter((_, i) => count === 16 || i % 2 === 0)
    .map((x) => round((x * size * rate) / 48000));
  const mask = 8191,
    lines = lens.map(() => new Float32Array(8192)),
    deep = (wobble * rate) / 48000;
  const gain = lens.map((l) => 10 ** ((-3 * l) / rate / time)),
    lp = new Float64Array(count),
    y = new Float64Array(count);
  const k = 1 - exp((-TAU * damp) / rate),
    norm = 1 / sqrt(count),
    hpk = 1 - exp((-TAU * low) / rate),
    h1 = [0, 0],
    h2 = [0, 0];
  const ap = [142, 107, 379, 277]
    .flatMap((d, i) => [d, d + 23 + i * 6])
    .map((d) => ({ b: new Float32Array(round((d * rate) / 48000) + 1), at: 0 }));
  const preN = round(pre * rate),
    mod = new Float64Array(count),
    inn = new Float64Array(2),
    OUT = 2 / sqrt(count);
  // 左右各取一半的线，两边都是长短、正负混着来的，尾巴的音色才一样。
  const side = lens.map((_, j) => (j + (j >> 2)) & 1),
    sign = lens.map((_, j) => (((j >> 1) ^ (j >> 3)) & 1 ? -1 : 1));
  for (let i = 0; i < n; i += 1) {
    if ((i & 31) === 0)
      for (let j = 0; j < count; j += 1)
        mod[j] = deep * (1 + sin((TAU * (0.23 + j * 0.061) * i) / rate + j * 2.4));
    const w = i & mask;
    for (let c = 0; c < 2; c += 1) {
      let x = (i >= preN ? src[c][i - preN] : 0) + 1e-15;
      h1[c] += (x - h1[c]) * hpk;
      x -= h1[c];
      h2[c] += (x - h2[c]) * hpk;
      x -= h2[c];
      for (let s = c; s < 8; s += 2) {
        const a = ap[s],
          d = a.b[a.at],
          v = x - 0.62 * d;
        a.b[a.at] = v;
        a.at = a.at + 1 === a.b.length ? 0 : a.at + 1;
        x = d + 0.62 * v;
      }
      inn[c] = x;
    }
    let l = 0,
      r = 0;
    for (let j = 0; j < count; j += 1) {
      const line = lines[j],
        at = i + 16384 - lens[j] + mod[j],
        f = at | 0,
        a = line[f & mask],
        x = a + (line[(f + 1) & mask] - a) * (at - f);
      lp[j] += (x - lp[j]) * k;
      const v = (y[j] = lp[j] * gain[j]);
      if (side[j]) r += v * sign[j];
      else l += v * sign[j];
    }
    for (let h = 1; h < count; h <<= 1)
      for (let j = 0; j < count; j += h << 1)
        for (let m = j; m < j + h; m += 1) {
          const a = y[m],
            b = y[m + h];
          y[m] = a + b;
          y[m + h] = a - b;
        }
    for (let j = 0; j < count; j += 1)
      lines[j][w] = y[j] * norm + inn[j & 1] * (j & 4 ? -0.35 : 0.35);
    out[0][i] = l * OUT;
    out[1][i] = r * OUT;
  }
  return half ? out.map((b) => twice(b, input[0].length)) : out;
};

/** 早期反射：声音碰到近处的墙回来的头三下，左右时间不同，一次比一次暗。给鼓、钢琴、主音一间看得见边的屋子。 */
export const early = (
  input,
  taps = [
    [0.007, 0.013, 0.023],
    [0.009, 0.017, 0.029],
  ],
  levels = [-10, -13, -17],
) => {
  const n = input[0].length,
    k = 1 - exp((-TAU * 6000) / sr);
  return taps.map((times, c) => {
    const out = new Float32Array(n),
      src = input[1 - c]; // 从对面的墙回来
    const at = times.map((t) => round(t * sr)),
      g = levels.map(db);
    let a = 0,
      b = 0,
      d = 0;
    for (let i = at[0]; i < n; i += 1) {
      a += ((i >= at[0] ? src[i - at[0]] : 0) + 1e-18 - a) * k;
      b += ((i >= at[1] ? src[i - at[1]] : 0) - b) * k * 0.75;
      d += ((i >= at[2] ? src[i - at[2]] : 0) - d) * k * 0.55;
      out[i] = a * g[0] - b * g[1] + d * g[2];
    }
    return out;
  });
};

/** 左右来回的回声，每次更暗。 */
export const echo = (input, { time, back = 0.42 }) => {
  const n = input[0].length,
    size = round(time * sr),
    out = [new Float32Array(n), new Float32Array(n)],
    [L, R] = input,
    [A, B] = out;
  const up = 1 - exp((-TAU * 3600) / sr),
    low = 1 - exp((-TAU * 300) / sr);
  let a1 = 0,
    a2 = 0,
    a3 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0;
  for (let i = size; i < n; i += 1) {
    const j = i - size,
      x = (L[j] + R[j]) * 0.7 + B[j] * back + 1e-18,
      y = A[j] * 0.9 + 1e-18;
    a1 += (x - a1) * up;
    a2 += (a1 - a2) * up;
    a3 += (a2 - a3) * low;
    A[i] = a2 - a3;
    b1 += (y - b1) * up;
    b2 += (b1 - b2) * up;
    b3 += (b2 - b3) * low;
    B[i] = b2 - b3;
  }
  return out;
};

/** 底鼓来的时候让开：提前 3 毫秒压下去，按 back 秒弹回来。 */
export const ducking = (n, hits, depth, back = 0.2) => {
  const g = new Float32Array(n).fill(1);
  for (const [at, force = 1] of hits) {
    const from = round((at - 0.003) * sr),
      down = 0.003 * sr;
    for (let i = max(0, from); i < min(n, from + (back + 0.02) * sr); i += 1) {
      const x = i - from,
        u = clamp((x - down) / (back * sr));
      const v = 1 - depth * force * (x < down ? x / down : 1 - u * u * (3 - 2 * u));
      if (v < g[i]) g[i] = v;
    }
  }
  return g;
};
export const times = (p, g) => {
  for (const b of p) for (let i = 0; i < b.length; i += 1) b[i] *= g[i];
  return p;
};

/** 粘合用的压缩：两边一起动。 */
export const glue = (p, { over = -16, ratio = 2, attack = 0.018, release = 0.14, knee = 6 }) => {
  let e = 0,
    g = 0;
  const a = 1 - exp(-1 / (0.008 * sr)),
    up = 1 - exp(-1 / (attack * sr)),
    down = 1 - exp(-1 / (release * sr));
  let most = 0,
    factor = 1;
  for (let i = 0; i < p[0].length; i += 1) {
    e += ((p[0][i] ** 2 + p[1][i] ** 2) / 2 - e) * a;
    if ((i & 7) === 0) {
      const x = 10 * log10(e + 1e-12) - over;
      const want =
        x < -knee / 2 ? 0 : (x > knee / 2 ? x : (x + knee / 2) ** 2 / (2 * knee)) * (1 - 1 / ratio);
      g += (want - g) * min(1, 8 * (want > g ? up : down));
      most = max(most, g);
      factor = db(-g);
    }
    p[0][i] *= factor;
    p[1][i] *= factor;
  }
  return most;
};

/** 限幅：四倍插值量真峰值，提前 2 毫秒平滑地让下来。 */
export const limit = (p, ceiling = db(-1.2), release = 0.06) => {
  const n = p[0].length,
    look = round(0.002 * sr),
    need = new Float32Array(n).fill(1);
  const taps = [0.25, 0.5, 0.75].map((f) => {
    const h = Array.from({ length: 12 }, (_, i) => {
      const x = i - 5 - f;
      return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / 6.5));
    });
    return h;
  });
  for (const b of p)
    for (let i = 0; i < n; i += 1) {
      let m = abs(b[i]);
      if (m > ceiling * 0.6 && i > 6 && i < n - 7)
        for (const h of taps) {
          let s = 0;
          for (let j = 0; j < 12; j += 1) s += h[j] * b[i - 5 + j];
          m = max(m, abs(s));
        }
      if (m > ceiling) need[i] = min(need[i], ceiling / m);
    }
  // 往前看 look 个样本里最小的，再做同样长的平均：到峰值那一刻正好让到位。
  const low = new Float32Array(n),
    q = new Int32Array(n);
  let head = 0,
    end = 0;
  for (let i = n - 1; i >= 0; i -= 1) {
    while (end > head && need[q[end - 1]] >= need[i]) end -= 1;
    q[end] = i;
    end += 1;
    while (q[head] > i + look) head += 1;
    low[i] = need[q[head]];
  }
  const r = 1 - exp(-1 / (release * sr));
  let g = 1,
    sum = look + 1,
    least = 1;
  const held = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    g = low[i] < g ? low[i] : g + (low[i] - g) * r;
    held[i] = g;
    sum += g - (i > look ? held[i - look - 1] : 1);
    const v = sum / (look + 1);
    least = min(least, v);
    p[0][i] *= v;
    p[1][i] *= v;
  }
  return least;
};

/** 低于 f 的部分收成单声道：两边的差过两次高通。 */
export const monoLow = (p, f = 120) => {
  const side = [new Float32Array(p[0].length)],
    [l, r] = p,
    d = side[0];
  for (let i = 0; i < d.length; i += 1) d[i] = (l[i] - r[i]) / 2;
  filt(side, "hp", f, 0.7, 2);
  for (let i = 0; i < d.length; i += 1) {
    const m = (l[i] + r[i]) / 2;
    l[i] = m + d[i];
    r[i] = m - d[i];
  }
  return p;
};
/** 只放大左右的差，单声道里听不变。k 是数字，或者 (t) => 倍数。 */
export const widen = (p, k) => {
  const [l, r] = p,
    moving = typeof k === "function";
  let w = moving ? k(0) : k;
  for (let i = 0; i < l.length; i += 1) {
    if (moving && (i & 63) === 0) w = k(i / sr);
    const m = (l[i] + r[i]) / 2,
      s = ((l[i] - r[i]) / 2) * w;
    l[i] = m + s;
    r[i] = m - s;
  }
  return p;
};
