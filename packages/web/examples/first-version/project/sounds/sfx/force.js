// 使劲的五样：拽回、弹、楼群升起、冲天、吞没。都是一上来（或正好在落点）最使劲，后面马上让开，给下一下留地方。
// 有两处把正负反过来（拽回第三记、楼群升起；键也是），是为了不和同一刻的配乐、键、回车摞成一个高尖；换了那几样以后要重新看一遍限幅。
import { clamp, glide, smooth } from "./dsp.js";
import { boom, even, press } from "./boom.js";
import { note } from "./tune.js";
const { exp, sin, PI, pow, abs, max } = Math;

/** 硬东西撞上的一团：几毫秒的噪声激起两团很宽的共鸣，不成调。f 是多大的东西，d 是响多久。 */
const lump = (k, f, d, q = 1.1, up = 0.0006) => {
  const x = k.env(k.noise(d * 6), (t) => smooth(t / up) * exp(-t / d));
  return press(even(k.sum(k.bp(x, f, q), k.scale(k.bp(x, f * 2.1, q), 0.6))), 1.9);
};
/** 粗糙的表面在磨：hz 是一秒磕几下，可以随时间变。 */
const rub = (k, x, hz) => {
  const r = k.lp(k.noise(x.length / k.rate), hz);
  for (let i = 0; i < x.length; i++) x[i] *= 0.2 + 9 * abs(r[i]);
  return x;
};
/** 从大（1）到小（0）滑下去：a 秒开始，b 秒到底。 */
const off = (t, a, b) => smooth((b - t) / (b - a));

export const force = {
  拽回(k, { seed }) {
    // 一个字砸进来，厚皮带“嘣”地绷直，把整页往回拽一截。1、2、3 是“划”“不”“走”，一下比一下重；皮带停在 E♭ F G 上。
    const S = k.stereo(0.6),
      step = clamp(seed, 1, 3) - 1,
      n = [10, 12, 14][step],
      heavy = 1 + step * 0.28;
    // 一、绷直的一瞬：厚皮带两层啪地合拢，不是一个点，是十几毫秒里挨着的几下，一下比一下轻
    [
      [0, 1],
      [0.0045, 0.62],
      [0.0105, 0.42],
      [0.019, 0.25],
    ].forEach(([at, g], i) =>
      S.add(
        lump(k, (560 - step * 60) * (1 + i * 0.13), 0.011 + step * 0.002, 0.75, 0.0008),
        at,
        0.9 * g,
        [0, -0.3, 0.3, -0.15][i],
      ),
    );
    S.add(lump(k, 185 - step * 20, 0.036 + step * 0.008, 0.9, 0.001), 0, 0.6 + step * 0.05);
    // 二、绷紧的皮带在抖：一股一股的闷声，越抖越慢，身体在四百到一千
    const long = 0.064 + step * 0.01,
      shake = (t) => pow(0.5 + 0.5 * sin(2 * PI * (62 * t - 90 * t * t) + 1.2), 1.3);
    S.duo(
      (s) =>
        k.env(
          press(
            even(k.bp(k.noise(0.26), (t) => glide(900, 420, t / 0.12) * (1 + 0.05 * s), 1.5)),
            2,
          ),
          (t) => smooth(t / 0.003) * exp(-t / long) * (0.3 + 0.7 * shake(t)),
        ),
      0,
      0.8 * heavy,
      0.5,
    );
    // 里面有一根很低的弦，被越拉越紧
    const f0 = note(n) / 4,
      pull = (t) =>
        f0 * (1 - 0.35 * exp(-t / 0.016)) * (1 + 0.05 * exp(-t / 0.05) * sin(2 * PI * 24 * t));
    S.add(
      k.env(
        press(
          even(
            k.bp(
              k.stack(0.3, pull, 3, 11),
              (t) => 520 + 900 * smooth(t / 0.022) * exp(-t / 0.07),
              0.9,
            ),
          ),
          1.8,
        ),
        (t) => smooth(t / 0.0015) * exp(-t / long),
      ),
      0,
      0.55 * heavy,
    );
    // 三、皮子吱嘎着被拽回来：黏住、滑开，由高到低，拽到头一顿
    S.duo(
      (s) =>
        k.env(
          rub(
            k,
            k.bp(k.noise(0.12), (t) => glide(2300, 700, t / 0.075) * (1 + 0.06 * s), 2.4),
            (t) => glide(240, 80, t / 0.075),
          ),
          (t) => smooth(t / 0.012) * off(t, 0.05, 0.085),
        ),
      0.004,
      0.95,
      0.8,
    );
    // 四、配乐也跟着回来一截：一把和弦，一次比一次开。前两把响到下一个字就断，第三把越来越满，推进 0.09 秒以后的发送
    const S16 = 0.09375,
      chord = [
        [-2, 3, 7, 10, 22],
        [0, 3, 7, 12, 24],
        [2, 5, 10, 14, 26],
      ][step],
      last = step === 2;
    const hold = (t) =>
      smooth(t / 0.004) *
      (last
        ? pow(10, clamp(t / S16) * 0.2) * exp(-max(0, t - S16 + 0.006) / 0.018) * off(t, 0.2, 0.24)
        : off(t, 0.078, 0.088));
    chord.forEach((m, i) =>
      S.add(
        k.env(k.lp(k.saw(last ? 0.25 : 0.1, note(m)), 900 + step * 500, 0.9), hold),
        0,
        0.05 + step * 0.022,
        [0, -0.7, 0.7, -0.4, 0.4][i],
      ),
    );
    if (step === 2) S.each((c) => k.scale(c, -1)); // 第三记正负反过来：和那一刻的配乐、键错开，不摞成高尖
    return [
      S,
      { low: 0.25, air: 0.25, loud: 0.19 + step * 0.026, peak: 0.5 + step * 0.06, tail: 0.1 },
    ];
  },
  弹(k, { seed }) {
    // 字像果冻一样弹起来：音一下蹿上去，再“嗡、嗡、嗡”颤两三颤停住；颤得越来越快、越来越小，亮度跟着一张一合。
    const S = k.stereo(0.6),
      f0 = note([12, 15, 10, 17][(seed - 1) & 3]);
    const depth = (t) => exp(-t / 0.15),
      beat = (t) => sin(2 * PI * (10 * t + 8 * t * t) - 0.6);
    const f = (t) => f0 * (1 - 0.3 * exp(-t / 0.007)) * (1 + 0.17 * depth(t) * beat(t)),
      body = (t) => smooth(t / 0.003) * exp(-t / 0.15) * (1 + 0.5 * depth(t) * beat(t));
    S.duo(
      (s) =>
        k.env(
          k.fm(
            0.55,
            (t) => f(t) * (1 + 0.0008 * s),
            1,
            (t) => (1.1 + 0.8 * beat(t) * depth(t)) * exp(-t / 0.2),
          ),
          body,
        ),
      0,
      0.8,
      0.3,
    );
    S.add(
      k.env(
        k.fm(0.3, (t) => 2.98 * f(t), 1, 0.3),
        (t) => smooth(t / 0.002) * exp(-t / 0.045) * (1 + 0.5 * beat(t)),
      ),
      0,
      0.2,
    );
    // 松手的一下，软的
    S.add(lump(k, 420, 0.007, 0.9, 0.0008), 0, 0.6);
    return [S, { low: 0.5, air: 0.4, loud: 0.17, peak: 0.6, tail: 0.12 }];
  },
  楼群升起(k, { D, seed }) {
    // 一整排楼从地里“咚”地顶出来：最使劲的是顶破地面那一下，后面是石头擦着往上蹿，很快让开。
    const S = k.stereo(D + 0.2),
      big = 1 - ((seed - 1) % 4) * 0.05,
      L = Math.min(D, 0.36);
    boom(k, S, 0, { size: 0.85, long: 0.16, deep: 1.25 * big, bright: 1.35 });
    S.add(lump(k, 210 * big, 0.026), 0, 1);
    S.add(lump(k, 620 * big, 0.013, 0.8), 0, 0.75);
    // 楼身擦着裂口往上蹿：从低到高
    const go = (t) => smooth(t / 0.002) * (0.75 * exp(-t / 0.045) + 0.25 * exp(-t / 0.13));
    S.duo(
      (s) =>
        k.env(
          press(
            rub(
              k,
              k.bp(
                k.noise(L),
                (t) => glide(380, 2300, pow(clamp(t / 0.3), 0.7)) * (1 + 0.08 * s),
                1,
              ),
              (t) => glide(45, 110, t / 0.3),
            ),
            1.5,
          ),
          go,
        ),
      0,
      0.62,
      1,
    );
    S.duo(
      (s) =>
        k.env(
          press(
            k.lp(k.hp(k.noise(L), 110), (t) => glide(300, 900, t / 0.25) * (1 + 0.05 * s), 0.9),
            3,
          ),
          go,
        ),
      0,
      0.5,
      0.7,
    );
    // 旁边几栋跟着到顶，一栋比一栋小
    [
      [0.05, 300, -0.6, 0.3],
      [0.088, 380, 0.6, 0.2],
      [0.135, 480, -0.8, 0.12],
      [0.19, 600, 0.8, 0.07],
    ].forEach(([at, f, side, g]) =>
      S.add(lump(k, f * big, 0.014), at, g, side * (seed % 2 ? 1 : -1)),
    );
    // 地面先往下一沉再顶起来（正负反过来）：同一刻的回车是往上的，不会摞成一个更高的尖
    S.each((c) => k.scale(c, -1));
    return [S, { low: 0.3, air: 0.7, loud: 0.245, peak: 0.7, tail: 0.15 }];
  },
  冲天(k, { D }) {
    // 蹬地一脚，人就上去了：风从低到高往上蹿，0.3 秒收住，留一瞬真空给 0.375 秒那记重砸，之后只剩高处很轻的风。
    const L = D + 0.2,
      S = k.stereo(L),
      up = 0.3;
    boom(k, S, 0, { size: 0.95, long: 0.18, deep: 1.1, bright: 1.6 });
    S.add(lump(k, 230, 0.024), 0, 0.9);
    S.add(lump(k, 700, 0.01, 0.8), 0, 0.6);
    const T = 0.3,
      x = (t) => clamp(t / up),
      rush = (t) => smooth(t / 0.03) * (0.6 + 0.4 * x(t)) * off(t, 0.215, 0.292);
    S.duo(
      (s) =>
        k.env(
          k.bp(k.pink(T), (t) => glide(380, 3300, pow(x(t), 0.8)) * (1 + 0.06 * s), 1.3),
          rush,
        ),
      0,
      1.6,
      0.9,
    );
    S.duo(
      (s) =>
        k.env(
          press(
            rub(
              k,
              k.bp(k.noise(T), (t) => glide(300, 2100, x(t)) * (1 + 0.06 * s), 1),
              60,
            ),
            1.6,
          ),
          rush,
        ),
      0,
      0.3,
      1,
    );
    // 往上走的一股劲，不成调，只听得出在升
    S.add(
      k.env(
        k.lp(
          k.stack(T, (t) => glide(110, 520, pow(x(t), 0.9)), 3, 45),
          (t) => glide(700, 2600, x(t)),
          0.8,
        ),
        rush,
      ),
      0,
      0.2,
    );
    if (L > 0.6) {
      const high = k.env(
        k.bp(k.pink(L - 0.48), (t) => glide(2400, 3400, t / 0.6), 0.8),
        (t) => smooth(t / 0.12) * exp(-t / 0.3),
      );
      S.add(high, 0.46, 0.22, -0.9).add(high, 0.473, 0.22, 0.9); // 同一阵风，右边晚一点点，听着宽，又省一半的算
    }
    return [S, { low: 0.6, air: 0.3, loud: 0.33, peak: 0.88, tail: 0.3 }];
  },
  吞没(k, { D }) {
    // 一张大嘴合上：四周的声音被吸进去、越来越闷，“咕”地一缩，停半口气，“咚”。
    const S = k.stereo(D + 0.13),
      hush = max(0.03, D - 0.056),
      glug = max(0, hush - 0.062);
    const shut = (t) => glide(3200, 260, pow(clamp(t / hush), 0.9)),
      swell = (t) =>
        (0.12 + 0.88 * pow(clamp(t / hush), 1.6)) * smooth(t / 0.02) * off(t, hush - 0.028, hush);
    S.duo(
      (s) =>
        k.env(
          press(
            k.lp(k.hp(k.noise(hush), 90), (t) => shut(t) * (1 + 0.05 * s), 1.3),
            2.6,
          ),
          (t) => swell(t) * (1 - 0.6 * smooth((t - glug + 0.02) / 0.02)),
        ),
      0,
      1.4,
      0.9,
    );
    S.duo(
      () =>
        k.env(
          press(
            rub(
              k,
              k.bp(k.noise(hush), (t) => glide(1500, 380, t / hush), 1.1),
              40,
            ),
            1.5,
          ),
          (t) => swell(t) * (1 - 0.6 * smooth((t - glug + 0.02) / 0.02)),
        ),
      0,
      1.1,
      1,
    );
    // “咕”：喉咙一缩，一个水泡往上顶
    S.add(
      k.env(
        k.sine(0.07, (t) => glide(260, 760, pow(clamp(t / 0.055), 1.3))),
        (t) => smooth(t / 0.008) * off(t, 0.036, 0.06),
      ),
      glug,
      0.8,
    );
    // “咚”：闷、厚、短，嘴合上了
    boom(k, S, D, { size: 0.6, long: 0.13, deep: 1.1, bright: 0.8 });
    S.add(lump(k, 190, 0.03, 1, 0.0012), D, 1.1);
    S.add(lump(k, 520, 0.018, 1, 0.0012), D, 1.1);
    S.add(
      k.env(
        k.sine(0.16, (t) => glide(620, 190, clamp(t / 0.055))),
        (t) => smooth(t / 0.002) * exp(-t / 0.035),
      ),
      D,
      0.7,
    );
    return [S, { low: 0.3, air: 0.2, loud: 0.24, peak: 0.7, tail: 0.1 }];
  },
};
