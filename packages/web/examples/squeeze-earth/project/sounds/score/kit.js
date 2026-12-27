// 音源：几条总线、放一个声音的 put，和全部乐器。每件都只是一个公式，没有录音。
/** 全片几秒。 */
export const LEN = 59.2;
export const TAU = Math.PI * 2;
/** 每秒几个采样、一共几个：编辑器给的。 */
export let SR = 48000;
export let N = 0;
/** 配乐、音效两条总线；under 是低音和铺底，被底鼓压着，压多少在 duck 里。 */
export const buses = {};
let now;

let seed = 7;
export const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
};
export const buf = () => new Float32Array(N);
const bus = () => ({ L: buf(), R: buf(), wL: buf(), wR: buf() });
/** 开工：几条总线清空，随机数从头来。 */
export function start(rate) {
  SR = rate;
  N = Math.round(SR * LEN);
  seed = 7;
  Object.assign(buses, { music: bus(), sfx: bus(), under: bus(), duck: buf().fill(1) });
  now = buses.music;
}
/** f 里放的声音都进 which 那条。 */
export const on = (which, f) => {
  const was = now;
  now = which;
  f();
  now = was;
};

/** 放一个声音：f(第几秒, 走了几成)。 */
export const put = (at, dur, f, { gain = 1, pan = 0, wet = 0 } = {}) => {
  const s = Math.round(at * SR);
  const n = Math.round(dur * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * 1.414;
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * 1.414;
  for (let i = 0; i < n; i++) {
    const v = f(i / SR, i / n) * Math.min(1, (n - i) / 96);
    const k = (((s + i) % N) + N) % N;
    now.L[k] += v * gl;
    now.R[k] += v * gr;
    if (wet) {
      now.wL[k] += v * gl * wet;
      now.wR[k] += v * gr * wet;
    }
  }
};
export const lp = (hz) => {
  let y = 0;
  let z = 0;
  return (x, h = hz) => {
    const a = 1 - Math.exp((-TAU * h) / SR);
    y += a * (x - y);
    z += a * (y - z);
    return z;
  };
};
export const hp = (hz) => {
  const f = lp(hz);
  return (x) => x - f(x);
};
export const hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** 频率会变的正弦：f(t, q) 给赫兹。 */
export const osc = (f) => {
  let p = 0;
  return (t, q) => (p += (TAU * f(t, q)) / SR);
};

// ── 乐器 ──
export const kick = (at, g = 1) => {
  const p = osc((t) => 46 + 130 * Math.exp(-t * 38));
  put(
    at,
    0.38,
    (t) => Math.tanh(Math.sin(p(t)) * 1.7) * Math.exp(-t * 8.5) + (t < 0.004 ? rnd() * 0.3 : 0),
    { gain: 0.6 * g },
  );
  const s = Math.round(at * SR);
  const n = SR * 0.26;
  for (let i = 0; i < n; i++)
    buses.duck[(s + i) % N] = Math.min(buses.duck[(s + i) % N], 0.35 + 0.65 * (i / n));
};
export const clap = (at, g = 1) => {
  const [h, l] = [hp(900), lp(5200)];
  put(
    at,
    0.24,
    (t) =>
      l(h(rnd())) *
      (Math.exp(-t * 26) + 0.8 * Math.exp((-((t * 1000) % 11) / 1000) * 260) * (t < 0.033 ? 1 : 0)),
    { gain: 0.42 * g, wet: 0.35 },
  );
};
export const hat = (at, g = 1, pan = 0.2, long = 75) => {
  const h = hp(7600);
  put(at, 6 / long, (t) => h(rnd()) * Math.exp(-t * long), { gain: 0.2 * g, pan });
};
export const tone = (
  at,
  dur,
  f,
  g = 1,
  { pan = 0, bright = 3, att = 0.006, dec = 4, wet = 0.45 } = {},
) =>
  put(
    at,
    dur,
    (t, p) => {
      let v = 0;
      for (let k = 1; k <= bright; k++)
        v += Math.sin(TAU * f * k * (1 + 0.0004 * k * k) * t) / k ** 1.7;
      return v * Math.min(1, t / att) * Math.exp(-t * dec) * Math.min(1, (1 - p) * 20);
    },
    { gain: 0.16 * g, pan, wet },
  );
/** 玻璃一样的点。 */
export const glass = (at, note, g = 1, pan = 0) => {
  const f = hz(note);
  put(
    at,
    0.9,
    (t) =>
      (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 9)) *
      Math.exp(-t * 6) *
      Math.min(1, t / 0.002),
    { gain: 0.12 * g, pan, wet: 0.7 },
  );
};
/** 拨弦：旋律。 */
export const pluck = (at, note, g = 1, pan = 0) => {
  const f = hz(note);
  const l = lp(3000);
  let p = 0;
  put(
    at,
    0.5,
    (t) => {
      p = (p + f / SR) % 1;
      return (
        l(p * 2 - 1, 500 + 4200 * Math.exp(-t * 16)) * Math.exp(-t * 8) * Math.min(1, t / 0.002)
      );
    },
    { gain: 0.2 * g, pan, wet: 0.4 },
  );
};
export const bass = (at, dur, note, g = 1, cut = 420) =>
  on(buses.under, () => {
    const l = lp(cut);
    const f = hz(note);
    let p = 0;
    let p2 = 0;
    put(
      at,
      dur,
      (t, q) => {
        p = (p + f / SR) % 1;
        p2 = (p2 + (f * 1.006) / SR) % 1;
        return (
          Math.tanh(l(p * 2 - 1 + p2 * 2 - 1, cut * (0.6 + 1.6 * Math.exp(-t * 14))) * 1.3) *
          Math.min(1, t / 0.006) *
          Math.min(1, (1 - q) * dur * 50)
        );
      },
      { gain: 0.34 * g },
    );
  });
export const pad = (at, dur, notes, g = 1, cut = 900) =>
  on(buses.under, () => {
    for (const note of notes)
      for (const det of [-0.05, 0.04]) {
        const l = lp(cut);
        const f = hz(note + det);
        let p = Math.abs(rnd());
        put(
          at,
          dur,
          (t, q) => {
            p = (p + f / SR) % 1;
            return (
              l(p * 2 - 1) *
              Math.min(1, t / 0.1) *
              Math.min(1, (1 - q) * dur * 10) *
              (0.8 + 0.2 * Math.sin(q * 9))
            );
          },
          { gain: 0.05 * g, wet: 0.3, pan: det * 8 },
        );
      }
  });
/** 鼓：一小节四拍 1.6 秒。k 底鼓，c 拍手，h 踩镲。 */
export const beat = (from, bars, { k = 1, c = 1, h = 1, four = false } = {}) => {
  for (let q = 0; q < bars * 4; q++) {
    const t = from + q * 0.4;
    const n = q % 4;
    if (k && (four || n === 0 || n === 2)) kick(t, k * (n ? 0.85 : 1));
    if (k && n === 3 && q % 8 === 7) kick(t + 0.2, k * 0.7);
    if (c && n % 2) clap(t, c);
    if (h)
      for (let e = 0; e < 4; e++)
        hat(t + e * 0.1, h * [0.5, 0.35, 1, 0.35][e], e % 2 ? -0.3 : 0.3, e === 2 ? 40 : 75);
  }
};
/** 低音律动：每半小节（0.8 秒）一个根音。 */
export const groove = (from, roots, g = 1, cut) =>
  roots.forEach((note, i) =>
    [0, 0.3, 0.6].forEach((d, j) =>
      bass(from + i * 0.8 + d, j === 1 ? 0.16 : 0.18, note + (j === 2 ? 12 : 0), g, cut),
    ),
  );
/** 旋律：每个半拍一个音，null 是空着。 */
export const tune = (from, notes, g = 1) =>
  notes.forEach((n, i) => n && pluck(from + i * 0.2, n, g, i % 2 ? 0.35 : -0.35));

// ── 音效 ──
/** 重击：低音往下坠，加一层短噪声。 */
export const boom = (at, g = 1, len = 1.4) => {
  const p = osc((t) => 30 + 62 * Math.exp(-t * 7));
  const l = lp(900);
  put(
    at,
    len,
    (t) =>
      Math.tanh(Math.sin(p(t)) * 2.2) * Math.exp(-t * 3.1) + l(rnd()) * 1.6 * Math.exp(-t * 11),
    { gain: 0.62 * g, wet: 0.25 },
  );
};
/** 直径（毫米）→ 捏到了哪：原样是 0，黑洞是 1。 */
export const small = (mm) => Math.log(12742e6 / mm) / Math.log(12742e6 / 17.74);
/** 棘轮：钢的，越小越高越密。 */
export const ratchet = (at, p = 0.5, n = 4, g = 1, pan = 0.35) => {
  for (let i = 0; i < n; i++) {
    const f = 420 * 8 ** p * (1 + i * 0.03);
    put(
      at + i * (0.03 - 0.012 * p),
      0.1,
      (t) =>
        (Math.sin(TAU * f * t) * 0.5 +
          Math.sin(TAU * f * 2.76 * t) * 0.32 +
          Math.sin(TAU * f * 5.4 * t) * 0.2) *
          Math.exp(-t * 70) +
        (t < 0.003 ? rnd() * 0.8 : 0),
      { gain: 0.38 * g * (1 - i * 0.1), pan, wet: 0.3 },
    );
  }
};
export const whoosh = (from, to, g = 1, lo = 300, hi = 5200, pan = 0) => {
  const [l, h] = [lp(800), hp(180)];
  const d = to - from;
  put(
    from,
    d + 0.12,
    (t) => {
      const p = Math.min(1, t / d);
      return (
        h(l(rnd(), lo + (hi - lo) * p ** 2.4)) * p ** 2.2 * (t > d ? Math.exp(-(t - d) * 40) : 1)
      );
    },
    { gain: 0.8 * g, wet: 0.2, pan },
  );
};
/** 一声钢：硬的“咔”。f 越低越大件。 */
export const clank = (at, f = 900, g = 1, pan = 0) =>
  put(
    at,
    0.5,
    (t) =>
      [1, 1.47, 2.09, 2.76, 3.9].reduce(
        (v, k, i) => v + Math.sin(TAU * f * k * t) * Math.exp(-t * (9 + i * 7)) * 0.4 ** (i * 0.6),
        0,
      ) + (t < 0.004 ? rnd() : 0),
    { gain: 0.27 * g, pan, wet: 0.5 },
  );
/** 铃：第五次捏完、两只表对齐，用同一个。 */
export const bell = (at, g = 1, pan = 0) =>
  [86, 93, 98].forEach((n, i) =>
    tone(at, 2.4, hz(n), g * [1, 0.6, 0.35][i], { dec: 2.2, bright: 2, pan, wet: 0.8 }),
  );
/** 画出一道圈：玻璃杯口擦过去的一声。 */
export const ring = (at, g = 1, pan = 0.35) => {
  tick(at, 2100, 0.9 * g, pan);
  tone(at, 1.3, hz(81), 0.8 * g, { att: 0.05, dec: 2.6, bright: 2, pan, wet: 0.8 });
};
/** 碎玻璃、冰裂：一把细碎的点。 */
export const crack = (at, dur, count, g = 1, pan = 0.3) => {
  for (let i = 0; i < count; i++) {
    const f = 1800 + 5200 * Math.abs(rnd());
    const u = (Math.abs(rnd()) * 0.6 + (i / count) * 0.4) * dur;
    put(at + u, 0.05, (t) => (Math.sin(TAU * f * t) + rnd() * 0.5) * Math.exp(-t * 130), {
      gain: 0.26 * g,
      pan: pan + rnd() * 0.4,
      wet: 0.5,
    });
  }
};
/** 一根会滑的弦。hzOf(q) 给频率。 */
export const slide = (
  at,
  dur,
  hzOf,
  g = 1,
  { pan = 0, dirt = 1, shape = (q) => (1 - q) ** 0.8 } = {},
) => {
  const p = osc((t, q) => hzOf(q));
  put(
    at,
    dur,
    (t, q) => {
      const a = p(t, q);
      return (
        Math.tanh((Math.sin(a) + 0.4 * Math.sin(a * 2) + 0.15 * Math.sin(a * 3)) * dirt) *
        Math.min(1, t / 0.01) *
        shape(q)
      );
    },
    { gain: 0.27 * g, pan, wet: 0.5 },
  );
};
export const rumble = (at, dur, g = 1, cut = 260, shape = (q) => Math.min(1, q * 8) * (1 - q)) => {
  const l = lp(cut);
  put(at, dur, (t, q) => l(rnd()) * 5 * shape(q), { gain: 0.32 * g, wet: 0.2 });
};
export const tick = (at, f = 2400, g = 1, pan = 0) =>
  tone(at, 0.07, f, 2 * g, { dec: 60, bright: 3, wet: 0.2, pan });
/** 几个和弦。 */
export const D = {
  i: [50, 57, 62, 65],
  VI: [46, 53, 58, 62],
  III: [53, 57, 60, 65],
  VII: [48, 55, 60, 64],
  iv: [43, 50, 55, 58, 62],
  I: [50, 54, 57, 62, 66],
};
