// 手边的小声音：键盘、鼠标、磁铁、剪刀、纸。
import { bump, clamp, glide, perc, smooth } from "./dsp.js";
import { glass, metal, note, penta, wood } from "./tune.js";
const { exp, pow, sqrt } = Math;

/**
 * 键帽到底的一下，只管像：塑料碰塑料、外壳的一记“笃”、桌面。中间七百到一千五那一段留薄，那里一多就成了木鱼。
 * tone 是音高的倍数，force 是用了多大力（0 到 1）：重的更厚、更亮。big 是大键：更低、更长。
 */
function press(k, S, at, { tone = 1, force = 0.7, pan = 0, big = 0, gain = 1 }) {
  const f = tone * (1 - big * 0.3),
    d = 1 + big * 0.7,
    near = (x) => x * k.range(0.96, 1.04);
  // 那一记“笃”：音高很快往下掉，耳朵听到的是厚，不是音。
  S.add(
    k.thump(0.09, 310 * f, 164 * f, 0.005, 0.0095 * d, 0.0008),
    at,
    gain * (0.56 + force * 0.32),
    pan * 0.3,
  );
  // 外壳：几个很闷的共鸣，每个只响一两圈，给出材料，不给音高。
  const shell = [
    [188, 0.5, 0.0085],
    [297, 0.7, 0.0062],
    [463, 0.3, 0.0042],
    [2450, 0.15, 0.0009],
  ];
  S.add(
    k.strike(
      0.09,
      1,
      shell.map(([hz, level, decay]) => [
        near(hz * f),
        level * k.range(0.85, 1.12),
        decay * d * k.range(0.92, 1.08),
      ]),
      { contact: 0.42 - force * 0.18, grit: 0.4 },
    ),
    at,
    gain * 0.9,
    pan * 0.5,
  );
  // 键盘肚子里的一口气，垫了棉的那种闷。
  S.add(
    k.env(k.bp(k.noise(0.06), 400 * f, 0.7), perc(0.0005, 0.0065 * d)),
    at,
    gain * 3,
    pan * 0.4,
  );
  // 桌面。
  S.add(k.thump(0.1, 118 * f, 84 * f, 0.01, 0.013 * d, 0.0018), at, gain * (0.2 + big * 0.3), 0);
  // 塑料碰塑料：第一颗最响，后面跟着几颗越来越小的，十毫秒里收完。耳朵分不出颗数，只觉得“是键盘”。
  const C = k.stereo(0.05),
    c = pow(tone, 0.6) * 1.15;
  C.add(k.tick(2350 * c, 0.9, 0.0031), 0, 1.6 + force * 1.3, pan);
  C.add(k.tick(3300 * c, 1.2, 0.0012), k.range(0.0006, 0.0011), 0.6 + force * 1.1, pan + 0.12);
  for (let i = 0, t = 0.0018; i < 5; i++, t += k.range(0.0011, 0.0024))
    C.add(
      k.tick(k.range(1800, 3600) * c, 1.5, 0.002),
      t,
      (1 + force) * exp(-t / 0.0065),
      pan + k.range(-0.35, 0.35),
    );
  // 从桌面弹回耳朵的两下，左右不一样，像真的摆在面前。
  C.add(k.tick(1900 * c, 0.9, 0.0024), 0.0066, 0.3, pan - 0.7).add(
    k.tick(2300 * c, 0.9, 0.0021),
    0.0091,
    0.24,
    pan + 0.7,
  );
  // 塑料是厚的：五千以上收掉，脆而不嘶。
  C.each((x) => k.lp(x, 7500, 0.6));
  // 噪声每次大小不一，先称一称再放，十五颗才一样清楚。
  let e = 1e-9;
  for (const x of [C.l, C.r]) for (const v of x) e += v * v;
  S.join(C, at, (gain * 0.062 * (1 + big * 0.7) * (0.75 + force * 0.45)) / sqrt(e / k.rate));
}

/** 松手，键帽顶回去：比按下轻得多，只有一点点。 */
function release(k, S, at, { tone = 1, pan = 0, gain = 1 }) {
  S.add(
    k.strike(
      0.03,
      1,
      [
        [640 * tone, 0.4, 0.0024],
        [1900 * tone, 0.5, 0.0014],
        [2900 * tone, 0.4, 0.0009],
      ],
      { contact: 0.35, grit: 0.3 },
    ),
    at,
    gain,
    pan,
  );
}

/**
 * 键盘弹出来的音，只管好听：软软地起来，平着停一会儿，合上。不是一敲就往下掉的，所以不像琴槌。
 * 两边差一点点音高，是玻璃的光泽。list 是 [泛音倍数, 响度]，hold 是从哪一刻开始合上，end 是合完。
 */
function hum(
  k,
  S,
  at,
  f,
  gain,
  {
    attack = 0.005,
    hold = 0.024,
    end = 0.07,
    list = [
      [1, 0.8],
      [2, 0.6],
      [3, 0.15],
      [4, 0.08],
    ],
  },
) {
  const sum = list.reduce((a, [, level]) => a + level, 0);
  const shape = (r) => (t) =>
    smooth(t / attack) * exp((-t * (r - 1)) / 0.045) * (1 - smooth((t - hold) / (end - hold)));
  for (const side of [-1, 1])
    for (const [r, level] of list)
      S.add(
        k.env(k.sine(end, f * r * (1 + side * 0.0012)), shape(r)),
        at,
        (gain * level) / sum / 2,
        side * 0.45,
      );
}

/** 把键盘那一层压实，峰值归到一再放进去：音才能按“比接触声低几分贝”来配。 */
function pack(k, S, part, drive) {
  k.crush(part, drive);
  let top = 1e-9;
  for (const c of [part.l, part.r]) for (const v of c) top = Math.max(top, Math.abs(v));
  S.join(part, 0, 1 / top);
}

export const keys = {
  键(k, { seed, note: n }) {
    const S = k.stereo(0.22),
      key = k.stereo(0.1);
    // 十六颗键的高低和轻重：一句话打下来是有起伏的。写了音的键用力，键盘跟着唱出来；没写的（0）只有键盘声。
    const tones = [
        0, 1.7, -0.9, 2.2, -1.4, 0.8, 2.6, -0.4, 1.3, -1.9, 2, 0.4, -1.1, 2.4, 0.9, -2.2,
      ],
      hands = [0.6, 0.42, 0.55, 0.36, 0.64, 0.46, 0.38, 0.58];
    const at = (((seed - 1) % 16) + 16) % 16,
      sings = n !== 0;
    const force = clamp((sings ? 0.94 : hands[at % 8]) + k.range(-0.05, 0.05), 0.3, 1);
    const tone = pow(
        2,
        ((sings ? -0.8 : 0.5) + tones[at] * (sings ? 0.5 : 1) + k.range(-0.3, 0.3)) / 12,
      ),
      pan = (((at * 7) % 11) / 11) * 0.36 - 0.18;
    press(k, key, 0.0006, { tone, force, pan });
    pack(k, S, key, 2.2);
    if (sings) {
      release(k, S, k.range(0.05, 0.06), { tone, pan, gain: 0.16 });
      hum(k, S, 0.0006, note(n + 12), 0.3, {});
    }
    S.verb(0.1, { time: 0.13, damp: 3800, pre: 0.002, size: 0.28, low: 320 });
    S.each((c) => k.scale(c, -1)); // 正负反过来：和同一刻的配乐、拽回、巨物错开，不摞成高尖
    return [S, { low: 1, air: 0.4, loud: 0.2, gain: 0.66 + force * 0.36, tail: 0.03 }];
  },
  回车(k, { note: n }) {
    const S = k.stereo(0.46),
      key = k.stereo(0.13),
      room = k.stereo(0.25);
    // 同一把键盘的大键：底下有根平衡杆，两头差三毫秒多到底，合起来是一下。
    press(k, key, 0.0006, { tone: 0.9, force: 1, big: 1, pan: -0.1 });
    press(k, key, 0.0042, { tone: 1.02, force: 0.7, big: 0.8, pan: 0.18, gain: 0.55 });
    // 重量：一记往下坠的低音，把桌子也压了一下。
    key.add(
      k.env(k.thump(0.125, 136, 60, 0.016, 0.055, 0.0014), (t) => 1 - smooth((t - 0.075) / 0.05)),
      0.0006,
      1.05,
    );
    pack(k, S, key, 2.2);
    // 一句话打完，落在主音上：低的给稳，高的在手机上也听得见。
    hum(k, S, 0.001, note(n || 0) * 2, 0.3, {
      attack: 0.005,
      hold: 0.05,
      end: 0.21,
      list: [
        [1, 1],
        [2, 0.6],
        [3, 0.12],
        [4, 0.1],
      ],
    });
    // 房间只算前四分之一秒，收干净就停：后面听不见，白算。
    const tail = k.reverb(room.join(S), {
      time: 0.2,
      damp: 3600,
      pre: 0.004,
      size: 0.45,
      low: 260,
    });
    for (const c of [tail.l, tail.r]) k.env(c, (t) => 1 - smooth((t - 0.15) / 0.095));
    S.join(tail, 0, 0.14);
    return [S, { low: 0.9, air: 0.4, loud: 0.25, tail: 0.08 }];
  },
  抓住(k) {
    const S = k.stereo(0.2);
    S.add(
      k.strike(
        0.1,
        1240,
        [
          [1, 0.8, 0.006],
          [2.2, 0.7, 0.004],
          [3.9, 0.5, 0.0025],
          [6.1, 0.3, 0.0014],
        ],
        { contact: 0.22, grit: 0.4 },
      ),
      0,
      1,
    );
    S.add(k.strike(0.12, 235, wood(0.5), { contact: 0.7 }), 0, 0.85);
    S.add(k.tick(5200, 1.4, 0.0008), 0.0004, 0.5);
    // 手柄亮起来的一点。
    S.add(k.strike(0.2, note(48), glass(0.09), { contact: 0.3, grit: 0 }), 0.012, 0.1, 0.2);
    S.verb(0.14, { time: 0.16, size: 0.3, low: 400 });
    return [S, { loud: 0.15 }];
  },
  落块(k, { seed }) {
    const S = k.stereo(0.42),
      up = penta(4 + ((seed - 1) % 14)),
      side = ((seed * 5) % 9) / 4 - 1;
    // 木头的身体定音高，金属给边，低频给重量。
    S.add(k.strike(0.35, up, wood(1.15), { contact: 0.42, grit: 0.25 }), 0.0006, 1, side * 0.3);
    S.add(
      k.strike(0.3, up * 4.02, metal(0.17), { contact: 0.12, grit: 0.4 }),
      0.0006,
      0.2,
      side * 0.55,
    );
    S.add(k.sat(k.thump(0.2, 190, 82, 0.012, 0.032), 1.5), 0.0006, 0.55);
    S.add(k.tick(2600, 0.8, 0.0026), 0, 0.85, side * 0.3);
    S.add(k.tick(6800, 1, 0.0011), 0.0004, 0.4, side * 0.5);
    S.verb(0.17, { time: 0.3, damp: 6000, size: 0.45, low: 300 });
    return [S, { loud: 0.2, tail: 0.05 }];
  },
  气泡(k, { seed }) {
    const S = k.stereo(0.36),
      f = 1 + ((seed % 3) - 1) * 0.06;
    // 先有一点气，再“啵”地开。
    S.add(
      k.env(
        k.sine(0.14, (t) => (330 + 560 * (1 - exp(-t / 0.018))) * f),
        perc(0.004, 0.026),
      ),
      0.008,
      1,
    );
    S.add(
      k.env(
        k.sine(0.14, (t) => (660 + 1130 * (1 - exp(-t / 0.018))) * f),
        perc(0.003, 0.012),
      ),
      0.008,
      0.3,
    );
    S.add(k.strike(0.1, 205, wood(0.5), { contact: 0.8 }), 0.004, 0.6);
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(0.12), (t) => 1700 + 26000 * t, 0.9),
          bump(0.028, 0.017),
        ),
      0,
      0.36,
    );
    S.add(k.tick(4200, 1, 0.0012), 0.007, 0.35);
    S.verb(0.2, { time: 0.3, damp: 7000, size: 0.45, low: 350 });
    return [S, { air: 2, loud: 0.17, tail: 0.04 }];
  },
  条子(k) {
    const S = k.stereo(0.4);
    // 输入条从下面弹上来：软的一推，停住时轻轻一扣。
    S.duo(
      () =>
        k.env(
          k.bp(k.pink(0.3), (t) => glide(420, 2300, t / 0.1), 0.9),
          (t) => smooth(t / 0.05) * exp(-Math.max(0, t - 0.05) / 0.035),
        ),
      0,
      2.2,
    );
    S.add(
      k.env(
        k.sine(0.2, (t) => glide(150, 300, t / 0.07)),
        bump(0.06, 0.028),
      ),
      0,
      0.5,
    );
    S.add(k.strike(0.15, 690, wood(0.35), { contact: 0.4 }), 0.082, 0.45);
    S.verb(0.15, { time: 0.25, size: 0.4 });
    return [S, { loud: 0.13, tail: 0.05 }];
  },
};
