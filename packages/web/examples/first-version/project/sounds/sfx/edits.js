// “还能改吗”：换字体、一摞画面、换材质、种花、石碑、太阳、鸟群、入夜、点灯、摘星。
import { clamp, glide, mixTo, perc, smooth } from "./dsp.js";
import { COUNTUP } from "./timing.js";
import { bar, glass, metal, note, penta, wood } from "./tune.js";
const { exp, sin, PI, pow, max, abs, sqrt } = Math;

/** 一摞大概多少张。 */
const frames = 132;
/** 一对翅膀扑几下。 */
const wings = (k, sec, rate, f) => {
  let p = k.rnd();
  const x = k.bp(k.noise(sec), f, 1.2);
  return k.render(sec, (t, i) => {
    p += rate / k.rate;
    const u = p % 1;
    return x[i] * smooth(u / 0.12) * exp(-u * 5);
  });
};

const faces = [
  (k, S) => {
    S.add(k.strike(0.2, 1420, metal(0.12), { contact: 0.14, grit: 0.4 }), 0, 0.8, -0.2);
    S.add(k.strike(0.2, 1010, metal(0.1), { contact: 0.16, grit: 0.4 }), 0.012, 0.5, 0.3);
    S.add(k.strike(0.1, 300, wood(0.8), { contact: 0.3, grit: 0.5 }), 0, 1);
  }, // 宋体：一盘铅字磕到位
  (k, S) => {
    const rough = k.lp(k.noise(0.16), 200);
    S.duo(
      () => {
        const x = k.bp(k.noise(0.16), (t) => glide(3600, 900, t / 0.1), 1.2);
        return k.render(
          0.16,
          (t, i) => x[i] * (0.6 + 4 * abs(rough[i])) * smooth(t / 0.008) * exp(-t / 0.034),
        );
      },
      0,
      1.8,
      0.6,
    );
    S.add(k.drop(0.1, 260, 0.4, 0.024), 0, 0.7);
  }, // 毛笔
  (k, S) => {
    S.add(
      k.env(
        k.bp(k.noise(0.12), (t) => glide(1600, 7200, t / 0.045), 2),
        perc(0.004, 0.02),
      ),
      0,
      1.7,
      (t) => -0.9 + 22 * t,
    );
    S.add(k.strike(0.1, 820, wood(0.5), { contact: 0.16, grit: 0.4 }), 0, 0.9);
  }, // 斜的，带风
  (k, S) => {
    S.add(
      k.env(
        k.sine(0.14, (t) => 320 + 520 * (1 - exp(-t / 0.016))),
        perc(0.002, 0.03),
      ),
      0,
      1,
    );
    S.add(k.tick(2500, 0.9, 0.002), 0, 0.7);
  }, // 漫画：“啵”
  (k, S) => {
    S.add(k.strike(0.2, 250, wood(1.2), { contact: 0.4, grit: 0.5 }), 0, 1.3);
    S.add(k.sat(k.thump(0.2, 190, 84, 0.012, 0.035), 2), 0, 0.8);
    S.add(k.tick(2900, 0.8, 0.003), 0, 1);
  }, // 回到黑体：最实的一下
];
const stuffs = [
  (k, S) => {
    // 丝绸：一整匹抖开
    let p = 0;
    const ripple = k.render(0.8, (t) => {
      p += glide(26, 9, t / 0.4) / k.rate;
      return 0.35 + 0.65 * pow(0.5 + 0.5 * sin(2 * PI * p), 2);
    });
    S.duo(
      (s) => {
        const x = k.bp(k.noise(0.8), (t) => glide(5200, 1500, t / 0.35) * (1 + 0.07 * s), 0.9);
        return k.render(0.8, (t, i) => x[i] * ripple[i] * smooth(t / 0.006) * exp(-t / 0.11));
      },
      0,
      1.9,
      1,
    );
    S.duo(
      () =>
        k.env(
          k.bp(k.pink(0.5), (t) => glide(900, 260, t / 0.25), 1),
          perc(0.006, 0.07),
        ),
      0,
      1.5,
    );
  },
  (k, S) => {
    // 霓虹：灯管“滋滋”两下才亮，嗡嗡地响着
    const lit = (t) =>
      (t < 0.022 ? 1 : t < 0.05 ? 0.08 : t < 0.075 ? 0.9 : t < 0.1 ? 0.15 : 0.6) *
      exp(-max(0, t - 0.1) / 0.17);
    S.duo((s) => k.env(k.hp(k.stack(0.8, 100 * (1 + 0.005 * s), 4, 16), 900), lit), 0, 1.1, 0.8);
    S.duo(() => k.env(k.bp(k.noise(0.4), 5200, 1), (t) => lit(t) * exp(-t / 0.05)), 0, 0.9);
    for (const at of [0, 0.05, 0.1])
      S.add(k.strike(0.3, 2700, glass(0.12), { contact: 0.12, grit: 0.4 }), at, 0.6, 0.4 - at * 8);
  },
  (k, S) => {
    // 鎏金：石头上敲金子
    S.add(k.strike(0.4, 190, wood(1.6), { contact: 0.5, grit: 0.5 }), 0, 1.2);
    for (const [n, pan] of [
      [24, -0.6],
      [31, 0.5],
      [36, 0],
    ])
      S.duo(
        (s) => k.strike(1, note(n) * (1 + 0.0016 * s), metal(1.1), { contact: 0.24, grit: 0.15 }),
        0.003,
        0.3 + pan * 0.02,
      );
    for (let i = 0; i < 16; i++)
      S.add(
        k.strike(0.2, k.range(4200, 9000), glass(0.12), { contact: 0.08 }),
        0.02 + 0.3 * k.rnd(),
        0.13 * k.rnd(),
        k.range(-1, 1),
      ); // 金粉
  },
];

export const edits = {
  换字体(k, { seed }) {
    const S = k.stereo(0.3);
    faces[(((seed - 1) % 5) + 5) % 5](k, S);
    S.verb(0.16, { time: 0.25, damp: 6500, size: 0.45, low: 300 });
    return [S, { loud: 0.2, tail: 0.04 }];
  },
  成摞(k, { D }) {
    // 一张纸往深处拉成一百多张：“唰啦啦啦”，从近到远，越来越小、越来越高
    const S = k.stereo(D + 0.15);
    for (let i = 0; i < frames; i++) {
      const x = i / frames,
        at = D * (1 - pow(1 - x, 0.45)),
        side = mixTo(-0.35, 0.8, x);
      S.add(
        k.strike(
          0.04,
          glide(620, 2600, x) * k.range(0.96, 1.04),
          [
            [1, 1, 0.006],
            [2.7, 0.6, 0.004],
            [5.1, 0.4, 0.002],
          ],
          { contact: 0.14, grit: 0.7 },
        ),
        at,
        0.9 * pow(1 - x, 1.1) + 0.05,
        side,
      );
    }
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D), (t) => glide(900, 5200, t / D) * (1 + 0.05 * s), 1.2),
          (t) => smooth(t / 0.02) * exp(-t / (D * 0.3)),
        ),
      0,
      0.8,
      1,
    );
    S.add(k.sat(k.thump(0.3, 170, 60, 0.02, 0.07), 2), 0, 0.9);
    S.add(k.tick(2800, 0.7, 0.003), 0, 1);
    S.verb(0.3, { time: 0.8, damp: 8000, size: 1, low: 320 });
    return [S, { low: 0.3, loud: 0.21, tail: 0.15 }];
  },
  走帧(k, { D, seed }) {
    // 一道光一张一张扫过去：每过一张响一粒，合起来是一个滑上去的音；种子 2 是这一摞正弯着，音也跟着弯
    const S = k.stereo(D + 0.1),
      ease = (x) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
    for (let i = 0; i < 66; i++) {
      const x = (i + 0.5) / 66,
        at = D * (x < 0.5 ? sqrt(x / 2) : 1 - sqrt((1 - x) / 2)),
        bend = seed % 2 ? 0 : 5 * sin(2 * PI * 1.6 * x);
      S.add(
        k.strike(0.12, note(24 + 12 * x + bend), glass(0.09), { contact: 0.2, grit: 0.2 }),
        at,
        0.35 + 0.4 * sin(PI * x),
        mixTo(0.8, -0.4, x),
      );
      S.add(k.tick(5200, 1.4, 0.0009), at, 0.3, mixTo(0.8, -0.4, x));
    }
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D), (t) => glide(1400, 4200, ease(clamp(t / D))) * (1 + 0.04 * s), 4),
          (t) => pow(sin(PI * clamp(t / D)), 0.8),
        ),
      0,
      0.7,
    );
    S.verb(0.24, { time: 0.6, damp: 9000, size: 0.8, low: 400 });
    return [S, { air: 0.6, loud: 0.13, tail: 0.08 }];
  },
  材质(k, { seed }) {
    const S = k.stereo(1.1),
      n = (((seed - 1) % 3) + 3) % 3,
      up = [0, 3, 5][n];
    stuffs[n](k, S);
    // 三种都带同一把和弦，一次比一次高
    [12, 19, 24, 31].forEach((m, i) =>
      S.duo(
        (s) =>
          k.env(
            k.lp(
              k.stack(0.6, note(m + up) * (1 + 0.002 * s), 3, 10),
              (t) => 500 + 5200 * exp(-t / 0.06),
              1.2,
            ),
            perc(0.003, 0.11),
          ),
        0,
        0.17 - i * 0.02,
        0.8,
      ),
    );
    S.add(k.tick(3300, 0.8, 0.0025), 0, 1);
    S.add(k.sat(k.thump(0.2, 180, 72, 0.016, 0.05), 2), 0, 0.7);
    S.verb(0.26, { time: 0.8, damp: 8000, size: 0.9, low: 300 });
    return [S, { low: 0.35, loud: 0.21, tail: 0.25 }];
  },
  开花(k, { seed }) {
    // AI 点一下，开一朵：花瓣“噗”地撑开，里面一颗玻璃音，一朵比一朵高
    const S = k.stereo(0.6),
      f = penta(9 + ((seed * 3) % 9)),
      side = ((seed * 7) % 11) / 5.5 - 1;
    for (let i = 0; i < 6; i++)
      S.add(
        k.env(k.bp(k.noise(0.05), k.range(900, 2600) * (1 + i * 0.12), 1.4), perc(0.004, 0.009)),
        i * 0.011,
        0.8 - i * 0.1,
        side * 0.5 + k.range(-0.3, 0.3),
      );
    S.add(
      k.env(
        k.sine(0.12, (t) => f * 0.5 * (0.7 + 0.3 * smooth(t / 0.03))),
        perc(0.003, 0.03),
      ),
      0,
      0.7,
      side * 0.4,
    );
    S.add(k.strike(0.5, f, glass(0.3), { contact: 0.4, grit: 0 }), 0.006, 0.4, side * 0.6);
    S.verb(0.25, { time: 0.6, damp: 8500, size: 0.7, low: 400 });
    return [S, { air: 1.6, loud: 0.13, tail: 0.15 }];
  },
  立碑(k, { D }) {
    // 四行字从纸面上立起来：石头磨着起身，最近的先站稳，一块接一块“咚”，最后一块落在 D
    const S = k.stereo(D + 0.5);
    [0.105, 0.07, 0.035, 0].forEach((late, i) => {
      const at = D - late,
        near = 1 - i * 0.2;
      S.add(
        k.sat(
          k.strike(
            0.5,
            96 + i * 22,
            [
              [1, 1, 0.1],
              [1.6, 0.8, 0.075],
              [2.7, 0.75, 0.05],
              [4.6, 0.6, 0.03],
              [8.1, 0.4, 0.015],
            ],
            { contact: 0.7, grit: 0.7 },
          ),
          2.2,
        ),
        at,
        near,
        (i % 2 ? 0.35 : -0.35) * (i + 1) * 0.5,
      );
      S.add(k.tick(1700, 0.7, 0.004), at, 1.2 * near);
    });
    S.duo(
      (s) => {
        const rough = k.lp(k.noise(D), 40),
          x = k.bp(k.noise(D), (t) => glide(420, 1300, t / D) * (1 + 0.06 * s), 1.4);
        return k.render(
          D,
          (t, i) => x[i] * pow(t / D, 1.4) * smooth((D - t) / 0.02) * (0.2 + 9 * abs(rough[i])),
        );
      },
      0,
      1,
      0.9,
    );
    S.verb(0.34, { time: 1.1, damp: 4200, pre: 0.012, size: 1.2, low: 180 });
    return [S, { low: 0.4, loud: 0.22, tail: 0.25 }];
  },
  天光(k, { seed }) {
    // 太阳走到一个关键帧：菱形“嗒”地打下，整片天换一把和弦：清晨、正午、黄昏。后面一串小点，一格一格画出它走的路
    const S = k.stereo(1),
      n = (((seed - 1) % 3) + 3) % 3,
      chord = [
        [8, 15, 24, 27],
        [12, 20, 27, 31],
        [5, 13, 20, 24],
      ][n],
      bright = [3800, 7500, 2600][n];
    chord.forEach((m, i) =>
      S.duo(
        (s) =>
          k.env(
            k.lp(
              k.stack(0.9, note(m) * (1 + 0.0022 * s), 4, 11),
              (t) => 420 + bright * smooth(t / 0.03) * exp(-t / 0.2),
              1,
            ),
            (t) => smooth(t / 0.012) * exp(-t / 0.24),
          ),
        0,
        0.2 - i * 0.02,
        0.9,
      ),
    );
    S.add(k.strike(0.2, 1480, metal(0.09), { contact: 0.14, grit: 0.3 }), 0, 0.7);
    S.add(k.strike(0.2, 360, wood(0.6), { contact: 0.35 }), 0, 1);
    S.add(k.tick(4400, 1, 0.0015), 0, 0.7);
    for (let i = 1; i < 12; i++)
      S.add(
        k.strike(0.05, penta(18 + ((n === 1 ? 12 - i : i) % 13)), glass(0.03), { contact: 0.12 }),
        i / 32,
        0.24,
        mixTo(-0.7 + n * 0.5, -0.2 + n * 0.5, i / 12),
      );
    S.verb(0.36, { time: 1.2, damp: 8500, size: 1.1, low: 280 });
    return [S, { low: 0.4, loud: 0.17, tail: 0.3 }];
  },
  日出(k, { D }) {
    // 句号被拎起来，纸倒下去，天亮了：一口很暖的气从低处升上来
    const S = k.stereo(D + 0.3),
      up = (t) => smooth(t / D);
    [0, 7, 15, 19, 24].forEach((m, i) =>
      S.duo(
        (s) =>
          k.env(
            k.lp(
              k.stack(
                D + 0.3,
                (t) => note(m) * (1 + 0.003 * s) * pow(2, -0.5 * (1 - up(t)) ** 2),
                4,
                14,
              ),
              (t) => 260 + 4200 * pow(up(t), 1.6),
              1.1,
            ),
            (t) => pow(up(t), 1.3) * exp(-max(0, t - D) / 0.09),
          ),
        0,
        0.2 - i * 0.02,
        0.9,
      ),
    );
    S.duo(
      (s) =>
        k.env(
          k.bp(k.pink(D + 0.2), (t) => glide(260, 2600, up(t)) * (1 + 0.05 * s), 0.9),
          (t) => smooth(t / 0.05) * exp(-max(0, t - D * 0.5) / 0.14),
        ),
      0,
      1.5,
      1,
    );
    S.add(
      k.env(
        k.sine(0.2, (t) => 300 + 480 * (1 - exp(-t / 0.02))),
        perc(0.003, 0.04),
      ),
      0,
      0.8,
    ); // 句号“啵”地离开纸面
    S.verb(0.36, { time: 1.2, damp: 8000, size: 1.2, low: 220 });
    return [S, { low: 0.4, loud: 0.19, tail: 0.25 }];
  },
  鸟群(k, { seed }) {
    // 数字往上滚，到拍点“哗”地多十倍。1 一小群，2 一大群，3 铺天盖地；4 是整群从头顶冲过去
    const n = clamp(seed, 1, 4),
      S = k.stereo(1.1),
      hit = COUNTUP;
    if (n < 4) {
      for (let i = 0; i < 14; i++) {
        const x = i / 14;
        S.add(k.tick(glide(2200, 4800, x), 1.6, 0.0012), hit * pow(x, 0.7), 0.4 + 0.3 * x);
      }
      S.add(k.strike(0.2, 300, wood(0.9), { contact: 0.3, grit: 0.5 }), hit, 1.4);
      S.add(k.sat(k.thump(0.3, 200, 70, 0.016, 0.05 + n * 0.015), 2), hit, 0.5 + 0.25 * n);
      S.add(k.tick(3000, 0.8, 0.003), hit, 1.1);
      const many = [14, 40, 110][n - 1];
      for (let i = 0; i < many; i++) {
        const u = pow(k.rnd(), 1.4),
          sec = k.range(0.12, 0.34);
        S.add(
          k.env(wings(k, sec, k.range(11, 19), k.range(900, 3000)), (t) => sin((PI * t) / sec)),
          hit + 0.5 * u,
          ((k.range(0.5, 1.1) * (1 - 0.6 * u)) / sqrt(many / 14)) * (0.7 + 0.25 * n),
          k.range(-1, 1),
        );
      }
      for (let i = 0; i < 3 + n * 3; i++) {
        const f = k.range(2100, 3700);
        S.add(
          k.env(
            k.sine(0.07, (t) => f * (1 + 0.35 * sin((PI * t) / 0.06))),
            (t) => smooth(t / 0.008) * smooth((0.06 - t) / 0.02),
          ),
          hit + 0.02 + 0.42 * k.rnd(),
          0.12,
          k.range(-0.9, 0.9),
        );
      }
    } else
      for (let i = 0; i < 34; i++) {
        const at = 0.12 + 0.34 * k.rnd();
        S.join(
          k.pass(
            k.sum(
              wings(k, 0.44, k.range(13, 22), k.range(700, 2200)),
              k.scale(k.bp(k.noise(0.44), k.range(500, 1100), 2), 0.25),
            ),
            { at: 0.2, speed: k.range(22, 40), near: k.range(1.4, 3.4), side: i % 2 ? 1 : -1 },
          ),
          at - 0.1,
          0.8,
        );
      }
    S.verb(0.24, { time: 0.9, damp: 6500, size: 1.1, low: 300 });
    return [S, { low: 0.35, loud: [0.17, 0.19, 0.22, 0.17][n - 1], tail: 0.25 }];
  },
  入夜(k, { D }) {
    // 太阳被一把拽进地平线：天光往下滑，D 那一刻“咚”地沉下去，世界凉下来
    const S = k.stereo(D + 0.6),
      x = (t) => clamp(t / D);
    [12, 19, 24].forEach((m, i) =>
      S.duo(
        (s) =>
          k.env(
            k.lp(
              k.stack(
                D + 0.2,
                (t) => note(m) * (1 + 0.003 * s) * pow(2, -1.6 * pow(x(t), 1.6)),
                4,
                16,
              ),
              (t) => glide(6000, 240, x(t)),
              1.4,
            ),
            (t) => smooth(t / 0.01) * exp(-max(0, t - D) / 0.05),
          ),
        0,
        0.3 - i * 0.04,
        0.9,
      ),
    );
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D + 0.1), (t) => glide(4200, 500, x(t)) * (1 + 0.05 * s), 1.1),
          (t) => pow(x(t), 0.7) * smooth((D + 0.02 - t) / 0.03),
        ),
      0,
      0.8,
      1,
    );
    S.add(k.sat(k.thump(0.6, 130, 44, 0.03, 0.13), 2.4), D, 1.2);
    S.add(k.tick(1300, 0.7, 0.006), D, 1.4);
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(0.5), 6200, 3),
          (t) => smooth(t / 0.12) * exp(-t / 0.2) * (0.6 + 0.4 * sin(2 * PI * 31 * t)),
        ),
      D,
      0.22,
      1,
    ); // 夜里的虫
    S.verb(0.34, { time: 1.2, damp: 5500, size: 1.2, low: 200 });
    return [S, { low: 0.45, loud: 0.22, tail: 0.3 }];
  },
  点灯(k, { seed }) {
    // 一点，一个字的窗户全亮：开关、灯丝、一颗音
    const S = k.stereo(0.7),
      f = penta(7 + ((seed * 2) % 9)),
      side = ((seed * 5) % 9) / 4.5 - 1;
    S.add(k.strike(0.08, 520, wood(0.5), { contact: 0.22, grit: 0.4 }), 0, 0.9, side * 0.3);
    S.add(k.tick(3900, 1.2, 0.0014), 0, 0.8, side * 0.4);
    for (let i = 0; i < 7; i++)
      S.add(
        k.tick(k.range(3000, 6500), 2, 0.0012),
        0.008 + i * 0.009,
        0.3 - i * 0.03,
        side * 0.4 + k.range(-0.4, 0.4),
      ); // 窗一扇一扇亮上去
    S.add(
      k.env(
        k.fm(0.5, f, 1, (t) => 0.7 * exp(-t / 0.04)),
        perc(0.003, 0.09),
      ),
      0.002,
      0.5,
      side * 0.5,
    );
    S.add(k.strike(0.5, f * 2, bar(0.3), { contact: 0.4 }), 0.002, 0.3, side * 0.5);
    S.verb(0.28, { time: 0.8, damp: 7500, size: 0.9, low: 350 });
    return [S, { air: 1.6, loud: 0.15, tail: 0.2 }];
  },
  摘星(k, { D }) {
    // 从天上摘下来，划一道细细的光，放回句号的位置（D）：全曲最清的一颗音
    const S = k.stereo(D + 0.9);
    S.add(k.strike(0.3, note(43), glass(0.2), { contact: 0.12 }), 0, 0.4, 0.4);
    S.add(k.tick(5200, 1.4, 0.0012), 0, 0.5, 0.4);
    for (let i = 0; i < 22; i++) {
      const x = i / 22;
      S.add(
        k.strike(0.15, note(46 - 15 * x) * k.range(0.995, 1.005), glass(0.07), { contact: 0.1 }),
        0.03 + (D - 0.05) * x,
        0.1 + 0.12 * x,
        mixTo(0.5, -0.1, x),
      );
    }
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D), (t) => glide(8200, 2600, t / D) * (1 + 0.03 * s), 5),
          (t) => pow(clamp(t / D), 1.5) * smooth((D - t) / 0.01),
        ),
      0,
      0.6,
    );
    [
      [31, 0],
      [24, 0.002],
      [36, 0.004],
      [43, 0.008],
    ].forEach(([n, at], i) =>
      S.duo(
        (s) => k.strike(0.9, note(n) * (1 + 0.001 * s), glass(0.8), { contact: 0.35, grit: 0 }),
        D + at,
        0.4 - i * 0.07,
        0.6,
      ),
    );
    S.add(k.strike(0.2, 280, wood(0.9), { contact: 0.5, grit: 0.3 }), D, 1);
    S.add(k.sat(k.thump(0.3, 160, 62, 0.02, 0.07), 1.8), D, 0.6);
    S.verb(0.4, { time: 1.4, damp: 9500, size: 1.2, low: 320 });
    return [S, { low: 0.4, loud: 0.2, tail: 0.3 }];
  },
};
