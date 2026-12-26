// 最重的几样：重砸、砸字、巨物、标变大、盖章。都由 boom.js 的那一声“嘭”加上各自的材料。
import { clamp, glide, smooth } from "./dsp.js";
import { hitOf } from "./timing.js";
import { glass, note } from "./tune.js";
import { BOOM, boom, even, hall, press } from "./boom.js";
const { exp, pow, max, abs } = Math;

/** 很低的一堆石头晃一下。只用在两百赫兹以下：再高、再细就成了铃铛和木鱼。 */
const mass = (k, sec, f, d) =>
  k.hp(
    press(
      even(
        k.strike(
          sec,
          f,
          [
            [1, 1, d],
            [1.47, 0.9, d * 0.8],
            [2.09, 0.8, d * 0.6],
            [2.83, 0.65, d * 0.44],
            [3.9, 0.5, d * 0.3],
            [5.6, 0.35, d * 0.18],
          ],
          { contact: 3, grit: 0.8 },
        ),
      ),
      2,
    ),
    60,
  );
/** 石头、水泥、铁块落地的一下：几毫秒的噪声激起两三团很宽的共鸣，不成调（共鸣一细就成了铃铛和木鱼）。 */
const chunk = (k, f, d, q = 1.3) => {
  const x = k.env(k.noise(d * 6), (t) => smooth(t / 0.0006) * exp(-t / d)),
    y = k.sum(
      k.bp(x, f, q),
      k.scale(k.bp(x, f * 1.83, q), 0.7),
      k.scale(
        k.bp(
          k.env(x, (t) => exp(-t / (d * 0.5))),
          f * 3.7,
          q,
        ),
        0.45,
      ),
    );
  return press(even(y), 1.8);
};
/** 碎块掉下来：先密后稀，大的先到、低，小的后到、高；每一块自己还弹一下。 */
function rubble(k, S, at, { n, spread, low, high, gain }) {
  for (let i = 0; i < n; i++) {
    const x = pow(k.rnd(), 1.5),
      f = glide(low, high, clamp(k.rnd() * 0.7 + x * 0.3)),
      side = k.range(-1, 1) * (0.3 + 0.7 * x),
      g = gain * (0.25 + 0.75 * k.rnd()) * (1 - 0.7 * x),
      d = k.range(0.006, 0.016) * pow(500 / f, 0.3),
      t = at + x * spread;
    S.add(chunk(k, f, d), t, g, side);
    S.add(chunk(k, f * 1.1, d * 0.7), t + k.range(0.03, 0.08), g * 0.4, side);
  }
}
/** 一顿一顿的磨：把 x 按粗糙的表面切碎。hz 可以随时间变。 */
const grate = (k, x, hz, amount) => {
  const r = k.lp(k.noise(x.length / k.rate), hz);
  for (let i = 0; i < x.length; i++) x[i] *= 0.2 + amount * abs(r[i]);
  return x;
};

const STAMP = {
  f: 203,
  d: 0.035,
  q: 1.18,
  slap: 0.3,
  slapd: 0.009,
  slapf: 1530,
  table: 0.65,
  tablef: 300,
  late: 0.0071,
  paper: 0.65,
  paperd: 0.022,
  lift: 0.095,
  liftg: 0.23,
  air: 0.66,
};
/** 厚橡皮章：橡皮软软地贴上纸，闷的一声“啪”；木头柄跟着砸到桌子；纸被压皱，再从纸上揭起来。 */
function stamp(k, S, V) {
  S.add(
    k.env(k.lp(k.noise(V.slapd * 7), V.slapf), (t) => smooth(t / 0.0008) * exp(-t / V.slapd)),
    0,
    V.slap,
  );
  S.add(chunk(k, V.f, V.d, V.q), 0, 1);
  S.add(chunk(k, V.tablef, V.d * 0.7, V.q), V.late, V.table, 0.1);
  S.duo(
    () =>
      k.env(
        grate(k, k.bp(k.noise(V.paperd * 6), 2700, 0.7), 260, 5),
        (t) => smooth(t / 0.002) * exp(-t / V.paperd),
      ),
    0.003,
    V.paper,
    0.6,
  );
  S.duo(
    () =>
      k.env(
        grate(
          k,
          k.bp(k.noise(0.1), (t) => glide(1500, 3200, t / 0.05), 0.9),
          300,
          5,
        ),
        (t) => smooth(t / 0.025) * exp(-max(0, t - 0.025) / 0.012),
      ),
    V.lift,
    V.liftg,
    0.5,
  );
}

/** 从地底下传来的那种：接触软一点，后面一直在滚。 */
const FAR = {
  ...BOOM,
  sub: 0,
  attack: 0.0025,
  keep: 0.8,
  d2: 0.7,
  crack: 0.7,
  top: 800,
  tear: 0.7,
  verb: 0.8,
};

export const heavy = {
  重砸(k, { seed }) {
    // 1 是 3.0 秒，全片最重；2、3 是石头；4 是 24.0 秒，更亮，往上散。
    const S = k.stereo(2.4),
      kind = clamp(seed, 1, 4),
      stone = kind === 2 || kind === 3,
      open = kind === 4,
      long = [0.62, 0.42, 0.42, 0.6][kind - 1],
      deep = [1, 1.02, 0.94, 1.1][kind - 1];
    boom(k, S, 0, { long, deep, bright: open ? 1.35 : 1 });
    // 最重的力都在头十几毫秒
    S.add(chunk(k, 150 * deep, 0.018, 0.9), 0, 0.75);
    // 二十几毫秒后又沉一下：巨大的东西不是一下子停住的
    S.add(mass(k, 0.6, 84 * deep, 0.144), 0.03, 0.2);
    if (stone) rubble(k, S, 0.05, { n: 20, spread: 0.6, low: 150, high: 800, gain: 0.28 });
    // 那颗大回车键弹回去：闷闷的一声，藏在尾巴里
    else S.add(chunk(k, 200 * deep, 0.03), 0.1875, 0.28, 0.2);
    // 第二次高潮：动机的 C、F、G，很软，从烟里亮起来，不抢那一下
    if (open)
      [19, 24, 26, 31, 36].forEach((n, i) =>
        S.add(
          k.env(k.strike(1.5, note(n), glass(0.9), { contact: 1.2, grit: 0 }), (t) =>
            smooth(t / 0.09),
          ),
          0.03 + i * 0.02,
          0.035 - i * 0.004,
          (i % 2 ? 1 : -1) * (0.3 + i * 0.12),
        ),
      );
    hall(k, S, 0, { long: long * 0.8, deep, gain: 0.8, bright: open ? 1.3 : 1 });
    return [
      S,
      { low: 0.5, air: stone ? 0.7 : 0.4, loud: [0.29, 0.31, 0.31, 0.3][kind - 1], tail: 0.5 },
    ];
  },
  砸字(k, { seed }) {
    // 一个大铁块落在水泥地上：重、短、干，一次一个样
    const S = k.stereo(1.1),
      deep = 1.12 + ((seed * 3) % 5) * 0.07;
    boom(k, S, 0, { long: 0.3, deep, bright: 1.3 });
    S.add(chunk(k, 190 * deep, 0.03), 0, 0.8);
    S.add(chunk(k, 330 * deep, 0.016), 0.045 + (seed % 3) * 0.008, 0.35, seed % 2 ? 0.25 : -0.25);
    hall(k, S, 0, { long: 0.18, deep, gain: 0.9, bright: 1.2 });
    return [S, { low: 0.35, air: 0.6, loud: 0.2, tail: 0.2 }];
  },
  巨物(k, { seed }) {
    // 1 是立在城里，2、3 是在星球上再胀一下：更低，从地底下传过来
    const S = k.stereo(1.3),
      step = clamp(seed, 1, 3) - 1,
      far = step > 0,
      deep = [0.9, 0.86, 0.8][step],
      long = far ? 0.6 : 0.8;
    boom(k, S, 0, { long, deep, V: far ? FAR : BOOM });
    // 几万吨石头坐到地上，停住以前还磨一小段
    S.add(mass(k, 0.9, 74 * deep, 0.225), 0.012, far ? 0.2 : 0.5);
    if (far) S.add(chunk(k, 420 * deep, 0.03, 0.9), 0, 0.5 + step * 0.2);
    const T = far ? 0.35 : 0.7;
    S.duo(
      (s) =>
        k.env(
          press(
            grate(
              k,
              k.bp(k.noise(T), (t) => glide(420, 170, t / T) * (1 + 0.08 * s), 1.1),
              (t) => glide(60, 16, t / T),
              12,
            ),
            1.8,
          ),
          (t) => smooth(t / 0.05) * pow(clamp(1 - t / T), 1.5),
        ),
      0.03,
      far ? 0.25 : 0.35,
      0.9,
    );
    if (!far) rubble(k, S, 0.09, { n: 16, spread: 0.6, low: 150, high: 700, gain: 0.25 });
    hall(k, S, 0, { long: far ? 0.6 : 0.8, deep, gain: 0.8, V: far ? FAR : BOOM });
    if (far) S.each((c) => k.hp(c, 100)); // 底下让给配乐
    return [
      S,
      { low: far ? 0.2 : 0.5, air: 0.2, loud: far ? 0.29 + (step - 1) * 0.02 : 0.31, tail: 0.35 },
    ];
  },
  标变大(k, { seed }) {
    const step = clamp(seed, 1, 5) - 1,
      S = k.stereo(0.75 + step * 0.12),
      long = hitOf("标变大", 1, step + 1),
      deep = pow(0.86, step);
    // 空气被它挤开、越挤越紧，到拍点猛地撑住：一下闷的“嘭”
    S.duo(
      (s) =>
        k.env(
          k.bp(
            k.noise(long + 0.03),
            (t) => glide(240, 1900, t / long) * deep * (1 + 0.06 * s),
            1.1,
          ),
          (t) => pow(clamp(t / long), 1.8) * smooth((long + 0.02 - t) / 0.02) * 1.5,
        ),
      0,
      0.8,
      0.8,
    );
    // 皮绷紧：摩擦一下一下地黏住又滑开，越来越密
    const pitch = (t) => glide(95, 210, smooth(t / long)) * deep,
      skin = k.stack(long + 0.02, pitch, 2, 30);
    S.add(
      k.env(
        k.bp(skin, (t) => glide(420, 1100, t / long) * deep, 1.6),
        (t) => smooth(t / 0.02) * smooth((long + 0.015 - t) / 0.02),
      ),
      0,
      0.5,
    );
    boom(k, S, long, {
      size: 0.7 + step * 0.1,
      long: 0.2 + step * 0.05,
      deep: 1.5 * deep,
      bright: 1.4,
    });
    return [S, { low: 0.35, air: 0.5, loud: 0.14 + step * 0.02, tail: 0.12 }];
  },
  盖章(k) {
    const S = k.stereo(0.75);
    stamp(k, S, STAMP);
    return [S, { low: 0.45, air: STAMP.air, loud: 0.17, tail: 0.1 }];
  },
};
