// 有音高、有记忆点的：品牌、完成、AI 回话、亮起来。AI 的声音都是同一种玻璃。
import { glide, perc, smooth, bump } from "./dsp.js";
import { bar, glass, note, wood } from "./tune.js";
const { exp, max } = Math;

/** AI 的音色：软的木槌敲玻璃，底下一个圆的正弦，两边慢慢晃。 */
function voice(k, S, at, n, gain, { long = 1, pan = 0, soft = 0.7 } = {}) {
  const f = note(n),
    sec = 1.5 * long;
  S.duo(
    (s) => k.strike(sec, f * (1 + 0.0009 * s), glass(long * 0.75), { contact: soft, grit: 0.04 }),
    at,
    gain * 0.5,
    0.5,
  );
  S.add(
    k.env(
      k.fm(sec, f, 1, (t) => 0.55 * exp(-t / 0.05)),
      perc(0.003, 0.2 * long),
    ),
    at,
    gain * 0.5,
    pan,
  );
  S.add(
    k.env(
      k.fm(0.3, f * 2, 3.5, (t) => 0.9 * exp(-t / 0.018)),
      perc(0.001, 0.045),
    ),
    at,
    gain * 0.16,
    -pan,
  );
}

export const marks = {
  点亮(k) {
    const S = k.stereo(1.3);
    // 一串玻璃往上跑，荧光绿的电在上面走
    [12, 19, 24, 26, 31, 36, 38, 43].forEach((n, i) =>
      S.add(
        k.strike(0.9, note(n), glass(0.4 + i * 0.03), { contact: 0.28, grit: 0.05 }),
        i * 0.017,
        0.34 - i * 0.018,
        (i % 2 ? 1 : -1) * (0.15 + i * 0.09),
      ),
    );
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(0.6), (t) => glide(1500, 11000, t / 0.2) * (1 + s * 0.04), 2.4),
          (t) => smooth(t / 0.09) * exp(-max(0, t - 0.09) / 0.09),
        ),
      0,
      0.75,
    );
    // 电：一百赫兹的嗡声，被打得一断一断
    const cut = k.lp(k.noise(0.5), 90);
    S.duo(
      (s) => {
        const x = k.hp(k.stack(0.5, 100 * (1 + s * 0.006), 4, 20), 1500);
        return k.render(
          0.5,
          (t, i) => x[i] * (cut[i] > 0.01 ? 1 : 0.12) * smooth(t / 0.006) * exp(-t / 0.09),
        );
      },
      0,
      0.5,
    );
    S.add(
      k.env(
        k.sine(0.4, (t) => glide(180, 720, t / 0.16)),
        (t) => smooth(t / 0.03) * exp(-t / 0.07),
      ),
      0,
      0.4,
    );
    S.add(k.tick(5200, 1, 0.0018), 0, 0.7);
    S.verb(0.34, { time: 1, damp: 9500, size: 0.9, low: 350 });
    return [S, { loud: 0.2, tail: 0.3 }];
  },
  换色(k, { seed }) {
    const S = k.stereo(1.2),
      up = [0, 3, 5, 7][(((seed - 1) % 4) + 4) % 4];
    // 一整个和弦同时亮，像把灯换了颜色
    [12, 19, 22, 26, 31].forEach((n, i) => {
      S.add(
        k.strike(1, note(n + up), glass(0.42), { contact: 0.5, grit: 0.05 }),
        i * 0.004,
        0.26,
        i / 2 - 1,
      );
      S.duo(
        (s) =>
          k.env(
            k.lp(
              k.stack(0.7, note(n + up) * (1 + s * 0.002), 3, 10),
              (t) => 500 + 7500 * exp(-t / 0.05),
              1.3,
            ),
            perc(0.003, 0.11),
          ),
        0,
        0.12,
        0.8,
      );
    });
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(0.3), (t) => glide(9500, 2600, t / 0.16), 1.2),
          perc(0.005, 0.04),
        ),
      0,
      0.45,
    );
    S.add(k.tick(3700, 0.9, 0.002), 0, 0.6);
    S.verb(0.3, { time: 0.9, damp: 9000, size: 0.9, low: 320 });
    return [S, { loud: 0.19, tail: 0.25 }];
  },
  勾(k) {
    const S = k.stereo(0.85);
    // 完成：短、长，往上一个四度
    voice(k, S, 0.001, 31, 0.6, { long: 0.35, pan: -0.15, soft: 0.45 });
    voice(k, S, 0.0785, 36, 0.85, { long: 0.55, pan: 0.15, soft: 0.45 });
    S.add(k.strike(0.15, 520, wood(0.4), { contact: 0.4 }), 0.0785, 0.3);
    S.verb(0.24, { time: 0.6, damp: 9000, size: 0.7, low: 400 });
    return [S, { air: 2, loud: 0.15, tail: 0.2 }];
  },
  好的(k) {
    const S = k.stereo(1.1);
    // 安静里的一声答应：比“勾”低，软，不抢
    voice(k, S, 0.002, 24, 0.7, { long: 0.6, pan: -0.12, soft: 1.3 });
    voice(k, S, 0.1, 19, 0.8, { long: 0.8, pan: 0.12, soft: 1.5 });
    S.add(k.strike(0.2, 300, wood(0.5), { contact: 1 }), 0.002, 0.35);
    S.verb(0.3, { time: 0.9, damp: 6500, size: 0.8, low: 300 });
    return [S, { loud: 0.15, tail: 0.3 }];
  },
  标落定(k) {
    const S = k.stereo(3);
    // 品牌的三个音就是配乐动机的头三个：C、F、G，落在同样的十六分音符上。前两个像按键一样利落，第三个留住。
    const held = 6 * 0.09375;
    [
      [0, 19],
      [3 * 0.09375, 24],
    ].forEach(([at, n], i) => {
      voice(k, S, at, n, 0.75, { long: 0.75, pan: i ? 0.25 : -0.25, soft: 0.5 });
      S.add(k.strike(0.4, note(n), bar(0.7), { contact: 0.6, grit: 0.15 }), at, 0.5);
      S.add(k.tick(3000, 1, 0.0022), at, 0.5);
    });
    voice(k, S, held, 26, 1.05, { long: 1.7, soft: 0.45 });
    [12, 19, 24, 31].forEach((n, i) =>
      voice(k, S, held + i * 0.006, n, 0.34, { long: 1.5, pan: i / 1.5 - 1, soft: 0.8 }),
    );
    S.add(k.strike(0.4, note(26), bar(1), { contact: 0.5, grit: 0.15 }), held, 0.5);
    // 第一个音落下时的分量，第三个音后面展开的空气
    S.add(k.sat(k.thump(0.8, 175, note(-16), 0.022, 0.16), 1.9), 0, 0.95);
    S.add(k.tick(2600, 0.7, 0.003), 0, 0.9);
    S.duo(
      (s) =>
        k.env(
          k.lp(
            k.stack(2.4, note(0) * (1 + s * 0.0015), 5, 9),
            (t) => 260 + 1900 * bump(held + 0.15, 0.45)(t),
            1,
          ),
          (t) => smooth((t - held + 0.08) / 0.12) * exp(-max(0, t - held - 0.06) / 0.5),
        ),
      0,
      0.2,
    );
    S.duo(
      () =>
        k.env(
          k.hp(k.noise(1.6), 6800),
          (t) => smooth((t - held + 0.04) / 0.05) * exp(-max(0, t - held) / 0.22),
        ),
      0,
      0.075,
    );
    S.verb(0.4, { time: 1.9, damp: 8000, pre: 0.02, size: 1.2, low: 240 });
    return [S, { loud: 0.27, tail: 0.8 }];
  },
};
