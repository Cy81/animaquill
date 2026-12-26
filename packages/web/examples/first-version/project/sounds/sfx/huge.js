// 大得离谱：几百米的标、推倒一座城、大气层外面、日食。
import { clamp, glide, perc, smooth } from "./dsp.js";
import { slam } from "./hits.js";
import { ECLIPSE } from "./timing.js";
import { glass, note, wood } from "./tune.js";
const { exp, sin, PI, pow, abs, sqrt } = Math;

export const huge = {
  推倒(k, { D }) {
    const S = k.stereo(D);
    // 冲击波一圈圈往外走：近的楼先倒、又大又近，远的后倒、又多又小又闷
    for (let i = 0; i < 90; i++) {
      const r = sqrt(k.rnd()),
        at = 0.01 + r * D * 0.72 + k.range(0, 0.05),
        near = 1 - r,
        f = glide(150, 900, k.rnd()) * (1 + 1.4 * r),
        side = k.range(-1, 1) * (0.5 + 0.5 * near),
        g = (0.14 + 0.86 * pow(near, 1.6)) * k.range(0.4, 1);
      S.add(
        k.strike(0.18, f, wood(k.range(0.7, 1.5) * (0.5 + near)), {
          contact: 0.2 + r * 0.5,
          grit: 0.7,
        }),
        at,
        1.1 * g,
        side,
      );
      if (i % 4 === 0)
        S.add(
          k.strike(0.05, f * k.range(3, 5), glass(0.05), { contact: 0.15, grit: 0.6 }),
          at + k.range(0.01, 0.05),
          0.13 * g,
          side,
        );
    }
    // 近处看得见的六栋，一栋一栋塌下来，越来越远
    [0.08, 0.17, 0.27, 0.38, 0.52, 0.68].forEach((at, i) => {
      const g = pow(10, -i / 10),
        side = (i % 2 ? 1 : -1) * (0.65 - i * 0.06);
      S.add(k.sat(k.thump(0.5, 150, 50, 0.03, 0.09, 0.002), 2.2), at, 1.5 * g, side * 0.4);
      S.add(
        k.sat(
          k.strike(
            0.4,
            k.range(180, 320),
            [
              [1, 1, 0.08],
              [1.7, 0.8, 0.055],
              [2.9, 0.7, 0.035],
              [5.3, 0.5, 0.018],
            ],
            { contact: 0.8, grit: 0.8 },
          ),
          1.8,
        ),
        at,
        1.3 * g,
        side,
      );
      S.duo(
        () =>
          k.env(
            k.bp(k.noise(0.25), (t) => glide(2600, 700, t / 0.15), 0.8),
            perc(0.003, 0.035),
          ),
        at,
        0.8 * g,
      );
    });
    // 冲击波自己：一堵空气墙先从脸上过去，再滚远；底下是碎砖乱石的沙
    S.duo(
      (s) =>
        k.env(
          k.bp(k.pink(D), (t) => glide(2600, 210, pow(t / (D * 0.8), 0.6)) * (1 + 0.06 * s), 0.8),
          (t) => smooth(t / 0.012) * exp(-t / 0.17),
        ),
      0,
      1.4,
      1,
    );
    S.duo(
      () => {
        const grit = k.lp(k.noise(D), 90),
          x = k.bp(k.noise(D), (t) => glide(3400, 1100, t / D), 0.9);
        return k.render(
          D,
          (t, i) => x[i] * smooth(t / 0.08) * exp(-t / (D * 0.3)) * (0.2 + 6 * abs(grit[i])),
        );
      },
      0.02,
      0.5,
      1,
    );
    // 海报上的大字翻着从头顶飞过去
    [
      [0.1, -1],
      [0.17, 1],
      [0.27, 1],
      [0.36, -1],
    ].forEach(([at, side], i) => {
      const flip = 17 + i * 4,
        x = k.render(
          0.5,
          (t) => (k.rnd() * 2 - 1) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(2 * PI * flip * t), 2)),
        );
      S.join(
        k.pass(k.sum(k.bp(x, 520 + i * 110, 1.3), k.scale(k.bp(x, 1900, 1), 0.6)), {
          at: 0.25,
          speed: 34,
          near: 2.2,
          side,
        }),
        at - 0.25,
        1.1,
      );
    });
    S.verb(0.3, { time: 1.1, damp: 3600, pre: 0.02, size: 1.3, low: 220 });
    return [S, { low: 0.8, air: 1.2, loud: 0.21, tail: 0.25 }];
  },
  真空(k, { D }) {
    const S = k.stereo(D),
      gone = 0.27;
    // 一脚蹬出去：先是一声最响的风，然后空气没了，声音跟着没了
    slam(k, S, 0, { size: 0.8, tone: 0.95, long: 0.6 });
    const shut = (t) => glide(9500, 90, pow(clamp(t / gone), 0.75));
    S.each((c) => k.lp(c, shut));
    S.duo(
      (s) =>
        k.env(
          k.lp(
            k.hp(k.sum(k.scale(k.pink(D), 2), k.scale(k.noise(D), 0.35)), 160),
            (t) => shut(t) * (1 + s * 0.08),
            1.6,
          ),
          (t) => smooth(t / 0.006) * exp(-t / 0.14),
        ),
      0,
      1.1,
      1,
    );
    S.duo(
      (s) =>
        k.env(
          k.lp(
            k.stack(D, (t) => note(12) * (1 + 0.004 * s) * pow(2, -2.2 * smooth(t / 0.4)), 4, 20),
            shut,
            1.4,
          ),
          (t) => smooth(t / 0.01) * exp(-t / 0.13),
        ),
      0,
      0.3,
    );
    // 剩下的：耳朵自己的一点细响，和骨头里传来的低低一声，很轻
    const after = (t) => smooth((t - gone * 0.8) / 0.12);
    [
      [43, -0.8],
      [50, 0.8],
    ].forEach(([n, pan], i) =>
      S.add(
        k.env(
          k.sine(D, note(n) * (1 + 0.0007 * i)),
          (t) => after(t) * (0.8 + 0.2 * sin(2 * PI * (3 + i) * t)),
        ),
        0,
        0.06,
        pan,
      ),
    );
    S.duo(() => k.env(k.bp(k.noise(D), 7800, 2), after), 0, 0.025);
    S.add(k.sat(k.env(k.sine(D, note(-17)), after), 1.8), 0, 0.09);
    return [S, { low: 0.55, air: 1.1, loud: 0.26, tail: 0.15 }];
  },
  日食(k, { D }) {
    const S = k.stereo(D),
      hit = ECLIPSE,
      end = D - 0.03;
    // 每拍又亮一下（0.375 秒）
    const beat = (t) => (t < hit ? 0 : exp(-((t - hit) % 0.375) / 0.13));
    const dark = (t) =>
      (t < hit ? 0.5 * pow(t / hit, 2.4) : 0.72 + 0.28 * beat(t)) * smooth((end - t) / 0.012);
    // 太阳灭了：很低的一声锣，和一直在的低鸣。C 和 G 两个音慢慢打架
    S.add(
      k.strike(
        D,
        note(-17),
        [
          [1, 1, 0.7],
          [1.49, 0.6, 0.5],
          [2.02, 0.7, 0.42],
          [2.97, 0.5, 0.3],
          [4.1, 0.35, 0.2],
          [5.6, 0.2, 0.12],
        ],
        { contact: 2.2, grit: 0.1 },
      ),
      hit,
      0.9,
    );
    S.add(k.sat(k.thump(0.6, 110, 40, 0.05, 0.2, 0.0015), 2.2), hit, 0.75);
    S.add(k.tick(1700, 0.7, 0.006), hit, 6);
    S.add(k.strike(0.2, 230, wood(1.4), { contact: 0.4, grit: 0.5 }), hit, 5);
    S.duo(
      (s) =>
        k.env(
          k.sat(
            k.lp(
              k.sum(
                k.stack(D, note(-17) * (1 + 0.004 * s), 4, 14),
                k.scale(k.stack(D, note(-10) * (1 - 0.003 * s), 3, 12), 0.7),
              ),
              (t) => 400 + 1400 * dark(t),
              1.6,
            ),
            2,
          ),
          dark,
        ),
      0,
      0.42,
      0.7,
    );
    // 日冕：一圈极细极高的玻璃光，左右各自闪
    [38, 43, 50, 55, 62].forEach((n, i) =>
      S.duo(
        (s) =>
          k.env(
            k.sine(D, note(n) * (1 + s * 0.0011 * (1 + i * 0.3))),
            (t) => dark(t) * (0.6 + 0.4 * sin(2 * PI * (4.3 + i * 1.7) * t + i + s)),
          ),
        0,
        [0.22, 0.33, 0.286, 0.176, 0.077][i],
        1,
      ),
    );
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(D), (t) => 6800 + 2600 * beat(t), 3),
          (t) => dark(t) * dark(t),
        ),
      0,
      0.4,
      1,
    );
    [0, 0.375].forEach((late, i) =>
      [43, 50, 55].forEach((n, j) =>
        S.add(
          k.strike(0.6, note(n), glass(0.4), { contact: 0.6, grit: 0 }),
          hit + late + j * 0.008,
          0.16 + i * 0.04,
          (j - 1) * 0.8,
        ),
      ),
    );
    S.verb(0.3, { time: 1.4, damp: 9500, pre: 0.01, size: 1.35, low: 260 });
    S.each((c) => k.env(c, (t) => smooth((end + 0.004 - t) / 0.016)));
    return [S, { low: 0.24, air: 0.9, loud: 0.25, tail: 0.004 }];
  },
};
