// 鼓和打击：每一下都是点击、身体、尾巴三层，再一起推一点。
import {
  sr,
  TAU,
  Svf,
  clamp,
  mixr,
  pair,
  filt,
  shape,
  drive,
  tail,
  add,
  noise,
  bell,
  norm,
} from "./dsp.js";
const { sin, exp, min, sqrt, round, PI } = Math;

/** 底鼓。tone 是落下去的音高，hold 和 dec 管长短。 */
export const kick = ({
  rand,
  len = 0.42,
  tone = 55,
  top = 220,
  fall = 0.026,
  hold = 0.045,
  dec = 0.1,
  click = 0.5,
  push = 2,
  knock = 0.4,
}) => {
  const p = pair(len);
  let ph = 0;
  for (let i = 0; i < p[0].length; i += 1) {
    const t = i / sr;
    ph += (TAU * (tone + (top - tone) * exp(-t / fall) + 1400 * exp(-t / 0.0016))) / sr;
    p[0][i] = sin(ph) * min(1, t / 0.0004) * (t < hold ? 1 : exp(-(t - hold) / dec));
  }
  p[1].set(p[0]);
  drive(p, push, 0.08);
  if (knock) {
    // 敲皮的“嗒”：手机上的底鼓就是它
    const k = noise(0.12, rand, 0),
      h = noise(0.03, rand, 0.2);
    for (let i = 0; i < k[0].length; i += 1) {
      const t = i / sr;
      k[0][i] =
        sin(TAU * (185 * t + 1.6 * (1 - exp(-t / 0.012)))) * exp(-t / 0.025) * min(1, t / 0.0004);
    }
    k[1].set(k[0]);
    filt(h, "bp", 2750, 0.9);
    shape(h, (t) => exp(-t / 0.004), 2);
    norm(p);
    add(p, k, knock);
    add(p, norm(h), knock * 0.9);
  }
  if (click) {
    const c = noise(0.03, rand, 0.15);
    filt(c, "hp", 1800);
    bell(c, 4200, 6, 1.2);
    shape(c, (t) => exp(-t / 0.0028), 2);
    norm(c);
    add(p, c, click);
  }
  return tail(filt(norm(p), "hp", 24), 12);
};
/** 军鼓：两个膜的振动加响弦，再叠一层掌声。 */
export const snare = ({
  rand,
  len = 0.36,
  tone = 192,
  wires = 0.12,
  body = 0.9,
  clap = 0.45,
  bright = 1,
  push = 1.8,
}) => {
  const p = pair(len);
  let a = 0,
    b = 0;
  for (let i = 0; i < p[0].length; i += 1) {
    const t = i / sr,
      drop = 1 + 0.9 * exp(-t / 0.009);
    a += (TAU * tone * drop) / sr;
    b += (TAU * tone * 1.72 * drop) / sr;
    p[0][i] =
      body * (sin(a) * exp(-t / 0.07) + 0.5 * sin(b) * exp(-t / 0.038)) * min(1, t / 0.0004);
  }
  p[1].set(p[0]);
  const w = noise(len, rand, 0.45);
  filt(w, "hp", 1300);
  bell(w, 3200, 2, 0.9);
  bell(w, 8000, 2 * bright, 0.7);
  shape(w, (t) => 0.75 * exp(-t / 0.012) + 0.5 * exp(-t / wires), 4);
  norm(w);
  add(p, w, 0.75);
  if (clap) add(p, clapping({ rand, len }), clap);
  const c = noise(0.02, rand, 0);
  filt(c, "hp", 3000);
  shape(c, (t) => exp(-t / 0.0015), 2);
  norm(c);
  add(p, c, 0.5);
  norm(p);
  drive(p, push * 0.75, 0.08);
  return tail(p, 20);
};
export const clapping = ({ rand, len = 0.3, dec = 0.075, tone = 1350 }) => {
  const p = noise(len, rand, 0.6);
  filt(p, "bp", tone, 0.9);
  filt(p, "hp", 600);
  const at = [0, 0.0095, 0.0205, 0.031];
  shape(
    p,
    (t) => {
      let g = 0;
      for (const s of at)
        if (t >= s) g = s === 0.031 ? exp(-(t - s) / dec) : exp(-(t - s) / 0.0035);
      return g;
    },
    4,
  );
  return tail(norm(p), 20);
};
/**
 * 镲。底子是噪声过一排不成比例的共鸣（每个有几百赫兹宽，听得出是铜，听不出音高），
 * 头上几十毫秒叠一束互相调频的高音，是棒子敲上去的那一下。越高的共鸣收得越快。
 */
const metal = ({ len, rand, dec, low, high, count, ping = 0.5, q = 14, air = 0.6, wide = 1 }) => {
  const p = pair(len),
    n = p[0].length,
    both = noise(len, rand, 0)[0]; // 两边大半是同一份噪声：合成单声道也不发虚
  const dice = Array.from({ length: count }, () => [rand(), rand()]);
  for (let c = 0; c < 2; c += 1) {
    const own = noise(len, rand, 0)[0],
      src = both.map((x, i) => x + 0.35 * own[i]),
      out = p[c],
      raw = new Svf().set(7000, 0.6);
    let sm = 0,
      e = 1;
    const fall = exp(-1 / (dec * 0.8 * sr));
    for (let i = 0; i < n; i += 1) {
      raw.run(src[i]);
      sm = raw.hp;
      out[i] = sm * e * air;
      e *= fall;
    }
    for (let k = 0; k < count; k += 1) {
      const u = (k + 0.5 + 0.45 * dice[k][0]) / count,
        f = low * (high / low) ** u,
        s = new Svf().set(f * (c ? 1.005 : 0.995), q * (1 + 0.3 * dice[k][1]));
      const { a1, a2, a3 } = s,
        d = exp(-1 / (dec * mixr(1.25, 0.5, u) * sr)),
        g = 2.2 * mixr(0.75, 1, u) * s.k;
      let s1 = 0,
        s2 = 0,
        v = g * sqrt(q) * 0.5;
      for (let i = 0; i < n; i += 1) {
        const v3 = src[i] - s2,
          v1 = a1 * s1 + a2 * v3,
          v2 = s2 + a2 * s1 + a3 * v3;
        s1 = 2 * v1 - s1;
        s2 = 2 * v2 - s2;
        out[i] += v1 * v;
        v *= d;
      }
    }
  }
  const m = min(n, round(0.09 * sr));
  for (let k = 0; k < 18; k += 1) {
    const f = low * 1.1 * (high / low) ** ((k + 0.5 + 0.5 * rand()) / 18),
      pan = 0.5 + 0.4 * rand() * wide,
      a = rand() * PI,
      gl = ping * 0.3 * sqrt(1 - pan),
      gr = ping * 0.3 * sqrt(pan),
      idx = 2.4 + 0.6 * rand();
    for (let i = 0; i < m; i += 1) {
      const t = i / sr,
        w = TAU * f * t,
        x = sin(w + a + idx * sin(w * 0.713 + a)) * exp(-t / 0.018);
      p[0][i] += x * gl;
      p[1][i] += x * gr;
    }
  }
  return p;
};
export const hat = ({ rand, len = 0.09, dec = 0.022 }) => {
  const p = metal({
    len,
    rand,
    dec,
    low: 6200,
    high: 15000,
    count: 7,
    ping: 0.35,
    q: 5,
    air: 0.9,
    wide: 0.6,
  });
  filt(p, "hp", 6000, 0.7, 2);
  filt(p, "lp", 13500, 0.6);
  return tail(norm(shape(p, (t) => min(1, t / 0.0005), 8)), 10);
};
export const crash = ({ rand, len = 2, dec = 0.5 }) => {
  const p = metal({ len, rand, dec, low: 3400, high: 14500, count: 16, ping: 0.22, q: 8 });
  // 敲下去那一刻的“哗”：很亮，几十毫秒就没了
  const z = noise(min(len, 0.4), rand, 0.4);
  filt(z, "hp", 5000, 0.7);
  shape(z, (t) => exp(-t / 0.045));
  add(p, z, 0.4);
  filt(p, "hp", 3000, 0.7);
  bell(p, 4200, -3, 1);
  shape(p, (t) => min(1, t / 0.0006), 8);
  return tail(norm(p), 60);
};
/** 大鼓：膜的几个振动模式，皮的拍打，低频的尾巴。 */
export const taiko = ({ rand, len = 1, tone = 62, dec = 0.28 }) => {
  const p = pair(len);
  for (const [r, a, d] of [
    [1, 1, 1],
    [1.59, 0.5, 0.5],
    [2.14, 0.35, 0.35],
    [2.65, 0.22, 0.25],
    [3.5, 0.15, 0.16],
  ]) {
    let ph = 0;
    for (let i = 0; i < p[0].length; i += 1) {
      const t = i / sr;
      ph += (TAU * tone * r * (1 + 0.8 * exp(-t / 0.02))) / sr;
      p[0][i] += a * sin(ph) * exp(-t / (dec * d)) * min(1, t / 0.0008);
    }
  }
  p[1].set(p[0]);
  const s = noise(0.12, rand, 0.6);
  filt(s, "lp", 3800);
  shape(s, (t) => exp(-t / 0.014), 4);
  add(p, norm(s), 0.7);
  // 一排人一起打：左右各多两面鼓，晚几毫秒，音高差一点
  const one = p.map((b) => b.slice());
  [
    [0.007, 0.42, -0.6, 1.035],
    [0.012, 0.34, 0.6, 0.97],
  ].forEach(([late, g, pan, turn]) => {
    const q = one.map((b, c) => {
      const o = new Float32Array(b.length),
        k = g * sqrt(1 + (c ? pan : -pan));
      for (let i = 0; i < b.length; i += 1) {
        const at = i * turn,
          j = at | 0;
        if (j + 1 >= b.length) break;
        o[i] = (b[j] + (b[j + 1] - b[j]) * (at - j)) * k;
      }
      return o;
    });
    add(p, filt(q, "hp", 90), 1, late);
  });
  norm(p);
  drive(p, 2);
  return tail(p, 40);
};
/** 响指。 */
export const snap = ({ rand, len = 0.16 }) => {
  const p = noise(len, rand, 0.7);
  filt(p, "bp", 2300, 1.6);
  bell(p, 1500, 6, 4);
  shape(p, (t) => 0.4 * exp(-t / 0.002) + (t > 0.011 ? exp(-(t - 0.011) / 0.016) : 0), 4);
  return tail(norm(p), 10);
};
export const tick = ({ len = 0.07, tone = 1900 }) => {
  const p = pair(len);
  for (let i = 0; i < p[0].length; i += 1) {
    const t = i / sr;
    p[0][i] =
      sin(TAU * tone * t + 1.6 * exp(-t / 0.006) * sin(TAU * tone * 1.47 * t)) *
      exp(-t / 0.011) *
      min(1, t / 0.0004);
  }
  p[1].set(p[0]);
  return tail(p, 10);
};
export const shaker = ({ rand, len = 0.1 }) => {
  const p = noise(len, rand, 0.5);
  filt(p, "bp", 7200, 0.9);
  filt(p, "hp", 4500);
  return tail(norm(shape(p, (t) => clamp(t / 0.012) * exp(-Math.max(0, t - 0.012) / 0.02), 8)), 10);
};
/** 砸：往下掉的低频，一团空气。 */
export const boom = ({
  rand,
  len = 1.8,
  from = 105,
  to = 33,
  fall = 0.16,
  dec = 0.5,
  air = 0.35,
}) => {
  const p = pair(len);
  let ph = 0;
  for (let i = 0; i < p[0].length; i += 1) {
    const t = i / sr;
    ph += (TAU * (to + (from - to) * exp(-t / fall))) / sr;
    p[0][i] = sin(ph) * exp(-t / dec) * min(1, t / 0.001);
  }
  p[1].set(p[0]);
  drive(p, 2.2, 0.1);
  const z = noise(len, rand, 1);
  filt(z, "lp", (t) => 250 + 7000 * exp(-t / 0.09), 0.7, 2);
  shape(z, (t) => exp(-t / 0.2));
  add(p, norm(z), air);
  return tail(norm(p), 60);
};
/**
 * 大重音的“墙”：一间很大的房间被一下关上门。密密的噪声平着响 hold 秒，然后齐刷刷地断；
 * 头上再叠一声从 4 千赫兹往下劈的“啪”，小喇叭上听见的砸就是它。
 */
export const wall = ({ rand, hold = 0.17, len = hold + 0.05 }) => {
  const p = noise(len, rand, 0.7),
    n = p[0].length;
  filt(p, "lp", (t) => 1100 + 7500 * exp(-t / 0.045), 0.7);
  filt(p, "hp", 200, 0.7, 2);
  bell(p, 480, 5, 0.8);
  bell(p, 1900, 3, 0.8);
  shape(
    p,
    (t) =>
      (0.32 + 0.68 * exp(-t / 0.03)) *
      (t < hold ? 1 - 0.6 * (t / hold) : 0.65 * exp(-(t - hold) / 0.009)),
    8,
  );
  norm(p);
  let ph = 0;
  for (let i = 0; i < min(n, 0.09 * sr); i += 1) {
    const t = i / sr;
    ph += (TAU * (170 + 3900 * exp(-t / 0.011))) / sr;
    const x = 0.8 * sin(ph + 0.8 * sin(ph * 1.51)) * exp(-t / 0.022) * min(1, t / 0.0003);
    p[0][i] += x;
    p[1][i] += x;
  }
  norm(p);
  drive(p, 1.4);
  return tail(norm(p), 6);
};
