// 硬的小东西：剪刀、磁铁。数是让听音模型当耳朵、在物理上说得通的范围里搜的，再按复核的意见改过。
import { glide, maker, perc, smooth } from "./dsp.js";
const { exp, pow, log2, max, abs, tanh } = Math;

/** grains 两刃之间蹭几粒，scrape 蹭得多响，f0 到 f1 越来越亮；close 合拢的“嚓”，ring 刀刃，handle 把手的塑料圈。 */
const CUT = {
  grains: 12,
  scrape: 0.65,
  f0: 3014,
  f1: 5360,
  q: 4.178,
  ring: 0.3869,
  ringF: 2680,
  ringD: 0.003,
  close: 0.95,
  handle: 0.16,
  handleF: 1090,
  tail: 0.0042,
  air: 0.45,
  drive: 1,
  room: 0.3274,
};
/** board 塑料板（D 衰减，P 越高的共鸣灭得越快，T 每高八度响几分贝），cap 接触的脆，tip 最尖的边，thock 底下的“笃”，air 闷气，slip 几毫秒里磕的那一小串，up 坐稳的第二声，pull 磁铁吸过去的那丝气。 */
const SNAP = {
  pull: 2.4,
  tone: 1.353,
  boardD: 0.00177,
  boardP: 0.42,
  boardT: 3.786,
  boardG: 1.963,
  rough: 2.205,
  touch: 0.2,
  capF: 2706,
  capQ: 0.35,
  capD: 0.00126,
  capG: 1.66,
  tipG: 0.2831,
  thockF: 233.5,
  thockD: 0.01453,
  thockG: 0.8,
  airF: 689.1,
  airD: 0.01325,
  airG: 0.5292,
  slip: 0.00125,
  slipG: 0.5,
  slipF: 0.5844,
  up: 0.045,
  upG: 0.1,
  upB: 1.305,
  vary: 0.954,
  drive: 1.988,
  room: 0.2258,
  air: 0.5,
};

/** 一块硬塑料板的共鸣，频率定死，每一下激起的比例不一样。 */
const plate = (() => {
  const r = maker(77),
    list = [];
  for (let i = 0; i < 26; i++)
    list.push([520 * pow(20, (i + (r() - 0.5) * 0.9) / 25), 0.45 + 0.55 * r()]);
  return list;
})();
function press(k, S, at, V, { force = 0.7, tone = 1, pan = 0 } = {}) {
  /** 敲一下定位板：接触不是一个点，是一两毫秒里乱糟糟的一把，所以推它的是一小截噪声 */
  const board = (bright, len, touch) =>
    k.strike(
      0.06,
      1,
      plate.map(([f, g]) => {
        const o = log2((f * tone * bright) / 2000);
        return [
          f * tone * bright,
          g * (1 - V.vary * k.rnd()) * pow(10, (V.boardT * o) / 20) * 0.3,
          V.boardD * len * pow(2, -V.boardP * o),
        ];
      }),
      { contact: touch, grit: V.rough },
    );
  const puff = (f, q, dec, sec = 0.05) => k.env(k.bp(k.noise(sec), f, q), perc(0.0002, dec));
  const j = () => k.range(0.93, 1.07);
  // 键帽碰到底不是一下，是一小串：键帽、轴心、定位板前后磕上，几毫秒里越来越轻
  const clatter = (t0, g0, bright, len, more) => {
    let late = 0,
      g = g0;
    for (let i = 0; i < more; i++) {
      S.add(
        board(bright, len, V.touch * k.range(0.7, 1.3)),
        t0 + late,
        V.boardG * g,
        pan + k.range(-0.08, 0.08),
      );
      S.add(
        puff(V.capF * tone * bright * j(), V.capQ, V.capD * len * j(), 0.03),
        t0 + late,
        V.capG * g,
        pan,
      );
      S.add(puff(7600 * j(), 0.8, 0.0009, 0.015), t0 + late, V.tipG * g, pan + 0.1);
      late += V.slip * k.range(0.5, 1.5);
      g = g0 * V.slipG * pow(V.slipF, i) * k.range(0.6, 1.3);
    }
  };
  clatter(at, 0.55 + force * 0.5, 1, 1, 4);
  // 外壳里的“笃”：圆、闷，短
  S.add(
    k.strike(
      0.2,
      V.thockF * tone * j(),
      [
        [1, 1, V.thockD],
        [1.47, 0.7, V.thockD * 0.8],
        [2.13, 0.5, V.thockD * 0.6],
        [2.9, 0.4, V.thockD * 0.45],
      ],
      { contact: 1, grit: 0.8 },
    ),
    at,
    V.thockG * (0.6 + force * 0.5),
    pan * 0.4,
  );
  S.add(
    k.env(k.bp(k.pink(0.12), V.airF * j(), 0.9), perc(0.0008, V.airD)),
    at,
    V.airG * 2,
    pan * 0.4,
  );
  // 松手：键帽顶回来，更轻更亮，也磕两下
  const off = at + V.up * k.range(0.85, 1.15);
  clatter(off, V.upG * (0.6 + force * 0.4), V.upB, 0.7, 3);
}
/** 桌面和墙角弹回来的几下：左右不一样，越晚越闷。比混响快，也更像就在面前。 */
function desk(k, S, g) {
  const far = S.l.map((v, i) => (v + S.r[i]) * 0.5),
    soft = k.hp(k.lp(far, 3800), 350),
    dull = k.lp(soft, 1700);
  for (const [t, a, p] of [
    [0.0043, 0.5, -0.8],
    [0.0061, 0.42, 0.8],
    [0.0097, 0.3, -0.5],
    [0.0132, 0.27, 0.6],
  ])
    S.add(soft, t, a * g, p);
  for (const [t, a, p] of [
    [0.0179, 0.3, -0.9],
    [0.0223, 0.26, 0.9],
    [0.0291, 0.2, -0.7],
    [0.0367, 0.16, 0.7],
    [0.0451, 0.11, 0.3],
  ])
    S.add(dull, t, a * g, p);
}
/** 整下推进饱和，压出密度。全是几毫秒的噪声，不用过采样，快十倍。 */
function squash(S, drive) {
  let top = 1e-9;
  for (const c of [S.l, S.r]) for (const v of c) top = max(top, abs(v));
  const g = 1 / tanh(drive);
  for (const c of [S.l, S.r])
    for (let i = 0; i < c.length; i++) c[i] = tanh((c[i] / top) * drive) * g;
}

export const clicks = {
  剪(k, _, V = CUT) {
    const S = k.stereo(0.34),
      end = 0.044;
    // 两片刀刃咬着往前走：不是一阵风，是一粒一粒的钢蹭钢，越来越快、越来越亮
    for (let i = 0; i < V.grains; i++) {
      const x = pow((i + k.rnd() * 0.7) / V.grains, 0.8),
        f = glide(V.f0, V.f1, x) * k.range(0.8, 1.25);
      S.add(
        k.env(k.bp(k.noise(0.012), f, V.q), perc(0.0002, k.range(0.0008, 0.0022))),
        x * (end - 0.003),
        V.scrape * (0.3 + 0.7 * x) * k.range(0.4, 1.2),
        (i % 2 ? 0.35 : -0.35) * (1 - x),
      );
    }
    S.duo(
      () =>
        k.env(
          k.hp(k.noise(end + 0.02), 4200, 0.7),
          (t) => 0.35 * smooth(t / 0.035) * exp(-max(0, t - end + 0.004) / 0.003),
        ),
      0,
      V.scrape,
    );
    // 合拢：刀尖“嚓”地收住，把手的塑料圈碰在一起
    const steel = [1, 1.37, 1.83, 2.29, 2.71].map((r) => [
      r * k.range(0.985, 1.015),
      k.range(0.5, 1),
      V.ringD / pow(r, 0.5),
    ]);
    S.add(k.env(k.bp(k.noise(0.05), 5200, 0.5), perc(0.0002, V.tail)), end, V.close * 1.5, 0.05);
    S.add(k.strike(0.2, V.ringF, steel, { contact: 0.25, grit: 1.2 }), end, V.ring * 0.4, 0.15);
    for (const [t, g] of [
      [0.0012, 1],
      [0.0068, 0.4],
    ])
      S.add(
        k.strike(
          0.1,
          V.handleF,
          [
            [1, 1, 0.007],
            [1.61, 0.8, 0.005],
            [2.43, 0.7, 0.004],
            [3.9, 0.5, 0.0025],
          ],
          { contact: 0.5, grit: 1 },
        ),
        end + t,
        V.handle * g,
        -0.1,
      );
    squash(S, V.drive);
    desk(k, S, V.room);
    return [S, { air: V.air, loud: 0.17 }];
  },
  吸附(k, { seed }, V = SNAP) {
    const S = k.stereo(0.22),
      f = 1 + ((seed * 5) % 7) * 0.018,
      at = 0.017;
    // 磁铁：快碰上时被拽过去，越来越快的一丝气
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(at), (t) => 700 + 4900 * pow(t / at, 2), 1.2),
          (t) => pow(t / at, 3),
        ),
      0,
      V.pull,
    );
    press(k, S, at, V, { tone: V.tone * f, force: 0.9, pan: 0.05 });
    squash(S, V.drive);
    desk(k, S, V.room);
    return [S, { air: V.air, loud: 0.18 }];
  },
};
