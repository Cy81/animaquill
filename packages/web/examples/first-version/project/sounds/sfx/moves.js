// 动的：呼啸、上扬、掠过、水、弹性。时长跟着片段走（D），落点都在注明的地方。
import { clamp, glide, perc, smooth, bump } from "./dsp.js";
import { BRAKE, CLACK } from "./timing.js";
import { glass, metal, note, penta, wood } from "./tune.js";
const { exp, sin, PI, pow, max, min } = Math;

/** 会呼吸的风：两层带通，一层身体一层空气，左右不一样。 */
const wind = (k, S, sec, at, gain, freq, loud, q = 1) => {
  S.duo(
    (s) =>
      k.env(
        k.bp(k.pink(sec), (t) => freq(t) * (1 + s * 0.05), q),
        loud,
      ),
    at,
    gain * 2.6,
    1,
  );
  S.duo(
    (s) =>
      k.env(
        k.bp(k.noise(sec), (t) => min(17000, freq(t) * 3.4 * (1 - s * 0.05)), 0.7),
        loud,
      ),
    at,
    gain * 0.42,
    1,
  );
};

export const moves = {
  拉开(k) {
    const S = k.stereo(1.7);
    // 弹开的一瞬间
    S.add(k.sat(k.thump(0.6, 210, 44, 0.03, 0.15), 2.3), 0, 1.05);
    S.add(k.tick(2300, 0.7, 0.004), 0, 1.3);
    // 从贴脸到很远：亮的一下子变暗、变宽，后面跟着整间屋子的空气
    wind(
      k,
      S,
      1.2,
      0,
      1,
      (t) => glide(3600, 260, pow(t / 0.62, 0.6)),
      (t) => smooth(t / 0.022) * exp(-t / 0.15),
    );
    wind(
      k,
      S,
      1.5,
      0.02,
      0.3,
      (t) => glide(420, 1500, t / 1.1),
      (t) => smooth(t / 0.16) * exp(-t / 0.42),
      0.7,
    );
    // 空间亮起来：四度、五度叠着的一层玻璃空气
    [0, 7, 12, 19, 26].forEach((n, i) =>
      S.add(
        k.env(
          k.lp(k.stack(1.5, note(n + 12), 3, 11), (t) => 500 + 3800 * exp(-t / 0.3)),
          (t) => smooth(t / 0.05) * exp(-t / 0.36),
        ),
        0.01 + i * 0.012,
        0.075,
        i / 2.2 - 0.9,
      ),
    );
    S.verb(0.5, { time: 1.5, damp: 6500, pre: 0.02, size: 1.25, low: 220 });
    return [S, { loud: 0.27, tail: 0.4 }];
  },
  扎进(k, { D }) {
    const S = k.stereo(D),
      end = D - 0.028,
      x = (t) => clamp(t / end);
    // 吸气：一直往上、越来越急，最后突然掐断，把安静留给那一砸。
    const swell = (t) => pow(x(t), 2.3) * (t < end ? 1 : max(0, 1 - (t - end) / 0.006));
    wind(k, S, D, 0, 0.9, (t) => glide(260, 5200, pow(x(t), 1.5)), swell, 1.7);
    S.duo(
      (s) =>
        k.env(
          k.hp(
            k.lp(
              k.stack(D, (t) => note(0) * pow(2, 2.4 * pow(x(t), 1.8)) * (1 + 0.004 * s), 5, 30),
              (t) => glide(420, 9000, x(t)),
              1.3,
            ),
            170,
          ),
          swell,
        ),
      0,
      0.5,
    );
    // 抖动越来越快
    let p = 0;
    const shake = k.render(D, (t) => {
      p += (2 * PI * glide(9, 46, x(t))) / k.rate;
      return 0.5 + 0.5 * sin(p);
    });
    const hiss = k.hp(k.noise(D), 5200);
    S.duo(
      () => k.render(D, (t, i) => hiss[i] * shake[i] * pow(x(t), 3) * (t < end ? 1 : 0)),
      0,
      0.34,
    );
    S.verb(0.16, { time: 0.4, size: 0.7, low: 300 });
    S.each((c) => k.env(c, (t) => (t < end ? 1 : max(0, 1 - (t - end) / 0.007))));
    return [S, { air: 0, loud: 0.27, tail: 0.003 }];
  },
  橡皮筋(k, { D }) {
    const S = k.stereo(D + 0.1),
      go = D * 0.44;
    // 绷紧：一格一格咬住又滑开，越绷越高
    let p = 0;
    const pull = k.render(go, (t) => {
      const f = glide(38, 165, pow(t / go, 1.3));
      p += f / k.rate;
      const u = p % 1;
      return exp(-u * 7) * (1 - exp(-u * 60));
    });
    S.add(
      k.env(
        k.sum(
          k.bp(pull, (t) => glide(480, 1250, t / go), 5),
          k.scale(
            k.bp(pull, (t) => glide(1300, 2900, t / go), 6),
            0.55,
          ),
        ),
        (t) => pow(t / go, 0.8) * min(1, (go - t) / 0.004),
      ),
      0,
      2.2,
    );
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(go), (t) => glide(1200, 3300, t / go), 1.5),
          (t) => 0.35 * pow(t / go, 2),
        ),
      0,
      0.8,
    );
    // 弹回来：抽的一下，再是绳子自己的振动，音高往下松
    S.add(k.tick(2700, 0.7, 0.0035), go, 1.7);
    S.add(k.sat(k.thump(0.3, 220, 68, 0.017, 0.06), 2), go, 0.95);
    wind(
      k,
      S,
      0.3,
      go - 0.012,
      0.7,
      (t) => glide(3800, 500, t / 0.14),
      (t) => smooth(t / 0.012) * exp(-t / 0.04),
    );
    const string = (t) =>
      131 * (1 + 0.42 * exp(-t / 0.045)) * (1 + 0.035 * exp(-t / 0.12) * sin(2 * PI * 17 * t));
    S.add(
      k.env(
        k.lp(
          k.sum(k.saw(0.5, string, 0), k.sine(0.5, string)),
          (t) => 320 + 3400 * exp(-t / 0.055),
          2,
        ),
        perc(0.002, 0.085),
      ),
      go,
      0.55,
      (t) => 0.4 * exp(-t / 0.1) * sin(2 * PI * 17 * t),
    );
    S.verb(0.17, { time: 0.45, size: 0.6, low: 260 });
    return [S, { loud: 0.22, tail: 0.12 }];
  },
  扫描(k, { D }) {
    const S = k.stereo(D + 0.25),
      y = (t) => clamp(t / D);
    // 一道光从上到下：一排窄窄的共鸣往下滑，扫过一行行字时细细地响
    const shape = (t) =>
      smooth(t / 0.03) * (t < D ? 0.65 + 0.35 * sin(PI * y(t)) : exp(-(t - D) / 0.05));
    S.duo(
      (s) =>
        k.env(
          k.sum(
            ...[1, 1.5, 2.01, 3.02].map((r, i) =>
              k.scale(
                k.bp(
                  k.noise(D + 0.2),
                  (t) => glide(3300, 620, smooth(y(t))) * r * (1 + 0.008 * s),
                  16,
                ),
                [1, 0.8, 0.6, 0.45][i],
              ),
            ),
          ),
          shape,
        ),
      0,
      2.4,
    );
    S.duo(
      (s) =>
        k.env(
          k.hp(
            k.lp(
              k.stack(D + 0.2, note(0) * (1 + 0.002 * s), 4, 12),
              (t) => glide(6500, 700, y(t)),
              1.5,
            ),
            300,
          ),
          shape,
        ),
      0,
      0.17,
    );
    const rows = Math.round(D / 0.021);
    for (let i = 0; i < rows; i++)
      S.add(
        k.strike(
          0.03,
          glide(6200, 1900, i / rows) * k.range(0.93, 1.07),
          [
            [1, 1, 0.0035],
            [1.7, 0.5, 0.002],
          ],
          { contact: 0.12 },
        ),
        (i / rows) * D + k.range(0, 0.006),
        k.range(0.1, 0.3),
        k.range(-0.8, 0.8),
      );
    S.verb(0.25, { time: 0.6, damp: 9000, size: 0.8, low: 400 });
    return [S, { air: 0, loud: 0.16, tail: 0.1 }];
  },
  收点(k, { D }) {
    const S = k.stereo(D + 0.06),
      x = (t) => clamp(t / D);
    // 整个世界被吸进一个点
    const swell = (t) => (t < D ? pow(x(t), 1.8) : 0);
    wind(k, S, D, 0, 1, (t) => glide(600, 7000, pow(x(t), 1.6)), swell, 2.2);
    S.add(
      k.env(
        k.sine(D, (t) => note(12) * pow(2, 3 * pow(x(t), 2))),
        swell,
      ),
      0,
      0.4,
    );
    S.add(
      k.strike(
        0.05,
        3400,
        [
          [1, 1, 0.004],
          [2.3, 0.5, 0.002],
        ],
        { contact: 0.15 },
      ),
      D - 0.001,
      0.9,
    );
    return [S, { air: 0, loud: 0.2, tail: 0.004 }];
  },
  街道冲刺(k, { D }) {
    const S = k.stereo(D + 0.1),
      step = 0.1875;
    // 迎面的风和路面的低频，两边的楼一栋一栋从耳边甩过去
    wind(
      k,
      S,
      D,
      0,
      0.5,
      (t) => glide(420, 1250, t / D),
      (t) => 0.4 + 0.6 * smooth(t / D),
      0.9,
    );
    S.add(
      k.sat(
        k.env(
          k.lp(k.pink(D), (t) => 110 + 90 * (t / D), 1.2),
          (t) => smooth(t / 0.03) * (0.6 + 0.4 * (t / D)),
        ),
        2.4,
      ),
      0,
      0.85,
    );
    const n = Math.floor(D / step);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1,
        sec = 0.5,
        at = 0.24;
      const body = k.sum(
        k.bp(k.noise(sec), 780 * k.range(0.85, 1.2), 1.2),
        k.scale(k.bp(k.noise(sec), 3200, 0.8), 0.55),
        k.scale(k.lp(k.stack(sec, 92 * k.range(0.9, 1.15), 3, 15), 900), 0.75),
      );
      S.join(k.pass(body, { at, speed: 95 + i * 6, near: 3.2, side }), (i + 1) * step - at, 0.85);
    }
    S.verb(0.16, { time: 0.5, damp: 5000, size: 0.9, low: 220 });
    return [S, { loud: 0.22, tail: 0.1 }];
  },
  光墙(k, { D, seed }) {
    const S = k.stereo(D),
      at = D * 0.5,
      side = seed % 2 ? 1 : -1;
    // 带电的一面墙从左到右扫过去：嗡鸣、电火花，经过时最响，随后音高沉下去
    const beat = (t) => 0.72 + 0.28 * sin(2 * PI * 100 * t);
    const hum = k.env(
      k.sat(
        k.sum(
          k.stack(D, note(-12), 4, 10),
          k.scale(k.stack(D, note(-5), 3, 12), 0.6),
          k.scale(k.stack(D, note(12), 3, 9), 0.4),
        ),
        1.6,
      ),
      beat,
    );
    const spark = k.render(D, () => (k.rnd() < 0.0035 ? (k.rnd() * 2 - 1) * 3.2 * k.rnd() : 0));
    const source = k.sum(
      k.scale(hum, 0.5),
      k.scale(k.bp(spark, 4300, 0.8), 2.2),
      k.scale(k.bp(k.noise(D), 6200, 0.8), 0.24),
    );
    S.join(k.pass(source, { at, speed: 34, near: 3.4, side }), 0, 1);
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(D), (t) => 500 + 4200 * bump(at, D * 0.12)(t), 0.9),
          bump(at, D * 0.11),
        ),
      0,
      0.55,
    );
    S.verb(0.2, { time: 0.7, damp: 6000, size: 0.9, low: 260 });
    S.each((c) => k.env(c, (t) => smooth(t / (D * 0.18))));
    return [S, { loud: 0.2, tail: D * 0.15 }];
  },
  涟漪(k, { seed }) {
    const S = k.stereo(1.8),
      low = 1 - ((seed - 1) % 7) * 0.05;
    // 一滴落进液态金属：深的一声“咚”，中间一个泡，金属的光慢慢荡开
    S.add(k.sat(k.thump(0.6, 215 * low, 72 * low, 0.022, 0.1, 0.003), 1.6), 0, 0.7);
    S.add(k.drop(0.3, 410 * low, 0.42, 0.036), 0.012, 0.75);
    S.add(k.drop(0.2, 880 * low, 0.5, 0.017), 0.056, 0.3, 0.35);
    S.add(k.drop(0.2, 1230 * low, 0.5, 0.011), 0.093, 0.16, -0.4);
    const f = penta(5 + ((seed * 2) % 5));
    S.duo(
      (s) => {
        const ring = k.strike(1.7, f * (1 + 0.0025 * s), metal(2.3), { contact: 1.1, grit: 0 });
        return k.env(
          ring,
          (t) => smooth(t / 0.03) * (1 + 0.3 * sin(2 * PI * (3.1 + s * 0.7) * t + s)),
        );
      },
      0.004,
      0.2,
    );
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(0.9), (t) => 900 + 5200 * smooth(t / 0.3) * exp(-t / 0.4), 3),
          (t) => smooth(t / 0.06) * exp(-t / 0.15),
        ),
      0,
      0.18,
    );
    S.verb(0.5, { time: 1.7, damp: 7500, pre: 0.02, size: 1.2, low: 260 });
    return [S, { air: 2.2, loud: 0.2, tail: 0.5 }];
  },
  液体涌动(k, { D }) {
    const S = k.stereo(D);
    // 又稠又重的一片，慢慢翻身；里面冒着泡，表面有金属的反光
    const slow = (t, p) =>
      0.5 + 0.5 * sin(2 * PI * (0.55 * t + p) + 1.3 * sin(2 * PI * 0.23 * t + p * 5));
    S.duo(
      (s) =>
        k.env(
          k.bp(
            k.sum(k.pink(D), k.scale(k.stack(D, note(-12), 4, 16), 0.35)),
            (t) => 130 + 420 * slow(t, s * 0.12),
            2.6,
          ),
          (t) => 0.4 + 0.6 * slow(t, s * 0.12 + 0.1),
        ),
      0,
      1.5,
    );
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D), (t) => 1500 + 3600 * slow(t, 0.4 + s * 0.17), 9),
          (t) => 0.2 + 0.8 * slow(t, 0.4 + s * 0.17),
        ),
      0,
      0.42,
    );
    const n = Math.round(D * 16);
    for (let i = 0; i < n; i++) {
      const f = glide(170, 1050, k.rnd() ** 1.4);
      S.add(
        k.drop(0.2, f, k.range(0.2, 0.6), 9 / f),
        k.rnd() * (D - 0.1),
        0.42 * k.rnd() * pow(240 / f, 0.3),
        k.range(-0.8, 0.8),
      );
    }
    S.verb(0.28, { time: 1, damp: 5000, size: 1.1, low: 200 });
    S.each((c) => k.env(c, (t) => smooth(t / 0.25)));
    return [S, { loud: 0.14, tail: min(0.5, D * 0.3) }];
  },
  漩涡(k, { D }) {
    const S = k.stereo(D),
      x = (t) => clamp(t / (D - 0.012));
    // 绕着头转，越转越快、越转越高，最后一口吸干
    const turns = (t) => {
      const u = x(t);
      return D * (1.6 * u + 5.4 * pow(u, 3.4));
    };
    const loud = (t) => (0.1 + 0.9 * pow(x(t), 1.7)) * (t < D - 0.012 ? 1 : 0);
    for (const half of [0, 0.5]) {
      const near = (t) => 0.62 + 0.38 * sin(2 * PI * (turns(t) + half));
      const body = k.sum(
        k.scale(
          k.bp(k.pink(D), (t) => glide(260, 3100, pow(x(t), 1.7)) * (0.75 + 0.5 * near(t)), 2.4),
          2.6,
        ),
        k.scale(
          k.bp(k.noise(D), (t) => glide(1500, 8500, x(t)), 1.4),
          0.3,
        ),
        k.scale(
          k.lp(
            k.stack(
              D,
              (t) => note(half ? 7 : 0) * pow(2, 1.7 * pow(x(t), 2.2)) * (0.985 + 0.03 * near(t)),
              4,
              20,
            ),
            (t) => glide(300, 4500, x(t)),
            2,
          ),
          0.36,
        ),
      );
      S.add(
        k.env(body, (t) => loud(t) * near(t)),
        0,
        0.9,
        (t) => 0.95 * Math.cos(2 * PI * (turns(t) + half)),
      );
    }
    S.verb(0.15, { time: 0.5, size: 0.9, low: 300 });
    S.each((c) => k.env(c, (t) => smooth(t / 0.1) * clamp((D - 0.004 - t) / 0.008)));
    return [S, { air: 0, loud: 0.23, tail: 0.003 }];
  },
  炸开(k, { D }) {
    const S = k.stereo(D + 0.4),
      n = 7;
    // 一声轻的炸，七片玻璃沿着深度一片片滑开，各停在自己的音上
    S.add(k.sat(k.thump(0.4, 170, 56, 0.022, 0.09), 2), 0, 0.9);
    S.add(k.tick(3300, 0.7, 0.003), 0, 1);
    wind(
      k,
      S,
      0.7,
      0,
      0.65,
      (t) => glide(700, 3400, pow(t / 0.4, 0.6)),
      (t) => smooth(t / 0.03) * exp(-t / 0.13),
    );
    for (let i = 0; i < n; i++) {
      const at = 0.02 + i * min(0.055, D * 0.07),
        side = (i % 2 ? 1 : -1) * (0.25 + i * 0.1),
        f = penta(8 + i);
      S.add(
        k.env(
          k.bp(k.noise(0.3), (t) => glide(2600, 6800, t / 0.13) * (1 + i * 0.05), 9),
          (t) => smooth(t / 0.05) * exp(-max(0, t - 0.05) / 0.035),
        ),
        at,
        1.1,
        (t) => side * min(1, t / 0.12),
      );
      S.add(k.strike(0.6, f, glass(0.42), { contact: 0.3, grit: 0.15 }), at + 0.055, 0.2, side);
    }
    S.verb(0.32, { time: 0.9, damp: 9000, size: 1, low: 320 });
    return [S, { low: 0.28, loud: 0.2, tail: 0.25 }];
  },
  曲线(k, { D, seed }) {
    const S = k.stereo(D + 0.2);
    // 手拉着曲线走：一个圆润的音跟着往上滑，过一点头再回来
    const rise = (t) => {
      const x = clamp(t / (D * 0.8));
      return seed % 2 ? 19 * smooth(x) + 2.4 * sin(PI * x) ** 2 : 12 * smooth(x);
    };
    const pitch = (t) => note(7 + rise(t)) * (1 + 0.004 * sin(2 * PI * 5.6 * t));
    const loud = (t) =>
      smooth(t / 0.03) * (t < D * 0.8 ? 0.8 + 0.2 * sin((PI * t) / D) : exp(-(t - D * 0.8) / 0.05));
    S.add(
      k.env(
        k.fm(D + 0.1, pitch, 1, (t) => 0.5 + 0.9 * clamp(t / D)),
        loud,
      ),
      0,
      0.6,
    );
    S.duo(
      (s) =>
        k.env(
          k.lp(
            k.saw(D + 0.1, (t) => pitch(t) * (1 + 0.004 * s)),
            (t) => 500 + 2300 * clamp(t / D),
            2,
          ),
          loud,
        ),
      0,
      0.27,
    );
    // 手柄一格格的阻尼
    let last = 0;
    for (let t = 0; t < D * 0.8; t += 0.002) {
      const v = Math.floor(rise(t) / 1.5);
      if (v !== last) {
        last = v;
        S.add(k.tick(4200, 1.8, 0.001), t, 0.4, k.range(-0.2, 0.2));
      }
    }
    S.verb(0.22, { time: 0.5, size: 0.7, low: 350 });
    return [S, { loud: 0.15, tail: 0.1 }];
  },
  倒带(k, { D }) {
    const S = k.stereo(D),
      stop = D - BRAKE,
      clack = stop + CLACK,
      x = (t) => clamp(t / stop);
    const run = (t) =>
      t < stop
        ? 0.25 + 0.75 * smooth(x(t) / 0.3) + 0.5 * pow(x(t), 2)
        : 1.5 * pow(max(0, 1 - (t - stop) / 0.05), 1.5);
    // 磁带倒着飞：一段段被拉高的说话声和音乐，左右乱窜
    const talk = () => {
      let p = 0,
        q = 0,
        f = 900,
        v = 0,
        next = 0;
      const tape = k.render(D, (t) => {
        if (t >= next) {
          next = t + k.range(0.012, 0.036);
          f = glide(700, 3400, k.rnd());
          v = k.rnd() < 0.14 ? 0 : k.range(0.3, 1);
        }
        const g = f * run(t);
        p += g / k.rate;
        q += (g * 2.51) / k.rate;
        const u = clamp((next - t) / 0.03);
        // 倒放：每个音都是先弱后强、突然断
        return (
          sin(2 * PI * p + 0.8 * sin(2 * PI * q)) * v * pow(1 - u, 1.4) * (t < stop + 0.05 ? 1 : 0)
        );
      });
      return k.lp(k.hp(tape, 500), 9500);
    };
    S.duo(talk, 0, 0.95);
    // 转盘和马达：越转越尖
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D), (t) => 500 + 3300 * run(t) * (1 + 0.05 * s), 2.2),
          (t) => 0.7 * run(t),
        ),
      0,
      1.7,
    );
    S.add(
      k.env(
        k.lp(
          k.pulse(D, (t) => 40 + 400 * run(t), 0.35),
          2600,
        ),
        (t) => 0.28 * min(1, run(t)),
      ),
      0,
      0.22,
    );
    let p = 0;
    const flap = k.render(D, (t) => {
        p += (14 + 26 * run(t)) / k.rate;
        const u = p % 1;
        return exp(-u * 13);
      }),
      grain = k.bp(k.noise(D), 1900, 1);
    S.duo(() => k.render(D, (t, i) => grain[i] * flap[i] * min(1, run(t))), 0, 1.6, 0.5);
    // 开动的一下、急停：尖叫往下掉，然后“咔哒”
    S.add(k.strike(0.2, 320, wood(0.9), { contact: 0.4, grit: 0.5 }), 0, 0.9);
    S.add(
      k.env(
        k.bp(
          k.saw(0.1, (t) => glide(2600, 240, t / 0.07)),
          (t) => glide(4200, 500, t / 0.07),
          2,
        ),
        (t) => max(0, 1 - t / 0.075),
      ),
      stop,
      0.8,
    );
    S.add(k.strike(0.15, 205, wood(1.2), { contact: 0.5, grit: 0.5 }), clack, 1.5);
    S.add(k.strike(0.15, 1350, metal(0.1), { contact: 0.14, grit: 0.4 }), clack + 0.002, 0.7, 0.15);
    S.add(k.tick(2900, 0.8, 0.0025), clack, 0.9);
    S.add(k.sat(k.thump(0.1, 160, 62, 0.012, 0.028), 1.8), clack, 0.9);
    return [S, { air: 0, loud: 0.23, tail: 0.03 }];
  },
};
