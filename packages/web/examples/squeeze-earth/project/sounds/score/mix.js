// 混音：混响、两个静场、限幅。配乐和音效一起看着限，所以两条都要先写好。
import { buf, buses, hp, lp, N, SR } from "./kit.js";

/** 总音量、最响到多少、配乐和音效各占多少。 */
const GAIN = 0.94;
const CEIL = 0.62;
const M = 0.86;
const S = 1;

/** 给回 { music, sfx }，各是 [左, 右]。 */
export function mix() {
  const { music, sfx, under, duck } = buses;
  for (let i = 0; i < N; i++)
    for (const k of ["L", "R", "wL", "wR"]) music[k][i] += under[k][i] * duck[i];
  /** 混响：几条带低通的回声。走两遍，尾巴绕回开头。 */
  const room = (src, times, out) => {
    for (const [ms, fb] of times) {
      const d = Math.round((ms * SR) / 1000);
      const line = new Float32Array(d);
      const l = lp(3400);
      let k = 0;
      for (let pass = 0; pass < 2; pass++)
        for (let i = 0; i < N; i++) {
          const y = line[k];
          line[k] = src[i] + l(y) * fb;
          k = (k + 1) % d;
          if (pass) out[i] += y * 0.1;
        }
    }
  };
  for (const b of [music, sfx]) {
    room(
      b.wL,
      [
        [43.7, 0.8],
        [59.1, 0.78],
        [71.3, 0.76],
        [83.9, 0.74],
      ],
      b.L,
    );
    room(
      b.wR,
      [
        [45.1, 0.8],
        [57.7, 0.78],
        [73.9, 0.76],
        [87.1, 0.74],
      ],
      b.R,
    );
  }
  // 两个静：42.0–42.4、56.4–56.9，连混响的尾巴也收掉
  for (const [a, b, c] of [
    [41.98, 42.12, 42.395],
    [56.43, 56.6, 56.89],
  ])
    for (let i = Math.round(a * SR); i < Math.round(c * SR); i++) {
      const g = Math.max(0.0, 1 - (i / SR - a) / (b - a)) ** 1.5;
      for (const s of [music, sfx]) [s.L, s.R].forEach((x) => (x[i] *= g));
    }
  // 去掉 18 赫兹以下的
  for (const b of [music, sfx])
    for (const k of ["L", "R"]) {
      const h = hp(18);
      for (let i = 0; i < N; i++) b[k][i] = h(b[k][i]);
    }

  // 限幅看两条加起来的，压同样多：分开放、一起放都不过线。往前看 3 毫秒，慢慢放开
  const need = buf().fill(CEIL);
  // 看的是真峰值：两个采样之间的也算（四倍，16 点的插值）
  const TAPS = [0.25, 0.5, 0.75].map((d) =>
    Array.from({ length: 16 }, (_, j) => {
      const x = j - 7 - d;
      return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / 8.5));
    }),
  );
  const x = new Float32Array(N + 16);
  for (const c of ["L", "R"])
    for (const [m, e] of [
      [M, S],
      [M, 0],
      [0, S],
    ]) {
      for (let i = 0; i < N; i++) x[i + 7] = (music[c][i] * m + sfx[c][i] * e) * GAIN;
      // 头尾相接，两边各多看几个
      x.copyWithin(0, N, N + 7);
      x.copyWithin(N + 7, 7, 16);
      for (let i = 0; i < N; i++) {
        let p = Math.max(Math.abs(x[i + 7]), Math.abs(x[i + 8]));
        // 两个采样都小，中间的也过不了线，不用算
        if (p < CEIL / 2) continue;
        for (const taps of TAPS) {
          let v = 0;
          for (let j = 0; j < 16; j++) v += taps[j] * x[i + j];
          p = Math.max(p, Math.abs(v));
        }
        if (p > need[i]) need[i] = p;
      }
    }
  const ahead = Math.round(0.003 * SR);
  const held = buf().fill(1);
  for (let i = 0; i < N; i++) {
    if (need[i] <= CEIL) continue;
    const least = CEIL / need[i];
    for (let j = 0; j <= ahead; j++) {
      const k = (i - j + N) % N;
      if (least < held[k]) held[k] = least;
    }
  }
  const g = buf();
  let y = 1;
  const up = 1 - Math.exp(-1 / (0.09 * SR));
  for (let i = -SR; i < N; i++) {
    const k = (i + N) % N;
    y = held[k] < y ? held[k] : y + (held[k] - y) * up;
    if (i >= 0) g[i] = y;
  }
  // 把突然往下的台阶抹平
  const smooth = buf();
  let sum = 0;
  for (let i = -ahead; i < N; i++) {
    sum += g[(i + N) % N];
    if (i >= 0) {
      smooth[i] = sum / (ahead + 1);
      sum -= g[(i - ahead + N) % N];
    }
  }
  const out = (b, amount) =>
    ["L", "R"].map((k) =>
      b[k].map((v, i) => Math.max(-1, Math.min(1, v * amount * GAIN * smooth[i]))),
    );
  return { music: out(music, M), sfx: out(sfx, S) };
}
