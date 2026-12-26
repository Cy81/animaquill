// 手势和小界面声：手指划、绷断、写标、归位、字到位。数写在 V0 里，都是照真东西怎么发声定的，再让听音模型听过。
import { clamp, glide, mixTo, perc, smooth } from "./dsp.js";
import { note, penta } from "./tune.js";
const { exp, sin, PI, pow, max, abs, tanh } = Math;

/** 橡皮筋：真的“拨”一下。一小口噪声绕着弦长转圈，高的部分每转一圈闷一点；弦的松紧（音高）在变，松开还要晃几下。 */
function band(
  k,
  sec,
  f,
  {
    bend = 1,
    fall = 0.03,
    sway = 0.12,
    rate = 16,
    decay = 0.12,
    damp = 0.35,
    keep = 0.985,
    hard = 0.002,
    full = 2.5,
  } = {},
) {
  const pitch = (t) =>
    f * (1 + bend * exp(-t / fall)) * (1 + sway * exp(-t / 0.12) * sin(2 * PI * rate * t));
  const x = k.env(k.comb(k.env(k.noise(sec), perc(0.0003, hard)), pitch, keep, damp), (t) =>
    exp(-t / decay),
  );
  return round(x, full);
}
/** 把尖的地方压圆：先调到一样高再过 tanh，拨的那一下不扎，身体更饱。 */
function round(x, drive) {
  let top = 1e-9;
  for (const v of x) top = max(top, abs(v));
  for (let i = 0; i < x.length; i++) x[i] = tanh((x[i] / top) * drive) / tanh(drive);
  return x;
}
/** 实心的一下：低的一锤加几个很短的共鸣，十毫秒就没，比“重砸”小得多。 */
function whack(k, S, at, g, tone = 1) {
  S.add(round(k.thump(0.16, 210 * tone, 74 * tone, 0.016, 0.034), 2), at, 0.7 * g);
  S.add(
    round(
      k.strike(
        0.1,
        236 * tone,
        [
          [1, 1, 0.014],
          [1.62, 0.8, 0.01],
          [2.44, 0.7, 0.007],
          [3.9, 0.5, 0.004],
        ],
        { contact: 0.5, grit: 0.8 },
      ),
      1.6,
    ),
    at,
    0.5 * g,
  );
  S.add(k.env(k.noise(0.012), perc(0.0002, 0.0016)), at, 0.35 * g);
}
/** 橡胶打滑：一格一格地咬住又松开，每格不一样长、不一样重，激起一小块膜。u 是绷了几成。 */
function creak(
  k,
  sec,
  tension,
  { slow = 30, fast = 150, low = 520, high = 1900, q = 5, jitter = 0.35 } = {},
) {
  let next = 0,
    hit = 0;
  const grit = k.noise(sec),
    push = k.render(sec, (t, i) => {
      if (t >= next) {
        next = t + k.range(1 - jitter, 1 + jitter) / glide(slow, fast, tension(t));
        hit = k.range(0.45, 1);
      } else hit *= exp(-1 / (0.0011 * k.rate));
      return hit * (0.7 + 0.6 * grit[i]);
    });
  const f = (t) => glide(low, high, tension(t));
  return k.sum(
    k.bp(push, f, q),
    k.scale(
      k.bp(push, (t) => f(t) * 1.83, q * 1.2),
      0.7,
    ),
    k.scale(
      k.bp(push, (t) => f(t) * 3.1, q),
      0.45,
    ),
  );
}

const V0 = {
  手指划: {
    peak: 0.22,
    lowF: 860,
    topF: 1800,
    q: 1.34,
    air: 0.85,
    skin: 0.2,
    skinF: 4060,
    grain: 0.35,
    touch: 0.12,
    sharp: 1.1,
  },
  绷断: {
    slam: 0.2,
    slow: 40,
    fast: 220,
    low: 700,
    high: 1200,
    q: 4,
    jitter: 0.1,
    skin: 0.6,
    crack: 0.5,
    band: 0.8,
    bend: 1.5,
    fall: 0.03,
    sway: 0.25,
    rate: 11,
    decay: 0.2,
    damp: 0.2,
    full: 1.5,
    slapF: 1500,
    stretch: 8,
    note: -12,
  },
  写标: {
    one: 0.8,
    turn: 0.05,
    lay: 0.04,
    lift: 0.03,
    f0: 1000,
    f1: 2400,
    q: 1,
    grain: 0.3,
    body: 0.25,
    bodyF: 420,
    top: 0.08,
    sing: 0,
    tap: 0.1,
  },
  归位: {
    snap: 0.4,
    clap: 0.2,
    clapF: 1800,
    clapD: 0.0037,
    each: 0.028,
    clickF: 2000,
    clickQ: 1.05,
    clickD: 0.003,
    bodyF: 1480,
    bodyG: 1.0,
    bodyD: 0.003,
    air: 0.15,
    shut: 1.5,
    shutF: 420,
    shutD: 0.009,
  },
  字到位: {
    up: 7,
    tone: 0.8,
    rise: 0.3,
    soft: 0.004,
    dec: 0.035,
    click: 0,
    clickF: 2200,
    brush: 0.35,
    brushF: 2600,
    land: 0.006,
    air: 0.025,
    room: 0.12,
  },
};

export const hands = {
  手指划(k, { D }, V = V0.手指划) {
    const S = k.stereo(D + 0.2),
      sec = D + 0.05;
    // 手的速度：一下甩出去，再滑着停。声音的高低、轻重都跟着它
    const speed = (t) => {
      const x = clamp(t / (D * 1.05));
      return x < V.peak ? smooth(x / V.peak) : pow(smooth((1 - x) / (1 - V.peak)), 1.1);
    };
    // 整页带起来的风：一层身体、一层空气，没有低频，低了就成了鼓
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(sec), (t) => glide(V.lowF, V.topF, speed(t)) * (1 + 0.06 * s), V.q),
          (t) => pow(speed(t), V.sharp),
        ),
      0,
      1.5,
      0.8,
    );
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(sec), (t) => glide(3000, 8200, speed(t)) * (1 - 0.05 * s), 0.7),
          (t) => pow(speed(t), V.sharp + 0.6),
        ),
      0,
      V.air,
      1,
    );
    // 指头抹过玻璃：贴着、细密、有颗粒，只在前半段
    const skin = k.bp(k.noise(sec), (t) => V.skinF * (0.6 + 0.5 * speed(t)), 1.6),
      rough = k.lp(k.noise(sec), 420);
    S.add(
      k.render(
        sec,
        (t, i) =>
          skin[i] *
          smooth(t / 0.006) *
          pow(smooth((D * 0.6 - t) / (D * 0.45)), 1.2) *
          (1 - V.grain + V.grain * 6 * abs(rough[i])),
      ),
      0,
      V.skin,
    );
    // 指肚落下的那一点
    S.add(
      k.strike(
        0.05,
        420,
        [
          [1, 1, 0.006],
          [2.3, 0.6, 0.004],
          [4.1, 0.4, 0.0025],
        ],
        { contact: 1, grit: 0.7 },
      ),
      0,
      V.touch,
    );
    S.verb(0.1, { time: 0.3, damp: 6000, size: 0.5, low: 500 });
    return [S, { low: 0.1, air: 0.3, loud: 0.16, tail: 0.08 }];
  },
  绷断(k, { D }, V = V0.绷断) {
    const S = k.stereo(D + 0.5),
      hold = D - 0.09375,
      heave = D - 0.1875;
    // 先一把拉过去、拉不动，heave 再使一把劲；松脱以后 0.055 秒页面回到原位，再过 0.039 秒啪
    const x = (t) =>
      0.52 * (1 - exp(-max(0, t) / 0.1)) * smooth(t / 0.05) +
      0.1 * clamp(t / hold) +
      0.38 * smooth((t - heave + 0.02) / 0.13);
    const loud = (t) =>
      t < hold ? (0.25 + 0.75 * pow(x(t), 1.4)) * smooth(t / 0.02) * smooth((hold - t) / 0.003) : 0;
    // 橡胶吱嘎：两股，越绷越密、越高
    S.duo(() => k.env(k.lp(creak(k, D, x, V), 5000), loud), 0, V.stretch, 0.45);
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(D), (t) => glide(900, 4200, x(t)) * (1 + 0.05 * s), 1.2),
          (t) => pow(x(t), 2) * loud(t),
        ),
      0,
      V.skin,
      0.8,
    );
    // 抽回来的风
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(0.1), (t) => glide(1600, 5200, t / 0.09) * (1 + 0.05 * s), 1.4),
          (t) => smooth(t / 0.03) * smooth((0.064 - t) / 0.025),
        ),
      hold,
      0.15,
      0.8,
    ); // 啪以前先憋住三十毫秒
    S.add(
      k.strike(
        0.06,
        240,
        [
          [1, 1, 0.006],
          [2.57, 0.7, 0.004],
        ],
        { contact: 0.5, grit: 0.3 },
      ),
      hold + 0.055,
      0.3,
    );
    // 啪：橡皮抽在桌上，九毫秒后又贴上一次
    whack(k, S, D, V.slam, 1.3);
    for (const [late, g] of [
      [0, 1],
      [0.009, 0.4],
    ]) {
      S.duo(
        () => k.env(k.hp(k.noise(0.03), 1800), perc(0.0002, 0.003)),
        D + late,
        2 * g * V.crack,
        0.6,
      );
      S.add(
        k.env(k.bp(k.noise(0.08), V.slapF, 0.9), perc(0.0003, 0.008)),
        D + late,
        2.4 * g * V.crack,
      );
    }
    // 橡皮筋自己还在晃，音高一松到底
    S.add(
      band(k, 0.45, note(V.note), V),
      D + 0.0008,
      V.band * 1.6,
      (t) => 0.5 * exp(-t / 0.1) * sin(2 * PI * 7.2 * t),
    );
    S.verb(0.1, { time: 0.35, size: 0.6, low: 280 });
    return [S, { low: 0.35, air: 0.5, loud: 0.19, tail: 0.12 }];
  },
  写标(k, { D }, V = V0.写标) {
    const S = k.stereo(D + 0.6),
      L = D + 0.12;
    // 一笔带过去，转角稍微慢一下：手的速度就是声音的高低和轻重
    const speed = (t) => {
      const x = clamp(t / D) * 3,
        u = x % 1;
      const one = pow(sin(PI * clamp((t / D) * 0.94 + 0.03)), 0.7);
      return x >= 3 ? V.turn : V.turn + (1 - V.turn) * mixTo(pow(sin(PI * u), 0.8), one, V.one);
    };
    const where = (t) => {
      const x = clamp(t / D) * 3;
      return x < 1 ? -0.4 : x < 2 ? -0.4 + 0.85 * smooth(x - 1) : 0.45 - 0.8 * smooth(x - 2);
    };
    // 笔尖在纸上：每一下磕到纸纹是一颗小颗粒，不是一片嘶
    const tooth = k.render(L, (t) =>
        k.rnd() < 0.09 * speed(t) ? (k.rnd() * 2 - 1) * 3 * k.rnd() : 0,
      ),
      hiss = k.noise(L),
      rough = k.lp(k.noise(L), 330);
    const src = k.render(
      L,
      (t, i) => V.grain * tooth[i] + (1 - V.grain) * hiss[i] * (0.4 + 3 * abs(rough[i])),
    );
    // 笔毛先软软地贴上去，收笔时慢慢提起来，头尾都不能是切断的噪声
    const shape = (t) =>
      t < D ? pow(speed(t), 1.3) * smooth(t / V.lay) : pow(V.turn, 1.3) * exp(-(t - D) / V.lift);
    S.add(
      k.env(
        k.bp(src, (t) => glide(V.f0, V.f1, speed(t)), V.q),
        shape,
      ),
      0,
      1.8,
      where,
    );
    S.add(
      k.env(
        k.bp(src, (t) => glide(4500, 7500, speed(t)), 0.8),
        shape,
      ),
      0,
      V.top * 1.8,
      where,
    );
    // 纸和桌面跟着闷响
    S.add(k.env(k.bp(src, V.bodyF, 1.4), shape), 0, V.body * 2, where);
    // 收笔：笔尖轻轻一点。原来那三声玻璃去掉了，它们让人听成游戏得分；想要就把 sing 调到 0.015
    S.add(
      k.strike(
        0.06,
        900,
        [
          [1, 1, 0.006],
          [2.3, 0.6, 0.004],
          [4.4, 0.4, 0.002],
        ],
        { contact: 0.4, grit: 0.6 },
      ),
      D,
      V.tap,
    );
    if (V.sing)
      [
        [12, 0],
        [19, 0.012],
        [24, 0.024],
      ].forEach(([n, at], i) =>
        S.add(
          k.strike(
            0.6,
            note(n),
            [
              [1, 1, 0.16],
              [2.32, 0.18, 0.05],
              [4.25, 0.07, 0.02],
            ],
            { contact: 1.6, grit: 0 },
          ),
          D + at,
          V.sing,
          i * 0.4 - 0.4,
        ),
      );
    S.verb(0.16, { time: 0.6, damp: 6500, size: 0.7, low: 350 });
    return [S, { air: 0, loud: 0.11, tail: 0.25 }];
  },
  归位(k, { D }, V = V0.归位) {
    const S = k.stereo(D + 0.1),
      end = D * 0.6,
      n = Math.round(clamp(end / V.each, 6, 14));
    // 字像一摞小方牌，一个接一个磕回去，越来越密，最后一起合拢。每一下材料一样、大小不一样，没有音阶
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1),
        at = max(0, end * (1 - pow(1 - x, 1.7)) * 0.9 + k.range(-0.004, 0.004)),
        side = k.range(-0.75, 0.75) * (1 - x),
        size = k.range(0.8, 1.25),
        g = (0.3 + 0.2 * x) * k.range(0.7, 1.1);
      S.add(k.tick(V.clickF * size, V.clickQ, V.clickD), at, g, side);
      S.add(
        k.strike(
          0.06,
          V.bodyF * size,
          [
            [1, 1, V.bodyD],
            [2.17 * k.range(0.95, 1.05), 0.7, V.bodyD * 0.6],
            [3.71, 0.5, V.bodyD * 0.4],
          ],
          { contact: 0.35, grit: 0.7 },
        ),
        at,
        g * V.bodyG,
        side * 0.7,
      );
      if (V.clap)
        S.add(
          k.env(
            k.bp(k.noise(0.05), V.clapF * size, 0.5),
            (t) => smooth(t / 0.0015) * exp(-t / V.clapD),
          ),
          at,
          g * V.clap,
          side,
        );
      S.add(
        k.tick(V.clickF * 1.3 * size, 1.2, V.clickD * 0.6),
        at + k.range(0.004, 0.008),
        g * 0.3,
        side,
      );
    }
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(end), (t) => glide(900, 3600, t / end), 1),
          (t) => pow(t / end, 2.4) * smooth((end - t) / 0.006),
        ),
      0,
      V.air,
    );
    // 合拢：一整摞磕齐，三毫秒里几张先后到
    for (const [late, r, g] of [
      [0, 1, 1],
      [0.0025, 1.18, 0.6],
      [0.007, 0.9, 0.35],
    ]) {
      S.add(
        k.strike(
          0.2,
          V.shutF * r,
          [
            [1, 1, V.shutD],
            [1.83, 0.8, V.shutD * 0.7],
            [3.2, 0.6, V.shutD * 0.45],
            [5.4, 0.4, V.shutD * 0.25],
          ],
          { contact: 0.4, grit: 0.7 },
        ),
        end + late,
        V.shut * g,
        late * 40,
      );
      S.add(k.tick(2600 * r, 0.8, 0.003), end + late, V.snap * g);
    }
    S.verb(0.12, { time: 0.3, damp: 6000, size: 0.45, low: 300 });
    return [S, { low: 0.35, air: 0.7, loud: 0.19, tail: 0.08 }];
  },
  字到位(k, { seed }, V = V0.字到位) {
    // 一行字轻轻停稳：一口气带着它过来，指肚那样圆圆的一点。音高微微往上，马上就没，不留敲木头的尾巴
    const S = k.stereo(0.7),
      f = penta(V.up + ((seed - 1) % 6)),
      land = V.land;
    S.add(
      k.env(
        k.sine(0.2, (t) => f * (1 + V.rise * (1 - exp(-t / 0.014)))),
        (t) => smooth(t / V.soft) * exp(-t / V.dec),
      ),
      0,
      V.tone,
      0.05,
    );
    S.add(
      k.env(
        k.sine(0.12, (t) => f * 2 * (1 + V.rise * (1 - exp(-t / 0.014)))),
        (t) => smooth(t / V.soft) * exp(-t / (V.dec * 0.45)),
      ),
      0,
      V.tone * 0.25,
      -0.05,
    );
    S.add(k.env(k.bp(k.noise(0.05), V.clickF, 0.8), perc(0.0006, 0.0025)), 0, V.click);
    S.duo(
      (s) =>
        k.env(
          k.bp(
            k.noise(0.16),
            (t) => glide(V.brushF * 1.6, V.brushF * 0.6, t / 0.1) * (1 + 0.05 * s),
            0.8,
          ),
          (t) => smooth(t / land) * exp(-max(0, t - land) / V.air),
        ),
      0,
      V.brush,
      0.9,
    );
    S.verb(V.room, { time: 0.45, damp: 5000, pre: 0.01, size: 0.6, low: 300 });
    return [S, { low: 0.4, air: 0.8, loud: 0.1, tail: 0.15 }];
  },
};
