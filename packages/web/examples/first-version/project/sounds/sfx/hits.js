// 重的：砸、冲击、垮塌。低频都很短，给配乐的底鼓让路。
import { glide, perc, smooth } from "./dsp.js";
import { glass, metal, note, wood } from "./tune.js";
const { exp, pow } = Math;

export function slam(k, S, at, { size = 1, tone = 1, long = 1 }) {
  // 一、接触：全频的一下，两毫秒就没。
  S.add(k.env(k.noise(0.012), perc(0.0002, 0.0016)), at, 1.1 * size);
  S.add(k.tick(3100, 0.6, 0.004), at, 1.6 * size);
  // 二、身体：音高掉下去的一锤，压到饱和，手机喇叭上也听得见。
  const body = k.sat(
    k.thump(1.2 * long, 235 * tone, 47 * tone, 0.024, 0.17 * long, 0.001),
    2.6,
    0.12,
  );
  S.add(
    k.lp(body, (t) => 380 + 3600 * exp(-t / 0.03)),
    at,
    1.25 * size,
  );
  S.add(
    k.sat(
      k.strike(
        0.4,
        118 * tone,
        [
          [1, 1, 0.075],
          [1.62, 0.8, 0.055],
          [2.44, 0.7, 0.04],
          [3.9, 0.5, 0.022],
          [6.3, 0.35, 0.012],
        ],
        { contact: 0.5, grit: 0.8 },
      ),
      2.2,
    ),
    at,
    0.85 * size,
  );
  // 三、碎：中频的一团，先亮后暗。
  S.duo(
    () =>
      k.sat(
        k.env(
          k.lp(k.hp(k.noise(0.6 * long), 260), (t) => 700 + 9500 * exp(-t / 0.055)),
          (t) => smooth(t / 0.0004) * (0.85 * exp(-t / 0.03) + 0.2 * exp(-t / (0.14 * long))),
        ),
        1.8,
      ),
    at,
    0.85 * size,
    0.85,
  );
}

export const hits = {
  倒数(k, { seed }) {
    const S = k.stereo(0.6),
      step = (seed - 1) % 3,
      f = note([19, 24, 26][step]);
    // 三、二、一：像老电影的倒数，低的一锤上面顶一个干净的音。三个音就是标的 C、F、G。
    S.add(k.sat(k.thump(0.3, 260 + step * 40, 78 + step * 9, 0.014, 0.055), 2), 0, 1);
    S.add(
      k.env(
        k.fm(0.4, f, 2, (t) => 2.1 * exp(-t / 0.02)),
        perc(0.001, 0.075),
      ),
      0,
      0.55,
    );
    S.add(k.strike(0.4, f * 2, glass(0.16), { contact: 0.2, grit: 0.2 }), 0, 0.3);
    S.add(k.tick(2900, 0.8, 0.003), 0, 1.1);
    S.duo(() => k.env(k.hp(k.noise(0.08), 4800), perc(0.0005, 0.011)), 0, 0.4);
    S.verb(0.22, { time: 0.45, damp: 6500, pre: 0.01, size: 0.7, low: 260 });
    return [S, { loud: 0.24, tail: 0.1 }];
  },
  撞飞(k) {
    const S = k.stereo(1.2);
    slam(k, S, 0, { size: 0.8, tone: 1.15, long: 0.45 });
    // 一堆字四散：大大小小的木头和塑料，翻滚着落地。
    for (let i = 0; i < 26; i++) {
      let at = 0.012 + pow(k.rnd(), 1.4) * 0.3,
        gap = k.range(0.09, 0.16),
        g = k.range(0.35, 0.8);
      const f = glide(230, 1500, k.rnd()),
        side = k.range(-1, 1);
      for (let j = 0; j < 3; j++) {
        S.add(
          k.strike(0.14, f * (1 + j * 0.02), wood(k.range(0.5, 1)), { contact: 0.3, grit: 0.4 }),
          at,
          g,
          side * (0.5 + j * 0.25),
        );
        at += gap;
        gap *= 0.62;
        g *= 0.42;
      }
    }
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(0.5), (t) => glide(3800, 600, t / 0.35), 0.9),
          perc(0.012, 0.09),
        ),
      0,
      0.8,
    );
    S.verb(0.22, { time: 0.6, size: 0.9, low: 220 });
    return [S, { low: 0.28, loud: 0.27, tail: 0.2 }];
  },
  穿层(k, { seed }) {
    const S = k.stereo(1),
      up = pow(2, (((seed - 1) % 6) * 2) / 12),
      at = 0.05;
    // 穿过一层玻璃：前面吸、中间一记低的、后面带着空气甩出去。
    S.duo(
      (s) =>
        k.env(
          k.bp(
            k.noise(0.8),
            (t) =>
              (t < at ? glide(700, 5200, t / at) : glide(5200, 420, (t - at) / 0.42)) *
              up *
              (1 + s * 0.06),
            0.85,
          ),
          (t) => (t < at ? pow(t / at, 2) : exp(-(t - at) / 0.11)),
        ),
      0,
      1.6,
      1,
    );
    S.add(k.sat(k.thump(0.5, 165 * up, 50, 0.028, 0.12), 2.2), at, 1);
    S.add(k.strike(0.6, note(12) * up, glass(0.42), { contact: 0.2, grit: 0.3 }), at, 0.24, -0.3);
    S.add(
      k.strike(0.6, note(19) * up, glass(0.36), { contact: 0.2, grit: 0.3 }),
      at + 0.008,
      0.2,
      0.3,
    );
    S.add(k.tick(2700, 0.7, 0.003), at, 0.9);
    S.verb(0.26, { time: 0.75, damp: 6500, size: 0.9, low: 240 });
    return [S, { low: 0.25, loud: 0.24, tail: 0.15 }];
  },
  断电(k) {
    const S = k.stereo(0.9);
    // 闸刀一拉，电流声往下滑，转子慢慢停。
    S.add(k.strike(0.3, 176, wood(1.5), { contact: 0.5, grit: 0.6 }), 0, 1.3);
    S.add(k.strike(0.3, 1180, metal(0.12), { contact: 0.14, grit: 0.6 }), 0.004, 0.45, 0.15);
    S.add(k.tick(2500, 0.8, 0.003), 0, 1);
    const fall = (t) => 0.06 + 0.94 * exp(-t / 0.15);
    S.duo(
      (s) =>
        k.env(
          k.lp(
            k.stack(0.8, (t) => note(12) * (1 + s * 0.003) * fall(t), 5, 16),
            (t) => 120 + 4200 * fall(t) ** 1.5,
            1.2,
          ),
          (t) => smooth(t / 0.004) * exp(-t / 0.15),
        ),
      0.006,
      0.5,
    );
    S.add(k.sat(k.thump(0.5, 120, 38, 0.06, 0.12), 1.8), 0, 0.7);
    S.verb(0.24, { time: 0.6, damp: 3500, size: 0.9, low: 180 });
    return [S, { low: 1, loud: 0.22, tail: 0.25 }];
  },
};
