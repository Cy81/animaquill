// 一两千张画面：时间轴上一个个点亮、飞起来卷成风暴、各就各位、严丝合缝。
import { clamp, glide, mixTo, perc, smooth } from "./dsp.js";
import { slam } from "./hits.js";
import { bar, glass, metal, note, penta, wood } from "./tune.js";
const { exp, sin, PI, pow, max, sqrt } = Math;

/** 播放头扫过每个镜头开头的时刻：扫一遍 0.535 秒，先慢后快再慢（deliver 的 desk.js）。 */
const STARTS = [0, 1.5, 3, 6, 9, 12, 15, 18, 24, 30].map((from) => {
  const x = from / 33;
  return { x, at: 0.535 * (x < 0.5 ? sqrt(x / 2) : 1 - sqrt((1 - x) / 2)) };
});
/** 一张硬卡纸在风里抖：一下一下的，抖得快慢不匀。 */
const flap = (k, sec, rate, f) => {
  let p = k.rnd();
  const grain = k.noise(sec),
    x = k.sum(k.bp(grain, f, 1.3), k.scale(k.bp(grain, f * 3.1, 1), 0.5)),
    slow = k.lp(k.noise(sec), 12);
  return k.render(sec, (t, i) => {
    p += (rate * (1 + 3 * slow[i])) / k.rate;
    const u = p % 1;
    return x[i] * (0.16 + 1.5 * exp(-u * 7) * (1 - exp(-u * 45)));
  });
};
/** 风暴里从脸旁边擦过去的几张：[声音里第几秒, 往哪边走, 多近]。 */
export const NEAR = [
  [0.25, -1, 1.2],
  [0.36, 1, 0.85],
  [0.47, -1, 0.95],
  [0.58, 1, 1.2],
  [0.7, 1, 0.8],
  [0.82, -1, 1.1],
  [0.92, 1, 1.2],
];
/** 卡片落进格子：“咔”。 */
const clack = (k, f, hard = 1) =>
  k.sum(
    k.strike(0.09, f, wood(0.55), { contact: 0.22, grit: 0.4 }),
    k.scale(k.strike(0.06, f * 4.3, metal(0.05), { contact: 0.12, grit: 0.4 }), 0.3 * hard),
  );

export const cards = {
  点名(k, { D }) {
    const S = k.stereo(D);
    // 播放头扫过去的一声细响，经过一段亮一段，音往上走
    S.add(
      k.env(
        k.sum(
          k.bp(k.noise(0.56), (t) => 900 + 3600 * sin(PI * clamp(t / 0.535)), 2),
          k.scale(
            k.sine(0.56, (t) => glide(420, 1250, t / 0.535)),
            0.12,
          ),
        ),
        (t) => 0.4 * pow(sin(PI * clamp(t / 0.535)), 0.7),
      ),
      0,
      0.7,
      (t) => mixTo(-0.7, 0.7, t / 0.535),
    );
    STARTS.forEach(({ x, at }, i) => {
      const pan = mixTo(-0.7, 0.7, x);
      S.add(
        k.strike(0.4, penta(8 + i), bar(0.32), { contact: 0.4, grit: 0.1 }),
        at,
        0.55 + i * 0.03,
        pan,
      );
      S.add(k.strike(0.3, penta(13 + i), glass(0.16), { contact: 0.25, grit: 0.1 }), at, 0.2, pan);
      S.add(k.tick(3600, 1, 0.0018), at, 0.55, pan);
    });
    S.verb(0.18, { time: 0.5, damp: 8000, size: 0.6, low: 350 });
    return [S, { air: 1.6, loud: 0.16, tail: 0.1 }];
  },
  纸片风暴(k, { D }) {
    const S = k.stereo(D),
      full = (t) =>
        smooth(t / 0.3) *
        (1 - 0.9 * smooth((t - D * 0.52) / (D * 0.33))) *
        smooth((D - t) / (D * 0.12));
    // 起飞：一整副牌从桌上被掀起来，越来越密，从右到左
    for (let t = 0, gap = 0.016; t < 0.29; t += gap, gap = max(0.0028, gap * 0.94))
      S.add(
        k.env(k.bp(k.noise(0.03), k.range(1100, 2700) * (1 + t), 1.2), perc(0.0006, 0.005)),
        t,
        k.range(0.7, 1.3),
        mixTo(0.7, -0.7, t / 0.29) + k.range(-0.25, 0.25),
      );
    S.duo(
      (s) =>
        k.env(
          k.bp(k.pink(0.5), (t) => glide(300, 2200, t / 0.22) * (1 + 0.06 * s), 1),
          (t) => smooth(t / 0.14) * exp(-max(0, t - 0.14) / 0.1),
        ),
      0,
      1.6,
      1,
    );
    // 风暴的身体：两团风绕着头转，转得一会儿紧一会儿松
    for (const half of [0, 0.5]) {
      const turn = (t) => half + 1.5 * t + 0.5 * t * t,
        near = (t) => 0.6 + 0.4 * sin(2 * PI * turn(t));
      S.add(
        k.env(
          k.sum(
            k.scale(
              k.bp(k.pink(D), (t) => (380 + 420 * full(t)) * (0.7 + 0.6 * near(t)), 1.5),
              2.4,
            ),
            k.scale(
              k.bp(k.noise(D), (t) => 2300 + 2600 * near(t), 1.1),
              0.24,
            ),
          ),
          (t) => full(t) * near(t),
        ),
        0,
        0.2,
        (t) => 0.95 * Math.cos(2 * PI * turn(t)),
      );
    }
    // 远处：几十张纸一起抖
    for (let i = 0; i < 46; i++) {
      const at = 0.12 + (D - 0.6) * k.rnd(),
        sec = k.range(0.25, 0.5);
      S.add(
        k.env(
          flap(k, sec, k.range(16, 34), k.range(900, 2600)),
          (t) => sin((PI * t) / sec) * full(at + t),
        ),
        at,
        k.range(0.1, 0.25),
        k.range(-1, 1),
      );
    }
    // 远处的都闷一点，近处的才一张张分得清
    S.each((c) => k.lp(c, 7000));
    // 擦着脸过去的，一张是一张：先听见它来，到耳边一声“唰”，音高一下掉下去，换到另一边。时刻对着画面里最近的那几张
    NEAR.forEach(([at, side, close]) => {
      const sec = 0.4,
        mid = 0.2,
        f = k.range(560, 900) / close;
      const x = k.sum(
        flap(k, sec, k.range(30, 44), f * 1.7),
        k.scale(k.bp(k.noise(sec), f * 1.3, 2.4), 1.1),
        k.scale(k.bp(k.noise(sec), f * 4.2, 1.6), 0.5),
      );
      S.join(
        k.pass(x, { at: mid, speed: 46 + 9 * close, near: 1.7 / close, side }),
        at - mid,
        1.5 * close,
      );
    });
    S.verb(0.14, { time: 0.7, damp: 6000, size: 1.1, low: 260 });
    return [S, { low: 0.4, air: 0.9, loud: 0.19, tail: 0.2 }];
  },
  归队(k, { D }) {
    const S = k.stereo(D + 0.2),
      beat = 0.09375,
      slots = Math.floor(D / beat + 1e-6);
    // 每十六分音符一格。一开始各落各的，越往后越齐，最后几格是整整齐齐的“咔、咔、咔”，落在最后那一下
    for (let j = slots; j >= 0; j--) {
      const x = 1 - j / slots,
        loose = 0.05 * pow(1 - x, 1.8),
        many = Math.round(mixTo(16, 7, x)),
        tones = [10, 17, 22];
      for (let i = 0; i < many; i++) {
        const own = glide(420, 1500, k.rnd()),
          tune = note(tones[i % 3] + 12),
          f = own * pow(tune / own, smooth((x - 0.25) / 0.6)),
          at = D - j * beat + loose * k.range(-1, 1);
        S.add(
          clack(k, f, 0.5 + x),
          max(0, at),
          (j ? 0.3 + 0.4 * x : 0.26) * k.range(0.7, 1),
          k.range(-1, 1) * (1 - 0.6 * x),
        );
      }
      if (x > 0.4) {
        S.add(k.tick(2900, 0.8, 0.0022), D - j * beat, (j ? 2.2 : 0.8) * (x - 0.3));
        S.add(k.thump(0.12, 210, 105, 0.01, 0.02), D - j * beat, (j ? 1.1 : 0.5) * (x - 0.35));
      }
    }
    S.verb(0.12, { time: 0.3, damp: 6500, size: 0.6, low: 350 });
    return [S, { air: 1.6, loud: 0.21, tail: 0.06 }];
  },
  拼成(k, { D }) {
    const S = k.stereo(D);
    // 严丝合缝：一声锁扣，所有音一起停在 E♭ 大和弦上
    S.add(k.strike(0.2, 620, metal(0.12), { contact: 0.12, grit: 0.4 }), 0, 0.6);
    S.add(k.strike(0.2, 230, wood(0.9), { contact: 0.35, grit: 0.4 }), 0, 1);
    S.add(k.tick(2700, 0.8, 0.0028), 0, 1.1);
    const hold = (t) => perc(0.002, 0.34)(t) * smooth((D - 0.02 - t) / 0.03);
    [10, 17, 22, 26, 29, 34, 38, 41].forEach((n, i) => {
      const pan = (i % 2 ? 1 : -1) * i * 0.12;
      S.add(
        k.env(k.strike(D, note(n), glass(0.8), { contact: 0.4, grit: 0.05 }), hold),
        0,
        0.24 - i * 0.014,
        pan,
      );
      if (i < 6)
        S.duo(
          (s) =>
            k.env(
              k.lp(
                k.stack(D, note(n) * (1 + 0.002 * s), 3, 9),
                (t) => 900 + 6500 * exp(-t / 0.09),
                1.2,
              ),
              hold,
            ),
          0,
          0.1,
          0.9,
        );
    });
    S.verb(0.22, { time: 0.8, damp: 9000, size: 0.9, low: 320 });
    S.each((c) => k.env(c, (t) => smooth((D - 0.004 - t) / 0.03)));
    return [S, { air: 1.6, loud: 0.21, tail: 0.01 }];
  },
  合拢(k, { D }) {
    const S = k.stereo(D + 0.5),
      x = (t) => clamp(t / D);
    // 前后几十米的卡片一起扑到一个平面上：风往前压，最后一瞬间全部拍平
    S.duo(
      (s) =>
        k.env(
          k.bp(
            k.sum(k.scale(k.pink(D), 2), k.scale(k.noise(D), 0.5)),
            (t) => glide(400, 4200, pow(x(t), 1.6)) * (1 + 0.05 * s),
            1.3,
          ),
          (t) => pow(x(t), 2.6) * smooth((D - 0.004 - t) / 0.006),
        ),
      0,
      1.3,
      1,
    );
    for (let i = 0; i < 60; i++)
      S.add(
        k.env(k.bp(k.noise(0.02), k.range(1300, 4200), 1.3), perc(0.0005, 0.004)),
        D * pow(k.rnd(), 0.45),
        0.4,
        k.range(-1, 1),
      );
    slam(k, S, D, { size: 0.8, tone: 1.1, long: 0.45 });
    // 一副巨大的牌在桌上磕齐
    for (const [late, g] of [
      [0, 1],
      [0.0035, 0.7],
      [0.008, 0.45],
    ]) {
      S.add(
        k.strike(0.2, 300 + late * 9000, wood(1), { contact: 0.3, grit: 0.6 }),
        D + late,
        0.9 * g,
      );
      S.duo(() => k.env(k.bp(k.noise(0.06), 2400, 0.7), perc(0.0004, 0.007)), D + late, 1.2 * g);
    }
    S.verb(0.24, { time: 0.6, damp: 5500, size: 0.9, low: 240 });
    return [S, { low: 0.35, air: 1.2, loud: 0.26, tail: 0.15 }];
  },
  纸片散开(k, { D }) {
    const S = k.stereo(D);
    // 标砸实的一瞬间，外面一层纸片全被震飞，迎着耳朵散开，很快就远了
    for (let i = 0; i < 26; i++)
      S.join(
        k.pass(flap(k, 0.4, k.range(26, 50), k.range(900, 2400)), {
          at: 0.03 + 0.09 * k.rnd(),
          speed: k.range(28, 60),
          near: 1.8,
          side: i % 2 ? 1 : -1,
        }),
        0.01 + 0.16 * pow(k.rnd(), 1.5),
        k.range(0.4, 1),
      );
    S.each((c) => k.env(c, (t) => smooth(t / 0.012) * exp(-t / (D * 0.3))));
    S.verb(0.3, { time: 0.9, damp: 7500, size: 1.1, low: 350 });
    return [S, { air: 1.2, loud: 0.15, tail: 0.2 }];
  },
};
